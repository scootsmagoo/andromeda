import * as THREE from 'three';
import { clamp, damp, lerp, saturate, smoothstep, type Rgb } from '../core/math';
import { K, Kit } from '../render/stationkit';
import { Puff } from '../render/crashfx';
import type { AndroidPose } from '../render/android';
import type { PlanetBody } from '../render/planet';
import { Clouds, Drone, Tracks, solid, whole } from '../render/rover-fx';
import { EYE, RACK, RoverLook, SEATS, type RoverPose } from '../render/rover-look';
import { ITEM, type Table } from '../universe/items';
import { encodeAddress } from '../universe/galaxy';
import { MEND, PAINTS, REBUILD, ROVER_PARTS, fitPart, golds, remark, roverBattery, roverHull, roverJets, roverLamps, roverMotor, roverOf, roverSpring, roverTyre, whyNotFit, type RoverPart, type RoverSave } from '../universe/rover';
import type { SurfaceSample } from '../universe/terrain';
import { spend, wanting } from '../universe/bench';
import type { Gauges } from '../ui/hud';
import type { Act, Ctx, Layer, Sight } from './field';
import type { Footing } from './footing';
import type { Mount, Reins } from './ride';
import { Knocks, HL, HW } from './rover-knock';
import { standing } from './solids';
import { RIG } from './beast-knock';
import { Races } from './rover-race';
import { DROP, GRIP, IDLE, RoverSim, WHEEL_R, type Ask, type Surface } from './rover-sim';
import { RoofTools, type ToolAsk } from './rover-tools';

/**
 * The rover: everybody has one, it lives in the ship, and it would rather be outside. This is the thing itself, out on a world:
 * it owns the sums (`RoverSim`), the look of it, and everything between a key and a wheel. One to a planet, as a layer of the field.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4();
/** How loose each sort of ground is, how well it remembers a wheel, and how hard it sounds. */
const FEEL: Record<Surface, readonly [dust: number, mark: number, hard: number]> = { rock: [0.3, 0.12, 1], paved: [0.02, 0, 0.9], soil: [0.5, 0.42, 0.45], sand: [1, 0.5, 0.15], snow: [0.95, 0.62, 0.05], ice: [0.12, 0.14, 0.8], slag: [0.4, 0.2, 0.75] };
/** Under this it will not go, and under this it smokes. */
const DEAD = 0.1, SMOKES = 0.35;
/** From the ground to its origin when it stands. */
const STAND = WHEEL_R + DROP * 0.72;

type Mode = 'in' | 'ramp' | 'carried' | 'out';

export class Rover implements Layer, Mount {
  readonly id = 'rover'; readonly parting = 'Get out'; readonly name = 'Rover'; readonly armed = true;
  readonly pos = V();
  readonly sim: RoverSim;
  mode: Mode = 'in';
  private look: RoverLook | null = null; private puffs: Clouds; private tracks: Tracks; private drone: Drone | null = null; private knocks: Knocks; private tools: RoofTools; private races: Races;
  private driven = false; private ask: Ask = { ...IDLE }; private self = false;
  private ground: Surface = 'soil'; private rgb: Rgb = [0.4, 0.35, 0.3]; private felt = 0; private sample: SurfaceSample = { r: 0, g: 0, b: 0, rock: 0, snow: 0, green: 0, lava: 0, urban: 0 };
  // Camera: which way it trails, how far round the driver is looking, and where it was, planet axes.
  private cab = false; private trail = V(0, 0, -1); private ly = 0; private lp = 0; private still = 9; private wide = 64; private back = 6.6; private camP = V(); private camD = V(0, 0, -1); private camQ = new THREE.Quaternion(); private bob = 0; private lift = 0; private tilt = 0;
  private aimed = false; private fire = false; private hooked = false;
  private lights = 0; private litWas: boolean | null = null; private flip = false; private brake = 0; private beam: PlanetBody['lamps'][number] = { pos: V(), rgb: [1, 0.86, 0.62], reach: 9 };
  private bring: { t: number; long: number; from: V3; to: V3; fwd: V3; gone: number; away: V3 } | null = null; private ramp: { mesh: THREE.Mesh; top: V3; foot: V3; q: THREE.Quaternion; t: number } | null = null;
  private saved = 0; private puff = 0; private smoke = 0; private jolt = 0; private was = V(); private airAt = V(); private airT = 0; private roll = 0; private pride = 0; private said = 0; private wasAir = false; private warned = ''; private horned = 0;
  private aboard: string[] = []; private clock = 0;

  constructor(private body: PlanetBody, private c: Ctx) {
    const d = body.def; this.star = encodeAddress(c.world.sys.star);
    this.sim = new RoverSim({ R: d.radius, gravity: d.gravity, sea: d.ocean ? 0 : -Infinity, height: (n) => body.heightAt(n) });
    this.sim.parked = true;
    this.puffs = new Clouds(c.world, body); this.tracks = new Tracks(body); this.tools = new RoofTools(c, body, this.sim, this.puffs);
    this.knocks = new Knocks(body, this.sim, { bump: (v, at, n, what) => this.bump(v, at, n, what) });
    this.races = new Races(c.world, body, (s) => `${this.where}/${s}`);
    const at = this.save.at;
    if (at && at.star === this.star && at.planet === d.id) { this.sim.place(V(...at.p), V(0, 0, 1), 0); this.sim.pos.set(...at.p); this.sim.quat.set(...at.q); this.mode = 'out'; }
  }
  get save(): RoverSave { return roverOf(this.c.deals.p); }
  /** Taken down at the start: by the time this is put away the ship may be somewhere else. */
  private readonly star: string;
  private get where() { return `${this.star}/${this.body.def.id}`; }
  get speed() { return this.sim.vel.length(); }
  get out() { return this.mode === 'out'; }
  private get alive() { return this.save.hull > DEAD; }

  /** What has been bolted on, as sums. */
  private tune() { const p = this.save.parts, s = this.sim; s.tune = { motor: roverMotor(p.motor), tyre: roverTyre(p.tyres), spring: roverSpring(p.springs), battery: roverBattery(p.battery), jets: roverJets(p.jets), weight: 1 + p.armour * 0.04 }; s.power = this.alive ? 1 : 0; }

  // ---- Every frame

