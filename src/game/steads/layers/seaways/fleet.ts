import * as THREE from 'three';
import { clamp, damp, hex, lerp, saturate, smoothstep, type Rgb } from '../../../../core/math';
import { Rng, hash32 } from '../../../../core/rng';
import { spend } from '../../../../core/spare';
import { CrashFx, Puff } from '../../../../render/crashfx';
import { ACT, Crowd, type Walkers } from '../../../../render/crowd';
import { FxFollow } from '../../../../render/life-mesh';
import type { PlanetBody } from '../../../../render/planet';
import { Glints } from '../../../../render/stationkit';
import { drawShip, liveryOf, type Drawn } from '../../../../render/steads/seaways-hull';
import { Wakes, WindSheet, shipMaterials, shipUniforms } from '../../../../render/steads/seaways-mat';
import { cultureOf } from '../../../../universe/culture';
import { PEOPLES, PEOPLE_IDS, kinCast, type PeopleId } from '../../../../universe/peoples';
import { PEOPLE_SHIPS, fixOf, fresh, shipsNear, vesselOf, windAt, type Fix, type Line, type Seaways, type ShipKind } from '../../../../universe/seaways';
import { Decks, SPEC, deckY, type Post, type Spec } from '../../../../universe/seaways-ships';
import type { Ctx } from '../../../field';
import { sea, swell } from '../../../swimming';

type V3 = THREE.Vector3;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), d = V(), e1 = V(), e2 = V(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), X = V(1, 0, 0), Z = V(0, 0, 1), Y = V(0, 1, 0), M = new THREE.Matrix4();
/** How far off a ship is drawn, in full, at all, and how far she throws a shadow. */
const FINE = 230, SEEN = 5200, CAST = 130, FOLK = 90;

