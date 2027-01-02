import * as THREE from 'three';
import { clamp, type Rgb } from '../../../../core/math';
import { Rng, hash32 } from '../../../../core/rng';
import { CrashFx, Puff } from '../../../../render/crashfx';
import { ACT, Crowd, type Walkers } from '../../../../render/crowd';
import { PIRATES, buildHull } from '../../../../render/hulls';
import { Ground, type GroundSpec } from '../../../../render/life-ground';
import { SlowWork } from '../../../../render/life-mesh';
import { lampLight, openMaterial } from '../../../../render/openkit';
import type { PlanetBody } from '../../../../render/planet';
import { Seat } from '../../../../render/seat';
import { Floating, Glints, Kit, hullUniforms, livery, type HullUniforms } from '../../../../render/stationkit';
import { AIRSHIP, CART, airshipKit, cartKit, muleKit, rgb, tyreKit, wheelKit, type Paint } from '../../../../render/steads/economy-kit';
import { Steed } from '../../../../render/steed';
import { carries, pacesOf, type Tack } from '../../../../universe/beasts';
import { explorable } from '../../../../universe/sites';
import { properName } from '../../../../universe/names';
import { GUARDS, type GuardRank } from '../../../../universe/smallarms';
import type { Cls, Ware } from '../../../../universe/economy';
import { kinCast } from '../../../../universe/peoples';
import { PACE, due, freight, trips, type Trip } from '../../../../universe/economy-routes';
import type { GuardSpawn } from '../../../firefight';
import type { Act, Ctx, Layer, Sight } from '../../../field';
import type { Blow, Quarry, Target } from '../../../munitions';
import { V } from '../../../places/open';
import { Skirmish } from '../../../skirmish';
import { vehicle } from '../../../towns/outskirts-traffic';
import { Trade, earnGuild, feastSoon, ledgerOf, news, nowOf, rivalLine, settleBet, sleepOn, steadOf, tracksOf, type Told, type Tracks } from '../../economy';
import type { WorldLayer } from '../../kit';
import { openCity, openMarket } from '../../market';
import { regardOf } from '../../regard';
import { Train, type Part } from './train';
import { Ways, type Yard } from './ways';
import { AFTER, GONE, GREED, HAIL, HERE, LOAD, LOST, ROAD, SAFE, SCARE, WORRY, pick } from './words';

/** Everybody who is carrying something from one place to another: seen on the road, talked to, bought from, guarded, robbed, or ridden along with. Where they are is worked out (universe/economy-routes.ts); only the few near the player are ever drawn. */
type V3 = THREE.Vector3;
const a = V(), b = V(), X = V(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), ONE = V(1, 1, 1);
const SEE = 620, LOSE = 900, FLY = 5200, MOST = 3, BEASTS = 6, HEADS = 14, EARLY = 130;
/** Nobody in uniform: whoever was about. */
const rough = (rank: GuardRank, what: string, r: Rng) => ({ rank, as: { kind: GUARDS[rank], name: `${what} ${properName(r)}`, seed: r.int(1, 1e9) } });
/** How long that is, as anybody would say it. */
const span = (secs: number) => { const m = Math.max(1, Math.round(secs / 60)), h = Math.round(m / 60); return m < 90 ? `${m} ${m > 1 ? 'minutes' : 'minute'}` : h < 40 ? `${h} hours` : `${Math.round(h / 24)} days`; };
interface Job { train: Train; stage: 'walk' | 'fight' | 'done'; at: number; pay: number; seat: Seat | null; fight: Skirmish | null; told: boolean }

