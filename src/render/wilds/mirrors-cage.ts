import * as THREE from 'three';
import { TAU, clamp } from '../../core/math';
import { K, Kit } from '../stationkit';
import type { World } from '../world';
import type { Rays } from './ghost-fx';
import type { Light } from './mirrors-light';
import { CAGE, COUNT, KEYS, PLACE, STAR, basis, bounce, facing, facingFrom, layout, plateGap, type Glass } from './mirrors-plan';
import { M, skin } from './mirrors-skin';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), c = V(), d = V(), X = V(), Y = V();
const GOLD = [0.8, 0.48, 0.14] as const, DARK = [0.16, 0.1, 0.05] as const, PALE = [0.7, 0.62, 0.5] as const;
const hex = (r: number, z: number, i: number): [number, number, number] => [Math.cos((i / 6) * TAU) * r, Math.sin((i / 6) * TAU) * r, z];

/** A mirror a kilometre from its middle to its corners, looking along +z. Near ones have rigging, a hut for whoever minds it, and lamps along the edge; far ones the outline of that. */
export function pane(near: boolean): Kit {
  const k = new Kit(); for (let i = 0; i < 6; i++) { k.mat([1, 1, 1], M.mirror).tri([0, 0, 22], hex(985, 22, i), hex(985, 22, i + 1)); k.mat([...GOLD], M.gold); k.tri([0, 0, -30], hex(985, -30, i + 1), hex(985, -30, i)); }
  const rim = (r0: number, r1: number, z0: number, z1: number) => { for (let i = 0; i < 6; i++) { const A = hex(r1, z0, i), B = hex(r1, z0, i + 1), C = hex(r1, z1, i + 1), D = hex(r1, z1, i), E = hex(r0, z1, i), G = hex(r0, z1, i + 1), H = hex(r0, z0, i), I = hex(r0, z0, i + 1); k.quad(A, B, C, D); k.quad(D, C, G, E); k.quad(H, I, B, A); k.quad(E, G, I, H); } };
  k.mat([...GOLD], M.gold); rim(960, 1040, -62, 48);
  if (!near) { k.mat([0.6, 0.35, 0.1], M.gold); for (let i = 0; i < 6; i++) { const w = (i / 6) * TAU, x = -Math.sin(w) * 34, y = Math.cos(w) * 34, p = hex(960, -40, i); k.tri([x, y, -30], [p[0], p[1], -40], [0, 0, -210]); k.tri([p[0], p[1], -40], [-x, -y, -30], [0, 0, -210]); } k.mat([...PALE], M.gold).tri([90, 0, -200], [-45, -78, -200], [-45, 78, -200]); return k; }
  k.mat([0.62, 0.36, 0.1], M.gold); rim(470, 500, -75, -30);
  for (let i = 0; i < 6; i++) {
    const p = hex(955, -55, i), q = hex(485, -60, i), nx = hex(485, -60, i + 1); k.mat([...GOLD], M.gold).truss([0, 0, -190], [q[0], q[1], -115], 46, 7); k.truss([q[0], q[1], -115], p, 34, 6); k.mat([...DARK], K.metal).rod([0, 0, -430], p, 3.2, 4); k.rod([0, 0, -430], q, 2.6, 4); k.rod([q[0], q[1], -115], [nx[0], nx[1], -60], 2.4, 4); k.rod(p, [nx[0], nx[1], -60], 2.4, 4);
    // Lamps along the edge, a street's length apart.
    const e = hex(1012, 50, i), f = hex(1012, 50, i + 1); for (let j = 0; j < 9; j++) { const t = j / 9; k.glow(j ? [1, 0.6, 0.25] : [1, 0.85, 0.6], j ? 5 : 16).box(e[0] + (f[0] - e[0]) * t, e[1] + (f[1] - e[1]) * t, 50, j ? 5 : 12, j ? 5 : 12, j ? 5 : 14); }
    // A walk round the edge, with a rail.
    k.mat([...PALE], M.gold).bar([e[0] * 1.005, e[1] * 1.005, 74], [f[0] * 1.005, f[1] * 1.005, 74], 1.6);
  }
  k.at(0, 0, 0, () => { k.mat([...GOLD], M.gold).lathe([[0, -10], [150, -10], [165, 60], [120, 130], [60, 165], [44, 300], [22, 420], [0, 440]], 14); k.glow([1, 0.62, 0.28], 9).lathe([[121, 100], [122, 118]], 14); }, 0, -Math.PI / 2);
  // The hut.
  k.at(560, 806, 40, () => { k.mat([0.5, 0.4, 0.3], M.wall, 3).box(0, 0, 0, 46, 40, 34); k.mat([0.35, 0.1, 0.06], M.roof); k.quad([-28, 38, 21], [28, 38, 21], [28, 62, 0], [-28, 62, 0]); k.quad([28, 38, -21], [-28, 38, -21], [-28, 62, 0], [28, 62, 0]); k.mat([0.3, 0.25, 0.2], K.metal).box(16, 48, 6, 6, 22, 6); }, 0, 0, -0.55);
  return k;
}

