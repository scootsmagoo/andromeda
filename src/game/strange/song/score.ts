/**
 * The piece itself: who plays what, and when. No sound and no pictures here, only numbers, so that the ground, the lights and the
 * instruments all read from the same page. Beats are quarter notes. A round is eight bars, and the music stops a bar and a half before the end of it.
 */
export type Part = 'bell' | 'drum' | 'bass' | 'string' | 'choir';
export const PARTS: readonly Part[] = ['bell', 'drum', 'bass', 'string', 'choir'];
export const BPM = 72, SPB = 60 / BPM, BAR = 4, ROUND = 32;
/** The beat of the round it always stops at, with the tune hanging on the note before home. */
export const STOP = 26;
export type Move = 'coming' | 'feet' | 'low' | 'long' | 'breath' | 'quiet';
export type End = 'home' | 'away' | 'again' | 'yours';
export const ENDS: readonly End[] = ['home', 'away', 'again', 'yours'];
/** Beats the last performance takes, from the first note to the last person getting their coat. */
export const FINALE = 50;
/** What a voice is made of; `part` is who it belongs to. */
export type Voice = 'chime' | 'box' | 'thud' | 'wood' | 'skin' | 'pipe' | 'pluck' | 'bow' | 'ah' | 'gong';
export interface Ev { t: number; d: number; part: Part; v: Voice; m: number; vel: number; /** The tune, as opposed to what goes on round it. */ lead?: boolean }
interface Chord { b: number; n: readonly number[] }
type Tune = readonly (readonly [t: number, m: number, d: number])[];

const c = (b: number, ...n: number[]): Chord => ({ b, n });
/** D major with the fourth pushed up, and one chord in every round borrowed from somewhere sadder. Every movement hangs on the same A at the stop. */
const CHORDS: Record<Move, readonly Chord[]> = {
  coming: [c(38, 57, 62, 64, 66), c(35, 57, 61, 62, 66), c(43, 59, 61, 62, 66), c(45, 57, 62, 64, 69), c(42, 57, 61, 64, 66), c(34, 57, 62, 64, 65), c(33, 55, 59, 61, 64)],
  feet: [c(35, 57, 61, 62, 66), c(40, 55, 59, 62, 66), c(43, 59, 61, 62, 66), c(42, 57, 61, 64, 66), c(40, 55, 59, 62, 64), c(34, 57, 62, 64, 65), c(33, 55, 59, 61, 64)],
  low: [c(38, 57, 62, 66, 69), c(38, 55, 60, 64, 67), c(38, 55, 58, 62, 67), c(38, 54, 57, 62, 66), c(38, 58, 62, 65, 69), c(41, 57, 60, 65, 69), c(33, 57, 61, 64, 67)],
  long: [c(43, 59, 62, 66, 69), c(43, 57, 61, 64, 69), c(42, 57, 61, 64, 69), c(35, 57, 61, 62, 66), c(40, 55, 59, 62, 66), c(34, 57, 62, 65, 69), c(33, 55, 61, 64, 66)],
  breath: [c(35, 57, 61, 62, 66), c(43, 57, 59, 62, 66), c(42, 57, 62, 64, 69), c(40, 57, 59, 62, 67), c(31, 58, 62, 64, 67), c(33, 57, 61, 64, 66), c(33, 57, 61, 64, 69)],
  quiet: [c(38, 57, 62, 64, 66), c(38, 57, 62, 64, 66), c(43, 59, 62, 66, 69), c(43, 59, 62, 66, 69), c(35, 57, 62, 66, 69), c(34, 57, 62, 64, 65), c(33, 57, 61, 64, 67)],
};
/** The question everybody goes home humming: up a fourth, a step, a step. */
export const MOTIF: readonly number[] = [69, 74, 76, 78];
const TUNES: Record<Move, Tune> = {
  coming: [[0, 69, 1], [1, 74, 1], [2, 76, 1], [3, 78, 3], [6, 76, 1], [7, 74, 1], [8, 71, 1], [9, 74, 1], [10, 73, 2], [12, 76, 3], [15, 74, 1], [16, 81, 1.5], [17.5, 78, 0.5], [18, 76, 1], [19, 73, 1], [20, 74, 2], [22, 77, 1], [23, 76, 1], [24, 73, 2]],
  feet: [[0, 78, 0.75], [0.75, 76, 0.75], [1.5, 74, 0.5], [2, 71, 2], [4, 67, 0.75], [4.75, 71, 0.75], [5.5, 74, 0.5], [6, 78, 2], [8, 69, 0.5], [8.5, 74, 0.5], [9, 76, 0.5], [9.5, 78, 2.5], [12, 73, 0.75], [12.75, 76, 0.75], [13.5, 81, 0.5], [14, 78, 2], [16, 79, 1], [17, 78, 1], [18, 76, 1], [19, 74, 1], [20, 77, 2], [22, 74, 1], [23, 70, 1], [24, 73, 2]],
  low: [[0, 57, 2], [2, 62, 2], [4, 64, 3], [7, 60, 1], [8, 58, 3], [11, 57, 1], [12, 54, 1], [13, 57, 1], [14, 62, 2], [16, 65, 3], [19, 62, 1], [20, 60, 2], [22, 64, 2], [24, 61, 2]],
  long: [[0, 74, 1], [1, 78, 1], [2, 81, 1], [3, 85, 2], [5, 83, 1], [6, 81, 1], [7, 76, 1], [8, 81, 2], [10, 78, 1], [11, 76, 1], [12, 78, 3], [15, 74, 1], [16, 83, 2], [18, 81, 1], [19, 79, 1], [20, 77, 1.5], [21.5, 81, 0.5], [22, 86, 2], [24, 85, 2]],
  breath: [[0, 78, 3], [3, 76, 1], [4, 74, 3], [7, 76, 1], [8, 78, 2], [10, 81, 2], [12, 79, 2], [14, 76, 2], [16, 76, 1], [17, 74, 1], [18, 70, 2], [20, 69, 1], [21, 73, 1], [22, 78, 2], [24, 76, 2]],
  quiet: [[0, 69, 2], [2, 74, 2], [4, 76, 2], [6, 78, 4], [12, 69, 2], [14, 74, 2], [16, 76, 2], [18, 78, 3], [22, 77, 1], [23, 76, 1], [24, 73, 2]],
};
/** Who carries the tune in each. If they are not back yet, the bells do it, and are very decent about it. */
const LEAD: Record<Move, [Part, Voice]> = { coming: ['bell', 'chime'], feet: ['bell', 'box'], low: ['bass', 'pipe'], long: ['string', 'bow'], breath: ['choir', 'ah'], quiet: ['bell', 'box'] };

