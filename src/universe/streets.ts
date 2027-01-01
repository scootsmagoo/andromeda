import { Rng, hash32 } from '../core/rng';
import type { Vol } from './cityvol';
import type { Block } from './cityvol';
import type { Culture, Feast } from './culture';
import { properName } from './names';
import { inClear } from './transit';
import type { PlanetDef } from './types';

/**
 * What goes on out of doors in the streets of a town: which quarter a block is, who keeps a pitch on it and when, whose statue that is,
 * what the cats are called and when the feast falls. Pure and seeded: the same corner has the same cook every morning.
 */
export type Quarter = 'old' | 'market' | 'docks' | 'hill' | 'works' | 'students' | 'kin' | 'middle';
export const HOOD = 3;
/** Streets that know each other: three blocks by three, by where they lie on the grid. */
export const hoodKey = (o: Pick<Block, 'face' | 'cx' | 'cy'>) => `${o.face}-${Math.floor(o.cx / HOOD)}-${Math.floor(o.cy / HOOD)}`;
const hoodSeed = (o: Pick<Block, 'face' | 'cx' | 'cy'>, seed: number) => hash32(seed, o.face, Math.floor(o.cx / HOOD), Math.floor(o.cy / HOOD));

export function quarterOf(o: Pick<Block, 'ward' | 'zone' | 'host' | 'face' | 'cx' | 'cy' | 'scheme'>, seed: number): Quarter {
  if (o.zone?.enclave || o.host) return 'kin';
  const n = hoodSeed(o, seed) % 100, p = o.scheme?.purpose;
  if (o.ward === 'old') return 'old';
  if (o.ward === 'market') return 'market';
  if (o.ward === 'works') return p === 'harbour' || n < 45 ? 'docks' : 'works';
  if (o.ward === 'garden' || o.ward === 'suburb') return n < 70 ? 'hill' : 'old';
  if (p === 'university' && n < 50) return 'students';
  return n < 22 ? 'students' : n < 38 ? 'hill' : n < 55 ? 'old' : n < 68 ? 'market' : n < 86 ? 'works' : 'middle';
}
const PLACE: Record<Quarter, readonly string[]> = {
  old: ['# Steps', 'Old #', '# Wynd', 'Nether #', '# Wells'], market: ['# Cross', '# Market', 'Cheap #', '# Scales'], docks: ['# Quay', '# Wharves', 'Tar #', '# Slip'], hill: ['# Hill', 'Upper #', '# Terrace', '# Gardens'],
  works: ['# Forges', '# Yards', 'Iron #', '# Gate'], students: ['# Schools', '# Cloisters', 'Ink #', '# Halls'], kin: ['# Side'], middle: ['# Green', 'Middle #', '# Circus', '# Row'],
};
export const ABOUT: Record<Quarter, string> = {
  old: 'Washing overhead, cats below', market: 'Stalls by day, cleared by night', docks: 'Cargo, rope and early breakfasts', hill: 'Flower boxes and good shutters', works: 'Scrap, sparks and big plates of food', students: 'Arguments, books and cheap noodles', kin: '', middle: 'A bit of everything',
};
export interface Hood { key: string; name: string; q: Quarter; seed: number }
export function hoodOf(o: Block, seed: number): Hood {
  const s = hoodSeed(o, seed), q = quarterOf(o, seed), r = new Rng(s), own = o.zone?.enclave?.name ?? o.host?.name;
  return { key: hoodKey(o), q, seed: s, name: own ?? r.pick(PLACE[q]).replace('#', properName(r)) };
}

// ---- Who is on the corner

