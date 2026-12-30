import * as THREE from 'three';
import { damp } from '../core/math';
import type { Footing } from './footing';
import type { Folk } from './falls';
import type { Press } from './steer';

/**
 * What people do about it. A bang makes them duck first and think afterwards; then they run, along the street and not into the
 * houses, or get down where they are; and when it has been quiet for long enough they come back the way they went, to see. A gun
 * held in somebody's face puts their hands up. Friends of whoever is on the ground go and kneel by them.
 */
export type Mood = 'start' | 'run' | 'cower' | 'look' | 'back' | 'hands' | 'help';
export interface Nerve {
  mood: Mood; t: number; /** Seconds since whatever it was last happened. */ since: number;
  /** What of, and how far is far enough. */ from: THREE.Vector3; r: number;
  dir: THREE.Vector3; think: number; trail: THREE.Vector3[]; /** How much of it shows, 0 to 1. */ k: number; wait: number; /** Seconds of being in the way of something, or of going round it if less than 0; and seconds of limping. */ stuck: number; sore: number; friend: Folk | null; bang: number;
}
/** Somebody with nerves. */
export interface Nervous extends Folk { speed: number; sit?: number; plays?: boolean; slot: number; nerve?: Nerve | null }
/** Metres within which a gun is personal, and how squarely it has to be pointed. */
const FACE = 7, SQUARE = 0.972;
const V = () => new THREE.Vector3(), up = V(), a = V(), b = V(), c = V(), d = V();
const TURNS = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9];

/** Whether a gun at `p` along `dir` is in this one's face. Same axes. */
export function covered(gun: { p: THREE.Vector3; d: THREE.Vector3 } | null, at: THREE.Vector3, up: THREE.Vector3): boolean {
  if (!gun) return false;
  a.copy(at).sub(gun.p); const h = a.dot(up); if (Math.abs(h) > 2) return false;
  a.addScaledVector(up, -h); const l = a.length();
  if (l > FACE || l < 0.05) return false;
  b.copy(gun.d).addScaledVector(up, -gun.d.dot(up)).normalize();
  // Close to, a person is wider than a few degrees.
  return a.dot(b) / l > SQUARE - 0.1 * Math.max(0, 1 - l / 3);
}

export class Nerves {
  private turns = 0; private bang = 0; readonly at = V(); private r = 0; private t = 1e9;
  /** What the player is pointing, if anything, planet axes. */
  gun: { p: THREE.Vector3; d: THREE.Vector3 } | null = null;
  /** Running people fall over things. */
  onTrip: (p: Folk, vx: THREE.Vector3) => void = () => {};
  constructor(private on: Footing, private press: Press) {}
  /** How long it has been quiet. */
  get quiet() { return this.t; }
  scare(p: THREE.Vector3, r: number) { this.at.copy(p); this.r = Math.min(r, 150); this.t = 0; this.bang++; }
  tick(dt: number) { this.t += dt; }

  private give(p: Nervous, mood: Mood, from: THREE.Vector3, r: number): Nerve {
    const n = (p.nerve ??= { mood, t: 0, since: 0, from: V(), r, dir: V(), think: 0, trail: [], k: 0, wait: 0, stuck: 0, sore: 0, friend: null, bang: this.bang });
    n.mood = mood; n.t = n.since = 0; n.from.copy(from); n.r = r; n.bang = this.bang;
    return n;
  }
  /** Sends somebody to a friend who is down. */
  help(p: Nervous, friend: Folk) { const n = this.give(p, 'help', friend.p, 0); n.friend = friend; n.think = 0; }

  /** Knocked down, and getting up somewhere else: they walk back to where they were by themselves, not in a hurry. */
  fallen(p: Nervous, home: THREE.Vector3) { const n = this.give(p, 'look', home, 0); n.since = 99; n.sore = 9; if (!n.trail.length) n.trail.push(home.clone()); }

