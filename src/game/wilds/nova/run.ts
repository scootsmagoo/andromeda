import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../core/math';
import { lookQuat, type Flight, type FlightInput } from '../../flight';
import { RUN, WORTH, chase, course, verdict, winding, type Lump, type Rib } from './plan';
import { AFTER, DOT, RUN as SAY } from './words';
import { BOATS_N, GOLD, V, WARM, type Sight, type V3 } from './bits';
import type { Nova } from './index';

const a = V(), b = V(), d = V(), e = V(), X = V(1, 0, 0), UP = V(0, 1, 0), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
/** The film of it going: when it starts to fall in, when it is gone, when it is back, and when they have the ship again. */
const FALL = 1.1, GONE = 2.5, BANG = 3.8, GO = 6.6;
/** Afterwards: when the white is all there is, and when it is over. */
const WHITE = 1.1, END = 15.5;
interface Mate { /** Ahead, to the side and up, from the middle of the way where the ship is: now, and where it means to be. */ o: V3; to: V3; seed: number }

/** Out, with everybody, and the star coming after. X is the way out; what the way does to the side is along Z, and up is up. */
export class Escape {
  readonly start = V(RUN.from, 0, 0); filming = false; private film: 'fall' | 'pass' | '' = ''; private t = 0; private front = 0; private lead = 7000; private ribs: Rib[]; private lumps: Lump[]; private mates: Mate[] = []; private surge = 0; private slow = 0; private clock = 0; private hits = 0; private beat = 0; private drum = 0; private told = 0; private again = false; private white = 0; private sGone = 0; private flow = 0; private back = 0; private next = 0; private hush = false;
  heat = 0; sparks = 1; blow = 260; loud = 0; sun = 1;
  constructor(private n: Nova) { const c = course(n.c.spot.seed); this.ribs = c.ribs; this.lumps = c.lumps; }
  get still() { return this.film !== 'fall' || this.t > 0.2; }
  get k() { return clamp((this.n.me.x - RUN.from) / (RUN.to - RUN.from), 0, 1); }
  /** The middle of the way, so far along it. */
  private way(s: number, out: V3) { winding(s, e); return out.set(s, e.y, e.x); }

  begin(again: boolean) {
    const n = this.n, c = n.c; this.again = again; this.film = 'fall'; this.filming = true; this.t = 0; this.clock = 0; this.hits = 0; this.front = RUN.from - 7000; this.lead = 7000; this.surge = this.slow = 0; this.told = 0; this.next = 0; this.drum = 0; this.hush = false; this.white = 0; this.flow = 0;
    if (again) { n.stand(true); n.star.u.uAge.value = 1; n.burst.cloud.mesh.visible = false; n.isles.forEach((t) => { t.p.copy(t.slot); t.q.setFromUnitVectors(UP, X); }); n.placeLamp(V(36.4e3, 1100, -700), 1); this.fixed(); }
    for (const t of n.isles) { if (t.how !== 'out') t.p.lerp(t.slot, 0.9); t.how = 'out'; t.burn = 0.4; }
    c.put(n.world(a.copy(this.start)), n.world(b.copy(this.start).addScaledVector(X, 1e4)), 240); this.mates = [];
    const mate = (p: V3, x: number, z: number, y: number) => this.mates.push({ o: V(p.x - RUN.from, p.y, p.z), to: V(x, y, z), seed: this.mates.length * 1.7 });
    ([[1500, 1900, 500], [500, -2150, -700], [-500, 2300, -900], [2600, -1700, 1000], [1100, 300, 2100]] as const).forEach(([x, z, y], i) => mate(n.isles[i]!.p, x, z, y)); mate(n.ferry, 800, -1000, -900); mate(a.copy(n.ferry).add(b.set(1300, 900, -1500)), 2000, 1100, -1100); mate(a.set(36.6e3, 260, 1000), 950, 520, 330); mate(n.lampP, 800, -1060, -600);
    for (let i = 0; i < BOATS_N; i++) { const w = i * 2.4, r = 430 + ((i * 7) % 11) * 95; a.set(36.9e3, ((i * 5) % 8 - 3.5) * 380, (i % 8 - 3.5) * 620); mate(a, 500 + ((i * 5) % 13) * 240, Math.cos(w) * r, Math.sin(w) * r * 0.8); }
  }
  /** The great things that are still about, put back where they stood. */
  private fixed() { const n = this.n; n.rebuild(); }
  private litter() {
    const n = this.n; n.stand(false); n.hoop.mesh.visible = true; for (let i = 0; i < n.hoop.n; i++) n.hoop.hide(i); for (let i = 0; i < n.rocks.n; i++) n.rocks.hide(i); for (let i = 0; i < n.rubble.n; i++) n.rubble.hide(i); n.star.arched = false; let h = 0, r = 0, k = 0;
    this.slots = this.lumps.map((l) => { if (l.kind === 'hoop') return h < n.hoop.n ? h++ : -1; if (l.kind === 'rock') { if (r >= n.rubble.n) return -1; n.rubble.seed(r, l.seed, false); return r++; } n.rocks.seed(k, l.seed, true); return k++; });
  }
  private slots: number[] = [];

