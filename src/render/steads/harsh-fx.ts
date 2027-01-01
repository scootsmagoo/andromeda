import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { FxFollow } from '../life-mesh';
import { patchLit } from '../lit';
import type { PlanetBody } from '../planet';
import { Seat } from '../seat';
import { DEPTH_GLSL, LIT_PARS } from '../shaders/common';
import type { World } from '../world';

/** Breath, steam, sparks and spores off the animals of poor worlds: one draw for the lot, and the oldest goes when a new one is wanted. Each is written once and flies by itself. */
type V3 = THREE.Vector3;
const CAP = 160, L = new THREE.Vector3();
export class Puffs {
  private g = new THREE.InstancedBufferGeometry(); private a: THREE.InstancedBufferAttribute; private v: THREE.InstancedBufferAttribute; private c: THREE.InstancedBufferAttribute; private mesh: THREE.Mesh; private sky: FxFollow; private u: Record<string, THREE.IUniform>; private i = 0; private at = new THREE.Vector3(1e12, 0, 0); private last = -99; private t = 0; private lo = CAP; private hi = -1;
  constructor(world: World, body: PlanetBody) {
    const g = this.g, at = () => new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aA', (this.a = at())); g.setAttribute('aV', (this.v = at())); g.setAttribute('aC', (this.c = at())); g.instanceCount = CAP; (this.a.array as Float32Array).fill(-99);
    this.u = { ...body.lit, ...world.pipe.depthUniforms, uDetail: { value: world.tex.detail }, uTime: { value: 0 }, uUp: { value: new THREE.Vector3(0, 1, 0) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `attribute vec4 aA, aV, aC; uniform float uTime; uniform vec3 uUp; varying vec2 vQ; varying vec3 vP; varying vec4 vC; varying vec2 vK; void main() {
        float born = aA.w, life = abs(aV.w), a = uTime - born, f = a / max(life, 0.01), spark = step(aV.w, 0.0), size = aC.w; if (f < 0.0 || f >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        // A puff slows down; a spark falls.
        vec3 p = aA.xyz + aV.xyz * (spark > 0.5 ? a : (1.0 - exp(-a * 1.1)) / 1.1) + uUp * (spark > 0.5 ? -2.2 * a * a : 0.18 * a); vec4 v = modelViewMatrix * vec4(p, 1.0); float r = born * 7.0 + a * 0.5; vQ = position.xy; vK = vec2(f, spark); vC = vec4(aC.rgb, fract(born * 3.7)); v.xy += mat2(cos(r), sin(r), -sin(r), cos(r)) * position.xy * size * (spark > 0.5 ? 1.0 - 0.6 * f : 0.5 + 1.9 * f); vP = v.xyz; gl_Position = projectionMatrix * v; }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying vec3 vP; varying vec4 vC; varying vec2 vK; uniform vec2 uRes; uniform sampler2D uDetail; ${LIT_PARS}
        ${DEPTH_GLSL} void main() { float r = length(vQ), gap = viewDepth(gl_FragCoord.xy / uRes) + vP.z; if (r > 1.0 || gap < 0.0) discard;
          if (vK.y > 0.5) { gl_FragColor = vec4(vC.rgb * 4.0 * smoothstep(1.0, 0.1, r) * (1.0 - vK.x), 0.0); return; }
          float n = texture2D(uDetail, vQ * 0.24 + vC.w * 5.0).r, a = smoothstep(1.0, 0.1, r + (n - 0.5) * 1.1) * 0.34 * smoothstep(0.0, 0.12, vK.x) * (1.0 - vK.x) * smoothstep(0.0, 0.4, gap) * smoothstep(0.3, 1.2, -vP.z); vec3 E = sunAt(vP), S = skyAt(vP, vec3(0.0, 1.0, 0.0)); gl_FragColor = vec4(vC.rgb * (E * (0.2 + 0.4 * pow(max(dot(normalize(vP), uSunV), 0.0), 4.0)) + S * 0.4 + 0.012) * 1.3 * a, a); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.visible = false; this.sky = new FxFollow(body.group); this.sky.add(this.mesh); world.fx.add(this.sky);
  }
  /** Planet axes. `size` in metres; a spark has a negative `life` and its own light. */
  puff(p: V3, v: V3, size: number, life: number, c: Rgb) {
    if (p.distanceToSquared(this.at) > 250 * 250) { this.at.copy(p); this.mesh.position.copy(p); (this.u.uUp!.value as V3).copy(p).normalize(); (this.a.array as Float32Array).fill(-99); this.lo = 0; this.hi = CAP - 1; }
    const i = this.i; this.i = (i + 1) % CAP; L.copy(p).sub(this.at); this.a.setXYZW(i, L.x, L.y, L.z, this.t); this.v.setXYZW(i, v.x, v.y, v.z, life); this.c.setXYZW(i, c[0], c[1], c[2], size); this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i); this.last = this.t;
  }
  update(t: number) {
    this.t = t; this.u.uTime!.value = t; this.mesh.visible = t - this.last < 8; if (this.hi < 0) return;
    for (const q of [this.a, this.v, this.c]) { q.clearUpdateRanges(); q.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4); q.needsUpdate = true; } this.lo = CAP; this.hi = -1;
  }
  dispose() { this.sky.removeFromParent(); this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

/** A hole with water in it, where there was neither a minute ago: a ring of thrown-up sand and a dark wet middle. */
export class Hole {
  readonly pos = new THREE.Vector3(); private mesh: THREE.Mesh; private u = { uTime: { value: 0 }, uFull: { value: 0 } };
  constructor(private body: PlanetBody, dir: V3, sand: Rgb) {
    const s = new Seat(body, dir, body.heightAt(dir)), N = 28, M = 9, pos: number[] = [], col: number[] = [], w: number[] = [], idx: number[] = []; this.pos.copy(s.origin);
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const a = (-i / N) * 6.2832, t = j / M, r = 1.9 * t * (1 + 0.1 * Math.sin(a * 3) + 0.05 * Math.sin(a * 7)), x = Math.sin(a) * r, z = Math.cos(a) * r, wet = t < 0.5 ? 1 : 0; pos.push(x, s.ground(x, z) + (wet ? 0.09 : 0.07 + 0.22 * Math.sin(Math.PI * Math.min(1, (t - 0.45) / 0.55)) * (1 + 0.3 * Math.sin(a * 9 + j)) - (t > 0.97 ? 0.1 : 0)), z); const k = 0.5 + 0.4 * t; col.push(...(wet ? [0.01, 0.035, 0.04] : [sand[0] * k, sand[1] * k, sand[2] * k])); w.push(wet); }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const q = j * (N + 1) + i; idx.push(q, q + 1, q + N + 2, q, q + N + 2, q + N + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(w, 1)); g.setIndex(idx); g.computeVertexNormals();
    this.mesh = new THREE.Mesh(g, patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), body.lit, { key: 'harsh-hole', uniforms: this.u, vertPars: 'attribute float aW; varying float vW; varying vec3 vO; uniform float uFull;', vertBegin: 'vW = aW; vO = position; transformed.y -= (1.0 - uFull) * (0.2 + 0.25 * aW);', fragPars: 'varying float vW; varying vec3 vO; uniform float uTime;', rough: 'roughnessFactor = mix(roughnessFactor, 0.04, step(0.5, vW));', normal: 'if (vW > 0.5) { float d = length(vO.xz); normal = normalize(normal + 0.05 * sin(d * 14.0 - uTime * 3.0) * vec3(vO.x, vO.z, 0.0) / max(d, 0.1)); }' }));
    this.mesh.position.copy(s.origin); this.mesh.quaternion.copy(s.quat); this.mesh.receiveShadow = true; body.group.add(this.mesh);
  }
  update(t: number, dt: number) { this.u.uTime.value = t; this.u.uFull.value = Math.min(1, this.u.uFull.value + dt * 0.35); }
  dispose() { this.body.group.remove(this.mesh); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
