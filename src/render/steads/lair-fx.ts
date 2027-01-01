import * as THREE from 'three';
import { TAU, clamp, lerp } from '../../core/math';
import { FxFollow } from '../life-mesh';
import type { PlanetBody } from '../planet';
import { DEPTH_GLSL } from '../shaders/common';
import type { World } from '../world';

/** What is drawn on the ground round a giant: where the next blow will land, and the wave that runs out from the last one. */
const MOST = 10, SEG = 48, FEEL = 16;
interface Ring { x: number; z: number; r: number; /** Inner edge, 0 for a whole disc. */ in: number; /** 0 to 1, how far along. */ k: number; kind: 0 | 1; on: boolean; h: number[]; at: number; css: readonly [number, number, number] }

export class Rings {
  private all: Ring[] = Array.from({ length: MOST }, () => ({ x: 0, z: 0, r: 0, in: 0, k: 0, kind: 0 as const, on: false, h: new Array<number>(FEEL * 2).fill(0), at: -1, css: [1, 0.3, 0.05] as const }));
  private g = new THREE.BufferGeometry(); private p: THREE.BufferAttribute; private q: THREE.BufferAttribute; private c: THREE.BufferAttribute; private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private sky: FxFollow; private live = false;
  constructor(private world: World, body: PlanetBody, o: THREE.Vector3, quat: THREE.Quaternion, private ground: (x: number, z: number) => number, detail: THREE.Texture, time: THREE.IUniform) {
    const n = MOST * (SEG + 1) * 2, idx: number[] = [], at = (k: number) => new THREE.BufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute; for (let r = 0; r < MOST; r++) for (let i = 0; i < SEG; i++) { const a = (r * (SEG + 1) + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.g.setAttribute('position', (this.p = at(3))); this.g.setAttribute('aQ', (this.q = at(4))); this.g.setAttribute('aC', (this.c = at(3))); this.g.setIndex(idx);
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({
      uniforms: { ...world.pipe.depthUniforms, uDetail: { value: detail }, uTime: time, uDim: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ 'attribute vec4 aQ; attribute vec3 aC; varying vec4 vQ; varying vec3 vC, vP; void main() { vQ = aQ; vC = aC; vec4 v = modelViewMatrix * vec4(position, 1.0); vP = v.xyz; gl_Position = projectionMatrix * v; }',
      fragmentShader: /* glsl */ `varying vec4 vQ; varying vec3 vC, vP; uniform vec2 uRes; uniform sampler2D uDetail; uniform float uTime, uDim; ${DEPTH_GLSL}
        void main() {
          float gap = viewDepth(gl_FragCoord.xy / uRes) + vP.z; if (gap < -1.2) discard; float soft = smoothstep(-1.2, -0.2, gap);
          float n = texture2D(uDetail, vec2(vQ.z * 3.0, vQ.x * 0.7 + uTime * 0.05)).r, a;
          if (vQ.w > 0.5) { a = smoothstep(0.0, 0.5, vQ.x) * smoothstep(1.0, 0.6, vQ.x) * (1.0 - vQ.y) * (0.5 + n); gl_FragColor = vec4(vC * a * soft * 0.5 * uDim, a * soft * 0.7); return; }
          float edge = smoothstep(0.9, 0.97, vQ.x) * smoothstep(1.0, 0.985, vQ.x), fill = step(vQ.x, vQ.y) * (0.1 + 0.2 * smoothstep(vQ.y - 0.12, vQ.y, vQ.x)) * (0.6 + 0.8 * n);
          a = (edge * 1.1 + fill) * soft; gl_FragColor = vec4(vC * a * 1.5 * uDim, a * 0.25);
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false; this.mesh.position.copy(o); this.mesh.quaternion.copy(quat); this.sky = new FxFollow(body.group); this.sky.add(this.mesh); world.fx.add(this.sky);
  }
  /** One to do as one likes with, or none if there are too many already. Say `on = false` when done. */
  take(x: number, z: number, r: number, kind: 0 | 1, css: readonly [number, number, number] = [1, 0.3, 0.05]): Ring | null { const q = this.all.find((a) => !a.on); if (!q) return null; Object.assign(q, { x, z, r, in: 0, k: 0, kind, on: true, at: -1, css }); return q; }
  update(dim: number) {
    const live = this.all.some((r) => r.on); if (!live && !this.live) return; this.live = live; this.mesh.visible = live; if (!live) return; this.mesh.material.uniforms.uDim!.value = dim; const P = this.p.array as Float32Array, Q = this.q.array as Float32Array, C = this.c.array as Float32Array;
    this.all.forEach((r, ri) => {
      // The ground under it is felt out at a few places and guessed at between them.
      if (r.on && Math.abs(r.r - r.at) > (r.at < 0 ? 0 : 1.5 + r.r * 0.05)) { r.at = r.r; for (let i = 0; i < FEEL; i++) { const a = (i / FEEL) * TAU; r.h[i] = this.ground(r.x + Math.sin(a) * r.r, r.z + Math.cos(a) * r.r); r.h[i + FEEL] = this.ground(r.x + Math.sin(a) * r.r * 0.5, r.z + Math.cos(a) * r.r * 0.5); } }
      for (let i = 0; i <= SEG; i++) for (let s = 0; s < 2; s++) {
        const o = ((ri * (SEG + 1)) + i) * 2 + s, a = (i / SEG) * TAU, rr = r.on ? (s ? r.r : r.in) : 0, f = (i / SEG) * FEEL, j = Math.floor(f) % FEEL, k = (j + 1) % FEEL, w = f - Math.floor(f), y = s || r.in > 0 ? lerp(r.h[j]!, r.h[k]!, w) : (r.h[FEEL]! + r.h[FEEL + FEEL / 2]!) / 2;
        P[o * 3] = r.x + Math.sin(a) * rr; P[o * 3 + 1] = y + 0.5; P[o * 3 + 2] = r.z + Math.cos(a) * rr; Q[o * 4] = s; Q[o * 4 + 1] = clamp(r.k, 0, 1); Q[o * 4 + 2] = i / SEG; Q[o * 4 + 3] = r.kind; C[o * 3] = r.css[0]; C[o * 3 + 1] = r.css[1]; C[o * 3 + 2] = r.css[2];
      }
    });
    this.p.needsUpdate = this.q.needsUpdate = this.c.needsUpdate = true;
  }
  dispose() { this.world.fx.remove(this.sky); this.g.dispose(); this.mesh.material.dispose(); }
}
export type { Ring };