export class Caravans implements Layer {
  readonly R: number; readonly paint: Paint; readonly lean: boolean; readonly rich: boolean; readonly list: Train[] = []; private T: Tracks | null = null; ways: Ways | null = null; private work = new SlowWork();
  private u: HullUniforms; private iron: THREE.Material; private bin: { dispose(): void }[] = []; private forms = new Map<string, THREE.BufferGeometry>(); private wheels: THREE.InstancedMesh | null = null; private big: THREE.InstancedMesh | null = null;
  private crowd: Crowd; private folk: Walkers; private group = new THREE.Group(); private anchor = V(); private float: Floating; private sys = V(); private glints: Glints; private fx: CrashFx; private fxAt = V(1e12, 0, 0); private fxTurn = new THREE.Quaternion();
  private stable: Steed[] = []; private free: Steed[] = []; private spec: GroundSpec | null = null; private looked = 0; size = 1.4; reach = 1.1; girth = 0.5; walk = 1.9; gallop = 15; private wait = 0; private t = 0; private talk: Train | null = null; private job: Job | null = null; private raid: Skirmish | null = null; private raidAt = V(); private done = new Set<string>(); private bought = new Map<string, number>(); private lamps: PlanetBody['lamps'] = []; private shown = false; private tick = 0; wary = false; busy = false; private nag = 0; private gone = false; dark = false; private high = 0;
  constructor(readonly body: PlanetBody, public c: Ctx) {
    const w = c.world, d = body.def; this.R = d.radius; this.lean = w.lean < 1; this.rich = !this.lean && w.pipe.spec.samples > 1;
    this.paint = { a: [0.3, 0.08, 0.05], b: [0.5, 0.35, 0.12], c: [0.05, 0.16, 0.25] }; this.u = hullUniforms(w.tex.detail, livery(null), null); const r = d.palette.low; this.iron = openMaterial(body.lit, this.u, { value: new THREE.Vector4(r[0], r[1], r[2], d.type === 'ice' ? 0.3 : 0.12) }); this.bin.push(this.iron);
    body.group.add(this.group); this.crowd = new Crowd(w, body.lit, this.group, HEADS); const n = HEADS; this.folk = { count: 0, pos: new Float32Array(n * 3), dir: new Float32Array(n * 3), up: new Float32Array(n * 3), speed: new Float32Array(n), seed: new Uint32Array(n), scale: new Float32Array(n).fill(1), uniform: new Float32Array(n * 3), trim: new Float32Array(n * 3), cast: new Uint8Array(n), act: new Float32Array(n * ACT), tumble: new Float32Array(n * 5) };
    this.float = new Floating(w, this.sys); w.fx.add(this.float); this.glints = new Glints(90, w.pipe.depthUniforms, this.u.uTime!); this.float.add(this.glints.mesh); this.fx = new CrashFx(w, body); this.fx.dust.setRGB(r[0], r[1], r[2]); this.bin.push(this.crowd, this.glints, this.fx);
  }
  get clock() { return this.c.deals.p.clock; }
  whole = (k: Kit) => { const g = k.build(), n = new Float32Array(k.nv * 4); for (let i = 3; i < n.length; i += 4) n[i] = 1; g.setAttribute('aTorn', new THREE.BufferAttribute(n, 4)); return g; };
  private form(key: string, make: () => Kit) { let g = this.forms.get(key); if (!g) this.forms.set(key, (g = this.whole(make()))); return g; }
  private put(g: THREE.BufferGeometry) { const m = new THREE.Mesh(g, this.iron); m.castShadow = m.receiveShadow = true; this.body.group.add(m); return m; }
  freight(t: Trip): { ware: Ware; n: number } | null { return this.T ? freight(this.T.E, t, this.clock, ledgerOf(this.c, this.body)) : null; }
  cart(cls: Cls, seed: number) { const v = seed % 2; return this.put(this.form(`cart${cls}${v}`, () => { const k = cartKit(cls, 11 + v, this.paint); lampLight(k, [{ x: -0.9, y: 1.5, z: 1.5, c: [1, 0.62, 0.3], p: 0.8, r: 3.4 } as never], 0.003); return k; })); }
  hauler(seed: number) { const v = seed % 2; return this.put(this.form(`hauler${v}`, () => { const k = vehicle('hauler', v ? this.paint.a : this.paint.b, this.paint.c); for (let i = 0; i < 4; i++) { const c = [this.paint.c, this.paint.a, [0.3, 0.3, 0.28] as Rgb, this.paint.b][(i + v) % 4]!; k.mat(c, 12, i).box(0, 1.25, -4 + i * 1.65, 2.4, 1.2 + ((i * 7 + v) % 3) * 0.3, 1.5, 0.03); } return k; })); }
  flyer(mode: Train['mode'], cls: Cls, seed: number) { if (mode === 'airship') return this.put(this.form(`ship${seed % 2}`, () => { const k = airshipKit(seed % 2, this.paint, cls); lampLight(k, [{ x: 1.3, y: 1.8, z: 4, c: [1, 0.64, 0.3], p: 1.3, r: 7 } as never, { x: -1.3, y: 1.8, z: 4, c: [1, 0.64, 0.3], p: 1.3, r: 7 } as never], 0.006); return k; })); const h = buildHull('shuttle', hash32(this.body.def.seed, 9) % 5, seed % 2), m = this.put(this.form(`skiff${seed % 2}`, () => h.geo)); m.userData.feet = h.feet; return m; }
  tack(seed: number): Tack { return { straps: true, saddle: false, bags: true, lamp: true, blanket: seed % 5 }; }
  /** What the mast of a flying one stands on. */
  footing(t: Train) { const g = Math.max(0, t.u), end = g < t.metres / 2 ? t.trip.from : t.trip.to; for (const y of this.ways?.yards.values() ?? []) if (y.home === end && y.mast && y.tracks.includes(t.trip.track)) return y.mast.length() - this.R - 1.2; const p = t.parts[0]!.pos; return this.body.heightAt(a.copy(p).normalize()); }
  /** Where one steps off a moored one: the foot of the mast. */
  ashore(t: Train): V3 | null { for (const y of this.ways?.yards.values() ?? []) if (y.mast && y.tracks.includes(t.trip.track) && y.mast.distanceTo(t.parts[0]!.pos) < 60) return y.mast; return null; }

  // ---- Every frame

