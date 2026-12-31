import { clamp, saturate, smoothstep } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { ROUND, STOP, beatOf, breath, type Part } from './score';

/**
 * Where the ground is, and when. Metres, the realm's own axes: the podium at the middle, y up, the player arriving from +z.
 * Everything that is solid is worked out from the beat, here, so that the picture and the feet can never disagree.
 */
export interface P2 { x: number; z: number }
export interface P3 extends P2 { y: number }
export const TAU = Math.PI * 2, DEEP = -400;
/** The way out from the podium at so many degrees round to the right of straight ahead. */
export const ray = (deg: number, r: number, y = 0): P3 => ({ x: Math.sin((deg * Math.PI) / 180) * r, y, z: -Math.cos((deg * Math.PI) / 180) * r });

export type IsleId = 'pier' | 'podium' | 'skin' | 'perch0' | 'perch1' | 'perch2' | 'shore' | 'scroll' | 'bridge' | 'half' | 'loft' | 'floor';
/** Ground that is always there, because somebody once struck it so hard that it has not finished ringing. */
export interface Isle extends P3 { id: IsleId; r: number }
export const DIRS = { stones: -80, low: 82, long: -27, choir: 30 } as const;
const skin = ray(DIRS.stones, 104, 5), low = ray(DIRS.low, 122, -3), loft = ray(DIRS.choir, 158, 24);
export const LOW = { ...low, r: 50 }, LOFT = { ...loft, r: 35 };
const perch = (a: number, r: number, y: number): P3 => ({ x: skin.x + Math.sin(a) * r, y: skin.y + y, z: skin.z - Math.cos(a) * r });
const scroll = ray(DIRS.long, 74, 6.6), bridge = ray(DIRS.long, 196, 17), shoreR = LOW.r + 3;
export const ISLES: readonly Isle[] = [
  { id: 'pier', x: 4, y: -2.5, z: 66, r: 6.5 }, { id: 'podium', x: 0, y: 0, z: 0, r: 14 },
  { id: 'skin', ...skin, r: 15 }, { id: 'perch0', ...perch(-1.9, 27, 5), r: 4.6 }, { id: 'perch1', ...perch(-0.55, 28, 8), r: 4.6 }, { id: 'perch2', ...perch(0.75, 27, 10), r: 4.6 },
  { id: 'shore', ...ray(DIRS.low, 122 - shoreR + 1, -2.4), r: 5 },
  { id: 'scroll', ...scroll, r: 10 }, { id: 'bridge', ...bridge, r: 12 }, { id: 'half', ...ray(DIRS.choir, 70, 11), r: 6 }, { id: 'loft', ...loft, r: 35 },
  { id: 'floor', x: 0, y: -112, z: 0, r: 44 },
];
export const ISLE = Object.fromEntries(ISLES.map((i) => [i.id, i])) as Record<IsleId, Isle>;

// ---- Notes to stand on

