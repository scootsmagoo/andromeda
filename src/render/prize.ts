import * as THREE from 'three';
import { clamp, damp, lerp } from '../core/math';
import type { Deck } from './flagship';
import { PIRATES, colours, type ShipClass } from './hulls';
import { SlowWork } from './life';
import { Build, type Taste } from './prize-build';
import type { Lid } from './prize-fit';
import { cabinMaterial, Steam } from './prize-look';
import { Plan, type Cover, type Crate, type Door, type Node, type Room, type Spawn, type Stand } from './prize-plan';
import type { Hit } from './prize-solid';
import type { Dock } from './station';
import { blobMesh } from './stationdeck';
import { Floating, Glints, Kit, Signs, hullUniforms, planetshine, type HullUniforms, type Livery } from './stationkit';
import type { World } from './world';

export { boardable, type Cover, type Crate, type CrateKind, type Door, type Node, type Spawn, type Stand } from './prize-plan';
export type { Hit } from './prize-solid';

export interface PrizeSpec { id: string; name: string; cls: ShipClass; faction: number; seed: number; hullRadius: number; hullHalf: THREE.Vector3; guestRadius: number; guestClearance: number }

/** How near somebody has to be before a door notices, and how fast it moves. */
const NOTICE = 2.1, SLIDE = 3.6;
const AY = new THREE.Vector3(0, 1, 0), AX = new THREE.Vector3(1, 0, 0);
const tmp = new THREE.Vector3(), eye = new THREE.Vector3(), qi = new THREE.Quaternion(), swing = new THREE.Matrix4();

interface Cabin { room: Room; mesh: THREE.Mesh; u: HullUniforms; seen: boolean }

/** The inside of somebody else's ship, in the ship's own axes: nose -Z, main deck at y 0, middle of the ship at the origin. */
export class PrizeDeck implements Deck {
  readonly def: Deck['def'];
  readonly pos = new THREE.Vector3();
  readonly quat = new THREE.Quaternion();
  readonly radius: number;
  readonly side = 1;
  readonly offset = new THREE.Vector3();
  /** Where the visitor's own ship hangs: off the port side, level with the airlock, nose the same way. */
  readonly docks: Dock[] = [];
  readonly slots: Dock[] = [];
  readonly berths: { pos: THREE.Vector3; dir: THREE.Vector3 }[] = [];
  readonly approach: THREE.Vector3;
  readonly walks: { pos: THREE.Vector3; dir: THREE.Vector3; length: number }[];
  guest: THREE.Vector3 | null = null;

  /** Where a boarder comes in, and the pilot's chair: where to stand to take it, which way it looks, the eye of whoever sits in it. */
  readonly airlock: Stand;
  readonly seat: Stand & { eye: THREE.Vector3 };
  readonly rooms: { name: string; at: THREE.Vector3; half: THREE.Vector3 }[];
  readonly spawns: Spawn[];
  readonly cover: Cover[];
  readonly nodes: Node[];
  readonly crates: Crate[];
  readonly doors: Door[];
  /** Feet of everybody a door should open for, deck axes. The camera counts by itself. */
  movers: readonly THREE.Vector3[] = [];
  /** Draw even if the camera is not in any room. */
  inside = false;
  /** 1 everything on, 0 dead ship: lamps falter in between. */
  power = 1;

  private half: THREE.Vector3;
  protected plan: Plan;
  private inv = new THREE.Quaternion();
  protected group: Floating;
  private fx: Floating;
  private work = new SlowWork();
  protected stage = 0;
  private u: HullUniforms | null = null;
  private time = { value: 0 };
  private alarmed = false;
  private glare = 0;
  private cabins: Cabin[] = [];
  private leaves: { door: Door; mesh: THREE.Mesh[] }[] = [];
  private lids: { crate: Crate; lid: Lid; mesh: THREE.Mesh; at: THREE.Matrix4; t: number; was: number }[] = [];
  private extras: { mesh: THREE.Object3D; room: Room | null }[] = [];
  private lights: Glints | null = null;
  private sparks: Build['sparks'] = [];
  private steam: Steam | null = null;
  protected trash: { dispose(): void }[] = [];
  private shine = new THREE.Vector3();
  private lastFrame = -1;
  private dead = false;

