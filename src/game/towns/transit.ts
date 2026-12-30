import * as THREE from 'three';
import { clamp, saturate, type Vec3 } from '../../core/math';
import { spend } from '../../core/spare';
import { TransitLook, frame, haltOf, type Coach, type Halt } from '../../render/transit';
import type { PlanetBody } from '../../render/planet';
import type { City } from '../../render/city';
import type { Beam, Lines } from '../../render/citytraffic';
import type { Mast } from '../../render/transitway';
import type { CityLook } from '../../universe/citylook';
import { dirToFace } from '../../universe/cubesphere';
import { FARE, MAKES, besideOf, carOff, doing, doorsAt, netsAbout, nextAt, pointAt, whereAt, type Doing, type Line, type Net } from '../../universe/transit';
import { floorIn, liftAt, lidIn, pushOut, type Slab } from '../../universe/transitworks';
import type { Act, Ctx, Layer, Sight } from '../field';
import type { StreetLife } from '../streetlife';
import type { Walker } from '../walker';
import { Passengers, cabinOf, type Train } from './transitfolk';
import { Errands } from './transiterrands';
import { Guide, ticketWords, wayIn } from './transitguide';
import { Board, Seat } from './transitseat';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3();
/** How far off trains are kept track of, and how far off they and the platforms are solid. */
const REACH = 1500, SOLID = 62, STAND = 60, /** Seconds a ticket lasts. */ TICKET = 900;
const a = V(), b = V(), q = V(), f0 = V(), p0: Vec3 = [0, 0, 0], p1: Vec3 = [0, 0, 0], at = { s: 0, v: 0 }, D: Doing = { call: 0, standing: false, since: 0, left: 0 }, loc = V(), Q0 = new THREE.Quaternion();

/** Trains, trams and whatever else runs to a timetable: stopping, boarding, riding, getting off. Where each is comes from universe/transit.ts and the time; what they look like from render/transit.ts. */
export class Transit implements Layer {
  private city: City | null = null; private look: TransitLook | null = null; private nets: Net[] = []; private halts: Halt[] = []; private trains: Train[] = [];
  /** Those near enough to matter just now. */ private close: Train[] = []; private flat: Coach[] = []; private solid: Coach[] = []; private stand: Halt[] = []; private poles: Mast[] = [];
  private asking: Generator<void, void> | null = null; private asked = V().set(1e12, 0, 0); private polled = V().set(1e12, 0, 0);
  /** What the player is in or on. */ private aboard: { train: Train; car: Coach } | null = null; private seat: Seat | null = null;
  private folk = new Passengers((n) => this.lookOf(n), (n, i) => this.homeOf(n, i)); private guide = new Guide(); /** The platform the player stands on. */ private there: Halt | null = null;
  /** Somebody who has come off something moving and is still in the air: how long for. And what they came off, which is not going to run them over in the same moment. */ private flung = -1; private falling = V(); private left: { train: Train; t: number } | null = null; private roof = -1; private warned = false; private board = new Board(); private street: StreetLife | null = null;
  private paid = -1e9; private rung = new Map<Train, number>(); private hum = 0; private looks = new Map<Net, CityLook | null>(); private busy = false; private now = 0;
  private errands: Errands;
  constructor(private body: PlanetBody, private c: Ctx) {
    this.errands = new Errands(c, { look: (n) => this.lookOf(n), home: (n, i) => this.homeOf(n, i), mat: (n) => this.look?.matOf(n) ?? null, root: body.group, ticket: () => this.ticket, sell: () => { this.paid = this.now; }, street: () => this.street });
  }
  private homeOf(n: Net, i: number) { const s = n.stations[i]; return s && this.city ? this.city.layout.block(s.face, ...besideOf(s, s.dirs[0]!)) : null; }

  dispose() { this.close_(); this.board.dispose(); }
  private close_() {
    this.leaveSeat(); this.part(); this.errands.clear(); this.folk.clear(); this.look?.dispose(); this.look = null; if (this.city?.traffic?.lines === this.lines) this.city.traffic.lines = null; if (this.street) { this.street.wayside = null; this.street.reserve = 0; this.street = null; }
    this.city = null; this.asking = null; this.nets = []; this.halts = []; this.trains = []; this.close = []; this.flat = []; this.solid = []; this.stand = []; this.poles = []; this.aboard = null; this.rung.clear(); this.looks.clear(); this.asked.set(1e12, 0, 0); this.polled.set(1e12, 0, 0); this.board.hide(); this.guide.clear(); this.there = null; this.flung = -1; this.left = null;
  }
  private leaveSeat() { if (this.seat && this.c.riding === this.seat) this.c.dismount(); this.seat = null; }

