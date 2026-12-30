import * as THREE from 'three';
import { spend } from '../../../core/spare';
import type { PlanetBody } from '../../../render/planet';
import { Works, put, seatOf } from '../../../render/civic/live';
import { Soup } from '../../../render/streetkit';
import { lotOf } from '../../../universe/civic/lay';
import { Skin, type Block, type Vol } from '../../../universe/cityvol';
import type { Act, Ctx, Layer } from '../../field';

const HEAD = 1.8;
/** Points on one block, back and forth, and what its overhangs are to somebody walking there. No scene and no player: tests use it too. */
export class Plot {
  readonly lot; readonly R: number; private g: number; private k: number;
  x = 0; y = 0; z = 0;
  constructor(readonly o: Block, R: number) { this.R = R; this.lot = lotOf(o); this.g = o.eu[0] * o.ev[0] + o.eu[1] * o.ev[1] + o.eu[2] * o.ev[2]; this.k = 1 / (1 - this.g * this.g); }
  /** Lot metres of a point in planet axes: in `x`, `y`, `z`. False if it is nowhere near. */
  at(p: THREE.Vector3): boolean {
    const { o, R } = this, l = p.length(), s = R / l, X = p.x * s - o.dir[0] * R, Y = p.y * s - o.dir[1] * R, Z = p.z * s - o.dir[2] * R;
    if (X * X + Y * Y + Z * Z > 130 * 130) return false;
    const a = X * o.eu[0] + Y * o.eu[1] + Z * o.eu[2], b = X * o.ev[0] + Y * o.ev[1] + Z * o.ev[2];
    this.x = (a - this.g * b) * this.k - this.lot.x; this.z = (b - this.g * a) * this.k - this.lot.z; this.y = l - R - o.ground; return true;
  }
  /** Planet axes of a spot on the lot. */
  out(x: number, y: number, z: number, to = new THREE.Vector3()): THREE.Vector3 {
    const { o, R } = this, a = x + this.lot.x, b = z + this.lot.z;
    return to.set(o.dir[0] * R + o.eu[0] * a + o.ev[0] * b, o.dir[1] * R + o.eu[1] * a + o.ev[1] * b, o.dir[2] * R + o.eu[2] * a + o.ev[2] * b).setLength(R + o.ground + y);
  }
  way(x: number, z: number, to = new THREE.Vector3()) { const { o } = this; return to.set(o.eu[0] * x + o.ev[0] * z, o.eu[1] * x + o.ev[1] * z, o.eu[2] * x + o.ev[2] * z).normalize(); }
  private *over(): Iterable<Vol> { const { x, z, lot } = this, px = x + lot.x, pz = z + lot.z; for (const v of this.o.vols) { const a = Math.abs(px - v.x), b = Math.abs(pz - v.z); if (a > v.hx || b > v.hz || v.skin === Skin.Water) continue; if (v.n === 4 ? true : v.n === 8 ? (a / v.hx + b / v.hz) * Math.SQRT1_2 <= 1 : (a / v.hx) ** 2 + (b / v.hz) ** 2 <= 1) yield v; } }
  /** The city knows only of what stands on the ground: roofs over arcades and decks on columns are ours to say. Heights over the block. */
  floor(): number { let f = -Infinity; for (const v of this.over()) if (v.b > 0.6 && v.t <= this.y + 0.7 && v.taper > 0.9 && v.t > f) f = v.t; return f; }
  ceiling(): number { let f = Infinity; for (const v of this.over()) if (v.b > this.y + HEAD - 0.35 && v.b < f) f = v.b; return f; }
  blocked(): boolean { for (const v of this.over()) if (v.b > 0.6 && this.y > v.b - 0.2 && this.y < v.t + 0.2 && v.taper > 0.6) return true; return false; }
}

/** One public building that has something going on: a group that sits on its block, and the ground rules of its roofs. */
export abstract class Standing implements Layer {
  readonly group = new THREE.Group();
  readonly plot: Plot;
  protected w: Works;
  protected t = 0;
  constructor(protected body: PlanetBody, c: Ctx, readonly o: Block) {
    this.plot = new Plot(o, body.def.radius); this.w = new Works(body, c.city!, c.world.tex.detail);
    this.group.matrixAutoUpdate = false; this.group.matrix.copy(seatOf(o, body.def.radius, this.plot.lot.x, this.plot.lot.z)); body.group.add(this.group);
  }
  private jobs: (() => void)[] = [];
  get busy() { return this.jobs.length > 0; }
  private work = () => { this.jobs.shift()!(); return !this.jobs.length; };
  /** The same as `soup`, for a big one: its parts are made a few milliseconds a frame, and it is seen when the last is done. */
  protected slow(parts: readonly ((g: Soup) => void)[], r = 200) { let s: Soup | null = new Soup(); s.block(0, 0, 0, [1, 0, 0], [0, 0, 1], [0, 1, 0]); for (const p of parts) this.jobs.push(() => p(s!)); this.jobs.push(() => { const g = s!.build(r); s = null; if (g) { const m = put(this.group, this.w.own(g), this.w.street()); m.castShadow = m.receiveShadow = true; } }); }
  /** Something else to be done when there is time. */
  protected later(f: () => void) { this.jobs.push(f); }
  /** Makes one mesh out of street stuff, seen from far off. `at` turns the soup's frame into the group's. */
  protected soup(fill: (g: Soup) => void, to: THREE.Object3D = this.group, r = 200): THREE.Mesh | null { const s = new Soup(); s.block(0, 0, 0, [1, 0, 0], [0, 0, 1], [0, 1, 0]); fill(s); const g = s.build(r); if (!g) return null; const m = put(to, this.w.own(g), this.w.street()); m.castShadow = m.receiveShadow = true; return m; }
  protected near(p: THREE.Vector3) { return this.plot.at(p); }
  update(dt: number, c: Ctx) {
    if (this.jobs.length) spend(3, this.work); this.t += dt; SUN.copy(this.body.sunDir).applyQuaternion(Q.copy(this.body.quat).invert()); const { dir } = this.o, dark = -(dir[0] * SUN.x + dir[1] * SUN.y + dir[2] * SUN.z);
    this.w.u.uTime.value = (this.t + (this.o.key % 977)) % 3600; this.w.u.uNight.value = THREE.MathUtils.smoothstep(dark, -0.12, 0.05); this.move(dt, c);
  }
  get night() { return this.w.u.uNight.value; }
  protected move(_dt: number, _c: Ctx) {}
  dispose() { this.jobs.length = 0; this.group.removeFromParent(); this.group.traverse((m) => { if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).geometry.dispose(); }); this.w.dispose(); }
  floor(p: THREE.Vector3): number { return this.near(p) ? this.plot.floor() + this.o.ground : -Infinity; }
  ceiling(p: THREE.Vector3): number { return this.near(p) ? this.plot.ceiling() + this.o.ground : Infinity; }
  blocked(p: THREE.Vector3): boolean { return this.near(p) && this.plot.blocked(); }
  acts(_feet: THREE.Vector3): Act[] { return []; }
}
const SUN = new THREE.Vector3(), Q = new THREE.Quaternion();