  update(dt: number, c: Ctx) {
    this.c = c; const B = this.body; if (this.gone || !B.terrain) return; if (!this.T) { const T = tracksOf(B); if (!T) return; this.T = T; const q = T.E.culture.colours.map(rgb) as [Rgb, Rgb, Rgb]; /* Paint that has been out in the weather. */ const worn = (x: Rgb): Rgb => { const l = x[0] * 0.3 + x[1] * 0.6 + x[2] * 0.1; return [0, 1, 2].map((i) => (x[i]! * 0.62 + l * 0.2) * 0.8 + [0.035, 0.026, 0.018][i]!) as Rgb; }; Object.assign(this.paint, { a: worn(q[0]), b: worn(q[1]), c: worn(q[2]) }); this.ways = new Ways(B, c, T, this.iron, this.whole, this.paint); }
    this.T.work(1.2); this.t += dt; this.high = c.near.length() - this.R - Math.max(0, B.heightAt(a.copy(c.near).normalize())); this.ways!.update(dt, this.high); this.work.run(2);
    const vis = !c.room; if (vis !== this.shown) { this.shown = vis; this.group.visible = vis; this.ways!.hide(vis); }
    if ((this.wait -= dt) <= 0) { this.wait = 0.6; this.meet(); }
    for (const t of [...this.list]) { t.update(dt); const gone = t.over && (t.far > 110 || t.air), far = t.far > (t.air ? FLY + 1500 : LOSE); if ((gone || far || (this.high > 2500 && !t.air)) && !t.rode && this.job?.train !== t && this.talk !== t) this.drop(t); else if (t.rode && t.there && !t.air && t.speed < 0.1) { c.dismount(); c.say(t.trip.to.name, 'You have arrived'); } }
    if (this.talk && (!c.talk.isOpen || (c.feet && !c.riding && this.talk.far > 30))) { if (c.talk.isOpen) c.talk.close(); this.talk.talking = false; this.talk = null; }
    this.draw(dt); this.guarding(dt); this.raid?.update(); if (this.raid?.won && (this.raidAt.distanceTo(c.near) > 120)) { this.raid.dispose(); this.raid = null; } if (this.nag > 0) this.nag -= dt; if ((this.tick -= dt) < 0) { this.tick = 1; this.shoo(); const L = ledgerOf(c, B); this.wary = this.T.E.raiders(nowOf(c, B)) || L.robbed[0] * Math.pow(0.5, Math.max(0, this.clock - L.robbed[1]) / 2400) > 0.5; if (L.rival.bet) settleBet(c, B, this.tell); }
  }
  /** Wild animals keep out of a yard, and off a road with a bell on it. */
  private shoo() { const L = this.c.life; if (!L) return; for (const s of L.everyone) { if (!(s instanceof Ground)) continue; for (const h of s.herds) { if (h.d > 260 || h.mood === 'flee') continue; for (const y of this.ways!.yards.values()) { if (y.board.distanceToSquared(this.c.near) > 4e4) continue; if (Math.hypot(h.x(y.board) - h.cx, h.z(y.board) - h.cz) < 48) s.bolt(h, y.board, 7); } for (const t of this.list) if (!t.air && t.far < 120 && Math.hypot(h.x(t.mid) - h.cx, h.z(t.mid) - h.cz) < 20) s.bolt(h, t.mid, 5); } } }
  tell = (t: Told) => { const c = this.c; if (t.by) { c.shout(t.by, t.title); if (t.sub) c.say(t.sub, undefined, t.bad); } else c.say(t.title, t.sub, t.bad); };
  /** Sees who ought to be here by now. */
  private meet() {
    const c = this.c, W = this.ways!; if (c.room || !W.near.length) return; const have = new Set(this.list.map((t) => t.trip.id)), L = ledgerOf(c, this.body); this.kin(); /* The wildlife takes a moment to turn up, and the animals come out of it. */ if (this.looked < 14) return;
    for (const { t, d, s } of W.near) { const air = PACE[t.train].air, far = air ? FLY : SEE; if (d > far || (!air && this.high > 400)) continue;
      for (const q of trips(t, this.clock, s - far, s + far, 1, EARLY)) {
        if (have.has(q.id) || this.list.length >= (this.lean ? 2 : MOST) + (air ? 1 : 0) || this.list.filter((x) => x.air).length >= 2 && air) continue; if (this.list.some((x) => x.trip.track === t && Math.abs(x.u - q.gone) < 40 && x.trip.way === q.way)) continue;
        // Not out of thin air in front of somebody’s nose.
        W.spot(t, q.s, b); const m = b.distanceTo(c.near); if (!air && m < 90 && a.copy(b).sub(c.near).normalize().dot(c.look ? X.copy(c.look).applyQuaternion(q4.copy(this.body.quat).invert()) : a) > 0.1 && this.t > 3 && q.gone > 0) continue; if (!air && m > far) continue;
        const x = new Train(this, q); x.robbed = this.done.has(q.id); if (x.robbed) x.ware = null; const own = L.routes.find((r) => (r.a === q.from.id && r.b === q.to.id) || (r.b === q.from.id && r.a === q.to.id)); if (own && !air && !L.routes.some(() => this.list.some((z) => z.own === own.who))) x.own = own.who; this.saddle(x); this.list.push(x); have.add(q.id); x.update(1e-4);
      } }
  }
  private drop(t: Train) { if (t.rode) this.c.dismount(); for (const p of t.parts) { p.mesh?.removeFromParent(); if (p.steed) { p.steed.group.removeFromParent(); this.free.push(p.steed); p.steed = undefined; } } const i = this.list.indexOf(t); if (i >= 0) this.list.splice(i, 1); }
  /** Which of the animals of this world was talked into it: a good size, no teeth, and a broad enough back. */
  private kin() {
    if (this.spec || this.looked > 20) return; this.looked++; const L = this.c.life; if (!L?.everyone.length) return; this.looked = 99; let best = -1e9; const r = hash32(this.body.def.seed, 0xbea57);
    // Bred to a size that suits: larger than the wild ones if those are small, smaller if they are not.
    for (const s of L.everyone) { if (!(s instanceof Ground)) continue; const q = s.spec, back = (q.g.hip + q.g.belly[1]) * q.size; if (q.hunts || back < 0.55 || q.g.T * q.size < 0.4) continue; const k = (carries(q.g, q.size) ? 1.2 : 0) - Math.abs(Math.log(back / 1.9)) * 1.3 - /* Nothing that is all length and no leg. */ Math.max(0, q.g.T / (q.g.hip + q.g.belly[1]) - 1.5) * 1.6 + (hash32(q.seed, r) % 100) / 140; if (k > best) { best = k; this.spec = q; } }
    const q = this.spec; if (!q) return; this.size = clamp(q.size, 1.45 / (q.g.hip + q.g.belly[1]), 2.5 / (q.g.hip + q.g.belly[1])); this.size = Math.min(this.size, 3.1 / q.g.T); const P = pacesOf(q.g, this.size, q.seed); this.walk = P.walk; this.gallop = P.gallop; this.reach = Math.min(2.6, q.g.T * this.size * 0.5 + 0.55); this.girth = Math.min(1.4, q.g.belly[0] * this.size + 0.1);
  }
  private saddle(t: Train) {
    const q = this.spec; for (const p of t.parts) { if (p.k !== 'beast') continue;
      if (!q) { p.k = 'cart'; p.mesh = this.put(this.form('mule', () => muleKit(this.paint))); continue; }
      const tack = { ...this.tack(t.trip.seed), bags: t.mode === 'beasts' && !t.robbed }, self = this;
      // The first of them is grown from nothing. The others take after it.
      this.work.add((function* () { if (!self.list.includes(t) || self.gone) return; let s = self.free.pop(); if (!s) { const i = self.stable.length; if (i >= (self.lean ? 3 : BEASTS + (self.rich ? 2 : 0))) return; s = new Steed(self.c.world, self.body.lit, self.u.uTime as { value: number }, { kind: 'ground', spec: q }, self.size * (0.94 + ((i * 37) % 13) / 100), i * 1.7, ((i * 29) % 10) / 10 - 0.5, self.stable.find((x) => x.ready)?.flesh ?? null); self.stable.push(s); yield; yield* s.grow(); if (self.gone) return; if (!self.list.includes(t)) { self.free.push(s); return; } } self.body.group.add(s.group); p.steed = s; s.group.visible = false; yield; s.dress(tack); })(), () => t.far); }
  }
  dust(p: V3, k: number) { a.copy(p).sub(this.fxAt); a.applyQuaternion(q4.copy(this.fxTurn).invert()); const r = Math.random; this.fx.put(Puff.Dust, a.x + (r() - 0.5) * k, a.y + 0.1, a.z + (r() - 0.5) * k, (r() - 0.5) * 0.4, 0.3 * k, (r() - 0.5) * 0.4, 0.4 * k, 0.8); }
  private draw(dt: number) {
    const c = this.c, B = this.body, w = this.folk; if (this.anchor.distanceToSquared(c.near) > 1.44e6) { this.anchor.copy(c.near); this.group.position.copy(this.anchor); } if (this.fxAt.distanceToSquared(c.near) > 9e4) { this.fxAt.copy(c.near); this.fx.lay(this.fxAt, this.fxTurn.setFromUnitVectors(a.set(0, 1, 0), b.copy(c.near).normalize())); } this.fx.update(dt, B.def.gravity);
    this.u.uTime!.value = c.time % 3600; const dim = clamp(1.5 * (0.6 / c.world.pipe.exposure) ** 1.45, 0.16, 1.6); (this.u.uDim!.value as THREE.Color).setScalar(dim); this.sys.copy(this.anchor).applyQuaternion(B.quat).add(B.pos); this.float.quaternion.copy(B.quat);
    let n = 0; const order = this.list.length > 1 ? this.list.sort((p, q) => p.far - q.far) : this.list; for (const t of order) if (!t.air && t.far < 420 && !c.room) n = t.people(w, n, HEADS, this.anchor, this.t); n = this.stranger(w, n); w.count = n; this.crowd.update(dt, this.t, w, a.copy(c.near).sub(this.anchor));
    // Wheels, all at once.
    let i = 0, j = 0; for (const t of this.list) for (const p of t.parts) { if (!p.mesh || t.air) continue; p.mesh.visible = !c.room; if (t.mode === 'haulers') { for (const z of [3.5, -1.6, -3.4]) for (const e of [-1, 1]) j = this.wheel('big', j, p, e * 1.18, 0.56, z); } else if (p.mesh.geometry !== this.forms.get('mule')) for (const e of [-1, 1]) i = this.wheel('cart', i, p, e * CART.axle, CART.wheel, 0); }
    for (const t of this.list) { for (const p of t.parts) { if (p.mesh && t.air) p.mesh.visible = !c.room; if (p.steed && c.room) p.steed.group.visible = false; } } for (const [M, k] of [[this.wheels, i], [this.big, j]] as const) if (M) { M.count = k; M.instanceMatrix.needsUpdate = true; }
    // Lamps.
    const night = b.copy(c.near).normalize().applyQuaternion(B.quat).dot(B.sunDir) < 0.06; this.dark = night; this.glints.reset(); this.lamps.length = 0; if (!c.room && this.high < 3000) { const k = night ? dim : dim * 0.25, put = (p: V3, s: number, q = 1) => { a.copy(p).sub(this.anchor); this.glints.add(a.x, a.y, a.z, s, 1.5 * k * q, 0.95 * k * q, 0.45 * k * q, 0); }; if (night) this.ways!.lit((p) => put(p, 0.42));
      // Whoever walks in front has one too, and holds it out.
      if (night) for (const t of this.list) if (!t.air && t.mode !== 'haulers' && t.far < 300 && t.duck <= 0) { const p = t.parts[0]!; X.crossVectors(p.up, p.fwd).multiplyScalar(-0.36).add(p.pos).addScaledVector(p.up, 1.15).addScaledVector(p.fwd, 0.42); put(X, 0.8); this.glow(X, 11); }
      for (const t of this.list) for (const p of t.parts) { if (p.steed && night && p.steed.lamp(X)) { X.applyQuaternion(p.steed.group.quaternion).add(p.steed.group.position); put(X, 0.5); this.glow(X, 9); } else if (p.mesh && night && p.k === 'cart' && t.mode === 'carts') { X.set(-CART.hw - 0.06, 1.72, CART.hl).applyQuaternion(p.mesh.quaternion).add(p.mesh.position); put(X, 0.6); this.glow(X, 11); } else if (t.mode === 'haulers' && p.mesh) for (const e of [-1, 1]) { X.set(e * 1.05, 0.98, 5.1).applyQuaternion(p.mesh.quaternion).add(p.mesh.position); put(X, 1.3, 1.5); } else if (p.k === 'ship' && p.mesh) { for (const e of [-1, 1]) { X.set(e * 1.35, 1.87, 4.1).applyQuaternion(p.mesh.quaternion).add(p.mesh.position); put(X, 1.6, 1.4); } if (t.far < 90) this.glow(X, 16); } }
      if (night) for (const y of this.ways!.yards.values()) for (const l of y.lamps) this.glow(l, 12); } this.glints.flush(); if (this.lamps.length && (!B.lamps.length || B.lamps === this.lamps)) { B.lamps = this.lamps; B.dim = dim; } else if (B.lamps === this.lamps) B.lamps = this.lamps;
  }
  private glow(p: V3, reach: number) { if (this.lamps.length < 8 && p.distanceToSquared(this.c.near) < 14400) this.lamps.push({ pos: p.clone(), rgb: [2.5, 1.45, 0.62], reach }); }
  private wheel(kind: 'cart' | 'big', k: number, p: Part, x: number, y: number, z: number) {
    let M = kind === 'cart' ? this.wheels : this.big; if (!M) { const g = this.form(`wheel${kind}`, () => (kind === 'big' ? tyreKit() : wheelKit(this.paint))); M = new THREE.InstancedMesh(g, this.iron, 30); M.frustumCulled = false; M.castShadow = true; M.count = 0; this.group.add(M); if (kind === 'cart') this.wheels = M; else this.big = M; } if (k >= 30) return k;
    a.set(x, y, z).applyQuaternion(p.mesh!.quaternion).add(p.mesh!.position).sub(this.anchor); q4.setFromAxisAngle(b.set(1, 0, 0), p.spin).premultiply(p.mesh!.quaternion); M.setMatrixAt(k, m4.compose(a, q4, kind === 'big' ? X.set(2.6, 0.82, 0.82) : ONE)); return k + 1;
  }
  /** The other trader, standing about in whatever yard they have got to, looking at other people’s crates. */
  private rival: { at: V3; face: V3; near: boolean } = { at: V(), face: V(), near: false };
  private stranger(w: Walkers, n: number): number {
    const r = this.rival, E = this.T!.E, L = ledgerOf(this.c, this.body); r.near = false; if (L.rival.stage < 1 || n >= HEADS) return n; const h = E.rivalAt(nowOf(this.c, this.body)), y = [...this.ways!.yards.values()].find((q) => q.home === h); if (!y || !y.mesh) return n; y.seat.global(2.6, y.seat.ground(2.6, 2.4), 2.4, r.at); if (r.at.distanceTo(this.c.near) > 300) return n; r.near = true; r.face.copy(r.at.distanceTo(this.c.near) < 8 ? a.copy(this.c.near).sub(r.at) : y.seat.dirGlobal(b.set(1, 0, 0.3), a)); const up = b.copy(r.at).normalize(); r.face.addScaledVector(up, -r.face.dot(up)).normalize();
    const i = n++, k = i * ACT; a.copy(r.at).sub(this.anchor).toArray(w.pos, i * 3); r.face.toArray(w.dir, i * 3); up.toArray(w.up, i * 3); w.speed[i] = 0; w.seed[i] = E.rival.seed; w.scale![i] = 1.04; w.cast![i] = kinCast(E.rival.people); w.uniform!.set(this.paint.b, i * 3); w.trim!.set([0.7, 0.5, 0.15], i * 3); w.act!.fill(0, k, k + ACT); w.tumble!.fill(0, i * 5, i * 5 + 5); w.act!.set([0.14, 1.1, -0.3, 1, -0.14, 1.1, -0.3, 1], k); return n;
  }

