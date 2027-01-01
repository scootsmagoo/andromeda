import { clamp, lerp } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { GAPS, KIND, Mason, type Gap, type GapId, type Hole, type Rgb3 } from './lostcity-mason';
import { strokes, type Folk, type FolkId } from './lostcity-tongue';
import type { PlanetType } from './types';

/** Lays out one dead city, a little at a time: streets, houses along them, walls, towers, what stands at the heart, and where everything worth finding is. Pure. */

type P2 = readonly [number, number];
export interface Spot { x: number; y: number; z: number; r: number }
export interface Street { line: P2[]; w: number; /** Nobody builds along it. */ bare?: boolean }
/** Something that turns, slides or swings: its place, and what number it goes by in the hands of whoever draws it. */
export interface Station extends Spot { /** How many ways it can stand, and which is right. */ n: number; right: number; start: number; /** A sign, a note or a number on it. */ mark: number; /** Radians of the first way; the rest are evenly round. */ base: number; /** Where it points when right. */ to?: P2 }
export interface City {
  folk: Folk; m: Mason; /** To the foot of the wall, metres. */ edge: number; ground: (x: number, z: number) => number;
  gate: Spot; camp: Spot; murals: Spot[]; /** The eight stones in front of the door of words, in the order of the signs. */ stones: Spot[]; door: Spot & { w: number; h: number };
  stations: Station[]; /** Three signs in order, or a number, or a tune. */ order: number[]; heart: Spot; /** Where whatever moves at the heart stands. */ works: Spot;
  chests: (Spot & { high: boolean })[]; hermit: Spot; squat: Spot; nest: Spot; beats: P2[][]; /** Water, or light: what runs, in lengths. */ runs: P2[][]; /** Mouths, tops and lamps: what lights up or rings when it all wakes. */ tops: Spot[]; windows: Spot[];
  /** x, y, z, turn, size, kind, six to a thing: pots, stones, tufts. */ bits: Float32Array; houses: number; squares: { x: number; z: number; r: number }[];
}
/** What lies about. */
export const BIT = { stone: 0, pot: 1, tuft: 2, bush: 3, slab: 4, shard: 5 } as const;

/** Stone as it comes out of the ground there; what settles on it; what grows on it, if anything does. */
export interface Ground { stone: Rgb3; dark: Rgb3; cover: Rgb3; lie: number; green: Rgb3 | null; trunk: Rgb3; drift: boolean }
export const GROUND: Record<string, Ground> = {
  terran: { stone: [0.42, 0.37, 0.29], dark: [0.2, 0.18, 0.15], cover: [0.09, 0.13, 0.035], lie: 0.55, green: [0.07, 0.15, 0.025], trunk: [0.14, 0.1, 0.07], drift: false },
  ocean: { stone: [0.5, 0.46, 0.38], dark: [0.2, 0.21, 0.21], cover: [0.08, 0.14, 0.05], lie: 0.5, green: [0.05, 0.17, 0.05], trunk: [0.17, 0.13, 0.09], drift: false },
  desert: { stone: [0.52, 0.36, 0.22], dark: [0.27, 0.16, 0.1], cover: [0.5, 0.33, 0.17], lie: 0.8, green: null, trunk: [0.2, 0.15, 0.1], drift: true },
  ice: { stone: [0.34, 0.38, 0.42], dark: [0.15, 0.18, 0.22], cover: [0.74, 0.8, 0.86], lie: 1, green: null, trunk: [0.2, 0.2, 0.2], drift: true },
  barren: { stone: [0.34, 0.32, 0.29], dark: [0.15, 0.145, 0.14], cover: [0.25, 0.235, 0.21], lie: 0.7, green: null, trunk: [0.2, 0.2, 0.2], drift: true },
  molten: { stone: [0.24, 0.2, 0.18], dark: [0.09, 0.08, 0.08], cover: [0.07, 0.06, 0.06], lie: 0.7, green: null, trunk: [0.05, 0.05, 0.05], drift: true },
  toxic: { stone: [0.38, 0.37, 0.24], dark: [0.18, 0.18, 0.12], cover: [0.24, 0.26, 0.06], lie: 0.6, green: [0.2, 0.2, 0.03], trunk: [0.16, 0.12, 0.13], drift: false },
  exotic: { stone: [0.4, 0.34, 0.44], dark: [0.17, 0.14, 0.22], cover: [0.1, 0.24, 0.24], lie: 0.5, green: [0.03, 0.2, 0.2], trunk: [0.22, 0.1, 0.2], drift: false },
};
export const groundOf = (t: PlanetType) => GROUND[t] ?? GROUND.barren!;
interface Style { gap: GapId; dw: number; dh: number; win: readonly [number, number, number] | null; H: number; kind: number; col: Rgb3; trim: Rgb3; roofKind: number; roof: Rgb3; w: readonly [number, number]; d: readonly [number, number]; storeys: readonly [number, number]; round: boolean; th: number; set: number }
const mix = (a: Rgb3, b: Rgb3, k: number): Rgb3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
/** How each people built, before the world they built on has had its say. */
const STYLE: Record<FolkId, Style> = {
  amma: { gap: 'trap', dw: 1.9, dh: 2.9, win: [0.8, 1.1, 1.3], H: 4, kind: KIND.plain, col: [0.56, 0.44, 0.3], trim: [0.06, 0.24, 0.3], roofKind: KIND.plain, roof: [0.5, 0.4, 0.28], w: [8, 13], d: [8, 12], storeys: [1, 3], round: false, th: 0.5, set: 0.4 },
  orrin: { gap: 'lancet', dw: 3.4, dh: 6.4, win: [1.3, 3.2, 3], H: 9, kind: KIND.cyclop, col: [0.3, 0.31, 0.33], trim: [0.17, 0.18, 0.2], roofKind: KIND.ashlar, roof: [0.25, 0.26, 0.28], w: [15, 22], d: [14, 20], storeys: [1, 1], round: false, th: 1.1, set: 2 },
  silene: { gap: 'round', dw: 2.5, dh: 2.9, win: [1.1, 1.3, 1.5], H: 4.4, kind: KIND.glass, col: [0.3, 0.5, 0.52], trim: [0.5, 0.42, 0.2], roofKind: KIND.glass, roof: [0.35, 0.42, 0.6], w: [7, 12], d: [7, 12], storeys: [1, 2], round: true, th: 0.35, set: 1 },
  tamber: { gap: 'bell', dw: 2.3, dh: 3, win: [0.9, 1.2, 1.3], H: 3.8, kind: KIND.brick, col: [0.42, 0.17, 0.1], trim: [0.55, 0.5, 0.42], roofKind: KIND.tile, roof: [0.12, 0.24, 0.22], w: [7, 11], d: [7, 11], storeys: [1, 3], round: false, th: 0.45, set: 0.2 },
  tally: { gap: 'dawn', dw: 3.4, dh: 2.7, win: [1.4, 0.8, 1.9], H: 3.9, kind: KIND.ashlar, col: [0.62, 0.58, 0.5], trim: [0.5, 0.33, 0.08], roofKind: KIND.ashlar, roof: [0.5, 0.48, 0.44], w: [9, 14], d: [9, 13], storeys: [1, 2], round: false, th: 0.55, set: 0.3 },
  vesper: { gap: 'key', dw: 2.5, dh: 3.3, win: [0.7, 1.5, 1.6], H: 4.6, kind: KIND.ashlar, col: [0.17, 0.155, 0.18], trim: [0.6, 0.53, 0.4], roofKind: KIND.metal, roof: [0.3, 0.2, 0.08], w: [7, 11], d: [7, 11], storeys: [1, 2], round: false, th: 0.5, set: 1.4 },
  hollin: { gap: 'hex', dw: 2.3, dh: 2.7, win: [1.1, 1.1, 1.3], H: 3.7, kind: KIND.cyclop, col: [0.4, 0.28, 0.18], trim: [0.12, 0.11, 0.1], roofKind: KIND.wood, roof: [0.22, 0.13, 0.08], w: [7, 10], d: [6.5, 8], storeys: [1, 2], round: false, th: 0.45, set: 0 },
};
/** Places on the painted sheet, as u0 v0 u1 v1: see render/steads/lostcity-art.ts, which draws it to this. */
export const SHEET = { w: 2048, h: 1024 } as const;
const uvOf = (x: number, y: number, w: number, h: number) => [x / SHEET.w, 1 - (y + h) / SHEET.h, (x + w) / SHEET.w, 1 - y / SHEET.h] as const;
export const ART = { mural: (i: number) => uvOf((i % 4) * 512 + 3, Math.floor(i / 4) * 384 + 3, 506, 378), sign: (i: number) => uvOf(i * 128 + 2, 770, 124, 124), frieze: (from: number, long: number) => uvOf(from, 898, long, 124), blank: uvOf(1030, 774, 20, 20), rows: uvOf(1024 + 2, 770, 1020, 124) };

const TAU = Math.PI * 2, pol = (r: number, a: number): P2 => [Math.sin(a) * r, Math.cos(a) * r];
/** Turned so that a thing at a place looks at another: its +z. */
const look = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);

/** What is taken: a board of squares a metre and a half wide. */
class Board {
  private n = 440; private s = 1.5; private b = new Uint8Array(this.n * this.n);
  private each(x: number, z: number, r: number, hx: number, hz: number, f: (i: number) => boolean): boolean {
    const c = Math.cos(r), s = Math.sin(r), e = Math.abs(c) * hx + Math.abs(s) * hz, g = Math.abs(s) * hx + Math.abs(c) * hz, n = this.n, S = this.s;
    for (let j = Math.floor((z - g) / S); j <= Math.ceil((z + g) / S); j++) for (let i = Math.floor((x - e) / S); i <= Math.ceil((x + e) / S); i++) { const dx = i * S - x, dz = j * S - z; if (Math.abs(c * dx - s * dz) > hx || Math.abs(s * dx + c * dz) > hz) continue; const u = i + n / 2, v = j + n / 2; if (u < 0 || v < 0 || u >= n || v >= n || f(v * n + u)) return true; } return false;
  }
  full(x: number, z: number, r: number, hx: number, hz: number) { return this.each(x, z, r, hx, hz, (i) => !!this.b[i]); }
  take(x: number, z: number, r: number, hx: number, hz: number) { this.each(x, z, r, hx, hz, (i) => { this.b[i] = 1; return false; }); }
}