/** One ship, whoever steers her. `pos` is where the sea would come to on her middle line; `quat` turns her own axes (bow -z, starboard +x) to the planet's. */
export class Vessel {
  readonly f: Spec; readonly decks: Decks; readonly pos = V(); readonly quat = new THREE.Quaternion(); private readonly inv = new THREE.Quaternion(); readonly head = V(0, 0, 1); readonly up = V(0, 1, 0);
  /** Metres a second, metres gone, turning per metre, canvas 0 to 1. */ speed = 0; gone = 0; turn = 0; sail = 1; /** Extra lean, radians to starboard, and how high she stands out of the water. */ lean = 0; rise = 0;
  /** Where she is by the timetable, if she has one. */ readonly fix: Fix | null; readonly u = shipUniforms(0.3); readonly people: PeopleId | null;
  readonly group = new THREE.Group(); private near: Drawn | null = null; private far: Drawn | null = null; private mats: ReturnType<typeof shipMaterials> | null = null; private meshes: THREE.Mesh[] = []; private heel = 0; private roll = 0; private dist = 1e9; private set = false; private old = V(); private phase: number; private smokes = 0; private spray = 0; private light: Rgb; private low = false;
  /** Shot at, sunk, or otherwise not feeling well. */ hull = 1; sinking = 0; /** She does not carry on by herself: somebody has the helm. */ free: boolean; crew: readonly Post[]; /** Whoever stands about on her is angry. */ angry = false; /** Downed hands, by number. */ readonly down = new Map<number, number>(); /** Somebody turns to look, or sings out: number, and until when. */ gesture: { i: number; till: number } | null = null;
  constructor(readonly key: string, readonly kind: ShipKind, readonly seed: number, readonly name: string, private body: PlanetBody, readonly line: Line | null = null, readonly i = 0, people: PeopleId | null = null) {
    this.f = SPEC[kind]; this.decks = new Decks(this.f); this.fix = line ? fresh() : null; this.free = !line; this.phase = (seed % 628) / 100; this.crew = this.f.crew; const r = new Rng(seed ^ 0x77); this.people = people && r.chance(0.8) ? people : r.chance(0.5) ? r.pick(PEOPLE_IDS) : null; this.light = r.weighted([[[1, 0.66, 0.32], 5], [[1, 0.5, 0.2], 2], [[0.75, 0.95, 0.8], 1], [[0.6, 0.8, 1], kind === 'foil' ? 9 : 0.5]] as const) as unknown as Rgb;
  }
  get radius() { return this.decks.reach; }
  get fine() { return !!this.near; } get drawnFar() { return !!this.far; } /** Nothing left to draw of her at this distance. */ work2 = false; get lampHue() { return this.light; } get cloth(): Rgb { const C = this.body.def, c = cultureOf(C).colours; return hex(c[this.seed % c.length]!).map((x) => x * 0.6) as Rgb; }
  /** Ship's axes and back. */ to(p: V3, out: V3) { return out.copy(p).sub(this.pos).applyQuaternion(this.inv); } from(x: number, y: number, z: number, out = V()) { return out.set(x, y, z).applyQuaternion(this.quat).add(this.pos); }
  deck(x: number, z: number, out = V()) { let y = deckY(this.f, z); for (const r of this.f.raised ?? []) if (z > r.z0 && z < r.z1 && Math.abs(x - (r.x ?? 0)) < (r.w ?? 9)) y = r.y; return this.from(x, y, z, out); }
  /** Whether feet at `p` are on her, and not merely near her. */
  aboard(p: V3) { if (p.distanceToSquared(this.pos) > (this.radius + 12) ** 2) return false; const l = this.to(p, d); return l.y > deckY(this.f, l.z) - 1.2 && l.y < this.f.tall && this.decks.over(l.x, l.z, 0.25); }
  /** Puts her somewhere. `dir` a unit vector, `head` level. */
  place(dir: V3, head: V3, dt: number, wave: number, wind: V3, blow: number) {
    const R = this.body.def.radius, f = this.f, t = sea.t; this.up.copy(dir); const first = !this.set; this.set = true; this.old.copy(this.pos); const yaw = a.copy(this.head).cross(head).dot(dir); this.head.copy(head); this.pos.copy(dir).multiplyScalar(R);
    const went = first ? 0 : Math.min(40, this.pos.distanceTo(this.old)); this.gone += went; if (went > 0.01 && dt > 0) this.turn += (clamp(yaw / Math.max(0.05, went), -0.03, 0.03) - this.turn) * damp(1.5, dt);
    const right = e1.copy(head).cross(dir).normalize(), half = f.L * 0.33, H = (x: number, z: number) => swell(b.copy(this.pos).addScaledVector(right, x).addScaledVector(head, -z), t, wave), h0 = H(0, -half), h1 = H(0, half), hl = H(-f.B * 0.5, 0), hr = H(f.B * 0.5, 0), soft = 1 / (1 + f.L * 0.045);
    const swing = Math.sin(t * 6.28 / f.roll + this.phase) * (0.018 + 0.03 * wave) * (0.5 + 0.5 * Math.sin(t * 0.13 + this.phase)) * (this.speed > 1 ? 1 : 0.35) * (1.25 - f.L * 0.018), pitch = Math.atan((h0 - h1) / (2 * half)) * 1.4 + Math.sin(t * 6.28 / (f.roll * 1.35) + this.phase * 2) * 0.012 * wave * saturate(this.speed / 5) * (1.4 - f.L * 0.02);
    const side = wind.dot(right), want = clamp(side * (blow / 9) * this.sail * f.heel * 1.15 + this.lean + clamp(this.turn * this.speed * this.speed * 0.03, -0.1, 0.1) * (f.kind === 'foil' ? 2.4 : -0.6), -0.62, 0.62); this.heel += (want - this.heel) * (first ? 1 : damp(1.5, dt)); this.roll = this.heel + swing + Math.atan((hl - hr) / f.B) * 0.5 * soft;
    const lift = f.kind === 'foil' ? 2.1 * smoothstep(7, 14, this.speed) : 0; this.rise += (lift - this.rise) * (first ? 1 : damp(0.8, dt)); this.pos.addScaledVector(dir, (h0 + h1 + hl + hr) * 0.25 + this.rise - this.sinking);
    M.makeBasis(right, dir, a.copy(head).negate()); this.quat.setFromRotationMatrix(M).multiply(q.setFromAxisAngle(X, pitch + (this.sinking > 0 ? -this.sinking * 0.05 : 0))).multiply(q.setFromAxisAngle(Z, -this.roll)); this.inv.copy(this.quat).invert();
    // Sails go out to leeward: further the further aft the wind is.
    const fore = wind.dot(head), off = Math.atan2(side, fore), lee = Math.sign(side || 1), A = Math.abs(off), run = 1 - saturate((A - 0.3) / 2.1), u = this.u, full = this.sail * saturate(blow / 7) * lerp(0.25, 1, smoothstep(2.95, 2.4, A)), boom = lee * lerp(0.16, 1.35, run), k = first ? 1 : damp(1.6, dt); if (!this.free || !this.hand) { u.uBoom.value += (boom * (this.sail > 0.05 ? 1 : 0) - u.uBoom.value) * k; u.uFill.value += (lee * full - u.uFill.value) * k; u.uLuff.value = smoothstep(2.35, 2.9, A) * this.sail; }
    u.uBrace.value += (-clamp(off * 0.42, -0.75, 0.75) * (this.sail > 0.05 ? 1 : 0) - u.uBrace.value) * k; u.uSet.value = this.sail; u.uTime.value = t % 4000; u.uFlag.value = Math.atan2(wind.dot(right) * blow, -(wind.dot(head) * blow - this.speed)); u.uSpin.value -= went / 2.1;
  }
  /** Whoever steers sees to the sails as well. */ hand = false;
  /** Draws her as the distance asks. True once there is nothing left to do. */
  private job: Generator<void, Drawn> | null = null; private jobLow = false;
  work(dist: number): boolean {
    this.dist = dist; const low = dist > FINE && !this.near; if (!this.mats) { this.mats = shipMaterials(this.body.lit, this.detail!, this.u); }
    if (low ? this.far : this.near) return true; if (!this.job || this.jobLow !== low) { this.jobLow = low; const L = liveryOf(this.seed, this.kind, cultureOf(this.body.def).colours, this.light); this.u.uWorn.value = L.worn; this.job = drawShip(this.kind, L, this.seed, low); }
    const r = this.job.next(); if (!r.done) return false; this.job = null; if (low) this.far = r.value; else this.near = r.value; this.dress(); return true;
  }
  detail: THREE.Texture | null = null;
  private dress() {
    for (const m of this.meshes) m.removeFromParent(); this.meshes = []; const D = this.near && (this.dist < FINE * 1.25 || !this.far) ? this.near : this.far; if (!D || !this.mats) return; this.low = D === this.far; const h = new THREE.Mesh(D.hull, this.mats.hull), r = new THREE.Mesh(D.rig, this.mats.rig); r.customDepthMaterial = this.mats.shade; this.group.add(h, r); this.meshes = [h, r]; this.shadows();
  }
  private shadows() { const on = this.dist < CAST; for (const m of this.meshes) { m.castShadow = on; m.receiveShadow = this.dist < 400; } }
  /** Where she is drawn, and by which pattern. */
  show(dist: number) { this.dist = dist; this.group.position.copy(this.pos); this.group.quaternion.copy(this.quat); if (this.near && this.far && this.low !== dist > FINE * 1.25) this.dress(); if (this.meshes[0] && this.meshes[0].castShadow !== dist < CAST) this.shadows(); }
  puffs(dt: number, P: CrashFx, patch: (p: V3, out: V3) => V3, dir: (v: V3, out: V3) => V3, wind: V3) {
    const f = this.f, v = this.speed, near = this.dist < 420; if (!near) return; const at = (x: number, y: number, z: number) => patch(this.from(x, y, z, a), b), W = dir(wind, e2);
    if (f.engine >= 1 && f.kind !== 'foil' && (v > 0.4 || this.fix?.state === 'moored') && (this.smokes -= dt) < 0) { this.smokes = v > 1 ? 0.13 : 0.6; const s = f.kind === 'paddle' ? [0, 8.9, -0.9] : f.kind === 'tramp' ? [0, 10.9, 10.9] : [0, 6.3, 4]; at(s[0]!, s[1]!, s[2]!); P.put(Puff.Smoke, b.x, b.y, b.z, W.x * 4.2 + Math.random() - 0.5, 1.7 + Math.random(), W.z * 4.2 + Math.random() - 0.5, 1.15 + Math.random() * 0.7, 1.35); }
    if (v > 3 && this.dist < 160) { this.spray += dt * v * (f.kind === 'foil' ? 3.5 : 1) * 0.55 * (0.5 + f.wash); let n = 0; while (this.spray > 1 && n++ < 5) { this.spray -= 1; const s = Math.random() < 0.5 ? -1 : 1, foil = f.kind === 'foil' && this.rise > 1; at(s * (foil ? 1.6 : 0.25 + Math.random() * f.B * 0.16), 0.15 - this.rise * (foil ? 1 : 0), foil ? (Math.random() < 0.5 ? -5 : 7) : -f.L * (0.48 - Math.random() * 0.08)); const fw = dir(this.head, d); const r = e1.set(fw.z, 0, -fw.x).multiplyScalar(-s); P.put(Puff.Water, b.x, b.y, b.z, fw.x * v * 0.75 + r.x * (1 + v * 0.22) , 0.8 + Math.random() * v * 0.22 * (0.4 + f.wash), fw.z * v * 0.75 + r.z * (1 + v * 0.22), 1.3 + Math.random() * 1.6, 0.8); } }
  }
  dispose() { this.group.removeFromParent(); this.mats?.dispose(); for (const D of [this.near, this.far]) if (D) { D.hull.dispose(); D.rig.dispose(); } this.near = this.far = null; this.job = null; }
}

