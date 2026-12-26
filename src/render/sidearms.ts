import * as THREE from 'three';
import { clamp, saturate, smoothstep } from '../core/math';
import { SMALL_ARMS, type ArmId } from '../universe/smallarms';
import { type P2, type Rgb, Soup, beam, cbox, lathe, pipe, rod, skin, v3 } from './craft-kit';
import { makeLit, patchLit, type LitUniforms } from './lit';
import { FAR } from './pipeline';
import type { World } from './world';

/**
 * Hand weapons. A gun's own axes: the origin is where the palm closes on the grip, -Z is where it shoots,
 * +Y up, metres. The same models are carried, dropped, hung on a shop wall and photographed.
 */
export interface ArmPoints {
  muzzle: THREE.Vector3;
  /** Where the other palm goes, which way it faces, and which way its fingers lie. */
  fore: THREE.Vector3; palm: THREE.Vector3; fingers: THREE.Vector3;
  /** On the sighting line, above the grip. */
  sight: THREE.Vector3;
  /** End of the stock, or the back of a pistol. */
  butt: THREE.Vector3;
  /** Where a fresh magazine goes in. */
  mag: THREE.Vector3;
  /** Where the spent case leaves. */
  port: THREE.Vector3;
  /** Has a telescope to look through. */
  scope: boolean;
  length: number;
}

// ---------------------------------------------------------------------------------------------
// Workshop. Everything is cut in centimetres, forward counted as positive, and shrunk at the end.

const M = { paint: 0, steel: 1, grip: 2, wood: 3, crystal: 4, light: 5, brass: 6, tape: 7, rust: 8 } as const;
/** Pieces that move: the slide or bolt, the magazine, the drum. `cell` glows with what is left in the magazine. */
const PART = { body: 0, slide: 1, mag: 2, drum: 3, cell: 4 } as const;
interface Fit { mat?: number; part?: number; glow?: number; at?: readonly [f: number, y: number, x?: number]; rx?: number; ry?: number; rz?: number }

class Bench {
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
function hull(secs: readonly (readonly [number, number, number, number, number?])[], col: Rgb | ((i: number, j: number) => Rgb), n = 22): Soup {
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
const fair = (secs: readonly (readonly [number, number, number, number, number?])[], steps = 5) => {
  const out: [number, number, number, number, number][] = [];
  const at = (i: number, k: number) => secs[clamp(i, 0, secs.length - 1)]![k] ?? 2.6;
  for (let i = 0; i < secs.length - 1; i++) for (let s = 0; s < steps + (i === secs.length - 2 ? 1 : 0); s++) {
    const t = s / steps;
    out.push([0, 1, 2, 3, 4].map((k) => { const p0 = at(i - 1, k), p1 = at(i, k), p2 = at(i + 1, k), p3 = at(i + 2, k); return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); }) as [number, number, number, number, number]);
  }
  return out;
};
/** A handle for a hand: leans back, swells where the palm is. */
const handle = (col: Rgb, w = 1.45, d = 2.35, top = 4.2, low = -8, rake = 0.24) => {
  const at = (y: number, rx: number, ry: number) => [-(top - y) * rake + 0.9, y, rx, ry, 2.5] as const;
  return hull(fair([at(low, w * 1.08, d * 1.1), at(low + 0.6, w * 1.12, d * 1.14), at(-4, w, d * 0.96), at(-0.6, w * 1.08, d * 1.02), at(2.2, w * 0.92, d * 0.94), at(top, w * 0.9, d * 1.05)], 4), col, 20);
};
const guard = (b: Bench, f0: number, f1: number, y: number, low: number, col: Rgb, mat: number) => {
  b.put(pipe([v3(0, y, -f0), v3(0, low + 0.5, -(f0 + 0.5)), v3(0, low, -(f0 + f1) / 2), v3(0, low + 0.6, -(f1 - 0.5)), v3(0, y, -f1)], 0.27, col), { mat });
  b.put(pipe([v3(0, y, -(f0 + 2)), v3(0, y - 1.3, -(f0 + 2.3)), v3(0, y - 2.6, -(f0 + 1.75))], 0.24, [0.2, 0.19, 0.18]), { mat: M.steel });
};
/** A ring of bolts round the bore. */
const studs = (b: Bench, f: number, y: number, r: number, n: number, size: number, col: Rgb, mat: number, part = 0) => {
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2, x = Math.cos(a), q = Math.sin(a); b.put(rod(v3(x * (r - 0.3), y + q * (r - 0.3), -f), v3(x * (r + size * 0.8), y + q * (r + size * 0.8), -f), size, col, 6), { mat, part }); }
};

const BRASS: Rgb = [0.62, 0.4, 0.16], CREAM: Rgb = [0.62, 0.56, 0.44], WALNUT: Rgb = [0.16, 0.075, 0.036], INK: Rgb = [0.028, 0.028, 0.032], GUNMETAL: Rgb = [0.16, 0.16, 0.17];
const PEARL: Rgb = [0.66, 0.69, 0.72], NAVY: Rgb = [0.03, 0.085, 0.2], ICE: Rgb = [0.4, 0.78, 1];
const RUST: Rgb = [0.27, 0.115, 0.055], TEAL: Rgb = [0.075, 0.17, 0.165], PLANK: Rgb = [0.34, 0.2, 0.1], HAZARD: Rgb = [0.62, 0.36, 0.03], RAG: Rgb = [0.3, 0.27, 0.22];
const LIMEWOOD: Rgb = [0.3, 0.17, 0.07], MOSS: Rgb = [0.09, 0.17, 0.07], IVORY: Rgb = [0.6, 0.53, 0.38], LEAF: Rgb = [0.42, 1, 0.45], COPPER: Rgb = [0.56, 0.24, 0.12];
const NIGHT: Rgb = [0.032, 0.026, 0.07], VIOLET: Rgb = [0.32, 0.2, 0.62], AURA: Rgb = [0.66, 0.42, 1], SILVER: Rgb = [0.5, 0.49, 0.56], AMBER: Rgb = [1, 0.55, 0.16], WAX: Rgb = [0.42, 0.03, 0.025];

type Made = { bench: Bench; points: Omit<ArmPoints, 'length'>; drum?: THREE.Vector3; travel?: number };
const pt = (f: number, y: number, x = 0) => v3(x / 100, y / 100, -f / 100);

