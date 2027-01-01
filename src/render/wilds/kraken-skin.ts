import * as THREE from 'three';
import { TAU } from '../../core/math';
import { Rng } from '../../core/rng';
import { patchLit, type LitUniforms } from '../lit';

/**
 * Skin that changes its mind, and the light it lives in. Every arm and strand is a row of points in a small texture: the card draws the tube through
 * them, so a hundred kilometres of animal is two draws. What is lit in the nest, and by what, is worked out here once for the wrecks as well.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Light in the nest, shared by everything in it. All places are metres from its middle, along the axes of the system. */
export const gloomUniforms = (vol: THREE.Texture) => ({
  uVol: { value: vol }, uT: { value: 0 }, uCamN: { value: V() }, uSunN: { value: V(0, 1, 0) },
  /** How closely it is wound, 0 to 1. */ uWound: { value: 1 }, /** Light from the warm thing in the middle. */ uWarm: { value: new THREE.Color(3.2, 1.15, 0.3) }, /** Light from nowhere in particular. */ uDim: { value: new THREE.Color(0.75, 0.85, 1.6) },
  /** The ship's own lamps: where, which way, how strong. */ uBeamP: { value: V() }, uBeamD: { value: V(0, 0, 1) }, uBeamK: { value: 0 },
  /** Something going off: where and how far it reaches, and its colour. */ uFlashP: { value: new THREE.Vector4(0, 0, 0, 1) }, uFlashC: { value: new THREE.Color(0, 0, 0) },
  /** Gladness going outward: how far it has got, how strong. */ uWave: { value: new THREE.Vector2(-1, 0) },
  /** A beat of the heart, as light running in: how far out it is, how strong. */ uThrob: { value: new THREE.Vector2(-1, 0) },
});
export type Gloom = ReturnType<typeof gloomUniforms>;
export const NEST_GLSL = /* glsl */ `
  uniform highp sampler3D uVol; uniform float uT, uWound, uBeamK; uniform vec3 uCamN, uSunN, uWarm, uDim, uBeamP, uBeamD, uFlashC; uniform vec4 uFlashP; uniform vec2 uWave, uThrob;
  const float NR = 19500.0;
  /** How much sun gets to a place: through so much nest, and more where there are gaps. */
  float nestSun(vec3 p) {
    float b = dot(p, uSunN), d = b * b - dot(p, p) + NR * NR; if (d <= 0.0) return 1.0; float s = sqrt(d), t1 = -b + s, t0 = max(-b - s, 0.0); if (t1 <= 0.0) return 1.0;
    vec3 q = p - uSunN * b; float gap = texture(uVol, q / 21000.0 + 0.31).b * 0.65 + texture(uVol, q / 7600.0).b * 0.35;
    return mix(1.0, exp(-(t1 - t0) / 6200.0) * 0.8 + 0.62 * smoothstep(0.53, 0.63, gap) * exp(-(t1 - t0) / 26000.0), uWound);
  }
  // Coral, violet, aqua, gold, and round again.
  vec3 glad(float x) { return vec3(0.62, 0.5, 0.6) + vec3(0.38, 0.32, 0.36) * cos(6.2832 * (x + vec3(0.0, 0.3, 0.62))); }`;
