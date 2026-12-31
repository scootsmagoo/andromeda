import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { EYE, TOWN_Y, type DeepPlan } from '../../game/wilds/deep/plan';
import { Crowd, Mold, skin, type SkinShared } from './deep-skin';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), c = V(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), UP = V(0, 1, 0), m4 = new THREE.Matrix4();
/** Nose along `f`, back towards `up`: these all look down -Z. */
export function heading(f: V3, up: V3, out: THREE.Quaternion) { const z = c.copy(f).negate().normalize(), x = a.copy(up).cross(z); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize(); return out.setFromRotationMatrix(m4.makeBasis(x, b.copy(z).cross(x), z)); }

/** Balloon grazers: a ribbed bag of warm gas with a skirt, a small worried face, and a long set of ribbons to feel for lunch with. One metre is a radius. */
function grazer(p: DeepPlan) {
  const m = new Mold(), A = p.bag, B = p.bagTrim, dark: Rgb = [A[0] * 0.35, A[1] * 0.3, A[2] * 0.35];
  m.turned([[0, 1.02], [0.42, 0.95], [0.8, 0.66], [1, 0.16], [0.94, -0.3], [0.66, -0.68], [0.4, -0.9], [0.3, -1.02]], 48, 0.13, 12, (an, v) => { const s = Math.abs(Math.cos(an * 6)) ** 6, k = clamp(v * 1.5 - 0.15, 0, 1); m.paint([lerp(lerp(A[0], B[0], k), dark[0], s), lerp(lerp(A[1], B[1], k), dark[1], s), lerp(lerp(A[2], B[2], k), dark[2], s)], 0.05 * v, 1); });
  // Freckles round the shoulder, which shine when it is pleased.
  m.thin = 0; for (let i = 0; i < 24; i++) { const an = (i / 24) * 6.2832 + 0.13, h = 0.42 + 0.12 * (i % 3), r = Math.sqrt(1 - h * h) * 1.02; m.paint([p.lamp[0], p.lamp[1], p.lamp[2]], 2.4).at(Math.cos(an) * r, h, Math.sin(an) * r, () => m.turned([[0, 0.03], [0.028, 0], [0, -0.03]], 6)); }
  // A frill, in and out.
  m.net(84, 5, (u, v, o) => { const an = u * 6.2832, w = 1 + 0.16 * Math.sin(an * 14) * v; o.set(Math.cos(an) * (0.3 + v * 0.34) * w, -1 - v * 0.42 - 0.08 * Math.cos(an * 14) * v, Math.sin(an) * (0.3 + v * 0.34) * w); }, (_u, v) => { m.paint([lerp(A[0], B[0], v), lerp(A[1], B[1], v), lerp(A[2], B[2], v)], 0.12 * v, 1); m.sway = v * 0.3; });
  for (let i = 0; i < 13; i++) { const an = (i / 13) * 6.2832, L = i % 3 ? 2.3 : 4.4, r0 = 0.24; m.beat = an; m.net(1, 16, (u, v, o) => { const w = (u - 0.5) * 0.11 * (1 - v * 0.75); o.set(Math.cos(an) * (r0 + v * 0.1) - Math.sin(an) * w, -1.02 - v * L, Math.sin(an) * (r0 + v * 0.1) + Math.cos(an) * w); }, (_u, v) => { m.paint([lerp(dark[0], B[0], v), lerp(dark[1], B[1], v), lerp(dark[2], B[2], v)], v > 0.93 ? 1.6 : 0.06, 1); m.sway = v; }); }
  m.sway = 0; m.beat = 0; for (const s of [-1, 1]) { m.paint([0.03, 0.03, 0.04]).at(s * 0.34, -0.34, -0.93, () => m.turned([[0, 0.09], [0.055, 0.072], [0.088, 0], [0.055, -0.072], [0, -0.09]], 14), 0, 0, 0, 1.15); m.paint([1, 0.95, 0.8], 1.6).at(s * 0.32, -0.3, -1.02, () => m.turned([[0, 0.025], [0.024, 0], [0, -0.025]], 6)); }
  return m;
}
/** Kite rays: all wing. The span is two metres here. */
function kite(p: DeepPlan) {
  const m = new Mold(), A = p.ray, L = p.lamp, W: Rgb = [0.62, 0.62, 0.58];
  for (const s of [1, -1]) for (const under of [false, true]) m.net(16, 9, (u, v, o) => { const f = u, chord = 0.52 * (1 - f) ** 0.75 + 0.03, lead = -0.42 + f * f * 0.62 + 0.1 * Math.sin(f * 3.1), th = 0.075 * (1 - f) ** 1.4 * Math.sin(Math.PI * clamp(v, 0, 1)) ** 0.7; o.set(s * f, (under ? -0.7 : 1) * th, lead + v * chord * 1.7); }, (u, v) => { const band = Math.abs(u - 0.62) < 0.05 || v > 0.9; m.paint(under ? W : band ? L : [A[0] * (1 + u), A[1] * (1 + u), A[2] * (1 + u)], under ? 0.02 : band ? 0.9 : 0, 0.6); m.sway = u; }, (s > 0) === under);
  m.sway = 0; m.paint(A).rope([V(0, 0, 0.35), V(0, 0.01, 0.9), V(0, 0, 1.6), V(0, 0, 2.4)], (t) => 0.035 * (1 - t) + 0.004, 5, 4); m.paint(L, 2.5).at(0, 0, 2.42, () => m.turned([[0, 0.05], [0.035, 0], [0, -0.05]], 6));
  for (const s of [-1, 1]) { m.paint(A).rope([V(s * 0.12, 0, -0.38), V(s * 0.16, -0.02, -0.56), V(s * 0.1, -0.04, -0.68)], (t) => 0.035 * (1 - t * 0.6), 5, 3); m.paint(L, 2).at(s * 0.15, 0.03, -0.36, () => m.turned([[0, 0.025], [0.022, 0], [0, -0.025]], 6)); }
  return m;
}

