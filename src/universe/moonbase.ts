import { Rng, hash32 } from '../core/rng';
import type { Stead } from './steads';
import type { PlanetDef } from './types';

/**
 * Bases at work on worlds without weather: what each is for, and how it lies on the ground. Patch metres, y over the middle of the patch.
 * Angles are turns about up from +z, so that (sin a, cos a) is the way they point. No drawing here: that is render/steads/moonbase*.ts.
 */
export const PURPOSES = ['helium', 'driver', 'array', 'ice', 'garden', 'resort', 'listeners', 'breakers', 'gaol', 'flight', 'tube'] as const;
export type Purpose = (typeof PURPOSES)[number];
export type RoomKind = 'lobby' | 'canteen' | 'bunks' | 'green' | 'control' | 'shop' | 'knot' | 'court' | 'chapel' | 'cells' | 'still' | 'school' | 'lab';
export interface Door { x: number; z: number; /** Which way is out. */ a: number }
export interface RoomPlan {
  kind: RoomKind; x: number; z: number; /** Half sizes; the same for a drum, which is round. */ hx: number; hz: number; r: number; round: boolean; /** Of the walls. */ h: number;
  roof: 'glass' | 'shell'; /** Banked up with dust against the sun. */ bank: boolean; /** Share of the wall that is window. */ glass: number; /** Floor. */ y: number; doors: Door[];
}
export interface TubePlan { a: number; b: number; x0: number; z0: number; y0: number; x1: number; z1: number; y1: number }
/** A way in and out: two doors `LOCK.long` apart, and a slope to the ground outside. */
export interface LockPlan { room: number; x: number; z: number; a: number; y: number; /** How far the slope runs, and where it comes down. */ run: number; foot: number }
export interface PadPlan { x: number; z: number; R: number }
export interface BasePlan {
  purpose: Purpose; rooms: RoomPlan[]; tubes: TubePlan[]; locks: LockPlan[]; pads: PadPlan[];
  /** Where what it is all for stands, and which way round. */ mark: { x: number; z: number; r: number };
  /** Ways the rovers go out and come back by. */ rounds: [number, number][][]; crew: number;
}
export const LOCK = { long: 4.6, hx: 1.3, h: 2.5 } as const, TUBE = { hx: 1.25, h: 2.55 } as const, DOOR = { hx: 1.05, h: 2.2 } as const;
export interface PurposeDef {
  /** What it is, for a title; and the one line everybody there says about it. */ title: string; what: string;
  /** Seen from a long way up: colour of its lights, how they stand, and how far apart. */ light: readonly [number, number, number]; shape: 'line' | 'ring' | 'cross' | 'star' | 'grid' | 'twin' | 'arc';
  chief: string; trades: readonly string[];
}
export const PURPOSE: Record<Purpose, PurposeDef> = {
  helium: { title: 'Helium works', what: 'Two harvesters bake helium out of the dust, and have been round the field nine thousand times.', light: [1, 0.72, 0.3], shape: 'twin', chief: 'Works manager', trades: ['Harvester driver', 'Still hand', 'Dust chemist', 'Fitter'] },
  driver: { title: 'Mass driver', what: 'It throws ore into orbit off the end of a rail. Somebody up there has a net.', light: [0.45, 0.75, 1], shape: 'line', chief: 'Rail captain', trades: ['Coil winder', 'Loader', 'Aimer', 'Fitter'] },
  array: { title: 'Listening array', what: 'Nine dishes with one ear between them.', light: [1, 0.16, 0.1], shape: 'star', chief: 'Director', trades: ['Astronomer', 'Dish hand', 'Night clerk', 'Computer'] },
  ice: { title: 'Ice mine', what: 'They cut ice that was old before there were eyes, and sell it for drinks.', light: [0.6, 0.95, 1], shape: 'ring', chief: 'Shaft boss', trades: ['Cutter', 'Hoist hand', 'Melter', 'Ice grader'] },
  garden: { title: 'Dome farm', what: 'Three gardens under glass. There is a waiting list to do the weeding.', light: [1, 0.42, 0.85], shape: 'grid', chief: 'Head gardener', trades: ['Grower', 'Beekeeper', 'Water clerk', 'Cook’s buyer'] },
  resort: { title: 'Low-gravity resort', what: 'People come a very long way to weigh less.', light: [1, 0.3, 0.55], shape: 'ring', chief: 'Host', trades: ['Trainer', 'Lifeguard', 'Guest', 'Guest', 'Barkeeper'] },
  listeners: { title: 'House of listeners', what: 'They listen to the quiet. They say it is not finished.', light: [1, 0.86, 0.6], shape: 'cross', chief: 'Prior', trades: ['Listener', 'Listener', 'Bell keeper', 'Cellarer'] },
  breakers: { title: 'Shipbreakers’ yard', what: 'Old ships come down here in one piece.', light: [1, 0.5, 0.16], shape: 'line', chief: 'Yard master', trades: ['Burner', 'Crane driver', 'Sorter', 'Rigger'] },
  gaol: { title: 'Prison', what: 'The last guard went home eleven years ago. Nobody else has.', light: [0.95, 0.95, 0.8], shape: 'cross', chief: 'Elected governor', trades: ['Prisoner', 'Prisoner', 'Librarian', 'Forger, retired'] },
  flight: { title: 'Pilot school', what: 'The ground here is soft, and has been landed on from every angle.', light: [0.4, 1, 0.55], shape: 'arc', chief: 'Chief instructor', trades: ['Instructor', 'Cadet', 'Cadet', 'Cadet', 'Hopper mechanic'] },
  tube: { title: 'Lava tube town', what: 'A street under the rock, with one hole in the roof and the sky in it.', light: [1, 0.66, 0.36], shape: 'line', chief: 'Mayor', trades: ['Mason', 'Lamplighter', 'Mushroom grower', 'Cave warden'] },
};
/** What a base is for. The bases of one world take turns, so that no two near each other are alike until there have been eleven. */
export function purposeOf(d: Pick<PlanetDef, 'seed' | 'type'>, s: Pick<Stead, 'nth'>): Purpose {
  const r = new Rng(hash32(d.seed, 0x3b5e)), l: Purpose[] = [...PURPOSES]; for (let i = l.length - 1; i > 0; i--) { const j = r.int(0, i); [l[i], l[j]] = [l[j]!, l[i]!]; }
  // Ice is mined where there is some, and is the first thing anybody would think of there.
  if (d.type === 'ice') { const i = l.indexOf('ice'); [l[0], l[i]] = [l[i]!, l[0]!]; const j = l.indexOf('helium'); [l[10], l[j]] = [l[j]!, l[10]!]; } else { const j = l.indexOf('ice'); [l[10], l[j]] = [l[j]!, l[10]!]; }
  return l[s.nth % l.length]!;
}

