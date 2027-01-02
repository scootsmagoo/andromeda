import type { Ctx } from '../../field';
import { BOUNDS, FAIR, HOME, GONE, nthAt, openAt, sailing, stageAt, type Bound, type Sailing, type Stage } from '../../../universe/capital/launch/timetable';
import { reignOf } from '../reign';

/**
 * The Launch Fields, for whoever else has business there. Light enough to import from anywhere:
 *   nextLaunch(c)        the sailing on the pad now: ship, where it is bound, when, and how long until then
 *   onLaunch(f)          f is called each time engines light (or, once he has let go, a ship is down); gives back what undoes it
 *   setBound(c, name)    sends every ship from now on to one place (`null`: back to the timetable). Any of BOUNDS, or 'Fairweather'
 *   boardShip(c)         puts the player in a seat on the next one out. False if none can be boarded just now
 *   homeward(c)          the ships are bringing people back
 */
export interface Diary { /** Where they are all sent, if anybody has touched the board. */ to?: string; /** People got off, smuggled, settled. */ off?: number; on?: number; /** What has been found out or done, by word. */ had?: Record<string, number>; /** Ships that have gone where they were sent, by place. */ sent?: number; /** The player has been up. */ up?: number }
export const diaryOf = (c: Ctx) => c.bag<Diary>('prime-launch', () => ({}));
/** How often a thing has been done. */
export const had = (c: Ctx, k: string) => diaryOf(c).had?.[k] ?? 0;
export function mark(c: Ctx, k: string) { const d = diaryOf(c); (d.had ??= {})[k] = (d.had[k] ?? 0) + 1; c.keep(); return d.had[k]!; }

export function homeward(c: Ctx): boolean { const R = reignOf(c); return R.end === 'free' || (!R.end && R.grip('launch') < 25); }
export const boundNow = (c: Ctx): Bound | null => { const id = diaryOf(c).to; return homeward(c) ? HOME : id === FAIR.id ? FAIR : BOUNDS.find((b) => b.id === id) ?? null; };
export interface Next extends Sailing { /** Seconds until its hour; below nought, since. */ wait: number; stage: Stage; home: boolean; /** Somebody can walk on. */ open: boolean }
export function nextLaunch(c: Ctx, later = 0): Next { const home = homeward(c), n = (home ? Math.floor((c.time + GONE - 300) / 360) : nthAt(c.time)) + later, q = sailing(n, boundNow(c)), s = c.time - q.at; return { ...q, wait: -s, stage: stageAt(s, home), home, open: openAt(s, home) }; }
export function setBound(c: Ctx, name: string | null): boolean { const b = name === null ? null : [...BOUNDS, FAIR].find((q) => q.name === name || q.id === name); if (b === undefined) return false; const d = diaryOf(c); if (b) d.to = b.id; else delete d.to; c.keep(); return true; }

type Heard = (s: Sailing & { home: boolean }) => void;
const ears = new Set<Heard>();
export function onLaunch(f: Heard): () => void { ears.add(f); return () => { ears.delete(f); }; }
/** For the port itself. */
export const tell = (s: Sailing & { home: boolean }) => { for (const f of ears) f(s); };
export const port: { board: (() => boolean) | null } = { board: null };
export const boardShip = (c: Ctx): boolean => (!c.room && port.board ? port.board() : false);
