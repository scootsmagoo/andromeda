import * as THREE from 'three';
import { clamp, damp, saturate, type Rgb } from '../../core/math';
import { Solids } from '../../universe/solids';
import type { Hollow } from '../../universe/hollow';
import { ROW, dig, hollowOf, shineOn, type Dug } from '../../universe/underdig';
import { planUnder, type Lamp, type Sort, type Under } from '../../universe/underland';
import UnderWorker from '../../universe/under.worker?worker&inline';
import { caveUniforms, moteMesh, rockLit, rockMaterial, thingMaterial, type CaveUniforms } from '../cave-look';
import { loose } from '../cave-deck';
import { LAMPS, type LitUniforms } from '../lit';
import { RoomDeck, type RoomHit } from '../roomdeck';
import type { World } from '../world';
import { AIR, CRACK, beams, farHaze, glowMesh, openUp, seaSheet, wormSky, type Air, type Extra } from './underland-look';
import { SIGHT, SWAY, underShape } from './underland-shapes';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = V();

/** Gets one ready while its owner is still walking up: the digging somewhere else altogether, and the rest a spoonful at a time. */
export class UnderKit {
  readonly plan: Under; dug: Dug | null = null; rock!: Hollow; readonly patches: THREE.BufferGeometry[] = []; private work: Generator<void, unknown> | null = null; private worker: Worker | null = null; fine = false; /** What is being made. */ at = ''; private dead = false;
  constructor(readonly sort: Sort, readonly seed: number) {
    this.plan = planUnder(sort, seed);
    try { const w = (this.worker = new UnderWorker()); w.onmessage = (e: MessageEvent<Dug>) => { this.stop(); if (!this.dead) this.got(e.data); }; w.onerror = () => { this.stop(); this.byHand(); }; w.postMessage({ sort, seed }); } catch { this.byHand(); }
  }
  private stop() { this.worker?.terminate(); this.worker = null; }
  private byHand() { if (this.dug || this.dead) return; const g = dig(this.sort, this.seed), self = this; this.work = (function* () { const d = yield* g; self.got(d); })(); }
  private got(d: Dug) { this.dug = d; this.rock = hollowOf(this.plan, d.data); this.work = this.finish(d); }
  private *finish(d: Dug): Generator<void, void> {
    for (const p of d.patches) { const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', p.pos, 3], ['normal', p.nrm, 3], ['aL', p.L, 4], ['aD', p.D, 3], ['aM', p.M, 4]] as const) g.setAttribute(k, new THREE.BufferAttribute(v, n)); g.setIndex(new THREE.BufferAttribute(p.idx, 1)); g.computeBoundingSphere(); this.patches.push(g); yield; }
    for (const c of d.crops) { this.at = c.id; yield* underShape(c.id); yield; } for (const id of ['boat', 'pack', 'packlid', 'egg', 'disc', 'gate', 'sail', 'pod1', 'crystal1']) { this.at = id; yield* underShape(id); yield; } this.fine = true;
  }
  /** One spoonful. True once there is nothing left to do. */
  step(): boolean { if (this.fine) return true; const w = this.work; if (!w) return true; if (w.next().done && this.work === w) this.work = null; return this.fine; }
  dispose() { this.dead = true; this.stop(); for (const g of this.patches) g.dispose(); this.patches.length = 0; }
}

interface Batch { id: string; mesh: THREE.InstancedMesh; rows: Float32Array; mats: Float32Array; n: number; near: number; reach: Float32Array; own: Map<number, THREE.Vector3> }
/** One thing that moves, drawn on its own. */
export interface Mover { mesh: THREE.InstancedMesh; set(p: THREE.Vector3, q?: THREE.Quaternion, s?: number | THREE.Vector3): void; tint(c: Rgb, glow: Rgb): void; lit(p: THREE.Vector3): void; show(on: boolean): void }

export class UnderDeck extends RoomDeck {
  readonly door: { pos: THREE.Vector3; face: THREE.Vector3 }; readonly cover: never[] = []; readonly spawns: never[] = []; readonly lofty = 400; readonly sea: number | undefined; /** As `Deck.gravity`. */ gravity: number | undefined; readonly nodes: { pos: THREE.Vector3; to: number; far: number }[];
  readonly u: CaveUniforms; readonly x: Extra; readonly air: Air; readonly things: THREE.MeshStandardMaterial; readonly solids = new Solids(); readonly plan: Under; readonly rock: Hollow; /** Lamps that come and go. */ readonly sparks: Lamp[] = []; readonly glows: ReturnType<typeof glowMesh>; /** Feet and how hard they stir what they stand in. */ readonly wade = new THREE.Vector4();
  private batches: Batch[] = []; private owned: { dispose(): void }[] = []; private lit: LitUniforms; private haze; private motes; private waters: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = []; private lamps: { g: Lamp; k: number; score: number }[]; private on: Lamp[] = []; private fresh = true; private eye = V(); private seen = V(1e9); private seenDir = V(); private walls = new Map<number, number[]>(); private v = V(); private q = new THREE.Quaternion(); private turned = new THREE.Matrix4();
  constructor(world: World, readonly kit: UnderKit, o: { id: string; name: string; seed: number }) {
    super(world, o, 400); const d = kit.dug!, p = (this.plan = kit.plan), a = (this.air = AIR[p.sort]); this.rock = kit.rock; this.sea = p.sea; this.gravity = p.gravity; this.door = { pos: V(...p.door), face: V(0, 0, -1) }; this.nodes = d.nodes.map((n) => ({ pos: V(...n.at), to: n.to, far: n.far })); this.glow.setRGB(...a.glow);
    const u = (this.u = caveUniforms(world, a)), lit = (this.lit = rockLit(world.self)), low = world.pipe.spec === undefined, keep = <T extends { dispose(): void }>(x: T) => { this.owned.push(x); return x; }; void low; u.uSky.value.setRGB(...a.sky);
    const x: Extra = (this.x = { uBeam: { value: new THREE.Vector4(0, 1, 0, 0) }, uBeamC: { value: new THREE.Color(0, 0, 0) }, uCrack: { value: new THREE.Vector4(CRACK[0] * p.m, CRACK[1], CRACK[2], 0) }, uHigh: { value: new THREE.Color(...a.high) }, uWorm: { value: new THREE.Color(...(a.worm ?? [0, 0, 0])) }, uOn: { value: new THREE.Vector4(1, 0, 0, 0) } }), crack = p.sort === 'chasm';
    const rock = keep(openUp(rockMaterial(lit, u, a.theme), x, false, crack)); this.things = keep(openUp(thingMaterial(lit, u), x, true, crack)); this.things.side = THREE.DoubleSide; for (const g of kit.patches) this.group.add(new THREE.Mesh(g, rock));
    const M = new THREE.Matrix4(), P = V(), Q = new THREE.Quaternion(), Z = V();
    for (const c of d.crops) {
      const g = take(c.id), mesh = loose(g, this.things, [1, 1, 1], [1, 1, 1], [0, 0, 0, 0], c.n), mats = new Float32Array(c.n * 16), reach = new Float32Array(c.n), r = g.boundingSphere!.radius + g.boundingSphere!.center.length(); for (let i = 0; i < c.n; i++) { const q = c.rows, k = i * ROW; M.compose(P.set(q[k]!, q[k + 1]!, q[k + 2]!), Q.set(q[k + 3]!, q[k + 4]!, q[k + 5]!, q[k + 6]!), Z.set(q[k + 7]!, q[k + 8]!, q[k + 9]!)).toArray(mats, i * 16); reach[i] = r * Math.max(Z.x, Z.y, Z.z); }
      this.batches.push({ id: c.id, mesh, rows: c.rows, mats, n: c.n, near: (SIGHT[c.id] ?? 260) * (world.pipe.spec ? 1 : 1), reach, own: new Map() }); this.group.add(mesh); keep(mesh.geometry); keep(mesh);
    }
    const lay = (m: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>) => { this.fx.add(m); keep(m.geometry); keep(m.material); return m; }; const zc = p.zc;
    if (p.sea !== undefined) this.waters.push(lay(seaSheet(world, world.self, u, x, { x: 0, z: zc, rx: p.A + 6, rz: p.B + 6, y: 0 }))); if (p.sort === 'age') this.waters.push(lay(seaSheet(world, world.self, u, x, { x: -34 * p.m, z: -128, rx: 40, rz: 32, y: p.h(-34 * p.m, -128) + 0.9 }))); if (p.sort === 'chasm') this.waters.push(lay(seaSheet(world, world.self, u, x, { x: 0, z: -110, rx: 46, rz: 92, y: 0.35 }, 1.6))); if (p.sort === 'salt') this.waters.push(lay(seaSheet(world, world.self, u, x, { x: 0, z: -127, rx: 19, rz: 17, y: 0.45 })));
    this.haze = lay(farHaze(world, world.self, u, x, a)); this.motes = moteMesh(world, world.self, u, a.motes); this.fx.add(this.motes); keep(this.motes.geometry); keep(this.motes.material); if (d.worms.length) lay(wormSky(world, u, x, d.worms) as never); if (crack) lay(beams(world, u, x, CRACK[0] * p.m) as never); this.glows = glowMesh(world, u, 48); for (let i = 0; i < 48; i++) this.glows.put(i, Z.set(0, 0, 0), Z, 0, [0, 0, 0]); lay(this.glows as never);
    for (let i = 0; i < d.walls.length; i += 5) { const k = cellOf(d.walls[i]!, d.walls[i + 1]!); let l = this.walls.get(k); if (!l) this.walls.set(k, (l = [])); l.push(i); } const last = new THREE.Object3D(); last.updateMatrixWorld = () => this.aim(); this.group.add(last); this.lamps = p.lamps.filter((g) => g.c[0] + g.c[1] + g.c[2] > 0).map((g) => ({ g, k: 0, score: 0 }));
  }
  get ready() { return true; }
  spot(k: string): THREE.Vector3 { const s = this.kit.dug!.spots[k]; return s ? V(...s) : V(0, 0, -60); }
  /** Another one of something, to be moved about by whoever asked. */
  mover(id: string, tint: Rgb = [1, 1, 1], glow: Rgb = [1, 1, 1]): Mover {
    const mesh = loose(take(id), this.things, tint, glow, [0, 0, 0, 0], 1), g = mesh.geometry, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V(1, 1, 1), W = g.getAttribute('aW') as THREE.InstancedBufferAttribute, T = g.getAttribute('aT') as THREE.InstancedBufferAttribute, G = g.getAttribute('aG') as THREE.InstancedBufferAttribute, o = new Float32Array(7); this.group.add(mesh); this.owned.push(g, mesh);
    return { mesh, set: (p, q, s) => { if (typeof s === 'number') S.setScalar(s); else if (s) S.copy(s); M.compose(p, q ?? Q.identity(), S); mesh.setMatrixAt(0, M); mesh.instanceMatrix.needsUpdate = true; }, tint: (c, e) => { T.setXYZW(0, c[0], c[1], c[2], 1); G.setXYZW(0, e[0], e[1], e[2], 1); T.needsUpdate = G.needsUpdate = true; }, lit: (p) => { shineOn(this.rock, this.plan, p.x, p.y + 1, p.z, 0, 1, 0, o); W.setXYZW(0, o[0]!, o[1]!, o[2]!, o[3]!); W.needsUpdate = true; }, show: (on) => { mesh.visible = on; } };
  }
  /** Squashes one of a sort, for a moment: `s` times what it is, each way. */
  squash(id: string, i: number, s: THREE.Vector3 | null) { const b = this.batches.find((q) => q.id === id); if (!b) return; if (s) b.own.set(i, s); else b.own.delete(i); this.seen.x = 1e9; }
  /** Another shine for all of a sort, or one of them. */
  shine(id: string, glow: Rgb, i = -1) { const b = this.batches.find((q) => q.id === id); if (!b) return; for (let k = i < 0 ? 0 : i; k < (i < 0 ? b.n : i + 1); k++) b.rows.set(glow, k * ROW + 13); this.seen.x = 1e9; }
  rowsOf(id: string) { return this.batches.find((q) => q.id === id) ?? null; }

