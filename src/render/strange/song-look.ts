import * as THREE from 'three';
import { TAU, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { patchLit, type LitUniforms } from '../lit';
import { DEPTH_GLSL, NOISE_GLSL } from '../shaders/common';
import type { World } from '../world';

/** What the Unfinished Song is drawn with, inside and out. Everything takes its time and its brightness from the same few numbers, which the band sets. */
export const TINT: readonly Rgb[] = [[0.62, 0.8, 1], [1, 0.3, 0.08], [0.05, 0.78, 0.6], [1, 0.66, 0.16], [0.95, 0.26, 0.78]];
export interface Beat {
  [k: string]: THREE.IUniform;
  /** Seconds, and beats of the round. */ uT: { value: number }; uB: { value: number };
  /** Bell, drum, bass, string, choir: how brightly each sounds just now, and how far each is swinging, which comes and goes more slowly. */ uCh: { value: number[] }; uSw: { value: number[] };
  /** 1 while there is sound. */ uAir: { value: number };
  /** Metres from the podium that the last chord has got to. */ uWave: { value: number };
  /** How much of each ending there is about: home, away, again, yours; and the colours of the player's own seven notes. */ uEnd: { value: THREE.Vector4 }; uOwn: { value: THREE.Vector3[] };
}
export const makeBeat = (): Beat => ({ uT: { value: 0 }, uB: { value: 0 }, uCh: { value: [0, 0, 0, 0, 0] }, uSw: { value: [0, 0, 0, 0, 0] }, uAir: { value: 0 }, uWave: { value: -100 }, uEnd: { value: new THREE.Vector4() }, uOwn: { value: Array.from({ length: 7 }, () => new THREE.Vector3(1, 1, 1)) } });

/** Sand on a plate that is being bowed: it gathers along the lines where nothing moves. `p` is -1 to 1 across the plate. */
export const FIGURE = /* glsl */ `
float figure(vec2 p, float m, float n) { vec2 q = p * 3.14159; return cos(n * q.x) * cos(m * q.y) - cos(m * q.x) * cos(n * q.y); }
float sand(vec2 p, float m, float n, float w) { float s = figure(p, m, n), g = max(length(vec2(dFdx(s), dFdy(s))), 1e-4); return mix(1.0 - smoothstep(w * 0.4 + g * 0.6, w + g * 1.4, abs(s)), 0.16, smoothstep(0.35, 1.1, g)); }
float round1(vec2 p, float a, float n) { float r = length(p), t = r > 1e-4 ? atan(p.y, p.x) : 0.0, s = cos(a * t) * sin(r * 3.14159 * n) + 0.35 * sin(r * 6.28318 * n + 0.6), g = max(length(vec2(dFdx(r), dFdy(r))) * n * 5.0, 1e-4); return mix(1.0 - smoothstep(0.08 + g * 0.6, 0.24 + g * 1.5, abs(s)), 0.2, smoothstep(0.35, 1.1, g)); }`;
/** For what is added over the picture: `gap()` is how far behind it the nearest solid thing is. */
export const FX = /* glsl */ `${DEPTH_GLSL}
uniform vec2 uRes; varying vec3 vV; float gap() { return viewDepth(gl_FragCoord.xy / uRes) + vV.z; }`;
export const glow = (world: World, beat: Beat, vertexShader: string, fragmentShader: string, more: Record<string, THREE.IUniform> = {}) => new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...world.pipe.depthUniforms, ...beat, ...more }, vertexShader, fragmentShader });

// ---- Solid things

