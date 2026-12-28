import * as THREE from 'three';
import { clamp, smoothstep } from '../core/math';
import { Daylight } from './daylight';
import type { PlanetBody } from './planet';
import { DEPTH_GLSL } from './shaders/common';
import { Floating } from './stationkit';
import type { World } from './world';

/**
 * Dust, smoke, flame and embers over a town. Slow, large and many, where ordnance.ts is quick and bright.
 * Each puff is one card, shaped and lit by the cloud noise: it is lit from the side the sun is on, thins at its
 * edges and lets go in rags, so a heap of them reads as one rolling mass. One pool, one draw, places kept in the
 * turning world's own axes.
 */
export const enum Puff { Smoke, Flame, Ember, Glow }
const CAP = 1500;
interface Bit {
  kind: Puff; x: number; y: number; z: number; vx: number; vy: number; vz: number;
  /** Drag, lift along up, and how much of the wind it takes. */
  drag: number; lift: number; wind: number;
  t: number; dur: number; s0: number; s1: number; r: number; g: number; b: number; alpha: number; heat: number; seed: number;
  /** Creeps along the ground and turns at walls. */
  crawl: boolean; d: number;
}
export interface PuffSpec { kind?: Puff; dur: number; s0: number; s1: number; rgb?: readonly [number, number, number]; alpha?: number; heat?: number; drag?: number; lift?: number; wind?: number; crawl?: boolean; /** Seconds it has been in the air already. */ age?: number }

