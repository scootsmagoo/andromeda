import * as THREE from 'three';
import { clamp, damp, saturate } from '../../core/math';
import type { City } from '../../render/city';
import type { PoliceFleet } from '../../render/police';
import type { PoliceFx } from '../../render/police-fx';
import type { Streets } from '../../universe/citymap';
import { castCity } from '../../universe/hullhit';
import type { Solid } from '../crash';
import type { Ctx } from '../field';
import { CAR, type Car, type Pileup } from '../pileup';
import { braking, cornering, follow, layWay, type Lead, type Way } from './pursuit-path';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3();

/** What everybody who is after the player knows, and the few things they all need. Planet axes throughout. */
export class Hunt {
  dt = 0; time = 0; level = 0;
  /** Somebody is after them; and whether anybody can see them this moment. */
  on = false; sure = false;
  as: 'foot' | 'car' | 'ship' = 'foot';
  /** Where the player really is. Only for eyes, and for deciding who may appear where. */
  readonly pos = V(); readonly vel = V(); speed = 0; /** Metres over what is under them. */ alt = 0;
  /** Where they were last seen, which way they were going, and how long ago that is. */
  readonly known = V(); readonly heading = V(); age = 1e9;
  readonly cam = V(); readonly look = V();
  private spotted = -1;
  constructor(readonly c: Ctx, readonly city: City, readonly streets: Streets, readonly fleet: PoliceFleet, readonly fx: PoliceFx) {}
  get pile(): Pileup { return this.c.cars.pile; }
  get L() { return this.city.layout; }
  /** Height of the ground, or of the sea where there is one. A dry world is not to be measured from a sea it has not got. */
  land(p: V3) { const h = this.city.body.heightAt(dn.copy(p).normalize()); return this.city.body.def.ocean ? Math.max(0, h) : h; }
  /** Nothing with walls between two places. */
  clear(a: V3, b: V3, r = 0): boolean {
    ray.copy(b).sub(a); const d = ray.length();
    if (d < 0.5) return true;
    ray.divideScalar(d);
    const h = castCity(this.L, [a.x, a.y, a.z], [ray.x, ray.y, ray.z], d, r);
    return !h || h.far > d - 0.3;
  }
  /** Whether somebody whose eyes are at `eye` can see the player from there. */
  eyes(eye: V3, reach: number) { return eye.distanceToSquared(this.pos) < reach * reach && this.clear(eye, mid.copy(this.pos).addScaledVector(up.copy(this.pos).normalize(), 1.1)); }
  /** One of them has the player in sight. */
  spot() {
    this.sure = true; this.age = 0; this.known.copy(this.pos); this.heading.copy(this.vel); this.c.law.ride = this.c.cars.at;
    if (this.time - this.spotted > 0.25 || this.time < this.spotted) { this.spotted = this.time; this.c.law.spot(this.pos, this.time); }
  }
  /** Whether something could turn up at `p`, or be gone from it, with nobody the wiser. */
  hidden(p: V3, near = 85) {
    const d = to.copy(p).sub(this.cam).length();
    if (d < near) return false;
    if (d > 420 || to.dot(this.look) / d < 0.25) return true;
    return !this.clear(this.cam, to.copy(p).addScaledVector(up.copy(p).normalize(), 1.6));
  }
}
const dn = V(), ray = V(), mid = V(), up = V(), to = V(), v0 = V(), v1 = V(), v2 = V();

export type Part = 'tail' | 'left' | 'right' | 'front';
export type Doing = /** going about its rounds */ 'beat' | 'hunt' | /** stood somewhere with its doors open */ 'halt' | /** across the road */ 'block' | /** on its way out of the story */ 'home';
/** How far off the street they will go after somebody. Until it is serious, up is a way out. */
const HIGH = [0, 10, 20, 38, 60, 60] as const;
/** Top speed by how much the town minds. The player's own is 36, or 61 with their foot down. */
export const TOP = [15, 37, 41, 47, 52, 55] as const;
const ACC = 15, BRAKE = 22, OBS = 96;
const lead: Lead = { x: 0, z: 0, leg: 0, off: 0, left: 0, all: 0, turn: 0, tight: 7, fx: 0, fz: 1 };
const LOOKS = [0, 0.11, -0.11, 0.24, -0.24, 0.4, -0.4, 0.62, -0.62, 0.9, -0.9];

