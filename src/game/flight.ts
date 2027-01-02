import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../core/math';
import { Afloat, afloat } from './afloat';
import type { PlanetBody } from '../render/planet';
import type { Deck } from '../render/flagship';
import type { Dock } from '../render/station';
import type { World } from '../render/world';
import type { CityLayout } from '../universe/citylayout';
import type { CitySite } from '../universe/terrain';

/** A place to come down at, planet axes. `wild`: bare ground picked beforehand, with no pad to wait for. */
interface Aim { x: number; y: number; z: number; wild?: boolean; /** What whoever steps out should be looking at. */ face?: { x: number; y: number; z: number } }
export type FlightMode = 'fly' | 'pulse' | 'landing' | 'landed' | 'takeoff';
export interface FlightInput {
  x: number; y: number; roll: number; lift: number; throttleUp: boolean; throttleDown: boolean; boost: boolean;
}

/** Anything worth pointing the ship at. */
export interface Mark {
  key: string;
  name: string;
  kind: string;
  /** Live position in system space. */
  pos: THREE.Vector3;
  radius: number;
  /** The world itself, or the one it belongs to. */
  body: PlanetBody;
  station?: Deck;
  city?: CitySite;
  /** A place in empty space: how far short of it to stop. */
  spot?: number;
}

/** Something that moves by itself and is worth not flying past. */
export interface Quarry { pos: THREE.Vector3; radius: number }
/** How far from a ship's side to stop: near enough to read the name on it. */
export const berthing = (q: Quarry) => clamp(q.radius * 0.5, 70, 420);

const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const m4 = new THREE.Matrix4();

/** A hand on the controls that means it. */
const firm = (i: FlightInput) => Math.hypot(i.x, i.y) > 0.4 || i.throttleUp || i.throttleDown || i.lift !== 0 || i.roll !== 0;

/** Quaternion whose -Z looks along `f` with +Y near `up`. */
export function lookQuat(f: THREE.Vector3, up: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  const z = f.clone().negate().normalize();
  const x = up.clone().cross(z);
  if (x.lengthSq() < 1e-8) x.set(1, 0, 0).cross(z);
  x.normalize();
  return out.setFromRotationMatrix(m4.makeBasis(x, z.clone().cross(x), z));
}

/**
 * Forgiving flight. Top speed follows height, so the same throttle suits skimming a valley and
 * crossing orbit, and closing on a planet slows you down by itself. The ground cannot kill you.
 */
export class Flight {
  readonly pos = V();
  readonly quat = new THREE.Quaternion();
  readonly vel = V();
  mode: FlightMode = 'fly';
  throttle = 0.4;
  /** Eased values for the ship model, sound and camera. */
  boost = 0;
  pulse = 0;
  gear = 0;
  shake = 0;
  target: Mark | null = null;
  stations: Deck[] = [];
  /** Buildings on the world below, when it has any. */
  city: CityLayout | null = null;
  /** The player's own colony on the world below: where to come down, and what not to come down on. */
  plot: { body: PlanetBody; origin: THREE.Vector3; berth(size: number): { dir: THREE.Vector3; h: number; fwd: THREE.Vector3 } | null; roof(d: THREE.Vector3): number } | null = null;
  /** Ground that is spoken for: nobody lands on it. Planet axes. */
  shun: (n: PlanetBody, dir: THREE.Vector3) => boolean = () => false;
  /** Set from the start of a docking run until the ship is clear again. */
  berth: { station: Deck; dock: Dock; /** Lying alongside, outside, instead of on a pad. */ aside?: boolean } | null = null;
  attached: PlanetBody | null = null;
  /** Fires with a reason the player should hear about. */
  onEvent: (e: 'beside' | 'landed' | 'takeoff' | 'pulse-on' | 'pulse-off' | 'arrived' | 'bump' | 'docked' | 'horizon' | 'pressure' | 'hot') => void = () => {};
  private rates = V();
  private lastSpin = new THREE.Quaternion();
  private land = { dir: V(), fwd: V(), h: 0, up: V() };
  private parked = { pos: V(), quat: new THREE.Quaternion() };
  private pulseAge = 0;
  private groundCache = { h: 0, t: -1 };
  private lifted = 0;
  private leg = 0;
  private last = V();
  private moan = 0;
  /** Seconds left of turning to face what we came to see. */
  private admire = 0;
  /** Flying itself to the target, start to finish. Any firm hand on the controls ends it. */
  auto = false;
  /** Flying itself to a ship, and staying beside it until told otherwise. */
  tail: Quarry | null = null;
  /** The ship that has been picked out. Near it, speed is counted from its speed, and falls as you close in. */
  pace: Quarry | null = null;
  /** A ship merely in the way. Boost ignores it. */
  ahead: Quarry | null = null;
  /** Ships with sides to bump into. */
  hulls: readonly { pos: THREE.Vector3; quat: THREE.Quaternion; half: THREE.Vector3; radius: number; held?: boolean }[] = [];
  /** Beside `tail`, with its speed matched. */
  beside = false;
  /** How fast the quarry is going, as seen from here, wherever here is turning to. */
  readonly drift = V();
  private seen = { of: null as Quarry | null, pos: V() };
  /** Long descents aim here until the town's own pads are known. */
  private seek: { x: number; y: number; z: number } | null = null;
  /** Coming down in no time at all, as soon as it is known where. */
  snap = false;

  /** Speed and turning against the first ship's, and the size of this one. */
  perf: { speed: number; turn: number; clearance: number; radius: number; /** Too large to go indoors or to land. */ big?: boolean } = { speed: 1, turn: 1, clearance: 2.65, radius: 10 };
  /** Fastest it makes sense to go just now, before boost. */
  limit = Infinity;
  /** Near something that keeps its own place in the sky, the ship does too, instead of turning with the world. */
  free = false;
  /** Walls and hillsides, for a ship under its pilot's own hand. Either returns true if that was the end of it. */
  hard: { walls(from: THREE.Vector3, dt: number, firm: boolean): boolean; ground(closing: number): boolean } | null = null;
  private from = V();
  /** How far down a giant lets anybody in, metres from its cloud tops, or null if the clouds are as far as it goes. */
  giantFloor: (n: PlanetBody) => number | null = () => null;

  /** Pose on the deck, so that a moving deck takes the ship with it. */
  private held = { pos: V(), quat: new THREE.Quaternion(), on: null as Deck | null };

  constructor(private world: World) {}

  get speed() {
    return this.vel.length();
  }
  get body() {
    return this.attached ?? this.world.nearest;
  }
  altitude(p = this.pos) {
    return p.distanceTo(this.body.pos) - this.body.def.radius;
  }
  up(out: THREE.Vector3) {
    return out.copy(this.pos).sub(this.body.pos).normalize();
  }
  /** Height over ground or sea. */
  get clear() {
    return this.altitude() - this.ground();
  }
  private ground(p = this.pos) {
    if (this.body.giant) return this.giantFloor(this.body) ?? 0;
    const h = Math.max(this.body.groundHeight(p), this.roof(p));
    return this.body.def.ocean ? Math.max(h, 0) : h;
  }

  private roof(p: THREE.Vector3) {
    const P = this.plot?.body === this.body ? this.plot : null;
    if (!this.city && !P) return -Infinity;
    const l = this.body.toLocal(p, V()), near = P && l.distanceTo(P.origin) < 400;
    l.normalize();
    return Math.max(this.city?.roof(l.x, l.y, l.z) ?? -Infinity, near ? P.roof(l) : -Infinity);
  }
  /** Metres to the nearest station's hull, roughly. */
  stationGap(p = this.pos) {
    let gap = Infinity;
    for (const s of this.stations) gap = Math.min(gap, p.distanceTo(s.pos) - s.radius);
    return gap;
  }

