import * as THREE from 'three';
import { TAU, clamp, lerp, saturate } from '../core/math';
import { Rng } from '../core/rng';
import type { CivDef } from '../universe/civ';
import type { ShipClass } from './hulls';
import type { PlanetBody } from './planet';
import type { Station } from './station';

/**
 * The background of a busy system: closed loops that hundreds of ships run round for ever. Where each
 * one is follows from the clock alone, so nobody has to fly them; `Traffic` draws them as lights and
 * small hulls, and puts a real ship in the place of any that comes near.
 */

export interface LaneShip {
  /** Place in the timetable, 0 to 1 round the loop. */
  u: number;
  /** Metres behind that place, for ships in convoy: they hold distance, not time. */
  gap: number;
  /** Off the centre line, sideways and up. */
  x: number; y: number;
  cls: ShipClass; variant: number; seed: number; convoy: boolean;
  /** The real ship standing in for this one. */
  held: boolean;
  /** Whether it was in normal space when last looked at: -1 not known. */
  was: number;
}

/** Where `Lane.place` puts its answer. Lane axes: system space, or the planet's own for a lane that turns with it. */
export const spot = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, /** 1 here, 0 in warp. */ w: 1 };

/** A corner of a loop, and whether ships are there to be seen. */
interface Knot { p: THREE.Vector3; w: number }
/** Somewhere to be slow: full speed is only reached well away from it. */
interface Slow { p: THREE.Vector3; r: number; v: number }

const ACCEL = 24;
const V = () => new THREE.Vector3();

export class Lane {
  readonly ships: LaneShip[] = [];
  /** Seconds round. */
  T = 1;
  private n = 0;
  private P = new Float64Array(0);
  /** `up` is square to the loop, so ships turn flat round its bends. Over a planet it is simply up. */
  constructor(readonly body: PlanetBody | null, readonly up: THREE.Vector3) {}

  route(knots: Knot[], slow: Slow[], vmax: number) {
    const c = new THREE.CatmullRomCurve3(knots.map((k) => k.p), true, 'centripetal'), M = knots.length * 90, at: THREE.Vector3[] = [], when = new Float64Array(M + 1);
    for (let i = 0; i <= M; i++) at.push(c.getPoint((i % M) / M, V()));
    const pace = (p: THREE.Vector3) => slow.reduce((v, s) => Math.min(v, Math.sqrt(s.v * s.v + 2 * ACCEL * Math.max(0, p.distanceTo(s.p) - s.r))), vmax);
    for (let i = 1; i <= M; i++) when[i] = when[i - 1]! + at[i]!.distanceTo(at[i - 1]!) / ((pace(at[i]!) + pace(at[i - 1]!)) / 2);
    this.T = when[M]!;
    this.n = Math.round(clamp(this.T * 1.4, 160, 4000));
    this.P = new Float64Array(this.n * 4);
    // Even steps in time, so a look-up is one multiply.
    for (let i = 0, j = 0; i < this.n; i++) {
      const t = (i / this.n) * this.T;
      while (j < M - 1 && when[j + 1]! < t) j++;
      const f = (t - when[j]!) / Math.max(when[j + 1]! - when[j]!, 1e-6), a = at[j]!, b = at[j + 1]!, q = ((j + f) / M) * knots.length, k = Math.floor(q);
      this.P.set([lerp(a.x, b.x, f), lerp(a.y, b.y, f), lerp(a.z, b.z, f), lerp(knots[k % knots.length]!.w, knots[(k + 1) % knots.length]!.w, q - k)], i * 4);
    }
  }

