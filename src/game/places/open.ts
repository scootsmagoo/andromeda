import * as THREE from 'three';
import { clamp, damp, type Rgb } from '../../core/math';
import { spend } from '../../core/spare';
import { Rng, hash32 } from '../../core/rng';
import type { Lamp, Spark } from '../../render/colonykit';
import { CrashFx, Puff } from '../../render/crashfx';
import { ACT, Crowd, type Walkers } from '../../render/crowd';
import { drawProp, lampLight, lookOf, openMaterial, type Cover, type Look } from '../../render/openkit';
import type { PlanetBody } from '../../render/planet';
import { Seat } from '../../render/seat';
import { Floating, Glints, Kit, hullUniforms, type Livery } from '../../render/stationkit';
import type { Site } from '../../universe/sites';
import { SIZE, floorOf, type Prop } from '../../universe/openplan';
import { Solids } from '../../universe/solids';
import type { Spans } from '../spans';
import { storyFor, type Shelf } from '../../universe/stories';
import type { Act, Ctx, Place } from '../field';
import type { Blow, Quarry, Target } from '../munitions';

export type V3 = THREE.Vector3;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), UP = V(0, 1, 0);

/** Something burning: flames, smoke, or both. */
export interface Fire { x: number; y: number; z: number; /** Flame, about a metre across at 1. */ size: number; smoke: number; /** Sparks now and then. */ spit?: number; /** What comes off it is steam, or whatever the ground here is made of, and not black. */ steam?: boolean; owed?: number }

/** Somebody who is not in a fight: pose, place and patience. Patch metres. */
export interface Soul {
  pos: V3; face: V3; seed: number; cast: number; cloth: Rgb; trim: Rgb; scale?: number;
  pose: 'stand' | 'sit' | 'chair' | 'kneel' | 'wave' | 'lie' | 'work'; speed: number; hp: number; gone?: boolean;
  /** Where they are walking to, and what happens when they get there. */ goal?: V3 | null; there?: () => void; /** Metres a second when going there. */ pace?: number;
  /** Turns to look at whoever is about. */ curious?: boolean; /** On the head: 0 nothing, 1 a peaked cap, 2 a flight helmet. */ hat?: number;
  onHurt?(b: Blow): void; t?: number;
  /** Doing something of their own instead: fills in the `ACT` numbers of crowd.ts from `o` on, `t` seconds in. */ act?: ((A: Float32Array, o: number, t: number, s: Soul) => void) | null;
  /** Cannot be hit by anything: children. */ spared?: boolean; /** Moved by whoever owns them and not by a goal, walking at so many metres a second; `act` goes on meanwhile. */ march?: number;
}

/** Lamps that some place out in the open has put up, as against a town's own. */
const OURS = new WeakSet<object>();
/** What everything out in the open has in common: a patch of ground, one mesh built in slices, things to bump into, fires, lamps and bystanders. */
export abstract class OpenPlace implements Place {
  readonly seat: Seat;
  readonly group = new THREE.Group();
  readonly S = new Solids();
  readonly look: Look;
  readonly cover: Cover;
  protected mat: THREE.MeshStandardMaterial;
  protected u: ReturnType<typeof hullUniforms>;
  protected heat = { value: 0 };
  private coat = { value: new THREE.Vector4() };
  /** What has been blown out of it: where, and how far round. */
  protected rip = { value: new THREE.Vector4(0, 0, 0, 0) };
  private work: (() => void)[] = [];
  protected bin: { dispose(): void }[] = [];
  protected floating: Floating;
  private glints: Glints;
  protected sparks: Spark[] = [];
  /** Lamps in patch metres; the ones marked `far` light the ground too. */
  protected lamps: Lamp[] = [];
  protected mine: PlanetBody['lamps'] = [];
  private plots: PlanetBody['cleared'] = [];
  protected fires: Fire[] = [];
  protected puffs: CrashFx | null = null;
  protected souls: Soul[] = [];
  private crowd: Crowd | null = null;
  private walkers: Walkers | null = null;
  protected t = 0;
  /** Metres from the middle to the player, and where they are, patch metres. */
  far = 1e9;
  readonly me = V(0, 0, 1e4);
  protected gone = false;
  readonly ground: (x: number, z: number) => number;

