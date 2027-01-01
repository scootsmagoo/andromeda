import { sizeNow } from '../game/strange/spell';
import * as THREE from 'three';
import { clamp, damp, saturate, smoothstep } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { FACTIONS, type Faction } from '../universe/civ';
import { properName } from '../universe/names';
import { PIRATES, buildHull, buildMini, colours, shipSkin, type Hull, type ShipClass } from './hulls';
import type { ShotKind } from '../universe/arms';
import type { Body, Ordnance } from './ordnance';
import type { PlanetBody } from './planet';
import type { Station } from './station';
import { Floating, Glints, hullUniforms, planetshine, type HullUniforms } from './stationkit';
import { planRoutes, spot, type Lane, type LaneShip, type Route } from './traffic-lanes';
import { Prizes, crewOf, manifest } from './traffic-prize';
import { FIGHTERS, TOUGH, War, type Battle, type Fight, type Skill } from './traffic-war';
import { Wrecks } from './traffic-wreck';
import type { World } from './world';

/**
 * Everybody else out there. Around the player fly real ships, a hundred at most: freighters on their
 * lanes, small craft in and out of station halls, patrols, whoever is going the same way. Behind them
 * run the timetabled lanes of traffic-lanes.ts, which lend a real ship to any place that comes close.
 */
export type Role = 'freight' | 'patrol' | 'civil' | 'capital';
export interface Contact extends Body {
  name: string; kind: string; faction: number; role: Role;
  /** What is in the hold, for freight. */
  cargo: string;
  cls: ShipClass;
  hull: number; hullMax: number; shield: number; shieldMax: number;
  /** Means the player harm. */
  hostile: boolean;
  /** Bounty, credits. */
  wanted: number;
  /** What a wanted pilot is known as. */
  title: string;
  /** Has a door somebody could come in by, and is somewhere it can be reached. */
  boardable: boolean;
  /** Shot to a standstill: no engines, no guns, no opinions. */
  adrift: boolean;
  /** Stopped because it was told to, with its engines idling. */
  hove: boolean;
  /** Tied up at a station, or not yet clear of one. The grapples can have it out of there. */
  readonly snug: boolean;
  /** Pinned in place for docking. Nothing can hurt it or send it away. */
  held: boolean;
  variant: number;
  /** How good its pilot is, 0 to 3, once there has been a reason to find out. */
  skill?: number;
  /** Seconds between being beaten and coming apart. */
  spun?: number;
  /** Half extents of its shield, a little outside the hull. */
  half: THREE.Vector3;
  /** Attitude in system space. Read only. */
  readonly quat: THREE.Quaternion;
}
export type Player = Body & { alive: boolean };
export interface Carried { id: string; cls: ShipClass; faction: number; variant: number; seed: number; name: string; title: string; wanted: number; hull: number; shield: number; skill?: number; pos: THREE.Vector3; vel: THREE.Vector3; quat: THREE.Quaternion }
/** Who to bring, and what for. */
export interface Party {
  faction: number; classes: ShipClass[]; at: THREE.Vector3; from?: 'warp' | 'here'; against: 'player' | number | null;
  wanted?: number; title?: string; name?: string;
  /** Loiter round `at` until the player comes within about 4 km. */
  hold?: boolean;
  /** How good the first of them is, and the rest. Left out, whatever turns up. */
  skill?: readonly [Skill, Skill];
}
export interface Skirmish { ids: string[]; /** Ships still in it on each side. */ left(): [number, number]; /** The winning side, once there is one. */ over(): number | null }

type Job = 'lane' | 'arrive' | 'depart' | 'parked' | 'patrol' | 'wing' | 'climb' | 'circle' | 'escort' | 'leave' | 'moored' | 'rail' | 'anchor' | 'ferry' | 'cruise' | 'form' | 'tail' | 'fight' | 'guard';
const LINGER: ReadonlySet<Job> = new Set(['lane', 'cruise', 'patrol', 'escort', 'leave', 'depart', 'wing']), NOBODY = new THREE.Vector3(1e15, 0, 0);
export interface Ship extends Contact {
  seed: number;
  shape: Hull;
  /** Attitude in its own frame, like `p` and `v`; `at` is the same in system space, and is also `quat`. */
  own: THREE.Quaternion;
  at: THREE.Quaternion;
  gap(p: THREE.Vector3): number;
  /** Metres to bare hull, shield or no shield. */
  hollow(p: THREE.Vector3): number;
  fight: Fight | null;
  dead: boolean;
  /** Damage done by the player: in all, and lately. */
  mine: number;
  grudge: number;
  /** Seconds since it was last hit. */
  quiet: number;
  barrel: number;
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
  /** The place in a timetable this ship is keeping. */
  rail: LaneShip | null;
  lane: Lane | null;
  /** Seconds since it was crippled. */
  out: number;
  /** What is left of its tumble, in system axes. */
  spin: THREE.Vector3;
  hidden: boolean;
  /** The way out of the dock it is leaving in a hurry, in its station's axes. */
  tow: THREE.Vector3[] | null;
  /** Which axes it was flying in when it was told to stop. */
  home: PlanetBody | null;
  /** Its place beside the player's own great ship, in that ship's axes, for one that flies with it. `offset` is where it has got to. */
  ward: THREE.Vector3 | null;
  /** Beside the player's small ship, not the great one. */
  wingman?: boolean;
}
/** Something with an escort: where it is, and the ball under it that nobody should fly through. */
export interface Charge { pos: THREE.Vector3; quat: THREE.Quaternion; vel: THREE.Vector3; ball: { centre: THREE.Vector3; r: number } | null }
interface Fleet { mesh: THREE.InstancedMesh; low: THREE.InstancedMesh; inst: THREE.InstancedBufferAttribute; instLow: THREE.InstancedBufferAttribute; n: number; nLow: number; key: string; hull: Hull; hot: readonly [number, number, number] }
interface Mini { mesh: THREE.InstancedMesh; inst: THREE.InstancedBufferAttribute; n: number }
interface Spark { p: THREE.Vector3; d: THREE.Vector3; v: THREE.Vector3; t: number; size: number }

const CAP = 64, MINIS = 420, MAX = 110, RANGE = 70e3;
/** Lane ships become real ones inside this distance of the player, and stop a little beyond it. */
const HAND = 7e3;
/** How far off lane lights are still worth working out. */
const SIGHT = 1.8e6;
/** Fastest a patrol will go to stay beside somebody. */
const CHASE = 1560;
const TOP: Record<ShipClass, number> = { shuttle: 210, courier: 260, freighter: 130, capital: 70, hauler: 110, barge: 90, interceptor: 340, gunship: 220 };
const ACC: Record<ShipClass, number> = { shuttle: 34, courier: 30, freighter: 7, capital: 2.5, hauler: 5, barge: 4, interceptor: 60, gunship: 26 };
const TURN: Record<ShipClass, number> = { shuttle: 1.5, courier: 1.1, freighter: 0.35, capital: 0.12, hauler: 0.26, barge: 0.22, interceptor: 1.9, gunship: 0.9 };
/** On their way somewhere else, and nobody’s business. */
const PASSING: readonly string[] = ['lane', 'cruise', 'form', 'patrol', 'wing', 'arrive', 'depart', 'leave'];
const NOUN: Record<ShipClass, string[]> = { shuttle: ['shuttle', 'runabout', 'tender'], courier: ['courier', 'packet', 'clipper'], freighter: ['freighter', 'tramp freighter', 'trader'], capital: ['liner', 'colony ship', 'flagship'], hauler: ['container hauler', 'long hauler', 'box train'], barge: ['ore barge', 'bulk barge'], interceptor: ['patrol', 'interceptor', 'customs cutter'], gunship: ['gunship', 'monitor'] };
const ROGUE: Partial<Record<ShipClass, string[]>> = { interceptor: ['raider', 'picaroon'], gunship: ['gunship', 'reaver'], freighter: ['stolen freighter'], courier: ['blockade runner'], capital: ['dread ship'] };
const NICK = ['Red', 'Lucky', 'Old', 'Quiet', 'Two-Tap', 'Sour', 'Velvet', 'Honest', 'Cold', 'Left-Hand'], KNACK = ['Marrow', 'Ilsa', 'Pinch', 'Dov', 'Hatchet', 'Mags', 'Tallow', 'Quill', 'Crane', 'Sisk', 'Bellweather'];
const HEAVY = (c: ShipClass) => c === 'freighter' || c === 'capital' || c === 'hauler' || c === 'barge';
/** Hold contents by ship, then by what each people are known for. */
export const CRATED = ['machine parts', 'grain', 'textiles', 'electronics', 'medicine', 'furniture', 'tinned food', 'tools', 'spare rotors', 'paper'];
export const BULK = ['iron ore', 'copper ore', 'raw ice', 'silicates', 'nickel ore', 'gravel'], TANKED = ['water', 'helium-3', 'deuterium', 'liquid oxygen', 'coolant', 'cooking oil'];
export const KNOWN: Record<string, string[]> = { brass: ['lamp oil', 'spiced tea', 'clockwork', 'star charts'], clean: ['optics', 'medical kits', 'precision parts', 'filing cabinets'], patched: ['scrap hull plate', 'refurbished engines', 'salvage', 'mixed doors'], crystal: ['memory glass', 'resonators', 'data cores', 'tuning forks'], organic: ['seedlings', 'live timber', 'fruit', 'honey'], iron: ['portraits of the Paramount', 'rulers', 'flagpoles', 'boots'] };
const WORDS = ['Patient', 'Second', 'Honest', 'Long', 'Quiet', 'Borrowed', 'Kindly', 'Small', 'Late', 'Bright', 'Wandering', 'Unlikely', 'Gentle', 'Last'], THINGS = ['Lantern', 'Errand', 'Harvest', 'Argument', 'Tide', 'Promise', 'Sparrow', 'Answer', 'Kettle', 'Horizon', 'Letter', 'Margin', 'Orchard', 'Echo'];

const HOT = { brass: [1, 0.6, 0.3], clean: [0.42, 0.68, 1], patched: [1, 0.55, 0.26], crystal: [0.72, 0.5, 1], organic: [0.55, 1, 0.62], iron: [1, 0.16, 0.08] } as const, EMBER = [1, 0.28, 0.1] as const;

const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V(), f = V(), up = V(), want = V();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), scale = V(), tz = V(), tx = V(), ty = V(), eye = V(), ahead = V(), was = V();
const ZERO = V(), reach = V(), turned = new THREE.Quaternion();
/** Uploads the first `n` entries of a buffer. */
function sent(q: THREE.InstancedBufferAttribute, n: number) {
  q.clearUpdateRanges();
  q.addUpdateRange(0, n * q.itemSize);
  q.needsUpdate = true;
}

