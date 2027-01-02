import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { trails } from '../../../render/outskirts-road';
import { roadMaterial } from '../../../render/outskirts-road';
import { Yard, blend, dull } from '../../../render/outskirts-yard';
import type { PlanetBody } from '../../../render/planet';
import { patchLit } from '../../../render/lit';
import { Kit } from '../../../render/stationkit';
import { Shell, leafKit, type Seat as Chair } from '../../../render/steads/moonbase';
import { GANTRY, HULK, RAIL, dishKit, gantryKit, harvesterKit, helmetKit, hookKit, hopperKit, landerKit, mark, shotKit, sunKit, truckKit } from '../../../render/steads/moonbase-marks';
import { LOCK, PURPOSE, aired, lanes, planBase, purposeOf, roomAt, type BasePlan, type Purpose } from '../../../universe/moonbase';
import { kinCast } from '../../../universe/peoples';
import type { Act, Ctx, Sight } from '../../field';
import type { Soul } from '../../places/open';
import { Folk, type Day, type Haunt, type Villager } from '../folk';
import { SteadPlace, V, type Stead } from '../kit';
import { light } from './bound';
import { Lock } from './lock';
import { COLOUR, Shifts } from './work';
import { Chat } from './talk';
import { Ball, Lap } from './toys';

type V3 = THREE.Vector3;
type Glow = import('../../../render/stationkit').Glints;
const a = V(), b = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), ONE = V(1, 1, 1), UP = V(0, 1, 0);
const rgb = (h: string): Rgb => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export interface Crew extends Villager { /** Indoors people have the air for it; outside they have a hat. */ eva: boolean; idx: number; held: number; pace: number }
export interface Deed { key: string; at: { x: number; y: number; z: number }; reach?: number; label: string | (() => string); hold?: number; when?(): boolean; off?(): string | null; fn(): void }
/** Something that goes about by itself along a closed way: patch points, metres along, metres a second. */
interface Goer { m: THREE.Mesh; way: { x: number; z: number; s: number }[]; long: number; at: number; v: number; now: number; top: number; r: number; dust: number; pause: number }
/** What one base remembers of the player, all in few bytes. */
export interface Memo { /** Jobs finished, by id; the day they were. */ j?: Record<string, number>; /** How many talks with each of the crew. */ f?: Record<string, number>; /** What was voted. */ v?: number; /** Best time round the lamps, tenths. */ t?: number; /** Games won. */ w?: number; /** Nights slept. */ n?: number; /** The day they last drank something; and last picked something, and what. */ c?: number; p?: [number, number]; /** A hen lives here now. */ h?: 1 }
export const memos = (c: Ctx) => c.bag<Record<string, Memo>>('moonbases', () => ({}));

