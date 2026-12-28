import * as THREE from 'three';
import { smoothstep, type Rgb } from '../core/math';
import { KNOWN } from '../universe/faces';
import { BONES, gait, pose, type Doing } from './figure-pose';
import { loadPeople, peopleNow, type HeadPart, type Part, type People } from './figure-load';
import { patchLit, type LitUniforms } from './lit';

/** Everything about one person that the shader wants, in a row of a texture: bones, where they stand, colours, which maps. */
const ROW = 86, PLACE = BONES * 3, DYE = PLACE + 3, /** Colour of what they are full of, with how many places it is coming out of; and where those are, on the pattern, with how far it has spread. */ HURT = DYE + 7, WOUNDS = 6;
const VERT = /* glsl */ `
  attribute vec4 aAt, aBone, aHold; attribute float aRow; uniform highp sampler2D uRows; uniform float uHead;
  #ifdef FACE
    attribute vec4 aBlink, aTalk;
  #endif
  vec4 row(int x) { return texelFetch(uRows, ivec2(x, int(aRow)), 0); }
  varying vec3 vRest; flat varying vec4 vHurt; flat varying float vWho;
  void figure(inout vec3 p, inout vec3 n) {
    vec4 who = row(${DYE + 4});
    #ifdef FACE
      p += aBlink.xyz * (who.z / 50.0) + aTalk.xyz * (who.w / 25.0);
    #endif
    p += row(${DYE + 5}).xyz * uHead; vRest = p; vHurt = row(${HURT}); vWho = aRow;
    vec4 a = vec4(0.0), b = a, c = a; ivec4 k = ivec4(aBone + 0.5) * 3;
    for (int i = 0; i < 4; i++) { float w = aHold[i]; if (w > 0.0) { a += row(k[i]) * w; b += row(k[i] + 1) * w; c += row(k[i] + 2) * w; } }
    vec4 q = vec4(p, 1.0); q = vec4(dot(a, q), dot(b, q), dot(c, q), 1.0); n = vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n));
    a = row(${PLACE}); b = row(${PLACE + 1}); c = row(${PLACE + 2});
    p = vec3(dot(a, q), dot(b, q), dot(c, q)); n = normalize(vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n)));
  }`;
const FRAG_PARS = /* glsl */ `
  varying vec2 vUvF; varying float vPart; varying vec3 vRest; flat varying vec4 vTop, vLow, vSkin, vHair, vTrim, vHurt; flat varying float vLayer, vWho; uniform highp sampler2D uRows;
  uniform highp sampler2DArray uMap; uniform highp sampler2DArray uBump; uniform float uHead, uFill, uGain, uBumpy; uniform vec3 uAmb; float gSkin, gCloth, gWet;
  float hash3(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float lump(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0.0, 1.0);
    return mix(mix(mix(hash3(i), hash3(i + e.yxx), f.x), mix(hash3(i + e.xyx), hash3(i + e.yyx), f.x), f.y), mix(mix(hash3(i + e.xxy), hash3(i + e.yxy), f.x), mix(hash3(i + e.xyy), hash3(i + e.yyy), f.x), f.y), f.z); }
  float grey(vec3 c) { return dot(c, vec3(0.3, 0.6, 0.1)); }`;
const FRAG_COLOR = /* glsl */ `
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
    gWet = 0.0;
    if (vHurt.w > 0.5) {
      // Soaks outwards, further down than up, and not evenly.
      float n = lump(vRest * 38.0) * 0.6 + lump(vRest * 95.0) * 0.4;
      for (int i = 0; i < int(vHurt.w + 0.5); i++) {
        vec4 w = texelFetch(uRows, ivec2(${HURT + 1} + i, int(vWho + 0.5)), 0); vec3 d = vRest - w.xyz; d.y *= d.y < 0.0 ? 0.55 : 1.25;
        gWet = max(gWet, smoothstep(1.0, 0.72, length(d) / max(w.w, 0.001) + (n - 0.5) * 0.7));
      }
      if (part > 3 && part != 6) gWet = 0.0;
      c = mix(c, vHurt.rgb * (0.55 + 0.6 * n), gWet * 0.93);
    }
    if (vHurt.w < 0.0) {
      float n = lump(vRest * 24.0) * 0.55 + lump(vRest * 80.0) * 0.45, k = -vHurt.w; k = smoothstep(1.0 - k, 1.15 - k * 0.8, n * 0.7 + 0.25) * min(1.0, k * 1.6);
      c = mix(c, vHurt.rgb * (0.7 + 0.5 * n), k); gWet = k * 0.8;
    }
    diffuseColor.rgb = c;
  }`;
