import * as THREE from 'three';
import { clamp, damp, saturate } from '../core/math';
import type { PlanetBody } from '../render/planet';
import { FOODS, TEMPER, foodName, mindOf, nerveAfter, tastesOf, temperOf, type Food, type Stable, type Tastes } from '../universe/beasts';
import type { Act, Ctx, Sight } from './field';
import { around, groundAt, type Wild } from './wild';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3();
const up = V(), me = V(), at = V(), to = V(), fc = V(), t1 = V();

/** How well one of them and the player know each other, for as long as it is about. */
interface Meeting { nerve: number; bond: number; /** Bluffs left before a fierce one is out of ideas. */ bluffs: number; rush: number; rest: number; fed: number; touched: number; kick: number; /** Seconds since it noticed somebody behind it and lifted a foot, or nought. */ cock: number; gone: number; eat: number; tries: number; tastes: Tastes; stamp: number; said: number; asked: number }

/**
 * Getting near something that has not been asked. It is a game of grandmother's footsteps: go when it eats, stop when it looks, and
 * have something in your hand worth walking over for.
 */
export class Taming {
  private book = new WeakMap<object, Meeting>();
  /** Not before this does it tell again of one that ran away. */ private ran = 0;
  /** Seconds of this that there have been. */ t = 0;
  /** Who all this is about just now. */ who: Wild | null = null; d = 1e9;
  private look = 0; private had = V(); private speed = 0; private lure: { w: Wild; at: V3; t: number } | null = null;
  constructor(private body: PlanetBody, private world: string, private stable: () => Stable, private on: { mount(w: Wild, bond: number): void; ready(w: Wild): boolean; full(): boolean }) {}
  meeting(w: Wild): Meeting {
    let m = this.book.get(w.key);
    if (!m) this.book.set(w.key, (m = { nerve: 0, bond: 0, bluffs: w.goes, rush: 0, rest: 2, fed: 0, touched: 0, kick: 0, cock: 0, gone: 0, eat: 0, tries: 0, tastes: tastesOf(specSeed(w), { hunts: w.fierce, world: this.world }), stamp: 0, said: 0, asked: 0 }));
    return m;
  }
  get bond() { return this.who ? this.meeting(this.who).bond : 0; }
  get nerve() { return this.who ? this.meeting(this.who).nerve : 0; }
  private drop() { if (this.who?.here) this.who.hold(null); this.who = null; this.d = 1e9; }

