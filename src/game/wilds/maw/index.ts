import * as THREE from 'three';
import { clamp, damp, saturate, smoothstep } from '../../../core/math';
import { spend } from '../../../core/spare';
import { Lens } from '../../../render/wilds/maw-lens';
import { Below, Hoops, Lamp, hauler, Line, Passers, Sparks } from '../../../render/wilds/maw-bits';
import { RUN, Rubble } from '../../../render/wilds/maw-rubble';
import { Floating } from '../../../render/stationkit';
import { lookQuat, type Flight, type FlightInput } from '../../flight';
import type { WildCtx, Wonder, WonderMaker } from '../kit';
import { Dials } from './dials';
import { MawSound } from './sound';
import * as say from './words';
import { DISC, RIVER, RS, SLOPE, THROW, WAVE, YEAR, alongRiver, angle, climb, crest, pull, rate, river, span, surface, swing, type Big } from './well';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), c3 = V(), d3 = V(), q0 = new THREE.Quaternion();
/** Metres a second at full throttle where nothing pulls, seconds of burn in a tank, and what a burn does, metres a second each second. */
const CRUISE = 1500, TANK = 4.2, BURN = 1250;
/** Heights at which a throw is measured, `h`. */
const MARKS = [8.2, 10.6, 13.2, 16, 19.4] as const;
const HOOPS = 11, CLIMB = 25.5;
const NEED = { throw: 4000, iron: 5, ride: 14 } as const;
const IRONS = [0.13, 0.3, 0.46, 0.63, 0.8] as const;
type Job = 'throw' | 'iron' | 'surf' | 'fetch' | 'done';
type Mode = 'free' | 'climb' | 'inside' | 'spat' | 'home';
const tell = (v: number) => `${(v / 1000).toFixed(1)} km/s`;

/** How it lies: nearly edge on to whoever comes to it by the usual way, and a little aslant. */
function lie(c: WildCtx, q: THREE.Quaternion) {
  const p = c.world.planets.find((o) => o.def.id === c.spot.planet) ?? c.world.planets[0]!, out = c.at.clone().sub(p.pos).normalize(); out.y += 0.3; out.normalize();
  const up = V(0, 1, 0).addScaledVector(out, -out.y).normalize().applyAxisAngle(out, 0.24).multiplyScalar(Math.cos(0.15)).addScaledVector(out, Math.sin(0.15)), x = out.clone().addScaledVector(up, -out.dot(up)).normalize();
  return q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, x.clone().cross(up)));
}

class Maw implements Wonder {
  ready = false; readonly calm = true;
  /** Down here there is no outside: nothing beyond the black is pointed out through it. */ get shut() { return this.mode === 'inside' || this.mode === 'climb' || (this.mode === 'free' && this.h < 4.5); }
  readonly quat = new THREE.Quaternion(); private inv = new THREE.Quaternion();
  private scene: Floating; private fx: Floating; private lens: Lens; private rubble: Rubble; private sparks!: Sparks; private hoops!: Hoops; private passers!: Passers; private lamp!: Lamp; private line!: Line; private below!: Below; private dials: Dials; private sound: MawSound;
  private work: (() => void)[] = [];
  /** The ship, the Maw's own axes, metres; how far out, `h`; and how fast. */
  readonly at = V(); h = 99; private speed = 0; private vel = V();
  mode: Mode = 'free'; private t = 0; private tick = 0;
  private burn = 1; private heat = 0; private burnt = 0; private own = 0; private out = 0; private idle = 0; private spin = 0; private turned = 0;
  private big: Big = { at: 0, high: 0 }; private gone: number;
  private dive = { low: 99, on: false }; private throwing: { next: number; score: number; hit: number } | null = null; private guide = V(); private aimed = false;
  private ride = 0; private rode = 0; private riding = 0;
  private him = { at: V(), vel: V(), hold: 0, line: 0, heard: 0, tow: false, quat: new THREE.Quaternion() }; private hop = 0; private trial = false; private spurt = 0; private top = 0; private look = 0;
  private lines: { s: say.Said; at: number }[] = []; private clock = 0; private hint = '';
  private track: { p: V3; q: THREE.Quaternion }[] = []; private trackT = 0; private ghost: THREE.Object3D | null = null; private caught = 0; private skip = false; private shot = 0;
  private iron: number; private stretch = 0; private wore = 0; private near = 1e9; private wave = V(); private lamps = false;

  constructor(private c: WildCtx) {
    lie(c, this.quat); this.inv.copy(this.quat).invert(); const w = c.world;
    this.scene = new Floating(w, c.at); this.fx = new Floating(w, c.at); for (const g of [this.scene, this.fx]) g.quaternion.copy(this.quat); w.scene.add(this.scene); w.fx.add(this.fx);
    this.lens = new Lens(w, c.at); this.lens.quat.copy(this.quat); this.rubble = new Rubble(w, this.scene, this.fx, c.spot.seed); this.dials = new Dials(); this.sound = new MawSound(c.audio);
    this.gone = c.best('gone') ?? 0; this.iron = IRONS.filter((_, i) => c.has(`iron${i}`)).length; this.him.at.copy(HIM);
    let big: ReturnType<typeof hauler>; this.work.push(
      () => { this.sparks = new Sparks(w, this.fx); this.hoops = new Hoops(w, this.fx); this.passers = new Passers(w, this.fx); this.line = new Line(w, this.fx); },
      () => { big = hauler(); },
      () => { this.lamp = new Lamp(w, this.scene, this.fx, c.spot.seed, big); const p = V(18.6, 3.4, 6.4).multiplyScalar(RS); this.lamp.place(p, q0.setFromUnitVectors(V(0, 1, 0), V(0.1, 1, -0.06).normalize())); this.lamp.supper.visible = !c.has('over'); },
      () => { this.below = new Below(w, this.scene, this.fx, w.sky.cube.texture, { value: 0 }); },
    );
    if (c.has('over')) this.settleHim();
  }
  get job(): Job { const c = this.c; return c.has('over') ? 'done' : !c.has('thrown') ? 'throw' : !c.has('iron') ? 'iron' : !c.has('surfed') ? 'surf' : 'fetch'; }
  private world(p: V3, out = V()) { return out.copy(p).applyQuaternion(this.quat).add(this.c.at); }
  private local(p: V3, out = V()) { return out.copy(p).sub(this.c.at).applyQuaternion(this.inv); }
  private settleHim() { this.him.at.set(0, 0, 0); }
  private queue(l: readonly say.Said[], wait = 0) { let t = Math.max(this.clock + wait, ...this.lines.map((q) => q.at + q.s[2])); for (const s of l) { this.lines.push({ s, at: t }); t += s[2]; } }
  private quiet() { return !this.lines.length; }

