import * as THREE from 'three';
import { TAU, clamp, damp, lerp, mixRgb, smoothstep, type Rgb } from '../../../core/math';
import type { Blow, Quarry, Target } from '../../munitions';
import { Clay } from './clay';
import { SPOT, WORMHOLES, v, type Ball, type V3 } from './plan';

/** A long soft body that bends along whatever path it is on: made lying along z, head at -z, and bent anew each frame. */
export class Bent {
  readonly mesh: THREE.Mesh; private p: Float32Array; private n: Float32Array; private z: number[] = []; private ring: Uint16Array; private X: V3[] = []; private Y: V3[] = []; private Z: V3[] = []; private O: V3[] = [];
  constructor(readonly geo: THREE.BufferGeometry, mat: THREE.Material) {
    this.p = (geo.attributes.position!.array as Float32Array).slice(); this.n = (geo.attributes.normal!.array as Float32Array).slice(); const seen = new Map<number, number>(), N = this.p.length / 3; this.ring = new Uint16Array(N);
    for (let i = 0; i < N; i++) { const k = Math.round(this.p[i * 3 + 2]! * 8); let r = seen.get(k); if (r === undefined) { r = this.z.length; seen.set(k, r); this.z.push(k / 8); this.X.push(v()); this.Y.push(v()); this.Z.push(v()); this.O.push(v()); } this.ring[i] = r; }
    (geo.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage); (geo.attributes.normal as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage); this.mesh = new THREE.Mesh(geo, mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
  }
  /** `at(z, o, up)`: where that much of the body is, and which way its back is. */
  bend(at: (z: number, o: V3, up: V3) => void) {
    const { X, Y, Z, O, z, p, n, ring } = this, q = v(), u = v(), P = this.geo.attributes.position!.array as Float32Array, M = this.geo.attributes.normal!.array as Float32Array;
    for (let r = 0; r < z.length; r++) { at(z[r]!, O[r]!, Y[r]!); at(z[r]! + 0.06, q, u); Z[r]!.copy(q).sub(O[r]!); if (Z[r]!.lengthSq() < 1e-9) Z[r]!.set(0, 0, 1); Z[r]!.normalize(); X[r]!.copy(Y[r]!).cross(Z[r]!); if (X[r]!.lengthSq() < 1e-6) X[r]!.set(1, 0, 0); X[r]!.normalize(); Y[r]!.copy(Z[r]!).cross(X[r]!); }
    for (let i = 0; i < ring.length; i++) { const r = ring[i]!, j = i * 3, a = X[r]!, b = Y[r]!, c = Z[r]!, o = O[r]!, x = p[j]!, y = p[j + 1]!, dz = p[j + 2]! - z[r]!, nx = n[j]!, ny = n[j + 1]!, nz = n[j + 2]!; P[j] = o.x + a.x * x + b.x * y + c.x * dz; P[j + 1] = o.y + a.y * x + b.y * y + c.y * dz; P[j + 2] = o.z + a.z * x + b.z * y + c.z * dz; M[j] = a.x * nx + b.x * ny + c.x * nz; M[j + 1] = a.y * nx + b.y * ny + c.y * nz; M[j + 2] = a.z * nx + b.z * ny + c.z * nz; }
    this.geo.attributes.position!.needsUpdate = this.geo.attributes.normal!.needsUpdate = true;
  }
}
/** Rounds along z: half width, half height, how high the middle rides. */
function loft(c: Clay, rows: readonly (readonly [z: number, w: number, h: number, y: number])[], n: number, paint: (a: number, up: number, z: number) => Rgb) {
  const at = c.count; rows.forEach(([z, w, h, y], i) => { const A = rows[Math.max(0, i - 1)]!, B = rows[Math.min(rows.length - 1, i + 1)]!, sl = -((B[1] + B[2]) - (A[1] + A[2])) / 2 / Math.max(0.01, B[0] - A[0]); for (let j = 0; j <= n; j++) { const a = (j / n) * TAU, s = Math.sin(a), k = Math.cos(a); c.vert(k * w, y + s * h, z, k / Math.max(w, 0.05), s / Math.max(h, 0.05), sl / Math.max(0.05, (w + h) / 2), paint(a, s, z)); } });
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < n; j++) { const o = at + i * (n + 1) + j, e = o + n + 1; c.i.push(o, e, o + 1, o + 1, e, e + 1); }
}

