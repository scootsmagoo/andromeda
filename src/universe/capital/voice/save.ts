/** What the Voice remembers. Short names: it lives in the browser with everything else. Times are seconds of play. */
export interface VoiceSave {
  /** The player’s cut of the news, packed, and until when it runs. */ c: number[]; ct: number;
  /** The transmitter: what goes out (0 nothing, 1 the real recordings, 2 the player’s own words, 3 quiet), the three things said, and until when. */ s: 0 | 1 | 2 | 3; w: number[]; st: number;
  /** The front page: three slugs, and until when. */ p: number[]; pt: number;
  /** Something the player said on the air, and until when it is repeated. */ q: string; qt: number;
  /** Weather the player has given out (0 none, 1 his, 2 as it is, 3 snow), and until when. */ we: 0 | 1 | 2 | 3; wt: number;
  /** Small things that are so, and counts. */ k: string[]; n: Record<string, number>;
}
export const freshVoice = (): VoiceSave => ({ c: [], ct: 0, s: 0, w: [], st: 0, p: [], pt: 0, q: '', qt: 0, we: 0, wt: 0, k: [], n: {} });
/** Mended where it lies. */
export function mendVoice(x: VoiceSave): VoiceSave {
  const t = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0), ints = (v: unknown, most: number) => (Array.isArray(v) ? v : []).filter((q): q is number => Number.isInteger(q) && q >= 0 && q < 400).slice(0, most), pick = <T extends number>(v: unknown, of: readonly T[]) => of.find((q) => q === v) ?? of[0]!;
  x.c = ints(x.c, 4); x.w = ints(x.w, 3); x.p = ints(x.p, 3); for (const k of ['ct', 'st', 'pt', 'qt', 'wt'] as const) x[k] = t(x[k]); x.s = pick(x.s, [0, 1, 2, 3] as const); x.we = pick(x.we, [0, 1, 2, 3] as const); x.q = typeof x.q === 'string' ? x.q.slice(0, 160) : '';
  x.k = [...new Set((Array.isArray(x.k) ? x.k : []).filter((q): q is string => typeof q === 'string'))].slice(0, 60); x.n = Object.fromEntries(Object.entries(typeof x.n === 'object' && x.n && !Array.isArray(x.n) ? x.n : {}).filter(([, v]) => typeof v === 'number' && Number.isFinite(v)).slice(0, 40)); return x;
}
