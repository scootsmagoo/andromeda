import * as THREE from 'three';
import { TAU, clamp, lerp } from '../core/math';
import { BREACH_BLAST, type ArmId } from '../universe/smallarms';
import { patchLit, type LitUniforms } from './lit';
import { DEPTH_GLSL, NOISE_GLSL } from './shaders/common';
import type { World } from './world';
import type { Thing } from '../game/munitions';

/** Everything small arms do to the air and the walls: one draw for all the light, smoke and soot, one for spent cases. */

const enum P { Glow, Streak, Smoke, Ring, Star, Scorch, Shell, Light, Drop, Stain, Mist, Flame, Frost, Hole, Bubble, Blade, Shard }
const MOTES = 2600, MARKS = 72, STAINS = 460, CASES = 48, MEAT = 170, WHOLE = MOTES + MARKS + STAINS;

interface Mote {
  kind: P; x: number; y: number; z: number; vx: number; vy: number; vz: number; drag: number; fall: number;
  t: number; dur: number; s0: number; s1: number; r: number; g: number; b: number; alpha: number; seed: number;
  /** Streak: seconds of travel drawn, or a fixed length along (nx, ny, nz). Ring, scorch: facing. Shell: where it was struck. */
  len: number; nx: number; ny: number; nz: number;
  /** Where the ground is, for things that land, and what they leave there: metres across, or less than nothing for how well they bounce. */
  low?: number; spot?: number;
  /** Of one that has no time of its own. */
  age?: number;
}
interface Case { x: number; y: number; z: number; vx: number; vy: number; vz: number; q: THREE.Quaternion; ax: THREE.Vector3; w: number; t: number; s: number; red: number; floor: number }

/** A bit of somebody. Too small to say which bit. */
interface Lump { x: number; y: number; z: number; vx: number; vy: number; vz: number; q: THREE.Quaternion; ax: THREE.Vector3; w: number; t: number; sx: number; sy: number; sz: number; r: number; g: number; b: number; floor: number; rgb: readonly [number, number, number]; hits: number }
/** What each maker's shots look like: linear rgb, thickness of the streak in metres. */
export const SHOT: Record<ArmId, { rgb: readonly [number, number, number]; w: number }> = {
  sidearm: { rgb: [1, 0.56, 0.18], w: 0.016 }, carbine: { rgb: [0.25, 0.68, 1], w: 0.013 }, scatter: { rgb: [1, 0.42, 0.1], w: 0.009 },
  longrifle: { rgb: [0.45, 1, 0.42], w: 0.02 }, arc: { rgb: [0.66, 0.4, 1], w: 0.014 }, breacher: { rgb: [1, 0.5, 0.14], w: 0.05 },
  gatling: { rgb: [1, 0.72, 0.2], w: 0.012 }, lobber: { rgb: [1, 0.55, 0.16], w: 0.04 }, flamer: { rgb: [1, 0.4, 0.08], w: 0.03 }, frost: { rgb: [0.5, 0.86, 1], w: 0.02 }, rail: { rgb: [0.5, 1, 0.5], w: 0.05 },
  swarm: { rgb: [1, 0.6, 0.3], w: 0.02 }, disc: { rgb: [0.72, 0.45, 1], w: 0.02 }, well: { rgb: [0.55, 0.3, 1], w: 0.04 }, shove: { rgb: [1, 0.85, 0.6], w: 0.03 }, lift: { rgb: [1, 0.45, 0.75], w: 0.03 },
};

