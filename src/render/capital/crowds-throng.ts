import * as THREE from 'three';
import { clamp } from '../../core/math';
import { SHADE_FRAG, SHADE_VERT } from '../crowd';
import type { People } from '../figure-load';
import { FxFollow } from '../life';
import { patchLit, type LitUniforms } from '../lit';
import type { World } from '../world';
import { LAYERS, SHAPES, WIDE, theBank, type Bank } from './crowds-bank';
import { TALL, THINGS, thing } from './crowds-things';

/**
 * A full street, drawn: everybody in it out of the bank of poses (crowds-bank.ts), one call for each sort of body at each of three distances
 * and one for each sort of thing they carry. Whoever owns it writes down where people are; nothing here thinks about a person for longer than
 * it takes to put eight numbers in a row.
 */
const VERT = /* glsl */ `
  attribute vec4 iPos, iPose; uniform highp sampler2DArray uBank; uniform highp sampler2D uWho; uniform vec3 uE, uF, uU;
  flat varying vec4 vA, vB, vC2, vD, vE2, vF2;
  vec4 who(int x) { int i = int(iPose.w + 0.5); return texelFetch(uWho, ivec2((i & 255) * 6 + x, i >> 8), 0); }
  vec4 bank(int x, int row) { return texelFetch(uBank, ivec3(x, row, int(iPose.z + 0.5)), 0); }
  // Facing uE at 0 and uF a quarter later; the pattern faces -z.
  vec3 stand3(vec3 p) { vec3 d = uE * cos(iPose.x) + uF * sin(iPose.x), r = cross(d, uU); return r * p.x + uU * p.y - d * p.z; }`;
const BODY = /* glsl */ `
  attribute vec4 aAt, aBone, aHold; varying vec2 vUvF; varying float vPart;
  void body(inout vec3 p, inout vec3 n) {
    int r0 = int(iPose.y); vec4 q = vec4(aAt.xyz, 1.0);
    #if NEAR == 2
      int k = int(aBone.x + 0.5) * 3; vec4 a = bank(k, r0), b = bank(k + 1, r0), c = bank(k + 2, r0);
    #else
      vec4 a = vec4(0.0), b = a, c = a; float f = fract(iPose.y); int r1 = f < 0.02 ? r0 : r0 + 1;
      for (int i = 0; i < (NEAR == 0 ? 4 : 2); i++) { float w = aHold[i]; if (w > 0.0) { int k = int(aBone[i] + 0.5) * 3; a += mix(bank(k, r0), bank(k, r1), f) * w; b += mix(bank(k + 1, r0), bank(k + 1, r1), f) * w; c += mix(bank(k + 2, r0), bank(k + 2, r1), f) * w; } }
      #if NEAR == 1
        float s = 1.0 / max(aHold.x + aHold.y, 0.01); a *= s; b *= s; c *= s;
      #endif
    #endif
    p = stand3(vec3(dot(a, q), dot(b, q), dot(c, q)) * iPos.w) + iPos.xyz; n = normalize(stand3(vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n))));
  }`;
const THINGV = /* glsl */ `
  attribute vec4 aTone; attribute vec2 aFix; varying vec4 vTone;
  void carry(inout vec3 p, inout vec3 n) {
    int r0 = int(iPose.y); vec3 v = p;
    if (aFix.x > -0.5) {
      int k = int(aFix.x + 0.5) * 3; vec3 j = bank(k, 0).xyz; vec4 a = bank(k, r0), b = bank(k + 1, r0), c = bank(k + 2, r0);
      if (aFix.y > 0.5) { vec4 q = vec4(j + p, 1.0); v = vec3(dot(a, q), dot(b, q), dot(c, q)); n = vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n)); }
      else { vec4 q = vec4(j, 1.0); v = vec3(dot(a, q), dot(b, q), dot(c, q)) + p; }
    }
    p = stand3(v * iPos.w) + iPos.xyz; n = normalize(stand3(n));
  }`;
const FRAG_PARS = /* glsl */ `
  flat varying vec4 vA, vB, vC2, vD, vE2, vF2; varying vec2 vUvF; varying float vPart; uniform highp sampler2DArray uMap, uFaces; uniform float uFill, uGain; uniform vec3 uAmb; float gSkin; vec3 gGlow;
  float grey(vec3 c) { return dot(c, vec3(0.3, 0.6, 0.1)); }`;