type Ground = (x: number, z: number) => number;
const TAU = Math.PI * 2;
/** Draws up a plan as if the ground were flat, with +z towards the pads; `setDown` then finds every floor its height. */
class Draft {
  rooms: RoomPlan[] = []; joins: [number, number][] = []; outs: { room: number; a: number }[] = []; pads: PadPlan[] = []; mark = { x: 0, z: 0, r: 0 }; rounds: [number, number][][] = [];
  drum(kind: RoomKind, x: number, z: number, R: number, o: Partial<RoomPlan> = {}) { this.rooms.push({ kind, x, z, hx: R, hz: R, r: 0, round: true, h: 2.9, roof: 'shell', bank: false, glass: 0.3, y: 0, doors: [], ...o }); return this.rooms.length - 1; }
  hall(kind: RoomKind, x: number, z: number, hx: number, hz: number, r = 0, o: Partial<RoomPlan> = {}) { this.rooms.push({ kind, x, z, hx, hz, r, round: false, h: 3.1, roof: 'shell', bank: false, glass: 0.35, y: 0, doors: [], ...o }); return this.rooms.length - 1; }
  join(...l: number[]) { for (let i = 1; i < l.length; i++) this.joins.push([l[i - 1]!, l[i]!]); }
  lock(room: number, a: number) { this.outs.push({ room, a }); }
}
const local = (q: RoomPlan, x: number, z: number): [number, number] => { const c = Math.cos(q.r), s = Math.sin(q.r), a = x - q.x, b = z - q.z; return [c * a - s * b, s * a + c * b]; };
const world = (q: RoomPlan, u: number, v: number): [number, number] => { const c = Math.cos(q.r), s = Math.sin(q.r); return [q.x + c * u + s * v, q.z - s * u + c * v]; };
/** Where a straight passage to somewhere else goes through a room's wall: out of a drum towards it, out of a hall square to the side. */
export function wayOut(q: RoomPlan, x: number, z: number): Door {
  if (q.round) { const a = Math.atan2(x - q.x, z - q.z); return { x: q.x + Math.sin(a) * q.hx, z: q.z + Math.cos(a) * q.hz, a }; }
  const [u, v] = local(q, x, z), side = Math.abs(u) > q.hx && Math.abs(v) <= q.hz - 1.3, [pu, pv, t] = side ? [Math.sign(u) * q.hx, v, Math.sign(u) * (Math.PI / 2)] : [Math.max(-q.hx + 1.4, Math.min(q.hx - 1.4, u)), Math.sign(v || 1) * q.hz, v >= 0 ? 0 : Math.PI], [wx, wz] = world(q, pu, pv); return { x: wx, z: wz, a: q.r + t };
}
const DRAW: Record<Purpose, (D: Draft, r: Rng) => void> = {
  // A street of plain boxes along the edge of the field.
  helium(D, r) {
    const a = D.hall('lobby', -30, 0, 5, 4.2), b = D.hall('canteen', -12, 0, 6.4, 5, 0, { glass: 0.6 }), k = D.drum('knot', 4, 0, 3), c = D.hall('still', 21, 0, 8, 5.4, 0, { h: 4.4 }), d = D.drum('bunks', 4, 18, 6.6, { bank: true }), e = D.drum('control', 4, -17, 5.4, { glass: 1, roof: 'glass' }), g = D.drum('green', -12, 17, 5.4, { roof: 'glass' });
    D.join(a, b, k, c); D.join(d, k, e); D.join(b, g); D.lock(a, -Math.PI / 2); D.lock(e, Math.PI); D.lock(c, Math.PI / 2); D.pads.push({ x: -62, z: 34, R: 11 }, { x: -70, z: 2, R: 9 }); D.mark = { x: 8, z: -78, r: 0 };
    D.rounds.push([[-44, -12], [-60, -40], [-30, -120], [50, -132], [110, -96], [70, -38], [20, -34], [-40, -26]]); void r;
  },
  // Everything in one line beside the rail, like a station that only has one train.
  driver(D) {
    const a = D.drum('lobby', -46, 6, 5), b = D.hall('bunks', -26, 6, 8, 4.4, 0, { bank: true }), k = D.drum('knot', -9, 6, 2.9), c = D.hall('canteen', 9, 6, 7, 4.8, 0, { glass: 0.7 }), e = D.drum('control', 30, 6, 6.2, { glass: 1, roof: 'glass' }), s = D.hall('shop', -9, 24, 6, 5), g = D.drum('green', 9, 24, 4.8, { roof: 'glass' });
    D.join(a, b, k, c, e); D.join(k, s); D.join(c, g); D.lock(a, Math.PI); D.lock(e, Math.PI / 2); D.lock(s, 0); D.pads.push({ x: -50, z: 50, R: 11 }, { x: -18, z: 60, R: 9 }, { x: 50, z: 44, R: 9 }); D.mark = { x: 0, z: -22, r: Math.PI / 2 }; D.rounds.push([[-20, 42], [-80, 36], [-140, 10], [-136, -24], [-100, 14], [-62, 20]]);
  },
  // Three arms, as the dishes have; the light kept low, and red.
  array(D) {
    const c = D.drum('control', 0, 0, 7.4, { glass: 1, roof: 'glass' }), arm = (i: number, d: number): [number, number] => [Math.sin(i * (TAU / 3)) * d, Math.cos(i * (TAU / 3)) * d], a = D.drum('lobby', ...arm(0, 21), 4.6), b = D.drum('canteen', ...arm(1, 21), 6, { glass: 0.6, roof: 'glass' }), e = D.drum('bunks', ...arm(2, 21), 6.2, { bank: true }), l = D.drum('lab', ...arm(1, 38), 4.6), g = D.drum('green', ...arm(2, 38), 4.6, { roof: 'glass' });
    D.join(c, a); D.join(c, b, l); D.join(c, e, g); D.lock(a, 0); D.lock(l, TAU / 3); D.lock(g, (2 * TAU) / 3); D.pads.push({ x: 34, z: 56, R: 11 }); D.mark = { x: 0, z: 0, r: Math.PI / 3 }; D.rounds.push([[10, 40], [60, 50], [118, 0], [96, -76], [20, -112], [-76, -92], [-112, -6], [-66, 50]]);
  },
  // Round the hole.
  ice(D) {
    const n: number[] = [], at = (i: number, d = 25): [number, number] => [Math.sin((i * TAU) / 5) * d, Math.cos((i * TAU) / 5) * d]; n.push(D.drum('lobby', ...at(0), 5)); n.push(D.drum('canteen', ...at(1), 6.4, { glass: 0.6 })); n.push(D.drum('bunks', ...at(2), 6.4, { bank: true })); n.push(D.drum('control', ...at(3), 5.4, { glass: 1, roof: 'glass' })); n.push(D.drum('still', ...at(4), 6, { h: 3.8 })); const g = D.drum('green', Math.sin(TAU / 5) * 43, Math.cos(TAU / 5) * 43, 4.8, { roof: 'glass' });
    D.join(...n, n[0]!); D.join(n[1]!, g); D.lock(n[0]!, 0); D.lock(n[0]!, Math.PI); D.lock(n[3]!, (3 * TAU) / 5); D.pads.push({ x: -34, z: 60, R: 11 }, { x: 46, z: 58, R: 9 }); D.mark = { x: 0, z: 0, r: 0 }; D.rounds.push([[14, 46], [90, 60], [128, -20], [80, -96], [-10, -110], [-90, -60], [-76, 30]]);
  },
  // Three great panes of glass leaning together.
  garden(D) {
    const a = D.drum('green', 0, -16, 15, { roof: 'glass', h: 2.3, glass: 1 }), b = D.drum('green', 32, 8, 11.5, { roof: 'glass', h: 2.3, glass: 1 }), c = D.drum('canteen', -4, 20, 8.6, { roof: 'glass', h: 2.5, glass: 1 }), l = D.drum('lobby', -4, 42, 4.6), d = D.drum('bunks', -30, 2, 6.6, { bank: true }), e = D.drum('control', 24, 32, 4.8, { glass: 1 });
    D.join(a, b); D.join(a, c, l); D.join(a, d); D.join(b, e); D.lock(l, 0); D.lock(d, -Math.PI / 2); D.lock(b, Math.PI / 2); D.pads.push({ x: -36, z: 54, R: 11 }); D.mark = { x: -14, z: -62, r: 0 }; D.rounds.push([[20, 62], [70, 50], [86, -10], [60, -64], [0, -80], [-60, -58], [-66, 10], [-30, 74]]);
  },
  // One enormous room to bounce in, and everything else holding on to the edge of it.
  resort(D) {
    const a = D.drum('court', 0, -10, 19, { roof: 'glass', h: 3.4, glass: 0.8 }), l = D.drum('lobby', 0, 27, 6, { glass: 0.6, roof: 'glass' }), b = D.drum('canteen', -32, 8, 7.4, { roof: 'glass', glass: 1 }), d = D.hall('bunks', 33, -10, 6, 8.6, 0, { glass: 0.6 }), g = D.drum('green', -32, 30, 5, { roof: 'glass' }), e = D.drum('control', 33, 14, 4.6, { glass: 1 });
    D.join(a, l); D.join(a, b, g); D.join(a, d); D.join(d, e); D.lock(l, 0); D.lock(e, Math.PI / 2); D.pads.push({ x: 40, z: 50, R: 12 }, { x: 68, z: 36, R: 9 }); D.mark = { x: 0, z: -4, r: 0 }; D.rounds.push([[14, 50], [-30, 76], [-96, 40], [-104, -40], [-40, -100], [50, -102], [106, -30], [84, 20]]);
  },
  // A cloister: four sides, a corner at each corner, and nothing in the middle but the thing they listen with.
  listeners(D) {
    const S = 21, k = ([[1, 1], [1, -1], [-1, -1], [-1, 1]] as const).map(([x, z]) => D.drum('knot', x * S, z * S, 3.2)), n = D.hall('chapel', 0, S, 9, 4, 0, { h: 5, glass: 0.5 }), e = D.hall('bunks', S, 0, 4, 9, 0, { bank: false, glass: 0.2 }), s = D.hall('canteen', 0, -S, 9, 4), w = D.hall('green', -S, 0, 4, 9, 0, { roof: 'glass', glass: 0.8 }), l = D.drum('lobby', S + 16, S, 4.8), c = D.drum('control', -S - 16, -S, 4.8, { glass: 1, roof: 'glass' });
    D.join(k[3]!, n, k[0]!, e, k[1]!, s, k[2]!, w, k[3]!); D.join(k[0]!, l); D.join(k[2]!, c); D.lock(l, 0); D.lock(s, 0); D.lock(c, -Math.PI / 2); D.pads.push({ x: 52, z: 54, R: 10 }); D.mark = { x: 0, z: 0, r: 0 }; D.rounds.push([[40, 42], [-10, 62], [-70, 44], [-88, -20], [-50, -80], [40, -84], [86, -30], [70, 30]]);
  },
  // One big shed by the slip, and the rest grown on to it.
  breakers(D) {
    const a = D.hall('shop', 0, 14, 10, 6.4, 0, { h: 4.6, glass: 0.5 }), l = D.drum('lobby', -22, 14, 4.8), k = D.drum('knot', 0, 31, 3), b = D.hall('canteen', 0, 46, 6.4, 4.8, 0, { glass: 0.5 }), d = D.hall('bunks', -20, 31, 8, 3.8, 0), g = D.drum('green', 17, 31, 4.8, { roof: 'glass' }), c = D.drum('control', 23, 14, 5, { glass: 1, roof: 'glass' });
    D.join(l, a, c); D.join(a, k, b); D.join(d, k, g); D.lock(l, -Math.PI / 2); D.lock(c, Math.PI); D.lock(b, 0); D.pads.push({ x: -50, z: 52, R: 12 }, { x: 46, z: 56, R: 9 }); D.mark = { x: 0, z: -42, r: 0 }; D.rounds.push([[-44, 20], [-70, -10], [-64, -70], [0, -104], [70, -84], [72, -10], [48, 30]]);
  },
  // Three wings and a middle from which to watch all of them, in which there is now a billiard table.
  gaol(D) {
    const c = D.drum('canteen', 0, 0, 8, { glass: 0.5, roof: 'glass', h: 3.6 }), w = [Math.PI / 2, Math.PI, -Math.PI / 2].map((a) => D.hall('cells', Math.sin(a) * 23, Math.cos(a) * 23, 3.8, 9, a)), l = D.drum('lobby', 0, 22, 5), k = D.drum('control', 0, -44, 5, { glass: 1, roof: 'glass' }), g = D.drum('green', -42, 0, 5.2, { roof: 'glass' }), s = D.drum('shop', 42, 0, 5.2);
    D.join(c, l); for (const q of w) D.join(c, q); D.join(w[1]!, k); D.join(w[2]!, g); D.join(w[0]!, s); D.lock(l, 0); D.lock(k, Math.PI); D.lock(g, -Math.PI / 2); D.pads.push({ x: 34, z: 54, R: 10 }); D.mark = { x: -22, z: 34, r: 0 }; D.rounds.push([[10, 48], [-60, 50], [-84, 0], [-60, -70], [30, -84], [84, -20], [70, 44]]);
  },
  // A short line of huts and a great deal of landing pad.
  flight(D) {
    const t = D.drum('control', 0, 0, 7, { glass: 1, roof: 'glass', h: 3.3 }), l = D.drum('lobby', 0, 20, 5), s = D.hall('school', -20, 0, 6.6, 5, 0, { glass: 0.6 }), b = D.hall('bunks', 21, 0, 7, 4.4, 0, { bank: true }), d = D.drum('canteen', -20, 21, 6.4, { glass: 0.7, roof: 'glass' }), g = D.drum('green', 21, 18, 4.6, { roof: 'glass' });
    D.join(t, l); D.join(t, s); D.join(t, b); D.join(s, d); D.join(b, g); D.lock(l, 0); D.lock(t, Math.PI); D.lock(s, -Math.PI / 2); D.pads.push({ x: 0, z: -44, R: 11 }, { x: 32, z: -46, R: 9 }, { x: -32, z: -46, R: 9 }, { x: 62, z: -28, R: 9 }, { x: -62, z: -28, R: 9 }); D.mark = { x: 0, z: -46, r: 0 }; D.rounds.push([[22, 44], [-30, 60], [-92, 30], [-98, -50], [-30, -92], [50, -92], [100, -30], [70, 30]]);
  },
  // A street. Over it goes half a hill, with a hole in the middle of it.
  tube(D) {
    const l = D.drum('lobby', 0, 52, 4.8), a = D.drum('canteen', -1, 31, 7, { glass: 0.9, roof: 'glass' }), g = D.drum('green', 1, 5, 9, { roof: 'glass', glass: 1, h: 2.4 }), b = D.drum('bunks', -2, -21, 7, {}), c = D.drum('control', 0, -43, 5.4, { glass: 1 }), s = D.drum('shop', 17, 5, 4.2), k = D.drum('chapel', -15.5, 5, 4.2); D.join(l, a, g, b, c); D.join(g, s); D.join(g, k);
    D.lock(l, 0); D.lock(c, Math.PI); D.lock(a, Math.PI / 2); D.pads.push({ x: -34, z: 76, R: 11 }, { x: 36, z: 82, R: 9 }); D.mark = { x: 0, z: 5, r: 0 }; D.rounds.push([[10, 76], [60, 60], [84, 0], [60, -74], [0, -92], [-60, -70], [-82, 0], [-54, 56]]);
  },
};
export const floorUnder = (q: RoomPlan, g: Ground): [number, number] => { let lo = 1e9, hi = -1e9; const n = Math.max(4, Math.ceil(Math.max(q.hx, q.hz) / 1.5)); for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const u = (i / n) * 2 - 1, v = (j / n) * 2 - 1; if (q.round && Math.hypot(u, v) > 1.1) continue; const h = g(...world(q, u * q.hx, v * q.hz)); lo = Math.min(lo, h); hi = Math.max(hi, h); } return [lo, hi]; };

