import * as THREE from 'three';
import { makeScars, type ScarUniforms } from './lit';
import { FULLSCREEN_VERT, NOISE_GLSL } from './shaders/common';
import { AO_BLUR, AO_FRAG, RUSH_FRAG, SHAFT_FRAG, SURFACE_FRAG } from './shaders/finish';
import { CLOUD_FRAG, COMPOSITE_FRAG } from './shaders/composite';
import type { SharedTextures } from './textures';
import { seaUniforms } from './undersea';
import { REAL_GLSL } from './sums';
import { Warmup } from './warmup';

export const FAR = 1e13;
export const LOG_FAR = Math.log2(FAR + 1);

export type Quality = 'low' | 'medium' | 'high';
export interface QualitySpec { scale: number; samples: number; airSteps: number; cloudSteps: number; cloudScale: number; splitK: number; grass: number; shadow: number; sky: number; skySteps: number; mapSteps: number; /** Size of the wide shadow map, taps of contact shading, steps of a mirrored ray. 0 leaves each out. */ far: number; ao: number; mirror: number; /** Ground painted with one look at its grain instead of three. */ plain?: boolean; /** How thickly the many kinds of plants grow, 1 being all of it: see flora.ts. None at all where there is nothing. */ lush?: number }
export const QUALITY: Record<Quality, QualitySpec> = {
  low: { scale: 0.75, samples: 0, airSteps: 8, cloudSteps: 16, cloudScale: 0.34, splitK: 0.62, grass: 55, shadow: 1024, sky: 512, skySteps: 48, mapSteps: 40, far: 0, ao: 7, mirror: 0, plain: true, lush: 0.45 },
  medium: { scale: 1, samples: 2, airSteps: 11, cloudSteps: 26, cloudScale: 0.5, splitK: 0.45, grass: 95, shadow: 2048, sky: 1024, skySteps: 72, mapSteps: 64, far: 2048, ao: 10, mirror: 14, lush: 1 },
  high: { scale: 1, samples: 4, airSteps: 14, cloudSteps: 40, cloudScale: 0.6, splitK: 0.34, grass: 130, shadow: 4096, sky: 1024, skySteps: 96, mapSteps: 80, far: 3072, ao: 14, mirror: 20, lush: 1.35 },
};

/** For graphics that are only there to show a desktop. The same game, with fewer dots, less in the distance and no finish on the surfaces. */
export const LEAST: QualitySpec = { scale: 0.62, samples: 0, airSteps: 6, cloudSteps: 10, cloudScale: 0.25, splitK: 1, grass: 32, shadow: 1024, sky: 512, skySteps: 40, mapSteps: 28, far: 0, ao: 0, mirror: 0, plain: true };

/** Everything the planet composite needs for one body this frame. */
export interface PlanetView {
  c: THREE.Vector3; r: number; alt: number; sunD: THREE.Vector3; sunE: THREE.Color; toLocal: THREE.Matrix3; camTile: THREE.Vector3;
  betaR: THREE.Vector3; betaM: number; mieCol: THREE.Color; hr: number; hm: number; top: number; g: number;
  atmo: boolean; ocean: boolean; cloud: boolean; giant: boolean;
  waterCol: THREE.Color; absorb: THREE.Vector3; wave: number; skyAmb: THREE.Color; starAmb: THREE.Color;
  cover: number; cBase: number; cThick: number; cSeed: number; cloudCol: THREE.Color;
  /** Weather on its way over, see CLOUD_FIELD in shaders/composite.ts: nothing, unless somebody has some. */
  front: THREE.Vector4[]; frontK: THREE.Vector4[]; bolt: THREE.Vector4;
  /** Wounds from the Quiet Engines. */
  scars: ScarUniforms;
  /** The sea from inside: what `undersea` in shaders/under.ts goes by. */
  under: ReturnType<typeof seaUniforms>;
}

/**
 * Something that redraws the whole picture once the scene, the air and the seas are in it and before the glows go on: a lens, a heat haze. `at` is the picture so far and
 * `to` where the next one goes; the depth of the scene is in `depthUniforms`. `pass` fills a target with a material made by `overlay`. False if it left the picture alone.
 */
