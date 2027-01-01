import * as THREE from 'three';
import { TAU, clamp, smoothstep } from '../core/math';
import { Rng } from '../core/rng';
import type { Life } from './life';
import { Patch, Species, awake, vp, vq, vx, vy, vz, type BodyCall, type Coat, type Hours, type Swarm } from './life-core';
import { blade, egg, smin, table, tangents, type Cell, type SdfJob } from './life-mesh';
import { FX_DEPTH, SKIN_BEGIN } from './life-skin';
import { LIT_PARS } from './shaders/common';

// The sea stands at height zero and is drawn over whatever is under it, so swimmers only have to be there.

export interface SwimShape { kind: 'fish' | 'shark' | 'whale'; deep: number; fin: number; pec: number; tail: number; snout: number; lumps: number }

export function swimmerJob(s: SwimShape, q: number, fat = 0): SdfJob {
  const whale = s.kind === 'whale', fish = s.kind === 'fish';
  const w = whale ? 0.1 : fish ? 0.062 : 0.08, h = whale ? 0.095 : (fish ? 0.125 : 0.088) * s.deep;
  const prof = [[-0.5, 0.1], [-0.4, 0.2], [-0.18, 0.62], [0.08, 0.98], [0.24, 1], [0.38, 0.8], [0.47, s.snout], [0.5, 0.12]] as const;
  return {
    sdf: (x, y, z) => {
      const ax = Math.abs(x), zc = clamp(z, -0.5, 0.5), p = table(prof, zc);
      let d = (Math.hypot(ax / (w * p), (y - (zc < 0 ? 0.01 : 0)) / (h * p)) - 1) * Math.min(w, h) * p * 0.8;
      if (z !== zc) d = Math.hypot(Math.max(d, 0), z - zc);
      if (whale) d = smin(d, egg(x, y + 0.03, z - 0.36, 0.05, 0.035, 0.14), 0.05);
      // Back fin, flippers, tail. Whales beat up and down, everyone else side to side.
      d = smin(d, blade(y, x, z, { x0: h * 0.8, z0: whale ? -0.12 : 0.06, y0: 0, span: s.fin, c0: fish ? 0.26 : 0.15, c1: 0.03, sweep: fish ? 0.1 : 0.12, th: 0.009, droop: 0 }), 0.02);
      d = smin(d, blade(ax, y, z, { x0: w * 0.7, z0: 0.2, y0: -h * 0.4, span: s.pec, c0: 0.1, c1: 0.025, sweep: 0.1, th: 0.009, droop: -0.05 }), 0.02);
      const t = { x0: 0.004, z0: -0.47, y0: 0, span: s.tail, c0: 0.1, c1: 0.02, sweep: 0.1, th: 0.01, droop: 0, hook: 1.6 };
      return smin(d, whale ? blade(ax, y, z, t) : blade(Math.abs(y), x, z, t), 0.02) - fat;
    },
    min: [-0.12 - s.pec, whale ? -0.18 : -Math.max(0.18, s.tail) - 0.04, -0.66], max: [0.12 + s.pec, whale ? 0.12 + s.fin : Math.max(h + s.fin, s.tail) + 0.04, 0.53], cell: [0.012 * q, 0.0115 * q, 0.014 * q],
  };
}

export const SWIM_VERT = /* glsl */ `
  attribute vec4 aPose; uniform vec4 uSwim; varying vec3 vOP, vON; varying vec4 vX;
  // aPose: beat, arch of the back, roll, own number. uSwim: sideways, up and down, reach.
  void rig(inout vec3 p, inout vec3 n) {
    vOP = p; vON = n; vX = vec4(aPose.w, 0.0, 0.0, 0.0);
    float k = clamp(0.42 - p.z, 0.0, 1.1), a = sin(aPose.x * 6.28318 + p.z * 5.0) * k * k * uSwim.z, b = cos(aPose.x * 6.28318 + p.z * 5.0) * k * k * 5.0 * uSwim.z;
    p.x += a * uSwim.x; p.y += a * uSwim.y - aPose.y * p.z * p.z; n = normalize(n - vec3(0.0, 0.0, b * uSwim.x * n.x + (b * uSwim.y - 2.0 * aPose.y * p.z) * n.y));
  }`;
