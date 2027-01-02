import { TAU } from '../../../core/math';

/**
 * Merriweather, laid out flat: a street rolled up into a hoop. `s` is metres along the street, `y` up off the floor, `z` across it
 * from the great clock (which is also the window) to the back wall. The street goes round, so `s` does too.
 */
export const R = 25, ROUND = TAU * R, STEP = ROUND / 8, GLASS = -9, BACK = 11, HALF = 7.5, TALL = 3.3;
export const ROOMS = ['dock', 'canteen', 'barber', 'growing', 'engine', 'radio', 'cabin', 'steps'] as const;
export type RoomId = (typeof ROOMS)[number];
export const roomS = (r: RoomId) => ROOMS.indexOf(r) * STEP;
export const wrap = (s: number) => ((s % ROUND) + ROUND) % ROUND;
/** The short way round from one place to another. */
export const way = (a: number, b: number) => { const d = wrap(b - a); return d > ROUND / 2 ? d - ROUND : d; };
export const roomAt = (s: number): { room: RoomId; u: number } => { const k = Math.round(wrap(s) / STEP) % 8; return { room: ROOMS[k]!, u: way(k * STEP, s) }; };

export interface P { x: number; y: number; z: number }
export const toRound = (s: number, y: number, z: number, out: P): P => { const a = s / R, r = R - y; out.x = r * Math.sin(a); out.y = -r * Math.cos(a); out.z = z; return out; };
/** Back to flat: `x` is `s`, 0 to all the way round. */
export const toFlat = (p: P, out: P): P => { const x = p.x, y = p.y, z = p.z; out.x = wrap(Math.atan2(x, -y) * R); out.y = R - Math.hypot(x, y); out.z = z; return out; };

/** Where the gallery by the clock is, and the two flights up to it. */
export const LOFT = { h: 7.6, u0: 5.2, u1: 12.6, z0: -8.5, z1: -3.9 }, STAIR = { u0: -9.2, u1: 5.2, z0: -8.5, z1: -6.7 };
/** How high the stair is at `u` metres along from the middle of its section, or -1 where there is none. */
export const stairAt = (u: number, z: number) => (z < STAIR.z0 - 0.2 || z > STAIR.z1 ? -1 : u < STAIR.u0 || u > STAIR.u1 ? -1 : ((u - STAIR.u0) / (STAIR.u1 - STAIR.u0)) * LOFT.h);
export const inLoft = (u: number, z: number) => u >= LOFT.u0 && u <= LOFT.u1 && z >= LOFT.z0 - 0.4 && z <= LOFT.z1;

