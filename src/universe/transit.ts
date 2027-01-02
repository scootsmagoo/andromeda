import type { Rgb, Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { AVENUE, DISTRICT, roadHalf, walkWidth, type Block, type CityLayout } from './citylayout';
import { WARDS, metropole, wardAt } from './capital';
import { PURPOSES } from './character';
import { Streets, districtName, placeName, streetName } from './citymap';
import { faceDir } from './cubesphere';
import type { CitySite } from './terrain';
import type { Scheme } from './zoning';

/**
 * How people get about in a town: a few lines with names and colours, where they stop, and where every vehicle is at any
 * second of the game's clock. Pure and seeded. Every line is a closed one-way course that drives on the right, so
 * nothing ever has to reverse, doors are always on the right, and at the end of the line it goes round the block.
 */
export type Mode = /** Over the street on beams. */ 'rail' | /** In the street. */ 'tram' | /** Cabins on a rope, over the roofs. */ 'cable' | /** The same, by peoples who do not hold with ropes. */ 'ferry' | /** From one district of a city world to the next, high up and fast. */ 'express';
/** Which way along the grid: +x, +y, -x, -y. The right hand side of `d` is `(d + 3) % 4`. */
export type Dir = 0 | 1 | 2 | 3;
export const DX = [1, 0, -1, 0] as const, DY = [0, 1, 0, -1] as const;

/** What each sort is like. Metres and seconds. `floor` is over the street, `off` right of the middle of the road. */
export interface Make {
  cars: number; long: number; /** Coupling between two of them. */ gap: number; hw: number; high: number; floor: number; off: number; v: number; a: number; turn: number; headway: number; dwell: number;
  /** Doors along a carriage, from its middle, and half the width of one. */ doors: readonly number[]; door: number; /** How long and wide a platform is, and how far it is from the middle of the track. */ plat: { hz: number; x0: number; x1: number };
}
/** Trams keep to the twelve and a half seconds a car takes to a block, or the two would meet at every crossing. */
export const TICK = 12.5;
export const MAKES: Record<Mode, Make> = {
  rail: { cars: 3, long: 11.6, gap: 0.5, hw: 1.42, high: 2.7, floor: 9.6, off: 2.1, v: 19, a: 1.35, turn: 9, headway: 75, dwell: 15, doors: [-3.2, 3.2], door: 0.8, plat: { hz: 18.5, x0: 1.5, x1: 5.1 } },
  tram: { cars: 3, long: 7.4, gap: 0.4, hw: 1.24, high: 2.75, floor: 0.45, off: 1.9, v: 15.2, a: 1.3, turn: 6, headway: 75, dwell: 12, doors: [0], door: 0.85, plat: { hz: 12.5, x0: 1.32, x1: 5.1 } },
  cable: { cars: 1, long: 4.4, gap: 0, hw: 1.3, high: 2.5, floor: 42, off: 3.3, v: 9, a: 0.9, turn: 4.5, headway: 60, dwell: 15, doors: [0], door: 0.75, plat: { hz: 5.4, x0: 1.38, x1: 4.4 } },
  express: { cars: 2, long: 9.6, gap: 0.5, hw: 1.6, high: 2.65, floor: 104, off: 3.3, v: 44, a: 2.4, turn: 13, headway: 100, dwell: 18, doors: [0], door: 0.9, plat: { hz: 10.8, x0: 1.68, x1: 5 } },
  ferry: { cars: 1, long: 6.4, gap: 0, hw: 1.5, high: 2.5, floor: 42, off: 3.3, v: 11, a: 0.9, turn: 5.5, headway: 60, dwell: 15, doors: [0], door: 0.85, plat: { hz: 6, x0: 1.58, x1: 4.6 } },
};
export const MODE_WORD: Record<Mode, string> = { rail: 'Elevated train', tram: 'Street tram', cable: 'Cable car', ferry: 'Air ferry', express: 'District express' };
export const FARE = 4;

/** One time a line calls somewhere: which way it is going, how far round it is, and when, from the start of the course. */
export interface Call { station: number; dir: Dir; s: number; arr: number; dep: number }
export interface Station {
  id: number; name: string; mode: Mode; line: number;
  /** The street it is on, and the block beside it: as in citymap.ts. */ face: number; axis: 0 | 1; street: number; at: number;
  /** The ways it is served. One platform each, on the right. */ dirs: Dir[];
}
export interface Line {
  id: number; mode: Mode; name: string; short: string; css: string; colour: Rgb;
  /** Corners by the grid: x, y, x, y, back to the first. */ grid: number[];
  /** The course by the metre: planet axes from the middle of the planet at floor height, five numbers a point: x, y, z, how far along, ground over the datum. */ path: Float64Array; length: number;
  /** When it passes where, and how fast: seconds, metres, metres a second. */ T: Float64Array; S: Float64Array; V: Float64Array;
  cycle: number; /** Vehicles, and seconds between them. */ n: number; headway: number; /** Added to the clock. */ shift: number;
  calls: Call[];
  /** Stations in the order they come, each once, for the diagram. */ stops: number[]; loop: boolean;
}
export interface Net { key: number; face: number; site: CitySite | null; name: string; lines: Line[]; stations: Station[]; /** Closest two trams ever come to meeting at a crossing, seconds. */ spare: number }

const LIVERY: readonly (readonly [string, Rgb])[] = [['#e2483d', [0.74, 0.066, 0.047]], ['#2f7fd6', [0.028, 0.212, 0.674]], ['#e9a820', [0.815, 0.392, 0.014]], ['#2fa56a', [0.028, 0.376, 0.144]], ['#a05bc8', [0.352, 0.105, 0.578]], ['#28a9b0', [0.021, 0.397, 0.434]], ['#dc6fa2', [0.716, 0.159, 0.361]]];

// ------------------------------------------------------------------------------------------------ the plan

interface Place { cx: number; cy: number; name: string; short: string; outer: boolean }
/** A piece of street and which way it is taken. */
interface Leg { x: number; y: number; d: Dir }
const keyOf = (x: number, y: number, d: Dir) => (x * 4096 + y) * 4 + d, legKey = (l: Leg) => keyOf(l.x, l.y, l.d), back = (l: Leg): Leg => ({ x: l.x + DX[l.d], y: l.y + DY[l.d], d: ((l.d + 2) % 4) as Dir }), backKey = (l: Leg) => keyOf(l.x + DX[l.d], l.y + DY[l.d], ((l.d + 2) % 4) as Dir);
/** The same piece of street either way. */
const edgeKey = (l: Leg) => (l.d < 2 ? legKey(l) : backKey(l));
const street = (l: Leg) => { const q = l.d < 2 ? l : back(l); return { axis: (l.d & 1 ? 0 : 1) as 0 | 1, line: l.d & 1 ? l.x : l.y, at: l.d & 1 ? q.y : q.x }; };

/** The number a block goes by, without building it: a block has to ask us about its stations. */
const blockKey = (f: number, x: number, y: number) => (f * 8192 + x) * 8192 + y;
const nets = new WeakMap<CityLayout, Map<number, Net>>();
/** The network of the town, or the district of a city world, that a block belongs to. */
export function netOf(L: CityLayout, o: { face: number; cx: number; cy: number; site: CitySite | null }): Net {
  const s = L.scheme(o);
  let m = nets.get(L);
  if (!m) nets.set(L, (m = new Map()));
  const n = m.get(s.key); if (n) return n;
  for (const g = plotted(L, o); ;) { const q = g.next(); if (q.done) return q.value; }
}
/** Half-made plans, so that whoever cannot wait takes over from whoever could. */
const drafts = new WeakMap<CityLayout, Map<number, Generator<void, Net>>>();
/** The same, a few milliseconds at a time: a big town's lines are fifty or more, which is felt. */
export function* plotted(L: CityLayout, o: { face: number; cx: number; cy: number; site: CitySite | null }): Generator<void, Net> {
  const s = L.scheme(o); let m = nets.get(L), d = drafts.get(L); if (!m) nets.set(L, (m = new Map())); if (!d) drafts.set(L, (d = new Map()));
  for (;;) {
    const n = m.get(s.key); if (n) return n;
    let g = d.get(s.key); if (!g) d.set(s.key, (g = new Planner(L, s).plan()));
    const q = g.next(); if (q.done) { d.delete(s.key); if (m.size > 60) m.clear(); m.set(s.key, q.value); return q.value; }
    yield;
  }
}
/** Every network that comes within so many blocks of a place, a few milliseconds at a time. */
export function* netsAbout(L: CityLayout, face: number, cx: number, cy: number, reach: number): Generator<void, Net[]> {
  const out: Net[] = [], ask: { face: number; cx: number; cy: number; site: CitySite | null }[] = [];
  // A city world has one to a district, and an express to each of the four next door.
  if (L.world) { const o = L.brief(face, cx, cy); if (o) { for (const [i, j] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]] as const) { const x = cx + i * DISTRICT, y = cy + j * DISTRICT, b = x >= 0 && y >= 0 && x < L.N && y < L.N ? L.brief(face, x, y) : null; if (b) yield* plotted(L, { face, cx: x, cy: y, site: b.site }); } yield; out.push(...linksOf(L, { face, cx, cy, site: o.site })); } for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const x = cx + i * reach, y = cy + j * reach, b = x >= 0 && y >= 0 && x < L.N && y < L.N ? L.brief(face, x, y) : null; if (b) ask.push({ face, cx: x, cy: y, site: b.site }); } }
  else for (const c of L.terrain.cities) { const p = L.plan(c); if (p.face === face && Math.max(Math.abs(p.cx - cx), Math.abs(p.cy - cy)) < c.radius / 150 + reach) ask.push({ face, cx: p.cx, cy: p.cy, site: c }); }
  for (const o of ask) { const n = yield* plotted(L, o); if (!out.includes(n)) out.push(n); }
  return out;
}
export function netsNear(L: CityLayout, face: number, cx: number, cy: number, reach: number): Net[] { for (const g = netsAbout(L, face, cx, cy, reach); ;) { const q = g.next(); if (q.done) return q.value; } }

