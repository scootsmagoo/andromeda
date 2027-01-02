import * as THREE from 'three';
import { TAU, clamp, damp, mixRgb, saturate, smoothstep, type Rgb } from '../core/math';
import { Rng } from '../core/rng';
import type { Life } from './life';
import { Species, vp, vq, vx, vy, vz, type BodyCall, type Coat, type Swarm } from './life-core';
import { FxFollow, blade, egg, smin, table, tangents, type Cell, type SdfJob } from './life-mesh';
import { JELLY_FRAG, JELLY_VERT, jellyGeometry } from './life-sky';
import { SWIM_COLOR, SWIM_VERT, swimmerJob, type SwimShape } from './life-water';
import { optics } from './undersea';

/**
 * Those who live under water and never come up: schools that open round a swimmer, flat ones that lie in the sand, wide ones that
 * fly, lamps with threads, one that goes in circles first, and one that would rather not be seen. Only looked after while somebody is
 * in the sea to meet them.
 */
type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), up = V(), t1 = V(), t2 = V(), t3 = V();
/** What the rest of the game hears about it, and tells it. Whoever is in charge of the water fills this in. */
export const deep = {
  /** Inside something with walls: look, but do not bite. */ shut: false,
  silt: (_at: V3, _n: number, _size: number) => {}, bubble: (_at: V3, _n: number, _size: number) => {}, song: (_near: number, _big: number, _seed: number) => {}, circled: (_name: string) => {},
};
const PUSH = { pars: 'uniform float uPush;' };
/** In the water, or as good as. */
const wet = (life: Life) => life.player.r - life.R < 6;
/** Near enough the water that what lives in it had better be ready. */
const coast = (life: Life) => life.player.r - life.R < 60 && life.player.speed < 120;
/** Metres anybody can see in this sea. */
const sight = (life: Life) => clamp(2.3 / Math.min(...optics(life.body.def.ocean!).beam), 18, 95);

// ---------------------------------------------------------------------------------------------

const MOST = 5;
const SCHOOL_VERT = /* glsl */ `
  attribute vec4 aPose; uniform vec4 uC[${MOST}], uD[${MOST}]; uniform vec4 uMe; uniform vec3 uBig; uniform float uTime; varying vec3 vOP, vON; varying vec4 vX;
  // uC: middle and spread. uD: heading, speed and fright. aPose: place in the school; which school, and a number of one's own.
  void rig(inout vec3 p, inout vec3 n) {
    vOP = p; vON = n; int k = int(aPose.w); float me = fract(aPose.w); vec4 C = uC[k], D = uD[k]; vX = vec4(me, 0.0, 0.0, 0.0);
    vec3 h = normalize(vec3(D.x, 0.0001, D.y)), side = vec3(h.z, 0.0, -h.x); float t = uTime + me * 40.0;
    vec3 o = aPose.xyz * C.w * (1.0 - 0.35 * D.w); o.z += sin(t * 0.21 + me * 9.0) * C.w * 0.35; o += vec3(sin(t * 0.7), sin(t * 0.53 + 2.0) * 0.6, cos(t * 0.61)) * 0.12 * C.w * uBig.z;
    vec3 at = C.xyz + side * o.x + vec3(0.0, o.y, 0.0) + h * o.z;
    vec3 f = h + vec3(sin(t * 0.9), sin(t * 0.67) * 0.4, cos(t * 0.8)) * mix(0.12, 0.75, uBig.z);
    // Nobody decides to get out of the way. There is just never anybody where you are.
    vec3 d = at - uMe.xyz; float l = max(length(d), 0.01), b = smoothstep(uMe.w, 0.0, l); at += d / l * b * uMe.w * 0.95; f = normalize(f + (d / l - f * dot(d / l, f)) * b * 2.4);
    f.y = clamp(f.y, -0.7, 0.7); f = normalize(f); vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f)), v = cross(f, r);
    float q = clamp(0.4 - p.z, 0.0, 1.0), go = 7.0 + 9.0 * D.z + 14.0 * max(D.w, b); p.x += sin(uTime * go * 0.35 + me * 50.0 + p.z * 5.0 + uTime * 5.0) * q * q * 0.17;
    p *= uBig.x * (1.0 + (me - 0.5) * uBig.y); p = at + r * p.x + v * p.y + f * p.z; n = normalize(r * n.x + v * n.y + f * n.z);
  }`;
export interface SchoolSpec { shape: SwimShape; coat: Coat; pattern: number; size: number; vary: number; /** Fish in one, and how wide it is. */ count: [number, number]; wide: number; /** 0 a school, 1 a crowd. */ loose: number; speed: number; /** Metres over the bed, or if less than nothing that much of the way up. */ over: number; /** The least water it will stand. */ least: number; most: number; often: number; glow: number; shine: number }
interface School { key: string; o: V3; e: V3; n: V3; a: number; b: number; u: number; w: number; n1: number; seed: number; bed: number; at: V3; was: V3; off: V3; fright: number; look: number; d: number }

