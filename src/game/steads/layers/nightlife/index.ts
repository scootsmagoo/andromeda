import * as THREE from 'three';
import { saturate } from '../../../../core/math';
import { Kit } from '../../../../render/stationkit';
import { thingMat } from '../../../../render/things';
import { Seat } from '../../../../render/seat';
import type { PlanetBody } from '../../../../render/planet';
import { Beacon, nameplate, porch } from '../../../../render/steads/nightlife-sign';
import type { CityLayout } from '../../../../universe/citylayout';
import type { HullStyle } from '../../../../universe/civ';
import { VENUES, frontOf, nightsOf, type Front, type Night, type Venue } from '../../../../universe/nightlife';
import type { Site } from '../../../../universe/sites';
import { raise } from '../../../towns/inside/two-host';
import type { Act, Ctx, Layer, Sight } from '../../../field';
import { districtName } from '../../../../universe/citymap';
import type { WorldLayer } from '../../kit';
import { Club, type Live, type Make } from './club';

const ROOMS = import.meta.glob<{ default: Make }>('./rooms/*.ts');
const BUILD = 330, DROP = 430, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V();
const got = new Map<Venue, Make>();
/** The code of a room is fetched when its sign goes up, which is a minute before anybody can be at the door. */
async function fetchRoom(v: Venue) { const had = got.get(v); if (had) return had; const m = (await ROOMS[`./rooms/${v}.ts`]!()).default; got.set(v, m); return m; }
/** Goes into one, from wherever the player is standing. Scripts use it too. */
export async function visit(c: Ctx, n: Night, body: PlanetBody, style: HullStyle, dir: THREE.Vector3, h: number, still: () => boolean = () => true) {
  const make = await fetchRoom(n.venue); if (c.room || !still()) return null; const id = `${c.star}/${body.def.id}/${n.key}`, C = new Club(c, n, body, id);
  const room = raise(c, { what: 'great', purpose: 'pleasure', name: n.name, town: n.town, style, seed: n.seed, scheme: { key: `night${n.key}` } as never, block: null as never }, (d, r) => { r.after(() => C.dispose()); r.each(() => { if ((r as Live).busy && c.armed.drawn && c.walker) c.armed.draw(false, c.walker); }); return make(d, r, C); });
  c.enter(room, { id: `night${n.key}`, kind: 'outpost', seed: n.seed, name: n.town ? `${n.name}, ${n.town}` : n.name, hint: '', radius: 20, dir, h: h - 90, turn: 0, tier: 1 } as unknown as Site); return room;
}

/** One sign, one porch, one door. */
class Porch {
  readonly seat: Seat; readonly door = V(); readonly f: Front; ready = false; private group = new THREE.Group(); private geo: THREE.BufferGeometry | null = null; private plate: ReturnType<typeof nameplate> | null = null; private beam: Beacon; private lamp: PlanetBody['lamps'][number]; private work: Generator<void, void>;
  constructor(readonly n: Night, L: CityLayout, private body: PlanetBody, private c: Ctx) {
    const o = L.fetch(n.face, n.cx, n.cy)!, at = (x: number, z: number) => V(...L.at(o, x, z, [0, 0, 0])), p = V();
    // Nobody hangs a door behind a lamp post, if they can help it.
    this.f = frontOf(o, (x, z) => { const u = at(x, z), h = Math.max(body.heightAt(u), o.ground); p.copy(u).multiplyScalar(L.R + h); return !L.collide(p, 0.35, h); });
    const { x, z, a: t } = this.f, u = at(x, z), e = 1, out = at(x + Math.sin(t) * e, z + Math.cos(t) * e).sub(u).normalize(), h = Math.max(body.heightAt(u), o.ground), S0 = new Seat(body, u, h, 0), q = S0.dirLocal(out, V());
    this.seat = new Seat(body, u, h, Math.atan2(q.x, q.z)); this.seat.global(0, 0, 1.5, this.door); this.door.setLength(L.R + Math.max(h, body.heightAt(a.copy(this.door).normalize())));
    this.beam = new Beacon(VENUES[n.venue].light); const l = VENUES[n.venue].light; this.lamp = { pos: this.seat.global(0, 2.7, 2.4, V()), rgb: [1.5 + l[0], 1.2 + l[1], 0.9 + l[2]], reach: 11 };
    this.group.position.copy(this.seat.origin); this.group.quaternion.copy(this.seat.quat); this.work = this.build(); void fetchRoom(n.venue);
  }
  private *build(): Generator<void, void> {
    const k = new Kit(); yield* porch(k, this.n.venue, this.f, [0.3, 0.28, 0.26]); yield; this.geo = k.build(); yield;
    const m = new THREE.Mesh(this.geo, thingMat(this.c.world, this.body.lit).mat); m.castShadow = true; m.receiveShadow = true; this.group.add(m); this.plate = nameplate(this.n.name, this.n.venue); this.plate.mesh.position.set(0, 3.38, (this.f.wall ? 0.5 : 2.6) + 1.53); this.group.add(this.plate.mesh); this.beam.mesh.position.set(2.95, 9, 0.95); this.group.add(this.beam.mesh); this.body.group.add(this.group); this.body.lamps.push(this.lamp); this.ready = true;
  }
  /** True while there is more to do. */
  step() { if (this.ready) return false; this.work.next(); return true; }
  update() { this.beam.on = saturate(0.55 - a.copy(this.seat.origin).normalize().applyQuaternion(this.body.quat).dot(this.body.sunDir) * 3.2); }
  /** Where there is no wall to lean it on, the porch has a back of its own, and that is solid. */
  collide(p: THREE.Vector3, r: number) {
    if (p.distanceToSquared(this.seat.origin) > 60) return; const l = this.seat.local(p, a), deep = this.f.wall ? 0.5 : 2.6, hit = (x0: number, x1: number, z0: number, z1: number) => { if (l.x < x0 - r || l.x > x1 + r || l.z < z0 - r || l.z > z1 + r || l.y > 3.4 || l.y < -2) return; const dx = [x0 - r - l.x, x1 + r - l.x], dz = [z0 - r - l.z, z1 + r - l.z], bx = Math.abs(dx[0]!) < Math.abs(dx[1]!) ? dx[0]! : dx[1]!, bz = Math.abs(dz[0]!) < Math.abs(dz[1]!) ? dz[0]! : dz[1]!, y = l.y; if (Math.abs(bx) < Math.abs(bz)) l.x += bx; else l.z += bz; this.seat.global(l.x, y, l.z, p); l.copy(this.seat.local(p, a)); };
    for (const s of [-1, 1]) hit(s * 1.62 - 0.22, s * 1.62 + 0.22, -0.3, deep); hit(-1.7, 1.7, -0.3, 0.1);
  }
  dispose() { const A = this.body.lamps, i = A.indexOf(this.lamp); if (i >= 0) A.splice(i, 1); this.group.removeFromParent(); this.geo?.dispose(); this.plate?.dispose(); this.beam.dispose(); }
}