  /** Being near a world means turning with it. Call right after planets spin. */
  carry() {
    if (this.berth) {
      const s = this.berth.station, h = this.held;
      if (h.on === s) {
        s.toWorld(h.pos, this.pos);
        this.quat.copy(s.quat).multiply(h.quat);
      }
      return;
    }
    const n = this.world.findNearest(this.pos);
    const near = !this.free && this.pos.distanceTo(n.pos) < n.def.radius * 1.7;
    const next = near ? n : null;
    if (next !== this.attached) {
      this.attached = next;
      if (next) this.lastSpin.copy(next.quat);
      return;
    }
    if (!next) return;
    if (this.mode === 'landed') {
      if (afloat.on) { this.parked.pos.copy(afloat.pos); this.parked.quat.copy(afloat.quat); }
      this.pos.copy(this.parked.pos).applyQuaternion(next.quat).add(next.pos);
      this.quat.copy(next.quat).multiply(this.parked.quat);
    } else {
      q1.copy(next.quat).multiply(q2.copy(this.lastSpin).invert());
      this.pos.sub(next.pos).applyQuaternion(q1).add(next.pos);
      this.vel.applyQuaternion(q1);
      this.quat.premultiply(q1).normalize();
      this.seen.pos.sub(next.pos).applyQuaternion(q1).add(next.pos);
      this.drift.applyQuaternion(q1);
    }
    this.lastSpin.copy(next.quat);
  }

  canPulse(): string | null {
    const n = this.body;
    const need = Math.max(n.atmoTop * 0.8, n.def.radius * 0.05);
    if (this.altitude() < need) return `Too low for the pulse drive. Climb to ${Math.round(need / 1000)} km first`;
    return null;
  }
  togglePulse(): string | null {
    if (this.mode === 'pulse') {
      this.endPulse('pulse-off');
      return null;
    }
    if (this.mode !== 'fly') return 'You cannot use the pulse drive while landed. Press W to take off';
    const why = this.canPulse();
    if (why) return why;
    this.mode = 'pulse';
    this.pulseAge = 0;
    this.onEvent('pulse-on');
    return null;
  }
  private endPulse(e: 'pulse-off' | 'arrived') {
    this.mode = 'fly';
    this.throttle = e === 'arrived' ? 0.35 : 0.5;
    this.admire = e === 'arrived' && (this.target?.station || this.target?.city || this.target?.spot) ? 4 : 0;
    this.onEvent(e);
  }

  /** How far from a body's surface the pulse drive lets go. */
  static arriveAlt(p: PlanetBody) {
    return p.def.ring ? p.def.ring.outer * 1.25 - p.def.radius : p.def.radius * (p.giant ? 1.1 : 0.9);
  }

  /** The deck that would take the ship in from here: the one picked as the target if it can, or the closest. */
  dockable(): Deck | null {
    const near = this.stations.filter((s) => this.pos.distanceTo(s.pos) < s.radius + 9000 || !!s.bulk && s.toLocal(this.pos, V()).distanceTo(s.bulk.at) < s.bulk.r + 7000), far = (s: Deck) => this.pos.distanceTo(s.pos) - s.radius;
    return near.find((s) => this.target?.station && s.pos.distanceTo(this.target.pos) < s.radius) ?? near.sort((x, y) => far(x) - far(y))[0] ?? null;
  }
  toggleLanding(): string | null {
    const st = this.dockable();
    if (st && this.mode === 'fly') return this.startDocking(st);
    if (this.mode === 'landed') {
      this.takeoff();
      return null;
    }
    if (this.mode === 'landing') {
      this.mode = 'fly';
      this.berth = null;
      this.throttle = 0.2;
      return null;
    }
    if (this.mode !== 'fly') return null;
    const n = this.body;
    if (n.giant) return 'Cannot land: this planet has no solid ground';
    if (this.perf.big) return 'Cannot land: this ship is too big. Dock at a station, or change to a smaller ship there';
    if (!this.attached) return 'Cannot land: too far from a planet. Fly closer first';
    this.seek = null;
    const alt = this.clear, town = this.target?.body === n && this.target.city;
    // From high up, or for a town further off, the ship makes its own way down.
    if (town && (alt > 4000 || this.pos.distanceTo(this.target!.pos) > 15_000)) return this.descend(n, town);
    if (alt > 4000) {
      const l = n.toLocal(this.pos, V()).normalize(), near = n.terrain?.cityWorld ? l : null;
      if (near) return this.descend(n, near);
    }
    if (this.findPad(n)) {
      this.mode = 'landing';
      return null;
    }
    // Over water she comes down on the water.
    if (this.findSea(n)) { this.mode = 'landing'; return null; }
    const near = this.findSpot(n);
    if (!near && this.findSea(n, 3000)) { this.mode = 'landing'; return 'No flat ground here. Landing on the water'; }
    if (!near && !this.findSpot(n, 160_000)) return 'Cannot land: no flat ground within 160 km. Try another part of this planet';
    this.mode = 'landing';
    return near ? null : 'No flat ground here. Flying to the nearest';
  }

  private descend(n: PlanetBody, to: Aim): null {
    this.seek = to.wild ? null : { x: to.x, y: to.y, z: to.z };
    this.land.dir.set(to.x, to.y, to.z).normalize();
    this.land.up.copy(this.land.dir);
    this.land.h = Math.max(n.heightAt(this.land.dir), 0) + 300;
    this.land.fwd.set(0, 1, 0).cross(this.land.dir).normalize();
    // Out in the open nobody has to lay out a pad first.
    if (to.wild) { const h = this.land.h = n.heightAt(this.land.dir); this.land.up.copy(this.slope(n, this.land.dir, h).normal); /* A low beach is still a beach: field.ts landing() sends her to one behind a harbour. */ if (n.def.ocean && h < 1.2) this.lie(n, this.land.dir, 1500); }
    // The way out of the ship is to the left and a little forward: stand so that what one came for is there, and not behind the hull.
    if (to.face) { const u = this.land.dir, d = V().set(to.face.x, to.face.y, to.face.z).sub(u); d.addScaledVector(u, -d.dot(u)); if (d.lengthSq() > 1e-12) { d.normalize(); this.land.fwd.copy(d).multiplyScalar(0.573).addScaledVector(d.cross(u), 0.819); } }
    this.mode = 'landing';
    return null;
  }
  /** Swaps the rough goal for a real pad once the streets are laid out. */
  private settleOn(n: PlanetBody) {
    if (this.seek && this.plotNear(n, a.set(this.seek.x, this.seek.y, this.seek.z), 800) && this.takePlot()) { this.seek = null; return; }
    if (!this.seek || !this.city) return;
    const at = this.seek, pad = this.city.pad(at.x, at.y, at.z, 14_000);
    if (!pad) return;
    this.seek = null;
    this.land.dir.set(...pad.dir);
    this.land.up.copy(this.land.dir);
    this.land.h = pad.h;
    this.land.fwd.set(...pad.heading);
    void n;
  }

  private plotNear(n: PlanetBody, dir: THREE.Vector3, reach: number) { return this.plot?.body === n && dir.angleTo(this.plot.origin) * n.def.radius < reach; }
  private takePlot(): boolean {
    const s = this.plot!.berth(this.perf.radius);
    if (!s) return false;
    this.land.dir.copy(s.dir);
    this.land.up.copy(s.dir);
    this.land.h = s.h;
    this.land.fwd.copy(s.fwd);
    return true;
  }
  private findPad(n: PlanetBody): string | null {
    if (this.plotNear(n, n.toLocal(this.pos, V()), 1500) && this.takePlot()) return 'home';
    if (!this.city) return null;
    const l = n.toLocal(this.pos, V()).normalize();
    // In town, always use the port. Out in the country, only if it is close.
    const pad = this.city.pad(l.x, l.y, l.z, n.terrain?.cityAt(l.x, l.y, l.z, 1.5) ? 14_000 : 3000);
    if (!pad) return null;
    this.land.dir.set(...pad.dir);
    this.land.up.copy(this.land.dir);
    this.land.h = pad.h;
    this.land.fwd.set(...pad.heading);
    return pad.name;
  }

