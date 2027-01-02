import * as THREE from 'three';
import type { PlanetBody } from '../../../render/planet';
import type { Purpose } from '../../../universe/character';
import type { CityLayout } from '../../../universe/citylayout';
import type { Block } from '../../../universe/cityvol';
import type { Scheme } from '../../../universe/zoning';
import type { Act, Ctx, Layer } from '../../field';
import { granary } from './granary';
import { pilgrim } from './pilgrim';
import { pleasure } from './pleasure';
import { signal } from './signal';
import { spa } from './spa';
import { university } from './university';

/** The parts of public buildings that move, make a noise or can be used, by purpose. */
export type LiveMaker = (body: PlanetBody, c: Ctx, o: Block, what: 'great' | 'lesser') => Layer;
export const CIVIC_LAYERS: Partial<Record<Purpose, LiveMaker>> = { granary, pilgrim, pleasure, signal, spa, university };

const REACH = { low: 1600, medium: 2200, high: 2800 }, d = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3();
interface Up { key: string; o: Block; layer: Layer; at: THREE.Vector3 }
/** Puts them up as the player comes near and takes them down after, one at a time. A building with its walls blown in goes without until it is mended. */
export class CivicLayers implements Layer {
  readonly up: Up[] = [];
  private wait = 0; private last = new THREE.Vector3(1e12, 0, 0); private layout: CityLayout | null = null; private city: Ctx['city'] = null; private schemes = new Set<Scheme>();
  constructor(private body: PlanetBody) {}
  update(dt: number, c: Ctx) {
    if (this.city !== c.city) { this.clear(); this.city = c.city; this.layout = c.city?.layout ?? null; }
    const L = this.layout; if (!L || L.empty) return;
    if ((this.wait -= dt) <= 0 || this.last.distanceToSquared(c.near) > 200 * 200) { this.wait = 1.3; this.last.copy(c.near); this.sweep(L, c); }
    for (const u of this.up) u.layer.update(dt, c);
  }
  private sweep(L: CityLayout, c: Ctx) {
    const R = L.R, reach = REACH[c.world.quality] * c.world.lean; d.copy(c.near).normalize(); this.schemes.clear();
    if (c.near.length() - R < reach * 2) {
      if (L.world) { t.set(Math.abs(d.y) < 0.9 ? 0 : 1, Math.abs(d.y) < 0.9 ? 1 : 0, 0).cross(d).normalize(); n.copy(d).cross(t); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const x = d.x + ((t.x * i + n.x * j) * reach) / R, y = d.y + ((t.y * i + n.y * j) * reach) / R, z = d.z + ((t.z * i + n.z * j) * reach) / R, l = Math.hypot(x, y, z); this.schemes.add(L.scheme({ ...L.toCell(x / l, y / l, z / l), site: null })); } }
      else for (const s of L.terrain.cities) if (Math.hypot(s.x - d.x, s.y - d.y, s.z - d.z) * R < s.radius + reach) this.schemes.add(L.scheme({ ...L.toCell(s.x, s.y, s.z), site: s }));
    }
    const whole = (o: Block) => !o.ruins?.length;
    for (let i = this.up.length - 1; i >= 0; i--) { const u = this.up[i]!, o = L.fetch(u.o.face, u.o.cx, u.o.cy); if (u.at.distanceTo(c.near) > reach * 1.15 || !o || !whole(o)) { u.layer.dispose(); this.up.splice(i, 1); } }
    for (const s of this.schemes) { const make = CIVIC_LAYERS[s.purpose]; if (make) for (const what of ['great', 'lesser'] as const) {
      const q = s.civic[what], key = `${s.key}${what}`; if (!q || this.up.some((u) => u.key === key)) continue; const o = L.fetch(s.face, q[0], q[1]); if (!o || !whole(o)) continue;
      const at = new THREE.Vector3(...o.dir).multiplyScalar(R + o.ground); if (at.distanceTo(c.near) > reach) continue; this.up.push({ key, o, at, layer: make(this.body, c, o, what) }); return;
    } }
  }
  private clear() { for (const u of this.up) u.layer.dispose(); this.up.length = 0; this.wait = 0; }
  dispose() { this.clear(); }
  collide(p: THREE.Vector3, r: number) { for (const u of this.up) u.layer.collide?.(p, r); }
  floor(p: THREE.Vector3) { let f = -Infinity; for (const u of this.up) f = Math.max(f, u.layer.floor?.(p) ?? -Infinity); return f; }
  ceiling(p: THREE.Vector3) { let f = Infinity; for (const u of this.up) f = Math.min(f, u.layer.ceiling?.(p) ?? Infinity); return f; }
  blocked(p: THREE.Vector3) { return this.up.some((u) => u.layer.blocked?.(p)); }
  acts(feet: THREE.Vector3): Act[] { return this.up.flatMap((u) => u.layer.acts?.(feet) ?? []); }
}
