import * as THREE from 'three';
import { clamp, damp, lerp, saturate } from '../core/math';

/**
 * How a six-wheeled car gets about on a round world. Pure sums, planet axes, metres and seconds: no drawing, no sound, no idea
 * whose it is. Ground is a height for a direction; everything else it can run into comes in from outside as pushes (`knock`),
 * bumps under the wheels and floors to stand on. Nose toward -Z, up +Y, and the origin is at its centre of mass.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** What the tyres are on: how it holds, and how hard it is to roll through. */
export interface Grip { hold: number; drag: number }
export const GRIP = {
  rock: { hold: 1.05, drag: 0.02 }, paved: { hold: 1.12, drag: 0.012 }, soil: { hold: 0.95, drag: 0.035 }, sand: { hold: 0.74, drag: 0.075 },
  snow: { hold: 0.6, drag: 0.055 }, ice: { hold: 0.36, drag: 0.008 }, slag: { hold: 0.85, drag: 0.03 },
} as const satisfies Record<string, Grip>;
export type Surface = keyof typeof GRIP;

export interface Land {
  /** Metres from the middle of the world to height 0, m/s², and the height of the water or -Infinity. */
  readonly R: number; readonly gravity: number; readonly sea: number;
  height(dir: V3): number;
}

/** What is different about a better one. All 1, or 0, on the one everybody starts with. */
export interface Tune { motor: number; tyre: number; spring: number; battery: number; jets: number; weight: number }
export const STOCK: Tune = { motor: 1, tyre: 1, spring: 1, battery: 1, jets: 1, weight: 1 };
/** What the driver asks for. `turn` is 1 to the left. */
export interface Ask { go: number; turn: number; hand: boolean; rush: boolean; jump: boolean }
export const IDLE: Ask = { go: 0, turn: 0, hand: false, rush: false, jump: false };

export const WHEEL_R = 0.48;
/** Where each wheel hangs from, and how far below that its middle can drop. */
export const MOUNTS: readonly (readonly [number, number, number])[] = [[1.12, 0.04, -1.66], [-1.12, 0.04, -1.66], [1.16, 0.04, 0.02], [-1.16, 0.04, 0.02], [1.12, 0.04, 1.68], [-1.12, 0.04, 1.68]];
export const DROP = 0.46;
const MASS = 1500, TICK = 1 / 120, HALF = V(1.05, 0.55, 2.05);
/** Metres a second flat out, and leaning on it. */
export const TOP = 30, RUSH = 1.42;
/** Corners that can touch the ground: the belly, then the cage over it. */
const HULL: readonly (readonly [number, number, number])[] = [[0.72, -0.12, -2.1], [-0.72, -0.12, -2.1], [0.8, -0.14, 0], [-0.8, -0.14, 0], [0.76, -0.08, 2.15], [-0.76, -0.08, 2.15], [0.72, 1.42, -0.35], [-0.72, 1.42, -0.35], [0.7, 1.4, 0.85], [-0.7, 1.4, 0.85], [1, 0.5, -1.7], [-1, 0.5, -1.7], [1, 0.55, 1.9], [-1, 0.55, 1.9]];

/** Ground round about, remembered on a grid, since the same few metres get asked about hundreds of times a second. */
export class Lay {
  private n = V(); private e = V(); private f = V(); private at = new Map<number, number>(); private set = false; private d = V();
  /** Rise a metre along each way, from the last `ask`. */
  private gx = 0; private gz = 0;
  constructor(readonly land: Land, readonly cell = 0.85) {}
  private lay(p: V3) {
    this.n.copy(p).normalize(); this.e.set(0, 1, 0); if (Math.abs(this.n.y) > 0.9) this.e.set(1, 0, 0);
    this.e.cross(this.n).normalize(); this.f.crossVectors(this.n, this.e); this.at.clear(); this.set = true;
  }
  /** Something has changed about the ground. */
  forget() { this.at.clear(); }
  private node(i: number, j: number) {
    const k = (i + 8192) * 16384 + j + 8192; let h = this.at.get(k);
    if (h === undefined) { h = this.land.height(this.d.copy(this.n).multiplyScalar(this.land.R).addScaledVector(this.e, i * this.cell).addScaledVector(this.f, j * this.cell).normalize()); this.at.set(k, h); }
    return h;
  }
  /** Height under `p`, and which way that bit of ground faces. */
  ask(p: V3, out?: V3): number {
    if (!this.set || this.at.size > 30000) this.lay(p);
    let w = p.dot(this.n) / this.land.R; const l = p.length();
    if (w < l / this.land.R * 0.99995) { this.lay(p); w = p.dot(this.n) / this.land.R; }
    const x = p.dot(this.e) / w / this.cell, z = p.dot(this.f) / w / this.cell, i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j;
    const a = this.node(i, j), b = this.node(i + 1, j), c = this.node(i, j + 1), d = this.node(i + 1, j + 1);
    if (out) { this.gx = lerp(b - a, d - c, v) / this.cell; this.gz = lerp(c - a, d - b, u) / this.cell; out.copy(p).divideScalar(l).addScaledVector(this.e, -this.gx).addScaledVector(this.f, -this.gz).normalize(); }
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }
}

