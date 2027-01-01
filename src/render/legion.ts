import * as THREE from 'three';
import type { Rgb } from '../core/math';
import { hash32 } from '../core/rng';
import { patchLit } from './lit';
import type { World } from './world';

/** Soldiers by the thousand. From across the hall they are a few boxes each and drawn in one go; whoever is close enough to salute is a person. */

/** Tones: 0 armour, 1 cloth, 2 red, 3 visor, 4 gun metal. Parts: 0 stays put, 1 and -1 legs, 2 the head. */
export interface Slab { x: number; y: number; z: number; w: number; d: number; top: number; W: number; D: number; /** How far the top is moved over. */ sx?: number; sz?: number; tone: number; part?: number }
export const HEIGHT = 1.9;

/** One of them, facing -Z with a rifle across the chest. `fine` 0 is for the far end of the parade ground. */
export function trooper(fine: boolean): Slab[] {
  const out: Slab[] = [], put = (x: number, y: number, z: number, w: number, d: number, top: number, W = w, D = d, tone = 0, part = 0, sx = 0, sz = 0) => out.push({ x, y, z, w, d, top, W, D, tone, part, sx, sz });
  for (const s of [-1, 1]) {
    if (fine) { put(s * 0.12, 0, -0.03, 0.14, 0.31, 0.12, 0.13, 0.2, 0, s); put(s * 0.12, 0.12, 0, 0.13, 0.16, 0.52, 0.16, 0.18, 0, s); put(s * 0.12, 0.52, 0, 0.17, 0.2, 0.94, 0.2, 0.23, 1, s); }
    else put(s * 0.12, 0, 0, 0.15, 0.2, 0.94, 0.2, 0.22, 0, s);
  }
  if (fine) {
    put(0, 0.88, 0, 0.42, 0.25, 1.04, 0.4, 0.24, 1); put(0, 1.02, 0, 0.41, 0.26, 1.08, 0.41, 0.26, 2); put(0, 1.08, 0, 0.38, 0.24, 1.52, 0.54, 0.31); put(0, 1.12, 0.19, 0.3, 0.12, 1.5, 0.32, 0.15, 4);
    for (const s of [-1, 1]) { put(s * 0.33, 1.38, 0, 0.17, 0.25, 1.56, 0.12, 0.2, 0); put(s * 0.32, 1.1, -0.03, 0.11, 0.13, 1.4, 0.13, 0.15, 1); put(s * 0.3, 1.04, -0.12, 0.1, 0.26, 1.15, 0.11, 0.24, 0, 0, -s * 0.08, -0.04); }
    put(0, 1.5, 0, 0.16, 0.16, 1.58, 0.15, 0.15, 1); put(0, 1.555, 0.015, 0.3, 0.33, 1.68, 0.25, 0.28); put(0, 1.68, 0, 0.26, 0.29, 1.9, 0.16, 0.2, 0); put(0, 1.7, -0.145, 0.2, 0.02, 1.735, 0.2, 0.03, 3); put(0, 1.86, 0.03, 0.03, 0.24, 1.94, 0.02, 0.2, 2);
    put(0.16, 0.98, -0.24, 0.05, 0.08, 1.2, 0.06, 0.1, 4, 0, -0.1, -0.01); put(0.06, 1.2, -0.25, 0.06, 0.1, 1.72, 0.035, 0.045, 4, 0, -0.26, -0.01);
  } else { put(0, 0.9, 0, 0.42, 0.26, 1.52, 0.72, 0.34); put(0, 1.55, 0, 0.3, 0.32, 1.9, 0.17, 0.2); put(0, 1.7, -0.15, 0.2, 0.02, 1.74, 0.2, 0.03, 3); put(0.1, 1, -0.24, 0.06, 0.08, 1.7, 0.05, 0.06, 4, 0, -0.26); }
  return out;
}
/** One seen from arm's length: plates over cloth, seams, straps, a proper boot. */
export function guardsman(): Slab[] {
  const out: Slab[] = [], put = (x: number, y: number, z: number, w: number, d: number, top: number, W = w, D = d, tone = 0, part = 0, sx = 0, sz = 0) => out.push({ x, y, z, w, d, top, W, D, tone, part, sx, sz });
  for (const s of [-1, 1]) {
    const x = s * 0.115;
    put(x, 0, -0.045, 0.125, 0.33, 0.035, 0.125, 0.33, 4, s); put(x, 0.035, -0.05, 0.12, 0.31, 0.1, 0.1, 0.2, 0, s, 0, 0.05); put(x, 0.1, 0.01, 0.115, 0.17, 0.2, 0.12, 0.17, 1, s); put(x, 0.2, -0.012, 0.125, 0.18, 0.47, 0.15, 0.185, 0, s); put(x, 0.24, 0.05, 0.1, 0.12, 0.45, 0.13, 0.15, 1, s);
    put(x, 0.47, -0.045, 0.12, 0.12, 0.57, 0.13, 0.13, 0, s); put(x, 0.49, -0.11, 0.08, 0.02, 0.55, 0.06, 0.02, 4, s); put(x, 0.46, 0.01, 0.13, 0.15, 0.93, 0.18, 0.21, 1, s); put(x + s * 0.02, 0.59, -0.02, 0.145, 0.175, 0.85, 0.17, 0.2, 0, s); put(x + s * 0.11, 0.66, 0.01, 0.04, 0.12, 0.82, 0.05, 0.14, 4, s);
  }
  put(0, 0.86, 0, 0.3, 0.22, 0.96, 0.38, 0.25, 1); put(0, 0.95, 0, 0.4, 0.265, 1.02, 0.4, 0.265, 4); put(0, 0.955, -0.135, 0.09, 0.02, 1.015, 0.09, 0.02, 0); for (const x of [-0.15, 0.15]) put(x, 0.9, -0.12, 0.09, 0.07, 1.0, 0.09, 0.07, 4);
  put(0, 1.02, 0, 0.35, 0.22, 1.16, 0.36, 0.23, 1); put(0, 1.05, -0.02, 0.32, 0.22, 1.17, 0.34, 0.24, 0); put(0, 1.17, -0.005, 0.38, 0.27, 1.38, 0.5, 0.33); put(0, 1.38, 0, 0.5, 0.33, 1.52, 0.36, 0.24); put(0, 1.2, -0.155, 0.03, 0.04, 1.42, 0.03, 0.04, 4); for (const x of [-0.12, 0.12]) put(x, 1.24, -0.158, 0.17, 0.03, 1.39, 0.19, 0.035, 0, 0, 0, -0.004);
  put(-0.14, 1.405, -0.17, 0.08, 0.02, 1.43, 0.08, 0.02, 2);
  put(0, 1.12, 0.2, 0.3, 0.12, 1.47, 0.27, 0.11, 4); for (const x of [-0.09, 0.09]) put(x, 1.16, 0.275, 0.08, 0.06, 1.44, 0.08, 0.05, 0); put(0, 1.3, 0.305, 0.03, 0.01, 1.42, 0.03, 0.01, 3);
  for (const s of [-1, 1]) {
    put(s * 0.31, 1.39, 0, 0.17, 0.24, 1.5, 0.15, 0.2, 0, 0, -s * 0.01); put(s * 0.3, 1.5, 0, 0.15, 0.2, 1.55, 0.08, 0.12, 0, 0, -s * 0.02); put(s * 0.325, 1.36, 0, 0.165, 0.235, 1.39, 0.17, 0.24, 2);
    put(s * 0.32, 1.13, -0.02, 0.095, 0.115, 1.4, 0.12, 0.14, 1, 0, -s * 0.015, 0.02); put(s * 0.335, 1.18, -0.015, 0.08, 0.13, 1.33, 0.09, 0.14, 0);
  }
  // Forearms come across to the rifle: right hand low, left hand high.
  put(0.29, 1.07, -0.09, 0.11, 0.13, 1.17, 0.11, 0.13, 0); put(0.24, 1.05, -0.17, 0.12, 0.14, 1.15, 0.11, 0.12, 0, 0, -0.01, -0.01); put(0.17, 1.05, -0.25, 0.11, 0.12, 1.14, 0.1, 0.1, 1);
  put(-0.29, 1.1, -0.09, 0.11, 0.13, 1.21, 0.11, 0.13, 0); put(-0.24, 1.16, -0.17, 0.12, 0.13, 1.28, 0.1, 0.12, 0, 0, 0.02, -0.02); put(-0.16, 1.26, -0.24, 0.11, 0.12, 1.36, 0.1, 0.1, 1);
  // The rifle.
  put(0.24, 0.9, -0.235, 0.05, 0.13, 1.06, 0.055, 0.1, 4, 0, -0.09); put(0.15, 1.04, -0.27, 0.06, 0.09, 1.28, 0.06, 0.09, 4, 0, -0.17); put(0.09, 1.1, -0.31, 0.045, 0.07, 1.2, 0.045, 0.06, 0, 0, -0.05); put(-0.02, 1.27, -0.275, 0.05, 0.065, 1.52, 0.035, 0.04, 4, 0, -0.17); put(-0.19, 1.51, -0.275, 0.022, 0.022, 1.72, 0.02, 0.02, 4, 0, -0.14); put(-0.32, 1.7, -0.275, 0.035, 0.035, 1.76, 0.035, 0.035, 0, 0, -0.035);
  // Neck, helmet, and what looks out of it.
  put(0, 1.49, 0.005, 0.15, 0.15, 1.6, 0.14, 0.14, 1); put(0, 1.525, 0.01, 0.25, 0.27, 1.56, 0.21, 0.22, 0);
  put(0, 1.575, 0.02, 0.3, 0.32, 1.68, 0.235, 0.27, 0, 2); put(0, 1.68, 0.01, 0.235, 0.275, 1.79, 0.235, 0.275, 0, 2); put(0, 1.79, 0.01, 0.235, 0.275, 1.87, 0.19, 0.22, 0, 2); put(0, 1.87, 0.01, 0.19, 0.22, 1.905, 0.1, 0.12, 0, 2);
  put(0, 1.69, -0.12, 0.215, 0.05, 1.755, 0.225, 0.05, 1, 2); for (const s of [-1, 1]) put(s * 0.052, 1.705, -0.148, 0.088, 0.012, 1.728, 0.094, 0.012, 3, 2, s * 0.006); put(0, 1.755, -0.135, 0.25, 0.06, 1.785, 0.23, 0.03, 0, 2, 0, 0.01);
  put(0, 1.585, -0.135, 0.08, 0.09, 1.685, 0.06, 0.05, 0, 2); for (const s of [-1, 1]) { put(s * 0.075, 1.6, -0.12, 0.05, 0.08, 1.65, 0.045, 0.05, 4, 2); put(s * 0.122, 1.66, 0.02, 0.025, 0.1, 1.76, 0.025, 0.09, 4, 2); }
  put(0, 1.86, 0.02, 0.022, 0.26, 1.935, 0.014, 0.2, 2, 2);
  return out;
}
/** Corners of a slab, and the six ways to go round them. */
export function corners(s: Slab): [number, number, number][] {
  const c = (x: number, y: number, z: number, w: number, d: number): [number, number, number][] => [[x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2]];
  return [...c(s.x, s.y, s.z, s.w, s.d), ...c(s.x + (s.sx ?? 0), s.top, s.z + (s.sz ?? 0), s.W, s.D)];
}
export const SIDES = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7], [3, 2, 1, 0]] as const;

