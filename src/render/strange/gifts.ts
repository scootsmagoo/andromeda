import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TAU, clamp, smoothstep } from '../../core/math';
import { Rng } from '../../core/rng';
import { patchLit, type LitUniforms } from '../lit';
import type { World } from '../world';

/** What the nine powers look like, less the animal, who has a file to itself. Everything here is made for one use and thrown away after it. */
type V3 = THREE.Vector3;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Something in the world: a solid part that is lit like everything else and a part that is only light. Its place is given afresh each frame, system space, once the camera has settled. */
export class Prop {
  readonly solid = new THREE.Group(); readonly glow = new THREE.Group();
  protected bin: { dispose(): void }[] = [];
  constructor(protected world: World) { this.solid.visible = this.glow.visible = false; world.scene.add(this.solid); world.fx.add(this.glow); }
  keep<T extends { dispose(): void }>(x: T): T { this.bin.push(x); return x; }
  show(pos: V3, quat: THREE.Quaternion, size = 1) {
    for (const g of [this.solid, this.glow]) { g.visible = size > 0; g.position.copy(pos).sub(this.world.camPos); g.quaternion.copy(quat); g.scale.setScalar(Math.max(size, 1e-4)); }
  }
  hide() { this.solid.visible = this.glow.visible = false; }
  dispose() { this.solid.removeFromParent(); this.glow.removeFromParent(); for (const b of this.bin) b.dispose(); this.bin.length = 0; }
}
/** A material that is nothing but light. `frag` sets `vec3 c`; it may use vP and vN (own axes), vU, `rim` (0 face on to 1 at the edge) and uT. */
export function glowMat(frag: string, u: Record<string, THREE.IUniform> = {}, o: { through?: boolean; side?: THREE.Side; vert?: string; pars?: string } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uK: { value: 1 }, uC: { value: new THREE.Color(1, 1, 1) }, ...u }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: !o.through, side: o.side ?? THREE.DoubleSide,
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vE; varying vec2 vU;\n#include <common>\n#include <logdepthbuf_pars_vertex>\nvoid main() { vP = position; vU = uv; vec4 p = vec4(position, 1.0); vec3 n = normal;\n#ifdef USE_INSTANCING\n p = instanceMatrix * p; n = mat3(instanceMatrix) * n;\n#endif\n ${o.vert ?? ''} vec4 mv = modelViewMatrix * p; vN = normalMatrix * n; vE = -mv.xyz; gl_Position = projectionMatrix * mv;\n#include <logdepthbuf_vertex>\n}`,
    fragmentShader: `uniform float uT; uniform float uK; uniform vec3 uC; varying vec3 vP; varying vec3 vN; varying vec3 vE; varying vec2 vU;\n#include <common>\n#include <logdepthbuf_pars_fragment>\n${o.pars ?? ''}\nvoid main() {\n#include <logdepthbuf_fragment>\n float rim = 1.0 - clamp(abs(dot(vN, vE)) / max(length(vN) * length(vE), 1e-5), 0.0, 1.0); vec3 c = vec3(0.0); ${frag}\n gl_FragColor = vec4(max(c * uK, vec3(0.0)), 1.0); }`,
  });
}
export const matt = (lit: LitUniforms, o: THREE.MeshStandardMaterialParameters) => patchLit(new THREE.MeshStandardMaterial({ roughness: 0.85, ...o }), lit, { key: 'gift' });
/** Paints a geometry one colour, for merging. */
export function dye(g: THREE.BufferGeometry, r: number, gr: number, b: number) { const q = g.index ? g.toNonIndexed() : g, n = q.getAttribute('position').count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = r; a[i * 3 + 1] = gr; a[i * 3 + 2] = b; } q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q; }

// ---- A ring of something, going out: the fork, the yawn

