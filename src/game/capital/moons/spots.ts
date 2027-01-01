import * as THREE from 'three';
import type { PlanetBody } from '../../../render/planet';
import type { World } from '../../../render/world';
import { MOONS, UNDER, isMoon, stations, type MoonId } from '../../../universe/capital/moons/plan';
import type { WildDef, WildId, WildSpot } from '../../../universe/wilds';
import type { Mark } from '../../flight';

export { isMoon };
type V3 = THREE.Vector3;
const q0 = new THREE.Quaternion(), v0 = new THREE.Vector3();
/**
 * Where the three moons are. They hang over the Metropole and turn with it for as long as the player does, down there or near it. For
 * somebody out in space by himself they stand still, as he does; when he comes back down they go home to their places over the city.
 */
export class Hang {
  /** How the planet lay when they last went with it. */ readonly quat = new THREE.Quaternion();
  /** Own axes of each, in the planet's: y up over the palace, z looking down at it. */ readonly base = new THREE.Quaternion();
  readonly at: [V3, V3, V3]; readonly marks: Mark[]; private was = new THREE.Vector3(1e30, 0, 0);
  constructor(readonly body: PlanetBody) {
    const d = body.def; this.at = stations(d.axis, d.radius).map((p) => new THREE.Vector3(...p)) as [V3, V3, V3]; this.quat.copy(body.quat);
    const y = new THREE.Vector3(...UNDER).normalize(), z = y.clone().multiplyScalar(d.radius).sub(this.at[1]); z.addScaledVector(y, -z.dot(y)).normalize(); this.base.setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
    this.marks = MOONS.map((m) => ({ key: m.key, name: m.name, kind: 'Death star', pos: new THREE.Vector3(), radius: 0, body, spot: m.r * 3.4 })); this.lay();
  }
  private lay() { this.at.forEach((p, i) => this.marks[i]!.pos.copy(p).applyQuaternion(this.quat).add(this.body.pos)); }
  /** True while they go round with the planet. */ with = true;
  step(here: V3, dt: number) {
    const R = this.body.def.radius, far = here.distanceTo(this.body.pos), near = far < R * 1.7, jumped = this.was.distanceTo(here) > 15e4 + dt * 4e5; this.was.copy(here); this.with = near; if (!near) return;
    const off = this.quat.angleTo(this.body.quat); if (jumped || off < 0.02 || far < R * 1.04) this.quat.copy(this.body.quat); else this.quat.rotateTowards(q0.copy(this.body.quat), dt * (0.012 + off * 0.12)); this.lay();
  }
  /** From the planet's axes, as they hang now, to system space. */
  out(p: V3, to: V3) { return to.copy(p).applyQuaternion(this.quat).add(this.body.pos); }
  /** How each of them lies. */
  lie(to: THREE.Quaternion) { return to.copy(this.quat).multiply(this.base); }
}
const hangs = new WeakMap<PlanetBody, Hang>();
export const hangOf = (b: PlanetBody): Hang => { let h = hangs.get(b); if (!h) hangs.set(b, (h = new Hang(b))); return h; };
export const moonId = (key: string) => +key.slice(5) as MoonId;
/** As `Wilds` has the things in its own list: nothing wild about them, but they are flown round, hailed and gone into the same way. */
export function moonSpots(world: World): { spot: WildSpot; mark: Mark }[] {
  const body = world.planets.find((b) => b.def.prime); if (!body) return [];
  const h = hangOf(body); return MOONS.map((m, i) => { const mark = h.marks[i]!, def = { id: m.key as WildId, name: m.name, what: m.what, todo: m.todo, rumour: '', css: m.css, size: m.r * 2.6 } as WildDef; return { mark, spot: { def, pos: v0.copy(mark.pos).toArray(), planet: body.def.id, seed: 0x3005 + i, name: m.name, reach: 2.4e7, stand: m.r * 3.4, size: m.r * 2.6 } as WildSpot }; });
}
