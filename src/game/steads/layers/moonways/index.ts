import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep, type Rgb } from '../../../../core/math';
import { Rng, hash32 } from '../../../../core/rng';
import { roadMaterial, trails } from '../../../../render/outskirts-road';
import { openMaterial } from '../../../../render/openkit';
import type { PlanetBody } from '../../../../render/planet';
import { Seat } from '../../../../render/seat';
import { Floating, Glints, hullUniforms, livery, type Kit } from '../../../../render/stationkit';
import { truckKit } from '../../../../render/steads/moonbase-marks';
import { SPAN, beamKit, carKit, debrisKit, legKit, mastKit, platformKit, yokeKit } from '../../../../render/steads/moonways';
import { PURPOSE, purposeOf, type Purpose } from '../../../../universe/moonbase';
import { along, arc, network, pace, profile, rideTime } from '../../../../universe/moonways';
import type { AndroidPose } from '../../../../render/android';
import type { Act, Ctx, Layer, Sight } from '../../../field';
import { lookQuat } from '../../../flight';
import type { Footing } from '../../../footing';
import type { Mount, Reins } from '../../../ride';
import { asSite, type Stead, type WorldLayer } from '../../kit';
import { bound, light } from '../../moonbase/bound';
import { COLOUR } from '../../moonbase/work';
import { memos } from '../../moonbase/base';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), d = V(), m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion();
/** From the middle of a base to where its line begins; spans drawn each way; and how far off the trucks keep. */
const OUT = 190, EACH = 16, SIDE = 16;

/** One line between two bases, along a great circle. `s` is metres from the first. */
class Line {
  readonly start = V(); readonly to = V(); readonly axis = V(); readonly long: number; h: Float64Array | null = null; private raw: Float64Array; private i = 0; readonly step = SPAN; /** Which end the carriage stands at. */ at: 0 | 1 = 0;
  constructor(readonly A: Stead, readonly B: Stead, readonly body: PlanetBody, readonly no: number) {
    const R = body.def.radius, all = arc(A.dir, B.dir) * R; this.axis.crossVectors(A.dir, B.dir).normalize(); this.start.copy(A.dir).applyAxisAngle(this.axis, OUT / R); this.to.crossVectors(this.axis, this.start).normalize(); const n = Math.max(6, Math.round((all - OUT * 2) / SPAN)); this.long = n * SPAN; this.raw = new Float64Array(n + 1);
  }
  dir(s: number, out: V3) { const t = s / this.body.def.radius; return out.copy(this.start).multiplyScalar(Math.cos(t)).addScaledVector(this.to, Math.sin(t)); }
  ahead(s: number, out: V3) { const t = s / this.body.def.radius; return out.copy(this.start).multiplyScalar(-Math.sin(t)).addScaledVector(this.to, Math.cos(t)); }
  /** Measures the ground, a bit at a time. True once it knows how high it is everywhere. */
  survey(ms: number): boolean { if (this.h) return true; const end = performance.now() + ms; while (this.i < this.raw.length) { const i = this.i, n = this.raw.length - 1; let g = this.body.heightAt(this.dir(i * this.step, a)); if (i === 0 || i === n) for (const e of [-7, 15, 30]) g = Math.max(g, this.body.heightAt(this.dir(i ? this.long - e : e, a))); this.raw[i] = g; this.i++; if ((this.i & 7) === 0 && performance.now() > end) return false; } this.h = profile(this.raw, this.step); return true; }
  ground(i: number) { return this.raw[clamp(i, 0, this.raw.length - 1)]!; }
  /** Height of the rail. */
  high(s: number) { const h = this.h!, t = clamp(s / this.step, 0, h.length - 1.001), i = Math.floor(t); return lerp(h[i]!, h[i + 1]!, t - i); }
  point(s: number, up: number, side: number, out: V3) { this.dir(s, out).multiplyScalar(this.body.def.radius + this.high(s) + up); return out.addScaledVector(this.axis, side); }
  /** Metres along it, and aside from it to the axis's side, of somewhere on the world. */
  where(p: V3): [number, number] { const R = this.body.def.radius; d.copy(p).normalize(); return [Math.atan2(d.dot(this.to), d.dot(this.start)) * R, Math.asin(clamp(d.dot(this.axis), -1, 1)) * R]; }
}

