import * as THREE from 'three';
import { clamp, smoothstep } from '../../../core/math';
import { feast, frame, SEAT_SIDE, SEATS, seatAt, TABLE } from '../../../render/strange/house-ribbon';
import { lantern } from '../../../render/strange/house-things';
import { GOLD } from '../../../render/strange/house-hall';
import type { Act } from '../../field';
import { ARC, FLOORS, H, home, LEG, onArc, out, R, ROUND } from './plan';
import type { House } from './realm';
import { DINNER, table } from './story';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), m0 = new THREE.Matrix4();
const LONG = 12.5, MINE = 1;
/** The table, the lamp over it, and everybody sitting down. */
export class Dinner {
  private mesh!: THREE.Mesh; private upto = [0]; private crank!: THREE.Mesh; private lamp!: THREE.Group; private t = -1; private shown = -1; private seat: { yaw: number; pitch: number; t: number; line: number; next: number } | null = null; private back = 1; private from = { p: V(), q: new THREE.Quaternion() }; private seen = 0; private turn: number[];
  /** 0 dark to 1 lit. */ lit = 0;
  constructor(readonly h: House) { this.turn = h.ground.bends.map((b, k) => (V().setFromMatrixPosition(frame(k * LEG + ARC + 3, 1)).sub(V().setFromMatrixPosition(frame(k * LEG + ARC + 3))).dot(b.side) > 0 ? 1 : -1)); }
  private get over() { return this.h.c.has('table') || this.h.c.has('over'); }
  get held() { return this.t >= 0 || !!this.seat; }
  /** Still getting up: the key that did it is not for anything else. */
  get busy() { return this.back < 1; }
  get playing() { return this.t >= 0; }
  *make(): Generator<void, void> {
    const h = this.h, f = yield* feast(); this.upto = f.upto; this.mesh = new THREE.Mesh(f.geo, h.whole); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; h.keep(f.geo); h.bakes.push(f.geo); h.hall.add(this.mesh); yield;
    this.crank = h.mesh((J) => { J.mat('gilt', GOLD); J.rod([0, 0, 0], [0.3, 0, 0], 0.035, 0.035, 8); J.rod([0.3, -0.3, 0], [0.3, 0.3, 0], 0.03, 0.03, 6); J.rod([0.3, 0.3, 0], [0.52, 0.3, 0], 0.04, 0.045, 8); J.ball(0.3, 0, 0, 0.07, 8); }, h.moving); this.crank.matrixAutoUpdate = false; h.hall.add(this.crank);
    this.lamp = new THREE.Group(); this.lamp.add(h.mesh((J) => lantern(J), h.moving)); h.hall.add(this.lamp); if (this.over) this.lit = 1; this.lay(this.over ? ROUND : TABLE.part); this.hang();
  }
  private lay(m: number) { const n = clamp(Math.round(m / TABLE.part), 1, this.upto.length - 1); if (n !== this.shown) { this.shown = n; this.mesh.geometry.setDrawRange(0, this.upto[n]!); } }
  /** How much of it is out, metres. */
  private get out() { return this.over ? ROUND : this.t < 0 ? TABLE.part : TABLE.part + smoothstep(0.3, LONG - 1.5, this.t) * (ROUND - TABLE.part); }
  /** Whether it has got as far as somebody's chair. 6 is for the man with the parcel. */
  at(k: number) { return this.over || (this.t >= 0 && this.out > (k < 6 ? k * LEG + seatAt(k ? 2 : 2) : seatAt(3)) - TABLE.from + 0.5); }
  winder() { return V().setFromMatrixPosition(frame(TABLE.from - 0.5, 0)); }
  chair() { return V().setFromMatrixPosition(frame(seatAt(MINE), SEAT_SIDE + 0.5)); }
  private hang() {
    const has = this.h.c.has, g = this.lamp; if (this.over || this.t >= 0) { const k = this.over && this.t < 0 ? 1 : smoothstep(2.5, 9.5, this.t); g.visible = true; g.position.set(0, -H + 1.6 + k * (H - 1.6), 0); g.scale.setScalar(0.5 + 0.5 * k); g.rotation.set(0, this.h.c.time * 0.05, 0); }
    else { g.visible = !has('lamp'); g.position.set(...out(5, [8.8, 0.95 - H, 9.2])); g.scale.setScalar(0.42); }
  }
  start() { const { c } = this.h; this.t = 0; this.back = 0; this.from.p.copy(c.cam); this.h.sound.hit('carpet'); c.audio.confirm(); }
  update(dt: number) {
    const h = this.h, { c } = h, a = this.crank; m0.makeRotationX(this.t > 0 ? this.t * 7 : 0.5); a.matrix.copy(frame(TABLE.from + 0.1, 0.62, 0.55)).multiply(m0); a.matrixWorldNeedsUpdate = true; a.visible = this.over || c.has('parcel');
    if (this.t >= 0) {
      const was = this.t; this.t += dt; const t = this.t, on = (x: number) => was < x && t >= x; for (let k = 0; k < 7; k++) if (!(this.seen & (1 << k)) && this.at(k)) { this.seen |= 1 << k; h.sound.hit('chink', 0.3); for (let i = 0; i < 6; i++) h.dust(h.folk.at[k]!.clone(), 0.9); }
      if (on(3)) h.sound.hit('carpet', 0.3); if (on(9.6)) { h.sound.hit('lamp'); c.shake(0.05); } this.lit = smoothstep(9.6, 11, t); if (on(LONG)) { c.done('table'); c.finish(); }
      if (t > LONG + 4) { this.t = -1; this.back = 0; }
    } else if (this.back < 1) this.back = Math.min(1, this.back + dt / 1.4);
    if (this.over && this.t < 0) this.lit = 1; this.lay(this.out); this.hang(); if (this.lit > 0) { const g = this.lamp.position, k = this.lit; h.puffs.add(g.x, g.y, g.z, 9, [1, 0.72, 0.42], 0.05 * k); for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) h.puffs.add(g.x + d[0] * 1.6, g.y + d[1] * 1.6, g.z + d[2] * 1.6, 1.5, [1, 0.7, 0.36], 0.5 * k, true); }
    const s = this.seat; if (s) {
      s.t += dt; if (s.t > s.next) { const l = DINNER[s.line % DINNER.length]!; c.shout(FLOORS[l[0]]!.who, l[1]); s.line++; s.next = s.t + 5.2 + (s.line % DINNER.length ? 0 : 14); if (s.line % 3 === 0) h.sound.hit('chink', 0.2); }
      if (s.t > 0.4 && c.input.pressed('KeyE', 'Space', 'Escape')) { this.seat = null; this.back = 0; const p = V().setFromMatrixPosition(frame(seatAt(MINE), 2.35)); h.ground.set(0); c.put(p, V(...out(0, [0.3, 0, 1]))); }
    }
  }
  /** The view while the table goes round, and from a chair. */
  camera(p: V3, q: THREE.Quaternion): number | null {
    const h = this.h, own = p.clone(), oq = q.clone(); if (this.t >= 0) {
      // Three looks at it: where it starts, the whole house, and who is there.
      const t = this.t, a = V(), b = V(), up = V(0, 1, 0); let wide = 74; const on = (o: V3, s: number, side: number, h2: number) => o.setFromMatrixPosition(frame(s, side, h2));
      if (t < 3.4) { on(a, TABLE.from - 2.6 + t * 0.5, -1.9, 1.5 + t * 0.25); on(b, TABLE.from + 5 + t * 1.6, 0.4, 0.7 + t * 0.5); wide = 64; }
      else if (t < LONG) { a.set(4 - t * 0.5, -15 + t * 0.55, -19.5 + t * 0.35); b.set(-3 + t * 0.2, -4 + t * 0.35, 6); }
      else { const k = t - LONG; on(a, seatAt(-0.4) + k * 0.35, -1.7, 1.75 + k * 0.05); on(b, seatAt(3), 1.5, 1.45 + k * 0.12); wide = 62; }
      q.setFromRotationMatrix(m0.lookAt(h.toWorld(a, V()), h.toWorld(b, V()), up)); h.toWorld(a, p); const k = smoothstep(0, 1.2, t); if (k < 1) { p.lerpVectors(own, p.clone(), k); q.copy(oq.slerp(q, k)); } this.from.p.copy(p); this.from.q.copy(q); return wide;
    }
    const s = this.seat; if (s) { const i = h.c.input; s.yaw = clamp(s.yaw - i.dx * 0.0022, -1.5, 1.5); s.pitch = clamp(s.pitch - i.dy * 0.0022, -0.7, 1.25); const f = frame(seatAt(MINE), SEAT_SIDE - 0.12, 1.22); h.toWorld(V().setFromMatrixPosition(f), p); q.setFromRotationMatrix(f).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(s.pitch, Math.PI / 2 + s.yaw, 0, 'YXZ'))); if (s.t < 0.9) { const k = smoothstep(0, 0.9, s.t); p.lerpVectors(own, p.clone(), k); q.copy(oq.slerp(q, k)); } this.from.p.copy(p); this.from.q.copy(q); return 70; }
    if (this.back < 1) { const k = smoothstep(0, 1, this.back); p.lerpVectors(this.from.p, own, k); q.copy(this.from.q.clone().slerp(oq, k)); return 70; } return null;
  }
  sit() { this.seat = { yaw: 0, pitch: 0.12, t: 0, line: 0, next: 1.6 }; }
  acts(feet: V3, o: Act[]) {
    const h = this.h, has = h.c.has; if (h.where !== 'hall' || h.ground.down !== 0) return; const w = this.winder(); if (this.over) { const p = this.chair(); if (p.distanceTo(feet) < 4) o.push({ key: 'chair', pos: p, reach: 2, label: 'Sit down to dinner', do: () => this.sit() }); return; }
    if (w.distanceTo(feet) > 4) return; const lack = table(has).map((q) => ({ parcel: 'the crank', cloth: 'the cloth', lamp: 'the lamp' })[q]!), off = !has('c5') ? 'The carpet has to go all the way round first' : lack.length ? `It still needs ${lack.join(' and ')}` : null; o.push({ key: 'wind', pos: w, reach: 2.4, label: 'Wind out the table', hold: 1, off, do: () => this.start() });
  }
  /** Keeps people from walking through it. `p` is feet, by the floor they stand on. */
  collide(p: V3, r: number, d: number, corner: { k: number; along: number; side: V3 } | null) {
    const push = (s: number, w: number) => (Math.abs(s) < w + r ? (s < 0 ? -1 : 1) * (w + r) : s), full = this.over;
    if (corner) { if (!full) return; const s = corner.along * this.turn[corner.k]!, e = push(s, TABLE.half); if (e !== s) p.addScaledVector(corner.side, (e - s) * this.turn[corner.k]!); return; }
    const q = home(d, [p.x, p.y, p.z]); if (q[1] > 1.2 - H) return; const { t, side } = onArc(q[0], q[2]), lo = d || full ? -0.2 : TABLE.from, hi = full ? ARC + 0.2 : TABLE.from + TABLE.part; if (t < lo || t > hi || (d && !full) || Math.abs(side) > 3) return;
    let e = push(side, TABLE.half); if (full) for (let i = 0; i < SEATS; i++) if (Math.abs(t - seatAt(i)) < 0.36 + r && side > 0 && side < SEAT_SIDE + 0.4 + r) e = SEAT_SIDE + 0.4 + r; if (e === side) return;
    const x = q[0] + R, z = R - q[2], l = Math.hypot(x, z) || 1, m = (R - e) / l, o = out(d, [x * m - R, q[1], R - z * m]); p.set(o[0], o[1], o[2]);
  }
}
