import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smoothstep } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { Pod, Whale } from '../../../render/wilds/whales-body';
import { NODES } from '../../../render/wilds/whales-skin';
import { Plankton, Ribbons, Spark, Sparks, STIRS, WAKES, type Course } from '../../../render/wilds/whales-road';
import type { WildCtx } from '../kit';
import type { Voice } from './voice';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), c0 = V(), d = V(), side = V(), top = V(), fore = V();
/** What one of them is about. `road` with the rest; `beside` the player; `play` round the ship; `breach` straight up at something; `held` on a cable; the lost one `hide`s, `follow`s and is `net`ted. */
export type Doing = 'road' | 'beside' | 'play' | 'breach' | 'held' | 'hide' | 'follow' | 'net' | 'gone';
export interface Member { w: Whale; kind: 'grown' | 'calf' | 'old'; /** Where in the herd it swims, metres along, across and up. */ along: number; across: number; high: number; doing: Doing; t: number; hz: number; seed: number; ang: number; /** For what it is doing: a place to be at, or go to. */ goal: V3; /** Metres from the ship to its skin. */ near: number; feed: number; mood: number; /** Beside the ship: how far its nose is ahead, in its lengths. */ lead: number }

/** The whales themselves, what they do, and the light they do it in. */
export class Herd {
  readonly pod: Pod; readonly road: Plankton; readonly trails: Ribbons; readonly sparks: Sparks; readonly all: Member[] = []; readonly old: Member; readonly singer: Member; readonly pup: Member; readonly mother: Member; /** The one that gets lost. */ readonly lost: Member;
  /** Metres along the road that they have got to, and how fast they are going. */ S: number; pace = 95; /** 0 to 1: running with the player. */ run = 0;
  /** 0 to 1: how well the player is riding somebody's wake. */ slip = 0; inWake = false; under = false; near = Infinity; nearest: Member; /** What the ship is carried along by. */ readonly carry = V(); /** How the ship is really moving. */ readonly going = V(); private was = V(); private first = true;
  private wakes: { p: V3; k: number; t: number }[] = Array.from({ length: WAKES }, () => ({ p: V(), k: 0, t: 99 })); private wakeAt = 0; private wakeLast = V(); private hum = 3; readonly small: boolean; /** Everybody has heard, and is glad. */ glee = 0; gleeful = 0;
  constructor(private c: WildCtx, private course: Course, private voice: Voice, known: boolean) {
    const w = c.world, tier = w.tier; this.small = tier === 'least'; this.pod = new Pod(w, 10, tier === 'least' ? 1 : tier === 'low' ? 2 : 3); this.road = new Plankton(w, course); this.trails = new Ribbons(w, 41, 26); this.sparks = new Sparks(w, tier === 'least' ? 420 : 900); const r = new Rng(c.spot.seed ^ 0x77a1);
    // They start where the player will come upon them.
    a.copy(c.here).sub(c.at); this.S = course.near(a) - 1500;
    const plan: readonly [Member['kind'], number, number, number, number, number][] = [['old', 1160, -2300, 0, -520, 0.62], ['grown', 640, 0, -330, 60, 0.12], ['grown', 560, -520, 620, -170, 0.5], ['grown', 480, 820, 420, 250, 0.86], ['grown', 420, -1250, -760, 190, 0.3], ['grown', 520, 1500, -560, -260, 0.7], ['calf', 150, 160, 90, 40, 0.05], ['calf', 118, 60, 230, -60, 0.95], ['calf', 172, -300, 260, 150, 0.42]];
    for (const [kind, long, along, across, high, hue] of plan) { const calf = kind === 'calf', q = new Whale(long * (calf || kind === 'old' ? 1 : r.range(0.93, 1.07)), calf ? 1.08 : kind === 'old' ? 1.02 : r.range(0.74, 0.84), calf ? 1.65 : kind === 'old' ? 1.05 : 1.2); q.agile = calf ? 0.72 : 0.8; q.quick = calf ? 6 : 1; q.mood.hue = hue; q.mood.garden = calf ? 0 : kind === 'old' ? 1 : r.range(0.6, 1); q.mood.scar = kind === 'old' ? 1 : r.next() < 0.4 ? 0.3 : 0; q.mood.glow = calf ? 0.9 : 0.65; q.stroke = r.range(0, TAU); this.pod.add(q); this.all.push({ w: q, kind, along, across, high, doing: 'road', t: 0, hz: calf ? 294 : kind === 'old' ? 49 : 98 * (1 + (640 - long) / 900), seed: r.int(0, 999), ang: r.range(0, TAU), goal: V(), near: Infinity, feed: r.range(6, 30), mood: 0, lead: 0.27 }); }
    [this.old, this.singer, this.mother] = [this.all[0]!, this.all[1]!, this.all[2]!]; this.pup = this.all[6]!; this.lost = this.all[8]!; this.nearest = this.singer; for (const m of this.all) this.seat(m); this.pod.school(this.small ? 260 : tier === 'low' ? 520 : 900); if (known) for (const m of this.all) m.w.mood.gold = m.kind === 'old' ? 1 : 0.35;
  }
  /** Where in space one of them ought to be. */
  slot(m: Member, ahead: number, out: V3) { const s = this.S + m.along; this.course.at(s + ahead, out).add(this.c.at); this.course.way(s + ahead, fore); side.set(0, 1, 0).cross(fore).normalize(); top.crossVectors(fore, side); return out.addScaledVector(side, m.across + 60 * Math.sin(this.c.time * 0.07 + m.seed)).addScaledVector(top, m.high + 70 * Math.sin(this.c.time * 0.09 + m.seed * 1.7)); }
  /** Puts one straight where it belongs. */
  seat(m: Member) { this.slot(m, 0, a); this.course.way(this.S + m.along, b); m.w.put(a, b); m.w.speed = this.pace; }
  set(m: Member, doing: Doing) { m.doing = doing; m.t = 0; m.w.spin = 0; m.w.hidden = doing === 'gone'; if (m.kind !== 'calf') { m.w.agile = 0.8; m.w.quick = 1; } }
  /** Out of the dark underneath and through a place, at speed. `secs` until it gets there. */
  breach(m: Member, at: V3, up: V3, secs: number, speed = 640, /** Which way its back is to be. */ back: V3 = AWAY) { m.goal.copy(at); this.set(m, 'breach'); m.w.put(a.copy(at).addScaledVector(up, -speed * secs), up, back); m.w.speed = m.w.pace = speed; m.w.quick = 4; m.w.agile = 0.5; m.w.mood.fade = 0; m.w.sing(); m.ang = secs; }