/** Every ship there is to see from here, kept where the timetable says or wherever whoever has them puts them, and everybody on them. */
export class Fleet {
  readonly ships = new Map<string, Vessel>(); private wait = 0; readonly wakes: Wakes; readonly sheet: WindSheet; readonly puffs: CrashFx; readonly glints: Glints; private shine: FxFollow; private crowd: Crowd | null = null; private folk = new THREE.Group(); private people: Walkers; private t = { value: 0 };
  /** What a squall puts on top. */ extraBlow = 0;
  readonly origin = V(); readonly turn = new THREE.Quaternion(); private back = new THREE.Quaternion(); private laid = false; readonly wind = V(1, 0, 0); blow = 8; night = 0; /** What lamps come to just now. */ glare = 0; readonly windSeed: number; private most: number; /** The ship the player stands on. */ on: Vessel | null = null; private spot = V(); /** More lights, and more people, from whoever has some: patch metres. */ extra: ((g: Glints, k: number) => void)[] = [];
  constructor(readonly body: PlanetBody, readonly c: Ctx, readonly wave: number) {
    this.wakes = new Wakes(c.world, body); this.sheet = new WindSheet(c.world, body); this.puffs = new CrashFx(c.world, body); this.glints = new Glints(90, c.world.pipe.depthUniforms as never, this.t); this.shine = new FxFollow(body.group); this.shine.add(this.glints.mesh); c.world.fx.add(this.shine); body.group.add(this.folk); this.windSeed = (body.def.seed % 1000) / 37;
    const n = (this.most = c.world.quality === 'low' ? 14 : 22); this.people = { count: 0, pos: new Float32Array(n * 3), dir: new Float32Array(n * 3), up: new Float32Array(n * 3), speed: new Float32Array(n), seed: new Uint32Array(n), scale: new Float32Array(n).fill(1), uniform: new Float32Array(n * 3), trim: new Float32Array(n * 3), cast: new Uint8Array(n), act: new Float32Array(n * ACT), tumble: new Float32Array(n * 5) };
  }
  get R() { return this.body.def.radius; }
  /** Planet axes to the patch the specks and the people are on, and back. */
  readonly patch = (p: V3, out: V3) => out.copy(p).sub(this.origin).applyQuaternion(this.back); readonly way = (v: V3, out: V3) => out.copy(v).applyQuaternion(this.back);
  private lay(p: V3) { if (this.laid && p.distanceToSquared(this.origin) < 420 ** 2) return; this.laid = true; this.origin.copy(p).setLength(this.R); this.turn.setFromUnitVectors(Y, a.copy(p).normalize()); this.back.copy(this.turn).invert(); this.puffs.lay(this.origin, this.turn); this.puffs.floor = 0; this.folk.position.copy(this.origin); this.folk.quaternion.copy(this.turn); this.glints.mesh.position.copy(this.origin); this.glints.mesh.quaternion.copy(this.turn); }
  add(v: Vessel) { v.detail = this.c.world.tex.detail; this.ships.set(v.key, v); this.body.group.add(v.group); return v; }
  remove(v: Vessel) { if (this.on === v) this.on = null; this.ships.delete(v.key); v.dispose(); }
  /** The ship a line has under a number, whether or not she is in sight. */
  get(W: Seaways, line: Line, i: number) { const k = `${line.id}:${i}`; let v = this.ships.get(k); if (!v) { const s = vesselOf(line, i), people = W.ports[line.legs[0]!.from]!.s.people, own = people && PEOPLE_SHIPS[people], kind = own && line.trade === 'ferry' && i % 3 === 0 && SPEC[own].L > 20 ? own : s.kind; v = this.add(new Vessel(k, kind, s.seed, s.name, this.body, line, i, people)); } return v; }
  update(dt: number, W: Seaways | null) {
    const c = this.c, near = c.near, t = c.time; this.lay(near); this.t.value = t % 4000; const up = a.copy(near).normalize(), high = near.length() - this.R;
    this.blow = windAt(near, t, this.windSeed, this.wind) + this.extraBlow; const s = b.copy(up).applyQuaternion(this.body.quat).dot(this.body.sunDir); this.night = 1 - smoothstep(-0.06, 0.14, s); this.glare = this.night * clamp(1.5 * (0.6 / Math.max(1e-3, c.world.pipe.exposure)) ** 1.45, 0.16, 1.6);
    if (W && (this.wait -= dt) < 0) { this.wait = 1; const want = new Set<string>(); if (high < 4000) for (const { line, i } of shipsNear(W, up, SEEN, t)) { want.add(`${line.id}:${i}`); this.get(W, line, i); } for (const v of [...this.ships.values()]) if (v.line && !want.has(v.key) && v !== this.on) this.remove(v); }
    // Whoever stands on one goes where she goes, and looks where she turns.
    const w = c.walker, feet = c.feet && !c.room ? c.feet : null; if (this.on && (!feet || !this.ships.has(this.on.key) || !this.on.aboard(feet) && !c.riding)) this.on = null; if (feet && !this.on) for (const v of this.ships.values()) if (v.aboard(feet)) { this.on = v; break; }
    const on = this.on; if (on && w) { on.to(w.pos, this.spot); e1.copy(on.head); }
    for (const v of this.ships.values()) {
      if (v.line && W) { const o = v.speed; fixOf(W, v.line, v.i, t, v.fix!); v.speed = v.fix!.speed; void o; v.sail += (v.fix!.sail - v.sail) * (Math.abs(v.fix!.sail - v.sail) > 0.9 ? 1 : damp(1.2, dt)); windAt(a.copy(v.fix!.dir).multiplyScalar(this.R), t, this.windSeed, d); v.place(v.fix!.dir, v.fix!.head, dt, this.wave, d.clone(), this.blow); }
    }
    if (on && w && !c.riding) this.carry(on, w.pos, e1);
    this.drawn(dt);
  }
  /** After somebody has moved the ship the player is on. `was` is which way she pointed. */
  carry(on: Vessel, p: V3, was: V3) { on.from(this.spot.x, this.spot.y, this.spot.z, p); const yaw = Math.atan2(a.copy(was).cross(on.head).dot(on.up), was.dot(on.head)); if (Math.abs(yaw) < 0.3 && Math.abs(yaw) > 1e-6) this.c.walker?.jolt(0, yaw); }
  /** The player's place on the ship they are on, for a ship that is moved by something else than the timetable. */
  hold(on: Vessel, go: () => void) { const w = this.c.walker, here = this.on === on && !!w && !this.c.riding; if (here) { on.to(w.pos, this.spot); e2.copy(on.head); const was = e2.clone(); go(); this.carry(on, w.pos, was); } else go(); }
  private drawn(dt: number) {
    const c = this.c, near = c.near, t = c.time, G = this.glints, k = this.glare; this.wakes.begin(t, this.origin); G.reset(); let best: Vessel | null = null, bd = 1e9;
    for (const v of this.ships.values()) { const dist = v.pos.distanceTo(near); v.show(dist); v.u.uNight.value = this.glare; if (!v.work2 && dist < bd) { best = v; bd = dist; } v.work2 = v.fine || (dist > FINE && v.drawnFar); if (dist < 2400 && v.sinking < 1) this.wakes.add(a.copy(v.pos).setLength(this.R + 0.02), v.head, v.f.L * 0.94, v.f.B * 0.5, v.speed, v.f.kind === 'foil' ? lerp(1, 0.55, saturate(v.rise / 2)) * v.f.wash : v.f.wash, v.gone, v.turn); v.puffs(dt, this.puffs, this.patch, this.way, this.wind); if (k > 0.02 && dist < 3800 && v.sinking < 1) for (const [x, y, z, p] of v.f.lamps) { this.patch(v.from(x, y, z, a), b); const l = v.lampHue; G.add(b.x, b.y, b.z, 1.5 * p, l[0] * 2.6 * k * p, l[1] * 2.6 * k * p, l[2] * 2.6 * k * p); } }
    if (best) { const v = best; spend(2.2, () => v.work(bd)); }
    this.wakes.end(); for (const f of this.extra) f(G, k); G.flush(); this.puffs.update(dt, this.body.def.gravity); const high = near.length() - this.R; this.sheet.lay(t, near, this.wind, this.blow, this.R, this.sea ? saturate(1.4 - high / 120) * (this.night > 0.9 ? 0.6 : 1) : 0); this.crew(dt);
  }
  /** Whether there is open water round the player, so that the wind has something to draw on. */ sea = false;
  /** Of crew and passengers, the nearest. */
  private crew(dt: number) {
    const c = this.c, near = c.near, P = this.people, list: { v: Vessel; n: number; p: Post; d: number }[] = []; for (const v of this.ships.values()) { const dist = v.pos.distanceTo(near) - v.radius; if (dist > FOLK || v.sinking > 2) continue; v.crew.forEach((p, n) => { if (p.guest && (v.fix?.state === 'moored' ? (hash32(v.seed, n, v.fix.leg) & 3) === 0 : (hash32(v.seed, n) & 3) === 0)) return; list.push({ v, n, p, d: v.deck(p.x, p.z, a).distanceToSquared(near) }); }); }
    if (!this.crowd) { if (!list.length) return; this.crowd = new Crowd(c.world, this.body.lit, this.folk, this.most); } if (!list.length && !P.count) return;
    list.sort((x, y) => x.d - y.d); const n = (P.count = Math.min(this.most, list.length)), T = c.time, eye = this.patch(near, V()); P.act!.fill(0); P.tumble!.fill(0);
    for (let i = 0; i < n; i++) {
      const { v, n: no, p, d: far } = list[i]!, seed = hash32(v.seed, 0xcafe, no), r = seed % 1000 / 1000, sway = Math.sin(T * 0.9 + r * 9) * 0.06, bob = Math.sin(T * 1.9 + r * 6), down = v.down.get(no), o = i * ACT, A = P.act!; this.patch(v.deck(p.x + sway * 0.3, p.z, a), b).toArray(P.pos, i * 3); this.way(a.set(0, 1, 0).applyQuaternion(v.quat).lerp(v.up, 0.65).normalize(), b).toArray(P.up, i * 3);
      let face = p.a + sway; a.set(Math.sin(face), 0, -Math.cos(face)).applyQuaternion(v.quat); const look = far < 20 && far > 0.2 && p.does !== 'haul' && p.does !== 'helm' && p.does !== 'mend' && c.feet; if (look || v.gesture?.i === no && v.gesture.till > T) { d.copy(near).sub(v.deck(p.x, p.z, e1)); d.addScaledVector(v.up, -d.dot(v.up)).normalize(); a.lerp(d, 0.9).normalize(); } face = 0; this.way(a, b).toArray(P.dir, i * 3);
      const kin = v.people && (seed >>> 4) % 5 ? v.people : PEOPLE_IDS[seed % PEOPLE_IDS.length]!, C = PEOPLES[kin]; P.cast![i] = v.angry ? 2 : kinCast(kin); P.seed[i] = seed; P.speed[i] = 0; P.scale![i] = 1; const own = p.guest ? C.cloth[seed % C.cloth.length]! : v.angry ? [0.06, 0.04, 0.04] : v.cloth; P.uniform!.set(own as Rgb, i * 3); P.trim!.set((v.angry ? [0.35, 0.04, 0.03] : C.cloth[(seed >>> 3) % C.cloth.length]!) as Rgb, i * 3);
      const hand = (x: number, y: number, z: number, X2: number, Y2: number, Z2: number, lean = 0) => { A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = 1; A[o + 4] = X2; A[o + 5] = Y2; A[o + 6] = Z2; A[o + 7] = 1; A[o + 9] = lean; };
      if (down !== undefined) { q2.setFromAxisAngle(X, -Math.PI / 2 * saturate((T - down) * 2.5)); P.tumble!.set([q2.x, q2.y, q2.z, q2.w, -0.66], i * 5); }
      else if (v.gesture?.i === no && v.gesture.till > T) { A[o] = 0.34 + Math.sin(T * 7) * 0.12; A[o + 1] = 1.92; A[o + 2] = -0.12; A[o + 3] = 1; }
      else if (p.does === 'helm') { const w = v.turn * 9 + Math.sin(T * 0.7 + r) * 0.05; hand(0.26, 1.12 + w, -0.42, -0.26, 1.12 - w, -0.42); } else if (p.does === 'haul' && v.sail > 0.02 && v.sail < 0.98) hand(0.05, 1.5 + bob * 0.25, -0.35, -0.05, 1.2 + bob * 0.25, -0.38, 0.1 - bob * 0.14); else if (p.does === 'haul') hand(0.2, 1.02, -0.4, -0.2, 1.05 + bob * 0.04, -0.4, 0.14);
      else if (p.does === 'mend') { A[o + 8] = 0.9; hand(0.12 + bob * 0.05, 0.95, -0.36, -0.12, 0.92 - bob * 0.03, -0.38, 0.2); } else if (p.does === 'look') { A[o] = 0.1; A[o + 1] = 1.66; A[o + 2] = -0.2; A[o + 3] = Math.sin(T * 0.23 + r * 6) > 0.1 ? 1 : 0; } else if (p.does === 'sit') A[o + 8] = 2;
    }
    this.crowd.update(dt, T, P, eye);
  }
/** What there is to stand on and bump into. Two ships pass through each other in a narrow harbour mouth, and whoever has a ticket for one is not to come out on the other. */
  private felt(): Iterable<Vessel> { const on = this.on; return on?.line && on.fix && on.fix.state !== 'moored' ? [on] : this.ships.values(); }
  collide(p: V3, r: number) { for (const v of this.felt()) { if (p.distanceToSquared(v.pos) > (v.radius + r) ** 2) continue; const l = v.to(p, a), y = l.y, to = v.decks.shove(l.x, y, l.z, r); if (to) v.from(to[0], y, to[1], p); } }
  floor(p: V3, skip: Vessel | null = null) { let h = -Infinity; for (const v of this.felt()) { if (v === skip || p.distanceToSquared(v.pos) > (v.radius + 3) ** 2) continue; const l = v.to(p, a), f = v.decks.floor(l.x, l.y + 0.05, l.z); if (f > -Infinity) h = Math.max(h, v.from(l.x, f, l.z, b).length() - this.R); } return h; }
  ceiling(p: V3, skip: Vessel | null = null) { let h = Infinity; for (const v of this.felt()) { if (v === skip || p.distanceToSquared(v.pos) > v.radius ** 2) continue; const l = v.to(p, a), f = v.decks.S.ceiling(l.x, l.y, l.z); if (f < Infinity) h = Math.min(h, v.from(l.x, f, l.z, b).length() - this.R); } return h; }
  blocked(p: V3, skip: Vessel | null = null) { for (const v of this.felt()) { if (v === skip || p.distanceToSquared(v.pos) > v.radius ** 2) continue; const l = v.to(p, a); if (v.decks.inside(l.x, l.y, l.z)) return true; } return false; }
  dispose() { for (const v of [...this.ships.values()]) this.remove(v); this.wakes.dispose(); this.sheet.dispose(); this.puffs.dispose(); this.c.world.fx.remove(this.shine); this.glints.dispose(); this.crowd?.dispose(); this.folk.removeFromParent(); }
}