  update(dt: number, c: Ctx) {
    const W = c.walker, life = c.life; this.t += dt;
    if (!c.feet || !W || !life || c.riding) { this.soften(c, 1, 0, dt); if (this.who) this.drop(); return; }
    me.copy(c.feet); up.copy(me).normalize();
    this.speed += ((dt > 0 ? me.distanceTo(this.had) / dt : 0) - this.speed) * damp(8, dt); this.had.copy(me);
    if (this.speed > 60) this.speed = 0;
    if ((this.look -= dt) < 0) {
      this.look = 0.3; let best: Wild | null = null, bd = 46;
      around(life, me, 46, 0, (w, d) => { const m = this.book.get(w.key), k = d - (w === this.who ? 5 : 0) + (m && m.gone > this.t ? 30 : 0) - (m ? m.bond * 26 : 0); if (!w.up && k < bd) { bd = k; best = w; } });
      if (best !== this.who) { this.drop(); this.who = best; }
    }
    this.lured(dt);
    const w = this.who;
    if (!w || !w.here || w.up) { if (w && !this.lure) this.drop(); this.soften(c, 1, 0, dt); return; }
    const m = this.meeting(w);
    w.at(at); w.facing(fc);
    const gap = Math.max(0, t1.copy(at).sub(me).addScaledVector(up, -t1.dot(up)).length() - w.wide), front = to.copy(me).sub(at).addScaledVector(up, -to.dot(up)).normalize().dot(fc), armed = c.armed.drawn;
    this.d = gap;
    m.rest -= dt; m.fed -= dt; m.touched -= dt; m.kick -= dt; m.eat -= dt; m.stamp -= dt; m.said -= dt; m.rush -= dt;
    if (m.gone > this.t) { this.soften(c, 1, 0, dt); return; }
    const shy = w.shy, near = gap < shy * 1.7, running = c.input.held('ShiftLeft', 'ShiftRight');
    // Nobody creeps by accident: the legs know what this is, unless they are told to run.
    this.soften(c, near && !running && m.bond < 0.9 ? 0.34 : 1, near && this.speed < 0.4 && gap < shy ? 0.5 : 0, dt);
    if (!near) { if (m.nerve > 0) { m.nerve = Math.max(0, m.nerve - dt * 0.2); if (m.nerve === 0) w.hold(null); } if (gap > shy * 2.2) w.hold(null); return; }
    const side = t1.crossVectors(up, fc).dot(to), turn = Math.atan2(side, front), look = clamp(turn, -1.1, 1.1);
    // Past listening. It will have to wear itself out first, or be thrown something.
    if (w.busy) { this.soften(c, 1, 0, dt); m.rush = 0; w.hold(null); return; }
    if (m.bluffs > 0 && w.spent) this.tired(c, w, m);
    if (m.bluffs <= 0 && w.goes) w.soothe(m.bond > 0.1 ? 9 : 3);
    if (m.bluffs > 0 && !w.fierce) { w.hold(null); return; }
    if (m.bluffs > 0 && w.hp > 0.5) { this.bluff(dt, c, w, m, gap, look, shy); return; }
    m.nerve = nerveAfter(m.nerve, dt, { d: gap, shy, speed: this.speed, front, armed, bond: m.bond, jumpy: w.jumpy * scent.k });
    if (w.calm) m.nerve = Math.min(m.nerve, 0.94);
    // Behind it, and close. It says so first: ears back, a stamp, a foot in the air. Whoever is still there a second later has been told.
    if (m.cock || (front < -0.55 && gap < 1.7 && m.kick < 0 && m.bond < 0.75 && m.nerve > 0.22)) {
      if (!m.cock) { m.nerve = Math.min(0.9, m.nerve + 0.1); c.audio.steed('stamp', 1, w.size, w.seed); c.audio.steed('snort', 1, w.size, w.seed); if (m.said < 0) { m.said = 6; c.say('It is about to kick', 'Step away from behind it.', true); } }
      m.cock += dt; const there = front < -0.4 && gap < 1.9; w.hold({ to: fc, speed: 0, look: Math.sign(side || 1) * 1.1, head: 1, crouch: 0.3 });
      if (m.cock > 1.1 || (!there && m.cock > 0.5)) { m.cock = 0; m.kick = 5; if (there) { m.nerve = Math.min(0.9, m.nerve + 0.1); c.shove(V().copy(to).multiplyScalar(6.5).addScaledVector(up, 4.4), 0.7); c.hurt(3); c.audio.steed('stamp', 1, w.size, w.seed); c.say('It kicked you', 'Come up from the front, not from behind.'); } } return;
    }
    const mind = mindOf(m.nerve);
    if (mind === 'going') {
      m.gone = this.t + 9; m.nerve = 0.4; m.bond = Math.max(0, m.bond - 0.08); w.bolt(me); c.audio.steed('call', saturate(1.4 - gap / 30), w.size, w.seed);
      if (this.t > this.ran) { this.ran = this.t + 90; c.say(`The ${w.name} ran away`, m.tries++ ? 'Walk more slowly. Stop when it looks at you.' : 'It is still close by. Stand still when it looks up.'); } this.who = null; return;
    }
    if (m.eat > 0) { w.hold({ to, speed: 0, down: gap < 2.5 ? 0.42 : 1, look: 0 }); return; }
    if (mind === 'easy') { const s = m.bond > 0.3; w.hold({ to: s ? to : fc, speed: s && gap > 2.6 && this.speed < 0.3 ? w.pace * 0.5 : 0, down: m.bond > 0.3 ? 0.1 : (c.time * 0.23 + w.ph * 9) % 1 < 0.72 ? 1 : 0, look: m.bond > 0.3 ? look * 0.6 : 0, head: 0.1 }); }
    else if (mind === 'watching') w.hold({ to: fc, speed: 0, look, head: 0.8 });
    else {
      // Stamps, and gives ground, and hopes that is the end of it.
      if (m.stamp < 0) { m.stamp = 1.1 + w.ph; c.audio.steed('stamp', saturate(1.3 - gap / 22), w.size, w.seed); if (w.ph > 0.4) c.audio.steed('snort', saturate(1.2 - gap / 22), w.size, w.seed); }
      w.hold({ to: this.speed > 0.5 && !w.calm ? t1.copy(to).negate() : fc, speed: this.speed > 0.5 && !w.calm ? w.pace * 0.5 : 0, look, head: 1, crouch: m.stamp > 0.8 + w.ph ? 0.25 : 0 });
    }
  }
  /** A fierce one: runs at you to see what you do. The answer is to step aside. */
  private bluff(dt: number, c: Ctx, w: Wild, m: Meeting, gap: number, look: number, shy: number) {
    if (m.rush > 0) {
      w.hold({ to, speed: Math.min(8.2, Math.max(5.5, w.dash)), head: -0.6 });
      if (gap < 1.3 + w.long * 0.6) { m.rush = 0; m.rest = 4.5; c.shove(V().copy(to).multiplyScalar(7).addScaledVector(up, 4), 0.75); c.hurt(6 + w.size * 2); c.audio.steed('stamp', 1, w.size, w.seed); c.say('It knocked you down', 'Step aside when it charges, until it is out of breath.'); }
      else if (m.rush - dt <= 0) { m.bluffs--; m.rest = 2.2; c.audio.steed('snort', 1, w.size, w.seed); if (m.bluffs <= 0) this.tired(c, w, m); else c.say('It missed', m.bluffs === 1 ? 'It is nearly out of breath.' : 'Keep dodging until it is out of breath.'); }
      return;
    }
    w.hold({ to, speed: 0, look, head: m.rest < 0.8 ? -0.7 : 0.5, crouch: m.rest < 0.8 ? 0.22 : 0 });
    if (m.rest < 0.8 && m.stamp < 0) { m.stamp = 1.6; c.audio.beast('roar', saturate(1.4 - gap / 30), w.size); }
    if (m.rest < 0 && gap < shy * 1.4) { m.rush = 1.35 + gap / 14; }
  }
  private tired(c: Ctx, w: Wild, m: Meeting) { m.bluffs = 0; w.soothe(20); m.nerve = 0.35; m.bond = Math.max(m.bond, 0.12); c.audio.steed('grumble', 1, w.size, w.seed); c.say(`The ${w.name} is out of breath`, 'Now offer it food.'); }
  private soften(c: Ctx, soft: number, low: number, dt: number) { const W = c.walker; if (W) { W.soft += (soft - W.soft) * damp(5, dt); W.low += (low - W.low) * damp(4, dt); if (soft === 1 && W.soft > 0.99) W.soft = 1; if (!low && W.low < 0.01) W.low = 0; } }

