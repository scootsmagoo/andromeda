import * as THREE from 'three';
import { TAU, clamp, damp, smoothstep } from '../../../core/math';
import { spend } from '../../../core/spare';
import { Burst } from '../../../render/wilds/nova-burst';
import { Embers, Glints, Plume } from '../../../render/wilds/nova-fire';
import { Star } from '../../../render/wilds/nova-star';
import { DECK, FLEET, Lot, Rocks, SEGS, Skin, bus, ferry, fleetHull, lamphouse, legs, longleg, piece, pod, sail, shield, town } from '../../../render/wilds/nova-town';
import { Floating } from '../../../render/stationkit';
import type { Shot } from '../../../render/ordnance';
import type { Foe } from '../../combat';
import { lookQuat, type Flight, type FlightInput } from '../../flight';
import type { WildCtx, Wonder, WonderMaker } from '../kit';
import { After } from './after';
import { BLUE, BOATS_N, CLUB_N, EACH, GOLD, V, WARM, type Isle, type Sight, type V3 } from './bits';
import { Bus, Herd, Keep, Loose, Tow, type Task } from './jobs';
import { FLARE, HARBOUR, HOOP, JOBS, LAMP, LAMP_AT, LEGS, R, SHADES, TOWNS, WORTH, age, at, beat, front, scorch, shelter, sheltered, spentAt, type Flare, type Job } from './plan';
import { Escape } from './run';
import { Noise } from './sound';
import { AWAY, BOATS, BRINK, CALLS, DOT, HELLO, NAME } from './words';

const a = V(), b = V(), d = V(), UP = V(0, 1, 0), q0 = new THREE.Quaternion(), NONE: readonly Foe[] = [];

/** Which way it lies: the hoop a little aslant to whoever comes to it by the usual way, and angle 0 toward them. */
function lie(c: WildCtx, q: THREE.Quaternion) {
  const p = c.world.planets.find((o) => o.def.id === c.spot.planet) ?? c.world.planets[0]!, out = c.at.clone().sub(p.pos).normalize(), up = V(0, 1, 0).addScaledVector(out, -out.y).normalize().multiplyScalar(Math.cos(0.3)).addScaledVector(out, Math.sin(0.3)).applyAxisAngle(out, 0.2);
  const x = out.addScaledVector(up, -out.dot(up)).normalize(); return q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, x.clone().cross(up)));
}

export class Nova implements Wonder {
  ready = false; readonly quat = new THREE.Quaternion(); readonly inv = new THREE.Quaternion(); readonly scene: Floating; readonly fx: Floating; readonly star: Star; readonly skin: Skin; readonly noise: Noise;
  glints!: Glints; embers!: Embers; plume!: Plume; burst!: Burst; rocks!: Rocks; rubble!: Rocks; hoop!: Lot; stilts!: Lot; long!: Lot; decks: Lot[] = []; shields!: Lot; house!: Lot; pods!: Lot; bus!: Lot; sail!: Lot; fleet: Lot[] = []; ferries!: Lot;
  private work: (() => boolean | void)[];
  /** The ship and the eye, its own axes, metres from the middle; and how the ship is moving. */ readonly me = V(); readonly vel = V(); readonly eye = V(); far = 1e9;
  readonly isles: Isle[]; readonly ferry = V(); readonly ferryQ = new THREE.Quaternion(); readonly lampP = V(); readonly lampQ = new THREE.Quaternion(); lampLit = 1; /** Whether the house still hangs on its leg. */ hung = true;
  tasks!: Record<Job, Task>; stage: 'calls' | 'brink' | 'run' | 'after' = 'calls'; flare: Flare | null = null; escape!: Escape; after!: After; private beatT = 0; private pulse = 0; private rings = [0, 0, 0, 0]; private lurch = 0; private said = new Set<string>(); private queue: { at: number; run: () => void }[] = []; clock = 0; private low = 0; private openT = 0; private ticked = 0; readonly glow = new THREE.Color(); private hit = 0; standing = true;

