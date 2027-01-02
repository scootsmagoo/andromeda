import * as THREE from 'three';
import { clamp, damp, saturate } from '../core/math';
import { digCave, planCave, type Cave, type Theme } from '../universe/cave';
import { finish, skin, type Hollow } from '../universe/hollow';
import { dressCave, type Dress, type Glow, type Thing } from './cave-dress';
import { caveUniforms, doorMesh, hazeMesh, meltMaterial, moteMesh, rockLit, rockMaterial, shaftMesh, thingMaterial, waterMaterial, type CaveUniforms } from './cave-look';
import { shape } from './cave-shapes';
import { LAMPS, type LitUniforms } from './lit';
import { RoomDeck, type RoomHit } from './roomdeck';
import type { World } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** A cave, all worked out and ready to be walked into. Slow to make, so it is made while its owner is still on the way over. */
export interface Dug { cave: Cave; dress: Dress; rock: THREE.BufferGeometry[]; things: Map<string, { geo: THREE.BufferGeometry; list: Thing[]; /** Light where each one stands. */ lit: Float32Array }>; dispose(): void }

/** What falls on a spot from everything that shines, shadows included. Adds to `out`: colour, daylight, and the way it comes from. */
function light(R: Hollow, glows: readonly Glow[], x: number, y: number, z: number, nx: number, ny: number, nz: number, out: Float32Array) {
  let sum = 0, dx = 0, dy = 0, dz = 0; out.fill(0);
  for (const g of glows) {
    const ux = g.x - x, uy = g.y - y, uz = g.z - z, l = Math.hypot(ux, uy, uz);
    if (l >= g.reach) continue;
    const f = 1 - l / g.reach, c = l > 0.01 ? (ux * nx + uy * ny + uz * nz) / l : 1, face = 0.12 + 0.88 * Math.max(0, c * 0.85 + 0.15); let k = (f * f * face) / (1 + l * l * 0.12);
    if (k < 0.0004) continue;
    // Soft: how nearly the ray was stopped counts as well.
    let open = 1; for (let t = 0.35; t < l - 0.45; ) { const p = t / l, d = R.at(x + ux * p + nx * 0.12, y + uy * p + ny * 0.12, z + uz * p + nz * 0.12); if (d < 0.02) { open = 0; break; } open = Math.min(open, (d * 5) / Math.min(t, l - t) + 0.12); t += clamp(d * 0.8, 0.3, 3); }
    k *= saturate(open); if (k <= 0) continue;
    if (g.sky) out[3]! += k * g.rgb[0]; else { out[0]! += g.rgb[0] * k; out[1]! += g.rgb[1] * k; out[2]! += g.rgb[2] * k; }
    const w = k * (g.rgb[0] + g.rgb[1] + g.rgb[2]); sum += w; dx += (ux / l) * w; dy += (uy / l) * w; dz += (uz / l) * w;
  }
  if (sum > 0) { out[4] = dx / sum; out[5] = dy / sum; out[6] = dz / sum; }
}