// ------------------------------------------------------------------------------------------------ between districts

const links = new WeakMap<CityLayout, Map<string, Net | null>>();
/** Where the express stops besides the two exchanges: on the boulevard, as near as may be to half way. */
const halfway = (a: readonly [number, number], b: readonly [number, number]): [number, number] => [Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)];
/** The expresses out of a district of a city world, one to each neighbour that has an exchange as well. */
export function linksOf(L: CityLayout, o: { face: number; cx: number; cy: number; site: CitySite | null }): Net[] {
  const out: Net[] = []; if (!L.world) return out;
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) { const n = linkOf(L, o.face, (o.cx >> 5) + Math.min(0, dx), (o.cy >> 5) + Math.min(0, dy), dx ? 0 : 1); if (n) out.push(n); }
  return out;
}
/** The one between a district and the next along x or y. */
function linkOf(L: CityLayout, face: number, x: number, y: number, axis: 0 | 1): Net | null {
  const X = x + (axis ? 0 : 1), Y = y + axis; if (x < 0 || y < 0 || (X + 1) * DISTRICT > L.N || (Y + 1) * DISTRICT > L.N) return null;
  let m = links.get(L); if (!m) links.set(L, (m = new Map())); const k = `${face}:${x}:${y}:${axis}`, had = m.get(k); if (had !== undefined) return had;
  const at = (i: number, j: number) => ({ face, cx: i * DISTRICT + 3, cy: j * DISTRICT + 3, site: null }), a = L.scheme(at(x, y)), b = L.scheme(at(X, Y)), n = a.civic.hub && b.civic.hub ? new Planner(L, a).link(b, netOf(L, at(x, y)), netOf(L, at(X, Y))) : null;
  if (m.size > 120) m.clear(); m.set(k, n); return n;
}
/** Whether a block is where one of them might stop, without working any of them out. */
function nearLink(L: CityLayout, o: { face: number; cx: number; cy: number; site: CitySite | null }): boolean {
  const s = L.scheme(o), h = s.civic.hub, by = (p: readonly [number, number], r: number) => Math.max(Math.abs(p[0] - o.cx), Math.abs(p[1] - o.cy)) <= r; if (h && by(h, 2)) return true;
  if (h) for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) { const cx = ((o.cx >> 5) + dx) * DISTRICT + 3, cy = ((o.cy >> 5) + dy) * DISTRICT + 3; if (cx < 0 || cy < 0 || cx >= L.N || cy >= L.N) continue; const t = L.scheme({ face: o.face, cx, cy, site: null }).civic.hub; if (t && by(halfway(h, t), 4)) return true; }
  return false;
}

const drained = <T>(g: Generator<void, T>): T => { for (;;) { const q = g.next(); if (q.done) return q.value; } };
class Planner {
  private streets: Streets; private r: Rng; private box: [number, number, number, number];
  /** What runs where already: which line, and what sort. */ private used = new Map<number, Mode>(); private halts = new Set<number>();
  private lines: Line[] = []; private stations: Station[] = []; private passes: Pass[] = []; private names = new Set<string>(); private spare = Infinity;
  constructor(private L: CityLayout, private s: Scheme) {
    this.streets = new Streets(L); this.r = new Rng(hash32(s.seed, 0x7a11));
    const x = (s.cx >> 5) * DISTRICT, y = (s.cy >> 5) * DISTRICT, q = s.reach + 2;
    // Neighbouring districts each keep to their own side of the boulevard between them.
    this.box = s.site ? [Math.max(1, s.cx - q), Math.max(1, s.cy - q), Math.min(L.N - 1, s.cx + q), Math.min(L.N - 1, s.cy + q)] : [x + 1, y + 1, x + DISTRICT - 1, y + DISTRICT - 1];
  }