  constructor(readonly c: WildCtx) {
    lie(c, this.quat); this.inv.copy(this.quat).invert(); const w = c.world; this.scene = new Floating(w, c.at); this.fx = new Floating(w, c.at); for (const g of [this.scene, this.fx]) g.quaternion.copy(this.quat); w.scene.add(this.scene); w.fx.add(this.fx);
    this.star = new Star(w, this.scene, this.fx, c.at, this.quat, c.spot.seed); this.skin = new Skin(w, c.at); this.noise = new Noise(c.audio); 
    this.isles = TOWNS.map((t, i) => { const p = at(t.angle, HOOP + LEGS), u = i - 2; return { i, p, v: V(), q: new THREE.Quaternion().setFromUnitVectors(UP, a.copy(p).normalize()).multiply(q0.setFromAxisAngle(UP, i * 1.3)), burn: 0, how: 'legs', t: 0, from: p.clone(), slot: V(HARBOUR + 2600 - Math.abs(u) * 900, (i % 2 ? 1 : -1) * 1900 + 300, u * 2300), hurt: 0 } as Isle; });
    at(0.03, 28.2e3, -500, this.ferry); this.work = [
      () => this.star.cells.build(),
      () => { this.hoop = new Lot(this.skin, piece(w.tier === 'least' || w.tier === 'low'), SEGS, this.scene); this.wheel(); },
      ...[0, 1, 2].map((k) => () => { const of = this.isles.filter((t) => TOWNS[t.i]!.kind === k), lot = new Lot(this.skin, town(k), of.length, this.scene); this.decks.push(lot); }),
      () => { this.stilts = new Lot(this.skin, legs(), 5, this.scene); this.long = new Lot(this.skin, longleg(), 1, this.scene); this.isles.forEach((t, i) => { a.copy(t.p).normalize(); this.stilts.put(i, b.copy(a).multiplyScalar(HOOP), t.q); }); at(LAMP_AT, 1, 0, a); this.long.put(0, b.copy(a).multiplyScalar(HOOP), q0.setFromUnitVectors(UP, a.negate())); },
      () => { this.shields = new Lot(this.skin, shield(), SHADES.length, this.scene); SHADES.forEach((s, i) => { if (!s.moon) this.shields.put(i, s.at, q0.setFromUnitVectors(UP, a.copy(s.at).normalize().negate()), s.r); }); },
      () => { this.house = new Lot(this.skin, lamphouse(), 1, this.scene); this.placeLamp(at(LAMP_AT, LAMP, 0, a), 1); },
      () => { this.pods = new Lot(this.skin, pod(), 7, this.scene); this.bus = new Lot(this.skin, bus(), 1, this.scene); this.sail = new Lot(this.skin, sail(), 1, this.scene); },
      ...FLEET.map((_, i) => () => { this.fleet.push(new Lot(this.skin, fleetHull(i, false), EACH, this.scene)); }),
      () => { this.ferries = new Lot(this.skin, ferry(), 2, this.scene); lookQuat(V(1, 0.02, 0.35).normalize(), UP, this.ferryQ); },
      () => { this.rocks = new Rocks(w, this.star.cells.tex, 8, this.scene); this.rubble = new Rocks(w, this.star.cells.tex, 20, this.scene, 7); this.moons(true); },
      () => { this.glints = new Glints(w, this.fx); this.embers = new Embers(w, this.fx); this.plume = new Plume(w, this.fx); this.burst = new Burst(w, this.quat); },
      () => { this.tasks = { boats: new Loose(this), tow: new Tow(this), herd: new Herd(this), bus: new Bus(this), keep: new Keep(this) }; this.escape = new Escape(this); this.after = new After(this); this.restore(); },
    ];
  }
  private wheel() { for (let i = 0; i < SEGS; i++) { const w = (i / SEGS) * TAU; this.hoop.put(i, at(w, HOOP), q0.setFromAxisAngle(UP, -w)); this.hoop.look(i, 1, 1, (i * 0.37) % 1, i % 7 === 3 ? 0.5 : 0.1); } }
  /** As it all stood, for those who want to fly it again. */
  rebuild() { this.wheel(); this.isles.forEach((_, i) => { a.copy(at(TOWNS[i]!.angle, 1)); this.stilts.put(i, b.copy(a).multiplyScalar(HOOP), q0.setFromUnitVectors(UP, a)); this.stilts.look(i, 0, 0.1, 0.2, 0.5); }); this.long.mesh.visible = false; this.star.u.uSize.value = this.star.u.uLive.value = 1; }
  /** Everything as it was before the run, for somebody who has thought better of it. The star has not gone yet; it can wait. */
  back() { this.stand(true); this.rebuild(); this.star.u.uAge.value = 1; this.burst.ball.mesh.visible = false; this.isles.forEach((t) => { t.how = 'out'; t.p.copy(t.slot); t.v.set(0, 0, 0); t.q.setFromUnitVectors(UP, a.set(1, 0, 0)); }); this.placeLamp(a.set(36.4e3, 1100, -700).clone(), 1); this.stage = 'brink'; }
  /** Nothing left over from the run. */
  rubbleOff() { for (let i = 0; i < this.rocks.n; i++) this.rocks.hide(i); for (let i = 0; i < this.rubble.n; i++) this.rubble.hide(i); this.rocks.u.uBlow.value = 0; }
  moons(on: boolean) { SHADES.filter((s) => s.moon).forEach((s, i) => { if (!on) { this.rocks.hide(i); return; } this.rocks.seed(i, 0.17 * i + 0.3, false); this.rocks.put(i, s.at, q0.setFromEuler(new THREE.Euler(i, i * 2, 0)), s.r); }); }
  /** What stood still round the star: there, or not. */
  stand(on: boolean) { this.standing = on; this.star.seen = on; this.moons(on); for (const l of [this.hoop, this.stilts, this.long, this.shields]) l.mesh.visible = on; }
  /** Takes up where it was left. */
  private restore() {
    const c = this.c; for (const j of JOBS) if (c.has(j)) this.settle(j); this.star.u.uAge.value = age(this.count);
    if (c.has('over')) { this.stage = 'after'; this.after.settle(); } else if (this.count === 5) { this.stage = 'brink'; this.isles[4]!.how = 'out'; }
  }
  /** As it is once a job has been done some other time. */
  private settle(j: Job) { this.tasks[j].over(); const t = this.leaver(j); if (t) { t.how = 'out'; t.p.copy(t.slot); } }
  private leaver(j: Job): Isle | null { return j === 'boats' ? this.isles[0]! : j === 'tow' ? this.isles[1]! : j === 'herd' ? this.isles[2]! : j === 'bus' ? this.isles[3]! : this.isles[4]!; }
  get count() { return JOBS.filter((j) => this.c.has(j)).length; }
  get film() { return this.stage === 'run' && this.escape.filming; }
  get calm() { return this.stage !== 'after'; }
  get engaged() { return this.stage === 'run' || !!this.busy || !!this.flare || (this.stage === 'after' && this.far < 70e3 && !this.c.has('visited')); }
  get bare() { return this.stage === 'run' ? this.escape.filming : !!this.busy?.bare; }
  get shut() { return this.stage === 'run'; }
  get sub() { return this.stage === 'after' ? 'A new light' : this.stage === 'run' ? 'Going up' : ['Restless', 'Worse than usual', 'Swelling', 'Cracking', 'Nearly gone', 'About to go'][this.count]; }
  world(p: V3, out = V()) { return out.copy(p).applyQuaternion(this.quat).add(this.c.at); }
  local(p: V3, out = V()) { return out.copy(p).sub(this.c.at).applyQuaternion(this.inv); }
  dir(p: V3, out = V()) { return out.copy(p).applyQuaternion(this.quat); }
  wait(secs: number, run: () => void) { this.queue.push({ at: this.clock + secs, run }); }
  /** Somebody on the radio; once only, if it is given a name. */
  shout(who: string, line: string, once?: string) { if (once) { if (this.said.has(once)) return; this.said.add(once); } this.c.shout(who, line); this.noise.chatter(who[0] !== 'O' && who[0] !== 'M'); }
  open(j: Job) { const c = this.c; if (c.has(j) || this.stage !== 'calls') return false; if (j === 'boats' || j === 'tow') return true; if (!c.has('boats') || !c.has('tow')) return false; if (j !== 'keep') return true; return c.has('herd') && c.has('bus'); }
  get busy(): Task | null { if (!this.tasks) return null; for (const j of JOBS) if (this.tasks[j].busy) return this.tasks[j]; return null; }
  placeLamp(p: V3, lit: number) { this.lampP.copy(p); this.lampQ.setFromUnitVectors(UP, d.copy(p).normalize()); this.house.put(0, p, this.lampQ); this.house.look(0, 1, lit, 0.4, 0); this.lampLit = lit; }
  placeBoat(k: number, p: V3, dir: V3, up: V3, burn: number, s = 1) { const l = this.fleet[k % FLEET.length]!, i = Math.floor(k / FLEET.length), z = FLEET[k % FLEET.length]![2] * s; l.put(i, p, lookQuat(dir, up, q0), z); l.look(i, burn, 1, (k * 0.31 + 0.1) % 1, 0); if (burn > 0.05) { d.copy(p).addScaledVector(dir, -15 * z); this.glints.glare(d, 26 * z, BLUE, 1.1 * burn); } }
  hideBoat(k: number) { this.fleet[k % FLEET.length]!.hide(Math.floor(k / FLEET.length)); }