export const SWIM_COLOR = /* glsl */ `
  {
    ${SKIN_BEGIN}
    float y = vOP.y / uMark.x, band = uMark.y > 1.5 ? smoothstep(0.1, 0.4, sin(vOP.z * 38.0 + sk3.r * 4.0)) : uMark.y > 0.5 ? smoothstep(0.5, 0.62, sk3.r * 0.8 + sk1.r * 0.25) : 0.0;
    vec3 c = mix(uCA, uCB, band * 0.8); c = mix(c, uCC, smoothstep(0.15, -0.35, y + (sk3.r - 0.5) * 0.8));
    c *= 0.7 + 0.35 * sk1.r + 0.25 * sk2.r;
    // Eye and gill, mouth and scars.
    vec2 e = vOP.yz - vec2(uMark.x * 0.12, 0.4); float ey = smoothstep(uMark.z, uMark.z * 0.7, length(e)) * smoothstep(0.2, 0.5, abs(sN.x));
    c = mix(c, vec3(0.004), ey); skEye = ey;
    c *= 1.0 - 0.6 * smoothstep(0.006, 0.002, abs(vOP.y + 0.018 + 0.05 * (0.5 - vOP.z))) * smoothstep(0.32, 0.38, vOP.z);
    if (uMark.w > 0.0) c = mix(c, uCC * 1.1, uMark.w * smoothstep(0.62, 0.74, sk1.a) * smoothstep(-0.2, 0.3, sN.y));
    diffuseColor.rgb = c;
    // The sea paints surf wherever something lies just under it. Reporting the submerged part a little
    // deeper than it is keeps swimmers from wearing the beach.
    vec3 q0 = -vViewPosition, q1 = q0 - uPC; float d = uPR - length(q1), slant = max(0.12, dot(normalize(q0), -normalize(q1)));
    #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
      gl_FragDepth = log2(1.0 + (vFragDepth - 1.0) * (1.0 + uPush * (1.0 - uSea.w) * smoothstep(0.0, 0.2, d) / (slant * length(q0)))) * logDepthBufFC * 0.5;
    #elif defined(USE_REVERSED_DEPTH_BUFFER)
      gl_FragDepth = gl_FragCoord.z / (1.0 + uPush * (1.0 - uSea.w) * smoothstep(0.0, 0.2, d) / (slant * length(q0)));
    #endif
  }`;

export interface PodSpec { plan: 'leaper' | 'fin' | 'deep'; shape: SwimShape; size: number; group: [number, number]; often: number; hours: Hours; coat: Coat; pattern: number; voice: number }
interface Pod extends Patch { a: number; b: number; w: number; ph: number; need: number; list: { lag: number; side: number; s: number; ph: number; wet: boolean; p: THREE.Vector3; f: THREE.Vector3; y: number; beat: number; /** Which jump it last breathed out after. */ blew: number; hp: number; /** Seconds since it died, or -1, and where round the loop that was. */ dead: number; stop: number; turn: number }[]; d: number; /** How far round they are, and how much of a hurry they are in. */ u: number; fear: number }

const swimMat = (life: Life, s: SwimShape, coat: Coat, pattern: number, scars: number) =>
  life.skin('swim', SWIM_VERT, SWIM_COLOR, coat, s.kind === 'whale' ? 4 : 2, new THREE.Vector4(s.kind === 'fish' ? 0.125 * s.deep : 0.09, pattern, s.kind === 'fish' ? 0.02 : 0.009, scars), { uSwim: { value: s.kind === 'whale' ? new THREE.Vector4(0, 1, 0.16, 0) : new THREE.Vector4(1, 0, 0.15, 0) }, uPush: { value: 2.4 } }, { pars: 'uniform float uPush;', rough: 'roughnessFactor = 0.22 + 0.2 * sk1.r;' });

