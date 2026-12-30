import { MAKES, carOff, type Make, type Mode } from './transit';

/**
 * The solid parts of stations and carriages, for those who draw them and those who bump into them. A platform is given
 * from the spot where the middle of a train stops: x to the right, y up from the floor of a carriage, z back towards its tail.
 * Everything is on the right, so one platform does for one direction and its twin over the road is the same one turned round.
 */
export type Part = 'deck' | 'stair' | 'rail' | 'post' | 'beam' | 'roof' | 'bench' | 'glass' | 'lift' | 'gate' | 'reader' | 'wall';
/** A box whose top may slope from one end to the other. `d` is how thick it is below that. */
export interface Slab { x0: number; x1: number; z0: number; z1: number; /** Top at z0 and at z1. */ t0: number; t1: number; d: number; k: Part; /** Not there just now. */ off?: boolean }
export interface Spot { x: number; z: number; /** Which way they look: x, z. */ dx: number; dz: number; sit: boolean }
export interface Shaft { x0: number; x1: number; z0: number; z1: number; /** The end it opens to at the bottom: -1 the front, 1 the back. */ out: -1 | 1; car: Slab; top: Slab; foot: Slab }
export interface Works { slabs: Slab[]; spots: Spot[]; reader: [number, number]; shafts: Shaft[]; /** Name boards: x, y, z, half width, and which way they face (0 back along the line, 1 the track, -1 away from it). */ boards: [number, number, number, number, number][]; /** The route, for reading: x, y of its middle, z. */ chart: [number, number, number]; /** Where one comes in, x and z at street level. */ way: [number, number]; reach: number }

const box = (k: Part, x0: number, x1: number, z0: number, z1: number, b: number, t: number): Slab => ({ x0, x1, z0, z1, t0: t, t1: t, d: t - b, k });

