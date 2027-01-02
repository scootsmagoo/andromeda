import * as THREE from 'three';
import { clamp, damp, saturate, smoothstep } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { ShipClass } from './hulls';
import type { Contact, Ship, Traffic } from './traffic';

/**
 * Ships that have stopped, whether they were asked nicely or not: hove to, crippled, or held still while
 * somebody docks. None of these fly themselves; this looks after them until they are let go, taken or lost.
 */

/** Share of the hull left when the player's guns put the engines out. */
export const CRIPPLED = (c: ShipClass) => (c === 'capital' ? 0.25 : 0.3);
/** Seconds after that before it can be hurt again, so nobody loses a prize to the last shots of a burst. */
export const GRACE = 4;
/** Metres a second a ship comes out of a dock at, once it has got going. */
const HAUL = 95;
/** Seconds of tumbling. */
const TUMBLE = 5;

const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V(), up = V();
const q = new THREE.Quaternion(), m = new THREE.Matrix4();

export class Prizes {
  constructor(private tr: Traffic) {}

  /** Whether the player's guns stop this one short of destroying it. */
  static spared(s: Ship) { return s.cls !== 'interceptor' && s.faction !== -2 && s.here >= 1 && !s.adrift; }
  stopped(s: Ship) { return s.adrift || s.hove || s.held || !!s.tow; }
  /** In dock, or on its way into or out of one. */
  static docked(s: Ship) { return s.job === 'parked' || s.job === 'moored' || (s.job === 'arrive' && s.leg > 0) || (s.job === 'depart' && s.leg < 2); }

  /** Off the timetable, out of the formation, out of the fight. */
  private free(s: Ship) {
    if (!this.stopped(s)) s.home = s.body;
    if (Prizes.docked(s)) this.launch(s);
    const loose = !!s.rail || !!s.fight || s.job === 'form' || s.job === 'wing' || s.job === 'tail' || s.job === 'escort';
    if (loose) {
      this.tr.detach(s);
      // Once let go it carries on the way it was facing.
      s.job = 'leave'; s.home = null;
    }
    s.fight = null;
    s.hostile = false;
    if (s.here >= 1) { s.going = false; s.flash = 0; }
  }

  heave(s: Ship, on: boolean): boolean {
    if (!on) {
      if (s.hove) { s.hove = false; this.resume(s); }
      return true;
    }
    if (s.hove || s.adrift) return true;
    if (s.going && s.here < 1) return false;
    this.free(s);
    s.hove = true;
    return true;
  }
  hold(s: Ship, on: boolean): boolean {
    if (!on) {
      if (s.held) { s.held = false; this.resume(s); }
      return true;
    }
    if (s.held) return true;
    // Nobody can tie up to a ship that is still between two walls.
    if (s.snug || (s.going && s.here < 1)) return false;
    this.free(s);
    this.tr.frame(s);
    s.held = true;
    s.here = 1;
    s.v.set(0, 0, 0);
    s.spin.set(0, 0, 0);
    return true;
  }
  /** Out of its dock and into the open, where there is room to be rude to it. Backwards, if that is the way out. */
  launch(s: Ship) {
    const st = s.station, slot = s.slot;
    if (s.tow || !st) return;
    const l = st.toLocal(s.p, V()), pad = st.slots[slot]?.pos;
    this.tr.detach(s);
    s.job = 'leave'; s.home = null;
    // Up off the pad and along the hall, or straight away from the arm it was tied to.
    s.tow = pad ? [V().set(l.x, Math.max(l.y, pad.y + 14), l.z), V().set(pad.x, pad.y + 14, Math.max(l.z, pad.z) + 380)] : [l.clone().addScaledVector(l.clone().normalize(), 260 + s.radius * 2)];
  }
  /** One frame of being hauled out. */
  private haul(s: Ship, dt: number) {
    const st = s.station!, go = s.tow![0]!, l = st.toLocal(s.p, a), left = l.distanceTo(go), last = s.tow!.length === 1;
    const v = Math.min(s.v.length() + 34 * dt, HAUL, last ? 4 + left * 0.8 : 4 + left * 1.5), step = Math.min(left, v * dt);
    if (left > 1e-3) l.addScaledVector(b.copy(go).sub(l).divideScalar(left), step);
    b.copy(s.p);
    st.toWorld(l, s.p);
    if (dt > 0) s.v.copy(s.p).sub(b).divideScalar(dt);
    this.level(s, damp(0.8, dt));
    if (left - step > 0.5) return;
    s.tow!.shift();
    if (s.tow!.length) return;
    s.tow = null; s.station = null;
    s.v.multiplyScalar(0.3);
    if (this.stopped(s)) return;
    if (s.hostile) this.tr.war.enlist(s, 'player');
    else { s.age = 0; s.goal.copy(s.p).sub(st.pos).normalize(); }
  }
  private resume(s: Ship) {
    if (this.stopped(s)) return;
    if (s.job === 'leave') {
      s.age = 0;
      s.goal.set(0, 0, -1).applyQuaternion(s.own);
    } else this.tr.axes(s, s.home);
  }

