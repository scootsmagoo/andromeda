import * as THREE from 'three';
import { TAU, type Rgb } from '../core/math';

/**
 * Plants out of leaves, stems and lumps, with nothing painted on: every vertex carries its colour, how far the wind moves it, how much it shines,
 * where it goes when the plant shuts, and what makes it do that. One material draws them all: see `verdant` in flora.ts.
 */
export type P3 = readonly [number, number, number];
/** What moves a vertex to where it goes when shut, or what else is special about it. */
export const MODE = { none: 0, /** Shut at night. */ day: 1, /** Shut by day. */ night: 2, /** Shuts when somebody is near. */ shy: 3, /** Gone when it has been picked, or has gone off. */ crop: 4, /** Shines when somebody is near. */ glow: 5, /** Turns to face them. */ watch: 6 } as const;
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const mixed = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export class Grow {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private s: number[] = []; private o: number[] = []; private k: number[] = []; private i: number[] = []; readonly limbs: number[] = [];
  private m = new THREE.Matrix4(); private nm = new THREE.Matrix3();
  /** How tall it is, for the wind and for the shade at the foot of it; how far the wind takes the top, metres; how dark it is down there. */ tall = 1; sway = 0.06; dark = 0.5;
  mode: number = MODE.none; /** How far it goes with the seasons, 0 to 1. */ leafy = 0; glow = 0; /** What it draws in to when it shuts, its own metres, if that is not said vertex by vertex. */ hub: THREE.Vector3 | null = null; /** Whether stems are to be walked round. */ hard = false;
  get count() { return this.p.length / 3; }
  at(x: number, y: number, z: number, fn: () => void, yaw = 0, pitch = 0, scale = 1, roll = 0) { const was = this.m; this.m = was.clone().multiply(new THREE.Matrix4().compose(v(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), v(scale, scale, scale))); fn(); this.m = was; }
  /** Does it with other settings, and puts them back. */
  as(o: Partial<Pick<Grow, 'mode' | 'leafy' | 'glow' | 'hub' | 'sway'>>, fn: () => void) { const was = { mode: this.mode, leafy: this.leafy, glow: this.glow, hub: this.hub, sway: this.sway }; Object.assign(this, o); if (o.hub) this.hub = o.hub.clone().applyMatrix4(this.m); fn(); Object.assign(this, was); }
  put(q: THREE.Vector3, n: THREE.Vector3, c: Rgb, o: { shut?: THREE.Vector3; glow?: number; shade?: number } = {}): number {
    const a = q.clone().applyMatrix4(this.m), b = n.clone().applyMatrix3(this.nm.getNormalMatrix(this.m)); if (b.lengthSq() < 1e-12) b.set(0, 1, 0); b.normalize(); const up = Math.max(0, a.y / this.tall), k = (this.dark + (1 - this.dark) * Math.min(1, up * 1.15)) * (o.shade ?? 1);
    this.p.push(a.x, a.y, a.z); this.n.push(b.x, b.y, b.z); this.c.push(c[0] * k, c[1] * k, c[2] * k); this.s.push(this.sway * Math.min(1.3, up) ** 1.6, o.glow ?? this.glow);
    const w = o.shut ? o.shut.clone().applyMatrix4(this.m).sub(a) : this.hub ? this.hub.clone().sub(a) : v(); this.o.push(w.x, w.y, w.z); this.k.push(this.mode, this.leafy); return this.p.length / 3 - 1;
  }
  tri(a: number, b: number, c: number) { this.i.push(a, b, c); }
  /** A strap of leaf from `a` along `d`, arching over. `fold` keels it; `round` turns its shading outwards, so that a tuft is one soft thing. `tip` is how wide it still is at the end. */
  leaf(a: P3, d: P3, len: number, wide: number, droop: number, c0: Rgb, c1: Rgb, o: { n?: number; round?: number; tip?: number; base?: number; fold?: number; shut?: P3; glow?: number } = {}) {
    const n = o.n ?? 3, t = v(...d).normalize(), side = v(0, 1, 0).cross(t); if (side.lengthSq() < 0.01) side.set(1, 0, 0.2); side.normalize(); const q = v(...a), nor = v(), root = v(...a), shut = o.shut ? v(...o.shut).normalize() : null; let prev = -1;
    for (let k = 0; k <= n; k++) {
      const f = k / n, w = wide * 0.5 * Math.max(o.tip ?? 0, (o.base ?? 0.35) * (1 - f) + (1 - (o.base ?? 0.35)) * Math.sin(Math.PI * Math.min(1, 0.06 + f * 0.94))) * (k === n && !o.tip ? 0 : 1), c = mixed(c0, c1, f);
      nor.crossVectors(t, side); if (nor.y < 0) nor.negate(); nor.lerp(v(q.x - root.x + t.x * 0.2, 0.5, q.z - root.z + t.z * 0.2).normalize(), o.round ?? 0.45); const sq = shut ? root.clone().addScaledVector(shut, f * len) : null, ex = o.glow === undefined ? {} : { glow: o.glow * f };
      if (k === n && !o.tip) { const l = this.put(q.clone(), nor, c, sq ? { shut: sq, ...ex } : ex); if (prev >= 0) this.tri(prev, prev + 1, l); break; }
      const lift = (o.fold ?? 0) * w, l = this.put(q.clone().addScaledVector(side, -w).add(v(0, lift, 0)), nor, c, sq ? { shut: sq.clone().addScaledVector(side, -w * 0.3), ...ex } : ex); this.put(q.clone().addScaledVector(side, w).add(v(0, lift, 0)), nor, c, sq ? { shut: sq.clone().addScaledVector(side, w * 0.3), ...ex } : ex);
      if (prev >= 0) { this.tri(prev, prev + 1, l); this.tri(prev + 1, l + 1, l); } prev = l; q.addScaledVector(t, len / n); t.y -= (droop / n) * (0.5 + f); t.normalize();
    }
  }
  /** A round stem through points. Given one thickness it tapers to `thin` of it. */
  stem(pts: readonly P3[], r: number | readonly number[], c: Rgb | ((f: number) => Rgb), o: { n?: number; thin?: number; ribs?: number; cap?: boolean; glow?: number; shut?: THREE.Vector3 } = {}) {
    const m = o.n ?? 4, q = pts.map((p) => v(...p)), N = q.length - 1, R = (k: number) => (typeof r === 'number' ? r * (1 + ((o.thin ?? 0.5) - 1) * (k / N)) : r[k]!), e = v(1, 0, 0.01), b = v(), t = v(), nor = v(); let prev = -1;
    if (this.hard) { const s = this.m.getMaxScaleOnAxis(); for (let k = 0; k < N; k++) this.limbs.push(...q[k]!.clone().applyMatrix4(this.m).toArray(), ...q[k + 1]!.clone().applyMatrix4(this.m).toArray(), R(k) * s, R(k + 1) * s); }
    for (let k = 0; k <= N; k++) {
      t.copy(q[Math.min(k + 1, N)]!).sub(q[Math.max(k - 1, 0)]!).normalize(); e.addScaledVector(t, -e.dot(t)); if (e.lengthSq() < 1e-6) e.set(0, 0, 1).addScaledVector(t, -t.z); e.normalize(); b.crossVectors(t, e); const first = this.count, col = typeof c === 'function' ? c(k / N) : c;
      for (let j = 0; j <= m; j++) { const a = (j / m) * TAU, rib = o.ribs ? (j % 2 ? 1 - o.ribs : 1) : 1; nor.copy(e).multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a)); this.put(q[k]!.clone().addScaledVector(nor, R(k) * rib), nor, col, { shade: o.ribs && j % 2 ? 0.6 : 1, ...(o.glow !== undefined ? { glow: o.glow } : {}), ...(o.shut ? { shut: o.shut } : {}) }); }
      if (prev >= 0) for (let j = 0; j < m; j++) { this.tri(prev + j, prev + j + 1, first + j); this.tri(first + j, prev + j + 1, first + j + 1); } prev = first;
    }
    if (o.cap) { const l = this.put(q[N]!.clone().addScaledVector(t, R(N) * 0.5), t, typeof c === 'function' ? c(1) : c); for (let j = 0; j < m; j++) this.tri(prev + j, prev + j + 1, l); }
  }
  /** Something round, squashed by `sq`, cut off below at `cut` of the way down (1 is a whole ball). `lump` roughens it. */
  blob(x: number, y: number, z: number, r: number, c: Rgb | ((up: number) => Rgb), o: { sq?: P3; n?: number; m?: number; cut?: number; lump?: number; glow?: number } = {}) {
    const n = o.n ?? 6, m = o.m ?? Math.max(2, Math.round(n * 0.6)), s = o.sq ?? [1, 1, 1], first = this.count, L = o.lump ?? 0, d = v();
    for (let j = 0; j <= m; j++) for (let k = 0; k <= n; k++) { const a = ((k % n) / n) * TAU + j * 0.4, b = (j / m) * Math.PI * (o.cut ?? 1), q = 1 + L * Math.sin(a * 3 + j * 2.1 + x * 9) * Math.sin(b); d.set(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)); const col = typeof c === 'function' ? c(Math.cos(b)) : c; this.put(v(x + d.x * r * s[0] * q, y + d.y * r * s[1] * q, z + d.z * r * s[2] * q), d.set(d.x / s[0], d.y / s[1], d.z / s[2]).normalize(), col, { shade: 0.72 + 0.28 * Math.cos(b), ...(o.glow !== undefined ? { glow: o.glow } : {}) }); }
    for (let j = 0; j < m; j++) for (let k = 0; k < n; k++) { const a = first + j * (n + 1) + k, b = a + n + 1; if (j) this.tri(a, a + 1, b); if (j < m - 1 || (o.cut ?? 1) < 1) this.tri(a + 1, b + 1, b); }
  }
  /** Petals round a point, leaning `lean` out from straight up (TAU / 4 is flat), which fold up over the middle when they shut. */
  petals(x: number, y: number, z: number, n: number, len: number, wide: number, lean: number, c0: Rgb, c1: Rgb, o: { turn?: number; cup?: number; glow?: number; notch?: number } = {}) {
    const at = v(x, y, z), up = v(0, 1, 0);
    for (let k = 0; k < n; k++) {
      const a = (o.turn ?? 0) + (k / n) * TAU, out = v(Math.cos(a), 0, Math.sin(a)), side = v(-out.z, 0, out.x), d = out.clone().multiplyScalar(Math.sin(lean)).addScaledVector(up, Math.cos(lean)), nor = up.clone().multiplyScalar(Math.sin(lean)).addScaledVector(out, -Math.cos(lean) * 0.5).addScaledVector(up, 0.3).normalize(), cup = (o.cup ?? 0.15) * len;
      const shut = (f: number, w: number) => at.clone().addScaledVector(up, len * f * 0.94).addScaledVector(out, len * 0.13 * Math.sin(Math.PI * Math.min(1, f + 0.15))).addScaledVector(side, w * 0.5), mid = at.clone().addScaledVector(d, len * 0.6), e = { glow: o.glow ?? this.glow };
      const p0 = this.put(at, nor, [c0[0] * 0.7, c0[1] * 0.7, c0[2] * 0.7], { shut: at, ...e }), p1 = this.put(mid.clone().addScaledVector(side, -wide / 2).addScaledVector(up, cup * 0.6), nor, mixed(c0, c1, 0.6), { shut: shut(0.6, -wide / 2), ...e }), p2 = this.put(mid.clone().addScaledVector(side, wide / 2).addScaledVector(up, cup * 0.6), nor, mixed(c0, c1, 0.6), { shut: shut(0.6, wide / 2), ...e }), p3 = this.put(at.clone().addScaledVector(d, len * (1 - (o.notch ?? 0))).addScaledVector(up, cup), nor, c1, { shut: shut(1, 0), ...e });
      this.tri(p0, p1, p2); this.tri(p1, p3, p2);
    }
  }
  /** A grid of points, `w` + 1 across. Normals from the lie of it. */
  sheet(w: number, h: number, f: (i: number, j: number) => { p: P3; c: Rgb; glow?: number; shut?: P3 }) {
    const first = this.count, pts = Array.from({ length: (w + 1) * (h + 1) }, (_, k) => f(k % (w + 1), Math.floor(k / (w + 1)))), P = (i: number, j: number) => v(...pts[Math.max(0, Math.min(h, j)) * (w + 1) + Math.max(0, Math.min(w, i))]!.p);
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const q = pts[j * (w + 1) + i]!, nor = P(i, j + 1).sub(P(i, j - 1)).cross(P(i + 1, j).sub(P(i - 1, j))); if (nor.lengthSq() < 1e-12) nor.set(0, 1, 0); nor.normalize(); if (nor.y < 0) nor.negate(); this.put(v(...q.p), nor, q.c, { ...(q.glow !== undefined ? { glow: q.glow } : {}), ...(q.shut ? { shut: v(...q.shut) } : {}) }); }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = first + j * (w + 1) + i, b = a + w + 1; this.tri(a, b, a + 1); this.tri(a + 1, b, b + 1); }
  }
  /** `reach` is which of the distances it is gone by: 0 what is underfoot, 1 shrubs, 2 never. */
  build(reach: number): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), N = this.count, f = (n: string, a: number[], w: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, w)), k = new Float32Array(N * 3); for (let i = 0; i < N; i++) { k[i * 3] = this.k[i * 2]!; k[i * 3 + 1] = this.k[i * 2 + 1]!; k[i * 3 + 2] = reach; }
    f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('aSway', this.s, 2); f('aShut', this.o, 3); g.setAttribute('aMode', new THREE.BufferAttribute(k, 3)); g.setIndex(this.i); g.userData.limbs = this.limbs; return g;
  }
}