  // ------------------------------------------------------------------ every frame
  update(dt: number, c: WildCtx) {
    this.clock += dt; this.tick += dt;
    if (!this.ready) { this.rubble.build(); if (this.rubble.ready && !spend(5, () => { this.work.shift()?.(); return !this.work.length; })) return; if (!this.rubble.ready || this.work.length) { this.lens.set(c.time, this.big, 0, 0, 0, 0.16); return; } this.ready = true; }
    const T = c.time; this.local(c.here, this.at); this.h = this.at.length() / RS; this.vel.copy(c.flight.vel).applyQuaternion(this.inv); this.speed = this.vel.length();
    this.near = this.at.distanceTo(this.him.at); const inside = this.mode === 'inside';
    this.tock(dt); /* Somebody on the radio does not stop anybody falling. */ if (c.flying || c.talk.isOpen || this.mode !== 'free' || this.h < 1.03) this.play(dt); this.speak();
    // The great wave, if there is one.
    if (this.mode === 'climb') { this.big.high += (0.62 - this.big.high) * damp(1.2, dt); } else this.big.high *= Math.exp(-dt * 0.5);
    const eye = this.local(c.cam, a).clone(), lr = Math.log(this.rate), blue = saturate(lr / 17), turn = 0.02 * lr ** 1.6; this.spin = (this.spin + turn * dt) % (Math.PI * 2); this.turned = (this.turned + (0.011 + turn * 1.3) * dt) % (Math.PI * 2);
    this.lens.on = !inside; this.lens.set(T, this.big, Math.min(0.42, turn * 0.17) * smoothstep(1.2, 4, lr), this.spin, blue, this.mode === 'spat' ? 0.9 : 0.16);
    const sun = d3.copy(c.world.nearest.sunDir).applyQuaternion(this.inv).clone(); this.rubble.update(T, sun, eye, this.at, alongRiver(this.at.x, this.at.z));
    if (c.has('over') || this.mode === 'climb' || this.mode === 'home') spend(3, () => this.lamp.grow());
    this.lamp.update(T, dt, this.spin * 4); this.eye.copy(eye); this.lamp.shown = !this.behind(this.lamp.at); this.him.quat.slerp(this.facing(), damp(1.5, dt)); this.lamp.supper.position.copy(this.him.at); this.lamp.supper.quaternion.copy(this.him.quat); this.lamp.supper.visible = !inside && (this.mode !== 'climb' || !this.trial);
    if (inside) this.below.update(dt, T, eye, saturate(this.t / FALLS), this.quat);
    this.scenery(dt, eye); this.hoops.update(T, dt); this.passers.update(eye, this.turned, clamp((0.011 + turn * 1.3) * 0.4, 0.006, 3.5), this.h, inside ? 0 : 0.55 + 0.9 * blue);
    if (this.him.line > 0.01 || this.him.tow) { const to = c.group.position; this.local(d3.copy(to).add(c.world.camPos), b); this.line.set(b, this.him.at, c3.copy(this.vel).multiplyScalar(-0.004).clampLength(0, 26), this.him.tow ? 1 : smoothstep(0, 1, this.him.line), this.mode === 'climb' ? 0.8 : 0.1, T); } else this.line.m.visible = false;
    const deep = smoothstep(9, 1.1, this.h), fire = this.inFire() * (1 - smoothstep(0, 1500, Math.abs(this.alt)));
    this.sound.update(this.clock, inside ? 0.9 : c.far < 90e3 ? deep : 0, Math.max(fire, this.big.high * 0.9), saturate(this.speed / 9000), this.rate);
    this.dials.set(c.flying && this.h < 13 && !inside && this.mode !== 'home', this.own, this.out, this.burn, this.heat);
    // What the fire, or whatever is at the bottom, does for things that are not the ship.
    const lit = b.copy(this.him.at).multiplyScalar(-1).normalize(); this.lamp.shine(lit.applyQuaternion(this.quat).transformDirection(c.world.camera.matrixWorldInverse), 0.35 + 1.3 * smoothstep(9, 3, this.him.at.length() / RS)); if (inside) this.below.shine(c3.set(0, -1, 0).applyQuaternion(this.quat).transformDirection(c.world.camera.matrixWorldInverse));
    this.tides(dt); this.glow();
  }
  /** Metres above the fire. */
  private get alt() { const h = Math.hypot(this.at.x, this.at.z) / RS; return this.at.y - surface(h, angle(this.at.x, this.at.z), this.c.time, this.big) * RS; }
  private inFire() { const h = Math.hypot(this.at.x, this.at.z) / RS; return smoothstep(DISC.in - 0.2, DISC.in + 0.8, h) * (1 - smoothstep(DISC.out - 1, DISC.out + 0.6, h)); }
  private get rate() { return this.mode === 'inside' || this.mode === 'home' ? 1 : rate(this.h); }

  /** Two clocks. Out there it is kept for good: she who minds the Lamp gets older by it. */
  private tock(dt: number) {
    const r = this.rate, more = r * dt; if (this.h < 13 && this.mode !== 'inside') { if (this.idle > 6) { this.own = this.out = 0; } this.idle = 0; this.own += dt; this.out += more; } else this.idle += dt;
    this.gone += more - dt; this.wore += dt; if (this.wore > 4 && this.h > 5) { this.wore = 0; if (this.gone > (this.c.best('gone') ?? 0) + 60) this.c.setBest('gone', this.gone); }
  }
  /** What there is to be said, one at a time. */
  private speak() {
    const l = this.lines[0]; if (!l || this.clock < l.at || this.c.talk.isOpen) return; this.lines.shift(); const him = l.s[0] === 'him'; this.c.shout(him ? 'Captain Tull, Home by Supper' : say.minder(this.gone).name, l.s[1]);
    const k = him ? 1 - 0.55 * smoothstep(2.6, 1.3, 1 + this.near / 20e3) : 1 + 0.25 * saturate(Math.log(this.rate) / 8); for (let i = 0; i < 3; i++) this.sound.s.tone((him ? 190 : 640) * k * (1 + i * 0.12), (him ? 170 : 700) * k, 0.07, 0.035, { at: i * 0.09, type: 'square', wet: 0.3 });
  }