  *plan(): Generator<void, Net> {
    const { L, s } = this, R = s.site?.radius ?? 3000, name = s.site?.name ?? districtName(L, s.face, s.cx, s.cy), P = PURPOSES[s.purpose];
    const inner: Place[] = [], outer: Place[] = [], put = (to: Place[], p: readonly [number, number] | undefined, n: string, short = n) => { if (p) to.push({ cx: p[0], cy: p[1], name: n, short, outer: to === outer }); };
    const hub = s.civic.hub;
    put(inner, s.civic.great, P.great.replace(/^The /, '')); put(inner, s.civic.precinct, 'Precinct House', 'Precinct'); put(inner, s.civic.lesser, P.lesser.replace(/^The /, ''));
    for (const e of s.enclaves) put(outer, [e.cx, e.cy], e.name);
    const ports = this.ports(); ports.slice(0, 3).forEach((p, i) => put(outer, p, ports.length > 1 ? `${['North', 'South', 'Far'][i]!} Port` : `${name} Port`, ports.length > 1 ? `${['North', 'South', 'Far'][i]!} Port` : 'Port'));
    const net: Net = { key: s.key, face: s.face, site: s.site, name, lines: this.lines, stations: this.stations, spare: 0 };
    const mid: Place | null = hub ? { cx: hub[0], cy: hub[1], name: `${name} Exchange`, short: 'Exchange', outer: false } : inner.shift() ?? null;
    if (!mid || !outer.length) return net;
    const turn = (p: Place) => Math.atan2(p.cy - mid.cy, p.cx - mid.cx);
    outer.sort((a, b) => turn(a) - turn(b));
    const sky: Mode = L.style === 'organic' || L.style === 'crystal' ? 'ferry' : 'cable';
    const order: Mode[] = ({ brass: ['tram', 'rail', sky, 'tram'], clean: ['rail', 'tram', sky, 'tram'], patched: ['tram', sky, 'rail', 'tram'], crystal: [sky, 'tram', 'rail', 'tram'], organic: ['tram', sky, 'tram', 'rail'], iron: ['rail', 'rail', 'tram', 'tram'] } as const)[L.style].slice();
    const want = !s.site ? 4 : R < 900 ? 1 : R < 1500 ? 2 : R < 2300 ? 3 : 4;
    if (want === 1) { yield* this.line('tram', [mid, ...inner.slice(0, 1), ...outer], true); return this.done(net); }
    // Opposite ends of town go on one line, through the middle; whoever is left over gets a line of their own from there.
    const ends = outer.slice(), pairs: Place[][] = [], half = Math.ceil(ends.length / 2);
    for (let i = 0; i < half; i++) pairs.push([ends[i]!, ...(ends[i + half] ? [ends[i + half]!] : [])]);
    const mark: Place = { cx: s.cx, cy: s.cy, name: placeName(L, 'landmark', blockKey(s.face, s.cx, s.cy))!, short: 'Landmark', outer: false };
    // The great building is on the first line, the police on the second, the landmark on the third.
    const by: Place[][] = [inner.slice(0, 1), inner.slice(1, 2), [mark], inner.slice(2, 3)];
    // Round trips go right out to the edge and back by another road.
    const far = outer.slice().sort((a, b) => Math.hypot(b.cx - mid.cx, b.cy - mid.cy) - Math.hypot(a.cx - mid.cx, a.cy - mid.cy));
    for (let i = 0; i < want; i++) {
      const p = pairs[i] ?? [], [a, b] = p, w = by[i]!;
      if (a && b) yield* this.line(order[i]!, [a, ...w, mid, b], false); else if (a) yield* this.line(order[i]!, [a, mid, ...w], false); else for (const q of far) if (yield* this.line(order[i]!, [mid, ...w, q], true)) break;
    }
    // Anywhere nobody got to yet.
    for (const p of [...pairs.slice(want).flat(), ...outer.filter((q) => !pairs.slice(want).flat().includes(q) && !this.names.has(q.name))]) if (this.lines.length < 5 && !this.names.has(p.name)) yield* this.line('tram', [p, mid], false);
    if (!inner[0] || this.names.has(inner[0].name) || this.lines.length > 4) return this.done(net);
    yield* this.line('tram', [inner[0], mid], true);
    return this.done(net);
  }
  /** The express to the next district: exchange to exchange, over whatever else there is. */
  link(b: Scheme, na: Net, nb: Net): Net | null {
    const { L, s } = this, h = s.civic.hub!, g = b.civic.hub!, o: Place[] = [], x = Math.min(s.cx, b.cx) >> 5, y = Math.min(s.cy, b.cy) >> 5;
    this.box = [x * DISTRICT + 1, y * DISTRICT + 1, ((Math.max(s.cx, b.cx) >> 5) + 1) * DISTRICT - 1, ((Math.max(s.cy, b.cy) >> 5) + 1) * DISTRICT - 1]; this.r = new Rng(hash32(s.seed, b.seed, 0xe9));
    for (const n of [na, nb]) for (const q of n.stations) this.halts.add(keyOf(q.axis ? q.at : q.street, q.axis ? q.street : q.at, q.axis ? 0 : 1));
    // Next to the exchange, or a street away if all four sides of it are taken.
    const find = (p: readonly [number, number], far: number, name: string, short: string) => { for (let r = 0; r <= far; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const q: Place = { cx: p[0] + i, cy: p[1] + j, name, short, outer: true }; if (L.brief(s.face, q.cx, q.cy) && this.sides(q, 'express').length) { o.push(q); return; } } };
    find(h, 1, `${na.name} Exchange`, na.name); const [mx, my] = halfway(h, g), side = s.cx >> 5 === b.cx >> 5; find([mx, my], 3, streetName(L, s.face, side ? 1 : 0, side ? (y + 1) * DISTRICT : (x + 1) * DISTRICT, side ? mx : my), 'Boulevard'); find(g, 1, `${nb.name} Exchange`, nb.name);
    if (o.length < 3 || !drained(this.line('express', o, false))) return null;
    const l = this.lines[0]!; l.name = `${na.name} and ${nb.name} Express`; l.short = 'X'; l.css = '#f2ead6'; l.colour = [0.82, 0.74, 0.56];
    return { key: hash32(na.key, nb.key, 0xe9), face: s.face, site: null, name: l.name, lines: this.lines, stations: this.stations, spare: Infinity };
  }
  /** In the Metropole a stop says which ward it is in as well, unless its own name does: that is how people find their way about there. */
  private done(n: Net) { n.spare = this.spare; for (const q of n.stations) { const [x, y] = q.axis ? [q.at, q.street] : [q.street, q.at], w = wardAt(this.L, n.face, x, y), t = w && WARDS[w].name.replace(/^The /, ''); if (t && !q.name.includes(t)) q.name = `${q.name}, ${t}`; } return n; }

  private ports(): [number, number][] {
    const { L, s } = this, out: [number, number, number][] = [];
    if (s.site) { for (const [f, x, y] of L.docks(s.site)) if (f === s.face) out.push([x, y, Math.hypot(x - s.cx, y - s.cy)]); }
    else { const x = s.cx >> 5, y = s.cy >> 5; for (let i = 0; i < DISTRICT; i++) for (let j = 0; j < DISTRICT; j++) { const cx = x * DISTRICT + i, cy = y * DISTRICT + j; if (i > 1 && j > 1 && i < 30 && j < 30 && L.brief(s.face, cx, cy)?.kind === 'port') out.push([cx, cy, Math.abs(Math.hypot(cx - s.cx, cy - s.cy) - 9)]); } }
    const all = out.sort((a, b) => a[2] - b[2]).slice(0, s.site ? 3 : 2).map(([x, y]) => [x, y] as [number, number]);
    // North is up the map.
    return all.sort((a, b) => b[1] - a[1]);
  }

