import { PLATING } from './early';
import * as THREE from 'three';
import { clamp, damp, lerp, saturate, smoothstep } from '../core/math';
import { Rng } from '../core/rng';
import type { ShipId } from '../universe/arms';
import { CH, type Parts, type Rgb, type Sheet, type Soup, type V, markings, screens, sheet, v3 } from './craft-kit';
import { type LitUniforms, patchLit } from './lit';
import { LIT_PARS, NOISE_GLSL } from './shaders/common';
import type { World } from './world';

/** Everything the game needs of the ship it flies. All positions are in ship axes: nose -Z, up +Y, metres. */
export interface PlayerCraft {
  readonly model: ShipId;
  /** Solid parts. The game sets position (camera-relative) and quaternion. */
  readonly group: THREE.Group;
  /** Plumes, puffs, lights, dust, smoke. Follows `group`. */
  readonly fx: THREE.Group;
  /** Height of the origin above the ground on extended legs. */
  readonly clearance: number;
  readonly eye: THREE.Vector3;
  /** Foot of the way out, on the ground. */
  readonly ramp: THREE.Vector3;
  readonly lampPos: THREE.Vector3;
  /** Muzzles of the fixed guns, and where the turrets sit. */
  readonly guns: readonly THREE.Vector3[];
  readonly turrets: readonly THREE.Vector3[];
  /** Chase camera: how far back and how high. */
  readonly chase: { readonly dist: number; readonly height: number };
  /** Radius of a sphere round the hull. */
  readonly radius: number;
  gear: number;
  throttle: number;
  boost: number;
  pulse: number;
  cockpit: boolean;
  heat: number;
  dust: number;
  /** 0 whole to 1 wrecked: smoke, sparks, scorching. */
  damage: number;
  /** Turns the turrets toward a point in system axes relative to the ship, or null to stow. Keep calling as things move. */
  aim(dir: THREE.Vector3 | null): void;
  /** Muzzle and direction of turret `i` in ship axes; true while it bears on what it was told to aim at. */
  bore(i: number, at: THREE.Vector3, dir: THREE.Vector3): boolean;
  update(dt: number, time: number): void;
  setVisible(on: boolean): void;
  dispose(): void;
}

/** Something that swings on a hinge as the gear comes down. Movers sharing a soup are drawn together. */
export interface Mover { soup: Soup; skin: 'paint' | 'mech'; at: V; axis: 'x' | 'z'; shut: number; open: number; part: 'door' | 'leg' | 'hatch'; /** Out of sight when shut. */ hide?: boolean }
export interface Lamp { p: readonly [number, number, number]; c: Rgb; /** 0 steady, 1 strobe, 2 beacon. */ kind: number; size: number }
/** Turret on a mount: base at the origin, up +Y, barrels toward -Z. The gun soup is drawn about `pivot`. */
export interface TurretKind { head: Soup; gun: Soup; pivot: V; /** Barrel tip ahead of the pivot. */ reach: number }
export interface Mount { at: V; /** Which way is up for it. */ up: V; /** Way it points when idle. */ rest: V; k: number }
export interface Design {
  id: ShipId;
  parts: Parts;
  /** Metres of hull to one repeat of each texture sheet. */
  tile: readonly [number, number];
  number: string;
  name: string;
  clearance: number;
  eye: V;
  ramp: V;
  lamp: V;
  chase: { dist: number; height: number };
  /** Size against the 17 m ship: scales smoke, dust, puffs. */
  k: number;
  movers: Mover[];
  /** Mouths of the engines and radius of the gas. */
  nozzles: { at: V; r: number }[];
  pulse: { at: V; r: number };
  nav: Lamp[];
  /** Two thruster blocks on the starboard side: x, y, z, roll. */
  rcs: readonly (readonly [number, number, number, number])[];
  /** Scale of the re-entry glow across and along, and how far forward it starts. */
  heat: { across: number; along: number; z: number };
  guns: V[];
  turret?: TurretKind;
  mounts: Mount[];
  /** Where smoke comes from once things go badly. */
  wounds: V[];
  /** Radius, when there is more to the ship than its parts. */
  radius?: number;
}

/** Sheets and instrument art are the same on every ship, so each world draws them once and keeps them. */
interface Shared { paint: Sheet; mech: Sheet; art: THREE.Texture; last: THREE.Material[] }
const SHARED = new WeakMap<World, Shared>();
function shared(world: World): Shared {
  let s = SHARED.get(world);
  if (!s) SHARED.set(world, (s = {
    paint: sheet(PLATING[world.quality === 'low' ? 'small' : 'full'], world.tex.detail),
    mech: sheet(PLATING.mech, world.tex.detail),
    art: screens(), last: [],
  }));
  return s;
}

// ---------------------------------------------------------------- effects

/** Hides effects behind solid things: metres to the scene along the camera axis at this pixel. */
const SCENE_Z = /* glsl */ `
uniform highp sampler2D uDepth; uniform float uLogFar; uniform vec2 uRes;
float sceneZ(vec2 uv) { return eyeZ(texture2D(uDepth, uv).r); }
`;
const fxMat = (o: THREE.ShaderMaterialParameters, depth: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, ...o, uniforms: { ...depth, ...o.uniforms } });

