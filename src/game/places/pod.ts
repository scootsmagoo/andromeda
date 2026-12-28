import * as THREE from 'three';
import { clamp, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import type { Spark } from '../../render/colonykit';
import { Puff } from '../../render/crashfx';
import { PIRATES, colours } from '../../render/hulls';
import type { PlanetBody } from '../../render/planet';
import { drawPod, drawPrints } from '../../render/podkit';
import { Kit, type Glints } from '../../render/stationkit';
import { banks } from '../../render/wreckkit';
import { holdAt } from '../../universe/civ';
import { properName } from '../../universe/names';
import { planPod, type Pod } from '../../universe/openplan';
import type { Site } from '../../universe/sites';
import type { Act, Ctx, Sight } from '../field';
import type { GuardSpawn } from '../firefight';
import { Skirmish } from '../skirmish';
import { Dropship } from './camp';
import { passage, rarest } from './favours';
import { OpenPlace, V, type Soul } from './open';

const WIRES = ['red', 'blue', 'yellow'] as const;
/** Seconds of beeping, and how far off is far enough. */
export const BEEPS = 11, CLEAR = 15;

/** Small, round, and somebody's last good idea. */
export class PodPlace extends OpenPlace {
  readonly plan: Pod;
  private who: Soul | null = null;
  private name: string;
  private fight: Skirmish | null = null;
  private ship: Dropship | null = null;
  private race = -1;
  private load = -1;
  private fuse = -1;
  private beep = 0;
  readonly wire: number;
  private loose: THREE.Object3D[] = [];

  constructor(site: Site, body: PlanetBody, c: Ctx) {
    const r = new Rng(hash32(site.seed, 0x90d)), hold = holdAt(c.world.sys.star.pos), side = hold.faction?.id ?? r.int(0, 4), L = colours(side);
    super(site, body, c, L, { paint: [L.main, L.alt, [0.42, 0.4, 0.36]], trim: L.trim });
    this.name = properName(r); this.wire = r.int(0, 2);
    const P = (this.plan = planPod({ seed: site.seed, tier: site.tier, name: site.name }, this.ground));
    this.S.boxes = P.solids.boxes; this.S.slabs = P.solids.slabs; this.S.lids = P.solids.lids; this.S.reach = P.solids.reach;
    this.clear([{ x: 0, z: 0, r: 6 }, ...(P.camp ? [{ x: P.camp.x, z: P.camp.z, r: 4 }, ...P.trail.filter((_, i) => i % 2 === 0).map((q) => ({ ...q, r: 0.9 }))] : [])]);
    const k = new Kit(), crate = P.what === 'drop';
    this.drawAll(k, P.props, true);
    this.later(() => { const y = this.ground(0, 0) - 0.25, tips: Spark[] = []; k.at(0, y, 0, () => drawPod(k, r, this.look, crate, !!body.def.atmosphere, P.lean, tips), P.from); for (const q of tips) this.sparks.push({ ...q, x: q.x * Math.cos(P.from) + q.z * Math.sin(P.from), y: y + q.y, z: q.z * Math.cos(P.from) - q.x * Math.sin(P.from) }); });
    if (P.trail.length) this.later(() => drawPrints(k, P.trail, this.ground, this.soil()));
    this.finish(k);
    // It landed. The ground noticed.
    this.later(() => { const earth = body.earth; if (!earth) return; const ring = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * 6.283; return { x: Math.sin(a) * 2.7, z: Math.cos(a) * 2.7, w: 0.95, h: 0.5 + 0.2 * Math.sin(a * 3) }; }); const m = this.mesh(banks(this.seat, body, ring, 0.8, true), body.group, earth, false); m.position.copy(this.seat.origin); this.loose.push(m); });
    if (body.def.atmosphere && P.what !== 'empty') this.fires.push({ x: 0.4, y: this.ground(0, 0) + 2.1, z: 0, size: 0, smoke: 0.7, spit: 0.02 }); else this.fires.push({ x: 0, y: 0, z: 0, size: 0, smoke: 0 });
    if (P.camp && !this.has('camp') && r.chance(0.55) && !this.has('gone')) this.person(P.camp.x + Math.sin(P.camp.r) * 1.2, P.camp.z + Math.cos(P.camp.r) * 1.2, 'sit');
    if (P.what === 'alive' && this.has('open') && !this.has('gone')) this.person(Math.sin(P.from) * 2.4, Math.cos(P.from) * 2.4, 'stand');
    if (P.what === 'drop' && !this.has('clear') && !this.has('loot')) this.race = 0;
  }
  private get by() { return this.plan.from; }
  private person(x: number, z: number, pose: Soul['pose']) {
    const s = this.who = this.add({ pos: V(x, this.ground(x, z), z), seed: hash32(this.site.seed, 0x91), pose, face: V(Math.sin(this.by), 0, Math.cos(this.by)), cloth: [0.42, 0.2, 0.05] as Rgb });
    s.onHurt = () => { const f = holdAt(this.c.world.sys.star.pos).faction; if (f) this.c.deals.regard(f.id, -6); if (s.hp <= 0) { this.done('gone'); this.c.say(`${this.name} is dead`, 'The crash had not managed it', true); } };
  }
  private open() {
    const c = this.c, P = this.plan;
    c.audio.thump(0.6, 4);
    if (P.what === 'trap') { this.fuse = BEEPS; this.done('open'); c.audio.alarm(); c.say('It is beeping', 'Three wires, or a short run', true); return; }
    this.done('open');
    if (P.what === 'alive') { this.person(Math.sin(this.by) * 1.5, Math.cos(this.by) * 1.5, 'stand'); this.who!.goal = V(Math.sin(this.by) * 2.7, 0, Math.cos(this.by) * 2.7); this.who!.there = () => this.talk(); c.shout(this.name, 'Is there air? I can hear you, so there is something.'); }
    else { this.story('pod'); c.say('Nobody in it', 'Footprints lead away from the hatch'); }
  }
  private talk(line?: string) {
    const c = this.c, s = this.who!, r = new Rng(s.seed), found = !!this.plan.camp, pay = 110 + 90 * this.site.tier, who = { name: this.name, title: found ? 'Walked away from it' : 'Was in the pod', at: s.pos }, end = (l: string) => { this.done('thanked'); this.say(who, l, [], 'Mind how you go'); }, settled = this.has('thanked');
    this.say(who, line ?? (settled ? 'Still here. Boat is on its way, they say. They say it every hour.' : found ? r.pick(['I saw your lamp and thought, that is either help or it is not. Which?', 'I walked until I was sure nobody would find me. Then I thought about that, and sat down.']) : r.pick(['Four days. There is one book in there and it is the manual.', 'I pressed every button. One of them was you, I suppose.', 'Do not look in the pod. I have been in the pod. It is a small pod.'])), settled ? [] : [
      { label: 'I can take you to a port', note: 'They will pay when you arrive', off: passage.can(c) ? undefined : 'Your ship knows of no port within reach', pick: () => { const to = passage.take(c, this.name, this.site.seed, 1.25); if (!to) return; this.done('gone'); s.gone = true; this.say({ ...who, at: null }, `${to}. I would have gone to the bad end of anywhere. ${to} is lovely. Is there a door on your ship that locks from the inside? Good.`, [], 'This way'); } },
      { label: 'Somebody will be along. Was there anything of value?', note: `${pay} credits`, pick: () => { c.deals.earn(pay); c.audio.confirm(); end('There was. It is yours. I notice you asked before you helped, and I will be telling the story that way.'); } },
      { label: 'I will call it in for you', note: 'They will remember it', pick: () => { const f = holdAt(c.world.sys.star.pos).faction; if (f) c.deals.regard(f.id, 5); const s2 = rarest(c, 9000, this.site); if (s2) { c.done(s2, 'seen'); c.say(s2.name, 'Marked. They saw it on the way down'); } end('You are kind. I saw something on the way down, by the way. Big. I was upside down, but it was big.'); } },
    ]);
  }
  private cut(n: number) {
    const c = this.c;
    if (n !== this.wire) { c.audio.deny(); this.bang(); return; }
    this.fuse = -1; this.done('safe'); c.audio.confirm(); c.say('It has stopped beeping', `It was the ${WIRES[n]!} one`); c.pack.add('bomb', 2); c.loot(this.site, 'hoard', 3, 'What the trap was baited with');
  }
  private bang() {
    const c = this.c, d = this.me.length(), P = this.puffs, y = this.ground(0, 0) + 1;
    this.fuse = -1; this.done('blown'); c.audio.boom(16, clamp(1.2 - d / 90, 0.2, 1)); c.shake(clamp(1.3 - d / 30, 0.1, 1.2));
    if (c.feet && d < CLEAR) { const k = 1 - d / CLEAR; c.hurt(60 * k); c.shove(this.seat.dirGlobal(V(this.me.x, 3, this.me.z).normalize(), V()).multiplyScalar(4 + 10 * k), 1); } else c.say('That was not a rescue pod', 'It was somebody’s idea of a joke');
    for (let i = 0; i < 60 && P; i++) { const a = Math.random() * 6.28, v = 3 + Math.random() * 6; P.put(i % 3 ? Puff.Fire : Puff.Smoke, 0, y, 0, Math.sin(a) * v, Math.random() * 7, Math.cos(a) * v, 1.7, 1.3); P.put(i % 2 ? Puff.Spark : Puff.Dust, 0, y, 0, Math.sin(a) * v * 2, 3 + Math.random() * 8, Math.cos(a) * v * 2, 1.4, 1.6); }
    this.ruin();
  }
  private ruin() { this.rip.value.set(0, this.ground(0, 0) + 1.5, 0, 0.85); this.heat.value = 0.9; }

  tick(dt: number) {
    const c = this.c, P = this.plan;
    if (this.has('blown') && this.rip.value.w === 0) this.ruin();
    if (this.far < 14 && c.feet) c.found(this.site, P.what === 'drop' ? 'Somebody’s supplies' : 'It came down hard');
    if (this.talking && c.talk.isOpen && c.feet && Math.hypot(this.me.x - this.talking.x, this.me.z - this.talking.z) > 7) { c.talk.close(); this.talking = null; }
    this.fight?.update();
    if (this.fuse > 0) {
      this.fuse -= dt; this.beep -= dt; const k = 1 - this.fuse / BEEPS;
      if (this.beep < 0) { this.beep = 0.9 - 0.8 * k; c.audio.close(k); }
      if (this.fuse <= 0) this.bang();
    }
    // Somebody else saw it come down too.
    if (this.race === 0 && c.feet && this.far < 130) { this.race = 14; c.say('Somebody else is coming for this', 'Engines, a long way up and getting closer', true); c.audio.horn(3, 0.3); }
    if (this.race > 0 && (this.race -= dt) <= 0) { this.race = -1; this.ship = new Dropship(this, P.drop, () => this.land()); }
    if (this.ship && !this.ship.update(dt, c)) { this.ship.dispose(); this.ship = null; }
    if (this.load > 0 && !this.has('loot') && this.fight && !this.fight.alarmed && (this.load -= dt) <= 0) { this.done('loot'); this.done('lost'); c.say('They have the supplies', 'They look pleased with themselves'); }
  }
  private land() {
    const P = this.plan, q = P.drop, n = 1 + this.site.tier, guards: GuardSpawn[] = [];
    for (let i = 0; i < n; i++) { const x = q.x + Math.sin(q.r + (i - n / 2) * 0.6) * 6.5, z = q.z + Math.cos(q.r + (i - n / 2) * 0.6) * 6.5; guards.push({ pos: V(x, this.ground(x, z), z), face: V(-q.x, 0, -q.z).normalize(), room: 0, rank: i ? 'hand' : 'guard', beat: 40 }); }
    const nodes = [[0, 2.4], [3, 0], [-3, 0], [0, -3], [q.x * 0.5, q.z * 0.5], [q.x * 0.75, q.z * 0.75]].map(([x, z]) => ({ pos: V(x, this.ground(x!, z!), z), to: [0, 1, 2, 3, 4, 5] }));
    this.fight = new Skirmish(this.c, { seat: this.seat, guards, nodes, cover: P.cover.map((h) => ({ pos: V(h.x, this.ground(h.x, h.z), h.z), low: h.low, away: V(-h.ax, 0, -h.az) })), faction: PIRATES, seed: hash32(this.site.seed, 0xd0), difficulty: 0.55 + this.site.tier * 0.2, onClear: () => { this.done('clear'); this.c.say('They will not be needing it', ''); }, search: { label: 'Go through their pockets', done: (g) => this.has(`s${g.id}`), do: (g) => { this.done(`s${g.id}`); this.c.loot(this.site, 'body', 60 + g.id, 'Pockets'); } } });
    this.load = 32;
  }
  craft(k: Kit) { return this.mesh(k); }
  puff(x: number, z: number) { const P = this.puffs, a = Math.random() * 6.28; P?.put(Puff.Dust, x + Math.sin(a) * 3, this.ground(x, z) + 0.3, z + Math.cos(a) * 3, Math.sin(a) * 9, 0.6, Math.cos(a) * 9, 2.2, 1); }
  protected override twinkle(g: Glints, k: number) { this.ship?.glow(g, k); if (this.fuse > 0) g.add(0, this.ground(0, 0) + 1.5, 0, 1.6, 2.5 * k * (this.beep > 0.1 ? 1 : 0.2), 0.2 * k, 0.1 * k); }

  acts(feet: THREE.Vector3): Act[] {
    const P = this.plan, c = this.c, out: Act[] = this.fight?.acts(feet) ?? [], x = Math.sin(this.by) * 1.2, z = Math.cos(this.by) * 1.2, y = this.ground(0, 0);
    if (this.far > 90 || this.has('blown')) return out;
    if (P.what === 'drop') { if (!this.has('loot')) out.push(this.act('loot', 0, y, 0, 2.7, 'Break the seals', () => { this.done('loot'); c.pack.add('charge', 1); c.loot(this.site, 'crate', 1, 'Supply drop'); c.loot(this.site, 'locker', 2, 'And underneath'); if (this.fight && !this.fight.won) this.fight.alarm(); }, { hold: 3 })); return out; }
    if (P.what === 'trap' && !this.has('tag') && !this.has('open')) out.push(this.act('tag', -x * 1.5, y, -z * 1.5, 1.7, 'Read the tag on the back', () => { this.done('tag'); c.read('Inspection tag', `Note to self. The ${WIRES[this.wire]!} one. Not the ${WIRES[(this.wire + 1) % 3]!} one. You thought it was the ${WIRES[(this.wire + 1) % 3]!} one last time and look at your eyebrows.`); c.audio.blip(); }));
    if (!this.has('open')) out.push(this.act('open', x, y, z, 2.2, 'Open the hatch', () => this.open(), { hold: 1.2 }));
    else if (P.what === 'trap' && this.fuse > 0) { const s = Math.cos(this.by), t = -Math.sin(this.by); const w = this.faced(WIRES.map((n, i) => ({ n, i, x: x * 0.95 + s * (i - 1) * 0.42, z: z * 0.95 + t * (i - 1) * 0.42 })), 3); if (w) out.push(this.act(`w${w.i}`, x * 1.4, y, z * 1.4, 1.9, `Cut the ${w.n} wire`, () => this.cut(w.i), { hold: 0.4 })); }
    else if (P.what !== 'trap' && !this.has('kit')) out.push(this.act('kit', x, y, z, 2, 'Take the emergency kit', () => { this.done('kit'); c.loot(this.site, 'locker', 5, 'Emergency kit'); }, { hold: 0.6 }));
    if (this.who && !this.who.gone && this.who.hp > 0 && !this.who.goal && !c.talk.isOpen) { const q = this.who.pos; out.push(this.act('who', q.x, q.y, q.z, 2.4, `Talk to ${this.name}`, () => this.talk())); }
    if (P.camp && !this.has('camp')) { const q = P.props.find((p) => p.k === 'crate')!; out.push(this.act('camp', q.x, this.ground(q.x, q.z), q.z, 1.8, 'Look through what is here', () => { this.done('camp'); if (!this.who) this.story('pod', 7); c.loot(this.site, 'locker', 6, 'Under the tarpaulin'); const s = rarest(c, 12000, this.site); if (s) { c.done(s, 'seen'); c.say(s.name, 'They had it circled on a map'); } }, { hold: 0.8 })); }
    return out;
  }
  sights(): Sight[] {
    if (this.fuse > 0) return [{ key: `${this.site.id}/fuse`, pos: this.seat.global(0, this.ground(0, 0) + 2.6, 0, V()), label: 'Beeping', sub: `${Math.ceil(this.fuse)}`, edge: true }];
    return this.ship?.coming ? [{ key: `${this.site.id}/drop`, pos: this.seat.global(this.ship.pos.x, this.ship.pos.y + 4, this.ship.pos.z, V()), label: 'Raiders', sub: 'After the same thing', edge: true }] : [];
  }
  scan() { const w = this.plan.what; return this.far < 60 && !this.has('open') && !this.has('loot') ? { alive: 'One heartbeat, inside the pod', empty: 'No heartbeat. Footprints', drop: 'Sealed supplies', trap: `No heartbeat. A charge, wired. The ${WIRES[this.wire]!} wire is live` }[w] : null; }
  override dispose() { this.fight?.dispose(); this.ship?.dispose(); for (const m of this.loose) m.removeFromParent(); super.dispose(); }
}
