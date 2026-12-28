import * as THREE from 'three';
import { TAU, clamp, smoothstep, type Rgb } from '../core/math';
import { Rng } from '../core/rng';
import type { P3 as Spot } from '../universe/bulk';
import type { Rock } from '../universe/rock';
import type { PlanetType } from '../universe/types';
import { sdfMesh } from './life-mesh';
import { patchLit, type LitUniforms } from './lit';
import { Sprig } from './sprig';

/**
 * Rock under the sea and what has grown on it. The rock is one material that crusts itself over according to which way it faces;
 * what grows is a dozen shapes drawn many times. Colours are strong because water is greedy, and a little of each is its own
 * light, which is also how the real thing does it.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
export interface SeaLook { stone: Rgb; turf: Rgb; crust: readonly [Rgb, Rgb, Rgb]; live: readonly Rgb[]; /** How much of it shines by itself. */ glow: number; /** What there is most of. */ most: readonly GrowKind[]; kelp: boolean }
export type GrowKind = 'brain' | 'stag' | 'table' | 'fan' | 'tube' | 'vase' | 'anemone' | 'whip' | 'plates' | 'finger' | 'grass' | 'kelp';
const LOOKS: Record<string, SeaLook> = {
  garden: { stone: [0.3, 0.26, 0.22], turf: [0.13, 0.17, 0.05], crust: [[0.52, 0.12, 0.28], [0.6, 0.27, 0.07], [0.32, 0.12, 0.42]], live: [[0.95, 0.24, 0.32], [1, 0.5, 0.1], [0.62, 0.2, 0.85], [0.95, 0.78, 0.2], [0.2, 0.62, 0.66], [1, 0.62, 0.55]], glow: 0.1, most: ['stag', 'brain', 'fan', 'table'], kelp: false },
  violet: { stone: [0.22, 0.2, 0.26], turf: [0.1, 0.12, 0.13], crust: [[0.42, 0.08, 0.5], [0.12, 0.3, 0.5], [0.6, 0.12, 0.3]], live: [[0.72, 0.2, 0.95], [0.3, 0.4, 1], [1, 0.3, 0.62], [0.35, 0.85, 0.85], [0.92, 0.7, 1]], glow: 0.18, most: ['fan', 'whip', 'plates', 'tube'], kelp: false },
  bone: { stone: [0.42, 0.4, 0.35], turf: [0.24, 0.24, 0.17], crust: [[0.55, 0.52, 0.44], [0.46, 0.3, 0.24], [0.62, 0.42, 0.4]], live: [[0.85, 0.8, 0.68], [0.95, 0.88, 0.75], [0.9, 0.55, 0.46], [1, 0.42, 0.16], [0.96, 0.7, 0.3]], glow: 0.05, most: ['stag', 'table', 'finger', 'brain'], kelp: false },
  forest: { stone: [0.2, 0.2, 0.17], turf: [0.13, 0.15, 0.035], crust: [[0.42, 0.1, 0.16], [0.3, 0.26, 0.06], [0.46, 0.24, 0.12]], live: [[0.4, 0.4, 0.08], [0.85, 0.32, 0.2], [0.75, 0.2, 0.32], [0.9, 0.62, 0.22], [0.5, 0.56, 0.16]], glow: 0.05, most: ['anemone', 'finger', 'vase', 'whip'], kelp: true },
  lantern: { stone: [0.13, 0.13, 0.17], turf: [0.04, 0.12, 0.12], crust: [[0.05, 0.36, 0.36], [0.34, 0.06, 0.4], [0.08, 0.2, 0.46]], live: [[0.15, 0.95, 0.85], [0.45, 0.35, 1], [1, 0.25, 0.75], [0.6, 1, 0.35], [0.2, 0.6, 1]], glow: 0.75, most: ['tube', 'whip', 'anemone', 'plates'], kelp: false },
  ember: { stone: [0.16, 0.11, 0.1], turf: [0.17, 0.09, 0.03], crust: [[0.6, 0.1, 0.05], [0.62, 0.34, 0.05], [0.4, 0.05, 0.14]], live: [[1, 0.2, 0.1], [1, 0.45, 0.06], [0.95, 0.72, 0.16], [0.75, 0.08, 0.22], [1, 0.62, 0.42]], glow: 0.14, most: ['fan', 'table', 'vase', 'finger'], kelp: false },
};
export function seaLook(type: PlanetType, seed: number): SeaLook & { name: string } {
  const r = new Rng(seed ^ 0x5ea1), n = type === 'exotic' ? r.weighted([['lantern', 4], ['violet', 2]] as const) : type === 'ocean' ? r.weighted([['garden', 2], ['violet', 2], ['ember', 1.4], ['lantern', 0.7], ['bone', 0.4]] as const) : r.weighted([['garden', 3], ['forest', 2], ['bone', 0.5], ['ember', 1.4], ['violet', 1]] as const);
  return { ...LOOKS[n]!, name: n };
}

