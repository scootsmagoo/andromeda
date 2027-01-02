import * as THREE from 'three';
import { clamp, damp, saturate } from '../core/math';
import type { City } from '../render/city';
import { Kind, type Beam, type CityTraffic, type Dents, type Slot } from '../render/citytraffic';
import { CrashFx, Puff } from '../render/crashfx';
import type { PlanetBody } from '../render/planet';
import { PLAIN, hullOf } from '../universe/vans';
import type { World } from '../render/world';
import type { Audio } from './audio';
import { Body, Crash, inside, outline, solid, type Solid, type Touch } from './crash';
import { Elbows, keepOut, topOf, type Near } from './elbows';
import { Falls, type Folk } from './falls';
import type { Footing } from './footing';
import { Kerbside, Patch, isThing, type Thing } from './kerbside';

/** A car as things that hit it know it: half sizes, how high its middle is over its foot, and kilos. The foot is where `pos` is. */
export const CAR = PLAIN;
/** Everybody with an engine of their own keeps to this in town. */
const CRUISE = 178 / 12.5;
/** Cars that can be out of step with the clock, wrecks that are kept, bits of street lying about. */
const LIVE = 40, WRECKS = 18, BITS = 24, ROOM = 96;
/** Seconds between the warning and the bang. */
const FUSE = 3.4;

/** Where a car is in the flow it belongs to, though it is late. */
interface Lane { data: Slot['data']; i: number; base: THREE.Vector3; lane: number; id: number; trip: number; n: number; run: number; v: number; stuck: number; honk: number; aside?: number }
export interface Car {
  body: Body; planet: PlanetBody;
  /** The foot of the car over the ground, and the way it points: planet axes. */
  pos: THREE.Vector3; fwd: THREE.Vector3;
  seed: number; size: number; dents: Dents;
  /** 100 as good as new, 0 done for. */
  hp: number;
  on: number; bank: number; nose: number;
  /** mine: somebody is driving it. left: they got out. live: in the traffic, but late. loose: it has been hit. near: one of the many, not touched yet. law: driven by towns/pursuit-cars.ts. */
  is: 'mine' | 'left' | 'live' | 'loose' | 'near' | 'law';
  lane: Lane | null; from: { data: Slot['data']; i: number; base: THREE.Vector3; lane: number; id: number; size: number; kind: number } | null; seen: boolean;
  age: number; fuse: number; blown: boolean;
  /** Its own name, if it has one: somebody owns it. */ label?: string;
  /** What its owner had it painted, as `coatOf` packs it; what was done to it since it left the works. */ coat?: number; tune?: { speed: number; grip: number; lift: number };
  /** Parked, and only given a body because somebody took aim at it. */
  lent?: boolean;
  /** Drawn by whoever put it here. */
  own?: boolean;
  /** Keys it has that others have not, for whoever is driving. */
  keys?: [string, string][];
  /** How far gone its tyres are, or what these have for tyres: 0 to 1. */
  flat?: number;
  /** A blow, metres a second; `by` says who it was the doing of, if it was the player's. */
  onHurt?(dv: number, by: 'car' | 'shot' | null): void;
}
interface Bit { body: Body; group: THREE.Group; thing: Thing; h: number; age: number }
interface Spout { x: number; y: number; z: number; t: number }
/** What the game knows and this does not. */
export interface Scene {
  /** Feet of the player on foot, or null. Planet axes. */
  feet: THREE.Vector3 | null;
  folk: readonly Folk[];
  /** Ships on the ground and other big things: a box by its middle, side, up, front and half sizes, planet axes. */
  blocks: (add: (pos: THREE.Vector3, side: THREE.Vector3, fwd: THREE.Vector3, hx: number, y0: number, y1: number, hz: number, /** Only a wall to things on the road. Feet have a better outline of it to go by. */ wheels?: boolean) => void) => void;
  audio: Audio | null;
}
const EMPTY: Scene = { feet: null, folk: [], blocks: () => {}, audio: null };

const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q0 = new THREE.Quaternion(), m0 = new THREE.Matrix4(), way = { nx: 0, nz: 0, d: 0 };
const dents = (): Dents => ({ front: 0, rear: 0, left: 0, right: 0, burnt: 0 });

/** Everything on the streets that can be run into, and everything that happens when it is. */
export class Pileup {
  readonly sim = new Crash();
  readonly patch = new Patch();
  readonly cars: Car[] = [];
  readonly falls: Falls;
  readonly elbows: Elbows;
  /** What stands about the body that is moving just now, and the cars by it. */
  private hard: Solid[] = []; private tins: Body[] = []; private odd = false;
  scene: () => Scene = () => EMPTY;
  /** The driver was shaken: speed lost at once, and armour with it. */
  onJolt: (dv: number) => void = () => {};
  /** Bodywork met masonry: where and which way, in planet axes, and how hard in metres a second times tonnes. */
  onWall: (at: THREE.Vector3, dir: THREE.Vector3, energy: number) => void = () => {};
  onDoomed: (c: Car) => void = () => {};
  /** The car the player was in has gone up. Which way they went, planet axes, metres a second. */
  onThrown: (v: THREE.Vector3) => void = () => {};
  /** The player on foot was hit by something, `v` planet axes. */
  onKnock: (v: THREE.Vector3, hard: number) => void = () => {};
  onSay: (who: Folk, hit: boolean) => void = () => {};
  /** For the records: what the player's own car has done. */
  onDamage: (what: 'person' | 'car' | 'thing') => void = () => {};

  private on: Footing | null = null;
  private city: City | null = null;
  private planet: PlanetBody | null = null;
  private kerb: Kerbside | null = null;
  private fleet: ReturnType<CityTraffic['fleet']> | null = null;
  private fx: CrashFx | null = null;
  private bits: Bit[] = [];
  private spouts: Spout[] = [];
  private pool: Car[] = [];
  private near: Car[] = [];
  private trains: Body[] = [];
  private extra: Solid[] = [];
  private extraAt = new THREE.Vector3(1e12, 0, 0);
  private extraAge = 9;
  private broke: { t: Thing; vx: number; vy: number; vz: number; j: number; nx: number; ny: number; nz: number; x: number; y: number; z: number }[] = [];
  private freed: Car[] = [];
  private s: Scene = EMPTY;
  private time = 0;
  private turn = 0;
  private rub = 0; private squeal = 0;
  private knocked = 0;
  /** Who the traffic has to look out for: patch places, how fast, how wide. */
  private ahead: { x: number; y: number; z: number; vx: number; vz: number; b: Body | null; r: number; me: boolean }[] = [];
  private aheadN = 0;
  /** People near enough to matter, on the patch. */
  private folk: { f: Folk; x: number; y: number; z: number }[] = [];
  private folkN = 0;
  /** Who is to be let through, planet axes. The traffic pulls over for these. */
  readonly sirens: THREE.Vector3[] = [];
  /** Shake left over from the last blow, for the camera. */
  kick = 0;

  constructor(private world: World) {
    this.sim.near = (b, reach, out) => { this.kerb?.near(b.x, b.y, b.z, reach, out); for (const s of this.extra) if ((s.x - b.x) ** 2 + (s.z - b.z) ** 2 < (s.r + reach) ** 2) out.push(s); };
    this.sim.ground = (b, o) => this.lie(b, o);
    this.sim.onTouch = (t) => this.touch(t);
    this.falls = new Falls(this.sim, this.patch, (x, y, z) => this.floor(x, y, z), (f, hit) => this.onSay(f, hit));
    this.elbows = new Elbows(this.falls);
    this.falls.wide = true; this.falls.ready = (at) => this.about(at); this.falls.wall = (p, r) => this.wall(p, r); this.falls.rest = (x, y, z) => this.rest(x, y, z);
  }

  // ---- Where things are

