import * as THREE from 'three';
import { clamp, saturate, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import type { City } from '../../render/city';
import { SlowWork } from '../../render/life-mesh';
import type { PlanetBody } from '../../render/planet';
import { PoliceFleet, type Lamps } from '../../render/police';
import { PoliceFx } from '../../render/police-fx';
import { Streets, faceOf } from '../../universe/citymap';
import { roadHalf, type Block } from '../../universe/citylayout';
import type { Ctx, Layer, Sight } from '../field';
import { GroundFooting } from '../footing';
import type { Quarry } from '../munitions';
import type { Car } from '../pileup';
import { Sirens, type Wail } from '../siren';
import { inBlock } from './beats';
import { precinctPlan } from '../../universe/civic/precinct';
import { Interceptors } from './interceptors';
import { Flyers } from './police-drones';
import { Cop, Hunt, type Part } from './pursuit-drive';
import { cornerDir } from './pursuit-path';
import { Roadblock } from './roadblock';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3();
/** Cars after the player at once, by how much the town minds; and seconds before another takes the place of one that is lost. */
const MANY = [0, 1, 2, 3, 4, 4] as const, AGAIN = [0, 16, 14, 11, 9, 7] as const;
/** What one of theirs can take. They are not built like the player drives. */
const HP = 62;
const PARTS: readonly Part[] = ['tail', 'left', 'front', 'right'];
const at2 = { x: 0, y: 0 };

/** The law's vehicles: cars that patrol, chase and block the road, drones, a gunship, and ships if it comes to that. How much they mind is law.ts; who gets out of the cars is watch.ts. */
export class Cruisers implements Layer {
  /** `n` officers get out of a car at `at`, facing `face` (planet axes). Returns how many did; the rest stay in it. Whoever draws officers sets this. */
  static onOfficers: (at: V3, face: V3, n: number) => number = (_at, _face, n) => n;
  /** How many are on their way in cars, and near enough to count on. */
  static coming: () => number = () => 0;
  /** A car at `at` is about to leave with room for `n`. Returns how many got back in; a car nobody gets into is left where it is. Less than 0: they are on their way. */
  static onAboard: (at: V3, n: number) => number = (_at, n) => n;

  private h: Hunt | null = null;
  private fleet: PoliceFleet | null = null; private fx: PoliceFx | null = null; private sirens: Sirens | null = null;
  private work = new SlowWork();
  readonly cops: Cop[] = [];
  private flyers: Flyers | null = null; private block: Roadblock | null = null; private ships = new Interceptors();
  private idle: Car[] = [];
  /** The one the player took, and whether they have its siren on. */
  private taken: Car | null = null; private wail = false;
  private wait = 3; private round = 6; private beat: Cop | null = null; private roll = 0; private still = 0;
  private near = false; private asked = 0; private parkT = 0;
  private rng: Rng;
  private list: Wail[] = []; private pool: Wail[] = [];
  private was = V(); private wasAs = ''; private wasOn = false; private heard = -1;
  private footing: GroundFooting | null = null;

  constructor(private body: PlanetBody, private c: Ctx) { this.rng = new Rng(body.def.seed ^ 0x90a1); Cruisers.coming = this.coming; }
  private coming = () => { let n = 0; for (const k of this.cops) if (k.doing === 'hunt' && k.crew > 0 && k.age < 26 && this.h && k.pos.distanceTo(this.h.pos) < 230) n += k.crew; return n; };
  /** Cars after somebody at once, in a town like this one. */
  private many(l: number) { return (this.c.law.ways?.cars ?? MANY)[l] ?? 0; }

  get quarry(): Quarry | undefined { return this.flyers ?? undefined; }

  // ---- Coming and going

  private open(city: City) {
    const w = this.c.world;
    this.fleet = new PoliceFleet(this.body, city.kit, city.faction); this.body.group.add(this.fleet.group);
    this.fx = new PoliceFx(w, this.body); this.sirens = new Sirens(this.c.audio, city.faction.style);
    this.work.add(this.fleet.make());
    this.h = new Hunt(this.c, city, new Streets(city.layout), this.fleet, this.fx);
    this.flyers = new Flyers(this.h, this.body, w); this.block = new Roadblock(this.h);
    this.footing = new GroundFooting(this.body, () => city.layout);
  }
  private shut() {
    if (!this.h) return;
    const P = this.c.cars.pile;
    for (const k of [...P.cars]) if (k.own && k.is !== 'mine') { const i = this.c.cars.left.indexOf(k); if (i >= 0) this.c.cars.left.splice(i, 1); P.drop(k); }
    this.cops.length = this.idle.length = 0; this.beat = this.taken = null; this.wail = false; P.sirens.length = 0;
    this.block!.clear(); this.flyers!.dispose(); this.sirens!.hush(); this.fleet!.dispose(); this.fx!.dispose(); this.work.clear();
    this.yard = { key: -1, bays: [] }; this.yardOf = -1; this.home = { key: -1, at: null, block: null };
    this.h = this.fleet = this.fx = this.sirens = this.flyers = this.block = this.footing = null; this.near = false;
  }
  dispose() { if (Cruisers.coming === this.coming) Cruisers.coming = () => 0; this.shut(); this.ships.clear(this.c); }

  /** Whoever is on their way somewhere: the same few answers for everybody, once a frame. */
  private look(dt: number, h: Hunt) {
    const c = this.c, car = c.cars.at, L = c.law, as = car ? 'car' : c.feet && !c.room ? 'foot' : 'ship';
    h.dt = dt; h.time = c.time; h.level = clamp(Math.round(L.level), 0, 5); h.on = h.level > 0 && L.state !== 'calm'; h.as = as;
    h.pos.copy(car ? car.pos : c.feet ?? c.near);
    if (as !== this.wasAs || h.pos.distanceToSquared(this.was) > 900 || dt <= 0) h.vel.set(0, 0, 0);
    else if (car) c.cars.pile.patch.way(v0.set(car.body.vx, car.body.vy, car.body.vz), h.vel);
    else h.vel.lerp(v0.copy(h.pos).sub(this.was).divideScalar(dt), Math.min(1, dt * 8));
    // Out of sight and into another car is the oldest trick there is. It still works.
    L.other = !!car && L.state === 'search' && L.ride !== car;
    this.wasAs = as; this.was.copy(h.pos); h.speed = h.vel.length();
    h.alt = as === 'ship' ? h.pos.length() - this.body.def.radius - h.land(h.pos) : (() => { const P = c.cars.pile, p = P.patch.to(h.pos, v0); return p.y - P.floor(p.x, p.y, p.z); })();
    this.body.toLocal(c.cam, h.cam); h.look.copy(c.look).applyQuaternion(q0.copy(this.body.quat).invert());
    h.sure = false; h.age += dt;
    if (h.on && !this.wasOn) { h.known.copy(L.seen?.at ?? h.pos); h.heading.set(0, 0, 0); h.age = L.seen ? Math.max(0, c.time - L.seen.time) : 0; this.wait = Math.min(this.wait, 1); }
    this.wasOn = h.on;
    // Somebody else has seen them: an officer, or a shopkeeper with a telephone.
    if (L.seen && L.seen.time > this.heard) { this.heard = L.seen.time; const old = Math.max(0, c.time - L.seen.time); if (old < h.age - 0.4) { h.known.copy(L.seen.at); h.heading.set(0, 0, 0); h.age = old; } }
  }

  // ---- Where they come from

  /** A place on somebody's side of a street, that far from the player, or null. */
  private spot(h: Hunt, from: V3, lo: number, hi: number, unseen: boolean): { pos: V3; fwd: V3 } | null {
    const { L } = h, N = L.N, r = this.rng, face = faceOf(N, from.x, from.y, from.z, at2), m = (L.R * Math.PI) / 2 / N, axis = r.chance(0.5) ? 1 : 0, u = axis ? at2.x : at2.y, v = axis ? at2.y : at2.x;
    const line = Math.round(v) + r.int(-1, 1), go = r.range(lo, hi) / m, s = r.chance(0.5) ? 1 : -1, a = u + s * go, at = Math.floor(a), t = a - at;
    if (line < 0 || line > N || a < 0 || a >= N || t < 0.16 || t > 0.84 || !h.streets.road(face, axis, line, at)) return null;
    const g = (d: number) => { const q = cornerDir(N, face, axis ? a + d : line, axis ? line : a + d); return V().set(q[0], q[1], q[2]).multiplyScalar(L.R); };
    const p = g(0), f = g(-s * 0.05).sub(p), n = p.clone().normalize(), half = roadHalf(line); f.addScaledVector(n, -f.dot(n)).normalize();
    p.addScaledVector(V().copy(f).cross(n), half > 8 ? 5 : 1.9);
    p.setLength(L.R + this.body.heightAt(n) + 0.1);
    const d = p.distanceTo(from);
    // Nobody ever caught a car by starting behind it.
    if (unseen && h.as === 'car' && h.speed > 14 && v0.copy(p).sub(from).dot(h.vel) < -0.1 * d * h.speed) return null;
    if (d < lo * 0.8 || (unseen && !h.hidden(p))) return null;
    let free = true;
    h.city.traffic?.each(p, 9, h.time, 3, (q) => { if (q.size > 0.1) free = false; });
    for (const k of h.pile.cars) if (k.pos.distanceToSquared(p) < 100) free = false;
    return free ? { pos: p, fwd: f } : null;
  }
  /** Another one, somewhere nobody is looking. */
  private call(h: Hunt, lo: number, hi: number): Cop | null {
    // They come to where they were told to look. Nobody can tell them any better than that.
    const lost = h.on && h.age > (h.as === 'car' ? 8 : 3);
    for (let i = 0; i < 3; i++) { const s = this.spot(h, lost ? h.known : h.pos, lo, hi, true); if (s && (!lost || s.pos.distanceTo(h.pos) > lo * 0.8)) return this.put(h, s.pos, s.fwd); }
    return null;
  }
  put(h: Hunt, pos: V3, fwd: V3): Cop {
    const P = h.pile, k = P.make(this.body, pos, fwd, 1 + this.rng.range(0.001, 0.999), 1, 'law'); P.add(k);
    return this.man(h, k);
  }
  /** Somebody gets in and starts it. */
  private man(h: Hunt, k: Car): Cop {
    const cop = new Cop(k); k.is = 'law';
    k.own = true; k.hp = HP; k.on = 1; k.body.bounce = 0.25; k.body.grip = 0.35;
    let mine = -9, told = -9;
    k.onHurt = (dv, by) => {
      const now = this.c.time;
      if (by) mine = now;
      // What nobody sees them drive into does them no harm to speak of, or half of them would never arrive.
      if (!by && k.is === 'law' && k.pos.distanceToSquared(h.pos) > 75 * 75) { k.hp = Math.max(k.hp, 45); if (dv < 24) { cop.stun = Math.min(0.5, cop.stun + dv * 0.03); return; } }
      if (by !== 'shot') { cop.stun = Math.min(1, cop.stun + dv * 0.07); if (dv > 16 && k.is === 'law') { k.body.upright = false; k.is = 'loose'; k.age = 0; } }
      if (by === 'shot' && now - told > 3) { told = now; this.c.law.report('officer', k.pos.clone(), 1); }
      if (k.hp <= 0 && now - mine < 4) { mine = -9; this.c.law.report('wreckage', k.pos.clone(), 1); }
    };
    k.body.upright = true; k.body.wake();
    return cop;
  }
  private lose(cop: Cop, drop: boolean) {
    const i = this.cops.indexOf(cop);
    if (i >= 0) this.cops.splice(i, 1);
    if (this.beat === cop) this.beat = null;
    if (drop) this.c.cars.pile.drop(cop.car);
  }

  // ---- Every frame

  update(dt: number, c: Ctx) {
    const city = c.city;
    if (!city) { this.shut(); return; }
    if (this.h && this.h.city !== city) this.shut();
    if ((this.asked -= dt) <= 0) {
      this.asked = 1;
      const p = c.near, L = city.layout, face = faceOf(L.N, p.x, p.y, p.z, at2);
      if (!this.h) { const S = new Streets(L); this.near = !!S.snap(face, at2.x, at2.y); } else this.near = !!this.h.streets.snap(face, at2.x, at2.y);
      if (p.length() - L.R > 9000) this.near = false;
    }
    if (!this.near) { if (this.h) this.shut(); return; }
    if (!this.h) this.open(city);
    const h = this.h!, P = c.cars.pile;
    this.work.run(1.5);
    if (!this.fleet!.ready) return;
    if (c.room) { this.sirens!.hush(); return; }
    this.look(dt, h);
    // From the ship nobody runs the street any more, but whoever is standing on it still has to be somewhere.
    if (h.as === 'ship' && (this.cops.length || this.idle.length) && h.alt < 1500) c.cars.update(dt, c.time, null, this.footing!, city, c.near);
    this.steal();
    if (h.as !== 'ship' && P.patch.o.lengthSq() < 1e20) { this.recruit(dt, h); this.rounds(dt, h); this.parked(dt, h); }
    this.command(dt, h);
    this.block!.update(this.cops, this.many(h.level), (pos, fwd) => this.put(h, pos, fwd));
    this.flyers!.update();
    if (h.as === 'ship') this.ships.update(dt, h); else this.ships.calm(c, h.on);
    this.draw(dt, h);
  }

  private recruit(dt: number, h: Hunt) {
    this.wait -= dt;
    if (!h.on || h.alt > 220 || h.age > 40) return;
    let n = 0; for (const k of this.cops) if (k.doing === 'hunt' || k.doing === 'halt') n++;
    if (n >= this.many(h.level) || this.wait > 0) return;
    // Whoever was only passing is first on the scene.
    if (this.beat && this.beat.pos.distanceTo(h.pos) < 320) { this.beat.set('hunt'); this.beat = null; this.wait = 1.5; return; }
    const k = this.turnout(h) ?? this.call(h, h.as === 'car' ? 95 : 85, h.as === 'car' ? 190 : 170);
    if (!k) { this.wait = 0.12; return; }
    this.cops.push(k); this.wait = n ? 2 : 0.8;
  }

  /** One car now and then, going nowhere in particular at a sensible speed. */
  private rounds(dt: number, h: Hunt) {
    const b = this.beat;
    if (h.on) { if (b && b.pos.distanceTo(h.pos) > 300 && h.hidden(b.pos)) this.lose(b, true); return; }
    if (!b) {
      if ((this.round -= dt) > 0 || h.alt > 60) return;
      const k = this.call(h, 100, 230);
      if (!k) { this.round = 0.5; return; }
      this.round = this.rng.range(50, 110); k.doing = 'beat'; k.siren = false; this.beat = k; this.cops.push(k); this.wander(h, k, 2, 5);
      return;
    }
    if (b.togo < 16 && b.t > 2) { if (b.age > 80) b.goal.copy(this.station(h) ?? b.goal); if (b.togo < 16) this.wander(h, b, 2, 5); b.t = 0; }
    if ((b.age > 45 && b.pos.distanceTo(h.pos) > 170 && h.hidden(b.pos)) || b.pos.distanceTo(h.pos) > 420) this.lose(b, true);
  }
  private wander(h: Hunt, k: Cop, lo: number, hi: number, about: V3 = k.pos) {
    const { L } = h, face = faceOf(L.N, about.x, about.y, about.z, at2), x = Math.round(at2.x), y = Math.round(at2.y);
    for (let i = 0; i < 9; i++) {
      const gx = clamp(x + this.rng.int(-hi, hi), 0, L.N), gy = clamp(y + this.rng.int(-hi, hi), 0, L.N), far = Math.abs(gx - x) + Math.abs(gy - y);
      if (far < lo || far > hi + 1 || !h.streets.has(face, Math.min(gx, L.N - 1), Math.min(gy, L.N - 1))) continue;
      const d = cornerDir(L.N, face, gx, gy); k.goal.set(d[0], d[1], d[2]).multiplyScalar(L.R); k.way = null; k.togo = 1e9; return;
    }
  }
  private home: { key: number; at: V3 | null; block: Block | null } = { key: -1, at: null, block: null };
  /** The front of the nearest police station, or null. */
  private station(h: Hunt): V3 | null {
    const { L } = h, face = faceOf(L.N, h.pos.x, h.pos.y, h.pos.z, at2), cx = Math.floor(at2.x), cy = Math.floor(at2.y), key = (face * 8192 + cx) * 8192 + cy;
    if (key === this.home.key) return this.home.at;
    this.home.key = key; this.home.at = this.home.block = null;
    const o = L.fetch(face, clamp(cx, 0, L.N - 1), clamp(cy, 0, L.N - 1));
    if (!o) return null;
    const s = L.scheme(o), p = s.civic.precinct;
    if (p) { this.home.block = L.block(s.face, ...p); const d = cornerDir(L.N, s.face, p[0] + 0.5, p[1]); this.home.at = V().set(d[0], d[1], d[2]).multiplyScalar(L.R); }
    return this.home.at;
  }
  /** The yard behind the station: where each car stands, and how to get from there to the street. */
  private yard: { key: number; bays: { pos: V3; fwd: V3; out: V3[]; car: Car | null }[] } = { key: -1, bays: [] };
  private stable(h: Hunt) {
    const { L } = h, Y = this.yard; if (this.home.key === Y.key) return; const was = this.home.block; Y.key = this.home.key; if (was && this.yardOf === was.key) return;
    Y.bays = []; this.yardOf = was?.key ?? -1; if (!was) return;
    const p = precinctPlan(was), n = this.c.law.ways?.yard ?? 4, at = (x: number, z: number) => inBlock(L, was, x, z, V()), gz = p.gate[1];
    // Those nearest the gate are taken first, so those are the ones kept full.
    for (const b of [...p.bays].reverse().slice(0, n)) { const pos = at(b.x, b.z); Y.bays.push({ pos, fwd: at(b.x, b.z + 1).sub(pos).normalize(), out: [at(b.x + 1.5, gz - 2.5), at(p.yard[0] - 3, gz), at(p.gate[0], gz), at(p.gate[0] + 7, gz)], car: null }); }
  }
  private yardOf = -1;
  /** One out of the yard, with everything on, if there is one there and it is near enough to be worth it. */
  private turnout(h: Hunt): Cop | null {
    let best: (typeof this.yard.bays)[number] | null = null, bd = 420;
    for (const b of this.yard.bays) { const k = b.car; if (!k || k.is !== 'left' || k.hp < 40 || k === this.taken || k.pos.distanceToSquared(b.pos) > 4) continue; const d = b.out[2]!.distanceTo(h.pos); if (d < bd) { bd = d; best = b; } }
    if (!best) return null;
    const k = best.car!, i = this.idle.indexOf(k); if (i >= 0) this.idle.splice(i, 1); best.car = null;
    const cop = this.man(h, k); cop.exit = best.out.map((p) => p.clone()); return cop;
  }
  /** One stands at the kerb outside the station and the rest in the yard behind, for whoever needs one. */
  private parked(dt: number, h: Hunt) {
    for (let i = this.idle.length - 1; i >= 0; i--) { const k = this.idle[i]!; if (!h.pile.cars.includes(k)) this.idle.splice(i, 1); else if (k.is === 'left' && k.pos.distanceTo(h.pos) > 330 && h.hidden(k.pos)) { h.pile.drop(k); this.idle.splice(i, 1); } }
    if ((this.parkT -= dt) > 0) return;
    this.parkT = 1.5;
    const s = this.station(h), d = s ? s.distanceTo(h.pos) : 1e9;
    this.stable(h);
    if (!s || d > 250 || h.on) return;
    for (const b of this.yard.bays) {
      if (b.car && (!h.pile.cars.includes(b.car) || b.car.pos.distanceTo(b.pos) > 6)) b.car = null;
      if (b.car || (b.pos.distanceTo(h.pos) < 240 && !h.hidden(b.pos, 45)) || h.pile.cars.some((k) => k.pos.distanceTo(b.pos) < 4)) continue;
      const k = h.pile.make(this.body, b.pos, b.fwd, 1 + this.rng.range(0.001, 0.999), 1, 'left'); k.own = true; k.keys = undefined; h.pile.add(k); this.idle.push(k); b.car = k; return;
    }
    if (this.idle.some((k) => k.pos.distanceTo(s) < 80 && !this.yard.bays.some((b) => b.car === k))) return;
    const { L } = h, face = faceOf(L.N, s.x, s.y, s.z, at2), line = Math.round(at2.y);
    for (let i = 0; i < 8; i++) {
      const a = Math.floor(at2.x) + 0.2 + 0.08 * i, q = cornerDir(L.N, face, a, line), e = cornerDir(L.N, face, a + 0.05, line), p = V().set(q[0], q[1], q[2]).multiplyScalar(L.R), n = p.clone().normalize(), f = V().set(e[0], e[1], e[2]).multiplyScalar(L.R).sub(p), side = V(); f.addScaledVector(n, -f.dot(n)).normalize();
      const into = cornerDir(L.N, face, a, line + 0.05); side.set(into[0], into[1], into[2]).multiplyScalar(L.R).sub(p).normalize();
      p.addScaledVector(side, roadHalf(line) - 1.35).setLength(L.R + this.body.heightAt(n) + 0.1);
      if (this.idle.some((k) => k.pos.distanceTo(p) < 7) || (p.distanceTo(h.pos) < 200 && !h.hidden(p, 60))) continue;
      let free = true; h.city.traffic?.each(p, 5.6, h.time, 1, (t) => { if (t.size > 0.1) free = false; });
      if (!free) continue;
      const k = h.pile.make(this.body, p, f, 1 + this.rng.range(0.001, 0.999), 1, 'left'); k.own = true; k.keys = undefined; h.pile.add(k); this.idle.push(k); return;
    }
  }

  /** Who does what about it. */
  private command(dt: number, h: Hunt) {
    const c = this.c, P = h.pile, stopped = h.as === 'car' && h.speed < 2.5 && h.alt < 2.5;
    this.still = stopped ? this.still + dt : 0;
    if ((this.roll -= dt) < 0) {
      // The nearest is behind them, the next beside, the third in front if it can get there.
      this.roll = 0.6;
      const near = this.cops.filter((k) => k.doing === 'hunt').sort((a, b) => a.pos.distanceToSquared(h.pos) - b.pos.distanceToSquared(h.pos));
      near.forEach((k, i) => { k.part = PARTS[i]!; });
      if (near.length > this.many(h.level) && h.on) near.at(-1)!.set('home');
    }
    for (let i = this.cops.length - 1; i >= 0; i--) {
      const k = this.cops[i]!, car = k.car, d = k.pos.distanceTo(h.pos);
      if (!P.cars.includes(car)) { this.lose(k, false); continue; }
      if (car.is !== 'law' || car.hp <= 0 || !car.body.upright) {
        // Done for. Whoever was in it is not, or not so as anybody can tell from outside.
        if (car.is === 'law') { car.is = 'loose'; car.age = 0; }
        car.body.upright = false; car.body.wake(); this.lose(k, false); if (car.is === 'loose') this.wait = Math.max(this.wait, AGAIN[h.level]!);
        continue;
      }
      if (dt <= 0) continue;
      if (h.as === 'ship') { k.siren = h.on && d < 600; k.set(k.doing === 'home' ? 'home' : 'halt'); k.open = false; k.drive(h, true); if ((d > 260 && h.hidden(k.pos, 140)) || d > 900 || k.t > 60) this.lose(k, true); continue; }
      if (!h.on && k.doing !== 'beat' && k.doing !== 'home') { if (k.crew <= 0) k.crew = this.board(k, dt); if (k.crew < 0) { k.crew = 0; k.set('halt'); k.siren = false; k.open = true; k.drive(h, true); continue; } if (!k.crew) { this.leaveIt(k); continue; } k.open = false; k.siren = false; k.set('home'); this.wander(h, k, 4, 7); }
      if (k.doing === 'home') {
        if (h.on && k.t > 1 && this.cops.filter((q) => q.doing === 'hunt' || q.doing === 'halt').length < this.many(h.level)) { k.set('hunt'); k.siren = true; }
        else if ((d > 90 && h.hidden(k.pos)) || d > 360) { this.lose(k, true); continue; }
        else if (k.togo < 16) this.wander(h, k, 3, 6);
      } else if (k.doing === 'hunt') {
        k.siren = h.age < 9;
        // Left behind, or facing a wall. There are others.
        if ((d > 270 && k.age > 7 && h.hidden(k.pos)) || d > 420 || (k.fails > 1.5 && d > 60 && h.hidden(k.pos))) { this.lose(k, true); this.wait = Math.min(this.wait, 1); continue; }
        if (h.age > 2.4 && k.togo < 14) { k.roam = true; this.wander(h, k, 1, 1, h.known); }
        const close = h.as === 'foot' ? d < 17 : this.still > 1.4 && d < 11;
        if (close && k.sees && Math.abs(k.v) < 2.2 && h.alt < 4) k.set('halt');
      } else if (k.doing === 'halt') this.halt(k, h, d);
      if (this.cops[i] === k) k.drive(h, c.law.state === 'arrest');
    }
  }
  /** Stopped, doors open, everybody out; and in again if that was not the end of it. */
  private halt(k: Cop, h: Hunt, d: number) {
    const gone = (h.as === 'car' && h.speed > 7 && d > 9) || d > 36 || h.alt > 9;
    if (!gone) {
      if (k.t > 0.3) k.open = true;
      if (k.t > 0.8 && k.crew > 0) { k.crew -= Cruisers.onOfficers(this.door(k.car, 1.9), v1.copy(h.pos).sub(k.pos).normalize().clone(), k.crew); }
      k.siren = h.level > 2 || k.t < 2;
      return;
    }
    k.open = false; k.siren = true;
    if (k.door > 0.05) return;
    if (k.crew <= 0) k.crew = this.board(k, 1 / 60);
    if (k.crew < 0) { k.crew = 0; return; }
    if (k.crew > 0) k.set('hunt'); else this.leaveIt(k);
  }
  /** Nobody waits for ever. */
  private board(k: Cop, dt: number) { const n = Cruisers.onAboard(k.pos, 2); if (n >= 0) { k.wait = 0; return n; } return (k.wait += dt) > 14 ? 0 : -1; }
  private door(k: Car, r: number) { const u = v0.copy(k.pos).normalize(); return V().copy(k.fwd).cross(u).multiplyScalar(-r).add(k.pos); }
  /** Nobody came back to it. */
  private leaveIt(k: Cop) { k.car.is = 'left'; this.lose(k, false); this.idle.push(k.car); }

  /** The player has got into one, or out of it. */
  private steal() {
    const c = this.c, k = c.cars.at;
    if (k?.own && k !== this.taken) {
      const cop = this.cops.find((q) => q.car === k);
      if (cop) { if (cop.crew > 0) Cruisers.onOfficers(this.door(k, -2.4), k.fwd.clone(), cop.crew); this.lose(cop, false); }
      const i = this.idle.indexOf(k); if (i >= 0) this.idle.splice(i, 1);
      if (!k.keys) c.law.report('vehicle', k.pos.clone(), 2);
      k.keys = [['Y', 'Siren']]; k.hp = 100; this.taken = k; this.wail = false;
    }
    if (this.taken && !c.cars.pile.cars.includes(this.taken)) this.taken = null;
    if (!this.taken || k !== this.taken) { this.wail = false; return; }
    if (c.input.pressed('KeyY') && !c.talk.isOpen) { this.wail = !this.wail; c.audio.blip(); }
  }

  // ---- To look at, and to listen to

  private draw(dt: number, h: Hunt) {
    const c = this.c, P = h.pile, F = this.fleet!, X = this.fx!, clock = h.city.kit.uClock.value as number, night = this.body.sunDir.dot(v0.copy(h.pos).normalize().applyQuaternion(this.body.quat)) < 0.02, [ca, cb] = F.flash;
    F.begin(h.pos); X.begin(h.pos); this.list.length = 0; P.sirens.length = 0;
    let w = 0;
    for (const k of P.cars) {
      if (!k.own) continue;
      const far = k.pos.distanceTo(h.cam); if (far > 700) continue;
      const cop = this.cops.find((q) => q.car === k) ?? this.block!.cops.find((q) => q.car === k), b = k.body, ok = !k.blown && k.hp > 0 && b.m[4]! > 0.5 && k.is !== 'loose', loud = ok && (cop ? cop.siren : k === this.taken && this.wail), lit: Lamps = !ok ? 0 : loud || (cop && (cop.doing === 'halt' || cop.doing === 'block' || (cop.doing === 'hunt' && h.on))) ? 2 : cop || k === c.cars.at ? 1 : 0;
      q0.set(b.qx, b.qy, b.qz, b.qw);
      if (k.bank || k.nose) q0.multiply(q1.setFromAxisAngle(X1, -k.nose)).multiply(q1.setFromAxisAngle(Z1, k.bank));
      q0.premultiply(P.patch.inv);
      F.put('car', k.pos, q0, k.seed, lit, k.dents, cop ? cop.door : 0);
      if (cop && ok && c.law.hot && cop.doing !== 'home') c.law.unit('car', k.pos, k.fwd, cop.sees);
      if (lit === 2 && far < 400) {
        const beat = PoliceFleet.beat(clock, k.seed);
        if (beat) { const col = beat === 1 ? ca : cb, p = v0.set(beat === 1 ? -0.38 : 0.38, 1.62, -0.25).applyQuaternion(q0).add(k.pos); X.halo(p, 1.5, col, night ? 1.5 : 1); if (far < 170) X.wash(p, 17, col, night ? 3.6 : 1.3); }
      }
      if (lit && night && far < 130) X.search(v0.set(0, 0.72, 2.5).applyQuaternion(q0).add(k.pos), v1.set(0, -0.12, 1).normalize().applyQuaternion(q0), 42, 9, 0.42, LAMP, 3, 0);
      if (loud) {
        const s = (this.pool[w] ??= { at: V(), vel: V(), seed: 0, hurry: false }); w++;
        s.at.copy(k.pos); P.patch.way(v0.set(b.vx, b.vy, b.vz), s.vel); s.seed = k.seed % 1; s.hurry = cop ? cop.sees && cop.doing === 'hunt' : Math.abs(c.cars.speed) > 24; this.list.push(s);
        if (P.sirens.length < 6) P.sirens.push(k.pos);
      }
    }
    if (c.law.hot) for (const f of this.flyers!.all) if (!f.dead) c.law.unit('air', f.mid, f.face, f.sees);
    this.block!.draw(clock, night); this.flyers!.draw(clock, night);
    F.end(); X.end();
    this.list.sort((p, q) => p.at.distanceToSquared(h.cam) - q.at.distanceToSquared(h.cam));
    this.sirens!.update(dt, this.list, h.cam, h.vel, v1.copy(h.look).cross(v0.copy(h.pos).normalize()), h.as === 'car' && c.cars.inside ? 0.6 : saturate(h.as === 'ship' ? 0.5 : 0));
  }
  sights(): Sight[] { return []; }
}
const v0 = V(), v1 = V(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), X1 = new THREE.Vector3(1, 0, 0), Z1 = new THREE.Vector3(0, 0, 1), LAMP: Rgb = [1, 0.94, 0.82];
