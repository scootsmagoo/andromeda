import * as THREE from 'three';
import { hash32 } from '../../core/rng';
import type { Coach, Halt } from '../../render/transit';
import type { Block } from '../../universe/citylayout';
import type { CityLook } from '../../universe/citylook';
import { MAKES, carOff, type Line, type Net } from '../../universe/transit';
import { cabin, floorIn, type Cabin, type Spot } from '../../universe/transitworks';
import type { Person, StreetLife } from '../streetlife';
import { EXTRA } from './transiterrands';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3();
/** One vehicle, all its carriages, and what it is about. `turn` counts every call it has ever made. */
export interface Train { net: Net; line: Line; k: number; cars: Coach[]; call: number; turn: number; standing: boolean; since: number; left: number; door: number; v: number; d: number; /** Who gets on at the next stop, once somebody has asked. */ plan: { turn: number; list: Boarder[] } | null }
interface Boarder { c: number; i: number; epi: number; spot: Spot; m: number }
/** Somebody with a journey to make. */
interface Fare { key: string; train: Train; c: number; i: number; p: Person; by: Boarder | null; /** On their way out: a walk of their own, in the platform's axes. */ out: { halt: Halt; path: number[]; s: number; long: number } | null; /** Something has happened to them. They are nobody's passenger now. */ loose: number; keep: boolean }

const cabins = new Map<string, Cabin>();
export const cabinOf = (m: Line['mode']) => { let c = cabins.get(m); if (!c) cabins.set(m, (c = cabin(m))); return c; };
/** Room for this many at once, and how far off they are worth having. */
const ROOM = 26, SIGHT = 80, up = V(), a = V(), b = V(), path: number[] = [], P = { x: 0, z: 0, dx: 0, dz: 0 };

/** Who is on a seat between two calls. A seat keeps somebody for a few stops, and who that is depends on nothing but the count. */
const stay = (l: Line, k: number, c: number, i: number) => 2 + (hash32(l.id * 64 + k, c, i) % 4), shift = (l: Line, k: number, c: number, i: number) => hash32(l.id, k * 8 + c, i, 5) % 5;
const epiOf = (l: Line, k: number, c: number, i: number, turn: number) => Math.floor((turn + shift(l, k, c, i)) / stay(l, k, c, i));
const taken = (n: Net, l: Line, k: number, c: number, i: number, epi: number) => (i * 7 + c) % 3 === 0 && hash32(n.key | 0, l.id * 64 + k, c * 64 + i, epi) % 100 < 46;

export class Passengers {
  private live = new Map<string, Fare>(); private street: StreetLife | null = null; private wait = 0;
  /** Seats that the player and whoever is with them have. */ mine: { train: Train; c: number; seats: Set<number> } | null = null;
  constructor(private lookOf: (n: Net) => CityLook | null, /** The block somebody got on beside, by station. */ private homeOf: (n: Net, station: number) => Block | null) {}
  get size() { return this.live.size; }

  update(dt: number, f: V3, trains: readonly Train[], halts: readonly Halt[], street: StreetLife | null) {
    if (street !== this.street) { this.live.clear(); this.street = street; }
    if (!street) return;
    street.reserve = trains.length || halts.length ? ROOM + EXTRA : 0;
    if ((this.wait -= dt) <= 0) { this.wait = 0.3; this.sort(f, trains, halts, street); }
    for (const q of this.live.values()) this.place(q, dt, halts, street, f);
  }
  private drop(q: Fare) { this.live.delete(q.key); q.p.aboard = false; q.p.sit = 0; this.street?.giveBack(q.p); }
  clear() { for (const q of [...this.live.values()]) this.drop(q); if (this.street) this.street.reserve = 0; }