export class Pods extends Species {
  readonly size: number;
  readonly range: number;
  private pods: Pod[] = [];
  private near: Swarm | null = null;
  private far: Swarm | null = null;
  constructor(life: Life, readonly spec: PodSpec, note: string, salt: number) {
    super(life, spec.plan, note, spec.hours, salt);
    this.voice = spec.voice;
    this.range = clamp(500 + spec.size * 90, 700, 2600);
    this.size = this.range / 2.8;
    const mat = swimMat(life, spec.shape, spec.coat, spec.pattern, spec.shape.kind === 'whale' ? spec.shape.lumps : 0);
    life.grow(swimmerJob(spec.shape, 2.4, 0.003), (g) => {
      this.far = life.swarm(g, mat, 60, null, false);
      life.grow(swimmerJob(spec.shape, spec.plan === 'deep' ? 0.8 : 1), (n) => (this.near = life.swarm(n, mat, 12, null, false)), () => this.within(60 + spec.size * 24, 900 + this.closest / 90));
    }, () => this.within(this.range * 1.1, this.closest / this.range + 0.2));
  }
  protected spawn(c: Cell, rng: Rng) {
    const { spec, life } = this;
    if (!rng.chance(spec.often)) return;
    const [e, n] = tangents(c.dir), need = -spec.size * (spec.plan === 'deep' ? 0.42 : 0.55) - 0.6;
    if (life.height(c.dir) > need) return;
    let a = this.size * rng.range(0.16, 0.42), b = this.size * rng.range(0.16, 0.42);
    const k = Object.assign(new Patch(c.key, c.dir, e, n, life.R), { a, b, w: 0, ph: rng.range(0, TAU), need, list: [] as Pod['list'], d: 1e9, u: 0, fear: 0 });
    k.u = k.ph;
    // Stay out of the shallows: tighten the loop until it all floats.
    for (let t = 0; t < 4; t++) {
      let ok = true;
      for (let i = 0; i < 5 && ok; i++) { const u = (i / 5) * TAU; ok = life.height(k.dirAt(Math.cos(u) * a, Math.sin(u) * b, vq)) < need; }
      if (ok) break;
      if (t === 3) return;
      a *= 0.6; b *= 0.6;
    }
    k.a = a; k.b = b;
    k.w = ((rng.chance(0.5) ? 1 : -1) * (1.6 + 1.5 * Math.sqrt(spec.size)) * (spec.plan === 'fin' ? 0.75 : spec.plan === 'deep' ? 0.95 : 1.15)) / ((a + b) / 2);
    const count = rng.int(...spec.group);
    for (let i = 0; i < count; i++) k.list.push({ lag: i * spec.size * rng.range(0.35, 0.8), side: (rng.next() - 0.5) * spec.size * Math.min(count - 1, 6) * 0.7, s: spec.size * (i && rng.chance(0.25) ? 0.6 : rng.range(0.85, 1.12)), ph: rng.next(), wet: true, p: new THREE.Vector3(), f: new THREE.Vector3(0, 0, 1), y: 0, beat: rng.next(), blew: 0, hp: 0, dead: -1, stop: 0, turn: 0 });
    for (const m of k.list) m.hp = 14 * Math.pow(m.s, 1.3);
    this.pods.push(k);
  }
  protected drop(key: string) {
    this.pods = this.pods.filter((p) => p.key !== key);
  }
  private height(m: Pod['list'][0], time: number) { return m.dead >= 0 ? Math.min(-m.s * 0.03, m.y + (-m.s * 0.03 - m.y) * 0.03) + 0.004 * m.s * Math.sin(time * 1.1 + m.ph * 9) : this.rise(m, time); }
  bodies(cb: BodyCall) {
    for (const k of this.pods) if (k.d < this.range * 0.8) for (const m of k.list) if (m.p.lengthSq() > 0 && m.y > -m.s * 0.35) cb(m.p, m.f, m.s * 0.34, m.s * 0.1, (damage) => {
      const was = m.dead < 0;
      m.hp -= damage; k.fear = Math.min(2, k.fear + 0.5);
      if (m.hp <= 0 && was) { m.dead = 0; m.stop = k.u - (Math.sign(k.w) * m.lag) / ((k.a + k.b) / 2); this.life.foam.splash(vq.copy(m.p).setLength(this.life.R + 0.05), m.s * 0.6); }
      return { name: this.name, size: m.s * 0.15, down: was && m.dead >= 0 };
    }, m);
  }
  /** Height of the body's middle at a moment, relative to the sea. */
  private rise(m: Pod['list'][0], time: number): number {
    const { spec, life } = this, g = Math.max(3, life.body.def.gravity), s = m.s;
    if (spec.plan === 'fin') return -s * (0.135 + 0.45 * smoothstep(0.35, 0.75, Math.sin(time * 0.11 + m.ph * 40)));
    const deep = spec.plan === 'deep', H = s * (deep ? 0.36 : 0.45 + 0.35 * m.ph), v = Math.sqrt(2 * g * H), air = (2 * v) / g;
    const cycle = air + (deep ? 15 + 17 * m.ph : 2.2 + 4 * m.ph), n = Math.floor(time / cycle + m.ph * 7), t = (time / cycle + m.ph * 7 - n) * cycle;
    const base = deep ? -s * 0.3 : -s * 0.32;
    // Only some come right out; the rest just show their backs.
    const full = Math.sin(n * 12.9898 + m.ph * 78) > (deep ? 0.1 : -0.4);
    const D = deep ? s * 0.55 : -base * 1.2;
    if (t < air) return full ? base * 0.4 + v * t - 0.5 * g * t * t : -s * 0.06 * (1 - Math.sin((t / air) * Math.PI) * 0.7);
    const q = (t - air) / (cycle - air), dip = Math.sin(q * Math.PI);
    return (full ? base * 0.4 : -s * 0.06) - (D - s * 0.1) * Math.pow(dip, deep ? 0.35 : 0.7);
  }
  update(dt: number, time: number, f: THREE.Vector3) {
    dt = Math.min(dt, 0.2);
    const { life, spec } = this, on = awake(spec.hours, life.mu);
    let i = 0, j = 0, closest = 1e9;
    for (const k of this.pods) {
      k.d = k.o.distanceTo(f) - Math.max(k.a, k.b);
      closest = Math.min(closest, Math.max(0, k.d));
      if (k.d > this.range || on < 0.02) continue;
      const r = (k.a + k.b) / 2, dir = Math.sign(k.w);
      k.fear = Math.max(0, k.fear - dt * 0.09);
      k.u += dt * k.w * (1 + 1.2 * Math.min(1, k.fear));
      for (const m of k.list) {
        if (m.dead >= 0) m.dead += dt;
        const t = m.dead >= 0 ? m.stop : k.u - (dir * m.lag) / r, c = Math.cos(t), s = Math.sin(t);
        const x = c * (k.a + m.side), z = s * (k.b + m.side), y = this.height(m, time), y2 = m.dead >= 0 ? y : this.height(m, time + 0.12);
        k.at(x, z, y, vp);
        m.p.copy(vp);
        const sp = Math.abs(k.w) * r, vyv = clamp((y2 - y) / 0.12, -sp * 3, sp * 3);
        vy.copy(k.dir);
        vz.copy(k.e).multiplyScalar(-s * dir * k.a).addScaledVector(k.n, c * dir * k.b).normalize().addScaledVector(vy, clamp(vyv / (sp + 1.5), -1.6, 1.6)).normalize();
        vx.crossVectors(vy, vz).normalize();
        vy.crossVectors(vz, vx);
        m.f.copy(vz);
        if (m.dead >= 0) {
          // Belly up, and in no hurry.
          m.turn += (Math.PI - 0.25 - m.turn) * Math.min(1, dt * 0.8);
          const a = m.turn + 0.08 * Math.sin(time * 0.9 + m.ph * 9);
          vq.copy(vx).multiplyScalar(Math.cos(a)).addScaledVector(vy, Math.sin(a)); vy.crossVectors(vz, vq); vx.copy(vq);
        }
        m.beat = (m.beat + dt * (2.6 / Math.pow(m.s, 0.6)) * (m.dead >= 0 ? 0.04 : 1 + Math.min(1, k.fear))) % 1;
        const d = vp.distanceTo(f), sc = m.s * smoothstep(this.range, this.range * 0.88, d) * (m.dead > 0 ? smoothstep(100, 80, m.dead) : 1);
        // The big ones breathe out as they come up, and everybody on the shore says ooh.
        if (spec.shape.kind === 'whale' && m.dead < 0 && m.s > 4 && y > -m.s * 0.13 && y < m.s * 0.1 && y2 >= y - 0.02 && time - m.blew > 7 && d < 1500) { m.blew = time; life.foam.plume(vq.copy(vp).addScaledVector(vz, m.s * 0.27).addScaledVector(k.dir, m.s * 0.08), m.s * 0.24); }
        // Breaking the surface costs water.
        const wet = y < -m.s * 0.05;
        if (wet !== m.wet && Math.abs(vyv) > 0.8 && d < 900) life.foam.splash(vq.copy(k.dirAt(x, z, vq)).multiplyScalar(life.R + 0.05), m.s * (wet ? 0.95 : 0.6));
        m.wet = wet; m.y = y;
        const show = y > -m.s * 0.2 && y < m.s * 0.06;
        if (show && d < 500 && spec.plan !== 'leaper') life.foam.wake(k.at(x, z, 0.03, vq), k.dir, t, k, dir, m.s);
        const nearer = this.near && d < 30 + m.s * 16 && i < this.near.max ? this.near : this.far;
        if (!nearer) continue;
        const at = nearer === this.near ? i++ : j++;
        if (at >= nearer.max) continue;
        life.put(nearer, at, sc * on, m.beat, clamp(-(y2 - y) * 0.12, -0.3, 0.3), 0, m.ph);
      }
    }
    this.closest = closest;
    if (this.near) life.flush(this.near, i);
    if (this.far) life.flush(this.far, j);
  }
  each(cb: (p: THREE.Vector3) => void) {
    for (const k of this.pods) if (k.d < this.range * 0.6) for (const m of k.list) if (m.p.lengthSq() > 0 && m.dead < 0) cb(m.p);
  }
}