/** The whale. Seven metres of her, in thirty-two metres of sea. */
export class Whale {
  readonly body: Bent; /** Where she is, how high she rides, and how far round. */ private a = 0; private t = 0; private axis = v(0.28, 0.55, 0.79).normalize(); readonly at = v(); readonly up = v(); spout = 0; private calm = 0; private rise = 0;
  constructor(private b: Ball, mat: THREE.Material) {
    const c = new Clay(), back: Rgb = [0.055, 0.1, 0.17], belly: Rgb = [0.55, 0.6, 0.62]; c.mat('gloss', back, 0.6);
    loft(c, [[-3.6, 0.02, 0.02, 0.1], [-3.5, 0.42, 0.3, 0.08], [-3.1, 0.78, 0.62, 0.04], [-2.4, 0.98, 0.84, 0], [-1.4, 1.04, 0.92, 0], [-0.3, 0.98, 0.86, 0.02], [0.8, 0.74, 0.66, 0.08], [1.8, 0.44, 0.42, 0.16], [2.7, 0.2, 0.22, 0.24], [3.2, 0.1, 0.12, 0.28]], 20, (_a, up, z) => { const g = smoothstep(-0.05, -0.35, up + (z < -2 ? 0.06 : 0)), l = g * (z < 0.4 ? 0.82 + 0.18 * Math.sin(up * 40) : 1); return mixRgb(back, belly, l); });
    // Flukes, fins, a small hump, and an eye that has seen all of it.
    const fin = (pts: [number, number, number][]) => { c.mat('gloss', back, 0.6); for (const s of [1, -1]) { const at = c.count; for (const [x, y, z] of pts) c.vert(x * s, y, z, 0, 1, 0); for (let i = 1; i + 1 < pts.length; i++) s > 0 ? c.i.push(at, at + i, at + i + 1) : c.i.push(at, at + i + 1, at + i); } };
    fin([[0, 0.28, 3], [0.45, 0.32, 3.2], [1.25, 0.42, 3.9], [0.7, 0.34, 3.75], [0, 0.28, 3.6]]); fin([[0.85, -0.25, -2], [1.45, -0.5, -1.6], [1.95, -0.72, -0.7], [1.3, -0.5, -0.8], [0.8, -0.3, -1.1]]); c.mat('gloss', back, 0.6); c.at(0, 0.62, 1.1, () => c.ball(0, 0, 0, [0.09, 0.2, 0.3], 8));
    for (const s of [1, -1]) { c.mat('plain', [0.6, 0.62, 0.6]); c.ball(s * 0.93, 0.02, -2.5, [0.05, 0.1, 0.13], 8); c.mat('gloss', [0.01, 0.01, 0.015], 0); c.ball(s * 0.975, 0.02, -2.52, 0.055, 8); }
    this.body = new Bent(c.build(), mat); this.mv(0);
  }
  /** `near`: somebody is talking to her, or wants to. */
  private mv(dt: number) { const R = this.b.def.R, x = v(1, 0, 0).cross(this.axis).normalize(), y = this.axis.clone().cross(x), t = this.t; void dt;
    const at = (z: number, o: V3, up: V3) => { const a = this.a - z / R, h = -0.16 + 0.36 * Math.sin(t * 0.32 + z * 0.22) * (1 - this.calm) + 0.25 * this.rise + 0.1 * Math.sin(t * 1.6 + z * 0.9) * smoothstep(0, 3, z) * (1 - 0.5 * this.calm); up.copy(x).multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)); o.copy(up).multiplyScalar(R + h); };
    this.body.bend(at); at(-1.6, this.at, this.up); }
  update(dt: number, near: boolean, talk: boolean): boolean { this.t += dt; this.calm += ((near || talk ? 1 : 0) - this.calm) * damp(0.9, dt); this.rise += ((talk ? 1 : 0) - this.rise) * damp(1.2, dt); this.a += dt * (0.075 * (1 - 0.97 * this.calm)); this.mv(dt); this.spout -= dt; if (this.spout < -9) { this.spout = 1.6; return true; } return false; }
}