export class MoonBase extends SteadPlace {
  readonly plan: BasePlan; readonly purpose: Purpose; readonly yard: Yard; readonly shell: Shell; readonly cols: readonly Rgb[];
  readonly locks: Lock[] = []; readonly crew: Crew[] = []; readonly deeds: Deed[] = []; folk: Folk | null = null; up = false;
  /** Out of doors and worth standing at. */ readonly out: Haunt[] = [];
  jobs: Shifts | null = null; chat: Chat | null = null; ball: Ball | null = null; lap: Lap | null = null;
  private goers: Goer[] = []; private part: Record<string, THREE.Mesh[]> = {}; private hats: THREE.InstancedMesh | null = null; private greeted = 0; private landed: { m: THREE.Mesh; x: number; y: number; z: number; t: number; burn: number }[] = []; private quake = 0; private bounce: { s: Soul; x: number; y: number; z: number; k: number }[] = []; private beam: PlanetBody['lamps'][number] | null = null; private tick2 = 0; private paint: THREE.Material | null = null;
  constructor(stead: Stead, body: PlanetBody, c: Ctx) {
    super(stead, body, c); this.purpose = purposeOf(body.def, stead); this.plan = planBase(this.purpose, stead.seed, this.ground); this.most = c.world.thrifty ? 8 : 14; const d = body.def, r = new Rng(stead.seed ^ 0xc01), C = this.culture.colours.map(rgb).map((q) => blend(q, [0.3, 0.3, 0.3], 0.18)); while (r.chance(0.5)) C.push(C.shift()!); this.cols = C;
    this.yard = new Yard(this.S, this.ground, this.look, r, this.lamps, this.sparks, { air: !!d.atmosphere, type: d.type, green: [0.1, 0.1, 0.1], night: false }); this.shell = new Shell(this.yard, this.plan, r, C);
    const go = (g: Generator<void>) => this.later(() => { const on = () => { if (!g.next().done) this.soon(on); }; on(); });
    go(this.shell.all()); go(mark(this.shell)); this.later(() => this.scatter(r)); this.raise(); this.later(() => this.movers()); this.later(() => this.settle()); this.later(() => this.tread()); this.later(() => { this.clear(this.yard.bare); this.jobs = new Shifts(this); this.chat = new Chat(this); this.ball = Ball.at(this); this.lap = new Lap(this); this.up = true; });
  }
  protected override get twinkles() { return 200; }
  /** Somebody sweeps. */ protected override recover() { this.cover.k = Math.min(this.cover.k, 0.13); super.recover(); }
  get memo(): Memo { const all = memos(this.c), k = `${this.c.star}/${this.body.def.id}/${this.stead.id}`, m = all[k]; return m && typeof m === 'object' ? m : (all[k] = {}); }
  keep() { this.c.keep(); } has2(w: string) { return this.has(w); } done2(w: string) { this.done(w); }
  /** Others who want a helmet out of doors. */ readonly extra: Soul[] = [];
  /** Days, local, since anybody counted. */
  get day() { return Math.floor(this.c.time / Math.max(60, this.body.def.day)); }
  spot(name: string, i = 0) { return this.yard.spots[name]?.[i] ?? null; }
  spots(name: string) { return this.yard.spots[name] ?? []; }
  deed(d: Deed) { this.deeds.push(d); return d; }
  /** Dust, ice or sparks, for whoever is at work here. */
  puff(k: number, n: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, wild: number, size = 1, life = 1) { this.puffs?.burst(k as never, n, x, y, z, vx, vy, vz, wild, size, life); }
  glowAt(x: number, y: number, z: number, c: Rgb, size: number, blink = 0) { this.marks2.push({ x, y, z, c, size, blink }); }
  readonly marks2: { x: number; y: number; z: number; c: Rgb; size: number; blink: number }[] = [];
  speak(...q: Parameters<SteadPlace['say']>) { this.say(...q); }
  act2(...q: Parameters<SteadPlace['act']>) { return this.act(...q); }
  shift(k: Kit, mat?: THREE.Material) { return this.mesh(this.whole(k), undefined, mat ?? (this.paint ??= this.many())); }
  private whole(k: Kit) { const g = k.build(), w = new Float32Array(k.nv * 4); for (let i = 3; i < w.length; i += 4) w[i] = 1; g.setAttribute('aTorn', new THREE.BufferAttribute(w, 4)); return g; }
  /** Crates, tanks and stones, wherever there is room for them. */
  private scatter(r: Rng) {
    const y = this.yard, P = this.plan, free = (x: number, z: number, m: number) => P.rooms.every((q) => Math.hypot(q.x - x, q.z - z) > Math.max(q.hx, q.hz) + m) && P.pads.every((q) => Math.hypot(q.x - x, q.z - z) > q.R + m * 0.6) && P.tubes.every((t) => { const dx = t.x1 - t.x0, dz = t.z1 - t.z0, l = Math.hypot(dx, dz) || 1, k = clamp(((x - t.x0) * dx + (z - t.z0) * dz) / l / l, 0, 1); return Math.hypot(t.x0 + dx * k - x, t.z0 + dz * k - z) > m + 1; }) && P.locks.every((l) => Math.hypot(l.x + Math.sin(l.a) * 7 - x, l.z + Math.cos(l.a) * 7 - z) > 6) && !this.S.shove(x, this.ground(x, z), z, m * 0.5);
    for (let i = 0, n = 0; i < 90 && n < 16; i++) { const e = r.range(0, 6.28), d = r.range(18, 74), x = Math.sin(e) * d, z = Math.cos(e) * d; if (!free(x, z, 2.6)) continue; n++; y.prop(r.pick(['stack', 'crate', 'barrels', 'tank', 'genny', 'store', 'stack']), x, z, r.range(0, 6.28)); }
    for (let i = 0, n = 0; i < 60 && n < 9; i++) { const e = r.range(0, 6.28), d = r.range(22, 90), x = Math.sin(e) * d, z = Math.cos(e) * d; if (!free(x, z, 1.4)) continue; n++; y.post(x, z, r.range(0, 6.28), 4.6); }
    for (let i = 0, n = 0; i < 40 && n < 2; i++) { const e = r.range(0, 6.28), d = r.range(40, 86), x = Math.sin(e) * d, z = Math.cos(e) * d; if (!free(x, z, 9)) continue; n++; for (let j = 0; j < 6; j++) y.prop('panel', x + (j % 3) * 5, z + (j > 2 ? 4.5 : 0), 0.4); }
    this.drawAll(y.k, y.props, true);
  }
  /** Lamplight on every corner, then one mesh of it and one of the panes. */
  private raise() {
    this.later(() => this.later(() => {
      const k = this.yard.k, near = this.lamps.map((l) => ({ ...l, q: l.r * l.r })), torn = new Float32Array(k.nv * 4).fill(0); for (let i = 3; i < torn.length; i += 4) torn[i] = 1; for (const [from, to, sky] of this.shell.roofed) for (let i = from; i < to; i++) torn[i * 4 + 3] = sky; let i = 0;
      const some = () => { const to = Math.min(k.nv, i + 3500); k.bake((x, y, z, nx, ny, nz, o) => { let r = 0.012, g = 0.0112, e = 0.0108; for (const l of near) { const dx = l.x - x; if (dx > l.r || dx < -l.r) continue; const dz = l.z - z, dy = l.y - y, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.q) continue; const d = Math.sqrt(d2) + 0.05, f = 1 - d / l.r, s = (Math.max(0, ((dx * nx + dy * ny + dz * nz) / d) * 0.8 + 0.2) * l.p * f * f) / (1 + d2 * 0.16); r += l.c[0] * s; g += l.c[1] * s; e += l.c[2] * s; } o[0] = r; o[1] = g; o[2] = e; }, i, to); i = to; if (i < k.nv) { this.soon(some); return; } this.soon(build); };
      const build = () => { const g = k.build(); g.setAttribute('aTorn', new THREE.BufferAttribute(torn, 4)); this.mesh(g); this.lights(); this.soon(() => { const m = patchLit(new THREE.MeshStandardMaterial({ color: 0xbfd6dc, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }), this.body.lit, { key: 'pane' }); this.bin.push(m); m.emissive.setRGB(1, 0.72, 0.42); m.emissiveIntensity = 0; this.pane = m; this.mesh(this.yard.glass, undefined, m, false).renderOrder = 3; }); };
      this.soon(some);
    }));
  }
  /** Everything that has somewhere to be. */
  private movers() {
    const P = this.plan, C = this.cols, r = new Rng(this.stead.seed ^ 0x90e5), p = this.purpose, m = P.mark;
    for (const l of P.locks) { const leaf = (v: number) => { const q = this.shift(leafKit(this.shell.accent)); q.position.set(l.x + Math.sin(l.a) * v, l.y, l.z + Math.cos(l.a) * v); q.rotation.y = l.a; return q; }; this.locks.push(new Lock(l, [leaf(0.32), leaf(LOCK.long - 0.16)])); }
    const way = (pts: readonly (readonly [number, number])[]) => { let w = pts.map(([x, z]) => [x, z] as [number, number]); for (let i = 0; i < 3; i++) w = w.flatMap(([x, z], j) => { const [u, v] = w[(j + 1) % w.length]!; return [[lerp(x, u, 0.25), lerp(z, v, 0.25)], [lerp(x, u, 0.75), lerp(z, v, 0.75)]] as [number, number][]; }); let s = 0; const out = w.map(([x, z], j) => { const [u, v] = w[(j + w.length - 1) % w.length]!; if (j) s += Math.hypot(x - u, z - v); return { x, z, s }; }); return { way: out, long: s + Math.hypot(w[0]![0] - w[w.length - 1]![0], w[0]![1] - w[w.length - 1]![1]) }; };
    for (const q of P.rounds) { const w = way(q), n = this.c.world.thrifty ? 1 : 2; for (let i = 0; i < n; i++) this.goers.push({ m: this.shift(truckKit(C[i % C.length]!, p === 'ice' || p === 'driver' || i ? 1 : 2)), ...w, at: (w.long * (i + r.next() * 0.3)) / n, v: 5.2 + i * 0.6, now: 5, top: 5, r: 2.9, dust: 0, pause: 0 }); }
    if (p === 'helium') for (let i = 0; i < 2; i++) { const e = 9 + i * 15, w = way([[m.x - 46, m.z - e], [m.x + 46, m.z - e], [m.x + 50, m.z], [m.x + 46, m.z + e], [m.x - 46, m.z + e], [m.x - 50, m.z]]); this.goers.push({ m: this.shift(harvesterKit(C[(i + 1) % C.length]!)), ...w, at: w.long * (0.1 + i * 0.55), v: 1.1, now: 1.1, top: 1.1, r: 4.6, dust: 0, pause: 0 }); }
    if (p === 'array') this.part.dish = this.spots('dish').map((s) => { const q = this.shift(dishKit(7.4, this.shell.accent)); q.position.set(s.x, s.y, s.z); return q; });
    if (p === 'ice') { const q = this.shift(hookKit(this.shell.accent)); q.position.set(m.x, 6, m.z); this.part.hook = [q]; }
    if (p === 'breakers') { const q = this.shift(gantryKit([0.62, 0.36, 0.05])), h = this.shift(hookKit(this.shell.accent)); q.position.set(m.x, this.ground(m.x, m.z), m.z); this.part.gantry = [q]; this.part.hook = [h]; }
    if (p === 'driver') this.part.shot = [0, 1].map(() => { const q = this.shift(shotKit()); q.visible = false; return q; });
    if (p === 'tube') { const s = this.spot('skylight')!, q = this.shift(sunKit(this.shell.accent)); q.position.set(s.x, s.y, s.z); this.part.sun = [q]; }
    if (p === 'flight') this.part.hopper = [0, 1, 2].map((i) => this.shift(hopperKit(C[i % C.length]!)));
    P.pads.slice(p === 'flight' ? 3 : 0, p === 'flight' ? 5 : 2).forEach((q, i) => { const s = this.spots('pad')[P.pads.indexOf(q)]!, e = this.shift(landerKit(C[(i + 1) % C.length]!, i === 0 && q.R > 9)); this.landed.push({ m: e, x: q.x, y: s.y + 0.05, z: q.z, t: r.range(0, 90) + i * 70, burn: 0 }); });
  }
  private settle() {
    const P = this.plan, H = this.shell.haunts, r = new Rng(this.stead.seed ^ 0xf01), W = lanes(P), D = PURPOSE[this.purpose], first = P.rooms.length + P.tubes.length * 2;
    // Outside, only where the nearest spot anybody can walk from is the foot of a lock's slope.
    const nearest = (x: number, z: number) => W.at.reduce((k, q, i) => (Math.hypot(q.x - x, q.z - z) < Math.hypot(W.at[k]!.x - x, W.at[k]!.z - z) ? i : k), 0), outdoors = (x: number, z: number, t: number, pose: Haunt['pose']) => { const n = nearest(x, z); if (n < first || (n - first) % 3 !== 2 || this.S.shove(x, this.ground(x, z) + 0.1, z, 0.5)) return; this.out.push({ x, z, r: t, pose }); };
    for (const l of P.locks) for (let i = 0; i < 5; i++) { const t = l.a + r.range(-0.75, 0.75), d = LOCK.long + l.run + r.range(4, 15); outdoors(l.x + Math.sin(t) * d, l.z + Math.cos(t) * d, r.range(0, 6.28), r.pick(['work', 'stand', 'kneel'])); } for (const s of ['cut', 'sorted', 'breech', 'winch', 'gate', 'horn', 'wrecks'] as const) { const q = this.spot(s); if (q) outdoors(q.x, q.z, q.r, 'work'); } for (const q of P.pads) { const t = r.range(0, 6.28); outdoors(q.x + Math.sin(t) * (q.R + 3), q.z + Math.cos(t) * (q.R + 3), t + Math.PI, 'stand'); }
    const mix = <T,>(l: T[]) => { for (let i = l.length - 1; i > 0; i--) { const j = r.int(0, i); [l[i], l[j]] = [l[j]!, l[i]!]; } return l; }, beds = mix([...H.bed]), desk = mix([...H.work]), eve = mix([...H.eve]), out = mix([...this.out]), at = (q: Chair, hide = false): Haunt => ({ x: q.x, y: q.y, z: q.z, r: q.r, pose: q.pose, ...(hide ? { in: true } : {}) });
    this.folk = new Folk(this, this.stead.seed, W); const cook = H.work.find((q) => q.pose === 'work' && P.rooms[q.room]!.kind === 'canteen');
    for (let i = 0; i < P.crew; i++) {
      // Three shifts, so that there is always somebody up, and the kettle is always on.
      const boss = i === 0, chef = i === 1 && !!cook, eva = !boss && !chef && (i % 4 === 2 || i % 7 === 3) && out.length > 0, up = (boss || chef ? 5 + i : (i % 3) * 8 + r.range(-0.8, 0.8) + 24) % 24, bed = beds[i % beds.length]!, w = boss ? at(H.work.find((q) => P.rooms[q.room]!.kind === 'lobby') ?? desk[0]!) : chef ? at(cook) : eva ? out.pop()! : at(desk[i % desk.length]!), day: Day = { home: at(bed, true), work: w, eve: at(eve[i % eve.length] ?? desk[0]!), up, bed: (up + 15.5) % 24 };
      const v = this.folk.join(day, boss ? D.chief : chef ? 'Cook' : D.trades[(i - 2 + D.trades.length * 4) % D.trades.length]!, this.stead.people, { hp: 60 }), e = v as Crew; e.eva = eva; e.idx = i; e.held = 0; e.pace = v.soul.pace ?? 1.3; if (v.people) v.soul.cast = kinCast(v.people); else { v.soul.cast = r.pick([1, 1, 3, 4, 7]); v.soul.cloth = dull(this.cols[i % this.cols.length]!, 0.9); } v.soul.onHurt = () => this.hurt(e); this.crew.push(e);
    }
    if (this.purpose === 'resort') this.spots('tramp').forEach((s, i) => { const q = this.add({ pos: V(s.x, s.y, s.z), seed: hash32(this.stead.seed, i, 0x7a), cast: i ? 4 : 1, cloth: this.cols[i % 3]!, trim: this.cols[(i + 1) % 3]!, curious: false }); this.bounce.push({ s: q, x: s.x, y: s.y, z: s.z, k: 0.8 + i * 0.13 }); });
    this.fires.push({ x: 0, y: this.ground(0, 0), z: 0, size: 0, smoke: 0 });
    const k = helmetKit(), g = this.whole(k), h = this.hats = new THREE.InstancedMesh(g, (this.paint ??= this.many()), this.most); h.instanceMatrix.setUsage(THREE.DynamicDrawUsage); h.frustumCulled = false; h.castShadow = true; h.count = 0; g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(this.most * 4).fill(1), 4)); this.group.add(h); this.bin.push(g, h);
  }
  private hurt(v: Crew) { this.regard.add(-12); this.c.law.report(v.soul.hp <= 0 ? 'murder' : 'assault', this.seat.global(v.soul.pos.x, v.soul.pos.y, v.soul.pos.z, V())); this.c.shout(v.name, v.soul.hp <= 0 ? '…' : 'We share the air in here! Stop that!'); }
  /** Where the wheels have been. */
  private tread() {
    const P = this.plan, w = this.c.world, mat = roadMaterial(this.body, w.tex.detail, { value: 0 }), list: { way: [number, number][]; half: number }[] = this.goers.filter((g, i) => g.top > 2 && i % 2 === 0).map((g) => ({ way: [...g.way.filter((_, i) => i % 2 === 0).map((q): [number, number] => [q.x, q.z]), [g.way[0]!.x, g.way[0]!.z]], half: 2.2 }));
    for (const [i, l] of P.locks.entries()) { const s = (n: number): [number, number] => [l.x + Math.sin(l.a) * n, l.z + Math.cos(l.a) * n], p = P.pads[Math.min(i, P.pads.length - 1)]!, e = s(LOCK.long + l.run + 1), f = s(LOCK.long + l.run + 9), d = Math.atan2(p.x - f[0], p.z - f[1]); list.push({ way: i < 2 ? [e, f, [p.x - Math.sin(d) * (p.R + 1), p.z - Math.cos(d) * (p.R + 1)]] : [e, f], half: 1.3 }); }
    this.bin.push(mat); const it = trails(this.seat, this.body, this.ground, list), on = () => { const n = it.next(); if (!n.done) { this.soon(on); return; } const q = new THREE.Mesh(n.value, mat); q.position.copy(this.seat.origin); q.receiveShadow = true; this.body.group.add(q); this.bin.push(n.value, { dispose: () => this.body.group.remove(q) }); }; this.later(on);
  }

  // ---- Every frame

  /** Somewhere with air and a roof: patch metres. */
  aired(x: number, z: number, y?: number) { return aired(this.plan, x, z, y); }
  get indoors() { return this.up && this.far < 200 && aired(this.plan, this.me.x, this.me.z, this.me.y); }
  /** Which room the player is in, if any. */
  get room() { const i = roomAt(this.plan, this.me.x, this.me.z, this.me.y); return i < 0 ? null : this.plan.rooms[i]!; }
  who(trade: string) { return this.crew.find((v) => v.trade === trade && v.soul.hp > 0) ?? null; }
  /** How much of its light there is, 0 to 1. Call every frame: it is put right at the start of each. */
  dim(k: number) { if (k >= 1 && !this.out2) return; this.out2 = k < 1; (this.u.uDim!.value as THREE.Color).multiplyScalar(k); if (this.body.lamps === this.mine) this.body.dim *= k; if (k < 0.5) { if (this.sparks.length) { this.kept = this.sparks; this.sparks = []; } } else if (this.kept) { this.sparks = this.kept; this.kept = null; } }
  private pane: THREE.MeshStandardMaterial | null = null; private out2 = false; private kept: MoonBase['sparks'] | null = null;
  /** Shakes everything that is not nailed down. */
  tremor(secs: number) { this.quake = Math.max(this.quake, secs); this.c.audio.rumble(1, 1, 'roar'); }
  tick(dt: number) {
    const c = this.c; if (!this.up) return; const feet = c.feet && !c.room ? this.me : null;
    if (this.far > 700) { for (const g of this.goers) g.m.visible = false; return; }
    if (this.far < this.stead.radius && c.feet) c.found(this.site, PURPOSE[this.purpose].what.replace(/\.$/, ''));
    this.folk!.update(dt); this.queue(dt);
    for (const l of this.locks) { const [, v] = l.local(this.me.x, this.me.z), d = Math.hypot(l.plan.x - this.me.x, l.plan.z - this.me.z); void v; if (l.left > 0 && this.puffs && d < 40) { const m = LOCK.long * (0.2 + Math.random() * 0.6), e = Math.random() < 0.5 ? -1 : 1, x = l.plan.x + Math.sin(l.plan.a) * m + Math.cos(l.plan.a) * e, z = l.plan.z + Math.cos(l.plan.a) * m - Math.sin(l.plan.a) * e; if (Math.random() < dt * 40) this.puffs.put(3, x, l.plan.y + 0.3, z, -Math.cos(l.plan.a) * e * 1.5, 1.2, Math.sin(l.plan.a) * e * 1.5, 2.4, 1); } if (l.update(dt, feet, c.audio, clamp(1.3 - d / 14, 0, 1))) this.through(l.side); }
    // From outside, every window is somebody at home. From inside it is a window.
    if (this.pane) { a.copy(this.body.sunDir).applyQuaternion(q1.copy(this.body.quat).invert()); const dark = clamp(0.16 - a.dot(this.stead.dir) * 2.2, 0, 1), to = this.indoors || this.kept ? 0 : 2.2 * dark * (this.u.uDim!.value as THREE.Color).r; this.pane.emissiveIntensity += (to - this.pane.emissiveIntensity) * damp(3, dt); }
    this.going(dt); this.machines(dt); this.ships(dt);
    for (const q of this.bounce) { const T = Math.sqrt(this.body.def.gravity) > 1.6 ? 2.1 : 3.1, t = (((c.time * q.k) / T) % 1) * 2 - 1; q.s.pos.set(q.x, q.y + (1 - t * t) * 3.6, q.z); q.s.pose = t > -0.5 && t < 0.5 ? 'wave' : 'stand'; q.s.face.set(Math.sin(c.time * 0.7 * q.k), 0, Math.cos(c.time * 0.7 * q.k)); }
    if (this.quake > 0) { this.quake -= dt; const k = Math.min(1, this.quake / 2); c.shake(0.1 * k); if (Math.random() < dt * 9) { const e = Math.random() * 6.28, d = Math.random() * 30, x = this.me.x + Math.sin(e) * d, z = this.me.z + Math.cos(e) * d; this.puffs?.burst(5, 3, x, this.indoors ? this.me.y + 2.4 : this.ground(x, z), z, 0, 0.6, 0, 1.4); } }
    this.jobs!.tick(dt); this.ball?.tick(dt); this.lap!.tick(dt); this.chat!.tick(dt); this.wear();
    if (this.talking && c.talk.isOpen && c.feet && Math.hypot(this.me.x - this.talking.x, this.me.z - this.talking.z) > 6) { c.talk.close(); this.talking = null; }
    if (this.far < 150 && c.feet && !this.greeted) { this.greeted = 1; if (this.hail()) this.chat!.hail(); }
    // No wind out there; in here, fans.
    if ((this.tick2 -= dt) < 0 && this.indoors && !c.room) { this.tick2 = 5 + Math.random() * 3; c.audio.drone(38, 0.12, 7); }
  }
  /** The air has come, or gone. */
  private through(side: 'in' | 'out') { const c = this.c; if (side === 'in') { if (!this.has('in')) { this.done('in'); this.regard.add(2); } } else if (!this.has('outside')) { this.done('outside'); if (!light.on) c.say('You are outside', 'Jump, and take your time about it.'); } }
  /** People wait for doors, as people do. */
  private queue(dt: number) {
    for (const v of this.crew) {
      const s = v.soul; if (s.gone || !s.goal) { s.pace = v.pace; continue; } let wait = false;
      for (const l of this.locks) { const [u, w] = l.local(s.pos.x, s.pos.z); if (Math.abs(u) > 2.2 || w < -1.6 || w > LOCK.long + 1.6) continue; const [, g] = l.local(s.goal.x, s.goal.z), out = g > w; if (out && w < 0.3 && g > 0.3) { if (!l.isOpen('in')) { l.want('in'); wait = true; } } else if (out && w < LOCK.long - 0.1 && g > LOCK.long) { if (!l.isOpen('out') && w > LOCK.long - 1.6) { l.want('out'); wait = true; } } else if (!out && w > LOCK.long - 0.1 && g < LOCK.long) { if (!l.isOpen('out')) { l.want('out'); wait = true; } } else if (!out && w > 0.3 && g < 0.3 && w < 1.8 && !l.isOpen('in')) { l.want('in'); wait = true; } }
      if (wait) { s.pace = 0.001; v.wait = Math.max(v.wait, 6); v.held += dt; } else { s.pace = v.pace; v.held = 0; }
    }
  }
  private mover(m: THREE.Object3D, x: number, z: number, dx: number, dz: number, lift = 0, half = 2) { const f = this.ground(x + dx * half, z + dz * half), e = this.ground(x - dx * half, z - dz * half), r = this.ground(x + dz * 1.3, z - dx * 1.3), l = this.ground(x - dz * 1.3, z + dx * 1.3); a.set(dx * half * 2, f - e, dz * half * 2).normalize(); b.set(dz * 2.6, r - l, -dx * 2.6).normalize(); const up = V().crossVectors(a, b).normalize(); b.crossVectors(up, a); m4.makeBasis(b, up, a); m.quaternion.setFromRotationMatrix(m4); m.position.set(x, Math.max(f, e, (f + e) / 2) * 0.5 + this.ground(x, z) * 0.5 + lift, z); }
  /** Rovers going out and coming back, and giving way. */
  private going(dt: number) {
    for (const g of this.goers) {
      g.m.visible = true; const ahead = V(), p = g.m.position; let stop = false; const at = (s: number) => { s = ((s % g.long) + g.long) % g.long; let lo = 0, hi = g.way.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (g.way[m]!.s <= s) lo = m; else hi = m - 1; } const A = g.way[lo]!, B = g.way[(lo + 1) % g.way.length]!, l = (lo + 1 < g.way.length ? B.s : g.long) - A.s || 1, t = (s - A.s) / l; return ahead.set(lerp(A.x, B.x, t), 0, lerp(A.z, B.z, t)); };
      const gap = (x: number, z: number, r: number) => { const f = at(g.at + g.r + 1.5), d = Math.hypot(f.x - x, f.z - z); return d < r + 1.6; }; if (this.c.feet && !this.c.room && this.me.y - p.y < 4 && gap(this.me.x, this.me.z, 1)) stop = true; for (const o of this.goers) if (o !== g && gap(o.m.position.x, o.m.position.z, o.r)) { const mine = g.top > o.top || (g.top === o.top && g.at > o.at); stop ||= mine; } if (this.c.craft.parked && this.c.parked) { this.seat.local(this.c.parked, b); if (gap(b.x, b.z, this.c.craft.radius)) stop = true; }
      g.pause = stop ? g.pause + dt : 0; if (g.pause > 9) stop = false; g.now += ((stop ? 0 : g.top) - g.now) * damp(1.6, dt); g.at = (g.at + g.now * dt) % g.long; const A = at(g.at).clone(), B = at(g.at + 1.5), l = Math.hypot(B.x - A.x, B.z - A.z) || 1; this.mover(g.m, A.x, A.z, (B.x - A.x) / l, (B.z - A.z) / l, 0, g.r * 0.7);
      if (stop && this.far < 40 && g.pause - dt <= 0) this.c.audio.horn(hash32(this.stead.seed, g.r), 0.4);
      if ((g.dust -= dt * g.now) < 0 && this.puffs && p.distanceTo(this.me) < 130) { g.dust = 1.2; const big = g.top < 2; this.puffs.put(5, p.x - ((B.x - A.x) / l) * g.r, p.y + 0.3, p.z - ((B.z - A.z) / l) * g.r, (Math.random() - 0.5) * 2, big ? 2.4 : 1.1, (Math.random() - 0.5) * 2, big ? 3 : 1.3, 1.3); if (big) this.puffs.put(5, p.x + ((B.x - A.x) / l) * 6, p.y + 0.5, p.z + ((B.z - A.z) / l) * 6, (Math.random() - 0.5) * 3, 2, (Math.random() - 0.5) * 3, 2, 1); }
    }
  }
  /** What the crane is doing, for whoever has the crane. */ readonly crane = { x: 0, z: 0, drop: 0, busy: false };
  /** What the hoist is doing. */ hoist = { depth: 0, mine: false, /** Where the next block is. */ want: 0.5 };
  /** Where all the dishes are looking: turn about up, and height. */ readonly aim = { az: 0.4, el: 0.9, toAz: 0.4, toEl: 0.9, held: false, t: 20 };
  private machines(dt: number) {
    const c = this.c, t = c.time, m = this.plan.mark, P = this.part, near = clamp(1.2 - this.far / 200, 0, 1);
    if (P.dish) { const A = this.aim; if (!A.held && (A.t -= dt) < 0) { A.t = 50; A.toAz += (Math.random() - 0.5) * 2; A.toEl = 0.35 + Math.random() * 0.9; } const k = clamp(A.toAz - A.az, -0.25 * dt, 0.25 * dt), e = clamp(A.toEl - A.el, -0.15 * dt, 0.15 * dt); A.az += k; A.el += e; if (Math.abs(k) > 0.12 * dt && near > 0 && Math.random() < dt * 1.4) c.audio.machine('wind', 0.12 * near, 1); q1.setFromAxisAngle(UP, A.az).multiply(q2.setFromAxisAngle(a.set(1, 0, 0), -A.el)); for (const d of P.dish) d.quaternion.copy(q1); }
    if (P.hook && this.purpose === 'ice') { const H = this.hoist; if (!H.mine) { const s = (t % 46) / 46, want = s < 0.35 ? smoothstep(0, 0.35, s) : s < 0.5 ? 1 : 1 - smoothstep(0.5, 0.9, s); H.depth = want; } const g = this.ground(m.x, m.z); P.hook[0]!.position.set(m.x, g + lerp(13, -6, H.depth), m.z); if (this.puffs && this.far < 160 && Math.random() < dt * 14) { const e = Math.random() * 6.28; this.puffs.put(3, m.x + Math.sin(e) * 3, g + 0.2, m.z + Math.cos(e) * 3, (Math.random() - 0.5) * 0.8, 3 + Math.random() * 3, (Math.random() - 0.5) * 0.8, 4, 3); } }
    if (P.gantry) { const K = this.crane; if (!K.busy) { const s = t * 0.045; K.x = Math.sin(s) * 30; K.z = Math.sin(s * 2.7) * 9; K.drop = 0.5 + 0.45 * Math.sin(s * 5.1); } const g = P.gantry[0]!, y = this.ground(m.x, m.z) + 0.1; g.position.set(m.x + K.x, y, m.z); P.hook![0]!.position.set(m.x + K.x, y + lerp(GANTRY.high - 2.4, 1.2, K.drop), m.z + K.z); if (this.puffs && near > 0 && Math.random() < dt * 22) { const i = Math.floor(t / 9) % 3, x = m.x + [-9, 6, 15][i]!, z = m.z + HULK.rad * 0.75; this.puffs.burst(0, 3, x, y + 4.5, z, 0, 0.5, 2.5, 4, 1.2); this.glowAt(x, y + 4.5, z, [3, 4, 5], 3.4); if (Math.random() < 0.2) c.audio.rub(0.1 * near, 0); } }
    if (P.shot) { const T = 34; P.shot.forEach((q, i) => { const s = (t + i * 17) % T, run = 3.2; q.visible = s < 11; if (!q.visible) return; const on = s < run, e = (s / run) ** 2, z = on ? lerp(RAIL.from + 4, RAIL.to, e) : RAIL.to + (s - run) * 166, h = (w: number) => { let n = 0; for (let j = -2; j <= 2; j++) n += this.ground(m.x + clamp(w + j * 14, RAIL.from, RAIL.to), m.z); return n / 5 + RAIL.high(w); }, top = h(RAIL.to), slope = (top - h(RAIL.to - 3)) / 3, y = on ? h(z) : top + slope * (z - RAIL.to) - 0.5 * this.body.def.gravity * (s - run) ** 2 * 0.3; q.position.set(m.x + z, y + 1, m.z); q.quaternion.setFromUnitVectors(UP, a.set(1, on ? (h(z + 2) - h(z - 2)) / 4 : slope, 0).normalize()); this.glowAt(m.x + z, y + 1, m.z, [1.4, 2.8, 5], on ? 4 : 7); if (on && s < dt * 1.5 && near > 0) c.audio.machine('beam', 0.8 * near, 2); if (!on && s - dt < run && near > 0) { c.audio.boom(1.4, 0.5 * near); c.shake(0.25 * near); } }); }
    if (P.sun) { const s = this.spot('skylight')!, h = this.hour, on = smoothstep(5, 7.5, h) * (1 - smoothstep(18.5, 21, h)); P.sun[0]!.position.y = s.y - 2.2 + (1 - on) * 9; this.glowAt(s.x, P.sun[0]!.position.y, s.z, [3, 2.1, 1.1], 5 + on * 5); }
    if (P.hopper) P.hopper.forEach((q, i) => { if (this.jobs?.hopper?.m === q && this.jobs.hopper.on) return; const s = (t * 0.085 + i * 0.34) % 1, e = s * 6.2832, x = m.x + Math.sin(e) * (34 + i * 5), z = m.z - 6 + Math.cos(e) * 26, air = Math.max(0, Math.sin(s * 6.2832 * 2 + i)) * (11 + i * 4) + 3.4 + Math.sin(t * 1.7 + i * 2) * 0.8, y = this.ground(x, z) + air; a.set(x, y, z).sub(q.position); if (a.length() < 20 && dt > 0) { b.copy(a).divideScalar(dt); q.quaternion.slerp(q1.setFromEuler(new THREE.Euler(clamp(b.z * 0.035, -0.5, 0.5), e, clamp(-b.x * 0.035, -0.5, 0.5))), damp(3, dt)); } q.position.set(x, y, z); });
    if (this.beam && this.purpose === 'gaol') { const s = this.spot('searchlight')!, e = t * 0.16, d = 62 + 24 * Math.sin(t * 0.07); const x = s.x + Math.sin(e) * d, z = s.z + Math.cos(e) * d, y = this.ground(x, z); this.seat.global(x, y + 7, z, this.beam.pos); this.glowAt(s.x + Math.sin(e) * 1.6, s.y, s.z + Math.cos(e) * 1.6, [5, 4.8, 4], 5); }
  }
  protected override lights() { super.lights(); if (this.purpose === 'gaol') { this.beam = { pos: V(), rgb: [16, 15, 12], reach: 22 }; this.mine = [this.beam, ...this.mine]; } }
  /** In, a while on the pad, and off again. */
  private ships(dt: number) {
    const T = 190; for (const s of this.landed) { const was = s.t; s.t = (s.t + dt) % T; const q = s.t, g = this.parkedOn(s.x, s.z), fall = 16, h = q < fall ? 240 * (1 - q / fall) ** 2 : q < 118 ? 0 : 240 * ((q - 118) / 15) ** 2; s.m.visible = q < 133 && !g; if (!s.m.visible) continue; s.m.position.set(s.x + h * 0.2, s.y + h, s.z); s.burn = q < fall ? smoothstep(fall + 0.2, fall - 2, q) * 0.9 + 0.1 * (q < fall ? 1 : 0) : q > 116.5 ? 1 : 0; if (s.burn > 0.05) { this.glowAt(s.x + h * 0.2, s.y + h + 0.6, s.z, [3.5 * s.burn, 2.6 * s.burn, 1.6 * s.burn], 7); this.plume.push({ x: s.x + h * 0.2, y: s.y + h + 0.9, z: s.z, k: s.burn }); if (h < 26 && this.puffs && Math.random() < dt * 40) { const e = Math.random() * 6.28, v = 9 - h * 0.25; this.puffs.put(5, s.x + Math.sin(e) * 2, s.y + 0.3, s.z + Math.cos(e) * 2, Math.sin(e) * v, 0.8, Math.cos(e) * v, 2, 1.4); } } const near = clamp(1.1 - Math.hypot(this.me.x - s.x, this.me.z - s.z) / 120, 0, 1); if (near > 0) { if (was < fall && q >= fall) { this.c.audio.close(0.6 * near); this.puffs?.burst(5, 18, s.x, s.y + 0.2, s.z, 0, 0.6, 0, 7, 2); } if (was < 116.5 && q >= 116.5) this.c.audio.machine('wake', 0.5 * near, 2); } }
  }
  private plume: { x: number; y: number; z: number; k: number }[] = [];
  /** Whether the player's own ship is on it. */
  private parkedOn(x: number, z: number) { const p = this.c.parked; if (!p) return false; this.seat.local(p, b); return Math.hypot(b.x - x, b.z - z) < 16; }
  /** Helmets, for everybody who needs one where they are. */
  private wear() {
    const h = this.hats; if (!h) return; let n = 0; if (this.far < 260) for (const v of [...this.crew.map((q) => q.soul), ...this.extra]) { if (v.gone || v.hp <= 0 || n >= this.most || v.pose === 'lie') continue; if (aired(this.plan, v.pos.x, v.pos.z, v.pos.y) || v.pos.distanceToSquared(this.me) > 8100) continue; const s = (v.scale ?? 1) * (v.cast > 7 ? 1.12 : 1.02); q1.setFromAxisAngle(UP, Math.atan2(v.face.x, v.face.z)); b.set(v.pos.x, v.pos.y - (v.pose === 'kneel' ? 0.42 : 0), v.pos.z); h.setMatrixAt(n++, m4.compose(b, q1, a.copy(ONE).multiplyScalar(s))); } h.count = n; h.instanceMatrix.needsUpdate = true;
  }
  protected override twinkle(g: Glow, k: number) {
    for (const q of this.marks2) g.add(q.x, q.y, q.z, q.size, q.c[0] * k, q.c[1] * k, q.c[2] * k, q.blink); this.marks2.length = 0; for (const q of this.plume) g.add(q.x, q.y, q.z, 1.5, 3 * k * q.k, 3.4 * k * q.k, 5 * k * q.k, 0, 0, -1, 0, 7 * q.k); this.plume.length = 0; if (!this.up) return;
    for (const l of this.locks) { const c: Rgb = l.left > 0 ? [2.4, 0.5, 0.15] : [0.4, 2, 0.7], s = Math.sin(l.plan.a), e = Math.cos(l.plan.a); g.add(l.plan.x + s * (LOCK.long + 0.2), l.plan.y + LOCK.h + 0.1, l.plan.z + e * (LOCK.long + 0.2), 0.9, c[0] * k, c[1] * k, c[2] * k, l.left > 0 ? 1.2 : 0); g.add(l.plan.x - s * 0.35, l.plan.y + 2.45, l.plan.z - e * 0.35, 0.5, c[0] * k, c[1] * k, c[2] * k); }
    for (const q of this.goers) { if (q.m.position.distanceTo(this.me) > 400) continue; const big = q.top < 2; for (const s of [-1, 1]) { a.set(s * (big ? 1.9 : 0.75), big ? 4.6 : 1, big ? 3.3 : 3).applyQuaternion(q.m.quaternion).add(q.m.position); g.add(a.x, a.y, a.z, big ? 2.6 : 1.6, 2.4 * k, 2.1 * k, 1.6 * k); } a.set(big ? 0 : 0.8, big ? 8.5 : 4.1, big ? -2.4 : -0.1).applyQuaternion(q.m.quaternion).add(q.m.position); g.add(a.x, a.y, a.z, 1.3, 2.4 * k, 1.1 * k, 0.2 * k, 1.1); }
    if (this.purpose === 'garden' || this.purpose === 'tube') for (const r of this.plan.rooms) if (r.kind === 'green' && r.hx > 8 && Math.hypot(r.x - this.me.x, r.z - this.me.z) < 60) for (let i = 0; i < 12; i++) { const t = this.t * 0.6 + i * 7.3, d = r.hx * 0.6; g.add(r.x + Math.sin(t * 0.7 + i) * d * Math.cos(t * 0.31), r.y + 1.6 + Math.sin(t * 1.3 + i) * 0.8, r.z + Math.cos(t * 0.6 + i * 2) * d, 0.16, 2 * k, 1.5 * k, 0.4 * k); }
    if (this.memo.v !== undefined) { const q = this.plan.rooms.reduce((m, r) => (r.hx > m.hx ? r : m)), v = COLOUR[this.memo.v]; if (v && !this.kept) g.add(q.x, q.y + q.h + q.hx * 0.6 + 5, q.z, 9, v.c[0] * 3.5 * k, v.c[1] * 3.5 * k, v.c[2] * 3.5 * k, 1.1); }
    this.jobs!.glow(g, k); this.ball?.glow(g, k); this.lap!.glow(g, k);
  }

  // ---- For the walker

  override collide(p: V3, r: number) { super.collide(p, r); if (!this.up || this.far > 230) return; this.seat.local(p, a); let x = a.x, z = a.z, moved = false; const y = a.y;
    for (const l of this.locks) { const [u, v] = l.local(x, z); if (Math.abs(u) > 2 || v < -0.6 || v > LOCK.long + 0.6 || Math.abs(y - l.plan.y) > 2.4) continue; for (const q of l.shut) { const [, w] = l.local(q.x, q.z), e = v - w; if (Math.abs(e) < 0.12 + r) { const s = Math.sign(e || 1) * (0.13 + r) - e; x += Math.sin(l.plan.a) * s; z += Math.cos(l.plan.a) * s; moved = true; } } }
    for (const g of this.goers) { const q = g.m.position, dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz); if (d > g.r + 2 || y > q.y + (g.top < 2 ? 6.5 : 2.2) || y < q.y - 2) continue; b.set(dx, 0, dz).applyQuaternion(q2.copy(g.m.quaternion).invert()); const hx = (g.top < 2 ? 3.4 : 1.6) + r, hz = (g.top < 2 ? 6 : 2.9) + r; if (Math.abs(b.x) > hx || Math.abs(b.z) > hz) continue; if (hx - Math.abs(b.x) < hz - Math.abs(b.z)) b.x = Math.sign(b.x || 1) * (hx + 0.01); else b.z = Math.sign(b.z || 1) * (hz + 0.01); b.y = 0; b.applyQuaternion(g.m.quaternion); x = q.x + b.x; z = q.z + b.z; moved = true; }
    for (const s of this.landed) if (s.m.visible && Math.hypot(x - s.x, z - s.z) < 3.4 + r && y < s.m.position.y + 6 && y > s.m.position.y - 1.8) { const d = Math.hypot(x - s.x, z - s.z) || 1; x = s.x + ((x - s.x) / d) * (3.42 + r); z = s.z + ((z - s.z) / d) * (3.42 + r); moved = true; }
    if (moved) this.seat.global(x, y, z, p); }
  override blocked(p: V3) { if (super.blocked(p)) return true; if (!this.up || this.far > 60) return false; this.seat.local(p, a); for (const l of this.locks) { const [u, v] = l.local(a.x, a.z); if (Math.abs(u) > LOCK.hx + 0.1 || a.y < l.plan.y || a.y > l.plan.y + LOCK.h) continue; for (const q of l.shut) { const [, w] = l.local(q.x, q.z); if (Math.abs(v - w) < 0.18) return true; } } return false; }
  acts(_f: V3): Act[] {
    if (!this.up || this.far > this.stead.radius + 260) return []; const out: Act[] = [], add = (d: Deed) => { const e = d.at, reach = (d.reach ?? 2.2) + 0.3; if (Math.abs(e.x - this.me.x) > reach || Math.abs(e.z - this.me.z) > reach || (d.when && !d.when())) return; out.push(this.act(d.key, e.x, e.y, e.z, reach, typeof d.label === 'string' ? d.label : d.label(), d.fn, { hold: d.hold, off: d.off?.() ?? null })); };
    for (const d of this.jobs!.deeds()) add(d); // What one is in the middle of comes before the furniture.
    const mid = out.length > 0; this.chat!.acts(out); if (!mid) for (const d of this.deeds) add(d); return out;
  }
  sights(_f: V3): Sight[] {
    if (!this.up || this.far > 420) return []; const out: Sight[] = [...this.jobs!.sights()]; if (!this.indoors && this.far < 130) { const l = this.locks[0]!; if (this.locks.every((q) => Math.hypot(q.plan.x - this.me.x, q.plan.z - this.me.z) > 11)) out.push(this.sight('lock', l.plan.x + Math.sin(l.plan.a) * 5, l.plan.y + 3.4, l.plan.z + Math.cos(l.plan.a) * 5, 'Airlock', 'The doors open by themselves')); } return out;
  }
  sight(key: string, x: number, y: number, z: number, label: string, sub?: string, job = false): Sight { return { key: `${this.site.id}/${key}`, pos: this.seat.global(x, y, z, V()), label, sub, job, edge: job, css: 'var(--gold)' }; }
  goal() { return this.jobs?.goal() ?? null; }
  override dispose() { if (this.jobs?.hopper?.on || this.jobs?.cab?.on) this.c.dismount(); super.dispose(); }
}
