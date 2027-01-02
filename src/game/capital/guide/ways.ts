import type * as THREE from 'three';
import type { PlanetBody } from '../../../render/planet';
import type { StarRef } from '../../../universe/types';
import type { Ctx } from '../../field';

/** What the guide to Venar Prime asks of the game itself. Filled in by game.ts as it starts. */
export interface Ways {
  /** For whoever shows pages without being handed the game: the list of places. */ readonly c: Ctx;
  /** To a place of the list, in any system: there at once, or by warp. */ go(key: string, how: 'appear' | 'warp', star?: StarRef): void;
  /** Points the street map and the dots on the ground at something on this planet, or stops. Planet axes. */ mark(at: THREE.Vector3 | null, name: string): void;
  /** Down at the port nearest to a point of a world of this system, by taxi, ship and all. Planet axes. */ land(b: PlanetBody, at: THREE.Vector3, name: string): void;
  /** The map of the streets here; that of the galaxy; the list of places. */ streets(): void; galaxy(): void; places(): void;
  /** Why they cannot travel just now, if they cannot. */ stuck(): string | null;
}
export const WAYS: { at: Ways | null } = { at: null };
/** How far off somebody at a port stands who would tell a stranger where they are, so that nobody else in the street does: kept by whoever puts them there. */
export const HOSTED = { far: 1e9 };
/** When the player last had something in hand that a stranger who stops them in the street would spoil, in the game's seconds: kept up by whatever it is. */
export const TASK = { at: -1e9 }; export const handsFull = (c: { time: number }) => c.time >= TASK.at && c.time - TASK.at < 15;
/** What to have open on the map: a plot, a ward, a moon by number, or the list of what has been seen. */
export type Open = { plot: string } | { ward: string } | { moon: number } | 'seen' | null;
/** Opens the map of the Metropole over the game. From any star, and from indoors. */
export const openPrime = (c: Ctx, at: Open = null) => void import('./page').then((m) => m.open(c, at));
