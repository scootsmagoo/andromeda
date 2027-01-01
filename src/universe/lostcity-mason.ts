import { Solids, inTo, type Box, type Lid, type Slab } from './solids';

/**
 * Builds a dead city out of numbers: every wall put up here is at once something to look at (corners and faces, by sector) and something
 * to bump into. Pure, so that it can be tried without a screen. Metres of the city's own patch, y over the middle of it.
 */

/** A round thing to bump into, and to stand on if it has a top. */
export interface Drum { x: number; z: number; R: number; y0: number; y1: number; top?: boolean; id?: string }
const STEP = 0.55, TALL = 1.75, CELL = 8, WIDE = 1.2;
interface Cell { boxes: Box[]; slabs: Slab[]; lids: Lid[]; drums: Drum[] }
const NONE: Cell = { boxes: [], slabs: [], lids: [], drums: [] };

/** `Solids` for thousands of things: the same questions, put only to what is in the same eight metres. */
export class CitySolids extends Solids {
  private cells = new Map<number, Cell>(); count = 0;
  private key(i: number, j: number) { return (i + 4096) * 8192 + j + 4096; }
  private spread(x: number, z: number, r: number, f: (c: Cell) => void) {
    r += WIDE; for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) { const k = this.key(i, j); let c = this.cells.get(k); if (!c) this.cells.set(k, (c = { boxes: [], slabs: [], lids: [], drums: [] })); f(c); }
    this.reach = Math.max(this.reach, Math.hypot(x, z) + r); this.count++;
  }
  /** Only the cells a turned oblong really touches: a long wall would else be in hundreds. */
  private lay(b: { x: number; z: number; r: number; hx: number; hz: number }, f: (c: Cell) => void) {
    const c = Math.abs(Math.cos(b.r)), s = Math.abs(Math.sin(b.r)), ex = c * b.hx + s * b.hz + WIDE, ez = s * b.hx + c * b.hz + WIDE, pad = CELL * 0.71 + WIDE;
    for (let j = Math.floor((b.z - ez) / CELL); j <= Math.floor((b.z + ez) / CELL); j++) for (let i = Math.floor((b.x - ex) / CELL); i <= Math.floor((b.x + ex) / CELL); i++) {
      const [u, v] = inTo(b, (i + 0.5) * CELL, (j + 0.5) * CELL); if (Math.abs(u) > b.hx + pad || Math.abs(v) > b.hz + pad) continue;
      const k = this.key(i, j); let q = this.cells.get(k); if (!q) this.cells.set(k, (q = { boxes: [], slabs: [], lids: [], drums: [] })); f(q);
    }
    this.reach = Math.max(this.reach, Math.hypot(b.x, b.z) + Math.hypot(b.hx, b.hz) + 1); this.count++;
  }
  override box(b: Box) { this.lay(b, (c) => c.boxes.push(b)); return b; }
  override slab(b: Slab) { this.lay(b, (c) => c.slabs.push(b)); return b; }
  override lid(b: Lid) { this.lay(b, (c) => c.lids.push(b)); return b; }
  drum(d: Drum) { this.spread(d.x, d.z, d.R, (c) => c.drums.push(d)); return d; }
  override drop(id: string) { for (const c of this.cells.values()) for (const l of [c.boxes, c.slabs, c.lids, c.drums] as { id?: string }[][]) for (let i = l.length - 1; i >= 0; i--) if (l[i]!.id === id) l.splice(i, 1); }
  private in(x: number, z: number): Cell { const c = this.cells.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? NONE; this.boxes = c.boxes; this.slabs = c.slabs; this.lids = c.lids; return c; }
  override floor(x: number, y: number, z: number): number {
    const c = this.in(x, z); let f = super.floor(x, y, z); for (const d of c.drums) if (d.top && d.y1 > f && y > d.y1 - STEP && (d.x - x) ** 2 + (d.z - z) ** 2 < d.R * d.R) f = d.y1; return f;
  }
  override ceiling(x: number, y: number, z: number): number { this.in(x, z); return super.ceiling(x, y, z); }
  override shove(x: number, y: number, z: number, r: number): [number, number] | null {
    const c = this.in(x, z); if (c === NONE) return null; r = Math.min(r, 3); let to = super.shove(x, y, z, r);
    for (const d of c.drums) { if (y > d.y1 - (d.top ? STEP : 0.12) || y + TALL < d.y0) continue; const px = to ? to[0] : x, pz = to ? to[1] : z, dx = px - d.x, dz = pz - d.z, l = Math.hypot(dx, dz), m = d.R + r; if (l < m) to = l > 1e-4 ? [d.x + (dx / l) * (m + 1e-3), d.z + (dz / l) * (m + 1e-3)] : [d.x + m, d.z]; }
    return to;
  }
  override inside(x: number, y: number, z: number): boolean { const c = this.in(x, z); if (c === NONE) return false; for (const d of c.drums) if (y > d.y0 && y < d.y1 && (d.x - x) ** 2 + (d.z - z) ** 2 < d.R * d.R) return true; return super.inside(x, y, z); }
}