// ---------------------------------------------------------------------------------------------

const SHOAL_VERT = /* glsl */ `
  attribute vec4 aPose; uniform vec4 uSwim; uniform float uTime; varying vec3 vOP, vON; varying vec4 vX;
  // aPose: place in the shoal, own number. The whole shoal turns as one and bunches when it does.
  vec3 place(float t, vec4 s) {
    float u = t * uSwim.y + floor(s.w) * 7.0, me = fract(s.w), w = 0.75 + 0.35 * sin(u * 0.7);
    vec2 c = vec2(sin(u) * 5.0 + sin(u * 2.3) * 1.6, cos(u * 0.8) * 5.0 + sin(u * 1.7) * 1.4);
    float a = u * 0.6 + s.y * 0.4; vec2 b = vec2(s.x * cos(a) - s.z * sin(a), s.x * sin(a) + s.z * cos(a)) * w;
    return vec3(c.x + b.x, s.y * (0.85 + 0.15 * sin(u * 1.3 + me * 6.0)), c.y + b.y);
  }
  void rig(inout vec3 p, inout vec3 n) {
    vOP = p; vON = n; float me = fract(aPose.w); vX = vec4(me, 0.0, 0.0, 0.0);
    vec3 a = place(uTime - me * 0.25, aPose), f = place(uTime + 0.15 - me * 0.25, aPose) - a; f.y *= 0.5; f = normalize(f + vec3(0.0001));
    vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), v = cross(f, r);
    float k = clamp(0.4 - p.z, 0.0, 1.0); p.x += sin(uTime * 11.0 * (0.8 + 0.4 * me) + me * 50.0 + p.z * 5.0) * k * k * 0.16;
    p *= uSwim.x * (0.7 + 0.6 * me); p = a + r * p.x + v * p.y + f * p.z; n = r * n.x + v * n.y + f * n.z;
  }`;

