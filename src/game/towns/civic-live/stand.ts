import * as THREE from 'three';
import { clamp } from '../../../core/math';
import { spend } from '../../../core/spare';
import type { City } from '../../../render/city';
import { DAY, GAIN, Stand, Yard } from '../../../render/civic/kit';
import type { PlanetBody } from '../../../render/planet';
import type { World } from '../../../render/world';
import type { Block } from '../../../universe/cityvol';
import type { Scheme } from '../../../universe/zoning';
import { CIVIC_LIVE } from './index';

/** Something solid that is not a wall of the town's own: an upright box in block metres, turned by `a`. It may be moved about. */
export interface Lump { x: number; z: number; hx: number; hz: number; b: number; t: number; a?: number }
/** The part of a public building that moves or curves. It is put up when the player comes within a mile or two and taken down after. */
export interface Live {
  /** `eye` is the player's, in block metres; `dark` 0 by day to 1 at night. */
  update?(dt: number, time: number, eye: THREE.Vector3, dark: number): void;
  readonly solid?: readonly Lump[];
}
/** Builds into `s.root`, stopping often: a step over a few milliseconds is felt. */
export type LiveMaker = (s: Stand) => Generator<void, Live>;

const REACH = { low: 1700, medium: 2400, high: 3000 }, V = () => new THREE.Vector3();
interface Up { key: string; o: Block; s: Scheme; part: 'great' | 'lesser'; stand: Stand; live: Live | null; job: Generator<void, Live> | null; far: number; shade: boolean; wreck: number }

/** Puts up and runs whatever stands and moves on the great and lesser blocks round about. Shared by the game (towns/civics.ts) and the bench (tools/dev/city.ts). */
export class CivicLives {
  private yard: Yard | null = null;
  private up: Up[] = [];
  private asked = 0;
  private last = V().set(1e12, 0, 0);
  private inv = new THREE.Matrix4();
  readonly reach: number;
  constructor(private world: World, private body: PlanetBody) { this.reach = REACH[world.quality] * (world.lean ?? 1); }
  get busy() { return this.up.some((u) => u.job); }
  /** Those standing, for whoever wants to know. */
  get all(): readonly Up[] { return this.up; }

  /** `near` in planet axes: the player's feet, or the ship. */
  update(dt: number, time: number, near: THREE.Vector3, city: City | null) {
    if (this.yard && this.yard.city !== city) this.clear();
    if (!city || city.layout.empty || near.length() - this.body.def.radius > this.reach + 9000) { if (this.up.length) this.clear(); return; }
    if ((this.asked -= dt) <= 0 || this.last.distanceToSquared(near) > 200 * 200) { this.asked = 1.5; this.last.copy(near); this.sweep(near, city); }
    if (!this.up.length) return;
    const Y = this.yard!, up = a.copy(near).normalize(), mu = up.dot(b.copy(this.body.sunDir).applyQuaternion(q.copy(this.body.quat).invert())), dark = clamp((0.1 - mu) / 0.14, 0, 1);
    Y.clock.value = time % 3600;
    DAY.value.copy(this.body.lit.uSunE.value).multiplyScalar(0.13 * clamp(mu * 1.6 + 0.12, 0, 1)); DAY.value.r += 0.006; DAY.value.g += 0.006; DAY.value.b += 0.007;
    GAIN.value = clamp(0.36 / Math.max(this.world.pipe.exposure, 0.05), 0.15, 1.4);
    const w = this.up.find((u) => u.job);
    if (w) spend(3, () => { const r = w.job!.next(); if (!r.done) return false; w.live = r.value; w.job = null; w.stand.root.visible = !w.wreck; return true; });
    for (const u of this.up) {
      if (!u.live || !u.stand.root.visible) continue;
      this.local(u, near, eye);
      const near2 = u.far < 420;
      if (near2 !== u.shade) { u.shade = near2; u.stand.root.traverse((m) => { if ((m as THREE.Mesh).isMesh && !((m as THREE.Mesh).material as THREE.Material).transparent) m.castShadow = near2; }); }
      u.live.update?.(dt, time, eye, dark);
    }
  }