export const MADE = { plain: 0, wood: 1, brass: 2, lacquer: 3, paper: 4, hide: 5, fur: 6 } as const;
/** Lacquer, wood, brass, paper and hide, in one material. `aG`: what shines, and with whom (5 is always, 6 with the moon). */
export function stuff(lit: LitUniforms, beat: Beat, side: THREE.Side = THREE.FrontSide) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0, side });
  return patchLit(m, lit, {
    key: 'song-stuff', uniforms: beat,
    vertPars: 'attribute vec4 aG; attribute vec4 aS; varying vec4 vG; varying vec4 vS; varying vec3 vP; uniform float uCh[5]; uniform float uAir;',
    vertBegin: 'int gk = int(aG.w + 0.5); vG = vec4(aG.rgb, gk < 5 ? uCh[gk] : gk == 5 ? 1.0 : uAir); vS = aS; vP = position;',
    fragPars: `varying vec4 vG; varying vec4 vS; varying vec3 vP; uniform float uT; uniform float uB; float sShine, sMetal; ${NOISE_GLSL} ${FIGURE}`,
    color: `{
      int k = int(vS.x + 0.5); sMetal = 0.0; sShine = 0.0;
      if (k == 1) { float g = vnoise(vec3(vP.x * 1.7, vP.y * 9.0, vP.z * 1.7)), h = vnoise(vP * vec3(13.0, 40.0, 13.0)); diffuseColor.rgb *= 0.55 + 0.7 * g + 0.2 * h; sShine = 0.36; }
      else if (k == 2) { float g = vnoise(vP * 3.1), h = vnoise(vP * 21.0); diffuseColor.rgb *= 0.72 + 0.4 * g + 0.12 * h; sMetal = 0.85; sShine = 0.3 + 0.16 * g; }
      else if (k == 3) { float a = sand(vS.yz, 2.0 + floor(vS.w * 4.0), 6.0 + floor(fract(vS.w * 7.0) * 4.0), 0.09), g = vnoise(vec3(vS.yz * 26.0, vS.w * 9.0)), r = length(vS.yz); float rim = smoothstep(0.93, 0.945, r) * (1.0 - smoothstep(0.965, 0.98, r)); a *= 1.0 - smoothstep(0.86, 0.92, r); diffuseColor.rgb = mix(diffuseColor.rgb * (0.7 + 0.6 * g), vec3(0.5, 0.47, 0.42), a * (0.35 + 0.4 * g)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.4, 0.14), rim); sMetal = rim * 0.8; sShine = 0.26 + 0.5 * a; vG.rgb; }
      else if (k == 4) { float u = vS.z * 6.0, f = fract(u), l = 0.0; for (int i = 0; i < 5; i++) l = max(l, 1.0 - smoothstep(0.006, 0.02, abs(f - 0.3 - 0.09 * float(i)))); float ink = step(0.62, hash12(vec2(floor(vS.y * 40.0), floor(u) * 7.0 + floor((f - 0.26) / 0.09)))) * step(0.26, f) * step(f, 0.72) * smoothstep(0.42, 0.3, length(vec2(fract(vS.y * 40.0) - 0.5, fract((f - 0.26) / 0.09) - 0.5))); diffuseColor.rgb *= (0.86 + 0.2 * vnoise(vP * 9.0)) * (1.0 - 0.62 * l) * (1.0 - 0.86 * ink); sShine = 0.85; }
      else if (k == 5) { float a = round1(vS.yz, 2.0 + floor(vS.w * 5.0), 2.0 + floor(fract(vS.w * 5.0) * 3.0)), g = vfbm(vec3(vS.yz * 3.0, vS.w * 9.0), 3); diffuseColor.rgb *= 0.55 + 0.75 * g; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7, 0.62, 0.5), a * 0.4); sShine = 0.7; }
      else if (k == 6) { float g = vnoise(vP * vec3(30.0, 8.0, 30.0)); diffuseColor.rgb *= 0.5 + g; sShine = 0.95; }
    }`,
    rough: 'if (sShine > 0.0) roughnessFactor = sShine;',
    emissive: `metalnessFactor = sMetal; {
      int k = int(vS.x + 0.5); float on = vG.w; vec3 e = vG.rgb * on;
      if (k == 3) { float a = sand(vS.yz, 2.0 + floor(vS.w * 4.0), 6.0 + floor(fract(vS.w * 7.0) * 4.0), 0.05); e *= a * (0.35 + 0.65 * vnoise(vec3(vS.yz * 9.0, uT * 0.9))) * (1.0 - smoothstep(0.86, 0.92, length(vS.yz))); }
      if (k == 5) e *= round1(vS.yz, 2.0 + floor(vS.w * 5.0), 2.0 + floor(fract(vS.w * 5.0) * 3.0));
      totalEmissiveRadiance += e;
    }`,
  });
}
interface Opt { col?: Rgb; kind?: number; glow?: Rgb; part?: number; /** Where on the sheet, plate or skin each point is. */ uv?: (x: number, y: number, z: number) => [number, number]; seed?: number; tone?: (x: number, y: number, z: number) => number }
/** Puts shapes together into one, with what each is made of. */
export class Clay {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private g: number[] = []; private s: number[] = []; private i: number[] = []; private m = new THREE.Matrix4(); private nm = new THREE.Matrix3(); private stack: THREE.Matrix4[] = []; private o: Opt = {};
  of(o: Opt): this { this.o = o; return this; }
  at(x: number, y: number, z: number, fn: () => void, ry = 0, rx = 0, rz = 0, sc: number | readonly [number, number, number] = 1): this {
    this.stack.push(this.m.clone()); const s = typeof sc === 'number' ? [sc, sc, sc] : sc; this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s[0], s[1], s[2]))); fn(); this.m = this.stack.pop()!; return this;
  }
  add(geo: THREE.BufferGeometry): this {
    const o = this.o, P = geo.attributes.position!, N = geo.attributes.normal!, base = this.p.length / 3, v = new THREE.Vector3(), col = o.col ?? [0.4, 0.4, 0.4], gl = o.glow ?? [0, 0, 0]; this.nm.getNormalMatrix(this.m); const flip = this.m.determinant() < 0;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); const t = o.tone?.(v.x, v.y, v.z) ?? 1, uv = o.uv?.(v.x, v.y, v.z) ?? [0, 0]; v.applyMatrix4(this.m); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(this.nm).normalize(); this.n.push(v.x, v.y, v.z);
      this.c.push(col[0] * t, col[1] * t, col[2] * t); this.g.push(gl[0], gl[1], gl[2], o.part ?? 5); this.s.push(o.kind ?? 0, uv[0], uv[1], o.seed ?? 0);
    }
    const I = geo.index, n = I ? I.count : P.count; for (let k = 0; k < n; k += 3) { const a = I ? I.getX(k) : k, b = I ? I.getX(k + 1) : k + 1, d = I ? I.getX(k + 2) : k + 2; this.i.push(base + a, base + (flip ? d : b), base + (flip ? b : d)); }
    geo.dispose(); return this;
  }
  /** Turned on a lathe: radius, height, from the bottom up. */
  turn(prof: readonly (readonly [number, number])[], seg = 40, from = 0, arc = TAU): this { return this.add(new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), seg, from, arc)); }
  ball(r: number, w = 20, h = 14): this { return this.add(new THREE.SphereGeometry(r, w, h)); }
  box(x: number, y: number, z: number): this { return this.add(new THREE.BoxGeometry(x, y, z)); }
  rod(r0: number, r1: number, h: number, seg = 14): this { return this.add(new THREE.CylinderGeometry(r1, r0, h, seg).translate(0, h / 2, 0)); }
  hoop(R: number, r: number, seg = 48, sides = 8, arc = TAU): this { return this.add(new THREE.TorusGeometry(R, r, sides, seg, arc)); }
  /** A flat top, with a figure in it. */
  plate(r: number, seg = 48): this { const uv = this.o.uv; this.o = { ...this.o, uv: (x, _y, z) => [x / r, z / r] }; this.add(new THREE.RingGeometry(0.001, r, seg, 6).rotateX(-Math.PI / 2)); this.o = { ...this.o, uv }; return this; }
  /** A pipe along a line that bends. */
  tube(pts: readonly (readonly [number, number, number])[], r: number | ((t: number) => number), seg = 40, sides = 8): this {
    const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), g = new THREE.TubeGeometry(curve, seg, 1, sides, false), P = g.attributes.position!, N = g.attributes.normal!;
    for (let i = 0; i <= seg; i++) { const k = typeof r === 'number' ? r : r(i / seg); for (let j = 0; j <= sides; j++) { const q = i * (sides + 1) + j; P.setXYZ(q, P.getX(q) + N.getX(q) * (k - 1), P.getY(q) + N.getY(q) * (k - 1), P.getZ(q) + N.getZ(q) * (k - 1)); } } return this.add(g);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), f = (k: string, a: number[], n: number) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n)); f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('aG', this.g, 4); f('aS', this.s, 4); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.i), 1)); g.computeBoundingSphere(); return g;
  }
}