class Planner {
  readonly rng: Rng; readonly B = new Board(); readonly st: Style; readonly gr: Ground; readonly c: City; readonly streets: Street[] = [];
  constructor(readonly folk: Folk, seed: number, type: PlanetType, readonly g: (x: number, z: number) => number, readonly m: Mason) {
    this.rng = new Rng(seed); this.gr = groundOf(type); const s = STYLE[folk.id], glass = s.kind === KIND.glass; this.st = { ...s, col: glass ? s.col : mix(s.col, this.gr.stone, 0.42), roof: glass ? s.roof : mix(s.roof, this.gr.dark, 0.25) };
    const o = { x: 0, y: 0, z: 0, r: 0 }; this.c = { folk, m, edge: 260, ground: g, gate: o, camp: o, murals: [], stones: [], door: { ...o, w: 0, h: 0 }, stations: [], order: [], heart: o, works: o, chests: [], hermit: o, squat: o, nest: o, beats: [], runs: [], tops: [], windows: [], bits: new Float32Array(0), houses: 0, squares: [] };
  }
  get gap(): Gap { return GAPS[this.st.gap]; }
  base(k = 1) { return this.m.in(this.st.col, this.st.kind).shade(k * this.rng.range(0.86, 1.12)); }
  trim() { return this.m.in(this.st.trim, this.st.kind === KIND.glass ? KIND.metal : KIND.plain); }
  /** Lowest and highest ground under an oblong. */
  lie(x: number, z: number, r: number, hx: number, hz: number): [number, number] { const c = Math.cos(r), s = Math.sin(r); let lo = 1e9, hi = -1e9; for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) { const y = this.g(x + c * u * hx + s * v * hz, z - s * u * hx + c * v * hz); lo = Math.min(lo, y); hi = Math.max(hi, y); } return [lo, hi]; }

  // ---- Pieces

  /** A band round a way in, standing a hand proud of the wall. */
  frame(q: Hole, band: number, proud = 0.1) {
    const m = this.m, N = q.h > 1.6 ? 12 : 6, k = { keep: true }; const at = (i: number, out: number): [number, number] => { const t = i / N; return [q.gap(t) * q.w / 2 + out, q.y + q.h * t + (i === N ? out : 0)]; };
    m.on('fine', () => { m.quad([q.u, q.y, 0], [q.u, q.y, 0], [q.u, q.y, 0], [q.u, q.y, 0]); for (const s of [-1, 1]) for (let i = 0; i < N; i++) { const [a, y0] = at(i, 0), [b, y1] = at(i + 1, 0), [c, y2] = at(i, band), [d, y3] = at(i + 1, band), P = (w: number, y: number, z: number) => [q.u + s * w, y, z] as const; if (s > 0) { m.quad(P(a, y0, proud), P(c, y2, proud), P(d, y3, proud), P(b, y1, proud), k); m.quad(P(c, y2, proud), P(c, y2, 0), P(d, y3, 0), P(d, y3, proud), k); } else { m.quad(P(c, y2, proud), P(a, y0, proud), P(b, y1, proud), P(d, y3, proud), k); m.quad(P(c, y2, 0), P(c, y2, proud), P(d, y3, proud), P(d, y3, 0), k); } } const [w, y] = at(N, 0), [e, t] = at(N, band); m.quad([q.u - w, y, proud], [q.u + w, y, proud], [q.u + e, t, proud], [q.u - e, t, proud], k); });
  }
  /** Writing along a wall, `long` metres of it. */
  frieze(x: number, y: number, z: number, long: number, h: number) { const px = Math.min(1900, (long / h) * 124), from = this.rng.int(0, Math.max(0, Math.floor(2044 - px))); this.m.in(mix(this.st.trim, this.st.col, 0.5), KIND.art); this.m.quad([x - long / 2, y, z], [x + long / 2, y, z], [x + long / 2, y + h, z], [x - long / 2, y + h, z], { uv: ART.frieze(from, px) }); }
  sign(i: number, x: number, y: number, z: number, s: number, ch = 0, c: Rgb3 = this.st.trim) { this.m.in(c, KIND.art, ch); this.m.quad([x - s / 2, y - s / 2, z], [x + s / 2, y - s / 2, z], [x + s / 2, y + s / 2, z], [x - s / 2, y + s / 2, z], { uv: ART.sign(i) }); }
  /** How high a broken wall still stands, along it. */
  private jag(h: number, ruin: number) { const a = this.rng.range(0, 9), b = this.rng.range(0.25, 0.6); return ruin <= 0 ? undefined : (u: number) => h * clamp(1.18 - ruin * (0.75 + 0.55 * Math.sin(u * b + a) + 0.3 * Math.sin(u * 1.7 + a * 3)), 0.12, 1); }
  /** A house: its middle, which way its door looks, how it has lasted. Everything in it can be walked into. */
  house(x: number, z: number, r: number, w: number, d: number, o: { storeys?: number; ruin?: number; level?: number; mural?: number; st?: Partial<Style>; plain?: boolean; home?: boolean } = {}): Spot {
    const m = this.m, S: Style = { ...this.st, ...o.st }, rng = this.rng, [lo, hi] = this.lie(x, z, r, w / 2, d / 2), y0 = o.level ?? hi + 0.12, n = o.storeys ?? rng.int(S.storeys[0], S.storeys[1]), ruin = o.ruin ?? 0, H = S.H, th = S.th, tone = rng.range(0.82, 1.14), gap = GAPS[S.gap]; this.c.houses++;
    const wall = () => m.in(S.col, S.kind).shade(tone);
    m.at(x, y0, z, r, () => {
      wall().shade(tone * 0.85); if (o.level === undefined) { m.box(0, lo - y0 - 0.8, 0, w + 0.3, y0 - lo + 0.8, d + 0.3, { solid: true }); const drop = y0 - this.g(...m.out(0, d / 2 + 1.1)); if (drop > 0.3) m.steps(0, 0, d / 2 + 0.15, S.dw + 1, drop + 0.1, Math.max(0.7, drop * 1.4)); }
      const inner = { ...m.ink, c: mix(S.col, [0.6, 0.56, 0.48], 0.3), k: S.kind === KIND.glass ? KIND.glass : KIND.plain, sky: 1, cover: 0.3 };
      for (let s = 0; s < n; s++) {
        const top = s === n - 1, rot = top ? ruin : 0, door: Hole = { u: w / 2, y: 0, w: S.dw, h: S.dh, gap, door: true }, holes: Hole[] = [], wins = (len: number, from = 0): Hole[] => { const W = S.win; if (!W) return []; const q = Math.floor((len - 2 * from) / (W[0] * 3.2)); return Array.from({ length: q }, (_, i) => ({ u: from + ((len - 2 * from) * (i + 0.5)) / q, y: W[2], w: W[0], h: W[1], gap })); };
        if (s === 0) { holes.push(door); for (const q of wins(w / 2 - S.dw * 0.7, 0.6)) holes.push(q, { ...q, u: w - q.u }); } else holes.push(...wins(w, 0.8));
        wall(); const go = (L: number, hs: Hole[]) => m.panel(L, H, th, hs, { top: this.jag(H, rot), inner: 0.34 + 0.5 * (ruin > 0 && top ? 1 : 0), backInk: inner });
        m.at(-w / 2, s * H, d / 2, 0, () => { go(w, holes); if (s === 0) { this.trim(); this.frame(door, 0.22 + S.dw * 0.06, 0.12); if (!o.plain && rot < 0.5) m.on('fine', () => this.frieze(w / 2, H - 0.75, 0.03, w * 0.86, 0.5)); } });
        wall(); m.at(w / 2, s * H, -d / 2, Math.PI, () => go(w, rng.chance(0.4) ? wins(w, 1) : [])); wall(); m.at(w / 2, s * H, d / 2 - th, Math.PI / 2, () => go(d - 2 * th, rng.chance(0.6) ? wins(d - 2 * th, 0.8) : [])); wall(); m.at(-w / 2, s * H, -d / 2 + th, -Math.PI / 2, () => go(d - 2 * th, rng.chance(0.6) ? wins(d - 2 * th, 0.8) : []));
        for (const q of holes) if (q !== door) { const [X, Z] = m.out(-w / 2 + q.u, d / 2 + 0.05); this.c.windows.push({ x: X, y: y0 + s * H + q.y + q.h / 2, z: Z, r: r }); }
        // Up: a stair along the left wall, and a floor with a gap in it over that.
        const open = top && ruin > 0, W = w - 2 * th, D = d - 2 * th, up = D > 5.6 && (!top || S.roofKind !== KIND.tile) && H < 6 && !(top && S.roofKind === KIND.metal), run = Math.min(D - 2.2, H * 1.25), zt = D / 2 - 0.9 - run;
        if (!open || rng.chance(0.3)) {
          m.in(mix(S.roof, [0.3, 0.25, 0.2], top ? 0 : 0.5), top ? S.roofKind === KIND.glass ? KIND.glass : KIND.ashlar : KIND.wood).shade(tone); const y = (s + 1) * H - 0.3, slab = (a: number, b: number, e: number, f: number) => { if (b - a < 0.2 || f - e < 0.2) return; m.box((a + b) / 2, y, (e + f) / 2, b - a, 0.3, f - e, { solid: true, under: true }); const [X, Z] = m.out((a + b) / 2, (e + f) / 2); m.S.lid({ x: X, z: Z, r: m.f.r, hx: (b - a) / 2, hz: (f - e) / 2, y: m.f.y + y }); };
          if (up && !open) { slab(-W / 2 + 1.5, W / 2, -D / 2, D / 2); slab(-W / 2, -W / 2 + 1.5, -D / 2, zt); slab(-W / 2, -W / 2 + 1.5, D / 2 - 0.5, D / 2); m.in(S.col, KIND.ashlar).shade(tone * 0.9); m.on('fine', () => m.dim(0.35, () => m.steps(-W / 2 + 0.72, (s + 1) * H, zt, 1.4, H, run, { tread: 0.3 }))); } else slab(-W / 2, open ? rng.range(-0.2, 0.2) * W : W / 2, -D / 2, D / 2);
        }
        if (s === 0) m.on('fine', () => m.dim(0.4, () => this.furnish(W, D, S, o)));
      }
      const y = n * H; if (ruin <= 0) this.roof(w, d, y, S, tone); if (o.home) { const [X, Z] = m.out(0, 0); this.c.hermit = { x: X, y: y0, z: Z, r }; }
      if (o.mural !== undefined) { m.at(0, 0, -d / 2 + th + 0.03, 0, () => { const h = Math.min(H - 0.5, 3), W = h * 1.34; this.trim(); m.on('fine', () => m.box(0, 0.35, 0.01, W + 0.3, h + 0.1, 0.06)); m.in([0.6, 0.5, 0.36], KIND.art, 0); m.dim(0.7, () => m.quad([-W / 2, 0.4, 0.06], [W / 2, 0.4, 0.06], [W / 2, 0.4 + h, 0.06], [-W / 2, 0.4 + h, 0.06], { uv: ART.mural(o.mural!) })); const [X, Z] = m.out(0, 1.8); this.c.murals[o.mural!] = { x: X, y: y0, z: Z, r: r }; }); }
      if (this.gr.green && rng.chance(0.55)) this.vines(w, d, y, ruin);
      if (this.gr.drift && rng.chance(0.75)) this.drift(w, d, y0);
    });
    return { x, y: y0, z, r };
  }
  private furnish(W: number, D: number, S: Style, o: { mural?: number; home?: boolean }) {
    const m = this.m, rng = this.rng, big = S.H / 4; m.in(mix(S.col, this.gr.dark, 0.35), KIND.plain); if (o.mural === undefined) { m.box(W * 0.12, 0, -D / 2 + 0.45 * big, W * 0.55, 0.45 * big, 0.8 * big, { solid: true }); if (rng.chance(0.6)) this.sign(rng.int(0, 5), W * 0.12, 1.7 * big, -D / 2 + 0.03, 0.9 * big, 0); }
    m.in(mix(S.trim, this.gr.dark, 0.5), KIND.wood); if (rng.chance(0.7)) { const x = W * 0.2, z = D * 0.08; m.box(x, 0.72 * big, z, 1.7 * big, 0.12 * big, 1 * big, { solid: true }); for (const s of [-1, 1]) m.box(x + s * 0.6 * big, 0, z, 0.16 * big, 0.72 * big, 0.7 * big); }
    if (rng.chance(0.5)) { m.in(mix(S.col, this.gr.dark, 0.6), KIND.brick); m.box(W / 2 - 0.35 * big, 0, 0, 0.7 * big, 1.1 * big, 1.5 * big, { solid: true }); m.in([0.03, 0.03, 0.03], KIND.plain); m.box(W / 2 - 0.71 * big, 0.1, 0, 0.02, 0.7 * big, 0.9 * big); }
  }
  private roof(w: number, d: number, y: number, S: Style, tone: number) {
    const m = this.m, rng = this.rng, id = this.folk.id, p = 0.28; const parapet = (h: number) => { m.in(S.col, S.kind).shade(tone); for (const s of [-1, 1]) { m.box(0, y, s * (d / 2 - p / 2), w, h, p, { solid: true }); m.box(s * (w / 2 - p / 2), y, 0, p, h, d - 2 * p, { solid: true }); } };
    if (id === 'amma') { parapet(0.7); this.trim(); for (const s of [-1, 1]) for (const t of [-1, 1]) m.box(s * (w / 2 - 0.35), y + 0.7, t * (d / 2 - 0.35), 0.7, 1.2, 0.7, { w1: 0.1, d1: 0.1 }); }
    else if (id === 'tally') { parapet(0.5); this.trim(); const a = Math.min(w, d) * 0.26; if (rng.chance(0.5)) { m.lathe(0, y, 0, [[a, 0], [a, 0.3], [a * 0.9, 0.35], [0, 0.36]], 16, { solid: true }); m.in(S.trim, KIND.metal); m.at(0, y + 0.3, 0, rng.range(0, 6), () => m.box(0, 0, 0, 0.12, a * 1.1, a * 1.5, { d1: 0.1 })); } }
    else if (id === 'orrin') { m.in(S.roof, S.roofKind).shade(tone); m.box(0, y, 0, w + 2, 0.9, d + 2, { solid: true, under: true }); m.box(0, y + 0.9, 0, w - 2, 1.4, d - 2, { solid: true, w1: w * 0.6, d1: d * 0.6 }); }
    else if (id === 'tamber') { const h = Math.min(w, d) * rng.range(0.75, 1.15); m.in(S.roof, KIND.tile).shade(tone); m.at(0, y, 0, 0, () => this.pagoda(w + 0.9, d + 0.9, h)); const b = rng.chance(0.55); if (b) { const [X, Z] = m.out(0, 0); this.c.tops.push({ x: X, y: m.f.y + y + h + 0.9, z: Z, r: m.f.r }); } }
    else if (id === 'vesper') { m.in(S.roof, KIND.metal); const R = Math.min(w, d) * 0.46, n = rng.int(0, 2); parapet(0.35); this.trim(); m.lathe(0, y, 0, [[R, 0], [R, R * 0.35]], 12, { solid: true }); m.in(S.roof, KIND.metal).shade(tone); m.lathe(0, y + R * 0.35, 0, n === 0 ? [[R * 1.06, 0], [R * 0.98, R * 0.35], [R * 0.72, R * 0.7], [R * 0.36, R * 0.95], [R * 0.1, R * 1.15], [0.04, R * 1.7]] : n === 1 ? [[R * 1.05, 0], [R * 0.5, R * 0.9], [R * 0.16, R * 1.8], [0.03, R * 2.8]] : [[R * 1.05, 0], [R * 1.1, R * 0.3], [R * 0.8, R * 0.75], [R * 0.2, R * 1.1], [0.06, R * 2]], 14, { solid: true, lobes: [7, n === 2 ? 0.05 : 0] }); }
    else if (id === 'hollin') { parapet(0.4); m.in(S.roof, KIND.wood); if (rng.chance(0.5)) { for (const s of [-1, 1]) m.box(s * w * 0.3, y, d * 0.2, 0.25, 2.2, 0.25, { solid: 'wall' }); m.box(0, y + 2.2, d * 0.2 + 0.6, w * 0.8, 0.14, 2.4, { solid: true, under: true }); } }
  }
  /** A roof that sweeps up to a point, in three leaps. */
  pagoda(w: number, d: number, h: number) { const m = this.m, L = [[1, 0], [0.62, 0.3], [0.3, 0.66], [0.04, 1]] as const; for (let i = 0; i < 3; i++) { const [a, y0] = L[i]!, [b, y1] = L[i + 1]!; m.box(0, y0 * h, 0, w * a, (y1 - y0) * h, d * a, { w1: w * b, d1: d * b, bare: i < 2, solid: true, under: i === 0 }); } }
  /** A round house of glass, with a spire for a roof. */
  spire(x: number, z: number, r: number, R: number, tall: number, o: { level?: number; ruin?: number; mural?: number } = {}): Spot {
    const m = this.m, S = this.st, rng = this.rng, [lo, hi] = this.lie(x, z, r, R, R), y0 = o.level ?? hi + 0.1, n = 9, side = 2 * R * Math.sin(Math.PI / n), ap = R * Math.cos(Math.PI / n), tint = mix(S.col, rng.pick<Rgb3>([[0.75, 0.34, 0.24], [0.34, 0.3, 0.8], [0.8, 0.6, 0.22], [0.2, 0.62, 0.55]]), rng.range(0.1, 0.75)), H = S.H, ruin = o.ruin ?? 0; this.c.houses++;
    m.at(x, y0, z, r, () => {
      m.in(mix(this.gr.stone, [0.6, 0.6, 0.6], 0.3), KIND.ashlar); m.lathe(0, lo - y0 - 0.8, 0, [[R + 0.6, 0], [R + 0.5, y0 - lo + 0.8], [0, y0 - lo + 0.8]], 18); { const [X, Z] = m.out(0, 0); m.S.drum({ x: X, z: Z, R: R + 0.5, y0: lo - 0.8, y1: y0, top: true }); }
      const drop = y0 - this.g(...m.out(0, R + 1.6)); if (drop > 0.3) m.steps(0, 0, R + 0.3, 2.6, drop + 0.1, Math.max(0.7, drop * 1.4));
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU; m.at(Math.sin(a) * ap, 0, Math.cos(a) * ap, a, () => m.at(-side / 2, 0, 0, 0, () => { const door: Hole = { u: side / 2, y: 0, w: Math.min(S.dw, side * 0.92), h: S.dh, gap: this.gap, door: true }, win: Hole = { u: side / 2, y: 1.2, w: side * 0.5, h: side * 0.55, gap: this.gap }; m.in(tint, KIND.glass).shade(1 - 0.12 * (i % 2)); m.panel(side, H, S.th, i === 0 ? [door] : i % 2 && (o.mural === undefined || Math.abs(i - n / 2) > 1) ? [win] : [], { inner: 0.6, top: this.jag(H, ruin) }); if (i === 0) { this.trim(); this.frame(door, 0.2); } })); }
      if (ruin <= 0) {
        m.in(tint, KIND.glass); const lob = rng.int(3, 7), tw = rng.range(-0.09, 0.09); m.lathe(0, H, 0, [[R + 0.15, 0], [R + 0.25, 0.3], [R * 0.9, tall * 0.1], [R * 0.52, tall * 0.28], [R * 0.34, tall * 0.55], [R * 0.16, tall * 0.85], [0.03, tall]], lob * 3, { solid: true, twist: tw, lobes: [lob, 0.1] });
        { const [X, Z] = m.out(0, 0); m.S.lid({ x: X, z: Z, r: 0, hx: R * 0.7, hz: R * 0.7, y: y0 + H }); this.c.tops.push({ x: X, y: y0 + H + tall, z: Z, r: tall }); this.c.windows.push({ x: X, y: y0 + H * 0.6, z: Z, r }); } this.trim(); m.on('fine', () => m.lathe(0, H + 0.25, 0, [[R + 0.3, 0], [R + 0.38, 0.12], [R + 0.3, 0.24]], 18));
      }
      m.on('fine', () => m.dim(0.7, () => { m.in(S.trim, KIND.metal); m.lathe(R * 0.35, 0, -R * 0.3, [[0.5, 0], [0.12, 0.2], [0.1, 0.7], [0.55, 0.78], [0, 0.8]], 10); }));
      if (o.mural !== undefined) m.at(0, 0, -ap + 0.75, 0, () => { const h = 2.9, W = h * 1.34; this.trim(); m.box(0, 0, -0.1, W + 0.3, h + 0.5, 0.16, { solid: 'wall' }); m.in([0.6, 0.5, 0.36], KIND.art, 0); m.quad([-W / 2, 0.3, 0.02], [W / 2, 0.3, 0.02], [W / 2, 0.3 + h, 0.02], [-W / 2, 0.3 + h, 0.02], { uv: ART.mural(o.mural!) }); const [X, Z] = m.out(0, 1.8); this.c.murals[o.mural!] = { x: X, y: y0, z: Z, r }; });
    }); return { x, y: y0, z, r };
  }
  /** What hangs off the edge of a roof where anything grows. */
  vines(w: number, d: number, y: number, ruin: number) {
    const m = this.m, rng = this.rng, G = this.gr.green!; m.in(G, KIND.leaf, 0, 0); m.on('leaf', () => { const n = rng.int(1, 3); for (let i = 0; i < n; i++) { const s = rng.chance(0.5), k = rng.chance(0.5) ? 1 : -1, u = rng.range(-0.42, 0.42), wide = rng.range(0.8, 2.6), long = rng.range(0.4, 0.95) * y * (1 - ruin * 0.5), top = y * (1 - ruin * 0.6); for (let q = 0, N = Math.round(long * wide * 2.2); q < N; q++) { const t = rng.next() ** 1.4, a = (s ? w : d) * u + rng.range(-1, 1) * wide * (1 - t * 0.6), o = ((s ? d : w) / 2 + 0.12) * k; m.shade(rng.range(0.6, 1.35)); m.leafAt(s ? a : o, top - t * long + 0.2, s ? o : a, s ? rng.range(-0.5, 0.5) : k, 0.3, s ? k : rng.range(-0.5, 0.5), rng.range(0.28, 0.5), rng.range(0, 6)); } } });
  }
  /** Whatever the wind brings, against one side. */
  drift(w: number, d: number, y0: number) {
    const m = this.m, rng = this.rng, side = rng.int(0, 3), L = (side % 2 ? d : w) * rng.range(0.7, 1.15), h = rng.range(0.7, 2.4), out = h * rng.range(1.6, 2.6); m.at(0, 0, 0, (side * Math.PI) / 2, () => { const z0 = (side % 2 ? w : d) / 2, N = 8, M = 4, P = (i: number, j: number) => { const u = i / N, v = j / M, x = (u - 0.5) * L * (1 + v * 0.5), z = z0 - 0.1 + v * out, [X, Z] = m.out(x, z), e = Math.sin(u * Math.PI) ** 0.7; return [x, this.g(X, Z) - y0 - 0.12 + h * e * (1 - v) ** 1.7, z] as const; }; if (side === 0) return; m.in(this.gr.cover, KIND.soil, 0, 0); m.on('flat', () => { for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) m.quad(P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j), { keep: i + j > 0 }); }); });
  }
  tree(x: number, z: number, h: number) {
    const m = this.m, rng = this.rng, y = this.g(x, z), G = this.gr.green, lean = rng.range(-0.12, 0.12); m.at(x, y, z, rng.range(0, 6), () => { m.in(this.gr.trunk, KIND.wood, 0, 0.3); m.lathe(0, -0.5, 0, [[h * 0.075, 0], [h * 0.04, h * 0.14], [h * 0.032, h * 0.6], [0.05, h * 0.95]], 7); { const [X, Z] = m.out(0, 0); m.S.drum({ x: X, z: Z, R: h * 0.05, y0: y - 1, y1: y + h * 0.5 }); } for (let i = 0; i < 4; i++) m.at(0, h * (0.35 + 0.1 * i), 0, i * 1.7, () => m.box(0, 0, 0, 0.14, h * 0.42, 0.14, { w1: 0.05, d1: 0.05, bare: true }), 0.75, 0); if (G) m.on('leaf', () => { for (let i = 0; i < 5; i++) { m.in(G, KIND.leaf, 0, 0).shade(rng.range(0.7, 1.3)); const a = i * 1.26 + rng.range(-0.3, 0.3), q = i ? h * 0.24 : 0; m.leaves(Math.cos(a) * q, h * (i ? 0.72 : 0.95) + rng.range(-0.4, 0.4), Math.sin(a) * q, h * 0.24, 26, h * 0.075, () => rng.next()); } }); }, lean, lean * 0.6);
  }
  /** A picture in the open, on a wall of its own. */
  stele(x: number, z: number, r: number, i: number) {
    const m = this.m, y = this.g(x, z), W = 4.9, h = 3.66; this.B.take(x, z, r, 4, 3); m.at(x, y, z, r, () => { this.base(0.9); m.box(0, -1, -0.5, W + 1.6, 1.35, 1.9, { solid: true }); m.box(0, 0.35, -0.5, W + 0.5, h + 0.5, 0.7, { solid: 'wall', w1: W + 0.3 }); this.trim(); m.box(0, h + 0.85, -0.5, W + 1.1, 0.35, 1.2, { solid: true, under: true }); m.in([0.6, 0.5, 0.36], KIND.art, 0); m.quad([-W / 2, 0.55, -0.12], [W / 2, 0.55, -0.12], [W / 2, 0.55 + h, -0.12], [-W / 2, 0.55 + h, -0.12], { uv: ART.mural(i) }); const [X, Z] = m.out(0, 1.9); this.c.murals[i] = { x: X, y: this.g(X, Z), z: Z, r }; });
  }
  /** Somewhere high, with something at the top for whoever gets there. */
  tower(x: number, z: number, r: number, R: number, h: number, ruin = 0): Spot {
    const m = this.m, S = this.st, [lo, hi] = this.lie(x, z, 0, R, R), y0 = hi + 0.1, id = this.folk.id; this.B.take(x, z, 0, R + 2, R + 2); let top = h;
    m.at(x, y0, z, r, () => {
      this.base(); const d = { solid: true }, foot = lo - y0 - 1;
      if (id === 'silene') { m.in(S.col, KIND.glass); m.lathe(0, foot, 0, [[R * 1.3, 0], [R, h * 0.1 - foot], [R * 0.6, h * 0.5 - foot], [R * 0.8, h * 0.9 - foot], [R * 1.25, h - foot], [0, h - foot]], 20, { solid: true, lobes: [5, 0.08], twist: 0.05 }); this.trim(); m.lathe(0, h, 0, [[R * 1.25, 0], [R * 1.25, 0.9], [R * 1.1, 0.9], [R * 1.1, 0]], 20); }
      else if (id === 'hollin' || id === 'orrin') { m.box(0, foot, 0, R * 2.4, h - foot, R * 2.4, { ...d, w1: R * 1.9, d1: R * 1.9 }); m.box(0, h, 0, R * 2.5, 0.8, R * 2.5, { ...d, under: true }); top = h + 0.8; m.in(S.trim, KIND.plain); for (let i = 1; i < h / 7; i++) m.box(0, i * 7, R * 1.1 + 0.05 * i * -1, 1, 1.6, 0.6); }
      else {
        // Hollow, with a stair of floors: each has a way through to the next, and windows to look out of on the way.
        const n = Math.max(1, Math.round(h / 8)), fh = h / n; m.box(0, foot, 0, R * 2.3, -foot, R * 2.3, d);
        for (let i = 0; i < n; i++) { const w = R * 2 * (1 - i * 0.045), last = i === n - 1; for (let s = 0; s < 4; s++) { const a = (s * Math.PI) / 2, L = s % 2 ? w - 2 * S.th : w, hole: Hole = s === 0 && i === 0 ? { u: L / 2, y: 0, w: Math.min(S.dw, L * 0.6), h: S.dh, gap: this.gap, door: true } : { u: L / 2, y: fh * 0.45, w: L * 0.34, h: fh * 0.36, gap: this.gap }; m.at(Math.sin(a) * w / 2, i * fh, Math.cos(a) * w / 2, a, () => m.at(-L / 2, 0, 0, 0, () => { this.base(1 - 0.05 * (s % 2)); m.panel(L, fh, S.th, [hole], { inner: 0.4, top: last ? this.jag(fh, ruin) : undefined }); this.trim(); this.frame(hole, 0.25); })); }
          this.trim(); for (const s of [-1, 1]) { m.box(0, (i + 1) * fh - 0.3, s * w / 2, w + 0.5, 0.4, 0.5); m.box(s * w / 2, (i + 1) * fh - 0.3, 0, 0.5, 0.4, w - 0.5); }
          if (!last || ruin <= 0) { const W = w - 2 * S.th, q = W * 0.3; m.in(S.roof, KIND.wood); m.box(q / 2, (i + 1) * fh - 0.3, 0, W - q, 0.3, W, { ...d, under: true }); if (last) m.box(-W / 2 + q / 2, (i + 1) * fh - 0.3, 0, q, 0.3, W, { ...d, under: true }); } }
        if (ruin <= 0 && (id === 'tamber' || id === 'vesper')) { const w = R * 1.8; this.base(); for (const s of [-1, 1]) for (const t of [-1, 1]) m.box(s * w * 0.42, h, t * w * 0.42, 0.6, 3.4, 0.6, { solid: 'wall' }); m.in(S.roof, S.roofKind); m.at(0, h + 3.4, 0, 0, () => this.pagoda(w * 1.25, w * 1.25, R * 2.4)); }
      }
    }); const s = { x, y: y0 + top, z, r }; return s;
  }
  chest(s: Spot, high: boolean) { this.c.chests.push({ ...s, high }); }
  /** The wall round it all, with a walk along the top. `skip` leaves a way in, by the number of the side. */
  *rampart(pts: readonly P2[], h: number, th: number, gates: readonly number[]): Generator<void> {
    const m = this.m, rng = this.rng;
    for (const [i, a] of pts.entries()) {
      const b = pts[(i + 1) % pts.length]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]), r = look(a[0], a[1], b[0], b[1]) + Math.PI / 2 + Math.PI, n = Math.max(1, Math.round(L / 11)), gate = gates.includes(i), cut = gate ? 8.5 : 0; let was = 1;
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t), w = L / n; if (gate && Math.abs((t - 0.5) * L) < cut + w / 2 - 0.5) continue; was = clamp(was + rng.range(-0.3, 0.34), 0.25, 1); const [lo, hi] = this.lie(x, z, r, w / 2, th / 2), q = was > 0.8 ? 1 : was, top = Math.round(((lo + hi) / 2 + h * q) / 1.5) * 1.5; this.B.take(x, z, r, w / 2 + 1, th / 2 + 2.5); m.at(x, 0, z, r, () => { this.base(0.9); m.box(0, lo - 1, 0, w + 0.05, top - lo + 1, th, { solid: true, d1: th * 0.8 }); if (q === 1) { m.on('fine', () => { for (let j = 0; j < 4; j++) m.box((j - 1.5) * (w / 4), top, th * 0.34, w / 7, 1, 0.5, { solid: true }); }); } else { this.base(0.8); m.box(rng.range(-3, 3), lo - 0.6, th * 0.8, w * 0.5, rng.range(1, 2.4), th * 1.3, { w1: w * 0.25, d1: th * 0.4, solid: true }); } }); }
      if (this.folk.id !== 'silene') { const [lo] = this.lie(a[0], a[1], 0, 4, 4); this.B.take(a[0], a[1], r, 6, 6); m.at(a[0], lo, a[1], r, () => { this.base(0.95); const H = h * rng.range(1.2, 1.6); m.box(0, -1, 0, 9, H + 1, 9, { solid: true, w1: 7.6, d1: 7.6 }); this.trim(); m.box(0, H, 0, 8.6, 0.6, 8.6, { solid: true, under: true }); }); }
      if (gate) { const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, out = look(0, 0, x, z); this.gatehouse(x, z, out, h * 1.35, th * 1.3); this.c.gate = { x, y: this.g(x, z), z, r: out }; }
      yield;
    }
  }
  /** What they put on the two towers of a gate. */
  private crown(th: number) {
    const m = this.m, S = this.st, id = this.folk.id, d = th + 1.6; if (id === 'amma') { for (let i = 0; i < 3; i++) { if (i === 2) this.trim(); else this.base(); m.box(0, i * 1.5, 0, 4.8 - i * 1.3, 1.5, d - 0.6 - i * 1.2, { solid: true, under: true }); } }
    else if (id === 'tamber') { m.in([0.22, 0.13, 0.08], KIND.wood); for (const u of [-2.2, 2.2]) for (const v of [-1, 1]) m.box(u, 0, v * (d / 2 - 0.6), 0.5, 2.6, 0.5); m.in(S.roof, S.roofKind); m.at(0, 2.6, 0, 0, () => this.pagoda(8, d + 2.4, 7)); } else if (id === 'vesper') { this.trim(); m.box(0, 0, 0, 6.6, 0.6, d + 0.8, { under: true }); m.in(S.roof, S.roofKind); m.lathe(0, 0.6, 0, [[2.5, 0], [3, 0.9], [2.7, 2.2], [1.3, 3.5], [0.3, 4.4], [0.12, 6.6], [0.02, 6.7]], 16); }
    else if (id === 'tally') { this.trim(); m.at(0, 2.9, 0, 0, () => m.lathe(0, -0.3, 0, [[1.7, 0], [2.8, 0], [2.8, 0.6], [1.7, 0.6], [1.7, 0]], 24), Math.PI / 2, 0); m.box(0, 0, 0, 2.4, 0.9, 1.4); } else if (id === 'silene') { m.in([0.55, 0.35, 0.5], KIND.glass); m.lathe(0, 0, 0, [[2.5, 0], [2, 1.6], [0.9, 6], [0.03, 15]], 15, { lobes: [5, 0.12], twist: 0.06 }); }
    else if (id === 'orrin') { this.base(); m.box(0, 0, 0, 3.4, 3.2, 3.6, { w1: 2.4, d1: 2.6 }); m.box(0, 3.2, 0.1, 2, 2.3, 2, { w1: 1.7 }); } else { this.trim(); m.lathe(0, 0, 0, [[2.6, 0], [2.6, 1.1], [1.2, 1.1], [1.2, 0.2], [0, 0.2]], 6); }
  }
  /** A way through a wall, in the shape that people made all their ways through things. */
  gatehouse(x: number, z: number, r: number, h: number, th: number) {
    const m = this.m, [lo, hi] = this.lie(x, z, r, 8, th / 2); this.B.take(x, z, r, 10, 12); const q: Hole = { u: 9, y: 0, w: this.folk.id === 'tally' ? 10 : 7, h: Math.min(h * 0.72, 10), gap: this.gap, door: true };
    m.at(x, lo - 0.2, z, r, () => { this.base(); m.at(-9, 0, th / 2, 0, () => { m.panel(18, h + hi - lo, th, [q], {}); this.trim(); this.frame(q, 0.9, 0.3); m.at(18, 0, -th, Math.PI, () => this.frame(q, 0.9, 0.3)); this.frieze(9, h * 0.8, 0.05, 15, 1.5); }); this.trim(); m.box(0, h + hi - lo, 0, 19.4, 0.8, th + 1.6, { solid: true, under: true }); for (const s of [-1, 1]) { this.base(0.9); m.box(s * 12, -1, 0, 7, h * 1.25, th + 3, { solid: true, w1: 5.8, d1: th + 1.6 }); m.at(s * 12, h * 1.25 - 1, 0, 0, () => this.crown(th)); } });
  }
  /** The door that asks. In front of it stand eight stones, one to a sign. It leads in to the heart. */
  wordDoor(x: number, z: number, r: number, h = 7.5) {
    const m = this.m, w = 4.2, q: Hole = { u: 7, y: 0, w, h: 5, gap: this.gap, door: true }, [lo, hi] = this.lie(x, z, r, 6, 1), y = hi + 0.05; this.B.take(x, z, r, 11, 15); m.at(x, y, z, r, () => {
      this.base(); m.box(0, lo - y - 1, 0, 15, y - lo + 1, 4.4, { solid: true }); m.at(-7, 0, 1, 0, () => { m.panel(14, h, 2, [q], {}); this.trim(); this.frame(q, 0.5, 0.2); }); this.trim(); m.box(0, h, 0, 15, 0.7, 3.2, { solid: true, under: true }); m.box(0, 5.75, 1.12, 7.4, 1.35, 0.14); const drop = y - this.g(...m.out(0, 3.4)); if (drop > 0.3) m.steps(0, 0, 2.2, 6, drop + 0.1, drop * 1.5 + 0.4);
      m.block(0, 0, 0, 14, 5.6, 0.5, false, 'door');
      for (let i = 0; i < 8; i++) { const a = (i - 3.5) * 0.3, [X, Z] = m.out(Math.sin(a) * 11.5, Math.cos(a) * 11.5); const Y = this.g(X, Z), rr = r + a + Math.PI; void rr; this.c.stones[i] = { x: X, y: Y, z: Z, r: r + a }; }
    });
    this.c.door = { x, y, z, r, w, h: 5 };
    for (const [i, s] of this.c.stones.entries()) m.at(s.x, s.y, s.z, s.r, () => { this.base(0.95); m.box(0, -0.6, 0, 1.15, 2.7, 0.6, { solid: 'wall', w1: 0.95, d1: 0.45 }); for (const t of [0, Math.PI]) m.at(0, 0, 0, t, () => this.sign(i, 0, 1.35, 0.31, 0.85, 24 + i, [0.85, 0.8, 0.7])); });
  }

  // ---- Filling in

  road(line: P2[], w: number, o: { bare?: boolean; level?: (x: number, z: number) => number } = {}) {
    this.streets.push({ line, w, bare: o.bare }); for (let i = 0; i + 1 < line.length; i++) { const [a, b] = [line[i]!, line[i + 1]!], L = Math.hypot(b[0] - a[0], b[1] - a[1]); this.B.take((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, look(a[0], a[1], b[0], b[1]), w / 2, L / 2 + w / 2); }
    this.m.in(mix(this.gr.stone, [0.35, 0.34, 0.32], 0.35), KIND.pave, 0, 0.8); this.m.on('flat', () => this.m.ribbon(line, w / 2, 0.1, { step: 4, across: Math.max(2, Math.round(w / 3)), edge: 0.25, level: o.level }));
  }
  square(x: number, z: number, R: number) { this.c.squares.push({ x, z, r: R }); this.B.take(x, z, 0, R * 0.9, R * 0.9); this.B.take(x, z, Math.PI / 4, R * 0.9, R * 0.9); this.m.in(mix(this.gr.stone, [0.4, 0.38, 0.35], 0.4), KIND.pave, 0, 0.8); this.m.on('flat', () => this.m.disc(x, z, R, 0.12)); }
  /** Houses down both sides of every street, as they fit. */
  *line(o: { ruin(x: number, z: number): number; most?: number; keep?: number; build?(x: number, z: number, r: number, w: number, d: number, i: number): void } ): Generator<void> {
    const rng = this.rng, S = this.st; let n = 0; for (const s of this.streets) {
      if (s.bare) continue; for (const side of [-1, 1]) for (let i = 0; i + 1 < s.line.length; i++) {
        const [a, b] = [s.line[i]!, s.line[i + 1]!], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, nx = dz * side, nz = -dx * side; let t = rng.range(0, 3);
        while (t < L && n < (o.most ?? 300)) { const w = rng.range(S.w[0], S.w[1]), d = rng.range(S.d[0], S.d[1]), off = s.w / 2 + S.set + d / 2 + 0.8, x = a[0] + dx * (t + w / 2) + nx * off, z = a[1] + dz * (t + w / 2) + nz * off, r = Math.atan2(-nx, -nz); if (Math.hypot(x, z) < this.c.edge - 8 && !this.B.full(x, z, r, w / 2 + 0.4, d / 2 + 0.3)) { this.B.take(x, z, r, w / 2 + 0.3, d / 2 + 0.3); if (rng.chance(o.keep ?? 0.94)) { n++; if (o.build) o.build(x, z, r, w, d, n); else if (S.round) this.spire(x, z, r, Math.min(w, d) / 2, rng.chance(0.13) ? rng.range(26, 38) : rng.range(6, 19), { ruin: o.ruin(x, z) }); else this.house(x, z, r, w, d, { ruin: o.ruin(x, z) }); yield; } else this.garden(x, z, Math.min(w, d) / 2); t += w + rng.range(0.3, 1.6); } else t += 2.5; }
      }
    }
  }
  private garden(x: number, z: number, r: number) { if (this.gr.green) this.tree(x, z, this.rng.range(5, 10)); this.c.squares.push({ x, z, r }); }
  /** Two houses get pictures, and one somebody living in it, in place of what was there. */
  *dressed(spots: readonly { x: number; z: number; r: number }[], first: number) { let i = first; for (const s of spots) { const w = Math.max(9, this.st.w[0] + 1), d = Math.max(9, this.st.d[0] + 1); this.B.take(s.x, s.z, s.r, w / 2 + 1, d / 2 + 1.5); if (i < 6) { if (this.st.round) this.spire(s.x, s.z, s.r, 6, 14, { mural: i }); else this.house(s.x, s.z, s.r, w, d, { mural: i, storeys: 1 }); } else if (this.st.round) { const q = this.spire(s.x, s.z, s.r, 5, 7); this.c.hermit = q; } else this.house(s.x, s.z, s.r, w, d, { storeys: 1, home: true }); i++; yield; } }
  /** Stones, pots and whatever grows, where there is room for it. */
  *litter() {
    const rng = this.rng, out: number[] = [], E = this.c.edge, glass = this.folk.id === 'silene', green = !!this.gr.green; let n = 0;
    for (let j = -E; j < E; j += 4.6) { for (let i = -E; i < E; i += 4.6) { const x = i + rng.range(0, 4.6), z = j + rng.range(0, 4.6); if (Math.hypot(x, z) > E + 6) continue; const u = rng.next(), k = green ? (u < 0.5 ? BIT.tuft : u < 0.66 ? BIT.bush : u < 0.86 ? BIT.stone : u < 0.93 ? BIT.slab : BIT.pot) : u < 0.5 ? BIT.stone : u < 0.72 ? BIT.slab : u < 0.84 ? BIT.pot : -1; if (k < 0) continue; const y = this.g(x, z); if (this.m.S.shove(x, y + 0.1, z, 0.5)) continue; const f = this.m.S.floor(x, y + 1.2, z), Y = f > y ? f : y; out.push(x, Y, z, rng.range(0, 6.28), rng.range(0.6, 1.5), glass && k === BIT.slab ? BIT.shard : k); } if (++n % 4 === 0) yield; }
    this.c.bits = Float32Array.from(out);
  }
}
/** Each people’s own plan. */
const LAY: Record<FolkId, (p: Planner) => Generator<void>> = {
  /** Square on square, with water where others have gutters, and four stairs going up to the sky. */
  *amma(p) {
    const { m, g, c, rng } = p, E = 212; c.edge = 262; const half = 46, lines = [84, 126, 168, 206];
    p.B.take(0, 0, 0, 66, 66); for (const s of [1, -1]) { p.road([[s * 0, 66], [0, E + 8]].map(([x, z]) => [x!, z! * s] as const), 13); p.road([[66, 0], [E, 0]].map(([x, z]) => [x! * s, z!] as const), 11); } for (const q of lines) for (const s of [-1, 1]) { p.road([[-206, s * q], [206, s * q]], q === 84 ? 10 : 6); p.road([[s * q, -206], [s * q, 206]], q === 84 ? 10 : 6); } yield;
    m.in(p.gr.stone, KIND.pave, 0, 0.8); m.on('flat', () => { m.disc(0, 0, 82, 0.1, { r0: 40, n: 4 * 8 }); });
    const [lo] = p.lie(0, 0, 0, half, half), G = Math.max(...[0, 1, 2, 3].map((i) => g(...pol(half + 4, (i * Math.PI) / 2)))); m.at(0, G, 0, 0, () => {
      const T = 9, th = 6.2; for (let i = 0; i < T; i++) { const w = half * 2 - i * 9.4; p.base(i % 2 ? 0.94 : 1.03); m.box(0, i ? i * th : lo - G - 1, 0, w, i ? th : th + G - lo + 1, w, { solid: true, w1: w - 2.4, d1: w - 2.4 }); p.trim(); for (const s of [-1, 1]) { m.box(0, (i + 1) * th - 0.7, s * (w / 2 - 1), w - 1.6, 0.75, 0.9); m.box(s * (w / 2 - 1), (i + 1) * th - 0.7, 0, 0.9, 0.75, w - 1.6); } }
      const H = T * th, top = half - ((T - 1) * 9.4) / 2 - 1.2; c.heart = { x: 0, y: G + H, z: 0, r: 0 }; c.works = { x: 0, y: G + H, z: 0, r: 0 };
      for (let s = 0; s < 4; s++) m.at(0, 0, 0, (s * Math.PI) / 2, () => { const z0 = top + 0.4, run = half + 5 - z0; p.base(1.05); m.steps(0, H, z0, 9, H, run, { tread: 0.62 }); for (const t of [-1, 1]) { p.trim(); const n = 14; for (let i = 0; i < n; i++) { const y = H * (1 - (i + 1) / n), z = z0 + (run * i) / n; m.box(t * 7.6, y - 1.5, z + run / n / 2, 0.8, H / n + 2.1, run / n); m.box(t * 4.9, y - 1.5, z + run / n / 2, 0.8, H / n + 2.1, run / n); } m.in([0.1, 0.34, 0.4], KIND.water, 12 + 1, 0); m.on('flat', () => { let d = 0; for (let i = 0; i < n; i++) { const ya = H * (1 - i / n) + 0.35, yb = H * (1 - (i + 1) / n) + 0.35, za = z0 + (run * i) / n, zb = z0 + (run * (i + 1)) / n, sx = t * 6.25; m.quad([sx - 1, yb, zb], [sx + 1, yb, zb], [sx + 1, ya, za], [sx - 1, ya, za], { keep: i > 0, uv: [0, d + 7, 2, d] }); d += 7; } }); } });
      p.trim(); for (const s of [-1, 1]) for (const t of [-1, 1]) m.box(s * top * 0.8, H, t * top * 0.8, 1.3, 6, 1.3, { solid: 'wall', w1: 1 }); m.box(0, H + 6, 0, top * 2, 1, top * 2, { under: true, solid: true });
    }); yield;
    for (let s = 0; s < 4; s++) { const [x, z] = pol(62, (s * Math.PI) / 2); void z; m.in([0.1, 0.34, 0.4], KIND.water, 13, 0); if (s % 2) { m.on('flat', () => m.disc(x, 0, 7, 0.34, { n: 20, rings: 2 })); ring(p, x, 0, 7.4); } }
    // The long way round: from the cistern to the foot of the stair, by three stones that can be turned.
    const C: P2 = [-206, -126], way: P2[] = [C, [-84, -126], [-84, 126], [84, 126], [84, 0], [54, 0]]; c.runs = [[way[0]!, way[1]!], [way[1]!, way[2]!], [way[2]!, way[3]!], [way[3]!, way[4]!, way[5]!]];
    c.runs.forEach((l, i) => { trough(p, l, 1.5); m.in([0.1, 0.34, 0.4], KIND.water, 8 + i, 0); m.on('flat', () => m.ribbon(l, 1.25, 0.34, { step: 5, across: 1 })); });
    [[1, 3, 1], [2, 1, 2], [3, 2, 0]].forEach(([i, right, start], k) => { const q = way[i!]!; p.B.take(q[0], q[1], 0, 4, 4); c.stations.push({ x: q[0], y: g(...q), z: q[1], r: 0, n: 4, right: right!, start: start!, mark: k, base: 0 }); });
    p.B.take(C[0], C[1], 0, 9, 9); m.at(C[0], g(...C), C[1], Math.PI / 2, () => { p.base(); m.lathe(0, -2, 0, [[9, 0], [8.4, 13], [8.8, 13.4], [7.8, 13.4], [7.8, 12], [0, 12]], 20, { solid: true }); m.in([0.1, 0.34, 0.4], KIND.water, 0, 0); p.sign(0, 0, 6, 8.9, 2.6); }); c.chests.push({ x: C[0], y: g(...C) + 10.1, z: C[1], r: 0, high: true }); yield;
    for (const [i, x, z, r] of [[0, 0, 0, 0], [1, 30, 74, 0], [2, -74, -30, -Math.PI / 2]] as const) if (i) p.stele(x, z, r + Math.PI, i); p.stele(13, 190, -Math.PI / 2 - 0.3, 0);
    p.wordDoor(0, 64, 0); for (const [x, z] of [[147, 147], [-147, 147], [147, -105]] as const) p.chest(p.tower(x, z, 0, 5, rng.range(26, 38)), true);
    yield* p.dressed([{ x: 105, z: 98, r: Math.PI }, { x: -105, z: -105, r: Math.PI }, { x: 105, z: -147, r: 0 }, { x: -186, z: 105, r: Math.PI / 2 }], 3); c.squat = { x: -147, y: 0, z: -40, r: 0 }; p.B.take(-147, -40, 0, 17, 17); p.square(-147, -40, 15); yield;
    yield* p.rampart([[228, 228], [228, -228], [-228, -228], [-228, 228]].map(([x, z]) => [x! * 0.97, z! * 0.97] as const), 11, 4.5, [3]); yield;
    yield* p.line({ ruin: (x, z) => decay(p, x, z), most: 190 });
  },
  /** Everything in long straight lines, twice as large as it has any right to be, and somebody sitting at the end. */
  *orrin(p) {
    const { m, g, c, rng } = p; c.edge = 282; const xs = [-132, -66, 66, 132]; p.B.take(0, 30, 0, 50, 90); p.B.take(0, -92, 0, 42, 42);
    for (const x of xs) p.road([[x, -208], [x, 208]], 12); for (const z of [-170, -28 - 118, 168]) p.road([[-150, z], [150, z]], 11); p.road([[0, 120], [0, 252]], 18); p.road([[-132, 30], [-52, 30]], 10); p.road([[52, 30], [132, 30]], 10); yield;
    m.in(p.gr.stone, KIND.pave, 0, 0.8); m.on('flat', () => m.ribbon([[0, -48], [0, 120]], 50, 0.12, { step: 6, across: 16 }));
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const z = 128 + i * 13; column(p, s * 15, z, 1.7, 15, rng.chance(0.25) ? rng.range(0.2, 0.7) : 1); }
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const z = -40 + i * 19; column(p, s * 47, z, 2, 20, rng.chance(0.2) ? rng.range(0.2, 0.7) : 1); if (i < 8 && rng.chance(0.7)) { m.at(s * 47, g(s * 47, z + 9) + 20, z + 9.5, Math.PI / 2, () => { p.base(0.9); m.box(0, 0.4, 0, 20, 2.2, 3.4, { solid: true, under: true }); }); } } yield;
    // Five who sit, and the five posts they used to look at.
    const sit: [number, number, number, number, number][] = [[-30, 92, 3, 0, 0], [30, 92, 6, 5, 3], [-32, 42, 1, 2, 4], [32, 42, 5, 7, 1], [0, 66, 4, 2, 5]]; for (const [x, z, right, start, mark] of sit) { const a = (right * TAU) / 8, D = x ? 21 : 40, q: P2 = [x + Math.sin(a) * D, z + Math.cos(a) * D]; c.stations.push({ x, y: g(x, z), z, r: 0, n: 8, right, start, mark, base: 0, to: q }); sitter(p, x, z); m.at(q[0], g(...q), q[1], a + Math.PI, () => { p.base(); m.box(0, -1, 0, 2.2, 6.2, 1.4, { solid: 'wall', w1: 1.7, d1: 1 }); p.sign(mark, 0, 3.5, 0.72, 1.6, 0, [0.85, 0.8, 0.7]); m.at(0, 0, 0, Math.PI, () => p.sign(mark, 0, 3.5, 0.72, 1.6, 0, [0.85, 0.8, 0.7])); }); }
    c.works = { x: 0, y: g(0, -92), z: -92, r: 0 }; c.heart = { x: 0, y: g(0, -64), z: -62, r: 0 }; m.at(0, g(0, -92), -92, 0, () => { p.base(0.9); m.box(0, -2, -3, 46, 4, 46, { solid: true }); m.steps(0, 2, 20, 30, 2.1, 4); m.box(0, 2, -14, 34, 17, 20, { solid: true, id: 'seat' }); m.box(0, 19, -21, 34, 26, 5, { solid: true }); for (const s of [-1, 1]) m.box(s * 19.5, 2, -9, 5, 24, 30, { solid: true, d1: 28 }); p.trim(); p.frieze(0, 46, -18.4, 30, 3); }); c.heart.y = g(0, -92) + 2; yield;
    p.wordDoor(0, -34, 0, 12); p.stele(-58, 150, Math.PI / 2 + 0.3, 0); p.stele(40, 108, Math.PI + 0.6, 1); p.stele(-99, -28, 0, 2);
    for (const [x, z] of [[100, 100], [-100, -100], [99, -70]] as const) p.chest(p.tower(x, z, 0, 6, rng.range(34, 48)), true);
    yield* p.dressed([{ x: -100, z: 62, r: Math.PI / 2 }, { x: 100, z: 62, r: -Math.PI / 2 }, { x: 99, z: -28, r: Math.PI / 2 }, { x: -99, z: 196, r: Math.PI }], 3); c.squat = { x: -99, y: 0, z: 118, r: 0 }; p.B.take(-99, 118, 0, 18, 18); yield;
    yield* p.rampart([[60, 262], [172, 190], [172, -190], [60, -232], [-60, -232], [-172, -190], [-172, 190], [-60, 262]], 15, 6, [7]); yield; yield* p.line({ ruin: (x, z) => decay(p, x, z) * 0.9, most: 90 });
  },
  /** One street, going round and round, and nothing in it that has a corner. */
  *silene(p) {
    const { m, g, c, rng } = p; c.edge = 275; const at = (t: number): P2 => pol(54 + t * 15.6, t * 2.3), /** As near that as there is room beside the street. */ by = (r: number, a: number, off = 10.5): P2 => { const turn = (15.6 * TAU) / 2.3, r0 = 54 + (15.6 * a) / 2.3 + off; return pol(r0 + Math.max(0, Math.round((r - r0) / turn)) * turn, a); }, line: P2[] = []; for (let t = 0; t <= 13.2; t += 0.14) line.push(at(t)); p.B.take(0, 0, 0, 44, 44); p.B.take(0, 0, Math.PI / 4, 44, 44); p.square(0, 0, 47); p.road(line, 8); for (let i = 0; i < 4; i++) { const a = [0, 1.9, 3.2, 4.7][i]!; p.road(Array.from({ length: 12 }, (_, k) => pol(48 + k * 19.5, a + Math.sin(k * 0.6 + i) * 0.05)), i ? 5 : 9); } yield;
    c.works = { x: 0, y: g(0, 0), z: 0, r: 0 }; c.heart = { x: 0, y: g(0, 9), z: 10.5, r: 0 };
    m.at(0, g(0, 0), 0, 0, () => { p.base(); m.in(mix(p.st.col, [0.5, 0.7, 0.8], 0.4), KIND.glass); m.lathe(0, -2, 0, [[9, 0], [8, 2.4], [5.4, 14], [3.6, 34], [2.6, 60], [1.1, 84], [0.05, 96]], 24, { solid: true, twist: 0.03, lobes: [6, 0.12] }); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.45, h = 26 + 7 * ((i * 3) % 7); m.in(mix(p.st.col, [0.7, 0.4, 0.5], i / 9), KIND.glass); m.lathe(Math.sin(a) * 22, -2, Math.cos(a) * 22, [[3.2, 0], [2.3, h * 0.2], [1.5, h * 0.6], [1.9, h * 0.9], [0.9, h], [0.7, h]], 15, { solid: true, twist: -0.04, lobes: [5, 0.1] }); c.tops.push({ x: Math.sin(a) * 22, y: g(0, 0) + h, z: Math.cos(a) * 22, r: h }); } p.trim(); for (const y of [13, 30, 52]) m.lathe(0, y, 0, [[7 - y * 0.065, 0], [7.9 - y * 0.065, 0.4], [7 - y * 0.065, 0.8]], 24); }); c.tops.push({ x: 0, y: g(0, 0) + 94, z: 0, r: 96 }); yield;
    // The light comes down at the first lens and is handed on.
    const L: P2[] = [by(150, 2.6, 21), by(128, 3.75, 21), by(98, 5.1, 21), by(74, 0.55, 21), [0, 0]]; for (let i = 0; i < 4; i++) { const [x, z] = L[i]!, to = L[i + 1]!, a = look(x, z, ...to), right = [3, 6, 1, 5][i]!; c.stations.push({ x, y: g(x, z), z, r: 0, n: 8, right, start: [6, 2, 4, 0][i]!, mark: i, base: a - (right * TAU) / 8, to }); p.B.take(x, z, 0, 6, 6); m.at(x, g(x, z), z, 0, () => { p.base(); m.in(mix(p.gr.stone, [0.6, 0.6, 0.6], 0.3), KIND.ashlar); m.lathe(0, -1, 0, [[3, 0], [2.6, 1.4], [1.1, 1.8], [0.7, 12.6], [1.5, 13.2], [0, 13.3]], 16, { solid: true }); }); }
    c.runs = [L]; for (const [i, r, a, t] of [[0, 210, 0.13, 0], [1, 62, 5.9, 0], [2, 130, 1.72, 0]] as const) { const [x, z] = by(r, a, 8); p.stele(x, z, look(x, z, 0, 0) + t + (i === 0 ? Math.PI : 0), i); } p.wordDoor(0, 36, 0, 8); for (const [r, a] of [[170, 1.1], [190, 3.1], [120, 4.5]] as const) { const [x, z] = by(r, a, 21); p.chest(p.tower(x, z, 0, 4.4, rng.range(28, 42)), true); }
    yield* p.dressed([2.2, 3.4, 5.6, 4.2].map((a, i) => { const [x, z] = by([112, 166, 190, 226][i]!, a); return { x, z, r: look(x, z, 0, 0) }; }), 3); { const [x, z] = by(196, 2.35, 21); c.squat = { x, y: 0, z, r: 0 }; p.square(x, z, 16); } yield;
    // No wall: a ring of blades, set on edge, with the wind for a gatekeeper.
    for (let i = 0; i < 64; i++) { const a = ((i + 0.5) / 64) * TAU, [x, z] = pol(262 + 4 * Math.sin(i * 2.1), a); if (Math.abs(a) < 0.07 || TAU - a < 0.07) continue; const h = 9 + 7 * Math.abs(Math.sin(i * 1.3)); m.at(x, g(x, z), z, a + 0.5, () => { m.in(p.st.col, KIND.glass).shade(0.8 + 0.3 * rng.next()); m.box(0, -2, 0, 7, h * (rng.chance(0.2) ? 0.35 : 1), 0.7, { solid: true, w1: 1.2, d1: 0.3 }); }, rng.range(-0.1, 0.1), 0); } { const [x, z] = pol(262, 0); c.gate = { x, y: g(x, z), z, r: 0 }; p.gatehouse(x, z, 0, 12, 3); } yield;
    yield* p.line({ ruin: (x, z) => (rng.chance(0.3) ? decay(p, x, z) : 0), most: 200, keep: 0.92 });
    // What hangs in the gardens: a breath apiece.
    for (const s of c.squares.slice(0, 40)) if (s.r < 8) c.tops.push({ x: s.x, y: g(s.x, s.z) + 5, z: s.z, r: 1 });
  },
  /** Crooked rings and steep roofs, and wherever one looks, something to ring. */
  *tamber(p) {
    const { m, g, c, rng } = p; c.edge = 272; const wob = (r: number, a: number, k: number) => r + Math.sin(a * 3 + k) * r * 0.05 + Math.sin(a * 5 + k * 2) * 4, loop = (r: number, k: number): P2[] => Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * TAU; return pol(wob(r, a, k), a); }); p.square(0, 0, 46); p.B.take(0, 0, 0, 30, 30);
    [84, 132, 182, 228].forEach((r, i) => p.road(loop(r, i), i === 1 ? 8 : 5)); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, k = rng.range(0, 6); p.road(Array.from({ length: 11 }, (_, j) => pol(46 + j * 19.2, a + Math.sin(j * 0.7 + k) * 0.07 * (i ? 1 : 0.3))), i ? 5 : 9); } yield;
    c.works = { x: 0, y: g(0, 0), z: 0, r: 0 }; c.heart = { x: 0, y: g(0, 0) + 0.3, z: 4, r: 0 }; m.at(0, g(0, 0), 0, 0, () => { p.base(0.9); m.box(0, -2, 0, 30, 2.3, 30, { solid: true }); for (const s of [-1, 1]) for (const t of [-1, 1]) { m.at(s * 11.5, 0.3, t * 11.5, 0, () => { p.base(); m.box(0, 0, 0, 4.4, 44, 4.4, { solid: true, w1: 3.2, d1: 3.2 }); p.trim(); for (const y of [12, 26, 40]) m.box(0, y, 0, 5, 0.8, 5); }); } for (const y of [27, 44]) for (const s of [-1, 1]) { m.in([0.22, 0.13, 0.08], KIND.wood); m.box(0, y, s * 11.5, 27, 2, 2, { solid: true, under: true }); m.box(s * 11.5, y, 0, 2, 2, 27, { solid: true, under: true }); } m.in([0.22, 0.13, 0.08], KIND.wood); m.box(0, 40, 0, 2.4, 2.6, 25, { solid: true, under: true }); m.in(p.st.roof, KIND.tile); m.at(0, 46, 0, 0, () => p.pagoda(34, 34, 24)); }); yield;
    const tune = [0, 2, 1, 4, 3, 0]; for (let i = 0; i < 5; i++) { const a = [0.45, 1.75, 2.9, 4.1, 5.4][i]!, [x, z] = pol(108, a), h = [40, 34, 28, 23, 18][i]!; const s = p.tower(x, z, look(x, z, 0, 0), 4.6, h); c.stations.push({ x: x, y: g(x, z), z, r: look(x, z, 0, 0), n: 1, right: 0, start: 0, mark: i, base: 0 }); c.tops.push({ x, y: s.y + 1.2, z, r: -1 - i }); if (i < 2) p.chest(s, true); } const o = rng.int(0, 4); c.order = tune.map((q) => (q + o) % 5); c.runs = [[[24, 24]]];
    m.at(22, g(22, 26), 26, 0.7, () => { p.base(0.8); m.lathe(0, -0.5, 0, [[1.6, 0], [1.3, 1.4], [0, 1.45]], 12, { solid: true }); p.trim(); m.lathe(0, 0.9, 0, [[0.9, 0], [0.5, 0.15], [0.5, 0.6]], 12); });
    p.stele(-22, 24, Math.PI * 0.75 + Math.PI, 0); p.stele(34, -12, -Math.PI / 2, 1); { const [x, z] = pol(158, 0.1); p.stele(x, z, Math.PI / 2, 2); } p.wordDoor(0, 29, 0, 8); { const [x, z] = pol(206, 3.5); p.chest(p.tower(x, z, 1, 5, 44, 0.3), true); }
    yield* p.dressed([0.9, 2.3, 4.7, 3.3].map((a, i) => { const [x, z] = pol([156, 158, 156, 206][i]!, a); return { x, z, r: look(x, z, 0, 0) }; }), 3); { const [x, z] = pol(205, 5.1); c.squat = { x, y: 0, z, r: 0 }; p.square(x, z, 15); } yield;
    yield* p.rampart(Array.from({ length: 16 }, (_, i) => pol(wob(256, ((i - 0.5) / 16) * TAU, 1), ((i - 0.5) / 16) * TAU)), 9, 3.5, [0]); yield; yield* p.line({ ruin: (x, z) => decay(p, x, z), most: 230, keep: 0.93 });
  },
  /** Twelve streets for twelve months, and in the middle the thing that tells them apart. */
  *tally(p) {
    const { m, g, c, rng } = p; c.edge = 276; p.square(0, 0, 84); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; p.road([pol(84, a), pol(250, a)], i ? 7 : 13); } for (const r of [126, 172, 220]) p.road(Array.from({ length: 49 }, (_, i) => pol(r, (i / 48) * TAU)), 6); yield;
    const y = g(0, 0); c.works = { x: 0, y: y + 3, z: 0, r: 0 }; c.heart = { x: 0, y: y + 3, z: 13, r: 0 }; m.at(0, y, 0, 0, () => { p.base(1.05); m.lathe(0, -3, 0, [[30, 0], [29.5, 3.6], [24, 3.6], [23.6, 4.8], [18.4, 4.8], [18, 6], [0, 6]], 48, { solid: true }); for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * Math.PI) / 2, () => { p.base(); m.steps(0, 3, 17.6, 7, 3.1, 15, { tread: 0.25 }); }); p.trim(); m.lathe(0, 3, 0, [[9, 0], [8.4, 2.2], [0, 2.2]], 24, { solid: true }); });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, [x, z] = pol(66, a + TAU / 24); m.at(x, g(x, z), z, a + TAU / 24 + Math.PI, () => { p.base(); m.box(0, -1, 0, 3.4, 5.4, 1.6, { solid: 'wall', w1: 2.6, d1: 1.1 }); p.trim(); m.box(0, 4.4, 0, 3, 0.35, 1.5); p.sign(i % 8, 0, 2.5, 0.72, 2, 12 + i, [0.85, 0.8, 0.7]); m.at(0, 0, 0, Math.PI, () => p.sign(i % 8, 0, 2.5, 0.72, 2, 12 + i, [0.85, 0.8, 0.7])); }); } const day = rng.int(0, 7); c.order = [day, (day + 4) % 12, (day + 9) % 12]; if (new Set(c.order.map((q) => q % 8)).size < 3) c.order[2] = (day + 2) % 8;
    c.stations.push({ x: 0, y: y + 3, z: -11, r: 0, n: 12, right: 0, start: (day + 6) % 12, mark: 0, base: TAU / 24 }); yield;
    // The list of three, by the steps.
    m.at(11, g(11, 46), 46, 0, () => { p.base(); m.box(0, -1, 0, 5.6, 4.4, 1, { solid: 'wall' }); c.order.forEach((q, i) => p.sign(q % 8, (i - 1) * 1.7, 2.1, 0.53, 1.5, 0, [0.85, 0.8, 0.7])); });
    p.wordDoor(0, 40, 0, 7.5); { const q: [number, number, number][] = [[1, 104, 0.26], [0, 196, 0.06], [2, 104, 3.9]]; for (const [i, r, a] of q) { const [x, z] = pol(r, a); p.stele(x, z, look(x, z, 0, 0) + (i === 0 ? Math.PI / 2 + Math.PI : 0), i); } } for (const [r, a] of [[149, 1.3], [196, 2.35], [149, 4.45]] as const) { const [x, z] = pol(r, a); p.chest(p.tower(x, z, a, 5, rng.range(28, 40)), true); }
    yield* p.dressed([0.78, 2.9, 5.5, 6.02].map((a, i) => { const [x, z] = pol([148, 148, 148, 236][i]!, a); return { x, z, r: look(x, z, 0, 0) }; }), 3); { const [x, z] = pol(196, 4.97); c.squat = { x, y: 0, z, r: 0 }; p.square(x, z, 16); } yield;
    yield* p.rampart(Array.from({ length: 12 }, (_, i) => pol(266, ((i - 0.5) / 12) * TAU)), 10, 4, [0]); yield; yield* p.line({ ruin: (x, z) => decay(p, x, z), most: 200 });
  },
  /** A road for the dead, with every good thing along it, and huts round the outside for everybody else. */
  *vesper(p) {
    const { m, g, c, rng } = p; c.edge = 284; const Z = [150, 110, 70, 30, -10]; p.road([[0, 262], [0, -60]], 14); for (const z of Z) p.road([[-118, z], [118, z]], 6); for (const x of [-118, 118]) p.road([[x, 170], [x, -190]], 6); for (const x of [-60, 60]) p.road([[x, 160], [x, -40]], 5); for (const z of [-150, -190]) p.road([[-118, z], [118, z]], 5); for (const x of [-162, 162]) p.road([[x, 190], [x, -190]], 5); yield;
    const y = g(0, -104), R = 23; p.B.take(0, -104, 0, 40, 40); p.square(0, -104, 44); c.works = { x: 0, y: y + 3, z: -104, r: 0 }; c.heart = { x: 0, y: y + 3, z: -104, r: 0 }; m.at(0, y, -104, 0, () => {
      p.base(); m.lathe(0, -3, 0, [[33, 0], [32.4, 4.5], [29, 4.5], [28.6, 6], [0, 6]], 40, { solid: true }); m.steps(0, 3, 28.4, 12, 3.2, 8); const n = 16, side = 2 * R * Math.sin(Math.PI / n), ap = R * Math.cos(Math.PI / n); for (let i = 0; i < n; i++) { const a = (i / n) * TAU; m.at(Math.sin(a) * ap, 3, Math.cos(a) * ap, a, () => m.at(-side / 2, 0, 0, 0, () => { p.base(i % 2 ? 1 : 0.9); const q: Hole = i === 0 ? { u: side / 2, y: 0, w: 5.4, h: 7.5, gap: p.gap, door: true } : { u: side / 2, y: 6, w: 3.4, h: 6, gap: p.gap }; m.panel(side, 17, 1.4, [q], { inner: 0.4 }); p.trim(); p.frame(q, 0.5, 0.25); if (i) { const [X, W] = m.out(side / 2, 0.2); c.windows.push({ x: X, y: y + 12, z: W, r: a }); } })); const [X, W] = pol(30.6, a + TAU / 32); column(p, X, W - 104, 0.9, 14, 1, y + 1.5); }
      m.in(p.st.roof, KIND.metal); m.lathe(0, 20, 0, [[R + 1.2, 0], [R + 0.4, 5], [R * 0.9, 12], [R * 0.66, 20], [R * 0.34, 26], [2.6, 29], [2, 34], [0.1, 48]], 32, { solid: true, lobes: [16, 0.025] }); { const a = m.out(0, 0); m.S.lid({ x: a[0], z: a[1], r: 0, hx: 15, hz: 15, y: y + 26 }); } m.dim(0.35, () => { m.in(p.st.roof, KIND.metal); m.lathe(0, 20, 0, [[8, 21], [16, 15], [20.5, 7], [21.6, 0]], 24); });
    }); yield;
    // Six lamps to carry a flame to.
    for (const [i, [x, z]] of ([[-60, 150], [60, 110], [-118, 70], [118, 30], [-60, -10], [22, -62]] as const).entries()) { const X = x + 5.5; p.B.take(X, z + 5.5, 0, 2.6, 2.6); c.stations.push({ x: X, y: g(X, z + 5.5), z: z + 5.5, r: 0, n: 2, right: 1, start: 0, mark: i, base: 0 }); m.at(X, g(X, z + 5.5), z + 5.5, 0, () => { p.trim(); m.lathe(0, -0.5, 0, [[1.1, 0], [0.9, 0.9], [0.3, 1.2], [0.24, 2.2], [0.8, 2.6], [0.85, 2.9], [0.6, 2.9], [0, 2.6]], 12, { solid: true }); }); } m.at(8, g(8, 232), 232, 0, () => { p.trim(); m.lathe(0, -0.5, 0, [[1.6, 0], [1.4, 1], [1.7, 1.3], [1.3, 1.35], [0, 1.1]], 14, { solid: true }); }); c.runs = [[[8, 232]]]; p.B.take(8, 232, 0, 3, 3);
    for (let i = 0; i < 16; i++) for (const s of [-1, 1]) { const z = 244 - i * 18.5; if (Math.abs(z - 232) < 6 && s > 0) continue; obelisk(p, s * 9.6, z, rng.range(5, 8)); } p.stele(-13, 205, Math.PI / 2, 0); p.stele(13, 168, -Math.PI / 2, 1); p.stele(-44, -74, Math.PI * 0.75, 2); p.wordDoor(0, -62, 0, 9); for (const [x, z] of [[90, 90], [-90, 50], [88, -20]] as const) p.chest(p.tower(x, z, 0, 5.4, rng.range(30, 44)), true);
    yield* p.dressed([{ x: -32, z: 92, r: 0 }, { x: 34, z: 50, r: 0 }, { x: -90, z: 130, r: 0 }, { x: 140, z: -80, r: Math.PI / 2 }], 3); c.squat = { x: -140, y: 0, z: -60, r: 0 }; p.square(-140, -60, 15); yield;
    yield* p.rampart([[40, 262], [190, 212], [190, -212], [-190, -212], [-190, 212], [-40, 262]], 8, 3.2, [5]); yield;
    yield* p.line({ ruin: (x, z) => (Math.abs(x) < 112 && z > -60 ? (rng.chance(0.16) ? decay(p, x, z) : 0) : decay(p, x, z)), most: 240, build: (x, z, r, w, d) => { if (Math.abs(x) < 116 && z > -60) p.house(x, z, r, w, d, { ruin: rng.chance(0.16) ? decay(p, x, z) : 0 }); else p.house(x, z, r, Math.min(7, w), Math.min(6.5, d), { ruin: decay(p, x, z) + 0.12, storeys: 1, plain: true, st: { col: mix(p.gr.stone, [0.3, 0.24, 0.18], 0.5), kind: KIND.plain, H: 3, th: 0.35, dw: 1.9, dh: 2.4, win: null } }); } });
  },
  /** A hole that somebody built: rings going down inside a wall, all the doors looking at each other across the middle. */
  *hollin(p) {
    const { m, g, c, rng } = p; c.edge = 268; const N = 48, K = 6, R0 = 62, W = 23, base = g(0, 0); let hi = -1e9, lo = 1e9; for (let i = 0; i < 24; i++) for (const r of [60, 130, 200]) { const y = g(...pol(r, (i / 24) * TAU)); hi = Math.max(hi, y); lo = Math.min(lo, y); } const Y = (k: number) => hi + 0.6 + k * 6.4; void base;
    p.B.take(0, 0, 0, 400, 400); p.B.take(0, 0, 0, 1, 1); const ring6 = (i: number) => (i / N) * TAU, open = (i: number) => i === 0 || i === N - 1 || i === 1;
    for (let k = 0; k < K; k++) { const r0 = R0 + k * W, r1 = r0 + W, y = Y(k); for (let i = 0; i < N; i++) { if (open(i)) continue; const a = ring6(i), rm = (r0 + r1) / 2, w = 2 * Math.tan(Math.PI / N), [x, z] = pol(rm, a); m.at(x, 0, z, a + Math.PI, () => { p.base(0.86 + 0.05 * ((i + k) % 3)); const d = W / 2; const A = (r0 * w) / 2, B = (r1 * w) / 2, bot = lo - 2; const kk = { keep: true }; m.quad([-A, bot, d], [A, bot, d], [A, y, d], [-A, y, d]); m.in(mix(p.gr.stone, [0.36, 0.33, 0.3], 0.4), KIND.pave, 0, 0.8); m.quad([-A, y, d], [A, y, d], [B, y, -d], [-B, y, -d], kk); m.block(0, bot, 0, A + B + 0.1, y - bot, W + 0.1); p.trim(); m.box(0, y - 0.5, d + 0.1, A * 2 + 0.1, 0.5, 0.7); }); } yield; }
    { const r0 = R0 + K * W, top = Y(K) + 5; for (let i = 0; i < N; i++) { if (open(i)) continue; const a = ring6(i), [x, z] = pol(r0 + 3.5, a), w = 2 * (r0 + 7) * Math.tan(Math.PI / N); m.at(x, 0, z, a, () => { p.base(0.84 + 0.07 * (i % 2)); const h = top - (rng.chance(0.15) ? rng.range(2, 9) : 0); m.box(0, lo - 3, 0, w + 0.4, h - lo + 3, 7, { solid: true, d1: 5 }); if (i % 4 === 0) { p.base(0.95); m.box(0, lo - 3, 3, 7, h - lo + 9, 9, { solid: true, w1: 5, d1: 5 }); } else m.on('fine', () => { p.trim(); for (let q = 0; q < 3; q++) m.box(0, Y(1 + q * 2) - 2, 3.3 - q * 0.3, 2.2, 2.6, 0.5); }); }); } } yield;
    // The way in, between two cheeks of stone, and ways up from ring to ring.
    for (const s of [-1, 1]) { const a = s * ring6(1.5), L = K * W + 8; m.at(...((q: P2) => [q[0], 0, q[1]] as const)(pol(R0 + L / 2, a)), a, () => { p.base(0.95); m.box(-s * 1, lo - 3, 0, 3, Y(K) + 3 - lo, L, { solid: true }); }); } { const z = R0 + K * W + 5; p.gatehouse(0, z, 0, 15, 4); c.gate = { x: 0, y: g(0, z), z, r: 0 }; } p.road([[0, z1()], [0, 34]], 15, { bare: true }); function z1() { return R0 + K * W + 14; }
    for (let k = 0; k < K; k++) for (let j = 0; j < 4; j++) { const a = (j / 4) * TAU + 0.42 + k * 0.37, r = R0 + k * W, [x, z] = pol(r + 4.4, a), down = k ? 6.4 : Y(0) - g(...pol(r - 8, a)); if (!k) { const [X, Q] = pol(r, a); m.at(X, Y(0), Q, a + Math.PI, () => { p.base(1.1); m.steps(0, 0, 0, 4.4, down + 0.2, 9, { tread: 0.3 }); }); } else { const [X, Q] = pol(r, a); m.at(X, Y(k), Q, a + Math.PI, () => { p.base(1.1); m.steps(0, 0, 0, 4, down, 7.5, { tread: 0.3 }); }); } void x; void z; } yield;
    m.in(p.gr.stone, KIND.pave, 0, 0.8); m.on('flat', () => m.disc(0, 0, R0, 0.1, { r0: 15 })); const y = g(0, 0); c.works = { x: 0, y, z: 0, r: 0 }; c.heart = { x: 0, y: y + 0.2, z: 16.5, r: 0 }; m.at(0, y, 0, 0, () => { p.trim(); m.lathe(0, -1, 0, [[15, 0], [14.6, 1.5], [13.2, 1.5], [13, 0.9]], 24); m.in([0.02, 0.02, 0.022], KIND.plain); m.on('flat', () => m.lathe(0, 0.2, 0, [[13.2, 0], [0, 0.01]], 24)); });
    // Weights, hung on five ends of chain from the third ring.
    const val = [1, 2, 3, 5, 8]; c.order = [rng.pick([9, 10, 12, 14])]; for (let i = 0; i < 5; i++) { const a = [0.75, 1.9, 3.14, 4.38, 5.53][i]!, k = [0, 1, 2, 1, 0][i]!, [x, z] = pol(R0 + k * W + 3, a); c.stations.push({ x, y: Y(k), z, r: a + Math.PI, n: 2, right: 1, start: 0, mark: val[i]!, base: 0 }); m.at(x, Y(k), z, a + Math.PI, () => { m.in([0.16, 0.1, 0.06], KIND.wood); for (const s of [-1, 1]) m.box(s * 1.5, 0, 0.6, 0.5, 6, 0.5, { solid: 'wall' }); m.box(0, 5.8, 2.2, 4, 0.5, 5, { under: true }); p.base(); m.box(-3, 0, 1, 1.3, 2.2, 0.5, { solid: 'wall' }); m.in([0.85, 0.8, 0.7], KIND.glow, 0); for (let q = 0; q < val[i]!; q++) m.box(-3 + ((q % 3) - 1) * 0.34, 0.7 + Math.floor(q / 3) * 0.42, 1.27, 0.2, 0.2, 0.03); }); }
    p.wordDoor(0, 27, 0, 7.5); p.stele(-10, 130, Math.PI / 2, 0); p.stele(40, 34, Math.PI + 0.85, 1); p.stele(-42, -30, 0.95, 2); yield;
    const at = (k: number, a: number, mural?: number, home = false) => { const r = R0 + k * W + W - 4.6, [x, z] = pol(r, a); p.house(x, z, a + Math.PI, 9, 8, { level: Y(k), mural, storeys: 1, home }); }; at(2, 2.5, 3); at(4, 4, 4); at(3, 5.6, 5); at(5, 3.3, undefined, true); const used: [number, number][] = [[2, 2.5], [4, 4], [3, 5.6], [5, 3.3]];
    { const [x, z] = pol(R0 + 4 * W + 13, 1.35); c.squat = { x, y: Y(4), z, r: 1.35 }; } for (const [k, a] of [[5, 2.1], [5, 4.9], [3, 0.95]] as const) { const r = R0 + k * W + W - 5, [x, z] = pol(r, a); m.at(x, Y(k), z, a + Math.PI, () => { p.base(); m.box(0, 0, 0, 6.5, 15, 6.5, { solid: true, w1: 5, d1: 5 }); p.trim(); m.box(0, 15, 0, 6, 0.5, 6, { solid: true, under: true }); }); c.chests.push({ x, y: Y(k) + 15.5, z, r: 0, high: true }); used.push([k, a]); }
    for (let k = 0; k < K; k++) { const r = R0 + k * W + W - 4.6; let a = 0.26 + rng.range(0, 0.05); while (a < TAU - 0.28) { const w = rng.range(7, 10), da = (w + rng.range(0.3, 2)) / r, mid = a + da / 2; a += da; if (used.some(([j, b]) => j === k && Math.abs(b - mid) * r < 10) || Math.hypot(...((q: P2) => [q[0] - c.squat.x, q[1] - c.squat.z] as const)(pol(r, mid))) < 17 || [0, 1, 2, 3].some((j) => k + 1 < K && Math.abs((((j / 4) * TAU + 0.42 + (k + 1) * 0.37) % TAU) - mid) * r < 7)) continue; const [x, z] = pol(r, mid); if (rng.chance(0.9)) { p.house(x, z, mid + Math.PI, w, 7.4, { level: Y(k), ruin: decay(p, x, z), storeys: k > 3 ? rng.int(1, 2) : 1 }); yield; } } c.beats.push(Array.from({ length: 21 }, (_, i) => pol(R0 + k * W + 5, 0.35 + (i / 20) * (TAU - 0.7)))); }
  },
};
/** Ruin comes in patches: some streets nearly whole, others to the knee. */
function decay(p: Planner, x: number, z: number) { const s = p.rng, n = Math.sin(x * 0.021 + p.c.camp.r) + Math.sin(z * 0.026 + 1.7) + Math.sin((x + z) * 0.013); return n > 0.55 ? s.range(0.35, 0.85) : n > -0.3 ? (s.chance(0.35) ? s.range(0.2, 0.6) : 0) : s.chance(0.1) ? 0.3 : 0; }
function ring(p: Planner, x: number, z: number, R: number) { p.trim(); p.m.at(x, p.g(x, z), z, 0, () => { p.m.lathe(0, -0.6, 0, [[R + 0.5, 0], [R + 0.4, 1.1], [R - 0.3, 1.1], [R - 0.3, 0.8]], 20); }); }
function trough(p: Planner, line: P2[], half: number) { for (let i = 0; i + 1 < line.length; i++) { const [a, b] = [line[i]!, line[i + 1]!], L = Math.hypot(b[0] - a[0], b[1] - a[1]) - 4, r = look(a[0], a[1], b[0], b[1]), n = Math.ceil(L / 7); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = lerp(a[0], b[0], 0.5) + Math.sin(r) * (t - 0.5) * L, z = lerp(a[1], b[1], 0.5) + Math.cos(r) * (t - 0.5) * L, [lo, hi] = p.lie(x, z, r, half, L / n / 2); for (const s of [-1, 1]) p.m.at(x, lo, z, r, () => { p.base(1.05); p.m.box(s * (half + 0.15), -0.6, 0, 0.55, hi - lo + 1.05, L / n - 0.05, { solid: true }); }); } } }
function column(p: Planner, x: number, z: number, R: number, h: number, left: number, y = p.g(x, z)) {
  const m = p.m, H = h * left; p.B.take(x, z, 0, R + 1, R + 1); const f = m.f; m.f = { x: 0, y: 0, z: 0, r: 0, c: 1, s: 0, lx: 0, lz: 0 }; m.at(x, y, z, 0, () => { p.base(); m.box(0, -1, 0, R * 2.8, 1.6, R * 2.8, { solid: true }); m.lathe(0, 0.6, 0, [[R * 1.1, 0], [R, 0.4], [R * 0.86, H - 1]], 14, { solid: true, lobes: [14, 0.03] }); if (left === 1) { p.trim(); m.box(0, H - 0.6, 0, R * 2, 1, R * 2, { w1: R * 2.7, d1: R * 2.7, solid: true, under: true }); } else { p.base(0.8); m.at(R * 3, 0.5, 2, p.rng.range(0, 6), () => m.box(0, -0.6, 0, R * 1.7, R * 1.6, h * 0.3, { solid: true })); } }); m.f = f;
}
function obelisk(p: Planner, x: number, z: number, h: number) { const m = p.m; m.at(x, p.g(x, z), z, 0, () => { p.trim(); m.box(0, -0.6, 0, 1.6, 1.1, 1.6, { solid: true }); p.base(0.9); m.box(0, 0.5, 0, 1, h, 1, { solid: 'wall', w1: 0.66, d1: 0.66 }); p.trim(); m.box(0, h + 0.5, 0, 0.66, 0.7, 0.66, { w1: 0.02, d1: 0.02 }); }); }
/** One of the seated tall: everything but the head, which turns. */
function sitter(p: Planner, x: number, z: number) { const m = p.m; p.B.take(x, z, 0, 5, 5); m.at(x, p.g(x, z), z, 0, () => { p.base(0.8); m.box(0, -1, 0, 6, 2.2, 7, { solid: true }); m.box(0, 1.2, -1, 4, 3.4, 4, { solid: true }); p.base(); m.box(0, 4.6, -1.2, 3.4, 4.4, 2.2, { solid: true, w1: 4.2, d1: 1.9 }); for (const s of [-1, 1]) { m.box(s * 1, 1.2, 1.6, 1.3, 3.6, 1.4, { solid: true }); m.box(s * 1, 4.2, 0.6, 1.4, 1.3, 3.2, { solid: true }); m.box(s * 2.3, 5.2, -0.9, 0.9, 3.4, 1.2, { solid: 'wall' }); m.box(s * 2.1, 5, 0.6, 0.8, 0.8, 2.6, { solid: true }); } p.trim(); m.box(0, 9, -1.2, 1.4, 0.7, 1.4); }); }