/** Small fish by the hundred, in water you can see through. */
export class Shoals extends Species {
  readonly size = 120;
  readonly range = 340;
  private list: { key: string; p: Patch; n: number; deep: number; seed: number; at: THREE.Vector3; r: number }[] = [];
  private swarm: Swarm | null = null;
  private stale = true;
  private anchorAt = -1;
  constructor(life: Life, shape: SwimShape, coat: Coat, pattern: number, big: number, note: string, salt: number) {
    super(life, 'shoal', note, 'any', salt);
    this.voice = 0;
    const mat = life.skin('shoal', SHOAL_VERT, SWIM_COLOR, coat, 2, new THREE.Vector4(0.125 * shape.deep, pattern, 0.02, 0), { uSwim: { value: new THREE.Vector4(big, 0.16, 0, 0) }, uPush: { value: 1.5 } }, { pars: 'uniform float uPush;', rough: 'roughnessFactor = 0.25;' });
    life.grow(swimmerJob(shape, 2.6, 0.003), (g) => { this.swarm = life.swarm(g, mat, 620, null, false); this.stale = true; }, () => this.within(this.range * 1.1, this.closest / this.range + 0.3));
  }
  protected spawn(c: Cell, rng: Rng) {
    if (!rng.chance(0.75)) return;
    const [e, n] = tangents(c.dir), deep = rng.range(2.2, 4.2);
    let depth = deep, d = this.life.shore(c.dir, e, n, rng, this.size * 0.7, -deep);
    if (!d) d = this.life.shore(c.dir, e, n, rng, this.size * 0.7, -(depth = 1.4));
    if (!d) return;
    this.list.push({ key: c.key, p: new Patch(c.key, d, e, n, this.life.R), n: rng.int(50, 130), deep: depth, seed: rng.seed(), at: d.clone().multiplyScalar(this.life.R), r: 0 });
    this.stale = true;
  }
  protected drop(key: string) {
    const n = this.list.length;
    this.list = this.list.filter((p) => p.key !== key);
    if (n !== this.list.length) this.stale = true;
  }
  update(_dt: number, _time: number, f: THREE.Vector3) {
    this.closest = 1e9;
    for (const s of this.list) this.closest = Math.min(this.closest, s.r = s.at.distanceTo(f));
    if (!this.swarm || (!this.stale && this.anchorAt === this.life.anchors)) return;
    this.stale = false; this.anchorAt = this.life.anchors;
    let i = 0;
    this.list.sort((a, b) => a.r - b.r);
    this.list.forEach((s, k) => {
      const rng = new Rng(s.seed);
      vx.copy(s.p.e); vy.copy(s.p.dir); vz.crossVectors(vx, vy); vp.copy(s.at);
      for (let q = 0; q < s.n && i < this.swarm!.max; q++, i++) {
        this.life.place(this.swarm!, i, 1);
        this.swarm!.pose.setXYZW(i, rng.gauss() * 1.7, -s.deep * rng.range(0.1, 0.42), rng.gauss() * 1.7, (k % 64) + rng.next() * 0.999);
      }
    });
    this.life.flush(this.swarm, i);
  }
  each(cb: (p: THREE.Vector3) => void) {
    for (const s of this.list) cb(s.at);
  }
}