function figure(list: readonly Slab[], round: number, faces: number): THREE.BufferGeometry {
  const P: number[] = [], N: number[] = [], A: number[] = [], I: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), o = new THREE.Vector3();
  for (const s of list) {
    const c = corners(s), mx = s.x + (s.sx ?? 0) / 2, my = (s.y + s.top) / 2, mz = s.z + (s.sz ?? 0) / 2;
    for (const f of SIDES.slice(0, faces)) {
      const n = P.length / 3;
      o.set(...c[f[0]]!); a.set(...c[f[1]]!).sub(o); b.set(...c[f[3]]!).sub(o); a.cross(b).normalize();
      // Normals lean out toward the corners, so that a box takes the light like a plate with its edges beaten over.
      for (const i of f) { P.push(...c[i]!); o.set(c[i]![0] - mx, c[i]![1] - my, c[i]![2] - mz).normalize().multiplyScalar(round).add(a).normalize(); N.push(o.x, o.y, o.z); A.push(s.tone, s.part ?? 0); }
      I.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 2)); g.setIndex(I);
  return g;
}

/** Where somebody stands to attention, and which way they look (radians about up, 0 along -Z). */
export interface Stand { x: number; y: number; z: number; ry: number }
/** A block of them: middle, files and ranks, and the way they face. */
export interface Cohort { x: number; z: number; files: number; ranks: number; ry: number; y?: number }
/** A road that comes back to where it started, for columns to march round. */
export interface Round { x0: number; x1: number; z0: number; z1: number; columns: number; files: number; ranks: number }
export interface Muster { cohorts: readonly Cohort[]; sentries: readonly Stand[]; round: Round | null }
export const FILE = 1.45, RANK = 1.7;

