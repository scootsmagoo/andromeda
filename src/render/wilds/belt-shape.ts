import * as THREE from 'three';
import { TAU, clamp, saturate } from '../../core/math';
import { Noise } from '../../core/noise';
import { Rng, hash32 } from '../../core/rng';
import { sdfMesh, smin, type P3, type Sdf } from '../life-mesh';

/** The rocks of a belt: what sorts of belt there are, and a dozen shapes of rock for each, as a mesh at three finenesses and as a grid of distances to bump into. */
export type BeltKind = 'ice' | 'iron' | 'carbon' | 'crystal' | 'wreck';
export const KINDS: readonly BeltKind[] = ['iron', 'ice', 'crystal', 'carbon', 'wreck'];
type Rgb = readonly [number, number, number];
export interface BeltLook {
  /** Two sorts of stone, crystal or clear ice, what glows in the seams, and the dust between. */ a: Rgb; b: Rgb; gem: Rgb; ore: Rgb; dust: Rgb;
  /** Flat faces a rock is struck with, how rough it is, and how many craters it has. */ faces: number; rough: number; pits: number; gems: number;
  /** How much of a shine it has. */ gloss: number;
}
export const LOOKS: Record<BeltKind, BeltLook> = {
  ice: { a: [0.62, 0.72, 0.8], b: [0.2, 0.36, 0.5], gem: [0.3, 0.62, 0.8], ore: [0.25, 1.1, 1.7], dust: [0.62, 0.8, 1], faces: 15, rough: 0.07, pits: 3, gems: 0, gloss: 0.42 },
  iron: { a: [0.36, 0.19, 0.105], b: [0.13, 0.09, 0.075], gem: [0.5, 0.3, 0.1], ore: [2, 0.62, 0.1], dust: [1, 0.66, 0.4], faces: 9, rough: 0.12, pits: 9, gems: 0, gloss: 0.3 },
  carbon: { a: [0.1, 0.094, 0.092], b: [0.21, 0.175, 0.145], gem: [0.3, 0.1, 0.05], ore: [2, 0.24, 0.05], dust: [0.72, 0.62, 0.56], faces: 6, rough: 0.14, pits: 13, gems: 0, gloss: 0.2 },
  crystal: { a: [0.2, 0.155, 0.25], b: [0.09, 0.085, 0.13], gem: [0.34, 0.16, 0.85], ore: [0.75, 0.3, 2.2], dust: [0.7, 0.6, 1], faces: 11, rough: 0.1, pits: 4, gems: 7, gloss: 0.3 },
  wreck: { a: [0.27, 0.2, 0.15], b: [0.13, 0.115, 0.105], gem: [0.2, 0.3, 0.2], ore: [0.3, 1.25, 1.1], dust: [0.86, 0.78, 0.6], faces: 11, rough: 0.12, pits: 6, gems: 0, gloss: 0.25 },
};
export const kindOf = (seed: number, home: boolean): BeltKind => (home ? 'iron' : KINDS[(hash32(seed, 0xbe17) >>> 0) % KINDS.length]!);

const smax = (a: number, b: number, k: number) => -smin(-a, -b, k), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ball = (r: Rng) => { const z = r.range(-1, 1), a = r.range(0, TAU), q = Math.sqrt(1 - z * z); return V(Math.cos(a) * q, z, Math.sin(a) * q); };