  /** Lines round here, and all that runs on them. Planning a town takes a moment, so it is asked for one at a time. */
  private *plan(f: V3): Generator<void, void> {
    const L = this.city!.layout, d = f.length(), g = dirToFace(f.x / d, f.y / d, f.z / d), cx = clamp(Math.floor(((g.u + 1) * L.N) / 2), 0, L.N - 1), cy = clamp(Math.floor(((g.v + 1) * L.N) / 2), 0, L.N - 1);
    this.gather((yield* netsAbout(L, g.face, cx, cy, 7)).filter((n) => n.lines.length));
  }
  private gather(nets: Net[]) {
    const L = this.city!.layout;
    if (nets.length === this.nets.length && nets.every((n) => this.nets.includes(n))) return;
    const held = this.aboard?.train.net; if (held && !nets.includes(held)) nets.push(held);
    const same = (n: Net) => this.nets.includes(n) && nets.includes(n); this.halts = this.halts.filter((h) => same(h.net)); this.trains = this.trains.filter((t) => same(t.net));
    for (const n of nets) if (!this.nets.includes(n)) for (const l of n.lines) {
      l.calls.forEach((_, i) => this.halts.push(haltOf(L, n, l, i))); const m = MAKES[l.mode];
      for (let k = 0; k < l.n; k++) { const t: Train = { net: n, line: l, k, cars: [], call: 0, turn: 0, standing: false, since: 0, left: 0, door: 0, v: 0, d: 1e9, plan: null }; for (let c = 0; c < m.cars; c++) t.cars.push({ net: n, line: l, k, c, id: 0, pos: V(), quat: new THREE.Quaternion(), fwd: V(), up: V(), side: V(), v: 0, door: 0, call: 0, standing: false, left: 0, d: 1e9, near: false }); this.trains.push(t); }
    }
    this.nets = nets; this.polled.set(1e12, 0, 0);
  }
  private lookOf(n: Net): CityLook | null {
    let k = this.looks.get(n); if (k !== undefined) return k;
    const s = n.stations[0], L = this.city!.layout, o = s && L.block(s.face, ...besideOf(s, s.dirs[0]!)); k = o ? L.look(o) : null; this.looks.set(n, k); return k;
  }

  /** Where everything is at a moment. */
  private pose(f: V3, time: number) {
    this.close.length = this.flat.length = this.solid.length = 0;
    for (const t of this.trains) {
      const l = t.line, m = MAKES[l.mode], T = time + l.shift + t.k * l.headway, round = Math.floor(T / l.cycle), ph = T - round * l.cycle; whereAt(l, ph, at); pointAt(l, at.s, p0); t.d = q.set(p0[0], p0[1], p0[2]).distanceTo(f);
      if (t.d > REACH) continue;
      doing(l, ph, D); t.call = D.call; t.turn = (round + (D.since === -1 && !D.standing && D.call === 0 ? 1 : 0)) * l.calls.length + D.call; t.standing = D.standing; t.since = D.since; t.left = D.left; t.v = at.v; t.door = doorsAt(D); this.close.push(t);
      for (const q of t.cars) {
        const s = at.s + carOff(m, q.c), e = m.long * 0.32; pointAt(l, s + e, p0); pointAt(l, s - e, p1); a.set(p0[0], p0[1], p0[2]); b.set(p1[0], p1[1], p1[2]); q.pos.copy(a).add(b).multiplyScalar(0.5); q.fwd.copy(a).sub(b).normalize();
        frame(q.pos, q.fwd, q.side, q.up, b, q.quat); q.v = t.v; q.door = t.door; q.call = t.call; q.standing = t.standing; q.left = t.left; q.d = q.pos.distanceTo(f); q.near = q.d < SOLID; this.flat.push(q); if (q.near) this.solid.push(q);
      }
    }
  }
  private inCar(k: Coach, p: V3, out: V3) { a.copy(p).sub(k.pos); return out.set(a.dot(k.side), a.dot(k.up), -a.dot(k.fwd)); }
  private inHalt(h: Halt, p: V3, out: V3) { a.copy(p).sub(h.pos); return out.set(a.dot(h.x), a.dot(h.y), a.dot(h.z)); }
  /** Whether somebody with their feet there is inside, or up on the roof. */
  private holds(k: Coach, p: V3) { const m = MAKES[k.line.mode]; if (k.pos.distanceToSquared(p) > 120) return false; this.inCar(k, p, loc); return Math.abs(loc.x) < m.hw + 0.02 && Math.abs(loc.z) < m.long / 2 + 0.05 && loc.y > -0.3 && loc.y < m.high + 0.9; }
  /** Up in the air over the roof they jumped from: that goes on under them, and so do they. A jetpack is another matter. */
  private above(k: Coach, p: V3) { const m = MAKES[k.line.mode]; if (k.pos.distanceToSquared(p) > 260) return false; this.inCar(k, p, loc); return Math.abs(loc.x) < m.hw + 0.35 && Math.abs(loc.z) < m.long / 2 + 0.4 && loc.y >= m.high + 0.9 && loc.y < m.high + 6; }