  update(dt: number) {
    const n = this.n, c = n.c, B = n.burst; this.t += dt; if (this.film === 'fall') this.falling(dt); else if (this.film === 'pass') this.passing(dt); else this.running(dt);
    this.company(dt); this.white = Math.max(0, this.white - dt * (this.film === 'pass' ? 0.75 : 1.5)); B.w.uWhite.value = this.white; if (c.flying) c.input.eat('KeyX');
  }
  private falling(dt: number) {
    const n = this.n, c = n.c, t = this.t, t0 = t - dt, at = (x: number) => t >= x && t0 < x, u = n.star.u, B = n.burst, skip = t > 0.7 && (this.again ? c.input.held('Space') : c.input.pressed('Space')); if (skip && t < BANG - 0.1) { if (t < FALL) n.noise.fall(0.3); this.t = BANG - 0.01; } else if (skip && t > BANG + 0.5) this.t = GO + 0.01;
    u.uBeat.value *= 0.9; if (at(FALL)) n.noise.fall(GONE - FALL); if (at(0.4)) n.shout(DOT, SAY.gone);
    const f = clamp((t - FALL) / (GONE - FALL), 0, 1), size = 1 - f ** 2.2 * 0.985; u.uSize.value = Math.max(0.015, size); u.uLive.value = t < GONE ? 1 + 1.4 * f : 0; n.star.arched = f < 0.12; this.blow = f > 0 && t < GONE ? -900 - 5200 * f : 260; this.sparks = 1 + f; this.heat = f * 0.7;
    B.ball.mesh.visible = t > FALL; B.b.uDark.value = t < BANG ? 0.97 * smoothstep(GONE - 0.35, GONE + 0.08, t) * 0.88 : 0; B.b.uSpark.value = t > GONE - 0.1 && t < BANG ? 0.5 + 0.35 * Math.sin(t * 60) * smoothstep(BANG - 0.5, BANG, t) + 1.6 * smoothstep(BANG - 0.16, BANG, t) : 0; this.sun = t > GONE && t < BANG ? 0.05 : 1;
    if (t > GONE && !this.hush && t < BANG) { this.hush = true; n.noise.hush(true); } if (t >= BANG && t0 < BANG) { this.hush = false; n.noise.hush(false); n.noise.bang(); this.white = 0.9; c.shake(1.3); n.stand(false); B.wall.mesh.visible = false; n.shout(DOT, SAY.bang); }
    if (t > BANG) { const s = t - BANG; B.b.uR.value = 1.2 + 31 * (1 - Math.exp(-s * 0.72)); B.b.uDisc.value = 3 + 26 * s; B.b.uHot.value = Math.max(0.55, 1 - s * 0.1); this.loud = clamp(s / 2, 0, 1) * 0.8; this.blow = 4200; this.sparks = 1.6; this.heat = 1; c.shake(dt * 1.6); if (s > 1.25 && s - dt <= 1.25) { c.shake(0.9); n.noise.thud(1); } } else { B.b.uR.value = 0; B.b.uDisc.value = 0; }
    if (this.t > GO) this.off();
  }
  /** Theirs again, with all of it behind them. */
  private off() {
    const n = this.n, c = n.c, B = n.burst; this.film = ''; this.filming = false; this.t = 0; this.clock = 0; B.ball.mesh.visible = false; B.b.uR.value = 0; B.wall.mesh.visible = true; this.white = 0.8; this.litter(); n.star.seen = false; const f = c.flight; this.front = n.me.x - 7200; f.vel.copy(n.dir(a.copy(X))).multiplyScalar(1700); f.throttle = 1; n.noise.roar(); c.say('Outrun it', 'Hold boost, and ride the wakes of the boats'); B.course(X, V(0, 0, 1), UP);
  }
  private running(dt: number) {
    const n = this.n, c = n.c, me = n.me, B = n.burst.w, s = me.x, k = this.k; this.clock += dt; this.way(s, a); const off = b.copy(me).sub(a); this.surge = Math.max(0, this.surge - dt); this.slow = Math.max(0, this.slow - dt);
    this.front += chase(k, this.lead) * dt; if (this.front < s - 15e3) this.front = s - 15e3; this.lead = s - this.front;
    if (this.lead < 420 || off.length() > 15e3) this.broken();
    const g = clamp(this.lead / 1000, 0.3, 15), last = smoothstep(0.86, 1, k), puff = 0.5 + 0.5 * Math.sin(this.clock * 1.7); this.flow += dt * (9 + 5 * puff); B.uGap.value += (g - B.uGap.value) * damp(4, dt); B.uA.value = 1.15 + B.uGap.value * 0.62 + 0.25 * puff + 3 * last; B.uRim.value = 27 + 4 * puff - 9 * last; B.uFlow.value = this.flow; B.uPower.value = (0.82 + 0.16 * puff) * (1 - 0.25 * last); B.uO.value.set(clamp(off.z / 4200, -1.4, 1.4), clamp(off.y / 4200, -1.4, 1.4)); void d;
    const hurry = clamp(1.15 - this.lead / 7500, 0, 1); this.loud = 0.35 + 0.65 * hurry; this.heat = 1; this.sparks = 1.5; this.blow = 5200; this.sun = 0.35; c.shake(dt * (0.25 + 1.1 * hurry * hurry)); if ((this.beat -= dt) < 0) { this.beat = lerp(0.42, 0.27, Math.max(hurry, k * 0.8)); n.noise.drum(this.drum++, Math.max(hurry, k)); }
    // Wakes to ride. Going through one is a push in the back.
    const G = n.glints; for (let i = this.next; i < this.ribs.length; i++) { const r = this.ribs[i]!; if (r.z < s) { if (i === this.next) { this.next++; if (Math.hypot(me.z - r.x, me.y - r.y) < r.r + 130) { this.surge = 2.9; n.noise.surge(); c.shake(0.3); } } continue; } const far = r.z - s; if (far > 26e3) break; a.set(r.z, r.y, r.x); const lit = i === this.next ? 2.6 : 1.1, p = i ? this.ribs[i - 1]! : null; for (let j = 0; j < 3; j++) { d.set(r.z - 240 + j * 240, r.y, r.x); G.ring(d, X, r.r * (1 - 0.05 * j), 6, j === 1 ? GOLD : [0.5, 0.85, 1], lit * (j === 1 ? 1 : 0.55), 28, this.clock * (j - 1), 7); } if (p) G.dash(d.set(Math.max(p.z, s + 200), lerp(r.y, p.y, clamp(far / (r.z - p.z), 0, 1)), lerp(r.x, p.x, clamp(far / (r.z - p.z), 0, 1))), a, 7, [0.5, 0.85, 1], 0.7, 1 - ((this.clock * 1.3) % 1)); }
    this.wreckage(dt, s); const lines: [number, string][] = [[0.07, SAY.early[0]!], [0.18, SAY.early[1]!], [0.34, SAY.mid[0]!], [0.48, SAY.mid[1]!], [0.64, SAY.mid[2]!], [0.8, SAY.late[0]!], [0.92, SAY.late[1]!]]; const L = lines[this.told]; if (L && k > L[0]) { this.told++; n.shout(DOT, L[1]); }
    if (s > RUN.to) { this.film = 'pass'; this.filming = true; this.t = 0; this.sGone = this.clock; n.noise.roar(); }
  }
  /** Caught. It costs some hull and some time, and they are thrown out in front of it. */
  private broken() { const n = this.n, c = n.c, s = Math.min(n.me.x + 1500, RUN.to - 2000); this.hits++; c.hurt(13, c.at); c.shake(1.4); n.noise.thud(1); n.noise.roar(); this.white = 1; n.shout(DOT, SAY.hit); this.way(s, a); this.way(s + 6000, b); c.put(n.world(a.clone()), n.world(b.clone()), 1900); c.flight.throttle = 1; n.local(c.here, n.me); this.front = s - 5600; this.lead = 5600; while (this.ribs[this.next] && this.ribs[this.next]!.z < s) this.next++; }
  bumped(speed: number) { if (this.slow > 0.4) return; this.slow = 0.9; if (speed > 300) this.n.c.hurt(5, this.n.c.at); }
  private wreckage(dt: number, s: number) {
    const n = this.n, G = n.glints, t = this.clock; n.rocks.u.uBlow.value = 1.15 + 0.3 * Math.sin(t * 3); void dt; this.lumps.forEach((l, i) => {
      const k = this.slots[i]!; if (k < 0) return; const far = l.z - s, seen = far > -14e3 && far < (l.kind === 'dust' ? 90e3 : 24e3); a.set(l.z, l.y, l.x); const lot = l.kind === 'hoop' ? n.hoop : l.kind === 'rock' ? n.rubble : n.rocks; if (!seen) { lot.hide(k); return; }
      q0.setFromEuler(E.set(t * l.spin + i, t * l.spin * 0.7 + i * 2, i)); if (l.kind === 'hoop') { n.hoop.put(k, a, q0, l.r / 620); n.hoop.look(k, 0, (i * 7) % 3 ? 0.2 : 1, l.seed, 0.85); } else if (l.kind === 'rock') n.rubble.put(k, a, q0, l.r); else n.rocks.put(k, a, q0, l.r);
      if (l.kind === 'dust') { /* The light takes the dust off them in streamers. */ for (let j = 0; j < 16; j++) { const w = j * 2.4, c = Math.cos(w), z = Math.sin(w), h = 0.9 + ((j * 5) % 7) * 0.025; b.set(l.z + l.r * 0.3, l.y + c * l.r * h, l.x + z * l.r * h); d.copy(b); d.x += l.r * (1.3 + ((j * 3) % 5) * 0.6); d.y += c * l.r * 0.55; d.z += z * l.r * 0.55; G.line(d, b, l.r * 0.07, WARM, 0.9 + 0.15 * Math.sin(t * 5 + j), 1); } }
      else if (far > 0 && far < 9000) { b.copy(a); b.x += 900; G.line(b, a, l.r * 0.5, WARM, 0.5, 1); G.glare(a, l.r * 1.5, WARM, 0.5); }
    });
  }
  /** Everybody who got out, alongside. */
  private company(dt: number) {
    const n = this.n, s = this.film === 'fall' ? RUN.from + (n.me.x - RUN.from) : n.me.x, go = this.film === 'fall' ? 0 : damp(0.55, dt), slot = (i: number, out: V3) => { const m = this.mates[i]!; m.o.lerp(m.to, go); const x = s + m.o.x + (this.film === 'fall' ? 0 : 160 * Math.sin(this.clock * 0.5 + m.seed)); this.way(x, out); out.y += m.o.y + 26 * Math.sin(this.clock * 0.9 + m.seed * 2); out.z += m.o.z + 34 * Math.sin(this.clock * 0.7 + m.seed * 3); return out; }, fast = this.film !== 'fall' || this.t > BANG;
    if (this.film === 'pass' && this.t > WHITE) return; n.isles.forEach((t, i) => { slot(i, t.p); t.burn += ((fast ? 1.6 : 0.3) - t.burn) * damp(2, dt); this.dirAt(t.p.x, d).addScaledVector(UP, 0.06 * Math.sin(this.clock + i)); q0.setFromUnitVectors(a.copy(UP).applyQuaternion(t.q), d.normalize()).multiply(t.q); t.q.slerp(q0, damp(1.5, dt)); });
    const G = n.glints, hull = (i: number, set: (p: V3, q: THREE.Quaternion) => void) => { slot(i, a); this.dirAt(a.x, d); lookQuat(d, UP, q1); set(a, q1); }; for (let i = 0; i < 2; i++) hull(5 + i, (p, q) => { n.ferries.put(i, p, q, i ? 0.8 : 1); n.ferries.look(i, 1, 1, 0.2, 0); G.glare(b.copy(p).addScaledVector(X, i ? -235 : -294), 150, [0.5, 0.75, 1], 2); }); hull(7, (p, q) => { n.bus.put(0, p, q, 1.6); n.bus.look(0, 1, 1, 0.3, 0); for (const k of [-1, 1]) G.glare(b.copy(p).add(d.set(-52, -6, k * 17)), 44, [0.5, 0.75, 1], 2.2); });
    slot(8, a); n.placeLamp(a, 1); n.lampQ.setFromUnitVectors(UP, X); n.house.put(0, n.lampP, n.lampQ); if (this.film !== 'fall') { slot(5, d); G.line(b.copy(a).addScaledVector(X, 130), d.addScaledVector(X, -285), 2, GOLD, 1); } G.glare(b.copy(a).addScaledVector(X, 82), 110, GOLD, 2.2);
    for (let i = 0; i < BOATS_N; i++) { slot(9 + i, a); this.dirAt(a.x, d); n.placeBoat(i, a, e.copy(d).clone(), UP, fast ? 1.5 : 0.3); if (fast) { b.copy(a).addScaledVector(d, -260); G.line(b, a, 7, [0.5, 0.8, 1], 1.2, 1); } }
  }
  private dirAt(x: number, out: V3) { this.way(x + 900, out); const w = this.way(x, wv); return out.sub(w).normalize(); }