  // ------------------------------------------------------------------ every frame
  update(dt: number, c: WildCtx) {
    if (!this.ready) { if (!spend(5, () => { if (this.work[0]!() !== false) this.work.shift(); return !this.work.length; })) return; this.ready = true; }
    this.clock += dt; this.local(c.here, this.me); this.vel.copy(c.flight.vel).applyQuaternion(this.inv); this.local(c.world.camPos, this.eye); this.far = this.me.length(); for (let i = 0; i < this.queue.length; i++) if (this.queue[i]!.at <= this.clock) { const q = this.queue.splice(i--, 1)[0]!; if (!c.talk.isOpen) q.run(); else { q.at = this.clock + 0.5; this.queue.push(q); break; } }
    this.glints.begin(this.eye); this.throb(dt); const near = c.world.camPos.distanceTo(c.at) < 190e3 || this.stage === 'run';
    if (this.stage === 'run') this.escape.update(dt); else if (this.stage === 'after') this.after.update(dt); else this.calls(dt);
    if (this.standing) this.lights(); if (near) this.isle(dt); this.flares(dt); this.shine(); this.star.update(dt, c.time); this.rocks.update(this.glow, this.inv); this.rubble.update(this.glow, this.inv); this.burst.update(c.time, this.eye); this.glints.flush();
    const blow = this.stage === 'run' ? this.escape.blow : 260, k = this.stage === 'after' ? 0.35 : clamp(1.5 - this.far / 45e3, 0, 1) * 0.9; this.embers.update(dt, this.eye, this.vel, blow, this.stage === 'run' ? this.escape.sparks : k, this.stage === 'run' ? this.escape.heat : 0);
  }
  away(dt: number) { if (this.ready) this.star.update(dt, this.c.time); }