  // ------------------------------------------------------------------ the game of it
  private play(dt: number) {
    const c = this.c, j = this.job, H = this.hoops.all; this.t += dt;
    if (!c.has('hello') && c.far < 100e3) { c.done('hello'); this.queue(say.HELLO, 2.5); }
    if (this.mode === 'inside') return this.fall(dt);
    if (this.mode === 'climb') return this.climbing(dt);
    if (this.mode === 'home') return;
    if (this.mode === 'spat' && this.t > 5) this.mode = 'free';
    // A few seconds of where it has been, for afterwards.
    if ((this.trackT += dt) > 0.1 && this.mode === 'free') { this.trackT = 0; const o = this.track.length > 90 ? this.track.shift()! : { p: V(), q: new THREE.Quaternion() }; o.p.copy(this.at); o.q.copy(c.flight.quat).premultiply(this.inv); this.track.push(o); }
    if (this.h < 1.03) return this.swallow();
    this.heats(dt); this.surfing(dt); this.throws(dt);
    // Where to burn: over the top, on the line from here.
    const g = H[0]!, down = this.vel.dot(this.at) < 0;
    if ((j === 'throw' || j === 'done') && !this.throwing && this.h < SLOPE + 9 && this.h > 3.4 && (down || this.h > 9)) {
      if (!this.aimed || this.h > 13) { const n = b.copy(this.at).normalize(); this.guide.set(0, 1, 0).addScaledVector(n, -n.y).normalize().multiplyScalar(2.35 * RS); this.aimed = true; }
      g.on = true; g.lit = 1; g.t = 0; g.r = 620; g.at.copy(this.guide); g.n.copy(this.at).sub(this.guide).normalize(); g.css.setRGB(1, 0.62, 0.24);
    } else if (g.on && g.lit === 1 && !this.throwing) { if (this.at.distanceTo(g.at) < 2200) { g.lit = 2; g.t = 0; this.sound.s.tone(523, 784, 0.4, 0.12, { type: 'triangle', wet: 0.7 }); } else g.on = false; }
    if (this.h > 12) this.aimed = this.aimed && this.h < 14;
    if (j === 'iron') this.irons(); else for (let i = 0; i < 5; i++) H[8 + i]!.on = false;
    if (j === 'fetch') this.fetch(dt); else if (j !== 'done') this.him.heard = 0;
    if (j === 'throw' && this.h < 17 && !c.has('tip')) { c.done('tip'); this.queue(say.TIP); }
  }
  private heats(dt: number) {
    const f = this.inFire(), al = this.alt, k = f * (al < 0 ? 1 - smoothstep(600, 1500, -al) : 1 - smoothstep(150, 1000, al)), hr = this.h;
    this.heat = saturate(this.heat + (k > 0.02 ? k * (0.045 + 0.13 * smoothstep(9, 3.4, hr)) * (al < 0 ? 1.5 : 1) : -0.2) * dt); if (k > 0.3) this.c.flight.shake = Math.max(this.c.flight.shake, 0.16 * k);
    if (this.heat >= 1) { this.burnt += dt; if (this.burnt > 0.55) { this.burnt = 0; this.c.hurt(7, this.world(this.at, V()).add(b.set(0, -40, 0))); this.c.shake(0.3); this.note('hot', 'Too hot. Climb away from the fire'); } }
  }
  /** On a wave: what it takes is to be low, and where the wave is. */
  private surfing(dt: number) {
    const hx = Math.hypot(this.at.x, this.at.z) / RS, th = angle(this.at.x, this.at.z), cr = crest(hx, th, this.c.time), al = this.alt, low = this.inFire() > 0.5 && hx > 3.2 && al < 1000 && al > -500 && this.speed > 900, on = low && cr > 0.22, was = this.riding > 0.5;
    this.riding += ((on ? 1 : 0) - this.riding) * damp(on ? 5 : 2.5, dt);
    if (on) {
      this.ride += dt; this.burn = Math.min(this.c.has('surfed') || this.job === 'surf' ? 3 : 1, this.burn + dt * 0.3); if (!was && this.riding > 0.5) this.sound.s.air(300, 1500, 0.7, 0.16);
    }
    // Over the troughs between it goes in too, but slowly.
    if (low && this.job === 'surf') {
      if ((this.rode += dt * (on ? 1 : 0.4)) >= NEED.ride) { this.c.done('surfed'); this.burn = 3; this.c.announce('Tank full, three times over', 'Climb out of the fire', 4); this.sound.s.won(); this.queue(say.SURFED, 1.5); }
    }
    if (!on && this.riding < 0.2 && this.ride > 0) { if (this.ride > 6 && this.ride > (this.c.best('ride') ?? 0)) { this.c.setBest('ride', this.ride); this.c.say('Longest wave', `${this.ride.toFixed(1)} seconds`); } this.ride = 0; }
    // The nearest wave, to point at.
    const lo = Math.log(clamp(hx, 4.6, 8.6)), p = WAVE.arms * (th - WAVE.turn * this.c.time) + WAVE.wind * lo, k = Math.round(p / (Math.PI * 2)), hw = clamp(Math.exp(lo + (k * Math.PI * 2 - p) / WAVE.wind), 4, 9.6); this.wave.set(Math.cos(th) * hw, surface(hw, th, this.c.time, this.big) + 0.08, -Math.sin(th) * hw).multiplyScalar(RS);
  }
  /** Down, round, and out: how fast it comes out of it. */
  private throws(dt: number) {
    const H = this.hoops.all, out = this.vel.dot(this.at) / Math.max(this.speed, 1) / Math.max(this.at.length(), 1), D = this.dive, c = this.c;
    if (!this.throwing) {
      if (this.h < 5) { if (!D.on) { D.on = true; D.low = this.h; } D.low = Math.min(D.low, this.h); } else if (this.h > 9) D.on = false;
      if (D.on && out > 0.35 && this.h > D.low + 0.7 && this.speed > 1400) { D.on = false; this.throwing = { next: 0, score: 0, hit: 0 }; for (let i = 0; i < 5; i++) { const o = H[i + 1]!; o.on = true; o.lit = 0; o.t = 0; o.r = 820 + i * 130; this.ahead(o.at, MARKS[i]!); } this.sound.s.air(200, 3000, 1, 0.24, { soft: 0.3 }); }
      return;
    }
    const S = this.throwing, i = S.next, o = H[i + 1]!, dir = b.copy(this.vel).divideScalar(Math.max(this.speed, 1)).clone();
    for (let k = i; k < 5; k++) { const q = H[k + 1]!; q.lit = k === i ? 1 : 0; const eta = (MARKS[k]! - this.h) * RS / Math.max(this.speed, 1); if (eta > 0.35) q.at.lerp(this.ahead(c3, MARKS[k]!), damp(4, dt)); q.n.copy(dir); q.css.set(COLOURS[k]!); if (this.speed < THROW[k]!) q.css.multiplyScalar(0.4); }
    if (this.h >= MARKS[i]!) {
      const good = this.speed >= THROW[i]!, by = c3.copy(this.at).sub(o.at), off = by.addScaledVector(dir, -by.dot(dir)).length() < o.r * 1.35; o.lit = good && off ? 2 : 3; o.t = 0; o.at.copy(this.at).addScaledVector(dir, 120);
      if (good && off) { S.hit++; this.sound.s.tone(392 * 1.26 ** i, 784 * 1.26 ** i, 0.5, 0.16, { type: 'triangle', wet: 0.8 }); c.flight.shake = Math.min(1, c.flight.shake + 0.3); }
      if (++S.next === 5) { this.throwing = null; this.score(this.speed); }
    } else if (out < 0.05 || this.speed < 700) { this.throwing = null; for (let k = 1; k <= 5; k++) H[k]!.on = false; if (this.job === 'throw') this.note('slow', 'Not fast enough to get out. Burn at the lowest point, then keep climbing'); }
  }
  /** Where the way we are going gets to a height. */
  private ahead(out: V3, h: number) { const d = d3.copy(this.vel).normalize(), B = this.at.dot(d), k = B * B - this.at.lengthSq() + (h * RS) ** 2; return out.copy(this.at).addScaledVector(d, Math.max(200, -B + Math.sqrt(Math.max(0, k)))); }
  private score(v: number) {
    const c = this.c, best = c.best('throw') ?? 0, record = v > best + 1; if (record) c.setBest('throw', v); c.setBest('gone', Math.max(this.gone, c.best('gone') ?? 0)); c.announce(tell(v), record && best ? `Your best throw. It was ${tell(best)}` : best ? `Your best throw is ${tell(Math.max(best, v))}` : 'Your first throw', 4);
    if (!c.has('thrown')) { if (v >= NEED.throw) { c.done('thrown'); c.pay(4000, 'For a throw off the Maw'); this.sound.s.won(); this.queue(say.THROWN, 3); } else this.note('again', 'Go again. Get lower before you burn'); return; }
    const l = say.back(this.gone, this.out, span(this.out)); if (l && this.quiet() && this.job !== 'fetch') this.queue([l], 2.5);
  }
  private irons() {
    let k = 0; for (const s of IRONS) if (this.c.has(`iron${k++}`)) { const o = this.hoops.all[7 + k]!; if (o.on && o.lit < 2) { o.lit = 2; o.t = 0; } } else { river(s, a).multiplyScalar(RS); const d = a.distanceTo(this.at); const o = this.hoops.all[7 + k]!; o.on = true; o.lit = 1; o.t = 0; o.r = 190; o.at.copy(a); o.n.copy(river(s + 0.01, b)).multiplyScalar(RS).sub(a).normalize(); o.css.setRGB(0.4, 0.8, 1.2); if (d < 420) { this.c.done(`iron${k - 1}`); this.iron++; this.c.audio.scoop(); this.sound.s.tone(660, 990, 0.5, 0.14, { type: 'triangle', wet: 0.8 }); this.world(a, b); this.c.ord.hullHit(b, STILL, 5); if (this.iron >= NEED.iron || IRONS.every((_, i) => this.c.has(`iron${i}`))) { this.c.done('iron'); this.c.pay(3000, 'Moon iron'); this.c.announce('Enough for a line', 'Iron from the middle of a moon', 4); this.queue(say.IRON, 2); } else this.c.say('Moon iron', `${this.iron} of ${NEED.iron}`); } }
  }
  private note(key: string, text: string) { if (this.hint === key && this.t < 6) return; this.hint = key; this.t = 0; this.c.say(text); }