// ---------------------------------------------------------------------------------------------

const SPLASH_VERT = /* glsl */ `
  attribute vec4 aBit, aPose; uniform float uTime, uG; varying vec3 vP; varying vec4 vS;
  void main() {
    // aPose: birth, size, seed. aBit: random numbers per drop; x below zero is the ring.
    float t = uTime - aPose.x, S = aPose.y; vS = vec4(position.xy, 0.0, 0.0); vec3 p; mat4 mv = modelViewMatrix * instanceMatrix; vec4 q;
    float T = sqrt(S) * 0.75 + 0.35;
    if (aPose.w > 0.5) {
      // Breath, not water: a column that leans, spreads and is gone.
      T = 1.1 + 0.5 * sqrt(S * 0.12); float a = aBit.x * 6.28318, v = S * (1.3 + 1.5 * aBit.y), slow = (1.0 - exp(-1.7 * t)) / 1.7;
      p = vec3(cos(a) * S * 0.22 * aBit.z * slow + 0.12 * S * t, v * slow, sin(a) * S * 0.22 * aBit.z * slow);
      q = mv * vec4(p, 1.0); q.xy += position.xy * S * (0.07 + 0.2 * min(t / T, 1.5)) * (0.5 + aBit.w);
      vS.z = 0.42 * step(0.0, aBit.x) * smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.35, 2.4, t / T));
    } else if (aBit.x < 0.0) {
      float r = S * (0.25 + 0.75 * sqrt(clamp(t / (T * 3.0), 0.0, 1.0))); q = mv * vec4(position.x * r, 0.05, position.y * r, 1.0); vS.z = 0.55 * (1.0 - smoothstep(0.3, 3.0, t / T)); vS.w = 1.0;
    } else {
      float a = aBit.x * 6.28318 + aPose.z * 9.0, up = sqrt(uG * S) * (0.5 + 1.0 * aBit.y * aBit.y), out1 = sqrt(uG * S) * 0.36 * (1.25 - aBit.y) * (0.3 + aBit.z);
      p = vec3(cos(a) * (S * 0.13 + out1 * t), up * t - 0.5 * uG * t * t, sin(a) * (S * 0.13 + out1 * t));
      float r = S * (0.05 + 0.1 * aBit.w) * (0.6 + 1.3 * min(t / T, 1.0)); q = mv * vec4(p, 1.0); q.xy += position.xy * r;
      vS.z = 0.6 * step(-0.2 * S, p.y) * (1.0 - smoothstep(0.55, 1.7, t / T));
    }
    if (t < 0.0 || t > T * 3.2) q = vec4(0.0, 0.0, 10.0, 1.0);
    vP = q.xyz; gl_Position = projectionMatrix * q;
  }`;