/** The carriage. Nobody drives it, which is why it is on time. */
class Ride implements Mount {
  readonly carried = true;
  readonly id = 'moonline'; readonly name = 'Moon line'; readonly parting = 'Step off'; readonly pos = V(); on = false; private line: Line | null = null; private t = 0; private back = false; private T = 30; private look = { yaw: 0, pitch: 0.1 }; private inside = false; done = false; private hum = 0; s = 0; private h = 0; private up = V(); private f = V();
  constructor(private w: Moonways) {}
  get speed() { const l = this.line; return l && !this.done ? (pace(this.t / this.T) * l.long) / this.T : 0; }
  get running() { return this.on && !this.done; }
  get fast() { return this.speed > 130; }
  board(l: Line, from: 0 | 1, c: Ctx) { this.line = l; this.back = from === 1; this.t = -2.2; this.T = rideTime(l.long); this.done = false; this.look.yaw = 0; this.look.pitch = 0.1; this.s = from ? l.long : 0; this.h = l.high(this.s); this.place(); if (c.ride(this)) { const to = from ? l.A : l.B; c.audio.lid(1, false); c.say(`Next stop: ${to.name}`, `${Math.round(l.long / 1000)} km, ${Math.round(this.T)} seconds. ${PURPOSE[purposeOf(l.body.def, to)].title}.`); } }
  taken(by: boolean) { this.on = by; if (!by) { this.w.parked(this.line!, this.s > this.line!.long / 2 ? 1 : 0); this.w.c.audio.screw(0); } }
  private place() { const l = this.line!; l.dir(this.s, this.pos).multiplyScalar(l.body.def.radius + this.h); l.ahead(this.s, this.f); if (this.back) this.f.negate(); const e = clamp(this.s + (this.back ? -40 : 40), 0, l.long), q = Math.abs(e - this.s) || 1; this.up.copy(this.pos).normalize(); this.f.addScaledVector(this.up, (l.high(e) - l.high(this.s)) / q).normalize(); }
  drive(dt: number, k: Reins, _on: Footing, c: Ctx) {
    const l = this.line!; this.look.yaw -= k.yaw; this.look.pitch = clamp(this.look.pitch - k.pitch, -0.9, 1); if (this.done) return; const was = this.t; this.t += dt; if (was < 0 && this.t >= 0) { c.audio.machine('beam', 0.8, 3); c.audio.horn(7, 0.5); } const e = along(this.t / this.T); this.s = this.back ? l.long * (1 - e) : l.long * e; /* At this pace a moment's lag is three hundred metres of hill, so it looks ahead by as much, and never goes under. */ const rate = this.fast ? 5 : 14, soon = clamp(this.s + ((this.back ? -1 : 1) * this.speed) / rate, 0, l.long); this.h += (l.high(soon) - this.h) * damp(rate, dt); this.h = Math.max(this.h, l.high(this.s) - 1.5, l.body.heightAt(l.dir(this.s, d)) + 3); this.place(); const v = this.speed; if ((this.hum -= dt) < 0 && v > 5) { this.hum = 1.1; c.audio.drone(36 + Math.min(24, v * 0.02), 0.22, 1.9); } if (v > 60) c.shake(Math.min(0.05, v * 0.00002));
    if (this.t >= this.T) { this.done = true; this.h = l.high(this.s); this.place(); c.audio.close(0.8); c.audio.chime(72, 0.7, 1.4); c.audio.chime(67, 0.7, 1.8); const to = this.back ? l.A : l.B; c.say(to.name, 'E steps off. Mind the gap: it is nine metres, slowly.'); c.done(asSite(to), 'seen'); }
  }
  view(out?: boolean) { if (out !== undefined) this.inside = !out; else this.inside = !this.inside; return !this.inside; }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing, _dt: number) {
    const u = this.up, f = a.copy(this.f).applyAxisAngle(u, this.look.yaw), r = b.crossVectors(f, u).normalize(); f.applyAxisAngle(r, -this.look.pitch); if (this.inside) pos.copy(this.pos).addScaledVector(u, 2.3).addScaledVector(this.f, 7); else { pos.copy(this.pos).addScaledVector(u, 4.2).addScaledVector(f, -17); const low = this.w.body.def.radius + this.w.body.heightAt(d.copy(pos).normalize()) + 1; if (pos.length() < low) pos.setLength(low); } lookQuat(f, u, quat); pos.applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat);
  }
  fov() { return 66 + Math.min(18, this.speed * 0.008); }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) { lookQuat(this.f, this.up, quat); pos.copy(this.pos).applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); pose.sit = 1; return false; }
  off(on: Footing) { const l = this.line!, p = l.point(this.s, 0.1, 0, V()), e = this.s > l.long / 2 ? 1 : 0; this.w.onto(l, e, -2.6, 0, p); void on; return p; }
  stuck() { return this.done || this.t < 0 ? null : 'Not until it stops'; }
  prompts(): [string, string][] { return this.done ? [] : [['V', this.inside ? 'Outside' : 'Inside']]; }
  gauges() { return null; }
}

