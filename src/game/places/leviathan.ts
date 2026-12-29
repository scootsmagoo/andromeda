import { clamp, smoothstep } from '../../core/math';
import { SHAPES, Serpent, serpentGeo } from '../../render/serpent';
import type { DeepPlan } from '../../universe/deepplan';
import type { Quarry } from '../munitions';
import { V, type V3 } from './open';
import { preyOf, suited, type SeaPlace, type Swimmer } from './sea';

export type Temper = 'sleep' | 'stir' | 'circle' | 'look' | 'tell' | 'lunge' | 'past' | 'settle' | 'leave' | 'gone';
/** Where it lies when it is lying down, metres from the middle. */
const BED = 13.5, ROUND = 16.5;

/**
 * Forty-seven metres of it. It is asleep, and would as soon stay so. It has a good look at whoever wakes it. Only if it has a
 * reason does it do anything else, and then light runs up it from the tail, and when the light gets to the front, so does it.
 */
export class Leviathan {
  body: Serpent | null = null; mood: Temper = 'sleep'; readonly nose = V(); private dir = V(1, 0, 0); private v = 0; private clock = 0; private swum = 0; private aim = V(); private hit = false; private spin: 1 | -1 = 1; private voice = 4; private missed = 0;
  /** 0 fast asleep to 1 not. */ nerve = 0; /** 0 calm to 1 not at all. */ cross = 0; private hidden = 0; private wait = 0; private met = false; private sore = 0; private rimmed = false;
  /** What it lights up on its way past: one off the chin and two along the back. */ readonly lamps: { pos: V3; rgb: [number, number, number]; reach: number }[] = [0, 1, 2].map((i) => ({ pos: V(), rgb: [0, 0, 0], reach: i ? 26 : 34 }));
  private light: [number, number, number]; readonly quarry: Quarry; readonly most: number; hp: number;
  constructor(private p: SeaPlace & Swimmer, private P: DeepPlan, private tier: 1 | 2 | 3, private o: { seed: number; woke(): void; looked(): void; gone(): void; rim(): void }) {
    this.light = suited(p.body, SHAPES.leviathan.light); this.hp = this.most = tier > 2 ? 1500 : 1100; this.spin = o.seed & 1 ? 1 : -1;
    this.quarry = preyOf({ place: p, r: 3.4, dead: () => !this.body || this.mood === 'gone', mid: () => this.nose, near: (q) => this.body!.near(q).d, ray: (q, d, m) => { const h = this.body!.ray(q, d, m); return h ? { t: h.t, head: h.i < 2 } : null; }, blow: (q, at, head) => this.wound(q.damage, at, head) });
  }
  get awake() { return this.mood !== 'sleep' && this.mood !== 'gone'; }
  *build(): Generator<void, void> {
    const g = yield* serpentGeo(SHAPES.leviathan); if (this.p.over) return; this.body = new Serpent(this.p.body.lit, this.p.c.world.tex.detail, g, { ...SHAPES.leviathan, light: this.light }, this.p.group); this.lie();
  }
  /** Round the stone, chin on tail. */
  private lie() { const e = this.body!, y = this.P.floor + 3.1, pts: V3[] = []; for (let i = 0; i < 90; i++) { const a = -this.spin * i * 0.062, q = BED + i * 0.03; pts.push(V(Math.cos(a) * q, y - 0.4 * Math.min(1, i / 30) + (i > 70 ? 0.6 : 0), Math.sin(a) * q)); } this.nose.copy(pts[0]!); this.dir.copy(pts[0]!).sub(pts[1]!).normalize(); e.along(pts); this.v = 0; }
  /** Something has been taken, or it has been struck. */
  rouse(n: number) { if (this.mood === 'gone' || this.mood === 'leave') return; this.cross = Math.min(1, this.cross + n); this.nerve = 1; if (this.mood === 'settle' || this.mood === 'look') this.to('circle'); }
  private to(m: Temper) { this.mood = m; this.clock = 0; }

