import * as THREE from 'three';
import { smoothstep, type Rgb } from '../core/math';
import { KNOWN } from '../universe/faces';
import { PEOPLE_IDS } from '../universe/peoples';
import { BONES, gait, pose, type Doing } from './figure-pose';
import type { Limb } from '../game/gore';
import { loadPeople, peopleNow, type BodyPart, type HeadPart, type Part, type People } from './figure-load';
import { Hats } from './hats';
import { kinBlood, kinBody, kinBusy, kinExtra, kinSelf, kinUniforms, kinWork, wayOf, type KinBody } from './kin';
import { KIN_EMIT, KIN_NORMAL, KIN_PARS, KIN_ROUGH, KIN_VERT } from './kin-skin';
import { patchLit, type LitUniforms } from './lit';

/** Everything about one person that the shader wants, in a row of a texture: bones, where they stand, colours, which maps. */
const ROW = 99, PLACE = BONES * 3, DYE = PLACE + 3, /** Colour of what they are full of, with how many places it is coming out of; and where those are, on the pattern, with how far it has spread. */ HURT = DYE + 7, WOUNDS = 6;
const VERT = /* glsl */ `
  attribute vec4 aAt, aBone, aHold; attribute float aRow; uniform highp sampler2D uRows; uniform float uHead;
  #ifdef FACE
    attribute vec4 aBlink, aTalk;
  #endif
  vec4 row(int x) { return texelFetch(uRows, ivec2(x, int(aRow)), 0); }
  #ifdef KIN
    ${KIN_VERT}
  #endif
  varying vec3 vRest; varying float vGone; flat varying vec4 vHurt; flat varying float vWho, vCut;
  void figure(inout vec3 p, inout vec3 n) {
    vec4 who = row(${DYE + 4});
    #ifdef FACE
      p += aBlink.xyz * (who.z / 50.0) + aTalk.xyz * (who.w / 25.0);
    #endif
    p += row(${DYE + 5}).xyz * uHead;
    #ifdef KIN
      kinShape(p, who, row(${DYE + 3}).w, row(${DYE + 5}).xyz);
    #endif
    vRest = p; vHurt = row(${HURT}); vWho = aRow;
    // Bones that are elsewhere, a bit each. Whatever hangs on them is not drawn; heads are left out whole by whoever counts them.
    int off = uHead > 0.5 ? 0 : int(row(${DYE + 5}).w + 0.5); vCut = off != 0 || row(${DYE + 5}).w > 0.5 ? 1.0 : 0.0; vGone = 0.0;
    vec4 a = vec4(0.0), b = a, c = a; ivec4 k = ivec4(aBone + 0.5) * 3;
    for (int i = 0; i < 4; i++) { float w = aHold[i]; if (w > 0.0) { if (((off >> (k[i] < 69 ? k[i] / 3 : 0)) & 1) == 1) vGone += w; a += row(k[i]) * w; b += row(k[i] + 1) * w; c += row(k[i] + 2) * w; } }
    #ifdef KIN
      if (!kinHas(who.y)) vGone = 1.0;
    #endif
    vec4 q = vec4(p, 1.0); q = vec4(dot(a, q), dot(b, q), dot(c, q), 1.0); n = vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n));
    a = row(${PLACE}); b = row(${PLACE + 1}); c = row(${PLACE + 2});
    p = vec3(dot(a, q), dot(b, q), dot(c, q));
    #ifdef KIN
      if (!kinHas(who.y)) p = vec3(a.w, b.w, c.w);
    #endif
    n = normalize(vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n)));
  }`;
const FRAG_PARS = /* glsl */ `
  varying vec2 vUvF; varying float vPart, vGone; varying vec3 vRest; flat varying vec4 vTop, vLow, vSkin, vHair, vTrim, vHurt; flat varying float vLayer, vWho, vCut; uniform highp sampler2D uRows;
  uniform highp sampler2DArray uMap; uniform highp sampler2DArray uBump; uniform float uHead, uFill, uGain, uBumpy; uniform vec3 uAmb; float gSkin, gCloth, gWet;
  float hash3(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float lump(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0.0, 1.0);
    return mix(mix(mix(hash3(i), hash3(i + e.yxx), f.x), mix(hash3(i + e.xyx), hash3(i + e.yyx), f.x), f.y), mix(mix(hash3(i + e.xxy), hash3(i + e.yxy), f.x), mix(hash3(i + e.xyy), hash3(i + e.yyy), f.x), f.y), f.z); }
  float grey(vec3 c) { return dot(c, vec3(0.3, 0.6, 0.1)); }
  #ifdef KIN
    uniform float uTimeK; ${KIN_PARS}
  #endif`;
const FRAG_COLOR = /* glsl */ `
  if (vGone > 0.5) discard;
  {
    vec4 t = texture(uMap, vec3(vUvF, vLayer)); int part = int(vPart + 0.5); gSkin = 0.0; gCloth = 0.0; vec3 c = t.rgb;
    if (part == 0) { c = t.rgb * vSkin.rgb * 2.381; gSkin = 1.0; }
    else if (part == 3) { float far = smoothstep(0.0, 3.0, log2(max(length(fwidth(vUvF)) * 700.0, 1.0))); if (t.a < mix(0.42, 0.16, far)) discard; c = vHair.rgb * clamp(grey(t.rgb) / vHair.w, 0.12, 2.6); }
    else if (part == 6) c = vHair.rgb;
    else if (part == 1 || part == 2) {
      // The weave takes the dye. Stripes, buttons and ties stay as they came, or go with the uniform.
      vec4 d = part == 1 ? vTop : vLow; float g = grey(t.rgb), r = (g + 0.012) / (d.w + 0.012); gCloth = 1.0;
      vec3 own = mix(t.rgb, vTrim.rgb * (0.4 + 1.6 * g), vTrim.w); c = mix(own, d.rgb * min(r, 1.0 + 0.35 * (r - 1.0) + 0.5), t.a);
    }
    #ifdef KIN
      c = kinLook(part, t.rgb, t.a, max(length(dFdx(vRest)), length(dFdy(vRest))));
    #endif
    gWet = 0.0;
    if (vHurt.w > 0.5) {
      // Soaks outwards, further down than up, and not evenly.
      float n = lump(vRest * 38.0) * 0.6 + lump(vRest * 95.0) * 0.4;
      for (int i = 0; i < int(vHurt.w + 0.5); i++) {
        vec4 w = texelFetch(uRows, ivec2(${HURT + 1} + i, int(vWho + 0.5)), 0); vec3 d = vRest - w.xyz; d.y *= d.y < 0.0 ? 0.55 : 1.25;
        gWet = max(gWet, smoothstep(1.0, 0.72, length(d) / max(w.w, 0.001) + (n - 0.5) * 0.7));
      }
      if (part > 3 && part != 6 && (part < 10 || part == 13)) gWet = 0.0;
      c = mix(c, vHurt.rgb * (0.55 + 0.6 * n), gWet * 0.93);
    }
    if (vHurt.w < 0.0) {
      float n = lump(vRest * 24.0) * 0.55 + lump(vRest * 80.0) * 0.45, k = -vHurt.w; k = smoothstep(1.0 - k, 1.15 - k * 0.8, n * 0.7 + 0.25) * min(1.0, k * 1.6);
      c = mix(c, vHurt.rgb * (0.7 + 0.5 * n), k); gWet = k * 0.8;
    }
    if (vCut > 0.5 && part != 3 && part != 6) {
      // The inside of a sleeve, after a day like this one; and the last of the skin before the edge.
      float n = lump(vRest * 55.0) * 0.6 + lump(vRest * 140.0) * 0.4, k = gl_FrontFacing ? smoothstep(0.02, 0.3, vGone + (n - 0.5) * 0.3) : 1.0;
      c = mix(c, abs(vHurt.rgb) * (0.7 + 1.5 * n) + vec3(0.02) * n, k); gWet = max(gWet, k * 0.9);
    }
    diffuseColor.rgb = c;
  }`;
