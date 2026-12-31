import * as THREE from 'three';
import { TAU, clamp } from '../../core/math';
import { Rng } from '../../core/rng';
import { DEPTH_GLSL } from '../shaders/common';
import { Floating } from '../stationkit';
import type { World } from '../world';
import { SKY_GLSL } from './storm-cloud';

/** Lightning, and other small bright things that a cloud can hide. Metres from an anchor in system space, system axes. */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SEGS = 340, SLOTS = 14;
/** The cloud the light has to come through, if there is one: `turn` from system axes to the storm's own. */
export interface Veil { sky: Record<string, THREE.IUniform>; turn: THREE.Quaternion }
const veil = (v: Veil | null) => (v ? { ...v.sky, uTurn: { value: new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(v.turn)) }, uCamA: { value: V() } } : {});
const VEIL_GLSL = /* glsl */ `
#ifdef VEIL
precision highp sampler3D;
${SKY_GLSL}
uniform mat3 uTurn; uniform vec3 uCamA;
// What is left of a light by the time it is seen from here. Never quite nothing: a flash gets everywhere.
float through(vec3 p) {
  vec3 a = uTurn * uCamA * 0.001, b = uTurn * p * 0.001; float o = 0.0, d = length(b - a);
  for (int i = 0; i < 9; i++) { vec4 f = fieldAt(mix(a, b, (float(i) + 0.5) / 9.0)); o += clamp(f.r * 1.3 + 0.1, 0.0, 1.0) * 1.1 + f.a * 0.22; }
  return exp(-min(o / 9.0 * d, 12.0));
}
#else
float through(vec3 p) { return 1.0; }
#endif`;

export interface BoltSpec { a: V3; b: V3; /** Metres through the white part. */ width: number; rgb: readonly [number, number, number]; /** How many arms it throws out, and how crooked it is, both 1 as they come. */ arms?: number; jag?: number; /** Seconds to get there, and to be gone. */ grow?: number; life?: number; /** Only a warning: a thread with sparks running along it, until it is let go. */ thread?: boolean; /** Stays lit until it is stopped. */ hold?: boolean; power?: number; seed?: number }
export interface Bolt { spec: BoltSpec; slot: number; t: number; /** How bright it is just now, 0 to 1 and a bit. */ level: number; /** Threads: how near it is to going off. */ k: number; done: boolean; again: number[] }

/** The way lightning goes from one place to another: points, thickness along it, and arms. */
export function crook(r: Rng, a: V3, b: V3, jag: number, arms: number, add: (p: V3, q: V3, w0: number, w1: number, t0: number, t1: number, arm: number) => void, room: number) {
  let left = room; const grow = (p: V3, q: V3, deep: number, w: number, w2: number, t0: number, t1: number, arm: number, kids: number) => {
    const n = 1 << deep, P: V3[] = Array.from({ length: n + 1 }, () => V()), L = p.distanceTo(q); P[0]!.copy(p); P[n]!.copy(q); const d = V().copy(q).sub(p).normalize(), u = V(d.y, d.z, d.x).cross(d).normalize(), v = V().crossVectors(d, u);
    for (let s = n, amp = L * 0.105 * jag; s > 1; s >>= 1, amp *= 0.56) for (let i = 0; i < n; i += s) { const x = r.range(-1, 1) * amp, y = r.range(-1, 1) * amp; P[i + s / 2]!.copy(P[i]!).add(P[i + s]!).multiplyScalar(0.5).addScaledVector(u, x).addScaledVector(v, y); }
    for (let i = 0; i < n && left > 0; i++, left--) add(P[i]!, P[i + 1]!, w + (w2 - w) * (i / n), w + (w2 - w) * ((i + 1) / n), t0 + (t1 - t0) * (i / n), t0 + (t1 - t0) * ((i + 1) / n), arm);
    for (let k = 0; k < kids && left > 8; k++) {
      const i = 1 + Math.floor(r.range(0.04, 0.9) * (n - 2)), at = P[i]!, h = r.range(0, TAU), out = V().copy(d).multiplyScalar(r.range(0.5, 1.1)).addScaledVector(u, Math.cos(h) * r.range(0.4, 0.95)).addScaledVector(v, Math.sin(h) * r.range(0.4, 0.95)).normalize().multiplyScalar(L * r.range(0.1, 0.32));
      const t = t0 + (t1 - t0) * (i / n); grow(at, out.add(at), Math.max(2, deep - 2), w * 0.5, w * 0.1, t, Math.min(1, t + 0.25), arm + 1, arm < 1 ? 2 : 0);
    }
  };
  grow(a, b, 6, 1, 1, 0, 1, 0, Math.round(7 * arms));
}

