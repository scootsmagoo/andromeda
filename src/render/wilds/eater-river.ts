import * as THREE from 'three';
import { DEPTH_GLSL, NOISE_GLSL } from '../shaders/common';
import { Floating } from '../stationkit';
import type { World } from '../world';
import { ADD, type Body } from './eater-body';
import { SUN, type River } from './eater-shape';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** A sun, being drunk. Two skins of fire one inside the other, and threads in it, all going the one way. */
export class Fire {
  readonly u = { /** How far along it has caught, kilometres, and how bright. */ uFront: { value: -1e4 }, uK: { value: 1 }, /** Which way it runs: 1 in, -1 home. */ uFlow: { value: 0 }, /** Nothing beyond here but what was left. */ uEnd: { value: 1e5 }, uIn: { value: 0 } };
  private meshes: THREE.Mesh[] = [];
  constructor(world: World, body: Body, r: River) {
    const many = { least: [260, 10], low: [340, 12], medium: [520, 18], high: [620, 24] }[world.tier] as [number, number], x = V(), y = V(), p = V(), t = V(), up = V(0, 1, 0);
    for (const [k, core] of [[1, 0], [0.42, 1]] as const) {
      const P: number[] = [], N: number[] = [], S: number[] = [], I: number[] = []; x.set(1, 0, 0);
      for (let i = 0; i <= many[0]; i++) { const s = (i / many[0]) ** 0.8 * r.long, w = r.on(s, p, t) * k; x.addScaledVector(t, -x.dot(t)); if (x.lengthSq() < 1e-6) x.crossVectors(up, t); x.normalize(); y.crossVectors(t, x); for (let j = 0; j <= many[1]; j++) { const a = (j / many[1]) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), nx = x.x * c + y.x * q, ny = x.y * c + y.y * q, nz = x.z * c + y.z * q; P.push(p.x + nx * w, p.y + ny * w, p.z + nz * w); N.push(nx, ny, nz); S.push(s, c, q); } }
      const n = many[1] + 1; for (let i = 0; i < many[0]; i++) for (let j = 0; j < many[1]; j++) { const q = i * n + j; I.push(q, q + n, q + 1, q + 1, q + n, q + n + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 3)); g.setIndex(I);
      const m = new THREE.ShaderMaterial({ ...ADD, uniforms: { ...body.u, ...this.u }, defines: { CORE: core },
        vertexShader: `attribute vec3 aS; varying vec3 vS, vN, vE; varying float vZ; uniform float uT; void main() { vS = aS; vec3 p = position + normal * (sin(aS.x * 0.33 - uT * 2.0 + aS.y * 2.0) * 0.16 + sin(aS.x * 0.9 - uT * 4.0 + aS.z * 3.0) * 0.07); vec4 v = modelViewMatrix * vec4(p, 1.0); vE = v.xyz; vZ = -v.z; vN = mat3(modelViewMatrix) * normal; gl_Position = projectionMatrix * v; }`,
        fragmentShader: `varying vec3 vS, vN, vE; varying float vZ; uniform vec2 uRes; uniform float uT, uFront, uK, uFlow, uEnd, uIn;\n${NOISE_GLSL}\n${DEPTH_GLSL}
          void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vZ) discard; float s = vS.x, lit = smoothstep(uFront, uFront - 26.0, s) * smoothstep(uEnd, uEnd - 30.0, s); if (lit <= 0.0) discard; float f = abs(dot(normalize(vN), normalize(vE))), px = length(vE) * 0.00001;
            vec2 a = vS.yz; float z = s - uFlow; float n = vnoise(vec3(a * 1.6, z * 0.11)) * 0.55 + vnoise(vec3(a * 4.2 + 7.0, z * 0.27)) * 0.45, h = vnoise(vec3(a * 11.0, z * 0.5)), y = vnoise(vec3(a * 34.0, z * 1.3 - 3.0));
            float near = smoothstep(0.35, 0.02, px), d = smoothstep(0.3, 0.8, n * 0.72 + 0.28 * mix(0.5, h, near) + 0.16 * (y - 0.5) * smoothstep(0.1, 0.005, px)), edge = mix(pow(f, 1.4), 1.0, uIn);
            #if CORE
              vec3 c = mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.86, 0.6), d) * (0.25 + 1.5 * d * d) * edge * mix(1.0, 0.16, uIn);
            #else
              vec3 c = mix(vec3(0.5, 0.03, 0.09), vec3(1.0, 0.42, 0.1), d) * (0.1 + 1.15 * d) * edge; { float e2 = smoothstep(0.25, 0.85, 0.5 * n + 0.3 * h + 0.45 * d * y); c = mix(c, mix(vec3(0.42, 0.01, 0.05), vec3(1.5, 0.52, 0.09), e2) * (0.06 + 1.1 * e2 * e2) + vec3(1.3, 0.9, 0.5) * pow(e2, 7.0) * 0.9, uIn); } c += vec3(0.9, 0.12, 0.25) * 0.1 * (1.0 - f) * (1.0 - uIn);
            #endif
            float head = exp(-pow((s - uFront + 20.0) * 0.06, 2.0)); c *= 1.0 + 1.6 * head; gl_FragColor = vec4(c * uK * lit * smoothstep(60.0, 900.0, vZ), 0.0); }` });
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = -2; body.fx.add(o); this.meshes.push(o);
    }
  }
  set seen(b: boolean) { for (const m of this.meshes) m.visible = b; }
  dispose() { for (const m of this.meshes) { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }
}

