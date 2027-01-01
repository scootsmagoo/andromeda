import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smoothstep } from '../core/math';
import type { Rng } from '../core/rng';
import type { Life } from './life';
import { Parts } from './life-body';
import { Patch, Species, awake, vp, vq, vx, vy, vz, type BodyCall, type Coat, type Hours, type Plan, type Swarm } from './life-core';
import { bone, egg, sdfMesh, smin, tangents, type Cell, type P3 } from './life-mesh';
import { SKIN_BEGIN } from './life-skin';

// Things with wings: feathered, leathery, glassy. They steer for a place in the flock and land when they feel like it.

export interface WingShape { kind: 'feather' | 'skin' | 'glass'; span: number; chord: number; sweep: number; neck: number; beak: number; tail: number; legs: number; crest: number; fat: number }
export interface AirSpec { plan: 'flock' | 'soarer'; shape: WingShape; coat: Coat; pattern: number; glow: number; size: number; group: [number, number]; often: number; hours: Hours; alt: [number, number]; lands: boolean; water: boolean; darts: boolean; shy: number; voice: number }

const enum Part { Body, Wing, Leg, Tail }

export function wingShape(kind: WingShape['kind'], legs: number, rng: Rng): WingShape {
  const long = rng.next();
  return {
    kind, span: kind === 'glass' ? rng.range(0.55, 0.8) : lerp(0.75, 1.5, long), chord: kind === 'glass' ? rng.range(0.1, 0.17) : lerp(0.42, 0.3, long) * rng.range(0.9, 1.2), sweep: rng.range(0.05, 0.35),
    neck: rng.chance(0.35) ? rng.range(0.25, 0.5) : rng.range(0.04, 0.12), beak: rng.range(0.1, 0.32), tail: rng.range(0.2, 0.6), legs, crest: rng.chance(0.35) ? rng.range(0.08, 0.2) : 0, fat: rng.range(0.85, 1.2),
  };
}