  /** Whether there is a road each way out of each corner, once asked: 1 yes, 2 no. */ private roads: Uint8Array | null = null;
  private open(l: Leg) {
    const [x0, y0, x1, y1] = this.box, ex = l.x + DX[l.d], ey = l.y + DY[l.d];
    if (ex < x0 || ey < y0 || ex > x1 || ey > y1 || l.x < x0 || l.y < y0 || l.x > x1 || l.y > y1) return false;
    const w = x1 - x0 + 1, R = (this.roads ??= new Uint8Array(w * (y1 - y0 + 1) * 4)), k = ((l.y - y0) * w + l.x - x0) * 4 + l.d;
    if (!R[k]) { const q = street(l); R[k] = this.streets.road(this.s.face, q.axis, q.line, q.at) ? 1 : 2; }
    return R[k] === 1;
  }
  /** The two streets across the palace square, before the steps and behind the crowd: nothing that runs on the ground or on legs goes through there. */ private square: Set<number> | null = null;
  private barred(m: Mode, l: Leg) {
    if (m !== 'tram' && m !== 'rail') return false; if (!this.square) { this.square = new Set(); const M = metropole(this.L), C = M?.face === this.s.face ? M.plots.find((p) => p.def.id === 'court') : null; if (C) for (const id of ['throne', 'mile']) { const q = M!.plots.find((p) => p.def.id === id)!; this.square.add(edgeKey(q.cx === C.cx ? { x: C.cx, y: Math.max(C.cy, q.cy), d: 0 } : { x: Math.max(C.cx, q.cx), y: C.cy, d: 1 })); } }
    return this.square.has(edgeKey(l));
  }
  /** What it costs to run a line of this sort along here. Trams keep off the wide roads and trains like them. */
  private toll(m: Mode, l: Leg, mine: Map<number, number>): number {
    if (mine.has(legKey(l)) || this.barred(m, l)) return 400;
    const wide = roadHalf(l.d & 1 ? l.x : l.y) > 8, was = this.used.get(edgeKey(l)), own = mine.has(backKey(l));
    if (was && !own) { if (was === m || (m !== 'rail' && m !== 'tram' && was !== 'tram' && was !== 'rail')) return 400; }
    const clash = was && !own ? (m === 'tram' || was === 'tram' ? 1.2 : 3) : 0;
    return (m === 'tram' ? (wide ? 7 : 1) : m === 'rail' ? (wide ? 0.7 : 1.1) : m === 'express' ? (wide ? 0.6 : 1) : 1) * (own ? 0.72 : 1) + clash;
  }
  /** Sides of a block a line of this sort could stop at. */
  private sides(p: Place, m: Mode): Leg[] {
    const { cx, cy } = p, out: Leg[] = [];
    for (const l of [{ x: cx, y: cy, d: 1 }, { x: cx + 1, y: cy + 1, d: 3 }, { x: cx, y: cy + 1, d: 0 }, { x: cx + 1, y: cy, d: 2 }] as Leg[]) {
      if (!this.open(l) || this.barred(m, l) || this.halts.has(edgeKey(l)) || (m === 'tram' && roadHalf(street(l).line) > 8)) continue;
      const was = this.used.get(edgeKey(l)); if (was && (was === m || was === 'tram' || m === 'tram')) continue;
      out.push(l, back(l));
    }
    return out;
  }
  /** The cheapest way from any of some pieces of street to any of some others, first and last included. No turning round in the road. */
  private way(from: Leg[], to: Leg[], m: Mode, mine: Map<number, number>, home = false): Leg[] | null {
    const [x0, y0, x1, y1] = this.box, w = x1 - x0 + 1, h = y1 - y0 + 1, n = w * h * 4, cost = new Float64Array(n).fill(Infinity), was = new Int32Array(n).fill(-1), at = (l: Leg) => ((l.y - y0) * w + (l.x - x0)) * 4 + l.d;
    // The heap is two plain lists, cost and which: a big town goes through a hundred thousand of these.
    const goal = new Set(to.map(at)), hc: number[] = [], hk: number[] = [], first = new Set(from.map(at)), e: Leg = { x: 0, y: 0, d: 0 };
    const push = (k: number, c: number, p: number) => { if (c >= cost[k]!) return; cost[k] = c; was[k] = p; let i = hc.length; hc.push(c); hk.push(k); while (i > 0) { const q = (i - 1) >> 1; if (hc[q]! <= c) break; hc[i] = hc[q]!; hk[i] = hk[q]!; i = q; } hc[i] = c; hk[i] = k; };
    const drop = () => { const c = hc.pop()!, k = hk.pop()!, n = hc.length; if (!n) return; let i = 0; for (;;) { let j = i * 2 + 1; if (j >= n) break; if (j + 1 < n && hc[j + 1]! < hc[j]!) j++; if (hc[j]! >= c) break; hc[i] = hc[j]!; hk[i] = hk[j]!; i = j; } hc[i] = c; hk[i] = k; };
    for (const l of from) push(at(l), 0, -1);
    while (hc.length) {
      const c = hc[0]!, k = hk[0]!; drop(); if (c > cost[k]!) continue;
      const d = (k & 3) as Dir, q = k >> 2, lx = x0 + (q % w), ly = y0 + Math.floor(q / w);
      if (goal.has(k) && !(first.has(k) && was[k]! < 0)) { const out: Leg[] = []; for (let i = k; i >= 0; i = was[i]!) { const e = i >> 2; out.push({ x: x0 + (e % w), y: y0 + Math.floor(e / w), d: (i & 3) as Dir }); if (was[i]! < 0) break; } return c < 350 ? out.reverse() : null; }
      e.x = lx + DX[d]; e.y = ly + DY[d];
      for (let t = 0; t < 4; t++) {
        if (t === 2) continue; e.d = ((d + t) % 4) as Dir; if (!this.open(e)) continue;
        const i = at(e), more = t === 1 ? 0.5 : t ? 0.4 : 0; if (c + more >= cost[i]!) continue;
        push(i, c + (home && goal.has(i) ? 1 : this.toll(m, e, mine)) + more, k);
      }
    }
    return null;
  }

  /** Lays one line past these places in this order, and back again or round. */
  private *line(mode: Mode, places: Place[], loop: boolean): Generator<void, boolean> {
    const id = this.lines.length, mine = new Map<number, number>(), legs: Leg[] = [], halts: { p: Place; e: number }[] = [];
    let from: Leg[] = this.sides(places[0]!, mode), start: Leg | null = null;
    if (!from.length) return places.length > 2 ? yield* this.line(mode, places.slice(1), loop) : false;
    const add = (w: Leg[]) => { for (const l of w.slice(legs.length ? 1 : 0)) { legs.push(l); mine.set(legKey(l), legs.length); } };
    for (const p of places.slice(1)) {
      const sides = this.sides(p, mode).filter((l) => !halts.some((q) => q.e === edgeKey(l))), w = sides.length ? this.way(from, sides, mode, mine) : null;
      yield; if (!w) continue;
      if (!start) { start = w[0]!; halts.push({ p: places[0]!, e: edgeKey(start) }); }
      add(w); from = [w[w.length - 1]!]; halts.push({ p, e: edgeKey(from[0]!) });
    }
    if (!start || halts.length < 2 || (loop && halts[halts.length - 1]!.p !== places[places.length - 1])) return false;
    // Back by way of the middle, on the other side of the same street if there is no reason not to.
    if (!loop && halts.length > 2) for (const q of halts.slice(1, -1).reverse()) { const l = legs.find((e) => edgeKey(e) === q.e)!, w = this.way(from, [back(l)], mode, mine); yield; if (w) { add(w); from = [w[w.length - 1]!]; } }
    const home = this.way(from, [start], mode, mine, true); yield;
    if (!home || home.length < 2) return false;
    add(home.slice(0, -1));
    if (new Set(legs.map(legKey)).size !== legs.length) return false;
    yield* this.halt(id, mode, legs, halts, places, loop);
    return true;
  }