export function planBase(purpose: Purpose, seed: number, ground: Ground): BasePlan {
  const r = new Rng(hash32(seed, 0xba5e)), D = new Draft(); DRAW[purpose](D, r);
  // The left-handed half of them, so that two of a sort are not the same walk.
  if (r.chance(0.5)) { const flip = (a: number) => -a; for (const q of D.rooms) { q.x = -q.x; q.r = flip(q.r); } for (const o of D.outs) o.a = flip(o.a); for (const p of D.pads) p.x = -p.x; D.mark.x = -D.mark.x; if (purpose !== 'driver') D.mark.r = -D.mark.r; for (const w of D.rounds) for (const p of w) p[0] = -p[0]; }
  for (const w of D.rounds) for (const p of w) { p[0] += r.range(-6, 6); p[1] += r.range(-6, 6); }
  const { rooms } = D; for (const q of rooms) q.y = floorUnder(q, ground)[1] + 0.5;
  const ends = D.joins.map(([a, b]) => { const A = rooms[a]!, B = rooms[b]!, p = A.round ? null : wayOut(A, B.x, B.z), q = wayOut(B, p?.x ?? A.x, p?.z ?? A.z); return { a, b, p: p ?? wayOut(A, B.round ? B.x : q.x, B.round ? B.z : q.z), q }; });
  // Floors come up until no passage has a hill in it, and nobody has to climb more than one in five.
  for (let turn = 0; turn < 24; turn++) {
    let still = true;
    for (const e of ends) {
      const A = rooms[e.a]!, B = rooms[e.b]!, long = Math.hypot(e.q.x - e.p.x, e.q.z - e.p.z) || 1; let up = 0; for (let i = 0; i <= 12; i++) { const t = i / 12; up = Math.max(up, ground(e.p.x + (e.q.x - e.p.x) * t, e.p.z + (e.q.z - e.p.z) * t) + 0.45 - (A.y + (B.y - A.y) * t)); }
      if (up > 0.01) { A.y += up; B.y += up; still = false; }
      const steep = Math.abs(A.y - B.y) / long - 0.2; if (steep > 0.005) { (A.y < B.y ? A : B).y += steep * long; still = false; }
    }
    if (still) break;
  }
  const tubes = ends.map((e): TubePlan => { rooms[e.a]!.doors.push(e.p); rooms[e.b]!.doors.push(e.q); return { a: e.a, b: e.b, x0: e.p.x, z0: e.p.z, y0: rooms[e.a]!.y, x1: e.q.x, z1: e.q.z, y1: rooms[e.b]!.y }; });
  const locks = D.outs.map(({ room, a }): LockPlan => { const q = rooms[room]!, d = wayOut(q, q.x + Math.sin(a) * 90, q.z + Math.cos(a) * 90); q.doors.push(d); const at = (n: number) => ground(d.x + Math.sin(d.a) * (LOCK.long + n), d.z + Math.cos(d.a) * (LOCK.long + n)); let run = 1.6; while (run < 16 && Math.abs(q.y - at(run)) > run * 0.42) run += 0.5; return { room, x: d.x, z: d.z, a: d.a, y: q.y, run, foot: at(run) }; });
  return { purpose, rooms, tubes, locks, pads: D.pads, mark: D.mark, rounds: D.rounds, crew: Math.min(24, r.int(13, 17) + (purpose === 'resort' || purpose === 'gaol' || purpose === 'tube' ? 5 : purpose === 'listeners' ? 0 : 2)) };
}
/** Which room somebody is in, or -1. Patch metres. */
export function roomAt(P: BasePlan, x: number, z: number, y?: number): number { return P.rooms.findIndex((q) => { const [u, v] = local(q, x, z); return (q.round ? Math.hypot(u, v) < q.hx : Math.abs(u) < q.hx && Math.abs(v) < q.hz) && (y === undefined || (y > q.y - 0.6 && y < q.y + q.h + (q.roof === 'glass' ? q.hx * 0.62 : 0.6))); }); }
/** Whether there is a roof and air over a spot: a room, a passage or the inner half of a lock. */
export function aired(P: BasePlan, x: number, z: number, y?: number): boolean {
  if (roomAt(P, x, z, y) >= 0) return true;
  for (const t of P.tubes) { const dx = t.x1 - t.x0, dz = t.z1 - t.z0, l = Math.hypot(dx, dz) || 1, k = ((x - t.x0) * dx + (z - t.z0) * dz) / l / l; if (k > -0.05 && k < 1.05 && Math.abs((x - t.x0) * dz - (z - t.z0) * dx) / l < TUBE.hx && (y === undefined || Math.abs(y - t.y0 - (t.y1 - t.y0) * k) < 2)) return true; }
  for (const L of P.locks) { const s = Math.sin(L.a), c = Math.cos(L.a), v = (x - L.x) * s + (z - L.z) * c, u = (x - L.x) * c - (z - L.z) * s; if (v > -0.1 && v < LOCK.long * 0.5 && Math.abs(u) < LOCK.hx && (y === undefined || Math.abs(y - L.y) < 2)) return true; }
  return false;
}
/** Spots round the inside of a wall `inset` from it, `step` apart, looking in, and keeping clear of the doors. Patch metres. */
export function alongWall(q: RoomPlan, step: number, inset: number, clear = 1.9): { x: number; z: number; r: number }[] {
  const out: { x: number; z: number; r: number }[] = [], put = (x: number, z: number, r: number) => { if (q.doors.every((d) => Math.hypot(d.x - x, d.z - z) > clear + inset * 0.6)) out.push({ x, z, r }); };
  if (q.round) { const R = q.hx - inset, n = Math.floor((TAU * R) / step); for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.13; put(q.x + Math.sin(a) * R, q.z + Math.cos(a) * R, a + Math.PI); } return out; }
  for (const [s, along, off, t] of [[1, q.hx, q.hz, Math.PI], [-1, q.hx, q.hz, 0], [1, q.hz, q.hx, -Math.PI / 2], [-1, q.hz, q.hx, Math.PI / 2]] as const) { const side = off === q.hz && (t === 0 || t === Math.PI), n = Math.floor((along * 2 - 1.6) / step); for (let i = 0; i < n; i++) { const e = (i - (n - 1) / 2) * step, [x, z] = side ? world(q, e, s * (off - inset)) : world(q, s * (off - inset), e); put(x, z, q.r + t); } }
  return out;
}
/** Places one can walk between, by index, through the doors and locks: for folk.ts. Rooms first, in their own order; then two per passage; then three per lock, going out. */
export function lanes(P: BasePlan): { at: { x: number; z: number }[]; to: number[][] } {
  const at: { x: number; z: number }[] = P.rooms.map((q) => ({ x: q.x, z: q.z })), to: number[][] = P.rooms.map(() => []), tie = (a: number, b: number) => { to[a]!.push(b); to[b]!.push(a); }, add = (x: number, z: number) => { at.push({ x, z }); to.push([]); return at.length - 1; };
  for (const t of P.tubes) { const a = add(t.x0, t.z0), b = add(t.x1, t.z1); tie(t.a, a); tie(a, b); tie(b, t.b); }
  const feet: number[] = []; for (const L of P.locks) { const s = Math.sin(L.a), c = Math.cos(L.a), p = (n: number) => add(L.x + s * n, L.z + c * n), a = p(-0.9), b = p(LOCK.long / 2), d = p(LOCK.long + L.run + 0.6); tie(L.room, a); tie(a, b); tie(b, d); feet.push(d); }
  // Round the outside from lock to lock there is nothing in particular in the way, so nobody is told there is a path.
  void feet; return { at, to };
}
