import { Rng, hash32 } from '../core/rng';
import type { PeopleId } from './peoples';
import { PIERS, type Stead } from './steads';
import type { PlanetType } from './types';
import { inTo } from './solids';

/**
 * Where everything in a port town stands: patch metres, y over the sea, +Z out to sea. No drawing here. The strip from z -5 to 11, the whole
 * length of the front, is kept for work, whatever is built behind it; the piers run out from it where steads.ts says.
 */
export type PortStyle = 'gables' | 'stilts' | 'terraces' | 'works' | 'turf' | 'hulks' | 'shells';
export const PORT_STYLES: readonly PortStyle[] = ['gables', 'stilts', 'terraces', 'works', 'turf', 'hulks', 'shells'];
export type PadKind = 'stone' | 'planks' | 'concrete' | 'turf' | 'shingle' | 'shell';
/** A level piece of made ground. Where the hill is higher, it follows the hill. */
export interface Pad { x: number; z: number; r: number; hx: number; hz: number; y: number; kind: PadKind; /** A disc of radius `hx`. */ round?: boolean; /** On piles, with nothing under it. */ open?: boolean }
export type Use = 'house' | 'tavern' | 'office' | 'loft' | 'store' | 'shed';
export interface Bld { use: Use; x: number; z: number; r: number; w: number; d: number; /** To the eaves, and how many floors that is. */ h: number; floors: number; y: number; seed: number; /** Can be walked into. */ open: boolean }
export interface Spot { x: number; z: number; r: number }
/** Stairs or a ramp: from its foot, `run` metres along `r` and up. */
export interface Climb { x: number; z: number; r: number; w: number; y0: number; y1: number; run: number; steps: boolean }
export type Station = 'market' | 'loading' | 'nets' | 'yard';
export interface PortPlan {
  seed: number; style: PortStyle; /** Which way round it is: the lighthouse is on this side, the slip on the other. */ side: 1 | -1;
  pads: Pad[]; blds: Bld[]; climbs: Climb[]; station: Record<Station, Spot>; light: Spot & { h: number }; slip: Spot; gate: Spot; lamps: Spot[]; fire: Spot | null; masts: Spot[];
  /** Height to stand at: the made ground, or the hill where that is higher. */ level(x: number, z: number): number; /** The pad under a point, the highest. */ padAt(x: number, z: number): Pad | null;
}
export const DECK = PIERS.deck;
const H = 3.3;
/** Each people builds as it is used to; anybody else builds with what the place has. Ports of one world go through the list, so that no two near each other are alike. */
const LIKES: Partial<Record<PeopleId, readonly PortStyle[]>> = { veshi: ['stilts', 'shells'], korrum: ['works', 'gables'], ithiri: ['hulks', 'terraces'], tessar: ['terraces', 'gables'], nuumi: ['shells', 'stilts'], thessil: ['turf', 'stilts'], kyth: ['shells', 'hulks'], unowned: ['works', 'hulks'] };
const GROUND: Partial<Record<PlanetType, readonly PortStyle[]>> = { terran: ['gables', 'turf', 'terraces', 'hulks', 'stilts', 'works'], ocean: ['stilts', 'gables', 'hulks', 'shells', 'terraces', 'works', 'turf'], exotic: ['shells', 'stilts', 'hulks', 'terraces'], ice: ['turf', 'works', 'hulks', 'gables'], desert: ['terraces', 'hulks', 'works', 'gables'], molten: ['works', 'terraces', 'hulks'] };
export function styleOf(world: { seed: number; type: PlanetType }, s: Pick<Stead, 'nth' | 'people' | 'seed'>): PortStyle {
  const own = s.people && LIKES[s.people]; if (own) return own[s.seed % own.length]!;
  const l = GROUND[world.type] ?? PORT_STYLES; return l[(s.nth + hash32(world.seed, 0x5717) % l.length) % l.length]!;
}
export const inPad = (p: Pad, x: number, z: number, grow = 0): boolean => { if (p.round) return Math.hypot(x - p.x, z - p.z) < p.hx + grow; const [u, v] = inTo(p, x, z); return Math.abs(u) < p.hx + grow && Math.abs(v) < p.hz + grow; };