export function stands(m: Muster): Stand[] {
  const out: Stand[] = [];
  for (const c of m.cohorts) for (let i = 0; i < c.files; i++) for (let j = 0; j < c.ranks; j++) {
    const a = (i - (c.files - 1) / 2) * FILE, b = (j - (c.ranks - 1) / 2) * RANK, s = Math.sin(c.ry), k = Math.cos(c.ry);
    out.push({ x: c.x + a * k + b * s, y: c.y ?? 0, z: c.z - a * s + b * k, ry: c.ry });
  }
  out.push(...m.sentries);
  return out;
}

/** Halfway along, everybody turns the corner in their own time. */
export function along(r: Round, at: number, off: number, out: { x: number; z: number; ry: number }) {
  const w = r.x1 - r.x0, h = r.z1 - r.z0, L = 2 * (w + h);
  at = ((at % L) + L) % L;
  if (at < h) { out.x = r.x1 + off; out.z = r.z1 - at; out.ry = 0; }
  else if (at < h + w) { out.x = r.x1 - (at - h); out.z = r.z0 - off; out.ry = Math.PI / 2; }
  else if (at < 2 * h + w) { out.x = r.x0 - off; out.z = r.z0 + (at - h - w); out.ry = Math.PI; }
  else { out.x = r.x0 + (at - 2 * h - w); out.z = r.z1 + off; out.ry = -Math.PI / 2; }
}

