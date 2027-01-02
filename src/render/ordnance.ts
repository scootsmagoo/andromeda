import * as THREE from 'three';
import { TAU, clamp, saturate, smoothstep } from '../core/math';
import type { ShotKind } from '../universe/arms';
import { Daylight } from './daylight';
import { patchLit } from './lit';
import { DEPTH_GLSL } from './shaders/common';
import { Floating } from './stationkit';
import type { World } from './world';

/**
 * Everything that is fired, and everything it does on arrival. One of these serves a whole game: shots
 * are swept through the frame so nothing tunnels, and all the light, fire and wreckage they make comes
 * out of fixed pools in four draws.
 */

export interface Body {
  id: string; pos: THREE.Vector3; vel: THREE.Vector3; radius: number; side: number;
  /** Optional finer test for long hulls or stations: distance from surface. */
  gap?(p: THREE.Vector3): number;
  /** Which way it points and its half extents, so that shields can hug it. */
  at?: THREE.Quaternion; half?: THREE.Vector3;
}
export interface Shot {
  by: string; side: number; kind: ShotKind;
  pos: THREE.Vector3; /** The shooter's own velocity, which the shot inherits. */ vel: THREE.Vector3; dir: THREE.Vector3;
  /** A hit's worth. For a lance, the worth of the whole burn; it lands in slices. */
  damage: number; range: number; speed: number;
  target?: Body | null; css?: string;
  /** Radians a second a missile can turn, and whether it was fired on a lock. Without a target it goes straight on. A plain round given a `turn` leans after its target that much, and no more. */
  turn?: number; locked?: boolean;
  /** Beams with the same shooter and gun are one beam, held for as long as they keep being fired. */
  gun?: number;
  /** Who it may go for by itself. Left out, anybody. */
  fair?: (o: Body) => boolean;
  /** Reaches this far from where it goes off, metres. */
  splash?: number;
  /** Keeps a beam or lance on its mounting and its mark. Return false to cut it off. */
  aim?(pos: THREE.Vector3, dir: THREE.Vector3): boolean;
}

/** Charge and burn of a lance, seconds. */
export const LANCE = { charge: 1, burn: 1.5, slice: 0.125 } as const;
/** A burst reaches this far from where it goes off, metres. */
export const BURST = 55;

/** Seconds before a mine wakes up, how far it can smell, and how long it waits. */
const MINE = { wake: 0.9, smell: 700, last: 28 } as const;
/** How long a singularity stays open, how far it reaches, and how hard it pulls at the rim, metres a second each second. */
export const WELL = { last: 3.6, reach: 1150, pull: 420 } as const;

const seeker = (k: ShotKind) => k === 'missile' || k === 'swarm';
const enum P { Glow, Bolt, Fire, Ring, Beam }
const MOTES = 2600, CHUNKS = 260, RIPPLES = 40;

/** One piece of light, fire or smoke. */
interface Mote {
  kind: P; x: number; y: number; z: number;
  /** Drift, which lasts, and its own motion, which drag eats. */
  bx: number; by: number; bz: number; vx: number; vy: number; vz: number; drag: number;
  t: number; dur: number; s0: number; s1: number; r: number; g: number; b: number;
  heat: number; alpha: number; seed: number;
  /** Streaks: seconds of travel drawn. Rings: facing. */
  len: number; nx: number; ny: number; nz: number;
}
interface Bolt { s: Shot; x: number; y: number; z: number; vx: number; vy: number; vz: number; left: number; trail: number; age: number; r: number; g: number; b: number; ground: boolean; wall: boolean; /** Metres since its last puff of smoke. */ puffed: number; /** Shot down, or taken in by a flare. */ dead?: boolean; fooled?: boolean }
/** Something hot enough to be mistaken for an engine. */
interface Decoy extends Body { by: string; t: number; dur: number; puffed: number }
/** A missile on its way to somebody. */
export interface Inbound { pos: THREE.Vector3; vel: THREE.Vector3; far: number; /** Seconds, at this rate. */ eta: number; by: string }
interface Ray { s: Shot; pos: THREE.Vector3; dir: THREE.Vector3; len: number; age: number; hold: number; next: number; r: number; g: number; b: number; hit: Body | null }
interface Chunk { x: number; y: number; z: number; vx: number; vy: number; vz: number; q: THREE.Quaternion; ax: THREE.Vector3; w: number; sx: number; sy: number; sz: number; t: number; dur: number; heat: number; trail: number }
interface Ripple { b: Body; d: THREE.Vector3; t: number; k: number; r: number; g: number; bl: number }
interface Due { at: number; run: () => void; pos: THREE.Vector3; vel: THREE.Vector3 }

const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V(), d = V(), at = V(), spinC = V();
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), m4 = new THREE.Matrix4(), scale = V();
const rnd = (lo: number, hi: number) => lo + (hi - lo) * Math.random();

const VERT = /* glsl */ `
attribute vec4 aA, aB, aC, aD; uniform vec2 uRes;
varying vec2 vQ; varying vec4 vC, vD; varying float vK, vS, vW;
void main() {
  vec3 o = (modelViewMatrix * vec4(aA.xyz, 1.0)).xyz, q; float s = aA.w, kind = aB.w, pix = 2.0 / (projectionMatrix[1][1] * uRes.y);
  vQ = position.xy; vK = kind; vS = aC.w; vD = aD; vec3 col = aB.rgb;
  if (kind == 1.0 || kind == 4.0) {
    // Laid along its path, never thinner than a pixel or so, with a round end when it comes straight at you.
    vec3 e = mat3(modelViewMatrix) * aC.xyz, side = cross(e, o); float t = position.y * 0.5 + 0.5, l = length(side), el = max(length(e), 1e-3);
    side = l > 1e-5 ? side / l : vec3(1.0, 0.0, 0.0);
    q = o + e * t; float far = max(length(q), 0.1), w = max(s, (kind == 4.0 ? 2.6 : 1.35) * far * pix);
    vec3 look = q / far; float foot = length(cross(e / el, look));
    q += side * position.x * w + cross(side, look) * position.y * w * (1.0 - foot);
    col *= max(pow(s / w, 0.8), aD.z); vD.w = el / w;
  } else if (kind == 3.0) {
    vec3 n = normalize(mat3(modelViewMatrix) * aC.xyz), u = normalize(abs(n.x) < 0.8 ? cross(n, vec3(1.0, 0.0, 0.0)) : cross(n, vec3(0.0, 1.0, 0.0)));
    q = o + (u * position.x + cross(n, u) * position.y) * s;
  } else {
    float far = max(length(o), 0.1), w = max(s, 1.2 * far * pix), cs = cos(vS * 6.2832), sn = sin(vS * 6.2832);
    q = o + vec3((kind == 2.0 ? mat2(cs, sn, -sn, cs) * position.xy : position.xy) * w, 0.0);
    col *= (s / w) * (s / w);
    // Flying through a fireball should not blind anyone.
    float near = smoothstep(0.1, 0.9, far / s); col *= near; vD.y *= near;
    if (o.z > -0.1) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  }
  vC = vec4(col, 1.0); vW = -q.z;
  gl_Position = projectionMatrix * vec4(q, 1.0);
}`;
const FRAG = /* glsl */ `
varying vec2 vQ; varying vec4 vC, vD; varying float vK, vS, vW;
uniform vec2 uRes; uniform float uGain, uTime; uniform highp sampler3D uVol; uniform vec3 uSunV, uSunE, uStarAmb, uSkyAmb;
${DEPTH_GLSL}
void main() {
  float r = length(vQ), room = viewDepth(gl_FragCoord.xy / uRes) - vW; vec3 col = vC.rgb; vec4 o;
  if (vK < 0.5) {
    if (r > 1.0) discard;
    float k = (exp(-r * r * 40.0) * 2.4 + exp(-r * 5.5) * 0.4) * (1.0 - r);
    o = vec4(col * k, k * vD.y * 0.4) * smoothstep(-0.3, 0.3, room / max(vD.w, 0.5));
  } else if (vK < 1.5) {
    // White heart in a coloured sheath; the sheath covers what is behind it, so it holds its colour by day.
    if (room < -0.5) discard;
    float f = vQ.y * 0.5 + 0.5, cap = min(0.5, 1.2 / vD.w), x = vQ.x, tip = smoothstep(0.0, cap, 1.0 - f) * smoothstep(0.0, max(cap, 0.55), f);
    float core = exp(-x * x * 26.0), coat = exp(-x * x * 5.0) * (1.0 - x * x);
    o = vec4((mix(col, vec3(dot(col, vec3(0.34))), 0.65) * core * 1.5 + col * coat * 0.75) * tip, coat * tip * vD.y);
  } else if (vK < 2.5) {
    if (r > 1.0) discard;
    float z = sqrt(1.0 - r * r), age = vD.z; vec3 n = vec3(vQ, z), p = n * 0.21 + vS * vec3(7.1, 3.7, 5.3) + vec3(0.0, 0.0, age * 0.12);
    float d = textureLod(uVol, p, 0.0).r * 0.62 + textureLod(uVol, p * 2.7 + 0.4, 0.0).g * 0.38;
    float body = smoothstep(0.0, 0.42, z * 0.95 + (d - 0.52) * 1.9 - 0.18 - age * 0.62) * vD.y * smoothstep(0.0, 0.35, room / max(vD.w, 0.5) + 0.12);
    if (body < 0.003) discard;
    float cell = smoothstep(0.3, 0.74, d), h = vD.x * (0.12 + 1.15 * cell) * (0.6 + 0.45 * z);
    vec3 fire = vec3(1.0, 0.11, 0.012) * smoothstep(0.1, 0.55, h) * 1.1 + vec3(1.0, 0.36, 0.05) * smoothstep(0.4, 0.85, h) * 2.6 + vec3(1.0, 0.72, 0.36) * smoothstep(0.8, 1.35, h) * 7.0;
    float lamb = max(dot(normalize(n + vec3(0.0, 0.0, 0.2)), uSunV) * 0.75 + 0.25, 0.0) * (0.5 + 0.8 * d);
    o = vec4((col * (uSunE * lamb * 0.32 + uStarAmb + uSkyAmb * 0.6) + fire * uGain) * body, body);
    gl_FragColor = o; return;
  } else if (vK < 3.5) {
    if (r > 1.0) discard;
    float k = exp(-pow((r - 0.93) / 0.035, 2.0)) + 0.16 * smoothstep(0.35, 0.93, r) * step(r, 0.95);
    k *= 0.55 + 0.9 * textureLod(uVol, vec3(vQ / max(r, 0.01) * 0.5, vS), 0.0).b;
    o = vec4(col * k, k * 0.1) * smoothstep(0.0, 1.0, room / 20.0 + 0.5);
  } else {
    if (room < -1.0) discard;
    float x = vQ.x, f = vQ.y * 0.5 + 0.5, m = f * vD.w, wob = textureLod(uVol, vec3(m * 0.0045 - uTime * 2.0, x * 0.13, vS), 0.0).b;
    float core = exp(-x * x * 46.0), coat = exp(-x * x * 7.0) * (1.0 - x * x), ends = smoothstep(0.0, min(0.3, 2.0 / vD.w), f);
    o = vec4((mix(col, vec3(dot(col, vec3(0.34))), 0.75) * core * 1.7 + col * coat * (0.65 + 0.4 * wob)) * ends, coat * ends * vD.y);
  }
  o.rgb *= uGain; gl_FragColor = o;
}`;

