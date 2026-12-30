import * as THREE from 'three';
import type { Vec3 } from '../core/math';
import type { HullStyle } from '../universe/civ';
import { roadHalf, type CityLayout } from '../universe/citylayout';
import { MAKES, besideOf, floorOf, pointAt, type Dir, type Line, type Net, type Station } from '../universe/transit';
import { liftAt, works, type Works } from '../universe/transitworks';
import type { KitUniforms } from './citykit';
import { SlowWork } from './life';
import type { PlanetBody } from './planet';
import { Soup, streetMaterial } from './streetkit';
import { carriage, doors, farCar } from './transitcar';
import { TASTE, TransitSheet } from './transitsheet';
import { cage, platform } from './transitstop';
import { PIECE, masts, way, type Mast } from './transitway';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3();

/** One platform: where the middle of a train stops, and which way it is facing. */
export interface Halt { net: Net; line: Line; station: Station; dir: Dir; call: number; W: Works; H: number; pos: V3; x: V3; y: V3; z: V3; quat: THREE.Quaternion; /** Metres from the player. */ d: number }
/** One carriage, now. `quat` turns its own axes to the planet's; `pos` is the middle of its floor. */
export interface Coach { net: Net; line: Line; k: number; c: number; id: number; pos: V3; quat: THREE.Quaternion; fwd: V3; up: V3; side: V3; v: number; /** 0 shut to 1. */ door: number; /** Standing at this call of the line, or on the way to it. */ call: number; standing: boolean; left: number; d: number; /** Drawn in full, and solid. */ near: boolean }

const m0 = new THREE.Matrix4(), v0 = V(), p0: Vec3 = [0, 0, 0], p1: Vec3 = [0, 0, 0];
/** Sets up a frame from a point on a course and the way it runs there. */
export function frame(pos: V3, fwd: V3, x: V3, y: V3, z: V3, q: THREE.Quaternion) {
  y.copy(pos).normalize(); x.crossVectors(fwd, y).normalize(); y.crossVectors(x, fwd).normalize(); z.copy(fwd).negate(); q.setFromRotationMatrix(m0.makeBasis(x, y, z));
}
export function haltOf(L: CityLayout, net: Net, line: Line, call: number): Halt {
  const c = line.calls[call]!, station = net.stations[c.station]!, H = floorOf(L, line.mode), h: Halt = { net, line, station, dir: c.dir, call, W: works(line.mode, roadHalf(station.street) - MAKES[line.mode].off, H), H, pos: V().set(...pointAt(line, c.s, p0)), x: V(), y: V(), z: V(), quat: new THREE.Quaternion(), d: 0 };
  const f = V().set(...pointAt(line, c.s + 6, p1)).sub(v0.set(...pointAt(line, c.s - 6, p0))).normalize(); frame(h.pos, f, h.x, h.y, h.z, h.quat);
  return h;
}

const STOPS = 330, TRACK = 1500, FULL = 230;
interface Built { group: THREE.Group; geos: THREE.BufferGeometry[]; cages: THREE.Mesh[]; H: number; dead: boolean }
interface Rig { car: (THREE.BufferGeometry | null)[]; door: THREE.BufferGeometry; far: THREE.InstancedMesh }

/** One network as drawn: its sheet, its tracks by the piece, the platforms near by, and every carriage on it. */
class NetLook {
  readonly group = new THREE.Group();
  private sheet: TransitSheet; readonly near: THREE.MeshStandardMaterial; private far: THREE.MeshStandardMaterial;
  private pieces = new Map<string, Built>(); private stops = new Map<string, Built>(); private rigs = new Map<number, Rig>(); readonly poles = new Map<number, Mast[]>();
  private pool: { body: THREE.Mesh; door: THREE.Mesh }[] = []; private anchor = V().set(1e12, 0, 0);
  constructor(readonly net: Net, body: PlanetBody, private L: CityLayout, private style: HullStyle, kit: KitUniforms, small: boolean, private work: SlowWork) {
    this.sheet = new TransitSheet(net, style, small ? 1024 : 2048); work.add(this.sheet.draw());
    this.near = streetMaterial(body.lit, kit, this.sheet.tex, STOPS * 0.8, STOPS); this.far = streetMaterial(body.lit, kit, this.sheet.tex, TRACK * 0.8, TRACK);
    this.far.polygonOffset = true; this.far.polygonOffsetFactor = -1; this.far.polygonOffsetUnits = -1;
  }
  mastsOf(l: Line) { let m = this.poles.get(l.id); if (!m) this.poles.set(l.id, (m = masts(this.L, this.net, l))); return m; }
  private rig(l: Line): Rig {
    let r = this.rigs.get(l.id); if (r) return r;
    const T = TASTE[this.style], m = MAKES[l.mode], far = new THREE.InstancedMesh(farCar(l, T).build(m.long)!, this.far, Math.max(1, l.n * m.cars)); far.count = 0; far.frustumCulled = false; far.matrixAutoUpdate = false; this.group.add(far);
    this.rigs.set(l.id, (r = { car: [null, null, null], door: doors(l, T).build(m.long)!, far })); return r;
  }
  private car(l: Line, c: number) { const r = this.rig(l), m = MAKES[l.mode], end = c === 0 ? 0 : c === m.cars - 1 ? 2 : 1; return (r.car[end] ??= carriage(l, end, m.cars === 1, this.style, TASTE[this.style], this.sheet).build(m.long)!); }

