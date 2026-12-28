import * as THREE from 'three';
import { clamp, saturate, type Rgb } from '../core/math';
import { ITEM } from '../universe/items';
import type { LodeForm } from '../universe/lodes';
import type { PlanetDef } from '../universe/types';
import { patchLit, type LitUniforms } from './lit';
import { Stuff, castForm, lodeForm, type Form } from './lodeform';
import { NOISE_GLSL } from './shaders/common';
import type { World } from './world';

/** Most spots that can be hot at once: where the beam is, and where it has been. */
export const HOTS = 12;
const HOLD = 72;

export interface LodeLook { form: LodeForm; variant: number; ore: string; seed: number }
/** One deposit as it is drawn. Change what you like and call `bed.dirty()`. */
export interface Slot { look: LodeLook; /** Parent's axes. */ pos: THREE.Vector3; quat: THREE.Quaternion; size: number; /** A bit for each piece that is no longer there. */ gone: number; near: boolean; /** Metres from the eye, last time anybody looked. */ far: number }

/** Ore that is a metal, for how it shines, and ore the light goes some way into. */
const METAL: Record<string, number> = { iron: 0.55, copper: 0.95, titanium: 1, cobalt: 0.75, gold: 1, uranium: 0.3 };
export const metalOf = (ore: string) => METAL[ore] ?? 0;
const SHOW: Record<string, Rgb> = { iron: [0.42, 0.2, 0.13], titanium: [0.62, 0.65, 0.7], copper: [0.78, 0.33, 0.16], cobalt: [0.07, 0.16, 0.62], gold: [1, 0.62, 0.14], uranium: [0.3, 0.62, 0.12], silicate: [0.72, 0.66, 0.56], frost: [0.6, 0.82, 0.95], sulphur: [0.86, 0.68, 0.06], voidglass: [0.2, 0.05, 0.4] };
/** The colour of an ore in the rock, a little more so than in the hand. */
export const oreRgb = (ore: string): Rgb => SHOW[ore] ?? ([...(ITEM[ore]?.tint ?? [0.4, 0.4, 0.4])] as Rgb);

