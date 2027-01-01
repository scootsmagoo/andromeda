import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { DEPTH_GLSL, NOISE_GLSL } from '../shaders/common';
import { buildHull, PIRATES } from '../hulls';
import { Glints, K, Kit, hullMaterial, hullUniforms, livery } from '../stationkit';
import type { World } from '../world';
import { RS } from '../../game/wilds/maw/well';

/** The smaller things about the Maw: sparks going by, hoops of light, ships outside seen from where time runs slow, the Lamp, and what is inside. The Maw's own axes, metres from its middle. */
const F = (n: number) => n.toFixed(4);
const GLOW = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide } as const;
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const add = <T extends THREE.Mesh>(o: T, to: THREE.Object3D, order = 2) => { o.frustumCulled = false; o.renderOrder = order; to.add(o); return o; };

/** Sparks and dust round the ship, which are most of what tells anybody how fast they are going. */
export class Sparks {
  private u; private m: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private slip = new THREE.Vector3();
  static readonly BOX = 1500;
  constructor(world: World, fx: THREE.Object3D) {
    const n = world.tier === 'least' ? 130 : world.tier === 'low' ? 220 : 420, r = new Rng(77), g = quad(), a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = r.next();
    g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.u = { ...world.pipe.depthUniforms, uSlip: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() }, uGo: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color() }, uK: { value: 0 } };
    this.m = add(new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...GLOW, uniforms: this.u,
      vertexShader: /* glsl */ `attribute vec4 aR; uniform vec3 uSlip, uEye, uGo; uniform float uK; uniform vec2 uRes; varying vec2 vQ; varying float vA, vW;
        void main() {
          vec3 o = fract(aR.xyz + uSlip) - 0.5; float d = length(o); vec3 p = uEye + o * ${F(Sparks.BOX)}, e = (modelViewMatrix * vec4(p, 1.0)).xyz, go = mat3(modelViewMatrix) * uGo, side = cross(go, e); float l = length(side), far = max(length(e), 1.0);
          side = l > 1e-4 ? side / l : vec3(1.0, 0.0, 0.0); float w = max(0.25 + aR.w * aR.w * 1.1, far * 1.1 * 2.0 / (projectionMatrix[1][1] * uRes.y));
          vA = (1.0 - smoothstep(0.3, 0.5, d)) * smoothstep(18.0, 70.0, far) * step(aR.w, uK) * (0.35 + 0.65 * fract(aR.w * 17.0)) * min(1.0, (0.4 + aR.w) / w); vQ = position.xy; vec3 v = e + go * position.y * 0.5 + side * position.x * w; vW = -v.z;
          gl_Position = vA < 0.004 || e.z > -2.0 || v.z > -1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(v, 1.0);
        }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying float vA, vW; uniform vec3 uCol; uniform vec2 uRes; ${DEPTH_GLSL}
        void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vW) discard; float x = vQ.x, y = vQ.y; gl_FragColor = vec4(uCol * vA * exp(-x * x * 5.0) * (1.0 - x * x) * (1.0 - y * y), 1.0); }`,
    })), fx, 4);
  }
  /** `vel` the ship's, `wind` that of what is drifting here, `k` 0 to 1 how much of it there is. */
  update(dt: number, eye: THREE.Vector3, vel: THREE.Vector3, wind: THREE.Vector3, col: THREE.Color, k: number) {
    const u = this.u, B = Sparks.BOX, s = this.slip.addScaledVector(wind, dt / B); s.set(s.x % 1, s.y % 1, s.z % 1);
    u.uSlip.value.set((s.x - eye.x / B) % 1, (s.y - eye.y / B) % 1, (s.z - eye.z / B) % 1); u.uEye.value.copy(eye); u.uGo.value.copy(vel).sub(wind).multiplyScalar(0.022).clampLength(1.5, 190); u.uCol.value.copy(col); u.uK.value = k; this.m.visible = k > 0.01;
  }
  dispose() { this.m.geometry.dispose(); this.m.material.dispose(); }
}