  sweep(f: V3, halts: readonly Halt[]) {
    const up = V().copy(f).normalize(), T = TASTE[this.style], want = new Set<string>();
    for (const l of this.net.lines) for (let s = 0; s < l.length; s += PIECE) {
      const at = pointAt(l, Math.min(s + PIECE / 2, l.length - 1), p0), d = v0.set(...at).distanceTo(f), key = `${l.id}:${s}`; if (d > TRACK + PIECE / 2) continue;
      want.add(key); if (this.pieces.has(key)) continue;
      const b = this.blank(at, this.pieces, key), A: Vec3 = [at[0], at[1], at[2]];
      this.work.add(this.lay(b, l, s, A), () => (d < 500 ? 1 : 3));
    }
    for (const [k, b] of this.pieces) if (!want.has(k)) this.drop(b, this.pieces, k);
    const near = new Set<string>();
    for (const h of halts) if (h.net === this.net && h.d < STOPS + 30) {
      const key = `${h.line.id}:${h.call}`; near.add(key); if (this.stops.has(key)) continue;
      const b = this.blank([h.pos.x, h.pos.y, h.pos.z], this.stops, key); b.group.quaternion.copy(h.quat); b.group.updateMatrix(); b.H = h.H;
      this.work.add(this.raise(b, h), () => (h.d < 120 ? 0 : 2));
    }
    for (const [k, b] of this.stops) if (!near.has(k)) this.drop(b, this.stops, k);
    void up; void T;
  }
  private blank(at: Vec3, to: Map<string, Built>, key: string): Built { const b: Built = { group: new THREE.Group(), geos: [], cages: [], H: 0, dead: false }; b.group.position.set(...at); b.group.matrixAutoUpdate = false; b.group.updateMatrix(); this.group.add(b.group); to.set(key, b); return b; }
  private drop(b: Built, from: Map<string, Built>, key: string) { b.dead = true; this.group.remove(b.group); b.geos.forEach((g) => g.dispose()); from.delete(key); }
  private mesh(b: Built, s: Soup, r: number, mat: THREE.Material, shadow: boolean) { const g = s.build(r); if (!g) return null; const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; b.geos.push(g); b.group.add(m); return m; }
  private *lay(b: Built, l: Line, s0: number, at: Vec3): Generator<void, void> {
    const m = this.mastsOf(l).filter((q) => { const s = Math.floor(this.along(l, q) / PIECE) * PIECE; return s === s0; }); yield;
    const s = new Soup(); for (const _ of way(s, l, s0, at, TASTE[this.style], m)) { if (b.dead) return; yield; }
    this.mesh(b, s, PIECE * 0.75, this.far, l.mode !== 'tram');
  }
  private near2 = new Map<Mast, number>();
  /** How far round its line a mast is. */
  private along(l: Line, q: Mast) { let s = this.near2.get(q); if (s !== undefined) return s; let best = Infinity, p = l.path; s = 0; for (let i = 0; i < p.length; i += 5) { const d = (p[i]! - q.p[0]) ** 2 + (p[i + 1]! - q.p[1]) ** 2 + (p[i + 2]! - q.p[2]) ** 2; if (d < best) { best = d; s = p[i + 3]!; } } s = Math.min(s, l.length - 0.01); this.near2.set(q, s); return s; }
  private *raise(b: Built, h: Halt): Generator<void, void> {
    const L = this.L, T = TASTE[this.style], [x, y] = besideOf(h.station, h.dir), o = L.block(h.station.face, x, y); yield; if (b.dead) return;
    const look = o ? L.look(o) : null, home = o && L.scheme(o).enclaves.some((e) => Math.abs(e.cx - x) + Math.abs(e.cy - y) < 3), s = new Soup();
    for (const _ of platform(s, { station: h.station.id, line: h.line, W: h.W, H: h.H, style: this.style, T, S: this.sheet, cloth: look?.cloth[0] ?? h.line.colour, lamp: home && look ? look.neon[0] ?? null : null, purpose: o ? L.scheme(o).purpose : 'harbour' })) { if (b.dead) return; yield; }
    this.mesh(b, s, h.H + 40, this.near, true);
    h.W.shafts.forEach((_, i) => { const m = this.mesh(b, cage(h.W, i, T, h.line.colour), 8, this.near, false); if (m) b.cages.push(m); });
  }