/** `K` is how far the kerb is from the middle of the track, `H` how high the floor is over the street. */
export function works(mode: Mode, K: number, H: number): Works {
  const m = MAKES[mode], { hz, x0 } = m.plat, slabs: Slab[] = [], spots: Spot[] = [], shafts: Shaft[] = [], y = mode === 'tram' ? -0.1 : -0.04;
  if (mode === 'tram') {
    const x1 = K, b = 4.45;
    slabs.push(box('deck', x0, x1, -hz, hz, -H - 0.6, y), box('roof', 2.1, b + 0.35, -6.4, 6.4, 2.75, 2.93));
    for (const z of [-5.6, 0, 5.6]) slabs.push(box('post', b - 0.08, b + 0.08, z - 0.08, z + 0.08, y, 2.75));
    // Glass behind the seats, against the wind and the lorries.
    slabs.push(box('glass', b - 0.03, b + 0.03, -5.5, -0.5, y + 0.25, 2.2));
    for (const z of [-3, 3]) slabs.push(box('bench', b - 0.6, b - 0.14, z - 1.25, z + 1.25, y, y + 0.47));
    slabs.push(box('reader', 3.1, 3.36, -8.6, -8.4, y, 1.15));
    for (const z of [-3.6, -2.5, 2.5, 3.6]) spots.push({ x: b - 0.5, z, dx: -1, dz: 0, sit: true });
    for (const [x, z] of [[2.4, -7.6], [2.9, -1], [2.3, 1.1], [2.7, 7.4], [2.35, 8.3], [3.2, 10], [2.5, -4.6], [2.6, 4.4]] as const) spots.push({ x, z, dx: -1, dz: 0, sit: false });
    return { slabs, spots, shafts, reader: [3.23, -8.5], boards: [[2.12, 2.55, 3.4, 1.9, 1], [2.12, 2.55, -3.4, 1.9, 1], [b + 0.38, 2.55, 0, 1.9, -1], [3.4, 2.5, 6.44, 0.95, 0]], chart: [b - 0.05, 1.32, 1.75], way: [x1 - 0.4, 8], reach: hz + 3 };
  }
  const rail = (ax: number, bx: number, az: number, bz: number, t0 = y, t1 = y) => slabs.push({ x0: ax, x1: bx, z0: az, z1: bz, t0: t0 + 1.08, t1: t1 + 1.08, d: 1.08, k: 'rail' });
  if (mode === 'rail') {
    const x1 = m.plat.x1, s0 = Math.max(K + 0.5, x1 + 0.25), s1 = s0 + 1.95, top = -15.8, run = H * 1.72, foot = top + run, more = 2.6, fall = (more / run) * H;
    slabs.push(box('deck', x0, x1, -hz, hz, y - 0.42, y), box('deck', x1, s1, -hz, top, y - 0.36, y));
    slabs.push({ x0: s0, x1: s1, z0: top, z1: foot + more, t0: y, t1: y - H - fall, d: 0.4, k: 'stair' });
    // Railings: the outer edge, both ends, round the landing and down the steps.
    rail(x1 - 0.06, x1, top, hz); rail(x0 + 0.2, x1, hz - 0.06, hz); rail(x0 + 0.2, s1, -hz, -hz + 0.06); rail(x1, s0, top - 0.06, top); rail(s1 - 0.06, s1, -hz, top);
    rail(s0, s0 + 0.06, top, foot, y, y - H); rail(s1 - 0.06, s1, top, foot, y, y - H);
    slabs.push(box('roof', 1.75, x1 + 0.1, -11, 11, 3.05, 3.24)); for (const z of [-9.9, -3.3, 3.3, 9.9]) slabs.push(box('post', x1 - 0.42, x1 - 0.22, z - 0.1, z + 0.1, y, 3.05));
    for (const z of [-6.6, 0, 6.6]) slabs.push(box('bench', x1 - 0.7, x1 - 0.24, z - 1.4, z + 1.4, y, y + 0.47));
    // Held up from the middle of the road, and by the foot of the steps. Cars go under the rest.
    for (const z of [-11, 11]) slabs.push(box('beam', -m.off - 0.3, x1 - 0.2, z - 0.45, z + 0.45, y - 1.05, y - 0.4), box('beam', -m.off - 0.42, -m.off + 0.42, z - 0.55, z + 0.55, -H - 2, y - 1.05));
    slabs.push(box('post', s0 + 0.7, s0 + 1.2, -hz + 0.5, -hz + 1, -H - 2, y - 0.36), box('post', s0 + 0.75, s0 + 1.1, top + run * 0.42, top + run * 0.42 + 0.35, -H - 2, y - H * 0.42 - 0.5));
    slabs.push(box('reader', x1 + 0.06, x1 + 0.3, top - 0.4, top - 0.16, y, 1.15));
    for (const z of [-7.4, -6.3, -0.6, 0.6, 6.4, 7.5]) spots.push({ x: x1 - 0.6, z, dx: -1, dz: 0, sit: true });
    for (const [x, z] of [[2.7, -12.4], [3.3, -9], [2.6, -4.2], [3.1, 3.4], [2.8, 4.6], [3.4, 9.2], [2.7, 12.3], [2.6, 13.2], [3, -1.9]] as const) spots.push({ x, z, dx: -1, dz: 0, sit: false });
    return { slabs, spots, shafts, reader: [x1 + 0.18, top - 0.28], boards: [[1.8, 2.72, 6, 2.1, 1], [1.8, 2.72, -6, 2.1, 1], [x1 + 0.12, 2.7, 0, 2.1, -1], [3.3, 2.7, 11.04, 1.15, 0], [(s0 + s1) / 2, -H + 2.9, foot - 0.4, 0.95, 0]], chart: [x1 - 0.3, 1.35, 3.95], way: [(s0 + s1) / 2, foot + 0.6], reach: hz + 12 };
  }
  const x1 = Math.max(m.plat.x1, K + 0.7), a = x1 + 0.05, c = a + 2.1;
  slabs.push(box('deck', x0, x1, -hz, hz, y - 0.4, y), box('roof', x0 + 0.35, c + 0.15, -hz - 0.3, hz + 0.3, 3.3, 3.5));
  rail(x0 + 0.1, x1, hz - 0.06, hz); rail(x0 + 0.1, x1, -hz, -hz + 0.06); rail(x1 - 0.06, x1, 2.5, hz); rail(x1 - 0.06, x1, -hz, -2.5);
  for (const z of [-hz + 0.7, hz - 0.7]) { slabs.push(box('beam', K + 0.2, K + 0.68, z - 0.28, z + 0.28, -H - 2, 3.3), box('beam', -m.off, x1, z - 0.25, z + 0.25, y - 1.1, y - 0.4)); }
  slabs.push(box('bench', x1 - 0.65, x1 - 0.18, -hz + 1.1, -2.7, y, y + 0.47), box('reader', x1 - 0.5, x1 - 0.26, 2.7, 2.94, y, 1.15));
  for (const [z0, z1, out] of [[-2.35, -0.2, -1], [0.2, 2.35, 1]] as const) {
    // Four walls, two of them with a way through: over the door, under the top one, and a gate in each.
    const s = { x0: a, x1: c, z0, z1, out } as Shaft, w = 0.07, end = out < 0 ? [z0, z0 + w] as const : [z1 - w, z1] as const, other = out < 0 ? [z1 - w, z1] as const : [z0, z0 + w] as const;
    slabs.push(box('glass', c - w, c, z0, z1, -H - 1, 3.2), box('glass', a, c, other[0], other[1], -H - 1, 3.2), box('glass', a, c, end[0], end[1], -H + 2.4, 3.2), box('glass', a, a + w, z0, z1, -H - 1, y - 0.05), box('glass', a, a + w, z0, z1, 2.35, 3.2));
    s.car = box('lift', a + w, c - w, z0 + w, z1 - w, y - 0.12, y); s.top = box('gate', a, a + w, z0 + w, z1 - w, y, 2.35); s.foot = box('gate', a + w, c - w, end[0], end[1], -H - 0.2, -H + 2.4);
    slabs.push(s.car, s.top, s.foot); shafts.push(s);
  }
  for (const [x, z] of [[x1 - 0.55, -3.3], [x1 - 0.55, -4]] as const) spots.push({ x, z, dx: -1, dz: 0, sit: true });
  for (const [x, z] of [[2.5, -1.9], [3.2, 1.2], [2.4, 2.9], [3, 4.4]] as const) spots.push({ x, z, dx: -1, dz: 0, sit: false });
  return { slabs, spots, shafts, reader: [x1 - 0.38, 2.82], boards: [[x0 + 0.38, 3.02, 0, 1.7, 1], [c + 0.17, 3, 0, 1.3, -1], [(a + c) / 2, -H + 2.95, 2.4, 0.95, 0]], chart: [x1 - 0.12, 1.35, hz - 1.2], way: [(a + c) / 2, 3.6], reach: hz + 5 };
}
/** Where a lift is, metres below the platform, and seconds until it moves. Two of them take turns, whoever is or is not waiting. */
export function liftAt(H: number, which: number, time: number): { down: number; still: boolean } {
  const rise = H / 5.2 + 2, P = rise * 2 + 18, t = (((time + which * P * 0.5) % P) + P) % P, ease = (u: number) => u * u * (3 - 2 * u);
  return t < 9 ? { down: H, still: true } : t < 9 + rise ? { down: H * (1 - ease((t - 9) / rise)), still: false } : t < 18 + rise ? { down: 0, still: true } : { down: H * ease((t - 18 - rise) / rise), still: false };
}