const VERT = /* glsl */ `
attribute vec4 aA, aB, aC, aD; uniform vec2 uRes; uniform vec3 uUp;
varying vec2 vQ, vRot; varying vec4 vC, vD; varying float vS, vW;
void main() {
  vec3 o = (modelViewMatrix * vec4(aA.xyz, 1.0)).xyz, q; float s = aA.w, kind = aB.w, far = max(length(o), 0.1), pix = 2.0 * far / (projectionMatrix[1][1] * uRes.y); vec3 col = aB.rgb;
  vQ = position.xy; vC = vec4(col, kind); vD = aD; vS = aC.w; vRot = vec2(1.0, 0.0);
  if (o.z > s * 0.6) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (kind < 0.5) {
    float a = vS * 40.0 + aC.x * aD.z; vRot = vec2(cos(a), sin(a)); q = o + vec3(position.xy * s, 0.0);
    // Being in the thick of it is grey, not blind.
    vD.y *= smoothstep(0.0, 1.0, far / s) * 0.85 + 0.15 * smoothstep(0.0, 0.3, far / s);
  } else if (kind < 1.5) {
    // Flames stand up, wherever the camera is.
    vec3 up = normalize(uUp - o / far * dot(uUp, o / far) + vec3(0.0, 1e-4, 0.0)), side = normalize(cross(up, o)); q = o + side * position.x * s * 0.8 + up * (position.y + 0.72) * s * 1.35;
    vD.y *= smoothstep(0.2, 1.2, far / s);
  } else if (kind < 2.5) {
    vec3 e = mat3(modelViewMatrix) * aC.xyz, side = cross(e, o); float l = length(side), w = max(s, pix * 0.8); side = l > 1e-5 ? side / l : vec3(1.0, 0.0, 0.0);
    vec3 along = normalize(e + vec3(1e-5)); q = o + side * position.x * w + along * position.y * max(w, length(e)); vC.rgb *= min(1.0, s / w * 1.4);
  } else q = o + vec3(position.xy * s, 0.0);
  vW = -q.z; gl_Position = projectionMatrix * vec4(q, 1.0);
}`;
const FRAG = /* glsl */ `
varying vec2 vQ, vRot; varying vec4 vC, vD; varying float vS, vW;
uniform vec2 uRes; uniform float uGain, uTime; uniform highp sampler3D uVol; uniform vec3 uSunV, uSunE, uStarAmb, uSkyAmb, uUp;
${DEPTH_GLSL}
float puffAt(vec3 p) { return textureLod(uVol, p, 0.0).r * 0.76 + textureLod(uVol, p * 2.3 + 0.31, 0.0).g * 0.24; }
vec3 ramp(float h) { return vec3(1.0, 0.1, 0.01) * smoothstep(0.05, 0.5, h) * 1.2 + vec3(1.0, 0.34, 0.045) * smoothstep(0.32, 0.8, h) * 2.8 + vec3(1.0, 0.75, 0.4) * smoothstep(0.75, 1.3, h) * 5.0; }
void main() {
  float r = length(vQ), room = viewDepth(gl_FragCoord.xy / uRes) - vW, kind = vC.w, age = vD.z;
  if (kind < 0.5) {
    if (r > 1.0) discard;
    float z = sqrt(1.0 - r * r); vec2 q = vec2(vRot.x * vQ.x - vRot.y * vQ.y, vRot.y * vQ.x + vRot.x * vQ.y);
    vec3 sun = vec3(vRot.x * uSunV.x - vRot.y * uSunV.y, vRot.y * uSunV.x + vRot.x * uSunV.y, uSunV.z), at = vec3(q, z * 0.8) * 0.23 + vS * vec3(7.1, 3.7, 5.3) + vec3(0.0, 0.0, age * 0.16);
    float n = puffAt(at), body = (1.0 - r * r) * 1.35 + (n - 0.56) * (2.1 + age) - 0.34 - age * 0.3, a = smoothstep(0.0, 0.62, body) * vD.y * smoothstep(0.0, 0.5, room / vD.w + 0.1);
    if (a < 0.004) discard;
    // Thinner toward the sun than here means this face is lit.
    float lee = puffAt(at + sun * 0.075), lit = clamp(0.42 + (n - lee) * 2.7 + dot(vec3(q, z), sun) * 0.42, 0.0, 1.0), thin = 1.0 - smoothstep(0.0, 0.9, body), back = pow(max(-uSunV.z, 0.0), 3.0) * thin;
    float top = dot(vec3(vQ, z), uUp) * 0.5 + 0.5; vec3 sky = uStarAmb + uSkyAmb * 0.75; sky = mix(sky, vec3(dot(sky, vec3(0.3, 0.5, 0.2))) * vec3(1.06, 1.0, 0.92), 0.6); vec3 c = vC.rgb * (uSunE * (lit * lit * 0.42 + back * 0.35) + sky * (0.45 + 0.75 * top) * (0.7 + 0.6 * n));
    // Fire under it, and in it while it is young.
    float h = vD.x * (0.25 + 1.5 * smoothstep(0.42, 0.72, n)) * (0.7 + 0.5 * z); vec3 fire = ramp(h) + vC.rgb * vec3(3.2, 0.95, 0.22) * max(vD.x, 0.0) * (1.0 - top) * 1.6;
    gl_FragColor = vec4((c + fire * uGain) * a, a); return;
  }
  if (kind < 1.5) {
    float y = vQ.y * 0.5 + 0.5, w = textureLod(uVol, vec3(vQ.x * 0.16 + vS * 3.0, y * 0.22 - uTime * 0.23, vS + uTime * 0.05), 0.0).b - 0.5, x = vQ.x + w * (0.35 + 1.5 * y), n = textureLod(uVol, vec3(x * 0.36 + vS, y * 0.5 - uTime * 0.55, vS * 9.0), 0.0).r;
    float shape = (1.0 - abs(x) / mix(0.72, 0.3, y)) * 0.95 + (n - 0.5) * 1.9 - y * y * 0.95, h = clamp(shape, 0.0, 1.35) * smoothstep(0.0, 0.1, y) * vD.y * smoothstep(1.0, 0.8, abs(vQ.x));
    h *= smoothstep(-0.4, 0.6, room); if (h < 0.01) discard;
    gl_FragColor = vec4(ramp(h) * vC.rgb * uGain, smoothstep(0.1, 0.9, h) * 0.45); return;
  }
  if (kind < 2.5) { if (room < -0.2) discard; float k = (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y); gl_FragColor = vec4(vC.rgb * k * vD.y * uGain, k * 0.2 * vD.y); return; }
  if (r > 1.0) discard;
  float k = pow(1.0 - r, 2.6) * smoothstep(-0.5, 0.5, room / vD.w); gl_FragColor = vec4(vC.rgb * k * vD.y * uGain, 0.0);
}`;

