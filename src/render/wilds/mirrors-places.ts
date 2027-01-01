import * as THREE from 'three';
import { facets, flat } from '../ball';
import { TAU, clamp } from '../../core/math';
import { Rng } from '../../core/rng';
import { K, Kit } from '../stationkit';
import { DEPTH_GLSL } from '../shaders/common';
import type { World } from '../world';
import { LIGHT_GLSL, type Light } from './mirrors-light';
import { LILY_UP, PLACE, STAR, type Glass, type Stroke } from './mirrors-plan';
import { M, skin } from './mirrors-skin';

/** What the light is for: a town, a flower, a garden, and a moon to write on. And the star. */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0), ONE = V(1, 1, 1);
const DOTS = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;

/** A ball of rock with a town all round it, and a kettle. */
export function town(): Kit {
  const k = new Kit(), r = new Rng(0x7ea), R = 600, high = (d: V3) => R * (1 + 0.05 * Math.sin(d.x * 7 + 1) * Math.sin(d.y * 6) + 0.035 * Math.sin(d.z * 13 + d.x * 5)), m = 40, n = 64, at: number[][] = []; k.mat([0.55, 0.5, 0.46], M.rock);
  for (let j = 0; j <= m; j++) { at.push([]); for (let i = 0; i <= n; i++) { const t = (j / m) * Math.PI, w = (i / n) * TAU, d = V(Math.sin(t) * Math.cos(w), Math.cos(t), Math.sin(t) * Math.sin(w)), h = high(d); at[j]!.push(k.vert(d.x * h, d.y * h, d.z * h, d.x, d.y, d.z, w * R, t * R)); } } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const [p, q] = [at[j]!, at[j + 1]!]; k.face(p[i]!, p[i + 1]!, q[i + 1]!); k.face(p[i]!, q[i + 1]!, q[i]!); }
  const stand = (d: V3, turn: number, fn: () => void) => k.in(new THREE.Matrix4().compose(d.clone().multiplyScalar(high(d) - 6), Q().setFromUnitVectors(UP, d).multiply(Q().setFromAxisAngle(UP, turn)), ONE), fn), roofs = [[0.42, 0.13, 0.08], [0.3, 0.16, 0.1], [0.16, 0.22, 0.3], [0.45, 0.24, 0.1]] as [number, number, number][];
  // Rows of houses, round and round, taller toward the top.
  for (let row = 0; row < 15; row++) { const y = 0.9 - row * 0.125, s = Math.sqrt(Math.max(0, 1 - y * y)), count = Math.floor((TAU * s * R) / 74); for (let i = 0; i < count; i++) {
    if (r.chance(0.13)) continue; const w = ((i + (row % 2) * 0.5) / count) * TAU, d = V(Math.cos(w) * s, y, Math.sin(w) * s).normalize(), a = r.range(34, 56), b = r.range(26, 40), h = r.range(24, 52) + Math.max(0, y) * 46, seed = r.int(1, 200), top = r.pick(roofs), tone = r.range(0.45, 0.8);
    stand(d, -w + Math.PI / 2 + r.range(-0.12, 0.12), () => { k.mat([tone, tone * 0.88, tone * 0.72], M.wall, seed).box(0, 0, 0, a, h, b); const A = a / 2 + 3, B = b / 2 + 3, p = h + b * r.range(0.5, 0.85); k.mat(top, M.roof); k.quad([-A, h - 2, B], [A, h - 2, B], [A, p, 0], [-A, p, 0]); k.quad([A, h - 2, -B], [-A, h - 2, -B], [-A, p, 0], [A, p, 0]); k.mat([tone, tone * 0.88, tone * 0.72], K.metal); k.tri([a / 2, h, b / 2], [a / 2, h, -b / 2], [a / 2, p - 2, 0]); k.tri([-a / 2, h, -b / 2], [-a / 2, h, b / 2], [-a / 2, p - 2, 0]); if (r.chance(0.6)) k.box(a * 0.25, h, 0, 5, p - h + 7, 5); });
    if (i % 2 === 0) { const e = V(Math.cos(w + 0.04), y - 0.052, Math.sin(w + 0.04)); e.x *= s; e.z *= s; e.normalize(); stand(e, 0, () => { k.mat([0.2, 0.2, 0.2], K.metal).box(0, 0, 0, 1.6, 17, 1.6); k.glow([1, 0.62, 0.26], 13).box(0, 16, 0, 5, 6, 5); }); }
  } }
  // What is not houses: paved rings between the rows, firs, and stones.
  for (let row = 0; row < 14; row++) { const y = 0.8375 - row * 0.125, s = Math.sqrt(1 - y * y), N = 72; k.mat([0.3, 0.27, 0.25], M.wall, 90 + row); for (let i = 0; i < N; i++) { const at = (w: number, o: number): [number, number, number] => { const v = V(Math.cos(w) * s, y + o * s, Math.sin(w) * s).normalize(); v.multiplyScalar(high(v) + 3.5); return [v.x, v.y, v.z]; }, w0 = (i / N) * TAU, w1 = ((i + 1) / N) * TAU; k.quad(at(w0, -0.011), at(w0, 0.011), at(w1, 0.011), at(w1, -0.011)); } }
  for (let i = 0; i < 620; i++) { const y = r.range(-0.97, 0.93), w = r.range(0, TAU), s = Math.sqrt(1 - y * y), d = V(Math.cos(w) * s, y, Math.sin(w) * s), h = r.range(18, 42), fir = y < 0.9 && r.chance(0.72); stand(d, w, () => { if (fir) { k.mat([0.05, 0.13, 0.07], M.roof).lathe([[h * 0.34, 4], [h * 0.12, h * 0.62], [h * 0.25, h * 0.6], [0, h * 1.25]], 6); } else k.mat([0.42, 0.38, 0.35], M.rock).lathe([[h * 0.5, 0], [h * 0.42, h * 0.3], [0, h * 0.46]], 5); }); }
  // They boiled the sea for tea.
  stand(UP, 0, () => {
    k.mat([0.86, 0.45, 0.2], M.gold).lathe([[0, 0], [118, 0], [150, 26], [164, 80], [152, 140], [116, 186], [70, 208], [66, 214], [0, 214]], 36); k.mat([0.5, 0.28, 0.12], M.gold).lathe([[72, 212], [74, 222], [40, 238], [10, 244], [10, 256], [20, 268], [10, 280], [0, 281]], 24);
    let p: [number, number, number] = [140, 62, 0]; for (const [x, y, w] of [[196, 84, 34], [226, 132, 26], [246, 190, 19], [268, 214, 17]] as const) { k.mat([0.86, 0.45, 0.2], M.gold).rod(p, [x, y, 0], p[0] === 140 ? 44 : w * 1.25, 14, w); p = [x, y, 0]; }
    k.mat([0.2, 0.12, 0.08], K.metal); let q: [number, number, number] = [-96, 176, 0]; for (let i = 1; i <= 12; i++) { const w = Math.PI - (i / 12) * Math.PI, e: [number, number, number] = [Math.cos(w) * 104, 176 + Math.sin(w) * 168, 0]; k.rod(q, e, 9, 8); q = e; }
    k.glow([1, 0.4, 0.1], 7).lathe([[119, 2], [124, 8]], 36); for (let i = 0; i < 18; i++) { const w = (i / 18) * TAU; k.mat([0.6, 0.55, 0.5], M.wall, 40 + i).at(Math.cos(w) * 190, 0, Math.sin(w) * 190, () => k.box(0, 0, 0, 30, 46 + (i % 3) * 16, 24), -w); }
  });
  return k;
}
/** The middle of the flower: a tower, a burning glass on top, and a small house with a chair in it. */
function stamen(): Kit {
  const k = new Kit(); k.mat([0.8, 0.5, 0.16], M.gold).lathe([[0, -420], [90, -400], [300, -120], [330, -20], [210, 60], [120, 150], [74, 420], [92, 640], [150, 700], [150, 716], [0, 716]], 28); k.lathe([[336, -34], [350, -20], [336, -6]], 28);
  for (let i = 0; i < 9; i++) { const w = (i / 9) * TAU, c = Math.cos(w), s = Math.sin(w), t = 560 + (i % 3) * 46; k.mat([0.85, 0.55, 0.2], M.gold); let p: [number, number, number] = [c * 90, 130, s * 90]; for (let j = 1; j <= 7; j++) { const f = j / 7, q: [number, number, number] = [c * (90 + 250 * f ** 1.5), 130 + (t - 130) * f, s * (90 + 250 * f ** 1.5)]; k.rod(p, q, 7 - 3 * f, 6); p = q; } k.glow([1, 0.7, 0.35], 7).ball(p[0], p[1], p[2], 17, 10, 26); }
  for (let i = 0; i < 6; i++) { const w = (i / 6) * TAU; k.mat([0.8, 0.5, 0.16], M.gold).rod([Math.cos(w) * 140, 712, Math.sin(w) * 140], [Math.cos(w) * 178, 900, Math.sin(w) * 178], 8, 6); } k.lathe([[172, 892], [186, 900], [172, 908]], 28); k.mat([0.95, 0.97, 1], M.glass).ball(0, 900, 0, 168, 28);
  k.at(0, 716, 112, () => { k.mat([0.6, 0.48, 0.34], M.wall, 9).box(0, 0, 0, 52, 30, 26); k.mat([0.36, 0.1, 0.06], M.roof); k.quad([-30, 28, 17], [30, 28, 17], [30, 46, 0], [-30, 46, 0]); k.quad([30, 28, -17], [-30, 28, -17], [-30, 46, 0], [30, 46, 0]); });
  return k;
}
function leafGrid(): THREE.InstancedBufferGeometry {
  const k = new Kit(), nu = 8, nv = 18; k.mat([1, 1, 1], M.mirror); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) k.vert((i / nu) * 2 - 1, j / nv, 0, 0, 0, 1, 0, 0); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i; k.face(q, q + 1, q + nu + 2); k.face(q, q + nu + 2, q + nu + 1); }
  const g = k.build(), o = new THREE.InstancedBufferGeometry(); o.setIndex(g.index); for (const s of ['position', 'normal', 'uv', 'aCol', 'aL']) o.setAttribute(s, g.getAttribute(s)); const L: number[] = []; for (let i = 0; i < 8; i++) L.push((i / 8) * TAU, 1750, 0, i * 0.071 + 0.1); for (let i = 0; i < 11; i++) L.push((i / 11) * TAU + 0.2, 2650, 1, i * 0.053 + 0.3); o.setAttribute('aLeaf', new THREE.InstancedBufferAttribute(new Float32Array(L), 4)); o.instanceCount = 19; return o;
}
function prism(): Kit { const k = new Kit(), h = 700, r = 360, P = (i: number, y: number): [number, number, number] => [Math.cos((i / 3) * TAU) * r, y, Math.sin((i / 3) * TAU) * r]; k.mat([0.95, 0.97, 1], M.glass); for (let i = 0; i < 3; i++) k.quad(P(i + 1, -h), P(i, -h), P(i, h), P(i + 1, h)); k.tri(P(0, h), P(2, h), P(1, h)); k.tri(P(0, -h), P(1, -h), P(2, -h)); k.mat([0.8, 0.5, 0.16], M.gold); for (const y of [-h, h]) for (let i = 0; i < 3; i++) k.bar(P(i, y), P(i + 1, y), 34); for (let i = 0; i < 3; i++) k.bar(P(i, -h), P(i, h), 22); for (const s of [-1, 1]) { k.rod([0, s * h, 0], [0, s * (h + 420), 0], 26, 8, 6); k.glow([1, 0.8, 0.5], 14).ball(0, s * (h + 430), 0, 22, 8); k.mat([0.8, 0.5, 0.16], M.gold); } return k; }
/** Terraces under glass. Seven slices, each its own colour once there is light to have it in. */
/** A few trees at a time. */
function* garden(lean: number): Generator<void, Kit> {
  const k = new Kit(), r = new Rng(0x6a4d), tiers: [number, number][] = [[1130, -420], [930, -180], [720, 60], [500, 300], [270, 520]];
  k.mat([0.42, 0.34, 0.26], M.rock).lathe([[0, -1150], [260, -1080], [620, -860], [980, -560], [1150, -470], [1150, -420, M.leaf], [930, -420], [930, -180, M.leaf], [720, -180], [720, 60, M.leaf], [500, 60], [500, 300, M.leaf], [270, 300], [270, 520, M.leaf], [0, 540]], 56, { crease: 0.3 });
  k.mat([0.85, 0.56, 0.2], M.gold); for (const [R, y] of tiers) { k.lathe([[R - 6, y], [R + 8, y], [R + 8, y + 12], [R - 6, y + 12]], 56); for (let i = 0; i < 14; i++) { const w = ((i + 0.5) / 14) * TAU; k.glow([1, 0.7, 0.35], 6).box(Math.cos(w) * R, y + 12, Math.sin(w) * R, 9, 12, 9); k.mat([0.85, 0.56, 0.2], M.gold); } }
  const tree = (x: number, y: number, z: number, s: number) => { const seed = r.int(1, 250); k.mat([0.24, 0.15, 0.09], M.rock).rod([x, y - 6, z], [x + s * 4, y + s * 34, z], s * 4.5, 5, s * 2); const n = r.int(2, 4); for (let i = 0; i < n; i++) { k.mat([0.3, 0.5, 0.2], M.leaf, seed + i * 31).ball(x + r.range(-1, 1) * s * 17, y + s * (36 + i * 15 + r.range(-4, 4)), z + r.range(-1, 1) * s * 17, s * r.range(18, 27) * (1 - i * 0.12), 8, s * r.range(15, 22)); } };
  for (let i = 0; i < 390 * lean; i++) { if (i % 24 === 23) yield; const [t, u] = r.pick(tiers), [inner] = tiers[tiers.findIndex((q) => q[0] === t) + 1] ?? [0], R = r.range(inner + 26, t - 24), w = r.range(0, TAU); tree(Math.cos(w) * R, u, Math.sin(w) * R, r.range(1, 2.5)); }
  for (let i = 0; i < 1100 * lean; i++) { if (i % 200 === 199) yield; const [t, u] = r.pick(tiers), [inner] = tiers[tiers.findIndex((q) => q[0] === t) + 1] ?? [0], R = r.range(inner + 10, t - 10), w = r.range(0, TAU), s = r.range(5, 12), x = Math.cos(w) * R, z = Math.sin(w) * R; k.mat([1, 1, 1], M.bloom, r.int(1, 250)); k.tri([x - s, u + s, z], [x + s, u + s, z - s * 0.6], [x, u + s * 2.6, z + s * 0.4]); k.tri([x, u + s, z - s], [x + s * 0.5, u + s, z + s], [x, u + s * 2.4, z]); } yield;
  // The ribs of the glass.
  const G = 1450; k.mat([0.85, 0.56, 0.2], M.gold); for (let i = 0; i < 14; i++) { const w = (i / 14) * TAU; let p: [number, number, number] | null = null; for (let j = 0; j <= 18; j++) { const t = (j / 18) * Math.PI, q: [number, number, number] = [Math.sin(t) * Math.cos(w) * G, Math.cos(t) * G, Math.sin(t) * Math.sin(w) * G]; if (p) k.rod(p, q, 9, 4); p = q; } } for (const t of [0.5, 0.95, 1.4, 1.85, 2.3]) k.lathe([[Math.sin(t) * G - 9, Math.cos(t) * G], [Math.sin(t) * G + 9, Math.cos(t) * G - 9], [Math.sin(t) * G + 9, Math.cos(t) * G + 9], [Math.sin(t) * G - 9, Math.cos(t) * G]], 48);
  k.lathe([[0, G + 160], [14, G + 90], [60, G + 30], [120, G - 20]], 16); return k;
}