/** The inside of a carriage: walls with a gap for each door, seats down both sides. The same axes, from the middle of its floor. */
export interface Cabin { slabs: Slab[]; /** One a door: shut unless it is open. */ doors: { slab: Slab; z: number }[]; seats: Spot[]; stands: Spot[] }
export function cabin(mode: Mode): Cabin {
  const m = MAKES[mode], w = m.hw, L = m.long / 2, t = 0.1, slabs: Slab[] = [box('deck', -w, w, -L, L, -0.32, 0), box('roof', -w, w, -L, L, m.high - 0.12, m.high + 0.1), box('wall', -w, -w + t, -L, L, 0, m.high), box('wall', -w, w, -L, -L + t, 0, m.high), box('wall', -w, w, L - t, L, 0, m.high)], seats: Spot[] = [], stands: Spot[] = [], doors: Cabin['doors'] = [];
  const cuts = m.doors.map((z) => [z - m.door, z + m.door] as const).sort((a, b) => a[0] - b[0]);
  let z = -L; for (const [a, b] of [...cuts, [L, L] as const]) { if (a - z > 0.05) { slabs.push(box('wall', w - t, w, z, a, 0, m.high)); if (a - z > 1.3) bench(w - t - 0.46, w - t, z + 0.25, a - 0.25, -1); } z = b; }
  for (const d of m.doors) { const slab = box('gate', w - t, w, d - m.door, d + m.door, 0, 2.1); doors.push({ slab, z: d }); slabs.push(slab); slabs.push(box('wall', w - t, w, d - m.door, d + m.door, 2.1, m.high)); }
  function bench(x0: number, x1: number, a: number, b: number, dx: -1 | 1) {
    slabs.push(box('bench', x0, x1, a, b, 0, 0.47)); const n = Math.max(1, Math.floor((b - a) / 0.62));
    for (let i = 0; i < n; i++) seats.push({ x: (x0 + x1) / 2 + dx * 0.1, z: a + ((i + 0.5) / n) * (b - a), dx, dz: 0, sit: true });
  }
  bench(-w + t, -w + t + 0.46, -L + 0.45, L - 0.45, 1);
  for (const d of m.doors) stands.push({ x: 0.2, z: d - 0.55, dx: 1, dz: 0, sit: false }, { x: 0.05, z: d + 0.75, dx: 1, dz: 0.4, sit: false });
  return { slabs, doors, seats, stands };
}
/** Whether a carriage is the first, the last, or neither. */
export const endOf = (m: Make, c: number): 0 | 1 | 2 => (c === 0 ? 0 : c === m.cars - 1 ? 2 : 1);
export { carOff };

