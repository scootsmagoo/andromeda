import * as THREE from 'three';
import { hash32 } from '../../core/rng';
import type { PlanetBody } from '../../render/planet';
import { PURPOSES } from '../../universe/character';
import { doorOf } from '../../universe/civic/doors';
import type { CityLayout } from '../../universe/citylayout';
import { districtName } from '../../universe/citymap';
import type { Scheme } from '../../universe/zoning';
import type { Site } from '../../universe/sites';
import type { Act, Ctx, Layer } from '../field';
import type { InsideOf, InsideTable } from './inside';

interface Way { key: string; at: THREE.Vector3; dir: THREE.Vector3; make(): void }
/** What is behind the doors is four hundred kilobytes, and comes when somebody sets foot on a world with a town on it. Until then the doors are shut. */
let rooms: InsideTable | null = null, asked = false;
const fetchRooms = () => { if (asked) return; asked = true; import('./inside').then((m) => { rooms = m.INSIDES; }, () => { asked = false; }); };
/** The front doors of public buildings, and what is behind them: inside/. A building with its walls blown in is shut until it is mended. */
export class Insides implements Layer {
  private ways: Way[] = []; private wait = 0;
  constructor(private body: PlanetBody, _c: Ctx) { if (body.def.cities.length || body.def.type === 'city') fetchRooms(); }
  update(dt: number, c: Ctx) { if (c.room || (this.wait -= dt) > 0) return; this.wait = 1.1; if (c.city && !rooms) fetchRooms(); this.ways = c.feet && c.city && rooms ? this.look(c, c.city.layout) : []; }
  private look(c: Ctx, L: CityLayout): Way[] {
    const R = L.R, d = c.near.clone().normalize(), site = L.terrain.cityAt(d.x, d.y, d.z), cell = L.toCell(d.x, d.y, d.z); if (!site && !L.world) return [];
    const s: Scheme = L.scheme({ face: cell.face, cx: cell.cx, cy: cell.cy, site }), out: Way[] = [];
    for (const what of ['great', 'lesser'] as const) {
      const make = rooms?.[s.purpose]?.[what], q = s.civic[what]; if (!make || !q || Math.abs(q[0] - cell.cx) > 2 || Math.abs(q[1] - cell.cy) > 2) continue;
      const o = L.fetch(s.face, q[0], q[1]), door = o && !o.ruins?.length ? doorOf(o) : null; if (!o || !door) continue;
      const x = door.x - Math.sin(door.a) * 1.2, z = door.z + Math.cos(door.a) * 1.2, u = L.at(o, x, z, [0, 0, 0]), dir = new THREE.Vector3(u[0], u[1], u[2]), h = Math.max(this.body.heightAt(dir), o.ground + (door.y ?? 0)), at = dir.clone().multiplyScalar(R + h);
      const key = `${s.key}${what}`, town = site?.name ?? districtName(L, cell.face, cell.cx, cell.cy), name = PURPOSES[s.purpose][what], seed = hash32(s.seed, what === 'great' ? 0x61 : 0x62);
      const of: InsideOf = { what, purpose: s.purpose, name, town, style: L.style, seed, scheme: s, block: o };
      // The room is put well below the street: else a ship parked round the corner has its nose in the hall.
      out.push({ key, at, dir, make: () => c.enter(make(c, of), { id: `inside${key}`, kind: 'outpost', seed, name: `${name}, ${town}`, hint: '', radius: 20, dir, h: h - 90, turn: 0, tier: 1 } as unknown as Site) });
    }
    return out;
  }
  acts(feet: THREE.Vector3): Act[] { return this.ways.filter((w) => w.at.distanceToSquared(feet) < 100).map((w) => ({ key: `in${w.key}`, pos: w.at, reach: 3.4, label: 'Go inside', do: w.make })); }
  dispose() { this.ways = []; }
}