/** Somebody at the wheel of a police car. Everything they do to it is push it about: what it runs into is pileup.ts. */
export class Cop {
  doing: Doing = 'hunt'; part: Part = 'tail';
  /** Officers in it, and seconds it has waited for them to come back. */
  crew = 2; wait = 0;
  siren = true; sees = false;
  /** Doors, 0 to 1, and which way they are going. */
  door = 0; open = false;
  /** Seconds it has been doing whatever it is doing, and since it was made. */
  t = 0; age = 0;
  /** Times it has had to back out of something. */
  fails = 0;
  /** Speed along its nose. */
  v = 0;
  /** What is left of a knock, seconds of nobody steering. */
  stun = 0;
  way: Way | null = null;
  readonly goal = V();
  /** Metres still to go. */
  togo = 1e9;
  /** Places to go through first, one after another: out of a yard and round the gate post. Planet axes. */
  exit: V3[] = [];
  /** Looking in the streets round about, and not where they were last seen. */
  roam = false;
  private pts = new Float64Array(96); private leg = 0; private asked = 0;
  private stuck = 0; private back = 0; private turnBack = 1; private look: number; private ram = 0; private slotOk = true;
  private since = 0; private obs = new Float64Array(OBS * 7); private nObs = 0; private solids: Solid[] = [];
  /** Metres up it has a mind to be. */
  private lift = 0;
  constructor(readonly car: Car) { this.look = (car.seed * 5.3) % 0.3; this.goal.copy(car.pos); }
  get pos() { return this.car.pos; }
  set(d: Doing) { if (d !== this.doing) { this.doing = d; this.t = 0; this.stuck = this.back = 0; this.way = null; } }

  // ---- Eyes