export type Kind = 'food' | 'busker' | 'chess' | 'speaker' | 'market' | 'statue' | 'fountain' | 'shrine' | 'piano' | 'board' | 'barber' | 'painter' | 'books' | 'mender' | 'puppets' | 'teller' | 'brazier' | 'plot' | 'cargo' | 'wrestle' | 'debate' | 'scrap' | 'cats' | 'dice' | 'flowers';
interface Sort { /** Room it takes, radius. */ r: number; /** When it stands there. */ on: Shift; /** Likes to be at the back, off the street. */ deep?: boolean }
/** Three shifts, so that what is cleared away goes all at once: local hours, over midnight if the second is less. */
export type Shift = 'always' | 'day' | 'late' | 'night';
export const SHIFT: Record<Exclude<Shift, 'always'>, readonly [number, number]> = { day: [6.5, 18], late: [7, 24], night: [17.5, 5] };
export const SORT: Record<Kind, Sort> = {
  food: { r: 2.1, on: 'late' }, busker: { r: 1.7, on: 'late' }, chess: { r: 1.9, on: 'always' }, speaker: { r: 1.6, on: 'day' }, market: { r: 2.5, on: 'day' }, statue: { r: 1.8, on: 'always' }, fountain: { r: 2.4, on: 'always' }, shrine: { r: 1.5, on: 'always', deep: true }, piano: { r: 1.8, on: 'always' },
  board: { r: 1.1, on: 'always' }, barber: { r: 1.8, on: 'day' }, painter: { r: 1.8, on: 'day' }, books: { r: 1.5, on: 'always' }, mender: { r: 1.8, on: 'day' }, puppets: { r: 2.1, on: 'late' }, teller: { r: 1.7, on: 'night', deep: true }, brazier: { r: 2, on: 'night', deep: true },
  plot: { r: 2.3, on: 'always', deep: true }, cargo: { r: 2.3, on: 'always' }, wrestle: { r: 1.9, on: 'late' }, debate: { r: 2, on: 'late' }, scrap: { r: 2, on: 'always' }, cats: { r: 1.5, on: 'always', deep: true }, dice: { r: 1.7, on: 'night', deep: true }, flowers: { r: 1.7, on: 'day' },
};
/** What each sort of street is never without, and what it may have besides. */
const MIX: Record<Exclude<Quarter, 'kin'>, { must: readonly Kind[]; may: readonly (readonly [Kind, number])[] }> = {
  old: { must: ['food', 'cats', 'statue'], may: [['chess', 3], ['shrine', 3], ['mender', 2], ['board', 1.5], ['busker', 2], ['teller', 1.5], ['barber', 1.5], ['fountain', 1.5], ['brazier', 1], ['plot', 1]] },
  market: { must: ['market', 'food', 'busker'], may: [['food', 3], ['barber', 1.5], ['speaker', 2], ['teller', 1.5], ['flowers', 2], ['mender', 1.5], ['puppets', 2], ['fountain', 1], ['cats', 1]] },
  docks: { must: ['cargo', 'food', 'wrestle'], may: [['brazier', 3], ['dice', 3], ['busker', 2], ['cats', 2], ['statue', 1], ['mender', 1.5], ['shrine', 1], ['board', 1]] },
  hill: { must: ['flowers', 'statue', 'painter'], may: [['fountain', 3], ['piano', 2], ['plot', 2], ['busker', 2], ['food', 2], ['books', 2], ['board', 1], ['cats', 1]] },
  works: { must: ['scrap', 'food', 'brazier'], may: [['cargo', 3], ['wrestle', 3], ['mender', 2], ['speaker', 2], ['dice', 1.5], ['plot', 2], ['busker', 1.5], ['barber', 1], ['cats', 1.5]] },
  students: { must: ['debate', 'books', 'food'], may: [['chess', 3], ['piano', 2], ['busker', 3], ['speaker', 1.5], ['painter', 2], ['board', 1.5], ['statue', 1.5], ['cats', 1]] },
  middle: { must: ['food', 'busker', 'board'], may: [['statue', 2], ['fountain', 2], ['chess', 2], ['speaker', 2], ['painter', 1.5], ['puppets', 2], ['barber', 1.5], ['flowers', 1.5], ['piano', 1], ['cats', 1], ['books', 1]] },
};
export interface Pitch { k: Kind; x: number; z: number; /** Turned as a `Fit` is: its front looks along (-sin a, cos a). */ a: number; r: number; seed: number; /** Stalls in a market. */ n: number }
export const shiftOn = (k: Shift, h: number) => { if (k === 'always') return true; const [a, b] = SHIFT[k]; return a < b ? h >= a && h < b : h >= a || h < b; };
export const openAt = (k: Kind, h: number) => shiftOn(SORT[k].on, h);
export const front = (a: number): [number, number] => [-Math.sin(a), Math.cos(a)];