/** What everybody does under the tune for one bar of `len` beats. */
function under(out: Ev[], at: number, len: number, ch: Chord, have: ReadonlySet<Part>, mv: Move, loud = 1) {
  const n = ch.n, add = (t: number, d: number, part: Part, v: Voice, m: number, vel: number) => { if (t < len) out.push({ t: at + t, d: Math.min(d, len - t), part, v, m, vel: vel * loud }); };
  if (have.has('bell')) for (let i = 0; i < 4; i++) add(i + 0.5, 1.5, 'bell', 'box', n[[0, 2, 3, 1][i]!]! + 12, mv === 'quiet' ? 0.12 : 0.24);
  if (mv === 'quiet') return;
  if (have.has('drum')) {
    const busy = mv === 'feet';
    add(0, 2, 'drum', 'thud', 38, 0.9); add(2.5, 1, 'drum', 'thud', 38, 0.42); add(1, 0.5, 'drum', 'wood', 79, 0.4); add(3, 0.5, 'drum', 'wood', 84, 0.46); add(2, 1.4, 'drum', 'skin', 50, 0.5);
    if (busy) { add(0.75, 0.4, 'drum', 'wood', 74, 0.3); add(1.5, 0.4, 'drum', 'skin', 57, 0.42); add(3.5, 0.4, 'drum', 'skin', 54, 0.4); add(3.75, 0.25, 'drum', 'wood', 79, 0.26); }
  }
  if (have.has('bass')) { add(0, 3.6, 'bass', 'pipe', ch.b, 0.8); add(2, 1.9, 'bass', 'pipe', ch.b + 12, 0.34); }
  if (have.has('string')) { n.forEach((m, i) => add(0, len, 'string', 'bow', m, 0.3 - 0.03 * i)); for (let i = 0; i < 8; i++) add(i / 2, 1, 'string', 'pluck', n[[0, 1, 2, 3, 2, 3, 1, 2][i]!]! + (i > 3 ? 12 : 0), mv === 'long' ? 0.34 : 0.2); }
  if (have.has('choir')) n.forEach((m, i) => { if (i) add(0, len, 'choir', 'ah', m + (i === 1 ? 12 : 0), mv === 'breath' ? 0.44 : 0.3); });
}
function sing(out: Ev[], tune: Tune, part: Part, v: Voice, vel: number, up = 0) { for (const [t, m, d] of tune) out.push({ t, d, part, v, m: m + up, vel, lead: true }); }