  constructor(readonly site: Site, readonly body: PlanetBody, readonly c: Ctx, L: Livery, look: Partial<Look> = {}) {
    this.seat = new Seat(body, site.dir, site.h, site.turn);
    this.group.position.copy(this.seat.origin); this.group.quaternion.copy(this.seat.quat);
    body.group.add(this.group);
    // Asked for the same few thousand spots over and over while things are laid out.
    const memo = new Map<number, number>(), aloft = !!(site as { aloft?: boolean }).aloft; // On a roof, the roof is the ground.
    this.ground = (x, z) => { const k = Math.round(x * 8) * 8192 + Math.round(z * 8); if (aloft) return 0; let h = memo.get(k); if (h === undefined) memo.set(k, (h = this.seat.ground(x, z))); return h; };
    const out = this.soil(), lum = out[0] * 0.3 + out[1] * 0.6 + out[2] * 0.1, type = body.def.type, wet = !!body.def.ocean && type !== 'ice' && type !== 'molten';
    this.cover = type === 'ice' ? { rgb: [0.78, 0.83, 0.88], k: 0.5 } : wet ? { rgb: [out[0] * 0.8, out[1] * 0.95, out[2] * 0.7], k: 0.12 } : { rgb: [out[0] * 1.02, out[1], out[2]], k: type === 'desert' ? 0.36 : lum > 0.5 ? 0.45 : 0.28 };
    this.look = lookOf(site.seed, out, [out[0] * 0.6 + 0.04, out[1] * 0.6 + 0.04, out[2] * 0.6 + 0.045], look);
    this.u = hullUniforms(c.world.tex.detail, L, null);
    this.mat = openMaterial(body.lit, this.u, this.coat, this.heat, this.rip); this.recover();
    this.floating = new Floating(c.world, this.centre);
    c.world.fx.add(this.floating);
    this.glints = new Glints(this.twinkles, c.world.pipe.depthUniforms, this.u.uTime!);
    this.floating.add(this.glints.mesh);
    this.bin.push(this.mat, this.glints);
  }
  private centre = V();
  /** What the ground is made of here, linear rgb. */
  soil(): Rgb { const d = this.site.dir, s = this.body.terrain!.surface(d.x, d.y, d.z, this.site.h, 0.05, { r: 0, g: 0, b: 0, ao: 1, rock: 0, snow: 0, green: 0, lava: 0 } as never) as unknown as { r: number; g: number; b: number }; return [s.r, s.g, s.b]; }

  // ---- Putting it up