  // ------------------------------------------------------------------ the Home by Supper
  private fetch(dt: number) {
    const m = this.him, c = this.c, d = this.near; m.at.copy(HIM).addScaledVector(b.copy(HIM).normalize(), 24 * Math.sin(this.clock * 0.3));
    if (d < 34e3 && this.h < 5.5 && !m.heard) { m.heard = 1; this.lines.length = 0; this.queue([say.NEAR[0]!]); } if (d < 9e3 && m.heard < 2) { m.heard = 2; this.queue([say.NEAR[1]!]); } if (d < 700 && m.heard < 3) { m.heard = 3; this.queue(say.BESIDE); }
    if (m.hold) { if (d > 620) { m.hold = 0; m.line = 0; c.say('The line came off', 'Get closer and fix it again'); return; } m.line = Math.min(1, m.line + dt / 7); this.sound.s.tone(300 + 500 * m.line, 320 + 520 * m.line, 0.05, m.line % 0.08 < 0.012 ? 0.07 : 0.0002, { type: 'square', wet: 0.1 }); if (m.line >= 1) this.lift(true); }
  }
  /** Up and out, on the biggest wave there is. */
  private lift(tow: boolean) {
    const m = this.him; m.tow = tow; m.hold = 0; this.trial = !tow; this.mode = 'climb'; this.t = 0; this.hop = 0; this.spurt = 0; this.top = 0; this.look = -1; this.burn = 3; this.heat = 0; this.throwing = null; this.big.at = 0.6; this.big.high = 0; this.lines.length = 0; if (tow) this.queue(say.CLIMB, 0.8);
    const H = this.hoops.all; this.hoops.clear(); for (let i = 0; i < HOOPS; i++) { const o = H[i]!; climb(i, HOOPS, A0, Y0, o.at).multiplyScalar(RS); climb(Math.min(HOOPS - 1, i + 0.2), HOOPS, A0, Y0, o.n).multiplyScalar(RS); climb(Math.max(0, i - 0.2), HOOPS, A0, Y0, b).multiplyScalar(RS); o.n.sub(b).normalize(); o.on = true; o.r = 520 + 30 * i; o.lit = i ? 0 : 1; o.t = 0; o.css.setRGB(1, 0.75, 0.36); }
    this.c.announce('Hold W and go', 'Through the hoops, and stay ahead of the wave', 4); this.sound.s.tone(60, 34, 3.5, 0.5, { soft: 1.5 }); this.sound.s.air(90, 500, 4, 0.4, { soft: 2.5 });
  }
  private get lead() { return this.h - this.big.at; }
  private climbing(dt: number) {
    const c = this.c, H = this.hoops.all, o = H[this.hop]; if (this.look < 0 && this.t > 4.3) this.look = 0.001; this.big.at = 0.55 + (climbR(clamp((this.t - 2.2) / CLIMB, 0, 1.2)) - 0.55) * smoothstep(0, 3, this.t); if (this.t > 3) this.big.at = Math.max(this.big.at, Math.min(this.h - 0.95, this.top)); this.top = this.big.at + dt * 0.75; this.spurt = Math.max(0, this.spurt - dt); this.heat = saturate(this.heat + (this.lead < -0.15 ? 0.3 : -0.25) * dt); c.flight.shake = Math.max(c.flight.shake, 0.2 * this.pocket());
    if (this.heat >= 1) { this.burnt += dt; if (this.burnt > 0.6) { this.burnt = 0; c.hurt(6, this.world(b.copy(this.at).multiplyScalar(0.99), V())); } }
    if (this.him.tow) { const m = this.him, want = a.copy(this.at).addScaledVector(b.copy(this.vel).normalize(), -250); m.at.lerp(want, damp(4, dt)); }
    if (o) {
      const by = b.copy(this.at).sub(o.at), along = by.dot(o.n); if (along > 0) { const hit = by.addScaledVector(o.n, -along).length() < o.r * 1.15; o.lit = hit ? 2 : 3; o.t = 0; if (hit) { this.spurt = 1.6; this.burn = Math.min(3, this.burn + 0.35); this.sound.s.tone(330 * 1.12 ** this.hop, 660 * 1.12 ** this.hop, 0.45, 0.16, { type: 'triangle', wet: 0.8 }); this.sound.s.air(500, 2600, 0.5, 0.2); } this.hop++; if (H[this.hop]) H[this.hop]!.lit = 1; }
    }
    if (this.hop >= HOOPS || this.h > 13.4) return this.home();
    if (this.lead < -1.2 && this.t > 5) this.lost();
  }
  private pocket() { return this.mode === 'climb' ? smoothstep(-0.7, -0.1, this.lead) * (1 - smoothstep(1.1, 2.3, this.lead)) : 0; }
  /** Whether the black is between whoever is looking and a point. */
  private behind(p: V3) { const to = B0.copy(p).sub(this.eye), l = to.length(), t = -this.eye.dot(to.divideScalar(Math.max(l, 1))); return t > 0 && t < l && B1.copy(this.eye).addScaledVector(to, t).length() < RS * 0.97; }
  private eye = V();
  /** Nobody is lost for good here: patched up, and put back where it is quiet. */
  spare() {
    const c = this.c; if (!this.ready || (this.mode === 'free' && this.h > SLOPE)) return false; c.deals.fitout.hull = Math.max(0.7, c.deals.fitout.hull); c.combat.shield = c.deals.stats.shield; c.combat.rest(); this.heat = 0; this.burnt = 0; if (this.mode === 'inside' || this.mode === 'home' || this.mode === 'spat') return true;
    if (this.mode === 'climb' && this.him.tow) { this.lost(); return true; } this.hoops.clear(); this.mode = 'free'; this.throwing = null; this.him.hold = this.him.line = 0; this.big.high = 0; this.dive.on = false; this.burn = 1;
    const p = this.at.clone(); p.y = Math.abs(p.y) + 0.35 * p.length(); p.setLength(15 * RS); c.put(this.world(p), this.world(V(0, 2.35 * RS, 0)), 300, true); c.say('Your ship gave out', 'The Lamp sent a tug. You are patched up, and back above the fire'); return true;
  }
  private lost() {
    const tow = this.him.tow; this.hoops.clear(); this.big.high = 0; this.mode = 'free'; this.him.tow = false; this.him.line = 0; this.t = 0;
    if (tow) { this.him.at.copy(HIM); const p = V().copy(HIM).multiplyScalar(1.28); this.c.put(this.world(p), this.world(HIM), 200, true); this.c.say('The wave went by without you', 'Fix the line and try again. Hold Shift if it catches up'); this.lines.length = 0; this.queue([['lamp', say.AGAIN, 4]], 1); }
    else this.c.say('The wave went by without you');
  }
  private home() {
    const c = this.c; this.hoops.clear(); const secs = this.t, L = this.lamp.at;
    if (this.trial) { this.mode = 'free'; const best = c.best('climb'); if (best === null || secs < best) c.setBest('climb', secs); c.announce(`${secs.toFixed(1)} seconds`, best === null || secs < best ? 'Your best ride out' : `Your best is ${best.toFixed(1)}`, 4); c.setBest('gone', this.gone); this.dive.on = false; return; }
    // Seen from outside, with the Maw behind it. The town has had all those years to be built.
    this.mode = 'home'; this.t = 0; this.shot = 0.001; this.skip = false; this.lines.length = 0; c.setBest('gone', this.gone); c.setBest('years', Math.max(1, this.out / YEAR)); c.done('brought'); while (!this.lamp.grow()); this.lamp.grown = 0.25;
    const out = V().copy(L).normalize(), side = V(0, 1, 0).cross(out).normalize(), p = V().copy(L).addScaledVector(out, 900).addScaledVector(side, 1500); p.y += 260; c.put(this.world(p), this.world(L), 60, true); this.him.at.copy(p).addScaledVector(side, 260).addScaledVector(out, 120); this.him.tow = false; this.him.line = 0;
    c.announce(`${Math.max(1, Math.round(this.out / YEAR))} years later`, undefined, 5); this.queue(say.home(this.gone, this.out), 3.2); this.sound.s.won();
  }