/** Its body without the wings, as a distance. */
export function flyerFlesh(s: WingShape) {
  const f = s.fat, glass = s.kind === 'glass', n = s.neck, hy = glass ? 0.01 : 0.05 + n * 0.35, hz = 0.24 + n * 0.72, hr = glass ? 0.08 : 0.062, tl = glass ? 0.55 : 0.16;
  return (x: number, y: number, z: number) => {
    let d = egg(x, y, z - 0.02, 0.1 * f, 0.105 * f, 0.25);
    if (glass) {
      // Abdomen in rings.
      d = smin(egg(x, y, z - 0.1, 0.085, 0.085, 0.13), bone(x, y, z, [0, 0, -0.02], [0, -0.03, -0.02 - tl], 0.05 + 0.006 * Math.cos(z * 80), 0.022), 0.02);
    } else d = smin(d, bone(x, y, z, [0, 0, -0.14], [0, 0.015, -0.14 - tl], 0.07 * f, 0.022), 0.08);
    d = smin(d, bone(x, y, z, [0, 0.02, 0.17], [0, hy, hz], glass ? 0.05 : 0.075 * f, glass ? 0.04 : 0.036 + 0.012 / (0.3 + n)), 0.07);
    return smin(d, egg(x, y - hy, z - hz - 0.02, hr * 0.85, hr * 0.9, hr * 1.2), 0.035);
  };
}
export function* flyerMesh(s: WingShape, q: number): Generator<void, THREE.BufferGeometry> {
  const glass = s.kind === 'glass', n = s.neck, hy = glass ? 0.01 : 0.05 + n * 0.35, hz = 0.24 + n * 0.72, hr = glass ? 0.08 : 0.062;
  const tl = glass ? 0.55 : 0.16;
  const flesh = yield* sdfMesh({
    sdf: flyerFlesh(s),
    min: [-0.16, -0.16, -0.24 - tl], max: [0.16, hy + 0.14, hz + 0.16], cell: [0.021 * q, 0.021 * q, 0.028 * q],
  });
  const P = new Parts(), body = [0, 0, Part.Body, 0], m = (k: number) => () => [0, 0, 0, k];
  for (const e of [-1, 1]) P.ball([e * hr * (glass ? 0.7 : 0.62), hy + hr * 0.25, hz + hr * (glass ? 0.5 : 0.45)], hr * (glass ? 0.62 : 0.26), q > 1 ? 3 : 6, body, [0, 0, 0, 2]);
  if (!glass) P.tube([0, 0.35, 0.7, 1].map((t) => [0, hy - 0.005 - s.beak * 0.22 * t * t, hz + hr * 0.75 + s.beak * t] as P3), [hr * 0.5, hr * 0.36, hr * 0.22, 0.003], 6, m(1), body);
  if (s.crest) for (let i = 0; i < 4; i++) P.leaf([0, hy + hr * 0.6, hz - i * 0.02], [0, hy + hr * 0.6 + s.crest * (0.6 - i * 0.1), hz - 0.05 - s.crest * (0.5 + i * 0.25)], [1, 0, 0.3], 0.03, 0.003, 2, m(5), (t) => 1 - 0.7 * t, 0, body);
  // Wings, spread flat: aRig = (reach 0..1 signed, chord 0..1, part, tone).
  const quad = (side: number, S: number, C: number, at: (u: number, v: number) => [number, number, number], tone: number, mat: number) => {
    const o = P.pos.length / 3;
    for (let i = 0; i <= S; i++) for (let j = 0; j <= C; j++) {
      const [x, z, r] = at(i / S, j / C);
      P.vert([side * x, 0.045, z], [0, 1, 0], [side * r, j / C, Part.Wing, tone], [0, 0, 0, mat]);
    }
    for (let i = 0; i < S; i++) for (let j = 0; j < C; j++) {
      const a = o + i * (C + 1) + j, b = a + C + 1;
      if (side > 0) P.idx.push(a, a + 1, b, a + 1, b + 1, b); else P.idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  };
  const x0 = 0.05, z0 = 0.13, W = s.span, C = s.chord;
  for (const side of [-1, 1]) {
    if (s.kind === 'glass') {
      for (const k of [0, 1]) quad(side, 9, 2, (u, v) => {
        const w = C * (k ? 1.25 : 0.95) * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75) * 0.97 + 0.03), 0.7), a = k ? -0.35 : 0.12, r = W * u * (k ? 0.92 : 1);
        return [x0 * 0.6 + Math.cos(a) * r, z0 - k * 0.09 + Math.sin(a) * r + (0.35 - v) * w, u];
      }, 0.5 + k * 0.5, 4);
    } else if (s.kind === 'skin') {
      const wrist = 0.42;
      const lead = (u: number) => z0 + (u < wrist ? (u / wrist) * 0.16 * W : 0.16 * W - ((u - wrist) / (1 - wrist)) ** 1.5 * (0.16 + s.sweep) * W);
      // The edge hangs in curves between the fingers.
      const trail = (u: number) => z0 - 0.06 - C * 0.75 * Math.pow(1 - u, 0.55) - 0.09 * C * Math.cos(u * TAU * 4) * (1 - u) - s.sweep * W * u * u * 0.9;
      quad(side, q > 1 ? 9 : 24, 4, (u, v) => [x0 + W * u, lerp(lead(u), Math.min(trail(u), lead(u) - 0.004), v), u], 0, 4);
    } else {
      const lead = (u: number) => z0 + 0.12 * W * Math.sin(Math.min(1, u / 0.7) * 1.9) - s.sweep * W * u * u * 0.6;
      const S = q > 1 ? 6 : 16;
      quad(side, S, 3, (u, v) => {
        const r = u * 0.72, w = C * (0.92 - 0.3 * u) + (Math.round(u * S) % 2 ? 0.02 : 0);
        return [x0 + W * r, lead(r) - v * w, r];
      }, 0, 3);
      // Primaries: separate fingers, each a little further back.
      const n = q > 1 ? 4 : 8, r0 = 0.62;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), a = lerp(0.12, -1.25, Math.pow(t, 0.85)) - s.sweep * 0.5, l = W * 0.42 * (1 - 0.32 * t) + C * 0.12, bx = x0 + W * (r0 + 0.08 * (1 - t)), bz = lead(r0) - C * (0.04 + 0.4 * t);
        const w = 0.028 + 0.16 * C, o = P.pos.length / 3, SG = 4;
        for (let k = 0; k <= SG; k++) {
          const v = k / SG, ww = w * (0.55 + 0.75 * v - 1.15 * v * v * v) * 0.5, X = bx + Math.cos(a) * l * v, Z = bz + Math.sin(a) * l * v;
          for (const e of [-1, 1]) P.vert([side * (X - Math.sin(a) * ww * -e), 0.045 - i * 0.0012 + (e > 0 ? 0.002 : 0), Z + Math.cos(a) * ww * e], [0, 1, 0], [side * ((X - x0) / W), 0.55 + 0.4 * v, Part.Wing, 0.35 + 0.65 * v], [0, 0, 0, 3]);
        }
        for (let k = 0; k < SG; k++) { const c = o + k * 2; if (side > 0) P.idx.push(c, c + 2, c + 1, c + 1, c + 2, c + 3); else P.idx.push(c, c + 1, c + 2, c + 1, c + 3, c + 2); }
      }
    }
  }
  if (!glass) {
    const n = s.kind === 'skin' ? 3 : q > 1 ? 4 : 7;
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * (0.5 + s.tail), l = s.tail * 0.75;
      P.leaf([Math.sin(a) * 0.02, 0.012 - i * 0.001, -0.2], [Math.sin(a) * l, 0.02, -0.2 - tl * 0.5 - Math.cos(a) * l], [Math.cos(a), 0, Math.sin(a)], 0.075, 0.002, 3, (t) => [0, 0, 0, 3 + t * 0], (t) => 0.45 + 0.6 * t, 0, [0, 0, Part.Tail, i / n]);
    }
  }
  for (const side of [-1, 1]) for (let i = 0; i < (glass ? 3 : s.legs / 2); i++) {
    const z = (glass ? 0.14 : 0.02) - i * 0.09, L = glass ? 0.12 : 0.2;
    P.tube([[side * 0.045, -0.06, z], [side * (glass ? 0.12 : 0.055), -0.06 - L * 0.45, z - (glass ? 0 : 0.04)], [side * (glass ? 0.14 : 0.055), -0.06 - L, z + 0.02], [side * (glass ? 0.15 : 0.06), -0.07 - L, z + 0.08]], glass ? [0.01, 0.007, 0.005, 0.003] : [0.028, 0.013, 0.011, 0.006], 4, m(6), [0, 0, Part.Leg, 0]);
  }
  const g = new THREE.BufferGeometry(), nf = flesh.getAttribute('position').count;
  const cat = (name: string, size: number, a: ArrayLike<number> | null, b: number[]) => {
    const out = new Float32Array(nf * size + b.length);
    if (a) out.set(a);
    out.set(b, nf * size);
    g.setAttribute(name, new THREE.BufferAttribute(out, size));
  };
  cat('position', 3, flesh.getAttribute('position').array, P.pos);
  cat('normal', 3, flesh.getAttribute('normal').array, P.nrm);
  cat('aWing', 4, null, P.rig);
  cat('aMat', 1, null, P.bit.filter((_, i) => i % 4 === 3));
  g.setIndex([...(flesh.index!.array as Uint32Array), ...P.idx.map((i) => i + nf)]);
  flesh.dispose();
  return g;
}

