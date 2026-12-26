import * as THREE from 'three';
import { clamp, damp, saturate, smoothstep } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { FACTIONS, type Faction } from '../universe/civ';
import { properName } from '../universe/names';
import { buildHull, type Hull, type ShipClass } from './hulls';
import type { PlanetBody } from './planet';
import type { Station } from './station';
import { Floating, Glints, hullMaterial, hullUniforms, livery, planetshine, type HullUniforms } from './stationkit';
import type { World } from './world';

/**
 * Everybody else out there. A few dozen ships at most, kept within sight of the player: liners and
 * freighters on their lanes, small craft in and out of station halls, patrols, the odd companion.
 */
export interface Contact { id: string; name: string; kind: string; faction: number; pos: THREE.Vector3; vel: THREE.Vector3; radius: number }

type Job = 'lane' | 'arrive' | 'depart' | 'parked' | 'patrol' | 'wing' | 'climb' | 'circle' | 'escort' | 'leave' | 'moored';
interface Ship extends Contact {
  cls: ShipClass;
  variant: number;
  seed: number;
  hull: Hull;
  quat: THREE.Quaternion;
  job: Job;
  /** Moves with this planet's ground, so `p` and `v` are in its axes. */
  body: PlanetBody | null;
  /** Position and velocity in the ship's own frame. */
  p: THREE.Vector3;
  v: THREE.Vector3;
  age: number;
  /** When to think again. */
  next: number;
  station: Station | null;
  slot: number;
  leader: Ship | null;
  goal: THREE.Vector3;
  leg: number;
  top: number;
  accel: number;
  thrust: number;
  /** Warp: 1 fully here, 0 gone. */
  here: number;
  going: boolean;
  flash: number;
  hail: number;
  ground: number;
  offset: THREE.Vector3;
  inst: number;
}
interface Fleet { mesh: THREE.InstancedMesh; low: THREE.InstancedMesh; inst: THREE.InstancedBufferAttribute; instLow: THREE.InstancedBufferAttribute; n: number; nLow: number; hull: Hull; hot: readonly [number, number, number] }
interface Spark { p: THREE.Vector3; d: THREE.Vector3; t: number; size: number }

const CAP = 24, MAX = 46, RANGE = 70e3;
const TOP: Record<ShipClass, number> = { shuttle: 210, courier: 260, freighter: 130, capital: 70 };
const ACC: Record<ShipClass, number> = { shuttle: 34, courier: 30, freighter: 7, capital: 2.5 };
const TURN: Record<ShipClass, number> = { shuttle: 1.5, courier: 1.1, freighter: 0.35, capital: 0.12 };
const NOUN: Record<ShipClass, string[]> = { shuttle: ['shuttle', 'runabout', 'tender'], courier: ['courier', 'packet', 'clipper'], freighter: ['freighter', 'hauler', 'tanker'], capital: ['liner', 'colony hauler', 'flagship'] };
const WORDS = ['Patient', 'Second', 'Honest', 'Long', 'Quiet', 'Borrowed', 'Kindly', 'Small', 'Late', 'Bright', 'Wandering', 'Unlikely', 'Gentle', 'Last'], THINGS = ['Lantern', 'Errand', 'Harvest', 'Argument', 'Tide', 'Promise', 'Sparrow', 'Answer', 'Kettle', 'Horizon', 'Letter', 'Margin', 'Orchard', 'Echo'];

const HOT = { brass: [1, 0.6, 0.3], clean: [0.42, 0.68, 1], patched: [1, 0.55, 0.26], crystal: [0.72, 0.5, 1], organic: [0.55, 1, 0.62] } as const;

const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V(), f = V(), up = V(), want = V();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), scale = V(), tz = V(), tx = V(), ty = V();

export class Traffic {
  readonly contacts: Contact[] = [];
  private ships: Ship[] = [];
  private fleets = new Map<string, Fleet>();
  private skins = new Map<number, { mat: THREE.MeshStandardMaterial; u: HullUniforms }>();
  private group: Floating;
  private fx: Glints;
  private fxGroup: Floating;
  /** Shapes to make before anyone appears, a few milliseconds at a time. */
  private stock: [ShipClass, number, number][] = [];
  private sparks: Spark[] = [];
  private time = { value: 0 };
  private rng: Rng;
  private serial = 0;
  private wait = 0;
  private company = 25;
  private settled = false;
  private shine = new THREE.Color(0, 0, 0);
  private shineDir = V();
  private home: Faction | null;
  private busy: number;
  private lonely: boolean;
  private last = V();
  private groundTurn = 0;

  constructor(private world: World, private stations: Station[]) {
    const civ = world.sys.civ;
    this.rng = new Rng(hash32(world.sys.star.seed, 0x7aff1c));
    this.home = civ.faction;
    this.busy = civ.traffic;
    // Empty space stays empty, but for one prospector in some of it.
    this.lonely = !civ.faction && this.rng.chance(0.3);
    this.fx = new Glints(900, world.pipe.depthUniforms, this.time);
    this.group = new Floating(world, this.last);
    this.fxGroup = new Floating(world, this.last);
    this.fxGroup.add(this.fx.mesh);
    world.scene.add(this.group);
    world.fx.add(this.fxGroup);
    if (this.home) for (const v of [0, 1]) for (const c of ['freighter', 'shuttle', 'courier'] as const) this.stock.push([c, this.home.id, v]);
    if (civ.capital || civ.strength > 0.6) this.stock.push(['capital', this.home!.id, 0]);
  }