const FRAG_ROUGH = /* glsl */ `roughnessFactor = gSkin > 0.5 ? 0.5 : gCloth > 0.5 ? 0.88 : vPart > 5.5 ? 0.6 : vPart > 4.5 ? 0.08 : vPart < 3.5 ? 0.62 : 0.55; roughnessFactor = mix(roughnessFactor, 0.24, gWet * 0.8);
  #ifdef KIN
    ${KIN_ROUGH}
  #endif`;
const FRAG_NORMAL = /* glsl */ `
  if (uBumpy > 0.0 && vPart > 0.5 && vPart < 4.5) {
    vec3 m = texture(uBump, vec3(vUvF, vLayer)).xyz * 2.0 - 1.0, q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vUvF), s1 = dFdy(vUvF);
    vec3 a = cross(q1, normal), b = cross(normal, q0), T = a * s0.x + b * s1.x, B = -(a * s0.y + b * s1.y); float l = max(dot(T, T), dot(B, B));
    if (l > 0.0) { float k = inversesqrt(l) * uBumpy; normal = normalize(T * (m.x * k) + B * (m.y * k) + normal * max(m.z, 0.2)); }
  }
  #ifdef KIN
    ${KIN_NORMAL}
  #endif`;
const FRAG_EMIT = /* glsl */ `
  {
    vec3 q = -vViewPosition - uPC, up = normalize(q), V = normalize(vViewPosition);
    totalEmissiveRadiance += diffuseColor.rgb * (uAmb + uFill * (0.7 + 0.3 * normal.y));
    totalEmissiveRadiance += diffuseColor.rgb * sunAt(-vViewPosition) * max(dot(up, uSunV), 0.0) * 0.06 * (0.5 - 0.5 * dot(normal, up));
    totalEmissiveRadiance += diffuseColor.rgb * mix(skyAt(-vViewPosition, normal) * 0.18 * pow(1.0 - saturate(dot(normal, V)), 3.0), vec3(1.0, 0.42, 0.28) * sunAt(-vViewPosition) * 0.02 * saturate(dot(normal, uSunV) * 0.5 + 0.55), gSkin);
  }
  #ifdef KIN
    ${KIN_EMIT}
  #endif`;

/** Bits of people on the ground, at most, and what shape a cut leaves. */
const PIECES = 28, CAPS = 160;
interface Cut { /** Bones that go, by number. */ bones: readonly number[]; /** Where, and which way the end of it points: along the bone before. */ at: number; from: number; to: number; thick: number }
const CUTS: Record<Limb, Cut> = {
  head: { bones: [4], at: 3, from: 2, to: 4, thick: 0.062 },
  armR: { bones: [6, 7, 8, 9], at: 6, from: 5, to: 7, thick: 0.062 }, foreR: { bones: [7, 8, 9], at: 7, from: 6, to: 8, thick: 0.045 },
  armL: { bones: [11, 12, 13, 14], at: 11, from: 10, to: 12, thick: 0.062 }, foreL: { bones: [12, 13, 14], at: 12, from: 11, to: 13, thick: 0.045 },
  legR: { bones: [15, 16, 17, 18], at: 15, from: 0, to: 16, thick: 0.09 }, shinR: { bones: [16, 17, 18], at: 16, from: 15, to: 17, thick: 0.06 },
  legL: { bones: [19, 20, 21, 22], at: 19, from: 0, to: 20, thick: 0.09 }, shinL: { bones: [20, 21, 22], at: 20, from: 19, to: 21, thick: 0.06 },
};
const ALL = (1 << BONES) - 1, maskOf = (l: Limb) => CUTS[l].bones.reduce((m, b) => m | (1 << b), 0), ORDER = Object.keys(CUTS) as Limb[];
/** What bits fall on, in the crowd's axes. */
export interface Ground { up: THREE.Vector3; gravity: number; /** Height of a place above whatever is under it. */ alt(p: THREE.Vector3): number; wall?(from: THREE.Vector3, dir: THREE.Vector3, max: number): { d: number; normal: THREE.Vector3 } | null }
/** Part of somebody with a life of its own: two ends and what is between them. */
export interface Piece {
  limb: Limb; row: number; body: number; head: number; t: number; still: number; thick: number; long: number;
  /** The two ends and where they were, the turn since it came off, and how things stood then. */
  a: THREE.Vector3; b: THREE.Vector3; pa: THREE.Vector3; pb: THREE.Vector3; turn: THREE.Quaternion; mid0: THREE.Vector3; place0: THREE.Matrix4;
  /** Hardest knock in the last update, metres a second. */ knock: number; rgb: Rgb;
}
interface Lot { mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; /** Casts its shadow. */ cast?: THREE.Mesh<THREE.InstancedBufferGeometry>; rows: Float32Array; at: THREE.InstancedBufferAttribute; n: number }
/** Who somebody turned out to be. */
interface Who { body: number; head: number; size: number; hair: Rgb; /** Which of the peoples, and what sort of one: see kin.ts. */ kin?: number; sort?: number; own?: number }
/** Bodies of the peoples come after everybody else's, two each. */
const KIN = 100;
const HAIRS: Rgb[] = [[0.012, 0.01, 0.009], [0.03, 0.019, 0.012], [0.07, 0.04, 0.02], [0.16, 0.09, 0.04], [0.32, 0.2, 0.09], [0.17, 0.05, 0.02], [0.02, 0.018, 0.02]], DYED: Rgb[] = [[0.05, 0.12, 0.2], [0.24, 0.04, 0.1], [0.04, 0.15, 0.1]], GREYS: Rgb[] = [[0.3, 0.3, 0.3], [0.5, 0.49, 0.47], [0.16, 0.155, 0.15]];
const DUTY = ['m-jacket', 'm-vest', 'm-work', 'm-suit', 'f-suit', 'f-work', 'f-tee'], PLAY = ['m-tee', 'm-stripes', 'm-vest', 'm-work', 'f-tee', 'f-midi', 'f-skirt', 'f-work'];
const SMART = [[], ['m-suit'], ['m-jacket', 'm-suit']];
const NEAR = 11, MID = 42;

