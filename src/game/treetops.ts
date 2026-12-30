import * as THREE from 'three';
import { clamp, saturate } from '../core/math';
import type { PlanetBody } from '../render/planet';
import type { World } from '../render/world';
import type { Audio } from './audio';
import type { Flight } from './flight';
import { SKY, SkyKnock } from './skyknock';
import { standing, type Standing, type Thing } from './solids';

/**
 * Flying low where nobody has built a city. Trees go over, stones and walls do not, and a ship that comes down on either
 * makes room for itself. Everything is in planet axes.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), c = V(), up = V(), n = V(), q0 = new THREE.Quaternion();
/** Ways to feel for a wall from the middle of a ball. */
const FEEL = [V(1, 0, 0), V(-1, 0, 0), V(0, 1, 0), V(0, -1, 0), V(0, 0, 1), V(0, 0, -1), V(0.58, 0.58, 0.58), V(-0.58, 0.58, 0.58), V(0.58, -0.58, 0.58), V(0.58, 0.58, -0.58), V(-0.58, -0.58, 0.58), V(-0.58, 0.58, -0.58), V(0.58, -0.58, -0.58), V(-0.58, -0.58, -0.58)] as const;
/** A stone lower than this is nothing to a ship. */
const LOW = 1.5;

export interface TreetopHooks {
  world: World; flight: Flight; audio: Audio;
  /** Balls that stand in for the hull: across, along, how big, against the ship's radius. */
  hull: readonly (readonly [number, number, number])[];
  /** Hull and shield there are when all is well, and what is left. */
  whole(): number; left(): number; untouchable(): boolean;
  hurt(n: number, at: V3): void;
  /** That was the end of it: `at` and `vel` in planet axes. */
  lost(what: 'rock' | 'wall' | 'beast', at: V3, vel: V3): void;
  touch: number; fatal: number;
}

export class Treetops {
  private since = 9; private owed = 0; private slow = 0; private balls: { p: V3; r: number }[];
  constructor(private h: TreetopHooks) { this.balls = h.hull.map(() => ({ p: V(), r: 0 })); }

  /** Where the hull is, with the middle of the ship at `p`. */
  private lay(B: PlanetBody, p: V3) { const f = this.h.flight, R = f.perf.radius; q0.copy(B.quat).invert().multiply(f.quat); this.h.hull.forEach(([x, z, r], i) => { const o = this.balls[i]!; o.p.set(x * R, 0, z * R).applyQuaternion(q0).add(p); o.r = r * R; }); }
  private high(B: PlanetBody, p: V3) { return p.length() - B.def.radius - B.heightAt(a.copy(p).normalize()); }