  /** Height of the ground, or of a roof if already over it, on the patch. */
  floor(x: number, y: number, z: number): number {
    const on = this.on;
    if (!on) return 0;
    const p = this.patch.out(v3.set(x, y, z), v3), h = on.height(p), f = on.floor(p);
    return y + Math.max(f, this.planet?.def.ocean ? 0 : -Infinity) - h;
  }
  /** Fetches the walls, benches and cars near somebody who is falling over. */
  private about(at: THREE.Vector3) {
    const H = this.hard, T = this.tins; H.length = T.length = 0;
    this.kerb?.near(at.x, at.y, at.z, 2.4, H);
    for (const s of this.extra) if ((s.x - at.x) ** 2 + (s.z - at.z) ** 2 < (s.r + 2.4) ** 2) H.push(s);
    for (const b of this.sim.bodies) if (b.ref !== 'train' && (b.x - at.x) ** 2 + (b.z - at.z) ** 2 < (b.r + 1.6) ** 2 && b.y - b.r < at.y + 1.5) T.push(b);
  }
  private rest(x: number, y: number, z: number) {
    let h = topOf(this.hard, x, y, z, this.floor(x, y, z));
    for (const b of this.tins) { const top = b.y + b.hi - (carOf(b) ? 0.12 : 0); if (top > h && top < y - 0.1 && inside(b, x, z, 0, way)) h = top; }
    return h;
  }
  private wall(p: THREE.Vector3, r: number) {
    keepOut(this.hard, p, r);
    for (const b of this.tins) if (b.y + b.hi - 0.12 > p.y + 0.15 && b.y + b.lo < p.y + 0.1 && inside(b, p.x, p.z, r, way)) { p.x += way.nx * way.d; p.z += way.nz * way.d; }
    // Whatever else has been put up out here. The whole body is asked about first, and only then its elbows.
    if (!this.on || (r < 1 && !this.odd)) return;
    const o = this.patch.out(v0.set(p.x, p.y - 0.4, p.z), v0), q = v1.copy(o);
    if (this.kerb) this.on.yard?.(q, r); else this.on.collide(q, r);
    this.odd = q.distanceToSquared(o) > 1e-8;
    if (this.odd) { this.patch.dir(q.sub(o), q); p.x += q.x; p.z += q.z; }
  }
  private lie(b: Body, o: Float64Array) {
    const h = (o[0] = this.floor(b.x, b.y, b.z)), a = this.floor(b.x + 1.3, b.y, b.z) - h, c = this.floor(b.x, b.y, b.z + 1.3) - h;
    // The edge of a roof is not a slope.
    o[1] = Math.abs(a) < 0.9 ? a / 1.3 : 0; o[2] = Math.abs(c) < 0.9 ? c / 1.3 : 0;
  }
  /** Reads a car's own numbers from its body. */
  private write(c: Car) {
    const b = c.body, m = b.m, k = hullOf(c.seed).mid * c.size;
    this.patch.out(v0.set(b.x - m[1]! * k, b.y - m[4]! * k, b.z - m[7]! * k), c.pos);
    this.patch.way(v0.set(m[2]!, m[5]!, m[8]!), c.fwd);
  }
  /** Stands a body where its car is, level. */
  seat(c: Car) {
    const p = this.patch.to(c.pos, v0), d = this.patch.dir(c.fwd, v1);
    c.body.place(p.x, p.y + hullOf(c.seed).mid * c.size, p.z); c.body.face(d.x, d.z);
  }
  make(planet: PlanetBody, pos: THREE.Vector3, fwd: THREE.Vector3, seed: number, size: number, is: Car['is']): Car {
    const H = hullOf(seed), b = new Body(H.x * size, H.y * size, H.z * size, H.mass * size ** 3), c: Car = { body: b, planet, pos: pos.clone(), fwd: fwd.clone(), seed, size, dents: dents(), hp: 100, on: 0, bank: 0, nose: 0, is, lane: null, from: null, seen: true, age: 0, fuse: 0, blown: false };
    b.ref = c;
    return c;
  }
  /** Puts a car on the street. Call `begin` first, so that there is a street. */
  add(c: Car) { this.cars.push(c); this.seat(c); if (c.is === 'left') { c.body.awake = false; c.body.upright = true; } this.sim.add(c.body); }
  drop(c: Car) {
    const i = this.cars.indexOf(c);
    if (i >= 0) this.cars.splice(i, 1);
    this.sim.remove(c.body);
    const f = c.from, T = this.city?.traffic;
    if (f && T) { if (f.lane >= 0) T.back(f.lane, f.id); else if (f.kind === Kind.Parked) { (f.data.array as Float32Array)[f.i + 11] = f.size; f.data.needsUpdate = true; T.refresh(); } }
    c.from = null; c.lane = null;
  }
  clear() {
    for (const c of [...this.cars]) this.drop(c);
    this.falls.clear();
    for (const b of this.bits.splice(0)) (b.group.userData.free as () => void)();
    this.sim.clear(); this.near.length = 0; this.trains.length = this.running = 0; this.extra.length = 0; this.spouts.length = 0; this.extraAge = 9;
    this.fleet?.dispose(); this.fleet = null; this.fx?.dispose(); this.fx = null;
    this.kerb = null; this.city = null; this.planet = null; this.on = null; this.patch.o.set(1e12, 0, 0);
    this.s.audio?.rub(0, 0); this.kick = this.rub = this.squeal = 0;
  }
  /** Nobody is there to stop for any more. The clock takes back everybody it can. */
  settle() { for (const c of [...this.cars]) if (c.is === 'live') this.drop(c); this.s.audio?.rub(0, 0); this.show(); }

  /** Before anything moves: which street this is, and where to measure from. */
  begin(on: Footing, city: City | null, at: THREE.Vector3) {
    const planet = on.body;
    if (!planet) return;
    if (planet !== this.planet || city !== this.city) {
      if (this.planet) this.clear();
      this.planet = planet; this.city = city;
      this.fx = new CrashFx(this.world, planet);
      if (city?.traffic) { this.fleet = city.traffic.fleet(ROOM); planet.group.add(this.fleet.mesh); }
      if (city) this.kerb = new Kerbside(this.patch, city.layout, (id) => city.broken.has(id));
    }
    this.on = on;
    if (this.patch.o.distanceToSquared(at) < 130 * 130) return;
    this.lay(at);
  }
  /** Lays the patch somewhere nearer, with everything on it. */
  private lay(at: THREE.Vector3) {
    const was = new Patch(); was.o.copy(this.patch.o); was.x.copy(this.patch.x); was.u.copy(this.patch.u); was.z.copy(this.patch.z); was.q.copy(this.patch.q); was.inv.copy(this.patch.inv);
    this.patch.lay(at);
    q0.copy(this.patch.q).multiply(was.inv);
    const all = new Set(this.sim.bodies);
    for (const b of all) {
      this.patch.to(was.out(v0.set(b.x, b.y, b.z), v0), v0); b.place(v0.x, v0.y, v0.z);
      v0.set(b.vx, b.vy, b.vz).applyQuaternion(q0); b.vx = v0.x; b.vy = v0.y; b.vz = v0.z;
      v0.set(b.wx, b.wy, b.wz).applyQuaternion(q0); b.wx = v0.x; b.wy = v0.y; b.wz = v0.z;
      const q = new THREE.Quaternion(b.qx, b.qy, b.qz, b.qw).premultiply(q0); b.turn(q.x, q.y, q.z, q.w);
    }
    this.falls.shift(was); this.elbows.reset();
    for (const s of this.spouts) { this.patch.to(was.out(v0.set(s.x, s.y, s.z), v0), v0); s.x = v0.x; s.y = v0.y; s.z = v0.z; }
    this.kerb?.clear(); this.extraAge = 9;
    this.fx?.lay(this.patch.o, this.patch.inv);
    if (this.fleet) { this.fleet.mesh.position.copy(this.patch.o); this.fleet.mesh.quaternion.copy(this.patch.inv); this.fleet.mesh.matrixAutoUpdate = true; }
  }

  // ---- A frame

  /** `time` is the time at the end of this frame; the traffic is met where it was at the start of it. */
  update(dt: number, time: number, at: THREE.Vector3, drive: (() => void) | null) {
    if (!this.on || !this.planet) return;
    const s = (this.s = this.scene()), mine = this.cars.find((c) => c.is === 'mine') ?? null, here = this.patch.to(at, v2).clone(), G = (this.sim.gravity = clamp(this.planet.def.gravity, 3, 14));
    this.time = time; this.turn++;
    this.surround(at, here, dt, s);
    this.watch(here, s, mine);
    if (dt > 0) {
      this.flow(dt, time, at, here, s);
      this.gather(dt, time, here, mine, s);
      drive?.();
      this.rub = 0;
      this.sim.step(dt);
      this.after();
      this.crowd(mine, s);
      this.jostle(dt, s);
      this.walkers(dt, s);
      this.wear(dt, here, mine, s);
    }
    this.falls.gravity = this.planet.def.gravity;
    this.falls.update(dt);
    for (const c of this.cars) if (c.is !== 'mine') this.write(c);
    this.litter(dt, here);
    if (this.fx) { this.fx.floor = this.floor(here.x, here.y + 1, here.z); this.fx.update(dt, G); }
    this.kick *= Math.exp(-dt * 5);
    this.squeal = Math.max(0, this.squeal - dt * 2.5);
    s.audio?.rub(this.rub, this.squeal);
    this.show();
  }