export class Tyre {
  readonly mount: V3;
  /** Middle of the wheel below its mount, metres, and how hard it is being pushed up, against its share of the weight. */
  drop = DROP; load = 0;
  on = false;
  /** Radians steered, turned in all, and a second. */
  steer = 0; turned = 0; rate = 0;
  /** 0 to 1: how much it is sliding, and how fast the ground goes by under it. */
  slip = 0; speed = 0;
  /** Where it touches, and which way that faces. */
  readonly at = V(); readonly n = V(0, 1, 0);
  /** Something other than the ground to roll on here: height over the datum. Set from outside. */
  deck = -Infinity;
  constructor(readonly i: number, m: readonly [number, number, number]) { this.mount = V(...m); }
}
/** A stone small enough to go over. */
export interface Bump { pos: V3; r: number; h: number }

export class RoverSim {
  readonly pos = V(); readonly quat = new THREE.Quaternion(); readonly vel = V(); readonly spin = V();
  readonly wheels = MOUNTS.map((m, i) => new Tyre(i, m));
  readonly lay: Lay;
  tune: Tune = { ...STOCK };
  grip: Grip = GRIP.soil;
  bumps: Bump[] = [];
  /** Whose floor it is on, where that is not the ground. */
  deck: ((p: V3) => number) | null = null;
  /** 0 to 1, for rushing and jumping. */
  charge = 1;
  /** Whether it goes at all, 0 to 1. */
  power = 1;
  /** Seconds off the ground, seconds lying where it should not, how deep it floats. */
  air = 0; stuck = 0; wet = 0;
  asleep = false;
  /** Nobody in it, and every brake on. */
  parked = false;
  /** Whether the jets are lit: under the belly, holding it down, and turning it over. */
  jets = { lift: 0, down: 0, right: 0 };
  rushing = false;
  /** Hits taken since somebody last asked: speed, where (its own axes). */
  hits: { v: number; at: V3; n: V3 }[] = [];
  /** Forward, along the ground. */
  get speed() { return -(this.vel.dot(this.X(2, tz))); }
  private rest = 0; private calm = 0; private safe = V(); private safeQ = new THREE.Quaternion(); private left = 0; private leapt = 9; private steer = 0; private fresh = 0;

  constructor(readonly land: Land) { this.lay = new Lay(land); }

  /** Column of the turning matrix: which way its own axis points. */
  X(k: 0 | 1 | 2, out: V3) { return out.set(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0).applyQuaternion(this.quat); }
  up(out: V3) { return out.copy(this.pos).normalize(); }
  /** Height of the ground or whatever floor there is, over the datum. */
  floor(p: V3) { return this.lay.ask(p); }
  /** Metres of air under the belly. */
  get high() { return this.pos.length() - this.land.R - this.lay.ask(this.pos) - WHEEL_R - DROP * 0.7; }
  get grounded() { return this.wheels.some((w) => w.on); }
  get upright() { return this.X(1, ty).dot(this.up(tu)); }

