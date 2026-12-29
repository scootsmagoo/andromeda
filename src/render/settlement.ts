import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../core/math';
import { hash32 } from '../core/rng';
import { BUILD, tierOf, type BuildKind, type Built, type Colony } from '../universe/colony';
import { SHAPE, floorAt, into, lidAt, outof, placed, seat, shove, solidAt, ways, whyNotHere, type Placed } from '../universe/colonyplan';
import type { Post } from '../universe/keepers';
import { COLONY, draft, type Draft, type Lamp, type Spark } from './colonykit';
import { buildHull } from './hulls';
import { SlowWork } from './life';
import { patchLit } from './lit';
import type { PlanetBody } from './planet';
import { Floating, Glints, Kit, Signs, hullMaterial, hullUniforms, livery, type HullUniforms } from './stationkit';
import type { World } from './world';
import { FACTIONS } from '../universe/civ';

interface House { at: Placed; key: string; group: THREE.Group; ghost: THREE.Mesh | null; spin: THREE.Object3D | null; lamps: Lamp[]; sparks: Spark[]; trash: THREE.BufferGeometry[]; up: boolean; gone: boolean }
/** A freighter or a shuttle on its way down, standing about, or on its way up again. */
interface Caller { mesh: THREE.Mesh; pad: Built; t: number; stay: number; size: number; clear: number; from: number; heavy: boolean }
const DESCENT = 14, HIGH = 900;

/** One colony as it stands on its world. Heights and metres are the colony's own; `toWorld` and friends turn them into planet axes. */
export class Settlement {
  readonly origin = new THREE.Vector3();
  readonly quat = new THREE.Quaternion();
  private inv = new THREE.Quaternion();
  private group = new THREE.Group();
  private seat = new THREE.Vector3();
  private fx: Floating;
  private level: number;
  private up = new THREE.Vector3();
  list: Placed[] = [];
  private houses = new Map<string, House>();
  private work = new SlowWork();
  private signs = new Signs(1024, 512);
  private time = { value: 0 };
  private clock = 0;
  private dim = new THREE.Color(1, 1, 1);
  private u: HullUniforms;
  private mat: THREE.MeshStandardMaterial;
  private pane: THREE.MeshStandardMaterial;
  private holo = hologram();
  private lights: Glints;
  private dead = false;
  private callers: Caller[] = [];
  private skins = new Map<number, THREE.Material>();
  readonly posts: Post<THREE.Vector3>[] = [];
  /** Changes when there is something new to walk round. */
  stamp = 0;
  /** What is about to be put down, if the player is choosing a place. */
  private plan: { k: BuildKind; mesh: THREE.Mesh; why: string | null } | null = null;
  private ghosts = new Map<BuildKind, THREE.BufferGeometry>();
  /** Where turrets are pointing, planet axes, or null for a slow look round. */
  aim: THREE.Vector3 | null = null;