  private *halt(id: number, mode: Mode, legs: Leg[], halts: { p: Place; e: number }[], places: Place[], loop: boolean): Generator<void, void> {
    const { L, s } = this, n = legs.length, mk = MAKES[mode], at = new Map<number, number>();
    const fresh = (nm: string, ...or: string[]) => { let k = [nm, ...or].find((q) => !this.names.has(q)) ?? nm, i = 2; while (this.names.has(k)) k = `${nm} ${['', '', 'East', 'West', 'Side', 'End'][i] ?? i}`, i++; this.names.add(k); return k; };
    const make = (l: Leg, nm: string) => { const q = street(l), st: Station = { id: this.stations.length, name: nm, mode, line: id, face: s.face, axis: q.axis, street: q.line, at: q.at, dirs: [] }; this.stations.push(st); this.halts.add(edgeKey(l)); at.set(edgeKey(l), st.id); return st; };
    // The exchange has one name and as many platforms as there are lines.
    for (const h of halts) { const l = legs.find((e) => edgeKey(e) === h.e)!, main = h.p.short === 'Exchange'; if (!main) this.names.add(h.p.name); make(l, main || !this.stations.some((q) => q.name === h.p.name) ? h.p.name : fresh(h.p.name)); }
    // And every so often between, or it is a long walk.
    const must = legs.map((l) => at.has(edgeKey(l))), near = (i: number) => { let a = 1, b = 1; while (a < n && !must[(i - a + n) % n]) a++; while (b < n && !must[(i + b) % n]) b++; return [a, b] as const; };
    for (let i = 0; i < n; i++) {
      const l = legs[i]!, q = street(l), [a, b] = near(i), gap = mode === 'rail' ? 4 : 3;
      if (must[i] || mode === 'express' || a < gap || b < Math.min(3, gap) || this.halts.has(edgeKey(l)) || (mode === 'tram' && roadHalf(q.line) > 8) || (this.used.get(edgeKey(l)) && mode !== 'tram')) continue;
      const cross = q.at, other = (q.axis ? 0 : 1) as 0 | 1, bl = q.axis ? [[q.at, q.line], [q.at, q.line - 1]] : [[q.line, q.at], [q.line - 1, q.at]];
      let nm = '';
      for (const [x, y] of bl) { const o = L.brief(s.face, x!, y!); if (o && (o.kind === 'park' || o.kind === 'plaza')) nm = placeName(L, o.kind, blockKey(s.face, x!, y!)) ?? ''; }
      const by = streetName(L, s.face, other, (cross + 1) % AVENUE ? cross : cross + 1, q.line);
      make(l, fresh(nm || by, by, streetName(L, s.face, other, (cross + 1) % AVENUE ? cross + 1 : cross, q.line), streetName(L, s.face, q.axis, q.line, q.at)));
      for (let j = 0; j < n; j++) if (edgeKey(legs[j]!) === edgeKey(l)) must[j] = true;
    }
    for (const l of legs) if (!this.used.has(edgeKey(l)) || mode === 'tram') this.used.set(edgeKey(l), mode);
    const stop = legs.map((l) => at.get(edgeKey(l)) ?? -1);
    stop.forEach((q, i) => { if (q >= 0 && !this.stations[q]!.dirs.includes(legs[i]!.d)) this.stations[q]!.dirs.push(legs[i]!.d); });
    yield; const c = yield* this.course(mode, legs, stop, mk), head = places[0]!, tail = places[places.length - 1]!, of = (loop ? places.find((p) => p.outer && this.names.has(p.name)) : head) ?? tail;
    const [css, colour] = LIVERY[(hash32(s.seed, 0x1c0) + id) % LIVERY.length]!, word = mode === 'cable' ? 'Cable' : mode === 'ferry' ? 'Ferry' : loop ? 'Circle' : 'Line';
    const grid: number[] = []; legs.forEach((l, i) => { if (l.d !== legs[(i + n - 1) % n]!.d) grid.push(l.x, l.y); });
    this.lines.push({ id, mode, name: `${of.short === 'Exchange' ? this.lines.length + 1 : of.short} ${word}`, short: String(id + 1), css, colour, grid, ...c, stops: [...new Set(stop.filter((q) => q >= 0))], loop });
  }

