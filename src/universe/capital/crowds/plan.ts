import { clamp, smoothstep } from '../../../core/math';
import { hash32 } from '../../../core/rng';
import type { PeopleId } from '../../peoples';
import type { WardId } from '../kit';
import type { Flavour } from '../skyline/shape';

/**
 * Who is out in the streets of Venar Prime, when, and how many: nothing but sums here, so that they can be tested. The crowd itself is
 * game/capital/crowds; how it is drawn, render/capital/crowds-throng.ts.
 */
export type Kind = 'suit' | 'clerk' | 'worker' | 'plain' | 'family' | 'child' | 'tourist' | 'night' | 'elder' | 'porter' | 'vendor' | 'sweeper' | 'student' | 'warden' | 'folk';
/** What sort of day a place has. */
type Day = 'office' | 'night' | 'home' | 'market' | 'sights' | 'works' | 'drill';
interface Ways { day: Day; /** People to a square metre of pavement at the fullest. */ full: number; mix: Partial<Record<Kind, number>> }
const WAYS: Record<WardId, Ways> = {
  exchange: { day: 'office', full: 0.3, mix: { suit: 9, clerk: 4, porter: 1, vendor: 0.5, student: 0.5, sweeper: 0.3, plain: 1 } },
  strip: { day: 'night', full: 0.3, mix: { night: 7, tourist: 4, suit: 1, plain: 1.5, vendor: 0.5, porter: 0.4, sweeper: 0.3 } },
  lowlights: { day: 'night', full: 0.28, mix: { night: 7, plain: 2.5, worker: 1.5, tourist: 0.8, suit: 0.7, sweeper: 0.3 } },
  stacks: { day: 'home', full: 0.38, mix: { family: 4, child: 2, plain: 4, worker: 3, elder: 2, porter: 1.5, vendor: 0.8, student: 1 } },
  palace: { day: 'sights', full: 0.26, mix: { tourist: 7, family: 2, suit: 1, clerk: 1.5, warden: 0.8, student: 1, sweeper: 0.7, vendor: 0.3 } },
  arcades: { day: 'market', full: 0.34, mix: { plain: 4, family: 3, tourist: 2, child: 1, student: 1.5, elder: 1, vendor: 0.8, porter: 0.8, suit: 0.5 } },
  folk1: { day: 'market', full: 0.3, mix: { folk: 9, plain: 1, family: 0.5, tourist: 0.8, vendor: 0.6, porter: 0.5 } },
  folk2: { day: 'market', full: 0.3, mix: { folk: 9, plain: 1, tourist: 0.8, student: 0.5, vendor: 0.5 } },
  folk3: { day: 'market', full: 0.28, mix: { folk: 9, plain: 1, elder: 0.6, worker: 0.6, vendor: 0.4 } },
  motor: { day: 'works', full: 0.24, mix: { worker: 5, plain: 3, student: 1.5, night: 1, porter: 1, vendor: 0.4 } },
  launch: { day: 'sights', full: 0.28, mix: { porter: 4, tourist: 4, worker: 2, family: 1.5, clerk: 1, warden: 0.4, vendor: 0.5 } },
  garrison: { day: 'drill', full: 0.12, mix: { warden: 6, clerk: 2, worker: 1, sweeper: 0.6 } },
  oldtown: { day: 'market', full: 0.3, mix: { plain: 4, elder: 2.5, tourist: 2, family: 2, student: 1.5, child: 0.7, vendor: 1, porter: 0.5 } },
  heights: { day: 'sights', full: 0.14, mix: { suit: 3, elder: 1.5, tourist: 1, family: 1.5, clerk: 0.7, sweeper: 0.7 } },
  voice: { day: 'office', full: 0.24, mix: { clerk: 7, suit: 2, student: 1, porter: 0.8, warden: 0.5, plain: 0.7 } },
  pleasure: { day: 'sights', full: 0.3, mix: { family: 5, tourist: 3, child: 2, night: 1.5, student: 1.5, vendor: 1, elder: 1 } },
};
const HOME: Ways = { day: 'home', full: 0.24, mix: { plain: 4, family: 3, elder: 1.5, child: 1, clerk: 1, worker: 1, student: 1 } };
const ELSE: Record<Flavour, Ways> = {
  homes: HOME, green: { ...HOME, full: 0.18, day: 'sights' }, grand: { day: 'sights', full: 0.22, mix: { clerk: 3, tourist: 2, suit: 2, plain: 2, family: 1 } }, works: { day: 'works', full: 0.22, mix: { worker: 5, plain: 2, porter: 1 } },
  market: { day: 'market', full: 0.28, mix: { plain: 4, family: 2, elder: 1, vendor: 0.7, child: 1, porter: 0.7 } }, finance: { day: 'office', full: 0.24, mix: { suit: 5, clerk: 4, plain: 1 } }, lights: { day: 'night', full: 0.24, mix: { night: 5, plain: 3, student: 1 } }, folk: { day: 'market', full: 0.26, mix: { folk: 7, plain: 3 } },
};
const PLAIN: Ways = { day: 'home', full: 0.22, mix: { plain: 4, clerk: 2, family: 2, worker: 1.5, elder: 1, child: 0.7, student: 1 } };
export const waysOf = (w: string | null): Ways => (w && ((WAYS as Record<string, Ways>)[w] ?? (ELSE as Record<string, Ways>)[w])) || PLAIN;

