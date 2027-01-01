import * as THREE from 'three';
import { FLEET } from '../../../render/wilds/nova-town';

/** What the star's own files all want. */
export type V3 = THREE.Vector3; export type Sight = { key: string; pos: V3; label: string; sub?: string; css?: string; edge?: boolean };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const WARM = [1, 0.55, 0.22] as const, GOLD = [1, 0.8, 0.45] as const, BLUE = [0.5, 0.75, 1] as const;
/** A town as something that can move. */
export interface Isle { i: number; p: V3; v: V3; q: THREE.Quaternion; /** Its engines, 0 to 1. */ burn: number; /** Still on its legs, on the end of a cable, on its own way out, or out. */ how: 'legs' | 'towed' | 'going' | 'out'; t: number; from: V3; slot: V3; hurt: number }
/** Boats there are of each make, and which are the club's. */
export const EACH = 7, CLUB_N = 8, BOATS_N = EACH * FLEET.length;
