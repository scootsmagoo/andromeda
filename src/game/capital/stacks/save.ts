import type { Ctx } from '../../field';

/** What the Stacks remember, a few bytes of it: who has moved, what has been noticed, which ways are open. */
export interface StackSave { /** Visits that counted as another day. */ v: number; /** Seconds of play when the last one was. */ at: number; /** What has been seen with one's own eyes: a bit each. */ ev: number; /** Which doors have been knocked at, and which grates are unlocked. */ met: string[]; ways: string[]; lift: boolean; /** What they called the baby: 0 nobody has said. */ baby: number; /** Who was given to the census, by door. */ told: string[]; /** Best time to the bell, seconds. */ race: number; lost: number }
export const fresh = (): StackSave => ({ v: 0, at: -1e9, ev: 0, met: [], ways: [], lift: false, baby: 0, told: [], race: 0, lost: 0 });
/** Mended where it lies. */
export function mend(x: StackSave): StackSave { const n = (v: unknown, lo: number, hi: number, d = lo) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d), l = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((q): q is string => typeof q === 'string' && q.length < 24))].slice(0, 24) : []); x.v = Math.round(n(x.v, 0, 999)); x.at = n(x.at, -1e9, 1e12, -1e9); x.ev = Math.round(n(x.ev, 0, 255)); x.met = l(x.met); x.ways = l(x.ways); x.lift = x.lift === true; x.baby = Math.round(n(x.baby, 0, 3)); x.told = l(x.told); x.race = n(x.race, 0, 9999); x.lost = Math.round(n(x.lost, 0, 3)); return x; }
const sound = new WeakSet<object>();
export const stacks = (c: Pick<Ctx, 'bag'>): StackSave => { const b = c.bag<StackSave>('prime-stacks', fresh); if (!sound.has(b)) { mend(b); sound.add(b); } return b; };
/** What there is to notice. Nobody in the game explains it before at least three have been. */
export const EV = { lights: 1, letters: 2, flat: 4, valve: 8, wall: 16 } as const; export type Ev = keyof typeof EV;
export const evidence = (s: StackSave) => Object.values(EV).filter((b) => s.ev & b).length;
/** Writes one down, and says so once. */
export function notice(c: Ctx, e: Ev, title: string, sub: string) { const s = stacks(c); if (s.ev & EV[e]) return false; s.ev |= EV[e]; c.keep(); c.audio.discover(); c.say(title, sub); return true; }
/** Another day has gone by since anybody last saw the player here. */
export function another(c: Ctx) { const s = stacks(c), now = c.deals.p.clock; if (now - s.at > 420 || now < s.at - 5) { s.v++; s.at = now; c.keep(); return true; } s.at = now; return false; }
