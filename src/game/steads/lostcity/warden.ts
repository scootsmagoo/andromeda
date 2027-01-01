import * as THREE from 'three';
import { clamp, damp } from '../../../core/math';
import type { Blow, Quarry, Target } from '../../munitions';
import type { V3 } from '../../places/open';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), m = new THREE.Matrix4(), s1 = V(), TAU = Math.PI * 2;
/** What one of them needs to know about where it is. Patch metres. */
export interface Yard {
  /** Highest thing to stand on. */ floor(x: number, y: number, z: number): number; shove(x: number, y: number, z: number, r: number): [number, number] | null; to(p: V3, out: V3): V3; seen(a: V3, b: V3): boolean;
  /** The player, or null. */ prey: V3 | null; hurt(n: number, from: V3): void; say(w: Warden, what: 'see' | 'tell' | 'hit' | 'hurt' | 'down' | 'bow' | 'step'): void; ring(x: number, y: number, z: number, r: number, k: number): void;
}
type State = 'beat' | 'look' | 'hunt' | 'tell' | 'rest' | 'home' | 'down' | 'bow';
const SEE = 21, LOSE = 52, REACH = 3.3;

/** One of the old stone people who still go round. It walks by rocking from foot to foot, looks before it does anything, and lifts both arms before it brings them down. */
export class Warden implements Target {
  readonly key = this; readonly mid = V(); r = 1.1; state: State = 'beat'; hull = 260; private t = 0; private i: number; private dir = 1; yaw = 0; private rock = 0; private lift = 0; private sink = 0; private shake = 0; private stuck = 0; calm = false; readonly pos = V(); private ire = 0;
  constructor(readonly n: number, private beat: readonly (readonly [number, number])[], private y: Yard) { this.i = (n * 7) % beat.length; const p = beat[this.i]!; this.pos.set(p[0], 1e4, p[1]); this.pos.y = y.floor(p[0], 1e3, p[1]); }
  get dead() { return this.state === 'down'; } get foe() { return this.state === 'hunt' || this.state === 'tell' || this.state === 'rest'; } get meek() { return this.calm; }
  /** Goes for the player, whoever started it. */
  rouse() { if (!this.calm && !this.dead && this.y.prey) { this.ire = 1; if (this.state === 'beat' || this.state === 'home' || this.state === 'bow') { this.state = 'look'; this.t = 0; this.y.say(this, 'see'); } } }
  private step(x: number, z: number, v: number, dt: number): number {
    a.set(x - this.pos.x, 0, z - this.pos.z); const d = a.length(); if (d < 0.05) return d; const want = Math.atan2(a.x, a.z), turn = ((want - this.yaw + Math.PI * 3) % TAU) - Math.PI; this.yaw += clamp(turn, -2.6 * dt, 2.6 * dt); const go = Math.max(0, Math.cos(turn)) * Math.min(v * dt, d), was = this.rock; this.pos.x += Math.sin(this.yaw) * go; this.pos.z += Math.cos(this.yaw) * go; const to = this.y.shove(this.pos.x, this.pos.y + 0.3, this.pos.z, 0.7); if (to) { this.pos.x = to[0]; this.pos.z = to[1]; this.stuck += dt; } else this.stuck = Math.max(0, this.stuck - dt * 0.5); this.rock += go * 1.7; if (Math.floor(was / Math.PI) !== Math.floor(this.rock / Math.PI)) this.y.say(this, 'step'); return d;
  }
  update(dt: number) {
    const Y = this.y, p = Y.prey, P = this.pos; this.t += dt; this.shake = Math.max(0, this.shake - dt * 3);
    if (this.state === 'down') { this.sink = Math.min(1, this.sink + dt * 1.6); return; }
    const far = p ? Math.hypot(p.x - P.x, p.z - P.z) : 1e9, level = p ? Math.abs(p.y - P.y) : 9; if (this.calm && this.foe) this.state = 'home';
    if (this.state === 'beat' || this.state === 'home') { const g = this.beat[this.i]!; if (this.step(g[0], g[1], 1.25, dt) < 1.5 || this.stuck > 2.5) { this.stuck = 0; if (this.i + this.dir < 0 || this.i + this.dir >= this.beat.length) this.dir *= -1; this.i = clamp(this.i + this.dir, 0, this.beat.length - 1); this.state = 'beat'; } if (this.calm) { if (far < 5) { this.state = 'bow'; this.t = 0; Y.say(this, 'bow'); } } else if (far < SEE && level < 4 && this.state === 'beat' && Y.seen(P, p!)) { this.state = 'look'; this.t = 0; Y.say(this, 'see'); } }
    else if (this.state === 'bow') { if (p) this.turn(p, dt); if (this.t > 3.5 && far > 6) this.state = 'beat'; }
    else if (this.state === 'look') { if (p) this.turn(p, dt); if (this.t > 1.9) { const on = this.ire > 0 || (far < SEE + 3 && level < 5); this.state = on ? 'hunt' : 'beat'; this.t = 0; } }
    else if (this.state === 'hunt') { if (!p || far > LOSE || this.stuck > 5) { this.state = 'home'; this.ire = 0; this.stuck = 0; } else { this.step(p.x, p.z, far < 6 ? 3 : 4.1, dt); if (far < REACH - 0.7 && level < 2.4) { this.state = 'tell'; this.t = 0; Y.say(this, 'tell'); } } }
    else if (this.state === 'tell') { this.lift = Math.min(1, this.t / 0.8); Y.ring(P.x + Math.sin(this.yaw) * 1.4, P.y, P.z + Math.cos(this.yaw) * 1.4, REACH, this.t / 0.95); if (this.t > 0.95) { this.state = 'rest'; this.t = 0; Y.say(this, 'hit'); if (p && level < 2 && Math.hypot(p.x - P.x - Math.sin(this.yaw) * 1.4, p.z - P.z - Math.cos(this.yaw) * 1.4) < REACH) Y.hurt(17, P); } }
    else if (this.state === 'rest') { this.lift = Math.max(0, this.lift - dt * 9); if (this.t > 1.7) { this.state = 'hunt'; this.t = 0; } }
    if (this.state !== 'tell' && this.state !== 'rest') this.lift *= damp(0, dt) + Math.exp(-dt * 4); const f = Y.floor(P.x, P.y + 1.1, P.z); P.y += (f - P.y) * Math.min(1, dt * 9);
  }
  private turn(p: V3, dt: number) { const d = ((Math.atan2(p.x - this.pos.x, p.z - this.pos.z) - this.yaw + Math.PI * 3) % TAU) - Math.PI; this.yaw += clamp(d, -2 * dt, 2 * dt); }
  /** Where its body is, and where its arms are. */
  place(body: THREE.InstancedMesh, arms: THREE.InstancedMesh) {
    const bow = this.state === 'bow' ? Math.sin(Math.min(1, this.t / 1.2) * Math.PI * 0.5) * 0.42 * (this.t > 3 ? 1 - Math.min(1, this.t - 3) : 1) : 0, tilt = Math.sin(this.rock) * 0.075 + this.shake * 0.06 * Math.sin(this.t * 60); q.setFromEuler(e.set(bow + this.sink * 1.4 - this.lift * 0.14 + (this.state === 'rest' ? Math.max(0, 0.35 - this.t * 0.5) : 0), this.yaw, tilt)); a.copy(this.pos); a.y += Math.abs(Math.sin(this.rock)) * 0.07 - this.sink * 0.35; body.setMatrixAt(this.n, m.compose(a, q, s1.setScalar(1)));
    b.set(0, 2.15, 0).applyQuaternion(q).add(a); arms.setMatrixAt(this.n, m.compose(b, q.multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -this.lift * 2.7)), s1));
  }
  blow(h: Blow) { if (this.dead) return; if (this.calm) { this.shake = 1; return; } this.hull -= h.damage * (h.head ? 1.6 : 1) * (h.how === 'blast' ? 1.5 : 1); this.shake = 1; this.ire = 1; if (this.hull <= 0) { this.state = 'down'; this.t = 0; this.y.say(this, 'down'); } else { this.y.say(this, 'hurt'); if (!this.foe) { this.state = 'hunt'; this.t = 0; } } }
}
/** All of them, as far as weapons go: each is an upright post a metre across. */
export const wardens = (list: readonly Warden[], to: (p: V3, out: V3) => V3): Quarry => {
  const at = (w: Warden) => to(V(w.pos.x, w.pos.y + 1.55, w.pos.z), w.mid), top = V(), foot = V(), ax = V(), c = V();
  return { line(from, dir, max) { let best: ReturnType<Quarry['line']> = null; for (const w of list) { if (w.dead) continue; at(w); c.copy(w.mid).sub(from); const k = c.dot(dir); if (k < -2 || k > (best?.d ?? max) + 2 || c.lengthSq() - k * k > 9) continue; to(top.set(w.pos.x, w.pos.y + 3.1, w.pos.z), top); to(foot.set(w.pos.x, w.pos.y, w.pos.z), foot); ax.copy(top).sub(foot); const L = ax.length() || 1; ax.divideScalar(L); a.copy(from).sub(foot); const dd = dir.dot(ax), h0 = a.dot(ax), den = 1 - dd * dd; if (den < 1e-4) continue; const t = (dd * h0 - a.dot(dir)) / den; if (t < 0 || t > (best?.d ?? max)) continue; const h = h0 + t * dd; if (h < -0.1 || h > L) continue; b.copy(from).addScaledVector(dir, t).sub(foot).addScaledVector(ax, -h); if (b.length() < 0.72) best = { d: Math.max(0, t - 0.5), head: h > L * 0.78, t: w }; } return best; },
    near(p, r, out) { for (const w of list) if (!w.dead && at(w).distanceTo(p) < r + w.r) out.push(w); }, noise(p, loud) { for (const w of list) if (!w.dead && at(w).distanceTo(p) < Math.min(46, loud)) w.rouse(); } };
};
