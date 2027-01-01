import * as THREE from 'three';
import { clamp, smoothstep } from '../../../core/math';
import { Mouth } from '../../../render/wilds/undertow-mouth';
import type { Model } from '../../../render/wilds/undertow-things';
import { Rng } from '../../../core/rng';
import type { FlightInput, Flight } from '../../flight';
import type { WildCtx, Wonder, WonderMaker } from '../kit';
import { MOUTH, Passage, armOf, crossing, glowOf, systemOf } from './passage';
import { starId, type Arm } from './course';
import { spinOf } from './ride';

const V = () => new THREE.Vector3();
interface Wreck { id: Model; r: number; a: number; h: number; size: number; seed: number }
/** A mouth among the stars, what goes round it, and the river behind it if there is anybody to ride it. */
class Undertow implements Wonder {
  readonly pass: Passage; readonly mouth: Mouth; private wrecks: Wreck[] = []; private q = new THREE.Quaternion(); private p = V(); private key = new THREE.Color(1.6, 1.5, 1.35); private all = new THREE.Color(); private shown = '';
  constructor(private c: WildCtx) {
    const star = c.world.sys.star, was = crossing.is; if (was && was.to && starId(was.to) === starId(star)) { this.pass = was; was.adopt(c); } else { was?.dispose(); this.pass = new Passage(c); }
    this.mouth = new Mouth(c.world, c.at, MOUTH, c.spot.seed, glowOf(star), true); const g = new Rng(c.spot.seed ^ 0x3ac); this.all.setRGB(...glowOf(star)).multiplyScalar(0.3).addScalar(0.03);
    for (let i = 0; i < 46; i++) this.wrecks.push({ id: g.weighted([['rock', 6], ['beam', 3], ['crate', 3]] as const), r: g.range(1.7, 6.2), a: g.next(), h: g.range(-0.25, 0.25), size: g.range(24, 110), seed: g.seed() });
    for (const [id, r, size] of [['carriage', 3.4, 1], ['lighthouse', 4.8, 1], ['hulk', 2.7, 0.0], ['clock', 5.6, 1]] as const) this.wrecks.push({ id, r, a: g.next(), h: g.range(-0.12, 0.12), size, seed: g.seed() });
  }
  get ready() { return this.pass.ready; }
  get shut() { return this.pass.inside; }
  get calm() { return true; }
  get engaged() { return this.pass.inside; }
  get beside() { return this.pass.inside; }
  get sub() { return this.pass.inside ? 'In the river' : 'A way to another star'; }
  update(dt: number, c: WildCtx) {
    const P = this.pass, inside = P.inside; P.update(dt); const deep = P.inside && (P.where === 'hollow' || P.where === 'over' || P.where === 'between' || P.ride.s > 5000); this.mouth.group.visible = !deep; this.mouth.hole = !P.inside; if (deep || !P.ready) return;
    const to = P.first; if (to && starId(to) !== this.shown) { this.shown = starId(to); this.mouth.show(to, systemOf(to)); } this.mouth.update(c.time); if (inside) return;
    // What goes round it, further in and faster all the time, until it is not there any more.
    const T = P.things, k = Math.pow(MOUTH, 1); T.begin(c.at); for (const w of this.wrecks) { const life = 260, f = (w.a + c.time / life) % 1, r = w.r * (1 - f * 0.86) + 0.6 * f, an = w.a * 40 + 9 * Math.log(8 / Math.max(r, 0.4)) + c.time * 0.02, gone = smoothstep(0.9, 1.08, r) * smoothstep(0, 0.05, f); if (gone <= 0.01) continue; this.p.set(Math.cos(an) * r, w.h * r, Math.sin(an) * r).multiplyScalar(k).add(c.at); spinOf(w.seed, c.time, 0.12, this.q); T.put(w.id, this.p, this.q, (w.size || 230 / T.radius('hulk')) * gone); }
    T.light(this.p.copy(c.at).negate().normalize(), this.key, this.all); T.end(c.time);
  }
  away() { this.pass.sound.hush(); }
  limit(p: THREE.Vector3) { const P = this.pass; if (P.where === 'hollow') return P.meet.limit(p); const d = p.distanceTo(this.c.at) - MOUTH; return d > 60e3 ? Infinity : clamp(d * 0.22, 520, 1e5); }
  gap(p: THREE.Vector3) { return this.pass.where === 'hollow' ? this.pass.meet.gap(p) : Infinity; }
  push(p: THREE.Vector3, _v: THREE.Vector3, out: THREE.Vector3) { const P = this.pass; if (P.where === 'hollow') return P.meet.push(p, out); if (P.where !== 'out') return out; const d = p.distanceTo(this.c.at) / MOUTH; return d > 7 ? out : out.copy(this.c.at).sub(p).normalize().multiplyScalar(34 * smoothstep(7, 1, d)); }
  wall(a: THREE.Vector3, b: THREE.Vector3, r: number) { return this.pass.where === 'hollow' ? this.pass.meet.wall(a, b, r) : Infinity; }
  foes() { return this.pass.where === 'hollow' ? this.pass.meet.foes() : NONE; }
  struck(id: string, damage: number) { this.pass.meet.struck(id, damage, this.c); }
  steer(dt: number, inp: FlightInput, f: Flight) { return this.pass.steer(dt, inp, f); }
  camera(pos: THREE.Vector3, quat: THREE.Quaternion, dt: number) { return this.pass.camera(pos, quat, dt); }
  goal() { return this.pass.inside ? this.pass.goal() : { title: 'The Undertow', step: 'Fly into the hole. It comes out at another star' }; }
  sights() { return this.pass.sights(); }
  prompts(): [string, string][] { const P = this.pass; return P.where === 'hollow' && P.meet.busy ? [['Space', 'Skip']] : P.inside ? [['Shift', 'Boost'], ['J', 'Leave the river']] : []; }
  held() { const w = this.pass.where; return w === 'over' || w === 'between' || (w === 'hollow' && this.pass.meet.busy) ? 'Not while the water has hold of the ship. Wait a few seconds' : null; }
  dispose() { this.mouth.dispose(); if (crossing.is !== this.pass) this.pass.dispose(); }
}
const NONE: never[] = [];
export type { Arm }; export { armOf };
const make: WonderMaker = (c) => new Undertow(c);
export default make;
