import * as THREE from 'three';
import { Rng } from '../core/rng';
import { VAN, VANS, type Van } from '../universe/vans';
import { bodyOf, bodySteps } from './motor/shapes';

/** Bits of bodywork, as render/citytraffic.ts paints them. The last three are for these alone: a load, another load, and a lamp that blinks. */
const P = { Paint: 0, Glass: 1, Dark: 2, Front: 3, Rear: 4, Glow: 5, Load: 7, Other: 8, Beacon: 9 } as const;
interface Pen { box(x: number, y: number, z: number, w: number, h: number, d: number, part: number, X?: readonly number[], Y?: readonly number[], Z?: readonly number[], O?: readonly number[]): void; quad(q: readonly (readonly number[])[], part: number): void }

/** A slab with its front leaning back: a cab, a hood, a windscreen. Half width, foot, top, and where the front is at either. */
function wedge(f: Pen, w: number, y0: number, y1: number, z0: number, z1: number, z2: number, side: number, front: number, roof: number, in_ = 0.06) {
  const v = w - in_, a = [-w, y0, z0], b = [w, y0, z0], c = [w, y0, z1], d = [-w, y0, z1], A = [-v, y1, z0 + in_], B = [v, y1, z0 + in_], C = [v, y1, z2], D = [-v, y1, z2];
  f.quad([d, c, C, D], front); f.quad([b, a, A, B], side); f.quad([c, b, B, C], side); f.quad([a, d, D, A], side); f.quad([D, C, B, A], roof); f.quad([a, b, c, d], P.Dark);
}
/** What every one of them stands on: a dark frame with a light under it, a pod at each corner, and lamps. */
function frame(f: Pen, w: number, z0: number, z1: number, y = 0.46, lamps = 0.62) {
  const m = (z0 + z1) / 2, l = z1 - z0;
  f.box(0, y - 0.07, m, w * 1.7, 0.16, l - 0.1, P.Dark); f.box(0, y - 0.18, m, w * 1.5, 0.05, l - 0.6, P.Glow);
  for (const x of [-1, 1]) {
    for (const z of [z0 + 0.75, z1 - 0.75]) { f.box(x * (w - 0.16), y - 0.14, z, 0.34, 0.34, 1.1, P.Dark); f.box(x * (w - 0.16), y - 0.33, z, 0.26, 0.05, 0.9, P.Glow); }
    f.box(x * (w - 0.24), lamps, z1 + 0.01, 0.3, 0.13, 0.06, P.Front); f.box(x * (w - 0.2), lamps, z0 - 0.01, 0.24, 0.16, 0.05, P.Rear);
  }
}
/** The first six. The rest are drawn in motor/shapes.ts. */
const SHAPES: Partial<Record<Van, (f: Pen) => void>> = {
  // Two rows of tall windows, a door in the middle of the kerb side, and a rail of lamps along the roof.
  bus(f) {
    frame(f, 1.15, -4.25, 4.25); f.box(0, 0.86, 0, 2.3, 0.66, 8.3, P.Paint); f.box(0, 1.24, 0, 2.34, 0.1, 8.36, P.Other);
    f.box(0, 1.8, -0.2, 2.24, 1.02, 7.7, P.Glass);
    for (let i = 0; i <= 7; i++) for (const x of [-1, 1]) f.box(x * 1.12, 1.8, -4.05 + i * 1.1, 0.08, 1.04, 0.12, P.Paint);
    wedge(f, 1.14, 1.2, 2.32, 3.6, 4.24, 3.92, P.Glass, P.Glass, P.Paint); f.box(0, 2.42, -0.1, 2.26, 0.24, 8.1, P.Paint); f.box(0, 2.6, -0.3, 1.5, 0.16, 6.4, P.Other);
    for (const x of [-1, 1]) { f.box(x * 1.17, 1.4, 0.35, 0.04, 1.6, 1.05, P.Dark); f.box(x * 1.18, 1.5, 0.35, 0.03, 1.1, 0.4, P.Glass); f.box(x * 1.16, 2.42, -0.1, 0.03, 0.07, 7.4, P.Glow); }
    f.box(0, 2.42, 4.0, 1.3, 0.2, 0.08, P.Front);
  },
  // An open deck with the morning's crates on it, tied down more or less.
  float(f) {
    const r = new Rng(77); frame(f, 1.02, -2.95, 2.95); f.box(0, 0.6, -0.9, 2.06, 0.14, 4.0, P.Paint); f.box(0, 0.78, 2.1, 2.04, 0.6, 1.66, P.Paint);
    wedge(f, 0.98, 1.06, 1.92, 1.24, 2.86, 2.2, P.Glass, P.Glass, P.Paint, 0.1); f.box(0, 1.98, 1.72, 1.86, 0.08, 1.1, P.Paint); for (const x of [-1, 1]) { f.box(x * 0.93, 1.5, 1.32, 0.09, 0.95, 0.12, P.Paint); f.box(x * 1.0, 0.82, -0.9, 0.06, 0.3, 3.96, P.Paint); }
    for (let i = 0; i < 5; i++) for (const x of [-1, 1]) { const h = r.range(0.4, 0.62), w = r.range(0.72, 0.9), z = -2.5 + i * 0.78; f.box(x * 0.47, 0.67 + h / 2, z, w, h, 0.66, r.chance(0.6) ? P.Load : P.Other); if (r.chance(0.6)) f.box(x * 0.45, 0.67 + h + 0.2, z + r.range(-0.05, 0.05), w * 0.78, 0.4, 0.54, r.chance(0.5) ? P.Load : P.Other); }
    f.box(0, 1.16, 1.06, 1.9, 0.95, 0.06, P.Dark);
  },
  // Two seats under a folding hood, for people who would rather not walk and would rather be seen not walking.
  cab(f) {
    frame(f, 0.8, -1.6, 1.6, 0.44, 0.66); f.box(0, 0.62, 0.1, 1.5, 0.28, 2.9, P.Paint); f.box(0, 0.86, 1.25, 1.3, 0.34, 0.6, P.Paint); f.box(0, 0.9, -0.72, 1.3, 0.22, 0.62, P.Other); f.box(0, 1.2, -1.06, 1.3, 0.56, 0.16, P.Other);
    for (const x of [-1, 1]) { f.box(x * 0.72, 0.92, -0.5, 0.09, 0.46, 1.5, P.Paint); f.box(x * 0.72, 1.42, 0.62, 0.05, 1.0, 0.06, P.Dark, [1, 0, 0], [0, 0.95, -0.3], [0, 0.3, 0.95], [0, 0, 0.42]); }
    // The hood, in ribs.
    const ring = [[-1.32, 0.95], [-1.42, 1.42], [-1.1, 1.82], [-0.5, 1.96], [0.28, 1.86]] as const;
    for (let i = 1; i < ring.length; i++) { const a = ring[i - 1]!, b = ring[i]!; f.quad([[-0.76, a[1], a[0]], [-0.76, b[1], b[0]], [0.76, b[1], b[0]], [0.76, a[1], a[0]]], P.Load); f.quad([[0.72, a[1] - 0.02, a[0]], [0.72, b[1] - 0.02, b[0]], [-0.72, b[1] - 0.02, b[0]], [-0.72, a[1] - 0.02, a[0]]], P.Dark); for (const x of [-0.76, 0.76]) { const q = [[x, a[1], a[0]], [x, b[1], b[0]], [x, 1.0, -0.5]]; f.quad([q[0]!, q[1]!, q[2]!, [x, 0.98, -0.52]], P.Load); f.quad([q[2]!, q[1]!, q[0]!, [x, 0.98, -0.52]], P.Dark); } }
    f.box(0, 1.3, 1.02, 1.24, 0.6, 0.04, P.Glass, [1, 0, 0], [0, 0.93, -0.36], [0, 0.36, 0.93], [0, 0.42, 0.44]); f.box(0, 1.98, 0.3, 0.5, 0.12, 0.1, P.Front);
  },
  // A tank, a hopper and two round brushes, and a lamp so that nobody drives into it.
  sweeper(f) {
    frame(f, 1.02, -2.2, 2.0, 0.5, 0.78); f.box(0, 0.86, -0.7, 2.0, 0.62, 2.9, P.Paint); f.box(0, 1.42, -1.0, 1.8, 0.62, 2.2, P.Load); wedge(f, 0.92, 0.72, 1.82, 0.72, 2.02, 1.5, P.Glass, P.Glass, P.Paint, 0.08); f.box(0, 0.84, 1.34, 1.9, 0.32, 1.36, P.Paint);
    f.box(0, 1.86, 1.1, 1.5, 0.08, 0.8, P.Paint); f.box(0, 1.96, 1.05, 0.34, 0.16, 0.2, P.Beacon); f.box(0, 1.8, -1.9, 0.9, 0.14, 0.18, P.Beacon);
    for (const x of [-1, 1]) { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI, c = Math.cos(a), s = Math.sin(a); f.box(0, 0, 0, 1.06, 0.12, 0.12, P.Other, [c, 0, s], [0, 1, 0], [-s, 0, c], [x * 0.86, 0.16, 2.14]); } f.box(x * 0.86, 0.36, 2.14, 0.12, 0.34, 0.12, P.Dark); f.box(x * 0.6, 0.56, 1.96, 0.7, 0.1, 0.12, P.Dark); f.box(x * 0.98, 1.5, -1.0, 0.05, 0.12, 2.1, P.Beacon); }
    f.box(0, 0.24, -0.3, 1.7, 0.3, 0.4, P.Other);
  },
  // A tractor and one box of whatever came off the last ship.
  dray(f) {
    frame(f, 1.18, -4.55, 4.55, 0.5, 0.74); f.box(0, 0.62, -1.1, 2.1, 0.2, 6.8, P.Dark); f.box(0, 1.9, -1.35, 2.44, 2.4, 6.2, P.Load);
    for (let i = 0; i < 12; i++) for (const x of [-1, 1]) f.box(x * 1.23, 1.9, -4.2 + i * 0.52, 0.05, 2.2, 0.2, P.Load); for (const z of [-4.44, 1.74]) for (const x of [-1, 1]) f.box(x * 1.2, 1.9, z, 0.14, 2.44, 0.12, P.Other); for (const x of [-0.6, 0.6]) f.box(x, 1.9, -4.48, 0.07, 2.1, 0.06, P.Dark);
    f.box(0, 1.0, 3.25, 2.3, 0.86, 2.5, P.Paint); wedge(f, 1.12, 1.4, 2.5, 2.0, 4.36, 3.6, P.Glass, P.Glass, P.Paint, 0.1); for (const x of [-1, 1]) f.box(x * 1.07, 1.95, 2.3, 0.1, 1.14, 0.7, P.Paint); f.box(0, 2.56, 2.8, 2.0, 0.12, 1.5, P.Paint); f.box(0, 0.8, 4.52, 2.0, 0.34, 0.1, P.Dark); for (const x of [-0.7, 0, 0.7]) f.box(x, 2.68, 3.4, 0.16, 0.12, 0.1, P.Front);
  },
  // An open skip of plates and ribs that used to be somebody's ship, and an arm for picking over it.
  scrap(f) {
    const r = new Rng(411); frame(f, 1.14, -3.95, 3.95, 0.5, 0.74); f.box(0, 0.7, -0.95, 2.2, 0.14, 5.9, P.Dark);
    for (const x of [-1, 1]) { f.box(x * 1.14, 1.22, -0.95, 0.08, 1.0, 5.9, P.Paint); for (let i = 0; i < 6; i++) f.box(x * 1.19, 1.2, -3.6 + i * 1.08, 0.07, 1.06, 0.14, P.Dark); } f.box(0, 1.2, -3.88, 2.3, 0.96, 0.08, P.Paint); f.box(0, 1.3, 1.98, 2.3, 1.16, 0.1, P.Paint);
    for (let i = 0; i < 15; i++) { const a = r.range(-0.7, 0.7), b = r.range(0, 6.28), ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), X = [ca * cb, sa, ca * sb], Y = [-sa * cb, ca, -sa * sb], Z = [-sb, 0, cb], long = r.chance(0.35); f.box(0, 0, 0, long ? 1.9 : r.range(0.7, 1.3), long ? 0.12 : r.range(0.06, 0.4), long ? 0.14 : r.range(0.6, 1.1), r.chance(0.6) ? P.Load : P.Other, X, Y, Z, [r.range(-0.5, 0.5), r.range(1.2, 2.05), r.range(-3.2, 1.2)]); }
    f.box(0, 0.98, 2.95, 2.2, 0.8, 1.9, P.Paint); wedge(f, 1.06, 1.36, 2.3, 2.2, 3.86, 3.3, P.Glass, P.Glass, P.Paint, 0.09); for (const x of [-1, 1]) f.box(x * 1.0, 1.82, 2.4, 0.1, 0.98, 0.5, P.Paint); f.box(0, 2.36, 2.75, 1.9, 0.1, 1.15, P.Paint); f.box(0.7, 2.46, 2.7, 0.24, 0.14, 0.18, P.Beacon);
    f.box(-0.95, 1.9, 2.08, 0.18, 1.5, 0.18, P.Other); f.box(0, 0, 0, 0.14, 0.14, 2.5, P.Other, [1, 0, 0], [0, 0.96, 0.27], [0, -0.27, 0.96], [-0.95, 2.4, 0.95]); f.box(-0.95, 1.86, -0.2, 0.42, 0.34, 0.42, P.Dark);
  },
};