// ---- Rock

export interface RockUniforms { [k: string]: THREE.IUniform; uTime: { value: number }; uAlive: { value: number } }
/** Bare to well grown over. `shine` puts things in the walls that light up, for where the day does not get to. */
export function seaRockMat(lit: LitUniforms, detail: THREE.Texture, L: SeaLook, o: { grown?: number; shine?: number } = {}): { mat: THREE.MeshStandardMaterial; u: RockUniforms } {
  const c = (q: Rgb) => ({ value: new THREE.Color(...q) }), u: RockUniforms = { uTime: { value: 0 }, uAlive: { value: o.shine ?? 0 }, uDetail: { value: detail }, uStone: c(L.stone), uTurf: c(L.turf), uC0: c(L.crust[0]), uC1: c(L.crust[1]), uC2: c(L.crust[2]), uGrown: { value: o.grown ?? 1 }, uOwn: { value: L.glow }, uL0: c(L.live[0]!), uL1: c(L.live[Math.min(4, L.live.length - 1)]!) };
  const mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.88 }), lit, {
    key: 'sea-rock', uniforms: u,
    vertPars: 'attribute float aAo; varying vec3 vRP, vRN; varying float vAo;',
    vertBegin: 'vRP = position; vRN = normal; vAo = aAo;',
    fragPars: /* glsl */ `varying vec3 vRP, vRN; varying float vAo; uniform sampler2D uDetail; uniform vec3 uStone, uTurf, uC0, uC1, uC2, uL0, uL1; uniform float uTime, uAlive, uGrown, uOwn;
      vec3 rkOwn, rkCr;
      // Blue light in, any colour out. It is how there is red down there at all.
      vec3 flu(vec3 p, vec3 n) { vec3 l = skyAt(p, n) + sunAt(p) * 0.11; return vec3(max(l.g, l.b)); }
      vec3 tri(vec3 p, vec3 w) { return texture2D(uDetail, p.zy).rgb * w.x + texture2D(uDetail, p.xz).rgb * w.y + texture2D(uDetail, p.xy).rgb * w.z; }`,
    color: /* glsl */ `
      vec3 rn = normalize(vRN), rw = pow(abs(rn), vec3(3.0)); rw /= rw.x + rw.y + rw.z;
      vec3 r0 = tri(vRP / 9.0, rw), r1 = tri(vRP / 2.3 + 0.3, rw), r2 = tri(vRP / 0.55, rw);
      // Everything here is somebody's old house, so there are holes in it.
      float pit = smoothstep(0.44, 0.3, r1.g * 0.6 + r2.b * 0.4), rkH = r1.r * 0.8 + r2.r * 0.1 - pit * 0.22;
      vec3 rk = uStone * (0.5 + 0.75 * r1.r + 0.35 * r2.g) * (1.0 - 0.55 * pit);
      float up = rn.y, a = r0.r * 0.6 + r1.b * 0.4, b = r0.g * 0.55 + r1.r * 0.45;
      float k0 = smoothstep(0.47, 0.62, a + 0.1 * r2.r - 0.1 * up) * uGrown, k1 = smoothstep(0.5, 0.64, b + 0.1 * r2.g + 0.05 * up) * uGrown, k2 = smoothstep(0.45, 0.6, r0.b * 0.5 + r1.g * 0.5 - 0.16 * up) * uGrown;
      rk = mix(rk, uTurf * (0.6 + 0.9 * r2.r), smoothstep(0.1, 0.75, up + (r1.g - 0.5) * 1.1) * 0.85 * uGrown);
      vec3 cr = vec3(0.0); cr = mix(cr, uC0, k0); cr = mix(cr, uC1, k1 * 0.9); cr = mix(cr, uC2, k2 * 0.9); float kc = max(max(k0, k1), k2) * (0.55 + 0.45 * r2.g);
      rk = mix(rk, cr * (0.5 + 0.9 * r2.r), kc); rkH += kc * 0.08;
      rk *= 0.35 + 0.65 * vAo; diffuseColor.rgb = rk; rkOwn = cr * kc * uOwn * 0.10; rkCr = (cr * kc + rk * 0.25) * (0.35 + 0.65 * vAo);
      if (uAlive > 0.0) {
        // Colonies of something small, in seams, each with its own idea of when.
        vec2 q = abs(rn.y) > 0.7 ? vRP.xz : vec2(vRP.x * rw.z + vRP.z * rw.x + (vRP.x + vRP.z) * 0.2, vRP.y), id = floor(q * 1.7), f = fract(q * 1.7) - 0.5; float h = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5), h2 = fract(h * 91.7);
        vec2 o = vec2(h2 - 0.5, fract(h * 37.3) - 0.5) * 0.7; float band = smoothstep(0.5, 0.66, a * 0.5 + r0.b * 0.55), on = step(0.55, h) * band, d = length(f - o) / (0.05 + 0.1 * h2);
        float beat = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (0.5 + h2) + h * 40.0 - vRP.y * 0.12), 2.0); vec3 lc = mix(uL0, uL1, step(0.5, fract(h * 13.7)));
        rkOwn += lc * (on * exp(-d * d * 2.0) * 1.7 + band * 0.02 * r2.r) * beat * uAlive;
        float vein = smoothstep(0.035, 0.0, abs(r0.r - 0.5)) * smoothstep(0.45, 0.6, r1.g); rkOwn += (rk * 0.05 + mix(uL0, uL1, r0.g) * rk * 0.22 * (0.3 + r0.b)) * uAlive * 0.35; rkOwn += uL1 * vein * 0.18 * uAlive * (0.5 + 0.5 * sin(uTime * 0.7 + vRP.y * 0.3));
      }`,
    normal: /* glsl */ `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), q1 = cross(sy, normal), q2 = cross(normal, sx); float det = dot(sx, q1); vec2 dh = vec2(dFdx(rkH), dFdy(rkH)) * 0.34 * smoothstep(26.0, 5.0, length(vViewPosition)); normal = normalize(abs(det) * normal - sign(det) * (dh.x * q1 + dh.y * q2)); }`,
    emissive: 'totalEmissiveRadiance += rkOwn + rkCr * flu(-vViewPosition, normal) * 0.3;',
  });
  return { mat, u };
}
/** The mesh of a rock, in slices. Corners in the open are lighter than corners that are not. */
export function* rockGeo(k: Pick<Rock, 'd' | 'x0' | 'x1' | 'y0' | 'y1' | 'z0' | 'z1'>, cell = 0.4, near = 1.3): Generator<void, THREE.BufferGeometry> {
  const g = yield* sdfMesh({ sdf: k.d, min: [k.x0, k.y0, k.z0], max: [k.x1, k.y1, k.z1], cell: [cell, cell, cell] });
  yield* shadeRock(g, k.d, near);
  return g;
}
export function* shadeRock(g: THREE.BufferGeometry, d: (x: number, y: number, z: number) => number, near = 1.3): Generator<void, void> {
  const P = g.getAttribute('position'), N = g.getAttribute('normal'), ao = new Float32Array(P.count);
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = N.getX(i), b = N.getY(i), c = N.getZ(i); ao[i] = clamp((d(x + a * near, y + b * near, z + c * near) / near) * 0.6 + (d(x + a * near * 0.35, y + b * near * 0.35, z + c * near * 0.35) / near / 0.35) * 0.5, 0, 1); if (i % 1500 === 1499) yield; }
  g.setAttribute('aAo', new THREE.BufferAttribute(ao, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
}

// ---- Things that grow

const MODE = { plain: 0, brain: 1, net: 2 } as const;
/** `glow` of a Sprig carries the pattern too: whole number for which, the rest for how bright. */
const own = (m: keyof typeof MODE, g = 0.2) => MODE[m] + Math.min(0.99, g);
export function growMat(lit: LitUniforms, u: { uTime: THREE.IUniform }, detail: THREE.Texture, glow: number): THREE.MeshStandardMaterial {
  return patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 }), lit, {
    key: 'sea-grow', uniforms: { uTime: u.uTime, uDetail: { value: detail }, uOwn: { value: glow } },
    vertPars: 'attribute vec2 aG; uniform float uTime; varying vec2 vG; varying vec3 vAt;',
    vertBegin: /* glsl */ `vG = aG; vAt = position;
      #ifdef USE_INSTANCING
      { vec3 at = instanceMatrix[3].xyz; float big = length(instanceMatrix[1].xyz), ph = at.x * 0.31 + at.z * 0.27 + at.y * 0.2, t = uTime * 0.9;
        // The sea leans on everything at once, and then thinks better of it.
        vec3 w = vec3(sin(t + ph) + 0.35 * sin(t * 2.3 + ph * 2.0 + position.y * 1.5), 0.25 * sin(t * 1.7 + ph), 0.8 * sin(t * 0.83 + ph * 1.3 + 1.0) + 0.3 * sin(t * 2.9 + position.x * 3.0));
        transformed += transpose(mat3(instanceMatrix)) * w * (aG.y / (big * big)); }
      #endif`,
    fragPars: 'varying vec2 vG; varying vec3 vAt; uniform sampler2D uDetail; uniform float uTime, uOwn; vec3 flu(vec3 p, vec3 n) { vec3 l = skyAt(p, n) + sunAt(p) * 0.11; return vec3(max(l.g, l.b)); }',
    color: /* glsl */ `
      float gm = floor(vG.x + 0.002), gl = max(vG.x - gm, 0.0), gH = 0.0;
      vec2 gq = vAt.xz + vAt.y * vec2(0.7, -0.6); vec3 gd = texture2D(uDetail, gq * 0.9).rgb, gf = texture2D(uDetail, gq * 4.3).rgb;
      if (gm > 1.5) {
        // A fan is a net: ribs that fork as they go out, and mesh between.
        float r = length(vAt.xy) + 0.02, n = 7.0 * exp2(floor(log2(r * 9.0 + 1.0))), an = atan(vAt.x, vAt.y) + (gd.r - 0.5) * 0.35, rib = abs(fract(an * n / 6.283) - 0.5) * 6.283 * r / n, arc = abs(fract(r * 21.0 + gd.g * 3.0) - 0.5) / 21.0, px = fwidth(r) * 0.8;
        float open = min(rib - 0.011, arc - 0.007); if (open > px * 0.5 && px < 0.02) discard; diffuseColor.rgb *= 0.55 + 0.8 * smoothstep(0.02, 0.0, rib);
      } else if (gm > 0.5) {
        float m = abs(fract((gd.r * 2.6 + gd.g * 1.4 + texture2D(uDetail, gq * 0.37).b) * 2.1) - 0.5) * 2.0; gH = smoothstep(0.12, 0.75, m) * 0.9; diffuseColor.rgb *= 0.38 + 0.85 * gH;
      } else { float dots = smoothstep(0.52, 0.7, gf.r); gH = dots * 0.4; diffuseColor.rgb *= 0.74 + 0.3 * gd.g + 0.4 * dots; }`,
    normal: /* glsl */ `if (gm < 1.5) { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), q1 = cross(sy, normal), q2 = cross(normal, sx); float det = dot(sx, q1); vec2 dh = vec2(dFdx(gH), dFdy(gH)) * 0.035 * smoothstep(16.0, 4.0, length(vViewPosition)); normal = normalize(abs(det) * normal - sign(det) * (dh.x * q1 + dh.y * q2)); }`,
    thin: 'vec3(0.35)',
    emissive: 'totalEmissiveRadiance += diffuseColor.rgb * (gl * uOwn * 1.5 + flu(-vViewPosition, normal) * (0.34 + 0.5 * gl));',
  });
}
const pale = (k: number): Rgb => [1 * k, 0.97 * k, 0.92 * k];
/** One of each, about a metre over all unless it says otherwise. White, for the instance to colour. */
export function growGeo(kind: GrowKind, seed: number): THREE.BufferGeometry {
  const k = new Sprig(), r = new Rng(seed * 31 + kind.length * 7 + kind.charCodeAt(0));
  switch (kind) {
    case 'brain': { const n = 18; k.sheet(n, 9, (i, j) => { const a = (i / n) * TAU, b = (j / 9) * 1.75, w = 1 + 0.08 * Math.sin(a * 3 + seed) + 0.05 * Math.sin(a * 5), s = Math.sin(b) * 0.5 * w; return { p: [Math.cos(a) * s, Math.cos(b) * 0.36 + 0.05, -Math.sin(a) * s], c: pale(0.8 + 0.2 * Math.cos(b)), glow: own('brain', 0.18) }; }); break; }
    case 'stag': {
      const go = (p: V3, d: V3, l: number, w: number, deep: number) => {
        const q = p.clone().addScaledVector(d, l * 0.5).addScaledVector(V(r.range(-1, 1), 0.3, r.range(-1, 1)), l * 0.12), e = p.clone().addScaledVector(d, l), tip = deep === 0;
        k.stem([p.toArray(), q.toArray(), e.toArray(), ...(tip ? [e.clone().addScaledVector(d, w * 1.2).toArray()] : [])], tip ? [w, w * 0.85, w * 0.6, 0.002] : [w, w * 0.9, w * 0.8], (f) => pale(tip ? 0.62 + 0.55 * f : 0.62), { n: 5, glow: (f) => own('plain', tip ? 0.12 + 0.55 * f * f : 0.1) });
        if (!deep) return; const n = r.int(2, 3); for (let i = 0; i < n; i++) go(e, d.clone().multiplyScalar(0.8).add(V(r.range(-1, 1), r.range(0.1, 0.7), r.range(-1, 1)).multiplyScalar(0.85)).normalize(), l * r.range(0.62, 0.9), w * 0.76, deep - 1);
      };
      for (let i = 0; i < 4; i++) { const a = i * 1.57 + r.range(-0.4, 0.4); go(V(Math.cos(a) * 0.05, -0.05, Math.sin(a) * 0.05), V(Math.cos(a) * 0.7, 0.9, Math.sin(a) * 0.7).normalize(), 0.27, 0.042, 2); } break; }
    case 'table': {
      k.stem([[0, -0.1, 0], [0.02, 0.12, 0], [0.04, 0.27, 0.02]], [0.12, 0.07, 0.16], () => pale(0.5), { n: 8, glow: () => own('plain', 0.05) });
      const n = 22, rim = (a: number) => 0.5 * (1 + 0.12 * Math.sin(a * 2 + seed) + 0.08 * Math.sin(a * 5 + seed * 2)); for (const [y, up] of [[0.33, 1], [0.27, -1]] as const) k.sheet(n, 6, (i, j) => { const a = (i / n) * TAU, f = j / 6, s = rim(a) * f; return { p: [Math.cos(a) * s + 0.04, y + 0.05 * f * f + (up > 0 ? 0.018 * Math.sin(a * 11 + f * 19) * f : 0.06 * f * f - 0.03 * (1 - f)), -up * Math.sin(a) * s], c: pale(up > 0 ? 0.6 + 0.5 * f ** 5 : 0.4), glow: own('plain', 0.1 + 0.35 * f ** 6) }; });
      for (let i = 0; i < 46; i++) { const a = r.range(0, TAU), f = Math.sqrt(r.next()) * 0.93, s = rim(a) * f; k.leaf([Math.cos(a) * s + 0.04, 0.33 + 0.05 * f * f, Math.sin(a) * s], [r.range(-0.3, 0.3), 1, r.range(-0.3, 0.3)], r.range(0.05, 0.09), 0.035, 0, pale(0.7), pale(1.15), { n: 1, glow: 0.3, base: 1, sway: 0 }); } break; }
    case 'fan': k.stem([[0, -0.08, 0], [0.01, 0.1, 0]], [0.035, 0.022], () => pale(0.5), { n: 6 }); k.sheet(14, 7, (i, j) => { const a = (i / 14 - 0.5) * 2.5, f = 0.06 + 0.94 * (j / 7), s = f * (0.86 + 0.13 * Math.sin(a * 4 + seed) + 0.07 * Math.sin(a * 9)); return { p: [Math.sin(a) * s, 0.04 + Math.cos(a) * s, 0.12 * Math.sin(a * 1.6 + f * 2) * f], c: pale(0.6 + 0.4 * f), glow: own('net', 0.2), sway: 0.07 * f * f }; }); break;
    case 'tube': for (let i = 0; i < 6; i++) { const a = i * 1.1 + seed, d = i ? r.range(0.12, 0.24) : 0, h = r.range(0.4, 1), w = r.range(0.055, 0.085), x = Math.cos(a) * d, z = Math.sin(a) * d, lx = Math.cos(a) * d * 0.6, lz = Math.sin(a) * d * 0.6; k.stem([[x * 0.6, -0.08, z * 0.6], [x, h * 0.4, z], [x + lx * 0.6, h * 0.86, z + lz * 0.6], [x + lx, h, z + lz], [x + lx, h - 0.015, z + lz], [x + lx * 0.7, h * 0.7, z + lz * 0.7]], [w * 0.7, w * 0.95, w * 1.1, w * 1.2, w * 0.85, w * 0.6], (f) => pale(f > 0.81 ? (f > 0.95 ? 0.05 : 0.35) : 0.65 + 0.4 * f), { n: 9, glow: (f) => own('plain', f > 0.5 && f < 0.7 ? 0.6 : 0.15), rough: 0.1, seed: i, sway: 0.012 }); } break;
    case 'vase': k.stem([[0, -0.06, 0], [0, 0.12, 0], [0, 0.45, 0], [0, 0.72, 0], [0, 0.8, 0], [0, 0.76, 0], [0, 0.4, 0], [0, 0.2, 0]], [0.16, 0.24, 0.33, 0.3, 0.27, 0.22, 0.22, 0.01], (f) => pale(f > 0.65 ? 0.16 : 0.55 + 0.4 * f), { n: 18, rough: 0.16, seed, glow: (f) => own('plain', f > 0.5 && f < 0.62 ? 0.4 : 0.1) }); break;
    case 'anemone': k.blob(0, 0.1, 0, 0.2, pale(0.5), { sq: [1, 0.8, 1], n: 12, glow: 0.05 }); for (let i = 0; i < 54; i++) { const q = i / 54, a = i * 2.39996, s = Math.sqrt(q) * 0.2, d: [number, number, number] = [Math.cos(a) * (0.25 + q), 1.15 - q * 0.75, Math.sin(a) * (0.25 + q)], l = Math.hypot(...d), L = r.range(0.24, 0.38), b: [number, number, number] = [Math.cos(a) * s, 0.24 - q * 0.08, Math.sin(a) * s], at = (f: number, dy = 0): [number, number, number] => [b[0] + (d[0] / l) * L * f, b[1] + (d[1] / l) * L * f + dy, b[2] + (d[2] / l) * L * f]; k.stem([b, at(0.5, -0.01), at(0.92, 0.01), at(1, 0.015)], [0.017, 0.014, 0.017, 0.004], (f) => pale(0.55 + 0.6 * f), { n: 4, sway: 0.09, glow: (f) => own('plain', f > 0.5 ? 0.85 : 0.1) }); } break;
    case 'whip': for (let i = 0; i < 5; i++) { const a = i * 1.3 + seed, h = r.range(1.1, 2.1); let x = Math.cos(a) * 0.04, z = Math.sin(a) * 0.04; const p: [number, number, number][] = []; for (let j = 0; j < 7; j++) { p.push([x, -0.08 + (h * j) / 6, z]); x += Math.cos(a + j * 0.8) * 0.07; z += Math.sin(a + j * 0.8) * 0.07; } k.stem(p, p.map((_, j) => 0.022 - j * 0.0018), (f) => pale(0.7 + 0.35 * f), { n: 5, sway: 0.3, glow: (f) => own('plain', 0.1 + 0.6 * f * f) }); } break;
    case 'plates': for (let i = 0; i < 5; i++) { const a0 = i * 2.3 + seed, y = 0.05 + i * 0.09, R = 0.5 - i * 0.05; k.sheet(10, 4, (u, w) => { const a = a0 + (u / 10 - 0.5) * 2.7, f = w / 4; return { p: [Math.cos(a) * R * f, y + 0.16 * f * f + 0.035 * Math.sin(a * 7 + i) * f, Math.sin(a) * R * f], c: pale(0.42 + 0.65 * f ** 3), glow: own('plain', 0.08 + 0.6 * f ** 6) }; }); } break;
    case 'finger': for (let i = 0; i < 9; i++) { const a = i * 2.39996, d = Math.sqrt(i / 9) * 0.26, h = r.range(0.3, 0.72) * (1 - d), x = Math.cos(a) * d, z = Math.sin(a) * d; k.stem([[x * 0.8, -0.08, z * 0.8], [x, h * 0.5, z], [x * 1.25, h * 0.9, z * 1.25], [x * 1.28, h, z * 1.28], [x * 1.28, h + 0.04, z * 1.28]], [0.06, 0.07, 0.08, 0.055, 0.002], (f) => pale(0.6 + 0.35 * f), { n: 7, rough: 0.12, seed: i, glow: (f) => own('plain', 0.1 + 0.25 * f) }); } break;
    case 'grass': for (let i = 0; i < 22; i++) { const a = r.range(0, TAU), d = Math.sqrt(r.next()) * 0.4, t = r.range(0, TAU); k.leaf([Math.cos(a) * d, -0.05, Math.sin(a) * d], [Math.cos(t) * 0.16, 1, Math.sin(t) * 0.16], r.range(0.4, 0.85), 0.045, 0.25, [0.5, 0.55, 0.4], [0.95, 1, 0.7], { n: 4, sway: 0.24, base: 0.7, glow: 0.04 }); } break;
    case 'kelp': { // Six metres of it, for the instance to stretch.
      const p: [number, number, number][] = Array.from({ length: 11 }, (_, i) => [0.12 * Math.sin(i * 0.8 + seed), i * 0.6, 0.12 * Math.cos(i * 0.7)]); k.stem(p, p.map((_, i) => 0.03 - i * 0.0018), () => pale(0.6), { n: 5, sway: 0.95 });
      for (let i = 1; i < 34; i++) { const f = i / 34, y = f * 6, j = Math.min(9, Math.floor(y / 0.6)), q = p[j]!, a = i * 2.39996, S = 0.95 * f * f; k.blob(q[0] + Math.cos(a) * 0.05, y, q[2] + Math.sin(a) * 0.05, 0.035, pale(0.9), { n: 5, sway: S }); leafy(k, [q[0] + Math.cos(a) * 0.06, y, q[2] + Math.sin(a) * 0.06], a, r.range(0.55, 0.95) * (1.1 - 0.4 * f), S); } break; }
  }
  return k.build();
}
/** A blade of kelp: all of it moves with the stem it hangs from, and a little more besides. */
function leafy(k: Sprig, a: readonly [number, number, number], yaw: number, len: number, sway: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw); k.sheet(2, 5, (i, j) => { const f = j / 5, w = (i - 1) * 0.075 * Math.sin(Math.PI * Math.min(1, 0.12 + f * 0.9)) * (1 + 0.25 * Math.sin(f * 17)), u = f * len; return { p: [a[0] + c * u - s * w, a[1] + 0.2 * f - 0.55 * f * f + 0.025 * Math.sin(f * 13 + yaw) * (i - 1), a[2] + s * u + c * w], c: pale(0.6 + 0.5 * f), sway: sway + 0.1 * f * f, glow: 0.03 }; });
}

