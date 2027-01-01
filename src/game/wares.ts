import { WARDS } from '../universe/capital/wards';
import { BOOKS, GOOD, SLOTS, spentBy, verbOf, type Slot } from '../universe/goods';
import { BOOSTS, kinSave, type BoostId } from '../universe/enclave-life';
import { FRAME } from '../universe/smallarms';
import type { Ctx } from './field';

/**
 * What things from shops do once they are yours (universe/goods.ts says what they are). Wearing, eating and reading need nothing but the
 * player; what walks, flies or goes bang is put out by the layer that is there wherever one can stand (steads/layers/wares).
 */
export interface Wardrobe { on: Partial<Record<Slot, string>> }
export const wardrobe = (c: Pick<Ctx, 'bag'>): Wardrobe => { const w = c.bag<Wardrobe>('wardrobe', () => ({ on: {} })); if (typeof w.on !== 'object' || !w.on) w.on = {}; for (const s of SLOTS) { const g = w.on[s] && GOOD[w.on[s]!]; if (w.on[s] && !(g && 'wear' in g.does && g.does.wear === s)) delete w.on[s]; } return w; };
/** Whoever can put a thing out on the ground: says whether it did. */
export interface Stage { out(id: string): string | null; can(id: string): string | null }
let host: Ctx | null = null, stage: Stage | null = null;
/** Told by the layer, whenever there is ground to stand on. */
export function stagedBy(c: Ctx, s: Stage) { host = c; stage = s; dress(c); return () => { if (stage === s) stage = null; }; }
/** Everything worn, on the android. */
export function dress(c: Ctx, trying?: string) { const w = wardrobe(c).on, t = c.deals.p.town, on: Partial<Record<Slot, string>> = { ...w }, g = trying ? GOOD[trying] : undefined; if (g && 'wear' in g.does) on[g.does.wear] = g.id; c.armed.attire(Object.values(on).filter((x): x is string => !!x)); c.armed.dress(t.scarf, t.coat); }
/** Puts something on, or takes it off if it is on. Scarves and coats are also what the town knows one by. */
export function wear(c: Ctx, id: string): string {
  const g = GOOD[id]; if (!g || !('wear' in g.does)) return ''; const W = wardrobe(c), s = g.does.wear, off = W.on[s] === id; if (off) delete W.on[s]; else W.on[s] = id;
  const T = c.deals.p.town, v = off ? null : ([...g.tint] as [number, number, number]); if (s === 'coat') T.coat = v; if (s === 'neck') T.scarf = v; c.keep(); dress(c); c.audio.confirm(); return off ? `You take off the ${g.name.toLowerCase()}` : `You are wearing the ${g.name.toLowerCase()}`;
}
export const isWorn = (c: Pick<Ctx, 'bag'>, id: string) => { const g = GOOD[id]; return !!g && 'wear' in g.does && wardrobe(c).on[g.does.wear] === id; };
/** What to call the button. */
export function verb(id: string): string { const g = GOOD[id]; return g && host && isWorn(host, id) ? 'Take off' : (g && verbOf(g.does)) || 'Use'; }
/** Sold or given away while it was on. */
export function gone(c: Ctx, id: string) { if (!(c.deals.p.pack[id]! > 0) && isWorn(c, id)) wear(c, id); }
export function eat(c: Ctx, id: string): string | null {
  const g = GOOD[id]; if (!g || !('eat' in g.does)) return null; const e = g.does.eat, k = c.armed.kit, w = c.walker;
  k.hull = Math.min(FRAME.hull, k.hull + FRAME.hull * (e.hull ?? 0)); k.shield = Math.min(k.room, k.shield + k.room * (e.shield ?? 0)); if (w) { w.fuel = Math.min(1, w.fuel + (e.fuel ?? 0)); if (e.float) w.loft = e.float; }
  if (e.boost) { const p = c.deals.p, b = e.boost as BoostId; kinSave(p).boosts[b] = p.clock + BOOSTS[b].secs; } c.audio.munch(); return g.does.say;
}
/** Why it cannot be used just now, or null. */
export function whyNotWare(id: string): string | null {
  const g = GOOD[id]; if (!g) return 'You cannot use this item'; if (!host) return 'You can use this once you have landed'; const d = g.does;
  if ('keep' in d) return 'This is for a shelf at home'; if ('wear' in d || 'read' in d) return null; if (!host.walker) return 'You can only use this on foot';
  return 'eat' in d ? null : stage ? stage.can(id) : 'There is no room for this here';
}
/** Uses one. Returns what to say about it, or null if nothing came of it. Takes it out of the pack if that is the end of it. */
export function useWare(id: string): string | null {
  const g = GOOD[id], c = host; if (!g || !c || whyNotWare(id)) return null; const d = g.does, P = c.deals.p.pack, spend = () => { if (!(P[id]! -= 1)) delete P[id]; };
  if ('wear' in d) return wear(c, id); if ('read' in d) { c.read(g.name, d.read === 'metropole' ? Object.values(WARDS).map((w) => `${w.name}. ${w.about}`).join('\n') : BOOKS[d.read] ?? 'The pages have stuck together.'); return `You read ${g.name}`; }
  if ('eat' in d) { spend(); return eat(c, id); } if ('toy' in d || 'pet' in d) { const s = stage!.out(id); if (s && 'toy' in d && spentBy(d)) spend(); return s; } return null;
}