  // ---- What it eats

  private known(w: Wild) { return this.stable().known[w.name] ?? {}; }
  /** The best thing on the player for this one: what it is known to like, or failing that something nobody has tried. */
  pick(c: Ctx, w: Wild): Food | null {
    const k = this.known(w), have = FOODS.filter((f) => (f === 'gourd' ? c.touch.loose.held?.kind === 'gourd' : c.pack.count(f) > 0));
    if (have.includes('gourd') && k.gourd !== -1) return 'gourd';
    const good = have.filter((f) => (k[f] ?? 0) > 0).sort((a, b) => k[b]! - k[a]!)[0];
    return good ?? have.find((f) => k[f] === undefined) ?? have.find((f) => k[f] === 0) ?? null;
  }
  learn(name: string, f: Food, v: -1 | 0 | 1 | 2) { const K = this.stable().known; (K[name] ??= {})[f] = v; }
  static spend(c: Ctx, f: Food) { if (f === 'gourd') { const h = c.touch.loose.held; if (h) c.touch.loose.remove(h); } else c.pack.take(f); }
  private feed(c: Ctx, w: Wild, m: Meeting, f: Food, thrown = false) {
    const v = m.tastes[f];
    Taming.spend(c, f); this.learn(w.name, f, v);
    m.fed = thrown ? 3.4 : 1.6;
    if (v < 0) { m.nerve = Math.min(0.9, m.nerve + 0.18); m.bond = Math.max(0, m.bond - 0.04); c.audio.steed('snort', 1, w.size, w.seed); c.say(`It hates ${foodName(f)}`, 'Try another food.'); return; }
    m.eat = 1.8; m.bond = Math.min(1, m.bond + (thrown ? 0.4 : 1) * [0.1, 0.22, 0.36][v]! * (0.8 + 0.2 * TEMPER[temperOf(w.seed)].food)); m.nerve = Math.max(0, m.nerve - [0.1, 0.25, 0.45][v]!);
    c.audio.munch(); if (v === 2) c.audio.steed('happy', 1, w.size, w.seed);
    if (thrown && m.bluffs > 0) { m.bluffs -= v === 2 ? 2 : 1; m.rest = 2.4; if (m.bluffs <= 0) { this.tired(c, w, m); return; } }
    c.say(v === 2 ? `It loves ${foodName(f)}` : v === 1 ? `It likes ${foodName(f)}` : `It does not mind ${foodName(f)}`, m.bond >= 0.55 ? 'It trusts you. You can climb on now.' : m.bond >= 0.3 ? 'You can touch it now.' : 'Keep feeding it.');
  }