  update(dt: number, c: Ctx) {
    const city = c.city?.body === this.body ? c.city : null, f = c.near, high = f.length() - this.body.def.radius;
    if (!city?.traffic || c.room || high > 60_000) { if (this.city) this.close_(); return; }
    if (this.city !== city) { this.close_(); this.city = city; this.look = new TransitLook(this.body, city.layout, city.faction.style, city.kit, c.world.quality === 'low'); }
    this.now = c.time; city.traffic.lines = this.lines;
    if (this.asked.distanceToSquared(f) > 160 * 160) { this.asked.copy(f); this.asking = this.plan(f); }
    if (this.asking && spend(3, () => !!this.asking!.next().done)) this.asking = null;
    if (!this.nets.length) { this.board.hide(); return; }
    const w = c.walker, feet = c.feet, foot = !!w && !!feet && !!w.on.body, riding = this.seat && c.riding === this.seat;
    if (this.seat && !riding) { this.seat = null; }
    // Who is on what is settled where things were when the feet last moved, and then everything moves on with them.
    if (riding) this.aboard = { train: this.aboard!.train, car: this.seat!.car };
    else if (!foot || c.riding) this.aboard = null;
    else {
      const was = this.aboard, on = this.solid.find((k) => this.holds(k, w!.pos)) ?? (was && !w!.grounded && !w!.jetting ? this.solid.find((k) => this.above(k, w!.pos)) : undefined); this.aboard = on ? { train: this.close.find((t) => t.cars.includes(on))!, car: on } : null;
      if (was && !on && was.car.v > 0.5) this.fling(w!, was.train, was.car); else if (!was && on && on.v > 1) this.catch_(c, w!, on);
    }
    if (this.left && (this.left.t -= dt) <= 0) this.left = null; if (this.flung >= 0) this.tumble(dt, c, foot ? w! : null);
    const A = this.aboard, stay = V(); if (A) { this.inCar(A.car, w!.pos, stay); Q0.copy(A.car.quat).invert(); }
    const lift = !A && foot ? this.lifted(w!.pos) : null, was = lift ? lift.s.car.t0 : 0;
    this.pose(f, c.time);
    let fresh = false;
    if (this.polled.distanceToSquared(f) > 25 * 25) { this.polled.copy(f); fresh = true; for (const h of this.halts) h.d = h.pos.distanceTo(f); }
    this.stand.length = 0; for (const h of this.halts) if (h.d < STAND + 90 + h.H) { h.d = h.pos.distanceTo(f); if (h.d < STAND + 40 + Math.max(0, h.H - 40)) { this.stand.push(h); for (const [i, s] of h.W.shafts.entries()) { const l = liftAt(h.H, i, c.time), y = -0.04 - l.down; s.car.t0 = s.car.t1 = y; s.top.off = l.still && l.down === 0; s.foot.off = l.still && l.down > 0; } } }
    if (A) {
      if (riding) { this.seat!.follow(); w!.pos.copy(this.seat!.pos); }
      else {
        Q0.premultiply(A.car.quat); w!.pos.copy(A.car.pos).addScaledVector(A.car.side, stay.x).addScaledVector(A.car.up, stay.y).addScaledVector(A.car.fwd, -stay.z);
        w!.look.applyQuaternion(Q0); w!.facing.applyQuaternion(Q0); w!.vel.applyQuaternion(Q0);
      }
    } else if (lift) { const dy = lift.s.car.t0 - was; if (Math.abs(dy) < 1) w!.pos.addScaledVector(lift.h.y, dy); }
    this.company(c, foot ? w!.pos : null);
    const street = c.people?.street ?? null; if (street !== this.street) { if (this.street) this.street.wayside = null; this.street = street; if (street) street.wayside = (p) => this.round(p); }
    const low = high < 9000 && foot; this.folk.update(dt, f, low ? this.close : [], low ? this.stand : [], low ? street : null);
    this.look!.update(f, c.time, this.nets, this.halts, this.flat, fresh);
    if (fresh || (this.busy && !this.look!.busy)) { this.poles.length = 0; for (const n of this.nets) for (const l of n.lines) for (const m of this.look!.mastsOf(n, l)) if ((m.p[0] - f.x) ** 2 + (m.p[1] - f.y) ** 2 + (m.p[2] - f.z) ** 2 < 90 * 90) this.poles.push(m); }
    this.busy = this.look!.busy;
    this.sound(dt, c, f); this.words(c, foot ? w!.pos : null); const roof = !!A && !riding && this.over(A.car, w!.pos); if (roof) this.outside(c, A!.train); if (low) this.errands.update(dt, f, this.stand, A, roof, foot ? f : null);
    this.guide.update(dt, c, city.layout, this.nets, this.halts, A ? { net: A.train.net, line: A.train.line, call: A.train.call, open: A.train.standing && A.train.left > 3 } : null, foot ? f : null);
  }
  // ---- On the roof, and off it