  /** How many of them are not part of a station. */
  private lent = 0;
  /** Those that only stop cars: a parked ship is a plain box to a car, and to somebody on foot it has legs, a ramp and room underneath (solids.ts). */
  private readonly wheels = new Set<Solid>();
  /** Ships, stalls and the elevated line, once in a while. */
  private surround(at: THREE.Vector3, here: THREE.Vector3, dt: number, s: Scene) {
    this.extraAge += dt;
    if (this.extraAge < 0.7 && this.extraAt.distanceToSquared(at) < 18 * 18) return;
    this.extraAge = 0; this.extraAt.copy(at); this.extra.length = 0; this.wheels.clear();
    const add = (pos: THREE.Vector3, side: THREE.Vector3, fwd: THREE.Vector3, hx: number, y0: number, y1: number, hz: number, wheels = false) => {
      const p = this.patch.to(pos, v0);
      if (Math.hypot(p.x - here.x, p.z - here.z) > 80 + hx + hz) return;
      const e = this.patch.dir(side, new THREE.Vector3()), f = this.patch.dir(fwd, new THREE.Vector3()), l = Math.hypot(e.x, e.z) || 1, k = Math.hypot(f.x, f.z) || 1, o = outline(4, hx, hz), pts = new Float64Array(8), flip = e.x * f.z - e.z * f.x < 0;
      for (let i = 0; i < 4; i++) { const j = flip ? 3 - i : i; pts[i * 2] = (e.x / l) * o[j * 2]! + (f.x / k) * o[j * 2 + 1]!; pts[i * 2 + 1] = (e.z / l) * o[j * 2]! + (f.z / k) * o[j * 2 + 1]!; }
      const it = solid(p.x, p.z, p.y + y0, p.y + y1, pts); this.extra.push(it); if (wheels) this.wheels.add(it);
    };
    s.blocks(add);
    this.lent = this.extra.length;
    this.city?.traffic?.lines?.beams(at, 60, (b: Beam) => add(b.pos, b.side, b.fwd, b.hx, -b.hy, b.hy, b.hz));
  }

  /** Carriages in reach just now. */
  private running = 0;
  /** Makes the list of what the traffic has to stop for, and of the people about. */
  private watch(here: THREE.Vector3, s: Scene, mine: Car | null) {
    let n = 0;
    const put = (x: number, y: number, z: number, vx: number, vz: number, b: Body | null, r: number, me: boolean) => { const a = (this.ahead[n] ??= { x, y, z, vx, vz, b, r, me }); n++; a.x = x; a.y = y; a.z = z; a.vx = vx; a.vz = vz; a.b = b; a.r = r; a.me = me; };
    if (s.feet) { const p = this.patch.to(s.feet, v0); put(p.x, p.y + 0.9, p.z, 0, 0, null, 0.45, true); }
    for (const c of this.cars) { const b = c.body; put(b.x, b.y, b.z, b.vx, b.vz, b, 0, c === mine); }
    for (let i = 0; i < this.running; i++) { const b = this.trains[i]!; put(b.x, b.y, b.z, b.vx, b.vz, b, 0, false); }
    for (const b of this.bits) if (b.body.mass > 60 && b.age > 0.5) put(b.body.x, b.body.y, b.body.z, 0, 0, b.body, 0, false);
    // Somebody sitting in the road is stopped for, by everyone.
    for (const f of this.falls.down) { const h = f.hit!; if (h.stage === 'back' || h.stage === 'leap') continue; const p = this.patch.to(h.pos, v0); put(p.x, p.y + 0.9, p.z, 0, 0, null, 0.5, false); }
    this.aheadN = n;
    n = 0;
    for (const f of s.folk) {
      if (f.here < 0.5 || f.aboard) continue;
      const p = this.patch.to(f.hit && this.falls.down.has(f) ? f.hit.pos : f.p, v0);
      if ((p.x - here.x) ** 2 + (p.z - here.z) ** 2 > 90 * 90) continue;
      const a = (this.folk[n] ??= { f, x: 0, y: 0, z: 0 }); n++;
      a.f = f; a.x = p.x; a.y = p.y; a.z = p.z;
    }
    this.folkN = n;
  }

  // ---- The traffic