/** A station: the platform at one end of a line, in axes of its own: +z goes out along the line, and the rail is at x nought. */
interface Stop { line: Line; end: 0 | 1; seat: Seat; mesh: THREE.Mesh[]; mast: V3; own: { dispose(): void }[]; work: Generator<void> | null }

/** What joins the bases of one moon: a line to ride, a road for the trucks, masts, somebody's old mistake, and lights that can be told apart from orbit. */
class Moonways implements Layer {
  private bases: Stead[] = []; private lines: Line[] | null = null; private wait = 0; private near: Line | null = null; private stops = new Map<string, Stop>(); private u: ReturnType<typeof hullUniforms>; private mat: THREE.Material; private bin: { dispose(): void }[] = []; private group = new THREE.Group(); private beam: THREE.InstancedMesh; private leg: THREE.InstancedMesh; private yoke: THREE.InstancedMesh; private car: THREE.Mesh; private trucks: THREE.Mesh[] = []; private laid = NaN; private ride = new Ride(this);
  private centre = V(); private sky: Floating; private stars: Glints; private loc = V(); private here: Floating; private spots: Glints; private road: THREE.Material | null = null; private wrecks = new Map<string, { m: THREE.Mesh; p: V3; s: Stead; g: THREE.BufferGeometry }>(); private cars = new Map<Line, 0 | 1>(); private slow = 0;
  constructor(readonly body: PlanetBody, public c: Ctx) {
    const w = c.world, L = livery(null); this.u = hullUniforms(w.tex.detail, L, null); this.mat = openMaterial(body.lit, this.u, { value: new THREE.Vector4(0.5, 0.48, 0.45, 0.06) }); const col: Rgb = [0.5, 0.16, 0.06], n = EACH * 2 + 1, inst = (k: Kit) => { const g = this.whole(k), m = new THREE.InstancedMesh(g, this.mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; this.bin.push(m); this.group.add(m); return m; };
    this.beam = inst(beamKit()); this.leg = inst(legKit()); this.yoke = inst(yokeKit(col)); this.car = new THREE.Mesh(this.whole(carKit(col)), this.mat); this.car.castShadow = true; for (let i = 0; i < (w.thrifty ? 2 : 4); i++) { const t = new THREE.Mesh(this.whole(truckKit(([[0.5, 0.3, 0.05], [0.12, 0.3, 0.4], [0.45, 0.42, 0.36], [0.4, 0.1, 0.06]] as Rgb[])[i]!, 1 + (i % 2))), this.mat); t.castShadow = true; this.trucks.push(t); body.group.add(t); } body.group.add(this.group, this.car); this.group.visible = this.car.visible = false; for (const t of this.trucks) t.visible = false;
    this.sky = new Floating(w, this.centre); this.stars = new Glints(260, w.pipe.depthUniforms, this.u.uTime!); this.sky.add(this.stars.mesh); this.here = new Floating(w, this.loc); this.spots = new Glints(160, w.pipe.depthUniforms, this.u.uTime!); this.here.add(this.spots.mesh); w.fx.add(this.sky); w.fx.add(this.here); this.bin.push(this.mat, this.stars, this.spots);
  }
  private whole(k: Kit) { const g = k.build(), w = new Float32Array(k.nv * 4); for (let i = 3; i < w.length; i += 4) w[i] = 1; g.setAttribute('aTorn', new THREE.BufferAttribute(w, 4)); this.bin.push(g); return g; }
  private get R() { return this.body.def.radius; }
  purpose(s: Stead): Purpose { return purposeOf(this.body.def, s); }
  parked(l: Line, e: 0 | 1) { this.cars.set(l, e); }

  // ---- Every frame

  update(dt: number, c: Ctx) {
    this.c = c; bound(c); const B = this.body; if (!this.lines) { if ((this.wait -= dt) > 0) return; this.wait = 1; const l = c.steads().filter((s) => s.kind === 'moonbase'); if (!l.length) return; this.bases = [...l].sort((p, q) => p.nth - q.nth); this.lines = network(this.bases, this.R).map((k, i) => new Line(this.bases[k.a]!, this.bases[k.b]!, B, i)); }
    const p = c.near, high = p.length() - this.R; this.u.uTime!.value = c.time % 3600; const dim = clamp(1.5 * (0.6 / c.world.pipe.exposure) ** 1.45, 0.16, 1.6); (this.u.uDim!.value as THREE.Color).setScalar(dim); this.centre.copy(B.pos); this.sky.quaternion.copy(B.quat); this.signs(dim);
    if ((this.slow -= dt) < 0) { this.slow = 0.3; this.choose(p, high); this.old(p, high); }
    const l = this.near, show = !!l?.h && !c.room; this.group.visible = this.car.visible = show; if (!show) { for (const t of this.trucks) t.visible = false; this.spots.reset(); this.spots.flush(); return; }
    for (const s of this.stops.values()) if (s.work && s.work.next().done) s.work = null;
    const at = this.ride.on ? this.ride.s : clamp(l.where(p)[0], 0, l.long); this.lay(l, at); this.stand(l, at); this.drive(l, at, dt); this.lamps(l, at, dim);
  }
  /** Which line matters just now, and its stations. */
  private choose(p: V3, high: number) {
    if (this.ride.on) return; let best: Line | null = null, bd = 2400; if (high < 6000) for (const l of this.lines!) { const [s, e] = l.where(p), q = Math.max(0, -s, s - l.long), D = Math.hypot(q, e); if (D < bd) { bd = D; best = l; } } if (best && !best.h && !best.survey(1.2)) { this.slow = 0; } if (best !== this.near) { this.near = best; this.laid = NaN; }
    for (const l of this.lines!) if (l.h) for (const e of [0, 1] as const) { const k = `${l.no}/${e}`, D = l.dir(e ? l.long : 0, a).distanceTo(b.copy(p).normalize()) * this.R, up = this.stops.get(k); if (!up && D < 1500 && high < 4000) this.stops.set(k, this.build(l, e)); else if (up && D > 2600) { this.pull(up); this.stops.delete(k); } }
  }
  private pull(s: Stop) { for (const m of s.mesh) this.body.group.remove(m); for (const q of s.own) q.dispose(); }
  private build(l: Line, end: 0 | 1): Stop {
    const s0 = end ? l.long : 0, dir = l.dir(s0, V()), h = l.high(s0), seat = new Seat(this.body, dir, h, 0), f = l.ahead(s0, V()); if (end) f.negate(); const t = seat.dirLocal(f, V()), turn = Math.atan2(t.x, t.z), S = new Seat(this.body, dir, h, turn), stop: Stop = { line: l, end, seat: S, mesh: [], mast: V(), own: [], work: null }, put = (k: Kit, x: number, y: number, z: number, r = 0) => { const g = k.build(), w = new Float32Array(k.nv * 4); for (let i = 3; i < w.length; i += 4) w[i] = 1; g.setAttribute('aTorn', new THREE.BufferAttribute(w, 4)); const m = new THREE.Mesh(g, this.mat); m.castShadow = m.receiveShadow = true; S.global(x, y, z, m.position); m.quaternion.copy(S.quat).multiply(q1.setFromAxisAngle(d.set(0, 1, 0), r)); this.body.group.add(m); stop.mesh.push(m); stop.own.push(g); return m; }, culture: Rgb = [0.5, 0.16, 0.06];
    put(platformKit(culture), 0, 0, 0); const mx = -46, mz = 150; put(mastKit(), mx, S.ground(mx, mz), mz, 0.7); stop.mast.copy(S.global(mx, S.ground(mx, mz) + 34.2, mz, V()));
    this.road ??= (() => { const m = roadMaterial(this.body, this.c.world.tex.detail, { value: 0 }); this.bin.push(m); return m; })(); const far = Math.min(380, l.long / 2), way: [number, number][] = []; for (let z = -24; z <= far; z += 40) way.push([SIDE, z]); const it = trails(S, this.body, S.ground, [{ way, half: 2.3 }, { way: [[-3.4, 24], [-10, 6], [-10, -30], [-3, -70], [0, -110]], half: 1.4 }, { way: [[SIDE, -24], [SIDE - 6, -60], [4, -96]], half: 2.1 }]), road = this.road;
    stop.work = (function* (w: Moonways) { let n = it.next(); while (!n.done) { yield; n = it.next(); } const g = new THREE.Mesh(n.value, road); g.position.copy(S.origin); g.receiveShadow = true; w.body.group.add(g); stop.mesh.push(g); stop.own.push(n.value); })(this); return stop;
  }
  /** Puts up the line for as far as anybody can see of it. */
  private lay(l: Line, s: number) {
    const i0 = Math.round(s / SPAN), n = l.h!.length - 1; this.loc.copy(this.group.position).applyQuaternion(this.body.quat).add(this.body.pos); this.here.quaternion.copy(this.body.quat); if (i0 === this.laid) return; this.laid = i0; l.point(i0 * SPAN, 0, 0, this.group.position); this.loc.copy(this.group.position).applyQuaternion(this.body.quat).add(this.body.pos); let k = 0, j = 0; const O = this.group.position, x = V(), y = V(), z = V(), p = V(), e = V();
    for (let i = Math.max(0, i0 - EACH); i <= Math.min(n, i0 + EACH); i++) {
      l.point(i * SPAN, 0, 0, p).sub(O); l.dir(i * SPAN, y); l.ahead(i * SPAN, z); x.crossVectors(y, z); const tall = Math.max(0.5, l.h![i]! - l.ground(i) + 2); m4.makeBasis(x, d.copy(y).multiplyScalar(tall), z).setPosition(a.copy(p).addScaledVector(y, -1.3)); this.leg.setMatrixAt(k, m4); m4.makeBasis(x, y, z).setPosition(p); this.yoke.setMatrixAt(k, m4); k++;
      if (i < n) { l.point((i + 1) * SPAN, 0, 0, e).sub(O).sub(p); const long = e.length(); z.copy(e).divideScalar(long); x.crossVectors(y, z).normalize(); y.crossVectors(z, x); m4.makeBasis(x, y, e).setPosition(p); this.beam.setMatrixAt(j++, m4); }
    }
    this.leg.count = this.yoke.count = k; this.beam.count = j; for (const m of [this.leg, this.yoke, this.beam]) m.instanceMatrix.needsUpdate = true;
  }
  private stand(l: Line, s: number) {
    const C = this.car; if (this.ride.on) { C.position.copy(this.ride.pos); l.ahead(this.ride.s, b); a.copy(this.ride.pos).normalize(); } else { const e = this.cars.get(l) ?? (s > l.long / 2 ? 1 : 0); if (!this.cars.has(l) || Math.abs(s - (e ? l.long : 0)) > 1400) this.cars.set(l, s > l.long / 2 ? 1 : 0); const at = (this.cars.get(l)! ? l.long : 0); l.point(at, 0, 0, C.position); l.ahead(at, b); a.copy(C.position).normalize(); }
    if (this.ride.on) { const e = Math.min(l.long, this.ride.s + 20), f = Math.max(0, this.ride.s - 20); b.addScaledVector(a, (l.high(e) - l.high(f)) / Math.max(1, e - f)).normalize(); } const x = V().crossVectors(a, b).normalize(); a.crossVectors(b, x); C.quaternion.setFromRotationMatrix(m4.makeBasis(x, a, b)); C.position.addScaledVector(a, 0.55);
  }
  /** Out a mile and a half from each base and home again, all day. */
  private drive(l: Line, s: number, _dt: number) {
    const end = s > l.long / 2 ? 1 : 0, reach = Math.min(1480, l.long / 2), off = end ? l.long - s : s, S = this.stops.get(`${l.no}/${end}`); this.trucks.forEach((t, i) => { t.visible = false; if (!S || off > reach + 300 || this.ride.fast) return; const P = reach * 2, u = (this.c.time * 9.5 + (i * P) / this.trucks.length + i * 37) % P, out = u < reach, z = out ? u : P - u, x = SIDE + (out ? 2.4 : -2.4) * smoothstep(0, 60, Math.min(z, reach - z)), y = S.seat.ground(x, z), q = S.seat.ground(x, z + 2) - S.seat.ground(x, z - 2); t.visible = true; S.seat.global(x, y + 0.05, z, t.position); a.set(0, out ? q : -q, out ? 4 : -4).normalize(); S.seat.dirGlobal(a, a); b.copy(t.position).normalize(); const X = V().crossVectors(b, a).normalize(); b.crossVectors(a, X); t.quaternion.setFromRotationMatrix(m4.makeBasis(X, b, a)); });
  }
  private lamps(l: Line, s: number, k: number) {
    const g = this.spots, O = this.group.position, put = (p: V3, size: number, c: Rgb, blink = 0) => g.add(p.x - O.x, p.y - O.y, p.z - O.z, size, c[0] * k, c[1] * k, c[2] * k, blink); g.reset(); const i0 = Math.round(s / SPAN), n = l.h!.length - 1; for (let i = Math.max(0, i0 - EACH); i <= Math.min(n, i0 + EACH); i++) for (const e of [-1.7, 1.7]) put(l.point(i * SPAN, 0.45, e, a), 1.1, [0.5, 1.1, 1.8], 2 + ((i * 0.13) % 1)); for (const t of this.trucks) if (t.visible) for (const e of [-0.75, 0.75]) put(a.set(e, 1, 3).applyQuaternion(t.quaternion).add(t.position), 1.7, [2.4, 2.1, 1.6]);
    for (const e of [-1, 1]) for (const z of [-6.3, 6.3]) put(a.set(e * 0.62, 0.8, z).applyQuaternion(this.car.quaternion).add(this.car.position), 2, z > 0 ? [2.4, 2.2, 1.8] : [2.2, 0.35, 0.15]); for (const q of this.stops.values()) if (q.line === l) { put(q.mast, 3, [3, 0.4, 0.2], 1.3); for (const z of [-6, 0, 6]) put(q.seat.global(-3.4, 3.2, z, a), 1.4, [2, 1.5, 0.9]); } g.flush();
  }
  /** Every base as it is known from a long way up: its colour, and how its lights stand. They keep their shape however far off one is. */
  private signs(k: number) {
    const g = this.stars, c = this.c, p = c.near, R = this.R; g.reset(); if (c.room) { g.flush(); return; } const sun = a.copy(this.body.sunDir).applyQuaternion(q1.copy(this.body.quat).invert()).clone(), m = memos(c);
    for (const s of this.bases) {
      const at = b.copy(s.dir).multiplyScalar(R + s.h + 14), D = at.distanceTo(p); if (D < 1300 || D > 9e6 || b.copy(p).sub(at).dot(s.dir) < 0) continue; at.copy(s.dir).multiplyScalar(R + s.h + 14); const night = 0.2 + 1.9 * clamp(0.5 - sun.dot(s.dir) * 4, 0, 1), P = PURPOSE[this.purpose(s)], w = clamp(D * 0.024, 55, 24e3), v = m[`${c.star}/${this.body.def.id}/${s.id}`]?.v, L = P.light, K = k * night * 2.6, e1 = V(0, 1, 0).cross(s.dir).normalize().applyAxisAngle(s.dir, s.turn), e2 = V().crossVectors(s.dir, e1), put = (x: number, z: number, blink = 0, size = 1, col: readonly number[] = L) => g.add(at.x + (e1.x * x + e2.x * z) * w, at.y + (e1.y * x + e2.y * z) * w, at.z + (e1.z * x + e2.z * z) * w, size * Math.max(8, D * 0.0045), col[0]! * K, col[1]! * K, col[2]! * K, blink);
      switch (P.shape) { case 'line': for (let i = 0; i < 12; i++) put((i - 5.5) / 4, 0, 2 + i / 12.01); break; case 'ring': for (let i = 0; i < 12; i++) put(Math.sin(i * 0.5236), Math.cos(i * 0.5236)); break; case 'cross': for (let i = -3; i <= 3; i++) { put(i / 2.5, 0); if (i) put(0, i / 2.5); } break; case 'star': for (let i = 0; i < 3; i++) for (let j = 1; j < 5; j++) put(Math.sin(i * 2.094) * j * 0.36, Math.cos(i * 2.094) * j * 0.36, j === 4 ? 1.2 : 0); break; case 'grid': for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) put(i * 0.7, j * 0.7); break; case 'twin': for (const e of [-0.55, 0.55]) for (let i = 0; i < 6; i++) put(e + Math.sin(i * 1.047) * 0.34, Math.cos(i * 1.047) * 0.34); break; case 'arc': for (let i = 0; i < 9; i++) put(Math.sin(i * 0.39 - 1.57), Math.cos(i * 0.39 - 1.57) - 0.4, i === 4 ? 1.1 : 0); }
      const col = v === undefined ? undefined : COLOUR[v]?.c; put(0, 0, 1.4, 1.6, col ?? L);
    }
    g.flush();
  }