const MAKERS: Record<ArmId, () => Made> = {
  // A civil servant's pistol: brass frame, cream enamel, walnut, a wax seal, and a lantern where the breech should be.
  sidearm() {
    const b = new Bench();
    b.plate([[-4.6, 4.5], [-5, 5.2], [-4.9, 7.2], [-4.1, 8.1], [9.8, 8.1], [12, 7.3], [12.6, 6.3], [12.4, 4.5]], 2.7, 0.42, CREAM, { part: PART.slide });
    // Finger grooves at the back of the slide, a brass spine and a gold line down each side.
    for (let i = 0; i < 5; i++) b.both(() => cbox(0.22, 2.3, 0.28, 0.06, BRASS), { mat: M.brass, part: PART.slide, at: [-4 + i * 0.7, 6.4, 1.34] });
    b.both(() => cbox(0.12, 0.22, 8.2, 0.03, BRASS), { mat: M.brass, part: PART.slide, at: [7.4, 5.4, 1.36] });
    b.box(1.1, 0.35, 12.6, BRASS, { mat: M.brass, part: PART.slide, at: [3, 8.15] });
    b.plate([[-3.6, 4.5], [-3.3, 3.3], [1.2, 2.7], [6.4, 2.9], [11.2, 3.3], [12.2, 4], [12.2, 4.7], [-3.8, 4.7]], 2.35, 0.3, BRASS, { mat: M.brass });
    // The lantern: glass either side, held in a rim.
    b.both((s) => lathe([[1.02, 0], [1.02, 0.35], [0.8, 0.5]], 18, BRASS, undefined, 0.6).at(0, 0, 0, 0, (s * Math.PI) / 2), { mat: M.brass, at: [2.6, 6.75, 1.15] });
    b.both((s) => lathe([[0.78, 0], [0.78, 0.3], [0.5, 0.52], [0, 0.6]], 18, AMBER).at(0, 0, 0, 0, (s * Math.PI) / 2), { mat: M.light, part: PART.cell, glow: 1.6, at: [2.6, 6.75, 1.15] });
    // Post office seal.
    b.both((s) => lathe([[0.82, 0], [0.86, 0.16], [0.66, 0.26], [0.6, 0.18], [0, 0.18]], 13, WAX).at(0, 0, 0, 0, (s * Math.PI) / 2), { part: PART.slide, at: [7.4, 6.8, 1.3] });
    b.turn([[0.98, 12], [1.02, 13.8], [0.85, 14.1], [0.62, 14.1], [0.6, 13.4], [0, 13.4]], BRASS, { mat: M.brass, at: [0, 6.3] });
    b.turn([[0.56, 13.3], [0.5, 13.75], [0, 13.8]], AMBER, { mat: M.light, glow: 0.7, at: [0, 6.3] });
    b.put(handle(WALNUT, 1.42, 2.3, 4, -7.6), { mat: M.wood });
    b.box(2.7, 0.7, 4.9, BRASS, { mat: M.brass, part: PART.mag, at: [-1.9, -8], rx: -0.12, c: 0.25 });
    b.put(pipe([v3(0, -8.2, 3.6), v3(0, -9, 4.4), v3(0, -9.9, 3.8), v3(0, -9.2, 2.9), v3(0, -8.3, 3.2)], 0.14, BRASS), { mat: M.brass });
    b.both((s) => rod(v3(0, 0, 0), v3(s * 0.2, 0, 0), 0.38, BRASS, 10), { mat: M.brass, at: [-0.6, -0.8, 1.42] });
    b.both((s) => rod(v3(0, 0, 0), v3(s * 0.2, 0, 0), 0.38, BRASS, 10), { mat: M.brass, at: [-1.8, -5.6, 1.44] });
    b.both(() => cbox(0.55, 0.75, 0.6, 0.1, INK), { mat: M.steel, part: PART.slide, at: [-3.7, 8.6, 0.55] });
    b.box(0.32, 0.8, 0.7, INK, { mat: M.steel, part: PART.slide, at: [10, 8.55] });
    b.box(0.2, 0.2, 0.1, AMBER, { mat: M.light, glow: 2, part: PART.slide, at: [9.62, 8.75], c: 0.02 });
    guard(b, 1.4, 7.4, 3.1, -0.4, BRASS, M.brass);
    return { bench: b, travel: 0.022, points: { muzzle: pt(14.3, 6.3), fore: pt(-0.4, -2.6, -2.6), palm: v3(0.85, 0.05, -0.5), fingers: v3(0.5, -0.16, -0.86), sight: pt(0, 8.95), butt: pt(-5, 6), mag: pt(-2, -8), port: pt(0, 8, 1.4), scope: false } };
  },
  // Designed by a committee that got it right once: pearl shells on a navy frame, one blue lamp for every quorum of shots.
  carbine() {
    const b = new Bench();
    b.plate([[-24, 0.2], [-24.6, 6.6], [-22.5, 8.4], [-8, 9], [6, 9.1], [10, 8.1], [19, 7.6], [19.8, 6], [19.2, 3.4], [6.5, 3.2], [3.4, 3.4], [-2.8, 3.5], [-5.2, 1.4], [-10, 0.6], [-17, -0.4], [-23, -1.4]], 3.9, 0.75, PEARL);
    // Navy spine, keel and butt pad show between the shells.
    b.box(2, 1.1, 40, NAVY, { at: [-1, 9.3], c: 0.3 });
    b.both(() => cbox(0.3, 0.4, 21, 0.08, NAVY), { at: [-8.5, 5.9, 1.95] });
    b.plate([[-25.6, -1.8], [-26.2, 7], [-24.4, 7.6], [-23.6, -1.6]], 4.1, 0.5, INK, { mat: M.grip });
    b.both(() => cbox(0.2, 2.3, 5.6, 0.1, NAVY), { at: [-16, 5, 1.97] });
    for (let i = 0; i < 3; i++) b.both(() => cbox(0.22, 1.6, 0.35, 0.06, INK), { mat: M.steel, at: [-17.4 + i * 1.3, 5, 2.02] });
    // The votes.
    for (let i = 0; i < 9; i++) b.both(() => cbox(0.24, 0.62, 0.86, 0.1, ICE), { mat: M.light, part: PART.cell, glow: 1.5, at: [5.6 + i * 1.36, 6.3, 1.92] });
    b.both(() => cbox(0.2, 1.15, 12.8, 0.08, INK), { mat: M.steel, at: [11.1, 6.3, 1.86] });
    b.plate([[6.2, 3.6], [19, 3.8], [18.4, 1.9], [16.6, 1.5], [8, 1.5], [6.6, 2.2]], 3.1, 0.6, INK, { mat: M.grip });
    for (let i = 0; i < 6; i++) b.box(3.2, 0.3, 0.55, NAVY, { mat: M.grip, at: [8.6 + i * 1.6, 1.6], c: 0.1 });
    b.turn([[1.25, 19], [1.25, 25], [1.05, 25.4], [1.05, 32], [1.4, 32.3], [1.4, 35.6], [1.15, 36], [0.62, 36], [0.6, 34.8], [0, 34.8]], (i) => (i < 5 ? GUNMETAL : i < 8 ? PEARL : INK), { mat: M.steel, at: [0, 5.9] });
    for (let i = 0; i < 4; i++) b.turn([[1.2, 20 + i * 1.4], [1.62, 20.2 + i * 1.4], [1.62, 20.8 + i * 1.4], [1.2, 21 + i * 1.4]], NAVY, { mat: M.steel, at: [0, 5.9] });
    b.turn([[0.56, 34.7], [0.4, 35.2], [0, 35.2]], ICE, { mat: M.light, glow: 0.8, at: [0, 5.9] });
    // Magazine behind the hand.
    b.plate([[-9.6, 1.4], [-10.4, -9.4], [-14.8, -8.8], [-14.6, 0.6]], 2.3, 0.35, NAVY, { part: PART.mag });
    b.plate([[-9.4, -9.2], [-9.7, -10.2], [-15.4, -9.6], [-15.2, -8.5]], 2.6, 0.25, PEARL, { part: PART.mag });
    b.both(() => cbox(0.15, 6, 0.6, 0.05, ICE), { mat: M.light, part: PART.mag, glow: 0.7, at: [-12.2, -4.4, 1.13], rx: 0.07 });
    b.put(handle(INK, 1.4, 2.25, 4, -8), { mat: M.grip });
    // Reflex sight: a hood with a pane in it.
    b.plate([[-1.4, 9.6], [-1.6, 11], [5.6, 11], [5.9, 9.6]], 2.4, 0.2, INK, { mat: M.steel });
    b.both(() => cbox(0.28, 3.4, 3.4, 0.1, INK), { mat: M.steel, at: [3, 12.4, 1.35] });
    b.box(2.95, 0.3, 3.4, INK, { mat: M.steel, at: [3, 14.1], c: 0.1 });
    b.box(0.13, 0.13, 0.08, ICE, { mat: M.light, glow: 5, at: [3.3, 12.6], c: 0.02 });
    b.both(() => cbox(0.6, 0.6, 1.9, 0.2, GUNMETAL), { mat: M.steel, part: PART.slide, at: [-5, 7.6, 2.1] });
    guard(b, 1.2, 6.9, 3.4, -0.2, NAVY, M.paint);
    return { bench: b, travel: 0.03, points: { muzzle: pt(36.2, 5.9), fore: pt(12.6, 0.4), palm: v3(0.32, 0.95, 0), fingers: v3(0.75, -0.2, -0.62), sight: pt(0, 12.6), butt: pt(-26, 3), mag: pt(-12.4, -5), port: pt(-6, 7.6, 2.2), scope: false } };
  },
  // A length of drainpipe, a plank, a lot of clamps, and one owner who polished the good bits.
  scatter() {
    const b = new Bench();
    b.turn([[2.5, 1], [2.55, 24], [2.95, 24.2], [2.95, 26.4], [2.5, 26.6], [2.5, 46], [3.05, 46.2], [3.05, 48], [2.6, 48.2], [2.8, 50], [3.7, 54], [3.75, 54.6], [3.3, 54.6], [2.2, 50], [2.1, 46], [0, 45]], (i) => (i < 2 ? RUST : i < 5 ? TEAL : i < 9 ? RUST : i < 13 ? BRASS : INK), { mat: M.rust, n: 24, at: [0, 6.2] });
    // Jubilee clips.
    for (const f of [9, 20.5, 33, 43]) {
      b.turn([[2.56, f], [2.86, f + 0.05], [2.86, f + 1.15], [2.56, f + 1.2]], SILVER, { mat: M.steel, n: 24, at: [0, 6.2] });
      b.put(rod(v3(1.5, 8.7, -f - 0.6), v3(-1.1, 9.1, -f - 0.6), 0.52, SILVER, 8), { mat: M.steel });
    }
    b.turn([[1.5, 4], [1.55, 41], [1.75, 41.2], [1.75, 43], [1.2, 43.6], [0, 43.7]], (i) => (i < 2 ? TEAL : BRASS), { mat: M.rust, at: [0, 2.2] });
    // Pump, wrapped in somebody's old shirt.
    b.turn([[2.1, 17.5], [2.35, 18], [2.3, 20.5], [2.45, 23], [2.3, 25.5], [2.4, 28], [2.1, 28.6]], RAG, { mat: M.tape, part: PART.slide, n: 18, at: [0, 2.1] });
    for (const f of [18.6, 27.4]) b.turn([[2.3, f], [2.6, f + 0.1], [2.6, f + 0.7], [2.3, f + 0.8]], WAX, { mat: M.tape, part: PART.slide, n: 18, at: [0, 2.1] });
    b.plate([[-5.5, 4.4], [-5.8, 8.2], [-3, 9.3], [7, 9.4], [8.6, 8], [8.4, 1.4], [4, 0.6], [1, 2.6], [-3, 3]], 4.6, 0.5, RUST, { mat: M.rust });
    b.both((s) => cbox(0.25, 3.4, 5, 0.08, TEAL).at(0, 0, 0, 0, 0, s * 0.02), { mat: M.rust, at: [3.4, 6.4, 2.34] });
    for (const [f, y] of [[1.4, 7.6], [5.4, 7.6], [1.4, 5.2], [5.4, 5.2]] as const) b.both((s) => rod(v3(0, 0, 0), v3(s * 0.35, 0, 0), 0.38, SILVER, 6), { mat: M.steel, at: [f, y, 2.4] });
    // A plank with a repair, and a nail that was the previous repair.
    b.plate([[-4.8, 7.4], [-10, 6.6], [-27, 5.2], [-27.6, 4.4], [-27, -4.4], [-26, -4.9], [-9, 1.6], [-4.5, 3.4]], 3.2, 0.4, PLANK, { mat: M.wood });
    b.turn([[3.1, 0], [3.3, 0.1], [3.3, 1.9], [3.1, 2]], SILVER, { mat: M.tape, n: 4, at: [-15.6, 3] });
    b.both((s) => rod(v3(0, 0, 0), v3(s * 0.4, 0, 0), 0.42, SILVER, 6), { mat: M.steel, at: [-22, 1.4, 1.55] });
    b.put(rod(v3(0.8, 5.6, 19), v3(1.2, 7.2, 19.4), 0.13, SILVER, 6), { mat: M.steel });
    b.plate([[-26.6, 5.6], [-28.4, 5], [-28, -5.2], [-26.2, -5]], 3.5, 0.4, INK, { mat: M.grip });
    // Spare shells on the off side, all different.
    ([WAX, TEAL, HAZARD, WAX] as Rgb[]).forEach((c, i) => {
      b.put(rod(v3(-2.9, 4.6, -(0.2 + i * 2)), v3(-2.9, 8.3, -(0.2 + i * 2)), 0.85, c, 12), { mat: M.paint });
      b.put(rod(v3(-2.9, 3.6, -(0.2 + i * 2)), v3(-2.9, 4.9, -(0.2 + i * 2)), 0.92, BRASS, 12), { mat: M.brass });
    });
    b.box(1.2, 0.9, 8.4, RAG, { mat: M.tape, at: [3.2, 6.6, -2.6] });
    b.put(handle(PLANK, 1.55, 2.4, 3.6, -7.6, 0.3), { mat: M.tape });
    b.turn([[0.35, 0], [0.5, 0.5], [0.35, 1], [0, 1.1]], BRASS, { mat: M.brass, at: [45.9, 9.9], rx: Math.PI / 2 });
    b.both(() => cbox(0.7, 1, 0.5, 0.1, INK), { mat: M.steel, at: [-1.4, 9.8, 0.72] });
    guard(b, 1.2, 7.6, 2.4, -1.2, SILVER, M.steel);
    return { bench: b, travel: -0.075, points: { muzzle: pt(54.8, 6.2), fore: pt(23, -0.7), palm: v3(0.25, 0.97, 0), fingers: v3(0.8, -0.2, -0.55), sight: pt(0, 10.5), butt: pt(-28.2, 0.6), mag: pt(6, 0.4), port: pt(2, 6.8, 2.6), scope: false } };
  },
  // Grown, not made: a stock like a bent branch, copper vine up the barrel, and a good long telescope.
  longrifle() {
    const b = new Bench();
    b.put(hull(fair([[-35, -0.5, 1.7, 5.4], [-33, 0, 2, 5.7], [-24, 2, 1.9, 4.3], [-14, 4, 1.75, 2.6], [-7, 5.2, 1.95, 2.2], [0, 5.6, 2.25, 2.5], [8, 5.2, 2.35, 2.7], [18, 5, 2.15, 2.3], [30, 5.4, 1.85, 1.75], [41, 6, 1.5, 1.2], [46, 6.4, 1, 0.8]], 5), LIMEWOOD, 24), { mat: M.wood });
    // The hollow through the butt, bound with ivory.
    b.put(hull([[-35.9, -0.6, 1.5, 5, 2.6], [-35.4, -0.6, 1.95, 5.65, 2.6], [-34.2, -0.4, 2, 5.7, 2.6]], IVORY, 24), { mat: M.paint });
    b.put(hull(fair([[-26, 5.6, 1, 0.6], [-22, 7.4, 1.35, 1.1], [-15, 7.8, 1.35, 1], [-11, 6.4, 1, 0.6]], 5), MOSS, 16), { mat: M.tape });
    b.turn([[1.25, 2], [1.3, 40], [1.05, 46], [0.95, 78], [1.35, 78.4], [1.45, 84], [1.05, 87.5], [0.5, 88], [0.45, 86.4], [0, 86.4]], (i) => (i < 3 ? GUNMETAL : i < 6 ? IVORY : GUNMETAL), { mat: M.steel, at: [0, 7.4] });
    for (const f of [44.5, 60, 77]) b.turn([[1.05, f], [1.45, f + 0.2], [1.45, f + 1.2], [1.05, f + 1.4]], COPPER, { mat: M.brass, at: [0, 7.4] });
    // Vine: two loose spirals with leaves where they feel like it.
    for (const k of [0, 1]) b.put(pipe(Array.from({ length: 22 }, (_, i) => { const t = i / 21, a = t * 15 + k * Math.PI, r = 1.25 + 0.25 * Math.sin(t * 9); return v3(Math.cos(a) * r, 7.4 + Math.sin(a) * r, -(26 + t * 50)); }), 0.17, COPPER), { mat: M.brass });
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, f = 32 + i * 6.6, l = 2.1 - i * 0.12, d = v3(Math.cos(a), Math.sin(a) * 0.8 + 0.1, -0.75).normalize(), o = v3(Math.cos(a) * 1.4, 7.4 + Math.sin(a) * 1.4, -f), n = d.clone().cross(v3(0, 0, 1)).normalize();
      b.put(beam([o, o.clone().addScaledVector(d, l * 0.45), o.clone().addScaledVector(d, l)], [n, n, n], 0.75, 0.12, MOSS), { mat: M.paint });
    }
    b.plate([[-3, 6.6], [-3.4, 9], [-1, 9.7], [9, 9.6], [12, 8.6], [12, 6.6]], 2.9, 0.5, GUNMETAL, { mat: M.steel });
    b.both(() => cbox(0.2, 0.5, 6.5, 0.08, LEAF), { mat: M.light, part: PART.cell, glow: 0.9, at: [5, 8.1, 1.42] });
    // Telescope on two ivory rings.
    b.turn([[1.5, -9], [1.85, -8.8], [1.85, -5], [1.35, -3.6], [1.35, 10], [2.35, 14], [2.4, 20], [2.15, 20.3], [2.05, 19.4], [0, 19.4]], (i) => (i === 1 || i === 6 ? COPPER : INK), { mat: M.steel, n: 24, at: [0, 13] });
    b.turn([[2.05, 19.5], [1.4, 19.8], [0, 19.9]], [0.05, 0.16, 0.08], { mat: M.crystal, n: 24, at: [0, 13] });
    b.turn([[1.5, -9], [1.2, -8.85], [0, -8.7]], [0.05, 0.16, 0.08], { mat: M.crystal, n: 24, at: [0, 13] });
    for (const f of [-1.2, 8]) { b.turn([[1.38, f], [1.72, f + 0.1], [1.72, f + 1.3], [1.38, f + 1.4]], IVORY, { mat: M.paint, at: [0, 13] }); b.box(1.1, 2.6, 1.2, IVORY, { at: [f + 0.7, 10.8], c: 0.25 }); }
    b.put(rod(v3(0, 14.2, -4), v3(0, 15.4, -4), 0.75, COPPER, 12), { mat: M.brass });
    // Bolt handle, a little acorn.
    b.put(rod(v3(1.2, 8, 1.2), v3(3.4, 7.2, 1.8), 0.36, GUNMETAL, 10), { mat: M.steel, part: PART.slide });
    b.put(lathe([[0, -0.9], [0.6, -0.7], [0.8, 0], [0.55, 0.7], [0, 1]], 12, COPPER).at(3.8, 7, 1.9, 0, 1.2, 0), { mat: M.brass, part: PART.slide });
    b.plate([[4.6, 3], [4.2, -2.2], [9.6, -1.4], [9.4, 3]], 2, 0.35, GUNMETAL, { mat: M.steel, part: PART.mag });
    b.put(handle(LIMEWOOD, 1.4, 2.3, 4.6, -7.4, 0.42), { mat: M.wood });
    b.put(hull([[-3.9, -7.4, 1.4, 2.2], [-4.1, -8.1, 1.3, 2]], IVORY, 18), { mat: M.paint });
    guard(b, -0.4, 4.6, 3.4, -0.6, COPPER, M.brass);
    return { bench: b, travel: 0.05, points: { muzzle: pt(88.2, 7.4), fore: pt(25, 1.7), palm: v3(0.3, 0.95, 0), fingers: v3(0.78, -0.2, -0.6), sight: pt(0, 13), butt: pt(-36, -1), mag: pt(7, -1.6), port: pt(1, 9, 1.6), scope: true } };
  },
  // An organ for one: five glass pipes, a tuning fork to lead them, and something humming in the middle.
  arc() {
    const b = new Bench();
    b.put(hull(fair([[-20, 3.4, 1, 2.2], [-18, 3.6, 1.7, 3], [-9, 5, 2.1, 3], [0, 5.8, 2.4, 3], [8, 5.6, 2.5, 2.9], [16, 5.2, 2, 2.4], [21, 5, 1.3, 1.7]], 5), NIGHT, 26), { mat: M.paint });
    b.put(hull(fair([[-21.6, 2.6, 1.2, 3.8], [-20.4, 2.8, 1.5, 4], [-19, 3, 1.3, 3.4]], 3), SILVER, 22), { mat: M.steel });
    // Silver tracery along the flanks.
    for (const s of [1, -1]) for (const k of [0, 1]) b.put(pipe(Array.from({ length: 9 }, (_, i) => { const t = i / 8, f = -17 + t * 35; return v3(s * (1.75 + 0.85 * Math.sin(Math.PI * t) ** 0.7), 5 + (k ? -1 : 1) * 1.25 * Math.sin(t * 6.3 + 0.4), -f); }), 0.15, SILVER), { mat: M.steel });
    // Pipes, longest in the middle.
    [[-1.9, 8, 15], [-0.95, 9, 20], [0, 9.5, 25], [0.95, 9, 20], [1.9, 8, 15]].forEach(([x, y, l]) => {
      b.turn([[0.62, -7], [0.62, l!], [0.42, l! + 0.7], [0, l! + 0.8]], VIOLET, { mat: M.crystal, glow: 0.5, part: PART.cell, n: 12, at: [0, y!, x!] });
      b.turn([[0.45, -8.2], [0.78, -7.8], [0.78, -6.2], [0.66, -6]], SILVER, { mat: M.steel, n: 12, at: [0, y!, x!] });
      b.turn([[0.64, l! * 0.55], [0.76, l! * 0.55 + 0.1], [0.76, l! * 0.55 + 0.8], [0.64, l! * 0.55 + 0.9]], SILVER, { mat: M.steel, n: 12, at: [0, y!, x!] });
    });
    // The heart.
    b.put(lathe([[0, -2.5], [1.5, -1.6], [2, 0], [1.5, 1.6], [0, 2.5]], 8, AURA), { mat: M.light, glow: 1, part: PART.cell, at: [4, 5.6, 0] });
    b.both((s) => lathe([[1.5, 0], [1.75, 0.35], [1.35, 0.6], [1.25, 0.3]], 16, SILVER).at(0, 0, 0, 0, (s * Math.PI) / 2), { mat: M.steel, at: [4, 5.6, 2.1] });
    b.both((s) => lathe([[1.28, 0], [1, 0.4], [0, 0.55]], 16, AURA).at(0, 0, 0, 0, (s * Math.PI) / 2), { mat: M.light, part: PART.cell, glow: 1.3, at: [4, 5.6, 2.1] });
    // Fork: two bowed tines, crystal along the inside edges.
    b.both((s) => beam([v3(0, 0, 0), v3(s * 1.9, 0.2, -5), v3(s * 2.5, 0.4, -14), v3(s * 1.7, 0.5, -24), v3(s * 1.1, 0.5, -28)], [0, 1, 2, 3, 4].map(() => v3(0, 1, 0)), 0.75, 2, SILVER), { mat: M.steel, at: [17, 5, 0.6] });
    b.both((s) => beam([v3(s * 1.4, 0.2, -5), v3(s * 2, 0.4, -14), v3(s * 1.2, 0.5, -24)], [0, 1, 2].map(() => v3(0, 1, 0)), 0.4, 1, AURA), { mat: M.crystal, glow: 1.2, part: PART.cell, at: [17, 5, 0.6] });
    for (const f of [24, 30, 36]) b.box(4.6 - (f - 24) * 0.05, 0.14, 0.14, AURA, { mat: M.light, glow: 0.8, part: PART.cell, at: [f, 5.4], c: 0.03 });
    // Under-handle, a turned spindle.
    b.put(lathe([[0.7, 0], [1.15, -0.8], [1.35, -3], [1.2, -5], [1.45, -7], [0.9, -8], [0, -8.2]], 16, NIGHT, undefined, 0.4).at(0, 0, 0, -Math.PI / 2 - 0.2), { mat: M.grip, at: [18, 3.6] });
    b.put(lathe([[1.2, 0], [1.5, -0.2], [1.5, -0.8], [1.2, -1]], 16, SILVER).at(0, 0, 0, -Math.PI / 2 - 0.2), { mat: M.steel, at: [18, 3.4] });
    b.turn([[0, -3], [1.3, -2.4], [1.6, 0], [1.3, 2.4], [0, 3]], VIOLET, { mat: M.crystal, glow: 0.6, part: PART.mag, n: 6, at: [-9, 0.8] });
    b.plate([[-12.4, 3], [-12, 1], [-6, 1], [-5.4, 3]], 1.4, 0.3, SILVER, { mat: M.steel });
    b.put(handle(NIGHT, 1.35, 2.2, 4, -7.8, 0.3), { mat: M.grip });
    b.box(0.3, 1, 0.5, SILVER, { mat: M.steel, at: [20, 10.9], c: 0.1 });
    b.both(() => cbox(0.4, 1.4, 0.5, 0.1, SILVER), { mat: M.steel, at: [-6.6, 10.6, 0.7] });
    guard(b, 1, 6.4, 3, -0.6, SILVER, M.steel);
    return { bench: b, points: { muzzle: pt(45, 5.5), fore: pt(19, -0.6, -1.5), palm: v3(0.95, 0.1, 0.25), fingers: v3(0.25, -0.1, -0.95), sight: pt(0, 11.3), butt: pt(-21.6, 2.4), mag: pt(-9, 0), port: pt(0, 5.6, 2.4), scope: false } };
  },
  // Three rounds, one drum, and the front door of whoever said no last.
  breacher() {
    const b = new Bench();
    const stripes = (f: number, j: number, n: number) => (((f * 0.42 + (j / n) * 6) % 2) + 2) % 2 < 1 ? HAZARD : INK;
    b.turn([[4.4, 12], [4.6, 12.6], [4.6, 34], [5.5, 34.4], [5.5, 38.6], [5, 39], [3.7, 39], [3.5, 34], [0, 33]], (i) => (i < 2 ? RUST : INK), { mat: M.rust, n: 28, at: [0, 6.4] });
    // Hazard sleeve, hand painted.
    const secs = Array.from({ length: 15 }, (_, i) => 15.4 + i * 0.9), n = 36;
    b.put(skin(secs.map((f, i) => Array.from({ length: n }, (_, j) => { const t = (j / n) * Math.PI * 2, r = i === 0 || i === secs.length - 1 ? 4.62 : 4.85; return v3(Math.cos(t) * r, Math.sin(t) * r + 6.4, -f); })), { col: (i, j) => stripes(secs[i]!, j, n), wear: () => 0.45 }), { mat: M.paint });
    studs(b, 36.5, 6.4, 5.5, 8, 0.55, SILVER, M.steel);
    // Drum of three fat chambers.
    b.turn([[2, -3.6], [6.6, -3.5], [7.2, -2.8], [7.2, 9.4], [6.6, 10.2], [2, 10.3]], RUST, { mat: M.rust, n: 30, part: PART.drum, at: [0, 5] });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2, x = Math.cos(a) * 3.7, y = 5 + Math.sin(a) * 3.7;
      b.turn([[2.9, 10], [2.9, 10.9], [2.5, 11.1], [2.2, 10.6], [0, 10.6]], (k) => (k < 3 ? SILVER : WAX), { mat: M.steel, n: 18, part: PART.drum, at: [0, y, x] });
      b.turn([[0, -4.4], [1.2, -4.3], [2.6, -4.1], [2.7, -3.4]], BRASS, { mat: M.brass, n: 18, part: PART.drum, at: [0, y, x] });
      const c = a + Math.PI / 3;
      b.put(cbox(1.6, 0.8, 10, 0.3, INK).at(Math.cos(c) * 7, 5 + Math.sin(c) * 7, -3.2, 0, 0, c - Math.PI / 2), { mat: M.steel, part: PART.drum });
    }
    b.plate([[-5.5, 0], [-6, 12.6], [-4.4, 13.8], [13, 13.8], [14, 12.6], [14, 11.8], [-4, 11.8], [-4, 0]], 4.6, 0.5, TEAL, { mat: M.rust });
    b.plate([[-4.8, 3], [-4.4, -2.6], [13.6, -2.6], [15, -0.2], [15, 3], [12.6, 3], [12.4, -1.6], [-3.6, -1.6], [-3.6, 3]], 3.6, 0.4, TEAL, { mat: M.rust });
    // Shoulder tube with a mattress offcut.
    b.turn([[2.2, -4], [2.4, -5], [2.4, -24], [2.1, -24.4]], RUST, { mat: M.rust, at: [0, 7] });
    b.put(hull(fair([[-28.6, 3.4, 2.4, 6.4, 3.4], [-26.6, 3.6, 2.9, 7, 3.4], [-23.8, 4.4, 2.5, 5.4, 3.2]], 4), RAG, 22), { mat: M.tape });
    for (const y of [0.4, 6.6]) b.box(5.95, 0.7, 3.4, HAZARD, { mat: M.tape, at: [-26.4, y], c: 0.2 });
    // It still has its handle, its number and its knocker.
    b.put(pipe([v3(0, 14, 1), v3(0, 17, 0.6), v3(0, 17.6, -2), v3(0, 17.6, -9), v3(0, 17, -11.6), v3(0, 14, -12)], 0.85, BRASS), { mat: M.brass });
    for (const f of [-1, 12]) b.turn([[1.9, 0], [1.9, 0.5], [1.4, 0.9]], BRASS, { mat: M.brass, at: [f, 13.8], rx: -Math.PI / 2 });
    b.put(new Soup().add(lathe(Array.from({ length: 13 }, (_, i) => { const t = (i / 12) * Math.PI * 2; return [1.9 + 0.36 * Math.cos(t), 0.36 * Math.sin(t)] as P2; }), 22, BRASS)).at(5.1, 5, -26, 0, Math.PI / 2), { mat: M.brass });
    b.put(rod(v3(4.4, 7.2, -26), v3(5.4, 7.2, -26), 0.8, BRASS, 12), { mat: M.brass });
    b.put(handle(INK, 1.5, 2.4, 1, -10, 0.2).at(0, 1.6, 0), { mat: M.tape });
    b.put(handle(PLANK, 1.45, 2.1, 1, -8.4, -0.12).at(0, 1.6, -26), { mat: M.wood });
    b.box(3, 1.6, 6, TEAL, { mat: M.rust, at: [26, 2], c: 0.3 });
    b.box(0.5, 6, 0.6, SILVER, { mat: M.steel, at: [36.4, 14.2, -3.6], c: 0.12 });
    b.box(0.3, 0.3, 0.12, AMBER, { mat: M.light, glow: 3, at: [36.05, 17, -3.6], c: 0.03 });
    for (const x of [-4.4, -2.8]) b.box(0.4, 5.2, 0.6, SILVER, { mat: M.steel, at: [13.2, 14.7, x], c: 0.1 });
    guard(b, 1.6, 7, -2.4, -6, SILVER, M.steel);
    b.soup.apply(new THREE.Matrix4().makeTranslation(0, 4.4, 0));
    return { bench: b, drum: v3(0, 0.094, 0), points: { muzzle: pt(39.4, 10.8), fore: pt(26.6, 1.2, -1.6), palm: v3(0.95, 0.1, 0.2), fingers: v3(0.25, -0.1, -0.95), sight: pt(0, 21.5, -3.6), butt: pt(-28.4, 7.6), mag: pt(2, 4), port: pt(2, 9, 6), scope: false } };
  },
};