// aPose: wingbeat phase, how hard it is flapping, wings folded, own number.
export const FLYER_RIG = /* glsl */ `
  attribute vec4 aWing, aPose; attribute float aMat; uniform vec4 uWing; uniform float uTime; varying vec3 vOP, vON; varying vec4 vX;
  void rig(inout vec3 p, inout vec3 n) {
    vOP = p; vON = n; vX = vec4(aWing.xy, aMat, aWing.w);
    float th = aPose.x * 6.28318, amp = aPose.y, fold = aPose.z, me = aPose.w * 40.0;
    if (aWing.z > 0.5 && aWing.z < 1.5) {
      float side = sign(aWing.x), r = max(0.0, abs(p.x) - 0.05), e = uWing.x * 0.42, in1 = min(r, e), out1 = max(r - e, 0.0);
      float bias = uWing.y > 0.5 ? (vX.w > 0.75 ? 1.2 : 0.0) : 0.0;
      float a1 = amp * 0.72 * sin(th + bias) + 0.1 + 0.05 * sin(me), up = max(0.0, cos(th + bias));
      float a2 = amp * (0.62 * sin(th + bias - 1.15) - 0.45 * up) - 0.05 + 0.1 * (1.0 - amp);
      if (uWing.y > 0.5) { a1 = 0.95 * amp * sin(th + bias); a2 = 0.1 * amp * sin(th + bias - 1.0); }
      vec3 q = vec3(0.05 + cos(a1) * in1 + cos(a1 + a2) * out1, p.y + sin(a1) * in1 + sin(a1 + a2) * out1, p.z);
      // Tips trail and twist against the air.
      q.z -= amp * 0.1 * up * out1; q.y += (aWing.y - 0.3) * -0.13 * cos(th + bias) * amp * (r / uWing.x) * uWing.z;
      float a = r > e ? a1 + a2 : a1;
      vec3 m = vec3(-sin(a) * side, cos(a), 0.0);
      vec3 z = uWing.y > 0.5 ? vec3(0.03 + 0.05 * aWing.y, 0.07 + 0.012 * aWing.y, 0.12 - r * 0.95) : vec3(0.095 + 0.02 * sin(aWing.y * 3.0) - 0.05 * r / uWing.x, 0.075 - 0.14 * aWing.y * (1.0 - 0.6 * r / uWing.x) , 0.15 - 0.62 * min(r / uWing.x, 1.0) * min(uWing.x, 0.95) - aWing.y * 0.06);
      q = mix(q, z, fold); m = normalize(mix(m, vec3(side * 0.9, 0.5, 0.0), fold));
      p = vec3(q.x * side, q.yz); n = m;
    } else if (aWing.z > 1.5 && aWing.z < 2.5) {
      // Legs are only wanted on the ground.
      float k = 1.0 - fold; p.z -= k * (-0.06 - p.y) * 0.9; p.y += k * (-0.06 - p.y) * 0.85;
    } else if (aWing.z > 2.5) { p.x *= mix(1.0, 0.35, fold); p.y += 0.03 * sin(uTime * 2.0 + me) * (1.0 - fold); }
    p.y -= amp * 0.035 * sin(th - 0.4) * (1.0 - fold);
  }`;
export const FLYER_COLOR = /* glsl */ `
  {
    ${SKIN_BEGIN}
    float mat = vX.z, wing = step(0.001, abs(vX.x));
    vec3 dark = min(uCA, uCB) * 0.4 + 0.003, c = mix(uCA, uCB, uMark.x * smoothstep(0.45, 0.62, sk3.r * 0.8 + sk1.r * 0.25));
    c = mix(c, uCC, smoothstep(0.1, -0.5, sN.y) * (1.0 - wing) * 0.85);
    c = mix(c, uMark.y > 0.5 ? dark : uGlowC * 0.45, smoothstep(0.2, 0.27, vOP.z) * (1.0 - wing) * 0.8);
    c *= 0.6 + 0.5 * sk1.r + 0.35 * sk2.r;
    skSun = 0.0;
    if (mat > 0.5 && mat < 1.5) c = vec3(0.32, 0.2, 0.06) * (0.5 + 0.7 * sk1.r);
    else if (mat < 2.5 && mat > 1.5) c = vec3(0.006);
    else if (mat > 2.5 && mat < 3.5) {
      // Feathers: rows of them, dark ends, one pale bar.
      float r = abs(vX.x), row = fract(vX.y * 3.0 - 0.15 * abs(sin(r * 60.0)));
      c = mix(uCA, uCB, smoothstep(0.35, 0.85, r) * 0.9); c = mix(c, uCC, smoothstep(0.03, 0.0, abs(vX.y - 0.36)) * uMark.x * 0.8);
      if (!gl_FrontFacing) c = mix(c, uCC, 0.62 * smoothstep(0.95, 0.4, r));
      c *= (0.72 + 0.35 * row) * (0.75 + 0.4 * sk2.r); skSun = 0.35;
    } else if (mat > 3.5 && mat < 4.5) {
      float r = abs(vX.x);
      if (uMark.w > 0.5) { float vein = smoothstep(0.82, 0.98, abs(sin(vX.y * 9.0))) + smoothstep(0.86, 0.98, abs(sin(r * 34.0 + vX.y * 4.0))); c = mix(mix(vec3(0.3, 0.32, 0.33), uGlowC, 0.25), dark, clamp(vein, 0.0, 1.0) * 0.6); skSun = 0.9; }
      else { float bone1 = smoothstep(0.93, 0.995, abs(cos(r * 12.566 - 0.35 * vX.y))) * step(0.3, r) + smoothstep(0.07, 0.03, vX.y); c = mix(mix(uCA, uCB, 0.5), dark, clamp(bone1, 0.0, 1.0)) * (0.7 + 0.5 * sk2.r); skSun = 1.0; }
    } else if (mat > 4.5 && mat < 5.5) c = uGlowC * 0.5;
    else if (mat > 5.5) c = dark;
    skGlow = uMark.z * wing * smoothstep(0.62, 0.72, sk1.a);
    diffuseColor.rgb = c;
  }`;