  floor(x: number, y: number, z: number) { const f = this.rock.floor(x, y, z, 200), s = this.solids.floor(x, y, z); return f === null ? (s > -Infinity ? s : null) : Math.max(f, s); }
  ceiling(x: number, y: number, z: number) { return Math.min(this.rock.ceiling(x, y, z, 200), this.solids.ceiling(x, y, z)); }
  collide(p: THREE.Vector3, r: number) {
    this.rock.push(p, r); const q = this.solids.shove(p.x, p.y, p.z, r); if (q) { p.x = q[0]; p.z = q[1]; }
    const W = this.kit.dug!.walls; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const l = this.walls.get(cellOf(p.x + i * 8, p.z + j * 8)); if (l) for (const k of l) { const dx = p.x - W[k]!, dz = p.z - W[k + 1]!, R = W[k + 2]! + r, d2 = dx * dx + dz * dz; if (d2 >= R * R || d2 < 1e-6 || p.y > W[k + 4]! || p.y + 1.6 < W[k + 3]!) continue; const d = Math.sqrt(d2); p.x += (dx * (R - d)) / d; p.z += (dz * (R - d)) / d; } }
    if (p.z > 1.6) p.z = 1.6;
  }
  ray(from: THREE.Vector3, dir: THREE.Vector3, max: number): RoomHit | null { const h = this.rock.ray(from, dir, max); return h ? { d: h.d, normal: V(h.normal.x, h.normal.y, h.normal.z) } : null; }