  private face(p: Nervous, to: THREE.Vector3, dt: number, rate: number) {
    c.copy(to).addScaledVector(up, -to.dot(up));
    if (c.lengthSq() < 1e-6) return;
    const off = Math.atan2(d.copy(p.face).cross(c.normalize()).dot(up), p.face.dot(c));
    p.face.applyAxisAngle(up, off * damp(rate, dt)).addScaledVector(up, -p.face.dot(up)).normalize();
  }
  /** One step along `dir`, round whoever is there and not through the wall. */
  private go(p: Nervous, dir: THREE.Vector3, want: number, dt: number, near: boolean) {
    const n = p.nerve!;
    // Round whatever it is: first one way, and if that is no better, the other.
    if (n.stuck < 0) { n.stuck = Math.min(0, n.stuck + dt); dir.applyAxisAngle(up, ((p.seed + Math.floor(n.t / 3)) & 1 ? 1.35 : -1.35)); }
    was.copy(p.p);
    p.speed += (want - p.speed) * damp(4, dt);
    if (near) { const k = this.press.dodge(p.slot, dir, d.copy(dir).cross(up), p.speed); if (k) dir.addScaledVector(d, k * 0.6).normalize(); }
    p.p.addScaledVector(dir, p.speed * dt);
    if (near) { this.press.part(p.slot, p.p, 1.5 * dt); this.on.collide(p.p, 0.32); if (was.distanceToSquared(p.p) < (p.speed * dt * 0.45) ** 2) { if ((n.stuck += dt) > 0.35) n.stuck = -0.9; } else if (n.stuck > 0) n.stuck = 0; }
    else if ((this.turns++ & 3) === 0) this.on.collide(p.p, 0.32);
    const l = n.trail[n.trail.length - 1];
    if (n.mood !== 'back' && n.trail.length < 60 && (!l || l.distanceToSquared(p.p) > 4)) n.trail.push(p.p.clone());
    this.face(p, dir, dt, 9);
  }
  private settle(p: Nervous) { const h = this.on.floor(p.p); if (h > -Infinity) this.on.setHeight(p.p, h); }
  /** The way out: away from it, but down the street rather than into the houses. */
  private choose(p: Nervous, n: Nerve) {
    a.copy(p.p).sub(n.from); a.addScaledVector(up, -a.dot(up)); if (a.lengthSq() < 0.01) a.copy(p.face); a.normalize();
    let best = -9;
    for (const turn of TURNS) {
      b.copy(a).applyAxisAngle(up, turn + ((p.seed % 13) / 13 - 0.5) * 0.4);
      let free = 0;
      for (const l of [1.3, 3, 5.5]) { c.copy(p.p).addScaledVector(b, l); d.copy(c); this.on.collide(d, 0.35); if (d.distanceToSquared(c) > 0.02) break; free++; }
      const score = Math.cos(turn) * 1.1 + free * 0.75 + (n.dir.lengthSq() > 0 ? n.dir.dot(b) * 0.55 : 0);
      if (score > best) { best = score; up2.copy(b); }
    }
    n.dir.copy(up2);
  }

  /** `near` is whether anybody could see. True if their nerves have them, and nothing else should. `home`: they go back to where they were, and are done when they are there. */
  step(p: Nervous, dt: number, turn: number, near: boolean, home: boolean): boolean {
    let n = p.nerve ?? null;
    // Most of the time, most people are fine.
    if (!n && this.t > 0.5 && !(near && this.gun)) return false;
    if (p.hit && p.hit.stage !== 'back') { if (n && n.mood === 'help') p.nerve = null; return !!n; }
    this.on.up(p.p, up);
    const small = p.scale < 0.8, still = !!p.sit || !!p.plays;
    if (this.t < 0.5 && (!n || n.bang !== this.bang) && p.p.distanceToSquared(this.at) < this.r * this.r) {
      if (n && (n.mood === 'run' || n.mood === 'cower')) { n.since = 0; n.from.copy(this.at); n.bang = this.bang; n.think = 0; }
      else { const w = p.p.distanceTo(this.at); n = this.give(p, 'start', this.at, this.r); n.wait = w / 340 + ((p.seed >>> 3) % 23) * 0.012; }
    }
    if (near && !still && covered(this.gun, p.p, up) && (!n || n.mood === 'look' || n.mood === 'hands' || n.mood === 'help' || n.mood === 'back')) {
      if (small) { n = this.give(p, 'run', this.gun!.p, 24); } else if (n?.mood === 'hands') { n.since = 0; n.from.copy(this.gun!.p); } else n = this.give(p, 'hands', this.gun!.p, 26);
    }
    if (!n) return false;
    n.t += dt; n.since += dt; if (n.sore > 0) n.sore -= dt;
    if ((turn + p.slot) % (near ? 5 : 20) === 0) this.settle(p);
    const show = (to: number, rate = 9) => { n!.k += (to - n!.k) * damp(rate, dt); };
    const away = a.copy(p.p).sub(n.from).addScaledVector(up, -c.copy(p.p).sub(n.from).dot(up)).length();
    switch (n.mood) {
      case 'start': {
        if (n.t < n.wait) return n.trail.length > 0;
        show(1, 16); p.speed *= Math.exp(-dt * 7);
        if (n.t < n.wait + 0.42 + (p.seed % 5) * 0.06) return true;
        if (still) { n.mood = 'cower'; n.t = 0; return true; }
        n.mood = !small && (p.seed % 100 < (away < 7 ? 42 : 14)) ? 'cower' : 'run'; n.t = n.think = 0;
        return true;
      }
      case 'run': {
        if ((n.think -= dt) <= 0) { n.think = near ? 0.35 + (p.seed % 7) * 0.03 : 1.1; this.choose(p, n); }
        show(n.since < 1.6 ? 0.8 : 0.15, 4);
        this.go(p, b.copy(n.dir), 3.9 + (p.seed % 5) * 0.35, dt, near);
        if (near && !small && n.t > 0.7 && Math.random() < dt * 0.022) { this.onTrip(p, n.dir); return true; }
        if (away > n.r * (0.75 + (p.seed % 11) * 0.03) || n.since > 11) { n.mood = 'look'; n.t = 0; }
        return true;
      }
      case 'cower': {
        show(1, 7); p.speed *= Math.exp(-dt * 8);
        this.face(p, a.copy(p.p).sub(n.from), dt, 5);
        if (n.since > 6 + (p.seed % 9)) { n.mood = still ? 'back' : away < 12 && this.gun ? 'run' : 'look'; n.t = n.think = 0; if (n.mood === 'run') n.since = 4; }
        return true;
      }
      case 'look': {
        // Nobody goes home before they have had a good look.
        show(0, 3); p.speed *= Math.exp(-dt * 4);
        this.face(p, a.copy(n.from).sub(p.p), dt, 4);
        if (n.since > 16 + (p.seed % 13)) { n.mood = 'back'; n.t = 0; }
        return true;
      }
      case 'back': {
        show(0, 4);
        if (still) { if (n.t > 1) p.nerve = null; return true; }
        if (!home) { p.nerve = null; return false; }
        const to = n.trail[n.trail.length - 1];
        if (!to) { p.speed = 0; p.nerve = null; return false; }
        b.copy(to).sub(p.p); b.addScaledVector(up, -b.dot(up));
        const l = b.length();
        if (l < 0.35 || (n.t > 25 && !near)) { if (n.trail.length === 1) p.p.copy(to); n.trail.pop(); return true; }
        this.go(p, b.divideScalar(l), Math.min(n.sore > 0 ? 0.95 : 1.2, l * 2 + 0.2), dt, near);
        // Somebody has put something down where they used to walk.
        if (n.t > 45) { p.p.copy(n.trail[0]!); n.trail.length = 1; }
        return true;
      }
      case 'hands': {
        show(1, 10); p.speed *= Math.exp(-dt * 8);
        this.face(p, a.copy(n.from).sub(p.p), dt, 7);
        if (n.since < 1.3) return true;
        // It has gone somewhere else. So have they.
        n.mood = 'run'; n.since = 5; n.r = 26; n.think = 0; n.t = 0;
        return true;
      }
      case 'help': {
        const f = n.friend!, h = f.hit;
        if (!h || h.stage === 'back' || h.gone || n.t > (h.dead ? 16 : 40)) { n.mood = 'back'; n.t = 0; return true; }
        b.copy(h.pos).sub(p.p); b.addScaledVector(up, -b.dot(up));
        const l = b.length();
        if (!n.trail.length) n.trail.push(p.p.clone());
        if (l > 0.95 && n.t < 12) { show(0); this.go(p, b.divideScalar(l), Math.min(3.2, l * 1.6), dt, near); return true; }
        p.speed *= Math.exp(-dt * 9); this.face(p, b, dt, 6); show(h.stage === 'rise' ? 0 : 1, 4);
        return true;
      }
    }
  }
}
const up2 = V(), was = V();

