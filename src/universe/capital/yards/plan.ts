import { Rng } from '../../../core/rng';
import type { Vol } from '../../cityvol';
import type { Box, Slab } from '../../solids';
import { YARDS, type RoomKind } from './sets';
import type { WardId } from '../kit';

/**
 * What to do with the ground round the buildings of a plot of the Metropole, which would otherwise be a hundred metres of paving: where the
 * lanes are, and what stands in the spaces between them. Worked out from what is already there, so that no door, path, seat or stall of the
 * plot's own is ever built over. Pure, in patch metres: +z is the front.
 */
/** One laid-out space: middle, half sizes along its own axes, which way it faces (its own +z), and what it is. */
export interface Room { x: number; z: number; hx: number; hz: number; a: number; kind: RoomKind; seed: number; /** Nothing taller than a person, or nearly: it is in front of what people come to see. */ low: boolean; /** Mirror image of another. */ flip?: boolean }
export interface Keep { x: number; z: number; r: number }
/** What a plot may say about its yard. */
export interface YardWish { /** It sees to its own ground. */ off?: boolean; /** Kept clear: circles, in patch metres, for what moves, or for a spot somebody has to stand in. */ keep?: readonly Keep[]; /** And straight lanes from one point to another, so wide each side. */ lanes?: readonly (readonly [x0: number, z0: number, x1: number, z1: number, half: number])[]; /** Nobody in it, and nothing for sale. */ quiet?: boolean; /** Another ward's manner. */ as?: WardId; /** At most so many spaces. */ most?: number; /** How much room in front stays low, as a slope: 0 none. */ view?: number }

export const N = 192, HALF = N / 2;
const cell = (v: number) => Math.floor(v + HALF);
/** A square metre each: 0 is free. */
export class Field {
  readonly g = new Uint8Array(N * N);
  constructor(readonly lot: readonly [number, number, number, number]) { const [x0, x1, z0, z1] = lot; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i - HALF + 0.5, z = j - HALF + 0.5; if (x < x0 || x > x1 || z < z0 || z > z1) this.g[j * N + i] = 1; } }
  box(x: number, z: number, hx: number, hz: number, r = 0, pad = 0) {
    const c = Math.cos(r), s = Math.sin(r), ex = Math.abs(c) * (hx + pad) + Math.abs(s) * (hz + pad), ez = Math.abs(s) * (hx + pad) + Math.abs(c) * (hz + pad);
    for (let j = Math.max(0, cell(z - ez)); j <= Math.min(N - 1, cell(z + ez)); j++) for (let i = Math.max(0, cell(x - ex)); i <= Math.min(N - 1, cell(x + ex)); i++) { const dx = i - HALF + 0.5 - x, dz = j - HALF + 0.5 - z, u = c * dx - s * dz, v = s * dx + c * dz; if (Math.abs(u) <= hx + pad + 0.5 && Math.abs(v) <= hz + pad + 0.5) this.g[j * N + i] = 1; }
  }
  round(x: number, z: number, r: number) { for (let j = Math.max(0, cell(z - r)); j <= Math.min(N - 1, cell(z + r)); j++) for (let i = Math.max(0, cell(x - r)); i <= Math.min(N - 1, cell(x + r)); i++) if (Math.hypot(i - HALF + 0.5 - x, j - HALF + 0.5 - z) <= r + 0.5) this.g[j * N + i] = 1; }
  lane(x0: number, z0: number, x1: number, z1: number, half: number) { const l = Math.hypot(x1 - x0, z1 - z0); this.box((x0 + x1) / 2, (z0 + z1) / 2, half, l / 2, Math.atan2(x1 - x0, z1 - z0)); }
  /** Anything of the block's own that a walker would meet. */
  vols(vs: readonly Vol[], pad: number) { for (const v of vs) if (v.b < 3.4 && v.t > 0.25) this.box(v.x, -v.z, v.hx, v.hz, 0, pad); }
  solids(boxes: readonly Box[], slabs: readonly Slab[], ground: (x: number, z: number) => number, pad: number) {
    for (const b of boxes) { const g = ground(b.x, b.z); if (b.y0 < g + 2.6 && b.y1 > g + 0.1) this.box(b.x, b.z, b.hx, b.hz, b.r, pad); }
    for (const s of slabs) { const g = ground(s.x, s.z); if (s.y > g - 1.5 && s.y < g + 4.5) this.box(s.x, s.z, s.hx, s.hz, s.r, pad * 0.7); }
  }
  /** Both halves alike, as far as what is free goes. */
  mirror() { for (let j = 0; j < N; j++) for (let i = 0; i < HALF; i++) { const a = j * N + i, b = j * N + N - 1 - i; this.g[a] = this.g[b] = this.g[a]! | this.g[b]!; } }
  free(x: number, z: number) { const i = cell(x), j = cell(z); return i >= 0 && j >= 0 && i < N && j < N && !this.g[j * N + i]; }
  /** The biggest empty rectangle, with a liking for the front, from column `i0` on: first column and row, and how many of each. */
  biggest(i0 = 0): { i: number; j: number; w: number; d: number } | null {
    const h = new Int16Array(N + 1), st: number[] = []; let best = 0, out: { i: number; j: number; w: number; d: number } | null = null;
    for (let j = 0; j < N; j++) {
      for (let i = i0; i < N; i++) h[i] = this.g[j * N + i] ? 0 : h[i]! + 1; h[N] = 0; st.length = 0;
      for (let i = i0; i <= N; i++) { while (st.length && h[st[st.length - 1]!]! >= h[i]!) { const t = h[st.pop()!]!, l = st.length ? st[st.length - 1]! + 1 : i0, w = i - l, q = Math.min(w, t) < 7 ? 0 : w * t * (1 + 2.4 * Math.max(-0.3, (j - t / 2 - HALF) / 80)); if (q > best) { best = q; out = { i: l, j: j - t + 1, w, d: t }; } } st.push(i); }
    }
    return out;
  }
}