export class Schools extends Species {
  readonly size = 85; readonly range = 125;
  private list: School[] = []; private swarm: Swarm | null = null; private stale = true; private anchorAt = -1;
  private uC = Array.from({ length: MOST }, () => new THREE.Vector4(0, -1e5, 0, 1)); private uD = Array.from({ length: MOST }, () => new THREE.Vector4(1, 0, 0, 0)); private uMe = new THREE.Vector4(0, 0, 0, 2);
  private slot: (string | null)[] = Array.from({ length: MOST }, () => null); private e = V(); private n = V(); private u = V();
  constructor(life: Life, private spec: SchoolSpec, note: string, salt: number) {
    super(life, 'school', note, 'any', salt); this.voice = 0;
    const s = spec, mat = life.skin('school', SCHOOL_VERT, `${SWIM_COLOR} skGlow = ${s.glow.toFixed(2)} * (smoothstep(0.035, 0.0, abs(vOP.y - 0.012)) * step(0.5, fract(vOP.z * 9.0)) + 1.5 * skEye);`, s.coat, 2, new THREE.Vector4(0.125 * s.shape.deep, s.pattern, 0.022, 0), { uC: { value: this.uC }, uD: { value: this.uD }, uMe: { value: this.uMe }, uBig: { value: new THREE.Vector3(s.size, s.vary, s.loose) }, uPush: { value: 1.5 } }, { ...PUSH, rough: `roughnessFactor = ${(0.55 - 0.35 * s.shine).toFixed(2)};` });
    life.grow(swimmerJob(s.shape, s.size > 0.34 ? 3.2 : 3.9, 0.006), (g) => { this.swarm = life.swarm(g, mat, MOST * s.count[1], null, false); this.stale = true; }, () => coast(life) ? this.within(this.range * 2.5 + 60, this.closest / 40 + 0.4) : Infinity);
  }
  protected spawn(c: Cell, rng: Rng) {
    const s = this.spec; if (!rng.chance(s.often)) return;
    const [e, n] = tangents(c.dir), R = this.life.R, o = c.dir.clone().multiplyScalar(R).addScaledVector(e, rng.range(-25, 25)).addScaledVector(n, rng.range(-25, 25)).normalize(), h = this.life.height(o);
    if (h > -s.least || h < -s.most) return;
    const a = rng.range(9, 26), b = rng.range(9, 26);
    this.list.push({ key: c.key, o: o.multiplyScalar(R), e, n, a, b, u: rng.range(0, TAU), w: (rng.chance(0.5) ? 1 : -1) * s.speed / ((a + b) / 2), n1: rng.int(...s.count), seed: rng.seed(), bed: h, at: V(), was: V(), off: V(), fright: 0, look: rng.next(), d: 1e9 });
  }
  protected drop(key: string) { this.list = this.list.filter((p) => p.key !== key); const i = this.slot.indexOf(key); if (i >= 0) { this.slot[i] = null; this.uC[i]!.y = -1e5; } }
  update(dt: number, time: number, f: V3) {
    const { life, spec } = this, on = wet(life) && !!this.swarm; dt = Math.min(dt, 0.1); this.closest = 1e9;
    if (!on) { if (this.swarm) this.swarm.mesh.visible = false; for (const s of this.list) this.closest = Math.min(this.closest, s.o.distanceTo(f)); return; }
    if (this.anchorAt !== life.anchors || this.stale) this.lay();
    this.swarm!.mesh.visible = true; this.swarm!.mesh.count = (this.slot.reduce((n, k, i) => (k ? i + 1 : n), 0)) * spec.count[1];
    const flat = (p: V3, w: number, out: THREE.Vector4) => { t3.copy(p).sub(life.anchorAt); out.set(t3.dot(this.e), t3.dot(this.u), t3.dot(this.n), w); };
    // The feet are at the bottom of a swimmer, and it is the middle that is in the way.
    t1.copy(f).addScaledVector(up.copy(f).normalize(), deep.shut ? 0 : 1.1); flat(t1, deep.shut ? 4.5 : 2 + Math.min(2.2, life.player.speed * 0.35), this.uMe);
    this.list.sort((a, b) => a.d - b.d);
    this.list.forEach((s, i) => {
      s.d = i < MOST + 3 || life.frame % 20 === 0 ? s.at.lengthSq() ? s.at.distanceTo(f) : s.o.distanceTo(f) : s.d; this.closest = Math.min(this.closest, s.d);
      let k = this.slot.indexOf(s.key);
      if (i >= MOST) { if (k >= 0) { this.slot[k] = null; this.uC[k]!.y = -1e5; } return; }
      if (k < 0) { k = this.slot.indexOf(null); if (k < 0) return; this.slot[k] = s.key; }
      s.fright *= Math.exp(-dt * 0.55); s.u += dt * s.w * (1 + 2.5 * s.fright);
      t2.copy(s.at).sub(t1); const l = t2.length(), near = spec.wide * 1.6 + 2;
      if (l < near && l > 0.01) { const k1 = (1 - l / near) * Math.min(1, 0.15 + life.player.speed * 0.16); s.off.addScaledVector(t2, (dt * 7 * k1) / l); s.fright = Math.max(s.fright, k1); }
      s.off.multiplyScalar(Math.exp(-dt * 0.16));
      if ((s.look -= dt) < 0) { s.look = 0.5 + (s.seed % 7) * 0.05; s.bed = life.height(vq.copy(s.at.lengthSq() ? s.at : s.o).normalize()); }
      const y = s.bed + (spec.over < 0 ? Math.max(1.5, -s.bed * -spec.over) : spec.over + spec.wide * 0.3) + Math.sin(time * 0.13 + s.seed) * 0.8;
      s.was.copy(s.at); vp.copy(s.o).addScaledVector(s.e, Math.cos(s.u) * s.a + Math.sin(s.u * 2.3) * 4).addScaledVector(s.n, Math.sin(s.u) * s.b).add(s.off);
      const h = life.R + Math.min(y, -0.7 - spec.wide * 0.35), r = s.at.length(); vp.setLength(s.was.lengthSq() ? r + clamp(h - r, -2 * dt, 2 * dt) : h); s.at.copy(vp);
      flat(s.at, spec.wide, this.uC[k]!);
      const D = this.uD[k]!; t2.copy(s.at).sub(s.was); const hx = t2.dot(this.e), hz = t2.dot(this.n), v = Math.hypot(hx, hz);
      if (dt > 0 && v > 1e-4 && v < 2) { const q = damp(2.6, dt); D.x += (hx / v - D.x) * q; D.y += (hz / v - D.y) * q; const m = Math.hypot(D.x, D.y) || 1; D.x /= m; D.y /= m; }
      D.z = s.fright; D.w = s.fright;
    });
  }
  /** Who is where in each school. Settled once; after that it is all done on the way to the screen. */
  private lay() {
    const { life, spec } = this, S = this.swarm!; this.anchorAt = life.anchors; this.stale = false; this.u.copy(life.anchorAt).normalize(); const [e] = tangents(this.u); this.e.copy(e); this.n.crossVectors(this.e, this.u).negate();
    vx.copy(this.e); vy.copy(this.u); vz.crossVectors(vx, vy); this.n.copy(vz); vp.copy(life.anchorAt);
    const rng = new Rng(91); let i = 0;
    for (let k = 0; k < MOST; k++) for (let q = 0; q < spec.count[1]; q++, i++) {
      // A lens with nobody quite at the edge of it.
      const a = rng.range(0, TAU), z = rng.range(-1, 1), r = Math.cbrt(rng.next()) * 0.85, c = Math.sqrt(1 - z * z); life.place(S, i, 1);
      S.pose.setXYZW(i, Math.cos(a) * c * r * 0.75, z * r * 0.45, Math.sin(a) * c * r * 1.15, k + rng.next() * 0.999);
    }
    life.flush(S, i);
  }
  each(cb: (p: V3) => void) { if (wet(this.life)) for (const s of this.list) if (s.d < 60 && s.at.lengthSq()) cb(s.at); }
}

// ---------------------------------------------------------------------------------------------

