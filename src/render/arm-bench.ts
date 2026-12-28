import * as THREE from 'three';
import { clamp } from '../core/math';
import { type P2, type Rgb, Soup, cbox, lathe, pipe, rod, skin, v3 } from './craft-kit';
import type { ArmPoints } from './sidearms';

// ---------------------------------------------------------------------------------------------
// Workshop. Everything is cut in centimetres, forward counted as positive, and shrunk at the end.

export const M = { paint: 0, steel: 1, grip: 2, wood: 3, crystal: 4, light: 5, brass: 6, tape: 7, rust: 8 } as const;
/** Pieces that move: the slide or bolt, the magazine, the drum. `cell` glows with what is left in the magazine. */
export const PART = { body: 0, slide: 1, mag: 2, drum: 3, cell: 4 } as const;
interface Fit { mat?: number; part?: number; glow?: number; at?: readonly [f: number, y: number, x?: number]; rx?: number; ry?: number; rz?: number }

export class Bench {
  readonly soup = new Soup();
  put(s: Soup, o: Fit = {}) {
    if (o.at || o.rx || o.ry || o.rz) s.at(o.at?.[2] ?? 0, o.at?.[1] ?? 0, -(o.at?.[0] ?? 0), o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
    for (let i = 0; i < s.glow.length; i += 4) { s.glow[i] = o.mat ?? M.paint; s.glow[i + 1] = o.part ?? PART.body; s.glow[i + 2] = o.glow ?? 0; }
    this.soup.add(s);
    return this;
  }
  /** The same on both sides. */
  both(make: (side: 1 | -1) => Soup, o: Fit = {}) {
    for (const s of [1, -1] as const) this.put(make(s), { ...o, at: o.at && [o.at[0], o.at[1], (o.at[2] ?? 0) * s] });
    return this;
  }
  box(w: number, h: number, l: number, col: Rgb, o: Fit & { c?: number } = {}) { return this.put(cbox(w, h, l, o.c ?? 0.18, col), o); }
  /** Turned part along the barrel: [radius, how far forward] pairs. */
  turn(prof: readonly P2[], col: Rgb | ((i: number) => Rgb), o: Fit & { n?: number; wear?: number } = {}) { return this.put(lathe(prof.map(([r, f]) => [r, -f] as P2), o.n ?? 20, col, undefined, o.wear ?? 0.5), o); }
  /** Anything drawn as a side view: [forward, up] points round the outline, given a width and a bevel. */
  plate(pts: readonly P2[], w: number, bevel: number, col: Rgb, o: Fit = {}) { return this.put(plate(pts, w, bevel, col), o); }
  build(): THREE.BufferGeometry {
    const g = this.soup.build(10, 0.62);
    g.scale(0.01, 0.01, 0.01);
    g.deleteAttribute('uv');
    g.computeBoundingSphere();
    return g;
  }
}

function plate(pts: readonly P2[], w: number, bevel: number, col: Rgb): Soup {
  const n = pts.length;
  let area = 0;
  pts.forEach((a, i) => { const b = pts[(i + 1) % n]!; area += a[0] * b[1] - b[0] * a[1]; });
  const sgn = Math.sign(area);
  // Each corner pulled in along the mean of its two edges.
  const inner = pts.map((p, i): P2 => {
    const a = pts[(i + n - 1) % n]!, b = pts[(i + 1) % n]!, e = [p[0] - a[0], p[1] - a[1]], f = [b[0] - p[0], b[1] - p[1]], le = Math.hypot(e[0]!, e[1]!), lf = Math.hypot(f[0]!, f[1]!);
    const x = -(e[1]! / le + f[1]! / lf) * sgn, y = (e[0]! / le + f[0]! / lf) * sgn, l = Math.max(Math.hypot(x, y), 0.6), k = (2 * bevel) / (l * l);
    return [p[0] + x * k * 0.5 * l * 0.9, p[1] + y * k * 0.5 * l * 0.9];
  });
  const ring = (q: readonly P2[], x: number) => q.map(([f, y]) => v3(x, y, -f));
  const s = skin([ring(inner, -w / 2), ring(pts, -w / 2 + bevel), ring(pts, w / 2 - bevel), ring(inner, w / 2)], { col, wear: (i) => (i === 1 || i === 2 ? 0.75 : 0.35) });
  const tris = THREE.ShapeUtils.triangulateShape(inner.map(([a, b]) => new THREE.Vector2(a, b)), []);
  for (const t of tris) for (const x of [1, -1]) {
    const [a, b, c] = t.map((i) => v3((x * w) / 2, inner[i!]![1], -inner[i!]![0])) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const nx = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y);
    if (nx * x > 0) s.tri(a, b, c, col); else s.tri(a, c, b, col);
  }
  return s;
}
/** A body with soft oval sections along a path: [forward, up, half width, half height, squareness]. */
export function hull(secs: readonly (readonly [number, number, number, number, number?])[], col: Rgb | ((i: number, j: number) => Rgb), n = 22): Soup {
  const rings = secs.map(([f, y, rx, ry, e = 2.6], i) => {
    const a = secs[Math.max(0, i - 1)]!, b = secs[Math.min(secs.length - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, uf = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
    return Array.from({ length: n }, (_, j) => {
      const t = (j / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), x = Math.sign(c) * Math.pow(Math.abs(c), 2 / e) * rx, q = Math.sign(s) * Math.pow(Math.abs(s), 2 / e) * ry;
      return v3(x, y + q * uf, -(f - q * uy));
    });
  });
  const cap = typeof col === 'function' ? col(0, 0) : col;
  return skin(rings, { col, capA: cap, capB: cap, wear: () => 0.3 });
}
/** Smooths a few given sections into many. */
export const fair = (secs: readonly (readonly [number, number, number, number, number?])[], steps = 5) => {
  const out: [number, number, number, number, number][] = [];
  const at = (i: number, k: number) => secs[clamp(i, 0, secs.length - 1)]![k] ?? 2.6;
  for (let i = 0; i < secs.length - 1; i++) for (let s = 0; s < steps + (i === secs.length - 2 ? 1 : 0); s++) {
    const t = s / steps;
    out.push([0, 1, 2, 3, 4].map((k) => { const p0 = at(i - 1, k), p1 = at(i, k), p2 = at(i + 1, k), p3 = at(i + 2, k); return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); }) as [number, number, number, number, number]);
  }
  return out;
};
/** A handle for a hand: leans back, swells where the palm is. */
export const handle = (col: Rgb, w = 1.45, d = 2.35, top = 4.2, low = -8, rake = 0.24) => {
  const at = (y: number, rx: number, ry: number) => [-(top - y) * rake + 0.9, y, rx, ry, 2.5] as const;
  return hull(fair([at(low, w * 1.08, d * 1.1), at(low + 0.6, w * 1.12, d * 1.14), at(-4, w, d * 0.96), at(-0.6, w * 1.08, d * 1.02), at(2.2, w * 0.92, d * 0.94), at(top, w * 0.9, d * 1.05)], 4), col, 20);
};
export const guard = (b: Bench, f0: number, f1: number, y: number, low: number, col: Rgb, mat: number) => {
  b.put(pipe([v3(0, y, -f0), v3(0, low + 0.5, -(f0 + 0.5)), v3(0, low, -(f0 + f1) / 2), v3(0, low + 0.6, -(f1 - 0.5)), v3(0, y, -f1)], 0.27, col), { mat });
  b.put(pipe([v3(0, y, -(f0 + 2)), v3(0, y - 1.3, -(f0 + 2.3)), v3(0, y - 2.6, -(f0 + 1.75))], 0.24, [0.2, 0.19, 0.18]), { mat: M.steel });
};
/** A ring of bolts round the bore. */
export const studs = (b: Bench, f: number, y: number, r: number, n: number, size: number, col: Rgb, mat: number, part = 0) => {
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2, x = Math.cos(a), q = Math.sin(a); b.put(rod(v3(x * (r - 0.3), y + q * (r - 0.3), -f), v3(x * (r + size * 0.8), y + q * (r + size * 0.8), -f), size, col, 6), { mat, part }); }
};