export interface ArmModel { geometry: THREE.BufferGeometry; points: ArmPoints; /** Axis of the drum, and how far the slide runs back, metres. */ drum: THREE.Vector3; travel: number }
const SHELF = new Map<ArmId, ArmModel>();
/** The finished model, cut once and kept for good. Do not dispose the geometry: share it, or use `share`. */
export function armModel(id: ArmId): ArmModel {
  let m = SHELF.get(id);
  if (!m) {
    const made = MAKERS[id](), geometry = made.bench.build();
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    made.points.palm.normalize();
    made.points.fingers.addScaledVector(made.points.palm, -made.points.fingers.dot(made.points.palm)).normalize();
    SHELF.set(id, (m = { geometry, points: { ...made.points, length: box.max.z - box.min.z }, drum: made.drum ?? v3(0, 0, 0), travel: made.travel ?? 0 }));
  }
  return m;
}
/** Own buffers' handles over the same numbers, for adding instance attributes. */
export function shareArm(id: ArmId): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), src = armModel(id).geometry;
  for (const [k, a] of Object.entries(src.attributes)) g.setAttribute(k, new THREE.BufferAttribute(a.array, a.itemSize));
  g.boundingSphere = src.boundingSphere;
  return g;
}

// ---------------------------------------------------------------------------------------------
// Finish.