interface Bag { home: V3; p: V3; v: V3; s: number; t: number; yaw: number; joy: number; puff: number }
interface Ray { p: V3; v: V3; f: V3; roll: number; t: number; slot: number; flock: number }
export class Life {
  readonly group = new THREE.Group(); private bags: Crowd; private rays: Crowd; readonly herd: Bag[] = []; readonly wing: Ray[] = []; private lead: { a: number; r: number; y: number; w: number; p: V3; f: V3 }[] = [];
  private bin: THREE.Material[];
  /** How many rays are flying with the ship, and for how long they have been. */ with = 0; together = 0;
  /** A grazer has been startled, or greeted: for whoever makes the noise. */ onCall: (what: 'puff' | 'coo' | 'join', p: V3) => void = () => {};
  constructor(shared: SkinShared, plan: DeepPlan, few: boolean) {
    const r = new Rng(plan.seed ^ 0x11fe), nb = few ? 22 : 38, nr = few ? 16 : 26;
    const bm = skin(shared, { many: true, both: true, paint: 'col *= 0.7 + 0.6 * textureLod(uVol, vM * 0.35 + vLit, 0.0).r; col = mix(col, col.brg, (fract(vLit * 7.3) - 0.5) * 0.35);', bend: 'float t = uTime * 0.9 + life.x, k = aSway.x; float br = sin(t * 0.8); p.xz *= 1.0 + 0.045 * br * (1.0 - k); p.y += 0.03 * br; p.x += (sin(t + aSway.y - k * 4.0) * 0.32 * k - life.w * k * k * 0.0); p.z += cos(t * 0.8 + aSway.y - k * 3.4) * 0.3 * k + life.w * k * k * 2.2; p.y += life.w * k * k * 1.0;' });
    const rm = skin(shared, { many: true, both: true, paint: 'wet = 0.4;', bend: 'float t = uTime * (2.0 + life.y) + life.x, f = aSway.x; float w = sin(t - f * 1.9) * 0.34 * f * (0.4 + f) + 0.12 * f * f; p.y += w; p.x *= 1.0 - 0.18 * f * abs(w); if (p.z > 0.4) p.x += sin(t * 0.8 - p.z * 2.0) * 0.1 * (p.z - 0.4); n.x -= sign(p.x) * cos(t - f * 1.9) * 0.4 * f;' });
    this.bin = [bm, rm]; this.bags = new Crowd(grazer(plan), bm, nb); this.rays = new Crowd(kite(plan), rm, nr); this.group.add(this.bags.mesh, this.rays.mesh);
    // Three herds on the slow air round the eye, and a few that have wandered over to the town to be fed.
    const mid = [0, 1, 2].map((i) => { const an = r.range(0, 6.28) + i * 2.1, d = EYE * r.range(0.38, 0.62); return V(Math.cos(an) * d, r.range(-6500, -1200), Math.sin(an) * d); }); mid.push(V(1500, TOWN_Y + 500, 900));
    for (let i = 0; i < nb; i++) { const k = i < 5 ? 3 : i % 3, s = i % 7 === 0 ? r.range(120, 165) : r.range(38, 92), h = V(r.range(-1, 1), r.range(-0.6, 0.6), r.range(-1, 1)).multiplyScalar(k === 3 ? 900 : 1500).add(mid[k]!); this.herd.push({ home: h, p: h.clone(), v: V(), s, t: r.range(0, 60), yaw: r.range(0, 6.28), joy: 0, puff: 0 }); }
    for (let k = 0; k < 2; k++) this.lead.push({ a: r.range(0, 6.28), r: EYE * (0.32 + k * 0.28), y: k ? -3800 : -7000, w: (k ? -1 : 1) * 170, p: V(), f: V(0, 0, -1) });
    for (let i = 0; i < nr; i++) { const k = i % 2, l = this.lead[k]!, p = V(Math.cos(l.a) * l.r, l.y, Math.sin(l.a) * l.r).add(V(r.range(-300, 300), r.range(-80, 80), r.range(-300, 300))); this.wing.push({ p, v: V(), f: V(0, 0, -1), roll: 0, t: r.range(0, 40), slot: i >> 1, flock: k }); }
  }
  private spook = 0;
  /** `me` and `vel` in the eye's axes; `nose` is which way the ship looks. */
  update(dt: number, t: number, me: V3, vel: V3, nose: V3, quat: THREE.Quaternion) {
    const speed = vel.length(); this.spook -= dt;
    this.herd.forEach((g, i) => {
      const k = i * 4, d = g.p.distanceTo(me); g.t += dt;
      a.set(Math.sin(t * 0.021 + g.t) * 220, Math.sin(t * 0.07 + g.t * 3) * 60, Math.cos(t * 0.017 + g.t) * 220).add(g.home).sub(g.p).multiplyScalar(0.05); if (a.lengthSq() > 900) a.setLength(30);
      // Something fast going by is a fright, and something slow is company.
      if (d < g.s * 2 + 60 + speed * 0.5 && speed > 160) { if (g.puff < 0.2 && this.spook < 0) { this.spook = 0.4; this.onCall('puff', g.p); } g.puff = 1; b.copy(g.p).sub(me).setLength(clamp(speed * 0.35, 30, 190)); a.add(b); }
      else if (d < 700 && speed < 160) { if (g.joy < 0.05 && this.spook < 0) { this.spook = 2.5; this.onCall('coo', g.p); } g.joy = Math.min(1, g.joy + dt * 0.5); a.add(b.copy(me).sub(g.p).setLength(clamp((d - g.s * 2.2) * 0.12, -20, 26))); g.yaw += Math.atan2(Math.sin(Math.atan2(-(me.x - g.p.x), -(me.z - g.p.z)) - g.yaw), Math.cos(Math.atan2(-(me.x - g.p.x), -(me.z - g.p.z)) - g.yaw)) * damp(0.8, dt); }
      g.joy = Math.max(0, g.joy - dt * 0.12); g.puff = Math.max(0, g.puff - dt * 0.4); g.v.lerp(a, damp(0.9, dt)); g.p.addScaledVector(g.v, dt);
      q.setFromAxisAngle(UP, g.yaw).multiply(q2.setFromAxisAngle(a.set(1, 0, 0), clamp(g.v.length() * 0.004, 0, 0.35))); this.bags.set(i, g.p, g.s * (1 + 0.07 * g.puff), q); this.bags.life[k] = g.t; this.bags.life[k + 1] = i * 0.13; this.bags.life[k + 2] = 0.5 + g.joy * 2.2 + 0.3 * Math.sin(g.t * 1.7); this.bags.life[k + 3] = clamp(g.v.length() / 160, 0, 0.8);
    });
    this.bags.send();
    this.lead.forEach((l) => { l.a += (l.w / l.r) * dt; a.copy(l.p); l.p.set(Math.cos(l.a) * l.r, l.y + Math.sin(l.a * 3) * 700, Math.sin(l.a) * l.r); if (dt > 0) l.f.copy(l.p).sub(a).normalize(); });
    // They like a ship that goes at their own sort of speed, and fall in behind its wings.
    const near = this.lead.map((_l, k) => { let n = 0; for (const w of this.wing) if (w.flock === k && w.p.distanceTo(me) < 1500) n++; return n; }), join = speed > 90 && speed < 1900 && me.y > -12500 && me.y < 3500, was = this.with; this.with = 0;
    for (let i = 0; i < this.wing.length; i++) {
      const w = this.wing[i]!, l = this.lead[w.flock]!, mine = join && (near[w.flock]! > 2 || w.p.distanceTo(me) < 1500), side = w.slot % 2 ? 1 : -1, rank = 1 + (w.slot >> 1); w.t += dt;
      if (mine) { this.with++; a.set(side * rank * 46 * (w.flock ? 1.2 : 1), 9 * rank + 10 * Math.sin(w.t * 0.8) + (w.flock ? 34 : -12), 30 + rank * 38).applyQuaternion(quat).add(me); b.copy(a).sub(w.p); const d = b.length(); b.setLength(Math.min(d * 1.6, 420)).add(vel); w.v.lerp(b, damp(d < 300 ? 5 : 2.2, dt)); }
      else { a.copy(l.f).cross(UP).normalize().multiplyScalar(side * rank * 70).addScaledVector(l.f, -rank * 60).add(l.p); a.y += Math.sin(w.t * 0.4) * 40; b.copy(a).sub(w.p); b.setLength(Math.min(b.length() * 0.6, 420)).addScaledVector(l.f, Math.abs(l.w)); w.v.lerp(b, damp(1.4, dt)); }
      // Out of the way of a ship coming through.
      const d = w.p.distanceTo(me); if (d < 55 && d > 0.1) w.v.addScaledVector(b.copy(w.p).sub(me).divideScalar(d), (55 - d) * dt * 60);
      w.p.addScaledVector(w.v, dt); const far = w.v.lengthSq() > 1; if (far) { b.copy(w.v).normalize(); const turn = c.copy(w.f).cross(b).y; w.roll += (clamp(turn * 14, -1, 1) - w.roll) * damp(3, dt); w.f.lerp(b, damp(6, dt)).normalize(); }
      heading(mine && speed > 200 ? b.copy(w.f).lerp(nose, 0.6) : w.f, UP, q).multiply(q2.setFromAxisAngle(a.set(0, 0, 1), w.roll)); const k = i * 4; this.rays.set(i, w.p, 26 + (w.slot % 4) * 5, q); this.rays.life[k] = w.t * 0.3 + i; this.rays.life[k + 1] = i % 5 * 0.12; this.rays.life[k + 2] = mine ? 1.7 : 0.7;
    }
    this.rays.send(); this.together = this.with > 3 ? this.together + dt : 0; if (this.with > 3 && was <= 3) this.onCall('join', me);
  }
  dispose() { this.bags.dispose(); this.rays.dispose(); for (const m of this.bin) m.dispose(); }
}
void smoothstep;