/** Distances from a rock about 1 across its radius, on a grid. Outside the grid it is as far as the ball round it. */
export class Shape {
  private g: Float32Array; readonly n: number; private k: number;
  /** Mesh at each fineness, finest first. */ lods: THREE.BufferGeometry[] = [];
  constructor(readonly half: number, readonly cell: number, /** Farthest out it goes. */ public reach = 1) { this.n = Math.ceil((half * 2) / cell) + 1; this.g = new Float32Array(this.n ** 3).fill(1); this.k = 1 / cell; }
  *fill(f: Sdf): Generator<void> {
    const { n, half, cell, g } = this, B = 4, far = cell * B * 0.87; let busy = 0; this.reach = 0;
    for (let k = 0; k < n; k += B) for (let j = 0; j < n; j += B) for (let i = 0; i < n; i += B) {
      const m = (B - 1) / 2, d = f((i + m) * cell - half, (j + m) * cell - half, (k + m) * cell - half), near = Math.abs(d) < far * 1.6;
      for (let c = k; c < Math.min(n, k + B); c++) for (let b = j; b < Math.min(n, j + B); b++) for (let a = i; a < Math.min(n, i + B); a++) {
        const x = a * cell - half, y = b * cell - half, z = c * cell - half, v = near ? f(x, y, z) : d; g[a + (b + c * n) * n] = v; if (v < cell * 0.5) this.reach = Math.max(this.reach, Math.hypot(x, y, z));
      }
      if ((busy += near ? 64 : 1) > 300) { busy = 0; yield; }
    }
  }
  at(x: number, y: number, z: number): number {
    const h = this.half - 1e-4, n = this.n; if (Math.abs(x) >= h || Math.abs(y) >= h || Math.abs(z) >= h) return Math.max(0.05, Math.hypot(x, y, z) - this.reach);
    const u = (x + this.half) * this.k, v = (y + this.half) * this.k, w = (z + this.half) * this.k, i = u | 0, j = v | 0, k = w | 0, a = u - i, b = v - j, c = w - k, g = this.g, o = i + (j + k * n) * n, p = o + n, q = o + n * n, r = q + n;
    const e = g[o]! + (g[o + 1]! - g[o]!) * a, f = g[p]! + (g[p + 1]! - g[p]!) * a, s = g[q]! + (g[q + 1]! - g[q]!) * a, t = g[r]! + (g[r + 1]! - g[r]!) * a, l = e + (f - e) * b;
    return l + (s + (t - s) * b - l) * c;
  }
  dispose() { for (const g of this.lods) g.dispose(); this.lods = []; }
}

interface Plan { rock: Sdf; /** Crystal, if there is any. */ gem: Sdf | null }
/** What a rock is like. `how`: 0 boulders; from 1, mountains: cratered, ridged, with a hole through it, and two that have grown together with a window between. */
export function plan(kind: BeltKind, seed: number, how: number): Plan {
  const L = LOOKS[kind], r = new Rng(seed), n = new Noise(r.seed()), big = how > 0, lumps: { at: P3; r: number; s: P3 }[] = [];
  const twin = how === 4, count = twin ? 2 : how === 2 ? 3 : r.int(1, big ? 2 : 3);
  for (let i = 0; i < count; i++) { const d = ball(r), off = twin ? (i ? -0.5 : 0.5) : i * 0.42; lumps.push({ at: twin ? [off, i * 0.12, 0] : [d.x * off, d.y * off * 0.6, d.z * off], r: twin ? 0.56 : i ? r.range(0.45, 0.7) : 0.84, s: [r.range(0.8, 1.12), r.range(0.68, 0.95), r.range(0.8, 1.1)] }); }
  const cuts = Array.from({ length: L.faces }, () => { const d = ball(r); return { d, k: r.range(0.62, 0.9) }; });
  const pits = Array.from({ length: Math.round(L.pits * (big ? 1.7 : 0.6)) }, (_, i) => ({ d: ball(r), r: (i < 2 && how === 1 ? 0.42 : 0.26) * r.range(0.35, 1) }));
  const gems = Array.from({ length: big && L.gems ? L.gems + 5 : L.gems }, () => { const d = ball(r), s = (big ? 0.7 : 1) * r.range(0.07, 0.17); return { d, o: d.clone().multiplyScalar(0.62), lean: ball(r).multiplyScalar(0.4).add(d).normalize(), s, l: 0.35 + s * r.range(1.2, 3.6) }; });
  // A hole all the way through, bent a little so that one cannot see out until one is in.
  const hole = how === 3 ? { a: V(-1.25, 0.12, 0.1), b: V(0, -0.1, -0.06), c: V(1.25, 0.16, 0.2), r: 0.215 } : null;
  const span = (x: number, y: number, z: number, a: THREE.Vector3, b: THREE.Vector3) => { const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, t = saturate(((x - a.x) * ux + (y - a.y) * uy + (z - a.z) * uz) / (ux * ux + uy * uy + uz * uz)); return Math.hypot(x - a.x - ux * t, y - a.y - uy * t, z - a.z - uz * t); };
  const lump = (x: number, y: number, z: number) => { let d = 9; for (const l of lumps) { const e = (Math.hypot((x - l.at[0]) / l.s[0], (y - l.at[1]) / l.s[1], (z - l.at[2]) / l.s[2]) - l.r) * 0.85; d = d > 8 ? e : smin(d, e, 0.14); } return d; };
  // Where each crater sits on the ground there is.
  const seats = pits.map((p) => { let t = 1.3; for (let i = 0; i < 12; i++) t -= lump(p.d.x * t, p.d.y * t, p.d.z * t) * 0.9; return p.d.clone().multiplyScalar(clamp(t, 0.3, 1.2)); });
  const rock: Sdf = (x, y, z) => {
    let d = lump(x, y, z); if (d > 0.55) return d - L.rough;
    if (!twin) for (const c of cuts) d = smax(d, x * c.d.x + y * c.d.y + z * c.d.z - c.k, 0.05);
    d += L.rough * (n.get(x * 1.5, y * 1.5, z * 1.5) * 0.9 + n.get(x * 3.4 + 5, y * 3.4, z * 3.4) * 0.5);
    if (big && d < 0.3) { const q = 1 - Math.abs(n.get(x * 2.3 + 9, y * 2.3, z * 2.3 + 4)), s = n.get(x * 8.5, y * 8.5 + 3, z * 8.5), t = 1 - Math.abs(n.get(x * 5.2, y * 5.2, z * 5.2 + 7)); d += (0.62 - q * q) * (how === 2 ? 0.17 : 0.08) + (0.6 - t * t) * 0.035 + s * 0.014 + n.get(x * 17, y * 17, z * 17) * 0.006; }
    for (let i = 0; i < pits.length; i++) { const p = pits[i]!, s = seats[i]!, q = Math.hypot(x - s.x, y - s.y, z - s.z); if (q > p.r * 1.7) continue; const bowl = Math.hypot(x - s.x * (1 + p.r * 0.45), y - s.y * (1 + p.r * 0.45), z - s.z * (1 + p.r * 0.45)) - p.r, e = (q - p.r * 1.02) / (p.r * 0.24); d = smax(d - p.r * 0.13 * Math.exp(-e * e), -bowl, p.r * 0.12); }
    if (hole) { const e = Math.min(span(x, y, z, hole.a, hole.b), span(x, y, z, hole.b, hole.c)) - hole.r * (1 + 0.16 * n.get(x * 4, y * 4, z * 4)); d = smax(d, -e, 0.05); }
    return d;
  };
  const gem: Sdf | null = gems.length ? (x, y, z) => { let d = 9; for (const g of gems) { const px = x - g.o.x, py = y - g.o.y, pz = z - g.o.z, t = px * g.lean.x + py * g.lean.y + pz * g.lean.z, qx = px - g.lean.x * t, qy = py - g.lean.y * t, qz = pz - g.lean.z * t, a = Math.hypot(qx, qy, qz); if (a > g.s + d) continue; const u = Math.abs(g.lean.y) < 0.9 ? V(-g.lean.z, 0, g.lean.x) : V(1, 0, 0); u.addScaledVector(g.lean, -u.dot(g.lean)).normalize(); const c = a < 1e-6 ? 1 : clamp((qx * u.x + qy * u.y + qz * u.z) / a, -1, 1), an = Math.acos(c) % (TAU / 6), side = a * Math.cos(an - TAU / 12) - g.s * 0.87, top = t - g.l + a * 0.75; d = Math.min(d, Math.max(side, top, -t)); } return d; } : null;
  return { rock, gem };
}