/** What it has pulled loose of the sun and not got round to: a great ragged shine, far off behind it, to see the shape of it against. */
export class Halo {
  readonly u = { uK: { value: 0 } }; private mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  constructor(body: Body) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...ADD, uniforms: { ...body.u, ...this.u }, vertexShader: `varying vec2 vQ; varying float vZ; void main() { vQ = position.xy; vec4 v = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); v.xy += position.xy * 760e3; vZ = -v.z; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `varying vec2 vQ; varying float vZ; uniform vec2 uRes; uniform float uT, uK;\n${NOISE_GLSL}\n${DEPTH_GLSL}\nvoid main() { float r = length(vQ); if (r > 1.0 || viewDepth(gl_FragCoord.xy / uRes) < vZ) discard; vec2 w = vQ / max(r, 1e-4); float a = vnoise(vec3(w * 3.2, r * 2.0 - uT * 0.05)) * 0.6 + vnoise(vec3(w * 11.0, r * 3.5 - uT * 0.11)) * 0.4, ray = smoothstep(0.25, 0.8, a), f = 1.0 - r; f *= f; float core = exp(-r * r * 90.0);
        vec3 c = mix(vec3(0.5, 0.04, 0.08), vec3(1.0, 0.45, 0.14), f) * f * (0.1 + 0.9 * ray * (0.35 + f)) + vec3(1.0, 0.62, 0.3) * core * 0.9 + vec3(0.9, 0.3, 0.1) * exp(-pow((r - 0.2 - 0.09 * a) * 16.0, 2.0)) * 0.35; gl_FragColor = vec4(c * uK, 0.0); }` }));
    this.mesh.frustumCulled = false; this.mesh.position.copy(SUN).multiplyScalar(1400); this.mesh.renderOrder = -3; body.fx.add(this.mesh);
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** What goes by the window: a box of specks that goes about with the eye, each coming back in at the far side, drawn out by speed. */
export class Motes {
  readonly u = { uOff: { value: V() }, uGo: { value: V(0, 0, 1) }, uBox: { value: 900 }, uC: { value: new THREE.Color(1, 1, 1) } }; private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private gone = V();
  constructor(world: World, n: number) {
    const g = new THREE.InstancedBufferGeometry(), A = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) A[i] = Math.random(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: { ...world.pipe.depthUniforms, ...this.u }, vertexShader: `attribute vec4 aA; uniform vec3 uOff, uGo; uniform float uBox; uniform vec2 uRes; varying vec2 vQ; varying float vK, vZ, vR; void main() { vec3 p = (fract(aA.xyz - uOff) - 0.5) * uBox; vec4 a = viewMatrix * vec4(p, 0.0), b = viewMatrix * vec4(p + uGo, 0.0); if (a.z > -2.0 || b.z > -2.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec3 d = b.xyz - a.xyz, m = mix(a.xyz, b.xyz, position.y), s = cross(d, m); float l = length(s), px = 2.0 * length(m) / (projectionMatrix[1][1] * uRes.y); s = l > 1e-5 ? s / l : vec3(1.0, 0.0, 0.0); float w = max(0.35 + 0.9 * aA.w * aA.w, 0.9 * px); m += s * position.x * w; vR = length(d) < w * 2.0 ? 1.0 : 0.0; if (length(d) < w) m.y += (position.y - 0.5) * w * 2.0; vQ = vec2(position.x, position.y * 2.0 - 1.0); vZ = -m.z; vK = smoothstep(0.5, 0.3, length(p) / uBox) * smoothstep(8.0, 70.0, vZ) * (0.3 + aA.w); gl_Position = projectionMatrix * vec4(m, 1.0); }`,
    fragmentShader: `varying vec2 vQ; varying float vK, vZ, vR; uniform vec3 uC; uniform vec2 uRes;\n${DEPTH_GLSL}\nvoid main() { if (viewDepth(gl_FragCoord.xy / uRes) < vZ) discard; float k = (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y * vQ.y * vQ.y); float o = max(0.0, 1.0 - dot(vQ, vQ)); k = mix(k, o * o, vR); gl_FragColor = vec4(uC * k * vK, 0.0); }` })); this.mesh.frustumCulled = false; world.fx.add(this.mesh);
  }
  /** `air`: how what they are in is going, metres a second. */
  update(dt: number, cam: V3, vel: V3, air: V3) { const B = this.u.uBox.value; this.gone.addScaledVector(air, dt); const o = this.u.uOff.value; const f = (x: number) => { const q = (x / B) % 1; return q < 0 ? q + 1 : q; }; o.set(f(cam.x - this.gone.x), f(cam.y - this.gone.y), f(cam.z - this.gone.z)); this.u.uGo.value.copy(vel).sub(air).multiplyScalar(-0.03).clampLength(0, 160); }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** Lines of light, any number, filled from nothing every frame: ropes, trails, beams, the threads that hold it shut. System space. */
export class Lines {
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private A; private B; private C; private hold: Floating; private ref = V(); n = 0;
  constructor(world: World, readonly cap: number) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const at = (k: string) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.A = at('aA'); this.B = at('aB'); this.C = at('aC'); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: world.pipe.depthUniforms, vertexShader: `attribute vec4 aA, aB, aC; uniform vec2 uRes; varying vec2 vQ; varying vec3 vC; varying float vZ; void main() { vec4 a = modelViewMatrix * vec4(aA.xyz, 1.0), b = modelViewMatrix * vec4(aB.xyz, 1.0); if (a.z > -1.0 && b.z > -1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } if (a.z > -1.0) a = mix(b, a, clamp((b.z + 1.0) / (b.z - a.z), 0.0, 1.0)); else if (b.z > -1.0) b = mix(a, b, clamp((a.z + 1.0) / (a.z - b.z), 0.0, 1.0));
      vec3 m = mix(a.xyz, b.xyz, position.y), s = cross(b.xyz - a.xyz, m); float l = length(s), px = 2.0 * length(m) / (projectionMatrix[1][1] * uRes.y), r = mix(aA.w, aB.w, position.y), w = max(r, 1.2 * px); s = l > 1e-5 ? s / l : vec3(1.0, 0.0, 0.0); m += s * position.x * w; vC = aC.rgb * min(1.0, 0.25 + r / w) * mix(1.0, aC.w, position.y); vQ = vec2(position.x, position.y); vZ = -m.z; gl_Position = projectionMatrix * vec4(m, 1.0); }`,
    fragmentShader: `varying vec2 vQ; varying vec3 vC; varying float vZ; uniform vec2 uRes;\n${DEPTH_GLSL}\nvoid main() { if (viewDepth(gl_FragCoord.xy / uRes) < vZ - 20.0) discard; float x = abs(vQ.x), k = exp(-x * x * 40.0) * 1.2 + exp(-x * 4.0) * 0.28 * (1.0 - x); gl_FragColor = vec4(vC * k, 0.0); }` })); this.mesh.frustumCulled = false; this.hold = new Floating(world, this.ref); this.hold.add(this.mesh); world.fx.add(this.hold);
  }
  begin(cam: V3) { this.n = 0; this.ref.copy(cam); }
  /** `fade`: how bright the far end is next to the near one. */
  add(a: V3, b: V3, r0: number, r1: number, cr: number, cg: number, cb: number, fade = 1) { if (this.n >= this.cap) return; const i = this.n++, o = this.ref; this.A.setXYZW(i, a.x - o.x, a.y - o.y, a.z - o.z, r0); this.B.setXYZW(i, b.x - o.x, b.y - o.y, b.z - o.z, r1); this.C.setXYZW(i, cr, cg, cb, fade); }
  flush() { this.mesh.geometry.instanceCount = this.n; this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true; }
  dispose() { this.hold.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
/** Lumps of something, thrown about: ice off the top of a comet, rock out of a belt. System space. */
export class Lumps {
  private mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private hold: Floating; private ref = V(); private m = new THREE.Matrix4(); private s = V(); private p = V(); n = 0;
  constructor(world: World, readonly cap: number, rgb: readonly [number, number, number], ice: number) {
    const g = new THREE.IcosahedronGeometry(1, 2), P = g.getAttribute('position'); for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + 0.2 * Math.sin(x * 4 + y * 2.3) * Math.sin(z * 3.7 + 1) + 0.12 * Math.sin(y * 7 + x * 5); P.setXYZ(i, x * k, y * k * 0.85, z * k); } g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { uNil: { value: 0 }, uSun: { value: V(0, 1, 0) }, uC: { value: V(...rgb) }, uIce: { value: ice } }, vertexShader: `${'#include <common>\n#include <logdepthbuf_pars_vertex>\n'}varying vec3 vN, vO, vV; void main() { vO = position + float(gl_InstanceID); mat4 m = modelViewMatrix * instanceMatrix; vec4 v = m * vec4(position, 1.0); vN = normalize(mat3(m) * normal); vV = v.xyz; gl_Position = projectionMatrix * v;\n#include <logdepthbuf_vertex>\n}`,
      fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\nvarying vec3 vN, vO, vV; uniform vec3 uSun, uC; uniform float uIce;\n${NOISE_GLSL}\nvoid main() {\n#include <logdepthbuf_fragment>\n float d = vnoise(vO * 5.0) * 0.6 + vnoise(vO * 15.0) * 0.4; vec3 n = normalize(normalize(vN) + (vec3(vnoise(vO * 7.0), vnoise(vO * 7.0 + 9.0), vnoise(vO * 7.0 + 21.0)) - 0.5) * 0.9); vec3 s = normalize(mat3(viewMatrix) * uSun); float k = max(dot(n, s), 0.0), r = pow(1.0 - abs(dot(n, normalize(vV))), 2.5); gl_FragColor = vec4(uC * (0.25 + d) * (0.14 + 1.1 * k) + uIce * vec3(0.3, 0.6, 0.9) * (r * 0.6 + 0.18 * (1.0 - k)) + (1.0 - uIce) * vec3(0.5, 0.14, 0.05) * r * 0.3, 1.0); }` }), cap); this.mesh.frustumCulled = false; this.hold = new Floating(world, this.ref); this.hold.add(this.mesh); world.scene.add(this.hold);
  }
  begin(cam: V3, sun: V3) { this.n = 0; this.ref.copy(cam); this.mesh.material.uniforms.uSun!.value.copy(sun); }
  add(p: V3, q: THREE.Quaternion, r: number) { if (this.n >= this.cap || r <= 0) return; this.mesh.setMatrixAt(this.n++, this.m.compose(this.p.copy(p).sub(this.ref), q, this.s.setScalar(r))); }
  flush() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; }
  dispose() { this.hold.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