/** All of it. `ground` is asked many thousands of times, so have it remembered. Yields every few houses. */
export function* planCity(folk: Folk, seed: number, type: PlanetType, ground: (x: number, z: number) => number, bend: number): Generator<void, City> {
  const m = new Mason(ground, bend), p = new Planner(folk, hash32(seed, 0xc17), type, ground, m), c = p.c; (c.camp as { r: number }).r = (seed % 628) / 100; yield* LAY[folk.id](p); yield;
  // Trees where there are squares, somebody's nest on a tower, a beat for whoever still walks one, and the camp outside the gate.
  const rng = p.rng; if (p.gr.green) for (const s of c.squares) for (let i = 0; i < (s.r > 12 ? 3 : 0); i++) { const [x, z] = pol(s.r * rng.range(0.75, 0.95), rng.range(0, TAU)), X = s.x + x, Z = s.z + z; if (!m.S.shove(X, ground(X, Z) + 0.3, Z, 1.6)) p.tree(X, Z, rng.range(8, 14)); } yield;
  if (folk.id !== 'hollin') { c.squat = { ...c.squat, y: ground(c.squat.x, c.squat.z) }; for (const s of p.streets) if (s.line.length > 1 && Math.hypot(...s.line[0]!) < 250) c.beats.push(s.line); } c.nest = c.chests.find((q) => q.high) ?? c.chests[0]!;
  const gt = c.gate, out = 34; c.camp = { x: gt.x + Math.sin(gt.r) * out + Math.cos(gt.r) * 13, y: 0, z: gt.z + Math.cos(gt.r) * out - Math.sin(gt.r) * 13, r: gt.r + Math.PI }; (c.camp as { y: number }).y = ground(c.camp.x, c.camp.z);
  // A few more boxes nobody has opened, in rooms and at the ends of streets.
  for (let i = 0, k = 0; i < 400 && k < 4; i++) { const w = c.windows[rng.int(0, Math.max(0, c.windows.length - 1))]; if (!w) break; const x = w.x - Math.sin(w.r) * 3.4, z = w.z - Math.cos(w.r) * 3.4, y = m.S.floor(x, w.y - 0.4, z); if (y === -Infinity || y < w.y - 6 || m.S.shove(x, y + 0.05, z, 0.5) || c.chests.some((q) => Math.hypot(q.x - x, q.z - z) < 40)) continue; k++; c.chests.push({ x, y, z, r: w.r, high: false }); } yield;
  // Somebody’s light, in most of the windows, for when there is somebody again.
  for (const w of c.windows) { if (!rng.chance(0.72)) continue; m.at(w.x, w.y, w.z, w.r, () => { m.in([1, 0.66, 0.32], KIND.glow, 1, 0); const s = folk.id === 'orrin' ? 1.9 : folk.id === 'vesper' ? 1.15 : 1; m.quad([-0.42 * s, -0.5 * s, -0.25], [0.42 * s, -0.5 * s, -0.25], [0.42 * s, 0.5 * s, -0.25], [-0.42 * s, 0.5 * s, -0.25]); }); } yield;
  yield* p.litter(); return c;
}
export const markOf = (f: FolkId, i: number) => strokes(f, i);