const SHIELD_VERT = /* glsl */ `
attribute vec4 aP, aH, aR, aI, aT;
varying vec3 vN, vI, vC, vP; varying float vT, vK, vW, vCell;
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vec3 l = position * aH.xyz; vec4 v = modelViewMatrix * vec4(aP.xyz + turn(aR, l), 1.0);
  vN = position; vI = aI.xyz; vC = aT.rgb; vT = aI.w; vK = aH.w; vW = -v.z; vP = v.xyz; vCell = aP.w;
  gl_Position = projectionMatrix * v;
}`;
const SHIELD_FRAG = /* glsl */ `
varying vec3 vN, vI, vC, vP; varying float vT, vK, vW, vCell;
uniform vec2 uRes; uniform float uGain;
${DEPTH_GLSL}
float hex(vec2 p) { p = abs(p); return max(dot(p, vec2(0.5, 0.8660254)), p.x); }
void main() {
  vec3 n = normalize(vN), i = normalize(vI); float ang = acos(clamp(dot(n, i), -1.0, 1.0));
  float wave = vT * 1.5, reach = 0.32 + 0.6 * vT; if (ang > reach + 0.5) discard;
  float room = viewDepth(gl_FragCoord.xy / uRes) - vW; if (room < 0.0) discard;
  // Flat tiles laid out from the point of impact, so they are never distorted where they are brightest.
  vec3 u = normalize(abs(i.y) < 0.9 ? cross(i, vec3(0.0, 1.0, 0.0)) : cross(i, vec3(1.0, 0.0, 0.0))), w = cross(i, u), f = n - i * dot(n, i);
  vec2 p = vec2(dot(f, u), dot(f, w)) / max(length(f), 1e-4) * ang * vCell, s = vec2(1.0, 1.7320508), ga = mod(p, s) - s * 0.5, gb = mod(p - s * 0.5, s) - s * 0.5, g = dot(ga, ga) < dot(gb, gb) ? ga : gb;
  float e = hex(g), px = fwidth(p.x) + fwidth(p.y), line = smoothstep(0.5 - 0.07 - px, 0.5, e), id = fract(sin(dot(p - g, vec2(12.99, 78.23))) * 43758.5);
  float fade = (1.0 - vT) * (1.0 - vT), spot = exp(-ang * ang / (0.02 + 0.10 * vT)), ring = exp(-pow((ang - wave * 0.62) / 0.10, 2.0));
  vec3 face = normalize(cross(dFdx(vP), dFdy(vP))); float rim = pow(1.0 - abs(dot(face, normalize(vP))), 2.0);
  float k = (spot * (0.75 + 1.1 * line) + ring * (0.12 + 0.75 * line) * (0.4 + id)) * fade + rim * 0.22 * fade * smoothstep(reach + 0.5, reach * 0.5, ang);
  k *= vK * smoothstep(0.0, 0.25, room / 2.0 + 0.1);
  gl_FragColor = vec4((vC * k * 3.2 + vec3(1.0) * spot * fade * vK * 1.1) * uGain, min(k * 0.34, 0.5));
}`;

export class Ordnance {
  /** Damage landed. The caller decides what that means and what it looks like: see shieldHit and hullHit. */
  onHit: (target: Body, damage: number, point: THREE.Vector3, shot: Shot) => void = () => {};
  /** For sound and shaking: something went up, something was fired. */
  onBoom: (pos: THREE.Vector3, size: number) => void = () => {};
  onFire: (shot: Shot) => void = () => {};
  /** Metres to a building along a line, and what to do when something fired gets there. */
  wall: (from: THREE.Vector3, dir: THREE.Vector3, range: number) => number = () => Infinity;
  onWall: (point: THREE.Vector3, dir: THREE.Vector3, shot: Shot) => void = () => {};
  /** A missile that never arrived: fooled by a flare, or shot down by `by`. */
  onSpoil: (shot: Shot, how: 'flare' | 'shot', at: THREE.Vector3, by: string) => void = () => {};
  /** Flares still burning. */
  private decoys: Decoy[] = [];
  private seekers: Bolt[] = [];
  private motes: Mote[] = [];
  private spareMotes: Mote[] = [];
  private bolts: Bolt[] = [];
  private rays: Ray[] = [];
  private chunks: Chunk[] = [];
  private ripples: Ripple[] = [];
  private due: Due[] = [];
  private clock = 0;
  private origin = V();
  private lit: Floating;
  private fx: Floating;
  private day = new Daylight();
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private bufs: THREE.InstancedBufferAttribute[];
  private n = 0;
  private shield: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private shieldBufs: THREE.InstancedBufferAttribute[];
  private junk: THREE.InstancedMesh;
  private junkHeat: THREE.InstancedBufferAttribute;
  private time = { value: 0 };
  private gain = { value: 1 };
  /** The turning world everything here is carried along with, if one is close. */
  private frame: { pos: THREE.Vector3; quat: THREE.Quaternion } | null = null;
  private frameQ = new THREE.Quaternion();
  private colours = new Map<string, THREE.Color>();
  private order: Mote[] = [];
  /** Drawn empty for a few frames at first, so that the first shot does not wait for a shader. */
  private warm = 4;

  constructor(private world: World) {
    const shared = { ...world.pipe.depthUniforms, uTime: this.time, uGain: this.gain };
    const quad = new THREE.InstancedBufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    const attr = (g: THREE.InstancedBufferGeometry, name: string, cap: number) => { const q = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, q); return q; };
    this.bufs = ['aA', 'aB', 'aC', 'aD'].map((k) => attr(quad, k, MOTES));
    const blend = { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
    const { uSunV, uStarAmb } = world.lit, { uSunE, uSkyAmb } = this.day;
    this.mesh = new THREE.Mesh(quad, new THREE.ShaderMaterial({ ...blend, uniforms: { ...shared, uVol: { value: world.tex.volume }, uSunV, uSunE, uStarAmb, uSkyAmb }, vertexShader: VERT, fragmentShader: FRAG }));
    const ball = new THREE.IcosahedronGeometry(1, 9), dome = new THREE.InstancedBufferGeometry();
    dome.setAttribute('position', ball.getAttribute('position'));
    this.shieldBufs = ['aP', 'aH', 'aR', 'aI', 'aT'].map((k) => attr(dome, k, RIPPLES));
    this.shield = new THREE.Mesh(dome, new THREE.ShaderMaterial({ ...blend, uniforms: shared, vertexShader: SHIELD_VERT, fragmentShader: SHIELD_FRAG }));
    ball.dispose();
    const shard = shardGeometry();
    this.junkHeat = new THREE.InstancedBufferAttribute(new Float32Array(CHUNKS), 1).setUsage(THREE.DynamicDrawUsage);
    shard.setAttribute('aHeat', this.junkHeat);
    this.junk = new THREE.InstancedMesh(shard, patchLit(new THREE.MeshStandardMaterial({ color: 0x4a4744, roughness: 0.62, metalness: 0.4, side: THREE.DoubleSide, flatShading: true }), world.lit, {
      key: 'shard', vertPars: 'attribute float aHeat; varying float vHeat; varying vec3 vAt;', vertBegin: 'vHeat = aHeat; vAt = position;', fragPars: 'varying float vHeat; varying vec3 vAt;',
      // Torn edges cool last.
      emissive: 'float hot = vHeat * smoothstep(0.35, 1.0, length(vAt)); totalEmissiveRadiance += vec3(1.0, 0.2, 0.03) * hot * 5.0 + vec3(1.0, 0.6, 0.2) * hot * hot * 6.0;',
    }), CHUNKS);
    this.junk.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.lit = new Floating(world, this.origin);
    this.fx = new Floating(world, this.origin);
    this.lit.add(this.junk);
    this.fx.add(this.shield, this.mesh);
    this.shield.renderOrder = 5;
    this.mesh.renderOrder = 6;
    for (const m of [this.mesh, this.shield, this.junk]) { m.frustumCulled = false; }
    this.junk.count = this.mesh.geometry.instanceCount = this.shield.geometry.instanceCount = 0;
    world.scene.add(this.lit);
    world.fx.add(this.fx);
  }

  // ------------------------------------------------------------ firing

  private colour(css: string) {
    let q = this.colours.get(css);
    if (!q) {
      // Light, not paint: push the weakest channel down so it does not end up pastel.
      q = new THREE.Color(css);
      const lo = Math.min(q.r, q.g, q.b) * 0.75, hi = Math.max(q.r, q.g, q.b, 1e-3) - lo;
      q.setRGB((q.r - lo) / hi, (q.g - lo) / hi, (q.b - lo) / hi);
      this.colours.set(css, q);
    }
    return q;
  }

  fire(s: Shot) {
    const own = this.colour(s.css ?? { pulse: '#6fb4ff', cannon: '#ffc36b', beam: '#5cf2c0', flak: '#ffb050', missile: '#ffd9a0', lance: '#8fd0ff', gatling: '#ffd36b', mortar: '#6dff8f', arc: '#b79bff', swarm: '#ffc08a', nova: '#9fe4ff', well: '#a274ff', mine: '#ff6d5a' }[s.kind]), { r, g, b: bl } = own;
    s = { ...s, pos: s.pos.clone(), vel: s.vel.clone(), dir: s.dir.clone().normalize() };
    if (s.kind === 'beam') {
      const have = s.gun === undefined ? undefined : this.rays.find((q) => q.s.kind === 'beam' && q.s.by === s.by && q.s.gun === s.gun);
      if (have) { have.s = s; have.pos.copy(s.pos); have.dir.copy(s.dir); have.hold = 0.16; have.next = 0; return; }
      this.rays.push({ s, pos: s.pos.clone(), dir: s.dir.clone(), len: s.range, age: 0, hold: 0.16, next: 0, r, g, b: bl, hit: null });
      this.onFire(s);
      return;
    }
    if (s.kind === 'lance') {
      this.rays.push({ s, pos: s.pos.clone(), dir: s.dir.clone(), len: s.range, age: 0, hold: LANCE.charge + LANCE.burn, next: LANCE.charge, r, g, b: bl, hit: null });
      this.onFire(s);
      return;
    }
    if (s.kind === 'arc') { this.chain(s, r, g, bl); this.onFire(s); return; }
    if (s.kind === 'nova') {
      this.rays.push({ s, pos: s.pos.clone(), dir: s.dir.clone(), len: s.range, age: 0, hold: 0.55, next: 0, r, g, b: bl, hit: null });
      this.glow(s.pos, s.vel, 20, 0.22, r * 6, g * 6, bl * 6); this.ring(b.copy(s.pos).addScaledVector(s.dir, 22), s.vel, s.dir, 0.4, 2, 26, r * 0.7, g * 0.7, bl * 0.7);
      this.onFire(s);
      return;
    }
    if (this.bolts.length > 420) this.bolts.shift();
    const q: Bolt = { s, x: s.pos.x, y: s.pos.y, z: s.pos.z, vx: s.vel.x + s.dir.x * s.speed, vy: s.vel.y + s.dir.y * s.speed, vz: s.vel.z + s.dir.z * s.speed, left: s.range, trail: 0, age: 0, r, g, b: bl, ground: false, wall: false, puffed: 0 };
    // Where the ground is along the way is worked out once, here.
    const land = this.floor(s.pos, s.dir, s.range);
    if (land < s.range && s.kind !== 'missile' && s.kind !== 'swarm') { q.left = land; q.ground = true; }
    if ((s.kind !== 'missile' && s.kind !== 'swarm') || !s.target) { const w = this.wall(s.pos, s.dir, q.left); if (w < q.left) { q.left = w; q.ground = q.wall = true; } }
    this.bolts.push(q);
    const big = s.kind === 'cannon' ? 2 : s.kind === 'mortar' || s.kind === 'well' ? 3.4 : s.kind === 'swarm' ? 1.4 : s.kind === 'missile' ? 2.4 : s.kind === 'flak' ? 1.6 : 1;
    // The player's own light up the gun they came out of, and spit.
    const mine = s.by === 'player' && !seeker(s.kind);
    // From the seat, a gun close under the line of sight would white out whoever it is pointed at: the flash keeps to its own side.
    const seen = a.copy(s.pos).sub(this.world.camPos), room = mine ? Math.max(0.5, seen.length() * seen.angleTo(s.dir) * 0.8) : Infinity;
    this.glow(s.pos, s.vel, Math.min(room, 3.4 * big * (mine ? 1.35 : 1)), mine ? 0.09 : 0.07, r * 7, g * 7, bl * 7);
    if (mine) this.spark(s.pos, s.vel, a.copy(s.dir).multiplyScalar(rnd(90, 170)).add(this.any(b, 14)), 0.09, 0.22 * big, r, g, bl, 8, 0.05);
    if (big > 1.5) for (let i = 0; i < 3; i++) this.spark(s.pos, s.vel, a.copy(s.dir).multiplyScalar(rnd(60, 190)).add(this.any(b, 26)), 0.12, 0.35, 1, 0.7, 0.35, 7);
    if (s.kind === 'missile') this.puff(s.pos, s.vel, a.copy(s.dir).multiplyScalar(-14), 0.9, 1, 5, 0.7);
    this.onFire(s);
  }