export type PadKind = 'key' | 'stone' | 'rest' | 'mound';
/** `ons`: the beats of the round it is struck on. `hold`: beats it lasts. A rest goes on through the stop. */
export interface Pad extends P3 { kind: PadKind; r: number; yaw: number; ons: readonly number[]; hold: number; part: Part; needs: string; /** How far it heaves, metres. */ heave: number; m: number }
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
/** A row of notes from one place to another, struck one after another, one a beat, so that somebody walking is always just behind the tune. */
function row(a: P3, ar: number, b: P3, br: number, o: { kind: PadKind; part: Part; needs: string; gap: number; r: number; every: number; hold: number; rest: number; sway: number; /** With one, it begins and ends level with the ground, to walk straight on to. */ arch?: number; /** Climbs by the same step all the way. */ even?: boolean; heave?: number; seed: number }): Pad[] {
  const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, from = ar + o.gap * 0.42, to = L - br - o.gap * 0.42, n = Math.max(2, Math.round((to - from) / o.gap) + 1), g = new Rng(o.seed), yaw = Math.atan2(-ux, -uz);
  return range(n).map((i) => {
    const s = from + ((to - from) * i) / (n - 1), k = s / L, w = Math.sin(k * Math.PI * 2 + o.seed) * o.sway * Math.sin(k * Math.PI), rest = i % o.rest === o.rest - 1 && i < n - 1;
    const ons: number[] = []; for (let t = i % o.every; t < STOP - 0.5; t += o.every) ons.push(t);
    return { x: a.x + ux * s - uz * w, y: o.even ? a.y - 0.3 + (rest ? 0.55 : 0) + ((b.y - a.y) * (i + 1)) / (n + 1) : o.arch === undefined ? a.y + (b.y - a.y) * smoothstep(0, 1, k) : a.y + (b.y - a.y) * smoothstep(0, 1, i / (n - 1)) + Math.sin((i / (n - 1)) * Math.PI) ** 2 * o.arch, z: a.z + uz * s + ux * w, kind: rest ? 'rest' : o.kind, r: rest ? o.r * 1.25 : o.r, yaw: yaw + g.range(-0.12, 0.12), ons, hold: o.hold, part: o.part, needs: o.needs, heave: rest ? 0 : o.heave ?? 0, m: [69, 74, 76, 78, 81, 78, 76, 74][i % 8]! } satisfies Pad;
  });
}
/** Steps round the skin up to where the gongs hang, in twos, left foot and right foot. */
const climb = (i: 0 | 1 | 2, seed: number) => row(ISLE.skin, 15, ISLE[`perch${i}`], 4.6, { kind: 'stone', part: 'drum', needs: 'bell', gap: 3.4, r: 1.25, every: 2, hold: 1.55, rest: 9, sway: 0, seed });
export const PADS: readonly Pad[] = [
  ...row(ISLE.pier, 6.5, ISLE.podium, 14, { kind: 'key', part: 'bell', needs: 'bell', gap: 4, r: 1.75, every: 12, hold: 8, rest: 4, sway: 5, arch: -1, seed: 3 }),
  ...row(ISLE.podium, 14, ISLE.skin, 15, { kind: 'key', part: 'bell', needs: 'bell', gap: 4, r: 1.65, every: 8, hold: 5.6, rest: 4, sway: 9, arch: 1, seed: 7 }),
  ...climb(0, 1), ...climb(1, 2), ...climb(2, 5),
  ...row(ISLE.podium, 14, ISLE.shore, 5, { kind: 'stone', part: 'drum', needs: 'drums', gap: 3.7, r: 1.45, every: 4, hold: 2.9, rest: 3, sway: 7, arch: 1.4, seed: 11 }),
  ...row(ISLE.podium, 14, ISLE.scroll, 10, { kind: 'mound', part: 'bass', needs: 'basses', gap: 5.4, r: 3, every: 8, hold: 7.5, rest: 5, sway: 4, heave: 0.5, even: true, seed: 5 }),
];
/** Beats since it was last struck, or a great many. */
export function since(p: Pad, beat: number): number { const t = beatOf(beat); let best = 99; for (const o of p.ons) { const d = t - o; if (d >= 0 && d < best) best = d; } return best; }
/** Beats until it is next struck. */
export function until(p: Pad, beat: number): number { const t = beatOf(beat); let best = 99; for (const o of p.ons) { const d = o >= t ? o - t : o + ROUND - t; if (d < best) best = d; } return best; }
/** How much of it there is, 0 to 1. Over a quarter will bear a person. `ever`: the piece has been finished, and so nothing stops. */
export function there(p: Pad, beat: number, ever = false): number {
  if (p.kind === 'rest') return 1; const s = since(p, beat);
  if (ever) return 1; const k = s < 0.12 ? s / 0.12 : 1 - smoothstep(p.hold, p.hold + 0.8, s); return k * breath(beat);
}
export const HOLDS = 0.25;
/** The top of it: some of them rise and fall like something asleep. */
export function top(p: Pad, beat: number): number { return p.heave ? p.y + p.heave * swell(beatOf(beat), p.ons[0]!, 8) - p.heave * 0.5 : p.y; }
/** Up over a beat and a half, a while at the top, and down again, once every `each` beats. */
export function swell(t: number, at: number, each: number): number { const s = (((t - at) % each) + each) % each; return smoothstep(0, 1.5, s) * (1 - smoothstep(each * 0.55, each * 0.55 + 2, s)); }