/** How far apart the spaces are kept: what one walks along. */
const LANE = 3.6;
/** Lays out what is free. `most` is how many spaces there may be. A generator, so that whoever asks can stop for breath. */
export function* layout(f: Field, ward: WardId, seed: number, most: number, wish: YardWish = {}): Generator<void, Room[]> {
  const Y = YARDS[wish.as ?? ward], r = new Rng(seed), out: Room[] = [], view = wish.view ?? 0.34, formal = !!Y.formal; if (formal) f.mirror();
  yield; let centre = false, left = Math.min(most, wish.most ?? most); const used = new Map<RoomKind, number>();
  const pick = (w: number, d: number, low: boolean): RoomKind => {
    const a = Math.min(w, d), b = Math.max(w, d); if (a < 9) return 'row';
    if (!centre && a >= 11 && b < 34) { centre = true; return 'centre'; }
    const from = Y.rooms.filter(([k]) => (!low || !TALL.has(k)) && (used.get(k) ?? 0) < (MOST[k] ?? 9) && a >= (LEAST[k] ?? 9) && b >= (LONG[k] ?? 0)); if (!from.length) return 'row';
    const k = r.weighted(from.map(([q, n]) => [q, n / (1 + 2.4 * (used.get(q) ?? 0))] as const)); used.set(k, (used.get(k) ?? 0) + 1); return k;
  };
  for (let turn = 0; turn < 24 && left > 0; turn++) {
    const q = f.biggest(formal ? HALF : 0); if (!q || Math.min(q.w, q.d) < 7 || q.w * q.d < 84) break;
    // Cut into spaces somebody could cross a hall of, all alike, with lanes between them.
    const SPAN = (Y.span ?? 21) * 0.76, nx = Math.max(1, Math.round((q.w + LANE) / (SPAN + LANE))), nz = Math.max(1, Math.round((q.d + LANE) / (SPAN + LANE))), w = (q.w - (nx - 1) * LANE) / nx, d = (q.d - (nz - 1) * LANE) / nz;
    const all = Array.from({ length: nx * nz }, (_, i) => i), mid = (i: number) => Math.hypot((i % nx) - (nx - 1) / 2, Math.floor(i / nx) - (nz - 1) / 2); all.sort((a, b) => mid(a) - mid(b)); const kinds = new Map<string, [RoomKind, number]>();
    for (const i of all) {
      if (left <= 0) break; const a = i % nx, b = Math.floor(i / nx), x = q.i - HALF + a * (w + LANE) + w / 2, z = q.j - HALF + b * (d + LANE) + d / 2, low = z > 0 && Math.abs(x) - w / 2 < view * z + 9 && view > 0;
      // In a formal place the two ends of a row match, whatever they are.
      const k = formal || Y.pairs ? `${Math.abs(a - (nx - 1) / 2)},${b},${low}` : `${i}`, was = kinds.get(k), had = was?.[0] === 'centre' ? undefined : was, kind = had?.[0] ?? pick(w, d, low), s = had?.[1] ?? r.seed(); kinds.set(k, [kind, s]);
      // It faces the nearest street, or the way in.
      const [x0, x1, z0, z1] = f.lot, e: [number, number][] = [[z1 - z - 12, 0], [x1 - x, Math.PI / 2], [z - z0, Math.PI], [x - x0, -Math.PI / 2]], face = e.reduce((p, c) => (c[0] < p[0] ? c : p))[1], turned = Math.abs(Math.sin(face)) > 0.5, room: Room = { x, z, hx: (turned ? d : w) / 2, hz: (turned ? w : d) / 2, a: face, kind, seed: s, low };
      out.push(room); left--; if (formal && left > 0) { out.push({ ...room, x: -x, a: -face, flip: true }); left--; }
    }
    f.box(q.i - HALF + q.w / 2, q.j - HALF + q.d / 2, q.w / 2, q.d / 2, 0, LANE - 0.6); if (formal) f.box(-(q.i - HALF + q.w / 2), q.j - HALF + q.d / 2, q.w / 2, q.d / 2, 0, LANE - 0.6); yield;
  }
  return out;
}
/** And how many of a kind one yard is given, pairs counting once: vehicles are the dear part of it. */
const MOST: Partial<Record<RoomKind, number>> = { parked: 2, racks: 2, fire: 2, booth: 3, stores: 3, queue: 3, cafe: 5 };
/** What would hide a front. */
const TALL = new Set<RoomKind>(['grove', 'market', 'play', 'wash']);
const LEAST: Partial<Record<RoomKind, number>> = { parked: 10, market: 11, basin: 10, play: 11, steps: 10 }, LONG: Partial<Record<RoomKind, number>> = { parked: 13, queue: 12 };