const PLUME_VERT = /* glsl */ `
varying vec3 vP, vE, vW; varying float vK;
void main() {
  vK = length(modelMatrix[0].xyz);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = position; vW = w.xyz - cameraPosition;
  vE = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
/** Glowing gas marched through a box behind each nozzle, so it holds up from every side. */
const PLUME_FRAG = /* glsl */ `
varying vec3 vP, vE, vW; varying float vK;
uniform vec3 uBox; uniform float uPow, uBoost, uPulse, uTime, uGain, uR0;
${SCENE_Z}
${NOISE_GLSL}
void main() {
  vec3 rd = normalize(vP - vE);
  vec3 inv = 1.0 / (rd + vec3(1e-6)), a = (vec3(-uBox.x, -uBox.y, 0.0) - vE) * inv, b = (vec3(uBox.x, uBox.y, uBox.z) - vE) * inv;
  vec3 lo = min(a, b), hi = max(a, b);
  float t0 = max(max(lo.x, max(lo.y, lo.z)), 0.0), t1 = min(hi.x, min(hi.y, hi.z));
  float ca = max(-(viewMatrix * vec4(normalize(vW), 0.0)).z, 1e-3);
  t1 = min(t1, sceneZ(gl_FragCoord.xy / uRes) / (ca * vK));
  if (t1 <= t0) discard;
  const int N = 22;
  float dt = (t1 - t0) / float(N), t = t0 + dt * ign(gl_FragCoord.xy + fract(uTime * 13.0) * 61.0);
  float len = mix(1.6, uBox.z * 0.62, uPow * 0.55 + uBoost * 0.45);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < N; i++, t += dt) {
    vec3 p = vE + rd * t;
    float z = p.z, r = length(p.xy), q = z / len;
    if (uPulse > 0.5) {
      // Long-range drive: a tight blue-white filament inside a slowly turning sheath.
      float th = atan(p.y, p.x);
      float w = uR0 * (0.16 + 0.05 * sin(z * 1.7 - uTime * 21.0)) ;
      float core = exp(-r * r / (w * w)) * exp(-q * 1.5) * 2.4;
      float rr = uR0 * (0.95 + 0.10 * z * exp(-q)), sh = exp(-pow((r - rr) / 0.24, 2.0)) * exp(-q * 4.2) * (0.45 + 0.55 * pow(0.5 + 0.5 * sin(th * 5.0 + z * 2.6 - uTime * 16.0), 2.0));
      sum += (vec3(0.62, 0.78, 1.0) * core * 3.4 + vec3(0.22, 0.38, 1.0) * sh * 0.75) * smoothstep(0.0, 0.15, z);
    } else {
      float n = vnoise(vec3(p.xy * 5.0, z * 1.6 - uTime * 26.0));
      float R = uR0 * (0.80 + 0.10 * z) * (0.94 + 0.12 * n);
      float x = r / R;
      float shock = 0.5 + 0.5 * cos(z * 5.4 / uR0 * 0.5);
      shock = pow(shock, 3.0) * exp(-z * 0.42);
      float body = exp(-x * x * 2.6) * exp(-q * 3.0);
      float core = exp(-x * x * (9.0 + 14.0 * (1.0 - shock))) * (0.35 + 1.9 * shock) * exp(-q * 3.6);
      float rim = exp(-pow((x - 0.88) * 5.0, 2.0)) * exp(-q * 4.6) * 0.45;
      sum += vec3(0.20, 0.38, 1.0) * (body * 1.5 + rim * 1.3) + mix(vec3(0.60, 0.74, 1.0), vec3(1.0, 0.9, 0.78), shock) * core * 3.0;
    }
  }
  gl_FragColor = vec4(sum * dt * uPow * uGain, 1.0);
}`;

const SPRITE_VERT = /* glsl */ `
attribute vec3 aAt; attribute vec3 aTint; attribute vec4 aInfo; // size, kind, phase, unused
varying vec2 vQ; varying vec3 vC;
uniform float uTime, uGain;
${SCENE_Z}
void main() {
  vec4 v = viewMatrix * modelMatrix * vec4(aAt, 1.0);
  vec4 c = projectionMatrix * v;
  // Seen or hidden as a whole, judged by five taps around the lamp.
  vec2 uv = c.xy / c.w * 0.5 + 0.5; float seen = 0.0;
  for (int i = 0; i < 5; i++) {
    vec2 o = vec2(i == 1 ? 1.0 : i == 2 ? -1.0 : 0.0, i == 3 ? 1.0 : i == 4 ? -1.0 : 0.0) * 0.05 * projectionMatrix[1][1] / max(-v.z, 0.1);
    seen += step(-v.z - 0.12, sceneZ(uv + o)) * 0.2;
  }
  float t = uTime, on = 1.0;
  if (aInfo.y > 1.5) on = pow(max(0.0, sin(t * 3.1 + aInfo.z)), 12.0);
  else if (aInfo.y > 0.5) { float f = fract(t * 0.72); on = 0.16 + 1.5 * (step(f, 0.045) + step(abs(f - 0.14), 0.0225)); }
  vC = aTint * on * seen * uGain * (v.z < -0.3 ? 1.0 : 0.0);
  vQ = position.xy;
  // Glare holds a little size at range, like a real lamp.
  float s = aInfo.x * (0.35 + 0.012 * -v.z);
  v.xy += position.xy * s;
  gl_Position = projectionMatrix * v;
}`;
const SPRITE_FRAG = /* glsl */ `
varying vec2 vQ; varying vec3 vC;
void main() { float d = length(vQ); if (d > 1.0) discard; float e = 1.0 - d; gl_FragColor = vec4((vC * (exp(-d * d * 90.0) * 6.0 + exp(-d * 7.0) * 0.55) + dot(vC, vec3(0.4)) * exp(-d * d * 260.0) * 6.0) * e, 1.0); }`;

/** Two thruster blocks a side, three jets each: every ship has the same count, so they share a shader. */
const JETS = 12;
const PUFF_VERT = /* glsl */ `
attribute vec3 aAt, aDir; attribute float aJet;
uniform float uJet[${JETS}], uK;
varying vec2 vQ; varying float vA; varying float vZ;
void main() {
  vec3 at = (modelMatrix * vec4(aAt, 1.0)).xyz, d = normalize(mat3(modelMatrix) * aDir);
  float len = 1.5 * uK;
  vec3 p = at + d * len * (position.y * 0.5 + 0.5);
  vec3 side = normalize(cross(d, normalize(cameraPosition - at)));
  p += side * position.x * mix(0.05, 0.42, position.y * 0.5 + 0.5) * uK;
  vQ = position.xy; vA = uJet[int(aJet + 0.5)];
  vec4 v = viewMatrix * vec4(p, 1.0); vZ = -v.z;
  gl_Position = projectionMatrix * v;
}`;
const PUFF_FRAG = /* glsl */ `
varying vec2 vQ; varying float vA; varying float vZ; uniform float uTime, uGain;
${SCENE_Z}
${NOISE_GLSL}
void main() {
  if (vA < 0.01) discard;
  float f = vQ.y * 0.5 + 0.5;
  float a = exp(-vQ.x * vQ.x * 4.0) * pow(1.0 - f, 1.8) * smoothstep(0.0, 0.04, f);
  a *= 0.6 + 0.8 * vnoise(vec3(vQ.x * 3.0, f * 7.0 - uTime * 24.0, uTime));
  a *= smoothstep(-0.05, 0.12, sceneZ(gl_FragCoord.xy / uRes) - vZ);
  gl_FragColor = vec4(vec3(0.8, 0.88, 1.0) * a * vA * 7.0 * uGain, 1.0);
}`;

const HEAT_VERT = /* glsl */ `
varying vec3 vP, vN, vV; varying float vZ;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = position; vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz;
  vec4 v = viewMatrix * w; vZ = -v.z;
  gl_Position = projectionMatrix * v;
}`;
const HEAT_FRAG = /* glsl */ `
varying vec3 vP, vN, vV; varying float vZ; uniform float uHeat, uTime, uGain, uLen;
${SCENE_Z}
${NOISE_GLSL}
void main() {
  float s = (vP.z + 9.9) / uLen;
  float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float th = atan(vP.y * 1.6, vP.x);
  vec2 ring = vec2(cos(th), sin(th));
  float n = vnoise(vec3(ring * 5.0, vP.z * 0.35 - uTime * 14.0)) * 0.65 + vnoise(vec3(ring * 14.0, vP.z * 0.8 - uTime * 30.0)) * 0.35;
  // Brightest just inside the rim, gone at it: gas has no outline.
  float soft = smoothstep(0.0, 0.62, 1.0 - f);
  float a = (f * 0.95 + 0.07) * soft;
  a *= mix(0.9, smoothstep(0.25, 0.8, n) * 1.7, smoothstep(0.0, 0.22, s));
  a *= exp(-s * 2.0) * smoothstep(1.0, 0.5, s);
  float cap = exp(-s * 16.0) * soft;
  vec3 c = mix(vec3(1.0, 0.24, 0.05), vec3(1.0, 0.72, 0.42), clamp(cap * 1.4 + uHeat * 0.35 * n, 0.0, 1.0));
  a *= smoothstep(-0.02, 0.5, sceneZ(gl_FragCoord.xy / uRes) - vZ);
  // Seen from the cabin it washes past without blinding.
  a *= smoothstep(0.3, 5.0, length(vV)) * 0.8 + 0.2;
  gl_FragColor = vec4(c * (a * 9.0 + cap * 1.3) * uHeat * uHeat * uGain, 1.0);
}`;

const DUST_N = 72;
const DUST_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime, uDust, uGround, uK;
varying vec2 vQ; varying float vA, vZ, vS; varying vec3 vL;
${LIT_PARS}
void main() {
  float life = fract(uTime * (0.28 + 0.16 * aSeed.y) + aSeed.x), th = aSeed.z * 6.2832 + aSeed.w * 0.4;
  float r = 1.2 + 13.0 * pow(life, 0.62) * (0.55 + 0.6 * aSeed.w);
  vec3 p = vec3(cos(th) * r, uGround + 0.25 + (0.5 + 2.6 * aSeed.y) * life * life, sin(th) * r);
  vec4 v = viewMatrix * modelMatrix * vec4(p, 1.0);
  float size = mix(0.7, 4.2, life) * uK;
  float a = aSeed.x * 40.0 + life * (aSeed.y - 0.5) * 2.0;
  vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy;
  vQ = position.xy; vS = aSeed.x * 37.0;
  vA = uDust * smoothstep(0.0, 0.08, life) * pow(1.0 - life, 1.5);
  vec3 up = normalize(v.xyz - uPC);
  vL = sunAt(v.xyz) * (0.35 + 0.65 * max(dot(up, uSunV), 0.0)) * 0.3183 + skyAt(v.xyz, up) * 0.3183;
  v.xy += q * size; vZ = -v.z;
  gl_Position = projectionMatrix * v;
}`;
const DUST_FRAG = /* glsl */ `
varying vec2 vQ; varying float vA, vZ, vS; varying vec3 vL; uniform vec3 uCol;
${SCENE_Z}
${NOISE_GLSL}
void main() {
  float d = dot(vQ, vQ); if (d > 1.0 || vA < 0.002) discard;
  float n = vfbm(vec3(vQ * 2.4 + vS, vS), 3);
  float a = (1.0 - d) * smoothstep(0.2, 0.6, n) * vA * 0.95;
  a *= smoothstep(0.0, 1.4, sceneZ(gl_FragCoord.xy / uRes) - vZ) * smoothstep(0.4, 4.0, vZ);
  gl_FragColor = vec4(uCol * vL * (0.8 + 0.5 * n), a);
}`;