const VERT = /* glsl */ `
attribute vec4 aA, aB, aC, aD; uniform vec2 uRes;
varying vec2 vQ; varying vec4 vC, vD; varying vec3 vP, vO, vN; varying float vK;
void main() {
  vec3 o = (modelViewMatrix * vec4(aA.xyz, 1.0)).xyz, q; float s = aA.w, kind = aB.w, pix = 2.0 / (projectionMatrix[1][1] * uRes.y);
  vQ = position.xy; vK = kind; vD = aD; vC = vec4(aB.rgb, aC.w); vO = o; vN = mat3(modelViewMatrix) * aC.xyz;
  if (kind == 1.0 || kind == 8.0) {
    vec3 e = vN, side = cross(e, o); float l = length(side), el = max(length(e), 1e-3);
    side = l > 1e-5 ? side / l : vec3(1.0, 0.0, 0.0);
    q = o + e * (position.y * 0.5 + 0.5); float far = max(length(q), 0.05), w = max(s, 1.3 * far * pix); vec3 look = q / far; float foot = length(cross(e / el, look));
    q += side * position.x * w + cross(side, look) * position.y * w * (1.0 - foot);
    vC.rgb *= pow(s / w, 0.7); vD.w = el / w;
  } else if (kind == 3.0 || kind == 5.0 || kind == 9.0 || kind == 15.0) {
    vec3 n = normalize(vN), u = normalize(abs(n.x) < 0.8 ? cross(n, vec3(1.0, 0.0, 0.0)) : cross(n, vec3(0.0, 1.0, 0.0))); vN = n;
    q = o + (u * position.x + cross(n, u) * position.y) * s;
  } else if (kind == 7.0 && length(o) < s * 1.3) {
    // Standing in the light: it may fall on anything in sight.
    vP = vec3(position.xy / vec2(projectionMatrix[0][0], projectionMatrix[1][1]), -1.0); gl_Position = vec4(position.xy, 0.0, 1.0); return;
  } else {
    float w = kind == 7.0 ? s * 1.35 : max(s, 1.1 * length(o) * pix), cs = cos(aC.w * 6.2832), sn = sin(aC.w * 6.2832);
    q = o + vec3((kind == 6.0 ? position.xy * vec2(1.0, 1.65) : kind == 7.0 ? position.xy : mat2(cs, sn, -sn, cs) * position.xy) * w, 0.0);
  }
  vP = q; gl_Position = projectionMatrix * vec4(q, 1.0);
}`;
const FRAG = /* glsl */ `
varying vec2 vQ; varying vec4 vC, vD; varying vec3 vP, vO, vN; varying float vK;
uniform vec2 uRes; uniform float uGain, uTime; uniform vec3 uAmb;
${NOISE_GLSL}
${DEPTH_GLSL}
void main() {
  // vD: alpha, age 0..1, spare, length over width.
  float r = length(vQ), deep = viewDepth(gl_FragCoord.xy / uRes), room = deep + vP.z, age = vD.y; vec3 col = vC.rgb; vec4 o;
  if (vK < 0.5) {
    if (r > 1.0) discard;
    o = vec4(col * (exp(-r * r * 26.0) * 1.8 + exp(-r * 5.0) * 0.4) * (1.0 - r), 0.0) * smoothstep(-0.02, 0.06, room);
  } else if (vK < 1.5) {
    if (room < -0.01) discard;
    float f = vQ.y * 0.5 + 0.5, x = vQ.x, tip = smoothstep(0.0, min(0.5, 1.4 / vD.w), 1.0 - f) * smoothstep(0.0, mix(0.12, 0.7, vD.z), f);
    float core = exp(-x * x * 22.0), coat = exp(-x * x * 4.5) * (1.0 - x * x);
    o = vec4((mix(col, vec3(dot(col, vec3(0.4))), 0.6) * core * 1.7 + col * coat * 0.8) * tip, coat * tip * vD.x);
  } else if (vK < 2.5) {
    if (r > 1.0) discard;
    float n = vnoise(vec3(vQ * 2.2, vC.w * 40.0 + age * 1.4)) * 0.65 + vnoise(vec3(vQ * 5.3, vC.w * 17.0 + age * 2.0)) * 0.35;
    float a = smoothstep(0.32 + age * 0.3, 0.8, n * (1.0 - r * r) * 1.5) * vD.x * smoothstep(0.0, 0.25, room);
    o = vec4((uAmb * 0.35 + col * exp(-age * 7.0)) * a, a);
  } else if (vK < 3.5) {
    float e = (r - 0.82) / 0.1, k = exp(-e * e) * step(r, 1.0) * smoothstep(-0.02, 0.05, room); o = vec4(col * k, 0.0);
  } else if (vK < 4.5) {
    // Four long points and a hot middle.
    if (r > 1.0) discard;
    float a = atan(vQ.y, vQ.x), p = pow(abs(cos(a * 2.0)), 14.0) + 0.55 * pow(abs(cos(a * 2.5 + vC.w * 9.0)), 20.0);
    float k = exp(-r * 13.0) * 3.0 + p * exp(-r * 4.6) * (1.0 - r) * 0.9; o = vec4(mix(col, vec3(1.0), 0.6 * exp(-r * 9.0)) * k, 0.0) * smoothstep(-0.05, 0.1, room);
  } else if (vK < 5.5) {
    // Soot, laid on whatever is really there.
    vec3 p = vP * (deep / -vP.z); float h = dot(p - vO, vN); if (r > 1.0 || abs(h) > 0.07) discard;
    float n = vnoise(vec3(vQ * 4.0, vC.w * 31.0)), k = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.55), pit = smoothstep(0.3, 0.16, r + (n - 0.5) * 0.12);
    float a = max(k * 0.62, pit * 0.92) * vD.x; vec3 hot = col * exp(-vD.z * 3.2) * (pit * 1.8 + 0.25 * smoothstep(0.55, 0.1, r));
    o = vec4(uAmb * 0.02 * a + hot, a);
  } else if (vK < 6.5) {
    // A bubble the shape of a person, lit in rings from where it was struck.
    if (r > 1.0) discard;
    float z = sqrt(1.0 - r * r); vec3 n = vec3(vQ, z); float at = acos(clamp(dot(n, normalize(vN)), -1.0, 1.0)), wave = at - vD.z * 3.4;
    vec2 h = vec2(atan(n.x, n.z) * 6.0, n.y * 6.6); h.x += 0.5 * step(1.0, mod(h.y, 2.0)); vec2 c = abs(fract(h) - 0.5); float cell = smoothstep(0.34, 0.5, max(c.x * 1.1, c.y));
    float rim = pow(1.0 - z, 2.4), ring = exp(-wave * wave * 14.0), spot = exp(-at * at * 5.0) * exp(-vD.z * 4.0);
    o = vec4(col * ((rim * 0.5 + 0.03) * vD.w + (ring * (0.25 + 0.9 * cell) + spot * (0.8 + cell) + rim * 0.35) * vD.x), 0.0) * smoothstep(-0.5, 0.2, room);
  } else if (vK > 7.5) {
    vec3 lamp = uAmb * 1.5 + 0.004;
    if (vK < 8.5) {
      // Wet, and on its way somewhere.
      if (room < -0.02) discard;
      float a = (1.0 - smoothstep(0.55, 1.0, length(vQ))) * vD.x; o = vec4((col * lamp + lamp * 0.05 * smoothstep(0.3, 0.0, length(vQ - vec2(0.3, 0.3)))) * a, a);
    } else if (vK < 9.5) {
      vec3 p = vP * (deep / -vP.z); float h = dot(p - vO, vN); if (r > 1.0 || abs(h) > 0.09) discard;
      vec2 q = vQ; float s = vC.w * 61.0, n = vnoise(vec3(q * 2.6, s)) * 0.6 + vnoise(vec3(q * 7.0, s + 9.0)) * 0.4;
      // One big shape with an uneven edge, and what flew off it.
      float ang = atan(q.y, q.x), ray = vnoise(vec3(cos(ang) * 3.2, sin(ang) * 3.2, s)), body = smoothstep(0.03, -0.03, r - mix(0.72, 0.3 + 0.62 * ray * ray, vD.z) + (n - 0.5) * 0.36);
      vec2 g = q * 6.0 + s, id = floor(g), f = fract(g) - 0.5; float k = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5), dots = step(0.62 + r * 0.25, k) * smoothstep(0.3 * k, 0.3 * k - 0.1, length(f)) * vD.z;
      float a = max(body, dots) * vD.x; if (a < 0.01) discard;
      // Shiny while it is new.
      vec3 V = normalize(-p), nn = normalize(vN + 0.25 * vec3(n - 0.5, 0.5 - n, 0.0)); float sh = pow(1.0 - clamp(dot(V, nn), 0.0, 1.0), 3.0) * 0.5 + 0.04;
      o = vec4((col * lamp * (0.45 + 0.4 * n) + lamp * sh * 0.05 * (1.0 - age * 0.8)) * a, a * 0.97);
    } else if (vK < 10.5) {
      if (r > 1.0) discard;
      float n = vnoise(vec3(vQ * 2.6, vC.w * 40.0 + age)) * 0.6 + vnoise(vec3(vQ * 6.0, vC.w * 11.0)) * 0.4, a = smoothstep(0.3, 0.85, n * (1.0 - r * r) * 1.5) * vD.x * smoothstep(0.0, 0.12, room);
      o = vec4(col * lamp * a, a);
    } else if (vK < 11.5) {
      // Fire: white at the start, orange in the middle, and only smoke by the end.
      if (r > 1.0) discard;
      float n = vnoise(vec3(vQ * 1.9 + vec2(0.0, -age * 2.0), vC.w * 40.0 + age * 3.0)) * 0.6 + vnoise(vec3(vQ * 4.7 + vec2(0.0, -age * 4.0), vC.w * 19.0)) * 0.4;
      float k = smoothstep(0.22 + age * 0.42, 0.75 + age * 0.2, n * (1.0 - r * r) * 1.7) * smoothstep(0.0, 0.2, room), heat = k * (1.0 - age);
      vec3 c = mix(vec3(0.9, 0.1, 0.01), mix(vec3(1.0, 0.42, 0.06), vec3(1.0, 0.86, 0.5), smoothstep(0.5, 0.95, heat)), smoothstep(0.05, 0.5, heat));
      o = vec4(c * heat * col.r * vD.x, k * smoothstep(0.35, 1.0, age) * 0.35 * vD.x);
    } else if (vK < 12.5) {
      if (r > 1.0) discard;
      float n = vnoise(vec3(vQ * 2.4, vC.w * 40.0 + age * 2.0)) * 0.6 + vnoise(vec3(vQ * 7.0, vC.w * 19.0)) * 0.4, k = smoothstep(0.24 + age * 0.2, 0.9, n * (1.0 - r * r) * 1.6) * smoothstep(0.0, 0.2, room) * (1.0 - age);
      vec2 g = vQ * 9.0 + vC.w * 30.0; float spark = step(0.93, fract(sin(dot(floor(g), vec2(12.99, 78.23))) * 43758.5)) * smoothstep(0.25, 0.0, length(fract(g) - 0.5));
      o = vec4((lamp * 0.9 + col * 0.22 / max(uGain, 0.05) * 0.4) * k + col * spark * k * 2.0, k * 0.7) * vD.x;
    } else if (vK < 13.5) {
      // Nothing at all, with a great deal going round it.
      if (r > 1.0) discard;
      float e = r - 0.26, ang = atan(vQ.y, vQ.x), swirl = vnoise(vec3(cos(ang + uTime * 5.0 + 1.4 / (r + 0.1)) * 2.4, sin(ang + uTime * 5.0 + 1.4 / (r + 0.1)) * 2.4, r * 7.0 - uTime * 3.0));
      float rim = exp(-pow(e / 0.03, 2.0)) * 5.0, disk = smoothstep(0.0, 0.05, e) * exp(-e * 5.5) * (0.3 + 1.5 * swirl) * (1.0 - r), dark = smoothstep(0.29, 0.25, r);
      o = vec4((mix(col, vec3(1.0, 0.8, 0.9), exp(-e * 9.0)) * disk * 2.2 + mix(col, vec3(1.0), 0.6) * rim) * vD.x, max(dark, disk * 0.4) * vD.x) * smoothstep(-0.6, 0.1, room);
    } else if (vK < 14.5) {
      if (r > 1.0) discard;
      float z = sqrt(1.0 - r * r), f = pow(1.0 - z, 2.2); vec3 film = 0.5 + 0.5 * cos(6.28 * (f * 1.6 + vnoise(vec3(vQ * 1.6, uTime * 0.6 + vC.w * 9.0)) * 0.9 + vec3(0.0, 0.33, 0.67)));
      o = vec4((film * col * (f * 1.3 + 0.05) + vec3(1.0) * exp(-dot(vQ - vec2(-0.4, 0.45), vQ - vec2(-0.4, 0.45)) * 60.0) * 0.9) * vD.x, f * 0.15) * smoothstep(-0.3, 0.1, room);
    } else if (vK < 15.5) {
      if (r > 1.0 || room < -0.02) discard;
      float ang = atan(vQ.y, vQ.x) + uTime * 38.0, tooth = 0.88 + 0.12 * abs(fract(ang * 1.9099) - 0.5) * 2.0, a = step(r, tooth), ringy = exp(-pow((r - 0.55) / 0.05, 2.0));
      o = vec4((lamp * (0.7 + 0.9 * pow(abs(sin(ang)), 12.0)) + col * ringy * 3.0 + col * smoothstep(0.7, 1.0, r) * 1.2) * a, a);
    } else {
      // Ice, or a biscuit tin's worth of somebody.
      float d = abs(vQ.x) * 0.9 + abs(vQ.y); if (d > 1.0 || room < -0.02) discard;
      float face = vQ.x > vQ.y * 0.4 ? 1.0 : 0.55; o = vec4((lamp * 1.4 + 0.02) * mix(col, vec3(1.0), 0.35) * face + col * 0.05 * smoothstep(0.7, 1.0, d), 0.86) * vD.x;
    }
  } else {
    // Light on the surroundings, worked out from where they are. Their colour is a guess.
    vec3 p = vP * (deep / -vP.z), d = vO - p; float l = length(d), R = vD.w; if (l > R) discard;
    vec3 n = normalize(cross(dFdx(p), dFdy(p))); float k = 1.0 - l / R;
    o = vec4(col * k * k * (0.1 + 0.9 * max(dot(n, d / l), 0.0)) * 0.12 / (0.12 + l * 0.4), 0.0);
    // What is held before the eye pretends to be nearer than it is, and would drown in its own flash.
    o *= mix(0.14, 1.0, smoothstep(0.12, 0.4, deep));
  }
  o.rgb *= (vK > 4.5 && vK < 5.5) || (vK > 7.5 && vK < 10.5) || vK > 15.5 ? vec3(1.0) : vec3(uGain);
  gl_FragColor = o;
}`;