export type WaveKind = 'song' | 'yawn' | 'pinch';
const WAVES: Record<WaveKind, string> = {
  // Standing waves, as sand makes on a plate.
  song: 'float a = acos(clamp(vP.y, -1.0, 1.0)); float w = abs(sin(a * 16.0 - uT * 11.0)), s = abs(sin(atan(vP.z, vP.x + 1e-5) * 9.0 + a * 3.0)); float r5 = rim * rim * rim; c = uC * (r5 * 1.7 + smoothstep(0.86, 1.0, w) * (0.16 + 0.5 * r5) + smoothstep(0.93, 1.0, s) * r5 * 0.5);',
  yawn: 'float q = 0.5 + 0.5 * sin(vP.y * 7.0 + sin(vP.x * 5.0 + uT) * 1.2 + sin(vP.z * 4.0 - uT * 0.8) * 1.3 - uT * 2.0); float r3 = rim * rim; c = mix(uC, vec3(1.0, 0.72, 0.5), q * 0.5) * (r3 * r3 * 1.1 + 0.09 * q * r3 + 0.02);',
  pinch: 'float w = smoothstep(0.7, 1.0, abs(sin(vP.y * 26.0))); c = uC * (rim * rim * rim * 1.6 + w * rim * 0.4);',
};
export class Wave extends Prop {
  private mat: THREE.ShaderMaterial;
  constructor(world: World, kind: WaveKind, css: string) {
    super(world); this.mat = this.keep(glowMat(WAVES[kind], { uC: { value: new THREE.Color(css) } }));
    const m = new THREE.Mesh(this.keep(new THREE.SphereGeometry(1, 72, 48)), this.mat); m.frustumCulled = false; this.glow.add(m);
  }
  set(k: number, time: number) { this.mat.uniforms.uK!.value = k; this.mat.uniforms.uT!.value = time % 1000; }
}

// ---- The seed

