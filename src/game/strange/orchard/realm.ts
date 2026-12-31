import * as THREE from 'three';
import { TAU, clamp, damp, lerp, mixRgb, saturate, smoothstep, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { KNOWN } from '../../../universe/faces';
import { ACT, Crowd, type Walkers } from '../../../render/crowd';
import type { Act, Sight } from '../../field';
import type { Quarry } from '../../munitions';
import { Heaven, RealmBase, type StrangeCtx } from '../kit';
import { Goat, Moth, Whale, Worm, sphinx } from './beasts';
import { Clay, globe } from './clay';
import { CITY, DESK, Put, afterRain, dressOf, inside, late } from './dress';
import { Lawn } from './lawn';
import { ADRIFT, Ball, HOLE, Hoop, RING, SHELL, SPOT, WORLD, WORLDS, WORMHOLES, Within, off, round, v, within, type Body, type Nature, type V3, type WorldDef, type WorldId } from './plan';
import { Pull } from './pull';
import { BLOOMS, BOUGHS, HERE, curve, grow } from './skeleton';
import { Hum } from './sound';
import { Airs, Glows, Puffs, Rain, own, shared, solid, water, type Own } from './stuff';
import { Tale } from './tale';
import { flower, wood } from './wood';

/** One small world, as drawn. */
interface Place { def: WorldDef; ball: Ball; own: Own; mat: THREE.Material; group: THREE.Group; far: THREE.Mesh | null; near: THREE.Mesh | null; puffs: { i: number; p: V3; s: number; k: number }[]; sea: { mesh: THREE.Mesh; whale: { value: THREE.Vector4 }; lift: { value: number } } | null; geos: THREE.BufferGeometry[]; thick: number }
/** Sun: how far off it goes round, and its light when it is wound. */
const ORBIT = 430, SUN: Rgb = [9.2, 8.3, 7], STUCK = v(0.8, 0.34, 0.5).normalize(), AMBER: Rgb = [1, 0.56, 0.27];
const SKY = /* glsl */ `
  float h = d.y * 0.5 + 0.5; vec3 c = mix(vec3(0.035, 0.05, 0.12), vec3(0.17, 0.09, 0.2), smoothstep(0.75, 0.3, h)); c = mix(c, vec3(0.34, 0.17, 0.16), smoothstep(0.42, 0.05, h) * 0.55);
  float a = vfbm(d * 2.3 + 4.0, 5), b = vfbm(d * 5.1 - a * 2.0, 4); c += vec3(0.3, 0.14, 0.24) * smoothstep(0.45, 0.8, a) * 0.6 + vec3(0.09, 0.22, 0.26) * smoothstep(0.5, 0.85, b) * 0.5; c *= 0.75 + 0.6 * a;
  vec3 q = d * 150.0, i = floor(q), f = fract(q) - 0.5; float s = hash13(i), r = length(f - (vec3(hash13(i + 3.1), hash13(i + 7.7), hash13(i + 1.3)) - 0.5) * 0.5); c += step(0.985, s) * smoothstep(0.16, 0.0, r) * mix(vec3(1.0, 0.75, 0.5), vec3(0.7, 0.85, 1.0), fract(s * 977.0)) * (0.7 + 5.0 * fract(s * 331.0));
  c *= 0.72; return c + uGlow * (0.1 * pow(max(dot(d, uSunD), 0.0), 6.0) + 0.35 * pow(max(dot(d, uSunD), 0.0), 90.0));`;
/** Everything a birth takes, seconds. */
export const BIRTH = 21;

/** Standing in it. The tale of what there is to do is in `tale.ts`; this is the place, and how it is walked about in. */
export class Orchard extends RealmBase {
  door = { pos: v(), face: v(), reach: 2.1, label: 'Go back to your ship' }; override sun = { dir: STUCK.clone(), color: new THREE.Color() }; override eye = 0.86; readonly step = 'rock' as const;
  readonly s; readonly places = {} as Record<WorldId, Place>; readonly hoop: Hoop; readonly within: Within; readonly pull: Pull; readonly tale: Tale; readonly worm: Worm | null = null; whale!: Whale; goat!: Goat; moth: Moth | null = null; mothT = 0; readonly hum = new Hum();
  private sky: Heaven; private airs: Airs; puffs: Puffs; glows: Glows; private lawn: Lawn; private rain: Rain; private drip: Rain; private built = false; private work: Generator<void, void>; private lamps: { p: V3; r: number; c: Rgb; on?: () => number; /** What it goes about with, if it is measured from that. */ b?: Ball }[] = []; private lampO: THREE.Object3D;
  private airI = new Map<WorldId | 'within', number>(); private sunG = new THREE.Group(); private sunGlow = 0; private aimed = v(); private crowd: Crowd | null = null; folk!: Walkers; private spots: { at: () => V3; up: () => V3; face: () => V3; show: () => boolean; on: Body }[] = [];
  private late: THREE.Mesh | null = null; private torn = new THREE.Group(); private bolt: { m: THREE.Mesh; t: number; next: number }; private train: { m: THREE.Mesh; a: number }[] = []; arm: THREE.Mesh | null = null; private bud = new THREE.Group(); private petals: THREE.Mesh[] = []; pipI = 0; private wormMat: THREE.Material | null = null;
  readonly tether: { on: boolean; p: V3; vel: V3; ids: number[] } = { on: false, p: v(), vel: v(), ids: [] };
  /** 0 to 1: how far wound the sun is, how far the rain has got, how far the bough has come in; and seconds of a birth, or -1. */
  wound: number; bloom: number; healed: number; birth = -1; private orbit = 0; private ripe = 0; private cameraQ = new THREE.Quaternion(); private inQ = new THREE.Quaternion(); time = 0; private cut = 0;
  constructor(readonly c: StrangeCtx) {
    super(c.world, 'The Orchard of Small Worlds'); const w = c.world, s = this.s = shared(w), has = (x: string) => c.has(x);
    this.glow.setRGB(0.2, 0.19, 0.3); s.uHaze.value.set(0.13, 0.085, 0.16, 0.00034); this.wound = has('wound') ? 1 : 0; this.bloom = has('rained') ? 1 : 0; this.healed = has('graft') ? 1 : 0; this.ripe = this.wound; this.orbit = this.wound ? 0.5 : 0;
    for (const d of WORLDS) this.places[d.id] = this.place(d, d.id === 'fresh' ? this.nature : undefined);
    this.hoop = new Hoop(WORLD.ring, this.places.ring.ball.c); this.within = new Within(WORLD.hollow, this.places.hollow.ball.c); this.places.fresh.ball.open = has('born');
    const P = this.places; for (const id of ['bruise'] as const) P[id].ball.c.addScaledVector(ADRIFT, 1 - this.healed);
    const D = P.step.ball, dd = SPOT.door.clone().normalize(), dp = off(dd, 0.1, 0); void dp; const at = this.door.pos.copy(dd).multiplyScalar(13); D.setHeight(at, D.floor(at)); this.door.face.copy(SPOT.gardener).normalize().sub(dd).normalize(); at.addScaledVector(this.door.face, 1.15); D.setHeight(at, D.floor(at));
    this.pull = new Pull([...Object.values(P).map((p) => p.ball), this.hoop, this.within], D); this.pull.settle(D, at); this.pull.on = (what, to) => this.moved(what, to);
    this.sky = new Heaven(this, SKY, { uSunD: { value: this.sun.dir }, uGlow: { value: new THREE.Color() } }, `uniform vec3 uSunD, uGlow;\n${NOISE}`); this.sky.mesh.scale.setScalar(0.9);
    this.airs = new Airs(w, s, 15); this.puffs = new Puffs(w, s, 900); this.glows = new Glows(w, s, 1400); let r = new Rng(9); this.rain = new Rain(w, s, 1500, () => r.next()); r = new Rng(10); this.drip = new Rain(w, s, 170, () => r.next()); this.drip.u.uAmt.value = 0; this.fx.add(this.airs.mesh, this.puffs.mesh, this.glows.mesh, this.rain.mesh, this.drip.mesh);
    this.lawn = new Lawn(w.self, s, P.step.own); this.group.add(this.lawn.mesh); this.lampO = new THREE.Object3D(); const me = this; this.lampO.updateMatrixWorld = function () { me.late_(); }; this.group.add(this.lampO);
    this.bolt = { m: new THREE.Mesh(this.keep(new THREE.BufferGeometry()), this.keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 8, 11), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))), t: 0, next: 5 }; this.bolt.m.visible = false; this.bolt.m.frustumCulled = false; this.fx.add(this.bolt.m);
    this.tale = new Tale(this, c); if (!has('wormout')) this.worm = null; this.work = this.make();
  }
  get nature(): Nature { return this.c.has('seed:sea') ? 'sea' : this.c.has('seed:wild') ? 'wild' : 'warm'; }
  override get ready() { return this.built; }
  private place(def: WorldDef, nature?: Nature): Place { const ball = new Ball(def, nature), o = own(def.R, def.air, def.id === 'storm' ? 0.8 : 0.85), mat = solid(this.world.self, this.s, o), group = new THREE.Group(); this.group.add(group); this.bin.push(mat); return { def, ball, own: o, mat, group, far: null, near: null, puffs: [], sea: null, geos: [], thick: def.thick }; }
  private mesh(g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D, bin: { dispose(): void }[] = this.bin) { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; to.add(x); bin.push(g); return x; }

  // ---- Putting it up

  /** Everything on one world. */
  private *furnish(p: Place): Generator<void, void> {
    const { def, ball, group } = p, D = dressOf(def.id, this.nature), hole = def.id === 'hollow' ? (u: V3) => u.angleTo(SPOT.hole) < HOLE + 0.02 : undefined, n = def.R > 14 ? 46 : def.R > 9.6 ? 40 : 34, H = hole ? (u: V3) => (hole(u) ? -SHELL * 0.6 : ball.ground(u)) : ball.ground;
    const g = yield* globe(def.R, def.id === 'mountain' ? 54 : n, H, (u, h, st) => { const [c, k] = D.paint(u, h, st); return [c, k]; }, hole); p.geos.push(g); const skin = this.mesh(g, p.mat, group, p.geos); yield;
    // Most of the ground lets something plainer throw its shadow.
    if (!['mountain', 'storm', 'bruise', 'hollow'].includes(def.id)) { skin.castShadow = false; const plain = yield* globe(def.R * 0.985, 14, H, () => [[0, 0, 0], 0]), m = this.mesh(plain, this.dull, group, p.geos); m.receiveShadow = false; }
    const c = new Clay(), put = new Put(c, ball, new Rng(hash32(0xd4e5, WORLDS.indexOf(def)))); D.far(put); if (def.id !== 'bruise') this.stalk(p, c); p.far = this.mesh(c.build(), p.mat, group, p.geos); yield;
    if (D.near) { const e = new Clay(); D.near(new Put(e, ball, new Rng(hash32(0xd4e6, WORLDS.indexOf(def))))); p.near = this.mesh(e.build(), p.mat, group, p.geos); yield; }
    if (ball.sea > -Infinity) this.pour(p, def.id === 'fresh' ? [0.012, 0.13, 0.17] : [0.008, 0.075, 0.13], def.id === 'fresh' ? [0.1, 0.5, 0.46] : [0.07, 0.36, 0.36]);
    const r = new Rng(hash32(0xc10d, WORLDS.indexOf(def))); for (let i = 0; i < def.clouds; i++) { const y = 2 * r.next() - 1, a = r.next() * TAU, q = Math.sqrt(1 - y * y), u = v(Math.cos(a) * q, y, Math.sin(a) * q), ax = v(r.range(-0.4, 0.4), 1, r.range(-0.4, 0.4)).normalize(), rate = r.range(0.006, 0.02) * (def.id === 'storm' ? 3 : 1), h = r.range(def.low, def.high); for (let k = 0; k < (def.id === 'storm' ? 4 : 6); k++) { const w = off(u, (r.next() * def.puff * 1.7) / def.R, r.next() * TAU), size = def.puff * r.range(0.55, 1.15), pp = w.multiplyScalar(def.R + h + r.range(-0.2, 0.35) * def.puff), sol = def.id === 'storm' ? 0.85 : 0.62; p.puffs.push({ i: this.puffs.add(ball.c, def.R, pp, size, ax, rate, def.white, sol), p: pp, s: size, k: sol }); } }
  }
  private pour(p: Place, deep: Rgb, shoal: Rgb) { const whale = { value: new THREE.Vector4() }, lift = { value: 1 }, g = new THREE.IcosahedronGeometry(p.def.R, 34), u = v(), P = g.attributes.position!, C = new Float32Array(P.count * 3); g.deleteAttribute('uv'); const N = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { u.fromBufferAttribute(P, i).normalize(); u.toArray(N, i * 3); C[i * 3] = saturate(1 + p.ball.ground(u) / 1.15); } g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); const m = water(this.world.self, this.s, p.own, deep, shoal, whale, lift); p.geos.push(g); this.bin.push(m); const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; p.group.add(mesh); p.sea = { mesh, whale, lift }; }
  /** What it hangs by: up from its top to the nearest bough. Every one has two big leaves on it, as an apple does. */
  private stalk(p: Place, c: Clay, to?: V3) {
    const top = v(0, p.def.R + p.ball.ground(v(0, 1, 0)), 0), from = top.clone().add(p.ball.c); let best = to?.clone() ?? v(), bd = to ? 0 : 1e9; if (!to) for (const L of this.lines()) for (const q of L) { const d = q.distanceTo(from) + (q.y < from.y + 5 ? 60 : 0); if (d < bd) { bd = d; best = q; } }
    const e = best.clone().sub(p.ball.c), l = e.distanceTo(top), pts = curve([v(0, top.y - 0.5, 0), v(0, top.y + 3.2, 0), top.clone().lerp(e, 0.5).add(v(0, l * 0.14, 0)), e], 14), R = 0.34 + p.def.R * 0.012; c.mat('bark', [0.17, 0.12, 0.055]); c.tube(pts, pts.map((_, i) => R * (i === 0 ? 2.4 : i === 1 ? 1.35 : 1 - 0.25 * Math.sin((i / 14) * Math.PI))), 10, 0.12); p.ball.solids.push({ a: v(0, top.y, 0), b: v(0, top.y + 3.5, 0), r: R * 1.3, eye: true });
    for (const [k, a] of [[0.3, 0.4], [0.42, 3.3]] as const) { const q = pts[Math.round(k * 14)]!, w = v(Math.cos(a), 0.35, Math.sin(a)); c.mat('leaf', [0.075, 0.19, 0.03], 1.4); c.aim(q, w, () => c.leaf(4.2, 2.1, 0.35, 0.22, 8, [0.32, 0.46, 0.08])); }
  }
  private dull = this.keep(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); private L: V3[][] | null = null;
  private lines() { return (this.L ??= BOUGHS.map((B) => curve(B.pts.map((q) => v(...q)), 60).slice(B === BOUGHS[0] ? 22 : 0))); }
  private *make(): Generator<void, void> {
    const T = yield* grow(), P = this.places, w = this.world, has = (x: string) => this.c.has(x);
    // The tree, less what is close enough to need doing properly.
    const parts = yield* wood(T, w, w.self, this.s, HERE, this.glows, { near: 46, within: true }); this.group.add(parts.group); this.bin.push(...parts.bin);
    for (const [x, y, z, r, k] of [[-1130, 100, -1010, 1500, 0.05], [-500, 500, -900, 900, 0.03], [-900, -900, -200, 1400, 0.02]] as const) this.glows.add(v(x, y, z), r, [1, 0.62, 0.42], k);
    this.boughs(); yield;
    for (const d of WORLDS) { if (d.id === 'fresh' && !has('born')) continue; yield* this.furnish(P[d.id]); }
    WORLDS.forEach((d, i) => this.airI.set(d.id, i)); yield* this.hollowIn(); this.extras(); yield; this.people(); this.airsNow();
    const g = P.step.ball; const it = this.sow('step'); let r = it.next(); while (!r.done) { yield; r = it.next(); } void g; this.lawnSeed = r.value; this.built = true;
  }
  private lawnSeed: Float32Array | null = null;
  private sow(id: WorldId | 'within'): Generator<void, Float32Array> {
    if (id === 'within') return Lawn.sow(this.within.Ri, within, 34000, (u, h, r) => (u.angleTo(SPOT.hole) > HOLE + 0.1 && u.angleTo(DESK) > 0.09 && h < 0.5 ? (r.chance(0.09) ? [-(0.25 + 0.3 * r.next()), r.pick([[0.35, 0.75, 1], [1, 0.5, 0.85], [0.95, 0.85, 0.55]] as Rgb[])] : [0.16 + 0.3 * r.next(), mixRgb([0.07, 0.15, 0.17], [0.27, 0.42, 0.33], r.next())]) : null), 4, -1);
    const p = this.places[id], D = dressOf(id, this.nature); return Lawn.sow(p.def.R, p.ball.ground, id === 'desert' ? 15000 : (D.blades ?? 0), (u, h, r) => (id === 'desert' ? afterRain(u, r) : (D.grass?.(u, h, r) ?? null)), hash32(3, WORLDS.indexOf(p.def)));
  }
  /** The boughs overhead, from close enough to see the bark. */
  private boughs() {
    const c = new Clay(), r = new Rng(31), own0 = own(0, [0, 0, 0], 0), m = this.keep(solid(this.world.self, this.s, own0, 2.4)), B: Rgb = [0.21, 0.12, 0.085], leaves = (L: V3[], n: number, t0: number, big = 1) => { for (let i = 0; i < n; i++) { const x = (t0 + (1 - t0) * r.next()) * (L.length - 1.01), j = Math.floor(x), p = L[j]!.clone().lerp(L[j + 1]!, x - j), d = L[j + 1]!.clone().sub(L[j]!).normalize(), a = r.next() * TAU, w = round(d, a).addScaledVector(d, 0.6 * r.next()).add(v(0, 0.35, 0)).normalize(), l = r.range(1.5, 3.3) * big, g = r.next(), tw = p.clone().addScaledVector(w, r.range(1.2, 4.2) * big); c.mat('bark', [0.17, 0.11, 0.06]); if (r.chance(0.35)) c.rod([p.x, p.y, p.z], [tw.x, tw.y, tw.z], 0.11, 0.04, 4); c.mat('leaf', mixRgb([0.05, 0.15, 0.04], [0.2, 0.33, 0.06], g), 0.8); c.aim(tw, w, () => c.leaf(l, l * 0.5, 0.4, 0.2, 3, mixRgb([0.16, 0.3, 0.06], g > 0.85 ? [0.75, 0.32, 0.14] : [0.46, 0.55, 0.1], g)), 1, r.next() * TAU); } };
    BOUGHS.forEach((b, k) => { const n = 60, p = curve(b.pts.map((q) => v(...q)), n), at = (i: number) => { const x = (i / n) * (b.r.length - 1), j = Math.min(b.r.length - 2, Math.floor(x)); return lerp(b.r[j]!, b.r[j + 1]!, x - j); }; c.mat('bark', B); c.tube(p, p.map((_, i) => at(i) * 1.02), k ? 14 : 22, 0.13, true, (_t, up) => mixRgb(mixRgb([0.1, 0.06, 0.06], B, clamp(0.6 + 0.5 * up, 0, 1)), [0.09, 0.15, 0.04], smoothstep(0.3, 0.9, up) * 0.75)); leaves(p, k ? 190 : 520, k ? 0.1 : 0.42); });
    // Side shoots, to put leaves and flowers between the player and the dark.
    const main = this.lines()[0]!; for (let i = 0; i < 12; i++) { const p = main[Math.floor(6 + i * 2.6)]!, a = v(Math.sin(i * 2.4), 0.55 + 0.4 * r.next(), Math.cos(i * 2.4)).normalize(), q = [p, p.clone().addScaledVector(a, 9), p.clone().addScaledVector(a, 17).add(v(r.range(-3, 3), 3, r.range(-3, 3))), p.clone().addScaledVector(a, 26).add(v(r.range(-6, 6), 7, r.range(-6, 6)))], L = curve(q, 10); c.mat('bark', B); c.tube(L, L.map((_, j) => 1.1 * (1 - j / 11) + 0.1), 7, 0.1); leaves(L, 46, 0.25, 1.1); if (i % 2 === 0) this.star(c, q[3]!.clone().add(v(0, 1, 0)), a, r.range(2.2, 3.4), i); }
    for (const [i, p] of ([[-22, 72, -26], [6, 60, 6], [-70, 60, -26], [58, 58, -24], [-20, 28, -62], [90, 42, -14], [28, -2, -60]] as const).entries()) this.star(c, v(...p), v(0.2, 0.4, 0.8), 1.9 + (i % 3) * 0.5, i + 3);
    const mesh = this.mesh(c.build(), m, this.group); mesh.frustumCulled = false;
    // The bough that has come off, and what it left behind. One half goes with the bad world.
    const U = this.places.unripe.ball, J = SPOT.stump.clone().normalize().multiplyScalar(U.def.R + U.ground(SPOT.stump.clone().normalize()) + 1.35).add(U.c), a = new Clay(), b = new Clay(), O = v(...WORLD.bruise.at), up = curve([v(-34, 92, -58), v(-27, 78, -52), v(-26, 63, -42), J], 24); a.mat('bark', B); a.tube(up, up.map((_, i) => lerp(1.7, 0.62, i / 24)), 11, 0.16); for (let i = 0; i < 9; i++) { const w = i * 0.7; a.at(J.x + Math.cos(w) * 0.35, J.y, J.z + Math.sin(w) * 0.35, () => { a.mat('bark', [0.62, 0.43, 0.24]); a.lathe([[0.16, 0.3], [0.001, -0.35 - 0.3 * r.next()]], 4); }, 0, r.range(-0.4, 0.4), r.range(-0.4, 0.4)); } this.mesh(a.build(), m, this.group).frustumCulled = false; this.joint = J;
    const K = J.clone().sub(O), far = curve([K, K.clone().add(v(-3, 3, -8)), v(-4, 34, 26), v(-2, 40, 8), v(4, 36, -10), v(12, 30, -20)], 34); b.mat('bark', [0.15, 0.09, 0.075]); b.tube(far, far.map((_, i) => 0.6 + 0.9 * Math.sin((i / 34) * Math.PI) - 0.5 * (i / 34)), 11, 0.16); const top = this.places.bruise.ball.ground(v(0, 1, 0)) + 17, st = curve([v(0, top - 0.5, 0), v(0.5, top + 6, 1), v(-1, top + 14, 4), far[22]!], 14); b.tube(st, st.map((_, i) => (i ? 0.52 : 1.2)), 9, 0.14); this.places.bruise.ball.solids.push({ a: v(0, 17, 0), b: v(0, 20.5, 0), r: 0.7, eye: true }); for (let i = 0; i < 60; i++) { const q = far[4 + Math.floor(r.next() * 28)]!, w = v(r.range(-1, 1), -0.8, r.range(-1, 1)).normalize(), g = r.next(); b.mat('leaf', mixRgb([0.2, 0.11, 0.04], [0.36, 0.22, 0.06], g), 0.8); b.aim(q.clone().addScaledVector(w, 1.4), w, () => b.leaf(r.range(1.3, 2.6), 0.9, 0.7, 0.5, 3, [0.24, 0.1, 0.05]), 1, g * 9); } this.torn.add(this.mesh(b.build(), m, this.torn)); (this.torn.children[0] as THREE.Mesh).frustumCulled = false; this.group.add(this.torn);
    // Where it is tied, once it is.
    const d = new Clay(); d.mat('plain', [0.75, 0.68, 0.5]); for (let i = 0; i < 9; i++) d.at(0, -0.5 + i * 0.12, 0, () => d.lathe([[0.66, -0.06], [0.74, 0], [0.66, 0.06]], 16), 0, 0.12 * Math.sin(i), 0.1); d.mat('leaf', [0.3, 0.5, 0.08], 0.4); for (let i = 0; i < 7; i++) d.at(0, 0.7, 0, () => d.leaf(0.9, 0.42, 0.5, 0.2, 4, [0.6, 0.72, 0.16]), i * 0.9, 0.7); this.tie = this.mesh(d.build(), m, this.group); this.tie.position.copy(J); this.tie.visible = this.healed > 0;
  }
  joint = v(); tie!: THREE.Mesh;
  private star(c: Clay, p: V3, up: V3, r: number, i: number) { const col = BLOOMS[i % 5]!; flower(c, p, up.clone().normalize(), r, col, 6); this.glows.add(p.clone(), r * 4.6, col, 1.1, 1); this.lamps.push({ p: p.clone(), r: 48, c: [col[0] * 46, col[1] * 46, col[2] * 46] }); }
  /** Inside the hollow one. */
  private *hollowIn(): Generator<void, void> {
    const P = this.places.hollow, o = this.inOwn = own(-1, [0, 0, 0], 0), m = this.keep(solid(this.world.self, this.s, o)), g = yield* globe(this.within.Ri, 40, within, (u, h) => [mixRgb(mixRgb([0.14, 0.08, 0.24], [0.07, 0.17, 0.13], clamp(0.5 + 1.6 * h, 0, 1)), [0.5, 0.36, 0.7], smoothstep(HOLE + 0.2, HOLE, u.angleTo(SPOT.hole))), 5], (u) => u.angleTo(SPOT.hole) < HOLE + 0.02, true); this.den.push(this.mesh(g, m, P.group)); yield;
    const c = new Clay(), B = { def: P.def, solids: this.within.solids } as unknown as Ball; inside(new Put(c, B, new Rng(88), true)); // The rim, which has a thickness.
    const H = SPOT.hole, n = 64, m2 = 11; { const c = new Clay(), at = 0, u = v(), q = v(), P2 = P.ball; c.mat('stone', [0.5, 0.36, 0.7]);
      for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, G = P2.ground(off(H, HOLE + 0.1, a)), lump = 0.12 * Math.sin(a * 7) + 0.09 * Math.sin(a * 13 + 1), prof: [number, number][] = [[HOLE + 0.12, this.within.Ri + 0.5], [HOLE + 0.03, this.within.Ri - 0.75], [HOLE - 0.035, this.within.Ri - 0.4], [HOLE - 0.045, P.def.R - SHELL * 0.6], [HOLE - 0.05, P.def.R - 0.5], [HOLE - 0.045, P.def.R + G - 0.1], [HOLE - 0.02 + lump * 0.02, P.def.R + G + 0.26 + lump], [HOLE + 0.015, P.def.R + G + 0.32 + lump], [HOLE + 0.05, P.def.R + G + 0.14 + lump * 0.6], [HOLE + 0.085, P.def.R + G - 0.05], [HOLE + 0.13, P.def.R + G - 0.6]];
        prof.forEach(([e, R], j) => { u.copy(off(H, e, a)).multiplyScalar(R); const f = prof[Math.min(m2 - 1, j + 1)]!, g0 = prof[Math.max(0, j - 1)]!, de = (f[0] - g0[0]) * P.def.R, dR = f[1] - g0[1]; q.copy(off(H, e + 0.01, a)).sub(off(H, e, a)).normalize(); const nx = off(H, e, a).multiplyScalar(de).addScaledVector(q, -dR).normalize(); c.vert(u.x, u.y, u.z, nx.x, nx.y, nx.z); }); }
      for (let i = 0; i < n; i++) for (let j = 0; j < m2 - 1; j++) { const k = at + i * m2 + j; c.i.push(k, k + 1, k + m2, k + m2, k + 1, k + m2 + 1); } this.mesh(c.build(), P.mat, P.group); }
    // A little sun of its own, in a cage.
    c.mat('glow', [1, 0.72, 0.4], 9); c.ball(0, 0, 0, 0.55, 14); c.mat('gloss', [0.55, 0.38, 0.14], 0.2); for (let i = 0; i < 5; i++) c.at(0, 0, 0, () => c.lathe([[0.86, -0.03], [0.9, 0], [0.86, 0.03], [0.84, 0], [0.86, -0.03]], 28), i * 0.7, i * 0.63); this.den.push(this.mesh(c.build(), m, P.group)); this.glows.add(P.ball.c, 6, [1, 0.7, 0.4], 1.4); { // What it remembers, going about.
      const r = new Rng(64); for (let i = 0; i < 90; i++) { const y = 2 * r.next() - 1, a = r.next() * TAU, q = Math.sqrt(1 - y * y), R = r.range(6, this.within.Ri - 1.6); this.glows.add(v(Math.cos(a) * q, y, Math.sin(a) * q).multiplyScalar(R).add(P.ball.c), r.range(0.22, 0.6), BLOOMS[r.int(0, 4)]!, 1.6, 1); } } this.lamps.push({ p: P.ball.c.clone(), r: 60, c: [170, 118, 68], on: () => (this.pull.cur === this.within ? 1 : 0.5) }, { p: P.ball.c.clone().add(DESK.clone().multiplyScalar(-1).multiplyScalar(-this.within.Ri + 1.4)), r: 8, c: [9, 5.6, 2.6] });
  }
  private inOwn!: Own; private den: THREE.Mesh[] = [];
  private extras() {
    const P = this.places, M = (fn: (c: Clay) => void, p: Place, bin?: { dispose(): void }[]) => { const c = new Clay(); fn(c); return this.mesh(c.build(), p.mat, p.group, bin); }, spot = (id: WorldId, d: V3, lift = 0) => new Put(new Clay(), P[id].ball, new Rng(1)).on(d, lift).add(P[id].ball.c), has = (x: string) => this.c.has(x);
    this.whale = new Whale(P.pond.ball, P.pond.mat); P.pond.group.add(this.whale.body.mesh); this.bin.push(this.whale.body.geo); this.goat = new Goat(P.step.ball, P.step.mat); P.step.group.add(this.goat.group); this.bin.push(...this.goat.geos);
    M((c) => new Put(c, P.desert.ball, new Rng(1)).put(SPOT.sphinx, () => sphinx(c), { to: v(-0.2, 0.2, 0.95) }), P.desert); this.late = M((c) => late(new Put(c, P.desert.ball, new Rng(6))), P.desert); const T = SPOT.twig.clone().normalize(); this.late.position.copy(new Put(new Clay(), P.desert.ball, new Rng(1)).on(T, -0.05)); this.late.quaternion.setFromUnitVectors(v(0, 1, 0), T);
    // The hoop: turf and ballast, two rails, and something small that runs on them.
    const n = RING.tilt, Q = new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), n), hoop = M((c) => { const { r0, w, t } = RING, cols: Rgb[] = [[0.42, 0.32, 0.12], [0.5, 0.38, 0.15]]; for (const s of [1, -1]) { const prof: [number, number][] = [[r0 - w, s * t], [r0 - w * 0.5, s * t], [r0 - 0.62, s * t]], p2: [number, number][] = [[r0 + 0.62, s * t], [r0 + w * 0.6, s * t], [r0 + w, s * t]]; c.mat('ground', cols[0]!); c.lathe(s > 0 ? prof.slice().reverse() : prof, 150); c.lathe(s > 0 ? p2.slice().reverse() : p2, 150); c.mat('stone', [0.36, 0.31, 0.27]); c.lathe(s > 0 ? [[r0 + 0.62, s * t], [r0 - 0.62, s * t]] : [[r0 - 0.62, s * t], [r0 + 0.62, s * t]], 150); } c.mat('stone', [0.45, 0.32, 0.18]); c.lathe(Array.from({ length: 7 }, (_, i): [number, number] => [r0 + w + t * Math.sin((i / 6) * Math.PI), -t * Math.cos((i / 6) * Math.PI)]), 150); c.lathe(Array.from({ length: 7 }, (_, i): [number, number] => [r0 - w - t * Math.sin((i / 6) * Math.PI), t * Math.cos((i / 6) * Math.PI)]), 150);
      for (let i = 0; i < 170; i++) { const a = (i / 170) * TAU; c.at(Math.cos(a) * r0, t, Math.sin(a) * r0, () => { c.mat('bark', [0.2, 0.12, 0.08]); c.box(0, 0, 0, 0.95, 0.06, 0.2); }, -a); } c.mat('gloss', [0.6, 0.55, 0.5], 0.1); for (const q of [-0.3, 0.3]) c.lathe([[r0 + q + 0.03, t], [r0 + q + 0.03, t + 0.12], [r0 + q - 0.03, t + 0.12], [r0 + q - 0.03, t]], 150);
      const r = new Rng(12); for (let i = 0; i < 420; i++) { const a = r.next() * TAU, q = r0 + (r.chance(0.5) ? 1 : -1) * r.range(0.85, 2.1), s = r.chance(0.6) ? 1 : -1; c.at(Math.cos(a) * q, s * t, Math.sin(a) * q, () => { c.mat('leaf', mixRgb([0.4, 0.28, 0.08], [0.72, 0.56, 0.2], r.next()), 0.2); for (let k = 0; k < 4; k++) c.at(0, 0, 0, () => c.leaf(r.range(0.2, 0.42), 0.035, 0.5, 0, 2), k * 1.6, 0.25); }, 0, s > 0 ? 0 : Math.PI); } for (let i = 0; i < 9; i++) { const a = i * 0.71, s = i % 2 ? 1 : -1; c.at(Math.cos(a) * (r0 + 1.55), s * t, Math.sin(a) * (r0 + 1.55), () => { const p = new Put(c, P.ring.ball, r); void p; c.mat('bark', [0.3, 0.18, 0.1]); c.rod([0, 0, 0], [0.1, 0.9, 0], 0.05, 0.03); c.tuft(v(0.1, 1.15, 0), 0.45, 40, 0.24, () => r.next(), [0.12, 0.13, 0.03], [0.5, 0.42, 0.1]); }, i, s > 0 ? 0 : Math.PI); } }, P.ring); hoop.quaternion.copy(Q);
    for (let i = 0; i < 4; i++) { const m = M((c) => { const eng = !i; c.mat('gloss', [0.06, 0.06, 0.07], 0.4); for (const x of [-0.3, 0.3]) for (const z of [-0.32, 0.32]) c.at(x, 0.12, z, () => c.lathe([[0.001, -0.03], [0.12, -0.03], [0.12, 0.03], [0.001, 0.03]], 12), 0, 0, Math.PI / 2); c.mat('plain', eng ? [0.1, 0.28, 0.16] : [[0.55, 0.12, 0.07], [0.62, 0.42, 0.1], [0.12, 0.22, 0.42]][i - 1] as Rgb); c.box(0, 0.14, 0, 0.56, 0.1, 1.05); if (eng) { c.at(0, 0.44, -0.62, () => c.lathe([[0.001, 0], [0.21, 0], [0.22, 0.05], [0.22, 0.72]], 16), 0, Math.PI / 2); c.box(0, 0.24, 0.3, 0.54, 0.62, 0.42); c.mat('plain', [0.5, 0.1, 0.06]); c.box(0, 0.86, 0.3, 0.64, 0.05, 0.56); c.mat('gloss', [0.8, 0.58, 0.22], 0.1); c.at(0, 0.6, -0.42, () => c.lathe([[0.06, 0], [0.055, 0.24], [0.1, 0.32], [0.09, 0.34]], 12)); c.at(0, 0.62, -0.1, () => c.lathe([[0.09, 0], [0.09, 0.08], [0.001, 0.15]], 12)); c.mat('glow', LAMP, 8); c.ball(0, 0.62, -0.64, 0.05, 7); } else { c.box(0, 0.24, 0, 0.54, 0.24, 1, 1.06); c.mat('gloss', [0.3, 0.2, 0.5], 0.4); const r = new Rng(i); for (let k = 0; k < 9; k++) { const q: Rgb = [r.next() * 0.6, r.next() * 0.5, r.next() * 0.7]; c.mat('gloss', q, 0.4); c.ball(r.range(-0.17, 0.17), 0.52, r.range(-0.38, 0.38), 0.1, 8); } } }, P.ring); m.matrixAutoUpdate = false; this.train.push({ m, a: -i * 0.066 }); }
    // The handle of the winder, which goes round with whoever has hold of it.
    this.arm = M((c) => { const t1 = Math.acos(SPOT.key.y / SPOT.key.length()), pts = Array.from({ length: 12 }, (_, i) => { const t = 0.16 + (t1 - 0.16) * (i / 11), R = 6 + 0.55 + 0.75 * Math.sin((i / 11) * Math.PI) * (1 - i / 11); return v(Math.sin(t) * R, Math.cos(t) * R, 0); }); c.mat('gloss', [0.6, 0.38, 0.13], 0.2); c.tube(pts, pts.map((_, i) => 0.13 - i * 0.005), 9); const e = pts[11]!, u = e.clone().normalize(); c.stand(e, u, v(0, 0, 1), () => { c.mat('gloss', [0.8, 0.56, 0.22], 0.1); c.rod([0, -0.35, 0], [0, 0.42, 0], 0.07, 0.07, 9); c.mat('bark', [0.45, 0.12, 0.08]); c.rod([-0.75, 0.42, 0], [0.75, 0.42, 0], 0.055, 0.055, 9); for (const x of [-0.75, 0.75]) c.ball(x, 0.42, 0, 0.085, 9); }); }, P.winder);
    // The bud where the next one will be, and what holds it.
    const c = new Clay(); if (!has('born')) { this.stalk(P.fresh, c); this.bud.add(this.mesh(c.build(), P.fresh.mat, this.bud)); for (let i = 0; i < 12; i++) { const inner = i > 5, m = M((e) => { e.mat('leaf', inner ? [0.72, 0.2, 0.32] : [0.1, 0.24, 0.05], 0); e.leaf(inner ? 6 : 5, inner ? 3.6 : 3, -0.95, inner ? -0.5 : -0.42, 9, inner ? [0.98, 0.72, 0.6] : [0.42, 0.52, 0.12]); }, P.fresh); m.removeFromParent(); m.position.set(0, 11.2, 0); this.petals.push(m); this.bud.add(m); } this.budGlow = this.glows.add(P.fresh.ball.c, 14, [1, 0.6, 0.5], 0.7, 1); P.fresh.group.add(this.bud); }
    // The sun: a fire in a clockwork cage.
    const s = new Clay(); s.mat('glow', [1, 0.8, 0.5], 24); s.ball(0, 0, 0, 9, 26); s.mat('gloss', [0.6, 0.4, 0.15], 0.15); for (let i = 0; i < 6; i++) s.at(0, 0, 0, () => s.lathe([[13, -0.6], [13.8, -0.6], [13.8, 0.6], [13, 0.6], [13, -0.6]], 60), i * 0.52, i * 0.61 + 0.3); for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; s.at(Math.cos(a) * 14.4, 0, Math.sin(a) * 14.4, () => s.box(0, -0.8, 0, 1.4, 1.6, 1.2), -a); } const sm = this.mesh(s.build(), this.keep(solid(this.world.self, this.s, own(0, [0, 0, 0], 0), 6)), this.sunG); sm.castShadow = false; this.group.add(this.sunG); this.sunGlow = this.glows.add(v(), 90, [1, 0.72, 0.42], 5, 1);
    // Lamps.
    const L = (id: WorldId, d: V3, h: number, r: number, col: Rgb, on?: () => number) => { const p = spot(id, d, h); this.lamps.push({ p, r, c: col, on }); return p; }; L('step', SPOT.door, 2, 8, [5, 3, 1.3]); L('snow', this.doorWay(v()), 1.5, 9, [7, 4.2, 1.7]); L('snow', SPOT.house, 4.4, 12, [5, 3, 1.3]); const B = L('storm', SPOT.beacon, 4.1, 20, [26, 16, 7], () => 0.55 + 0.45 * Math.sin(this.time * 1.4)); this.glows.add(B, 5, [1, 0.66, 0.3], 1.6); L('mountain', off(SPOT.climber.clone().normalize(), 0.14, 0.2), 1, 5, [3, 1.8, 0.8]); L('city', SPOT.mayor, 2.4, 7, [3, 1.9, 0.9]); for (const [id, d, h] of [['step', SPOT.door, 2.05]] as const) this.glows.add(spot(id, d, h), 1.1, [1, 0.66, 0.3], 0.9);
    // Something down the holes shines, a bit.
    for (const w of WORMHOLES) this.lamps.push({ p: w.clone().multiplyScalar(P.bruise.def.R + 1.1), b: P.bruise.ball, r: 13, c: [2.2, 3.4, 1.1], on: () => 0.8 + 0.25 * Math.sin(this.time * 0.9 + w.x * 9) });
    this.pipI = this.glows.add(v(), 0, [1, 0.8, 0.4], 2, 1);
    if (!has('wormout')) { (this as { worm: Worm | null }).worm = new Worm(P.bruise.ball, P.bruise.mat); P.bruise.group.add(this.worm!.body.mesh); this.bin.push(this.worm!.body.geo); this.tale.wormed(this.worm!); } else this.hatch(); void this.wormMat;
    this.rain.u.uC.value = P.storm.ball.c; this.rain.u.uLow.value = 13; this.rain.u.uHigh.value = 17.5;
  }
  budGlow = -1;
  hatch() { if (this.moth) return; this.moth = new Moth(this.places.step.mat); this.mothOwn = own(0, [0, 0, 0], 0); const m = this.keep(solid(this.world.self, this.s, this.mothOwn)); for (const x of this.moth.group.children) { (x as THREE.Mesh).material = m; x.frustumCulled = false; } this.bin.push(...this.moth.geos); this.group.add(this.moth.group); }
  private mothOwn: Own | null = null;

  // ---- Who lives here

  private people() {
    const P = this.places, has = (x: string) => this.c.has(x), n = 4 + 16, ground = (id: WorldId, d: V3) => () => { const b = P[id].ball, p = d.clone().normalize(); return p.multiplyScalar(b.def.R + b.ground(p)).add(b.c); }, upOf = (id: WorldId, at: () => V3) => () => P[id].ball.up(at(), v()), to = (at: () => V3, t: () => V3) => () => t().sub(at());
    const add = (id: WorldId, d: () => V3, face: () => V3, show = () => true) => { const at = () => ground(id, d())(); this.spots.push({ at, up: upOf(id, at), face: to(at, face), show, on: P[id].ball }); };
    add('step', () => (has('over') ? off(SPOT.seedbed.clone().normalize(), 0.12, 1) : SPOT.gardener), () => (has('over') ? P.fresh.ball.c.clone().add(v(3, 12, 12)) : this.door.pos.clone())); if (has('over')) this.atBud(); const H = this.doorWay(v()); add('snow', () => H, () => P.snow.ball.c.clone().add(v(2, 6, 14)), () => this.wound > 0.6); add('mountain', () => SPOT.climber, () => this.door.pos.clone()); add('city', () => off(SPOT.mayor.clone().normalize(), 0.121, this.podium), () => ground('city', SPOT.mayor)());
    this.fennAt.copy(H);
    // Townspeople, on their rounds: along the streets that run round the city.
    const r = new Rng(41); for (let i = 0; i < 16; i++) { const t = CITY.rows[r.int(0, 5)]! + 0.15, a0 = r.next() * TAU, sp = r.range(0.018, 0.03) * (r.chance(0.5) ? 1 : -1), side = r.range(-0.02, 0.02), at = () => { const a = a0 + sp * this.time; return v(Math.cos(a) * Math.sin(t + side), Math.cos(t + side), Math.sin(a) * Math.sin(t + side)).multiplyScalar(9.53).add(P.city.ball.c); }; this.spots.push({ at, up: () => P.city.ball.up(at(), v()), face: () => { const a = a0 + sp * this.time; return v(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(Math.sign(sp)); }, show: () => true, on: P.city.ball }); }
    const w = this.folk = { count: n, pos: new Float32Array(n * 3), dir: new Float32Array(n * 3), up: new Float32Array(n * 3), speed: new Float32Array(n), seed: new Uint32Array(n), scale: new Float32Array(n).fill(0.17), uniform: new Float32Array(n * 3).fill(-1), trim: new Float32Array(n * 3), cast: new Uint8Array(n).fill(255), act: new Float32Array(n * ACT), tumble: new Float32Array(n * 5) } as Walkers;
    const set = (i: number, cast: number, seed: number, u: Rgb, t: Rgb, s: number) => { w.cast![i] = cast; w.seed[i] = seed; w.uniform!.set(u, i * 3); w.trim!.set(t, i * 3); w.scale![i] = s; }; set(0, 0, 0x7a35, [0.12, 0.2, 0.08], [0.5, 0.3, 0.1], 0.97); set(1, 0, 0x51f0, [0.3, 0.11, 0.08], [0.5, 0.45, 0.35], 0.95); set(2, 1, 0x3c11, [0.6, 0.2, 0.05], [0.1, 0.14, 0.2], 1); set(3, 6, 0x2201, [0.05, 0.05, 0.12], [0.6, 0.42, 0.12], 0.3); for (let i = 4; i < n; i++) { w.seed[i] = hash32(i, 77); w.cast![i] = r.int(0, 4); w.speed[i] = 0.9; }
    KNOWN.set(0x7a35, { sex: 'female', old: true }); KNOWN.set(0x51f0, { sex: 'male', old: true }); KNOWN.set(0x3c11, { sex: 'female', old: false });
    this.crowd = new Crowd(this.world, this.world.self, this.group, n, 5, 14); this.crowd.ambient.setRGB(0.05, 0.05, 0.07); this.stand(0, null);
  }
  /** The front door of the house. */
  fennP() { const b = this.places.snow.ball, u = off(SPOT.house.clone().normalize(), 0.245, 0); return this.doorWay(u).multiplyScalar(b.def.R + 0.1).add(b.c); }
  /** Which way the house faces, a step or so from its middle. */
  private doorWay(_u: V3) { const h = SPOT.house.clone().normalize(), f = v(0, -0.05, 1); f.addScaledVector(h, -f.dot(h)).normalize(); return h.multiplyScalar(Math.cos(0.26)).addScaledVector(f, Math.sin(0.26)); }
  private podium = 1.9; fennAt = v(); atBud() { const b = this.places.fresh.ball, s = this.spots[0]!; s.on = b; s.at = () => { const p = off(SPOT.seedbed.clone().normalize(), 0.13, 1); return p.multiplyScalar(b.def.R + b.ground(p)).add(b.c); }; s.up = () => b.up(s.at(), v()); }
  /** Where somebody stands: 0 the gardener, 1 the man in the house, 2 the climber, 3 the mayor. */
  who(i: number) { return this.spots[i]!.at(); }
  private stand(dt: number, feet: V3 | null) {
    const w = this.folk; this.spots.forEach((s, i) => { const p = s.at(), u = s.up(), f = s.face(), o = i * 3, show = s.show(); if (feet && i < 4 && feet.distanceTo(p) < (i === 0 ? 7 : 5)) f.copy(feet).sub(p); f.addScaledVector(u, -f.dot(u)); if (f.lengthSq() < 1e-5) f.copy(round(u, 0)); f.normalize(); if (!show) p.set(0, -4000, 0); w.pos.set([p.x, p.y, p.z], o); w.up.set([u.x, u.y, u.z], o); const k = dt > 0 && i < 4 ? damp(4, dt) : 1; f.set(lerp(w.dir[o]!, f.x, k), lerp(w.dir[o + 1]!, f.y, k), lerp(w.dir[o + 2]!, f.z, k)); f.addScaledVector(u, -f.dot(u)); if (f.lengthSq() < 1e-5) f.copy(round(u, 0)); f.normalize(); w.dir.set([f.x, f.y, f.z], o); });
    if (feet && this.tale.talking >= 0) { const A = w.act!, s = this.tale.talking * ACT, k = 0.35 + 0.3 * Math.sin(this.time * 2.1); A.set([0.26, 1.05 + 0.1 * Math.sin(this.time * 3), -0.32, k], s); } else for (let i = 0; i < 4; i++) w.act![i * ACT + 3]! *= 0.9;
    this.crowd?.update(dt, this.time, w, this.toLocal(this.c.cam, v()));
  }

  // ---- Walking about

  private moved(what: 'leap' | 'land' | 'caught', to: Body) { const c = this.c; if (what === 'leap') { c.audio.jump(); c.audio.whoosh(1); c.audio.chime(72, 0.5, 1.4); } else if (what === 'caught') { c.audio.whoosh(0.7); c.audio.chime(60, 0.6, 2); c.say('A leaf caught you', `It is taking you back to ${this.nameOf(to)}`); } else { c.audio.land(0.35); const id = to.def.id; if (!c.has(`saw-${id}`)) { c.done(`saw-${id}`); c.say(this.nameOf(to), to.def.sub); } if (id === 'pond' && to.sea > -Infinity) c.audio.splash(0.5); this.tale.arrived(id); } }
  nameOf(b: Body) { return b.key === 'within' ? 'the inside of The Long Memory' : b.def.id === 'fresh' ? this.tale.freshName : b.def.name; }
  override up(p: V3, out: V3) { return this.pull.upAt(p, out); }
  override height(p: V3) { return this.pull.cur.height(p); }
  override setHeight(p: V3, h: number) { this.pull.cur.setHeight(p, h); }
  override floor(p: V3) { return this.pull.cur.floor(p); }
  get sea() { return this.pull.flying ? -Infinity : this.pull.cur.sea; }
  private q = v(); private e = v(); private d = v();
  private press(b: Body, p: V3, r: number) { const { q, e, d } = this; for (const s of b.solids) { d.copy(s.b).sub(s.a); q.copy(p).sub(b.c).addScaledVector(this.pull.up, 0.5); const t = saturate(e.copy(q).sub(s.a).dot(d) / Math.max(d.lengthSq(), 1e-6)); e.copy(s.a).addScaledVector(d, t); q.sub(e); const l = q.length(), m = s.r + r; if (l < m && l > 1e-4) p.addScaledVector(q, (m - l) / l); } }
  override collide(p: V3, r: number) { if (!this.pull.flying) this.press(this.pull.cur, p, r); }
  override blocked(p: V3) {
    const c = this.pull.cur; if (!this.pull.flying && c.height(p) < c.floor(p) + 0.2) return true; for (const s of c.solids) if (s.eye) { const { q, e, d } = this; d.copy(s.b).sub(s.a); q.copy(p).sub(c.c); const t = saturate(e.copy(q).sub(s.a).dot(d) / Math.max(d.lengthSq(), 1e-6)); if (q.sub(e.copy(s.a).addScaledVector(d, t)).lengthSq() < s.r * s.r) return true; }
    return false;
  }
  stops(p: V3) { for (const w of Object.values(this.places)) if (w.ball.open && w.def.id !== 'hollow' && w.ball.height(p) < w.ball.floor(p)) return true; return this.blocked(p); }
  get held() { return !this.built || this.pull.flying || this.birth >= 0; }
  get sub() { return this.nameOf(this.pull.cur); }
  fell() { const D = this.places.step.ball; this.pull.settle(D, this.door.pos); this.c.put(this.door.pos, this.door.face, true); this.c.say('You were knocked out', 'The gardener found you and carried you back to The Doorstep.'); return true; }
  /** In at the hole and out of it. */
  private hollowed(w: NonNullable<StrangeCtx['walker']>) {
    if (this.pull.flying) return; const H = this.places.hollow.ball, c = this.pull.cur; if (c === H && H.height(w.pos) < -0.55 && w.pos.clone().sub(H.c).normalize().angleTo(SPOT.hole) < HOLE) { const u = off(SPOT.hole, 1.5, 2.1); this.pull.leap(w, this.within, u.multiplyScalar(this.within.Ri - within(u.clone().normalize())).add(H.c), { via: H.c.clone().addScaledVector(SPOT.hole, 5), pace: 12 }); if (!this.c.has('been-in')) { this.c.done('been-in'); this.c.say('The Long Memory', 'Down is outward in here. Walk into the hole to get out again.'); } }
    else if (c === this.within && this.within.height(w.pos) < -0.55) { const u = off(SPOT.hole, HOLE + 0.24, 0.3), b = H; this.pull.leap(w, b, u.multiplyScalar(H.def.R + H.ground(u.clone().normalize())).add(H.c), { via: H.c.clone().addScaledVector(SPOT.hole, H.def.R + 6), pace: 12 }); }
  }

  // ---- Every frame

  override update(dt: number, c: StrangeCtx) {
    this.time = c.time; if (!this.built) { const t = performance.now(); while (performance.now() - t < 9) if (this.work.next().done) break; this.lay(0, c); return; }
    const w = c.walker, P = this.places, has = (x: string) => c.has(x); this.toLocal(c.cam, this.cam); this.aimed.copy(c.look);
    if (w) { this.pull.step(dt, w, c.look, c.free && c.input.pressed('Space'), c.free && this.birth < 0 && !(c.armed.drawn && (c.armed.fight?.ads ?? 0) > 0.3)); this.gravity = this.pull.g; this.hollowed(w); }
    this.tale.update(dt, w); this.sunNow(dt); this.lay(dt, c); this.creatures(dt, c);
    if (w) { const b = this.pull.cur, id = b.key === 'within' ? 'within' as const : b.def.id, on = b instanceof Hoop ? null : id, p = P[b.def.id]; if (this.lawnSeed) { (this.lawn as unknown as { sown: Map<string, Float32Array> }).sown.set('step', this.lawnSeed); this.lawnSeed = null; }
      if (on) this.lawn.update(on, id === 'within' ? this.inOwn : p.own, w.pos.clone().sub(b.c), id === 'within' ? -1 : 1, id === 'desert' ? this.bloom : id === 'fresh' ? this.grown : 1, () => (id !== 'within' && id !== 'desert' && !dressOf(id, this.nature).grass ? null : this.sow(id))); this.lawn.mesh.visible = !!on; this.lawn.mesh.position.copy(b.c);
      this.hum.update(dt, c, this.pull.cur === this.within ? 'within' : b.def.id, this.pull.flying ? 1 : 0); }
    for (const p of Object.values(P)) { const far = p.def.id === 'fresh' ? 200 : this.cam.distanceTo(p.ball.c) - p.def.R; if (p.near) p.near.visible = far < 34; } const hv = this.cam.distanceTo(P.hollow.ball.c), see = hv < 19 || (hv < 46 && this.d.copy(this.cam).sub(P.hollow.ball.c).angleTo(SPOT.hole) < 1.15); for (const m of this.den) m.visible = see; const shut = this.pull.cur === this.within && !this.pull.flying && hv < 17; for (const q of Object.values(P)) q.group.visible = !shut || q === P.hollow || this.d.copy(q.ball.c).sub(this.cam).angleTo(SPOT.hole) < 1;
    if (this.birth >= 0) this.bear(dt, c); void has;
  }
  private cam = v(); grown = 1;
  private sunNow(dt: number) {
    const c = this.c; if (c.has('wound')) this.wound = Math.min(1, this.wound + dt / 7); this.orbit += (dt / 230) * TAU * smoothstep(0.3, 1, this.wound); const k = smoothstep(0, 1, this.wound), a = Math.atan2(STUCK.z, STUCK.x) + this.orbit, e = lerp(Math.asin(STUCK.y), 0.6 + 0.26 * Math.sin(this.orbit * 1 + 0.6), smoothstep(0, 0.6, Math.min(1, this.orbit * 2))), d = this.sun.dir.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).normalize();
    const col = mixRgb(AMBER, [1, 0.95, 0.86], k), br = lerp(0.62, 1, k) * (this.pull.cur === this.within ? 0 : 1); const was = this.inside > 0.4; this.inside += ((this.pull.cur === this.within ? 1 : 0) - this.inside) * (dt > 0 ? damp(2.5, dt) : 1); void br; if (this.inside > 0.4 !== was) this.airsNow(); const g = (1 - this.inside) * lerp(0.62, 1, k); this.sun.color.setRGB(SUN[0] * col[0] * g, SUN[1] * col[1] * g, SUN[2] * col[2] * g); this.s.uS.value.copy(d); this.s.uSun.value.setRGB(col[0] * lerp(0.6, 1, k), col[1] * lerp(0.6, 1, k), col[2] * lerp(0.6, 1, k));
    (this.sky.u.uGlow!.value as THREE.Color).setRGB(col[0] * 1.5, col[1] * 1.3, col[2] * 1.2); this.sunG.position.copy(d).multiplyScalar(ORBIT); this.sunG.rotation.set(this.orbit * 9, this.orbit * 14, 0); this.glows.set(this.sunGlow, this.sunG.position, 80 + 30 * k, col, lerp(1.6, 4, k), 1); this.eye = lerp(0.86, 1.25, this.inside) + 0.12 * (1 - k); this.glow.setRGB(lerp(lerp(0.2, 0.12, k), 0.14, this.inside), lerp(lerp(0.19, 0.12, k), 0.12, this.inside), lerp(lerp(0.3, 0.2, k), 0.2, this.inside));
    if (this.ripe < 1 && this.wound >= 1) this.ripe = Math.min(1, this.ripe + dt / 30); const U = this.places.unripe.own; U.uRipe.value = this.ripe * 0.62; U.uRipeC.value.setRGB(0.95, 0.42, 0.14);
    if (c.has('rained')) this.bloom = Math.min(1, this.bloom + dt / 9); if (this.late) { const s = smoothstep(0.15, 1, this.bloom); this.late.scale.setScalar(Math.max(0.001, s)); this.late.visible = s > 0.01; }
  }
  private inside = 0;
  /** Everything into its place, relative to the camera. */
  private lay(dt: number, c: StrangeCtx) {
    const P = this.places; this.sky.follow(this, c.cam, c.time); this.s.uT.value = c.time % 3600;
    if (c.has('graft') && this.healed < 1) { this.healed = Math.min(1, this.healed + dt / 10); const e = smoothstep(0, 1, this.healed); P.bruise.ball.c.copy(v(...WORLD.bruise.at)).addScaledVector(ADRIFT, 1 - e); P.bruise.ball.forget(); this.airsNow(); for (const q of P.bruise.puffs) this.puffs.move(q.i, P.bruise.ball.c, P.bruise.def.R); if (this.healed >= 1) { c.audio.close(0.8); c.shake(0.3); this.tale.arrivedBough(); } }
    for (const p of Object.values(P)) p.group.position.copy(p.ball.c); this.torn.position.copy(P.bruise.ball.c); if (this.petals.length && this.birth < 0) { this.pose(0, 0); this.bud.visible = !c.has('born'); } if (this.tie) this.tie.visible = c.has('graft');
  }
  airsNow() { const P = this.places; WORLDS.forEach((d, i) => { const p = P[d.id]; this.airs.set(i, p.ball.c, d.R, d.air, d.id === 'fresh' ? (p.ball.open ? p.thick : 0) : d.id === 'hollow' && this.inside > 0.4 ? 0 : p.thick, d.deep); }); this.airs.set(13, this.hoop.c, 1, [0, 0, 0], 0, 0.1); this.airs.set(14, this.hoop.c, 1, [0, 0, 0], 0, 0.1); }
  /** Last thing before it is drawn, with the camera where it is going to be: whose light is whose, and the ten nearest lamps. */
  private late_() {
    const w = this.world, view = w.camera.matrixWorldInverse, o = this.d.copy(this.pos).sub(w.camPos), L = w.self; for (const p of Object.values(this.places)) p.own.uWC.value.copy(p.ball.c).add(o); if (this.inOwn) this.inOwn.uWC.value.copy(this.within.c).add(o);
    const eye = this.pull.was_; const best = this.lamps.map((l) => { const p = l.b ? v().copy(l.p).add(l.b.c) : l.p; return { l, p, k: p.distanceTo(eye) / l.r }; }).filter((x) => x.k < 1.6).sort((a, b) => a.k - b.k).slice(0, 10); best.forEach(({ l, p: at }, i) => { const p = this.q.copy(at).add(o).applyMatrix4(view), k = l.on?.() ?? 1; L.uLamp.value[i]!.set(p.x, p.y, p.z, l.r); L.uLampC.value[i]!.set(l.c[0] * k, l.c[1] * k, l.c[2] * k); }); L.uLampN.value = best.length;
  }
  private creatures(dt: number, c: StrangeCtx) {
    const P = this.places, f = c.feet, rel = (id: WorldId) => (f ? f.clone().sub(P[id].ball.c) : null), S = P.pond;
    const nearW = !!f && f.distanceTo(this.whale.at.clone().add(S.ball.c)) < 7; if (this.whale.update(dt, nearW, this.tale.whaling)) { const k = f ? clamp(1 - f.distanceTo(S.ball.c) / 60, 0, 1) : 0; c.audio.song(k * 0.7, 1, 3); c.audio.spout(1, k * 0.8); this.blow = 1.4; }
    if (S.sea) S.sea.whale.value.set(this.whale.at.x, this.whale.at.y, this.whale.at.z, 3.6); this.breath(dt); this.goat.update(dt, rel('step')); this.stand(dt, f);
    const T = RING.tilt, x = v(1, 0, 0).cross(T).normalize(), z = T.clone().cross(x); for (const t of this.train) { t.a += dt * 0.09; const u = v().copy(x).multiplyScalar(Math.cos(t.a)).addScaledVector(z, Math.sin(t.a)), fw = v().copy(x).multiplyScalar(-Math.sin(t.a)).addScaledVector(z, Math.cos(t.a)).negate(), X = T.clone().cross(fw); t.m.matrix.makeBasis(X, T, fw).setPosition(u.multiplyScalar(RING.r0).addScaledVector(T, RING.t + 0.1)); t.m.matrixWorldNeedsUpdate = true; }
    if (f && this.pull.cur === this.hoop) for (const t of this.train) { const p = v().setFromMatrixPosition(t.m.matrix).add(this.hoop.c); if (p.distanceTo(f) < 0.85) { c.shove(v().setFromMatrixColumn(t.m.matrix, 2).multiplyScalar(-3).addScaledVector(this.pull.up, 3.4), 0.2); c.audio.horn(9, 0.4); break; } }
    if (this.worm) { const feet = this.pull.cur === P.bruise.ball && !this.pull.flying ? rel('bruise') : null; if (!this.worm.update(dt, feet, !!feet && this.worm.loose && c.input.held('KeyE') && this.worm.tail.distanceTo(feet) < 3.6)) { this.worm.body.mesh.removeFromParent(); (this as { worm: Worm | null }).worm = null; this.hatch(); this.mothT = 0; this.tale.mothed(); } }
    if (this.moth) { this.mothT += dt; const a = c.time * 0.16, m = P.bruise.ball.c.clone().lerp(v(6, 26, -28), smoothstep(0, 14, this.mothT)), r = lerp(22, 34, smoothstep(0, 14, this.mothT)), at = (q: number) => v(Math.cos(q) * r, 9 * Math.sin(q * 1.7) + 8, Math.sin(q) * r).add(m), p = at(a); this.moth.fly(p, at(a + 0.03).sub(p), c.time); }
    // Weather on a string.
    const t = this.tether; if (t.on && f) { const want = f.clone().addScaledVector(this.pull.up, 2.9).addScaledVector(c.look, -0.5).add(v(0.2 * Math.sin(c.time), 0, 0.2 * Math.cos(c.time * 0.8))); t.vel.addScaledVector(want.sub(t.p), dt * 26).multiplyScalar(Math.exp(-dt * 5.5)); t.p.addScaledVector(t.vel, dt); if (t.p.distanceTo(f) > 14) t.p.copy(f).addScaledVector(this.pull.up, 3); }
    if (t.ids.length) { const b = this.pull.cur; t.ids.forEach((i, k) => this.puffs.move(i, b.c, b.key === 'within' ? 1 : b.def.R, t.p.clone().sub(b.c).add(v(0.5 * Math.cos(k * 1.3) * (k ? 1 : 0), 0.18 * Math.sin(k * 2.1), 0.5 * Math.sin(k * 1.3) * (k ? 1 : 0))), 0.62 + 0.12 * (k % 3))); }
    const R = this.drip.u; R.uAmt.value += ((t.on ? 1.1 : this.pouring > 0 ? 2 : 0) - R.uAmt.value) * damp(4, dt); this.pouring -= dt; if (t.on || this.pouring > 0) { R.uC.value.copy(t.p); R.uUp.value.copy(this.pull.up); R.uWide.value = t.on ? 0.5 : 1.7; R.uHigh.value = -0.1; R.uLow.value = t.on ? -2.9 : -4.4; } this.drip.mesh.visible = R.uAmt.value > 0.02;
    const near = f ? clamp(1.2 - (f.distanceTo(P.storm.ball.c) - 13) / 60, 0, 1) : 0; this.rain.mesh.visible = near > 0; this.thunder(dt, c, near);
  }
  pouring = 0; private blow = 0; private spray: number[] = [];
  private breath(dt: number) { this.blow -= dt; if (!this.spray.length) for (let i = 0; i < 7; i++) this.spray.push(this.puffs.add(this.places.pond.ball.c, 16, v(0, 30, 0), 0.3, v(0, 1, 0), 0, [1, 1, 1], 0)); const k = clamp(this.blow / 1.4, 0, 1), W = this.whale; this.spray.forEach((i, j) => { const t = (1 - k) * 1.4 - j * 0.07; this.puffs.solid(i, this.blow > 0 && t > 0 ? 0.42 * k : 0); if (this.blow > 0) this.puffs.move(i, this.places.pond.ball.c, 16, W.at.clone().addScaledVector(W.up, 0.9 + 2.6 * t - 1.1 * t * t).add(v(0.3 * Math.sin(j * 2), 0, 0.3 * Math.cos(j * 2)).multiplyScalar(t)), 0.1 + 0.24 * Math.max(0, t)); }); }
  private thunder(dt: number, c: StrangeCtx, near: number) {
    const B = this.bolt; B.t -= dt; B.next -= dt; this.puffs.flash.value *= Math.exp(-dt * 5); B.m.visible = B.t > 0; if (B.next > 0 || near <= 0) return; B.next = 5 + Math.random() * 8; B.t = 0.16; this.puffs.flash.value = 3; const P = this.places.storm, a = Math.random() < 0.45 ? SPOT.beacon.clone().normalize() : v(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.4).normalize(), top = a.clone().multiplyScalar(17.6), foot = a.clone().multiplyScalar(a.angleTo(SPOT.beacon) < 0.01 ? 19.2 : 13 + P.ball.ground(a)); if (a.angleTo(SPOT.beacon) < 0.01) top.setLength(22); const pts: number[] = [], idx: number[] = []; let q = top.clone(); const x = round(a, 0), z = round(a, Math.PI / 2);
    for (let i = 1; i <= 9; i++) { const t = i / 9, n = top.clone().lerp(foot, t).addScaledVector(x, (Math.random() - 0.5) * 1.1 * (1 - t)).addScaledVector(z, (Math.random() - 0.5) * 1.1 * (1 - t)), o = pts.length / 3, wd = 0.05; for (const s of [x, z]) { const k = pts.length / 3; for (const [p, m] of [[q, -wd], [q, wd], [n, wd], [n, -wd]] as const) pts.push(p.x + s.x * m, p.y + s.y * m, p.z + s.z * m); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); } void o; q = n; }
    B.m.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); B.m.geometry.setIndex(idx); B.m.position.copy(P.ball.c); c.audio.rumble(0.5, near * near * 0.7, 'crack');
  }

  // ---- A world being born

  begin() { this.birth = 0; this.cut = 0; { // From the side the light is on, wherever there is a clear view.
      const C = this.places.fresh.ball.c, s0 = Math.atan2(this.sun.dir.z, this.sun.dir.x), e = v(), q = v(); let best = -1e9; for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU, d = Math.atan2(Math.sin(a - s0), Math.cos(a - s0)); let room = 30; for (let k = 0; k <= 4; k++) { const r = lerp(17, 44, k / 4); e.set(Math.cos(a), 0.1, Math.sin(a)).normalize().multiplyScalar(r).add(C); for (const p of Object.values(this.places)) if (p.def.id !== 'fresh') room = Math.min(room, e.distanceTo(p.ball.c) - p.def.R - 2); for (const L of this.lines()) for (const w of L) room = Math.min(room, q.copy(w).distanceTo(e) - 6); } const score = Math.min(room, 6) * 1.6 - Math.abs(Math.abs(d) - 0.95) * 5; if (score > best) { best = score; this.stand0 = a; } } } const p = this.places.fresh; (p.ball as { ground: (u: V3) => number }).ground = new Ball(p.def, this.nature).ground; p.ball.sea = this.nature === 'sea' ? 0 : -Infinity; p.ball.forget(); this.lawn.forget('fresh'); if (this.nature === 'wild') { p.def.air[0] = 0.35; p.def.air[1] = 0.5; p.def.air[2] = 1; } this.birthing = this.furnish(p); this.shown = false; p.ball.open = true; p.thick = 0; }
  private stand0 = 1.15; private birthing: Generator<void, void> | null = null; private shown = false;
  /** How a birth goes: the bud opens (0 to 5), a star comes on in it (5 to 8), and the star cools into somewhere (8 to 18). */
  private bear(dt: number, c: StrangeCtx) {
    const p = this.places.fresh, was = this.birth, k0 = p.group.children.length; if (this.birthing) { const t = performance.now(); while (performance.now() - t < 5) if (this.birthing.next().done) { this.birthing = null; break; } if (p.group.children.length > k0 || !this.shown) for (const x of p.group.children) if (x !== this.bud) x.visible = false; }
    this.birth += dt; const t = this.birth; if (t > 7.6 && this.birthing) { this.birth = 7.6; }
    const open = smoothstep(0.6, 5.5, t), fall = smoothstep(8, 14, t); this.pose(open, fall); const G = this.glows, C = p.ball.c, star = smoothstep(3.6, 7.4, t) * (1 - smoothstep(8.6, 14, t)); G.set(this.budGlow, C, 13 + 17 * star, mixRgb([1, 0.6, 0.5], [1, 0.84, 0.6], star), t > 16 ? 0 : (0.7 + 2.6 * star) * (1 - smoothstep(12, 16, t)), 1);
    if (was < 0.6 && t >= 0.6) c.audio.groan(0.5); for (const [at, n] of [[1.5, 60], [3, 64], [4.4, 67], [5.8, 72], [7.2, 76], [9, 79], [10.6, 84], [12.5, 72], [12.6, 76], [12.7, 79]] as const) if (was < at && t >= at) c.audio.chime(n, 1, 2.2); if (was < 7.7 && t >= 7.7) { c.audio.rumble(1, 0.6, 'thud'); c.shake(0.25); }
    if (t > 7.7) { this.shown = true; const s = Math.max(0.02, 1 - Math.exp(-(t - 7.7) * 0.75) * (1 + 0.25 * Math.sin((t - 7.7) * 2.6))); for (const x of p.group.children) if (x !== this.bud) { x.visible = true; x.scale.setScalar(s); } const hot = 1 - smoothstep(9.5, 14.5, t); p.own.uRipe.value = hot * 1.25; p.own.uRipeC.value.setRGB(9 * hot + 1, 3.2 * hot + 0.4, 0.9 * hot + 0.1); if (p.sea) p.sea.lift.value = lerp(0.86, 1, smoothstep(11.5, 16, t)); p.thick = WORLD.fresh.thick * smoothstep(11, 16.5, t); p.puffs.forEach((q) => this.puffs.solid(q.i, q.k * smoothstep(13, 17, t))); this.airsNow(); this.grown = smoothstep(15, 20, t); } else p.puffs.forEach((q) => this.puffs.solid(q.i, 0));
    if (t >= BIRTH) { this.birth = -1; this.bud.visible = false; p.own.uRipe.value = 0; for (const x of p.group.children) x.scale.setScalar(1); this.grown = 1; this.tale.born(); }
  }
  /** The petals: how far open, and how far fallen. */
  private pose(open: number, fall: number) { this.petals.forEach((m, i) => { const inner = i > 5, a = (i % 6) * (TAU / 6) + (inner ? 0.52 : 0), tilt = lerp(inner ? 2.72 : 2.62, inner ? 1.72 : 1.5, open) - 0.12 * Math.sin(this.time * 0.8 + i) * 0.2; m.rotation.set(0, 0, 0); m.quaternion.setFromEuler(new THREE.Euler(tilt, a, 0, 'YXZ')); m.position.set(Math.sin(a) * 9 * fall, 11.2 - 46 * fall * fall, Math.cos(a) * 9 * fall); m.scale.setScalar(lerp(1, 1.5, open) * (1 - 0.6 * smoothstep(0.7, 1, fall))); m.visible = fall < 0.99; }); }
  camera(pos: V3, quat: THREE.Quaternion, _dt: number): number | null {
    if (this.birth < 0) { if (this.cut > 0) this.cut = 0; return null; } const t = this.birth, C = this.places.fresh.ball.c, a = this.stand0 + 0.2 - 0.02 * t, r = lerp(44, 33, smoothstep(0, 9, t)) - 5 * smoothstep(12, 20, t), e = v(Math.cos(a), lerp(-0.08, 0.3, smoothstep(2, 18, t)), Math.sin(a)).normalize().multiplyScalar(r).add(C), look = C.clone().add(v(0, lerp(5, 1.2, smoothstep(5, 10, t)), 0));
    const k = smoothstep(0, 2.2, t) * (1 - smoothstep(BIRTH - 1.6, BIRTH, t)), m = new THREE.Matrix4().lookAt(e, look, v(0, 1, 0)); this.inQ.copy(this.quat).invert(); this.cameraQ.setFromRotationMatrix(m).premultiply(this.quat); const p = this.toLocal(pos, v()).lerp(e, k); this.toWorld(p, pos); quat.slerp(this.cameraQ, k); return lerp(64, 50, k);
  }

  // ---- What the rest of the game asks

  acts(feet: V3): Act[] { return this.built ? this.tale.acts(feet) : []; }
  sights(feet: V3): Sight[] { return this.built ? this.tale.sights(feet) : []; }
  prompts(): [string, string][] { return this.built ? this.tale.prompts() : []; }
  goal() { return this.built ? this.tale.goal() : null; }
  /** Only the worm can be hit. Everybody can hear. */
  readonly quarry: Quarry = { line: (a, b, m) => (this.built && this.worm ? this.worm.line(a, b, m) : null), near: (a, r, o) => { if (this.built) this.worm?.near(a, r, o); }, noise: () => { if (this.built) this.tale.bang(); } };
  override dispose() { this.work.return(); this.hum.dispose(); this.crowd?.dispose(); this.airs.dispose(); this.puffs.dispose(); this.glows.dispose(); this.rain.dispose(); this.drip.dispose(); this.lawn.dispose(); for (const p of Object.values(this.places)) for (const g of p.geos) g.dispose(); super.dispose(); }
}
const LAMP: Rgb = [1, 0.66, 0.28];
import { NOISE_GLSL as NOISE } from '../../../render/shaders/common';
