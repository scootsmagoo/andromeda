import { inDoorway } from '../universe/capital/guide/doorway';
import * as THREE from 'three';
import type { Vec3 } from '../core/math';
import { LAMPS, RIDGE, Skin, roadHalf, type Block, type CityLayout } from '../universe/citylayout';
import { inClear } from '../universe/transit';
import { floorAt, streetPlan, type Fit, type FitKind } from '../universe/streetplan';
import { lampId, thingId } from '../universe/kerbs';
import { lampScale } from '../render/fits/lamps';
import { outline, solid, type Solid } from './crash';

/** A flat patch of a planet: a corner to measure from, and east, up and the other one. Good for a few hundred metres. */
export class Patch {
  readonly o = new THREE.Vector3(1e12, 0, 0); readonly x = new THREE.Vector3(1, 0, 0); readonly u = new THREE.Vector3(0, 1, 0); readonly z = new THREE.Vector3(0, 0, 1);
  /** Turns planet axes into these. */
  readonly q = new THREE.Quaternion(); readonly inv = new THREE.Quaternion();
  lay(at: THREE.Vector3) {
    this.o.copy(at); this.u.copy(at).normalize();
    this.x.set(Math.abs(this.u.y) < 0.9 ? 0 : 1, Math.abs(this.u.y) < 0.9 ? 1 : 0, 0).cross(this.u).normalize(); this.z.copy(this.x).cross(this.u);
    this.inv.setFromRotationMatrix(m4.makeBasis(this.x, this.u, this.z)); this.q.copy(this.inv).invert();
  }
  /** A place, planet axes to patch and back; and a direction. */
  to(p: THREE.Vector3, out: THREE.Vector3) { return this.dir(out.copy(p).sub(this.o), out); }
  dir(d: THREE.Vector3, out: THREE.Vector3) { const { x: X, u: U, z: Z } = this, { x, y, z } = d; return out.set(X.x * x + X.y * y + X.z * z, U.x * x + U.y * y + U.z * z, Z.x * x + Z.y * y + Z.z * z); }
  out(p: THREE.Vector3, to: THREE.Vector3) { return this.way(p, to).add(this.o); }
  way(d: THREE.Vector3, to: THREE.Vector3) { const { x: X, u: U, z: Z } = this, { x, y, z } = d; return to.set(X.x * x + U.x * y + Z.x * z, X.y * x + U.y * y + Z.y * z, X.z * x + U.z * y + Z.z * z); }
}
const m4 = new THREE.Matrix4(), t0 = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), d3: Vec3 = [0, 0, 0];

/** Something on the pavement, and how to find it again: which block it belongs to and which of its things it is. */
export interface Thing { id: number; o: Block; f: Fit; /** Height it stands on, over the block's own. */ base: number }
/** Kilos, and the metres a second it takes to have it off its feet. What is not here is either too solid to move or too flat to matter. */
const LIGHT: Partial<Record<FitKind, readonly [number, number]>> = {
  bench: [90, 2.5], bin: [38, 1.2], planter: [230, 4.5], bikes: [60, 1.5], post: [90, 3.5], hydrant: [110, 3.5], cabinet: [170, 5], cart: [140, 2.5], sign: [55, 2.5], charger: [120, 3.5],
  signal: [130, 5], bollard: [110, 6], stall: [230, 3], table: [34, 0.8], lamp: [150, 5.5], urn: [120, 3.5], crates: [48, 0.8], barrels: [75, 1.5], washing: [14, 0.5], flag: [45, 2], swing: [130, 4], piece: [55, 1.5], bush: [9, 0.6],
};
const FLAT = new Set<FitKind>(['lawn', 'bed', 'jet', 'mat', 'board8', 'inlay', 'string', 'rug', 'sail', 'reeds', 'vent']);
export const lampHeight = (line: number) => (roadHalf(line) > 8 ? 9 : 6.4);

/** Everything a block has standing about on its pavements that a car can meet. Lamps are not in the plan: they go by the rule. */
export function things(L: CityLayout, o: Block): Thing[] {
  const out: Thing[] = [], rise = (x: number, z: number) => { L.at(o, x, z, d3); return Math.max(L.terrain.height(d3[0], d3[1], d3[2]) - o.ground, floorAt(o, x, z)); };
  streetPlan(o, L.look(o), L.style).forEach((f, i) => { if (!FLAT.has(f.k)) out.push({ id: thingId(o, i), o, f, base: rise(f.x, f.z) }); });
  const low = lampScale(L.look(o));
  for (let side = 0; side < 4; side++) {
    const along = side < 2, line = along ? o.cx + side : o.cy + side - 2, s = side & 1 ? 1 : -1, crossA = along ? o.cy : o.cx, len = along ? o.lv : o.lu, off = s * ((along ? o.lu : o.lv) / 2 - roadHalf(line) - 0.8);
    LAMPS.forEach((f, i) => {
      if (f * len < roadHalf(crossA) + 1 || (1 - f) * len < roadHalf(crossA + 1) + 1) return;
      const p = (f - 0.5) * len, x = along ? off : p, z = along ? p : off;
      if (inClear(o.clear, x, z, 0.6) || inDoorway(o, x, z, 0.3)) return;
      out.push({ id: lampId(o, side, i), o, f: { k: 'lamp', x, z, a: along ? Math.atan2(-s, 0) : Math.atan2(0, s), hx: 0.12, hz: 0.12, t: lampHeight(line) * low, s: -1, solid: false }, base: rise(x, z) });
    });
  }
  return out;
}