export const FLYER_SUN = /* glsl */ `
  // Thin wings let the sun through.
  totalEmissiveRadiance += skSun * diffuseColor.rgb * sunAt(-vViewPosition) * max(0.0, -dot(normal, uSunV)) * 0.28;`;

/** `rein` is somewhere to come down, in the flock's own map, and which way to stand once there. */
export interface Bird { x: number; y: number; z: number; u: number; v: number; w: number; a: number; b: number; c: number; ph: number; beat: number; amp: number; fold: number; down: boolean; gx: number; gz: number; gy: number; head: number; bank: number; tilt: number; d: number; wait: number; /** When it was hit, or 0. */ dead: number; /** Somewhere to be, fast: in the flock's own map, height over the datum, metres a second. */ stoop?: { x: number; y: number; z: number; v: number } | null; rein?: { x: number; z: number; head: number | null; /** Metres a second on foot. */ walk: number } | null }
export interface Flock extends Patch { rng: Rng; list: Bird[]; h: number; alt: number; ang: number; r0: number; ph: number; air: boolean; until: number; cx: number; cz: number; cy: number; d: number; /** Somebody has lain there long enough. */ gone: boolean; /** The nearest of them, how far they are spread, metres, and seconds it has yet to catch up on. */ near: number; wide: number; owed: number }

const tB = new THREE.Vector3();
export class Flyers extends Species {
  readonly size: number;
  readonly range: number;
  private flocks: Flock[] = [];
  private near: Swarm | null = null;
  private far: Swarm | null = null;
  private speed: number;
  private rate: number;
  constructor(life: Life, readonly spec: AirSpec, note: string, salt: number) {
    super(life, spec.plan as Plan, note, spec.hours, salt);
    this.voice = spec.voice;
    const s = spec.size, sh = spec.shape;
    this.range = clamp(260 + s * 900, 380, 1500);
    this.size = this.range / 2.7;
    this.speed = spec.darts ? 3.5 : 5.5 + 5.5 * Math.sqrt(s);
    this.rate = sh.kind === 'glass' ? 15 : clamp(2.6 / Math.pow(s, 0.55), 0.7, 9);
    const mat = life.skin('flyer', FLYER_RIG, FLYER_COLOR, spec.coat, 2.4, new THREE.Vector4(spec.pattern, spec.pattern > 0.5 ? 0 : 1, spec.glow, sh.kind === 'glass' ? 1 : 0), { uWing: { value: new THREE.Vector4(sh.span, sh.kind === 'glass' ? 1 : 0, sh.kind === 'feather' ? 1 : 1.6, 0) } }, { pars: 'float skSun;', emissive: FLYER_SUN, side: THREE.DoubleSide });
    const rank = () => this.within(this.range * 1.1, this.closest / 900);
    life.growWith(flyerMesh(sh, 2.2), (g) => {
      this.far = life.swarm(g, mat, 220, null, false);
      life.growWith(flyerMesh(sh, 1), (n) => (this.near = life.swarm(n, mat, 36, null, false)), () => this.within(35 + s * 55, 900 + this.closest / 60));
    }, rank);
  }
  protected spawn(c: Cell, rng: Rng) {
    const { spec, life } = this;
    if (!rng.chance(spec.often)) return;
    const [e, n] = tangents(c.dir), h = Math.max(0, life.height(c.dir));
    if (life.urban(c.dir) > 0.4) return;
    const k = Object.assign(new Patch(c.key, c.dir, e, n, life.R), { rng, list: [] as Bird[], h, alt: rng.range(...spec.alt), ang: rng.chance(0.5) ? 1 : -1, r0: spec.darts ? 9 : this.speed * rng.range(5, 10), ph: rng.range(0, TAU), air: true, until: rng.range(5, 50), cx: 0, cz: 0, cy: 0, d: 1e9, gone: false, near: 0, wide: 0, owed: 0 });
    const count = rng.int(...spec.group), sp = spec.size * 2.6 * Math.cbrt(count);
    for (let i = 0; i < count; i++) k.list.push({ x: rng.gauss() * sp, y: h + k.alt + rng.gauss() * sp * 0.4, z: rng.gauss() * sp, u: 0, v: 0, w: this.speed, a: rng.gauss() * sp, b: rng.gauss() * sp * 0.4, c: rng.gauss() * sp, ph: rng.next(), beat: rng.next(), amp: 0.5, fold: 0, down: false, gx: 0, gz: 0, gy: NaN, head: 0, bank: 0, tilt: 0, d: 1e9, wait: 0, dead: 0 });
    if (spec.lands && rng.chance(0.45)) this.settle(k, true);
    this.flocks.push(k);
  }
  bodies(cb: BodyCall) {
    for (const k of this.flocks) if (k.d < 420) for (const b of k.list) if (!b.dead) cb(k.at(b.x, b.z, b.y, vq), null, 0, this.spec.size * 0.3, (damage, dir) => {
      const down = damage > this.spec.size * 9 * k.rng.next();
      if (down) { b.dead = this.life.time.value || 1e-3; b.down = false; b.gy = NaN; b.u += dir.dot(k.e) * 4; b.v += 1.5 + dir.dot(k.dir) * 3; b.w += dir.dot(k.n) * 4; }
      this.scatter(k);
      return { name: this.name, size: this.spec.size * 0.3, down };
    }, b);
  }
  private scatter(k: Flock) {
    if (!k.air) { k.air = true; k.until = k.rng.range(25, 60); for (const b of k.list) b.wait = b.ph * 0.4; }
  }
  // ---- for anybody who would rather be friends