  /** One slice of building, some time soon. */
  protected later(fn: () => void) { this.work.push(fn); }
  /** The rest of the slice just done, before anything else. */
  protected soon(fn: () => void) { this.work.unshift(fn); }
  /** Something else has settled on it than the usual. */
  protected recover() { this.coat.value.set(...this.cover.rgb, this.cover.k); }
  /** The same stuff for things there are several of, which are measured from their own middles and so must not hear about holes blown in the middle of the place. */
  protected many(): THREE.Material { const m = openMaterial(this.body.lit, this.u, this.coat); this.bin.push(m); return m; }
  get ready() { return !this.work.length; }
  protected mesh(k: Kit | THREE.BufferGeometry, at?: THREE.Object3D, mat: THREE.Material = this.mat, sun = true): THREE.Mesh {
    const g = k instanceof Kit ? k.build() : k, m = new THREE.Mesh(g, mat);
    m.castShadow = sun; m.receiveShadow = true;
    (at ?? this.group).add(m); this.bin.push(g);
    return m;
  }
  /** Draws a list of props into a kit, each on its own bit of ground. Lamps and sparks come out in patch metres. */
  protected drawAll(k: Kit, props: readonly Prop[], power: boolean) {
    const lamps = this.lamps, sparks = this.sparks;
    for (const p of props) this.later(() => {
      const y = this.ground(p.x, p.z), cs = Math.cos(p.r), sn = Math.sin(p.r), g = (u: number, v: number) => this.ground(p.x + cs * u + sn * v, p.z - sn * u + cs * v) - y, ls: Lamp[] = [], ss: Spark[] = [];
      const rng = new Rng(p.seed);
      const house = p.k === 'hut' || p.k === 'shed', from = k.nv;
      k.at(p.x, y, p.z, () => drawProp({ k, rng, L: this.look, lamps: ls, sparks: ss, p, g, floor: house ? floorOf(p, this.ground) - y : 0, power, stretch: 1 }), p.r);
      const put = (q: { x: number; y: number; z: number }) => ({ x: p.x + cs * q.x + sn * q.z, y: y + q.y, z: p.z - sn * q.x + cs * q.z });
      lamps.push(...ls.map((l) => ({ ...l, ...put(l), in: house && !l.far ? p : undefined }))); sparks.push(...ss.map((s) => ({ ...s, ...put(s) })));
      if (house) this.rooms.push({ p, from, to: k.nv, y: floorOf(p, this.ground) });
    });
  }
  protected rooms: { p: Prop; from: number; to: number; y: number }[] = [];
  /** Lamplight onto everything, once it is all there. What is indoors keeps the night out. */
  protected finish(k: Kit, base = 0.012) {
    // Every corner hears from every lamp: so many pairs at a time.
    this.later(() => { let at = 0; const some = () => { const to = Math.min(k.nv, at + Math.max(600, Math.floor(300_000 / (1 + this.lamps.length)))); lampLight(k, this.lamps, base, at, to); at = to; if (at < k.nv) this.soon(some); }; some(); });
    let torn = new Float32Array(0);
    this.later(() => {
      torn = new Float32Array(k.nv * 4); for (let i = 3; i < torn.length; i += 4) torn[i] = 1;
      const P = k.pos;
      const shade = (x: number, y: number, z: number): number => {
        for (const r of this.rooms) { const c = Math.cos(r.p.r), s = Math.sin(r.p.r), dx = x - r.p.x, dz = z - r.p.z, u = c * dx - s * dz, v = s * dx + c * dz, [w, l, h] = SIZE[r.p.k]; if (Math.abs(u) < w - 0.12 && Math.abs(v) < l - 0.12 && y > r.y - 0.05 && y < r.y + h - 0.02) return 0.16 + 0.25 * Math.max(0, v / l); }
        for (const m of this.S.lids) { const c = Math.cos(m.r), s = Math.sin(m.r), dx = x - m.x, dz = z - m.z, u = c * dx - s * dz, v = s * dx + c * dz; if (Math.abs(u) < m.hx && Math.abs(v) < m.hz && y < m.y - 0.7) return 0.42 + 0.3 * Math.max(0, v / m.hz); }
        return 1;
      };
      let i = 0; const some = () => { for (const to = Math.min(k.nv, i + 9000); i < to; i++) torn[i * 4 + 3] = shade(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!); if (i < k.nv) this.soon(some); };
      some();
    });
    this.later(() => this.tear(torn, k));
    this.later(() => {
      const g = k.build(); g.setAttribute('aTorn', new THREE.BufferAttribute(torn, 4));
      this.mesh(g);
      this.lights();
    });
  }
  /** For things that are not in one piece any more: four numbers a corner, see `openMaterial`. */
  protected tear(_torn: Float32Array, _k: Kit) { /* Whole, unless said otherwise. */ }
  /** Hands the lamps to the ground. */
  protected lights() {
    this.mine = this.lamps.filter((l) => l.far).map((l) => ({ pos: this.seat.global(l.x, l.y, l.z, V()), rgb: [l.c[0] * l.p * 0.5, l.c[1] * l.p * 0.5, l.c[2] * l.p * 0.5] as const, reach: l.r * 1.6 }));
  }
  /** Nothing grows inside these. */
  protected clear(list: { x: number; z: number; r: number; tall?: boolean }[]) {
    const more = list.map((q) => ({ pos: this.seat.global(q.x, this.ground(q.x, q.z), q.z, V()), r: q.r, tall: q.tall })); this.plots = [...this.plots, ...more];
    this.body.cleared = [...this.body.cleared, ...more];
  }

  // ---- Every frame