  /** Bends the legs into a track with corners a vehicle can take, and works out when it is where. */
  private *course(mode: Mode, legs: Leg[], stop: number[], mk: Make): Generator<void, Pick<Line, 'path' | 'length' | 'T' | 'S' | 'V' | 'cycle' | 'n' | 'headway' | 'shift' | 'calls'>> {
    const { L, s } = this, n = legs.length, N = L.N, R = L.R, pts: number[] = [], d0: Vec3 = [0, 0, 0], floor = floorOf(L, mode), g = new Map<number, number>();
    const ground = (x: number, y: number) => { const k = x * 8192 + y; let h = g.get(k); if (h === undefined) { faceDir(s.face, (x * 2) / N - 1, (y * 2) / N - 1, d0); g.set(k, (h = L.terrain.height(d0[0], d0[1], d0[2]))); } return h; };
    // The surface between four corners, as the street furniture and the cars have it.
    const rise = (x: number, y: number) => { const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b; return (ground(a, b) * (1 - u) + ground(a + 1, b) * u) * (1 - v) + (ground(a, b + 1) * (1 - u) + ground(a + 1, b + 1) * u) * v; };
    let len = 0; const last: Vec3 = [0, 0, 0];
    const add = (x: number, y: number) => {
      const h = rise(x, y); faceDir(s.face, (x * 2) / N - 1, (y * 2) / N - 1, d0);
      const r = R + h + floor, p: Vec3 = [d0[0] * r, d0[1] * r, d0[2] * r];
      if (pts.length) { const q = Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]); if (q < 0.05) return; len += q; }
      last[0] = p[0]; last[1] = p[1]; last[2] = p[2]; pts.push(p[0], p[1], p[2], len, h);
    };
    /** Metres to a block here, each way. */
    const size = (x: number, y: number): [number, number] => { const a: Vec3 = [0, 0, 0], b: Vec3 = [0, 0, 0], f = (i: number, j: number, o: Vec3) => faceDir(s.face, ((x + i) * 2) / N - 1, ((y + j) * 2) / N - 1, o); f(-0.5, 0, a); f(0.5, 0, b); const u = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * R; f(0, -0.5, a); f(0, 0.5, b); return [u, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * R]; };
    const node: number[] = [], mid: number[] = [], bend: boolean[] = [];
    for (let i = 0; i <= n; i++) {
      // The corner at the start of leg i, then the leg as far as the next one.
      const l = legs[i % n]!, p = legs[(i + n - 1) % n]!, [lu, lv] = size(l.x, l.y), t = (l.d - p.d + 4) % 4, o = mk.off, rt = (d: number) => (d + 3) % 4, u = [DX, DY].map((D) => D[l.d]!), w = [DX, DY].map((D) => D[p.d]!), a = [DX, DY].map((D) => D[rt(l.d)]!), b = [DX, DY].map((D) => D[rt(p.d)]!);
      const X = (m: number) => l.x + m / lu, Y = (m: number) => l.y + m / lv;
      if (i < n) bend[i] = t !== 0;
      if (!t) { add(X(a[0]! * o), Y(a[1]! * o)); node.push(len); }
      else {
        const rad = (t === 3 ? 11 : 14) + (mode === 'rail' ? 3 : 0), cx = o * (a[0]! + b[0]!), cy = o * (a[1]! + b[1]!), m = Math.max(6, Math.round(rad / 1.6));
        for (let k = i ? 0 : m; k <= (i < n ? 2 * m : m); k++) { const q = (k / (2 * m)) * 1.5708, e = rad * (1 - Math.sin(q)), f = rad * (1 - Math.cos(q)); add(X(cx - w[0]! * e + u[0]! * f), Y(cy - w[1]! * e + u[1]! * f)); if (k === m) node.push(len); }
      }
      if (i === n) break;
      if ((i & 15) === 15) yield;
      const [au, av] = size(l.x + DX[l.d] / 2, l.y + DY[l.d] / 2), e = 22 / (l.d & 1 ? lv : lu);
      for (let k = 0; k <= 12; k++) { const q = e + ((1 - 2 * e) * k) / 12; add(l.x + DX[l.d] * q + (a[0]! * o) / au, l.y + DY[l.d] * q + (a[1]! * o) / av); if (k === 6) mid.push(len); }
    }
    if (floor > 3 && L.world) smooth(pts, R, floor);
    const T: number[] = [0], S: number[] = [0], V: number[] = [], sync = mode === 'tram', calls: Call[] = [], pace = legs.map((_, i) => (bend[i] ? mk.turn : mk.v)), vn = (i: number) => pace[i % n]!;
    // Nobody passes a corner faster than they can stop from at the next platform.
    legs.forEach((_, i) => { if (stop[i]! < 0) return; pace[i] = Math.min(pace[i]!, Math.sqrt(2 * mk.a * (mid[i]! - node[i]!)) * 0.99); const j = (i + 1) % n; pace[j] = Math.min(pace[j]!, Math.sqrt(2 * mk.a * (node[i + 1]! - mid[i]!)) * 0.99); });
    V.push(vn(0));
    /** From one speed to another by way of the fastest that fits: seconds, and the knots between. */
    const run = (t0: number, s0: number, s1: number, v0: number, v1: number, secs: number | null): number => {
      const D = s1 - s0, A = mk.a, reach = Math.sqrt((2 * A * D + v0 * v0 + v1 * v1) / 2);
      const time = (v: number) => { const a = Math.abs(v * v - v0 * v0) / (2 * A), b = Math.abs(v * v - v1 * v1) / (2 * A); return Math.abs(v - v0) / A + Math.abs(v - v1) / A + Math.max(0, D - a - b) / v; };
      let v = Math.min(reach, mk.v * 1.12);
      if (secs === null) v = Math.min(reach, mk.v);
      else { let lo = 1, hi = v; for (let i = 0; i < 40; i++) { v = (lo + hi) / 2; if (time(v) > secs) lo = v; else hi = v; } }
      const ta = Math.abs(v - v0) / A, tb = Math.abs(v - v1) / A, a = ((v + v0) / 2) * ta, b = ((v + v1) / 2) * tb, whole = secs ?? time(v);
      if (ta > 0.05 && a < D) { T.push(t0 + ta); S.push(s0 + a); V.push(v); }
      if (tb > 0.05 && D - a - b > 0.05) { T.push(t0 + whole - tb); S.push(s1 - b); V.push(v); }
      T.push(t0 + whole); S.push(s1); V.push(v1);
      return whole;
    };
    const quick = (D: number, v0: number, v1: number) => { const A = mk.a, v = Math.min(mk.v * (sync ? 1.1 : 1), Math.sqrt((2 * A * D + v0 * v0 + v1 * v1) / 2)); return Math.abs(v - v0) / A + Math.abs(v - v1) / A + Math.max(0, D - (Math.abs(v * v - v0 * v0) + Math.abs(v * v - v1 * v1)) / (2 * A)) / v; };
    // How long each leg takes. Crossing the other way about is half a tick later in the cars' round.
    const legsT: { t: number; rest: number }[] = [];
    let whole = 0;
    for (let i = 0; i < n; i++) {
      const half = ((bend[i] ? 0.25 : 0) + (bend[(i + 1) % n] ? 0.25 : 0)) * TICK, D0 = mid[i]! - node[i]!, D1 = node[i + 1]! - mid[i]!, least = stop[i]! >= 0 ? quick(D0, vn(i), 0) + quick(D1, 0, vn(i + 1)) + mk.dwell : quick(D0 + D1, vn(i), vn(i + 1));
      const t = sync ? Math.max(1, Math.ceil((least - half) / TICK - 0.02)) * TICK + half : least;
      legsT.push({ t, rest: 0 }); whole += t;
    }
    // The round has to be a whole number of headways. What is left over is spent standing at stations; which ones is chosen so that no two meet.
    const H = mk.headway, unit = sync ? TICK : 5, slack = Math.ceil(whole / H - 1e-9) * H - whole, at = legs.map((_, i) => i).filter((i) => stop[i]! >= 0);
    let best = -1, pick: { extra: number[]; shift: number } = { extra: [], shift: 0 };
    // With no way to keep them apart, one more vehicle and a longer round.
    for (const more of [0, H]) { if (best >= 6 || (more && !sync)) break; const short = slack + more, bits = short > 1e-6 ? Math.max(1, Math.round(short / unit)) : 0;
    for (let tries = 0; tries < 260 && best < 6.2; tries++) {
      if (more && !tries) best = -1;
      if ((tries & 15) === 15) yield;
      // Anything at first, then small changes to the best so far.
      const near = tries > 60 && tries & 3, extra = near ? pick.extra.slice() : legs.map(() => 0), one = () => at[Math.floor(this.r.next() * at.length)]!;
      if (near && bits) { let i = one(); for (let k = 0; k < 20 && extra[i]! < 1e-6; k++) i = one(); if (extra[i]! > 1e-6) { extra[i]! -= short / bits; extra[one()]! += short / bits; } } else for (let k = 0; k < bits; k++) extra[one()]! += short / bits;
      const shift = near && this.r.next() < 0.7 ? pick.shift : sync ? Math.floor(this.r.next() * (H / TICK)) * TICK : 0, mine: Pass[] = [];
      // Axis 0 crosses late in the cars' round and axis 1 early: see citytraffic.ts.
      let t = shift + (bend[0] ? (legs[0]!.d & 1 ? 0.55 : 0.05) : legs[0]!.d & 1 ? 0.8 : 0.3) * TICK; legs.forEach((l, i) => { mine.push({ node: l.x * 8192 + l.y, t: ((t % H) + H) % H, from: legs[(i + n - 1) % n]!.d, to: l.d, level: mode === 'tram' ? 0 : mode === 'rail' ? 1 : 2 }); t += legsT[i]!.t + extra[i]!; });
      const q = tightest(mine, this.passes, H); if (q > best) { best = q; pick = { extra, shift }; }
    } }
    let t = 0; const zero = sync ? pick.shift + (bend[0] ? (legs[0]!.d & 1 ? 0.55 : 0.05) : legs[0]!.d & 1 ? 0.8 : 0.3) * TICK : 0; if (mode === 'tram') this.spare = Math.min(this.spare, best);
    legs.forEach((l, i) => {
      const full = legsT[i]!.t + (pick.extra[i] ?? 0);
      this.passes.push({ node: l.x * 8192 + l.y, t: (((t + zero) % H) + H) % H, from: legs[(i + n - 1) % n]!.d, to: l.d, level: mode === 'tram' ? 0 : mode === 'rail' ? 1 : 2 });
      if (stop[i]! < 0) run(t, node[i]!, node[i + 1]!, vn(i), vn(i + 1), full);
      else {
        const a = run(t, node[i]!, mid[i]!, vn(i), 0, null), b = quick(node[i + 1]! - mid[i]!, 0, vn(i + 1)), dep = t + full - Math.max(b, 0.1);
        T.push(dep); S.push(mid[i]!); V.push(0); calls.push({ station: stop[i]!, dir: l.d, s: mid[i]!, arr: t + a, dep }); run(dep, mid[i]!, node[i + 1]!, 0, vn(i + 1), t + full - dep);
      }
      t += full;
    });
    return { path: new Float64Array(pts), length: len, T: new Float64Array(T), S: new Float64Array(S), V: new Float64Array(V), cycle: t, n: Math.round(t / H), headway: H, shift: -zero, calls };
  }
}
export const floorOf = (L: { world: boolean }, m: Mode) => (m !== 'express' && MAKES[m].floor > 20 && L.world ? 55.5 : MAKES[m].floor);