  /** `own` is for a ship that has been lived in: its plan, and its owner's taste. */
  constructor(protected world: World, private o: PrizeSpec, private own?: { plan: Plan; taste?: Taste; livery?: Livery }) {
    const p = (this.plan = own?.plan ?? new Plan(o.cls, o.faction === PIRATES, o.seed));
    this.airlock = p.airlock; this.seat = p.seat; this.spawns = p.spawns; this.cover = p.cover; this.nodes = p.nodes; this.crates = p.crates; this.walks = p.walks; this.doors = p.doors;
    this.rooms = p.rooms.map((r) => ({ name: r.name, at: new THREE.Vector3((r.x0 + r.x1) / 2, r.y + r.h / 2, (r.z0 + r.z1) / 2), half: new THREE.Vector3((r.x1 - r.x0) / 2, r.h / 2, (r.z1 - r.z0) / 2) }));
    // The rooms may be roomier than the hull that holds them.
    this.half = o.hullHalf.clone();
    for (const r of p.rooms) this.half.max(tmp.set(Math.max(-r.x0, r.x1) + 0.4, r.h, Math.max(-r.z0, r.z1) + 0.4));
    this.radius = Math.max(o.hullRadius, this.half.length());
    this.def = { id: o.id, name: o.name, kind: 'flagship', faction: o.faction, seed: o.seed, planet: 0, pos: [0, 0, 0], radius: this.radius };
    this.docks.push({ pos: new THREE.Vector3(-this.half.x - o.guestRadius - 4, o.guestClearance, this.airlock.pos.z), quat: new THREE.Quaternion() });
    this.approach = this.docks[0]!.pos.clone().add(new THREE.Vector3(-160, 0, 0));
    this.group = new Floating(world, this.pos);
    this.fx = new Floating(world, this.pos);
    this.group.visible = this.fx.visible = false;
    world.scene.add(this.group);
    world.fx.add(this.fx);
  }

  /** True once there is something to see. Floors and walls are solid from the start. */
  get ready() { return this.stage === 2; }
  /** What the walls are made of. */
  protected skin(u: HullUniforms): THREE.MeshStandardMaterial { return cabinMaterial(this.world, u); }
  /** Last touches, once the rooms are up and before anybody sees them. */
  protected *dress(_b: Build, _skin: (r: Room) => THREE.Material): Generator<void, void> { /* somebody else's ship: leave it as it is */ }
  /** Whether to draw at all, given the room the camera is in. */
  protected shown(at: Room | null): boolean { return this.inside || !!at; }
  /** Red lamps and low lights while somebody aboard is not welcome. */
  get alarm() { return this.alarmed; }
  set alarm(on: boolean) { this.alarmed = on; }

