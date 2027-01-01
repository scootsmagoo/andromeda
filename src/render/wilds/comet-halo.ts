import * as THREE from 'three';
import { hash32 } from '../../core/rng';
import { smoothstep } from '../../core/math';
import { DEPTH_GLSL } from '../shaders/common';
import type { World } from '../world';
import { iceMaterial, lump, type HeadView } from './comet-head';
import { Here } from './comet-sea';
import { ridgeZ, rough, wave, type P3 } from './comet-shape';

const unit = (a: number, b: number) => hash32(a, b) / 4294967296;
/** Metres from one ring to the next along a ridge, how wide they are, and the same of the lumps of ice. */
export const HALO = 2100, WIDTH = 92, BERG = 1700;
export interface Lump extends P3 { r: number; key: number }
/** Rings of light such as the star makes in ice, one after another up every ridge. Number `k` on ridge `m`. Every fourth hangs where only a jump will reach. */
export function halo(k: number, m: number, t: number, big: number, o: P3): P3 { o.x = k * HALO; o.z = ridgeZ(o.x, m, t); o.y = wave(o.x, o.z, t, big) + 20 + (((k % 4) + 4) % 4 === 0 ? 105 * rough(o.x) + 30 : 0); return o; }
/** Ice that has come off the head and lies in the water to either side of the ridge. `fall`: metres up it still is. */
export function berg(k: number, m: number, t: number, big: number, wild: boolean, o: Lump): Lump { const a = unit(k, m + 71), b = unit(k * 3 + 1, m + 5), s = a < 0.5 ? -1 : 1, f = (a * 2) % 1; o.key = k * 64 + m + 32; o.x = k * BERG + 500 * b; o.r = (wild ? 50 : 34) + 62 * b * b; o.z = ridgeZ(o.x, m, t) + s * (wild ? 120 + 620 * f : 230 + 800 * f) + s * o.r; o.y = wave(o.x, o.z, t, big) + o.r * 0.15; if (o.x < 17e3 || o.x > 152e3 || b < 0.25) o.r = 0; return o; }

export class Marks {
  private rings: THREE.InstancedMesh; private ice: THREE.InstancedMesh; readonly here = new Here(); readonly solid = new Here(); private bin: { dispose(): void }[] = []; private u = { uT: { value: 0 }, uStar: { value: new THREE.Color(1, 1, 1) } }; private m = new THREE.Matrix4(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private q = new THREE.Quaternion(); private at: P3 = { x: 0, y: 0, z: 0 }; readonly lump: Lump = { x: 0, y: 0, z: 0, r: 0, key: 0 };
  constructor(world: World, turn: THREE.Quaternion, star: THREE.Color, view: HeadView) {
    this.u.uStar.value.copy(star); const g = new THREE.PlaneGeometry(2, 2).rotateY(Math.PI / 2), m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...world.pipe.depthUniforms, ...this.u }, vertexShader: 'varying vec2 vQ; varying float vZ, vK; void main() { vQ = position.zy; vK = fract(instanceMatrix[3].x * 0.013); vec4 v = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vZ = -v.z; gl_Position = projectionMatrix * v; }', fragmentShader: /* glsl */ `varying vec2 vQ; varying float vZ, vK; uniform vec2 uRes; uniform float uT; uniform vec3 uStar; ${DEPTH_GLSL}
      void main() { float r = length(vQ); if (r > 1.0 || viewDepth(gl_FragCoord.xy / uRes) < vZ) discard; float e = (r - 0.80) / 0.17; vec3 c = e < 0.0 ? vec3(0.0) : vec3(smoothstep(0.0, 0.10, e) * smoothstep(0.55, 0.2, e), smoothstep(0.08, 0.3, e) * smoothstep(0.75, 0.35, e), smoothstep(0.2, 0.5, e) * smoothstep(1.0, 0.5, e)); float a = atan(vQ.y, vQ.x), dog = pow(abs(cos(a)), 24.0) + 0.6 * pow(abs(sin(a)), 24.0), tw = 0.75 + 0.25 * sin(a * 9.0 + uT * 3.0);
        vec3 o = c * (2.6 * tw + 3.6 * dog) + vec3(1.0, 0.97, 0.9) * exp(-pow((r - 0.81) / 0.012, 2.0)) * 2.2 + vec3(0.2, 0.5, 0.6) * smoothstep(0.1, 0.8, r) * step(r, 0.8) * 0.05; gl_FragColor = vec4(o * (0.5 + 0.5 * uStar) * smoothstep(60.0, 260.0, vZ) * (1.0 - smoothstep(14e3, 24e3, vZ)), 0.0); }` });
    this.rings = new THREE.InstancedMesh(g, m, 42); this.rings.renderOrder = 4; const ig = lump(77, [0.03, 0.34, 0.46], 0.5, 2), im = iceMaterial(world.lit, world, view.u); this.ice = new THREE.InstancedMesh(ig, im, 54); this.bin.push(g, m, this.rings, ig, im, this.ice); for (const q of [this.rings, this.ice]) { q.frustumCulled = false; q.visible = false; } this.here.quaternion.copy(turn); this.solid.quaternion.copy(turn); this.here.add(this.rings); this.solid.add(this.ice); world.fx.add(this.here); world.scene.add(this.solid);
  }
  /** `cam`: the camera, comet’s axes. `gone`: when each ring was last flown through. `fall`: how high a lump still is, `way` the way one is going. */
  update(cam: P3, lane: number, t: number, big: number, time: number, show: boolean, way: number, gone: Map<number, number>, wild: boolean, fall: (l: Lump) => number) {
    this.rings.visible = this.ice.visible = show; if (!show) return; this.u.uT.value = time % 3600; let n = 0; const k0 = Math.floor(cam.x / HALO), o = this.at; for (let m = lane - 1; m <= lane + 1; m++) for (let i = -2; i < 12; i++) { const k = k0 + i * way; if (k * HALO < 15e3 || k * HALO > 158e3 || time - (gone.get(k * 64 + m + 32) ?? -99) < 25) continue; halo(k, m, t, big, o); this.rings.setMatrixAt(n++, this.m.compose(this.p.set(o.x - cam.x, o.y - cam.y, o.z - cam.z), this.q.identity(), this.s.setScalar(WIDTH / 0.8))); }
    this.rings.count = n; this.rings.instanceMatrix.needsUpdate = true; n = 0; const b0 = Math.floor(cam.x / BERG), l = this.lump; for (let m = lane - 1; m <= lane + 1; m++) for (let i = -4; i < 14; i++) { const k = b0 + i * way; berg(k, m, t, big, wild, l); if (l.r <= 0) continue; const up = fall(l), far = Math.abs(l.x - cam.x), s = l.r * smoothstep(23e3, 17e3, far); this.q.setFromAxisAngle(this.p.set(unit(k, 1) - 0.5, unit(k, 2), unit(k, 3) - 0.5).normalize(), k * 2.1 + up * 0.002 + 0.1 * Math.sin(time * 0.6 + k)); this.ice.setMatrixAt(n++, this.m.compose(this.p.set(l.x - cam.x, l.y + up - cam.y, l.z - cam.z), this.q, this.s.set(s, s * 1.3, s))); }
    this.ice.count = n; this.ice.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.here.removeFromParent(); this.solid.removeFromParent(); for (const b of this.bin) b.dispose(); }
}