const oct = (s: Rng) => Array.from({ length: 22 }, (_, i) => ({ d: V(s.gauss(), s.gauss(), s.gauss()).normalize().multiplyScalar(1.7 * 1.17 ** i), p: s.range(0, TAU), a: 0.62 / 1.13 ** i }));
/** A planet about as big as a shed. It has one house, one tree of note, weather, and no idea. */
export class SeedWorld extends Prop {
  private ball = new THREE.Group(); private clouds!: THREE.InstancedMesh; private halo: THREE.ShaderMaterial; private rocks!: THREE.InstancedMesh; private tilt = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 0.4);
  constructor(world: World, lit: LitUniforms, seed: number) {
    super(world);
    const r = new Rng(seed), O = oct(r), tall = (d: V3) => { let h = 0; for (const o of O) h += Math.sin(d.dot(o.d) + o.p) * o.a; return h * 0.42; }, geo = this.keep(new THREE.SphereGeometry(1, 96, 64)), P = geo.getAttribute('position') as THREE.BufferAttribute, C = new Float32Array(P.count * 3), d = V();
    const ground = (h: number, lat: number): [number, number, number] => (lat > 0.86 + h * 0.1 ? [0.86, 0.9, 0.95] : h < 0 ? [0.03 + 0.07 * Math.exp(h * 9), 0.2 + 0.36 * Math.exp(h * 9), 0.46 + 0.2 * Math.exp(h * 9)] : h < 0.035 ? [0.74, 0.62, 0.36] : h < 0.42 ? [0.13 + h * 0.25, 0.4 - h * 0.16, 0.07] : h < 0.62 ? [0.32, 0.27, 0.22] : [0.92, 0.94, 0.97]);
    const lift = (h: number) => 1 + (h > 0 ? 0.03 + 0.17 * h * h + 0.03 * h : 0);
    for (let i = 0; i < P.count; i++) { d.fromBufferAttribute(P, i).normalize(); const h = tall(d), c = ground(h, Math.abs(d.y) + 0.03 * Math.sin(d.x * 19) * Math.cos(d.z * 17)); C.set(c, i * 3); d.multiplyScalar(lift(h)); P.setXYZ(i, d.x, d.y, d.z); }
    geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.computeVertexNormals();
    // The seam, so that it does not show.
    const N = geo.getAttribute('normal') as THREE.BufferAttribute; for (let j = 0; j <= 64; j++) { const a = j * 97, b = a + 96; d.fromBufferAttribute(N, a).add(V().fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, d.x, d.y, d.z); N.setXYZ(b, d.x, d.y, d.z); }
    this.ball.add(new THREE.Mesh(geo, this.keep(matt(lit, { vertexColors: true, roughness: 0.6, emissive: 0x1a2c3c, emissiveIntensity: 0.55 }))));
    // Trees, one house, one light.
    const parts: THREE.BufferGeometry[] = [], put = (g: THREE.BufferGeometry, at: V3, s: number, turn = 0) => { const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V().copy(at).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turn)); g.applyMatrix4(new THREE.Matrix4().compose(at, q, V(s, s, s))); parts.push(g); };
    let n = 0; for (let i = 0; i < 900 && n < 78; i++) { d.set(r.gauss(), r.gauss(), r.gauss()).normalize(); const h = tall(d); if (h < 0.07 || h > 0.44 || Math.abs(d.y) > 0.8) continue; n++; const at = V().copy(d).multiplyScalar(lift(h) - 0.004), s = r.range(0.035, 0.07); put(dye(new THREE.CylinderGeometry(0.12, 0.16, 0.7, 5).translate(0, 0.3, 0), 0.2, 0.11, 0.05), at, s); put(dye(r.chance(0.6) ? new THREE.ConeGeometry(0.55, 1.7, 7).translate(0, 1.3, 0) : new THREE.IcosahedronGeometry(0.62, 1).translate(0, 1.15, 0), r.range(0.05, 0.12), r.range(0.24, 0.38), 0.06), at, s); }
    let home = V(0, 1, 0.3).normalize(), best = 9; for (let i = 0; i < 400; i++) { d.set(r.gauss(), r.range(0, 0.7), r.gauss()).normalize(); const h = Math.abs(tall(d) - 0.12); if (h < best) { best = h; home = d.clone(); } }
    const at = home.clone().multiplyScalar(lift(tall(home)) - 0.006), s = 0.085, lamp: THREE.BufferGeometry[] = [];
    put(dye(new THREE.BoxGeometry(1, 0.7, 0.8).translate(0, 0.35, 0), 0.86, 0.8, 0.68), at, s); put(dye(new THREE.CylinderGeometry(0.02, 0.78, 0.55, 4).rotateY(Math.PI / 4).translate(0, 0.96, 0), 0.55, 0.13, 0.07), at, s); put(dye(new THREE.BoxGeometry(0.16, 0.5, 0.16).translate(0.28, 1.1, 0), 0.4, 0.2, 0.15), at, s);
    const main = parts.splice(0); for (const x of [-0.25, 0.25]) put(new THREE.BoxGeometry(0.2, 0.22, 0.02).translate(x, 0.4, 0.41), at, s); lamp.push(...parts.splice(0));
    this.ball.add(new THREE.Mesh(this.keep(mergeGeometries(main.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; }))!), this.keep(matt(lit, { vertexColors: true }))));
    this.ball.add(new THREE.Mesh(this.keep(mergeGeometries(lamp)!), this.keep(matt(lit, { color: 0x201408, emissive: 0xffb45a, emissiveIntensity: 3 }))));
    // Weather, on its own errands.
    const puff = this.keep(new THREE.IcosahedronGeometry(1, 2)), M = new THREE.Matrix4(); this.clouds = new THREE.InstancedMesh(puff, this.keep(matt(lit, { color: 0xffffff, roughness: 1, emissive: 0x3a4048, emissiveIntensity: 0.35 })), 60);
    for (let i = 0, k = 0; i < 12; i++) { const c = V(r.gauss(), r.range(-0.7, 0.7), r.gauss()).normalize(); for (let j = 0; j < 5; j++, k++) { d.copy(c).add(V(r.range(-0.14, 0.14), r.range(-0.05, 0.05), r.range(-0.14, 0.14))).normalize(); M.compose(V().copy(d).multiplyScalar(1.29 + r.range(0, 0.02)), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), V(r.range(0.06, 0.13), r.range(0.025, 0.045), r.range(0.06, 0.13))); this.clouds.setMatrixAt(k, M); } }
    this.solid.add(this.ball, this.clouds);
    // Stones that came with the ground it was thrown at.
    this.rocks = new THREE.InstancedMesh(this.keep(new THREE.IcosahedronGeometry(1, 0)), this.keep(matt(lit, { color: 0x6d6258, flatShading: true })), 70); const col = new THREE.Color();
    for (let i = 0; i < 70; i++) { const a = r.range(0, TAU), q = 1.62 + r.range(0, 0.62); M.compose(V(Math.cos(a) * q, r.range(-0.035, 0.035), Math.sin(a) * q), new THREE.Quaternion().setFromEuler(new THREE.Euler(r.range(0, 6), r.range(0, 6), 0)), V(1, r.range(0.5, 1), 0.8).multiplyScalar(r.range(0.012, 0.05))); this.rocks.setMatrixAt(i, M); this.rocks.setColorAt(i, col.setScalar(r.range(0.6, 1.4))); }
    this.rocks.quaternion.copy(this.tilt); this.solid.add(this.rocks);
    this.halo = this.keep(glowMat('float e = rim * rim * rim; c = uC * e * smoothstep(1.0, 0.72, rim) * 1.5;', { uC: { value: new THREE.Color(0.35, 0.75, 1) } }, { side: THREE.FrontSide })); const sky = new THREE.Mesh(this.keep(new THREE.SphereGeometry(1.42, 48, 32)), this.halo);
    const orbit = this.keep(glowMat('float a = atan(vP.z, vP.x + 1e-5), l = length(vP.xz); float f = fract((a / 6.2832) * 3.0 + uT * 0.5); c = uC * smoothstep(0.75, 1.0, f) * smoothstep(0.05, 0.0, abs(l - 1.95 - 0.06 * sin(a * 2.0))) * 1.2;', { uC: { value: new THREE.Color(0.75, 1, 0.55) } })), ring = new THREE.Mesh(this.keep(new THREE.RingGeometry(1.7, 2.2, 90, 1).rotateX(Math.PI / 2)), orbit); ring.quaternion.copy(this.tilt); this.orbit = orbit;
    this.glow.add(sky, ring); for (const m of [this.clouds, this.rocks, sky, ring]) m.frustumCulled = false;
  }
  private orbit: THREE.ShaderMaterial;
  turnBy(time: number, k: number) { this.ball.rotation.y = time * 0.5; this.clouds.rotation.y = time * 0.72; this.rocks.quaternion.copy(this.tilt).multiply(q0.setFromAxisAngle(UP, -time * 0.9)); this.halo.uniforms.uK!.value = k; this.orbit.uniforms.uK!.value = k; this.orbit.uniforms.uT!.value = time % 1000; }
}
const q0 = new THREE.Quaternion(), UP = V(0, 1, 0), m0 = new THREE.Matrix4(), a0 = V(), b0 = V();
/** On its way there: a winged seed, with a light in it. */
export class Pip extends Prop {
  constructor(world: World, lit: LitUniforms) { super(world); this.solid.add(new THREE.Mesh(this.keep(new THREE.SphereGeometry(0.11, 14, 10).scale(1, 1.35, 1)), this.keep(matt(lit, { color: 0x5b3a18, emissive: 0x9cff6a, emissiveIntensity: 0.7 })))); const m = new THREE.Mesh(this.keep(new THREE.SphereGeometry(0.42, 16, 12)), this.keep(glowMat('float f = 1.0 - rim; c = uC * f * f * f * 0.9;', { uC: { value: new THREE.Color('#a8f08a') } }, { side: THREE.FrontSide }))); this.glow.add(m); }
}