/** x: slide back 0..1. y: magazine out 0..1. z: drum, turns. w: how full, 0..1. */
export type ArmMotion = THREE.Vector4;
const FRAG_PARS = /* glsl */ `
  varying vec3 vGP, vGN, vGC; varying vec4 vGM; varying float vGW, vGlint;
  uniform sampler2D uDetail; uniform float uGain, uTime; float gR, gMe, gBump; vec3 gE;
  vec4 tri(vec3 p, vec3 w) { return texture2D(uDetail, p.yz) * w.x + texture2D(uDetail, p.xz) * w.y + texture2D(uDetail, p.xy) * w.z; }
  vec3 tilt(vec3 n, float h) {
    vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), a = cross(py, n), b = cross(n, px); float d = dot(px, a);
    vec3 g = sign(d) * (dFdx(h) * a + dFdy(h) * b); float l = length(g);
    return normalize(n - g / max(max(l / 0.6, abs(d)), 1e-20));
  }`;
const FRAG_COLOR = /* glsl */ `
  {
    int k = int(vGM.x + 0.5); vec3 w = pow(abs(normalize(vGN)), vec3(4.0)); w /= w.x + w.y + w.z;
    vec3 P = vGP * 100.0; vec4 a = tri(P * 0.055, w), b = tri(P * 0.21 + 0.37, w), s = tri(P * vec3(0.5, 0.5, 0.07) + 0.71, w);
    float px = length(fwidth(P)), fine = 1.0 - smoothstep(0.03, 0.14, px), e = saturate(vGW + (b.r - 0.5) * 0.62);
    vec3 c = vGC; gE = vec3(0.0); gR = 0.45; gMe = 0.0; gBump = 0.0;
    float edge = smoothstep(0.68, 0.92, e) * step(0.05, vGW);
    if (k == 0) {
      // Enamel, rubbed through to metal where hands and holsters go.
      c *= 0.88 + 0.24 * a.r; float chip = max(edge * 0.75, smoothstep(0.69, 0.73, b.r * 0.55 + a.a * 0.5));
      c = mix(c, vec3(0.3, 0.29, 0.27), chip * 0.65); gMe = chip * 0.6; gR = 0.3 + 0.25 * b.r; gBump = -chip * 0.00006;
    } else if (k == 1) {
      c *= 0.75 + 0.5 * s.r; c = mix(c, vec3(0.48, 0.47, 0.45), edge * 0.6); gMe = 0.8; gR = 0.28 + 0.3 * s.r;
    } else if (k == 2) {
      vec2 q = abs(fract((abs(vGN.x) > 0.5 ? P.zy : P.xy) * mat2(3.2, 3.2, -3.2, 3.2)) - 0.5); float d = max(0.0, 0.42 - max(q.x, q.y)) * fine;
      c *= 0.8 + 0.5 * a.r; c = mix(c, c * 1.9 + 0.012, edge * 0.5); gR = 0.74; gBump = d * 0.0009;
    } else if (k == 3) {
      // Growth rings cut lengthways.
      float r = length(P.xy * vec2(1.1, 0.8) + (a.gb - 0.5) * 3.0) * 2.6 + P.z * 0.09, g = 0.5 + 0.5 * sin(r * 3.0 + s.r * 5.0);
      c *= mix(0.62, 1.25, g * 0.55 + s.r * 0.45); c = mix(c, c * 1.6 + 0.02, edge * 0.4); gR = 0.4 + 0.2 * s.r; gBump = s.r * 0.00005;
    } else if (k == 4) {
      vec3 V = normalize(vViewPosition); float f = pow(1.0 - saturate(abs(dot(normalize(vNormal), V))), 2.0);
      c *= 0.55 + 0.4 * a.r; gR = 0.08; gE = vGC * (vGM.z * uGain * (0.25 + 0.55 * f + 0.35 * smoothstep(0.55, 0.75, b.a)) + 0.02);
    } else if (k == 5) {
      gE = c * vGM.z * uGain; c *= 0.1; gR = 0.2;
    } else if (k == 6) {
      c = mix(c * (0.6 + 0.5 * a.r), vec3(0.17, 0.13, 0.07), smoothstep(0.55, 0.75, a.a) * 0.6 * (1.0 - edge)); c = mix(c, vec3(0.85, 0.62, 0.3), edge * 0.6); gMe = 0.85; gR = 0.22 + 0.32 * b.r;
    } else if (k == 7) {
      float t = P.z * 1.15 + P.y * 0.5, wrap = abs(fract(t) - 0.5), wv = sin(P.x * 26.0 + P.z * 26.0) * sin(P.y * 26.0 - P.z * 26.0) * fine;
      c *= (0.7 + 0.5 * a.r) * mix(0.42, 1.0, smoothstep(0.0, 0.1, wrap)) * (1.0 + 0.25 * wv); gR = 0.93; gBump = 0.0004 * smoothstep(0.0, 0.14, wrap) + 0.00006 * wv;
    } else {
      // Paint that has mostly gone, over iron that is going.
      float r = smoothstep(0.42, 0.6, a.r * 0.7 + b.r * 0.4 + edge * 0.1); c = mix(c * (0.7 + 0.5 * b.r), mix(vec3(0.14, 0.05, 0.022), vec3(0.3, 0.13, 0.05), b.r), r * 0.75);
      c = mix(c, vec3(0.34, 0.32, 0.3), edge * 0.7); gMe = edge * 0.7 + 0.2; gR = 0.55 + 0.35 * r - edge * 0.2; gBump = r * 0.00012 * b.r;
    }
    // Something to pick up catches the light now and then.
    gE += (c * 0.8 + 0.06) * vGlint * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 3.0 - P.z * 0.1), 6.0));
    diffuseColor.rgb = c;
  }`;