  private sort(f: V3, trains: readonly Train[], halts: readonly Halt[], street: StreetLife) {
    for (const q of this.live.values()) q.keep = !!q.out || q.loose > 0;
    let room = ROOM - [...this.live.values()].filter((q) => q.keep).length;
    const want = (t: Train, c: number, i: number, epi: number, by: Boarder | null) => {
      const key = `${t.net.key}:${t.line.id}:${t.k}:${c}:${i}:${epi}`, had = this.live.get(key); if (had) { if (!had.keep) { had.keep = true; room--; } return; }
      if (room <= 0 || (this.mine && this.mine.train === t && this.mine.c === c && this.mine.seats.has(i))) return;
      const look = this.lookOf(t.net), seed = hash32(t.net.key | 0, t.line.id * 64 + t.k, c * 64 + i, epi, 9), l = t.line, from = l.calls[(((epi * stay(l, t.k, c, i) - shift(l, t.k, c, i)) % l.calls.length) + l.calls.length) % l.calls.length]!, p = look && street.lend(look, seed, this.homeOf(t.net, from.station)); if (!p) return;
      room--; p.idle = 255; this.live.set(key, { key, train: t, c, i, p, by, out: null, loose: 0, keep: true });
    };
    for (const t of [...trains].sort((p, q) => p.d - q.d)) {
      const l = t.line, seats = cabinOf(l.mode).seats, N = l.calls.length, h = halts.find((q) => q.net === t.net && q.line === l && q.call === t.call && q.d < SIGHT);
      if (t.d < SIGHT) for (let c = 0; c < t.cars.length; c++) for (let i = 0; i < seats.length; i++) {
        const now = t.standing ? t.turn : t.turn - 1, e = epiOf(l, t.k, c, i, now), was = epiOf(l, t.k, c, i, now - 1);
        if (e === was || !t.standing) { if (taken(t.net, l, t.k, c, i, e)) want(t, c, i, e, null); }
        else if (taken(t.net, l, t.k, c, i, was) && t.since < 2.4) want(t, c, i, was, null);
      }
      if (h && (t.standing || t.left < 50)) for (const by of this.plan(t, h)) if (t.standing || t.left < 50 - by.m * 5) want(t, by.c, by.i, by.epi, by);
      void N;
    }
    for (const q of [...this.live.values()]) if (!q.keep || (q.loose && (q.p.p.distanceTo(f) > 75 || (!q.p.hit && (q.loose += 0.3) > 40)))) this.drop(q);
  }
  /** Who gets on at the call it is at or coming to, and where each of them waits. */
  private plan(t: Train, h: Halt): Boarder[] {
    if (t.plan?.turn === t.turn) return t.plan.list;
    const l = t.line, m = MAKES[l.mode], seats = cabinOf(l.mode).seats, list: Boarder[] = [], free = h.W.spots.slice();
    for (let c = 0; c < m.cars; c++) for (let i = 0; i < seats.length; i++) {
      const e = epiOf(l, t.k, c, i, t.turn); if (e === epiOf(l, t.k, c, i, t.turn - 1) || !taken(t.net, l, t.k, c, i, e) || !free.length) continue;
      const z = -carOff(m, c); let best = 0; free.forEach((s, j) => { if (Math.abs(s.z - z) < Math.abs(free[best]!.z - z)) best = j; });
      list.push({ c, i, epi: e, spot: free.splice(best, 1)[0]!, m: list.length });
    }
    t.plan = { turn: t.turn, list }; return list;
  }

