import * as THREE from 'three';
import { WORD, spread, type Spot, type SpotKind } from './finder';
import { WILD_CELL, WONDERS, type Country, type Lot, type LotKind } from './outskirts';
import { hash32 } from '../core/rng';

/** Looking for hamlets, way stations and wonders on a whole world without having been there, as finder.ts does for sites. Generators, all of them, for the same reason. */

/** Whether a kind is one of those that live in a `Country` rather than among the `Sites`. */
export const lotKind = (k: SpotKind): k is SpotKind & LotKind => k === 'stop' || k === 'hamlet' || (WONDERS as readonly string[]).includes(k);
/** The same thing, as whoever keeps lists of places likes to hear of it. */
export const spotOf = (l: Lot): Spot | null => (l.kind in WORD && lotKind(l.kind as SpotKind) ? (l as Spot) : null);
/** A lot and not a site, by its id alone. */
export const isLot = (id: string) => id[0] === 'w' || id[0] === 'o';

/** What a world has out in the country that is worth a line on a list: a couple of wonders, and the way station and the hamlet nearest its first town. */
export function* countrySights(C: Country): Generator<void, Spot[]> {
  while (!C.survey.next().done) yield;
  const out: Spot[] = [], T = C.terrain, towns = T.cities.length > 0, most = towns ? 2 : 3, pool: Lot[] = [];
  if (!C.live) return out;
  if (WONDERS.some((k) => C.has(k))) for (const d of spread(40, hash32(T.def.seed, 0x3d0c))) { const l = C.byId(`w${C.cellOf(d)}`, (k) => k !== 'hamlet'); if (l && !pool.includes(l)) pool.push(l); yield; }
  pool.sort((a, b) => b.tier - a.tier); for (const l of pool) if (out.length < most && !out.some((o) => o.kind === l.kind)) out.push(l as Spot);
  if (towns) for (const kind of ['stop', 'hamlet'] as const) { const c = T.cities[0]!; let n = 0; for (const { road, k } of C.stretchesFrom(new THREE.Vector3(c.x, c.y, c.z))) { const l = C.along(road, k).find((q) => q.kind === kind); if (l) { out.push(l as Spot); break; } if (++n > 40) break; yield; } }
  return out;
}

/** The nearest of a kind to a direction, wherever on the world it is. `skip` passes over those that will not do. */
export function* nearestLot(C: Country, from: THREE.Vector3, kind: SpotKind & LotKind, skip: (s: Spot) => boolean = () => false): Generator<void, Spot | null> {
  while (!C.survey.next().done) yield;
  if (!C.has(kind)) return null;
  const R = C.terrain.R, up = from.clone().normalize(), e = new THREE.Vector3(0, 1, 0), step = WILD_CELL * 0.62, seen = new Set<string>(), p = new THREE.Vector3(); let best: Spot | null = null, far = Infinity;
  const look = (l: Lot | null) => { if (!l || l.kind !== kind || skip(l as Spot)) return; const d = l.dir.angleTo(up) * R; if (d < far) { far = d; best = l as Spot; } };
  if (kind === 'stop' || kind === 'hamlet') for (const s of C.stretchesFrom(up)) { if (s.far > far + 1400) break; for (const l of C.along(s.road, s.k)) look(l); yield; }
  if (kind === 'stop') return best;
  if (Math.abs(up.y) > 0.9) e.set(1, 0, 0);
  e.cross(up).normalize(); const f = up.clone().cross(e);
  const cell = () => { const id = C.cellOf(p); if (seen.has(id)) return; seen.add(id); look(C.byId(`w${id}`, (k) => k === kind)); };
  for (let k = 0, r = 0; k < 40 && r < far + WILD_CELL * 1.2 && r < R * 3; k++, r = k * step) { const n = Math.max(1, Math.ceil((Math.PI * 2 * r) / step)), a = r / R; for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; p.copy(up).multiplyScalar(Math.cos(a)).addScaledVector(e, Math.sin(a) * Math.cos(t)).addScaledVector(f, Math.sin(a) * Math.sin(t)); cell(); yield; } }
  if (!best) for (const d of spread(2500, C.terrain.def.seed)) { if (d.angleTo(up) * R >= far) continue; p.copy(d); cell(); yield; }
  return best;
}