  private over(k: Coach, p: V3) { this.inCar(k, p, loc); return loc.y > MAKES[k.line.mode].high - 0.3; }
  /** Nobody stops dead in the air for having stepped off something: they go on as fast as it did. */
  private fling(w: Walker, t: Train, k: Coach) { w.vel.addScaledVector(k.fwd, k.v); w.grounded = false; this.left = { train: t, t: 1.5 }; this.flung = 0; b.copy(w.pos).normalize(); this.falling.copy(w.vel).addScaledVector(b, -w.vel.dot(b)); }
  /** Down onto a roof that is going somewhere else. */
  private catch_(c: Ctx, w: Walker, k: Coach) { w.vel.addScaledVector(k.fwd, -k.v); this.flung = -1; const s = w.vel.length(); if (s > 8) c.shove(V().copy(w.vel).multiplyScalar(0.35), saturate(s / 24)); }
  /** What happens when their feet touch the street again. */
  private tumble(dt: number, c: Ctx, w: Walker | null) {
    if (!w || this.aboard || w.swimming || (this.flung += dt) > 14) { this.flung = -1; return; }
    if (!w.grounded) {
      // Legs steer in the air as if it stood still, which would stop anybody dead. What the train gave them they keep, short of running into something.
      const H = this.falling; b.copy(w.pos).normalize(); a.copy(w.vel).addScaledVector(b, -w.vel.dot(b)); if (a.length() > H.length() * 0.75 && !w.jetting) w.vel.addScaledVector(a, -1).add(H.multiplyScalar(Math.exp(-dt * 0.15))); else H.copy(a); return;
    }
    // Feet stop dead the moment they touch, so what counts is how fast they were going just before.
    b.copy(w.pos).normalize(); const v = V().copy(this.falling); v.addScaledVector(b, -v.dot(b)); const s = v.length(); this.flung = -1; if (s < 5.5) return;
    c.shove(v.multiplyScalar(0.6).addScaledVector(b, 1.6 + s * 0.08), saturate(s / 15)); c.hurt(Math.round((s - 5) * 1.7)); c.audio.thump(0.8, 0);
  }
  private outside(c: Ctx, t: Train) {
    if (!this.warned && t.v > 3) { this.warned = true; c.say('Riding on the roof', 'It counts as trespassing if anybody at a station sees it. Jumping off at speed will hurt.'); }
    if (t.standing && this.roof !== t.turn && c.feet) { this.roof = t.turn; c.law.report('trespass', c.feet.clone()); }
  }

  // ---- Whoever is with the player gets on too, and off again

