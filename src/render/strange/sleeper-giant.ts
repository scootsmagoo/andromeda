import * as THREE from 'three';
import { TAU, smoothstep } from '../../core/math';
import { Rng } from '../../core/rng';
import { makeLit, patchLit, type LitUniforms } from '../lit';
import { DEPTH_GLSL } from '../shaders/common';
import { BROWS, LASHES, LIE, MOON, SPAN, lay, type Shape } from './sleeper-shape';

/**
 * The Sleeper as drawn: skin that is a face from ten kilometres and a country from five hundred metres, hair like a delta at night,
 * a blanket with the sky woven into it, breath. The same thing is what the ship flies round and what stands over the pilgrims' camp.
 */
type V3 = THREE.Vector3;
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Seconds a breath takes, in and out. */
export const BREATH = 30;
/** 0 empty to 1 full, and which way it is going: 1 in, -1 out. In is quicker than out, and there is a wait at the bottom. */
export const breath = (t: number) => { const u = (((t / BREATH) % 1) + 1) % 1; return u < 0.38 ? { full: smoothstep(0, 0.38, u), way: 1, u } : { full: 1 - smoothstep(0.42, 0.88, u), way: u < 0.42 || u > 0.88 ? 0 : -1, u }; };

const PARS = /* glsl */ `
  varying vec3 vO, vON; varying vec2 vShade; uniform sampler2D uDetail; uniform float uSpan, uT, uFar; float gLit = 1.0, gSky = 1.0; vec3 gBump = vec3(0.0), gGlow = vec3(0.0); float gRough = 0.8;
  vec3 skyZ(vec3 p, vec3 n) { return skyAt(p, n) * gSky; } vec3 sunZ(vec3 p) { return sunAt(p) * gLit; }
  #define skyAt skyZ
  #define sunAt sunZ
  vec3 triW(vec3 n) { vec3 w = abs(n); w *= w; w *= w; return w / max(w.x + w.y + w.z, 0.001); }
  vec4 tri(vec3 m, float s, vec3 w) { return texture2D(uDetail, m.yz / s) * w.x + texture2D(uDetail, m.xz / s + 0.37) * w.y + texture2D(uDetail, m.xy / s + 0.71) * w.z; }
  vec3 lean(vec3 m, float s, vec3 w) { vec4 a = texture2D(uDetail, m.yz / s), b = texture2D(uDetail, m.xz / s + 0.37), c = texture2D(uDetail, m.xy / s + 0.71); return vec3(0.0, a.gb - 0.5) * w.x + vec3(b.g - 0.5, 0.0, b.b - 0.5) * w.y + vec3(c.gb - 0.5, 0.0) * w.z; }
  float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`;
const NORMAL = 'normal = normalize(mat3(vNM) * normalize(normalize(vON) - gBump));';
const VPARS = 'attribute vec2 aShade; varying vec3 vO, vON; varying vec2 vShade; varying mat3 vNM; uniform float uBreath, uT;';