const PARS = /* glsl */ `
varying vec4 vI; varying vec3 vLP, vLN, vBP, vT, vK;
uniform sampler2D uDetail; uniform vec3 uRock, uGround; uniform vec4 uHot[${HOTS}]; uniform vec4 uSeam; uniform float uGain, uTime; uniform mat3 normalMatrix;
${NOISE_GLSL}
vec4 lk, lk2; vec3 lE; float lRough, lMetal, lGem;
vec4 lodeTri(vec3 p, vec3 w) { return texture2D(uDetail, p.yz) * w.x + texture2D(uDetail, p.xz) * w.y + texture2D(uDetail, p.xy) * w.z; }`;
const COLOR = /* glsl */ `{
  float kind = floor(vI.x + 0.5), fresh = vI.z, seed = vK.z * 53.0; vec3 p = vLP, ln = normalize(vLN), w = pow(abs(ln), vec3(4.0)); w /= w.x + w.y + w.z;
  lk = lodeTri(p * 0.31 + vK.z * 5.0, w); lk2 = lodeTri(p * 1.55, w); lE = vec3(0.0); lRough = 0.92; lMetal = 0.0; lGem = 0.0;
  float metal = vK.x, glow = vK.y;
  // Bare rock, paler where it has just been broken, darker down in the cracks, and dusted with whatever lies about here.
  vec3 host = uRock * (0.8 + 0.4 * vK.z) * (0.5 + 1.05 * lk.r + 0.75 * lk2.r) * mix(1.0, 1.25, fresh);
  float dust = smoothstep(0.45, 0.85, ln.y + (lk.r - 0.5) * 0.7) * (1.0 - fresh) + smoothstep(0.55, 0.0, p.y + (lk.r - 0.5) * 0.6) * 0.85;
  host = mix(host, uGround * (0.6 + 0.8 * lk2.r), clamp(dust, 0.0, 0.92));
  if (kind < 0.5) {
    float joint = mix(1.0, 0.32, (1.0 - smoothstep(0.0, 0.3, vI.w + (lk2.r - 0.5) * 0.2)) * (1.0 - fresh));
    vec3 q = p * 0.72 + seed; q += 0.55 * (vec3(vnoise(q * 2.1), vnoise(q * 2.1 + 9.0), vnoise(q * 2.1 + 23.0)) - 0.5);
    float a = abs(vnoise(q) - 0.5), b = abs(vnoise(q * 1.9 + 31.0) - 0.5), patchy = smoothstep(0.32, 0.6, vnoise(p * 0.6 + seed * 1.7)), wide = mix(0.028, 0.062, fresh) * (0.45 + 1.0 * lk2.r + 0.5 * patchy);
    float vein = max(1.0 - smoothstep(wide * 0.7, wide * 1.25, a), (1.0 - smoothstep(wide * 0.55, wide, b)) * patchy), halo = 1.0 - smoothstep(wide, wide * 4.0, a);
    // Specks of it all through the rock beside the vein.
    vein = max(vein, step(0.8 - 0.14 * halo - 0.06 * fresh, lk2.r) * halo * 0.9);
    vein *= smoothstep(0.02, 0.3, p.y + 0.1 * lk.r);
    vec3 ore = vT * (0.55 + 0.9 * lk2.r);
    host *= 1.0 - 0.35 * halo * (1.0 - vein);
    diffuseColor.rgb = mix(host, ore, vein) * joint;
    lRough = mix(0.93, mix(0.42, 0.3, metal), vein); lMetal = metal * 0.85 * vein; lE = vT * vein * glow * (0.55 + 0.9 * lk2.r) * joint; lGem = vein * (1.0 - metal) * 0.4;
  } else if (kind < 1.5) {
    // Crystal: clear at the point, cloudy at the root, with old breaks inside that catch the light.
    float up = vI.w, cloud = vnoise(p * 3.1 + seed) * 0.6 + vnoise(p * 9.0 + seed) * 0.4, flaw = smoothstep(0.46, 0.5, vnoise(vec3(p.x * 2.3 + p.y * 3.1, p.y * 4.2 - p.z * 2.0, p.z * 2.6) + seed)) - smoothstep(0.5, 0.56, vnoise(vec3(p.x * 2.3 + p.y * 3.1, p.y * 4.2 - p.z * 2.0, p.z * 2.6) + seed));
    vec3 Vw = normalize(vViewPosition); float face = abs(dot(normalize(normalMatrix * ln), Vw)), rim = pow(1.0 - face, 2.5);
    vec3 gem = vT * mix(0.35, 1.05, up) * (0.7 + 0.5 * cloud) + flaw * 0.22 * (vT + 0.25) + rim * 0.2 * (vT + 0.3);
    gem = mix(gem, host, smoothstep(0.14, 0.0, up - 0.08 * cloud));
    vec3 cube = vT * (0.6 + 0.5 * cloud) * (1.0 - 0.3 * step(0.55, fract(p.y * 6.0 + cloud)));
    diffuseColor.rgb = mix(gem, cube, metal); lRough = mix(0.1 + 0.25 * cloud * (1.0 - up), 0.26 + 0.12 * cloud, metal); lMetal = metal * 0.9; lGem = (1.0 - metal) * smoothstep(0.0, 0.25, up);
    lE = vT * (glow * (0.35 + 1.5 * up * up + 0.8 * flaw + 0.5 * cloud) + 0.02) * lGem;
  } else if (kind < 2.5) {
    // Metal as it grew, bright where the wind has been at it and crusted where it has not.
    float crust = smoothstep(0.4, 0.62, lk.r * 0.65 + lk2.r * 0.35 + 0.16 * (1.0 - ln.y) + 0.12 * (1.0 - smoothstep(0.0, 0.25, vI.w))) * (1.0 - fresh);
    vec3 bare = vT * (0.75 + 0.5 * lk2.r) * mix(1.0, 1.2, fresh); if (metal < 0.02) bare = vT;
    vec3 skin = mix(uRock * 0.5, vT * vec3(0.4, 0.42, 0.44), 0.45) * (0.5 + lk2.r);
    diffuseColor.rgb = mix(mix(bare, skin, crust), host, clamp(dust - 0.35, 0.0, 0.9)) * mix(0.35, 1.0, smoothstep(0.0, 0.2, vI.w));
    lMetal = metal * 0.9 * (1.0 - crust); lRough = mix(0.24 + 0.22 * lk2.r, 0.88, crust); lE = vT * glow * 0.4 * (1.0 - crust);
  } else {
    // A plain brown skin, then rings, then the crystals begin.
    float out1 = vI.w, ring = out1 * 9.0 + lk.r * 1.6, band = smoothstep(0.35, 0.5, fract(ring)) - smoothstep(0.85, 1.0, fract(ring)), pale = step(1.0, mod(floor(ring), 2.0));
    vec3 agate = mix(mix(vT, vec3(0.75, 0.7, 0.62), 0.55), mix(vT * 0.7, uRock * 0.6, 0.35), band) * (0.85 + 0.3 * pale), inner = mix(vec3(0.7, 0.68, 0.64), vT, 0.55);
    float skin = smoothstep(0.78, 0.92, out1);
    diffuseColor.rgb = mix(mix(inner, agate, smoothstep(0.05, 0.16, out1)), host * vec3(1.0, 0.9, 0.8), skin);
    lRough = mix(0.32, 0.93, skin); lE = vT * glow * (1.0 - smoothstep(0.0, 0.5, out1)) * 0.5; lGem = 0.3 * (1.0 - skin);
  }
  // What the cutter has been at.
  float heat = 0.0, char1 = 0.0;
  for (int i = 0; i < ${HOTS}; i++) { vec4 h = uHot[i]; if (h.w < 0.004) continue; vec3 d = vBP - h.xyz; float r2 = dot(d, d); heat += h.w * exp(-r2 * 42.0); char1 = max(char1, smoothstep(0.0, 0.25, h.w) * exp(-r2 * 13.0)); }
  diffuseColor.rgb *= 1.0 - 0.72 * char1; lRough = mix(lRough, 0.35, clamp(heat, 0.0, 1.0));
  heat *= 0.55 + 0.9 * lk2.r;
  vec3 burn = mix(vec3(0.85, 0.05, 0.0), mix(vec3(1.0, 0.34, 0.04), vec3(1.0, 0.8, 0.45), smoothstep(0.7, 1.5, heat)), smoothstep(0.1, 0.8, heat)) * min(heat, 1.8) * 5.0;
  if (uSeam.w > 0.004) {
    vec3 d = vBP - uSeam.xyz; float r = length(d), crack = 1.0 - smoothstep(0.02, 0.085, abs(vnoise(p * 4.6 + seed) - 0.5)), fine = 1.0 - smoothstep(0.02, 0.09, abs(vnoise(p * 10.0 + seed) - 0.5)), beat = 0.85 + 0.15 * sin(uTime * 7.0);
    float near1 = exp(-r * r * 9.0), k = crack * exp(-r * r * 2.6) + fine * near1 * 0.8 + exp(-r * r * 60.0) * 0.9;
    burn += mix(vec3(1.0, 0.62, 0.16), vec3(1.0, 0.95, 0.75), near1) * k * uSeam.w * 4.2 * beat;
  }
  lE = lE * 1.6 + burn;
}`;