/** How full a street is through the day, 0 to 1: pairs of hour and share, straight lines between. */
const CURVE: Record<Day, readonly (readonly [number, number])[]> = {
  office: [[0, 0.08], [5, 0.1], [6.5, 0.35], [8, 1], [9.3, 0.55], [11.5, 0.65], [12.5, 1], [14, 0.6], [16.5, 0.65], [18, 1], [20, 0.4], [22, 0.18], [24, 0.08]],
  night: [[0, 1], [2.5, 0.8], [5, 0.35], [8, 0.3], [12, 0.6], [17, 0.65], [20, 1], [24, 1]],
  home: [[0, 0.3], [4, 0.28], [6, 0.7], [8, 1], [10, 0.7], [12.5, 0.95], [15, 0.75], [18, 1], [21, 0.85], [24, 0.3]],
  market: [[0, 0.2], [3, 0.2], [4.5, 0.75], [6, 0.8], [8, 0.9], [12, 1], [15, 0.85], [18, 0.95], [21, 0.55], [24, 0.2]],
  sights: [[0, 0.16], [6, 0.14], [8, 0.55], [11, 0.95], [13, 1], [17, 0.95], [20, 0.75], [22, 0.45], [24, 0.16]],
  works: [[0, 0.3], [5, 0.3], [6, 1], [7.5, 0.55], [12, 0.95], [13.5, 0.5], [14, 0.95], [15.5, 0.5], [18, 0.8], [21.7, 0.5], [22, 0.95], [23, 0.45], [24, 0.3]],
  drill: [[0, 0.15], [5, 0.2], [6, 0.9], [9, 0.6], [12, 1], [18, 0.8], [21, 0.3], [24, 0.15]],
};
export function along(c: readonly (readonly [number, number])[], h: number): number { h = ((h % 24) + 24) % 24; for (let i = 1; i < c.length; i++) if (h <= c[i]![0]) { const [a, p] = c[i - 1]!, [b, q] = c[i]!; return p + ((q - p) * (h - a)) / (b - a || 1); } return c[c.length - 1]![1]; }

/** From when to when nobody may be out, in wards that are firmly his. */
export const CURFEW = [21.5, 5] as const, FIRM = 85, GRACE = 0.5;
export const curfewAt = (grip: number, h: number, end: string | null): boolean => end !== 'free' && end !== 'usurped' && grip >= FIRM && (h >= CURFEW[0] || h < CURFEW[1]);
/** The last half hour before it: people are going home, and quickly. */
export const hurryAt = (grip: number, h: number, end: string | null): boolean => end !== 'free' && end !== 'usurped' && grip >= FIRM && h >= CURFEW[0] - GRACE && h < CURFEW[0];
/** People to a square metre of pavement. `rain` 0 to 1. */
export function crowding(where: string | null, h: number, rain: number, grip: number, end: string | null): number {
  if (curfewAt(grip, h, end)) return 0.006; const w = waysOf(where), late = h >= 20 || h < 5, loose = end === 'free' || end === 'usurped' ? 1.15 : grip < 25 ? 1.1 : 1; let k = along(CURVE[w.day], h);
  // Where nobody is afraid of the dark any more they stay out in it.
  if (late && loose > 1) k = Math.max(k, 0.6); if (hurryAt(grip, h, end)) k = Math.max(k, 0.55); return w.full * k * loose * (1 - 0.5 * clamp(rain, 0, 1));
}
/** The third part of a day changes, and his loudspeakers say so: everybody stands straight for as long as he talks. Seconds. */
export const HOUR_EVERY = 3, HOUR_LONG = 11;
/** Whether somebody does as they are told. Some never do, and there are more of them the looser he has the ward. */
export const obeys = (seed: number, grip: number): boolean => (hash32(seed, 0x0be7) % 1000) / 1000 < smoothstep(8, 92, grip) * 0.96;
/** What goes up in the rain, and what for the sun. */
export const umbrella = (seed: number, rain: number) => rain > 0.12 && (hash32(seed, 0x3b) % 100) / 100 < 0.35 + rain * 0.45;

