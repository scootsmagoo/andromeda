import * as THREE from 'three';
import { clamp, saturate, smoothstep, type Vec3 } from '../core/math';
import { Rng } from '../core/rng';
import type { City } from '../render/city';
import type { PlanetBody } from '../render/planet';
import type { Settlement } from '../render/settlement';
import { Wreckage } from '../render/wreckage';
import type { World } from '../render/world';
import type { Block, Vol } from '../universe/cityvol';
import { blocksNear, castCity, gapTo, intoBlock, outOfBlock, strikeCity } from '../universe/hullhit';
import { How, bill, grade, height, keepWrecks, pack, parts, power, readWrecks, unpack, volume, worn, type HowId, type Ledger } from '../universe/wreck';
import type { Blow, House } from '../universe/shelling';
import type { Audio } from './audio';
import type { Combat } from './combat';
import type { Dealings } from './dealings';
import type { Flight } from './flight';
import type { StreetLife } from './streetlife';
import { Treetops } from './treetops';
import type { Body, Shot } from '../render/ordnance';

/**
 * Flying into things. Hull against walls, what that costs the ship and the building, the view of it from
 * across the street, and the bill.
 */

/** Closing speed, m/s: below the first it is a scrape, at the second there is no more ship. */
export const TOUCH = 25, FATAL = 45;
const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), l0 = V(), l1 = V(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
const p0: Vec3 = [0, 0, 0], p1: Vec3 = [0, 0, 0], p2: Vec3 = [0, 0, 0];

export interface Crash { how: HowId | -1; title: string; line: string; fee: number; secs: number }
interface Deps {
  world: World; flight: Flight; combat: Combat; deals: Dealings; audio: Audio;
  me: () => Body & { alive: boolean }; ledger: Ledger; star: () => string;
  town: () => Settlement | null; home: () => Settlement | null; street: () => StreetLife | null;
  tell(title: string, sub: string): void;
  /** The ship is lost. */
  lost(crash: Crash): void; store(): void;
  /** So much of a town has come down, cubic metres. */ crime?(V: number): void;
  /** There is a battle on: nobody sends anybody a bill. */ war?(): boolean;
}

const OUT = {
  hole: 'You crashed into a building and left a hole in it.', top: 'You crashed into a building and knocked its top off.', fall: 'You crashed into a building and brought it down.', flat: 'You crashed into a house and flattened it.',
  mark: 'You crashed into a building.', ground: 'You crashed into the ground.', sea: 'You crashed into the sea.',
};

export class Havoc {
  city: City | null = null;
  show: Wreckage | null = null;
  private body: PlanetBody | null = null;
  private blocks: Block[] = [];
  /** Prisms the ship already stood in when it was given the controls: it may leave them in peace. */
  private inside = new Set<Vol>();
  private seenAt = -1;
  private frame = 0;
  private owed = 0;
  private since = 0;
  private slim = new Map<Vol, number>();
  private gun = new Map<string, number>();
  /** How soon a wall is due, 0 to 1, and how close one is alongside. */
  warn = 0; close = 0;
  private beep = 0;
  private wayOut = V();
  /** Seconds since the last crash, and where to look from. Planet axes. */
  private cam: { eye: THREE.Vector3; at: THREE.Vector3; low: number; H: number; t: number; from: THREE.Vector3; look: THREE.Quaternion } | null = null;
  private siren = -1;
  /** Fades as the ground settles. */
  shake = 0;

  constructor(private d: Deps) {
    const o = d.combat.ord;
    o.wall = (p, dir, range) => this.wallAt(p, dir, range);
    o.onWall = (p, dir, s) => this.shot(p, dir, s);
    const C = d.combat, at = (p: THREE.Vector3) => { const B = d.flight.attached!; return p.clone().applyQuaternion(B.quat).add(B.pos); };
    this.wild = new Treetops({
      world: d.world, flight: d.flight, audio: d.audio, hull: HULL, touch: TOUCH, fatal: FATAL, whole: () => this.whole(), left: () => C.shield + C.hull, untouchable: () => C.untouchable,
      hurt: (n, p) => { const s = Math.min(n, C.shield); if (s > 0) C.take(s, at(p), d.me()); if (n - s > 0.5) C.take(n - s, at(p), d.me()); },
      lost: (what, p) => { o.explode(at(p), V(), Math.max(20, Math.min(d.flight.perf.radius * 1.2, 110))); d.lost({ how: -1, title: 'Your ship was destroyed', line: what === 'rock' ? 'You crashed into a rock.' : what === 'beast' ? 'You crashed into an animal much larger than your ship.' : 'You crashed into a building.', fee: 0, secs: 5 }); },
    });
  }
  /** Trees, stones and lone walls, wherever there is no city. */
  private wild: Treetops;
  private get key() { return `${this.d.star()}/${this.body!.def.id}`; }

  /** A world has come close. Has to run before its first streets are laid. */
  near(city: City) {
    this.far();
    if (city.layout.empty) return;
    this.city = city;
    this.body = city.body;
    const L = city.layout;
    L.now = this.d.deals.p.clock;
    for (const w of readWrecks(this.d.ledger, this.key)) L.wreck(w);
    this.show = new Wreckage(this.d.world, city.body, city);
    this.show.onShock = (p, size, kind) => this.jolt(p, size, kind);
  }
  far() {
    if (this.due) this.keep();
    this.show?.dispose();
    this.show = null; this.city = null; this.body = null; this.cam = null;
    this.inside.clear(); this.slim.clear(); this.gun.clear();
    this.warn = this.close = 0;
  }
  /** Shells come by the minute, and a save is not written for each. */
  private due = 0; private lazy = false;
  private keep() {
    if (this.lazy) { this.due ||= 12; return; }
    this.due = 0;
    if (!this.city) return;
    keepWrecks(this.d.ledger, this.key, [...this.city.layout.wrecks.values()].flat(), this.d.deals.p.clock);
    this.d.store();
  }

  private toWorld(p: THREE.Vector3, out: THREE.Vector3) { return out.copy(p).applyQuaternion(this.body!.quat).add(this.body!.pos); }
  private jolt(p: THREE.Vector3, size: number, kind: 'thud' | 'crack' | 'roar') {
    const far = this.toWorld(p, a).distanceTo(this.d.world.camPos), k = 1 / (1 + far / (90 + size * 7));
    this.shake = Math.max(this.shake, clamp((size / 26) * k * k * (kind === 'thud' ? 0.45 : 1), 0, 1));
    this.d.audio.rumble(size, k, kind);
  }

  update(dt: number, time: number) {
    this.frame++;
    this.shake *= Math.exp(-dt * 1.7);
    this.since += dt;
    if (this.cam) this.cam.t += dt;
    if (this.siren > 0 && (this.siren -= dt) <= 0) this.d.audio.siren(0.8);
    if (dt > 0) this.wild.settle(dt);
    const W = this.show;
    if (!W || !this.city) return;
    this.city.layout.now = this.d.deals.p.clock;
    if (this.due > 0 && (this.due -= dt) <= 0) this.keep();
    W.war = !!this.d.war?.();
    W.update(dt, time, this.body!.toLocal(this.d.world.camPos, l0));
    const S = this.frame % 45 === 0 ? this.d.street() : null;
    if (S) S.stare = W.spectacle(this.body!.toLocal(this.d.world.camPos, l0), 160, l1) >= 0 ? l1.clone() : null;
  }

  // ------------------------------------------------------------ hull and walls

  /** Balls that stand in for the hull, smaller than it looks, so that a near miss is a miss. Planet axes. */
  private balls: number[] = [];
  private hull() {
    const f = this.d.flight, R = f.perf.radius, out = this.balls;
    out.length = 0;
    q0.copy(this.body!.quat).invert().multiply(f.quat);
    for (const [x, z, r] of HULL) { a.set(x * R, 0, z * R).applyQuaternion(q0); out.push(a.x, a.y, a.z, r * R); }
    return out;
  }
  private skip = (v: Vol) => this.inside.has(v) || (this.slim.get(v) ?? 0) > this.frame;

  /** After the ship has moved through `dt` from `from`, under its pilot's own hand. True if that was the end of it. */
  walls(from: THREE.Vector3, dt: number, firm: boolean): boolean {
    if (this.wild.fly(from, dt)) return true;
    const f = this.d.flight, B = this.body;
    if (!B || !this.city || f.attached !== B || dt <= 0) return false;
    const L = this.city.layout, start = B.toLocal(from, l0), end = B.toLocal(f.pos, l1), alt = end.length() - L.R;
    if (alt > 5200) { this.warn = this.close = 0; return false; }
    const balls = this.hull(), speed = f.speed, blocks = blocksNear(L, start.x, start.y, start.z, f.perf.radius + speed * dt + 30, this.blocks);
    if (this.seenAt !== this.frame - 1) {
      this.inside.clear();
      for (const o of blocks) for (let i = 0; i < balls.length; i += 4) { intoBlock(o, L.R, start.x + balls[i]!, start.y + balls[i + 1]!, start.z + balls[i + 2]!, p0); for (const v of L.solid(o)) if (gapTo(v, ...p0) < balls[i + 3]!) this.inside.add(v); }
    } else if (this.inside.size) {
      const keep = new Set<Vol>();
      for (const o of blocks) for (const v of L.solid(o)) if (this.inside.has(v)) for (let i = 0; i < balls.length; i += 4) { intoBlock(o, L.R, start.x + balls[i]!, start.y + balls[i + 1]!, start.z + balls[i + 2]!, p0); if (gapTo(v, ...p0) < balls[i + 3]! + 0.5) { keep.add(v); break; } }
      this.inside = keep;
    }
    this.seenAt = this.frame;
    q1.copy(B.quat).invert();
    const vel = c.copy(f.vel).applyQuaternion(q1).clone();
    let moved = false;
    for (let n = 0; n < 4; n++) {
      p1[0] = start.x; p1[1] = start.y; p1[2] = start.z; p2[0] = end.x; p2[1] = end.y; p2[2] = end.z;
      const s = strikeCity(L, blocks, p1, p2, balls, this.skip);
      if (!s) break;
      moved = true;
      const nrm = a.set(...s.n), closing = Math.max(0, -vel.dot(nrm)), at = b.copy(start).lerp(end, s.t), r = balls[s.i * 4 + 3]!, spot = new THREE.Vector3(balls[s.i * 4]!, balls[s.i * 4 + 1]!, balls[s.i * 4 + 2]!).add(at).addScaledVector(nrm, -r);
      const thin = Math.min(s.v.hx, s.v.hz) < 1.3;
      if (thin && closing > 8) {
        // A mast or a rail: the ship goes through it and is sorry.
        this.slim.set(s.v, this.frame + 90);
        this.hurt((0.05 + 0.2 * saturate(closing / 120)) * this.whole(), spot);
        this.show!.chips(spot, nrm, 0.3, 8, [0.2, 0.19, 0.18]);
        f.shake = 1;
        continue;
      }
      // Too fast, or more than what is left of her can take.
      const knock = closing > 6 ? this.owed + this.whole() * 0.5 * (closing / FATAL) ** 2 : 0;
      if (closing >= FATAL && this.d.combat.untouchable) { this.plough(s.o, s.v, s.at, nrm.clone(), spot, vel, closing); continue; }
      if (!this.d.combat.untouchable && (closing >= FATAL || knock >= this.d.combat.shield + this.d.combat.hull)) { f.pos.copy(this.toWorld(at, b)); this.crash(s.o, s.v, s.at, nrm.clone(), spot, vel, closing); return true; }
      // Off along the wall.
      const left = end.clone().sub(at);
      left.addScaledVector(nrm, -left.dot(nrm));
      const deep = s.stuck ? Math.max(0, r - gapTo(s.v, ...s.at)) : 0;
      start.copy(at).addScaledVector(nrm, 0.04 + Math.min(deep, 2));
      end.copy(start).add(left);
      vel.addScaledVector(nrm, closing * (closing > TOUCH ? 1.45 : 1.02) + (closing < 4 ? 0.8 : 0));
      this.brush(spot, nrm, vel, closing, dt);
      if (closing > TOUCH) this.dent(s.o, s.v, s.at, nrm, r, vel, closing);
      if (!this.d.me().alive || this.d.deals.fitout.hull <= 0) { this.toWorld(end, f.pos); return true; }
    }
    if (moved) { this.toWorld(end, f.pos); f.vel.copy(vel).applyQuaternion(B.quat); }
    if (this.yards(from, dt)) return true;
    this.look(L, end, vel, blocks, balls, dt, firm);
    return false;
  }
  private whole() { return this.d.deals.stats.hull + this.d.deals.stats.shield; }
  /** Through the shield first, and what is left over into the hull. */
  private hurt(n: number, spot: THREE.Vector3) {
    const C = this.d.combat, at = this.toWorld(spot, V()), s = Math.min(n, C.shield);
    if (s > 0) C.take(s, at, this.d.me());
    if (n - s > 0.5) C.take(n - s, at, this.d.me());
  }
  private brush(spot: THREE.Vector3, n: THREE.Vector3, vel: THREE.Vector3, closing: number, dt: number) {
    const f = this.d.flight, W = this.show!, slide = vel.length();
    W.scrape(spot, vel, Math.random() < 0.7 ? Math.min(5, 1 + Math.round(slide / 14)) : 0);
    if (Math.random() < dt * (6 + slide * 0.3)) W.chips(spot, n, 0.16, 3, [0.33, 0.3, 0.27]);
    f.shake = Math.max(f.shake, clamp(0.16 + closing / 60, 0, 1));
    // Rubbing costs a little for as long as it lasts, a knock costs once.
    this.owed += this.whole() * (closing > 6 ? 0.5 * (closing / FATAL) ** 2 : dt * 0.035 * saturate(slide / 40));
    vel.multiplyScalar(Math.exp(-dt * 0.9));
    if (this.since > 0.16 && (this.owed > 1.2 || closing > 6)) { this.d.audio.scrape(clamp(0.3 + slide / 120, 0, 1)); this.hurt(this.owed, spot); this.owed = 0; this.since = 0; }
  }

  /** Somebody's colony, or the old quarter: only their roofs are known, and that is enough. */
  private yards(from: THREE.Vector3, dt: number): boolean {
    const f = this.d.flight, B = this.body!;
    for (const S of [this.d.town(), this.d.home()]) {
      if (!S || S.body !== B) continue;
      const p = B.toLocal(f.pos, V());
      if (p.distanceTo(S.origin) > S.radius + 60 + f.perf.radius) continue;
      const low = (q: THREE.Vector3) => { const r = q.length(), h = S.roof(b.copy(q).divideScalar(r)); return h === -Infinity ? -1 : h + B.def.radius - (r - f.perf.radius * 0.24); }, d = low(p);
      if (d <= 0) continue;
      const was = low(B.toLocal(from, V())), up = p.clone().normalize(), vel = V().copy(f.vel).applyQuaternion(q1.copy(B.quat).invert());
      if (was > 3) continue;
      // From above it is a roof, from the side a wall.
      const flat = vel.clone().addScaledVector(up, -vel.dot(up)), n = d < 2.5 || flat.lengthSq() < 1 ? up : flat.clone().normalize().negate(), closing = Math.max(0, -vel.dot(n)), spot = p.clone().addScaledVector(n, -f.perf.radius * 0.24);
      if (closing >= FATAL && !this.d.combat.untouchable) { this.boom(spot, vel); this.d.lost({ how: How.mark, title: 'Your ship was destroyed', line: 'You crashed into a house.', fee: this.charge(1500, How.fall), secs: 6 }); return true; }
      if (n === up) f.pos.addScaledVector(b.copy(up).applyQuaternion(B.quat), d); else f.pos.copy(from);
      vel.addScaledVector(n, closing * 1.1 + 2);
      f.vel.copy(vel).applyQuaternion(B.quat);
      this.brush(spot, n, vel, closing, dt);
    }
    return this.d.deals.fitout.hull <= 0;
  }

  // ------------------------------------------------------------ a warning, and a nudge

  private look(L: City['layout'], at: THREE.Vector3, vel: THREE.Vector3, blocks: readonly Block[], balls: readonly number[], dt: number, firm: boolean) {
    const f = this.d.flight, v = vel.length(), R = f.perf.radius;
    if (this.frame % 3 === 0) {
      let want = 0;
      if (v > 22) {
        const d = b.copy(vel).divideScalar(v), hit = castCity(L, [at.x, at.y, at.z], [d.x, d.y, d.z], v * 2.4 + R, R * 0.3);
        if (hit) {
          want = saturate(1 - (hit.far - R * 0.6) / (v * 2.4));
          intoBlock(hit.o, L.R, at.x + d.x * hit.far, at.y + d.y * hit.far, at.z + d.z * hit.far, p0);
          gapTo(hit.v, p0[0], p0[1], p0[2], p1);
          const { eu, ev, dir } = hit.o;
          this.wayOut.set(eu[0] * p1[0] + dir[0] * p1[1] + ev[0] * p1[2], eu[1] * p1[0] + dir[1] * p1[1] + ev[1] * p1[2], eu[2] * p1[0] + dir[2] * p1[1] + ev[2] * p1[2]);
          // Aimed near a corner, the short way past is round it.
          const u = p0[0] - hit.v.x, w = p0[2] - hit.v.z, side = Math.abs(p1[0]) > Math.abs(p1[2]) ? [0, Math.sign(w) || 1] : [Math.sign(u) || 1, 0], over = hit.v.t - p0[1] < 25 ? 1 : 0.15;
          this.wayOut.addScaledVector(c.set(eu[0] * side[0]! + ev[0] * side[1]!, eu[1] * side[0]! + ev[1] * side[1]!, eu[2] * side[0]! + ev[2] * side[1]!), 1.3).addScaledVector(c.set(...dir), over).normalize();
        }
      }
      this.warn = want;
      let gap = Infinity;
      for (const o of blocks) { intoBlock(o, L.R, at.x, at.y, at.z, p0); for (const q of L.solid(o)) if (q.t > p0[1] - R && Math.min(q.hx, q.hz) > 1) gap = Math.min(gap, gapTo(q, ...p0)); }
      this.close = v > 8 ? 1 - smoothstep(R * 0.4 + 2, R * 0.4 + 16, gap) : 0;
      void balls;
    }
    if (this.warn > 0.35) {
      if ((this.beep -= dt) <= 0) { this.beep = 0.42 - 0.3 * this.warn; this.d.audio.close(this.warn); }
      // A light hand on the stick, for whoever has none on it.
      if (!firm) {
        // Pottering about, just out of port say, she would rather stop than bump.
        if (v < 60) { f.throttle = Math.max(0, f.throttle - dt * 0.7); f.vel.multiplyScalar(Math.exp(-dt * 1.6 * this.warn)); }
        const nose = a.set(0, 0, -1).applyQuaternion(f.quat), to = b.copy(this.wayOut).applyQuaternion(this.body!.quat), ax = c.crossVectors(nose, to);
        if (ax.lengthSq() > 1e-4) f.quat.premultiply(q0.setFromAxisAngle(ax.normalize(), 0.42 * smoothstep(0.35, 0.8, this.warn) * dt)).normalize();
      }
    } else this.beep = 0;
  }

  // ------------------------------------------------------------ crashing

  private entry(o: Block, at: Vec3, n: THREE.Vector3, r: number): Vec3 { const dot = (e: Vec3) => n.x * e[0] + n.y * e[1] + n.z * e[2]; return [at[0] - dot(o.eu) * r, at[1] - dot(o.dir) * r, at[2] - dot(o.ev) * r]; }
  private crash(o: Block, v: Vol, at: Vec3, n: THREE.Vector3, spot: THREE.Vector3, vel: THREE.Vector3, closing: number) {
    const f = this.d.flight, R = f.perf.radius, P = power(R * 2, closing * 0.7 + vel.length() * 0.3), hit = this.entry(o, at, n, R * 0.25);
    const did = this.break(o, v, hit, vel, (vs, y) => grade(vs, y, P, o.kind));
    this.boom(spot, vel);
    const how = did?.w.how ?? How.mark, H = did?.H ?? v.t, fee = this.charge(did?.V ?? 0, how, true), kind = how === How.flat ? 'flat' : how === How.fall ? 'fall' : how === How.top ? 'top' : how === How.hole ? 'hole' : 'mark';
    outOfBlock(o, this.city!.layout.R, hit[0], hit[1], hit[2], p0);
    this.stage(o, v.seed, new THREE.Vector3(...p0), vel, H, how, hit[1]);
    this.d.deals.regard(o.site?.faction ?? this.city!.faction.id, [-1, -4, -8, -12, -6][how]!);
    this.d.street()?.scare(spot, 60 + H);
    if (how >= How.hole) this.siren = 2.6;
    this.d.lost({ how, title: 'Your ship was destroyed', line: OUT[kind], fee, secs: how === How.fall ? 13 : how === How.top ? 12 : how === How.flat ? 8 : how === How.hole ? 9 : 5.5 });
  }
  /** With nothing able to hurt her, it is the building that gives way. */
  private plough(o: Block, v: Vol, at: Vec3, n: THREE.Vector3, spot: THREE.Vector3, vel: THREE.Vector3, closing: number) {
    const f = this.d.flight, R = f.perf.radius, P = power(R * 2, closing * 0.7 + vel.length() * 0.3), did = this.break(o, v, this.entry(o, at, n, R * 0.25), vel, (vs, y) => grade(vs, y, P, o.kind)), how = did?.w.how ?? How.mark, fee = this.charge(did?.V ?? 0, how);
    // Whatever is left of this block lets her through until she is out of the other side.
    for (const q of [v, ...this.city!.layout.solid(o)]) this.slim.set(q, this.frame + 120);
    this.boom(spot, vel);
    vel.multiplyScalar(0.92);
    f.shake = 1;
    this.d.street()?.scare(spot, 60 + (did?.H ?? 20));
    if (how >= How.hole && this.siren <= 0) this.siren = 2.6;
    if (fee) this.d.tell(`The city fined you ${fee.toLocaleString('en-US')} cr`, 'You flew through a building.');
  }
  /** `lost`: it cost them the ship as well, which is enough for one day. */
  private charge(V: number, how: HowId, lost = false) {
    if (!V || this.d.war?.()) return 0;
    if (!lost) this.d.crime?.(V);
    const fee = bill(V, how, this.d.deals.p.credits);
    this.d.deals.p.credits -= fee;
    return fee;
  }
  /** Changes a building, once and for all. */
  private break(o: Block, v: Vol, at: Vec3, vel: THREE.Vector3, how: (vs: Vol[], y: number) => { how: HowId; cut: number; r: number }, hurt = 0) {
    const city = this.city!, L = city.layout, vs = parts({ kind: o.kind, vols: o.intact ?? o.vols }, { s: v.seed, x: at[0], z: at[2] });
    if (!vs.length) return null;
    const { eu, ev } = o, dx = vel.x * eu[0] + vel.y * eu[1] + vel.z * eu[2], dz = vel.x * ev[0] + vel.y * ev[1] + vel.z * ev[2], g = how(vs, at[1]), seed = v.seed;
    // Rounded as the save rounds it, so that what is built now is what is found again.
    const w = unpack(pack({ k: o.key, s: seed, how: g.how, cut: g.cut, x: at[0], y: at[1], z: at[2], r: g.r, a: Math.atan2(dz, dx), t: this.d.deals.p.clock, hurt }))!;
    const before = this.show!.standing(w), old = L.wrecks.get(o.key)?.find((q) => q.s === w.s && Math.hypot(q.x - w.x, q.z - w.z) < 60), out = { w, V: volume(vs), H: height(vs) };
    // There is not much more to do to a heap.
    if (old && old.how >= How.fall) return { ...out, V: 0 };
    if (!before) city.conceal(o, vs);
    const now = L.wreck(w);
    this.show!.begin(now, before);
    if (w.how >= How.hole || !before) city.redress(o);
    this.keep();
    return out;
  }
  private dent(o: Block, v: Vol, at: Vec3, n: THREE.Vector3, r: number, vel: THREE.Vector3, closing: number) {
    const R = this.d.flight.perf.radius;
    this.break(o, v, this.entry(o, at, n, r), b.copy(n).negate().addScaledVector(vel, 0.01).clone(), (vs, y) => { const g = grade(vs, y, power(R * 2, closing) * 0.3, o.kind); return g.how > How.hole && height(vs) > 8 ? { how: How.hole, cut: Infinity, r: Math.min(g.r, 4) } : g; });
  }
  private boom(spot: THREE.Vector3, vel: THREE.Vector3) {
    const R = this.d.flight.perf.radius, at = this.toWorld(spot, V()), v = V().copy(vel).applyQuaternion(this.body!.quat).multiplyScalar(0.12);
    this.d.combat.ord.explode(at, v, Math.max(20, Math.min(R * 1.2, 110)));
  }
  /** The ground came up. True if that was the end of the ship. */
  ground(closing: number): boolean {
    const f = this.d.flight;
    if (closing < FATAL || this.d.combat.untouchable) { if (closing > TOUCH) { const C = this.d.combat, n = this.whole() * 0.5 * (closing / FATAL) ** 2, s = Math.min(n, C.shield); if (s > 0) C.take(s, f.pos.clone(), this.d.me()); if (n - s > 0.5) C.take(n - s, f.pos.clone(), this.d.me()); } return this.d.deals.fitout.hull <= 0; }
    const n = f.body, l = n.toLocal(f.pos, V()), wet = !!n.def.ocean && n.heightAt(l.clone().normalize()) < 0;
    this.d.combat.ord.explode(f.pos.clone(), V(), Math.max(26, Math.min(f.perf.radius * 1.4, 110)));
    if (this.body === n && this.show) { this.show.chips(l, l.clone().normalize(), 0.8, 26, [0.2, 0.17, 0.13]); this.d.street()?.scare(l, 120); }
    this.d.lost({ how: -1, title: 'Your ship was destroyed', line: wet ? OUT.sea : OUT.ground, fee: 0, secs: 5 });
    return true;
  }

  // ------------------------------------------------------------ guns

  private wallAt(p: THREE.Vector3, dir: THREE.Vector3, range: number): number {
    const B = this.body;
    if (!B || !this.city || p.distanceTo(B.pos) - B.def.radius > 5200 + range) return Infinity;
    q1.copy(B.quat).invert();
    const s = B.toLocal(p, V()), d = V().copy(dir).applyQuaternion(q1);
    return castCity(this.city.layout, [s.x, s.y, s.z], [d.x, d.y, d.z], Math.min(range, 4000))?.far ?? Infinity;
  }
  /** Something fired has reached a wall. */
  private shot(p: THREE.Vector3, dir: THREE.Vector3, s: Shot) {
    const B = this.body;
    if (!B || !this.city) return;
    q1.copy(B.quat).invert();
    const L = this.city.layout, at = B.toLocal(p, V()), d = V().copy(dir).applyQuaternion(q1), far = castCity(L, [at.x - d.x * 25, at.y - d.y * 25, at.z - d.z * 25], [d.x, d.y, d.z], 60), big = s.kind === 'missile' || s.kind === 'mortar' || s.kind === 'nova';
    const n = d.clone().negate();
    this.show!.chips(at, n, big ? 0.7 : 0.16, big ? 16 : 4, [0.34, 0.31, 0.27]);
    if (!far || s.by !== 'player') return;
    intoBlock(far.o, L.R, at.x, at.y, at.z, p0);
    const id = `${far.o.key}:${far.v.seed}`, was = this.gun.get(id) ?? L.wrecks.get(far.o.key)?.find((w) => w.s === far.v.seed)?.hurt ?? 0, now = was + s.damage;
    this.gun.set(id, now);
    // Laying a building out again is not free, so it shows in steps.
    const step = (h: number) => Math.floor(Math.sqrt(h / 45));
    if (step(now) === step(was)) return;
    const did = this.break(far.o, far.v, [...p0], d, (vs, y) => worn(vs, y, now, far.o.kind), now);
    if (!did) return;
    this.d.street()?.scare(at, 70);
    if (this.d.war?.()) return;
    if (did.w.how < How.top || !did.V) { if (step(was) < 2 && step(now) >= 2) { this.d.deals.regard(far.o.site?.faction ?? this.city.faction.id, -2); this.d.tell('People live in this building', 'Your standing here has dropped. Destroy it and you will be fined.'); } return; }
    const fee = this.charge(did.V, did.w.how);
    this.siren = 2;
    this.d.deals.regard(far.o.site?.faction ?? this.city.faction.id, -14);
    this.d.tell(did.w.how === How.top ? 'You shot the top off a building' : 'You destroyed a building', `${fee ? `The city fined you ${fee.toLocaleString('en')} credits. ` : ''}Your standing here has dropped.`);
  }

  /** What a battle had done before anybody was looking: no show, it is simply so. */
  batter(list: readonly Blow[]) {
    const city = this.city; if (!city) return 0;
    const L = city.layout, blocks = new Set<Block>(); let n = 0;
    for (const { h, at, dx, dz, hurt } of list) {
      if (L.wrecks.get(h.o.key)?.some((w) => w.s === h.s)) continue;
      const vs = parts({ kind: h.o.kind, vols: h.o.intact ?? h.o.vols }, { s: h.s, x: h.x, z: h.z }); if (!vs.length) continue;
      const g = worn(vs, at[1], hurt, h.o.kind);
      city.conceal(h.o, vs);
      L.wreck(unpack(pack({ k: h.o.key, s: h.s, how: g.how, cut: g.cut, x: at[0], y: at[1], z: at[2], r: g.r, a: Math.atan2(dz, dx), t: Math.max(0, this.d.deals.p.clock - 45 - (h.s % 400)), hurt }))!);
      blocks.add(h.o); n++;
    }
    for (const o of blocks) city.redress(o);
    this.lazy = true; this.keep(); this.lazy = false;
    return n;
  }
  /** What a house has taken so far. */
  taken(h: House) { const L = this.city?.layout, w = L?.wrecks.get(h.o.key)?.find((q) => q.s === h.s); return { hurt: Math.max(this.gun.get(`${h.o.key}:${h.s}`) ?? 0, w?.hurt ?? 0), how: w?.how ?? null }; }
  /** Somebody else's shell on somebody's house. Nobody is charged for it. What it came to, or null if it hardly shows. */
  shelled(b: Blow, damage: number): { how: HowId; H: number; at: THREE.Vector3 } | null {
    const city = this.city; if (!city || !this.show) return null;
    const L = city.layout, h = b.h, id = `${h.o.key}:${h.s}`, t = this.taken(h), now = t.hurt + damage, o = L.fetch(h.o.face, h.o.cx, h.o.cy) ?? h.o, v = (o.intact ?? o.vols).find((q) => q.seed === h.s);
    if (!v || (t.how ?? 0) >= How.fall) return null;
    this.gun.set(id, now);
    const { eu, ev } = o, push = V().set(eu[0] * b.dx + ev[0] * b.dz, eu[1] * b.dx + ev[1] * b.dz, eu[2] * b.dx + ev[2] * b.dz);
    outOfBlock(o, L.R, b.at[0], b.at[1], b.at[2], p0); const at = new THREE.Vector3(...p0);
    this.lazy = true; const did = this.break(o, v, b.at, push, (vs, y) => worn(vs, y, now, o.kind), now); this.lazy = false;
    if (!did) return null;
    this.d.street()?.scare(at, 70);
    return { how: did.w.how, H: did.H, at };
  }

  /**
   * Something has hit something in a street: chips, dust, and glass if there was a window. Planet axes, `dir`
   * the way it was going, `energy` its speed in m/s times its tonnes, roughly: 30 for a car at town speed.
   */
  impact(point: THREE.Vector3, dir: THREE.Vector3, energy: number) {
    const W = this.show, L = this.city?.layout;
    if (!W || !L) return;
    const d = V().copy(dir).normalize(), k = clamp(energy / 30, 0.15, 3), hit = castCity(L, [point.x - d.x * 3, point.y - d.y * 3, point.z - d.z * 3], [d.x, d.y, d.z], 8), n = d.clone().negate();
    const shop = !!hit && hit.v.b < 1.5 && (hit.v.skin <= 2 || hit.v.skin === 12 || hit.v.skin === 13) && new Rng(hit.v.seed).chance(0.75), glass = shop && energy > 12 ? Math.round(10 * k) : 0;
    W.chips(point, n, 0.09 + 0.1 * k, Math.round(4 + 7 * k) + glass, [0.34, 0.31, 0.28], glass);
    if (energy > 8) W.scrape(point, n.multiplyScalar(6), Math.round(4 * k));
    this.shake = Math.max(this.shake, clamp(0.12 * k, 0, 0.4));
  }

  // ------------------------------------------------------------ the view from across the street

  private stage(o: Block, seed: number, at: THREE.Vector3, vel: THREE.Vector3, H: number, how: HowId, y: number) {
    const L = this.city!.layout, up = at.clone().normalize(), back = vel.clone().addScaledVector(up, -vel.dot(up)).normalize().negate(), side = up.clone().cross(back), down = how >= How.top, tall = down ? H : 46, base = at.clone().addScaledVector(up, -y), eye = V();
    let best = -9;
    const wide = Math.max(30, tall * 0.45);
    const eyeline = down ? clamp(y, tall * 0.3, tall * 0.62) : y, mid = base.clone().addScaledVector(up, eyeline), far = down ? clamp(tall * 1.15 + 45, 80, 520) : 105;
    for (let i = 0; i < 60; i++) {
      const an = (i % 15 - 7) * 0.42 + 0.35, lift = [0.14, 0.36, 0.62, 0.95][Math.floor(i / 15)]!, d = back.clone().multiplyScalar(Math.cos(an)).addScaledVector(side, Math.sin(an)).multiplyScalar(Math.cos(lift)).addScaledVector(up, Math.sin(lift));
      // Seen from the eye, so that the building itself is not in its own way.
      const p = mid.clone().addScaledVector(d, far), g = p.length() - L.R - this.body!.heightAt(b.copy(p).normalize());
      if (g < 6) p.addScaledVector(up, 6 - g);
      let clear = 0;
      // The middle, the top, the foot, and a street's width to either side.
      for (const [u, w, k] of [[0, 0, 3], [0, tall * 0.42, 1], [0, -tall * 0.3, 1.5], [wide, -tall * 0.1, 2], [-wide, -tall * 0.1, 2], [wide * 0.8, tall * 0.35, 1], [-wide * 0.8, tall * 0.35, 1]] as const) {
        const t = b.copy(mid).addScaledVector(up, w).addScaledVector(c.crossVectors(up, d).normalize(), u).sub(p), l = t.length(), hit = castCity(L, [p.x, p.y, p.z], [t.x / l, t.y / l, t.z / l], l);
        clear += k * (!hit || hit.v.seed === seed && hit.o.key === o.key ? 1 : hit.far < 25 ? -0.5 : 0.7 * (hit.far / l) ** 2);
      }
      const score = clear / 11.5 - lift * 0.06 - Math.abs(an) * 0.01 + (how === How.top ? 0.05 * Math.abs(Math.sin(an)) : 0);
      if (score > best) { best = score; eye.copy(p); }
    }
    const w = this.d.world;
    this.cam = { eye, at: mid, low: down ? Math.max(0, eyeline - 14) : 0, H: tall, t: 0, from: this.body!.toLocal(w.camPos, V()), look: new THREE.Quaternion().copy(this.body!.quat).invert().multiply(w.camera.quaternion) };
  }
  /** Puts the camera across the street from the last crash. False if there is nothing to see. */
  view(pos: THREE.Vector3, quat: THREE.Quaternion): boolean {
    const s = this.cam;
    if (!s || !this.body) return false;
    const k = smoothstep(0.05, 1.5, s.t), up = l1.copy(s.at).normalize(), at = c.copy(s.at).addScaledVector(up, -s.low * smoothstep(2, 7, s.t)), eye = a.copy(s.eye).sub(s.at).applyAxisAngle(up, s.t * 0.004).multiplyScalar(1 + s.t * 0.012).add(s.at);
    pos.copy(this.toWorld(b.copy(s.from).lerp(eye, k), V()));
    m4.lookAt(eye, at, up);
    quat.setFromRotationMatrix(m4).premultiply(this.body.quat);
    quat.slerp(q0.copy(this.body.quat).multiply(s.look), 1 - smoothstep(0, 0.9, s.t));
    return true;
  }
  /** The show is over. */
  leave() { this.cam = null; }
}
const m4 = new THREE.Matrix4();
/** Across, along, how big; all against the ship's own radius. */
const HULL = [[0, -0.62, 0.17], [0, -0.1, 0.26], [0, 0.5, 0.24], [0.48, 0.25, 0.13], [-0.48, 0.25, 0.13]] as const;