  constructor(private world: World, readonly body: PlanetBody, readonly c: Colony, /** Part of a city: it shares the world's lamps and leaves the wildlife to the town. */ private town = false) {
    this.level = body.def.radius + c.h;
    this.up.set(...c.dir);
    this.origin.copy(this.up).multiplyScalar(this.level);
    const x = new THREE.Vector3(0, 1, 0);
    if (Math.abs(this.up.y) > 0.9) x.set(1, 0, 0);
    x.addScaledVector(this.up, -x.dot(this.up)).normalize().applyAxisAngle(this.up, c.turn);
    this.quat.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, this.up, x.clone().cross(this.up)));
    this.inv.copy(this.quat).invert();
    this.group.position.copy(this.origin);
    this.group.quaternion.copy(this.quat);
    body.group.add(this.group);
    this.u = hullUniforms(world.tex.detail, COLONY, this.signs.tex);
    this.u.uTime = this.time;
    this.u.uDim!.value = this.dim;
    this.mat = hullMaterial(body.lit, this.u, 'open');
    this.pane = patchLit(new THREE.MeshStandardMaterial({ color: 0x9fc4bd, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }), body.lit, { key: 'pane' });
    this.lights = new Glints(256, world.pipe.depthUniforms, this.time);
    this.fx = new Floating(world, this.seat);
    this.fx.add(this.lights.mesh);
    world.fx.add(this.fx);
    this.sync(c.clock);
  }

  // ---- Where things are

  /** Planet axes to colony metres: x and z along the ground, y above the charter house's own level. */
  local(p: THREE.Vector3, out: THREE.Vector3) {
    const l = p.length();
    out.copy(p).multiplyScalar(this.level / l).sub(this.origin).applyQuaternion(this.inv);
    // The tangent plane falls away from the curve by a hair. Undo it, so that far corners line up.
    out.y = l - this.level;
    return out;
  }
  global(x: number, y: number, z: number, out: THREE.Vector3) {
    return out.set(x, 0, z).applyQuaternion(this.quat).add(this.origin).setLength(this.level + y);
  }
  ground = (x: number, z: number) => this.body.heightAt(this.global(x, 0, z, g0).normalize()) - this.c.h;
  /** Reach of the whole place, metres. */
  get radius() { let r = 20; for (const p of this.list) r = Math.max(r, Math.hypot(p.q.x, p.q.z) + p.s.hw + 6); return r; }

  floor(p: THREE.Vector3) { const q = this.local(p, g1), h = floorAt(this.list, q.x, q.y, q.z); return h === -Infinity ? h : h + this.c.h; }
  ceiling(p: THREE.Vector3) { const q = this.local(p, g1), h = lidAt(this.list, q.x, q.y, q.z); return h === Infinity ? h : h + this.c.h; }
  collide(p: THREE.Vector3, r: number) {
    const q = this.local(p, g1);
    if (Math.hypot(q.x, q.z) > 260) return;
    const to = shove(this.list, q.x, q.y, q.z, r);
    if (to) this.global(to[0], q.y, to[1], p);
  }
  blocked(p: THREE.Vector3) { const q = this.local(p, g1); return solidAt(this.list, q.x, q.y, q.z); }
  /** Top of whatever stands at a direction, metres above the datum, for ships. */
  roof(d: THREE.Vector3): number {
    const q = this.local(g2.copy(d).setLength(this.level), g1);
    let best = -Infinity;
    for (const { q: b, s, at } of this.list) { const [u, v] = into(b, q.x, q.z); if (Math.abs(u) < s.hw + 1 && Math.abs(v) < s.hd + 1) best = Math.max(best, at.y + s.h + (b.k === 'mine' || b.k === 'post' ? 5 : 0)); }
    return best + this.c.h;
  }
  /** Where a ship should come down, given how wide it is: a pad if there is one, or open ground beyond the houses. */
  berth(size: number): { dir: THREE.Vector3; h: number; fwd: THREE.Vector3 } | null {
    const pad = this.list.find((p) => p.q.k === 'pad' && p.q.done <= this.clock && !p.q.hurt && !this.callers.some((c) => c.pad === p.q));
    if (pad && size < 30) { const [fx, fz] = outof({ x: 0, z: 0, r: pad.q.r }, 0, 1); return { dir: this.global(pad.q.x, 0, pad.q.z, new THREE.Vector3()).normalize(), h: pad.at.y + this.c.h, fwd: new THREE.Vector3(fx, 0, fz).applyQuaternion(this.quat) }; }
    for (let i = 0; i < 400; i++) {
      const a = i * 2.4, r = 24 + size + i * 0.5, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (this.list.some((p) => Math.hypot(p.q.x - x, p.q.z - z) < Math.hypot(p.s.hw, p.s.hd) + size + 3)) continue;
      const h = [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]].map(([u, v]) => this.ground(x + u! * 0.7, z + v! * 0.7));
      if (Math.max(...h) - Math.min(...h) > size * 0.3 || (this.body.def.ocean && Math.min(...h) + this.c.h < 1.5)) continue;
      return { dir: this.global(x, 0, z, new THREE.Vector3()).normalize(), h: h[0]! + this.c.h, fwd: new THREE.Vector3(-x, 0, -z).normalize().applyQuaternion(this.quat) };
    }
    return null;
  }

  /** Straight stretches to walk, planet axes. */
  walks() {
    // The same until something is built or finished, and asked for every second or so.
    const n = this.list.filter((p) => p.q.done <= this.clock).length, was = this.trod;
    if (was && was.list === this.list && was.all === this.list.length && was.n === n) return was.walks;
    this.trod = { list: this.list, all: this.list.length, n, walks: this.tread() };
    return this.trod.walks;
  }
  private trod: { list: unknown; all: number; n: number; walks: ReturnType<Settlement['tread']> } | null = null;
  private tread() {
    return ways(this.list, this.clock).map((w) => {
      const p = this.global(w.x, 0, w.z, new THREE.Vector3()), y = Math.max(this.ground(w.x, w.z), floorAt(this.list, w.x, 50, w.z) > -Infinity && w.len < 1 ? this.standing(w.x, w.z) : -Infinity);
      return { pos: p.setLength(this.level + y), dir: new THREE.Vector3(w.dx, 0, w.dz).applyQuaternion(this.quat), length: w.len };
    });
  }
  /** Floor level of the building at a point, not its roof. */
  private standing(x: number, z: number) { for (const { q, s, at } of this.list) { const [u, v] = into(q, x, z); if (s.base && Math.abs(u) < s.hw && Math.abs(v) < s.hd) return at.y; } return -Infinity; }

  // ---- Putting things up

  /** Brings what is drawn into line with what the colony has. */
  sync(clock: number) {
    this.clock = clock;
    const want = new Set<string>();
    this.list = placed(this.c, this.ground);
    for (const at of this.list) {
      const key = `${at.q.k}:${at.q.x.toFixed(2)},${at.q.z.toFixed(2)},${at.q.r.toFixed(2)}`;
      want.add(key);
      const have = this.houses.get(key);
      if (have) { have.at = at; continue; }
      const h: House = { at, key, group: new THREE.Group(), ghost: null, spin: null, lamps: [], sparks: [], trash: [], up: false, gone: false };
      h.group.position.set(at.q.x, at.at.y, at.q.z);
      h.group.rotation.y = at.q.r;
      this.group.add(h.group);
      this.houses.set(key, h);
      this.work.add(this.raise(h), () => Math.hypot(at.q.x, at.q.z));
    }
    for (const [key, h] of this.houses) if (!want.has(key)) { this.raze(h); this.houses.delete(key); }
    // Counters have keepers once they are finished.
    this.posts.length = 0;
    for (const { q, at } of this.list) if (q.k === 'market' && q.done <= clock && !q.hurt && this.posts.length < 3) {
      const put = (x: number, z: number) => { const [a, b] = outof(q, x, z); return this.global(a, at.y, b, new THREE.Vector3()); }, [fx, fz] = outof({ x: 0, z: 0, r: q.r }, 0, 1);
      this.posts.push({ role: 'market', pos: put(0, -1), front: put(0, 1), face: new THREE.Vector3(fx, 0, fz).applyQuaternion(this.quat) });
    }
    if (!this.town) this.body.cleared = this.list.map((p) => ({ pos: this.global(p.q.x, this.ground(p.q.x, p.q.z), p.q.z, new THREE.Vector3()), r: Math.hypot(p.s.hw, p.s.hd) + 1.2 }));
    this.stamp++;
  }
  private raze(h: House) {
    h.gone = true;
    this.group.remove(h.group);
    h.trash.forEach((g) => g.dispose());
  }

  private *raise(h: House): Generator<void, void> {
    const { q, at } = h.at;
    const d = draft(q.k, { seat: at, seed: hash32(this.c.seed, Math.round(q.x * 7), Math.round(q.z * 7)), yields: q.k === 'lab' ? this.c.yields.lab : this.c.yields.mine, name: q.sign ?? this.c.name, v: q.v, signs: this.signs, L: COLONY, under: (x, z) => this.ground(...outof(q, x, z)) - at.y }, this.signs);
    yield;
    if (h.gone || this.dead) return;
    const room = h.at.s.room, put = (k: Kit, glow = true) => {
      if (glow) bake(k, d.lamps, room);
      const geo = k.build(), m = new THREE.Mesh(geo, this.mat);
      m.castShadow = m.receiveShadow = true;
      h.trash.push(geo);
      return m;
    };
    h.group.add(put(d.k));
    yield;
    if (d.glass.nv) { const geo = d.glass.build(), m = new THREE.Mesh(geo, this.pane); m.renderOrder = 3; h.trash.push(geo); h.group.add(m); }
    if (d.spin) { h.spin = put(d.spin.kit, false); h.spin.position.set(d.spin.x, d.spin.y, d.spin.z); h.group.add(h.spin); }
    h.lamps = d.lamps;
    h.sparks = d.sparks;
    h.up = true;
    this.relight();
  }
  private lamps: PlanetBody['lamps'] = [];
  private near = false;
  private relight() {
    const L = this.lights;
    L.n = 0;
    const lamps: PlanetBody['lamps'] = [];
    for (const h of this.houses.values()) {
      const { q, at } = h.at;
      if (!h.up || q.done > this.clock || q.hurt) continue;
      for (const s of h.sparks) { const [x, z] = outof(q, s.x, s.z); L.add(x, at.y + s.y, z, s.s, s.c[0] * 4, s.c[1] * 4, s.c[2] * 4, s.k); }
      for (const l of h.lamps) if (l.far) { const [x, z] = outof(q, l.x, l.z); lamps.push({ pos: this.global(x, at.y + l.y, z, new THREE.Vector3()), rgb: [l.c[0] * l.p * 0.5, l.c[1] * l.p * 0.5, l.c[2] * l.p * 0.5], reach: l.r * 1.7 }); }
    }
    L.flush();
    this.lamps = lamps;
    if (!this.town || this.near) this.body.lamps = lamps;
  }

  // ---- Choosing a place

  /** Shows what would go where, and says why not. Pass null to put it away. */
  preview(k: BuildKind | null, x = 0, z = 0, r = 0, edge: (x: number, z: number) => string | null = () => null, poor = false): string | null {
    if (!k) { if (this.plan) this.group.remove(this.plan.mesh); this.plan = null; return null; }
    if (this.plan?.k !== k) {
      if (this.plan) this.group.remove(this.plan.mesh);
      let geo = this.ghosts.get(k);
      if (!geo) { const d: Draft = draft(k, null, this.signs); if (d.spin) d.k.merge(d.spin.kit, new THREE.Matrix4().makeTranslation(d.spin.x, d.spin.y, d.spin.z)); if (d.glass.nv) d.k.merge(d.glass, new THREE.Matrix4()); this.ghosts.set(k, (geo = d.k.build())); }
      this.plan = { k, mesh: new THREE.Mesh(geo, this.holo.clone()), why: null };
      (this.plan.mesh.material as THREE.ShaderMaterial).uniforms.uTime = this.time;
      this.plan.mesh.renderOrder = 4;
      // Flat things would be lost in the grass.
      if (SHAPE[k].h < 2) (this.plan.mesh.material as THREE.Material).depthTest = false;
      this.group.add(this.plan.mesh);
    }
    const q = { x, z, r }, P = this.plan, at = seat(k, q, this.ground);
    P.why = whyNotHere(this.c, k, q, this.ground, (u, v) => edge(u, v));
    P.mesh.position.set(x, at.y, z);
    P.mesh.rotation.y = r;
    this.tint(P.mesh.material as THREE.ShaderMaterial, P.why || poor ? [1, 0.16, 0.08] : [0.25, 0.8, 1], 1);
    return P.why;
  }
  private tint(m: THREE.ShaderMaterial, c: readonly [number, number, number], fill: number) { const k = 0.55 / Math.max(0.02, this.world.pipe.exposure); (m.uniforms.uCol!.value as THREE.Vector3).set(c[0] * k, c[1] * k, c[2] * k); m.uniforms.uFill!.value = fill; }

  // ---- Visitors

  /** Brings somebody down to a pad. False if there is no room for them. */
  call(heavy: boolean): boolean {
    const pad = this.list.find((p) => p.q.k === 'pad' && p.q.done <= this.clock && !p.q.hurt && !this.callers.some((c) => c.pad === p.q));
    if (!pad || this.callers.length > 2 || this.busyPad?.(pad.q)) return false;
    const f = hash32(this.c.seed, this.callers.length, Math.floor(this.clock)) % FACTIONS.length, hull = buildHull(heavy ? 'hauler' : 'shuttle', f, 0, true), size = Math.min(1, 12 / hull.radius);
    let skin = this.skins.get(f);
    if (!skin) { const u = hullUniforms(this.world.tex.detail, livery(FACTIONS[f]!), null); u.uTime = this.time; u.uDim!.value = this.dim; this.skins.set(f, (skin = hullMaterial(this.body.lit, u, 'open'))); }
    const geo = hull.geo.build(), mesh = new THREE.Mesh(geo, skin);
    let low = 0;
    for (let i = 0; i < hull.geo.nv; i++) low = Math.min(low, hull.geo.pos[i * 3 + 1]!);
    mesh.scale.setScalar(size);
    mesh.castShadow = true;
    this.group.add(mesh);
    this.callers.push({ mesh, pad: pad.q, t: 0, stay: heavy ? 32 : 20, size, clear: -low * size, from: (hash32(this.c.seed, Math.floor(this.clock)) % 628) / 100, heavy });
    return true;
  }
  /** Asked before anybody lands on a pad: is the player parked on it? */
  busyPad: ((q: Built) => boolean) | null = null;
  /** Metres from a pad to a point in planet axes. */
  padGap(q: Built, p: THREE.Vector3) { const l = this.local(p, g1); return Math.hypot(l.x - q.x, l.z - q.z); }
  get visiting() { return this.callers.length; }
  private stepCallers(dt: number) {
    for (const c of [...this.callers]) {
      c.t += dt;
      const p = this.list.find((q) => q.q === c.pad), y0 = (p?.at.y ?? 0) + c.clear, up = c.t > DESCENT + c.stay, s = up ? (c.t - DESCENT - c.stay) / DESCENT : 1 - c.t / DESCENT;
      if (!p || (up && s >= 1)) { this.group.remove(c.mesh); c.mesh.geometry.dispose(); this.callers.splice(this.callers.indexOf(c), 1); continue; }
      const k = clamp(s, 0, 1), far = k * k * k, a = c.from + (up ? 2.4 : 0);
      c.mesh.position.set(c.pad.x + Math.cos(a) * far * 1500, y0 + (1 - (1 - k) ** 2) * HIGH * k, c.pad.z + Math.sin(a) * far * 1500);
      // Nose the way it is going, settling square on the pad.
      const yaw = Math.atan2(Math.cos(a) * (up ? -1 : 1), Math.sin(a) * (up ? -1 : 1));
      c.mesh.rotation.set(up ? k * 0.25 : -Math.sin(k * Math.PI) * 0.12, yaw, 0, 'YXZ');
    }
  }

  // ---- Every frame

  /** `cam` in system space, `clock` the colony's. */
  update(dt: number, time: number, clock: number, cam: THREE.Vector3) {
    this.time.value = time % 3600;
    const was = this.clock;
    this.clock = clock;
    if (!this.work.idle) this.work.run(6);
    const d = this.body.toLocal(cam, g0).distanceTo(this.origin), see = d < 14_000;
    this.group.visible = see;
    const was0 = this.near;
    this.near = see && (!this.town || d < 170);
    if (was0 && !this.near) this.body.lamps = [];
    if (!see) { this.lights.mesh.visible = false; return; }
    if (this.near && this.body.lamps !== this.lamps) this.relight();
    const dim = clamp(1.5 * (0.6 / this.world.pipe.exposure) ** 1.45, 0.16, 1.6);
    this.dim.setScalar(dim);
    this.body.dim = dim;
    // Lamps come on by themselves at dusk: far off, they are all there is to see.
    const day = smoothstep(-0.06, 0.16, g1.copy(this.up).applyQuaternion(this.body.quat).dot(this.body.sunDir));
    this.seat.copy(this.origin).applyQuaternion(this.body.quat).add(this.body.pos);
    this.fx.quaternion.copy(this.body.quat).multiply(this.quat);
    this.lights.mesh.visible = this.lights.n > 0 && day < 0.98;
    for (const h of this.houses.values()) this.show(h, dt, time, was, clock);
    this.stepCallers(dt);
  }
  private show(h: House, dt: number, time: number, was: number, clock: number) {
    const { q } = h.at, left = q.done - clock, half = left > 0 || !h.up;
    for (const m of h.group.children) if (m !== h.ghost) m.visible = !half;
    if (half) {
      if (!h.ghost && h.up) {
        // Printed from the ground up, in light, and then suddenly it is a house.
        h.ghost = new THREE.Mesh((h.group.children[0] as THREE.Mesh).geometry, this.holo.clone());
        (h.ghost.material as THREE.ShaderMaterial).uniforms.uTime = this.time;
        h.ghost.renderOrder = 4;
        h.group.add(h.ghost);
      }
      if (h.ghost) { const m = h.ghost.material as THREE.ShaderMaterial; m.uniforms.uTop!.value = h.at.s.h + 3; this.tint(m, [1, 0.62, 0.2], clamp(1 - left / Math.max(1, BUILD[q.k].time), 0, 1)); }
    } else {
      if (h.ghost) { h.group.remove(h.ghost); (h.ghost.material as THREE.Material).dispose(); h.ghost = null; }
      if (was < q.done || h.group.userData.hurt !== !!q.hurt) { h.group.userData.hurt = !!q.hurt; this.relight(); }
    }
    // What has been shot up leans.
    h.group.rotation.set(q.hurt ? 0.05 : 0, q.r, q.hurt ? -0.07 : 0, 'YXZ');
    if (!h.spin || half || q.hurt) return;
    if (q.k === 'mine') h.spin.rotation.x = Math.sin(time * 0.12) * 14;
    else if (this.aim) {
      const p = this.local(this.aim, g1);
      p.x -= q.x; p.z -= q.z;
      const [u, v] = into({ x: 0, z: 0, r: q.r }, p.x, p.z), yaw = Math.atan2(u, v), pitch = -clamp(Math.atan2(p.y - 4, Math.hypot(u, v)), -0.1, 1.3), off = Math.atan2(Math.sin(yaw - h.spin.rotation.y), Math.cos(yaw - h.spin.rotation.y));
      h.spin.rotation.order = 'YXZ';
      h.spin.rotation.y += off * damp(5, dt);
      h.spin.rotation.x += (pitch - h.spin.rotation.x) * damp(5, dt);
    } else { h.spin.rotation.y += dt * 0.25 * Math.sin(time * 0.1 + q.x); h.spin.rotation.x *= 0.98; }
  }
  /** Muzzles of the working guns, system space. */
  guns(): THREE.Vector3[] { return this.list.filter((p) => p.q.k === 'turret' && p.q.done <= this.clock && !p.q.hurt).map((p) => this.global(p.q.x, p.at.y + 3.1, p.q.z, new THREE.Vector3()).applyQuaternion(this.body.quat).add(this.body.pos)); }
  /** Something small that belongs to nobody's building, standing at a point. The caller takes it away again with `unput`. */
  put(k: Kit, x: number, z: number, lift = 0): THREE.Mesh {
    k.bake((_x, _y, _z, _a, _b, _c, o) => { o[0] = 0.1; o[1] = 0.08; o[2] = 0.055; });
    const m = new THREE.Mesh(k.build(), this.mat);
    this.global(x, Math.max(this.ground(x, z), this.standing(x, z)) + lift, z, m.position).sub(this.origin).applyQuaternion(this.inv);
    m.castShadow = true;
    this.group.add(m);
    return m;
  }
  unput(m: THREE.Mesh) { this.group.remove(m); m.geometry.dispose(); }
  /** Middle of a building, system space. */
  where(q: Built, y = 2) { return this.global(q.x, (this.list.find((p) => p.q === q)?.at.y ?? 0) + y, q.z, new THREE.Vector3()).applyQuaternion(this.body.quat).add(this.body.pos); }
  get idle() { return this.work.idle; }
  get tier() { return tierOf(this.c.folk.length); }

  dispose() {
    this.dead = true;
    this.work.clear();
    for (const h of this.houses.values()) this.raze(h);
    for (const c of this.callers) c.mesh.geometry.dispose();
    for (const g of this.ghosts.values()) g.dispose();
    for (const m of this.skins.values()) m.dispose();
    this.body.group.remove(this.group);
    this.world.fx.remove(this.fx);
    this.body.lamps = [];
    this.body.cleared = [];
    this.lights.dispose();
    this.signs.dispose();
    this.mat.dispose(); this.pane.dispose(); this.holo.dispose();
  }
}