export interface Slot { x: number; z: number; a: number; r: number; /** Metres in from the edge of the lot; less than nothing is out on the pavement. */ deep: number }
/** Places along the four sides of a block where nothing stands. */
export function* slots(o: Block, clear: (x: number, z: number, r: number) => boolean): Generator<void, Slot[]> {
  const [x0, x1, z0, z1] = o.lot, out: Slot[] = []; let n = 0;
  for (const deep of [2.4, -2, 4.6, 7.5, 11, 15, 20]) if (out.length < 180) for (let side = 0; side < 4; side++) {
    const along = side < 2 ? x1 - x0 : z1 - z0, a = [0, Math.PI, -Math.PI / 2, Math.PI / 2][side]!;
    for (let t = 3; t < along - 3; t += 2.6) {
      const x = side < 2 ? x0 + t : side === 2 ? x1 - deep : x0 + deep, z = side < 2 ? (side ? z0 + deep : z1 - deep) : z0 + t;
      if (++n % 24 === 0) yield;
      const [fx, fz] = front(a);
      if (inClear(o.clear, x, z, 2.5)) continue;
      let r = 0; if (clear(x, z, 2.5)) r = 2.5; else for (const k of [1.1, 1.6, 2]) { if (!clear(x, z, k)) break; r = k; }
      if (!r || (deep < 0 && r < 1.6)) continue;
      // Somebody has to be able to come up to it.
      if (!clear(x + fx * (r + 0.8), z + fz * (r + 0.8), 0.7)) { const k = [1, 2, 3].find((i) => { const [u, v] = front(a + (i * Math.PI) / 2); return clear(x + u * (r + 0.8), z + v * (r + 0.8), 0.7); }); if (!k) continue; out.push({ x, z, a: a + (k * Math.PI) / 2, r, deep }); } else out.push({ x, z, a, r, deep });
    }
  }
  return out;
}
/** Who has which of them. The first things on a quarter's list get the best places. */
export function pitches(o: Pick<Block, 'key'>, q: Quarter, all: readonly Slot[]): Pitch[] {
  if (q === 'kin') return [];
  const rng = new Rng(hash32(o.key, 0x57ee)), mix = MIX[q], want: Kind[] = [...mix.must], out: Pitch[] = [], pool = mix.may.slice();
  while (want.length < 8 && pool.length) { const k = rng.weighted(pool.map(([k, w]) => [k, w] as const)); want.push(k); pool.splice(pool.findIndex((p) => p[0] === k), 1); }
  for (const k of want) {
    const s = SORT[k]; let best: Slot | null = null, bs = -Infinity, n = 1;
    for (const t of all) {
      if (t.r < Math.min(s.r, 2.5) - 0.45 || out.some((p) => Math.hypot(p.x - t.x, p.z - t.z) < p.r + s.r + (p.n > 1 ? p.n * 2.3 : 0) + 3.5)) continue;
      let m = 1;
      if (k === 'market') { const c = Math.cos(t.a), e = Math.sin(t.a), at = (i: number) => all.some((u) => u.r >= 1.6 && Math.hypot(u.x - t.x - c * i * 4.6, u.z - t.z - e * i * 4.6) < 1.5); while (m < 5 && at(m)) m++; if (m < 2) continue; }
      const edge = out.reduce((d, p) => Math.min(d, Math.hypot(p.x - t.x, p.z - t.z)), 60), v = rng.range(0, 5) + Math.min(edge, 45) * 0.12 + m * 5 - (s.deep ? Math.abs(t.deep - 9) * 0.5 : Math.abs(t.deep - 2.4) * 0.7 + (t.deep < 0 ? 3 : 0));
      if (v > bs) { bs = v; best = t; n = m; }
    }
    if (best) out.push({ k, x: best.x, z: best.z, a: best.a, r: s.r, seed: hash32(o.key, out.length, 0x9117), n });
  }
  return out;
}

