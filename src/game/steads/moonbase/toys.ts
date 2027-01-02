import * as THREE from 'three';
import { clamp, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import type { Glints } from '../../../render/stationkit';
import { Kit, K } from '../../../render/stationkit';
import { ballKit } from '../../../render/steads/moonbase-marks';
import { LOCK } from '../../../universe/moonbase';
import type { Soul } from '../../places/open';
import type { MoonBase } from './base';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), d = V(), e = V();
interface Player { s: Soul; side: number; vy: number; cool: number; slot: number }
/** A ball, two hoops, and people who have all the time in the world to get under it. First to five. */
export class Ball {
  on = false; private p = V(); private v = V(); private m: THREE.Mesh; private team: Player[] = []; private score = [0, 0]; private hold = 0; private loose = 0; private floorY: number;
  private constructor(private b: MoonBase, private mid: { x: number; y: number; z: number }, private hoops: [THREE.Vector3, THREE.Vector3], private R: number, private out: boolean) {
    this.floorY = mid.y; this.m = b.shift(ballKit([1, 0.7, 0.3])); this.rest();
    b.deed({ key: 'ball', at: { x: mid.x, y: mid.y + 1, z: mid.z }, reach: 2.6, label: 'Start a game: first to five', when: () => !this.on && !b.jobs?.busy, fn: () => this.start() });
    const self = this; b.deed({ key: 'throw', at: { get x() { return self.p.x; }, get y() { return Math.min(self.p.y, b.me.y + 1.5); }, get z() { return self.p.z; } }, reach: 3, label: () => (this.on ? 'Hit it at the lit hoop' : 'Hit the ball'), when: () => this.reachable() && (this.on || Math.hypot(this.p.x - mid.x, this.p.z - mid.z) > 2.2), fn: () => this.hit() });
  }
  static at(b: MoonBase): Ball | null {
    const q = b.spot('ball'), h = [b.spot('hoopA'), b.spot('hoopB')]; if (q && h[0] && h[1]) return new Ball(b, q, [V(h[0].x, h[0].y, h[0].z), V(h[1].x, h[1].y, h[1].z)], 17, false);
    if (!['gaol', 'helium', 'ice', 'flight', 'breakers'].includes(b.purpose)) return null;
    // Out of doors, on the flattest bit there is with nothing on it.
    const P = b.plan; let best: { x: number; z: number; r: number } | null = null, cost = 1e9; for (let i = 0; i < 60; i++) { const a = (i / 60) * 6.28 * 3, R = 34 + (i % 3) * 12, x = Math.sin(a) * R, z = Math.cos(a) * R; if (P.rooms.some((r) => Math.hypot(r.x - x, r.z - z) < Math.max(r.hx, r.hz) + 15) || P.pads.some((r) => Math.hypot(r.x - x, r.z - z) < r.R + 15) || P.rounds.some((w) => w.some((p) => Math.hypot(p[0] - x, p[1] - z) < 15)) || Math.hypot(P.mark.x - x, P.mark.z - z) < 30) continue; for (const r of [0, 0.8, 1.57, 2.4]) { let n = 0; const g = b.ground(x, z); for (const u of [-12, -6, 6, 12]) n += Math.abs(b.ground(x + Math.sin(r) * u, z + Math.cos(r) * u) - g) + (b.S.shove(x + Math.sin(r) * u, g + 0.2, z + Math.cos(r) * u, 1.5) ? 9 : 0); if (n < cost) { cost = n; best = { x, z, r }; } } } if (!best || cost > 14) return null;
    const { x, z, r } = best, g = b.ground(x, z), C = b.cols, hoops = [1, -1].map((s, i) => { const hx = x + Math.sin(r) * 12 * s, hz = z + Math.cos(r) * 12 * s, y = b.ground(hx, hz), k = new Kit(); k.mat([0.16, 0.16, 0.17], K.metal).rod([0, -0.5, 0], [0, 4.1, 0], 0.09, 7); k.mat(C[i]!, K.metal); k.glow(i ? [0.35, 0.7, 1] : [1, 0.5, 0.2], 4); for (let j = 0; j < 20; j++) { const u = (j / 20) * 6.2832, w = ((j + 1) / 20) * 6.2832; k.bar([Math.cos(u) * 1.25, 5.35 + Math.sin(u) * 1.25, 0], [Math.cos(w) * 1.25, 5.35 + Math.sin(w) * 1.25, 0], 0.1); } const m = b.shift(k); m.position.set(hx, y, hz); m.rotation.y = r; b.yard.round(hx, hz, 0.15, y - 0.5, y + 4); return V(hx, y + 5.35, hz); });
    return new Ball(b, { x, y: g, z }, hoops as [THREE.Vector3, THREE.Vector3], 17, true);
  }
  private low(x: number, z: number) { return this.out ? this.b.ground(x, z) : this.floorY; }
  private rest() { this.p.set(this.mid.x, this.mid.y + 0.46, this.mid.z); this.v.set(0, 0, 0); this.m.position.copy(this.p); }
  private reachable() { const m = this.b.me; return Math.hypot(this.p.x - m.x, this.p.z - m.z) < 2.7 && Math.abs(this.p.y - m.y - 1.1) < 2.3; }
  private start() {
    const b = this.b, r = new Rng(hash32(b.stead.seed, b.day, 5)); this.on = true; this.score = [0, 0]; this.hold = 2.4; if (!this.team.length) for (let i = 0; i < 3; i++) { const side = i ? 1 : 0, s = b.add({ pos: V(this.mid.x, this.mid.y, this.mid.z), seed: r.seed(), cast: r.pick([1, 3, 4]), cloth: side ? [0.1, 0.25, 0.6] : [0.7, 0.28, 0.06], trim: b.cols[2]!, curious: false }); this.team.push({ s, side, vy: 0, cool: 0, slot: i }); b.extra.push(s); } for (const t of this.team) { t.s.gone = false; this.place(t); } b.c.audio.horn(3, 0.6); b.c.say('You are orange', 'E hits it where you look. Put it through the orange hoop. First to five.');
  }
  private stop(won: boolean | null) { const b = this.b, c = b.c; this.on = false; for (const t of this.team) t.s.gone = true; this.rest(); if (won === null) return; if (won) { const m = b.memo; m.w = (m.w ?? 0) + 1; b.regard.add(m.w === 1 ? 4 : 1); c.deals.earn(m.w === 1 ? 80 : 15); b.keep(); c.audio.discover(); c.say(`You won, ${this.score[0]} to ${this.score[1]}`, m.w === 1 ? '80 credits, out of a hat. They want to see that last one again.' : '15 credits, out of the hat.'); } else { c.audio.deny(); c.say(`They won, ${this.score[1]} to ${this.score[0]}`, 'They have had longer to practise. Ask again any time.'); } }
  private place(t: Player) { const u = (t.slot - 1) * 3; d.subVectors(this.hoops[1], this.hoops[0]).setY(0).normalize(); const k = t.side ? 6 : -4; t.s.pos.set(this.mid.x + d.x * k - d.z * u, 0, this.mid.z + d.z * k + d.x * u); t.s.pos.y = this.low(t.s.pos.x, t.s.pos.z); t.vy = 0; }
  /** Hoop 0 is the player's to hit. Up and over, so that it comes down through it. */
  private lob(to: THREE.Vector3, err: number, high = 1) { const g = this.b.body.def.gravity * this.ease, top = Math.max(this.p.y, to.y) + 1.6 * high, vy = Math.sqrt(2 * g * (top - this.p.y)), T = vy / g + Math.sqrt((2 * (top - to.y)) / g); this.v.set((to.x - this.p.x) / T + (Math.random() - 0.5) * err, vy, (to.z - this.p.z) / T + (Math.random() - 0.5) * err); }
  /** The ball is mostly air, and the air takes its time. */
  private get ease() { return Math.min(0.5, 1.7 / this.b.body.def.gravity); }
  private hit() {
    const b = this.b, w = b.c.walker!; b.seat.dirLocal(w.look, d); d.normalize(); const g = b.body.def.gravity * this.ease, sp = Math.sqrt(g * 15); e.copy(this.hoops[0]).sub(this.p); const aim = e.clone().setY(0).normalize().dot(V(d.x, 0, d.z).normalize());
    // Near enough right is right: looking at the hoop is the skill, and the distance is the ball's affair.
    if (this.on && aim > 0.965 && e.length() < 19) this.lob(this.hoops[0], 0.55 * clamp(e.length() / 12, 0.4, 1.4)); else this.v.set(d.x * sp, Math.max(1.5, d.y * sp + sp * 0.55), d.z * sp); b.c.audio.rap('drum', 1, 0.8); this.loose = 0.8;
  }
  tick(dt: number) {
    const b = this.b; if (b.far > 200) return; if (this.on && (!b.c.feet || Math.hypot(b.me.x - this.mid.x, b.me.z - this.mid.z) > 42)) { this.stop(null); b.c.say('The game is off', 'You walked away from it.'); return; }
    const g = b.body.def.gravity * this.ease, moving = this.v.lengthSq() > 0.001; if (this.hold > 0) { this.hold -= dt; if (this.hold <= 0) { this.v.set((Math.random() - 0.5) * 2, Math.sqrt(2 * g * 5), (Math.random() - 0.5) * 2); b.c.audio.whistle(); } }
    else if (this.on || moving) {
      const was = V().copy(this.p); this.v.y -= g * dt; this.p.addScaledVector(this.v, dt); const low = this.low(this.p.x, this.p.z) + 0.45; if (this.p.y < low) { this.p.y = low; if (Math.abs(this.v.y) > 0.7) b.c.audio.rap('drum', clamp(1.1 - b.me.distanceTo(this.p) / 30, 0, 0.7), 0.3); this.v.y = Math.abs(this.v.y) * 0.72; this.v.x *= 0.86; this.v.z *= 0.86; if (this.v.length() < 0.5) this.v.set(0, 0, 0); }
      const ox = this.p.x - this.mid.x, oz = this.p.z - this.mid.z, r = Math.hypot(ox, oz); if (r > this.R) { const nx = ox / r, nz = oz / r, o = this.v.x * nx + this.v.z * nz; if (o > 0) { this.v.x -= 1.8 * o * nx; this.v.z -= 1.8 * o * nz; } this.p.x = this.mid.x + nx * this.R; this.p.z = this.mid.z + nz * this.R; } if (!this.out && this.p.y > this.floorY + 12) { this.p.y = this.floorY + 12; this.v.y = -Math.abs(this.v.y) * 0.6; }
      // Whoever walks into it moves it.
      const mx = this.p.x - b.me.x, mz = this.p.z - b.me.z, md = Math.hypot(mx, mz); if (b.c.feet && md < 0.85 && this.p.y > b.me.y && this.p.y < b.me.y + 1.9) { this.v.x += (mx / (md || 1)) * 4 * dt * 20; this.v.z += (mz / (md || 1)) * 4 * dt * 20; }
      if (this.on) this.hoops.forEach((h, i) => { d.subVectors(this.hoops[1 - i]!, h).setY(0).normalize(); const a = e.subVectors(was, h).dot(d), c = e.subVectors(this.p, h).dot(d); if (a * c <= 0 && e.length() < 1.35) this.goal(i); });
    }
    this.loose -= dt; if (this.on && this.hold <= 0) for (const t of this.team) this.play(t, dt, g); this.m.position.copy(this.p); this.m.rotation.x += this.v.z * dt; this.m.rotation.z -= this.v.x * dt;
  }
  private play(t: Player, dt: number, g: number) {
    const s = t.s, low = this.low(s.pos.x, s.pos.z), T = this.v.y > 0 || this.p.y > low + 2.6 ? (this.v.y + Math.sqrt(Math.max(0, this.v.y ** 2 + 2 * g * Math.max(0, this.p.y - low - 2.4)))) / g : 0; d.copy(this.p).addScaledVector(this.v, Math.min(2.5, T)); const mine = this.team.every((q) => q === t || q.side !== t.side || q.s.pos.distanceToSquared(d) >= s.pos.distanceToSquared(d)), goal = this.hoops[t.side]!; if (!mine) d.lerp(this.hoops[1 - t.side]!, 0.5);
    e.set(d.x - s.pos.x, 0, d.z - s.pos.z); const far = e.length(), sp = s.pos.y > low + 0.05 ? 1.8 : 3.1; s.speed = far > 0.4 && s.pos.y <= low + 0.05 ? sp : 0; if (far > 0.4) { e.divideScalar(far); s.pos.addScaledVector(e, Math.min(far, sp * dt)); } s.face.lerp(V(this.p.x - s.pos.x, 0, this.p.z - s.pos.z).normalize(), Math.min(1, dt * 6)).normalize();
    t.cool -= dt; t.vy -= g * dt; s.pos.y += t.vy * dt; if (s.pos.y <= this.low(s.pos.x, s.pos.z)) { s.pos.y = this.low(s.pos.x, s.pos.z); t.vy = 0; if (mine && far < 1.6 && this.p.y > low + 2.3 && this.p.y < low + 6 && t.cool < 0) t.vy = Math.sqrt(2 * g * Math.min(3.4, this.p.y - low - 1.4)); } s.pose = t.vy !== 0 ? 'wave' : 'stand';
    if (t.cool < 0 && this.loose < 0 && Math.hypot(this.p.x - s.pos.x, this.p.z - s.pos.z) < 1.3 && Math.abs(this.p.y - s.pos.y - 1.3) < 1.4) { t.cool = 2.6; this.loose = 0.7; this.lob(goal, t.side ? 3.1 : 2.4, 1.3); this.b.c.audio.rap('drum', clamp(1.1 - this.b.me.distanceTo(this.p) / 30, 0, 0.9), 0.6); }
  }
  private goal(i: number) { const b = this.b; this.score[i]!++; b.c.audio.confirm(); b.c.audio.horn(i, 0.5); b.puff(0, 24, this.p.x, this.p.y, this.p.z, 0, 1, 0, 4, 1.3); if (this.score[i]! >= 5) { this.stop(i === 0); return; } b.c.say(`${this.score[0]} to ${this.score[1]}`, i ? 'Theirs.' : 'Yours.', !!i); this.rest(); this.hold = 2; this.team.forEach((t) => this.place(t)); }
  glow(g: Glints, k: number) { if (!this.on) return; const h = this.hoops[0]; g.add(h.x, h.y + 1.7, h.z, 2.4, 3 * k, 1.5 * k, 0.5 * k, 1.1); g.add(this.p.x, this.p.y, this.p.z, 1.6, 1.4 * k, 1 * k, 0.6 * k); }
}

