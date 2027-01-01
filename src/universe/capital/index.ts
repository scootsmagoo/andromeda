import type { Vec3 } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { purposeOf } from '../character';
import { AVENUE, DISTRICT, cellHash, type CityLayout } from '../citylayout';
import type { CityLook } from '../citylook';
import type { PeopleId } from '../peoples';
import { WARD_GRID, WARD_IDS, type PlotDef, type WardDef, type WardId } from './kit';
import { WARDS } from './wards';

export * from './kit';
export { WARDS };

/**
 * Venar Prime: the Dominion's own world, one city from pole to pole, and the only one that was planned. One district of it, six
 * kilometres a side, is the Metropole: sixteen wards, each with a port, a look and things in it found nowhere else. Where that district lies
 * comes out of the grid (the one with the tallest middle near the centre of a face), so the ground, which is painted by a shader that
 * knows nothing of this, is right without being told. Everything here is pure, and nothing here happens on any other world.
 */
export interface PlotAt { def: PlotDef; ward: WardId; cx: number; cy: number }
export interface Metropole { face: number; /** First block of it. */ x0: number; y0: number; /** Which way round the map lies on the ground. */ fx: boolean; fy: boolean; plots: readonly PlotAt[] }

const kept = new WeakMap<CityLayout, Metropole | null>();
export const isPrime = (L: CityLayout) => !!L.terrain?.def.prime && L.world;
/** Where the Metropole is, or null anywhere but on Venar Prime. */
export function metropole(L: CityLayout): Metropole | null {
  const had = kept.get(L); if (had !== undefined) return had; if (!isPrime(L)) { kept.set(L, null); return null; }
  // On this face the block's own axes and a Seat's are the same way round.
  const face = 4, mid = L.N / DISTRICT >> 1; let best = { s: -1, X: mid, Y: mid, h: 0 };
  for (let X = mid - 6; X < mid + 6; X++) for (let Y = mid - 6; Y < mid + 6; Y++) { const h = cellHash(face + 8, X, Y, L.N), s = L.metro(L.spot(face, X * DISTRICT + 8 + (h & 15), Y * DISTRICT + 8 + ((h >>> 4) & 15))) * 0.7 + (((h >>> 12) & 255) / 255) * 0.42; if (s > best.s) best = { s, X, Y, h }; }
  // The great tower is in one of the middle four: that one is the palace, and the rest of the map is turned to suit.
  const M: Metropole = { face, x0: best.X * DISTRICT, y0: best.Y * DISTRICT, fx: (best.h & 15) >= 8, fy: ((best.h >>> 4) & 15) >= 8, plots: [] }; kept.set(L, M);
  const plots: PlotAt[] = [], used = new Set<number>(), mark: [number, number] = [M.x0 + 8 + (best.h & 15), M.y0 + 8 + ((best.h >>> 4) & 15)];
  for (const w of WARD_IDS) { const [bx, by] = corner(M, w); for (const def of WARDS[w].plots) {
    if (def.at === 'mark') { plots.push({ def, ward: w, cx: mark[0], cy: mark[1] }); continue; }
    const own: [number, number] = [bx + def.at[0], by + def.at[1]]; if (def.force && !used.has(own[0] * 8192 + own[1]) && ['built', 'mega', 'plaza', 'park'].includes(L.plain(face, ...own) ?? '')) { used.add(own[0] * 8192 + own[1]); plots.push({ def, ward: w, cx: own[0], cy: own[1] }); continue; }
    let got: [number, number] | null = null, near = 1e9; for (let i = 0; i < AVENUE; i++) for (let j = 0; j < AVENUE; j++) { const cx = bx + i, cy = by + j, d = Math.hypot(i - def.at[0], j - def.at[1]) + ((i * 7 + j * 3) % 8) * 0.01; if (d >= near || used.has(cx * 8192 + cy) || L.plain(face, cx, cy) !== 'built') continue; near = d; got = [cx, cy]; }
    if (got) { used.add(got[0] * 8192 + got[1]); plots.push({ def, ward: w, cx: got[0], cy: got[1] }); }
  } }
  return Object.assign(M, { plots });
}
/** First block of a ward. */
export function corner(M: Metropole, w: WardId): [number, number] { const y = WARD_GRID.findIndex((r) => (r as readonly WardId[]).includes(w)), x = (WARD_GRID[y] as readonly WardId[]).indexOf(w); return [M.x0 + (M.fx ? 3 - x : x) * AVENUE, M.y0 + (M.fy ? 3 - y : y) * AVENUE]; }
/** The ward a block is in, or null outside the Metropole. */
export function wardAt(L: CityLayout, face: number, cx: number, cy: number): WardId | null {
  const M = metropole(L); if (!M || face !== M.face) return null; const x = (cx - M.x0) >> 3, y = (cy - M.y0) >> 3; if (x < 0 || y < 0 || x > 3 || y > 3) return null; return WARD_GRID[M.fy ? 3 - y : y]![M.fx ? 3 - x : x]!;
}
export const wardOf = (L: CityLayout, d: { x: number; y: number; z: number }): WardId | null => { if (!metropole(L)) return null; const l = Math.hypot(d.x, d.y, d.z) || 1, c = L.toCell(d.x / l, d.y / l, d.z / l); return wardAt(L, c.face, c.cx, c.cy); };
export const plotOn = (L: CityLayout, face: number, cx: number, cy: number): PlotAt | null => { const M = metropole(L); return M && face === M.face ? M.plots.find((p) => p.cx === cx && p.cy === cy) ?? null : null; };
/** How high giants may go at an address. */
export const lidOn = (L: CityLayout, face: number, cx: number, cy: number): number => { const w = wardAt(L, face, cx, cy); return (w && WARDS[w].look.lid) ?? Infinity; };
/** The peoples' quarters of the Metropole, by block. */
export function folkPlaces(L: CityLayout): { people: PeopleId; name: string; cx: number; cy: number }[] { const M = metropole(L); if (!M) return []; return WARD_IDS.flatMap((w) => { const [x, y] = corner(M, w); return (WARDS[w].folk ?? []).map((f) => ({ people: f.people, name: f.name, cx: x + f.at[0], cy: y + f.at[1] })); }); }