  wild(at: THREE.Vector3, r: number, cb: (k: Flock, b: Bird, p: THREE.Vector3) => void) { for (const k of this.flocks) for (const b of k.list) if (!b.dead && k.at(b.x, b.z, b.y, tB).distanceTo(at) < r) cb(k, b, tB); }
  get mesh(): THREE.BufferGeometry | null { return this.near?.mesh.geometry ?? null; }
  sizeOf(b: Bird) { return this.spec.size * (0.86 + 0.28 * b.ph); }
  place(k: Flock, b: Bird, out: THREE.Vector3) { return k.at(b.x, b.z, b.y, out); }
  has(k: Flock, b: Bird) { return this.flocks.includes(k) && k.list.includes(b) && !b.dead; }
  take(k: Flock, b: Bird) { k.list = k.list.filter((q) => q !== b); }
  give(k: Flock, b: Bird, p: THREE.Vector3) { if (!this.flocks.includes(k) || k.list.includes(b)) return; b.rein = null; b.x = k.x(p); b.z = k.z(p); b.y = p.length() - this.life.R; b.down = false; b.gy = NaN; b.v = 3; b.fold = 0; k.list.push(b); }
  /** Walks one that is on the ground towards where it has been asked. */
  private heed(k: Flock, b: Bird, dt: number) {
    const r = b.rein!, dx = r.x - b.x, dz = r.z - b.z, d = Math.hypot(dx, dz);
    if (!b.down) { if (Math.hypot(r.x - b.gx, r.z - b.gz) > 0.5) { b.gx = r.x; b.gz = r.z; b.gy = NaN; } b.wait = -1; return; }
    const to = d > 0.4 && r.walk > 0 ? Math.atan2(dx, dz) : r.head;
    if (to !== null) b.head += Math.atan2(Math.sin(to - b.head), Math.cos(to - b.head)) * damp(3, dt);
    if (d < 0.4 || r.walk <= 0) return;
    const v = Math.min(r.walk, d) * dt;
    b.x += (dx / d) * v; b.z += (dz / d) * v; b.gx = b.x; b.gz = b.z;
    if (this.life.budget > 0 && this.life.frame % 3 === 0) b.gy = this.life.height(k.dirAt(b.x, b.z, vq));
    b.y += Math.abs(Math.sin(this.life.time.value * 6)) * 0.02 * this.spec.size;
  }
  /** A loud noise. */
  startle(at: THREE.Vector3, r: number, _by?: string) { for (const k of this.flocks) if (Math.hypot(k.x(at) - k.cx, k.z(at) - k.cz) < r) this.scatter(k); }
  protected drop(key: string) {
    this.flocks = this.flocks.filter((p) => p.key !== key);
  }
  /** Picks a place to come down. Trees and cities are for other people. */
  private settle(k: Flock, now = false) {
    const { life, spec } = this, rng = k.rng, x = now ? rng.range(-60, 60) : k.cx, z = now ? rng.range(-60, 60) : k.cz;
    k.dirAt(x, z, vq);
    const h = life.height(vq);
    if ((life.sea && h < 0.6 && !spec.water) || life.stand(vq) > 0.6 || life.urban(vq) > 0.05) { k.until = 6; return; }
    k.air = false;
    k.until = rng.range(20, 70);
    const sp = spec.size * 1.7 * Math.sqrt(k.list.length) + 0.5;
    k.list.forEach((b, i) => {
      const a = i * 2.4, r = sp * Math.sqrt((i + 0.5) / k.list.length) * rng.range(0.75, 1.3);
      b.gx = x + Math.cos(a) * r; b.gz = z + Math.sin(a) * r; b.gy = NaN; b.wait = b.ph * 2.5;
      if (now) { b.x = b.gx; b.z = b.gz; b.y = h + 0.2; b.u = b.v = b.w = 0; b.fold = 1; b.down = true; b.head = rng.range(0, TAU); }
    });
  }
  private owed = 0; private hung = -1;
  update(dt0: number, time: number, f: THREE.Vector3) {
    // Specks take their turns every second or third frame, by as many frames' worth.
    this.owed += Math.min(dt0, 0.1); const every = this.closest < 200 || this.life.frame < 90 ? 1 : this.closest < 450 ? 2 : 3; if (every > 1 && this.hung === this.life.anchors && (this.life.frame + this.salt) % every) return;
    dt0 = Math.min(this.owed, 0.1); this.owed = 0; this.hung = this.life.anchors;
    const { spec, life, speed } = this, on = awake(spec.hours, life.mu), me = life.player;
    let i = 0, j = 0, closest = 1e9;
    for (const k of this.flocks) {
      const px = k.x(me.p), pz = k.z(me.p), py = me.r - life.R;
      k.d = Math.hypot(px - k.cx, pz - k.cz, py - k.cy);
      if (k.d > this.range * 1.25) { k.cx = 0; k.cz = 0; k.cy = k.h + k.alt; continue; }
      if (!k.list.length) continue;
      // Behind one's back they fly on, by longer wingbeats, and are not drawn. The margin is wide, as the camera may turn.
      const dt = Math.min(k.owed + dt0, 0.1); if (k.near > 60 && vq.set(0, 0, 0).addScaledVector(k.e, k.cx - px).addScaledVector(k.n, k.cz - pz).addScaledVector(k.dir, k.cy - py).dot(life.gaze) + k.wide + 8 < (k.d - k.wide - 8) * 0.3) { closest = Math.min(closest, k.near); if ((life.frame + k.list.length) % 4) { k.owed += dt0; continue; } } k.owed = 0; let nigh = 1e9, span = 0;
      k.until -= dt;
      const scare = !k.air && Math.hypot(px - k.cx, pz - k.cz) < spec.shy * (1 + me.speed * 0.12) && Math.abs(py - k.cy) < 60;
      if (scare || (k.until < 0 && on > 0.4)) {
        if (!k.air) { k.air = true; k.until = k.rng.range(25, 70); for (const b of k.list) b.wait = b.ph * (scare ? 0.7 : 3); }
        else if (spec.lands && k.d > spec.shy * 1.3) this.settle(k);
        else k.until = 10;
      } else if (k.air && spec.lands && on < 0.3 && k.until < 40) { this.settle(k); k.until = 1e4; }
      k.ph += (dt * speed * k.ang) / k.r0;
      const u = k.ph, tx = spec.darts ? 0 : k.r0 * Math.cos(u) * (1 + 0.3 * Math.sin(u * 0.37)), tz = spec.darts ? 0 : k.r0 * Math.sin(u) * (1 + 0.3 * Math.cos(u * 0.29)), ty = k.h + k.alt * (1 + 0.16 * Math.sin(u * 0.61));
      const cvx = -speed * k.ang * Math.sin(u), cvz = speed * k.ang * Math.cos(u), wide = 1 + 0.45 * Math.sin(u * 1.1 + 2), rc = Math.cos(u * 0.5), rs = Math.sin(u * 0.5);
      let sx = 0, sy = 0, sz = 0;
      const mist = spec.plan === 'soarer' && !spec.lands ? on : 1;
      if (k.gone) { k.gone = false; k.list = k.list.filter((b) => !b.dead || time - b.dead < 45); if (!k.list.length) continue; }
      for (const b of k.list) {
        b.wait -= dt;
        let ax = b.u, ay = b.v, az = b.w, work = 0;
        const air = k.air && !b.rein;
        if (b.rein && !b.dead) this.heed(k, b, dt);
        if (b.dead) {
          // Down it comes, turning over, one wing still trying.
          if (Number.isNaN(b.gy) && life.budget > 0) b.gy = Math.max(life.sea ? -0.05 : -1e9, life.height(k.dirAt(b.x, b.z, vq)));
          const gy = (Number.isNaN(b.gy) ? -1e9 : b.gy) + 0.12 * spec.size, drag = Math.exp(-dt * 0.5);
          if (time - b.dead > 45) k.gone = true;
          if (b.y > gy) {
            b.v -= Math.max(3, life.body.def.gravity) * dt; b.u *= drag; b.v *= Math.exp(-dt * 0.35); b.w *= drag;
            b.x += b.u * dt; b.y += b.v * dt; b.z += b.w * dt; b.bank += dt * (5 + 4 * b.ph) * (b.ph > 0.5 ? 1 : -1); b.head += dt * 3 * (b.ph - 0.5);
            b.amp += (0.35 - b.amp) * damp(2, dt); b.fold = 0.35;
            if (time % 0.4 < dt) b.gy = NaN;
            if (b.y <= gy) { b.y = gy; b.u = b.v = b.w = 0; b.bank = Math.PI * (b.ph > 0.5 ? 0.92 : 1.06); life.dust(k.at(b.x, b.z, b.y, vq), spec.size * 0.4, 0); }
          } else { b.y = gy; b.amp *= 1 - damp(3, dt); }
        } else if (air ? b.down && b.wait > 0 : b.down) {
          // On the ground: folded up, pecking, the odd hop.
          if (Number.isNaN(b.gy) && life.budget > 0) b.gy = Math.max(life.sea ? -0.02 * spec.size : -1e9, life.height(k.dirAt(b.gx, b.gz, vq)));
          const gy = (Number.isNaN(b.gy) ? b.y : b.gy) + 0.27 * spec.size;
          b.y += (gy - b.y) * damp(12, dt);
          b.fold += (1 - b.fold) * damp(6, dt); b.amp *= 1 - damp(8, dt);
          b.u = b.v = b.w = 0;
          const hop = Math.sin(time * (0.4 + b.ph * 0.3) + b.ph * 60);
          if (hop > 0.93 && !b.rein) b.head += dt * (b.ph - 0.5) * 5;
        } else {
          if (b.down) { b.down = false; b.v = speed * 0.55; const a = Math.atan2(b.x - px, b.z - pz); b.u = Math.sin(a) * speed * 0.35; b.w = Math.cos(a) * speed * 0.35; }
          let wx: number, wy: number, wz: number, rate = 1.7;
          if (!air && b.wait < 0) {
            const dx = b.gx - b.x, dz = b.gz - b.z, flat = Math.hypot(dx, dz), gy = Number.isNaN(b.gy) ? k.h : b.gy;
            if (Number.isNaN(b.gy) && flat < 40 && life.budget > 0) b.gy = Math.max(life.sea ? 0 : -1e9, life.height(k.dirAt(b.gx, b.gz, vq)));
            const dy = gy + 0.27 * spec.size + Math.min(flat * 0.22, 25) - b.y, v = Math.min(speed, 0.7 + flat * 0.55);
            wx = (dx / (flat || 1)) * v; wz = (dz / (flat || 1)) * v; wy = clamp(dy * 1.2, -speed * 0.5, speed * 0.4);
            rate = 2.6; work = smoothstep(14, 2, flat);
            if (flat < 0.35 + spec.size * 0.4 && Math.abs(dy) < 0.5 + spec.size * 0.3) { b.down = true; b.head = Math.atan2(b.u, b.w); }
          } else {
            let gx: number, gy2: number, gz: number;
            if (spec.darts) {
              // Hang still, then be somewhere else.
              const n = Math.floor(time * (0.5 + b.ph * 0.4) + b.ph * 9), q1 = Math.sin(n * 12.9 + b.ph * 78), q2 = Math.sin(n * 39.3 + b.ph * 11), q3 = Math.sin(n * 7.7 + b.ph * 51);
              gx = b.a + q1 * 6; gz = b.c + q2 * 6; gy2 = k.h + k.alt * (0.75 + 0.35 * q3);
              wx = (gx - b.x) * 1.8; wz = (gz - b.z) * 1.8; wy = (gy2 - b.y) * 1.8; rate = 5;
              const v = Math.hypot(wx, wz) || 1, q = Math.min(1, (speed * 2) / v);
              wx *= q; wz *= q;
            } else {
              gx = tx + (b.a * rc - b.c * rs) * wide; gz = tz + (b.a * rs + b.c * rc) * wide; gy2 = ty + b.b * wide + Math.sin(time * 0.7 + b.ph * 30) * spec.size;
              wx = cvx + (gx - b.x) * 0.55; wz = cvz + (gz - b.z) * 0.55; wy = clamp((gy2 - b.y) * 0.6, -speed * 0.4, speed * 0.42);
              const v = Math.hypot(wx, wz) || 1, q = clamp(v, speed * 0.7, speed * 1.45) / v;
              wx *= q; wz *= q;
            }
          }
          if (b.stoop) { const q = b.stoop, dx = q.x - b.x, dy = q.y - b.y, dz = q.z - b.z, l = Math.hypot(dx, dy, dz) || 1; wx = (dx / l) * q.v; wy = (dy / l) * q.v; wz = (dz / l) * q.v; rate = 3.2; }
          const r = damp(rate, dt);
          b.u += (wx - b.u) * r; b.v += (wy - b.v) * r; b.w += (wz - b.w) * r;
          b.x += b.u * dt; b.y += b.v * dt; b.z += b.w * dt;
          b.fold *= 1 - damp(7, dt);
          // Climbing is work, coasting is not. Everyone rests between bursts.
          const lazy = spec.plan === 'soarer' ? smoothstep(0.82, 0.95, Math.sin(time * 0.31 + b.ph * 30)) : smoothstep(-0.35, 0.3, Math.sin(time * (0.7 + b.ph * 0.5) + b.ph * 40));
          const want = spec.darts ? 1 : clamp(Math.max(work, lazy * 0.8, smoothstep(speed * 0.08, speed * 0.3, b.v)), 0, 1);
          b.amp += (want - b.amp) * damp(4, dt);
        }
        b.beat += dt * this.rate * (0.85 + 0.3 * b.ph) * (0.35 + 0.65 * b.amp);
        sx += b.x; sy += b.y; sz += b.z;
        k.at(b.x, b.z, b.y, vp);
        b.d = vp.distanceTo(f);
        nigh = Math.min(nigh, b.d); span = Math.max(span, Math.abs(b.x - k.cx) + Math.abs(b.y - k.cy) + Math.abs(b.z - k.cz));
        const s = spec.size * (0.86 + 0.28 * b.ph) * smoothstep(this.range, this.range * 0.86, b.d) * mist;
        if (s < 0.004) continue;
        const near = this.near && b.d < 10 + spec.size * 34 && i < this.near.max ? this.near : this.far;
        if (!near) continue;
        const at = near === this.near ? i++ : j++;
        if (at >= near.max) continue;
        vy.copy(vp).normalize();
        const hv = Math.hypot(b.u, b.w);
        if (b.dead) { /* Nobody is steering. */ } else if (!b.down && hv > 0.4) {
          const to = Math.atan2(b.u, b.w), d = Math.atan2(Math.sin(to - b.head), Math.cos(to - b.head));
          b.head += d * damp(spec.darts ? 4 : 7, dt);
          b.bank += (clamp(d * 5, -0.95, 0.95) - b.bank) * damp(3, dt);
        } else b.bank *= 1 - damp(5, dt);
        const tilt = b.down ? (Math.sin(time * (0.9 + b.ph) + b.ph * 70) > 0.55 ? -0.75 : 0.28) : clamp(b.v / Math.max(speed, hv), -0.7, 0.8) + (ax !== b.u || az !== b.w || ay !== b.v ? work * 0.7 : 0);
        b.tilt += (tilt - b.tilt) * damp(6, dt);
        vz.copy(k.e).multiplyScalar(Math.sin(b.head)).addScaledVector(k.n, Math.cos(b.head)).addScaledVector(vy, b.tilt).normalize();
        vx.crossVectors(vy, vz).normalize();
        vy.crossVectors(vz, vx);
        // Lean into the turn. Model right is the left of the map.
        const cb = Math.cos(b.bank), sb = Math.sin(b.bank);
        vq.copy(vx).multiplyScalar(cb).addScaledVector(vy, sb);
        vy.multiplyScalar(cb).addScaledVector(vx, -sb);
        vx.copy(vq);
        life.put(near, at, s, b.beat % 1024, b.amp, b.fold, b.ph);
      }
      const n = k.list.length;
      k.cx = sx / n; k.cy = sy / n; k.cz = sz / n; k.near = nigh; k.wide = span; closest = Math.min(closest, nigh);
    }
    this.closest = closest;
    if (this.near) life.flush(this.near, i);
    if (this.far) life.flush(this.far, j);
  }
  each(cb: (p: THREE.Vector3) => void) {
    if (awake(this.spec.hours, this.life.mu) < 0.3 && !this.spec.lands) return;
    for (const k of this.flocks) if (k.d < this.range) cb(k.at(k.cx, k.cz, k.cy, vp));
  }
}