/** Top, trousers, skin, hair, trim: rgb each, and in the last places the layers and how bright the map is under the dye. */
const FRAG_COLOR = /* glsl */ `
  {
    int part = int(vPart + 0.5); bool head = part >= 32; part &= 31; vec3 c; gSkin = 0.0; gGlow = vec3(0.0); float g = 1.0;
    #if NEAR < 2
      vec4 t = head ? texture(uFaces, vec3(vUvF, vB.w)) : texture(uMap, vec3(vUvF, vA.w));
    #else
      vec4 t = vec4(vec3(0.42), 1.0);
    #endif
    if (part == 0) { c = t.rgb * vC2.rgb * 2.381; gSkin = 1.0; }
    else if (part == 3) {
      #if NEAR < 2
        float far = smoothstep(0.0, 3.0, log2(max(length(fwidth(vUvF)) * 700.0, 1.0))); if (t.a < mix(0.42, 0.16, far)) discard; c = vD.rgb * clamp(grey(t.rgb) / vC2.w, 0.12, 2.6);
      #else
        c = vD.rgb;
      #endif
    }
    else if (part == 1 || part == 2) {
      vec3 d = part == 1 ? vA.rgb : vB.rgb; float m = part == 1 ? vE2.w : vF2.x;
      #if NEAR < 2
        g = grey(t.rgb); float r = (g + 0.012) / (m + 0.012); vec3 own = mix(t.rgb, vE2.rgb * (0.4 + 1.6 * g), vF2.y); c = mix(own, d * min(r, 1.0 + 0.35 * (r - 1.0) + 0.5), t.a);
      #else
        c = d;
      #endif
    }
    else if (part == 10) { c = vC2.rgb; gSkin = 1.0; } else if (part == 11 || part == 18) c = vD.rgb; else if (part == 12) c = vD.rgb * 0.45; else if (part == 14 || part == 19) c = mix(vA.rgb, vec3(0.2), 0.5); else if (part == 15) c = vE2.rgb;
    else if (part == 16) { c = vD.rgb * 0.5; gGlow = vD.rgb * 0.9; } else if (part > 9) c = vec3(0.02); else c = part == 6 ? vD.rgb : t.rgb * (part == 4 ? 0.5 : 1.0);
    diffuseColor.rgb = c;
  }`;
const THING_COLOR = /* glsl */ `{ vec3 c = vTone.w > 2.5 ? vTone.rgb * 0.6 : vTone.w > 1.5 ? vA.rgb * vTone.rgb : vTone.w > 0.5 ? vE2.rgb * vTone.rgb : vTone.rgb; gSkin = 0.0; gGlow = vTone.w > 2.5 ? vTone.rgb * 1.5 : vec3(0.0); diffuseColor.rgb = c; }`;
const EMIT = /* glsl */ `
  {
    vec3 q = -vViewPosition - uPC, up = normalize(q); totalEmissiveRadiance += gGlow * uGain + diffuseColor.rgb * (uAmb + uFill * (0.7 + 0.3 * normal.y));
    totalEmissiveRadiance += diffuseColor.rgb * sunAt(-vViewPosition) * max(dot(up, uSunV), 0.0) * 0.06 * (0.5 - 0.5 * dot(normal, up));
  }`;
const PASS = 'vA = who(0); vB = who(1); vC2 = who(2); vD = who(3); vE2 = who(4); vF2 = who(5);';

