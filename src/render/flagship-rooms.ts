import type { Rgb } from '../core/math';
import { Rng } from '../core/rng';
import type { Blob, Block, Rect, Walk } from './stationdeck';
import { K, Kit, type Livery, type Signs } from './stationkit';

/** What every room aboard is made with: walls with doors in them, furniture, lamps, and light baked into the corners. */

export type P3 = [number, number, number];
export interface Floor extends Rect { y: number; /** Headroom. */ h: number }
export interface Lift { name: string; p: P3; d: P3 }
/** An opening in a wall: middle, width, height, and height of the sill. */
export type Gap = readonly [at: number, w: number, h: number, sill?: number];
interface Lamp { x: number; y: number; z: number; c: Rgb; p: number; r: number }
interface Space { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; amb: Rgb }

export const WARM: Rgb = [1, 0.74, 0.44], COOL: Rgb = [0.84, 0.93, 1], DAY: Rgb = [1, 0.93, 0.82], WOOD: Rgb = [0.21, 0.125, 0.065], PALE: Rgb = [0.36, 0.25, 0.15], CREAM: Rgb = [0.44, 0.41, 0.36], INK: Rgb = [0.045, 0.047, 0.055];
export const CLOTHS: readonly Rgb[] = [[0.3, 0.07, 0.04], [0.06, 0.16, 0.2], [0.34, 0.22, 0.06], [0.12, 0.17, 0.08], [0.24, 0.12, 0.2], [0.4, 0.36, 0.3]];
const PEN = ['#e8573f', '#f2b632', '#3f8fd8', '#49a35c', '#9b5fc0', '#ef8a3c', '#2f3a4a'];

