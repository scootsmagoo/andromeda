import type { Ctx } from '../field';
import { reignOf, type Reign } from './reign';
import { metropole, type Metropole, type WardId } from '../../universe/capital';
import type { PlanetBody } from '../../render/planet';
import { rollOf } from '../steads/roll';
import { spotKey } from '../field';

/**
 * What to do next on Venar Prime, and what is on. The map of the Metropole, its page and the people at the ports read it from here.
 *
 * A story or a ward puts a light file `src/game/capital/<folder>/next.ts` beside its own (no drawing in it: it is fetched from any star,
 * long before anybody lands) and default-exports a `Teller`:
 *
 *   export default { id: 'rising', name: 'Getting him out', next: (c, R) => (R.side !== 'rising' || R.end ? null
 *     : { title: 'Meet Oda Crook', todo: 'She is in the back room of The Bent Spoon.', plot: 'teahouse' }) } satisfies Teller;
 *
 * Or calls `tells(teller)` from anywhere; the same id again takes the place of the first. Asked when a page is drawn, never every frame.
 */
export interface Next {
  /** As a goal: 'Open the gate at Belvedere'. */ title: string; /** Where and how, in one plain sentence. */ todo: string;
  /** Where that is: a plot of the Metropole, or one of the three moons, or any key of the Places list. None: wherever one is. */ plot?: string; moon?: 0 | 1 | 2; key?: string;
  /** How far along the story is, from 0 to 1, if it can be said. */ far?: number;
}
/** Something that happens at hours of its own. */
export interface Showing { name: string; /** One plain sentence. */ what: string; plot: string; /** Hours of the local day, 0 to 24. `till` may be smaller than `from`: over midnight. */ from: number; till: number; /** Every so many hours from `from` till `till`, and how long each is. */ every?: number; last?: number }
export interface Teller {
  /** Own word. */ id: string; /** The story, or whoever wants something, by name. */ name: string;
  /** The step one is on, or null when there is none: not begun, over, or not one's side. */ next?(c: Ctx, R: Reign): Next | null;
  /** What goes on at fixed hours. */ showings?: readonly Showing[] | ((c: Ctx, R: Reign) => readonly Showing[]);
  /** The greater, the sooner it is named. Stories 10 (usual for a file called rising or regime), a ward's own errand 0. */ weight?: number;
}
const TELLERS = new Map<string, Teller>(), FILES = import.meta.glob<{ default: Teller }>('./*/next.ts'); let fetched: Promise<void> | null = null;
export function tells(t: Teller) { TELLERS.set(t.id, t); }
/** Everybody's file, once. */
export const fetchTellers = () => (fetched ??= Promise.all(Object.values(FILES).map((f) => f().then((m) => { if (!TELLERS.has(m.default.id)) tells(m.default); }))).then(() => {}));
const weight = (t: Teller) => t.weight ?? (t.id === 'rising' || t.id === 'regime' ? 10 : 0);
/** Every step somebody is waiting for the player to take, the stories' first. Whoever throws says nothing. */
export function nexts(c: Ctx): (Next & { from: string; id: string })[] {
  const R = reignOf(c); return [...TELLERS.values()].sort((a, b) => weight(b) - weight(a)).flatMap((t) => { try { const n = t.next?.(c, R); return n ? [{ ...n, from: t.name, id: t.id }] : []; } catch { return []; } });
}
export function showings(c: Ctx): Showing[] { const R = reignOf(c); return [...TELLERS.values()].flatMap((t) => { try { return [...((typeof t.showings === 'function' ? t.showings(c, R) : t.showings) ?? [])]; } catch { return []; } }); }
/** Whether it is on at an hour, and if not, hours until it is. */
export function onAt(s: Showing, hour: number): number {
  const wrap = (h: number) => ((h % 24) + 24) % 24, len = wrap(s.till - s.from) || 24, into = wrap(hour - s.from);
  if (into >= len) return 24 - into; if (!s.every) return 0;
  const k = into % s.every; if (k < (s.last ?? 0.5)) return 0; const wait = s.every - k; return into + wait < len ? wait : 24 - into;
}
/** The key a plot has on the Places list, and as `c.travel` wants it. */
export function plotKey(b: PlanetBody, plot: string): string | null { const s = rollOf(b).finish().find((q) => q.plot?.def.id === plot); return s ? spotKey(b.def.id, s.id) : null; }
export type { Metropole, WardId };
export { metropole };