  // ------------------------------------------------------------------ in, and out again
  private swallow() {
    const c = this.c; this.mode = 'inside'; this.t = 0; this.caught = 0; this.hoops.clear(); this.throwing = null; this.him.hold = 0; this.him.line = 0; this.below.show(true); this.lines.length = 0;
    c.put(this.world(V(0, -40, 0)), this.world(V(0, -900, 0)), 300, true); c.announce('Inside the Maw', 'Fly through the lights on your way down', 5); this.sound.s.tone(400, 28, 3, 0.4, { soft: 0.1 }); this.sound.s.air(3000, 120, 2.6, 0.3);
  }
  private fall(dt: number) {
    for (const m of this.below.motes) { const d = m.at.distanceTo(this.at); if (!m.got && d < 150) m.at.lerp(this.at, damp(150 / (30 + d), dt)); }
    for (const m of this.below.motes) if (!m.got && m.at.distanceTo(this.at) < 58) { m.got = true; this.caught++; const f = 262 * 2 ** (PENTA[this.caught % 5]! / 12 + Math.floor(this.caught / 5)); this.sound.s.tone(f, f * 1.005, 1.1, 0.14, { wet: 1 }); this.sound.s.tone(f * 2, f * 2, 0.6, 0.05, { wet: 1 }); }
    this.c.world.pipe.flash = Math.max(0, (this.t - FALLS + 0.7) / 0.7) * 2.2; if (this.t < FALLS) return; void dt;
    // It comes out a little before it went in.
    this.c.world.pipe.flash = 0; this.below.show(false); this.mode = 'spat'; this.t = 0; this.shot = 0.001; this.skip = false; const v = 6500 + 260 * this.caught, up = V(0.04, 1, 0.02).normalize();
    this.c.put(this.world(b.copy(up).multiplyScalar(2.2 * RS)), this.world(c3.copy(up).multiplyScalar(30 * RS)), v, true); this.out = -Math.min(240, this.own + 40); this.own = 0; this.idle = 0; this.burn = 1; this.heat = 0; this.dive = { low: 1.6, on: true };
    this.sound.s.tone(46, 190, 0.7, 0.6); this.sound.s.air(120, 3200, 1.3, 0.5); this.sound.s.tone(90, 40, 0.9, 0.5, { at: 0.1, type: 'sawtooth', wobble: 18, hz: 21 }); this.c.shake(1); this.c.say('Thrown out', `${this.caught} of ${this.below.motes.length} lights caught. You came out before you went in`); if (this.job !== 'fetch') this.queue([say.SPAT(this.gone)], 3.6); else this.queue([say.SPAT(this.gone)], 3.6);
    this.haunt(); this.c.done('swallowed');
  }
  /** The ship as it was a few seconds ago, still on its way in. */
  private haunt() { this.ghost?.removeFromParent(); this.ghost = null; if (this.track.length < 25) return; try { const g = this.c.group.clone(true); g.visible = true; this.c.world.scene.add(g); this.ghost = g; } catch { /* Then there is only one of us. */ } }
  private haunting() {
    const g = this.ghost; if (!g) return; const n = this.track.length, k = Math.min(n - 1.001, Math.max(0, n - 42) + this.t * 10); if (this.t > 4.2) { g.removeFromParent(); this.ghost = null; this.track.length = 0; return; }
    const i = Math.floor(k), p = this.track[i]!, q = this.track[Math.min(n - 1, i + 1)]!; this.world(a.copy(p.p).lerp(q.p, k - i), b); g.position.copy(b).sub(this.c.world.camPos); g.quaternion.copy(q0.copy(p.q).slerp(q.q, k - i)).premultiply(this.quat);
  }