  // ------------------------------------------------------------ missiles, and getting rid of them

  /** Missiles making for somebody, nearest first. */
  /** Shots that have gone into a ball round `a` come out of the far side of the same ball round `b`, going the way they were. How many did. */
  through(a: THREE.Vector3, b: THREE.Vector3, r: number): number {
    let n = 0; for (const q of this.bolts) {
      if (q.dead) continue; const x = q.x - a.x, y = q.y - a.y, z = q.z - a.z, v = Math.hypot(q.vx, q.vy, q.vz) || 1; if (x * x + y * y + z * z > r * r || x * q.vx + y * q.vy + z * q.vz > 0) continue;
      const k = (x * q.vx + y * q.vy + z * q.vz) / (v * v), o = (r * 1.03) / v; q.x = b.x + x - q.vx * k + q.vx * o; q.y = b.y + y - q.vy * k + q.vy * o; q.z = b.z + z - q.vz * k + q.vz * o; n++;
    }
    return n;
  }
  /** Every shot within reach of a point that is not `by` this one goes out. How many there were. */
  still(at: THREE.Vector3, r: number, by: string): number { let n = 0; for (const q of this.bolts) if (!q.dead && q.s.by !== by && Math.hypot(q.x - at.x, q.y - at.y, q.z - at.z) <= r) { q.dead = true; n++; } return n; }
  /** Everything loose that is not `by` this one, shots and scraps alike, bends towards a point; what gets within `gulp` of it is gone. How much went. */
  drawIn(at: THREE.Vector3, reach: number, pull: number, gulp: number, dt: number, by: string): number {
    let n = 0; const one = (q: { x: number; y: number; z: number; vx: number; vy: number; vz: number }) => { const x = at.x - q.x, y = at.y - q.y, z = at.z - q.z, l = Math.hypot(x, y, z); if (l > reach) return false; if (l < gulp || l < 1) { n++; return true; } const k = (pull * dt * Math.min(4, (reach / l) ** 1.2 * 0.5)) / l, v0 = Math.hypot(q.vx, q.vy, q.vz); q.vx += x * k; q.vy += y * k; q.vz += z * k; if (Math.hypot(q.vx, q.vy, q.vz) > v0 + 400) { q.vx *= 0.97; q.vy *= 0.97; q.vz *= 0.97; } return false; };
    for (const q of this.bolts) if (!q.dead && q.s.by !== by && one(q)) q.dead = true;
    for (const o of this.chunks) if (one(o)) o.t = o.dur;
    return n;
  }
  inbound(id: string): Inbound[] {
    const out: Inbound[] = [];
    for (const q of this.bolts) {
      const t = q.s.target;
      if (q.dead || q.fooled || !t || t.id !== id || (q.s.kind !== 'missile' && q.s.kind !== 'swarm')) continue;
      const x = t.pos.x - q.x, y = t.pos.y - q.y, z = t.pos.z - q.z, far = Math.hypot(x, y, z) || 1, close = ((q.vx - t.vel.x) * x + (q.vy - t.vel.y) * y + (q.vz - t.vel.z) * z) / far;
      out.push({ pos: new THREE.Vector3(q.x, q.y, q.z), vel: new THREE.Vector3(q.vx, q.vy, q.vz), far, eta: far / Math.max(close, 60), by: q.s.by });
    }
    return out.sort((p, q) => p.far - q.far);
  }
  /** A fan of burning flares off the back of a ship. Whatever is chasing it has to choose. Returns how many chose wrong. */
  flare(o: Body, back: THREE.Vector3, n = 6): number {
    const made: Decoy[] = [];
    for (let i = 0; i < n; i++) {
      const v = V().copy(o.vel).multiplyScalar(0.9).addScaledVector(back, rnd(26, 60)).add(this.any(a, rnd(44, 80)));
      const f: Decoy = { id: `flare${Math.floor(Math.random() * 1e9)}`, by: o.id, side: o.side, pos: V().copy(o.pos).addScaledVector(back, o.radius * 0.7), vel: v, radius: 3, t: -i * 0.07, dur: rnd(2.6, 3.6), puffed: 0 };
      this.decoys.push(f); made.push(f);
    }
    if (this.decoys.length > 60) this.decoys.splice(0, this.decoys.length - 60);
    this.glow(made[0]!.pos, o.vel, 40, 0.16, 7, 5, 3);
    let fooled = 0;
    for (const q of this.bolts) {
      if (q.dead || q.fooled || q.s.target?.id !== o.id || (q.s.kind !== 'missile' && q.s.kind !== 'swarm')) continue;
      const d = Math.hypot(q.x - o.pos.x, q.y - o.pos.y, q.z - o.pos.z);
      // Thrown early they nearly always work. Thrown at the last moment, it has already seen your face.
      if (d > 3200 || Math.random() > (q.s.locked ? 0.55 : 0.93) * smoothstep(40, 260, d)) continue;
      q.fooled = true; q.s.target = made[Math.floor(Math.random() * made.length)]!; fooled++;
    }
    return fooled;
  }
  /** A missile comes apart short of where it was going. */
  private spoil(q: Bolt, how: 'flare' | 'shot', by: string) {
    if (q.dead) return;
    q.dead = true;
    a.set(q.x, q.y, q.z); b.copy(q.s.vel);
    this.onSpoil(q.s, how, a.clone(), by);
    this.blast(V().copy(a), V().copy(b), 6, 0.7);
  }
  /** Whether a round passed close enough to somebody else's missile to set it off. */
  private intercept(q: Bolt, dx: number, dy: number, dz: number, dt: number): boolean {
    const s = q.s, near = s.by === 'player' ? 13 : 7;
    for (const m of this.seekers) {
      if (m.dead || m.s.side === s.side) continue;
      const ax = q.x - m.x + m.vx * dt, ay = q.y - m.y + m.vy * dt, az = q.z - m.z + m.vz * dt, bx = q.x + dx - m.x, by = q.y + dy - m.y, bz = q.z + dz - m.z, ux = bx - ax, uy = by - ay, uz = bz - az;
      const L = ux * ux + uy * uy + uz * uz, t = L > 1e-6 ? clamp(-(ax * ux + ay * uy + az * uz) / L, 0, 1) : 0, x = ax + ux * t, y = ay + uy * t, z = az + uz * t;
      if (x * x + y * y + z * z > near * near) continue;
      this.spoil(m, 'shot', s.by);
      return true;
    }
    return false;
  }
  /** Clears missiles from round a burst. */
  private sweep(p: THREE.Vector3, r: number, s: Shot) {
    for (const m of this.seekers) if (!m.dead && m.s.side !== s.side && (m.x - p.x) ** 2 + (m.y - p.y) ** 2 + (m.z - p.z) ** 2 < r * r) this.spoil(m, 'shot', s.by);
  }
  private burning(dt: number) {
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const f = this.decoys[i]!;
      if ((f.t += dt) > f.dur) { this.decoys.splice(i, 1); continue; }
      if (f.t < 0) continue;
      f.vel.multiplyScalar(Math.exp(-dt * 0.35));
      f.pos.addScaledVector(f.vel, dt);
      f.puffed += dt;
      if (f.puffed > 0.05) { f.puffed = 0; this.puff(f.pos, d.copy(f.vel).multiplyScalar(0.8), this.any(a, 2), 0.5, 0.9, 5.5, 1.5, 0.35); }
      if (Math.random() < dt * 26) this.spark(f.pos, f.vel, this.any(a, rnd(10, 34)), rnd(0.2, 0.5), 0.14, 1, 0.8, 0.45, 8, 0.07);
    }
  }
  /** A light held for a frame or two, for things with lamps on. */
  lamp(p: THREE.Vector3, vel: THREE.Vector3, css: string, size: number, k: number) { const q = this.colour(css); this.glow(p, vel, size, 0.045, q.r * k, q.g * k, q.b * k); }
  /** Air, coolant or somebody's lunch leaving through a hole. */
  vent(p: THREE.Vector3, vel: THREE.Vector3, out: THREE.Vector3, size: number) {
    this.puff(p, vel, a.copy(out).multiplyScalar(rnd(26, 44) * Math.sqrt(size)), 0, 0.35 * size, 3.6 * size, 0.7, 0.3);
    if (Math.random() < 0.4) this.spark(p, vel, a.copy(out).multiplyScalar(rnd(30, 70)).add(this.any(b, 14)), 0.3, 0.1 * size, 0.8, 0.9, 1, 4, 0.05);
  }

  private ring(p: THREE.Vector3, vel: THREE.Vector3, n: THREE.Vector3, dur: number, s0: number, s1: number, r: number, g: number, bl: number) {
    const m = this.mote(P.Ring, p, vel, dur, s0, s1);
    if (m) { m.nx = n.x; m.ny = n.y; m.nz = n.z; m.r = r; m.g = g; m.b = bl; }
  }
  /** A charge being held: call every frame. */
  gather(p: THREE.Vector3, vel: THREE.Vector3, css: string, k: number) {
    const { r, g, b: bl } = this.colour(css);
    this.glow(p, vel, 3 + 17 * k, 0.05, r * 5 * k, g * 5 * k, bl * 5 * k);
    for (let i = 0; i < 2; i++) if (Math.random() < 0.5 + k * 0.5) { this.any(a, rnd(14, 34)); const m = this.mote(P.Bolt, b.copy(p).add(a), vel, 0.28, 0.16, 0.05); if (m) { m.vx = -a.x * 3.4; m.vy = -a.y * 3.4; m.vz = -a.z * 3.4; m.r = r * 7; m.g = g * 7; m.b = bl * 7; m.len = 0.07; } }
  }
  /** One crooked line of lightning. */
  private crackle(from: THREE.Vector3, to: THREE.Vector3, vel: THREE.Vector3, w: number, r: number, g: number, bl: number) {
    const L = from.distanceTo(to), n = clamp(Math.round(L / 20), 7, 30), p = from.clone(), q = V();
    for (let i = 1; i <= n; i++) {
      q.copy(from).lerp(to, i / n);
      if (i < n) q.add(this.any(a, (L / n) * 0.42));
      const m = this.mote(P.Beam, p, vel, rnd(0.12, 0.24), w, w * 0.5);
      if (m) { m.nx = q.x - p.x; m.ny = q.y - p.y; m.nz = q.z - p.z; m.r = r * 8; m.g = g * 8; m.b = bl * 8; }
      p.copy(q);
    }
  }
  private known: Body[] = [];
  /** Lightning: whoever is nearest the middle, and then whoever is nearest to them. */
  private chain(s: Shot, r: number, g: number, bl: number) {
    const open = (o: Body) => o.side !== s.side && o.id !== s.by && (o === s.target || !s.fair || s.fair(o)), far = (o: Body, p: THREE.Vector3) => Math.max(0, o.gap ? o.gap(p) : o.pos.distanceTo(p) - o.radius);
    let mark: Body | null = null, best = 0.3;
    for (const o of this.known) {
      if (!open(o) || far(o, s.pos) > s.range) continue;
      const off = a.copy(o.pos).sub(s.pos).angleTo(s.dir) - Math.atan2(o.radius, a.length()) - (o === s.target ? 0.12 : 0);
      if (off < best) { best = off; mark = o; }
    }
    this.glow(s.pos, s.vel, 6, 0.08, r * 7, g * 7, bl * 7);
    if (!mark) { const to = V().copy(s.pos).addScaledVector(s.dir, s.range * rnd(0.12, 0.25)).add(this.any(b, 40)); this.crackle(s.pos, to, s.vel, 0.4, r, g, bl); return; }
    const done = new Set<Body>(); let from = s.pos.clone(), worth = s.damage, vel = s.vel;
    for (let i = 0; i < 5 && mark; i++) {
      done.add(mark);
      const skin: THREE.Vector3 = V().copy(from).sub(mark.pos).setLength(Math.min(mark.radius * 0.8, from.distanceTo(mark.pos))).add(mark.pos);
      this.crackle(from, skin, vel, 0.55 - i * 0.07, r, g, bl); this.glow(skin, mark.vel, 12, 0.12, r * 7, g * 7, bl * 7);
      for (let k = 0; k < 4; k++) this.spark(skin, mark.vel, this.any(a, rnd(40, 130)), rnd(0.15, 0.4), 0.14, r, g, bl, 8, 0.06);
      this.onHit(mark, worth, skin.clone(), s);
      worth *= 0.72; from = skin; vel = mark.vel;
      let next: Body | null = null, near = 950;
      for (const o of this.known) { if (!open(o) || done.has(o)) continue; const d = far(o, skin); if (d < near) { near = d; next = o; } }
      mark = next;
    }
  }

  /** What a straight line meets first, for sights and for beams. */
  probe(from: THREE.Vector3, dir: THREE.Vector3, range: number, bodies: Body[], side: number, by: string): { body: Body | null; far: number; wall?: boolean } {
    let far = range, body: Body | null = null;
    for (const q of bodies) {
      if (q.side === side || q.id === by) continue;
      a.copy(from).sub(q.pos);
      const t = strike(q, a.x, a.y, a.z, a.x + dir.x * far, a.y + dir.y * far, a.z + dir.z * far);
      if (t >= 0) { far *= t; body = q; }
    }
    const land = this.floor(from, dir, far), wall = this.wall(from, dir, Math.min(far, land));
    if (wall < far && wall < land) return { body: null, far: wall, wall: true };
    return land < far ? { body: null, far: land } : { body, far };
  }
  /** Metres to the ground along a line, or Infinity. */
  private floor(from: THREE.Vector3, dir: THREE.Vector3, range: number) {
    const n = this.world.nearest, R = n.def.radius, alt = from.distanceTo(n.pos) - R;
    if (!n.terrain || alt > range + 9000) return Infinity;
    const q = qa.copy(n.quat).invert(), steps = 10;
    for (let i = 1, last = 0; i <= steps; i++) {
      const t = range * (i / steps) * (0.4 + 0.6 * (i / steps));
      d.copy(from).addScaledVector(dir, t).sub(n.pos).applyQuaternion(q);
      const r = d.length();
      d.divideScalar(r);
      const h = r - R - Math.max(n.terrain.height(d.x, d.y, d.z), n.def.ocean ? 0 : -1e9);
      if (h < 0) return Math.max(last, t + h * 0.5);
      last = t;
    }
    return Infinity;
  }

  // ------------------------------------------------------------ what it looks like

  private mote(kind: P, p: THREE.Vector3, drift: THREE.Vector3, dur: number, s0: number, s1: number): Mote | null {
    if (this.motes.length >= MOTES - 460) return null;
    const m = this.spareMotes.pop() ?? ({} as Mote);
    m.kind = kind; m.x = p.x; m.y = p.y; m.z = p.z; m.bx = drift.x; m.by = drift.y; m.bz = drift.z; m.vx = m.vy = m.vz = 0; m.drag = 0; m.t = 0; m.dur = dur; m.s0 = s0; m.s1 = s1;
    m.r = m.g = m.b = 1; m.heat = 0; m.alpha = 1; m.seed = Math.random(); m.len = 0; m.nx = 0; m.ny = 1; m.nz = 0;
    this.motes.push(m);
    return m;
  }
  private any(out: THREE.Vector3, r: number) {
    const h = Math.random() * TAU, y = Math.random() * 2 - 1, k = Math.sqrt(1 - y * y);
    return out.set(Math.cos(h) * k * r, y * r, Math.sin(h) * k * r);
  }
  private glow(p: THREE.Vector3, drift: THREE.Vector3, size: number, dur: number, r: number, g: number, bl: number) {
    const m = this.mote(P.Glow, p, drift, dur, size, size * 0.7);
    if (m) { m.r = r; m.g = g; m.b = bl; }
  }
  private spark(p: THREE.Vector3, drift: THREE.Vector3, v: THREE.Vector3, dur: number, size: number, r: number, g: number, bl: number, k: number, len = 0.05) {
    const m = this.mote(P.Bolt, p, drift, dur, size, size * 0.4);
    if (!m) return;
    m.vx = v.x; m.vy = v.y; m.vz = v.z; m.r = r * k; m.g = g * k; m.b = bl * k; m.len = len; m.drag = 0.6; m.alpha = 0.3;
  }
  /** Fire that cools to smoke. `heat` near 1.2 starts white; 0 is smoke from the first. */
  puff(p: THREE.Vector3, drift: THREE.Vector3, v: THREE.Vector3, heat: number, s0: number, s1: number, dur: number, alpha = 1, pale = 0) {
    const m = this.mote(P.Fire, p, drift, dur, s0, s1);
    if (!m) return;
    const k = rnd(0.07, 0.16) + pale;
    m.vx = v.x; m.vy = v.y; m.vz = v.z; m.drag = 1.8; m.heat = heat; m.alpha = alpha; m.r = k; m.g = k * 0.95; m.b = k * 0.9;
  }
  /** A flash of tiles spreading over a shield from where it was struck. */
  shieldHit(q: Body, point: THREE.Vector3, strength = 1, css = '#6cc4ff') {
    const i = b.copy(point).sub(q.pos), col = this.colour(css);
    if (q.at) i.applyQuaternion(qa.copy(q.at).invert());
    if (q.half) i.divide(q.half);
    if (i.lengthSq() < 1e-6) i.set(0, 0, -1);
    i.normalize();
    // Rapid fire on one spot feeds one ripple.
    const same = this.ripples.find((o) => o.b === q && o.t < 0.35 && o.d.dot(i) > 0.985);
    if (same) { same.k = Math.min(1.7, same.k * (1 - same.t) + strength * 0.6); same.t = Math.min(same.t, 0.06); return; }
    if (this.ripples.length >= RIPPLES) this.ripples.shift();
    this.ripples.push({ b: q, d: i.clone(), t: 0, k: clamp(strength, 0.25, 1.7), r: col.r, g: col.g, bl: col.b });
  }
  /** Sparks and a lick of flame off bare hull. */
  hullHit(point: THREE.Vector3, vel: THREE.Vector3, size = 1) {
    this.glow(point, vel, 5 * size, 0.1, 6, 3.6, 1.6);
    for (let i = 0; i < 5; i++) this.spark(point, vel, this.any(a, rnd(25, 90) * Math.sqrt(size)), rnd(0.25, 0.6), 0.16 * size, 1, 0.55, 0.2, rnd(4, 9), 0.07);
    this.puff(point, vel, this.any(a, 6), 0.85, 0.7 * size, 3.4 * size, 0.55, 0.8);
  }
  private shard(p: THREE.Vector3, drift: THREE.Vector3, speed: number, size: number, dur: number, trail: number) {
    if (this.chunks.length >= CHUNKS) this.chunks.shift();
    this.any(a, speed);
    this.chunks.push({ x: p.x, y: p.y, z: p.z, vx: drift.x + a.x, vy: drift.y + a.y, vz: drift.z + a.z, q: new THREE.Quaternion().random(), ax: this.any(V(), 1), w: rnd(0.6, 5) / Math.pow(Math.max(size, 1), 0.35), sx: size * rnd(0.4, 1.2), sy: size * rnd(0.4, 1), sz: size * rnd(0.5, 1.7), t: 0, dur, heat: rnd(0.7, 1.3), trail });
  }

  /**
   * Something `size` metres across its radius goes up. A fighter is one crack and a cloud. Past about
   * 120 metres it takes seconds: fires walk through it, then the reactor lets go.
   */
  explode(pos: THREE.Vector3, vel: THREE.Vector3, size: number) {
    if (size > 120) {
      const n = Math.min(16, 6 + Math.round(size / 45));
      for (let i = 0; i < n; i++) this.later(0.15 + 3.1 * Math.pow(i / n, 0.8), a.copy(pos).add(this.any(b, size * rnd(0.2, 0.65))), vel, (p, v) => this.blast(p, v, size * rnd(0.09, 0.2), 0.6));
      this.later(3.5, pos, vel, (p, v) => this.reactor(p, v, size));
      this.blast(pos, vel, size * 0.2, 0.8);
      return;
    }
    this.blast(pos, vel, size, 1);
    if (size > 9) for (let i = 0; i < 2; i++) this.later(rnd(0.12, 0.45), a.copy(pos).add(this.any(b, size * 0.7)), vel, (p, v) => this.blast(p, v, size * rnd(0.3, 0.5), 0.5));
  }
  /** Runs something later, at a place that keeps drifting until then. */
  later(wait: number, pos: THREE.Vector3, vel: THREE.Vector3, run: (p: THREE.Vector3, v: THREE.Vector3) => void) {
    const p = pos.clone(), v = vel.clone();
    this.due.push({ at: this.clock + wait, pos: p, vel: v, run: () => run(p, v) });
  }
  /** One explosion. `rich` thins it out for the small ones that come in crowds. */
  blast(pos: THREE.Vector3, vel: THREE.Vector3, size: number, rich = 1) {
    const slow = Math.pow(Math.max(size, 4) / 12, 0.42), far = pos.distanceTo(this.world.camPos), lod = far > size * 260 ? 0.35 : 1, n = Math.round((7 + Math.min(size, 60) * 0.12) * rich * lod) + 2;
    this.glow(pos, vel, size * 9, 0.2 * slow, 6, 4.4, 2.8);
    this.glow(pos, vel, size * 2.6, 0.34 * slow, 7, 4.6, 2.4);
    for (let i = 0; i < n; i++) {
      this.any(a, size * rnd(0.15, 1.5) / slow);
      this.puff(b.copy(pos).addScaledVector(a, 0.12 * slow), vel, a, rnd(0.95, 1.5), size * rnd(0.22, 0.4), size * rnd(0.65, 1.35), rnd(1.1, 2.5) * slow);
    }
    for (let i = 0, k = Math.round((16 + size * 0.3) * rich * lod); i < k && i < 46; i++) this.spark(pos, vel, this.any(a, size * rnd(2, 8) / slow), rnd(0.5, 1.5) * slow, Math.max(0.14, size * 0.018), 1, rnd(0.4, 0.75), 0.2, rnd(3, 9), 0.09 * slow);
    if (rich > 0.7) {
      const m = this.mote(P.Ring, pos, vel, 0.75 * slow, size * 0.4, size * 6);
      if (m) { this.any(a, 1); m.nx = a.x; m.ny = a.y; m.nz = a.z; m.r = 0.9; m.g = 0.66; m.b = 0.46; }
    }
    for (let i = 0, k = Math.round((5 + Math.min(size, 40) * 0.2) * rich * lod); i < k; i++) this.shard(b.copy(pos).add(this.any(a, size * 0.25)), vel, size * rnd(0.5, 2.6) / slow, size * rnd(0.06, 0.24), rnd(4, 9) * Math.sqrt(slow), i < 5 && size > 5 ? rnd(0.7, 1.6) : 0);
    this.onBoom(pos, size);
  }
  /** The end of a big ship: a flash that fills the hull, two rings, a slow cloud and a field of wreckage. */
  reactor(pos: THREE.Vector3, vel: THREE.Vector3, size: number) {
    const slow = Math.pow(size / 12, 0.42);
    this.glow(pos, vel, size * 7, 1.1, 7, 5.6, 4.6);
    this.glow(pos, vel, size * 2, 1.8, 8, 5.6, 3.6);
    this.any(d, 1);
    for (const [s1, dur, k] of [[9, 3.4, 1.5], [5, 4.2, 0.9]] as const) {
      const m = this.mote(P.Ring, pos, vel, dur, size * 0.3, size * s1);
      if (m) { m.nx = d.x; m.ny = d.y; m.nz = d.z; m.r = 0.6 * k; m.g = 0.75 * k; m.b = 1.1 * k; }
      this.any(d, 1);
    }
    for (let i = 0; i < 46; i++) {
      this.any(a, (size * rnd(0.1, 1.25)) / slow);
      this.puff(b.copy(pos).addScaledVector(a, rnd(0.1, 0.9)), vel, a, rnd(0.9, 1.7), size * rnd(0.16, 0.34), size * rnd(0.4, 0.95), rnd(1.6, 4.4) * Math.sqrt(slow));
    }
    for (let i = 0; i < 70; i++) this.spark(pos, vel, this.any(a, (size * rnd(1.5, 6)) / slow), rnd(1, 3.4) * Math.sqrt(slow), size * 0.007, 1, rnd(0.4, 0.8), 0.25, rnd(4, 10), 0.22);
    for (let i = 0; i < 70; i++) this.shard(b.copy(pos).add(this.any(a, size * 0.4)), vel, (size * rnd(0.15, 1.5)) / slow, size * rnd(0.015, 0.075), rnd(9, 20), i < 16 ? rnd(2, 4) : 0);
    this.onBoom(pos, size);
  }

  // ------------------------------------------------------------ every frame

  /** Call after everything has moved. `bodies` is all that can be hit, the player included. */
  update(dt: number, time: number, bodies: Body[], cam: THREE.Vector3) {
    this.time.value = time % 600;
    this.clock += dt;
    // Dark worlds are seen with wide eyes; fire need not be that bright.
    this.gain.value = clamp(Math.pow(0.42 / this.world.pipe.exposure, 0.75), 0.24, 1.25);
    this.carry(cam);
    this.known = bodies;
    if (dt > 0) {
      this.seekers.length = 0;
      for (const q of this.bolts) if (q.s.kind === 'missile' || q.s.kind === 'swarm') this.seekers.push(q);
      this.burning(dt);
      for (let i = this.bolts.length - 1; i >= 0; i--) if (!this.fly(this.bolts[i]!, dt, bodies)) this.bolts.splice(i, 1);
      for (let i = this.rays.length - 1; i >= 0; i--) if (!this.burn(this.rays[i]!, dt, bodies)) this.rays.splice(i, 1);
      for (const q of this.due) q.pos.addScaledVector(q.vel, dt);
      for (let i = this.due.length - 1; i >= 0; i--) if (this.due[i]!.at <= this.clock) this.due.splice(i, 1)[0]!.run();
      this.drift(dt);
    }
    this.draw(cam, dt);
  }

  /** Things low over a turning world turn with it, as the pilot does. Called before anybody fires, or the first shot of a frame gets turned twice and lands wide. */
  carry(cam: THREE.Vector3) {
    const n = this.world.nearest, near = cam.distanceTo(n.pos) < n.def.radius * 1.7 ? n : null;
    if (near && this.frame === near) {
      const q = qa.copy(near.quat).multiply(qb.copy(this.frameQ).invert()), C = spinC.copy(near.pos);
      if (Math.abs(q.w) < 1 - 1e-15) {
        const pt = (o: { x: number; y: number; z: number }) => { a.set(o.x, o.y, o.z).sub(C).applyQuaternion(q).add(C); o.x = a.x; o.y = a.y; o.z = a.z; }, dir = (o: { vx: number; vy: number; vz: number }) => { a.set(o.vx, o.vy, o.vz).applyQuaternion(q); o.vx = a.x; o.vy = a.y; o.vz = a.z; };
        for (const o of this.bolts) { pt(o); dir(o); }
        for (const o of this.rays) { pt(o.pos); o.dir.applyQuaternion(q); }
        for (const o of this.motes) { pt(o); dir(o); a.set(o.bx, o.by, o.bz).applyQuaternion(q); o.bx = a.x; o.by = a.y; o.bz = a.z; }
        for (const o of this.chunks) { pt(o); dir(o); }
        for (const o of this.due) { pt(o.pos); o.vel.applyQuaternion(q); }
        for (const o of this.decoys) { pt(o.pos); o.vel.applyQuaternion(q); }
      }
    }
    this.frame = near;
    if (near) this.frameQ.copy(near.quat);
  }

  private fly(q: Bolt, dt: number, bodies: Body[]): boolean {
    const s = q.s;
    if (q.dead) return false;
    q.age += dt;
    if (s.kind === 'mine') return this.lurk(q, dt, bodies);
    if (s.kind === 'well' && q.trail > 0) return this.swallow(q, dt, bodies);
    const seeks = s.kind === 'missile' || s.kind === 'swarm';
    let sp = Math.hypot(q.vx, q.vy, q.vz);
    if (seeks) {
      const t = s.target, live = !!t && (q.fooled ? this.decoys.includes(t as Decoy) : bodies.includes(t));
      if (live) {
        // Steers at where the mark will be, and only so hard: a good pilot can turn inside it, unless it was told exactly who to look for.
        const far = a.copy(t!.pos).sub(b.set(q.x, q.y, q.z)).length(), soon = Math.min(far / Math.max(s.speed, 1), 4);
        if (q.fooled && far < 16) { this.spoil(q, 'flare', (t as Decoy).by); return false; }
        a.addScaledVector(t!.vel, soon).addScaledVector(s.vel, -soon).normalize();
        b.set(q.vx, q.vy, q.vz).sub(s.vel).normalize();
        const off = b.angleTo(a), k = off > 1e-4 ? Math.min(1, ((s.turn ?? (s.kind === 'swarm' ? 3.4 : 2.1)) * Math.min(1, q.age * 1.6) * dt) / off) : 0;
        // It has to slow down to come round, like anybody.
        b.lerp(a, k).normalize().multiplyScalar(s.speed * (0.45 + 0.55 * smoothstep(0, 0.9, q.age)) * (s.locked ? 1 - 0.35 * smoothstep(0.4, 1.6, off) : 1)).add(s.vel);
        q.vx = b.x; q.vy = b.y; q.vz = b.z;
      } else if (q.fooled) q.left = Math.min(q.left, s.speed * 0.5);
      else if (!t) {
        const k = s.speed * (0.45 + 0.55 * smoothstep(0, 0.9, q.age));
        q.vx = s.vel.x + s.dir.x * k; q.vy = s.vel.y + s.dir.y * k; q.vz = s.vel.z + s.dir.z * k;
      }
      // Smoke laid by the metre, so that the line has no gaps in it.
      const own = Math.hypot(q.vx - s.vel.x, q.vy - s.vel.y, q.vz - s.vel.z), gap = s.kind === 'swarm' ? 22 : 13;
      q.puffed += own * dt;
      for (let n = 0; q.puffed > gap && n < 5; n++) {
        q.puffed -= gap;
        const w = q.puffed / Math.max(own, 1);
        a.set(q.x - q.vx * w + s.vel.x * w, q.y - q.vy * w + s.vel.y * w, q.z - q.vz * w + s.vel.z * w); b.copy(s.vel); d.set(q.vx, q.vy, q.vz).sub(s.vel).multiplyScalar(0.05);
        if (s.kind === 'swarm') this.puff(a, b, d, 0.7, 0.35, 1.9, 0.8, 0.45); else this.puff(a, b, d, 0.32, 0.8, 4.4, rnd(1.5, 2.1), 0.34, 0.42);
      }
      sp = Math.hypot(q.vx, q.vy, q.vz);
    }
    else if (s.turn && s.target && bodies.includes(s.target)) this.lean(q, s.target, s.turn * dt);
    // Range is measured from the gun, not from wherever the shooter was drifting.
    const run = Math.min(1, q.left / Math.max(s.speed * dt, 1e-6)), dx = q.vx * dt * run, dy = q.vy * dt * run, dz = q.vz * dt * run;
    let best = 2, hit: Body | null = null;
    const near = s.kind === 'flak' ? 26 : s.kind === 'mortar' ? 22 : s.kind === 'well' ? 60 : s.locked ? 13 : seeks ? 7 : 0;
    if (!seeks && this.seekers.length && s.kind !== 'well' && this.intercept(q, dx, dy, dz, dt) && s.kind !== 'mortar') return false;
    for (const o of bodies) {
      if (o.side === s.side || o.id === s.by) continue;
      // In the target's own frame, so that two fast things meet where they really met.
      const ax = q.x - o.pos.x + o.vel.x * dt, ay = q.y - o.pos.y + o.vel.y * dt, az = q.z - o.pos.z + o.vel.z * dt, bx = q.x + dx - o.pos.x, by = q.y + dy - o.pos.y, bz = q.z + dz - o.pos.z;
      const t = strike(o, ax, ay, az, bx, by, bz, near);
      if (t >= 0 && t < best) { best = t; hit = o; }
    }
    if (hit) {
      at.set(q.x + dx * best, q.y + dy * best, q.z + dz * best);
      if (s.kind === 'well') return this.open(q);
      if (s.kind === 'mortar') this.splash(at.clone(), hit.vel, s, bodies, q);
      else if (s.kind === 'flak') this.burst(q, bodies);
      else {
        if (s.kind === 'swarm') this.blast(at, hit.vel, 4.5, 0.45);
        else if (s.kind === 'missile') { this.blast(at, hit.vel, 12, 0.85); this.ring(at, hit.vel, this.any(d, 1), 0.45, 4, 58, 1.6, 1.1, 0.7); }
        else this.glow(at, hit.vel, s.kind === 'cannon' ? 9 : 5, 0.09, q.r * 5, q.g * 5, q.b * 5);
        this.onHit(hit, s.damage, at.clone(), s);
      }
      return false;
    }
    q.x += dx; q.y += dy; q.z += dz;
    q.left -= s.speed * dt;
    if (q.left > 0) return sp > 0;
    at.set(q.x, q.y, q.z);
    if (s.kind === 'well') return this.open(q);
    if (q.wall) this.onWall(at.clone(), c.set(q.vx, q.vy, q.vz).normalize().clone(), s);
    if (s.kind === 'mortar') this.splash(at.clone(), q.ground ? c.set(0, 0, 0) : s.vel, s, bodies, q);
    else if (s.kind === 'flak') this.burst(q, bodies);
    else if (seeks) this.blast(at, s.vel, s.kind === 'swarm' ? 3.5 : 6, 0.5);
    else if (q.ground) {
      a.copy(at).sub(this.world.nearest.pos).normalize().multiplyScalar(14);
      this.glow(at, c.set(0, 0, 0), 8, 0.12, q.r * 5, q.g * 5, q.b * 5);
      for (let i = 0; i < 2; i++) this.puff(at, c, b.copy(a).add(this.any(d, 7)), 0.5, 1, 7, 1.4, 0.7);
    }
    return false;
  }
  /** Bends a round toward where its mark is going, in the frame it was fired in. Once past, it is past. */
  private lean(q: Bolt, t: Body, most: number) {
    const v = q.s.vel, sp = q.s.speed;
    a.copy(t.pos).sub(b.set(q.x, q.y, q.z)); const soon = a.length() / sp;
    a.addScaledVector(t.vel, soon).addScaledVector(v, -soon).normalize(); b.set(q.vx, q.vy, q.vz).sub(v).normalize();
    const off = b.angleTo(a); if (off < 1e-5 || off > 0.6) return;
    b.lerp(a, Math.min(1, most / off)).normalize().multiplyScalar(sp).add(v); q.vx = b.x; q.vy = b.y; q.vz = b.z;
  }
  private burst(q: Bolt, bodies: Body[]) {
    const s = q.s, p = at.clone();
    this.glow(p, s.vel, 34, 0.14, 5, 3.4, 1.8);
    for (let i = 0; i < 3; i++) this.puff(p, s.vel, this.any(a, 26), 1.05, 2.5, rnd(8, 13), rnd(0.5, 0.9), 0.9);
    for (let i = 0; i < 9; i++) this.spark(p, s.vel, this.any(a, rnd(90, 240)), rnd(0.15, 0.32), 0.22, 1, 0.6, 0.25, 7, 0.05);
    this.onBoom(p, 5);
    this.sweep(p, BURST, s);
    for (const o of bodies) {
      if (o.side === s.side || o.id === s.by || o.pos.distanceTo(p) > o.radius + BURST) continue;
      const far = Math.max(o.gap ? o.gap(p) : o.pos.distanceTo(p) - o.radius, 0);
      if (far < BURST) this.onHit(o, s.damage * (1 - 0.7 * (far / BURST)), b.copy(p).sub(o.pos).setLength(Math.min(o.radius, o.pos.distanceTo(p))).add(o.pos).clone(), s);
    }
  }

  /** A bottle of sunlight, dropped. Everybody near gets some. */
  private splash(p: THREE.Vector3, vel: THREE.Vector3, s: Shot, bodies: Body[], q: { r: number; g: number; b: number }) {
    const R = s.splash ?? 100, v = vel.clone(), { r, g, b: bl } = q;
    this.glow(p, v, R * 1.9, 0.35, r * 7, g * 7, bl * 7); this.glow(p, v, R * 0.6, 0.6, 8, 8, 8);
    for (let i = 0; i < 2; i++) this.ring(p, v, this.any(d, 1), 0.6 + i * 0.25, R * 0.1, R * (1.05 + i * 0.4), r * 1.6, g * 1.6, bl * 1.6);
    for (let i = 0; i < 26; i++) this.spark(p, v, this.any(a, R * rnd(1.2, 4)), rnd(0.3, 0.8), R * 0.004, r, g, bl, 8, 0.06);
    this.blast(p, v, R * 0.11, 0.6);
    this.sweep(p, R, s);
    for (const o of bodies) {
      if (o.side === s.side || o.id === s.by) continue;
      const far = Math.max(o.gap ? o.gap(p) : o.pos.distanceTo(p) - o.radius, 0);
      if (far > R) continue;
      const k = 1 - 0.7 * (far / R);
      this.heave(o, a.copy(o.pos).sub(p).normalize().multiplyScalar(90 * k));
      this.onHit(o, s.damage * k, b.copy(p).sub(o.pos).setLength(Math.min(o.radius, o.pos.distanceTo(p))).add(o.pos).clone(), s);
    }
  }
  /** Throws a ship about: the bigger it is, the less it notices. */
  private heave(o: Body, dv: THREE.Vector3) { if (!o.gap) o.vel.addScaledVector(dv, Math.min(1, 26 / o.radius)); }

  /** Left behind, and patient about it. */
  private lurk(q: Bolt, dt: number, bodies: Body[]): boolean {
    const s = q.s, slow = Math.exp(-dt * 1.6), p = V().set(q.x, q.y, q.z);
    q.vx *= slow; q.vy *= slow; q.vz *= slow;
    let mark: Body | null = null, best: number = MINE.smell;
    if (q.age > MINE.wake) for (const o of bodies) {
      if (o.side === s.side || o.id === s.by || (s.fair && !s.fair(o))) continue;
      const far = Math.max(o.gap ? o.gap(p) : o.pos.distanceTo(p) - o.radius, 0);
      if (far < best) { best = far; mark = o; }
    }
    if (mark) {
      if (best < 45) { this.splash(p, mark.vel, s, bodies, q); return false; }
      // Awake now: it goes to say hello.
      a.copy(mark.pos).sub(p).normalize().multiplyScalar(520).add(mark.vel); const k = 1 - Math.exp(-dt * 2.6); q.vx += (a.x - q.vx) * k; q.vy += (a.y - q.vy) * k; q.vz += (a.z - q.vz) * k;
      if (Math.random() < dt * 30) this.puff(p, b.set(q.vx, q.vy, q.vz).multiplyScalar(0.5), this.any(d, 3), 0.7, 0.6, 2.4, 0.7, 0.5);
    }
    q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
    if (q.age > MINE.last) { this.splash(p, s.vel, s, bodies, q); return false; }
    return true;
  }

  /** The driver's shot has stopped, and something has opened there. */
  private open(q: Bolt): boolean {
    q.x = at.x; q.y = at.y; q.z = at.z; q.vx = q.vy = q.vz = 0; q.age = 0; q.trail = 1; q.left = 1;
    this.glow(at, c.set(0, 0, 0), 260, 0.35, q.r * 6, q.g * 6, q.b * 6);
    for (let i = 0; i < 3; i++) this.ring(at, c, this.any(d, 1), 0.7 + i * 0.2, 260 + i * 90, 20, q.r * 1.5, q.g * 1.5, q.b * 1.5);
    this.onBoom(at, 14);
    return true;
  }
  private swallow(q: Bolt, dt: number, bodies: Body[]): boolean {
    const s = q.s, p = V().set(q.x, q.y, q.z), u = q.age / WELL.last;
    for (const o of bodies) {
      if (o.side === s.side || o.id === s.by) continue;
      a.copy(p).sub(o.pos); const l = a.length();
      if (l > WELL.reach + o.radius || l < 1) continue;
      // Falling in, and going round while they do. Whatever they were steering for has to wait.
      const k = Math.min(1, q.age * 2) * (1.7 - l / WELL.reach); a.divideScalar(l); b.set(a.y, -a.x, 0.3 * a.y).normalize();
      const hold = o.gap ? 0 : Math.min(1, 26 / o.radius) * (1 - Math.exp(-dt * 2.2 * k)); o.vel.multiplyScalar(1 - hold);
      this.heave(o, d.copy(a).multiplyScalar(WELL.pull * k * dt * Math.min(1, l / 70)).addScaledVector(b, WELL.pull * 0.4 * k * dt));
      if (Math.random() < dt * 5) this.onHit(o, s.damage * 0.03, b.copy(a).multiplyScalar(-Math.min(o.radius, l)).add(o.pos).clone(), s);
    }
    for (let i = 0; i < 3; i++) { this.any(a, rnd(120, 420)); this.any(d, 1).cross(a).normalize().multiplyScalar(150); const m = this.mote(P.Bolt, b.copy(p).add(a), c.set(0, 0, 0), 0.7, 1.1, 0.2); if (m) { m.vx = -a.x * 1.35 + d.x; m.vy = -a.y * 1.35 + d.y; m.vz = -a.z * 1.35 + d.z; m.r = q.r * 6; m.g = q.g * 6; m.b = q.b * 6; m.len = 0.12; } }
    if (u < 1) return true;
    this.splash(p, c.set(0, 0, 0), s, bodies, q); this.blast(p, c.set(0, 0, 0), 46, 1);
    return false;
  }

  private burn(q: Ray, dt: number, bodies: Body[]): boolean {
    const s = q.s, lance = s.kind === 'lance';
    q.age += dt;
    q.hold -= dt;
    q.pos.addScaledVector(s.vel, dt);
    if (q.hold <= 0 || (s.aim && !s.aim(q.pos, q.dir))) return false;
    q.dir.normalize();
    if (s.kind === 'nova') {
      if (q.next) return true;
      q.next = Infinity;
      const land = Math.min(this.floor(q.pos, q.dir, s.range), this.wall(q.pos, q.dir, s.range));
      q.len = Math.min(land, s.range);
      for (const o of bodies) {
        if (o.side === s.side || o.id === s.by) continue;
        a.copy(q.pos).sub(o.pos);
        const t = strike(o, a.x, a.y, a.z, a.x + q.dir.x * q.len, a.y + q.dir.y * q.len, a.z + q.dir.z * q.len, 9);
        if (t < 0) continue;
        const p = V().copy(q.pos).addScaledVector(q.dir, t * q.len);
        this.blast(p, o.vel, 8, 0.6); this.ring(p, o.vel, q.dir, 0.5, 4, 60, q.r * 2, q.g * 2, q.b * 2);
        this.heave(o, a.copy(q.dir).multiplyScalar(170)); this.onHit(o, s.damage, p, s);
      }
      if (land < s.range) { at.copy(q.pos).addScaledVector(q.dir, land); this.blast(at, c.set(0, 0, 0), 12, 0.8); this.onWall(at.clone(), q.dir, s); }
      return true;
    }
    if (lance && q.age < LANCE.charge) {
      // Drawn in from all around for a second first: fair warning.
      if (Math.random() < dt * 40) { this.any(a, 60 + s.damage * 0.03); const m = this.mote(P.Bolt, b.copy(q.pos).add(a), s.vel, 0.45, 0.7, 0.3); if (m) { m.vx = -a.x * 2; m.vy = -a.y * 2; m.vz = -a.z * 2; m.r = q.r * 5; m.g = q.g * 5; m.b = q.b * 5; m.len = 0.16; } }
      return true;
    }
    const hit = this.probe(q.pos, q.dir, s.range, bodies, s.side, s.by);
    q.len = hit.far; q.hit = hit.body;
    if (!lance) for (const m of this.seekers) {
      if (m.dead || m.s.side === s.side) continue;
      a.set(m.x, m.y, m.z).sub(q.pos); const along = a.dot(q.dir);
      if (along > 0 && along < hit.far && a.addScaledVector(q.dir, -along).lengthSq() < 90) this.spoil(m, 'shot', s.by);
    }
    if (hit.far >= s.range) return true;
    at.copy(q.pos).addScaledVector(q.dir, hit.far);
    const drift = c.copy(hit.body?.vel ?? s.vel), big = lance ? 7 : 1;
    if (Math.random() < dt * 34) {
      this.puff(at, drift, a.copy(q.dir).multiplyScalar(-10 * big).add(this.any(b, 9 * big)), 1.15, 1.1 * big, 4.5 * big, lance ? 1.3 : 0.5, 0.9);
      this.spark(at, drift, a.copy(q.dir).multiplyScalar(-70 * big).add(this.any(b, 70 * big)), rnd(0.25, 0.7), 0.16 * big, 1, 0.65, 0.3, 8, 0.07);
    }
    if (q.age >= q.next) {
      if (lance) { q.next += LANCE.slice; if (hit.body) this.onHit(hit.body, (s.damage * LANCE.slice) / LANCE.burn, at.clone(), s); }
      else if (q.next === 0) { q.next = Infinity; if (hit.body) this.onHit(hit.body, s.damage, at.clone(), s); else if (hit.wall) this.onWall(at.clone(), q.dir, s); }
    }
    return true;
  }

  private drift(dt: number) {
    const M = this.motes;
    for (let i = M.length - 1; i >= 0; i--) {
      const m = M[i]!;
      m.t += dt / m.dur;
      if (m.t >= 1) { this.spareMotes.push(m); M[i] = M[M.length - 1]!; M.pop(); continue; }
      m.x += (m.bx + m.vx) * dt; m.y += (m.by + m.vy) * dt; m.z += (m.bz + m.vz) * dt;
      if (m.drag) { const k = Math.exp(-m.drag * dt); m.vx *= k; m.vy *= k; m.vz *= k; }
    }
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const o = this.chunks[i]!;
      o.t += dt;
      if (o.t > o.dur) { this.chunks.splice(i, 1); continue; }
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      o.q.premultiply(qa.setFromAxisAngle(o.ax, o.w * dt));
      o.heat *= Math.exp(-dt * 0.45);
      if (o.t < o.trail && Math.random() < dt * 22) this.puff(a.set(o.x, o.y, o.z), b.set(o.vx, o.vy, o.vz).multiplyScalar(0.62), this.any(d, 1), 0.85, o.sz * 0.3, o.sz * 1.3, rnd(0.6, 1.3), 0.6);
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) if ((this.ripples[i]!.t += dt / 0.75) >= 1) this.ripples.splice(i, 1);
  }

  private put(kind: P, x: number, y: number, z: number, size: number, r: number, g: number, bl: number, dx: number, dy: number, dz: number, seed: number, heat: number, alpha: number, age: number, soft: number) {
    if (this.n >= MOTES) return;
    const o = this.n++ * 4, [A, B, C, D] = this.bufs.map((q) => q.array) as [Float32Array, Float32Array, Float32Array, Float32Array];
    A[o] = x - this.origin.x; A[o + 1] = y - this.origin.y; A[o + 2] = z - this.origin.z; A[o + 3] = size;
    B[o] = r; B[o + 1] = g; B[o + 2] = bl; B[o + 3] = kind;
    C[o] = dx; C[o + 1] = dy; C[o + 2] = dz; C[o + 3] = seed;
    D[o] = heat; D[o + 1] = alpha; D[o + 2] = age; D[o + 3] = soft;
  }

  private draw(cam: THREE.Vector3, dt: number) {
    this.origin.copy(cam);
    this.day.update(this.world);
    this.n = 0;
    // Smoke covers what is behind it, so it goes far to near, and light goes over the top.
    const F = this.order;
    F.length = 0;
    for (const m of this.motes) if (m.kind === P.Fire) { m.nx = (m.x - cam.x) ** 2 + (m.y - cam.y) ** 2 + (m.z - cam.z) ** 2; F.push(m); }
    F.sort((p, q) => q.nx - p.nx);
    for (const m of F) {
      const u = m.t, size = m.s0 + (m.s1 - m.s0) * (1 - (1 - u) ** 3), in_ = Math.min(1, u * 14 + 0.25);
      this.put(P.Fire, m.x, m.y, m.z, size, m.r, m.g, m.b, 0, 0, 0, m.seed, m.heat * (1 - u) ** 1.35, m.alpha * in_ * (1 - smoothstep(0.55, 1, u)), u, size);
    }
    for (const m of this.motes) {
      if (m.kind === P.Fire) continue;
      const u = m.t, k = (1 - u) ** (m.kind === P.Ring ? 2 : 1.6);
      if (m.kind === P.Bolt) { const L = m.len; this.put(P.Bolt, m.x - m.vx * L, m.y - m.vy * L, m.z - m.vz * L, m.s0 + (m.s1 - m.s0) * u, m.r * k, m.g * k, m.b * k, m.vx * L, m.vy * L, m.vz * L, m.seed, 0, m.alpha * k, 0.12, 0); }
      else this.put(m.kind, m.x, m.y, m.z, m.s0 + (m.s1 - m.s0) * (m.kind === P.Ring ? 1 - (1 - u) ** 2.2 : u), m.r * k, m.g * k, m.b * k, m.nx, m.ny, m.nz, m.seed, 0, k, u, m.s0 * 0.2);
    }
    for (const q of this.bolts) {
      const s = q.s, sp = Math.hypot(q.vx - s.vel.x, q.vy - s.vel.y, q.vz - s.vel.z) || 1, ux = (q.vx - s.vel.x) / sp, uy = (q.vy - s.vel.y) / sp, uz = (q.vz - s.vel.z) / sp;
      if (s.kind === 'mortar') {
        const w = 1 + 0.12 * Math.sin(this.clock * 40 + q.age * 9);
        this.put(P.Glow, q.x, q.y, q.z, 34 * w, q.r * 5, q.g * 5, q.b * 5, 0, 0, 0, 0, 0, 0.5, 0, 6); this.put(P.Glow, q.x, q.y, q.z, 10 * w, 9, 11, 9, 0, 0, 0, 0, 0, 0.8, 0, 4);
        this.put(P.Bolt, q.x - ux * 46, q.y - uy * 46, q.z - uz * 46, 3.4, q.r * 5, q.g * 5, q.b * 5, ux * 46, uy * 46, uz * 46, 0, 0, 0.6, 0.4, 0);
        continue;
      }
      if (s.kind === 'mine') {
        const awake = q.age > MINE.wake, k = awake ? 0.5 + 0.5 * Math.sin(q.age * 16) : 0.25;
        this.put(P.Glow, q.x, q.y, q.z, 5 + 7 * k, q.r * 7 * k + 0.4, q.g * 7 * k + 0.2, q.b * 7 * k + 0.2, 0, 0, 0, 0, 0, 0.6, 0, 2);
        for (let i = 0; i < 3; i++) { const w = this.clock * 1.6 + (i * TAU) / 6, x = Math.cos(w) * 3.4, z = Math.sin(w) * 3.4, y = (i - 1) * 1.6; this.put(P.Bolt, q.x - x, q.y - y, q.z - z, 0.3, 1.2, 0.9, 0.8, x * 2, y * 2, z * 2, 0, 0, 0.9, 0.2, 0); }
        continue;
      }
      if (s.kind === 'well') {
        const open = q.trail > 0, u = open ? q.age / WELL.last : 0, k = open ? smoothstep(0, 0.12, u) * (1 + 0.5 * smoothstep(0.85, 1, u)) : 0.3, w = 1 + 0.06 * Math.sin(this.clock * 50);
        this.put(P.Glow, q.x, q.y, q.z, 210 * k * w, q.r * 3.4, q.g * 3.4, q.b * 3.4, 0, 0, 0, 0, 0, 0.6, 0, 20); this.put(P.Glow, q.x, q.y, q.z, 40 * k, 9, 8, 11, 0, 0, 0, 0, 0, 0.9, 0, 10);
        if (open) for (let i = 0; i < 3; i++) { const e = this.clock * (2.6 + i) + i * 2; this.put(P.Ring, q.x, q.y, q.z, (62 + i * 34) * k * w, q.r * 3, q.g * 3, q.b * 3, Math.cos(e) * 0.5, 1, Math.sin(e) * 0.5, i * 0.3, 0, 0.8, 0, 8); }
        continue;
      }
      if (s.kind === 'swarm') {
        this.put(P.Glow, q.x, q.y, q.z, 4.5, 6, 3.4, 1.6, 0, 0, 0, 0, 0, 0.3, 0, 2);
        this.put(P.Bolt, q.x - ux * 8, q.y - uy * 8, q.z - uz * 8, 0.42, 8, 4.4, 2, ux * 9, uy * 9, uz * 9, 0, 0, 0.7, 0.4, 0);
        continue;
      }
      if (s.kind === 'missile') {
        this.put(P.Glow, q.x, q.y, q.z, 7, 6, 3.6, 1.8, 0, 0, 0, 0, 0, 0.3, 0, 2);
        this.put(P.Bolt, q.x - ux * 13, q.y - uy * 13, q.z - uz * 13, 0.7, 8, 4.6, 2.2, ux * 14, uy * 14, uz * 14, 0, 0, 0.7, 0.4, 0);
        continue;
      }
      // Grows out of the barrel, then holds its length.
      const [w, len, k, floor] = s.kind === 'cannon' ? [0.85, 74, 11, 0.5] : s.kind === 'flak' ? [1.1, 13, 8, 0.35] : s.kind === 'gatling' ? [0.4, 46, 10, 0.4] : [0.62, 30, 9, 0.45], L = Math.min(len, q.age * sp + 1);
      this.put(P.Bolt, q.x - ux * L, q.y - uy * L, q.z - uz * L, w, q.r * k, q.g * k, q.b * k, ux * L, uy * L, uz * L, 0, 0, 0.75, floor, 0);
    }
    for (const f of this.decoys) {
      if (f.t < 0) continue;
      const k = Math.min(1, (f.dur - f.t) * 1.6) * (0.75 + 0.25 * Math.sin(this.clock * 71 + f.dur * 40)), p = f.pos;
      this.put(P.Glow, p.x, p.y, p.z, 30 * k, 7 * k, 4.8 * k, 2.6 * k, 0, 0, 0, 0, 0, 0.4, 0, 3); this.put(P.Glow, p.x, p.y, p.z, 7, 12 * k, 11 * k, 9 * k, 0, 0, 0, 0, 0, 0.8, 0, 2);
    }
    for (const q of this.rays) {
      const lance = q.s.kind === 'lance', { pos: p, dir: u } = q;
      if (q.s.kind === 'nova') {
        const k = smoothstep(0, 0.45, q.hold), w = 5.5 + Math.min(12, q.s.damage * 0.012), f = 1 + 2.4 * Math.exp(-q.age * 12);
        this.put(P.Beam, p.x, p.y, p.z, w * (0.25 + 0.75 * k) * f, q.r * 9 * k, q.g * 9 * k, q.b * 9 * k, u.x * q.len, u.y * q.len, u.z * q.len, 0.4, 0, 0.85 * k, 0.6, 0);
        this.put(P.Glow, p.x, p.y, p.z, w * 2.6 * k, q.r * 5 * k, q.g * 5 * k, q.b * 5 * k, 0, 0, 0, 0, 0, k, 0, w * 2);
        continue;
      }
      if (lance) {
        const ch = saturate(q.age / LANCE.charge), on = q.age - LANCE.charge, k = on < 0 ? ch * ch : smoothstep(0, 0.25, q.hold), w = 3 + Math.min(q.s.damage, 4000) * 0.0016;
        this.put(P.Glow, p.x, p.y, p.z, w * (5 + 13 * ch) * (0.9 + 0.1 * Math.sin(this.clock * 60)), q.r * 5 * k, q.g * 5 * k, q.b * 5 * k, 0, 0, 0, 0, 0, k, 0, w * 2);
        if (on < 0) continue;
        const f = k * (1 + 1.4 * Math.exp(-on * 7)), W = w * (0.72 + 0.28 * k) * (1 + 0.5 * Math.exp(-on * 9));
        this.put(P.Beam, p.x, p.y, p.z, W, q.r * 7 * f, q.g * 7 * f, q.b * 7 * f, u.x * q.len, u.y * q.len, u.z * q.len, 0.3, 0, 0.8 * k, 0.55, 0);
        if (q.len < q.s.range) this.put(P.Glow, p.x + u.x * q.len, p.y + u.y * q.len, p.z + u.z * q.len, w * 17, q.r * 4 * k + 2, q.g * 4 * k + 1.6, q.b * 4 * k + 1, 0, 0, 0, 0, 0, k, 0, w * 6);
      } else {
        const k = saturate(q.hold / 0.08) * (0.88 + 0.12 * Math.sin(this.clock * 90));
        this.put(P.Beam, p.x, p.y, p.z, 0.46, q.r * 8 * k, q.g * 8 * k, q.b * 8 * k, u.x * q.len, u.y * q.len, u.z * q.len, 0.7, 0, 0.7 * k, 0.5, 0);
        if (q.len < q.s.range) this.put(P.Glow, p.x + u.x * q.len, p.y + u.y * q.len, p.z + u.z * q.len, 8, q.r * 5 * k + 1, q.g * 5 * k + 1, q.b * 5 * k + 1, 0, 0, 0, 0, 0, k, 0, 2);
      }
    }
    this.mesh.geometry.instanceCount = this.n;
    if (this.warm > 0) this.warm--;
    this.mesh.visible = this.n > 0 || this.warm > 0;
    for (const q of this.bufs) send(q, this.n);
    (this.mesh.material.uniforms.uRes!.value as THREE.Vector2).copy(this.world.pipe.size);

    const R = this.ripples, [P0, H, Q, I, T] = this.shieldBufs.map((q) => q.array) as Float32Array[];
    R.forEach((q, i) => {
      const o = i * 4, h = q.b.half, r = q.b.radius * 1.06;
      P0![o] = q.b.pos.x - cam.x; P0![o + 1] = q.b.pos.y - cam.y; P0![o + 2] = q.b.pos.z - cam.z;
      // Tiles are about three metres on a fighter and forty on a capital ship.
      P0![o + 3] = clamp(r / (1.6 + Math.pow(r, 0.62) * 0.5), 5, 24);
      H![o] = h?.x ?? r; H![o + 1] = h?.y ?? r; H![o + 2] = h?.z ?? r; H![o + 3] = q.k;
      const e = q.b.at;
      Q![o] = e?.x ?? 0; Q![o + 1] = e?.y ?? 0; Q![o + 2] = e?.z ?? 0; Q![o + 3] = e?.w ?? 1;
      I![o] = q.d.x; I![o + 1] = q.d.y; I![o + 2] = q.d.z; I![o + 3] = q.t;
      T![o] = q.r; T![o + 1] = q.g; T![o + 2] = q.bl;
    });
    this.shield.geometry.instanceCount = R.length;
    this.shield.visible = R.length > 0 || this.warm > 0;
    if (R.length) for (const q of this.shieldBufs) send(q, R.length);

    if (dt > 0 || this.chunks.length !== this.junk.count) this.chunks.forEach((o, i) => {
      const k = 1 - smoothstep(0.82, 1, o.t / o.dur);
      this.junk.setMatrixAt(i, m4.compose(a.set(o.x, o.y, o.z).sub(cam), o.q, scale.set(o.sx * k, o.sy * k, o.sz * k)));
      this.junkHeat.array[i] = o.heat;
    });
    else this.chunks.forEach((o, i) => { this.junk.getMatrixAt(i, m4); this.junk.setMatrixAt(i, m4.setPosition(o.x - cam.x, o.y - cam.y, o.z - cam.z)); });
    this.junk.count = this.chunks.length;
    this.junk.visible = this.chunks.length > 0 || this.warm > 0;
    if (this.chunks.length) { send(this.junk.instanceMatrix, this.chunks.length); send(this.junkHeat, this.chunks.length); }
  }

  /** How much is in the air, for tuning. */
  get load() { return { bolts: this.bolts.length, rays: this.rays.length, motes: this.motes.length, chunks: this.chunks.length, ripples: this.ripples.length }; }

  /** Forget everything in flight, for a jump or a death. */
  clear() {
    this.spareMotes.push(...this.motes);
    this.motes.length = this.bolts.length = this.rays.length = this.chunks.length = this.ripples.length = this.due.length = this.decoys.length = 0;
    this.frame = null;
    for (const m of [this.mesh, this.shield, this.junk]) m.visible = false;
  }
  dispose() {
    this.clear();
    for (const m of [this.mesh, this.shield, this.junk]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.junk.dispose();
    this.world.scene.remove(this.lit);
    this.world.fx.remove(this.fx);
  }
}