  update(dt: number) {
    if (this.body) this.shine(); const e = this.body; if (!e || this.mood === 'gone') return; const { p, P } = this, c = p.c, h = p.heart, me = V().copy(h).sub(this.nose), far = me.length(), out = Math.hypot(h.x, h.z), under = p.wet && out < 40 && h.y < P.rim + 5, sees = p.wet && far < 70 && p.B.clear(this.nose, h) && this.reach(h);
    this.clock += dt; this.sore = Math.max(0, this.sore - dt * 60); let want = V().copy(this.nose).addScaledVector(this.dir, 5), pace = 5.5, agile = 0.62, near = clamp(1.25 - far / 70, 0, 1);
    if (this.mood === 'sleep') {
      const d = e.near(h).d, stir = under && d < 26 ? Math.max(0, p.pace - 1.35) * (1 - d / 30) * 0.22 + (d < 1.5 ? 0.5 : 0) + 0.004 : -0.05; if (this.nerve < 1) this.nerve = clamp(this.nerve + stir * dt, 0, 1);
      e.glow = 0.75 + 0.4 * Math.sin(p.now * 0.7) + 0.8 * this.nerve; e.jaw = 0.05 + 0.05 * Math.sin(p.now * 0.7); e.effort = 0.05; e.pulse = -1;
      // It breathes, in so far as it does.
      e.spine.forEach((s, i) => { s.y += 0.0016 * Math.sin(p.now * 0.7 - i * 0.2); }); if (under && d < 34 && !this.met) { this.met = true; c.say('Those are not lamps', 'They are all on the same animal. Go slowly and it need not know'); }
      if ((this.voice -= dt) < 0 && d < 60) { this.voice = 9 + (p.now % 4); c.audio.song(clamp(0.7 - d / 90, 0.05, 0.6), 3.2, this.o.seed); }
      if (this.nerve >= 1) { this.to('stir'); this.o.woke(); c.audio.groan(1); c.audio.song(1, 3.6, this.o.seed); }
      e.update(p.now, dt); return;
    }
    if (this.cross > 0 && this.mood !== 'leave') { this.hidden = sees ? 0 : this.hidden + dt; this.cross = Math.max(0, this.cross - dt / (this.hidden > 5 ? 26 : 110)); if (this.cross === 0) c.say('It has lost interest', 'You were not that interesting to begin with'); }
    if (this.mood === 'stir') { const f = this.clock / 3; e.glow = 0.4 + 2.2 * f; e.pulse = f; pace = 5 * smoothstep(0.35, 1, f); want = this.on(BED, P.floor + 4 + 3 * f); if (this.clock > 3) this.to('circle'); }
    else if (this.mood === 'circle') {
      // Round and round, level with whoever it is, which is the polite distance.
      const y = clamp(h.y - 1.5, P.floor + 6, P.rim + (p.wet && h.y > P.rim ? 7 : 1)); want = this.on(out > 24 && h.y > P.rim ? 21 : ROUND, p.wet ? y : P.floor + 14); e.glow = 0.9 + this.cross * 1.4; e.pulse = -1; e.jaw = 0.1; pace = 6 + this.cross * 2.5;
      if (this.cross > 0) { const beyond = !under && this.nose.y > P.rim - 8; if (beyond && !this.rimmed) { this.rimmed = true; this.o.rim(); } if (beyond) this.cross = Math.max(0, this.cross - dt / 7); if (this.clock > this.wait && sees && far > 10 && far < 42) { this.to('tell'); this.hit = false; c.audio.groan(1); } }
      else if (this.clock > 9 && sees && !p.c.has(p.site, 'eyed') && this.tier < 3) this.to('look'); else if (this.clock > (this.tier > 2 ? 7 : 20) && this.cross === 0) { if (this.tier > 2 && sees && !this.rimmed) { this.cross = 1; this.wait = 1; this.clock = 0; } else this.to('settle'); }
    } else if (this.mood === 'look') {
      // It comes up close and stops, and there is a good deal of eye.
      const at = V().copy(h).addScaledVector(V().copy(this.nose).sub(h).normalize(), 6.6); want.copy(at); const l = this.nose.distanceTo(at); pace = clamp(l * 0.55, 0.12, 5); agile = 1.4; e.jaw = 0.02; e.glow = 1.6; e.pulse = this.clock > 5 ? ((this.clock - 5) % 2.6) / 2.6 : -1; if (l > 2.5 && this.clock > 5) this.clock = 5; if (!sees && this.clock > 2 || this.clock > 24) this.to('circle'); else if (this.clock > 10.5) { this.to('circle'); this.clock = -14; this.o.looked(); c.audio.song(1, 3, this.o.seed + 2); }
    } else if (this.mood === 'tell') {
      const long = this.tier > 2 ? 2 : 2.6, f = this.clock / long; want.copy(h); pace = 5.5 * (1 - f) + 0.6; agile = 1.7; e.jaw = smoothstep(0.1, 0.5, f); e.glow = 1.4; e.pulse = f; if (this.clock < long - 0.28) this.aim.copy(h).addScaledVector(p.drift, 0.35);
      if (f >= 1) { if (!sees) { this.to('circle'); this.wait = 3; } else { this.to('lunge'); this.dir.copy(this.aim).sub(this.nose).normalize(); this.aim.addScaledVector(this.dir, 7); c.audio.whoosh(1); c.audio.beast('roar', 1, 3); } }
    } else if (this.mood === 'lunge') {
      want.copy(this.aim); pace = 25; agile = 0.25; e.jaw = this.hit ? 0 : 1; e.pulse = -1; e.glow = 3; const maw = V().copy(this.nose).addScaledVector(this.dir, -1.6);
      if (!this.hit && maw.distanceTo(h) < 3.1 && this.reach(h)) { this.hit = true; c.hurt(26 + 9 * this.tier); c.shake(1.2); c.audio.snap(1, 2); p.throw(this.dir, 15); p.bubble(h, 60, 1.2, 0.05); }
      if (V().copy(this.aim).sub(this.nose).dot(this.dir) < 1 || this.clock > 2.2) { if (!this.hit && far < 9) { p.throw(this.dir, 5); c.shake(0.5); } this.to('past'); c.audio.snap(0.8, 2.4); if (!this.hit && ++this.missed === 1) c.say('That was the whole head', 'Watch the light run up it. When it gets to the front, be elsewhere'); }
    } else if (this.mood === 'past') { want = this.on(ROUND, clamp(this.nose.y, P.floor + 7, P.rim)); pace = 13 - 7 * Math.min(1, this.clock / 1.6); agile = 1; e.jaw = 0.15; e.glow = 0.6; if (this.clock > 2.4) { this.to('circle'); this.wait = 3.5 + 2.5 * (1 - this.cross); } }
    else if (this.mood === 'settle') { const y = P.floor + 3.1; want = this.on(BED, y); pace = 5; e.glow = 0.5; e.jaw = 0.05; e.pulse = -1; if (this.nose.y < y + 1.2) this.swum += 5 * dt; else this.swum = 0; if (this.swum > 50) { this.to('sleep'); this.swum = 0; this.nerve = 0; this.v = 0; } else if (under && this.swum < 20 && e.near(h).d < 5 && p.pace > 2) this.to('circle'); }
    else { want.set(this.nose.x * 3 + this.dir.x * 60, this.p.top - 6, this.nose.z * 3 + this.dir.z * 60); if (this.nose.y < P.rim + 9) want.set(0, P.rim + 40, 0).addScaledVector(this.dir, 6); pace = 11; agile = 0.9; e.glow = 0.5; e.jaw = 0.1; if (this.clock > 26) { this.mood = 'gone'; e.mesh.visible = false; return; } }

    if ((this.voice -= dt) < 0) { this.voice = 5 + (p.now % 5); c.audio.song(near, 3.4, this.o.seed + (Math.floor(p.now) % 3)); }
    this.swim(dt, want, pace, agile); e.effort = clamp(this.v / 14, 0.12, 1); e.follow(dt, this.nose); e.update(p.now, dt);
    if (this.v > 9 && Math.random() < dt * 20) p.bubble(V().copy(this.nose).addScaledVector(this.dir, -4), 3, 2, 0.04);
  }
  private shine() {
    const e = this.body!, S = this.p.seat, c = this.light; [0, 8, 15].forEach((n, i) => { const l = this.lamps[i]!, s = e.spine[n]!, o = i ? V(0, 5, 0) : V().copy(this.dir).multiplyScalar(5).setY(this.dir.y * 5 - 3), run = e.pulse < 0 ? 0 : 5 * Math.exp(-(((1 - n / 25 - e.pulse) / 0.12) ** 2)), k = this.gone0 ? 0 : (i ? 3 : 5) * (0.5 + 0.6 * Math.min(2, e.glow) + run); S.global(s.x + o.x, s.y + o.y, s.z + o.z, l.pos); for (let j = 0; j < 3; j++) l.rgb[j] = c[j]! * k; });
  }
  private get gone0() { return this.mood === 'gone'; }
  /** A point ahead of it on a ring. */
  private on(r: number, y: number) { const a = Math.atan2(this.nose.z, this.nose.x) + this.spin * 0.62; return V(Math.cos(a) * r, y, Math.sin(a) * r); }
  /** Whether it could get its head there. The holes in the wall are not made for it. */
  private reach(h: V3) { const { P } = this, r = Math.hypot(h.x, h.z); return h.y > P.rim - 1 ? r < 60 : r < P.shaft.inner(Math.atan2(h.z, h.x), h.y) + 0.4; }
  private swim(dt: number, to: V3, pace: number, agile: number) {
    const d = to.sub(this.nose), l = d.length() || 1; d.divideScalar(l); const dot = clamp(this.dir.dot(d), -1, 1), a = Math.acos(dot); if (a > 1e-3) { const k = Math.min(1, (agile * dt) / a); this.dir.lerp(d, k * (1 + 0.6 * (a / Math.PI))).normalize(); }
    this.v += (pace - this.v) * Math.min(1, dt * (pace > this.v ? 4.5 : 1.6)); this.nose.addScaledVector(this.dir, this.v * dt);
    // It knows how wide it is, and how wide this is.
    if (this.nose.y < this.P.rim + 3) { const r = Math.hypot(this.nose.x, this.nose.z), m = this.P.shaft.inner(Math.atan2(this.nose.z, this.nose.x), this.nose.y) - (this.mood === 'lunge' ? 3 : 6); if (r > m) { this.nose.x *= m / r; this.nose.z *= m / r; } }
    const low = this.P.floor + 2.9; if (this.nose.y < low) this.nose.y = low; const st = Math.hypot(this.nose.x, this.nose.z); if (this.nose.y < this.P.floor + 9 && st < 4) { this.nose.x *= 4 / Math.max(st, 0.1); this.nose.z *= 4 / Math.max(st, 0.1); } this.nose.y = Math.min(this.nose.y, this.p.top - 5);
  }
  private wound(n: number, at: V3, head: boolean) {
    const e = this.body; if (!e || this.mood === 'gone' || this.mood === 'leave') return; const open = head && e.jaw > 0.55, k = open ? 3 : head ? 0.8 : 0.3; this.hp -= n * k; e.hurt = open ? 1 : 0.35; this.p.bubble(at, open ? 14 : 4, 0.5, 0.02); this.rouse(1);
    if (this.hp <= 0) { this.to('leave'); this.cross = 0; e.jaw = 0.6; this.p.c.audio.beast('shriek', 1, 4); this.p.c.audio.song(1, 2.4, this.o.seed); this.p.c.shake(0.8); this.o.gone(); return; }
    if (open && this.mood === 'tell' && (this.sore += n * k) > 210) { this.sore = 0; this.to('past'); this.p.c.audio.beast('shriek', 0.9, 3); this.p.c.say('It thinks better of it', 'The inside of the mouth is the only soft part'); }
  }
  /** Out of the way of its sides, site metres. True if somebody was moved. */
  shove(p: V3): boolean {
    const e = this.body; if (!e || this.mood === 'gone' || this.mood === 'lunge') return false; const q = V(p.x, p.y + 1, p.z), { d, i } = e.near(q); if (d > 0.5) return false;
    const a = e.spine[i]!, b = e.spine[Math.min(i + 1, e.spine.length - 1)]!, l = V().copy(b).sub(a), t = clamp(V().copy(q).sub(a).dot(l) / l.lengthSq(), 0, 1), o = V().copy(q).sub(V().copy(a).addScaledVector(l, t)); if (o.lengthSq() < 1e-4) o.set(0, 1, 0); p.addScaledVector(o.normalize(), Math.min(0.6, 0.5 - d)); return true;
  }
  dispose() { this.body?.dispose(); }
}