/** Rounds off the brows of hills for whatever hangs over them. */
function smooth(p: number[], R: number, floor: number) {
  const n = p.length / 5, h = Array.from({ length: n }, (_, i) => Math.hypot(p[i * 5]!, p[i * 5 + 1]!, p[i * 5 + 2]!));
  for (let pass = 0; pass < 6; pass++) { const w = h.slice(); for (let i = 0; i < n; i++) h[i] = w[i]! * 0.5 + (w[(i + n - 1) % n]! + w[(i + 1) % n]!) * 0.25; h[n - 1] = h[0] = (h[0]! + h[n - 1]!) / 2; }
  // Distances along are left as they were: a hand's breadth in a block is not worth doing the timetable again for.
  for (let i = 0; i < n; i++) { const k = Math.max(h[i]!, R + p[i * 5 + 4]! + floor - 0.8) / Math.hypot(p[i * 5]!, p[i * 5 + 1]!, p[i * 5 + 2]!); for (let j = 0; j < 3; j++) p[i * 5 + j]! *= k; }
}

interface Pass { node: number; t: number; from: Dir; to: Dir; level: number }
/** Whether two ways over a crossing touch. */
function meet(a: Pass, b: Pass): boolean {
  if (a.from === b.from || a.to === b.to) return true;
  const right = (p: Pass) => (p.to - p.from + 4) % 4 === 3, straight = (p: Pass) => p.to === p.from;
  return !(right(a) || right(b) || (straight(a) && straight(b) && (a.from + 2) % 4 === b.from));
}
/** The least time between two that cross each other's way at the same corner, seconds. */
function tightest(mine: Pass[], all: Pass[], H: number): number {
  let best = Infinity; const by = new Map<number, Pass[]>();
  const look = (a: Pass, b: Pass) => { if (a.level !== b.level || !meet(a, b)) return; const d = Math.abs(a.t - b.t) % H; best = Math.min(best, d, H - d); };
  for (const p of mine) { const l = by.get(p.node); if (l) { for (const q of l) look(p, q); l.push(p); } else by.set(p.node, [p]); }
  for (const q of all) for (const p of by.get(q.node) ?? []) look(p, q);
  return best;
}

// ------------------------------------------------------------------------------------------------ the clock

/** Seconds into its round that vehicle `k` of a line is. */
export const phase = (l: Line, k: number, time: number) => { const t = (time + l.shift + k * l.headway) % l.cycle; return t < 0 ? t + l.cycle : t; };
/** Last index with a[i] <= t. */
const seek = (a: ArrayLike<number>, t: number, n: number, step = 1, off = 0) => { let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m * step + off]! <= t) lo = m; else hi = m - 1; } return lo; };
/** How far round the course something is so many seconds in, and how fast it is going. */
export function whereAt(l: Line, t: number, out: { s: number; v: number }) {
  const i = Math.min(seek(l.T, t, l.T.length), l.T.length - 2), t0 = l.T[i]!, h = l.T[i + 1]! - t0, u = h > 1e-9 ? Math.min(1, (t - t0) / h) : 0, s0 = l.S[i]!, s1 = l.S[i + 1]!, m0 = l.V[i]! * h, m1 = l.V[i + 1]! * h, u2 = u * u, u3 = u2 * u;
  out.s = (2 * u3 - 3 * u2 + 1) * s0 + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * s1 + (u3 - u2) * m1;
  out.v = h > 1e-9 ? ((6 * u2 - 6 * u) * (s0 - s1) + (3 * u2 - 4 * u + 1) * m0 + (3 * u2 - 2 * u) * m1) / h : 0;
  return out;
}
/** The point so many metres round, planet axes. */
export function pointAt(l: Line, s: number, out: Vec3): Vec3 {
  const p = l.path, n = p.length / 5; s %= l.length; if (s < 0) s += l.length;
  const i = Math.min(seek(p, s, n, 5, 3), n - 2) * 5, u = (s - p[i + 3]!) / Math.max(1e-6, p[i + 8]! - p[i + 3]!);
  out[0] = p[i]! + (p[i + 5]! - p[i]!) * u; out[1] = p[i + 1]! + (p[i + 6]! - p[i + 1]!) * u; out[2] = p[i + 2]! + (p[i + 7]! - p[i + 2]!) * u;
  return out;
}
/** Distance of carriage `c` ahead of the middle of its train. */
export const carOff = (m: Make, c: number) => ((m.cars - 1) / 2 - c) * (m.long + m.gap);

/** What a vehicle is doing: standing at a call (`at`), how long it has stood and has left, and otherwise what is next. */
export interface Doing { call: number; standing: boolean; since: number; left: number }
export function doing(l: Line, t: number, out: Doing): Doing {
  const n = l.calls.length;
  for (let i = 0; i < n; i++) { const c = l.calls[i]!; if (t < c.dep) { out.call = i; out.standing = t >= c.arr; out.since = t - c.arr; out.left = out.standing ? c.dep - t : c.arr - t; return out; } }
  out.call = 0; out.standing = false; out.since = -1; out.left = l.cycle - t + l.calls[0]!.arr;
  return out;
}
/** How far open the doors are, 0 to 1. They wait for it to stop, and are shut before it moves. */
export const doorsAt = (d: Doing) => (d.standing ? Math.max(0, Math.min(1, (d.since - 0.6) / 0.9, (d.left - 1.6) / 0.9)) : 0);
/** Seconds until the next one opens its doors at a call, and which it is. */
export function nextAt(l: Line, call: number, time: number): { wait: number; k: number } {
  const c = l.calls[call]!; let best = Infinity, k = 0;
  for (let i = 0; i < l.n; i++) { const t = phase(l, i, time), w = t < c.dep - 3 ? Math.max(0, c.arr - t) : l.cycle - t + c.arr; if (w < best) { best = w; k = i; } }
  return { wait: best, k };
}

