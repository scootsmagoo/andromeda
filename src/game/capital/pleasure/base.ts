import * as THREE from 'three';
import { Rng, hash32 } from '../../../core/rng';
import { clamp, damp, type Rgb } from '../../../core/math';
import type { AndroidPose } from '../../../render/android';
import { ACT, Crowd, type Walkers } from '../../../render/crowd';
import { lampLight } from '../../../render/openkit';
import { K, Kit, Signs } from '../../../render/stationkit';
import type { PlanetBody } from '../../../render/planet';
import { freshGarden, mendGarden, type Garden } from '../../../universe/capital/pleasure/book';
import { FLOOR } from '../../../universe/capital/pleasure/forms';
import { properName } from '../../../universe/names';
import type { Ctx } from '../../field';
import type { Footing } from '../../footing';
import { Dial } from '../../../ui/dial';
import { lookQuat } from '../../flight';
import { V, type Soul } from '../../places/open';
import type { Mount, Reins } from '../../ride';
import type { PlotStead } from '../kit';
import { StripPlace, glee, woe, type Thing } from '../strip/house';
import { FRIENDS, friendOf, willing, type Friend } from './friends';
import { Music, type TuneId } from './voice';

export { K, Kit, V, glee, woe, clamp, damp, Rng, hash32, THREE };
export type { Ctx, PlotStead, PlanetBody, Rgb, Soul, Thing, Garden };
export type P2 = readonly [number, number]; export type V3 = THREE.Vector3; export type Opt = { label: string; note?: string; off?: string; pick(): void };
const mended = new WeakSet<object>();
export function gardenOf(c: Ctx): Garden { const b = c.bag<Garden>('prime-pleasure', freshGarden); if (!mended.has(b)) { mendGarden(b); mended.add(b); } return b; }
/** What the game calls a helper beside the player on a ride, while they are on it. */
type Act = NonNullable<Soul['act']>;
export const SEATED: Act = (A, o, t) => { A[o] = 0.16; A[o + 1] = 0.92; A[o + 2] = -0.42; A[o + 3] = 1; A[o + 4] = -0.16; A[o + 5] = 0.92; A[o + 6] = -0.42; A[o + 7] = 1; A[o + 8] = 3; A[o + 10] = 0.12 * Math.sin(t * 0.7); };
export const WHEE: Act = (A, o, t) => { glee(A, o, t, null as never); A[o + 8] = 3; };
export const CLAP: Act = (A, o, t) => { const k = 0.06 + 0.1 * Math.abs(Math.sin(t * 7)); A[o] = k; A[o + 1] = 1.3; A[o + 2] = -0.36; A[o + 3] = 1; A[o + 4] = -k; A[o + 5] = 1.3; A[o + 6] = -0.36; A[o + 7] = 1; };
export const HOLD: Act = (A, o, t) => { A[o] = 0.2; A[o + 1] = 1.1 + 0.02 * Math.sin(t); A[o + 2] = -0.38; A[o + 3] = 1; A[o + 4] = -0.2; A[o + 5] = 1.1; A[o + 6] = -0.38; A[o + 7] = 1; };
/** In somebody's arms: how couples go round a floor. */
export const WALTZ: Act = (A, o, t) => { A[o] = 0.42; A[o + 1] = 1.42; A[o + 2] = -0.3; A[o + 3] = 1; A[o + 4] = -0.14; A[o + 5] = 1.24; A[o + 6] = -0.4; A[o + 7] = 1; A[o + 10] = 0.1 * Math.sin(t * 3.2); };
export const POLICE: Rgb = [0.035, 0.035, 0.045], BRASS: Rgb = [0.5, 0.32, 0.1];
export const GAY: readonly Rgb[] = [[0.55, 0.08, 0.06], [0.08, 0.26, 0.34], [0.6, 0.36, 0.06], [0.16, 0.3, 0.1], [0.5, 0.18, 0.3], [0.12, 0.1, 0.3], [0.6, 0.54, 0.42], [0.1, 0.12, 0.16]];