/** Makes any lit material one that belongs in the nest. `inst` for instanced meshes. */
export function belong<T extends THREE.MeshStandardMaterial>(m: T, g: Gloom, inst = false): T {
  const was = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (s, r) => {
    was(s, r); Object.assign(s.uniforms, g);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vNP; uniform vec3 uCamN;').replace('#include <project_vertex>', `vNP = (modelMatrix * ${inst ? 'instanceMatrix * ' : ''}vec4(transformed, 1.0)).xyz + uCamN;\n#include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('vec3 sunAt(vec3 vp) {', `varying vec3 vNP;\n${NEST_GLSL}\nvec3 sunOut(vec3 vp);\nvec3 sunAt(vec3 vp) { return sunOut(vp) * nestSun(vNP); }\nvec3 sunOut(vec3 vp) {`)
      .replace('vec3 skyAt(vec3 vp, vec3 n) {', /* glsl */ `vec3 skyOut(vec3 vp, vec3 n);
      vec3 skyAt(vec3 vp, vec3 n) {
        vec3 w = (vec4(n, 0.0) * viewMatrix).xyz, p = vNP, c; float r = max(length(p), 1.0);
        c = uDim * uWound * smoothstep(25000.0, 15000.0, r) * (0.75 + 0.35 * w.y) + uWarm * (0.42 + 0.58 * dot(w, -p / r)) * smoothstep(300.0, 700.0, r + 200.0) / (1.0 + r * r / 9.0e6);
        vec3 d = p - uBeamP; float l = max(length(d), 1.0); d /= l; c += vec3(1.0, 0.95, 0.86) * uBeamK * smoothstep(0.86, 0.985, dot(d, uBeamD)) * max(-dot(d, w), 0.0) / (1.0 + l * l / 2.6e5) * smoothstep(20.0, 90.0, l);
        d = p - uFlashP.xyz; l = max(length(d), 1.0); c += uFlashC * (0.35 + 0.65 * max(-dot(d / l, w), 0.0)) / (1.0 + l * l / (uFlashP.w * uFlashP.w));
        { float tg = (r - uThrob.x) / 1800.0; c += vec3(1.0, 0.34, 0.1) * uThrob.y * exp(-tg * tg) * 1.1; }
        float g = (r - uWave.x) / 1300.0; c += glad(r / 9000.0) * uWave.y * exp(-g * g) * 4.0;
        return skyOut(vp, n) + c;
      }
      vec3 skyOut(vec3 vp, vec3 n) {`);
  };
  m.customProgramCacheKey = () => `${key()}-nest${inst ? 'i' : ''}`; return m;
}

/** The skin itself. `b` is a place on the body, metres; `s` how far along it; `under` 1 on the belly to -1 on the back; `mood` angry, pale, glad, struck; `lit` a blow about to fall. */
export const CUTTLE = /* glsl */ `
  vec3 sBase, sGlow; float sH, sRough;
  uniform vec3 uNerve; uniform float uNerveK, uInward, uDull, uGlad;
  void cuttle(vec3 b, float s, float under, vec4 mood, float lit, float seed, float big) {
    vec4 n0 = texture(uVol, b / (780.0 * big) + seed), n1 = texture(uVol, b / (210.0 * big) + seed * 1.7), n2 = texture(uVol, b / (52.0 * big)); float n3 = texture(uVol, b / (11.0 * big)).g;
    float patchy = smoothstep(0.36, 0.64, n0.r * 0.6 + n1.r * 0.4), wob = sin(uT * 0.8 + n0.b * 18.0), spot = smoothstep(0.5, 0.6, n1.g * 0.45 + n2.r * 0.55 + 0.045 * wob), belly = smoothstep(0.1, 0.75, under);
    vec3 c = mix(vec3(0.045, 0.022, 0.06), vec3(0.27, 0.075, 0.125), patchy); c = mix(c, vec3(0.03, 0.02, 0.05), spot * 0.75);
    // Slow bands when it is easy in its mind, quick hard ones when it is not.
    float z = sin(s / (120.0 * big) - uT * (0.5 + 4.5 * mood.x) + n0.g * 9.0 + n1.b * 2.0), band = smoothstep(-0.1, 0.35, z);
    c = mix(c, c * 1.9 + vec3(0.03, 0.015, 0.03), band * 0.45 * (1.0 - spot));
    c = mix(c, vec3(0.045, 0.043, 0.05) * (0.5 + 1.1 * n1.r), uDull);
    vec3 rage = mix(vec3(0.03, 0.004, 0.012), vec3(0.72, 0.035, 0.022), band * (0.5 + 0.5 * n1.r) + 0.12); c = mix(c, rage, mood.x);
    c = mix(c, vec3(0.5, 0.27, 0.28) * (0.8 + 0.4 * n1.r), belly * 0.7 * (1.0 - 0.4 * mood.x));
    c = mix(c, vec3(0.62, 0.58, 0.63) * (0.75 + 0.35 * n1.r) * (1.0 - 0.35 * spot), mood.y);
    vec3 g = glad(length(vNP) / 22000.0 + s / (90000.0 * big) - uT * 0.05 + n0.r * 0.22 + seed * 0.08); c = mix(c, g * vec3(0.6, 0.5, 0.5) * (0.35 + 0.65 * patchy), mood.z * 0.8);
    c = mix(c, vec3(0.95, 0.9, 0.85), clamp(mood.w, 0.0, 1.0) * 0.75 * band);
    // Nerves under it, with light going down them.
    float vein = 1.0 - smoothstep(0.0, 0.022, abs(n0.b * 0.62 + n1.b * 0.38 - 0.5)), fine = 1.0 - smoothstep(0.0, 0.02, abs(n1.g * 0.6 + n2.b * 0.4 - 0.5)), k = fract(s / (7000.0 * big) + uT * 0.11 * uInward + seed), run = exp(-9.0 * k) + exp(-60.0 * (1.0 - k));
    vec3 hot = mix(uNerve, vec3(1.0, 0.09, 0.04), mood.x); hot = mix(hot, g * 1.4, mood.z); hot = mix(hot, vec3(0.5, 0.6, 0.8), mood.y * 0.8);
    sGlow = hot * (vein * (0.05 + 2.1 * run) + fine * (0.02 + 0.3 * run)) * uNerveK * (1.0 - 0.75 * mood.y) * (1.0 + 1.5 * mood.x);
    sGlow += vec3(1.0, 0.05, 0.02) * mood.x * band * 0.5 * (1.0 - spot) + g * mood.z * uGlad * (0.4 + 0.45 * band) * (1.0 - 0.5 * spot);
    // Just before a blow the light runs out to the end of it, and goes white.
    float rush = smoothstep(0.35, 1.0, sin(s / (210.0 * big) - uT * 21.0)); sGlow += mix(vec3(1.0, 0.24, 0.08), vec3(1.0, 0.8, 0.6), lit) * lit * (0.1 + 1.7 * rush) * (0.4 + 0.6 * patchy);
    sGlow += vec3(1.0, 0.75, 0.6) * mood.w * (0.06 + 0.8 * band * (1.0 - spot) * patchy);
    { float tg = (length(vNP) - uThrob.x) / 1500.0, tk = uThrob.y * exp(-tg * tg); sGlow += mix(vec3(1.0, 0.3, 0.07), vec3(1.0, 0.07, 0.05), mood.x) * tk * uNerveK * (1.0 - 0.8 * mood.y) * (0.12 + 0.5 * band + 1.3 * vein); }
    float gw = (length(vNP) - uWave.x) / 1700.0; sGlow += glad(length(vNP) / 7000.0) * uWave.y * exp(-gw * gw) * 2.4;
    sBase = c * (0.72 + 0.5 * n2.r) * (0.85 + 0.3 * n3); sH = (n1.r * 9.0 + n2.r * 3.4 - spot * 2.4) * big + n3 * 0.5; sRough = 0.34 + 0.22 * n2.g + 0.12 * spot;
  }`;