  /** It goes by, and there is nothing left of it but light. */
  private passing(dt: number) {
    const n = this.n, c = n.c, B = n.burst, t = this.t, t0 = t - dt, at = (x: number) => t >= x && t0 < x; if (t < WHITE) { this.white = Math.max(this.white, smoothstep(0, WHITE * 0.85, t)); B.w.uGap.value = Math.max(0.25, B.w.uGap.value - dt * 9); B.w.uA.value = Math.max(0.4, B.w.uA.value - dt * 3); this.flow += dt * 22; B.w.uFlow.value = this.flow; this.loud = 1; c.shake(dt * 2); return; }
    if (t0 < WHITE) { this.white = 1.2; n.rubbleOff(); n.stage = 'run'; B.cloud.mesh.visible = true; n.after.lay(); const p = a.set(50e3, 7.5e3, 9e3); c.put(n.world(p), c.at.clone(), 90); c.flight.throttle = 0.15; this.loud = 0; this.sparks = 0.3; this.heat = 0; this.blow = 160; this.sun = 1; c.combat.shield = c.deals.stats.shield; c.deals.fitout.hull = Math.max(c.deals.fitout.hull, 0.5); }
    B.wall.mesh.visible = this.white > 0.02; B.w.uPower.value = 0; B.w.uRim.value = 0.01; B.n.uPower.value = smoothstep(WHITE, 4, t); B.n.uGrown.value = lerp(0.42, 1, 1 - Math.exp(-(t - WHITE) * 0.3)); if (at(1.7)) n.noise.dawn(); if (at(4.2)) n.shout(...AFTER.quiet); if (at(7.2)) n.shout(...AFTER.look);
    if (at(10.6) && !c.has('over')) c.finish(); if (t > END || (t > 3 && c.input.held('Space'))) this.end();
  }
  private end() {
    const n = this.n, c = n.c, B = n.burst, time = this.sGone, best = c.best('run'), first = best === null; if (!c.has('over')) c.finish(); this.film = ''; this.filming = false; B.wall.mesh.visible = false; B.n.uGrown.value = B.n.uPower.value = 1; n.stage = 'after'; n.after.settle(); if (first || time < best) c.setBest('run', time);
    const won = Object.keys(WORTH).reduce((s, j) => s + (c.best(`w-${j}`) ?? 0), 0); n.wait(1.5, () => c.announce(`${time.toFixed(1)} seconds`, this.again ? (first || time < best ? 'A new best time for the escape' : `Your best escape is ${best.toFixed(1)}`) : `${verdict(won)}. ${this.hits ? `It caught you ${this.hits === 1 ? 'once' : this.hits === 2 ? 'twice' : `${this.hits} times`}` : 'It never touched you'}`, 7)); n.wait(5, () => n.shout(DOT, AFTER.dot, 'after')); if (!this.again) n.wait(4, () => c.pay(6000 + won * 150, 'From five towns, in small change'));
  }