// ---- The plumb bob

export class Bob extends Prop {
  private cord: THREE.Mesh; private ring: THREE.Mesh; private rm: THREE.ShaderMaterial; private bob = new THREE.Group();
  constructor(world: World, lit: LitUniforms) {
    super(world); const brass = this.keep(matt(lit, { color: 0xc98a2e, metalness: 0.75, roughness: 0.28, emissive: 0x5a3208, emissiveIntensity: 0.6 }));
    const g = this.keep(new THREE.LatheGeometry([[0.001, 0], [0.012, 0.05], [0.11, 0.27], [0.125, 0.33], [0.11, 0.37], [0.05, 0.4], [0.05, 0.44], [0.07, 0.455], [0.05, 0.47], [0.02, 0.48], [0.001, 0.48]].map(([x, y]) => new THREE.Vector2(x, y)), 28)); this.bob.add(new THREE.Mesh(g, brass)); this.solid.add(this.bob);
    this.cord = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(0.012, 0.012, 1, 6, 1, true).translate(0, 0.5, 0)), this.keep(glowMat('c = uC * (0.35 + 0.65 * smoothstep(0.8, 1.0, sin(vP.y * 40.0 - uT * 30.0)));', { uC: { value: new THREE.Color(1.1, 0.78, 0.4) } }))); this.cord.frustumCulled = false; this.glow.add(this.cord);
    this.rm = this.keep(glowMat('float l = length(vP.xz); c = uC * (smoothstep(0.08, 0.0, abs(l - 0.8)) + 0.5 * smoothstep(0.05, 0.0, abs(l - 0.45)) + 0.12 * smoothstep(1.0, 0.0, l));', { uC: { value: new THREE.Color('#d9b8ff') } })); this.ring = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2)), this.rm); this.glow.add(this.ring);
  }
  /** From the hand to where it hangs, both system space, with the way it pulls. */
  aim(hand: V3, to: V3, down: V3, k: number, time: number) {
    this.show(to, q0.setFromUnitVectors(UP, a0.copy(down).negate().normalize())); const l = b0.copy(hand).sub(to).length(); this.bob.position.set(0, 0.03, 0);
    this.cord.position.set(0, 0.48, 0); this.cord.quaternion.setFromUnitVectors(UP, b0.normalize().applyQuaternion(q0.clone().invert())); this.cord.scale.set(1, Math.max(0.1, l - 0.4), 1);
    this.rm.uniforms.uK!.value = k; this.ring.position.y = 0.04; this.ring.scale.setScalar(1.6 - 0.7 * k); ((this.cord.material as THREE.ShaderMaterial).uniforms.uT!).value = time % 1000;
  }
}