  private watch(h: Hunt) {
    if ((this.look -= h.dt) > 0) return;
    this.look = 0.28;
    const eye = v0.copy(this.pos).addScaledVector(up.copy(this.pos).normalize(), 1.3).clone();
    this.sees = h.as !== 'ship' && h.eyes(eye, (h.level < 3 ? 95 : 125) * h.c.law.keen);
    if (this.sees && this.doing !== 'beat') h.spot();
    // Room beside them for one more, or not.
    if (this.sees && (this.part === 'left' || this.part === 'right')) { const s = this.slot(h, v1).clone(); this.slotOk = h.clear(v2.copy(h.pos).addScaledVector(up, 1), s.addScaledVector(up, 1), 1.2); } else this.slotOk = true;
    this.gather(h);
  }
  /** Everything ahead that would be better missed: x, z, how wide, how fast, whether it is a person, and how long. */
  private gather(h: Hunt) {
    const P = h.pile, b = this.car.body, o = this.obs, reach = 16 + Math.abs(this.v) * 1.1, mx = b.x + b.m[2]! * reach * 0.6, mz = b.z + b.m[8]! * reach * 0.6, mine = h.c.cars.at;
    let n = 0;
    const put = (x: number, z: number, r: number, vx: number, vz: number, who: number, long = r) => { if (n >= OBS || (x - mx) ** 2 + (z - mz) ** 2 > (reach + r) ** 2) return; const i = n++ * 7; o[i] = x; o[i + 6] = long; o[i + 1] = z; o[i + 2] = r; o[i + 3] = vx; o[i + 4] = vz; o[i + 5] = who; };
    // Alongside, a car is narrow. Across the road it is not.
    const wide = (fx: number, fz: number) => 1.1 + 1.5 * Math.abs(fx * b.m[8]! - fz * b.m[2]!);
    // What does not move goes down first: in a crowd the list is soon full, and a gate post gives way to nobody.
    this.solids.length = 0;
    if (h.c.cars.pile.patch.o.lengthSq() < 1e20) P.sim.near(b, reach, this.solids);
    for (const s of this.solids) if (!s.gone && s.r < 3.2 && s.snap > (this.doing === 'beat' ? 1 : 4) && s.y1 > b.y - 0.3 && s.y0 < b.y + 1) put(s.x, s.z, Math.max(0.3, s.r * 0.85), 0, 0, 0);
    for (const q of P.sim.bodies) { if (q === b || q === mine?.body || q.mass < 60 || Math.abs(q.y - b.y) > 2.6) continue; if (q.ref === 'train') { for (let i = Math.ceil(q.hz / 3), k = -i; k <= i; k++) put(q.x + q.m[2]! * q.hz * (k / i), q.z + q.m[8]! * q.hz * (k / i), q.hx + 0.4, q.vx, q.vz, 0, 2.4); continue; } const car = q.hz > 2 && q.hz < 3, r = car ? wide(q.m[2]!, q.m[8]!) : Math.min(2.1, q.r * 0.72); put(q.x, q.z, r, q.awake ? q.vx : 0, q.awake ? q.vz : 0, 0, car ? 2.6 : r); }
    if (h.as === 'foot') { const p = P.patch.to(h.pos, v1); if (Math.abs(p.y - b.y) < 3) put(p.x, p.z, 0.8, 0, 0, 1); }
    for (const f of h.c.people?.folk ?? []) { if (f.here < 0.5) continue; const p = P.patch.to(f.p, v1); if (Math.abs(p.y - b.y) < 3) put(p.x, p.z, 0.7, 0, 0, 1); }
    h.city.traffic?.each(P.patch.out(v1.set(mx, b.y, mz), v1).clone(), reach, h.time, 3, (q) => { if (q.size < 0.1) return; const p = P.patch.to(q.pos, v1); if (Math.abs(p.y - b.y) > 3) return; const x = p.x, z = p.z, f = P.patch.dir(q.fwd, v1); put(x, z, wide(f.x, f.z), f.x * q.speed, f.z * q.speed, 0, 2.6); });
    this.nObs = n; this.since = 0;
  }

  // ---- Where to be

  /** The place beside, behind or in front of the player that is this one's. */
  private slot(h: Hunt, out: V3): V3 {
    const u = up.copy(h.pos).normalize(), f = v2.copy(h.speed > 4 ? h.vel : h.c.cars.at?.fwd ?? h.vel); f.addScaledVector(u, -f.dot(u)); if (f.lengthSq() < 0.01) f.copy(this.car.fwd); f.normalize();
    const still = h.speed < 4, s = to.copy(f).cross(u), k = this.part;
    out.copy(h.pos);
    if (k === 'tail') return out.addScaledVector(f, still ? -6.2 : -7);
    if (k === 'front') return out.addScaledVector(f, still ? 6.6 : 11 + h.speed * 0.35);
    return out.addScaledVector(s, (k === 'left' ? -1 : 1) * (still ? 3.6 : 3)).addScaledVector(f, 1.2);
  }