export type Rgb3 = readonly [number, number, number];
/** What a face is made of, as the shader knows it. */
export const KIND = { plain: 0, ashlar: 1, cyclop: 2, brick: 3, pave: 4, tile: 5, glass: 6, metal: 7, glow: 8, water: 9, soil: 10, leaf: 11, art: 12, wood: 13 } as const;

/** Corners and faces, growing. */
export class Buf {
  n = 0; m = 0; pos = new Float32Array(3 * 256); nor = new Int8Array(4 * 256); col = new Uint8Array(4 * 256); mat = new Uint8Array(4 * 256); uv = new Float32Array(2 * 256); idx = new Uint32Array(3 * 256);
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, r: number, g: number, b: number, sky: number, kind: number, ch: number, rnd: number, cover: number, u: number, v: number): number {
    const i = this.n++; if (i * 3 + 3 > this.pos.length) { const grow = <T extends Float32Array | Int8Array | Uint8Array>(a: T): T => { const o = new (a.constructor as new (n: number) => T)(a.length * 2); o.set(a); return o; }; this.pos = grow(this.pos); this.nor = grow(this.nor); this.col = grow(this.col); this.mat = grow(this.mat); this.uv = grow(this.uv); }
    const a = i * 3, q = i * 4, t = i * 2; this.pos[a] = x; this.pos[a + 1] = y; this.pos[a + 2] = z; this.nor[q] = nx * 127; this.nor[q + 1] = ny * 127; this.nor[q + 2] = nz * 127;
    this.col[q] = r; this.col[q + 1] = g; this.col[q + 2] = b; this.col[q + 3] = sky; this.mat[q] = kind; this.mat[q + 1] = ch; this.mat[q + 2] = rnd; this.mat[q + 3] = cover; this.uv[t] = u; this.uv[t + 1] = v; return i;
  }
  face(a: number, b: number, c: number) { const i = this.m; if (i + 3 > this.idx.length) { const o = new Uint32Array(this.idx.length * 2); o.set(this.idx); this.idx = o; } this.idx[i] = a; this.idx[i + 1] = b; this.idx[i + 2] = c; this.m += 3; }
}