  update(dt: number, c: Ctx) {
    this.c = c; this.clock = c.time;
    const S = this.sim, on = c.walker?.on.body === this.body ? c.walker.on : null, feet = c.feet;
    this.tune();
    if (this.mode === 'carried') this.carry(dt); else if (this.mode === 'ramp') this.unroll(dt);
    if (this.mode === 'out') {
      if (!this.driven) { this.move(dt, on, IDLE); this.tools.update(dt, c, on ?? this.blind, null, this.save, this.alive); if (feet || c.near.distanceTo(S.pos) < 60) c.audio.rover(0, 0, 0, 0, 0, 0); }
      this.mark(dt);
    }
    if (this.bring && this.bring.gone > 0) this.leave(dt);
    if (this.ramp && this.mode !== 'ramp') this.fold(dt);
    this.puffs.update(dt);
    this.races.update(dt, c, this.driven ? S.pos : feet ?? c.near, this.driven, this.save);
    if (c.free && c.input.pressed('KeyL') && !c.room && !Rover.instead?.(this)) this.call();
    if (this.mode === 'in') { if (this.look) this.look.root.visible = false; }
    else { this.show(dt); if (this.mode === 'out') { RIG.at = S.pos; RIG.sim = S; RIG.time = c.time; } }
  }
  private blind = { blocked: () => false } as unknown as Footing;

  /** One frame of being a car. */
  private move(dt: number, on: Footing | null, ask: Ask) {
    const S = this.sim; S.parked = !this.driven || !this.alive;
    if (S.asleep && !this.driven) { this.pos.copy(S.pos).setLength(S.pos.length() - STAND); return; }
    this.feel(dt); this.knocks.gather(dt);
    // Stones and trees are for the bumper: some go over, and some go under.
    const W = standing(this.body); this.self = W.mute = true;
    S.deck = on ? (p) => on.floor(p) : null;
    S.step(dt, ask);
    if (on) this.knocks.after(dt, on, this.c, this.driven);
    this.self = W.mute = false;
    for (const h of S.hits) this.hurtBy(h.v, h.at, h.n); S.hits.length = 0;
    this.pos.copy(S.pos).addScaledVector(S.X(1, a), -STAND);
    this.wear(dt);
  }
  /** What it is driving on, ten times a second. */
  private feel(dt: number) {
    if ((this.felt -= dt) > 0) return;
    this.felt = 0.1; const S = this.sim, T = this.body.terrain, d = this.body.def, u = S.up(V()), n = V(); if (!T) return;
    const h = S.lay.ask(S.pos, n), s = T.surface(u.x, u.y, u.z, h, n.dot(u), this.sample), deck = S.wheels.some((w) => w.on && w.deck > -Infinity);
    this.ground = deck || s.urban > 0.4 ? 'paved' : s.lava > 0.15 || d.type === 'molten' ? 'slag' : s.snow > 0.45 ? 'snow' : d.type === 'ice' ? 'ice' : s.rock > 0.7 ? 'rock' : d.type === 'desert' || (d.ocean && h < 3.5) ? 'sand' : 'soil';
    S.grip = GRIP[this.ground]; const k = this.ground === 'snow' ? 0.9 : 1.05; this.rgb = [s.r * k, s.g * k, s.b * k]; this.puffs.tint(this.rgb);
  }
  /** Dust, marks, spray and smoke. */
  private wear(dt: number) {
    const S = this.sim, [dust, mark] = FEEL[this.ground], v = S.vel.length(), up = S.up(V()), X = S.X(0, V());
    for (const i of [0, 1] as const) { const w = S.wheels[4 + i]!; if (w.on && !S.wet && w.deck === -Infinity) this.tracks.roll(i, w.at, w.n, X, clamp(mark + w.slip * 0.3, 0, 0.8)); else this.tracks.lift(i); }
    this.puff += dt * (S.wet ? 26 * saturate(v / 4) : dust * (saturate(v / 22) * 46 + S.wheels.reduce((n, w) => n + (w.on ? w.slip : 0), 0) * 7));
    for (; this.puff > 1; this.puff--) {
      const w = S.wheels[Math.random() < 0.7 ? 4 + ((Math.random() * 2) | 0) : (Math.random() * 6) | 0]!; if (!w.on && !S.wet) continue;
      const at = S.wet ? V().copy(w.mount).setY(-0.2).applyQuaternion(S.quat).add(S.pos) : w.at.clone().addScaledVector(up, 0.12), kick = V().copy(S.vel).multiplyScalar(S.wet ? 0.3 : 0.16).addScaledVector(up, S.wet ? 1.8 : 0.5 + 0.05 * v).addScaledVector(X, (Math.random() - 0.5) * 1.6);
      this.puffs.put(S.wet ? Puff.Water : Puff.Dust, at, kick, S.wet ? 1.6 : 0.7 + 0.032 * v + 0.6 * w.slip, 0.7 + 0.35 * dust);
    }
    const J = S.jets; if ((J.lift || J.right || J.down > 0.05) && Math.random() < dt * (J.lift || J.right ? 60 : 12)) { const s = Math.random() < 0.5 ? 1 : -1, z = Math.random() < 0.5 ? -0.82 : 0.86, at = V(s * 0.62, J.down > 0.05 && !J.lift && !J.right ? 1.5 : -0.25, z).applyQuaternion(S.quat).add(S.pos); this.puffs.put(J.lift || J.right ? Puff.Fire : Puff.Dust, at, S.X(1, V()).multiplyScalar(J.lift || J.right ? -7 : 5).add(S.vel), J.lift || J.right ? 0.32 : 0.25, 0.4); if (S.high < 4 && (J.lift || J.right)) this.puffs.put(Puff.Dust, V().copy(S.pos).addScaledVector(up, -S.high - 0.7), V((Math.random() - 0.5) * 5, 0, (Math.random() - 0.5) * 5), 0.7, 0.6); }
    const L = this.look; if (L) { if (S.wet) L.dust([0.1, 0.1, 0.1], 0.03, 0.6, dt); else if (v > 1) L.dust(this.rgb, clamp(dust * 0.75, 0.1, 0.66), 0.012 + 0.0016 * v * (0.3 + dust), dt); }
  }
  /** Smoke when it is poorly, and writing down where it is. */
  private mark(dt: number) {
    const S = this.sim, hull = this.save.hull;
    if (hull < SMOKES && this.c.near.distanceTo(S.pos) < 260) { this.smoke += dt * (hull <= 0 ? 7 : lerp(18, 10, hull / SMOKES)); for (; this.smoke > 1; this.smoke--) { const at = V((Math.random() - 0.5) * 0.5, 0.62, -1.4 + Math.random() * 0.5).applyQuaternion(S.quat).add(S.pos); this.puffs.put(Puff.Smoke, at, S.up(V()).multiplyScalar(1.4).addScaledVector(S.vel, 0.8), 1.1, 1); if (hull <= DEAD && Math.random() < 0.3) this.puffs.put(Puff.Fire, at, S.up(V()).multiplyScalar(1.2).addScaledVector(S.vel, 0.7), 0.55, 0.8); } }
    if ((this.saved -= dt) > 0) return;
    this.saved = 2; const p = S.pos, r = S.quat; this.save.at = { star: this.star, planet: this.body.def.id, p: [p.x, p.y, p.z], q: [r.x, r.y, r.z, r.w] };
  }

  // ---- Being hit