  private party: { id: string; i: number }[] = [];
  private company(c: Ctx, p: V3 | null) {
    const A = this.aboard, M = c.mates;
    if (!A || !p) { if (this.party.length) this.part(p); this.folk.mine = null; return; }
    const cab = cabinOf(A.car.line.mode), k = A.car; if (this.folk.mine && (this.folk.mine.c !== k.c || this.folk.mine.train !== A.train)) { this.part(p); this.folk.mine = null; }
    const { seats } = (this.folk.mine ??= { train: A.train, c: k.c, seats: new Set() }); seats.clear(); if (this.seat) seats.add(this.seat.i); for (const q of this.party) seats.add(q.i); if (!M) return;
    if (!this.party.length && (!A.train.standing || A.train.left < 2.5)) for (const h of c.crew.party) {
      const at = M.where(h.id); if (!at || at.pos.distanceTo(p) > 14) continue;
      let best = -1, bd = 1e9; cab.seats.forEach((s, i) => { if (seats.has(i) || this.taken(k, s)) return; const d = this.on(k, s.x, s.z).distanceTo(p); if (d > 0.9 && d < bd) { bd = d; best = i; } }); if (best >= 0) { this.party.push({ id: h.id, i: best }); seats.add(best); }
    }
    for (const q of this.party) { const s = cab.seats[q.i]!; M.ride(q.id, { pos: this.on(k, s.x, s.z), face: V().copy(k.side).multiplyScalar(s.dx), up: k.up.clone() }); }
  }
  private on(k: Coach, x: number, z: number) { return V().copy(k.pos).addScaledVector(k.side, x).addScaledVector(k.fwd, -z); }
  private part(p: V3 | null = null) { const M = this.c.mates; this.party.forEach((q, i) => { M?.ride(q.id, null); if (p) { const f = V().copy(this.c.walker?.facing ?? p).multiplyScalar(-0.9 - i * 0.5); M?.place(q.id, f.add(p)); } }); this.party = []; }

  private lifted(p: V3) { for (const h of this.stand) if (h.W.shafts.length) { this.inHalt(h, p, loc); for (const s of h.W.shafts) if (loc.x > s.x0 && loc.x < s.x1 && loc.z > s.z0 && loc.z < s.z1 && Math.abs(loc.y - s.car.t0) < 1.2) return { h, s }; } return null; }

  // ---- What there is to say and hear

  private sound(dt: number, c: Ctx, f: V3) {
    for (const t of this.close) {
      const d = Math.min(...t.cars.map((k) => k.d)), was = this.rung.get(t) ?? t.door; if (d > 70) { if (this.rung.size) this.rung.delete(t); continue; }
      const near = Math.max(0, 1 - d / 70) * (this.aboard?.train === t ? 1 : 0.8), n = 72 + (t.line.id * 5) % 9;
      if (t.door > 0 && was === 0) { c.audio.chime(n, near); setTimeout(() => c.audio.chime(n + 4, near), 190); }
      // Two notes the other way round when they are about to shut.
      if (t.standing && t.left < 3.4 && t.left + dt >= 3.4) { c.audio.chime(n + 4, near, 0.6); setTimeout(() => c.audio.chime(n + 4, near, 0.6), 160); setTimeout(() => c.audio.chime(n, near, 0.6), 320); }
      this.rung.set(t, t.door);
    }
    const t = this.aboard?.train ?? this.close.reduce<Train | null>((m, t) => (t.d < (m?.d ?? 60) ? t : m), null);
    if (t && t.v > 1.5 && (this.hum -= dt) <= 0) { this.hum = 1.1; c.audio.drone(26 + t.v * 0.55, (this.aboard ? 0.55 : 0.4 * (1 - Math.min(1, t.d / 60))) * Math.min(1, t.v / 8), 1.3); }
    void f;
  }
  private ends(l: Line, net: Net, call: number): string {
    if (l.loop) return 'round the loop';
    const N = l.calls.length, A = l.stops[0]!, Z = l.stops[l.stops.length - 1]!; for (let i = 0; i < N; i++) { const s = l.calls[(call + i) % N]!.station; if (s === A || s === Z) return `to ${net.stations[s]!.name}`; } return '';
  }
  private words(c: Ctx, p: V3 | null) {
    const A = this.aboard;
    if (A) {
      const { line: l, net, call } = A.train, N = l.calls.length, name = (i: number) => net.stations[l.calls[((i % N) + N) % N]!.station]!.name, sec = Math.max(1, Math.ceil(A.train.left)); this.there = null;
      this.board.show(l.css, `${l.name}, ${this.ends(l, net, A.train.standing ? call + 1 : call)}`, A.train.standing ? `${name(call)}. ${A.train.door > 0.4 ? `Doors open, leaving in ${sec} s` : 'Doors closed'}. Next: ${name(call + 1)}` : `Next: ${name(call)} in ${sec} s`, this.errands.duty ? 'On duty: you ride for nothing' : ticketWords(this.good, true), !this.ticket); return;
    }
    this.there = null;
    if (p) for (const h of this.stand) if (h.d < 34) { this.inHalt(h, p, loc); const { hz, x0 } = MAKES[h.line.mode].plat; if (loc.x > x0 - 0.3 && loc.x < 8 && Math.abs(loc.z) < hz + 1 && loc.y > -1 && loc.y < 2.5) { this.there = h; const n = nextAt(h.line, h.call, c.time), t = this.trains.find((t) => t.line === h.line && t.net === h.net && t.k === n.k), here = t?.standing && t.call === h.call && t.d < 40; this.board.show(h.line.css, `${h.station.name}. ${h.line.name}, ${this.ends(h.line, h.net, h.call + 1)}`, here ? (t!.door > 0.4 ? `Doors open, leaving in ${Math.ceil(t!.left)} s` : 'Doors closing') : `Next one in ${Math.ceil(n.wait)} s`, this.errands.duty ? 'On duty: you ride for nothing' : ticketWords(this.good, false), !this.ticket); return; } }
    // At the foot of the stairs or the lifts it says the same, for choosing between two sides of a street.
    if (p) for (const h of this.stand) if (h.H > 3 && wayIn(h, a).distanceTo(p) < 6) { this.board.show(h.line.css, `${h.station.name}. ${h.line.name}, ${this.ends(h.line, h.net, h.call + 1)}`, `${h.W.shafts.length ? 'Lift' : 'Stairs'} up to the platform. Next one in ${Math.ceil(nextAt(h.line, h.call, c.time).wait)} s`, this.errands.duty ? 'On duty: you ride for nothing' : ticketWords(this.good, false), !this.ticket); return; }
    this.board.hide();
  }
  /** Seconds a ticket is still good for. */
  private get good() { return this.now >= this.paid ? Math.max(0, this.paid + TICKET - this.now) : 0; }
  private get ticket() { return this.good > 0 || this.errands.duty; }
  sights(feet: V3): Sight[] { return !this.nets.length ? [] : [...(this.aboard ? [] : this.guide.sights(this.c, feet, this.there)), ...this.errands.sights(feet)]; }
  goal() { return this.nets.length ? this.guide.goal(this.c) ?? this.errands.goal() : null; }
  private pay(l: Line) {
    const c = this.c; if (c.deals.p.credits < FARE) { c.say('Not enough credits', `A ticket costs ${FARE} credits.`, true); return; }
    c.deals.earn(-FARE); this.paid = this.now; c.audio.confirm(); c.say('Ticket bought', `Good on every line in town for ${TICKET / 60} minutes. ${l.name}.`);
  }

