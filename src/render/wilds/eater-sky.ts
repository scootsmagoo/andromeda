import * as THREE from 'three';
import { lerp } from '../../core/math';
import type { World } from '../world';

/**
 * Something that is in the night sky of every system, once the Star-Eater has finished counting: a short string of stars, one for each of those who came and one
 * for whoever did the counting. Every so often somebody goes along it, one, two, three, and it always comes out right.
 */
export class Kept {
  private m: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>; private t0 = performance.now();
  /** `n`: how many came. `way`: how it was told. */
  constructor(private world: World, n: number, way: string) {
    const N = Math.max(0, Math.min(16, n)) + 1, P: number[] = [], S: number[] = [], mid = new THREE.Vector3(0.52, 0.46, -0.72).normalize(), x = new THREE.Vector3(0.9, 0, 0.44).addScaledVector(mid, -0.9 * mid.x - 0.44 * mid.z).normalize(), y = new THREE.Vector3().crossVectors(mid, x), p = new THREE.Vector3();
    // Hung in a loop, like beads on a thread, with the last one where the ends would meet.
    for (let i = 0; i < N; i++) { const last = i === N - 1, w = last ? -Math.PI / 2 : -Math.PI / 2 + ((i + 1) / N) * Math.PI * 2, r = last ? 0.062 : 0.088 + 0.012 * Math.sin(i * 2.4); p.copy(mid).addScaledVector(x, Math.cos(w) * r * 1.25).addScaledVector(y, Math.sin(w) * r).normalize().multiplyScalar(5e12); P.push(p.x, p.y, p.z);
      // Told to itself, it starts with itself; told with everybody, they go together; told with the player, there are two to begin with.
      S.push(way === 'self' ? (i + 1) % N : way === 'all' ? Math.floor(i / 4) : last ? 0 : i, last ? 1 : 0, last ? 1 : 0.62 + 0.3 * Math.abs(Math.sin(i * 7.7)), N); }
    // The thread of it: finer ones, in between.
    for (let i = 0, M = N > 1 ? N : 0; i < M; i++) { const j = (i + 1) % N; for (let k = 1; k < 9; k++) { const f = k / 9; p.set(lerp(P[i * 3]!, P[j * 3]!, f), lerp(P[i * 3 + 1]!, P[j * 3 + 1]!, f), lerp(P[i * 3 + 2]!, P[j * 3 + 2]!, f)); P.push(p.x, p.y, p.z); S.push(S[i * 4]! + f, 0, 0.13, N); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 4)); const s = (world.sky.points.material as THREE.ShaderMaterial).uniforms;
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uPx: s.uPx!, uB: s.uB!, uT: { value: 0 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nattribute vec4 aS; uniform float uPx, uB, uT; varying vec3 vC; varying float vL; void main() { gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);\n#include <logdepthbuf_vertex>\n float t = mod(uT, 34.0) - 2.0 - aS.x * 0.55, all = mod(uT, 34.0) - 4.0 - aS.w * 0.55, k = (t > 0.0 ? exp(-t * 1.6) : 0.0) + (all > 0.0 ? 1.3 * exp(-all * 0.9) : 0.0), first = clamp(uT * 0.5 - aS.x * 0.3, 0.0, 1.0); vL = k; vC = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.74, 0.38), aS.y) * uB * aS.z * (3.4 + 5.0 * k) * first; gl_PointSize = (aS.z < 0.2 ? 5.0 : aS.y > 0.5 ? 21.0 : 15.0) * (1.0 + 0.5 * min(k, 1.0)) * uPx; }',
      fragmentShader: '#include <common>\n#include <logdepthbuf_pars_fragment>\nvarying vec3 vC; varying float vL; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q), c = exp(-r * r * 26.0) * 1.3 + 0.16 * pow(max(1.0 - r, 0.0), 3.0) * (0.4 + vL) + 0.1 * max(0.0, 1.0 - r) * exp(-min(abs(q.x), abs(q.y)) * 30.0) * (0.3 + vL); gl_FragColor = vec4(vC * c, 1.0);\n#include <logdepthbuf_fragment>\n}' }));
    this.m.frustumCulled = false; this.m.renderOrder = -98; this.m.onBeforeRender = () => { this.m.material.uniforms.uT!.value = (performance.now() - this.t0) / 1000; }; world.sky.points.add(this.m);
  }
  /** Which way it is, for whoever wants to look. */ static readonly way = new THREE.Vector3(0.52, 0.46, -0.72).normalize();
  dispose() { this.world.sky.points.remove(this.m); this.m.geometry.dispose(); this.m.material.dispose(); }
}