  /** Stands it on the ground, or `over` metres above, nose along `fwd`. */
  place(p: V3, fwd: V3, over = 0) {
    this.pos.copy(p); const n = V(), h = this.lay.ask(p, n);
    if (over > 0.3) n.copy(p).normalize();
    this.pos.setLength(this.land.R + h + over + WHEEL_R + DROP * 0.72);
    const z = V().copy(fwd).addScaledVector(n, -fwd.dot(n)).normalize().negate(); if (z.lengthSq() < 0.5) z.crossVectors(n, V(1, 0, 0)).normalize();
    this.quat.setFromRotationMatrix(M.makeBasis(tx.crossVectors(n, z).normalize(), n, z.crossVectors(tx, n).normalize()));
    this.vel.set(0, 0, 0); this.spin.set(0, 0, 0); this.wake(); this.air = this.stuck = 0; this.safe.copy(this.pos); this.safeQ.copy(this.quat);
    for (const w of this.wheels) { w.drop = DROP * 0.8; w.deck = -Infinity; }
  }
  wake() { this.asleep = false; this.calm = 0; }
  /** A push at a point, as if it weighed what it does: `dv` metres a second to something in the middle of it. */
  push(at: V3, dv: V3) { this.wake(); this.vel.add(dv); this.twist(ta.copy(at).sub(this.pos).cross(tb.copy(dv).multiplyScalar(MASS))); }
  /** A turning push, newton metre seconds. */
  private twist(L: V3) {
    const q = qa.copy(this.quat).invert(); L.applyQuaternion(q);
    L.set(L.x / IX, L.y / IY, L.z / IZ).applyQuaternion(this.quat); this.spin.add(L);
  }
  /** How a point of it moves. */
  at(p: V3, out: V3) { return out.crossVectors(this.spin, tq.copy(p).sub(this.pos)).add(this.vel); }

  /** Ran into something solid at `p`, which faces `n`. Returns how fast. `heavy` is how little the other thing gives, 0 to 1. */
  knock(p: V3, n: V3, heavy = 1, bounce = 0.22): number {
    const v = -this.at(p, tc).dot(n);
    if (v <= 0) return 0;
    this.wake();
    const r = ta.copy(p).sub(this.pos), a = tb.crossVectors(r, n).applyQuaternion(qa.copy(this.quat).invert()), k = 1 / MASS + (a.x * a.x / IX + a.y * a.y / IY + a.z * a.z / IZ) * 0.55, j = ((1 + bounce) * v * heavy) / k;
    this.vel.addScaledVector(n, j / MASS); this.twist(ta.copy(p).sub(this.pos).cross(tb.copy(n).multiplyScalar(j * 0.55)));
    // Paint is lost along the way it slid.
    const t = this.at(p, tc); t.addScaledVector(n, -t.dot(n)); const s = t.length();
    if (s > 0.1) this.vel.addScaledVector(t, -Math.min(0.3 * v, s * 0.5) * heavy / s);
    if (v > 1) this.hit(v * heavy, p, n);
    return v;
  }
  private hit(v: number, p: V3, n: V3) { if (this.hits.length < 8) this.hits.push({ v, at: V().copy(p).sub(this.pos).applyQuaternion(qa.copy(this.quat).invert()), n: V().copy(n).applyQuaternion(qa) }); }

  /** Kinetic and potential, joules, for whoever wants to be sure. */
  get energy() { const w = ta.copy(this.spin).applyQuaternion(qa.copy(this.quat).invert()); return 0.5 * MASS * this.vel.lengthSq() + 0.5 * (IX * w.x * w.x + IY * w.y * w.y + IZ * w.z * w.z) + MASS * this.land.gravity * (this.pos.length() - this.land.R); }