/**
 * One material per gun that moves by itself; `motion` is shared with the caller. Instanced meshes of it want an
 * `aGlint` attribute (pickups shimmer); leave `glint` false otherwise. `near` draws it in front of whatever the player has walked up to.
 */
export function armMaterial(world: World, o: { lit?: LitUniforms; motion?: ArmMotion; model?: ArmModel; glint?: boolean; near?: boolean } = {}): THREE.MeshStandardMaterial {
  const mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 }), o.lit ?? world.self, {
    key: `arm${o.glint ? '-glint' : ''}${o.near ? '-near' : ''}`,
    uniforms: { uDetail: { value: world.tex.detail }, uGain: { value: 1 }, uTime: { value: 0 }, uMotion: { value: o.motion ?? new THREE.Vector4(0, 0, 0, 1) }, uDrum: { value: o.model?.drum ?? new THREE.Vector3() }, uTravel: { value: o.model?.travel ?? 0 } },
    vertPars: `attribute vec3 color; attribute float aWear; attribute vec4 aGlow; ${o.glint ? 'attribute float aGlint;' : ''} uniform vec4 uMotion; uniform vec3 uDrum; uniform float uTravel; varying vec3 vGP, vGN, vGC; varying vec4 vGM; varying float vGW, vGlint;`,
    vertNormal: `if (aGlow.y == 3.0) { float a = uMotion.z * 6.28318, c = cos(a), s = sin(a); objectNormal.xy = mat2(c, s, -s, c) * objectNormal.xy; }`,
    vertBegin: `
      vGP = position; vGN = normal; vGC = color; vGM = aGlow; vGW = aWear; vGlint = ${o.glint ? 'aGlint' : '0.0'};
      if (aGlow.y == 1.0) transformed.z += uMotion.x * uTravel;
      else if (aGlow.y == 2.0) { transformed.y -= uMotion.y * 0.22; transformed *= step(uMotion.y, 0.92); }
      else if (aGlow.y == 3.0) { float a = uMotion.z * 6.28318, c = cos(a), s = sin(a); transformed.xy = mat2(c, s, -s, c) * (transformed.xy - uDrum.xy) + uDrum.xy; }
      if (aGlow.y == 4.0) vGM.z *= 0.12 + 0.88 * uMotion.w;`,
    fragPars: FRAG_PARS, color: FRAG_COLOR, rough: 'roughnessFactor = gR;', normal: 'metalnessFactor = gMe; normal = tilt(normal, gBump);',
    emissive: 'totalEmissiveRadiance += gE + diffuseColor.rgb * 0.05 * uGain * (0.7 + 0.3 * normal.y);',
  });
  if (o.near) nearDepth(mat);
  const compile = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => { compile.call(mat, s, r); mat.userData.u = s.uniforms; };
  mat.onBeforeRender = () => {
    const u = mat.userData.u as Record<string, THREE.IUniform> | undefined;
    if (u) { u.uGain!.value = clamp(0.36 / Math.max(world.pipe.exposure, 0.05), 0.2, 1.4) * 1.6; u.uTime!.value = world.time % 600; }
  };
  return mat;
}
/** Things in the player's own hands must not sink into the wall in front: they keep their looks and lie about their depth. */
export function nearDepth(mat: THREE.Material) {
  const f = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    f.call(mat, s, r);
    s.vertexShader = s.vertexShader.replace('#include <logdepthbuf_vertex>', '#include <logdepthbuf_vertex>\nvFragDepth = 1.0 + gl_Position.w * 0.05;');
  };
  return mat;
}