/** Uploads the first `n` entries of a buffer. */
function send(q: THREE.InstancedBufferAttribute, n: number) {
  q.clearUpdateRanges();
  q.addUpdateRange(0, n * q.itemSize);
  q.needsUpdate = true;
}

/**
 * Where a straight run from a to b, both relative to the body's centre, first touches it: 0 to 1 along
 * the way, or -1 for a miss. `near` swells the target, for things that only need to come close.
 */
export function strike(o: Pick<Body, 'pos' | 'radius' | 'gap'>, ax: number, ay: number, az: number, bx: number, by: number, bz: number, near = 0): number {
  const dx = bx - ax, dy = by - ay, dz = bz - az, R = o.radius + near, L2 = dx * dx + dy * dy + dz * dz, C = ax * ax + ay * ay + az * az - R * R;
  if (L2 < 1e-9) return C < 0 && !o.gap ? 0 : -1;
  const B = ax * dx + ay * dy + az * dz, disc = B * B - L2 * C;
  if (disc < 0 || (C > 0 && B > 0)) return -1;
  const root = Math.sqrt(disc), t0 = Math.max(0, (-B - root) / L2), t1 = Math.min(1, (-B + root) / L2);
  if (t0 > 1 || t1 < 0) return -1;
  if (!o.gap) return t0;
  // Step along by the distance to the surface, which can never carry it through.
  const L = Math.sqrt(L2);
  for (let t = t0, i = 0; i < 48 && t <= t1; i++) {
    const g = o.gap(probe.set(ax + dx * t, ay + dy * t, az + dz * t).add(o.pos)) - near;
    if (g < 0.6) return t;
    t += Math.max(g * 0.92, 0.8) / L;
  }
  return -1;
}
const probe = V();