  cripple(s: Ship) {
    const ord = this.tr.ordnance, r = s.radius;
    this.free(s);
    s.adrift = true; s.hove = false;
    s.out = 0; s.shield = 0;
    s.hull = Math.min(s.hull, s.hullMax * CRIPPLED(s.cls));
    // Bigger ships roll over with more dignity.
    s.spin.randomDirection().multiplyScalar(clamp(3.2 / Math.sqrt(r), 0.05, 0.7));
    this.tr.export(s);
    if (ord) {
      const e = s.shape.engines;
      for (let i = 0; i < Math.min(e.length, 3); i++) {
        const g = e[i]!;
        a.set(g[0], g[1], g[2]).applyQuaternion(s.at).add(s.pos);
        ord.later(i * 0.22, a, s.vel, (p, v) => ord.blast(p, v, clamp(g[3] * 1.8, 2, r * 0.12), 0.5));
      }
    }
    this.tr.brace(s);
    this.tr.onAdrift(s);
  }

  /** One frame of not going anywhere. */
  rest(s: Ship, dt: number) {
    const tr = this.tr;
    s.age += dt;
    if (s.tow) {
      if (s.adrift) s.out += dt;
      s.thrust += ((s.adrift ? 0 : 0.3) - s.thrust) * damp(1, dt);
      this.haul(s, dt);
    } else if (!s.held) {
      tr.frame(s);
      // From any speed at all, in a few seconds.
      const v = s.v.length(), k = v > 0.05 ? Math.max(0, v * Math.exp(-dt * (s.adrift ? 0.75 : 0.95)) - dt * (s.adrift ? 3 : 7)) / v : 0;
      s.v.multiplyScalar(k);
      s.p.addScaledVector(s.v, dt);
      s.thrust += ((s.adrift ? 0 : 0.02 + 0.35 * saturate(v / 120)) - s.thrust) * damp(s.adrift ? 0.9 : 1.4, dt);
      if (s.adrift) {
        s.out += dt;
        const w = s.spin.length() * Math.pow(saturate(1 - s.out / TUMBLE), 1.4) * dt;
        if (w > 1e-6) s.own.premultiply(q.setFromAxisAngle(a.copy(s.spin).normalize(), w));
      } else this.level(s, damp(0.5, dt));
      tr.solid(s);
    } else {
      s.thrust *= Math.exp(-dt * 1.5);
      s.out += dt;
      this.level(s, damp(1.8, dt));
    }
    tr.export(s);
    if (s.adrift && !s.hidden) this.leak(s, dt);
  }
  /** Wings level, nose on the horizon, still pointing much the way it was. */
  private level(s: Ship, k: number) {
    if (s.body) up.copy(s.p).normalize(); else if (s.station) up.set(0, 1, 0).applyQuaternion(s.station.quat); else up.set(0, 1, 0);
    a.set(0, 0, -1).applyQuaternion(s.own);
    a.addScaledVector(up, -a.dot(up));
    if (a.lengthSq() < 0.01) { a.set(0, 1, 0).applyQuaternion(s.own); a.addScaledVector(up, -a.dot(up)); }
    a.normalize().negate();
    b.copy(up).cross(a).normalize();
    q.setFromRotationMatrix(m.makeBasis(b, up, a));
    if (s.own.angleTo(q) < 2e-4) s.own.copy(q); else s.own.slerp(q, k);
  }

  /** Smoke out of the holes and the odd fall of sparks, for whoever is close enough to see. */
  private leak(s: Ship, dt: number) {
    const ord = this.tr.ordnance, r = s.radius;
    if (!ord || s.pos.distanceTo(this.tr.player.pos) > 2500 + r * 12) return;
    const calm = smoothstep(3, 22, s.out), smoke = (7 - 5 * calm) * dt, spit = (3.2 - 2.6 * calm) * dt;
    if (Math.random() < smoke) {
      this.wound(s, Math.floor(Math.random() * 3));
      ord.puff(a, s.vel, c.randomDirection().multiplyScalar(0.03 * r).addScaledVector(b, 0.09 * r), 0.12 + 0.5 * (1 - calm) * Math.random(), r * 0.02 + 0.3, r * 0.1 + 1.5, 2.4 + Math.sqrt(r) * 0.12, 0.55 - 0.25 * calm);
    }
    if (Math.random() < spit) {
      this.wound(s, Math.floor(Math.random() * 5));
      ord.hullHit(a, c.copy(s.vel).addScaledVector(b, 3), clamp(Math.sqrt(r) * 0.16, 0.5, 2.6) * (1 - 0.4 * calm));
    }
  }
  /** A fixed handful of places on the skin where it is broken: into `a`, with the way out in `b`. */
  private wound(s: Ship, i: number) {
    const z = s.shape.slabs, n = z.length / 6, h = hash32(s.seed, i);
    let k = Math.floor(((h % 997) / 997) * n);
    for (let j = 0; j < n && z[k * 6]! > z[k * 6 + 1]!; j++) k = (k + 1) % n;
    const o = k * 6, side = h & 1024 ? 1 : -1, t = ((h >>> 12) % 89) / 89, x = (z[o]! + z[o + 1]!) / 2, y = (z[o + 2]! + z[o + 3]!) / 2, w = (z[o + 1]! - z[o]!) / 2, l = (z[o + 3]! - z[o + 2]!) / 2, th = side * (0.25 + 1.1 * t);
    b.set(Math.sin(th), Math.cos(th), 0);
    a.set(x + b.x * w * 0.55, y + b.y * l * 0.7, (z[o + 4]! + z[o + 5]!) / 2).applyQuaternion(s.at).add(s.pos);
    b.applyQuaternion(s.at);
  }