/** A wing with a face underneath. One across. */
function rayJob(q: number, horns: number): SdfJob {
  const prof = [[-0.3, 0.1], [-0.12, 0.6], [0.1, 1], [0.26, 0.85], [0.36, 0.3]] as const;
  return {
    sdf: (x, y, z) => {
      const ax = Math.abs(x), zc = clamp(z, -0.3, 0.36), p = table(prof, zc);
      let d = (Math.hypot(ax / (0.115 * p), (y - 0.004) / (0.055 * p)) - 1) * 0.05 * p; if (z !== zc) d = Math.hypot(Math.max(d, 0), z - zc);
      d = smin(d, blade(ax, y, z, { x0: 0.03, z0: 0.1, y0: 0, span: 0.46, c0: 0.5, c1: 0.03, sweep: 0.16, th: 0.022, droop: -0.02 }), 0.05);
      if (horns) d = smin(d, blade(z, y, ax, { x0: 0.3, z0: 0.075, y0: -0.01, span: 0.1 * horns, c0: 0.05, c1: 0.02, sweep: 0.02, th: 0.014, droop: -0.2 }), 0.02);
      return smin(d, egg(ax - 0.05, y - 0.045, z - 0.24, 0.016, 0.014, 0.02), 0.012);
    },
    min: [-0.52, -0.09, -0.36], max: [0.52, 0.1, 0.36 + 0.12 * horns], cell: [0.017 * q, 0.0125 * q, 0.017 * q],
  };
}
const RAY_VERT = /* glsl */ `
  attribute vec4 aPose; varying vec3 vOP, vON; varying vec4 vX;
  // aPose: beat, how hard, how deep in the sand, own number.
  void rig(inout vec3 p, inout vec3 n) {
    vOP = p; vON = n; vX = vec4(aPose.w, aPose.z, 0.0, 0.0); float a = abs(p.x), w = aPose.x * 6.28318 - a * 5.5 + p.z * 1.8, k = a * a * 1.7 * aPose.y;
    p.y += sin(w) * k; n = normalize(n - vec3(sign(p.x) * (cos(w) * -5.5 * k + sin(w) * 3.4 * a * aPose.y), 0.0, cos(w) * 1.8 * k) * n.y); p.y *= 1.0 - 0.5 * aPose.z;
  }`;
const RAY_COLOR = /* glsl */ `
  { ${''}
    vec3 sw = pow(abs(normalize(vON)), vec3(4.0)); sw /= sw.x + sw.y + sw.z;
    sk1 = skD(vOP * uSkin, sw); sk2 = skD(vOP * uSkin * 5.3 + 0.31, sw); sk3 = skD(vOP * uSkin * 0.27 + 0.7, sw); skEye = 0.0; skGlow = 0.0; vec3 sN = normalize(vON);
    float spot = uMark.y > 0.5 ? smoothstep(0.6, 0.68, texture2D(uDetail, vOP.xz * 2.3 + vX.x).r) : smoothstep(0.03, 0.0, abs(length(vOP.xz - vec2(0.0, 0.1)) - 0.2 - 0.04 * sk1.r)) * 0.7;
    vec3 c = mix(uCA, uCB, spot); c = mix(c, uCC, smoothstep(0.05, -0.25, sN.y)); c *= 0.7 + 0.4 * sk1.r + 0.25 * sk2.r;
    float ey = smoothstep(0.02, 0.012, length(vec2(abs(vOP.x) - 0.055, vOP.z - 0.247))) * step(0.03, vOP.y); c = mix(c, vec3(0.005), ey); skEye = ey;
    c *= 1.0 - 0.7 * step(vOP.y, 0.0) * smoothstep(0.006, 0.002, abs(fract(vOP.z * 22.0) - 0.5) * 0.045) * step(0.0, vOP.z) * step(vOP.z, 0.2) * step(abs(abs(vOP.x) - 0.06), 0.022);
    skGlow = uMark.w * spot * 0.8; diffuseColor.rgb = c;
  }`;
const raySkin = (life: Life, coat: Coat, spots: number, glow: number) => life.skin('ray', RAY_VERT, RAY_COLOR, coat, 5, new THREE.Vector4(0, spots, 0, glow), {});

interface Flat { key: string; at: V3; f: V3; size: number; ph: number; t: number; state: 'lie' | 'go' | 'settle'; sunk: number; beat: number; speed: number; hp: number; dead: number; bed: number; look: number }
/** They lie under a finger of sand with their eyes out, until somebody nearly treads on them. */
export class Flats extends Species {
  readonly size = 46; readonly range = 74; private list: Flat[] = []; private swarm: Swarm | null = null;
  constructor(life: Life, coat: Coat, spots: number, private big: number, private least: number, note: string, salt: number) {
    super(life, 'ray', note, 'any', salt); this.voice = 0; const mat = raySkin(life, coat, spots, 0);
    life.grow(rayJob(1.4, 0), (g) => { this.swarm = life.swarm(g, mat, 24, null, false); this.swarm.mesh.castShadow = false; }, () => coast(life) ? this.within(this.range * 2.5 + 60, this.closest / 30 + 0.5) : Infinity);
  }
  protected spawn(c: Cell, rng: Rng) {
    if (!rng.chance(0.5)) return; const [e, n] = tangents(c.dir), R = this.life.R;
    for (let i = 0; i < rng.int(1, 2); i++) { const d = c.dir.clone().multiplyScalar(R).addScaledVector(e, rng.range(-20, 20)).addScaledVector(n, rng.range(-20, 20)).normalize(), h = this.life.height(d); if (h > -this.least || h < -70) continue; const a = rng.range(0, TAU); this.list.push({ key: c.key, at: d.setLength(R + h), f: e.clone().multiplyScalar(Math.cos(a)).addScaledVector(n, Math.sin(a)), size: this.big * rng.range(0.75, 1.25), ph: rng.next(), t: 0, state: 'lie', sunk: 1, beat: 0, speed: 0, hp: 26, dead: -1, bed: h, look: 0 }); }
  }
  protected drop(key: string) { this.list = this.list.filter((r) => r.key !== key); }
  private bolt(r: Flat, from: V3, hard = 1) { if (r.state === 'lie') { deep.silt(r.at, 16, r.size * 0.42); deep.bubble(r.at, 5, 0.012); } r.state = 'go'; r.t = 3.5 + 2.5 * r.ph; r.speed = 4.4 * hard; t2.copy(r.at).sub(from); up.copy(r.at).normalize(); t2.addScaledVector(up, -t2.dot(up)); if (t2.lengthSq() > 0.01) r.f.copy(t2.normalize()).applyAxisAngle(up, (r.ph - 0.5) * 1.4); }
  update(dt: number, _time: number, f: V3) {
    const { life } = this, on = wet(life); dt = Math.min(dt, 0.1); let i = 0; this.closest = 1e9;
    for (const r of this.list) {
      const d = r.at.distanceTo(f); this.closest = Math.min(this.closest, d); if (!on || d > this.range) continue; up.copy(r.at).normalize();
      if (r.dead >= 0) { r.dead += dt; r.sunk = 0; r.speed *= Math.exp(-dt); }
      else if (r.state === 'lie') { if (d < 2.6 + Math.min(2.4, life.player.speed * 0.45) && !(d > 1.6 && life.player.speed < 0.5)) this.bolt(r, f); }
      else if (r.state === 'go') { r.t -= dt; r.speed += ((r.t > 0 ? 2.6 : 0.5) - r.speed) * damp(0.8, dt); if (r.t < 0 && d > 9) { r.state = 'settle'; r.t = 0; } r.f.applyAxisAngle(up, Math.sin(r.t * 1.3 + r.ph * 9) * 0.5 * dt); }
      else { r.speed *= Math.exp(-dt * 2); r.t += dt; if (r.t > 1.2 && r.t - dt <= 1.2) deep.silt(r.at, 7, r.size * 0.35); if (r.t > 2) r.state = 'lie'; if (d < 3) this.bolt(r, f); }
      if (r.state !== 'lie' || r.dead >= 0) {
        r.at.addScaledVector(r.f, r.speed * dt); if ((r.look -= dt) < 0) { r.look = 0.15; r.bed = life.height(vq.copy(r.at).normalize()); if (r.bed > -this.least) { r.f.negate(); } }
        const want = life.R + r.bed + (r.state === 'go' && r.dead < 0 ? 0.55 + 0.5 * Math.sin(r.t) : 0.04), l = r.at.length(); r.at.setLength(l + (want - l) * damp(r.state === 'go' ? 2.6 : 1.8, dt));
      }
      r.sunk += ((r.state === 'lie' && r.dead < 0 ? 1 : 0) - r.sunk) * damp(r.state === 'lie' ? 1.2 : 9, dt); r.beat = (r.beat + dt * (0.5 + r.speed * 0.42)) % 1;
      if (!this.swarm || i >= this.swarm.max || r.dead > 60) continue;
      up.copy(r.at).normalize(); r.f.addScaledVector(up, -r.f.dot(up)).normalize(); vy.copy(up); vz.copy(r.f); if (r.dead >= 0) vy.applyAxisAngle(vz, Math.PI * Math.min(1, r.dead)); vx.crossVectors(vy, vz);
      vp.copy(r.at).addScaledVector(up, r.size * (0.05 - 0.066 * r.sunk)); life.put(this.swarm, i++, r.size * smoothstep(this.range, this.range * 0.85, d), r.beat, r.dead >= 0 ? 0.03 : 0.16 + 0.8 * saturate(r.speed / 3) * (1 - r.sunk), r.sunk, r.ph);
    }
    if (this.swarm) life.flush(this.swarm, i);
  }
  bodies(cb: BodyCall) { if (wet(this.life)) for (const r of this.list) if (r.dead < 60) cb(r.at, r.f, r.size * 0.2, r.size * 0.2, (dmg, dir) => { const was = r.dead < 0; r.hp -= dmg; if (was) { if (r.hp <= 0) { r.dead = 0; r.state = 'go'; deep.silt(r.at, 8, r.size * 0.3); } else this.bolt(r, t1.copy(r.at).sub(dir), 1.5); } return { name: this.name, size: r.size * 0.3, down: was && r.dead >= 0 }; }, r); }
  // Lying down, they are only pointed out to somebody who is nearly on top of them.
  each(cb: (p: V3) => void) { if (wet(this.life)) for (const r of this.list) if (r.dead < 0 && (r.state !== 'lie' || r.at.distanceTo(this.life.player.p) < 14)) cb(r.at); }
}