  /** The heart of it. */
  private throb(dt: number) {
    const u = this.star.u, still = this.stage === 'after' || (this.stage === 'run' && this.escape.still); u.uAge.value += clamp(age(this.count) - u.uAge.value, -1, dt * 0.09); this.pulse *= Math.exp(-dt * 3.4); this.lurch *= Math.exp(-dt * 0.8);
    for (let i = 0; i < 4; i++) if (this.rings[i]! > 0) { this.rings[i]! += dt * 15; if (this.rings[i]! > 64) this.rings[i] = 0; } if (!still && (this.beatT -= dt) < 0) { const g = beat(u.uAge.value); this.beatT = g; this.pulse = 1; let i = this.rings.indexOf(0); if (i < 0) i = 0; this.rings[i] = 10.1; this.noise.beat(clamp(1.25 - this.far / 95e3, 0, 1) * (0.55 + 0.5 * u.uAge.value), u.uAge.value); if (u.uAge.value > 0.55 && this.far < 40e3) this.c.shake(0.05 * u.uAge.value); }
    u.uBeat.value = Math.min(1.6, this.pulse + this.lurch); u.uRing.value.set(...(this.rings as [number, number, number, number])); const inRun = this.stage === 'run'; this.noise.tend(still ? 0 : smoothstep(46e3, 11e3, this.far) * 0.85 + this.lurch * 0.3, inRun ? this.escape.loud : 0);
  }
  /** What its light is on things, just now. */
  private shine() {
    const u = this.star.u, k = 0.85 + 0.35 * u.uBeat.value + 0.55 * u.uAge.value; if (this.stage === 'after') this.glow.setRGB(2.4, 3.3, 5.2).multiplyScalar(1.5 + 0.5 * this.after.pulse); else if (this.stage === 'run') this.escape.light(this.glow); else this.glow.setRGB(9.5, 3.7 + 1.6 * u.uAge.value, 1.15 + 1.5 * u.uAge.value).multiplyScalar(k); this.skin.update(this.c.time, this.glow, this.stage === 'run' ? this.escape.sun : 1);
    // And on the ship of whoever is looking.
    const S = this.c.world.self, near = clamp(R / Math.max(this.far, R), 0, 1) ** 1.25; S.uStarAmb.value.r += this.glow.r * near * 0.05; S.uStarAmb.value.g += this.glow.g * near * 0.05; S.uStarAmb.value.b += this.glow.b * near * 0.05;
  }
  /** Calls for help, and what comes of them. */
  private calls(dt: number) {
    const c = this.c; if (c.flying && this.far < 100e3) { if (this.stage === 'calls') { if (!this.said.has('hello')) { this.said.add('hello'); this.wait(1.5, () => this.shout(DOT, HELLO[0]!)); this.wait(9, () => { if (!this.count) this.shout(DOT, HELLO[1]!); }); }
      this.openT += dt; for (const j of JOBS) if (this.open(j) && !this.said.has(`call-${j}`)) { const t = this.tasks[j], other = JOBS.some((o) => o !== j && this.open(o)); if (this.busy && this.busy !== t) continue; if (t.at.distanceTo(this.me) < (other ? 16e3 : 70e3) && this.openT > 6) { this.said.add(`call-${j}`); this.shout(CALLS[j][0], CALLS[j][1]); } } } }
    for (const j of JOBS) this.tasks[j].update(this.open(j) ? dt : 0, this.open(j)); this.traffic(); this.scald(dt);
    if (this.stage === 'brink') { const m = this.escape.start; this.glints.ring(m, a.set(1, 0, 0), 420, 7, GOLD, 1.5 + 0.8 * Math.sin(this.clock * 4), 40, this.clock * 0.3, 5); if (c.flying && this.me.distanceTo(m) < 1500) { this.stage = 'run'; this.escape.begin(false); } }
  }
  /** Little boats going out from the towns that are left, so that somebody is always going the right way. */
  private traffic() { for (let k = CLUB_N; k < BOATS_N; k++) { const t = this.isles[k % 5]!, home = t.how === 'legs' ? t.from : null, w = ((this.clock * 0.011 + k * 0.137) % 1), to = b.set(HARBOUR + 400 + (k % 4) * 500, (k % 5 - 2) * 420, ((k * 7) % 9 - 4) * 520); if (!home || w > 0.985) { if (home) { this.hideBoat(k); continue; } a.set(Math.sin(this.clock * 0.02 + k), 0.1, Math.cos(this.clock * 0.02 + k)).normalize(); this.placeBoat(k, to.addScaledVector(a, 90), a, UP, 0.2); continue; }
    const g = Math.atan2(home.z, home.x) * (1 - w), r = THREE.MathUtils.lerp(HOOP + LEGS + 380, to.x, w), p = at(g, r, THREE.MathUtils.lerp(((k % 3) - 1) * 300, to.y, w), a); p.z += to.z * w * w; const g2 = Math.atan2(home.z, home.x) * (1 - w - 0.01); at(g2, r + (to.x - HOOP) * 0.01, p.y, b).sub(at(g, r, p.y, d)).normalize(); this.placeBoat(k, p, b.clone(), UP, 1); } }
  /** Too near it, it burns, and says so first. */
  private scald(dt: number) { const c = this.c; if (!c.flying || this.far > R + 1500) { this.low = 0; return; } const h = this.far - R; if (h < 620) { this.low += dt; if (this.low > 1.2) { this.low = 0; c.hurt(6, c.at); c.say('Too close to the star', 'Pull up', true); } } }
  /** Towns, wherever they have got to. */
  private isle(dt: number) {
    const n = [0, 0, 0], g = this.glints; for (const t of this.isles) {
      if (t.how === 'going') { t.t += dt; const k = smoothstep(0, 1, t.t / 38), a0 = Math.atan2(t.from.z, t.from.x), a1 = Math.atan2(t.slot.z, t.slot.x), l0 = Math.hypot(t.from.x, t.from.z), l1 = Math.hypot(t.slot.x, t.slot.z), out = smoothstep(0, 0.7, k), round = smoothstep(0.25, 1, k); a.copy(t.p); at(a0 + (a1 - a0) * round, l0 + (l1 - l0) * out, t.from.y + (t.slot.y - t.from.y) * round, t.p); if (dt > 0) t.v.copy(t.p).sub(a).divideScalar(dt); t.burn = smoothstep(0, 2, t.t) * (1 - 0.8 * smoothstep(34, 38, t.t)); if (t.t > 38) t.how = 'out'; }
      if (t.how !== 'legs' && this.stage !== 'run' && this.stage !== 'after') { d.copy(t.v); if (d.lengthSq() < 900) d.copy(t.p); d.normalize().addScaledVector(a.copy(t.p).normalize(), 1.2).normalize(); q0.setFromUnitVectors(a.copy(UP).applyQuaternion(t.q), d).multiply(t.q); t.q.slerp(q0, damp(0.7, dt)); }
      if (t.how === 'out') { t.burn += (0.12 - t.burn) * damp(1, dt); if (this.stage === 'calls' || this.stage === 'brink') t.p.y = t.slot.y + 30 * Math.sin(this.clock * 0.3 + t.i); }
      const kind = TOWNS[t.i]!.kind, lot = this.decks[kind]!, k = n[kind]!++; lot.put(k, t.p, t.q); lot.look(k, t.burn, 1, 0.13 + t.i * 0.19, t.hurt); if (t.how !== 'legs' && this.stage !== 'after') this.stilts.look(t.i, 0, 0.1, 0.2, 0.5);
      if (t.burn > 0.03) for (let i = 0; i < 8; i++) { const w = ((i + 0.5) / 8) * TAU; a.set(Math.cos(w) * (DECK - 6), -128, Math.sin(w) * (DECK - 6)).applyQuaternion(t.q).add(t.p); g.glare(a, 90, GOLD, 1.7 * t.burn); b.set(0, -1, 0).applyQuaternion(t.q).multiplyScalar(420 * t.burn).add(a); g.line(b, a, 17, WARM, 1.5 * t.burn, 1); }
    }
    if (this.stage === 'calls' || this.stage === 'brink') { this.ferries.put(0, this.ferry, this.ferryQ); b.copy(this.ferry).add(a.set(1300, 900, -1500)); this.ferries.put(1, b, this.ferryQ, 0.8); }
  }
  /** Lamps along the hoop, and under everything that floats: how far off things are, at a glance. */
  private lights() { const g = this.glints, t = this.clock; for (let i = 0; i < 24; i++) { const w = (i / 24) * TAU, on = (t * 0.7 + i / 6) % 1; at(w, HOOP + 40, 170, a); g.glare(a, 60, WARM, 0.35 + 1.3 * Math.max(0, 1 - on * 5)); } if (this.lampLit > 0) { a.set(0, 82, 0).applyQuaternion(this.lampQ).add(this.lampP); g.glare(a, 90, GOLD, 1.8 * this.lampLit); const w = t * 0.6; if (this.stage !== 'run') { d.set(Math.cos(w), 0.05, Math.sin(w)).applyQuaternion(this.lampQ); b.copy(a).addScaledVector(d, 2400); g.line(b, a, 24, GOLD, 0.35 * this.lampLit, 1); b.copy(a).addScaledVector(d, -2400); g.line(b, a, 24, GOLD, 0.35 * this.lampLit, 1); } }
    a.copy(this.ferry).add(b.set(0, 130, 0)); g.glare(a, 90, [0.4, 1, 0.55], (t % 1.4) < 0.5 ? 2 : 0.3); }