/** A solid box, flat. `top` can be stood on; `see` does not stop a camera. */
export interface Box { s: number; z: number; w: number; d: number; y0: number; y1: number; see?: boolean; door?: true }
/** Something to sit or stand or work at. `f` is which way they face: 0 along the street, a quarter turn towards the back wall. */
export interface Spot { room: RoomId; u: number; z: number; f: number; y?: number; via?: readonly (readonly [number, number])[] }
const Q = Math.PI / 2;
export const SPOTS = {
  dockBench: { room: 'dock', u: -4.2, z: 1.15, f: -Q, via: [[-4.2, -0.8]] }, dockWindow: { room: 'dock', u: 4.6, z: -7.4, f: -Q }, dockBoard: { room: 'dock', u: 3.4, z: 9.1, f: Q, via: [[0.6, -1.0], [0.8, 4.4]] },
  oven: { room: 'canteen', u: -4.4, z: 8.2, f: Q, via: [[-1.2, 6.9]] }, cake: { room: 'canteen', u: -1.6, z: 6.9, f: Q, via: [[-0.4, 4.6]] }, churn: { room: 'canteen', u: 3.4, z: 7.3, f: -Q, via: [[1.0, 6.9], [0.6, 4.6]] },
  chair: { room: 'barber', u: 0, z: 6.1, f: -Q, via: [[1.6, 4.4]] }, snip: { room: 'barber', u: -0.75, z: 6.75, f: -0.6, via: [[-1.9, 5.2]] }, sweep: { room: 'barber', u: 2.6, z: 4.6, f: 2.6 },
  pots: { room: 'growing', u: -3.3, z: 6.4, f: Q, via: [[-0.3, 5.4]] }, bench: { room: 'growing', u: 3.2, z: 7.2, f: Q, via: [[0.4, 6.2]] }, tap: { room: 'growing', u: 5.6, z: 9.4, f: Q, via: [[0.8, 5.6]] },
  desk: { room: 'engine', u: -5.0, z: 4.2, f: -Q }, alarm: { room: 'engine', u: 5.2, z: 1.5, f: -Q, via: [[2.2, 2.4]] }, pump: { room: 'engine', u: -3.9, z: 7.6, f: Q, via: [[-3.4, 3.2]] }, engineDoor: { room: 'engine', u: 0, z: -1.2, f: Q },
  set: { room: 'radio', u: -2.6, z: 7.6, f: Q, via: [[-0.4, 4.4]] }, askJuno: { room: 'radio', u: -0.6, z: 5.2, f: 2.3 }, drawer: { room: 'radio', u: 2.8, z: 7.6, f: Q, via: [[0.4, 5.0]] },
  ladder: { room: 'cabin', u: 4.4, z: 8.4, f: Q, via: [[3.4, 4.6]] }, p1: { room: 'cabin', u: -2.7, z: 5.0, f: 0.4 }, p2: { room: 'cabin', u: -2.9, z: 6.9, f: 0 }, p3: { room: 'cabin', u: -1.6, z: 8.6, f: -0.7, via: [[-3.0, 6.0]] }, p4: { room: 'cabin', u: 1.1, z: 8.9, f: -Q, via: [[3.2, 6.0]] }, p5: { room: 'cabin', u: 2.7, z: 7.2, f: Math.PI, via: [[3.2, 5.0]] }, p6: { room: 'cabin', u: 3.6, z: 5.2, f: 2.8 }, p7: { room: 'cabin', u: 4.9, z: 3.2, f: 2.6 }, p8: { room: 'cabin', u: -4.9, z: 3.4, f: 0.5 }, p9: { room: 'cabin', u: -4.9, z: 6.2, f: 0.1, via: [[-3.2, 4.4]] },
  door: { room: 'cabin', u: 0, z: 1.9, f: Q }, meet: { room: 'cabin', u: -1.9, z: 5.75, f: 2.35 }, host: { room: 'cabin', u: -2.9, z: 6.9, f: -0.8 }, phono: { room: 'cabin', u: -5.3, z: 8.2, f: Math.PI, via: [[-3.4, 5.4]] },
  foot: { room: 'steps', u: -8.2, z: -5.6, f: -0.7 }, garden: { room: 'steps', u: 1.5, z: 3.2, f: -Q }, seat: { room: 'steps', u: -2.0, z: 4.5, f: -Q },
  clock: { room: 'steps', u: 9.2, z: -7.2, f: -Q, y: LOFT.h }, glass: { room: 'steps', u: 7.2, z: -7.6, f: -Q, y: LOFT.h }, rail: { room: 'steps', u: 8.6, z: -4.6, f: Q, y: LOFT.h },
} as const satisfies Record<string, Spot>;
export type SpotId = keyof typeof SPOTS;
export const spot = (k: SpotId): Spot => SPOTS[k];
/** Flat place of a spot. */
export const whereIs = (k: SpotId): P => { const q = spot(k); return { x: wrap(roomS(q.room) + q.u), y: q.y ?? 0, z: q.z }; };
const LANE = -3.1;
/** Corners to turn at on the way from anywhere to a spot. `x` runs on past the seam, so that it can be walked along. */
export function route(from: P, to: SpotId): P[] {
  const out: P[] = [{ ...from }], T = spot(to), a = roomAt(from.x), b = { s: roomS(T.room) + T.u, y: T.y ?? 0 }, last = () => out[out.length - 1]!, add = (s: number, z: number, y = 0) => { const l = last(), x = l.x + way(wrap(l.x), wrap(s)); if (Math.abs(x - l.x) + Math.abs(z - l.z) + Math.abs(y - l.y) > 0.05) out.push({ x, y, z }); };
  const sA = roomS(a.room), sB = roomS(T.room), same = a.room === T.room && T.room !== 'dock' && from.z > 0 === T.z > 0 && (from.y > 1) === (b.y > 1);
  // Up the stair is one way only, and so is down.
  const mid = (STAIR.z0 + STAIR.z1) / 2, S = roomS('steps');
  if (from.y > 1 && !same) { add(S + STAIR.u1 + 0.6, mid, LOFT.h); add(S + STAIR.u1, mid, LOFT.h); add(S + STAIR.u0, mid); add(S + STAIR.u0 - 0.9, mid + 1); }
  if (!same) {
    if (from.z > 0 && from.y < 1) { const near = Object.values(SPOTS).find((q) => q.room === a.room && Math.abs(q.u - a.u) + Math.abs(q.z - from.z) < 0.2) as Spot | undefined; for (const [u, z] of [...(near?.via ?? [])].reverse()) add(sA + u, z); if (a.room !== 'steps' && a.room !== 'dock') { add(sA, 1.3); add(sA, -1.4); } }
    if (b.y > 1) { add(S + STAIR.u0 - 0.9, LANE); add(S + STAIR.u0 - 0.9, mid); add(S + STAIR.u0, mid); add(S + STAIR.u1, mid, LOFT.h); add(S + STAIR.u1 + 0.6, mid, LOFT.h); }
    else { const s0 = last().x; if (Math.abs(way(wrap(s0), wrap(b.s))) > 3) { const d = Math.sign(way(wrap(s0), wrap(sB))) || 1; add(s0 + d * 1.4, LANE); add((T.z > 0 && T.room !== 'steps' ? sB : b.s) - d * 1.4, LANE); } if (T.z > 0) { if (T.room !== 'steps' && T.room !== 'dock') { add(sB, -1.4); add(sB, 1.3); } for (const [u, z] of T.via ?? []) add(sB + u, z); } }
  }
  add(b.s, T.z, b.y); return out;
}