export type Mode = 'drift' | 'lily' | 'ripple' | 'open';
/** The thousand, turning; and the eight big ones, which turn when they are told to. */
export class Cage {
  readonly glass: Glass[]; readonly turn: Float32Array; private was: { mode: Mode; next: Mode; at: V3; t0: number } = { mode: 'drift', next: 'drift', at: V(), t0: -1e9 };
  /** Which way each big one faces, and how it looks. */ readonly keys = KEYS.map((q, i) => ({ n: V(), dir: V(0, 0, 1), i, p: q.p, r: q.r }));
  private far: THREE.Mesh<THREE.InstancedBufferGeometry>; private near: THREE.Mesh<THREE.InstancedBufferGeometry>; private farP: THREE.InstancedBufferAttribute; private farN: THREE.InstancedBufferAttribute; private nearP: THREE.InstancedBufferAttribute; private nearN: THREE.InstancedBufferAttribute; private ds: { i: number; d: number }[]; private trash: { dispose(): void }[] = []; private kick: Float32Array; private tick = 0; private cur: Float32Array;
  static readonly NEAR = 14; now = 0;
  constructor(world: World, private light: Light, group: THREE.Object3D, seed: number) {
    this.glass = layout(seed); const n = this.glass.length; this.turn = new Float32Array(n * 4); this.cur = new Float32Array(n * 3); this.kick = new Float32Array(n); const spot = new Float32Array(n * 4); this.glass.forEach((g, i) => { spot.set([g.p.x, g.p.y, g.p.z, g.r], i * 4); this.turn[i * 4 + 3] = g.seed; this.cur.set([g.lean.x, g.lean.y, g.lean.z], i * 3); });
    const mat = skin(light, world.tex.detail, 'glass'); this.trash.push(mat); mat.side = THREE.DoubleSide;
    const make = (kit: Kit, cap: number) => { const q = kit.build(), g = new THREE.InstancedBufferGeometry(); g.setIndex(q.index); for (const s of ['position', 'normal', 'uv', 'aCol', 'aL']) g.setAttribute(s, q.getAttribute(s)); const P = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage), N = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', P); g.setAttribute('aN', N); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.onBeforeRender = light.sync; this.trash.push(g, q); group.add(m); return { m, P, N }; };
    const F = make(pane(false), n + KEYS.length), H = make(pane(true), Cage.NEAR); this.far = F.m; this.farP = F.P; this.farN = F.N; this.near = H.m; this.nearP = H.P; this.nearN = H.N; this.ds = Array.from({ length: n + KEYS.length }, (_, i) => ({ i, d: 0 }));
    this.shadeN = new THREE.InstancedBufferAttribute(this.turn, 4).setUsage(THREE.DynamicDrawUsage); this.shadeP = new THREE.InstancedBufferAttribute(spot, 4);
    for (const k of this.keys) { k.dir.copy(k.p).negate().normalize(); this.face(k.i); } this.set('drift', V(), 0, true);
  }
  private shadeN: THREE.InstancedBufferAttribute; private shadeP: THREE.InstancedBufferAttribute;
  /** The light has to know what stands in its way. */
  shade() { this.light.shade(this.glass, this.shadeN, this.shadeP); }
  /** The order goes out from a place, and reaches the far ones last. */
  set(mode: Mode, from: V3, time: number, at_once = false) { if (this.was.next === mode && !at_once) return; this.was = { mode: this.was.next, next: mode, at: from.clone(), t0: at_once ? -1e9 : time }; }
  get mode() { return this.was.next; }
  /** Settles a big one's glass between where its light comes from and where it is to go. */
  face(i: number) { const k = this.keys[i]!, q = KEYS[i]!; c.copy(k.p); if (q.from >= 0) c.sub(KEYS[q.from]!.p); c.normalize(); facingFrom(c, k.dir, k.n); }
  /** Somebody has hit one. */
  ping(i: number) { if (i < this.kick.length) this.kick[i] = 1; }
  private want(i: number, mode: Mode, t: number, out: V3) {
    const g = this.glass[i]!, s = g.seed * 50; switch (mode) {
      case 'lily': a.copy(PLACE.lily.p).sub(g.p).normalize(); return facing(g.p, a, out);
      case 'ripple': { a.copy(g.p).divideScalar(-g.p.length()); b.set(a.z, 0, -a.x).normalize(); const w = Math.sin(t * 0.55 - a.y * 5 + Math.atan2(a.z, a.x) * 3); return out.copy(a).addScaledVector(b, 0.5 * w).addScaledVector(d.crossVectors(a, b), 0.35 * Math.cos(t * 0.4 + a.y * 6)).normalize(); }
      case 'open': a.copy(g.p).normalize(); b.set(a.z, 0.2, -a.x); b.addScaledVector(a, -b.dot(a)); return out.copy(b).addScaledVector(a, 0.15 * Math.sin(t * 0.7 + a.y * 9)).normalize();
      default: return out.copy(g.lean).addScaledVector(a.set(Math.sin(t * 0.11 + s), Math.sin(t * 0.083 + s * 2.1), Math.sin(t * 0.097 + s * 3.3)), 0.16).normalize();
    }
  }
  /** Which way one of the thousand throws its light. */
  ray(i: number, out: V3) { const g = this.glass[i]!; a.copy(g.p).normalize(); b.set(this.cur[i * 3]!, this.cur[i * 3 + 1]!, this.cur[i * 3 + 2]!); return bounce(a, b, out); }
  update(dt: number, time: number, cam: V3) {
    const n = this.glass.length, w = this.was, T = this.turn, C = this.cur, reach = (time - w.t0) * 17e3, k = Math.min(1, dt * 1.5); this.now = time;
    for (let i = 0; i < n; i++) {
      const g = this.glass[i]!, m = reach > g.p.distanceTo(w.at) ? w.next : w.mode, j = i * 3; this.want(i, m, time, c); if (this.kick[i]! > 0) { this.kick[i] = Math.max(0, this.kick[i]! - dt * 0.6); c.x += Math.sin(time * 21) * 0.09 * this.kick[i]!; c.y += Math.cos(time * 17) * 0.09 * this.kick[i]!; }
      const e = this.tick < 2 ? 1 : k; let x = C[j]! + (c.x - C[j]!) * e, y = C[j + 1]! + (c.y - C[j + 1]!) * e, z = C[j + 2]! + (c.z - C[j + 2]!) * e; const l = Math.sqrt(x * x + y * y + z * z); if (l < 1e-3) { x = c.x; y = c.y; z = c.z; } else { x /= l; y /= l; z /= l; } C[j] = x; C[j + 1] = y; C[j + 2] = z; T[i * 4] = x; T[i * 4 + 1] = y; T[i * 4 + 2] = z;
    }
    this.shadeN.needsUpdate = true;
    // The nearest few are drawn with everything on them.
    const D = this.ds; for (let i = 0; i < D.length; i++) { const o = D[i]!, p = o.i < n ? this.glass[o.i]!.p : KEYS[o.i - n]!.p, dx = p.x - cam.x, dy = p.y - cam.y, dz = p.z - cam.z; o.d = dx * dx + dy * dy + dz * dz; }
    for (let s = 0; s < Cage.NEAR; s++) { let m = s; for (let i = s + 1; i < D.length; i++) if (D[i]!.d < D[m]!.d) m = i; const q = D[s]!; D[s] = D[m]!; D[m] = q; }
    let nn = 0, nf = 0; const put = (P: THREE.InstancedBufferAttribute, N: THREE.InstancedBufferAttribute, at: number, i: number) => { const p = P.array as Float32Array, q = N.array as Float32Array, o = at * 4; if (i < n) { const g = this.glass[i]!; p[o] = g.p.x; p[o + 1] = g.p.y; p[o + 2] = g.p.z; p[o + 3] = g.r; q[o] = T[i * 4]!; q[o + 1] = T[i * 4 + 1]!; q[o + 2] = T[i * 4 + 2]!; q[o + 3] = g.seed; } else { const g = this.keys[i - n]!; p[o] = g.p.x; p[o + 1] = g.p.y; p[o + 2] = g.p.z; p[o + 3] = g.r; q[o] = g.n.x; q[o + 1] = g.n.y; q[o + 2] = g.n.z; q[o + 3] = (i - n) * 0.13; } };
    for (let i = 0; i < D.length; i++) { const o = D[i]!; if (i < Cage.NEAR && o.d < 1.7e8) put(this.nearP, this.nearN, nn++, o.i); else put(this.farP, this.farN, nf++, o.i); }
    this.near.geometry.instanceCount = nn; this.far.geometry.instanceCount = nf; this.near.visible = nn > 0; for (const q of [this.nearP, this.nearN, this.farP, this.farN]) q.needsUpdate = true; this.tick++;
  }
  /** The light some of the thousand throw about. */
  glints(rays: Rays, many: number, power: number, long: number) {
    const n = this.glass.length, step = Math.max(1, Math.floor(n / many)), lily = this.was.next === 'lily';
    for (let i = (step >> 1); i < n; i += step) { const g = this.glass[i]!; this.ray(i, d); const home = lily && (this.now - this.was.t0) * 17e3 > g.p.distanceTo(this.was.at) + 14e3, L = home ? g.p.distanceTo(PLACE.lily.p) : long * (0.6 + 0.8 * g.seed); c.copy(g.p).addScaledVector(d, L); const f = power * (home ? 1.5 : 0.35 + 0.9 * g.seed); rays.add(g.p, c, g.r * 0.72, home ? 90 : g.r * 1.25, [1, 0.8 - 0.12 * g.seed, 0.5 - 0.2 * g.seed], f, 0); }
  }
  /** Where a corner of a big one is: `w` 0 to 6 round the edge, `r` in its own radii. */
  corner(i: number, w: number, r: number, out: V3) { const k = this.keys[i]!; basis(k.n, i * 0.13, X, Y); const t = (w / 6) * TAU; return out.copy(k.p).addScaledVector(X, Math.cos(t) * r * k.r).addScaledVector(Y, Math.sin(t) * r * k.r); }
  gap(p: V3): number {
    let g = 1e9; for (const k of this.keys) g = Math.min(g, plateGap(p, k.p, k.n, k.r, 60)); const r = p.length(); if (r < 15e3) return Math.min(g, 16.5e3 - r, r - STAR); if (r > 33e3) return Math.min(g, r - 31e3);
    const T = this.turn; for (let i = 0; i < COUNT; i++) { const q = this.glass[i]!, dx = p.x - q.p.x, dy = p.y - q.p.y, dz = p.z - q.p.z, m = g + q.r + 60; if (dx > m || dx < -m || dy > m || dy < -m || dz > m || dz < -m) continue; a.set(T[i * 4]!, T[i * 4 + 1]!, T[i * 4 + 2]!); g = Math.min(g, plateGap(p, q.p, a, q.r * 0.93)); } return g;
  }
  /** The nearest pane a line meets: how far, and which (the big ones are counted after the thousand). */
  hit(from: V3, dir: V3, range: number): { t: number; i: number } | null {
    let t = range, at = -1; const n = this.glass.length, T = this.turn; if (from.lengthSq() > (CAGE + 12e3 + range) ** 2 && from.length() > 80e3) return null;
    const try_ = (p: V3, nx: number, ny: number, nz: number, r: number, i: number) => { const kx = p.x - from.x, ky = p.y - from.y, kz = p.z - from.z, q = kx * dir.x + ky * dir.y + kz * dir.z; if (q < -r || q > t + r || kx * kx + ky * ky + kz * kz - q * q > r * r) return; const k = dir.x * nx + dir.y * ny + dir.z * nz; if (Math.abs(k) < 1e-4) return; const s = (kx * nx + ky * ny + kz * nz) / k; if (s < 0 || s >= t) return; const x = dir.x * s - kx, y = dir.y * s - ky, z = dir.z * s - kz; if (x * x + y * y + z * z < r * r) { t = s; at = i; } };
    for (let i = 0; i < n; i++) try_(this.glass[i]!.p, T[i * 4]!, T[i * 4 + 1]!, T[i * 4 + 2]!, this.glass[i]!.r * 0.93, i); this.keys.forEach((k, i) => try_(k.p, k.n.x, k.n.y, k.n.z, k.r, n + i)); return at < 0 ? null : { t, i: at };
  }
  dispose() { for (const t of this.trash) t.dispose(); this.far.removeFromParent(); this.near.removeFromParent(); }
}
export { clamp };