/** People who sit in things that turn over, which the usual bystanders cannot: each with an up of their own. */
export class Riders {
  private crowd: Crowd | null = null; private w: Walkers; n = 0;
  constructor(private c: Ctx, private p: GardenPlace, readonly max: number) { this.w = { count: 0, pos: new Float32Array(max * 3), dir: new Float32Array(max * 3), up: new Float32Array(max * 3), speed: new Float32Array(max), seed: new Uint32Array(max), scale: new Float32Array(max).fill(1), uniform: new Float32Array(max * 3), trim: new Float32Array(max * 3), cast: new Uint8Array(max), hat: new Uint8Array(max), act: new Float32Array(max * ACT), tumble: new Float32Array(max * 5) }; }
  begin() { this.n = 0; }
  /** `p` is where the feet would be if they sat on a chair half a metre high. */
  put(p: V3, f: V3, u: V3, seed: number, act: Act, t: number, cloth: Rgb = GAY[seed % GAY.length]!, trim: Rgb = GAY[(seed >> 3) % GAY.length]!, cast = seed % 5 === 3 ? 1 : seed % 3 === 0 ? 0 : 2, scale = 1, speed = 0) {
    const i = this.n; if (i >= this.max) return; this.n++; const w = this.w; p.toArray(w.pos, i * 3); f.toArray(w.dir, i * 3); u.toArray(w.up, i * 3); w.seed[i] = seed; w.scale![i] = scale; w.cast![i] = cast; w.speed[i] = speed; w.uniform!.set(cloth, i * 3); w.trim!.set(trim, i * 3); const A = w.act!; A.fill(0, i * ACT, i * ACT + ACT); act(A, i * ACT, t + (seed % 17), null as never);
  }
  end(dt: number, t: number) { if (!this.crowd) { if (!this.n) return; this.crowd = new Crowd(this.c.world, this.p.body.lit, this.p.group, this.max); this.p.keep(this.crowd); } this.w.count = this.n; this.crowd.update(dt, t, this.w, this.p.me); }
}

/** Anything here that carries the player, whichever way up. Patch metres throughout. */
export interface Car {
  id: string; name: string; /** The eye over the seat, and how far behind to look from in the view from outside. */ eye: number; back?: number; fov?: number; keys?: [string, string][]; parting?: string;
  step(dt: number, k: Reins, r: FrameRide): boolean; /** Where the seat is, which way it faces, which way is up. */ frame(p: V3, f: V3, u: V3): void; speed(): number; off(): P2; held?(): string | null; gone?(): void; /** 0 sits, 1 stands. */ stands?: boolean; /** How the player holds themselves, if not just sat there. */ pose?(q: AndroidPose): void;
}
export class FrameRide implements Mount {
  readonly carried = true; readonly id: string; readonly name: string; readonly pos = V(); readonly parting?: string; over = false; out = false; readonly p = V(); readonly f = V(0, 0, 1); readonly u = V(0, 1, 0); look = { yaw: 0, pitch: -0.04 }; private F = V(); private U = V(); private R = V(); private sf = V(); private su = V(); private first = true;
  constructor(private at: GardenPlace, readonly car: Car) { this.id = car.id; this.name = car.name; this.parting = car.parting ?? 'Get off'; this.set(); }
  private set() { this.car.frame(this.p, this.f, this.u); this.at.seat.global(this.p.x, this.p.y, this.p.z, this.pos); }
  get speed() { return this.car.speed(); }
  drive(dt: number, k: Reins) { this.look.yaw = clamp(this.look.yaw - k.yaw, -2.9, 2.9); this.look.pitch = clamp(this.look.pitch - k.pitch, -1.2, 1.1); if (this.over) return; const end = this.car.step(dt, k, this); this.set(); if (end) { this.over = true; this.at.c.dismount(); } }
  camera(pos: V3, quat: THREE.Quaternion, on: Footing, dt: number) {
    const f = this.at.seat.dirGlobal(this.f, this.F).normalize(), u = this.at.seat.dirGlobal(this.u, this.U).normalize(); if (this.first) { this.sf.copy(f); this.su.copy(u); this.first = false; } const e = this.out ? damp(5, dt) : damp(16, dt); this.sf.lerp(f, e).normalize(); this.su.lerp(u, e).normalize();
    f.copy(this.sf).applyAxisAngle(this.su, this.look.yaw); const r = this.R.crossVectors(f, this.su).normalize(); f.applyAxisAngle(r, this.look.pitch); u.crossVectors(r, f).normalize(); pos.copy(this.pos).addScaledVector(this.su, this.car.eye + (this.out ? 1.1 : 0)); if (this.out) pos.addScaledVector(f, -(this.car.back ?? 6)); pos.applyQuaternion(on.quat).add(on.pos); lookQuat(f.applyQuaternion(on.quat), u.applyQuaternion(on.quat), quat);
  }
  fov() { return this.car.fov ?? 72; }
  view(out?: boolean) { this.out = out ?? !this.out; return this.out; }
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing) { const f = this.at.seat.dirGlobal(this.f, V()), u = this.at.seat.dirGlobal(this.u, V()); lookQuat(f, u, quat); pos.copy(this.pos).applyQuaternion(on.quat).add(on.pos); quat.premultiply(on.quat); pose.sit = this.car.stands ? 0 : 1; this.car.pose?.(pose); return this.out; }
  off(on: Footing) { const q = this.car.off(), p = this.at.seat.global(q[0], this.at.Y(0.1), q[1], V()); on.setHeight(p, Math.max(on.floor(p), this.at.stead.h + this.at.Y(0)) + 0.05); return p; }
  stuck() { return this.over ? null : this.car.held?.() ?? null; }
  taken(by: boolean) { if (!by) { this.over = true; this.car.gone?.(); this.at.on = null; } else this.at.on = this; }
  prompts(): [string, string][] { return this.car.keys ?? []; }
  gauges() { return null; }
}