  abstract tick(dt: number): void;
  update(dt: number, c: Ctx) {
    this.t += dt;
    if (this.work.length) spend(this.far < 260 ? 6 : 3, () => { this.work.shift()!(); return !this.work.length; });
    this.seat.local(c.near, this.me); this.far = Math.hypot(this.me.x, this.me.z);
    this.u.uTime!.value = c.time % 3600;
    const dim = clamp(1.5 * (0.6 / c.world.pipe.exposure) ** 1.45, 0.16, 1.6), B = this.body;
    (this.u.uDim!.value as THREE.Color).setScalar(dim);
    this.centre.copy(this.seat.origin).applyQuaternion(B.quat).add(B.pos);
    this.floating.quaternion.copy(B.quat).multiply(this.seat.quat);
    this.group.visible = !c.room;
    // The nearest place gets the lamps: ours, if nobody has any or we had them already.
    if (this.far < 500 && this.mine.length && (!B.lamps.length || B.lamps === this.shown)) { B.lamps = this.shown = this.mine; OURS.add(this.mine); B.dim = dim; }
    // A town has lamps all over and would keep ours out for ever: close by, ours go in with them. Otherwise whoever stands here is a shadow.
    else if (this.far < 90 && this.mine.length && !OURS.has(B.lamps)) { B.lamps = this.shown = [...this.mine, ...B.lamps]; OURS.add(B.lamps); B.dim = dim; this.lent = true; }
    else if (B.lamps === this.shown && this.far >= (this.lent ? 140 : 500)) { B.lamps = []; this.lent = false; }
    this.tick(dt);
    this.burn(dt);
    this.people(dt);
    this.glints.reset();
    if (this.far < 900 && !c.room) { const k = dim; for (const s of this.sparks) this.glints.add(s.x, s.y, s.z, s.s, s.c[0] * k, s.c[1] * k, s.c[2] * k, s.k); this.twinkle(this.glints, k); }
    this.glints.flush();
  }
  private shown: PlanetBody['lamps'] | null = null; private lent = false;
  /** How many lights with no body of their own it may have. */ protected get twinkles() { return 96; }
  /** Lights that come and go. */
  protected twinkle(_g: Glints, _k: number) { /* None, unless somebody has some. */ }

  private burn(dt: number) {
    if (this.far > 320 || (!this.fires.length && !this.puffs)) return;
    if (!this.puffs) { this.puffs = new CrashFx(this.c.world, this.body); this.puffs.dust.setRGB(...this.look.earth); this.bin.push(this.puffs); this.puffs.lay(this.seat.origin, this.seat.quat); }
    const P = this.puffs, near = clamp(1.3 - this.far / 260, 0.2, 1), r = Math.random;
    P.floor = this.ground(this.me.x, this.me.z);
    for (const f of this.fires) {
      if (f.size <= 0 && f.smoke <= 0) continue;
      f.owed = (f.owed ?? 0) + dt * near;
      while (f.owed > 0) {
        f.owed -= 0.075;
        const w = Math.max(0.12, f.size * 0.3);
        if (f.size > 0) P.put(Puff.Fire, f.x + (r() - 0.5) * w * 2, f.y + r() * 0.12, f.z + (r() - 0.5) * w * 2, (r() - 0.5) * 0.3, 0.9 + f.size * 0.7 + r() * 0.6, (r() - 0.5) * 0.3, 0.42 * f.size + 0.12, 0.8);
        if (f.smoke > 0 && r() < 0.16 + 0.1 * f.smoke) P.put(f.steam ? Puff.Dust : Puff.Smoke, f.x, f.y + 0.6 + f.size * 0.7, f.z, 0.25 + r() * 0.3, 1.1 + r() * 0.8, (r() - 0.5) * 0.4, 0.5 + f.smoke * 0.55, 1 + f.smoke * 0.5);
        if (r() < (f.spit ?? 0.05)) P.put(Puff.Spark, f.x, f.y + 0.3, f.z, (r() - 0.5) * 1.4, 1.5 + r() * 2.4, (r() - 0.5) * 1.4, 1, 1.4);
      }
    }
    P.update(dt, this.body.def.gravity);
  }

  // ---- People who are not fighting