const FRAG_ROUGH = /* glsl */ `roughnessFactor = gSkin > 0.5 ? 0.5 : gCloth > 0.5 ? 0.88 : vPart > 5.5 ? 0.6 : vPart > 4.5 ? 0.08 : vPart < 3.5 ? 0.62 : 0.55; roughnessFactor = mix(roughnessFactor, 0.24, gWet * 0.8);`;
const FRAG_NORMAL = /* glsl */ `
  if (uBumpy > 0.0 && vPart > 0.5 && vPart < 4.5) {
    vec3 m = texture(uBump, vec3(vUvF, vLayer)).xyz * 2.0 - 1.0, q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vUvF), s1 = dFdy(vUvF);
    vec3 a = cross(q1, normal), b = cross(normal, q0), T = a * s0.x + b * s1.x, B = -(a * s0.y + b * s1.y); float l = max(dot(T, T), dot(B, B));
    if (l > 0.0) { float k = inversesqrt(l) * uBumpy; normal = normalize(T * (m.x * k) + B * (m.y * k) + normal * max(m.z, 0.2)); }
  }`;
const FRAG_EMIT = /* glsl */ `
  {
    vec3 q = -vViewPosition - uPC, up = normalize(q), V = normalize(vViewPosition);
    totalEmissiveRadiance += diffuseColor.rgb * (uAmb + uFill * (0.7 + 0.3 * normal.y));
    totalEmissiveRadiance += diffuseColor.rgb * sunAt(-vViewPosition) * max(dot(up, uSunV), 0.0) * 0.06 * (0.5 - 0.5 * dot(normal, up));
    totalEmissiveRadiance += diffuseColor.rgb * mix(skyAt(-vViewPosition, normal) * 0.18 * pow(1.0 - saturate(dot(normal, V)), 3.0), vec3(1.0, 0.42, 0.28) * sunAt(-vViewPosition) * 0.02 * saturate(dot(normal, uSunV) * 0.5 + 0.55), gSkin);
  }`;

interface Lot { mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; rows: Float32Array; at: THREE.InstancedBufferAttribute; n: number }
/** Who somebody turned out to be. */
interface Who { body: number; head: number; size: number; hair: Rgb }
const HAIRS: Rgb[] = [[0.012, 0.01, 0.009], [0.03, 0.019, 0.012], [0.07, 0.04, 0.02], [0.16, 0.09, 0.04], [0.32, 0.2, 0.09], [0.17, 0.05, 0.02], [0.02, 0.018, 0.02]], DYED: Rgb[] = [[0.05, 0.12, 0.2], [0.24, 0.04, 0.1], [0.04, 0.15, 0.1]], GREYS: Rgb[] = [[0.3, 0.3, 0.3], [0.5, 0.49, 0.47], [0.16, 0.155, 0.15]];
const DUTY = ['m-jacket', 'm-vest', 'm-work', 'm-suit', 'f-suit', 'f-work', 'f-tee'], PLAY = ['m-tee', 'm-stripes', 'm-vest', 'm-work', 'f-tee', 'f-midi', 'f-skirt', 'f-work'];
const NEAR = 11, MID = 42;

/** Draws people who have a face. `Crowd` decides who, where and what they are doing. */
export class Figures {
  ready = false;
  private P!: People;
  private rows: Float32Array;
  private tex: THREE.DataTexture;
  private lots: Lot[][][] = [[], []];
  private who: (Who | null)[];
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
  private hurts: Uint16Array; private stale: Float32Array; private full: Float32Array;