/** Rings to fly through. `lit`: 0 waiting, 1 next, 2 gone through, 3 missed. */
export interface Hoop { at: THREE.Vector3; n: THREE.Vector3; r: number; lit: number; t: number; css: THREE.Color; on: boolean }
export class Hoops {
  readonly all: Hoop[]; private m: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private A: THREE.InstancedBufferAttribute; private B: THREE.InstancedBufferAttribute; private C: THREE.InstancedBufferAttribute; private time = { value: 0 };
  constructor(world: World, fx: THREE.Object3D, readonly cap = 14) {
    this.all = Array.from({ length: cap }, () => ({ at: new THREE.Vector3(), n: new THREE.Vector3(0, 0, 1), r: 300, lit: 0, t: 0, css: new THREE.Color(1, 0.7, 0.3), on: false }));
    const g = quad(), at = () => new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aA', (this.A = at())); g.setAttribute('aB', (this.B = at())); g.setAttribute('aC', (this.C = at()));
    this.m = add(new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...GLOW, uniforms: { ...world.pipe.depthUniforms, uTime: this.time },
      vertexShader: /* glsl */ `attribute vec4 aA, aB, aC; varying vec2 vQ; varying vec4 vC; varying float vW, vT, vPx; uniform vec2 uRes;
        void main() { vec3 n = normalize(aB.xyz), u = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0))); float s = aA.w * 1.25; vec4 v = modelViewMatrix * vec4(aA.xyz + (u * position.x + cross(n, u) * position.y) * s, 1.0); vQ = position.xy * 1.25; vC = aC; vT = aB.w; vW = -v.z; vPx = max(vW, 1.0) * 2.0 / (projectionMatrix[1][1] * uRes.y) / aA.w; gl_Position = projectionMatrix * v; }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying vec4 vC; varying float vW, vT, vPx; uniform float uTime; uniform vec2 uRes; ${DEPTH_GLSL}
        void main() {
          if (viewDepth(gl_FragCoord.xy / uRes) < vW) discard; float r = length(vQ), a = atan(vQ.y, vQ.x), w = max(0.012, vPx * 1.3), d = (r - 1.0) / w, k = exp(-d * d) * min(1.0, 0.012 / w + 0.45) * 4.2 + exp(-abs(r - 1.0) * 14.0) * 0.45;
          // Beads running round it, the way through.
          float b = fract(a * 0.9549297 * 2.0 - uTime * 0.9), next = step(0.5, vC.w) * step(vC.w, 1.5), done = step(1.5, vC.w); k *= 0.55 + next * (0.7 + 1.2 * smoothstep(0.32, 0.0, abs(b - 0.5))) ;
          k += next * 0.05 * smoothstep(0.2, 1.0, r) * step(r, 1.0); float gone = clamp(vT, 0.0, 1.0); k *= mix(1.0, 1.0 - gone, done); k += done * exp(-pow((r - 1.0 - gone * 0.2) * 24.0, 2.0)) * (1.0 - gone) * 3.0; gl_FragColor = vec4(vC.rgb * k * smoothstep(1.25, 1.1, r), 1.0);
        }`,
    })), fx, 5);
  }
  clear() { for (const h of this.all) h.on = false; }
  update(time: number, dt: number) {
    this.time.value = time; let n = 0; for (const h of this.all) { if (!h.on) continue; if (h.lit > 1 && (h.t += dt * 1.6) > 1) { h.on = false; continue; } h.at.toArray(this.A.array as Float32Array, n * 4); this.A.array[n * 4 + 3] = h.r; h.n.toArray(this.B.array as Float32Array, n * 4); this.B.array[n * 4 + 3] = h.t; h.css.toArray(this.C.array as Float32Array, n * 4); this.C.array[n * 4 + 3] = h.lit; n++; }
    this.m.geometry.instanceCount = n; this.m.visible = n > 0; if (n) this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true;
  }
  dispose() { this.m.geometry.dispose(); this.m.material.dispose(); }
}