/** Top of a slab at a place along it. */
export const topAt = (s: Slab, z: number) => (s.t0 === s.t1 ? s.t0 : s.t0 + (s.t1 - s.t0) * Math.min(1, Math.max(0, (z - s.z0) / (s.z1 - s.z0))));
/** Highest thing to stand on at a spot, for feet at `y`: a step up counts, a wall does not. */
export function floorIn(slabs: readonly Slab[], x: number, y: number, z: number): number {
  let best = -Infinity;
  // Feet are wider than the gap.
  for (const s of slabs) { const e = s.k === 'deck' || s.k === 'lift' ? 0.07 : 0; if (!s.off && s.k !== 'rail' && s.k !== 'gate' && x > s.x0 - e && x < s.x1 + e && z > s.z0 - e && z < s.z1 + e) { const t = topAt(s, z); if (t <= y + 0.62 && t > best) best = t; } }
  return best;
}
export function lidIn(slabs: readonly Slab[], x: number, y: number, z: number): number {
  let best = Infinity;
  for (const s of slabs) if (!s.off && s.k !== 'gate' && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) { const b = topAt(s, z) - s.d; if (b > y + 1 && b < best) best = b; }
  return best;
}
/** Pushes somebody of radius `r` with their feet at `p.y` out of whatever they are in. True if it had to. */
export function pushOut(slabs: readonly Slab[], p: { x: number; y: number; z: number }, r: number): boolean {
  let hit = false;
  for (const s of slabs) {
    if (s.off || p.x < s.x0 - r || p.x > s.x1 + r || p.z < s.z0 - r || p.z > s.z1 + r) continue;
    const t = topAt(s, p.z); if (t <= p.y + (s.k === 'bench' ? 0.2 : 0.58) || t - s.d >= p.y + 1.72) continue;
    const cx = Math.min(s.x1, Math.max(s.x0, p.x)), cz = Math.min(s.z1, Math.max(s.z0, p.z)), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d >= r) continue;
    hit = true;
    if (d > 1e-5) { p.x = cx + (dx / d) * r; p.z = cz + (dz / d) * r; continue; }
    // Right inside: out by the nearest side.
    const e = [p.x - s.x0, s.x1 - p.x, p.z - s.z0, s.z1 - p.z], i = e.indexOf(Math.min(...e));
    if (i === 0) p.x = s.x0 - r; else if (i === 1) p.x = s.x1 + r; else if (i === 2) p.z = s.z0 - r; else p.z = s.z1 + r;
  }
  return hit;
}