  constructor(private root: THREE.Object3D, private lit: LitUniforms, private shared: Record<string, THREE.IUniform>, private max: number, private fine: number, rich: boolean, /** How high shoulders are in each cast, as everybody who hands them things believes. */ private shoulder: readonly number[]) {
    this.rows = new Float32Array(ROW * 4 * max); this.hurts = new Uint16Array(max); this.stale = new Float32Array(max); this.full = new Float32Array(max * WOUNDS);
    this.tex = new THREE.DataTexture(this.rows, ROW, max, THREE.RGBAFormat, THREE.FloatType);
    this.who = new Array<Who | null>(max).fill(null); this.age = new Uint8Array(max); this.luck = new Float32Array(max);
    const now = peopleNow();
    if (now) this.dress(now); else loadPeople(rich).then((p) => { if (!this.dead) this.dress(p); }, (e: unknown) => console.warn('no people', e));
  }
  private material(head: boolean, face: boolean) {
    const u = { ...this.shared, uRows: { value: this.tex }, uHead: { value: head ? 1 : 0 }, uMap: { value: head ? this.P.faces : this.P.cloth }, uBump: { value: this.P.bump }, uBumpy: head ? { value: 0 } : this.uBumpy };
    const m = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: THREE.DoubleSide }), this.lit, {
      key: `figure${face ? 'f' : ''}`, uniforms: u,
      vertPars: `${VERT}\nvarying vec2 vUvF; varying float vPart; flat varying vec4 vTop, vLow, vSkin, vHair, vTrim; flat varying float vLayer;`,
      vertNormal: 'vec3 rp = aAt.xyz; figure(rp, objectNormal);',
      vertBegin: `transformed = rp; vUvF = uv; vPart = aAt.w; vTop = row(${DYE}); vLow = row(${DYE + 1}); vSkin = row(${DYE + 2}); vHair = row(${DYE + 3}); vTrim = row(${DYE + 6}); vec4 lay = row(${DYE + 4}); vLayer = uHead > 0.5 ? lay.y : lay.x;`,
      fragPars: FRAG_PARS, color: FRAG_COLOR, rough: FRAG_ROUGH, normal: FRAG_NORMAL, emissive: FRAG_EMIT,
    });
    if (face) m.defines = { ...m.defines, FACE: '' };
    this.mats.push(m);
    return m;
  }
  private dress(p: People) {
    this.P = p;
    const mats = [this.material(false, false), this.material(true, false), this.material(true, true)];
    const shade = (head: boolean) => {
      const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
      d.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, { uRows: { value: this.tex }, uHead: { value: head ? 1 : 0 } });
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 dn = normal; transformed = aAt.xyz; figure(transformed, dn);');
      };
      d.customProgramCacheKey = () => 'figure-depth'; this.depth.push(d); return d;
    }, D = [shade(false), shade(true)];
    [p.bodies, p.heads].forEach((list, h) => list.forEach((b, i) => {
      this.lots[h]![i] = b.lods.map((g, l) => {
        const o = new THREE.InstancedBufferGeometry(), room = l === 0 ? Math.min(this.fine, this.max) : this.max, rows = new Float32Array(room), at = new THREE.InstancedBufferAttribute(rows, 1).setUsage(THREE.DynamicDrawUsage);
        for (const k of Object.keys(g.attributes)) o.setAttribute(k, g.getAttribute(k)); o.setIndex(g.index); o.setAttribute('aRow', at); o.instanceCount = 0;
        const m = new THREE.Mesh(o, h ? (l === 0 ? mats[2]! : mats[1]!) : mats[0]!);
        m.frustumCulled = false; m.visible = false; m.receiveShadow = true; m.castShadow = l < 2; m.customDepthMaterial = D[h]!; m.name = `${h ? 'head' : 'body'}-${b.name}`;
        this.root.add(m);
        return { mesh: m, rows, at, n: 0 };
      });
    }));
    this.ready = true;
  }
  /** Forgets who is in a slot. */
  forget(i: number) { this.who[i] = null; this.age[i] = 0; this.clean(i); }
  /** Where slot `i`'s joints were last drawn, in the order `Rag` has them, in the axes the crowd stands in. False if they have not been. */
  joints(i: number, out: Float64Array): boolean {
    const w = this.who[i];
    if (!w || !this.age[i] || !this.ready) return false;
    const F = this.P.bodies[w.body]!.frame.at;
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
    const F = this.P.bodies[w.body]!.frame.at, R = this.rows, o = i * ROW * 4;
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
  clean(i: number) { this.hurts[i] = this.stale[i] = 0; this.rows[(i * ROW + HURT) * 4 + 3] = 0; }
  private meet(i: number, cast: number, seed: number, uniform: boolean, luck: number, tone: number, young: boolean): Who {
    const h = (n: number) => { let x = Math.imul(seed ^ (n * 0x9e3779b1), 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; }, P = this.P;
    const pick = (list: readonly Part[], n: number, ...tests: ((p: Part) => boolean)[]) => {
      let of = list.map((_, k) => k);
      for (const t of tests) { const less = of.filter((k) => t(list[k]!)); if (less.length) of = less; }
      return of[Math.floor(h(n) * of.length)]!;
    };
    // Even odds first, then clothes: there are more frocks than suits. Frocks are for days off.
    const known = KNOWN.get(seed), sex = known?.sex ?? (h(5) < 0.5 ? 'male' : 'female');
    const body = pick(P.bodies, 1, (p) => (young ? PLAY.includes(p.name) : uniform && cast === 0 ? DUTY.includes(p.name) : p.cast === cast), (p) => p.sex === sex), B = P.bodies[body]!, set = cast > 2 ? cast : 0;
    const dark = tone < 0.1, head = pick(P.heads, 2, (p) => p.cast === set && p.sex === B.sex, (p) => (known?.old && !young ? (p as HeadPart).old : !young || !(p as HeadPart).old), (p) => set > 2 || ((p as HeadPart).race === 'african') === dark), H = P.heads[head]!;
    const hair = H.old ? GREYS[Math.floor(h(3) * 2)]! : cast === 4 ? ([0.36, 0.38, 0.42] as Rgb) : cast === 3 ? HAIRS[3 + Math.floor(h(3) * 3)]! : h(4) > 0.94 ? DYED[Math.floor(luck * 3)]! : HAIRS[Math.floor(h(3) * (H.race === 'caucasian' ? 6 : 2.6))]!;
    return (this.who[i] = { body, head, size: (this.shoulder[cast]! / B.joints[6]![1]!) * (B.sex === 'female' && cast < 3 ? 0.945 : 1), hair });
  }
  /** Metres one round of steps takes slot `i` at `v` metres a second, both in their own size. */
  round(i: number, v: number) { const w = this.who[i]; return w ? gait(this.P.moves, this.P.bodies[w.body]!.frame.leg, v / w.size, this.luck[i]!).round * w.size : 1.4; }
  begin(dt = 0) { this.dt = dt; this.tick++; this.close = 0; for (const k of this.lots) for (const v of k) for (const l of v) l.n = 0; }
  /** One person. `m` is where they stand, with their size in it; `d` what they are doing. */
  add(i: number, cast: number, seed: number, dist: number, m: THREE.Matrix4, d: Doing, dye: Float32Array, uniform: boolean) {
    const w = this.who[i] ?? this.meet(i, cast, seed, uniform, d.luck, dye[6]! * 0.3 + dye[7]! * 0.6 + dye[8]! * 0.1, d.head > 1), B = this.P.bodies[w.body]!, H = this.P.heads[w.head]!, R = this.rows, o = i * ROW * 4, e = m.elements, k = w.size;
    // The further off, the fewer drawings a second.
    const every = dist < 24 || d.rw! > 0 ? 1 : dist < 60 ? 2 : dist < 120 ? 4 : 8;
    if (!this.age[i] || (this.tick + i) % every === 0) {
      this.age[i] = 1;
      const A = d.act, s = 1 / k;
      if (A) { for (let c = 0; c < 12; c++) act[c] = A[d.o + c]!; for (const c of [0, 1, 2, 4, 5, 6]) act[c]! *= s; doing.act = act; } else doing.act = null;
      doing.phase = d.phase; doing.speed = d.speed * s; doing.idle = d.idle; doing.luck = d.luck; doing.time = d.time; doing.head = d.head; doing.o = 0;
      if (d.rag && d.rw! > 0) { for (let c = 0; c < 45; c++) rag[c] = d.rag[d.ro! + c]! * s; doing.rag = rag; doing.ro = 0; doing.rw = d.rw!; } else { doing.rag = null; doing.rw = 0; }
      pose(B.frame, this.P.moves, doing, R, o);
    }
    if (this.stale[i]! > 0) {
      this.stale[i]! -= this.dt; const f = Math.min(1, this.dt * 0.55);
      for (let c = 0; c < Math.min(this.hurts[i]!, WOUNDS); c++) { const q = o + (HURT + 1 + c) * 4 + 3; R[q]! += (this.full[i * WOUNDS + c]! - R[q]!) * f; }
    }
    for (let r = 0; r < 3; r++) { const q = o + (PLACE + r) * 4; R[q] = e[r]! * k; R[q + 1] = e[4 + r]! * k; R[q + 2] = e[8 + r]! * k; R[q + 3] = e[12 + r]!; }
    let q = o + DYE * 4;
    R[q] = dye[0]!; R[q + 1] = dye[1]!; R[q + 2] = dye[2]!; R[q + 3] = B.mean[0]; R[q + 4] = dye[3]!; R[q + 5] = dye[4]!; R[q + 6] = dye[5]!; R[q + 7] = B.mean[1];
    q += 8; R[q] = dye[6]!; R[q + 1] = dye[7]!; R[q + 2] = dye[8]!; R[q + 4] = w.hair[0]; R[q + 5] = w.hair[1]; R[q + 6] = w.hair[2]; R[q + 7] = Math.max(H.hair, 0.05);
    q += 8; R[q] = w.body; R[q + 1] = w.head;
    const beat = (d.time * 0.27 + d.luck * 13) % 1, limp = d.act ? d.act[d.o + 11]! : 0;
    R[q + 2] = limp > 0.5 ? 1 : Math.max(0, 1 - Math.abs(beat - 0.02) / 0.018);
    R[q + 3] = d.idle === 1 && d.speed < 0.3 && limp < 0.5 ? Math.max(0, Math.sin(d.time * 11 + d.luck * 40) * 0.5 + 0.35 * Math.sin(d.time * 17)) * smoothstep(-0.1, 0.5, Math.sin(d.time * 0.5 + d.luck * 97 * 0.5)) : 0;
    const J = B.joints[4]!; R[q + 4] = J[0]!; R[q + 5] = J[1]!; R[q + 6] = J[2]!; R[q + 8] = dye[9]!; R[q + 9] = dye[10]!; R[q + 10] = dye[11]!; R[q + 11] = uniform ? 0.8 : 0;
    this.luck[i] = d.luck;
    let l = dist < MID ? 1 : 2;
    if (dist < this.near) { this.close++; if (this.close <= this.fine) l = 0; }
    for (const [h, v] of [[0, w.body], [1, w.head]] as const) { const lot = this.lots[h]![v]![l]!; lot.rows[lot.n++] = i; }
  }
  end() {
    if (this.close > this.fine) this.near = Math.max(4, this.near * 0.9); else if (this.close < this.fine * 0.7) this.near = Math.min(NEAR, this.near * 1.05);
    let any = false;
    for (const k of this.lots) for (const v of k) for (const l of v) { l.mesh.visible = l.n > 0; l.mesh.geometry.instanceCount = l.n; if (l.n) { l.at.needsUpdate = true; any = true; } }
    if (any) this.tex.needsUpdate = true;
  }
  dispose() {
    this.dead = true;
    for (const k of this.lots) for (const v of k) for (const l of v) { this.root.remove(l.mesh); for (const n of Object.keys(l.mesh.geometry.attributes)) if (n !== 'aRow') l.mesh.geometry.deleteAttribute(n); l.mesh.geometry.index = null; l.mesh.geometry.dispose(); }
    for (const m of [...this.mats, ...this.depth]) m.dispose();
    this.tex.dispose();
  }
}
const JOINTS = [0, 3, 4, 6, 7, 8, 11, 12, 13, 15, 16, 17, 19, 20, 21], LIMBS = [[0, 2], [2, 3], [3, 4], [4, 4], [6, 7], [7, 8], [8, 9], [11, 12], [12, 13], [13, 14], [15, 16], [16, 17], [17, 18], [19, 20], [20, 21], [21, 22]] as const, s6 = new Float64Array(6), rag = new Float32Array(45);
const act = new Float32Array(12), doing: Doing = { phase: 0, speed: 0, idle: 0, luck: 0, time: 0, act: null, o: 0, head: 1 };
