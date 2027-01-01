import * as THREE from 'three';
import { spend } from '../../../core/spare';
import { clamp, damp, smoothstep } from '../../../core/math';
import { hash32 } from '../../../core/rng';
import { Floating } from '../../../render/stationkit';
import type { Ship } from '../../../render/traffic';
import { Cloud, LOOKS, PALETTES, pack } from '../../../render/wilds/storm-cloud';
import { EYE, Shape, WALL, type P3 } from '../../../render/wilds/storm-field';
import type { Bolt } from '../../../render/wilds/storm-bolts';
import { Gloom, Lot, Ray, TIP, buoy } from '../../../render/wilds/storm-things';
import type { Foe } from '../../combat';
import type { Flight, FlightInput } from '../../flight';
import type { WildCtx, Wonder, WonderMaker } from '../kit';
import { chain, jolt } from './arc';
import { Eye } from './eye';
import { Lost } from './lost';
import { CATCH, SINGE, Weather, along, type Strike } from './weather';
import { CALLERS, type Caller } from './words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), NONE: readonly Foe[] = [];
/** Metres at which lightning can be thrown at a buoy, how tall they stand, and how fast a ship goes along a bolt. */
const THROW = 4200, TALL = 2.2, RIDE = 5200, SURF_NEAR = 1000, FULL = 3, BLUE = '#a9c8ff', GOLD = '#ffd08a';
const LANES: ReadonlySet<string> = new Set(['lane', 'cruise', 'depart', 'arrive', 'leave', 'patrol', 'wing', 'escort', 'form', 'tail']), NTH = ['first', 'second', 'third', 'fourth'] as const;

/** Has the ship stand in the storm's light instead of the open sun. Works itself out afresh each time it is asked, however often that is. */
class Shade extends THREE.Object3D {
  sun = 1; readonly glow = new THREE.Color(); constructor(private c: WildCtx) { super(); }
  override updateMatrixWorld(force?: boolean) { super.updateMatrixWorld(force); if (this.sun > 0.995 && this.glow.r + this.glow.g + this.glow.b < 1e-3) return; const w = this.c.world, n = w.nearest.lit, out = 1 - w.indoors; w.lit.uSunE.value.copy(n.uSunE.value).multiplyScalar(this.sun); w.self.uSunE.value.copy(n.uSunE.value).multiplyScalar(this.sun * out); if (out > 0.99) { const a = w.self.uStarAmb.value, b = n.uStarAmb.value; a.set(b.r + this.glow.r, b.g + this.glow.g, b.b + this.glow.b); } }
}

class Storm implements Wonder {
  ready = false; readonly shape: Shape; cloud: Cloud | null = null; readonly turn = new THREE.Quaternion(); private work: Generator<void> | null; private gone = false;
  w!: Weather; gloom!: Gloom; rods!: Lot; lost!: Lost; eye!: Eye; ray!: Ray; private shade!: Shade; private group!: Floating; readonly tips: V3[] = []; readonly say: Caller;
  /** Buoys that are lit. */ lit = [false, false, false, false]; tame = false; private ride: { a: V3; b: V3; t: number; to: number; bolt: Bolt; lay: number; /** Whoever was braking when it struck did not mean to get off. */ free: boolean } | null = null; private rideS: Strike | null = null; private rideAt = 1; private free = 2.5; private lessons = 0;
  private kick = V(); private deep = false; private p = V(); private q = V(); private k: P3 = { x: 0, y: 0, z: 0 }; private k2: P3 = { x: 0, y: 0, z: 0 }; private me: P3 = { x: 99, y: 0, z: 0 }; private d = -9; private r = 99; private surge = 0; private calm01 = 1; private aft = -1; private calls = 0; private callAt = 6; private wallAt = 0; private told = 0;
  private pass: { a: V3; b: V3; t: number; secs: number; flash: number } | null = null; private hid = new Map<string, { t: number; at: V3; lost: boolean }>(); private look = 0; private hidTold = false; private run: { t: number; next: number } | null = null; private tick = 0; private opened = 0;
  constructor(private c: WildCtx) {
    const w = c.world, seed = c.spot.seed, b = w.planets.find((p) => p.def.id === c.spot.planet) ?? w.planets[0]!, r = hash32(seed, 5) >>> 0; this.say = CALLERS[seed % CALLERS.length]!;
    this.turn.setFromEuler(new THREE.Euler(((r % 100) / 100 - 0.5) * 0.3, 0, (((r >> 8) % 100) / 100 - 0.5) * 0.3)); const back = this.turn.clone().invert(), out = V().copy(c.at).sub(b.pos).applyQuaternion(back), sun = V().copy(w.star.group.position).add(w.camPos).sub(c.at).normalize().applyQuaternion(back);
    this.shape = new Shape(seed, Math.atan2(out.z, out.x), sun, (w.tex.volume.image as { data: Uint8Array }).data, LOOKS[w.tier].fine); this.work = this.make(sun);
  }
  private *make(sun: V3) {
    yield* this.shape.build(); const s = this.shape, half = new Uint16Array(s.s.length * 4), c = this.c, w = c.world, seed = c.spot.seed; yield* pack(s, half);
    const pal = PALETTES[seed % PALETTES.length]!, cl = new Cloud(w, s, pal, sun, new THREE.Color(...w.sys.star.color), this.turn, c.at, half); this.cloud = cl; yield;
    const W = this.w = new Weather(c, s, cl, pal, this.turn), g = this.gloom = new Gloom(w); yield; this.group = new Floating(w, c.at); w.scene.add(this.group); this.rods = new Lot(g, buoy(), 4); this.group.add(this.rods.mesh); yield;
    const r = hash32(seed, 9) >>> 0; s.rods.forEach((p, i) => { const at = W.out(p), q = new THREE.Quaternion().setFromEuler(new THREE.Euler((((r >> i) & 7) - 3) * 0.02, i * 1.7, (((r >> (i + 5)) & 7) - 3) * 0.025)); this.tips.push(at.clone().add(V(0, TIP * TALL, 0).applyQuaternion(q))); this.rods.put(i, at.sub(c.at), q, TALL); this.rods.look(i, 0, 0, i * 0.23, 0.8); });
    this.lost = new Lost(c, W, g, W.out(s.cavern), seed, this.say); while (!this.lost.fleet.build()) yield; yield;
    this.ray = new Ray(w, g.lit, [pal.bolt[0], pal.bolt[1], pal.bolt[2]]); this.ray.seen = false; yield;
    this.eye = new Eye(c, W, g, { hurt: (n, from) => this.hurt(n, from), say: (k) => c.shout(this.say.who, this.say[k]), won: () => this.won(), ray: this.ray, push: this.kick, rods: s.rods.map((p) => W.out({ x: (p.x / Math.hypot(p.x, p.z)) * 9.4, y: 5.5, z: (p.z / Math.hypot(p.x, p.z)) * 9.4 })) }); yield;
    this.shade = new Shade(c); w.scene.add(this.shade); this.restore(); void cl.ready().then(() => { if (!this.gone) { cl.show(); this.ready = true; } });
  }
  /** Takes up where it was left, in this one. */
  private restore() {
    const c = this.c; for (let i = 0; i < 4; i++) if (c.hasHere(`rod${i}`)) this.wake(i, true); if (c.hasHere('safe')) this.lost.set('safe'); else if (c.hasHere('lit')) this.lost.set('safe');
    if (this.lit.every(Boolean)) { this.shape.ajar = 1; this.cloud!.door(); } if (c.hasHere('calm')) { this.tame = true; this.calm01 = 0; this.lost.set('gone'); this.eye.end(); if (!c.has('gear')) this.aft = 5; }
  }
  private get step(): number { return this.lit.findIndex((v) => !v); }
  private wake(i: number, quiet = false) { this.lit[i] = true; this.rods.look(i, 1, 1, i * 0.23, 0.5); if (!quiet) this.c.doneHere(`rod${i}`); }