  acts(feet: V3): Act[] {
    const A = this.aboard, out: Act[] = this.errands.acts(feet, !!A);
    if (A) {
      this.inCar(A.car, feet, loc); const k = A.car, cab = cabinOf(k.line.mode), m = MAKES[k.line.mode], x = loc.x, z = loc.z; if (loc.y > 1.2) return out;
      const place = (px: number, py: number, pz: number) => V().copy(k.pos).addScaledVector(k.side, px).addScaledVector(k.up, py).addScaledVector(k.fwd, -pz);
      if (!this.ticket) for (const d of m.doors) { const p = place(m.hw - 0.62, 0, d + m.door + 0.12); if (p.distanceTo(feet) < 0.95) out.push({ key: 'transit:fare', pos: p, reach: 0.95, label: `Buy a ticket, ${FARE} credits`, do: () => this.pay(k.line) }); }
      let best = -1, bd = 1.5; cab.seats.forEach((s, i) => { const d = Math.hypot(s.x - x, s.z - z); if (d < bd && !this.taken(k, s) && !this.party.some((q) => q.i === i)) { bd = d; best = i; } });
      if (best >= 0) { const s = cab.seats[best]!, i = best; out.push({ key: `transit:seat${i}`, pos: place(s.x, 0, s.z), reach: 1.5, label: 'Sit down', do: () => { const seat = new Seat(k, s, i, () => { if (this.seat === seat) this.seat = null; }); if (this.c.ride(seat)) this.seat = seat; } }); }
      return out;
    }
    if (!this.ticket) for (const h of this.stand) if (h.d < 40) { const [x, z] = h.W.reader, p = V().copy(h.pos).addScaledVector(h.x, x).addScaledVector(h.z, z); if (p.distanceTo(feet) < 1.7) out.push({ key: 'transit:fare', pos: p, reach: 1.7, label: `Buy a ticket, ${FARE} credits`, do: () => this.pay(h.line) }); }
    return out;
  }
  private taken(k: Coach, s: { x: number; z: number }) { const p = a.copy(k.pos).addScaledVector(k.side, s.x).addScaledVector(k.fwd, -s.z).clone(); return !!this.street?.people.some((q) => q.aboard && q.p.distanceToSquared(p) < 0.16); }