/** Draws people who have a face. `Crowd` decides who, where and what they are doing. */
export class Figures {
  ready = false;
  private P!: People;
  private rows: Float32Array;
  private tex: THREE.DataTexture;
  private lots: Lot[][][] = [[], []];
  private who: (Who | null)[];
  /** 1 for those buttoned up to the neck, 2 for those dressed to fly. Set before they are met. */
  readonly smart: Uint8Array;
  private age: Uint8Array;
  private luck: Float32Array;
  private mats: THREE.Material[] = [];
  private depth: THREE.Material[] = [];
  private dead = false;
  private tick = 0; private dt = 0;
  private near = NEAR;
  private close = 0;
  private uBumpy = { value: 1 };
  private own = new Map<number, [number, number, number]>();
  private bodies: BodyPart[] = [];
  /** Which of the peoples somebody is, plus one; 0 for the usual sort. Set before they are met. */
  readonly kin: Uint8Array;
  /** What has come off people, newest last. Theirs to fall about with; `ground` says on what. */
  readonly pieces: Piece[] = [];
  ground: Ground | null = null;
  private bloodOf = new Map<number, Rgb>();
  private caps: { flesh: THREE.InstancedMesh; bone: THREE.InstancedMesh; n: number } | null = null;
  private hats: Hats | null = null;
  private eye = new THREE.Vector3();
  private hurts: Uint16Array; private stale: Float32Array; private full: Float32Array;