  // ------------------------------------------------------------------ flying on a slope
  steer(dt: number, inp: FlightInput, f: Flight) {
    if (!this.ready || (this.h > SLOPE && this.mode === 'free') || f.auto || f.tail) return false;
    const nose = V(0, 0, -1).applyQuaternion(f.quat).applyQuaternion(this.inv), v = this.vel, p = this.local(f.pos, this.at), l = Math.max(p.length(), 1), h = l / RS, out = c3.copy(p).divideScalar(l).clone();
    f.throttle = clamp(f.throttle + (inp.throttleUp ? dt * 0.9 : 0) - (inp.throttleDown ? dt * 1.1 : 0), 0, 1); f.boost += ((inp.boost && (this.burn > 0 || h > 9) ? 1 : 0) - f.boost) * damp(4, dt); f.pulse *= 0.9; f.shake *= Math.exp(-dt * 5); f.gear = 0;
    (f as unknown as { turn(dt: number, i: FlightInput, k: number): void }).turn(dt, inp, f.perf.turn * (this.mode === 'climb' ? 1.15 : 1.1)); v.copy(f.vel).applyQuaternion(this.inv);
    if (this.mode === 'inside') { const x = b.set(1, 0, 0), z = d3.set(0, 0, 1); lookQuat(a.set(-x.x * 0 + inp.x * 0.22, -1, inp.y * 0.22).applyQuaternion(this.quat), z.negate().applyQuaternion(this.quat), q0); f.quat.slerp(q0, damp(5, dt)); v.lerp(a.set(inp.x * 150, -300, inp.y * 150), damp(4, dt)); const w = Math.hypot(p.x, p.z); if (w > 210) { v.x -= p.x * dt * 2; v.z -= p.z * dt * 2; } }
    else if (this.mode === 'home') { v.multiplyScalar(Math.exp(-dt * 0.8)); if (this.t > 9 || this.skip) this.mode = 'free'; if (this.t > 9 || this.skip) this.arrived(); }
    else if (this.mode === 'climb') {
      // A hand on the shoulder: with nobody steering, the nose looks for the next hoop.
      const o = this.hoops.all[this.hop]; if (o && (this.look > 0 || Math.hypot(inp.x, inp.y) < 0.12)) { lookQuat(a.copy(o.at).sub(p).applyQuaternion(this.quat), b.copy(UP).applyQuaternion(this.quat), q0); f.quat.slerp(q0, damp(1.5, dt)); nose.set(0, 0, -1).applyQuaternion(f.quat).applyQuaternion(this.inv); }
      const s = (0.45 + 0.55 * f.throttle) * (1450 + 1250 * this.pocket() + (this.spurt > 0 ? 500 : 0)) + 950 * f.boost * (this.burn > 0 ? 1 : 0); if (inp.boost) this.burn = Math.max(0, this.burn - dt / TANK * 0.75); v.lerp(nose.multiplyScalar(s), damp(2.4, dt)); v.addScaledVector(out, this.lead < -0.4 ? 260 * dt : 0);
    } else {
      const w = this.throwing ? 1 : 1 - smoothstep(11.5, 15.5, h), hold = this.job === 'fetch' ? 1 - smoothstep(5200, 10500, this.near) : 0, free = CRUISE * (f.throttle + f.boost * 0.35 * (1 - f.throttle)) * (1 + f.boost * 2.2), k = (1 - w) * (1 - hold);
      if (inp.boost && h < 9 && !hold) this.burn = Math.max(0, this.burn - dt / TANK); else if (h > 9 && this.burn < 1) this.burn = Math.min(1, this.burn + dt * 0.3);
      if (w * (1 - hold) > 0) {
        const W = w * (1 - hold), g = pull(h), s0 = v.length(), up = nose.dot(out), rise = v.dot(out); v.addScaledVector(out, -g * W * dt);
        if (inp.boost && (this.burn > 0 || h > 9)) v.addScaledVector(nose, BURN * W * dt); if (s0 < CRUISE * f.throttle) v.addScaledVector(nose, 750 * W * dt); if (inp.throttleDown) v.multiplyScalar(Math.exp(-dt * 0.9 * W));
        // Nobody who points up and means it is left hanging there.
        if (up > 0.15 && f.throttle > 0.3 && rise < 800) v.addScaledVector(nose, (g * 1.3 + 260) * W * dt);
        if (this.riding > 0.1 && v.length() < 5600) v.addScaledVector(nose, 900 * this.riding * W * dt);
        // It goes where it points, near enough, and keeps its speed in doing so.
        const s = v.length(); if (s > 1) { a.copy(v).divideScalar(s).lerp(nose, damp(3.1 * W, dt)); if (a.lengthSq() > 0.01) v.copy(a.normalize().multiplyScalar(Math.min(s, 17000))); }
        if (inp.lift) v.addScaledVector(b.set(0, inp.lift, 0).applyQuaternion(f.quat).applyQuaternion(this.inv), 420 * W * dt);
      }
      if (k > 0) { a.copy(nose).multiplyScalar(free); if (inp.lift) a.addScaledVector(b.set(0, inp.lift, 0).applyQuaternion(f.quat).applyQuaternion(this.inv), 330); v.lerp(a, damp(1.35 * k, dt)); }
      if (hold > 0) { const s = Math.min(1100, 90 + this.near * 0.55) * (f.throttle + f.boost * 0.5); a.copy(nose).multiplyScalar(s); if (inp.lift) a.addScaledVector(b.set(0, inp.lift, 0).applyQuaternion(f.quat).applyQuaternion(this.inv), 120); v.lerp(a, damp(2.6 * hold, dt)); if (h < 1.12) v.addScaledVector(out, (1.12 - h) * 60000 * dt * hold); }
      // The river takes along whoever is in it.
      if (h > RIVER.to - 0.6 && h < RIVER.from + 0.6) { const s = alongRiver(p.x, p.z); if (s > 0.01 && s < 0.97 && river(s, a).multiplyScalar(RS).distanceTo(p) < 1700) { river(s + 0.01, b).multiplyScalar(RS).sub(a).normalize(); p.addScaledVector(b, RUN * dt * 60000); } }
    }
    // The fire holds a ship up that comes in low along it: skimming ought to be easy, and going through ought still to be possible.
    if (this.mode === 'free' && v.length() > 900) { const f0 = this.inFire(), al = this.alt; if (f0 > 0.3 && al > -260 && al < 240 && Math.abs(v.y) < 0.45 * v.length()) { p.y += (240 - al) * damp(3.2, dt); if (v.y < 0) v.y *= Math.exp(-dt * 3); } }
    p.addScaledVector(v, dt); this.bump(p, v, f, dt); this.world(p, f.pos); f.vel.copy(v).applyQuaternion(this.quat); if (!Number.isFinite(p.x + v.x)) { f.vel.set(0, 0, 0); f.pos.copy(this.world(V(0, 6, 0).multiplyScalar(RS))); }
    return true;
  }
  private arrived() { const c = this.c; if (c.has('over')) return; c.pay(25000, 'For bringing the Home by Supper home'); c.finish(); }
  /** Off the stones, and off the Lamp. */
  private bump(p: V3, v: V3, f: Flight, dt: number) {
    if (this.mode === 'climb' || this.mode === 'inside') return; void dt; const r = f.perf.radius + 2, g = this.solid(p); if (g > r) return; const n = V(this.solid(a.copy(p).setX(p.x + 2)) - g, this.solid(a.copy(p).setY(p.y + 2)) - g, this.solid(a.copy(p).setZ(p.z + 2)) - g); if (n.lengthSq() < 1e-8) n.copy(p); n.normalize();
    p.addScaledVector(n, Math.min(r - g + 0.5, 300)); const into = -v.dot(n); if (into <= 0) return; v.addScaledVector(n, into * 1.25); if (into < 40) return; f.shake = Math.min(1, 0.35 + into / 1500); this.c.audio.land(0.7); this.world(a.copy(p).addScaledVector(n, -r), b); this.c.ord.hullHit(b, STILL, Math.min(8, 2 + into / 200)); this.c.hurt(Math.min(16, 3 + into / 130), b.clone());
  }
  private solid(p: V3) { return Math.min(this.rubble.gap(p), this.lamp.gap(p)); }
  gap(p: V3) { if (!this.ready || this.mode !== 'free') return Infinity; return this.solid(this.local(p, G)); }
  limit(p: V3) { const d = p.distanceTo(this.c.at); if (!this.ready) return Infinity; const L = this.world(this.lamp.at, a).distanceTo(p); return Math.min(CRUISE + Math.max(0, d - 66e3) * 0.3, Math.max(160, (L - 700) * 0.35)); }
  held() { return this.him.hold ? 'Not while the line is being fixed' : this.mode === 'inside' ? 'Not in here. You will be out in a few seconds' : this.mode === 'climb' && this.him.tow ? 'Not with a ship in tow. Get above the fire first' : this.mode === 'home' ? 'In a moment' : null; }