const VERT_PARS = 'attribute vec4 aInfo; attribute vec4 iInk, iWear; varying vec4 vI; varying vec3 vLP, vLN, vBP, vT, vK;';
/** Pieces that have gone are folded up and put where nobody will look. */
const FOLD = 'if (mod(floor(iWear.x / exp2(aInfo.y) + 0.001), 2.0) > 0.5) transformed = vec3(0.0, -3.0, 0.0);';
const VERT = /* glsl */ `vI = aInfo; vLN = normal; vLP = position * length(instanceMatrix[0].xyz) ; vT = iInk.rgb; vK = vec3(iWear.y, iInk.w, iWear.z);
  ${FOLD}
  vBP = (instanceMatrix * vec4(transformed, 1.0)).xyz;`;

export interface RockPaint { rock: Rgb; ground: Rgb }
export function paintOf(d: PlanetDef): RockPaint {
  const p = d.palette, cold = d.type === 'ice', mid = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  // Not from round here: darker and greyer than the ground, or on a red world nobody would find it.
  return { rock: mid(mid(p.rock, p.rockAlt, 0.35), [0.15, 0.145, 0.15], cold ? 0.15 : 0.5), ground: cold ? mid(p.low, p.snow, 0.6) : d.flora ? mid(p.low, p.rock, 0.35) : mid(p.low, p.lowAlt, 0.4) };
}