type Shape = { p: number[]; n: number[]; m: number[]; idx: number[] } & Pen;
/** A lot of instances whose numbers are written afresh each frame. */
interface Lot { mesh: THREE.Mesh; data: THREE.InstancedInterleavedBuffer; a: Float32Array; n: number }
/** What this borrows from the traffic: an empty pen, how it makes a shape of one, a mesh of that, and how many numbers a car has. */
export interface Yard { pen(): Shape; shape(f: Pick<Shape, 'p' | 'n' | 'm' | 'idx'>): THREE.BufferGeometry; mesh(g: THREE.BufferGeometry, data: THREE.InstancedInterleavedBuffer): THREE.Mesh; floats: number }

/** One shape of each, made when the first is wanted, and shared by whoever draws them. */
export class VanShapes {
  private made = new Map<Van, THREE.BufferGeometry>();
  constructor(readonly yard: Yard) {}
  of(v: Van) { let g = this.made.get(v); if (!g) { let f: Pick<Shape, 'p' | 'n' | 'm' | 'idx'> | null = bodyOf(v); if (!f) { const q = this.yard.pen(); SHAPES[v]!(q); f = q; } this.made.set(v, (g = this.yard.shape(f))); } return g; }
  private queue: { v: Van; g: ReturnType<typeof bodySteps> }[] = [];
  /** Whether a shape is there. If not it will be, a slice at a time: see `step`. */
  has(v: Van) { if (this.made.has(v)) return true; if (SHAPES[v]) { this.of(v); return true; } if (!this.queue.some((q) => q.v === v)) this.queue.push({ v, g: bodySteps(v) }); return false; }
  /** A slice of whatever is wanted next. */
  step() { const q = this.queue[0]; if (!q) return; const r = q.g.next(); if (!r.done) return; this.queue.shift(); if (r.value && !this.made.has(q.v)) this.made.set(q.v, this.yard.shape(r.value)); }
  dispose() { for (const g of this.made.values()) g.dispose(); this.made.clear(); }
}
/** Work vehicles near by, a lot for each kind there is one of just now. */
export class VanLots {
  readonly group = new THREE.Group();
  private lots: (Lot | null)[] = VANS.map(() => null);
  constructor(private shapes: VanShapes, private room = 48) {}
  /** The next one's numbers start at the index this returns, in the array it returns with it. Null when there is no more room. */
  next(seed: number): Lot | null {
    const k = Math.floor(seed) - VAN, v = VANS[k]; if (!v) return null;
    if (!this.shapes.has(v)) return null; let l = this.lots[k];
    if (!l) { const a = new Float32Array(this.room * this.shapes.yard.floats), data = new THREE.InstancedInterleavedBuffer(a, this.shapes.yard.floats).setUsage(THREE.DynamicDrawUsage); l = this.lots[k] = { mesh: this.shapes.yard.mesh(this.shapes.of(v), data), data, a, n: 0 }; this.group.add(l.mesh); }
    if (l.n >= this.room) return null; l.n++; return l;
  }
  show() { for (const l of this.lots) if (l) { (l.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = l.n; l.mesh.visible = l.n > 0; if (l.n) l.data.needsUpdate = true; l.n = 0; } }
  dispose(keys: readonly string[]) { this.group.removeFromParent(); for (const l of this.lots) if (l) { const g = l.mesh.geometry; for (const k of keys) g.deleteAttribute(k); g.setIndex(null); g.dispose(); } this.lots.fill(null); }
}