  // ------------------------------------------------------------------ what is seen
  camera(pos: V3, quat: THREE.Quaternion, dt: number) {
    if (this.mode === 'spat' && this.shot > 0) {
      this.haunting(); this.shot += dt; if (this.shot > 3.7 || this.wants()) { this.shot = 0; return null; }
      // From above, looking back down: one of us coming up, and one going in.
      const k = this.shot / 3.7; this.world(a.copy(this.at).addScaledVector(b.copy(this.vel).normalize(), 62 - 30 * k).add(b.set(15, 0, 10 - 5 * k)), pos); lookQuat(b.copy(this.c.here).sub(pos), a.set(1, 0, 0).applyQuaternion(this.quat), quat); return 74;
    }
    if (this.mode === 'home') {
      this.shot += dt; if (this.shot > 1.2 && this.wants()) this.skip = true; if (this.skip) return null; const k = smoothstep(0, 9.5, this.shot), L = this.lamp.at, out = V().copy(L).normalize(), side = V(0, 1, 0).cross(out).normalize();
      pos.copy(this.world(a.copy(L).addScaledVector(out, 1700 - 350 * k).addScaledVector(side, 300 + 500 * k).add(b.set(0, 430 - 130 * k, 0)), V())); lookQuat(this.world(a.copy(L).addScaledVector(side, 60).add(b.set(0, -90, 0)), V()).sub(pos).normalize().addScaledVector(d3.copy(this.c.at).sub(pos).normalize(), 0.45), V(0, 1, 0).applyQuaternion(this.quat), quat); return 52;
    }
    if (this.mode === 'climb' && this.look > 0) {
      // From in front, looking back: both of us, and what is getting up out of the black behind.
      this.look += dt; const k = this.look / 2; if (k > 1 || (this.look > 0.2 && this.wants())) this.look = 0; else {
        const go = b.copy(this.vel).normalize(), out = c3.copy(this.at).normalize(); this.world(a.copy(this.at).addScaledVector(go, 44 + 34 * k).addScaledVector(out, 3).addScaledVector(b.copy(UP), 13 + 10 * k).addScaledVector(d3.crossVectors(go, out).normalize(), 24 - 16 * k), pos); lookQuat(this.world(a.copy(this.at).lerp(this.him.at, this.him.tow ? 0.12 : 0), V()).sub(pos), out.copy(UP).applyQuaternion(this.quat), quat); return 78;
      }
    }
    if (this.ghost) this.haunting(); if (this.stretch < 0.02 && this.mode !== 'climb') return null; return 62 + 30 * this.stretch + this.c.flight.boost * 10 + (this.mode === 'climb' ? 10 : 0);
  }
  private wants() { const i = this.c.input; return i.pressed('Space', 'Enter', 'Escape', 'Mouse0'); }
  /** Pulled long, the lower the longer: the ship, and what is seen from it. */
  private tides(dt: number) { const k = this.mode === 'inside' ? 0.5 : this.mode === 'free' || this.mode === 'climb' ? smoothstep(3.6, 1.1, this.h) : 0; this.stretch += (k - this.stretch) * damp(3, dt); const g = this.c.group, s = this.stretch; g.scale.set(1 - 0.16 * s, 1 - 0.16 * s, 1 + 0.55 * s); this.lamp.supper.scale.set(1 - 0.1 * this.long(), 1 - 0.1 * this.long(), 1 + 0.3 * this.long()); }
  private long() { return smoothstep(3.6, 1.1, this.him.at.length() / RS); }
  private facing() { const m = this.him, o = a; if (m.tow) o.copy(this.at).sub(m.at); else if (this.mode === 'home' || this.job === 'done') o.copy(this.lamp.at).sub(m.at); else o.copy(m.at).multiplyScalar(-1).addScaledVector(b.set(0, 1, 0).cross(m.at), 1.2); return lookQuat(o.lengthSq() > 1 ? o : o.set(0, 0, 1), UP, Q1); }
  /** The fire lights the ship, which nothing else out here does. */
  private glow() {
    const u = this.c.world.self, on = this.c.flying && this.h < 34 && this.mode !== 'inside'; if (!on) { if (this.lamps) { u.uLampN.value = 0; this.lamps = false; } return; } this.lamps = true;
    const w = this.c.world, f = this.inFire() * (1 - smoothstep(0, 5000, Math.abs(this.at.y))), k = 30 + 150 * smoothstep(20, 5, this.h), to = a.copy(this.at).multiplyScalar(-1).normalize().addScaledVector(b.set(0, -Math.sign(this.at.y || 1), 0), f * 1.6).normalize().applyQuaternion(this.quat); u.uLampN.value = 1; const p = b.copy(this.c.group.position).addScaledVector(to, 34).applyMatrix4(w.camera.matrixWorldInverse); u.uLamp.value[0]!.set(p.x, p.y, p.z, 260); u.uLampC.value[0]!.set(1, 0.5, 0.2).multiplyScalar(k);
  }
  private scenery(dt: number, eye: V3) {
    const hx = Math.hypot(this.at.x, this.at.z) / RS, f = this.inFire() * (1 - smoothstep(900, 3200, Math.abs(this.alt))), s = alongRiver(this.at.x, this.at.z), r = s > -0.02 && s < 1 ? 1 - smoothstep(1100, 2600, river(s, a).multiplyScalar(RS).distanceTo(this.at)) : 0, deep = smoothstep(4, 1.4, this.h), wind = c3.set(0, 1, 0).cross(this.at).multiplyScalar(swing(Math.max(1.5, hx)) * f);
    if (this.mode === 'climb') wind.multiplyScalar(0.3); if (r > f) river(s + 0.01, wind).sub(river(s, b)).normalize().multiplyScalar(240);
    this.colour.setRGB(0.32, 0.4, 0.55).lerp(EMBER, Math.max(f, this.big.high)).lerp(DUST, r * (1 - f)).lerp(COLD, deep * (1 - f) * (1 - this.big.high)); this.sparks.update(dt, eye, this.vel, wind, this.colour, this.mode === 'inside' ? 0.3 : saturate(0.14 + 0.9 * Math.max(f, r, deep * 0.5, this.pocket())) * (1 - smoothstep(70e3, 90e3, this.c.far)));
  }
  private colour = new THREE.Color();

