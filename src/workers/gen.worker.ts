import type { Terrain } from '../universe/terrain';
import type { PlanetDef } from '../universe/types';
import { build, makeTerrains, transferables, type BuildRequest } from './build';

export type WorkerIn = { type: 'system'; epoch: number; planets: PlanetDef[] } | { type: 'job'; epoch: number; id: number; req: BuildRequest };

let terrains = new Map<number, Terrain>();
let current = -1;

self.onmessage = (e: MessageEvent<WorkerIn>) => {
  const m = e.data;
  if (m.type === 'system') {
    terrains = makeTerrains(m.planets);
    current = m.epoch;
    return;
  }
  if (m.epoch !== current) {
    self.postMessage({ id: m.id, res: null });
    return;
  }
  const res = build(terrains, m.req);
  (self as unknown as Worker).postMessage({ id: m.id, res }, transferables(res));
};