/** A gun by itself: for a hand, a counter or a wall. `dispose` it when done; the geometry is shared and stays. */
export class ArmMesh extends THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  readonly motion: ArmMotion;
  readonly points: ArmPoints;
  constructor(world: World, readonly arm: ArmId, o: { lit?: LitUniforms; near?: boolean } = {}) {
    const model = armModel(arm), motion = new THREE.Vector4(0, 0, 0, 1);
    super(model.geometry, armMaterial(world, { ...o, motion, model }));
    this.motion = motion;
    this.points = model.points;
    this.castShadow = !o.near;
    this.receiveShadow = true;
  }
  dispose() {
    this.removeFromParent();
    this.material.dispose();
  }
}

/** Any number of guns in at most six draws: crews' hands, the deck, a shop's wall. Refill every frame, or once. */
export class ArmRack {
  readonly group = new THREE.Group();
  private kinds = new Map<ArmId, { mesh: THREE.InstancedMesh; glint: THREE.InstancedBufferAttribute }>();
  private trash: { dispose(): void }[] = [];
  private mat: THREE.MeshStandardMaterial;
  constructor(world: World, private max: number, lit?: LitUniforms) {
    this.mat = armMaterial(world, { lit, glint: true });
    this.trash.push(this.mat);
  }
  begin() { for (const k of this.kinds.values()) k.mesh.count = 0; }
  add(id: ArmId, at: THREE.Matrix4, glint = 0) {
    let k = this.kinds.get(id);
    if (!k) {
      const g = shareArm(id), a = new THREE.InstancedBufferAttribute(new Float32Array(this.max), 1).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aGlint', a);
      const mesh = new THREE.InstancedMesh(g, this.mat, this.max);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
      this.trash.push(g, mesh);
      this.kinds.set(id, (k = { mesh, glint: a }));
    }
    if (k.mesh.count >= this.max) return;
    k.glint.setX(k.mesh.count, glint);
    k.mesh.setMatrixAt(k.mesh.count++, at);
  }
  end() {
    for (const k of this.kinds.values()) {
      k.mesh.visible = k.mesh.count > 0;
      if (k.mesh.visible) k.mesh.instanceMatrix.needsUpdate = k.glint.needsUpdate = true;
    }
  }
  dispose() {
    this.group.removeFromParent();
    for (const t of this.trash) t.dispose();
  }
}
/** Lying on its side at a point on the floor. */
export function lyingArm(id: ArmId, pos: THREE.Vector3, yaw: number, out: THREE.Matrix4): THREE.Matrix4 {
  const b = armModel(id).geometry.boundingBox!;
  return out.makeRotationFromEuler(new THREE.Euler(0, yaw, Math.PI / 2, 'YXZ')).setPosition(pos.x, pos.y - b.min.x + 0.004, pos.z);
}