export interface Sown { kind: GrowKind; at: Spot; /** Straight out of whatever it grows on. */ n: Spot; s: number; c: Rgb; yaw: number; tall?: number }
/** Everything that grows, an instanced mesh for each sort. */
export class Growth {
  private bin: { dispose(): void }[] = []; readonly meshes: THREE.InstancedMesh[] = [];
  constructor(parent: THREE.Object3D, readonly mat: THREE.Material, list: readonly Sown[], seed: number) {
    const by = new Map<string, Sown[]>(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), n = V(), col = new THREE.Color();
    list.forEach((s, i) => { const key = `${s.kind}${s.kind === 'grass' || s.kind === 'kelp' ? 0 : i & 1}`; (by.get(key) ?? by.set(key, []).get(key)!).push(s); });
    for (const [key, l] of by) {
      const g = growGeo(l[0]!.kind, seed % 7 + Number(key.at(-1)) * 3), im = new THREE.InstancedMesh(g, mat, l.length);
      l.forEach((s, i) => { q.setFromUnitVectors(UP, n.set(s.n.x, s.n.y, s.n.z).normalize()).multiply(q2.setFromAxisAngle(UP, s.yaw)); im.setMatrixAt(i, m.compose(V(s.at.x, s.at.y, s.at.z), q, V(s.s, s.s * (s.tall ?? 1), s.s))); im.setColorAt(i, col.setRGB(...s.c)); });
      im.receiveShadow = true; im.castShadow = l[0]!.kind === 'table' || l[0]!.kind === 'kelp'; im.computeBoundingSphere(); parent.add(im); this.meshes.push(im); this.bin.push(g, im);
    }
  }
  set visible(v: boolean) { for (const m of this.meshes) m.visible = v; }
  dispose() { for (const b of this.bin) b.dispose(); for (const m of this.meshes) m.removeFromParent(); }
}
const SIZES: Record<GrowKind, readonly [number, number]> = { brain: [0.6, 2.1], stag: [0.8, 1.7], table: [1.2, 2.9], fan: [0.7, 1.9], tube: [0.6, 1.4], vase: [0.6, 1.5], anemone: [0.55, 1.2], whip: [0.6, 1.2], plates: [0.8, 2], finger: [0.6, 1.3], grass: [0.7, 1.2], kelp: [1, 1] };
/** What would settle here, going by how the rock lies, and how big it would be. */
export function settle(r: Rng, L: SeaLook, at: Spot, n: Spot, small = 1): Sown {
  const up = n.y, pool: readonly GrowKind[] = up > 0.72 ? ['stag', 'brain', 'table', 'anemone', 'finger', 'plates', 'vase'] : up > 0.1 ? ['fan', 'brain', 'plates', 'tube', 'finger', 'whip'] : ['fan', 'whip', 'tube', 'plates'];
  // Neighbours mostly take after each other.
  const q = r.chance(0.7) ? new Rng(Math.floor(at.x / 3.2) * 73 + Math.floor(at.y / 3) * 911 + Math.floor(at.z / 3.2) * 5077) : r, kind = q.weighted(pool.map((k): [GrowKind, number] => [k, L.most.includes(k) ? 3 : 1])), [a, b] = SIZES[kind], lean = up > 0.1 ? 0.55 : 0.15, c = q.pick(L.live), v = r.range(0.7, 1.15);
  return { kind, at: { x: at.x - n.x * 0.05, y: at.y - n.y * 0.05, z: at.z - n.z * 0.05 }, n: kind === 'fan' || kind === 'whip' || kind === 'tube' ? { x: n.x, y: n.y + lean + 0.3, z: n.z } : { x: n.x, y: n.y + lean * 0.5, z: n.z }, s: (a + (b - a) * r.next() ** 1.7) * small, c: [c[0] * v, c[1] * v, c[2] * v], yaw: r.range(0, TAU) };
}
/** Drops lines on a rock from all round and says where they landed. */
export function strew(k: Pick<Rock, 'd' | 'x0' | 'x1' | 'y0' | 'y1' | 'z0' | 'z1'>, r: Rng, n: number, low = -1e9): { at: Spot; n: Spot }[] {
  const out: { at: Spot; n: Spot }[] = [], cx = (k.x0 + k.x1) / 2, cz = (k.z0 + k.z1) / 2;
  for (let i = 0; i < n; i++) {
    const top = r.chance(0.55), a = r.range(0, TAU); let x: number, y: number, z: number, dx: number, dy: number, dz: number;
    if (top) { x = r.range(k.x0, k.x1); z = r.range(k.z0, k.z1); y = k.y1; dx = r.range(-0.3, 0.3); dz = r.range(-0.3, 0.3); dy = -1; } else { x = Math.cos(a) * (k.x1 - k.x0) * 0.75 + cx; z = Math.sin(a) * (k.z1 - k.z0) * 0.75 + cz; y = r.range(k.y0, k.y1); const tx = r.range(k.x0, k.x1) - x, tz = r.range(k.z0, k.z1) - z; dx = tx; dz = tz; dy = r.range(-0.3, 0.3) * Math.hypot(tx, tz); }
    const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l; let hit = false;
    for (let j = 0, t = 0; j < 60 && t < 60; j++) { const d = k.d(x, y, z); if (d < 0.03) { hit = true; break; } x += dx * d; y += dy * d; z += dz * d; t += d; }
    if (!hit || y < low) continue; const e = 0.12, gx = k.d(x + e, y, z) - k.d(x - e, y, z), gy = k.d(x, y + e, z) - k.d(x, y - e, z), gz = k.d(x, y, z + e) - k.d(x, y, z - e), m = Math.hypot(gx, gy, gz) || 1; out.push({ at: { x, y, z }, n: { x: gx / m, y: gy / m, z: gz / m } });
  }
  return out;
}

