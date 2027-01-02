import type { Vec3 } from '../../core/math';
import { hash32 } from '../../core/rng';
import { purposeOf } from '../character';
import { AVENUE, DISTRICT, cellHash, type CityLayout } from '../citylayout';
import { TEMPERS, type CityLook } from '../citylook';
import type { PeopleId } from '../peoples';
import { WARD_GRID, WARD_IDS, type Deed, type PlotDef, type WardDef, type WardId } from './kit';
import { MOON_DEEDS } from './moons/plan';
import { FLAVOUR_SHAPE, WARD_SHAPE, flavourAt, type Flavour, type Shape } from './skyline/shape';
import { WARDS } from './wards';

export * from './kit';
export { WARDS };
/** Everything there is to do for or against him, the three moons included, and the ward it is in (none for a moon). */
export const DEEDS: readonly (Deed & { ward: WardId | null })[] = [...WARD_IDS.flatMap((w) => (WARDS[w].deeds ?? []).map((d) => ({ ...d, ward: w }))), ...MOON_DEEDS.map((d) => ({ ...d, ward: null }))];

/**
 * Venar Prime: the Dominion's own world, one city from pole to pole, and the only one that was planned. One district of it, six
 * kilometres a side, is the Metropole: sixteen wards, each with a port, a look and things in it found nowhere else. Where that district lies
 * comes out of the grid (the one with the tallest middle near the centre of a face), so the ground, which is painted by a shader that
 * knows nothing of this, is right without being told. Everything here is pure, and nothing here happens on any other world.
 */
export interface PlotAt { def: PlotDef; ward: WardId; cx: number; cy: number }
export interface Metropole { face: number; /** First block of it. */ x0: number; y0: number; /** Which way round the map lies on the ground. */ fx: boolean; fy: boolean; plots: readonly PlotAt[] }

const kept = new WeakMap<CityLayout, Metropole | null>();
/** The district with the tallest middle near the centre of the fourth face, on any city world. */
function seat(L: CityLayout) {
  const face = 4, mid = L.N / DISTRICT >> 1; let best = { s: -1, X: mid, Y: mid, h: 0 };
  for (let X = mid - 6; X < mid + 6; X++) for (let Y = mid - 6; Y < mid + 6; Y++) { const h = cellHash(face + 8, X, Y, L.N), s = L.metro(L.spot(face, X * DISTRICT + 8 + (h & 15), Y * DISTRICT + 8 + ((h >>> 4) & 15))) * 0.7 + (((h >>> 12) & 255) / 255) * 0.42; if (s > best.s) best = { s, X, Y, h }; }
  return best;
}
/** The block the tallest towers of a city world stand round: of Venar Prime, the palace. */
export function knotOf(L: CityLayout): { face: number; cx: number; cy: number; dir: Vec3 } { const b = seat(L), cx = b.X * DISTRICT + 8 + (b.h & 15), cy = b.Y * DISTRICT + 8 + ((b.h >>> 4) & 15); return { face: 4, cx, cy, dir: L.spot(4, cx, cy) }; }
export const isPrime = (L: CityLayout) => !!L.terrain?.def.prime && L.world;
/** Where the Metropole is, or null anywhere but on Venar Prime. */
export function metropole(L: CityLayout): Metropole | null {
  const had = kept.get(L); if (had !== undefined) return had; if (!isPrime(L)) { kept.set(L, null); return null; }
  const face = 4, best = seat(L);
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
export function folkPlaces(L: CityLayout): { people: PeopleId; name: string; cx: number; cy: number; r: number }[] { const M = metropole(L); if (!M) return []; return WARD_IDS.flatMap((w) => { const [x, y] = corner(M, w); return (WARDS[w].folk ?? []).map((f) => ({ people: f.people, name: f.name, cx: x + f.at[0], cy: y + f.at[1], r: f.r ?? 1 })); }); }

const looks = new Map<string, CityLook>();
/** What grows in the yards of a ward, if it has a mind of its own about it. */
export const greenOf = (w: WardId): number | undefined => WARDS[w].look.green ?? (WARD_SHAPE[w].green < 0 ? undefined : WARD_SHAPE[w].green);
/** What a ward makes of the look of its district. */
export function wardLook(base: CityLook, w: WardId): CityLook {
  const k = `${base.seed}${w}`, had = looks.get(k); if (had) return had; const q = WARDS[w].look, temper = q.temper ?? base.temper;
  let seed = hash32(base.seed, WARD_IDS.indexOf(w), 0xca91); if (q.purpose) for (let i = 1; i < 60 && purposeOf(temper, seed) !== q.purpose; i++) seed = hash32(seed, i);
  const l: CityLook = { ...base, temper, walls: q.walls ?? [...WARD_SHAPE[w].walls], cloth: q.cloth ?? base.cloth, neon: q.neon ?? base.neon, green: greenOf(w) ?? base.green, lively: q.lively ?? base.lively, ...(q.adults ? { adults: true } : {}), ...(q.hands ? { hands: q.hands } : {}), ...(q.lift ? { lift: q.lift } : {}), seed }; looks.set(k, l); return l;
}
/** The rest of the planet is not the same all over either: what an ordinary district of it is mostly given to, by its address. How each is built and lit: skyline/shape.ts. */
export { FLAVOURS, type Flavour } from './skyline/shape';
export const flavourOf = (L: CityLayout, face: number, cx: number, cy: number): Flavour | null => (!isPrime(L) || wardAt(L, face, cx, cy) ? null : flavourAt(face, cx, cy, L.N));
/** How a block of Venar Prime differs from the plan that every city world has, or null on any other. */
export const shapeAt = (L: CityLayout, face: number, cx: number, cy: number): Shape | null => { if (!isPrime(L)) return null; const w = wardAt(L, face, cx, cy); return w ? WARD_SHAPE[w] : FLAVOUR_SHAPE[flavourAt(face, cx, cy, L.N)]; };
/** Ward or flavour, whichever it has; null off Venar Prime. */
export const partOf = (L: CityLayout, face: number, cx: number, cy: number): WardId | Flavour | null => wardAt(L, face, cx, cy) ?? flavourOf(L, face, cx, cy);
/** What a district makes of the look it would have had. */
export function flavourLook(base: CityLook, f: Flavour): CityLook {
  const q = FLAVOUR_SHAPE[f], t = TEMPERS[q.temper]; let seed = base.seed; const want = f === 'lights' ? 'pleasure' : f === 'works' ? 'forge' : f === 'market' ? 'bazaar' : f === 'finance' ? 'court' : null;
  if (want) for (let i = 1; i < 60 && purposeOf(q.temper, seed) !== want; i++) seed = hash32(seed, i);
  // His red is everywhere, but not everybody's only colour.
  return { ...base, temper: q.temper, walls: [...q.walls], cloth: f === 'grand' || f === 'finance' ? base.cloth : [...t.cloth, base.cloth[0]!], neon: f === 'works' || f === 'grand' ? [...t.neon, base.neon[0]!] : [...t.neon], green: q.green < 0 ? base.green : q.green, lively: q.lively, seed };
}
export type { Vec3, WardDef };