  /** One frame, of however long. */
  step(dt: number, ask: Ask) {
    dt = Math.min(dt, 0.12);
    if (dt <= 0) return;
    const busy = ask.go || ask.turn || ask.jump || ask.hand;
    if (busy) this.wake();
    if (this.asleep) return;
    this.leapt += dt; this.fresh += dt;
    if (ask.jump && !this.held) this.leap();
    this.held = ask.jump;
    // Whatever is left over is done next time, so that it drives the same at any rate of frames.
    this.left += dt; const n = Math.floor(this.left / TICK + 1e-6); this.left -= n * TICK;
    this.deckUnder();
    for (let i = 0; i < n; i++) this.tick(TICK, ask);
    this.mind(dt, ask);
  }
  private held = false;
  private leap() {
    const on = this.wheels.filter((w) => w.on).length, cost = 0.24 / this.tune.battery;
    if ((on < 2 && !this.wet) || this.charge < cost * 0.6 || this.power < 0.05) return;
    this.charge = Math.max(0, this.charge - cost); this.rest = 1.1; this.leapt = 0;
    // Enough to clear a wall at home, and a house where things weigh less.
    const v = (4.4 + 0.12 * this.land.gravity) * this.tune.jets, u = this.up(tu); this.vel.addScaledVector(u.lerp(this.X(1, ty), 0.35).normalize(), v);
  }
  private deckUnder() {
    for (const w of this.wheels) {
      w.deck = -Infinity;
      if (!this.deck && !this.bumps.length) continue;
      const p = ta.copy(w.mount).applyQuaternion(this.quat).add(this.pos), g = this.lay.ask(p), h = p.length() - this.land.R;
      if (this.deck) { const f = this.deck(p); if (f > g + 0.015 && f < h + 0.1) w.deck = f; }
    }
  }
  /** Ground for a wheel: height, and `n` for its lie. */
  private ground(p: V3, w: Tyre | null, n: V3) {
    let h = this.lay.ask(p, n);
    if (w && w.deck > h) { n.copy(p).normalize(); return w.deck; }
    for (const b of this.bumps) { const d = p.distanceToSquared(b.pos), over = p.length() - b.pos.length(), l = d - over * over; if (l < b.r * b.r) h = Math.max(h, lerp(h, b.pos.length() - this.land.R + b.h, Math.sqrt(1 - l / (b.r * b.r)))); }
    return h;
  }