// ---- The low country

/** The three pipes, in the low country's own axes (x right, z back, seen from the shore), how high their ledges are, and the hill that comes up beside each. */
export const PIPES = [{ x: -15, z: 13, y: 3.4, hx: -8.4, hz: 15.5, h: 4.3, at: 0 }, { x: 21, z: 2, y: 6.4, hx: 14.2, hz: 4.6, h: 8.1, at: 4 }, { x: -4, z: -25, y: 10.4, hx: 1.6, hz: -20, h: 13, at: 0 }] as const;
export const LEDGE = 3.4;
const la = (DIRS.low * Math.PI) / 180, lc = Math.cos(la), ls = Math.sin(la);
/** Out of the low country's axes, and into them. The shore is at +z. */
export const fromLow = (x: number, z: number): P2 => ({ x: LOW.x + x * lc - z * ls, z: LOW.z + x * ls + z * lc });
export const toLow = (x: number, z: number): P2 => { const dx = x - LOW.x, dz = z - LOW.z; return { x: dx * lc + dz * ls, z: -dx * ls + dz * lc }; };
/** How far up each of the hills is just now, and how much the whole country rolls. `woken` pipes play; the next one along hums in its sleep. */
export function heaves(beat: number, woken: number, ever: boolean): [number, number, number, number] {
  const t = beatOf(beat), b = 0.12 + 0.88 * breath(beat, ever), w = (i: number) => (i <= woken || ever ? b * swell(t, PIPES[i]!.at, 8) : 0);
  return [w(0), w(1), w(2), b * (0.35 + 0.22 * Math.min(3, woken)) * Math.cos(t * TAU / 8)];
}
/** Height of the hills over the flat. The same sum is in the shader. */
export function hill(x: number, z: number, a: readonly number[]): number {
  const r = Math.hypot(x, z), edge = 1 - smoothstep(38, 50, r); if (edge <= 0) return 0;
  let h = 1.15 * a[3]! * Math.cos(x * 0.19) * Math.cos(z * 0.16 + 0.6);
  for (let i = 0; i < 3; i++) { const p = PIPES[i]!, dx = x - p.hx, dz = z - p.hz; h += p.h * a[i]! * Math.exp(-(dx * dx + dz * dz) / (i === 2 ? 74 : 60)); }
  return h * edge;
}

// ---- Strings to run along

export interface Strand { id: number; a: P3; b: P3; /** Metres it sags or arches in the middle, and swings to the side. */ sag: number; side: number; r: number; turns: number }
const at = (p: P3, deg: number, d: number, y = 0): P3 => { const q = ray(deg, d); return { x: p.x + q.x, y: p.y + y, z: p.z + q.z }; };
const L = DIRS.long, C = DIRS.choir;
export const STRANDS: readonly Strand[] = [
  { id: 0, a: at(at(ISLE.scroll, L, 8), L + 90, 5), b: at(at(ISLE.bridge, L, -9.5), L + 90, 6), sag: -7, side: 7, r: 0.95, turns: 1 },
  { id: 1, a: at(ISLE.scroll, L, 9), b: at(ISLE.bridge, L, -11), sag: 10, side: -5, r: 0.95, turns: 2 },
  { id: 2, a: at(at(ISLE.scroll, L, 8), L - 90, 5), b: at(at(ISLE.bridge, L, -9.5), L - 90, 6), sag: 5, side: -15, r: 0.95, turns: 1.5 },
  { id: 3, a: at(ISLE.podium, C, 13), b: at(ISLE.half, C, -5), sag: 4, side: 3, r: 1.15, turns: 1 },
  { id: 4, a: at(ISLE.half, C, 5), b: at(ISLE.loft, C, -34), sag: 3, side: -4, r: 1.15, turns: 1 },
];
/** A point along one, 0 to 1. */
export function along(s: Strand, t: number, out: P3): P3 {
  const dx = s.b.x - s.a.x, dz = s.b.z - s.a.z, l = Math.hypot(dx, dz) || 1, w = Math.sin(t * Math.PI), sd = s.side * w * Math.sin(t * Math.PI * s.turns);
  out.x = s.a.x + dx * t - (dz / l) * sd; out.y = s.a.y + (s.b.y - s.a.y) * t + s.sag * w * w; out.z = s.a.z + dz * t + (dx / l) * sd; return out;
}
const s0: P3 = { x: 0, y: 0, z: 0 };
/** Where on a strand a point is: how far along, 0 to 1, and how far to the side. */
export function onStrand(s: Strand, x: number, z: number): { t: number; off: number } {
  const dx = s.b.x - s.a.x, dz = s.b.z - s.a.z, ll = dx * dx + dz * dz, t = ((x - s.a.x) * dx + (z - s.a.z) * dz) / ll; if (t < -0.02 || t > 1.02) return { t, off: 99 };
  along(s, saturate(t), s0); const l = Math.sqrt(ll); return { t: saturate(t), off: ((x - s0.x) * -dz + (z - s0.z) * dx) / l };
}
/** How much a strand moves up and down where it is trodden on, metres. */
export const shiver = (s: Strand, t: number, beat: number, k: number) => 0.32 * k * Math.sin(t * Math.PI * 6) * Math.cos(beat * TAU + s.id);