/** One quad per entry, with named per-quad attributes. */
function quads(n: number, attrs: Record<string, { size: number; at: (i: number) => readonly number[] }>): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), pos: number[] = [], idx: number[] = [];
  for (let i = 0; i < n; i++) {
    pos.push(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0);
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  for (const [k, a] of Object.entries(attrs)) {
    const d: number[] = [];
    for (let i = 0; i < n; i++) for (let v = 0; v < 4; v++) d.push(...a.at(i));
    g.setAttribute(k, new THREE.Float32BufferAttribute(d, a.size));
  }
  return g;
}

/** Smoke puffs, fire and sparks from the holes, in one draw: premultiplied, so smoke hides and fire adds. */
const HURT_N = 90;
const HURT_VERT = /* glsl */ `
attribute vec4 aSeed; attribute vec4 aAt; // wound, and the damage at which it opens
uniform float uTime, uHurt, uK, uGain;
varying vec2 vQ; varying float vLife, vZ, vS, vOn, vKind; varying vec3 vL;
${LIT_PARS}
void main() {
  bool spark = aSeed.w > 0.66;
  vKind = spark ? 1.0 : 0.0;
  float bad = smoothstep(aAt.w, aAt.w + 0.25, uHurt);
  float rate = spark ? 1.6 + aSeed.y : 0.35 + 0.2 * aSeed.y, life = fract(uTime * rate + aSeed.x), n = floor(uTime * rate + aSeed.x);
  // Sparks come in fits: a wound spits, then sulks.
  float fit = spark ? step(0.45, fract(sin(floor(uTime * 1.7) * 12.9 + aAt.x * 7.1) * 437.5)) : 1.0;
  vec3 r = fract(sin(vec3(n * 1.7 + aSeed.x * 91.0, n * 2.3 + aSeed.y * 57.0, n * 3.1 + aSeed.z * 73.0)) * 4375.85) - 0.5;
  vec3 out3 = normalize(vec3(aAt.xy, 0.0) + vec3(0.0, 0.4, 0.0));
  vec3 vel = spark ? r * 16.0 + out3 * 7.0 + vec3(0.0, 0.0, 5.0) : r * 1.6 + out3 * 0.9 + vec3(0.0, 0.0, 6.5);
  vec3 p = aAt.xyz + r * 0.5 * uK + vel * life * uK * (spark ? 0.45 : 1.6);
  vec4 v = viewMatrix * modelMatrix * vec4(p, 1.0);
  vQ = position.xy; vLife = life; vS = aSeed.x * 37.0 + n; vOn = bad * fit;
  if (spark) {
    vec3 d = mat3(viewMatrix) * mat3(modelMatrix) * vel;
    vec2 a = normalize(d.xy + vec2(1e-4)), b = vec2(-a.y, a.x);
    v.xy += (a * position.x * 0.32 + b * position.y * 0.022) * uK * (1.0 - 0.6 * life);
  } else {
    float a = aSeed.x * 40.0 + life * (aSeed.y - 0.5) * 3.0;
    v.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * mix(0.35, 2.5, pow(life, 0.7)) * uK;
  }
  vL = sunAt(v.xyz) * 0.22 + skyAt(v.xyz, normalize(v.xyz - uPC)) * 0.3183;
  vZ = -v.z;
  gl_Position = projectionMatrix * v;
}`;
const HURT_FRAG = /* glsl */ `
varying vec2 vQ; varying float vLife, vZ, vS, vOn, vKind; varying vec3 vL; uniform float uK, uGain, uHurt;
${SCENE_Z}
${NOISE_GLSL}
void main() {
  float d = dot(vQ, vQ); if (d > 1.0 || vOn < 0.01) discard;
  float soft = smoothstep(0.0, 0.5 * uK, sceneZ(gl_FragCoord.xy / uRes) - vZ + 0.15 * uK) * smoothstep(0.3, 2.0, vZ);
  if (vKind > 0.5) {
    float a = (1.0 - d) * (1.0 - vLife) * vOn * soft;
    gl_FragColor = vec4(mix(vec3(1.0, 0.32, 0.06), vec3(1.0, 0.85, 0.6), a) * a * 14.0 * uGain, 0.0);
    return;
  }
  float n = vfbm(vec3(vQ * 1.9 + vS, vS + vLife * 1.5), 3);
  float a = (1.0 - d) * smoothstep(0.22, 0.62, n) * smoothstep(0.0, 0.06, vLife) * pow(1.0 - vLife, 1.3) * vOn * soft * 0.9;
  float hot = smoothstep(0.35, 0.0, vLife) * smoothstep(0.45, 0.85, uHurt) * smoothstep(0.35, 0.7, n);
  gl_FragColor = vec4(vec3(0.16, 0.15, 0.14) * vL * a * (0.7 + 0.6 * n) + vec3(1.0, 0.30, 0.05) * hot * a * 5.0 * uGain, a);
}`;