  acts(c: Ctx, feet: V3): Act[] {
    const w = this.who, out: Act[] = [];
    if (w && w.here && !w.up && this.d < 16) {
      const m = this.meeting(w); if (m.gone > this.t) return out;
      w.at(at); w.facing(fc); up.copy(at).normalize(); const f = m.fed < 0 && m.eat < 0 ? this.pick(c, w) : null;
      if (m.bluffs > 0) { if (f && this.d < 14 && m.rush <= 0) out.push({ key: 'throwfood', pos: feet, reach: 1, label: `Throw it ${foodName(f)}`, do: () => { c.audio.whoosh(0.4); this.feed(c, w, m, f, true); } }); return out; }
      if (this.d > 3.2) return out;
      const head = V().copy(at).addScaledVector(fc, w.long * 1.25), flank = V().copy(at).addScaledVector(t1.crossVectors(up, fc), (t1.dot(to.copy(feet).sub(at)) > 0 ? 1 : -1) * w.wide), reach = 2.6 + w.wide * 0.5;
      if (m.bond < 0.3) { if (m.fed < 0 && m.eat < 0) out.push({ key: 'feed', pos: head.distanceTo(feet) < flank.distanceTo(feet) ? head : flank, reach: reach + 0.6, label: f ? `Offer it ${foodName(f)}` : 'Offer it food', off: f ? null : 'you have no food for it', hold: 0.9, do: () => { if (f) this.feed(c, w, m, f); } }); return out; }
      if (m.bond < 0.55 && m.touched < 0) out.push({ key: 'touch', pos: flank, reach, label: 'Touch it', hold: 1.5, do: () => { m.touched = 1.4; m.bond = Math.min(1, m.bond + (m.nerve > 0.5 ? 0.06 : 0.16)); m.nerve = Math.max(0, m.nerve - 0.15); c.audio.steed(m.bond > 0.5 ? 'happy' : 'ask', 1, w.size, w.seed); c.say(m.bond >= 0.55 ? 'It trusts you' : 'It trusts you a little more', m.bond >= 0.55 ? 'You can climb on now.' : 'Keep feeding and touching it.'); } });
      if (f && m.tastes[f] >= 0) out.push({ key: 'feed', pos: head, reach: reach * 0.8, label: `Offer it ${foodName(f)}`, hold: 0.9, do: () => this.feed(c, w, m, f) });
      if (m.bond >= 0.55) out.push({ key: 'climb', pos: flank, reach, label: 'Climb on', off: this.on.full() ? 'you already have five beasts, the most allowed' : this.on.ready(w) ? null : 'wait until it stands still', do: () => { w.hold(null); this.on.mount(w, m.bond); } });
      return out;
    }
    // Something overhead that might come down for its dinner.
    if (!w && !this.lure && c.life && c.look.dot(up.copy(feet).normalize().applyQuaternion(this.body.quat)) > 0.05 && (!c.parked || c.parked.distanceTo(feet) > 24)) {
      const high = this.aloft(c, feet), f = high && this.pick(c, high);
      if (high && f) out.push({ key: 'lure', pos: feet, reach: 1, label: `Put down ${foodName(f)} for the ${high.name}`, hold: 1.2, do: () => this.put(c, high, f, feet) });
    }
    return out;
  }
  private skyAt = -1; private sky: Wild | null = null;
  /** Whoever is up there and roughly where the player is looking. */
  private aloft(c: Ctx, feet: V3): Wild | null {
    if (c.time < this.skyAt) return this.sky;
    this.skyAt = c.time + 0.4; let best: Wild | null = null, bd = 0.86;
    const dir = V().copy(c.look).applyQuaternion(this.body.quat.clone().invert());
    around(c.life!, feet, 40, 240, (w) => { if (!w.up) return; const k = w.at(V()).sub(feet).normalize().dot(dir); if (k > bd) { bd = k; best = w; } });
    return (this.sky = best);
  }
  private put(c: Ctx, w: Wild, f: Food, feet: V3) {
    const v = this.meeting(w).tastes[f];
    Taming.spend(c, f); this.learn(w.name, f, v); c.audio.pocket();
    if (v < 0) return c.say(`The ${w.name} does not eat ${foodName(f)}`, 'Try another food.', true);
    const look = V().copy(c.look).applyQuaternion(this.body.quat.clone().invert()); up.copy(feet).normalize(); look.addScaledVector(up, -look.dot(up)).normalize();
    const spot = groundAt(this.body, V().copy(feet).addScaledVector(look, 7.5), V());
    this.lure = { w, at: spot, t: 50 }; w.land?.(spot); this.sky = null;
    const m = this.meeting(w); m.nerve = 0.25; m.bond = Math.max(m.bond, [0.05, 0.15, 0.25][v]!); m.eat = 0;
    c.say(`The ${w.name} has seen the food`, 'Stand still and let it eat.');
  }
  private lured(dt: number) {
    const L = this.lure; if (!L) return;
    L.t -= dt;
    if (!L.w.here || L.t < 0) { if (L.w.here) L.w.hold(null); this.lure = null; return; }
    if (!L.w.up) { this.meeting(L.w).eat = 3.5; this.who = L.w; this.lure = null; }
  }
  /** Where the food was put. */ get bait() { return this.lure?.at ?? null; }