const rnd = (lo: number, hi: number) => lo + (hi - lo) * Math.random();
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

export class Tracers {
  /** Light and smoke; the constructor puts it in the effects scene. Keep both groups where the arena is. */
  readonly fx = new THREE.Group();
  /** Spent cases, in the solid scene. */
  readonly solid = new THREE.Group();
  /** Ground under a point, for cases to land on. */
  floor: (x: number, y: number, z: number) => number | null = () => 0;

  private motes: Mote[] = [];
  private marks: Mote[] = [];
  private mark = 0;
  private stains: Mote[] = [];
  /** Stains out of doors want more colour, or against a sunlit pavement they are only black. */
  rich = 1;
  private stainAt = 0;
  /** A wall behind somebody, if there is one near enough to be spoiled. */
  wall: ((from: THREE.Vector3, dir: THREE.Vector3, max: number) => { d: number; normal: THREE.Vector3 } | null) | null = null;
  /** Blood, or not. */
  static gore = true;
  private cases: Case[] = [];
  private geo = new THREE.InstancedBufferGeometry();
  private at: Record<'aA' | 'aB' | 'aC' | 'aD', THREE.InstancedBufferAttribute>;
  private n = 0;
  private mesh: THREE.Mesh;
  private brass: THREE.InstancedMesh;
  private lumps: Lump[] = [];
  private meat: THREE.InstancedMesh;
  private u = { uGain: { value: 1 }, uTime: { value: 0 }, uAmb: { value: new THREE.Color(0.3, 0.3, 0.3) } };
  private trash: { dispose(): void }[] = [];