/** Lumps in the light from a height worked out per dot. */
export const BUMP = /* glsl */ `{
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1), hx = dFdx(sH), hy = dFdy(sH), lim = length(px) + length(py);
  vec3 grad = sign(det) * (clamp(hx, -lim, lim) * r1 + clamp(hy, -lim, lim) * r2), nn = abs(det) * normal - grad * 0.85; if (dot(nn, nn) > 1e-12) normal = normalize(nn); }`;

const SPINE = /* glsl */ `
  uniform highp sampler2D uSpine; uniform float uN, uThin, uBreath, uClear; attribute vec2 aI;
  vec3 gP, gNo, gT, gS, gUp; float gR, gAlong; vec4 gMood; float gLit, gFat;
  void spine(float u) {
    int row = int(aI.x) * 3; float f = clamp(u, 0.0, 1.0) * (uN - 1.0), i = min(floor(f), uN - 2.0), t = f - i; int a = int(i), z = int(uN) - 1;
    vec4 p0 = texelFetch(uSpine, ivec2(max(a - 1, 0), row), 0), p1 = texelFetch(uSpine, ivec2(a, row), 0), p2 = texelFetch(uSpine, ivec2(a + 1, row), 0), p3 = texelFetch(uSpine, ivec2(min(a + 2, z), row), 0);
    vec4 ua = texelFetch(uSpine, ivec2(a, row + 1), 0), ub = texelFetch(uSpine, ivec2(a + 1, row + 1), 0), m1 = (p2 - p0) * 0.5, m2 = (p3 - p1) * 0.5; float t2 = t * t, t3 = t2 * t;
    vec4 q = (2.0 * t3 - 3.0 * t2 + 1.0) * p1 + (t3 - 2.0 * t2 + t) * m1 + (3.0 * t2 - 2.0 * t3) * p2 + (t3 - t2) * m2;
    vec3 T = (6.0 * t2 - 6.0 * t) * (p1.xyz - p2.xyz) + (3.0 * t2 - 4.0 * t + 1.0) * m1.xyz + (3.0 * t2 - 2.0 * t) * m2.xyz; if (dot(T, T) < 1e-6) T = p2.xyz - p1.xyz + vec3(0.0, 0.0, 1e-3); gT = normalize(T);
    gUp = mix(ua.xyz, ub.xyz, t); gS = cross(gT, gUp); if (dot(gS, gS) < 1e-6) gS = vec3(1.0, 0.0, 0.0); gS = normalize(gS); gUp = cross(gS, gT); gP = q.xyz; gAlong = mix(ua.w, ub.w, t);
    gR = max(mix(p1.w, p2.w, t), 0.0) * uThin * (1.0 + uBreath * sin(uT * 0.7 + aI.y * 40.0 - gAlong / 1500.0)); if (uClear > 1.0) gR *= smoothstep(0.55, 1.0, distance(gP, uCamN) / uClear); gMood = texelFetch(uSpine, ivec2(0, row + 2), 0); { vec4 m = texelFetch(uSpine, ivec2(1, row + 2), 0); gLit = m.x; gFat = max(m.y, 1.0); }
  }`;