export function* digDeck(seed: number, tier: 1 | 2 | 3, theme: Theme): Generator<void, Dug> {
  const cave = yield* digCave(planCave(seed, tier, theme)), R = cave.rock, dress = dressCave(cave), { plan } = cave;
  yield;
  const things: Dug['things'] = new Map(), o = new Float32Array(7);
  for (const t of dress.things) { let e = things.get(t.id); if (!e) things.set(t.id, (e = { geo: null!, list: [], lit: null! })); e.list.push(t); }
  for (const id of ['ore', 'crystal0', 'chest', 'lid', 'sitter', 'camp', 'clutch', 'swimmer', 'hull']) if (dress.spots.length) yield* shape(id);
  for (const [id, e] of things) { e.geo = yield* shape(id); yield; }
  const patches = yield* skin(R, 46), rock: THREE.BufferGeometry[] = [];
  let n = 0;
  for (const p of patches) {
    const c = p.pos.length / 3, L = new Float32Array(c * 4), D = new Float32Array(c * 3), M = new Float32Array(c * 4), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.nrm, 3)); g.setIndex(new THREE.BufferAttribute(p.idx, 1)); g.computeBoundingSphere();
    const s = g.boundingSphere!, near = dress.glows.filter((q) => Math.hypot(q.x - s.center.x, q.y - s.center.y, q.z - s.center.z) < q.reach + s.radius), pools = plan.halls.flatMap((h) => (h.pool ? [h.pool] : [])).filter((q) => Math.hypot(q.x - s.center.x, q.z - s.center.z) < s.radius + q.r + 6);
    for (let i = 0; i < c; i++) {
      const x = p.pos[i * 3]!, y = p.pos[i * 3 + 1]!, z = p.pos[i * 3 + 2]!, a = p.nrm[i * 3]!, b = p.nrm[i * 3 + 1]!, d = p.nrm[i * 3 + 2]!;
      light(R, near, x, y, z, a, b, d, o); L.set(o.subarray(0, 4), i * 4); D.set(o.subarray(4, 7), i * 3);
      let ao = 1; for (const q of [0.35, 0.9, 2]) ao -= Math.max(0, q - R.at(x + a * q, y + b * q, z + d * q)) / q * (q < 0.5 ? 0.3 : 0.36);
      let pool = 0; for (const q of pools) pool = Math.max(pool, saturate(1 - (Math.hypot(x - q.x, z - q.z) - q.r) / 4) * saturate(1 - (y - q.level) / 1.6));
      // Water runs down walls and lies on floors; warmth comes up from underneath.
      const low = saturate((b + 0.2) * 1.2), wet = saturate(0.3 + 0.4 * (1 - Math.abs(b)) + 0.35 * low + pool), hot = theme === 'lava' ? saturate((b > 0.5 ? 0.34 : 0.42 - 0.25 * Math.max(0, -b)) + pool * 0.8) : saturate(Math.max(0.2, b * 0.9 + 0.25) * (0.75 + pool * 0.5) + (o[0]! + o[1]! + o[2]!) * 0.01);
      M.set([saturate(ao), wet, hot, 0], i * 4);
      if (++n % 260 === 0) yield;
    }
    g.setAttribute('aL', new THREE.BufferAttribute(L, 4)); g.setAttribute('aD', new THREE.BufferAttribute(D, 3)); g.setAttribute('aM', new THREE.BufferAttribute(M, 4));
    rock.push(g);
  }
  for (const e of things.values()) {
    e.lit = new Float32Array(e.list.length * 4); const up = V();
    for (const [i, t] of e.list.entries()) { up.set(0, 1, 0).applyQuaternion(t.quat); const hang = t.id.startsWith('spike') || t.id.startsWith('ice') || t.id.startsWith('thread') ? -0.5 : 0.3, y = t.pos.y + up.y * t.size.y * hang + 0.1; light(R, dress.glows, t.pos.x + up.x * t.size.y * 0.3, y, t.pos.z + up.z * t.size.y * 0.3, up.x, up.y, up.z, o); { const k = 7 / Math.max(7, o[0]! + o[1]! + o[2]!); for (let j = 0; j < 4; j++) e.lit[i * 4 + j] = o[j]! * k; } if (i % 40 === 0) yield; }
  }
  return { cave, dress, rock, things, dispose: () => { for (const g of rock) g.dispose(); } };
}
/** The light at one spot in a cave, for something that has just been put there. */
export function lightAt(d: Dug, p: THREE.Vector3, out = new Float32Array(7)) { light(d.cave.rock, d.dress.glows, p.x, p.y + 0.3, p.z, 0, 1, 0, out); return out; }

/** One thing that is not going to be there for ever, or that moves: drawn on its own, in the same stuff as the rest. */
export function loose(geo: THREE.BufferGeometry, mat: THREE.Material, tint: readonly number[], glow: readonly number[], lit: ArrayLike<number>, n = 1): THREE.InstancedMesh {
  const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'aC', 'aE']) g.setAttribute(k, geo.getAttribute(k)); g.index = geo.index; g.boundingSphere = geo.boundingSphere;
  const put = (k: string, v: ArrayLike<number>) => g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n * 4 }, (_, i) => v[i % 4] ?? 1)), 4));
  put('aT', [tint[0]!, tint[1]!, tint[2]!, tint[3] ?? 1]); put('aG', glow); put('aW', lit);
  const m = new THREE.InstancedMesh(g, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < n; i++) m.setMatrixAt(i, new THREE.Matrix4()); m.frustumCulled = false;
  return m;
}

interface Batch { mesh: THREE.InstancedMesh; mats: Float32Array; list: Thing[]; lit: Float32Array; near: number; reach: number[] }