interface Lot { mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; pos: THREE.InstancedBufferAttribute; pose: THREE.InstancedBufferAttribute; n: number; max: number }
/** Whoever is in the street, by number. The owner fills these in. */
export class Throng {
  /** Metres from `anchor`, planet axes. */ readonly x: Float32Array; readonly y: Float32Array; readonly z: Float32Array;
  /** Which way they face, radians from `e` towards `f`. */ readonly ang: Float32Array; /** 0 is nobody. */ readonly size: Float32Array; /** Row of the bank: see `rowOf`. */ readonly row: Float32Array; readonly shape: Uint8Array;
  /** Something on them and something with them: numbers of THING. */ readonly has1: Uint8Array; readonly has2: Uint8Array;
  readonly group = new THREE.Group(); readonly anchor = new THREE.Vector3(1e12, 0, 0); readonly e = new THREE.Vector3(1, 0, 0); readonly f = new THREE.Vector3(0, 0, 1); readonly u = new THREE.Vector3(0, 1, 0);
  private who: Float32Array; private whoTex: THREE.DataTexture; private lots: (Lot | null)[][] = [[], [], []]; private things: (Lot | null)[] = []; private mats: THREE.Material[] = []; private depth: THREE.Material; private common: Record<string, THREE.IUniform>; private fx: FxFollow; private shadeGeo = new THREE.InstancedBufferGeometry(); private shade: THREE.Mesh; private trash: { dispose(): void }[] = [];
  readonly bank: Bank; /** Who was drawn last, near, middling and far, and how many triangles and calls that took. */ readonly drawn = [0, 0, 0]; tris = 0; calls = 0;
  /** How far the first two of the three sorts go. */ near: number; mid: number; private nearNow: number; readonly ambient = new THREE.Color(0, 0, 0);
  constructor(private world: World, lit: LitUniforms, private parent: THREE.Object3D, P: People, readonly max: number, near: number, mid: number, private finest: number, /** Nobody further off than this. */ readonly reach: number) {
    this.near = this.nearNow = near; this.mid = mid; const f = () => new Float32Array(max); this.x = f(); this.y = f(); this.z = f(); this.ang = f(); this.size = f(); this.row = f(); this.shape = new Uint8Array(max); this.has1 = new Uint8Array(max); this.has2 = new Uint8Array(max); this.bank = theBank(P);
    const h = Math.ceil(max / 256); this.who = new Float32Array(1536 * h * 4); this.whoTex = new THREE.DataTexture(this.who, 1536, h, THREE.RGBAFormat, THREE.FloatType); this.trash.push(this.whoTex);
    this.common = { uBank: { value: this.bank.tex }, uWho: { value: this.whoTex }, uE: { value: this.e }, uF: { value: this.f }, uU: { value: this.u }, uMap: { value: P.cloth }, uFaces: { value: P.faces }, uFill: { value: 0.05 }, uGain: { value: 1 }, uAmb: { value: this.ambient } };
    for (const n of [0, 1, 2]) {
      const m = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0, side: n < 2 ? THREE.DoubleSide : THREE.FrontSide }), lit, { key: `throng${n}`, uniforms: this.common, vertPars: `${VERT}\n${BODY}`, vertNormal: 'vec3 rp; body(rp, objectNormal);', vertBegin: `transformed = rp; vUvF = uv; vPart = aAt.w; ${PASS}`, fragPars: FRAG_PARS, color: FRAG_COLOR, rough: 'roughnessFactor = gSkin > 0.5 ? 0.52 : 0.88;', emissive: EMIT });
      m.defines = { ...m.defines, NEAR: n }; this.mats.push(m);
    }
    const t = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, side: THREE.DoubleSide }), lit, { key: 'throngthing', uniforms: this.common, vertPars: `${VERT}\n${THINGV}`, vertNormal: 'vec3 rp = position; carry(rp, objectNormal);', vertBegin: `transformed = rp; vTone = aTone; ${PASS}`, fragPars: 'varying vec4 vTone; flat varying vec4 vA, vE2; uniform float uFill, uGain; uniform vec3 uAmb; float gSkin; vec3 gGlow;', color: THING_COLOR, emissive: EMIT }); this.mats.push(t);
    const D = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); D.defines = { NEAR: 1 }; D.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.common); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT}\n${BODY}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 dn = normal; body(transformed, dn);'); }; D.customProgramCacheKey = () => 'throng-depth'; this.depth = D;
    parent.add(this.group); this.fx = new FxFollow(this.group); world.fx.add(this.fx);
    const g = this.shadeGeo, cube = new THREE.BoxGeometry(2, 2, 2), SH = 260; g.index = cube.index; g.setAttribute('position', cube.attributes.position!); for (const [k, n] of [['aAt', 3], ['aUp', 3], ['aSize', 1]] as const) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(SH * n), n).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
    const sm = new THREE.ShaderMaterial({ vertexShader: SHADE_VERT, fragmentShader: SHADE_FRAG, uniforms: { ...world.pipe.depthUniforms }, transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide }); this.shade = new THREE.Mesh(g, sm); this.shade.frustumCulled = false; this.shade.renderOrder = -3; this.fx.add(this.shade); this.trash.push(g, sm, cube, D, ...this.mats);
  }
  /** Who number `i` is: twelve numbers of colour as crowd.ts has them (top, trousers, skin, trim), and hair. */
  dress(i: number, shape: number, top: ArrayLike<number>, low: ArrayLike<number>, skin: ArrayLike<number>, hair: ArrayLike<number>, trim: ArrayLike<number>, uniform: number) {
    this.shape[i] = shape; const S = this.bank.shapes[shape], W = this.who, o = (i >> 8) * 1536 * 4 + (i & 255) * 24, put = (k: number, c: ArrayLike<number>, w: number) => { W[o + k * 4] = c[0]!; W[o + k * 4 + 1] = c[1]!; W[o + k * 4 + 2] = c[2]!; W[o + k * 4 + 3] = w; };
    put(0, top, S?.cloth ?? 0); put(1, low, S?.face ?? 0); put(2, skin, S?.hair ?? 0.1); put(3, hair, 0); put(4, trim, S?.mean[0] ?? 0.4); W[o + 20] = S?.mean[1] ?? 0.4; W[o + 21] = uniform; this.whoTex.needsUpdate = true;
  }
  /** Gives the crowd new axes. What is written down has to be written again after. */
  settle(at: THREE.Vector3) { this.anchor.copy(at); this.u.copy(at).normalize(); this.e.set(Math.abs(this.u.y) < 0.9 ? 0 : 1, Math.abs(this.u.y) < 0.9 ? 1 : 0, 0).cross(this.u).normalize(); this.f.copy(this.u).cross(this.e).normalize(); this.group.position.copy(at); this.group.updateMatrixWorld(); }
  private lot(g: THREE.InstancedBufferGeometry, mat: THREE.Material, max: number, shadow: boolean, name: string): Lot {
    const a = () => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage), pos = a(), pose = a(); g.setAttribute('iPos', pos); g.setAttribute('iPose', pose); g.instanceCount = 0; const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.visible = false; mesh.receiveShadow = true; mesh.castShadow = shadow; if (shadow) mesh.customDepthMaterial = this.depth; mesh.name = name; this.group.add(mesh); this.trash.push(g); return { mesh, pos, pose, n: 0, max };
  }
  private body(s: number, l: number): Lot | null {
    const had = this.lots[l]![s]; if (had) return had; const S = this.bank.shapes[s]; if (!S) return null; const src = S.lods[l]!, g = new THREE.InstancedBufferGeometry(); for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.getAttribute(k)); g.setIndex(src.index);
    return (this.lots[l]![s] = this.lot(g, this.mats[l]!, l === 0 ? this.finest : l === 1 ? 160 : s < SHAPES ? Math.ceil(this.max / 5) : Math.ceil(this.max / 2.5), l === 0 && this.world.quality !== 'low', `throng${l}-${s}`));
  }
  private put(L: Lot | null, i: number) { if (!L || L.n >= L.max) return false; const n = L.n++ * 4, P = L.pos.array as Float32Array, Q = L.pose.array as Float32Array; P[n] = this.x[i]!; P[n + 1] = this.y[i]!; P[n + 2] = this.z[i]!; P[n + 3] = this.size[i]!; Q[n] = this.ang[i]!; Q[n + 1] = this.row[i]!; Q[n + 2] = this.shape[i]!; Q[n + 3] = i; return true; }
  /** Draws everybody up to `count`. `cam` from the anchor, and which way it looks; `cone` is the cosine of half of what it sees, corner to corner. */
  draw(count: number, cam: THREE.Vector3, look: THREE.Vector3, cone: number) {
    const eye = clamp(0.36 / Math.max(this.world.pipe.exposure, 0.05), 0.2, 1.4); this.common.uGain!.value = eye; this.common.uFill!.value = 0.05 * eye;
    for (const l of this.lots) for (const s of l) if (s) s.n = 0; for (const s of this.things) if (s) s.n = 0; this.drawn.fill(0);
    const at = this.shadeGeo.attributes.aAt!.array as Float32Array, ups = this.shadeGeo.attributes.aUp!.array as Float32Array, sz = this.shadeGeo.attributes.aSize!.array as Float32Array; let sh = 0, close = 0; const { x, y, z, size, shape } = this, far2 = this.reach * this.reach, mid2 = this.mid * this.mid, near2 = this.nearNow * this.nearNow, cx = cam.x, cy = cam.y, cz = cam.z;
    for (let i = 0; i < count; i++) {
      if (size[i]! <= 0) continue; const dx = x[i]! - cx, dy = y[i]! - cy, dz = z[i]! - cz, d2 = dx * dx + dy * dy + dz * dz; if (d2 > far2) continue;
      // Nobody is drawn from the inside: a face that fills the picture is not somebody going by.
      if (d2 < 5) { const h = -(dx * this.u.x + dy * this.u.y + dz * this.u.z); if (h > -0.3 && h < 2.1 * size[i]! && d2 - h * h < 0.3) continue; }
      // Not behind one's back, except that somebody close by throws a shadow past one.
      if (d2 > 64) { const k = dx * look.x + dy * look.y + dz * look.z; if (k < 0 || k * k < cone * cone * d2) { if (k < 0 || (k + 2.5) ** 2 < cone * cone * d2) continue; } }
      const s = shape[i]!; let l = d2 < near2 ? 0 : d2 < mid2 ? 1 : 2; if (l === 0 && ++close > this.finest) l = 1; if (!this.put(this.body(s, l), i)) { if (l === 2 || !this.put(this.body(s, l + 1), i)) continue; l++; } this.drawn[l]!++;
      const a = this.has1[i]!, b = this.has2[i]!; if (a && (d2 < 4900 || TALL.has(a))) this.put(this.thingLot(a), i); if (b && (d2 < 4900 || TALL.has(b))) this.put(this.thingLot(b), i);
      if (d2 < 1600 && sh < 260) { at[sh * 3] = x[i]!; at[sh * 3 + 1] = y[i]!; at[sh * 3 + 2] = z[i]!; ups[sh * 3] = this.u.x; ups[sh * 3 + 1] = this.u.y; ups[sh * 3 + 2] = this.u.z; sz[sh++] = 0.74 * size[i]!; }
    }
    this.nearNow = clamp(this.nearNow * (close > this.finest ? 0.94 : close < this.finest * 0.7 ? 1.03 : 1), 3, this.near); this.tris = this.calls = 0;
    const flush = (L: Lot | null) => { if (!L) return; L.mesh.visible = L.n > 0; L.mesh.geometry.instanceCount = L.n; if (!L.n) return; for (const a of [L.pos, L.pose]) { a.clearUpdateRanges(); a.addUpdateRange(0, L.n * 4); a.needsUpdate = true; } this.tris += (L.mesh.geometry.index!.count / 3) * L.n; this.calls++; };
    for (const l of this.lots) for (const s of l) flush(s ?? null); for (const s of this.things) flush(s ?? null); this.shadeGeo.instanceCount = sh; this.shade.visible = sh > 0 && this.parent.visible && this.group.visible; for (const k of ['aAt', 'aUp', 'aSize'] as const) this.shadeGeo.attributes[k]!.needsUpdate = true;
  }
  private thingLot(n: number): Lot { return (this.things[n - 1] ??= this.lot(thing(n), this.mats[3]!, 220, false, `throng-${THINGS[n - 1]}`)); }
  hide() { this.group.visible = this.shade.visible = false; }
  dispose() { this.group.removeFromParent(); this.world.fx.remove(this.fx); for (const l of this.lots) for (const s of l) if (s) { for (const k of Object.keys(s.mesh.geometry.attributes)) if (k !== 'iPos' && k !== 'iPose') s.mesh.geometry.deleteAttribute(k); s.mesh.geometry.index = null; } for (const t of this.trash) t.dispose(); }
}
export { LAYERS, SHAPES, WIDE };