const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(), cam = new THREE.Vector3(), q = new THREE.Quaternion();
export const rnd = (lo: number, hi: number) => lo + (hi - lo) * Math.random();

export class Pall {
  private bits: Bit[] = [];
  private spare: Bit[] = [];
  private base = new THREE.Vector3();
  private at = new THREE.Vector3();
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private bufs: THREE.InstancedBufferAttribute[];
  private group: Floating;
  private time = { value: 0 };
  private gain = { value: 1 };
  private uUp = { value: new THREE.Vector3(0, 1, 0) };
  private day = new Daylight();
  private warm = 4;
  private tick = 0;
  /** Which way the wind blows here, planet axes, m/s. */
  readonly wind = new THREE.Vector3();
  /** Whether a wall stands at a point: for what creeps along streets. Planet axes. */
  wall: (p: THREE.Vector3) => boolean = () => false;

  constructor(private world: World, private body: PlanetBody) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.bufs = ['aA', 'aB', 'aC', 'aD'].map((k) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, t); return t; });
    const { uSunV, uStarAmb } = world.lit, { uSunE, uSkyAmb } = this.day;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...world.pipe.depthUniforms, uTime: this.time, uGain: this.gain, uUp: this.uUp, uVol: { value: world.tex.volume }, uSunV, uSunE, uStarAmb, uSkyAmb }, vertexShader: VERT, fragmentShader: FRAG }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.group = new Floating(world, this.at);
    this.group.add(this.mesh);
    world.fx.add(this.group);
  }
  get count() { return this.bits.length; }
  /** Room left, 0 to 1: whoever makes smoke all day holds back when it runs low. */
  get room() { return 1 - this.bits.length / CAP; }

  /** `p` and `v` in planet axes. */
  puff(p: THREE.Vector3, v: THREE.Vector3, s: PuffSpec) {
    if (this.bits.length >= CAP - 4) return;
    if (!this.bits.length) this.base.copy(p);
    const m = this.spare.pop() ?? ({} as Bit), c = s.rgb ?? WHITE;
    m.kind = s.kind ?? Puff.Smoke; m.x = p.x - this.base.x; m.y = p.y - this.base.y; m.z = p.z - this.base.z; m.vx = v.x; m.vy = v.y; m.vz = v.z;
    m.drag = s.drag ?? 0.8; m.lift = s.lift ?? 0; m.wind = s.wind ?? 0.6; m.t = 0; m.dur = s.dur; m.s0 = s.s0; m.s1 = s.s1; m.r = c[0]; m.g = c[1]; m.b = c[2]; m.alpha = s.alpha ?? 1; m.heat = s.heat ?? 0; m.seed = Math.random(); m.crawl = !!s.crawl; m.d = 0;
    if (s.age) { if (s.age >= m.dur) { this.spare.push(m); return; } up.copy(p).normalize(); m.t = s.age / m.dur; for (let i = 0; i < 12; i++) this.drift(m, s.age / 12); }
    this.bits.push(m);
  }

  update(dt: number, time: number) {
    const B = this.bits, w = this.world;
    this.time.value = time % 300;
    this.gain.value = clamp(Math.pow(0.42 / w.pipe.exposure, 0.75), 0.24, 1.25);
    if (!B.length) { if (this.warm > 0 && this.warm--) { this.mesh.visible = true; this.mesh.geometry.instanceCount = 0; } else this.mesh.visible = false; return; }
    up.copy(this.base).normalize();
    this.tick++;
    if (dt > 0) for (let i = B.length - 1; i >= 0; i--) {
      const m = B[i]!;
      m.t += dt / m.dur;
      if (m.t >= 1) { this.spare.push(m); B[i] = B[B.length - 1]!; B.pop(); continue; }
      if (m.crawl && (this.tick + i) % 6 === 0) this.creep(m);
      this.drift(m, dt);
    }
    this.draw();
  }
  private drift(m: Bit, dt: number) {
    const k = Math.exp(-m.drag * dt), W = m.wind * (1 - k), L = m.lift * dt;
    m.vx = m.vx * k + this.wind.x * W + up.x * L; m.vy = m.vy * k + this.wind.y * W + up.y * L; m.vz = m.vz * k + this.wind.z * W + up.z * L;
    m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
  }
  /** Dust runs along the street rather than through the house. */
  private creep(m: Bit) {
    const v = Math.hypot(m.vx, m.vy, m.vz);
    if (v < 1.5) return;
    a.set(m.x + this.base.x, m.y + this.base.y, m.z + this.base.z);
    b.set(m.vx, m.vy, m.vz).divideScalar(v);
    if (!this.wall(cam.copy(a).addScaledVector(b, 5 + v * 0.3))) return;
    // Left or right, whichever is open; up and over if neither.
    for (const s of m.seed > 0.5 ? [0.9, -0.9, 1.6, -1.6] : [-0.9, 0.9, -1.6, 1.6]) {
      cam.copy(b).applyAxisAngle(up, s);
      if (this.wall(b.clone().copy(a).addScaledVector(cam, 5 + v * 0.3))) continue;
      m.vx = cam.x * v * 0.85; m.vy = cam.y * v * 0.85; m.vz = cam.z * v * 0.85;
      return;
    }
    m.vx = m.vx * 0.3 + up.x * v * 0.4; m.vy = m.vy * 0.3 + up.y * v * 0.4; m.vz = m.vz * 0.3 + up.z * v * 0.4;
  }

  private draw() {
    this.day.update(this.world);
    const B = this.bits, body = this.body, w = this.world;
    this.at.copy(this.base).applyQuaternion(body.quat).add(body.pos);
    this.group.quaternion.copy(body.quat);
    cam.copy(w.camPos).sub(body.pos).applyQuaternion(q.copy(body.quat).invert()).sub(this.base);
    this.uUp.value.copy(up).applyQuaternion(body.quat).applyQuaternion(q.copy(w.camera.quaternion).invert());
    const [A, C, D, E] = this.bufs.map((t) => t.array) as [Float32Array, Float32Array, Float32Array, Float32Array];
    for (const m of B) m.d = (m.x - cam.x) ** 2 + (m.y - cam.y) ** 2 + (m.z - cam.z) ** 2;
    B.sort((p, r) => r.d - p.d);
    let i = 0;
    for (const m of B) {
      const u = m.t, o = i++ * 4, e = 1 - (1 - u) ** 2.4, size = m.s0 + (m.s1 - m.s0) * e, smoke = m.kind === Puff.Smoke;
      A[o] = m.x; A[o + 1] = m.y; A[o + 2] = m.z; A[o + 3] = size;
      const k = m.kind === Puff.Ember ? (1 - u) * (0.7 + 0.3 * Math.sin(m.seed * 90 + u * m.dur * 17)) : 1;
      C[o] = m.r * k; C[o + 1] = m.g * k; C[o + 2] = m.b * k; C[o + 3] = m.kind;
      if (m.kind === Puff.Ember) { D[o] = m.vx * 0.035; D[o + 1] = m.vy * 0.035; D[o + 2] = m.vz * 0.035; } else { D[o] = (m.seed - 0.5) * 1.6; D[o + 1] = 0; D[o + 2] = 0; }
      D[o + 3] = m.seed;
      E[o] = m.heat * Math.exp(-u * m.dur * 0.42) * (1 - u); E[o + 1] = m.alpha * Math.min(1, u * (smoke ? Math.max(6, m.dur * 1.6) : 7) + (smoke ? 0.12 : 0)) * (1 - smoothstep(smoke ? 0.45 : 0.6, 1, u)); E[o + 2] = u; E[o + 3] = smoke ? size * 0.8 : Math.max(size * 0.3, 0.3);
    }
    this.mesh.geometry.instanceCount = i;
    this.mesh.visible = true;
    for (const t of this.bufs) { t.clearUpdateRanges(); t.addUpdateRange(0, i * 4); t.needsUpdate = true; }
    (this.mesh.material.uniforms.uRes!.value as THREE.Vector2).copy(w.pipe.size);
  }
  clear() { this.spare.push(...this.bits); this.bits.length = 0; this.mesh.visible = false; }
  dispose() {
    this.world.fx.remove(this.group);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
const WHITE = [0.4, 0.37, 0.32] as const;