/** The inside of a cave. */
export class CaveDeck extends RoomDeck {
  readonly door: { pos: THREE.Vector3; face: THREE.Vector3 };
  readonly nodes: { pos: THREE.Vector3; to: number[] }[];
  readonly cover: never[] = []; readonly spawns: never[] = [];
  readonly u: CaveUniforms; readonly things: THREE.MeshStandardMaterial;
  /** Lamps that come and go, for a moment or for good: a creature's belly, a shot. Whoever adds one takes it away. */
  readonly sparks: Glow[] = [];
  /** How much day there is outside, and what colour. */ readonly sky: THREE.Color;
  /** Where the visitor's feet are, room axes, and how hard they are wading. */ readonly wade = new THREE.Vector4();
  private batches: Batch[] = []; private owned: { dispose(): void }[] = [];
  private lit: LitUniforms; private haze: ReturnType<typeof hazeMesh>; private motes: ReturnType<typeof moteMesh>; private water: THREE.ShaderMaterial | null = null;
  private lamps: { g: Glow; k: number; sees: boolean; score: number }[]; private turn = 0;
  private seen = V(1e9); private seenDir = V();
  private eye = V(); private drift = V();
  constructor(world: World, readonly dug: Dug, o: { id: string; name: string; seed: number }) {
    super(world, o, 160);
    const { cave, dress } = dug, th = cave.plan.theme, L = dress.look;
    this.door = { pos: V(...cave.door.pos), face: V(...cave.door.face) };
    this.nodes = cave.nodes.map((n) => ({ pos: V(...n.pos), to: n.to }));
    this.glow.setRGB(L.glow[0], L.glow[1], L.glow[2]);
    const u = (this.u = caveUniforms(world, L)); this.sky = u.uSky.value; this.lit = rockLit(world.self);
    const rock = rockMaterial(this.lit, u, th), keep = <T extends { dispose(): void }>(x: T) => { this.owned.push(x); return x; };
    keep(rock); this.things = keep(thingMaterial(this.lit, u));
    for (const g of dug.rock) { const m = new THREE.Mesh(g, rock); this.group.add(m); }
    const M = new THREE.Matrix4();
    for (const [id, e] of dug.things) {
      const n = e.list.length, mesh = loose(e.geo, this.things, [1, 1, 1], [1, 1, 1], [0, 0, 0, 0], n), mats = new Float32Array(n * 16);
      e.list.forEach((t, i) => { M.compose(t.pos, t.quat, t.size).toArray(mats, i * 16); });
      const r = e.geo.boundingSphere!.radius + e.geo.boundingSphere!.center.length(), small = id.startsWith('rubble') || id === 'bones';
      this.batches.push({ mesh, mats, list: e.list, lit: e.lit, near: small ? 26 : 60, reach: e.list.map((t) => r * Math.max(t.size.x, t.size.y, t.size.z)) });
      this.group.add(mesh); keep(mesh.geometry); keep(mesh);
    }
    const pools = cave.plan.halls.flatMap((h) => (h.pool ? [h.pool] : []));
    if (pools.length) {
      const pos: number[] = [], ar: number[] = [], idx: number[] = [];
      for (const p of pools) { const at = pos.length / 3, R = p.r * 1.75 + 0.6; pos.push(p.x, p.level, p.z); ar.push(0); for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; pos.push(p.x + Math.cos(a) * R, p.level, p.z + Math.sin(a) * R); ar.push(1); idx.push(at, at + 1 + ((i + 1) % 40), at + 1 + i); } }
      const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(ar, 1)); g.setIndex(idx);
      if (th === 'lava') this.group.add(new THREE.Mesh(g, keep(meltMaterial(world.self, u))));
      else { const m = new THREE.Mesh(g, keep((this.water = waterMaterial(world, world.self, u)))); m.renderOrder = 1; this.fx.add(m); }
    }
    this.haze = hazeMesh(world, world.self, u); this.motes = moteMesh(world, world.self, u, th === 'lava' ? 1 : th === 'fungal' ? 2 : th === 'ice' ? 3 : 0);
    const door = doorMesh(u, world); door.position.set(0, 1.5, 1.05); this.fx.add(this.haze, this.motes, door);
    for (const m of [this.haze, this.motes, door as THREE.Mesh<THREE.BufferGeometry, THREE.Material>]) { keep(m.geometry); keep(m.material); }
    if (dress.shafts.length) { const s = shaftMesh(world, u, dress.shafts); this.fx.add(s); keep(s.geometry); keep(s.material as THREE.Material); }
    const last = new THREE.Object3D(); last.updateMatrixWorld = () => this.aim(); this.group.add(last);
    this.lamps = dress.glows.map((g) => ({ g, k: 0, sees: false, score: 0 }));
  }
  get ready() { return true; }
  floor(x: number, y: number, z: number) { return this.dug.cave.rock.floor(x, y, z); }
  ceiling(x: number, y: number, z: number) { return this.dug.cave.rock.ceiling(x, y, z); }
  /** Whatever has been put in here since. */ more: ((p: THREE.Vector3, r: number) => void) | null = null;
  collide(p: THREE.Vector3, r: number) {
    this.more?.(p, r);
    this.dug.cave.rock.push(p, r);
    for (const s of this.dug.dress.solids) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz); if (d < s.r + r && p.y > s.y - 1 && p.y < s.y + s.high && d > 1e-4) { const k = (s.r + r - d) / d; p.x += dx * k; p.z += dz * k; } }
    // There is a world out there, but not this way.
    if (p.z > 0.75) p.z = 0.75;
  }
  ray(from: THREE.Vector3, dir: THREE.Vector3, max: number): RoomHit | null { const h = this.dug.cave.rock.ray(from, dir, max); return h ? { d: h.d, normal: V(h.normal.x, h.normal.y, h.normal.z) } : null; }
  /** Metres to the nearest pool's edge, less than nothing in it, and how deep it is there. */
  pool(p: THREE.Vector3): { deep: number; level: number } | null {
    for (const h of this.dug.cave.plan.halls) if (h.pool && Math.hypot(p.x - h.pool.x, p.z - h.pool.z) < h.pool.r * 1.7 && p.y < h.pool.level && p.y > h.pool.level - 3) return { deep: h.pool.level - p.y, level: h.pool.level };
    return null;
  }

  override update(dt: number, time: number, cam: THREE.Vector3) {
    super.update(dt, time, cam);
    const { world, u } = this, eye = this.toLocal(cam, this.eye), look = V(0, 0, -1).applyQuaternion(world.camera.quaternion).applyQuaternion(this.quat.clone().invert());
    world.eye = 1;
    u.uTime.value = time % 4096; u.uEye.value.copy(eye);
    if (this.water) (this.water.uniforms.uRing!.value as THREE.Vector4).copy(this.wade);
    // Everything in the air is on its way out.
    let best = -1, bd = 1e9; for (const [i, n] of this.dug.cave.nodes.entries()) { const d = (n.pos[0] - eye.x) ** 2 + (n.pos[1] + 1.4 - eye.y) ** 2 + (n.pos[2] - eye.z) ** 2; if (d < bd) { bd = d; best = i; } }
    if (best >= 0) { const N = this.dug.cave.nodes[best]!, to = N.to.reduce((a, j) => (this.dug.cave.nodes[j]!.door < this.dug.cave.nodes[a]!.door ? j : a), best), q = this.dug.cave.nodes[to]!.pos; this.drift.lerp(V(q[0] - N.pos[0], q[1] - N.pos[1], q[2] - N.pos[2]).normalize(), damp(0.8, dt)); (this.motes.material.uniforms.uGone!.value as THREE.Vector3).addScaledVector(this.drift, dt * 0.55); }
    if (eye.distanceToSquared(this.seen) > 4 || look.dot(this.seenDir) < 0.985) this.cull(eye, look);
    this.shine(dt, eye);
  }
  /** Leaves out what is behind the visitor or a long way off. With a margin, since it is not asked every frame. */
  private cull(eye: THREE.Vector3, look: THREE.Vector3) {
    this.seen.copy(eye); this.seenDir.copy(look);
    const cone = Math.cos(Math.min(1.5, Math.atan(Math.tan(THREE.MathUtils.degToRad(this.world.camera.fov / 2)) * Math.hypot(1, this.world.camera.aspect)) + 0.28)), wide = Math.sqrt(1 - cone * cone), d = V();
    for (const b of this.batches) {
      const g = b.mesh.geometry, T = g.getAttribute('aT') as THREE.InstancedBufferAttribute, G = g.getAttribute('aG') as THREE.InstancedBufferAttribute, W = g.getAttribute('aW') as THREE.InstancedBufferAttribute, m = b.mesh.instanceMatrix.array as Float32Array; let n = 0;
      for (let i = 0; i < b.list.length; i++) {
        const t = b.list[i]!, l = d.copy(t.pos).sub(eye).length(), r = b.reach[i]! + 2.4;
        if (l > b.near + r || (l > r && d.dot(look) < l * cone - r * wide)) continue;
        for (let k = 0; k < 16; k++) m[n * 16 + k] = b.mats[i * 16 + k]!;
        T.setXYZW(n, t.tint[0], t.tint[1], t.tint[2], 1); G.setXYZW(n, t.glow[0], t.glow[1], t.glow[2], 1); W.setXYZW(n, b.lit[i * 4]!, b.lit[i * 4 + 1]!, b.lit[i * 4 + 2]!, b.lit[i * 4 + 3]!); n++;
      }
      b.mesh.count = n; b.mesh.visible = n > 0; for (const a of [T, G, W, b.mesh.instanceMatrix]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    }
  }
  /** Hands the nearest lamps to whatever moves about in here, the air and the water. They fade in and out, so nobody sees it done. */
  private shine(dt: number, eye: THREE.Vector3) {
    const self = this.world.self, l = this.lamps, R = this.dug.cave.rock;
    for (let j = 0; j < Math.min(6, l.length); j++) { const a = l[(this.turn = (this.turn + 1) % l.length)]!; const dx = a.g.x - eye.x, dy = a.g.y - eye.y, dz = a.g.z - eye.z, d = Math.hypot(dx, dy, dz) || 1; a.sees = d < 55 && !R.ray(eye, { x: dx / d, y: dy / d, z: dz / d }, Math.max(0.1, d - 1.2)); }
    for (const a of l) { const d = Math.hypot(a.g.x - eye.x, a.g.y - eye.y, a.g.z - eye.z); a.score = (a.sees ? 1 : d < a.g.reach ? 0.35 : 0) * (a.g.rgb[0] + a.g.rgb[1] + a.g.rgb[2]) / (6 + d); }
    l.sort((a, b) => b.score - a.score);
    const n = Math.min(this.sparks.length, 3); let k = 0;
    const put = (g: Glow, on: number) => { const s = g.sky ? this.sky : null; this.on[k] = g; self.uLampC.value[k]!.set(g.rgb[0] * on * (s?.r ?? 1), g.rgb[1] * on * (s?.g ?? 1), g.rgb[2] * on * (s?.b ?? 1)); k++; };
    for (let i = 0; i < n; i++) put(this.sparks[i]!, 1);
    for (const [i, a] of l.entries()) { a.k += ((i < LAMPS - 1 - n && a.score > 0 ? 1 : 0) - a.k) * (dt > 0.5 || this.fresh ? 1 : damp(4, dt)); if (a.k > 0.01 && k < LAMPS) put(a.g, a.k); }
    this.fresh = false; self.uLampN.value = k;
    this.lit.uLampN.value = n; for (let i = 0; i < n; i++) this.lit.uLampC.value[i]!.copy(self.uLampC.value[i]!);
  }
  private on: Glow[] = [];
  /** Once the camera is where it is going to be: where the lamps are, as seen from it. Last thing before anything is drawn. */
  private aim() {
    const { world, haze, motes, water } = this, self = world.self, head = saturate(world.lamp.intensity / 60);
    for (let i = 0; i < self.uLampN.value; i++) { const g = this.on[i]!, v = this.v.set(g.x, g.y, g.z).applyQuaternion(this.quat).add(this.pos).sub(world.camPos).applyMatrix4(world.camera.matrixWorldInverse); self.uLamp.value[i]!.set(v.x, v.y, v.z, g.reach); }
    // On the rock, only what was not there when it was baked.
    for (let i = 0; i < this.lit.uLampN.value; i++) this.lit.uLamp.value[i]!.copy(self.uLamp.value[i]!);
    this.toLocal(world.camPos, this.u.uEye.value);
    haze.material.uniforms.uHead!.value = motes.material.uniforms.uHead!.value = head; if (water) water.uniforms.uHead!.value = head;
    (haze.material.uniforms.uToRoom!.value as THREE.Matrix3).setFromMatrix4(this.turned.makeRotationFromQuaternion(this.q.copy(this.quat).invert().multiply(world.camera.quaternion)));
  }
  private turned = new THREE.Matrix4(); private q = new THREE.Quaternion();
  private v = V(); private fresh = true;
  override dispose() { super.dispose(); this.world.eye = null; this.world.self.uLampN.value = 0; for (const o of this.owned) o.dispose(); }
}
export const digNow = (seed: number, tier: 1 | 2 | 3, theme: Theme) => finish(digDeck(seed, tier, theme));
