import { WARD_IDS, wardOf, type WardId } from '../../../universe/capital';
import { CHAPTERS, chapterOf, freshTale, has, mendTale, nextOf, type City, type Job, type Next, type Tale } from '../../../universe/capital/rising/tale';
import { WHO, type Who } from '../../../universe/capital/rising/words';
import type { TalkOption } from '../../../ui/talk';
import type { Ctx } from '../../field';
import { reignOf } from '../reign';

/** What the Rising remember of the player. */
const mended = new WeakSet<object>();
export function taleOf(c: Pick<Ctx, 'bag'>): Tale { const b = c.bag<Tale>('prime-rising', freshTale); if (!mended.has(b)) { mendTale(b); mended.add(b); } return b; }
export const cityOf = (c: Ctx): City => { const R = reignOf(c); return { side: R.side, end: R.end, grip: (w) => R.grip(w), did: (k) => R.did(k), moon: (i) => R.moon(i as 0 | 1 | 2) }; };
export const hereOf = (c: Ctx): WardId | null => (c.city?.layout && !c.city.layout.empty ? wardOf(c.city.layout, c.near) : null);
export const nextFor = (c: Ctx): Next | null => nextOf(cityOf(c), taleOf(c), hereOf(c));
/** Something of ours has been done: written down, counted with everybody else's, and felt in the wards. */
export function did(c: Ctx, j: Job, sway: Partial<Record<WardId, number>> = {}, all = 0, why?: string) {
  const t = taleOf(c), R = reignOf(c), first = !has(t, j); if (first) t.did.push(j); if (['air', 'van', 'train', 'curtain', 'chalk'].includes(j)) R.do(`rising.${j}`); if (all) for (const w of WARD_IDS) R.sway(w, all, why); for (const [w, n] of Object.entries(sway)) R.sway(w as WardId, n, why); c.keep(); turnPage(c); return first;
}
/** Goes on to the next chapter if it is time. Says so once. */
export function turnPage(c: Ctx, quiet = false): boolean {
  const t = taleOf(c), R = reignOf(c), n = chapterOf(cityOf(c), t); if (n <= t.ch) { if (R.side === 'rising' && !R.end && R.step() !== t.ch) R.step(t.ch); return false; } t.ch = n; if (R.side === 'rising' && !R.end) R.step(n); c.keep(); if (!quiet && !R.end) { const q = CHAPTERS[n]!; c.announce(q.name, q.sub, 6); c.audio.chime(50, 0.7, 4); } return true;
}
export function join(c: Ctx) { const t = taleOf(c), R = reignOf(c); t.seen = 1; R.join('rising'); R.step(Math.max(1, t.ch)); c.keep(); if (!turnPage(c)) { const q = CHAPTERS[Math.max(1, t.ch)]!; c.announce(q.name, q.sub, 6); } }
export type Opt = TalkOption;
export const shut = (c: Ctx) => () => c.talk.close();
/** Somebody of ours says something. */
export function chat(c: Ctx, who: Who | { name: string; title: string; css?: string }, line: string, options: Opt[] = [], bye: string | null = 'Goodbye', radio = false) { const w = typeof who === 'string' ? WHO[who] : who; c.audio.blip(); c.talk.open({ name: w.name, title: w.title, css: w.css ?? '#ffb27a', radio, line, options: [...options, ...(bye ? [{ label: bye, pick: shut(c) }] : [])] }); }
export { has };
