import * as THREE from 'three';
import { TAU, clamp, type Rgb } from '../core/math';
import { CrashFx, Puff, type PuffKind } from './crashfx';
import { COLONY } from './colonykit';
import { FxFollow } from './life-mesh';
import { openMaterial } from './openkit';
import type { PlanetBody } from './planet';
import { Glints, K, Kit, hullUniforms } from './stationkit';
import type { World } from './world';

/** Everything that comes off a rover, or stands about waiting for one. Planet axes throughout. */

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), a = V(), b = V(), c = V(), d = V(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), ONE = V(1, 1, 1);
/** Whole and out in the open, for `openMaterial`. */
export const whole = (k: Kit) => { const g = k.build(), n = g.getAttribute('position').count, t = new Float32Array(n * 4); for (let i = 0; i < n; i++) t[i * 4 + 3] = 1; g.setAttribute('aTorn', new THREE.BufferAttribute(t, 4)); return g; };

/** Painted metal, for a thing or two that is not part of anything. */
export const solid = (world: World, body: PlanetBody) => openMaterial(body.lit, hullUniforms(world.tex.detail, COLONY, null), { value: new THREE.Vector4(0.4, 0.36, 0.3, 0.1) });

/** Dust, spray, smoke and sparks. Specks live on a flat patch, and a rover leaves patches quickly, so there are two and it takes turns. */
export class Clouds {
  private fx: { f: CrashFx; o: V3; q: THREE.Quaternion; used: boolean }[]; private now = 0;
  constructor(world: World, private body: PlanetBody) { this.fx = [0, 1].map(() => ({ f: new CrashFx(world, body), o: V(1e9, 0, 0), q: new THREE.Quaternion(), used: false })); }
  tint(c: Rgb) { for (const x of this.fx) x.f.dust.setRGB(...c); }
  put(k: PuffKind, p: V3, v: V3, size = 1, life = 1) {
    let x = this.fx[this.now]!;
    if (p.distanceToSquared(x.o) > 90 * 90) { this.now ^= 1; x = this.fx[this.now]!; x.o.copy(p); x.q.setFromUnitVectors(UP, a.copy(p).normalize()); x.f.lay(x.o, x.q); }
    q.copy(x.q).invert(); a.copy(p).sub(x.o).applyQuaternion(q); b.copy(v).applyQuaternion(q);
    x.f.floor = a.y - 0.3; x.used = true; x.f.put(k, a.x, a.y, a.z, b.x, b.y, b.z, size, life);
  }
  burst(k: PuffKind, n: number, p: V3, v: V3, wild: number, size = 1, life = 1) { for (let i = 0; i < n; i++) this.put(k, p, d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(wild * 2).add(v), size, life); }
  update(dt: number) { for (const x of this.fx) if (x.used) x.f.update(dt, this.body.def.gravity); }
  dispose() { for (const x of this.fx) x.f.dispose(); }
}