  private tick(h: number, ask: Ask) {
    const { land, tune, pos, vel, spin } = this, g = land.gravity, m = MASS * tune.weight, up = this.up(tu), Y = this.X(1, ty), Z = this.X(2, tz), X = this.X(0, tx), F = f0.copy(up).multiplyScalar(-g * m), T = t0.set(0, 0, 0);
    const live = this.power, v = -vel.dot(Z), pace = Math.abs(v), heavy = Math.max(g, 3.4);
    this.rushing = ask.rush && ask.go > 0 && this.charge > 0.01 && live > 0.05;
    if (this.rushing) { this.charge = Math.max(0, this.charge - (h / 5.5) / tune.battery); this.rest = 0.9; } else if ((this.rest -= h) < 0) this.charge = Math.min(1, this.charge + (h / 8) * (0.7 + 0.3 * tune.battery) * (live > 0 ? 1 : 0));
    // Enough lock to use what grip there is, and no more.
    const lock = clamp(Math.atan((3.3 * 10.5 * this.grip.hold * tune.tyre) / Math.max(1, v * v)) + 0.035, 0, 0.62);
    this.steer += (ask.turn * lock - this.steer) * damp(ask.turn ? 9 : 12, h);
    const share = (m * heavy) / 6, k = 25500 * tune.spring * (0.45 + 0.55 * heavy / 9.8), c = 2550 * Math.sqrt(tune.spring) * (0.55 + 0.45 * heavy / 9.8), top = TOP * (0.88 + 0.12 * tune.motor) * (this.rushing ? RUSH : 1);
    const pull = Math.max(7.2, 0.86 * g) * tune.motor * (this.rushing ? 1.65 : 1) * live;
    let on = 0;
    for (const w of this.wheels) {
      const front = w.i < 2, rear = w.i > 3, hub = p0.copy(w.mount).applyQuaternion(this.quat).add(pos), n = w.n, gh = this.ground(hub, w, n), c0 = Y.dot(n), gap = ((hub.length() - land.R - gh) * up.dot(n)) / Math.max(0.3, c0), full = DROP + WHEEL_R;
      w.steer = front ? this.steer : rear ? -this.steer * lerp(0.75, 0.2, saturate(pace / 16)) : 0;
      if (c0 < 0.3 || gap > full) { w.on = false; w.load = 0; w.slip = 0; w.drop += (DROP - w.drop) * damp(14, h); w.speed = 0; w.rate += ((ask.go * live * (this.rushing ? 90 : 62)) - w.rate) * damp(ask.go ? 4 : 0.6, h); w.turned += w.rate * h; continue; }
      const comp = full - Math.max(gap, -0.2), at = w.at.copy(hub).addScaledVector(Y, -gap), vp = this.at(at, v0), into = -vp.dot(n), stop = Math.max(0, comp - DROP * 0.82);
      const N = clamp(k * comp + c * into + stop * k * 5, 0, share * 15);
      w.on = true; w.drop = clamp(gap - WHEEL_R, -0.06, DROP); w.load = N / share; on++;
      F.addScaledVector(n, N); T.add(v1.copy(at).sub(pos).cross(v2.copy(n).multiplyScalar(N)));
      if (N <= 0) { w.slip = 0; continue; }
      const f = v3.copy(Z).negate().applyAxisAngle(Y, w.steer); f.addScaledVector(n, -f.dot(n)).normalize();
      const s = v4.crossVectors(n, f), vl = vp.dot(f), vs = vp.dot(s), hold = this.grip.hold * tune.tyre * N * (rear ? 1 : 1.04), stopF = (m / 6 / h) * 0.55;
      let fl = 0, spinning = 0, locked = false;
      const brake = this.parked || (!ask.go && !ask.hand && Math.abs(vl) < 2.2) /* holds itself on a hill */ || ask.go < 0 && vl > 1.2 || ask.go > 0 && vl < -1.2;
      if (ask.hand && !front) { fl = clamp(-vl * stopF, -hold * 0.7, hold * 0.7); locked = Math.abs(vl) > 1; }
      else if (brake) fl = clamp(-vl * stopF, -hold * 0.92, hold * 0.92);
      else if (ask.go > 0) { fl = (m / 6) * pull * ask.go * Math.max(0, 1 - Math.max(0, vl / (top * 1.16)) ** 3.2); spinning = fl > hold ? 1 - hold / fl : 0; }
      else if (ask.go < 0) { fl = -(m / 6) * pull * 0.6 * Math.max(0, 1 - Math.max(0, -vl / 9) ** 2) * live; }
      else fl = clamp(-vl * stopF, -share * (Math.abs(vl) < 0.8 ? 0.9 : 0.05), share * (Math.abs(vl) < 0.8 ? 0.9 : 0.05));
      if (!locked) fl -= vl * share * this.grip.drag * 0.35;
      // Sideways it holds up to a point, and past that point a little less, which is the fun part.
      const slow = Math.abs(vl) < 1.5 && Math.abs(vs) < 1.2, a = Math.atan2(vs, Math.abs(vl) + 1.2);
      let fs = slow ? clamp(-vs * stopF, -hold, hold) : clamp(-hold * 1.06 * Math.sin(1.45 * Math.atan(8.5 * a)), -Math.abs(vs) * stopF, Math.abs(vs) * stopF);
      if (locked) fs *= 0.34; else if (rear && ask.go > 0) fs *= 1 - 0.22 * ask.go * saturate(pace / 12) * Math.min(1, Math.abs(ask.turn));
      const all = Math.hypot(fl, fs); if (all > hold) { fl *= hold / all; fs *= hold / all; }
      w.slip = saturate(Math.max(spinning * 1.2, locked ? 1 : 0, (Math.abs(a) - 0.14) * 2.6 * saturate(pace / 4))); w.speed = vl;
      const want = locked ? 0 : vl / WHEEL_R + spinning * 22 * ask.go; w.rate += (want - w.rate) * damp(30, h); w.turned += w.rate * h;
      const J = v1.copy(f).multiplyScalar(fl).addScaledVector(s, fs); F.add(J);
      // Its weight is low, but not on the ground: pushes act part of the way up, or every corner would be its last.
      T.add(v2.copy(at).sub(pos).addScaledVector(up, 0.42).cross(J));
    }
    this.fly(h, ask, on, F, T, m, up, X, Y, Z);
    this.float(h, ask, F, T, m, up, Z);
    vel.addScaledVector(F, h / m);
    // Sums in its own axes, where its weight does not move about.
    const q = qa.copy(this.quat).invert(), w = v1.copy(spin).applyQuaternion(q), t = T.applyQuaternion(q);
    const lx = IX * w.x, ly = IY * w.y, lz = IZ * w.z; t.x -= w.y * lz - w.z * ly; t.y -= w.z * lx - w.x * lz; t.z -= w.x * ly - w.y * lx;
    w.x += (t.x / IX) * h; w.y += (t.y / IY) * h; w.z += (t.z / IZ) * h; const wl = w.length(); if (wl > 9) w.multiplyScalar(9 / wl);
    spin.copy(w).applyQuaternion(this.quat).multiplyScalar(Math.exp(-h * (on ? 1.1 : 0.35)));
    const vl = vel.length(); if (vl > 75) vel.multiplyScalar(75 / vl);
    pos.addScaledVector(vel, h);
    const a = spin.length(); if (a > 1e-6) this.quat.premultiply(qb.setFromAxisAngle(v1.copy(spin).divideScalar(a), a * h)).normalize();
    this.belly();
  }