  override update(dt: number, time: number, cam: THREE.Vector3) {
    super.update(dt, time, cam); const { world, u } = this, eye = this.toLocal(cam, this.eye), look = this.v.set(0, 0, -1).applyQuaternion(world.camera.quaternion).applyQuaternion(this.q.copy(this.quat).invert()); world.eye = 1; { const a = this.air, wet = this.sea !== undefined && eye.y < this.sea - 0.05; u.uThick.value = wet ? 0.045 : a.thick; const h = wet ? a.water : a.haze, k = wet ? 2.2 : 1; u.uHaze.value.setRGB(h[0] * k, h[1] * k, h[2] * k); this.x.uHigh.value.setRGB(...(wet ? u.uHaze.value.toArray() as Rgb : a.high)); } u.uTime.value = time % 4096; u.uEye.value.copy(eye); for (const w of this.waters) (w.material.uniforms.uRing!.value as THREE.Vector4).copy(this.wade); if (this.haze.material.uniforms.uWake) (this.haze.material.uniforms.uWake.value as THREE.Vector4).copy(this.wade);
    (this.motes.material.uniforms.uGone!.value as THREE.Vector3).z += dt * 0.25; if (eye.distanceToSquared(this.seen) > 6 || look.dot(this.seenDir) < 0.985) this.cull(eye, look); this.light(dt, eye);
  }
  /** Leaves out what is behind the visitor or too small to see from here. */
  private cull(eye: THREE.Vector3, look: THREE.Vector3) {
    this.seen.copy(eye); this.seenDir.copy(look); const cam = this.world.camera, cone = Math.cos(Math.min(1.5, Math.atan(Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * Math.hypot(1, cam.aspect)) + 0.24)), wide = Math.sqrt(1 - cone * cone), thin = this.world.thrifty ? 0.55 : 1;
    for (const b of this.batches) {
      const g = b.mesh.geometry, T = g.getAttribute('aT') as THREE.InstancedBufferAttribute, G = g.getAttribute('aG') as THREE.InstancedBufferAttribute, W = g.getAttribute('aW') as THREE.InstancedBufferAttribute, m = b.mesh.instanceMatrix.array as Float32Array, q = b.rows, sway = 1 - (SWAY[b.id] ?? 0); let n = 0;
      for (let i = 0; i < b.n; i++) { const k = i * ROW, dx = q[k]! - eye.x, dy = q[k + 1]! - eye.y, dz = q[k + 2]! - eye.z, l = Math.sqrt(dx * dx + dy * dy + dz * dz), r = b.reach[i]! + 2.6; if (l > b.near * thin + r || (l > r && dx * look.x + dy * look.y + dz * look.z < l * cone - r * wide)) continue; for (let j = 0; j < 16; j++) m[n * 16 + j] = b.mats[i * 16 + j]!; const o = b.own.get(i); if (o) for (let j = 0; j < 3; j++) { m[n * 16 + j] *= o.x; m[n * 16 + 4 + j] *= o.y; m[n * 16 + 8 + j] *= o.z; } T.setXYZW(n, q[k + 10]!, q[k + 11]!, q[k + 12]!, sway); G.setXYZW(n, q[k + 13]!, q[k + 14]!, q[k + 15]!, 1); W.setXYZW(n, q[k + 16]!, q[k + 17]!, q[k + 18]!, q[k + 19]!); n++; }
      b.mesh.count = n; b.mesh.visible = n > 0; for (const a of [T, G, W, b.mesh.instanceMatrix]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    }
  }
  /** The nearest lamps, for whoever moves about in here, the air and the water. */
  private light(dt: number, eye: THREE.Vector3) {
    const self = this.world.self, l = this.lamps; for (const a of l) { const d = Math.hypot(a.g.x - eye.x, a.g.y - eye.y, a.g.z - eye.z); a.score = ((a.g.c[0] + a.g.c[1] + a.g.c[2]) * a.g.size) / (12 + d); } l.sort((a, b) => b.score - a.score); const n = Math.min(this.sparks.length, 3); let k = 0;
    const put = (g: Lamp, on: number) => { this.on[k] = g; self.uLampC.value[k]!.set(g.c[0] * on, g.c[1] * on, g.c[2] * on); k++; }; for (let i = 0; i < n; i++) put(this.sparks[i]!, 1);
    for (const [i, a] of l.entries()) { a.k += ((i < LAMPS - 1 - n ? 1 : 0) - a.k) * (dt > 0.5 || this.fresh ? 1 : damp(3, dt)); if (a.k > 0.01 && k < LAMPS) put(a.g, a.k); } this.fresh = false; self.uLampN.value = k; this.lit.uLampN.value = n; for (let i = 0; i < n; i++) this.lit.uLampC.value[i]!.copy(self.uLampC.value[i]!);
  }
  private aim() {
    const { world } = this, self = world.self, head = saturate(world.lamp.intensity / 60); for (let i = 0; i < self.uLampN.value; i++) { const g = this.on[i]!, v = this.v.set(g.x, g.y, g.z).applyQuaternion(this.quat).add(this.pos).sub(world.camPos).applyMatrix4(world.camera.matrixWorldInverse); self.uLamp.value[i]!.set(v.x, v.y, v.z, g.reach); } for (let i = 0; i < this.lit.uLampN.value; i++) this.lit.uLamp.value[i]!.copy(self.uLamp.value[i]!);
    this.toLocal(world.camPos, this.u.uEye.value); this.haze.material.uniforms.uHead!.value = this.motes.material.uniforms.uHead!.value = head; const T = this.turned.makeRotationFromQuaternion(this.q.copy(this.quat).invert().multiply(world.camera.quaternion)); (this.haze.material.uniforms.uToRoom!.value as THREE.Matrix3).setFromMatrix4(T); for (const w of this.waters) { w.material.uniforms.uHead!.value = head; (w.material.uniforms.uToRoom!.value as THREE.Matrix3).setFromMatrix4(T); }
  }
  /** Where the daylight comes from, 0 to 24 hours, and how much there is. */
  day(hour: number, strong: number, c: Rgb) { const t = clamp((hour - 12) / 6, -1, 1), z = Math.tan(t * 0.92) * 0.95, x = 0.1 * Math.sin(hour), l = Math.hypot(x, 1, z); this.x.uBeam.value.set(x / l, 1 / l, z / l, strong); this.x.uBeamC.value.setRGB(...c); }
  /** Whether the daylight reaches a spot. */
  inBeam(p: THREE.Vector3): boolean { const b = this.x.uBeam.value; if (b.w <= 0.05) return false; const k = (CRACK[2] - p.y) / b.y, x = p.x + b.x * k, z = p.z + b.z * k; return Math.abs(x - this.x.uCrack.value.x) < CRACK[1] + 1 && z > CRACK[3] + 2 && z < CRACK[4] - 2 && Math.sin(z * 0.19) + 0.55 * Math.sin(z * 0.083 + 1.7) > -0.1; }
  /** The top of the fog, metres. */ set fog(y: number) { this.haze.material.uniforms.uFogY!.value = y; } get fog() { return this.haze.material.uniforms.uFogY!.value as number; }
  /** The next step of the way out from somewhere. */
  wayOut(p: THREE.Vector3): { pos: THREE.Vector3; far: number } { let b = 0, bd = 1e9; this.nodes.forEach((n, i) => { const d = D.copy(n.pos).sub(p), k = Math.hypot(d.x, d.y * 2.2, d.z); if (k < bd) { bd = k; b = i; } }); const n = this.nodes[b]!; if (bd > 7) return { pos: n.pos, far: n.far + bd }; let j = b; for (let i = 0; i < 2 && this.nodes[j]!.to >= 0; i++) j = this.nodes[j]!.to; return { pos: this.nodes[j]!.pos, far: n.far }; }
  private nodeAt(p: THREE.Vector3) { let b = 0, bd = 1e9; this.nodes.forEach((n, i) => { const d = D.copy(n.pos).sub(p), k = Math.hypot(d.x, d.y * 2.2, d.z); if (k < bd) { bd = k; b = i; } }); return b; }
  /** From here to there on foot: where to head for next, and how far it is in all. The paths are a tree with its root at the way out, so it is up to where the two meet and down again. */
  wayTo(p: THREE.Vector3, to: THREE.Vector3): { pos: THREE.Vector3; far: number } { const up = (i: number) => { const o = [i]; while (this.nodes[i]!.to >= 0 && o.length < 2000) o.push((i = this.nodes[i]!.to)); return o; }, A = up(this.nodeAt(p)), B = up(this.nodeAt(to)), at = new Map(B.map((n, i) => [n, i])), i = A.findIndex((n) => at.has(n)); if (i < 0) return { pos: to, far: p.distanceTo(to) }; const j = at.get(A[i]!)!, way = [...A.slice(0, i), ...B.slice(0, j + 1).reverse()], f = (n: number) => this.nodes[n]!.far; const on = way.slice(1).find((n) => D.copy(this.nodes[n]!.pos).sub(p).length() > 3.5); return { pos: on !== undefined && p.distanceTo(to) > 8 ? this.nodes[on]!.pos : to, far: f(A[0]!) + f(B[0]!) - 2 * f(A[i]!) }; }
  override dispose() { super.dispose(); this.world.eye = null; this.world.self.uLampN.value = 0; for (const o of this.owned) o.dispose(); }
}
const cellOf = (x: number, z: number) => Math.floor(x / 8) * 1024 + Math.floor(z / 8);
/** One that is known to be made by now. */
const take = (id: string): THREE.BufferGeometry => { const g = underShape(id); for (;;) { const r = g.next(); if (r.done) return r.value; } };