/** The walls and the furniture, as far as elbows are concerned. */
export function solids(): Box[] {
  const out: Box[] = [], add = (r: RoomId, u: number, z: number, w: number, d: number, y1: number, y0 = 0, see = false) => out.push({ s: roomS(r) + u, z, w, d, y0, y1, see });
  for (const r of ROOMS) {
    if (r === 'steps') continue; const h = r === 'engine' ? 4.6 : TALL;
    if (r !== 'dock') { for (const m of [-1, 1]) { add(r, m * (HALF + 1.45) / 2, 0, HALF - 1.45, 0.3, h, 0, r !== 'engine'); add(r, m * HALF, BACK / 2, 0.3, BACK, h); } } else for (const m of [-1, 1]) add(r, m * HALF, 8.4, 0.3, 5.2, h);
  }
  // The engine room is the only one with a lid, and with a door that means it.
  add('engine', 0, BACK / 2, HALF * 2, BACK, 5, 4.6);
  // Dock.
  add('dock', -4.2, 1.85, 3.4, 0.9, 0.5); add('dock', 4.2, 1.85, 3.4, 0.9, 0.5); add('dock', 0, 10.6, 7, 0.8, 3.4); add('dock', -5.9, 7.2, 1.1, 2.2, 1.05); add('dock', 5.6, 7.4, 1.6, 1.6, 0.9);
  // Canteen: a counter across, the ovens behind it, and tables.
  add('canteen', -4.4, 10, 5.4, 1.7, 2.1); add('canteen', 3.4, 10.2, 6.2, 1.4, 1.0); add('canteen', -1.6, 8.2, 2.2, 1.1, 0.92); add('canteen', 3.4, 8.3, 1.2, 1.1, 0.95); add('canteen', -4.6, 2.6, 2.6, 1.3, 0.78); add('canteen', 4.5, 2.8, 2.6, 1.3, 0.78); add('canteen', -5.6, 5.4, 2.6, 0.7, 1.05);
  // Barber.
  add('barber', 0, 6.35, 0.8, 0.8, 0.5, 0, true); add('barber', 0, 8.9, 5.0, 0.7, 0.95); add('barber', -5.9, 4.4, 1.0, 3.6, 0.5); add('barber', 5.9, 7.4, 1.2, 2.6, 1.7);
  // Growing room: long beds, and the tap.
  add('growing', -3.4, 7.9, 6.0, 1.7, 0.85); add('growing', 3.0, 8.4, 3.0, 1.2, 0.95); add('growing', -5.2, 3.0, 2.4, 2.6, 0.7); add('growing', 5.0, 3.6, 2.6, 2.8, 0.7); add('growing', 6.0, 10.5, 1.4, 0.8, 1.6);
  // Engine room.
  add('engine', 1.2, 7.6, 5.0, 5.0, 4.6); add('engine', -5.2, 3.1, 2.0, 0.9, 0.8); add('engine', -4.2, 9.0, 1.4, 1.2, 1.2); add('engine', 5.8, 0.55, 1.0, 0.5, 2.2); add('engine', 6.6, 8.6, 1.2, 3.2, 2.6);
  // Radio room.
  add('radio', -2.6, 9.2, 4.6, 1.3, 0.8); add('radio', -2.6, 10.3, 5.4, 0.9, 2.9); add('radio', 2.8, 9.0, 1.7, 1.0, 0.85); add('radio', 6.2, 5.4, 1.2, 5.0, 2.2); add('radio', -5.9, 3.0, 1.1, 2.0, 1.0);
  // The Wicks' cabin.
  add('cabin', 0, 7.0, 2.6, 1.7, 0.78); add('cabin', -5.8, 9.9, 2.4, 1.5, 0.55); add('cabin', 5.6, 9.9, 2.6, 1.5, 0.6); add('cabin', -6.5, 8.0, 0.8, 0.9, 0.9); add('cabin', 6.6, 4.4, 0.8, 2.6, 2.0); add('cabin', 0, 10.4, 3.0, 0.8, 1.6);
  // The garden under the clock: a tree, and seats round it. And the gallery.
  add('steps', 0, 7, 3.0, 3.0, 0.6); add('steps', 0, 7, 0.9, 0.9, 7); add('steps', -5.6, 6.4, 1.8, 5.4, 0.7); add('steps', 5.6, 6.4, 1.8, 5.4, 0.7);
  add('steps', 8.9, -6.2, 7.4, 4.6, LOFT.h, LOFT.h - 0.35); add('steps', 9.6, -8.5, 3.4, 0.5, LOFT.h + 0.9, LOFT.h); add('steps', 12.0, -7.6, 1.0, 1.2, LOFT.h + 0.5, LOFT.h);
  // Along the glass.
  for (const k of [0.5, 1.5, 2.5, 3.5, 4.5, 5.5]) out.push({ s: k * STEP, z: -8.0, w: 3.4, d: 1.0, y0: 0, y1: 0.7 });
  for (const k of [1, 2, 3, 5]) out.push({ s: k * STEP, z: -7.9, w: 2.4, d: 0.7, y0: 0, y1: 0.5 });
  return out;
}
/** Seats to let the time go by on, flat. */
export const SEATS: readonly { s: number; z: number; f: number }[] = [...[1, 2, 3, 5].map((k) => ({ s: k * STEP, z: -7.35, f: Q })), { s: roomS('dock') - 4.9, z: 1.15, f: -Q }, { s: roomS('dock') + 4.2, z: 1.15, f: -Q }, { s: roomS('steps') - 2, z: 4.9, f: -Q }, { s: roomS('steps') + 12, z: -6.8, f: Math.PI }];