// ---- Notes underfoot

const PROF: readonly (readonly [number, number])[] = [[0, -2.7], [0.09, -2.1], [0.26, -1.25], [0.62, -0.5], [0.9, -0.24], [1, -0.12], [1, -0.03], [0.965, 0], [0.8, 0.001], [0, 0.002]];
/** A slab with a root under it like the tail of a note dying away. `e` 2 is round, more is squarer. */
function slab(e: number, dome: number): THREE.BufferGeometry {
  const seg = 28, P: number[] = [], U: number[] = [], I: number[] = [], prof = dome ? [...PROF.slice(0, 8), [0.85, 0.05], [0.6, 0.13], [0.3, 0.19], [0, 0.21]] as const : PROF;
  prof.forEach(([r, y]) => { for (let j = 0; j <= seg; j++) { const a = (j / seg) * TAU, c = Math.cos(a), s = Math.sin(a), k = r * (y < -0.6 ? 1 : (Math.abs(c) ** e + Math.abs(s) ** e) ** (-1 / e)); P.push(c * k, y, s * k); U.push(c * k, s * k); } });
  for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); const n = g.toNonIndexed(); n.computeVertexNormals(); g.dispose(); return n;
}
export interface Slab { x: number; y: number; z: number; r: number; yaw: number; tint: Rgb; shape: 'key' | 'stone' | 'mound'; rest: boolean; seed: number }
/** Every note that can be stood on: solid while it sounds, and before and after that a ring of dust where it will be. */
export class Slabs {
  readonly solid: THREE.InstancedMesh[] = []; readonly ghost: THREE.Mesh; private at: { mesh: THREE.InstancedMesh; i: number; lv: THREE.InstancedBufferAttribute }[] = []; private gl: THREE.InstancedBufferAttribute; private m = new THREE.Matrix4(); private bin: { dispose(): void }[] = [];
  constructor(world: World, beat: Beat, readonly list: readonly Slab[]) {
    const mat = patchLit(new THREE.MeshStandardMaterial({ color: 0x0a0c12, roughness: 0.3 }), world.self, {
      key: 'song-slab', uniforms: beat, vertPars: 'attribute vec2 aU; attribute vec3 aL; attribute vec4 aC; varying vec2 vU; varying vec3 vL; varying vec4 vC; varying vec3 vP;', vertBegin: 'vU = aU; vL = aL; vC = aC; vP = position;',
      fragPars: `varying vec2 vU; varying vec3 vL; varying vec4 vC; varying vec3 vP; uniform float uT; ${NOISE_GLSL} ${FIGURE}`,
      color: `{ float h = hash12(floor(vP.xz * 9.0) + floor(vP.y * 7.0) * 13.0) * 0.96; if (h > vL.x) discard; diffuseColor.rgb = mix(vec3(0.012, 0.014, 0.022), vC.rgb * 0.42, 0.55); }`,
      emissive: `{ float up = step(-0.02, vP.y), r = length(vU), s = floor(abs(vC.w) * 5.0), l = sand(vU, 1.0 + s, 3.0 + s + floor(fract(vC.w * 3.7) * 3.0), 0.13), edge = smoothstep(0.86, 0.95, max(r, max(abs(vU.x), abs(vU.y)))) ;
        if (vC.w < 0.0) { float arc = (1.0 - smoothstep(0.035, 0.075, abs(length(vU - vec2(0.0, 0.16)) - 0.52))) * step(vU.y, 0.16), dot1 = 1.0 - smoothstep(0.09, 0.13, length(vU - vec2(0.0, 0.04))); l = max(arc, dot1) * 1.5; }
        float hit = vL.y, tail = (1.0 - up) * smoothstep(-2.6, -0.2, vP.y);
        totalEmissiveRadiance += vC.rgb * vL.x * (up * (0.1 + 0.55 * hit + l * (0.55 + 2.4 * hit) + edge * (0.8 + 1.8 * hit)) + tail * (0.16 + 0.8 * hit) * (0.6 + 0.4 * sin(vP.y * 14.0 + uT * 9.0))); }`,
    });
    this.bin.push(mat); const G = new Float32Array(list.length * 3), A = new Float32Array(list.length * 4), C = new Float32Array(list.length * 4);
    for (const shape of ['key', 'stone', 'mound'] as const) {
      const L = list.filter((s) => s.shape === shape); if (!L.length) continue; const g = slab(shape === 'key' ? 7 : 2, shape === 'mound' ? 1 : 0), lv = new THREE.InstancedBufferAttribute(new Float32Array(L.length * 3), 3).setUsage(THREE.DynamicDrawUsage), c = new Float32Array(L.length * 4);
      L.forEach((s, i) => c.set([...s.tint, (s.rest ? -1 : 1) * (0.05 + 0.9 * s.seed)], i * 4)); g.setAttribute('aL', lv); g.setAttribute('aC', new THREE.InstancedBufferAttribute(c, 4)); const mesh = new THREE.InstancedMesh(g, mat, L.length); mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; this.solid.push(mesh); this.bin.push(g, mesh);
      L.forEach((s, i) => { this.at[list.indexOf(s)] = { mesh, i, lv }; });
    }
    list.forEach((s, i) => { A.set([s.x, s.y, s.z, s.r], i * 4); C.set([...s.tint, s.shape === 'key' ? s.yaw + 10 : s.yaw], i * 4); });
    const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); q.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 4)); this.gl = new THREE.InstancedBufferAttribute(G, 3).setUsage(THREE.DynamicDrawUsage); q.setAttribute('aL', this.gl); q.instanceCount = list.length;
    const gm = glow(world, beat, `attribute vec4 aA, aC; attribute vec3 aL; varying vec2 vQ; varying vec4 vC; varying vec3 vL; varying vec3 vV; void main() { float yaw = aC.w > 5.0 ? aC.w - 10.0 : aC.w, c = cos(yaw), s = sin(yaw); vec2 p = position.xz * aA.w * 1.35; vQ = position.xz * 1.35; vC = aC; vL = aL; vec4 v = modelViewMatrix * vec4(aA.x + p.x * c + p.y * s, aA.y + aL.z + 0.02, aA.z - p.x * s + p.y * c, 1.0); vV = v.xyz; gl_Position = projectionMatrix * v; }`,
      `varying vec2 vQ; varying vec4 vC; varying vec3 vL; uniform float uT; ${FX}
      void main() { if (gap() < -0.06) discard; float sq = vC.w > 5.0 ? 1.0 : 0.0, r = mix(length(vQ), max(abs(vQ.x), abs(vQ.y)), sq), a = atan(vQ.y, vQ.x + 1e-5), line = 1.0 - smoothstep(0.015, 0.05, abs(r - 0.97)), dots = 0.35 + 0.65 * smoothstep(0.1, 0.5, sin(a * 24.0 + uT * 0.7)), soon = vL.y, off = 1.0 - vL.x;
        float grow = (1.0 - smoothstep(0.0, 0.09, abs(r - 0.97))) * soon, fall = (1.0 - smoothstep(0.0, 1.0, r)) * soon * 0.12;
        vec3 c = vC.rgb * (line * dots * (0.16 * off + 0.9 * soon * off) + grow * 0.35 * off + fall * off + vL.x * 0.5 * (1.0 - smoothstep(0.95, 1.32, r)) * smoothstep(0.9, 1.0, r)); gl_FragColor = vec4(c, 0.0); }`);
    this.ghost = new THREE.Mesh(q, gm); this.ghost.frustumCulled = false; this.bin.push(q, gm);
  }
  /** `lv` how much of it there is, `hit` how lately it was struck, `soon` how nearly it is about to be, `y` its top just now. */
  set(i: number, lv: number, hit: number, soon: number, y: number, seen: number) {
    const a = this.at[i]!, s = this.list[i]!, k = lv > 0.01 ? s.r * (1 + 0.05 * hit) : 0; this.m.makeRotationY(s.yaw).scale(TMP.set(k, k * 0.85, k)).setPosition(s.x, y + 0.05 * hit, s.z); a.mesh.setMatrixAt(a.i, this.m); a.lv.setXYZ(a.i, lv, hit, 0); this.gl.setXYZ(i, lv + (1 - lv) * (1 - seen), soon * seen, y - s.y);
  }
  flush() { for (const m of this.solid) m.instanceMatrix.needsUpdate = true; for (const a of new Set(this.at.map((q) => q.lv))) a.needsUpdate = true; this.gl.needsUpdate = true; }
  dispose() { for (const b of this.bin) b.dispose(); }
}
const TMP = new THREE.Vector3();

