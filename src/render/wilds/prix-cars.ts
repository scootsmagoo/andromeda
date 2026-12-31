import * as THREE from 'three';
import { clamp, type Rgb } from '../../core/math';
import { RIVALS, type Rival, type RivalId } from '../../game/wilds/prix/cast';
import type { Racer } from '../../game/wilds/prix/sim';
import type { LitUniforms } from '../lit';
import { shipSkin } from '../hulls';
import { DEPTH_GLSL } from '../shaders/common';
import { Glints, K, Kit, hullUniforms, livery, oval, type HullUniforms, type Ring } from '../stationkit';
import type { World } from '../world';
import { HID, OVER } from './prix-track';

/** The seven of them, and what comes out of the back. Nose toward -Z, metres. */

/** Hull paint that also shows the lamplight worked into it, which the ordinary one keeps for indoors. */
export function prixSkin(lit: LitUniforms, u: HullUniforms) {
  const m = shipSkin(lit, u), base = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (s, r) => { base(s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', 'if (gKind != 3.0 && gKind != 9.0 && gKind != 14.0 && gKind != 16.0) totalEmissiveRadiance += diffuseColor.rgb * vLt.rgb * vLt.rgb * 40.0;\n#include <lights_physical_fragment>'); };
  m.customProgramCacheKey = () => 'prix-skin'; return m;
}
export interface Car { kit: Kit; engines: [x: number, y: number, z: number, r: number][] }
type P3 = [number, number, number];
/** A blade from one place to another: where its front edge is, how long from front to back, how thick. */
export function blade(k: Kit, a: P3, ca: number, ta: number, b: P3, cb: number, tb: number) {
  const up = Math.abs(b[0] - a[0]) < Math.abs(b[1] - a[1]), cut = (p: P3, c: number, t: number): Ring => { const f = (d: number, h: number): P3 => (up ? [p[0] + h, p[1], p[2] + d * c] : [p[0], p[1] + h, p[2] + d * c]); return [f(0, 0), f(0.28, t), f(0.75, t * 0.6), f(1, 0), f(0.75, -t * 0.6), f(0.28, -t)]; };
  k.loft([cut(a, ca, ta), cut(b, cb, tb)], { crease: 0.5 });
}
const both = (f: (s: 1 | -1) => void) => { f(1); f(-1); };
const body = (k: Kit, secs: [z: number, w: number, h: number, y: number, e?: number][], n = 20, x = 0) => k.loft(secs.map(([z, w, h, y, e]) => oval(z, w, h, y, e ?? 2.2, n, x)), { crease: 0.9 });
function jet(c: Car, x: number, y: number, z: number, r: number, l: number, glow: Rgb, skin: Rgb) {
  const k = c.kit; k.mat(skin, K.metal, 1).at(x, y, z - l, () => k.lathe([[r * 0.7, 0], [r * 1.12, l * 0.2], [r * 1.12, l * 0.7], [r * 0.92, l], [r * 0.74, l], [r * 0.6, l * 0.72]], 18), 0, Math.PI / 2);
  k.glow(glow, 12, K.engine).at(x, y, z - l * 0.24, () => k.lathe([[r * 0.7, 0], [0, 0.02]], 14), 0, Math.PI / 2); c.engines.push([x, y, z, r]);
}
const BUILD: Record<RivalId, (c: Car, r: Rival) => void> = {
  // A swan, drawn by somebody rich.
  cressida(c, { paint: p }) {
    const k = c.kit; k.mat(p.a, K.tile, 2); body(k, [[-19, 0.12, 0.12, 1.1], [-14, 0.6, 0.5, 0.7], [-6, 1.5, 1.2, 0.2], [2, 2.1, 1.7, 0], [9, 1.9, 1.5, 0], [13, 1.2, 1, 0.1]], 24);
    both((s) => { k.mat(p.a, K.tile, 3); blade(k, [s * 1.6, 0.2, 1], 10, 0.5, [s * 9, 1.6, -5], 5.5, 0.3); k.mat(p.b, K.metal, 4); blade(k, [s * 9, 1.6, -5], 5.5, 0.3, [s * 14, 4.4, -13], 1.2, 0.1); k.mat(p.b, K.metal, 5); for (let i = 0; i < 5; i++) blade(k, [s * (2.4 + i * 1.4), 0.7 + i * 0.2, 9 - i * 0.6], 2.2, 0.12, [s * (3.4 + i * 2), 1.2 + i * 0.5, 14 - i * 0.7], 0.5, 0.05); jet(c, s * 3.2, 0.1, 13.4, 1, 6, p.glow, p.b); });
    k.mat(p.b, K.metal, 1); blade(k, [0, 1.4, 5], 6, 0.2, [0, 6.8, 11], 3, 0.1); k.mat(p.c, K.glass).ball(0, 1.25, -3.4, 1.15, 18, 0.85); k.glow(p.glow, 9).bar([-0.03, 0.35, -18.6], [-0.03, 1.75, -10], 0.07); jet(c, 0, 0, 14.4, 1.25, 4, p.glow, p.b);
  },
  // A cab, a chassis, and Thursday’s delivery.
  gus(c, { paint: p }) {
    const k = c.kit; k.mat(p.a, K.hull, 2).box(0, -3.2, -17, 10, 8.4, 9, 1.6); k.mat([0.03, 0.03, 0.035], K.glass).quad([-4.2, 1, -21.62], [-4.2, 3.7, -21.0], [4.2, 3.7, -21.0], [4.2, 1, -21.62]); k.mat(p.c, K.metal).box(0, 5, -16, 8, 0.7, 6, 0.2); for (let i = -2; i < 3; i++) k.glow([1, 0.6, 0.15], 10).ball(i * 1.6, 5.9, -18.6, 0.28, 8);
    k.mat([0.35, 0.35, 0.36], K.metal).box(0, -4.2, -22, 11.5, 2.4, 1.4, 0.5); for (let i = -4; i < 5; i++) k.bar([i * 1.1, -2, -21.8], [i * 1.1, 0.6, -21.8], 0.3); both((s) => { k.glow([1, 0.9, 0.7], 14).ball(s * 4, -1.4, -21.7, 0.75, 10); k.mat([0.3, 0.3, 0.31], K.metal).rod([s * 5.6, -2, -11.5], [s * 5.6, 8.4, -11.5], 0.5, 10); });
    k.mat([0.07, 0.07, 0.075], K.metal).box(0, -4.6, 5, 4.5, 2, 36, 0.3); k.mat(p.b, K.box, 3).box(0, -2.4, -4, 11, 9, 14, 0.15); k.mat(p.c, K.box, 7).box(0, -2.4, 11.5, 11, 9, 14, 0.15); k.mat(p.a, K.box, 9).at(0, 6.7, 11.5, () => k.box(0, 0, 0, 10, 5, 12, 0.15), 0.06);
    both((s) => { k.mat([0.08, 0.08, 0.085], K.metal).box(s * 7.6, -4, 14, 4, 4.4, 11, 0.9); jet(c, s * 7.6, -1.8, 23, 1.9, 6, p.glow, [0.2, 0.2, 0.2]); jet(c, s * 2.4, -3.2, 25, 1.5, 4, p.glow, [0.2, 0.2, 0.2]); });
  },
  // Cut down the middle by a judge, and welded up again by a cheaper one.
  abernathy(c, { paint: p }) {
    const k = c.kit; both((s) => {
      const col = s < 0 ? p.a : p.b, x = s * 4.4; k.mat(col, K.hull, s < 0 ? 3 : 8); body(k, [[-13 - s, 0.4, 0.4, 0], [-8, 2.2, 1.6, 0], [2, 2.9, 2.2, 0], [9, 2.5, 2, 0], [13, 1.6, 1.4, 0]], 18, x); k.mat([0.02, 0.02, 0.03], K.glass).ball(x, 1.6, -4.4, 1.35, 16, 1); k.mat(col, K.hull, 5); blade(k, [s * 6.5, 0.4, 2], 8, 0.5, [s * 14, s < 0 ? 3.4 : -2.2, 7], 3, 0.2); blade(k, [x, 1.8, 6], 5, 0.25, [x + s, s < 0 ? 6 : 5, 10], 2, 0.1);
      jet(c, x, 0, 14.5, 1.75, 5, s < 0 ? [0.3, 0.5, 1] : [1, 0.25, 0.2], [0.25, 0.25, 0.26]);
    });
    k.mat(p.c, K.metal); for (let i = 0; i < 6; i++) k.box(0, -0.7 + (i % 2) * 0.5, -7 + i * 3.1, 4.4 + (i % 3), 0.9, 1.1, 0.1); k.mat([0.5, 0.4, 0.1], K.hazard).box(0, 0.9, 0, 0.5, 0.4, 20);
  },
  // A safe with opinions.
  notice(c, { paint: p }) {
    const k = c.kit; k.mat(p.a, K.hull, 2); k.loft([[-16, 3.6, 2.2, -0.6], [-9, 8, 4.6, 0], [6, 9.6, 5.4, 0.2], [13, 8.6, 5, 0.2]].map(([z, w, h, y]) => { const W = w!, H = h!, Y = y!; return [[-W, Y - H * 0.35, z!], [-W * 0.72, Y - H * 0.6, z!], [W * 0.72, Y - H * 0.6, z!], [W, Y - H * 0.35, z!], [W, Y + H * 0.2, z!], [W * 0.6, Y + H * 0.62, z!], [-W * 0.6, Y + H * 0.62, z!], [-W, Y + H * 0.2, z!]] as Ring; }), { crease: 0.3 });
    k.mat(p.b, K.hazard); k.quad([-9.8, 0.3, 12.6], [-9.7, 0.3, -6], [-9.7, 1.5, -6], [-9.8, 1.5, 12.6]); k.quad([9.7, 0.3, -6], [9.8, 0.3, 12.6], [9.8, 1.5, 12.6], [9.7, 1.5, -6]);
    // The door of it is at the front, with a wheel on.
    k.mat(p.c, K.metal, 1).at(0, -0.4, -15.6, () => k.lathe([[0, 1.4], [2.4, 1.2], [3.2, 0.4], [3.2, 0]], 26), 0, -Math.PI / 2); k.mat(p.b, K.metal).at(0, -0.4, -17.4, () => { for (let i = 0; i < 3; i++) k.at(0, 0, 0, () => k.box(0, -1.7, 0, 0.3, 3.4, 0.3), 0, 0, (i * Math.PI) / 3); });
    k.glow([1, 0.08, 0.03], 16).box(0, 3.1, -8.4, 5.4, 0.45, 0.5); both((s) => { k.mat(p.c, K.metal); k.bar([s * 7, -1.5, -8], [s * 8.6, -1.6, -17], 1.1); k.bar([s * 8.6, -1.6, -17], [s * 5, -1.4, -22], 0.9); k.mat(p.a, K.hull); blade(k, [s * 9, 1.6, 5], 8, 0.5, [s * 13, 6.4, 11], 4, 0.25); jet(c, s * 5.4, 0, 15.5, 2.1, 5, p.glow, p.c); }); jet(c, 0, 0.6, 15.8, 2.4, 5, p.glow, p.c);
  },
  // A bell somebody has knelt in.
  hush(c, { paint: p }) {
    const k = c.kit; k.mat(p.b, K.metal, 2).at(0, 0, 8.5, () => k.lathe([[6.3, 0], [5.6, 1.4], [4.6, 4], [3.9, 8.6], [3.1, 12.6], [1.7, 15.4], [0, 16.4]], 36), 0, -Math.PI / 2); k.mat([0.02, 0.02, 0.02], K.metal).at(0, 0, 8.4, () => k.lathe([[5, -3], [6.1, 0], [6.3, 0]], 36), 0, -Math.PI / 2);
    k.mat(p.a, K.metal, 6); for (const [z, r] of [[5, 5.35], [0, 4.35], [-4.4, 3.45]] as const) k.at(0, 0, z, () => k.lathe([[r - 0.1, -0.35], [r + 0.3, -0.2], [r + 0.3, 0.2], [r - 0.1, 0.35]], 36), 0, -Math.PI / 2);
    // A halo, which is where the radiators are.
    k.mat(p.b, K.metal, 3).at(0, 1.6, 3, () => k.lathe([[9.6, -0.3], [10.4, -0.2], [10.4, 0.2], [9.6, 0.3], [9.6, -0.3]], 48), 0, -Math.PI / 2 - 0.12); k.glow(p.glow, 5).at(0, 1.6, 2.6, () => k.lathe([[9.8, 0], [10.2, 0.02]], 48), 0, -Math.PI / 2 - 0.12); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; k.mat(p.a, K.metal).rod([Math.cos(a) * 4.6, Math.sin(a) * 4.6, 3], [Math.cos(a) * 9.8, 1.6 + Math.sin(a) * 9.8, 3], 0.22); }
    k.mat(p.c, K.glass).at(0, 2.2, -4, () => k.ball(0, 0, 0, 1.5, 16, 1)); k.glow(p.glow, 8).ball(0, 0, -8.6, 0.55, 10); jet(c, 0, 0, 13, 2.6, 6, p.glow, p.a);
  },
  // Three engines and a chair.
  vesper(c, { paint: p }) {
    const k = c.kit, ring: [number, number, number][] = [[0, 3.6, 1.15], [-4.6, -2, 1], [4.8, -2.2, 1.05]]; k.mat(p.c, K.hull, 4); body(k, [[-13, 0.2, 0.2, -0.3], [-10, 0.9, 0.8, -0.1], [-5, 1.3, 1.2, 0.1], [2, 1, 1, 0], [6, 0.8, 0.8, 0]], 14); k.mat([0.02, 0.02, 0.03], K.glass).ball(0, 0.9, -7, 0.95, 14, 0.8);
    ring.forEach(([x, y, s], i) => { k.mat(i === 1 ? p.b : p.a, K.hull, i + 2).at(x, y, 13, () => k.lathe([[1.5 * s, 0], [2.1 * s, 2], [2.35 * s, 9], [2.1 * s, 16], [1.6 * s, 18.4], [1.2 * s, 18.4], [0.6, 14.4]], 20), 0, -Math.PI / 2); k.mat([0.3, 0.3, 0.3], K.metal).at(x, y, -4.4, () => k.lathe([[0, 1.8], [0.5 * s, 0.6], [1.3 * s, 0]], 12), 0, -Math.PI / 2); k.mat(p.b, K.metal); k.bar([0, 0, 0 + i], [x, y, 2 + i * 2], 0.55); k.bar([0, 0, 4], [x, y, 9], 0.4); jet(c, x, y, 15.4, 1.65 * s, 3.4, i === 1 ? [0.2, 0.9, 1] : p.glow, [0.25, 0.25, 0.25]); });
    k.mat(p.a, K.hull); blade(k, [0, 5.6, 6], 5, 0.2, [0, 9.6, 12], 2, 0.1); both((s) => blade(k, [s * 6.6, -2.4, 5], 5, 0.2, [s * 11, -4.6, 11], 2, 0.1));
  },
  // It holds eleven cups.
  nan(c, { paint: p }) {
    const k = c.kit; k.mat(p.a, K.tile, 3).at(0, -5, 0, () => k.lathe([[0, 0], [4.4, 0], [5, 0.7], [7.2, 3], [7.9, 5.4], [7.1, 8], [5, 9.8], [3.7, 10.3]], 36, { crease: 0.9 })); k.mat(p.b, K.tile, 1).at(0, -5, 0, () => k.lathe([[7.3, 3.05], [7.95, 4.6], [8.02, 5.6], [7.6, 7]], 36)); k.mat(p.c, K.metal).at(0, 5.2, 0, () => { k.lathe([[4, 0], [3.8, 0.6], [2.2, 1.7], [0.7, 2.1], [0, 2.1]], 28); k.ball(0, 3, 0, 1, 14); });
    // The spout is where the front guns would go.
    const sp: Ring[] = []; for (let i = 0; i <= 7; i++) { const u = i / 7, r = 2 - 1.05 * u; sp.push(Array.from({ length: 12 }, (_, j) => { const a = (j / 12) * 6.283; return [Math.cos(a) * r, -1.8 + u * u * 5.4 + Math.sin(a) * r * 0.9, -6 - u * 8.4 - Math.sin(a) * r * 0.5 * u] as P3; })); } k.mat(p.a, K.tile, 2).loft(sp, { crease: 1, caps: [false, false] });
    k.mat(p.c, K.metal); for (let i = 0; i < 9; i++) { const a = -1.35 + (i / 8) * 2.7, b = -1.35 + ((i + 1) / 8) * 2.7; if (i < 8) k.rod([0, Math.sin(a) * 4.2, 7 + Math.cos(a) * 4.6], [0, Math.sin(b) * 4.2, 7 + Math.cos(b) * 4.6], 0.75, 10); }
    k.mat([0.02, 0.02, 0.025], K.glass).at(0, 2.4, -5, () => k.ball(0, 0, 0, 1.8, 16, 1.3)); both((s) => { k.mat(p.b, K.metal); k.bar([s * 5, -2.4, 3], [s * 9.4, -3, 5], 1); k.mat(p.b, K.tile).at(s * 10, -3, 9, () => k.lathe([[0.9, 0], [2, 1], [2.1, 8], [1.2, 10], [0, 10.4]], 20), 0, -Math.PI / 2); jet(c, s * 10, -3, 12, 1.7, 3.4, p.glow, p.c); });
  },
};

const V = () => new THREE.Vector3(), a = V(), m4 = new THREE.Matrix4();
const TAIL = 46;
/** Where a racer is, as drawn: on the track, off the numbers. */
export interface Pose { p: THREE.Vector3; q: THREE.Quaternion; heat: number; r: Racer | null; on: boolean }

export class Cars {
  readonly solid = new THREE.Group(); readonly glow = new THREE.Group(); private bin: { dispose(): void }[] = []; private u: HullUniforms; private time = { value: 0 };
  private cars = new Map<string, { m: THREE.InstancedMesh; inst: THREE.InstancedBufferAttribute; e: Car['engines']; css: Rgb }>(); private glints: Glints;
  private tail: { pos: Float32Array; dir: Float32Array; col: Float32Array; g: THREE.BufferGeometry; hist: Float32Array[]; n: number[]; t: number }; private brolly: THREE.InstancedMesh; private anvil: THREE.InstancedMesh; private work: Generator<void>; done = false;
  constructor(world: World) {
    this.u = hullUniforms(world.tex.detail, livery(null), null); this.u.uTime = this.time; const mat = prixSkin(world.lit, this.u); this.bin.push(mat);
    this.glints = new Glints(260, world.pipe.depthUniforms, this.time); this.glow.add(this.glints.mesh); this.bin.push(this.glints);
    const N = 8 * TAIL * 2, g = new THREE.BufferGeometry(), idx: number[] = []; const at = (n: number) => new Float32Array(N * n); this.tail = { pos: at(3), dir: at(4), col: at(3), g, hist: Array.from({ length: 8 }, () => new Float32Array(TAIL * 3)), n: Array(8).fill(0), t: 0 };
    for (let c = 0; c < 8; c++) for (let i = 0; i < TAIL - 1; i++) { const q = (c * TAIL + i) * 2; idx.push(q, q + 1, q + 3, q, q + 3, q + 2); }
    g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(this.tail.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aD', new THREE.BufferAttribute(this.tail.dir, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aC', new THREE.BufferAttribute(this.tail.col, 3).setUsage(THREE.DynamicDrawUsage)); this.bin.push(g);
    const tm = new THREE.ShaderMaterial({ ...OVER, uniforms: { ...world.pipe.depthUniforms }, vertexShader: 'attribute vec4 aD; attribute vec3 aC; uniform vec2 uRes; varying vec3 vC; varying float vX; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vec3 t = mat3(modelViewMatrix) * aD.xyz, s = cross(t, v.xyz); float l = length(s), d = max(length(v.xyz), 1.0), px = 2.0 * d / (projectionMatrix[1][1] * uRes.y), w = 1.7, W = max(w, px * 1.4); s = l > 1e-3 ? s / l : vec3(1.0, 0.0, 0.0); v.xyz += s * W * sign(aD.w); vX = sign(aD.w); vC = aC * pow(w / W, 0.6); gl_Position = projectionMatrix * v; if (v.z > -0.5) gl_Position.w = -1.0; }',
      fragmentShader: `varying vec3 vC; varying float vX; uniform vec2 uRes;\n${DEPTH_GLSL}\nvoid main() { ${HID} float a = 1.0 - abs(vX); gl_FragColor = vec4(vC * (pow(a, 5.0) * 1.6 + a * 0.25), 0.0); }` }); this.bin.push(tm); const tl = new THREE.Mesh(g, tm); tl.frustumCulled = false; this.glow.add(tl);
    // Eight ribs, a handle, and good manners.
    const br = new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => new THREE.Vector2(Math.sin((i / 8) * 1.25) * 26, Math.cos((i / 8) * 1.25) * 26 - 12)), 32), bm = new THREE.ShaderMaterial({ ...OVER, uniforms: { ...world.pipe.depthUniforms, uTime: this.time }, vertexShader: 'varying vec3 vL, vN, vV; void main() { vL = position; mat4 m = modelViewMatrix * instanceMatrix; float a = atan(position.z, position.x), r = length(position.xz) / 26.0; vec3 p = position; p.y -= 3.2 * r * r * (1.0 - abs(cos(a * 4.0))); vec4 v = m * vec4(p, 1.0); vN = normalize(mat3(m) * normal); vV = normalize(v.xyz); gl_Position = projectionMatrix * v; }',
      fragmentShader: `varying vec3 vL, vN, vV; uniform float uTime; uniform vec2 uRes;\n${DEPTH_GLSL}\nvoid main() { ${HID} float a = atan(vL.z, vL.x) / 6.28318 * 8.0, g = abs(fract(a) - 0.5) * 2.0, f = 1.0 - abs(dot(normalize(vN), normalize(vV))), odd = mod(floor(a + 8.0), 2.0); vec3 c = mix(vec3(0.45, 0.16, 1.0), vec3(1.0, 0.75, 1.0), odd * 0.7); gl_FragColor = vec4(c * (0.018 + 0.42 * f * f * f + 0.7 * smoothstep(0.92, 1.0, g)), 0.0); }` });
    this.brolly = new THREE.InstancedMesh(br, bm, 8); this.brolly.frustumCulled = false; this.brolly.count = 0; this.glow.add(this.brolly); this.bin.push(br, bm, this.brolly);
    const k = new Kit(); k.mat([0.09, 0.095, 0.11], K.metal, 2); k.box(0, 0, 0, 9, 2.4, 12, 0.6); k.box(0, 2.4, 0, 4.4, 3.2, 6, 0.8); k.box(0, 5.4, 1, 6.4, 3.4, 15, 0.5); k.at(0, 7.1, -6.4, () => k.lathe([[2.6, 0], [2.1, 4], [0.9, 8], [0, 9]], 16), 0, -Math.PI / 2); const ag = (k.bake((_x, _y, _z, _a, ny, nz, o) => { o[0] = 0.12 + 0.35 * Math.max(0, ny) + 0.25 * Math.max(0, nz); o[1] = o[0] * 1.02; o[2] = o[0] * 1.15; }), k.build()), ai = new THREE.InstancedBufferAttribute(new Float32Array(32), 4); for (let i = 0; i < 8; i++) ai.setXYZW(i, 1, 1, 0.3, 0); ag.setAttribute('aInst', ai); this.anvil = new THREE.InstancedMesh(ag, mat, 8); this.anvil.count = 0; this.anvil.frustumCulled = false; this.solid.add(this.anvil); this.bin.push(ag, this.anvil);
    this.work = this.build(mat);
  }
  private *build(mat: THREE.Material): Generator<void> {
    for (const r of RIVALS) {
      const c: Car = { kit: new Kit(), engines: [] }; c.kit.fine = 3; BUILD[r.id](c, r); yield;
      // Its own lights lie on its own paint, so that nobody races as a black shape.
      c.kit.bake((x, y, _z, nx, ny, nz, o) => { const k = 0.05 + 0.1 * Math.max(0, ny) + 0.07 * Math.max(0, nz) + 0.03 * Math.abs(nx); void x; void y; o[0] = k * 1.05; o[1] = k; o[2] = k * 1.1; });
      const g = c.kit.build(), inst = new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 0, 0]), 4).setUsage(THREE.DynamicDrawUsage), m = new THREE.InstancedMesh(g, mat, 1); g.setAttribute('aInst', inst); m.frustumCulled = false; m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.solid.add(m); this.bin.push(g, m); this.cars.set(r.id, { m, inst, e: c.engines, css: r.paint.glow }); yield;
    }
    this.done = true;
  }
  grow() { if (!this.done) this.work.next(); return this.done; }
  /** Forgets where everybody has been. */
  cut() { this.tail.n.fill(0); }
  update(dt: number, time: number, poses: readonly Pose[], mine: { r: number; css: Rgb }) {
    this.time.value = time % 3600; const G = this.glints, T = this.tail; G.reset(); let nb = 0, na = 0; T.t += dt; const mark = T.t > 1 / 34; if (mark) T.t = 0;
    for (let i = 0; i < 8; i++) {
      const P = poses[i], r = P?.r ?? null, car = r && !r.me ? this.cars.get(r.id) : null, base = i * TAIL * 2; if (car) car.m.visible = !!P!.on;
      if (!P || !P.on || !r) { for (let j = 0; j < TAIL * 2; j++) T.col.fill(0, (base + j) * 3, (base + j) * 3 + 3); T.n[i] = 0; continue; }
      const hot = clamp((r.v - 300) / 1400, 0, 1), boost = r.burning || r.push > 0.1 || r.wind > 0 ? 1 : 0, css = r.me ? mine.css : car?.css ?? mine.css, size = r.me ? mine.r : 12;
      if (car) {
        m4.compose(P.p, P.q, ONE); car.m.setMatrixAt(0, m4); car.m.instanceMatrix.needsUpdate = true; car.inst.setXYZW(0, 0.6 + hot + boost, 1, 0.2, r.stun > 0 ? 0.42 : 0); car.inst.needsUpdate = true; const back = a.set(0, 0, 1).applyQuaternion(P.q); const bx = back.x, by = back.y, bz = back.z;
        for (const [x, y, z, q] of car.e) { a.set(x, y, z).applyQuaternion(P.q).add(P.p); const l = q * (7 + 9 * hot + 13 * boost) * (0.92 + 0.08 * Math.sin(time * 61 + x)); G.add(a.x, a.y, a.z, q * 1.25, css[0] * 5, css[1] * 5, css[2] * 5, 0, bx, by, bz, l); G.add(a.x + bx, a.y + by, a.z + bz, q * (3.4 + 3 * boost), css[0] * 1.5, css[1] * 1.5, css[2] * 1.5); }
      }
      // Sparks under whoever is sliding, in the colour of how well it is going.
      if (r.drift) { const c = r.charge > 1.9 ? [1, 0.25, 0.8] : r.charge > 1.15 ? [1, 0.7, 0.15] : [0.25, 0.6, 1]; for (const s of [-1, 1]) { a.set(s * size * 0.55, -size * 0.2, size * 0.7).applyQuaternion(P.q).add(P.p); G.add(a.x, a.y, a.z, 9 + 5 * Math.random(), c[0]! * 5, c[1]! * 5, c[2]! * 5); } }
      if (r.umbrella > 0 && nb < 8) { q0.copy(P.q).multiply(q1.setFromAxisAngle(XA, -0.95)); const k = Math.min(1, (9 - r.umbrella) * 4) * (r.umbrella < 1 ? r.umbrella : 1) * (0.5 + size / 34); a.set(0, size * 0.5, -size * 0.9).applyQuaternion(P.q).add(P.p); m4.compose(a, q0, s0.setScalar(Math.max(0.01, k))); this.brolly.setMatrixAt(nb++, m4); }
      if (r.anvil > 0 && na < 8) { const k = size / 17; a.set(0, size * 0.42 + Math.max(0, r.anvil - 5.6) * 90, 0).applyQuaternion(P.q).add(P.p); m4.compose(a, P.q, s0.setScalar(k)); this.anvil.setMatrixAt(na++, m4); }
      // Where it has been, in light.
      const H = T.hist[i]!; let n = T.n[i]!; a.set(0, 0, size * 0.8).applyQuaternion(P.q).add(P.p);
      if (n && (H[0]! - a.x) ** 2 + (H[1]! - a.y) ** 2 + (H[2]! - a.z) ** 2 > 640e3) n = 0;
      if (mark && n) { H.copyWithin(3, 0, (TAIL - 1) * 3); n = Math.min(TAIL, n + 1); } if (!n) n = 1; T.n[i] = n; H[0] = a.x; H[1] = a.y; H[2] = a.z; const E = (0.5 + 0.9 * hot + 1.6 * boost) * (r.me ? 0.22 : 1);
      for (let j = 0; j < TAIL; j++) {
        const e = Math.min(j, n - 1) * 3, f = Math.min(j + 1, n - 1) * 3, p = Math.max(0, Math.min(j - 1, n - 1)) * 3; let dx = H[p]! - H[f]!, dy = H[p + 1]! - H[f + 1]!, dz = H[p + 2]! - H[f + 2]!; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; const k = j < n - 1 ? E * (1 - j / (TAIL - 1)) ** 1.6 * (j === 0 ? 0.4 : 1) : 0;
        for (let s = 0; s < 2; s++) { const v = base + j * 2 + s; T.pos[v * 3] = H[e]!; T.pos[v * 3 + 1] = H[e + 1]!; T.pos[v * 3 + 2] = H[e + 2]!; T.dir[v * 4] = dx; T.dir[v * 4 + 1] = dy; T.dir[v * 4 + 2] = dz; T.dir[v * 4 + 3] = s ? 1 : -1; T.col[v * 3] = css[0] * k; T.col[v * 3 + 1] = css[1] * k; T.col[v * 3 + 2] = css[2] * k; }
      }
    }
    for (const k of ['position', 'aD', 'aC']) T.g.getAttribute(k).needsUpdate = true; G.flush();
    this.brolly.count = nb; if (nb) this.brolly.instanceMatrix.needsUpdate = true; this.anvil.count = na; if (na) this.anvil.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.solid.removeFromParent(); this.glow.removeFromParent(); for (const b of this.bin) b.dispose(); }
}
const ONE = new THREE.Vector3(1, 1, 1), XA = new THREE.Vector3(1, 0, 0), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), s0 = new THREE.Vector3();