  /** Lights of a dead ship: a few bad seconds, then the emergency ones, which are not good either. */
  flicker(s: Ship, time: number): number {
    const t = time + (s.seed % 61), stutter = Math.sin(t * 31) + Math.sin(t * 47.3) + Math.sin(t * 11.7);
    if (s.out < 6) return stutter > s.out * 0.42 - 0.9 ? 1 - s.out * 0.09 : 0.05;
    return 0.1 + (Math.sin(t * 0.9) + Math.sin(t * 1.7) > 1.3 && stutter > 0 ? 0.35 : 0);
  }
}

// ------------------------------------------------------------ who and what is aboard

type Aboard = Pick<Ship, 'cls' | 'seed' | 'faction' | 'cargo' | 'variant'>;
const CREW: Record<ShipClass, readonly [number, number]> = { shuttle: [1, 3], courier: [2, 4], interceptor: [1, 1], gunship: [5, 8], freighter: [4, 7], hauler: [6, 10], barge: [3, 6], capital: [28, 44] };
export function crewOf(s: Contact | Aboard): number { return new Rng(hash32((s as Ship).seed, 0xc3e7)).int(...CREW[s.cls]); }

/** What the traders call things, against what the market does. */
export const LABELS: Record<string, string> = {
  'machine parts': 'parts', grain: 'grain', textiles: 'tea', electronics: 'optics', medicine: 'meds', furniture: 'parts', 'tinned food': 'grain', tools: 'parts', 'spare rotors': 'parts', paper: 'charts',
  'iron ore': 'ore', 'copper ore': 'ore', 'raw ice': 'ice', silicates: 'ore', 'nickel ore': 'ore', gravel: 'ore',
  water: 'ice', 'helium-3': 'he3', deuterium: 'he3', 'liquid oxygen': 'he3', coolant: 'ice', 'cooking oil': 'grain',
  'lamp oil': 'he3', 'spiced tea': 'tea', clockwork: 'parts', 'star charts': 'charts', optics: 'optics', 'medical kits': 'meds', 'precision parts': 'optics', 'filing cabinets': 'parts',
  'scrap hull plate': 'scrap', 'refurbished engines': 'parts', salvage: 'scrap', 'mixed doors': 'scrap', 'memory glass': 'glass', resonators: 'glass', 'data cores': 'glass', 'tuning forks': 'glass',
  'portraits of the Paramount': 'charts', rulers: 'optics', flagpoles: 'parts', boots: 'tea',
  seedlings: 'fruit', 'live timber': 'grain', fruit: 'fruit', honey: 'fruit',
};
/** Tons in the main hold of the ones that carry for a living. */
const LOAD: Partial<Record<ShipClass, readonly [number, number]>> = { freighter: [38, 95], hauler: [80, 190], barge: [90, 180] };
/** Lockers and side pockets of everyone else: how many kinds, and how much of each. */
const POCKETS: Record<ShipClass, readonly [kinds: number, lo: number, hi: number]> = { shuttle: [1, 1, 3], courier: [2, 2, 6], interceptor: [1, 1, 2], gunship: [2, 2, 5], freighter: [1, 2, 6], hauler: [1, 3, 8], barge: [0, 0, 0], capital: [4, 6, 18] };
const FINE = ['meds', 'charts', 'tea', 'optics', 'fruit', 'parts', 'grain', 'glass'], SHADY = ['scrap', 'relics', 'cores', 'spores', 'tea', 'meds', 'parts', 'glass'];
export function manifest(s: Contact | Aboard): { good: string; n: number }[] {
  const rng = new Rng(hash32((s as Ship).seed, 0x3a21)), load = LOAD[s.cls], out: { good: string; n: number }[] = [], [kinds, lo, hi] = POCKETS[s.cls];
  const add = (good: string, n: number) => { const o = out.find((q) => q.good === good); if (o) o.n += n; else out.push({ good, n }); };
  if (load && s.cargo) {
    const good = LABELS[s.cargo] ?? 'parts';
    // The dearer it is, the less of it fits under one insurance policy.
    add(good, Math.round(rng.int(...load) * (good === 'glass' ? 0.3 : good === 'optics' || good === 'meds' || good === 'charts' ? 0.5 : 1)));
  }
  for (let i = 0; i < kinds; i++) add(rng.pick(s.faction === 100 ? SHADY : FINE), rng.int(lo, hi));
  return out;
}