const GUN_UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), UNIT_X = new THREE.Vector3(1, 0, 0), UNIT_Z = new THREE.Vector3(0, 0, 1);

/** Where a ship is shown and what lights it. The game's own scene unless told otherwise. */
export interface Stage { scene: THREE.Scene; fx: THREE.Scene; lit: LitUniforms }

/** A design made real: meshes, effects, moving parts and wear. */
export class Rig implements PlayerCraft {
  readonly group = new THREE.Group();
  readonly fx = new THREE.Group();
  readonly model: ShipId;
  readonly clearance: number;
  readonly eye: V;
  readonly ramp: V;
  readonly lampPos: V;
  readonly guns: readonly V[];
  readonly turrets: readonly V[];
  readonly chase: { dist: number; height: number };
  readonly radius: number;
  gear = 1;
  throttle = 0;
  boost = 0;
  pulse = 0;
  cockpit = false;
  heat = 0;
  dust = 0;
  damage = 0;

  protected lv = { value: [1, 0, 0, 1, 1, 1] };
  /** A breath of light on the dark side, so the hull never becomes a hole in the sky. */
  private fill = { value: 0.1 };
  private hurt = { value: 0 };
  private k: { value: number };
  protected time = { value: 0 };
  protected gain = { value: 1 };
  private glass!: THREE.Mesh;
  protected mechMat!: THREE.MeshStandardMaterial;
  protected screenMat!: THREE.MeshStandardMaterial;
  private movers: { mesh: THREE.InstancedMesh; list: Mover[] }[] = [];
  private moved = -1;
  private heads: THREE.InstancedMesh | null = null;
  private barrels: THREE.InstancedMesh | null = null;
  private mounts: { q: THREE.Quaternion; back: THREE.Quaternion; yaw: number; pitch: number; yaw0: number; on: boolean }[] = [];
  private target: V | null = null;
  private settled = false;
  private jet = { value: new Array<number>(JETS).fill(0) };
  private jetList: { p: V; d: V }[];
  private plumes: THREE.Mesh[] = [];
  private plumeU = { uPow: { value: 0 }, uBoost: { value: 0 } };
  private pulseU = { uPow: { value: 0 }, uBoost: { value: 0 } };
  private pulseMesh!: THREE.Mesh;
  private puffs!: THREE.Mesh;
  private lights!: THREE.Mesh;
  private heatMesh!: THREE.Mesh;
  private heatU = { value: 0 };
  private dustMesh!: THREE.Mesh;
  private hurtMesh!: THREE.Mesh;
  private dustU: { uDust: { value: number }; uGround: { value: number }; uCol: { value: THREE.Color } };
  private lastQ: THREE.Quaternion | null = null;
  private spin = v3(0, 0, 0);
  private turning = v3(0, 0, 0);
  private spool = 0;
  private tq = new THREE.Quaternion();
  private tr = new THREE.Quaternion();
  private tv = v3(0, 0, 0);
  private tw = v3(0, 0, 0);
  private tm = new THREE.Matrix4();
  private mats: THREE.Material[] = [];
  private geos: THREE.BufferGeometry[] = [];
  private decals: THREE.Texture | null = null;