const looks = new Map<string, CityLook>();
/** What a ward makes of the look of its district. */
export function wardLook(base: CityLook, w: WardId): CityLook {
  const k = `${base.seed}${w}`, had = looks.get(k); if (had) return had; const q = WARDS[w].look, temper = q.temper ?? base.temper;
  let seed = hash32(base.seed, WARD_IDS.indexOf(w), 0xca91); if (q.purpose) for (let i = 1; i < 60 && purposeOf(temper, seed) !== q.purpose; i++) seed = hash32(seed, i);
  const l: CityLook = { ...base, temper, walls: q.walls ?? base.walls, cloth: q.cloth ?? base.cloth, neon: q.neon ?? base.neon, green: q.green ?? base.green, lively: q.lively ?? base.lively, seed }; looks.set(k, l); return l;
}
/** The rest of the planet is not the same all over either: what an ordinary district of it is mostly given to, by its address. */
export const FLAVOURS = ['homes', 'finance', 'lights', 'market', 'works', 'folk', 'grand', 'green'] as const;
export type Flavour = (typeof FLAVOURS)[number];
export const flavourOf = (L: CityLayout, face: number, cx: number, cy: number): Flavour | null => (!isPrime(L) || wardAt(L, face, cx, cy) ? null : new Rng(cellHash(face + 140, cx >> 5, cy >> 5, L.N)).weighted([['homes', 4], ['finance', 1.5], ['lights', 1.5], ['market', 2], ['works', 2], ['folk', 1.5], ['grand', 1.5], ['green', 1]] as const));
export type { Vec3, WardDef };