// ---------------------------------------------------------------------------------------------

const CLOUD_VERT = /* glsl */ `
  attribute vec4 aPose; uniform vec4 uWing; uniform float uTime; varying vec3 vOP, vON; varying vec4 vX;
  // The crowd stretches, folds and turns inside out as it wheels. All of it happens here, none of it on the processor.
  vec3 place(float t, vec3 g, float me) {
    float u = (t - me * 1.6) * uWing.y + uWing.z, sp = 12.0 + 7.0 * sin(u * 1.1 + 2.0), w = u * 1.7 + g.y * 0.8, c = cos(w), s = sin(w);
    vec2 b = vec2(g.x * c - g.z * s, g.x * s + g.z * c);
    vec3 q = vec3(120.0 * sin(u * 0.83) + 50.0 * sin(u * 2.1 + 1.0), 18.0 * sin(u * 1.3), 120.0 * cos(u * 0.71 + 0.6) + 40.0 * cos(u * 1.9));
    return q + vec3(b.x * sp, g.y * sp * (0.7 + 0.5 * sin(u * 1.9)) + b.x * 5.0 * sin(w * 0.7), b.y * sp * (0.6 + 0.4 * sin(u * 0.9)));
  }
  void rig(inout vec3 p, inout vec3 n) {
    vOP = p; vON = n; vX = vec4(0.0);
    float me = aPose.w; vec3 a = place(uTime, aPose.xyz, me), f = normalize(place(uTime + 0.12, aPose.xyz, me) - a), r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), v = cross(f, r);
    float fl = sin(uTime * 38.0 * (0.9 + 0.2 * me) + me * 90.0) * smoothstep(-0.5, 0.3, sin(uTime * 0.9 + me * 30.0));
    p.y += abs(p.x) * fl * 0.9; p *= max(uWing.x, length((modelViewMatrix * instanceMatrix * vec4(a, 1.0)).xyz) * 0.0055) * (0.8 + 0.4 * me);
    p = a + r * p.x + v * p.y + f * p.z; n = r * n.x + v * n.y + f * n.z;
  }`;

