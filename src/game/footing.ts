import * as THREE from 'three';
import { standing } from './solids';
import type { PlanetBody } from '../render/planet';
import type { Deck } from '../render/flagship';
import type { CityLayout } from '../universe/citylayout';

/** Somewhere to stand: a planet, with or without a city on it, or a station deck. Points are in its own axes. */
export interface Footing {
  readonly pos: THREE.Vector3;
  readonly quat: THREE.Quaternion;
  readonly gravity: number;
  readonly body: PlanetBody | null;
  readonly station: Deck | null;
  /** Neither a world nor a deck: up can be any way at all, and different a step further on. See strange/kit.ts. */
  readonly round?: boolean;
  up(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3;
  /** How high a point is, on the same scale as `floor`. */
  height(p: THREE.Vector3): number;
  setHeight(p: THREE.Vector3, h: number): void;
  floor(p: THREE.Vector3): number;
  /** Depth line below which a walker swims, or -Infinity. */
  readonly sea: number;
  collide(p: THREE.Vector3, radius: number): void;
  /** Underside of whatever is overhead, on the same scale as `floor`. Infinity outdoors. */
  ceiling(p: THREE.Vector3): number;
  /** Whether a camera at `p` would be inside something. */
  blocked(p: THREE.Vector3): boolean;
  /** Whether a shot stops at `p`, where that is known better than `blocked` does. */
  stops?(p: THREE.Vector3): boolean;
  toLocal(world: THREE.Vector3, out: THREE.Vector3): THREE.Vector3;
  /** Which way is up the slope underfoot and how steep it is, metres a metre along the ground, where feet are on earth or stone. Nothing at all on floors and steps. */
  tilt?(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3;
  /** How far a straight line goes before a stone or a tree stops it, up to `max`: things too thin for `blocked`. */
  cast?(from: THREE.Vector3, dir: THREE.Vector3, max: number): number;
  /** As `collide`, for what the city's own plan does not know of: whatever has been built there since. */
  yard?(p: THREE.Vector3, radius: number): void;
}

const d = new THREE.Vector3(), t = new THREE.Vector3(), e = new THREE.Vector3(), f = new THREE.Vector3();

export class GroundFooting implements Footing {
  readonly station = null;
  readonly sea: number;
  constructor(readonly body: PlanetBody, private layout: () => CityLayout | null, private stalls: (p: THREE.Vector3, r: number) => void = () => {}, /** Whatever the player has built, if it is near. */ private built: () => { floor(p: THREE.Vector3): number; ceiling(p: THREE.Vector3): number; collide(p: THREE.Vector3, r: number): void; blocked(p: THREE.Vector3): boolean } | null = () => null, /** Ruins and the like. */ private wild: { floor(p: THREE.Vector3): number; ceiling(p: THREE.Vector3): number; blocked(p: THREE.Vector3): boolean; cast?(from: THREE.Vector3, dir: THREE.Vector3, max: number): number } | null = null) {
    this.sea = body.def.ocean ? -1.35 : -Infinity;
  }
  get pos() { return this.body.pos; }
  get quat() { return this.body.quat; }
  get gravity() { return this.body.def.gravity; }
  up(p: THREE.Vector3, out: THREE.Vector3) { return out.copy(p).normalize(); }
  height(p: THREE.Vector3) { return p.length() - this.body.def.radius; }
  setHeight(p: THREE.Vector3, h: number) { p.setLength(this.body.def.radius + h); }
  /** The last few spots asked about: a step asks after the same one half a dozen times, and the ground takes some working out. */
  private spots = new Float64Array(16).fill(NaN); private turn = 0;
  private bare(p: THREE.Vector3) {
    const S = this.spots; for (let i = 0; i < 16; i += 4) if (S[i] === p.x && S[i + 1] === p.y && S[i + 2] === p.z) return S[i + 3]!;
    const h = this.body.heightAt(d.copy(p).normalize()), i = (this.turn = (this.turn + 4) & 15); S[i] = p.x; S[i + 1] = p.y; S[i + 2] = p.z; S[i + 3] = h; return h;
  }
  private roof(p: THREE.Vector3) {
    d.copy(p).normalize();
    return this.layout()?.roof(d.x, d.y, d.z) ?? -Infinity;
  }
  floor(p: THREE.Vector3) {
    const ground = this.bare(p), roof = this.roof(p), own = Math.max(ground, this.built()?.floor(p) ?? -Infinity, this.wild?.floor(p) ?? -Infinity);
    // A roof counts once you are on it. From the street it is a wall.
    return roof > own && this.height(p) > roof - 0.7 ? roof : own;
  }
  ceiling(p: THREE.Vector3) { return Math.min(this.built()?.ceiling(p) ?? Infinity, this.wild?.ceiling(p) ?? Infinity); }
  collide(p: THREE.Vector3, radius: number) {
    this.layout()?.collide(p, radius, this.height(p));
    this.stalls(p, radius);
    this.built()?.collide(p, radius);
  }
  yard(p: THREE.Vector3, radius: number) { this.built()?.collide(p, radius); }
  blocked(p: THREE.Vector3) { return this.height(p) < Math.max(this.body.heightAt(d.copy(p).normalize()), this.roof(p)) + 0.25 || !!this.built()?.blocked(p) || !!this.wild?.blocked(p); }
  tilt(p: THREE.Vector3, out: THREE.Vector3) {
    out.set(0, 0, 0); const h = this.height(p), g = this.bare(p);
    if (h > g + 0.12) { standing(this.body).tilt(p, out); return out; }
    if (this.floor(p) > g + 0.02) return out;
    e.set(0, 1, 0).cross(d.copy(p).normalize()); if (e.lengthSq() < 0.01) e.set(1, 0, 0).cross(d); e.normalize(); f.crossVectors(d, e);
    const at = (v: THREE.Vector3, k: number) => this.body.heightAt(t.copy(p).addScaledVector(v, k).normalize()), w = 0.6;
    return out.addScaledVector(e, (at(e, w) - at(e, -w)) / (2 * w)).addScaledVector(f, (at(f, w) - at(f, -w)) / (2 * w));
  }
  cast(from: THREE.Vector3, dir: THREE.Vector3, max: number) { return this.wild?.cast?.(from, dir, max) ?? max; }
  toLocal(world: THREE.Vector3, out: THREE.Vector3) { return this.body.toLocal(world, out); }
}

export class DeckFooting implements Footing {
  readonly body = null;
  get gravity() { return this.station.gravity ?? 9.2; }
  get sea() { return this.station.sea ?? -Infinity; }
  constructor(readonly station: Deck) {}
  get pos() { return this.station.pos; }
  get quat() { return this.station.quat; }
  up(_p: THREE.Vector3, out: THREE.Vector3) { return out.set(0, 1, 0); }
  height(p: THREE.Vector3) { return p.y; }
  setHeight(p: THREE.Vector3, h: number) { p.y = h; }
  floor(p: THREE.Vector3) { return this.station.floor(p.x, p.y, p.z) ?? -Infinity; }
  collide(p: THREE.Vector3, radius: number) { this.station.collide(p, radius); }
  ceiling(p: THREE.Vector3) { return this.station.ceiling(p.x, p.y, p.z); }
  blocked(p: THREE.Vector3) {
    if (p.y > this.ceiling(p) - 0.15) return true;
    this.station.collide(t.copy(p), 0.25);
    return t.distanceToSquared(p) > 1e-6;
  }
  stops(p: THREE.Vector3) { return this.station.stops?.(p) ?? this.blocked(p); }
  toLocal(world: THREE.Vector3, out: THREE.Vector3) { return this.station.toLocal(world, out); }
}
