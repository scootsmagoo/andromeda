import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../core/math';
import type { Contact } from '../../../render/traffic';
import { CORE, HOLLOW } from '../../../render/wilds/belt-route';
import { lookQuat, type Flight } from '../../flight';
import { PIRATE_SIDE } from '../../../universe/trouble';
import type { Foe } from '../../combat';
import { clock, type Shoals } from './index';
import { BOSS, SOFTLY } from './words';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), STILL = V();
const rnd = (a: number, b: number) => a + (b - a) * Math.random();
interface Part extends Foe { i: number; what: 'gun' | 'clamp' | 'furnace'; cool: number; burst: number; sees: boolean; look: number; face: V3 }
const GUN = 55, CLAMP = 190, HEART = 420, FROM = 420;
/** Seconds of fire a ship can sit in before it has to start the way out again, and how long before the fire sets off. */
const ROAST = 1.6, GRACE = 4.2;

/** Into the hollow one by the front, through the middle, and out by the back with the place on fire. Afterwards, the same against the clock. */
export class Run {
  /** out: not in it. way: the long tunnel. core: the chamber. dash: the way back. cut: outside, watching it go. */ state: 'out' | 'way' | 'core' | 'dash' | 'cut' = 'out';
  readonly where = { deep: false, core: false, s: 0, k: 9, back: false }; private at = V(); private l = V(); private d = V(); private parts: Part[] = []; private made = false; private shown: Part[] = []; crew: Contact[] = [];
  /** Against the clock: seconds, or -1. */ private lap = -1; private lapped = false; private t = 0; private fire = 0; private roast = 0; private siren = 0; private crumbs = 0; private said = new Set<string>(); private cutAt = V(); private cutTo = V(); private last = 0; private booms = 0; private gave = 0; /** Seconds the guns are quiet for, and until the next of those in the chamber may have its go. */ private hold = 0; private volley = 0; /** Times the fire has won, and how far out it has been got to. */ private burnt = 0; private reached = 0;
  constructor(private g: Shoals) {}
  private get H() { return this.g.hollow; }
  /** Something is going on that nobody else should interrupt. */ get busy() { return this.state !== 'out'; }
  private get won() { return this.g.c.hasHere('burst'); }
  get foes(): readonly Foe[] { return this.shown; }
  private say(k: string, line: string) { if (this.said.has(k)) return; this.said.add(k); this.g.c.shout(BOSS, line); }