/** Turns whatever stands near into solids on one patch, a block at a time, and keeps them for as long as the patch lies. */
export class Kerbside {
  private blocks = new Map<number, Solid[]>();
  private plans = new Map<number, Thing[]>();
  /** `gone` says what has been knocked down already. */
  constructor(readonly patch: Patch, private layout: CityLayout, private gone: (id: number) => boolean = () => false) {}
  clear() { this.blocks.clear(); }
  /** One place in a block's own metres, on the patch. */
  private at(o: Block, x: number, y: number, z: number, out: THREE.Vector3) {
    const r = this.layout.R + o.ground + y;
    out.set(o.dir[0] * r + o.eu[0] * x + o.ev[0] * z, o.dir[1] * r + o.eu[1] * x + o.ev[1] * z, o.dir[2] * r + o.eu[2] * x + o.ev[2] * z);
    return this.patch.to(out, out);
  }
  private lay(o: Block, pts: Float64Array) {
    const e = this.patch.dir(t1.set(...o.eu), t1), f = this.patch.dir(t2.set(...o.ev), t2), out = new Float64Array(pts.length);
    for (let i = 0; i < pts.length; i += 2) { out[i] = e.x * pts[i]! + f.x * pts[i + 1]!; out[i + 1] = e.z * pts[i]! + f.z * pts[i + 1]!; }
    // Some faces are laid out the other way round. An outline has to go the one way.
    if (e.x * f.z - e.z * f.x < 0) for (let i = 0, j = out.length - 2; i < j; i += 2, j -= 2) { const a = out[i]!, b = out[i + 1]!; out[i] = out[j]!; out[i + 1] = out[j + 1]!; out[j] = a; out[j + 1] = b; }
    return out;
  }
  private seen = 0;
  of(o: Block): Solid[] {
    // A house that has come down is no longer in the way, though its rubble is.
    if (this.seen !== this.layout.version) { this.seen = this.layout.version; this.blocks.clear(); this.plans.clear(); }
    const had = this.blocks.get(o.key);
    if (had) return had;
    if (this.plans.size > 60) this.plans.clear();
    let plan = this.plans.get(o.key);
    if (!plan) this.plans.set(o.key, (plan = things(this.layout, o)));
    const list: Solid[] = [];
    for (const v of o.vols) {
      if (v.skin === Skin.Water) continue;
      const c = this.at(o, v.x, 0, v.z, t0);
      list.push(solid(c.x, c.z, c.y + (v.b > 0 ? v.b : -14), c.y + v.t, this.lay(o, outline(v.n === RIDGE ? 4 : v.n, v.hx, v.hz, v.a)), { taper: v.n === RIDGE ? 1 : v.taper, ref: v }));
    }
    for (const t of plan) {
      const { f } = t, light = LIGHT[f.k], tree = f.k === 'tree';
      if ((!light && !tree && !f.solid) || this.gone(t.id)) continue;
      // Trees along a kerb are young. Those in parks have been there longer than the cars have.
      const young = tree && o.kind !== 'park', [mass, snap] = light ?? (young ? [700, 17] : [Infinity, Infinity]), c = this.at(o, f.x, t.base, f.z, t0);
      const round = tree || f.k === 'lamp' || f.k === 'signal' || f.k === 'sign' || f.k === 'bollard' || f.k === 'hydrant', hx = tree ? 0.2 : f.hx, hz = tree ? 0.2 : f.hz;
      list.push(solid(c.x, c.z, c.y - 0.6, c.y + (tree ? 4.5 : Math.max(f.t, 0.5)), this.lay(o, outline(round ? 8 : 4, hx, hz, f.a)), { mass, snap, ref: t }));
    }
    this.blocks.set(o.key, list);
    return list;
  }
  /** Where one thing stands, on the patch, and that it no longer does. */
  where(t: Thing, out: THREE.Vector3) { return this.at(t.o, t.f.x, t.base, t.f.z, out); }
  forget(t: Thing) { for (const s of this.blocks.get(t.o.key) ?? []) if (s.ref === t) s.gone = true; }
  /** Adds what stands within reach of a place on the patch. */
  near(x: number, y: number, z: number, reach: number, out: Solid[]) {
    const p = this.patch.out(t0.set(x, y, z), t0);
    // Blocks lean out over their streets by nothing, so a little more than the reach will do.
    this.layout.around(p.x, p.y, p.z, reach + 4, (o) => { for (const s of this.of(o)) if (!s.gone && (s.x - x) ** 2 + (s.z - z) ** 2 < (s.r + reach) ** 2) out.push(s); });
  }
}
export const isThing = (r: unknown): r is Thing => !!r && typeof r === 'object' && 'f' in r && 'o' in r;