  // ------------------------------------------------------------ making ships

  private skin(fac: number) {
    let s = this.skins.get(fac);
    if (!s) {
      const u = hullUniforms(this.world.tex.detail, livery(FACTIONS[fac] ?? null), null);
      u.uTime = this.time;
      (u.uShineE as { value: THREE.Color }).value = this.shine;
      s = { u, mat: hullMaterial(this.world.lit, u, 'ship') };
      this.skins.set(fac, s);
    }
    return s;
  }
  private fleet(cls: ShipClass, fac: number, variant: number): Fleet {
    const key = `${cls}/${fac}/${variant}`;
    let q = this.fleets.get(key);
    if (q) return q;
    const s = this.skin(fac), hull = buildHull(cls, fac, variant);
    const make = (h: Hull) => {
      const g = h.geo.build(), inst = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage), mesh = new THREE.InstancedMesh(g, s.mat, CAP);
      g.setAttribute('aInst', inst);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.onBeforeRender = (_r, _s, cam) => { (s.u.uShineV!.value as THREE.Vector3).copy(this.shineDir).transformDirection(cam.matrixWorldInverse); };
      this.group.add(mesh);
      return { mesh, inst };
    };
    const hi = make(hull), lo = make(buildHull(cls, fac, variant, false));
    q = { mesh: hi.mesh, inst: hi.inst, low: lo.mesh, instLow: lo.inst, n: 0, nLow: 0, hull, hot: HOT[(FACTIONS[fac]?.style ?? 'patched')] };
    this.fleets.set(key, q);
    return q;
  }
  private flag(): number {
    const r = this.world.sys.civ.rival;
    if (!this.home) return -1;
    return r && this.rng.chance(0.16) ? r.id : this.rng.chance(0.07) ? -1 : this.home.id;
  }
  private spawn(cls: ShipClass, job: Job, p: THREE.Vector3, body: PlanetBody | null = null, fac = this.flag()): Ship | null {
    if (this.ships.length >= MAX) return null;
    const rng = this.rng, variant = cls === 'capital' ? 0 : rng.int(0, 1), fl = this.fleet(cls, fac, variant), seed = rng.seed(), nr = new Rng(seed);
    const s: Ship = {
      id: `t${++this.serial}`, name: nr.chance(0.7) ? `${nr.pick(WORDS)} ${nr.pick(THINGS)}` : `${properName(nr)} ${nr.int(2, 99)}`, kind: `${FACTIONS[fac]?.short ?? 'Independent'} ${nr.pick(NOUN[cls])}`,
      faction: fac, pos: V(), vel: V(), radius: fl.hull.radius, cls, variant, seed, hull: fl.hull, quat: new THREE.Quaternion(), job, body, p: p.clone(), v: V(), age: 0, next: 0, station: null, slot: -1, leader: null, goal: V(), leg: 0,
      top: TOP[cls] * rng.range(0.85, 1.2), accel: ACC[cls], thrust: 0.4, here: 1, going: false, flash: 0, hail: 0, ground: 0, offset: V(), inst: 0,
    };
    this.ships.push(s);
    this.contacts.push(s);
    this.export(s);
    return s;
  }
  private remove(s: Ship) {
    const i = this.ships.indexOf(s);
    if (i >= 0) this.ships.splice(i, 1);
    const j = this.contacts.indexOf(s);
    if (j >= 0) this.contacts.splice(j, 1);
    for (const o of this.ships) if (o.leader === s) { o.leader = null; o.job = 'leave'; o.next = 0; }
  }
  /** Drops out of warp: a flash, a streak, and a lot of speed to lose. */
  private warpIn(s: Ship, dir: THREE.Vector3) {
    s.here = 0;
    s.v.copy(dir).multiplyScalar(s.top * 1.5);
    this.face(s, dir, 1);
    this.spark(s, dir);
  }
  private spark(s: Ship, dir: THREE.Vector3) {
    this.export(s);
    this.sparks.push({ p: s.pos.clone(), d: dir.clone(), t: 0, size: clamp(s.radius * 7, 90, 2600) });
  }

  private randomDir(out: THREE.Vector3, flat = 0.35) {
    const h = this.rng.range(0, 6.2832), y = this.rng.range(-flat, flat), r = Math.sqrt(1 - y * y);
    return out.set(Math.cos(h) * r, y, Math.sin(h) * r);
  }

  // ------------------------------------------------------------ who is about

  /** Fills an empty scene at once, then keeps it topped up at an easy pace. */
  private populate(player: THREE.Vector3, vel: THREE.Vector3, fresh: boolean) {
    const rng = this.rng, w = this.world;
    const count = (j: Job) => this.ships.reduce((n, s) => n + (s.job === j ? 1 : 0), 0);
    if (!this.home) {
      if (this.lonely && !this.ships.length && vel.length() < 4000 && rng.chance(0.05)) {
        this.randomDir(a);
        const s = this.spawn(rng.chance(0.6) ? 'courier' : 'freighter', 'lane', b.copy(player).addScaledVector(a, rng.range(2500, 6000)), null, -1);
        if (s) { s.goal.copy(player).addScaledVector(this.randomDir(a), 40e3); this.warpIn(s, a.copy(s.goal).sub(s.p).normalize()); }
      }
      return;
    }
    let st: Station | null = null, sd = 45e3;
    for (const q of this.stations) { const d = q.pos.distanceTo(player); if (d < sd) { sd = d; st = q; } }
    const near = w.nearest, alt = player.distanceTo(near.pos) - near.def.radius;
    if (st) {
      const k = this.busy;
      // Two lanes: one down to the planet, one out to where ships may warp.
      const lanes = Math.round(3 + k * 7);
      for (let i = count('lane'); i < lanes; i++) { this.lane(st, fresh); if (!fresh) break; }
      if (count('patrol') < (k > 0.55 ? 2 : 1)) this.patrol(st, fresh);
      if (st.ready || sd > 14e3) {
        const small = count('arrive') + count('depart') + count('parked');
        if (small < 2 + k * 3) {
          const free = st.slots.findIndex((_, i) => !this.ships.some((s) => s.station === st && s.slot === i));
          if (free >= 0) this.visitor(st, free, fresh);
        }
      }
      const big = this.world.sys.civ.capital || this.world.sys.civ.strength > 0.6;
      if (big && !this.ships.some((s) => s.cls === 'capital')) this.giant(st);
      if (st.berths.length && !this.ships.some((s) => s.job === 'moored')) st.berths.forEach((q) => {
        const s = this.spawn('freighter', 'moored', st!.toWorld(q.pos, a), null, this.home!.id);
        if (s) { s.quat.copy(st!.quat).multiply(q2.setFromUnitVectors(a.set(0, 0, -1), q.dir)); s.station = st; s.thrust = 0; }
      });
    } else if (alt < 45e3 && near.terrain) {
      if (alt < 16e3) this.town(near, player, fresh);
    } else if (vel.length() < 9000 && alt < near.def.radius * 2.5 && count('lane') < 1 + this.busy * 3 && rng.chance(fresh ? 0.8 : 0.25)) {
      // Open space near a settled world: something passes now and then.
      this.randomDir(a);
      const s = this.spawn(rng.weighted([['freighter', 4], ['courier', 3], ['capital', this.busy > 0.6 ? 0.8 : 0.1]] as const), 'lane', b.copy(player).addScaledVector(a, rng.range(3000, 11000)));
      if (s) { s.goal.copy(near.pos).sub(player).normalize().multiplyScalar(rng.chance(0.5) ? 60e3 : -60e3).add(player).addScaledVector(this.randomDir(a), 22e3); this.warpIn(s, a.copy(s.goal).sub(s.p).normalize()); }
    }
  }

  /** The line ships follow between a station and somewhere: 0 to the planet, 1 to open space. */
  private lanePoint(st: Station, which: number, t: number, side: number, out: THREE.Vector3) {
    const r = st.radius;
    out.set((which ? -r * 1.25 - 500 - t * 6000 : r * 1.1 + 400 + t * 26e3) * st.side, (which ? 420 : -380) + side * 170 + t * 900, (which ? -1 : 1) * (r * 0.9 + 300) + side * 240 + t * (which ? -24e3 : 5000));
    return st.toWorld(out, out);
  }
  private lane(st: Station, fresh: boolean) {
    const rng = this.rng, which = rng.int(0, 1), out = rng.chance(0.5), side = out ? 1 : -1;
    const s = this.spawn(rng.weighted([['freighter', 6], ['courier', 3], ['shuttle', 1.5]] as const), 'lane', a.set(0, 0, 0));
    if (!s) return;
    const t = fresh ? rng.range(0.02, 0.6) : out ? 0 : rng.range(0.45, 0.75), end = out ? 1 : 0;
    this.lanePoint(st, which, t, side, s.p);
    this.lanePoint(st, which, end, side, s.goal);
    s.p.addScaledVector(this.randomDir(b), s.cls === 'freighter' ? 60 : 140);
    // Nobody appears inside, or on the heels of, somebody else.
    for (let i = 0; i < 6 && this.crowded(s); i++) { s.p.addScaledVector(b.copy(s.goal).sub(s.p).normalize(), 700).addScaledVector(this.randomDir(b), 90); }
    if (this.crowded(s)) { this.remove(s); return; }
    s.station = st;
    b.copy(s.goal).sub(s.p).normalize();
    if (fresh) { s.v.copy(b).multiplyScalar(s.top); this.face(s, b, 1); } else this.warpIn(s, b);
  }
  private crowded(s: Ship) {
    for (const o of this.ships) if (o !== s && !o.body && o.p.distanceTo(s.p) < (o.radius + s.radius) * 1.3 + 120) return true;
    return false;
  }
  private patrol(st: Station, fresh: boolean) {
    const rng = this.rng, h = rng.range(0, 6.28), p = st.toWorld(a.set(Math.cos(h) * 3200, rng.range(-600, 900), Math.sin(h) * 3200), a);
    const lead = this.spawn(rng.chance(0.5) ? 'courier' : 'shuttle', 'patrol', p, null, this.home!.id);
    if (!lead) return;
    lead.station = st;
    lead.leg = h;
    lead.offset.set(rng.range(2400, 5200), rng.range(-700, 1100), rng.chance(0.5) ? 1 : -1);
    lead.next = rng.range(120, 300);
    f.copy(st.pos).sub(lead.p).normalize().cross(b.set(0, 1, 0)).normalize();
    if (fresh) { lead.v.copy(f).multiplyScalar(lead.top); this.face(lead, f, 1); } else this.warpIn(lead, f);
    for (let i = 0, n = rng.int(1, 2); i < n; i++) {
      const w = this.spawn('shuttle', 'wing', b.copy(lead.p).addScaledVector(f, -60 - i * 20), null, this.home!.id);
      if (!w) return;
      w.leader = lead;
      w.offset.set((i ? -1 : 1) * 46, 8, 52);
      w.v.copy(lead.v);
      w.quat.copy(lead.quat);
      if (!fresh) { w.here = 0; this.spark(w, f); }
    }
  }
  private visitor(st: Station, slot: number, fresh: boolean) {
    const rng = this.rng;
    if (fresh || rng.chance(0.25)) {
      const s = this.spawn('shuttle', 'parked', st.toWorld(a.copy(st.slots[slot]!.pos), a), null, this.flag());
      if (!s) return;
      s.station = st; s.slot = slot; s.next = rng.range(12, 80); s.thrust = 0;
      s.quat.copy(st.quat);
      return;
    }
    const s = this.spawn('shuttle', 'arrive', st.toWorld(a.copy(st.approach).addScaledVector(this.randomDir(b, 0.3), 900).add(b.set(rng.range(-3500, 3500), rng.range(-800, 1400), rng.range(3500, 7500))), a));
    if (!s) return;
    s.station = st; s.slot = slot;
    this.warpIn(s, b.copy(st.toWorld(c.copy(st.approach), c)).sub(s.p).normalize());
  }
  private giant(st: Station) {
    const rng = this.rng, z = rng.chance(0.5) ? 1 : -1, s = this.spawn('capital', 'lane', st.toWorld(a.set(-3600 - rng.next() * 2400, rng.range(-400, 1500), -z * rng.range(4000, 9000)), a), null, this.home!.id);
    if (!s) return;
    st.toWorld(s.goal.set(-4200 - rng.next() * 2500, rng.range(-200, 1200), z * 30e3), s.goal);
    b.copy(s.goal).sub(s.p).normalize();
    s.v.copy(b).multiplyScalar(s.top);
    this.face(s, b, 1);
    s.station = st;
  }
  /** Over a city: couriers climbing to orbit and coming home, runabouts circling the roofs. */
  private town(body: PlanetBody, player: THREE.Vector3, fresh: boolean) {
    const t = body.terrain!, rng = this.rng, me = body.toLocal(player, a).clone(), R = body.def.radius, dir = me.clone().normalize();
    let best: { x: number; y: number; z: number; h: number; radius: number } | null = null, bd = 42e3;
    if (t.cityWorld) {
      // The whole ground is city: anywhere ahead will do.
      const e = this.randomDir(b, 1).addScaledVector(dir, -b.dot(dir)).normalize().multiplyScalar(rng.range(1500, 9000) / R).add(dir).normalize();
      best = { x: e.x, y: e.y, z: e.z, h: t.height(e.x, e.y, e.z), radius: 4000 };
    } else for (const q of t.cities) { const d = Math.acos(clamp(q.x * dir.x + q.y * dir.y + q.z * dir.z, -1, 1)) * R; if (d < bd) { bd = d; best = q; } }
    if (!best) return;
    let climbs = 0, rounds = 0;
    for (const s of this.ships) if (s.body === body) { if (s.job === 'climb') climbs++; if (s.job === 'circle') rounds++; }
    const u = b.set(best.x, best.y, best.z).clone(), e = V().set(0, 1, 0).cross(u);
    if (e.lengthSq() < 0.01) e.set(1, 0, 0).cross(u);
    e.normalize().applyAxisAngle(u, rng.range(0, 6.28));
    const nCl = 2 + Math.round(this.busy * 3), nRo = 3 + Math.round(this.busy * 5);
    if (climbs < nCl && (fresh || rng.chance(0.35))) {
      const down = rng.chance(0.4), base = R + best.h, h0 = down ? 13e3 : fresh ? rng.range(500, 7000) : 420, out = down ? 15e3 : fresh ? h0 * 1.1 : 300;
      const p = u.clone().multiplyScalar(base + h0).addScaledVector(e, out), s = this.spawn(rng.chance(0.75) ? 'courier' : 'shuttle', 'climb', p, body);
      if (s) {
        s.leg = down ? -1 : 1;
        s.goal.copy(u).multiplyScalar(base + (down ? 380 : 22e3)).addScaledVector(e, down ? 0 : 24e3);
        s.v.copy(s.goal).sub(s.p).normalize();
        this.face(s, s.v, 1);
        s.v.multiplyScalar(s.top * (down ? 1.2 : fresh ? 1 : 0.4));
        if (down) { s.here = 0; this.export(s); this.sparks.push({ p: s.pos.clone(), d: a.copy(s.v).normalize().applyQuaternion(body.quat).clone(), t: 0, size: 300 }); }
      }
    }
    for (let i = rounds; i < nRo; i++) {
      const h = rng.range(0, 6.28), r = Math.min(best.radius, 5000) * rng.range(0.35, 1.25), v = u.clone().cross(e), y = rng.range(620, 1700);
      const s = this.spawn('shuttle', 'circle', u.clone().multiplyScalar(R + best.h + y).addScaledVector(e, Math.cos(h) * r).addScaledVector(v, Math.sin(h) * r), body);
      if (!s) break;
      s.goal.copy(u).multiplyScalar(R + best.h);
      s.offset.set(r, y, rng.chance(0.5) ? 1 : -1);
      s.next = rng.range(60, 200);
      s.top *= 0.45;
      f.copy(s.p).normalize();
      c.copy(s.p).sub(s.goal).addScaledVector(u, -y).normalize().cross(u).multiplyScalar(-s.offset.z);
      s.v.copy(c).multiplyScalar(s.top);
      this.face(s, c, 1);
      if (!fresh) break;
    }
  }
  /** Someone curious falls in beside the player. */
  private visit(player: THREE.Vector3, vel: THREE.Vector3) {
    const sp = vel.length(), near = this.world.nearest, low = player.distanceTo(near.pos) < near.def.radius * 1.7, rng = this.rng;
    if (sp < 40 || sp > 1500) return;
    f.copy(vel).divideScalar(sp);
    const hand = rng.chance(0.5) ? 1 : -1;
    if (low) b.copy(player).sub(near.pos).normalize(); else b.set(0, 1, 0);
    const side = c.copy(f).cross(b).normalize().multiplyScalar(hand);
    a.copy(player).addScaledVector(f, -700).addScaledVector(side, 420).addScaledVector(b, 160);
    const body = low ? near : null, p = body ? body.toLocal(a, V()) : a.clone();
    const s = this.spawn(rng.chance(0.6) ? 'shuttle' : 'courier', 'escort', p, body);
    if (!s) return;
    s.offset.set(hand * rng.range(75, 150), rng.range(-14, 26), rng.range(-90, -20));
    s.next = rng.range(28, 55);
    s.v.copy(vel);
    if (body) s.v.applyQuaternion(q1.copy(body.quat).invert());
    this.face(s, b.copy(s.v).normalize(), 1);
    s.here = 0;
    this.spark(s, f);
  }

  // ------------------------------------------------------------ flying

  /** Turns the nose toward a direction, leaning into the change. */
  private face(s: Ship, dir: THREE.Vector3, k: number, bank = 0) {
    if (s.body) up.copy(s.p).normalize(); else if (s.station) up.set(0, 1, 0).applyQuaternion(s.station.quat); else up.set(0, 1, 0);
    tz.copy(dir).negate();
    tx.copy(up).cross(tz);
    if (tx.lengthSq() < 1e-4) tx.set(1, 0, 0).applyQuaternion(s.quat);
    tx.normalize();
    q1.setFromRotationMatrix(m4.makeBasis(tx, ty.copy(tz).cross(tx), tz));
    if (bank) q1.multiply(q2.setFromAxisAngle(tz.set(0, 0, 1), bank));
    s.quat.slerp(q1, k);
  }
  /** Works up to a wanted velocity, with the nose first and the engines after. */
  private steer(s: Ship, dt: number, w: THREE.Vector3, level = false) {
    const sp = s.v.length(), ws = w.length();
    c.copy(w).sub(s.v);
    const need = c.length(), step = Math.min(need, s.accel * (need > 60 ? 1.6 : 1) * dt);
    if (need > 1e-4) s.v.addScaledVector(c, step / need);
    s.thrust += (saturate(0.25 + 0.55 * (ws / s.top) + (ws > sp + 5 ? 0.45 : 0)) - s.thrust) * damp(1.6, dt);
    if (ws > 1.5) {
      // Sideways pull in the ship's own axes sets the lean.
      const pull = c.applyQuaternion(q2.copy(s.quat).invert()).x;
      f.copy(sp > 6 ? s.v : w).normalize().lerp(want.copy(w).normalize(), 0.35).normalize();
      this.face(s, f, damp(TURN[s.cls], dt), level ? 0 : clamp(-pull * (s.cls === 'freighter' || s.cls === 'capital' ? 0.004 : 0.02), -0.9, 0.9));
    }
    s.p.addScaledVector(s.v, dt);
  }
  /** Bends a wanted course around the player, stations and each other. */
  private mind(s: Ship, w: THREE.Vector3, player: THREE.Vector3) {
    // Give way to anything bigger, or as big and met first.
    if (s.job !== 'wing' && s.job !== 'escort' && s.slot < 0) for (const o of this.ships) {
      if (o === s || o.body !== s.body || o.leader === s || o.slot >= 0 || o.radius < s.radius * 0.8) continue;
      const room = (s.radius + o.radius) * 1.25 + 130, d = s.p.distanceTo(o.p);
      if (d >= room || d < 0.1) continue;
      // Sideways of its own course, so that ships pass and do not stall.
      c.copy(s.p).sub(o.p); f.copy(s.v).normalize();
      c.addScaledVector(f, -0.8 * c.dot(f));
      if (c.lengthSq() < 1) c.set(0, 1, 0);
      w.addScaledVector(c.normalize(), s.top * 1.6 * (1 - d / room));
    }
    if (!s.body) {
      if (s.job !== 'escort') {
        c.copy(s.p).sub(player);
        const d = c.length(), keep = s.radius + 60 + s.v.length() * 0.6;
        if (d < keep && d > 0.1) w.addScaledVector(c, ((1 - d / keep) * s.top) / d);
      }
      for (const st of this.stations) {
        const far = s.p.distanceTo(st.pos);
        if (far > st.radius * 3 + s.radius || s.job === 'arrive' || s.job === 'depart') continue;
        const l = st.toLocal(s.p, a), gap = st.clearance(l) - s.radius, room = 260 + s.radius;
        if (gap < room) { c.copy(s.p).sub(st.pos).normalize(); w.addScaledVector(c, s.top * 1.4 * (1 - gap / room)); }
      }
    } else {
      const over = s.p.length() - s.body.def.radius - s.ground, floor = s.job === 'climb' ? 260 : 420;
      if (over < floor) w.addScaledVector(b.copy(s.p).normalize(), (1 - over / floor) * 90);
    }
  }

  private think(s: Ship, dt: number, player: THREE.Vector3, vel: THREE.Vector3) {
    s.age += dt;
    const st = s.station;
    switch (s.job) {
      case 'moored': return;
      case 'lane': {
        want.copy(s.goal).sub(s.p);
        const d = want.length();
        if (d < 900 + s.radius * 2) this.warpOut(s);
        want.multiplyScalar(s.top / Math.max(d, 1));
        break;
      }
      case 'patrol': {
        if (s.age > s.next) this.warpOut(s);
        const l = st!.toLocal(s.p, a), h = Math.atan2(l.z, l.x) + 0.35 * s.offset.z, r = s.offset.x;
        st!.toWorld(b.set(Math.cos(h) * r, s.offset.y + Math.sin(h * 2) * 500, Math.sin(h) * r), want).sub(s.p).normalize().multiplyScalar(s.top * 0.8);
        break;
      }
      case 'wing': {
        const L = s.leader;
        if (!L) { s.job = 'leave'; break; }
        if (L.going && !s.going) this.warpOut(s);
        want.copy(s.offset).applyQuaternion(L.quat).add(L.p).sub(s.p);
        const d = want.length();
        want.multiplyScalar(Math.min(0.55, 90 / Math.max(d, 1))).add(L.v);
        break;
      }
      case 'arrive': {
        const pad = st!.slots[s.slot]!.pos, l = st!.toLocal(s.p, a);
        // Line up outside, fly in level, settle on the pad.
        const mouth = pad.z + 130, off = Math.hypot(l.x - pad.x, l.y - pad.y - 14);
        if (s.leg === 0) { b.copy(st!.approach).setX(pad.x); b.z = mouth + 700; if (l.distanceTo(b) < 260) s.leg = 1; }
        else if (s.leg === 1) { b.set(pad.x, pad.y + 14, Math.min(l.z - 90, mouth + 300)); if (l.z < pad.z + 60 && off < 6) s.leg = 2; if (b.z < pad.z) b.z = pad.z; }
        else b.set(pad.x, Math.hypot(l.x - pad.x, l.z - pad.z) < 2.5 ? pad.y : pad.y + 12, pad.z);
        const d = l.distanceTo(b), v = s.leg === 0 ? Math.min(s.top, 30 + d * 0.22) : s.leg === 1 ? clamp((l.z - pad.z) * 0.16, 7, 60) : clamp(d * 0.5, 0, 6);
        want.copy(b).sub(l).normalize().multiplyScalar(v).applyQuaternion(st!.quat);
        if (s.leg === 2) {
          s.v.lerp(want, damp(2, dt));
          s.p.addScaledVector(s.v, dt);
          s.quat.slerp(q1.copy(st!.quat), damp(1.2, dt));
          s.thrust += (0.25 - s.thrust) * damp(1, dt);
          if (l.distanceTo(pad) < 0.12) { st!.toWorld(b.copy(pad), s.p); s.v.set(0, 0, 0); s.job = 'parked'; s.age = 0; s.next = this.rng.range(25, 90); }
          this.export(s);
          return;
        }
        s.accel = s.leg ? 22 : 40;
        break;
      }
      case 'parked':
        s.thrust *= Math.exp(-dt * 0.7);
        s.v.set(0, 0, 0);
        s.quat.slerp(st!.quat, damp(2, dt));
        if (s.age > s.next) {
          // Never leave through somebody standing in the way.
          if (player.distanceTo(s.p) > 34) { s.job = 'depart'; s.leg = 0; s.age = 0; } else s.next = s.age + 6;
        }
        return;
      case 'depart': {
        if (s.leg === 2) { want.copy(s.goal).sub(s.p).normalize().multiplyScalar(s.top); if (s.age > 75) this.warpOut(s); break; }
        const pad = st!.slots[s.slot]!.pos, l = st!.toLocal(s.p, a);
        if (s.leg === 0) {
          // Up, about face, and out.
          s.thrust += (0.5 - s.thrust) * damp(0.8, dt);
          const rise = clamp(pad.y + 14 - l.y, 0, 3.2) * smoothstep(1, 3, s.age);
          s.v.copy(b.set(0, rise, 0).applyQuaternion(st!.quat));
          s.p.addScaledVector(s.v, dt);
          if (l.y > pad.y + 6) s.quat.slerp(q1.copy(st!.quat).multiply(q2.setFromAxisAngle(b.set(0, 1, 0), Math.PI)), damp(0.8, dt));
          if (l.y > pad.y + 12.5 && b.set(0, 0, -1).applyQuaternion(s.quat).dot(c.set(0, 0, 1).applyQuaternion(st!.quat)) > 0.997) { s.leg = 1; s.accel = 12; }
          this.export(s);
          return;
        }
        want.set(clamp((pad.x - l.x) * 0.3, -4, 4), clamp((pad.y + 14 - l.y) * 0.3, -3, 3), clamp((l.z - pad.z) * 0.3 + 10, 10, 90)).applyQuaternion(st!.quat);
          if (l.z > pad.z + 700) { s.leg = 2; s.slot = -1; s.accel = ACC.shuttle; this.randomDir(s.goal, 0.4); s.goal.z = Math.abs(s.goal.z); s.goal.multiplyScalar(14e3).add(l); st!.toWorld(s.goal, s.goal); }
        break;
      }
      case 'climb': {
        want.copy(s.goal).sub(s.p);
        const d = want.length(), high = s.p.length() - s.body!.def.radius - s.ground;
        if (s.leg > 0 && high > 12e3) this.warpOut(s);
        if (s.leg < 0 && d < 260) { s.here = Math.max(0, s.here - dt * 0.6); if (s.here <= 0) { this.remove(s); return; } }
        want.multiplyScalar((s.leg > 0 ? s.top * (0.6 + 0.6 * smoothstep(400, 5000, high)) : clamp(d * 0.12, 24, s.top * 1.2)) / Math.max(d, 1));
        break;
      }
      case 'circle': {
        if (s.age > s.next && s.leg === 0) { s.leg = 1; s.job = 'climb'; b.copy(s.p).normalize(); s.goal.copy(s.p).addScaledVector(s.v, 90).addScaledVector(b, 16e3); s.top = TOP.shuttle; }
        const u = b.copy(s.goal).normalize(), base = s.goal.length();
        c.copy(s.p).addScaledVector(u, -s.p.dot(u));
        const r = c.length() || 1;
        c.divideScalar(r);
        want.copy(u).cross(c).multiplyScalar(s.offset.z).addScaledVector(c, clamp((s.offset.x - r) / 260, -0.7, 0.7)).addScaledVector(u, clamp((base + s.offset.y - s.p.dot(u)) / 300, -0.25, 0.4)).normalize().multiplyScalar(s.top);
        break;
      }
      case 'escort': {
        // Keep station on the player's quarter, then roll away.
        const sp = vel.length();
        if (s.age > s.next || sp > 2200) { s.job = 'leave'; s.age = 0; f.copy(s.v).normalize(); s.goal.copy(s.offset).setZ(0).normalize().applyQuaternion(s.quat).addScaledVector(f, 0.8).normalize(); break; }
        f.copy(sp > 12 ? vel : a.set(0, 0, -1).applyQuaternion(s.quat)).normalize();
        if (s.body) b.copy(player).sub(s.body.pos).normalize(); else b.set(0, 1, 0);
        const right = c.copy(f).cross(b).normalize(), top = b.copy(right).cross(f);
        a.copy(player).addScaledVector(right, s.offset.x).addScaledVector(top, s.offset.y + Math.sin(s.age * 0.5) * 4).addScaledVector(f, -s.offset.z * 0.4 + 30);
        if (s.body) { s.body.toLocal(a, a); want.copy(vel).applyQuaternion(q1.copy(s.body.quat).invert()); } else want.copy(vel);
        a.sub(s.p);
        const d = a.length();
        want.addScaledVector(a, Math.min(0.7, 170 / Math.max(d, 1)));
        s.accel = 90 + sp * 0.8;
        s.top = Math.max(sp, 120);
        break;
      }
      case 'leave':
        want.copy(s.goal.lengthSq() > 0.5 && s.goal.lengthSq() < 2 ? s.goal : b.copy(s.v).normalize()).multiplyScalar(Math.max(s.top * 1.3, 220));
        if (s.age > 9) this.warpOut(s);
        break;
    }
    this.mind(s, want, player);
    this.steer(s, dt, want, s.job === 'arrive' && s.leg > 0);
    if (s.going) s.v.addScaledVector(b.copy(s.v).normalize(), s.flash * s.top * 3 * dt);
  }
  private warpOut(s: Ship) {
    if (s.going) return;
    s.going = true;
    s.flash = 0;
  }
  private export(s: Ship) {
    if (s.body) { s.pos.copy(s.p).applyQuaternion(s.body.quat).add(s.body.pos); s.vel.copy(s.v).applyQuaternion(s.body.quat); }
    else { s.pos.copy(s.p); s.vel.copy(s.v); }
  }

  react(id: string) {
    const s = this.ships.find((q) => q.id === id);
    if (!s) return;
    s.hail = 4;
    if ((s.job === 'patrol' || s.job === 'leave') && !s.going && s.cls !== 'freighter') {
      s.job = 'escort';
      s.age = 0;
      s.next = 30;
      s.offset.set(110, 10, -60);
    }
  }

  /** Call before the world is drawn. Positions are system space. */
  update(dt: number, time: number, player: THREE.Vector3, vel: THREE.Vector3) {
    this.time.value = time % 3600;
    dt = Math.min(dt, 0.1);
    // A jump across the system starts the scene afresh.
    const jumped = !this.settled || this.last.distanceTo(player) > 30e3 + vel.length() * dt * 2;
    this.last.copy(player);
    if (this.stock.length) { this.fleet(...this.stock.shift()!); this.draw(dt); return; }
    if (jumped) {
      for (const s of [...this.ships]) if (s.pos.distanceTo(player) > RANGE) this.remove(s);
    }
    this.wait -= dt;
    if (jumped && vel.length() < 20e3) {
      this.settled = true;
      for (let i = 0; i < 5; i++) this.populate(player, vel, true);
      this.wait = 4;
    } else if (this.wait <= 0) {
      if (vel.length() < 20e3) this.populate(player, vel, false);
      this.wait = this.rng.range(3, 8) / (0.5 + this.busy);
    }
    if (dt > 0 && this.home && (this.company -= dt) < 0) {
      this.company = this.rng.range(70, 190) / (0.5 + this.busy);
      if (!this.ships.some((s) => s.job === 'escort')) this.visit(player, vel);
    }
    // One look at the ground per frame, shared round.
    if (this.ships.length) {
      const g = this.ships[this.groundTurn++ % this.ships.length]!;
      if (g.body?.terrain) { a.copy(g.p).addScaledVector(g.v, 3).normalize(); g.ground = Math.max(g.body.terrain.height(a.x, a.y, a.z), g.body.def.ocean ? 0 : -1e9); }
    }
    for (let i = this.ships.length - 1; i >= 0; i--) {
      const s = this.ships[i]!;
      if (dt > 0) {
        this.think(s, dt, player, vel);
        if (s.going) {
          s.flash += dt / 1.1;
          if (s.flash > 0.8 && s.here === 1) { this.spark(s, f.copy(s.vel).normalize()); s.here = 0.999; }
          if (s.here < 1) s.here -= dt * 5;
          if (s.here <= 0) { this.remove(s); continue; }
        } else if (s.here < 1 && !(s.job === 'climb' && s.leg < 0 && s.age > 5)) s.here = Math.min(1, s.here + dt * 4);
        s.hail = Math.max(0, s.hail - dt);
      }
      this.export(s);
      if (s.pos.distanceTo(player) > RANGE * 1.2) this.remove(s);
    }
    this.draw(dt);
  }

  private draw(dt: number) {
    const cam = this.world.camPos, n = this.world.nearest, fx = this.fx, half = this.world.pipe.size.y * 0.5 * this.world.camera.projectionMatrix.elements[5]!;
    planetshine(n, cam, this.shine, this.shineDir);
    for (const q of this.fleets.values()) q.n = q.nLow = 0;
    fx.reset();
    for (const s of this.ships) {
      const q = this.fleets.get(`${s.cls}/${s.faction}/${s.variant}`)!;
      a.copy(s.pos).sub(this.last);
      const d = Math.max(s.pos.distanceTo(cam), 1), px = (s.radius / d) * half;
      q1.copy(s.quat);
      if (s.body) q1.premultiply(s.body.quat);
      const hail = s.hail > 0 && Math.sin(s.hail * 14) > 0 ? 3 : 1, lit = s.thrust * (s.going ? 1 + s.flash * 2 : 1) + 0.04;
      if (px > 0.7 && s.here > 0.02) {
        // Warping ships stretch along their course.
        const lo = px < 70, i = lo ? q.nLow : q.n, z = s.here < 1 ? 1 + (1 - s.here) * 7 : 1;
        if (i < CAP) {
          m4.compose(a, q1, z === 1 ? one : scale.set(s.here, s.here, z));
          (lo ? q.low : q.mesh).setMatrixAt(i, m4);
          (lo ? q.instLow : q.inst).setXYZW(i, Math.min(lit, 2.5), hail, (s.seed % 997) / 997, 0);
          if (lo) q.nLow++; else q.n++;
        }
      }
      // Far away the engines and lamps are all there is to see.
      b.set(0, 0, 1).applyQuaternion(q1);
      const [R, G, B] = q.hot;
      const e = s.hull.engines, many = px > 12 ? e.length : 1, k = lit * s.here;
      for (let i = 0; i < many; i++) {
        const g = e[i]!, r = many === 1 && e.length > 1 ? g[3] * 1.8 : g[3];
        if (many === 1 && e.length > 1) c.set(0, 0, g[2]); else c.set(g[0], g[1], g[2]);
        c.applyQuaternion(q1).add(a);
        fx.add(c.x, c.y, c.z, r * 5.5, R * k * 3.4, G * k * 3.4, B * k * 3.4);
        if (px > 3 && k > 0.12) fx.add(c.x, c.y, c.z, r * 0.95, R * k * 5, G * k * 5, B * k * 5, 0, b.x, b.y, b.z, r * (4 + 16 * Math.min(k, 1.6)));
      }
      const nav = s.hull.navs, m = px > 5 ? nav.length : Math.min(nav.length, 3);
      for (let i = 0; i < m; i++) {
        const l = nav[i]!, w = 5 * s.here * hail;
        c.set(l.p[0], l.p[1], l.p[2]).applyQuaternion(q1).add(a);
        const bl = l.blink > 0 ? Math.floor(l.blink) + ((l.blink + (s.seed % 89) / 89) % 1) * 0.98 + 0.01 : 0;
        fx.add(c.x, c.y, c.z, l.size * 1.3, l.c[0] * w, l.c[1] * w, l.c[2] * w, bl);
      }
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i]!;
      s.t += dt / 0.9;
      if (s.t >= 1) { this.sparks.splice(i, 1); continue; }
      const k = Math.pow(1 - s.t, 3), g = s.size * (0.5 + s.t);
      a.copy(s.p).sub(this.last);
      fx.add(a.x, a.y, a.z, g, 7 * k, 9 * k, 14 * k);
      fx.add(a.x, a.y, a.z, g * 0.06, 5 * k, 7 * k, 14 * k, 0, -s.d.x, -s.d.y, -s.d.z, s.size * 9 * (0.3 + s.t));
    }
    fx.flush();
    for (const q of this.fleets.values()) {
      q.mesh.count = q.n;
      q.low.count = q.nLow;
      q.mesh.visible = q.n > 0;
      q.low.visible = q.nLow > 0;
      if (q.n) q.mesh.instanceMatrix.needsUpdate = q.inst.needsUpdate = true;
      if (q.nLow) q.low.instanceMatrix.needsUpdate = q.instLow.needsUpdate = true;
    }
  }

  dispose() {
    for (const q of this.fleets.values()) for (const m of [q.mesh, q.low]) { m.geometry.dispose(); m.dispose(); }
    for (const s of this.skins.values()) s.mat.dispose();
    this.fx.dispose();
    this.world.scene.remove(this.group);
    this.world.fx.remove(this.fxGroup);
    this.ships.length = this.contacts.length = 0;
  }
}