/** How hard to climb, metres a second, for somebody `over` metres up who ought to be `floor`. Those landing have a floor of nothing at all, and may well be under it. */
export const lift = (over: number, floor: number) => (over < floor ? Math.min((floor - over) / Math.max(floor, 60), 4) * 90 : 0);
const sound = (v: { x: number; y: number; z: number }) => Number.isFinite(v.x + v.y + v.z);

export class Traffic {
  readonly contacts: Contact[] = [];
  /** What the player's own escort keeps round. Set by the game every frame. */
  charge: Charge | null = null;
  /** The player's own ship, when somebody has been told to keep it company. */
  wing: Charge | null = null;
  /** Set by the game every frame. Anyone hostile aims at this while it is alive. */
  player: Player = { id: 'player', pos: V(), vel: V(), radius: 9, side: -2, alive: false };
  /** Shared with the player's guns. Without one, nobody shoots. */
  ordnance: Ordnance | null = null;
  /** `by` is 'player' if the player did it, or did most of it. */
  onKill: (victim: Contact, by: string) => void = () => {};
  /** The player has just made an enemy who was not one. Once per quarrel. */
  onProvoke: (victim: Contact) => void = () => {};
  /** The player has crippled somebody. */
  onAdrift: (c: Contact) => void = () => {};
  /** Shared with traffic-war.ts; everyone else wants `contacts`. */
  readonly ships: Ship[] = [];
  readonly war = new War(this);
  private prizes = new Prizes(this);
  /** Stations whose big berths have been filled once: nobody takes a stolen ship's place while the thief is looking. */
  private moored = new WeakSet<Station>();
  /** Stations, as things a shot can hit. */
  readonly halls: (Body & { faction: number; gap(p: THREE.Vector3): number })[];
  private wrecks: Wrecks;
  private targets: Body[] = [];
  /** Shapes likely to be wanted soon, made one a frame. */
  private larder: [ShipClass, number, number][] = [];
  private fleets = new Map<string, Fleet>();
  private minis = new Map<ShipClass, Mini>();
  private routes: Route[] = [];
  /** Lane ships near enough to need a real one. */
  private due: [Lane, LaneShip][] = [];
  private pv = V();
  /** Seconds since the pulse drive had us, while that matters. */
  private pulsed = -1;
  private let = false;
  private just = false;
  private pace = 0;
  private guard: Ship | null = null;
  /** Id of a ship somebody is talking to or flying over to. It waits about for them, as long as it has nothing pressing on. */
  courted: string | null = null;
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
  /** Nobody new is sent by: somewhere with its own goings-on. */
  hush = false;
  private last = V();
  private clock = 0;
  /** One lane worked out per frame is plenty. */
  private built = false;
  /** Lamps count for less under a bright sky. */
  private dusk = 1;
  /** 1 for somebody down in the air of a world: there a ship is a shape in the sky, not a light with a wake. And how dark it is. */
  private low = 0;
  private dark = 1;
  private groundTurn = 0;

  constructor(private world: World, private stations: Station[]) {
    const civ = world.sys.civ, none = V();
    this.halls = stations.map((s) => ({ id: s.def.id, pos: s.pos, vel: none, radius: s.radius * 1.2, side: 1000 + s.def.faction, faction: s.def.faction, gap: (p: THREE.Vector3) => s.clearance(s.toLocal(p, reach)) }));
    this.rng = new Rng(hash32(world.sys.star.seed, 0x7aff1c));
    this.home = civ.faction;
    this.busy = civ.traffic;
    // Empty space stays empty, but for one prospector in some of it.
    this.lonely = !civ.faction && this.rng.chance(0.3);
    this.fx = new Glints(5200, world.pipe.depthUniforms, this.time);
    this.group = new Floating(world, this.last);
    this.fxGroup = new Floating(world, this.last);
    this.fxGroup.add(this.fx.mesh);
    world.scene.add(this.group);
    world.fx.add(this.fxGroup);
    if (this.home) {
      for (const v of [0, 1]) for (const c of ['hauler', 'freighter', 'shuttle', 'barge', 'courier'] as const) this.stock.push([c, this.home.id, v]);
      this.stock.push(['interceptor', this.home.id, 0]);
      if (civ.rival) for (const c of ['freighter', 'shuttle', 'courier'] as const) this.stock.push([c, civ.rival.id, 0]);
      this.routes = planRoutes(civ, world.planets, stations, new Rng(hash32(world.sys.star.seed, 0x1a9e5)));
    }
    if (civ.capital || civ.strength > 0.6) this.stock.push(['capital', this.home!.id, 0]);
    this.wrecks = new Wrecks(world, this.group);
    this.prepare(PIRATES, ['interceptor', 'gunship']);
    if (this.home) this.prepare(this.home.id, ['gunship']);
  }

  // ------------------------------------------------------------ making ships