  // ---- Somebody's old mistake

  /** One wreck near each base, far enough off to be a walk. */
  private old(p: V3, high: number) {
    for (const s of this.bases) { const D = b.copy(p).normalize().distanceTo(s.dir) * this.R, up = this.wrecks.get(s.id); if (up && (D > 2600 || high > 5000)) { this.body.group.remove(up.m); up.g.dispose(); this.wrecks.delete(s.id); } if (up || D > 1900 || high > 4000) continue; const r = new Rng(hash32(s.seed, 0xdeb)), S = new Seat(this.body, s.dir, s.h, s.turn), a0 = r.range(0, 6.28), d0 = r.range(300, 430), x = Math.sin(a0) * d0, z = Math.cos(a0) * d0, y = S.ground(x, z), k = debrisKit([0.34 + r.next() * 0.2, 0.2, 0.1], () => r.next()), g = k.build(), w = new Float32Array(k.nv * 4).fill(0); for (let i = 3; i < w.length; i += 4) w[i] = 1; g.setAttribute('aTorn', new THREE.BufferAttribute(w, 4)); const m = new THREE.Mesh(g, this.mat); m.castShadow = m.receiveShadow = true; S.global(x, y, z, m.position); m.quaternion.copy(S.quat); this.body.group.add(m); this.wrecks.set(s.id, { m, p: m.position.clone(), s, g }); return; }
  }

