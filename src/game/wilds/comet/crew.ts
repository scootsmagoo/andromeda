import * as THREE from 'three';
import { TAU, clamp, damp, smoothstep } from '../../../core/math';
import { START, bend, half, midRidge, ridgeZ, slope, wave } from '../../../render/wilds/comet-shape';
import type { Pose } from '../../../render/wilds/comet-riders';
import { GRAN, WHO, type Line } from './words';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type Mode = 'wait' | 'ride' | 'head' | 'slide' | 'own';
interface One { p: V3; v: V3; q: THREE.Quaternion; air: boolean; airT: number; turn: number; axis: number; side: number; next: number; mood: number }
/** How fast each of them is, against the others; what each of them does up the tail left alone, metres a second; and how much they like to be upside down. */
const PACE = [1.0, 0.93, 1.05] as const, CRUISE = [1690, 1560, 1800] as const, FLIP = [0.45, 0.25, 0.95] as const;

/** The three who follow it about. They ride the same water by the same rules, only a little too close, because it is better company. The comet’s own axes. */
export class Crew {
  readonly all: One[] = [0, 1, 2].map((i) => ({ p: V(START + i * 90, 0, 0), v: V(), q: new THREE.Quaternion(), air: false, airT: 0, turn: 0, axis: 0, side: (i - 1) * 150, next: 2 + i, mood: i * 2 })); mode: Mode = 'wait'; readonly poses: Pose[] = this.all.map(() => ({ p: V(), q: new THREE.Quaternion(), heat: 0, on: true })); private queue: Line[] = []; private wait = 0; /** Which ridge they are on. */ lane = 0;
  constructor(private shout: (who: string, line: string) => void) {}
  /** Says all of it, one after another, once whatever is being said has been said. */
  say(l: readonly Line[], now = false) { if (now) { this.queue.length = 0; this.wait = Math.min(this.wait, 0.3); } this.queue.push(...l); }
  one(who: 0 | 1 | 2 | 3, line: string) { if (this.queue.length < 2) this.queue.push([who, line]); }
  get quiet() { return !this.queue.length && this.wait <= 0; }
  talk(dt: number) { if ((this.wait -= dt) > 0 || !this.queue.length) return; const [w, l] = this.queue.shift()!; this.shout(w === 3 ? GRAN : WHO[w], l); this.wait = 1.5 + l.length * 0.045; }
  /** Lines them up on the water. `dir`: −1 up the tail, 1 down it. */
  line(x: number, lane: number, t: number, big: number, dir: number, mode: Mode, lead = 130) { this.mode = mode; this.lane = lane; this.all.forEach((o, i) => { o.p.x = x + dir * (lead + i * 90); o.p.z = ridgeZ(o.p.x, lane, t) + o.side; o.p.y = wave(o.p.x, o.p.z, t, big) + 14; o.v.set(dir * 700, 0, 0); o.air = false; o.next = 1.5 + i * 1.3; o.q.setFromRotationMatrix(m4.makeBasis(a.set(0, 0, dir), b.set(0, 1, 0), c.set(-dir, 0, 0))); }); }
  /** `me`: the player, `speed`: how fast; `going`: they are on the water. */
  step(dt: number, t: number, big: number, me: V3, speed: number, going: boolean, lane: number, tricks: (i: number) => void) {
    const dir = this.mode === 'slide' ? 1 : -1; if (this.mode === 'own') return;
    if (this.mode === 'head') { this.all.forEach((o, i) => { if (i === 1) return; const w = t * (0.05 + 0.015 * i) + i * 2.6, R = 7600 + 900 * i; a.set(Math.cos(w) * R, 1800 * Math.sin(w * 1.7 + i), Math.sin(w) * R); o.v.copy(a).sub(o.p).multiplyScalar(1 / Math.max(dt, 0.004)).clampLength(0, 2600); o.p.addScaledVector(o.v, dt); this.nose(o, dt, 0); }); return; }
    if (this.mode === 'ride' || this.mode === 'slide') this.lane = lane; else this.lane = midRidge(t);
    this.all.forEach((o, i) => {
      o.mood += dt; const wait = this.mode === 'wait'; let want = 0;
      if (!wait) { const ahead = (o.p.x - me.x) * dir, like = 60 + 420 * Math.sin(o.mood * 0.21 + i * 2.1) + (i - 1) * 90, base = going ? speed : 900, late = smoothstep(62e3, 26e3, o.p.x);
        // Up the tail it is a race: they wait for somebody slow, and chase somebody quick, but not for the last of it. Whoever keeps to the ridge with the boost on beats them.
        want = this.mode === 'ride' && going ? clamp(CRUISE[i]! + clamp((like * (1 - late) - ahead) * 0.3, -560, 620 * (1 - late)), 420, 2900) : clamp(base * PACE[i]! + (like - ahead) * 0.32, 420, 2900); if (Math.abs(ahead) > 9000) { o.p.x = me.x - dir * 700; o.p.z = ridgeZ(o.p.x, this.lane, t) + o.side; } }
      else { const home = START + i * 90; o.p.x += clamp(home - o.p.x, -3000 * dt, 3000 * dt); }
      o.v.x += (dir * want - o.v.x) * damp(1.4, dt); const lim = half(o.p.x) * 0.8, z = clamp(ridgeZ(o.p.x + o.v.x * 0.35, this.lane, t) + o.side + 60 * Math.sin(o.mood * 0.9 + i), bend(o.p.x) - lim, bend(o.p.x) + lim); o.v.z += ((z - o.p.z) * 1.5 - o.v.z) * damp(2.6, dt); o.p.x += o.v.x * dt; o.p.z += clamp(o.v.z, -900, 900) * dt; const y = wave(o.p.x, o.p.z, t, big) + 14;
      if (!o.air) { const y0 = o.p.y, vy = (y - y0) / Math.max(dt, 1e-3); if (!wait && o.v.y > 70 && y0 + (o.v.y - 130 * dt) * dt > y + 1) { o.air = true; o.airT = 0; const k = Math.random() < FLIP[i]!; o.axis = k ? (Math.random() < 0.5 ? 0 : 2) : -1; o.turn = 0; o.p.y = y0 + o.v.y * dt; } else { o.v.y += (vy - o.v.y) * damp(20, dt); o.p.y = y; if (Math.abs(o.v.y) > 2500) o.v.y = 0; } }
      else { o.airT += dt; o.v.y -= 88 * dt; o.p.y += o.v.y * dt; if (o.p.y <= y) { o.p.y = y; o.air = false; o.v.y = 0; if (o.axis >= 0 && o.airT > 1.5) tricks(i); } }
      this.nose(o, dt, t, big);
    });
  }
  /** Which way up, and any turning over they are doing on top of that. */
  private nose(o: One, dt: number, t: number, big = 1) {
    const f = a.set(o.v.x, o.air ? o.v.y * 0.5 : 0, o.v.z); if (f.lengthSq() < 400) f.set(this.mode === 'slide' ? 1 : -1, 0, 0); f.normalize(); if (this.mode !== 'head' && !o.air) { slope(o.p.x, o.p.z, t, big, n); } else n.set(0, 1, 0); n.addScaledVector(f, -n.dot(f)).normalize(); if (!o.air) f.addScaledVector(n, -f.dot(n)).normalize(); b.crossVectors(f, n); q.setFromRotationMatrix(m4.makeBasis(b, n, c.copy(f).negate())); q.multiply(q2.setFromAxisAngle(c.set(0, 0, 1), clamp(-o.v.z * (o.v.x < 0 ? -1 : 1) * 0.0012, -0.6, 0.6)));
    if (o.air && o.axis >= 0) { o.turn = Math.min(1, o.airT / 1.9); o.q.copy(q).multiply(q2.setFromAxisAngle(o.axis === 0 ? c.set(1, 0, 0) : c.set(0, 0, 1), TAU * smoothstep(0, 1, o.turn))); } else o.q.slerp(q, damp(7, dt));
  }
  /** How many of them are ahead of the player going up. */ place(x: number) { return 1 + this.all.filter((o) => o.p.x < x - 5).length; }
}
const a = V(), b = V(), c = V(), n = V(0, 1, 0), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m4 = new THREE.Matrix4();