/** Works one out. Yields every few hundred sums. */
export function* grow(p: Plan, big: boolean, cells: readonly number[], half = 1.45): Generator<void, Shape> {
  const s = new Shape(half, big ? 0.04 : 0.09), { rock, gem } = p, all: Sdf = gem ? (x, y, z) => Math.min(rock(x, y, z), gem(x, y, z)) : rock;
  yield* s.fill(all);
  const info = { aInfo: { size: 2, at: (x: number, y: number, z: number, o: number[]) => { const l = Math.hypot(x, y, z) || 1, e = 0.13, k = 1 + e / l, h = all(x * k, y * k, z * k) / e, k2 = 1 + 0.04 / l, h2 = all(x * k2, y * k2, z * k2) / 0.04; o[0] = clamp(0.25 + 0.5 * h + 0.3 * h2, 0.12, 1); o[1] = gem && gem(x, y, z) < rock(x, y, z) ? 1 : 0; } } };
  for (const c of cells) s.lods.push(yield* sdfMesh({ sdf: all, min: [-half, -half, -half], max: [half, half, half], cell: [c, c, c], attrs: info }));
  return s;
}
/** The plainest rock there is, for the ones that are a few dots across. */
export function chip(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 0), p = g.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.78 + 0.3 * Math.abs(Math.sin(x * 5.1 + y * 3.3 + z * 7.7)); p.setXYZ(i, x * k, y * k * 0.86, z * k); }
  g.deleteAttribute('uv'); g.computeVertexNormals(); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(new Float32Array(p.count * 2).map((_, i) => (i % 2 ? 0 : 0.85)), 2)); return g;
}