// ---- Seen through walls

const figure = () => mergeGeometries([new THREE.SphereGeometry(0.135, 14, 10).translate(0, 1.6, 0), new THREE.CapsuleGeometry(0.2, 0.42, 5, 12).translate(0, 1.13, 0), new THREE.CapsuleGeometry(0.085, 0.62, 4, 8).translate(0.11, 0.42, 0), new THREE.CapsuleGeometry(0.085, 0.62, 4, 8).translate(-0.11, 0.42, 0), new THREE.CapsuleGeometry(0.06, 0.48, 4, 8).translate(0.285, 1.05, 0), new THREE.CapsuleGeometry(0.06, 0.48, 4, 8).translate(-0.285, 1.05, 0)])!;
export class Through extends Prop {
  private folk: THREE.InstancedMesh; private mat: THREE.ShaderMaterial; private col = new THREE.Color();
  constructor(world: World, max = 48) {
    super(world); this.mat = this.keep(glowMat('float s = 0.75 + 0.25 * sin(vP.y * 60.0 - uT * 9.0); c = vI * (rim * rim * 1.1 + 0.16) * s;', {}, { through: true, side: THREE.FrontSide, pars: 'varying vec3 vI;', vert: 'vI = instanceColor;' }));
    this.mat.vertexShader = `varying vec3 vI; ${this.mat.vertexShader}`; this.folk = new THREE.InstancedMesh(this.keep(figure()), this.mat, max); this.folk.setColorAt(0, this.col); this.folk.frustumCulled = false; this.folk.count = 0; this.glow.add(this.folk); this.keep({ dispose: () => this.folk.dispose() });
  }
  begin(k: number, time: number) { this.folk.count = 0; this.mat.uniforms.uK!.value = k; this.mat.uniforms.uT!.value = time % 1000; this.glow.visible = true; this.glow.position.set(0, 0, 0); }
  /** Feet, system space. */
  add(p: V3, quat: THREE.Quaternion, size: number, css: string) { const i = this.folk.count; if (i >= this.folk.instanceMatrix.count) return; this.folk.setMatrixAt(i, m0.compose(a0.copy(p).sub(this.world.camPos), quat, b0.setScalar(size))); this.folk.setColorAt(i, this.col.set(css)); this.folk.count = i + 1; this.folk.instanceMatrix.needsUpdate = true; this.folk.instanceColor!.needsUpdate = true; }
}

