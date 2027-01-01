import * as THREE from 'three';
import { clamp } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { BELL, type Fleet } from '../../../render/wilds/mirrors-fleet';
import { FLEET, PLACE, segGap } from '../../../render/wilds/mirrors-plan';
import { lookQuat } from '../../flight';
import type { WildCtx } from '../kit';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), O = V();
const a = V(), b = V(), q0 = new THREE.Quaternion();
export const SIDE = V().crossVectors(UP, FLEET).normalize(), TALL = V().crossVectors(FLEET, SIDE);
interface Boat { p: V3; v: V3; home: V3; q: THREE.Quaternion; heat: number; shade: number; dead: boolean; seed: number; wait: number; gun: number; size: number }
/** How long each thing stands the light before it goes, seconds. A full sun does it in less than half. */
const LAST = { boat: 0.42, shade: 1.15, winch: 1.9, bell: 7.5 }, STOP = 13e3;
export type Said = 'burn' | 'second' | 'third' | 'winch' | 'crack' | 'win' | 'fail';

/** Dunn & Dunn against a thousand mirrors. Three waves, and then the Extinguisher. Places are metres from the star. */
export class Battle {
  boats: Boat[] = []; wave = 0; /** What the flower has left, 0 to 1. */ bloom = 1; over = false; private rng = new Rng(5); private gap = 0; private bell: { p: V3; q: THREE.Quaternion; heat: number; w: { o: V3; heat: number; dead: boolean }[]; gone: number; swing: number } | null = null; private shards: { p: V3; v: V3; q: THREE.Quaternion; w: V3; t: number; s: number }[] = []; private told = 0; private said = new Set<string>();
  time = 0; kills = 0; /** Each time the flower goes dark they press a little less hard. */ private mercy = 1; /** Something is in the light just now, 0 to 1. */ bite = 0;
  constructor(private hard: boolean, private say: (w: Said, n: number) => void, private boom: (k: number) => void, private crack: () => void) {}
  /** The flat of their formation: across, up, and away from the flower. */
  private at(x: number, y: number, z: number) { return PLACE.lily.p.clone().addScaledVector(SIDE, x).addScaledVector(TALL, y).addScaledVector(FLEET, z); }
  start(n: number) {
    this.wave = n; this.bloom = Math.max(this.bloom, 0.75); this.boats = []; this.gap = 0; const add = (x: number, y: number, z: number, shade: boolean, wait = 0) => { const p = this.at(x, y, z); this.boats.push({ p, v: V(), home: this.at(x * 0.62, y * 0.8, STOP + Math.abs(x) * 0.25), q: new THREE.Quaternion(), heat: 0, shade: shade ? 1 : 0, dead: false, seed: this.rng.next(), wait, gun: 1 + this.rng.next() * 3, size: 2.7 }); };
    if (n === 1) for (let i = 0; i < 11; i++) { const s = i - 5; add(s * 2900, 1500 - Math.abs(s) * 620 + (i % 2) * 1400, 38e3 + Math.abs(s) * 1500, false); }
    if (n === 2) { for (let i = 0; i < 4; i++) add((i - 1.5) * 5200, (i % 2) * 2600 - 400, 36e3, true); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) add(s * (11e3 + i * 1500), 4200 - i * 1400, 41e3 + i * 2400, false, i * 1.1); }
    if (n === 3) { this.bell = { p: this.at(0, 2500, 56e3), q: lookQuat(FLEET.clone().negate(), UP, new THREE.Quaternion()), heat: 0, gone: -1, swing: 0, w: [0, 1, 2, 3].map((i) => { const w = (i / 4) * 6.2832 + 0.785; return { o: V(Math.cos(w) * BELL.r * 1.16, Math.sin(w) * BELL.r * 1.16, 120), heat: 0, dead: false }; }) }; for (let i = 0; i < 8; i++) add((i % 2 ? 1 : -1) * (7e3 + i * 900), (i - 3.5) * 1500, 44e3 + i * 3600, i % 4 === 3, i * 1.5); }
  }
  /** Of this wave, still to go. */
  get left() { let n = 0; for (const o of this.boats) if (!o.dead) n++; return n + (this.bell && this.bell.gone < 0 ? 1 : 0); }
  /** Where the bell is, or was. */ get bellWas(): V3 | null { return this.bell?.p ?? null; }
  get bellAt(): V3 | null { return this.bell && this.bell.gone < 0 ? this.bell.p : null; }
  get broken() { return !!this.bell && this.bell.gone >= 0; }
  get winches() { return this.bell ? this.bell.w.filter((o) => !o.dead).length : 0; }
  get glowing() { return this.bell?.heat ?? 0; }
  /** What most needs burning, to point at. */
  worst(): { p: V3; what: string } | null { if (this.bell && this.bell.gone < 0) { const w = this.bell.w.find((o) => !o.dead); if (w) return { p: this.winchAt(w, V()), what: 'Winch' }; return { p: this.bell.p, what: 'The Extinguisher' }; } let m: Boat | null = null, d = 1e9; for (const o of this.boats) if (!o.dead) { const q = o.p.distanceTo(PLACE.lily.p); if (q < d) { d = q; m = o; } } return m ? { p: m.p, what: m.shade > 0 ? 'Behind a parasol: full sun' : 'Recovery ship' } : null; }
  private winchAt(w: { o: V3 }, out: V3) { return out.copy(w.o).applyQuaternion(this.bell!.q).add(this.bell!.p); }
  /** `from`, `to` and the two widths are the sword; `full` is the whole sun. */
  update(dt: number, c: WildCtx, from: V3, to: V3, r0: number, r1: number, full: boolean) {
    this.time += dt; const L = from.distanceTo(to), power = full ? 2.6 : 1, soft = this.hard ? 0.72 : 1; this.bite = Math.max(0, this.bite - dt * 5);
    const lit = (p: V3, r: number) => { const d = segGap(p, from, to); if (d > 9e3) return 0; const z = p.distanceTo(from); return d < r0 + (r1 - r0) * Math.min(1, z / L) + r ? 1 : 0; }, W = c.at;
    for (const o of this.boats) {
      if (o.dead) continue; if ((o.wait -= dt) > 0) continue; a.subVectors(o.home, o.p); const far = a.length(), want = clamp(far * 0.19, 0, this.hard ? 1900 : 1500); a.divideScalar(Math.max(far, 1)).multiplyScalar(want); if (far < 4000) a.addScaledVector(SIDE, Math.sin(this.time * 0.5 + o.seed * 20) * 260).addScaledVector(TALL, Math.cos(this.time * 0.4 + o.seed * 30) * 170);
      o.v.lerp(a, Math.min(1, dt * 0.9)); o.p.addScaledVector(o.v, dt); b.copy(PLACE.lily.p).sub(o.p).normalize(); lookQuat(b, a.copy(UP).addScaledVector(SIDE, Math.sin(this.time * 0.6 + o.seed * 9) * 0.14).normalize(), q0); o.q.slerp(q0, Math.min(1, dt * 2));
      if (lit(o.p, 260 * o.size)) { this.bite = 1; if (o.shade > 0) { o.shade -= (dt * power) / (LAST.shade * (full ? 0.75 : 1.5)); o.heat = Math.min(0.35, o.heat + dt); if (o.shade <= 0) { c.ord.blast(b.copy(o.p).add(W), O, 260, 1); this.boom(0.5); } } else o.heat += (dt * power * soft) / LAST.boat; if (o.heat >= 1.15) this.kill(o, c); } else o.heat = Math.max(0, o.heat - dt * 0.35);
      // Near enough to shoot: wax seals, the size of carts, at the petals.
      if (o.dead || far > 9000 || !c.flying) continue; this.bloom -= dt * (this.hard ? 0.0125 : 0.0074 * this.mercy); if ((o.gun -= dt) < 0) { o.gun = 1.5 + Math.random() * 1.8; a.copy(PLACE.lily.p).add(b.randomDirection().multiplyScalar(1500)).addScaledVector(TALL, -900).sub(o.p).normalize(); c.ord.fire({ by: 'wild:mirrors-dunn', side: 78, kind: 'cannon', css: '#ff5a30', pos: b.copy(o.p).add(W), vel: O, dir: a, damage: 3, range: 16e3, speed: 2600 }); }
    }
    this.boats = this.boats.filter((o) => !o.dead); const B = this.bell;
    if (B && B.gone < 0) {
      const d = B.p.distanceTo(PLACE.lily.p), loose = B.w.every((o) => o.dead); if (d > 11e3) B.p.addScaledVector(FLEET, -dt * clamp((d - 9e3) * 0.05, 150, this.hard ? 1500 : 1200) * (loose ? 0.35 : 1)); else this.bloom -= dt * 0.045 * (this.hard ? 1 : this.mercy);
      B.swing += dt; const k = B.w.filter((o) => o.dead).length * 0.045 + (loose ? 0.1 : 0); lookQuat(a.copy(FLEET).negate().addScaledVector(SIDE, Math.sin(B.swing * 1.1) * k).addScaledVector(TALL, Math.cos(B.swing * 0.83) * k).normalize(), UP, B.q);
      B.w.forEach((o, i) => { if (o.dead) return; this.winchAt(o, b); if (lit(b, 520)) { this.bite = 1; o.heat += (dt * power * soft) / LAST.winch; if (o.heat > 1.1) { o.dead = true; b.add(W); c.ord.reactor(b, O, 500); c.shake(0.5); this.boom(1); this.kills++; this.say('winch', B.w.filter((q) => q.dead).length); } } else o.heat = Math.max(0, o.heat - dt * 0.12); void i; });
      if (loose) { if (lit(B.p, 1900)) { this.bite = 1; B.heat += (dt * power * soft) / LAST.bell; if (B.heat > 0.35 && !this.said.has('crack')) { this.said.add('crack'); this.say('crack', 0); } if (Math.random() < dt * 9 * B.heat) { a.randomDirection().multiplyScalar(BELL.r).applyQuaternion(B.q).add(B.p).add(W); c.ord.blast(a, O, 160 + 200 * Math.random(), 1); } if (B.heat > 1.15) this.shatter(c); } else B.heat = Math.max(0, B.heat - dt * 0.03); }
    } else if (B) { B.gone += dt; for (const s of this.shards) { s.t += dt; s.p.addScaledVector(s.v, dt); q0.setFromAxisAngle(s.w, dt * 0.7); s.q.premultiply(q0); } if (B.gone > 1.5 && !this.over) { this.over = true; this.say('win', 0); } }
    if (this.bloom <= 0 && !this.over) { this.bloom = 1; this.mercy *= 0.6; this.start(this.wave); if (this.wave === 3) c.ord.still(c.flight.pos, 60e3, 'player'); this.say('fail', 0); return; }
    if (!this.left && this.wave > 0 && this.wave < 3) { if ((this.gap += dt) > 2.6) { this.start(this.wave + 1); this.say(this.wave === 2 ? 'second' : 'third', 0); } }
  }
  private kill(o: Boat, c: WildCtx) { o.dead = true; this.kills++; const p = o.p.clone().add(c.at); c.ord.reactor(p, O, 420); c.ord.blast(p, o.v, 190, 1); this.boom(0.8); c.shake(0.22); if (this.kills % 5 === 2) this.say('burn', this.told++); }
  private shatter(c: WildCtx) {
    const B = this.bell!, W = c.at; B.gone = 0; this.crack(); c.shake(1.4); for (const o of this.boats) this.kill(o, c); this.boats = []; const r = new Rng(9);
    for (let i = 0; i < 46; i++) { const w = r.range(0, 6.283), t = r.next(), R = BELL.r * (1 - 0.8 * t), p = V(Math.cos(w) * R, Math.sin(w) * R, t * BELL.h), v = V(Math.cos(w), Math.sin(w), r.range(-0.8, 0.9)).multiplyScalar(r.range(260, 900)), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(Math.cos(w), Math.sin(w), -0.4).normalize()); p.applyQuaternion(B.q).add(B.p); v.applyQuaternion(B.q); this.shards.push({ p, v, q: B.q.clone().multiply(q), w: V(r.gauss(), r.gauss(), r.gauss()).normalize(), t: r.range(-2, 1), s: r.range(1.1, 2.3) }); }
    for (let i = 0; i < 9; i++) { const p = a.randomDirection().multiplyScalar(i ? 2200 : 0).add(B.p).add(W).clone(); c.ord.later(i * 0.13, p, O, (q) => c.ord.reactor(q, O, i ? 900 : 2600)); }
  }
  draw(f: Fleet) {
    for (const o of this.boats) { if (o.wait > 0) continue; f.add('cutter', o.p, o.q, o.size, o.heat, o.seed); if (o.shade > 0) f.add('parasol', o.p, o.q, o.size, (1 - o.shade) * 0.9, o.seed); }
    const B = this.bell; if (!B) return; if (B.gone < 0) { f.add('bell', B.p, B.q, 1, B.heat * 1.15, 0.3); for (const o of B.w) if (!o.dead) f.add('winch', this.winchAt(o, a), B.q, 2.1, o.heat, 0.5); } else for (const s of this.shards) f.add('shard', s.p, s.q, s.s, Math.max(0, 1.1 - Math.max(0, s.t) * 0.16), s.w.x);
  }
}
