import { clamp, smoothstep } from '../../../core/math';
import type { Van } from '../../vans';

/** Ways round and over the streets for races and tests, and who is in them. In blocks of the street grid, and metres over the street. Pure. */
export interface Turn { x: number; y: number; h: number }
export interface Path { /** Grid places, heights, metres from the start, and how tight it is there (radius, metres). */ x: Float64Array; y: Float64Array; h: Float32Array; s: Float32Array; bend: Float32Array; n: number; long: number; loop: boolean }
type Cell = readonly [number, number];

const STEP = 5, RADIUS = 23;
/** Corners cut round and hills made smooth. `m` metres to a block. A loop starts at its first turn, which is in the middle of a straight. */
export function lay(turns: readonly Turn[], m: number, loop: boolean): Path {
  const T = turns.filter((t, i) => !i || Math.hypot(t.x - turns[i - 1]!.x, t.y - turns[i - 1]!.y) > 1e-6 || t.h !== turns[i - 1]!.h), P: [number, number, number, number][] = [], n = T.length, at = (i: number) => T[((i % n) + n) % n]!, legs = loop ? n : n - 1;
  const d = (a: Turn, b: Turn) => Math.hypot(b.x - a.x, b.y - a.y) * m, straight = (i: number) => { const a = at(i - 1), b = at(i), c = at(i + 1); return Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) < 1e-9; }, cut = (i: number) => (!loop && (i === 0 || i === n - 1)) || straight(i) ? 0 : Math.min(RADIUS, d(at(i - 1), at(i)) * 0.45, d(at(i), at(i + 1)) * 0.45);
  for (let i = 0; i < legs; i++) {
    const a = at(i), b = at(i + 1), l = d(a, b), ca = cut(i), cb = cut(loop ? (i + 1) % n : i + 1), ux = (b.x - a.x) / (l || 1), uy = (b.y - a.y) / (l || 1), k = Math.max(1, Math.round((l - ca - cb) / STEP));
    for (let j = 0; j < k; j++) { const s = ca + ((l - ca - cb) * j) / k; P.push([a.x + ux * s, a.y + uy * s, a.h + (b.h - a.h) * smoothstep(0, 1, s / (l || 1)), 1e4]); }
    if (!cb) continue; const c = at(i + 2), l2 = d(b, c), vx = (c.x - b.x) / (l2 || 1), vy = (c.y - b.y) / (l2 || 1), q = Math.max(3, Math.round((cb * 1.57) / STEP));
    for (let j = 0; j < q; j++) { const t = (j / q) * (Math.PI / 2), s = 1 - Math.sin(t), e = 1 - Math.cos(t); P.push([b.x - ux * cb * s + vx * cb * e, b.y - uy * cb * s + vy * cb * e, b.h + (a.h - b.h) * (1 - smoothstep(0, 1, 1 - (cb * s) / l)) + (c.h - b.h) * smoothstep(0, 1, (cb * e) / (l2 || 1)), cb]); }
  }
  const last = loop ? P[0]! : ((z) => [z.x, z.y, z.h, 1e4] as const)(at(n - 1)); P.push([last[0], last[1], last[2], last[3]]);
  const N = P.length, o: Path = { x: new Float64Array(N), y: new Float64Array(N), h: new Float32Array(N), s: new Float32Array(N), bend: new Float32Array(N), n: N, long: 0, loop }; let s = 0;
  P.forEach((p, i) => { if (i) s += Math.hypot(p[0] - P[i - 1]![0], p[1] - P[i - 1]![1], (p[2] - P[i - 1]![2]) / m) * m; o.x[i] = p[0]; o.y[i] = p[1]; o.h[i] = p[2]; o.s[i] = s; o.bend[i] = p[3]; }); o.long = s; return o;
}
/** Which point is at or just before so many metres. */
export function seek(p: Path, s: number, from = 0): number { let i = clamp(from, 0, p.n - 2); while (i > 0 && p.s[i]! > s) i--; while (i < p.n - 2 && p.s[i + 1]! <= s) i++; return i; }
/** How fast somebody who does `top` at most and holds `grip` metres a second a second in a bend can be going at a place, seeing what is coming. */
export function pace(p: Path, i: number, top: number, grip: number): number { let v = top; for (let k = 0; k < 30; k++) { const j = p.loop ? (i + k) % (p.n - 1) : Math.min(p.n - 1, i + k), c = Math.sqrt(p.bend[j]! * grip); v = Math.min(v, Math.sqrt(c * c + 2 * 30 * k * STEP)); } return v; }
/** Gates, by metres from the start: one every hundred and some, never just before a corner, the last at the end. */
export function gates(p: Path, every = 115): number[] { const out: number[] = [], n = Math.max(2, Math.round(p.long / every)); for (let i = 1; i <= n; i++) { let s = (p.long * i) / n; if (i < n) { const j = seek(p, s); if (p.bend[j]! < 1e3) { let k = j; while (k < p.n - 1 && p.bend[k]! < 1e3) k++; s = p.s[Math.min(p.n - 1, k + 1)]!; } } if (!out.length || s - out[out.length - 1]! > 30) out.push(s); } return out; }

