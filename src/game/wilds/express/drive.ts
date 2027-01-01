import * as THREE from 'three';
import { damp, smoothstep } from '../../../core/math';
import type { Input } from '../../input';
import { lookQuat } from '../../flight';
import type { WildCtx } from '../kit';
import type { Night } from './run';
import type { TrainSound } from './sound';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), a = V(), b = V(), up = V();
/** Fastest it will go, how hard it pulls and how hard it stops, m/s and m/s². Forty-six kilometres, and eighty seconds to do them in. */
const TOP = 1500, PULL = 34, STOP = 46, RUN = 62e3, TIME = 80;

/** Driving it. The last stretch into Evermore, against the clock: whistle for the tunnels, and stop on the mark at midnight. */
export class Drive {
  on = false; private go = 0; private stopping = 0; private left = TIME; private view = 0; private whistles = 0; private calls: { s: number; hit: boolean; past: boolean }[] = []; private low = 0; private going = false;
  constructor(private n: Night, private sound: TrainSound) {}
  /** Seconds early or late, and metres off the mark. */ result: { secs: number; off: number; whistles: number; of: number; points: number } | null = null;
  start(c: WildCtx) {
    const N = this.n, L = N.line; this.on = true; this.result = null; this.going = false; this.left = TIME; this.whistles = 0; this.go = this.stopping = 0; N.head = L.wrap(L.end - 12 - RUN); N.speed = N.want = 300; N.pull = 0; N.brake = 0; for (const p of L.points) p.side.k = 0; for (const i of N.land.blocks.keys()) N.land.blocks[i] = false;
    this.calls = [L.crossing, ...L.tunnels.map((t) => t.s - t.len / 2)].map((s) => ({ s, hit: false, past: L.ahead(N.head, s) > RUN })).filter((q) => !q.past); N.land.minutes = 60 - TIME / 60; c.announce('The Night Express is yours', 'Stop at the mark in Evermore at midnight exactly', 5); this.sound.bell(1); this.sound.hiss(1.5, 0.3);
  }
  stop(c: WildCtx) { const N = this.n; this.on = false; N.pull = 14; N.want = 820; N.brake = 0; N.land.minutes = 60; N.beside(244, -150, 130, a); N.beside(-300, 0, 90, b); c.put(a.clone(), b.clone(), 0, true); c.flight.vel.copy(N.vel); }
  private get to() { const N = this.n, L = N.line; return L.away(N.head, L.end - 12); }
  keys(dt: number, i: Input, c: WildCtx) {
    this.go += ((i.held('KeyW') ? 1 : 0) - this.go) * damp(5, dt); this.stopping += ((i.held('KeyS') ? 1 : 0) - this.stopping) * damp(7, dt); if (i.pressed('KeyV')) { this.view = (this.view + 1) % 4; } const again = this.result && i.pressed('KeyR'); i.eat('KeyR', 'KeyV', 'KeyF', 'KeyX', 'KeyH', 'KeyI', 'KeyG', 'KeyQ', 'KeyT'); if (again) { this.start(c); return; }
    if (i.pressed('Space')) { this.sound.whistle(1.1, 1); const L = this.n.line, q = this.calls.find((k) => !k.hit && !k.past && L.away(this.n.head, k.s) < 5200 && L.away(this.n.head, k.s) > 0); if (q) { q.hit = true; this.whistles++; c.say('Whistled for', `${this.whistles} of ${this.calls.length}`); } for (let k = 0; k < 14; k++) { this.n.beside(346, 0, 112, a); this.n.steam.add(0, a, b.randomDirection().multiplyScalar(26).addScaledVector(this.n.vel, 0.9).addScaledVector(this.n.up(this.n.head, up), 110), 4, 46, 1.2, 1); } }
  }
  step(dt: number, c: WildCtx) {
    if (!this.on) return; const N = this.n, L = N.line; if (this.result) { N.speed = N.want = 0; N.brake = 0; return; } const v = N.speed; N.pull = 0; const s = Math.max(0, v + (this.go * PULL * (1 - (v / TOP) ** 2) - this.stopping * STOP - 2) * dt); N.speed = N.want = v > 0 || this.go > 0.1 ? s : 0; N.brake = this.stopping * smoothstep(5, 120, v); if (this.stopping > 0.3 && v > 60) { this.low -= dt; if (this.low < 0) { this.low = 1.1; this.sound.s.tone(1900, 900, 1.2, 0.03 * this.stopping, { type: 'sawtooth', wobble: 40, hz: 12, wet: 0.8 }); } }
    this.left -= dt; N.land.minutes = 60 - Math.max(0, this.left) / 60; const to = this.to; for (const q of this.calls) if (!q.past && L.away(N.head, q.s) <= 0) { q.past = true; if (!q.hit) c.say('Nobody heard you coming', 'Blow the whistle before each tunnel'); }
    if (to < 9000) this.going = true; if (this.going && (N.speed < 0.5 && to < 2500 || to < -1400)) { const secs = -this.left, off = to, points = Math.max(0, Math.round(1000 - Math.abs(secs) * 22 - Math.abs(off) * 1.6 - (this.calls.length - this.whistles) * 60)); this.result = { secs, off, whistles: this.whistles, of: this.calls.length, points }; const best = c.best('drive'); if (best === null || points > best) c.setBest('drive', points); this.sound.hiss(2.5, 0.4); this.sound.bell(points > 800 ? 3 : 1); if (points > 800) this.sound.tune(); if (off < -400) { c.say('You went straight through the station'); }
      c.announce(`${points} points`, `${Math.abs(secs).toFixed(1)} s ${secs > 0 ? 'late' : 'early'}, ${Math.abs(off).toFixed(0)} m ${off > 0 ? 'short of' : 'past'} the mark${best === null || points > best ? '. Your best yet' : `. Your best is ${best}`}`, 8); }
  }
  camera(pos: V3, quat: THREE.Quaternion, _dt: number) {
    const N = this.n, k = N.speed / TOP, sh = 0.4 * k; const P = [[620, 52, 176, -700, 0, 40], [236, -52, 92, -500, -30, 60], [-330, -130, 70, 200, 0, 56], [-3, 0, 128, -900, 0, 20]][this.view]!; N.beside(P[0]!, P[1]!, P[2]!, a); a.addScaledVector(N.up(N.head, up), Math.sin(N.rolling.rolled / 24) * sh); pos.copy(a); N.beside(P[3]!, P[4]!, P[5]!, b); lookQuat(b.sub(pos), up, quat); return 58 + 16 * k;
  }
  prompts(): [string, string][] { return this.result ? [['R', 'Drive it again'], ['L', 'Leave the cab']] : [['W', 'Regulator'], ['S', 'Brake'], ['Space', 'Whistle'], ['V', 'View'], ['L', 'Leave the cab']]; }
  goal() {
    const v = this.n.speed, to = this.to; if (this.result) return { title: `${this.result.points} points`, step: 'Press R to drive it again' }; const s = Math.max(0, this.left), need = (v * v) / (2 * STOP), L = this.n.line, q = this.calls.find((k) => !k.hit && !k.past && L.away(this.n.head, k.s) < 5200 && L.away(this.n.head, k.s) > 0);
    return { title: `${this.left >= 0 ? `${s.toFixed(0)} s to midnight` : `${(-this.left).toFixed(0)} s late`}`, step: q ? 'Blow the whistle: Space' : to < need * 1.12 + 120 && v > 20 ? 'Brake now: hold S' : to < 9000 && v < 60 && to > 60 ? `${to.toFixed(0)} m to the mark` : `${(Math.max(0, to) / 1000).toFixed(1)} km to go at ${v.toFixed(0)} m/s` };
  }
}