  /** Up beside something, however it happens to be lying, and hold there. */
  comeAlongside(station: Deck, dock: Dock) {
    this.berth = { station, dock, aside: true };
    this.leg = 3;
    this.auto = false;
    this.mode = 'landing';
  }
  /** Where a ship too big for the hall waits: off to one side of the front door, facing out. */
  private roads(s: Deck): Dock {
    const p = s.approach.clone().setLength(s.radius + this.perf.radius * 1.6 + 80);
    p.x += s.radius * 0.35 + this.perf.radius;
    return { pos: p, quat: new THREE.Quaternion().setFromAxisAngle(V().set(0, 1, 0), Math.PI) };
  }
  /** Nose first to a door: onto the line, then in along it. */
  private stepHeadOn(dt: number) {
    const { station: s, dock } = this.berth!, want = V().copy(dock.pos).sub(s.toLocal(this.pos, V())), d = want.length(), out = -want.z, wide = Math.hypot(want.x, want.y);
    // Too far off the line to go any nearer yet.
    if (wide > 4 + out * 0.4) want.z = Math.max(0, 60 - out);
    want.setLength(Math.min(clamp(d * 0.22, 5, 44), Math.max(d * 1.1, 0.35))).applyQuaternion(s.quat);
    this.vel.lerp(want, damp(2.2, dt));
    this.pos.addScaledVector(this.vel, dt);
    this.quat.slerp(q2.copy(s.quat).multiply(dock.quat), damp(1.2, dt));
    if (d < 0.15 && this.quat.angleTo(q2) < 0.02) this.join(s, dock);
  }
  private stepAlongside(dt: number) {
    if (Math.abs(this.berth!.dock.pos.x) < 1) return this.stepHeadOn(dt);
    const { station: s, dock } = this.berth!, p = s.toLocal(this.pos, V()), d = p.distanceTo(dock.pos), side = Math.sign(dock.pos.x) || 1;
    // Round to the right side first, well clear, then straight in.
    const off = Math.hypot(p.y - dock.pos.y, p.z - dock.pos.z), lined = off < 4 && (p.x - dock.pos.x) * side > -1, goal = V().copy(dock.pos);
    if (!lined) goal.x += side * (30 + this.perf.radius * 0.6);
    // On the far side, over the top is quicker than through.
    if (!lined && p.x * side < Math.abs(dock.pos.x) * 0.6) goal.y += (p.y < 0 ? -1 : 1) * (s.radius * 0.7 + this.perf.radius * 1.6 + 20);
    const want = goal.sub(p), l = want.length();
    want.multiplyScalar(Math.min(lined ? 14 : clamp(l * 0.5, 8, 260), Math.max(l * 1.1, 0.35)) / Math.max(l, 1e-3)).applyQuaternion(s.quat);
    if (!lined) this.shove(s, 14 + this.perf.radius * 1.3, want);
    this.vel.lerp(want, damp(lined ? 4 : 2.2, dt));
    this.pos.addScaledVector(this.vel, dt);
    this.quat.slerp(q2.copy(s.quat).multiply(dock.quat), damp(d < 400 ? 1.5 : 0.7, dt));
    if (lined && d < 0.08 && this.quat.angleTo(q2) < 0.02) this.join(s, dock);
  }
  private join(s: Deck, dock: Dock) {
    s.toWorld(dock.pos, this.pos);
    this.quat.copy(s.quat).multiply(dock.quat);
    this.vel.set(0, 0, 0);
    this.mode = 'landed';
    this.shake = 0.3;
    this.onEvent('docked');
  }
  private startDocking(station: Deck): string | null {
    if (this.perf.big) {
      this.comeAlongside(station, this.roads(station));
      return null;
    }
    // Take whichever berth is closer to the middle of the ship's path.
    const l = station.toLocal(this.pos, V());
    const dock = [...station.docks].sort((p, q) => Math.abs(p.pos.x - l.x) - Math.abs(q.pos.x - l.x))[0]!;
    this.berth = { station, dock };
    this.leg = l.z > dock.pos.z + 200 && Math.hypot(l.x - dock.pos.x, l.y - dock.pos.y) < (l.z - dock.pos.z) * 0.35 ? 1 : 0;
    this.mode = 'landing';
    return null;
  }

  /** Round to the front, straight in through the mouth, over the pad, down. */
  private stepDocking(dt: number) {
    if (this.berth!.aside) return this.stepAlongside(dt);
    const { station: s, dock } = this.berth!;
    const p = s.toLocal(this.pos, V()), D = this.pad(dock);
    const goal = V();
    let top = 260;
    if (this.leg === 0) {
      goal.copy(s.approach);
      const side = Math.hypot(p.x, p.y);
      // Behind the station: swing wide first.
      if (p.z < s.approach.z * 0.75) goal.set(side < 1 ? 1 : p.x / side, side < 1 ? 0 : p.y / side, 0).multiplyScalar(s.radius * 1.7).setZ(Math.min(p.z + 900, s.approach.z));
      top = clamp(p.distanceTo(s.approach) * 0.5, 120, 1400);
      // There is a moon in the way: round it, a little at a time, well clear of the guns.
      if (s.bulk) {
        const u = p.clone().sub(s.bulk.at), g = s.approach.clone().sub(s.bulk.at), far = u.angleTo(g);
        if (far > 0.22) { const ax = u.clone().cross(g); if (ax.lengthSq() < 1) ax.set(1, 0, 0); goal.copy(u).applyAxisAngle(ax.normalize(), 0.2).setLength(Math.max(s.bulk.r + 1500, Math.min(u.length(), s.bulk.r + 4000))).add(s.bulk.at); top = 1900; }
        else goal.copy(s.approach);
      }
      if (p.distanceTo(s.approach) < 120) this.leg = 1;
    } else if (this.leg === 1) {
      goal.set(D.x, D.y + 7, D.z);
      const off = Math.hypot(p.x - D.x, p.y - D.y - 7), ahead = p.z - D.z;
      // Line up well before the door.
      if (off > 12 && ahead > 320) goal.z = p.z - Math.max(10, ahead - 320) * 0.5;
      top = clamp(ahead * 0.45, 5, 240);
      if (p.distanceTo(goal) < 1.2) this.leg = 2;
    } else {
      goal.copy(D);
      top = 3.2;
    }
    const want = goal.sub(p);
    const d = want.length();
    want.multiplyScalar(Math.min(top, Math.max(d * 1.1, 0.35)) / Math.max(d, 1e-3)).applyQuaternion(s.quat);
    if (this.leg === 0) this.shove(s, 140 + this.perf.radius, want);
    this.vel.lerp(want, damp(this.leg === 2 ? 5 : 2.2, dt));
    this.pos.addScaledVector(this.vel, dt);
    if (this.leg === 0 && this.vel.lengthSq() > 100) lookQuat(this.vel, a.set(0, 1, 0).applyQuaternion(s.quat).clone(), q2);
    else q2.copy(s.quat).multiply(dock.quat);
    this.quat.slerp(q2, damp(1.7, dt));
    if (this.leg === 2 && d < 0.06) {
      s.toWorld(D, this.pos);
      this.quat.copy(s.quat).multiply(dock.quat);
      this.vel.set(0, 0, 0);
      this.mode = 'landed';
      this.shake = 0.2;
      this.onEvent('docked');
    }
  }