const FOAM_FRAG = /* glsl */ `
  varying vec3 vP; varying vec4 vS; uniform sampler2D uDetail; uniform float uTime;
  ${LIT_PARS}
  ${FX_DEPTH}
  void main() {
    float r = length(vS.xy), n = texture2D(uDetail, vS.xy * 0.19 + vP.xy * 0.003 + vS.z).r, a;
    if (vS.w < 0.5) a = smoothstep(1.0, 0.1, r + (n - 0.5) * 1.3);
    else if (vS.w < 1.5) a = smoothstep(0.25, 0.0, abs(r - 0.82) + (n - 0.5) * 0.3) + 0.55 * smoothstep(0.8, 0.0, r) * smoothstep(0.42, 0.6, n);
    else {
      // Wake: two arms and a churned middle, thinning behind.
      float b = 1.0 - vS.y, w = abs(vS.x), arm = smoothstep(0.03 + 0.16 * b, 0.0, abs(w - 0.05 - pow(b, 0.8) * 0.7 - (n - 0.5) * 0.16)), n2 = texture2D(uDetail, vec2(vS.x * 0.5, vS.y * 0.8 + uTime * 0.12)).r;
      a = (arm * smoothstep(0.32, 0.7, n2) * 0.8 + smoothstep(0.16, 0.0, w) * smoothstep(0.4, 0.62, n2)) * (1.0 - b) * (1.0 - b) * smoothstep(0.0, 0.06, b);
    }
    a *= vS.z * clearOf(-vP.z, 0.4); if (a < 0.004) discard;
    vec3 c = (sunAt(vP) * 0.24 + skyAt(vP, normalize(-uPC)) * 0.8) * 0.75;
    gl_FragColor = vec4(c * a, a);
  }`;