// ---- Asleep

export class Zeds extends Prop {
  private mesh: THREE.InstancedMesh; private n = 0;
  constructor(world: World, private max = 90) {
    super(world); const bar = (x: number, y: number, w: number, r: number) => new THREE.BoxGeometry(w, 0.05, 0.03).rotateZ(r).translate(x, y, 0);
    this.mesh = new THREE.InstancedMesh(this.keep(mergeGeometries([bar(0, 0.13, 0.26, 0), bar(0, -0.13, 0.26, 0), bar(0, 0, 0.33, 0.83)])!), this.keep(glowMat('c = uC * (0.8 + 0.5 * rim);', { uC: { value: new THREE.Color(0.62, 0.72, 1.25) } })), max); this.mesh.frustumCulled = false; this.mesh.count = 0; this.glow.add(this.mesh); this.keep({ dispose: () => this.mesh.dispose() });
  }
  begin() { this.n = 0; this.glow.visible = true; this.glow.position.set(0, 0, 0); this.mesh.count = 0; }
  /** Three of them going up from a head, system space. */
  over(head: V3, up: V3, time: number, seed: number, size = 1) {
    for (let j = 0; j < 3 && this.n < this.max; j++) { const f = (time * 0.33 + (seed % 100) * 0.137 + j / 3) % 1, k = smoothstep(0, 0.2, f) * smoothstep(1, 0.7, f) * (0.35 + 0.75 * f) * size; a0.copy(head).addScaledVector(up, (0.15 + f * 1.25) * size).sub(this.world.camPos); b0.set(1, 0, 0).applyQuaternion(this.world.camera.quaternion); a0.addScaledVector(b0, (0.12 + 0.18 * f + 0.09 * Math.sin(f * 9 + seed)) * size); this.mesh.setMatrixAt(this.n++, m0.compose(a0, this.world.camera.quaternion, b0.setScalar(k))); }
    this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---- The mirror

/** A looking glass that stands up out of nothing, and goes in a great many pieces. */
export class Glass extends Prop {
  private pane: THREE.Mesh; private pm: THREE.ShaderMaterial; private bits: THREE.InstancedMesh; private fly: { p: V3; v: V3; q: THREE.Quaternion; w: V3; s: number }[] = [];
  constructor(world: World, private wide: number, private tall: number) {
    super(world); this.pm = this.keep(glowMat('vec2 q = vU * 2.0 - 1.0; float e = max(abs(q.x), abs(q.y)); float s = sin((vU.x + vU.y * 0.6) * 14.0 - uT * 5.0); c = uC * (smoothstep(0.93, 1.0, e) * 1.6 + 0.1 + 0.16 * smoothstep(0.75, 1.0, s) + 0.05 * sin(vU.y * 60.0 + uT * 14.0));', { uC: { value: new THREE.Color('#c9f5ee') } }));
    this.pane = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(wide, tall)), this.pm); this.glow.add(this.pane);
    this.bits = new THREE.InstancedMesh(this.keep(new THREE.CircleGeometry(1, 3)), this.keep(glowMat('c = uC * (0.25 + 0.9 * rim * rim);', { uC: { value: new THREE.Color('#c9f5ee') } })), 110); this.bits.frustumCulled = false; this.bits.count = 0; this.glow.add(this.bits); this.keep({ dispose: () => this.bits.dispose() });
  }
  /** `k` 0 to 1: how much of it has come up. */
  stand(k: number, time: number) { this.pane.visible = k > 0; this.pane.scale.set(1, Math.max(k, 0.01), 1); this.pane.position.y = this.tall * 0.5 * k; this.pm.uniforms.uT!.value = time % 1000; this.bits.count = 0; }
  shatter() { this.pane.visible = false; const r = () => Math.random() - 0.5, z = Math.max(this.wide, this.tall); this.fly = Array.from({ length: 110 }, () => ({ p: V(r() * this.wide, (r() + 0.5) * this.tall, 0), v: V(r() * 1.6, r() * 1.3 + 0.7, r() * 2.6).multiplyScalar(z * 0.75), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)), w: V(r(), r(), r()).normalize(), s: z * (0.012 + 0.05 * Math.random() ** 2) })); }
  /** `t` seconds since it went; `g` how hard they fall. */
  scatter(dt: number, t: number, g: number) { const fade = smoothstep(1.5, 0.7, t); this.bits.count = fade > 0 ? this.fly.length : 0; this.fly.forEach((b, i) => { b.v.y -= g * dt; b.v.multiplyScalar(Math.exp(-dt * 0.8)); b.p.addScaledVector(b.v, dt); b.q.premultiply(q0.setFromAxisAngle(b.w, dt * 7)); this.bits.setMatrixAt(i, m0.compose(b.p, b.q, b0.setScalar(b.s * fade))); }); this.bits.instanceMatrix.needsUpdate = true; }
}