  private sweep(near: THREE.Vector3, city: City) {
    const L = city.layout, R = L.R, dir = V().copy(near).normalize(), found: { s: Scheme; part: 'great' | 'lesser'; d: number }[] = [], schemes = new Set<Scheme>(), p: [number, number, number] = [0, 0, 0];
    if (L.world) {
      const t = V().set(Math.abs(dir.y) < 0.9 ? 0 : 1, Math.abs(dir.y) < 0.9 ? 1 : 0, 0).cross(dir).normalize(), n = V().copy(dir).cross(t);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const d = V().copy(dir).addScaledVector(t, (i * this.reach) / R).addScaledVector(n, (j * this.reach) / R).normalize(), c = L.toCell(d.x, d.y, d.z); schemes.add(L.scheme({ ...c, site: null })); }
    } else for (const c of L.terrain.cities) if (Math.hypot(c.x - dir.x, c.y - dir.y, c.z - dir.z) * R < c.radius + this.reach) { const k = L.toCell(c.x, c.y, c.z); schemes.add(L.scheme({ ...k, site: c })); }
    for (const s of schemes) if (CIVIC_LIVE[s.purpose]) for (const part of ['great', 'lesser'] as const) {
      const c = s.civic[part]; if (!c) continue;
      L.at({ face: s.face, cx: c[0], cy: c[1], lu: 1, lv: 1 } as Block, 0, 0, p);
      found.push({ s, part, d: V().set(...p).multiplyScalar(R).distanceTo(near) });
    }
    const id = (s: Scheme, part: string) => `${s.key}${part}`;
    this.up = this.up.filter((u) => { const f = found.find((x) => id(x.s, x.part) === u.key); if (f && f.d < this.reach * 1.15) { u.far = f.d; return true; } u.stand.dispose(); return false; });
    for (const f of found.sort((x, y) => x.d - y.d)) {
      if (f.d > this.reach || this.up.some((u) => u.key === id(f.s, f.part))) continue;
      const [cx, cy] = f.s.civic[f.part]!, o = L.fetch(f.s.face, cx, cy); if (!o) continue;
      this.yard ??= new Yard(city, this.body, this.reach);
      const stand = new Stand(this.yard, o, f.s, f.part); stand.root.visible = false; this.body.group.add(stand.root);
      this.up.push({ key: id(f.s, f.part), o, s: f.s, part: f.part, stand, live: null, job: CIVIC_LIVE[f.s.purpose]!(stand), far: f.d, shade: false, wreck: 0 });
    }
    // A building with a good part of it gone has lost what stood on top as well, until it is mended.
    if (L.wrecks.size || this.up.some((u) => u.wreck)) for (const u of this.up) {
      const o = L.fetch(u.o.face, u.o.cx, u.o.cy), hit = o?.ruins?.some((r) => r.was.some((v) => v.hx * v.hz > 90 && v.t > 9)) ? 1 : 0;
      if (hit !== u.wreck) { u.wreck = hit; u.stand.root.visible = !hit && !!u.live; }
    }
    if (!this.up.length && this.yard) { this.yard.dispose(); this.yard = null; }
  }

  private local(u: Up, p: THREE.Vector3, out: THREE.Vector3) {
    const o = u.o, r = p.length(), k = (this.body.def.radius + o.ground) / r;
    // Along the ground rather than straight through it, as the block's own metres go.
    out.copy(p).multiplyScalar(k).applyMatrix4(this.inv.copy(u.stand.root.matrix).invert()); out.y = r - this.body.def.radius - o.ground;
    return out;
  }
  private *lumps(p: THREE.Vector3): Iterable<[Up, Lump, number, number, number]> {
    for (const u of this.up) {
      if (!u.live?.solid || !u.stand.root.visible || u.far > 500) continue;
      this.local(u, p, c);
      if (Math.abs(c.x) > 130 || Math.abs(c.z) > 130) continue;
      const { x, y, z } = c;
      for (const l of u.live.solid) { const s = l.a ? Math.sin(l.a) : 0, k = l.a ? Math.cos(l.a) : 1, dx = x - l.x, dz = z - l.z; yield [u, l, dx * k + dz * s, y, dz * k - dx * s]; }
    }
  }
  /** Pushes a body out of whatever is solid. Planet axes, as everything below. */
  collide(p: THREE.Vector3, r: number) {
    for (const [u, l, x, y, z] of this.lumps(p)) {
      if (l.t <= y + 0.6 || l.b > y + 2.1) continue;
      const ex = l.hx + r - Math.abs(x), ez = l.hz + r - Math.abs(z);
      if (ex <= 0 || ez <= 0) continue;
      const mx = ex < ez ? Math.sign(x || 1) * ex : 0, mz = ex < ez ? 0 : Math.sign(z || 1) * ez, s = l.a ? Math.sin(l.a) : 0, k = l.a ? Math.cos(l.a) : 1, dx = mx * k - mz * s, dz = mx * s + mz * k, len = p.length(), o = u.o;
      p.set(p.x + o.eu[0] * dx + o.ev[0] * dz, p.y + o.eu[1] * dx + o.ev[1] * dz, p.z + o.eu[2] * dx + o.ev[2] * dz).setLength(len);
    }
  }
  floor(p: THREE.Vector3) { let f = -Infinity; for (const [u, l, x, y, z] of this.lumps(p)) if (Math.abs(x) < l.hx && Math.abs(z) < l.hz && l.t < y + 0.7) f = Math.max(f, l.t + u.o.ground); return f; }
  ceiling(p: THREE.Vector3) { let f = Infinity; for (const [u, l, x, y, z] of this.lumps(p)) if (Math.abs(x) < l.hx && Math.abs(z) < l.hz && l.b > y + 1) f = Math.min(f, l.b + u.o.ground); return f; }
  blocked(p: THREE.Vector3) { for (const [, l, x, y, z] of this.lumps(p)) if (Math.abs(x) < l.hx + 0.15 && Math.abs(z) < l.hz + 0.15 && y > l.b - 0.15 && y < l.t + 0.15) return true; return false; }

  clear() { for (const u of this.up) u.stand.dispose(); this.up = []; this.yard?.dispose(); this.yard = null; this.last.set(1e12, 0, 0); }
}
const a = V(), b = V(), c = V(), eye = V(), q = new THREE.Quaternion();