// ---- Strings

export interface Cord { a: readonly [number, number, number]; b: readonly [number, number, number]; /** Which way it swings. */ way: readonly [number, number, number]; amp: number; n: number; rate: number; phase: number; tint: Rgb; part: number }
/** Great long strings of light, each swinging in as many halves, thirds or fifths as it likes. */
export class Cords {
  readonly mesh: THREE.Mesh; private geo = new THREE.InstancedBufferGeometry(); private mat: THREE.ShaderMaterial;
  constructor(world: World, beat: Beat, L: readonly Cord[], o: { seg: number; wide: number; gain: number }) {
    const P: number[] = [], I: number[] = [], n = L.length, g = this.geo; for (let i = 0; i <= o.seg; i++) P.push(i / o.seg, -1, 0, i / o.seg, 1, 0); for (let i = 0; i < o.seg; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const A = new Float32Array(n * 3), B = new Float32Array(n * 3), W = new Float32Array(n * 4), C = new Float32Array(n * 4), D = new Float32Array(n * 3); L.forEach((c, i) => { A.set(c.a, i * 3); B.set(c.b, i * 3); W.set([...c.way, c.amp], i * 4); C.set([...c.tint, c.part], i * 4); D.set([c.n, c.rate, c.phase], i * 3); });
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); for (const [k, a, s] of [['aA', A, 3], ['aB', B, 3], ['aW', W, 4], ['aC', C, 4], ['aD', D, 3]] as const) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, s)); g.instanceCount = n;
    this.mat = glow(world, beat, `attribute vec3 aA, aB, aD; attribute vec4 aW, aC; uniform float uT, uSw[5], uCh[5], uWide, uAir; uniform vec2 uRes; varying vec3 vC; varying float vS, vK; varying vec3 vV;
      vec3 on(float s, float sw) { float w = sin(3.14159 * aD.x * s), t = uT * aD.y + aD.z; vec3 ax = aB - aA, up = cross(normalize(ax), aW.xyz); return aA + ax * s + (aW.xyz * cos(t) + up * sin(t * 0.73 + aD.z) * 0.6) * (w * aW.w * sw); }
      void main() { int k = int(aC.w + 0.5); float sw = uSw[k], s = position.x; vec4 v = modelViewMatrix * vec4(on(s, sw), 1.0), u = modelViewMatrix * vec4(on(s + 0.004, sw), 1.0); vec3 t = u.xyz - v.xyz, side = cross(t, v.xyz); float l = length(side); side = l > 1e-6 ? side / l : vec3(1.0, 0.0, 0.0);
        float px = -v.z * 2.0 / (projectionMatrix[1][1] * uRes.y), w = max(uWide, px * 1.1); vK = min(1.0, uWide / max(w, 1e-4) + 0.05); v.xyz += side * position.y * w; vS = position.y; vV = v.xyz; float node = abs(sin(3.14159 * aD.x * s));
        vC = aC.rgb * (0.14 + 0.5 * sw + 1.1 * uCh[k] * (0.3 + 0.7 * node)) * smoothstep(0.0, 0.02, s) * smoothstep(1.0, 0.98, s) * (0.5 + 0.5 * uAir); gl_Position = projectionMatrix * v; }`,
      `uniform float uGain; varying vec3 vC; varying float vS, vK; ${FX}\nvoid main() { if (gap() < 0.0) discard; float a = 1.0 - vS * vS; gl_FragColor = vec4(vC * a * vK * uGain, 0.0); }`, { uWide: { value: o.wide }, uGain: { value: o.gain } });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false;
  }
  set gain(v: number) { this.mat.uniforms.uGain!.value = v; }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