/** The goat: walks round her world one way, for good. */
export class Goat {
  readonly group = new THREE.Group(); private legs: THREE.Mesh[] = []; private head: THREE.Mesh; private a = 0; private t = 0; private look = 0; private axis = v(-0.5, 0.42, 0.75).normalize(); readonly at = v(); readonly up = v(); private pace = 1; readonly geos: THREE.BufferGeometry[] = [];
  constructor(private b: Ball, mat: THREE.Material) {
    const W: Rgb = [0.72, 0.68, 0.6], D: Rgb = [0.2, 0.14, 0.1], M = (fn: (c: Clay) => void) => { const c = new Clay(); fn(c); const g = c.build(), m = new THREE.Mesh(g, mat); this.geos.push(g); m.castShadow = m.receiveShadow = true; this.group.add(m); return m; };
    M((c) => { c.mat('plain', W); loft(c, [[-0.46, 0.02, 0.02, 0.72], [-0.44, 0.12, 0.13, 0.7], [-0.25, 0.17, 0.2, 0.66], [0.05, 0.19, 0.22, 0.64], [0.32, 0.17, 0.19, 0.66], [0.45, 0.08, 0.1, 0.7], [0.47, 0.01, 0.01, 0.7]], 12, (a, up) => mixRgb(W, D, smoothstep(0.75, 0.95, up) + (Math.sin(a * 13) > 0.8 ? 0.08 : 0))); c.mat('plain', W); c.at(0, 0.76, 0.46, () => c.leaf(0.16, 0.08, 0.3), 0, 0.5); });
    for (const [x, z] of [[-0.1, -0.3], [0.1, -0.3], [-0.1, 0.3], [0.1, 0.3]] as const) { const m = M((c) => { c.mat('plain', W); c.rod([0, 0.04, 0], [0, -0.26, 0], 0.045, 0.028, 6); c.mat('plain', D); c.rod([0, -0.26, 0], [0, -0.52, 0], 0.025, 0.03, 6); }); m.position.set(x, 0.52, z); this.legs.push(m); }
    this.head = M((c) => { c.mat('plain', W); c.rod([0, -0.08, 0.1], [0, 0.18, -0.08], 0.085, 0.07, 8); c.ball(0, 0.24, -0.16, [0.075, 0.085, 0.15], 10); c.mat('plain', D); c.ball(0, 0.2, -0.29, [0.045, 0.04, 0.04], 7); for (const s of [1, -1]) { c.mat('gloss', [0.02, 0.015, 0.01], 0); c.ball(s * 0.068, 0.265, -0.18, 0.016, 6); c.mat('plain', W); c.at(s * 0.06, 0.28, -0.08, () => c.leaf(0.14, 0.05, 0.3), 0, 0, -s * 1.9); c.mat('plain', [0.3, 0.25, 0.2]); c.tube([v(s * 0.035, 0.3, -0.1), v(s * 0.06, 0.4, -0.05), v(s * 0.075, 0.45, 0.05), v(s * 0.08, 0.44, 0.13)], [0.022, 0.018, 0.012, 0.004], 6); } c.mat('plain', [0.85, 0.82, 0.76]); c.at(0, 0.17, -0.24, () => c.leaf(0.15, 0.05, 0.2), 0, Math.PI - 0.2); }); this.head.position.set(0, 0.72, -0.4);
  }
  private scared = 0; /** Off she goes. */ fright() { this.scared = 3.5; }
  update(dt: number, feet: V3 | null) {
    this.t += dt * (this.scared > 0 ? 2.2 : 1); this.scared -= dt; const R = this.b.def.R, near = this.scared <= 0 && feet && feet.distanceTo(this.at) < 2.6; this.pace += ((near ? 0 : this.scared > 0 ? 5 : 1) - this.pace) * damp(3, dt); this.look += ((near ? 1 : 0) - this.look) * damp(3, dt); this.a += (dt * 0.62 * this.pace) / R;
    const x = v(1, 0, 0).cross(this.axis).normalize(), y = this.axis.clone().cross(x), u = this.up.copy(x).multiplyScalar(Math.cos(this.a)).addScaledVector(y, Math.sin(this.a)), f = x.multiplyScalar(-Math.sin(this.a)).addScaledVector(y, Math.cos(this.a)), z = f.negate(), X = u.clone().cross(z);
    this.group.matrixAutoUpdate = false; this.at.copy(u).multiplyScalar(R + this.b.ground(u)); this.group.matrix.makeBasis(X, u, z).setPosition(this.at); this.group.matrixWorldNeedsUpdate = true;
    const s = this.t * 7; this.legs.forEach((l, i) => (l.rotation.x = Math.sin(s + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.42 * Math.min(1.5, this.pace))); const graze = smoothstep(0.55, 0.8, Math.sin(this.t * 0.21)) * (1 - this.look); this.head.rotation.x = 0.08 * Math.sin(this.t * 1.3) - 1.1 * graze * 0 + 0.22 * this.look - 1.5 * graze; if (feet && this.look > 0.02) { const d = feet.clone().sub(this.at), k = Math.atan2(-d.dot(X), -d.dot(z)); this.head.rotation.y = clamp(k, -1.1, 1.1) * this.look; } else this.head.rotation.y *= 0.95;
  }
}

/** Seven tenths of a metre of sphinx. */
export function sphinx(c: Clay) {
  const S: Rgb = [0.66, 0.46, 0.25], G: Rgb = [0.85, 0.6, 0.2], B: Rgb = [0.08, 0.16, 0.36]; c.mat('stone', [0.55, 0.38, 0.22]); c.box(0, 0, 0, 0.56, 0.16, 1.05); c.box(0, 0.16, 0, 0.48, 0.05, 0.95);
  c.at(0, 0.21, 0, () => { c.mat('plain', S); loft(c, [[-0.24, 0.09, 0.13, 0.17], [-0.12, 0.115, 0.15, 0.16], [0.06, 0.1, 0.115, 0.13], [0.22, 0.13, 0.135, 0.13], [0.33, 0.1, 0.1, 0.11], [0.37, 0.01, 0.01, 0.1]], 12, () => S); c.ball(0, 0.17, -0.24, [0.09, 0.13, 0.05], 10); for (const s of [1, -1]) { c.rod([s * 0.08, 0.04, -0.12], [s * 0.08, 0.035, -0.42], 0.042, 0.036, 7); c.ball(s * 0.08, 0.035, -0.43, [0.045, 0.034, 0.055], 8); c.ball(s * 0.12, 0.09, 0.22, [0.05, 0.1, 0.12], 8); c.rod([s * 0.14, 0.03, 0.25], [s * 0.14, 0.028, 0.05], 0.036, 0.03, 7); } c.tube([v(0.05, 0.08, 0.36), v(0.17, 0.05, 0.38), v(0.21, 0.05, 0.24), v(0.2, 0.06, 0.12)], [0.02, 0.018, 0.016, 0.022], 6);
    c.at(0, 0.41, -0.22, () => { c.mat('plain', [0.6, 0.38, 0.2]); c.rod([0, -0.14, 0.02], [0, 0, 0], 0.05, 0.045, 8); c.ball(0, 0.035, -0.012, [0.07, 0.088, 0.075], 14); c.ball(0, 0.02, -0.088, [0.012, 0.018, 0.014], 6); c.mat('plain', [0.45, 0.16, 0.1]); c.ball(0, -0.015, -0.077, [0.022, 0.007, 0.01], 6); for (const s of [1, -1]) { c.mat('plain', [0.9, 0.88, 0.8]); c.ball(s * 0.028, 0.045, -0.076, [0.016, 0.009, 0.007], 6); c.mat('gloss', [0.02, 0.02, 0.03], 0); c.ball(s * 0.028, 0.045, -0.082, 0.007, 6); c.mat('gloss', B, 0.4); c.rod([s * 0.012, 0.061, -0.081], [s * 0.052, 0.054, -0.066], 0.004, 0.003, 4); }
      for (let i = 0; i < 9; i++) { c.mat('gloss', i % 2 ? B : G, 0.3); for (const s of [1, -1]) c.quad([s * 0.075, 0.09 - i * 0.026, -0.03], [s * 0.1, 0.085 - i * 0.026, 0.03], [s * 0.1, 0.06 - i * 0.026, 0.03], [s * 0.075, 0.064 - i * 0.026, -0.03]); } c.mat('gloss', B, 0.3); c.at(0, 0.04, 0.012, () => c.ball(0, 0.012, 0.004, [0.098, 0.088, 0.075], 12)); c.mat('gloss', G, 0.1); c.lathe([[0.083, 0.075], [0.081, 0.095]], 14); c.rod([0, 0.09, -0.07], [0, 0.15, -0.1], 0.009, 0.012, 6); c.rod([0, -0.045, -0.06], [0, -0.12, -0.085], 0.012, 0.009, 6); });
  });
}

/** What eats worlds. It goes in at one hole and out at another, and sooner or later some of it is in the open. */
export class Worm implements Quarry {
  readonly body: Bent; readonly long = 13; private path: V3[] = []; private ups: V3[] = []; private d = 0; /** Holds left before it lets go. */ grip = 3; gone = 0; private hole = 0; private limp = 0; private hurt = 0; private bitten = 0; private sulk = 1.5; readonly tail = v(); readonly tailUp = v(); readonly head = v(); private last = v();
  on: (what: 'bite' | 'rumble' | 'limp' | 'out' | 'wince', at: V3) => void = () => {};
  private target: Target;
  constructor(private b: Ball, mat: THREE.Material) {
    const c = new Clay(), A: Rgb = [0.62, 0.34, 0.26], B: Rgb = [0.4, 0.16, 0.16], P: Rgb = [0.75, 0.55, 0.42], L = this.long, rows: [number, number, number, number][] = [], n = 62; c.mat('gloss', A, 0.55);
    for (let i = 0; i <= n; i++) { const t = i / n, z = t * L, seg = 0.93 + 0.07 * Math.abs(Math.sin(z * 2.9)), w = (0.66 * smoothstep(-0.02, 0.05, t) * (1 - 0.72 * smoothstep(0.45, 1, t)) + 0.02) * seg * (t > 0.985 ? 0.4 : 1); rows.push([Math.round(z * 8) / 8, w, w * 0.94, 0]); } loft(c, rows.filter((r, i) => !i || r[0] > rows[i - 1]![0]), 16, (_a, up, z) => mixRgb(mixRgb(A, B, Math.abs(Math.sin(z * 2.9)) < 0.3 ? 0.85 : clamp(up, 0, 1) * 0.6), P, smoothstep(-0.3, -0.8, up)));
    // A mouth, all the way round.
    c.mat('plain', [0.1, 0.02, 0.03]); loft(c, [[0.125, 0.5, 0.48, 0], [0.5, 0.36, 0.35, 0], [0.75, 0.05, 0.05, 0]], 14, () => [0.12, 0.02, 0.03]); for (let k = 0; k < 2; k++) for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU + k * 0.28, r = 0.5 - k * 0.13; c.mat('gloss', [0.85, 0.78, 0.6], 0.4); c.at(Math.cos(a) * r, Math.sin(a) * r, 0.2 + k * 0.2, () => c.at(0, 0, 0, () => c.lathe([[0.055, 0], [0.001, 0.3]], 5), 0, -Math.PI / 2 + 0.2), 0, 0, 0); }
    for (const s of [1, -1]) { c.mat('glow', [1, 0.85, 0.35], 3); c.ball(s * 0.42, 0.4, 0.62, 0.075, 8); }
    // And a ring round its tail that anybody could get hold of.
    c.mat('plain', P); loft(c, [[L - 0.75, 0.13, 0.12, 0], [L - 0.62, 0.26, 0.25, 0], [L - 0.38, 0.27, 0.26, 0], [L - 0.25, 0.1, 0.1, 0]], 12, () => [0.9, 0.62, 0.4]);
    this.body = new Bent(c.build(), mat); const me = this; this.target = { key: this, mid: v(), r: 0.9, get dead() { return me.gone > 0; }, foe: true, blow: (b) => this.blow(b) }; this.plan(0); this.d = this.long * 0.2; this.lay();
  }
  /** Out of the hole it is in, over the ground, and down the best one for getting at somebody. */
  private plan(from: number, feet?: V3) {
    const R = this.b.def.R, S = WORMHOLES, a = S[from]!; let to = from, best = 1e9; const near = feet?.clone().normalize(); S.forEach((h, i) => { if (i === from) return; const ang = a.angleTo(h) * R; if (ang < 9 || ang > 26) return; const mid = a.clone().add(h).normalize(), k = (near ? mid.angleTo(near) * R : 0) + Math.random() * 5; if (k < best) { best = k; to = i; } }); if (to === from) to = (from + 1) % S.length;
    const h = S[to]!, ang = a.angleTo(h), n = Math.max(8, Math.ceil((ang * R) / 0.5)), ax = a.clone().cross(h).normalize(), wig = v(); const push = (p: V3, u: V3) => { this.path.push(p); this.ups.push(u); };
    // Up out of one, along with a loop or two, and in at the next.
    for (let i = 9; i > 0; i--) push(a.clone().multiplyScalar(R - i * 0.5), ax.clone()); for (let i = 0; i <= n; i++) { const t = i / n, w = Math.sin(t * Math.PI), u = a.clone().applyAxisAngle(ax, ang * t); wig.copy(ax).multiplyScalar(1.6 * Math.sin(t * TAU * 1.5) * w / R); u.add(wig).normalize(); push(u.clone().multiplyScalar(R + Math.max(this.b.ground(u), 0) + 0.45 + 1.5 * Math.max(0, Math.sin(t * Math.PI * (2 + (to % 2)))) * w), u.clone().lerp(ax, 1 - smoothstep(0, 0.12, w)).normalize()); } for (let i = 1; i < 10; i++) push(h.clone().multiplyScalar(R - i * 0.5), ax.clone());
    // Through the middle of things, where nobody sees.
    this.hole = to;
  }
  private get end() { return (this.path.length - 1) * 0.5; }
  private at(d: number, o: V3, up: V3) { const x = clamp(d / 0.5, 0, this.path.length - 1.001), i = Math.floor(x), t = x - i; o.lerpVectors(this.path[i]!, this.path[i + 1]!, t); up.lerpVectors(this.ups[i]!, this.ups[i + 1]!, t).normalize(); if (d < 0) o.addScaledVector(up, 0); }
  private lay() { this.body.bend((z, o, up) => this.at(this.d - z, o, up)); this.at(this.d, this.head, v()); this.at(this.d - this.long + 0.5, this.tail, this.tailUp); }
  /** Whether there is any tail to get hold of. */ get loose() { return !this.gone && this.tail.length() > this.b.def.R + 0.2; }
  get stunned() { return this.limp > 0; }
  pull(): boolean { this.grip--; this.limp = 0; this.hurt = 0; if (this.grip > 0) { this.on('wince', this.tail); this.d += 3; return false; } this.gone = 0.01; this.on('out', this.tail);
    // All of it, and up it goes.
    const u = this.head.clone().normalize(), s = this.path.length, start = Math.min(s - 2, Math.ceil(this.d / 0.5)); this.path.length = this.ups.length = start + 1; const p = this.path[start]!.clone(), x = v(u.y, u.z, u.x).cross(u).normalize(), y = u.clone().cross(x); for (let i = 1; i < 170; i++) { const t = i / 170, a = i * 0.16, r = 5 * smoothstep(0, 0.2, t) * (1 - 0.4 * t); this.path.push(p.clone().addScaledVector(u, 3 * Math.min(1, t * 8) + i * 0.33).addScaledVector(x, Math.sin(a) * r).addScaledVector(y, (1 - Math.cos(a)) * r)); this.ups.push(u.clone()); } return true; }
  private blow(b: Blow) { if (this.gone) return; this.hurt += b.damage; if (this.hurt > 90 && this.limp <= 0) { this.limp = 5; this.hurt = 0; this.on('limp', b.at.clone()); } }
  /** `feet` from the middle of its world, or null. Returns false once it is quite gone. */
  update(dt: number, feet: V3 | null, held = false): boolean {
    if (this.gone) { this.gone += dt; this.d = Math.min(this.d + dt * 10, this.end); this.lay(); return this.gone < 7; }
    this.limp -= dt; this.bitten -= dt; if (this.sulk > 0) { this.sulk -= dt; if (this.sulk <= 0) { this.on('rumble', WORMHOLES[this.hole]!); } return true; }
    const slow = this.limp > 0 ? 0 : held ? 0.16 : this.d > this.end - 6 ? 1.15 : 1; this.d += dt * 5.6 * slow * lerp(1, 1.12, (3 - this.grip) / 2);
    if (this.d - this.long > this.end - 1) { this.path = []; this.ups = []; const from = this.hole; this.plan(from, feet ?? undefined); this.d = 0; this.sulk = 1.1; this.on('rumble', WORMHOLES[from]!); }
    this.lay(); if (feet && this.bitten <= 0 && this.limp <= 0) { this.at(this.d - 0.3, this.last, v()); if (this.last.distanceTo(feet) < 1.7) { this.bitten = 3; this.on('bite', this.last); } }
    return true;
  }
  // Arena axes are the orchard's.
  private o = v(); private w = v();
  *beads(): Generator<V3> { for (let z = 0; z < this.long; z += 0.9) { this.at(this.d - z, this.o, this.w); this.o.add(this.b.c); yield this.o; } }
  line(from: V3, dir: V3, max: number) { if (this.gone || this.sulk > 0) return null; let best = max, hit = false; const q = v(); for (const p of this.beads()) { if (p.distanceTo(this.b.c) < this.b.def.R - 0.3) continue; q.copy(p).sub(from); const t = q.dot(dir); if (t < 0 || t > best) continue; if (q.addScaledVector(dir, -t).lengthSq() < 0.5) { best = Math.max(0, t - 0.5); hit = true; this.target.mid.copy(p); } } return hit ? { d: best, head: false, t: this.target } : null; }
  near(at: V3, r: number, out: Target[]) { if (this.gone || this.sulk > 0) return; let far = r + 0.7, hit = false; for (const p of this.beads()) { if (p.distanceTo(this.b.c) < this.b.def.R - 0.3) continue; const d = p.distanceTo(at); if (d < far) { far = d; hit = true; this.target.mid.copy(p); } } if (hit) out.push(this.target); }
}

