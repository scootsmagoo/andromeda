import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep, type Rgb } from '../../../core/math';
import { hash32 } from '../../../core/rng';
import { ACT, Crowd, type Walkers } from '../../../render/crowd';
import { CityTraffic } from '../../../render/citytraffic';
import { Trail } from '../../../render/motor/line';
import type { PlanetBody } from '../../../render/planet';
import { Seat } from '../../../render/seat';
import { metropole, type PlotAt } from '../../../universe/capital';
import { gates, pace, seek, type Path } from '../../../universe/capital/motor/course';
import type { CityLayout } from '../../../universe/citylayout';
import { hullOf } from '../../../universe/vans';
import type { Act, Ctx, Layer, Sight } from '../../field';
import type { Car } from '../../pileup';
import { cornerDir } from '../../towns/pursuit-path';
import { LOOSE, reignOf } from '../reign';

export type V3 = THREE.Vector3;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), p3: [number, number, number] = [0, 0, 0];

/** Something the player is in the middle of: a race, a fare, a chase. One at a time, and it is over the moment they leave the planet. */
export interface Run {
  update(dt: number): void; goal(): { title: string; step: string } | null; sights(): Sight[]; acts?(feet: V3): Act[];
  /** Takes everything of its own off the street. */ dispose(): void;
  /** What walking away from it is called, for whoever asks. */ readonly name: string; over: boolean;
}

/** What goes on in the streets of the Motor Mile and starts there: whichever job or race is on, and who drives about in a ward that has changed hands. */
export class Mile implements Layer {
  static here: Mile | null = null; run: Run | null = null; private asked = 0; private free = (w: string | null) => (w ? reignOf(this.c).grip(w as never) < LOOSE : false);
  constructor(readonly body: PlanetBody, public c: Ctx) { Mile.here = this; CityTraffic.free = this.free as typeof CityTraffic.free; }
  get L(): CityLayout | null { return this.c.city?.layout ?? null; }
  private had: { L: CityLayout; plots: readonly PlotAt[]; turn: number } | null = null;
  /** The map turned over, so that the front of a plot, which its `Place` has on its +z, is the line after its block: every `y` here and in `course.ts` is that way round. */
  private get map() { const L = this.L; if (!L) return null; if (this.had?.L !== L) { const M = metropole(L), turn = M ? M.y0 * 2 + 32 : 0; this.had = { L, turn, plots: M?.plots.map((p) => ({ ...p, cy: turn - p.cy - 1 })) ?? [] }; } return this.had; }
  get plots(): readonly PlotAt[] { return this.map?.plots ?? []; }
  plot(id: string) { return this.plots.find((p) => p.def.id === id) ?? null; }
  /** Where the player is, in whatever they are in. Planet axes. */ get at(): V3 { return this.c.cars.at?.pos ?? this.c.feet ?? this.c.near; }
  get car(): Car | null { return this.c.cars.at; }
  /** Somewhere on the map of streets, in blocks, and metres over the ground there. */
  spot(x: number, y: number, h = 0, out = V()): V3 { const L = this.L!, M = metropole(L)!; cornerDir(L.N, M.face, x, this.map!.turn - y, p3); out.set(p3[0], p3[1], p3[2]).normalize(); return out.multiplyScalar(this.body.def.radius + this.body.heightAt(out) + h); }
  /** Metres to a block. */ get block() { const L = this.L!; return (L.R * Math.PI) / 2 / L.N; }
  /** The street in front of a plot. */ door(p: PlotAt, h = 0) { return this.spot(p.cx + 0.5, p.cy + 1, h); }
  begin(r: Run) { this.run?.dispose(); this.run = r; }
  stop() { this.run?.dispose(); this.run = null; }
  update(dt: number, c: Ctx) { this.c = c; if (!this.run) return; if (!c.city?.traffic) { if ((this.asked += dt) > 2) this.stop(); return; } this.asked = 0; this.run.update(dt); if (this.run?.over) this.stop(); }
  goal() { return this.run?.goal() ?? null; }
  sights(): Sight[] { return this.run?.sights() ?? []; }
  acts(feet: V3): Act[] { return this.run?.acts?.(feet) ?? []; }
  dispose() { this.stop(); if (Mile.here === this) Mile.here = null; if (CityTraffic.free === (this.free as typeof CityTraffic.free)) CityTraffic.free = () => false; }

  // ---- Cars that go where they are told