export const COURSES = ['block', 'over', 'arch'] as const;
export type CourseId = (typeof COURSES)[number];
export const COURSE: Record<CourseId, { name: string; what: string; laps: number; prize: number; every: number }> = {
  block: { name: 'Twice round the block', what: 'Two laps of the streets round the stand, just over the traffic.', laps: 2, prize: 260, every: 120 },
  over: { name: 'Up and Over', what: 'One long lap that climbs between the towers and comes down hard.', laps: 1, prize: 420, every: 130 },
  arch: { name: 'Through the Seventh', what: 'Over the roofs to Seven Arches, through the open one, and home.', laps: 1, prize: 700, every: 130 },
};
/** The turns of a course. `C` is the block the stand is on, which faces its +y street; `V` the one the viaduct is on. */
export function turnsOf(id: CourseId, C: Cell, V: Cell): Turn[] {
  const [x, y] = C, t = (x: number, y: number, h: number): Turn => ({ x, y, h });
  if (id === 'block') return [t(x + 0.5, y + 1, 5), t(x + 2, y + 1, 5), t(x + 2, y - 1, 6), t(x, y - 1, 6), t(x, y + 1, 5)];
  if (id === 'over') return [t(x + 0.5, y + 1, 6), t(x + 2, y + 1, 12), t(x + 2, y, 46), t(x + 2, y - 2, 92), t(x - 1, y - 2, 104), t(x - 1, y, 60), t(x - 1, y + 2, 18), t(x, y + 2, 9), t(x, y + 1, 6)];
  // West over the roofs, down, back up through the block under the viaduct, and home by the far street.
  // Low only under the arch itself: there are lamps and trees along both kerbs.
  const s = V[0] < x ? -1 : 1, near = s < 0 ? V[0] + 1 : V[0], mid = V[0] + 0.5 - 4 / 190, far = V[1] - 1, home = s < 0 ? x + 2 : x - 1;
  return [t(x + 0.5, y + 1, 6), t((x + near) / 2, y + 1, 40), t(near, y + 1, 26), ...(V[1] === y ? [] : [t(near, V[1] + 1, 16)]), t(mid, V[1] + 1, 11), t(mid, V[1] + 0.52, 5.5), t(mid, V[1] + 0.4, 5.5), t(mid, V[1], 13), t(near, V[1], 17), t(near, far, 36), t((near + home) / 2, far, 88), t(home, far, 74), t(home, y + 1, 9)];
}