  /** Up, about turn, and out of the door. */
  private stepUndock(dt: number) {
    const { station: s, dock, aside } = this.berth!;
    const p = s.toLocal(this.pos, V());
    this.lifted += dt;
    if (aside) {
      // Sideways off the locks, then away.
      const side = Math.sign(dock.pos.x) || 1, gone = Math.abs(p.x - dock.pos.x);
      this.vel.lerp(V().set(side * (4 + gone * 0.7), 0, 0).applyQuaternion(s.quat), damp(1.6, dt));
      this.pos.addScaledVector(this.vel, dt);
      if (gone > 40 + this.perf.radius * 0.5) {
        this.mode = 'fly';
        this.throttle = 0.2;
        this.berth = null;
      }
      return;
    }
    const turned = smoothstep(1.5, 5, this.lifted);
    const want = V().set((dock.pos.x - p.x) * 0.5, (this.pad(dock).y + 7 - p.y) * 0.8, lerp(0, clamp(12 + (p.z - dock.pos.z) * 0.9, 0, 260), smoothstep(3.6, 6.5, this.lifted))).applyQuaternion(s.quat);
    this.vel.lerp(want, damp(2.4, dt));
    this.pos.addScaledVector(this.vel, dt);
    this.quat.copy(s.quat).multiply(q2.setFromAxisAngle(a.set(0, 1, 0), turned * Math.PI));
    if (p.z > s.approach.z * 0.7) {
      this.mode = 'fly';
      this.throttle = 0.5;
      this.berth = null;
    }
  }

  /** Adds a push away from a station's hull to `v` once closer than `keep` metres. Returns the distance. */
  private shove(s: Deck, keep: number, v: THREE.Vector3): number {
    const l = s.toLocal(this.pos, V()), d = s.clearance(l);
    if (d > keep) return d;
    const e = 4, g = V();
    g.set(s.clearance(b.copy(l).setX(l.x + e)) - d, s.clearance(b.copy(l).setY(l.y + e)) - d, s.clearance(b.copy(l).setZ(l.z + e)) - d);
    if (g.lengthSq() < 1e-6) g.copy(l);
    g.normalize().applyQuaternion(s.quat);
    const into = v.dot(g), k = 1 - Math.max(d, 0) / keep;
    if (into < 0) v.addScaledVector(g, -into * k);
    v.addScaledVector(g, k * keep * 0.6);
    return d;
  }

  /** Water deep enough to lie in: right under the ship, or with `far` set, somewhere about. */
  private findSea(n: PlanetBody, far = 0): boolean {
    if (!n.def.ocean) return false;
    this.land.fwd.set(0, 0, -1).applyQuaternion(this.quat).applyQuaternion(q1.copy(n.quat).invert());
    return this.lie(n, n.toLocal(this.pos, V()).normalize(), far);
  }
  private lie(n: PlanetBody, at: THREE.Vector3, far: number): boolean {
    const L = this.land, R = n.def.radius, e = V().set(0, 1, 0).cross(at).normalize(), f = V().copy(at).cross(e), d = V(), room = this.perf.radius / R;
    const wet = (p: THREE.Vector3) => Afloat.fits(n, n.heightAt(p), this.perf.clearance);
    for (let i = 0; i < (far ? 260 : 1); i++) {
      const w = i * 2.4, r = (far * Math.sqrt(i / 260)) / R;
      d.copy(at).addScaledVector(e, Math.cos(w) * r).addScaledVector(f, Math.sin(w) * r).normalize();
      if (!wet(d) || this.shun(n, d) || [0, 1.57, 3.14, 4.71].some((k) => !wet(V().copy(d).addScaledVector(e, Math.cos(k) * room).addScaledVector(f, Math.sin(k) * room).normalize()))) continue;
      if (this.city && this.city.roof(d.x, d.y, d.z) > 0) continue;
      L.dir.copy(d); L.up.copy(d); L.h = Afloat.sink(this.perf.clearance); L.fwd.addScaledVector(d, -L.fwd.dot(d));
      if (L.fwd.lengthSq() < 1e-4) L.fwd.copy(e); L.fwd.normalize();
      return true;
    }
    return false;
  }
  /** Whether where she is coming down is the sea. */
  get wet() { return !this.berth && !!this.body.def.ocean && this.land.h === Afloat.sink(this.perf.clearance); }

  /** Looks under the ship, or with `far` set, spirals outward to the first decent ground. */
  private findSpot(n: PlanetBody, far = 0): boolean {
    const up = this.up(V()), fwd = a.set(0, 0, -1).applyQuaternion(this.quat).clone();
    fwd.addScaledVector(up, -fwd.dot(up)).normalize();
    const side = fwd.clone().cross(up);
    let best = Infinity;
    const reach = far || clamp(this.clear * 0.6, 40, 500);
    const tries = far ? 700 : 40;
    for (let i = 0; i < tries; i++) {
      const ang = i * 2.4, r = reach * Math.pow(i / tries, far ? 1 : 0.5);
      if (far && best < Infinity) break;
      const p = V().copy(this.pos).addScaledVector(fwd, Math.cos(ang) * r + (far ? 0 : reach * 0.3)).addScaledVector(side, Math.sin(ang) * r);
      const dir = n.toLocal(p, V()).normalize();
      const h = n.heightAt(dir);
      if (n.def.ocean && h < 2) continue;
      if ((this.plotNear(n, dir, 400) && this.plot!.roof(dir) > -Infinity) || this.shun(n, dir)) continue;
      const { normal, rough } = this.slope(n, dir, h);
      const s = (1 - normal.dot(dir)) * 30 + rough * 0.6 + (r / reach) * 0.4;
      if (normal.dot(dir) < 0.9 || s > best) continue;
      best = s;
      this.land.dir.copy(dir);
      this.land.up.copy(normal);
      this.land.h = h;
    }
    if (best === Infinity) return false;
    this.land.fwd.copy(fwd).applyQuaternion(q1.copy(n.quat).invert());
    return true;
  }

  /** Best-fit ground plane under the landing gear, in planet axes. */
  private slope(n: PlanetBody, dir: THREE.Vector3, h: number) {
    const R = n.def.radius;
    const t = V().set(0, 1, 0).cross(dir);
    if (t.lengthSq() < 0.01) t.set(1, 0, 0).cross(dir);
    t.normalize();
    const s = dir.clone().cross(t);
    const at = (x: number, y: number) => n.heightAt(V().copy(dir).addScaledVector(t, x / R).addScaledVector(s, y / R).normalize());
    const hx1 = at(4, 0), hx0 = at(-4, 0), hy1 = at(0, 5), hy0 = at(0, -5);
    const normal = dir.clone().addScaledVector(t, -(hx1 - hx0) / 8).addScaledVector(s, -(hy1 - hy0) / 10).normalize();
    return { normal, rough: Math.abs(hx1 + hx0 - 2 * h) + Math.abs(hy1 + hy0 - 2 * h) };
  }

  takeoff() {
    if (this.mode !== 'landed') return;
    this.mode = 'takeoff';
    afloat.leave();
    this.lifted = 0;
    this.throttle = 0.15;
    this.vel.set(0, 0, 0);
    this.onEvent('takeoff');
  }