  // ---- For the walker

  /** From planet axes to a station's own. */
  onto(l: Line, e: 0 | 1, x: number, z: number, out: V3) { const s = this.stops.get(`${l.no}/${e}`); if (s) s.seat.global(x, 0.08, z, out); return out; }
  acts(f: V3): Act[] {
    const out: Act[] = [], c = this.c; for (const s of this.stops.values()) { s.seat.local(f, a); if (Math.abs(a.x) > 9 || Math.abs(a.z) > 12 || Math.abs(a.y) > 4) continue; const to = s.end ? s.line.A : s.line.B, here = (this.cars.get(s.line) ?? s.end) === s.end; out.push({ key: `line${s.line.no}${s.end}`, pos: s.seat.global(-2, 1, clamp(a.z, -5, 5), V()), reach: 2.6, label: here ? `Ride to ${to.name}` : 'Call the carriage', do: () => { if (here) { this.near = s.line; this.ride.board(s.line, s.end, c); } else { this.cars.set(s.line, s.end); c.audio.machine('wind', 1, 2); c.audio.chime(67, 0.8, 1); } } }); }
    for (const w of this.wrecks.values()) if (w.p.distanceTo(f) < 9) { const q = asSite(w.s); if (!c.has(q, 'wreck')) out.push({ key: `old${w.s.id}`, pos: w.p, reach: 4.5, label: 'Search the wreck', hold: 1.4, do: () => { c.done(q, 'wreck'); c.loot(q, 'wreck', 77, 'In the wreck'); c.read('Flight recorder', LAST[hash32(w.s.seed, 9) % LAST.length]!); } }); } return out;
  }
  sights(f: V3): Sight[] {
    const out: Sight[] = []; if (this.ride.on) return out; for (const s of this.stops.values()) { const D = s.seat.origin.distanceTo(f); if (D < 620 && D > 9) { const to = s.end ? s.line.A : s.line.B; out.push({ key: `stop${s.line.no}${s.end}`, pos: s.seat.global(-3, 4.6, 0, V()), label: 'Moon line', sub: `To ${to.name}, ${Math.round(s.line.long / 1000)} km`, css: 'var(--gold)' }); } } for (const w of this.wrecks.values()) { const D = w.p.distanceTo(f); if (D < 260 && D > 8) out.push({ key: `old${w.s.id}`, pos: V().copy(w.p).addScaledVector(a.copy(w.p).normalize(), 3), label: 'Wreckage', sub: `${Math.round(D / 10) * 10} m` }); } return out;
  }
  floor(p: V3) {
    let f = -Infinity; const l = this.near; if (l?.h && !this.ride.on) { const [s, e] = l.where(p); if (Math.abs(e) < 0.95 && s > 0 && s < l.long) { const h = l.high(s); if (p.length() - this.R > h - 0.7) f = h; } }
    for (const s of this.stops.values()) { s.seat.local(p, a); if (a.x < -5.7 || a.x > -1.1 || a.z < -7.1 || a.z > 43) continue; const y = a.z < 7 ? 0 : -(a.z - 7) * 0.25; if (a.y > y - 0.7) f = Math.max(f, s.seat.level - this.R + y); } return f;
  }
  collide(p: V3, r: number) { if (!this.near?.h || this.ride.on || this.car.position.distanceTo(p) > 9) return; a.copy(p).sub(this.car.position).applyQuaternion(q1.copy(this.car.quaternion).invert()); if (a.y > 2.6 || a.y < -1.6 || Math.abs(a.x) > 1.5 + r || Math.abs(a.z) > 6.4 + r) return; if (1.5 + r - Math.abs(a.x) < 6.4 + r - Math.abs(a.z)) a.x = Math.sign(a.x || 1) * (1.5 + r); else a.z = Math.sign(a.z || 1) * (6.4 + r); p.copy(a.applyQuaternion(this.car.quaternion).add(this.car.position)); }
  dispose() { light.on = false; if (this.ride.on) this.c.dismount(); for (const s of this.stops.values()) this.pull(s); for (const w of this.wrecks.values()) { this.body.group.remove(w.m); w.g.dispose(); } this.body.group.remove(this.group, this.car, ...this.trucks); this.c.world.fx.remove(this.sky); this.c.world.fx.remove(this.here); for (const q of this.bin) q.dispose(); }
}
const LAST = ['“Altitude four hundred. Lovely view. Altitude three hundred. You can see right into the. Altitude. Oh.”\n\nThe seat is empty and the straps are undone. There is a line of boot prints going to the base, and they are not in any hurry.', '“I am not lost. I know exactly where I am. I am here. It is the base that is in the wrong place.”\n\nPinned to the panel is a bill for towing, and under it, in the same hand, a thank-you note.', '“Instructor says flare at ten metres. Instructor says flare NOW. Instructor is no longer saying anything, he has his hands over his eyes.”\n\nBoth of them signed the nose cone afterwards.', '“Delivery for the base. Nobody is answering. I will leave it with a neighbour.”\n\nThere is no neighbour. There is a crater, and it signed for it.', '“If anybody finds this: I walked. It is a nice walk. Turn round now and then. It is better behind you.”'];

export default { suits: (d) => !d.atmosphere || d.type === 'ice', make: (body, c) => new Moonways(body, c) } satisfies WorldLayer;
