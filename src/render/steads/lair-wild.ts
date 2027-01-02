import * as THREE from 'three';
import { FxFollow } from '../life-mesh';
import type { PlanetBody } from '../planet';
import type { World } from '../world';

type V3 = THREE.Vector3; const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), m = new THREE.Matrix4();
export type Print = 'hoof' | 'pad' | 'claw' | 'dot';

/** What feet leave behind. Two sheets of it: one for a trail somebody is meant to find, one for whoever is walking about just now. */
export class Prints {
  static readonly N = 240; private mesh: THREE.InstancedMesh[] = []; private tex: THREE.Texture; private mats: THREE.MeshBasicMaterial[] = []; private lit = 0; private g = new THREE.PlaneGeometry(1, 1); private next = [0, 0]; private o: V3 | null = null; private kind: Print[] = ['hoof', 'hoof'];
  constructor(private body: PlanetBody) {
    // Four kinds of foot on one sheet, a quarter each.
    const S = 64, px = new Uint8Array(S * S * 4).fill(255), E = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => 1 - Math.hypot((x - cx) / rx, (y - cy) / ry), feet: ((x: number, y: number) => number)[] = [
      (x, y) => Math.max(E(x, y, 0.36, 0.5, 0.14, 0.36), E(x, y, 0.64, 0.5, 0.14, 0.36)),
      (x, y) => Math.max(E(x, y, 0.5, 0.36, 0.27, 0.24), E(x, y, 0.2, 0.64, 0.11, 0.14), E(x, y, 0.4, 0.78, 0.11, 0.15), E(x, y, 0.61, 0.78, 0.11, 0.15), E(x, y, 0.81, 0.64, 0.11, 0.14)),
      (x, y) => Math.max(E(x, y, 0.5, 0.62, 0.09, 0.36), E(x + (y - 0.3) * 0.55, y, 0.5, 0.5, 0.08, 0.3), E(x - (y - 0.3) * 0.55, y, 0.5, 0.5, 0.08, 0.3), E(x, y, 0.5, 0.26, 0.15, 0.15)),
      (x, y) => E(x, y, 0.5, 0.5, 0.2, 0.2)];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = (x % 32 + 0.5) / 32, v = (y % 32 + 0.5) / 32, k = feet[(x >> 5) + (y >> 5) * 2]!(u, v); px[(y * S + x) * 4 + 3] = Math.round(Math.min(1, Math.max(0, k * 3.6)) * 215); }
    const t = this.tex = new THREE.DataTexture(px, S, S); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    for (let i = 0; i < 2; i++) this.mats.push(new THREE.MeshBasicMaterial({ map: t, color: 0x000000, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    for (let i = 0; i < 2; i++) { const g = this.g.clone(), q = new THREE.InstancedMesh(g, this.mats[i], Prints.N); q.frustumCulled = false; q.renderOrder = 1; q.count = 0; q.visible = false; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); body.group.add(q); this.mesh.push(q); this.sheet(i, 'hoof'); }
  }
  private sheet(i: number, k: Print) { this.kind[i] = k; const n = ['hoof', 'pad', 'claw', 'dot'].indexOf(k), u = (n % 2) * 0.5, v = (n >> 1) * 0.5, uv = this.mesh[i]!.geometry.getAttribute('uv') as THREE.BufferAttribute; for (const [j, x, y] of [[0, 0, 1], [1, 1, 1], [2, 0, 0], [3, 1, 0]] as const) uv.setXY(j, u + x * 0.5, v + y * 0.5); uv.needsUpdate = true; }
  /** Wipes one sheet and starts it again with another sort of foot. */
  fresh(i: 0 | 1, k: Print) { if (this.kind[i] !== k) this.sheet(i, k); this.next[i] = 0; this.mesh[i]!.count = 0; this.mesh[i]!.visible = false; }
  /** The scanner picks a trail out of the grass, for a while. */
  light(k: number) { if (Math.abs(k - this.lit) < 0.01) return; this.lit = k; this.mats[0]!.color.setRGB(2.6 * k, 1.1 * k, 0.12 * k); }
  get feet() { return this.kind[1]!; }
  /** One foot, planet axes: where, which way is up there, which way it was going, and how long it is. */
  put(i: 0 | 1, at: V3, up: V3, way: V3, size: number) {
    if (!this.o || this.o.distanceToSquared(at) > 900 * 900) { this.o = at.clone(); for (const k of [0, 1] as const) { this.mesh[k]!.position.copy(at); this.next[k] = 0; this.mesh[k]!.count = 0; } }
    const M = this.mesh[i]!, j = this.next[i]! % Prints.N; this.next[i]!++;
    a.crossVectors(way, up).normalize(); b.crossVectors(up, a).normalize(); c.copy(at).addScaledVector(up, 0.03).sub(this.o);
    m.makeBasis(a.multiplyScalar(size * 0.8), b.multiplyScalar(size), up).setPosition(c); M.setMatrixAt(j, m); M.instanceMatrix.needsUpdate = true; M.count = Math.min(Prints.N, this.next[i]!); M.visible = true;
  }
  dispose() { for (const q of this.mesh) { this.body.group.remove(q); q.geometry.dispose(); q.dispose(); } this.g.dispose(); for (const t of this.mats) t.dispose(); this.tex.dispose(); }
}

/** Eyes, a good way off, looking back. */
export class Eyes {
  static readonly N = 40; private p = new THREE.BufferAttribute(new Float32Array(Eyes.N * 3), 3); private q = new THREE.BufferAttribute(new Float32Array(Eyes.N * 4), 4); private g = new THREE.BufferGeometry(); private mesh: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>; private sky: FxFollow; private n = 0;
  constructor(private world: World, body: PlanetBody) {
    this.g.setAttribute('position', this.p.setUsage(THREE.DynamicDrawUsage)); this.g.setAttribute('aQ', this.q.setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Points(this.g, new THREE.ShaderMaterial({ uniforms: { uRes: world.pipe.depthUniforms.uRes! }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec4 aQ; varying vec4 vQ; uniform vec2 uRes; void main() { vQ = aQ; vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp(0.17 * projectionMatrix[1][1] * uRes.y * 0.5 / max(-v.z, 0.5), 5.0, 30.0); }',
      fragmentShader: 'varying vec4 vQ; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float k = smoothstep(0.5, 0.2, d) * 1.7 + (1.0 - d) * (1.0 - d) * 0.35 * step(d, 1.0); gl_FragColor = vec4(vQ.rgb * vQ.a * k, 0.0); }' }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.sky = new FxFollow(body.group); this.sky.add(this.mesh); world.fx.add(this.sky);
  }
  start(o: V3) { this.n = 0; this.mesh.position.copy(o); }
  put(at: V3, css: readonly [number, number, number], k: number) { if (this.n >= Eyes.N) return; a.copy(at).sub(this.mesh.position); this.p.setXYZ(this.n, a.x, a.y, a.z); this.q.setXYZW(this.n++, css[0], css[1], css[2], k); }
  end() { this.mesh.visible = this.n > 0; this.g.setDrawRange(0, this.n); if (this.n) this.p.needsUpdate = this.q.needsUpdate = true; }
  dispose() { this.world.fx.remove(this.sky); this.g.dispose(); this.mesh.material.dispose(); }
}