  /** Puts the ship down instantly beside a point: used when calling it over. */
  parkNear(n: PlanetBody, local: THREE.Vector3) {
    afloat.leave();
    this.berth = null;
    this.attached = n;
    this.lastSpin.copy(n.quat);
    this.pos.copy(local).normalize().multiplyScalar(n.def.radius + n.heightAt(local.clone().normalize()) + 120).applyQuaternion(n.quat).add(n.pos);
    lookQuat(a.set(1, 0, 0).addScaledVector(this.up(b), -b.x).clone(), this.up(V()), this.quat);
    this.vel.set(0, 0, 0);
    this.groundCache.t = -1;
    if (this.findPad(n) || this.findSpot(n) || this.findSea(n, 800)) this.mode = 'landing';
    else this.mode = 'fly';
  }

  /**
   * Hangs the ship over a place on a world, already on its way down to it. `at` is in planet axes. With `now` it is
   * down as soon as there is somewhere to stand. False if there is nowhere: the ship is left up there.
   */
  drop(n: PlanetBody, at: Aim, alt: number, now: boolean, town: boolean): boolean {
    const dir = V().set(at.x, at.y, at.z).normalize(), up = dir.clone().applyQuaternion(n.quat), h = Math.max(n.heightAt(dir), 0);
    const pos = up.clone().multiplyScalar(n.def.radius + h + alt).add(n.pos), side = V().set(0, 1, 0).cross(up).normalize();
    this.place(pos, pos.clone().addScaledVector(side, 1000), up);
    this.vel.set(0, 0, 0);
    this.throttle = 0;
    this.attached = n;
    this.lastSpin.copy(n.quat);
    this.groundCache.t = -1;
    this.last.set(0, 0, 0);
    this.seek = null;
    if (this.perf.big) return false;
    if (town) this.descend(n, { x: dir.x, y: dir.y, z: dir.z, wild: at.wild, face: at.face });
    else if (this.findSea(n) || this.findSpot(n) || this.findSpot(n, 160_000)) this.mode = 'landing';
    else return false;
    this.snap = now;
    return true;
  }

  place(pos: THREE.Vector3, look: THREE.Vector3, up = new THREE.Vector3(0, 1, 0)) {
    afloat.leave();
    this.snap = false;
    this.pos.copy(pos);
    lookQuat(look.clone().sub(pos), up, this.quat);
    this.vel.copy(look).sub(pos).normalize().multiplyScalar(2000);
    this.mode = 'fly';
    this.auto = false;
    this.berth = null;
    this.gear = 0;
    this.throttle = 0.3;
    this.attached = null;
    this.rates.set(0, 0, 0);
  }

  /** Runs the whole trip: lift off, climb, pulse, and dock or land. Returns the controls to use. */
  private pilot(inp: FlightInput): FlightInput {
    const t = this.target;
    if (!t || (this.mode !== 'landed' && firm(inp))) {
      this.auto = false;
      return inp;
    }
    const idle = { ...inp, x: 0, y: 0 };
    if (this.mode === 'landed') this.takeoff();
    if (this.mode !== 'fly') {
      if (this.mode === 'landing') this.auto = false;
      return idle;
    }
    if (t.station && this.pos.distanceTo(t.pos) < t.radius + 9000) {
      this.auto = false;
      this.toggleLanding();
      return idle;
    }
    const world = !t.station && !t.city && !t.spot && !!t.body.terrain?.cityWorld;
    if ((t.city || world) && this.attached === t.body) {
      this.auto = false;
      this.toggleLanding();
      return idle;
    }
    if (!this.worthPulse(t)) {
      if (!t.station && !world) {
        this.auto = false;
        return idle;
      }
      this.steerTo(a.copy(t.pos).sub(this.pos));
      return { ...idle, throttleUp: true };
    }
    if (this.canPulse()) {
      const up = this.up(V());
      this.steerTo(a.set(0, 0, -1).applyQuaternion(this.quat).addScaledVector(up, 1.6 - a.dot(up)));
      return { ...idle, throttleUp: true, boost: true };
    }
    this.togglePulse();
    return idle;
  }
  private steerTo(dir: THREE.Vector3) {
    lookQuat(dir, V().set(0, 1, 0).applyQuaternion(this.quat), q2);
    this.quat.slerp(q2, 0.03);
  }

  /** Remembers where on a deck the ship is, for the next frame. */
  private pin() {
    const s = this.berth?.station ?? null, h = this.held;
    h.on = s;
    if (!s) return;
    s.toLocal(this.pos, h.pos);
    h.quat.copy(s.quat).invert().multiply(this.quat);
  }
  /** A different ship now stands where the last one did. */
  refit(perf: Flight['perf']) {
    const up = perf.clearance - this.perf.clearance;
    this.perf = perf;
    if (this.mode !== 'landed' || (!up && (!this.berth || !!this.berth.aside === !!perf.big))) return;
    if (this.berth) this.berthAt(this.berth.station, !!this.berth.aside === !!perf.big ? this.berth.dock : undefined);
    else this.parked.pos.addScaledVector(V().set(0, 1, 0).applyQuaternion(this.parked.quat), up);
  }
  /** Sets the ship down on a deck without the trip. */
  berthAt(station: Deck, dock = this.perf.big ? this.roads(station) : station.docks[0]!) {
    const aside = !!this.perf.big;
    this.berth = { station, dock, aside };
    this.mode = 'landed';
    this.auto = false;
    this.attached = null;
    this.gear = 1;
    this.throttle = 0;
    this.boost = this.pulse = 0;
    this.vel.set(0, 0, 0);
    station.toWorld(aside ? dock.pos : this.pad(dock), this.pos);
    this.quat.copy(station.quat).multiply(dock.quat);
    this.pin();
  }
  /** Where the middle of this ship goes on a pad. Pads are drawn up for the smallest. */
  private pad(d: Dock) { return V().copy(d.pos).setY(d.pos.y + this.perf.clearance - 2.65); }

  /** Where she was last known to be. */
  private good: { pos: THREE.Vector3; quat: THREE.Quaternion } | null = null;
  update(dt: number, inp: FlightInput) {
    const p = this.pos, v = this.vel, q = this.quat, good = (this.good ??= { pos: V(), quat: new THREE.Quaternion() }), fine = () => Number.isFinite(p.x + p.y + p.z + v.x + v.y + v.z + q.x + q.y + q.z + q.w);
    if (fine()) { good.pos.copy(p); good.quat.copy(q); }
    this.move(dt, inp);
    // One bad number would spread to everything on the screen and stay there. Back to where she was a frame ago.
    if (!fine()) {
      console.warn(`The ship lost its position (${this.mode})`);
      p.copy(good.pos); q.copy(good.quat); v.set(0, 0, 0); this.rates.set(0, 0, 0); this.drift.set(0, 0, 0);
      if (!Number.isFinite(this.throttle + this.boost + this.pulse)) this.throttle = this.boost = this.pulse = 0;
    }
    this.pin();
  }
  private move(dt: number, inp: FlightInput) {
    if (this.auto) { this.tail = null; inp = this.pilot(inp); }
    this.watch(dt);
    if (this.tail && (this.mode !== 'fly' || firm(inp))) this.tail = null;
    if (!this.tail) this.beside = false;
    this.boost += ((inp.boost && this.mode === 'fly' ? 1 : 0) - this.boost) * damp(3, dt);
    this.pulse += ((this.mode === 'pulse' ? 1 : 0) - this.pulse) * damp(2.2, dt);
    this.shake *= Math.exp(-dt * 5);
    const wantGear = !(this.wet && (this.mode === 'landing' || this.mode === 'landed' || this.mode === 'takeoff')) && (this.mode === 'landing' && (this.berth ? this.leg > 0 && this.pos.distanceTo(this.berth.station.pos) < 1200 : this.clear < 900)) || this.mode === 'landed' || (this.mode === 'takeoff' && this.lifted < 8);
    this.gear = clamp(this.gear + (wantGear ? 1 : -1) * (dt / 2.6), 0, 1);
    this.moan -= dt;
    switch (this.mode) {
      case 'landed':
        this.vel.set(0, 0, 0);
        afloat.bob(dt);
        if (inp.throttleUp || inp.lift > 0) this.takeoff();
        return;
      case 'landing':
        if (inp.throttleUp || inp.lift > 0) {
          this.mode = 'fly';
          this.berth = null;
          this.throttle = 0.25;
        } else if (this.berth) this.stepDocking(dt);
        else this.stepLanding(dt);
        return;
      case 'takeoff': {
        if (this.berth) {
          this.stepUndock(dt);
          return;
        }
        this.lifted += dt * lerp(4, 22, smoothstep(0, 2.4, this.lifted / 12));
        const up = this.up(a);
        this.vel.copy(up).multiplyScalar(lerp(3, 20, smoothstep(0, 14, this.lifted)));
        this.pos.addScaledVector(this.vel, dt);
        this.level(dt, 1.5, 0);
        if (this.lifted > 28) {
          this.mode = 'fly';
          this.throttle = 0.3;
        }
        return;
      }
      case 'pulse':
        this.stepPulse(dt, inp);
        break;
      default:
        if (this.tail) this.stepTail(dt, this.tail);
        else {
          const own = !this.auto && !!this.hard;
          this.from.copy(this.pos);
          this.stepFly(dt, inp);
          if (own && this.hard!.walls(this.from, dt, Math.hypot(inp.x, inp.y) > 0.3 || inp.roll !== 0)) return;
          this.keepOut(dt, own);
          return;
        }
    }
    this.keepOut(dt);
  }