// ---- Shells

/** One half of a clam, hinged at the back (z 0) and open to the front, a metre and a bit across. `top` is the lid. */
export function shellGeo(top: boolean, lip: Rgb, inside: Rgb): THREE.BufferGeometry {
  const k = new Sprig(), n = 84, m = 8, s = top ? 1 : -1, fold = (a: number) => Math.cos(a * 9) * (0.45 + 0.55 * smoothstep(-1, 0.4, Math.sin(a))), prof = (a: number) => 0.66 * (1 + 0.045 * fold(a)), wave = (a: number) => 0.062 * fold(a);
  for (const inner of [0, 1]) k.sheet(n, m, (i, j) => { const f = j / m, a = (i / n) * TAU, R = prof(a) * Math.sin((f * Math.PI) / 2) * (inner ? 0.96 : 1), dome = 0.4 * Math.cos((f * Math.PI) / 2) * (inner ? 0.86 : 1), rid = 0.05 * fold(a) * f, b = 0.5 + 0.5 * Math.sin(f * 26) ** 2, c = inner ? 0.45 + 0.55 * f : b * 0.75; return { p: [Math.cos(a) * R * (inner ? s : -s), s * (dome + rid) + wave(a) * f * f, 0.6 + Math.sin(a) * R * 0.9], c: inner ? [inside[0] * c, inside[1] * c, inside[2] * c] : [0.42 * c, 0.37 * c, 0.28 * c], glow: 0 }; });
  // The soft part, which is the part with the colours, and the opinions.
  k.sheet(n, 4, (i, j) => { const a = (i / n) * TAU, u = j / 4, f = 0.66 + 0.33 * u, R = prof(a) * f, q = 0.5 + 0.5 * Math.sin(a * 27 + j * 2.2), e = u > 0.9 ? 1.5 : 0.3 + 0.75 * q; return { p: [Math.cos(a) * R * s, s * (0.05 + 0.05 * Math.sin(u * 3.14)) + wave(a) * f * f + 0.012 * Math.sin(a * 31), 0.6 + Math.sin(a) * R * 0.9], c: [lip[0] * e, lip[1] * e, lip[2] * e], glow: 0.35 * q, sway: 0.008 * u }; });
  return k.build();
}