/** Something to see through: ice, or glass. */
function shell(light: Light, detail: THREE.Texture, ice: boolean, own: Record<string, THREE.IUniform>, home: THREE.Matrix4) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: ice ? THREE.FrontSide : THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...light.u, uDetail: { value: detail }, uHome: { value: home }, ...own },
    vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nuniform mat4 uHome; varying vec3 vP, vN, vL; void main() { vL = position; vP = (uHome * vec4(position, 1.0)).xyz; vN = mat3(uHome) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}`,
    fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\nvarying vec3 vP, vN, vL; uniform sampler2D uDetail; uniform float uFrost; uniform vec3 uMelt;\n${LIGHT_GLSL}\nvoid main() {\n#include <logdepthbuf_fragment>\n vec3 v = normalize(uCam - vP), n = normalize(vN); ${ice ? /* glsl */ `
      vec3 f = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(f, v) < 0.0) f = -f; n = normalize(mix(n, f, 0.8)); vec3 u = normalize(vL); float d = texture2D(uDetail, vL.xy * 0.0009 + vL.z * 0.0005).r, d2 = texture2D(uDetail, vL.zy * 0.004 + vL.x * 0.002).r, k = uFrost * 2.7 - 1.3 - 0.7 * dot(u, uMelt) + 0.55 * (d - 0.7); if (k < 0.0) discard;
      float lip = 1.0 - smoothstep(0.0, 0.12, k), fr = pow(1.0 - max(dot(n, v), 0.0), 2.0), vein = smoothstep(0.1, 0.0, abs(d2 - 0.5)) * 0.3; vec3 c = vec3(0.32, 0.5, 0.72) * lightAt(vP, n) * (0.16 + 0.3 * fr + vein) + env(vP, reflect(-v, n), 0.02) * (0.07 + 0.6 * fr) + vec3(0.02, 0.05, 0.09) + beamsOn(vP, n, 0.7) * lip * 1.6 + vec3(1.0, 0.7, 0.4) * lip * step(uFrost, 0.985) * 1.5; float a = clamp(0.34 + 0.5 * fr + vein + lip * 0.4, 0.0, 0.93); gl_FragColor = vec4(c * smoothstep(0.0, 0.05, k), a);` : /* glsl */ `
      if (dot(n, v) < 0.0) n = -n; float fr = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 3.5); vec3 c = min(env(vP, reflect(-v, n), 0.004), vec3(14.0)) * (0.05 + 0.75 * fr); gl_FragColor = vec4(c, 0.35 * fr);`} }` });
}