const WAKE_VERT = /* glsl */ `
  attribute vec4 aPose; varying vec3 vP; varying vec4 vS;
  void main() { vS = vec4(position.xy, aPose.x, 2.0); vec4 q = modelViewMatrix * instanceMatrix * vec4(position.x, 0.0, position.y, 1.0); vP = q.xyz; gl_Position = projectionMatrix * q; }`;

/** White water: thrown up by whatever comes out, and trailed by whatever stays near the top. */
export class Foam {
  private splashes: Swarm;
  private wakes: Swarm;
  private next = 0;
  private n = 0;
  private quiet = -1e9;
  constructor(private life: Life) {
    const rng = new Rng(7), pos: number[] = [], bit: number[] = [], idx: number[] = [];
    for (let i = 0; i < 46; i++) {
      const r = [i ? rng.next() : -1, rng.next(), rng.next(), rng.next()], o = i * 4;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { pos.push(x, y, 0); bit.push(...r); }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aBit', new THREE.Float32BufferAttribute(bit, 4));
    g.setIndex(idx);
    const mat = (v: string) => {
      const m = new THREE.ShaderMaterial({
        vertexShader: v, fragmentShader: FOAM_FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { ...life.body.lit, ...life.world.pipe.depthUniforms, uTime: life.time, uDetail: { value: life.world.tex.detail }, uG: { value: Math.max(3, life.body.def.gravity) } },
      });
      life.trash.push(m);
      return m;
    };
    this.splashes = life.swarm(g, mat(SPLASH_VERT), 16, null, true);
    for (let i = 0; i < 16; i++) this.splashes.pose.setXYZW(i, -1e6, 1, 0, 0);
    this.splashes.mesh.count = 16;
    this.splashes.mesh.visible = false;
    const w = new THREE.PlaneGeometry(2, 1);
    w.translate(0, 0.5, 0);
    this.wakes = life.swarm(w, mat(WAKE_VERT), 24, null, true);
  }
  /** A whale's breath, straight up. */
  plume(p: THREE.Vector3, size: number) { this.splash(p, size, 1); }
  splash(p: THREE.Vector3, size: number, kind = 0) {
    const i = this.next++ % 16;
    const a = vp.clone(), z = vz.clone(), x = vx.clone(), y = vy.clone();
    vy.copy(p).normalize();
    const [e, n] = tangents(vy);
    vx.copy(e); vz.copy(n).negate(); vp.copy(p);
    this.life.put(this.splashes, i, 1, this.life.time.value, size, (this.next * 0.37) % 1, kind);
    vp.copy(a); vz.copy(z); vx.copy(x); vy.copy(y);
    this.splashes.pose.needsUpdate = this.splashes.mesh.instanceMatrix.needsUpdate = true;
    this.quiet = Math.max(this.quiet, this.life.time.value + 4 * (Math.sqrt(size) + 1));
  }
  wake(p: THREE.Vector3, up: THREE.Vector3, t: number, k: { e: THREE.Vector3; n: THREE.Vector3; a: number; b: number }, dir: number, size: number) {
    if (this.n >= 24) return;
    const a = vp.clone(), z = vz.clone(), x = vx.clone(), y = vy.clone(), q = p.clone();
    vz.copy(k.e).multiplyScalar(-Math.sin(t) * dir * k.a).addScaledVector(k.n, Math.cos(t) * dir * k.b).normalize();
    vy.copy(up); vx.crossVectors(vy, vz);
    const L = size * 1.7;
    vp.copy(q).addScaledVector(vz, -L + size * 0.2);
    this.life.put(this.wakes, this.n, 1, 0.5, 0, 0, 0);
    // Longer than it is wide.
    const m = this.wakes.mesh.instanceMatrix.array as Float32Array, o = this.n * 16;
    for (let i = 0; i < 3; i++) { m[o + i]! *= size * 0.5; m[o + 8 + i]! *= L; }
    this.n++;
    vp.copy(a); vz.copy(z); vx.copy(x); vy.copy(y);
  }
  begin() {
    this.n = 0;
  }
  end() {
    this.life.flush(this.wakes, this.n);
    this.splashes.mesh.visible = this.life.time.value < this.quiet;
  }
}