  constructor(protected world: World, private design: Design, protected stage: Stage = { scene: world.scene, fx: world.fx, lit: world.self }) {
    const D = design, P = D.parts;
    this.model = D.id;
    this.clearance = D.clearance;
    this.eye = D.eye;
    this.ramp = D.ramp;
    this.lampPos = D.lamp;
    this.guns = D.guns;
    this.turrets = D.mounts.map((m) => m.at);
    this.chase = D.chase;
    this.k = { value: D.k };
    this.dustU = { uDust: { value: 0 }, uGround: { value: -D.clearance / D.k }, uCol: { value: new THREE.Color(0.4, 0.33, 0.26) } };
    this.jetList = D.rcs.flatMap(([x, y, z, r]) => [-1, 1].flatMap((s) => [[1, 0], [0, 1], [0, -1]].map(([a, b]) => {
      const c = Math.cos(r), n = Math.sin(r), dx = a! * c - b! * n, dy = a! * n + b! * c;
      return { p: v3(s * (x + dx * 0.18 * D.k), y + dy * 0.18 * D.k, z), d: v3(s * dx, dy, 0) };
    })));
    let r2 = 0;
    for (const s of [P.paint, P.mech]) for (let i = 0; i < s.p.length; i += 3) r2 = Math.max(r2, s.p[i]! ** 2 + s.p[i + 1]! ** 2 + s.p[i + 2]! ** 2);
    this.radius = D.radius ?? Math.sqrt(r2);

    const art = shared(world);
    const paint = this.solid(art.paint, 'ship-paint', 'vec3(0.34, 0.335, 0.325)', 1.07), mech = this.solid(art.mech, 'ship-mech', 'vec3(0.3, 0.29, 0.27)', 1.1);
    this.mesh(P.paint.build(D.tile[0]), paint).name = 'hull';
    this.mesh(P.mech.build(D.tile[1]), mech).name = 'mech';

    this.mechMat = mech;

    if (P.decal.p.length) this.decals = markings(D.number, D.name);
    const decal = this.keep(patchLit(new THREE.MeshStandardMaterial({ map: this.decals, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.6, metalness: 0.05 }), stage.lit, { key: 'ship-decal' }));
    const dm = this.mesh(P.decal.build(1), decal);
    dm.castShadow = false;
    dm.renderOrder = 1;

    // Tinted canopy: near-opaque smoke from outside, with whatever light the sky gives at a glancing angle.
    this.glass = this.mesh(P.glass.build(5), this.keep(patchLit(new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.06, metalness: 0, transparent: true, opacity: 1 }), stage.lit, {
      key: 'ship-glass',
      normal: `float fres = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 4.0);
        diffuseColor.a = mix(0.62, 0.97, fres); diffuseColor.rgb = mix(vec3(0.012, 0.010, 0.008), vec3(0.06, 0.05, 0.035), fres);`,
      emissive: 'totalEmissiveRadiance += vec3(1.0, 0.86, 0.66) * skyAt(-vViewPosition, reflect(-normalize(vViewPosition), normal)) * (0.03 + 0.6 * fres);',
    })));
    this.glass.castShadow = false;
    this.glass.renderOrder = 2;

    this.screenMat = this.keep(patchLit(new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.25, metalness: 0, emissive: 0xffffff, emissiveMap: art.art }), stage.lit, { key: 'ship-screen' }));
    this.mesh(P.screen.build(1), this.screenMat).castShadow = false;

    // Undercarriage and hatches, one draw for each kind of part.
    const kinds = new Map<Soup, Mover[]>();
    for (const m of D.movers) kinds.set(m.soup, [...(kinds.get(m.soup) ?? []), m]);
    for (const [soup, list] of kinds) {
      const p = list[0]!.skin === 'paint';
      this.movers.push({ mesh: this.many(soup.build(D.tile[p ? 0 : 1]), p ? paint : mech, list.length), list });
    }
    if (D.turret && D.mounts.length) {
      this.heads = this.many(D.turret.head.build(D.tile[1]), mech, D.mounts.length);
      this.barrels = this.many(D.turret.gun.build(D.tile[1]), mech, D.mounts.length);
      for (const m of D.mounts) {
        const q = new THREE.Quaternion().setFromUnitVectors(GUN_UP, m.up), back = q.clone().invert(), f = m.rest.clone().applyQuaternion(back);
        const yaw = Math.atan2(-f.x, -f.z);
        this.mounts.push({ q, back, yaw, pitch: 0, yaw0: yaw, on: false });
      }
    }
    this.buildFx();
    this.stage.scene.add(this.group);
    this.stage.fx.add(this.fx);
  }

  protected keep<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }
  protected mesh(g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh {
    const o = new THREE.Mesh(g, m);
    this.geos.push(g);
    o.castShadow = o.receiveShadow = true;
    this.group.add(o);
    return o;
  }
  private many(g: THREE.BufferGeometry, m: THREE.Material, n: number): THREE.InstancedMesh {
    const o = new THREE.InstancedMesh(g, m, n);
    this.geos.push(g);
    o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    this.group.add(o);
    return o;
  }

  private solid(sh: Sheet, key: string, bare: string, from: number): THREE.MeshStandardMaterial {
    return this.keep(patchLit(new THREE.MeshStandardMaterial({ ...sh, vertexColors: true, roughness: 1, metalness: 1 }), this.stage.lit, {
      key,
      uniforms: { uLv: this.lv, uFill: this.fill, uHurt: this.hurt, uK: this.k },
      vertPars: 'attribute float aWear; attribute vec4 aGlow; varying float vWear; varying vec3 vGlow, vHull; uniform float uLv[6];',
      vertBegin: 'vWear = aWear; vGlow = aGlow.rgb * uLv[int(aGlow.a + 0.5)]; vHull = position;',
      fragPars: 'varying float vWear; varying vec3 vGlow, vHull; uniform float uFill, uHurt, uK; float ember = 0.0;',
      // Paint rubs through to primer, then metal, along the edges that get touched. Damage burns it off in patches.
      rough: `float wearAt = vWear + (texelRoughness.r - 0.5) * 2.1;
        float primer = smoothstep(${from.toFixed(2)}, ${(from + 0.07).toFixed(2)}, wearAt), bare = smoothstep(${(from + 0.12).toFixed(2)}, ${(from + 0.2).toFixed(2)}, wearAt);
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, diffuseColor.rgb * 0.45 + vec3(0.05), primer * 0.7), ${bare}, bare);
        roughnessFactor = mix(roughnessFactor, 0.36, bare);
        if (uHurt > 0.02) {
          vec2 at = (vHull.zy + vHull.x * vec2(0.37, 0.71)) / uK;
          float n = texture2D(roughnessMap, at * 0.055).r * 0.7 + texture2D(roughnessMap, at * 0.23).r * 0.3;
          float edge = 0.86 - 0.42 * uHurt, burn = smoothstep(edge, edge + 0.1, n);
          diffuseColor.rgb *= 1.0 - 0.9 * burn;
          roughnessFactor = mix(roughnessFactor, 0.95, burn);
          ember = smoothstep(0.35, 1.0, uHurt) * smoothstep(edge + 0.13, edge + 0.19, n) * smoothstep(0.5, 0.75, texelRoughness.r + 0.12);
        }`,
      normal: 'metalnessFactor = mix(metalnessFactor, 0.6, bare);',
      emissive: 'totalEmissiveRadiance += vGlow + diffuseColor.rgb * uFill * (0.7 + 0.3 * normal.y) + vec3(1.0, 0.22, 0.03) * ember * uFill * 14.0;',
    }));
  }

  private buildFx() {
    const D = this.design, depth = this.world.pipe.depthUniforms;
    const put = (g: THREE.BufferGeometry, m: THREE.ShaderMaterialParameters) => {
      const o = new THREE.Mesh(g, this.keep(fxMat(m, depth)));
      this.geos.push(g);
      this.add(o);
      return o;
    };
    // One flame shape, sized by its mesh: 0.56 m of gas at scale 1.
    const plume = (len: number, r0: number, u: { uPow: THREE.IUniform; uBoost: THREE.IUniform }, pulse: number) => {
      const g = new THREE.BoxGeometry(3, 3, len);
      g.translate(0, 0, len / 2);
      return put(g, { vertexShader: PLUME_VERT, fragmentShader: PLUME_FRAG, side: THREE.BackSide, uniforms: { ...u, uBox: { value: v3(1.5, 1.5, len) }, uPulse: { value: pulse }, uTime: this.time, uGain: this.gain, uR0: { value: r0 } } });
    };
    D.nozzles.forEach((n, i) => {
      const m = i ? this.add(new THREE.Mesh(this.plumes[0]!.geometry, this.plumes[0]!.material)) : plume(12, 0.56, this.plumeU, 0);
      m.position.copy(n.at);
      m.scale.setScalar(n.r / 0.56);
      this.plumes.push(m);
    });
    this.pulseMesh = plume(26, 0.5, this.pulseU, 1);
    this.pulseMesh.position.copy(D.pulse.at);
    this.pulseMesh.scale.setScalar(D.pulse.r / 0.5);

    this.lights = put(quads(D.nav.length, {
      aAt: { size: 3, at: (i) => D.nav[i]!.p },
      aTint: { size: 3, at: (i) => D.nav[i]!.c },
      aInfo: { size: 4, at: (i) => [D.nav[i]!.size, D.nav[i]!.kind, i * 1.7, 0] },
    }), { vertexShader: SPRITE_VERT, fragmentShader: SPRITE_FRAG, uniforms: { uTime: this.time, uGain: this.gain } });

    const J = this.jetList;
    this.puffs = put(quads(J.length, {
      aAt: { size: 3, at: (i) => J[i]!.p.toArray() },
      aDir: { size: 3, at: (i) => J[i]!.d.toArray() },
      aJet: { size: 1, at: (i) => [i] },
    }), { vertexShader: PUFF_VERT, fragmentShader: PUFF_FRAG, side: THREE.DoubleSide, uniforms: { uJet: this.jet, uTime: this.time, uGain: this.gain, uK: this.k } });

    // Shock layer: a blunt shell standing off the nose and trailing past the tail.
    const len = 21, prof = Array.from({ length: 30 }, (_, i) => {
      const s = (i / 29) ** 1.7;
      return new THREE.Vector2(0.02 + 4.9 * Math.pow(s, 0.52), s * len);
    });
    const hg = new THREE.LatheGeometry(prof, 48);
    hg.rotateX(Math.PI / 2);
    hg.scale(1, 0.62, 1);
    hg.translate(0, -0.2, -9.9);
    hg.computeVertexNormals();
    this.heatMesh = put(hg, { vertexShader: HEAT_VERT, fragmentShader: HEAT_FRAG, side: THREE.DoubleSide, uniforms: { uHeat: this.heatU, uTime: this.time, uGain: this.gain, uLen: { value: len } } });
    this.heatMesh.scale.set(D.heat.across, D.heat.across, D.heat.along);
    this.heatMesh.position.z = D.heat.z + 9.9 * D.heat.along;

    const rng = new Rng(5), seeds = Array.from({ length: Math.max(DUST_N, HURT_N) }, () => [rng.next(), rng.next(), rng.next(), rng.next()]);
    this.dustMesh = put(quads(DUST_N, { aSeed: { size: 4, at: (i) => seeds[i]! } }), {
      vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, blending: THREE.NormalBlending, uniforms: { ...this.stage.lit, ...this.dustU, uTime: this.time, uK: this.k },
    });
    this.dustMesh.scale.setScalar(D.k);
    this.dustMesh.renderOrder = -1;
    this.hurtMesh = put(quads(HURT_N, {
      aSeed: { size: 4, at: (i) => seeds[i]! },
      aAt: { size: 4, at: (i) => [...D.wounds[i % D.wounds.length]!.toArray(), 0.18 + (0.55 * (i % D.wounds.length)) / D.wounds.length] },
    }), {
      vertexShader: HURT_VERT, fragmentShader: HURT_FRAG, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...this.stage.lit, uTime: this.time, uGain: this.gain, uHurt: this.hurt, uK: this.k },
    });
  }
  private add(m: THREE.Mesh): THREE.Mesh {
    m.frustumCulled = false;
    this.fx.add(m);
    return m;
  }

  setVisible(on: boolean) {
    this.group.visible = this.fx.visible = on;
  }

  aim(dir: V | null) {
    if (dir) (this.target ??= v3(0, 0, 0)).copy(dir);
    else this.target = null;
  }

  bore(i: number, at: V, dir: V): boolean {
    const t = this.design.turret, m = this.mounts[i], w = this.design.mounts[i];
    if (!t || !m || !w) return false;
    this.tq.setFromAxisAngle(GUN_UP, m.yaw);
    dir.set(0, Math.sin(m.pitch), -Math.cos(m.pitch));
    at.copy(t.pivot).addScaledVector(dir, t.reach).multiplyScalar(w.k).applyQuaternion(this.tq).applyQuaternion(m.q).add(w.at);
    dir.applyQuaternion(this.tq).applyQuaternion(m.q);
    return m.on;
  }

  update(dt: number, time: number): void {
    const g = this.group, w = this.world;
    this.fx.position.copy(g.position);
    this.fx.quaternion.copy(g.quaternion);
    this.fx.visible = g.visible;
    this.time.value = time % 1000;
    // Lamps and flames keep their look while the eye adapts.
    const eye = clamp(0.36 / Math.max(w.pipe.exposure, 0.05), 0.25, 1.4);
    this.gain.value = eye;
    this.spool += (this.throttle - this.spool) * damp(5, dt);
    this.hurt.value = saturate(this.damage);

    // Hurt engines cough.
    const cough = 1 - 0.55 * smoothstep(0.55, 1, this.damage) * smoothstep(0.3, 0.9, Math.sin(time * 9.1) * Math.sin(time * 5.3) + 0.4);
    const flick = (1 + 0.05 * Math.sin(time * 61) * Math.sin(time * 37)) * cough;
    const lv = this.lv.value;
    this.fill.value = 0.11 * eye;
    lv[CH.steady] = eye;
    lv[CH.engine] = (0.05 + this.spool * 0.85 + this.boost * 0.7) * flick * eye * 1.5;
    lv[CH.pulse] = (0.04 + this.pulse * 1.6) * eye;
    lv[CH.gear] = smoothstep(0.3, 1, this.gear) * eye;
    lv[CH.cabin] = eye;
    lv[CH.window] = eye * (this.damage > 0.5 && Math.sin(time * 23) * Math.sin(time * 7.7) > 1.1 - this.damage * 0.9 ? 0.15 : 1);
    this.screenMat.emissiveIntensity = 0.75 * eye * (1 + 0.015 * Math.sin(time * 47));
    this.glass.visible = !this.cockpit;

    this.swing();
    this.train(dt);

    const air = this.spool > 0.01 || this.boost > 0.01;
    for (const m of this.plumes) m.visible = air;
    this.plumeU.uPow.value = saturate(this.spool * (0.85 + 0.15 * flick) + this.boost * 0.35) * cough;
    this.plumeU.uBoost.value = this.boost;
    this.pulseMesh.visible = this.pulse > 0.01;
    this.pulseU.uPow.value = this.pulse;
    this.pulseU.uBoost.value = this.pulse;
    this.lights.visible = !this.cockpit;
    this.heatMesh.visible = this.heat > 0.01;
    this.heatU.value = this.heat;
    this.hurtMesh.visible = this.damage > 0.18 && !this.cockpit;
    this.jets(dt);
    this.kickDust();
  }

  /** Doors lead, legs follow; the hatch comes down last. */
  private swing() {
    if (this.gear === this.moved) return;
    this.moved = this.gear;
    const go = { door: smoothstep(0, 0.35, this.gear), leg: smoothstep(0.2, 0.9, this.gear), hatch: smoothstep(0.55, 1, this.gear) };
    for (const { mesh, list } of this.movers) {
      list.forEach((m, i) => mesh.setMatrixAt(i, this.tm.compose(m.at, this.tq.setFromAxisAngle(m.axis === 'x' ? UNIT_X : UNIT_Z, lerp(m.shut, m.open, go[m.part])), ONE)));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = list[0]!.part === 'leg' ? this.gear > 0.02 : !list[0]!.hide || go[list[0]!.part] > 0.01;
    }
  }

  /** Turrets slew toward the target, or home again when there is none or it is under the deck. */
  private train(dt: number) {
    if (!this.heads || !this.barrels || (!this.target && this.settled)) return;
    const t = this.design.turret!, step = 2.4 * dt;
    if (this.target) this.tq.copy(this.group.quaternion).invert();
    const local = this.target && this.tw.copy(this.target).applyQuaternion(this.tq);
    let still = true;
    this.design.mounts.forEach((w, i) => {
      const m = this.mounts[i]!;
      let yaw = m.yaw0, pitch = 0;
      m.on = false;
      if (local) {
        const p = this.tv.copy(local).sub(w.at).applyQuaternion(m.back), y = p.y / w.k - t.pivot.y, e = Math.atan2(y * w.k, Math.hypot(p.x, p.z));
        if (e > -0.12 && e < 1.45) {
          yaw = Math.atan2(-p.x, -p.z);
          pitch = e;
          m.on = true;
        }
      }
      const dy = Math.atan2(Math.sin(yaw - m.yaw), Math.cos(yaw - m.yaw)), dp = pitch - m.pitch;
      m.yaw += clamp(dy, -step, step);
      m.pitch += clamp(dp, -step, step);
      if (Math.abs(dy) > step + 1e-4 || Math.abs(dp) > step + 1e-4) still = m.on = false;
      const q = this.tr.setFromAxisAngle(GUN_UP, m.yaw).premultiply(m.q), s = this.tv.setScalar(w.k);
      this.heads!.setMatrixAt(i, this.tm.compose(w.at, q, s));
      const at = t.pivot.clone().multiplyScalar(w.k).applyQuaternion(q).add(w.at);
      this.barrels!.setMatrixAt(i, this.tm.compose(at, q.multiply(this.tq.setFromAxisAngle(UNIT_X, m.pitch)), s));
    });
    this.settled = !this.target && still;
    this.heads.instanceMatrix.needsUpdate = this.barrels.instanceMatrix.needsUpdate = true;
  }

  /** Thruster puffs follow the ship's own turning, whoever is steering. */
  private jets(dt: number) {
    const q = this.group.quaternion, u = this.jet.value;
    this.lastQ ??= q.clone();
    if (dt > 1e-4) {
      this.tq.copy(this.lastQ).invert().multiply(q);
      if (this.tq.w < 0) this.tq.set(-this.tq.x, -this.tq.y, -this.tq.z, -this.tq.w);
      const spin = this.tv.set(this.tq.x, this.tq.y, this.tq.z).multiplyScalar(2 / dt).clampLength(0, 4);
      const push = spin.clone().sub(this.spin).divideScalar(dt).clampLength(0, 12);
      this.spin.copy(spin);
      this.turning.lerp(push, damp(9, dt));
    }
    this.lastQ.copy(q);
    let any = false;
    this.jetList.forEach((j, i) => {
      const torque = this.tv.copy(j.d).cross(j.p).dot(this.turning) / this.k.value;
      const want = smoothstep(1.2, 9, torque);
      u[i] = Math.max(want, u[i]! * Math.exp(-dt * 7));
      if (u[i]! > 0.01) any = true;
    });
    this.puffs.visible = any;
  }

  private kickDust() {
    const w = this.world, n = w.nearest, on = this.dust > 0.01 && !!n && !n.giant;
    this.dustMesh.visible = on;
    if (!on) return;
    const at = this.tv.copy(this.group.position).add(w.camPos), up = at.clone().sub(n.pos), r = up.length();
    const h = r - n.def.radius - Math.max(n.groundHeight(at), n.def.ocean ? 0 : -1e9);
    up.divideScalar(r);
    // Rings spread over the ground itself, however the ship is tilted.
    this.dustMesh.quaternion.copy(this.group.quaternion).invert().multiply(this.tq.setFromUnitVectors(v3(0, 1, 0), up));
    this.dustU.uGround.value = -h / this.k.value;
    this.dustU.uDust.value = this.dust * (1 - smoothstep(25, 60, h / this.k.value));
    const p = n.def.palette, wet = n.def.ocean && n.groundHeight(at) < 0;
    if (wet) this.dustU.uCol.value.setRGB(0.75, 0.8, 0.85);
    else this.dustU.uCol.value.setRGB(...p.sand).lerp(new THREE.Color(...p.rock), 0.35).lerp(new THREE.Color(0.8, 0.76, 0.7), 0.35);
  }

  /** Frees everything but the texture sheets, which the next ship will want. */
  dispose() {
    this.stage.scene.remove(this.group);
    this.stage.fx.remove(this.fx);
    for (const g of this.geos) g.dispose();
    for (const { mesh } of this.movers) mesh.dispose();
    this.heads?.dispose();
    this.barrels?.dispose();
    this.decals?.dispose();
    // The last ship's materials outlive it by one swap: they keep the compiled shaders alive for its successor.
    const s = shared(this.world);
    for (const m of s.last) m.dispose();
    s.last = this.mats;
  }
}