  // ---- With the player

  /** Sleeps until it is there, or until something happens. */
  doze(t: Train) { const secs = Math.max(0, t.left + t.lag / t.v - (t.air ? 30 : 14)); if (secs < 4) return; const c = this.c; t.lag = 0; sleepOn(c, secs + 2); c.audio.chime(60, 0.6, 2); c.say(`${span(secs)} later`, `${t.trip.to.name} is just ahead`); this.wait = 0; }
  private at(h: Trip['to']) { return new Trade(this.c, this.body, this.T!.E, h, this.tell); }
  /** What one of theirs costs, on the way from where it was cheap to where it is not. */
  private price(t: Train, n: number) { const E = this.T!.E, now = nowOf(this.c, this.body), L = ledgerOf(this.c, this.body), k = clamp(t.u / t.metres, 0, 1), p = E.quote(t.trip.from, t.ware!, n, true, now, L), q = E.quote(t.trip.to, t.ware!, n, true, now, L); return Math.ceil(p + (Math.max(p, q) - p) * k); }
  private stop() { if (this.c.talk.isOpen) this.c.talk.close(); if (this.talk) this.talk.talking = false; this.talk = null; }
  chat(t: Train, line?: string) {
    const c = this.c, E = this.T!.E, L = ledgerOf(c, this.body), to = t.trip.to, seed = t.trip.seed, w = t.ware, held = E.wares.find((q) => L.corner[q.id] !== undefined), left = t.n - (this.bought.get(t.trip.id) ?? 0); t.talking = true; this.talk = t; c.audio.blip(); t.seen = true;
    const near = t.metres - t.u > 900 && t.u > 150 && !t.air && t.mode !== 'haulers', need = near && !this.job && !t.robbed && !t.own && (this.wary || seed % 5 < 2), D = c.deals;
    const first = t.robbed ? pick(AFTER, seed) : t.own ? `All well, boss. ${w ? `${w.name} for ${to.name}` : `On the way to ${to.name}`}, and nobody has fallen in anything.` : held ? GREED(held.name.toLowerCase()) : need && !t.asked ? pick(WORRY, seed) : feastSoon(c, this.body) <= 0 && seed % 2 ? `On ${E.culture.feast.name}, of all days. I’ve a cake in the left-hand bag and nobody is to sit on it.` : `${E.culture.hello} ${pick(HAIL[t.mode], seed, 3)}`;
    const buy = (n: number) => ({ label: `Buy ${n} ${w!.name.toLowerCase()}`, note: `${this.price(t, n)} credits. It fetches ${E.quote(to, w!, 1, false, nowOf(c, this.body), L)} each at ${to.name}`, off: this.at(to).room < n ? 'You cannot carry any more' : D.p.credits < this.price(t, n) ? 'You cannot afford it' : undefined, pick: () => { const cost = this.price(t, n), T = this.at(to); D.earn(-cost); T.stow(T.key(w!), n, { name: w!.name, base: w!.base, from: this.body.def.name }, cost); this.bought.set(t.trip.id, (this.bought.get(t.trip.id) ?? 0) + n); E.move(to, w!.id, -n * 0.5, nowOf(c, this.body), L); c.audio.coin(); c.keep(); this.chat(t, t.parts.some((q) => q.steed) ? 'Done. That’s less for them to carry, and they know it. Look at those ears.' : 'Done. That’s room to put my feet up.'); } });
    c.talk.open({ name: t.own ?? t.who.name, title: `${t.own ? 'Your drover' : t.air ? `Master of ${t.name}` : 'Drover'}, ${t.there ? `unloading at ${to.name}` : `on the way to ${to.name}`}`, css: '#e6bd84', line: line ?? first, options: [
      ...(need ? [{ label: 'I will walk with you', note: `${this.fee(t)} credits at the end of it`, pick: () => { t.asked = 0; this.hire(t); } }] : []),
      ...(!t.there && t.room && !t.rode && !t.robbed ? [{ label: `Ride along to ${to.name}`, note: `${span(t.left)}. You can sleep on the way, or get off anywhere`, pick: () => { this.stop(); this.board(t); } }] : []),
      ...(w && left > 0 && !t.robbed ? [1, 5].filter((n) => n <= left).map(buy) : []),
      ...(w && !t.robbed ? [{ label: 'What are you carrying?', pick: () => this.chat(t, LOAD(w, left, to.name, seed)) }] : []), { label: 'Any news?', pick: () => { const n = news(c, this.body); this.chat(t, n.length ? n[hash32(seed, ++this.asked) % Math.min(6, n.length)]!.text : 'Nothing. It’s been lovely.'); } }, ...(need ? [] : [{ label: 'How do you find the way?', pick: () => this.chat(t, pick(t.parts.some((q) => q.steed) ? ROAD : ROAD.filter((q) => !q.startsWith('The animals')), seed, 8)) }]),
      ...(w && !t.robbed && !t.own && !t.air ? [{ label: 'Hand it over. All of it', note: 'Every town on this world will hear of it', pick: () => { this.stop(); this.rob(t); } }] : []), { label: 'Safe journey', pick: () => this.stop() }] });
  }
  private asked = 0;
  board(t: Train) { const c = this.c; if (c.ride(t)) c.say(`${t.air ? t.name : 'On the way'} to ${t.trip.to.name}`, 'Press Space to sleep until you get there'); }