interface Glide { key: string; o: V3; e: V3; n: V3; a: number; b: number; u: number; w: number; size: number; ph: number; beat: number; at: V3; f: V3; roll: number; bed: number; look: number; lure: V3; bored: number; hp: number; dead: number; fear: number; pace: number }
/** Wide, slow, and interested. They bend their way round to pass over a swimmer, once or twice, and then they have seen one. */
export class Gliders extends Species {
  readonly size = 230; readonly range = 150; private list: Glide[] = []; private swarm: Swarm | null = null;
  constructor(life: Life, coat: Coat, spots: number, glow: number, private big: number, note: string, salt: number) {
    super(life, 'glider', note, 'any', salt); this.voice = 0.1; const mat = raySkin(life, coat, spots, glow);
    life.grow(rayJob(0.85, 1), (g) => { this.swarm = life.swarm(g, mat, 10, null, false); }, () => coast(life) ? this.within(this.range * 2.5 + 60, this.closest / 60 + 0.6) : Infinity);
  }
  protected spawn(c: Cell, rng: Rng) {
    if (!rng.chance(0.62)) return; const [e, n] = tangents(c.dir), R = this.life.R, h = this.life.height(c.dir); if (h > -9) return;
    const a = rng.range(30, 80), b = rng.range(30, 80), w = (rng.chance(0.5) ? 1 : -1) * 1.9 / ((a + b) / 2), u = rng.range(0, TAU);
    for (let i = 0; i < rng.int(1, 4); i++) this.list.push({ key: c.key, o: c.dir.clone().multiplyScalar(R), e, n, a: a + i * 5, b: b + i * 4, u: u - i * 0.13 * Math.sign(w), w, size: this.big * rng.range(0.7, 1.15), ph: rng.next(), beat: rng.next(), at: V(), f: e.clone(), roll: 0, bed: h, look: 0, lure: V(), bored: 0, hp: 160, dead: -1, fear: 0, pace: 1 });
  }
  protected drop(key: string) { this.list = this.list.filter((r) => r.key !== key); }
  update(dt: number, time: number, f: V3) {
    const { life } = this, on = wet(life), R = life.R; dt = Math.min(dt, 0.1); let i = 0; this.closest = 1e9;
    for (const g of this.list) {
      const d = (g.at.lengthSq() ? g.at : g.o).distanceTo(f); this.closest = Math.min(this.closest, d); if (!on || d > this.range * 1.4) continue;
      g.fear = Math.max(0, g.fear - dt * 0.1);
      if ((g.look -= dt) < 0) { g.look = 0.4; g.bed = life.height(vq.copy(g.at.lengthSq() ? g.at : g.o).normalize()); }
      g.u += dt * g.w * (1 + 1.6 * g.fear);
      vp.copy(g.o).addScaledVector(g.e, Math.cos(g.u) * g.a).addScaledVector(g.n, Math.sin(g.u) * g.b);
      vp.setLength(R + clamp(g.bed * (0.5 + 0.22 * Math.sin(time * 0.05 + g.ph * 9)), g.bed + 1.8 + g.size * 0.25, -1.6 - g.size * 0.2));
      if (!g.at.lengthSq()) g.at.copy(vp);
      up.copy(g.at).normalize();
      // Toward the path, or toward whatever is new.
      const curious = !g.fear && g.dead < 0 && d < 34 && d > 3 && g.bored < 22; g.bored = curious ? g.bored + dt : Math.max(0, g.bored - dt * (d > 50 ? 0.3 : 0.05));
      if (curious) t1.copy(f).addScaledVector(up, 3.2 + g.size * 0.35 + 1.5 * g.ph); else { t1.copy(vp); if (t1.distanceTo(g.at) < 6) t1.addScaledVector(t2.copy(g.f), 12); }
      if (g.fear > 0.3 && d < 50) t1.copy(g.at).sub(f).setLength(20).add(g.at);
      t1.sub(g.at); if (t1.lengthSq() > 1e-3) t1.normalize(); const was = t2.copy(g.f); t1.addScaledVector(up, clamp(-t1.dot(up), -0.6, 0.6) * 0.3);
      if (g.dead < 0) g.f.lerp(t1, damp(0.55 + g.fear, dt)).normalize(); else { g.dead += dt; g.f.addScaledVector(up, -0.2 * dt).normalize(); }
      if (g.at.length() - R < g.bed + g.size * 0.18 + 0.7) g.f.addScaledVector(up, dt * 1.6).normalize(); if (g.at.length() - R > -1.3 - g.size * 0.1) g.f.addScaledVector(up, -dt * 1.6).normalize();
      const turn = vq.copy(was).cross(g.f).dot(up) / Math.max(dt, 1e-3), climb = g.f.dot(up); g.roll += (clamp(turn * 1.4, -0.8, 0.8) - g.roll) * damp(1.6, dt);
      g.pace += (((g.dead >= 0 ? 0 : 1.9 + 3 * g.fear) * (g.size / 4) ** 0.3) - g.pace) * damp(0.8, dt); g.at.addScaledVector(g.f, g.pace * dt); if (g.dead >= 0) g.at.setLength(Math.max(R + g.bed + 0.25, g.at.length() - 0.55 * dt));
      // Beat, beat, and then a long while of not.
      const lazy = 0.35 + 0.65 * smoothstep(-0.2, 0.5, Math.sin(time * 0.35 + g.ph * 20)) + g.fear + Math.max(0, climb) * 1.2; g.beat = (g.beat + (dt * 0.36 * Math.min(1.8, lazy) * (g.dead >= 0 ? 0.05 : 1)) / (g.size / 4) ** 0.5) % 1;
      if (!this.swarm || i >= this.swarm.max || g.dead > 80) continue;
      vz.copy(g.f); vy.copy(up).addScaledVector(vz, -up.dot(vz)).normalize().applyAxisAngle(vz, -g.roll + (g.dead >= 0 ? Math.PI * smoothstep(0, 4, g.dead) : 0)); vx.crossVectors(vy, vz); vp.copy(g.at);
      life.put(this.swarm, i++, g.size * smoothstep(this.range, this.range * 0.85, d), g.beat, g.dead >= 0 ? 0.1 : 0.3 + 0.45 * Math.min(1.3, lazy), 0, g.ph);
    }
    if (this.swarm) life.flush(this.swarm, i);
  }
  bodies(cb: BodyCall) { if (wet(this.life)) for (const g of this.list) if (g.at.lengthSq() && g.dead < 80) cb(g.at, g.f, g.size * 0.2, g.size * 0.17, (dmg) => { const was = g.dead < 0; g.hp -= dmg; g.fear = 1; if (was && g.hp <= 0) g.dead = 0; return { name: this.name, size: g.size * 0.25, down: was && g.dead >= 0 }; }, g); }
  each(cb: (p: V3) => void) { if (wet(this.life)) for (const g of this.list) if (g.dead < 0 && g.at.lengthSq() && g.at.distanceTo(this.life.player.p) < 80) cb(g.at); }
}