/** The outline of a way in: half its width, 0 to 1, by how far up it one is. What tells one people from another at a glance. */
export type Gap = (t: number) => number;
export const GAPS = {
  /** Narrower at the top. */ trap: (t: number) => 1 - 0.34 * t,
  /** A tall blade. */ lancet: (t: number) => (t < 0.55 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.55) / 0.45) ** 1.7))),
  /** A full round, a little of it under the floor. */ round: (t: number) => { const u = 0.1 + 0.9 * t; return Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)); },
  /** A bell, seen from the side. */ bell: (t: number) => (t < 0.14 ? 1 - 1.9 * t : t < 0.6 ? 0.734 - 0.12 * ((t - 0.14) / 0.46) : 0.614 * Math.sqrt(Math.max(0, 1 - ((t - 0.6) / 0.4) ** 2))),
  /** The sun, half up. */ dawn: (t: number) => Math.sqrt(Math.max(0, 1 - t * t)),
  /** A keyhole. */ key: (t: number) => (t < 0.48 ? 0.6 : Math.min(1, Math.sqrt(Math.max(0, 1 - ((t - 0.72) / 0.28) ** 2)) + 0.02)),
  /** Six sides. */ hex: (t: number) => 0.62 + 0.38 * (1 - Math.abs(2 * t - 1)) * (t < 1 ? 1 : 0.99),
} satisfies Record<string, Gap>;
export type GapId = keyof typeof GAPS;
/** An opening in a wall: its middle along it, its foot, its width and height. */
export interface Hole { u: number; y: number; w: number; h: number; gap: Gap; /** Can be walked through. */ door?: boolean }

interface Frame { x: number; y: number; z: number; r: number; c: number; s: number; lx: number; lz: number }
/** Sectors along a side: solid things and fine ones in many, flat and leafy ones in few. */
export const SECT = 4, QUART = 2, SPAN = 660;
export interface Ink { c: Rgb3; k: number; ch: number; sky: number; cover: number }

export class Mason {
  readonly S = new CitySolids();
  readonly solid = Array.from({ length: SECT * SECT }, () => new Buf()); readonly fine = Array.from({ length: SECT * SECT }, () => new Buf()); readonly flat = Array.from({ length: QUART * QUART }, () => new Buf()); readonly leaf = Array.from({ length: QUART * QUART }, () => new Buf());
  /** When set, everything goes here and nowhere else, with nothing to bump into: for things that move. */ only: Buf | null = null;
  ink: Ink = { c: [0.4, 0.36, 0.3], k: 1, ch: 0, sky: 1, cover: 1 }; private r8 = 90; private g8 = 90; private b8 = 90;
  f: Frame = { x: 0, y: 0, z: 0, r: 0, c: 1, s: 0, lx: 0, lz: 0 };
  private to: Buf = this.solid[0]!; /** Where the inside of a wall goes: nobody sees one from across the city. */ private deep: Buf = this.to; private layer: 'solid' | 'fine' | 'flat' | 'leaf' = 'solid'; private rnd = 0; private salt = 1;
  /** `bend`: how much the world falls away, metres over metres squared. */
  constructor(readonly ground: (x: number, z: number) => number, readonly bend = 0) {}

  // ---- Where, and in what