  update(f: V3, time: number, coaches: readonly Coach[]) {
    for (const b of this.stops.values()) b.cages.forEach((m, i) => { m.position.y = -liftAt(b.H, i, time).down; });
    if (this.anchor.distanceToSquared(f) > 9e4) this.anchor.copy(f).round();
    for (const r of this.rigs.values()) { r.far.count = 0; r.far.position.copy(this.anchor); r.far.updateMatrix(); }
    let n = 0;
    for (const q of coaches) if (q.net === this.net) {
      if (q.d > FULL) { const F = this.rig(q.line).far; if (F.count < F.instanceMatrix.count) { m0.makeRotationFromQuaternion(q.quat).setPosition(q.pos.x - this.anchor.x, q.pos.y - this.anchor.y, q.pos.z - this.anchor.z); F.setMatrixAt(F.count++, m0); F.instanceMatrix.needsUpdate = true; } continue; }
      let u = this.pool[n]; if (!u) { u = { body: new THREE.Mesh(undefined, this.near), door: new THREE.Mesh(undefined, this.near) }; u.body.castShadow = true; u.body.receiveShadow = u.door.receiveShadow = true; u.body.add(u.door); this.group.add(u.body); this.pool.push(u); }
      n++; u.body.visible = true; u.body.geometry = this.car(q.line, q.c); u.door.geometry = this.rig(q.line).door; u.body.position.copy(q.pos); u.body.quaternion.copy(q.quat); u.door.position.z = q.door * (MAKES[q.line.mode].door * 2 + 0.04);
    }
    for (let i = n; i < this.pool.length; i++) this.pool[i]!.body.visible = false;
  }
  dispose() {
    for (const [k, b] of [...this.pieces]) this.drop(b, this.pieces, k); for (const [k, b] of [...this.stops]) this.drop(b, this.stops, k);
    for (const r of this.rigs.values()) { r.car.forEach((g) => g?.dispose()); r.door.dispose(); r.far.geometry.dispose(); r.far.dispose(); }
    this.near.dispose(); this.far.dispose(); this.sheet.dispose(); this.group.removeFromParent();
  }
}

/** Everything that runs to a timetable round here, drawn. */
export class TransitLook {
  private nets = new Map<Net, NetLook>(); private work = new SlowWork(); private at = V().set(1e12, 0, 0);
  constructor(private body: PlanetBody, private L: CityLayout, private style: HullStyle, private kit: KitUniforms, private small: boolean) {}
  get busy() { return !this.work.idle; }
  update(f: V3, time: number, nets: readonly Net[], halts: readonly Halt[], coaches: readonly Coach[], fresh: boolean) {
    for (const [n, k] of this.nets) if (!nets.includes(n)) { k.dispose(); this.nets.delete(n); }
    for (const n of nets) if (n.lines.length && !this.nets.has(n)) { const k = new NetLook(n, this.body, this.L, this.style, this.kit, this.small, this.work); this.nets.set(n, k); this.body.group.add(k.group); fresh = true; }
    if (fresh || this.at.distanceToSquared(f) > 40 * 40) { this.at.copy(f); for (const k of this.nets.values()) k.sweep(f, halts); }
    this.work.run(3);
    for (const k of this.nets.values()) k.update(f, time, coaches);
  }
  /** What a network's platforms are painted with, for things put on them. */
  matOf(n: Net): THREE.Material | null { return this.nets.get(n)?.near ?? null; }
  /** Those worked out so far. */
  mastsOf(n: Net, l: Line): readonly Mast[] { return this.nets.get(n)?.poles.get(l.id) ?? []; }
  dispose() { for (const k of this.nets.values()) k.dispose(); this.nets.clear(); }
}
