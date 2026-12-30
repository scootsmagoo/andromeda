import * as THREE from 'three';
import type { Rng } from '../../../core/rng';
import { WORD, nearest, work } from '../../../universe/finder';
import { Sites, type Site, type SiteKind } from '../../../universe/sites';
import type { Ctx } from '../../field';
import { PLACES } from '../../places';
import { fmtDist } from '../../../ui/dom';
import type { Host } from './two-host';

/** Sorts of place worth being told about. */
export const WORTH: readonly SiteKind[] = ['wreck', 'ruin', 'cave', 'shrine', 'outpost'];
/** Looks for a place the player does not know of, a little at a time, and marks it for good when it is found. */
export function tipster(h: Host, kinds: readonly SiteKind[], then: (s: Site | null, note: string) => void) {
  const c: Ctx = h.c, b = c.world.nearest, from = c.near.clone().normalize(), have = kinds.filter((k) => k in PLACES); if (!b.terrain || !have.length) { then(null, ''); return; }
  const sites = new Sites(b.terrain, Object.keys(PLACES) as SiteKind[]), job = { gen: nearest(sites, from, (k) => have.includes(k), (s) => c.has(s, 'seen') || c.has(s, 'been')) } as { gen: Generator<void, Site | null>; out?: Site | null; done?: boolean }; let live = true;
  h.each(() => { if (!live || !work(job, 2)) return; live = false; const s = job.out ?? null; if (!s) return then(null, ''); c.done(s, 'seen'); then(s, `${WORD[s.kind].one}, ${fmtDist(s.dir.angleTo(from) * b.def.radius)} ${way(from, s.dir)}`); });
}
/** North, south and the rest, over a round world. */
export function way(from: THREE.Vector3, to: THREE.Vector3): string { const n = new THREE.Vector3(0, 1, 0).addScaledVector(from, -from.y); if (n.lengthSq() < 1e-6) return 'from here'; n.normalize(); const e = n.clone().cross(from), d = to.clone().addScaledVector(from, -to.dot(from)), a = Math.atan2(d.dot(e), d.dot(n)); return `to the ${['north', 'north east', 'east', 'south east', 'south', 'south west', 'west', 'north west'][((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]}`; }
export type { Rng };