// ---------------------------------------------------------------------------------------------
// Portraits.

const QUAD = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** The same backdrop and curve as the ships are photographed with. */
const PRINT = /* glsl */ `
varying vec2 vUv; uniform sampler2D uT;
void main() {
  vec2 q = vUv - vec2(0.5, 0.42); vec4 t = texture2D(uT, vUv);
  vec3 bg = mix(vec3(0.030, 0.036, 0.058), vec3(0.004, 0.005, 0.010), smoothstep(0.0, 0.75, length(q * vec2(1.0, 1.25))));
  vec3 c = t.rgb + bg * (1.0 - t.a);
  c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0);
}`;
const PORTRAITS = new WeakMap<World, Map<ArmId, Promise<HTMLCanvasElement>>>();
/** A studio picture of a weapon, 480 x 270 on a dark ground. Drawn once, on first request, and kept. */
export function armPortrait(world: World, id: ArmId): Promise<HTMLCanvasElement> {
  let all = PORTRAITS.get(world);
  if (!all) PORTRAITS.set(world, (all = new Map()));
  let p = all.get(id);
  if (!p) all.set(id, (p = photograph(world, id)));
  return p;
}
async function photograph(world: World, id: ArmId): Promise<HTMLCanvasElement> {
  const r = world.renderer, PW = 480, PH = 270, W = PW * 2, H = PH * 2, scene = new THREE.Scene(), lit = makeLit();
  const gun = new ArmMesh(world, id, { lit }), sun = new THREE.DirectionalLight(0xffffff, 1), spot = new THREE.SpotLight(0xffffff, 0);
  const cam = new THREE.PerspectiveCamera(20, W / H, 0.05, FAR);
  // Muzzle to the left and a little towards us.
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.16, Math.PI / 2 - 0.42, 0, 'XYZ')).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.06));
  gun.quaternion.copy(turn);
  const pos = gun.geometry.getAttribute('position'), q = v3(0, 0, 0), th = Math.tan((cam.fov * Math.PI) / 360) * 0.8;
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9, far = 0;
  for (let i = 0; i < pos.count; i += 2) { q.fromBufferAttribute(pos, i).applyQuaternion(turn); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  for (let i = 0; i < pos.count; i += 2) { q.fromBufferAttribute(pos, i).applyQuaternion(turn); far = Math.max(far, q.z + Math.max(Math.abs(q.x - cx) / (th * cam.aspect), Math.abs(q.y - cy) / th)); }
  gun.position.set(-cx, -cy, -far);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.0012;
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -0.8;
  sc.right = sc.top = 0.8;
  sc.near = 0.5;
  sc.far = 6;
  const dir = v3(-0.55, 0.85, 0.75).normalize();
  sun.target.position.copy(gun.position);
  sun.position.copy(gun.position).addScaledVector(dir, 3);
  lit.uSunV.value.copy(dir);
  lit.uSunE.value.setRGB(4.2, 3.8, 3.3);
  lit.uStarAmb.value.setRGB(0.42, 0.5, 0.72);
  scene.add(gun, sun, sun.target, spot, spot.target);
  const A = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }), C = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false });
  const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const print = new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: PRINT, uniforms: { uT: { value: A.texture } }, depthTest: false, depthWrite: false }), full = new THREE.Mesh(tri, print), qs = new THREE.Scene();
  full.frustumCulled = false;
  qs.add(full);
  // Borrow the game's renderer and put it back as it was.
  const was = { target: r.getRenderTarget(), alpha: r.getClearAlpha(), clear: r.autoClear, exp: world.pipe.exposure };
  world.pipe.exposure = 0.36;
  r.setClearAlpha(0);
  r.autoClear = true;
  r.setRenderTarget(A);
  r.render(scene, cam);
  r.setRenderTarget(C);
  r.render(qs, new THREE.Camera());
  world.pipe.exposure = was.exp;
  r.setRenderTarget(was.target);
  r.setClearAlpha(was.alpha);
  r.autoClear = was.clear;
  const px = new Uint8Array(W * H * 4);
  await r.readRenderTargetPixelsAsync(C, 0, 0, W, H, px);
  const big = document.createElement('canvas'), out = document.createElement('canvas');
  [big.width, big.height, out.width, out.height] = [W, H, PW, PH];
  const img = new ImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  big.getContext('2d')!.putImageData(img, 0, 0);
  const c = out.getContext('2d')!;
  c.imageSmoothingQuality = 'high';
  c.drawImage(big, 0, 0, PW, PH);
  for (const x of [A, C, tri, print, sun]) x.dispose();
  gun.dispose();
  return out;
}

/** Cuts every model ahead of time, one a frame, so the first draw of one never hitches. */
export async function prepareArms(): Promise<void> {
  for (const a of SMALL_ARMS) {
    armModel(a.id);
    await new Promise((r) => setTimeout(r, 0));
  }
}
/** Where a hand's motion through a reload is: down to the magazine, off to the belt, back, home. */
export const reloadCurve = (t: number) => ({ mag: smoothstep(0.08, 0.2, t) * (1 - smoothstep(0.82, 0.95, t)), belt: smoothstep(0.24, 0.42, t) * (1 - smoothstep(0.52, 0.7, t)), out: saturate(smoothstep(0.18, 0.34, t) - smoothstep(0.6, 0.72, t)), rack: smoothstep(0.82, 0.88, t) * (1 - smoothstep(0.92, 0.97, t)) });
