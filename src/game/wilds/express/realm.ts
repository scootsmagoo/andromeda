import * as THREE from 'three';
import { RealmBase, type StrangeCtx } from '../../strange/kit';
import type { WildCtx } from '../kit';
import type { Night } from './run';
/** What the carriages need of whoever is running the train. */
export interface Host { readonly n: Night; readonly over: boolean; stopNow(): void; wantDrive(): void; leftTrain(): void }
export class Aboard extends RealmBase {
  readonly door = { pos: new THREE.Vector3(), face: new THREE.Vector3(0, 0, -1), reach: 3 };
  constructor(c: StrangeCtx, readonly host: Host, readonly wild: WildCtx) { super(c.world, 'The Night Express'); }
}