  private set() {
    const H = this.H!, c = this.g.c; this.made = true; const part = (what: Part['what'], i: number, at: V3, r: number, hull: number, name: string): Part => ({ id: `wild:belt:${what}${i}`, pos: at.clone().add(H.at).add(c.at), vel: V(), radius: r, side: PIRATE_SIDE, name, kind: what === 'gun' ? 'Wall gun' : what === 'clamp' ? 'Furnace clamp' : 'Furnace', hull, hullMax: hull, shield: 0, shieldMax: 0, hostile: true, i, what, cool: rnd(0.4, 1.4), burst: 0, sees: false, look: Math.random() * 0.3, face: V(0, 0, -1) });
    H.guns.forEach((q, i) => { this.parts.push(part('gun', i, q.at.clone().addScaledVector(q.up, 6), 19, GUN, 'Wall gun')); H.aim(i, q.up); });
    H.clamps.forEach((q, i) => { this.parts.push(part('clamp', i, q.at, 52, CLAMP, 'Clamp')); }); this.parts.push(part('furnace', 0, V(), 170, HEART, 'The furnace'));
    if (this.won) { H.cold = true; for (const p of this.parts) if (p.what !== 'gun') { p.hull = 0; if (p.what === 'clamp') H.hideClamp(p.i, true); } }
  }
  update(dt: number) {
    const g = this.g, H = this.H, c = g.c, f = g.f, W = this.where; if (!H) return; const p = this.at.copy(g.p).sub(H.at); H.update(p, this.l.copy(f.eye).sub(H.at), f.dark); if (!H.ready) return; if (!this.made) this.set();
    const w = H.where(p.x, p.y, p.z); W.deep = w.deep && H.dug; W.core = w.core; W.s = w.s; W.k = w.k; W.back = w.on === H.back; if (!c.within) W.deep = false;
    const dark = !W.deep ? 0 : W.core ? (H.split ? 0.75 : 1) : smoothstep(FROM + 20, FROM + 620, W.s); f.dark += (dark - f.dark) * damp(3.5, dt); if (f.dark < 0.004) f.dark = 0; f.head += ((1.1 + 0.4 * f.dark) - f.head) * damp(2, dt);
    if (this.state === 'out' && f.fire.c.r < 0.5 && !g.lampOn && p.lengthSq() < 3e8) { f.fire.at.copy(H.mouth).addScaledVector(H.inWay, -70).add(H.at); f.fire.size = 330; f.fire.c.setRGB(0.9, 0.5, 0.2); }
    if (dt <= 0) return; this.t += dt;
    if (this.state === 'out') { if (W.deep && !W.core && !W.back && W.s > FROM + 60 && W.s < 2500) this.begin(); else if (W.deep && c.flying && (W.core || W.back || W.s >= 2500)) { this.state = W.core ? 'core' : 'way'; this.lap = -1; if (!this.won) H.prepare(); } }
    else if (this.state !== 'cut' && !W.deep && p.length() > CORE + 500) this.leave(p);
    if (this.state === 'out') { this.shown.length = 0; H.alarm = 0; return; }
    if (this.lap >= 0) this.lap += dt; if (this.state === 'way' && W.core) this.arrive(); this.shoot(dt); this.brush();
    if (this.state === 'core' && !this.won && !this.crew.length && !this.said.has('crew') && this.t > 2.5) { this.said.add('crew'); this.guard(); } this.crew = this.crew.filter((s) => s.hull > 0 && !s.adrift && c.traffic?.contacts.includes(s));
    if (this.state === 'dash') this.dash(dt); if (this.state === 'cut') this.cut(dt); this.mercy();
  }
  private begin() {
    const c = this.g.c, H = this.H!; this.state = 'way'; this.t = 0; this.g.sound.go(); c.doneHere('told'); this.last = 0;
    if (this.won) { this.lap = 0; this.lapped = false; for (const p of this.parts) if (p.what === 'gun') { p.hull = GUN * 0.6; H.aim(p.i, H.guns[p.i]!.up); } c.combat.say('The run has begun', 'Through the middle and out by the back', 'plain', 2.5); }
    else { this.lap = -1; H.prepare(); this.say('mouth', SOFTLY.mouth); }
  }
  /** Out in the open again, one way or the other. */
  private leave(p: V3) {
    const c = this.g.c, H = this.H!, out = p.distanceTo(H.door) < 1600; if (this.state === 'dash') { this.blow(); return; } if (this.lap >= 0 && this.lapped && out) { const t = this.lap, b = c.best(this.g.lap); if (!b || t < b) { c.setBest(this.g.lap, t); this.g.sound.won(); c.announce(clock(t), b ? `Your best run yet, by ${(b - t).toFixed(1)} seconds` : 'Your first time through. Beat it', 5); c.pay(b ? 900 : 500, 'The hollow run'); } else { this.g.sound.mark(true); c.announce(clock(t), `Your best is ${clock(b)}`, 4); c.pay(200, 'The hollow run'); } }
    this.state = 'out'; this.lap = -1; for (const s of this.crew) c.traffic?.remove(s.id); this.crew = []; this.said.delete('crew');
  }
  private arrive() {
    const c = this.g.c; this.state = 'core'; this.t = 0; c.shake(0.3); if (this.lap >= 0) { this.lapped = true; this.g.sound.mark(true); c.combat.say(`Half way: ${clock(this.lap)}`, 'Out by the back', 'good', 2.5); } else if (!this.won) this.say('core', SOFTLY.core);
  }
  /** Softly's own two. */
  private guard() { const c = this.g.c, H = this.H!, t = c.traffic; if (!t) return; const at = this.l.copy(this.at).setLength(420).negate().add(H.at).add(c.at).clone(); this.crew = t.raise({ faction: PIRATE_SIDE, classes: ['interceptor', 'interceptor'], at, from: 'here', against: 'player', title: 'Softly’s nephew', wanted: 350, skill: [1, 1] }); this.g.sound.wake(); }
  limit(): number { const W = this.where, H = this.H; if (!H || !W.deep) return 0; if (W.core) return 400; const R = W.back ? H.back : H.way; return 390 + 0.5 * Math.max(0, R.wide(W.s) - 130); }