  /** Off the ground, or wishing it were: jets, and somebody leaning about in the cab. */
  private fly(h: number, ask: Ask, on: number, F: V3, T: V3, m: number, up: V3, X: V3, Y: V3, Z: V3) {
    const J = this.jets, g = this.land.gravity, live = this.power > 0.05; J.lift = J.down = 0;
    this.air = on || this.wet ? 0 : this.air + h;
    if (this.wet) return;
    if (ask.jump && this.leapt > 0.12 && this.charge > 0.01 && live && !on) { J.lift = 1; F.addScaledVector(up, m * (Math.min(g, 6) * 0.55 + 3.2) * this.tune.jets); this.charge = Math.max(0, this.charge - (h / 2.6) / this.tune.battery); this.rest = 1; }
    // Where nothing weighs much, something has to press it on, or it spends its life in the air. Holding Space lets go.
    else if (g < 4.6 && live && !ask.jump && (on >= 2 || this.air > 0.5) && this.leapt > 0.8) { const k = (4.6 - g) * (on ? 1 : saturate(this.air - 0.5) * 0.9); J.down = k / 4.6; F.addScaledVector(on ? Y : up, -m * k); }
    if (on > 1) return;
    const turn = ask.turn, tip = ask.go, r = IY * 2.6;
    if (on) return;
    // With the handbrake in, it goes round whichever way it is asked, and that is the driver's business.
    if (ask.hand) { T.addScaledVector(Z, turn * r * 1.4).addScaledVector(X, -tip * r * 0.8); return; }
    // Otherwise it comes round to meet the ground, nose where it is pointed.
    if (this.air < 0.1) return;
    this.lay.ask(this.pos, v0); const n = v0.lerp(up, saturate(this.high / 14)).addScaledVector(Z, (tip > 0 ? 0.05 : tip < 0 ? -0.22 : 0)).normalize(), away = v1.crossVectors(Y, n);
    if (Y.dot(n) < -0.95) away.copy(Z); T.addScaledVector(away, IX * 7); T.addScaledVector(up, turn * r * 0.55); T.addScaledVector(this.spin, -IX * 3.2);
  }
  /** Water carries it, not very fast. */
  private float(h: number, ask: Ask, F: V3, T: V3, m: number, up: V3, Z: V3) {
    const sea = this.land.sea; this.wet = 0;
    if (sea === -Infinity || this.pos.length() - this.land.R > sea + 2.2) return;
    for (const w of this.wheels) {
      const p = p0.copy(w.mount).setY(-0.42).applyQuaternion(this.quat).add(this.pos), d = sea - (p.length() - this.land.R);
      if (d <= 0) continue;
      const b = saturate(d / 0.62) * 1.0 + clamp(d - 0.62, 0, 2) * 0.5, J = v1.copy(up).multiplyScalar(((m * this.land.gravity) / 6) * b * 1.55), vp = this.at(p, v2);
      J.addScaledVector(vp, -(m / 6) * 0.42 * saturate(d / 0.5)).addScaledVector(up, -vp.dot(up) * (m / 6) * 2.6);
      F.add(J); T.add(p.sub(this.pos).cross(J)); this.wet += saturate(d / 0.4) / 6;
    }
    if (this.wet < 0.3 || this.power < 0.05) return;
    const f = v0.copy(Z).negate().addScaledVector(up, Z.dot(up)).normalize();
    F.addScaledVector(f, m * ask.go * (ask.go > 0 ? 2.3 : 1.2) * (this.rushing ? 1.6 : 1) * this.wet);
    T.addScaledVector(up, ask.turn * IY * 1.5 * this.wet); this.spin.multiplyScalar(Math.exp(-h * 1.6));
    for (const w of this.wheels) if (!w.on) w.rate += (ask.go * 16 - w.rate) * damp(3, h);
  }