/** The one material everything here is made of. */
function lodeMaterial(world: World, lit: LitUniforms, u: Record<string, THREE.IUniform>) {
  const mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 }), lit, {
    key: 'lode', uniforms: { uDetail: { value: world.tex.detail }, ...u }, vertPars: VERT_PARS, vertBegin: VERT, fragPars: PARS, color: COLOR,
    normal: 'metalnessFactor = lMetal; normal = normalize(normal + vec3((lk.gb - 0.5) * 1.1 + (lk2.gb - 0.5) * 1.0, 0.0) * (vI.x > 0.5 && vI.x < 1.5 ? 0.06 : vI.x > 1.5 && vI.x < 2.5 ? 0.45 : 1.0));',
    rough: 'roughnessFactor = lRough;', emissive: 'totalEmissiveRadiance += lE * uGain;', thin: 'vT * 1.5 * lGem', gloss: 'mix(0.35, 1.0, max(lMetal, lGem))',
  });
  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aInfo; attribute vec4 iWear;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${FOLD}`); };
  depth.customProgramCacheKey = () => 'lode-depth';
  return { mat, depth };
}

const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), v2 = new THREE.Vector3(), sc = new THREE.Vector3(), one = new THREE.Quaternion();
class Batch {
  readonly mesh: THREE.InstancedMesh;
  readonly ink = new THREE.InstancedBufferAttribute(new Float32Array(HOLD * 4), 4); readonly wear = new THREE.InstancedBufferAttribute(new Float32Array(HOLD * 4), 4);
  n = 0;
  constructor(src: THREE.BufferGeometry, mat: THREE.Material, depth: THREE.Material, shadow: boolean, parent: THREE.Object3D) {
    // The same numbers, but buffers of its own, so that throwing one bed away does not pull the sheets off another.
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(src.attributes)) g.setAttribute(k, new THREE.BufferAttribute((a as THREE.BufferAttribute).array, a.itemSize));
    g.setIndex(new THREE.BufferAttribute(src.index!.array, 1)); g.setAttribute('iInk', this.ink); g.setAttribute('iWear', this.wear);
    this.mesh = new THREE.InstancedMesh(g, mat, HOLD);
    this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = true; this.mesh.customDepthMaterial = depth; this.mesh.count = 0;
    parent.add(this.mesh);
  }
  put(m: THREE.Matrix4, rgb: readonly number[], glow: number, gone: number, metal: number, seed: number) {
    if (this.n >= HOLD) return;
    const i = this.n++;
    this.mesh.setMatrixAt(i, m); this.ink.setXYZW(i, rgb[0]!, rgb[1]!, rgb[2]!, glow); this.wear.setXYZW(i, gone, metal, seed, 0);
  }
  done() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = this.ink.needsUpdate = this.wear.needsUpdate = true; this.n = 0; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}

/** A loose bit on its way somewhere. */
export interface Bit { shape: 0 | 1 | 2; pos: THREE.Vector3; quat: THREE.Quaternion; size: number; ore: string }

/**
 * Draws any number of deposits, and the bits that fly off them, hung in whatever they are given: a planet's group, or a room's.
 * Everything of one shape goes in one draw.
 */
export class LodeBed {
  /** Close to the player, so that the numbers stay small. Turned as the parent is. */
  readonly group = new THREE.Group();
  readonly slots = new Set<Slot>();
  readonly bits: Bit[] = [];
  private u = { uRock: { value: new THREE.Color() }, uGround: { value: new THREE.Color() }, uHot: { value: Array.from({ length: HOTS }, () => new THREE.Vector4()) }, uSeam: { value: new THREE.Vector4() }, uGain: { value: 1 }, uTime: { value: 0 } };
  private batches = new Map<string, Batch>();
  private mats: ReturnType<typeof lodeMaterial>;
  private loose: Batch[] = [];
  private stale = true;
  private wait = 0;
  /** How far off the finer sort is drawn. */
  close = 46;

  constructor(private world: World, parent: THREE.Object3D, lit: LitUniforms, paint: RockPaint) {
    this.u.uRock.value.setRGB(...paint.rock); this.u.uGround.value.setRGB(...paint.ground);
    this.mats = lodeMaterial(world, lit, this.u);
    parent.add(this.group);
  }
  add(look: LodeLook, pos: THREE.Vector3, quat: THREE.Quaternion, size = 1, gone = 0): Slot {
    const s: Slot = { look, pos: pos.clone(), quat: quat.clone(), size, gone, near: false, far: 1e9 };
    this.slots.add(s); this.stale = true;
    return s;
  }
  remove(s: Slot) { if (this.slots.delete(s)) this.stale = true; }
  dirty() { this.stale = true; }

  /** `at` and `r` in the parent's axes: something hot on a rock. `heat` is 0 to about 1.5. */
  hot(i: number, at: THREE.Vector3, heat: number) { v.copy(at).sub(this.group.position); this.u.uHot.value[i]!.set(v.x, v.y, v.z, heat); }
  seam(at: THREE.Vector3 | null, k: number) { if (at) { v.copy(at).sub(this.group.position); this.u.uSeam.value.set(v.x, v.y, v.z, k); } else this.u.uSeam.value.w = 0; }

  /** Every frame. `eye` is where it is seen from, or near enough, parent's axes. */
  update(dt: number, eye: THREE.Vector3) {
    this.u.uTime.value = this.world.time % 600;
    // Bright enough to see by day, and not a lighthouse to an eye that is used to the dark.
    this.u.uGain.value = clamp(0.62 / Math.max(this.world.pipe.exposure, 0.05), 0.28, 1.5);
    if (this.group.position.distanceToSquared(eye) > 700 * 700) { this.group.position.copy(eye); this.stale = true; }
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.3;
      for (const s of this.slots) { s.far = s.pos.distanceTo(eye); const near = s.far < this.close * (s.near ? 1.1 : 1) * (s.look.form === 'mother' ? 2 : 1) || s.gone !== 0; if (near !== s.near) { s.near = near; this.stale = true; } }
    }
    if (this.stale) this.lay();
    this.scatter();
  }
  private lay() {
    this.stale = false;
    for (const s of this.slots) {
      const f = lodeForm(s.look.form, s.look.variant, s.far);
      if (!f) { this.stale = true; continue; }
      const key = `${s.look.form}${s.look.variant}${s.near ? 'n' : 'f'}`;
      let b = this.batches.get(key);
      if (!b) this.batches.set(key, (b = new Batch(s.near ? f.near : f.far, this.mats.mat, this.mats.depth, true, this.group)));
      m4.compose(v.copy(s.pos).sub(this.group.position), s.quat, sc.setScalar(s.size));
      b.put(m4, oreRgb(s.look.ore), ITEM[s.look.ore]?.glow ?? 0, s.gone, metalOf(s.look.ore), (s.look.seed % 997) / 997);
    }
    for (const b of this.batches.values()) b.done();
  }
  private scatter() {
    if (!this.loose.length) { if (!this.bits.length) return; this.loose = [0, 1, 2].map((k) => { const g = crumb(k), b = new Batch(g, this.mats.mat, this.mats.depth, true, this.group); g.dispose(); return b; }); }
    if (!this.bits.length && !this.loose.some((b) => b.mesh.visible)) return;
    for (const b of this.bits) { m4.compose(v.copy(b.pos).sub(this.group.position), b.quat, sc.setScalar(b.size)); this.loose[b.shape]!.put(m4, oreRgb(b.ore), (ITEM[b.ore]?.glow ?? 0) * 1.3, 0, metalOf(b.ore), 0.37); }
    for (const b of this.loose) b.done();
  }
  dispose() {
    for (const b of [...this.batches.values(), ...this.loose]) b.dispose();
    this.mats.mat.dispose(); this.mats.depth.dispose();
    this.group.removeFromParent();
    this.slots.clear(); this.bits.length = 0;
  }
}

/** Broken rock, a lump of ore, a splinter of crystal: about a metre across, for whoever scales them. */
function crumb(kind: number): THREE.BufferGeometry {
  const g = kind === 2 ? new THREE.OctahedronGeometry(0.5, 0).toNonIndexed() : new THREE.IcosahedronGeometry(0.5, kind).toNonIndexed(), p = g.getAttribute('position') as THREE.BufferAttribute, info = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    if (kind === 2) v.set(v.x * 0.55, v.y * 1.5, v.z * 0.62); else { const k = 0.8 + 0.34 * Math.sin(v.x * 8.1 + v.y * 5.3 + 1) * Math.cos(v.z * 7.7 - v.y * 4.1); v.multiplyScalar(k); }
    p.setXYZ(i, v.x, v.y, v.z);
    // A little off the ground, as far as the paint knows, or it would come out dusty.
    info.set([kind === 0 ? Stuff.Rock : kind === 1 ? Stuff.Metal : Stuff.Crystal, 0, 1, kind === 2 ? 0.75 + 0.25 * saturate(v.y + 0.5) : 1], i * 4);
  }
  g.computeVertexNormals(); g.deleteAttribute('uv');
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
  g.setIndex([...Array(p.count).keys()]);
  return g;
}

/** A line against one deposit, parent's axes. `normal` comes out in them too. */
export function castSlot(s: Slot, f: Form, from: THREE.Vector3, dir: THREE.Vector3, max: number, normal: THREE.Vector3) {
  v.copy(from).sub(s.pos).applyQuaternion(one.copy(s.quat).invert()).divideScalar(s.size); v2.copy(dir).applyQuaternion(one);
  const h = castForm(f, s.gone, v, v2, max / s.size, normal);
  if (!h) return null;
  normal.applyQuaternion(s.quat);
  return { d: h.d * s.size, piece: h.piece };
}