  private skin(fac: number) {
    let s = this.skins.get(fac);
    if (!s) {
      const u = hullUniforms(this.world.tex.detail, colours(fac), null);
      u.uTime = this.time;
      (u.uShineE as { value: THREE.Color }).value = this.shine;
      s = { u, mat: shipSkin(this.world.lit, u) };
      this.skins.set(fac, s);
    }
    return s;
  }
  private fleet(cls: ShipClass, fac: number, variant: number): Fleet {
    const key = `${cls}/${fac}/${variant}`;
    let q = this.fleets.get(key);
    if (q) return q;
    const s = this.skin(fac), hull = buildHull(cls, fac, variant);
    const hi = this.batch(hull.geo.build(), s, CAP), lo = this.batch(buildHull(cls, fac, variant, false).geo.build(), s, CAP);
    q = { mesh: hi.mesh, inst: hi.inst, low: lo.mesh, instLow: lo.inst, n: 0, nLow: 0, key, hull, hot: fac === PIRATES ? EMBER : HOT[(FACTIONS[fac]?.style ?? 'patched')] };
    this.fleets.set(key, q);
    return q;
  }
  private batch(g: THREE.BufferGeometry, s: ReturnType<Traffic['skin']>, cap: number) {
    const inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage), mesh = new THREE.InstancedMesh(g, s.mat, cap);
    g.setAttribute('aInst', inst);
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.onBeforeRender = (_r, _s, cam) => { (s.u.uShineV!.value as THREE.Vector3).copy(this.shineDir).transformDirection(cam.matrixWorldInverse); };
    this.group.add(mesh);
    return { mesh, inst };
  }
  /** One small stand-in per class, all in the local colours: at that size nobody can tell. */
  private mini(cls: ShipClass): Mini {
    let q = this.minis.get(cls);
    if (!q) { const f = this.home?.id ?? -1; q = { ...this.batch(buildMini(cls, f).build(), this.skin(f), MINIS), n: 0 }; this.minis.set(cls, q); }
    return q;
  }
  private flag(): number {
    const r = this.world.sys.civ.rival;
    if (!this.home) return -1;
    return r && this.rng.chance(0.16) ? r.id : this.rng.chance(0.07) ? -1 : this.home.id;
  }
  private spawn(cls: ShipClass, job: Job, p: THREE.Vector3, body: PlanetBody | null = null, fac = this.flag(), o: { variant?: number; seed?: number; id?: string; must?: boolean } = {}): Ship | null {
    if (this.ships.length >= MAX && !o.must) return null;
    const rng = this.rng, variant = o.variant ?? (cls === 'capital' || cls === 'interceptor' || cls === 'gunship' || fac !== this.home?.id ? 0 : rng.int(0, 1)), fl = this.fleet(cls, fac, variant), seed = o.seed ?? rng.seed(), nr = new Rng(seed), freight = HEAVY(cls) && cls !== 'capital', [hull, shield] = TOUGH[cls], shape = fl.hull, half = new THREE.Vector3(...shape.half), at = new THREE.Quaternion();
    const noun = cls === 'barge' && variant ? 'tanker' : nr.pick((fac === PIRATES && ROGUE[cls]) || NOUN[cls]), name = nr.chance(0.7) ? `${nr.pick(WORDS)} ${nr.pick(THINGS)}` : `${properName(nr)} ${nr.int(2, 99)}`;
    const s: Ship = {
      id: o.id ?? `t${++this.serial}`, name, kind: `${fac === PIRATES ? 'Pirate' : FACTIONS[fac]?.short ?? 'Independent'} ${noun}`,
      role: cls === 'interceptor' || cls === 'gunship' ? 'patrol' : cls === 'capital' ? 'capital' : freight ? 'freight' : 'civil',
      cargo: !freight ? '' : cls === 'barge' ? nr.pick(variant ? TANKED : BULK) : nr.pick(nr.chance(0.4) ? KNOWN[FACTIONS[fac]?.style ?? 'patched']! : CRATED),
      faction: fac, pos: V(), vel: V(), radius: shape.radius, cls, variant, seed, shape, own: new THREE.Quaternion(), at, quat: at, job,
      get boardable() { return fac !== -2 && !s.dead && !(s.going && s.here < 1); },
      get snug() { return !!s.tow || Prizes.docked(s); },
      adrift: false, hove: false, held: false, out: 0, spin: V(), hidden: false, tow: null, home: null,
      side: fac, hull, hullMax: hull, shield, shieldMax: shield, hostile: false, wanted: 0, title: '', half, fight: null, dead: false, mine: 0, grudge: 0, quiet: 99, barrel: 0,
      gap: (p) => {
        // A shot stops at the shield while there is one, unless it was fired from inside it.
        if (s.shield > 0) { const l = reach.copy(p).sub(s.pos).applyQuaternion(turned.copy(s.at).invert()), k = Math.hypot(l.x / half.x, l.y / half.y, l.z / half.z); if (k > 1) return (k * (k - 1)) / Math.max(Math.hypot(l.x / half.x ** 2, l.y / half.y ** 2, l.z / half.z ** 2), 1e-9); }
        return s.hollow(p);
      },
      hollow: (p) => {
        const l = reach.copy(p).sub(s.pos).applyQuaternion(turned.copy(s.at).invert()), q = shape.slabs;
        let best = Infinity;
        for (let i = 0; i < q.length; i += 6) {
          if (q[i]! > q[i + 1]!) continue;
          const dx = Math.max(q[i]! - l.x, l.x - q[i + 1]!, 0), dy = Math.max(q[i + 2]! - l.y, l.y - q[i + 3]!, 0), dz = Math.max(q[i + 4]! - l.z, l.z - q[i + 5]!, 0);
          best = Math.min(best, dx * dx + dy * dy + dz * dz);
        }
        return Math.sqrt(best);
      }, body, p: p.clone(), v: V(), age: 0, next: 0, station: null, slot: -1, leader: null, goal: V(), leg: 0,
      top: TOP[cls] * rng.range(0.85, 1.2), accel: ACC[cls], thrust: 0.4, here: 1, going: false, flash: 0, hail: 0, ground: 0, offset: V(), rail: null, lane: null, ward: null,
    };
    this.ships.push(s);
    this.contacts.push(s);
    this.export(s);
    return s;
  }
  private drop(s: Ship) {
    const i = this.ships.indexOf(s);
    if (i >= 0) this.ships.splice(i, 1);
    const j = this.contacts.indexOf(s);
    if (j >= 0) this.contacts.splice(j, 1);
    if (s.rail) { s.rail.held = false; s.rail = null; }
    if (this.guard === s) this.guard = null;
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
    // Fast company flashes alongside, not where it was.
    this.sparks.push({ p: s.pos.clone(), d: dir.clone(), v: s.job === 'cruise' || s.job === 'form' ? s.vel.clone() : ZERO, t: 0, size: clamp(s.radius * 7, 90, 2600) });
  }

  private randomDir(out: THREE.Vector3, flat = 0.35) {
    const h = this.rng.range(0, 6.2832), y = this.rng.range(-flat, flat), r = Math.sqrt(1 - y * y);
    return out.set(Math.cos(h) * r, y, Math.sin(h) * r);
  }

  // ------------------------------------------------------------ who is about

  /** Fills an empty scene at once, then keeps it topped up at an easy pace. */
  private populate(player: THREE.Vector3, vel: THREE.Vector3, fresh: boolean) {
    if (this.hush) {
      // Whoever was only passing has gone another way, once they are too far off to be missed.
      for (const s of [...this.ships]) if (!s.fight && !s.held && !s.ward && !s.hostile && PASSING.includes(s.job) && s.p.distanceToSquared(player) > 1.2e6) this.remove(s.id);
      return;
    }
    const rng = this.rng, w = this.world;
    const count = (j: Job) => this.ships.reduce((n, s) => n + (s.job === j || s.fight?.was === j ? 1 : 0), 0);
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
      // The anchorage has to know where the lanes run before anyone parks.
      for (const r of this.routes) if (r.make && !r.body && r.at.distanceTo(st.pos) < r.reach) { r.lane = r.make(); r.make = null; }
      // Two lanes: one down to the planet, one out to where ships may warp.
      const lanes = Math.round(2 + k * 8);
      for (let i = count('lane'); i < lanes; i++) { this.lane(st, fresh); if (!fresh) break; }
      if (count('patrol') < 1 + Math.round(k * 2)) this.patrol(st, fresh);
      const moor = Math.round(2 + k * 8);
      for (let i = count('anchor'); i < moor; i++) { this.anchor(st, fresh); if (!fresh) break; }
      for (let i = count('ferry'), n = Math.round(2 + k * 7); i < n; i++) { this.ferry(st, fresh); if (!fresh) break; }
      if (st.ready || sd > 14e3) {
        const small = count('arrive') + count('depart') + count('parked');
        if (small < 2 + k * 4) {
          const free = st.slots.findIndex((_, i) => !this.ships.some((s) => s.station === st && s.slot === i));
          if (free >= 0) this.visitor(st, free, fresh);
        }
      }
      const civ = this.world.sys.civ, giants = civ.capital ? 2 : civ.strength > 0.6 ? 1 : 0;
      if (this.ships.reduce((n, s) => n + (s.cls === 'capital' ? 1 : 0), 0) < giants) this.giant(st);
      if (st.berths.length && !this.ships.some((s) => s.job === 'moored') && (!this.moored.has(st) || sd > 12e3)) this.moored.add(st), st.berths.forEach((q) => {
        const s = this.spawn('freighter', 'moored', st!.toWorld(q.pos, a), null, this.home!.id);
        if (s) { s.own.copy(st!.quat).multiply(q2.setFromUnitVectors(a.set(0, 0, -1), q.dir)); s.station = st; s.thrust = 0; }
      });
    } else if (alt < 26e3 && near.terrain) this.town(near, player, fresh);
    // Wherever there is no station to gather round, others are going the same way.
    if ((!st || sd > 22e3) && alt > 20e3 && this.ships.reduce((n, s) => n + (s.job === 'cruise' && s.pos.distanceTo(player) < 8e3 ? 1 : 0), 0) < 2 + Math.round(this.busy * 4)) this.join(player, vel, near);
  }

  /** What the local rules allow, as for the player: everyone slows near the ground and near stations. */
  private limit(p: THREE.Vector3) {
    const n = this.world.nearest;
    let gap = Infinity;
    for (const s of this.stations) gap = Math.min(gap, p.distanceTo(s.pos) - s.radius);
    return Math.min(clamp(95 + Math.max(p.distanceTo(n.pos) - n.def.radius, 0) * 0.21, 95, 90e3), Math.max(110, gap * 0.3));
  }
  /**
   * Somebody on much the same course: a hauler, a convoy under guard, a patrol pair. Out here the pilot
   * may be doing anything up to ninety kilometres a second, so company means matching that.
   */
  private join(player: THREE.Vector3, vel: THREE.Vector3, near: PlanetBody) {
    const rng = this.rng, sp = vel.length(), w = this.world, just = this.just;
    if (sp > 95e3) return;
    let around = 0;
    for (const s of this.ships) if (s.pos.distanceTo(player) < 14e3) around++;
    if (around > 26) return;
    const body = player.distanceTo(near.pos) < near.def.radius * 1.7 ? near : null;
    if (sp > 200) f.copy(vel).divideScalar(sp); else this.randomDir(f);
    b.set(0, 1, 0);
    if (body) b.copy(player).sub(near.pos).normalize();
    const side = c.copy(f).cross(b).normalize().clone(), top = side.clone().cross(f), hand = rng.chance(0.5) ? 1 : -1;
    const at = player.clone().addScaledVector(f, sp > 200 ? rng.range(900, 6500) : rng.range(-2500, 1000)).addScaledVector(side, hand * rng.range(700, 3600)).addScaledVector(top, rng.range(-900, 1300));
    const kind = rng.weighted([['one', 4], ['convoy', this.ships.some((s) => s.job === 'cruise' && s.leg > 1) ? 0.4 : 5], ['patrol', 2], ['liner', this.busy > 0.6 ? 0.8 : 0.1]] as const);
    const lead = this.spawn(kind === 'patrol' ? 'interceptor' : kind === 'liner' ? 'capital' : kind === 'convoy' ? (rng.chance(0.3) ? 'barge' : 'hauler') : rng.weighted([['freighter', 4], ['hauler', 4], ['barge', 2], ['courier', 4], ['shuttle', 2]] as const), 'cruise', body ? body.toLocal(at, V()) : at, body, kind === 'one' ? this.flag() : this.home!.id);
    if (!lead) return;
    // A slight slant across the pilot's bows, never enough to leave in a hurry.
    const pace = sp > 200 ? sp * rng.range(0.994, 1.004) : rng.range(70, 190);
    lead.goal.copy(f).addScaledVector(side, (-hand * rng.range(15, 90)) / Math.max(pace, 400)).normalize();
    // The pulse drive hands over at a third of full throttle, and so does theirs.
    lead.top = just ? 0.35 * rng.range(0.996, 1.003) : pace / this.limit(player);
    lead.v.copy(lead.goal).multiplyScalar(just ? sp : pace);
    if (body) { const q = q1.copy(body.quat).invert(); lead.goal.applyQuaternion(q); lead.v.applyQuaternion(q); }
    this.face(lead, c.copy(lead.v).normalize(), 1);
    const add = (cls: ShipClass, x: number, y: number, z: number) => {
      const s = this.spawn(cls, 'form', lead.p, body, this.home!.id, { variant: cls === lead.cls ? undefined : 0 });
      if (!s) return;
      s.leader = lead; s.offset.set(x, y, z); s.next = rng.range(0, 6.28);
      this.form(s, 0);
      s.own.copy(lead.own);
    };
    if (kind === 'convoy') {
      const n = rng.int(2, 6);
      lead.leg = n + 1;
      for (let i = 1; i <= n; i++) add(lead.cls, rng.range(-25, 25), rng.range(-18, 18), i * 460 + rng.range(-30, 30));
      for (let i = 0, g = rng.int(1, 2); i < g; i++) add('interceptor', (i ? -hand : hand) * 230, 60, i ? n * 460 - 80 : -170);
    } else if (kind === 'patrol') for (let i = 0, g = rng.int(1, 2); i < g; i++) add('interceptor', i ? -52 : 52, -6, 44);
    if (!w.sys.civ.faction) return;
    for (const s of this.ships) if (s === lead || s.leader === lead) { this.export(s); s.here = 0; this.spark(s, c.copy(lead.vel).normalize()); }
  }
  /** Keeps a place beside a leader exactly: at these speeds, chasing it would never settle. */
  private form(s: Ship, dt: number) {
    const L = s.leader!;
    s.p.copy(s.offset);
    s.p.y += Math.sin(s.age * 0.4 + s.next) * 5;
    s.p.applyQuaternion(L.own).add(L.p);
    s.v.copy(L.v);
    s.body = L.body;
    s.thrust = L.thrust;
    s.own.slerp(L.own, dt ? damp(TURN[s.cls] * 1.5, dt) : 1);
  }
  /** Big ships waiting their turn, a decent way out on the side away from the planet. */
  private anchor(st: Station, fresh: boolean) {
    const rng = this.rng, r = st.radius;
    for (let i = 0; i < 6; i++) {
      const at = st.toWorld(b.set(-(r * 1.35 + 650 + rng.next() * 2300) * st.side, r * rng.range(-0.95, 0.75), r * rng.range(-0.9, 1.1)), V());
      if (this.ships.some((s) => (s.job === 'anchor' ? s.goal : s.p).distanceTo(at) < 520) || this.routes.some((q) => q.lane && !q.body && q.at.distanceTo(at) < q.reach && q.lane.gap(at) < 620)) continue;
      const s = this.spawn(rng.weighted([['hauler', 5], ['barge', 4], ['freighter', 4], ['courier', 1]] as const), 'anchor', at, null);
      if (!s) return;
      s.station = st; s.goal.copy(at); s.next = rng.range(140, 600); s.leg = 1; s.thrust = 0;
      // Roughly the same way round, as if someone had asked them to.
      s.own.copy(st.quat).multiply(q2.setFromAxisAngle(a.set(0, 1, 0), rng.gauss() * 0.22 + (rng.chance(0.25) ? Math.PI : 0)));
      if (!fresh) { s.leg = 0; s.p.addScaledVector(this.randomDir(f), 5200).addScaledVector(f.copy(at).sub(st.pos).normalize(), 3000); this.warpIn(s, f.copy(s.goal).sub(s.p).normalize()); }
      return;
    }
  }
  /** Small craft running between the anchorage and the station's side doors. */
  private ferry(st: Station, fresh: boolean) {
    const s = this.spawn(this.rng.chance(0.85) ? 'shuttle' : 'courier', 'ferry', a.copy(st.pos), null);
    if (!s) return;
    s.station = st;
    this.errand(s);
    s.p.copy(s.goal);
    this.errand(s);
    if (fresh) s.p.lerp(s.goal, this.rng.range(0, 0.8));
    f.copy(s.goal).sub(s.p).normalize();
    this.face(s, f, 1);
    if (!fresh) { s.here = 0; this.spark(s, f); }
  }
  private errand(s: Ship) {
    const st = s.station!, rng = this.rng, q = this.ships.filter((o) => o.job === 'anchor' && o.leg === 1 && o.station === st);
    s.leg = s.leg ? 0 : 1;
    s.next = 0;
    if (s.leg && q.length) { const o = rng.pick(q); s.goal.copy(o.p).addScaledVector(b.set(0, 1, 0).applyQuaternion(o.own), 70).addScaledVector(b.set(0, 0, 1).applyQuaternion(o.own), rng.range(-70, 70)); } else st.toWorld(b.set(-(st.radius * 1.08 + 90) * st.side, st.radius * rng.range(-0.3, 0.3), st.radius * rng.range(-0.4, 0.4)), s.goal);
  }

  /** The line ships follow between a station and somewhere: 0 to the planet, 1 to open space. */
  private lanePoint(st: Station, which: number, t: number, side: number, out: THREE.Vector3) {
    const r = st.radius;
    out.set((which ? -r * 1.25 - 500 - t * 6000 : r * 1.1 + 400 + t * 26e3) * st.side, (which ? 420 : -380) + side * 170 + t * 900, (which ? -1 : 1) * (r * 0.9 + 300) + side * 240 + t * (which ? -24e3 : 5000));
    return st.toWorld(out, out);
  }
  private lane(st: Station, fresh: boolean) {
    const rng = this.rng, which = rng.int(0, 1), out = rng.chance(0.5), side = out ? 1 : -1;
    const s = this.spawn(rng.weighted([['hauler', 3], ['freighter', 4], ['barge', 2], ['courier', 3], ['shuttle', 1.5]] as const), 'lane', a.set(0, 0, 0));
    if (!s) return;
    const t = fresh ? rng.range(0.02, 0.6) : out ? 0 : rng.range(0.45, 0.75), end = out ? 1 : 0;
    this.lanePoint(st, which, t, side, s.p);
    this.lanePoint(st, which, end, side, s.goal);
    s.p.addScaledVector(this.randomDir(b), HEAVY(s.cls) ? 60 : 140);
    // Nobody appears inside, or on the heels of, somebody else.
    for (let i = 0; i < 6 && this.crowded(s); i++) { s.p.addScaledVector(b.copy(s.goal).sub(s.p).normalize(), 700).addScaledVector(this.randomDir(b), 90); }
    if (this.crowded(s)) { this.drop(s); return; }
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
    const lead = this.spawn('interceptor', 'patrol', p, null, this.home!.id);
    if (!lead) return;
    lead.station = st;
    lead.leg = h;
    lead.offset.set(rng.range(2400, 5200), rng.range(-700, 1100), rng.chance(0.5) ? 1 : -1);
    lead.next = rng.range(120, 300);
    f.copy(st.pos).sub(lead.p).normalize().cross(b.set(0, 1, 0)).normalize();
    if (fresh) { lead.v.copy(f).multiplyScalar(lead.top); this.face(lead, f, 1); } else this.warpIn(lead, f);
    for (let i = 0, n = rng.int(1, 2); i < n; i++) {
      const w = this.spawn('interceptor', 'wing', b.copy(lead.p).addScaledVector(f, -60 - i * 20), null, this.home!.id);
      if (!w) return;
      w.leader = lead;
      w.offset.set((i ? -1 : 1) * 46, 8, 52);
      w.v.copy(lead.v);
      w.own.copy(lead.own);
      if (!fresh) { w.here = 0; this.spark(w, f); }
    }
  }
  private visitor(st: Station, slot: number, fresh: boolean) {
    const rng = this.rng;
    if (fresh || rng.chance(0.25)) {
      const s = this.spawn('shuttle', 'parked', st.toWorld(a.copy(st.slots[slot]!.pos), a), null, this.flag());
      if (!s) return;
      s.station = st; s.slot = slot; s.next = rng.range(12, 80); s.thrust = 0;
      s.own.copy(st.quat);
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
    const nCl = 4 + Math.round(this.busy * 7), nRo = 6 + Math.round(this.busy * 14);
    if (climbs < nCl && (fresh || rng.chance(0.6))) {
      const down = rng.chance(0.4), base = R + best.h, h0 = down ? 13e3 : fresh ? rng.range(500, 7000) : 25, out = down ? 15e3 : fresh ? h0 * 1.1 : Math.min(best.radius, 4000) * rng.range(0.15, 0.6);
      const p = u.clone().multiplyScalar(base + h0).addScaledVector(e, out), s = this.spawn(rng.weighted([['courier', 5], ['shuttle', 3], ['freighter', 2]] as const), 'climb', p, body);
      if (s) {
        s.leg = down ? -1 : 1;
        s.goal.copy(u).multiplyScalar(base + (down ? 12 : 22e3)).addScaledVector(e, down ? Math.min(best.radius, 4000) * rng.range(0.15, 0.6) : 24e3);
        s.v.copy(s.goal).sub(s.p).normalize();
        this.face(s, s.v, 1);
        s.v.multiplyScalar(s.top * (down ? 1.2 : fresh ? 1 : 0.4));
        if (down) { s.here = 0; this.export(s); this.sparks.push({ p: s.pos.clone(), d: a.copy(s.v).normalize().applyQuaternion(body.quat).clone(), v: ZERO, t: 0, size: 300 }); }
      }
    }
    for (let i = rounds; i < nRo; i++) {
      const h = rng.range(0, 6.28), r = Math.min(best.radius, 5000) * rng.range(0.35, 1.25), v = u.clone().cross(e), y = rng.range(620, 1700), come = fresh ? 0 : 11e3; // Latecomers fly in from out of sight.
      const s = this.spawn(rng.chance(0.12) ? 'interceptor' : rng.chance(0.8) ? 'shuttle' : 'courier', 'circle', u.clone().multiplyScalar(R + best.h + y).addScaledVector(e, Math.cos(h) * (r + come)).addScaledVector(v, Math.sin(h) * (r + come)), body);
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
    this.turn(s, dir, k, bank);
  }
  /** The same with `up` already chosen. */
  private turn(s: Ship, dir: THREE.Vector3, k: number, bank = 0) {
    tz.copy(dir).negate();
    tx.copy(up).cross(tz);
    if (tx.lengthSq() < 1e-4) tx.set(1, 0, 0).applyQuaternion(s.own);
    tx.normalize();
    q1.setFromRotationMatrix(m4.makeBasis(tx, ty.copy(tz).cross(tx), tz));
    if (bank) q1.multiply(q2.setFromAxisAngle(tz.set(0, 0, 1), bank));
    s.own.slerp(q1, k);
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
      const pull = c.applyQuaternion(q2.copy(s.own).invert()).x;
      f.copy(sp > 6 ? s.v : w).normalize().lerp(want.copy(w).normalize(), 0.35).normalize();
      this.face(s, f, damp(TURN[s.cls], dt), level ? 0 : clamp(-pull * (HEAVY(s.cls) ? 0.004 : 0.02), -0.9, 0.9));
    }
    s.p.addScaledVector(s.v, dt);
  }
  /** Bends a wanted course around the player, stations and each other. */
  private mind(s: Ship, w: THREE.Vector3, player: THREE.Vector3) {
    // Give way to anything bigger, or as big and met first.
    if (s.job !== 'wing' && s.job !== 'escort' && s.job !== 'tail' && s.slot < 0) for (const o of this.ships) {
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
      if (s.job !== 'escort' && s.job !== 'tail') {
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
      const over = s.p.length() - s.body.def.radius - s.ground, floor = s.job === 'climb' ? (s.leg < 0 ? 0 : 60) : 420;
      w.addScaledVector(b.copy(s.p).normalize(), lift(over, floor));
    }
  }

  private think(s: Ship, dt: number, player: THREE.Vector3, vel: THREE.Vector3) {
    if (s.id === this.courted && s.job === 'form' && s.leader && !s.going && !this.prizes.stopped(s)) { s.leader = null; s.job = 'leave'; s.age = 0; s.goal.copy(s.v).normalize(); }
    if (s.id === this.courted && !s.going && !s.fight && LINGER.has(s.job) && (s.job !== 'depart' || s.leg === 2)) {
      // Straight on, no faster than a visitor can manage, and not shying away from them.
      if (s.v.lengthSq() > 1) want.copy(s.v).normalize(); else want.set(0, 0, -1).applyQuaternion(s.own);
      want.multiplyScalar(clamp(s.v.length(), 50, 150));
      this.mind(s, want, NOBODY);
      s.v.lerp(want, damp(s.v.length() > 900 ? 1.2 : 0.3, dt));
      this.steer(s, dt, want);
      return;
    }
    s.age += dt;
    const st = s.station;
    switch (s.job) {
      case 'moored': case 'form': case 'fight': return;
      case 'rail': {
        // On the timetable to the metre, but for leaning away from the pilot.
        s.lane!.place(s.rail!, this.clock);
        s.v.set(spot.vx, spot.vy, spot.vz);
        const sp = s.v.length();
        s.thrust += ((sp > s.accel ? 0.85 : 0.3) - s.thrust) * damp(0.8, dt);
        s.accel = sp;
        b.set(spot.x, spot.y, spot.z).add(s.offset);
        a.copy(player);
        if (s.body) s.body.toLocal(player, a);
        c.copy(b).sub(a);
        const d = c.length(), keep = s.radius + 110;
        if (d < keep && d > 0.1) s.offset.addScaledVector(c, ((keep - d) / d) * damp(3, dt)); else s.offset.multiplyScalar(1 - damp(0.25, dt));
        s.p.set(spot.x, spot.y, spot.z).add(s.offset);
        s.here = spot.w;
        up.copy(s.lane!.up);
        this.turn(s, f.copy(s.v).normalize(), s.age < 0.2 ? 1 : damp(4, dt));
        return;
      }
      case 'anchor': {
        want.copy(s.goal).sub(s.p);
        const d = want.length();
        if (s.leg) {
          s.thrust *= Math.exp(-dt * 0.5);
          s.v.set(0, 0, 0);
          if (s.age > s.next && player.distanceTo(s.p) > s.radius + 250) { s.job = 'lane'; s.goal.copy(st!.pos).sub(s.p).normalize().multiplyScalar(-34e3).addScaledVector(b.set(0, 0, -1).applyQuaternion(s.own), 22e3).add(s.p); }
          return;
        }
        if (d < 25) { s.leg = 1; s.age = 0; }
        want.multiplyScalar(Math.min(s.top, d * 0.05 + 3) / Math.max(d, 1));
        break;
      }
      case 'ferry': {
        want.copy(s.goal).sub(s.p);
        const d = want.length();
        if (d < 14) { if (!s.next) s.next = s.age + this.rng.range(4, 14); else if (s.age > s.next) this.errand(s); }
        want.multiplyScalar(Math.min(s.top * 0.6, d * 0.16) / Math.max(d, 1));
        break;
      }
      case 'cruise': {
        const far = s.pos.distanceTo(player);
        if (far > 13e3 && s.age > 4) this.warpOut(s);
        want.copy(s.goal);
        if (s.body) {
          // Follow the world round when low.
          b.copy(s.p).normalize();
          const alt = s.p.length() - s.body.def.radius, dive = want.dot(b);
          if (alt < 60e3 && dive < 0) want.addScaledVector(b, -dive * (1 - smoothstep(18e3, 60e3, alt))).normalize();
        }
        want.multiplyScalar(clamp(s.top * this.limit(s.pos), 60, 92e3));
        // Same drive as the pilot's, so the same easing.
        s.v.lerp(want, damp(1.35, dt));
        c.copy(s.pos).sub(player);
        const keep = s.radius + 260;
        if (far < keep) { if (s.body) c.applyQuaternion(q1.copy(s.body.quat).invert()); s.p.addScaledVector(c, ((keep - far) / Math.max(far, 1)) * damp(1.2, dt)); }
        s.p.addScaledVector(s.v, dt);
        s.thrust += (0.7 - s.thrust) * damp(1, dt);
        this.face(s, f.copy(s.v).normalize(), damp(TURN[s.cls], dt));
        if (s.going) s.v.addScaledVector(f, s.flash * 900 * dt);
        return;
      }
      case 'tail': this.tail(s, dt, player, vel); return;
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
        want.copy(s.offset).applyQuaternion(L.own).add(L.p).sub(s.p);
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
          s.own.slerp(q1.copy(st!.quat), damp(1.2, dt));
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
        s.own.slerp(st!.quat, damp(2, dt));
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
          if (l.y > pad.y + 6) s.own.slerp(q1.copy(st!.quat).multiply(q2.setFromAxisAngle(b.set(0, 1, 0), Math.PI)), damp(0.8, dt));
          if (l.y > pad.y + 12.5 && b.set(0, 0, -1).applyQuaternion(s.own).dot(c.set(0, 0, 1).applyQuaternion(st!.quat)) > 0.997) { s.leg = 1; s.accel = 12; }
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
        // Down among the roofs before it is gone, not in mid air.
        if (s.leg < 0 && d < 45) { s.here = Math.max(0, s.here - dt * 0.6); if (s.here <= 0) { this.drop(s); return; } }
        want.multiplyScalar((s.leg > 0 ? s.top * (0.6 + 0.6 * smoothstep(400, 5000, high)) : clamp(d * 0.12, 20, s.top * 1.2)) / Math.max(d, 1));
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
        if (s.age > s.next || sp > 2200) { s.job = 'leave'; s.age = 0; f.copy(s.v).normalize(); s.goal.copy(s.offset).setZ(0).normalize().applyQuaternion(s.own).addScaledVector(f, 0.8).normalize(); break; }
        f.copy(sp > 12 ? vel : a.set(0, 0, -1).applyQuaternion(s.own)).normalize();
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
  /** Changes whose axes a ship is flying in. Speed stays what it is to the pilot, who turns with the same world. */
  private reframe(s: Ship, body: PlanetBody | null) {
    if (s.body === body) return;
    this.export(s);
    s.body = body;
    s.p.copy(s.pos); s.v.copy(s.vel);
    if (body) { body.toLocal(s.pos, s.p); q1.copy(body.quat).invert(); s.v.applyQuaternion(q1); s.own.premultiply(q1); }
  }
  /** Sits on the pilot's quarter: behind, to one side, a little high. */
  private tail(s: Ship, dt: number, player: THREE.Vector3, vel: THREE.Vector3) {
    const n = this.world.nearest, body = player.distanceTo(n.pos) < n.def.radius * 1.7 ? n : null;
    this.axes(s, body);
    const sp = vel.length();
    if (sp > 15) s.goal.copy(vel).divideScalar(sp);
    if (body) b.copy(player).sub(body.pos).normalize(); else b.set(0, 1, 0);
    const right = c.copy(s.goal).cross(b);
    if (right.lengthSq() < 0.01) right.set(1, 0, 0);
    right.normalize();
    b.copy(right).cross(s.goal);
    // Their place next frame, not last frame's.
    a.copy(player).addScaledVector(vel, dt).addScaledVector(right, s.offset.x).addScaledVector(b, s.offset.y + Math.sin(s.age * 0.6) * 5).addScaledVector(s.goal, -s.offset.z);
    // Waits outside while its charge is in a hall.
    for (const st of this.stations) if (a.distanceTo(st.pos) < st.radius * 1.4) for (let i = 0; i < 4; i++) { const gap = st.clearance(st.toLocal(a, was)); if (gap < 90) a.addScaledVector(was.copy(a).sub(st.pos).normalize(), 90 - gap); }
    want.copy(vel);
    c.copy(player);
    if (body) { body.toLocal(a, a); body.toLocal(player, c); want.applyQuaternion(q1.copy(body.quat).invert()); }
    // Round the pilot, never through them.
    was.copy(s.p).sub(c);
    const near = was.length();
    a.sub(s.p);
    const d = a.length();
    want.addScaledVector(a, Math.min(0.75, (140 + d * 0.12) / Math.max(d, 1)));
    if (near < 120) want.addScaledVector(was, ((120 - near) * 1.5) / Math.max(near, 1));
    const fast = want.length();
    if (fast > CHASE) want.multiplyScalar(CHASE / fast);
    this.mind(s, want, player);
    s.v.lerp(want, damp(3, dt));
    s.p.addScaledVector(s.v, dt);
    s.thrust += (saturate(0.3 + d / 900 + sp / 2500) - s.thrust) * damp(2, dt);
    if (s.v.length() > 8) f.copy(s.v).normalize(); else { f.copy(s.goal); if (body) f.applyQuaternion(q1.copy(body.quat).invert()); }
    const pull = b.copy(want).sub(s.v).applyQuaternion(q2.copy(s.own).invert()).x;
    this.face(s, f, damp(2.6, dt), clamp(-pull * 0.012, -0.8, 0.8));
  }

  /** A patrol closes on the pilot and stays with them until told otherwise. The same one while it lasts. */
  intercept(): Contact | null {
    const home = this.home;
    if (!home) return null;
    if (this.guard) return this.guard;
    const player = this.last, vel = this.pv, sp = vel.length(), near = this.world.nearest;
    let s: Ship | null = null, best = 8e3;
    for (const q of this.ships) { const d = q.pos.distanceTo(player); if (q.role === 'patrol' && q.faction === home.id && !q.going && !this.prizes.stopped(q) && (q.job === 'patrol' || q.job === 'wing' || q.job === 'circle' || q.job === 'escort') && d < best) { best = d; s = q; } }
    if (s) for (const q of this.ships) { if (q.leader === s) { q.leader = null; q.job = 'leave'; q.age = 0; } }
    else {
      // Out of warp behind the shoulder, where the pilot will see it come up.
      if (sp > 40) f.copy(vel).divideScalar(sp); else this.randomDir(f);
      this.randomDir(a, 0.5).addScaledVector(f, -1.1).normalize();
      if (player.distanceTo(near.pos) < near.def.radius * 1.7) { b.copy(player).sub(near.pos).normalize(); a.addScaledVector(b, Math.max(0, 0.25 - a.dot(b))).normalize(); }
      s = this.spawn('interceptor', 'tail', b.copy(player).addScaledVector(a, this.rng.range(2200, 3800)), null, home.id, { must: true })!;
      this.warpIn(s, f.copy(a).negate());
      s.v.add(vel);
    }
    s.job = 'tail'; s.age = 0; s.leader = null; s.station = null; s.slot = -1; s.next = Infinity;
    if (sp > 15) s.goal.copy(vel).divideScalar(sp); else s.goal.set(0, 0, -1).applyQuaternion(this.world.camera.quaternion);
    s.offset.set(this.rng.chance(0.5) ? 135 : -135, 42, 140);
    this.guard = s;
    return s;
  }
  /** Lets the pilot go. */
  standDown() {
    const s = this.guard;
    this.guard = null;
    if (!s) return;
    s.job = 'leave'; s.age = 4.5;
    f.copy(s.v).normalize();
    if (f.lengthSq() < 0.5) f.set(0, 0, -1).applyQuaternion(s.own);
    s.goal.set(Math.sign(s.offset.x), 0.5, 0).applyQuaternion(s.own).addScaledVector(f, 1.1).normalize();
    s.top = Math.max(s.v.length() * 0.8, 260); s.accel = 160;
  }

  /** Puts a real ship in the place of a lane ship, or gives the place back. */
  private lend(lane: Lane, r: LaneShip) {
    if (r.held || this.ships.length >= MAX - 6) return;
    lane.place(r, this.clock);
    const s = this.spawn(r.cls, 'rail', a.set(spot.x, spot.y, spot.z), lane.body, this.home!.id, { variant: r.variant, seed: r.seed, id: `r${r.seed.toString(36)}` });
    if (!s) return;
    s.rail = r; s.lane = lane; r.held = true;
    s.v.set(spot.vx, spot.vy, spot.vz);
    s.accel = s.v.length();
    up.copy(lane.up);
    this.turn(s, f.copy(s.v).normalize(), 1);
    this.export(s);
  }

  warpOut(s: Ship) {
    if (s.going) return;
    s.going = true;
    s.flash = 0;
  }
  export(s: Ship) {
    s.at.copy(s.own);
    if (s.body) s.at.premultiply(s.body.quat);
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
    this.clock = time;
    this.pv.copy(vel);
    const sp = vel.length();
    // A jump across the system starts the scene afresh.
    const jumped = !this.settled || this.last.distanceTo(player) > 30e3 + sp * dt * 2;
    this.last.copy(player);
    if (this.stock.length) { this.fleet(...this.stock.shift()!); this.draw(dt); return; }
    if (this.larder.length) this.fleet(...this.larder.shift()!);
    if (jumped) {
      for (const s of [...this.ships]) if (!s.fight && !s.held && !s.ward && s.pos.distanceTo(player) > RANGE) this.drop(s);
    }
    // So does the end of a pulse run. Some let go with us; the rest turn up once we have settled to a speed.
    if (sp > 95e3) { this.pulsed = 0; this.let = false; }
    else if (jumped && this.pulsed < 0) { this.pulsed = 0; this.let = true; }
    else if (this.pulsed >= 0 && dt > 0) {
      const was = this.pace, change = (sp - was) / Math.max(was, 50) / dt;
      this.pulsed += dt;
      if (!this.let && (change > 0 || sp < 2500)) { this.let = this.just = true; for (let i = 0; i < 3; i++) this.populate(player, vel, true); this.just = false; }
      else if (this.pulsed > 1 && (change < 0.12 && change > -0.35 || this.pulsed > 6)) {
        this.pulsed = -1;
        for (let i = 0; i < 4; i++) this.populate(player, vel, true);
        this.wait = 3;
      }
    }
    this.pace = sp;
    this.wait -= dt;
    if (jumped && sp < 95e3) {
      this.settled = true;
      for (let i = 0; i < 5; i++) this.populate(player, vel, true);
      this.wait = 4;
    } else if (this.wait <= 0) {
      if (sp < 95e3 && this.pulsed < 0) this.populate(player, vel, false);
      // An empty sky is worth hurrying about.
      this.wait = this.rng.range(3, 8) / (0.5 + this.busy) / (this.ships.reduce((n, s) => n + (s.pos.distanceTo(player) < 8e3 ? 1 : 0), 0) > 5 ? 1 : 3);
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
    if (dt > 0) this.war.update(dt);
    for (let i = this.ships.length - 1; i >= 0; i--) {
      const s = this.ships[i]!;
      if (dt > 0) {
        if (s.ward && !s.fight) this.keep(s, dt); else if (this.prizes.stopped(s)) this.prizes.rest(s, dt); else if (s.fight) this.war.fly(s, dt); else this.think(s, dt, player, vel);
        if (s.rail) { /* here, or not, by the timetable */ }
        else if (s.going) {
          s.flash += dt / 1.1;
          if (s.flash > 0.8 && s.here === 1) { this.spark(s, f.copy(s.vel).normalize()); s.here = 0.999; }
          if (s.here < 1) s.here -= dt * 5;
          if (s.here <= 0) { this.drop(s); continue; }
        } else if (s.here < 1 && !(s.job === 'climb' && s.leg < 0 && s.age > 5)) s.here = Math.min(1, s.here + dt * 4);
        s.hail = Math.max(0, s.hail - dt);
      }
      if (dt > 0 && this.charge?.ball && !s.ward && !s.rail) this.fend(s);
      this.export(s);
      // Nowhere at all is no place for a ship: anything that touched it would go there too.
      if (!sound(s.pos) || !sound(s.vel)) { console.warn(`${s.name} (${s.job}) lost its position`); this.drop(s); continue; }
      const d = s.pos.distanceTo(player);
      if ((d > RANGE * 1.2 && !s.fight?.raised && !s.held && !s.ward) || (s.rail && d > HAND * 1.35 && s.offset.lengthSq() < 900)) this.drop(s);
    }
    // Formations last, once their leaders have moved.
    if (dt > 0) for (const s of this.ships) if (s.job === 'form' && s.leader && !this.prizes.stopped(s)) { s.age += dt; if (s.leader.going && !s.going) this.warpOut(s); this.form(s, dt); this.export(s); }
    this.wrecks.update(dt, this.ordnance);
    this.draw(dt);
    // Places the drawing found close by. Next frame a real ship is there instead.
    if (dt > 0) for (const [l, r] of this.due) this.lend(l, r);
    this.due.length = 0;
  }

  private draw(dt: number) {
    const cam = this.world.camPos, n = this.world.nearest, fx = this.fx, half = this.world.pipe.size.y * 0.5 * this.world.camera.projectionMatrix.elements[5]!;
    planetshine(n, cam, this.shine, this.shineDir);
    this.wrecks.draw(this.last);
    for (const q of this.fleets.values()) q.n = q.nLow = 0;
    for (const q of this.minis.values()) q.n = 0;
    fx.reset();
    this.built = false;
    this.dusk = 0.3 + 0.7 * this.world.sky.brightness.value;
    this.low = n.giant || !n.terrain ? 0 : smoothstep(12e3, 7e3, cam.distanceTo(n.pos) - n.def.radius);
    this.dark = smoothstep(0.3, 0.9, this.world.sky.brightness.value);
    eye.copy(cam).sub(this.last);
    ahead.set(0, 0, -1).applyQuaternion(this.world.camera.quaternion);
    for (const s of this.ships) {
      if (s.hidden) continue;
      a.copy(s.pos).sub(this.last);
      const d = Math.max(s.pos.distanceTo(cam), 1), px = (s.radius / d) * half;
      if (d > s.radius * 6 && this.behind(a.x, a.y, a.z, d)) continue;
      // Down here whoever is too far off to have a shape is not there. Those fighting, or waited for, stay in sight.
      const calm = s.fight || s.hail > 0 || s.id === this.courted ? 0 : this.low, near = (1 - calm * (1 - smoothstep(4, 9, px))) * sizeNow(s);
      if (near < 0.02) continue;
      const q = this.fleets.get(`${s.cls}/${s.faction}/${s.variant}`)!;
      q1.copy(s.own);
      if (s.body) q1.premultiply(s.body.quat);
      const dim = s.adrift ? this.prizes.flicker(s, this.clock) : 1, hail = (s.hail > 0 && Math.sin(s.hail * 14) > 0 ? 3 : 1) * dim, lit = (s.thrust * (s.going ? 1 + s.flash * 2 : 1) + 0.04) * dim;
      if (px > 0.8 && s.here > 0.02) {
        // Warping ships stretch along their course. Those coming down to land only dwindle.
        const z = s.here < 1 ? (s.job === 'climb' && s.leg < 0 ? s.here : 1 + (1 - s.here) * 7) : 1;
        m4.compose(a, q1, z === 1 && near === 1 ? one : scale.set(s.here, s.here, z).multiplyScalar(near));
        this.hull(q, s.cls, px, m4, Math.min(lit, 2.5), hail, (s.seed % 997) / 997, 1 - s.hull / s.hullMax);
      }
      // Far away the engines and lamps are all there is to see.
      b.set(0, 0, 1).applyQuaternion(q1);
      const [R, G, B] = q.hot;
      const e = s.shape.engines, many = px > 12 ? e.length : 1, k = lit * s.here * near * (1 - calm * 0.75 * (1 - 0.5 * this.dark));
      for (let i = 0; i < many; i++) {
        const g = e[i]!, r = many === 1 && e.length > 1 ? g[3] * 1.8 : g[3];
        if (many === 1 && e.length > 1) c.set(0, 0, g[2]); else c.set(g[0], g[1], g[2]);
        c.applyQuaternion(q1).add(a);
        fx.add(c.x, c.y, c.z, r * (5.5 - 3 * calm), R * k * 3.4, G * k * 3.4, B * k * 3.4);
        if (px > 3 && k > 0.12) fx.add(c.x, c.y, c.z, r * 0.95, R * k * 5, G * k * 5, B * k * 5, 0, b.x, b.y, b.z, r * (4 + (16 - 12 * calm) * Math.min(k, 1.6)));
      }
      const nav = s.shape.navs, m = px > 5 ? nav.length : Math.min(nav.length, 3);
      for (let i = 0; i < m; i++) {
        const l = nav[i]!, w = 5 * s.here * hail * near * (1 - calm * (1 - 0.45 * this.dark));
        if (w < 0.05) continue;
        c.set(l.p[0], l.p[1], l.p[2]).applyQuaternion(q1).add(a);
        const bl = l.blink > 0 && calm < 0.5 ? Math.floor(l.blink) + ((l.blink + (s.seed % 89) / 89) % 1) * 0.98 + 0.01 : 0;
        fx.add(c.x, c.y, c.z, l.size * 1.3, l.c[0] * w, l.c[1] * w, l.c[2] * w, bl);
      }
      if (s.job !== 'form' || s.cls !== 'interceptor') this.torch(a, s.vel, d, half, s.here * (1 - calm), q.hot, s.rail ? 0.55 + ((s.seed >>> 8) % 100) / 120 : 0.8, s.fight ? 260 : s.job === 'cruise' || s.job === 'form' ? 1100 : 16e3);
    }
    if (this.home) for (const r of this.routes) this.lanes(r, half, dt);
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i]!;
      s.t += dt / 0.9;
      if (s.t >= 1) { this.sparks.splice(i, 1); continue; }
      const k = Math.pow(1 - s.t, 3) * (1 - 0.97 * this.low), g = s.size * (0.5 + s.t);
      s.p.addScaledVector(s.v, dt);
      a.copy(s.p).sub(this.last);
      fx.add(a.x, a.y, a.z, g, 7 * k, 9 * k, 14 * k);
      fx.add(a.x, a.y, a.z, g * 0.06, 5 * k, 7 * k, 14 * k, 0, -s.d.x, -s.d.y, -s.d.z, s.size * 9 * (0.3 + s.t));
    }
    fx.flush();
    // Send only what is in use: these buffers are sized for rush hour.
    for (const k of ['aA', 'aC', 'aD']) sent(fx.mesh.geometry.getAttribute(k) as THREE.InstancedBufferAttribute, fx.n);
    for (const q of this.fleets.values()) {
      q.mesh.count = q.n;
      q.low.count = q.nLow;
      q.mesh.visible = q.n > 0;
      q.low.visible = q.nLow > 0;
      if (q.n) { sent(q.mesh.instanceMatrix, q.n); sent(q.inst, q.n); }
      if (q.nLow) { sent(q.low.instanceMatrix, q.nLow); sent(q.instLow, q.nLow); }
    }
    for (const q of this.minis.values()) {
      q.mesh.count = q.n;
      q.mesh.visible = q.n > 0;
      if (q.n) { sent(q.mesh.instanceMatrix, q.n); sent(q.inst, q.n); }
    }
  }

  /** Well outside the view, with room for a quick turn of the head. */
  private behind(x: number, y: number, z: number, d: number) {
    return (x - eye.x) * ahead.x + (y - eye.y) * ahead.y + (z - eye.z) * ahead.z < d * 0.3;
  }
  /** Adds one ship at the level of detail its size on screen deserves. */
  private hull(q: Fleet, cls: ShipClass, px: number, m: THREE.Matrix4, lit: number, hail: number, seed: number, burnt = 0) {
    if (px < 12) {
      const t = this.mini(cls);
      if (t.n >= MINIS) return;
      t.mesh.setMatrixAt(t.n, m);
      t.inst.setXYZW(t.n++, lit, hail, seed, burnt);
    } else {
      const lo = px < 55, i = lo ? q.nLow : q.n;
      if (i >= CAP) return;
      (lo ? q.low : q.mesh).setMatrixAt(i, m);
      (lo ? q.instLow : q.inst).setXYZW(i, lit, hail, seed, burnt);
      if (lo) q.nLow++; else q.n++;
    }
  }
  /** One route's worth of timetable, as seen from here. */
  private lanes(r: Route, half: number, dt: number) {
    const L = this.last, far = r.at.distanceTo(L) - r.reach;
    if (far > SIGHT || (r.body && r.body !== this.world.nearest)) return;
    if (!r.lane) { if (this.built) return; this.built = true; r.lane = r.make!(); r.make = null; }
    const l = r.lane, body = l.body, close = far < HAND && this.pv.length() < 6e3;
    for (const s of l.ships) {
      if (s.held) continue;
      l.place(s, this.clock);
      a.set(spot.x, spot.y, spot.z);
      f.set(spot.vx, spot.vy, spot.vz);
      if (body) { a.applyQuaternion(body.quat).add(body.pos); f.applyQuaternion(body.quat); }
      a.sub(L);
      if (close && spot.w > 0.95 && a.lengthSq() < HAND * HAND) this.due.push([l, s]);
      const d = Math.max(a.distanceTo(eye), 1), here = spot.w, now = here > 0.5 ? 1 : 0;
      if (s.was !== now) {
        // Into warp, or out of it.
        if (s.was >= 0 && dt > 0 && d < 160e3) this.sparks.push({ p: a.clone().add(L), d: f.clone().normalize(), v: ZERO, t: 0, size: 1100 });
        s.was = now;
      }
      if (here < 0.02 || this.behind(a.x, a.y, a.z, d)) continue;
      const q = this.fleets.get(`${s.cls}/${this.home!.id}/${s.variant}`), size = q?.hull.radius ?? 100, px = (size / d) * half;
      const near = 1 - this.low * (1 - smoothstep(4, 9, px));
      if (near < 0.02) continue;
      if (px > 0.8 && q) {
        up.copy(l.up);
        if (body) up.applyQuaternion(body.quat);
        tz.copy(f).normalize().negate();
        tx.copy(up).cross(tz).normalize();
        m4.makeBasis(tx, ty.copy(tz).cross(tx), tz).setPosition(a);
        if (here < 1) m4.scale(scale.set(here, here, 1 + (1 - here) * 7));
        if (near < 1) m4.scale(scale.setScalar(near));
        this.hull(q, s.cls, px, m4, 0.8, 1, (s.seed % 997) / 997);
      }
      this.torch(a, f, d, half, here * (1 - this.low), HOT[this.home!.style], 0.55 + ((s.seed >>> 8) % 100) / 120);
    }
  }
  /** The light a lane ship is known by from far off: held to a few pixels, fading with distance, drawn out along its course. */
  private torch(at: THREE.Vector3, v: THREE.Vector3, d: number, half: number, here: number, [r, g, b]: Fleet['hot'], own = 1, most = 16e3) {
    const sp = v.length(), near = smoothstep(1500, 6000, d), k = 5.5 * own * this.dusk * here * near * Math.min(1, Math.pow(12e3 / d, 0.4));
    if (k < 0.02 || sp < 25) return;
    // Lamps toward us, engines away.
    const front = smoothstep(0.05, 0.6, (v.x * (eye.x - at.x) + v.y * (eye.y - at.y) + v.z * (eye.z - at.z)) / (sp * d)), R = r + (1 - r) * front, G = g + (0.92 - g) * front, B = b + (0.78 - b) * front, fine = (d * 3.4) / half, w = Math.max(30, fine), far = smoothstep(2500, 26e3, d);
    if (d < 9e5) this.fx.add(at.x, at.y, at.z, w, R * k, G * k, B * k);
    // A few seconds of wake. Strung together these are what makes a lane a river.
    const len = clamp(sp * (2.5 + 3 * far), (d * 8) / half, most), j = k * (0.45 + 1.15 * far);
    this.fx.add(at.x, at.y, at.z, Math.max(fine * 0.9, 12), r * j, g * j, b * j, 0, -v.x / sp, -v.y / sp, -v.z / sp, len);
  }

  // ------------------------------------------------------------ fighting, with traffic-war.ts

  get homeId() { return this.home?.id ?? -1; }
  /** Everything a shot could hit but the player, for Ordnance.update. */
  bodies(): readonly Body[] {
    const out = this.targets;
    out.length = 0;
    for (const s of this.ships) if (!s.dead && !s.hidden && s.here > 0.5) out.push(s);
    for (const h of this.halls) if (h.pos.distanceTo(this.last) < 25e3) out.push(h);
    return out;
  }
  /** Has shapes ready before they are needed: each takes up to a twentieth of a second to make. */
  prepare(faction: number, classes: ShipClass[]) {
    for (const c of classes) this.larder.push([c, faction, c === 'capital' ? 1 : 0]);
  }
  /** Damage from anybody to any ship here. Shields, then hull, then the end. Draws its own sparks. */
  hurt(id: string, damage: number, by: string, point?: THREE.Vector3, kind?: ShotKind) { this.war.hurt(id, damage, by, point, kind); }
  /** Raiders who are busy with somebody else, and would not mind the player as well. */
  sour(ids: readonly string[]) { for (const id of ids) { const s = this.ship(id); if (s) s.hostile = true; } }
  /** Leaves a ship limping about in the open with no way out: bait, or somebody to rescue. Let go, it warps out. */
  strand(id: string, on: boolean) { const s = this.ship(id), f = s?.fight; if (!f) return; f.stuck = on; if (!on) { f.mode = 'flee'; f.prey = null; f.foe = null; f.t = 6; } }
  /** Picks a quarrel with somebody without having to hit them. */
  provoke(id: string) { const s = this.ships.find((q) => q.id === id); if (s) this.war.provoke(s); }

  // ------------------------------------------------------------ stopping ships and taking them, with traffic-prize.ts

  private ship(id: string) { return this.ships.find((q) => q.id === id && !q.dead); }
  /** Tells a ship to stop and wait, or lets it go again. False if it cannot: gone, warping out, or in dock. */
  heave(id: string, on: boolean): boolean { const s = this.ship(id); return !!s && this.prizes.heave(s, on); }
  /** Has a ship leave its dock at once. */
  launch(s: Ship) { this.prizes.launch(s); }
  /** Pins a ship still and level for docking. Let go, it stays stopped if it was, and flies on if it was not. */
  hold(id: string, on: boolean): boolean { const s = this.ship(id); return !!s && this.prizes.hold(s, on); }
  /** Out of the picture while the player walks around inside it. */
  hide(id: string, on: boolean) { const s = this.ship(id); if (s) s.hidden = on; }
  /** Shoots a ship's engines out from under it without having to shoot. */
  cripple(id: string): boolean { const s = this.ship(id); return !!s && !s.adrift && (this.prizes.cripple(s), true); }
  /** The player has gone aboard uninvited. Whoever cares about that and can see it will now care. */
  trespass(id: string) { const s = this.ship(id); if (s) this.war.trespass(s); }
  /** Has ships wait somewhere other than where they came in. */
  gather(ids: string[], at: THREE.Vector3) { for (const id of ids) { const f = this.ship(id)?.fight; if (f) { f.at.copy(at); f.camp = true; } } }
  /** Gone, with no fuss: the player is flying it now. */
  remove(id: string) { const s = this.ship(id); if (s) { s.dead = true; this.drop(s); } }
  /** The end of one, as if the player had shot it down. */
  slay(id: string) { const s = this.ship(id); if (s && !s.held) this.war.kill(s, 'player'); }
  /** Blows up, on purpose and to nobody's credit. */
  scuttle(id: string) { const s = this.ship(id); if (s) { s.dead = true; this.wreck(s); } }
  crewOf(c: Contact): number { return crewOf(c); }
  manifest(c: Contact) { return manifest(c); }

  /** Somebody to fly beside the player's own great ship until told otherwise. `ward` is their place, in its axes. */
  escort(cls: ShipClass, ward: THREE.Vector3, name: string, kind: string, warp: boolean, mine = false): Contact {
    const C = (mine ? this.wing : this.charge)!, s = this.spawn(cls, 'guard', a.copy(ward).applyQuaternion(C.quat).add(C.pos), null, -2, { variant: cls === 'capital' ? 1 : 0, must: true })!;
    s.ward = ward.clone(); s.offset.copy(ward); s.own.copy(C.quat); s.name = name; s.kind = kind; s.wingman = mine;
    this.export(s);
    if (warp) { s.here = 0; this.spark(s, f.set(0, 0, -1).applyQuaternion(C.quat).clone()); }
    return s;
  }
  /** These have finished: they go home by themselves. */
  dismiss(ids: readonly string[]) { for (const id of ids) { const s = this.ship(id); if (!s?.ward) continue; s.ward = null; s.fight = null; s.hostile = false; s.job = 'leave'; s.age = 0; s.goal.set(0, 0, -1).applyQuaternion(s.own); } }
  /** A party off on business of its own: out of the doors, into line, and away. */
  sortie(classes: readonly ShipClass[], at: THREE.Vector3, way: THREE.Vector3) {
    const side = V().set(0, 1, 0).cross(way).normalize();
    classes.forEach((cls, i) => {
      const k = Math.ceil(i / 2) * (i % 2 ? 1 : -1), s = this.spawn(cls, 'leave', at.clone().addScaledVector(side, k * 130).addScaledVector(way, -Math.abs(k) * 90), null, -2, { variant: 0, must: true })!;
      s.kind = 'Of your legions'; s.goal.copy(way); s.v.copy(way).multiplyScalar(160); this.face(s, way, 1); this.export(s);
    });
  }
  /** Beside its charge, or on the way back there. Worked out in the charge's own axes, so that it neither lags nor cuts corners. */
  private keep(s: Ship, dt: number) {
    const C = s.wingman ? this.wing : this.charge;
    if (!C) { s.ward = null; s.job = 'leave'; s.age = 0; s.goal.set(0, 0, -1).applyQuaternion(s.own); return; }
    this.axes(s, null);
    s.job = 'guard'; s.age += dt;
    const go = a.copy(s.ward!).sub(s.offset), d = go.length(), v = Math.min(d * 0.5, s.cls === 'capital' ? 160 : 420);
    if (d > 60e3) { s.offset.copy(s.ward!); go.set(0, 0, 0); }
    else if (d > 0.01) { go.multiplyScalar(v / d); s.offset.addScaledVector(go, dt); }
    if (C.ball) {
      // Over the horizon of the thing, not through it.
      b.copy(C.ball.centre).sub(C.pos).applyQuaternion(q1.copy(C.quat).invert()); c.copy(s.offset).sub(b);
      const r = c.length(), least = C.ball.r + s.radius + 250;
      if (r < least) s.offset.addScaledVector(c, (least - r) / Math.max(r, 1));
    }
    const sway = s.cls === 'capital' ? 0 : 6;
    s.p.copy(s.offset).add(c.set(Math.sin(s.age * 0.31 + s.seed), Math.sin(s.age * 0.43 + s.seed * 2), 0).multiplyScalar(sway)).applyQuaternion(C.quat).add(C.pos);
    s.v.copy(go).applyQuaternion(C.quat);
    if (v > 40) this.face(s, f.copy(s.v).normalize(), damp(1.5, dt)); else s.own.slerp(C.quat, damp(1.2, dt));
    s.v.add(C.vel);
    s.thrust += (saturate(0.3 + C.vel.length() / 3000 + v / 500) - s.thrust) * damp(1, dt);
  }
  /** After a fight: carries on from where it is. */
  rejoin(s: Ship) {
    const C = s.wingman ? this.wing : this.charge;
    this.axes(s, null);
    s.job = 'guard'; s.age = 0;
    if (C) s.offset.copy(s.p).sub(C.pos).applyQuaternion(q1.copy(C.quat).invert());
  }
  /** Nobody flies through the ball. */
  private fend(s: Ship) {
    const B = this.charge!.ball!, need = B.r + s.radius + 60;
    this.export(s);
    const d = a.copy(s.pos).sub(B.centre).length();
    if (d > need || d < 1) return;
    a.divideScalar(d);
    if (s.body) a.applyQuaternion(q1.copy(s.body.quat).invert());
    s.p.addScaledVector(a, Math.min(need - d, 120));
    const into = s.v.dot(a);
    if (into < 0) s.v.addScaledVector(a, -into);
  }

  /** Drops every quarrel with the player. Battles between others go on. */
  calm() { this.war.calm(); }
  /** Whether anybody respectable is near enough to hear a call for help. */
  heard(p: THREE.Vector3) {
    if (this.stations.some((s) => s.pos.distanceTo(p) < 60e3)) return true;
    const n = this.world.nearest;
    return !!n.terrain && (n.terrain.cityWorld || n.terrain.cities.length > 0) && p.distanceTo(n.pos) < n.def.radius * 1.5;
  }

  /** Everybody with a quarrel with the player, to be put back with `restore` when the scene has been started over. */
  carry(): Carried[] {
    return this.ships.filter((s) => s.hostile && s.fight && !s.dead && !s.going && !this.prizes.stopped(s)).map((s) => ({ id: s.id, cls: s.cls, faction: s.faction, variant: s.variant, seed: s.seed, name: s.name, title: s.title, wanted: s.wanted, hull: s.hull, shield: s.shield, skill: s.skill, pos: s.pos.clone(), vel: s.vel.clone(), quat: s.quat.clone() }));
  }
  restore(list: readonly Carried[]) {
    for (const o of list) {
      const s = this.spawn(o.cls, 'leave', o.pos.clone(), null, o.faction, { variant: o.variant, seed: o.seed, id: `c${o.id}`, must: true })!;
      s.name = o.name; s.title = o.title; s.wanted = o.wanted; s.v.copy(o.vel); s.own.copy(o.quat);
      this.export(s);
      this.war.enlist(s, 'player', true); this.war.train(s, (o.skill ?? 1) as Skill);
      s.hull = Math.min(s.hullMax, o.hull); s.shield = Math.min(s.shieldMax, o.shield); s.hostile = true;
    }
  }
  /** Everybody with a gun, for one reason, at once. How many that was. */
  uproar(reach: number) { return this.war.uproar(reach); }

  /** Brings people here on purpose. They stay until it is settled one way or the other. */
  raise(o: Party): Contact[] {
    const out: Contact[] = [], me = this.player, rng = this.rng, n = this.world.nearest;
    let busy = 0;
    for (const s of this.ships) if (s.fight) busy++;
    a.copy(o.against === 'player' ? me.pos : o.at).sub(o.at);
    const way = a.length() > 50 ? a.normalize().clone() : this.randomDir(a).clone(), side = V().set(0, 1, 0).cross(way);
    if (side.lengthSq() < 0.01) side.set(1, 0, 0);
    side.normalize();
    const top = way.clone().cross(side).negate();
    o.classes.forEach((cls, i) => {
      if (busy + i >= FIGHTERS) return;
      const k = Math.ceil(i / 2) * (i % 2 ? 1 : -1), gap = cls === 'capital' ? 1300 : cls === 'gunship' ? 260 : 110;
      const p = o.at.clone().addScaledVector(side, k * gap).addScaledVector(way, -Math.abs(k) * gap * 0.6).addScaledVector(top, rng.range(-0.4, 0.4) * gap);
      if (n.terrain) { a.copy(p).sub(n.pos); const h = a.length(), least = n.def.radius + 1400 + (cls === 'capital' ? 1500 : 0); if (h < least) { this.world.nearest.toLocal(p, b).normalize(); const land = n.terrain.height(b.x, b.y, b.z); p.addScaledVector(a.divideScalar(h), Math.max(0, least + Math.max(land, 0) - 800 - h)); } }
      const s = this.spawn(cls, 'leave', p, null, o.faction, { variant: cls === 'capital' ? 1 : 0, must: true })!;
      if (o.name && i === 0) s.name = o.name;
      if (i === 0 && (o.title || (o.faction === PIRATES && o.wanted))) s.title = o.title ?? `${rng.pick(NICK)} ${rng.pick(KNACK)}`;
      s.wanted = i === 0 ? o.wanted ?? 0 : 0;
      if (o.from === 'here' || o.hold) { this.face(s, way, 1); s.v.copy(way).multiplyScalar(60); } else this.warpIn(s, way);
      this.export(s);
      const f = this.war.enlist(s, o.against, true);
      if (o.skill) this.war.train(s, o.skill[i ? 1 : 0]);
      f.at.copy(o.at);
      if (o.hold) f.mode = 'hold';
      s.hostile = o.against === 'player';
      if (o.against === 'player' || cls === 'capital' || cls === 'gunship') this.wrecks.ready(this.fleet(cls, o.faction, s.variant), this.skin(o.faction).u);
      out.push(s);
    });
    return out;
  }

  /**
   * Two fleets meet. While the player is far away it stays undecided, so there is something left to
   * arrive at. Shoot at one side and that side takes note.
   */
  skirmish(x: number, y: number, at: THREE.Vector3, size: 1 | 2 | 3): Skirmish {
    const list: ShipClass[] = [...Array<ShipClass>(size - 1).fill('capital'), ...Array<ShipClass>(size).fill('gunship'), ...Array<ShipClass>(2 + size * 2).fill('interceptor')];
    const line = this.randomDir(V(), 0.15).clone(), apart = size > 1 ? 2100 : 1300;
    if (this.world.nearest.def.radius * 1.7 > at.distanceTo(this.world.nearest.pos)) { b.copy(at).sub(this.world.nearest.pos).normalize(); line.addScaledVector(b, -line.dot(b)).normalize(); }
    const sides = [x, y].map((faction, i) => {
      const w = i ? 1 : -1, back = (cls: ShipClass) => (cls === 'capital' ? 1 : cls === 'gunship' ? 0.62 : 0.4);
      return (['capital', 'gunship', 'interceptor'] as const).flatMap((cls) => { const q = list.filter((c_) => c_ === cls); return q.length ? (this.raise({ faction, classes: q, at: at.clone().addScaledVector(line, w * apart * back(cls)), from: at.distanceTo(this.last) < 30e3 ? 'warp' : 'here', against: i ? x : y }) as Ship[]) : []; });
    }) as [Ship[], Ship[]];
    const battle: Battle = { sides: [x, y], at: at.clone(), ships: sides, full: sides.map((l) => l.reduce((n, s) => n + s.hull + s.shield * 0.3, 0)) as [number, number], won: null };
    sides.forEach((l, i) => l.forEach((s) => { s.fight!.battle = battle; f.copy(line).multiplyScalar(i ? -1 : 1); s.v.copy(f).multiplyScalar(s.v.length()); this.face(s, f, 1); }));
    this.war.battles.push(battle);
    return { ids: sides.flat().map((s) => s.id), left: () => sides.map((l) => l.filter((s) => this.war.fit(s) && s.fight?.mode !== 'flee').length) as [number, number], over: () => battle.won };
  }

  /** Takes a ship off whatever it was doing, timetable and all, and leaves it flying free. */
  detach(s: Ship) {
    // Its place on the timetable stays taken: nobody comes back from this by the next sailing.
    s.rail = null; s.lane = null; s.leader = null; s.slot = -1;
    if (this.guard === s) this.guard = null;
    for (const o of this.ships) if (o.leader === s) { o.leader = null; o.job = 'leave'; o.age = 0; }
    s.top = TOP[s.cls]; s.accel = ACC[s.cls];
  }
  /** Near a world a fight turns with it, as the pilot does. */
  frame(s: Ship) {
    const n = this.world.nearest, body = s.pos.distanceTo(n.pos) < n.def.radius * (s.body === n ? 1.75 : 1.7) ? n : null;
    this.axes(s, body);
  }
  /** The last word on hills and stations, for when steering was not enough. */
  solid(s: Ship) {
    const B = s.body;
    if (B?.terrain && this.groundTurn % 9 === s.seed % 9) {
      const h = (k: number) => { a.copy(s.p).addScaledVector(s.v, k).normalize(); return B.terrain!.height(a.x, a.y, a.z); };
      s.ground = Math.max(h(0), h(1.2), h(3), B.def.ocean ? 0 : -1e9);
    }
    if (B) {
      const r = s.p.length(), least = B.def.radius + s.ground + s.radius * 0.7 + 25;
      if (B.terrain && r < least) { a.copy(s.p).divideScalar(r); s.p.addScaledVector(a, Math.min(least - r, 6)); const d = s.v.dot(a); if (d < 0) s.v.addScaledVector(a, -d); }
    } else for (const h of this.halls) {
      if (s.p.distanceTo(h.pos) > h.radius + s.radius) continue;
      const g = h.gap(s.p) - s.radius * 0.6;
      if (g < 12) s.p.addScaledVector(a.copy(s.p).sub(h.pos).normalize(), Math.min(12 - g, 5));
    }
  }
  /** Puts a ship in the axes of a world, or of none. */
  axes(s: Ship, body: PlanetBody | null) {
    if (s.body === body) return;
    if (s.body) s.own.premultiply(s.body.quat);
    this.reframe(s, body);
  }
  /** Has the shapes and shader for its end ready, so that it does not stutter when it comes. */
  brace(s: Ship) { if (s.radius > 20) this.wrecks.ready(this.fleet(s.cls, s.faction, s.variant), this.skin(s.faction).u); }
  /** Out of the sky and into pieces, after `spin` seconds of going round. */
  wreck(s: Ship, spin = 0) {
    const i = this.contacts.indexOf(s), j = this.ships.indexOf(s);
    if (i >= 0) this.contacts.splice(i, 1);
    if (j >= 0) this.ships.splice(j, 1);
    if (this.guard === s) this.guard = null;
    for (const o of this.ships) if (o.leader === s) { o.leader = null; o.job = 'leave'; o.age = 0; }
    if (s.radius > 20 || spin || (s.hostile && s.pos.distanceTo(this.last) < 9e3)) this.wrecks.add(s, this.fleet(s.cls, s.faction, s.variant), this.skin(s.faction).u, this.ordnance, spin);
    else this.ordnance?.explode(s.pos, s.vel, s.radius * 0.85);
  }

  dispose() {
    this.wrecks.dispose();
    for (const q of this.minis.values()) { q.mesh.geometry.dispose(); q.mesh.dispose(); }
    for (const q of this.fleets.values()) for (const m of [q.mesh, q.low]) { m.geometry.dispose(); m.dispose(); }
    for (const s of this.skins.values()) s.mat.dispose();
    this.fx.dispose();
    this.world.scene.remove(this.group);
    this.world.fx.remove(this.fxGroup);
    this.ships.length = this.contacts.length = 0;
  }
}