const NEAR = 24, MID = 95, PACE = 1.35;
const spot = { x: 0, z: 0, ry: 0 }, m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), p0 = new THREE.Vector3(), s0 = new THREE.Vector3();
/** One who has somewhere to be, moved about by somebody else. */
interface Errand { x: number; y: number; z: number; ry: number; speed: number; step: number; at: number }

export class Legion {
  readonly list: Stand[];
  readonly count: number;
  private marchers: { col: number; back: number; off: number; seed: number }[] = [];
  private lod: { mesh: THREE.InstancedMesh; gait: THREE.InstancedBufferAttribute; n: number }[] = [];
  private errands = new Map<number, Errand>();
  private turn = 0;
  /** Those who have been shot, and how far through falling over they are: where they stood, which way they went, how fast and how high. */
  private down = new Map<number, { t: number; x: number; y: number; z: number; ry: number; dx: number; dz: number; push: number; hop: number; gone: boolean }>();
  /** How fast each of those standing is going along the way they face, metres a second, once somebody moves them about: whoever fills this in moves `list` too. */ stroll: Float32Array | null = null; private steps: Float32Array | null = null;
  private time = 0;
  private last = new THREE.Vector3(1e9, 0, 0);
  private trash: { dispose(): void }[] = [];
  private u = { uKey: { value: new THREE.Color(0.9, 1, 1.15) }, uLow: { value: new THREE.Color(0.5, 0.06, 0.04) }, uMist: { value: new THREE.Vector4(0, 0, 0, 0) }, uEye: { value: new THREE.Vector3() } };

