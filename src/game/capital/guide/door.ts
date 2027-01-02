import * as THREE from 'three';
import type { PlanetBody } from '../../../render/planet';
import { Seat } from '../../../render/seat';
import { CityLayout } from '../../../universe/citylayout';
import { knotOf, type PlotAt } from '../../../universe/capital';

const plans = new WeakMap<PlanetBody, CityLayout>();
/** Where somebody is set down who asked for a plot by name, and which way they look: in front of its door, clear of anything built. Planet axes. */
export function doorOf(b: PlanetBody, s: { dir: THREE.Vector3; h: number; turn: number; plot?: PlotAt }): { pos: THREE.Vector3; look: THREE.Vector3 } | null {
  const p = s.plot; if (!p || !b.terrain) return null; const seat = new Seat(b, s.dir, s.h, s.turn), D = p.def.door, [x, z, tx, tz] = D ? [D[0], D[1], D[2] ?? 0, D[3] ?? 0] : [0, 85, 0, 0];
  // A vol's z is a patch's turned about. Nobody is set down inside a wall, whatever has been built since.
  let L = plans.get(b); if (!L) plans.set(b, (L = new CityLayout(b.terrain, 'iron'))); const o = L.fetch(knotOf(L).face, p.cx, p.cy) ?? null, full = (u: number, v: number) => !!o?.vols.some((q) => q.b < 2.2 && q.t > 0.6 && Math.abs(q.x - u) < q.hx + 1.1 && Math.abs(-q.z - v) < q.hz + 1.1); let X = x, Z = z;
  for (let i = 1; i < 40 && full(X, Z); i++) { const a = i * 2.4, r = 1.5 + i * 0.9; X = x + Math.sin(a) * r; Z = z + Math.cos(a) * r; }
  const pos = seat.global(X, 0, Z, new THREE.Vector3()), up = pos.clone().normalize(); pos.copy(up).multiplyScalar(b.def.radius + b.heightAt(up) + 0.05); const look = seat.global(tx, 0, tz, new THREE.Vector3()).sub(pos); look.addScaledVector(up, -look.dot(up)); return { pos, look: look.normalize() };
}
