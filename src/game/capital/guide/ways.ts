import type * as THREE from 'three';
import type { StarRef } from '../../../universe/types';
import type { Ctx } from '../../field';

/** What the guide to Venar Prime asks of the game itself. Filled in by game.ts as it starts. */
export interface Ways {
  /** For whoever shows pages without being handed the game: the list of places. */ readonly c: Ctx;
  /** To a place of the list, in any system: there at once, or by warp. */ go(key: string, how: 'appear' | 'warp', star?: StarRef): void;
  /** Points the street map and the dots on the ground at something on this planet, or stops. Planet axes. */ mark(at: THREE.Vector3 | null, name: string): void;
  /** The map of the streets here; that of the galaxy; the list of places. */ streets(): void; galaxy(): void; places(): void;
  /** Why they cannot travel just now, if they cannot. */ stuck(): string | null;
}
export const WAYS: { at: Ways | null } = { at: null };
/** What to have open on the map: a plot, a ward, a moon by number, or the list of what has been seen. */
export type Open = { plot: string } | { ward: string } | { moon: number } | 'seen' | null;
/** Opens the map of the Metropole over the game. From any star, and from indoors. */
export const openPrime = (c: Ctx, at: Open = null) => void import('./page').then((m) => m.open(c, at));