  // ---- Walking with them
  private fee(t: Train) { return 140 + 50 * this.risk(t) + Math.round((t.ware?.base ?? 20) * 1.2); }
  private risk(t: Train) { return 1 + (t.trip.seed % 3 === 0 ? 1 : 0) + (this.wary ? 1 : 0); }
  private hire(t: Train) { this.stop(); this.job = { train: t, stage: 'walk', at: t.u + 130 + (t.trip.seed % 60), pay: this.fee(t), seat: null, fight: null, told: false }; this.c.say('Walk with the caravan', 'Stay close to them'); this.c.audio.confirm(); }
  private guarding(_dt: number) {
    const J = this.job; if (!J) return; const { train: t } = J, c = this.c, who = t.who.name, B = this.body;
    if (J.stage === 'walk') {
      if (t.far > 320 || !this.list.includes(t)) { c.say('The caravan has gone on without you', 'There is no pay for that', true); this.job = null; return; } const gap = J.at - t.u;
      if (!J.seat && gap < 75) { const T = t.trip.track, s = t.trip.way > 0 ? J.at + 26 : t.metres - J.at - 26, p = this.ways!.spot(T, s, V()), q = this.ways!.spot(T, s - t.trip.way * 20, V()), dir = p.clone().normalize(), h = B.heightAt(dir), flat = new Seat(B, dir, h), d = flat.dirLocal(a.copy(q).sub(p).normalize(), V()); J.seat = new Seat(B, dir, h, Math.atan2(d.x, d.z)); }
      if (gap < 34 && !J.told) { J.told = true; c.shout(who, pick(HERE, t.trip.seed)); }
      if (gap < 4) { const S = J.seat!, r = new Rng(t.trip.seed ^ 0xa3), n = Math.min(5, 1 + this.risk(t) + (this.lean ? 0 : 1)), G: GuardSpawn[] = Array.from({ length: n }, (_, i) => { const e = i % 2 ? 1 : -1, x = e * r.range(7, 15), z = r.range(-9, 12); return { pos: V(x, S.ground(x, z), z), face: V(-e * 0.4, 0, 1).normalize(), room: 'road', ...rough(i === 0 && this.risk(t) > 2 ? 'heavy' : i < 2 ? 'guard' : 'hand', 'Raider', r) }; });
        J.fight = new Skirmish(c, { seat: S, guards: G, faction: PIRATES, seed: t.trip.seed, difficulty: 0.75 + 0.15 * this.risk(t), onClear: () => { J.stage = 'done'; t.duck = 0; t.cheer = 5; c.shout(who, pick(SAFE, t.trip.seed)); c.deals.earn(J.pay); c.audio.coin(); c.say(`The caravan is safe. ${J.pay} cr`, `${t.trip.from.name} and ${t.trip.to.name} will hear of it`); this.please(t, 6); earnGuild(c, B, 12, this.tell); c.keep(); } }); J.stage = 'fight'; t.duck = 1e9; c.audio.horn(7, 0.6, false); c.announce('Raiders', 'Keep them off the caravan'); }
    } else if (J.stage === 'fight') {
      J.fight!.update(); if (!J.fight!.alarmed) J.fight!.alarm(); if (J.fight!.fight?.lost || (t.far > 300 && !J.fight!.won)) { J.stage = 'done'; t.duck = 0; t.n = Math.ceil(t.n / 2); c.shout(who, LOST); c.say('The raiders got away with half of it', 'There will be other caravans', true); this.quit(); }
    } else { J.fight?.update(); if (t.far > 260 || !this.list.includes(t) || t.cheer <= 0 && (J.seat?.origin.distanceTo(c.near) ?? 0) > 120) this.quit(); }
  }
  private quit() { this.job?.fight?.dispose(); this.job = null; }
  private please(t: Train, n: number) { for (const h of [t.trip.from, t.trip.to]) { const s = steadOf(this.body, h); if (s) regardOf(this.c, s, this.body).add(n); } }