/** One round of a movement, with whoever has come back so far. It stops where it stops. */
export function round(mv: Move, have: ReadonlySet<Part>, on = false): Ev[] {
  const out: Ev[] = [], ch = CHORDS[mv]; if (!have.size) return out;
  const last = on ? 8 : 7;
  for (let i = 0; i < last; i++) under(out, i * BAR, i === 6 && !on ? STOP - 24 : BAR, ch[i] ?? c(33, 57, 62, 64, 69), have, mv);
  const [p, v] = LEAD[mv], ok = have.has(p); sing(out, TUNES[mv], ok ? p : 'bell', ok ? v : 'chime', ok ? 0.75 : 0.7);
  if (mv !== 'quiet' && have.has('string') && p !== 'string') sing(out, TUNES[mv].filter(([t]) => t >= 12), 'string', 'bow', 0.34);
  if (mv !== 'quiet' && ok && p !== 'bell') sing(out, TUNES[mv].filter(([t]) => t < 12 || t >= 20), 'bell', 'box', 0.3, p === 'bass' ? 12 : 0);
  if (on) out.push({ t: 28, d: 2, part: 'bell', v: 'chime', m: 76, vel: 0.5, lead: true }, { t: 30, d: 2, part: 'bell', v: 'chime', m: 71, vel: 0.5, lead: true });
  return out.sort((a, b) => a.t - b.t);
}

// ---- The last page

/** The seven notes on the keys 1 to 7, for whoever writes their own. */
export const KEYS: readonly number[] = [74, 76, 78, 79, 81, 83, 85];
const YOURS_AT = [24, 25, 26, 28, 29, 30, 32] as const;
const TRIADS: readonly Chord[] = [c(38, 57, 62, 64, 66), c(35, 57, 62, 66, 69), c(43, 59, 62, 66, 67), c(33, 57, 61, 64, 67), c(40, 55, 59, 62, 64), c(42, 57, 61, 64, 66)];
const fits = (ch: Chord, m: number) => ch.n.some((x) => (x - m) % 12 === 0);
/** The first chord that is happy with both, or at least with the second. */
export function under2(a: number, b: number, not?: Chord): Chord { const ok = TRIADS.filter((t) => t !== not); return ok.find((t) => fits(t, a) && fits(t, b)) ?? ok.find((t) => fits(t, b)) ?? TRIADS[0]!; }
const rest = (last: number) => [TRIADS[0]!, TRIADS[2]!, TRIADS[1]!].find((t) => fits(t, last)) ?? c(35, 57, 61, 62, 66);