// ---------------------------------------------------------------------------------------------

/** The same family as the ones in the air, who left. These have stayed small and kept the light on. */
export class Medusae extends Species {
  readonly size = 62; readonly range = 88; private list: { key: string; o: V3; e: V3; n: V3; h: number; s: number; ph: number; rate: number; p: V3; off: V3; hp: number }[] = []; private swarm: Swarm; private sky: FxFollow; private root = new THREE.Group();
  constructor(life: Life, rng: Rng, glow: Rgb, note: string, salt: number) {
    super(life, 'medusa', note, 'any', salt); this.voice = 0; const U = life.body.view.under;
    const mat = new THREE.ShaderMaterial({
      vertexShader: JELLY_VERT, fragmentShader: `uniform vec3 uBeamC;\n${JELLY_FRAG.slice(0, JELLY_FRAG.lastIndexOf('}'))} float lost = length(vP); vec3 kh = exp(-uBeamC * lost); gl_FragColor.rgb *= kh; gl_FragColor.a *= max(kh.g, kh.b); }`, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...life.body.lit, ...life.world.pipe.depthUniforms, uBeamC: U.uBeamC, uTime: life.time, uTail: { value: rng.range(2, 4) }, uDome: { value: rng.range(0.6, 1.1) }, uGlow: { value: rng.range(0.5, 0.9) }, uTint: { value: new THREE.Color(...mixRgb([0.85, 0.88, 0.92], glow, 0.45)) }, uTint2: { value: new THREE.Color(...mixRgb(glow, [0.9, 0.9, 0.95], 0.2)) } },
    });
    life.trash.push(mat); this.swarm = life.swarm(jellyGeometry(rng, true), mat, 70, null, true);
    this.sky = new FxFollow(life.body.group); this.sky.wet = true; this.root.add(this.swarm.mesh); this.sky.add(this.root); life.world.fx.add(this.sky); life.trash.push({ dispose: () => life.world.fx.remove(this.sky) });
  }
  protected spawn(c: Cell, rng: Rng) {
    if (!rng.chance(0.42)) return; const [e, n] = tangents(c.dir), R = this.life.R, bed = this.life.height(c.dir); if (bed > -7) return;
    const top = Math.max(-40, bed + 2), big = rng.range(0.8, 1.5);
    for (let i = 0; i < rng.int(3, 13); i++) { const o = c.dir.clone().multiplyScalar(R).addScaledVector(e, rng.gauss() * 11).addScaledVector(n, rng.gauss() * 11).normalize(), s = big * rng.range(0.14, 0.5) * (rng.chance(0.08) ? 2 : 1); this.list.push({ key: c.key, o, e, n, h: rng.range(Math.min(bed + 3, -4), rng.chance(0.5) ? top * 0.4 - 2 : -3), s, ph: rng.next(), rate: rng.range(0.9, 1.4) / Math.pow(s * 2, 0.35), p: V(), off: V(), hp: 6 }); }
  }
  protected drop(key: string) { this.list = this.list.filter((p) => p.key !== key); }
  update(dt: number, time: number, f: V3) {
    let i = 0; const R = this.life.R, on = wet(this.life); this.closest = 1e9; this.root.position.copy(this.life.anchorAt); this.sky.visible = on; dt = Math.min(dt, 0.1);
    t2.copy(f).addScaledVector(up.copy(f).normalize(), 1);
    for (const j of this.list) {
      const t = time * 0.09 + j.ph * 60; vp.copy(j.o).multiplyScalar(R + Math.min(-1, j.h + Math.sin(t * 2.3) * 0.9)).addScaledVector(j.e, Math.sin(t) * 3).addScaledVector(j.n, Math.cos(t * 0.8) * 3).add(j.off);
      // They weigh nothing. The water a swimmer pushes aside has them in it.
      const near = t1.copy(vp).sub(t2).length(); if (near < 2.2 && near > 0.01) j.off.addScaledVector(t1, ((2.2 - near) * dt * 2.2) / near); j.off.multiplyScalar(Math.exp(-dt * 0.12));
      j.p.copy(vp); const d = vp.distanceTo(f), k = smoothstep(this.range, this.range * 0.75, d); this.closest = Math.min(this.closest, d);
      if (!on || k <= 0 || i >= this.swarm.max || j.hp <= 0) continue;
      vy.copy(j.o).addScaledVector(j.e, Math.cos(t) * 0.3).addScaledVector(j.n, -Math.sin(t * 0.8) * 0.3).normalize(); vx.copy(vy).cross(j.n).normalize(); vz.copy(vx).cross(vy); this.life.put(this.swarm, i++, j.s * k, j.ph, j.rate, 0, 0);
    }
    this.life.flush(this.swarm, i);
  }
  bodies(cb: BodyCall) { if (wet(this.life)) for (const j of this.list) if (j.hp > 0 && j.s > 0.2) cb(j.p, null, 0, j.s, (d) => { j.hp -= d; if (j.hp <= 0) deep.bubble(j.p, 6, 0.012); return { name: this.name, size: j.s, down: j.hp <= 0 }; }, j); }
  each(cb: (p: V3) => void) { if (wet(this.life)) for (const j of this.list) if (j.hp > 0 && j.p.distanceTo(this.life.player.p) < 40) cb(j.p); }
}