  constructor(world: World, readonly root: THREE.Object3D, readonly muster: Muster, mist: THREE.Vector4, key: Rgb) {
    this.list = stands(muster);
    this.u.uMist.value.copy(mist); this.u.uKey.value.setRGB(...key);
    const r = muster.round;
    if (r) for (let c = 0; c < r.columns; c++) for (let i = 0; i < r.files; i++) for (let j = 0; j < r.ranks; j++) this.marchers.push({ col: c, back: j * RANK, off: (i - (r.files - 1) / 2) * 1.25, seed: hash32(c, i, j) });
    this.count = this.list.length + this.marchers.length;
    const cap = this.count + 260;
    const mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.3 }), world.self, {
      key: 'legion', uniforms: this.u,
      vertPars: 'uniform vec3 uEye; attribute vec2 aA; attribute vec2 aGait; varying float vTone; varying vec3 vWN;',
      // Legs go; heads turn to watch whoever is close enough to be worth watching.
      vertNormal: `bool leg = abs(aA.y) == 1.0; float sw = leg ? aA.y * aGait.y * sin(aGait.x) : 0.0, cs = cos(sw), sn = sin(sw), hc = 1.0, hs = 0.0;
        #ifdef USE_INSTANCING
        if (aA.y > 1.5) { vec3 to = uEye - instanceMatrix[3].xyz, ex = normalize(instanceMatrix[0].xyz), ez = normalize(instanceMatrix[2].xyz); float r = length(to.xz), yaw = clamp(atan(-dot(to, ex), -dot(to, ez)), -1.1, 1.1) * smoothstep(9.0, 5.0, r) * smoothstep(-0.55, 0.1, -dot(to, ez) / max(r, 0.01)); hc = cos(yaw); hs = sin(yaw); }
        #endif
        if (aA.y > 1.5) objectNormal.xz = vec2(hc * objectNormal.x + hs * objectNormal.z, hc * objectNormal.z - hs * objectNormal.x);
        if (leg) objectNormal.yz = vec2(cs * objectNormal.y - sn * objectNormal.z, sn * objectNormal.y + cs * objectNormal.z);`,
      vertBegin: 'if (aA.y > 1.5) transformed.xz = vec2(hc * transformed.x + hs * transformed.z, hc * transformed.z - hs * transformed.x); if (leg) { vec2 hp = transformed.yz - vec2(0.92, 0.0); transformed.yz = vec2(cs * hp.x - sn * hp.y, sn * hp.x + cs * hp.y) + vec2(0.92, 0.0); } transformed.y += aGait.y * 0.05 * abs(cos(aGait.x)); vTone = aA.x; vWN = objectNormal;\n#ifdef USE_INSTANCING\nvWN = mat3(instanceMatrix) * vWN;\n#endif',
      fragPars: 'varying float vTone; varying vec3 vWN; uniform vec3 uKey, uLow; uniform vec4 uMist;',
      color: 'diffuseColor.rgb = vTone < 0.5 ? vec3(0.02, 0.022, 0.029) : vTone < 1.5 ? vec3(0.014, 0.014, 0.017) : vTone < 2.5 ? vec3(0.3, 0.012, 0.01) : vTone < 3.5 ? vec3(0.02) : vec3(0.04, 0.043, 0.052);',
      emissive: `vec3 wn = normalize(vWN); float fr = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
        totalEmissiveRadiance += (diffuseColor.rgb + 0.02 * fr) * (uKey * (0.3 + 2.0 * max(wn.y, 0.0) + 0.35 * abs(wn.x)) + uLow * (0.5 - 0.5 * wn.y));
        if (vTone > 2.5 && vTone < 3.5) totalEmissiveRadiance += vec3(2.6, 0.12, 0.06);
        float hz = 1.0 - exp(-length(vViewPosition) * uMist.w); totalEmissiveRadiance = mix(totalEmissiveRadiance, uMist.rgb, hz); diffuseColor.rgb *= 1.0 - hz;`,
    });
    this.trash.push(mat);
    for (const g of [figure(guardsman(), 0.55, 6), figure(trooper(true), 0.3, 6), figure(trooper(false), 0, 5)]) {
      const gait = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2).setUsage(THREE.DynamicDrawUsage), mesh = new THREE.InstancedMesh(g, mat, cap);
      g.setAttribute('aGait', gait); mesh.frustumCulled = false; mesh.count = 0; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      root.add(mesh); this.trash.push(g, mesh); this.lod.push({ mesh, gait, n: 0 });
    }
  }

  /** What lights them, for ranks that stand out of doors and see the sun go down. */
  key(r: number, g: number, b: number) { this.u.uKey.value.setRGB(r, g, b); }
  /** Somebody in armour who is not in the ranks: called for every step they take. Zone axes, `ry` as for the rest. */
  errand(who: number, x: number, y: number, z: number, ry: number, speed: number, dt: number) {
    let e = this.errands.get(who);
    if (!e) this.errands.set(who, (e = { x, y, z, ry, speed, step: 0, at: 0 }));
    e.x = x; e.y = y; e.z = z; e.ry = ry; e.speed = speed; e.step += speed * dt * 3.9; e.at = this.turn;
  }

  private where(i: number, time: number) {
    const s = this.list[i];
    if (s) { spot.x = s.x; spot.z = s.z; spot.ry = s.ry; return s.y; }
    const m = this.marchers[i - this.list.length]!, r = this.muster.round!, L = 2 * (r.x1 - r.x0 + r.z1 - r.z0);
    along(r, (m.col / r.columns) * L + time * PACE - m.back, m.off, spot);
    return 0;
  }

  /** Where one of them is just now, zone axes. */
  spot(i: number, out: THREE.Vector3) { const y = this.where(i, this.time); return out.set(spot.x, y, spot.z); }
  /** The first of them still standing along a line, zone axes. */
  ray(from: THREE.Vector3, dir: THREE.Vector3, max: number): { i: number; d: number; head: boolean } | null {
    let best: { i: number; d: number; head: boolean } | null = null, far = max;
    const flat = dir.x * dir.x + dir.z * dir.z;
    for (let i = 0; i < this.count; i++) {
      if (this.down.has(i)) continue;
      const y = this.where(i, this.time), dx = spot.x - from.x, dz = spot.z - from.z;
      // The nearest the line comes to them on the plan, and how high it is by then.
      const t = flat > 1e-6 ? (dx * dir.x + dz * dir.z) / flat : 0, off = (dx - dir.x * t) ** 2 + (dz - dir.z * t) ** 2;
      if (t <= 0 || t >= far || off > 0.09) continue;
      const h = from.y + dir.y * t - y;
      if (h < 0 || h > HEIGHT || (h > 1.56 && off > 0.03)) continue;
      far = t; best = { i, d: Math.max(0.05, t - Math.sqrt(0.09 - off)), head: h > 1.56 };
    }
    return best;
  }
  within(at: THREE.Vector3, r: number, each: (i: number) => void) {
    for (let i = 0; i < this.count; i++) { if (this.down.has(i)) continue; const y = this.where(i, this.time); if ((spot.x - at.x) ** 2 + (spot.z - at.z) ** 2 < r * r && Math.abs(y + 1 - at.y) < r + 1) each(i); }
  }
  /** Puts one down: which way they go, metres a second along the floor and off it, and whether there is anything left. */
  fell(i: number, dir: THREE.Vector3, push: number, hop: number, gone: boolean) {
    const y = this.where(i, this.time), l = Math.hypot(dir.x, dir.z), k = l > 0.05 ? 1 / l : 0;
    this.down.set(i, { t: 0, x: spot.x, y, z: spot.z, ry: spot.ry, dx: k ? dir.x * k : Math.sin(spot.ry), dz: k ? dir.z * k : Math.cos(spot.ry), push, hop, gone });
    this.last.set(1e9, 0, 0);
  }
  get fallen() { return this.down.size; }
  /** The dead are taken away and their places filled. */
  revive() { if (this.down.size) { this.down.clear(); this.last.set(1e9, 0, 0); } }
  /** Over they go: about their own feet, along the floor a little, and then they stay there. */
  private lay(i: number, eye: THREE.Vector3) {
    const f = this.down.get(i)!;
    if (f.gone) return;
    const go = 1 - Math.exp(-f.t * 3.2), s = (f.push / 3.2) * go * 0.55, air = f.hop ? Math.max(0, f.hop * f.t - 4.9 * f.t * f.t) : 0, k = Math.min(1, f.t / (f.hop ? 0.7 : 0.55)), tilt = (Math.PI / 2 - 0.04) * k * k;
    const x = f.x + f.dx * s, z = f.z + f.dz * s, y = f.y + air + 0.15 * Math.sin(tilt), l = this.lod[Math.hypot(x - eye.x, y - eye.y, z - eye.z) < NEAR ? 0 : 1]!, n = l.n++;
    q1.setFromAxisAngle(p0.set(f.dz, 0, -f.dx), tilt).multiply(q0.setFromAxisAngle(UP, f.ry));
    m4.compose(p0.set(x, y, z), q1, s0.setScalar(1)).toArray(l.mesh.instanceMatrix.array as Float32Array, n * 16);
    l.gait.setXY(n, 0, 0);
  }

  private put(d: number, x: number, y: number, z: number, ry: number, k: number, step: number, swing: number) {
    const l = this.lod[d < NEAR ? 0 : d < MID ? 1 : 2]!, n = l.n++;
    m4.compose(p0.set(x, y, z), q0.setFromAxisAngle(UP, ry), s0.setScalar(k)).toArray(l.mesh.instanceMatrix.array as Float32Array, n * 16);
    l.gait.setXY(n, step, swing);
  }
  /** `eye` in the axes the ranks stand in. */
  update(time: number, eye: THREE.Vector3) {
    const dt = Math.min(0.1, Math.max(0, time - this.time));
    let falling = false;
    for (const d of this.down.values()) if (d.t < 2.5) { d.t += dt; falling = true; }
    this.time = time;
    this.u.uEye.value.copy(eye); this.turn++;
    if (!this.stroll && !falling && !this.marchers.length && !this.errands.size && eye.distanceToSquared(this.last) < 1) return;
    this.last.copy(eye);
    for (const l of this.lod) l.n = 0;
    for (let i = 0; i < this.count; i++) {
      if (this.down.has(i)) { this.lay(i, eye); continue; }
      const y = this.where(i, time), walk = i >= this.list.length, own = walk ? 0 : this.stroll?.[i] ?? 0; if (this.stroll && !walk) { this.steps ??= new Float32Array(this.list.length); this.steps[i]! += own * dt * 3.4; }
      // In step, all of them: that is the point of it.
      this.put(Math.hypot(spot.x - eye.x, y - eye.y, spot.z - eye.z), spot.x, y, spot.z, spot.ry, 0.97 + (hash32(i, 5) % 100) * 0.0006, walk ? time * PACE * 3.9 : this.steps?.[i] ?? 0, walk ? 0.42 : Math.min(0.5, own * 0.4));
    }
    for (const [who, e] of this.errands) {
      if (this.turn - e.at > 2) { this.errands.delete(who); continue; }
      this.put(Math.hypot(e.x - eye.x, e.y - eye.y, e.z - eye.z), e.x, e.y, e.z, e.ry, 1, e.step, Math.min(1, e.speed) * 0.42);
    }
    for (const l of this.lod) { l.mesh.count = l.n; l.mesh.visible = l.n > 0; l.mesh.instanceMatrix.clearUpdateRanges(); l.mesh.instanceMatrix.addUpdateRange(0, l.n * 16); l.gait.clearUpdateRanges(); l.gait.addUpdateRange(0, l.n * 2); l.mesh.instanceMatrix.needsUpdate = l.gait.needsUpdate = true; }
  }

  /** Nobody walks through a soldier, not even the one who owns them. Zone axes. */
  collide(p: { x: number; y: number; z: number }, r: number) {
    let from = 0;
    for (const c of this.muster.cohorts) {
      const first = from; from += c.files * c.ranks;
      if (Math.abs(p.y - (c.y ?? 0)) > 1.6 || Math.hypot(p.x - c.x, p.z - c.z) > 0.5 * Math.hypot(c.files * FILE, c.ranks * RANK) + 1) continue;
      const s = Math.sin(c.ry), k = Math.cos(c.ry), dx = p.x - c.x, dz = p.z - c.z, a = dx * k - dz * s, b = dx * s + dz * k;
      const i = Math.min(c.files - 1, Math.max(0, Math.round(a / FILE + (c.files - 1) / 2))), j = Math.min(c.ranks - 1, Math.max(0, Math.round(b / RANK + (c.ranks - 1) / 2)));
      const ea = a - (i - (c.files - 1) / 2) * FILE, eb = b - (j - (c.ranks - 1) / 2) * RANK, d = Math.hypot(ea, eb), R = r * 0.7 + 0.24;
      if (d >= R || d < 1e-4 || this.down.has(first + i * c.ranks + j)) continue;
      const m = (R - d) / d; p.x += (ea * k + eb * s) * m; p.z += (-ea * s + eb * k) * m;
    }
  }
  dispose() { for (const t of this.trash) t.dispose(); }
}