  private turn(dt: number, inp: FlightInput, gain: number) {
    const curve = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 1.5);
    const dead = Math.hypot(inp.x, inp.y) < 0.05 ? 0 : 1;
    // Quick off the mark, and quicker to stop: a nose that coasts past the target is a nose nobody can aim.
    const k = damp(dead ? 6.5 : 10, dt);
    this.rates.x += (-curve(inp.y) * 1.05 * gain * dead - this.rates.x) * k;
    this.rates.y += (-curve(inp.x) * 1.0 * gain * dead - this.rates.y) * k;
    this.rates.z += (inp.roll * 1.6 - this.rates.z) * k;
    q1.set(this.rates.x * dt * 0.5, this.rates.y * dt * 0.5, this.rates.z * dt * 0.5, 1).normalize();
    this.quat.multiply(q1).normalize();
  }

  /** Rolls the wings toward the horizon, leaning into turns. */
  private level(dt: number, rate: number, bank: number) {
    const up = this.up(b);
    const f = a.set(0, 0, -1).applyQuaternion(this.quat);
    const steep = Math.abs(f.dot(up));
    if (steep > 0.97) return;
    const right = c.set(1, 0, 0).applyQuaternion(this.quat);
    const flat = f.clone().cross(up).normalize();
    const roll = Math.atan2(right.dot(up), right.dot(flat));
    q1.setFromAxisAngle(a.set(0, 0, 1), (bank - roll) * damp(rate * (1 - steep), dt));
    this.quat.multiply(q1).normalize();
  }

  /** Measures the quarry against the frame the ship is in, which may be turning with a world. */
  private watch(dt: number) {
    const q = this.tail ?? this.pace, s = this.seen;
    if (q && s.of === q && dt > 0) {
      a.copy(q.pos).sub(s.pos).divideScalar(dt);
      // Nothing here goes that fast without having been put somewhere else.
      if (a.lengthSq() < 120e3 ** 2) this.drift.lerp(a, damp(10, dt));
    } else if (s.of !== q) this.drift.set(0, 0, 0);
    s.of = q;
    if (q) s.pos.copy(q.pos);
  }
  /** Metres between two hulls, roughly. */
  gapTo(q: Quarry) { return this.pos.distanceTo(q.pos) - q.radius - this.perf.radius; }
  /** Across to a ship, slowing in good time, then along with it for as long as it takes. */
  private stepTail(dt: number, q: Quarry) {
    const to = V().copy(q.pos).sub(this.pos), d = to.length() || 1, left = this.gapTo(q) - berthing(q);
    const closing = left > 0 ? Math.min(left * 0.5, this.topSpeed(this.clear), 4000 * this.perf.speed) : Math.max(left * 0.6, -80);
    const want = this.round(to.divideScalar(d).clone(), d).multiplyScalar(closing).add(this.drift);
    this.vel.lerp(want, damp(this.speed > want.length() * 2 + 100 ? 6 : 2.4, dt));
    this.pos.addScaledVector(this.vel, dt);
    this.rates.multiplyScalar(Math.exp(-dt * 6));
    lookQuat(to, V().set(0, 1, 0).applyQuaternion(this.quat), q2);
    this.quat.slerp(q2, damp(1.8, dt));
    // Whoever takes over finds the ship keeping pace, not leaping forward.
    this.throttle = 0;
    if (!this.beside && Math.abs(left) < 25 + q.radius * 0.1) {
      this.beside = true;
      this.onEvent('beside');
    }
  }
  /** Bends a straight line past worlds and stations that stand in it. */
  private round(dir: THREE.Vector3, d: number) {
    const miss = (at: THREE.Vector3, r: number) => {
      const oc = V().copy(at).sub(this.pos), along = oc.dot(dir);
      if (along < 0 || along > d || oc.length() < r) return;
      const off = V().copy(dir).multiplyScalar(along).sub(oc), gap = off.length();
      if (gap < r) dir.multiplyScalar(along).addScaledVector(gap < 1 ? off.set(0, 1, 0) : off.divideScalar(gap), (r - gap) * 1.2).normalize();
    };
    for (const p of this.world.planets) miss(p.pos, p.def.radius * 1.03);
    for (const s of this.stations) miss(s.pos, s.radius * 1.15);
    return dir;
  }

  topSpeed(alt: number) {
    return Math.min(clamp(95 + Math.max(alt, 0) * 0.21, 95, 90_000), Math.max(110, this.stationGap() * 0.3), this.limit);
  }

  private stepFly(dt: number, inp: FlightInput) {
    if (inp.throttleUp) this.throttle = Math.min(1, this.throttle + dt * 0.75);
    if (inp.throttleDown) this.throttle = Math.max(0, this.throttle - dt * 0.95);
    this.turn(dt, inp, this.perf.turn);
    if (this.admire > 0 && this.target) {
      this.admire = Math.hypot(inp.x, inp.y) > 0.25 ? 0 : this.admire - dt;
      lookQuat(a.copy(this.target.pos).sub(this.pos), V().set(0, 1, 0).applyQuaternion(this.quat), q2);
      this.quat.slerp(q2, damp(2.2, dt));
    }
    const alt = this.clear;
    const nearGround = 1 - smoothstep(this.body.def.radius * 0.05, this.body.def.radius * 0.2, alt);
    if (inp.roll === 0 && nearGround > 0) this.level(dt, 1.6 * nearGround, -clamp(inp.x, -1, 1) * 0.55);
    let top = this.topSpeed(alt) * (this.limit < 1e5 ? 1 : this.perf.speed) * (1 + this.boost * 2.2), near = 0;
    const f = a.set(0, 0, -1).applyQuaternion(this.quat);
    if (this.pace) {
      const gap = this.gapTo(this.pace), to = c.copy(this.pace.pos).sub(this.pos).normalize(), at = f.dot(to), toward = smoothstep(0.35, 0.9, at);
      // Slowly in, briskly out. Sliding past must not feel like being let off a leash.
      if (gap < 12e3 || at > 0.9) top = Math.min(top, lerp(150 + Math.max(gap, 0) * 1.3, Math.max(6, (gap - 40) * 0.45), toward));
      near = 1 - smoothstep(2500, 7000, gap);
      // Nobody steering: the nose stays on the ship they were flying at.
      if (at > 0.8 && gap < 14e3 && this.throttle > 0.02 && Math.hypot(inp.x, inp.y) < 0.06 && !inp.lift) {
        lookQuat(to, V().set(0, 1, 0).applyQuaternion(this.quat), q2);
        this.quat.slerp(q2, damp(1.1, dt));
        f.set(0, 0, -1).applyQuaternion(this.quat);
      }
    } else if (this.ahead && !inp.boost) {
      const at = f.dot(c.copy(this.ahead.pos).sub(this.pos).normalize());
      top = Math.min(top, Math.max(160, this.gapTo(this.ahead) * 0.5) / smoothstep(0.985, 0.998, at));
    }
    const want = b.copy(f).multiplyScalar(top * (this.throttle + this.boost * 0.35 * (1 - this.throttle))).addScaledVector(this.drift, near);
    if (inp.lift) want.addScaledVector(c.set(0, 1, 0).applyQuaternion(this.quat), inp.lift * Math.max(28, top * 0.22));
    // Heavier the faster you go, never sluggish near the ground.
    this.vel.lerp(want, damp(near > 0 && this.speed > want.length() * 2 + 60 ? 4 : alt < 3000 || near > 0.5 ? 2.1 : 1.35, dt));
    this.pos.addScaledVector(this.vel, dt);
  }

  private stepPulse(dt: number, inp: FlightInput) {
    this.pulseAge += dt;
    const ramp = smoothstep(0, 2.2, this.pulseAge);
    const t = this.target;
    let limit = 2.6e9;
    if (inp.throttleDown) {
      this.endPulse('pulse-off');
      return;
    }
    if (t) {
      const goal = this.arrival(t);
      const to = goal.at.sub(this.pos);
      const d = to.length();
      const left = d - goal.stop;
      if (left < (t.station ? 300 : t.spot ? 600 : 2000) + this.vel.length() * dt) {
        this.endPulse('arrived');
        return;
      }
      limit = Math.min(limit, left * 1.15 + 1500);
      const aim = this.steerAround(t.station || t.city || t.spot ? null : t.body, to, d);
      lookQuat(aim, a.set(0, 1, 0).applyQuaternion(this.quat).clone(), q2);
      this.quat.slerp(q2, damp(1.9, dt));
      // Wait for the nose to come round before pouring on speed.
      const off = a.set(0, 0, -1).applyQuaternion(this.quat).dot(aim.normalize());
      limit *= smoothstep(0.6, 0.985, off) + 0.002;
    } else {
      this.turn(dt, inp, 0.55);
    }
    // Space opens up as you leave things behind.
    for (const p of this.world.planets) {
      if (p === t?.body) continue;
      limit = Math.min(limit, Math.max((this.pos.distanceTo(p.pos) - p.def.radius) * 0.95, 18_000));
    }
    limit = Math.min(limit, Math.max((this.pos.length() - this.world.sys.starRadius * 1.5) * 0.7, 5_000));
    const f = a.set(0, 0, -1).applyQuaternion(this.quat);
    const speed = lerp(this.vel.length(), limit * ramp, limit < this.vel.length() ? 1 : damp(3, dt));
    this.vel.copy(f).multiplyScalar(speed);
    this.pos.addScaledVector(this.vel, dt);
  }

  /** Where a pulse run ends: a point, and how far short of it to stop. */
  arrival(t: Mark): { at: THREE.Vector3; stop: number } {
    if (t.station) return { at: t.station.toWorld(V().copy(t.station.approach).multiplyScalar(2.4), V()), stop: 0 };
    if (t.spot) return { at: t.pos.clone(), stop: t.spot };
    if (t.city) return { at: V().set(t.city.x, t.city.y, t.city.z).applyQuaternion(t.body.quat).multiplyScalar(t.body.def.radius * 1.55).add(t.body.pos), stop: 0 };
    return { at: t.pos.clone(), stop: t.radius + Flight.arriveAlt(t.body) };
  }
  /** Whether the pulse drive has anywhere to take us. */
  worthPulse(t: Mark) {
    const g = this.arrival(t);
    return this.pos.distanceTo(g.at) - g.stop > (t.station ? 40_000 : t.spot ? 25_000 : t.body.def.radius * 0.6);
  }

  /** Aim past anything that sits between the ship and its target. */
  private steerAround(t: PlanetBody | null, to: THREE.Vector3, d: number): THREE.Vector3 {
    const dir = to.clone().divideScalar(d);
    const check = (center: THREE.Vector3, r: number) => {
      const oc = center.clone().sub(this.pos);
      const along = oc.dot(dir);
      if (along < 0 || along > d) return;
      const miss = dir.clone().multiplyScalar(along).sub(oc);
      const gap = miss.length();
      const safe = r * 1.6;
      if (gap > safe) return;
      if (gap < 1) miss.set(0, 1, 0);
      dir.multiplyScalar(along).addScaledVector(miss.normalize(), safe - gap).normalize();
    };
    for (const p of this.world.planets) if (p !== t) check(p.pos, p.def.ring ? p.def.ring.outer : p.def.radius);
    check(new THREE.Vector3(), this.world.sys.starRadius * 2);
    return dir;
  }

  private stepLanding(dt: number) {
    const n = this.body, L = this.land;
    this.settleOn(n);
    const up = V().copy(L.dir).applyQuaternion(n.quat);
    const goal = V().copy(up).multiplyScalar(n.def.radius + L.h).add(n.pos);
    goal.addScaledVector(V().copy(L.up).applyQuaternion(n.quat), this.perf.clearance);
    if (this.snap && !this.seek) {
      this.pos.copy(goal);
      this.gear = this.wet ? 0 : 1;
    }
    const rel = V().copy(goal).sub(this.pos);
    const down = -rel.dot(up);
    const flat = rel.clone().addScaledVector(up, down);
    const arc = this.up(V()).angleTo(up) * n.def.radius;
    const off = arc > 3000 ? arc : flat.length();
    if (off > 900) {
      // A long way to go: cruise there at a steady height, following the curve of the world.
      const here = this.up(V());
      const way = up.clone().addScaledVector(here, -up.dot(here));
      // Straight above the far side, every way is as good as another.
      if (way.lengthSq() < 1e-10) way.set(0, 0, -1).applyQuaternion(this.quat).addScaledVector(here, -way.dot(here));
      way.normalize();
      this.vel.lerp(way.clone().multiplyScalar(Math.min(off * 0.3, 5000 + this.clear * 0.5)).addScaledVector(here, clamp((700 + Math.max(0, off - 3000) * 0.3 - this.clear) * 0.5, -Math.max(150, this.clear * 0.3), 400 + this.clear * 0.2)), damp(1.8, dt));
      this.pos.addScaledVector(this.vel, dt);
      // Look down the slope, so there is something to see on the way.
      lookQuat(way.addScaledVector(here, clamp(this.vel.dot(here) / Math.max(this.vel.length(), 50), -0.75, 0.3)), here, q2);
      this.quat.slerp(q2, damp(1.8, dt));
      this.keepOut(dt);
      return;
    }
    // Slide over the spot first, then settle.
    const sink = down > 1500 ? down * 0.32 : off > 25 ? Math.min(down * 0.25, 25) * smoothstep(120, 25, off) : clamp(down * 0.62, 0.55, 45);
    const want = flat.multiplyScalar(Math.min(1.1, Math.max(60, off * 0.3) / Math.max(off, 1))).addScaledVector(up, -Math.min(sink, Math.max(down, 0) / Math.max(dt, 1e-3)));
    // Over the rooftops, not through them.
    const over = this.city || this.plot ? this.roof(this.pos) + 25 - (this.pos.distanceTo(n.pos) - n.def.radius) : -1;
    if (over > 0 && off > 20) want.addScaledVector(up, Math.min(over, 60));
    this.vel.lerp(want, damp(down < 6 ? 6 : 2.4, dt));
    this.pos.addScaledVector(this.vel, dt);
    const fwd = V().copy(L.fwd).applyQuaternion(n.quat);
    const nrm = V().copy(L.up).applyQuaternion(n.quat).lerp(up, smoothstep(3, 25, down)).normalize();
    fwd.addScaledVector(nrm, -fwd.dot(nrm));
    if (down > 1500) fwd.addScaledVector(up, -0.9);
    lookQuat(fwd, nrm, q2);
    this.quat.slerp(q2, damp(down > 1200 ? 1.2 : 2.4, dt));
    if (this.snap && this.seek) this.vel.set(0, 0, 0);
    if ((down < 0.12 && off < 1.5 && !this.seek) || (this.snap && !this.seek)) {
      this.snap = false;
      this.pos.copy(goal);
      this.quat.copy(q2);
      this.mode = 'landed';
      this.parked.pos.copy(goal).sub(n.pos).applyQuaternion(q1.copy(n.quat).invert());
      this.parked.quat.copy(q1).multiply(this.quat);
      if (this.wet) afloat.settle(n, this.parked.pos, this.parked.quat, this.perf);
      this.vel.set(0, 0, 0);
      this.shake = 0.25;
      this.onEvent('landed');
    }
  }

  /** Terrain, crushing depths and stars push back instead of ending the game. */
  /** Slides off a ship's side rather than through it. */
  private bounce(h: Flight['hulls'][number]) {
    const pad = this.perf.radius * 0.7;
    if (!Number.isFinite(h.pos.x + h.pos.y + h.pos.z) || h.held || this.pos.distanceToSquared(h.pos) > (h.radius + pad) ** 2) return;
    const l = V().copy(this.pos).sub(h.pos).applyQuaternion(q1.copy(h.quat).invert()), s = V().copy(h.half).addScalar(pad), k = V().copy(l).divide(s).length();
    if (k >= 1) return;
    if (k < 1e-3) l.set(0, s.y * 1e-3, 0);
    l.multiplyScalar(1 / Math.max(k, 1e-3));
    const n = l.clone().divide(s).divide(s).normalize().applyQuaternion(h.quat);
    this.pos.copy(l.applyQuaternion(h.quat)).add(h.pos);
    // Its own speed counts, or being run into would feel like nothing at all.
    const v = V().copy(this.vel).sub(this.seen.of && this.seen.of.pos === h.pos ? this.drift : V()).dot(n);
    if (v >= 0) return;
    this.vel.addScaledVector(n, -v * 1.2);
    if (v < -40) {
      this.shake = Math.min(1, -v / 200);
      this.onEvent('bump');
    }
  }
  private keepOut(dt: number, own = false) {
    if (this.mode === 'fly') for (const h of this.hulls) this.bounce(h);
    for (const s of this.stations) {
      if (this.pos.distanceToSquared(s.pos) > (s.radius * 1.6 + this.speed) ** 2) continue;
      const v = this.vel.length(), r = this.perf.radius * 0.6, d = this.shove(s, 24 + r, this.vel) - r;
      if (d < 0) {
        this.pos.addScaledVector(a.copy(this.vel).normalize(), Math.min(-d, 40));
        if (v > 40) {
          this.shake = Math.min(1, v / 200);
          this.onEvent('bump');
        }
      }
    }
    const n = this.world.findNearest(this.pos);
    const up = V().copy(this.pos).sub(n.pos);
    const r = up.length();
    up.divideScalar(r);
    const alt = r - n.def.radius;
    if (n.giant) {
      const deep = this.giantFloor(n), floor = deep ?? (n.def.atmosphere?.scaleHeight ?? 1e4) * 0.9, top = deep === null ? floor * 2.5 : deep + 2500;
      if (alt < top) {
        const push = smoothstep(top, floor, alt);
        const vd = this.vel.dot(up);
        if (vd < 0) this.vel.addScaledVector(up, -vd * push);
        this.shake = Math.max(this.shake, push * 0.7);
        if (alt < floor) this.pos.addScaledVector(up, floor - alt);
        if (this.moan < 0 && deep === null) {
          this.moan = 12;
          this.onEvent('pressure');
        }
      }
    } else if (alt < 14_000) {
      const wall = own ? 0 : this.roof(this.pos) - alt;
      if (wall > 12 && this.last.lengthSq() > 0) {
        // Into the side of a building: back out the way we came, minus the enthusiasm.
        this.pos.copy(this.last).applyQuaternion(n.quat).add(n.pos);
        const vu = this.vel.dot(up);
        this.shake = Math.min(1, this.speed / 220);
        if (this.speed > 40) this.onEvent('bump');
        this.vel.addScaledVector(up, -vu).multiplyScalar(-0.25).addScaledVector(up, Math.max(vu, 0) + 14);
        this.throttle = Math.min(this.throttle, 0.15);
        return;
      }
      if (this.city) n.toLocal(this.pos, this.last);
      const h = own ? n.groundHeight(this.pos) : Math.max(n.groundHeight(this.pos), this.roof(this.pos)), sea = n.def.ocean ? Math.max(h, 0) : h;
      // Look ahead so hills lift the ship before it meets them.
      const ahead = V().copy(this.pos).addScaledVector(this.vel, 0.7);
      const h2 = own ? n.groundHeight(ahead) : Math.max(n.groundHeight(ahead), this.roof(ahead)), sea2 = n.def.ocean ? Math.max(h2, 0) : h2;
      const altAhead = ahead.distanceTo(n.pos) - n.def.radius;
      const size = Math.max(0, this.perf.clearance - 2.65), need = Math.max(sea2, sea) + 9 + size * 1.5 - altAhead;
      // It helps, but only so hard: a dive at full burn is the pilot's own affair.
      if (need > 0) this.vel.addScaledVector(up, Math.min(need * 2.6 * dt * 3, own ? (this.boost > 0.5 ? 45 : 95) * dt : 400));
      const low = sea + 4 + size * 1.3 - alt;
      if (low > 0) {
        this.pos.addScaledVector(up, low);
        const vd = this.vel.dot(up);
        if (own && vd < -20 && this.hard!.ground(-vd)) return;
        if (vd < 0) {
          this.vel.addScaledVector(up, -vd * 1.15);
          if (vd < -25) {
            this.shake = Math.min(1, -vd / 160);
            this.onEvent('bump');
          }
        }
      }
    }
    const sr = this.world.sys.starRadius, hole = this.world.sys.star.kind === 'blackhole';
    const d = this.pos.length();
    if (hole) {
      if (d < sr * 1.6) this.onEvent('horizon');
    } else if (d < sr * 1.9) {
      this.shake = 0.5;
      const out = V().copy(this.pos).divideScalar(d);
      const vd = this.vel.dot(out);
      if (vd < 0) this.vel.addScaledVector(out, -vd);
      if (d < sr * 1.6) this.pos.copy(out.multiplyScalar(sr * 1.6));
      if (this.moan < 0) {
        this.moan = 12;
        this.onEvent('hot');
      }
    }
    if (this.mode === 'pulse' && this.pulseAge > 2.5 && this.altitude() < Math.max(n.atmoTop, n.def.radius * 0.04)) this.endPulse('pulse-off');
  }
}
