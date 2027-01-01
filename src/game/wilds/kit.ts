import type * as THREE from 'three';
import type { Body, Ordnance, Shot } from '../../render/ordnance';
import type { Traffic } from '../../render/traffic';
import type { WildDef, WildId, WildSpot } from '../../universe/wilds';
import type { Reign } from '../capital/reign';
import type { Combat, Foe } from '../combat';
import type { Ctx } from '../field';
import type { Flight, FlightInput, Mark } from '../flight';
import type { Realm, StrangeCtx } from '../strange/kit';

type V3 = THREE.Vector3;

/** What something wild may ask of the game. One of these lasts as long as the thing itself, and is brought up to date every frame. All points are system space, metres. */
export interface WildCtx extends Pick<Ctx, 'cam' | 'look' | 'input' | 'world' | 'audio' | 'deals' | 'pack' | 'talk' | 'crew' | 'say' | 'read' | 'announce' | 'shout'> {
  readonly def: WildDef; readonly spot: WildSpot; /** Its middle. */ readonly at: V3;
  readonly time: number; readonly dt: number;
  /** Who holds Venar Prime. */ readonly reign: Reign; /** Pays for the Paramount’s page. */ member(): boolean;
  /** Where the player is: their ship, or the command ship they are riding in. */ readonly here: V3;
  /** The player is at the controls of their own ship, out in space, and not talking: keys mean something. */ readonly flying: boolean;
  /** Metres from here to the middle, and whether that is inside `def.size`. */ readonly far: number; readonly within: boolean;
  readonly flight: Flight; /** The player's own ship as something to aim at; `radius` is how big it is. */ readonly me: Body;
  readonly combat: Combat; /** Everybody hostile about. */ readonly foes: readonly Foe[]; /** Shots, blasts, sparks: `ord.fire`, `ord.blast`, `ord.hullHit`. */ readonly ord: Ordnance; /** Ships that are really there: `raise` makes a party of them. */ readonly traffic: Traffic | null;
  /** How the ship is drawn. */ readonly group: THREE.Object3D;
  /** Words in the save about this kind of thing anywhere, and about this one only. */
  has(what: string): boolean; done(what: string): void; undo(what: string): void;
  hasHere(what: string): boolean; doneHere(what: string): void;
  /** The same of any of the others: `over` once it has been dealt with. */ knows(id: WildId, what: string): boolean;
  /** A number kept for good: a best time, a high score. */ best(what: string): number | null; setBest(what: string, n: number): void;
  /** A few words kept for good, or something written as such: no spaces to worry about, but keep it short. */ note(what: string): string | null; setNote(what: string, s: string): void;
  /** What it is all about has been done: marks it `over`, hands the player its gear, and says so. Safe to call twice. */ finish(): void;
  /** Hits the player's ship, as a shot would. `from` is where it came from. */ hurt(n: number, from: V3): void;
  shake(k: number): void;
  /** Pays the player and says what for. */ pay(credits: number, why: string): void;
  /** Puts the ship somewhere at once, looking at a point, with so much way on. `dark` fades up from black. */ put(pos: V3, look: V3, speed?: number, dark?: boolean, up?: V3): void;
  /** Out at another star altogether, at something wild there if `id` is given, else at its largest world. The thing asking is thrown away. `through`: without going black, for those who cover it up themselves: the ship is left beside it, to be put wherever it ought to be. */ jump(star: import('../../universe/types').StarRef, id?: WildId, through?: boolean): void;
  /** Marks something for the player to fly to, or null for nothing. */ point(m: Mark | null): void;
  /**
   * Out of the ship and into somewhere to walk about, as the places in game/strange/ do: extend `RealmBase`. The realm's own way out, or
   * `leave()` in its context, brings the player back to the ship where they left it. While they are in there `update` is not called: `away` is, if there is one.
   */
  into(make: (c: StrangeCtx) => Realm): void;
}