/** Two lines of wheel marks that fade from the far end. */
export class Tracks {
  private static readonly N = 420;
  private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private pos: THREE.BufferAttribute; private col: THREE.BufferAttribute; private o: V3 | null = null;
  private side = [0, 1].map(() => ({ at: V(1e9, 0, 0), i: 0, l: V(), r: V(), k: 0, on: false, far: 0 }));
  constructor(private body: PlanetBody) {
    const n = Tracks.N * 2, g = new THREE.BufferGeometry(), idx: number[] = []; for (let i = 0; i < n; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 12), 3); this.col = new THREE.BufferAttribute(new Float32Array(n * 16), 4); const uv = new Float32Array(n * 8); for (let i = 0; i < n; i++) uv.set([0, i, 1, i, 0, i + 1, 1, i + 1], i * 8);
    g.setAttribute('position', this.pos.setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', this.col.setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    // Tread: a bar this side, a bar that side.
    const S = 16, px = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const bar = (x < 8 ? y : (y + 4) % S) % 8 < 4, edge = x < 1 || x > 14; px.set([0, 0, 0, edge ? 40 : bar ? 235 : 120], (y * S + x) * 4); }
    const t = new THREE.DataTexture(px, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; body.group.add(this.mesh);
  }
  /** One wheel of a side has been here. `k` 0 to 1 is how well the ground remembers; `across` points along the axle. */
  roll(i: 0 | 1, at: V3, n: V3, across: V3, k: number) {
    const s = this.side[i]!;
    if (!this.o || this.o.distanceToSquared(at) > 700 * 700) { this.o = at.clone(); this.mesh.position.copy(at); (this.col.array as Float32Array).fill(0); this.col.needsUpdate = true; for (const x of this.side) x.on = false; }
    const gone = s.at.distanceTo(at); if (s.on && gone < 0.32) return;
    const o = a.copy(at).addScaledVector(n, 0.035).sub(this.o), w = b.copy(across).multiplyScalar(0.17);
    if (s.on && gone < 2.4) {
      const j = (i * Tracks.N + s.i) * 4, P = this.pos, C = this.col; s.i = (s.i + 1) % Tracks.N;
      P.setXYZ(j, s.l.x, s.l.y, s.l.z); P.setXYZ(j + 1, s.r.x, s.r.y, s.r.z); P.setXYZ(j + 2, o.x + w.x, o.y + w.y, o.z + w.z); P.setXYZ(j + 3, o.x - w.x, o.y - w.y, o.z - w.z);
      for (let e = 0; e < 4; e++) C.setXYZW(j + e, 1, 1, 1, e < 2 ? s.k : k);
      // The oldest go first.
      for (let e = 1; e < 60; e++) { const z = (i * Tracks.N + ((s.i + e) % Tracks.N)) * 4; for (let f = 0; f < 4; f++) C.setW(z + f, C.getW(z + f) * 0.965); }
      P.needsUpdate = C.needsUpdate = true;
    }
    s.on = true; s.at.copy(at); s.l.copy(o).add(w); s.r.copy(o).sub(w); s.k = k;
  }
  lift(i: 0 | 1) { this.side[i]!.on = false; }
  dispose() { this.body.group.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.map!.dispose(); this.mesh.material.dispose(); }
}

/** A cable between two points, with a belly in it when it is slack. */
export class Cable {
  private static readonly N = 18; private g: THREE.BufferGeometry; private pos: THREE.BufferAttribute; private nor: THREE.BufferAttribute; readonly mesh: THREE.Mesh;
  constructor(private body: PlanetBody, mat: THREE.Material, private r = 0.014) {
    const N = Cable.N, idx: number[] = []; for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { const p = i * 4 + k, s = i * 4 + ((k + 1) % 4); idx.push(p, s, p + 4, p + 4, s, s + 4); }
    this.g = new THREE.BufferGeometry(); const n = (N + 1) * 4; this.g.setAttribute('position', (this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3))); this.g.setAttribute('normal', (this.nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3))); this.g.setIndex(idx);
    this.mesh = new THREE.Mesh(this.g, mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.castShadow = true; body.group.add(this.mesh);
  }
  show(from: V3, to: V3, slack: number) {
    const N = Cable.N, up = a.copy(from).normalize(), dir = b.copy(to).sub(from), x = c.crossVectors(dir, up).normalize(), y = d.crossVectors(x, dir).normalize(); this.mesh.visible = true; this.mesh.position.copy(from);
    for (let i = 0; i <= N; i++) { const t = i / N, s = -slack * 4 * t * (1 - t); for (let k = 0; k < 4; k++) { const u = (k / 4) * TAU, cu = Math.cos(u), su = Math.sin(u), nx = x.x * cu + y.x * su, ny = x.y * cu + y.y * su, nz = x.z * cu + y.z * su, j = i * 4 + k; this.pos.setXYZ(j, dir.x * t + up.x * s + nx * this.r, dir.y * t + up.y * s + ny * this.r, dir.z * t + up.z * s + nz * this.r); this.nor.setXYZ(j, nx, ny, nz); } }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
  hide() { this.mesh.visible = false; }
  dispose() { this.body.group.remove(this.mesh); this.g.dispose(); }
}

const CREAM: Rgb = [0.6, 0.575, 0.52], DARK: Rgb = [0.055, 0.058, 0.064], GOLD: Rgb = [0.72, 0.36, 0.08], STEEL: Rgb = [0.24, 0.24, 0.245];

