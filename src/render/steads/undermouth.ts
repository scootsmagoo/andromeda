import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import type { Rng } from '../../core/rng';
import { DEPTH_GLSL } from '../shaders/common';
import { K, type Kit, type Ring } from '../stationkit';
import type { World } from '../world';

/** Where a rib of the crown stands, and how wide its foot is. */
export interface Rib { x: number; z: number; r: number; y: number }
/** The rock round the hole, which the wind from underneath has been at for a very long time: a broken crown of it, tall enough to be seen from the next hill, open on the side one comes from. */
export function crown(k: Kit, ground: (x: number, z: number) => number, rng: Rng, soil: Rgb, hue: Rgb): Rib[] {
  const out: Rib[] = [], n = 9, lum = soil[0] * 0.3 + soil[1] * 0.6 + soil[2] * 0.1, stone: Rgb = [lum * 0.55 + soil[0] * 0.3, lum * 0.55 + soil[1] * 0.3, lum * 0.55 + soil[2] * 0.3].map((v) => Math.min(0.5, Math.max(0.05, v))) as Rgb;
  for (let i = 0; i < n; i++) {
    const a = 1.75 + (i / (n - 1)) * 3.75 + rng.range(-0.1, 0.1), R = rng.range(14.5, 17), high = rng.range(8, 19) * (i % 3 === 1 ? 1.15 : 0.9), lean = rng.range(0.5, 0.95), w = 1.1 + high * 0.1, s = Math.sin(a), c = Math.cos(a), x0 = s * R, z0 = c * R, y0 = ground(x0, z0) - 1.6, M = 9, N = 8, rings: Ring[] = [], odd = Array.from({ length: N }, () => rng.range(0.72, 1.2)), twist = rng.range(-0.5, 0.5);
    // Up and out, and then over towards the middle, as if it had been listening.
    for (let j = 0; j <= M; j++) { const t = j / M, q = R + 2.2 * Math.sin(t * 2.4) - lean * high * 0.62 * t * t * t, y = y0 + (high + 1.6) * t * (1 - 0.1 * t * t), g = w * Math.pow(1 - t, 0.7) * (1 + 0.16 * Math.sin(t * 17 + i)) + 0.07, b = a + twist * 0.14 * t; rings.push(Array.from({ length: N }, (_, m) => { const e = (m / N) * 6.283 + twist * t, f = g * odd[m]!, u = Math.cos(e) * f * 1.25, v = Math.sin(e) * f * 0.8; return [Math.sin(b) * (q + v) + Math.cos(b) * u, y, Math.cos(b) * (q + v) - Math.sin(b) * u] as [number, number, number]; })); }
    k.mat(stone, K.wall, i % 3).loft(rings, { crease: 0.5 }); out.push({ x: x0 + s * 0.6, z: z0 + c * 0.6, r: w * 1.1, y: y0 + high });
    // Something from down there has got a foothold on the inside of it.
    for (let j = 0; j < 5; j++) { const t = 0.16 + j * 0.13 + rng.range(0, 0.05), q = R + 2.2 * Math.sin(t * 2.4) - lean * high * 0.62 * t * t * t - w * Math.pow(1 - t, 0.7) * 0.72, y = y0 + (high + 1.6) * t * (1 - 0.1 * t * t), b = a + twist * 0.14 * t + rng.range(-0.05, 0.05), z = rng.range(0.25, 0.62) * (1.2 - t * 0.5); k.in(new THREE.Matrix4().makeTranslation(Math.sin(b) * q, y, Math.cos(b) * q), () => { k.glow(hue, 0.9).lathe([[z, 0], [z * 0.9, z * 0.2], [z * 0.45, z * 0.42], [0, z * 0.48]], 9); k.mat([0.3, 0.28, 0.26], K.metal, 1).lathe([[0, -z * 0.12], [z, 0]], 9); }); }
  }
  return out;
}

/** What comes up out of it: warm air, with the light of wherever it has been still in it. Added over the finished picture, and asks for itself what is in the way. */
export class Breath {
  readonly mesh: THREE.Mesh; private u; private bin: { dispose(): void }[];
  constructor(world: World, parent: THREE.Object3D, y: number, hue: Rgb) {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [], N = 20, M = 10, H = 58; for (let s = 0; s < 3; s++) { const o = pos.length / 3; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const t = j / M, a = (i / N) * 6.2832, r = (2.1 - s * 0.55) * (1 + 2.6 * Math.pow(t, 0.8)); pos.push(Math.sin(a) * r, t * H * (1 - s * 0.13), Math.cos(a) * r); uv.push(i / N + s * 0.37, t); } for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const q = o + j * (N + 1) + i; idx.push(q, q + 1, q + N + 2, q, q + N + 2, q + N + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const l = Math.max(0.2, hue[0] * 0.3 + hue[1] * 0.6 + hue[2] * 0.1);
    this.u = { ...world.pipe.depthUniforms, uC: { value: new THREE.Color(hue[0] / l, hue[1] / l, hue[2] / l) }, uK: { value: 0 }, uTime: { value: 0 }, uDetail: { value: world.tex.detail } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide, vertexShader: 'varying vec2 vU; varying vec3 vV, vA; void main() { vU = uv; vec4 v = modelViewMatrix * vec4(position, 1.0); vV = v.xyz; vA = (modelViewMatrix * vec4(normalize(vec3(position.x, 0.0, position.z) + vec3(1e-4)), 0.0)).xyz; gl_Position = projectionMatrix * v; }', fragmentShader: /* glsl */ `varying vec2 vU; varying vec3 vV, vA; uniform sampler2D uDetail; uniform vec3 uC; uniform float uK, uTime; uniform vec2 uRes; ${DEPTH_GLSL}
      void main() { float z = -vV.z; if (z < 0.3) discard; float d = viewDepth(gl_FragCoord.xy / uRes), t = vU.y, rim = abs(dot(normalize(vA + vec3(1e-5)), normalize(vV))), n = texture2D(uDetail, vec2(vU.x * 1.0 + t * 0.16, t * 0.9 - uTime * 0.021)).r, n2 = texture2D(uDetail, vec2(vU.x * 2.0 - t * 0.3, t * 1.9 - uTime * 0.05)).r;
        float a = smoothstep(0.0, 0.03, t) * (1.0 - t) * (1.0 - t) * rim * rim * smoothstep(0.3, 0.72, n * 0.65 + n2 * 0.45) * smoothstep(0.0, 2.0, d - z) * smoothstep(0.3, 5.0, z); gl_FragColor = vec4(uC * uK * a, 0.0); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.position.y = y; parent.add(this.mesh); this.bin = [g, m];
  }
  set(time: number, k: number) { this.u.uTime.value = time % 1000; this.u.uK.value = k; this.mesh.visible = k > 1e-4; }
  dispose() { this.mesh.removeFromParent(); for (const b of this.bin) b.dispose(); }
}