  /** After the ship has moved from `from`, under its pilot's own hand: world axes in, and the ship put right. True if that was the end of it. */
  fly(from: V3, dt: number): boolean {
    const f = this.h.flight, B = f.attached; this.since += dt;
    if (!B?.terrain || dt <= 0) return false;
    if (this.beasts(B, dt)) return true;
    if (f.clear > 400) return false;
    const R = f.perf.radius, end = B.toLocal(f.pos, V()); if (this.high(B, end) > R + 34) return false;
    const S = standing(B), start = B.toLocal(from, V()), vel = V().copy(f.vel).applyQuaternion(q0.copy(B.quat).invert()), way = end.distanceTo(start), N = clamp(Math.ceil(way / Math.max(2, R * 0.3)), 1, 14);
    const list = S.list(b.copy(start).lerp(end, 0.5), R + way / 2 + 3), step = V().copy(end).sub(start).divideScalar(N), p = start; let moved = false;
    S.mute = true;
    for (let k = 0; k < N; k++) {
      p.add(step); this.lay(B, p); up.copy(p).normalize();
      for (const o of this.balls) {
        for (const t of list) if (t.r > 0) {
          a.copy(o.p).sub(t.at); const y = a.dot(up), flat = c.copy(a).addScaledVector(up, -y).length();
          if (t.kind === 'rock' ? t.h < LOW : false) continue;
          if (y - o.r * 0.85 > t.h * (t.kind === 'tree' ? 0.95 : 0.85) || flat > o.r + (t.kind === 'tree' ? Math.max(t.r, t.h * 0.1) : t.r * (y > t.h * 0.5 ? 0.6 : 0.85))) continue;
          if (t.kind !== 'rock') { this.over(S, t, vel, o.p); moved = true; continue; }
          // Over the shoulder of it, or off its side.
          n.copy(c).divideScalar(flat || 1).addScaledVector(up, y > t.h * 0.7 ? 2.2 : 0.35).normalize();
          const deep = Math.min(o.r + t.r * 0.85 - flat, 3); if (this.bounce('rock', vel, o.p, o.r, deep, p, dt)) return this.end(S);
          step.copy(vel).multiplyScalar(dt / N); moved = true; this.lay(B, p);
        }
        // Whatever stands at a site: it is known only by asking whether a point is in it.
        if (!S.field) continue; n.set(0, 0, 0); let hits = 0;
        for (const d of FEEL) if (S.field.blocked(a.copy(o.p).addScaledVector(d, o.r * 0.9))) { n.sub(d); hits++; }
        if (!hits) continue;
        if (n.lengthSq() < 0.05) n.copy(vel).negate().addScaledVector(up, 0.4 * vel.length() + 1);
        n.normalize(); if (this.bounce('wall', vel, o.p, o.r, 0.25 + 0.1 * hits, p, dt)) return this.end(S);
        step.copy(vel).multiplyScalar(dt / N); moved = true; this.lay(B, p);
      }
    }
    S.mute = false;
    if (moved) { f.pos.copy(p).applyQuaternion(B.quat).add(B.pos); f.vel.copy(vel).applyQuaternion(B.quat); }
    return this.h.left() <= 0;
  }
  /** What was in the air already, and giants with their heads up there. True if that was the end of the ship. */
  private beasts(B: PlanetBody, dt: number): boolean {
    if (SKY.body !== B) return false; const f = this.h.flight, p = B.toLocal(f.pos, V()), vel = V().copy(f.vel).applyQuaternion(q0.copy(B.quat).invert()); this.lay(B, p); let moved = false, over = false;
    const hit = (m: { n: V3; at: V3; deep: number }, mass: number) => { moved = true; n.copy(m.n); const o = b.copy(m.at).addScaledVector(m.n, 1).clone(); if (this.bounce('beast', vel, o, 1, m.deep * mass, p, dt, 0.25 + 0.75 * mass)) over = true; };
    this.air.touch(B, this.balls, vel, f.perf.radius, dt, (m) => { if (over) return; if (m.mass > 0) { hit(m, m.mass); return; } const v = vel.length(); if (v < 4) return; f.shake = Math.max(f.shake, 0.16 + 0.2 * saturate(v / 90)); this.h.audio.rumble(3, 0.7, 'thud'); this.h.audio.beast('shriek', 0.6, 0.8); this.h.hurt(this.h.whole() * 0.008 * saturate(v / 60), m.at); });
    for (const w of SKY.blows.splice(0)) { if (over || w.v < 1.5) continue; const o = V().copy(w.n).multiplyScalar(w.v * w.heavy * 1.1); vel.add(o); moved = true; f.shake = Math.max(f.shake, saturate(0.15 + (w.v * w.heavy) / 22)); const cost = this.h.whole() * 0.35 * ((w.v * Math.sqrt(w.heavy)) / this.h.fatal) ** 2; if (cost > 0.5) this.h.hurt(cost, w.at); this.h.audio.rumble(4 + w.v * w.heavy * 0.4, 0.8, 'thud'); }
    if (moved) { f.pos.copy(p).applyQuaternion(B.quat).add(B.pos); f.vel.copy(vel).applyQuaternion(B.quat); } return over;
  }
  private air = new SkyKnock();
  private end(S: Standing) { S.mute = false; return true; }

