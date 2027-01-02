import { FIRM, FIRMS, type FirmId } from './firms';
import { freshPull, type Book, type Lot, type Pull } from './market';

/** What the Exchange remembers of the player. Short names, because it lives in the browser with everything else. */
export interface ExchangeSave {
  /** Account open. */ a: 0 | 1; /** At the bank, and when interest was last counted. */ c: number; t: number; /** Shares. */ b: Book; /** What has pushed prices, and how far each has been pushed by how things stand. */ p: Pull; l: number[]; /** Newest war news counted. */ w: number;
  /** Loan: owed, due, who stands behind it, and 0 in hand, 1 packing, 2 taken. */ o: { n: number; due: number; who: number; st: 0 | 1 | 2 } | null; ln: number; paid: number;
  /** In the box, by item. */ x: Record<string, number>; /** When each who gives tips last gave one, and what was heard. */ tt: Record<string, number>; h: { f: number; d: 1 | -1; by: number; at: number; who: string }[];
  /** Small things that are so. */ k: string[]; /** The ledger: 0 not seen, 1 a copy in the pocket, 2 gone to the public, 3 to the Ministry. */ led: 0 | 1 | 2 | 3; /** Orders given, best day in the pits, days worked there, slips run. */ n: number; best: number; days: number; slips: number;
  /** Words the top of the lean: 0 nothing, 1 plumb line hung, 2 certified straight. */ lean: 0 | 1 | 2;
}
export const freshSave = (): ExchangeSave => ({ a: 0, c: 0, t: 0, b: {}, p: freshPull(), l: FIRMS.map(() => 0), w: 0, o: null, ln: 0, paid: 0, x: {}, tt: {}, h: [], k: [], led: 0, n: 0, best: 0, days: 0, slips: 0, lean: 0 });
/** Mended where it lies. */
export function mendPurse(x: ExchangeSave): ExchangeSave {
  const F = freshSave(), n = (v: unknown, lo = 0, hi = 1e12) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : Math.min(hi, Math.max(lo, 0))), o = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {}), list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  x.a = x.a === 1 ? 1 : 0; x.c = Math.trunc(n(x.c)); x.t = n(x.t); x.w = n(x.w); for (const k of ['ln', 'paid', 'n', 'best', 'days', 'slips'] as const) x[k] = Math.trunc(n(x[k]));
  const b: Book = {}; for (const [id, l] of Object.entries(o(x.b))) { const q = list(l); if (!(id in FIRM) || q.length < 4 || !q.every((v) => typeof v === 'number' && Number.isFinite(v)) || !Math.trunc(q[0] as number)) continue; b[id as FirmId] = [Math.trunc(q[0] as number), Math.max(0, q[1] as number), Math.max(0, q[2] as number), q[3] as number] as Lot; } x.b = b;
  const p = o(x.p); x.p = { base: F.p.base.map((_, i) => n(list(p.base)[i], -4, 4)), log: list(p.log).filter((q): q is [number, number, number] => Array.isArray(q) && q.length === 3 && q.every((v) => typeof v === 'number' && Number.isFinite(v)) && !!FIRMS[q[1] as number]).slice(-40) }; x.l = F.l.map((_, i) => n(list(x.l)[i], -4, 4));
  const L = o(x.o); x.o = L.n ? { n: n(L.n, 1), due: n(L.due), who: Math.trunc(n(L.who, 0, 3)), st: (L.st === 1 || L.st === 2 ? L.st : 0) } : null;
  const nums = (v: unknown) => Object.fromEntries(Object.entries(o(v)).filter(([, q]) => typeof q === 'number' && Number.isFinite(q) && q > 0).slice(0, 60)) as Record<string, number>; x.x = nums(x.x); x.tt = nums(x.tt);
  x.h = list(x.h).map(o).filter((q) => !!FIRMS[q.f as number] && typeof q.who === 'string').slice(0, 8).map((q) => ({ f: q.f as number, d: q.d === -1 ? -1 : 1, by: n(q.by), at: n(q.at), who: q.who as string }));
  x.k = [...new Set(list(x.k).filter((q): q is string => typeof q === 'string'))].slice(0, 80); x.led = ([1, 2, 3] as const).find((v) => v === x.led) ?? 0; x.lean = ([1, 2] as const).find((v) => v === x.lean) ?? 0; return x;
}