  // ------------------------------------------------------------------ flares
  throwFlare(dir: V3, big = 1) { if (this.flare) return false; this.flare = { dir: dir.clone().normalize(), t: 0, hit: false, big }; this.ticked = 0; this.shout(DOT, BOATS.flare, 'flare'); return true; }
  private flares(dt: number) {
    const f = this.flare, u = this.star.u.uSore.value; if (!f || this.stage === 'after' || this.stage === 'run') { if (this.flare) this.flare = null; this.plume.hide(); u.w = Math.max(0, u.w - dt); return; } f.t += dt; const warn = f.t / FLARE.warn, c = this.c; u.set(f.dir.x, f.dir.y, f.dir.z, warn < 1 ? warn : Math.max(0, 1.6 - (f.t - FLARE.warn) * 0.4));
    if (warn < 1) { this.plume.set(f.dir, Math.max(warn, 0.02), 0, c.time, this.eye); if (f.t > this.ticked) { this.ticked += warn > 0.5 ? 0.5 : 1; if (this.far < 70e3) this.noise.tick(warn); } } else { if (f.t - dt < FLARE.warn) { this.noise.flare(); this.pulse = 1.4; c.shake(0.35); } this.plume.set(f.dir, 0, front(f), c.time, this.eye); }
    if (!f.hit && c.flying && scorch(f, this.me) > 0) { f.hit = true; if (sheltered(this.me, SHADES, 20)) { this.noise.roar(); c.shake(0.5); c.say('The flare went round you', 'Good place to be'); } else { c.hurt(26, c.at); c.shake(1.1); this.noise.thud(1); c.flight.vel.addScaledVector(this.dir(a.copy(this.me).normalize(), b), 420); c.say('The flare caught you', 'Get behind a shield or a moon when one is coming', true); this.hit = 1; } }
    if (f.t > spentAt) { this.flare = null; this.plume.hide(); }
  }
  /** Whether the last one hit them; asked once. */ get scorched() { const h = this.hit; this.hit = 0; return h > 0; }