// ---- A picture of every sound

/** Rings that go out from wherever something was played, one for each note, in its own colour. */
export class Ripples {
  readonly mesh: THREE.Mesh; private geo = new THREE.InstancedBufferGeometry(); private mat: THREE.ShaderMaterial; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private k = 0; private busy = false;
  constructor(world: World, beat: Beat, private n = 56) {
    const g = this.geo; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); this.b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(-99), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aA', this.a); g.setAttribute('aB', this.b); g.instanceCount = n;
    this.mat = glow(world, beat, `attribute vec4 aA, aB; uniform float uT; varying vec2 vQ; varying vec4 vB; varying vec3 vV; void main() { float age = uT - aB.w, k = clamp(age / 1.5, 0.0, 1.0), r = aA.w * (0.12 + 0.88 * sqrt(k)); vQ = position.xz; vB = vec4(aB.rgb * (1.0 - k) * (1.0 - k) * step(0.0, age) * step(age, 1.5), k); vec4 v = modelViewMatrix * vec4(aA.xyz + position * r * step(age, 1.5), 1.0); vV = v.xyz; gl_Position = projectionMatrix * v; }`,
      `varying vec2 vQ; varying vec4 vB; ${FX}\nvoid main() { float d = gap(); if (d < -0.3) discard; float r = length(vQ), w = 0.05 + 0.05 * vB.w, a = (1.0 - smoothstep(0.0, w, abs(r - 0.93))) + 0.4 * (1.0 - smoothstep(0.0, w, abs(r - 0.7))) + 0.18 * (1.0 - smoothstep(0.0, w, abs(r - 0.47))); gl_FragColor = vec4(vB.rgb * a, 0.0); }`);
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false;
  }
  add(x: number, y: number, z: number, r: number, c: Rgb, k: number, now: number) { const i = this.k++ % this.n; this.a.setXYZW(i, x, y, z, r); this.b.setXYZW(i, c[0] * k, c[1] * k, c[2] * k, now); this.busy = true; }
  flush() { if (!this.busy) return; this.a.needsUpdate = this.b.needsUpdate = true; this.busy = false; }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

