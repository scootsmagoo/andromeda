import type * as THREE from 'three';
import type { Dial } from '../../../../ui/dial';
import type { Culture } from '../../../../universe/culture';
import type { CatSort, Figure, Hood } from '../../../../universe/streets';
import type { PlanetBody } from '../../../../render/planet';
import type { Thing } from '../../../../render/steads/streets-kit';
import type { Ctx } from '../../../field';
import type { Regard } from '../../regard';
import type { Patch, Ware } from './patch';
import type { Sound } from './music';

/** Something promised for another day: which tale, where, from which day on, and a word or two it needs to remember. */
export interface Due { id: string; at: string; day: number; w: string; /** Or from when by the clock of play, whichever is first: days begin again at nought each time the game is opened, and would never come round. */ t?: number }
/** A day somebody spoke of, in seconds of play. */ export const SOON = 360;
export const isDue = (d: Due, day: number, clock: number) => d.day <= Math.floor(day) || clock >= (d.t ?? 0);
export interface Bag { /** How often each cook has fed the player. */ cooks: Record<string, number>; /** Cats known, a bit each, by neighbourhood. */ cats: Record<string, number>; /** Tales told, newest last. */ done: string[]; due: Due[]; /** Feasts kept. */ feast: string[]; flower: number; /** Walls they have been painted on. */ wall: string[] }
export const freshBag = (): Bag => ({ cooks: {}, cats: {}, done: [], due: [], feast: [], flower: 0, wall: [] });
/** Whatever a save has been through, what comes back is a bag. */
export function mendBag(b: Bag): Bag {
  const rec = (x: unknown): Record<string, number> => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([, v]) => Number.isFinite(v)).slice(-90)) as Record<string, number> : {}), words = (x: unknown, n: number) => (Array.isArray(x) ? x.filter((q): q is string => typeof q === 'string').slice(-n) : []);
  b.cooks = rec(b.cooks); b.cats = rec(b.cats); b.done = words(b.done, 90); b.feast = words(b.feast, 24); b.wall = words(b.wall, 12); b.flower = b.flower ? 1 : 0;
  b.due = (Array.isArray(b.due) ? b.due : []).filter((d) => d && typeof d.id === 'string' && typeof d.at === 'string' && Number.isFinite(d.day)).map((d) => ({ id: d.id, at: d.at, day: d.day, w: typeof d.w === 'string' ? d.w.slice(0, 80) : '', ...(Number.isFinite(d.t) ? { t: d.t } : {}) })).slice(-14); return b;
}
/** What everything out here needs to know of the town it is in. */
export interface Hub {
  c: Ctx; readonly body: PlanetBody; readonly culture: Culture; readonly cats: CatSort; readonly figures: readonly Figure[]; readonly ware: Ware; readonly sound: Sound; readonly bag: Bag; readonly dial: Dial;
  /** Which town on which world, for keeping things under. */ readonly town: string; readonly city: number; readonly cityName: string; hour: number; day: number; /** Tales already told today, by block. */
  regard(h: Hood): Regard; keep(): void; mesh(k: Thing, seed: number): THREE.Mesh; patchAt(p: THREE.Vector3): Patch | null; /** Blocks given a picture of the player this time round, before anybody has shown it to them. */ walls: Set<string>;
}