  sights(): Sight[] {
    const w = this.who; if (!w || !w.here || w.up || w.busy) return []; // Those have a mark of their own.
    const m = this.meeting(w); if (m.gone > this.t || this.d > w.shy * 1.7) return [];
    w.at(at); up.copy(at).normalize();
    const mind = mindOf(m.nerve), sub = m.rush > 0 ? 'Charging. Step aside' : m.bluffs > 0 ? (w.fierce ? 'Angry. Will charge' : 'Wary of you. Throw it food') : m.eat > 0 ? 'Eating' : mind === 'uneasy' ? 'Nervous. Stand still' : mind === 'watching' ? 'Watching you' : m.bond >= 0.55 ? 'You can climb on' : m.bond >= 0.3 ? 'Used to you' : 'Calm';
    return [{ key: 'wild', pos: V().copy(at).addScaledVector(up, w.size * (w.build.kind === 'air' ? 0.6 : 1.65) + 0.5), label: w.name, sub }];
  }
  /** F, with one in reach: what it eats is written on it, for those with the right eyes. */
  scan(): string | null {
    const w = this.who; if (!w || w.up || this.d > 40) return null;
    const T = this.meeting(w).tastes; for (const f of FOODS) if (T[f] >= 1) this.learn(w.name, f, T[f]);
    const love = FOODS.filter((f) => T[f] === 2).map(foodName), like = FOODS.filter((f) => T[f] === 1).map(foodName);
    return `The ${w.name} loves ${love.join(' and ')}, likes ${like.join(' and ')}`;
  }
  /** It came off second best, or the player did. */
  parted(w: Wild) { const m = this.meeting(w); m.bond = Math.max(0.45, m.bond - 0.06); m.nerve = 0.45; m.gone = this.t + 1.5; }
  dispose() { this.drop(); }
}
const specSeed = (w: Wild) => (w.build.kind === 'ground' ? w.build.spec.seed : w.build.spec.shape.span * 1e6) | 0;

/** How much animals mind the player, against how much they usually do. A meal in the right part of town sees to it: towns/enclave-boosts.ts. */
export const scent = { k: 1 };