/** A torn piece of plating with a rib still on it. */
function shardGeometry(): THREE.BufferGeometry {
  const P0: number[] = [], tri = (...p: number[]) => { P0.push(...p); };
  const rim = [[-0.9, -0.5], [-0.35, -0.95], [0.3, -0.6], [0.95, -0.75], [0.7, 0.05], [1, 0.6], [0.2, 0.9], [-0.25, 0.55], [-0.85, 0.8], [-0.65, 0.1]], bend = (x: number, z: number) => 0.28 * x * x - 0.18 * z * z + 0.1 * x * z;
  rim.forEach(([x, z], i) => {
    const [u, w] = rim[(i + 1) % rim.length] as [number, number], t = 0.09;
    tri(0, t, 0, u, bend(u, w) + t, w, x!, bend(x!, z!) + t, z!);
    tri(0, -t, 0, x!, bend(x!, z!) - t, z!, u, bend(u, w) - t, w);
    tri(x!, bend(x!, z!) + t, z!, u, bend(u, w) + t, w, x!, bend(x!, z!) - t, z!);
    tri(u, bend(u, w) + t, w, u, bend(u, w) - t, w, x!, bend(x!, z!) - t, z!);
  });
  for (const [x, z, u, w] of [[-0.8, 0.2, 0.9, -0.1], [0.1, -0.6, -0.05, 0.75]] as const) for (const s of [-0.07, 0.07]) { tri(x, bend(x, z), z + s, u, bend(u, w), w + s, x, bend(x, z) - 0.42, z + s); tri(u, bend(u, w), w + s, u, bend(u, w) - 0.34, w + s, x, bend(x, z) - 0.42, z + s); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P0, 3));
  g.computeVertexNormals();
  return g;
}
