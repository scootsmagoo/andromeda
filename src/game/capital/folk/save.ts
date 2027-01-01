import { PEOPLE_IDS } from '../../../universe/peoples';
import type { Ctx } from '../../field';

/** What the peoples' wards remember of the player, all three together: whose food they have eaten, whom they have named, and numbers by a word. */
export interface FolkSave { ate: string[]; names: string[]; n: Record<string, number> }
export const freshFolk = (): FolkSave => ({ ate: [], names: [], n: {} });
export function mendFolk(x: FolkSave): FolkSave {
  const words = (v: unknown, most: number, long: number) => (Array.isArray(v) ? v.filter((q): q is string => typeof q === 'string' && q.length > 0).map((q) => q.slice(0, long)).slice(-most) : []), n: Record<string, number> = {};
  if (x.n && typeof x.n === 'object' && !Array.isArray(x.n)) for (const [k, v] of Object.entries(x.n).slice(0, 60)) if (typeof v === 'number' && Number.isFinite(v)) n[k.slice(0, 16)] = v; x.ate = [...new Set(words(x.ate, 40, 12))].filter((w) => (PEOPLE_IDS as readonly string[]).includes(w)); x.names = words(x.names, 12, 16); x.n = n; return x;
}
const mended = new WeakSet<object>();
export function folkSave(c: Pick<Ctx, 'bag'>): FolkSave { const b = c.bag<FolkSave>('prime-folk', freshFolk); if (!mended.has(b)) { mendFolk(b); mended.add(b); } return b; }
/** Does a deed, and says how much it is worth this time: all of it the first time, a third the next few, and then hardly anything. */
export const worth = (times: number) => (times <= 1 ? 1 : times <= 4 ? 0.34 : 0.1);