  // ------------------------------------------------------------------ what to do
  act() {
    if (!this.ready) return null; const d = this.near, m = this.him;
    if (this.mode === 'free' && this.job === 'fetch' && d < 480 && !m.hold) return { label: 'Fix the line', do: () => { m.hold = 1; m.line = 0; this.c.audio.confirm(); this.queue(say.WINDING, m.heard < 3 ? 0 : 1); m.heard = 3; } };
    if (this.mode === 'free' && this.job === 'done' && this.at.distanceTo(this.lamp.at) < 4500) return { label: 'Ride the great wave again', do: () => { this.c.put(this.world(climb(0, HOOPS, A0, Y0, V()).multiplyScalar(RS * 0.86)), this.world(climb(1, HOOPS, A0, Y0, V()).multiplyScalar(RS)), 700, true); this.own = this.out = 0; this.lift(false); } };
    return null;
  }
  prompts(): [string, string][] { if (!this.ready || !this.c.within) return []; if (this.mode === 'climb') return [['Shift', 'Burn']]; if (this.mode !== 'free' || this.h > 13) return []; return this.job === 'fetch' && this.near < 9000 ? [] : [['Shift', this.burn > 0.03 ? 'Burn' : 'Burn (empty)']]; }
  goal() {
    if (this.mode === 'inside') return { title: 'Inside the Maw', step: 'Steer through the lights. You will be thrown out at the bottom' };
    if (this.mode === 'climb') return { title: this.trial ? 'The great wave' : 'Bring him out', step: this.lead < 0 ? 'The wave is on you. Hold Shift' : 'Go through the hoops and stay ahead of the wave' };
    if (this.mode === 'home') return null;
    switch (this.job) {
      case 'throw': return { title: 'A throw off the Maw', step: this.throwing ? 'Keep climbing. Go out through the rings' : this.h < 4.5 ? 'Hold Shift now, then climb away' : `Dive to the orange ring and burn there with Shift. Come out at ${tell(NEED.throw)} or more` };
      case 'iron': return { title: 'Iron for a line', step: `Fly down the river of rubble and pick up iron. ${this.iron} of ${NEED.iron}` };
      case 'surf': return { title: 'Fill the tank', step: this.riding > 0.5 ? `Stay on it: ${Math.round(100 * Math.min(1, this.rode / NEED.ride))}%` : `Skim low over the fire until the tank is full. The waves fill it faster. ${Math.round(100 * Math.min(1, this.rode / NEED.ride))}%` };
      case 'fetch': return { title: 'The Home by Supper', step: this.him.hold ? `Hold beside him: ${Math.round(this.him.line * 100)}%` : this.near < 480 ? 'Press L to fix the line' : this.near < 9000 ? 'Come up beside him. Years go by up there while you do' : 'Go down to the ship just above the black. Every second there is years outside' };
      default: return null;
    }
  }
  sights() {
    const S = this.marks; S.length = 0; if (!this.ready || this.mode === 'inside' || this.mode === 'home' || this.c.far > 120e3) return S; const j = this.job, put = (i: number, key: string, p: V3, label: string, sub: string, css: string, edge = true) => { this.world(p, this.pts[i]!); S.push({ key: `wild:maw:${key}`, pos: this.pts[i]!, label, sub: this.behind(p) ? `Behind the Maw, ${sub}` : sub, css, edge }); }, km = (p: V3) => { const d = p.distanceTo(this.at); return d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`; };
    if (this.mode === 'climb') return S;
    if (!this.behind(this.lamp.at)) put(0, 'lamp', this.lamp.at, 'The Lamp', km(this.lamp.at), '#ffd9a0', false);
    if (this.hoops.all[0]!.on && this.hoops.all[0]!.lit === 1) put(1, 'burn', this.guide, 'Burn here', km(this.guide), '#ffb060', j === 'throw');
    if (j === 'iron') { let k = -1, bd = Infinity; IRONS.forEach((s, i) => { if (this.c.has(`iron${i}`)) return; const d = river(s, a).multiplyScalar(RS).distanceTo(this.at); if (d < bd) { bd = d; k = i; } }); if (k >= 0) { river(IRONS[k]!, d3).multiplyScalar(RS); put(2, 'iron', c3.copy(d3), 'Iron', km(d3), '#9fe0ff'); } }
    if (j === 'surf' && this.riding < 0.4) put(3, 'wave', this.wave, 'Wave', km(this.wave), '#ff9f5a');
    if (j === 'fetch' && !this.him.hold) put(4, 'him', this.him.at, 'Home by Supper', this.near < 15e3 ? km(this.him.at) : `${km(this.him.at)}, falling`, '#a9f0c8'); else if (j === 'iron' || j === 'surf') put(4, 'him', this.him.at, 'Home by Supper', 'Falling', '#7fa894', false);
    return S;
  }
  private marks: { key: string; pos: V3; label: string; sub?: string; css?: string; edge?: boolean }[] = []; private pts = Array.from({ length: 6 }, () => V());
  get sub() { if (this.mode === 'inside') return 'Below the edge'; const r = this.rate; return this.h < 5 && r > 3 ? `One second here is ${span(r)} outside` : ''; }

  dispose() {
    this.lens.dispose(); this.rubble.dispose(); for (const o of [this.sparks, this.hoops, this.passers, this.lamp, this.line, this.below]) o?.dispose(); this.dials.dispose(); this.sound.dispose(); this.scene.removeFromParent(); this.fx.removeFromParent(); this.ghost?.removeFromParent();
    this.c.group.scale.set(1, 1, 1); if (this.lamps) this.c.world.self.uLampN.value = 0; if (this.mode === 'inside') this.c.world.pipe.flash = 0; if (this.gone > (this.c.best('gone') ?? 0) + 60) this.c.setBest('gone', this.gone);
  }
}
const B0 = V(), B1 = V(), FALLS = 12.5, A0 = 0.9, Y0 = 0.42, UP = V(0, 1, 0), STILL = V(), G = V(), Q1 = new THREE.Quaternion(), PENTA = [0, 2, 4, 7, 9];
const EMBER = new THREE.Color(2.6, 1, 0.26), DUST = new THREE.Color(0.7, 0.5, 0.36), COLD = new THREE.Color(0.55, 0.85, 1.9), COLOURS = ['#ff9f5a', '#ffd36b', '#b8ff9a', '#7fe8ff', '#e0a8ff'] as const;
/** Where he hangs: a little above the black, over the gap inside the ring of fire. */
const HIM = V(Math.cos(0.5) * Math.cos(A0), Math.sin(0.5), -Math.cos(0.5) * Math.sin(A0)).multiplyScalar(1.24 * RS);
const climbR = (k: number) => { climb(k * (HOOPS - 1), HOOPS, A0, Y0, G); return G.length() - 0.75; };

const make: WonderMaker = (c) => new Maw(c);
export default make;