  // ------------------------------------------------------------ what shoots back

  private shoot(dt: number) {
    const H = this.H!, c = this.g.c, W = this.where, S = this.shown; S.length = 0; this.hold = Math.max(0, this.hold - dt); this.volley = Math.max(0, this.volley - dt); const me = c.here, kind = Math.max(0.45, 0.8 ** this.gave), bare = !this.parts.some((p) => p.what === 'clamp' && p.hull > 0);
    for (const p of this.parts) {
      if (p.hull <= 0) continue; const q = p.what === 'gun' ? H.guns[p.i]! : null; if (p.what === 'furnace' ? !bare || !W.core || this.state !== 'core' : p.what === 'clamp' ? !W.core : q!.core ? !W.core || bare && !this.won || this.state === 'dash' : W.core || W.back || Math.abs(q!.s - W.s) > 1500) continue; S.push(p); if (!q) continue;
      const to = this.l.copy(me).sub(p.pos), d = to.length(); to.divideScalar(d || 1); p.face.lerp(to, damp(5, dt)).normalize(); H.aim(p.i, p.face);
      if ((p.look -= dt) < 0) { p.look = 0.35; const o = this.d.copy(p.pos).sub(c.at).sub(H.at).addScaledVector(to, 12); p.sees = d < (q.core ? 1500 : 1250) && H.ray(o, to, d - 14) >= d - 14; }
      if (!p.sees || !c.flying || this.state === 'cut' || this.hold > 0) { p.cool = Math.max(p.cool, 0.35); continue; } if ((p.cool -= dt) > 0) continue;
      // In the chamber they can all see at once. They take it in turns.
      if (q.core && !p.burst) { if (this.volley > 0) { p.cool = this.volley + Math.random() * 0.2; continue; } this.volley = 0.5 / kind; }
      const v = 560, soon = d / v, lead = this.d.copy(me).addScaledVector(c.flight.vel, soon * 0.9).add(V().randomDirection().multiplyScalar(4 + d * 0.022)).sub(p.pos).normalize().clone(), from = p.pos.clone().addScaledVector(lead, 30);
      c.ord.fire({ by: p.id, side: PIRATE_SIDE, kind: 'cannon', pos: from, vel: V(), dir: lead, damage: (this.won ? 5 : q.core ? 5.5 : 6) * kind, range: 1500, speed: v, css: '#ff6a3a' }); c.audio.shot('cannon', clamp(1 - d / 1500, 0.05, 0.7), false); p.burst = (p.burst + 1) % 3; p.cool = p.burst ? 0.17 : rnd(1.1, 1.9);
    }
  }
  struck(id: string, damage: number, at: V3) {
    const p = this.parts.find((q) => q.id === id), H = this.H, c = this.g.c; if (!p || !H || p.hull <= 0) return; p.hull -= damage; if (p.hull > 0) return; p.hull = 0; void at;
    if (p.what === 'gun') { H.aim(p.i, null); c.ord.explode(p.pos, STILL, 22); c.audio.boom(1, 0.8); if (!this.won) { c.pay(40, 'Wall gun'); this.say('guns', SOFTLY.guns); } }
    else if (p.what === 'clamp') { const left = this.parts.filter((q) => q.what === 'clamp' && q.hull > 0).length; H.hideClamp(p.i, true); c.ord.explode(p.pos, STILL, 44); this.g.sound.clamp(); c.shake(0.7); this.flash(H.clamps[p.i]!.at, 500, 1.2); H.alarm = 0.25 + 0.15 * (5 - left); if (left) { this.say(`c${left}`, SOFTLY.clamp[4 - left] ?? SOFTLY.clamp[3]!); c.combat.say(left === 1 ? 'One clamp left' : `${['', '', 'Two', 'Three', 'Four'][left]} clamps left`, '', 'good', 2); } else { this.say('bare', SOFTLY.bare); c.combat.say('The furnace is loose', 'Shoot it', 'good', 3); } }
    else this.burst();
  }
  private flash(at: V3, size: number, k: number) { const F = this.g.f.fire; F.at.copy(at).add(this.H!.at); F.size = size; F.c.setRGB(6 * k, 2.6 * k, 0.9 * k); }
  /** The furnace has gone. So should everybody. */
  private burst() {
    const H = this.H!, c = this.g.c; this.state = 'dash'; H.cold = true; H.alarm = 1; this.fire = H.back.length + 200; this.t = 0; this.roast = 0; this.siren = 0; this.burnt = 0; this.reached = H.back.length; this.say('blown', SOFTLY.blown); for (const s of this.crew) c.traffic?.hurt(s.id, 1e5, 'fire'); this.crew = [];
    c.ord.reactor(V().copy(H.at).add(c.at), STILL, 150); c.audio.boom(6, 1); c.audio.warpArrive(); c.shake(1.4); this.flash(V(), 1500, 2.2); c.combat.say('It is going to blow. Get out by the back', 'Hold Shift to boost', 'bad', 5);
  }
  private get outS() { return this.where.back && !this.where.core ? this.where.s : this.H!.back.length; }
  private dash(dt: number) {
    const H = this.H!, c = this.g.c, me = this.outS, L = H.back.length, t = this.t - GRACE; if (Math.floor(this.siren) !== Math.floor((this.siren += dt / 1.1))) this.g.sound.siren();
    if (t > 0) { const k = [1, 0.72, 0.52, 0.4, 0.3][Math.min(this.burnt, 4)]!, v = lerp(300, 640, smoothstep(0, 7, t)) * k; this.fire -= (v + clamp((this.fire - me - 430 - 260 * this.burnt) * 0.8, 0, 760 * k)) * dt; } if (!this.where.core && this.where.back) this.reached = Math.min(this.reached, me);
    const p = H.back.at(clamp(this.fire, 0, L), this.l) as V3, gap = this.fire - me; H.burn(this.fire < L + 150 ? this.fire : null); this.flash(p, 420, 1.3 + 0.4 * Math.sin(this.t * 23)); c.shake(clamp(0.04 + 0.12 * (1 - gap / 1800), 0, 0.2) * dt * 30 * 0.25);
    if ((this.booms -= dt) < 0) { this.booms = 0.16; const s = this.fire - rnd(20, 260), q = H.back.side(clamp(s, 0, L), Math.random() * 6.28, H.back.wide(s) * 0.8, V()) as V3; c.ord.blast(q.add(H.at).add(c.at), STILL, rnd(16, 34), 0.35); if (Math.random() < 0.35) this.g.sound.rumble(clamp(1 - gap / 1600, 0.2, 1)); }
    // It comes down in front as well.
    if (!this.where.core && (this.crumbs -= dt) < 0) { this.crumbs = 0.2; const s = me - rnd(500, 1100), a = Math.random() * 6.28; if (s > FROM + 100) { const w = H.back.wide(s), q = H.back.side(s, a, w * 0.86, V()) as V3, u = V().copy(q).sub(H.back.at(s, this.d) as V3).normalize(), v = u.multiplyScalar(-rnd(24, 80)); q.add(H.at); this.g.f.throw(q.x, q.y, q.z, v.x, v.y, v.z, rnd(4, 17), rnd(5, 9), { solid: true, crack: rnd(0.2, 1) }); this.g.puff(q.add(c.at), v, 16, 2.4); } }
    if (gap < 30 && t > 0.4) { this.roast += dt; c.shake(0.08); c.hurt(26 * dt, V().copy(p).add(H.at).add(c.at)); if (this.roast > ROAST) this.again(); } else this.roast = Math.max(0, this.roast - dt * 0.4);
  }
  /** Back a little way, singed: not to the start of it, and the fire is slower every time it wins. */
  private again() {
    const H = this.H!, c = this.g.c, L = H.back.length, from = clamp(this.reached + 500, Math.min(L - 60, FROM + 900), L - 60), a = H.back.at(from, V()) as V3, b = H.back.at(from - 320, V()) as V3; this.burnt++; this.fire = from + 420 + 200 * Math.min(this.burnt, 3); this.t = GRACE - 2; this.roast = 0; H.burn(null); this.mend(0.6);
    c.put(a.add(H.at).add(c.at), b.add(H.at).add(c.at), 160, true); c.combat.say('The fire caught you. Try again', 'Hold Shift to boost, and steer for the middle', 'bad', 4);
  }
  private mend(least: number) { const c = this.g.c, F = c.deals.fitout; F.hull = Math.max(F.hull, least); c.combat.shield = Math.max(c.combat.shield, c.deals.stats.shield * 0.7); }
  /** Nobody loses their ship in here. They lose their place. */
  spare(): boolean { if (!this.g.c.flying || this.state === 'cut') return false; this.g.c.deals.fitout.hull = 0; this.g.c.combat.shield = 0; this.mercy(); return this.g.c.deals.fitout.hull > 0; }
  private mercy() {
    const c = this.g.c, H = this.H!, W = this.where; if (!W.deep || this.state === 'cut' || !c.flying || c.combat.shield > 0 || c.deals.fitout.hull > 0.16) return; if (this.state === 'dash') { this.again(); return; }
    this.mend(0.65); this.gave = Math.min(4, this.gave + 1); this.hold = 3.5; if (this.lap >= 0) { this.lap = -1; } const s = W.core ? H.way.length - 700 : Math.max(FROM + 180, W.s - 900), R = W.back && !W.core ? H.back : H.way, a = R.at(s, V()) as V3, b = R.at(s + 200, V()) as V3; c.put(a.add(H.at).add(c.at), b.add(H.at).add(c.at), 120, true); if (W.core) this.state = 'way'; c.combat.say('Your ship pulled itself back to safety', 'What you have broken stays broken', 'bad', 4);
  }
  /** Going by a girder with paint to spare. */
  private brush() { const H = this.H!, W = this.where; if (W.core) return; const R = W.back ? H.back : H.way, a = Math.min(this.last, W.s), b = Math.max(this.last, W.s); if (b - a < 400 && b > a) for (const q of H.bars) if (q.on === R && q.s > a && q.s <= b && this.g.c.flight.speed > 230) this.g.shave(null, 22, 'Past a girder'); this.last = W.s; }

