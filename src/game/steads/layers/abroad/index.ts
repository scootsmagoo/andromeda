import * as THREE from 'three';
import type { PlanetBody } from '../../../../render/planet';
import { Seat } from '../../../../render/seat';
import { wardAt } from '../../../../universe/capital';
import { portPlan } from '../../../../universe/capital/abroad';
import type { Block, CityLayout } from '../../../../universe/citylayout';
import { HOSTED } from '../../../capital/guide/ways';
import type { Act, Ctx, Layer, Sight } from '../../../field';
import type { WorldLayer } from '../../kit';
import { Port, type Spot } from './port';

/**
 * Ports of city worlds, wherever one comes down: somebody who says where this is and what there is, a taxi to somewhere quite different, and
 * something to play beside the pads. One at a time, the nearest. The sixteen ports of the Metropole have people of their own: capital/guide.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V();
/** Which way round a block lies: patch axes have +x the block’s own. From the same mark as Seat, which takes another near the poles. */
const turnOf = (L: CityLayout, o: Block, d: THREE.Vector3) => { const x = (Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).cross(d).normalize(), eu = V(...L.at(o, 10, 0, [0, 0, 0])).sub(d); eu.addScaledVector(d, -eu.dot(d)).normalize(); return Math.atan2(V().crossVectors(x, eu).dot(d), x.dot(eu)); };
class Abroad implements Layer {
  private P: Port | null = null; private wait = 0.2;
  constructor(private b: PlanetBody, _c: Ctx) {}
  update(dt: number, c: Ctx) {
    const P = this.P; P?.update(dt, c); HOSTED.far = P && !c.room ? P.far : 1e9; if ((this.wait -= dt) > 0) return; this.wait = 0.5;
    const L = c.city?.body === this.b ? c.city.layout : null, l = c.near.length(); if (!L || !L.world || l - this.b.def.radius > 1800) { this.drop(); return; } if (c.room) return;
    const s = this.nearest(L, a.copy(c.near).divideScalar(l)); if (P && (!s || s.plan.key !== P.spot.plan.key) && P.far > 420) this.drop(); if (!s) return;
    // Whichever pad the ship came down on, or is about to: the way out of its door is what all this is turned to.
    const at = c.parked && c.parked.distanceTo(c.near) < 200 ? c.parked : c.near, q = new Seat(this.b, s.dir, s.h, s.turn).local(at, V()), pad: [number, number] = [q.x < 0 ? -1 : 1, q.z < 0 ? -1 : 1];
    if (this.P && c.parked && c.parked.distanceTo(c.near) < 22 && (this.P.pad[0] !== pad[0] || this.P.pad[1] !== pad[1])) this.drop(); if (!this.P) this.P = new Port(s, this.b, c, pad);
  }
  private nearest(L: CityLayout, d: THREE.Vector3): Spot | null {
    const p = L.pad(d.x, d.y, d.z, 520); if (!p) return null; const q = L.toCell(...p.dir); if (wardAt(L, q.face, q.cx, q.cy)) return null; if (this.P?.spot.key === `${q.face}.${q.cx}.${q.cy}`) return this.P.spot;
    const o = L.fetch(q.face, q.cx, q.cy); if (!o?.slab || o.ruins?.length) return null; const dir = V(...L.at(o, 0, 0, [0, 0, 0])).normalize(); return { key: `${q.face}.${q.cx}.${q.cy}`, plan: portPlan(L, q.face, q.cx, q.cy), name: p.name.split(' port')[0]!, dir, h: o.ground + o.slab.t, deck: o.slab, turn: turnOf(L, o, dir), L };
  }
  private drop() { this.P?.dispose(); this.P = null; }
  acts(f: THREE.Vector3): Act[] { return this.P?.acts(f) ?? []; } sights(f: THREE.Vector3): Sight[] { return this.P?.sights(f) ?? []; } goal() { return this.P?.goal() ?? null; }
  collide(p: THREE.Vector3, r: number) { if (this.P && this.P.far < 130) this.P.collide(p, r); } floor(p: THREE.Vector3) { return this.P && this.P.far < 130 ? this.P.floor(p) : -Infinity; } ceiling(p: THREE.Vector3) { return this.P && this.P.far < 130 ? this.P.ceiling(p) : Infinity; } blocked(p: THREE.Vector3) { return !!this.P && this.P.far < 130 && this.P.blocked(p); }
  /** For scripts. */ get port() { return this.P; }
  dispose() { this.drop(); HOSTED.far = 1e9; }
}
export default { suits: (d) => d.type === 'city', make: (b, c) => new Abroad(b, c) } satisfies WorldLayer;