interface Host { lit: LitUniforms; detail: THREE.Texture; depth: Record<string, THREE.IUniform>; /** Somebody is stood in the camp, which has lamps of its own. */ camped?: boolean }
export class Giant {
  /** Metres. Both have the middle of the head at 0. */
  readonly root = new THREE.Group(); readonly fx = new THREE.Group();
  /** 0 asleep to 1 awake; how far the lids are down; a smile; how warm the night light is; how far the blanket has been pulled up; a frown gone. */
  open = 0; jaw = 0; warm = 0; tuck = 0; ease = 0;
  readonly look = v(0, 0, -1);
  private u = { uT: { value: 0 }, uBreath: { value: 0 }, uSpan: { value: SPAN }, uOpen: { value: 0 }, uJaw: { value: 0 }, uRoll: { value: new THREE.Vector4() }, uEye0: { value: v() }, uEye1: { value: v() }, uLook0: { value: v(0, 0, -1) }, uLook1: { value: v(0, 0, -1) }, uWarm: { value: 0 }, uTuck: { value: 0 }, uFlow: { value: 0 }, uOut: { value: 0 }, uFar: { value: 1 } };
  private bin: { dispose(): void }[] = [];
  private roam = v(); private roamTo = v(); private next = 0; private blink = 0; private nextBlink = 4;
  /** `small` is how big it is drawn: 1 is life size. A small one has no breath to be seen, and no cloud under it. */
  constructor(readonly S: Shape, private h: Host, small = 1) {
    this.u.uFar.value = 1 / small; const u = this.u, det = { uDetail: { value: h.detail } }, un = { ...u, ...det };
    const mat = (key: string, o: { vp?: string; vb?: string; fp?: string; color: string; vn?: string }, side: THREE.Side = THREE.FrontSide) => {
      const m = patchLit(new THREE.MeshStandardMaterial({ side, roughness: 0.8 }), h.lit, { key: `sleeper-${key}`, uniforms: un, vertPars: `${VPARS} ${o.vp ?? ''}`, vertNormal: o.vn ?? '', vertBegin: `vO = position; vON = objectNormal; vShade = aShade; vNM = normalMatrix; ${o.vb ?? ''}`, fragPars: `${PARS} varying mat3 vNM; ${o.fp ?? ''}`, color: `{ gLit = vShade.x; gSky = 0.1 + 0.9 * vShade.y * vShade.y; ${o.color} }`, normal: NORMAL, rough: 'roughnessFactor = gRough;', emissive: 'totalEmissiveRadiance += gGlow;' });
      this.bin.push(m); return m;
    };
    const add = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.scale.setScalar(SPAN); o.frustumCulled = false; this.root.add(o); return o; };
    // Skin: pores are craters, creases are valleys, down is a wood, and freckles hold water.
    const SKIN = /* glsl */ `
      vec3 m = vO * uSpan, n = normalize(vON), w = triW(n); float d = (length(vViewPosition) * uFar), f0 = 1.0 - smoothstep(300.0, 1600.0, d), f1 = 1.0 - smoothstep(1500.0, 6000.0, d), f2 = 1.0 - smoothstep(6000.0, 30000.0, d);
      vec4 t0 = tri(m, 61.0, w), t1 = tri(m, 390.0, w), t2 = tri(m, 2300.0, w), t3 = tri(m, 9000.0, w);
      float pore = smoothstep(0.26, 0.05, t1.a) * f1, grain = t1.r - 0.5;
      gBump = lean(m, 61.0, w) * 0.5 * f0 + lean(m, 390.0, w) * 0.55 * f1 + lean(m, 2300.0, w) * 0.26 * f2;
      vec3 skin = mix(vec3(0.50, 0.335, 0.265), vec3(0.40, 0.245, 0.185), smoothstep(0.35, 0.7, t3.r)); skin *= 1.0 + (t2.r - 0.5) * 0.35 * f2 + grain * 0.45 * f1 + (t0.r - 0.5) * 0.6 * f0; skin *= 1.0 - 0.4 * pore;
      gRough = mix(0.5, 0.72, f1);`;
    const GLOW = /* glsl */ `
      { float nl = dot(normalize(mat3(vNM) * n), uSunV); gGlow += diffuseColor.rgb * vec3(1.0, 0.32, 0.2) * smoothstep(-0.35, 0.1, nl) * smoothstep(0.5, 0.02, nl) * (0.25 + 0.75 * gLit) * 0.2; float rim = 1.0 - max(dot(normalize(vViewPosition), normalize(mat3(vNM) * n)), 0.0); gGlow += vec3(0.16, 0.22, 0.42) * rim * rim * rim * gSky * 0.35; }`;
    add(S.head.geo, mat('skin', {
      vp: 'attribute vec3 aOpen, aJaw, aWide; attribute vec4 aTone; varying vec4 vTone; uniform float uOpen, uJaw; uniform vec4 uRoll; uniform vec3 uEye0, uEye1;',
      vn: 'objectNormal = normalize(mix(objectNormal, aWide, uOpen) + vec3(1e-5));',
      vb: `vTone = aTone; transformed += aOpen * uOpen + aJaw * uJaw;
        { vec3 a = position - (uEye0 + uRoll.xyz), b = position - (uEye1 + uRoll.xyz); float k = exp(-dot(a, a) / 0.00004) + exp(-dot(b, b) / 0.00004); transformed += objectNormal * k * 0.0011 * (1.0 - uOpen) * uRoll.w; }`,
      fp: 'varying vec4 vTone; uniform float uWarm;',
      color: `${SKIN}
        skin = mix(skin, vec3(0.42, 0.125, 0.105) * (0.8 + 0.5 * t1.r), vTone.y * 0.75); skin = mix(skin, skin * vec3(0.92, 0.7, 0.68), smoothstep(0.1, 0.8, vTone.z) * 0.5);
        // Freckles: tarns, with the sky in them.
        { vec4 q = tri(m, 1900.0, w); float fr = smoothstep(0.13, 0.08, q.a) * (1.0 - vTone.x) * f2; skin *= 1.0 - 0.45 * fr; gRough = mix(gRough, 0.12, fr); gGlow += vec3(0.25, 0.42, 0.9) * smoothstep(0.08, 0.02, q.a) * (1.0 - vTone.x) * 0.22 * f2; }
        skin = mix(skin, vec3(0.012, 0.013, 0.022), vTone.x);
        diffuseColor.rgb = skin; ${GLOW} gGlow *= 1.0 - vTone.x;`,
    }));
    add(S.hand.geo, mat('hand', { color: `${SKIN} diffuseColor.rgb = skin; ${GLOW}` }));
    add(S.shirt.geo, mat('shirt', { color: `
      vec3 m = vO * uSpan, n = normalize(vON), w = triW(n); float d = (length(vViewPosition) * uFar), f0 = 1.0 - smoothstep(60.0, 500.0, d), f1 = 1.0 - smoothstep(1500.0, 8000.0, d); vec4 t1 = tri(m, 420.0, w), t0 = tri(m, 37.0, w);
      float a = dot(m, vec3(0.8, 0.1, 0.6)) / 7.0, b = dot(m, vec3(-0.6, 0.1, 0.8)) / 7.0; float weave = (sin(a * 6.283) * sin(b * 6.283)) * f0; gBump = lean(m, 420.0, w) * 0.5 * f1 + lean(m, 37.0, w) * 0.4 * f0;
      diffuseColor.rgb = vec3(0.40, 0.42, 0.50) * (0.85 + 0.35 * (t1.r - 0.5) + 0.3 * (t0.r - 0.5) * f0 + 0.12 * weave); gRough = 0.95;` }));
    add(S.blanket.geo, mat('blanket', {
      vp: 'attribute vec4 aAux; varying vec4 vAux; uniform float uTuck;',
      vb: 'vAux = aAux; transformed.y += aAux.z * 0.011 * uBreath + aAux.y * 0.02 * sin(uT * 0.21 + position.x * 7.0 + position.z * 5.0); transformed.x -= uTuck * 0.055 * smoothstep(0.75, 0.3, position.x); transformed.y += uTuck * 0.018 * smoothstep(0.55, 0.3, position.x);',
      fp: 'varying vec4 vAux; uniform float uWarm;',
      color: /* glsl */ `
        vec3 m = vO * uSpan, n = normalize(vON), w = triW(n); float d = (length(vViewPosition) * uFar), f1 = 1.0 - smoothstep(2500.0, 14000.0, d); vec4 t2 = tri(m, 5200.0, w), t1 = tri(m, 700.0, w); vec3 t3 = texture2D(uDetail, vO.xz * 0.9).rgb;
        if (vAux.y > 0.02 && vAux.y * 1.25 - 0.28 > t2.r * 0.6 + t1.r * 0.35) discard;
        gBump = lean(m, 5200.0, w) * 0.35 + lean(m, 700.0, w) * 0.35 * f1;
        // Woven sky: dark cloth, a river of light down it, and stars that are only stitches when you are near.
        float river = smoothstep(0.34, 0.0, abs(vO.z + 0.05 - 0.22 * sin(vO.x * 3.1 + 0.6) - (t3.r - 0.5) * 0.32)); vec3 cloth = mix(vec3(0.035, 0.05, 0.13), vec3(0.075, 0.07, 0.2), t3.g) * (0.75 + 0.5 * t1.r); cloth = mix(cloth, vec3(0.62, 0.64, 0.74) * (0.8 + 0.35 * t1.r), vAux.x); cloth = mix(cloth, vec3(0.3, 0.36, 0.52), vAux.y * 0.8);
        diffuseColor.rgb = cloth; gRough = 0.9; float bare = (1.0 - vAux.x) * (1.0 - 0.8 * vAux.y);
        gGlow += (vec3(0.17, 0.2, 0.46) * river * river * (0.3 + t3.r) + vec3(0.2, 0.07, 0.2) * smoothstep(0.55, 0.75, t3.b) * river) * bare * (0.35 + 0.65 * gSky);
        for (int k = 0; k < 2; k++) { float s = k == 0 ? 62.0 : 27.0; vec2 q = vO.xz * s, c = floor(q); float h = h21(c + float(k) * 31.0), px = max(length(fwidth(q)), 1e-4); vec2 o = q - c - 0.5 - (vec2(h21(c + 7.0), h21(c + 3.0)) - 0.5) * 0.7; float r = k == 0 ? 0.035 : 0.05, e = max(r, px * 0.7), on = step(k == 0 ? 0.55 : 0.8, h + river * 0.22); gGlow += mix(vec3(0.7, 0.82, 1.0), vec3(1.0, 0.8, 0.55), step(0.8, fract(h * 17.0))) * on * smoothstep(e, e * 0.3, length(o)) * (r * r) / (e * e) * (4.4 + 2.6 * sin(uT * (0.6 + h) + h * 40.0)) * bare * (0.4 + 0.6 * gSky); }
        { float rim = 1.0 - max(dot(normalize(vViewPosition), normalize(mat3(vNM) * n)), 0.0); gGlow += vec3(0.10, 0.15, 0.34) * rim * rim * rim * gSky * 0.5; }`,
    }, THREE.DoubleSide));
    const cloud = (key: string, tint: string) => mat(key, { color: /* glsl */ `
      vec3 m = vO * uSpan, n = normalize(vON), w = triW(n); vec4 t2 = tri(m + vec3(uT * 1.2, 0.0, 0.0), 2600.0, w), t1 = tri(m - vec3(uT * 1.8, 0.0, 0.0), 640.0, w); float d = (length(vViewPosition) * uFar), f1 = 1.0 - smoothstep(3000.0, 16000.0, d);
      gBump = lean(m + vec3(uT * 1.2, 0.0, 0.0), 2600.0, w) * 0.6 + lean(m - vec3(uT * 1.8, 0.0, 0.0), 640.0, w) * 0.35 * f1; diffuseColor.rgb = ${tint} * (0.72 + 0.5 * t2.r + 0.3 * (t1.r - 0.5) * f1); gRough = 1.0;
      float nl = dot(normalize(mat3(vNM) * n), uSunV); gGlow += diffuseColor.rgb * vec3(0.5, 0.52, 0.72) * (0.35 + 0.65 * smoothstep(-0.8, 0.6, nl)) * (0.4 + 0.6 * gSky) * 0.3; { float rim = 1.0 - max(dot(normalize(vViewPosition), normalize(mat3(vNM) * n)), 0.0); gGlow += vec3(0.12, 0.17, 0.36) * rim * rim * gSky * 0.45; } gLit = mix(gLit, 1.0, 0.1); float low = smoothstep(-0.2, -0.5, vO.y); diffuseColor.rgb *= 1.0 - 0.7 * low; gGlow *= 1.0 - 0.6 * low;` });
    const white = cloud('cloud', 'vec3(0.80, 0.82, 0.92)'); add(S.pillow.geo, white); if (small === 1) add(S.bed.geo, white);
    add(S.hair.geo, mat('hair', {
      vp: 'attribute vec3 aT; attribute vec4 aH; varying vec3 vT; varying vec4 vH;',
      vb: 'vT = aT; vH = aH; { float k = smoothstep(0.25, 1.0, aH.x) * 0.02; transformed += vec3(0.3 * sin(uT * 0.13 + aH.x * 9.0 + aH.z * 6.0), sin(uT * 0.17 + aH.x * 7.0 + aH.z * 5.0), cos(uT * 0.11 + aH.x * 8.0 + aH.z * 4.0)) * k; }',
      fp: 'varying vec3 vT; varying vec4 vH;',
      color: /* glsl */ `
        float d = (length(vViewPosition) * uFar), f1 = 1.0 - smoothstep(4000.0, 26000.0, d); vec2 q = vec2(vH.y * 5.0 + vH.z * 11.0, vH.x * 1.7 - uT * 0.004); vec3 s0 = texture2D(uDetail, q * vec2(0.6, 0.35)).rgb, s1 = texture2D(uDetail, q * vec2(2.6, 0.8)).rgb;
        float strand = mix(0.5, s1.r, f1) * 0.6 + s0.r * 0.4; diffuseColor.rgb = mix(vec3(0.010, 0.012, 0.022), vec3(0.055, 0.06, 0.10), strand) * (0.7 + 0.6 * vH.z); gRough = 0.6;
        vec3 T = normalize(vT), side = normalize(cross(normalize(vON), T) + vec3(1e-5)); gBump = side * ((s1.g - 0.5) * 1.6 * f1 + (s0.g - 0.5) * 1.2);
        // Light lies across hair in a band, and runs along it like water.
        vec3 tv = normalize(mat3(vNM) * T), V = normalize(vViewPosition), H = normalize(uSunV + V + vec3(1e-4)); float th = dot(tv, H), sh = sqrt(max(0.0, 1.0 - th * th)), hi = pow(max(sh, 0.0), 60.0), hi2 = pow(max(sh, 0.0), 14.0);
        float root = smoothstep(0.015, 0.16, vH.w); diffuseColor.rgb *= 0.25 + 0.75 * root; gGlow += (vec3(0.8, 0.82, 0.95) * hi * (0.25 + strand) + vec3(0.12, 0.16, 0.34) * hi2 * strand) * gLit * 0.55 * root * root; gGlow += vec3(0.05, 0.08, 0.17) * strand * gSky * 0.5;
        // Things that shine in the current.
        vec2 g = vec2(floor(vH.y * 7.0) + vH.z * 311.0, floor(vH.x * 90.0 - uT * 0.35)); float h = h21(g), px = 1.0; vec2 o = vec2(fract(vH.y * 7.0), fract(vH.x * 90.0 - uT * 0.35)) - 0.5; gGlow += vec3(0.5, 0.75, 1.0) * step(0.93, h) * smoothstep(0.45, 0.0, length(o)) * smoothstep(0.12, 0.4, vH.x) * (1.0 - vH.w * vH.w) * 1.1;`,
    }, THREE.DoubleSide));
    const lash = patchLit(new THREE.MeshStandardMaterial({ color: 0x0b0a10, roughness: 0.6, side: THREE.DoubleSide }), h.lit); this.bin.push(lash);
    // Lashes ride on the lids, so they go when those open. Brows stay.
    add(S.lash.geo, lash);
    this.balls(un); if (small === 1) this.air(); this.moon();
    // The camp, and the light in the ear.
    if (small === 1) this.fx.add(this.lamps());
  }
  private balls2: THREE.Mesh[] = [];
  private balls(un: Record<string, THREE.IUniform>) {
    const g = new THREE.SphereGeometry(1, 72, 48); this.bin.push(g);
    this.S.eyes.forEach((e, i) => {
      const m = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.12 }), this.h.lit, { key: 'sleeper-eye', uniforms: { uDetail: un.uDetail!, uT: un.uT!, uGaze: i ? this.u.uLook1 : this.u.uLook0 }, vertPars: 'varying vec3 vB;', vertBegin: 'vB = position;', fragPars: 'varying vec3 vB; uniform sampler2D uDetail; uniform float uT; uniform vec3 uGaze; float gR = 0.2; vec3 gG = vec3(0.0);',
        color: /* glsl */ `{ vec3 b = normalize(vB); float c = clamp(dot(b, uGaze), -1.0, 1.0), a = acos(c); vec3 s = normalize(cross(uGaze, vec3(0.31, 0.9, 0.2))), t = cross(s, uGaze); float ang = atan(dot(b, t), dot(b, s)) / 6.28318, r = a / 0.47; vec3 n = texture2D(uDetail, vec2(ang * 9.0, r * 0.35)).rgb, n2 = texture2D(uDetail, vec2(ang * 23.0, r * 0.7 + uT * 0.002)).rgb, vein = texture2D(uDetail, b.xy * 2.0).rgb;
          // A lake, with a shore, and something very deep in the middle.
          vec3 white = mix(vec3(0.62, 0.60, 0.60), vec3(0.5, 0.33, 0.32), smoothstep(0.62, 0.8, vein.r) * 0.4), iris = mix(vec3(0.03, 0.13, 0.17), vec3(0.16, 0.42, 0.42), n.r * 0.65 + n2.r * 0.5); iris = mix(iris, vec3(0.5, 0.36, 0.13), smoothstep(0.62, 0.34, r) * (0.35 + 0.65 * n.g)); float pup = 0.36 + 0.02 * sin(uT * 0.7);
          iris *= smoothstep(1.02, 0.82, r) * 0.9 + 0.1; iris *= smoothstep(pup, pup + 0.05, r); diffuseColor.rgb = mix(iris, white, smoothstep(0.97, 1.05, r)); gG = iris * 0.55 * smoothstep(1.0, 0.9, r); gR = r < 1.0 ? 0.04 : 0.25; }`,
        rough: 'roughnessFactor = gR;', emissive: 'totalEmissiveRadiance += gG;' });
      this.bin.push(m); const o = new THREE.Mesh(g, m); o.position.copy(lay(e.at.clone())).multiplyScalar(SPAN); o.scale.setScalar(e.r * SPAN * 0.985); o.frustumCulled = false; this.root.add(o); this.balls2.push(o);
    });
    this.u.uEye0.value.copy(lay(this.S.eyes[0]!.at.clone())); this.u.uEye1.value.copy(lay(this.S.eyes[1]!.at.clone()));
  }
  /** Breath, and cloud coming off the edges of things. */
  private air() {
    const n = 1500, r = new Rng(0xf205), a = new Float32Array(n * 4), b = new Float32Array(n * 4), F = v(0, -0.42, -1).applyQuaternion(LIE).normalize(), N = this.S.nose, X = v(1, 0, 0).applyQuaternion(LIE), Y = v().crossVectors(F, X);
    for (let i = 0; i < n; i++) { const s = r.next(), side = r.chance(0.5) ? 1 : -1, w = r.gauss() * 0.13, h = r.gauss() * 0.13; const d = F.clone().addScaledVector(X, side * 0.1 + w).addScaledVector(Y, h).normalize(); a.set([N.x + X.x * side * 0.007, N.y + X.y * side * 0.007, N.z + X.z * side * 0.007, s], i * 4); b.set([d.x, d.y, d.z, r.next()], i * 4); }
    const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.bin.push(g); return g; };
    const g = quad(); g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n;
    const mk = (geo: THREE.BufferGeometry, vs: string, fs: string, blend: Partial<THREE.ShaderMaterialParameters>) => { const m = new THREE.ShaderMaterial({ uniforms: { ...this.h.depth, ...this.u, uDetail: { value: this.h.detail }, uMoonC: { value: new THREE.Color(0.9, 0.86, 0.8) } }, transparent: true, depthTest: false, depthWrite: false, ...blend, vertexShader: vs, fragmentShader: `uniform vec2 uRes; ${DEPTH_GLSL} ${fs}` }); this.bin.push(m); const o = new THREE.Mesh(geo, m); o.frustumCulled = false; this.fx.add(o); return o; };
    const ADD = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;
    mk(g, /* glsl */ `attribute vec4 aA, aB; varying vec2 vQ; varying vec4 vC; varying float vZ; uniform float uOut, uFlow, uSpan, uT; uniform vec2 uRes;
      void main() { float s = pow(max(aA.w, 0.001), 0.7), far = s * uOut * 0.52, slow = 1.0 / (1.0 + far * 2.2); vec3 p = aA.xyz + aB.xyz * far * slow * 1.6; p += vec3(sin(uT * 0.21 + aB.w * 40.0), cos(uT * 0.17 + aB.w * 63.0), sin(uT * 0.13 + aB.w * 21.0)) * 0.05 * far;
        vec4 q = modelViewMatrix * vec4(p * uSpan, 1.0); bool spark = aB.w > 0.62; float w = spark ? 4.0 + 6.0 * fract(aB.w * 77.0) : uSpan * (0.004 + 0.075 * far), least = 1.1 * -q.z / (projectionMatrix[1][1] * uRes.y * 0.5), W = max(w, least); vQ = position.xy; vZ = -q.z;
        float on = uFlow * smoothstep(0.0, 0.012, far) * smoothstep(0.52, 0.2, far); vC = spark ? vec4(vec3(0.75, 0.88, 1.0) * on * (0.3 + 1.1 * pow(max(sin(uT * 2.0 + aB.w * 200.0), 0.0), 6.0)) * min(1.0, w / W + 0.15), 1.0) : vec4(vec3(0.42, 0.52, 0.72) * on * 0.05 / (1.0 + far * 7.0), 0.0); if (q.z > -W) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } q.xy += position.xy * W; gl_Position = projectionMatrix * q; }`,
      /* glsl */ `varying vec2 vQ; varying vec4 vC; varying float vZ; void main() { float r = length(vQ); if (r > 1.0) discard; float d = viewDepth(gl_FragCoord.xy / uRes), k = vC.w > 0.5 ? step(vZ, d) * (1.0 - r) * (1.0 - r) * 2.4 : clamp((d - vZ) / 500.0, 0.0, 1.0) * (1.0 - r * r) * (1.0 - r * r); gl_FragColor = vec4(vC.rgb * k, 1.0); }`, ADD).renderOrder = 4;
    // Wisps. Alpha, not light: they cover what is behind them.
    const L: number[] = [], M: number[] = [], q = new Rng(0x3157), bed = this.S.bed.pos, pil = this.S.pillow.pos, bl = this.S.blanket.pos, ax = this.S.blanket.geo.attributes.aAux!;
    const put = (P: Float32Array, i: number, s: number, k: number) => { L.push(P[i * 3]! + q.gauss() * s * 0.2, P[i * 3 + 1]! - s * 0.15, P[i * 3 + 2]! + q.gauss() * s * 0.2, s); M.push(q.next(), k, q.next() * TAU, 0); };
    for (let k = 0; k < 220; k++) { const i = q.int(0, bed.length / 3 - 1); if (bed[i * 3 + 1]! < -0.2) put(bed, i, q.range(0.09, 0.26), q.range(0.2, 0.5)); } for (let k = 0; k < 46; k++) put(pil, q.int(0, pil.length / 3 - 1), q.range(0.03, 0.07), 0.16); for (let k = 0, t = 0; k < 130 && t < 9000; t++) { const i = q.int(0, bl.length / 3 - 1); if (ax.getY(i) > 0.45) { put(bl, i, q.range(0.05, 0.15), q.range(0.2, 0.5)); k++; } }
    const wg = quad(); wg.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(L), 4)); wg.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(M), 4)); wg.instanceCount = L.length / 4;
    mk(wg, /* glsl */ `attribute vec4 aA, aB; varying vec2 vQ, vP; varying float vZ, vK, vL; uniform float uSpan, uT;
      void main() { vec3 p = aA.xyz + vec3(sin(uT * 0.02 + aB.x * 30.0), 0.4 * sin(uT * 0.03 + aB.x * 50.0), cos(uT * 0.017 + aB.x * 40.0)) * aA.w * 0.12; vec4 q = modelViewMatrix * vec4(p * uSpan, 1.0); float w = aA.w * uSpan, c = cos(aB.z), s = sin(aB.z); vQ = position.xy; vP = position.xy * 0.13 + aB.xz; vZ = -q.z; vL = 0.35 + 0.65 * smoothstep(-0.5, 0.0, aA.y); vK = aB.y * smoothstep(w * 0.6, w * 2.4, -q.z); if (vK < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } q.xy += mat2(c, s, -s, c) * position.xy * vec2(w * 1.35, w * 0.8); gl_Position = projectionMatrix * q; }`,
      /* glsl */ `varying vec2 vQ, vP; varying float vZ, vK, vL; uniform sampler2D uDetail; void main() { float r = length(vQ); if (r > 1.0) discard; float n = texture2D(uDetail, vP).r * 0.6 + texture2D(uDetail, vP * 3.1 + 0.3).r * 0.4, d = viewDepth(gl_FragCoord.xy / uRes), a = clamp((d - vZ) / 1400.0 + 0.15, 0.0, 1.0) * step(vZ - 300.0, d) * smoothstep(r * 0.62, r * 0.62 + 0.42, n + 0.12) * (1.0 - r) * vK; gl_FragColor = vec4(mix(vec3(0.05, 0.065, 0.13), vec3(0.24, 0.27, 0.38), n * vL) * a, a); }`, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }).renderOrder = 2;
  }
  /** Where the night light hangs, metres. */
  static readonly LIGHT = MOON.clone().multiplyScalar(0.92 * SPAN);
  private moon() {
    const g = new THREE.SphereGeometry(1, 40, 28), m = patchLit(new THREE.MeshStandardMaterial({ color: 0x000000 }), this.h.lit, { key: 'sleeper-moon', uniforms: { uDetail: { value: this.h.detail }, uWarm: this.u.uWarm }, vertPars: 'varying vec3 vB;', vertBegin: 'vB = position;', fragPars: 'varying vec3 vB; uniform sampler2D uDetail; uniform float uWarm;', emissive: '{ vec3 b = normalize(vB); float n = texture2D(uDetail, b.xy * 0.42 + b.z * 0.1).r * 0.6 + texture2D(uDetail, b.yz * 1.1).r * 0.4, f = max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0); totalEmissiveRadiance += mix(vec3(1.25, 1.05, 0.78), vec3(1.6, 0.9, 0.42), uWarm) * (0.55 + 0.75 * n) * (0.45 + 0.55 * f); }' });
    const o = new THREE.Mesh(g, m); o.position.copy(Giant.LIGHT); o.scale.setScalar(430); o.frustumCulled = false; this.root.add(o); this.bin.push(g, m);
  }
  private lamps() {
    const r = new Rng(0xca3), a: number[] = [], c: number[] = [], C = this.S.camp, put = (x: number, y: number, z: number, s: number, k: number, col: readonly number[]) => { a.push(x * SPAN, y * SPAN, z * SPAN, s); c.push(col[0]! * k, col[1]! * k, col[2]! * k); }, W = [1, 0.62, 0.26], P = this.S.shirt.pos, near: number[] = [];
    for (let i = 0; i < P.length / 3; i++) if (Math.hypot(P[i * 3]! - C.x, P[i * 3 + 2]! - C.z) < 0.03 && P[i * 3 + 1]! > C.y - 0.02) near.push(i);
    for (let k = 0; k < 34 && near.length && !this.h.camped; k++) { const i = r.pick(near), f = r.next(); put(P[i * 3]! + (C.x - P[i * 3]!) * f * f, P[i * 3 + 1]! + 0.0006, P[i * 3 + 2]! + (C.z - P[i * 3 + 2]!) * f * f, 10, r.range(1.2, 3), W); }
    // And a string of them all the way to the ear.
    const E = this.S.ear.clone().addScaledVector(this.S.earOut, 0.004); for (let k = this.h.camped ? 9 : 0; k <= 26; k++) { const t = k / 26; put(C.x + (E.x - C.x) * t, C.y + (E.y - C.y) * t + 0.004 - 0.05 * Math.sin(t * Math.PI) * 0.4, C.z + (E.z - C.z) * t, 7, 1.5, [1, 0.72, 0.4]); }
    put(E.x, E.y, E.z, 90, 0.5, [1, 0.6, 0.34]); put(Giant.LIGHT.x / SPAN, Giant.LIGHT.y / SPAN, Giant.LIGHT.z / SPAN, 2300, 0.42, [1, 0.8, 0.55]);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(c), 3)); g.instanceCount = a.length / 4;
    const m = new THREE.ShaderMaterial({ uniforms: { ...this.h.depth, uT: this.u.uT }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'attribute vec4 aA; attribute vec3 aC; varying vec2 vQ; varying vec3 vC; varying float vZ, vW; uniform vec2 uRes; uniform float uT; void main() { vec4 q = modelViewMatrix * vec4(aA.xyz, 1.0); float least = 3.0 * -q.z / (projectionMatrix[1][1] * uRes.y * 0.5), w = max(aA.w * 3.0, least); vQ = position.xy; vZ = -q.z; vW = aA.w; vC = aC * (0.85 + 0.15 * sin(uT * 3.0 + aA.x)) * min(1.0, 0.35 + aA.w * 3.0 / w); q.xy += position.xy * w; gl_Position = q.z > -1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * q; }',
      fragmentShader: `uniform vec2 uRes; ${DEPTH_GLSL} varying vec2 vQ; varying vec3 vC; varying float vZ, vW; void main() { float r = length(vQ); if (r > 1.0) discard; float d = viewDepth(gl_FragCoord.xy / uRes); gl_FragColor = vec4(vC * (exp(-r * r * 26.0) * 1.6 + exp(-r * 5.0) * 0.4 * (1.0 - r)) * smoothstep(vZ - vW * 6.0 - 4.0, vZ - vW * 2.0, d), 1.0); }` });
    this.bin.push(g, m); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 6; return o;
  }
  /** `eye` is where it is being looked at from, metres, the giant's own axes. */
  update(dt: number, t: number, eye: V3) {
    const u = this.u, b = breath(t), a = this.open; u.uT.value = t % 7200; u.uBreath.value = b.full; u.uTuck.value = this.tuck; u.uWarm.value = this.warm;
    // Out it goes, and back in it comes.
    const f = b.u; u.uOut.value = f < 0.38 ? 1 - smoothstep(0, 0.38, f) * 0.97 : 0.03 + 0.97 * smoothstep(0.42, 0.96, f); u.uFlow.value = f < 0.38 ? 0.7 * (1 - smoothstep(0.2, 0.38, f)) : smoothstep(0.42, 0.5, f) * (1 - 0.3 * smoothstep(0.88, 1, f)); if (f > 0.96 || f < 0.02) u.uOut.value = 1;
    // What they are dreaming of goes from side to side under the lids.
    if ((this.next -= dt) < 0) { this.next = 0.25 + Math.random() * (Math.random() < 0.3 ? 5 : 1.1); this.roamTo.set((Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 0.4, 0); } this.roam.lerp(this.roamTo, 1 - Math.exp(-dt * 6));
    const e = this.S.eyes[0]!, d = v(this.roam.x, this.roam.y - 0.15, -1).normalize().multiplyScalar(e.r * 1.02).applyQuaternion(LIE); u.uRoll.value.set(d.x, d.y, d.z, 1 - 0.75 * this.ease);
    if (a > 0.5 && (this.nextBlink -= dt) < 0) { this.nextBlink = 5 + Math.random() * 9; this.blink = 1; } this.blink = Math.max(0, this.blink - dt / 1.6);
    const shut = Math.sin(Math.min(1, this.blink) * Math.PI); u.uOpen.value = Math.max(0, a * 0.92 * (1 - shut)); u.uJaw.value = this.jaw + 0.05 * b.full;
    { const i = this.S.lash.geo.index!.count; this.S.lash.geo.setDrawRange(u.uOpen.value < 0.25 ? 0 : Math.round((i * LASHES) / (LASHES + BROWS)), Infinity); } for (const o of this.balls2) o.visible = u.uOpen.value > 0.001;
    if (a > 0) this.S.eyes.forEach((q, i) => { const g = v().copy(eye).multiplyScalar(1 / SPAN).sub(lay(q.at.clone())).normalize(), ahead = v(0, 0, -1).applyQuaternion(LIE); const c = g.dot(ahead); if (c < 0.8) { g.addScaledVector(ahead, -c).normalize().multiplyScalar(0.6).addScaledVector(ahead, 0.8).normalize(); } const L = i ? u.uLook1.value : u.uLook0.value; L.lerp(g, 1 - Math.exp(-dt * 1.2)).normalize(); });
  }
  /** Turns its light with the picture: `q` is how it is laid in the world, `view` the camera's. */
  shine(view: THREE.Matrix4, q: THREE.Quaternion | null = null) { const L = this.h.lit, m = MOON.clone(), y = v(0, 1, 0); if (q) { m.applyQuaternion(q); y.applyQuaternion(q); } L.uSunV.value.copy(m.transformDirection(view)); L.uUpV.value.copy(y.transformDirection(view)); L.uSunE.value.setRGB(3.6, 3.05 - 0.45 * this.warm, 2.4 - 0.95 * this.warm); }
  dispose() { this.root.removeFromParent(); this.fx.removeFromParent(); for (const b of this.bin) b.dispose(); for (const p of [this.S.head, this.S.hair, this.S.lash, this.S.pillow, this.S.bed, this.S.blanket, this.S.shirt, this.S.hand]) p.geo.dispose(); }
}
/** Light for something that has its own moon: the star and the nearest world are left out of it. */
export const moonLit = (): LitUniforms => { const l = makeLit(); l.uSunE.value.setRGB(3.6, 3.05, 2.4); l.uStarAmb.value.setRGB(0.075, 0.1, 0.19); l.uPR.value = 1; return l; };