  // ---- Solid

  private shut(k: Coach): readonly Slab[] { const c = cabinOf(k.line.mode); for (const d of c.doors) d.slab.off = k.door > 0.5; return c.slabs; }
  collide(p: V3, r: number) {
    for (const k of this.solid) { if (k.pos.distanceToSquared(p) > 90) continue; this.inCar(k, p, loc); if (loc.y < -2.6 || loc.y > 4) continue; const x = loc.x, y = loc.y, z = loc.z; if (pushOut(this.shut(k), loc, r)) p.addScaledVector(k.side, loc.x - x).addScaledVector(k.up, loc.y - y).addScaledVector(k.fwd, z - loc.z); }
    for (const h of this.stand) { if (h.pos.distanceToSquared(p) > (h.H + 24) ** 2) continue; this.inHalt(h, p, loc); if (loc.x < -4 || loc.x > 24 || Math.abs(loc.z) > h.W.reach + 1) continue; const x = loc.x, z = loc.z; if (pushOut(h.W.slabs, loc, r)) p.addScaledVector(h.x, loc.x - x).addScaledVector(h.z, loc.z - z); }
    for (const m of this.poles) { q.set(m.p[0], m.p[1], m.p[2]); b.copy(q).normalize(); a.copy(p).sub(q); const h = a.dot(b); if (h > m.h || h < -3) continue; a.addScaledVector(b, -h); const d = a.length(), R = m.hx + r + (h < 1 ? 0.35 : 0); if (d < R && d > 1e-4) p.addScaledVector(a, (R - d) / d); }
  }
  floor(p: V3): number {
    let best = -Infinity; const R = this.body.def.radius;
    const put = (o: V3, x: V3, y: V3, z: V3, s: number, t: number) => { if (t > -Infinity) best = Math.max(best, q.copy(o).addScaledVector(x, loc.x).addScaledVector(y, t).addScaledVector(z, s * loc.z).length() - R); };
    for (const k of this.solid) { if (k.pos.distanceToSquared(p) > 110) continue; this.inCar(k, p, loc); if (loc.y < -1) continue; put(k.pos, k.side, k.up, k.fwd, -1, floorIn(this.shut(k), loc.x, loc.y, loc.z)); }
    for (const h of this.stand) { if (h.pos.distanceToSquared(p) > (h.H + 24) ** 2) continue; this.inHalt(h, p, loc); if (loc.x < 0 || loc.x > 24 || Math.abs(loc.z) > h.W.reach + 1) continue; put(h.pos, h.x, h.y, h.z, 1, floorIn(h.W.slabs, loc.x, loc.y, loc.z)); }
    return best;
  }
  ceiling(p: V3): number {
    let best = Infinity; const R = this.body.def.radius, put = (o: V3, x: V3, y: V3, z: V3, s: number, t: number) => { if (t < Infinity) best = Math.min(best, q.copy(o).addScaledVector(x, loc.x).addScaledVector(y, t).addScaledVector(z, s * loc.z).length() - R); };
    for (const k of this.solid) { if (k.pos.distanceToSquared(p) > 200) continue; this.inCar(k, p, loc); put(k.pos, k.side, k.up, k.fwd, -1, lidIn(this.shut(k), loc.x, loc.y, loc.z)); }
    for (const h of this.stand) { if (h.pos.distanceToSquared(p) > (h.H + 24) ** 2) continue; this.inHalt(h, p, loc); if (loc.x < 0 || loc.x > 24 || Math.abs(loc.z) > h.W.reach + 1) continue; put(h.pos, h.x, h.y, h.z, 1, lidIn(h.W.slabs, loc.x, loc.y, loc.z)); }
    return best;
  }
  /** From inside, everything outside is out of bounds for a camera, or it would be left behind. */
  blocked(p: V3): boolean {
    const A = this.aboard; if (A && !this.seat) { const m = MAKES[A.car.line.mode]; this.inCar(A.car, p, loc); if (loc.y > 0 && loc.y < 40 && (this.inCar(A.car, this.c.walker?.pos ?? p, f0), f0.y < m.high - 0.3)) return Math.abs(loc.x) > m.hw - 0.2 || Math.abs(loc.z) > m.long / 2 - 0.2 || loc.y > m.high - 0.2; }
    const within = (S: readonly Slab[]) => S.some((s) => !s.off && s.k !== 'rail' && s.k !== 'gate' && s.k !== 'glass' && loc.x > s.x0 && loc.x < s.x1 && loc.z > s.z0 && loc.z < s.z1 && loc.y < s.t0 && loc.y > s.t1 - s.d && loc.y > s.t0 + (s.t1 - s.t0) * ((loc.z - s.z0) / (s.z1 - s.z0)) - s.d);
    for (const k of this.solid) if (k.pos.distanceToSquared(p) < 60) { this.inCar(k, p, loc); if (within(this.shut(k))) return true; }
    for (const h of this.stand) if (h.pos.distanceToSquared(p) < (h.H + 24) ** 2) { this.inHalt(h, p, loc); if (within(h.W.slabs)) return true; }
    return false;
  }
  /** Moves somebody on the pavement round the foot of the steps or the lifts, whichever side has room. */
  private round(p: V3) {
    for (const h of this.stand) {
      if (h.line.mode === 'tram' || h.pos.distanceToSquared(p) > (h.H + 20) ** 2) continue; this.inHalt(h, p, loc); if (loc.y > -h.H + 2.5) continue;
      const st = h.W.slabs.find((s) => s.k === 'stair'), sh = h.W.shafts, x0 = (st ? st.x0 : sh[0]!.x0) - 0.45, x1 = (st ? st.x1 : sh[0]!.x1) + 0.5, z0 = st ? st.z0 + 5 : -3.4, z1 = st ? st.z1 - 1.5 : 3.4, mid = (x0 + x1) / 2; if (loc.x < x0 || loc.x > x1) continue;
      const u = Math.min(1, Math.max(0, 1 - Math.max(z0 - loc.z, loc.z - z1) / 5)); if (u <= 0) continue; void mid; p.addScaledVector(h.x, (x1 - loc.x) * u * u * (3 - 2 * u));
    }
  }