/** The ship's winch drone: four fans round a drum, and no opinions. */
export class Drone {
  readonly root = new THREE.Group(); private fans: THREE.InstancedMesh; private lines: Cable[]; private mats: THREE.Material[]; private spin = 0; private u; private glints: Glints; private fx: FxFollow;
  constructor(private world: World, private body: PlanetBody) {
    this.u = hullUniforms(world.tex.detail, COLONY, null); const mat = openMaterial(body.lit, this.u, { value: new THREE.Vector4(0.4, 0.36, 0.3, 0.05) }), k = new Kit(), f = new Kit(); k.fine = 3;
    k.mat(CREAM, K.hull, 2).lathe([[0, -0.3], [0.62, -0.26], [0.8, -0.05], [0.74, 0.18], [0.4, 0.34], [0, 0.38]], 28, { crease: 0.6 }); k.mat(DARK, K.metal).lathe([[0.3, -0.52], [0.36, -0.5], [0.36, -0.28], [0, -0.28]], 20); k.mat(GOLD).lathe([[0.805, -0.07], [0.82, -0.04], [0.8, 0]], 28);
    k.glow([0.5, 0.9, 1], 3).ball(0, -0.06, -0.78, 0.07, 10);
    for (const [x, z] of ROTOR) { k.mat(DARK, K.metal, 3); k.rod([x * 0.3, 0.02, z * 0.3], [x * 0.75, 0.08, z * 0.75], 0.07, 8, 0.05); k.at(x, 0.05, z, () => { k.mat(CREAM, K.hull, 5).lathe([[0.72, -0.12], [0.8, -0.1], [0.82, 0.04], [0.76, 0.12], [0.71, 0.1], [0.7, -0.1], [0.72, -0.12]], 26, { crease: 0.6 }); k.mat(DARK); k.bar([-0.7, 0, 0], [0.7, 0, 0], 0.04, 0.05); k.bar([0, 0, -0.7], [0, 0, 0.7], 0.04, 0.05); }); }
    f.mat(STEEL).lathe([[0, -0.03], [0.09, -0.03], [0.07, 0.07], [0, 0.09]], 12); for (let i = 0; i < 5; i++) f.at(0, 0.02, 0, () => f.quad([0.06, 0.025, -0.05], [0.66, 0.012, -0.045], [0.66, -0.012, 0.045], [0.06, -0.025, 0.05]), (i / 5) * TAU);
    const body0 = new THREE.Mesh(whole(k), mat); body0.castShadow = true; this.fans = new THREE.InstancedMesh(whole(f), mat, 4); this.fans.frustumCulled = false; this.fans.castShadow = true; this.root.add(body0, this.fans);
    this.root.scale.setScalar(1.25); const wire = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.6 }); this.mats = [mat, wire]; this.lines = [0, 1, 2, 3].map(() => new Cable(body, wire, 0.016));
    this.glints = new Glints(4, world.pipe.depthUniforms, this.u.uTime!); this.fx = new FxFollow(body.group); this.fx.add(this.glints.mesh); world.fx.add(this.fx); body.group.add(this.root); this.root.visible = this.glints.mesh.visible = false;
  }
  /** `hooks` is where the cables end, if it is carrying anything. */
  show(dt: number, time: number, pos: V3, face: V3, tilt: number, hooks: V3[] | null) {
    const up = a.copy(pos).normalize().clone(), z = V().copy(face).negate(); z.addScaledVector(up, -z.dot(up)).normalize(); const x = V().crossVectors(up, z);
    this.root.visible = this.glints.mesh.visible = true; this.root.position.copy(pos); this.root.quaternion.setFromRotationMatrix(m4.makeBasis(x, up, z)).multiply(q.setFromAxisAngle(V(1, 0, 0), -tilt)); this.u.uTime!.value = time;
    this.spin += dt * 38; ROTOR.forEach(([rx, rz], i) => this.fans.setMatrixAt(i, m4.compose(V(rx, 0.06, rz), q.setFromAxisAngle(UP, (i & 1 ? 1 : -1) * this.spin + i), ONE))); this.fans.instanceMatrix.needsUpdate = true;
    this.lines.forEach((l, i) => { if (hooks) l.show(V(Math.sign(i & 1 ? 1 : -1) * 0.2, -0.62, i < 2 ? -0.2 : 0.2).applyQuaternion(this.root.quaternion).add(pos), hooks[i]!, 0.02); else l.hide(); });
    const eye = clamp(0.36 / Math.max(this.world.pipe.exposure, 0.05), 0.2, 1.4), on = time % 1.1 < 0.12 ? 1 : 0.05, G = this.glints; G.n = 0; G.add(0, -0.08, -1.1, 0.9, 0.8 * eye, 1.1 * eye, 1.3 * eye); G.add(0, 0.6, 0, 1.3, 2.4 * on * eye, 0.5 * on * eye, 0.05 * eye); G.flush();
    this.glints.mesh.position.copy(pos); this.glints.mesh.quaternion.copy(this.root.quaternion);
  }
  hide() { this.root.visible = this.glints.mesh.visible = false; for (const l of this.lines) l.hide(); }
  dispose() { for (const l of this.lines) l.dispose(); this.body.group.remove(this.root); this.world.fx.remove(this.fx); this.glints.dispose(); this.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); this.fans.dispose(); for (const m of this.mats) m.dispose(); }
}
const ROTOR = [[-1.3, -1.05], [1.3, -1.05], [-1.3, 1.05], [1.3, 1.05]] as const;