/** Who races here. The ladder is climbed by finishing in front of each in turn. */
export interface Rival { id: string; name: string; short: string; car: Van; s: number; coat: readonly [number, number]; /** Top speed down a street and in the air, and how hard they corner. */ top: readonly [number, number]; grip: number; /** How they drive: wide, or close. */ nerve: number; /** Who they are, what they say when asked, before, when they pass, when they are passed, when they are bumped, when they win and when they lose. */ who: string; ask: string; line: string; by: string; over: string; bump: string; won: string; lost: string }
export const RIVALS: readonly Rival[] = [
  { id: 'dodie', name: 'Dodie Lantern', short: 'Dodie', car: 'taxi', s: 0.2, coat: [4, 0], top: [43, 52], grip: 38, nerve: 0.5, who: 'Drives a taxi all day and races it all night. Believes you once took a fare of hers.', ask: 'You had a fare off me at the port. Tall, two hats, wanted the Exchange. I have a very good memory for hats.', line: 'Meter is running.', by: 'Coming through! Official business! It is not!', over: 'That is the hat business all over again!', bump: 'That is coming off your tip!', won: 'That will be four credits sixty.', lost: 'Fine. Keep the man with the hats.' },
  { id: 'quill', name: 'Ask Quill', short: 'Quill', car: 'van', s: 0.6, coat: [12, 2], top: [47, 58], grip: 40, nerve: 0.8, who: 'Delivers parcels, and still has most of them in the back. Has not spoken to Moll Farthing since the business with the piano.', ask: 'If you hear something breaking, that is not the van. That is Mrs Oduya’s clock. She has been told Thursday.', line: 'Anybody here sign for a parcel?', by: 'Mind the piano!', over: 'You have not seen what I have got to get rid of!', bump: 'That was somebody’s birthday!', won: 'Delivered. First time this week.', lost: 'I had a piano in the back. Write that down somewhere.' },
  { id: 'moll', name: 'Moll Farthing', short: 'Moll', car: 'bike', s: 0.4, coat: [9, 5], top: [52, 64], grip: 47, nerve: 0.95, who: 'Mends bikes under the third arch. It was her piano.', ask: 'He said it fell off the van. A piano does not fall off a van. A piano is let go of.', line: 'I can hear your engine from here. I am so sorry for it.', by: 'On your left. No, your other left.', over: 'Enjoy it. It is rattling.', bump: 'I BUILT that!', won: 'Come by tomorrow. I will show you what was wrong with yours.', lost: 'Who did your engine? I want to shout at them, and then hire them.' },
  { id: 'vane', name: 'Perpetua Vane', short: 'Perpetua', car: 'sport', s: 0.3, coat: [6, 11], top: [55, 74], grip: 50, nerve: 0.4, who: 'Drove the number nine omnibus for forty-one years, on time, and has never forgiven it.', ask: 'Forty-one years at twenty-eight. Every stop. Do you know what that does to a person? Look at my foot. It has never once been all the way down.', line: 'Hold tight, please.', by: 'Ding ding.', over: 'I had a timetable for that!', bump: 'Move along inside!', won: 'Terminus. Everybody off.', lost: 'Late. I am LATE. How wonderful. So that is what it is like.' },
  { id: 'silas', name: 'Silas Overcroft', short: 'Silas', car: 'racer', s: 0.7, coat: [1, 3], top: [58, 84], grip: 54, nerve: 0.7, who: 'Owns a good deal of the street you are driving on. Perpetua once left him at a stop in the rain.', ask: 'I have bought this race twice. It is not the same as winning it. I had it looked into.', line: 'I could simply buy yours, you understand.', by: 'I own that corner, by the way.', over: 'How much? Seriously. How much?', bump: 'That is a listed vehicle!', won: 'Worth every credit, and I counted them.', lost: 'I had them build this to lose to nobody. I shall be writing to them.' },
  { id: 'pennant', name: 'Captain Lorne Pennant', short: 'Pennant', car: 'shrike', s: 0.5, coat: [0, 2], top: [61, 92], grip: 57, nerve: 0.6, who: 'Drives for the Paramount’s Own Motoring Display. Has never lost, because nobody has been allowed to win.', ask: 'The Display does not race. The Display demonstrates. You are welcome to be behind it.', line: 'By regulation the Display leaves first.', by: 'Keep to the right, citizen.', over: 'There is nobody in front of the Display! That is what the Display IS!', bump: 'That will be reported, in writing, in triplicate!', won: 'As scheduled.', lost: 'I shall have to telephone somebody. I do not know the number. Nobody has ever needed the number.' },
];
/** When he is gone so is the Display, and its captain has to find out whether he can drive. */
export const PENNANT_AFTER = { who: 'Used to drive for the Paramount’s Display. Now drives for himself, and is surprised every time.', ask: 'I asked them to stop letting me win. They said they had stopped weeks ago. I have never been so happy.', line: 'May the best one of us win. Is that how it goes?', by: 'I say, this is real!', over: 'Oh, well done. Oh, I do not like it at all. Again!', bump: 'Not to worry!', won: 'Nobody let me. You did not let me, did you?', lost: 'Beaten. By somebody better. It is rather restful.', car: 'taxi' as Van, coat: [12, 1] as const };
/** Chance of each of a field winning if nobody else joins in, for whoever takes bets: what they are good for, sharpened. */
export function odds(field: readonly Rival[]): number[] { const w = field.map((r) => Math.exp((r.top[0] * 0.5 + r.top[1] * 0.5 + r.grip * 0.35) / 7.5)), t = w.reduce((a, b) => a + b, 0); return w.map((q) => Math.max(1.2, Math.round((0.9 / (q / t)) * 10) / 10)); }
export const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${Math.floor((t * 10) % 10)}`;
export const place = (n: number) => ['1st', '2nd', '3rd'][n - 1] ?? `${n}th`;