  protected add(s: Partial<Soul> & { pos: V3; seed: number }): Soul {
    const q: Soul = { face: V(0, 0, 1), cast: s.seed % 3, cloth: this.look.cloth[s.seed % 3]!, trim: this.look.trim, pose: 'stand', speed: 0, hp: 60, curious: true, ...s };
    this.souls.push(q);
    return q;
  }
  /** How many of them are drawn at once, the nearest first. Set before anybody is added. */ protected most = 6; private byNear = (p: Soul, q: Soul) => p.pos.distanceToSquared(this.me) - q.pos.distanceToSquared(this.me);
  private people(dt: number) {
    const list = this.souls.filter((s) => !s.gone);
    if (!list.length) { if (this.crowd && this.walkers) { this.walkers.count = 0; this.crowd.update(dt, this.t, this.walkers, this.me); } return; }
    if (this.far > 260) return;
    const max = this.most;
    if (!this.crowd) {
      this.crowd = new Crowd(this.c.world, this.body.lit, this.group, max); this.bin.push(this.crowd);
      this.walkers = { count: 0, pos: new Float32Array(max * 3), dir: new Float32Array(max * 3), up: new Float32Array(max * 3), speed: new Float32Array(max), seed: new Uint32Array(max), scale: new Float32Array(max).fill(1), uniform: new Float32Array(max * 3), trim: new Float32Array(max * 3), cast: new Uint8Array(max), hat: new Uint8Array(max), act: new Float32Array(max * ACT), tumble: new Float32Array(max * 5) };
    }
    const w = this.walkers!, eye = this.me;
    if (list.length > max) list.sort(this.byNear); w.count = Math.min(max, list.length);
    list.slice(0, max).forEach((s, i) => {
      s.t = (s.t ?? 0) + dt; s.speed = s.march ?? 0;
      if (s.goal) {
        a.copy(s.goal).sub(s.pos).setY(0); const d = a.length(), v = s.pace ?? 1.5;
        if (d < 0.35) { s.goal = null; s.there?.(); } else { a.divideScalar(d); s.face.lerp(a, damp(6, dt)).normalize(); s.speed = v; s.pos.addScaledVector(a, Math.min(d, v * dt)); const to = this.S.shove(s.pos.x, s.pos.y + 0.1, s.pos.z, 0.3); if (to) { s.pos.x = to[0]; s.pos.z = to[1]; } s.pos.y = Math.max(this.ground(s.pos.x, s.pos.z), this.S.floor(s.pos.x, s.pos.y + 0.3, s.pos.z)); }
      } else if (s.curious && !s.march && s.hp > 0 && this.c.feet) { a.copy(eye).sub(s.pos).setY(0); if (a.length() < 9 && a.length() > 0.4) s.face.lerp(a.normalize(), damp(2.5, dt)).normalize(); }
      s.pos.toArray(w.pos, i * 3); s.face.toArray(w.dir, i * 3); UP.toArray(w.up, i * 3);
      w.speed[i] = s.speed; w.seed[i] = s.seed; w.scale![i] = s.scale ?? 1; w.cast![i] = s.cast; w.hat![i] = s.hat ?? 0; w.uniform!.set(s.cloth, i * 3); w.trim!.set(s.trim, i * 3);
      const A = w.act!, o = i * ACT; A.fill(0, o, o + ACT); w.tumble!.fill(0, i * 5, i * 5 + 5);
      const wave = Math.sin(this.t * 7) * 0.12;
      if (s.act && !s.goal) s.act(A, o, s.t!, s);
      else if (s.pose === 'wave' && !s.goal) { A[o] = 0.34 + wave; A[o + 1] = 1.92; A[o + 2] = -0.12; A[o + 3] = 1; }
      else if (s.pose === 'work') { A[o] = 0.14 + wave * 0.4; A[o + 1] = 1.12; A[o + 2] = -0.42; A[o + 3] = 1; A[o + 4] = -0.12; A[o + 5] = 1.05; A[o + 6] = -0.4; A[o + 7] = 1; A[o + 9] = 0.12; }
      else if (s.pose === 'sit') A[o + 8] = 2; else if (s.pose === 'chair') A[o + 8] = 3; else if (s.pose === 'kneel') A[o + 8] = 0.75;
      if (s.pose === 'lie' || s.hp <= 0) { const q = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2); w.tumble!.set([q.x, q.y, q.z, q.w, -0.66], i * 5); }
    });
    this.crowd.update(dt, this.t, w, eye);
  }
  /** Bystanders, as far as bullets are concerned. */
  private marks = new Map<Soul, Target>();
  private markOf(s: Soul): Target {
    let t = this.marks.get(s);
    if (!t) { const mid = V(); this.marks.set(s, (t = { key: s, r: 0.6, get dead() { return s.hp <= 0; }, meek: true, get mid() { return mid; }, blow: (q: Blow) => { if (s.hp <= 0 || s.gone) return; s.hp -= q.damage; s.onHurt?.(q); } })); (t as { at?: V3 }).at = mid; }
    this.seat.global(s.pos.x, s.pos.y + 0.95, s.pos.z, (t as unknown as { at: V3 }).at);
    return t;
  }
  readonly quarry: Quarry = {
    line: (from, dir, max) => {
      let best: ReturnType<Quarry['line']> = null;
      for (const s of this.souls) {
        if (s.gone || s.hp <= 0 || s.spared) continue;
        const t = this.markOf(s), k = a.copy(t.mid).sub(from).dot(dir);
        if (k < 0 || k > (best?.d ?? max)) continue;
        b.copy(from).addScaledVector(dir, k); const h = b.length() - t.mid.length(), side = Math.sqrt(Math.max(0, b.distanceToSquared(t.mid) - h * h));
        if (Math.abs(h) < 0.95 && side < 0.36) best = { d: k, head: h > 0.62, t };
      }
      const m = this.hits?.line(from, dir, best?.d ?? max);
      return m ?? best;
    },
    near: (at, r, out) => { for (const s of this.souls) if (!s.gone && s.hp > 0 && !s.spared) { const t = this.markOf(s); if (t.mid.distanceTo(at) < r + t.r) out.push(t); } this.hits?.near(at, r, out); },
    noise: (at, loud) => { this.hits?.noise?.(at, loud); this.heard(at, loud); },
  };
  /** Anything else here that can be shot. */
  protected hits: Quarry | null = null;
  protected heard(_at: V3, _loud: number) { /* Most things do not mind. */ }

  // ---- For the walker

  /** Whatever has too awkward an outline for boxes. */
  protected bulk: Spans | null = null;
  collide(p: V3, r: number) {
    this.seat.local(p, a);
    if (Math.hypot(a.x, a.z) > this.S.reach + 2 && !this.bulk) return;
    let to = this.S.shove(a.x, a.y, a.z, r); if (this.bulk) to = this.bulk.shove(to ? to[0] : a.x, a.y, to ? to[1] : a.z, r) ?? to;
    if (to) this.seat.global(to[0], a.y, to[1], p);
  }
  floor(p: V3) { this.seat.local(p, a); const f = this.S.floor(a.x, a.y, a.z); return (this.bulk ? Math.max(f, this.bulk.floor(a.x, a.y, a.z)) : f) + this.site.h; }
  ceiling(p: V3) { this.seat.local(p, a); const f = this.S.ceiling(a.x, a.y, a.z); return (this.bulk ? Math.min(f, this.bulk.ceiling(a.x, a.y, a.z)) : f) + this.site.h; }
  blocked(p: V3) { this.seat.local(p, a); return this.S.inside(a.x, a.y, a.z) || !!this.bulk?.inside(a.x, a.y, a.z, 0.05); }

  /** Something E does, at a spot in patch metres. */
  protected act(key: string, x: number, y: number, z: number, reach: number, label: string, fn: () => void, o: { hold?: number; off?: string | null; first?: boolean } = {}): Act { return { key: `${this.site.id}/${key}`, pos: this.seat.global(x, y, z, V()), reach, label, do: fn, ...o }; }
  /** Of things side by side, the one being looked at, so that three switches in a row are three switches and not a dance. */
  protected faced<T extends { x: number; z: number }>(list: readonly T[], within: number): T | null {
    const w = this.c.walker; if (!w) return null;
    const l = this.seat.dirLocal(w.look, V()), m = Math.hypot(l.x, l.z) || 1; let best: T | null = null, most = -9;
    for (const q of list) { const dx = q.x - this.me.x, dz = q.z - this.me.z, d = Math.hypot(dx, dz), k = (dx * l.x + dz * l.z) / m / Math.max(0.05, d); if (d < within && k > most) { most = k; best = q; } }
    return best;
  }
  protected has(w: string) { return this.c.has(this.site, w); }
  protected done(w: string) { this.c.done(this.site, w); }
  /** Something somebody wrote, and remembering that it has been read. */
  protected story(at: Shelf, salt = 0) {
    const F = this.c.deals.p.field, read = (F.read ??= []), s = storyFor(hash32(this.site.seed, salt), at, read);
    if (!read.includes(s.id)) read.push(s.id);
    this.done('read'); this.c.read(s.title, s.text); this.c.audio.blip();
  }
  /** A word with somebody who is standing there. Walking off ends it. */
  protected talking: V3 | null = null;
  protected say(who: { name: string; title: string; css?: string; at?: V3 | null; radio?: boolean }, line: string, options: { label: string; note?: string; off?: string; pick(): void }[], bye = 'I should go') {
    this.talking = who.at ?? null;
    this.c.talk.open({ name: who.name, title: who.title, css: who.css, radio: who.radio, line, options: [...options, ...(bye ? [{ label: bye, pick: () => this.c.talk.close() }] : [])] });
  }

  dispose() {
    this.gone = true;
    this.work.length = 0;
    for (const t of this.bin) t.dispose();
    this.c.world.fx.remove(this.floating);
    this.body.group.remove(this.group);
    if (this.body.lamps === this.shown) this.body.lamps = [];
    if (this.plots.length) this.body.cleared = this.body.cleared.filter((q) => !this.plots.includes(q));
  }
}