  /** One more on the street, driven by somebody else. */
  cast(pos: V3, fwd: V3, seed: number, name: string, coat?: number): Car { const P = this.c.cars.pile, k = P.make(this.body, pos, fwd, seed, 1, 'law'); k.label = name; k.coat = coat; k.on = 1; k.body.kin = true; k.body.upright = true; P.add(k); return k; }
  /** Moves one there. */
  steer(k: Car, pos: V3, fwd: V3, v: number, dt: number) {
    const P = this.c.cars.pile, q = k.body, turn = Math.atan2(a.crossVectors(k.fwd, fwd).dot(b.copy(pos).normalize()), clamp(k.fwd.dot(fwd), -1, 1)) / Math.max(dt, 1e-3); k.bank += (clamp(-turn * 0.55, -0.9, 0.9) - k.bank) * damp(5, dt); const up = fwd.dot(b); k.nose += (Math.asin(clamp(up, -1, 1)) - k.nose) * damp(6, dt);
    k.pos.copy(pos); k.fwd.copy(fwd).addScaledVector(b, -up).normalize(); const o = P.patch.to(pos, a), x = o.x, y = o.y, z = o.z, f = P.patch.dir(k.fwd, a); q.kin = true; q.upright = true; q.place(x, y + hullOf(k.seed).mid, z); q.face(f.x, f.z); q.vx = f.x * v; q.vz = f.z * v; q.vy = up * v; q.wx = q.wy = q.wz = 0; q.awake = true;
  }
  /** Lets one go: it stands where it is, for anybody. */
  free2(k: Car) { k.body.kin = false; k.body.upright = true; k.body.vx = k.body.vy = k.body.vz = 0; k.is = 'left'; k.nose = 0; k.on = 0; k.body.wake(); if (!this.c.cars.left.includes(k)) this.c.cars.left.push(k); }
  off(k: Car) { const C = this.c.cars, i = C.left.indexOf(k); if (i >= 0) C.left.splice(i, 1); if (C.at !== k && C.pile.cars.includes(k)) C.pile.drop(k); }
  /** Puts the player's own somewhere, standing still. */
  set(k: Car, pos: V3, fwd: V3) { this.steer(k, pos, fwd, 0, 1); const q = k.body; q.kin = false; q.vx = q.vy = q.vz = 0; k.nose = k.bank = 0; q.wake(); this.c.cars.speed = 0; (this.c.cars as unknown as { aim: V3 }).aim.copy(k.fwd); }
}

/** A way through the streets as it lies on the planet: points, gates, and the light that shows it. Laid a bit at a time. */
export class Track {
  readonly pts: V3[] = []; gates: { pos: V3; fwd: V3; r: number; s: number; i: number }[] = []; trail: Trail | null = null; private at = 0;
  constructor(private M: Mile, readonly path: Path, private every: number, private tint: Rgb, private show = true) {}
  get ready() { return this.at >= this.path.n && (!this.show || !!this.trail); }
  step() {
    const p = this.path; if (this.at < p.n) { const end = performance.now() + 1.5; while (this.at < p.n && performance.now() < end) { const i = this.at++; this.pts.push(this.M.spot(p.x[i]!, p.y[i]!, p.h[i]!)); } return; }
    if (this.trail || !this.show) { if (!this.gates.length && this.every) this.gate(); return; } this.gate(); this.trail = new Trail(this.M.body.group, this.pts[0]!.clone(), this.pts, p.s, p.loop, this.gates, this.tint);
  }
  private gate() { this.gates = gates(this.path, this.every).map((s) => { const i = seek(this.path, s), pos = this.place(s, V()), low = this.path.h[i]! < 12; return { pos, fwd: this.dir(i, V()), r: low ? 7.5 : 11, s, i }; }); }
  dir(i: number, out: V3) { const n = this.pts.length, j = Math.min(n - 2, i); return out.copy(this.pts[j + 1]!).sub(this.pts[j]!).normalize(); }
  /** The place so many metres along. */
  place(s: number, out: V3, from = 0) { const p = this.path, i = seek(p, s, from), t = clamp((s - p.s[i]!) / Math.max(1e-3, p.s[i + 1]! - p.s[i]!), 0, 1); return out.lerpVectors(this.pts[i]!, this.pts[i + 1]!, t); }
  /** What a frame of the light is made of. */
  light(t: number, dt: number, s: number, next: number, last = false) { if (!this.trail) return; this.trail.dim = clamp(1.3 * (0.6 / this.M.c.world.pipe.exposure) ** 1.3, 0.12, 1.5); this.trail.update(t, dt, s, next, last); }
  dispose() { this.trail?.dispose(); this.trail = null; }
}