  /** Everything that is not a wheel. */
  private belly() {
    const L = this.land, n = v0;
    let deep = 0;
    for (const c of HULL) {
      const p = p0.set(c[0], c[1], c[2]).applyQuaternion(this.quat).add(this.pos), g = this.lay.ask(p, n), d = (g - (p.length() - L.R)) * n.dot(v1.copy(p).normalize());
      if (d <= 0) continue;
      const at = p1.copy(p), v = -this.at(at, v2).dot(n);
      deep = Math.max(deep, d);
      if (v > 0) {
        const r = v1.copy(at).sub(this.pos), a = v3.crossVectors(r, n).applyQuaternion(qa.copy(this.quat).invert()), k = 1 / MASS + a.x * a.x / IX + a.y * a.y / IY + a.z * a.z / IZ, j = (v * (v > 1.5 ? 1.16 : 1)) / k;
        const t = v4.copy(v2).addScaledVector(n, v), s = t.length(); if (s > 1e-4) t.multiplyScalar(-Math.min(j * 0.42, (s / k) * 0.5) / s);
        const J = t.addScaledVector(n, j); this.vel.addScaledVector(J, 1 / MASS); this.twist(tb.copy(r).cross(J));
        if (v > 2.4 && this.fresh > 0.08) { this.fresh = 0; this.hit(v * 0.8, at, n); }
      }
    }
    if (deep > 0) { this.lay.ask(this.pos, n); this.pos.addScaledVector(n, Math.min(deep, 0.6) * (deep > 0.25 ? 0.6 : 0.2)); }
    // Whatever happens, not into the cellar.
    const g = this.lay.ask(this.pos), y = this.pos.length() - L.R;
    if (y < g + 0.12) { this.pos.setLength(L.R + g + 0.12); const u = this.up(tu), v = this.vel.dot(u); if (v < 0) this.vel.addScaledVector(u, -v); }
  }

  /** Once a frame: going to sleep, getting back on its wheels, and never being lost for good. */
  private mind(dt: number, ask: Ask) {
    const p = this.pos, bad = !Number.isFinite(p.x + p.y + p.z + this.vel.x + this.vel.y + this.vel.z + this.quat.x + this.quat.w + this.spin.x);
    if (bad) { p.copy(this.safe); this.quat.copy(this.safeQ); this.vel.set(0, 0, 0); this.spin.set(0, 0, 0); return; }
    const n = v0; this.lay.ask(p, n);
    const lie = this.X(1, ty).dot(n), v = this.vel.length(), on = this.wheels.filter((w) => w.on).length;
    if (lie > 0.8 && on >= 5 && v < 20) { this.safe.copy(p); this.safeQ.copy(this.quat); }
    const over = lie < 0.42 && on < 4 && this.high < 2.2;
    this.stuck = over && v < 3.5 ? this.stuck + dt : over ? this.stuck : Math.max(0, this.stuck - dt * 2);
    this.jets.right = 0;
    if ((this.stuck > 0.9 || (over && ask.jump)) && !this.asleep) {
      // Jets along the low side: up a little, and round.
      this.jets.right = 1; const u = this.up(tu), ax = v1.crossVectors(ty, n), s = ax.length(); if (s < 0.15) ax.copy(this.X(2, tz)); else ax.divideScalar(s);
      this.spin.addScaledVector(v2.copy(ax).multiplyScalar(2.6).sub(this.spin), damp(7, dt)); const rise = this.vel.dot(u), want = this.high < 0.9 ? 1.5 : 0.2; this.vel.addScaledVector(u, (want - rise) * damp(9, dt));
      if (this.stuck > 7) { this.place(p.clone(), this.X(2, tz).clone().negate(), 0.4); this.stuck = 0; }
      return;
    }
    if (v < 0.12 && this.spin.length() < 0.06 && !ask.go && !ask.turn && (on >= 4 || this.wet > 0)) { if ((this.calm += dt) > 0.9 && !this.wet) { this.asleep = true; this.vel.set(0, 0, 0); this.spin.set(0, 0, 0); } } else this.calm = 0;
  }
}
/** Moments about its own axes: a box, and a bit more, since the wheels are out at the corners. */
const box = (a: number, b: number) => (MASS / 3) * (a * a + b * b) * 1.25;
const IX = box(HALF.y, HALF.z), IY = box(HALF.x, HALF.z), IZ = box(HALF.x, HALF.y) * 1.35;
const tu = V(), tx = V(), ty = V(), tz = V(), ta = V(), tb = V(), tc = V(), tq = V(), f0 = V(), t0 = V(), p0 = V(), p1 = V(), v0 = V(), v1 = V(), v2 = V(), v3 = V(), v4 = V();
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), M = new THREE.Matrix4();