/** Ships a long way out, going about their business. Seen from far down they go round so fast that each is a line. */
export class Passers {
  private u; private m: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  constructor(world: World, fx: THREE.Object3D) {
    const N = 40, g = new THREE.InstancedBufferGeometry(), p: number[] = [], I: number[] = []; for (let i = 0; i <= N; i++) { p.push(i / N, -1, 0, i / N, 1, 0); if (i < N) I.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(I); const n = world.lean < 1 ? 16 : 30, r = new Rng(1207), a = new Float32Array(n * 4), b = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { a.set([r.range(17, 23) * RS, r.range(0, 6.2832), (r.chance(0.5) ? 1 : -1) * r.int(1, 3), r.next()], i * 4); const t = r.range(0, 6.2832), k = r.range(0.1, 0.75); b.set([Math.cos(t) * k, 1, Math.sin(t) * k, r.next()], i * 4); }
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n;
    this.u = { ...world.pipe.depthUniforms, uTurn: { value: 0 }, uLong: { value: 0.01 }, uEye: { value: new THREE.Vector3() }, uDraw: { value: 1 }, uK: { value: 1 } };
    this.m = add(new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...GLOW, uniforms: this.u,
      vertexShader: /* glsl */ `attribute vec4 aA, aB; uniform float uTurn, uLong, uDraw; uniform vec3 uEye; uniform vec2 uRes; varying float vX, vF, vW; varying vec3 vC;
        vec3 at(float a, vec3 n) { vec3 u = normalize(cross(n, vec3(0.0, 0.0, 1.0))), w = cross(n, u), p = (u * cos(a) + w * sin(a)) * aA.x, d = p - uEye;
          // The sky is drawn together overhead, far down, and they with it.
          float l = length(d), R = length(uEye); vec3 up = uEye / max(R, 1.0); d /= l; float c = dot(d, up); vec3 s = d - up * c; s *= mix(uDraw, 1.0, smoothstep(0.3, -0.6, c)); return uEye + normalize(up * mix(c, max(c, 0.2), 1.0 - uDraw) + s) * l; }
        void main() {
          vec3 n = normalize(aB.xyz); float a = aA.y + aA.z * uTurn - sign(aA.z) * uLong * abs(aA.z) * (1.0 - position.x); vec3 p = (modelViewMatrix * vec4(at(a, n), 1.0)).xyz, q = (modelViewMatrix * vec4(at(a + 0.01 * sign(aA.z), n), 1.0)).xyz, e = cross(q - p, p); float l = length(e);
          float px = -p.z * 2.0 / (projectionMatrix[1][1] * uRes.y), w = max(px * 1.4, 16.0); p += (l > 1e-3 ? e / l : vec3(1.0, 0.0, 0.0)) * position.y * w; vX = position.y; vF = position.x; vW = -p.z; vC = (aB.w < 0.4 ? vec3(1.0, 0.72, 0.42) : aB.w < 0.8 ? vec3(0.6, 0.8, 1.2) : vec3(1.0, 0.35, 0.3)) * (0.5 + aA.w);
          gl_Position = p.z > -10.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `varying float vX, vF, vW; varying vec3 vC; uniform float uK; uniform vec2 uRes; ${DEPTH_GLSL} void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vW) discard; gl_FragColor = vec4(vC * uK * exp(-vX * vX * 3.0) * (0.12 + pow(vF, 3.0)), 1.0); }`,
    })), fx, 1);
  }
  /** `turn` radians gone round, `long` radians of line, `h` how far down. */
  update(eye: THREE.Vector3, turn: number, long: number, h: number, k: number) { const u = this.u; u.uTurn.value = turn; u.uLong.value = long; u.uEye.value.copy(eye); u.uDraw.value = Math.sqrt(Math.max(0.05, 1 - 1 / Math.max(1.06, h))); u.uK.value = k; this.m.visible = k > 0.01; }
  dispose() { this.m.geometry.dispose(); this.m.material.dispose(); }
}

/** A house, lamps lit. It stands on y 0. */
function house(k: Kit, r: Rng, w: number, h: number, d: number) {
  const wall = r.pick([[0.42, 0.36, 0.29], [0.3, 0.36, 0.38], [0.46, 0.3, 0.22], [0.36, 0.38, 0.3]] as const), roof = r.pick([[0.16, 0.07, 0.05], [0.08, 0.09, 0.11], [0.13, 0.11, 0.07]] as const);
  k.mat([...wall], K.paint, r.next()).box(0, 0, 0, w, h, d, 0.3); const y = h, p = h * 0.5 + 2, X = w / 2 + 0.8, Z = d / 2 + 0.8;
  k.mat([...roof], K.tile, r.next()); k.quad([-X, y, Z], [X, y, Z], [X, y + p, 0], [-X, y + p, 0]); k.quad([X, y, -Z], [-X, y, -Z], [-X, y + p, 0], [X, y + p, 0]); k.mat([...wall], K.paint, 1); k.tri([-w / 2, y, d / 2], [-w / 2, y + p * 0.94, 0], [-w / 2, y, -d / 2]); k.tri([w / 2, y, -d / 2], [w / 2, y + p * 0.94, 0], [w / 2, y, d / 2]);
  k.mat([0.2, 0.15, 0.12], K.metal).box(w * 0.28, y + p * 0.3, 0, 2, p, 2);
  const n = Math.max(1, Math.round(w / 6)), fl = Math.max(1, Math.round(h / 6)); for (let f = 0; f < fl; f++) for (let i = 0; i < n; i++) for (const s of [1, -1]) { if (r.chance(0.2)) continue; const x = ((i + 0.5) / n - 0.5) * w, Y = (f + 0.35) * (h / fl), z = s * (d / 2 + 0.12); k.glow(r.pick([[1, 0.68, 0.32], [1, 0.8, 0.5], [1, 0.6, 0.25]] as const) as [number, number, number], r.range(2, 5)); if (s > 0) k.quad([x - 1.2, Y, z], [x + 1.2, Y, z], [x + 1.2, Y + 2.4, z], [x - 1.2, Y + 2.4, z]); else k.quad([x + 1.2, Y, z], [x - 1.2, Y, z], [x - 1.2, Y + 2.4, z], [x + 1.2, Y + 2.4, z]); }
}
function tower(k: Kit, h: number) {
  k.mat([0.5, 0.47, 0.42], K.paint, 2).lathe([[17, 0], [13, h * 0.3], [11, h * 0.62], [9.5, h]], 28); for (const [a, b] of [[0.2, 0.32], [0.55, 0.67]] as const) k.mat([0.4, 0.07, 0.04], K.paint, 3).lathe([[16 - a * 8, h * a], [16 - b * 8, h * b]].map(([r, y]) => [r! + 0.25, y!] as [number, number]), 28);
  k.mat([0.12, 0.12, 0.13], K.metal).lathe([[9.5, h], [15, h + 1.5], [15, h + 2.6], [8, h + 2.6]], 28); k.glow([1, 0.86, 0.6], 30).lathe([[7, h + 3], [7, h + 13]], 20); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832; k.mat([0.1, 0.1, 0.11], K.metal).rod([Math.cos(a) * 8, h + 2.6, Math.sin(a) * 8], [Math.cos(a) * 8, h + 14, Math.sin(a) * 8], 0.35, 4); k.rod([Math.cos(a) * 14.5, h + 2.6, Math.sin(a) * 14.5], [Math.cos(a) * 14.5, h + 6, Math.sin(a) * 14.5], 0.2, 3); }
  k.mat([0.22, 0.06, 0.04], K.metal).lathe([[10, h + 14], [6, h + 20], [0.6, h + 24], [0.4, h + 33], [0, h + 33]], 24);
}
/** The Lamp. To begin with a light, a house and somebody minding it; later on, a town. */
/** What sits on the Lamp and eats: a hauler, built in a step of its own. */
export const hauler = () => { const h = buildHull('hauler', PIRATES + 1, 1); return { half: new THREE.Vector3(...h.half), geo: h.geo.build() }; };
export class Lamp {
  readonly at = new THREE.Vector3(); readonly body = new THREE.Group(); private small: THREE.Mesh; private town: THREE.Mesh | null = null; private glints: Glints; private beam: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private mat; private made: { dispose(): void }[] = []; private lights: [number, number, number, number, number, number, number, number][] = []; private more: Lamp['lights'] = []; private far = new THREE.Group();
  readonly supper: THREE.Mesh; readonly half: THREE.Vector3; grown = 0; /** Its lights, which are laid over the picture, and would come through the black. */ set shown(on: boolean) { this.far.visible = on; } private u: ReturnType<typeof hullUniforms>;
  constructor(world: World, scene: THREE.Object3D, fx: THREE.Object3D, private seed: number, h = hauler()) {
    const L = livery(null), u = hullUniforms(world.tex.detail, L, null); u.uTime = { value: 0 }; this.u = u; this.mat = hullMaterial(world.lit, u, 'station'); this.made.push(this.mat);
    const k = new Kit(), r = new Rng(seed); k.mat([0.16, 0.14, 0.13], K.metal, 4).lathe([[0, -46], [26, -40], [54, -17], [64, -3], [64, 0], [0, 0]], 40, { crease: 0.4 }); k.mat([0.1, 0.16, 0.06], K.leaf).lathe([[58, 0.2], [0, 0.4]], 30);
    k.at(0, 0, -14, () => tower(k, 118)); k.at(26, 0, 22, () => house(k, r, 24, 12, 13), 0.5); k.at(-28, 0, 24, () => { k.mat([0.3, 0.4, 0.4], K.glass).lathe([[12, 0], [12, 3], [9, 9], [0, 12]], 20); }); k.mat([0.2, 0.2, 0.21], K.metal).truss([50, -4, 0], [128, -4, 0], 7, 0.7); k.box(132, -8, 0, 16, 5, 26, 1); k.rod([-40, 0, -20], [-44, 40, -22], 0.6, 5); k.at(-44, 40, -22, () => k.mat([0.4, 0.4, 0.4], K.metal).lathe([[0, 0], [9, 3], [13, 8]], 20), 0, 0.8);
    this.small = new THREE.Mesh(k.build(), this.mat); this.body.add(this.small); this.made.push(this.small.geometry);
    this.lights.push([0, 126, -14, 26, 6, 4.6, 2.6, 0], [138, 2, 12, 4, 1, 0.15, 0.08, 0.3], [138, 2, -12, 4, 0.1, 1, 0.4, 0.8], [26, 9, 30, 6, 1.6, 0.9, 0.35, 0]);
    this.half = h.half; this.supper = new THREE.Mesh(h.geo, this.mat); this.made.push(this.supper.geometry); this.supper.visible = false; scene.add(this.supper);
    this.glints = new Glints(420, world.pipe.depthUniforms, u.uTime); this.time = u.uTime; this.far.add(this.glints.mesh);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.made.push(g);
    this.beam = add(new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...GLOW, uniforms: { ...world.pipe.depthUniforms, uA: { value: 0 }, uLong: { value: 5200 }, uK: { value: 1 } },
      vertexShader: /* glsl */ `uniform float uA, uLong; varying vec2 vQ; varying float vW, vE; void main() { vec3 o = vec3(0.0, 126.0, -14.0), d = vec3(cos(uA), 0.06, sin(uA)); vec3 a = (modelViewMatrix * vec4(o, 1.0)).xyz, e = normalize(mat3(modelViewMatrix) * d); float x = position.x; vec3 p = a + e * x * uLong, s = cross(e, normalize(p + e)); float l = length(s); s = l > 1e-3 ? s / l : vec3(1.0, 0.0, 0.0); p += s * position.y * mix(8.0, 330.0, x); vQ = vec2(x, position.y); vE = 1.0 + 5.0 * pow(max(dot(e, -normalize(a)), 0.0), 40.0); vW = -p.z; gl_Position = projectionMatrix * vec4(p, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying float vW, vE; uniform float uK; uniform vec2 uRes; ${DEPTH_GLSL} void main() { float room = viewDepth(gl_FragCoord.xy / uRes) - vW; if (room < 0.0) discard; float a = (1.0 - vQ.x) * (1.0 - vQ.x) * exp(-vQ.y * vQ.y * 4.0) * (1.0 - vQ.y * vQ.y); gl_FragColor = vec4(vec3(1.0, 0.82, 0.5) * a * 0.34 * uK * vE, 1.0); }`,
    })), this.far); this.made.push(this.beam.material);
    scene.add(this.body); fx.add(this.far);
  }
  /** `d` towards what is lighting it, as the camera sees it. */
  shine(d: THREE.Vector3, k: number) { const u = this.u; (u.uShineV.value as THREE.Vector3).copy(d); (u.uShineE.value as THREE.Color).setRGB(5 * k, 2.6 * k, 1.3 * k); }
  private time: THREE.IUniform; private steps: (() => void)[] | null = null;
  place(at: THREE.Vector3, q: THREE.Quaternion) { this.at.copy(at); for (const o of [this.body, this.far]) { o.position.copy(at); o.quaternion.copy(q); } }
  /** Puts up the town, a few houses a frame. True once it stands. */
  grow() {
    if (this.town) return true;
    if (!this.steps) {
      const k = new Kit(), r = new Rng(this.seed + 5), S: (() => void)[] = (this.steps = []), G = this.more;
      // Three streets round the light, one above another, each a ring with its houses standing on it and looking in.
      for (const [R, y, n, wide] of [[190, -30, 26, 46], [330, 24, 44, 52], [480, -64, 62, 58]] as const) {
        S.push(() => { k.at(0, y, 0, () => { k.mat([0.17, 0.16, 0.16], K.metal, R).lathe([[R + wide / 2, 0], [R + wide / 2 - 6, -13], [R - wide / 2 + 6, -13], [R - wide / 2, 0]], 96, { crease: 0.3 }); k.mat([0.23, 0.2, 0.17], K.tile, R).lathe([[R + wide / 2, 0], [R - wide / 2, 0]], 96); k.mat([0.12, 0.12, 0.13], K.metal); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832 + R; k.truss([Math.cos(a) * 52, -y - 8, Math.sin(a) * 52], [Math.cos(a) * (R - wide / 2), -6, Math.sin(a) * (R - wide / 2)], 9, 0.9); } }); });
        for (let i = 0; i < n; i++) S.push(() => { const a = (i / n) * 6.2832 + 0.05 * r.range(-1, 1), gap = i % 9 === 4; const x = Math.cos(a), z = Math.sin(a); if (!gap) k.at(x * (R + wide * 0.18), y, z * (R + wide * 0.18), () => house(k, r, r.range(18, 30), r.range(12, 34), r.range(12, 17)), Math.PI * 1.5 - a); else k.at(x * R, y, z * R, () => k.mat([0.07, 0.17, 0.05], K.leaf, i).ball(0, 7, 0, 9, 12, 8)); G.push([x * (R - wide * 0.36), y + 8, z * (R - wide * 0.36), 7, 1.5, 0.95, 0.42, 0]); });
      }
      // Quays, with somebody at most of them.
      for (let i = 0; i < 7; i++) S.push(() => { const a = i * 0.9 + 0.3, x = Math.cos(a), z = Math.sin(a); k.mat([0.2, 0.2, 0.21], K.metal, i).truss([x * 505, -66, z * 505], [x * 690, -66, z * 690], 12, 1); for (let q = 0; q < 6; q++) G.push([x * (530 + q * 30), -58, z * (530 + q * 30), 5, 0.3, 0.9, 1.3, 2 + q * 0.13]); if (i !== 2) { const hull = buildHull((['courier', 'freighter', 'shuttle', 'barge'] as const)[i % 4]!, i % 3, i); if (hull.radius < 190) k.merge(hull.geo, new THREE.Matrix4().makeRotationY(-a).setPosition(x * 690 - z * (hull.half[0] + 22), -66, z * 690 + x * (hull.half[0] + 22))); } });
      S.push(() => { k.at(0, 118, -14, () => { k.mat([0.42, 0.4, 0.37], K.paint, 9).lathe([[11, 0], [30, 9], [30, 15], [9, 15]], 30); k.glow([1, 0.8, 0.5], 6).lathe([[27, 9.2], [30.2, 10], [30.2, 13]], 30); }); });
      S.push(() => { this.town = new THREE.Mesh(k.build(), this.mat); this.made.push(this.town.geometry); this.body.add(this.town); });
    }
    this.steps.shift()?.(); return !this.steps.length;
  }
  update(time: number, dt: number, wheel: number) {
    this.time.value = time; const big = !!this.town; this.grown += ((big ? 1 : 0) - this.grown) * Math.min(1, dt * 0.35); this.beam.material.uniforms.uA!.value = time * 0.7 + wheel;
    const g = this.glints; g.reset(); for (const l of this.lights) g.add(...l); if (big) { const n = Math.floor(this.more.length * Math.min(1, this.grown * 1.15)); for (let i = 0; i < n; i++) g.add(...this.more[i]!); } g.flush();
  }
  /** Metres from a point, the Maw's own axes, to the walls. */
  gap(p: THREE.Vector3) { const q = V.copy(p).sub(this.at).applyQuaternion(Q.copy(this.body.quaternion).invert()), l = q.length(); if (l > 3000) return l - 900; let g = Math.min(l - 60, Math.hypot(q.x, Math.max(0, Math.abs(q.y - 70) - 75), q.z + 14) - 20); if (this.town) for (const [R, y] of RINGS) g = Math.min(g, Math.hypot(Math.max(0, Math.abs(Math.hypot(q.x, q.z) - R) - 24), Math.max(0, Math.abs(q.y - y - 12) - 22)) - 6); return g; }
  dispose() { for (const m of this.made) m.dispose(); this.glints.dispose(); }
}
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), RINGS = [[190, -30], [330, 24], [480, -64]] as const;

/** The line between two ships. */
export class Line {
  readonly m: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private u;
  constructor(world: World, fx: THREE.Object3D) {
    const N = 24, g = new THREE.BufferGeometry(), p: number[] = [], I: number[] = []; for (let i = 0; i <= N; i++) { p.push(i / N, -1, 0, i / N, 1, 0); if (i < N) I.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(I);
    this.u = { ...world.pipe.depthUniforms, uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uSag: { value: new THREE.Vector3() }, uTime: { value: 0 }, uHot: { value: 0 }, uTo: { value: 1 } };
    this.m = add(new THREE.Mesh(g, new THREE.ShaderMaterial({ ...GLOW, uniforms: this.u,
      vertexShader: /* glsl */ `uniform vec3 uA, uB, uSag; uniform float uTo; uniform vec2 uRes; varying vec2 vQ; varying float vW; vec3 at(float x) { return mix(uA, uB, x * uTo) + uSag * x * (1.0 - x) * 4.0; } void main() { vec3 p = (modelViewMatrix * vec4(at(position.x), 1.0)).xyz, q = (modelViewMatrix * vec4(at(position.x + 0.01), 1.0)).xyz, s = cross(q - p, p); float l = length(s), w = max(0.5, -p.z * 2.6 / (projectionMatrix[1][1] * uRes.y)); p += (l > 1e-4 ? s / l : vec3(1.0, 0.0, 0.0)) * position.y * w; vQ = vec2(position.x, position.y); vW = -p.z; gl_Position = p.z > -0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(p, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying float vW; uniform float uTime, uHot; uniform vec2 uRes; ${DEPTH_GLSL} void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vW) discard; float k = exp(-vQ.y * vQ.y * 5.0), r = smoothstep(0.75, 1.0, fract(vQ.x * 5.0 + uTime * 1.6)); gl_FragColor = vec4((mix(vec3(0.5, 0.75, 1.0), vec3(1.0, 0.55, 0.2), uHot) * (0.8 + 1.8 * r)) * k, 1.0); }` })), fx, 3); this.m.visible = false;
  }
  set(a: THREE.Vector3, b: THREE.Vector3, sag: THREE.Vector3, to: number, hot: number, time: number) { const u = this.u; u.uA.value.copy(a); u.uB.value.copy(b); u.uSag.value.copy(sag); u.uTo.value = to; u.uHot.value = hot; u.uTime.value = time; this.m.visible = true; }
  dispose() { this.m.geometry.dispose(); this.m.material.dispose(); }
}

/** Inside. The whole sky is a coin overhead, getting smaller, and everything it ever ate is on its way down with you. */
export class Below {
  readonly group = new THREE.Group(); readonly glow = new THREE.Group(); private shell: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private things: { o: THREE.Mesh; y: number; v: number; ax: THREE.Vector3; w: number }[] = []; private made: { dispose(): void }[] = []; private glints: Glints; readonly motes: { at: THREE.Vector3; got: boolean }[] = []; private home: THREE.Vector3[] = [];
  constructor(world: World, scene: THREE.Object3D, fx: THREE.Object3D, cube: THREE.Texture, time: THREE.IUniform) {
    const g = new THREE.SphereGeometry(5200, 40, 28); this.made.push(g);
    this.shell = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: { uCube: { value: cube }, uT: { value: 0 }, uTime: { value: 0 }, uTurn: { value: new THREE.Matrix3() }, uNil: { value: 0 } },
      vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}',
      fragmentShader: /* glsl */ `#include <common>\n#include <logdepthbuf_pars_fragment>\nvarying vec3 vD; uniform samplerCube uCube; uniform float uT, uTime; uniform mat3 uTurn; ${NOISE_GLSL}
        void main() {
          vec3 d = normalize(vD); float a = acos(clamp(d.y, -1.0, 1.0)), f = 3.14159 - a, A = mix(1.25, 0.1, sqrt(clamp(uT, 0.0, 1.0))); vec3 col = vec3(0.0); vec2 h = length(d.xz) > 1e-4 ? normalize(d.xz) : vec2(1.0, 0.0);
          // The walls are every sky there has been, one below another, wound round and round. z is how far down the wall a dot is.
          float z = clamp(cos(f) / max(sin(f), 0.02), -8.0, 40.0), y = z + uTime * 1.15, th = atan(h.y, h.x) + 0.16 * y, id = floor(y * 0.42), k = fract(y * 0.42), far = smoothstep(0.03, 0.3, f) * exp(-max(z, 0.0) * 0.07);
          vec3 hue = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.62) + fract(id * 0.381)) + vec3(0.4, 0.0, -0.3)); hue = mix(vec3(dot(hue, vec3(0.33))), hue, 0.85);
          float n = vfbm(vec3(cos(th) * 3.2, sin(th) * 3.2, y * 0.35 + id), 4), t2 = vfbm(vec3(cos(th) * 13.0, sin(th) * 13.0, y * 0.22 + id * 3.0), 3);
          float el = (k - 0.5) * 2.2, az = th * 1.0 + id * 2.1; vec3 s = vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el)); vec3 old = textureGrad(uCube, s, vec3(0.003), vec3(0.003)).rgb;
          col = (hue * (0.05 + 1.5 * pow(max(n - 0.3, 0.0) * 2.0, 2.0)) * (0.35 + 1.5 * smoothstep(0.42, 0.75, t2)) + (old * 7.0) * (hue + 0.35)) * far * 0.8;
          // Where one ends and the next begins is a ring of light, and they go by.
          float e2 = min(k, 1.0 - k) / (0.012 + 0.02 * smoothstep(0.0, 3.0, abs(z))); col += (hue * 1.3 + 0.5) * exp(-e2 * e2) * far * 1.2;
          // The sky there is now: a coin, overhead.
          if (a < A) { float b = a / A * 3.0; s = uTurn * vec3(h.x * sin(b), cos(b), h.y * sin(b)); col = textureGrad(uCube, s, vec3(0.004), vec3(0.004)).rgb * vec3(1.1, 1.5, 2.6) * 2.4; }
          float e = (a - A) / (0.02 + 0.05 * A); col += vec3(0.7, 0.9, 1.5) * exp(-e * e) * 2.2;
          float w = 0.03 + 0.05 * uT + 0.7 * pow(max(uT - 0.55, 0.0) * 2.2, 3.0); col += vec3(1.0, 0.86, 0.62) * (exp(-f * f / (w * w)) * 4.0 + 0.012 / (f + 0.05)); gl_FragColor = vec4(col, 1.0);\n#include <logdepthbuf_fragment>\n
        }`,
    })); this.shell.frustumCulled = false; this.made.push(this.shell.material); this.group.add(this.shell);
    const u = hullUniforms(world.tex.detail, livery(null), null), mat = hullMaterial(world.lit, u, 'station'), r = new Rng(4242); this.made.push(mat); this.shine = (d) => { (u.uShineV.value as THREE.Vector3).copy(d); (u.uShineE.value as THREE.Color).setRGB(16, 13.5, 10); }; const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, v: number, s = 1) => { const o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.scale.setScalar(s); this.group.add(o); this.things.push({ o, y, v, ax: new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize(), w: r.range(-0.4, 0.4) }); if (!this.made.includes(g)) this.made.push(g); };
    const A = new Kit(); A.mat([0.34, 0.27, 0.2], K.box, 6).lathe([[0, -22], [17, -12], [26, 0]], 18); A.mat([0.14, 0.24, 0.08], K.leaf).lathe([[26, 0], [0, 0.4]], 18); house(A, r, 24, 12, 13); const home = A.build();
    const B = new Kit(); tower(B, 90); const light = B.build(); const C = new Kit(); C.mat([0.3, 0.2, 0.11], K.box).box(0, 0, 0, 9, 9, 9, 0.4); const crate = C.build(); const D = new Kit(); D.mat([0.55, 0.52, 0.47], K.paint).lathe([[0, 0], [9, 0], [13, 6], [14, 14], [11, 20], [5, 22], [0, 23]], 26); D.rod([13, 8, 0], [22, 16, 0], 2, 10, 1.2); D.lathe([[1.6, 22.5], [2.4, 25], [0, 27]], 12); const pot = D.build();
    const ship = buildHull('freighter', 1, 2).geo.build(), boat = buildHull('courier', 2, 1).geo.build();
    put(home, 95, -620, -60, 26, 1.6); put(light, -120, -1180, 40, 34, 1.2); put(ship, 210, -1750, 190, 20); put(pot, -58, -1950, -70, 40, 1.7); put(boat, -190, -2550, -160, 30, 1.6); put(home, -90, -3050, 90, 30, 1.2); put(light, 130, -3420, -30, 26, 0.8);
    for (let i = 0; i < 22; i++) { const a = r.range(0, 6.2832), q = r.range(80, 260); put(i % 7 === 0 ? pot : crate, Math.cos(a) * q, -200 - i * 170, Math.sin(a) * q, r.range(5, 50), r.range(0.4, 1.3)); }
    for (let i = 0; i < 16; i++) { const a = 0.6 * i + 0.4 * Math.sin(i * 1.7), q = 40 + 46 * Math.sin(i * 0.9) ** 2; this.home.push(new THREE.Vector3(Math.cos(a) * q, -480 - i * 205, Math.sin(a) * q)); this.motes.push({ at: this.home[i]!.clone(), got: false }); }
    this.glints = new Glints(40, world.pipe.depthUniforms, time); this.glow.add(this.glints.mesh); scene.add(this.group); fx.add(this.glow); this.show(false);
  }
  /** `d` is down, as the camera sees it. */
  readonly shine: (d: THREE.Vector3) => void;
  show(on: boolean) { this.group.visible = this.glow.visible = on; if (on) { this.motes.forEach((m, i) => { m.got = false; m.at.copy(this.home[i]!); }); for (const t of this.things) t.o.position.y = t.y; } }
  /** `eye` in the Maw's own axes, `k` how far down, 0 to 1. */
  update(dt: number, time: number, eye: THREE.Vector3, k: number, turn: THREE.Quaternion) {
    this.shell.position.copy(eye); const u = this.shell.material.uniforms; u.uT!.value = k; u.uTime!.value = time; u.uTurn!.value.setFromMatrix4(M4.makeRotationFromQuaternion(turn));
    for (const t of this.things) { t.o.position.y -= t.v * dt; t.o.rotateOnAxis(t.ax, t.w * dt); }
    const g = this.glints; g.reset(); this.motes.forEach((m, i) => { if (!m.got) g.add(m.at.x, m.at.y, m.at.z, 20 + 4 * Math.sin(time * 5 + i), 2.6, 1.9, 0.8); }); g.flush();
  }
  dispose() { for (const m of this.made) m.dispose(); this.glints.dispose(); this.group.removeFromParent(); this.glow.removeFromParent(); }
}
const M4 = new THREE.Matrix4();