/** Somebody else's car on a track. */
export class Driver {
  s = 0; v = 0; i = 0; off = 0; /** Metres to the side of where it would be, to get round somebody, and no faster than this. */ dodge = 0; cap = 1e9; private pos = V(); private fwd = V(); private side = V(); private sway: number;
  constructor(private M: Mile, readonly car: Car, readonly T: Track, readonly lane: number, private seed: number) { this.sway = (seed % 628) / 100; this.off = lane; }
  /** A frame of driving: `top` and `grip` as `pace` has them, `k` how much of that they feel like. `s` goes on past the end of a lap. */
  drive(dt: number, t: number, top: number, grip: number, k: number, rise = 1) {
    const p = this.T.path, L = p.long, at = p.loop ? ((this.s % L) + L) % L : Math.min(L - 0.5, Math.max(0, this.s)); this.i = seek(p, at, this.i < p.n - 3 && p.s[this.i]! <= at + 20 ? this.i : 0);
    const want = Math.min(this.cap, pace(p, this.i, top, grip) * k); this.v += (want - this.v) * damp(want > this.v ? 0.75 : 2.4, dt); this.s += this.v * dt; this.hold(dt, t, at, rise);
  }
  hold(dt: number, t: number, at: number, rise = 1) {
    const T = this.T, up = this.side; T.place(at, this.pos, this.i); T.dir(this.i, a); if (this.fwd.lengthSq() < 0.1) this.fwd.copy(a); else this.fwd.lerp(a, damp(7, dt)).normalize();
    const w = this.lane + this.dodge + Math.sin(t * 0.6 + this.sway) * 1.1; this.off += (w - this.off) * damp(1.5, dt); up.copy(this.pos).normalize(); const r = this.pos.length() - (1 - rise) * (T.path.h[this.i]! - 0.35) + Math.sin(t * 0.8 + this.sway * 3) * 0.5 * rise + ((this.seed % 5) - 2) * 0.5 * rise; this.pos.addScaledVector(b.crossVectors(this.fwd, up).normalize(), this.off).setLength(r); this.M.steer(this.car, this.pos.clone(), this.fwd.clone(), this.v, dt);
  }
}

/** A few people standing at a kerb for somebody: a fare, or three printers in a hurry. */
export class Waiting {
  private crowd: Crowd; private w: Walkers; private seat: Seat; private group = new THREE.Group(); private t = 0; private eye = V(); hail = true;
  constructor(M: Mile, readonly pos: V3, private face: V3, n: number, seed: number) {
    const B = M.body, d = pos.clone().normalize(); this.M = M; this.seat = new Seat(B, d, pos.length() - B.def.radius); this.group.position.copy(this.seat.origin); this.group.quaternion.copy(this.seat.quat); B.group.add(this.group); this.crowd = new Crowd(M.c.world, B.lit, this.group, n);
    this.w = { count: n, pos: new Float32Array(n * 3), dir: new Float32Array(n * 3), up: new Float32Array(n * 3), speed: new Float32Array(n), seed: new Uint32Array(n), act: new Float32Array(n * ACT) }; const f = this.seat.dirLocal(face, V());
    for (let i = 0; i < n; i++) { const k = i - (n - 1) / 2, x = k * 1.1 * -f.z, z = k * 1.1 * f.x; this.w.pos.set([x, this.seat.ground(x, z), z], i * 3); this.w.dir.set([f.x, 0, f.z], i * 3); this.w.up.set([0, 1, 0], i * 3); this.w.seed[i] = hash32(seed, i); }
  }
  private M: Mile;
  update(dt: number) { this.t += dt; const A = this.w.act!, near = this.M.at.distanceToSquared(this.pos) < 260 * 260; this.group.visible = near; if (!near) return; for (let i = 0; i < this.w.count; i++) { const o = i * ACT; A.fill(0, o, o + ACT); if (this.hail && (i === 0 || this.w.count > 1)) { A[o] = 0.34 + Math.sin(this.t * 7 + i * 2) * 0.13; A[o + 1] = 1.95; A[o + 2] = -0.12; A[o + 3] = 1; } } this.seat.local(this.M.c.cars.at?.pos ?? this.M.c.near, this.eye); this.crowd.update(dt, this.t, this.w, this.eye); void this.face; }
  dispose() { this.crowd.dispose(); this.group.removeFromParent(); }
}
/** The kerb by a place on the grid: a spot on the pavement and the way to the road. */
export function kerb(M: Mile, x: number, y: number, alongX: boolean, off = 8.6): { pos: V3; road: V3 } { const m = M.block, d = off / m, pos = alongX ? M.spot(x, y - d) : M.spot(x - d, y), mid = M.spot(x, y), road = mid.clone().sub(pos); road.addScaledVector(b.copy(pos).normalize(), -road.dot(b)).normalize(); return { pos, road }; }
export const metres = (d: number) => (d < 950 ? `${Math.max(5, Math.round(d / 5) * 5)} m` : `${(d / 1000).toFixed(1)} km`);
export const mark = (key: string, pos: V3, label: string, from: V3, up = 5): Sight => ({ key: `mile-${key}`, pos: pos.clone().addScaledVector(pos.clone().normalize(), up), label, sub: metres(pos.distanceTo(from)), css: '#ffb35c', job: true, edge: true });
export { lerp, smoothstep };
