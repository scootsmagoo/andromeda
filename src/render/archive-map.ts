import * as THREE from 'three';
import { TAU, hex, smoothstep, type Rgb } from '../core/math';
import { Rng } from '../core/rng';
import { FACTIONS, holdAt } from '../universe/civ';
import { armStrength } from '../universe/galaxy';
import { LAMP_GLSL, type Uniforms } from './archive-look';
import { BRIDGE, GATE, HALL, MAP, STAGE } from './archive-plan';
import { DEPTH_GLSL } from './shaders/common';
import { GALAXY_GLSL } from './shaders/galaxy';
import type { World } from './world';

/** The Map: the game's own galaxy, hung in a dark hall. Haze and dust are marched through the density model; the stars are grains that can be walked up to. */

/** Thousands of light years in the whole radius of it. */
const KLY = 80;
/** Metres for a thousand light years. */
export const SCALE = MAP.r / KLY;
export const GRAINS = 64000;

/** Grains of the Map, in thousands of light years, and how old and which one each is: the same disc, arms, ring and core as `starDensity`. */
export function grains(n: number, seed: number): { at: Float32Array; kind: Float32Array } {
  const r = new Rng(seed), at = new Float32Array(n * 3), kind = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    let x = 0, y = 0, z = 0, warm = 0;
    if (r.next() < 0.17) {
      // The core: an exponential ball, a little flattened.
      const d = -1.75 * Math.log(Math.max(1e-6, r.next() * r.next() * r.next())), u = r.range(-1, 1), a = r.range(0, TAU), s = Math.sqrt(1 - u * u);
      x = Math.cos(a) * s * d; z = Math.sin(a) * s * d; y = u * d * 0.62; warm = 1;
    } else for (;;) {
      const d = -20 * Math.log(Math.max(1e-6, r.next() * r.next())), a = r.range(0, TAU);
      if (d > 82) continue;
      const arm = armStrength(d, a), ring = Math.exp(-(((d - 33) / 6) ** 2));
      // Arms count for more here than their share of stars: they are what the eye reads.
      if (r.next() * 2.3 > (0.16 + 1.35 * arm + 0.75 * ring) * (1 - smoothstep(66, 82, d))) continue;
      x = Math.cos(a) * d; z = Math.sin(a) * d; y = 0.34 * Math.log(Math.max(1e-5, r.next())) * (r.chance(0.5) ? 1 : -1);
      warm = r.next() < 0.45 - 0.4 * arm ? 0.8 : 0.15 * r.next();
      break;
    }
    at.set([x, y, z], i * 3);
    kind.set([warm, r.next()], i * 2);
  }
  return { at, kind };
}

export interface LivingLight { p: [number, number, number]; c: Rgb; t: number; s: number }
/** What was not on it: worlds with somebody at home, in the colours of the five peoples. Capitals come first. */
export function livingLights(seed: number, n = 420): LivingLight[] {
  const r = new Rng(seed), out: LivingLight[] = FACTIONS.map((f, i) => ({ p: [f.seat[0] / 1000, 0.25, f.seat[2] / 1000], c: hex(f.css), t: 0.3 + i * 0.75, s: 2.6 }));
  for (let tries = 0; out.length < n && tries < 40000; tries++) {
    const d = 78 * Math.sqrt(r.next()), a = r.range(0, TAU), x = Math.cos(a) * d, z = Math.sin(a) * d, h = holdAt([x * 1000, 0, z * 1000]);
    if (!h.faction || r.next() > h.strength * (0.25 + 0.75 * armStrength(d, a))) continue;
    // Spreading outward from the capitals, the way they went.
    const s = h.faction.seat, far = Math.hypot(x - s[0] / 1000, z - s[2] / 1000);
    out.push({ p: [x, r.range(-0.3, 0.3), z], c: hex(h.faction.css), t: Math.min(7.6, 1 + h.faction.id * 0.55 + far * 0.055 + r.next() * 1.1), s: r.range(0.75, 1.35) });
  }
  return out;
}

export interface MapUniforms extends Uniforms { uSpin: { value: number }; uFold: { value: number }; uGlow: { value: number }; uNew: { value: number } }