  private place(q: Fare, dt: number, halts: readonly Halt[], street: StreetLife, f: V3) {
    const { p, train: t } = q, m = MAKES[t.line.mode], cab = cabinOf(t.line.mode), seat = cab.seats[q.i]!, car = t.cars[q.c]!;
    if (p.hit) { q.loose ||= 1; p.aboard = false; p.sit = 0; return; }
    if (q.loose) { p.speed = 0; p.here = Math.min(1, p.here + dt * 2); return; }
    const door = m.doors.reduce((x, y) => (Math.abs(y - seat.z) < Math.abs(x - seat.z) ? y : x)), z0 = -carOff(m, q.c);
    if (q.out) {
      const o = q.out; o.s += dt * 1.45; const y = this.walk(o.path, o.s), h = o.halt; p.aboard = false; p.sit = 0; p.speed = 1.45; p.idle = 255;
      p.here = Math.min(1, (o.long - o.s) / 1.2); this.set(p, h.pos, h.x, h.y, h.z, P.x, this.level(h, P.x, P.z, y), P.z, P.dx, P.dz, dt);
      if (o.s >= o.long || h.d > SIGHT + 30) this.drop(q); return;
    }
    const epi = +q.key.slice(q.key.lastIndexOf(':') + 1), now = t.standing ? t.turn : t.turn - 1, here = epiOf(t.line, t.k, q.c, q.i, now), W = halts.find((h) => h.net === t.net && h.line === t.line && h.call === t.call);
    p.here = Math.min(1, p.here + dt * 1.5);
    if (t.standing && here > epi && W && t.since > 1.7 + (q.i % 5) * 0.4) {
      // Out, across the platform, and away.
      const R = W.W, way: number[] = [seat.x, z0 + seat.z, 0.1, z0 + (seat.z + door) / 2, 0.35, z0 + door + (q.i & 1 ? 0.3 : -0.3), m.plat.x0 + 0.9, z0 + door + (q.i & 1 ? 0.4 : -0.4)];
      if (t.line.mode === 'rail') { const top = R.slabs.find((s) => s.k === 'stair')!, x = (top.x0 + top.x1) / 2; way.push(m.plat.x0 + 1.6, -13.5, m.plat.x0 + 2, -17, x, -17, x, top.z1 - 2.8, x, top.z1 + 3); } else if (t.line.mode === 'tram') way.push(R.way[0] - 0.3, z0 + door * 0.5 + (q.i % 3) - 1); else way.push(m.plat.x0 + 1.6, 0, R.shafts[q.i & 1]!.x0 + 0.9, q.i & 1 ? 1.2 : -1.2);
      const long = this.measure(way); q.out = { halt: W, path: way, s: 0, long }; return;
    }
    if (q.by && t.turn === epi * stay(t.line, t.k, q.c, q.i) - shift(t.line, t.k, q.c, q.i) && W) {
      const { spot } = q.by, wait = t.standing ? t.since - 1.7 - q.by.m * 0.45 : -1;
      path.length = 0; path.push(spot.x, spot.z, m.plat.x0 + 0.75, z0 + door + (q.by.m & 1 ? 0.3 : -0.3), 0.35, z0 + door, 0.05, z0 + (door + seat.z) / 2, seat.x, z0 + seat.z);
      const long = this.measure(path), pace = Math.max(1.5, long / Math.max(2, m.dwell - 5.4 - q.by.m * 0.45)), s = wait * pace;
      if (s < long && (wait > 0 || !t.standing || t.since < 12)) {
        const y = W.W.slabs[0]!.t0; p.aboard = wait > 0; const scared = street.alarm && street.alarm.distanceTo(p.p) < 60;
        if (wait <= 0) { p.speed = 0; p.sit = spot.sit ? 3 : scared ? 2 : 0; p.idle = spot.sit ? 3 : [3, 2, 4, 0][q.i % 4]!; this.set(p, W.pos, W.x, W.y, W.z, spot.x, y, spot.z, spot.dx, spot.dz, dt); }
        else { this.walk(path, s); p.speed = pace; p.sit = 0; this.set(p, W.pos, W.x, W.y, W.z, P.x, P.x < m.hw ? 0 : y, P.z, P.dx, P.dz, dt); }
        return;
      }
    }
    p.aboard = true; p.speed = 0; p.sit = 3; p.idle = [3, 255, 4, 1][q.i % 4]!; a.copy(car.fwd).negate();
    this.set(p, car.pos, car.side, car.up, a, seat.x, 0, seat.z, seat.dx, seat.dz, 1); void f;
  }
  private level(h: Halt, x: number, z: number, _y: number) { if (x < MAKES[h.line.mode].hw + 0.05) return 0; const y = floorIn(h.W.slabs, x, 5, z); return y > -Infinity ? Math.max(y, -h.H) : -h.H; }
  /** Puts somebody at a place in a frame, facing (dx, dz) of it. */
  private set(p: Person, o: V3, x: V3, y: V3, z: V3, px: number, py: number, pz: number, dx: number, dz: number, dt: number) {
    p.p.copy(o).addScaledVector(x, px).addScaledVector(y, py).addScaledVector(z, pz); up.copy(p.p).normalize();
    b.set(0, 0, 0).addScaledVector(x, dx).addScaledVector(z, dz).addScaledVector(up, -b.dot(up)); if (b.lengthSq() < 1e-6) return; b.normalize();
    if (dt >= 1 || p.face.lengthSq() < 0.5 || p.face.dot(b) < -0.98) p.face.copy(b); else p.face.lerp(b, 1 - Math.exp(-9 * dt)).normalize(); p.home.copy(p.face);
  }
  private measure(w: readonly number[]) { let l = 0; for (let i = 2; i < w.length; i += 2) l += Math.hypot(w[i]! - w[i - 2]!, w[i + 1]! - w[i - 1]!); return l; }
  /** How far along a path of corners, into P. */
  private walk(w: readonly number[], s: number) {
    for (let i = 2; i < w.length; i += 2) { const dx = w[i]! - w[i - 2]!, dz = w[i + 1]! - w[i - 1]!, l = Math.hypot(dx, dz); if (s <= l || i === w.length - 2) { const u = l ? Math.min(1, s / l) : 1; P.x = w[i - 2]! + dx * u; P.z = w[i - 1]! + dz * u; if (l) { P.dx = dx / l; P.dz = dz / l; } return 0; } s -= l; }
    return 0;
  }
}
