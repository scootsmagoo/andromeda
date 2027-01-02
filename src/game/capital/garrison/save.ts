import type { Ctx } from '../../field';

/** What the Garrison remembers of the player. Small, and mended if it is not what it should be. */
export interface GarrisonSave {
  /** Ways into the hearts of the third file: letters, pay, match. */ hearts: string[]; /** Letters handed over, one bit each, and whether the sack has been got. */ post: number; sack: number;
  /** Eleven weeks' pay: 0 in the Powder House, 1 on the player, 2 with the guards, 3 spent. */ pay: number;
  /** Seconds round the course, and the best string on the range. 0 is never. */ best: number; shots: number; /** Seconds round the walker course. */ walk: number;
  /** The prison: who has been talked to, what there is for the plan, how many have been let out altogether, and how often the player has faced the corner. */ met: string[]; plan: string[]; freed: number; corner: number; /** Seconds of play when the cells were last emptied. */ empty: number; way: string;
  /** The third file: 0 in step, 1 has made up its mind, 2 has had it made up for it. */ file: number; /** Seconds of play until which the alarm is up at the Powder House. */ hue: number;
}
export const freshGarrison = (): GarrisonSave => ({ hearts: [], post: 0, sack: 0, pay: 0, best: 0, shots: 0, walk: 0, met: [], plan: [], freed: 0, corner: 0, empty: 0, way: '', file: 0, hue: 0 });
export function mendGarrison(x: GarrisonSave): GarrisonSave {
  const f = freshGarrison() as unknown as Record<string, unknown>, b = x as unknown as Record<string, unknown>;
  for (const k of Object.keys(f)) { const w = f[k], v = b[k]; if (typeof w === 'number') b[k] = typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0; else if (typeof w === 'string') b[k] = typeof v === 'string' ? v : ''; else b[k] = Array.isArray(v) ? [...new Set(v.filter((q) => typeof q === 'string'))].slice(0, 20) : []; }
  x.pay = Math.min(3, Math.round(x.pay)); x.file = Math.min(2, Math.round(x.file)); x.post = Math.round(x.post) & 31; return x;
}
const mended = new WeakSet<object>();
export function garrison(c: Pick<Ctx, 'bag'>): GarrisonSave { const b = c.bag<GarrisonSave>('prime-garrison', freshGarrison); if (!mended.has(b)) { mendGarrison(b); mended.add(b); } return b; }
/** Notes something down once. True if it is news. */
export function note(c: Pick<Ctx, 'bag' | 'keep'>, at: 'hearts' | 'met' | 'plan', w: string) { const l = garrison(c)[at]; if (l.includes(w)) return false; l.push(w); c.keep(); return true; }