/** Places to spend an evening, in every town: src/universe/nightlife.ts says where, and rooms/ what happens in them. */
class Nightlife implements Layer {
  private up = new Map<string, Porch>(); private wait = 0; private near = V(); private going = false;
  constructor(private body: PlanetBody, private c: Ctx) {}
  update(dt: number, c: Ctx) {
    this.c = c; if (c.room) return; for (const p of this.up.values()) if (p.step()) break; else p.update();
    if ((this.wait -= dt) > 0) return; this.wait = 0.9; this.near.copy(c.near); const L = c.city?.layout; if (!L || L.empty || !c.feet) { if (!c.city) this.clear(); return; }
    for (const [k, p] of this.up) if (p.door.distanceTo(c.near) > DROP) { p.dispose(); this.up.delete(k); }
    const d = a.copy(c.near).normalize(), cell = L.toCell(d.x, d.y, d.z), site = L.world ? null : L.terrain.cityAt(d.x, d.y, d.z, 1.1); if (!site && !L.world) return;
    for (const n of nightsOf(L, L.scheme({ face: cell.face, cx: cell.cx, cy: cell.cy, site }))) {
      if (this.up.has(n.key) || V(...n.step).multiplyScalar(c.near.length()).distanceTo(c.near) > BUILD) continue; const o = L.fetch(n.face, n.cx, n.cy); if (!o || o.ruins?.length) continue;
      if (!n.town) n.town = districtName(L, n.face, n.cx, n.cy); this.up.set(n.key, new Porch(n, L, this.body, c)); break; // one at a time
    }
  }
  acts(feet: THREE.Vector3): Act[] { const o: Act[] = []; for (const p of this.up.values()) if (p.ready && p.door.distanceToSquared(feet) < 60) o.push({ key: `night${p.n.key}`, pos: p.door, reach: 3.2, first: true, label: `Go into ${p.n.name}`, do: () => this.go(p) }); return o; }
  private go(p: Porch) { if (this.going) return; this.going = true; void visit(this.c, p.n, this.body, this.c.city?.layout.style ?? 'clean', p.door.clone().normalize(), p.door.length() - this.body.def.radius, () => !!this.c.feet && this.c.feet.distanceTo(p.door) < 9).catch(() => this.c.say('The door is stuck', 'This part of the game could not be fetched. Check the connection and try again', true)).finally(() => { this.going = false; }); }
  sights(feet: THREE.Vector3): Sight[] { const o: Sight[] = []; for (const p of this.up.values()) { const d = p.door.distanceTo(feet); if (p.ready && d > 9 && d < 150) o.push({ key: `night${p.n.key}`, pos: p.seat.global(0, 5.4, 1.6, V()), label: p.n.name, sub: VENUES[p.n.venue].label }); } return o; }
  collide(p: THREE.Vector3, r: number) { for (const q of this.up.values()) q.collide(p, r); }
  private clear() { for (const p of this.up.values()) p.dispose(); this.up.clear(); }
  dispose() { this.clear(); }
}
const layer: WorldLayer = { suits: (d) => d.cities.length > 0 || d.type === 'city', make: (b, c) => new Nightlife(b, c) };
export default layer;