  toLocal(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 { return out.copy(p).sub(this.pos).applyQuaternion(this.inv.copy(this.quat).invert()); }
  toWorld(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 { return out.copy(p).applyQuaternion(this.quat).add(this.pos); }

  // ------------------------------------------------------------ building

  protected mesh(k: Kit, mat: THREE.Material, extra: Uint8Array | null): THREE.Mesh {
    const g = k.build();
    g.setAttribute('aE', new THREE.BufferAttribute(extra ?? new Uint8Array(k.nv * 4), 4, true));
    const m = new THREE.Mesh(g, mat);
    m.matrixAutoUpdate = false;
    m.onBeforeRender = this.sync;
    m.visible = false;
    this.group.add(m);
    this.trash.push(g);
    return m;
  }

  private *raise(): Generator<void, void> {
    const { world, plan, o } = this, L = this.own?.livery ?? colours(o.faction), signs = new Signs(2048);
    this.trash.push(signs);
    const u = (this.u = { ...hullUniforms(world.tex.detail, L, signs.tex), uTime: this.time, uAlarm: { value: 0 }, uPower: { value: 1 }, uWin: { value: new THREE.Vector4() }, uWz: { value: new THREE.Vector3() } });
    const b = new Build(plan, L, signs, o.name, o.faction === PIRATES, this.own?.taste);
    yield* b.build();
    if (this.dead) return;
    const front = plan.rooms.find((r) => r.front)!, big = front.kind === 'bridge', X = (front.x1 - front.x0) / 2;
    const make = (own: HullUniforms) => { const m = this.skin(own); this.trash.push(m); return m; };
    for (const { room: r, k } of b.rooms) {
      const long = r.kind === 'corridor' && r.z1 - r.z0 > r.x1 - r.x0;
      const own: HullUniforms = { ...u, uDim: { value: new THREE.Color(1, 1, 1) }, uPower: { value: 1 }, uDeck: { value: new THREE.Vector3((r.x0 + r.x1) / 2, r.y, r.z0) }, uRoom: { value: long ? new THREE.Vector4(r.h, 0.14, 2.7, 1.6) : new THREE.Vector4() } };
      if (r === front) { own.uWin = { value: new THREE.Vector4((r.x0 + r.x1) / 2, X, r.y + (big ? 0.6 : 0.95), r.y + r.h - 0.1) }; own.uWz = { value: new THREE.Vector3(r.z0 - (big ? 0.8 : 0.45), (X * 2) / (big ? 6 : X > 3 ? 4 : 2), 0) }; own.uOpen = { value: 0.3 }; }
      this.cabins.push({ room: r, mesh: this.mesh(k, make(own), b.alarms.get(k)!), u: own, seen: false });
      yield;
    }
    const plain = make(u);
    for (const d of b.doors) this.leaves.push({ door: d.door, mesh: d.k.map((k, i) => this.mesh(k, plain, d.alarms[i]!)) });
    for (const l of b.lids) { const m = this.mesh(l.k, plain, l.alarm); m.matrix.copy(l.at); this.lids.push({ crate: plan.crates.find((c) => c.piece === l.piece)!, lid: l.lid, mesh: m, at: l.at, t: 0, was: -1 }); }
    this.extras.push({ mesh: this.mesh(b.nose(), make({ ...u, uWz: { value: new THREE.Vector3(0, 1, 1) } }), null), room: front });
    // Soft dark under everything that stands on a floor.
    for (const y of new Set(plan.rooms.map((r) => r.y))) {
      const blobs = plan.pieces.filter((p) => p.room.y === y && p.y - y < 0.05 && p.t !== 'walkway' && p.t !== 'dais' && p.t !== 'stow').flatMap((p) => p.solids.slice(0, p.t === 'table' ? 3 : 1).filter((s) => s.y0 - y < 0.1)).map((s) => ({ x: (s.x0 + s.x1) / 2, z: (s.z0 + s.z1) / 2, w: (s.x1 - s.x0) / 2, d: (s.z1 - s.z0) / 2, soft: 0.34, a: 0.62 }));
      if (!blobs.length) continue;
      const m = blobMesh(blobs, y + 0.018);
      this.trash.push(m.geometry, m.material);
      this.group.add(m);
      this.extras.push({ mesh: m, room: null });
    }
    this.sparks = b.sparks;
    this.lights = new Glints(Math.max(8, b.sparks.length), world.pipe.depthUniforms, this.time);
    const jets = plan.rooms.filter((r) => r.kind === 'engine' || r.kind === 'ore' || (r.kind === 'corridor' && o.faction === PIRATES)).flatMap((r) => [[r.x0 + 0.15, 1], [r.x1 - 0.15, -1]].map(([x, s], i) => ({ p: new THREE.Vector3(x!, r.y + 0.5 + i * 1.3, lerp(r.z0, r.z1, i ? 0.72 : 0.3)), d: new THREE.Vector3(s!, 0.12, 0.2), size: 1.3 })));
    this.steam = new Steam(world, this.time, jets);
    this.trash.push(this.lights, this.steam);
    this.fx.add(this.lights.mesh, this.steam.mesh);
    yield* this.dress(b, (r) => this.cabins.find((c) => c.room === r)!.mesh.material as THREE.Material);
    if (this.dead) return;
    this.stage = 2;
  }

  // ------------------------------------------------------------ every frame

  /** View-space uniforms, once for each camera. */
  private sync = (r: THREE.WebGLRenderer, _s: THREE.Scene, cam: THREE.Camera) => {
    if (this.lastFrame === r.info.render.frame && r.info.render.frame) return;
    this.lastFrame = r.info.render.frame;
    (this.u!.uShineV!.value as THREE.Vector3).copy(this.shine).applyQuaternion(qi.setFromRotationMatrix(cam.matrixWorldInverse));
  };

  /** Doors, lids and lamps, without drawing. `update` calls it. */
  tick(dt: number, watcher: THREE.Vector3 | null = null) {
    for (const d of this.doors) {
      if (d.arch) continue;
      const near = (p: THREE.Vector3, tall: number) => p.y > d.y - 1.2 && p.y < d.y + tall && (p.x - d.x) ** 2 + (p.z - d.z) ** 2 < NOTICE * NOTICE;
      const want = this.movers.some((p) => near(p, 1.6)) || (watcher !== null && near(watcher, 2.8)) ? 1 : 0;
      if (d.open === want) continue;
      d.open = want ? Math.min(1, d.open + dt * SLIDE) : Math.max(0, d.open - dt * SLIDE * 0.6);
      this.plan.slide(d);
    }
    this.glare += ((this.alarmed ? 1 : 0) - this.glare) * damp(4, dt);
    if (!this.alarmed && this.glare < 0.002) this.glare = 0;
  }
  openCrate(i: number) { const c = this.crates[i]; if (c) c.open = true; }

  /** Call before the world is drawn, with the camera in system space, after `pos` and `quat` are set. */
  update(dt: number, time: number, cam: THREE.Vector3) {
    this.time.value = time % 3600;
    this.toLocal(cam, eye);
    const at = this.roomNear(eye);
    this.tick(dt, this.shown(at) ? eye : null);
    if (this.stage === 0) { this.stage = 1; this.work.add(this.raise()); }
    if (!this.work.idle) this.work.run(6);
    const on = this.stage === 2 && this.shown(at), u = this.u;
    this.group.visible = this.fx.visible = on;
    if (!on || !u) return;
    this.group.quaternion.copy(this.quat);
    this.fx.quaternion.copy(this.quat);
    (u.uEyeL!.value as THREE.Vector3).copy(eye);
    (u.uSunL!.value as THREE.Vector3).copy(this.pos).negate().normalize().applyQuaternion(this.inv);
    planetshine(this.world.nearest, this.pos, u.uShineE!.value as THREE.Color, this.shine);
    this.see(at);
    this.shineLamps(time);
    for (const l of this.lids) {
      if (l.crate.open && l.t < 1) l.t = Math.min(1, l.t + dt * 1.7);
      if (l.t === l.was) continue;
      l.was = l.t;
      const e = l.t * l.t * (3 - 2 * l.t);
      // Lids come forward as they rise, clear of the wall behind.
      l.mesh.matrix.multiplyMatrices(l.at, swing.makeRotationAxis(l.lid.axis === 'x' ? AX : AY, l.lid.swing * e).setPosition(0, 0, l.lid.axis === 'x' ? 0.21 * e : 0));
      l.mesh.matrixWorldNeedsUpdate = true;
    }
  }

  /** The room a camera is in, or squeezed against the wall of. */
  private roomNear(p: THREE.Vector3): Room | null {
    let best: Room | null = null, bd = 0.7;
    for (const r of this.plan.rooms) { const d = Math.max(r.x0 - p.x, p.x - r.x1, r.z0 - (r.front ? 1 : 0) - p.z, p.z - r.z1, r.y - 0.5 - p.y, p.y - r.y - r.h, 0); if (d < bd) { bd = d; best = r; } }
    return best;
  }
  /** Rooms are drawn only if an open door leads the eye there. */
  private see(at: Room | null) {
    const seen = new Set<Room>(at ? [at] : this.plan.rooms);
    if (at) for (const r of seen) for (const d of this.doors) if (d.open > 0.01) { if (d.a === r) seen.add(d.b); else if (d.b === r) seen.add(d.a); }
    for (const c of this.cabins) c.mesh.visible = c.seen = seen.has(c.room);
    for (const l of this.leaves) {
      const on = l.door.open < 0.985 && (seen.has(l.door.a) || seen.has(l.door.b));
      l.mesh.forEach((m, i) => {
        m.visible = on;
        const s = (i ? 1 : -1) * (l.door.w / 2) * l.door.open, k = l.door.ax === 'x' ? 14 : 12;
        if (on && m.matrix.elements[k] !== s) { m.matrix.elements[k] = s; m.matrixWorldNeedsUpdate = true; }
      });
    }
    for (const l of this.lids) l.mesh.visible = seen.has(l.crate.piece.room);
    this.look(seen);
    for (const e of this.extras) e.mesh.visible = !e.room || seen.has(e.room);
  }
  /** For whatever `dress` added. */
  protected look(_seen: ReadonlySet<Room>) { /* nothing extra */ }
  private shineLamps(time: number) {
    const u = this.u!, p = clamp(this.power, 0, 1), a = this.glare, G = this.lights!, beat = (z: number) => 0.12 + 0.88 * Math.pow(0.5 + 0.5 * Math.sin((time % 3600) * 4.4 - z * 0.16), 2);
    u.uAlarm!.value = Math.max(a, (1 - p) * 0.35);
    // A tired reactor drops one room at a time.
    const level = (i: number) => { if (p > 0.985) return 1; const n = Math.sin(time * 9.7 + i * 2.4) * Math.sin(time * 3.1 + i * 5.1) + 0.5 * Math.sin(time * 31 + i); return (0.08 + 0.92 * p) * (n > 1.7 * p - 0.35 ? 0.22 : 1); };
    G.reset();
    for (const c of this.cabins) {
      const l = level(c.room.i), dim = l * (1 - 0.62 * a);
      (c.u.uDim!.value as THREE.Color).setRGB(dim, dim * (1 - 0.06 * a), dim * (1 - 0.1 * a));
      c.u.uPower!.value = 0.12 + 0.88 * l;
      if (c.seen) for (const s of this.sparks) if (s.room === c.room.i) { const k = s.alarm ? a * beat(s.p[2]) * 1.6 : dim * 0.35; if (k > 0.01) G.add(...s.p, s.size, s.c[0] * k, s.c[1] * k, s.c[2] * k); }
    }
    const mean = level(99) * (1 - 0.62 * a);
    (u.uDim!.value as THREE.Color).setRGB(mean, mean, mean);
    u.uPower!.value = 0.12 + 0.88 * mean;
    G.flush();
    (this.steam!.mesh.material.uniforms.uC!.value as THREE.Color).setRGB(0.25 * mean + 0.3 * a * beat(0), 0.24 * mean + 0.02 * a, 0.23 * mean + 0.01 * a);
  }

  // ------------------------------------------------------------ solid ground

  whereIs(p: THREE.Vector3): string | null { return this.plan.whereIs(p)?.name ?? null; }
  floor(x: number, y: number, z: number): number | null { return this.plan.solids.floor(x, y, z); }
  collide(p: THREE.Vector3, r: number) {
    this.plan.solids.collide(p, r);
    if (this.plan.whereIs(p)) return;
    // Out of every room: back into the nearest, from the roof as much as from the side.
    let best = Infinity, bx = p.x, by = p.y, bz = p.z;
    for (const q of this.plan.rooms) {
      const x = clamp(p.x, q.x0 + r, q.x1 - r), y = clamp(p.y, q.y, q.y + q.h - 1.9), z = clamp(p.z, q.z0 + r, q.z1 - r), d = (x - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2;
      if (d < best) { best = d; bx = x; by = y; bz = z; }
    }
    p.set(bx, by, bz);
  }
  ceiling(x: number, y: number, z: number): number {
    let top = -Infinity, under = -Infinity, lid = Infinity;
    for (const q of this.plan.rooms) {
      if (x < q.x0 - 0.16 || x > q.x1 + 0.16 || z < q.z0 - 0.16 || z > q.z1 + 0.16 || y < q.y - 0.8) continue;
      if (y < q.y + q.h) top = Math.max(top, q.y + q.h);
      else if (q.y > under) { under = q.y; lid = q.y + q.h; }
    }
    return Math.min(top > -Infinity ? top : lid, this.plan.solids.ceiling(x, y, z));
  }
  /** Whether two points can see each other past walls, furniture and shut doors. */
  sight(a: THREE.Vector3, b: THREE.Vector3): boolean { return this.plan.solids.sight(a, b); }
  /** First thing a shot meets. `dir` must be a unit vector. */
  ray(from: THREE.Vector3, dir: THREE.Vector3, max: number): Hit | null { return this.plan.solids.ray(from, dir, max); }
  /** Metres from the outside of the hull, negative within. */
  clearance(at: THREE.Vector3): number {
    const x = Math.abs(at.x) - this.half.x, y = Math.abs(at.y) - this.half.y, z = Math.abs(at.z) - this.half.z;
    return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(0, Math.max(x, y, z));
  }
  sheltered(p: THREE.Vector3): boolean { return !!this.plan.whereIs(p); }

  dispose() {
    this.dead = true;
    this.work.clear();
    for (const t of this.trash) t.dispose();
    this.trash.length = this.cabins.length = this.leaves.length = this.lids.length = this.extras.length = 0;
    this.stage = 3;
    this.world.scene.remove(this.group);
    this.world.fx.remove(this.fx);
  }
}