export class Places {
  readonly town = { uFrost: { value: 1 }, uLit: { value: 1 }, uMelt: { value: V(0, 0, 1) } }; readonly lily = { uOpen: { value: 0 }, uSway: { value: 0 }, uLit: { value: 0.25 } }; readonly garden = { uWake: { value: 0 }, uLit: { value: 0.12 } };
  /** Which way the flower is turned, and which way it would like to be. */ readonly face = LILY_UP.clone(); readonly wish = LILY_UP.clone(); /** Menders on their way: seconds since they left, or less than nothing. */ menders = -1;
  ready = false; readonly slateX = V(); readonly slateY = V(); readonly slateN = V(); private lilyM = new THREE.Matrix4(); private lilyG = new THREE.Group(); private spin = { value: 0 }; private bin: { dispose(): void }[] = []; private work: Generator<void, void> | null; private ink: { canvas: HTMLCanvasElement; g: CanvasRenderingContext2D; tex: THREE.CanvasTexture } | null = null; private bugs: THREE.Mesh | null = null; private bugT = { value: -1 }; private q = Q(); private prismM = new THREE.Matrix4(); private prismG = new THREE.Group();
  constructor(private world: World, private light: Light, private group: THREE.Object3D, private fx: THREE.Object3D, private glass: readonly Glass[]) {
    const S = PLACE.slate.p; this.slateN.copy(PLACE.lily.p).sub(S).normalize(); this.slateX.crossVectors(UP, this.slateN).normalize(); this.slateY.crossVectors(this.slateN, this.slateX); this.star(); this.work = this.build();
  }
  /** One piece of it at a time. True when it is all there. */
  step(): boolean { if (!this.work) return true; if (this.work.next().done) { this.work = null; this.ready = true; } return this.ready; }
  private put(g: THREE.BufferGeometry, m: THREE.Material, home: THREE.Object3D, fx = false) { const o = new THREE.Mesh(g, m); o.onBeforeRender = this.light.sync; o.frustumCulled = false; this.bin.push(g, m); home.add(o); void fx; return o; }
  private stand(p: V3, q = Q()) { const g = new THREE.Group(); g.position.copy(p); g.quaternion.copy(q); g.updateMatrix(); this.group.add(g); this.groups.push(g); return { g, m: g.matrix.clone() }; }
  private groups: THREE.Object3D[] = [];
  private *build(): Generator<void, void> {
    const L = this.light, T = this.world.tex.detail, low = this.world.quality === 'low';
    { const h = this.stand(PLACE.town.p, Q().setFromEuler(new THREE.Euler(0.24, 0.7, -0.2))); yield; const k = town(); yield; this.put(k.build(), skin(L, T, 'still', { uFrost: this.town.uFrost, uLit: this.town.uLit, uMelt: this.town.uMelt }, h.m), h.g); yield;
      const ice = facets(1, low ? 14 : 22), p = ice.getAttribute('position'), v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const n = Math.abs(Math.sin(v.x * 9 + 2 * Math.sin(v.y * 5))) * Math.abs(Math.sin(v.y * 8 + 2 * Math.sin(v.z * 6))) , top = Math.max(0, v.y) ** 6; v.multiplyScalar(735 + 105 * n + 210 * top + 30 * Math.sin(v.z * 31) * Math.sin(v.x * 27)); p.setXYZ(i, v.x, v.y, v.z); } flat(ice); yield; const local = { value: this.town.uMelt.value.clone() }; this.iceDir = local.value; this.iceQ = h.g.quaternion.clone().invert(); this.ice = this.put(ice, shell(L, T, true, { uFrost: this.town.uFrost, uMelt: local }, h.m), h.g); yield; }
    { this.group.add(this.lilyG); this.lilyG.position.copy(PLACE.lily.p); this.groups.push(this.lilyG); this.put(leafGrid(), skin(L, T, 'petal', { ...this.lily }, this.lilyM), this.lilyG); yield; this.put(stamen().build(), skin(L, T, 'still', { uLit: this.lily.uLit }, this.lilyM), this.lilyG); yield; }
    { this.group.add(this.prismG); this.prismG.position.copy(PLACE.prism.p); this.groups.push(this.prismG); this.put(prism().build(), skin(L, T, 'still', {}, this.prismM), this.prismG); yield; }
    { const h = this.stand(PLACE.garden.p, Q().setFromEuler(new THREE.Euler(0.3, 2.4, 0.22))), k = yield* garden(low ? 0.6 : 1); yield; this.put(k.build(), skin(L, T, 'still', { ...this.garden }, h.m), h.g); yield; const g = new THREE.SphereGeometry(1444, 48, 32); this.put(g, shell(L, T, false, { uFrost: { value: 0 }, uMelt: { value: V() } }, h.m), h.g); yield; }
    this.slate(); yield; this.bug(); yield;
  }
  private ice: THREE.Mesh | null = null; private iceDir: V3 | null = null; private iceQ = Q();
  private star() {
    const g = new THREE.SphereGeometry(STAR, 64, 40); this.put(g, new THREE.ShaderMaterial({ uniforms: { ...this.light.u, uVol: { value: this.world.tex.volume } }, vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}`, fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\nvarying vec3 vP; uniform vec3 uCam; uniform float uTime, uStar; uniform highp sampler3D uVol; void main() {\n#include <logdepthbuf_fragment>\n vec3 n = normalize(vP); float mu = max(dot(n, normalize(uCam - vP)), 0.0), a = texture(uVol, n * 1.3 + uTime * 0.004).b, b = texture(uVol, n * 5.0 - uTime * 0.011).r; gl_FragColor = vec4(mix(vec3(1.0, 0.62, 0.25), vec3(1.0, 0.95, 0.85), smoothstep(0.0, 0.7, mu)) * (9.0 + 26.0 * mu) * (0.65 + 0.35 * a + 0.5 * smoothstep(0.45, 0.8, b)) * uStar, 1.0); }` }), this.group);
  }
  private slate() {
    const h = this.stand(PLACE.slate.p), n = this.world.quality === 'low' ? 512 : 1024, canvas = document.createElement('canvas'); canvas.width = canvas.height = n; const g = canvas.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, n, n); const tex = new THREE.CanvasTexture(canvas); tex.anisotropy = 4; this.bin.push(tex); this.ink = { canvas, g, tex };
    this.put(new THREE.SphereGeometry(PLACE.slate.r, 72, 48), new THREE.ShaderMaterial({ uniforms: { ...this.light.u, uDetail: { value: this.world.tex.detail }, uInk: { value: tex }, uX: { value: this.slateX }, uY: { value: this.slateY }, uN: { value: this.slateN }, uAt: { value: PLACE.slate.p } }, vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nuniform vec3 uAt; varying vec3 vN, vP; void main() { vN = normalize(position); vP = position + uAt; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}`,
      fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\nvarying vec3 vN, vP; uniform sampler2D uDetail, uInk; uniform vec3 uX, uY, uN;\n${LIGHT_GLSL}\nvoid main() {\n#include <logdepthbuf_fragment>\n vec3 n = normalize(vN), w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z; vec3 q = n * 1.7; float a = texture2D(uDetail, q.yz).r * w.x + texture2D(uDetail, q.xz).r * w.y + texture2D(uDetail, q.xy).r * w.z; q *= 5.3; float b = texture2D(uDetail, q.yz).r * w.x + texture2D(uDetail, q.xz).r * w.y + texture2D(uDetail, q.xy).r * w.z;
        float bed = fract(dot(n, vec3(0.3, 0.9, 0.2)) * 9.0 + a * 0.6), hgt = a * 0.7 + b * 0.35 + 0.12 * smoothstep(0.0, 0.1, bed); vec3 m = normalize(n - (dFdx(hgt) * normalize(dFdx(vP)) + dFdy(hgt) * normalize(dFdy(vP))) * 0.0 + (vec3(a, b, fract(a * 5.0)) - 0.45) * 0.4); vec3 c = mix(vec3(0.035, 0.04, 0.055), vec3(0.10, 0.11, 0.13), a) * (0.7 + 0.5 * b) * lightAt(vP, m);
        if (dot(n, uN) > 0.1) { vec2 uv = vec2(dot(n, uX), dot(n, uY)) * 0.5 + 0.5; float k = texture2D(uInk, uv).r, e = texture2D(uInk, uv + vec2(0.004, -0.004)).r; c *= 1.0 - 0.8 * smoothstep(0.02, 0.4, k); c += vec3(1.0, 0.55, 0.16) * smoothstep(0.1, 0.6, k) * 1.6 + vec3(1.0, 0.86, 0.6) * smoothstep(0.55, 1.0, k) * (5.0 + 0.8 * sin(uTime * 1.3 + uv.x * 30.0)) + vec3(0.5, 0.25, 0.08) * max(e - k, 0.0) * 0.7; } gl_FragColor = vec4(c, 1.0); }` }), h.g);
  }
  /** Burns a line into the moon. Places are -1 to 1 across its face. */
  mark(a: readonly [number, number], b: readonly [number, number]) { const o = this.ink; if (!o) return; const n = o.canvas.width, g = o.g, X = (x: number) => (x * 0.5 + 0.5) * n, Y = (y: number) => (0.5 - y * 0.5) * n; g.lineCap = g.lineJoin = 'round'; for (const [w, c] of [[0.02, 'rgba(70,70,70,0.5)'], [0.0125, 'rgba(140,140,140,0.9)'], [0.007, '#fff']] as const) { g.strokeStyle = c; g.lineWidth = w * n; g.beginPath(); g.moveTo(X(a[0]), Y(a[1])); g.lineTo(X(b[0]) + 0.01, Y(b[1])); g.stroke(); } o.tex.needsUpdate = true; }
  wipe() { const o = this.ink; if (!o) return; o.g.fillStyle = '#000'; o.g.fillRect(0, 0, o.canvas.width, o.canvas.height); o.tex.needsUpdate = true; }
  write(s: readonly Stroke[]) { this.wipe(); for (const l of s) for (let i = 0; i < l.length; i++) this.mark(l[Math.max(0, i - 1)]!, l[i]!); }
  /** Where on the face a line from somewhere meets it, or null. */
  touch(from: V3, dir: V3): [number, number] | null { const c = PLACE.slate.p, R = PLACE.slate.r, o = from.clone().sub(c), b = o.dot(dir), q = b * b - o.lengthSq() + R * R; if (q < 0 || b > 0) return null; o.addScaledVector(dir, -b - Math.sqrt(q)).divideScalar(R); const x = o.dot(this.slateX), y = o.dot(this.slateY); return o.dot(this.slateN) > 0.12 ? [x, y] : null; }
  /** One small lamp for each of the thousand, on its way from the garden. */
  private bug() {
    const n = this.glass.length, r = new Rng(77), g = new THREE.InstancedBufferGeometry(), e = new Float32Array(n * 4), s = new Float32Array(n * 2); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.glass.forEach((q, i) => { const w = r.range(0, TAU); e.set([q.p.x * 1.03 + Math.cos(w) * q.r * 0.7, q.p.y * 1.03 + Math.sin(w) * q.r * 0.7, q.p.z * 1.03, 0], i * 4); s.set([r.next(), r.next()], i * 2); }); g.setAttribute('aE', new THREE.InstancedBufferAttribute(e, 4)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 2)); g.instanceCount = n; const d = this.world.pipe.depthUniforms;
    this.bugs = this.put(g, new THREE.ShaderMaterial({ ...DOTS, side: THREE.DoubleSide, uniforms: { ...d, uT: this.bugT, uFrom: { value: PLACE.garden.p }, uCam: this.light.u.uCam!, uTime: this.light.u.uTime! }, vertexShader: /* glsl */ `attribute vec4 aE; attribute vec2 aS; uniform float uT, uTime; uniform vec3 uFrom, uCam; uniform vec2 uRes; varying vec2 vQ; varying vec3 vC; varying float vW;
      void main() { float t = clamp((uT - aS.x * 7.0) / (9.0 + 5.0 * aS.y), 0.0, 1.0), k = t * t * (3.0 - 2.0 * t); vec3 p = mix(uFrom, aE.xyz, k), up = normalize(uFrom + vec3(0.0, 9000.0, 0.0)); float a = 6.2831 * (aS.x * 9.0 + t * 2.0); p += (vec3(cos(a), sin(a * 1.3), sin(a)) * (500.0 + 2600.0 * aS.y) + up * 9000.0) * sin(3.14159 * t); p += vec3(sin(uTime * 0.7 + a), cos(uTime * 0.6 + a), sin(uTime * 0.5 - a)) * 60.0 * step(1.0, t);
        vec3 v = (modelViewMatrix * vec4(p, 1.0)).xyz; float far = max(-v.z, 1.0), w = max(26.0, 2.6 * far * 2.0 / (projectionMatrix[1][1] * uRes.y)); vC = mix(vec3(1.0, 0.75, 0.3), vec3(0.6, 1.0, 0.7), aS.y) * (t <= 0.0 ? 0.0 : mix(5.0, 1.4 + sin(uTime * 2.0 + a), smoothstep(0.96, 1.0, t))) * min(1.0, 700.0 / w); vQ = position.xy; vW = far; gl_Position = v.z > -2.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(v.xy + position.xy * w, v.z, 1.0); }`, fragmentShader: `varying vec2 vQ; varying vec3 vC; varying float vW; uniform vec2 uRes; ${DEPTH_GLSL} void main() { float r = length(vQ); if (r > 1.0 || viewDepth(gl_FragCoord.xy / uRes) < vW) discard; gl_FragColor = vec4(vC * (exp(-r * r * 22.0) * 1.6 + 0.3 * (1.0 - r) * (1.0 - r)), 0.0); }` }), this.fx); this.bugs.visible = false;
  }
  update(dt: number, time: number) {
    if (this.face.distanceToSquared(this.wish) > 1e-8) { const w = this.face.angleTo(this.wish), k = Math.min(1, (dt * 0.5) / Math.max(w, 1e-4)) ; this.face.lerp(this.wish, k * (0.4 + Math.min(1, w * 2))).normalize(); }
    this.lilyG.quaternion.copy(this.q.setFromUnitVectors(UP, this.face)); this.lilyG.updateMatrix(); this.lilyM.copy(this.lilyG.matrix); this.lily.uSway.value = (time * 0.5) % TAU; this.spin.value += dt * 0.04; this.prismG.quaternion.setFromEuler(new THREE.Euler(0.35, this.spin.value, 0.5)); this.prismG.updateMatrix(); this.prismM.copy(this.prismG.matrix);
    if (this.iceDir) this.iceDir.copy(this.town.uMelt.value).applyQuaternion(this.iceQ); if (this.ice) this.ice.visible = this.town.uFrost.value > 0.01; this.bugT.value = this.menders < 0 ? -1 : (this.menders += dt); if (this.bugs) this.bugs.visible = this.menders >= 0;
  }
  /** A place above the middle of the flower, along the way it faces. */
  over(h: number, out: V3) { return out.copy(PLACE.lily.p).addScaledVector(this.face, h); }
  dispose() { for (const b of this.bin) b.dispose(); for (const g of this.groups) g.removeFromParent(); this.group.clear(); }
}
export { clamp };