  /** For the cars: what stands in the road, and what is coming along it. */
  private readonly lines: Lines = {
    beams: (p, reach, fn) => {
      const one: Beam = { pos: V(), side: V(), fwd: V(), hx: 0, hy: 0, hz: 0 };
      for (const m of this.poles) { q.set(m.p[0], m.p[1], m.p[2]); if (q.distanceTo(p) > reach + 5) continue; b.copy(q).normalize(); one.fwd.set(...m.f); one.side.crossVectors(one.fwd, b).normalize(); one.pos.copy(q).addScaledVector(b, 4); one.hx = one.hz = m.hx + 0.3; one.hy = 5; fn(one); }
      for (const h of this.stand) if (h.pos.distanceTo(p) < reach + 25 + Math.max(0, h.H - 20)) for (const s of h.W.slabs) {
        if (s.k === 'rail' || s.k === 'gate' || s.k === 'roof' || s.k === 'bench' || s.k === 'reader' || s.k === 'lift') continue; const y0 = Math.min(s.t0, s.t1) - s.d; if (y0 > -h.H + 1.2) continue;
        // Steps are only in the way as far up as a car is high.
        const cut = s.k === 'stair' ? s.z1 - (s.z1 - s.z0) * 0.36 : s.z0, t = s.k === 'stair' ? -h.H + 1.6 : s.t0, lo = Math.max(y0, -h.H - 0.6); one.fwd.copy(h.z); one.side.copy(h.x); one.hx = (s.x1 - s.x0) / 2; one.hz = (s.z1 - cut) / 2; one.hy = (t - lo) / 2; one.pos.copy(h.pos).addScaledVector(h.x, (s.x0 + s.x1) / 2).addScaledVector(h.z, (cut + s.z1) / 2).addScaledVector(h.y, (t + lo) / 2); fn(one);
      }
    },
    cars: (p, reach, _time, fn) => { for (const t of this.close) if (t.d < reach + 30 && t !== this.aboard?.train && t !== this.left?.train && (t.line.mode === 'rail' || t.line.mode === 'tram')) { const m = MAKES[t.line.mode]; for (const k of t.cars) if (k.pos.distanceTo(p) < reach) fn(k.pos, k.fwd, k.up, t.v, m.hw, m.high, m.long / 2); } },
  };
}