  constructor(private root: THREE.Object3D, private lit: LitUniforms, private shared: Record<string, THREE.IUniform>, private max: number, private fine: number, rich: boolean, /** How high shoulders are in each cast, as everybody who hands them things believes. */ private shoulder: readonly number[]) {
    this.rows = new Float32Array(ROW * 4 * (max + PIECES)); this.hurts = new Uint16Array(max); this.kin = new Uint8Array(max); this.stale = new Float32Array(max); this.full = new Float32Array(max * WOUNDS);
    this.tex = new THREE.DataTexture(this.rows, ROW, max + PIECES, THREE.RGBAFormat, THREE.FloatType);
    this.who = new Array<Who | null>(max).fill(null); this.smart = new Uint8Array(max); this.age = new Uint8Array(max); this.luck = new Float32Array(max);
    const now = peopleNow();
    if (now) this.dress(now); else loadPeople(rich).then((p) => { if (!this.dead) this.dress(p); }, (e: unknown) => console.warn('no people', e));
  }
  /** One of each material people are drawn with, for getting their programs ready before there is anybody to draw. */
  static async rehearsal(lit: LitUniforms, rich: boolean): Promise<THREE.Material[]> {
    await loadPeople(rich); const f = new Figures(new THREE.Group(), lit, { uTime: { value: 0 } }, 1, 1, rich, [1.4]);
    return [...f.mats, ...PEOPLE_IDS.map((_, k) => f.material(false, false, { uKin: { value: k } }))];
  }
  private material(head: boolean, face: boolean, kin?: Record<string, THREE.IUniform>) {
    const u = { ...kin, ...(kin && { uTimeK: this.shared.uTime }), ...this.shared, uRows: { value: this.tex }, uHead: { value: head ? 1 : 0 }, uMap: { value: head ? this.P.faces : this.P.cloth }, uBump: { value: this.P.bump }, uBumpy: head ? { value: 0 } : this.uBumpy };
    const m = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: THREE.DoubleSide }), this.lit, {
      key: `figure${face ? 'f' : ''}${kin ? 'k' : ''}`, uniforms: u,
      vertPars: `${VERT}\nvarying vec2 vUvF; varying float vPart; flat varying vec4 vTop, vLow, vSkin, vHair, vTrim; flat varying float vLayer;`,
      vertNormal: 'vec3 rp = aAt.xyz; figure(rp, objectNormal);',
      vertBegin: `transformed = rp; vUvF = uv; vPart = aAt.w; vTop = row(${DYE}); vLow = row(${DYE + 1}); vSkin = row(${DYE + 2}); vHair = row(${DYE + 3}); vTrim = row(${DYE + 6}); vec4 lay = row(${DYE + 4}); vLayer = uHead > 0.5 ? lay.y : lay.x;`,
      fragPars: FRAG_PARS, color: FRAG_COLOR, rough: FRAG_ROUGH, normal: FRAG_NORMAL, emissive: FRAG_EMIT,
    });
    if (face) m.defines = { ...m.defines, FACE: '' }; /* One people to a shader: all eight in one took Windows twelve seconds. */ if (kin) m.defines = { ...m.defines, KIN: kin.uKin!.value as number };
    this.mats.push(m);
    return m;
  }
  private shade(head: boolean, kin?: Record<string, THREE.IUniform>) {
    const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    d.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { ...kin, uTimeK: this.shared.uTime, uRows: { value: this.tex }, uHead: { value: head ? 1 : 0 } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 dn = normal; transformed = aAt.xyz; figure(transformed, dn);');
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vGone;\nvoid main() {\n  if (vGone > 0.5) discard;');
    };
    d.customProgramCacheKey = () => `figure-depth${kin ? '-kin' : ''}`; if (kin) d.defines = { ...d.defines, KIN: '' }; this.depth.push(d); return d;
  }
  /** Meshes for one shape, one for each size of it. */
  private hang(b: Part, mats: readonly THREE.Material[], D: THREE.Material, what: string): Lot[] {
    return b.lods.map((g, l) => {
      const o = new THREE.InstancedBufferGeometry(), room = (l === 0 ? Math.min(this.fine, this.max) : this.max) + PIECES, rows = new Float32Array(room), at = new THREE.InstancedBufferAttribute(rows, 1).setUsage(THREE.DynamicDrawUsage);
      for (const k of Object.keys(g.attributes)) o.setAttribute(k, g.getAttribute(k)); o.setIndex(g.index); o.setAttribute('aRow', at); o.instanceCount = 0;
      const m = new THREE.Mesh(o, mats[l]!);
      m.frustumCulled = false; m.visible = false; m.receiveShadow = true; m.castShadow = false; m.name = `${what}-${b.name}`;
      this.root.add(m); const lot: Lot = { mesh: m, rows, at, n: 0 };
      // Nobody can tell from a shadow how well somebody is sewn: what casts it is the next size down. It is in the scene for that alone, and draws nobody in the picture itself.
      const rough = b.lods[l + 1]; if (rough) {
        const q = new THREE.InstancedBufferGeometry(); for (const k of Object.keys(rough.attributes)) q.setAttribute(k, rough.getAttribute(k)); q.setIndex(rough.index); q.setAttribute('aRow', at); q.instanceCount = 0;
        const c = (lot.cast = new THREE.Mesh(q, mats[l]!)); c.frustumCulled = false; c.visible = false; c.castShadow = true; c.customDepthMaterial = D; c.name = m.name; c.onBeforeShadow = () => { q.instanceCount = lot.n; }; c.onBeforeRender = () => { q.instanceCount = 0; }; this.root.add(c);
      }
      return lot;
    });
  }
  /** The bodies of a people, once somebody has sewn them. Nothing until then. */
  private kinLot(kin: number, n: number): boolean {
    const i = KIN + kin * 2 + n;
    if (this.lots[0]![i]) return true;
    const b = kinBody(this.P, kin, n); if (!b) return false;
    const u = kinUniforms(kin, b), m = this.material(false, false, u); this.bodies[i] = b; this.lots[0]![i] = this.hang(b, [m, m, m], this.shade(false, u), 'kin'); return true;
  }
  private dress(p: People) {
    this.P = p; this.bodies = [...p.bodies];
    const mats = [this.material(false, false), this.material(true, false), this.material(true, true)];
    const D = [this.shade(false), this.shade(true)];
    [p.bodies, p.heads].forEach((list, h) => list.forEach((b, i) => {
      this.lots[h]![i] = this.hang(b, h ? [mats[2]!, mats[1]!, mats[1]!] : [mats[0]!, mats[0]!, mats[0]!], D[h]!, h ? 'head' : 'body');
    }));
    this.ready = true;
  }
  /** Forgets who is in a slot. */
  forget(i: number) { this.who[i] = null; this.age[i] = 0; this.clean(i); }
  /** Where slot `i`'s joints were last drawn, in the order `Rag` has them, in the axes the crowd stands in. False if they have not been. */
  joints(i: number, out: Float64Array): boolean {
    const w = this.who[i];
    if (!w || !this.age[i] || !this.ready) return false;
    const F = this.bodies[w.body]!.frame.at;
    for (let k = 0; k < JOINTS.length; k++) {
      const b = JOINTS[k]!; this.spot(i, b, F[b * 3]!, F[b * 3 + 1]! + (b === 4 ? 0.09 : 0), F[b * 3 + 2]!, out, k * 3);
    }
    return true;
  }
  /** A place on the pattern, moved with bone `b` to where it is now. */
  private spot(i: number, b: number, x: number, y: number, z: number, out: Float64Array, at: number) {
    const R = this.rows, o = i * ROW * 4, m = o + b * 12, q = o + PLACE * 4;
    const X = R[m]! * x + R[m + 1]! * y + R[m + 2]! * z + R[m + 3]!, Y = R[m + 4]! * x + R[m + 5]! * y + R[m + 6]! * z + R[m + 7]!, Z = R[m + 8]! * x + R[m + 9]! * y + R[m + 10]! * z + R[m + 11]!;
    for (let c = 0; c < 3; c++) out[at + c] = R[q + c * 4]! * X + R[q + c * 4 + 1]! * Y + R[q + c * 4 + 2]! * Z + R[q + c * 4 + 3]!;
  }
  /** Marks a wound at a point in the crowd's axes: the nearest part of them takes it, and it moves with them. `size` metres across when it is done spreading. */
  wound(i: number, at: { x: number; y: number; z: number }, size: number, rgb: Rgb) {
    const w = this.who[i];
    if (!w || !this.age[i] || !this.ready) return;
    const F = this.bodies[w.body]!.frame.at, R = this.rows, o = i * ROW * 4;
    let best = 9, bone = 2; const near = [0, 0, 0];
    for (const [a, b] of LIMBS) {
      this.spot(i, a, F[a * 3]!, F[a * 3 + 1]!, F[a * 3 + 2]!, s6, 0); this.spot(i, b, F[b * 3]!, F[b * 3 + 1]!, F[b * 3 + 2]!, s6, 3);
      const dx = s6[3]! - s6[0]!, dy = s6[4]! - s6[1]!, dz = s6[5]! - s6[2]!, t = Math.min(1, Math.max(0, ((at.x - s6[0]!) * dx + (at.y - s6[1]!) * dy + (at.z - s6[2]!) * dz) / (dx * dx + dy * dy + dz * dz || 1)));
      const nx = s6[0]! + dx * t, ny = s6[1]! + dy * t, nz = s6[2]! + dz * t, l = Math.hypot(at.x - nx, at.y - ny, at.z - nz) - (a < 4 ? 0.2 : 0);
      if (l < best) { best = l; bone = a; near[0] = nx; near[1] = ny; near[2] = nz; }
    }
    // Shots land on somebody rather rounder than they are: bring it in to the skin.
    // The spine runs down the back, so there is more of them in front of it.
    const P0 = o + PLACE * 4, ahead = Math.sign(F[18 * 3 + 2]! - F[17 * 3 + 2]!), front = ((at.x - near[0]!) * R[P0 + 2]! + (at.y - near[1]!) * R[P0 + 6]! + (at.z - near[2]!) * R[P0 + 10]!) * ahead;
    if (bone < 4) size *= 1.25;
    const thick = bone < 4 ? (front > 0 ? 0.2 : 0.1) : bone === 4 ? 0.09 : 0.055, l = Math.hypot(at.x - near[0]!, at.y - near[1]!, at.z - near[2]!) || 1, k = Math.min(1, thick / l), p = [near[0]! + (at.x - near[0]!) * k, near[1]! + (at.y - near[1]!) * k, near[2]! + (at.z - near[2]!) * k];
    for (const m of [PLACE, bone * 3]) {
      const q = o + m * 4, x = p[0]! - R[q + 3]!, y = p[1]! - R[q + 7]!, z = p[2]! - R[q + 11]!, s = 1 / (R[q]! ** 2 + R[q + 4]! ** 2 + R[q + 8]! ** 2);
      for (let c = 0; c < 3; c++) p[c] = (R[q + c]! * x + R[q + 4 + c]! * y + R[q + 8 + c]! * z) * s;
    }
    const H = o + HURT * 4, n = this.hurts[i]! % WOUNDS, q = H + 4 + n * 4;
    this.hurts[i]!++; this.stale[i] = 9; this.full[i * WOUNDS + n] = size;
    R[H] = rgb[0]; R[H + 1] = rgb[1]; R[H + 2] = rgb[2]; R[H + 3] = Math.min(this.hurts[i]!, WOUNDS); R[q] = p[0]!; R[q + 1] = p[1]!; R[q + 2] = p[2]!; R[q + 3] = size * 0.3;
  }
  /** Washes all of them with a colour, `k` 0 to 1: frost, or soot. Nothing gives them back their own, wounds and all. */
  tint(i: number, rgb: Rgb, k: number) {
    const H = (i * ROW + HURT) * 4, R = this.rows;
    if (k > 0.01) { if (R[H + 3]! >= 0) this.own.set(i, [R[H]!, R[H + 1]!, R[H + 2]!]); R[H] = rgb[0]; R[H + 1] = rgb[1]; R[H + 2] = rgb[2]; R[H + 3] = -k; }
    else if (R[H + 3]! < 0) { const o = this.own.get(i) ?? [0, 0, 0]; R[H] = o[0]; R[H + 1] = o[1]; R[H + 2] = o[2]; R[H + 3] = Math.min(this.hurts[i]!, WOUNDS); }
  }
  /** Good as new. */
  clean(i: number) { this.hurts[i] = this.stale[i] = 0; this.rows[(i * ROW + HURT) * 4 + 3] = 0; this.rows[(i * ROW + DYE + 5) * 4 + 3] = 0; this.bloodOf.delete(i); }

  // ---- in pieces

  private mask(i: number) { return Math.round(this.rows[(i * ROW + DYE + 5) * 4 + 3]!); }
  /** Where a cut is and which way it looks, in the crowd's axes: the end that is still on somebody, or the end that is not. */
  stump(row: number, body: number, limb: Limb, other: boolean, at: THREE.Vector3, out: THREE.Vector3) {
    const F = this.bodies[body]!.frame.at, c = CUTS[limb], one = (bone: number, j: number, o: number) => this.spot(row, bone, F[j * 3]!, F[j * 3 + 1]!, F[j * 3 + 2]!, s6, o);
    // Each side keeps its own idea of where the joint is, for as long as they are together it is the same one.
    if (other) { one(c.at, c.at, 0); one(c.at, c.to, 3); out.set(s6[0]! - s6[3]!, s6[1]! - s6[4]!, s6[2]! - s6[5]!); at.fromArray(s6, 0); }
    else { one(c.from, c.at, 0); one(c.from, c.from, 3); at.fromArray(s6, 0); out.set(s6[0]! - s6[3]!, s6[1]! - s6[4]!, s6[2]! - s6[5]!); if (c.from === 0) { out.normalize(); one(0, 2, 3); d3.set(s6[0]! - s6[3]!, s6[1]! - s6[4]!, s6[2]! - s6[5]!).normalize(); out.add(d3.multiplyScalar(1.4)); } }
    out.normalize();
    return at;
  }
  /** The same for whoever is in slot `i`. */
  cutOf(i: number, limb: Limb, at: THREE.Vector3, out: THREE.Vector3) { const w = this.who[i]; return !!w && !!this.age[i] && this.ready && !!this.stump(i, w.body, limb, false, at, out); }
  /** Takes something off somebody and throws it, `vel` in the crowd's axes; or only takes it off, if `burst`. */
  sever(i: number, limb: Limb, vel: THREE.Vector3, rgb: Rgb, burst = false): boolean {
    const w = this.who[i];
    if (!w || !this.age[i] || !this.ready) return false;
    const R = this.rows, o = i * ROW * 4, at = o + (DYE + 5) * 4 + 3, was = this.mask(i), m = maskOf(limb);
    if ((was & m) === m) return false;
    const F = this.bodies[w.body]!.frame.at, c = CUTS[limb], H = o + HURT * 4;
    this.bloodOf.set(i, rgb);
    // Soaked, for a hand's breadth on either side.
    if (R[H + 3]! >= 0) { const n = this.hurts[i]! % WOUNDS, q = H + 4 + n * 4; this.hurts[i]!++; this.stale[i] = 9; this.full[i * WOUNDS + n] = c.thick * 4.2; R[H] = rgb[0]; R[H + 1] = rgb[1]; R[H + 2] = rgb[2]; R[H + 3] = Math.min(this.hurts[i]!, WOUNDS); for (let k = 0; k < 3; k++) R[q + k] = F[c.at * 3 + k]!; R[q + 3] = c.thick * 2.4; }
    if (!burst) {
      const row = this.pieces.length < PIECES ? this.max + this.pieces.length : this.pieces.shift()!.row, p = row * ROW * 4;
      R.copyWithin(p, o, o + ROW * 4);
      // Everything but what has come off, and whatever had come off before that.
      R[p + (DYE + 5) * 4 + 3] = limb === 'head' && w.kin === undefined ? 1 : (ALL & ~m) | was;
      const spin = () => (Math.random() - 0.5) * 7, a = new THREE.Vector3(), b = new THREE.Vector3();
      this.stump(row, w.body, limb, true, a, b);
      const end = limb === 'head' ? 4 : limb.startsWith('leg') || limb.startsWith('shin') ? (limb.endsWith('R') ? 17 : 21) : limb.endsWith('R') ? 8 : 13;
      this.spot(i, end, F[end * 3]!, F[end * 3 + 1]! + (limb === 'head' ? 0.17 : 0), F[end * 3 + 2]!, s6, 0); b.fromArray(s6, 0);
      const q = p + PLACE * 4, place0 = new THREE.Matrix4().set(R[q]!, R[q + 1]!, R[q + 2]!, R[q + 3]!, R[q + 4]!, R[q + 5]!, R[q + 6]!, R[q + 7]!, R[q + 8]!, R[q + 9]!, R[q + 10]!, R[q + 11]!, 0, 0, 0, 1), k = Math.cbrt(Math.abs(place0.determinant()));
      const dt = 1 / 60, back = (x: THREE.Vector3) => x.clone().addScaledVector(vel, -dt).add(d3.set(spin(), spin(), spin()).multiplyScalar(dt * 0.35));
      this.pieces.push({ limb, row, body: w.body, head: w.head, t: 0, still: 0, thick: (limb === 'head' ? 0.085 : c.thick * 0.85) * k, long: Math.max(0.06, a.distanceTo(b)), a, b, pa: back(a), pb: back(b), turn: new THREE.Quaternion(), mid0: a.clone().add(b).multiplyScalar(0.5), place0, knock: 0, rgb });
    }
    R[at] = was | m;
    return true;
  }
  private fallen(dt: number) {
    const G = this.ground;
    for (const p of this.pieces) {
      p.t += dt; p.knock = 0;
      if (p.still < 0.6 && G) {
        for (let left = Math.min(dt, 0.1); left > 1e-4; left -= 1 / 60) {
          const h = 1 / 60;
          d1.copy(p.b).sub(p.a).normalize();
          for (const [x, was] of [[p.a, p.pa], [p.b, p.pb]] as const) {
            d2.copy(x).sub(was); was.copy(x);
            const l = d2.length(), W = l > 0.06 ? G.wall?.(x, d3.copy(d2).divideScalar(l), l + p.thick) : null;
            if (W) { const into = d2.dot(W.normal); if (into < 0) { p.knock = Math.max(p.knock, -into / h); d2.addScaledVector(W.normal, -into * 1.3).multiplyScalar(0.6); was.copy(x).sub(d2); } }
            x.add(d2).addScaledVector(G.up, -G.gravity * h * h);
          }
          for (let n = 0; n < 3; n++) {
            d2.copy(p.b).sub(p.a); const l = d2.length() || 1e-4, e = (l - p.long) / l / 2; p.a.addScaledVector(d2, e); p.b.addScaledVector(d2, -e);
            for (const [x, was] of [[p.a, p.pa], [p.b, p.pb]] as const) {
              const up = G.alt(x) - p.thick;
              if (up >= 0) continue;
              const v = d3.copy(x).sub(was).dot(G.up);
              x.addScaledVector(G.up, Math.min(-up, 0.25));
              if (n) continue;
              if (-v / h > p.knock) p.knock = -v / h;
              // Meat does not bounce much, and does not slide far.
              d3.copy(x).sub(was); d3.addScaledVector(G.up, -d3.dot(G.up)).multiplyScalar(0.72).addScaledVector(G.up, v < -1.5 * h ? -v * 0.3 : 0); was.copy(x).sub(d3);
            }
          }
          const roll = d2.copy(p.a).sub(p.pa).add(d3.copy(p.b).sub(p.pb)).multiplyScalar(0.5), fast = roll.length();
          d3.copy(p.b).sub(p.a).normalize();
          p.turn.premultiply(q1.setFromUnitVectors(d1, d3));
          // And round, if it is going sideways.
          p.turn.premultiply(q1.setFromAxisAngle(d3, d1.copy(G.up).cross(roll).dot(d3) / Math.max(p.thick, 0.04)));
          p.still = fast / h < 0.12 && G.alt(p.a) < p.thick + 0.05 ? p.still + h : 0;
        }
      }
      const far = this.eye.distanceTo(p.a); if (far > 90) continue;
      m1.makeRotationFromQuaternion(p.turn).setPosition(d1.copy(p.a).add(p.b).multiplyScalar(0.5)).multiply(m2.makeTranslation(-p.mid0.x, -p.mid0.y, -p.mid0.z)).multiply(p.place0);
      const e = m1.elements, R = this.rows, o = (p.row * ROW + PLACE) * 4;
      for (let r = 0; r < 3; r++) { R[o + r * 4] = e[r]!; R[o + r * 4 + 1] = e[4 + r]!; R[o + r * 4 + 2] = e[8 + r]!; R[o + r * 4 + 3] = e[12 + r]!; }
      const h = p.limb === 'head' && p.body < KIN ? 1 : 0, lot = this.lots[h]![h ? p.head : p.body]![far < 7 ? 0 : far < MID ? 1 : 2]!;
      lot.rows[lot.n++] = p.row;
      this.cap(p.row, p.body, p.limb, true, p.rgb);
    }
  }
  /** What is to be seen where something used to be. */
  private cap(row: number, body: number, limb: Limb, other: boolean, rgb: Rgb) {
    const C = this.caps ??= this.butcher();
    if (C.n >= CAPS) return;
    this.stump(row, body, limb, other, d1, d2);
    const o = (row * ROW + PLACE) * 4, k = Math.hypot(this.rows[o]!, this.rows[o + 4]!, this.rows[o + 8]!) * CUTS[limb].thick;
    m1.compose(d1.addScaledVector(d2, -0.15 * k), q1.setFromUnitVectors(d3.set(0, 1, 0), d2), d3.set(k, k, k));
    C.flesh.setMatrixAt(C.n, m1); C.bone.setMatrixAt(C.n, m1);
    C.flesh.setColorAt(C.n++, col.setRGB(rgb[0] * 2.4 + 0.02, rgb[1] * 2.4 + 0.006, rgb[2] * 2.4 + 0.006));
  }
  private butcher() {
    const g = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), P = g.getAttribute('position'), n = (x: number, y: number) => Math.sin(x * 9.1 + y * 5.3) * Math.cos(y * 11.7 - x * 3.1);
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), k = 1 + 0.13 * n(x, z); P.setXYZ(i, x * k, P.getY(i) * (0.42 + 0.22 * n(z, x)), z * k); }
    g.computeVertexNormals();
    const b = new THREE.CylinderGeometry(0.17, 0.24, 0.95, 7, 1), Q = b.getAttribute('position');
    // Snapped, not sawn.
    for (let i = 0; i < Q.count; i++) if (Q.getY(i) > 0) Q.setY(i, 0.55 + 0.3 * Math.sin(i * 2.7));
    b.computeVertexNormals();
    const make = (geo: THREE.BufferGeometry, color: number, rough: number) => {
      const m = patchLit(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 }), this.lit), x = new THREE.InstancedMesh(geo, m, CAPS);
      x.frustumCulled = false; x.count = 0; x.receiveShadow = true; this.mats.push(m); this.root.add(x); return x;
    };
    const flesh = make(g, 0xffffff, 0.3), bone = make(b, 0xcdbd9c, 0.5);
    flesh.setColorAt(0, col.setRGB(1, 1, 1));
    return { flesh, bone, n: 0 };
  }
  private meet(i: number, cast: number, seed: number, uniform: boolean, luck: number, tone: number, young: boolean): Who | null {
    const kin = this.kin[i]! - 1;
    if (kin >= 0) { const K = kinSelf(kin, seed); if (!this.kinLot(kin, K.body)) return null; const at = KIN + kin * 2 + K.body; return (this.who[i] = { body: at, head: 0, size: (this.bodies[at] as KinBody).size, hair: K.second, kin, sort: K.sort, own: K.own }); }
    const h = (n: number) => { let x = Math.imul(seed ^ (n * 0x9e3779b1), 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; }, P = this.P;
    const pick = (list: readonly Part[], n: number, ...tests: ((p: Part) => boolean)[]) => {
      let of = list.map((_, k) => k);
      for (const t of tests) { const less = of.filter((k) => t(list[k]!)); if (less.length) of = less; }
      return of[Math.floor(h(n) * of.length)]!;
    };
    // Even odds first, then clothes: there are more frocks than suits. Frocks are for days off.
    const known = KNOWN.get(seed), sex = known?.sex ?? (h(5) < 0.5 ? 'male' : 'female');
    const body = pick(P.bodies, 1, (p) => (this.smart[i] ? SMART[this.smart[i]!]!.includes(p.name) : young ? PLAY.includes(p.name) : uniform && cast === 0 ? DUTY.includes(p.name) : p.cast === cast), (p) => !!this.smart[i] || p.sex === sex), B = P.bodies[body]!, set = cast > 2 ? cast : 0;
    const dark = tone < 0.1, head = pick(P.heads, 2, (p) => p.cast === set && p.sex === (this.smart[i] ? sex : B.sex), (p) => (known?.old && !young ? (p as HeadPart).old : !young || !(p as HeadPart).old), (p) => set > 2 || ((p as HeadPart).race === 'african') === dark), H = P.heads[head]!;
    const hair = H.old ? GREYS[Math.floor(h(3) * 2)]! : cast === 4 ? ([0.36, 0.38, 0.42] as Rgb) : cast === 3 ? HAIRS[3 + Math.floor(h(3) * 3)]! : h(4) > 0.94 ? DYED[Math.floor(luck * 3)]! : HAIRS[Math.floor(h(3) * (H.race === 'caucasian' ? 6 : 2.6))]!;
    return (this.who[i] = { body, head, size: (this.shoulder[cast]! / B.joints[6]![1]!) * ((this.smart[i] ? sex : B.sex) === 'female' && cast < 3 ? 0.945 : 1), hair });
  }
  /** Metres one round of steps takes slot `i` at `v` metres a second, both in their own size. */
  round(i: number, v: number) { const w = this.who[i]; return w ? gait(this.P.moves, this.bodies[w.body]!.frame.leg, v / w.size, this.luck[i]!).round * w.size : 1.4; }
  begin(dt = 0, eye?: THREE.Vector3) { this.dt = dt; if (kinBusy()) kinWork(4); if (eye) this.eye.copy(eye); if (this.caps) this.caps.n = 0; this.hats?.begin(); this.tick++; this.close = 0; for (const k of this.lots) k.forEach(EMPTY); }
  /** Whether somebody can be drawn yet: the peoples' bodies take a moment to make, the first time. */
  known(i: number) { return !!this.who[i]; }
  /** One person. `m` is where they stand, with their size in it; `d` what they are doing. */
  add(i: number, cast: number, seed: number, dist: number, m: THREE.Matrix4, d: Doing, dye: Float32Array, uniform: boolean, hat = 0) {
    const w = this.who[i] ?? this.meet(i, cast, seed, uniform, d.luck, dye[6]! * 0.3 + dye[7]! * 0.6 + dye[8]! * 0.1, d.head > 1);
    if (!w) return;
    const B = this.bodies[w.body]!, H = this.P.heads[w.head]!, R = this.rows, o = i * ROW * 4, e = m.elements, k = w.size;
    // The further off, the fewer drawings a second.
    const every = dist < 24 || d.rw! > 0 ? 1 : dist < 60 ? 2 : dist < 120 ? 4 : 8;
    if (!this.age[i] || (this.tick + i) % every === 0) {
      this.age[i] = 1;
      const A = d.act, s = 1 / k;
      if (A) { for (let c = 0; c < 12; c++) act[c] = A[d.o + c]!; for (const c of [0, 1, 2, 4, 5, 6]) act[c]! *= s; doing.act = act; } else doing.act = null;
      doing.phase = d.phase; doing.speed = d.speed * s; doing.idle = d.idle; doing.luck = d.luck; doing.time = d.time; doing.head = d.head; doing.o = 0; doing.gaze = d.gaze; doing.keen = d.keen;
      if (d.rag && d.rw! > 0) { for (let c = 0; c < 45; c++) rag[c] = d.rag[d.ro! + c]! * s; doing.rag = rag; doing.ro = 0; doing.rw = d.rw!; } else { doing.rag = null; doing.rw = 0; }
      doing.way = w.kin === undefined ? null : wayOf(w.kin); doing.chair = d.chair === undefined ? undefined : d.chair * s;
      pose(B.frame, this.P.moves, doing, R, o); if (w.kin !== undefined) kinExtra(B as KinBody, R, o, doing);
    }
    if (this.stale[i]! > 0) {
      this.stale[i]! -= this.dt; const f = Math.min(1, this.dt * 0.55);
      for (let c = 0; c < Math.min(this.hurts[i]!, WOUNDS); c++) { const q = o + (HURT + 1 + c) * 4 + 3; R[q]! += (this.full[i * WOUNDS + c]! - R[q]!) * f; }
    }
    for (let r = 0; r < 3; r++) { const q = o + (PLACE + r) * 4; R[q] = e[r]! * k; R[q + 1] = e[4 + r]! * k; R[q + 2] = e[8 + r]! * k; R[q + 3] = e[12 + r]!; }
    let q = o + DYE * 4;
    R[q] = dye[0]!; R[q + 1] = dye[1]!; R[q + 2] = dye[2]!; R[q + 3] = B.mean[0]; R[q + 4] = dye[3]!; R[q + 5] = dye[4]!; R[q + 6] = dye[5]!; R[q + 7] = B.mean[1];
    q += 8; R[q] = dye[6]!; R[q + 1] = dye[7]!; R[q + 2] = dye[8]!; R[q + 4] = w.hair[0]; R[q + 5] = w.hair[1]; R[q + 6] = w.hair[2]; R[q + 7] = w.own ?? Math.max(H.hair, 0.05);
    q += 8; R[q] = w.kin === undefined ? w.body : (B as KinBody).cloth; R[q + 1] = w.sort ?? w.head;
    const beat = (d.time * 0.27 + d.luck * 13) % 1, limp = d.act ? d.act[d.o + 11]! : 0;
    R[q + 2] = limp > 0.5 ? 1 : Math.max(0, 1 - Math.abs(beat - 0.02) / 0.018);
    R[q + 3] = d.idle === 1 && d.speed < 0.3 && limp < 0.5 ? Math.max(0, Math.sin(d.time * 11 + d.luck * 40) * 0.5 + 0.35 * Math.sin(d.time * 17)) * smoothstep(-0.1, 0.5, Math.sin(d.time * 0.5 + d.luck * 97 * 0.5)) : 0;
    const J = B.joints[4]!; R[q + 4] = J[0]!; R[q + 5] = J[1]!; R[q + 6] = J[2]!; R[q + 8] = dye[9]!; R[q + 9] = dye[10]!; R[q + 10] = dye[11]!; R[q + 11] = uniform ? 0.8 : 0;
    this.luck[i] = d.luck;
    if (hat && w.kin === undefined) this.crown(o, hat, dist, B.frame.at, k);
    let l = dist < MID ? 1 : 2;
    if (dist < this.near) { this.close++; if (this.close <= this.fine) l = 0; }
    const off = this.mask(i);
    if (off && dist < MID) for (const c of ORDER) { const m = maskOf(c); if ((off & m) === m && !(c.startsWith('fore') || c.startsWith('shin') ? (off & maskOf(c.replace('fore', 'arm').replace('shin', 'leg') as Limb)) === maskOf(c.replace('fore', 'arm').replace('shin', 'leg') as Limb) : false)) this.cap(i, w.body, c, false, this.bloodOf.get(i) ?? (w.kin === undefined ? [0.12, 0.004, 0.004] : kinBlood(w.kin))); }
    for (const [h, v] of [[0, w.body], [1, w.head]] as const) {
      if (h && (w.kin !== undefined || off & 16)) continue;
      const lot = this.lots[h]![v]![l]!; lot.rows[lot.n++] = i; }
  }
  /** Puts the hat on whoever row `o` is, and their boards if they are near enough for it to matter. */
  private crown(o: number, hat: number, dist: number, F: ArrayLike<number>, k: number) {
    if (dist > 90) return;
    const H = (this.hats ??= new Hats(this.root, this.lit, this.shared)), R = this.rows, q = o + DYE * 4, row = (at: number, m: THREE.Matrix4) => m.set(R[at]!, R[at + 1]!, R[at + 2]!, R[at + 3]!, R[at + 4]!, R[at + 5]!, R[at + 6]!, R[at + 7]!, R[at + 8]!, R[at + 9]!, R[at + 10]!, R[at + 11]!, 0, 0, 0, 1);
    const put = (kind: number, bone: number, x: number, y: number, z: number, turn = false) => { row(o + PLACE * 4, m1).multiply(row(o + bone * 12, m2)).multiply(m2.makeTranslation(x, y, z)); if (turn) m1.multiply(m2.makeRotationY(Math.PI)); H.put(kind, m1, R, q, R, q + 24); };
    if (this.mask(o / ROW / 4) & 16) return;
    put(hat - 1, 4, F[12]!, F[13]!, F[14]!);
    if (dist > 30) return;
    for (const [b, a] of [[5, 6], [10, 11]] as const) put(2, b, F[a * 3]! * 0.86, F[a * 3 + 1]! + 0.062 / k, F[a * 3 + 2]!, b === 10);
  }
  end() {
    if (this.pieces.length) this.fallen(this.dt);
    if (this.caps) for (const x of [this.caps.flesh, this.caps.bone]) { x.count = this.caps.n; x.visible = x.count > 0; if (x.count) { x.instanceMatrix.needsUpdate = true; if (x.instanceColor) x.instanceColor.needsUpdate = true; } }
    this.hats?.end();
    if (this.close > this.fine) this.near = Math.max(4, this.near * 0.9); else if (this.close < this.fine * 0.7) this.near = Math.min(NEAR, this.near * 1.05);
    let any = false;
    for (const k of this.lots) for (const v of k) if (v) for (const l of v) { l.mesh.visible = l.n > 0; if (l.cast) l.cast.visible = l.n > 0; l.mesh.geometry.instanceCount = l.n; if (l.n) { l.at.needsUpdate = true; any = true; } }
    if (any) this.tex.needsUpdate = true;
  }
  dispose() {
    this.dead = true;
    for (const k of this.lots) for (const v of k) if (v) for (const l of v) for (const m of l.cast ? [l.cast, l.mesh] : [l.mesh]) { this.root.remove(m); for (const n of Object.keys(m.geometry.attributes)) if (n !== 'aRow') m.geometry.deleteAttribute(n); m.geometry.index = null; m.geometry.dispose(); }
    if (this.caps) for (const x of [this.caps.flesh, this.caps.bone]) { this.root.remove(x); x.geometry.dispose(); x.dispose(); }
    this.hats?.dispose();
    for (const m of [...this.mats, ...this.depth]) m.dispose();
    this.tex.dispose();
  }
}
const JOINTS = [0, 3, 4, 6, 7, 8, 11, 12, 13, 15, 16, 17, 19, 20, 21], LIMBS = [[0, 2], [2, 3], [3, 4], [4, 4], [6, 7], [7, 8], [8, 9], [11, 12], [12, 13], [13, 14], [15, 16], [16, 17], [17, 18], [19, 20], [20, 21], [21, 22]] as const, s6 = new Float64Array(6), rag = new Float32Array(45);
const EMPTY = (v: Lot[]) => { for (const l of v) l.n = 0; };
const act = new Float32Array(12), doing: Doing = { phase: 0, speed: 0, idle: 0, luck: 0, time: 0, act: null, o: 0, head: 1 };
const d1 = new THREE.Vector3(), d2 = new THREE.Vector3(), d3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), col = new THREE.Color();