  // ------------------------------------------------------------------ one more done
  finish(j: Job, n: number) {
    const c = this.c; if (c.has(j)) return; n = clamp(Math.round(n), 0, WORTH[j]); c.setBest(`w-${j}`, n); c.done(j); this.lurch = 1; this.noise.roar(); c.shake(0.7); c.pay(400 + Math.round((n / WORTH[j]) * 800), 'Harbour pays its helpers'); this.openT = 0;
    const t = this.leaver(j); if (t && t.how === 'legs' && j !== 'keep') this.wait(4, () => { this.cast(t); c.say(`${AWAY[j] ?? 'A town'} is casting off`, 'The star is getting worse'); });
    if (j === 'keep') { this.stage = 'brink'; this.cast(this.isles[4]!); this.wait(7, () => this.shout(DOT, BRINK)); }
  }
  cast(t: Isle) { t.how = 'going'; t.t = 0; t.from.copy(t.p); this.noise.horn(clamp(1.3 - t.p.distanceTo(this.me) / 40e3, 0.25, 1)); }

  // ------------------------------------------------------------------ what the game asks
  act() { const c = this.c; if (!c.flying) return null; if (this.stage === 'run') return this.escape.act(); if (this.stage === 'after') return this.after.act(); for (const j of JOBS) if (this.open(j)) { const x = this.tasks[j].act?.(); if (x) return x; } return null; }
  prompts(): [string, string][] { if (this.stage === 'run') return this.escape.prompts(); if (this.stage === 'after') return []; return this.busy?.prompts?.() ?? []; }
  goal() {
    if (this.stage === 'after') return this.after.goal(); if (this.stage === 'run') return this.escape.goal(); if (this.far > 110e3) return null; const f = this.flare; if (f && f.t < FLARE.warn + 6 && f.dir.dot(this.me) / Math.max(this.far, 1) > FLARE.wide - 0.05 && !this.busy?.bare) return { title: 'Flare coming', step: sheltered(this.me, SHADES, 20) ? 'You are covered. Stay behind the shield' : 'Get behind the nearest shield or moon' };
    if (this.stage === 'brink') return { title: 'Everybody is out', step: 'Fly to the front of the convoy' }; const o = this.busy?.goal(); if (o) return o; const n = JOBS.filter((j) => this.open(j)); return n.length > 1 ? { title: 'Two calls for help', step: `${NAME[n[0]!]}, or ${NAME[n[1]!].replace(/^[A-Z](?!oast)/, (s) => s.toLowerCase())}. Fly to either` } : n.length ? this.tasks[n[0]!].goal() ?? { title: NAME[n[0]!], step: 'Fly there' } : null;
  }
  private list: Sight[] = []; private mark = V(); private spare3 = V();
  sights(): Sight[] {
    const L = this.list; L.length = 0; if (!this.ready) return L; if (this.stage === 'after') { this.after.sights(L); return L; } if (this.stage === 'run') { this.escape.sights(L); return L; } if (this.stage === 'brink') { L.push({ key: 'wild:nova-front', pos: this.world(this.escape.start, this.mark), label: 'Front of the convoy', css: '#ffd08a', edge: true }); return L; }
    const o = this.busy, f = this.flare; for (const j of JOBS) if (this.open(j)) { const t = this.tasks[j]; if (o && o !== t) continue; t.sights(L); if (t !== o) L.push({ key: `wild:nova-${j}`, pos: this.world(t.at, t.mark), label: NAME[j], css: '#ffd08a', edge: true }); }
    if (f && f.t < FLARE.warn + 6 && !o?.bare && f.dir.dot(this.me) / Math.max(this.far, 1) > FLARE.wide - 0.05) { const s = shelter(this.me, this.spare3); L.push({ key: 'wild:nova-shelter', pos: this.world(this.spare3, this.mark), label: s.moon ? 'Shelter, behind the moon' : 'Shelter, behind the shield', sub: f.t < FLARE.warn ? `Flare in ${Math.ceil(FLARE.warn - f.t)} s` : 'Flare passing', css: '#8fd0ff', edge: true }); }
    return L;
  }
  foes() { return this.ready && this.stage === 'calls' ? this.tasks.tow.foes?.() ?? NONE : NONE; }
  struck(id: string, n: number, p: V3, shot: Shot, mine: boolean) { this.tasks.tow.struck?.(id, n, p, shot, mine); }
  steer(dt: number, i: FlightInput, f: Flight) { if (!this.ready) return false; if (this.stage === 'run') return this.escape.steer(dt, i, f); return this.stage === 'calls' ? !!this.busy?.steer?.(dt, i, f) : false; }
  camera(p: V3, q: THREE.Quaternion, dt: number) { if (!this.ready) return null; if (this.stage === 'run') return this.escape.camera(p, q, dt); return this.stage === 'calls' ? this.busy?.camera?.(p, q, dt) ?? null : null; }
  push(p: V3, v: V3, out: V3) { return this.ready && this.stage === 'calls' ? this.busy?.push?.(p, v, out) ?? out : out; }
  held() { return this.stage === 'run' && this.ready ? this.escape.held() : null; }
  private g = V(); private g2 = V(); private gq = new THREE.Quaternion();
  gap(p: V3) {
    if (!this.ready) return Infinity; const l = this.local(p, this.g), r = l.length(); if (this.stage === 'run') return this.escape.gap(l); if (this.stage === 'after') return this.after.gap(l); let g = r - R * 1.045; if (r > 60e3) return g;
    const flat = Math.hypot(l.x, l.z); g = Math.min(g, Math.hypot(Math.max(Math.abs(flat - HOOP) - 34, 0), Math.max(Math.abs(l.y) - 150, 0))); for (const t of this.isles) if (t.how !== 'towed') g = Math.min(g, this.deck(t, l)); for (const s of SHADES) { const e = this.g2.copy(l).sub(s.at), el = e.length(); if (s.moon) g = Math.min(g, el - s.r * 1.13); else if (el - s.r < g) { const h = -e.dot(s.at) / s.at.length(), w = Math.sqrt(Math.max(el * el - h * h, 0)); g = Math.min(g, Math.hypot(Math.max(w - s.r, 0), Math.max(Math.abs(h + s.r * 0.07) - s.r * 0.09, 0))); } }
    g = Math.min(g, this.g2.copy(l).sub(this.lampP).length() - 105, this.hullGap(l)); return g;
  }
  /** Metres from the ferry. */
  hullGap(l: V3) { const e = this.g2.copy(l).sub(this.ferry), el = e.length(); if (el > 900) return el - 300; e.applyQuaternion(this.gq.copy(this.ferryQ).invert()); return Math.hypot(Math.max(Math.abs(e.x) - 44, 0), Math.max(Math.abs(e.y - 20) - 64, 0), Math.max(Math.abs(e.z) - 276, 0)); }
  /** Metres from a town. */
  deck(t: Isle, l: V3) { const e = this.g2.copy(l).sub(t.p), el = e.length(); if (el > 900) return el - 420; e.applyQuaternion(this.gq.copy(t.q).invert()); return Math.hypot(Math.max(Math.hypot(e.x, e.z) - DECK - 14, 0), Math.max(Math.abs(e.y) - 60, 0)); }
  knock(speed: number) { this.c.shake(Math.min(0.7, speed / 800)); this.noise.thud(clamp(speed / 700, 0.2, 1)); if (this.stage === 'run') this.escape.bumped(speed); return true; }
  limit(p: V3) {
    if (!this.ready) return Infinity; if (this.stage === 'run') return this.escape.limit(); const r = p.distanceTo(this.c.at); if (r > 36e3) return 1100 + (r - 36e3) * 0.13; if (this.stage === 'after') return this.after.limit(p); const own = this.busy?.limit?.() ?? 1e9, h = r - R * 1.03; return Math.min(own, clamp(620 + h * 0.22, 420, 1150));
  }
  /** Beaten in the middle of it: patched up, and set down somewhere cool. */
  spare() {
    const c = this.c; if (!this.ready || (this.far > 60e3 && this.stage !== 'run') || this.stage === 'after') return false; c.deals.fitout.hull = Math.max(c.deals.fitout.hull, 0.6); c.combat.shield = c.deals.stats.shield; if (this.stage === 'run') { c.say('The ferry’s crew patched you up', 'Keep going'); return true; }
    const t = this.busy ?? null, p = t ? t.at.clone().multiplyScalar(1.08) : this.ferry.clone().add(V(900, 500, 300)); t?.again?.(); c.put(this.world(p), this.world(t?.at ?? V()), 150, true); c.announce('The ferry pulled you out', 'Your ship is patched up. Carry on where you were.', 5); return true;
  }
  dispose() {
    this.noise.dispose(); this.escape?.dispose(); if (this.tasks) for (const j of JOBS) this.tasks[j].dispose?.(); this.star.dispose(); for (const l of [this.hoop, this.stilts, this.long, ...this.decks, this.shields, this.house, this.pods, this.bus, this.sail, ...this.fleet, this.ferries]) l?.dispose(); this.rocks?.dispose(); this.rubble?.dispose(); this.glints?.dispose(); this.embers?.dispose(); this.plume?.dispose(); this.burst?.dispose(); this.skin.dispose(); this.scene.removeFromParent(); this.fx.removeFromParent();
  }
}
const make: WonderMaker = (c) => new Nova(c);
export default make;