// ---- The staff door

/** A door with nothing round it. The number on the plate is the number of the place. */
export class Door extends Prop {
  private leaf = new THREE.Group(); private hole: THREE.ShaderMaterial; private spill: THREE.ShaderMaterial;
  constructor(world: World, lit: LitUniforms, css: string, number: number) {
    super(world); const W = 1.06, H = 2.16, D = 0.16, paint = dyeSet(css), box = (w: number, h: number, d: number, x: number, y: number, z: number, c: readonly [number, number, number]) => dye(new THREE.BoxGeometry(w, h, d).translate(x, y, z), ...c), wood = [0.16, 0.085, 0.045] as const, pale = [0.26, 0.15, 0.08] as const;
    const frame = [box(0.13, H + 0.13, D, -W / 2 - 0.065, (H + 0.13) / 2, 0, wood), box(0.13, H + 0.13, D, W / 2 + 0.065, (H + 0.13) / 2, 0, wood), box(W + 0.26, 0.13, D, 0, H + 0.065, 0, wood), box(W + 0.42, 0.07, D + 0.08, 0, H + 0.165, 0, pale), box(W + 0.3, 0.05, D + 0.12, 0, -0.005, 0, pale)];
    this.solid.add(new THREE.Mesh(this.keep(join(frame)), this.keep(matt(lit, { vertexColors: true, roughness: 0.5 }))));
    // The leaf: four panels, a brass plate and a knob, hung on the left.
    const P = paint, dark = P.map((x) => x * 0.6) as unknown as readonly [number, number, number], leaf = [box(W - 0.02, H - 0.02, 0.05, W / 2, H / 2, 0, P)]; for (const x of [0.3, W - 0.3]) for (const [y, h] of [[0.55, 0.72], [1.5, 0.86]] as const) for (const z of [0.028, -0.028]) leaf.push(box(0.34, h, 0.012, x, y, z, dark), box(0.27, h - 0.08, 0.014, x, y, z * 1.25, P));
    this.leaf.add(new THREE.Mesh(this.keep(join(leaf)), this.keep(matt(lit, { vertexColors: true, roughness: 0.42 }))));
    const brass = [new THREE.SphereGeometry(0.045, 14, 10).translate(W - 0.1, 1.02, 0.085), new THREE.CylinderGeometry(0.02, 0.02, 0.19, 8).rotateX(Math.PI / 2).translate(W - 0.1, 1.02, 0), new THREE.SphereGeometry(0.045, 14, 10).translate(W - 0.1, 1.02, -0.085), new THREE.BoxGeometry(0.075, 0.24, 0.062).translate(W - 0.1, 1.02, 0), ...digit(number, W / 2, 1.79, 0.035), ...digit(number, W / 2, 1.79, -0.035)].map((g) => (g.index ? g.toNonIndexed() : g));
    this.leaf.add(new THREE.Mesh(this.keep(mergeGeometries(brass)!), this.keep(matt(lit, { color: 0xd9a441, metalness: 0.8, roughness: 0.25, emissive: 0x4a2c08, emissiveIntensity: 0.7 })))); this.leaf.position.set(-W / 2, 0, D * 0.3); this.solid.add(this.leaf);
    const u = { uC: { value: new THREE.Color(css) } }, back = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(W, H).translate(0, H / 2, -0.02)), this.keep(new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide }))); this.solid.add(back);
    // Where it goes: a long way, by the look of it.
    this.hole = this.keep(glowMat('vec2 q = (vU - vec2(0.5, 0.52)) * vec2(1.0, 2.04); float l = length(q) + 0.02, a = atan(q.y, q.x + 1e-5); float z = 0.32 / l + uT * 0.7; float arms = 0.5 + 0.5 * sin(a * 3.0 + z * 2.4); float rings = smoothstep(0.55, 1.0, sin(z * 9.0)); vec2 g = fract(vec2(a * 3.8197, z * 3.0)) - 0.5; float st = smoothstep(0.1, 0.0, length(g)) * step(0.6, fract(sin(dot(floor(vec2(a * 3.8197, z * 3.0)), vec2(12.99, 78.2))) * 43758.5)); c = mix(uC, vec3(1.0), 0.25) * (arms * 0.32 + rings * 0.12) * smoothstep(0.0, 0.5, l) + vec3(1.0, 0.95, 0.85) * (st * 0.9 + smoothstep(0.24, 0.0, l) * 1.6);', u, { side: THREE.DoubleSide }));
    this.glow.add(new THREE.Mesh(this.keep(new THREE.PlaneGeometry(W, H).translate(0, H / 2, 0)), this.hole));
    this.spill = this.keep(glowMat('float f = 1.0 - vU.y; c = uC * f * f * 0.5 * smoothstep(0.0, 0.3, vU.x) * smoothstep(1.0, 0.7, vU.x);', u)); const s = new THREE.PlaneGeometry(1, 1, 1, 1), sp = s.getAttribute('position') as THREE.BufferAttribute; sp.setXYZ(0, -W * 1.2, 0.015, 2.9); sp.setXYZ(1, W * 1.2, 0.015, 2.9); sp.setXYZ(2, -W / 2, 0.015, 0.05); sp.setXYZ(3, W / 2, 0.015, 0.05); const uv = s.getAttribute('uv') as THREE.BufferAttribute; uv.setXY(0, 0, 1); uv.setXY(1, 1, 1); uv.setXY(2, 0, 0); uv.setXY(3, 1, 0); this.glow.add(new THREE.Mesh(this.keep(s), this.spill));
    for (const g of [this.solid, this.glow]) g.traverse((o) => { o.frustumCulled = false; });
  }
  /** `open` 0 to 1. */
  swing(open: number, time: number) { this.leaf.rotation.y = -1.95 * open; this.hole.uniforms.uK!.value = clamp(open * 1.6, 0, 1); this.hole.uniforms.uT!.value = time % 1000; this.spill.uniforms.uK!.value = open; }
}
const dyeSet = (css: string): readonly [number, number, number] => { const c = new THREE.Color(css), h = { h: 0, s: 0, l: 0 }; c.getHSL(h); c.setHSL(h.h, Math.min(0.6, h.s), 0.16); return [c.r, c.g, c.b]; };
const join = (l: THREE.BufferGeometry[]) => { for (const g of l) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return mergeGeometries(l)!; };
/** Seven strokes will do for any number. */
function digit(n: number, x: number, y: number, z: number): THREE.BufferGeometry[] {
  const on = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'][n % 10]!, w = 0.1, h = 0.1, t = 0.024, S: Record<string, [number, number, number, number]> = { a: [0, h, w, t], g: [0, 0, w, t], d: [0, -h, w, t], f: [-w / 2, h / 2, t, h], b: [w / 2, h / 2, t, h], e: [-w / 2, -h / 2, t, h], c: [w / 2, -h / 2, t, h] };
  return [...on].map((k) => { const [px, py, sx, sy] = S[k]!; return new THREE.BoxGeometry(sx + 0.008, sy + 0.008, 0.012).translate(x + (z < 0 ? -px : px), y + py, z); });
}