/** Light from a building's own lamps onto itself. Indoors keeps its light in, and most of the night out. */
function bake(k: Kit, lamps: readonly Lamp[], room: { x0: number; x1: number; z0: number; z1: number; lid: number } | undefined) {
  const inside = (x: number, y: number, z: number) => !!room && x > room.x0 - 0.02 && x < room.x1 + 0.02 && z > room.z0 - 0.02 && z < room.z1 + 0.02 && y < room.lid + 0.02 && y > -0.05;
  const L = lamps.map((l) => ({ ...l, in: inside(l.x, l.y, l.z) }));
  k.bake((x, y, z, nx, ny, nz, o) => {
    const me = inside(x + nx * 0.05, y + ny * 0.05, z + nz * 0.05);
    let r = me ? 0.12 : 0.012, g = me ? 0.1 : 0.011, b = me ? 0.08 : 0.01;
    for (const l of L) {
      if (l.in !== me) continue;
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > l.r * l.r) continue;
      const d = Math.sqrt(d2) + 0.05, f = 1 - d / l.r, e = (Math.max(0, ((dx * nx + dy * ny + dz * nz) / d) * 0.85 + 0.15) * l.p * f * f) / (1 + d2 * 0.2);
      r += e * l.c[0]; g += e * l.c[1]; b += e * l.c[2];
    }
    o[0] = r; o[1] = g; o[2] = b;
  });
}

/** Something that is not there yet, drawn in light. */
function hologram() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uCol: { value: new THREE.Vector3(1, 1, 1) }, uFill: { value: 1 }, uTop: { value: 8 }, uTime: { value: 0 } },
    vertexShader: `varying vec3 vN, vV; varying vec3 vL;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -p.xyz; vL = position; gl_Position = projectionMatrix * p;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `varying vec3 vN, vV; varying vec3 vL; uniform vec3 uCol; uniform float uFill, uTop, uTime;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
      #include <logdepthbuf_fragment>
        float edge = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0), line = 0.75 + 0.25 * sin(vL.y * 26.0 - uTime * 5.0), at = uFill * uTop;
        float done = 1.0 - smoothstep(at - 0.05, at, vL.y), front = exp(-abs(vL.y - at) * 7.0) * step(uFill, 0.999);
        gl_FragColor = vec4(uCol * ((0.1 + 0.6 * edge) * line * mix(0.25, 1.0, done) + front * 2.0), 1.0);
      }`,
  });
}
const g0 = new THREE.Vector3(), g1 = new THREE.Vector3(), g2 = new THREE.Vector3();