  update(dt: number) {
    const c = this.c, here = c.here, q = c.flight.quat, V0 = this.voice; if (this.first) { this.was.copy(here); this.first = false; }
    a.copy(here).sub(this.was); this.was.copy(here); if (dt > 0 && a.length() < 9000 * dt + 5) this.going.lerp(a.divideScalar(dt), damp(9, dt)); else this.going.set(0, 0, 0);
    this.run += (((this.slip > 0.55 && c.flight.throttle > 0.4) || this.gleeful > 0 ? 1 : 0) - this.run) * damp(this.slip > 0.55 ? 0.35 : 0.22, dt); this.pace = lerp(95, 330, this.run); this.S += this.pace * dt; this.gleeful = Math.max(0, this.gleeful - dt); this.glee += ((this.gleeful > 0 ? 1 : 0) - this.glee) * damp(0.7, dt); this.road.glee.value = this.glee;
    this.near = Infinity; this.under = false; let wake = false; const nose = fore.set(0, 0, -1).applyQuaternion(q).clone(), R = V(1, 0, 0).applyQuaternion(q), U = V(0, 1, 0).applyQuaternion(q);
    for (const m of this.all) {
      if (m.doing === 'gone') continue; const w = m.w, f = w.mood; m.t += dt; f.fade = Math.min(1, f.fade + dt * 1.6);
      switch (m.doing) {
        case 'road': { this.slot(m, 0, a); this.course.way(this.S + m.along, b); const off = a.sub(w.pos), lag = off.dot(b); this.slot(m, clamp(w.long * 1.5 + 500 + Math.abs(off.length()) * 0.6, 0, 9000), a); w.toward(a); w.pace = clamp(this.pace + clamp(lag * 0.06, -60, 240), 30, 900); if (lag > 9000) this.seat(m); break; }
        case 'beside': { w.quick = 2.5; w.agile = 0.6; const s = m.ang > 0 ? 1 : -1; a.copy(this.going).lengthSq() > 900 ? a.copy(this.going).normalize() : a.copy(w.dir); b.set(0, 1, 0).cross(a).normalize(); if (b.lengthSq() < 0.5) b.set(1, 0, 0); c0.copy(here).addScaledVector(b, s * -w.long * 0.36).addScaledVector(d.crossVectors(a, b), w.long * 0.13).addScaledVector(a, w.long * m.lead); const lag = d.copy(c0).sub(w.pos).dot(a); w.toward(c0.addScaledVector(a, w.long * 1.1 + 200)); w.pace = clamp(this.going.dot(a) + lag * 0.2, 40, 1500); break; }
        case 'play': case 'follow': {
          // Round and round, as near as it dares. Following, it keeps in the ship's own wake.
          m.ang += dt * (m.doing === 'play' ? 0.62 + 0.25 * Math.sin(c.time * 0.3) : 0.25); const r = w.long * (m.doing === 'play' ? 0.95 : 0.55) + 40, ahead = m.doing === 'play' ? 90 + 60 * Math.sin(m.ang * 0.63) : -w.long * 1.05 - 30; a.copy(here).addScaledVector(nose, ahead).addScaledVector(R, Math.cos(m.ang) * r).addScaledVector(U, Math.sin(m.ang) * r * 0.8 + 20); b.copy(a).sub(w.pos).multiplyScalar(0.85).add(this.going); const l = b.length(); if (l > 1) w.want.copy(b).divideScalar(l); w.pace = clamp(l, m.doing === 'play' ? 62 : 20, m.doing === 'play' ? 620 : 1150); if (m.doing === 'play') w.spin = Math.sin(c.time * 0.23 + m.seed) > 0.72 ? 2.3 : 0; break;
        }
        case 'breach': { const over = m.t - m.ang; if (over < 0.9) { if (over < 0) w.toward(m.goal); w.spin = over > -1 ? 0.5 : 0; } else { this.slot(m, 2600, a); w.toward(a); w.spin = over < 4 ? 1.1 : 0; w.pace = lerp(w.pace, 170, damp(0.4, dt)); w.agile = 0.6; if (over > 10) this.set(m, 'road'); } break; }
        case 'held': w.toward(a.copy(m.goal).addScaledVector(U, 0)); w.pace = 42; w.spin = 0; w.want.addScaledVector(b.set(Math.sin(c.time * 0.9 + m.seed), Math.cos(c.time * 0.7), Math.sin(c.time * 1.1)), 0.35).normalize(); break;
        case 'hide': w.toward(a.copy(m.goal).add(b.set(Math.sin(c.time * 0.2) * 50, Math.sin(c.time * 0.13) * 30, Math.cos(c.time * 0.2) * 50))); w.pace = 9; break;
        case 'net': w.toward(m.goal); w.pace = 26; w.spin = 1.5 * Math.sin(c.time * 1.7); break;
      }
      const g = (m.near = w.gap(here)); w.look = m.near < w.long * 3 + 600 ? here : null; f.wide += ((m.doing === 'hide' || m.doing === 'net' || m.doing === 'held' ? 1 : 0.35 + 0.4 * smoothstep(900, 100, g)) - f.wide) * damp(2, dt); m.mood = Math.max(0, m.mood - dt * 0.25);
      const lit = m.doing === 'hide' ? 0.06 : m.doing === 'net' || m.doing === 'held' ? 0.35 : (m.kind === 'calf' ? 0.9 : 0.62) + 0.35 * this.run + 0.6 * this.glee + 0.4 * m.mood; f.glow += (lit * (1 - 0.6 * f.drain) - f.glow) * damp(1.2, dt); if (m.doing !== 'held') f.drain = Math.max(0, f.drain - dt * 0.12);
      // Now and then one of them opens its mouth and has some.
      m.feed -= dt; const eats = m.kind !== 'calf' && m.doing === 'road' && m.feed < 0; if (m.feed < -9) m.feed = 22 + 25 * Math.random(); f.jaw += ((eats && m.feed > -6.5 ? 0.85 : m.doing === 'held' || m.doing === 'net' ? 0.22 + 0.16 * Math.sin(c.time * 3) : m.doing === 'breach' && m.t < m.ang + 0.4 ? 0.45 : 0) - f.jaw) * damp(eats ? 0.9 : 1.6, dt); f.puff += ((eats && m.feed < -2 ? 0.95 : 0.12 + 0.1 * Math.sin(c.time * 0.4 + m.seed) + f.pulse * 0.4) - f.puff) * damp(0.8, dt); f.tuck += ((m.doing === 'breach' && m.t < m.ang + 0.2 ? 0.85 : 0) - f.tuck) * damp(2.2, dt);
      if (eats && f.jaw > 0.4 && m.near < 5000 && Math.random() < dt * 26) { w.place(b.set(0, -46, 70), c0); a.copy(w.dir).multiplyScalar(w.long * (0.35 + 0.3 * Math.random())).add(c0).addScaledVector(w.right[0]!, (Math.random() - 0.5) * w.long * 0.35).addScaledVector(w.ups[0]!, (Math.random() - 0.5) * w.long * 0.35); this.sparks.fly(Spark.Glow, a, b.copy(w.vel), 1.5, w.size * 13, w.size * 7, 0.1, 0.75, 0.8, undefined, 0, c0.addScaledVector(w.vel, 1.2).clone()); }
      w.step(dt, c.time);
      if (g < this.near) { this.near = g; this.nearest = m; }
      if (m.kind !== 'calf' && g < w.long * 1.6) { const p = w.unplace(here, a); if (p.z > 330 && p.z < 2300 && Math.hypot(p.x, p.y) < 470 && nose.dot(w.dir) > 0.5) wake = true; if (g < w.long * 0.6 && w.under(here)) this.under = true; }
    }
    this.inWake = wake; this.slip = clamp(this.slip + (wake ? dt / 2 : -dt / 7), 0, 1);
    // Near one of them the ship is carried along, so that keeping company is no work at all.
    const n = this.nearest, k = n.doing === 'breach' || n.doing === 'play' || n.doing === 'follow' || n.doing === 'gone' ? 0 : smoothstep(1100, 260, this.near); this.carry.lerp(a.copy(n.w.vel).multiplyScalar(k), damp(1.6, dt));
    if ((this.hum -= dt) < 0) { this.hum = 5 + 7 * Math.random(); const m = this.all[Math.floor(Math.random() * this.all.length)]!, near = smoothstep(9000, 400, m.near); if (near > 0 && (m.doing === 'road' || m.doing === 'beside' || m.doing === 'play')) { if (m.kind === 'calf') V0.chirp(near, m.seed + Math.floor(c.time)); else { V0.moan(m.hz, near, m.seed + Math.floor(c.time)); if (Math.random() < 0.6) m.w.sing(); } if (m.kind !== 'calf' && Math.random() < 0.4) this.blow(m, near); } }
    V0.sea(smoothstep(6000, 300, this.near), this.slip * smoothstep(60, 400, this.going.length()));
  }
  /** A breath, out of the top of its head. */
  blow(m: Member, near = 1) { const w = m.w; w.place(a.set(0, 90, 120), b); this.voice.breath(near * 0.7); for (let i = 0; i < 34; i++) { c0.copy(w.ups[5]!).multiplyScalar(w.long * (0.22 + 0.3 * Math.random())).addScaledVector(w.right[5]!, (Math.random() - 0.5) * w.long * 0.16).addScaledVector(w.dir, (Math.random() - 0.5) * w.long * 0.12).add(w.vel); this.sparks.fly(i % 4 ? Spark.Glow : Spark.Puff, b, c0, 1.6 + Math.random(), w.size * (i % 4 ? 9 : 30), w.size * (i % 4 ? 4 : 120), 0.25, 0.85, 1, undefined, 1.1); } }
  /** Rings and drops of light where something has come up out of the dark. */
  splash(at: V3, up: V3, size: number, warm = 0, vel: V3 = ZERO) { const r = lerp(0.12, 1, warm), g = lerp(0.8, 0.66, warm), bl = lerp(1, 0.3, warm); for (let i = 0; i < 4; i++) this.sparks.fly(Spark.Ring, a.copy(at).addScaledVector(up, i * size * 0.22), b.copy(vel).addScaledVector(up, size * 0.12 * i), 1.8 + i * 0.4, size * 0.2, size * (2.1 - i * 0.32), r * 1.3, g * 1.3, bl * 1.3, up); const n = this.small ? 60 : 170; for (let i = 0; i < n; i++) { b.randomDirection().multiplyScalar(size * (0.35 + 0.9 * Math.random())).addScaledVector(up, size * 0.8 * Math.random()).add(vel); this.sparks.fly(i % 7 ? Spark.Glow : Spark.Puff, a.copy(at), b, 1.4 + 2 * Math.random(), size * (i % 7 ? 0.035 : 0.2), size * (i % 7 ? 0.012 : 0.7), r, g, bl, undefined, 0.7); } }
  /** All of them at once. */
  chorus() { this.voice.choir(smoothstep(9000, 800, this.near)); for (const m of this.all) { m.w.sing(); m.mood = 1; } }
  /** How far along a line it is to the side of one of them. */
  wall(from: V3, dir: V3, range: number) { let best = Infinity; for (const m of this.all) { const w = m.w; if (w.hidden) continue; const p = a.copy(w.at[18]!).sub(from), r = w.long * 0.62, along = p.dot(dir); if (along < -r || along > range + r || p.lengthSq() - along * along > r * r) continue; let t = Math.max(0, along - r); for (let i = 0; i < 16 && t < Math.min(best, range); i++) { const g = w.gap(b.copy(from).addScaledVector(dir, t), i > 3); if (g < 2.5) { best = t; break; } t += Math.max(g * 0.9, 3); } } return best <= range ? best : Infinity; }
  gap(p: V3) { let g = 1e9; for (const m of this.all) if (!m.w.hidden) g = Math.min(g, m.w.gap(p)); return g; }
  /** Everything to the card. Lamps for the frame may be added between `begin` and this. */
  begin(dt: number) { this.sparks.begin(dt, this.c.cam); }
  flush(dt: number) {
    const c = this.c, cam = c.cam; let s = 0; const S = this.road.stirs; for (const m of this.all) { const w = m.w; if (w.hidden) continue; const far = w.at[14]!.distanceTo(cam) > w.long + 1400; for (let i = 0; i < 4 && s < STIRS; i++) { const o = S[s++]!; if (far) { o.set(0, 1e7, 0, 1); continue; } if (i === 0) a.copy(w.pos); else if (i === 3) a.copy(w.at[NODES - 1]!); else w.tip(i === 1 ? 1 : -1, 0.7, 0.8, a); a.sub(cam); o.set(a.x, a.y, a.z, Math.max(20, w.long * (i ? 0.06 : 0.09))); } } while (s < STIRS) S[s++]!.set(0, 1e7, 0, 1);
    // The ship's own wake, written in whatever it has just flown through.
    const sp = this.going.length(), bright = (0.25 + 1.1 * this.slip) * smoothstep(30, 260, sp); if (this.wakeLast.distanceTo(c.here) > 34) { const q = this.wakes[(this.wakeAt = (this.wakeAt + 1) % WAKES)]!; q.p.copy(c.here); q.k = bright; q.t = 0; this.wakeLast.copy(c.here); } this.wakes.forEach((q, i) => { q.t += dt; const k = q.k * Math.max(0, 1 - q.t / 3.6); if (k > 0) this.road.wake[i]!.set(q.p.x - cam.x, q.p.y - cam.y, q.p.z - cam.z, k); else this.road.wake[i]!.set(0, 1e7, 0, 0); });
    this.all.forEach((m, i) => { const w = m.w; for (let k = 0; k < 4; k++) { const l = i * 4 + k; if (w.hidden) { this.trails.clear(l); continue; } if (k < 2) w.tip(k ? -1 : 1, 0.985, 0.7, a); else w.place(b.set(k === 2 ? 258 : -258, 0, 1092), a); this.trails.feed(l, a, w.long * 0.05); } }); this.trails.feed(36, c.here, 24);
    this.trails.flush(cam, (l, f, o) => { if (l >= 36) { const k = l === 36 ? bright * (1 - f) * smoothstep(0, 0.1, f) * 0.7 : 0; o.set(0.15 * k, 0.9 * k, k, 5 + 26 * f); return; } const m = this.all[l >> 2]!, e = (1 - f) * (1 - f) * smoothstep(0, 0.05, f) * (0.12 + 0.5 * this.run + 0.3 * m.w.mood.pulse + (m.doing === 'breach' ? 0.7 : 0)) * m.w.mood.fade, h = m.w.mood.hue; o.set((0.08 + 0.4 * h) * e, (0.8 - 0.4 * h) * e, e, m.w.size * (5 + 20 * f)); });
    this.road.update(c.at, cam, this.going, c.time); this.pod.flush(cam, c.time); this.sparks.flush();
  }
  dispose() { this.pod.dispose(); this.road.dispose(); this.trails.dispose(); this.sparks.dispose(); }
}
const ZERO = V(), AWAY = V(0.3, 0.1, 1);