// ---- Walls of voices

export const RINGS = [10, 18.5, 27] as const, ARCS = 12, WALL = 0.7, TALL = 8;
/** Which arcs of each ring are open in each bar of the round: two gaps, on the move. */
export function open(ring: number, arc: number, bar: number): boolean {
  const n = ARCS, a = (((arc - [1, 7, 4][ring]! - [2, -1, 1][ring]! * bar) % n) + n) % n; return a === 0 || a === (ring === 2 ? 5 : 6);
}
export const arcAt = (x: number, z: number) => { const a = Math.atan2(x - LOFT.x, -(z - LOFT.z)); return Math.floor(((a / TAU + 1) % 1) * ARCS) % ARCS; };
/** How much of one arc of wall there is, 0 to 1. */
export function wall(ring: number, arc: number, beat: number, ever = false): number {
  if (ever) return 0; const t = beatOf(beat), bar = Math.floor(t / 4), u = t - bar * 4, now = open(ring, arc, bar) ? 0 : 1, was = bar === 0 ? 0 : open(ring, arc, bar - 1) ? 0 : 1;
  return (was + (now - was) * smoothstep(0, 0.7, u)) * (t < STOP ? 1 : breath(beat));
}
/** Where the three singers stand, in the loft. */
export const SINGERS: readonly P3[] = [[2.5, 22.7], [-1.0, 14.2], [0, 0]].map(([a, r]) => ({ x: LOFT.x + Math.sin(a! + Math.PI) * r!, y: LOFT.y, z: LOFT.z - Math.cos(a! + Math.PI) * r! }));

// ---- The last landscape: what fills the dark when there is nothing left unfinished

export const SEA = { y: -10, r: 330 };
export function sea(x: number, z: number, t: number): number { const r = Math.hypot(x, z); return SEA.y + (1.5 * Math.sin(x * 0.045 + t * 0.3) * Math.cos(z * 0.038 - t * 0.22) + 2.2 * Math.sin(r * 0.05 - t * 0.35)) * smoothstep(14, 60, r) + 46 * smoothstep(210, 330, r) ** 2; }

