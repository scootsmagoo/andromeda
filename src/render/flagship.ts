import * as THREE from 'three';
import { shadowMatrix } from './depth';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import type { StationKind } from '../universe/civ';
import type { Relic } from '../universe/lost';
import type { Post } from '../universe/keepers';
import { Armada, Citadel, EVIL, YARD } from './citadel';
import { Deep, GATE, type FleetShip } from './deep';
import { Legion } from './legion';
import { Academy, Barracks, Mile, Refectory } from './evil-decks';
import { GunWorks, Trophies } from './evil-upper';
import { WarBridge } from './evil-bridge';
import { Mess, Quarters, STREET, School, Street } from './flagship-decks';
import { BRIDGE, DECK, GARDEN, LENGTH, REACTOR, ShipHull } from './flagship-hull';
import type { Floor, P3, Room } from './flagship-rooms';
import { Bridge, CHAIR, EAVES, Garden, Reactor, UPPER } from './flagship-upper';
import { buildHull } from './hulls';
import { SlowWork } from './life';
import { DEPTH_GLSL } from './shaders/common';
import type { Dock } from './station';
import { CON, Deck as HallDeck, FLOORS, HALL, PADS, blobMesh, type Block, type Walk } from './stationdeck';
import { FLOODS, Floating, Glints, K, Kit, Signs, hullMaterial, hullUniforms, planetshine, type HullUniforms, type Livery } from './stationkit';
import type { World } from './world';