/** What the i-th stall of a market has on it: fruit, more fruit, cloth, pots or flowers. */
export const wareOf = (seed: number, i: number) => (hash32(seed, i) >>> 4) % 5;

// ---- Roofs: one to the next over planks

export interface Roof { x: number; z: number; hx: number; hz: number; t: number }
export interface Plank { ax: number; az: number; ay: number; bx: number; bz: number; by: number }
export interface Route { /** The open part of each: its middle, how far it is clear round that, and how high it is. */ roofs: Roof[]; planks: Plank[]; /** Foot of the ladder, which way it leans against the wall, its top, and how far in from there one can stand. */ foot: { x: number; z: number; fx: number; fz: number; top: number; in: number } }
const GRID = 1.5;
/** One flat roof with whatever stands on it: cells that can be walked are found by spreading out from where one gets on. */
interface Deck { x: number; z: number; hx: number; hz: number; t: number; wx: number; wz: number; ups: Vol[]; w: number; h: number; on: Uint8Array }
/** Up to five roofs close enough to lay planks between, and a wall a ladder can stand against. Yields between roofs. */
export function* roofRoute(o: Block, clear: (x: number, z: number, r: number) => boolean): Generator<void, Route | null> {
  const decks: Deck[] = [], square = (v: Vol) => v.n === 4 && v.taper > 0.95 && !v.bare;
  for (const v of o.vols) {
    if (!square(v) || v.b > 0.6 || v.hx < 6 || v.hz < 6 || v.t > 27 || decks.length > 5) continue; let q = v;
    // Cornices and plinths: as far up as it goes on being the same house.
    for (let i = 0; i < 5; i++) { const n = o.vols.find((w) => w !== q && square(w) && Math.abs(w.b - q.t) < 0.3 && w.hx > v.hx - 3 && w.hz > v.hz - 3 && Math.abs(w.x - v.x) < 1 && Math.abs(w.z - v.z) < 1); if (!n) break; q = n; }
    if (q.t < 4.5 || q.t > 27) continue; const hx = q.hx, hz = q.hz, ups = o.vols.filter((w) => w !== q && w !== v && w.t > q.t + 0.35 && w.b < q.t + 2.3 && Math.abs(w.x - v.x) < hx + w.hx && Math.abs(w.z - v.z) < hz + w.hz), w = Math.floor((hx * 2) / GRID), h = Math.floor((hz * 2) / GRID);
    decks.push({ x: q.x, z: q.z, hx, hz, t: q.t, wx: v.hx, wz: v.hz, ups, w, h, on: new Uint8Array(w * h) }); yield;
  }
  const gap = (d: Deck, x: number, z: number) => { let g = Math.min(d.hx - Math.abs(x - d.x), d.hz - Math.abs(z - d.z)); for (const u of d.ups) g = Math.min(g, Math.max(Math.abs(x - u.x) - u.hx, Math.abs(z - u.z) - u.hz)); return g; };
  const at = (d: Deck, i: number): [number, number] => [d.x - d.hx + ((i % d.w) + 0.5) * GRID, d.z - d.hz + (Math.floor(i / d.w) + 0.5) * GRID], cell = (d: Deck, x: number, z: number) => Math.max(0, Math.min(d.w - 1, Math.floor((x - d.x + d.hx) / GRID))) + d.w * Math.max(0, Math.min(d.h - 1, Math.floor((z - d.z + d.hz) / GRID)));
  /** Everywhere that can be walked to from there, and the widest of it. */
  const spread = function* (d: Deck, x: number, z: number): Generator<void, Roof> { let n = 0; const S = [cell(d, x, z)]; d.on.fill(0); d.on[S[0]!] = 1; let bx = x, bz = z, bg = 0; while (S.length) { if (++n % 160 === 0) yield; const i = S.pop()!, [cx, cz] = at(d, i), g = gap(d, cx, cz); if (g > bg) { bg = g; bx = cx; bz = cz; } const c = i % d.w; for (const j of [c ? i - 1 : -1, c < d.w - 1 ? i + 1 : -1, i - d.w, i + d.w]) if (j >= 0 && j < d.on.length && !d.on[j]) { const [x, z] = at(d, j); if (gap(d, x, z) > 0.55) { d.on[j] = 1; S.push(j); } else d.on[j] = 2; } } const r = Math.min(5.5, bg - 0.2); return { x: bx, z: bz, hx: r, hz: r, t: d.t }; };
  const link = (a: Deck, b: Deck): Plank | null => {
    const gx = Math.abs(a.x - b.x) - a.hx - b.hx, gz = Math.abs(a.z - b.z) - a.hz - b.hz, along = gx > gz, g = Math.max(gx, gz); if (g < 0.2 || g > 14 || Math.min(gx, gz) > -2 || Math.abs(a.t - b.t) > g * 0.55) return null;
    const lo = along ? Math.max(a.z - a.hz, b.z - b.hz) : Math.max(a.x - a.hx, b.x - b.hx), hi = along ? Math.min(a.z + a.hz, b.z + b.hz) : Math.min(a.x + a.hx, b.x + b.hx), s = Math.sign(along ? b.x - a.x : b.z - a.z), A = along ? a.x + s * (a.hx - 0.9) : a.z + s * (a.hz - 0.9), B = along ? b.x - s * (b.hx - 0.9) : b.z - s * (b.hz - 0.9), n = Math.floor((hi - lo - 2) / 1.5);
    for (let k = 0; k <= n; k++) { const m = (lo + hi) / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 1.5, q = along ? { ax: A, az: m, ay: a.t, bx: B, bz: m, by: b.t } : { ax: m, az: A, ay: a.t, bx: m, bz: B, by: b.t }; if (gap(a, q.ax, q.az) < 0.8 || gap(b, q.bx, q.bz) < 0.8 || a.on[cell(a, q.ax, q.az)] !== 1) continue;
      // Nothing tall in between.
      let ok = true; for (let i = 1; i < 8 && ok; i++) { const x = q.ax + ((q.bx - q.ax) * i) / 8, z = q.az + ((q.bz - q.az) * i) / 8, y = Math.min(a.t, b.t) - 0.5; ok = !o.vols.some((v) => v.t > Math.max(a.t, b.t) + 0.35 && v.b < y + 3 && Math.abs(v.x - x) < v.hx + 0.7 && Math.abs(v.z - z) < v.hz + 0.7); } if (ok) return q; } return null;
  };
  let best: Route | null = null;
  for (const a of decks) {
    yield; let foot: Route['foot'] | null = null;
    for (const [fx, fz] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) for (const k of [0, 0.3, -0.3, 0.6, -0.6, 0.85, -0.85]) { if (foot) break; const side = fx ? a.wz : a.wx, x = a.x + fx * (a.wx + 0.5) + (fz ? k * side : 0), z = a.z + fz * (a.wz + 0.5) + (fx ? k * side : 0), step = (fx ? a.wx - a.hx : a.wz - a.hz) + 1.5; if (clear(x + fx * 0.7, z + fz * 0.7, 0.6) && clear(x + fx * 1.7, z + fz * 1.7, 0.5) && gap(a, x - fx * step, z - fz * step) > 0.7) foot = { x, z, fx, fz, top: a.t, in: step }; }
    if (!foot) continue;
    const roofs = [yield* spread(a, foot.x - foot.fx * foot.in, foot.z - foot.fz * foot.in)], planks: Plank[] = [], seen = [a]; let on = a;
    while (roofs.length < 5) { let next: Plank | null = null, to: Deck | null = null; for (const b of decks) { if (seen.includes(b)) continue; yield; const p = link(on, b); if (p) { next = p; to = b; break; } } if (!next || !to) break; planks.push(next); seen.push(to); roofs.push(yield* spread(to, next.bx, next.bz)); on = to; }
    if (roofs.length > (best?.roofs.length ?? 0) && Math.max(...roofs.map((r) => r.hx)) > 2) best = { roofs, planks, foot };
    if (roofs.length >= 4) break;
  }
  // One roof and no more is only worth a ladder now and then.
  return best && best.roofs.length < 3 && o.key % 3 ? null : best;
}
/** Which of the roofs has the garden on it, the widest, and which the bell: the far end, if that is another. */
export const garden = (R: Route) => R.roofs.reduce((a, b) => (b.hx > a.hx + 0.4 ? b : a)), bell = (R: Route) => R.roofs[R.roofs.length - 1]!;