/** What there is to stand on just now. */
export interface State { beat: number; ever: boolean; has(w: string): boolean; /** How much each strand is sounding. */ strand: readonly number[]; heaves: readonly number[]; woken: number; lift: number; /** 0 to 1, how much of the last landscape has come up. */ sea: number; time: number }
export interface Stood { kind: 'isle' | 'pad' | 'low' | 'pipe' | 'strand' | 'lift' | 'sea' | 'none'; i: number; t: number }
export const LIFT = 4.2;
/** Whether an isle's own part of the dark is lit, and so there at all: all of them are, from the start. It is getting to them that wants music. */
export function ground(p: P3, s: State, why?: Stood): number {
  let best = DEEP; const lim = p.y + 0.8, put = (h: number, kind: Stood['kind'], i: number, t = 0) => { if (h <= lim && h > best) { best = h; if (why) { why.kind = kind; why.i = i; why.t = t; } } }; if (why) why.kind = 'none';
  for (let i = 0; i < ISLES.length; i++) {
    const q = ISLES[i]!, dx = p.x - q.x, dz = p.z - q.z, d2 = dx * dx + dz * dz; if (d2 > q.r * q.r || (q.id === 'floor' && p.y > -80)) continue;
    if (q.id === 'podium' && d2 < LIFT * LIFT) put(s.lift, 'lift', i); else put(q.y, 'isle', i);
  }
  for (let i = 0; i < PADS.length; i++) {
    const q = PADS[i]!, dx = p.x - q.x, dz = p.z - q.z, R = q.r * 1.35; if (Math.abs(dx) > R || Math.abs(dz) > R || !s.has(q.needs) || there(q, s.beat, s.ever) < HOLDS) continue;
    const c = Math.cos(q.yaw), n = Math.sin(q.yaw), u = dx * c - dz * n, v = dx * n + dz * c; if (q.kind === 'key' ? Math.abs(u) > q.r + 0.25 || Math.abs(v) > q.r * 1.12 : u * u + v * v > (q.r + 0.2) ** 2) continue;
    const dome = q.kind === 'mound' ? 0.9 * (1 - (u * u + v * v) / (q.r * q.r)) : 0; put(top(q, s.beat) + dome, 'pad', i);
  }
  const dx = p.x - LOW.x, dz = p.z - LOW.z;
  if (dx * dx + dz * dz < LOW.r * LOW.r) {
    const q = toLow(p.x, p.z); put(LOW.y + hill(q.x, q.z, s.heaves), 'low', 0);
    PIPES.forEach((w, i) => { if ((q.x - w.x) ** 2 + (q.z - w.z) ** 2 < LEDGE * LEDGE) put(LOW.y + w.y, 'pipe', i); });
  }
  for (const q of STRANDS) { const k = s.strand[q.id]!; if (k < 0.12) continue; const o = onStrand(q, p.x, p.z); if (Math.abs(o.off) > q.r + 0.25) continue; along(q, o.t, s0); put(s0.y + shiver(q, o.t, s.beat, k), 'strand', q.id, o.t); }
  if (s.sea > 0.5) { const r = Math.hypot(p.x, p.z); if (r < SEA.r) put(sea(p.x, p.z, s.time) - 40 * (1 - s.sea), 'sea', 0); }
  return best;
}
/** Out of whatever is solid from the side: the pipes' plinths, and walls that are being sung. `loose` walls are the ones the player was standing in when they came. */
export function push(p: P3, rad: number, s: State, loose: Set<number>) {
  const dx = p.x - LOW.x, dz = p.z - LOW.z;
  if (dx * dx + dz * dz < LOW.r * LOW.r) PIPES.forEach((w) => {
    const c = fromLow(w.x, w.z), qx = p.x - c.x, qz = p.z - c.z, d = Math.hypot(qx, qz), up = LOW.y + w.y; const R = p.y > up - 0.72 ? (p.y < up + 11 ? 0.95 + rad : 0) : LEDGE + rad;
    if (d < R && d > 1e-3 && p.y > LOW.y - 3) { const k = Math.min(R - d, 0.4) / d; p.x += qx * k; p.z += qz * k; }
  });
  const x = p.x - LOFT.x, z = p.z - LOFT.z, r = Math.hypot(x, z);
  if (r < 30 && r > 0.1 && p.y > LOFT.y - 1 && p.y < LOFT.y + TALL && s.has('strings')) for (let i = 0; i < 3; i++) {
    const R = RINGS[i]!, reach = WALL * 0.5 + rad, key = i * ARCS + arcAt(p.x, p.z), off = r - R; if (Math.abs(off) >= reach) { for (let a = 0; a < ARCS; a++) loose.delete(i * ARCS + a); continue; }
    if (wall(i, key - i * ARCS, s.beat, s.ever || s.has('choir')) < 0.5) { loose.add(key); continue; } if (loose.has(key)) continue;
    const k = (Math.min(reach - Math.abs(off), 0.4) * (off < 0 ? -1 : 1)) / r; p.x += x * k; p.z += z * k;
  }
}
export { clamp };