const n1 = (v: number) => (Number.isInteger(v) ? `${v}.0` : `${v}`);
/** The height of the last landscape: `sea` in plan.ts, on the card. Wants `uT`. */
export const seaGlsl = (y: number) => `float sea(vec2 p) { float r = length(p), e = smoothstep(210.0, 330.0, r); return ${n1(y)} + (1.5 * sin(p.x * 0.045 + uT * 0.3) * cos(p.y * 0.038 - uT * 0.22) + 2.2 * sin(r * 0.05 - uT * 0.35)) * smoothstep(14.0, 60.0, r) + 46.0 * e * e; }`;

/** Small flowers of light: one for each step the player takes, and a great many more for the end. */
export class Flowers {
  readonly mesh: THREE.Mesh; private geo = new THREE.InstancedBufferGeometry(); private mat: THREE.MeshStandardMaterial; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private k = 0; private busy = false;
  /** Where each of the player's own is, for whoever eats them. */ readonly own: { x: number; y: number; z: number; born: number; gone: boolean }[] = [];
  constructor(world: World, beat: Beat, private n: number, low: number, field: readonly { x: number; y: number; z: number; s: number; tint: Rgb }[]) {
    // Six petals and a stem, folded out of one sheet.
    const P: number[] = [], K: number[] = [], tri = (...v: [number, number, number, number][]) => v.forEach(([x, y, z, k]) => { P.push(x, y, z); K.push(k); }); const rnd = new Rng(5);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + rnd.range(-0.12, 0.12), c = Math.cos(a), s = Math.sin(a), q = (r: number, y: number, w: number, k: number): [number, number, number, number] => [c * r - s * w, y, s * r + c * w, k], h = 0.3; tri(q(0.02, h, 0, 0.3), q(0.13, h + 0.07, -0.055, 0.8), q(0.15, h + 0.11, 0, 0.8)); tri(q(0.02, h, 0, 0.3), q(0.15, h + 0.11, 0, 0.8), q(0.13, h + 0.07, 0.055, 0.8)); tri(q(0.13, h + 0.07, -0.055, 0.8), q(0.27, h + 0.13, 0, 1.5), q(0.15, h + 0.11, 0, 0.8)); tri(q(0.15, h + 0.11, 0, 0.8), q(0.27, h + 0.13, 0, 1.5), q(0.13, h + 0.07, 0.055, 0.8)); }
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU, b = ((i + 1) / 3) * TAU, r = 0.014; tri([Math.cos(a) * r, 0, Math.sin(a) * r, 0.05], [Math.cos(b) * r, 0, Math.sin(b) * r, 0.05], [0, 0.31, 0, 0.5]); tri([Math.cos(a + 0.4) * 0.02, 0, Math.sin(a + 0.4) * 0.02, 0.1], [Math.cos(a) * 0.12, 0.1, Math.sin(a) * 0.12, 0.6], [Math.cos(a - 0.4) * 0.02, 0.04, Math.sin(a - 0.4) * 0.02, 0.2]); }
    const flat = new THREE.BufferGeometry(); flat.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); flat.computeVertexNormals(); const g = this.geo, all = n + field.length; g.setAttribute('position', flat.attributes.position!); g.setAttribute('normal', flat.attributes.normal!); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1));
    const A = new Float32Array(all * 4), B = new Float32Array(all * 4).fill(-999); field.forEach((f, i) => { A.set([f.x, f.y, f.z, f.s], (n + i) * 4); B.set([...f.tint, 1e6 + Math.hypot(f.x, f.z)], (n + i) * 4); }); this.a = new THREE.InstancedBufferAttribute(A, 4); this.b = new THREE.InstancedBufferAttribute(B, 4); g.setAttribute('aA', this.a); g.setAttribute('aB', this.b); g.instanceCount = all;
    this.mat = patchLit(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.35 }), world.self, {
      key: 'song-flower', uniforms: beat, vertPars: `attribute vec4 aA, aB; attribute float aK; uniform float uT, uWave; varying vec3 vC; varying float vK; ${seaGlsl(low)}`,
      vertBegin: `float wide = aB.w > 5e5 ? smoothstep(0.0, 26.0, uWave - (aB.w - 1e6)) : 0.0, age = aB.w > 5e5 ? wide * 2.0 : uT - aB.w, up = aB.w > 5e5 ? wide : clamp(age * 1.6, 0.0, 1.0) * (1.0 - smoothstep(70.0, 74.0, age)); up *= 1.0 + 0.35 * sin(min(age, 3.0) * 7.0) * exp(-max(age, 0.0) * 2.2); float tw = aA.x * 3.7 + aA.z * 5.3, c = cos(tw), s = sin(tw); vec3 q = position; q.xz *= 0.35 + 0.65 * up; q.x += 0.05 * sin(uT * 1.3 + tw) * q.y; q = vec3(q.x * c + q.z * s, q.y, -q.x * s + q.z * c) * aA.w * up; transformed = q + aA.xyz; if (aA.y > 900.0) transformed.y += sea(aA.xz) - aA.y; vC = aB.rgb; vK = aK * (1.0 + 2.2 * exp(-max(age, 0.0) * 3.0));`,
      fragPars: 'varying vec3 vC; varying float vK;', color: 'diffuseColor.rgb = vC * 0.5;', emissive: 'totalEmissiveRadiance += vC * vK * 0.62;',
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; for (let i = 0; i < n; i++) this.own.push({ x: 0, y: 0, z: 0, born: -999, gone: true });
  }
  add(x: number, y: number, z: number, s: number, c: Rgb, now: number) { const i = this.k++ % this.n; this.a.setXYZW(i, x, y, z, s); this.b.setXYZW(i, c[0], c[1], c[2], now); Object.assign(this.own[i]!, { x, y, z, born: now, gone: false }); this.busy = true; }
  /** The ground has moved, and so has what grows on it. */
  lift(i: number, y: number) { this.own[i]!.y = y; this.a.setY(i, y); this.busy = true; }
  pick(i: number, now: number) { this.own[i]!.gone = true; this.b.setW(i, now - 73.4); this.busy = true; }
  flush() { if (!this.busy) return; for (const a of [this.a, this.b]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } this.busy = false; }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