  private bump(v: number, at: V3, n: V3, what: 'wall' | 'rock' | 'tree' | 'soft' | 'crate') {
    const near = this.driven ? 1 : 0.5; if (v < 0.9) return;
    this.c.audio.crash(clamp(v / 22, 0.05, 1), near, what === 'soft' || what === 'tree');
    if (this.driven) { this.c.shake(clamp(v * 0.045, 0, 0.7)); this.jolt = Math.min(1, this.jolt + v * 0.05); }
    if (what === 'wall' || what === 'rock') this.puffs.burst(Puff.Spark, Math.round(clamp(v * 1.3, 2, 18)), at, V().copy(n).multiplyScalar(2.5), 2 + v * 0.2);
    if (what === 'tree') this.puffs.burst(Puff.Leaf, 14, V().copy(at).addScaledVector(this.sim.up(a), 1.5), V().copy(this.sim.vel).multiplyScalar(0.3), 3);
  }
  /** `at` and `n` in its own axes. */
  private hurtBy(v: number, at: V3, n: V3) {
    const free = 7.5 + this.save.parts.springs * 1.2; if (v > 2) { this.look?.dent(at, n, clamp((v - 3) / 14, 0, 1)); if (n.y > 0.5) this.bump(v * 0.6, V().copy(at).applyQuaternion(this.sim.quat).add(this.sim.pos), V().copy(n).applyQuaternion(this.sim.quat), 'rock'); }
    if (v > free) this.harm(Math.min(55, (v - free) * 1.7 + (v - free) ** 2 * 0.045));
  }
  /** Points of damage, against what plates it has. */
  private harm(n: number) {
    const s = this.save, was = s.hull; if (was <= 0) return;
    s.hull = Math.max(0, was - n / roverHull(s.parts.armour));
    const told = s.hull <= 0 ? 'wreck' : s.hull <= DEAD ? 'dead' : s.hull < SMOKES ? 'smoke' : ''; if (!told || told === this.warned) return; this.warned = told;
    if (told === 'wreck') { this.puffs.burst(Puff.Fire, 26, this.sim.pos, this.sim.up(V()).multiplyScalar(3), 4, 1.4); this.puffs.burst(Puff.Smoke, 16, this.sim.pos, this.sim.up(V()).multiplyScalar(2), 2, 1.2); this.c.audio.boom(12, 0.9); this.c.say('The rover is wrecked', 'Winch it to the ship from its door, then rebuild it there.', true); }
    else if (told === 'dead') this.c.say('The rover has stopped', 'Get out and hold E on it to repair it with scrap metal.', true);
    else this.c.say('The rover is badly damaged', 'Repair it soon with scrap metal.', true);
  }
  hurt(n: number) { if (!this.driven || this.save.hull <= 0) return false; this.harm(n * 0.7); this.jolt = Math.min(1, this.jolt + 0.2); return true; }

  // ---- Getting it out, fetching it, and putting it back

  /** Somebody else who answers to L: the player's garage, when they would rather have something out of that (layers/garage). True if it did. */ static instead: ((r: Rover) => boolean) | null = null; /** What it is called, if it is the one that would come. */ static other: () => string | null = () => null;
  /** L. From the ship if that is near, and otherwise through the air. */
  call() {
    const c = this.c, w = c.walker, feet = c.feet; if (!w || !feet || w.on.body !== this.body || this.mode === 'carried' || this.mode === 'ramp') return;
    if (this.mode === 'out' && this.sim.pos.distanceTo(feet) < 24) { c.say('The rover is right here', ''); return; }
    if (this.save.hull <= 0) { c.say(this.mode === 'out' ? 'The rover is wrecked' : 'The rover needs rebuilding', this.mode === 'out' ? 'Go to it, winch it to the ship, then rebuild it there.' : 'Rebuild it at the ship with scrap metal.', true); return; }
    if (this.mode === 'in' && this.fromShip() < this.c.craft.radius + 22 && this.rollOut()) return;
    const to = this.clearing(feet, w.facing); if (!to) { c.say('The rover cannot land here', 'Find flatter ground.', true); return; }
    this.carryTo(to, V().copy(w.facing), this.mode === 'out' ? this.sim.pos : null);
    c.say(this.mode === 'out' ? 'The rover is coming back to you' : 'The rover is on its way', 'Stand clear.');
  }
  private fromShip() { const s = this.c.craft, w = this.c.walker; return s.parked && w ? w.on.toLocal(s.pos, a).distanceTo(w.pos) : Infinity; }
  /** Somewhere near that will take it, ahead if possible. */
  private clearing(at: V3, way: V3): V3 | null {
    const on = this.c.walker!.on, up = V().copy(at).normalize(), F = V().copy(way).addScaledVector(up, -way.dot(up)).normalize(), X = V().crossVectors(F, up), R = this.body.def.radius, n = V(); let best: V3 | null = null, cost = 1.2;
    this.self = true;
    for (const r of [10, 14, 20]) for (let i = 0; i < 9; i++) {
      const t = ((i + 1) >> 1) * (i & 1 ? 0.55 : -0.55), p = V().copy(at).addScaledVector(F, Math.cos(t) * r).addScaledVector(X, Math.sin(t) * r), h = this.sim.lay.ask(p, n); p.setLength(R + h + 0.2);
      if (this.body.def.ocean && h < 0.6) continue; const slope = 1 - n.dot(a.copy(p).normalize()), z = V().copy(p); on.collide(z, 3); if (z.distanceTo(p) > 0.05 || on.floor(p) > h + 0.3) continue;
      const k = slope * 6 + Math.abs(t) * 0.12 + r * 0.01; if (k < cost) { cost = k; best = p; }
    }
    this.self = false; return best;
  }
  private carryTo(to: V3, fwd: V3, from: V3 | null) {
    this.drone ??= new Drone(this.c.world, this.body); const up = V().copy(to).normalize(), s = this.c.craft, home = s.parked && this.c.walker ? this.c.walker.on.toLocal(s.pos, V()) : null, way = V().copy(from ?? home ?? V().copy(to).addScaledVector(V().crossVectors(up, fwd), 200)).sub(to); way.addScaledVector(up, -way.dot(up)); const far = way.length(); way.normalize();
    // It does the last part where it can be seen. Nobody saw the first.
    this.tools.drop(this.c); this.mode = 'carried'; this.bring = { t: 0, long: 5.4, from: V().copy(to).addScaledVector(way, Math.min(far, 170)).addScaledVector(up, 62), to: to.clone(), fwd: way.clone().negate(), gone: 0, away: way };
  }
  private carry(dt: number) {
    const B = this.bring!, S = this.sim, up = V().copy(B.to).normalize(); B.t += dt; const k = Math.min(1, B.t / B.long), e = 1 - (1 - k) ** 2.4;
    const over = V().copy(B.to).addScaledVector(up, 6.2), p = V().copy(B.from).lerp(over, e);
    const sway = Math.sin(B.t * 2.1) * 0.09 * (1 - k * 0.6), F = V().copy(B.fwd), side = V().crossVectors(F, up).normalize(); F.crossVectors(up, side).normalize();
    S.pos.copy(p); S.quat.setFromRotationMatrix(m4.makeBasis(side, up, V().copy(F).negate())).multiply(q.setFromAxisAngle(V(0, 0, 1), sway)).multiply(q.setFromAxisAngle(V(1, 0, 0), 0.16 * (1 - k)));
    for (const w of S.wheels) { w.drop = DROP; w.on = false; } S.asleep = false; S.vel.set(0, 0, 0); this.pos.copy(S.pos);
    if (k < 1) return;
    S.lay.forget(); S.wake(); S.spin.copy(F).multiplyScalar(0.25); S.vel.copy(up).multiplyScalar(-1.5); this.mode = 'out'; B.gone = 0.001; this.saved = 0; this.c.audio.gear(); this.c.audio.click(1);
  }
  private dronePos(B: NonNullable<Rover['bring']>, out: V3) { const up = a.copy(B.to).normalize(); if (!B.gone) return out.copy(this.sim.pos).addScaledVector(up, 4.4); return out.copy(B.to).addScaledVector(up, 10.6 + B.gone * B.gone * 5).addScaledVector(B.away, B.gone * B.gone * 6); }
  private leave(dt: number) { const B = this.bring!; B.gone += dt; if (B.gone > 6) { this.bring = null; this.drone?.hide(); } }