  // ---- Not walking with them
  private rob(t: Train) {
    if (t.robbed) return; const c = this.c, B = this.body; if (t.guards && !this.raid && t.far < 120) {
      const g = t.parts.filter((p) => p.who?.guard), dir = t.mid.clone().normalize(), S = new Seat(B, dir, B.heightAt(dir)); t.duck = 1e9; c.shout(t.who.name, 'We’ve paid for guards. Now we find out if we paid enough.');
      const r = new Rng(t.trip.seed ^ 0xb7), spawn: GuardSpawn[] = g.map((p) => { const q = S.local(p.pos, V()); q.y = S.ground(q.x, q.z); return { pos: q, face: V(0, 0, 1), room: 'road', ...rough('guard', 'Hired guard', r) }; }); t.parts.splice(0, t.parts.length, ...t.parts.filter((p) => !p.who?.guard)); t.guards = 0; this.raid = new Skirmish(c, { seat: S, guards: spawn, seed: t.trip.seed, difficulty: 1, friends: false, onClear: () => { t.duck = 0; this.spoil(t); } }); this.raidAt.copy(t.mid); this.raid.update(); this.raid.alarm(); return; }
    this.spoil(t);
  }
  /** They let it go. */
  private spoil(t: Train) {
    const c = this.c, B = this.body, E = this.T!.E, L = ledgerOf(c, B), w = t.ware, now = nowOf(c, B); if (t.robbed || !w) return; t.robbed = true; t.asked = 1; t.halt = 7; this.done.add(t.trip.id); if (this.done.size > 60) this.done.delete(this.done.values().next().value!); const n = t.n - (this.bought.get(t.trip.id) ?? 0), T = this.at(t.trip.to), got = T.stow(T.key(w), n, { name: w.name, base: w.base, from: B.def.name }, 0); E.move(t.trip.to, w.id, -n, now, L);
    L.robbed = [Math.min(6, L.robbed[0] * Math.pow(0.5, Math.max(0, now.clock - L.robbed[1]) / 2400) + 1), Math.round(now.clock)]; if (L.guild > 0) L.guild = Math.max(0, L.guild - 25); this.please(t, -12); c.shout(t.who.name, pick(GONE, t.trip.seed)); c.audio.deny(); c.say(got ? `You took ${got} ${w.name.toLowerCase()}` : 'They dropped it, and you have no room for it', `Prices are worse for you on ${B.def.name} now, and caravans will have guards`, true); for (const p of t.parts) if (p.steed) p.steed.dress({ ...this.tack(t.trip.seed), bags: false }); this.wary = true; c.keep();
  }
  /** Somebody has been shot at who only ever carried things. */
  private scare(t: Train) { if (t.fled > 0 || t.duck > 0) return; t.fled = 9; t.talking = false; if (this.talk === t) this.stop(); this.c.shout(t.who.name, t.parts.some((q) => q.steed) ? pick(SCARE, t.trip.seed, 2) : SCARE[1]!); this.c.audio.steed('call', 1, this.size, t.trip.seed); if (!t.robbed) this.rob(t); }