/** What it looks like, laid out as in `Walkers.act`, at `o`. */
export function gesture(n: Nerve, seed: number, sat: boolean, time: number, A: Float32Array, o: number) {
  const k = n.k;
  if (n.sore > 0 && n.mood === 'back') { const w = Math.sin(time * 5.2), q = Math.min(1, n.sore * 0.4); A[o] = 0.24; A[o + 1] = 0.98; A[o + 2] = 0.12; A[o + 3] = 0.8 * q; A[o + 8] = q * (0.07 + 0.07 * Math.max(0, w)); A[o + 9] = q * (0.1 + 0.07 * w); A[o + 10] = q * 0.12 * w; return; }
  if (k < 0.02) return;
  const shake = Math.sin(time * 23 + seed) * 0.012, hands = (x: number, y: number, z: number, w: number, dx = 0) => { A[o] = x + dx; A[o + 1] = y + shake; A[o + 2] = z; A[o + 3] = w; A[o + 4] = -x + dx; A[o + 5] = y - shake; A[o + 6] = z; A[o + 7] = w; }, low = sat ? 0.38 : 0;
  if (n.mood === 'hands') { hands(0.34, 1.68 - low, -0.16, k); return; }
  if (n.mood === 'help') { hands(0.14, 0.42, -0.52, k * 0.9); A[o + 8] = 0.97 * k; A[o + 9] = 0.42 * k; return; }
  // Down, away from it, with something over the head that would not stop anything.
  hands(0.15, 1.55 - low, -0.1, k * (n.mood === 'run' ? 0.7 : 1), n.mood === 'start' ? (seed & 1 ? 0.06 : -0.06) : 0);
  if (sat) { A[o + 9] = 0.5 * k; return; }
  if (n.mood === 'run') { A[o + 9] = 0.22 * k; return; }
  A[o + 8] = (n.mood === 'start' ? 0.45 + (seed % 4) * 0.09 : 0.96) * k; A[o + 9] = 0.34 * k; A[o + 10] = n.mood === 'start' ? (seed & 1 ? 0.3 : -0.3) * k : 0;
}