const VARY = 'varying vec3 vB; varying vec4 vMood; varying vec4 vS; varying float vFat;';
const SKIN_FRAG = `${VARY}\n${CUTTLE}`;

export interface SkinLook { nerve: readonly [number, number, number]; nerveK: number; /** 1 if the light runs in to the root, -1 if out. */ inward?: number; breath?: number; /** 1 where it is still trying to pass for cable. */ dull?: number; /** How brightly it is glad. */ glad?: number }
/** So many arms of `nodes` points each. Write the points with `set`, and `send` when they have changed. */
export class Arms {
  readonly data: Float32Array; readonly tex: THREE.DataTexture; readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>; readonly cups: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial> | null = null;
  readonly u: Record<string, THREE.IUniform>; private each: number; private made: { dispose(): void }[] = [];
  constructor(lit: LitUniforms, gloom: Gloom, readonly n: number, readonly nodes: number, rings: number, sides: number, look: SkinLook, cups = 0, seed = 1) {
    this.each = cups;
    this.data = new Float32Array(nodes * n * 3 * 4); this.tex = new THREE.DataTexture(this.data, nodes, n * 3, THREE.RGBAFormat, THREE.FloatType); this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.needsUpdate = true;
    this.u = { ...gloom, uSpine: { value: this.tex }, uN: { value: nodes }, uThin: { value: 1 }, /** Nothing of it is drawn this near the eye, metres: for a clear view. */ uClear: { value: 0 }, uBreath: { value: look.breath ?? 0.04 }, uNerve: { value: new THREE.Color(...look.nerve) }, uNerveK: { value: look.nerveK }, uInward: { value: look.inward ?? 1 }, uDull: { value: look.dull ?? 0 }, uGlad: { value: look.glad ?? 1 } };
    const rng = new Rng(seed), own = new Float32Array(n * 2); for (let i = 0; i < n; i++) own.set([i, rng.next()], i * 2);
    const g = new THREE.InstancedBufferGeometry(), P: number[] = [], I: number[] = []; for (let j = 0; j <= rings; j++) for (let i = 0; i <= sides; i++) P.push((i / sides) * TAU, j / rings, 0);
    for (let j = 0; j < rings; j++) for (let i = 0; i < sides; i++) { const a = j * (sides + 1) + i, b = a + sides + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length), 3)); g.setIndex(I); g.setAttribute('aI', new THREE.InstancedBufferAttribute(own, 2)); g.instanceCount = n;
    const mat = (cup: boolean) => belong(patchLit(new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0 }), lit, {
      key: `kraken-${cup ? 'cup' : 'arm'}`, uniforms: this.u, vertPars: `uniform float uT; ${cup ? 'attribute vec2 aC;' : ''} ${SPINE}\n${VARY}`,
      vertNormal: cup ? /* glsl */ `
        spine(aC.x); { float a = -1.5708 + aC.y * 0.5, R = gR * 0.94, z = gR * 0.36 * smoothstep(1.0, 0.86, aC.x); vec3 o = gS * cos(a) + gUp * sin(a), w = cross(gT, o); mat3 m = mat3(w, o, gT); gNo = m * normal; gP += o * R + m * position * z; vB = position; vS = vec4(gAlong, 1.0, aI.y, length(position.xz)); vMood = gMood; vFat = gFat; objectNormal = gNo; }`
        : /* glsl */ `
        spine(position.y); { float a = position.x, c = cos(a), s = sin(a); s = s < 0.0 ? s * 0.8 : s; vec3 o = gS * c + gUp * s; gNo = normalize(gS * c * 0.9 + gUp * s); gP += o * gR; vB = vec3(c * gR * 0.8, s * gR * 0.8, gAlong); vS = vec4(gAlong, -sin(a), aI.y, gLit); vMood = gMood; vFat = gFat; objectNormal = gNo; }`,
      vertBegin: 'transformed = gP;', fragPars: SKIN_FRAG,
      color: cup ? /* glsl */ `{ float r = vS.w; sGlow = vec3(0.0); sH = 0.0; sRough = 0.3; vec3 pale = mix(vec3(0.72, 0.42, 0.4), vec3(0.75, 0.7, 0.74), vMood.y); pale = mix(pale, vec3(0.8, 0.16, 0.1), vMood.x * 0.6); diffuseColor.rgb = mix(vec3(0.09, 0.02, 0.04), pale, smoothstep(0.3, 0.75, r)); sGlow = mix(uNerve, vec3(1.0, 0.1, 0.05), vMood.x) * smoothstep(0.5, 0.1, r) * (0.05 + 0.5 * vMood.x + 0.6 * vMood.z) * (1.0 - vMood.y) * uNerveK; }`
        : 'cuttle(vB * vFat, vS.x * vFat, vS.y, vMood, vS.w, vS.z, 1.0); sH /= vFat; diffuseColor.rgb = sBase;',
      rough: 'roughnessFactor = sRough;', normal: cup ? '' : BUMP, emissive: 'totalEmissiveRadiance += sGlow;',
    }), gloom);
    this.mesh = new THREE.Mesh(g, mat(false)); this.mesh.frustumCulled = false; this.made.push(g, this.mesh.material, this.tex);
    if (cups) {
      const c = new THREE.InstancedBufferGeometry(), l = new THREE.LatheGeometry([[0.001, 0.02], [0.5, 0.06], [0.78, 0.48], [1, 0.36], [0.94, -0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 8); c.setIndex(l.index); c.setAttribute('position', l.getAttribute('position')); c.setAttribute('normal', l.getAttribute('normal'));
      const ai = new Float32Array(n * cups * 2), ac = new Float32Array(n * cups * 2); for (let i = 0; i < n; i++) for (let k = 0; k < cups; k++) { const o = (i * cups + k) * 2, u = 0.07 + 0.91 * ((k >> 1) + (k & 1) * 0.5) / (cups / 2); ai.set([i, own[i * 2 + 1]!], o); ac.set([u, k & 1 ? 1 : -1], o); }
      c.setAttribute('aI', new THREE.InstancedBufferAttribute(ai, 2)); c.setAttribute('aC', new THREE.InstancedBufferAttribute(ac, 2)); c.instanceCount = n * cups; const m = mat(true); m.side = THREE.DoubleSide; this.cups = new THREE.Mesh(c, m); this.cups.frustumCulled = false; this.made.push(c, m); l.dispose();
    }
  }
  /** Only the first so many of them, and suckers on only so many of those. */
  show(n: number, cups: number) { this.mesh.geometry.instanceCount = n; if (this.cups) { this.cups.geometry.instanceCount = Math.min(n, cups) * this.each; this.cups.visible = cups > 0; } }
  /** One point: where, how thick, which way its back is, and how far along. */
  set(i: number, j: number, x: number, y: number, z: number, r: number, ux: number, uy: number, uz: number, along: number) { const o = (i * 3 * this.nodes + j) * 4, q = o + this.nodes * 4, D = this.data; D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = r; D[q] = ux; D[q + 1] = uy; D[q + 2] = uz; D[q + 3] = along; }
  mood(i: number, anger: number, pale: number, glad: number, hurt: number, lit: number, /** How much finer the pattern is than on the big ones. */ fat = 1) { const o = (i * 3 + 2) * this.nodes * 4, D = this.data; D[o] = anger; D[o + 1] = pale; D[o + 2] = glad; D[o + 3] = hurt; D[o + 4] = lit; D[o + 5] = fat; }
  send() { this.tex.needsUpdate = true; }
  dispose() { for (const m of this.made) m.dispose(); }
}