export type Over = (at: THREE.Texture, to: THREE.WebGLRenderTarget, pass: (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) => void, camera: THREE.PerspectiveCamera) => boolean;

const blank = () => [new THREE.Vector4(0, 1, 0, 1), new THREE.Vector4(0, 1, 0, 1)].map((v) => v.set(0, 0, 0, 0));
const raw = (frag: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
export const overlay = raw;

const DOWN = /* glsl */ `
varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel; uniform float uFirst;
${REAL_GLSL}
vec3 s(vec2 o) { return min(real(texture2D(uTex, vUv + o * uTexel).rgb), vec3(260.0)); }
float karis(vec3 c) { return 1.0 / (1.0 + max(c.r, max(c.g, c.b))); }
void main() {
  vec3 a = s(vec2(-1.0)), b = s(vec2(1.0, -1.0)), c = s(vec2(-1.0, 1.0)), d = s(vec2(1.0));
  vec3 e = s(vec2(0.0));
  if (uFirst > 0.5) {
    // Weighting by brightness stops tiny sparkles from flickering.
    float wa = karis(a), wb = karis(b), wc = karis(c), wd = karis(d), we = karis(e) * 2.0;
    gl_FragColor = vec4((a * wa + b * wb + c * wc + d * wd + e * we) / (wa + wb + wc + wd + we), 1.0);
  } else gl_FragColor = vec4((a + b + c + d) * 0.17 + e * 0.32, 1.0);
}`;
const UP = /* glsl */ `
varying vec2 vUv; uniform sampler2D uTex, uBase; uniform vec2 uTexel; uniform float uMix;
vec3 s(vec2 o) { return texture2D(uTex, vUv + o * uTexel).rgb; }
void main() {
  vec3 c = s(vec2(0.0)) * 4.0 + (s(vec2(1.0, 0.0)) + s(vec2(-1.0, 0.0)) + s(vec2(0.0, 1.0)) + s(vec2(0.0, -1.0))) * 2.0
    + s(vec2(1.0)) + s(vec2(-1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0));
  gl_FragColor = vec4(mix(texture2D(uBase, vUv).rgb, c / 16.0, uMix), 1.0);
}`;
const FINAL = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uTex, uBloom; uniform vec2 uTexel;
uniform float uExposure, uGain, uWarm, uShaft, uBloomAmt, uTime, uFade, uWarp, uFlash, uFxaa; uniform vec3 uFlashCol; uniform sampler2D uShafts;
${NOISE_GLSL}
vec3 agx(vec3 c) {
  const mat3 m = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
  c = m * c;
  c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
  vec3 x2 = c * c, x4 = x2 * x2;
  c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
  // A firmer contrast and a little more colour than the neutral curve.
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = pow(max(c, 0.0), vec3(1.2));
  float l2 = pow(l, 1.2);
  c = l2 + (c - l2) * mix(1.34, 1.2, smoothstep(0.55, 0.95, l2));
  // Shade leans toward the sky, light toward the star; more so when it is low. Greys in the middle stay grey.
  c *= mix(vec3(0.955, 0.99, 1.05), vec3(1.0), smoothstep(0.0, 0.34, l2));
  c *= mix(vec3(1.0), mix(vec3(1.02, 1.0, 0.97), vec3(1.05, 1.0, 0.92), uWarm), smoothstep(0.3, 0.85, l2));
  const mat3 mi = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
  return clamp(mi * c, 0.0, 1.0);
}
vec3 grab(vec2 uv) {
  vec3 c = texture2D(uTex, uv).rgb;
  return c;
}
float lum(vec3 c) { return dot(c / (1.0 + c), vec3(0.299, 0.587, 0.114)); }
void main() {
  vec2 q = vUv - 0.5;
  vec3 c;
  if (uWarp > 0.001) {
    // Lens stretch and colour split while the drive is lit.
    float k = dot(q, q) * uWarp;
    c = vec3(grab(0.5 + q * (1.0 - k * 0.30)).r, grab(0.5 + q * (1.0 - k * 0.36)).g, grab(0.5 + q * (1.0 - k * 0.42)).b);
  } else if (uFxaa > 0.5) {
    vec3 m = grab(vUv);
    float lm = lum(m), nw = lum(grab(vUv + vec2(-1.0, -1.0) * uTexel)), ne = lum(grab(vUv + vec2(1.0, -1.0) * uTexel)), sw = lum(grab(vUv + vec2(-1.0, 1.0) * uTexel)), se = lum(grab(vUv + vec2(1.0) * uTexel));
    float lo = min(lm, min(min(nw, ne), min(sw, se))), hi = max(lm, max(max(nw, ne), max(sw, se)));
    if (hi - lo < max(0.03, hi * 0.11)) c = m;
    else {
      vec2 d = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
      float r = max((nw + ne + sw + se) * 0.03, 0.008);
      d = clamp(d / (min(abs(d.x), abs(d.y)) + r), -8.0, 8.0) * uTexel;
      vec3 a = 0.5 * (grab(vUv - d / 6.0) + grab(vUv + d / 6.0));
      vec3 b = a * 0.5 + 0.25 * (grab(vUv - d * 0.5) + grab(vUv + d * 0.5));
      float lb = lum(b);
      c = lb < lo || lb > hi ? a : b;
    }
  } else c = grab(vUv);
  c = mix(c, texture2D(uBloom, vUv).rgb, uBloomAmt);
  if (uShaft > 0.001) c += texture2D(uShafts, vUv).rgb * uShaft;
  c += uFlashCol * uFlash;
  c *= uExposure * uGain;
  c *= 1.0 - 0.3 * smoothstep(0.25, 0.85, length(q * vec2(1.05, 0.95)));
  c = agx(c);
  c += (hash12(gl_FragCoord.xy + fract(uTime * 7.3) * 191.0) - 0.5) * 0.014;
  gl_FragColor = vec4(c * uFade, 1.0);
}`;

/** Owns the renderer's targets and runs: scene, planet composites, effects, bloom, tone map. */
export class Pipeline {
  exposure = 0.5;
  fade = 1;
  warp = 0;
  flash = 0;
  flashCol = new THREE.Color(1, 1, 1);
  scan = -1;
  /** Parts of the finish left out: too slow here, or not wanted. */
  readonly mute = new Set<'ao' | 'mirror' | 'far' | 'shafts' | 'rush' | 'grade'>();
  /** Set each frame by `World`, view axes. */
  readonly finish = {
    up: new THREE.Vector3(0, 1, 0), sun: new THREE.Vector3(0, 1, 0), sky: new THREE.Color(), glow: new THREE.Color(), gain: 1, warm: 0, shafts: 0,
    /** How far the world slides past in one exposure, and how near counts as the player's own. */
    go: new THREE.Vector3(), keep: 0,
  };
  readonly size = new THREE.Vector2(1, 1);
  private main!: THREE.WebGLRenderTarget;
  private ping!: THREE.WebGLRenderTarget;
  private pong!: THREE.WebGLRenderTarget;
  private cloudT!: THREE.WebGLRenderTarget;
  private half!: THREE.WebGLRenderTarget;
  private half2!: THREE.WebGLRenderTarget;
  private quarter!: THREE.WebGLRenderTarget;
  private mips: THREE.WebGLRenderTarget[] = [];
  private ups: THREE.WebGLRenderTarget[] = [];
  private quad: THREE.Mesh;
  private qScene = new THREE.Scene();
  private qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private cloudM: THREE.ShaderMaterial;
  private compM: THREE.ShaderMaterial;
  private copyM: THREE.ShaderMaterial;
  private downM: THREE.ShaderMaterial;
  private upM: THREE.ShaderMaterial;
  private finalM: THREE.ShaderMaterial;
  private aoM: THREE.ShaderMaterial;
  private aoBlurM: THREE.ShaderMaterial;
  private surfM: THREE.ShaderMaterial;
  private rushM: THREE.ShaderMaterial;
  private shaftM: THREE.ShaderMaterial;
  private tan = { value: new THREE.Vector2(1, 1) };
  private mirror = { value: 0 };
  /** Lets effect materials fade against the scene's depth. */
  readonly depthUniforms = { uDepth: { value: null as THREE.Texture | null }, uLogFar: { value: LOG_FAR }, uRes: { value: new THREE.Vector2() } };
  private camRot = new THREE.Matrix3();
  /** Drawn in order, after the worlds and before the glows. Whoever adds one takes it out again. */
  readonly over = new Set<Over>();
  spec: QualitySpec;

  readonly warm: Warmup;

  constructor(readonly renderer: THREE.WebGLRenderer, tex: SharedTextures, quality: Quality, least = false) {
    this.warm = new Warmup(renderer);
    this.spec = { ...(least ? LEAST : QUALITY[quality]) };
    const u = <T>(value: T) => ({ value });
    const planet = {
      uC: u(new THREE.Vector3()), uR: u(1), uAlt: u(1), uSunD: u(new THREE.Vector3()), uSunE: u(new THREE.Color()), uBetaR: u(new THREE.Vector3()), uMieCol: u(new THREE.Color()),
      uBetaM: u(0), uHR: u(1), uHM: u(1), uTop: u(1), uG: u(0.7), uToLocal: u(new THREE.Matrix3()), uCamTile: u(new THREE.Vector3()), uTime: u(0),
      uCover: u(0), uCBase: u(1), uCThick: u(1), uCSeed: u(0), uFront: u(blank()), uFrontK: u(blank()), uBolt: u(new THREE.Vector4()), uVol: u(tex.volume), uDepth: this.depthUniforms.uDepth, uLogFar: u(LOG_FAR),
      uInvProj: u(new THREE.Matrix4()), uCamRot: u(this.camRot),
    };
    this.cloudM = raw(CLOUD_FRAG, { ...planet, uSteps: u(this.spec.cloudSteps) });
    this.compM = raw(COMPOSITE_FRAG, {
      ...planet, ...seaUniforms(), uAltU: u(1), uRays: u(quality === 'low' ? 7 : quality === 'medium' ? 10 : 14), uSteps: u(this.spec.airSteps), uColor: u(null), uCloud: u(null), uDetail: u(tex.detail), uCloudTexel: u(new THREE.Vector2()),
      uHasOcean: u(0), uHasCloud: u(0), uHasAtmo: u(0), uGiant: u(0), uWave: u(1), uWaterCol: u(new THREE.Color()), uAbsorb: u(new THREE.Vector3()), uCloudCol: u(new THREE.Color()),
      uSkyAmbW: u(new THREE.Color()), uStarAmbW: u(new THREE.Color()), uScan: u(-1), uTan: this.tan, uMirror: this.mirror, ...makeScars(),
    });
    const view = { uDepth: this.depthUniforms.uDepth, uLogFar: u(LOG_FAR), uTan: this.tan };
    this.aoM = raw(AO_FRAG, { ...view, uTexel: u(new THREE.Vector2()), uTaps: u(this.spec.ao) });
    this.aoBlurM = raw(AO_BLUR, { uTex: u(null), uTexel: u(new THREE.Vector2()) });
    this.surfM = raw(SURFACE_FRAG, { ...view, uMirror: this.mirror, uColor: u(null), uAO: u(null), uAOTexel: u(new THREE.Vector2()), uUpV: u(this.finish.up), uSunV: u(this.finish.sun), uSkyC: u(this.finish.sky), uGlowC: u(this.finish.glow), uUseAO: u(1), uDark: u(1) });
    this.rushM = raw(RUSH_FRAG, { ...view, uColor: u(null), uGo: u(this.finish.go), uKeep: u(0) });
    this.shaftM = raw(SHAFT_FRAG, { ...view, uColor: u(null), uSunUv: u(new THREE.Vector2()), uAspect: u(1) });
    this.copyM = raw('varying vec2 vUv; uniform sampler2D uTex; void main() { gl_FragColor = texture2D(uTex, vUv); }', { uTex: u(null) });
    this.downM = raw(DOWN, { uTex: u(null), uTexel: u(new THREE.Vector2()), uFirst: u(0) });
    this.upM = raw(UP, { uTex: u(null), uBase: u(null), uTexel: u(new THREE.Vector2()), uMix: u(0.6) });
    this.finalM = raw(FINAL, { uTex: u(null), uBloom: u(null), uTexel: u(new THREE.Vector2()), uExposure: u(1), uGain: u(1), uWarm: u(0), uShaft: u(0), uShafts: u(null), uBloomAmt: u(0.06), uTime: u(0), uFade: u(1), uWarp: u(0), uFlash: u(0), uFlashCol: u(this.flashCol), uFxaa: u(1) });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.copyM);
    this.quad.frustumCulled = false;
    this.qScene.add(this.quad);
  }

  /** Asks for the programs of every pass while there is still a loading line to look at. */
  private early() {
    if (this.asked || !this.main) return; this.asked = true;
    const all = [this.cloudM, this.compM, this.aoM, this.aoBlurM, this.surfM, this.rushM, this.shaftM, this.copyM, this.downM, this.upM], r = this.renderer;
    r.setRenderTarget(this.ping); for (const m of all) { this.quad.material = m; r.compile(this.qScene, this.qCam); }
    r.setRenderTarget(null); this.quad.material = this.finalM; r.compile(this.qScene, this.qCam); this.passes = [...all, this.finalM];
  }
  private asked = false;
  private passes: THREE.Material[] = [];
  /** Whether the passes can be drawn without the browser stopping to wait for the driver. */
  get ready() { return this.passes.every((m) => { const p = (this.renderer.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram; return !p || p.isReady(); }); }

  setSize(w: number, h: number) {
    w = Math.max(2, Math.floor(w));
    h = Math.max(2, Math.floor(h));
    if (this.main && this.size.x === w && this.size.y === h) return;
    this.size.set(w, h);
    this.dispose();
    const opt = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
    const depth = new THREE.DepthTexture(w, h, THREE.FloatType);
    depth.minFilter = depth.magFilter = THREE.NearestFilter;
    this.main = new THREE.WebGLRenderTarget(w, h, { ...opt, depthBuffer: true, depthTexture: depth, samples: this.spec.samples });
    this.ping = new THREE.WebGLRenderTarget(w, h, opt);
    this.pong = new THREE.WebGLRenderTarget(w, h, opt);
    const cs = this.spec.cloudScale;
    this.cloudT = new THREE.WebGLRenderTarget(Math.ceil(w * cs), Math.ceil(h * cs), opt);
    this.half = new THREE.WebGLRenderTarget(w >> 1 || 1, h >> 1 || 1, opt);
    this.half2 = new THREE.WebGLRenderTarget(w >> 1 || 1, h >> 1 || 1, opt);
    this.quarter = new THREE.WebGLRenderTarget(w >> 2 || 1, h >> 2 || 1, opt);
    this.mips = [];
    this.ups = [];
    let mw = w, mh = h;
    for (let i = 0; i < 7; i++) {
      mw = Math.max(2, mw >> 1);
      mh = Math.max(2, mh >> 1);
      this.mips.push(new THREE.WebGLRenderTarget(mw, mh, opt));
      this.ups.push(new THREE.WebGLRenderTarget(mw, mh, opt));
    }
    this.depthUniforms.uDepth.value = depth;
    this.depthUniforms.uRes.value.set(w, h);
    this.early();
  }

  private dispose() {
    if (!this.main) return;
    this.main.depthTexture?.dispose();
    for (const t of [this.main, this.ping, this.pong, this.cloudT, this.half, this.half2, this.quarter, ...this.mips, ...this.ups]) t.dispose();
  }

  private pass(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.qScene, this.qCam);
  }

  /** A pass somebody else has brought. Left out until its program is there, and the picture with it: see warmup.ts for why. */
  private lay = (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget) => { if (!this.warm.fit(m, () => { this.quad.material = m; this.renderer.setRenderTarget(t); this.renderer.compile(this.qScene, this.qCam); })) this.late = true; else if (!this.late) this.pass(m, t); };
  private late = false;

  render(scene: THREE.Scene, fx: THREE.Scene, camera: THREE.PerspectiveCamera, planets: PlanetView[], time: number) {
    const r = this.renderer;
    r.setRenderTarget(this.main);
    r.clear();
    this.warm.look(scene, camera);
    r.render(scene, camera);

    let src: THREE.WebGLRenderTarget = this.main, dst = this.ping;
    const swap = () => { src = dst; dst = dst === this.ping ? this.pong : this.ping; };
    this.tan.value.set(camera.projectionMatrixInverse.elements[0]!, camera.projectionMatrixInverse.elements[5]!);
    this.mirror.value = this.mute.has('mirror') ? 0 : this.spec.mirror;
    // With neither shading in corners nor mirrors it changes nothing, and only passes the picture on. The effects need that to have happened once, and the air of a world does it too.
    if (!planets.length || this.over.size || this.mirror.value || (this.spec.ao > 0 && !this.mute.has('ao'))) { this.surface(); swap(); }
    this.camRot.setFromMatrix4(camera.matrixWorld);
    for (const p of planets) {
      const c = this.compM.uniforms;
      const set = (k: string, v: unknown) => {
        if (c[k]) c[k]!.value = v;
      };
      set('uC', p.c); set('uR', p.r); set('uAlt', p.alt); set('uAltU', p.alt); for (const k in p.under) set(k, p.under[k as keyof typeof p.under].value); set('uSunD', p.sunD); set('uSunE', p.sunE); set('uBetaR', p.betaR); set('uBetaM', p.betaM);
      set('uMieCol', p.mieCol); set('uHR', p.hr); set('uHM', p.hm); set('uTop', p.top); set('uG', p.g); set('uToLocal', p.toLocal); set('uCamTile', p.camTile);
      set('uTime', time); set('uCover', p.cover); set('uCBase', p.cBase); set('uCThick', p.cThick); set('uCSeed', p.cSeed); set('uFront', p.front); set('uFrontK', p.frontK); set('uBolt', p.bolt); set('uInvProj', camera.projectionMatrixInverse);
      for (const k of Object.keys(this.cloudM.uniforms)) if (k !== 'uSteps' && c[k]) this.cloudM.uniforms[k]!.value = c[k]!.value;
      set('uHasOcean', p.ocean ? 1 : 0); set('uHasCloud', p.cloud ? 1 : 0); set('uHasAtmo', p.atmo ? 1 : 0); set('uGiant', p.giant ? 1 : 0);
      set('uWave', p.wave); set('uWaterCol', p.waterCol); set('uAbsorb', p.absorb); set('uCloudCol', p.cloudCol); set('uSkyAmbW', p.skyAmb); set('uStarAmbW', p.starAmb);
      set('uScarN', p.scars.uScarN.value); set('uScar', p.scars.uScar.value); set('uScarHeat', p.scars.uScarHeat.value);
      set('uScan', p === planets[planets.length - 1] ? this.scan : -1);
      if (p.cloud && !(p.ocean && p.alt < -0.7)) this.pass(this.cloudM, this.cloudT);
      set('uCloud', this.cloudT.texture);
      (c.uCloudTexel!.value as THREE.Vector2).set(1 / this.cloudT.width, 1 / this.cloudT.height);
      set('uColor', src.texture);
      this.pass(this.compM, dst);
      swap();
    }
    const go = this.finish.go;
    // Before the engines, shots and sparks go on, so that those stay sharp.
    if (go.lengthSq() > 0.01 && !this.mute.has('rush')) {
      const u = this.rushM.uniforms;
      u.uColor!.value = src.texture; u.uKeep!.value = this.finish.keep;
      this.pass(this.rushM, dst);
      swap();
    }
    for (const o of this.over) { this.late = false; if (o(src.texture, dst, this.lay, camera) && !this.late) swap(); }
    const shaft = this.shafts(src);
    r.setRenderTarget(src);
    this.warm.look(fx, camera);
    r.render(fx, camera);
    this.develop(src, time, shaft, true);
  }

  /** Contact shading and wet ground, over the bare scene. */
  private surface() {
    const s = this.surfM.uniforms, ao = this.spec.ao > 0 && !this.mute.has('ao');
    if (ao) {
      this.aoM.uniforms.uTexel!.value.set(1 / this.size.x, 1 / this.size.y);
      this.pass(this.aoM, this.half);
      this.aoBlurM.uniforms.uTex!.value = this.half.texture;
      this.aoBlurM.uniforms.uTexel!.value.set(1 / this.half.width, 1 / this.half.height);
      this.pass(this.aoBlurM, this.half2);
    }
    s.uUseAO!.value = ao ? 1 : 0;
    s.uAO!.value = this.half2.texture;
    s.uAOTexel!.value.set(1 / this.half2.width, 1 / this.half2.height);
    s.uColor!.value = this.main.texture;
    s.uDark!.value = this.exposure * this.finish.gain;
    this.pass(this.surfM, this.ping);
  }

  /** Draws the shafts and says how strong they are; nothing at all with the star out of view. */
  private shafts(src: THREE.WebGLRenderTarget): number {
    const S = this.finish.sun, k = this.finish.shafts;
    if (k < 0.02 || S.z > -0.15 || this.mute.has('shafts')) return 0;
    const u = this.shaftM.uniforms, x = S.x / (-S.z * this.tan.value.x), y = S.y / (-S.z * this.tan.value.y), off = Math.max(Math.abs(x), Math.abs(y));
    if (off > 1.25) return 0;
    u.uSunUv!.value.set(x * 0.5 + 0.5, y * 0.5 + 0.5);
    u.uAspect!.value = this.size.x / this.size.y;
    u.uColor!.value = src.texture;
    this.pass(this.shaftM, this.quarter);
    return k * Math.min(1, (1.25 - off) * 3);
  }

  /** Bloom and tone map from any HDR target to the screen. */
  private develop(src: THREE.WebGLRenderTarget, time: number, shaft = 0, graded = false) {
    let prev = src;
    this.mips.forEach((m, i) => {
      const d = this.downM.uniforms;
      d.uTex!.value = prev.texture;
      (d.uTexel!.value as THREE.Vector2).set(1 / prev.width, 1 / prev.height);
      d.uFirst!.value = i === 0 ? 1 : 0;
      this.pass(this.downM, m);
      prev = m;
    });
    for (let i = this.mips.length - 2; i >= 0; i--) {
      const u = this.upM.uniforms;
      u.uTex!.value = prev.texture;
      u.uBase!.value = this.mips[i]!.texture;
      (u.uTexel!.value as THREE.Vector2).set(1 / prev.width, 1 / prev.height);
      this.pass(this.upM, this.ups[i]!);
      prev = this.ups[i]!;
    }
    const f = this.finalM.uniforms;
    f.uTex!.value = src.texture;
    f.uBloom!.value = prev.texture;
    (f.uTexel!.value as THREE.Vector2).set(1 / this.size.x, 1 / this.size.y);
    f.uExposure!.value = this.exposure;
    f.uGain!.value = graded && !this.mute.has('grade') ? this.finish.gain : 1;
    f.uWarm!.value = graded ? this.finish.warm : 0;
    f.uShaft!.value = shaft;
    f.uShafts!.value = this.quarter.texture;
    f.uTime!.value = time % 3600;
    f.uFade!.value = this.fade;
    f.uWarp!.value = this.warp;
    f.uFlash!.value = this.flash;
    this.pass(this.finalM, null);
  }

  /** For screens that draw their own HDR image, like the galaxy map. */
  renderSimple(scene: THREE.Scene, camera: THREE.Camera, time: number) {
    this.renderer.setRenderTarget(this.ping);
    this.renderer.clear();
    this.renderer.render(scene, camera);
    this.develop(this.ping, time);
  }
}
