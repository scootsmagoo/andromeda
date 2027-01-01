import * as THREE from 'three';
import type { AndroidPose } from '../render/android';
import type { Ctx } from './field';
import type { Footing } from './footing';
import type { Input } from './input';
import type { Gauges } from '../ui/hud';

type V3 = THREE.Vector3;
/** What the rider wants, the same for anything with a seat. `yaw` and `pitch` are the mouse, radians this frame. */
export interface Reins { yaw: number; pitch: number; /** A 1, D -1. */ turn: number; /** W 1, S -1. */ go: number; /** Space 1, C -1. */ lift: number; rush: boolean; /** Left and right button. */ fire: boolean; aim: boolean; /** For keys of its own. E gets off, V looks from elsewhere, and both are seen to. */ input: Input }
/**
 * Anything out in the open that carries the player: a rover, a beast, something that dives. Whoever owns one keeps it, draws it and
 * moves it while nobody is on it; `c.ride(it)` puts the player on. While they ride, their feet go where `pos` goes, `c.feet` is
 * there and `c.free` is false, so nothing else takes their keys. Getting into the ship, falling and leaving the world all end it.
 */
export interface Mount {
  readonly id: string; readonly name: string; /** What E says, if not "Get off". */ readonly parting?: string; /** Somebody else does the driving, and answers for it. */ readonly carried?: true;
  /** Under the middle of it, planet axes. */
  readonly pos: V3;
  /** Metres a second, for the display. */
  readonly speed: number;
  drive(dt: number, k: Reins, on: Footing, c: Ctx): void;
  /** From where to look, system space. Never from under the ground. */
  camera(pos: V3, quat: THREE.Quaternion, on: Footing, dt: number): void;
  fov?(): number;
  /** V: from outside or from the seat. Told which, it does that. Says whether it is now from outside. */ view?(out?: boolean): boolean | void;
  /** Puts the rider in the seat, system space, and sets how they sit. False if they cannot be seen in there. */
  seat(pos: V3, quat: THREE.Quaternion, pose: AndroidPose, on: Footing): boolean;
  /** Where the feet go on getting off, planet axes. */
  off(on: Footing): V3;
  /** They are on, or off again. */
  taken?(by: boolean): void;
  /** Why they cannot get off just now, if they cannot. */
  stuck?(): string | null;
  /** It has a use for Q itself. Otherwise Q gets off with a gun out. */
  readonly armed?: boolean;
  prompts?(): [string, string][];
  /** Where its lamp is and which way that points, system space, and how bright: 1 is what somebody carries. Instead of the player's own, when H has it on. */
  lamp?(at: V3, dir: V3, on: Footing): number;
  /** The bars at the bottom. */
  gauges?(): Gauges | null;
  /** With lamps of its own: aims the one real light there is, in place of the rider's. `lit` is what H says, `cam` the camera in system space. */ lamps?(L: THREE.SpotLight, lit: boolean, cam: V3, on: Footing): void;
  /** It is hurt instead of the rider. False passes it on. */
  hurt?(n: number): boolean;
}