  constructor(private world: World, lit: LitUniforms = world.self) {
    const quad = new THREE.PlaneGeometry(2, 2), g = this.geo;
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position!);
    const attr = (k: string) => { const x = new THREE.InstancedBufferAttribute(new Float32Array(WHOLE * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, x); return x; };
    this.at = { aA: attr('aA'), aB: attr('aB'), aC: attr('aC'), aD: attr('aD') };
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...world.pipe.depthUniforms, ...this.u }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.fx.add(this.mesh);
    world.fx.add(this.fx);
    const cg = new THREE.CylinderGeometry(0.0075, 0.0075, 0.034, 8), cm = patchLit(new THREE.MeshStandardMaterial({ color: 0xc08a3c, roughness: 0.3, metalness: 0.7 }), lit);
    this.brass = new THREE.InstancedMesh(cg, cm, CASES);
    this.brass.setColorAt(0, new THREE.Color(1, 1, 1));
    this.brass.count = 0;
    this.brass.frustumCulled = false;
    this.solid.add(this.brass);
    const mg = new THREE.IcosahedronGeometry(1, 1), mp = mg.getAttribute('position'), mm = patchLit(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0 }), lit);
    for (let i = 0; i < mp.count; i++) { const x = mp.getX(i), y = mp.getY(i), z = mp.getZ(i), k = 0.78 + 0.3 * Math.sin(x * 4.1 + y * 6.3) * Math.cos(z * 5.7 - x * 2.2); mp.setXYZ(i, x * k, y * k, z * k); }
    mg.computeVertexNormals();
    this.meat = new THREE.InstancedMesh(mg, mm, MEAT);
    this.meat.setColorAt(0, new THREE.Color(1, 1, 1)); this.meat.count = 0; this.meat.frustumCulled = false; this.meat.receiveShadow = true;
    this.solid.add(this.meat);
    world.scene.add(this.solid);
    this.trash.push(quad, g, m, cg, cm, this.brass, mg, mm, this.meat);
  }

  private mote(kind: P, p: THREE.Vector3, rgb: readonly [number, number, number], k: number, dur: number, s0: number, s1 = s0): Mote {
    const o: Mote = { kind, x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, drag: 0, fall: 0, t: 0, dur, s0, s1, r: rgb[0] * k, g: rgb[1] * k, b: rgb[2] * k, alpha: 0, seed: Math.random(), len: 0, nx: 0, ny: 1, nz: 0 };
    if (this.motes.length < MOTES) this.motes.push(o);
    return o;
  }

  flash(arm: ArmId, pos: THREE.Vector3, dir: THREE.Vector3, mine = false) {
    const { rgb } = SHOT[arm], big = arm === 'flamer' || arm === 'frost' ? 0.3 : arm === 'breacher' || arm === 'rail' || arm === 'swarm' ? 2 : arm === 'lobber' || arm === 'well' ? 1.7 : arm === 'gatling' ? 1.15 : arm === 'scatter' ? 1.6 : arm === 'longrifle' ? 1.5 : arm === 'arc' ? 0.5 : arm === 'carbine' ? 0.8 : 1;
    a.copy(pos).addScaledVector(dir, 0.05 * big);
    this.mote(P.Star, a, rgb, 9, 0.055, 0.2 * big, 0.3 * big);
    this.mote(P.Light, a, rgb, 6 * Math.min(big, 1.5), 0.09, 3 + big);
    if (arm === 'arc' || arm === 'flamer' || arm === 'frost') return;
    const s = this.mote(P.Streak, pos, rgb, 7, 0.045, 0.035 * big);
    s.len = -1;
    [s.nx, s.ny, s.nz] = [dir.x * 0.3 * big, dir.y * 0.3 * big, dir.z * 0.3 * big];
    if (arm === 'sidearm' || arm === 'carbine' || arm === 'gatling' || arm === 'disc' || arm === 'lift') return;
    for (let i = 0; i < 4; i++) {
      const p = this.mote(P.Smoke, a, rgb, 0.5, rnd(0.6, 1.3), 0.05 * big, rnd(0.2, 0.36) * big);
      p.alpha = mine ? 0.16 : 0.28;
      p.drag = 3;
      const v = rnd(0.6, 3) * big;
      [p.vx, p.vy, p.vz] = [dir.x * v + rnd(-0.3, 0.3), dir.y * v + rnd(0, 0.35), dir.z * v + rnd(-0.3, 0.3)];
    }
  }
  /** A shot that has already landed, seen for as long as it takes to notice. */
  streak(arm: ArmId, from: THREE.Vector3, to: THREE.Vector3) {
    const { rgb, w } = SHOT[arm], d = a.copy(to).sub(from), l = d.length(), long = arm === 'longrifle' || arm === 'rail';
    if (l < 0.3) return;
    d.divideScalar(l);
    // It leaves the barrel and runs down the line; the rifle's stays hanging in the air.
    const run = Math.min(l, arm === 'scatter' ? 5 : 9), sp = Math.max(l / 0.055, 170), s = this.mote(P.Streak, from, rgb, arm === 'scatter' ? 5 : 8, Math.max(0.02, (l - run) / sp + 0.028), w);
    s.len = -2;
    [s.nx, s.ny, s.nz] = [d.x * run, d.y * run, d.z * run];
    [s.vx, s.vy, s.vz] = [d.x * sp, d.y * sp, d.z * sp];
    s.alpha = 0.3;
    if (!long) return;
    if (arm === 'rail') {
      // The air takes a while to get over it.
      for (let i = 0, n = Math.min(70, Math.ceil(l * 1.6)); i < n; i++) {
        const f = (i / n) * Math.min(l, 45), w = i * 1.15, u = Math.abs(d.y) < 0.9 ? b.set(0, 1, 0).cross(d).normalize() : b.set(1, 0, 0).cross(d).normalize(), x = c.copy(d).cross(u);
        const g = this.mote(P.Glow, a.copy(from).addScaledVector(d, f).addScaledVector(u, Math.cos(w) * 0.09).addScaledVector(x, Math.sin(w) * 0.09), rgb, 1.6, rnd(0.4, 0.9), 0.05, 0.02);
        [g.vx, g.vy, g.vz] = [(u.x * Math.cos(w) + x.x * Math.sin(w)) * 0.35, (u.y * Math.cos(w) + x.y * Math.sin(w)) * 0.35, (u.z * Math.cos(w) + x.z * Math.sin(w)) * 0.35];
      }
      const k = this.mote(P.Streak, from, rgb, 6, 0.22, 0.05, 0.005); k.len = -1; d.copy(to).sub(from); [k.nx, k.ny, k.nz] = [d.x, d.y, d.z]; d.divideScalar(l);
    }
    const t = this.mote(P.Streak, from, rgb, 0.9, 0.55, 0.012, 0.05);
    t.len = -1;
    [t.nx, t.ny, t.nz] = [d.x * l, d.y * l, d.z * l];
  }
  /** Something still on its way: drawn for this frame only. */
  bolt(arm: ArmId, pos: THREE.Vector3, dir: THREE.Vector3, theirs: boolean) {
    const { rgb, w } = SHOT[arm], hot = theirs ? 0.6 : 0, col = [lerp(rgb[0], 1, hot), lerp(rgb[1], 0.2, hot), lerp(rgb[2], 0.07, hot)] as const, l = arm === 'scatter' ? 0.7 : arm === 'breacher' ? 0.4 : 1.5;
    const s = this.mote(P.Streak, a.copy(pos).addScaledVector(dir, -l), col, 9, 0, w * (theirs ? 1.9 : 1.2));
    s.len = -1;
    s.alpha = 0.4;
    [s.nx, s.ny, s.nz] = [dir.x * l, dir.y * l, dir.z * l];
    if (arm !== 'scatter') this.mote(P.Glow, pos, col, 1.5, 0, arm === 'breacher' ? 0.34 : 0.17);
    if (arm === 'breacher') {
      const p = this.mote(P.Smoke, pos, rgb, 0.8, rnd(0.6, 1.1), 0.06, 0.32);
      p.alpha = 0.3;
      [p.vx, p.vy, p.vz] = [rnd(-0.2, 0.2), rnd(0, 0.3), rnd(-0.2, 0.2)];
    }
  }
  /** Lightning: a crooked line that never takes the same way twice, with a branch or two. */
  arc(from: THREE.Vector3, to: THREE.Vector3, hit: boolean) {
    const { rgb, w } = SHOT.arc, l = from.distanceTo(to), n = clamp(Math.round(l * 3), 5, 24), wide = Math.min(0.17, l * 0.04);
    for (let k = 0; k < 2; k++) {
      const p = a.copy(from), line = b.copy(to).sub(from);
      for (let i = 1; i <= n; i++) {
        // Bends lie closer together near the barrel, where they are seen best, and it steadies toward what it has found.
        const f = i / n;
        c.copy(from).addScaledVector(line, f ** 1.6);
        if (i < n) { const e = wide * Math.sin(Math.PI * f) ** 0.5 * (1 - 0.65 * f) * (k ? 1.7 : 1); c.x += rnd(-e, e); c.y += rnd(-e, e); c.z += rnd(-e, e); }
        const s = this.mote(P.Streak, p, rgb, k ? 2.2 : 7, rnd(0.05, 0.09), w * (k ? 0.6 : 1.15));
        s.len = -1;
        [s.nx, s.ny, s.nz] = [c.x - p.x, c.y - p.y, c.z - p.z];
        if (!k && i < n && Math.random() < 0.22) {
          const t = this.mote(P.Streak, c, rgb, 2.4, 0.06, w * 0.6), e = 0.35 * (1 - 0.6 * f);
          t.len = -1;
          [t.nx, t.ny, t.nz] = [rnd(-e, e), rnd(-e, e), rnd(-e, e)];
        }
        p.copy(c);
      }
    }
    if (hit) { this.mote(P.Star, to, rgb, 3, 0.06, 0.22, 0.3); this.mote(P.Light, to, rgb, 5, 0.08, 2.4); }
  }
  /** Where a shot meets a wall. */
  spark(pos: THREE.Vector3, n: THREE.Vector3, arm: ArmId) {
    const { rgb } = SHOT[arm], k = arm === 'scatter' ? 0.5 : arm === 'arc' ? 0.4 : arm === 'longrifle' ? 1.8 : arm === 'rail' ? 3.4 : arm === 'gatling' ? 0.7 : 1;
    a.copy(pos).addScaledVector(n, 0.02);
    this.mote(P.Star, a, rgb, 5, 0.06, 0.12 * Math.sqrt(k) + 0.05, 0.16);
    if (k >= 1) this.mote(P.Light, a.copy(pos).addScaledVector(n, 0.12), rgb, 5, 0.08, 1.8);
    this.spray(pos, n, rgb, Math.round(8 * k), 4.5, 1);
    if (arm !== 'arc' || Math.random() < 0.2) this.scorch(pos, n, (arm === 'scatter' ? 0.05 : arm === 'longrifle' ? 0.13 : 0.085) * rnd(0.8, 1.25), rgb);
    if (k < 1 && Math.random() < 0.6) return;
    const p = this.mote(P.Smoke, pos, rgb, 0.4, rnd(0.6, 1.2), 0.03, rnd(0.14, 0.26));
    p.alpha = 0.3;
    p.drag = 2;
    [p.vx, p.vy, p.vz] = [n.x * 0.5, n.y * 0.5 + 0.25, n.z * 0.5];
  }
  /** Where one meets a shield, or somebody made of something harder: sparks and light. */
  thud(pos: THREE.Vector3, dir: THREE.Vector3, arm: ArmId) {
    const { rgb } = SHOT[arm], small = arm === 'scatter' || arm === 'arc';
    b.copy(dir).negate();
    this.mote(P.Star, pos, rgb, small ? 3 : 7, 0.07, small ? 0.13 : 0.26, small ? 0.17 : 0.34);
    this.spray(pos, b, [1, 0.72, 0.4], small ? 3 : 10, 3.6, 1.1);
  }
  /** Where one meets somebody who has blood in them. `wet` is how badly, 0 to 1; the colour is theirs. */
  bleed(pos: THREE.Vector3, dir: THREE.Vector3, wet: number, rgb: readonly [number, number, number]) {
    if (!Tracers.gore || wet <= 0) return;
    const n = Math.round(8 + 40 * wet), low = this.floor(pos.x, pos.y, pos.z), v0 = 1.6 + 4.2 * Math.sqrt(wet);
    for (let i = 0; i < 2 + 4 * wet; i++) {
      const m = this.mote(P.Mist, pos, rgb, 1.2, rnd(0.25, 0.6), 0.05, rnd(0.12, 0.3) * (0.7 + 0.6 * wet)), v = rnd(0.4, 2.6);
      m.alpha = 0.34; m.drag = 4; m.fall = 1.5;
      [m.vx, m.vy, m.vz] = [dir.x * v + rnd(-0.6, 0.6), dir.y * v + rnd(-0.2, 0.8), dir.z * v + rnd(-0.6, 0.6)];
    }
    for (let i = 0; i < n; i++) {
      // Most goes on through; some comes back.
      const back = i % 5 === 0 ? -0.55 : 1, s = this.mote(P.Drop, pos, rgb, 1, rnd(0.7, 1.3), rnd(0.005, 0.014) * (0.8 + wet * 0.7), 0.004), v = v0 * rnd(0.25, 1.25) * back, w = 0.42;
      s.len = 0.022; s.drag = 0.5; s.fall = 9.8; s.alpha = 1;
      [s.vx, s.vy, s.vz] = [(dir.x + rnd(-w, w)) * v, (dir.y + rnd(-w, w) + 0.28) * Math.abs(v), (dir.z + rnd(-w, w)) * v];
      if (low !== null) { s.low = low; s.spot = i % 3 === 0 ? rnd(0.03, 0.1) * (0.7 + wet) : 0; }
    }
    const wall = wet > 0.15 ? this.wall?.(pos, dir, 1.2 + 1.8 * wet) : null;
    if (wall) {
      b.copy(pos).addScaledVector(dir, wall.d);
      this.stain(b, wall.normal, rnd(0.26, 0.5) * (0.6 + 0.9 * wet) * (1 + wall.d * 0.15), rgb, 1);
      // And what runs down from it.
      if (Math.abs(wall.normal.y) < 0.4) for (let i = 0; i < 2 + wet * 3; i++) { const s = this.mote(P.Drop, c.copy(b).addScaledVector(wall.normal, 0.015).add(a.set(rnd(-0.15, 0.15) * Math.abs(wall.normal.z), rnd(-0.1, 0.1), rnd(-0.15, 0.15) * Math.abs(wall.normal.x))), rgb, 1, rnd(3, 7), 0.006, 0.004); s.len = -3; s.alpha = 1; s.vy = -rnd(0.03, 0.12); s.ny = rnd(0.02, 0.05); s.drag = 0.4; }
    }
    if (wet > 0.45) this.chunks(pos, dir, Math.round(rnd(0.5, 1 + 4 * wet)), 0.7, rgb);
    if (low !== null && wet > 0.3) this.stain(b.set(pos.x + dir.x * rnd(0.3, 1.1), low, pos.z + dir.z * rnd(0.3, 1.1)), Y, rnd(0.2, 0.36) * (0.6 + wet), rgb, 1);
  }
  /** Out of an open end, in time with a heart: `k` 0 to 1, called every frame while it lasts. */
  spurt(pos: THREE.Vector3, dir: THREE.Vector3, k: number, dt: number, rgb: readonly [number, number, number]) {
    if (!Tracers.gore || k <= 0.02) return;
    const low = this.floor(pos.x, pos.y, pos.z);
    for (let n = dt * 150 * k + Math.random(); n >= 1; n--) {
      const s = this.mote(P.Drop, pos, rgb, 1, rnd(0.8, 1.5), rnd(0.007, 0.017), 0.004), v = (1 + 3.1 * k) * rnd(0.75, 1.1), w = 0.1;
      s.len = 0.03; s.drag = 0.3; s.fall = 9.8; s.alpha = 1;
      [s.vx, s.vy, s.vz] = [(dir.x + rnd(-w, w)) * v, (dir.y + rnd(-w, w)) * v, (dir.z + rnd(-w, w)) * v];
      if (low !== null) { s.low = low; s.spot = Math.random() < 0.13 ? rnd(0.05, 0.13) : 0; }
    }
    if (Math.random() < dt * 9 * k) { const m = this.mote(P.Mist, pos, rgb, 1.2, 0.4, 0.04, 0.16); m.alpha = 0.3; m.drag = 3; [m.vx, m.vy, m.vz] = [dir.x, dir.y, dir.z]; }
  }
  /** Pieces, thrown about `dir`; `force` 1 is a good firm shot. Some of it is bone. */
  chunks(pos: THREE.Vector3, dir: THREE.Vector3, count: number, force: number, rgb: readonly [number, number, number], big = 1) {
    if (!Tracers.gore) return;
    const low = this.floor(pos.x, pos.y, pos.z) ?? pos.y - 1.2;
    for (let i = 0; i < count; i++) {
      if (this.lumps.length >= MEAT) this.lumps.shift();
      const bone = Math.random() < 0.2, s = (bone ? rnd(0.008, 0.016) : rnd(0.012, 0.038)) * big, v = force * rnd(1.2, 5), w = 0.55, k = rnd(1.6, 3.2);
      this.lumps.push({
        x: pos.x + rnd(-0.06, 0.06), y: pos.y + rnd(-0.06, 0.06), z: pos.z + rnd(-0.06, 0.06), vx: (dir.x + rnd(-w, w)) * v, vy: (dir.y + rnd(-w, w)) * v + rnd(0.4, 2.4) * Math.sqrt(force), vz: (dir.z + rnd(-w, w)) * v,
        q: new THREE.Quaternion().setFromAxisAngle(a.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), rnd(0, 6)), ax: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), w: rnd(4, 20), t: 0,
        sx: s * (bone ? rnd(2, 4) : rnd(0.8, 1.7)), sy: s * rnd(0.6, 1), sz: s, r: bone ? 0.5 : rgb[0] * k + 0.015, g: bone ? 0.42 : rgb[1] * k + 0.006, b: bone ? 0.3 : rgb[2] * k + 0.006, floor: low, rgb, hits: 0,
      });
    }
  }
  /** Somebody, all over the place. */
  mince(pos: THREE.Vector3, dir: THREE.Vector3, rgb: readonly [number, number, number], size = 1) {
    if (!Tracers.gore) return;
    this.chunks(pos, a.copy(dir).multiplyScalar(0.5).clone(), 46, 1.5, rgb, 1.45 * size);
    for (let i = 0; i < 4; i++) { const w = rnd(0, TAU); this.bleed(pos, a.set(Math.cos(w), rnd(-0.1, 0.5), Math.sin(w)).add(b.copy(dir).multiplyScalar(0.5)).normalize().clone(), 1, rgb); }
    for (let i = 0; i < 16; i++) { const m = this.mote(P.Mist, pos, rgb, 1.3, rnd(0.6, 1.4), 0.15, rnd(0.5, 1.1) * size); m.alpha = 0.5; m.drag = 3; m.fall = 0.8; [m.vx, m.vy, m.vz] = [rnd(-3, 3), rnd(-0.5, 2.5), rnd(-3, 3)]; }
    const low = this.floor(pos.x, pos.y, pos.z);
    if (low !== null) { this.stain(b.set(pos.x, low, pos.z), Y, 1.15 * size, rgb, 1); this.stain(b, Y, 0.6 * size, rgb, 0.2, 3); }
  }
  /** What a robot has instead: springs, washers, a surprising amount of tin. */
  scrap(pos: THREE.Vector3, dir: THREE.Vector3, count: number) {
    const had = this.lumps.length, gore = Tracers.gore; Tracers.gore = true;
    this.chunks(pos, dir, count, 1, [0.01, 0.009, 0.01]); Tracers.gore = gore;
    for (const l of this.lumps.slice(Math.min(had, this.lumps.length - count))) { const k = rnd(0.1, 0.45); l.r = l.g = l.b = k; l.sx *= 1.4; l.sy *= 0.4; l.hits = 9; }
    this.spray(pos, dir, [1, 0.72, 0.4], count * 3, 5, 1.1);
  }
  /** Whether something wet is underfoot, and what colour. */
  puddle(x: number, y: number, z: number): readonly [number, number, number] | null {
    for (const s of this.stains) if (s && s.ny > 0.7 && s.s0 > 0.16 && s.t < 60 && Math.abs(s.y - y) < 0.3 && (s.x - x) ** 2 + (s.z - z) ** 2 < (s.s0 * 0.6) ** 2) return [s.r / this.rich, s.g / this.rich, s.b / this.rich];
    return null;
  }
  /** On whatever is there. `ragged` 1 for thrown, 0 for poured; `slow` seconds to get to its full size. */
  stain(pos: THREE.Vector3, n: THREE.Vector3, size: number, rgb: readonly [number, number, number], ragged: number, slow = 0) {
    if (!Tracers.gore) return;
    this.stains[this.stainAt] = { kind: P.Stain, x: pos.x, y: pos.y, z: pos.z, vx: 0, vy: 0, vz: 0, drag: slow, fall: 0, t: 0, dur: 260, s0: size, s1: size, r: rgb[0] * this.rich, g: rgb[1] * this.rich, b: rgb[2] * this.rich, alpha: 1, seed: Math.random(), len: ragged, nx: n.x, ny: n.y, nz: n.z };
    this.stainAt = (this.stainAt + 1) % STAINS;
  }
  /** Somebody who is burning: call every frame with somewhere on them. */
  flames(pos: THREE.Vector3, dt: number, size = 1) {
    if (Math.random() > dt * 34) return;
    const f = this.mote(P.Flame, a.copy(pos).add(b.set(rnd(-0.1, 0.1), rnd(-0.1, 0.1), rnd(-0.1, 0.1))), [1, 1, 1], 5, rnd(0.35, 0.75), 0.12 * size, rnd(0.2, 0.36) * size);
    f.alpha = 1; f.drag = 1; f.fall = -3.5; f.vy = rnd(0.3, 1);
    if (Math.random() < 0.25) { const s = this.mote(P.Smoke, pos, [0.1, 0.05, 0.02], 1, rnd(1, 1.8), 0.15, 0.55); s.alpha = 0.4; s.fall = -1; s.vy = 0.8; }
    if (Math.random() < 0.3) this.mote(P.Light, pos, [1, 0.45, 0.12], 5, 0.12, 2.6);
  }
  /** Whatever munitions have in the air, for this frame. */
  thing(t: Thing) {
    const { rgb } = SHOT[t.arm], k = t.age / t.life, l = t.vel.length() || 1;
    if (t.kind === 'flame') {
      const f = this.mote(P.Flame, t.pos, [1, 1, 1], 7, 0, 0.09 + t.age * 1.25); f.alpha = 1; f.seed = t.seed; f.age = k;
      if (Math.random() < 0.05) this.mote(P.Light, t.pos, rgb, 7, 0.08, 4);
    } else if (t.kind === 'frost') { const f = this.mote(P.Frost, t.pos, rgb, 1.6, 0, 0.08 + t.age * 1.2); f.alpha = 0.9; f.seed = t.seed; f.age = k; }
    else if (t.kind === 'fire') { this.flames(a.copy(t.pos).add(c.set(rnd(-0.3, 0.3), 0.08, rnd(-0.3, 0.3))).clone(), 0.02, 1.3); if (t.age < 0.03) this.scorch(t.pos, Y, 0.5, rgb); }
    else if (t.kind === 'grenade') {
      // A tin with a light on it that blinks faster as it makes up its mind.
      const f = this.mote(P.Shard, t.pos, [0.35, 0.12, 0.05], 1, 0, 0.055); f.alpha = 1; f.seed = (t.age * 1.7 + t.seed) % 1;
      if (Math.sin(t.age * (8 + 26 * k)) > 0) { this.mote(P.Glow, t.pos, [1, 0.25, 0.08], 5, 0, 0.22); this.mote(P.Light, t.pos, [1, 0.3, 0.1], 2.4, 0, 1.6); }
      this.trail(t.was, t.pos, [1, 0.45, 0.12], 0.012, 0.16);
    } else if (t.kind === 'missile') {
      this.mote(P.Glow, t.pos, [1, 0.62, 0.3], 7, 0, 0.17); this.trail(t.was, t.pos, [1, 0.5, 0.2], 0.022, 0.2);
      const s = this.mote(P.Smoke, t.was, [1, 0.5, 0.2], 0.7, rnd(0.5, 1), 0.04, 0.2); s.alpha = 0.34; s.drag = 2; s.vy = 0.15;
      if (Math.random() < 0.3) this.mote(P.Light, t.pos, [1, 0.5, 0.2], 3, 0.06, 2);
    } else if (t.kind === 'disc') {
      const f = this.mote(P.Blade, t.pos, rgb, 1.3, 0, 0.17); f.alpha = 1; [f.nx, f.ny, f.nz] = [t.vel.z / l * 0.25, 1, -t.vel.x / l * 0.25];
      this.trail(t.was, t.pos, rgb, 0.05, 0.16); this.mote(P.Light, t.pos, rgb, 3, 0, 2);
    } else if (t.kind === 'well') { this.mote(P.Hole, t.pos, rgb, 2, 0, 0.3).alpha = 1; this.trail(t.was, t.pos, rgb, 0.03, 0.25); }
    else if (t.kind === 'hole') {
      const s = Math.min(1, t.age / 0.3) * (k > 0.93 ? Math.max(0.05, (1 - k) / 0.07) : 1), size = 1.35 * s * (1 + 0.05 * Math.sin(t.age * 30));
      this.mote(P.Hole, t.pos, rgb, 2.4, 0, size).alpha = 1; this.mote(P.Light, t.pos, rgb, 10 * s, 0, 8);
      // Dust, taking the long way in.
      for (let i = 0; i < 2; i++) {
        const w = rnd(0, TAU), r = rnd(2, 5.5), g = this.mote(P.Streak, a.set(t.pos.x + Math.cos(w) * r, t.pos.y + rnd(-1.2, 1.4), t.pos.z + Math.sin(w) * r), rgb, 2.6, 0.42, 0.006, 0.002);
        g.len = 0.05; [g.vx, g.vy, g.vz] = [(t.pos.x - a.x) * 2 - Math.sin(w) * 3, (t.pos.y - a.y) * 2.2, (t.pos.z - a.z) * 2 + Math.cos(w) * 3]; g.drag = -2.4;
      }
    } else if (t.kind === 'bubble') { this.mote(P.Bubble, t.pos, rgb, 1.8, 0, 0.26 + 0.02 * Math.sin(t.age * 24)).alpha = 1; if (Math.random() < 0.5) this.mote(P.Glow, t.pos, rgb, 1.5, 0.4, 0.06, 0.01); }
  }
  /** Round somebody who is floating. */
  bubble(pos: THREE.Vector3, size: number, seed: number) { const f = this.mote(P.Bubble, pos, SHOT.lift.rgb, 1.5, 0, size); f.alpha = 1; f.seed = seed; }
  private trail(from: THREE.Vector3, to: THREE.Vector3, rgb: readonly [number, number, number], w: number, dur: number) {
    const s = this.mote(P.Streak, from, rgb, 4, dur, w, w * 0.2); s.len = -1; [s.nx, s.ny, s.nz] = [to.x - from.x, to.y - from.y, to.z - from.z];
  }
  /** Something making up its mind at the end of a barrel, `k` 0 to 1. */
  gather(pos: THREE.Vector3, k: number) {
    const rgb = SHOT.rail.rgb;
    this.mote(P.Glow, pos, rgb, 2 + 7 * k * k, 0, 0.05 + 0.2 * k); if (k > 0.98) this.mote(P.Star, pos, rgb, 4, 0, 0.16 + rnd(0, 0.06));
    for (let i = 0; i < 1 + k * 2; i++) { const g = this.mote(P.Streak, a.copy(pos).add(b.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(0.35 + 0.3 * k)), rgb, 3, 0.16, 0.004, 0.001); g.len = 0.03; [g.vx, g.vy, g.vz] = [(pos.x - g.x) * 6, (pos.y - g.y) * 6, (pos.z - g.z) * 6]; }
  }
  /** Sound you can lean on. */
  wave(pos: THREE.Vector3, dir: THREE.Vector3) {
    const rgb = SHOT.shove.rgb;
    for (let i = 0; i < 5; i++) {
      const r = this.mote(P.Ring, a.copy(pos).addScaledVector(dir, 0.3 + i * 0.5), rgb, 0.55 - i * 0.08, 0.3 + i * 0.05, 0.2 + i * 0.15, 2.2 + i * 0.8), v = 15 - i;
      [r.nx, r.ny, r.nz] = [dir.x, dir.y, dir.z]; [r.vx, r.vy, r.vz] = [dir.x * v, dir.y * v, dir.z * v]; r.drag = 1.5;
    }
    for (let i = 0; i < 16; i++) { const p = this.mote(P.Smoke, pos, rgb, 0.12, rnd(0.4, 0.8), 0.15, rnd(0.6, 1.1)), v = rnd(5, 17); p.alpha = 0.16; p.drag = 2.5; [p.vx, p.vy, p.vz] = [(dir.x + rnd(-0.35, 0.35)) * v, (dir.y + rnd(-0.3, 0.35)) * v, (dir.z + rnd(-0.35, 0.35)) * v]; }
  }
  dust(pos: THREE.Vector3, n: THREE.Vector3, size: number) {
    for (let i = 0; i < 5 + 9 * size; i++) {
      const p = this.mote(P.Smoke, pos, [0.2, 0.17, 0.13], 0.4, rnd(0.5, 1.2), 0.08, rnd(0.3, 0.6) * Math.min(size, 1.5)), w = rnd(0, TAU), v = rnd(0.5, 3) * size; p.alpha = 0.3; p.drag = 3;
      a.set(Math.cos(w), 0, Math.sin(w)); a.addScaledVector(n, 0.25 - a.dot(n)).multiplyScalar(v); [p.vx, p.vy, p.vz] = [a.x, a.y, a.z];
    }
  }
  /** In pieces. Pieces of ice, mostly. */
  crumble(pos: THREE.Vector3, dir: THREE.Vector3, tall: number, rgb: readonly [number, number, number]) {
    const low = this.floor(pos.x, pos.y, pos.z) ?? pos.y - 0.9;
    for (let i = 0; i < 90; i++) {
      const red = Tracers.gore && i % 4 === 0, s = this.mote(P.Shard, a.set(pos.x + rnd(-0.22, 0.22), low + rnd(0.05, tall), pos.z + rnd(-0.2, 0.2)), red ? [0.5, 0.12, 0.14] : rgb, 1, rnd(1.6, 3.4), rnd(0.015, 0.075), 0.01), v = rnd(0.5, 4.5);
      s.alpha = 0.95; s.fall = 9.8; s.low = low; s.spot = -0.35;
      [s.vx, s.vy, s.vz] = [dir.x * v + rnd(-1.6, 1.6), rnd(0, 3.4), dir.z * v + rnd(-1.6, 1.6)];
    }
    for (let i = 0; i < 12; i++) { const f = this.mote(P.Frost, a.set(pos.x + rnd(-0.3, 0.3), low + rnd(0.2, tall), pos.z + rnd(-0.3, 0.3)), rgb, 1.6, rnd(0.5, 1.1), 0.2, 0.7); f.alpha = 0.9; [f.vx, f.vy, f.vz] = [rnd(-0.8, 0.8), rnd(-0.2, 0.5), rnd(-0.8, 0.8)]; }
    this.mote(P.Star, pos, [0.6, 0.9, 1], 6, 0.1, 0.6, 0.9); this.mote(P.Light, pos, [0.6, 0.9, 1], 8, 0.14, 4);
  }
  pop(pos: THREE.Vector3) {
    const rgb = SHOT.lift.rgb;
    for (const [x, y, z] of [[0, 1, 0], [1, 0, 0], [0, 0, 1]] as const) { const r = this.mote(P.Ring, pos, rgb, 2.5, 0.35, 0.3, 2.9); [r.nx, r.ny, r.nz] = [x, y, z]; }
    for (let i = 0; i < 26; i++) { const b1 = this.mote(P.Bubble, a.copy(pos).add(b.set(rnd(-1.6, 1.6), rnd(-0.8, 1), rnd(-1.6, 1.6))), rgb, 1.6, rnd(0.8, 2.2), rnd(0.03, 0.12)); b1.alpha = 0.9; b1.fall = -0.5; b1.vy = rnd(0.2, 1); b1.vx = rnd(-0.6, 0.6); b1.vz = rnd(-0.6, 0.6); b1.drag = 1; }
    this.mote(P.Light, pos, rgb, 12, 0.3, 5);
  }
  private spray(pos: THREE.Vector3, n: THREE.Vector3, rgb: readonly [number, number, number], count: number, speed: number, wide: number) {
    for (let i = 0; i < count; i++) {
      const s = this.mote(P.Streak, pos, [lerp(rgb[0], 1, 0.5), lerp(rgb[1], 0.6, 0.5), lerp(rgb[2], 0.25, 0.5)], rnd(2, 7), rnd(0.14, 0.5), rnd(0.003, 0.006), 0.001), v = speed * rnd(0.3, 1.2);
      s.len = 0.035;
      s.drag = 2.4;
      s.fall = 9;
      [s.vx, s.vy, s.vz] = [(n.x + rnd(-wide, wide)) * v, (n.y + rnd(-wide, wide)) * v, (n.z + rnd(-wide, wide)) * v];
    }
  }
  scorch(pos: THREE.Vector3, n: THREE.Vector3, size: number, rgb: readonly [number, number, number]) {
    const s: Mote = { kind: P.Scorch, x: pos.x, y: pos.y, z: pos.z, vx: 0, vy: 0, vz: 0, drag: 0, fall: 0, t: 0, dur: 40, s0: size, s1: size, r: rgb[0] * 5, g: rgb[1] * 4, b: rgb[2] * 4, alpha: 1, seed: Math.random(), len: 0, nx: n.x, ny: n.y, nz: n.z };
    this.marks[this.mark] = s;
    this.mark = (this.mark + 1) % MARKS;
  }
  /** A shield being struck. Drawn where `shell` is told to for as long as it lasts; the caller keeps the age. */
  shell(mid: THREE.Vector3, struck: THREE.Vector3, age: number, hit: number, idle: number, size: number, rgb: readonly [number, number, number]) {
    const s = this.mote(P.Shell, mid, rgb, 1.5, 0, size);
    s.alpha = hit;
    s.t = age;
    s.len = idle;
    [s.nx, s.ny, s.nz] = [struck.x, struck.y, struck.z];
  }
  /** A shield giving way. */
  shatter(mid: THREE.Vector3, rgb: readonly [number, number, number]) {
    for (let i = 0; i < 26; i++) {
      const t = rnd(0, TAU), y = rnd(-0.8, 0.8);
      a.set(mid.x + Math.cos(t) * 0.5, mid.y + y, mid.z + Math.sin(t) * 0.5);
      const s = this.mote(P.Glow, a, rgb, rnd(1, 3), rnd(0.25, 0.6), rnd(0.02, 0.05), 0);
      s.drag = 3;
      s.fall = 3;
      [s.vx, s.vy, s.vz] = [Math.cos(t) * rnd(1, 3), rnd(-0.5, 2), Math.sin(t) * rnd(1, 3)];
    }
    this.mote(P.Light, mid, rgb, 6, 0.14, 3);
  }
  blast(pos: THREE.Vector3, n: THREE.Vector3, z = 1) {
    const rgb = [1, 0.5, 0.16] as const, R = BREACH_BLAST * z;
    this.mote(P.Star, pos, [1, 0.8, 0.5], 16, 0.12, 1.4 * z, 2.4 * z);
    this.mote(P.Glow, pos, rgb, 9, 0.32, 2.2 * z, 3 * z);
    this.mote(P.Light, pos, rgb, 42 * z, 0.34, 8 * z);
    for (let i = 0; i < 14 * z; i++) { const p = this.mote(P.Flame, pos, [1, 1, 1], 8, rnd(0.3, 0.75), 0.3 * z, rnd(0.7, 1.3) * z), v = rnd(1, 6.5) * z; p.alpha = 1; p.drag = 3.5; p.fall = -1.5; [p.vx, p.vy, p.vz] = [(n.x * 0.6 + rnd(-1, 1)) * v, (n.y * 0.6 + rnd(-0.5, 1)) * v, (n.z * 0.6 + rnd(-1, 1)) * v]; }
    const ring = this.mote(P.Ring, a.copy(pos).addScaledVector(n, 0.05), rgb, 3, 0.26, 0.3, R);
    [ring.nx, ring.ny, ring.nz] = [n.x, n.y, n.z];
    this.spray(pos, n, rgb, Math.round(46 * z), 11, 1.1);
    for (let i = 0; i < 22 * z; i++) {
      const p = this.mote(P.Smoke, pos, [1, 0.42, 0.12], rnd(3, 9), rnd(0.8, 2.1), rnd(0.2, 0.4) * z, rnd(0.8, 1.5) * z), v = rnd(1.5, 7);
      p.alpha = rnd(0.45, 0.75);
      p.drag = 4;
      p.fall = -0.6;
      [p.vx, p.vy, p.vz] = [(n.x * 0.6 + rnd(-1, 1)) * v, (n.y * 0.6 + rnd(-0.5, 1)) * v, (n.z * 0.6 + rnd(-1, 1)) * v];
    }
    this.scorch(a.copy(pos).addScaledVector(n, -0.1), n, 1.1 * z, rgb);
  }
  casing(arm: ArmId, pos: THREE.Vector3, side: THREE.Vector3) {
    if (this.cases.length >= CASES) this.cases.shift();
    const v = rnd(1.2, 2.2), back = arm === 'longrifle' ? 0.9 : 0.45;
    a.copy(side).cross(Y);
    this.cases.push({
      x: pos.x + a.x * back, y: pos.y, z: pos.z + a.z * back, vx: side.x * v + rnd(-0.2, 0.2), vy: rnd(1.4, 2.4), vz: side.z * v + rnd(-0.2, 0.2),
      q: new THREE.Quaternion().setFromAxisAngle(a.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), rnd(0, 6)), ax: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), w: rnd(8, 26), t: 0,
      s: arm === 'scatter' ? 1.7 : 1, red: arm === 'scatter' ? 1 : 0, floor: this.floor(pos.x, pos.y, pos.z) ?? pos.y - 1.4,
    });
  }

  private write(o: Mote, k: number, light: number) {
    const i = this.n++, f = o.kind, A = this.at;
    let nx = o.nx, ny = o.ny, nz = o.nz, x = o.x, y = o.y, z = o.z;
    if ((f === P.Streak || f === P.Drop) && o.len > 0) { nx = o.vx * o.len; ny = o.vy * o.len; nz = o.vz * o.len; x -= nx; y -= ny; z -= nz; }
    const size = f === P.Stain ? o.s0 * (o.drag > 0 ? 0.25 + 0.75 * (1 - Math.exp((-o.t * 2.2) / o.drag)) : Math.min(1, 0.5 + o.t * 8)) : f === P.Smoke || f === P.Ring || f === P.Mist || f === P.Flame || f === P.Frost ? o.s0 + (o.s1 - o.s0) * (1 - (1 - k) ** 2.4) : lerp(o.s0, o.s1, k);
    A.aA.setXYZW(i, x, y, z, size);
    A.aB.setXYZW(i, o.r * light, o.g * light, o.b * light, f);
    A.aC.setXYZW(i, nx, ny, nz, o.seed);
    A.aD.setXYZW(i, f === P.Scorch || f === P.Stain ? 1 - k ** 6 : f === P.Mist ? o.alpha * (1 - k) : f === P.Shard && o.dur > 0 ? o.alpha * Math.min(1, (1 - k) * 4) : f === P.Smoke ? o.alpha * Math.min(1, k * 9) * (1 - k) : o.alpha, k, f === P.Scorch || f === P.Shell ? o.t : f === P.Stain ? o.len : o.len === -1 ? 0 : 1, f === P.Light ? size : f === P.Shell ? o.len : 1);
  }

  /** `ambient`: about how bright the room is, for smoke to be seen by. */
  update(dt: number, time: number) {
    this.n = 0;
    this.u.uTime.value = time % 600;
    this.u.uGain.value = clamp(0.36 / Math.max(this.world.pipe.exposure, 0.05), 0.15, 1.4) * 1.5;
    const L = this.world.self;
    this.u.uAmb.value.copy(L.uStarAmb.value).add(b2.copy(L.uSkyAmb.value).multiplyScalar(0.5)).multiplyScalar(0.3);
    for (const m of this.marks) if (m && m.t < m.dur) { m.t += dt; if (m.t < m.dur) this.write(m, m.t / m.dur, 1); }
    for (const m of this.stains) if (m && m.t < m.dur) { m.t += dt; if (m.t < m.dur) this.write(m, m.t / m.dur, 1); }
    let keep = 0;
    for (const o of this.motes) {
      if (this.n < WHOLE) this.write(o, o.dur > 0 ? Math.min(1, o.t / o.dur) : o.age ?? 0, o.dur > 0 && o.kind < P.Drop && o.kind !== P.Smoke ? (o.len === -2 ? 1 : (1 - o.t / o.dur) ** 1.4) : 1);
      // Those with no time of their own were for this frame alone.
      if (o.dur <= 0) continue;
      o.t += dt;
      if (o.t >= o.dur) continue;
      const g = Math.exp(-o.drag * dt);
      o.vx *= g; o.vy = o.vy * g - o.fall * dt; o.vz *= g;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      if (o.low !== undefined && o.y < o.low + 0.01 && o.vy < 0) {
        if (o.spot! < 0) { o.y = o.low + 0.01; o.vy *= o.spot!; o.vx *= 0.55; o.vz *= 0.55; if (Math.abs(o.vy) < 0.4) { o.low = undefined; o.vx = o.vy = o.vz = o.fall = 0; } }
        else { if (o.spot) this.stain(a.set(o.x, o.low, o.z), Y, o.spot, [o.r, o.g, o.b], 1); continue; }
      }
      this.motes[keep++] = o;
    }
    this.motes.length = keep;
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    for (const x of Object.values(this.at)) { x.clearUpdateRanges(); x.addUpdateRange(0, this.n * 4); x.needsUpdate = this.n > 0; }

    this.fling(dt);
    let i = 0;
    for (const o of this.cases) {
      o.t += dt;
      if (o.t > 14) continue;
      if (o.t < 4) {
        o.vy -= 9.5 * dt;
        o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
        if (o.y < o.floor + 0.008 && o.vy < 0) { o.y = o.floor + 0.008; o.vy *= -0.36; o.vx *= 0.5; o.vz *= 0.5; o.w *= 0.45; if (Math.abs(o.vy) < 0.3) { o.vx = o.vz = o.vy = o.w = 0; o.t = 4; } }
        o.q.premultiply(q.setFromAxisAngle(o.ax, o.w * dt));
      }
      this.brass.setMatrixAt(i, m4.compose(a.set(o.x, o.y, o.z), o.q, sc.setScalar(o.s)));
      this.brass.setColorAt(i++, o.red ? RED : ONE);
    }
    this.cases = this.cases.filter((o) => o.t <= 14);
    this.brass.count = i;
    this.brass.visible = i > 0;
    if (i) { this.brass.instanceMatrix.needsUpdate = true; this.brass.instanceColor!.needsUpdate = true; }
  }

  private fling(dt: number) {
    let i = 0;
    for (const o of this.lumps) {
      o.t += dt;
      if (o.t < 5) {
        o.vy -= 9.8 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
        if (o.y < o.floor + o.sy * 0.7 && o.vy < 0) {
          o.y = o.floor + o.sy * 0.7;
          if (o.hits++ < 2 && o.vy < -1) this.stain(a.set(o.x, o.floor, o.z), Y, rnd(1.6, 3.4) * o.sx, o.rgb, 1);
          o.vy *= -0.24; o.vx *= 0.45; o.vz *= 0.45; o.w *= 0.4;
          if (Math.abs(o.vy) < 0.35) { o.vx = o.vz = o.vy = o.w = 0; o.t = 5; }
        }
        o.q.premultiply(q.setFromAxisAngle(o.ax, o.w * dt));
      }
      const k = Math.min(1, (90 - o.t) * 0.5);
      if (k <= 0) continue;
      this.meat.setMatrixAt(i, m4.compose(a.set(o.x, o.y, o.z), o.q, sc.set(o.sx * k, o.sy * k, o.sz * k)));
      this.meat.setColorAt(i++, b2.setRGB(o.r, o.g, o.b));
    }
    if (this.lumps.length && this.lumps[0]!.t > 90) this.lumps = this.lumps.filter((o) => o.t < 90);
    this.meat.count = i; this.meat.visible = i > 0;
    if (i) { this.meat.instanceMatrix.needsUpdate = true; this.meat.instanceColor!.needsUpdate = true; }
  }

  /** Sweeps the place clean. */
  clear() { this.stains.length = this.stainAt = 0; this.motes.length = this.marks.length = this.cases.length = this.lumps.length = 0; this.mark = 0; }
  dispose() {
    this.world.fx.remove(this.fx);
    this.world.scene.remove(this.solid);
    for (const t of this.trash) t.dispose();
  }
}
const b2 = new THREE.Color(), RED = new THREE.Color(1.1, 0.16, 0.12), ONE = new THREE.Color(1, 1, 1);
