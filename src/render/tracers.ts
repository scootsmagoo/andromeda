import * as THREE from 'three';
import { TAU, clamp, lerp } from '../core/math';
import { BREACH_BLAST, type ArmId } from '../universe/smallarms';
import { patchLit, type LitUniforms } from './lit';
import { DEPTH_GLSL, NOISE_GLSL } from './shaders/common';
import type { World } from './world';

/** Everything small arms do to the air and the walls: one draw for all the light, smoke and soot, one for spent cases. */

const enum P { Glow, Streak, Smoke, Ring, Star, Scorch, Shell, Light }
const MOTES = 720, MARKS = 72, CASES = 48, WHOLE = MOTES + MARKS;

interface Mote {
  kind: P; x: number; y: number; z: number; vx: number; vy: number; vz: number; drag: number; fall: number;
  t: number; dur: number; s0: number; s1: number; r: number; g: number; b: number; alpha: number; seed: number;
  /** Streak: seconds of travel drawn, or a fixed length along (nx, ny, nz). Ring, scorch: facing. Shell: where it was struck. */
  len: number; nx: number; ny: number; nz: number;
}
interface Case { x: number; y: number; z: number; vx: number; vy: number; vz: number; q: THREE.Quaternion; ax: THREE.Vector3; w: number; t: number; s: number; red: number; floor: number }

/** What each maker's shots look like: linear rgb, thickness of the streak in metres. */
export const SHOT: Record<ArmId, { rgb: readonly [number, number, number]; w: number }> = {
  sidearm: { rgb: [1, 0.56, 0.18], w: 0.016 }, carbine: { rgb: [0.25, 0.68, 1], w: 0.013 }, scatter: { rgb: [1, 0.42, 0.1], w: 0.009 },
  longrifle: { rgb: [0.45, 1, 0.42], w: 0.02 }, arc: { rgb: [0.66, 0.4, 1], w: 0.014 }, breacher: { rgb: [1, 0.5, 0.14], w: 0.05 },
};