/** Survey poles in pairs with a lamp on each, and the beacon they belong to. Lit by which one is next. */
export class GatePoles {
  private poles: THREE.InstancedMesh; private lamps: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private post: THREE.Mesh; private mat: THREE.MeshStandardMaterial; private glints: Glints; private fx: FxFollow; private at: V3[] = []; private o = V(); private u;
  /** `gates` are the feet of the left and the right pole of each, `post` the foot of the beacon. */
  constructor(private world: World, private body: PlanetBody, gates: readonly { l: V3; r: V3 }[], post: V3, face: V3) {
    this.u = hullUniforms(world.tex.detail, COLONY, null); this.mat = openMaterial(body.lit, this.u, { value: new THREE.Vector4(...body.def.palette.low, 0.3) });
    const k = new Kit(); k.fine = 3; k.mat(DARK, K.metal).lathe([[0, 0.06], [0.3, 0.04], [0.32, -0.6], [0, -0.6]], 14); k.mat(STEEL, K.metal, 1).rod([0, 0, 0], [0, 4.2, 0], 0.05, 10, 0.036);
    for (let i = 0; i < 3; i++) { const t = (i / 3) * TAU + 0.4; k.mat(STEEL).rod([Math.cos(t) * 0.75, -0.25, Math.sin(t) * 0.75], [0, 1.15, 0], 0.024, 6); }
    k.mat(GOLD, K.hull, 1); k.rod([0, 2.6, 0], [0, 3.1, 0], 0.075, 12); k.mat(CREAM, K.hull, 2); k.rod([0, 3.1, 0], [0, 3.6, 0], 0.075, 12); k.mat(DARK).lathe([[0.05, 4.1], [0.16, 4.14], [0.16, 4.2], [0.05, 4.2]], 14); k.lathe([[0.13, 4.56], [0.17, 4.56], [0.06, 4.7], [0, 4.72]], 14);
    for (let i = 0; i < 4; i++) { const t = (i / 4) * TAU; k.rod([Math.cos(t) * 0.135, 4.18, Math.sin(t) * 0.135], [Math.cos(t) * 0.135, 4.58, Math.sin(t) * 0.135], 0.012, 5); }
    const p = new Kit(); p.fine = 3; p.mat(DARK, K.metal).lathe([[0, 0.16], [0.6, 0.12], [0.72, -0.1], [0.72, -0.8], [0, -0.8]], 20, { crease: 0.5 }); p.mat(CREAM, K.hull, 4).lathe([[0.4, 0.12], [0.34, 1.1], [0.26, 1.28], [0, 1.32]], 6, { crease: 0.3 }); p.mat(GOLD).lathe([[0.37, 0.72], [0.385, 0.74], [0.375, 0.84], [0.355, 0.84]], 6);
    p.glow([0.4, 0.9, 1], 1.4); p.at(0, 0.98, -0.31, () => p.quad([-0.13, -0.1, 0], [0.13, -0.1, 0], [0.12, 0.1, 0.02], [-0.12, 0.1, 0.02])); p.mat(STEEL, K.metal).rod([0, 1.3, 0], [0, 3.4, 0], 0.035, 8); for (const s of [-1, 1]) { p.mat(CREAM, K.hull, 6); p.at(s * 0.42, 2.2, 0, () => p.box(0, 0, 0, 0.62, 0.42, 0.03, 0.008), 0, -0.5); p.mat(STEEL); p.rod([0, 2.35, 0], [s * 0.2, 2.35, 0], 0.02, 6); }
    this.o.copy(post); const place = (at: V3, f: V3) => { const up = V().copy(at).normalize(), z = V().copy(f).negate(); z.addScaledVector(up, -z.dot(up)).normalize(); return new THREE.Matrix4().compose(V().copy(at).sub(this.o), new THREE.Quaternion().setFromRotationMatrix(m4.makeBasis(V().crossVectors(up, z), up, z)), ONE); };
    const feet = gates.flatMap((g) => [g.l, g.r]); this.poles = new THREE.InstancedMesh(whole(k), this.mat, feet.length); this.lamps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.1, 0.32, 12), new THREE.MeshBasicMaterial(), feet.length + 1);
    feet.forEach((f, i) => { const M = place(f, face); this.poles.setMatrixAt(i, M); this.lamps.setMatrixAt(i, M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 4.37, 0))); this.at.push(V().copy(f).addScaledVector(V().copy(f).normalize(), 4.37)); });
    const M = place(post, face); this.post = new THREE.Mesh(whole(p), this.mat); M.decompose(this.post.position, this.post.quaternion, this.post.scale); this.post.position.add(this.o); this.lamps.setMatrixAt(feet.length, M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 3.5, 0))); this.at.push(V().copy(post).addScaledVector(V().copy(post).normalize(), 3.5));
    for (const x of [this.poles, this.lamps]) { x.position.copy(this.o); x.frustumCulled = false; } this.poles.castShadow = this.poles.receiveShadow = this.post.castShadow = this.post.receiveShadow = true;
    this.glints = new Glints(feet.length + 1, world.pipe.depthUniforms, this.u.uTime!); this.fx = new FxFollow(body.group); this.fx.add(this.glints.mesh); world.fx.add(this.fx); body.group.add(this.poles, this.lamps, this.post);
  }
  /** `next` is the gate to go for, or -1 when nobody is racing; `done` those already behind. */
  show(time: number, next: number) {
    const eye = clamp(0.36 / Math.max(this.world.pipe.exposure, 0.05), 0.2, 1.4), n = this.at.length - 1, G = this.glints; G.n = 0; this.u.uTime!.value = time;
    this.at.forEach((p, i) => {
      const g = i >> 1, post = i === n, beat = 0.75 + 0.25 * Math.sin(time * 7), k = post ? (next < 0 ? 0.5 + 0.5 * Math.sin(time * 2) : 0.2) : next < 0 ? 0.12 : g === next ? beat : g > next ? 0.22 : 0.03, hot = !post && g === next;
      const r = post ? 0.35 : hot ? 1 : next >= 0 && g < next ? 0.1 : 1, gr = post ? 0.85 : hot ? 0.55 : next >= 0 && g < next ? 0.9 : 0.75, bl = post ? 1 : hot ? 0.1 : next >= 0 && g < next ? 0.4 : 0.45;
      this.lamps.setColorAt(i, col.setRGB(r, gr, bl).multiplyScalar((0.12 + 9 * k) * eye)); a.copy(p).sub(this.o); G.add(a.x, a.y, a.z, hot ? 3.2 : 1.2, r * k * 2 * eye, gr * k * 2 * eye, bl * k * 2 * eye);
    });
    this.lamps.instanceColor!.needsUpdate = true; G.flush(); this.glints.mesh.position.copy(this.o);
  }
  dispose() { this.body.group.remove(this.poles, this.lamps, this.post); this.world.fx.remove(this.fx); this.glints.dispose(); for (const m of [this.poles, this.lamps, this.post]) m.geometry.dispose(); this.poles.dispose(); this.lamps.dispose(); this.lamps.material.dispose(); this.mat.dispose(); }
}
const col = new THREE.Color();
export { Puff };