// ------------------------------------------------------------------------------------------------ on the ground

/** Room kept on the pavement and at the kerb, in a block's own metres. */
export interface Clear { x0: number; x1: number; z0: number; z1: number }
/** The block a platform stands in front of. */
export const besideOf = (s: Station, d: Dir): [number, number] => (d === 1 ? [s.street, s.at] : d === 3 ? [s.street - 1, s.at] : d === 0 ? [s.at, s.street - 1] : [s.at, s.street]);
/** Which bits of a block's edge are taken by stations. */
export function clearings(L: CityLayout, o: Pick<Block, 'face' | 'cx' | 'cy' | 'site' | 'lu' | 'lv'>): Clear[] | undefined {
  const own = netOf(L, o); if (own.face !== o.face) return undefined;
  let out: Clear[] | undefined;
  for (const n of L.world && nearLink(L, o) ? [own, ...linksOf(L, o)] : [own]) for (const s of n.stations) for (const d of s.dirs) {
    const [x, y] = besideOf(s, d); if (x !== o.cx || y !== o.cy) continue;
    // Edge of the block it is on: low x, high x, low z, high z.
    const m = MAKES[s.mode], w = roadHalf(s.street), h = s.mode === 'tram' ? m.plat.hz + 1.5 : s.mode === 'rail' ? 21 : s.mode === 'express' ? 14 : 9, deep = w + (s.mode === 'tram' ? 1.7 : Math.min(3.7, walkWidth(s.street))), hu = o.lu / 2, hv = o.lv / 2;
    (out ??= []).push(d === 1 ? { x0: -hu, x1: -hu + deep, z0: -h, z1: h } : d === 3 ? { x0: hu - deep, x1: hu, z0: -h, z1: h } : d === 0 ? { x0: -h, x1: h, z0: hv - deep, z1: hv } : { x0: -h, x1: h, z0: -hv, z1: -hv + deep });
  }
  return out;
}
export const inClear = (c: readonly Clear[] | undefined, x: number, z: number, pad = 0) => !!c && c.some((r) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad);
/** Whether trams have a piece of street to themselves. */
export function trammed(L: CityLayout, face: number, axis: 0 | 1, line: number, at: number): boolean {
  return roadHalf(line) < 8 && along(L, face, axis, line, at, 'tram');
}
/** Whether trains go by on their beams over a piece of street: there are legs in the middle of it. */
export const overhead = (L: CityLayout, face: number, axis: 0 | 1, line: number, at: number) => roadHalf(line) > 8 && along(L, face, axis, line, at, 'rail');
function along(L: CityLayout, face: number, axis: 0 | 1, line: number, at: number, mode: Mode): boolean {
  const b = axis ? L.brief(face, at, line) ?? L.brief(face, at, line - 1) : L.brief(face, line, at) ?? L.brief(face, line - 1, at); if (!b) return false;
  const n = netOf(L, axis ? { face, cx: at, cy: line, site: b.site } : { face, cx: line, cy: at, site: b.site }); return n.face === face && edgesOf(n, mode).has((line * 8192 + at) * 2 + axis);
}
const edges = new WeakMap<Net, Partial<Record<Mode, Set<number>>>>();
function edgesOf(n: Net, mode: Mode): Set<number> {
  let e = edges.get(n); if (!e) edges.set(n, (e = {}));
  let s = e[mode]; if (s) return s;
  e[mode] = s = new Set();
  for (const l of n.lines) if (l.mode === mode) for (let i = 0; i < l.grid.length; i += 2) {
    const x0 = l.grid[i]!, y0 = l.grid[i + 1]!, x1 = l.grid[(i + 2) % l.grid.length]!, y1 = l.grid[(i + 3) % l.grid.length]!;
    for (let a = Math.min(x0, x1); a < Math.max(x0, x1); a++) s.add((y0 * 8192 + a) * 2 + 1);
    for (let a = Math.min(y0, y1); a < Math.max(y0, y1); a++) s.add((x0 * 8192 + a) * 2);
  }
  return s;
}

// ------------------------------------------------------------------------------------------------ getting about

/** Where a station is on the grid, in blocks. */
export const gridOf = (s: Station): [number, number] => (s.axis ? [s.at + 0.5, s.street] : [s.street, s.at + 0.5]);
export interface Trip { rides: { line: number; from: number; to: number; stops: number }[]; /** Blocks on foot. */ walk: number }
/** How to get from one spot to another: at most one change. Null if walking is as quick. */
export function trip(n: Net, x0: number, y0: number, x1: number, y1: number, keen = 0.8): Trip | null {
  const far = (s: Station, x: number, y: number) => { const [a, b] = gridOf(s); return Math.abs(a - x) + Math.abs(b - y); }, direct = Math.abs(x1 - x0) + Math.abs(y1 - y0);
  let best: Trip | null = null, cost = direct * keen;
  /** Stops from one to another, whichever way is served. */
  const hops = (l: Line, a: number, b: number) => { let m = Infinity; const c = l.calls, N = c.length; for (let i = 0; i < N; i++) if (c[i]!.station === a) for (let j = 1; j < N; j++) if (c[(i + j) % N]!.station === b) { m = Math.min(m, j); break; } return m; };
  const near = (x: number, y: number) => n.stations.map((s) => ({ s, d: far(s, x, y) })).sort((a, b) => a.d - b.d).slice(0, 9), A = near(x0, y0), B = near(x1, y1);
  for (const a of A) for (const b of B) {
    if (a.s === b.s) continue;
    const w = a.d + b.d, l = n.lines[a.s.line]!;
    if (a.s.line === b.s.line) { const h = hops(l, a.s.id, b.s.id), c = w + 0.8 + h * 0.7; if (c < cost) { cost = c; best = { rides: [{ line: l.id, from: a.s.id, to: b.s.id, stops: h }], walk: w }; } continue; }
    const m = n.lines[b.s.line]!;
    for (const p of l.stops) for (const q of m.stops) { const P = n.stations[p]!, Q = n.stations[q]!, k = far(P, ...gridOf(Q)); if (k > 2.1 || p === a.s.id || q === b.s.id) continue; const h = hops(l, a.s.id, p), g = hops(m, q, b.s.id), c = w + k + 2 + (h + g) * 0.7; if (c < cost) { cost = c; best = { rides: [{ line: l.id, from: a.s.id, to: p, stops: h }, { line: m.id, from: q, to: b.s.id, stops: g }], walk: w + k }; } }
  }
  return best;
}
/** That in words. */
export const tripWords = (n: Net, t: Trip) => t.rides.map((r, i) => `${i ? 'then take' : 'Take'} the ${n.lines[r.line]!.name} from ${n.stations[r.from]!.name} to ${n.stations[r.to]!.name} (${r.stops} ${r.stops === 1 ? 'stop' : 'stops'})`).join(', ');