/** Peoples to be seen where nobody in particular lives, one in so many. */
export const OTHERS: readonly PeopleId[] = ['tessar', 'korrum', 'veshi', 'unowned', 'ithiri', 'nuumi', 'thessil', 'kyth'];

// ---- What one runs into

export type HapId = 'band' | 'column' | 'corners' | 'raid' | 'queue' | 'wedding' | 'funeral' | 'lost' | 'pickpocket' | 'guard' | 'lift' | 'preacher' | 'animal' | 'painter' | 'battle' | 'breakdown' | 'film' | 'standstill' | 'soup' | 'census';
export interface HapDef { id: HapId; /** How often, against the others. */ w: number; /** Hours it may be met with. */ h: readonly [number, number]; /** Grip it goes with: from and to. */ grip: readonly [number, number]; /** Only as long as there is a Paramount, or only afterwards. */ when?: 'his' | 'after'; /** Wards it belongs to, if not all. */ in?: readonly string[]; /** Length of pavement it wants, metres. */ room: number; /** Pavement at least this wide. */ wide?: number }
const ALL: readonly [number, number] = [0, 24];
export const HAPS: readonly HapDef[] = [
  { id: 'band', w: 7, h: [8, 20.5], grip: [0, 100], room: 60 }, { id: 'column', w: 7, h: [7, 21], grip: [55, 100], when: 'his', room: 90 }, { id: 'corners', w: 7, h: [7, 20], grip: [45, 100], when: 'his', room: 14 }, { id: 'raid', w: 6, h: ALL, grip: [30, 100], when: 'his', room: 16 },
  { id: 'queue', w: 7, h: [8, 20.5], grip: [20, 100], when: 'his', room: 26 }, { id: 'wedding', w: 6, h: [10, 19], grip: [0, 100], room: 24 }, { id: 'funeral', w: 4, h: [8, 18], grip: [0, 100], room: 40 }, { id: 'lost', w: 7, h: ALL, grip: [0, 100], room: 30 }, { id: 'pickpocket', w: 8, h: ALL, grip: [0, 100], room: 50 },
  { id: 'guard', w: 6, h: [8, 20], grip: [40, 100], when: 'his', room: 10 }, { id: 'lift', w: 6, h: ALL, grip: [0, 100], room: 8 }, { id: 'preacher', w: 6, h: [7, 21], grip: [0, 80], room: 14 }, { id: 'animal', w: 6, h: ALL, grip: [0, 100], room: 50 }, { id: 'painter', w: 9, h: [20, 29.5], grip: [20, 100], when: 'his', room: 8 },
  { id: 'battle', w: 6, h: [9, 24], grip: [0, 84], room: 22 }, { id: 'breakdown', w: 6, h: ALL, grip: [0, 100], room: 16 }, { id: 'film', w: 5, h: [7, 20], grip: [0, 100], room: 24, in: ['voice', 'palace', 'strip', 'oldtown', 'arcades', 'exchange', 'pleasure', 'grand'] }, { id: 'standstill', w: 5, h: [7, 20], grip: [0, 24], room: 30 }, { id: 'soup', w: 7, h: [11, 22], grip: [0, 45], room: 18 }, { id: 'census', w: 5, h: [8, 19], grip: [50, 100], when: 'his', room: 12 },
];
/** What may be met with somewhere, at an hour. */
export function possible(where: string | null, h: number, grip: number, end: string | null, wide: number): HapDef[] {
  const his = end !== 'free' && end !== 'usurped'; return HAPS.filter((e) => { const inH = (h >= e.h[0] && h < e.h[1]) || (h + 24 >= e.h[0] && h + 24 < e.h[1]); return inH && grip >= e.grip[0] && grip <= e.grip[1] && (e.when !== 'his' || his) && (e.when !== 'after' || !his) && (!e.in || (where !== null && e.in.includes(where))) && (e.wide ?? 0) <= wide && !(curfewAt(grip, h, end) && e.id !== 'painter' && e.id !== 'raid' && e.id !== 'animal'); });
}
/** Which corner of the city has something going on, this third of a day: one block in three or so, and which sort. */
export function happening(block: number, day: number, part: number): { on: boolean; pick: number; seed: number } { const s = hash32(block & 0x7fffffff, Math.floor(block / 0x7fffffff), day * 8 + part, 0x4a9); return { on: s % 100 < 42, pick: ((s >>> 8) % 1000) / 1000, seed: s >>> 0 }; }