  private gap = { d: 0, v: 0, me: false };
  /** How far a car can go before it meets somebody, bumper to bumper, and how fast they are going the same way. Null when the road is clear. */
  private ahoy(x: number, y: number, z: number, fx: number, fz: number, self: Body | null, reach: number, people: boolean) {
    const g = this.gap, hx = self ? self.hx : CAR.x, hz = self ? self.hz : CAR.z;
    let best = reach;
    for (let i = 0; i < this.aheadN; i++) {
      const a = this.ahead[i]!;
      if (a.b === self && self) continue;
      const dx = a.x - x, dz = a.z - z, along = dx * fx + dz * fz;
      if (along < 0 || along > reach + 9 || Math.abs(a.y - y) > 2.4) continue;
      let wide = a.r, long = a.r;
      if (a.b) { const m = a.b.m; wide = Math.abs(m[0]! * fz - m[6]! * fx) * a.b.hx + Math.abs(m[2]! * fz - m[8]! * fx) * a.b.hz; long = Math.abs(m[0]! * fx + m[6]! * fz) * a.b.hx + Math.abs(m[2]! * fx + m[8]! * fz) * a.b.hz; }
      const lat = dx * fz - dz * fx, d = along - long - hz;
      if (Math.abs(lat) > hx + wide + 0.3) {
        // A tram about to cross is stopped for too: it will not be stopping. Somebody already on the rails had better go on.
        if (!a.b || a.b.ref !== 'train' || d < 1.5) continue;
        const to = lat + (a.vx * fz - a.vz * fx) * 2.4; if (Math.abs(to) > hx + wide + 0.3 && to * lat > 0) continue;
      }
      if (d < best) { best = d; g.d = d; g.v = a.vx * fx + a.vz * fz; g.me = a.me; }
    }
    if (people) for (let i = 0; i < this.folkN; i++) {
      const a = this.folk[i]!, dx = a.x - x, dz = a.z - z, along = dx * fx + dz * fz;
      if (along < 0 || along > reach + 3 || Math.abs(dx * fz - dz * fx) > hx + 0.7 || Math.abs(a.y - y) > 2.4) continue;
      const d = along - hz - 0.3;
      if (d < best) { best = d; g.d = d; g.v = 0; g.me = false; }
    }
    return best < reach ? g : null;
  }
  /** Those in step with the clock need no driver. The moment one would run into something it gets one. */
  private flow(dt: number, time: number, at: THREE.Vector3, here: THREE.Vector3, s: Scene) {
    const T = this.city?.traffic, clock = time % 3600;
    if (!T) return;
    let live = 0;
    const take = (q: Slot) => { const c = this.adopt(q, 'live'); c.lane = { data: q.data, i: q.i, base: q.base, lane: q.lane, id: q.id, trip: q.trip, n: q.n, run: q.run, v: q.speed, stuck: 0, honk: 0.3 + Math.random() }; c.body.kin = true; live++; };
    for (const c of this.cars) if (c.is === 'live') live++;
    if (this.turn % 2 === 0 && this.aheadN && here.y < 1e4) T.each(at, 115, time - dt, 2, (q) => {
      if (live >= LIVE || q.size < 0.1) return;
      const p = this.patch.to(q.pos, v0), x = p.x, y = p.y, z = p.z, f = this.patch.dir(q.fwd, v1), g = this.ahoy(x, y + 0.8, z, f.x, f.z, null, 42, false);
      if (!g) { if (this.sirens.length) { const s = this.yielding(x, y, z, f.x, f.z), t = q.run - Math.floor(q.run); if (s && s < 36 && t > 0.1 && t < 0.8) take(q); } return; }
      const over = q.speed - Math.max(0, g.v);
      if (over <= 0.5 || g.d > 5 + q.speed * 0.45 + (over * over) / 11) return;
      take(q);
      if (g.d < 14) { const n = 1 - Math.hypot(x - here.x, z - here.z) / 60; this.squeal = Math.max(this.squeal, n); }
    });
    for (let k = this.cars.length - 1; k >= 0; k--) { const c = this.cars[k]!; if (c.is === 'live') this.follow(c, dt, clock, here, s, T); }
  }
  /** How far off the nearest siren is to somebody going that way, if it is one to pull over for; else 0. Once it is past, it is past. */
  private yielding(x: number, y: number, z: number, fx: number, fz: number) {
    let best = 0;
    for (const s of this.sirens) { const p = this.patch.to(s, v3), dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), along = dx * fx + dz * fz; if (d < 46 && Math.abs(p.y - y) < 6 && Math.abs(dx * fz - dz * fx) < 12 && Math.abs(along) > -1 && (!best || d < best)) best = Math.max(0.1, d); }
    return best;
  }
  /** Takes somebody out of the flow and gives them a body. */
  private adopt(q: Slot, is: Car['is']): Car {
    const c = this.make(this.planet!, q.pos, q.fwd, q.seed, q.size, is);
    c.on = q.speed ? 1 : 0; c.from = { data: q.data, i: q.i, base: q.base, lane: q.lane, id: q.id, size: q.size, kind: q.kind };
    this.city!.traffic!.pull(q);
    this.add(c);
    return c;
  }
  private slot: Slot = { kind: 0, data: null as unknown as Slot['data'], i: 0, base: null as unknown as THREE.Vector3, lane: 0, id: 0, trip: 0, n: 1, run: 0, pos: new THREE.Vector3(), fwd: new THREE.Vector3(), up: new THREE.Vector3(), speed: 0, seed: 0, size: 1 };
  private follow(c: Car, dt: number, clock: number, here: THREE.Vector3, s: Scene, T: CityTraffic) {
    const L = c.lane!, b = c.body, a = L.data.array as Float32Array, aside = this.yielding(b.x, b.y, b.z, b.m[2]!, b.m[8]!), len = Math.hypot(a[L.i + 4]!, a[L.i + 5]!, a[L.i + 6]!), due = a[L.i + 3]! + clock / a[L.i + 7]!, late = due - dt / a[L.i + 7]! - L.run, far = Math.hypot(b.x - here.x, b.z - here.z);
    const m = b.m, g = this.ahoy(b.x, b.y, b.z, m[2]!, m[8]!, b, 40, true), pace = len / a[L.i + 7]!;
    // On time again with nothing in the way, or out of sight, or the clock has struck: the flow takes them back.
    if ((late < 0.0015 && !g && !aside && !(L.aside! > 0.05) && L.v > pace * 0.97) || far > 170 || late < -1) { this.drop(c); return; }
    let want = late > 0.0015 ? CRUISE * 1.24 : pace;
    if (g) want = Math.min(want, Math.sqrt(2 * 5.5 * Math.max(0, g.d - 1.7)) + Math.max(0, g.v) * (g.d > 1.7 ? 1 : 0));
    // Late ones wait at the crossing for their own street's turn, or they would meet the other one coming.
    const t = L.run - Math.floor(L.run), stop = (1 - t) * len - 13 - b.hz, turn = (clock / a[L.i + 7]! + (a[L.i + 3]! >= 0.5 ? 0.5 : 0)) % 1;
    if (late > 0.02 && stop > -1 && stop < 30) { const then = (turn + (stop + 8) / Math.max(L.v, 7) / a[L.i + 7]!) % 1; if (then < 0.6 || then > 0.96) want = Math.min(want, Math.sqrt(2 * 5 * Math.max(0, stop))); }
    const pull = aside && t > 0.1 && t < 0.88;
    if (pull) want = Math.min(want, aside < 26 ? 0 : 4);
    L.aside = damped(L.aside ?? 0, pull ? 1.4 : L.v < 0.5 && aside ? L.aside ?? 0 : 0, L.v > 0.5 ? 2.2 : 0, dt);
    const was = L.v;
    L.v = clamp(L.v + clamp(want - L.v, -12.5 * dt, 3.6 * dt), 0, 24);
    if (was - L.v > 8 * dt && far < 60) this.squeal = Math.max(this.squeal, 0.8 * (1 - far / 60) * saturate(was / 8));
    // Somebody in the road is worth mentioning, and then worth mentioning again.
    L.stuck = g && L.v < 0.4 ? L.stuck + dt : 0;
    if (g && (g.me || L.stuck > 6) && (L.stuck > 0.5 || (was > 6 && g.d < 9)) && (L.honk -= dt) < 0) { L.honk = 1.6 + Math.random() * 5; s.audio?.horn(c.seed, saturate(1 - far / 70), L.stuck > 9); }
    let run = Math.min(due, L.run + (L.v * dt) / len);
    if (due - run < 1e-6 && L.v > pace) L.v = pace;
    if (Math.floor(run) > Math.floor(L.run)) {
      const trip = (((L.trip + 1) % L.n) + L.n) % L.n, next = T.onward(L.lane, trip, L.n, this.patch.out(v0.set(b.x, b.y, b.z), v0));
      if (!next) { this.drop(c); return; }
      // The same car's number: it counts from the block it started in, less the turns the clock has made since.
      L.trip = trip; L.data = next.data; L.i = next.i; L.base = next.base;
    }
    L.run = run;
    const q = T.locate(this.slot, L.data.array as Float32Array, L.i, L.base, run), p = this.patch.to(q.pos, v0), f = this.patch.dir(q.fwd, v1);
    p.x -= f.z * L.aside; p.z += f.x * L.aside;
    const mid = hullOf(c.seed).mid;
    b.vx = (p.x - b.x) / dt; b.vy = (p.y + mid - b.y) / dt; b.vz = (p.z - b.z) / dt;
    if (Math.hypot(b.vx, b.vz) > 60) { b.vx = b.vy = b.vz = 0; b.place(p.x, p.y + mid, p.z); }
    b.face(f.x, f.z);
    c.nose += (clamp((L.v - was) / dt * 0.012, -0.09, 0.05) - c.nose) * damp(7, dt);
    b.awake = L.v > 0.01;
  }

  /** Gives a body to every one of the many who is about to be met, for as long as they are that near. */
  private gather(dt: number, time: number, here: THREE.Vector3, mine: Car | null, s: Scene) {
    const T = this.city?.traffic;
    for (const c of this.near) c.seen = false;
    let rails = 0;
    const look = (x: number, y: number, z: number, reach: number, high: boolean) => T!.each(this.patch.out(v2.set(x, y, z), v2).clone(), reach, time - dt, high ? 7 : 3, (q) => {
      const f = this.patch.dir(q.fwd, v1);
      if (q.kind === Kind.Drone || q.size < 0.1) return;
      let c = this.near.find((n) => n.from!.data === q.data && n.from!.i === q.i && n.from!.id === q.id);
      if (!c) {
        if (this.near.length >= 40) return;
        c = this.pool.pop() ?? this.make(this.planet!, q.pos, q.fwd, 0, 1, 'near');
        c.is = 'near'; c.planet = this.planet!; c.seed = q.seed; c.size = q.size; c.hp = 100; c.dents = dents(); c.age = c.fuse = c.bank = c.nose = 0; c.blown = false;
        const H = hullOf(q.seed); c.body.size(H.x * q.size, H.y * q.size, H.z * q.size, H.mass * q.size ** 3);
        c.from = { data: q.data, i: q.i, base: q.base, lane: q.lane, id: q.id, size: q.size, kind: q.kind };
        this.near.push(c); this.sim.add(c.body);
      }
      c.seen = true; c.on = q.speed ? 1 : 0; c.lane = null; c.from!.id = q.id;
      const b = c.body, u = this.patch.dir(q.up, v3);
      // Up along the road: those overhead climb and bank.
      m0.makeBasis(v0.copy(u).cross(f).normalize(), u, f); q0.setFromRotationMatrix(m0); b.turn(q0.x, q0.y, q0.z, q0.w);
      this.patch.to(q.pos, v0); const k = hullOf(q.seed).mid * q.size; b.place(v0.x + u.x * k, v0.y + u.y * k, v0.z + u.z * k);
      b.vx = f.x * q.speed; b.vy = f.y * q.speed; b.vz = f.z * q.speed; b.wx = b.wy = b.wz = 0; b.kin = q.speed > 0; b.awake = b.kin; b.upright = false; b.bounce = 0.22; b.grip = 0.5;
    });
    if (T) {
      for (const c of this.cars) if (c === mine || ((c.is === 'loose' || c.is === 'law') && c.body.awake)) { const b = c.body, v = Math.hypot(b.vx, b.vy, b.vz); look(b.x, b.y, b.z, 8 + v * dt * 1.5, true); }
      if (s.feet) look(here.x, here.y, here.z, 7, false);
    }
    for (let i = this.near.length - 1; i >= 0; i--) { const c = this.near[i]!; if (!c.seen) { this.near.splice(i, 1); this.sim.remove(c.body); this.pool.push(c); } }
    // A little slimmer than they are, or nobody could stand on a platform.
    if (T) T.lines?.cars(this.patch.out(v2.copy(here), v2).clone(), 100, time - dt, (pos, fwd, _up, v, hw, high, hz) => {
      if (rails >= 12) return;
      const b = (this.trains[rails] ??= new Body(1, 1, 1, Infinity)), p = this.patch.to(pos, v0), f = this.patch.dir(fwd, v1); rails++;
      b.size(hw - 0.3, high / 2, hz, Infinity); b.kin = true; b.ref = 'train'; b.place(p.x, p.y + high / 2 - 0.15, p.z); b.face(f.x, f.z); b.vx = f.x * v; b.vy = f.y * v; b.vz = f.z * v;
      if (!this.sim.bodies.includes(b)) this.sim.add(b);
    });
    this.running = rails;
    for (let i = rails; i < this.trains.length; i++) this.sim.remove(this.trains[i]!);
  }

  // ---- When they meet

  private touch(t: Touch) {
    const A = carOf(t.a), B = t.b ? carOf(t.b) : null, s = this.s, da = t.j * t.a.im, db = t.b ? t.j * t.b.im : 0, here = this.cars.find((c) => c.is === 'mine')?.body, near = here ? saturate(1 - Math.hypot(t.x - here.x, t.z - here.z) / 90) : s.feet ? saturate(1 - this.patch.to(s.feet, v0).distanceTo(v1.set(t.x, t.y, t.z)) / 90) : 0;
    if (t.broke && t.s && isThing(t.s.ref) && this.broke.length < 12) { const b = t.a; this.broke.push({ t: t.s.ref, vx: b.vx, vy: b.vy, vz: b.vz, j: t.j, nx: t.nx, ny: t.ny, nz: t.nz, x: t.x, y: t.y, z: t.z }); if (A?.is === 'mine') this.onDamage('thing'); }
    for (const [c, dv, k] of [[A, da, -1], [B, db, 1]] as const) if (c) {
      if (dv > 0.35 && (c.is === 'near' || c.is === 'live')) { c.body.kin = false; c.body.upright = false; if (!this.freed.includes(c)) this.freed.push(c); if ((A?.is === 'mine' || B?.is === 'mine')) this.onDamage('car'); }
      if (dv > 1.2 && !t.broke || dv > 3) this.hurt(c, dv, k * t.nx, k * t.ny, k * t.nz);
      if (dv > 1.2) c.onHurt?.(dv, (c === A ? B : A)?.is === 'mine' ? 'car' : null);
    }
    const force = t.v * (t.broke ? 0.35 : 1);
    if ((A || B || (t.a.mass > 30 && t.v > 4)) && force > 1.6) {
      const soft = t.s && isThing(t.s.ref) ? t.s.ref.f.k === 'bush' : !A && !B && t.a.ref !== 'train' && t.a.mass < 90;
      s.audio?.crash(clamp((force - 1) / 34, 0.03, 1) * (A || B ? 1 : 0.4), near, !!soft);
    }
    if ((A || B) && force > 5) {
      const n = Math.min(26, Math.round(force * 0.7)), up = 1.5 + force * 0.06;
      this.fx?.burst(Puff.Spark, n, t.x, t.y, t.z, t.nx * force * 0.25, up, t.nz * force * 0.25, 3 + force * 0.22);
      if (force > 9) this.fx?.burst(Puff.Glass, Math.min(18, Math.round(force * 0.5)), t.x, t.y + 0.2, t.z, t.nx * force * 0.16, up, t.nz * force * 0.16, 2 + force * 0.08);
      if (force > 14 && t.s && !t.broke) this.fx?.burst(Puff.Dust, 5, t.x, t.y, t.z, t.nx * 2, 0.8, t.nz * 2, 2);
    } else if ((A || B) && t.slide > 5) {
      const mine = A?.is === 'mine' || B?.is === 'mine';
      if (mine || near > 0.4) this.rub = Math.max(this.rub, saturate(t.slide / 34) * (mine ? 1 : near * 0.7));
      if (Math.random() < 0.3) this.fx?.burst(Puff.Spark, 2, t.x, t.y - 0.1, t.z, (t.a.vx - (t.b?.vx ?? 0)) * 0.35, 0.8, (t.a.vz - (t.b?.vz ?? 0)) * 0.35, 1.5 + t.slide * 0.04);
      const c = A ?? B!, m = c.body.m, side = (m[0]! * t.nx + m[6]! * t.nz) * (A ? -1 : 1);
      if (side > 0.6) c.dents.right = Math.min(0.55, c.dents.right + t.slide * 0.00012); else if (side < -0.6) c.dents.left = Math.min(0.55, c.dents.left + t.slide * 0.00012);
    }
  }
  /** Tyres, or what these have for tyres. */
  screech(v: number) { this.squeal = Math.max(this.squeal, v); }
  /** A blow from something that is not in here: `n` points away from it, on the patch. */
  strike(c: Car, dv: number, n: THREE.Vector3) {
    if (dv < 1.2) return;
    const b = c.body, x = b.x - n.x * 1.6, z = b.z - n.z * 1.6;
    this.hurt(c, dv, -n.x, -n.y, -n.z); this.s.audio?.crash(clamp(dv / 34, 0.05, 1), 1);
    if (c.is === 'mine' && dv > 5 && Math.abs(n.y) < 0.5) this.onWall(this.patch.out(v3.set(x, b.y, z), new THREE.Vector3()), this.patch.way(v3.copy(n).negate(), new THREE.Vector3()), dv);
    if (dv > 5) this.fx?.burst(Puff.Spark, Math.min(20, Math.round(dv)), x, b.y - 0.2, z, n.x * dv * 0.3, 2, n.z * dv * 0.3, 4);
  }
  /** `x`, `y`, `z` points at whatever did it. */
  private hurt(c: Car, dv: number, x: number, y: number, z: number) {
    const m = c.body.m, l = m[2]! * x + m[5]! * y + m[8]! * z, s = m[0]! * x + m[3]! * y + m[6]! * z, d = c.dents, amt = saturate((dv - 1.5) / 24);
    d.front = saturate(d.front + amt * Math.max(0, l) ** 1.5); d.rear = saturate(d.rear + amt * Math.max(0, -l) ** 1.5); d.right = saturate(d.right + amt * Math.max(0, s) ** 1.5); d.left = saturate(d.left + amt * Math.max(0, -s) ** 1.5);
    if (dv > 4) c.hp -= dv - 4;
    if (c.is === 'mine') { this.kick = Math.min(1.6, this.kick + dv * 0.05); this.onJolt(dv); }
    if (c.hp <= 0 && !c.fuse && !c.blown) this.doom(c);
  }
  private doom(c: Car) {
    // It has had enough. The engine lets go of the ground first.
    c.fuse = c.is === 'mine' ? FUSE : Math.random() < 0.4 ? FUSE * (0.7 + Math.random()) : 1e9;
    c.on = 0; c.body.upright = false; c.body.kin = false; c.body.wake();
    if (c.is === 'mine') this.onDoomed(c);
  }
  /** Whatever was only passing by when it was hit belongs to the wreckage now. */
  private after() {
    for (const c of this.freed.splice(0)) {
      const i = this.near.indexOf(c), T = this.city?.traffic;
      if (i >= 0) {
        this.near.splice(i, 1);
        const f = c.from!;
        this.slot.data = f.data; this.slot.i = f.i; this.slot.lane = f.lane; this.slot.id = f.id;
        this.slot.run = f.lane === -2 ? (f.data.array as Float32Array)[f.i + 3]! + (this.time % 3600) / (f.data.array as Float32Array)[f.i + 7]! : 0;
        T!.pull(this.slot);
        this.cars.push(c);
      }
      c.is = 'loose'; c.lane = null; c.age = 0; c.body.wake();
    }
    const C = this.city;
    for (const b of this.broke.splice(0)) {
      const { t } = b, g = C?.knock(t.id, t.o, t.f), big = t.f.k === 'tree' || t.f.k === 'bush';
      if (!g || !C) continue;
      const f = t.f, h = Math.max(0.3, f.k === 'tree' ? 5.5 : f.t), thin = f.k === 'tree' ? 0.35 : 0, mass = f.k === 'tree' ? 420 : f.k === 'lamp' ? 130 : 26 + f.hx * f.hz * h * 60;
      const a = v0.set(...t.o.eu).multiplyScalar(Math.cos(f.a)).addScaledVector(v1.set(...t.o.ev), Math.sin(f.a)), X = this.patch.dir(a, new THREE.Vector3()).setY(0).normalize(), Z = new THREE.Vector3(-X.z, 0, X.x);
      const body = new Body(Math.max(f.hx, thin, 0.1), h / 2, Math.max(f.hz, thin, 0.1), Math.min(mass, 420));
      this.at(t, v2); body.place(v2.x, v2.y + h / 2, v2.z);
      m0.makeBasis(X, v1.set(0, 1, 0), Z); q0.setFromRotationMatrix(m0); body.turn(q0.x, q0.y, q0.z, q0.w);
      body.ghost = true; body.grip = 0.45; body.bounce = 0.3;
      // It goes the way the car was going, and what is tall comes over backwards.
      const v = Math.hypot(b.vx, b.vz), low = Math.min(b.y, body.y);
      body.push(b.vx * body.mass * 0.55, (1 + v * 0.07) * body.mass, b.vz * body.mass * 0.55, body.x, body.y - (h > 2 ? Math.min(h * 0.16, body.y - low) : (body.y - low) * 0.6), body.z);
      body.wy += (Math.random() - 0.5) * 3;
      const group = new THREE.Group(); group.add(g); group.userData.free = () => { group.removeFromParent(); (g.userData.free as () => void)(); };
      g.position.y = -h / 2;
      this.planet!.group.add(group); this.sim.add(body);
      this.bits.push({ body, group, thing: t, h, age: 0 });
      if (this.bits.length > BITS) this.sweep(0);
      if (f.k === 'hydrant') { this.spouts.push({ x: v2.x, y: v2.y, z: v2.z, t: 22 }); if (this.spouts.length > 3) this.spouts.shift(); }
      if (f.k === 'lamp' || f.k === 'signal' || f.k === 'charger') { this.fx?.burst(Puff.Spark, 16, v2.x, v2.y + Math.min(h, 7) * 0.9, v2.z, b.vx * 0.2, 1.5, b.vz * 0.2, 4); this.fx?.burst(Puff.Glass, 10, v2.x, v2.y + Math.min(h, 7) * 0.9, v2.z, b.vx * 0.3, 1, b.vz * 0.3, 2); }
      if (big || f.k === 'planter' || f.k === 'urn') this.fx?.burst(Puff.Leaf, big ? 26 : 12, v2.x, v2.y + (f.k === 'tree' ? 4 : 0.6), v2.z, b.vx * 0.3, 2.5, b.vz * 0.3, big ? 5 : 3);
      this.kerb?.forget(t);
    }
  }
  private at(t: Thing, out: THREE.Vector3) { this.kerb!.where(t, out); return out; }

  // ---- People

  private crowd(mine: Car | null, s: Scene) {
    for (const c of [...this.cars, ...this.near]) {
      const b = c.body, v = Math.hypot(b.vx, b.vz), low = b.y + b.lo;
      if (!b.awake && v < 0.1 && this.turn % 3) continue;
      const ux = v > 0.1 ? b.vx / v : 0, uz = v > 0.1 ? b.vz / v : 0;
      for (let i = 0; i < this.folkN; i++) {
        const a = this.folk[i]!, dx = a.x - b.x, dz = a.z - b.z, along = dx * ux + dz * uz;
        if (dx * dx + dz * dz > (6 + v * 1.3) ** 2 || low > a.y + 1.7 || b.y + b.hi < a.y) continue;
        const f = a.f, free = this.falls.free(f);
        if (v > 3.2) {
          const lat = dx * uz - dz * ux, soon = (along - b.hz) / v, sharp = 0.38 + ((f.seed >>> 5) % 97) / 97 * 0.75;
          if (inside(b, a.x, a.z, 0.26 * f.scale, way)) {
            if (!free && f.hit!.stage !== 'leap') { this.run(f, b); continue; }
            // Up and over. Speed is worth less to somebody who bounces.
            const k = Math.min(v, 15 + v * 0.16);
            this.falls.throw(f, ux * k * 0.8 + way.nx * 2.2, 2.4 + k * 0.17, uz * k * 0.8 + way.nz * 2.2, 3 + k * 0.2);
            b.vx *= 0.94; b.vz *= 0.94;
            s.audio?.crash(clamp(v / 40, 0.15, 0.8), 1, true);
            if (c === mine) { this.kick = Math.min(1.2, this.kick + 0.25); this.onDamage('person'); }
          } else if (free && soon > -0.05 && soon < sharp && Math.abs(lat) < b.hx + 0.95) {
            const q = lat || (f.seed & 1 ? 1 : -1), side = Math.sign(q);
            // `lat` is how far to the right of the way it is going; that is the way to go on.
            this.falls.leap(f, side * uz, -side * ux, 2.6 - Math.abs(lat) * 0.55);
          }
        } else if (free && inside(b, a.x, a.z, 0.3 * f.scale, way)) this.falls.nudge(f, way.nx * way.d, way.nz * way.d); else if (!free && v > 0.4) this.run(f, b);
      }
    }
    // Nor does a tram stop for anybody.
    for (let k = 0; k < this.running; k++) {
      const b = this.trains[k]!, v = Math.hypot(b.vx, b.vz); if (v < 2.5) continue;
      for (let i = 0; i < this.folkN; i++) {
        const a = this.folk[i]!; if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 > 90 || b.y + b.lo > a.y + 1.7 || b.y + b.hi < a.y || !inside(b, a.x, a.z, 0.26 * a.f.scale, way) || (!this.falls.free(a.f) && a.f.hit!.stage !== 'leap')) continue;
        aside(b, a.x, a.z, v * 0.45, 2.4 + v * 0.17); this.falls.throw(a.f, v1.x, v1.y, v1.z, 3 + v * 0.2); s.audio?.crash(clamp(v / 40, 0.15, 0.8), 1, true);
      }
    }
  }
  /** Over somebody who is down already, or along with them. */
  private run(f: Folk, b: Body) { if (this.elbows.shunt(f, b.vx, b.vz, (x, z, r, out) => inside(b, x, z, r, out), b.y + b.lo, b.y + b.hi)) { const v = Math.hypot(b.vx, b.vz); if (v > 5) { b.vx *= 0.99; b.vz *= 0.99; } } }
  /** The player shoulders through, and is shouldered. */
  private jostle(dt: number, s: Scene) {
    if (s.feet) {
      const feet = this.patch.to(s.feet, v0), back = v1;
      if (this.elbows.walk(dt, feet, this.folk as readonly Near[], this.folkN, back) && back.lengthSq() > 1e-8) { const l = s.feet.length(); s.feet.add(this.patch.way(back, back)).setLength(l); }
    } else this.elbows.reset();
    this.elbows.mix(this.folk as readonly Near[], this.folkN);
  }
  /** The player on foot, and what is coming. */
  private walkers(dt: number, s: Scene) {
    this.knocked -= dt;
    if (!s.feet || this.knocked > 0) return;
    const p = this.patch.to(s.feet, v0), x = p.x, y = p.y, z = p.z;
    for (const b of this.sim.bodies) {
      if ((!carOf(b) && b.ref !== 'train') || !b.awake || b.y + b.lo > y + 1.7 || b.y + b.hi < y + 0.2 || !inside(b, x, z, 0.42, way)) continue;
      const v = b.vx * way.nx + b.vz * way.nz, all = Math.hypot(b.vx, b.vz);
      if (v < 1.6 && all < 5) continue;
      const k = Math.min(16, all), c = carOf(b);
      this.knocked = 1.1;
      if (c) v1.set(b.vx / (all || 1) * k * 0.8 + way.nx * 2.5, 1.5 + k * 0.22, b.vz / (all || 1) * k * 0.8 + way.nz * 2.5); else aside(b, x, z, k * 0.45, 1.5 + k * 0.22);
      this.onKnock(this.patch.way(v1, v1), saturate(all / 16));
      s.audio?.crash(clamp(all / 34, 0.12, 0.7), 1, true);
      if (c?.lane) { c.lane.v *= 0.3; }
      return;
    }
  }
  /** Keeps somebody on foot out of cars and pillars. Planet axes. */
  collide(p: THREE.Vector3, r: number) {
    if (!this.on || this.patch.o.distanceToSquared(p) > 400 * 400) return;
    const q = this.patch.to(p, v0), x0 = q.x, z0 = q.z, y = q.y;
    let x = x0, z = z0;
    for (const b of this.sim.bodies) {
      // Carriages have an inside, and see to themselves: towns/transit.ts.
      if (!carOf(b)) continue;
      if ((b.x - x) ** 2 + (b.z - z) ** 2 > (b.r + r) ** 2 || b.y + b.hi - 0.15 < y || b.y + b.lo > y + 1.7) continue;
      if (inside(b, x, z, r, way)) { x += way.nx * way.d; z += way.nz * way.d; }
    }
    // Nor are steps a wall to somebody on foot.
    for (let i = 0; i < this.lent; i++) {
      const s = this.extra[i]!; if (this.wheels.has(s)) continue;
      if (s.y1 < y + 0.5 || s.y0 > y + 1.8 || (s.x - x) ** 2 + (s.z - z) ** 2 > (s.r + r) ** 2) continue;
      box.x = s.x; box.z = s.z; box.n = 4; box.hull.set(s.pts);
      if (inside(box, x, z, r, way)) { x += way.nx * way.d; z += way.nz * way.d; }
    }
    if (x === x0 && z === z0) return;
    const l = p.length(); this.patch.way(v0.set(x - x0, 0, z - z0), v0); p.add(v0).setLength(l);
  }

  // ---- Afterwards

  private wear(dt: number, here: THREE.Vector3, mine: Car | null, s: Scene) {
    let wrecks = 0;
    for (const c of this.cars) if (c.is === 'loose') wrecks++;
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i]!, b = c.body, d = Math.hypot(b.x - here.x, b.z - here.z);
      if (c.is === 'live') continue;
      if (c.is === 'mine') c.lent = false;
      if (c.lent && d > 90) { this.drop(c); continue; }
      if (c.is === 'left' && c.hp > 0 && b.awake) this.hover(c, dt);
      if (c.fuse > 0 && c.fuse < 1e8) { c.fuse -= dt; if (c.fuse <= 0) this.blast(c, here, mine, s); }
      c.age = b.awake ? 0 : c.age + dt;
      // Smoke first, then flames, and long after the bang a thin black line for people to point at.
      if (d < 220 && this.fx) {
        const m = b.m, nose = (k: number, h: number) => v0.set(b.x + m[2]! * k + m[1]! * h, b.y + m[5]! * k + m[4]! * h, b.z + m[8]! * k + m[7]! * h);
        const smoke = c.blown ? 5 * Math.exp(-c.age * 0.04) : c.fuse > 0 ? 9 : c.hp < 45 ? (45 - c.hp) / 9 : 0;
        if (Math.random() < smoke * dt) { nose(c.blown ? 0 : 1.7, 0.4); this.fx.put(Puff.Smoke, v0.x, v0.y, v0.z, b.vx * 0.35, 1.4 + Math.random(), b.vz * 0.35, c.blown || c.fuse ? 1.3 : 0.7); }
        if ((c.fuse > 0 || (c.blown && c.age < 14)) && Math.random() < 22 * dt) { nose((c.blown ? 2 * Math.random() - 1 : 1.2 + Math.random() * 0.9) * 1.1, 0.35); this.fx.put(Puff.Fire, v0.x + (Math.random() - 0.5), v0.y, v0.z + (Math.random() - 0.5), b.vx * 0.6, 1.6, b.vz * 0.6, c.blown ? 0.6 : 0.55); }
      }
      if (c.is !== 'loose') continue;
      if (d > 280 || (c.age > 40 && d > 75) || (wrecks > WRECKS && d > 40 && c.age > 3)) { this.drop(c); wrecks--; }
    }
  }
  /** Left standing, a car keeps itself off the ground and finds its level. */
  private hover(c: Car, dt: number) {
    const b = c.body, f = this.floor(b.x, b.y, b.z) + 0.05 + hullOf(c.seed).mid * c.size, h = b.y;
    if (!b.upright) return;
    b.y = h > f ? Math.max(f, h - dt * clamp((h - f) * 0.9, 0.6, 14)) : Math.min(f, h + dt * 4); b.vy = 0;
    const k = Math.exp(-dt * 2.2); b.vx *= k; b.vz *= k; b.wy *= k; c.bank *= Math.exp(-dt * 3); c.nose *= Math.exp(-dt * 3);
    if (Math.abs(b.y - f) < 0.01 && Math.hypot(b.vx, b.vz) < 0.05 && Math.abs(b.wy) < 0.02) { b.awake = false; b.vx = b.vz = b.wy = 0; }
  }
  private blast(c: Car, here: THREE.Vector3, mine: Car | null, s: Scene) {
    const b = c.body, x = b.x, y = b.y, z = b.z, d0 = Math.hypot(x - here.x, z - here.z);
    c.fuse = 0; c.blown = true; c.hp = 0; c.dents.burnt = 1; c.dents.front = Math.max(0.8, c.dents.front);
    b.push(0, b.mass * 5, 0, x + (Math.random() - 0.5), y, z + (Math.random() - 0.5) * 2); b.wake();
    this.fx?.burst(Puff.Fire, 34, x, y + 0.3, z, 0, 4, 0, 9, 1.7); this.fx?.burst(Puff.Smoke, 16, x, y + 0.6, z, 0, 3.5, 0, 4, 1.7, 1.3); this.fx?.burst(Puff.Spark, 40, x, y, z, 0, 7, 0, 15); this.fx?.burst(Puff.Glass, 20, x, y + 0.4, z, 0, 5, 0, 9);
    s.audio?.boom(26, saturate(1.1 - d0 / 260)); if (d0 < 60) s.audio?.glass(1 - d0 / 60);
    this.kick = Math.max(this.kick, 1.5 * saturate(1 - d0 / 45));
    for (const o of this.sim.bodies) {
      if (o === b || o.kin || !o.im || o.ghost) continue;
      const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz);
      if (d > 9) continue;
      const v = (1 - d / 9) * 9, l = d || 1, q = carOf(o);
      o.push((dx / l) * v * o.mass, v * 0.55 * o.mass, (dz / l) * v * o.mass, o.x, o.y - 0.3, o.z); o.wake();
      if (q && q !== c) { this.hurt(q, v * 1.6 + 3, -dx / l, 0, -dz / l); }
    }
    for (let i = 0; i < this.folkN; i++) {
      const a = this.folk[i]!, dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz) || 1;
      if (d > 16 || Math.abs(a.y - y) > 5 || !this.falls.free(a.f)) continue;
      if (d < 5.5) this.falls.throw(a.f, (dx / d) * (11 - d), 5, (dz / d) * (11 - d), 5); else this.falls.leap(a.f, dx, dz, 2.5);
    }
    if (c === mine) {
      this.patch.way(v0.set(b.m[0]! * 5 + b.vx * 0.3, 8.5, b.m[6]! * 5 + b.vz * 0.3), v0);
      this.onThrown(v0.clone());
    } else if (s.feet) {
      const p = this.patch.to(s.feet, v0), dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 1;
      if (d < 8 && Math.abs(p.y - y) < 5) { const v = (1 - d / 8) * 11 + 3; this.onKnock(this.patch.way(v1.set((dx / d) * v, v * 0.5, (dz / d) * v), v1), saturate(v / 13)); this.knocked = 1; }
    }
  }

  /** The first car along a line on the patch. */
  aim(from: THREE.Vector3, dir: THREE.Vector3, max: number): { d: number; c: Car } | null {
    let best = max, got: Car | null = null;
    // Nearly every car in town is only a picture. One about to be shot at had better be more than that.
    const T = this.city?.traffic, far = Math.min(max, 130), mid = v2.copy(dir).multiplyScalar(far / 2).add(from).clone();
    if (T && far > 0.01) {
      const met: Slot[] = [];
      T.each(this.patch.out(mid.clone(), mid.clone()), far / 2 + 4, this.time, 3, (q) => {
        if (q.size < 0.1 || (q.kind !== Kind.Parked && q.kind !== Kind.Street)) return;
        const p = this.patch.to(q.pos, v0).sub(from), k = clamp(p.dot(dir), 0, far);
        if (p.addScaledVector(dir, -k).lengthSq() < 3.2 * 3.2 && !this.near.some((n) => n.from!.data === q.data && n.from!.i === q.i && n.from!.id === q.id)) met.push({ ...q, pos: q.pos.clone(), fwd: q.fwd.clone(), up: q.up.clone() });
      });
      for (const q of met.slice(0, 6)) {
        const c = this.adopt(q, q.lane >= 0 ? 'live' : 'left');
        if (q.lane >= 0) { c.lane = { data: q.data, i: q.i, base: q.base, lane: q.lane, id: q.id, trip: q.trip, n: q.n, run: q.run, v: q.speed, stuck: 0, honk: 0.3 + Math.random() }; c.body.kin = true; } else c.lent = true;
      }
    }
    for (const c of this.near.length ? [...this.cars, ...this.near] : this.cars) {
      const b = c.body, m = b.m, x = from.x - b.x, y = from.y - b.y, z = from.z - b.z;
      if (c.is === 'mine') continue;
      let t0 = 0, t1 = best;
      for (let k = 0; k < 3 && t0 <= t1; k++) {
        const p = m[k]! * x + m[k + 3]! * y + m[k + 6]! * z, v = m[k]! * dir.x + m[k + 3]! * dir.y + m[k + 6]! * dir.z, h = k ? (k === 1 ? b.hy : b.hz) : b.hx;
        if (Math.abs(v) < 1e-6) { if (Math.abs(p) > h) t1 = -1; continue; }
        const a = (-h - p) / v, e = (h - p) / v; t0 = Math.max(t0, Math.min(a, e)); t1 = Math.min(t1, Math.max(a, e));
      }
      if (t0 <= t1 && t0 < best) { best = t0; got = c; }
    }
    return got && { d: best, c: got };
  }
  /** Something other than a road accident. `dv` is what it would do to a person, metres a second; `damage` as people count it. */
  shot(c: Car, at: THREE.Vector3, dv: THREE.Vector3, damage: number) {
    const b = c.body, held = c.is === 'law', k = (held ? 0.03 : 0.11) * b.mass, l = dv.length() || 1;
    c.lent = false; c.onHurt?.(damage, 'shot');
    if (c.is === 'near') { if (!this.freed.includes(c)) this.freed.push(c); }
    else if (c.is === 'live' || c.is === 'left') { c.is = 'loose'; c.lane = null; c.age = 0; }
    b.kin = false; b.upright = held; b.push(dv.x * k, dv.y * k, dv.z * k, at.x, at.y, at.z); b.wake();
    if (damage > 0.5) {
      this.hurt(c, 1.5 + damage * 0.09, -dv.x / l, 0, -dv.z / l); c.hp -= damage * 0.42;
      this.fx?.burst(Puff.Spark, Math.min(14, 3 + Math.round(damage / 8)), at.x, at.y, at.z, 0, 2, 0, 4);
      if (c.hp <= 0 && !c.blown && (!c.fuse || c.fuse > 1e8)) { this.doom(c); c.fuse = 0.5 + Math.random() * 1.5; }
    }
  }

  /** A bullet or a burst of them into somebody's car; `n` the way it was going, planet axes. */
  wound(c: Car, damage: number, n: THREE.Vector3) {
    const d = this.patch.dir(n, v0), b = c.body;
    c.hp -= damage; if (c.is === 'mine') this.kick = Math.min(1.6, this.kick + 0.1);
    this.fx?.burst(Puff.Spark, 6, b.x - d.x * 1.4, b.y + 0.2, b.z - d.z * 1.4, 0, 2, 0, 4);
    if (c.hp <= 0 && !c.fuse && !c.blown) this.doom(c);
  }
  /** Something large has come down on the street. Bodywork and people are thrown about; planet axes, metres, metres a second. */
  shock(at: THREE.Vector3, reach: number, hard: number) {
    const p = this.patch.to(at, v0), x = p.x, y = p.y, z = p.z;
    for (const o of this.sim.bodies) {
      const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz) || 1, v = (1 - d / reach) * hard, q = carOf(o);
      if (v <= 0 || o.kin || !o.im || o.ghost || Math.abs(o.y - y) > reach) continue;
      o.push((dx / d) * v * o.mass, v * 0.5 * o.mass, (dz / d) * v * o.mass, o.x, o.y - 0.3, o.z); o.wake();
      if (q) this.hurt(q, v * 1.4 + 2, -dx / d, 0, -dz / d);
    }
    for (let i = 0; i < this.folkN; i++) {
      const a = this.folk[i]!, dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz) || 1;
      if (d > reach * 1.8 || Math.abs(a.y - y) > 8 || !this.falls.free(a.f)) continue;
      if (d < reach * 0.6) this.falls.throw(a.f, (dx / d) * (11 - d), 5, (dz / d) * (11 - d), 5); else this.falls.leap(a.f, dx, dz, 2.5);
    }
    if (this.s.feet) { const f = this.patch.to(this.s.feet, v0), dx = f.x - x, dz = f.z - z, d = Math.hypot(dx, dz) || 1, v = (1 - d / reach) * hard; if (v > 0 && Math.abs(f.y - y) < 6) { this.knocked = 1; this.onKnock(this.patch.way(v1.set((dx / d) * v, v * 0.5, (dz / d) * v), v1), saturate(v / 13)); } }
    this.kick = Math.max(this.kick, 1.2 * saturate(1 - (this.s.feet ? 0 : 0.2)));
  }

  /** Bits of street, and water where a hydrant was. */
  private litter(dt: number, here: THREE.Vector3) {
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const q = this.bits[i]!, b = q.body, g = q.group;
      q.age += dt;
      if (q.age > 0.5) b.ghost = false;
      const d = Math.hypot(b.x - here.x, b.z - here.z);
      if ((q.age > 45 && d > 60) || d > 250) { this.sweep(i); continue; }
      if (!b.awake && q.age > 1 && g.userData.still) continue;
      g.userData.still = !b.awake;
      this.patch.out(v0.set(b.x, b.y, b.z), g.position); g.quaternion.set(b.qx, b.qy, b.qz, b.qw).premultiply(this.patch.inv);
    }
    for (let i = this.spouts.length - 1; i >= 0; i--) {
      const w = this.spouts[i]!;
      if ((w.t -= dt) < 0) { this.spouts.splice(i, 1); continue; }
      if (this.fx && Math.hypot(w.x - here.x, w.z - here.z) < 120) for (let n = dt * 60 * Math.min(1, w.t / 4) + Math.random(); n > 1; n--) this.fx.put(Puff.Water, w.x, w.y + 0.2, w.z, (Math.random() - 0.5) * 1.5, 7.5 + Math.random() * 2.5, (Math.random() - 0.5) * 1.5);
    }
  }
  private sweep(i: number) { const [q] = this.bits.splice(i, 1); if (!q) return; this.sim.remove(q.body); (q.group.userData.free as () => void)(); }

  // ---- To look at

  private show() {
    const F = this.fleet;
    if (!F) return;
    let n = 0;
    for (const c of this.cars) {
      if (n >= ROOM) break;
      if (c.own) continue;
      const b = c.body, m = b.m, k = hullOf(c.seed).mid * c.size, side = v1.set(m[0]!, m[3]!, m[6]!), u = v2.set(m[1]!, m[4]!, m[7]!), f = v3.set(m[2]!, m[5]!, m[8]!);
      const x = b.x - u.x * k, y = b.y - u.y * k, z = b.z - u.z * k;
      if (c.bank || c.nose) { q0.setFromAxisAngle(side, -c.nose); u.applyQuaternion(q0); f.applyQuaternion(q0); q0.setFromAxisAngle(f, c.bank); u.applyQuaternion(q0); }
      const bent = c.dents.front + c.dents.rear + c.dents.left + c.dents.right + c.dents.burnt > 0;
      F.put(n++, x, y, z, f.x, f.y, f.z, u.x, u.y, u.z, c.seed, c.size, c.on, bent ? c.dents : null, c.coat ?? 0);
    }
    F.show(n);
  }
}
const box = new Body(1, 1, 1, 1);
/** Off the rails, to whichever side is nearer: it is not slowing down, and in front of it is no place to land. Into `v1`. */
const aside = (b: Body, x: number, z: number, on: number, up: number) => { const m = b.m, e = (x - b.x) * m[0]! + (z - b.z) * m[6]! < 0 ? -6.5 : 6.5, l = Math.hypot(b.vx, b.vz) || 1; return v1.set((b.vx / l) * on + m[0]! * e, up, (b.vz / l) * on + m[6]! * e); };
const damped = (v: number, to: number, rate: number, dt: number) => v + (to - v) * damp(rate, dt);
const carOf = (b: Body): Car | null => (b.ref && typeof b.ref === 'object' && 'planet' in b.ref ? (b.ref as Car) : null);