// ---------------------------------------------------------------------------------------------

type Mood = 'roam' | 'circle' | 'rush' | 'leave' | 'dead';
interface Shark { key: string; home: V3; at: V3; f: V3; size: number; ph: number; beat: number; mood: Mood; t: number; ring: number; way: number; a: number; hp: number; full: number; speed: number; tries: number; wary: number; bed: number; look: number; roll: number; bend: number; bit: boolean; told: boolean; dead: number }
/** Goes round first. Round again, closer. There is time to do something about it, and that is on purpose. */
export class Circlers extends Species {
  readonly size = 420; readonly range = 260; private list: Shark[] = []; private swarm: Swarm | null = null;
  constructor(life: Life, shape: SwimShape, coat: Coat, pattern: number, private big: number, private often: number, note: string, salt: number) {
    super(life, 'circler', note, 'any', salt); this.voice = 0;
    const mat = life.skin('circler', SWIM_VERT, SWIM_COLOR, coat, 2, new THREE.Vector4(0.09, pattern, 0.012, 0.6), { uSwim: { value: new THREE.Vector4(1, 0, 0.15, 0) }, uPush: { value: 2.4 } }, { ...PUSH });
    life.grow(swimmerJob(shape, 0.9), (g) => { this.swarm = life.swarm(g, mat, 6, null, false); }, () => coast(life) ? this.within(this.range * 2.5 + 60, this.closest / 80 + 0.4) : Infinity);
  }
  protected spawn(c: Cell, rng: Rng) {
    if (!rng.chance(this.often)) return; const h = this.life.height(c.dir); if (h > -11) return; const [e] = tangents(c.dir), at = c.dir.clone().setLength(this.life.R + Math.max(h * 0.6, -45));
    for (let i = 0; i < (rng.chance(0.25) ? 2 : 1); i++) { const s = this.big * rng.range(0.8, 1.25), hp = 45 + 30 * s; this.list.push({ key: c.key, home: at.clone(), at: at.clone().addScaledVector(e, i * 30 + 20), f: e.clone(), size: s, ph: rng.next(), beat: 0, mood: 'roam', t: 0, ring: 24, way: rng.chance(0.5) ? 1 : -1, a: 0, hp, full: hp, speed: 1.6, tries: 0, wary: rng.range(0, 20), bed: h, look: 0, roll: 0, bend: 0, bit: false, told: false, dead: 0 }); }
  }
  protected drop(key: string) { this.list = this.list.filter((r) => r.key !== key); }
  update(dt: number, time: number, f: V3) {
    const { life } = this, on = wet(life), R = life.R, me = t2.copy(f).addScaledVector(up.copy(f).normalize(), 1.05).clone(), down = R - me.length(), see = sight(life); dt = Math.min(dt, 0.1); let i = 0; this.closest = 1e9;
    for (const s of this.list) {
      const d = s.at.distanceTo(me); this.closest = Math.min(this.closest, d); if (!on || d > this.range) { if (s.mood === 'circle' || s.mood === 'rush') s.mood = 'roam'; continue; }
      up.copy(s.at).normalize(); s.t += dt; s.wary = Math.max(0, s.wary - dt);
      if ((s.look -= dt) < 0) { s.look = 0.3; s.bed = life.height(vq.copy(s.at).normalize()); }
      let want = 1.7, turn = 0.9; const game = down > 1.2 && s.wary <= 0;
      if (s.mood === 'roam') {
        s.a += dt * 0.055 * s.way; const [e, n] = tangents(up); t1.copy(s.home).addScaledVector(e, Math.cos(s.a) * 45).addScaledVector(n, Math.sin(s.a) * 45);
        if (game && d < Math.min(85, see * 1.6)) { s.mood = 'circle'; s.t = 0; s.ring = clamp(d, 13, 26); s.told = false; }
      } else if (s.mood === 'circle') {
        // A point a little further round than it is now, on a ring that gets smaller.
        s.ring = Math.max(5.5 + s.size * 0.8, s.ring - dt * (0.55 + 0.25 * s.tries)); vq.copy(s.at).sub(me); vq.addScaledVector(up, -vq.dot(up)).normalize().applyAxisAngle(up, 0.55 * s.way);
        t1.copy(me).addScaledVector(vq, s.ring).addScaledVector(up, Math.sin(time * 0.4 + s.ph * 9) * 1.8 - 0.4); want = 2.7 + 0.5 * s.tries; turn = 1.7;
        if (!s.told && d < Math.min(see * 0.9, 24)) { s.told = true; deep.circled(this.name); }
        if (!game || d > 110) { s.mood = 'roam'; s.wary = 4; } else if (s.t > 9 + 7 * s.ph - 3 * s.tries && d < s.ring + 5 && !deep.shut) { s.mood = 'rush'; s.t = 0; s.bit = false; }
      } else if (s.mood === 'rush') {
        t1.copy(me); want = s.t < 0.35 ? 1.2 : 8.2; turn = s.t < 0.35 ? 5 : 2.6;
        if (d < s.size * 0.5 + 0.55 && !s.bit) { s.bit = true; life.onMaul(9 + 3.2 * s.size, t3.copy(s.f), 5.5); deep.bubble(me, 26, 0.03); s.mood = 'leave'; s.t = 0; s.tries++; } else if (s.t > 2.8 || !game) { s.mood = 'leave'; s.t = 0; s.tries++; }
      } else if (s.mood === 'leave') {
        t1.copy(s.at).addScaledVector(s.f, 10).addScaledVector(vq.copy(s.at).sub(me).normalize(), 6); want = s.t < 1.6 ? 6 : 3; turn = 1.3; if (s.t > 4) { s.mood = s.tries > 2 || s.hp < s.full * 0.45 ? 'roam' : 'circle'; if (s.mood === 'roam') { s.wary = 45; s.tries = 0; } s.t = 0; s.ring = 20; s.way *= -1; }
      } else { s.dead += dt; want = 0; t1.copy(s.at).add(s.f); }
      const was = t3.copy(s.f); t1.sub(s.at); if (t1.lengthSq() > 1e-3) { t1.normalize(); s.f.lerp(t1, damp(turn, dt)).normalize(); }
      const h = s.at.length() - R; if (s.mood !== 'dead') { if (h < s.bed + s.size * 0.2 + 0.5) s.f.addScaledVector(up, dt * 3.5).normalize(); if (h > -s.size * 0.18 - 0.35) s.f.addScaledVector(up, -dt * 4).normalize(); s.f.addScaledVector(up, clamp(-s.f.dot(up), -1, 1) * (s.mood === 'rush' ? 0 : 0.5) * dt).normalize(); }
      const round = vq.copy(was).cross(s.f).dot(up) / Math.max(dt, 1e-3); s.roll += (clamp(round * 0.45, -0.6, 0.6) - s.roll) * damp(3, dt);
      s.speed += (want - s.speed) * damp(want > s.speed ? 2.4 : 1.1, dt); s.at.addScaledVector(s.f, s.speed * dt); if (s.mood === 'dead') s.at.setLength(Math.max(R + s.bed + s.size * 0.09, s.at.length() - 0.7 * dt));
      s.beat = (s.beat + dt * (0.35 + s.speed * 0.36) * Math.pow(3.5 / s.size, 0.5) * (s.mood === 'dead' ? 0.05 : 1)) % 1;
      if (!this.swarm || i >= this.swarm.max || s.dead > 90) continue;
      vz.copy(s.f); vy.copy(up).addScaledVector(vz, -up.dot(vz)).normalize().applyAxisAngle(vz, -s.roll + (s.mood === 'dead' ? 2.7 * smoothstep(0, 5, s.dead) : 0)); vx.crossVectors(vy, vz); vp.copy(s.at); life.put(this.swarm, i++, s.size, s.beat, 0, 0, s.ph);
    }
    if (this.swarm) life.flush(this.swarm, i);
  }
  bodies(cb: BodyCall) {
    if (wet(this.life)) for (const s of this.list) if (s.dead < 90) cb(s.at, s.f, s.size * 0.4, s.size * 0.095, (dmg) => {
      const was = s.mood !== 'dead'; s.hp -= dmg;
      if (was) { if (s.hp <= 0) { s.mood = 'dead'; s.dead = 0; deep.bubble(s.at, 14, 0.03); } else if (s.hp < s.full * 0.45 || dmg > 30) { s.mood = 'leave'; s.t = 0; s.tries = 9; } else if (s.mood === 'roam') { s.mood = 'circle'; s.wary = 0; s.t = 6; s.ring = 14; } }
      return { name: this.name, size: s.size * 0.2, down: was && s.hp <= 0 };
    }, s);
  }
  each(cb: (p: V3) => void) { if (wet(this.life)) for (const s of this.list) if (s.mood !== 'dead' && s.at.distanceTo(this.life.player.p) < 70) cb(s.at); }
  /** For scripts. */
  get all() { return this.list; }
}