/** Which copy of the Map this is: the thing itself, or what the stage water and the polished floor make of it. */
export type Copy = 'real' | 'water' | 'floor';
const FLIP: Record<Copy, number> = { real: 0, water: HALL.low, floor: 0 };
const FLOOR_GLSL = (copy: Copy) => /* glsl */ `
  float vNear;
  /** How much of this copy reaches the eye along this line, both in deck axes. */
  float seenBy(vec3 eye, vec3 p) {
    vec3 d = p - eye; float len = max(length(d), 0.001), t = eye.y / max(eye.y - p.y, 1e-4), z = eye.z + d.z * t;
    float x = eye.x + d.x * t; bool down = p.y < 0.0 && eye.y > 0.0, floorHit = down && eye.z > ${GATE.z0.toFixed(1)} && z > ${(GATE.z0 - 0.3).toFixed(1)};
    // The bridge and the stage are polished too. They are solid, so there only the stone itself has to be in plain view.
    bool deckHit = down && ((abs(x) < ${BRIDGE.w.toFixed(1)} && z <= ${(GATE.z0 - 0.3).toFixed(1)} && z > ${STAGE.z.toFixed(1)}) || length(vec2(x, z - (${STAGE.z.toFixed(1)}))) < ${STAGE.r.toFixed(1)}); vNear = deckHit ? t : 1.0;
    ${copy === 'real' ? 'return floorHit ? 0.0 : 1.0;' : copy === 'floor' ? 'return floorHit || deckHit ? mirrorF(-d.y / len) * 0.8 : 0.0;' : 'return floorHit ? 0.0 : 0.34 + 0.4 * pow(1.0 - clamp(-d.y / len, 0.0, 1.0), 3.0);'}
  }`;
/** Map axes to deck axes, for one copy. */
function frame(copy: Copy, spin: number, s: number, out: THREE.Matrix4) {
  out.makeTranslation(0, MAP.y, MAP.z).multiply(mm.makeRotationX(MAP.lean)).multiply(mm.makeRotationY(spin)).scale(sc.setScalar(s));
  if (copy !== 'real') out.premultiply(mm.makeScale(1, -1, 1).setPosition(0, 2 * FLIP[copy], 0));
  return out;
}
const mm = new THREE.Matrix4(), sc = new THREE.Vector3();

export class GalaxyMap {
  readonly u: MapUniforms;
  private copies: { copy: Copy; haze: THREE.Mesh; grain: THREE.Points; fresh: THREE.Points; inv: THREE.Matrix4 }[] = [];
  private trash: { dispose(): void }[] = [];
  readonly parts: THREE.Object3D[] = [];

