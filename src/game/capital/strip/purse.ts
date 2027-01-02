import type { Ctx } from '../kit';
import { bookOf } from './house';
import type { Purse } from './tables';

/** What each of those who sit at cards has left to lose this shift, kept in the same book as how often they have lost it. */
export function purseOf(c: Ctx, each: number): Purse {
  const b = bookOf(c), rec = (id: string) => { const q = (b.faces[`p${id}`] ??= [b.s, 0]); if (q[0] !== b.s) { q[0] = b.s; q[1] = 0; } return q; };
  return { left: (id) => each - rec(id)[1], took: (id, n) => { rec(id)[1] += n; c.keep(); }, hand: (id, won) => { const q = (b.faces[id] ??= [0, 0]); q[won ? 0 : 1]++; c.keep(); } };
}
