import * as THREE from 'three';
import type { ShipId } from '../universe/arms';
import { BERTHS, EVIL, YARD, berths, racks, type Vast } from './citadel';
import { buildCraft, type PlayerCraft } from './craft';
import type { P3 } from './flagship-rooms';
import { buildHull } from './hulls';
import { Legion } from './legion';
import { Glints, hullMaterial, type HullUniforms } from './stationkit';
import type { World } from './world';

/** Anything the captain can walk up to and fly away in. Ship axes; `pos` is where the ship's own middle goes, `face` the way its nose points. */
export interface FleetShip { model: ShipId; pos: THREE.Vector3; face: THREE.Vector3; /** Somebody has it out. */ out?: boolean }

const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), p0 = new THREE.Vector3(), hidden = new THREE.Matrix4().makeScale(0, 0, 0);

/** What moves, shines and stands about in one of the two great halls: legions, lamps and ships. Everything in the hall's own axes. */
export class Deep {
  readonly root = new THREE.Group();
  readonly fxRoot = new THREE.Group();
  readonly legion: Legion;
  private lamps: Glints;
  private craft: { of: PlayerCraft; ships: FleetShip[]; at: THREE.Matrix4[]; parts: { mesh: THREE.InstancedMesh; each: THREE.Matrix4[]; far: number }[] }[] = [];
  private trash: { dispose(): void }[] = [];
  private seen = '';

  constructor(private world: World, private o: P3, plan: Vast, time: THREE.IUniform, mist: THREE.Vector4, key: P3) {
    this.root.position.set(...o); this.fxRoot.position.set(...o);
    this.legion = new Legion(world, this.root, plan.muster, mist, key);
    this.lamps = new Glints(plan.stars.length, world.pipe.depthUniforms, time);
    for (const s of plan.stars) this.lamps.add(...s.p, s.s, ...s.c, s.blink);
    this.lamps.flush();
    this.fxRoot.add(this.lamps.mesh);
  }

  /** Fighters in the racks, and two of every ship there is in the berths. */
  *moor(fleet: FleetShip[], u: HullUniforms): Generator<void, void> {
    const f = buildHull('interceptor', 1, 0, false), g0 = f.geo;
    // Lit from below by the catwalk and from above by nothing much.
    g0.bake((_x, y, _z, _nx, ny, _nz, o) => { const e = 2 + 4 * Math.max(ny, 0) + 0.5 * Math.max(-ny, 0); o[0] = e + 0.5 * Math.max(-ny, 0); o[1] = e * 0.8; o[2] = e * 0.86 + y * 0.01; });
    const geo = g0.build(), mat = hullMaterial(this.world.lit, u, 'rooms'), list = racks(), pack = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((r, i) => pack.setMatrixAt(i, m4.compose(p0.set(r.x, r.y - 5 + f.feet, r.z), q0.setFromAxisAngle(UP, r.ry), ONE)));
    pack.frustumCulled = false; this.root.add(pack); this.trash.push(geo, mat, pack);
    yield;
    // The lamps over the berths, near enough: what the open sky would give, but colder.
    const lit = { ...this.world.self, uStarAmb: { value: new THREE.Color(2.1, 2.35, 2.75) }, uSunE: { value: new THREE.Color(0, 0, 0) } };
    for (const b of BERTHS) {
      const stage = { scene: new THREE.Scene(), fx: new THREE.Scene(), lit }, c = buildCraft(this.world, b.model, stage), all = berths().filter((q) => q.model === b.model);
      c.gear = 1; c.throttle = 0; c.update(1, 1); c.update(1, 1);
      yield;
      const at = all.map((q) => new THREE.Matrix4().compose(new THREE.Vector3(q.x, q.y, q.z), new THREE.Quaternion().setFromAxisAngle(UP, (-q.dx * Math.PI) / 2), ONE)), parts = [], ships: FleetShip[] = [];
      for (const q of all) { const s: FleetShip = { model: q.model, pos: new THREE.Vector3(q.x, q.y, q.z).add(p0.set(...this.o)), face: new THREE.Vector3(q.dx, 0, 0) }; ships.push(s); fleet.push(s); }
      for (const m of [...c.group.children] as THREE.Mesh[]) {
        const each: THREE.Matrix4[] = [];
        m.updateMatrix();
        if (m instanceof THREE.InstancedMesh) for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, m4); each.push(m.matrix.clone().multiply(m4)); } else each.push(m.matrix.clone());
        const mesh = new THREE.InstancedMesh(m.geometry, m.material, each.length * all.length);
        mesh.renderOrder = m.renderOrder; mesh.frustumCulled = false; mesh.castShadow = m.castShadow; mesh.receiveShadow = true; this.root.add(mesh); this.trash.push(mesh);
        parts.push({ mesh, each, far: m.name === 'hull' ? 1e9 : m.name === 'mech' ? 210 : 130 });
      }
      this.craft.push({ of: c, ships, at, parts });
      yield;
    }
  }

  /** `eye` in ship axes. */
  update(time: number, eye: THREE.Vector3) {
    const e = p0.copy(eye).sub(this.root.position).clone();
    this.legion.update(time, e);
    // The insides of a landing leg are nobody's business from across the hall.
    const d = this.craft.map((c) => c.at.map((m) => e.distanceTo(p0.setFromMatrixPosition(m)))), sig = this.craft.map((c, i) => c.ships.map((s, j) => (s.out ? 'x' : d[i]![j]! > 210 ? 2 : d[i]![j]! > 130 ? 1 : 0)).join('')).join();
    if (sig === this.seen) return;
    this.seen = sig;
    this.craft.forEach((c, i) => {
      for (const p of c.parts) {
        let n = 0;
        c.at.forEach((m, j) => { if (!c.ships[j]!.out && d[i]![j]! < p.far) for (const x of p.each) p.mesh.setMatrixAt(n++, x.determinant() ? m4.multiplyMatrices(m, x) : hidden); });
        p.mesh.count = n; p.mesh.visible = n > 0; p.mesh.instanceMatrix.needsUpdate = true;
      }
    });
  }
  set visible(on: boolean) { this.root.visible = on; this.fxRoot.visible = on; }
  dispose() {
    this.legion.dispose(); this.lamps.dispose();
    for (const c of this.craft) c.of.dispose();
    for (const t of this.trash) t.dispose();
    this.root.removeFromParent(); this.fxRoot.removeFromParent();
  }
}
/** The colour of the force that keeps the air in, and the hole it fills. */
export const GATE = { w: YARD.door * 2, h: YARD.lintel, z: YARD.z1 - 2, c: EVIL.light } as const;