export const BRASS: Rgb = [0.62, 0.4, 0.16], CREAM: Rgb = [0.62, 0.56, 0.44], WALNUT: Rgb = [0.16, 0.075, 0.036], INK: Rgb = [0.028, 0.028, 0.032], GUNMETAL: Rgb = [0.16, 0.16, 0.17];
export const PEARL: Rgb = [0.66, 0.69, 0.72], NAVY: Rgb = [0.03, 0.085, 0.2], ICE: Rgb = [0.4, 0.78, 1];
export const RUST: Rgb = [0.27, 0.115, 0.055], TEAL: Rgb = [0.075, 0.17, 0.165], PLANK: Rgb = [0.34, 0.2, 0.1], HAZARD: Rgb = [0.62, 0.36, 0.03], RAG: Rgb = [0.3, 0.27, 0.22];
export const LIMEWOOD: Rgb = [0.3, 0.17, 0.07], MOSS: Rgb = [0.09, 0.17, 0.07], IVORY: Rgb = [0.6, 0.53, 0.38], LEAF: Rgb = [0.42, 1, 0.45], COPPER: Rgb = [0.56, 0.24, 0.12];
export const NIGHT: Rgb = [0.032, 0.026, 0.07], VIOLET: Rgb = [0.32, 0.2, 0.62], AURA: Rgb = [0.66, 0.42, 1], SILVER: Rgb = [0.5, 0.49, 0.56], AMBER: Rgb = [1, 0.55, 0.16], WAX: Rgb = [0.42, 0.03, 0.025];

export type Made = { bench: Bench; points: Omit<ArmPoints, 'length'>; drum?: THREE.Vector3; travel?: number };
export const pt = (f: number, y: number, x = 0) => v3(x / 100, y / 100, -f / 100);
