import * as THREE from 'three';
import { smoothstep, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { Life } from './life';
import { cellsAround, type Cell } from './life-mesh';

/** What a kind of creature is, for whoever wants to know from outside. */
export type Plan = 'titan' | 'jelly' | 'burrower' | 'herd' | 'hunter' | 'small' | 'shore' | 'crag' | 'flock' | 'soarer' | 'murmur' | 'shoal' | 'leaper' | 'fin' | 'deep' | 'flutter' | 'hopper' | 'firefly' | 'school' | 'ray' | 'glider' | 'medusa' | 'circler' | 'shy';
export type Hours = 'day' | 'dusk' | 'night' | 'any';
export interface Coat { a: Rgb; b: Rgb; belly: Rgb; glow: Rgb }

export interface Swarm {
  mesh: THREE.InstancedMesh;
  /** Instanced vec4s the shader poses each body with, first one first. */
  pose: THREE.InstancedBufferAttribute;
  more: THREE.InstancedBufferAttribute[];
  max: number;
}

/** Shared scratch: `Life.put` places an instance from vx, vy, vz and vp. */
export const m4 = new THREE.Matrix4();
export const vx = new THREE.Vector3(), vy = new THREE.Vector3(), vz = new THREE.Vector3(), vp = new THREE.Vector3(), vq = new THREE.Vector3();

/** How awake a creature with these hours is when the sun stands at asin(mu). */
export function awake(h: Hours, mu: number): number {
  if (h === 'day') return smoothstep(-0.06, 0.08, mu);
  if (h === 'night') return smoothstep(0.06, -0.08, mu);
  if (h === 'dusk') return smoothstep(-0.3, -0.12, mu) * smoothstep(0.34, 0.16, mu);
  return 1;
}

/** What became of a creature that was hit. */
export interface Wound { name: string; /** Metres through the middle. */ size: number; /** This is what finished it. */ down: boolean }
/** One solid creature, in planet axes: a middle, which way it lies, half its length and its thickness. `hurt` takes the damage, the way it was going and where. */
export type BodyCall = (p: THREE.Vector3, along: THREE.Vector3 | null, half: number, r: number, hurt: (damage: number, dir: THREE.Vector3, at: THREE.Vector3) => Wound | null, /** The same thing every time, for the same one. */ who: object) => void;

/** What all species share: a name for the scanner and cells that fill and empty around the player. */
export abstract class Species {
  cells: Cell[] = [];
  protected live = new Set<string>();
  private center = new THREE.Vector3(); /** Every cell round here has been seen to. */ private full = false;
  abstract readonly size: number;
  abstract readonly range: number;
  name = '';
  /** Closest one last frame, so its mesh is grown first. */
  closest = 1e9;
  /** 0 to 1: how much noise they make about being alive. */
  voice = 0.3;
  constructor(protected life: Life, readonly plan: Plan, readonly note: string, readonly hours: Hours, protected salt: number) {}
  /** How soon a mesh is wanted, for `Life.grow`: not at all until one of them is within `m` metres. Most of a world is never met. */
  protected within(m: number, rank: number) { return this.closest < m ? rank : Infinity; }
  roam(f: THREE.Vector3) {
    if (this.center.distanceToSquared(f) > (this.size * 0.25) ** 2) {
      this.center.copy(f); this.full = false;
      this.cells = cellsAround(vq.copy(f).normalize(), this.life.R, this.size, this.range, hash32(this.life.body.def.seed, this.salt));
      const keep = new Set(this.cells.map((c) => c.key));
      for (const k of this.live) if (!keep.has(k)) {
        this.live.delete(k);
        this.drop(k);
      }
    }
    if (this.full) return;
    // Fill the nearest empty cells while there are terrain lookups to spend.
    for (const c of this.cells) {
      if (this.live.has(c.key)) continue;
      if (this.life.budget < 14) return;
      this.live.add(c.key);
      this.spawn(c, new Rng(c.seed));
      return;
    }
    this.full = true;
  }
  protected abstract spawn(c: Cell, rng: Rng): void;
  protected abstract drop(key: string): void;
  abstract update(dt: number, time: number, f: THREE.Vector3): void;
  /** Calls back with each visible creature's position in planet axes. */
  abstract each(cb: (p: THREE.Vector3) => void): void;
  /** Calls back with everybody who can be hit. The very small and the very wispy cannot. */
  bodies(_cb: BodyCall, _fine?: boolean): void {}
}

/** A patch of flat map around a group: x east, z north, metres from `o`. */
export class Patch {
  readonly o: THREE.Vector3;
  constructor(readonly key: string, readonly dir: THREE.Vector3, readonly e: THREE.Vector3, readonly n: THREE.Vector3, private R: number) {
    this.o = dir.clone().multiplyScalar(R);
  }
  /** Unit direction of a map point. */
  dirAt(x: number, z: number, out: THREE.Vector3) {
    return out.copy(this.o).addScaledVector(this.e, x).addScaledVector(this.n, z).normalize();
  }
  at(x: number, z: number, h: number, out: THREE.Vector3) {
    return this.dirAt(x, z, out).multiplyScalar(this.R + h);
  }
  x(p: THREE.Vector3) {
    return (p.x - this.o.x) * this.e.x + (p.y - this.o.y) * this.e.y + (p.z - this.o.z) * this.e.z;
  }
  z(p: THREE.Vector3) {
    return (p.x - this.o.x) * this.n.x + (p.y - this.o.y) * this.n.y + (p.z - this.o.z) * this.n.z;
  }
}

/** Signed shortest turn from one heading to another. */
export const turnTo = (from: number, to: number) => ((((to - from + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