  // ------------------------------------------------------------------ what the game asks
  /** What the light behind them does to everything in front of it. Ships are lit by how far off the middle is, so that is taken out again. */
  light(o: THREE.Color) {
    const r = Math.max(this.n.far, 1e4), k = 1 / (0.05 + Math.min(1e4 / r, 0.95) ** 1.25), t = this.t; if (this.film === 'fall') { if (t < GONE) { const f = clamp((t - FALL) / (GONE - FALL), 0, 1); o.setRGB(11, 5.5 + 3 * f, 2.6 + 5 * f).multiplyScalar(1.3 * (1 - f ** 4)); } else if (t < BANG) o.setRGB(0.25, 0.3, 0.45); else o.setRGB(13, 9.5, 6.5).multiplyScalar(k * 0.75 * Math.min(1, (t - BANG) * 6)); return; }
    if (this.film === 'pass' && t > WHITE) { o.setRGB(2.4, 3.3, 5.2).multiplyScalar(1.6); return; } o.setRGB(12.5, 6.6, 3).multiplyScalar(k * (0.62 + 0.5 * clamp(1 - this.lead / 7000, 0, 1) + 0.08 * Math.sin(this.clock * 11)));
  }
  limit() { return 745 * (1 + 0.55 * smoothstep(0, 0.8, this.surge)) * (this.slow > 0 ? 0.5 : 1); }
  gap_(l: V3) { let g = Infinity; for (const o of this.lumps) { if (Math.abs(o.z - l.x) > 12e3) continue; const r = Math.hypot(l.x - o.z, l.y - o.y, l.z - o.x) - o.r * (o.kind === 'hoop' ? 0.62 : o.kind === 'dust' ? 1.02 : 0.95); if (r < g) g = r; } return g; }
  gap(l: V3) { return this.film ? Infinity : this.gap_(l); }
  steer(dt: number, _i: FlightInput, f: Flight) {
    if (this.film === 'fall') { const n = this.n, t = this.t; this.way(n.me.x + 4000, a); f.vel.lerp(n.dir(b.copy(X), d).multiplyScalar(t < BANG ? 90 : 1100), damp(t < BANG ? 1 : 1.5, dt)); f.pos.addScaledVector(f.vel, dt); lookQuat(n.dir(X, d), n.dir(UP, e), q0); f.quat.slerp(q0, damp(3, dt)); return true; }
    if (this.film === 'pass') { f.pos.addScaledVector(f.vel, dt); return true; } return false;
  }
  camera(p: V3, q: THREE.Quaternion, dt: number) {
    const n = this.n, c = n.c; if (this.film === 'fall') {
      // In front of everybody, looking back past them at it. As it comes, the picture is pulled along.
      const t = this.t, k = smoothstep(0, GONE, t), s = Math.max(0, t - BANG); a.copy(n.me).add(b.set(520 + 260 * k, 62 + 40 * k, -130 - 60 * k)); n.world(a, p); n.world(b.set(0, 1200 * (1 - k), 0), d); lookQuat(d.sub(p).normalize(), n.dir(UP, e), q); if (t > GO - 0.5) { void s; } return t > BANG ? 64 + 8 * s : lerp(54, 46, k);
    }
    if (this.film === 'pass') { if (this.t < WHITE) return 84; const k = smoothstep(WHITE, END, this.t); this.n.world(a.copy(n.me).add(b.set(150 - 20 * k, 34 + 26 * k, 62 - 110 * k)), p); n.world(b.set(0, -900 + 900 * k, 0), d); lookQuat(d.sub(p).normalize(), n.dir(UP, e), q); return 66 - 6 * k; }
    const look = c.input.held('KeyX') ? 1 : 0; this.back += (look - this.back) * damp(14, dt); const f = c.flight, R = c.me.radius; if (this.back > 0.5) { d.set(0, 0, -1).applyQuaternion(f.quat); e.set(0, 1, 0).applyQuaternion(f.quat); p.copy(f.pos).addScaledVector(d, 60 + R * 3).addScaledVector(e, 10 + R * 0.7); lookQuat(d.negate(), e, q); return 82; }
    return 70 + 14 * smoothstep(0, 1, this.surge) + 6 * clamp(1 - this.lead / 7000, 0, 1);
  }
  held() { return this.filming ? 'Wait a moment' : 'The star is right behind you. Press L to give up'; }
  act() { return this.film ? null : this.again ? { label: 'Give up', do: () => { const n = this.n; this.film = ''; this.filming = false; n.burst.wall.mesh.visible = false; n.rubbleOff(); n.after.lay(); n.stage = 'after'; n.after.settle(); n.c.put(n.world(a.set(33e3, 1500, 1200)), n.world(n.ferry), 120, true); } } : { label: 'Give up', do: () => { const n = this.n, c = n.c; n.burst.wall.mesh.visible = false; n.burst.w.uWhite.value = 0; n.rubbleOff(); n.noise.hush(false); n.back(); c.put(n.world(a.copy(this.start).add(b.set(5200, 900, -2600))), n.world(this.start), 120, true); c.say('The lamp can hold it a little longer', 'Go back to the front of the convoy when you are ready'); } }; }
  prompts(): [string, string][] { return this.film === 'pass' ? [['Space', 'Skip']] : this.film === 'fall' ? (this.t > 0.7 ? [['Space', 'Skip']] : []) : [['Shift', 'Boost'], ['X', 'Look back']]; }
  goal() { return this.film ? null : { title: 'Outrun it', step: `${(Math.max(0, RUN.to - this.n.me.x) / 1000).toFixed(0)} km to safety. It is ${(this.lead / 1000).toFixed(1)} km behind you` }; }
  private m0 = V();
  sights(l: Sight[]) { if (this.film) return; const r = this.ribs[this.next]; if (r) l.push({ key: 'wild:nova-wake', pos: this.n.world(a.set(r.z, r.y, r.x), this.m0), label: 'Wake', css: '#9fd4ff', edge: true }); else l.push({ key: 'wild:nova-safe', pos: this.n.world(this.way(RUN.to + 4000, a), this.m0), label: 'Safety', css: '#8fffb0', edge: true }); }
  dispose() { if (this.hush) this.n.noise.hush(false); }
}
const E = new THREE.Euler(), wv = V();