  /** Down its own ramp from under the ship. False if there is no room for that. */
  private rollOut(): boolean {
    const c = this.c, s = c.craft, w = c.walker!, on = w.on; if (!s.parked) return false;
    const inv = q.copy(on.quat).invert().clone(), sp = on.toLocal(s.pos, V()), up = V().copy(sp).normalize(), X = V(1, 0, 0).applyQuaternion(s.quat).applyQuaternion(inv); X.addScaledVector(up, -X.dot(up)).normalize();
    if (s.door.x > 0) X.negate();
    const R = this.body.def.radius, hw = s.radius * 0.4, foot = V().copy(sp).addScaledVector(X, hw + 4.2), h = this.sim.lay.ask(foot); foot.setLength(R + h + 0.05); const end = V().copy(sp).addScaledVector(X, hw + 9), t = V().copy(end).setLength(R + this.sim.lay.ask(end) + 0.4); end.copy(t); this.self = true; on.collide(t, 2.2); this.self = false;
    if (t.distanceTo(end) > 0.1 || Math.abs(this.sim.lay.ask(end) - h) > 2.5 || (this.body.def.ocean && h < 0.3)) return false;
    const top = V().copy(sp).addScaledVector(X, hw * 0.35).setLength(sp.length() - s.clear * 0.12), dir = V().copy(foot).sub(top), len = dir.length(), k = new Kit(); k.fine = 2;
    k.mat([0.06, 0.063, 0.07], K.metal, 2).box(0, -0.09, -len / 2, 2.9, 0.09, len, 0.02); k.mat([0.24, 0.24, 0.245], K.metal); for (let i = 0; i < len / 0.42; i++) k.box(0, 0, -0.2 - i * 0.42, 2.7, 0.03, 0.07); for (const x of [-1.42, 1.42]) { k.mat([0.6, 0.575, 0.52], K.hull); k.box(x, -0.06, -len / 2, 0.09, 0.2, len, 0.02); k.glow([1, 0.6, 0.2], 3); for (let i = 1; i < len; i++) k.box(x * 0.985, 0.142, -i, 0.03, 0.012, 0.16); }
    const g = whole(k), z = V().copy(dir).normalize().negate(), x = V().crossVectors(up, z).normalize(), Q = new THREE.Quaternion().setFromRotationMatrix(m4.makeBasis(x, V().crossVectors(z, x), z)), mesh = new THREE.Mesh(g, this.rampMat()); mesh.castShadow = mesh.receiveShadow = true; mesh.position.copy(top); mesh.quaternion.copy(Q); this.body.group.add(mesh); this.fold(9);
    this.ramp = { mesh, top, foot, q: Q, t: 0 }; this.mode = 'ramp'; c.audio.gear(); c.say('Rolling out the rover', 'Stand clear.'); return true;
  }
  private plain: THREE.Material | null = null;
  private rampMat() { return (this.plain ??= solid(this.c.world, this.body)); }
  private unroll(dt: number) {
    const r = this.ramp!, S = this.sim; r.t += dt; r.mesh.rotation.setFromQuaternion(r.q); r.mesh.scale.z = smoothstep(0, 0.9, r.t); const k = saturate((r.t - 0.9) / 2.1), e = k * k, up = V(0, 1, 0).applyQuaternion(r.q), F = V(0, 0, -1).applyQuaternion(r.q);
    S.pos.copy(r.top).lerp(r.foot, lerp(0.06, 1.02, e)).addScaledVector(up, STAND + 0.02); S.quat.copy(r.q); S.asleep = false; const v = (2 * k * r.top.distanceTo(r.foot)) / 2.1; for (const w of S.wheels) { w.drop = DROP * 0.72; w.turned += (v / WHEEL_R) * dt; } this.pos.copy(S.pos);
    if (k < 1) return;
    S.lay.forget(); S.wake(); S.vel.copy(F).multiplyScalar(Math.min(v, 6.5)); S.spin.set(0, 0, 0); r.t = 0; this.mode = 'out'; this.saved = 0; this.puffs.burst(Puff.Dust, 10, r.foot, V().copy(F).multiplyScalar(1.5), 1.5, 0.8);
  }
  private fold(dt: number) { const r = this.ramp; if (!r) return; r.t += dt; r.mesh.scale.z = 1 - smoothstep(1.6, 2.6, r.t); if (r.t > 2.6) { r.mesh.removeFromParent(); r.mesh.geometry.dispose(); this.ramp = null; } }
  /** Back where it lives. */
  private stow(why = 'The rover is back in the ship') { if (this.driven) this.c.dismount(); this.tools.drop(this.c); this.mode = 'in'; this.save.at = null; this.c.audio.gear(); this.c.say(why, this.save.rack.length ? 'The load on its rack is aboard too.' : this.save.hull < 0.6 ? 'It is damaged. Repair it with scrap metal.' : ''); this.c.deals.earn(0); }

  // ---- Things to do about it on foot