/** What the worm was going to be, all along. */
export class Moth {
  readonly group = new THREE.Group(); private wings: THREE.Mesh[] = []; readonly geos: THREE.BufferGeometry[] = [];
  constructor(mat: THREE.Material) {
    const P: Rgb = [0.75, 0.62, 0.42], M = (fn: (c: Clay) => void) => { const c = new Clay(); fn(c); const g = c.build(), m = new THREE.Mesh(g, mat); this.geos.push(g); m.castShadow = true; this.group.add(m); return m; };
    M((c) => { c.mat('plain', P); loft(c, [[-1.3, 0.05, 0.05, 0], [-1.1, 0.28, 0.27, 0], [-0.6, 0.4, 0.4, 0], [0, 0.36, 0.36, 0], [0.9, 0.24, 0.24, -0.05], [1.8, 0.03, 0.03, -0.1]], 12, (_a, _u, z) => mixRgb(P, [0.35, 0.2, 0.15], Math.sin(z * 9) > 0.3 ? 0.7 : 0)); for (const s of [1, -1]) { c.mat('glow', [1, 0.85, 0.35], 4); c.ball(s * 0.2, 0.1, -1.2, 0.09, 7); c.mat('leaf', [0.8, 0.6, 0.35], 0.2); c.at(s * 0.1, 0.2, -1.25, () => c.leaf(1.1, 0.34, 0.5, 0.1, 4), -s * 0.5, -0.9); } });
    for (const s of [1, -1]) this.wings.push(M((c) => { const wing = (n: number, f: (t: number) => [number, number], col: Rgb, edge: Rgb) => { c.mat('leaf', col, 0); const at = c.vert(0, 0, 0, 0, 1, 0, col); for (let r = 1; r <= 3; r++) for (let i = 0; i <= n; i++) { const [x, z] = f(i / n), k = r / 3; c.vert(s * x * k, 0.12 * Math.sin(k * 3) - 0.02 * (i % 2), z * k, 0, 1, 0, r === 2 && i > n * 0.4 && i < n * 0.62 ? [0.12, 0.2, 0.5] : mixRgb(col, edge, r === 3 ? 0.9 : k * 0.3)); } for (let i = 0; i < n; i++) { c.i.push(at, at + 1 + i, at + 2 + i); for (let r = 0; r < 2; r++) { const o = at + 1 + r * (n + 1) + i, e = o + n + 1; c.i.push(o, e, o + 1, o + 1, e, e + 1); } } };
      wing(12, (t) => { const a = lerp(-1.25, 0.25, t), R = 4.4 * (1 - 0.22 * t) * (0.94 + 0.06 * Math.cos(t * 30)); return [Math.cos(a) * R, Math.sin(a) * R]; }, [0.85, 0.7, 0.45], [0.36, 0.16, 0.13]); wing(10, (t) => { const a = lerp(0.1, 1.35, t), R = 3 * (0.8 + 0.3 * Math.sin(t * 3)); return [Math.cos(a) * R, Math.sin(a) * R]; }, [0.9, 0.55, 0.4], [0.3, 0.12, 0.2]); }));
  }
  /** At `p`, going along `f`. */
  fly(p: V3, f: V3, t: number) { const z = f.clone().negate().normalize(), x = v(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x); this.group.matrixAutoUpdate = false; this.group.matrix.makeBasis(x, y, z).setPosition(p); this.group.matrixWorldNeedsUpdate = true; const w = 0.35 + 0.75 * Math.sin(t * 3.4); this.wings[0]!.rotation.z = w; this.wings[1]!.rotation.z = -w; }
}
export { SPOT };
