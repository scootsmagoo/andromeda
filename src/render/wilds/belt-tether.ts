import * as THREE from 'three';
import { DEPTH_GLSL } from '../shaders/common';
import { K, Kit, hullMaterial, hullUniforms, livery } from '../stationkit';
import type { World } from '../world';
import { OVER } from './belt-look';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const N = 26;
/** The cable, the claw on the end of it, and a lump of somebody's hull for when there is no rock. Points are system space. */
export class Tether {
  /** The cable, ship first. */ readonly p = Array.from({ length: N }, () => V()); private was = Array.from({ length: N }, () => V());
  readonly claw: THREE.Mesh; readonly lump: THREE.Mesh; private line: THREE.Mesh; private at: THREE.BufferAttribute; private side: THREE.BufferAttribute; private group: THREE.Group; private over: THREE.Group; private trash: { dispose(): void }[] = [];
  readonly u = { uTaut: { value: 0 }, uT: { value: 0 }, uShow: { value: 1 } }; private s = V(); private d = V(); private o = V();
  constructor(private w: World) {
    const me = this; class Go extends THREE.Group { override updateMatrixWorld(f?: boolean) { me.draw(); this.position.copy(me.o).sub(me.w.camPos); super.updateMatrixWorld(f); } }
    this.group = new Go(); this.over = new Go(); const g = new THREE.BufferGeometry(), idx: number[] = []; for (let i = 0; i < N - 1; i++) { const q = i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    this.at = new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage); this.side = new THREE.BufferAttribute(new Float32Array(N * 4), 2); for (let i = 0; i < N; i++) { this.side.setXY(i * 2, -1, i / (N - 1)); this.side.setXY(i * 2 + 1, 1, i / (N - 1)); } g.setAttribute('position', this.at); g.setAttribute('aS', this.side); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ ...OVER, side: THREE.DoubleSide, uniforms: { ...w.pipe.depthUniforms, ...this.u, uSun: w.lit.uSunE },
      vertexShader: 'attribute vec2 aS; varying vec2 vS; varying float vZ; void main() { vS = aS; vec4 v = modelViewMatrix * vec4(position, 1.0); vZ = -v.z; gl_Position = projectionMatrix * v; }',
      // Twisted steel, with the strain running along it.
      fragmentShader: /* glsl */ `varying vec2 vS; varying float vZ; uniform float uTaut, uT, uShow; uniform vec3 uSun; uniform vec2 uRes; ${DEPTH_GLSL}
        void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vZ - 0.5) discard; float r = 1.0 - vS.x * vS.x, tw = 0.6 + 0.4 * sin(vS.y * 420.0 + vS.x * 2.4), run = pow(0.5 + 0.5 * sin(vS.y * 26.0 - uT * 22.0), 8.0), e = smoothstep(0.0, 0.35, r);
          vec3 c = vec3(0.32, 0.33, 0.36) * (uSun * 0.05 * r + 0.16) * tw + vec3(1.0, 0.5, 0.14) * (0.25 + 1.6 * uTaut * uTaut + run * (0.5 + 2.2 * uTaut)) * r; gl_FragColor = vec4(c, 1.0) * e * uShow; }` });
    this.line = new THREE.Mesh(g, m); this.line.frustumCulled = false; this.line.renderOrder = 4; this.over.add(this.line);
    const mat = hullMaterial(w.lit, hullUniforms(w.tex.detail, livery(null), null), 'station'), one = (k: Kit) => { const o = new THREE.Mesh(k.build(), mat); o.frustumCulled = false; this.group.add(o); this.trash.push(o.geometry); return o; };
    { const k = new Kit(); k.mat([0.32, 0.32, 0.34], K.metal).rod([0, 0, 3], [0, 0, -1], 0.9, 8); for (let i = 0; i < 4; i++) k.at(0, 0, 0, () => { k.mat([0.5, 0.36, 0.06], K.hazard).bar([0.8, 0, -0.6], [3.4, 0, -2.6], 0.9, 0.7); k.mat([0.3, 0.3, 0.32], K.metal).bar([3.4, 0, -2.6], [2.6, 0, -5.4], 0.8, 0.6); }, (i * Math.PI) / 2); k.glow([1, 0.5, 0.14], 9).box(0, 0, 3.2, 1.2, 1.2, 0.5); this.claw = one(k); }
    { const k = new Kit(); k.mat([0.22, 0.22, 0.24], K.hull).box(0, -3, 0, 13, 6, 10, 1); k.mat([0.16, 0.15, 0.15], K.metal).box(3, 1, 2, 8, 9, 6, 1); k.box(-4, -4, -3, 7, 5, 11, 1); k.rod([-6, 3, 0], [-11, 8, 3], 0.7, 6); k.rod([5, 5, -3], [9, 10, -8], 0.6, 6); k.rod([2, -6, 4], [4, -11, 9], 0.8, 6); k.glow([1, 0.35, 0.08], 5).box(-6.8, -3, 1, 0.5, 3, 4); k.box(1, -7, -5, 5, 0.5, 1); this.lump = one(k); this.lump.visible = false; }
    this.trash.push(g, m, mat); w.scene.add(this.group); w.fx.add(this.over);
  }
  /** Starts it off as a coil at the ship. */
  set(a: V3) { for (const q of [...this.p, ...this.was]) q.copy(a); this.o.copy(a); }
  /** Lets it swing: both ends held, the rest left to itself, `len` metres of it paid out. */
  step(dt: number, a: V3, b: V3, len: number, drift: V3) {
    const P = this.p, W = this.was, seg = len / (N - 1); this.u.uT.value += dt; this.o.copy(a); if (P[0]!.distanceToSquared(a) > 4e6) this.set(a);
    for (let i = 1; i < N - 1; i++) { const p = P[i]!, w = W[i]!, d = this.d.copy(p).sub(w); d.addScaledVector(drift, -dt).multiplyScalar(0.985).addScaledVector(drift, dt); w.copy(p); p.add(d); }
    P[0]!.copy(a); P[N - 1]!.copy(b);
    for (let k = 0; k < 22; k++) for (let i = 0; i < N - 1; i++) { const p = P[i]!, q = P[i + 1]!, d = this.d.copy(q).sub(p), l = d.length(); if (l < 1e-6) continue; const e = (l - seg) / l, u = i ? (i === N - 2 ? 1 : 0.5) : 0, v = i === N - 2 ? 0 : 1 - u; p.addScaledVector(d, e * u); q.addScaledVector(d, -e * v); }
  }
  private draw() {
    const cam = this.w.camPos, A = this.at, pix = 1.6 * Math.tan(((this.w.camera.fov ?? 60) * Math.PI) / 360) / 700, o = this.o;
    for (let i = 0; i < N; i++) { const p = this.p[i]!, a = this.p[Math.max(0, i - 1)]!, b = this.p[Math.min(N - 1, i + 1)]!, l = p.distanceTo(cam), s = this.s.copy(b).sub(a).cross(this.d.copy(p).sub(cam)), m = s.length(), w = Math.max(0.24, l * pix * 1.3); if (m > 1e-6) s.multiplyScalar(w / m); else s.set(w, 0, 0); A.setXYZ(i * 2, p.x - s.x - o.x, p.y - s.y - o.y, p.z - s.z - o.z); A.setXYZ(i * 2 + 1, p.x + s.x - o.x, p.y + s.y - o.y, p.z + s.z - o.z); }
    A.needsUpdate = true;
  }
  /** Puts something that goes with the cable at a point, system space. */
  put(m: THREE.Object3D, p: V3) { m.position.copy(p).sub(this.o); }
  dispose() { for (const t of this.trash) t.dispose(); this.group.removeFromParent(); this.over.removeFromParent(); }
}