/** Thousands of evening commuters agreeing on a shape. */
export class Murmuration extends Species {
  readonly size = 900;
  readonly range = 1700;
  private list: { key: string; dir: THREE.Vector3; e: THREE.Vector3; n: THREE.Vector3; h: number; at: THREE.Vector3; d: number }[] = [];
  private swarm: Swarm;
  private each1: number;
  constructor(life: Life, coat: Coat, rng: Rng, note: string, salt: number) {
    super(life, 'murmur', note, 'dusk', salt);
    this.voice = 0.7;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.5, 0.1, 0, 0.16, -0.1, 0, 0.16, 0, -0.09, 0.05, 0, 0.09, 0.05, 0, 0, -0.45, 0.75, 0, -0.16, -0.75, 0, -0.16, 0.06, 0, -0.24, -0.06, 0, -0.24, 0.13, 0, -0.5, -0.13, 0, -0.5], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0.3, 1, 1, 0.4, 0, -1, 0.4, 0, 0, -1, 0, 0, 1, 0, 0, 0.5, -1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    g.setIndex([0, 1, 4, 0, 4, 2, 0, 3, 1, 0, 2, 3, 5, 4, 1, 5, 2, 4, 5, 1, 3, 5, 3, 2, 1, 6, 8, 2, 9, 7, 5, 10, 11]);
    const mat = life.skin('murmur', CLOUD_VERT, `{ ${SKIN_BEGIN} skSun = 0.2; diffuseColor.rgb = uCA * 0.5; }`, { ...coat, a: [coat.a[0] * 0.5, coat.a[1] * 0.5, coat.a[2] * 0.5] }, 1, new THREE.Vector4(), { uWing: { value: new THREE.Vector4(rng.range(0.45, 0.7), rng.range(0.2, 0.3), rng.range(0, 90), 0) } }, { pars: 'float skSun;', emissive: '', side: THREE.DoubleSide });
    this.each1 = 900;
    this.swarm = life.swarm(g, mat, this.each1 * 2, null, false);
    for (let i = 0; i < this.each1 * 2; i++) this.swarm.pose.setXYZW(i, rng.gauss(), rng.gauss() * 0.5, rng.gauss(), rng.next());
    this.swarm.pose.needsUpdate = true;
  }
  protected spawn(c: Cell, rng: Rng) {
    if (!rng.chance(0.4)) return;
    const [e, n] = tangents(c.dir), h = Math.max(0, this.life.height(c.dir)) + rng.range(75, 130);
    this.list.push({ key: c.key, dir: c.dir, e, n, h, at: c.dir.clone().multiplyScalar(this.life.R + h), d: 1e9 });
  }
  protected drop(key: string) {
    this.list = this.list.filter((p) => p.key !== key);
  }
  private was = '';
  private anchorAt = -1;
  update(_dt: number, _time: number, f: THREE.Vector3) {
    const on = awake('dusk', this.life.mu);
    for (const k of this.list) k.d = k.at.distanceTo(f);
    this.closest = 1e9;
    for (const k of this.list) this.closest = Math.min(this.closest, k.d);
    this.list.sort((a, b) => a.d - b.d);
    const show = on > 0.05 ? this.list.filter((k) => k.d < this.range).slice(0, 2) : [], key = show.map((k) => k.key).join();
    this.swarm.mesh.visible = show.length > 0;
    if (key === this.was && this.anchorAt === this.life.anchors) return;
    this.was = key; this.anchorAt = this.life.anchors;
    show.forEach((k, j) => {
      vx.copy(k.e); vy.copy(k.dir); vz.crossVectors(vx, vy); vp.copy(k.at);
      for (let i = 0; i < this.each1; i++) this.life.place(this.swarm, j * this.each1 + i, 1);
    });
    this.swarm.mesh.count = show.length * this.each1;
    this.swarm.mesh.instanceMatrix.needsUpdate = true;
  }
  each(cb: (p: THREE.Vector3) => void) {
    if (this.swarm.mesh.visible) for (const k of this.list) if (k.d < this.range) cb(k.at);
  }
}