  // ---- What the field asks
  acts(feet: V3): Act[] {
    const out: Act[] = [], c = this.c; if (!this.T || this.talk || c.riding || (this.raid && !this.raid.won)) return out; for (const f of [this.job?.fight, this.raid]) if (f) out.push(...f.acts(feet));
    for (const t of this.list) {
      if (t.air) { if ((!t.there && !t.early) || t.mode !== 'airship') continue; const y = this.ashore(t); if (!y || y.distanceToSquared(feet) > 64) continue; if (t.early) out.push({ key: `up${t.trip.id}`, pos: y.clone(), reach: 4.5, label: `Climb aboard ${t.name}, bound for ${t.trip.to.name}`, do: () => this.board(t) }); else out.push({ key: `up${t.trip.id}`, pos: y.clone(), reach: 4.5, label: `Call up to ${t.name}`, do: () => this.chat(t) }); continue; }
      if (t.far > 40 || t.fled > 0 || t.duck > 0) continue; const p = t.parts[0]!.pos, reach = 4.2, q = t.parts.find((x) => x.k !== 'walker' && x.pos.distanceToSquared(feet) < 12); if (p.distanceToSquared(feet) < reach * reach) out.push({ key: `talk${t.trip.id}`, pos: a.copy(p).addScaledVector(t.parts[0]!.up, 1.3).clone(), reach, label: t.mode === 'haulers' ? 'Call the driver' : `Talk to ${t.own ?? t.who.name}`, do: () => this.chat(t) }); else if (q) out.push({ key: `call${t.trip.id}`, pos: V().copy(q.pos).addScaledVector(q.up, 1.2), reach: 4, label: t.mode === 'haulers' ? 'Call the driver' : 'Call to the drover', do: () => this.chat(t) });
    }
    for (const y of this.ways?.yards.values() ?? []) if (y.mesh && y.board.distanceToSquared(feet) < 16) out.push({ key: `board${y.key}`, pos: y.board.clone(), reach: 3, label: 'Read the board', do: () => this.board2(y) }); const r = this.rival; if (r.near && r.at.distanceToSquared(feet) < 12) out.push({ key: 'rival', pos: V().copy(r.at).addScaledVector(b.copy(r.at).normalize(), 1.4), reach: 3.4, label: `Talk to ${this.T.E.rival.name}`, do: () => this.other() }); return out;
  }
  /** What is due, in chalk; a bench to wait on; and the stall behind it. */
  private board2(y: Yard) {
    const set = (q: Trip) => q.left - q.track.metres / PACE[q.track.train].v, c = this.c, B = this.body, h = y.home, one = (l: Trip[], far: (q: Trip) => unknown) => l.filter((q, i) => l.findIndex((x) => far(x) === far(q)) === i).slice(0, 3), on = one(due(y.tracks, h, this.clock, 12), (q) => q.from), off = one(y.tracks.flatMap((t) => trips(t, this.clock, -1, 1e12, 1, 900).filter((q) => q.from === h && q.gone <= 0)).sort((p, q) => set(p) - set(q)), (q) => q.to), E = this.T!.E, L = ledgerOf(c, B), when = (s: number) => (s < 60 ? 'any moment now' : `in ${span(s)}`);
    const say = (q: Trip) => { const f = freight(E, q, this.clock, L); return f ? f.ware.name.toLowerCase() : 'goods'; }, rest = (secs: number) => { c.talk.close(); sleepOn(c, secs); this.wait = 0; c.say(`${span(secs)} later`); };
    c.audio.blip(); c.talk.open({ name: h.name, title: 'The caravan yard', css: '#e6bd84', line: on.length || off.length ? [...on.map((q) => `${PACE[q.track.train].name} from ${q.from.name} with ${say(q)}, ${when(q.left)}.`), ...off.map((q) => `${PACE[q.track.train].name} to ${q.to.name}, leaves ${when(set(q))}.`)].join(' ') : 'Nothing is due today.', options: [
      { label: 'Go to the market', note: `${E.makes(h).map((w) => w.name).slice(0, 2).join(' and ')} are cheap here`, pick: () => { c.talk.close(); if (h.kind === 'city') openCity(c, +h.id.slice(1), B); else { const s = steadOf(B, h); if (s) openMarket(c, s, B); } } },
      ...(on[0] && on[0].left > 40 ? [{ label: `Wait for the one from ${on[0].from.name}`, note: when(on[0].left), pick: () => rest(Math.max(1, on[0]!.left - 25)) }] : []), ...(off[0] && set(off[0]) > 30 ? [{ label: `Wait for the one to ${off[0].to.name}`, note: when(set(off[0])), pick: () => rest(Math.max(1, set(off[0]!) - 60)) }] : []), { label: 'Leave it', pick: () => c.talk.close() }] });
  }
  private other(line?: string) {
    const c = this.c, E = this.T!.E, R = ledgerOf(c, this.body).rival, h = E.rivalAt(nowOf(c, this.body))!, T = this.at(h), d = T.dare, V2 = E.rival; c.audio.blip();
    c.talk.open({ name: V2.name, title: R.stage === 9 ? 'Your partner' : V2.title, css: '#e6a35a', line: line ?? `“${rivalLine(E, R.stage === 9 ? 'partner' : R.stage === 8 ? 'offer' : R.bet || d ? 'dare' : R.stage === 2 ? 'under' : 'first')}”`.slice(1, -1), options: [...(d ? [{ label: `Bet ${d.stake} credits`, note: `First to sell or give ${d.n} ${d.ware.name.toLowerCase()} at ${d.home.name}. ${d.secs / 60} minutes`, off: d.stake > T.purse ? 'You could not pay if you lost' : undefined, pick: () => { c.talk.close(); T.bet(); } }] : []), ...(R.stage === 8 ? [{ label: 'Partners', note: 'Better prices everywhere on this world', pick: () => { c.talk.close(); T.partner(true); } }, { label: 'I would miss this', pick: () => { c.talk.close(); T.partner(false); } }] : []), { label: 'Good day to you', pick: () => c.talk.close() }] });
  }
  sights(feet: V3): Sight[] {
    const out: Sight[] = [], J = this.job; if (this.c.room || this.high > 1500) return out; if (J && J.stage === 'walk') out.push({ key: 'caravan', pos: V().copy(J.train.mid).addScaledVector(J.train.parts[0]!.up, 3.4), label: 'The caravan', sub: J.train.far > 30 ? `${Math.round(J.train.far)} m` : undefined, css: '#ffcf8a', job: true, edge: true }); if (this.c.riding) return out;
    for (const t of this.list) { if (J?.train === t) continue; const p = t.parts[0]!.pos, d = p.distanceTo(feet); if (d > (t.air ? 1600 : 420) || d < (t.air ? 0 : 9)) continue; out.push({ key: `t${t.trip.id}`, pos: V().copy(p).addScaledVector(t.parts[0]!.up, t.air ? AIRSHIP.lift + 8 : 2.9), label: t.own ? `${t.own}, your drover` : t.name, sub: `to ${t.trip.to.name}, ${d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`}`, css: '#e6bd84' }); if (out.length > 2) break; } return out;
  }
  goal() { const J = this.job; if (J && J.stage !== 'done') return { title: 'Walk with the caravan', step: J.stage === 'fight' ? 'Keep the raiders off it' : J.train.far > 40 ? 'Stay close to them' : `They are going to ${J.train.trip.to.name}` }; const q = this.T && ledgerOf(this.c, this.body).rival.bet, E = this.T?.E; if (q && E) return { title: `The wager with ${E.rival.name}`, step: `${q.n - q.got} ${E.ware[q.ware]?.name.toLowerCase() ?? 'more'} to ${E.home(q.home)?.name ?? 'the door'}, ${Math.max(1, Math.round((q.by - this.clock) / 60))} minutes left` }; return null; }
  collide(p: V3, r: number) {
    this.ways?.collide(p, r); for (const t of this.list) { if (t.air || t.far > 60) continue; for (const q of t.parts) { a.copy(p).sub(q.pos); const y = a.dot(q.up); if (y > 2.6 || y < -2) continue; X.crossVectors(q.up, q.fwd).normalize(); const x = a.dot(X), z = a.dot(q.fwd), hw = q.k === 'walker' ? 0.28 : q.k === 'beast' ? this.girth * 0.9 : t.mode === 'haulers' ? 1.35 : 1.0, hl = q.k === 'walker' ? 0.28 : q.k === 'beast' ? this.reach * 0.8 : t.mode === 'haulers' ? 5 : CART.hl, dx = hw + r - Math.abs(x), dz = hl + r - Math.abs(z); if (dx <= 0 || dz <= 0) continue; if (t.rode) continue; if (dx < dz) p.addScaledVector(X, x < 0 ? -dx : dx); else p.addScaledVector(q.fwd, z < 0 ? -dz : dz); if (q.k !== 'cart' && z > 0 && t.speed > 0.5 && t.halt <= 0) { t.halt = 2.5; if (this.nag <= 0) { this.nag = 12; this.c.shout(t.who.name, 'Mind yourself. They don’t steer, they just arrive.'); } } } }
  }
  private marks = new WeakMap<Part, Target>();
  private mark(t: Train, p: Part): Target { let q = this.marks.get(p); if (!q) { const mid = V(); this.marks.set(p, (q = { key: p, r: 0.6, dead: false, meek: true, soul: true, get mid() { return mid.copy(p.pos).addScaledVector(p.up, 1); }, blow: (_: Blow) => this.scare(t) })); } return q; }
  readonly quarry: Quarry = {
    line: (from, dir, max) => { let best: ReturnType<Quarry['line']> = null; for (const t of this.list) { if (t.air || t.far > 260 || t.duck > 0) continue; for (const p of t.parts) { if (p.k !== 'walker' || p.who?.child) continue; const q = this.mark(t, p), k = a.copy(q.mid).sub(from).dot(dir); if (k < 0 || k > (best?.d ?? max)) continue; b.copy(from).addScaledVector(dir, k); if (b.distanceToSquared(q.mid) < 0.4) best = { d: k, head: false, t: q }; } } return best; },
    near: (at, r, out) => { for (const t of this.list) if (!t.air && t.far < 260 && t.duck <= 0) for (const p of t.parts) if (p.k === 'walker' && !p.who?.child) { const q = this.mark(t, p); if (q.mid.distanceTo(at) < r + 0.6) out.push(q); } }, noise: (at, loud) => { for (const t of this.list) if (!t.air && t.halt <= 0 && t.mid.distanceTo(at) < 25 * loud) t.halt = 3; },
  };
  dispose() { this.gone = true; this.quit(); this.raid?.dispose(); this.work.clear(); if (this.talk) this.stop(); for (const t of [...this.list]) this.drop(t); for (const s of this.stable) s.dispose(); this.ways?.dispose(); if (this.body.lamps === this.lamps) this.body.lamps = []; this.group.removeFromParent(); this.float.removeFromParent(); for (const M of [this.wheels, this.big]) M?.dispose(); for (const g of this.forms.values()) g.dispose(); for (const q of this.bin) q.dispose(); }
}
export default { suits: (d) => explorable(d) && d.type !== 'city', make: (b, c) => new Caravans(b, c) } satisfies WorldLayer;