// ---- The feast

/** Whole days until the feast, 0 on the day itself. */
export function feastIn(f: Feast, day: number): number { const d = Math.floor(day) % f.every; return (f.on - d + f.every) % f.every; }
/** The night of it goes on past midnight: until four it is still the feast. */
export const feastNow = (f: Feast, day: number, hour: number) => feastIn(f, day) === 0 || (hour < 4 && feastIn(f, day - 1) === 0);

// ---- Who the statues are of

export interface Figure { name: string; known: string; deed: string; /** What the old people say, which is not on the plaque. */ said: string; pose: 'point' | 'hold' | 'sit' | 'both' | 'arms'; prop: 'lamp' | 'rope' | 'book' | 'hammer' | 'bowl' | 'none' }
const anno = new Map<number, Figure[]>();
/** Six people this world remembers. Every town on it has the same six, and its own opinion of them. */
export function annals(d: Pick<PlanetDef, 'seed'>, c: Culture): readonly Figure[] {
  let out = anno.get(d.seed); if (out) return out;
  const r = new Rng(hash32(d.seed, 0xa22a15)), n = () => `${properName(r)} ${properName(r)}`, [a, b, e, f, g, h] = [n(), n(), n(), n(), n(), n()], dish = c.dishes[0]!.name, y = r.int(180, 420), at = (k: number) => `year ${y - k}`;
  out = [
    { name: a, known: 'the Lander', deed: `Put the first ship down on ${c.home} in ${at(y - 1)}, in the wrong place, and would not be moved.`, said: `The right place was the other side of the hills. Everybody who went there came back. ${a} never once mentioned it, and that is why there is a statue.`, pose: 'point', prop: 'none' },
    { name: b, known: 'the Baker', deed: `Fed the whole landing through the hungry winter of ${at(160)} on ${c.staple.name} and nothing else. ${dish[0]!.toUpperCase()}${dish.slice(1)} is what was left of the recipe.`, said: `It was terrible bread. They say ${b} cried over every batch, and that is what was wrong with it, and what was right with it.`, pose: 'hold', prop: 'bowl' },
    { name: e, known: 'the Bellringer', deed: `Rang for eleven hours in the flood of ${at(121)}, so that people in the dark knew which way was up.`, said: `Nobody had asked. ${e} was eleven years old and had been told to stay out of the tower.`, pose: 'both', prop: 'rope' },
    { name: f, known: 'the Lamplighter', deed: `Lit every street of this world’s first town by hand, every night for sixty years. Died in ${at(88)}, at dusk, on the round.`, said: `The whole street finished the round that night. People still touch the boot for luck.`, pose: 'hold', prop: 'lamp' },
    { name: g, known: 'the Advocate', deed: `Wrote down the rights of ${c.all} in ${at(64)}, and read them aloud outside the governor’s window until the governor signed.`, said: `It took nineteen nights. Third clause from the end is about being woken up.`, pose: 'arms', prop: 'book' },
    { name: h, known: 'the Maker', deed: `Taught ${c.craft.name} to anybody who asked, and took no pupils’ money. Born ${at(140)}.`, said: `There are two statues of ${h} with different faces. One is of ${h}. The other is of the sculptor’s landlord.`, pose: 'sit', prop: 'hammer' },
  ];
  if (anno.size > 60) anno.clear(); anno.set(d.seed, out); return out;
}