export class Bolts {
  readonly live: Bolt[] = []; private group: Floating; private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private at: THREE.InstancedBufferAttribute[]; private state = Array.from({ length: SLOTS }, () => new THREE.Vector4()); private tint = Array.from({ length: SLOTS }, () => new THREE.Vector4()); private time = { value: 0 }; private r = new Rng(1); private cam: V3 | null;
  constructor(private world: World, private anchor: V3, v: Veil | null) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const own = veil(v); this.cam = (own as { uCamA?: { value: V3 } }).uCamA?.value ?? null;
    this.at = ['aP', 'aQ', 'aT'].map((k) => { const q = new THREE.InstancedBufferAttribute(new Float32Array(SEGS * SLOTS * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, q); return q; });
    const m = new THREE.ShaderMaterial({ defines: v ? { VEIL: 1 } : {}, uniforms: { ...world.pipe.depthUniforms, ...own, uB: { value: this.state }, uC: { value: this.tint }, uTime: this.time }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aP, aQ, aT; uniform vec4 uB[${SLOTS}], uC[${SLOTS}]; uniform vec2 uRes; uniform float uTime; varying vec3 vC, vQ; varying vec2 vW; varying float vZ;
        ${VEIL_GLSL}
        void main() {
          int s = int(aT.z + 0.5); vec4 B = uB[s], C = uC[s]; float thread = B.w, arm = aT.w, t = mix(aT.x, aT.y, position.y);
          float lit = aT.x > B.x ? 0.0 : (arm < 0.5 ? B.y : B.z / (0.6 + arm)); if (B.x < 1.0) lit *= 0.35 + 2.2 * exp(-(B.x - t) * 22.0);
          if (thread > 0.5) { float run = fract(t * 2.0 - uTime * (0.6 + B.z) + 0.13); lit = B.y * (0.5 + 2.4 * pow(run, 7.0) + 0.9 * step(0.93, fract(sin(floor(t * 90.0) + floor(uTime * 17.0) * 7.1) * 43758.5))); }
          vec3 a = (modelViewMatrix * vec4(aP.xyz, 1.0)).xyz, b = (modelViewMatrix * vec4(aQ.xyz, 1.0)).xyz; float near = -1.0;
          if (lit < 0.004 || (a.z > near && b.z > near)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          if (a.z > near) a = mix(b, a, (b.z - near) / (b.z - a.z)); if (b.z > near) b = mix(a, b, (a.z - near) / (a.z - b.z));
          vec3 p = mix(a, b, position.y), d = b - a; float L = max(length(d), 1e-3), far = max(length(p), 1.0), px = 2.0 * far / (projectionMatrix[1][1] * uRes.y); d /= L;
          float core = mix(aP.w, aQ.w, position.y), thick = max(min(core, far * 0.008), px * 0.7), wide = max(min(thick * 13.0, far * 0.13), px * 5.0); vec3 side = cross(d, p); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0);
          p += side * position.x * wide + d * (position.y * 2.0 - 1.0) * wide * 0.5;
          vQ = vec3(position.x * wide, position.y * (L + wide) - wide * 0.5, L); vW = vec2(thick, wide); vZ = -p.z;
          vC = C.rgb * lit * C.w * min(1.0, 0.25 + core / thick) * through(mix(aP.xyz, aQ.xyz, 0.5)); gl_Position = projectionMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC, vQ; varying vec2 vW; varying float vZ; uniform vec2 uRes; ${DEPTH_GLSL}
        void main() {
          float over = max(max(-vQ.y, vQ.y - vQ.z), 0.0), r = length(vec2(vQ.x, over)), e = r / vW.y; if (e >= 1.0) discard;
          float room = viewDepth(gl_FragCoord.xy / uRes) - vZ; if (room < -2.0) discard;
          float c = exp(-r * r / (vW.x * vW.x)), h = exp(-e * 5.5) * (1.0 - e) * (1.0 - e);
          gl_FragColor = vec4((mix(vC, vec3(dot(vC, vec3(0.34))), 0.6) * c * 9.0 + vC * h * 1.1) * smoothstep(-2.0, 30.0, room + 12.0), 0.0);
        }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.group = new Floating(world, anchor); this.group.add(this.mesh); world.fx.add(this.group); g.instanceCount = 0;
  }
  add(o: BoltSpec): Bolt {
    const used = new Set(this.live.map((b) => b.slot)); let slot = 0; while (used.has(slot) && slot < SLOTS) slot++;
    if (slot >= SLOTS) { const old = this.live.filter((b) => !b.spec.thread).sort((p, q) => p.level - q.level)[0] ?? this.live[0]!; slot = old.slot; old.done = true; this.live.splice(this.live.indexOf(old), 1); }
    const s: Bolt = { spec: o, slot, t: 0, level: 0, k: 0, done: false, again: [] }; this.r = new Rng(o.seed ?? Math.floor(Math.random() * 1e9)); this.lay(s); for (let i = 0, t = 0; i < 4; i++) { t += this.r.range(0.06, 0.17); s.again.push(t); }
    this.live.push(s); this.step(s, 0); return s;
  }
  private lay(s: Bolt) {
    const [P, Q, T] = this.at as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute], o = s.spec, w = o.width; let i = s.slot * SEGS; const end = i + SEGS;
    crook(this.r, o.a, o.b, (o.jag ?? 1) * (o.thread ? 0.22 : 1), o.thread ? 0 : o.arms ?? 1, (p, q, w0, w1, t0, t1, arm) => { P.setXYZW(i, p.x, p.y, p.z, w * w0); Q.setXYZW(i, q.x, q.y, q.z, w * w1); T.setXYZW(i, t0, t1, s.slot, arm); i++; }, SEGS);
    for (; i < end; i++) { T.setXYZW(i, 9, 9, s.slot, 9); P.setXYZW(i, 0, 0, 0, 0); Q.setXYZW(i, 0, 0, 0, 0); }
    for (const a of this.at) { a.addUpdateRange(s.slot * SEGS * 4, SEGS * 4); a.needsUpdate = true; }
  }
  /** Moves the ends of one: it finds itself a new way there. */
  move(s: Bolt, a: V3, b: V3) { s.spec.a.copy(a); s.spec.b.copy(b); this.r = new Rng(Math.floor(Math.random() * 1e9)); this.lay(s); }
  private step(s: Bolt, dt: number) {
    const o = s.spec, g = o.grow ?? 0.16, life = o.life ?? 0.9, S = this.state[s.slot]!, C = this.tint[s.slot]!; s.t += dt; C.set(o.rgb[0], o.rgb[1], o.rgb[2], o.power ?? 1);
    if (o.thread) { s.level = Math.min(1, s.t * 1.6) * (0.35 + 0.65 * s.k); S.set(2, s.level, s.k * 1.6, 1); return; }
    const u = s.t - g; if (o.hold && u >= 0) { s.level = 0.8 + 0.2 * Math.sin(s.t * 71) * Math.sin(s.t * 23); S.set(2, s.level, s.level * 0.7, 0); return; } if (u < 0) { s.level = 0.16; S.set(clamp(s.t / g, 0, 0.999), 0.55, 0.5, 0); return; }
    let v = Math.exp(-u * 11), w = v; for (const [i, t] of s.again.entries()) if (u > t) { const k = Math.exp(-(u - t) * 13) * (0.85 - i * 0.13); v = Math.max(v, k); w = Math.max(w, k * 0.3); }
    const fade = clamp((life - u) / 0.25, 0, 1); s.level = v * fade; S.set(2, s.level, w * fade, 0); if (u > life) s.done = true;
  }
  stop(s: Bolt) { s.done = true; }
  update(dt: number, time: number) {
    this.time.value = time % 600; if (this.cam) this.cam.copy(this.world.camPos).sub(this.anchor); let top = 0;
    for (let i = this.live.length - 1; i >= 0; i--) { const s = this.live[i]!; this.step(s, dt); if (s.done) { this.live.splice(i, 1); this.state[s.slot]!.set(0, 0, 0, 0); } else top = Math.max(top, s.slot + 1); }
    this.mesh.geometry.instanceCount = top * SEGS;
  }
  /** Drawn once with nothing in it, so that the first one does not wait for a shader. */
  dispose() { this.group.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.live.length = 0; }
}

const LAMPS = 90;
/** Glows: lamps, and balls of living light (`ball` above 0). Laid out afresh every frame. */
export class Lamps {
  private n = 0; private group: Floating; private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private time = { value: 0 }; private cam: V3 | null; private rel = V();
  constructor(private world: World, private anchor: V3, v: Veil | null) {
    const g = new THREE.InstancedBufferGeometry(), at = (k: string) => { const q = new THREE.InstancedBufferAttribute(new Float32Array(LAMPS * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, q); return q; }; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = at('aA'); this.b = at('aB');
    const own = veil(v); this.cam = (own as { uCamA?: { value: V3 } }).uCamA?.value ?? null;
    const m = new THREE.ShaderMaterial({ defines: v ? { VEIL: 1 } : {}, uniforms: { ...world.pipe.depthUniforms, uNoise: { value: world.tex.volume }, ...own, uTime: this.time }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: /* glsl */ `attribute vec4 aA, aB; uniform vec2 uRes; varying vec2 vQ; varying vec4 vC; varying vec2 vW; ${VEIL_GLSL}
        void main() { vec3 o = (modelViewMatrix * vec4(aA.xyz, 1.0)).xyz; float far = max(length(o), 1.0), px = 2.0 * far / (projectionMatrix[1][1] * uRes.y), s = max(aA.w, px * 2.4); if (o.z > -1.0 || aA.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vQ = position.xy; vC = vec4(aB.rgb * pow(aA.w / s, 1.2) * through(aA.xyz) * smoothstep(0.02, 0.35, far / aA.w), aB.w); vW = vec2(-o.z, aA.w); gl_Position = projectionMatrix * vec4(o + vec3(position.xy * s, 0.0), 1.0); }`,
      fragmentShader: /* glsl */ `precision highp sampler3D; varying vec2 vQ; varying vec4 vC; varying vec2 vW; uniform vec2 uRes; uniform float uTime; uniform sampler3D uNoise; ${DEPTH_GLSL}
        void main() { float r = length(vQ); if (r >= 1.0) discard; float room = viewDepth(gl_FragCoord.xy / uRes) - vW.x, k;
          if (vC.w < 0.001) { k = exp(-r * r * 60.0) * 3.0 + exp(-r * 6.0) * 0.5 * (1.0 - r); k *= smoothstep(-0.2, 0.05, room / vW.y); gl_FragColor = vec4(vC.rgb * k, 0.0); return; }
          // A ball of it: threads crawling over a skin, a hot middle, and a glow all round.
          float R = r / 0.42; vec3 c = vec3(0.0);
          if (R < 1.0) { float z = sqrt(1.0 - R * R); for (int i = 0; i < 2; i++) { vec3 n = vec3(vQ / 0.42, i == 0 ? z : -z); float w = uTime * 0.13 + vC.w * 3.7, a = textureLod(uNoise, n * 0.23 + vec3(w, vC.w, -w * 0.7), 0.0).b, b = textureLod(uNoise, n * 0.41 + vec3(-w, w * 0.6, vC.w), 0.0).a; float t = exp(-abs(a - 0.5) * 46.0) + exp(-abs(b - 0.5) * 38.0) * 0.6; c += vC.rgb * t * (i == 0 ? 2.6 : 1.0); } c += vC.rgb * (0.25 + 0.7 * pow(1.0 - z, 2.0)) + vec3(dot(vC.rgb, vec3(0.34))) * exp(-R * R * 7.0) * 2.4; }
          c += vC.rgb * exp(-max(R - 1.0, 0.0) * 3.4) * step(1.0, R) * 0.9 * (1.0 - r); gl_FragColor = vec4(c * smoothstep(-0.25, 0.1, room / vW.y), 0.0); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.group = new Floating(world, anchor); this.group.add(this.mesh); world.fx.add(this.group); g.instanceCount = 0;
  }
  reset() { this.n = 0; }
  /** `p` in system space. */
  add(p: V3, size: number, r: number, g: number, b: number, ball = 0) { if (this.n >= LAMPS) return; const q = this.rel.copy(p).sub(this.anchor), i = this.n++; this.a.setXYZW(i, q.x, q.y, q.z, size); this.b.setXYZW(i, r, g, b, ball); }
  flush(time: number) { this.time.value = time % 600; if (this.cam) this.cam.copy(this.world.camPos).sub(this.anchor); this.mesh.geometry.instanceCount = this.n; for (const q of [this.a, this.b]) { q.clearUpdateRanges(); q.addUpdateRange(0, this.n * 4); q.needsUpdate = this.n > 0; } }
  dispose() { this.group.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** Drops and rags of cloud going by, near enough to feel the speed. They go round and round in a box about the camera. */
export class Drops {
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private go = V(); private group: Floating; readonly light = new THREE.Color(1, 1, 1); /** Rags, 0 to 1; drops the same. */ rags = 0; wet = 0;
  constructor(private world: World, private anchor: V3) {
    const lots = { least: 150, low: 260, medium: 420, high: 640 }[world.tier], rags = { least: 14, low: 22, medium: 36, high: 48 }[world.tier], r = new Rng(77), D = new Float32Array((lots + rags) * 4);
    for (let i = 0; i < lots + rags; i++) { D[i * 4] = r.next(); D[i * 4 + 1] = r.next(); D[i * 4 + 2] = r.next(); D[i * 4 + 3] = (i < lots ? 0 : 1) + r.range(0.05, 0.95); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aA', new THREE.InstancedBufferAttribute(D, 4)); g.instanceCount = lots + rags;
    const m = new THREE.ShaderMaterial({ uniforms: { ...world.pipe.depthUniforms, uNoise: { value: world.tex.volume }, uOff: { value: V() }, uOff2: { value: V() }, uGo: { value: V() }, uLight: { value: this.light }, uK: { value: new THREE.Vector2() } }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `attribute vec4 aA; uniform vec3 uOff, uOff2, uGo; uniform vec2 uRes, uK; varying vec2 vQ; varying vec3 vK;
        void main() { float rag = step(1.0, aA.w), h = fract(aA.w), L = rag > 0.5 ? 2400.0 : 620.0; vec3 p = (fract(aA.xyz - (rag > 0.5 ? uOff2 : uOff)) - 0.5) * L; vec3 o = (viewMatrix * vec4(p, 1.0)).xyz; float far = length(o), a = smoothstep(0.5, 0.36, far / L); vQ = position.xy;
          if (rag > 0.5) { float s = 90.0 + 230.0 * h; a *= uK.x * smoothstep(s * 0.35, s * 1.6, far) * 0.5; if (o.z > -20.0 || a < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vK = vec3(a, h, -o.z); gl_Position = projectionMatrix * vec4(o + vec3(position.xy * s, 0.0), 1.0); return; }
          vec3 e = mat3(viewMatrix) * uGo, d = e + vec3(0.0, 0.0, 1e-3); a *= uK.y * smoothstep(8.0, 40.0, far); float px = 2.0 * far / (projectionMatrix[1][1] * uRes.y), w = 0.10 + 0.14 * h, W = max(w, px * 0.9); vec3 side = cross(d, o); side /= max(length(side), 1e-4); o += side * position.x * W + d * position.y * 0.5 + normalize(d) * position.y * W;
          if (o.z > -1.0 || a < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vK = vec3(a * min(1.0, w / W * 1.6), -1.0, -o.z); gl_Position = projectionMatrix * vec4(o, 1.0); }`,
      fragmentShader: /* glsl */ `precision highp sampler3D; varying vec2 vQ; varying vec3 vK; uniform vec2 uRes; uniform vec3 uLight; uniform sampler3D uNoise; ${DEPTH_GLSL}
        void main() { float room = viewDepth(gl_FragCoord.xy / uRes) - vK.z; if (vK.y < 0.0) { float k = (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y) * vK.x * step(0.0, room); gl_FragColor = vec4(uLight * k * 1.5, k * 0.4); return; }
          float r = length(vQ); if (r >= 1.0) discard; float n = textureLod(uNoise, vec3(vQ * 0.24 + vK.y * 7.0, vK.y), 0.0).r * 0.7 + textureLod(uNoise, vec3(vQ * 0.6 - vK.y * 5.0, vK.y), 0.0).g * 0.3, k = smoothstep(0.42, 0.8, n + (1.0 - r) * 0.42 - 0.12) * (1.0 - r * r) * vK.x * smoothstep(0.0, 90.0, room); gl_FragColor = vec4(uLight * (0.6 + n * 0.5) * k * 0.55, k); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.group = new Floating(world, world.camPos); this.group.add(this.mesh); world.fx.add(this.group);
    // The camera has only been put where it is by the time it is drawn.
    this.mesh.onBeforeRender = () => { const c = this.world.camPos, u = m.uniforms, w = (L: number, o: V3) => { const k = (v: number, a0: number) => { const q = (v - a0) / L; return q - Math.floor(q); }; o.set(k(c.x, this.anchor.x), k(c.y, this.anchor.y), k(c.z, this.anchor.z)); }; w(620, u.uOff!.value as V3); w(2400, u.uOff2!.value as V3); (u.uK!.value as THREE.Vector2).set(this.rags, this.wet); m.uniformsNeedUpdate = true; };
  }
  update(vel: V3) { this.go.copy(vel).multiplyScalar(0.018).clampLength(0.2, 60); (this.mesh.material.uniforms.uGo!.value as V3).copy(this.go); this.mesh.visible = this.rags + this.wet > 0.01; }
  dispose() { this.group.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