/** What the six plots have in common: one book, one friend along, one organ, police in pairs, and grass. */
export abstract class GardenPlace extends StripPlace {
  on: FrameRide | null = null; readonly music: Music; protected kit = new Kit(); protected lettering: Signs; private pal: Soul | null = null; private palId = ''; private saidAt = 0; private chats: { soul: Soul; lines: readonly string[]; name: string }[] = []; private bark = 8; protected police: Soul[] = []; private was = true;
  constructor(s: PlotStead, body: PlanetBody, c: Ctx) { super(s, body, c); this.most = c.world.thrifty ? 20 : 34; this.cover.k = 0.02; this.recover(); this.music = new Music(c); this.lettering = new Signs(1024, 512); this.u.uSign!.value = this.lettering.tex; this.bin.push(this.music, this.lettering); }
  /** Feet stand on the sand, which lies a little over the block. */ override Y(y = 0) { return this.lift + FLOOR + y; }
  get g() { return gardenOf(this.c); } get purse() { return this.c.deals.p.credits; } get day() { return this.night < 0.45; }
  /** Whether fun may be had just now: between nine and five, or if the clock is stuck, or if nobody is in charge. */ get merry() { return !this.his || this.g.clock || (this.hour >= 9 && this.hour < 17); }
  keep(x: { dispose(): void }) { this.bin.push(x); }
  count(k: string) { const n = (this.g.n[k] = (this.g.n[k] ?? 0) + 1); this.c.keep(); return n; } n(k: string) { return this.g.n[k] ?? 0; }
  once(k: string) { const b = this.g; if (b.seen.includes(k)) return false; b.seen.push(k); if (b.seen.length > 80) b.seen.shift(); this.c.keep(); return true; }
  pay(n: number) { this.c.deals.earn(n); this.c.audio.coin(); }
  /** Something that costs money, if there is any. */ protected costs(n: number) { if (this.purse < n) { this.c.audio.deny(); this.c.say(`You need ${n} cr`, undefined, true); return false; } this.pay(-n); return true; }
  prize(id: string, name: string, why = 'It is in your pack') { const left = this.c.pack.add(id, 1); this.c.audio.discover(); this.music.cheer(0.5); this.c.say(name, typeof left === 'number' && left > 0 ? 'Your pack is full, so it has been left behind' : why); }
  ask(name: string, title: string, line: string, o: Opt[], at: Soul | null = null, bye = 'Goodbye') { this.say({ name, title, css: '#ffc46b', at: at?.pos ?? null }, line, o, bye); }
  shut() { this.c.talk.close(); }
  tell(name: string, line: string) { this.c.shout(name, line); }
  /** Louder the nearer. */ near(x: number, z: number, r: number, y = this.Y(2)) { return clamp(1.15 - Math.hypot(x - this.me.x, z - this.me.z, y - this.me.y) / r, 0, 1); }
  /** Two together who walk a round, and go home when nobody pays them. */
  protected beat(points: readonly P2[], lines: readonly string[]) { const r = new Rng(hash32(this.stead.seed, this.police.length, 0x90)); let i = r.int(0, points.length - 1); const two: Soul[] = []; for (const e of [0, 1]) { const p = points[i]!, s = this.add({ pos: V(p[0] + e * 0.9, this.Y(0), p[1]), seed: r.int(1, 1 << 28), cast: 6, cloth: POLICE, trim: BRASS, hat: 1, pace: 1.15, curious: false }); two.push(s); this.police.push(s); this.things.push({ key: `police${this.police.length}`, x: 0, z: 0, soul: s, reach: 1.9, label: 'Talk to the constable', fn: () => { this.c.audio.blip(); this.tell('Constable', lines[this.saidAt++ % lines.length]!); } }); } let wait = 2; this.idlers.push((dt) => { if (!two[0]!.goal && (wait -= dt) < 0) { wait = 3 + r.next() * 5; i = (i + 1) % points.length; const q = points[i]!; two.forEach((s, e) => { s.goal = V(q[0] + e * 0.9, s.pos.y, q[1] + e * 0.3); }); } }); }
  /** People having a day out: alone, in couples, and with children. `where` is where there is something to look at. */
  protected crowd_(where: readonly P2[], n: number, lines: readonly string[], dull: readonly string[] = lines, greet = 'Say hello') {
    const r = new Rng(hash32(this.stead.seed, n, where.length)); for (let i = 0; i < n; i++) {
      const p = r.pick(where as P2[]), kid = i % 5 === 4, two = i % 5 === 1 || i % 5 === 2, list: Soul[] = [], make = (o: Partial<Soul>, dx: number) => list.push(this.add({ pos: V(p[0] + dx + r.range(-1.4, 1.4), this.Y(0), p[1] + r.range(-1.4, 1.4)), face: V(r.range(-1, 1), 0, r.range(-1, 1)).normalize(), seed: r.int(1, 1 << 28), cast: r.pick([0, 0, 2, 4, 3]), cloth: r.pick(GAY as Rgb[]), trim: r.pick(GAY as Rgb[]), pace: r.range(0.9, 1.4), curious: false, ...o }));
      make({}, 0); if (two) make({}, 0.7); if (kid) make({ scale: 0.6, spared: true, pace: 1.5 }, 0.6); let wait = r.range(1, 10); const lead = list[0]!; lead.there = () => { wait = r.range(3, 13); for (const s of list) if (this.merry && r.chance(0.4)) { s.act = r.chance(0.5) ? CLAP : glee; } };
      this.idlers.push((dt) => { if (!lead.goal && (wait -= dt) < 0) { wait = 1e9; const q = r.pick(where as P2[]), dx = r.range(-2.2, 2.2), dz = r.range(-2.2, 2.2); list.forEach((s, j) => { s.act = null; s.pace = lead.pace; s.goal = V(q[0] + dx + j * 0.75, s.pos.y, q[1] + dz + j * 0.2); }); } });
      const name = properName(new Rng(lead.seed)); this.chats.push({ soul: lead, name, lines }); this.things.push({ key: `out${i}`, x: 0, z: 0, soul: lead, reach: 1.8, label: greet, fn: () => { this.c.audio.blip(); const L = this.merry ? lines : dull; this.tell(name, L[(lead.seed + this.saidAt++) % L.length]!); } });
    }
  }
  /** Somebody with a place of their own. */
  protected body_(key: string, name: string, x: number, z: number, to: P2, fn: (s: Soul) => void, o: Partial<Soul> & { label?: string; when?: () => boolean } = {}): Soul { const { label, when, ...rest } = o, s = this.who(key, x, z, to, name, () => { this.c.audio.blip(); fn(s); }, rest), t = this.things[this.things.length - 1]!; if (label) t.label = label; if (when) t.when = when; if (rest.pos) s.pos.copy(rest.pos); t.reach = 2.7; return s; }
  /** The friend who is along, as they stand here. */
  get friend(): Friend | null { return friendOf(this.g.along); }
  get palSoul() { return this.pal; }
  invite(f: Friend) { this.g.along = f.id; this.c.keep(); this.c.audio.confirm(); this.palId = ''; this.tell(f.name, f.hello); }
  private company(dt: number) {
    const f = this.friend, close = this.far < 118 && !!this.c.feet; if (this.pal && (!f || f.id !== this.palId || !close)) { this.pal.gone = true; this.souls.splice(this.souls.indexOf(this.pal), 1); this.things = this.things.filter((t) => t.key !== 'pal'); this.pal = null; }
    if (!f || !close) return; if (!this.pal) { this.palId = f.id; const s = (this.pal = this.add({ pos: V(this.me.x + 1.6, this.Y(0), this.me.z + 1.8), seed: f.seed, cast: f.cast, cloth: f.cloth, trim: f.trim, scale: f.scale, spared: true, curious: true })); this.things.push({ key: 'pal', x: 0, z: 0, soul: s, reach: 1.9, label: `Talk to ${f.name}`, when: () => !this.things.some((t) => t.key !== 'pal' && !t.key.startsWith('out') && Math.hypot((t.soul?.pos.x ?? t.x) - this.me.x, (t.soul?.pos.z ?? t.z) - this.me.z) < 3.6 && (!t.when || t.when())), fn: () => this.pally(f) }); }
    const s = this.pal; s.gone = !!this.on; if (this.on) { s.pos.set(this.me.x + 1, this.Y(0), this.me.z + 1); s.goal = null; return; } const d = Math.hypot(s.pos.x - this.me.x, s.pos.z - this.me.z); if (d > 22) s.pos.set(this.me.x + 1.5, s.pos.y, this.me.z + 1.5); if (d > 3.4) { s.goal = V(this.me.x + (s.pos.x - this.me.x) * (1.7 / d), s.pos.y, this.me.z + (s.pos.z - this.me.z) * (1.7 / d)); s.pace = d > 7 ? 5.2 : 2.4; } void dt;
  }
  private pally(f: Friend) { const c = this.c; c.audio.blip(); const WHERE: Record<string, string> = { coaster: 'the coaster', swan: 'the swans on the lake', dodgems: 'the dodgems, in the Back Row', carousel: 'the carousel', ghost: 'the ghost train, in the Back Row', dance: 'the dancing on the island', shy: 'the hat shy, in the Back Row', arena: 'the Level Field' }; this.ask(f.name, f.title, this.n(`${f.id}.${f.best}`) ? f.after : `What I should really like is ${WHERE[f.best]}. ${f.not ? 'Not the coaster. I have a hip.' : 'And then the wheel, when it is dark.'}`, [{ label: 'It is time to go home', pick: () => { this.g.along = ''; c.keep(); this.shut(); this.tell(f.name, 'That was a good evening. Ask me again. Any evening. I shall be free, I have checked.'); } }], this.pal, 'Come on, then'); }
  /** They say what they say about a ride, the first time, if it is their favourite. */
  lark(word: string, when: 'before' | 'after') { const f = this.friend; if (!f) return; if (f.best === word) { if (when === 'after') this.count(`${f.id}.${word}`); this.tell(f.name, f[when]); } else if (when === 'after' && Math.random() < 0.5) this.tell(f.name, ['Well! I still have both my shoes.', 'I shall feel that in the morning. I am looking forward to it.', 'That was fun. Are we allowed to say so?'][this.saidAt++ % 3]!); }
  /** Who would come, as things to choose. */
  protected meeting(): Opt[] { const here = this.g.along; return willing(this.reign).filter((f) => f.id !== here).slice(0, 7).map((f) => ({ label: `Ask ${f.name}`, note: f.title, pick: () => { this.shut(); this.invite(f); } })); }
  protected strangers() { return FRIENDS.length - willing(this.reign).length; }
  /** Words on a board, lit. */
  protected sign(text: string, x: number, y: number, z: number, h: number, col: Rgb, ry = 0, power = 2.2, max = 30) { this.kit.at(x, y, z, () => this.kit.text(this.lettering, text, 0, 0, 0, h, col, power, max), ry); }
  protected lamp_(x: number, y: number, z: number, c: Rgb, p: number, r: number, far = true) { this.lamps.push({ x, y, z, c, p, r, far }); }
  protected tune: TuneId | null = null; protected loud = 0; protected how: 'organ' | 'band' | 'crowd' = 'organ';
  /** Everything that moves is lit a little from all sides, since the lamps about the place are not told where it has got to. */ protected flood = 0.11;
  protected override mesh(k: Kit | THREE.BufferGeometry, at?: THREE.Object3D, mat: THREE.Material = this.mat, sun = true) { if (k instanceof Kit && mat !== this.mat) lampLight(k, [], this.flood); return super.mesh(k, at, mat, sun); }
  /** Several of a thing, each to be put somewhere every frame. */
  protected batch(draw: (k: Kit) => void, n: number) { const g = new Kit(); draw(g); lampLight(g, [], this.flood); const geo = g.build(), m = new THREE.InstancedMesh(geo, this.coat2, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); this.keep(geo); this.keep(m); return m; }
  /** What goes round whether anybody is near or not. */ protected drift(_dt: number) { /* Nothing, unless said otherwise. */ }
  /** The crew, sat where they are told, until the ride is over. */ protected crew(i: number, p: V3, f: V3, u: V3) { const m = this.c.mates, h = m?.heads()[i]; if (!m || !h) return false; if (!this.aboard.includes(h.id)) this.aboard.push(h.id); m.ride(h.id, { pos: this.seat.global(p.x, p.y, p.z, V()), face: this.seat.dirGlobal(f, V()), up: this.seat.dirGlobal(u, V()) }); return true; } private aboard: string[] = [];
  private ashore() { if (this.on || !this.aboard.length) return; for (const id of this.aboard) this.c.mates?.ride(id, null); this.aboard.length = 0; }
  /** A game of one button: a mark goes to and fro, and wants stopping in the bright part so many times. The player stands where they are told and does nothing else meanwhile. */
  protected timing(o: { x: number; z: number; to: P2; name: string; sub: string; speed: number; half: number; need: number; tries: number; each?(hit: boolean, i: number): void; done(hits: number): void }) {
    const dial = new Dial(); let t = 0, n = 0, marks = '', zone = 0.5, end = 0, told = false; const r = new Rng(hash32(Math.floor(this.c.time * 10), o.name.length)), pick = () => { zone = r.range(0.24, 0.76); }; pick(); const A = V(o.x, this.Y(0), o.z), F = V(o.to[0] - o.x, 0, o.to[1] - o.z).normalize(), finish = () => { dial.hide(); dial.dispose(); };
    if (this.c.armed.drawn && this.c.walker) this.c.armed.draw(false, this.c.walker); this.c.ride(new FrameRide(this, { id: 'game', name: o.name, eye: 1.62, stands: true, parting: 'Give up', keys: [['Space', 'Now']], speed: () => 0, off: () => [o.x, o.z], frame: (p, f, u) => { p.copy(A); f.copy(F); u.set(0, 1, 0); }, gone: () => { finish(); if (!told) { told = true; o.done(n); } },
      step: (dt, k) => { t += dt * o.speed * (1 + marks.length * 0.12); const at = 0.5 + 0.5 * Math.sin(t * 2.2); if (end) { end -= dt; if (end <= 0) { told = true; finish(); o.done(n); return true; } return false; } if (k.input.pressed('Space')) { const hit = Math.abs(at - zone) < o.half; marks += hit ? 'y' : 'n'; if (hit) n++; this.c.audio[hit ? 'confirm' : 'deny'](); o.each?.(hit, marks.length - 1); pick(); if (n >= o.need || marks.length >= o.tries || marks.length - n > o.tries - o.need) end = 0.7; } dial.show({ name: o.name, sub: o.sub, at, zone: [zone - o.half, zone + o.half], marks: marks.padEnd(o.tries, '.') }); return false; } }));
  }
  override tick(dt: number) {
    super.tick(dt); this.ashore(); if (this.ready) this.drift(dt); this.company(dt); const his = this.his; if (his !== this.was) { this.was = his; for (const p of this.police) p.gone = !his; } this.music.play(this.c.room ? null : this.tune, this.loud, this.how);
    if (this.far < 110 && this.c.free && !this.c.talk.isOpen && (this.bark -= dt) < 0) { const q = this.chats.filter((p) => Math.hypot(p.soul.pos.x - this.me.x, p.soul.pos.z - this.me.z) < 9); this.bark = q.length ? 18 + Math.random() * 16 : 3; if (q.length && this.merry) { const p = q[Math.floor(Math.random() * q.length)]!; this.tell(p.name, p.lines[this.saidAt++ % p.lines.length]!); } }
    if (this.talking && this.c.talk.isOpen && Math.hypot(this.talking.x - this.me.x, this.talking.z - this.me.z) > 7) this.c.talk.close(); if (!this.c.talk.isOpen) this.talking = null;
  }
}