  /** A tree. It loses, and the paint suffers. */
  private over(S: Standing, t: Thing, vel: V3, at: V3) {
    const f = this.h.flight, v = vel.length(); S.fell(t, v > 1 ? vel : b.copy(t.at).sub(at)); t.r = 0;
    const big = saturate((t.h - 4) / 14); vel.multiplyScalar(1 - 0.02 - 0.07 * big); f.shake = Math.max(f.shake, 0.18 + 0.4 * big * saturate(v / 60));
    if (this.since > 0.12) { this.since = 0; this.h.audio.crack(1, t.kind === 'crystal', clamp(t.h / 8, 0.3, 1.6)); }
    if (v > 12) this.h.hurt(this.h.whole() * (0.004 + 0.05 * big) * saturate(v / 90), at);
  }
  /** Off something that stays where it is, along `n`; or gives a little, if it is not quite `firm`. True if there is no more ship. */
  private bounce(what: 'rock' | 'wall' | 'beast', vel: V3, at: V3, r: number, deep: number, p: V3, dt: number, firm = 1): boolean {
    const f = this.h.flight, closing = Math.max(0, -vel.dot(n)) * firm, whole = this.h.whole(), slide = vel.length(), spot = b.copy(at).addScaledVector(n, -r), cost = closing > 6 ? whole * 0.5 * (closing / this.h.fatal) ** 2 : whole * dt * 0.03 * saturate(slide / 40);
    if (!this.h.untouchable() && (closing >= this.h.fatal || (closing > 6 && this.owed + cost >= this.h.left()))) { this.h.lost(what, spot.clone(), vel); return true; }
    p.addScaledVector(n, Math.min(deep, 1.2)); vel.addScaledVector(n, closing * (closing > this.h.touch ? 1.45 : 1.05) + (closing < 4 ? 0.8 : 0)); vel.multiplyScalar(Math.exp(-dt * 0.9));
    f.shake = Math.max(f.shake, clamp(0.16 + closing / 60, 0, 1)); this.owed += cost;
    if (this.since > 0.16 && (this.owed > 1.2 || closing > 6)) { this.since = 0; this.h.audio.scrape(clamp(0.3 + slide / 120, 0, 1)); if (closing > 9) this.h.audio.rumble(6 + closing * 0.5, 0.8, 'thud'); this.h.hurt(this.owed, spot); this.owed = 0; }
    return false;
  }

  /** Coming down, going up, or standing there: what was in the way no longer is. */
  settle(dt: number) {
    const f = this.h.flight, B = f.attached, m = f.mode; if (!B?.terrain || (m !== 'landing' && m !== 'takeoff' && m !== 'landed') || f.berth) return;
    if ((this.slow -= dt) > 0) return; this.slow = m === 'landed' ? 0.7 : 0.08;
    const R = f.perf.radius, p = B.toLocal(f.pos, V()); if (this.high(B, p) > R + 30) return;
    const S = standing(B), list = S.list(p, R * 1.1); if (!list.length) return; this.lay(B, p); up.copy(p).normalize(); const vel = V().copy(f.vel).applyQuaternion(q0.copy(B.quat).invert());
    for (const t of list) for (const o of this.balls) {
      a.copy(o.p).sub(t.at); const y = a.dot(up), flat = c.copy(a).addScaledVector(up, -y).length(); if (flat > o.r * 1.25 + t.r || y - o.r > t.h) continue;
      if (t.kind === 'rock') { const left = Math.max(0.25, y - o.r - 0.3); if (t.h > left) S.press(t, left); break; }
      if (m === 'landed') S.fell(t, n.copy(c).negate()); else { S.fell(t, n.copy(c).negate()); this.h.audio.crack(0.8, t.kind === 'crystal', clamp(t.h / 8, 0.3, 1.4)); if (vel.length() > 6) f.shake = Math.max(f.shake, 0.2); }
      break;
    }
  }
}