/** Something to fly about in. Made when the ship comes within `spot.reach`, thrown away when it has gone well past it. */
export interface Wonder {
  /** Enough of it is built to be seen. */ readonly ready: boolean;
  update(dt: number, c: WildCtx): void; away?(dt: number, c: WildCtx): void;
  /** Metres from a point to anything solid, less than nothing inside it. The ship is kept out and slows down near it. */ gap?(p: V3): number;
  /** The ship has been stopped by that, at so many metres a second. Return true if it has seen to it: no thud, no shake. */ knock?(speed: number, normal: V3): boolean;
  /** Fastest it is wise to go here, metres a second, before boost (which makes it 3.2 times that). Left out, it goes by `gap`. */ limit?(p: V3): number;
  /** Inside a gas giant: the lowest the ship can get, metres from the cloud tops (so less than nothing). Without one the clouds keep it out. */ floor?(): number;
  /** Wind, current, pull: metres a second per second. The ship's engines fight it: a steady push of 14 is a drift of about 10. */ push?(p: V3, vel: V3, out: V3): V3;
  /** Flies the ship itself this frame: set `f.pos`, `f.vel` and `f.quat`. Return false to leave it to the ordinary controls. */ steer?(dt: number, inp: FlightInput, f: Flight): boolean;
  /** Somebody has come straight here by the Places list or by warp: where the ship had best be put, and what it looks at, to see it at its best. Asked once, when it is ready; the picture is black until then. Left out, they stay where the game put them. */ debut?(): { pos: V3; look: V3; speed?: number; up?: V3 } | null;
  /** Takes over the view for this frame if it wants it. Returns the field of view, or null. `pos` and `quat` come in as the ordinary view. */ camera?(pos: V3, quat: THREE.Quaternion, dt: number): number | null;
  /** Things to lock on to and shoot, as the pirates are. Ids must begin with `wild:`. Keep the same objects from frame to frame. */ foes?(): readonly Foe[];
  /** One of them has been hit. Take it off `shield` and `hull` yourself. `mine` if the player did it. */ struck?(id: string, damage: number, at: V3, shot: Shot, mine: boolean): void;
  /** How far along a line it is to something that stops shots, and a shot stopping there. Must be quick: every shot asks. */ wall?(from: V3, dir: V3, range: number): number; chipped?(at: V3, dir: V3, shot: Shot): void;
  /** What L does just here, or null. Two or three words for the prompt. */ act?(): { label: string; do(): void } | null;
  /** More keys, for the prompts. Read them yourself from `c.input`; F (scan), H, X and I may be taken while `within` with `eat`. */ prompts?(): [string, string][];
  /** What to do next, top right. */ goal?(): { title: string; step: string } | null;
  /** Things to point out, at the edge of the screen too if `edge`. */ sights?(): { key: string; pos: V3; label: string; sub?: string; css?: string; edge?: boolean }[];
  /** The player is shut up inside it, however far from its middle that is: `within` is true, it is kept, and nothing outside is pointed out to them. */ readonly shut?: boolean;
  /** Nobody comes to rob the player just now, and no ordinary traffic is sent through. */ readonly calm?: boolean;
  /** The player has their hands full: nobody with a story to tell calls them up just now. */ readonly engaged?: boolean;
  /** What people say is put at the left, clear of the ship in the middle. */ readonly beside?: boolean;
  /** The keys mean something else just now: the guns are quiet, and sights, gauges and marks of the ship are put away. The prompts are only its own. */ readonly bare?: boolean;
  /** Nothing else may take the player away (pulse, landing, warp) and why. */ held?(): string | null;
  /** The player's ship is about to be lost, to anything at all. Return true if this has seen to it (put them somewhere, given them some hull), and it is not. */ spare?(): boolean;
  /** Words for the corner, under the name of the place. */ readonly sub?: string;
  dispose(): void;
}
/** `export default` one of these from src/game/wilds/<id>/index.ts. */
export type WonderMaker = (c: WildCtx) => Wonder;

/** What a piece of gear has to work with. It works anywhere in space, wild or not. */
export type GearCtx = Omit<WildCtx, 'def' | 'spot' | 'at' | 'far' | 'within' | 'hasHere' | 'doneHere' | 'finish' | 'into' | 'jump' | 'note' | 'setNote'> & { /** Whoever is in the sights, or null. */ readonly foe: Foe | null; /** Hurts one of them, whatever they are. */ harm(f: Foe, damage: number, at?: V3): void };
/** One go of it. `step` every frame until it says false; `end` whatever happens, once. */
export interface GearWork { step(dt: number, c: GearCtx): boolean; /** 0 to 1 of it still to go, for the dial. */ left?(): number; end?(): void; /** Enter again while it is at work: lets go, sets it off, calls it back. Left out, the player is told it is working already. */ again?(): void;
  /** Works like the same ones above, while it lasts. */ steer?: Wonder['steer']; camera?: Wonder['camera']; push?: Wonder['push']; wall?: Wonder['wall']; chipped?: Wonder['chipped']; /** Nobody can see the player's ship just now: whoever was after it loses it. */ hides?(): boolean;
  /** The player's ship is about to be hurt: how much of it gets through, 0 to 1. */ ward?(damage: number, from: V3): number }
/** `export default` one of these from src/game/wilds/<id>/gear.ts. `start` returns why it cannot be used, in a few plain words, or the work. */
export interface Gear { start(c: GearCtx): GearWork | string }