  acts(feet: V3): Act[] {
    const c = this.c, s = this.save, list: Act[] = this.races.acts(c, s), S = this.sim, near = this.fromShip() < c.craft.radius + 9;
    if (this.mode === 'in' && near && c.walker && !c.walker.swimming) {
      // E is for getting into the ship, from anywhere beside it. The rover comes out with L, and is rebuilt where it rolls out: on the side away from the door.
      if (s.hull <= 0) { const k = c.craft, at = c.walker.on.toLocal(V((k.door.x > 0 ? -1 : 1) * (k.radius * 0.4 + 4.2), -k.clear, 0).applyQuaternion(k.quat).add(k.pos), V()); list.push({ ...this.rebuild(at), reach: 3.5 }); }
    }
    if (this.mode !== 'out' || S.pos.distanceTo(feet) > 6 || S.vel.length() > 2) return list;
    const at = (x: number, y: number, z: number) => V(x, y, z).applyQuaternion(S.quat).add(S.pos), door = [at(-1.2, -0.5, -0.5), at(1.2, -0.5, -0.5)].sort((p, r) => p.distanceTo(feet) - r.distanceTo(feet))[0]!, rear = at(0, -0.5, 2.7), nose = at(0, -0.5, -2.6);
    const scrap = c.pack.count('scrapmetal');
    if (s.hull > DEAD) list.push({ key: 'rover-in', pos: door, reach: 1.7, label: 'Get in', do: () => this.board() });
    if (s.hull <= 0) list.push(near ? { ...this.rebuild(nose), reach: 3.5 } : { key: 'rover-haul', pos: door, reach: 3.2, label: 'Winch the wreck back to the ship', hold: 1.4, do: () => this.stow('The wreck is back in the ship') });
    else if (s.hull < 0.97) for (const p of s.hull <= DEAD ? [nose, door] : [nose]) list.push({ key: `rover-mend${p === nose ? 0 : 1}`, pos: p, reach: p === nose ? 2 : 1.8, label: `Mend the rover, ${Math.round(s.hull * 100)}% (${scrap} scrap)`, hold: 1.1, off: scrap < MEND.scrap ? 'Needs scrap metal' : null, do: () => this.mend() });
    const held = c.touch.loose.held;
    if (held && (held.kind === 'crate' || held.kind === 'barrel' || held.kind === 'keg')) list.push({ key: 'rover-load', pos: rear, reach: 2.4, label: `Put the ${held.make.name.toLowerCase()} on the rack`, off: s.rack.length >= 4 ? 'The rack is full' : null, do: () => { this.tools.stow(held, s, c); } });
    else if (s.rack.length) list.push({ key: 'rover-unload', pos: rear, reach: 1.7, label: `Take something off the rack (${s.rack.length} on it)`, do: () => this.unload() });
    if (near) list.push({ key: 'rover-stow', pos: at(door.distanceTo(at(1.2, -0.5, -0.5)) < 0.1 ? 1.7 : -1.7, -0.5, 2.3), reach: 1.3, label: 'Put the rover back in the ship', hold: 0.7, do: () => this.stow() });
    if (s.hull >= 0.97) list.push({ key: 'rover-paint', pos: nose, reach: 1.7, label: `Paint it ${this.nextPaint().name.toLowerCase()}`, hold: 0.6, do: () => this.paint() });
    const fit = this.offer(); if (fit) list.push({ key: 'rover-fit', pos: at(door.distanceTo(at(1.2, -0.5, -0.5)) < 0.1 ? 1.5 : -1.5, -0.5, 1.2), reach: 1.3, label: `Fit: ${fit.name.toLowerCase()}`, hold: 1, do: () => { if (this.fit(fit.id)) c.say(fit.name, fit.gives(s.parts[fit.id])); } });
    return list;
  }
  private rebuild(pos: V3): Act { const p = this.c.deals.p, why = wanting(p, REBUILD); return { key: 'rover-new', pos: pos.clone(), reach: 3, label: `Rebuild the rover (${REBUILD.scrapmetal} ${ITEM.scrapmetal!.name.toLowerCase()})`, hold: 2, off: why, do: () => { if (!spend(p, REBUILD)) return; this.save.hull = 0.7; this.warned = ''; this.c.audio.confirm(); this.c.say('The rover is rebuilt', ''); this.c.deals.earn(0); } }; }
  private mend() { const s = this.save, c = this.c; if (!c.pack.take('scrapmetal', MEND.scrap)) return; const was = s.hull; s.hull = Math.min(1, s.hull + MEND.by); this.warned = ''; c.audio.rap('metal', 1, 6); this.puffs.burst(Puff.Spark, 12, V(0, 0.5, -1.9).applyQuaternion(this.sim.quat).add(this.sim.pos), this.sim.up(V()).multiplyScalar(2), 2.5); if (was <= DEAD && s.hull > DEAD) c.say('The rover runs again', ''); else if (s.hull >= 1) c.say('The rover is fully repaired', ''); c.deals.earn(0); }
  /** Something there is enough in the pack for, best first. */
  private offer() { const p = this.c.deals.p; return ROVER_PARTS.find((u) => whyNotFit(p, u.id) === null) ?? null; }
  fit(id: RoverPart) { const ok = fitPart(this.c.deals.p, id); if (ok) { if (id === 'gun' && this.save.parts.gun === 1) this.save.tool = 'gun'; this.c.audio.confirm(); this.c.deals.earn(0); } return ok; }
  private nextPaint() { const g = golds(this.save); for (let i = 1; i <= PAINTS.length; i++) { const p = PAINTS[(this.save.paint + i) % PAINTS.length]!; if ((p.golds ?? 0) <= g) return p; } return PAINTS[0]!; }
  private paint() { const p = this.nextPaint(); this.save.paint = PAINTS.indexOf(p); this.c.audio.whoosh(0.3); this.c.say(`Painted ${p.name.toLowerCase()}`, ''); this.c.deals.earn(0); }
  private unload() { const s = this.save, x = s.rack.pop(), S = this.sim; if (!x) return; const p = V().copy(RACK).setZ(2.75).applyQuaternion(S.quat).add(S.pos); this.c.touch.loose.toss(x.kind, p, S.X(2, V()).multiplyScalar(1.4).addScaledVector(S.up(a), 0.8), { seed: x.seed, tier: x.tier, table: x.table as Table | undefined }); this.c.audio.rap('metal', 1, 4); this.c.deals.earn(0); }
  prompts(): [string, string][] { if (this.driven) return this.seated(); const c = this.c, w = c.walker; if (!w || w.swimming || w.on.body !== this.body || !c.free) return []; const d = this.mode === 'out' ? this.sim.pos.distanceTo(w.pos) : Infinity; return this.mode === 'in' ? (this.save.hull > 0 || this.fromShip() > c.craft.radius + 9 ? [['L', this.fromShip() > c.craft.radius + 22 ? `Call the ${Rover.other() ?? 'rover'}` : Rover.other() ? `Call the ${Rover.other()}` : 'Roll out the rover']] : []) : this.mode === 'out' && d > 60 ? [['L', Rover.other() ? `Call the ${Rover.other()}` : 'Fetch the rover']] : []; }
  sights(feet: V3): Sight[] {
    const list = this.races.sights(this.driven ? this.sim.pos : feet); if (this.mode !== 'out' || this.driven) return list;
    const d = this.sim.pos.distanceTo(feet); if (d > 14) list.push({ key: 'rover', pos: V().copy(this.sim.pos).addScaledVector(this.sim.up(a), 2.4), label: this.save.hull <= 0 ? 'Rover wreck' : 'Rover', sub: d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`, edge: d < 400 });
    return list;
  }
  /** Keeps people on foot out of it. */
  collide(p: V3, r: number) {
    if (this.self || this.driven || (this.mode !== 'out' && this.mode !== 'ramp') || this.sim.pos.distanceToSquared(p) > 25) return;
    const S = this.sim, l = a.copy(p).sub(S.pos).applyQuaternion(q.copy(S.quat).invert()), dx = HW - 0.1 + r - Math.abs(l.x), dz = HL + r - Math.abs(l.z); if (dx <= 0 || dz <= 0 || l.y > 1.6 || l.y < -2.6) return;
    const h = p.length(); if (dx < dz) p.addScaledVector(S.X(0, b), Math.sign(l.x) * dx); else p.addScaledVector(S.X(2, b), Math.sign(l.z) * dz); p.setLength(h);
  }

  // ---- In the seat

  private board() { if (this.c.ride(this)) { this.c.audio.click(0.6); this.c.audio.lid(0.5, true); } }
  taken(by: boolean) {
    const c = this.c, S = this.sim; this.driven = by; this.save.inside = by; S.wake(); this.ask = { ...IDLE };
    if (by) {
      this.trail.copy(S.X(2, a)).negate(); this.ly = this.lp = 0; this.still = 9; this.litWas = null; this.flip = false; this.was.copy(S.pos); this.camP.set(0, 0, 0);
      this.aboard = c.crew.party.map((h) => h.id).filter((id) => { const w = c.mates?.where(id); return !!w && w.pos.distanceTo(S.pos) < 45; });
      if (this.aboard.length) c.say(this.aboard.length > 1 ? 'Your crew get in the back' : 'Your crew member gets in the back', '');
    } else {
      this.tools.off(c); c.audio.rover(0, 0, 0, 0, 0, 0); this.lights = 0; const i = this.body.lamps.indexOf(this.beam); if (i >= 0) this.body.lamps.splice(i, 1);
      for (const [k, id] of this.aboard.entries()) { c.mates?.ride(id, null); const p = V(k ? 2 : -2, -0.5, 1.2).applyQuaternion(S.quat).add(S.pos); c.mates?.place(id, p); } this.aboard = []; this.saved = 0; this.mark(0.01); c.deals.earn(0);
    }
  }
  stuck() { return this.speed > 9 ? 'Too fast to get out. Slow down first' : null; }
  off(on: Footing): V3 { const S = this.sim, R = this.body.def.radius; for (const x of [-2, 2, -2.6, 2.6]) { const p = V(x, 0, -0.4).applyQuaternion(S.quat).add(S.pos), h = on.floor(p); on.setHeight(p, h + 0.05); const z = p.clone(); on.collide(z, 0.35); if (z.distanceTo(p) < 0.4 && Math.abs(h - (S.pos.length() - R)) < 2.4) return z; } return V().copy(S.pos).addScaledVector(S.X(2, a), 3.2); }

  drive(dt: number, k: Reins, on: Footing, c: Ctx) {
    const S = this.sim, s = this.save, live = this.alive, I = k.input; this.c = c;
    this.ask = { go: k.go, turn: k.turn, hand: k.lift < 0, rush: k.rush, jump: k.lift > 0 };
    if (I.pressed('KeyQ')) { const all = (['cutter', 'winch', ...(s.parts.gun ? ['gun'] : [])] as RoverSave['tool'][]); s.tool = all[(all.indexOf(s.tool) + 1) % all.length]!; this.tools.drop(c); c.audio.click(0.7); }
    if (I.pressed('KeyG') && c.time > this.horned) { this.horned = c.time + 0.5; c.audio.horn(0.82, 1); c.armed.others?.scare(S.pos, 34); }
    if (I.pressed('KeyR') && S.upright < 0.75 && this.speed < 5) { S.push(S.pos, V().copy(S.up(a)).multiplyScalar(2.6)); S.stuck = Math.max(S.stuck, 1); }
    this.fire = k.fire; this.hooked = I.pressed('KeyX');
    // Looking about, which it forgets again once under way.
    const y = k.yaw * (this.aimed ? 0.75 : 1), p = k.pitch * (this.aimed ? 0.75 : 1); this.ly += y; this.lp = clamp(this.lp + p, -1.0, 0.9); this.aimed = k.aim; if (y || p || k.fire || k.aim) this.still = 0; else this.still += dt;
    if (this.still > 1.6 && this.speed > 4) { const e = damp(1.7 * saturate((this.still - 1.6) * 2), dt); this.ly -= Math.atan2(Math.sin(this.ly), Math.cos(this.ly)) * e; this.lp -= this.lp * e; }
    this.held += dt; const wasV = S.speed; this.was.copy(S.pos); const wet = S.wet;
    this.move(dt, on, this.ask);
    if (S.wet > 0.2 && wet < 0.05) { c.audio.splash(saturate(this.speed / 12)); this.puffs.burst(Puff.Water, 30, V().copy(S.pos).addScaledVector(S.up(a), -0.5), V().copy(S.vel).multiplyScalar(0.3).addScaledVector(S.up(a), 3), 2.6, 1.6); }
    const slow = (this.ask.go < 0 && wasV > 1.2) || (this.ask.go > 0 && wasV < -1.2) || this.ask.hand; this.brake += ((slow ? 1 : 0) - this.brake) * damp(18, dt); s.far += this.was.distanceTo(S.pos);
    this.stunts(dt); this.sound(); this.passengers(c);
    const press = I.pressed('Mouse0') || I.pressed('KeyZ'), ask: ToolAsk = { fire: this.fire, pressed: press, hook: this.hooked, from: this.camP.lengthSq() ? this.camP : S.pos, dir: this.camD }; this.tools.update(dt, c, on, ask, s, live);
    // Creatures hear it coming.
    if (Math.random() < dt * 2 && this.speed > 5) c.armed.others?.scare(S.pos, 9 + this.speed * 0.5);
  }
  private passengers(c: Ctx) {
    if (!c.mates) return; const S = this.sim, up = S.X(1, V()), F = S.X(2, V()).negate();
    this.aboard.forEach((id, i) => { const s = SEATS[1 + i]; if (s) c.mates!.ride(id, { pos: V(s[0], s[1] - 0.46, s[2] - 0.02).applyQuaternion(S.quat).add(S.pos), face: F.clone(), up: up.clone() }); });
  }
  private sound() {
    const S = this.sim, live = this.alive ? 1 : 0, w = S.wheels.reduce((n, x) => n + Math.abs(x.rate), 0) / 6 * WHEEL_R, slip = Math.max(...S.wheels.map((x) => (x.on ? x.slip : 0))), [, , hard] = FEEL[this.ground], v = this.speed;
    this.c.audio.rover(live, w, Math.abs(this.ask.go) * (S.rushing ? 1 : 0.62), S.grounded ? saturate(v / 26) * 0.5 + slip * 0.45 * saturate(v / 5 + Math.abs(this.ask.go) * 0.5) : 0, hard, S.jets.lift + S.jets.right + S.jets.down * 0.3 + (S.rushing ? 0.35 : 0));
    this.c.audio.rub(0, hard > 0.6 ? slip * saturate(v / 12) * 0.5 : 0);
  }
  /** Notices when something was worth noticing, and does not go on about it. */
  private stunts(dt: number) {
    const S = this.sim, up = S.grounded || S.wet > 0, c = this.c, s = this.save; this.pride -= dt;
    if (!up) { if (!this.wasAir) { this.wasAir = true; this.airAt.copy(S.pos); this.airT = 0; this.roll = 0; } this.airT += dt; this.roll += S.spin.dot(S.X(2, a)) * dt; return; }
    if (!this.wasAir) return;
    this.wasAir = false; const t = this.airT, far = this.airAt.distanceTo(S.pos), turns = Math.abs(this.roll) / 6.283; if (t < 0.25) return;
    const hit = clamp(t / 1.6, 0.1, 1); this.c.audio.land(hit); c.shake(hit * 0.25); this.jolt = Math.min(1, this.jolt + hit * 0.4); this.puffs.burst(Puff.Dust, Math.round(8 + 16 * hit), V().copy(S.pos).addScaledVector(S.up(a), -0.7), V().copy(S.vel).multiplyScalar(0.25), 3 * hit + 0.6, 0.9);
    const big = t > 1.4 || far > 28 || turns > 0.8, record = (t > s.air + 0.3 && t > 1.2) || (far > s.jump + 4 && far > 22); s.air = Math.max(s.air, t); s.jump = Math.max(s.jump, far); if (!big && !record) return;
    if (this.pride > 0 && !(record && this.pride < 20)) return; this.pride = 40;
    const kind = turns > 0.8 ? 'roll' : far > 40 ? 'far' : 'air'; c.say(remark(kind, this.said++), `${t.toFixed(1)} s, ${Math.round(far)} m${turns > 0.8 ? `, ${Math.round(turns)} over` : ''}${record ? '. Your best yet' : ''}`);
  }

  view(out = this.cab) { this.cab = !out; return out; }
  fov() { return this.wide; }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing, dt: number) {
    const S = this.sim, up = S.up(V()), v = this.speed, fwd = S.X(2, V()).negate(), rush = S.rushing ? 1 : 0, fast = saturate(v / 34); this.jolt *= Math.exp(-dt * 5);
    this.wide += ((this.aimed ? 46 : (this.cab ? 72 : 60) + 13 * fast * fast + 7 * rush) - this.wide) * damp(4, dt);
    if (this.cab) {
      const want = q.copy(S.quat); if (this.camQ.angleTo(want) > 1.2) this.camQ.copy(want); this.camQ.slerp(want, damp(22, dt));
      this.camP.copy(EYE).applyQuaternion(S.quat).add(S.pos); const Q = this.camQ.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(this.lp - 0.04, this.ly - this.steer * 0.12, 0, 'YXZ'))); this.camD.set(0, 0, -1).applyQuaternion(Q);
      quat.copy(on.quat).multiply(Q);
    } else {
      // It trails where the thing is going, more than where it points, or a slide would make people ill.
      const flat = V().copy(fwd).addScaledVector(up, -fwd.dot(up)); if (flat.lengthSq() < 0.05) flat.copy(this.trail); flat.normalize(); if (v > 5 && S.speed > 0) { const go = V().copy(S.vel).addScaledVector(up, -S.vel.dot(up)); if (go.lengthSq() > 9) flat.lerp(go.normalize(), 0.45).normalize(); }
      const T = this.trail; T.addScaledVector(up, -T.dot(up)).normalize(); if (T.dot(flat) < -0.995) T.addScaledVector(S.X(0, a), 0.05); T.lerp(flat, damp(S.grounded ? 3.6 : 1.4, dt)).normalize();
      this.back += ((this.aimed ? 4.4 : 6.5 + 2.2 * fast + 1.2 * rush) - this.back) * damp(3, dt); const rise = S.vel.dot(up); this.bob += (clamp(-rise * 0.05, -0.8, 0.8) - this.bob) * damp(4, dt);
      const X = V().crossVectors(T, up), dir = V().copy(T).applyAxisAngle(up, this.ly); X.crossVectors(dir, up); this.tilt += (clamp(fwd.dot(up), -0.6, 0.6) * 0.75 * (S.grounded ? 1 : 0.3) - this.tilt) * damp(2.4, dt); const pitch = this.lp - 0.17 + this.tilt; dir.applyAxisAngle(X, pitch); const pivot = V().copy(S.pos).addScaledVector(up, 1.35 + this.bob).addScaledVector(X, this.aimed ? 1.1 : 0);
      this.self = true; let d = this.back; for (let t = 1.6; t <= this.back + 0.3; t += 0.3) if (on.blocked(a.copy(pivot).addScaledVector(dir, -t)) || this.hullOf(on, a) || this.inShop(on, a)) { d = Math.max(1.4, t - 0.5); break; } this.self = false;
      const p = V(), high = (at: number) => { p.copy(pivot).addScaledVector(dir, -at).addScaledVector(up, 0.25); const h = p.length() - this.body.def.radius; return Math.max(0, this.sim.lay.ask(p) + 0.7 - h, this.body.def.ocean ? 0.5 - h : 0); }; let need = high(d); /* Closer in, rather than up on somebody's roof looking down through it. */ if (need > 0.9 && d > 2.4) need = high(d * 0.55); this.lift += (need - this.lift) * damp(need > this.lift ? 25 : 4, dt); p.addScaledVector(up, Math.max(need, this.lift));
      const to = V().copy(pivot).addScaledVector(dir, 5.5).addScaledVector(up, 0.1).sub(p).normalize(); this.camP.copy(p); this.camD.copy(to);
      m4.lookAt(a.set(0, 0, 0), to, up); quat.copy(on.quat).multiply(q.setFromRotationMatrix(m4));
    }
    pos.copy(this.camP).applyQuaternion(on.quat).add(on.pos);
    const j = this.jolt * 0.05 + fast * 0.004 * (S.grounded ? 1 : 0) * (this.ground === 'rock' ? 2 : 1); if (j > 0.001) pos.addScaledVector(up.applyQuaternion(on.quat), Math.sin(this.clock * 61) * j);
  }
  /** Whether a place is inside the parked ship, near enough. */
  /** Deep in a kiosk or the like, which has walls for whoever walks and none for `blocked`. Posts do not count: the view would jump at every lamp. */
  private inShop(on: Footing, p: V3) { if (!this.c.city || on.height(p) - on.floor(p) > 3.4) return false; b.copy(p); on.collide(b, 0.2); return b.distanceTo(p) > 0.5; }
  private hullOf(on: Footing, p: V3) { const s = this.c.craft; if (!s.parked || this.sim.pos.distanceTo(on.toLocal(s.pos, b)) > s.radius + 14) return false; b.sub(p).applyQuaternion(on.quat).applyQuaternion(q.copy(s.quat).invert()); return Math.abs(b.x) < s.radius * 0.55 && Math.abs(b.z) < s.radius * 0.85 && b.y < s.clear * 0.55 && b.y > -s.radius * 0.3; }
  private get steer() { return this.sim.wheels[0]!.steer / 0.5; }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) {
    const S = this.sim, [x, y, z] = SEATS[0]!; pos.set(x, y - 0.42, z).applyQuaternion(S.quat).add(S.pos).applyQuaternion(on.quat).add(on.pos);
    // Leans into it, as people do, though it makes no difference.
    quat.copy(on.quat).multiply(S.quat).multiply(q.setFromAxisAngle(V(0, 0, 1), clamp(this.steer * 0.12 * saturate(this.speed / 9), -0.14, 0.14)));
    pose.sit = 1; pose.carry = 0.92; pose.speed = 0; pose.grounded = true; pose.lookYaw = clamp(this.steer * 0.45 + (this.cab ? 0 : clamp(this.ly, -0.9, 0.9) * 0.6), -1, 1); pose.lookPitch = 0;
    return !this.cab;
  }

  lamps(L: THREE.SpotLight, lit: boolean, cam: V3, on: Footing) {
    // By night they come on by themselves; H has the last word.
    if (this.litWas !== null && this.litWas !== lit) this.flip = !this.flip; this.litWas = lit;
    const S = this.sim, up = S.up(V()), dark = up.applyQuaternion(on.quat).dot(this.body.sunDir) < 0.06, want = this.alive && dark !== this.flip ? 1 : 0; this.lights = want; const k = roverLamps(this.save.parts.lights);
    L.intensity = want * 900 * k; L.decay = 1.35; L.angle = 0.62; L.penumbra = 0.75; L.distance = 110 * k;
    const i = this.body.lamps.indexOf(this.beam); if (!want) { if (i >= 0) this.body.lamps.splice(i, 1); return; }
    const local = V(0, this.save.parts.lights ? 1.6 : 0.55, this.save.parts.lights ? -0.7 : -2.25), sys = (p: V3) => p.applyQuaternion(S.quat).add(S.pos).applyQuaternion(on.quat).add(on.pos).sub(cam);
    L.position.copy(sys(local)); L.target.position.copy(sys(V(0, -1.4, -19))); L.target.updateMatrixWorld();
    this.beam.pos = V(0, 0.5, -3.4).applyQuaternion(S.quat).add(S.pos); if (i < 0) this.body.lamps.push(this.beam);
  }
  gauges(): Gauges {
    const S = this.sim, s = this.save, H = this.tools.hook, tool = s.tool === 'cutter' ? (this.tools.heat > 0.05 ? `Cutter ${Math.round(this.tools.heat * 100)}% hot` : 'Cutter') : s.tool === 'gun' ? 'Roof gun' : H ? 'Cable out' : 'Winch';
    const kit = this.c.armed.kit; return { shield: kit.shield / kit.room, hull: s.hull, energy: S.charge, power: 'Charge', missiles: null, note: this.races.note ?? `${tool}, ${Math.round(this.speed * 3.6)} km/h`, hot: s.hull < SMOKES };
  }
  private held = 0;
  private seated(): [string, string][] {
    const S = this.sim, s = this.save; if (!this.alive) return [];
    if (S.upright < 0.4 && this.speed < 4) return [['R', 'Turn it upright']];
    if (this.tools.hook) return [['X', 'Let go of the cable']];
    // Once somebody has got the hang of it, it stops telling them.
    if (this.held > 40 && this.speed > 3) return [];
    const list: [string, string][] = [['Shift', 'Rush'], ['Space', 'Jump'], ['C', 'Handbrake'], ['Click', s.tool === 'cutter' ? 'Cut' : s.tool === 'gun' ? 'Shoot' : 'Harpoon'], ['Q', 'Roof tool']]; list.push(['V', 'View']); return list;
  }

  // ---- Being looked at

  private show(dt: number) {
    const S = this.sim, near = this.c.near.distanceTo(S.pos); if (near > 6000 && !this.driven) { if (this.look) this.look.root.visible = false; return; }
    const L = (this.look ??= new RoverLook(this.c.world, this.body)); L.root.visible = true; L.fit(this.save, PAINTS[this.save.paint] ?? PAINTS[0]!); L.put(S.pos, S.quat);
    const pose: RoverPose = { wheels: S.wheels, helm: this.steer, lights: this.lights, brake: this.driven ? this.brake : 0, back: this.driven && S.speed < -0.4, yaw: this.tools.yaw, pitch: this.tools.pitch }; L.show(this.clock, pose);
    const B = this.bring; if (B && this.drone) { const p = this.dronePos(B, V()); this.drone.show(dt, this.clock, p, B.gone ? B.away : B.fwd, B.gone ? 0.28 : 0.2 * (1 - Math.min(1, B.t / B.long)), B.gone ? null : [[-0.66, 1.5, -0.5], [0.66, 1.5, -0.5], [-0.66, 1.5, 1], [0.66, 1.5, 1]].map(([x, y, z]) => V(x, y, z).applyQuaternion(S.quat).add(S.pos))); }
  }
  scan(feet: V3) { return this.mode === 'out' && !this.driven && this.sim.pos.distanceTo(feet) < 30 ? `Rover, hull ${Math.round(this.save.hull * 100)}%` : null; }
  dispose() {
    if (this.mode === 'carried' || this.mode === 'ramp') { this.save.at = null; } else if (this.mode === 'out') { this.saved = 0; this.mark(0.01); }
    for (const id of this.aboard) this.c.mates?.ride(id, null); this.c.audio.rover(0, 0, 0, 0, 0, 0); const i = this.body.lamps.indexOf(this.beam); if (i >= 0) this.body.lamps.splice(i, 1);
    if (this.ramp) this.fold(9); this.plain?.dispose(); this.tools.dispose(); this.races.dispose(); this.look?.dispose(); this.drone?.dispose(); this.puffs.dispose(); this.tracks.dispose();
  }
}