  at(x: number, y: number, z: number, r: number, fn: () => void, lx = 0, lz = 0) {
    const f = this.f, a = f.r + r; this.f = { x: f.x + f.c * x + f.s * z + f.lx * y, y: f.y + y, z: f.z - f.s * x + f.c * z + f.lz * y, r: a, c: Math.cos(a), s: Math.sin(a), lx: f.lx + lx, lz: f.lz + lz }; fn(); this.f = f;
  }
  in(c: Rgb3, k: number, ch = 0, cover = 1): this { this.ink = { c, k, ch, sky: this.ink.sky, cover }; this.tone(1); return this; }
  private tone(v: number) { const q = (x: number) => Math.round(Math.sqrt(Math.min(1, Math.max(0, x * v))) * 255), c = this.ink.c; this.r8 = q(c[0]); this.g8 = q(c[1]); this.b8 = q(c[2]); }
  shade(v: number): this { this.tone(v); return this; }
  /** How much sky gets in, while something is built. */ dim(sky: number, fn: () => void) { const was = this.ink; this.ink = { ...was, sky }; fn(); this.ink = { ...this.ink, sky: was.sky }; }
  on(layer: 'solid' | 'fine' | 'flat' | 'leaf', fn: () => void) { const was = this.layer; this.layer = layer; fn(); this.layer = was; }
  /** Local to patch metres. */ out(x: number, z: number): [number, number] { const f = this.f; return [f.x + f.c * x + f.s * z, f.z - f.s * x + f.c * z]; }
  /** Starts one thing: picks where it goes by its middle, and gives it a number of its own. */
  private start(x: number, z: number) {
    this.rnd = (this.salt = (this.salt * 1103515 + 12345) & 0xffffff) & 255; if (this.only) { this.to = this.deep = this.only; return; }
    const [X, Z] = this.out(x, z), n = this.layer === 'solid' || this.layer === 'fine' ? SECT : QUART, i = Math.min(n - 1, Math.max(0, Math.floor((X / SPAN + 0.5) * n))), j = Math.min(n - 1, Math.max(0, Math.floor((Z / SPAN + 0.5) * n))); this.to = this[this.layer][j * n + i]!; this.deep = this.layer === 'solid' ? this.fine[j * n + i]! : this.to;
  }
  private v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, sky = 1): number {
    const f = this.f, X = f.x + f.c * x + f.s * z + f.lx * y, Y = f.y + y, Z = f.z - f.s * x + f.c * z + f.lz * y, k = this.ink;
    return this.to.vert(X, Y - (X * X + Z * Z) * this.bend, Z, f.c * nx + f.s * nz, ny, -f.s * nx + f.c * nz, this.r8, this.g8, this.b8, Math.min(1, k.sky * sky) * 255, k.k, k.ch, this.rnd, k.cover * 255, u, v);
  }
  /** Four corners, anticlockwise seen from in front. Pattern in metres: along a to b, and up unless told. */
  quad(a: P3, b: P3, c: P3, d: P3, o: { sky?: number; uv?: readonly [number, number, number, number]; keep?: boolean } = {}) {
    if (!o.keep) this.start((a[0] + c[0]) / 2, (a[2] + c[2]) / 2); const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * nx + ny * ny + nz * nz < 1e-12) { nx = (c[1] - a[1]) * vz - (c[2] - a[2]) * vy; ny = (c[2] - a[2]) * vx - (c[0] - a[0]) * vz; nz = (c[0] - a[0]) * vy - (c[1] - a[1]) * vx; } const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return; nx /= l; ny /= l; nz /= l;
    const L = Math.hypot(ux, uy, uz) || 1, tx = ux / L, ty = uy / L, tz = uz / L, bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx, s = o.sky ?? 1, steep = Math.abs(ny) < 0.5;
    const P = (p: P3, i: number) => { const dx = p[0] - a[0], dy = p[1] - a[1], dz = p[2] - a[2]; return o.uv ? this.v(p[0], p[1], p[2], nx, ny, nz, o.uv[i === 0 || i === 3 ? 0 : 2]!, o.uv[i < 2 ? 1 : 3]!, s) : this.v(p[0], p[1], p[2], nx, ny, nz, dx * tx + dy * ty + dz * tz, steep ? p[1] : dx * bx + dy * by + dz * bz, s); };
    const i = P(a, 0), j = P(b, 1), k = P(c, 2), m = P(d, 3); this.to.face(i, j, k); this.to.face(i, k, m);
  }

  // ---- Shapes

  /** An oblong from `y` up, with a narrower top if asked. `solid` can be stood on, or not (`'wall'`), or is only for show. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, o: { solid?: boolean | 'wall'; w1?: number; d1?: number; under?: boolean; id?: string; bare?: boolean } = {}) {
    this.start(x, z); const a = w / 2, b = d / 2, p = (o.w1 ?? w) / 2, q = (o.d1 ?? d) / 2, t = y + h, k = { keep: true }; const P = (X: number, Y: number, Z: number): P3 => [x + X, Y, z + Z];
    this.quad(P(-a, y, b), P(a, y, b), P(p, t, q), P(-p, t, q), k); this.quad(P(a, y, -b), P(-a, y, -b), P(-p, t, -q), P(p, t, -q), k); this.quad(P(a, y, b), P(a, y, -b), P(p, t, -q), P(p, t, q), k); this.quad(P(-a, y, -b), P(-a, y, b), P(-p, t, q), P(-p, t, -q), k);
    if (!o.bare && p > 0.01 && q > 0.01) this.quad(P(-p, t, q), P(p, t, q), P(p, t, -q), P(-p, t, -q), k); if (o.under) this.quad(P(-a, y, -b), P(a, y, -b), P(a, y, b), P(-a, y, b), { keep: true, sky: 0.35 });
    if (o.solid && !this.only) { const [X, Z] = this.out(x, z); this.S.box({ x: X, z: Z, r: this.f.r, hx: (a + p) / 2, hz: (b + q) / 2, y0: this.f.y + y, y1: this.f.y + t, top: o.solid !== 'wall', id: o.id }); }
  }
  /** Only the part that is bumped into. */
  block(x: number, y: number, z: number, w: number, h: number, d: number, top = true, id?: string) { if (this.only) return; const [X, Z] = this.out(x, z); this.S.box({ x: X, z: Z, r: this.f.r, hx: w / 2, hz: d / 2, y0: this.f.y + y, y1: this.f.y + y + h, top, id }); }
  /** Something turned on a wheel: radius and height, from the bottom up. */
  lathe(x: number, y: number, z: number, prof: readonly (readonly [number, number])[], n: number, o: { solid?: boolean; from?: number; to?: number; twist?: number; lobes?: readonly [number, number] } = {}) {
    this.start(x, z); const a0 = o.from ?? 0, a1 = o.to ?? Math.PI * 2; let run = 0;
    for (let j = 0; j + 1 < prof.length; j++) {
      const [r0, y0] = prof[j]!, [r1, y1] = prof[j + 1]!, dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy); if (l < 1e-5) continue; const ny = -dr / l, nr = dy / l, ids: number[] = [], flat = Math.abs(ny) > 0.9, tw = o.twist ?? 0;
      for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n, e = (q: number, h: number, v: number) => { const b = a + tw * h, k = o.lobes ? 1 + o.lobes[1] * Math.cos(b * o.lobes[0]) : 1, c = Math.cos(b), s = Math.sin(b); return this.v(x + c * q * k, y + h, z + s * q * k, c * nr, ny, s * nr, flat ? c * q : a * Math.max(r0, r1), flat ? s * q : v); }; ids.push(e(r0, y0, run), e(r1, y1, run + l)); }
      for (let i = 0; i < n; i++) { const a = ids[i * 2]!, b = ids[i * 2 + 2]!, c = ids[i * 2 + 3]!, d = ids[i * 2 + 1]!; this.to.face(a, d, c); this.to.face(a, c, b); } run += l;
    }
    if (o.solid && !this.only) for (let j = 0; j + 1 < prof.length; j++) { const [r0, y0] = prof[j]!, [r1, y1] = prof[j + 1]!; if (y1 - y0 < 0.05) continue; const m = Math.max(1, Math.min(6, Math.round(Math.abs(r1 - r0) / 0.9))); for (let i = 0; i < m; i++) { const [X, Z] = this.out(x, z); this.S.drum({ x: X, z: Z, R: r0 + ((r1 - r0) * (i + 0.5)) / m, y0: this.f.y + y + y0, y1: this.f.y + y + y0 + ((y1 - y0) * (i + 1)) / m, top: true }); } }
  }
  /**
   * A wall from 0 to `len` along x, its face at z 0 looking +z, `th` thick behind that, with holes of any outline. `top` is how high it still
   * stands at a place along it. Out of doors on both sides unless `inner` says how much sky the far side sees.
   */
  panel(len: number, h: number, th: number, holes: readonly Hole[], o: { top?: (u: number) => number; inner?: number; ends?: boolean; solid?: boolean; id?: string; back?: number; backInk?: Ink; lift?: number } = {}) {
    this.start(len / 2, 0); const K = { keep: true }, si = o.inner ?? 1, lift = o.lift ?? -0.02, ink = this.ink, other = (f: () => void) => { const was = this.to; if (o.inner !== undefined) this.to = this.deep; if (!o.backInk) f(); else { const r = this.r8, g = this.g8, b = this.b8; this.ink = { ...o.backInk, sky: ink.sky }; this.tone(1); f(); this.ink = ink; this.r8 = r; this.g8 = g; this.b8 = b; } this.to = was; };
    const both = (u0: number, y0: number, u1: number, y1: number, u2 = u1, y2 = y1, u3 = u0, y3 = y1) => {
      if (Math.max(y1, y2, y3) - y0 < 1e-3 && Math.abs(u1 - u0) < 1e-3) return;
      this.quad([u0, y0, 0], [u1, y0 === y1 ? y0 : y0, 0], [u2, y2, 0], [u3, y3, 0], K); other(() => this.quad([u1, y0, -th], [u0, y0, -th], [u3, y3, -th], [u2, y2, -th], { keep: true, sky: si }));
    };
    const hard = (u0: number, y0: number, u1: number, y1: number) => { if (o.solid === false || u1 - u0 < 0.02 || y1 - y0 < 0.05) return; this.block((u0 + u1) / 2, y0, -th / 2, u1 - u0, y1 - y0, th, true, o.id); };
    /** Plain wall, in pieces if its top is broken. */
    const plain = (u0: number, u1: number, y0 = lift) => {
      if (u1 - u0 < 1e-3) return; const top = o.top; if (!top) { both(u0, y0, u1, h); this.quad([u0, h, 0], [u1, h, 0], [u1, h, -th], [u0, h, -th], K); hard(u0, y0, u1, h); return; }
      const n = Math.max(1, Math.round((u1 - u0) / 1.5)); let was = -1; for (let i = 0; i < n; i++) { const a = u0 + ((u1 - u0) * i) / n, b = u0 + ((u1 - u0) * (i + 1)) / n, t = Math.max(y0 + 0.02, Math.min(h, top((a + b) / 2))); both(a, y0, b, t); this.quad([a, t, 0], [b, t, 0], [b, t, -th], [a, t, -th], K); if (was >= 0 && Math.abs(was - t) > 0.01) { if (was > t) this.quad([a, t, 0], [a, t, -th], [a, was, -th], [a, was, 0], K); else this.quad([a, was, -th], [a, was, 0], [a, t, 0], [a, t, -th], K); } was = t; hard(a, y0, b, t); }
    };
    let u = 0; for (const q of [...holes].sort((a, b) => a.u - b.u)) {
      const a = q.u - q.w / 2, b = q.u + q.w / 2, y1 = q.y + q.h, t = o.top ? Math.min(h, o.top(q.u)) : h; if (a < u - 1e-6 || b > len + 1e-6 || t < y1 + 0.1) continue; plain(u, a); u = b; if (q.y > lift + 0.02) { both(a, lift, b, q.y); hard(a, lift, b, q.y); this.quad([a, q.y, 0], [b, q.y, 0], [b, q.y, -th], [a, q.y, -th], { keep: true, sky: 0.7 }); }
      both(a, y1, b, t); this.quad([a, t, 0], [b, t, 0], [b, t, -th], [a, t, -th], K); hard(a, y1, b, t);
      const N = q.h > 1.6 ? 12 : 6, hw = q.w / 2, W = (i: number) => hw * q.gap(i / N), Y = (i: number) => q.y + (q.h * i) / N;
      for (let i = 0; i < N; i++) { const w0 = W(i), w1 = W(i + 1), y0 = Y(i), y2 = Y(i + 1); both(a, y0, q.u - w0, y0, q.u - w1, y2, a, y2); both(q.u + w0, y0, b, y0, b, y2, q.u + w1, y2); this.quad([q.u - w0, y0, 0], [q.u - w0, y0, -th], [q.u - w1, y2, -th], [q.u - w1, y2, 0], { keep: true, sky: 0.6 }); this.quad([q.u + w0, y0, -th], [q.u + w0, y0, 0], [q.u + w1, y2, 0], [q.u + w1, y2, -th], { keep: true, sky: 0.6 }); }
      if (W(N) > 0.02) this.quad([q.u - W(N), y1, -th], [q.u + W(N), y1, -th], [q.u + W(N), y1, 0], [q.u - W(N), y1, 0], { keep: true, sky: 0.4 });
      // Shoulders get through a little above the floor, or not at all.
      let g = 0; for (let i = 1; i < 6; i++) g = Math.max(g, hw * q.gap(Math.min(0.98, (0.25 * i) / q.h * 1.0))); g = Math.max(g, 0.6); if (q.door) { hard(a, q.y, q.u - g, y1); hard(q.u + g, q.y, b, y1); } else hard(a, q.y, b, y1);
    }
    plain(u, len); if (o.ends !== false) { const t0 = o.top ? Math.min(h, o.top(0.1)) : h, t1 = o.top ? Math.min(h, o.top(len - 0.1)) : h; this.quad([0, lift, -th], [0, lift, 0], [0, t0, 0], [0, t0, -th], K); this.quad([len, lift, 0], [len, lift, -th], [len, t1, -th], [len, t1, 0], K); }
  }
  /** Steps going down towards +z from `y` at z 0, `w` wide: drawn as steps and walked as a slope. */
  steps(x: number, y: number, z: number, w: number, down: number, run: number, o: { tread?: number; sides?: boolean } = {}) {
    const n = Math.max(1, Math.round(down / (o.tread ?? 0.28))); this.start(x, z + run / 2); const k = { keep: true };
    for (let i = 0; i < n; i++) { const z0 = z + (run * i) / n, z1 = z + (run * (i + 1)) / n, t = y - (down * i) / n, b = y - (down * (i + 1)) / n; this.quad([x - w / 2, t, z1], [x + w / 2, t, z1], [x + w / 2, t, z0], [x - w / 2, t, z0], k); this.quad([x - w / 2, b, z1], [x + w / 2, b, z1], [x + w / 2, t, z1], [x - w / 2, t, z1], k); if (o.sides !== false) { this.quad([x + w / 2, y - down - 0.6, z1], [x + w / 2, y - down - 0.6, z0], [x + w / 2, t, z0], [x + w / 2, t, z1], k); this.quad([x - w / 2, y - down - 0.6, z0], [x - w / 2, y - down - 0.6, z1], [x - w / 2, t, z1], [x - w / 2, t, z0], k); } }
    if (!this.only) { const [X, Z] = this.out(x, z + run / 2); this.S.slab({ x: X, z: Z, r: this.f.r, hx: w / 2, hz: run / 2 + 0.15, y: this.f.y + y - down / 2 + 0.05, sz: -down / run }); }
  }
  /** A ribbon laid over the ground along a line, `lift` above it, patch metres whatever the frame. `v0` is how far along it starts, for water. */
  ribbon(line: readonly (readonly [number, number])[], half: number, lift: number, o: { step?: number; across?: number; v0?: number; level?: (x: number, z: number) => number; edge?: number } = {}): number {
    const f = this.f, step = o.step ?? 4, na = o.across ?? 2, lev = o.level ?? this.ground; this.f = { x: 0, y: 0, z: 0, r: 0, c: 1, s: 0, lx: 0, lz: 0 }; let run = o.v0 ?? 0;
    for (let i = 0; i + 1 < line.length; i++) {
      const [x0, z0] = line[i]!, [x1, z1] = line[i + 1]!, L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.01) continue; const n = Math.max(1, Math.ceil(L / step)), dx = (x1 - x0) / L, dz = (z1 - z0) / L;
      // Each end leans to meet the next piece, so that a bend has no wedge missing.
      const bend = (j: number): [number, number] => { const p = line[j - 1], q = line[j], r = line[j + 1]; if (!p || !r || !q) return [dz, -dx]; const a = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, b = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1; let nx = (q[1] - p[1]) / a + (r[1] - q[1]) / b, nz = -(q[0] - p[0]) / a - (r[0] - q[0]) / b; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; const k = 1 / Math.max(0.5, nx * dz - nz * dx); return [nx * k, nz * k]; };
      const A = bend(i), B = bend(i + 1); let old: number[] = []; this.start((x0 + x1) / 2, (z0 + z1) / 2);
      for (let j = 0; j <= n; j++) { const t = j / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, sx = A[0] + (B[0] - A[0]) * t, sz = A[1] + (B[1] - A[1]) * t, row: number[] = []; for (let k = 0; k <= na; k++) { const a = ((k / na) * 2 - 1) * half, X = x + sx * a, Z = z + sz * a; row.push(this.v(X, lev(X, Z) + lift - (o.edge && (k === 0 || k === na) ? o.edge : 0), Z, 0, 1, 0, a, run + L * t)); } if (old.length) for (let k = 0; k < na; k++) { this.to.face(old[k]!, row[k + 1]!, old[k + 1]!); this.to.face(old[k]!, row[k]!, row[k + 1]!); } old = row; } run += L;
    }
    this.f = f; return run;
  }
  /** A flat round of paving over the ground. */
  disc(x: number, z: number, R: number, lift: number, o: { n?: number; rings?: number; r0?: number; level?: (x: number, z: number) => number } = {}) {
    const f = this.f, n = o.n ?? 32, m = o.rings ?? Math.max(2, Math.ceil(R / 6)), lev = o.level ?? this.ground; this.f = { x: 0, y: 0, z: 0, r: 0, c: 1, s: 0, lx: 0, lz: 0 }; this.start(x, z); let old: number[] = [];
    for (let j = 0; j <= m; j++) { const r = (o.r0 ?? 0) + ((R - (o.r0 ?? 0)) * j) / m, row: number[] = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; row.push(this.v(X, lev(X, Z) + lift, Z, 0, 1, 0, Math.cos(a) * r, Math.sin(a) * r)); } if (old.length) for (let i = 0; i < n; i++) { this.to.face(old[i]!, row[i + 1]!, row[i]!); this.to.face(old[i]!, old[i + 1]!, row[i + 1]!); } old = row; }
    this.f = f;
  }
  /** Leaves: a handful of little sheets round a point, each turned its own way. */
  leaves(x: number, y: number, z: number, r: number, n: number, size: number, rand: () => number, squash = 0.7) {
    this.start(x, z); for (let i = 0; i < n; i++) { const a = rand() * 6.283, u = rand() * 2 - 1, q = Math.sqrt(Math.max(0, 1 - u * u)), R = r * (0.55 + 0.45 * rand()), nx = Math.cos(a) * q, nz = Math.sin(a) * q, px = x + nx * R, py = y + u * R * squash, pz = z + nz * R; this.leafAt(px, py, pz, nx, u * 0.6 + 0.5, nz, size * (0.7 + 0.6 * rand()), rand() * 6.283); }
  }
  leafAt(px: number, py: number, pz: number, nx: number, ny: number, nz: number, s: number, turn: number) {
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; let tx = nz, tz = -nx; const tl = Math.hypot(tx, tz); if (tl < 1e-3) { tx = 1; tz = 0; } else { tx /= tl; tz /= tl; } const bx = ny * tz, by = nz * tx - nx * tz, bz = -ny * tx, c = Math.cos(turn) * s, q = Math.sin(turn) * s;
    const P = (a: number, b: number, u: number, v: number) => { const e = a * c - b * q, g = a * q + b * c; return this.v(px + tx * e + bx * g, py + by * g, pz + tz * e + bz * g, nx, ny, nz, u, v); }; const i = P(-1, -1, 0, 0), j = P(1, -1, 1, 0), k = P(1, 1, 1, 1), m = P(-1, 1, 0, 1); this.to.face(i, j, k); this.to.face(i, k, m);
  }
  get tris() { return [...this.solid, ...this.fine, ...this.flat, ...this.leaf].reduce((n, b) => n + b.m / 3, 0); }
}
export type P3 = readonly [number, number, number];