/** Drawings by the ship's children, eight to a strip. */
function scribbles(g: CanvasRenderingContext2D) {
  const C = 124, line = (...p: number[]) => { g.beginPath(); g.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.stroke(); };
  const blob = (x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const body = (x: number, y: number, s: number, c: string) => { g.strokeStyle = c; blob(x, y - 14 * s, 6 * s, c); line(x, y - 9 * s, x, y + 6 * s); line(x - 9 * s, y - 5 * s, x, y - 1 * s, x + 9 * s, y - 6 * s); line(x - 6 * s, y + 18 * s, x, y + 6 * s, x + 6 * s, y + 18 * s); };
  g.lineCap = g.lineJoin = 'round';
  for (let i = 0; i < 8; i++) {
    g.save(); g.translate(i * C, 0);
    g.fillStyle = ['#f6efdc', '#e9f2f4', '#fbe9c8', '#f3e6ec'][i % 4]!; g.fillRect(2, 2, C - 6, 106);
    g.lineWidth = 4;
    if (i === 0) { g.strokeStyle = PEN[2]!; line(12, 62, 60, 40, 108, 62, 60, 72, 12, 62); g.strokeStyle = PEN[0]!; line(60, 40, 60, 22, 74, 22); for (let q = 0; q < 6; q++) blob(30 + q * 12, 60, 2.6, PEN[1]!); g.strokeStyle = PEN[5]!; line(110, 58, 117, 54); line(110, 66, 118, 70); }
    if (i === 1) { body(28, 60, 1.5, PEN[0]!); body(62, 62, 1.4, PEN[2]!); body(92, 78, 0.9, PEN[3]!); g.strokeStyle = PEN[3]!; line(8, 100, 112, 98); }
    if (i === 2) { blob(94, 24, 13, PEN[1]!); g.strokeStyle = PEN[1]!; for (let q = 0; q < 8; q++) line(94 + Math.cos(q * 0.785) * 17, 24 + Math.sin(q * 0.785) * 17, 94 + Math.cos(q * 0.785) * 23, 24 + Math.sin(q * 0.785) * 23); g.strokeStyle = PEN[0]!; line(24, 96, 24, 58, 72, 58, 72, 96, 24, 96); line(18, 60, 48, 34, 78, 60); g.strokeStyle = PEN[3]!; line(6, 97, 114, 97); }
    if (i === 3) { blob(52, 66, 20, PEN[5]!); blob(74, 44, 13, PEN[5]!); g.strokeStyle = PEN[5]!; line(65, 36, 66, 24, 74, 33); line(80, 33, 87, 25, 86, 39); line(34, 74, 14, 60, 18, 40); line(42, 82, 42, 98); line(62, 82, 62, 98); blob(70, 43, 2, '#222'); blob(79, 43, 2, '#222'); }
    if (i === 4) { blob(60, 56, 26, PEN[4]!); g.strokeStyle = PEN[1]!; g.beginPath(); g.ellipse(60, 56, 46, 11, -0.25, 0, 7); g.stroke(); for (let q = 0; q < 7; q++) blob(12 + ((q * 47) % 100), 12 + ((q * 31) % 88), 2.4, PEN[2]!); }
    if (i === 5) { g.strokeStyle = PEN[3]!; line(60, 98, 60, 50); line(60, 76, 42, 64); line(60, 70, 80, 60); for (let q = 0; q < 6; q++) blob(60 + Math.cos(q * 1.047) * 14, 36 + Math.sin(q * 1.047) * 14, 8, PEN[0]!); blob(60, 36, 8, PEN[1]!); }
    if (i === 6) { body(40, 58, 1.7, PEN[6]!); g.fillStyle = PEN[2]!; g.fillRect(28, 20, 24, 8); g.fillStyle = PEN[0]!; g.font = '700 17px "Barlow Semi Condensed", sans-serif'; g.fillText('CAPTAIN', 56, 92); blob(92, 40, 7, PEN[1]!); }
    if (i === 7) { g.strokeStyle = PEN[0]!; for (let q = 0; q < 4; q++) { g.strokeStyle = PEN[q]!; g.beginPath(); g.arc(60, 92, 60 - q * 8, Math.PI, 0); g.stroke(); } body(60, 74, 0.9, PEN[6]!); }
    g.restore();
  }
}

export class Room {
  readonly k = new Kit();
  readonly blocks: Block[] = [];
  readonly blobs: Blob[] = [];
  readonly walks: Walk[] = [];
  readonly floors: Floor[] = [];
  readonly lifts: Lift[] = [];
  /** Every lift door, stops included. `to` is where a door marked for one place goes. */
  readonly calls: { p: P3; to?: string }[] = [];
  protected lamps: Lamp[] = [];
  private spaces: Space[] = [];
  private near: (Lamp[] | undefined)[] = [];
  protected rng: Rng;
  constructor(readonly L: Livery, readonly signs: Signs, seed: number) { this.rng = new Rng(seed); }

  /** Bakes every fitting into the walls. Call last. */
  *bake(): Generator<void, void> {
    for (const l of this.lamps) for (let i = Math.floor((l.z - l.r) / 8); i <= Math.floor((l.z + l.r) / 8); i++) (this.near[i + 80] ??= []).push(l);
    for (let v = 0; v < this.k.nv; v += 5000) { this.k.bake(this.light, v, Math.min(this.k.nv, v + 5000)); yield; }
  }
  private light = (x: number, y: number, z: number, nx: number, ny: number, nz: number, o: Rgb) => {
    let s: Space | undefined;
    const px = x + nx * 0.25, py = y + ny * 0.25, pz = z + nz * 0.25;
    for (const q of this.spaces) if (px >= q.x0 && px <= q.x1 && py >= q.y0 - 0.3 && py <= q.y1 && pz >= q.z0 && pz <= q.z1) { s = q; break; }
    let r = 0.2, g = 0.19, b = 0.18;
    if (s) {
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), dx = Math.min(x - s.x0, s.x1 - x) + ax * 9, dz = Math.min(z - s.z0, s.z1 - z) + az * 9, dy = Math.min(y - s.y0, s.y1 - y) + ay * 9;
      const e = (0.85 + 0.3 * ny) * (1 - 0.38 * Math.exp(-Math.max(0, Math.min(dx, dz)) / 0.9)) * (1 - 0.26 * Math.exp(-Math.max(0, dy) / 0.8));
      r = s.amb[0] * e; g = s.amb[1] * e; b = s.amb[2] * e;
    }
    for (const l of this.near[Math.floor(z / 8) + 80] ?? []) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > l.r * l.r) continue;
      const d = Math.sqrt(d2) + 0.05, f = 1 - d / l.r, e = (Math.max(0, ((dx * nx + dy * ny + dz * nz) / d) * 0.85 + 0.15) * l.p * f * f) / (1 + d2 * 0.22);
      r += e * l.c[0]; g += e * l.c[1]; b += e * l.c[2];
    }
    o[0] = r; o[1] = g; o[2] = b;
  };

  // ------------------------------------------------------------ building

  solid(x: number, z: number, w: number, d: number, h: number, y0 = 0, soft = 0.5) {
    this.blocks.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0, y1: y0 + h });
    if (soft && y0 < 0.1) this.blobs.push({ x, z, w: w / 2, d: d / 2, soft, a: 0.6 });
  }
  lamp(x: number, y: number, z: number, c: Rgb, p: number, r = 12) { this.lamps.push({ x, y, z, c, p, r }); }
  walk(x: number, z: number, dx: number, dz: number, len = 0) { this.walks.push({ x, z, dx, dz, len }); }
  /** Somebody's place of work: where they are, which way they face, what they are for, and whether they get a chair. */
  post(job: string, x: number, z: number, dx: number, dz: number, sit = false, y?: number) { this.walks.push({ x, z, dx, dz, len: 0, y, post: job, sit }); }
  floor(x0: number, x1: number, z0: number, z1: number, h = 9, y = 0) { this.floors.push({ x0, x1, z0, z1, y, h }); }

  /** Four walls, a floor and a ceiling seen from inside. Doors are cut per side: [middle, width, height, sill]. */
  shell(x0: number, x1: number, z0: number, z1: number, h: number, o: { wall: Rgb; low?: Rgb; floor: Rgb; kind?: number; ceil?: Rgb | null; amb: Rgb; n?: Gap[]; s?: Gap[]; e?: Gap[]; w?: Gap[]; step?: number; skip?: string }) {
    const { k } = this, st = o.step ?? 1.6, W = x1 - x0, D = z1 - z0, skip = o.skip ?? '';
    this.spaces.push({ x0: x0 - 0.05, x1: x1 + 0.05, y0: 0, y1: h + 0.05, z0: z0 - 0.05, z1: z1 + 0.05, amb: o.amb });
    k.mat(o.floor, o.kind ?? K.tile).sheet([x0, 0, z1], [W, 0, 0], [0, 0, -D], st);
    if (o.ceil !== null) k.mat(o.ceil ?? [0.3, 0.29, 0.27], K.wall, 2).sheet([x0, h, z0], [W, 0, 0], [0, 0, D], st * 1.5);
    this.floor(x0, x1, z0, z1, h);
    const side = (from: P3, dir: P3, len: number, gaps: Gap[], at0: number, sgn: number) => {
      const cuts = gaps.map((g) => { const c = (g[0] - at0) * sgn; return { a: c - g[1] / 2, b: c + g[1] / 2, h: g[2], sill: g[3] ?? 0 }; }).sort((a, b) => a.a - b.a);
      const piece = (a: number, b: number, y0: number, y1: number) => {
        if (b - a < 0.02 || y1 - y0 < 0.02) return;
        const at = (y: number): P3 => [from[0] + dir[0] * a, y, from[2] + dir[2] * a], u: P3 = [dir[0] * (b - a), 0, dir[2] * (b - a)], mid = o.low && y0 < 1.1 ? Math.min(1.1, y1) : y0;
        if (mid > y0) k.mat(o.low!, K.wall, 3).sheet(at(y0), u, [0, mid - y0, 0], st);
        if (y1 > mid) k.mat(o.wall, K.wall, 4).sheet(at(mid), u, [0, y1 - mid, 0], st);
      };
      let a = 0;
      for (const c of cuts) { piece(a, c.a, 0, h); piece(c.a, c.b, 0, c.sill); piece(c.a, c.b, c.h, h); a = c.b; }
      piece(a, len, 0, h);
    };
    if (!skip.includes('n')) side([x0, 0, z0], [1, 0, 0], W, o.n ?? [], x0, 1);
    if (!skip.includes('s')) side([x1, 0, z1], [-1, 0, 0], W, o.s ?? [], x1, -1);
    if (!skip.includes('w')) side([x0, 0, z1], [0, 0, -1], D, o.w ?? [], z1, -1);
    if (!skip.includes('e')) side([x1, 0, z0], [0, 0, 1], D, o.e ?? [], z0, 1);
  }
  /** Lined doorway between two rooms, along x (`ax` 'x') or z, from a to b. */
  way(ax: 'x' | 'z', at: number, a: number, b: number, w: number, h: number, col: Rgb = [0.3, 0.29, 0.27], amb: Rgb = [1, 0.9, 0.76], open = false) {
    const { k, L } = this, X = ax === 'x', x0 = X ? a : at - w / 2, x1 = X ? b : at + w / 2, z0 = X ? at - w / 2 : a, z1 = X ? at + w / 2 : b, m = 1.2;
    this.spaces.push({ x0, x1, y0: 0, y1: h, z0, z1, amb });
    this.floor(X ? x0 - m : x0, X ? x1 + m : x1, X ? z0 : z0 - m, X ? z1 : z1 + m, h);
    k.mat([0.2, 0.195, 0.185], K.tile).sheet([x0, 0, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], 1.2);
    k.mat(col, K.wall, at).sheet([x0, h, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], 1.2);
    if (X) { k.sheet([x0, 0, z0], [x1 - x0, 0, 0], [0, h, 0], 1.2); k.sheet([x1, 0, z1], [x0 - x1, 0, 0], [0, h, 0], 1.2); }
    else { k.sheet([x0, 0, z1], [0, 0, z0 - z1], [0, h, 0], 1.2); k.sheet([x1, 0, z0], [0, 0, z1 - z0], [0, h, 0], 1.2); }
    if (open) return;
    // A frame on both faces, with a light over it.
    for (const e of X ? [x0, x1] : [z0, z1]) {
      k.mat(L.alt, K.metal, at);
      for (const s of [-1, 1]) X ? k.box(e, 0, at + s * (w / 2 + 0.14), 0.3, h + 0.28, 0.3, 0.05) : k.box(at + s * (w / 2 + 0.14), 0, e, 0.3, h + 0.28, 0.3, 0.05);
      X ? k.box(e, h, at, 0.3, 0.28, w + 0.58, 0.05) : k.box(at, h, e, w + 0.58, 0.28, 0.3, 0.05);
    }
    k.glow(DAY, 7).box((x0 + x1) / 2, h - 0.06, (z0 + z1) / 2, X ? Math.min(0.5, x1 - x0) : w * 0.6, 0.05, X ? w * 0.6 : Math.min(0.5, z1 - z0));
  }

  // ------------------------------------------------------------ fittings

  sign(s: string, p: P3, ry: number, h: number, col: Rgb = DAY, power = 5, max = Infinity) {
    this.k.at(...p, () => this.k.text(this.signs, s, 0, 0, 0, h, col, power, max), ry);
  }
  /** One of the children's drawings pinned to a wall; `ry` faces it into the room. */
  drawing(p: P3, ry: number, i: number, s = 0.42, glow = 0.55) {
    const art = this.signs.art('scribbles', 992, 110, scribbles), [u0, v0, u1, v1] = art.uv, w = (u1 - u0) / 8, q = i % 8, a = u0 + w * q + w * 0.03, b = u0 + w * (q + 1) - w * 0.045;
    this.k.at(...p, () => {
      this.k.glow([1, 0.95, 0.88], glow, K.screen).quad([-s / 2, -s * 0.44, 0.012], [s / 2, -s * 0.44, 0.012], [s / 2, s * 0.44, 0.012], [-s / 2, s * 0.44, 0.012], [a, v0 + 0.002, b, v1 - 0.002]);
      this.k.mat([0.4, 0.08, 0.05]).box(0, s * 0.4, 0.016, 0.025, 0.025, 0.012);
    }, ry, 0, ((i * 0.37) % 0.16) - 0.08);
  }
  /** A small pair of shoes left by a door. */
  shoes(x: number, z: number, ry: number, s: number, c: Rgb, y = 0) {
    this.k.at(x, y, z, () => { for (const q of [-0.075, 0.09]) { this.k.mat(c, K.metal).box(q, 0, 0, 0.085, 0.07, 0.25, 0.025); this.k.box(q, 0.05, 0.07, 0.08, 0.075, 0.1, 0.025); this.k.mat([0.4, 0.38, 0.34]).box(q, 0, 0, 0.09, 0.018, 0.255); } }, ry, 0, 0, s);
  }
  pot(x: number, z: number, h: number, y = 0, tall = false) {
    const { k, rng } = this, r = h * 0.22;
    k.mat(rng.pick([[0.3, 0.13, 0.07], [0.36, 0.35, 0.32], [0.08, 0.14, 0.16]] as Rgb[]), K.metal).at(x, y, z, () => k.lathe([[r * 0.7, 0], [r, h * 0.36], [r * 1.05, h * 0.4], [r * 0.9, h * 0.4], [r * 0.86, h * 0.34], [0, h * 0.35]], 14));
    const leaf: Rgb[] = [[0.04, 0.1, 0.026], [0.06, 0.13, 0.03], [0.03, 0.075, 0.03]];
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4 + rng.next(), up = rng.range(0.4, 1), l = h * (tall ? 0.7 : 0.5), w = l * 0.16, c = Math.cos(a), s = Math.sin(a), y0 = y + h * 0.34;
      const m: P3 = [x + c * l * 0.4, y0 + l * up * 0.75, z + s * l * 0.4], e: P3 = [x + c * l * 0.85, y0 + l * up * (tall ? 1 : 0.7), z + s * l * 0.85];
      k.mat(rng.pick(leaf), K.leaf, i);
      for (const f of [1, -1]) { const A: P3 = [m[0] - s * w * f, m[1], m[2] + c * w * f], B: P3 = [m[0] + s * w * f, m[1], m[2] - c * w * f]; k.tri([x, y0, z], B, A); k.tri(A, B, e); }
    }
    if (h > 0.8) this.solid(x, z, r * 2, r * 2, h * 0.5, y, 0.25);
  }
  /** Table with plates and mugs: `n` places a side along x. */
  table(x: number, z: number, w: number, d: number, col: Rgb, laid = 0.7, y = 0) {
    const { k, rng } = this;
    k.mat(col, K.metal).box(x, y + 0.72, z, w, 0.05, d, 0.02);
    k.mat(INK, K.metal);
    for (const s of [-1, 1]) for (const t of [-1, 1]) k.box(x + s * (w / 2 - 0.1), y, z + t * (d / 2 - 0.1), 0.06, 0.72, 0.06);
    const n = Math.floor(w / 0.75);
    for (let i = 0; i < n; i++) for (const t of [-1, 1]) {
      if (!rng.chance(laid)) continue;
      const px = x - w / 2 + (i + 0.5) * (w / n), pz = z + t * (d / 2 - 0.2);
      k.mat([0.46, 0.45, 0.42], K.metal).at(px, y + 0.772, pz, () => k.lathe([[0.07, 0], [0.12, 0.016], [0.115, 0.02], [0, 0.006]], 12));
      k.mat(rng.pick(CLOTHS), K.leaf).ball(px + rng.range(-0.03, 0.03), y + 0.785, pz, 0.05, 6, 0.025);
      k.mat(rng.pick(CLOTHS), K.metal).at(px + 0.18, y + 0.77, pz - t * 0.1, () => k.lathe([[0.035, 0], [0.038, 0.09], [0.032, 0.09], [0, 0.07]], 9));
    }
    this.solid(x, z, w, d, 0.78, y, 0.5);
  }
  chair(x: number, z: number, ry: number, col: Rgb, s = 1, y = 0) {
    const { k } = this;
    k.at(x, y, z, () => { k.mat(col, K.metal).box(0, 0.42, 0, 0.42, 0.05, 0.42, 0.02); k.box(0, 0.5, 0.19, 0.4, 0.42, 0.04, 0.02); k.mat(INK); for (const a of [-0.17, 0.17]) for (const b of [-0.17, 0.17]) k.box(a, 0, b, 0.028, 0.42, 0.028); }, ry, 0, 0, s);
  }
  bench(x: number, z: number, l: number, alongX: boolean, col: Rgb = WOOD, y = 0, back = 0) {
    const { k } = this;
    k.at(x, y, z, () => {
      k.mat(col, K.metal);
      for (let q = 0; q < 3; q++) k.box(0, 0.42, -0.16 + q * 0.16, l, 0.045, 0.14);
      if (back) for (let q = 0; q < 2; q++) k.box(0, 0.6 + q * 0.18, back * 0.24, l, 0.13, 0.04);
      k.mat(INK);
      for (const s of [-1, 1]) { k.box(s * (l / 2 - 0.2), 0, 0, 0.07, 0.42, 0.42); if (back) k.box(s * (l / 2 - 0.2), 0.4, back * 0.24, 0.06, 0.5, 0.05); }
    }, alongX ? 0 : Math.PI / 2);
    this.solid(x, z, alongX ? l : 0.5, alongX ? 0.5 : l, 0.46, y, 0.3);
  }
  /** Desk with a live display and a seat, facing -Z before turning. */
  console(x: number, y: number, z: number, ry: number, w: number, tone: Rgb, seat = true, screens = true) {
    const { k, L, rng } = this, art = this.dials();
    k.at(x, y, z, () => {
      k.mat(L.alt, K.metal, x).box(0, 0, 0.1, w, 0.74, 0.5, 0.06);
      k.mat(INK, K.metal).quad([-w / 2, 0.74, 0.42], [w / 2, 0.74, 0.42], [w / 2, 0.98, -0.24], [-w / 2, 0.98, -0.24]);
      k.box(0, 0.02, -0.18, w, 0.94, 0.12, 0.03);
      const n = Math.max(2, Math.round(w / 0.55));
      for (let i = 0; i < n; i++) {
        const cx = -w / 2 + (i + 0.5) * (w / n), hw = (w / n) * 0.42, q = rng.int(0, 5), [u0, v0, u1, v1] = art.uv, s = (u1 - u0) / 6;
        k.glow(rng.chance(0.75) ? tone : WARM, 3, K.screen).quad([cx - hw, 0.775, 0.36], [cx + hw, 0.775, 0.36], [cx + hw, 0.972, -0.18], [cx - hw, 0.972, -0.18], [u0 + s * q + 0.001, v0, u0 + s * (q + 1) - 0.001, v1]);
        if (screens && i % 2 === 0) { k.mat(INK, K.metal).box(cx, 1.02, -0.26, hw * 2.1, 0.42, 0.04, 0.015); k.glow(tone, 3.4, K.screen).quad([cx - hw, 1.04, -0.236], [cx + hw, 1.04, -0.236], [cx + hw, 1.42, -0.236], [cx - hw, 1.42, -0.236], [u0 + s * ((q + 2) % 6) + 0.001, v0, u0 + s * (((q + 2) % 6) + 1) - 0.001, v1]); }
      }
      if (seat) this.stool(0, 0, 0.95);
    }, ry);
    const c = Math.cos(ry), s = Math.sin(ry), at = (lx: number, lz: number) => [x + lx * c + lz * s, z - lx * s + lz * c] as const, side = Math.abs(s) > 0.7;
    this.solid(...at(0, 0.08), side ? 0.75 : w, side ? w : 0.75, 1.1, y, 0.3);
    if (seat) { this.solid(...at(0, 0.95), 0.5, 0.5, 0.9, y, 0.2); }
    this.lamp(...((p) => [p[0], y + 1.3, p[1]] as const)(at(0, 0.4)), tone, 2.2, 3);
  }
  stool(x: number, y: number, z: number) {
    const { k } = this;
    k.mat(INK, K.metal).at(x, y, z, () => { k.lathe([[0.26, 0], [0.24, 0.04], [0.04, 0.06], [0.04, 0.42]], 10); k.mat([0.1, 0.1, 0.11], K.metal).box(0, 0.42, 0, 0.46, 0.09, 0.46, 0.04); k.box(0, 0.52, 0.22, 0.42, 0.6, 0.07, 0.03); });
  }
  protected dials() {
    return this.signs.art('dials', 960, 110, (g) => {
      for (let i = 0; i < 6; i++) {
        g.save(); g.translate(i * 160, 0); g.fillStyle = '#040a10'; g.fillRect(0, 0, 160, 110); g.strokeStyle = '#bfe4ff'; g.fillStyle = '#bfe4ff'; g.lineWidth = 2;
        if (i === 0) { for (let r = 1; r < 5; r++) { g.beginPath(); g.arc(80, 55, r * 11, 0, 7); g.stroke(); } g.fillStyle = '#ffc46b'; for (let q = 0; q < 8; q++) g.fillRect(40 + ((q * 53) % 80), 16 + ((q * 37) % 76), 5, 5); }
        if (i === 1) for (let q = 0; q < 12; q++) g.fillRect(10 + q * 12, 100 - 20 - ((q * 41) % 64), 8, 20 + ((q * 41) % 64));
        if (i === 2) { g.beginPath(); for (let x = 0; x < 150; x++) g.lineTo(5 + x, 55 + Math.sin(x * 0.12) * 20 + Math.sin(x * 0.41) * 12); g.stroke(); g.fillStyle = '#ffc46b'; g.fillRect(8, 8, 60, 6); }
        if (i === 3) for (let q = 0; q < 8; q++) { g.globalAlpha = 0.5 + 0.5 * ((q * 7) % 3 === 0 ? 1 : 0); g.fillRect(10, 10 + q * 12, 40 + ((q * 29) % 100), 5); }
        if (i === 4) { g.beginPath(); g.moveTo(80, 8); g.lineTo(112, 60); g.lineTo(108, 98); g.lineTo(52, 98); g.lineTo(48, 60); g.closePath(); g.stroke(); g.fillStyle = '#7dffa8'; for (let q = 0; q < 6; q++) g.fillRect(74 + (q % 2) * 10 - 5, 32 + q * 10, 6, 5); }
        if (i === 5) { for (let q = 0; q < 6; q++) for (let r = 0; r < 4; r++) { g.fillStyle = (q * 3 + r * 5) % 7 === 0 ? '#ff7a4a' : (q + r) % 3 ? '#7dffa8' : '#bfe4ff'; g.fillRect(12 + q * 24, 12 + r * 24, 16, 14); } }
        g.restore();
      }
    });
  }
  rail(x0: number, z0: number, x1: number, z1: number, y = 0, block = true) {
    const { k, L } = this, l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 1.6));
    k.mat(L.steel, K.metal);
    for (let i = 0; i <= n; i++) k.box(x0 + ((x1 - x0) * i) / n, y, z0 + ((z1 - z0) * i) / n, 0.05, 1.04, 0.05);
    k.rod([x0, y + 1.06, z0], [x1, y + 1.06, z1], 0.04, 7);
    for (const h of [0.36, 0.7]) k.rod([x0, y + h, z0], [x1, y + h, z1], 0.016, 5);
    if (block) this.blocks.push({ x0: Math.min(x0, x1) - 0.08, x1: Math.max(x0, x1) + 0.08, z0: Math.min(z0, z1) - 0.08, z1: Math.max(z0, z1) + 0.08, y0: y, y1: y + 1.1 });
  }
  /** Lift doors let into a wall, and the place to stand for them. `ry` turns them to face the room. */
  lift(name: string | null, x: number, z: number, ry: number, label = 'LIFT', to?: string) {
    const { k, L } = this, dx = Math.sin(ry), dz = Math.cos(ry);
    k.at(x, 0, z, () => {
      k.mat(L.alt, K.metal, x).box(0, 0, 0.05, 3.4, 3.5, 0.5, 0.12);
      k.mat([0.44, 0.42, 0.39], K.metal).box(-0.66, 0.06, 0.24, 1.28, 2.7, 0.2, 0.03); k.box(0.66, 0.06, 0.24, 1.28, 2.7, 0.2, 0.03);
      k.mat(L.trim, K.metal).box(0, 1.1, 0.3, 2.6, 0.12, 0.12);
      k.glow(L.light, 9).box(0, 2.92, 0.3, 2.3, 0.1, 0.08);
      k.mat(INK, K.metal).box(1.98, 1.0, 0.16, 0.24, 0.5, 0.12, 0.03); k.glow([0.4, 1, 0.6], 8).box(1.98, 1.3, 0.23, 0.1, 0.06, 0.02); k.glow(WARM, 6).box(1.98, 1.12, 0.23, 0.1, 0.06, 0.02);
      k.text(this.signs, label, 0, 3.18, 0.32, 0.26, DAY, 7, 3);
      k.glow(L.light, 2.4).quad([-1.3, 0.012, 1.9], [1.3, 0.012, 1.9], [1.3, 0.012, 1.84], [-1.3, 0.012, 1.84]);
    }, ry);
    this.lamp(x + dx * 0.9, 3, z + dz * 0.9, DAY, 9, 7);
    this.solid(x, z, 0.6 + Math.abs(dz) * 2.9, 0.6 + Math.abs(dx) * 2.9, 3.4, 0, 0);
    const p: P3 = [x + dx * 1.7, 0, z + dz * 1.7];
    this.calls.push({ p, to });
    if (name) this.lifts.push({ name, p, d: [dx, 0, dz] });
  }
}