const TAIL: Record<Exclude<End, 'yours'>, { ch: readonly Chord[]; tune: Tune }> = {
  // The leading note goes where it always wanted to.
  home: { ch: [c(33, 57, 61, 64, 67), c(33, 55, 59, 62, 69), c(38, 57, 62, 66, 69), c(43, 59, 62, 66, 69), c(38, 57, 62, 66, 69), c(38, 62, 66, 69, 74)], tune: [[24, 73, 1], [25, 76, 1], [26, 81, 2], [28, 83, 1], [29, 81, 1], [30, 78, 1], [31, 76, 1], [32, 74, 4], [36, 78, 2], [38, 76, 2], [40, 69, 1], [41, 74, 1], [42, 76, 1], [43, 78, 1], [44, 86, 5]] },
  // It goes past, and out.
  away: { ch: [c(33, 57, 61, 64, 67), c(34, 57, 62, 64, 65), c(36, 55, 59, 64, 66), c(43, 57, 59, 62, 66), c(38, 56, 59, 64, 71), c(38, 59, 64, 68, 73)], tune: [[24, 73, 1], [25, 76, 1], [26, 78, 1], [27, 81, 1], [28, 88, 2], [30, 86, 2], [32, 83, 2], [34, 78, 1], [35, 79, 1], [36, 81, 2], [38, 85, 2], [40, 88, 2], [42, 90, 2], [44, 95, 5]] },
  // It turns round, and there is the beginning.
  again: { ch: [c(33, 57, 61, 64, 67), c(42, 57, 61, 64, 66), c(43, 59, 61, 62, 66), c(45, 57, 62, 64, 69), c(38, 57, 62, 64, 66), c(38, 57, 62, 64, 66)], tune: [[24, 73, 1], [25, 74, 1], [26, 76, 2], [28, 78, 1], [29, 76, 1], [30, 73, 2], [32, 71, 1], [33, 74, 1], [34, 73, 2], [36, 76, 3], [39, 74, 1], [40, 69, 1], [41, 74, 1], [42, 76, 1], [43, 78, 3], [47, 69, 3]] },
};
/** The whole thing, properly, once. `own`: seven of the keys, 0 to 6, for `yours`. */
export function finale(end: End, own: readonly number[] = [4, 0, 1, 2, 4, 1, 0]): Ev[] {
  const all = new Set(PARTS), out: Ev[] = [], ch = CHORDS.coming; for (let i = 0; i < 6; i++) under(out, i * BAR, BAR, ch[i]!, all, 'coming', 0.75 + 0.08 * i);
  const T = TUNES.coming.filter(([t]) => t < 24); sing(out, T, 'bell', 'chime', 0.6); sing(out, T.filter(([t]) => t >= 8), 'string', 'bow', 0.55); sing(out, T.filter(([t]) => t >= 16), 'choir', 'ah', 0.6);
  let tune: Tune, chords: readonly Chord[];
  if (end === 'yours') {
    const n = YOURS_AT.map((_, i) => KEYS[own[i] ?? 0]!), a = under2(n[0]!, n[2]!), b = under2(n[3]!, n[5]!, a), z = rest(n[6]!);
    // They play it, and then everybody plays it.
    tune = [...YOURS_AT.map((t, i) => [t, n[i]!, i === 6 ? 4 : (YOURS_AT[i + 1]! - t)] as const), ...YOURS_AT.map((t, i) => [t + 12, n[i]! + (i > 3 ? 12 : 0), i === 6 ? 5 : (YOURS_AT[i + 1]! - t)] as const)]; chords = [a, b, z, a, b, z];
  } else ({ tune, ch: chords } = TAIL[end]);
  chords.forEach((q, i) => under(out, 24 + i * BAR, i === 5 ? 6 : BAR, q, all, 'coming', i > 1 ? 1.15 : 1));
  sing(out, tune, 'bell', 'chime', 0.72); sing(out, tune.filter(([t]) => t >= 26), 'string', 'bow', 0.6); sing(out, tune.filter(([t]) => t >= 32), 'choir', 'ah', 0.66); sing(out, tune.filter(([t]) => t >= 32), 'bass', 'pipe', 0.3, -24);
  for (const t of [0, 16, 32, 44]) out.push({ t, d: 6, part: 'drum', v: 'gong', m: 38, vel: t === 32 || t === 44 ? 1 : 0.6 });
  return out.sort((x, y) => x.t - y.t);
}

// ---- Reading the page

export const beatOf = (b: number) => ((b % ROUND) + ROUND) % ROUND;
/** Whether there is sound on this beat of the round. */
export const sounding = (b: number) => beatOf(b) < STOP;
/** 1 while the music goes on, falling to 0 in the half beat after it stops, and up again on the downbeat. */
export function breath(b: number, ever = false): number { if (ever) return 1; const t = beatOf(b); return t < STOP ? Math.min(1, t / 0.35 + 0.15) : Math.max(0, 1 - (t - STOP) / 0.6); }
/** Notes the player's feet play: up and down whatever chord is going, so nobody can tread on a wrong one. */
export function footnote(mv: Move, b: number, k: number): number { const t = beatOf(b), ch = CHORDS[mv][Math.min(6, Math.floor(t / BAR))]!, n = ch.n, w = [0, 1, 2, 3, 2, 1][((k % 6) + 6) % 6]!; return n[w]! + 12; }
export const chordAt = (mv: Move, b: number): readonly number[] => CHORDS[mv][Math.min(6, Math.floor(beatOf(b) / BAR))]!.n;