  private look(t: number) {
    const { n, P } = this, h = (((t / this.T) % 1) + 1) % 1 * n, i = Math.floor(h), f = h - i, a = ((i + n - 1) % n) * 4, b = (i % n) * 4, c = ((i + 1) % n) * 4, d = ((i + 2) % n) * 4, f2 = f * f, f3 = f2 * f;
    const w0 = (-f3 + 2 * f2 - f) / 2, w1 = (3 * f3 - 5 * f2 + 2) / 2, w2 = (-3 * f3 + 4 * f2 + f) / 2, w3 = (f3 - f2) / 2;
    const q = n / this.T / 2, v0 = (-3 * f2 + 4 * f - 1) * q, v1 = (9 * f2 - 10 * f) * q, v2 = (-9 * f2 + 8 * f + 1) * q, v3 = (3 * f2 - 2 * f) * q;
    spot.x = P[a]! * w0 + P[b]! * w1 + P[c]! * w2 + P[d]! * w3; spot.vx = P[a]! * v0 + P[b]! * v1 + P[c]! * v2 + P[d]! * v3;
    spot.y = P[a + 1]! * w0 + P[b + 1]! * w1 + P[c + 1]! * w2 + P[d + 1]! * w3; spot.vy = P[a + 1]! * v0 + P[b + 1]! * v1 + P[c + 1]! * v2 + P[d + 1]! * v3;
    spot.z = P[a + 2]! * w0 + P[b + 2]! * w1 + P[c + 2]! * w2 + P[d + 2]! * w3; spot.vz = P[a + 2]! * v0 + P[b + 2]! * v1 + P[c + 2]! * v2 + P[d + 2]! * v3;
    spot.w = saturate((P[b + 3]! + (P[c + 3]! - P[b + 3]!) * f) * 1.6 - 0.3);
  }
  /** Fills in `spot` for one ship. */
  place(s: LaneShip, time: number) {
    const t = time + s.u * this.T;
    this.look(t);
    let v = Math.hypot(spot.vx, spot.vy, spot.vz) || 1;
    if (s.gap) { this.look(t - s.gap / v); v = Math.hypot(spot.vx, spot.vy, spot.vz) || 1; }
    const dx = spot.vx / v, dy = spot.vy / v, dz = spot.vz / v;
    if (this.body) this.up.set(spot.x, spot.y, spot.z).normalize();
    const u = this.up;
    // Sideways is course cross up; up again is sideways cross course.
    let sx = dy * u.z - dz * u.y, sy = dz * u.x - dx * u.z, sz = dx * u.y - dy * u.x;
    const l = Math.hypot(sx, sy, sz) || 1;
    // Room to spread out once clear of the station.
    const k = s.convoy || this.body ? 1 : 1 + v / 700, X = s.x * k, Y = s.y * k;
    sx /= l; sy /= l; sz /= l;
    spot.x += sx * X + (sy * dz - sz * dy) * Y;
    spot.y += sy * X + (sz * dx - sx * dz) * Y;
    spot.z += sz * X + (sx * dy - sy * dx) * Y;
  }
  /** Closest the loop comes to a point, for keeping other things off it. */
  gap(p: THREE.Vector3) {
    let d = Infinity;
    for (let i = 0; i < this.n; i++) d = Math.min(d, Math.hypot(this.P[i * 4]! - p.x, this.P[i * 4 + 1]! - p.y, this.P[i * 4 + 2]! - p.z));
    return d;
  }
}

/** A lane that is only worked out once someone is close enough to see it. */
export interface Route { at: THREE.Vector3; reach: number; body: PlanetBody | null; make: (() => Lane) | null; lane: Lane | null }

const HEAVY = [['hauler', 5], ['freighter', 3.5], ['barge', 3], ['courier', 2.5], ['shuttle', 1]] as const, LIGHT = [['courier', 4], ['shuttle', 4], ['freighter', 1.5]] as const, ORBIT = [['freighter', 3], ['hauler', 3], ['courier', 4], ['barge', 1.5]] as const;

function crew(lane: Lane, rng: Rng, n: number, mix: readonly (readonly [ShipClass, number])[], wide: number, convoys: number) {
  const one = (u: number, gap: number, x: number, y: number, cls: ShipClass, convoy: boolean, variant = rng.int(0, 1)) =>
    lane.ships.push({ u, gap, x, y, cls, variant: cls === 'interceptor' || cls === 'capital' ? 0 : variant, seed: rng.seed(), convoy, held: false, was: -1 });
  for (let i = 0; i < n; i++) {
    // Loose traffic keeps off the middle, which is for convoys.
    const a = rng.range(0, TAU), r = wide * rng.range(0.5, 1);
    one((i + (wide > 2e3 ? rng.gauss() * 1.4 : rng.range(-0.55, 0.55))) / n, 0, Math.cos(a) * r, Math.sin(a) * r * 0.7, rng.weighted(mix), false);
  }
  const from = rng.next();
  for (let c = 0; c < convoys; c++) {
    const u = from + (c + rng.range(-0.2, 0.2)) / convoys, k = rng.int(3, 7), ore = rng.chance(0.3), guard = rng.int(1, 2), side = rng.chance(0.5) ? 1 : -1;
    for (let i = 0; i < k; i++) one(u, i * 470 + rng.range(-35, 35), rng.range(-22, 22), rng.range(-16, 16), ore ? 'barge' : 'hauler', true);
    for (let i = 0; i < guard; i++) one(u, i ? (k - 1) * 470 - 60 : -160, (i ? -side : side) * rng.range(190, 260), rng.range(40, 90), 'interceptor', true);
  }
}

