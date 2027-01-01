import type * as THREE from 'three';
/** Something big has come, or gone off: everybody hears of it in turn, as it gets to them. Planet axes. Whoever lets animals live together (index.ts) listens here; anybody may ring. */
export const ALARMS: { at: THREE.Vector3; far: number; r: number }[] = [];
export function ring(at: THREE.Vector3, far: number) { if (ALARMS.length < 5) ALARMS.push({ at: at.clone(), far, r: 0 }); }