const VERT = /* glsl */ `
attribute vec4 aA, aB, aC, aD; uniform vec2 uRes;
varying vec2 vQ; varying vec4 vC, vD; varying vec3 vP, vO, vN; varying float vK;
void main() {
  vec3 o = (modelViewMatrix * vec4(aA.xyz, 1.0)).xyz, q; float s = aA.w, kind = aB.w, pix = 2.0 / (projectionMatrix[1][1] * uRes.y);
  vQ = position.xy; vK = kind; vD = aD; vC = vec4(aB.rgb, aC.w); vO = o; vN = mat3(modelViewMatrix) * aC.xyz;
  if (kind == 1.0) {
    vec3 e = vN, side = cross(e, o); float l = length(side), el = max(length(e), 1e-3);
    side = l > 1e-5 ? side / l : vec3(1.0, 0.0, 0.0);
    q = o + e * (position.y * 0.5 + 0.5); float far = max(length(q), 0.05), w = max(s, 1.3 * far * pix); vec3 look = q / far; float foot = length(cross(e / el, look));
    q += side * position.x * w + cross(side, look) * position.y * w * (1.0 - foot);
    vC.rgb *= pow(s / w, 0.7); vD.w = el / w;
  } else if (kind == 3.0 || kind == 5.0) {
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
  } else {
    // Light on the surroundings, worked out from where they are. Their colour is a guess.
    vec3 p = vP * (deep / -vP.z), d = vO - p; float l = length(d), R = vD.w; if (l > R) discard;
    vec3 n = normalize(cross(dFdx(p), dFdy(p))); float k = 1.0 - l / R;
    o = vec4(col * k * k * (0.1 + 0.9 * max(dot(n, d / l), 0.0)) * 0.12 / (0.12 + l * 0.4), 0.0);
    // What is held before the eye pretends to be nearer than it is, and would drown in its own flash.
    o *= mix(0.14, 1.0, smoothstep(0.12, 0.4, deep));
  }
  o.rgb *= vK > 4.5 && vK < 5.5 ? vec3(1.0) : vec3(uGain);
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
  private cases: Case[] = [];
  private geo = new THREE.InstancedBufferGeometry();
  private at: Record<'aA' | 'aB' | 'aC' | 'aD', THREE.InstancedBufferAttribute>;
  private n = 0;
  private mesh: THREE.Mesh;
  private brass: THREE.InstancedMesh;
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
    world.scene.add(this.solid);
    this.trash.push(quad, g, m, cg, cm, this.brass);
  }

  private mote(kind: P, p: THREE.Vector3, rgb: readonly [number, number, number], k: number, dur: number, s0: number, s1 = s0): Mote {
    const o: Mote = { kind, x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, drag: 0, fall: 0, t: 0, dur, s0, s1, r: rgb[0] * k, g: rgb[1] * k, b: rgb[2] * k, alpha: 0, seed: Math.random(), len: 0, nx: 0, ny: 1, nz: 0 };
    if (this.motes.length < MOTES) this.motes.push(o);
    return o;
  }

  flash(arm: ArmId, pos: THREE.Vector3, dir: THREE.Vector3, mine = false) {
    const { rgb } = SHOT[arm], big = arm === 'breacher' ? 2 : arm === 'scatter' ? 1.6 : arm === 'longrifle' ? 1.5 : arm === 'arc' ? 0.5 : arm === 'carbine' ? 0.8 : 1;
    a.copy(pos).addScaledVector(dir, 0.05 * big);
    this.mote(P.Star, a, rgb, 9, 0.055, 0.2 * big, 0.3 * big);
    this.mote(P.Light, a, rgb, 6 * Math.min(big, 1.5), 0.09, 3 + big);
    if (arm === 'arc') return;
    const s = this.mote(P.Streak, pos, rgb, 7, 0.045, 0.035 * big);
    s.len = -1;
    [s.nx, s.ny, s.nz] = [dir.x * 0.3 * big, dir.y * 0.3 * big, dir.z * 0.3 * big];
    if (arm !== 'scatter' && arm !== 'breacher' && arm !== 'longrifle') return;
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
    const { rgb, w } = SHOT[arm], d = a.copy(to).sub(from), l = d.length(), long = arm === 'longrifle';
    if (l < 0.3) return;
    d.divideScalar(l);
    // It leaves the barrel and runs down the line; the rifle's stays hanging in the air.
    const run = Math.min(l, arm === 'scatter' ? 5 : 9), sp = Math.max(l / 0.055, 170), s = this.mote(P.Streak, from, rgb, arm === 'scatter' ? 5 : 8, Math.max(0.02, (l - run) / sp + 0.028), w);
    s.len = -2;
    [s.nx, s.ny, s.nz] = [d.x * run, d.y * run, d.z * run];
    [s.vx, s.vy, s.vz] = [d.x * sp, d.y * sp, d.z * sp];
    s.alpha = 0.3;
    if (!long) return;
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
    const { rgb } = SHOT[arm], k = arm === 'scatter' ? 0.5 : arm === 'arc' ? 0.4 : arm === 'longrifle' ? 1.8 : 1;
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
  /** Where one meets a person: sparks and light, nothing worse. */
  thud(pos: THREE.Vector3, dir: THREE.Vector3, arm: ArmId) {
    const { rgb } = SHOT[arm], small = arm === 'scatter' || arm === 'arc';
    b.copy(dir).negate();
    this.mote(P.Star, pos, rgb, small ? 3 : 7, 0.07, small ? 0.13 : 0.26, small ? 0.17 : 0.34);
    this.spray(pos, b, [1, 0.72, 0.4], small ? 3 : 10, 3.6, 1.1);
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
  blast(pos: THREE.Vector3, n: THREE.Vector3) {
    const rgb = [1, 0.5, 0.16] as const, R = BREACH_BLAST;
    this.mote(P.Star, pos, [1, 0.8, 0.5], 16, 0.12, 1.4, 2.4);
    this.mote(P.Glow, pos, rgb, 9, 0.32, 2.2, 3);
    this.mote(P.Light, pos, rgb, 42, 0.34, 8);
    const ring = this.mote(P.Ring, a.copy(pos).addScaledVector(n, 0.05), rgb, 3, 0.26, 0.3, R);
    [ring.nx, ring.ny, ring.nz] = [n.x, n.y, n.z];
    this.spray(pos, n, rgb, 46, 11, 1.1);
    for (let i = 0; i < 22; i++) {
      const p = this.mote(P.Smoke, pos, [1, 0.42, 0.12], rnd(3, 9), rnd(0.8, 2.1), rnd(0.2, 0.4), rnd(0.8, 1.5)), v = rnd(1.5, 7);
      p.alpha = rnd(0.45, 0.75);
      p.drag = 4;
      p.fall = -0.6;
      [p.vx, p.vy, p.vz] = [(n.x * 0.6 + rnd(-1, 1)) * v, (n.y * 0.6 + rnd(-0.5, 1)) * v, (n.z * 0.6 + rnd(-1, 1)) * v];
    }
    this.scorch(a.copy(pos).addScaledVector(n, -0.1), n, 1.1, rgb);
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
    if (f === P.Streak && o.len > 0) { nx = o.vx * o.len; ny = o.vy * o.len; nz = o.vz * o.len; x -= nx; y -= ny; z -= nz; }
    const size = f === P.Smoke || f === P.Ring ? o.s0 + (o.s1 - o.s0) * (1 - (1 - k) ** 2.4) : lerp(o.s0, o.s1, k);
    A.aA.setXYZW(i, x, y, z, size);
    A.aB.setXYZW(i, o.r * light, o.g * light, o.b * light, f);
    A.aC.setXYZW(i, nx, ny, nz, o.seed);
    A.aD.setXYZW(i, f === P.Scorch ? 1 - k ** 3 : f === P.Smoke ? o.alpha * Math.min(1, k * 9) * (1 - k) : o.alpha, k, f === P.Scorch || f === P.Shell ? o.t : o.len === -1 ? 0 : 1, f === P.Light ? size : f === P.Shell ? o.len : 1);
  }

  /** `ambient`: about how bright the room is, for smoke to be seen by. */
  update(dt: number, time: number) {
    this.n = 0;
    this.u.uTime.value = time % 600;
    this.u.uGain.value = clamp(0.36 / Math.max(this.world.pipe.exposure, 0.05), 0.15, 1.4) * 1.5;
    const L = this.world.self;
    this.u.uAmb.value.copy(L.uStarAmb.value).add(b2.copy(L.uSkyAmb.value).multiplyScalar(0.5)).multiplyScalar(0.3);
    for (const m of this.marks) if (m && m.t < m.dur) { m.t += dt; if (m.t < m.dur) this.write(m, m.t / m.dur, 1); }
    let keep = 0;
    for (const o of this.motes) {
      if (this.n < WHOLE) this.write(o, o.dur > 0 ? Math.min(1, o.t / o.dur) : 0, o.dur > 0 && o.kind !== P.Smoke ? (o.len === -2 ? 1 : (1 - o.t / o.dur) ** 1.4) : 1);
      // Those with no time of their own were for this frame alone.
      if (o.dur <= 0) continue;
      o.t += dt;
      if (o.t >= o.dur) continue;
      const g = Math.exp(-o.drag * dt);
      o.vx *= g; o.vy = o.vy * g - o.fall * dt; o.vz *= g;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      this.motes[keep++] = o;
    }
    this.motes.length = keep;
    this.geo.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    for (const x of Object.values(this.at)) { x.clearUpdateRanges(); x.addUpdateRange(0, this.n * 4); x.needsUpdate = this.n > 0; }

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

  /** Sweeps the place clean. */
  clear() { this.motes.length = this.marks.length = this.cases.length = 0; this.mark = 0; }
  dispose() {
    this.world.fx.remove(this.fx);
    this.world.scene.remove(this.solid);
    for (const t of this.trash) t.dispose();
  }
}
const b2 = new THREE.Color(), RED = new THREE.Color(1.1, 0.16, 0.12), ONE = new THREE.Color(1, 1, 1);