  /** Another turn at the wheel. `arrest` asks for nobody to be rammed who has stopped. */
  drive(h: Hunt, arrest: boolean) {
    const { dt } = h, P = h.pile, c = this.car, b = c.body, m = b.m;
    this.age += dt; this.t += dt; this.asked -= dt; this.ram -= dt;
    this.door += clamp((this.open ? 1 : 0) - this.door, -dt * 2.4, dt * 3);
    this.since += dt; this.watch(h);
    c.on = 1; b.wake();
    let fx = m[2]!, fz = m[8]!; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    const was = b.vx * fx + b.vz * fz, lat = -b.vx * fz + b.vz * fx;
    this.v = was;
    this.stun = Math.max(0, this.stun - dt);
    const hold = 1 - 0.9 * saturate(this.stun / 0.4), floor = P.floor(b.x, b.y, b.z);
    let want = 0, tx = b.x + fx * 20, tz = b.z + fz * 20, up2 = 0, chase = false;
    if (this.exit.length && this.doing === 'hunt') {
      const g = P.patch.to(this.exit[0]!, v0), d = Math.hypot(g.x - b.x, g.z - b.z); chase = true; tx = g.x; tz = g.z;
      want = this.exit.length > 1 ? Math.min(11, braking(4, d - 2, 8)) : 13; if (d < 3.4) this.exit.shift();
      if (this.fails > 2 || this.t > 14) this.exit.length = 0;
    } else if (this.doing === 'hunt') {
      const g = P.patch.to(h.known, v0), gx = g.x, gz = g.z, d = Math.hypot(gx - b.x, gz - b.z), foot = h.as !== 'car';
      up2 = h.alt > 9 && h.age < 4 && d < 170 ? Math.min(HIGH[h.level]!, h.alt * 0.92) : 0;
      const sp0 = h.speed, fwdness = sp0 > 8 ? P.patch.dir(h.vel, v1) : null, ahead0 = fwdness ? ((b.x - gx) * fwdness.x + (b.z - gz) * fwdness.z) / sp0 : 0, vx0 = fwdness ? fwdness.x / sp0 : 0, vz0 = fwdness ? fwdness.z / sp0 : 0;
      if (this.sees && !foot && ahead0 > 20 && ahead0 < 125 && (fx * vx0 + fz * vz0 < 0.75 || ahead0 > 34)) {
        // In front already: turn about and let them come.
        chase = true; const off = (gx - b.x) * -vz0 + (gz - b.z) * vx0, k = clamp(off, -5, 5); tx = b.x + vx0 * 22 - vz0 * k; tz = b.z + vz0 * 22 + vx0 * k; want = fx * vx0 + fz * vz0 < 0.6 ? 9 : clamp(sp0 - (ahead0 - 30) * 0.45, 8, 60);
      } else if (this.sees && d < (foot ? this.togo < 12 ? 60 : 32 : 78) && !(this.lift < 6 && up2 > 14 && d < 30)) {
        chase = true;
        const vx = P.patch.dir(h.vel, v1).x, vz = v1.z, sp = Math.hypot(vx, vz);
        if (foot) {
          // Up to somebody, not over them.
          tx = gx; tz = gz; want = braking(0, d - 10.5, 11); if (d < 10) want = 0;
        } else {
          const s = P.patch.to(this.slot(h, v1), v1), sx = this.slotOk ? s.x : gx - vx * 0.25, sz = this.slotOk ? s.z : gz - vz * 0.25, ds = Math.hypot(sx - b.x, sz - b.z), still = sp < 4, along = ds > 0.5 ? (vx * (sx - b.x) + vz * (sz - b.z)) / ds : sp;
          if (this.ram < -(h.level > 3 ? 2.2 : 3.4) - (c.seed * 7 % 1.4) && d < 16 && !still && h.level > 1 && !arrest) this.ram = 1.1;
          const ramming = this.ram > 0 && h.level > 1;
          if (still || arrest) { tx = sx; tz = sz; want = Math.min(26, braking(0, ds - 1, 9)) * (ds < 1.6 ? 0 : 1); if (d < 5.4) want = Math.min(want, 3); }
          else if (this.part === 'front') {
            // Past them first, then across, and then on the brakes.
            const ahead = ((b.x - gx) * vx + (b.z - gz) * vz) / sp, off = ((b.x - gx) * -vz + (b.z - gz) * vx) / sp, side = off >= 0 ? 1 : -1;
            if (ahead < 9) { const w = ahead > -9 ? 4 * side : 0; tx = gx + (vx / sp) * (ahead + 24) - (vz / sp) * w; tz = gz + (vz / sp) * (ahead + 24) + (vx / sp) * w; want = sp + 15; }
            else { tx = gx + (vx / sp) * (ahead + 18); tz = gz + (vz / sp) * (ahead + 18); want = ahead > 30 ? sp * 0.62 : sp * 0.86; }
          } else if (ramming) { const lt = this.part === 'tail' ? 0.12 : 0.22; tx = gx + vx * lt; tz = gz + vz * lt; want = sp + 9; }
          else {
            // Heading for a point beyond the place, in step with it, or it would weave about like a dog.
            const k = clamp(ds, 0, 14) / 14; tx = sx + (vx / sp) * 13 * (1 - k * 0.6); tz = sz + (vz / sp) * 13 * (1 - k * 0.6);
            const lag = ((sx - b.x) * vx + (sz - b.z) * vz) / sp; want = Math.max(0, sp + clamp(lag * 0.9, -12, 14)); if (ds > 26) want = Math.max(want, along + braking(4, ds - 10, 7));
          }
        }
      } else {
        // Out of sight: by the streets, to wherever they were going when they were last seen.
        if (h.age < 1.5) this.roam = false;
        if (!this.roam) this.goal.copy(h.known).addScaledVector(h.heading, Math.min(h.age, 2.2) + (h.age < 6 ? clamp((d - 60) / 55, 0, 2.4) : 0)); // Not where they are. Where they will be by then.
      }
    }
    if (this.doing === 'halt' || this.doing === 'block') { want = 0; up2 = 0; }
    else if (!chase) {
      const r = this.path(h, b.x, b.z);
      if (!r) { want = 0; }
      else { tx = lead.x; tz = lead.z; want = this.doing === 'beat' ? 13.5 : TOP[clamp(h.level, 1, 5)]! + (h.level > 2 && h.pos.distanceTo(this.pos) > 130 ? 9 : 0); if (this.doing === 'home') want = 22; want = Math.min(want, braking(cornering(lead.turn, lead.tight) * (h.level < 3 ? 1.1 : 1.3), lead.left - (lead.turn > 0.2 ? lead.tight * 0.7 : 0), BRAKE * 0.55)); if (this.doing !== 'hunt' || h.age > 5) want = Math.min(want, braking(0, lead.all - 6, 8)); }
    } else want = Math.min(want, TOP[clamp(h.level, 1, 5)]! + (h.as === 'car' && h.speed > 40 ? 3 : 0));

    // Round whatever is in the way, if there is a way round.
    const base = Math.atan2(tx - b.x, tz - b.z), nose = Math.atan2(fx, fz);
    let aim = base, free = Infinity, slow = Infinity;
    const reach = 9 + Math.abs(was) * 1.1;
    if (want > 1) {
      let best = -Infinity;
      const few = this.doing === 'beat' ? 3 : LOOKS.length;
      for (let i = 0; i < few; i++) {
        const a = base + LOOKS[i]!, sx = Math.sin(a), sz = Math.cos(a);
        let near = reach, cap = Infinity, bad = 0;
        for (let k = 0; k < this.nObs; k++) {
          const o = k * 7, ox = this.obs[o]!, oz = this.obs[o + 1]!, r = this.obs[o + 2]!, vx = this.obs[o + 3]!, vz = this.obs[o + 4]!, one = this.obs[o + 5]!, lg = this.obs[o + 6]!;
          let x = ox + vx * this.since - b.x, z = oz + vz * this.since - b.z; const a0 = x * sx + z * sz; if (a0 < 0.5) continue;
          const go = vx * sx + vz * sz, t = Math.min(1.6, a0 / Math.max(8, was - go)); if (go > was + 3 && a0 > 7) continue;
          x += vx * t - go * t * sx; z += vz * t - go * t * sz;
          const al = x * sx + z * sz, la = Math.abs(x * sz - z * sx), wide = CAR.x + r + (one ? 0.35 : 0.2);
          // Somebody coming the other way is nearer than they look.
          const room = (al - lg - CAR.z) * (go < 0 && was > 1 ? was / (was - go) : 1);
          if (la > wide || room > near) continue;
          near = Math.max(0, room); cap = Math.min(cap, braking(Math.max(0, go), near - (one ? 2 : 1), one ? 13 : 17)); if (one) bad = 0.5 * (1 - near / reach);
        }
        const score = near / reach - bad - Math.abs(LOOKS[i]!) * 0.75;
        if (score > best) { best = score; aim = a; free = near; slow = cap; }
      }
      if (free < reach) want = Math.min(want, Math.max(slow, this.doing === 'beat' ? 0 : 1.5));
    }
    let off = aim - nose; off = Math.atan2(Math.sin(off), Math.cos(off));

    // Nose against something: back out of it the other way.
    if (this.back > 0) { this.back -= dt; want = -7; off = this.turnBack * 0.9; }
    else if (want > (this.doing === 'beat' ? 3 : 1) && Math.abs(was) < 1.3 && this.stun <= 0) { if ((this.stuck += dt) > (this.doing === 'beat' ? 7 : 1.3)) { this.stuck = 0; this.back = 1.0 + (c.seed * 9 % 0.5); this.turnBack = off > 0 ? 1 : -1; this.fails++; this.asked = 0; } }
    else { this.stuck = 0; if (was > 12) this.fails = Math.max(0, this.fails - dt * 0.3); }

    const pace = saturate(Math.abs(was) / 7), yaw = clamp(off * 3.4, -2.5, 2.5) * (0.12 + 0.88 * pace) * (this.doing === 'halt' || this.doing === 'block' ? 0 : 1);
    b.wy += (yaw - b.wy) * damp(14 * hold * hold, dt); b.wx = b.wz = 0;
    if (want > 6) want *= 1 - Math.min(0.62, Math.max(0, Math.abs(off) - 0.12) * 0.55);
    const quick = ACC * (1 - 0.55 * saturate(was / 58)), step = clamp(want - was, -(this.doing === 'beat' ? 9 : BRAKE) * dt, quick * dt) * hold, keep = Math.exp(-dt * 7.5 * hold), v = was + step;
    b.vx = fx * v - fz * lat * keep; b.vz = fz * v + fx * lat * keep;
    if (this.doing !== 'beat' && ((want < was - 6 && was > 12) || Math.abs(lat) > 5) && Math.hypot(b.x - P.patch.to(h.cam, v1).x, b.z - v1.z) < 70) P.screech(0.6);
    // Off the ground only after somebody who is, and never up through a train.
    this.lift += clamp(up2 - this.lift, -14 * dt, 13 * dt);
    const high = floor + CAR.mid + 0.08 + this.lift, dy = high - b.y;
    b.vy = clamp(dy * 7, this.lift > 1 ? -14 : -11, 16); if (dt > 0 && Math.abs(b.vy * dt) > Math.abs(dy)) b.vy = dy / dt;
    c.bank += (clamp(-off * 0.35 * pace, -0.16, 0.16) - c.bank) * damp(5, dt); c.nose += (clamp(-step / Math.max(dt, 1e-3) * 0.0035, -0.05, 0.08) - c.nose) * damp(6, dt);
  }

  /** Keeps to a way along the streets. False when there is nowhere to go. */
  private path(h: Hunt, x: number, z: number): boolean {
    const P = h.pile, w0 = this.way;
    if (this.asked <= 0 || !w0) {
      this.asked = this.doing === 'hunt' ? 0.9 + (this.car.seed * 3 % 0.4) : 5;
      const w = layWay(h.streets, h.L, this.pos, this.goal);
      if (w && w.at.length * 2 <= this.pts.length) { this.way = w; this.leg = 0; } else if (!w0) return false;
    }
    const w = this.way!, n = w.at.length, R = this.pos.length();
    for (let i = 0; i < n; i++) { const d = w.at[i]!, p = P.patch.to(v1.set(d[0], d[1], d[2]).multiplyScalar(R), v1); this.pts[i * 2] = p.x; this.pts[i * 2 + 1] = p.z; }
    follow(this.pts, n, w.half, w.rail, x, z, 7 + Math.abs(this.v) * 0.62, this.doing === 'beat' ? 1 : 0.4, this.leg, lead);
    this.leg = lead.leg; this.togo = lead.all;
    return true;
  }
}