  // ------------------------------------------------------------ outside

  /** Clear of it, just: look back and watch. */
  private blow() {
    const H = this.H!, c = this.g.c; this.state = 'cut'; this.t = 0; this.booms = 0; H.burn(null); H.alarm = 0; H.rend(); this.g.f.touch(); c.doneHere('burst'); const g = H.crackWay;
    // From where the crack can be seen all the way down.
    this.cutAt.copy(g).multiplyScalar(11500).addScaledVector(H.door, 0.45).add(H.at).add(c.at); this.cutTo.copy(g).multiplyScalar(1500).add(H.at).add(c.at);
    c.audio.boom(9, 1); c.audio.doom(); c.shake(1.5); this.flash(H.door, 5200, 1.6); const at = V().copy(H.door).add(H.at).add(c.at); c.ord.reactor(at, STILL, 420); c.flight.throttle = 1;
    for (let i = 0; i < 40; i++) { const d = V().randomDirection(); if (d.dot(g) < 0) d.negate(); d.addScaledVector(g, 0.9).normalize(); const q = d.clone().multiplyScalar(i < 24 ? rnd(3600, 5200) : 5000), v = d.multiplyScalar(rnd(70, 300)); q.add(H.at); this.g.f.throw(q.x, q.y, q.z, v.x, v.y, v.z, i < 9 ? rnd(160, 330) : rnd(26, 120), rnd(26, 50), { crack: i % 3 ? 0.35 : 1, rich: i % 4 ? 0 : 1 }); }
  }
  private cut(dt: number) {
    const H = this.H!, c = this.g.c; if ((this.booms -= dt) < 0 && this.t < 3.6) { this.booms = 0.22; const q = V().randomDirection(); if (q.dot(H.crackWay) < 0) q.negate(); q.addScaledVector(H.crackWay, 0.7).normalize(); c.ord.blast(q.multiplyScalar(HOLLOW * rnd(0.85, 1)).add(H.at).add(c.at), STILL, rnd(120, 300), 0.8); } this.flash(this.d.copy(H.crackWay).multiplyScalar(1500), 2600, 1.1 * Math.exp(-this.t * 0.45));
    H.ember(500 + 1250 * smoothstep(0, 1.6, this.t) * (1 - smoothstep(3.2, 5.4, this.t)));
    const skip = this.t > 0.7 && (c.input.pressed('Space', 'Enter', 'Escape') || c.input.pressed('Mouse0')); if (this.t < 5.4 && !skip) return; this.state = 'out'; H.burn(null); this.said.clear(); c.shout(BOSS, SOFTLY.after); this.g.sound.won(); c.pay(5000, 'For ridding the belt of Mister Softly'); c.finish();
  }
  steer(dt: number, f: Flight): boolean {
    if (this.state !== 'cut') return false; const H = this.H!, o = H.outWay; f.quat.slerp(lookQuat(o, this.l.set(0, 1, 0).applyQuaternion(f.quat).clone(), new THREE.Quaternion()), damp(2, dt)); f.vel.lerp(this.d.copy(o).multiplyScalar(620), damp(2, dt)); f.pos.addScaledVector(f.vel, dt); return true;
  }
  camera(pos: V3, quat: THREE.Quaternion): number | null { if (this.state !== 'cut' || this.t < 0.35) return null; const k = this.t; pos.copy(this.cutAt).addScaledVector(this.H!.crackWay, k * 160); this.l.copy(this.cutTo).lerp(this.g.c.here, 0.12).sub(pos).normalize(); lookQuat(this.l, V(0, 1, 0), quat); if (this.g.c.world.quality) quat.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.012 * Math.sin(k * 31) * Math.exp(-k), 0.012 * Math.cos(k * 27) * Math.exp(-k), 0))); return 62; }

  // ------------------------------------------------------------ what the player is told

  goal(A: { title: string; step: string }) {
    const W = this.where, H = this.H; if (!H || this.state === 'out') return null; if (this.state === 'cut') { A.title = 'Out'; A.step = ''; return A; }
    if (this.lap >= 0) { const b = this.g.c.best(this.g.lap); A.title = clock(this.lap); A.step = `${W.core ? 'Out by the back' : W.back ? 'Out' : 'To the middle'}${b ? `. Best ${clock(b)}` : ''}`; return A; }
    if (this.state === 'dash') { A.title = 'Get out'; A.step = W.core ? 'The back tunnel is open. Hold Shift' : `${((this.outS - FROM) / 1000).toFixed(1)} km to the way out`; return A; }
    if (this.state === 'way') { A.title = this.won ? 'The hollow one' : 'The way in'; A.step = W.back ? 'This is the back way' : `${Math.max(0, (H.way.length - W.s) / 1000).toFixed(1)} km to the middle`; return A; }
    const n = this.parts.filter((p) => p.what === 'clamp' && p.hull > 0).length; A.title = 'The furnace'; A.step = this.won ? 'Nobody is home. Leave by either tunnel' : n ? 'Shoot the clamps that hold it up' : 'Shoot the furnace'; return A;
  }
  private marks = [0, 1, 2, 3, 4].map((i) => ({ key: `belt:c${i}`, pos: V(), label: 'Clamp', css: '#7fe6ff', edge: false })); private way = { key: 'belt:out', pos: V(), label: 'Way out', css: '#ffb45e', edge: true };
  /** True if there is nothing else worth pointing at. */
  sights(M: { key: string; pos: V3; label: string; sub?: string; css?: string; edge?: boolean }[]): boolean {
    const H = this.H, W = this.where, c = this.g.c; if (!H || this.state === 'out') return false; if (this.state === 'cut') return true;
    if (W.core && this.state === 'core' && !this.won) { for (const p of this.parts) if (p.what === 'clamp' && p.hull > 0) { const m = this.marks[p.i]!; m.pos.copy(p.pos); m.edge = M.length < 2; M.push(m); } }
    else { const R = W.back || this.state === 'dash' || W.core ? H.back : H.way, s = W.core ? H.back.length - 130 : R === H.back ? Math.max(0, W.s - 420) : Math.min(R.length, W.s + 420); (R.at(s, this.way.pos) as V3).add(H.at).add(c.at); this.way.label = W.core || W.back ? 'Way out' : ''; M.push(this.way); } return true;
  }
  dispose() { for (const s of this.crew) this.g.c.traffic?.remove(s.id); this.crew = []; }
}