// ---------------------------------------------------------------------------------------------

/** Something forty metres long that goes by just where the water stops being clear, and is not there when anybody goes to look. */
export class Shy extends Species {
  readonly size = 900; readonly range = 1; private swarm: Swarm | null = null; private at = V(); private f = V(); private on = 0; private wait: number; private t = 0; private beat = 0; private side = V(); private shift = 0; private rng: Rng;
  constructor(life: Life, rng: Rng, coat: Coat, private big: number, private odds: number, note: string, salt: number) {
    super(life, 'shy', note, 'any', salt); this.voice = 0; this.rng = rng; this.wait = 50 + 60 * rng.next();
    const shape: SwimShape = { kind: 'whale', deep: 1, fin: rng.range(0.03, 0.08), pec: rng.range(0.2, 0.34), tail: rng.range(0.14, 0.22), snout: rng.range(0.3, 0.7), lumps: 0.6 };
    const mat = life.skin('shy', SWIM_VERT, `${SWIM_COLOR} { float r = abs(vOP.y + 0.012); skGlow = smoothstep(0.012, 0.004, length(vec2(fract(vOP.z * 13.0) - 0.5, 0.0) / 13.0 + vec2(0.0, r))) * 2.6 * smoothstep(-0.46, -0.4, vOP.z) * (0.6 + 0.4 * sin(uTime * 0.8 + vOP.z * 9.0)); }`, coat, 4, new THREE.Vector4(0.09, 0, 0.007, 0.6), { uSwim: { value: new THREE.Vector4(0, 1, 0.16, 0) }, uPush: { value: 0 } }, { ...PUSH });
    life.grow(swimmerJob(shape, 0.95), (g) => { this.swarm = life.swarm(g, mat, 1, null, false); }, () => (wet(life) ? 60 : Infinity));
  }
  override roam() {}
  protected spawn() {} protected drop() {}
  update(dt: number, _time: number, f: V3) {
    const { life } = this, R = life.R, far = sight(life), S = this.swarm; if (!S) return; dt = Math.min(dt, 0.1); up.copy(f).normalize();
    const down = R - f.length();
    if (!this.on) {
      S.mesh.visible = false; if (down < 9 || life.frame < 200) return;
      if ((this.wait -= dt) > 0) return;
      const bed = life.height(up); this.wait = 25; if (bed > -32 || !this.rng.chance(this.odds)) return;
      // From one side of what they are looking at to the other.
      const w = this.rng.chance(0.5) ? 1 : -1; t1.copy(life.gaze).addScaledVector(up, -life.gaze.dot(up)); if (t1.lengthSq() < 0.01) t1.copy(tangents(up)[0]); t1.normalize(); this.side.crossVectors(t1, up).multiplyScalar(w);
      this.f.copy(this.side).multiplyScalar(-1).addScaledVector(t1, 0.12).normalize(); const reach = far * 0.62; this.at.copy(f).addScaledVector(t1, reach).addScaledVector(this.side, far * 1.15); this.at.setLength(R - clamp(down + this.rng.range(-4, 8), 7 + this.big * 0.1, -bed - this.big * 0.12)); this.on = 1; this.t = 0; this.shift = 0; deep.song(0.75, 1, this.rng.int(0, 1e6)); return;
    }
    this.t += dt; const d = this.at.distanceTo(f); this.closest = d;
    // Nearer is not something it does.
    this.shift += ((d < far * 0.42 ? 1 : 0) - this.shift) * damp(0.7, dt); if (this.shift > 0.02) this.f.addScaledVector(t1.copy(this.at).sub(f).normalize(), dt * 1.4 * this.shift).addScaledVector(up, -dt * 0.25 * this.shift).normalize();
    this.at.addScaledVector(this.f, dt * (3.4 + 9 * this.shift)); const lo = R + life.height(vq.copy(this.at).normalize()) + this.big * 0.13; if (this.at.length() < lo) this.at.setLength(lo);
    this.beat = (this.beat + dt * (0.11 + 0.25 * this.shift)) % 1;
    if (d > far * 2.1 || down < 2 || this.t > 90) { this.on = 0; this.wait = 160 + 240 * this.rng.next(); S.mesh.visible = false; return; }
    vz.copy(this.f); vy.copy(up).addScaledVector(vz, -up.dot(vz)).normalize(); vx.crossVectors(vy, vz); vp.copy(this.at); life.put(S, 0, this.big, this.beat, 0, 0, 0.3); life.flush(S, 1);
  }
  bodies(cb: BodyCall) { if (this.on) cb(this.at, this.f, this.big * 0.36, this.big * 0.09, () => { this.shift = 1; return { name: this.name, size: this.big * 0.1, down: false }; }, this); }
  each(cb: (p: V3) => void) { if (this.on) cb(this.at); }
  /** For scripts: now. */
  call() { this.wait = 0; this.odds = 1; }
}