/** Lamps in the air round the whole base, to be gone through in order by people who have nothing to hold them down. */
export class Lap {
  readonly gates: { x: number; y: number; z: number; a: number }[] = []; private at = -1; private t = 0; readonly house: number; private start: { x: number; y: number; z: number };
  constructor(private b: MoonBase) {
    const P = b.plan, l = P.locks[0]!, r = new Rng(b.stead.seed ^ 0x1a9), sx = l.x + Math.sin(l.a) * (LOCK.long + l.run + 5) + Math.cos(l.a) * 3, sz = l.z + Math.cos(l.a) * (LOCK.long + l.run + 5) - Math.sin(l.a) * 3, a0 = Math.atan2(sx, sz), N = 12; let long = 0, px = sx, pz = sz;
    for (let i = 1; i <= N; i++) { const a = a0 + (i / N) * 6.2832; let d = 30; const hit = (q: number) => P.rooms.some((o) => Math.hypot(o.x - Math.sin(a) * q, o.z - Math.cos(a) * q) < Math.max(o.hx, o.hz) + 5) || P.tubes.some((t) => { const k = clamp(((Math.sin(a) * q - t.x0) * (t.x1 - t.x0) + (Math.cos(a) * q - t.z0) * (t.z1 - t.z0)) / ((t.x1 - t.x0) ** 2 + (t.z1 - t.z0) ** 2 || 1), 0, 1); return Math.hypot(t.x0 + (t.x1 - t.x0) * k - Math.sin(a) * q, t.z0 + (t.z1 - t.z0) * k - Math.cos(a) * q) < 5; }) || !!b.S.shove(Math.sin(a) * q, b.ground(Math.sin(a) * q, Math.cos(a) * q) + 1, Math.cos(a) * q, 2.2); while (d < 90 && (hit(d) || hit(d - 6))) d += 3; d += r.range(0, 7); const x = i === N ? sx : Math.sin(a) * d, z = i === N ? sz : Math.cos(a) * d; long += Math.hypot(x - px, z - pz); this.gates.push({ x, z, y: b.ground(x, z) + (i === N ? 1.6 : r.pick([1.5, 1.8, 2.6, 3.2])), a: Math.atan2(x - px, z - pz) }); px = x; pz = z; }
    this.house = Math.round((long / 7.6 + 4) * 10) / 10; this.start = { x: sx, y: b.ground(sx, sz) + 1, z: sz };
    b.deed({ key: 'lap', at: this.start, reach: 2.6, label: () => (this.at < 0 ? 'Start the lamp run' : 'Give up the lamp run'), when: () => !b.jobs?.busy, fn: () => { if (this.at >= 0) { this.at = -1; return; } this.at = 0; this.t = 0; b.c.audio.horn(5, 0.7); b.c.say('Twelve lamps, in order', `The one that blinks is next. ${this.house.toFixed(1)} s is the time to beat.`); } });
  }
  tick(dt: number) {
    const b = this.b, c = b.c; if (this.at < 0) return; this.t += dt; if (!c.feet || this.t > 240) { this.at = -1; if (c.feet) c.say('The lamps have gone out', 'The run is over after four minutes.'); return; }
    const q = this.gates[this.at]!; if (Math.hypot(b.me.x - q.x, b.me.z - q.z) > 2.9 || Math.abs(b.me.y + 1 - q.y) > 3) return; c.audio.chime(60 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 28][this.at]!, 0.8, 1); b.puff(0, 10, q.x, q.y, q.z, 0, 0.6, 0, 3); if (++this.at < this.gates.length) return;
    this.at = -1; const m = b.memo, t = Math.round(this.t * 10), first = !m.t, best = !m.t || t < m.t; if (best) m.t = t; const beat = t / 10 < this.house; c.audio.confirm(); if (beat && !b.has2('lap')) { b.done2('lap'); c.deals.earn(120); b.regard.add(5); c.audio.discover(); c.say(`${(t / 10).toFixed(1)} s: the best there has been`, '120 credits. It goes up on the board inside.'); } else c.say(`${(t / 10).toFixed(1)} s`, best && !first ? 'Your best so far.' : beat ? 'Faster than any of them.' : `${(t / 10 - this.house).toFixed(1)} s slower than the one to beat.`); b.keep();
  }
  get running() { return this.at >= 0 ? { left: this.gates.length - this.at, t: this.t } : null; }
  glow(g: Glints, k: number) {
    if (this.b.far > 180) return; if (this.at < 0) { const s = this.start; g.add(s.x, s.y + 0.8, s.z, 1.3, 1.6 * k, 1.1 * k, 0.3 * k, 1.1); return; }
    for (let i = this.at; i < Math.min(this.gates.length, this.at + 3); i++) { const q = this.gates[i]!, on = i === this.at, c: Rgb = on ? [3, 1.9, 0.5] : [0.4, 0.6, 1]; for (let j = 0; j < (on ? 14 : 8); j++) { const u = (j / (on ? 14 : 8)) * 6.2832, s = Math.cos(u) * 2.1; g.add(q.x + Math.cos(q.a) * s, q.y + Math.sin(u) * 2.1, q.z - Math.sin(q.a) * s, on ? 1.1 : 0.7, c[0] * k, c[1] * k, c[2] * k, on ? 2 + j / 14.01 : 0); } }
  }
}