/** A stretch to walk, or a place to be. */
export interface Stroll { pos: THREE.Vector3; dir: THREE.Vector3; length: number; post?: string; sit?: boolean }
/** Anything with a floor to walk on and pads to land on, in its own axes: a station, or a ship big enough to be one. */
export interface Deck {
  /** Metres a second a second, where it is not what ships and stations have. */ readonly gravity?: number;
  /** Metres over the floor a jetpack may take somebody, if that is not the nine of an ordinary room. */ readonly lofty?: number;
  /** Height of water deep enough to swim in, own axes. It has to be 0, as that is where swimming thinks the top is. */ readonly sea?: number;
  readonly def: { id: string; name: string; kind: StationKind | 'flagship'; faction: number; seed: number; planet: number; pos: [number, number, number]; radius: number };
  /** System space. A ship's change every frame. */
  readonly pos: THREE.Vector3;
  readonly quat: THREE.Quaternion;
  readonly radius: number;
  readonly side: number;
  readonly offset: THREE.Vector3;
  readonly docks: Dock[];
  /** A great ball it sits on top of, for small ships to go round rather than through. */
  bulk?: { at: THREE.Vector3; r: number };
  readonly slots: Dock[];
  readonly berths: { pos: THREE.Vector3; dir: THREE.Vector3 }[];
  readonly approach: THREE.Vector3;
  readonly walks: Stroll[];
  /** Keepers of counters, where there are any. Empty until the decks are built. */
  readonly posts?: Post<THREE.Vector3>[];
  readonly ready: boolean;
  guest: THREE.Vector3 | null;
  toLocal(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3;
  toWorld(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3;
  floor(x: number, y: number, z: number): number | null;
  collide(p: THREE.Vector3, r: number): void;
  /** Underside of whatever is over a point, or Infinity under open sky. Below the point itself when it is inside the roof. */
  ceiling(x: number, y: number, z: number): number;
  clearance(at: THREE.Vector3): number;
  /** Whether a shot stops here: inside something, and exactly inside it, whatever a walker would make of that. */
  stops?(p: THREE.Vector3): boolean;
  sheltered(p: THREE.Vector3): boolean;
  update(dt: number, time: number, cam: THREE.Vector3): void;
  dispose(): void;
}

export type Zone = 'decks' | 'bridge' | 'garden' | 'engine' | 'citadel' | 'armada';
export interface HelmInput { /** -1 left to 1 right. */ yaw: number; /** -1 down to 1 up. */ pitch: number; /** Where the lever stands: -0.15 astern to 1 full ahead. */ throttle: number }
export interface HelmLimits { speed?: number; accel?: number; yaw?: number; pitch?: number; /** How much quicker than a mile of ship she answers. */ snap?: number }
export interface LiftStop { name: string; pos: THREE.Vector3; face: THREE.Vector3; zone: Zone }

const CLEAR = 2.65, BUILD = 200e3, DECKS = 14e3, DROP = 700e3;
const LIVERY: Livery = { style: 'clean', main: [0.4, 0.385, 0.36], alt: [0.15, 0.16, 0.18], trim: [0.25, 0.085, 0.04], dark: [0.045, 0.047, 0.055], steel: [0.27, 0.27, 0.28], light: [1, 0.76, 0.46], patch: 0 };
const SHOPS = ['Noodles', 'Barber', 'Lending Library', 'Post Room', 'Tailor', 'Quartermaster', 'Last Orders', 'Toys, Mended'];
const GRIM_SHOPS = ['Boots', 'Barber', 'Records', 'Post Room', 'Tailor', 'Quartermaster', 'Canteen', 'Repairs'];
const ranksAt = new THREE.Vector3();
const ORIGIN: Record<Zone, P3> = { decks: DECK, bridge: BRIDGE, garden: GARDEN, engine: REACTOR, citadel: [0, -2400, 0], armada: [0, -2400, 1500] };
/** The parts that are under the skin of a battle moon, for ships that have one. */
const DEEP = (z: Zone | null) => z === 'citadel' || z === 'armada';
const MIST = { citadel: new THREE.Vector4(0.1, 0.052, 0.066, 0.0024), armada: new THREE.Vector4(0.07, 0.078, 0.1, 0.0014) };
const tmp = new THREE.Vector3(), e1 = new THREE.Vector3(), qi = new THREE.Quaternion(), q1 = new THREE.Quaternion();
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
const v3 = (p: P3) => new THREE.Vector3(...p);

interface Level { zone: Zone; o: P3; floors: Floor[]; blocks: Block[]; box: THREE.Box3 }
interface Cabin { zone: Zone; mesh: THREE.Mesh[]; u: HullUniforms; from: THREE.Box3 }

/** The Sovereign: a command ship 1650 m long with a town inside. Bow toward -Z. */
export class Flagship implements Deck {
  readonly pos: THREE.Vector3;
  readonly quat = new THREE.Quaternion();
  readonly vel = new THREE.Vector3();
  readonly radius = LENGTH / 2 + 25;
  readonly side = 1;
  readonly offset = v3(DECK);
  readonly docks: Dock[] = [];
  bulk?: { at: THREE.Vector3; r: number };
  readonly slots: Dock[] = [];
  readonly berths: { pos: THREE.Vector3; dir: THREE.Vector3 }[] = [];
  readonly approach = v3(DECK).add(new THREE.Vector3(0, 15, 1500));
  /** Everywhere somebody might stand or stroll in the zone the camera is in. Changes with `zone`. */
  readonly walks: Stroll[] = [];
  /** The deck chief and the ship's armoury, both in the hangar. */
  readonly posts: Post<THREE.Vector3>[] = [];
  guest: THREE.Vector3 | null = null;
  /** Which part of the ship the camera is in. Only lifts lead from one to another. */
  zone: Zone = 'decks';
  /** Named stops, and every lift door there is (a stop, or marked for one). Ship axes. */
  readonly lifts: LiftStop[] = [];
  readonly calls: { pos: THREE.Vector3; to?: string; zone: Zone }[] = [];
  /** Captain's chair: where to stand to use it, which way it looks, and the eye of whoever sits in it. */
  readonly chairPos = v3(BRIDGE).add(v3(CHAIR)).add(new THREE.Vector3(0, 0, 1.3));
  readonly chairFace = new THREE.Vector3(0, 0, -1);
  readonly bridgeEye = v3(BRIDGE).add(v3(CHAIR)).add(new THREE.Vector3(0, 1.32, -0.05));
  readonly chase = { dist: 2300, height: 640 };
  /** Middles of the batteries, and every muzzle. Ship axes. */
  readonly turrets: THREE.Vector3[] = [];
  readonly guns: THREE.Vector3[] = [];
  readonly bays: { pos: THREE.Vector3; dir: THREE.Vector3 }[] = [];
  /** Give her a city: set it when she carries a battle moon, before or after her decks are built. */
  citadel = false;
  /** Every ship in the armada, two of each, ready to go. Mark one `out` to take it off the deck. */
  readonly fleet: FleetShip[] = [];
  /** Where to stand to give orders, by the war table on the balcony, and where to stand to sit on the throne, which faces `throne.face`. */
  muster: THREE.Vector3 | null = null;
  throne: { pos: THREE.Vector3; seat: THREE.Vector3; face: THREE.Vector3 } | null = null;
  /** Middle of the open blast doors, and the way out through them. */
  sally: { pos: THREE.Vector3; dir: THREE.Vector3 } | null = null;
  engines = 5;
  speed = 0;
  throttle = 0;
  /** 0 whole to 1 wreck: dead windows, scorched plates, fires. */
  damage = 0;
  /** Ship's time, 0 to 24. Street and garden lights follow it. */
  hour = 12;

  private spool = 0;
  private yawRate = 0;
  private pitchRate = 0;
  private bank = 0;
  private group: Floating;
  private fx: Floating;
  private inv = new THREE.Quaternion();
  private work = new SlowWork();
  private stage = 0;
  private hull: ShipHull | null = null;
  private u: HullUniforms;
  private signs: Signs | null = null;
  private lights: Glints;
  private flames: Glints;
  private mainMesh: THREE.Mesh[] = [];
  private midMesh: THREE.Mesh[] = [];
  private nearMesh: THREE.Mesh[] = [];
  private hall: THREE.Object3D[] = [];
  private covers: { hall: THREE.Mesh; bridge: THREE.Mesh; garden: THREE.Mesh } | null = null;
  private cabins: Cabin[] = [];
  private levels = new Map<Zone, Level>();
  private strolls: Record<Zone, Stroll[]> = { decks: [], bridge: [], garden: [], engine: [], citadel: [], armada: [] };
  private halls = new Map<Zone, Deep>();
  private dug = false;
  /** What the decks above were furnished for: a family, or the other thing. */
  private grim = false;
  /** Pieces of worlds, for the gallery. Set with `show`. */
  private relics: readonly Relic[] = [];
  private guard: { root: THREE.Group; legion: Legion } | null = null;
  private force: THREE.Mesh | null = null;
  private rays: THREE.Mesh | null = null;
  private curtain: THREE.Mesh | null = null;
  private glass: THREE.Mesh | null = null;
  private guestBlob: THREE.Mesh | null = null;
  private trash: { dispose(): void }[] = [];
  private shade: { t: THREE.WebGLRenderTarget; sc: THREE.Scene; cam: THREE.OrthographicCamera; sun: THREE.Vector3; at: number } | null = null;
  private time = { value: 0 };
  private shineDir = new THREE.Vector3();
  private lastFrame = -1;
  private dead = false;
  private left = 0;

  constructor(private world: World, readonly def: Deck['def']) {
    this.pos = new THREE.Vector3(...def.pos);
    this.u = hullUniforms(world.tex.detail, LIVERY, null);
    this.u.uTime = this.time;
    (this.u.uDeck!.value as THREE.Vector3).copy(this.offset);
    PADS.slice(0, 2).forEach(([x, z]) => this.docks.push({ pos: new THREE.Vector3(x, CLEAR, z).add(this.offset), quat: new THREE.Quaternion() }));
    this.lights = new Glints(256, world.pipe.depthUniforms, this.time);
    this.flames = new Glints(128, world.pipe.depthUniforms, this.time);
    this.group = new Floating(world, this.pos);
    this.fx = new Floating(world, this.pos);
    this.fx.add(this.lights.mesh, this.flames.mesh);
    world.scene.add(this.group);
    world.fx.add(this.fx);
  }

  /** True once there is a hangar to stand in. */
  /** Somebody is at the helm, and may get out of the chair, however far off the picture is taken from. */ manned = false;
  /** Whether there is anything yet to stand on at a place aboard. */
  built(p: THREE.Vector3) { if (this.complete) this.whole = true; if (this.whole) return true; for (const l of this.levels.values()) if (this.stage >= 4 && l.box.containsPoint(tmp.copy(p).sub(e1.set(...l.o)))) return true; return false; }
  private whole = false;
  get ready() { return this.stage >= 4; }
  /** The camera is in the city, and nothing of the ship above can be seen. */
  get deep() { return DEEP(this.zone); }
  /** True once every room is furnished. */
  get complete() { return this.stage >= 4 && !this.left; }

  toLocal(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 { return out.copy(p).sub(this.pos).applyQuaternion(this.inv.copy(this.quat).invert()); }
  toWorld(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 { return out.copy(p).applyQuaternion(this.quat).add(this.pos); }

  // ------------------------------------------------------------ under way

  /**
   * One step at the wheel. She answers late, leans into her turns and takes most of a minute to stop.
   * Call before `update`; whoever is aboard moves by the change in `pos` and `quat`.
   */
  helm(dt: number, input: HelmInput, limits: HelmLimits = {}) {
    const top = limits.speed ?? 900, accel = limits.accel ?? 42, health = 1 - 0.55 * clamp(this.damage, 0, 1);
    this.throttle = clamp(input.throttle, -0.15, 1);
    this.spool += (this.throttle - this.spool) * damp(0.55 * (limits.snap ?? 1), dt);
    const want = this.spool * top * health, dv = want - this.speed;
    this.speed += clamp(dv * 0.5 * (limits.snap ?? 1), -accel * 0.8, accel) * health * dt;
    const bite = 0.45 + 0.55 * smoothstep(0, 0.35, Math.abs(this.speed) / top), my = (limits.yaw ?? 0.075) * bite * health, mp = (limits.pitch ?? 0.05) * bite * health;
    this.yawRate += (-clamp(input.yaw, -1, 1) * my - this.yawRate) * damp(0.7 * (limits.snap ?? 1), dt);
    this.pitchRate += (clamp(input.pitch, -1, 1) * mp - this.pitchRate) * damp(0.7 * (limits.snap ?? 1), dt);
    // The lean is taken off before steering and put back after, so it never builds into the heading.
    this.quat.multiply(q1.setFromAxisAngle(AZ, -this.bank));
    this.quat.multiply(q1.setFromAxisAngle(AY, this.yawRate * dt)).multiply(q1.setFromAxisAngle(AX, this.pitchRate * dt));
    this.bank += ((this.yawRate / Math.max(my, 1e-4)) * 0.1 - this.bank) * damp(0.5, dt);
    this.quat.multiply(q1.setFromAxisAngle(AZ, this.bank)).normalize();
    this.vel.set(0, 0, -this.speed).applyQuaternion(this.quat);
    this.pos.addScaledVector(this.vel, dt);
  }

  // ------------------------------------------------------------ building

  private mesh(k: Kit, mat: THREE.Material, o: P3 = [0, 0, 0]): THREE.Mesh {
    const g = k.build();
    if (o[0] || o[1] || o[2]) g.translate(...o);
    const m = new THREE.Mesh(g, mat);
    m.matrixAutoUpdate = false;
    m.receiveShadow = true;
    m.onBeforeRender = this.sync;
    this.group.add(m);
    this.trash.push(g);
    return m;
  }

  private *raise(): Generator<void, void> {
    this.grim = this.citadel;
    const signs = (this.signs = new Signs(2048)), h = new ShipHull(LIVERY, signs, this.def.name, this.def.seed);
    this.u.uSign!.value = signs.tex;
    yield* h.build();
    if (this.dead) return;
    const mat = hullMaterial(this.world.lit, this.u, 'flag');
    this.trash.push(mat);
    this.mainMesh.push(this.mesh(h.main, mat));
    yield;
    this.midMesh.push(this.mesh(h.mid, mat));
    yield;
    this.nearMesh.push(this.mesh(h.detail, mat));
    yield;
    // Lit panels stand in for the rooms behind the openings until someone can see into them.
    const c = new Kit(), b = new Kit(), g = new Kit();
    c.at(...DECK, () => {
      c.glow(this.grim ? [0.72, 0.84, 1] : [1, 0.88, 0.72], 0.75).quad([-HALL.open, 0, 88], [HALL.open, 0, 88], [HALL.open, HALL.lintel, 88], [-HALL.open, HALL.lintel, 88]);
      for (let i = 0; i < 13; i++) c.glow(this.grim ? (i % 3 ? [0.72, 0.84, 1] : EVIL.light) : [1, 0.8, 0.55], i % 3 ? 0.8 : 1.3).quad([CON.x1 - 1, 0, 108 - i * 18 - 1], [CON.x1 - 1, 0, 108 - i * 18 - 17], [CON.x1 - 1, CON.h, 108 - i * 18 - 17], [CON.x1 - 1, CON.h, 108 - i * 18 - 1]);
    });
    b.at(...BRIDGE, () => b.glow([0.7, 0.85, 1], 0.5).quad([21, 0, -14], [-21, 0, -14], [-21, 11, -14], [21, 11, -14]));
    g.at(...GARDEN, () => { g.mat([0.03, 0.07, 0.02], K.leaf).sheet([-36, 1, 56], [72, 0, 0], [0, 0, -112], 12); for (let i = 0; i < 40; i++) g.glow([1, 0.75, 0.45], 7).box(Math.cos(i * 0.39) * 24, 2, Math.sin(i * 0.39) * 45, 0.8, 0.8, 0.8); });
    this.covers = { hall: this.mesh(c, mat), bridge: this.mesh(b, mat), garden: this.mesh(g, mat) };
    this.hull = h;
    h.floods.slice(0, FLOODS).forEach((f, i) => (this.u.uFloodC!.value as THREE.Vector3[])[i]!.set(...f.c));
    for (const l of h.lamps) this.lights.add(...l.p, l.size, l.c[0] * 7, l.c[1] * 7, l.c[2] * 7, l.blink);
    this.lights.flush();
    this.turrets.push(...h.turrets.map(v3));
    this.guns.push(...h.guns.map(v3));
    for (const q of h.bays) this.bays.push({ pos: v3(q.p), dir: v3(q.d).normalize() });
    this.engines = h.engines.length;
    this.panes();
    this.stage = 2;
  }

  /** The ship's own colours, or the ones she wears with a battle moon under her. */
  private get garb(): HullUniforms { return this.grim ? { ...this.u, uLight: { value: new THREE.Color(...EVIL.light) }, uTrim: { value: new THREE.Color(...EVIL.trim) } } : this.u; }

  private *furnish(): Generator<void, void> {
    const k = new Kit(), d = new HallDeck(k, this.grim ? EVIL : LIVERY, this.signs!, this.def.seed ^ 0x77, this.def.name, this.def.faction, 1, { open: true, lifts: 'LIFTS', grim: this.grim, shops: this.grim ? GRIM_SHOPS : SHOPS, hall: ['yard', 'arms'], row: [], names: { yard: 'Deck chief', arms: 'Armoury' } }), O = this.offset;
    const mat = hullMaterial(this.world.lit, this.garb, 'bay');
    this.trash.push(mat);
    yield* d.build();
    if (this.dead) return;
    // The ship's own fighters, on the back pads and nose to tail along the walls.
    const f = this.grim ? buildHull('interceptor', 1, 0, false) : buildHull('interceptor', this.def.faction), from = k.nv, park = (x: number, z: number, ry: number) => {
      k.merge(f.geo, new THREE.Matrix4().makeRotationY(ry).setPosition(x, f.feet, z));
      d.blocks.push({ x0: x - 4, x1: x + 4, z0: z - 7, z1: z + 7, y0: 0, y1: 4.4 });
      d.blobs.push({ x, z, w: 3, d: 7, soft: 4.5, a: 0.75 });
    };
    for (const s of [-1, 1]) for (const [x, z, a] of [[21, -36, 0.25], [34, -36, 0.25]] as const) park(s * x, z, s * a);
    k.bake((_x, y, _z, _nx, ny, _nz, o) => { const e = 1.3 + 3 * Math.max(ny, 0) + 0.4 * ny + y * 0.02; if (this.grim) { o[0] = e * 0.9; o[1] = e; o[2] = e * 1.12; } else { o[0] = e; o[1] = e * 0.94; o[2] = e * 0.84; } }, from);
    yield;
    this.hall.push(this.mesh(k, mat, DECK));
    this.hall[0]!.receiveShadow = false;
    const b = blobMesh(d.blobs, 0.02);
    b.position.copy(O);
    this.guestBlob = blobMesh([{ x: 0, z: 0, w: 2.6, d: 5.4, soft: 5, a: 0.75 }, { x: 0, z: 2.6, w: 5.4, d: 1.6, soft: 3, a: 0.5 }], 0.024);
    this.guestBlob.visible = false;
    this.trash.push(b.geometry, b.material, this.guestBlob.geometry, this.guestBlob.material as THREE.Material);
    this.hall.push(b);
    this.group.add(b, this.guestBlob);
    this.settle('decks', FLOORS.map((q) => ({ ...q, y: 0, h: q.x0 < 60 && q.x1 <= 60 ? 40 : 13 })), d.blocks, d.walks);
    for (const p of d.posts) this.posts.push({ role: p.role, pos: new THREE.Vector3(p.x, 0, p.z).add(O), face: new THREE.Vector3(p.dx, 0, p.dz), front: new THREE.Vector3(p.fx, 0, p.fz).add(O) });
    // Where you find yourself, and the door you came by, which wants a step or two of room behind you.
    const stop = (name: string, p: P3, face: P3, door = p) => { this.lifts.push({ name, pos: v3(p).add(O), face: v3(face), zone: 'decks' }); this.calls.push({ pos: v3(door).add(O), zone: 'decks' }); };
    stop('Hangar', [-56.6, 0, 24], [1, 0, 0]);
    stop('Promenade', [89.6, 0, 98], [-0.04, 0, -1], [86, 0, 105]);
    this.stage = 4;
  }

  /** Adds floors, walls and strolling lines to the zone they belong to. */
  private settle(zone: Zone, floors: readonly Floor[], blocks: readonly Block[], walks: readonly Walk[]) {
    const o = ORIGIN[zone];
    let l = this.levels.get(zone);
    if (!l) this.levels.set(zone, (l = { zone, o, floors: [], blocks: [], box: new THREE.Box3() }));
    l.floors.push(...floors);
    l.blocks.push(...blocks);
    for (const f of floors) { l.box.expandByPoint(tmp.set(f.x0, f.y - 3, f.z0)); l.box.expandByPoint(tmp.set(f.x1, f.y + f.h, f.z1)); }
    for (const w of walks) {
      const y = this.level(l, w.x, w.y ?? (zone === 'bridge' ? UPPER + 0.4 : 0.1), w.z) ?? 0;
      this.strolls[zone].push({ pos: new THREE.Vector3(w.x, y, w.z).add(v3(o)), dir: new THREE.Vector3(w.dx, 0, w.dz).normalize(), length: w.len, post: w.post, sit: w.sit });
    }
    if (zone === this.zone) { this.walks.length = 0; this.walks.push(...this.strolls[zone]); }
  }

  private *room(zone: Zone, make: () => Room & { build(): Generator<void, void> }, u: Partial<Record<'uRoom' | 'uOpen' | 'uMist' | 'uTwin' | 'uLight' | 'uTrim', THREE.IUniform>>, from: THREE.Box3): Generator<void, void> {
    const r = make(), o = ORIGIN[zone];
    yield* r.build();
    if (this.dead) return;
    const own: HullUniforms = { ...this.garb, uDeck: { value: v3(o) }, uDim: { value: new THREE.Color(1, 1, 1) }, uBurn: { value: 1 }, ...u }, mat = hullMaterial(this.world.lit, own, 'rooms');
    this.trash.push(mat);
    const m = this.mesh(r.k, mat, o), all = [m];
    if (r.blobs.length) { const b = blobMesh(r.blobs, 0.03); b.position.set(...o); this.group.add(b); this.trash.push(b.geometry, b.material); all.push(b); }
    this.cabins.push({ zone, mesh: all, u: own, from });
    this.settle(zone, r.floors, r.blocks, r.walks);
    for (const q of r.lifts) this.lifts.push({ name: q.name, pos: v3(q.p).add(v3(o)), face: v3(q.d), zone });
    for (const q of r.calls) this.calls.push({ pos: v3(q.p).add(v3(o)), to: q.to, zone });
    this.left--;
  }

  /** The city under the ship: halls, and then everybody and everything that stands in them. */
  private dig() {
    const s = this.signs!, sd = this.def.seed, all = new THREE.Box3(new THREE.Vector3(-1e3, -99, -1e3), new THREE.Vector3(1e3, 999, 1e3)), light = { value: new THREE.Color(...EVIL.light) }, trim = { value: new THREE.Color(...EVIL.trim) };
    const c = new Citadel(s, sd ^ 8), a = new Armada(s, sd ^ 9);
    this.dug = true; this.left += 3;
    this.work.add(this.room('citadel', () => c, { uRoom: { value: new THREE.Vector4(94, 1.8, 34, 1.3) }, uTwin: { value: 23 }, uMist: { value: MIST.citadel }, uLight: light, uTrim: trim }, all));
    this.work.add(this.room('armada', () => a, { uRoom: { value: new THREE.Vector4(75, 12, 41, 1.6) }, uMist: { value: MIST.armada }, uLight: light, uTrim: trim }, all));
    this.work.add(this.garrison(c, a));
  }
  private *garrison(c: Citadel, a: Armada): Generator<void, void> {
    for (const [zone, plan] of [['citadel', c], ['armada', a]] as const) {
      const o = v3(ORIGIN[zone]), h = new Deep(this.world, ORIGIN[zone], plan, this.time, MIST[zone], zone === 'citadel' ? [1.5, 1.75, 2.1] : [1.9, 2.1, 2.4]);
      h.visible = false; this.halls.set(zone, h); this.group.add(h.root); this.fx.add(h.fxRoot);
      for (const p of plan.posts) this.posts.push({ role: p.role, pos: new THREE.Vector3(p.x, 0, p.z).add(o), face: new THREE.Vector3(p.dx, 0, p.dz), front: new THREE.Vector3(p.fx, 0, p.fz).add(o) });
      yield;
    }
    const o = v3(ORIGIN.citadel), y = v3(ORIGIN.armada);
    this.muster = v3(c.map).add(o); this.throne = { pos: v3(c.throne).add(o), seat: v3(c.seat).add(o), face: new THREE.Vector3(0, 0, 1) };
    this.sally = { pos: new THREE.Vector3(0, YARD.lintel / 2, YARD.z1).add(y), dir: new THREE.Vector3(0, 0, 1) };
    this.force = this.pane(new THREE.PlaneGeometry(GATE.w, GATE.h).translate(y.x, y.y + GATE.h / 2, y.z + GATE.z), EVIL.light, `
      vec2 e = (0.5 - abs(vQ - 0.5)) * vec2(${GATE.w.toFixed(1)}, ${GATE.h.toFixed(1)}); float d = min(e.x, e.y), n = 0.6 + 0.4 * sin(vQ.x * 90.0 + sin(vQ.y * 11.0 + uTime * 0.6) * 3.0);
      gl_FragColor = vec4(uC * (exp(-d * 0.7) * 0.9 + exp(-d * 0.1) * 0.05 * n), 0.0);`);
    // Light with enough in the air to land on.
    const cones = c.beams.map(([x, h, z]) => new THREE.CylinderGeometry(5, 21, h, 20, 1, true).translate(x, h / 2, z)), ray = new THREE.BufferGeometry(), idx: number[] = [];
    for (const n of ['position', 'normal', 'uv'] as const) ray.setAttribute(n, new THREE.Float32BufferAttribute(cones.flatMap((g) => [...g.attributes[n]!.array]), n === 'uv' ? 2 : 3));
    cones.forEach((g, i) => { for (const q of g.index!.array) idx.push(q + i * g.attributes.position!.count); g.dispose(); });
    ray.setIndex(idx);
    this.rays = this.pane(ray.translate(o.x, o.y, o.z), [0.62, 0.8, 1], 'float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(uC * f * f * f * vQ.y * vQ.y * 0.15 * smoothstep(1.0, 22.0, -vV.z), 0.0);');
    const own: HullUniforms = { ...this.u, uDim: { value: new THREE.Color(1, 1, 1) }, uOpen: { value: 0 }, uMist: { value: MIST.armada }, uRoom: { value: new THREE.Vector4() }, uLight: { value: new THREE.Color(...EVIL.light) } };
    yield* this.halls.get('armada')!.moor(this.fleet, own);
    this.left--;
  }

  /** A sheet of something you can see through. */
  private pane(g: THREE.BufferGeometry, tint: P3, frag: string): THREE.Mesh {
    const pars = `varying vec3 vV, vN; varying vec2 vQ; void main() { vQ = uv; vec4 v = modelViewMatrix * vec4(position, 1.0); vV = v.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * v; }`;
    const m = new THREE.ShaderMaterial({
      uniforms: { ...this.world.pipe.depthUniforms, uTime: this.time, uC: { value: new THREE.Color(...tint) }, uShineE: this.u.uShineE!, uShineV: this.u.uShineV! },
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: pars,
      fragmentShader: `varying vec3 vV, vN; varying vec2 vQ; uniform vec2 uRes; uniform float uTime; uniform vec3 uC, uShineE, uShineV; ${DEPTH_GLSL}
        void main() { if (viewDepth(gl_FragCoord.xy / uRes) < -vV.z * 0.9995) discard; ${frag} }`,
    });
    const q = new THREE.Mesh(g, m);
    this.fx.add(q);
    this.trash.push(g, m);
    return q;
  }

  /** The hangar's membrane and the garden's glass. */
  private panes() {
    const pane = (g: THREE.BufferGeometry, frag: string) => this.pane(g, (this.grim ? EVIL : LIVERY).light, frag);
    this.curtain = pane(new THREE.PlaneGeometry(HALL.open * 2, HALL.lintel).translate(DECK[0], DECK[1] + HALL.lintel / 2, DECK[2] + HALL.mouth), /* glsl */ `
      vec2 e = (0.5 - abs(vQ - 0.5)) * vec2(${(HALL.open * 2).toFixed(1)}, ${HALL.lintel.toFixed(1)}); float d = min(e.x, e.y), n = 0.6 + 0.4 * sin(vQ.x * 60.0 + sin(vQ.y * 9.0 + uTime * 0.7) * 3.0);
      gl_FragColor = vec4(uC * (exp(-d * 1.1) * 0.5 + exp(-d * 0.16) * 0.04 * n), 0.0);`);
    const vault = new THREE.CylinderGeometry(1, 1, 112, 28, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2);
    vault.applyMatrix4(new THREE.Matrix4().makeScale(35.4, 20.4, 1));
    vault.computeVertexNormals();
    this.glass = pane(vault.translate(GARDEN[0], GARDEN[1] + EAVES, GARDEN[2]), /* glsl */ `
      vec3 n = normalize(vN), v = normalize(-vV); float c = abs(dot(n, v)), f = 0.03 + 0.5 * pow(1.0 - c, 4.0);
      vec3 h = reflect(-v, n * sign(dot(n, v)));
      gl_FragColor = vec4((uShineE * 0.12 * smoothstep(-0.2, 1.0, dot(h, uShineV)) + vec3(0.02, 0.03, 0.035) + uC * 0.02) * f, 0.0);`);
  }

  // ------------------------------------------------------------ every frame

  /** Shadows she casts on herself, redrawn whenever she has turned enough against the sun to notice. */
  private castShadows(now: number) {
    const sun = this.u.uSunL!.value as THREE.Vector3;
    if (!this.shade) {
      const S = 2048, t = new THREE.WebGLRenderTarget(S, S, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), R = 880;
      t.depthTexture = new THREE.DepthTexture(S, S, THREE.FloatType);
      t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter;
      const m = new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }', side: THREE.DoubleSide }), sc = new THREE.Scene();
      for (const c of this.mainMesh) { const q = new THREE.Mesh(c.geometry, m); q.frustumCulled = false; sc.add(q); }
      this.trash.push(m);
      this.shade = { t, sc, cam: new THREE.OrthographicCamera(-R, R, R, -R, 0, R * 2), sun: new THREE.Vector3(), at: -9 };
      this.u.uShadow!.value = t.depthTexture;
    }
    const s = this.shade;
    if (s.sun.dot(sun) > 0.99999 || Math.abs(now - s.at) < 0.15) return;
    s.sun.copy(sun);
    s.at = now;
    const cam = s.cam, r = this.world.renderer, old = r.getRenderTarget();
    cam.position.copy(sun).multiplyScalar(880);
    cam.up.set(0, 1, 0.01);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    r.setRenderTarget(s.t);
    r.clear();
    r.render(s.sc, cam);
    r.setRenderTarget(old);
    shadowMatrix(r, cam, this.u.uShadowM!.value as THREE.Matrix4);
    this.u.uShadowOn!.value = 1;
  }

  /** View-space uniforms, brought up to date by whichever part is drawn first. */
  private sync = (r: THREE.WebGLRenderer, _s: THREE.Scene, cam: THREE.Camera) => {
    if (this.lastFrame === r.info.render.frame && r.info.render.frame) return;
    this.lastFrame = r.info.render.frame;
    const f = this.u.uFlood!.value as THREE.Vector4[], h = this.hull;
    if (h) for (let i = 0; i < Math.min(FLOODS, h.floods.length); i++) {
      const q = h.floods[i]!;
      tmp.set(...q.p).applyMatrix4(this.group.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
      f[i]!.set(tmp.x, tmp.y, tmp.z, q.w);
    }
    (this.u.uShineV!.value as THREE.Vector3).copy(this.shineDir).applyQuaternion(qi.setFromRotationMatrix(cam.matrixWorldInverse));
  };

  /** Call before the world is drawn, with the camera in system space. */
  update(_dt: number, time: number, cam: THREE.Vector3) {
    const d = cam.distanceTo(this.pos), u = this.u;
    this.time.value = time % 3600;
    this.inv.copy(this.quat).invert();
    if (this.stage === 0 && d < BUILD) { this.stage = 1; this.work.add(this.raise()); }
    if (this.stage === 2 && (d < DECKS || this.manned)) { this.stage = 3; this.work.add(this.furnish()); this.rooms(); }
    if (this.citadel && this.grim && !this.dug && this.complete) this.dig();
    if (!this.work.idle) this.work.run(d < 3000 ? 12 : 5);
    if ((this.stage >= 2 && d > DROP) || (this.stage >= 2 && this.grim !== this.citadel && this.work.idle)) this.strip();
    this.group.quaternion.copy(this.quat);
    this.fx.quaternion.copy(this.quat);

    const eye = (u.uEyeL!.value as THREE.Vector3).copy(cam).sub(this.pos).applyQuaternion(this.inv);
    (u.uSunL!.value as THREE.Vector3).copy(this.pos).negate().normalize().applyQuaternion(this.inv);
    if (this.hull && d < 60e3) this.castShadows(time);
    planetshine(this.world.nearest, this.pos, u.uShineE!.value as THREE.Color, this.shineDir);
    u.uBurn!.value = 0.1 + 1.05 * Math.max(0, this.spool) * (1 - 0.5 * this.damage);
    u.uHurt!.value = clamp(this.damage, 0, 1);
    this.see(eye, d);
    for (const [z, h] of this.halls) { h.visible = z === this.zone && d < 6000; if (z === this.zone && d < 6000) h.update(time, eye); }
    const g = this.guard;
    if (g && (g.root.visible = !DEEP(this.zone) && d < 1500)) { const o = ORIGIN[this.zone]; g.root.position.set(...o); g.legion.update(time, e1.set(eye.x - o[0], eye.y - o[1], eye.z - o[2])); }
    this.burn(time, d);
  }

  /** Under the glass: a garden, or whatever has been collected. */
  private vault(): Parameters<Flagship['room']> {
    const s = this.signs!, sd = this.def.seed, all = new THREE.Box3(new THREE.Vector3(-99, -5, -99), new THREE.Vector3(99, 45, 99));
    return ['garden', () => (this.grim ? new Trophies(EVIL, s, sd ^ 22, this.relics) : new Garden(LIVERY, s, sd ^ 6)), { uOpen: { value: 1 } }, all];
  }
  /** Tells the gallery what there is to show. It is rearranged if there is something new, unless somebody is in it. */
  show(list: readonly Relic[]) {
    if (list.length === this.relics.length && list.every((r, i) => r.name === this.relics[i]!.name)) return;
    if (this.grim && this.stage >= 4) {
      if (this.zone === 'garden' || !this.complete) return;
      for (const c of this.cabins) if (c.zone === 'garden') for (const m of c.mesh) { this.group.remove(m); m.geometry.dispose(); }
      const rest = <T extends { zone: Zone }>(l: T[]) => { const keep = l.filter((q) => q.zone !== 'garden'); l.length = 0; l.push(...keep); };
      rest(this.cabins); rest(this.lifts); rest(this.calls); this.levels.delete('garden'); this.strolls.garden.length = 0;
      this.left++; this.work.add(this.room(...this.vault()));
    }
    this.relics = list;
  }

  private rooms() {
    const box = (x0: number, x1: number, z0: number, z1: number) => new THREE.Box3(new THREE.Vector3(x0, -5, z0), new THREE.Vector3(x1, 45, z1)), s = this.signs!, L = LIVERY, sd = this.def.seed, evil = this.grim;
    const all: [Zone, () => Room & { build(): Generator<void, void> }, Partial<Record<'uRoom' | 'uOpen' | 'uMist' | 'uTwin' | 'uLight' | 'uTrim', THREE.IUniform>>, THREE.Box3][] = [
      ['decks', () => evil ? new Mile(EVIL, s, sd ^ 21) : new Street(L, s, sd ^ 1), evil ? { uRoom: { value: new THREE.Vector4(STREET.h, 0.55, 12, 5) }, uTwin: { value: 4.6 } } : { uRoom: { value: new THREE.Vector4(STREET.h, 3.6, 10, 5) } }, box(-60, 104, -340, 150)],
      ['bridge', () => evil ? new WarBridge(EVIL, s, sd ^ 21) : new Bridge(L, s, sd ^ 2), { uRoom: { value: new THREE.Vector4(11, 0.3, 40, 2) }, uOpen: { value: 0.35 } }, box(-99, 99, -99, 99)],
      ['decks', () => evil ? new Refectory(EVIL, s, sd ^ 21) : new Mess(L, s, sd ^ 3), {}, box(-60, 14, -240, -112)],
      ['decks', () => evil ? new Academy(EVIL, s, sd ^ 21) : new School(L, s, sd ^ 4), {}, box(-14, 40, -220, -112)],
      ['decks', () => evil ? new Barracks(EVIL, s, sd ^ 21) : new Quarters(L, s, sd ^ 5), {}, box(-14, 60, -320, -160)],
      this.vault(),
      ['engine', () => evil ? new GunWorks(EVIL, s, sd ^ 21) : new Reactor(L, s, sd ^ 7), {}, box(-99, 99, -99, 99)],
    ];
    this.left = all.length;
    if (evil && !this.guard) { const root = new THREE.Group(); this.guard = { root, legion: new Legion(this.world, root, { cohorts: [], sentries: [], round: null }, new THREE.Vector4(0, 0, 0, 0), [1.5, 1.6, 1.8]) }; this.group.add(root); }
    for (const a of all) this.work.add(this.room(...a), () => 1);
  }

  /** The room at a point in deck axes, in the crew roster's words. */
  whereIs(p: THREE.Vector3): 'bridge' | 'garden' | 'engine' | 'hangar' | 'promenade' | 'street' | 'mess' | 'school' | 'quarters' | 'citadel' | 'armada' | null {
    for (const l of this.levels.values()) if (l.zone !== 'decks' && l.box.containsPoint(tmp.copy(p).sub(e1.set(...l.o)))) return l.zone;
    if (!this.sheltered(p)) return null;
    const x = p.x - DECK[0], z = p.z - DECK[2];
    return z > -100 ? (x < 58 ? 'hangar' : 'promenade') : z > STREET.z1 ? 'promenade' : x < -STREET.w ? 'mess' : x < STREET.w ? 'street' : z > -180 ? 'school' : 'quarters';
  }

  /** Draws one of the crowd as a soldier in armour, if there is a legion here to belong to. Ship axes. */
  drill(who: number, p: THREE.Vector3, face: THREE.Vector3, speed: number, dt: number): boolean {
    const h = this.halls.get(this.zone) ?? this.guard, o = ORIGIN[this.zone];
    h?.legion.errand(who, p.x - o[0], p.y - o[1], p.z - o[2], Math.atan2(-face.x, -face.z), speed, dt);
    return !!h;
  }

  /** The ranks in the hall the player is in, and where its axes start in the ship's. */
  ranks(): { legion: Legion; at: THREE.Vector3 } | null { const h = this.halls.get(this.zone); return h ? { legion: h.legion, at: ranksAt.set(...ORIGIN[this.zone]) } : null; }
  /** New soldiers for old. */
  relieve() { for (const h of this.halls.values()) h.legion.revive(); }

  /** Draws only what can be seen from here. */
  private see(eye: THREE.Vector3, d: number) {
    const near = d < 6000 && this.stage >= 4, was = this.zone;
    let inside: Zone | null = null;
    if (d < 1000 || (this.dug && d < 6000)) for (const l of this.levels.values()) if (l.box.containsPoint(tmp.copy(eye).sub(e1.set(...l.o)))) inside = l.zone;
    // Out on the apron or beyond, the decks are still the nearest place to be.
    this.zone = inside ?? this.zone;
    if (this.zone !== was) { this.walks.length = 0; this.walks.push(...this.strolls[this.zone]); }
    const lx = eye.x - DECK[0], ly = eye.y - DECK[1], lz = eye.z - DECK[2], roofed = inside === 'decks' && lz < HALL.mouth && ly < 40;
    const buried = inside === 'engine' || DEEP(inside) || (roofed && lx < 58 && lz < -20);
    this.group.visible = d < BUILD * 1.6;
    for (const m of this.mainMesh) m.visible = !buried;
    for (const m of this.midMesh) m.visible = !buried && !roofed && d < 45e3;
    for (const m of this.nearMesh) m.visible = !buried && !roofed && inside !== 'bridge' && d < 7000;
    const hall = near && (inside ? inside === 'decks' && lz > -345 && (lz > -140 || lx > 14) : lz > 60 && d < 3500), bridge = near && (inside === 'bridge' || inside === 'garden' || (!inside && d < 2600)), garden = near && (inside === 'garden' || inside === 'bridge' || (!inside && d < 5000));
    for (const m of this.hall) m.visible = hall;
    let hasBridge = false, hasGarden = false;
    for (const c of this.cabins) {
      const on = c.zone === 'decks' ? (roofed && c.from.containsPoint(tmp.set(lx, ly, lz)) && (lz < -90 || lx > 58)) || (!inside && c.from.max.z > 0 && lx - 95 > Math.abs(lz) * 0.4 && d < 1500) : c.zone === 'bridge' ? bridge : c.zone === 'garden' ? garden : inside === c.zone;
      for (const m of c.mesh) m.visible = on;
      if (c.zone === 'bridge') hasBridge = on;
      if (c.zone === 'garden') hasGarden = on;
      if (on) this.dim(c);
    }
    if (this.covers) { this.covers.hall.visible = !hall && !inside; this.covers.bridge.visible = !hasBridge && !inside; this.covers.garden.visible = !hasGarden && inside !== 'garden'; }
    if (this.curtain) this.curtain.visible = d < 9000 && !buried && inside !== 'garden' && inside !== 'bridge';
    if (this.glass) this.glass.visible = d < 12e3 && !roofed && !buried;
    if (this.force) this.force.visible = inside === 'armada';
    if (this.rays) this.rays.visible = inside === 'citadel';
    this.flames.mesh.visible = !DEEP(inside);
    this.lights.mesh.visible = this.lights.n > 0 && d < 160e3 && !buried;
    if (this.guestBlob) {
      this.guestBlob.visible = hall && !!this.guest;
      if (this.guest) this.guestBlob.position.set(this.guest.x, this.offset.y, this.guest.z);
    }
  }

  /** Lamps go down in the evening so the children know. */
  private dim(c: Cabin) {
    const h = ((this.hour % 24) + 24) % 24, night = 1 - smoothstep(5.5, 7.5, h) * (1 - smoothstep(20, 22.5, h)), dusk = smoothstep(17, 19.5, h) * (1 - night), t = c.u.uDim!.value as THREE.Color, k = c.zone === 'engine' || DEEP(c.zone) || this.grim ? 0 : c.zone === 'bridge' ? 0.25 : 1;
    t.setRGB(lerp(1, 0.4, night * k) - dusk * 0.12 * k, lerp(1, 0.42, night * k) - dusk * 0.24 * k, lerp(1, 0.55, night * k) - dusk * 0.36 * k);
    if (c.zone === 'engine') c.u.uBurn!.value = 0.55 + 0.4 * Math.max(0, this.spool) + 0.07 * Math.sin(this.time.value * 2.3) + 0.04 * Math.sin(this.time.value * 7.1);
    if (c.zone === 'citadel') c.u.uBurn!.value = 0.8 + 0.16 * Math.sin(this.time.value * 1.1) + 0.05 * Math.sin(this.time.value * 5.3);
  }

  /** Plumes, fires, and the spark she is from far away. */
  private burn(time: number, d: number) {
    const f = this.flames, h = this.hull, p = Math.max(0, this.spool) * (1 - 0.4 * this.damage);
    f.reset();
    if (h && d < 400e3) {
      for (const [i, e] of h.engines.entries()) {
        const fl = 1 + 0.05 * Math.sin(time * 9 + i * 2) + 0.03 * Math.sin(time * 23 + i), g = (0.06 + p) * fl, [x, y, z] = e.p;
        f.add(x, y, z, e.r * 1.0, 1.6 * g, 3 * g, 5 * g, 0, 0, 0, 1, e.r * (1.2 + 15 * p));
        f.add(x, y, z, e.r * 0.5, 5 * g, 6.4 * g, 8 * g, 0, 0, 0, 1, e.r * (0.8 + 7 * p));
        f.add(x, y, z + e.r * 0.6, e.r * 2.6, 0.5 * g, 0.9 * g, 1.5 * g);
      }
      if (this.damage > 0.02 && d < 40e3) {
        const n = Math.ceil(h.sores.length * 0.6 * this.damage);
        for (let i = 0; i < n; i++) {
          const s = h.sores[(i * 17 + 5) % h.sores.length]!, k = (0.7 + 0.3 * Math.sin(time * 7 + i * 3) * Math.sin(time * 3.1 + i)) * (0.5 + 0.5 * ((i * 0.37) % 1)), q = 14 + ((i * 7) % 5) * 7;
          f.add(s.p[0], s.p[1] + 2, s.p[2], q * 1.8, 5 * k, 1.5 * k, 0.3 * k);
          f.add(s.p[0], s.p[1], s.p[2], q * 0.4, 7 * k, 2.4 * k, 0.5 * k, 0, 0, 0.45, 0.9, q * 3 * k);
        }
      }
    }
    const far = smoothstep(12e3, 60e3, d) * (1 - smoothstep(4e6, 12e6, d));
    if (far > 0.01) { const k = far * clamp(2.2e5 / d, 0.12, 0.7); f.add(0, 0, 0, d * 0.012, 2.6 * k, 2.1 * k, 1.5 * k); }
    f.flush();
  }

  // ------------------------------------------------------------ solid ground

  /** The zone a ship-axes point belongs to, or is closest to. */
  private at(p: THREE.Vector3): Level | null {
    let best: Level | null = null, bd = 60;
    for (const l of this.levels.values()) {
      const q = l.box.distanceToPoint(e1.set(p.x - l.o[0], p.y - l.o[1], p.z - l.o[2]));
      if (q < bd) { bd = q; best = l; }
    }
    return best;
  }
  private level(l: Level, x: number, y: number, z: number): number | null {
    let h = -Infinity;
    for (const f of l.floors) if (y > f.y - 3 && y < f.y + f.h + 2 && x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1 && f.y > h) h = f.y;
    if (h === -Infinity) return null;
    for (const b of l.blocks) if (b.y1 > h && b.y1 <= y + 0.42 && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) h = b.y1;
    return h;
  }
  /** Walkable floor height (ship axes y) under a ship-axes point, or null over open space. */
  floor(x: number, y: number, z: number): number | null {
    const l = this.at(tmp.set(x, y, z));
    if (!l) return null;
    const h = this.level(l, x - l.o[0], y - l.o[1], z - l.o[2]);
    return h === null ? null : h + l.o[1];
  }

  ceiling(x: number, y: number, z: number): number {
    const l = this.at(tmp.set(x, y, z));
    if (!l) return Infinity;
    x -= l.o[0]; y -= l.o[1]; z -= l.o[2];
    let on = -Infinity, top = Infinity;
    for (const f of l.floors) if (y > f.y - 3 && y < f.y + f.h + 2 && x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1 && (f.y > on || (f.y === on && f.y + f.h > top))) { on = f.y; top = f.y + f.h; }
    for (const b of l.blocks) if (b.y0 < top && b.y0 >= y + 1 && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) top = b.y0;
    return top + l.o[1];
  }

  stops(p: THREE.Vector3): boolean {
    const l = this.at(p);
    if (!l) return false;
    const x = p.x - l.o[0], y = p.y - l.o[1], z = p.z - l.o[2];
    for (const b of l.blocks) if (x > b.x0 - 0.08 && x < b.x1 + 0.08 && z > b.z0 - 0.08 && z < b.z1 + 0.08 && y > b.y0 && y < (b.cover ?? b.y1)) return true;
    return this.level(l, x, y, z) === null || p.y > this.ceiling(p.x, p.y, p.z);
  }
  /** Pushes a walker out of walls and back from edges (ship axes, feet). */
  collide(p: THREE.Vector3, r: number): void {
    const l = this.at(p);
    if (!l) return;
    let x = p.x - l.o[0], z = p.z - l.o[2];
    const y = p.y - l.o[1];
    for (let pass = 0; pass < 2; pass++) {
      for (const b of l.blocks) {
        if (b.x0 > x + r || b.x1 < x - r || b.z0 > z + r || b.z1 < z - r || b.y1 <= y + 0.42 || b.y0 > y + 1.75) continue;
        const cx = clamp(x, b.x0, b.x1), cz = clamp(z, b.z0, b.z1), dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) { const k = r / Math.sqrt(d2); x = cx + dx * k; z = cz + dz * k; }
        else {
          const w = x - b.x0, e = b.x1 - x, n = z - b.z0, s = b.z1 - z, m = Math.min(w, e, n, s);
          if (m === w) x = b.x0 - r; else if (m === e) x = b.x1 + r; else if (m === n) z = b.z0 - r; else z = b.z1 + r;
        }
      }
      let best = Infinity, bx = x, bz = z;
      for (const f of l.floors) {
        if (y < f.y - 3) continue;
        const cx = clamp(x, f.x0 + r, f.x1 - r), cz = clamp(z, f.z0 + r, f.z1 - r), d = (cx - x) ** 2 + (cz - z) ** 2;
        if (d < best) { best = d; bx = cx; bz = cz; }
        if (!d) break;
      }
      x = bx; z = bz;
    }
    p.x = x + l.o[0];
    p.z = z + l.o[2];
    const h = this.halls.get(l.zone);
    if (h) { e1.set(p.x - l.o[0], y, p.z - l.o[2]); h.legion.collide(e1, r); p.x = e1.x + l.o[0]; p.z = e1.z + l.o[2]; }
  }

  /** Metres from a ship-axes point to the skin, negative inside: for shots. */
  gap(p: THREE.Vector3): number { return this.hull ? this.hull.gap(p.x, p.y, p.z) : p.length() - this.radius; }
  /** The same for pilots: the hangar and the way in are clear. */
  clearance(p: THREE.Vector3): number { return this.hull ? this.hull.clearance(p.x, p.y, p.z) : p.length() - this.radius; }

  /** Under a roof: ship axes. */
  sheltered(p: THREE.Vector3): boolean {
    for (const l of this.levels.values()) if (l.box.containsPoint(tmp.copy(p).sub(e1.set(...l.o)))) return l.zone !== 'decks' || p.z - DECK[2] < HALL.mouth;
    return false;
  }

  private strip() {
    this.work.clear();
    for (const h of this.halls.values()) h.dispose();
    this.guard?.legion.dispose(); this.guard = null;
    this.halls.clear(); this.dug = false; this.muster = this.throne = this.sally = null; this.fleet.length = 0; this.left = 0;
    for (const m of [this.force, this.rays]) if (m) this.fx.remove(m);
    this.force = this.rays = null;
    for (const o of [...this.group.children]) this.group.remove(o);
    for (const m of [this.curtain, this.glass]) if (m) this.fx.remove(m);
    this.curtain = this.glass = this.guestBlob = null;
    for (const t of this.trash) t.dispose();
    this.shade?.t.depthTexture?.dispose();
    this.shade?.t.dispose();
    this.signs?.dispose();
    this.shade = this.signs = this.hull = this.covers = null;
    this.u.uShadowOn!.value = 0;
    for (const a of [this.posts, this.trash, this.mainMesh, this.midMesh, this.nearMesh, this.hall, this.cabins, this.walks, this.lifts, this.calls, this.turrets, this.guns, this.bays, ...Object.values(this.strolls)]) a.length = 0;
    this.levels.clear();
    this.lights.reset();
    this.lights.flush();
    this.stage = 0; this.whole = false;
  }

  dispose() {
    this.dead = true;
    this.strip();
    this.lights.dispose();
    this.flames.dispose();
    this.world.scene.remove(this.group);
    this.world.fx.remove(this.fx);
  }
}
