import type * as THREE from 'three';
import type { PlanetBody } from '../../../../render/planet';
import type { Ctx, Stead } from '../../kit';
import type { HomePlace } from './house';
import type { HomeLayer } from './index';

/** A home that stands somewhere of its own and not at the edge of a village: where, what is built there, and for how much. */
export interface Lodging { stead: Stead; dir: THREE.Vector3; h: number; turn: number; make(body: PlanetBody, c: Ctx, L: HomeLayer): HomePlace }
/** Whoever has some says so here; asked now and then, and it has to be cheap. Nearest first is not needed: it is given where the player is (planet axes, one long). */
export const LODGINGS = new WeakMap<PlanetBody, (at: THREE.Vector3) => Lodging | null>();