export function planPort(seed: number, style: PortStyle, ground: (x: number, z: number) => number): PortPlan {
  const r = new Rng(hash32(seed, 0xba7)), side = r.chance(0.5) ? 1 : -1, pads: Pad[] = [], blds: Bld[] = [], climbs: Climb[] = [], lamps: Spot[] = [], masts: Spot[] = []; let fire: Spot | null = null;
  const pad = (x: number, z: number, hx: number, hz: number, kind: PadKind, o: Partial<Pad> = {}) => { const p: Pad = { x, z, r: 0, hx, hz, y: DECK, kind, ...o }; pads.push(p); return p; };
  const padAt = (x: number, z: number) => { let b: Pad | null = null; for (const p of pads) if ((!b || p.y > b.y) && inPad(p, x, z)) b = p; return b; };
  const level = (x: number, z: number) => { const p = padAt(x, z), g = ground(x, z); return p ? Math.max(p.y, g + 0.07) : g; };
  const put = (use: Use, x: number, z: number, t: number, w: number, d: number, floors: number, o: Partial<Bld> = {}) => {
    let y = -9; for (const u of [-0.5, 0, 0.5]) for (const v of [-0.5, 0, 0.5]) { const c = Math.cos(t), s = Math.sin(t); y = Math.max(y, level(x + c * u * w + s * v * d, z - s * u * w + c * v * d)); }
    const b: Bld = { use, x, z, r: t, w, d, floors, h: floors * H, y: y + 0.12, seed: r.seed(), open: use !== 'house', ...o }; blds.push(b); return b;
  };
  const hits = (x: number, z: number, rad: number) => blds.some((b) => Math.hypot(b.x - x, b.z - z) < rad + Math.hypot(b.w, b.d) * 0.42);
  /** Houses shoulder to shoulder between two points on a line, leaving alone what is there and the lanes. */
  const row = (x0: number, x1: number, z: number, d: number, t: number, lanes: readonly number[], floors: () => number, w = () => r.range(5.6, 7.8)) => {
    let x = x0; while (x < x1 - 4) { const q = Math.min(w(), x1 - x), m = x + q / 2, l = lanes.find((a) => m + q / 2 > a - 1.9 && m - q / 2 < a + 1.9), b = blds.find((e) => Math.abs(e.z - z) < (e.d + d) / 2 - 0.3 && Math.abs(e.x - m) < (e.w + q) / 2 + 0.05); if (l !== undefined) { if (l - 1.9 - x > 4.6) put('house', (x + l - 1.9) / 2, z, t, l - 1.9 - x, d, floors()); x = l + 1.9; } else if (b) { const room = b.x - b.w / 2 - x; if (room > 4.4) put('house', x + room / 2, z, t, room, d, floors()); x = Math.max(x, b.x + b.w / 2) + 0.06; } else { put('house', m, z, t, q, d + r.range(-0.8, 0), floors()); x += q; } }
  };
  const s = side as number, quay = (kind: PadKind, open = false, hz = 8, z = 3) => pad(0, z, 76, hz, kind, { open });
  // The mole with the light on its end, and the apron of the slip, belong to every port.
  const mole = () => { const k: PadKind = style === 'stilts' ? 'planks' : style === 'shells' ? 'shell' : style === 'works' ? 'concrete' : 'stone'; pad(s * 79, 28, 4, 34, k, { open: style === 'stilts' }); pad(s * 79, 66, 9.5, 9.5, style === 'stilts' ? 'stone' : k, { round: true }); pad(-s * 84, -12, 9, 15, k === 'planks' ? 'planks' : k); };
  for (const x of PIERS.x) pad(x, (PIERS.from + PIERS.to) / 2, PIERS.half, (PIERS.to - PIERS.from) / 2, style === 'works' ? 'concrete' : style === 'shells' ? 'shell' : 'planks', { open: true });
  if (style === 'gables') {
    pad(0, -17.5, 76, 28.5, 'stone'); mole();
    put('tavern', -s * r.range(31, 36), -12.5, 0, 12, 10.5, 3); put('office', 7, -12, 0, 8.4, 9, 2); put('store', s * 35, -13, 0, 13, 11, 4); put('loft', s * 62, -12, 0, 10, 9.4, 3);
    row(-72, 72, -12, 9.4, 0, [-18, 20, s * 50], () => r.int(2, 4)); row(-66, 66, -34, 8.6, r.chance(0.5) ? 0 : Math.PI, [-30, 0, 32], () => r.int(2, 3));
  } else if (style === 'stilts') {
    quay('planks', true, 9, 2); mole(); const at = [-54, -19, 19, 54]; for (const x of at) pad(x, -25, 1.8, 20.5, 'planks', { open: true });
    const hut = (use: Use, x: number, z: number, t: number, w: number, d: number, f = 1) => { const c = Math.abs(Math.cos(t)) > 0.5; pad(x, z, (c ? w : d) / 2 + 1.1, (c ? d : w) / 2 + 1.1, 'planks', { open: true, y: DECK + (use === 'house' ? r.range(0, 0.35) : 0) }); return put(use, x, z, t, w, d, f); };
    hut('tavern', -s * 35, -12, 0, 12, 10); hut('office', 2, -11, 0, 8, 8); hut('store', s * 36, -12, 0, 12, 10); hut('loft', s * 65, -11.5, 0, 10, 9);
    for (const x of at) for (const e of [-1, 1]) for (const z of [-24, -34, -44]) if (r.chance(0.84) && Math.abs(x + e * 6.6) < 70) hut('house', x + e * r.range(6.4, 7.2), z + r.range(-1, 1), -e * Math.PI / 2, r.range(5.4, 6.6), r.range(5.6, 6.8), r.chance(0.25) ? 2 : 1);
    for (const x of [-23, 23, -s * 68]) hut('house', x, 14.5, Math.PI, 5.4, 5.2);
  } else if (style === 'terraces') {
    pad(0, -3, 76, 14, 'stone'); pad(0, -27, 62, 10.05, 'stone', { y: DECK + 3.6 }); pad(0, -46, 46, 9.05, 'stone', { y: DECK + 7.2 }); mole();
    const up = (x: number, z: number, y: number) => climbs.push({ x, z: z + 6, r: Math.PI, w: 2.6, y0: y, y1: y + 3.6, run: 6.1, steps: true }); up(-13, -17, DECK); up(13, -17, DECK); up(0, -37, DECK + 3.6);
    put('tavern', -s * 32, -12, 0, 12, 9, 1); put('office', 0, -12, 0, 8, 8.6, 1); put('store', s * 33, -12, 0, 13, 9, 1); put('loft', s * 58, -12, 0, 10, 8.6, 1); put('house', -s * 50, -12.5, 0, 9, 8, 1);
    row(-58, 58, -31, 8.4, 0, [0, -24, 27], () => r.int(1, 3), () => r.range(5.4, 9.5)); row(-42, 42, -50.5, 7.6, 0, [-16, 17], () => r.int(1, 2), () => r.range(5.4, 8.5));
  } else if (style === 'works') {
    pad(0, -19, 76, 30, 'concrete'); mole();
    put('store', s * 37, -14, 0, 15, 13, 2); put('tavern', -s * 29, -13, 0, 13, 9.6, 1); put('office', -s * 8, -12, 0, 8, 8, 2); put('loft', s * 61, -13, 0, 11, 10, 1);
    for (const x of [-s * 58, -s * 30, s * 2, s * 34, s * 62]) put('house', x, -35, 0, r.range(15, 20), r.range(18, 22), r.int(2, 3)); put('house', -s * 55, -14, 0, 14, 10, 3);
  } else if (style === 'turf') {
    pad(0, 1, 76, 10, 'stone'); pad(0, -30, 62, 22, 'turf'); mole(); fire = { x: 0, z: -25, r: 0 };
    put('tavern', 0, -44, 0, 13, 11, 1); put('store', s * 36, -14, 0, 12, 10, 1); put('office', -s * 34, -13.5, 0, 8.4, 9, 1); put('loft', s * 60, -14, 0, 10, 9, 1);
    for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.52 + Math.sign(i - 4) * 0.38, R = r.range(25, 29), x = Math.cos(a) * R * 1.28, z = -25 + Math.sin(a) * R * 0.86; if (i === 4 || z > -19 || hits(x, z, 5.5)) continue; put('house', x, z, Math.atan2(-x, -25 - z), r.range(6, 7.4), r.range(10, 13), 1); }
    for (const x of [-54, 54]) if (!hits(x, -33, 7)) put('house', x, -33, -Math.sign(x) * Math.PI / 2, 7, 11, 1); for (const x of [-20, -58]) if (!hits(x * s, -14, 5)) put('house', x * s, -14, 0, 7, 9, 1);
  } else if (style === 'hulks') {
    pad(0, -19, 76, 30, 'shingle'); quay('planks', true); mole();
    put('tavern', -s * 31, -15, s * 0.14, 12, 13, 1); put('office', 6, -13, -0.1, 8, 10, 1); put('store', s * 38, -15, -s * 0.12, 13, 13, 1); put('loft', s * 63, -14, 0, 10, 11, 1);
    for (let i = 0; i < 70 && blds.length < 17; i++) { const x = r.range(-66, 66), z = r.range(-41, -13); if (!hits(x, z, 6.4)) put('house', x, z, r.range(-1, 1) + (r.chance(0.5) ? Math.PI : 0), r.range(5.6, 7.4), r.range(9, 14), 1); }
    for (let i = 0; i < 60 && masts.length < 7; i++) { const x = r.range(-60, 60), z = r.range(-38, -7); if (!hits(x, z, 1.2) && masts.every((m) => Math.hypot(m.x - x, m.z - z) > 13)) masts.push({ x, z, r: r.range(0, 6.28) }); }
  } else {
    quay('shell', true); mole(); const discs = [[0, -18, 19], [-37, -19, 16.5], [37, -19, 16.5], [-65, -17, 13.5], [65, -17, 13.5], [-19, -43, 13], [20, -43, 13]] as const; for (const [x, z, R] of discs) pad(x, z, R, R, 'shell', { round: true, open: true, y: DECK + 0.02 });
    put('tavern', -s * 37, -18, 0, 12, 10, 1); put('office', 0, -14, 0, 8, 8, 2); put('store', s * 37, -18, 0, 12, 10, 1); put('loft', s * 65, -16, 0, 9, 8.6, 1);
    for (const [x, z, R] of discs) { const n = Math.round(R / 2.1); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + x, q = R - 4.2, u = x + Math.cos(a) * q, v = z + Math.sin(a) * q; if (v > -8.5 || hits(u, v, 3.7)) continue; const w = r.range(5, 6.6); put('house', u, v, Math.atan2(x - u, z - v), w, w, r.int(1, 3)); } }
  }
  put('shed', -s * 84, -17.5, 0, 13, 12, 1);
  // Down into the water, or up out of it.
  for (const x of PIERS.x) climbs.push({ x, z: PIERS.to + 6, r: Math.PI, w: 2.6, y0: -1.7, y1: DECK, run: 6.05, steps: true }); for (const x of [-16, 16]) climbs.push({ x, z: 17, r: Math.PI, w: 3, y0: -1.7, y1: DECK, run: 6.05, steps: true });
  // Somewhere to come in by: behind, at both ends, and for whoever has gone over the edge.
  const back = Math.min(...pads.map((p) => p.z - (p.round ? p.hx : p.hz))), down = (x: number, z: number, t: number, w: number) => { const p = padAt(x, z); if (!p) return; const y1 = level(x, z); let run = 3; for (; run < 40; run += 1) if (y1 - ground(x + Math.sin(t) * run, z + Math.cos(t) * run) < run * 0.3) break; if (y1 - ground(x + Math.sin(t) * run, z + Math.cos(t) * run) < 0.1) return; climbs.push({ x: x + Math.sin(t) * (run - 0.3), z: z + Math.cos(t) * (run - 0.3), r: t + Math.PI, w, y0: Math.max(-1.7, ground(x + Math.sin(t) * run, z + Math.cos(t) * run) - 0.05), y1, run, steps: false }); };
  let gx = 0, gz = back + 0.6; if (style === 'stilts') { gx = 19; gz = -45; } else if (style === 'shells') { gx = 20; gz = -55.4; } else if (style === 'works') gx = -s * 14; else if (style === 'turf') gx = -12; else if (style === 'gables') gx = -30;
  const clearX = (x: number, z: number) => { for (let k = 0; k < 30; k++) { const q = x + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 2; if (padAt(q, z) && !hits(q, z, 2.5)) return q; } return x; };
  gx = clearX(gx, gz); down(gx, gz, Math.PI, 5); for (const e of [-1, 1]) { if (style !== 'stilts') down(e * 46 + (style === 'terraces' ? e * 22 : 0), style === 'terraces' ? -16.4 : back + 0.6, Math.PI, 3.4); else down(e * 54, -45, Math.PI, 3); }
  const gate = { x: gx, z: gz + 1.4, r: Math.PI };
  const order = r.pick([['market', 'loading', 'nets', 'yard'], ['loading', 'market', 'yard', 'nets'], ['nets', 'loading', 'market', 'yard'], ['yard', 'market', 'loading', 'nets'], ['market', 'nets', 'loading', 'yard']] as const), slots = [-62, -23, 23, 62], station = {} as Record<Station, Spot>;
  order.forEach((k, i) => { station[k] = { x: slots[i]!, z: 3, r: 0 }; });
  for (const x of [-72, -54, -36, -12, 12, 36, 54, 72]) lamps.push({ x, z: 9.8, r: Math.PI }); for (const x of [-64, -42, -10, 14, 44, 66]) lamps.push({ x, z: -5.4, r: 0 });
  for (const x of PIERS.x) for (const z of [20, 48, 76, 94]) lamps.push({ x: x + (z % 8 ? 2.8 : -2.8), z, r: z % 8 ? -Math.PI / 2 : Math.PI / 2 });
  for (const z of [14, 34, 52]) lamps.push({ x: s * 79 - s * 3.5, z, r: s * Math.PI / 2 }); lamps.push({ x: gate.x + 3.6, z: gate.z, r: Math.PI });
  for (let i = 0; i < 40 && lamps.length < 46; i++) { const x = r.range(-60, 60), z = r.range(back + 3, -19); if (padAt(x, z) && !hits(x, z, 1.4) && lamps.every((l) => Math.hypot(l.x - x, l.z - z) > 11)) lamps.push({ x, z, r: r.range(0, 6.28) }); }
  return { seed, style, side, pads, blds, climbs, station, light: { x: s * 79, z: 67, r: s > 0 ? Math.PI : Math.PI, h: r.range(17, 21) }, slip: { x: -s * 84, z: 3, r: 0 }, gate, lamps, fire, masts, level, padAt };
}
/** Who can be walked in on, by use. */
export const find = (p: PortPlan, use: Use) => p.blds.find((b) => b.use === use)!;