/** Every lane in a settled system. `busy` is 0 to 1. */
export function planRoutes(civ: CivDef, planets: PlanetBody[], stations: Station[], rng: Rng): Route[] {
  const routes: Route[] = [], busy = civ.traffic;
  if (!civ.faction) return routes;
  const add = (at: THREE.Vector3, reach: number, body: PlanetBody | null, make: (r: Rng) => Lane) => { const seed = rng.seed(); routes.push({ at, reach, body, lane: null, make: () => make(new Rng(seed)) }); };
  const k = (p: THREE.Vector3, w = 1): Knot => ({ p, w });
  /** Turning round in front of a station: which way out, which way across, square to both. */
  const gate = (st: Station, dir: THREE.Vector3, r: Rng) => {
    const d = dir.clone().applyQuaternion(st.quat.clone().invert());
    // The way into the hall belongs to people docking.
    if (d.z > 0.2) d.z = 0.2 - (d.z - 0.2) * 0.4;
    d.y += r.range(-0.3, 0.3);
    d.normalize().applyQuaternion(st.quat);
    const n = V().set(r.range(-0.5, 0.5), 1, r.range(-0.5, 0.5)).normalize(), e = V().crossVectors(d, n).normalize();
    n.crossVectors(e, d).normalize();
    return { d, e, n, r: st.radius * 1.2 + 900 };
  };
  /** Knots of that turn, coming in on one side and leaving on the other. */
  const turn = (st: Station, g: ReturnType<typeof gate>): Knot[] => ([[5200, 1500], [1900, 1150], [450, 800], [0, 0], [450, -800], [1900, -1150], [5200, -1500]] as const).map(([a, b]) => k(st.pos.clone().addScaledVector(g.d, g.r + a).addScaledVector(g.e, b)));
  const slowAt = (st: Station): Slow => ({ p: st.pos, r: st.radius * 1.2 + 1700, v: 135 });
  const every = lerp(26, 9, busy) * Math.max(1, Math.sqrt(stations.length / 3));

  stations.forEach((st, i) => {
    const home = planets[st.def.planet]!, R = home.def.radius, down = home.pos.clone().sub(st.pos).normalize();
    // To the world below, round under the clouds' edge, and back.
    add(st.pos, R * 2, null, (r) => {
      const g = gate(st, down, r), u = down.clone().negate(), low = R * 1.09 + 24e3, on = (a: number, rad: number) => home.pos.clone().addScaledVector(u, Math.cos(a) * rad).addScaledVector(g.e, Math.sin(a) * rad), l = new Lane(null, g.n);
      const mid = st.pos.distanceTo(home.pos);
      l.route([...turn(st, g), k(on(-0.09, lerp(mid, low, 0.35))), k(on(-0.3, lerp(mid, low, 0.8))), k(on(-0.24, low)), k(on(0, low)), k(on(0.24, low)), k(on(0.3, lerp(mid, low, 0.8))), k(on(0.09, lerp(mid, low, 0.35)))], [slowAt(st), { p: home.pos, r: low + 4e3, v: 700 }], 2600);
      crew(l, r, clamp(Math.round(l.T / every), 8, 90), HEAVY, 420, 1 + Math.round(busy * 2));
      return l;
    });
    // Out to where ships may warp, in the direction of wherever they are going.
    const away = [...stations.filter((q) => q !== st && q.def.planet !== st.def.planet).map((q) => q.pos), ...planets.filter((p) => p !== home).map((p) => p.pos)];
    for (let j = 0, n = busy > 0.45 ? 2 : 1; j < n; j++) add(st.pos, 260e3, null, (r) => {
      const to = away.length ? away[(i + j * 3) % away.length]!.clone().sub(st.pos).normalize() : V().set(r.range(-1, 1), 0.2, r.range(-1, 1)).normalize();
      // Not through the planet, nor on top of the lane beside this one.
      if (to.dot(down) > 0.45) to.addScaledVector(down, -1.3 * to.dot(down));
      to.y += j ? -0.35 : 0.3;
      const g = gate(st, to.normalize(), r), l = new Lane(null, g.n), far = r.range(150e3, 230e3), bow = r.range(-0.09, 0.09), out = (a: number, b: number, w = 1) => k(st.pos.clone().addScaledVector(g.d, g.r + a).addScaledVector(g.e, b + bow * a * (a / far)).addScaledVector(g.n, bow * a * 0.4), w);
      l.route([...turn(st, g), out(far * 0.3, -3200), out(far * 0.7, -4600), out(far, -5200), out(far + 3e3, -5200, 0), out(far + 9e3, 0, 0), out(far + 3e3, 5200, 0), out(far, 5200), out(far * 0.7, 4600), out(far * 0.3, 3200)], [slowAt(st)], 2600);
      crew(l, r, clamp(Math.round(l.T / every), 8, 80), HEAVY, 420, 1 + Math.round(busy * 2));
      return l;
    });
    // Next door.
    stations.slice(i + 1).filter((q) => q.pos.distanceTo(st.pos) < 4e6).slice(0, 2).forEach((q) => add(st.pos.clone().add(q.pos).multiplyScalar(0.5), st.pos.distanceTo(q.pos), null, (r) => {
      const d = q.pos.clone().sub(st.pos), L = d.length();
      d.divideScalar(L);
      const a = gate(st, d, r), b = gate(q, d.clone().negate(), r), l = new Lane(null, a.n), mid = st.pos.clone().add(q.pos).multiplyScalar(0.5);
      const near = planets.reduce((m, p) => (p.pos.distanceTo(mid) / p.def.radius < m.pos.distanceTo(mid) / m.def.radius ? p : m), home), off = mid.clone().sub(near.pos), clear = near.def.radius * 1.5;
      if (off.length() < clear) off.setLength(clear); 
      mid.copy(near.pos).add(off);
      b.e.copy(a.e).addScaledVector(b.d, -a.e.dot(b.d)).normalize().negate();
      const wide = Math.min(L * 0.02, 6e3);
      l.route([...turn(st, a), k(mid.clone().addScaledVector(a.e, -wide)), ...turn(q, b), k(mid.clone().addScaledVector(a.e, wide))], [slowAt(st), slowAt(q)], 2600);
      crew(l, r, clamp(Math.round(l.T / every), 8, 90), HEAVY, 420, 1 + Math.round(busy * 2));
      return l;
    }));
  });

  for (const b of planets) {
    const R = b.def.radius, cities = b.def.type === 'city' ? 99 : b.def.cities.length, docks = stations.some((s) => s.def.planet === b.def.id);
    if (!cities && !docks) continue;
    // Rings of light round the worlds where people live.
    const rings = cities > 9 ? 4 : cities > 2 ? 2 : 1;
    for (let j = 0; j < rings; j++) add(b.pos, R * 1.4, null, (r) => {
      const n = V().set(r.range(-0.7, 0.7) * (j ? 1 : 0.4), 1, r.range(-0.7, 0.7) * (j ? 1 : 0.4)).normalize(), l = new Lane(null, j % 2 ? n.clone().negate() : n), e = V().crossVectors(n, V().set(1, 0, 0)).normalize(), f = V().crossVectors(e, n), rad = R * (1.1 + j * 0.055 + r.range(0, 0.03)) + 20e3;
      l.route(Array.from({ length: 16 }, (_, i) => { const a = ((j % 2 ? -i : i) / 16) * TAU; return k(b.pos.clone().addScaledVector(e, Math.cos(a) * rad).addScaledVector(f, Math.sin(a) * rad)); }), [], r.range(2600, 3800));
      crew(l, r, Math.round(cities > 9 ? 110 : (14 + 12 * Math.min(cities, 5)) * (0.4 + busy)), ORBIT, 2600, 2);
      return l;
    });
    // Streams climbing out of the towns. They turn with the ground.
    const t = b.terrain;
    if (!t) continue;
    const sites = t.cityWorld ? Array.from({ length: 9 }, () => { const y = rng.range(-0.75, 0.75), a = rng.range(0, TAU), q = Math.sqrt(1 - y * y); return { x: Math.cos(a) * q, y, z: Math.sin(a) * q, big: 5000 }; }) : [...t.cities].sort((p, q) => q.radius - p.radius).slice(0, 6).map((c) => ({ x: c.x, y: c.y, z: c.z, big: c.radius }));
    for (const c of sites) add(b.pos, R * 1.3, b, (r) => {
      const u = V().set(c.x, c.y, c.z), e = V().set(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).cross(u).normalize(), f = V().crossVectors(u, e), h = R + Math.max(t.height(c.x, c.y, c.z), 0), l = new Lane(b, f);
      const at = (x: number, y: number, z: number) => k(u.clone().multiplyScalar(h + y + (x * x) / (2 * R)).addScaledVector(e, x).addScaledVector(f, z));
      l.route([at(-1400, 1150, -500), at(0, 950, 0), at(1500, 1250, 420), at(9e3, 5200, 1300), at(34e3, 24e3, 3e3), at(80e3, 62e3, 5e3), at(118e3, 88e3, 1e3), at(116e3, 92e3, -7e3), at(74e3, 66e3, -8e3), at(26e3, 25e3, -5e3), at(3e3, 7200, -2600), at(-3400, 2400, -1500)], [{ p: u.clone().multiplyScalar(h + 1000), r: 2600, v: 120 }], 1900);
      crew(l, r, Math.round(lerp(8, 30, busy) * (0.6 + c.big / 9000)), LIGHT, 170, 0);
      return l;
    });
  }
  return routes;
}