/** Specks: `aA` place and size, `aB` colour and whose they are, `aC` how far each gets up when there is something to get up for. */
export class Specks {
  readonly mesh: THREE.Points; private geo = new THREE.BufferGeometry(); private mat: THREE.ShaderMaterial;
  constructor(world: World, beat: Beat, L: readonly { p: readonly [number, number, number]; s: number; c: Rgb; part: number; up?: number }[], wrap = 0) {
    const n = L.length, A = new Float32Array(n * 3), B = new Float32Array(n * 4), C = new Float32Array(n * 3), r = new Rng(n); L.forEach((q, i) => { A.set(q.p, i * 3); B.set([...q.c, q.part], i * 4); C.set([q.s, q.up ?? 0, r.next()], i * 3); }); const g = this.geo; g.setAttribute('position', new THREE.BufferAttribute(A, 3)); g.setAttribute('aB', new THREE.BufferAttribute(B, 4)); g.setAttribute('aC', new THREE.BufferAttribute(C, 3));
    this.mat = glow(world, beat, `attribute vec4 aB; attribute vec3 aC; uniform float uT, uCh[5], uWave, uAir, uWrap; uniform vec3 uCam; uniform vec2 uRes; varying vec3 vC; varying vec3 vV; void main() { vec3 p = position; float tw = aC.z * 6.283;
        if (uWrap > 0.0) { p += vec3(sin(uT * 0.13 + tw), sin(uT * 0.11 + tw * 3.0), cos(uT * 0.12 + tw)) * 1.6; p = mod(p - uCam + uWrap * 0.5, uWrap) - uWrap * 0.5 + uCam; }
        int k = int(aB.w + 0.5); float lv = k < 5 ? uCh[k] : 0.5, st = aC.y > 0.0 ? smoothstep(0.0, 60.0, uWave - length(p.xz) + aC.z * 40.0) : 0.0; p.y += aC.y * st * (0.8 + 0.2 * sin(uT * (3.0 + aC.z * 3.0) + tw)); vec4 v = modelViewMatrix * vec4(p, 1.0); vV = v.xyz; float d = max(-v.z, 0.1), s = aC.x * (1.0 + st) * uRes.y * projectionMatrix[1][1] * 0.5 / d; gl_PointSize = clamp(s, 1.3, 26.0);
        float fade = uWrap > 0.0 ? smoothstep(uWrap * 0.5, uWrap * 0.3, d) * smoothstep(0.4, 2.0, d) : 1.0; vC = aB.rgb * min(1.0, s / 1.3 + 0.15) * fade * (0.35 + 0.9 * lv + 0.2 * sin(uT * (0.6 + aC.z) + tw) + 2.0 * st) * (0.45 + 0.55 * uAir); gl_Position = projectionMatrix * v; }`,
      `varying vec3 vC; ${FX}\nvoid main() { if (gap() < 0.0) discard; vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float a = (1.0 - r); gl_FragColor = vec4(vC * a * a, 0.0); }`, { uWrap: { value: wrap }, uCam: { value: new THREE.Vector3() } });
    this.mesh = new THREE.Points(g, this.mat); this.mesh.frustumCulled = false;
  }
  follow(p: THREE.Vector3) { (this.mat.uniforms.uCam!.value as THREE.Vector3).copy(p); }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

/** A plate of light with a figure in it that changes with the harmony. `aP`: middle, radius; it lies square to `way`. */
export class Plates {
  readonly mesh: THREE.Mesh; private geo = new THREE.InstancedBufferGeometry(); private mat: THREE.ShaderMaterial;
  constructor(world: World, beat: Beat, L: readonly { p: readonly [number, number, number]; r: number; quat: THREE.Quaternion; tint: Rgb; part: number; seed: number }[], gain: number) {
    const base = new THREE.RingGeometry(0.02, 1, 72, 2), g = this.geo, n = L.length; g.setAttribute('position', base.attributes.position!); g.setIndex(base.index); const A = new Float32Array(n * 4), Q = new Float32Array(n * 4), C = new Float32Array(n * 4), S = new Float32Array(n); L.forEach((q, i) => { A.set([...q.p, q.r], i * 4); q.quat.toArray(Q, i * 4); C.set([...q.tint, q.part], i * 4); S[i] = q.seed; }); for (const [k, a, s] of [['aA', A, 4], ['aQ', Q, 4], ['aC', C, 4], ['aS', S, 1]] as const) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, s)); g.instanceCount = n;
    this.mat = glow(world, beat, `attribute vec4 aA, aQ, aC; attribute float aS; uniform float uCh[5], uSw[5], uT; varying vec2 vQ; varying vec4 vC; varying float vS; varying vec3 vV; void main() { int k = int(aC.w + 0.5); vQ = position.xy; vS = aS; vC = vec4(aC.rgb, 0.2 + 0.25 * uSw[k] + uCh[k]); vec3 p = position * aA.w; p.z += sin(length(position.xy) * 9.0 - uT * 2.0) * aA.w * 0.02 * uSw[k]; p += 2.0 * cross(aQ.xyz, cross(aQ.xyz, p) + aQ.w * p); vec4 v = modelViewMatrix * vec4(aA.xyz + p, 1.0); vV = v.xyz; gl_Position = projectionMatrix * v; }`,
      `uniform float uGain, uB, uAir, uT; varying vec2 vQ; varying vec4 vC; varying float vS; ${FX} ${FIGURE}
      void main() { if (gap() < 0.0) discard; float bar = floor(uB / 4.0), k = fract(uB / 4.0), r = length(vQ), a = fract(vS * 7.3 + bar * 0.37), b = fract(vS * 7.3 + (bar + 1.0) * 0.37); vec2 q = vQ * 0.98;
        float now = sand(q, 2.0 + floor(a * 4.0), 6.0 + floor(fract(a * 5.0) * 5.0), 0.07), next = sand(q, 2.0 + floor(b * 4.0), 6.0 + floor(fract(b * 5.0) * 5.0), 0.07), f = mix(now, next, smoothstep(0.86, 1.0, k)), rim = 1.0 - smoothstep(0.0, 0.012, abs(r - 0.985)), veil = 0.05 + 0.05 * sin(r * 30.0 - uT * 1.6);
        gl_FragColor = vec4(vC.rgb * vC.w * uGain * (f * (1.0 - smoothstep(0.95, 0.98, r)) + rim * 1.6 + veil), 0.0); }`, { uGain: { value: gain } });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; base.dispose();
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