  // ------------------------------------------------------------ every frame
  update(dt: number, c: WildCtx) {
    if (this.work) { if (spend(5, () => !!this.work!.next().done)) this.work = null; return; } if (!this.ready) return;
    const w = this.w; w.lamps.reset(); const me = w.into(c.here, this.me), r = (this.r = Math.hypot(me.x, me.z)), was = this.d, d = (this.d = this.shape.depth(me)), f = c.flight, speed = f.vel.length(), inside = this.within; w.mood = this.tame ? 0.12 : 1;
    w.thick += (clamp(d / 1.2, 0, 1) - w.thick) * damp(4, dt); const sun = r < 68 ? this.shape.sunAt(me) : 1; w.sun += (sun - w.sun) * damp(3, dt);
    if (inside && speed > 250 && (d > 0.05) !== (was > 0.05) && Math.abs(d - was) < 1 && (this.look <= 0 || d > 0)) { if (d > 0.05 !== this.deep) { this.deep = d > 0.05; w.sounds.burst(clamp(speed / 1500, 0.3, 1), !this.deep); c.shake(clamp(speed / 5000, 0.08, 0.35)); } }
    w.update(dt, (s) => this.caught(s), (s, far, at) => this.singed(s, far, at)); this.surge = Math.max(0, this.surge - dt);
    const heart = smoothstep(26, 8, r) * (this.eye.state === 'dead' ? 0 : 1); w.bed(heart, this.eye.state === 'heart' ? 2.4 : 1.1, inside ? clamp(0.18 + speed / 4000 + (this.gale > 0 ? 0.5 : 0), 0, 1) * (this.tame ? 0.5 : 1) * (this.aft >= 0 && this.aft < 3 ? 0 : 1) : 0);
    // A lamp in the middle of it, so that there is an eye to see.
    const B = w.bolt, blaze = this.eye.blaze, wob = 0.85 + 0.15 * Math.sin(c.time * (2.2 + blaze * 4)); const day = this.tame ? 1 - this.calm01 : 0; if (day > 0) w.lamp0({ x: 0, y: 9, z: 0 }, 8 * day, 9.5, [1, 0.86, 0.66]); else w.lamp0({ x: 0, y: 1.6, z: 0 }, blaze * wob * 8, 7.5, this.eye.state === 'heart' || this.eye.state === 'pull' ? [1, 0.55, 0.5] : B);
    w.drops.light.setRGB(0.12 + w.sun * 0.5 + w.shine.r * 0.4, 0.13 + w.sun * 0.5 + w.shine.g * 0.4, 0.16 + w.sun * 0.5 + w.shine.b * 0.4); w.drops.rags = inside ? w.thick * 0.8 : 0; w.drops.wet = inside ? 0.5 + 0.5 * w.thick : 0; w.drops.update(f.vel);
    const S = this.shade, lit = 0.05 + 0.3 * day + 0.55 * smoothstep(14, 8, r) * (0.4 + blaze); S.sun = 1 - (1 - w.sun) * (0.88 - 0.5 * day) * smoothstep(70, 56, r); S.glow.copy(w.shine).multiplyScalar(0.5).add(this.p2(B, smoothstep(62, 50, r) * 0.05 + (this.ride ? 0.8 : 0) + w.held * 0.03 + smoothstep(9, 2, this.eye.far / 1000) * blaze * 0.35)); this.gloom.update(S.sun, this.glow.setRGB(0.05 + B[0] * lit, 0.05 + B[1] * lit, 0.06 + B[2] * lit), w.shine, w.from, c.time);
    if (this.calm01 > 0 && this.tame) this.calm01 = Math.max(0, this.calm01 - dt / 7); this.cloud!.calm = 0.3 + 0.7 * this.calm01; if (this.opened > 0 && this.shape.ajar < 1) { this.shape.ajar = Math.min(1, this.shape.ajar + dt / 3.5); this.cloud!.door(); }
    if (!inside && r > 90) { this.lamps(dt); return; }
    this.lost.update(dt); if (r < 26 || this.eye.state === 'throw') this.eye.update(dt); else if (this.eye.far < 60e3) this.eye.update(0); if (this.pass) this.passing(dt); else if (this.tame) this.swim();
    if (this.aft >= 0) this.after(dt); if (c.flying && !this.ride) this.play(dt); this.hiding(dt); this.lamps(dt);
  }
  private glow = new THREE.Color(); private tint = new THREE.Color(); private p2(b: readonly number[], k: number) { return this.tint.setRGB(b[0]! * k, b[1]! * k, b[2]! * k); }
  /** In among it, or as good as. */
  private get within() { return this.r < 62 && Math.abs(this.me.y) < 42; }
  /** How hard the wall is blowing just here, 0 if it is not. */
  private get gale(): number { if (this.tame) return 0; const m = this.me, r = this.r; if (r > WALL + 1.5 || r < EYE || Math.abs(m.y) > 36) return 0; if (this.d < 0.25 && !this.tunnel(m, 0.6)) return 0; return smoothstep(0.25, 1.6, this.d) + (this.tunnel(m, 0.6) ? 0.25 : 0); }
  private tunnel(p: P3, room: number) { const { a, b, r } = this.shape.door; if (this.shape.ajar < 0.5) return false; const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, k = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); return Math.hypot(p.x - a.x - dx * k, p.y - a.y - dy * k, p.z - a.z - dz * k) < r + room; }

  private play(dt: number) {
    const c = this.c, w = this.w, n = this.step, here = c.here, r = this.r; if (!this.within) return; const fighting = this.lost.state === 'lit' && this.lost.left > 0, eye = this.eye.state;
    // Down the wind and into the middle.
    if (!this.tame && r < 8.9 && Math.abs(this.me.y) < 8 && eye === 'asleep' && n < 0) { this.eye.begin(); w.sounds.dawn(); c.announce('The eye of the storm', 'Break the shields with lightning, then shoot the coils.', 6); }
    const legs = this.legs(); if (!legs) { if (this.rideS) { if (!this.rideS.dead) w.drop(this.rideS); this.rideS = null; } }
    else if (!this.rideS || this.rideS.dead) { this.rideAt -= dt; if (this.rideAt < 0 && here.distanceTo(legs.a) < 14e3) { this.rideAt = 2.2; this.rideS = w.warn(legs.a, legs.b, this.run ? 5 : 8, 'ride', { width: 30 }); if (!this.run && this.lessons < 2) { this.lessons = 2; c.say('The next strike carries a ship', 'Be on the shining line when it goes'); } } }
    // Somebody down there is throwing it about.
    if (r > EYE + 1 && !fighting && !w.strikes.some((s) => !s.dead && s.kind !== 'show') && (this.free -= dt) < 0 && !(legs && here.distanceTo(legs.a) < 14e3)) this.offer(n < 0 && r < 21);
    if ((this.callAt -= dt) < 0 && this.lost.state === 'dark' && r < 58 && !this.tame) { this.callAt = 46; if (this.calls < 3 && (this.calls === 0 || this.lit[this.calls - 1])) { w.sounds.call(this.lost.loud); const i = this.calls++; c.shout(this.say.who, this.say.calls[i]!); } else w.sounds.call(this.lost.loud); }
    if (this.gale > 0.55 && !this.tunnel(this.me, 0) && (this.wallAt -= dt) < 0) { this.wallAt = 9; c.say('The wind here is too strong to fly through', n < 0 ? 'Go in by the opening' : 'Light all four buoys to open a way in', true); }
    if (this.lost.state === 'safe' && this.told === 0 && !c.hasHere('thing')) { this.told = 1; this.tick = 5; } if (this.told === 1 && (this.tick -= dt) < 0) { this.told = 2; c.doneHere('thing'); c.shout(this.say.who, this.say.thing); const m = this.lost.tip, side = V(1, 0, 0.6).normalize(); this.show(m.clone().addScaledVector(side, 9000).add(V(0, 2600, 0)), m.clone().addScaledVector(side, -9000).add(V(0, 1700, 0)), 17); }
    if (this.run) { this.run.t += dt; if (this.run.next < 4 && here.distanceTo(this.tips[this.run.next]!) < 2600) { w.sounds.knot(this.run.next); this.run.next++; this.rideS = null; this.rideAt = 0.6; } if (r < 8.2 && this.run.next >= 4) { const t = this.run.t, b = c.best('run'); this.run = null; w.sounds.dawn(); if (b === null || t < b) { c.setBest('run', t); c.announce('A new best time', `${t.toFixed(1)} seconds from the first buoy to the eye`, 6); } else c.announce('Lightning run', `${t.toFixed(1)} seconds. Best: ${b.toFixed(1)}`, 6); } if (this.run && this.run.t > 240) { this.run = null; c.say('Lightning run over', 'Start again at the first buoy'); } }
  }
  /** The line there is to ride from here, if there is one. */
  private legs(): { a: V3; b: V3 } | null {
    const T = this.tips, n = this.step, L = this.lost; if (this.run) return this.run.next < 4 ? { a: T[this.run.next - 1]!, b: T[this.run.next]! } : null; if (this.tame || n === 0 || n < 0) return null; if (n < 3) return { a: T[n - 1]!, b: T[n]! };
    if (L.state === 'dark') { if (L.far < 9000) return null; const d = this.q.copy(L.tip).sub(T[2]!); return { a: T[2]!, b: T[2]!.clone().addScaledVector(d, 1 - 5200 / Math.max(d.length(), 6000)) }; } return L.state === 'safe' ? { a: L.tip, b: T[3]! } : null;
  }
  /** One to catch, laid across the way ahead: a nudge on the stick, not a journey. */
  private offer(wall: boolean) {
    const c = this.c, w = this.w, f = c.flight, fwd = this.p.set(0, 0, -1).applyQuaternion(f.quat).clone(), first = !c.has('caught'), wait = first ? 5.5 : 4.4, v = Math.max(f.vel.length(), 420), side = V().crossVectors(fwd, Math.abs(fwd.y) > 0.9 ? V(1, 0, 0) : UP).normalize().applyAxisAngle(fwd, Math.random() * 6.283), mid = c.here.clone().addScaledVector(fwd, v * wait * 1.05).addScaledVector(side, first ? 420 : 500 + Math.random() * 450), dir = fwd.clone().applyAxisAngle(side, (Math.random() - 0.5) * 0.5).applyAxisAngle(fwd, 0.2), L = wall ? 3200 : 5200;
    this.free = (w.held ? 5 : 1.6) + Math.random() * 3; w.warn(mid.clone().addScaledVector(dir, -L), mid.addScaledVector(dir, L), wait, 'free'); if (first && !this.lessons) { this.lessons = 1; c.say('Lightning is about to strike', 'Get on the shining line before it does, and your ship will catch it'); this.callAt = Math.max(this.callAt, 7 + wait); }
  }
  private caught(s: Strike) {
    const c = this.c, w = this.w, had = w.held; w.held = Math.min(FULL, w.held + 1); w.sounds.caught(w.held); c.shake(0.5); this.surge = 1.6; c.combat.shield = Math.min(c.deals.stats.shield, c.combat.shield + c.deals.stats.shield * (had >= FULL ? 0.5 : 0.25)); c.ord.shieldHit(c.me, this.p.copy(c.here).add(UP), 1.4, '#cfe0ff'); this.arc(6);
    if (!c.has('caught')) { c.done('caught'); c.say('You have caught lightning', 'Your ship holds up to three. Throw it with L.'); this.callAt = Math.max(this.callAt, 7); }
    if (s.kind === 'ride') { this.rideS = null; const k = along(s.a, s.b, c.here, this.p), L = s.a.distanceTo(s.b), stop = L - (this.tips.some((t) => t.distanceToSquared(s.b) < 100) ? 1500 : 150); if (k * L < stop - 900) this.ride = { a: s.a.clone(), b: s.b.clone(), t: k * L, to: stop, lay: 0, free: false, bolt: w.hit(s.a, s.b, { hold: true, quiet: true, width: 11, jag: 0.16, arms: 0.9, power: 4 }) }; } else { const f = c.flight; f.vel.addScaledVector(this.p.set(0, 0, -1).applyQuaternion(f.quat), 260); }
  }
  /** Not on it, only next to it: the worst of both. */
  private singed(s: Strike, far: number, at: V3) {
    const c = this.c; if (s.kind === 'ride') { if (far < SURF_NEAR) { this.caught(s); return; } if (far < 4000) c.say('The strike went without you', 'It will come again. Be on the line.'); } if (s.kind === 'show' || far > SINGE) return;
    const k = 1 - (far - CATCH) / (SINGE - CATCH), d = this.p.copy(c.here).sub(at); if (d.lengthSq() < 1) d.copy(UP); this.kick.addScaledVector(d.normalize(), 90 + 200 * k); c.shake(0.3 + 0.5 * k); if (s.hurt) this.hurt(6 + s.hurt * k, at);
  }
  /** Small lightning over the ship's own skin. */
  private arc(n: number) { const c = this.c, R = Math.max(c.me.radius, 12) * 0.6; for (let i = 0; i < Math.min(n, 3); i++) { const a = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(R), b = a.clone().applyAxisAngle(UP, 1 + Math.random() * 2); this.w.bolts.add({ a: a.add(c.here).sub(c.at), b: b.add(c.here).sub(c.at), width: 0.07, rgb: this.w.bolt, power: 4, life: 0.4, arms: 0.5 }); } }
  hurt(n: number, from: V3) { if (!this.eye.busy) this.c.hurt(n, from); }
  /** Beaten, in there: out through the wall, and back in as soon as one likes. */
  spare(): boolean {
    const c = this.c; if (!this.ready || this.tame || this.r > 62) return false;
    if (this.r > EYE + 1.5 || this.step >= 0) {
      // Out in the cloud it hides whoever it likes: a few kilometres off, patched up, and nobody knows where.
      c.deals.fitout.hull = Math.max(c.deals.fitout.hull, 0.6); c.combat.shield = c.deals.stats.shield; this.w.clear(); this.ride = null; const L = this.lost, aim = L.state === 'dark' || L.state === 'met' || L.state === 'lit' ? L.tip : this.tips[Math.max(0, this.step)]!, d = this.p.copy(c.here).sub(aim).setY(0); if (d.lengthSq() < 1) d.set(1, 0, 0); const at = V().copy(aim).addScaledVector(d.normalize(), 3900).add(V(0, 500, 0)); c.put(at, aim, 200, true);
      for (const s of (c.traffic?.contacts ?? []) as unknown as readonly Ship[]) if (s.hostile && s.fight) { this.hid.set(s.id, { t: 9, at: c.here.clone(), lost: true }); s.hostile = false; s.fight.foe = null; s.fight.mode = 'hold'; s.fight.at.copy(aim); } c.shake(0.8); this.w.held = Math.max(1, this.w.held); this.w.sounds.thunder(1, 1); c.announce('The cloud hid you', 'Your ship is patched up, and they have lost you. Go back in when you are ready.', 6); return true;
    }
    c.deals.fitout.hull = Math.max(c.deals.fitout.hull, 0.55); c.combat.shield = c.deals.stats.shield; this.w.clear(); this.eye.resume(); const p = this.shape.path(22.4), a = this.shape.door.a; c.put(this.w.out({ x: p.x, y: 0.5, z: p.z }), this.w.out(a), 240, true); c.shake(1); this.w.held = 1; this.w.sounds.thunder(1, 1.2); c.announce('The storm threw you out', 'Your ship is patched up. What you broke stays broken. Go back in.', 6); return true;
  }

  // ------------------------------------------------------------ throwing it
  private get mark(): { at: V3; label: string; go(): void } | null {
    const c = this.c, w = this.w, L = this.lost, e = this.eye; if (e.state === 'pull') return { at: e.at, label: 'Throw it all', go: () => e.loose() }; if (!w.held) return null;
    const part = this.r < 13 ? e.aim : null; if (part) return { at: part.pos, label: part.i === 4 ? 'Throw lightning at the heart' : 'Throw lightning at the coil', go: () => { this.spendOne(part.pos, 1.2); e.zap(part); } };
    if (L.state === 'met' && L.far < THROW) return { at: L.tip, label: 'Throw lightning into the mast', go: () => { this.spendOne(L.tip); L.light(); c.doneHere('lit'); } };
    const n = this.step; if (!this.tame && n >= 0 && !(n === 3 && L.state !== 'safe' && L.state !== 'gone') && c.here.distanceTo(this.tips[n]!) < THROW) return { at: this.tips[n]!, label: 'Throw lightning at the buoy', go: () => { this.spendOne(this.tips[n]!); this.light(n); } };
    const foes = chain(c.here, this.p.set(0, 0, -1).applyQuaternion(c.flight.quat), c.foes, 3600, 2200, 1); if (foes.length) return { at: foes[0]!.pos, label: 'Throw lightning', go: () => this.strike() };
    return null;
  }
  act() { if (!this.c.flying || this.ride || this.eye.busy) return null; const m = this.mark; if (m && (this.eye.state !== 'pull' || this.w.held === 3)) return { label: m.label, do: () => m.go() }; if (this.tame && !this.run && this.c.here.distanceTo(this.tips[0]!) < 3500) return { label: 'Start the lightning run', do: () => { this.run = { t: 0, next: 1 }; this.rideS = null; this.rideAt = 0; this.w.sounds.wake(); this.c.say('Lightning run', 'Ride from buoy to buoy, then through the wall to the eye'); } }; return null; }
  private spendOne(to: V3, size = 1) { const c = this.c, w = this.w; w.held--; w.sounds.loosed(size); const nose = this.p.set(0, 0, -c.me.radius).applyQuaternion(c.flight.quat).add(c.here); w.hit(nose, to, { width: 17 * size, power: 7, arms: 0.9, quiet: true }); w.flash(nose, to, 6, 3); c.shake(0.45); this.arc(2); }
  private strike() { const c = this.c, list = chain(c.here, V(0, 0, -1).applyQuaternion(c.flight.quat), c.foes, 3600, 2200, 4); if (!list.length) return; this.spendOne(list[0]!.pos); let from = list[0]!; jolt(c, from, 220); for (const f of list.slice(1)) { this.w.hit(from.pos, f.pos, { width: 11, quiet: true }); jolt(c, f, 130); from = f; } }
  /** Lightning into one of the old buoys. */
  private light(i: number) {
    const c = this.c, w = this.w; this.wake(i); w.sounds.wake(); c.ord.blast(this.tips[i]!.clone(), V(), 40, 1); w.hit(this.tips[i]!.clone().add(V(300, 9000, -200)), this.tips[i]!, { width: 24, power: 7 }); this.rideAt = i === 3 ? 0 : 3; this.rideS = null; this.callAt = Math.min(this.callAt, 4);
    if (i < 3) c.say(`The ${NTH[i]} buoy is lit`, i === 2 ? 'The next strike will carry you towards the voice' : `The next strike will carry you to the ${NTH[i + 1]}`);
    if (i === 1) { const a = this.tips[1]!, b = this.tips[2]!, d = b.clone().sub(a).normalize(), s = V().crossVectors(d, UP).normalize(), m = a.clone().lerp(b, 0.5); this.show(m.clone().addScaledVector(s, 8000).add(V(0, 3300, 0)), m.clone().addScaledVector(s, -8000).add(V(0, 2500, 0)), 20); }
    if (i === 3) { this.opened = 1; c.shout(this.say.who, this.say.wall); c.announce('The wall is open', 'Fly through it to the eye.', 6); const a = w.out(this.shape.door.a); for (let k = 0; k < 4; k++) w.hit(k < 3 ? this.tips[k]! : this.tips[3]!, k < 3 ? this.tips[k + 1]! : a, { width: 34, power: 8, quiet: k < 2, size: 1.4 }); c.shake(1); w.sounds.dawn(); }
  }

  // ------------------------------------------------------------ what is not a ship
  /** Has it go by, with the light behind it. */
  private show(a: V3, b: V3, secs: number) { this.pass = { a, b, t: 0, secs, flash: 2 }; this.w.sounds.moan(0.7); }
  private passing(dt: number) {
    const p = this.pass!, r = this.ray; p.t += dt; const k = p.t / p.secs; if (k >= 1 || this.eye.state === 'heart') { this.pass = null; r.seen = false; return; } r.seen = true; r.pos.copy(p.a).lerp(p.b, k); r.pos.y -= Math.sin(k * Math.PI) * 700; const d = this.p.copy(p.b).sub(p.a); d.y = -Math.cos(k * Math.PI) * 2200 + d.y; r.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(this.q.set(0, 0, 0), d.normalize(), UP)); r.update(this.c.time * 0.9, 0.12);
    if ((p.flash -= dt) < 0) { p.flash = 1.1 + Math.random() * 0.8; const to = this.p.copy(r.pos).sub(this.c.here).normalize(), at = r.pos.clone().addScaledVector(to, 2600); this.w.flash(at, at.clone().add(V(900, 300, -500)), 8, 2.4); this.w.boom(at.distanceTo(this.c.here), 0.8); }
  }
  /** Afterwards it has the place to itself, and goes round. */
  private swim() { const r = this.ray, a = this.c.time * 0.05, R = 5600, c = this.eye.at; r.seen = this.r < 40; this.q.set(Math.cos(a) * R, 1500 + Math.sin(a * 3) * 900, Math.sin(a) * R).add(c); r.pos.copy(this.q); const v = this.p.set(-Math.sin(a), Math.cos(a * 3) * 0.48, Math.cos(a)).normalize(), up = this.q.copy(UP).addScaledVector(V(Math.cos(a), 0, Math.sin(a)), -0.55).normalize(); r.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), v, up)); r.update(this.c.time * 0.8, 0.8); }

  private won() { const c = this.c, f = c.flight; this.aft = 0; this.tame = true; this.w.held = 0; this.w.clear(); f.throttle = 0.25; c.shake(0.4); c.doneHere('calm'); }
  private after(dt: number) {
    const c = this.c, w = this.w, t0 = this.aft, t = (this.aft += dt), at = (x: number) => t >= x && t0 < x; if (at(3)) { w.sounds.thunder(1, 1.5); c.shake(0.7); } if (at(5)) w.sounds.dawn(); if (at(6.5)) c.finish(); if (at(9)) c.shout(this.say.who, this.say.won); if (at(13)) c.pay(8000, `Reward for bringing the ${this.say.ship} home`); if (at(16)) w.sounds.moan(0.6); if (at(34)) { this.lost.set('gone'); c.shout(this.say.who, this.say.after); } if (t > 40) this.aft = -1;
  }

  // ------------------------------------------------------------ hide and seek
  /** Nobody can aim at what they cannot see. It goes for both sides. */
  private hiding(dt: number) {
    if ((this.look -= dt) > 0) return; this.look = 0.25; const c = this.c, t = c.traffic; if (!t || !this.within) return;
    for (const s of t.contacts as unknown as readonly Ship[]) {
      const f = s.fight; if (s.dead) continue; if (!f) { this.stray(s); continue; } let h = this.hid.get(s.id); if (!s.hostile && !h?.lost) continue; const far = s.pos.distanceTo(c.here); if (!h) this.hid.set(s.id, (h = { t: 0, at: s.pos.clone(), lost: false })); const see = far < 500 || (far < 9000 && this.shape.between(this.me, this.w.into(s.pos, this.k2)) < 3);
      if (see) { h.at.copy(c.here); h.t = 0; if (h.lost) { h.lost = false; s.hostile = true; f.mode = 'close'; f.t = 3; } } else if (!h.lost && (h.t += 0.25) > 1.2) { h.lost = true; s.hostile = false; f.foe = null; f.mode = 'hold'; f.at.copy(h.at); c.combat.lock.clear(); if (!this.hidTold) { this.hidTold = true; c.say('They have lost you in the cloud', 'You cannot lock on to them from here either'); } } else if (h.lost) f.at.lerp(c.here, 0.012);
    }
    while (this.gone1.length) t.remove(this.gone1.pop()!);
  }

  /** Nobody sensible flies through the middle of this on the way to somewhere else. Whoever does is gone as soon as nobody can see them. */
  private stray(s: Ship) { if (s.hostile || s.held || s.title || this.r > 60 || !LANES.has(s.job)) return; const p = this.w.into(s.pos, this.k2); if (Math.hypot(p.x, p.z) < 58 && Math.abs(p.y) < 40 && (s.pos.distanceTo(this.c.here) > 16e3 || this.shape.between(this.me, p) > 2)) this.gone1.push(s.id); }
  private gone1: string[] = [];

  // ------------------------------------------------------------ lights
  private lamps(dt: number) {
    const w = this.w, L = w.lamps, c = this.c, t = c.time, B = w.bolt; if (this.r < 90) {
      this.tips.forEach((p, i) => { const on = this.lit[i], b = on ? 1 : Math.max(0, Math.sin(t * 2.1 + i * 1.7)) ** 10; L.add(p, on ? 300 : 130, on ? B[0] * 2.4 : 2.6 * b, on ? B[1] * 2.4 : 0.9 * b, on ? B[2] * 2.4 : 0.25 * b, on ? 0.4 + i * 0.1 : 0); }); this.lost.lamps();
      // What the ship is carrying goes round it, where it can be counted.
      const R = Math.max(c.me.radius, 12) * 0.95, out = c.group.visible ? 1 : 0; for (let i = 0; i < w.held * out; i++) { const a = t * 1.9 + (i * 6.283) / 3; this.p.set(Math.cos(a) * R, Math.sin(a) * R, -R * 0.1 + Math.sin(t * 2.3 + i) * R * 0.2).applyQuaternion(c.flight.quat).add(c.here); L.add(this.p, R * 0.34, B[0] * 1.5, B[1] * 1.5, B[2] * 1.5, 0.7 + i * 0.13); }
      if (w.held && out && Math.random() < dt * 0.9 * w.held) this.arc(1);
    } L.flush(t);
  }

  // ------------------------------------------------------------ what the game asks
  limit(p: V3): number {
    const m = this.w?.into(p, this.k); if (!m || !this.ready) return Infinity; const r = Math.hypot(m.x, m.y * 1.3, m.z); if (r > 62) return 950 + (r - 62) * 420; const thick = this.w.thick; let v = (950 - 260 * thick) * (this.surge > 0 ? 1.7 : 1); const g = this.gap(p); if (g < 3000) v = Math.min(v, Math.max(260, g * (r < 12 || this.lost.far < 6000 ? 0.42 : 1.1))); return v;
  }
  gap(p: V3): number { if (!this.ready) return Infinity; let g = Infinity; for (const t of this.tips) { const d = t.distanceTo(p); if (d > 2500) { g = Math.min(g, d - 1000); continue; } const q = this.q.copy(p).sub(t), y = clamp(-q.y, 0, TIP * TALL * 1.6), body = y > (TIP - 24) * TALL ? 34 * TALL : 9 * TALL; g = Math.min(g, Math.hypot(q.x, q.y + y, q.z) - body); } g = Math.min(g, this.lost.gap(p)); return Math.min(g, this.eye.gap(p)); }
  wall(from: V3, dir: V3, range: number) { return this.ready && this.r < 30 ? this.eye.wall(from, dir, range) : Infinity; }
  push(p: V3, _v: V3, out: V3): V3 {
    if (!this.ready) return out; const dt = Math.max(this.c.dt, 1 / 240); if (this.kick.lengthSq() > 0) { out.addScaledVector(this.kick, 1 / dt); this.kick.set(0, 0, 0); } if (!this.within || this.tame) return out; const m = this.me, r = Math.max(this.r, 1), t = this.c.time;
    // Round with the storm, more the further in.
    const g = this.gale, k = r > EYE ? 5 + 7 * smoothstep(50, 20, r) : 0, spin = -this.shape.hand; this.p.set(-m.z / r * spin * k, Math.sin(t * 0.7 + r) * 3, (m.x / r) * spin * k); if (g > 0) { if (this.tunnel(m, 0.6)) this.p.add(this.q.set(Math.sin(t * 1.3) * 30, Math.sin(t * 1.9 + 1) * 26, Math.cos(t * 1.1) * 30)); else this.p.add(this.q.set((m.x / r) * 620 * g, 0, (m.z / r) * 620 * g)); } out.add(this.p.applyQuaternion(this.turn));
    // The line draws a ship in, a little, when it is nearly time.
    const s = this.w.best; if (s && s.wait - s.t < 2.4) { along(s.a, s.b, p, this.p); const d = this.p.sub(p), L = d.length(); const R = s.kind === 'ride' ? 1900 : 1100; if (L > 40 && L < R) out.addScaledVector(d, ((s.kind === 'ride' ? 130 : 70) * smoothstep(R, R * 0.45, L)) / L); } return out;
  }
  steer(dt: number, inp: FlightInput, f: Flight): boolean {
    if (this.ready && this.eye.busy) { f.vel.set(0, 0, 0); return true; } const s = this.ride; if (!s) return false; const L = s.a.distanceTo(s.b), d = this.p.copy(s.b).sub(s.a).divideScalar(L); if (!inp.throttleDown) s.free = true; else if (s.free) s.to = Math.min(s.to, s.t); const slow = smoothstep(0, 1800, s.to - s.t); s.t += dt * (900 + RIDE * slow);
    const w = 90 * Math.min(1, slow * 2), t = this.c.time; f.vel.copy(d).multiplyScalar(700 + 900 * slow); this.q.copy(s.a).addScaledVector(d, s.t).add(V(Math.sin(t * 9) * w, Math.sin(t * 7.3 + 1) * w, Math.cos(t * 8.1) * w)); f.pos.lerp(this.q, damp(9, dt)); if (f.pos.distanceTo(this.q) > 1500) f.pos.copy(this.q);
    const m = new THREE.Matrix4().lookAt(V(), d, UP.clone().applyAxisAngle(d, Math.sin(t * 2.2) * 0.7)); f.quat.slerp(new THREE.Quaternion().setFromRotationMatrix(m), damp(5, dt)); this.c.shake(dt * 1.6); if (Math.random() < dt * 14) this.arc(1); if (Math.random() < dt * 7) { const a = f.pos.clone().addScaledVector(d, 900); this.w.hit(a, a.clone().addScaledVector(d, 2200).add(V((Math.random() - 0.5) * 900, (Math.random() - 0.5) * 900, (Math.random() - 0.5) * 900)), { quiet: true, width: 9, life: 0.35 }); this.w.flash(a, a, 4, 1.6); }
    if ((s.lay -= dt) < 0) { s.lay = 0.12; this.w.bolts.move(s.bolt, s.bolt.spec.a, s.bolt.spec.b); } if (s.t >= s.to) { this.ride = null; this.w.bolts.stop(s.bolt); f.vel.copy(d).multiplyScalar(620); f.throttle = 0.65; this.rideAt = 5; this.w.sounds.burst(1, true); } return true;
  }
  camera(pos: V3, quat: THREE.Quaternion): number | null { if (!this.ready) return null; const o = this.eye.camera(pos, quat); if (o !== null) return o; if (this.ride) { const k = smoothstep(0, 0.5, (this.ride.to - this.ride.t) / RIDE); return 62 + 24 * k; } return null; }
  foes(): readonly Foe[] { return this.ready && this.r < 10.5 && Math.abs(this.me.y) < 14 && this.eye.state !== 'asleep' && this.eye.state !== 'dead' ? this.eye.foes : NONE; }
  struck(id: string, damage: number, _at: V3, _s: unknown, mine: boolean) { this.eye.struck(id, damage, mine); }
  get calm() { return true; }
  held() { return this.ride ? 'You are riding lightning. Slow down (S) to let go first.' : this.ready && this.eye.busy ? 'Not while the lightning is going out' : null; }
  get sub(): string | undefined { if (!this.ready) return undefined; const n = this.w.held, a = this.r < 11 ? this.eye.tally : ''; return this.run ? `Lightning run: ${this.run.t.toFixed(1)} seconds` : `Lightning held: ${n} of ${FULL}${a ? ` · ${a}` : ''}`; }
  prompts(): [string, string][] { if (!this.ready || !this.within) return []; if (this.ride) return [['S', 'Let go']]; if (this.eye.state === 'throw') return [['Space', 'Skip']]; return []; }
  goal() {
    if (!this.ready) return null; const c = this.c, w = this.w, n = this.step, L = this.lost, e = this.eye.state, title = c.spot.name, near = w.best, have = w.held > 0, hold = `You are holding ${w.held} of ${FULL}.`, get = 'Catch some lightning first: be on a shining line when it strikes.';
    if (this.ride) return { title, step: 'Hold on.' };
    if (this.run) return { title: 'Lightning run', step: this.run.next < 4 ? `Ride the line to the ${NTH[this.run.next]} buoy.` : 'Fly through the wall to the eye.' };
    if (this.tame) return { title, step: this.aft >= 0 ? 'The storm is over.' : 'The storm is calm. Start a lightning run at the first buoy, or have a look round the eye.' };
    if (this.r > 58) return { title, step: 'Fly into the canyon between the clouds.' };
    if (e === 'throw' || (e === 'dead' && n < 0)) return { title: 'The heart of the storm', step: 'It is breaking up.' };
    if (this.r < EYE + 1 && n < 0) { if (e === 'coils') return { title: 'The eye of the storm', step: have ? `Throw lightning at a coil to break its shield, then shoot it. ${hold}` : 'Get on the lines the engine throws at you. Every strike you catch is one to throw back.' }; if (e === 'heart') return { title: 'The heart of the storm', step: have ? `Throw lightning into the heart, then shoot it. ${hold}` : 'Catch the next strike. Keep above or below the sweeping arcs.' }; if (e === 'pull') return { title: 'The heart of the storm', step: w.held === 3 ? 'The whole storm is in your ship. Throw it all.' : 'Hold on. Every buoy is about to strike you.' }; }
    if (n < 0) return { title, step: 'Go through the opening in the wall. Hold your course: the wind shoves.' };
    if (n === 3 && L.state === 'dark') return { title, step: L.far > 9000 ? 'Ride the line towards the voice on the radio.' : `Find who is calling. Look for ships when the lightning flashes behind them. The signal is ${L.far < 3000 ? 'very loud' : L.far < 6000 ? 'clear' : 'faint'}.` };
    if (n === 3 && L.state === 'met') return { title: this.say.ship, step: have ? 'Fly to the ship and throw lightning into its mast.' : get }; if (n === 3 && L.state === 'lit') return { title: this.say.ship, step: L.left ? 'Fight off the wreckers. They lose you in thick cloud, and lightning jumps between them.' : 'Keep close to the ship.' };
    const here = c.here.distanceTo(this.tips[n]!) < THROW * 1.8; if (n > 0 && !here && this.rideS && !this.rideS.dead) return { title, step: `Get on the shining line. It strikes in ${Math.ceil(this.rideS.wait - this.rideS.t)} and carries you to the ${NTH[n]} buoy.` };
    if (!have) return { title, step: near ? `Get on the shining line before it strikes: ${Math.ceil(near.wait - near.t)}` : `Wake the ${NTH[n]} buoy. ${get}` }; return { title, step: `Fly to the ${NTH[n]} buoy and throw lightning at it. ${hold}` };
  }
  private marks: { key: string; pos: V3; label: string; sub?: string; css?: string; edge?: boolean }[] = [];
  sights() {
    const o = this.marks; o.length = 0; if (!this.ready || this.r > 130) return o; const c = this.c, w = this.w, n = this.step, L = this.lost, e = this.eye; if (this.ride || e.busy) return o; const km = (p: V3) => { const d = p.distanceTo(c.here); return d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`; };
    if (this.r > 58 && !this.tame) { const p = this.shape.path(55), a = w.out({ x: p.x, y: 1.5, z: p.z }); o.push({ key: 'storm-in', pos: a, label: 'Way in', sub: km(a), css: BLUE, edge: true }); return o; }
    const s = w.best; if (s) { const f = this.p.set(0, 0, -1).applyQuaternion(c.flight.quat).multiplyScalar(Math.max(c.flight.vel.length(), 300) * Math.max(s.wait - s.t, 0.4)).add(c.here), at = V(), on = V(), ride = s.kind === 'ride', L = Math.max(s.a.distanceTo(s.b), 1), a = ride ? s.a.clone().lerp(s.b, Math.min(0.3, 1400 / L)) : s.a, b = ride ? s.a.clone().lerp(s.b, 0.45) : s.b; along(a, b, f, at); along(a, b, c.here, on); const d = on.distanceTo(c.here), room = ride ? SURF_NEAR * 0.8 : CATCH; o.push({ key: 'storm-line', pos: at, label: d < room ? 'On the line' : 'Get on the line', sub: `${Math.max(1, Math.ceil(s.wait - s.t))}`, css: d < room ? '#b8ffc9' : BLUE, edge: true }); }
    if (this.tame) { if (!this.run && this.aft < 0) o.push({ key: 'storm-run', pos: this.tips[0]!, label: 'Lightning run', sub: c.best('run') ? `Best: ${c.best('run')!.toFixed(1)} s` : 'Starts here', css: GOLD, edge: this.r > 12 }); else if (this.run) o.push({ key: 'storm-rod', pos: this.run.next < 4 ? this.tips[this.run.next]! : e.at, label: this.run.next < 4 ? 'Next buoy' : 'The eye', css: GOLD, edge: true }); return o; }
    if (n < 0) { if (this.r > EYE) { const D = this.shape.door, m = this.me, by = Math.hypot(m.x - D.a.x, m.y - D.a.y, m.z - D.a.z) > 2.2 && !this.tunnel(m, 0), p = by ? w.out(D.a) : w.out(D.b); o.push({ key: 'storm-door', pos: p, label: by ? 'Way through the wall' : 'The eye', sub: km(p), css: GOLD, edge: true }); } else if (e.state === 'coils') { const p = e.aim; if (p && w.held) o.push({ key: 'storm-aim', pos: p.pos, label: 'Lightning goes here', css: BLUE, edge: true }); } else if (e.state === 'heart' || e.state === 'pull') o.push({ key: 'storm-aim', pos: e.at, label: 'The heart', sub: km(e.at), css: '#ff9a8a', edge: true }); return o; }
    if (n === 3 && L.state !== 'safe') { if (L.seen && L.far < 14e3) o.push({ key: 'storm-ship', pos: L.tip, label: L.state === 'dark' ? 'The voice' : this.say.ship, sub: km(L.tip), css: this.say.css, edge: true }); return o; }
    o.push({ key: 'storm-rod', pos: this.tips[n]!, label: `The ${NTH[n]} buoy`, sub: km(this.tips[n]!), css: GOLD, edge: true }); return o;
  }
  dispose() { this.gone = true; this.work = null; for (const s of (this.c.traffic?.contacts ?? []) as unknown as readonly Ship[]) if (this.hid.get(s.id)?.lost) s.hostile = true; this.lost?.dispose(); this.eye?.dispose(); this.ray?.dispose(); this.rods?.dispose(); this.group?.removeFromParent(); this.shade?.removeFromParent(); this.w?.dispose(); this.gloom?.dispose(); this.cloud?.dispose(); this.cloud = null; this.ready = false; }
}
export default ((c) => new Storm(c)) satisfies WonderMaker;
