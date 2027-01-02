import * as THREE from 'three';
import type { Rgb } from '../../core/math';

/** The way a race goes, drawn in the air: a band of light with arrows running along it, and a hoop at every gate, the next one brightest. */
const AHEAD = 480, HOOPS = 5;
export class Trail {
  readonly group = new THREE.Group(); private mat: THREE.MeshBasicMaterial; private ring: THREE.InstancedMesh; private ringMat: THREE.MeshBasicMaterial; private geo = new THREE.BufferGeometry(); private u = { uT: { value: 0 }, uS: { value: 0 }, uLong: { value: 1 }, uTint: { value: new THREE.Color() }, uDim: { value: 1 } }; /** How bright, for the eye as it is just now. */ set dim(k: number) { this.u.uDim.value = k; } private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private hue: THREE.Color; private c = new THREE.Color(); private v = new THREE.Vector3(); private was = -9; private bright = 0;
  /** `pts` and `hoops` in planet axes; `far` metres along at each point. */
  constructor(private parent: THREE.Object3D, origin: THREE.Vector3, pts: readonly THREE.Vector3[], far: ArrayLike<number>, readonly loop: boolean, private hoops: readonly { pos: THREE.Vector3; fwd: THREE.Vector3; r: number }[], tint: Rgb) {
    const n = pts.length, pos = new Float32Array(n * 6), at = new Float32Array(n * 4), idx: number[] = [], up = new THREE.Vector3(), side = new THREE.Vector3(); this.u.uLong.value = far[n - 1]!; this.u.uTint.value.setRGB(...tint); this.hue = new THREE.Color(...tint); this.group.position.copy(origin);
    for (let i = 0; i < n; i++) { up.copy(pts[i]!).normalize(); side.copy(pts[Math.min(n - 1, i + 1)]!).sub(pts[Math.max(0, i - 1)]!).cross(up).normalize(); for (const s of [0, 1]) { this.v.copy(pts[i]!).addScaledVector(side, s ? 1.15 : -1.15).addScaledVector(up, -1.2).sub(origin).toArray(pos, i * 6 + s * 3); at[i * 4 + s * 2] = far[i]!; at[i * 4 + s * 2 + 1] = s ? 1 : -1; } if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); this.geo.setAttribute('aWay', new THREE.BufferAttribute(at, 2)); this.geo.setIndex(idx);
    this.mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u); s.vertexShader = `attribute vec2 aWay; varying vec2 vWay;\n${s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWay = aWay;')}`;
      s.fragmentShader = `varying vec2 vWay; uniform float uT, uS, uLong, uDim; uniform vec3 uTint;\n${s.fragmentShader.replace('#include <color_fragment>', `float gone = vWay.x - uS; ${loop ? 'gone = mod(gone + 30.0, uLong) - 30.0;' : ''} float e = abs(vWay.y), a = fract((vWay.x + e * 2.6) / 9.0 - uT * 1.9), w = fwidth((vWay.x + e * 2.6) / 9.0) + 0.001;
        float arrow = smoothstep(0.0, w + 0.02, a) * (1.0 - smoothstep(0.34, 0.36 + w, a)), edge = smoothstep(0.86, 0.94, e), k = smoothstep(-8.0, 6.0, gone) * (1.0 - smoothstep(${(AHEAD * 0.45).toFixed(1)}, ${AHEAD.toFixed(1)}, gone));
        if (k < 0.004) discard; diffuseColor.rgb = uTint * k * uDim * (0.1 + 1.5 * mix(arrow, 0.33, clamp(w * 1.4, 0.0, 1.0)) * (1.0 - edge) + 0.9 * edge);`)}`;
    };
    this.mat.customProgramCacheKey = () => `trail${loop}`; const band = new THREE.Mesh(this.geo, this.mat); band.frustumCulled = false; band.renderOrder = 6;
    this.ringMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); this.ring = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.034, 6, 44), this.ringMat, HOOPS); this.ring.frustumCulled = false; this.ring.renderOrder = 6; for (let i = 0; i < HOOPS; i++) this.ring.setColorAt(i, this.c.setRGB(0, 0, 0)); this.group.add(band, this.ring); parent.add(this.group);
  }
  /** `s` metres done of this lap, `next` the gate to go for: -1 shows none. */
  update(t: number, dt: number, s: number, next: number, last = false) {
    this.u.uT.value = t % 1000; this.u.uS.value = s; if (next !== this.was) { this.bright = this.was >= 0 && next > 0 ? 1 : 0; this.was = next; } this.bright = Math.max(0, this.bright - dt * 2.4); let n = 0;
    if (next >= 0) for (let i = 0; i < HOOPS; i++) { const j = this.loop ? (next + i) % this.hoops.length : next + i, h = this.hoops[j]; if (!h || (last && next + i >= this.hoops.length)) break; const k = i ? 0.34 / i : 1.9 + Math.sin(t * 7) * 0.4 + this.bright * 2, r = h.r * (i ? 1 : 1 + 0.03 * Math.sin(t * 7)); this.q.setFromUnitVectors(Z, h.fwd); this.v.copy(h.pos).sub(this.group.position); this.m.compose(this.v, this.q, S.set(r, r, r * (i ? 1 : 1.5))); this.ring.setMatrixAt(n, this.m); this.ring.setColorAt(n, this.c.copy(this.hue).multiplyScalar(k * this.u.uDim.value)); n++; }
    this.ring.count = n; this.ring.visible = n > 0; if (n) { this.ring.instanceMatrix.needsUpdate = true; this.ring.instanceColor!.needsUpdate = true; }
  }
  dispose() { this.parent.remove(this.group); this.geo.dispose(); this.mat.dispose(); this.ring.geometry.dispose(); this.ring.dispose(); this.ringMat.dispose(); }
}
const Z = new THREE.Vector3(0, 0, 1), S = new THREE.Vector3();