  /** Scattering the grains takes a moment, so it is done a handful at a time. */
  static *make(world: World, shared: Uniforms, seed: number): Generator<void, GalaxyMap> {
    const N = 8, n = GRAINS / N, at = new Float32Array(GRAINS * 3), kind = new Float32Array(GRAINS * 2);
    for (let i = 0; i < N; i++) { const g = grains(n, seed + i * 7919); at.set(g.at, i * n * 3); kind.set(g.kind, i * n * 2); yield; }
    const lights = livingLights(seed); yield;
    return new GalaxyMap(world, shared, { at, kind }, lights);
  }
  private constructor(world: World, shared: Uniforms, G: ReturnType<typeof grains>, L: LivingLight[]) {
    const deep = world.pipe.depthUniforms;
    this.u = { uSpin: { value: 0 }, uFold: { value: 0 }, uGlow: { value: 0 }, uNew: { value: -1 } };
    const g = new THREE.BufferGeometry(), q = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(G.at, 3)); g.setAttribute('aK', new THREE.BufferAttribute(G.kind, 2));
    q.setAttribute('position', new THREE.Float32BufferAttribute(L.flatMap((l) => l.p), 3)); q.setAttribute('aC', new THREE.Float32BufferAttribute(L.flatMap((l) => l.c), 3)); q.setAttribute('aT', new THREE.Float32BufferAttribute(L.flatMap((l) => [l.t, l.s]), 2));
    const box = new THREE.CylinderGeometry(84, 84, 14, 40, 1);
    this.trash.push(g, q, box);
    const steps = Math.round(world.pipe.spec.mapSteps * 0.6), add = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;
    const base = { ...deep, ...shared, ...this.u, uGal: { value: world.sky.gal }, uVol: { value: world.tex.volume } };
    for (const copy of ['real', 'water', 'floor'] as const) {
      const inv = new THREE.Matrix4(), dim = copy === 'real' ? 1 : 0.8;
      const haze = new THREE.Mesh(box, new THREE.ShaderMaterial({
        uniforms: { ...base, uInv: { value: inv } }, side: copy === 'real' ? THREE.BackSide : THREE.FrontSide, ...add, blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: 'varying vec3 vG, vW; varying float vZ; void main() { vG = position; vW = (modelMatrix * vec4(position, 1.0)).xyz; vec4 v = modelViewMatrix * vec4(position, 1.0); vZ = -v.z; gl_Position = projectionMatrix * v; }',
        fragmentShader: /* glsl */ `
          precision highp float; precision highp sampler3D;
          varying vec3 vG, vW; varying float vZ; uniform vec3 uEyeD; uniform vec2 uRes; uniform float uGlow, uFold; uniform mat4 uInv;
          ${DEPTH_GLSL}
          ${LAMP_GLSL}
          ${GALAXY_GLSL}
          ${FLOOR_GLSL(copy)}
          uniform mat4 uFwd;
          float ign2(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
          void main() {
            vec3 ro = (uInv * vec4(uEyeD, 1.0)).xyz, rd = normalize(vG - ro), pd = (uFwd * vec4(vG, 1.0)).xyz;
            float k = seenBy(uEyeD, pd); if (k < 0.002) discard;
            // Behind something: the haze is thin, so one test at the plane of the disc will do.
            float t = abs(rd.y) > 0.02 ? -ro.y / rd.y : dot(vG - ro, rd) * 0.6, z = viewDepth(gl_FragCoord.xy / uRes); t = clamp(t, 0.0, dot(vG - ro, rd));
            float zAt = vZ * clamp(t / max(dot(vG - ro, rd), 0.01), 0.0, 1.0); if (z < zAt * vNear - 0.1) discard;
            vec4 m = galaxyMarch(ro, rd, ${copy === 'real' ? steps : steps >> 1}, 0.25 + 0.5 * ign2(gl_FragCoord.xy));
            vec3 c = galaxyGrade(m.rgb * 1.55, 0.85); c = c / (1.0 + max(c.r, max(c.g, c.b)) * 0.16);
            gl_FragColor = vec4(c * k * uGlow * uGain * 0.95, (1.0 - m.a) * k * 0.6 * min(uGlow * 2.0, 1.0));
          }`,
      }));
      (haze.material as THREE.ShaderMaterial).uniforms.uFwd = { value: new THREE.Matrix4() };
      const grain = new THREE.Points(g, new THREE.ShaderMaterial({
        uniforms: { ...base, uDim: { value: dim } }, ...add,
        vertexShader: /* glsl */ `
          precision highp float;
          attribute vec2 aK; varying vec3 vC; uniform vec3 uEyeD; uniform vec2 uRes; uniform float uGlow, uFold, uDim; uniform sampler2D uGal; uniform mat4 uFwd;
          ${DEPTH_GLSL}
          ${LAMP_GLSL}
          ${FLOOR_GLSL(copy)}
          void main() {
            vec3 g = position.xyz; float r = length(g.xz), size = mix(0.3, 1.0, fract(aK.y * 7.31)); size = 0.045 + 0.10 * pow(size, 6.0) + 0.02 * aK.x;
            // Folding: the rim starts last, and everything goes round as it goes in.
            float f = smoothstep(0.0, 1.0, clamp(uFold * 1.7 - 0.7 * r / 82.0 - 0.06 * aK.y, 0.0, 1.0)), a = f * f * 5.5, c = cos(a), s = sin(a); g = vec3(c * g.x - s * g.z, g.y, s * g.x + c * g.z) * (1.0 - f);
            vec4 tex = textureLod(uGal, position.xz / 170.0 + 0.5, 1.5); vec3 p = (uFwd * vec4(g, 1.0)).xyz; float k = seenBy(uEyeD, p);
            vec4 v = modelViewMatrix * vec4(g, 1.0); gl_Position = projectionMatrix * v; float d = -v.z, m = projectionMatrix[1][1] * uRes.y * 0.5 / max(d, 0.1);
            float px = size * m, w = clamp(px, 1.35, 26.0); gl_PointSize = w; vec2 uv = gl_Position.xy / gl_Position.w * 0.5 + 0.5;
            float seen = step(d * vNear - 0.15, viewDepth(uv)) * step(0.2, d);
            // Close grains stop growing brighter; far ones keep their share of light in fewer pixels.
            float e = min(px * px / (w * w), 1.0) * smoothstep(0.3, 1.6, d), dust = exp(-tex.b * 3.2 * (1.0 - 0.7 * aK.x));
            vec3 old = mix(vec3(1.0, 0.70, 0.40), vec3(1.0, 0.86, 0.66), aK.y), young = mix(vec3(0.50, 0.70, 1.0), vec3(0.92, 0.95, 1.0), aK.y * aK.y); vec3 col = mix(young, old, aK.x);
            col = mix(col, vec3(1.0, 0.36, 0.46), step(0.90, aK.y) * smoothstep(0.01, 0.12, tex.a) * (1.0 - aK.x));
            float tw = 0.86 + 0.14 * sin(uTime * (0.6 + 1.7 * aK.y) + aK.y * 90.0);
            vC = col * e * dust * tw * k * seen * uGlow * uGain * uDim * (1.0 + 1.4 * f) * (0.75 + 6.0 * pow(fract(aK.y * 13.7), 14.0)) * 9.0;
            if (dot(vC, vec3(1.0)) < 0.0004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          }`,
        fragmentShader: 'varying vec3 vC; void main() { vec2 q = gl_PointCoord - 0.5; float d = dot(q, q) * 4.0; if (d > 1.0) discard; gl_FragColor = vec4(vC * (exp(-d * 5.0) - 0.0067), 1.0); }',
      }));
      const fresh = new THREE.Points(q, new THREE.ShaderMaterial({
        uniforms: { ...base, uDim: { value: dim } }, ...add,
        vertexShader: /* glsl */ `
          precision highp float;
          attribute vec3 aC; attribute vec2 aT; varying vec3 vC; uniform vec3 uEyeD; uniform vec2 uRes; uniform float uGlow, uNew, uDim, uFold; uniform mat4 uFwd;
          ${DEPTH_GLSL}
          ${LAMP_GLSL}
          ${FLOOR_GLSL(copy)}
          void main() {
            float t = uNew - aT.x, on = smoothstep(0.0, 0.5, t), pop = exp(-max(t, 0.0) * 2.2) * on; vec3 g = position + vec3(0.0, 0.35, 0.0); vec3 p = (uFwd * vec4(g, 1.0)).xyz;
            vec4 v = modelViewMatrix * vec4(g, 1.0); gl_Position = projectionMatrix * v; float d = -v.z, m = projectionMatrix[1][1] * uRes.y * 0.5 / max(d, 0.1);
            float px = 1.7 * aT.y * (1.0 + 1.1 * pop) * m, w = clamp(px, 5.0, 90.0); gl_PointSize = w; vec2 uv = gl_Position.xy / gl_Position.w * 0.5 + 0.5;
            vC = aC * on * (1.0 + 4.0 * pop) * min(px / w, 1.0) * seenBy(uEyeD, p) * step(d * vNear - 0.3, viewDepth(uv)) * step(0.3, d) * uGain * uDim * (0.93 + 0.07 * sin(uTime * 1.3 + aT.x * 40.0));
            if (on <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          }`,
        // Every one of these is a lamp in somebody's window, so it has a heart and a halo.
        fragmentShader: 'varying vec3 vC; void main() { vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0; if (d > 1.0) discard; float h = exp(-d * d * 60.0) * 22.0 + exp(-d * 6.5) * 1.5 * (1.0 - d); gl_FragColor = vec4(vC * h + vec3(1.0) * dot(vC, vec3(0.33)) * exp(-d * d * 120.0) * 14.0, 1.0); }',
      }));
      for (const m of [haze, grain, fresh]) {
        const mat = m.material as THREE.ShaderMaterial; mat.uniforms.uFwd = (haze.material as THREE.ShaderMaterial).uniforms.uFwd!; m.frustumCulled = false; m.matrixAutoUpdate = false; this.trash.push(mat); this.parts.push(m);
      }
      haze.renderOrder = 1; grain.renderOrder = 2; fresh.renderOrder = 3;
      this.copies.push({ copy, haze, grain, fresh, inv });
    }
  }

  /** `eye` in deck axes. */
  update(eye: THREE.Vector3, on: boolean) {
    const u = this.u, f = u.uFold.value, s = SCALE * Math.max(0.02, 1 - 0.97 * smoothstep(0, 0.75, f));
    for (const c of this.copies) {
      const see = on && u.uGlow.value > 0.002 && (c.copy === 'real' || (c.copy === 'water' ? eye.z < 20 : true)), U = (c.haze.material as THREE.ShaderMaterial).uniforms;
      c.haze.visible = see && f < 0.76; c.grain.visible = see && f < 0.995; c.fresh.visible = see && u.uNew.value >= 0;
      if (!see) continue;
      const M = c.haze.visible ? s : SCALE;
      frame(c.copy, u.uSpin.value, M, c.haze.matrix); c.inv.copy(c.haze.matrix).invert();
      frame(c.copy, u.uSpin.value, SCALE, c.grain.matrix); c.fresh.matrix.copy(c.grain.matrix); (U.uFwd!.value as THREE.Matrix4).copy(c.grain.matrix);
      for (const m of [c.haze, c.grain, c.fresh]) m.matrixWorldNeedsUpdate = true;
    }
  }
  dispose() { for (const t of this.trash) t.dispose(); }
}