// ---------------------------------------------------------------------------------------------

const NOTES = {
  silver: ['Two hundred of them and one opinion.', 'Moves as one. Has not yet agreed on where.', 'There is always room in the middle, until you go there.'],
  reef: ['Dressed for something. Has not said what.', 'Lives in the coral and is very clear about whose coral it is.', 'Small, bright and busy.'],
  lamp: ['Carries its own light. Attracts everybody, regrets some.', 'You are not lost. That is a fish.', 'The dark has windows, and they swim.'],
  ray: ['That was not a stone.', 'Lies very still, and believes it to be enough.', 'Two eyes in the sand, looking at your feet.'],
  glider: ['Flies. Nobody has told it about the water.', 'Comes over for a look, and goes away none the wiser.', 'As wide as a room and about as dangerous.'],
  medusa: ['A cousin of the ones upstairs. They do not write.', 'A lampshade with somewhere to be, though not soon.', 'Mostly water, in mostly water.'],
  circler: ['Goes round you first. Twice is a warning. There is no third.', 'It is not angry. It is only finding out.', 'All edge. Do not splash.'],
  shy: ['Larger than your ship. Embarrassed about it.', 'Seen eleven times, by eleven people nobody believed.', 'It saw you first, and left.'],
} as const;
/** Everybody under one particular sea. Dealt from a pack of its own, so that who lives ashore does not change. */
export function seaFolk(life: Life, rng: Rng, coat: (r: Rng) => Coat, glow: Rgb, enlist: (make: (salt: number) => Species) => void) {
  const d = life.body.def, foul = d.type === 'toxic', odd = d.type === 'exotic', bright: Rgb[] = [[0.95, 0.42, 0.06], [0.9, 0.75, 0.1], [0.1, 0.3, 0.85], [0.85, 0.12, 0.2], [0.55, 0.2, 0.7], [0.1, 0.65, 0.6]], any = (l: readonly string[]) => l[rng.int(0, l.length - 1)]!;
  const fish = (o: Partial<SwimShape> = {}): SwimShape => ({ kind: 'fish', deep: rng.range(0.8, 1.4), fin: rng.range(0.05, 0.12), pec: 0.12, tail: rng.range(0.13, 0.2), snout: rng.range(0.4, 0.6), lumps: 0, ...o });
  const grey = (c: Coat): Coat => ({ ...c, a: mixRgb(c.a, [0.05, 0.075, 0.09], 0.75), b: mixRgb(c.b, [0.02, 0.03, 0.04], 0.5), belly: mixRgb(c.belly, [0.55, 0.6, 0.62], 0.8), glow });
  if (!foul) {
    enlist((s) => new Schools(life, { shape: fish(), coat: { a: [0.2, 0.27, 0.3], b: [0.07, 0.1, 0.12], belly: [0.75, 0.8, 0.82], glow }, pattern: rng.pick([0, 0, 2]), size: rng.range(0.2, 0.42), vary: 0.35, count: [170, 230], wide: rng.range(3.4, 5), loose: 0.05, speed: 1.3, over: -0.5, least: 5, most: 300, often: 0.5, glow: 0, shine: 1 }, any(NOTES.silver), s));
    const a = rng.pick(bright), b = rng.pick(bright.filter((x) => x !== a));
    for (const [c, e] of [[a, b], [b, [0.9, 0.88, 0.8] as Rgb]] as const) enlist((s) => new Schools(life, { shape: fish({ deep: rng.range(1.4, 2.1), fin: rng.range(0.1, 0.16) }), coat: { a: odd ? mixRgb(c, glow, 0.4) : c, b: e, belly: mixRgb(c, [1, 0.95, 0.85], 0.45), glow }, pattern: rng.pick([2, 2, 1]), size: rng.range(0.12, 0.26), vary: 0.5, count: [26, 46], wide: rng.range(2.2, 3.4), loose: 0.8, speed: 0.4, over: 0.8, least: 2.6, most: 45, often: 0.85, glow: odd ? 0.4 : 0, shine: 0.4 }, any(NOTES.reef), s));
  }
  enlist((s) => new Schools(life, { shape: fish({ deep: rng.range(0.9, 1.8), snout: 0.8 }), coat: { a: [0.03, 0.03, 0.04], b: [0.05, 0.05, 0.07], belly: [0.12, 0.12, 0.14], glow }, pattern: 0, size: rng.range(0.14, 0.3), vary: 0.5, count: [50, 90], wide: rng.range(4, 7), loose: 0.5, speed: 0.6, over: -0.35, least: foul ? 8 : 26, most: 3000, often: 0.75, glow: foul ? 1.6 : 2.4, shine: 0.6 }, any(NOTES.lamp), s));
  if (!foul) { enlist((s) => new Flats(life, { ...coat(rng), a: mixRgb(d.palette.sand, [0.2, 0.17, 0.12], 0.4), b: mixRgb(d.palette.sand, odd ? glow : [0.1, 0.25, 0.45], 0.6), belly: [0.7, 0.68, 0.62], glow }, rng.chance(0.6) ? 1 : 0, rng.range(0.8, 1.7), 3, any(NOTES.ray), s)); enlist((s) => new Gliders(life, { ...grey(coat(rng)), belly: [0.8, 0.8, 0.78] }, rng.chance(0.5) ? 1 : 0, odd ? 1 : 0.15, rng.range(3, 6.5), any(NOTES.glider), s)); }
  enlist((s) => new Medusae(life, new Rng(rng.seed()), glow, any(NOTES.medusa), s));
  enlist((s) => new Circlers(life, { kind: 'shark', deep: rng.range(0.9, 1.25), fin: rng.range(0.1, 0.16), pec: rng.range(0.16, 0.24), tail: rng.range(0.16, 0.22), snout: rng.range(0.3, 0.55), lumps: 0 }, grey(coat(rng)), rng.pick([0, 0, 2]), rng.range(2.8, 4.6), foul ? 0.35 : 0.5, any(NOTES.circler), s));
  enlist((s) => new Shy(life, new Rng(rng.seed()), { ...grey(coat(rng)), a: [0.035, 0.045, 0.05], belly: [0.08, 0.1, 0.1] }, rng.range(34, 58), 0.4, any(NOTES.shy), s));
}