// ---- Cats, or what passes for them

export interface CatSort { /** One of them. */ one: string; all: string; form: 'cat' | 'long' | 'six'; coats: readonly (readonly [number, number, number])[] }
const COAT = [[0.32, 0.14, 0.05], [0.035, 0.033, 0.036], [0.5, 0.46, 0.4], [0.17, 0.155, 0.14], [0.42, 0.28, 0.12]] as const, ODD = [[0.1, 0.22, 0.24], [0.34, 0.12, 0.2], [0.2, 0.24, 0.1], [0.5, 0.46, 0.4], [0.16, 0.12, 0.26]] as const;
export function catsOf(d: Pick<PlanetDef, 'seed' | 'type'>): CatSort {
  const r = new Rng(hash32(d.seed, 0xca7)), k = r.next();
  if (k < 0.5 || d.type === 'city' || d.type === 'terran') return { one: 'cat', all: 'cats', form: 'cat', coats: COAT };
  const stem = r.pick(['mip', 'tull', 'sook', 'prink', 'hob', 'whisk', 'nim']);
  return k < 0.75 ? { one: `${stem}ling`, all: `${stem}lings`, form: 'six', coats: ODD } : { one: `street ${stem}`, all: `street ${stem}s`, form: 'long', coats: ODD };
}
const CATS = ['Magistrate', 'Button', 'Old Tuesday', 'Ferry', 'Mrs Pike', 'Soot', 'The Lodger', 'Pudding', 'Kettle', 'Number Nine', 'Biscuit', 'Admiral', 'Crumb', 'Receipt', 'Gravel', 'Marmalade', 'Auntie', 'Ledger', 'Tripe', 'Halfpenny', 'Bishop', 'Socks', 'Inspector', 'Noodle', 'Ash', 'Wednesday’s', 'Bolt', 'Turnip', 'Excuse Me', 'Duchess', 'Rivet', 'Plum', 'Rent', 'Moth', 'Spoon'];
const WAYS = ['sleeps in whatever is warm and belongs to somebody else', 'has four homes and eats in all of them', 'was here before the street', 'bites accountants', 'once went away for a year and came back fatter', 'answers to nothing but the sound of a plate', 'brings people buttons', 'will sit on a map rather than any other paper', 'follows funerals', 'is afraid of one particular gull', 'has the cook trained', 'steals gloves, left ones', 'came off a ship and did not say which', 'attends every wedding'];
/** The seven of a neighbourhood: nobody else has counted them. */
export const catNames = (h: Hood) => { const r = new Rng(hash32(h.seed, 0x3ca7)), a = CATS.slice(), w = WAYS.slice(); return Array.from({ length: 7 }, () => ({ name: a.splice(r.int(0, a.length - 1), 1)[0]!, way: w.splice(r.int(0, w.length - 1), 1)[0]! })); };

/** How it is out, going by the sort of world. */
export const climate = (d: Pick<PlanetDef, 'type'>): 'cold' | 'hot' | 'mild' => (d.type === 'ice' || d.type === 'icegiant' ? 'cold' : d.type === 'desert' || d.type === 'molten' ? 'hot' : 'mild');
