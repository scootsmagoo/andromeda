import { sky } from './shelter';
import * as THREE from 'three';
import { napNow, sizeNow, spellOn } from './strange/spell';
import { TAU, clamp, damp, lerp, saturate, smoothstep } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { properName } from '../universe/names';
import { BREACH_BLAST, FRAME, GUARDS, SMALL_ARM, SMALL_ARMS, type ArmId, type GuardKind, type GuardRank, type SmallArm } from '../universe/smallarms';
import { wetted } from '../universe/wetarms';
import type { Footing } from './footing';
import type { MateLook } from './mates';
import { PARTS, Wreck, type Limb } from './gore';
import { Munitions, type Blow, type Quarry, type Range, type Target, type Thing } from './munitions';
import { RAG, Rag, Ragdoll } from './ragdoll';

/**
 * Fights on foot: Claude's weapon, and the people who would rather Claude left. Rules only, in the arena's own axes
 * (metres, +Y up). Whatever is drawn is drawn by a `FightView`, and there need not be one.
 */

type V3 = THREE.Vector3;
export interface CoverSpot { pos: V3; /** Has to be crouched behind. */ low: boolean; /** From the spot towards what shields it. */ away: V3 }
export interface GuardSpawn { pos: V3; face: V3; room: string | number; rank: GuardRank; /** On their rounds: how far those go. Otherwise they stay about where they are. */ beat?: number; /** Somebody in particular, in place of whoever the rank says. */ as?: { kind: GuardKind; name: string; seed: number } }
export interface Arena {
  floor(x: number, y: number, z: number): number | null;
  collide(p: V3, r: number): void;
  sight(a: V3, b: V3): boolean;
  ray(from: V3, dir: V3, max: number): { d: number; normal: V3 } | null;
  nodes: { pos: V3; to: number[] }[];
  cover: CoverSpot[];
  spawns: GuardSpawn[];
  /** Metres a second each second, 9.8 if nobody says. */
  readonly gravity?: number;
}
/** Where the arena's axes stand in system space. Decks and ships have both already. */
export interface Frame { readonly pos: V3; readonly quat: THREE.Quaternion }

const V = () => new THREE.Vector3();

// ---------------------------------------------------------------------------------------------
// Open ground.

/** Somewhere without walls. Give it whatever is known about the place; the rest is flat and empty. */
export function openArena(o: Partial<Arena> = {}): Arena {
  const floor = o.floor ?? (() => 0), p = V();
  const ray = o.ray ?? ((from: V3, dir: V3, max: number) => {
    // Longer strides further out, then halving back to the ground.
    let t0 = 0, t1 = 0;
    const under = (t: number) => { p.copy(from).addScaledVector(dir, t); const f = floor(p.x, p.y, p.z); return f !== null && p.y < f; };
    if (under(0)) return null;
    while (t1 < max) {
      t0 = t1;
      t1 = Math.min(max, t1 + 0.4 + t1 * 0.06);
      if (!under(t1)) continue;
      for (let i = 0; i < 9; i++) { const m = (t0 + t1) / 2; if (under(m)) t1 = m; else t0 = m; }
      p.copy(from).addScaledVector(dir, t0);
      const e = 0.25, h = (x: number, z: number) => floor(p.x + x, p.y + 1, p.z + z) ?? p.y;
      return { d: t0, normal: new THREE.Vector3(h(-e, 0) - h(e, 0), 2 * e, h(0, -e) - h(0, e)).normalize() };
    }
    return null;
  });
  return {
    floor, ray, collide: o.collide ?? (() => {}),
    sight: o.sight ?? ((a, b) => { const d = a.distanceTo(b); return d < 0.05 || !ray(a, V().copy(b).sub(a).divideScalar(d), d - 0.05); }),
    nodes: o.nodes ?? [], cover: o.cover ?? [], spawns: o.spawns ?? [],
  };
}

const qv = V();
/** Any footing at all as an open arena, in level axes of its own round a point. Works on planets that turn. */
export class GroundArena implements Arena, Frame {
  readonly nodes: Arena['nodes'] = [];
  readonly cover: CoverSpot[] = [];
  readonly spawns: GuardSpawn[] = [];
  get gravity() { return this.on.gravity; }
  readonly pos = V();
  readonly quat = new THREE.Quaternion();
  private p0 = V();
  private q0 = new THREE.Quaternion();
  private open: Arena;
  private a = V();
  private b = V();
  constructor(private on: Footing, feetWorld: V3) {
    this.open = openArena({ floor: (x, y, z) => this.floor(x, y, z) });
    this.rebase(feetWorld);
  }
  private rebase(world: V3) {
    this.on.toLocal(world, this.p0);
    if (this.on.body || this.on.round) this.q0.setFromUnitVectors(this.a.set(0, 1, 0), this.on.up(this.p0, this.b));
    else this.p0.set(0, 0, 0);
    this.place();
  }
  /** Call once a frame, before anything asks. True if the axes had to move because the player has wandered off. */
  follow(feetWorld: V3): boolean {
    this.place();
    // Where up is another way a few steps on, the level goes along.
    if (this.on.round) { this.on.toLocal(feetWorld, qv); if (this.on.up(qv, this.b).dot(this.a.set(0, 1, 0).applyQuaternion(this.q0)) > 0.93 && this.pos.distanceToSquared(feetWorld) < 60 * 60) return false; }
    else if (!this.on.body || this.pos.distanceToSquared(feetWorld) < 250 * 250) return false;
    this.rebase(feetWorld);
    return true;
  }
  /** Moves with the ground, and otherwise not at all. */
  stay() { this.place(); }
  private place() {
    this.pos.copy(this.p0).applyQuaternion(this.on.quat).add(this.on.pos);
    this.quat.copy(this.on.quat).multiply(this.q0);
  }
  /** The same places and directions in the footing's axes, and back. */
  outTo(p: V3, to: V3) { return to.copy(p).applyQuaternion(this.q0).add(this.p0); }
  outDir(d: V3, to: V3) { return to.copy(d).applyQuaternion(this.q0); }
  inTo(p: V3, to: V3) { return to.copy(p).sub(this.p0).applyQuaternion(qa.copy(this.q0).invert()); }
  inDir(d: V3, to: V3) { return to.copy(d).applyQuaternion(qa.copy(this.q0).invert()); }
  /** Into the footing's axes. */
  private out(x: number, y: number, z: number) { return this.a.set(x, y, z).applyQuaternion(this.q0).add(this.p0); }
  floor(x: number, y: number, z: number): number | null {
    const p = this.out(x, y, z), f = this.on.floor(p), h = this.on.height(p);
    // From under water the sea is not in the way of anything.
    return f === -Infinity ? null : y + (h < -1.4 ? f : Math.max(f, this.on.sea)) - h;
  }
  collide(p: V3, r: number) {
    this.on.collide(this.b.copy(this.out(p.x, p.y, p.z)), r);
    p.copy(this.b).sub(this.p0).applyQuaternion(qa.copy(this.q0).invert());
  }
  sight(a: V3, b: V3) { return this.open.sight(a, b); }
  ray(from: V3, dir: V3, max: number) {
    const hit = this.open.ray(from, dir, max);
    // Houses and bulkheads: only as fine as the footing knows them.
    const fine = !!this.on.stops, stone = this.on.cast?.(this.out(from.x, from.y, from.z), this.outDir(dir, this.b), Math.min(hit?.d ?? max, 160)) ?? Infinity;
    for (let t = fine ? 0.1 : 0.5, end = Math.min(hit?.d ?? max, stone, 80); t < end; t += fine ? 0.2 + t * 0.004 : 0.35 + t * 0.02) {
      const p = this.out(from.x + dir.x * t, from.y + dir.y * t, from.z + dir.z * t);
      if (fine ? !this.on.stops!(p) : !this.on.blocked(p)) continue;
      return { d: Math.max(0.1, t - 0.2), normal: new THREE.Vector3(-dir.x, 0, -dir.z).normalize() };
    }
    if (stone < Math.min(hit?.d ?? max, 160)) return { d: Math.max(0.1, stone - 0.05), normal: new THREE.Vector3(-dir.x, 0, -dir.z).normalize() };
    return hit;
  }
}

// ---------------------------------------------------------------------------------------------
// What Claude carries, from one fight to the next.

export class Kit {
  owned: ArmId[] = ['sidearm'];
  current: ArmId | null = 'sidearm';
  /** Rounds in each magazine. Spare magazines never run out. */
  mags: Partial<Record<ArmId, number>> = {};
  hull: number = FRAME.hull;
  shield: number = FRAME.shield;
  /** Shield on top of what everybody has: plates in the suit. */
  plates = 0;
  /** What everything fired is multiplied by: see enclave-boons.ts. */
  edge = 1;
  get room() { return FRAME.shield + this.plates; }
  /** Seconds since anything hurt. */
  quiet = 99;
  /** Cheats: nothing hurts, and nothing runs out. */
  safe = false; endless = false;
  /** Something that would rather this had not happened, and can see to it. True if it has. */
  spare: (() => boolean) | null = null;
  has(id: ArmId) { return this.owned.includes(id); }
  rounds(id = this.current) { return id ? (this.mags[id] ?? SMALL_ARM[id].mag) : 0; }
  give(id: ArmId) {
    if (!this.has(id)) this.owned.push(id);
    this.owned.sort((a, b) => SMALL_ARMS.indexOf(SMALL_ARM[a]) - SMALL_ARMS.indexOf(SMALL_ARM[b]));
    this.mags[id] = SMALL_ARM[id].mag;
  }
  heal() { this.hull = FRAME.hull; this.shield = this.room; this.quiet = 99; }
  save() { return { owned: [...this.owned], current: this.current }; }
  static load(s?: { owned: ArmId[]; current: ArmId | null } | null): Kit {
    const k = new Kit(), owned = s?.owned.filter((id) => id in SMALL_ARM);
    if (owned?.length) { k.owned = owned; k.current = s!.current && k.has(s!.current) ? s!.current : owned[0]!; }
    return k;
  }
}

// ---------------------------------------------------------------------------------------------

export type GuardState = 'calm' | 'alert' | 'fight' | 'cover' | 'flank' | 'retreat' | 'surrender' | 'down';
export type HitKind = 'shield' | 'body' | 'head' | 'wall';
export interface Guard {
  id: number; rank: GuardRank; kind: GuardKind; name: string; seed: number; room: string | number; arm: ArmId;
  pos: V3; vel: V3; /** Level, the way they face. */ face: V3;
  hull: number; hullMax: number; shield: number; shieldMax: number; state: GuardState;
  /** For whoever draws them, 0..1 each, already smooth. Pitch in radians. */
  look: { drawn: number; aim: number; pitch: number; kick: number; crouch: number; flinch: number; /** Which way a hit pushes them, their own axes. */ fx: number; fz: number; hands: number; fall: number; reload: number };
  armed: boolean;
  /** Not here any more: see `vacate`. */ gone?: boolean;
  /** What is the matter with them, besides being shot at. Left out until something is. */
  woe?: Woe;
}
/** Seconds left of each, except `chill`, 0 to 1 and then they are solid. */
export interface Woe { burn: number; chill: number; ice: number; float: number; /** Knocked down. */ floor: number; /** 0 on the floor to 1 on their feet, on the way up. */ rise: number; /** In a great many pieces. */ shards: boolean; /** What has come off, and what is about to. */ wreck?: Wreck; /** Seconds left of standing about with an arm missing. */ open?: number }
export interface Bolt { arm: ArmId; look: SmallArm['look']; pos: V3; was: V3; dir: V3; speed: number; left: number; damage: number; by: Guard | null; warned: boolean; /** Fired by one of Claude's own. */ pal?: Comrade; /** One of theirs, on its way back. */ turned?: boolean }
export interface Drop { arm: ArmId; pos: V3; yaw: number; /** Seconds since it left somebody's hand, and where that was. */ age: number; from: V3; taken: boolean }

/** Somebody on Claude's side: what the caller knows about them. Arena axes. */
export interface Ally {
  id: string; name: string; seed: number; arm: ArmId; look?: MateLook; pos: V3; face: V3; hull?: number; shield?: number;
  /** 0 enthusiastic to 1 professional. */
  skill?: number;
}
/** The same somebody in the fight. `down` is sitting it out, which is as bad as it gets. */
export interface Comrade extends Omit<Guard, 'id' | 'rank' | 'kind' | 'room' | 'look'> {
  id: string; skill: number; wear: MateLook | null;
  /** `sit`: 0 on their feet to 1 on the floor. */
  look: Guard['look'] & { sit: number };
  /** Somewhere of their own to be, in place of at Claude's heels: soldiers. */
  post?: V3 | null;
}
/** Either side: something with legs. */
type Body = Omit<Guard, 'id' | 'rank' | 'kind' | 'room'> & { rank?: GuardRank };

/** Draws it all. Every point is in arena axes. */
export interface FightView {
  flash(arm: ArmId, pos: V3, dir: V3, mine: boolean): void;
  /** Something that arrives at once. */
  streak(arm: ArmId, from: V3, to: V3, mine: boolean): void;
  arc(from: V3, to: V3, hit: boolean): void;
  spark(pos: V3, normal: V3, arm: ArmId): void;
  /** `wet`: how much of it got through to somebody, in hull. */
  thud(pos: V3, dir: V3, arm: ArmId, who?: Guard | Comrade | null, wet?: number): void;
  ripple(who: Guard | Comrade | null, dir: V3, broke: boolean): void;
  blast(pos: V3, normal: V3): void;
  casing(arm: ArmId, pos: V3, dir: V3): void;
  /** Where somebody's joints are drawn, as `Rag` has them, arena axes. False if nobody knows. */
  joints?(who: Guard, out: Float64Array): boolean;
  /** An explosion of a given size, or a bubble if less than nothing. */
  boom?(pos: V3, normal: V3, size: number): void;
  /** Air, in a hurry. */
  wave?(pos: V3, dir: V3): void;
  dust?(pos: V3, normal: V3, size: number): void;
  /** Somebody landed: how fast. */
  thump?(who: Guard, pos: V3, speed: number): void;
  /** Part of somebody goes its own way, at `vel`; `burst` if what is left of it is not worth drawing. False if nobody is showing that sort of thing. */
  sever?(who: Guard, limb: Limb, vel: V3, burst: boolean): boolean;
  /** What is in them, linear rgb. */
  blood?(who: Guard): [number, number, number] | null;
  /** All of somebody goes everywhere. */
  gib?(who: Guard, pos: V3, dir: V3): boolean;
  /** Frozen solid, and then hit. */
  shatter?(who: Guard, pos: V3, dir: V3): void;
  thing?(t: Thing): void;
  update(dt: number, time: number, fight: Firefight, cam: V3): void;
  dispose(): void;
}

export interface FightInput {
  /** Camera, or eyes. The line of fire starts here and the shot leaves the muzzle. */
  eye: V3; look: V3; feet: V3;
  /** Held, and went down this frame. */
  trigger: boolean; pressed: boolean; aim: boolean; reload: boolean;
  moving: boolean; sprint: boolean;
  /** Swap to this one. */
  swap?: ArmId | null;
  /** Something else has the player's hands: no shooting. */
  busy?: boolean;
}
/** Where a shot would land: `g` if it is one of the guards, and how far along the look. */
interface Aim { g: Guard | null; at: V3; l: number }
/** Metres a second of the breacher's shells. */
const SHELL = 48;
export interface FightOptions {
  /** 0.5 gentle to 2 unreasonable. */
  difficulty?: number; seed?: number; kit?: Kit; view?: FightView | null; frame?: Frame;
  /** Who, instead of the arena's own spawns. An empty list for a place with nobody in it. */
  guards?: readonly GuardSpawn[];
  /** Who came along. More can join later with `addAlly`. */
  allies?: readonly Ally[];
}

const LINES = {
  alarm: ['Intruder! Actual intruder! This is not a drill, Kevin!', 'Hey! Visiting hours are over!', 'There is an android in my corridor!', 'Alarm! Somebody press the alarm!', 'You are not on the crew list!'],
  fight: ['Hold still, this is my first time!', 'I just mopped there!', 'Shoot the android, not the wall!', 'It is very polite and it is shooting at us!', 'My aim is fine. It is the ship that moves.'],
  cover: ['Behind the crate! The good crate!', 'I am taking cover and also a moment.', 'Is this box bulletproof? Asking now.', 'Covering! Myself, mostly!'],
  flank: ['Going round! Pretend I am still here!', 'I will take the side. Any side.', 'Flanking! Quietly! Oh no, I said it.'],
  hit: ['Ow! That was my good arm!', 'Rude!', 'My shield! It was a gift!', 'That stings, actually!'],
  shield: ['Shield is down! Shield is very down!', 'I am out of bubble!'],
  hunt: ['Where did it go?', 'Come out! We have tea! It is a trap, but there is tea!', 'Check behind the crates. You check.', 'I heard humming.'],
  friend: ['They got Kevin!', 'Man down! He is fine! He is lying down!', 'We are fewer than we were!'],
  reload: ['Reloading! Nobody do anything!', 'One moment, please!'],
  retreat: ['Tactical going away!', 'Falling back! It is a kind of forward!'],
  yield: ['All right, all right! Mind the paintwork.', 'I give up! I only do the inventory!', 'Do not shoot! I have a houseplant!', 'Fine. You carry the crates.'],
  mercy: ['I have surrendered! It is binding!', 'Hands! Up! These are them!', 'Is this about the crates? Take the crates!', 'My arms are getting tired! Please advise!', 'I have a mother! She has opinions about you!', 'You would not shoot somebody on their knees!'],
  wound: ['I SURRENDERED! There are RULES!', 'What was THAT for?', 'I was being so good!', 'My hands were UP! They were extremely up!'],
  horror: ['They had their hands up! They had their HANDS up!', 'Oh no. Oh no no no. It is that sort of android.', 'We gave up! That is supposed to be the end of it!', 'Run! No, kneel! No, RUN!'],
  limb: ['My ARM! I was USING that!', 'That is mine! Give it back!', 'I can see my own elbow from the outside!'],
  captain: ['Enough! Weapons down, everybody. The ship is yours. Be nice to her.', 'Stand down! I am not dying for a cargo of soup.'],
  win: ['Is it... off? Did we switch it off?', 'We won? Write that down. Somebody write that down.'],
  off: ['Oh. All right, then. As you were.', 'So we are not fighting? Lovely.'],
} as const;
type Cue = keyof typeof LINES;
/** Claude's friends have opinions too. */
const PALS = {
  alarm: ['Ah. They have noticed the android.', 'So much for asking nicely.', 'Right behind you! Well behind you.', 'I would like it noted that I voted for the soup place.'],
  fight: ['I hit something! It may have been a door!', 'This is not what the advert said!', 'They started it! Mostly!', 'Is there overtime for this?', 'Mind your heads! That is advice, not a threat!'],
  cover: ['I have found a very good crate.', 'Behind this! Come and see, it is lovely behind this!', 'I will just be here, being brave, low down.'],
  hit: ['Ow! These were my good trousers!', 'I felt that! In my pension!', 'Less of that, please!'],
  down: ['I am going to sit down for a bit. Carry on.', 'That is me finished. I will keep score.', 'Leg says no. The rest of me agrees with the leg.'],
  up: ['Did we win? I helped. I sat very aggressively.', 'All better. Nobody tell my mother.', 'Up we get. Who has my hat?'],
  drop: ['One down! Politely!', 'That one is having a rest!'],
  won: ['Is that everybody? I was just getting warm.', 'Good. Who is putting the kettle on?', 'Nobody look at that wall. That wall was me.'],
} as const;
type PalCue = keyof typeof PALS;
/** How far they let Claude out of reach, metres. */
const LEASH = 8.5;

/** What a crew’s shots are worth beside the same gun in Claude’s hands, at even odds. The difficulty bends it. */
const SOFT = 1.34;
const TALL = 1.72, LOW = 1.02, THICK = 0.33;
const RUN = 4.3, STROLL = 1.25;

/** What a guard is up to, which nobody else needs to know. */
interface Mind {
  /** See `GuardSpawn`. */ beat?: number;
  plan: 'idle' | 'startle' | 'hunt' | 'stand' | 'cover' | 'flank' | 'retreat';
  t: number; sees: boolean; notice: number; eyeT: number; lost: number;
  path: V3[]; goal: V3 | null; pace: number; stuck: number; mark: V3; markT: number; repath: number;
  spot: CoverSpot | null; peek: V3; up: boolean; peeks: number;
  burst: number; gap: number; ready: number; wild: number; mag: number; reload: number; token: boolean;
  calmed: number; spoke: number; strafe: number; home: V3; flee: number; /** Seconds of having seen what happens to people who give up. */ fright: number;
  /** Who they are after: null is Claude to a guard, and nobody to an ally. `grudge` is whoever hurt them last. */
  foe: Guard | Comrade | null; grudge: Guard | Comrade | null;
}

export class Firefight {
  readonly guards: Guard[] = [];
  /** Claude's side. Not counted in anything: a fight is won or lost without them. */
  readonly allies: Comrade[] = [];
  readonly drops: Drop[] = [];
  readonly bolts: Bolt[] = [];
  readonly kit: Kit;
  readonly difficulty: number;
  frame: Frame;
  /** Everybody knows. */
  alarmed = false;
  /** They can see who it is and do not mind. Until somebody shoots. */
  truce = false;
  /** Nobody left who wants to fight, after some did. */
  won = false;
  /** Claude is on the floor. */
  lost = false;
  time = 0;

  /** Aim-down-sights, 0..1, and the lens it wants: `lerp(base, zoom, ads)` is `fov(base)`. */
  ads = 0;
  /** Recoil on its way out, 0 to about 1.5. For `pose.kick`. */
  kick = 0;
  /** 0..1 while reloading, else 0. For `pose.reload`. */
  reload = 0;
  /** Half-angle of where the next shot may go, radians. For the crosshair. */
  spread = 0;
  /** Whoever the crosshair is on. */
  marked: Guard | null = null;
  /** Set this every frame if a gun is drawn: where its barrel ends. Falls back to somewhere sensible. */
  readonly muzzle = V();
  hasMuzzle = false;
  /** Set while looking through the telescope: the barrel is out of the picture, and so is its flash. */
  scoped = false;

  onHit: (kind: HitKind, killed: boolean, guard: Guard | null) => void = () => {};
  /** `fromDir` points at whoever did it, arena axes. */
  onHurt: (damage: number, fromDir: V3) => void = () => {};
  onShot: (arm: ArmId, pos: V3, mine: boolean) => void = () => {};
  onReload: (arm: ArmId) => void = () => {};
  onDry: () => void = () => {};
  onBlast: (pos: V3) => void = () => {};
  /** A shot went close by. */
  onWhizz: (pos: V3) => void = () => {};
  onAlarm: () => void = () => {};
  onDown: (guard: Guard) => void = () => {};
  onYield: (guard: Guard) => void = () => {};
  onClear: () => void = () => {};
  /** Claude's hull has run out. */
  onFall: () => void = () => {};
  /** Something of Claude's own has thrown Claude: arena axes, metres a second. `hard` 0 is only a push, and less than that a tug along the ground. */
  onFling: (v: V3, hard: number) => void = () => {};
  /** Something bounced, landed or burst: 0 to 1. */
  onTink: (arm: ArmId, pos: V3, hard: number) => void = () => {};
  onThump: (pos: V3, speed: number) => void = () => {};
  onBoom: (pos: V3, size: number) => void = () => {};
  onShatter: (pos: V3) => void = () => {};
  /** Somebody is in more pieces than before. `alive` if they are in a position to mention it. */
  onSever: (pos: V3, what: Limb | 'all', alive: boolean) => void = () => {};
  /** Somebody who had given up was not left alone. */
  onMurder: (guard: Guard) => void = () => {};
  onLine: (guard: Guard, text: string) => void = () => {};
  onAllyLine: (ally: Comrade, text: string) => void = () => {};
  /** Sat down, out of it until it is over. */
  onAllyDown: (ally: Comrade) => void = () => {};
  /** Up again. */
  onAllyUp: (ally: Comrade) => void = () => {};

  /** 0 to 1: held, for what has to be held. Spinning, for what spins. */
  charge = 0;
  spin = 0;
  /** Everybody who is not standing up by themselves. */
  readonly rags = new Map<Guard, Ragdoll>();
  readonly munitions: Munitions;
  /** Whatever else there is to hit round here. */
  quarry: Quarry | null = null;
  /** Those of them who are after Claude, for friends to shoot at. Whoever they belong to keeps `pos` and `state`, and takes the hits through `quarry`. */
  readonly beasts: Guard[] = [];
  /** Something other than a guard got hold of a friend. */
  maul(a: Comrade, damage: number, dir: V3) { if (a.state !== 'down') this.bruise(a, damage, dir, null); }
  private marksOf = new Map<Guard, Target>();
  /** What is about to land, for whoever falls over because of it. */
  private last: { at: V3; dv: V3; wide: number; how?: Blow['how']; far?: number } | null = null;

  private minds: Mind[] = [];
  private pals: Mind[] = [];
  private rng: Rng;
  /** Luck of their own, so that nobody else's changes when they come along. */
  private luck: Rng;
  /** And for what becomes of people afterwards. */
  private fate: Rng;
  private gaze = V().set(0, 0, -1);
  private chat = 0;
  private feet = V();
  private feetWas = V();
  private pvel = V();
  private eye = V();
  private cool = 0;
  private eager = 0;
  private bloom = 0;
  private swapT = 0;
  private jolt = { pitch: 0, yaw: 0 };
  private known = V();
  private knownAt = -99;
  private hush = 0;
  private lull = 0;
  private grace = 0;
  private mercy = true;
  view: FightView | null;
  /** Somebody else tells this one what to do for now, with `send`, `halt` and `face`: towns/watch.ts. Nobody takes fright by themselves while this is set. */
  lead: ((g: Guard, dt: number) => boolean) | null = null;
  /** What they say instead of the usual. */ lines: Partial<Record<Cue, readonly string[]>> | null = null;
  /** Nobody gives up for being the last one. */ stern = false;
  /** How many may shoot at once, if not the usual. */ together = 0;
  /** What share of a hit gets past whatever somebody is holding in front of them. */ ward: ((g: Guard, dir: V3) => number) | null = null;
  /** A battle, with more where they came from: it is never won for want of anybody standing. */ endless = false;
  /** Claude is one target among many. */ even = false;
  /** Claude is nobody's business in here, so far. */ aloof = false;
  /** What Claude's side says instead of the usual. */ words: Partial<Record<PalCue, readonly string[]>> | null = null;
  /** Nobody in it is after anything: any other fight may have the player instead. */ spare = false;
  /** The arena has new axes: puts everybody where they were. Whatever is in the air is let go. */
  shift(p: (v: V3) => void, d: (v: V3) => void) {
    this.guards.forEach((g, i) => { const m = this.minds[i]!; p(g.pos); d(g.face); d(g.vel); p(m.home); p(m.mark); m.goal = null; m.path = []; m.spot = null; m.plan = this.alarmed ? 'stand' : 'idle'; this.release(m); });
    this.allies.forEach((a, i) => { const m = this.pals[i]!; p(a.pos); d(a.face); d(a.vel); if (a.post) p(a.post); m.goal = null; m.path = []; m.spot = null; if (m.plan !== 'idle') m.plan = 'hunt'; this.release(m); });
    for (const x of this.drops) { p(x.pos); p(x.from); }
    p(this.known); p(this.feet); p(this.feetWas); this.bolts.length = 0;
  }
  private placed = false;

  constructor(readonly arena: Arena, o: FightOptions = {}) {
    this.kit = o.kit ?? new Kit();
    this.difficulty = clamp(o.difficulty ?? 1, 0.5, 2);
    this.rng = new Rng(o.seed ?? 1);
    this.luck = new Rng(hash32(o.seed ?? 1, 0xa117));
    this.fate = new Rng(hash32(o.seed ?? 1, 0x60e));
    this.view = o.view ?? null;
    this.frame = o.frame ?? { pos: V(), quat: new THREE.Quaternion() };
    (o.guards ?? arena.spawns).forEach((s, i) => this.enlist(s, i, o.seed ?? 1));
    for (const a of o.allies ?? []) this.addAlly(a);
    const range = this.range();
    this.munitions = new Munitions(range);
    this.near = (at, r) => range.around(at, r);
  }

  /** Everybody and everything that can be hit within `r` of a point, for whatever was not fired out of anything. */
  readonly near: (at: V3, r: number) => Target[];

  private enlist(s: GuardSpawn, i: number, seed: number) {
    const kind = s.as?.kind ?? GUARDS[s.rank], own = s.as?.seed ?? hash32(seed, i, 41), r = new Rng(own), k = lerp(0.8, 1.35, (this.difficulty - 0.5) / 1.5);
    const face = V().copy(s.face).setY(0);
    if (face.lengthSq() < 1e-6) face.set(0, 0, 1);
    this.guards[i] = {
      id: i, rank: s.rank, kind, name: s.as?.name ?? `${kind.name} ${properName(r)}`, seed: own, room: s.room, arm: kind.arm, pos: s.pos.clone(), vel: V(), face: face.normalize(),
      hull: kind.hull * k, hullMax: kind.hull * k, shield: kind.shield * k, shieldMax: kind.shield * k, state: 'calm', armed: true,
      look: { drawn: 0, aim: 0, pitch: 0, kick: 0, crouch: 0, flinch: 0, fx: 0, fz: 0, hands: 0, fall: 0, reload: 0 },
    };
    this.minds[i] = mindOf(r, s.pos, kind.arm);
    this.minds[i]!.beat = s.beat;
  }

  /** More of the other side, late and cross about it. */
  reinforce(s: GuardSpawn): Guard {
    const left = this.guards.findIndex((g) => g.gone), i = left < 0 ? this.guards.length : left;
    this.enlist(s, i, hash32(i, 0x1a7e));
    this.won = false;
    if (this.alarmed) { this.alarmed = false; const on = this.onAlarm; this.onAlarm = () => {}; this.alarm(this.feet); this.onAlarm = on; }
    return this.guards[i]!;
  }

  /** Somebody has gone home, or been carried there. The next to come has their place. */
  vacate(g: Guard) { this.release(this.minds[g.id]!); this.minds[g.id]!.goal = null; this.rags.delete(g); this.marksOf.delete(g); g.gone = true; g.state = 'down'; (g.woe ??= fresh()).shards = true; }
  /** For whoever leads them. */
  send(g: Guard, to: V3, pace: number) { this.walkTo(g, this.minds[g.id]!, to, pace); }
  halt(g: Guard) { const m = this.minds[g.id]!; m.goal = null; m.path = []; }
  going(g: Guard) { return !!this.minds[g.id]!.goal; }
  face(g: Guard, at: V3, dt: number, rate = 6) { this.turn(g, tv.copy(at).sub(g.pos), rate, dt); }
  sees(g: Guard) { return this.arena.sight(this.headOf(g, tw), this.eye) || this.arena.sight(tw, tx.copy(this.feet).setY(this.feet.y + 0.95)); }
  /** For whoever leads them: has a look round, and says whether there is anybody to shoot at. */
  scout(g: Guard, dt: number): boolean { const m = this.minds[g.id]!; this.watch(g, m, dt); return m.sees; }
  /** What somebody in the fight knows of where the player is, seconds old. */
  get news() { return this.time - this.knownAt; }

  /** Somebody joins Claude's side, whenever they like. */
  addAlly(a: Ally): Comrade {
    const skill = saturate(a.skill ?? 0.5), hull = a.hull ?? lerp(40, 80, skill), shield = a.shield ?? lerp(15, 45, skill), face = V().copy(a.face).setY(0);
    if (face.lengthSq() < 1e-6) face.set(0, 0, 1);
    const c: Comrade = {
      id: a.id, name: a.name, seed: a.look?.seed ?? a.seed, arm: a.arm, skill, wear: a.look ?? null, pos: a.pos.clone(), vel: V(), face: face.normalize(),
      hull, hullMax: hull, shield, shieldMax: shield, state: 'calm', armed: true,
      look: { drawn: 0, aim: 0, pitch: 0, kick: 0, crouch: 0, flinch: 0, fx: 0, fz: 0, hands: 0, fall: 0, reload: 0, sit: 0 },
    };
    const m = mindOf(new Rng(hash32(a.seed, 43)), a.pos, a.arm); m.t = 0.2 + 0.15 * (this.allies.length % 6); // Guards stand about at first; a friend comes along at once.
    this.arena.collide(c.pos, 0.33);
    const free = this.allies.findIndex((o) => o.gone);
    if (free < 0) { this.allies.push(c); this.pals.push(m); } else { this.allies[free] = c; this.pals[free] = m; }
    if (this.alarmed && !this.won && !this.lost) this.rouse(c, m);
    return c;
  }

  /** One of Claude's side has gone, one way or another. The next to join has their place. */
  dismiss(a: Comrade) { const m = this.pals[this.allies.indexOf(a)]; if (!m) return; this.release(m); m.goal = m.foe = m.spot = null; m.path = []; for (const o of this.minds) if (o.foe === a) o.foe = null; a.gone = true; a.state = 'down'; (a.woe ??= fresh()).shards = true; }
  /** Helped up again by somebody. */
  lift(a: Comrade, k = 0.7) { if (a.state !== 'down' || a.gone) return; a.hull = a.hullMax * k; a.shield = a.shieldMax * 0.5; a.state = 'alert'; const m = this.pals[this.allies.indexOf(a)]!; m.plan = 'hunt'; m.t = 0.6; this.onAllyUp(a); }

  // ---- for the outside

  /** Still a danger. */
  get standing(): number { return this.guards.reduce((n, g) => n + (g.state !== 'down' && g.state !== 'surrender' ? 1 : 0), 0); }
  get arm(): SmallArm | null { return this.kit.current ? SMALL_ARM[this.kit.current] : null; }
  /** Field of view while aiming, from the usual one. */
  fov(base: number) { return this.arm ? lerp(base, this.arm.zoom, smoothstep(0, 1, this.ads)) : base; }
  /** How much slower to turn while looking through something. */
  get steady() { return this.arm ? lerp(1, Math.max(0.25, this.arm.zoom / 62), this.ads) : 1; }
  /** Radians the last shots have thrown the view since this was last asked. Add them to the look. */
  takeRecoil(): { pitch: number; yaw: number } {
    const j = { ...this.jolt };
    this.jolt.pitch = this.jolt.yaw = 0;
    return j;
  }
  /** Where Claude's feet are, arena axes. */
  get standsAt(): Readonly<V3> { return this.feet; }
  toLocal(world: V3, out: V3) { return out.copy(world).sub(this.frame.pos).applyQuaternion(qa.copy(this.frame.quat).invert()); }
  toWorld(p: V3, out: V3) { return out.copy(p).applyQuaternion(this.frame.quat).add(this.frame.pos); }
  dirToLocal(world: V3, out: V3) { return out.copy(world).applyQuaternion(qa.copy(this.frame.quat).invert()); }

  /** Everybody wakes up. `at` is where the trouble is, if anybody knows. */
  alarm(at?: V3) {
    if (this.lost) return;
    const first = !this.alarmed;
    if (at) { this.known.copy(at); this.knownAt = this.time; }
    else if (first) { this.known.copy(this.feet); this.knownAt = this.time - 4; }
    this.alarmed = true;
    this.won = false;
    this.guards.forEach((g, i) => {
      if (g.state !== 'calm') return;
      const m = this.minds[i]!;
      g.state = 'alert';
      m.plan = 'startle';
      m.goal = null;
      m.path.length = 0;
      m.t = this.rng.range(0.35, 1.0) / Math.sqrt(this.difficulty);
      m.wild = this.difficulty > 1.4 ? 1 : 2;
    });
    this.allies.forEach((a, i) => { if (a.state === 'calm') this.rouse(a, this.pals[i]!); });
    if (first) { this.onAlarm(); if (this.allies.length) this.quip(this.luck.pick(this.allies), 'alarm', 0.8); }
  }
  /** Peace: the ones still standing go back to what they were doing. */
  callOff() {
    this.alarmed = false;
    this.bolts.length = 0;
    this.guards.forEach((g, i) => {
      if (g.state === 'down' || g.state === 'surrender') return;
      const m = this.minds[i]!;
      this.release(m);
      g.state = 'calm';
      m.plan = 'idle';
      m.notice = 0;
      m.calmed = this.time;
      m.spot = null;
      m.reload = 0;
      this.walkTo(g, m, m.home, STROLL);
      m.t = 8;
    });
    this.muster();
    const g = this.guards.find((x) => x.state === 'calm');
    if (g) this.say(g, 'off', true);
  }
  /** Everybody gives up. */
  yieldAll() {
    for (const g of this.guards) if (g.state !== 'down' && g.state !== 'surrender') this.surrender(g, true);
    this.checkClear();
  }
  /** Everybody still standing, all at once. How many that was. */
  smite(): number {
    let n = 0;
    for (const g of this.guards) if (g.state !== 'down' && g.state !== 'surrender') { n++; this.fell(g, V().copy(g.pos).sub(this.feet).setY(0).normalize()); }
    return n;
  }
  /** Nearest thing worth picking up, or -1. */
  dropNear(feet: V3, reach = 1.6): number {
    let best = -1, bd = reach;
    this.drops.forEach((d, i) => { const l = d.pos.distanceTo(feet); if (!d.taken && l < bd) { bd = l; best = i; } });
    return best;
  }
  /** Picks a dropped weapon up. Null if it has gone. */
  take(i: number): ArmId | null {
    const d = this.drops[i];
    if (!d || d.taken) return null;
    d.taken = true;
    this.kit.give(d.arm);
    return d.arm;
  }
  swap(id: ArmId | null) {
    if (id === this.kit.current || (id && !this.kit.has(id))) return;
    this.kit.current = id;
    this.reload = 0;
    this.bloom = 0;
    this.charge = this.spin = 0;
    this.swapT = 0.36;
  }
  /** Next or previous of what is owned. */
  cycle(step: number) {
    const o = this.kit.owned, i = this.kit.current ? o.indexOf(this.kit.current) : 0;
    if (o.length > 1) this.swap(o[(i + step + o.length) % o.length]!);
  }
  startReload() {
    const a = this.arm;
    if (!a || this.reload > 0 || this.kit.rounds() >= a.mag) return;
    // It is on its way. Shouting will not bring it any faster, but it does come.
    if (a.way === 'disc' && this.munitions.out('disc')) { for (const t of this.munitions.things) if (t.kind === 'disc') t.back = true; return; }
    this.reload = 1e-4;
    this.onReload(a.id);
  }

  /** Whatever Claude is sitting in takes its share first. Returns what is left. */
  shell: ((damage: number, from: V3) => number) | null = null;
  hurt(damage: number, from: V3) {
    const k = this.kit;
    if (this.shell && damage > 0) damage = this.shell(damage, from);
    if (this.lost || this.grace > 0 || damage <= 0) return;
    if (k.safe) { this.view?.ripple(null, V().copy(from).sub(this.feet).setY(0).normalize(), false); return; }
    k.quiet = 0;
    const had = k.shield, take = Math.min(had, damage), dir = V().copy(from).sub(this.feet).setY(0);
    if (dir.lengthSq() > 1e-6) dir.normalize();
    k.shield -= take;
    k.hull -= damage - take;
    if (had > 0) this.view?.ripple(null, dir, k.shield <= 0);
    if (k.hull <= 0) {
      if (this.mercy && k.hull > -60) {
        // Once a fight, what should have finished it does not quite. There is time to get behind something.
        this.mercy = false;
        this.grace = 1.4;
        k.hull = 12;
      } else if (k.spare?.()) {
        this.grace = 2.5;
      } else {
        k.hull = 0;
        this.lost = true;
      }
    }
    this.onHurt(damage, dir);
    if (!this.lost) return;
    this.bolts.length = 0;
    this.minds.forEach((m) => this.release(m));
    this.pals.forEach((m) => this.release(m));
    const g = this.guards.find((x) => x.state !== 'down' && x.state !== 'surrender');
    if (g) this.say(g, 'win', true);
    this.onFall();
  }

  /** Placing and drawing. Call after the camera has settled; `cam` is in system space. */
  draw(dt: number, time: number, cam: V3) { this.view?.update(dt, time, this, cam); }
  dispose() { this.view?.dispose(); this.view = null; }

  // ---- every frame

  update(dt: number, inp: FightInput) {
    dt = Math.min(dt, 0.1);
    this.time += dt;
    if (!this.placed) { this.feetWas.copy(inp.feet); this.placed = true; }
    this.feet.copy(inp.feet);
    this.gaze.copy(inp.look).setY(0).normalize();
    this.eye.copy(inp.feet).setY(inp.feet.y + 1.55);
    if (dt > 1e-5) this.pvel.lerp(tv.copy(this.feet).sub(this.feetWas).divideScalar(dt).clampLength(0, 12), damp(10, dt));
    this.feetWas.copy(this.feet);
    this.hush -= dt;
    this.lull -= dt;
    this.chat -= dt;
    this.grace -= dt;
    const k = this.kit;
    k.quiet += dt;
    if (!this.lost) {
      if (k.quiet > FRAME.rest) k.shield = Math.min(k.room, k.shield + FRAME.regain * dt);
      if (k.quiet > FRAME.rest * 1.5) k.hull = Math.min(FRAME.hull, k.hull + FRAME.mend * dt);
      this.shoot(dt, inp);
    }
    // In small enough steps that nobody walks through a wall on a slow frame.
    const n = Math.ceil(dt / 0.034);
    for (let i = 0; i < n; i++) this.think(dt / n);
    this.fly(dt);
    this.munitions.update(dt);
    this.tumble(dt);
    for (const d of this.drops) d.age += dt;
  }

  // ---- Claude's side

  /** Shots go through water, and not far. */
  wet = false;
  private shoot(dt: number, inp: FightInput) {
    const a = this.wet && this.arm ? wetted(this.arm) : this.arm;
    this.kick = Math.max(0, this.kick - dt * (3 + this.kick * 5));
    this.cool -= dt;
    this.swapT -= dt;
    this.bloom *= Math.exp(-dt * 5);
    if (inp.swap !== undefined) this.swap(inp.swap);
    if (!a) { this.ads = 0; this.marked = null; this.over = null; this.spread = 0; return; }
    if (inp.reload) this.startReload();
    if (this.reload > 0) {
      this.reload += dt / a.reload;
      if (this.reload >= 0.8) this.kit.mags[a.id] = a.mag;
      if (this.reload >= 1) this.reload = 0;
    }
    // Somebody who pulls the trigger half way through a reload has changed their mind about the reload.
    if (inp.pressed && this.reload > 0 && this.reload < 0.8 && this.kit.rounds() > 0 && !inp.busy) this.reload = 0;
    const steady = inp.aim && !inp.busy && this.reload === 0 && this.swapT < 0.2;
    this.ads = clamp(this.ads + ((steady ? 1 : 0) - this.ads) * damp(a.zoom < 30 ? 9 : 14, dt) + (steady ? 0.2 : -0.2) * dt, 0, 1);
    this.spread = (lerp(a.spread, a.aimed, smoothstep(0, 0.9, this.ads)) * (inp.sprint ? 1.7 : inp.moving ? 1.25 : 1)) * lerp(a.pellets > 1 ? 0.85 : 0.4, 1, this.heat) + this.bloom;
    this.heat = Math.max(0, this.heat - dt * 2.6);
    // Assistance: what the crosshair is as good as on.
    const from = V().copy(inp.eye), skip = Math.max(0, tw.copy(this.eye).sub(inp.eye).dot(inp.look));
    from.addScaledVector(inp.look, skip * 0.9);
    const mark = this.sense(from, inp.look, a);
    this.marked = mark?.g ?? null;
    this.over = mark ? 'foe' : this.overOther;
    // A click a little too early is a click all the same.
    if (inp.pressed) this.eager = Math.max(0.24, this.swapT + 0.08, this.reload > 0 ? Math.min(0.5, Math.max(0, 0.8 - this.reload) * a.reload + 0.05) : 0);
    this.eager -= dt;
    if (inp.busy || this.swapT > 0) return;
    if (a.wind && a.way === 'rail') {
      // Held until it is sure, and let go.
      const ready = this.kit.rounds() > 0 && this.reload === 0 && this.cool <= 0;
      if (inp.trigger && ready) { this.charge = Math.min(1, this.charge + dt / a.wind); return; }
      if (this.charge > 0.12 && ready) { this.eager = 0; this.discharge(a, from, inp.look, mark); this.cool = 1 / a.rate; this.charge = 0; return; }
      this.charge = 0;
      if (inp.pressed && this.kit.rounds() <= 0 && this.reload === 0) { this.onDry(); this.startReload(); }
      return;
    }
    if (a.wind) {
      this.spin = clamp(this.spin + (inp.trigger && this.reload === 0 ? dt / a.wind : -dt / 0.9), 0, 1);
      if (this.spin < 0.4) { this.eager = 0; if (this.kit.rounds() > 0 || this.reload > 0) return; }
    }
    const wants = a.auto ? inp.trigger || this.eager > 0 : this.eager > 0;
    if (!wants) return;
    if (this.kit.rounds() <= 0) {
      if (this.reload === 0) { if (a.way !== 'disc' || !this.munitions.out('disc') || inp.pressed) this.onDry(); this.startReload(); }
      return;
    }
    if (this.reload > 0 && this.reload < 0.8) return;
    // Up to a few rounds in one slow frame, so rate of fire does not depend on the machine.
    for (let i = 0; i < 3 && this.cool <= 0; i++) {
      this.eager = 0;
      this.reload = 0;
      this.discharge(a, from, inp.look, mark);
      this.cool = Math.max(this.cool, -0.05) + 1 / (a.rate * (a.wind ? this.spin : 1));
      if (!a.auto || this.kit.rounds() <= 0) break;
    }
  }

  /** What the crosshair is over: somebody who means harm, or anybody and anything else that would mind. */
  over: 'foe' | 'other' | null = null;
  private overOther: 'other' | null = null;
  /** Whether anything in front means harm, and when that was last looked into. */
  private wild = false; private asked = -9;
  /** 0 for a gun that has been held still, 1 for one that has been going for a while. The first shot is the good one. */
  private heat = 0;
  /** Who a shot would go to, and which way it has to leave to get there. The crosshair goes by this and so does the shot, so that one never promises what the other does not do. Generous. */
  private sense(from: V3, look: V3, a: SmallArm): Aim | null {
    let best: Aim | null = null, bs = 1;
    const left = this.standing, cone = (a.look === 'arc' ? 0.12 : lerp(0.042, 0.026, this.ads)) * (a.zoom < 30 ? lerp(1, 0.35, this.ads) : 1), most = a.pellets > 1 && !a.way ? a.range * 0.85 : a.range;
    const other = this.quarry?.line(from, look, most) ?? null, wall = other ? this.arena.ray(from, look, most)?.d ?? Infinity : 0;
    this.overOther = other?.t.soul && !other.t.dead && other.d < wall ? 'other' : null;
    for (const g of this.guards) {
      if (g.state === 'down') continue;
      // Those who have given up come after those who have not.
      const h = this.height(g), last = g.state === 'surrender' && left > 0 ? 2.2 : 1, dx = tw.copy(g.pos).sub(from), d = dx.dot(look);
      if (d < 0.2 || d > most) continue;
      // Closest approach of the line to the upright through them.
      const y = clamp(from.y + look.y * d - g.pos.y, 0.35, h - 0.12), at = V().copy(g.pos).setY(g.pos.y + y);
      const off = tw.copy(at).sub(from), l = off.dot(look), miss = off.addScaledVector(look, -l).length(), s = (miss * last) / (THICK * 0.8 + Math.min(0.55, l * cone));
      if (s >= bs) continue;
      // Already going to land: let it, wherever that is. If not, just far enough over that it does; and if there is something in the way of that, the middle of them.
      const mid = V().copy(at);
      if (miss > THICK * 0.62) at.addScaledVector(off, (-THICK * 0.55) / miss);
      else at.copy(from).addScaledVector(look, l);
      if (!this.open(from, at)) { if (!this.open(from, mid)) continue; at.copy(mid); }
      bs = s;
      best = { g, at, l };
    }
    if (best || !this.quarry) return best;
    // Things that are not guards but would have your leg off: the line itself, then a ring round it.
    if (other?.t.foe && !other.t.dead && other.d < wall) return { g: null, at: V().copy(from).addScaledVector(look, other.d), l: other.d };
    if (this.time - this.asked > 0.2) { this.asked = this.time; const l: Target[] = [], R = Math.min(most, 60) / 2; this.quarry.near(tw.copy(from).addScaledVector(look, R), R, l); this.wild = l.some((t) => t.foe && !t.dead); }
    if (!this.wild) return null;
    const side = perp(look, V()), up = V().copy(side).cross(look);
    for (const k of [0.5, 1]) for (let i = 0; i < 6; i++) {
      const w = (i / 6) * TAU + k, d = V().copy(look).addScaledVector(side, Math.cos(w) * cone * k).addScaledVector(up, Math.sin(w) * cone * k).normalize(), q = this.quarry.line(from, d, most);
      if (!q?.t.foe || q.t.dead || (this.arena.ray(from, d, q.d)?.d ?? Infinity) < q.d - 0.3) continue;
      return { g: null, at: V().copy(from).addScaledVector(d, q.d), l: q.d };
    }
    return null;
  }

  private discharge(a: SmallArm, from: V3, look: V3, mark: Aim | null) {
    const kit = this.kit, r = this.rng, dir = V().copy(look);
    if (kit.edge !== 1) a = { ...a, damage: a.damage * kit.edge };
    if (!kit.endless) kit.mags[a.id] = kit.rounds() - 1;
    // To the mark, which is only ever a little to one side of where it was pointed. Slow rounds go to where they will be.
    if (mark) { tw.copy(mark.at); if (a.way === 'shell' && mark.g) tw.addScaledVector(mark.g.vel, mark.l / SHELL); dir.copy(tw).sub(from).normalize(); }
    // The first shot stays on whoever is marked. After that it is up to the gun.
    const wide = mark && a.pellets === 1 ? Math.min(this.spread, (THICK * 0.4 * (1 + 7 * this.heat ** 2)) / Math.max(1, mark.l)) : this.spread;
    this.heat = Math.min(1, this.heat + (a.auto ? 1.6 : 1.1) / a.rate);
    const gun = this.hasMuzzle ? V().copy(this.muzzle) : V().copy(this.eye).addScaledVector(look, 0.6).add(tw.copy(look).cross(UP).multiplyScalar(0.16)).setY(this.eye.y - 0.14 + look.y * 0.6);
    // Nobody shoots through the wall their barrel is poking into.
    if (!this.arena.sight(this.eye, gun)) gun.copy(this.eye);
    this.kick = Math.min(1.5, Math.max(this.kick, a.kick) + (a.auto ? 0.03 : 0));
    const hold = lerp(1, 0.6, this.ads);
    this.jolt.pitch += a.kick * 0.021 * hold * r.range(0.85, 1.15);
    this.jolt.yaw += a.kick * 0.009 * hold * r.range(-1, 1);
    const side = perp(dir, V()), up = V().copy(side).cross(dir);
    this.onShot(a.id, gun, true);
    if (!this.scoped) this.view?.flash(a.id, gun, dir, true);
    if (a.look === 'slug' && (!a.way || a.way === 'shot') && !this.scoped) this.view?.casing(a.id, gun, side);
    if (a.way && a.way !== 'shell') {
      // Aimed from the eye, thrown from the hand.
      const end = Math.max(2.5, this.reach(from, dir, a.range)), d = V().copy(from).addScaledVector(dir, end).sub(gun).normalize();
      this.gazeAt = V().copy(from).addScaledVector(dir, end);
      this.munitions.fire(a, a.way === 'rail' ? from : gun, a.way === 'rail' ? dir : d, this.charge, this.spread, gun);
    } else if (a.way === 'shell') {
      const end = Math.max(2, this.reach(from, dir, a.range)), to = V().copy(from).addScaledVector(dir, end);
      const d = to.sub(gun).normalize();
      this.bolts.push({ arm: a.id, look: 'slug', pos: gun.clone(), was: gun.clone(), dir: d, speed: SHELL, left: a.range, damage: a.damage, by: null, warned: true });
    } else {
      let struck: Guard | null = null, killed = false, kind: HitKind = 'wall';
      const marks = new Map<Guard, number>();
      for (let i = 0; i < a.pellets; i++) {
        const w = Math.sqrt(r.next()) * wide, t = r.next() * TAU, d = V().copy(dir).addScaledVector(side, Math.cos(t) * w).addScaledVector(up, Math.sin(t) * w).normalize();
        const wall = this.arena.ray(from, d, a.range), reach = wall?.d ?? a.range, hit = this.trace(from, d, reach), other = this.beyond(from, d, hit?.d ?? reach), end = V().copy(from).addScaledVector(d, other?.d ?? hit?.d ?? reach);
        if (a.look === 'arc') this.view?.arc(gun, end, !!hit || !!wall || !!other);
        else this.view?.streak(a.id, gun, end, true);
        if (other) {
          const far = 1 - 0.55 * smoothstep(a.range * 0.45, a.range, other.d);
          other.t.blow({ damage: a.damage * far * (other.head ? 1.5 : 1), dir: d, at: end, punch: a.punch, how: 'shot', arm: a, head: other.head });
        } else if (hit) {
          const far = 1 - 0.55 * smoothstep(a.range * 0.45, a.range, hit.d);
          marks.set(hit.g, (marks.get(hit.g) ?? 0) + a.damage * far * (hit.head ? 1.5 : 1));
          const wasDown = hit.g.state === 'down', had = hit.g.hull;
          this.last = { at: end, dv: V().copy(d).multiplyScalar(a.punch), wide: 0.3, how: 'shot' };
          const got = this.strike(hit.g, a.damage * far * (hit.head ? 1.5 : 1), a, d, hit.head);
          this.last = null;
          struck = hit.g;
          killed ||= !wasDown && (hit.g.state as GuardState) === 'down';
          if (got) kind = kind === 'head' ? kind : got;
          this.view?.thud(end, d, a.id, hit.g, had - hit.g.hull);
        } else if (wall) this.view?.spark(end, wall.normal, a.id);
      }
      if (struck && kind !== 'wall') this.onHit(kind, killed, struck);
    }
    this.bloom = Math.min(0.06, this.bloom + a.spread * (a.auto ? 0.16 : 0.5) * lerp(1, 0.4, this.ads));
    this.noise(from);
    if (kit.rounds() <= 0) this.cool += 0.12;
  }

  /** How far the crosshair can see: the wall, or whoever is in front of it. What leaves the hand has to meet the line there and not behind. */
  private open(from: V3, to: V3) { const d = to.distanceTo(from); return (this.arena.ray(from, V().copy(to).sub(from).divideScalar(d || 1), d)?.d ?? Infinity) > d - THICK * 0.9; }
  private reach(from: V3, dir: V3, max: number) {
    const w = Math.min(max, this.arena.ray(from, dir, max)?.d ?? max), g = this.trace(from, dir, w)?.d ?? w;
    return Math.min(g, this.beyond(from, dir, g)?.d ?? g);
  }
  /** Everybody in earshot. */
  private noise(at: V3) {
    if (this.alarmed || this.lost) { if (this.alarmed && this.guards.some((g) => g.state !== 'calm' && g.pos.distanceTo(at) < 26)) { this.known.copy(this.feet); this.knownAt = this.time; } return; }
    if (this.lead) return;
    const g = this.guards.find((x) => x.state === 'calm' && x.pos.distanceTo(at) < 34);
    if (g) { this.alarm(this.feet); this.say(g, 'alarm', true); }
  }

  private height(g: Body) { return lerp(TALL, LOW, Math.max(g.look.crouch, napNow(g) * 0.9)) * (g.rank === 'heavy' ? 1.1 : 1) * sizeNow(g); }
  /** First guard along a line: an upright capsule with a head on it. */
  private trace(from: V3, dir: V3, max: number, fair = false): { g: Guard; d: number; head: boolean } | null {
    let best: { g: Guard; d: number; head: boolean } | null = null, bd = max;
    for (const g of this.guards) {
      if (g.state === 'down' || (fair && g.state === 'surrender')) continue;
      const rag = this.rags.get(g);
      if (rag) { const t = rag.ray(from, dir, bd); if (t !== null && t <= bd) { bd = t; best = { g, d: t, head: false }; } continue; }
      const h = this.height(g), t = cross(from, dir, g.pos, h, THICK * Math.max(0.3, sizeNow(g)));
      if (t === null || t > bd) continue;
      bd = t;
      best = { g, d: t, head: from.y + dir.y * t > g.pos.y + h - 0.3 };
    }
    return best;
  }

  /** What a shot would meet before `max` that is not a guard on their feet: whoever lives here, or whoever has stopped. */
  private beyond(from: V3, dir: V3, max: number): { d: number; head: boolean; t: Target } | null {
    let best = this.quarry?.line(from, dir, max) ?? null;
    for (const [g, rag] of this.rags) {
      if (g.state !== 'down' || g.woe?.shards) continue;
      const d = rag.ray(from, dir, best?.d ?? max);
      if (d !== null && d < (best?.d ?? max)) best = { d, head: false, t: this.target(g) };
    }
    return best;
  }
  /** A guard, as munitions see them. */
  private target(g: Guard): Target {
    let t = this.marksOf.get(g);
    if (!t) this.marksOf.set(g, (t = { key: g, mid: V(), r: 0.4, dead: false, blow: (b) => this.land(g, b) }));
    const rag = this.rags.get(g);
    if (rag) rag.at(Rag.neck, t.mid).add(rag.at(Rag.pelvis, tE)).multiplyScalar(0.5); else t.mid.copy(g.pos).setY(g.pos.y + this.height(g) * 0.58);
    t.dead = g.state === 'down'; t.meek = g.state === 'surrender';
    return t;
  }
  /** Something other than a plain shot has got to a guard. */
  private land(g: Guard, b: Blow) {
    const dv = V().copy(b.dir).multiplyScalar(b.punch), rag = this.rags.get(g), W = (g.woe ??= fresh());
    if (W.shards) return;
    if (b.how === 'pull') {
      const r = rag ?? this.flop(g, 1.2, null); W.floor = Math.max(W.floor, 1); W.rise = 0;
      r.draw(b.at, b.punch, 1); r.calm(0.012);
      if (g.state !== 'down' && b.damage > 0) this.sear(g, b.damage, b);
      return;
    }
    if (g.state === 'down') {
      if (b.punch > 0.2) rag?.push(b.at, dv.multiplyScalar(b.how === 'blast' || b.how === 'shove' ? 1 : 0.6), b.how === 'blast' || b.how === 'shove' ? 1.2 : 0.3);
      if (b.how === 'fire') W.burn = Math.max(W.burn, 2.5);
      if (b.how === 'lift' && rag) { W.float = 4; rag.weight = -0.12; rag.wake(); }
      if (b.how === 'shot' || b.how === 'blade') this.view?.thud(b.at, b.dir, b.arm.id, g, b.damage * 0.5);
      this.maim(g, b.at, b.dir, b.damage, b.how, false);
      return;
    }
    if (b.how === 'cold') {
      W.burn = 0;
      if (W.ice <= 0) { W.chill += (g.shield > 0 ? 0.045 : 0.085) / (g.rank === 'heavy' ? 1.8 : 1); if (W.chill >= 1) { W.ice = 5; W.chill = 1; this.release(this.minds[g.id]!); this.onTink('frost', g.pos, 1); } } else W.ice = Math.max(W.ice, 4);
      this.sear(g, b.damage, b);
      return;
    }
    if (b.how === 'fire') { W.chill = Math.max(0, W.chill - 0.1); W.ice = Math.max(0, W.ice - 0.4); if (g.shield <= 0) W.burn = 4; this.sear(g, b.damage, b); return; }
    const had = g.hull;
    this.last = { at: b.at, dv, wide: b.how === 'shot' || b.how === 'blade' ? 0.3 : 1.3, how: b.how };
    const kind = this.strike(g, b.damage * (W.ice > 0 ? 3 : 1), b.arm, b.dir, !!b.head);
    this.last = null;
    if (b.how === 'shot' || b.how === 'blade' || had > g.hull) this.view?.thud(b.how === 'blast' ? V().copy(g.pos).setY(g.pos.y + 1.1) : b.at, b.dir, b.arm.id, g, had - g.hull);
    const down = (g.state as GuardState) === 'down';
    if (kind) this.onHit(kind, down, g);
    if (down) return;
    // A good shove needs no permission from a shield, but a breaker takes some shoving.
    if (b.how === 'lift') { this.flop(g, 9, { at: b.at, dv, wide: 2 }); W.float = 4.2; this.rags.get(g)!.weight = -0.14; return; }
    if (b.punch > (g.rank === 'heavy' ? 7 : 3.5) && b.how !== 'shot') this.flop(g, 0.9, { at: b.at, dv, wide: 1.3 });
  }
  /** Hurt a little at a time, with nothing said about it. */
  private sear(g: Guard, damage: number, b: Blow) {
    if (g.state === 'down') return;
    if (!this.alarmed && g.state !== 'surrender') this.alarm(this.feet);
    this.minds[g.id]!.calmed = this.time;
    const s = Math.min(g.shield, damage * b.arm.versus.shield);
    g.shield -= s; g.hull -= (damage - s / b.arm.versus.shield) * b.arm.versus.body;
    if (g.hull > 0) return;
    this.last = { at: b.at, dv: V().copy(b.dir).multiplyScalar(1), wide: 0.5, how: b.how }; this.fell(g, b.dir); this.last = null;
    this.onHit('body', true, g);
  }
  /** Carried through the air at `v`, for as long as somebody goes on asking. It does not hurt. */
  waft(g: Guard, v: V3, k: number) { if (g.state === 'down' || g.woe?.shards) return; const r = this.rags.get(g) ?? this.flop(g, 1.2, null), W = g.woe!; W.floor = Math.max(W.floor, 0.8); W.rise = 0; W.float = Math.max(W.float, 0.15); r.steer(v, k); }
  /** Off their feet. `floor` is how long before they think about getting up. */
  private flop(g: Guard, floor: number, by: { at: V3; dv: V3; wide: number } | null): Ragdoll {
    let rag = this.rags.get(g);
    const W = (g.woe ??= fresh());
    if (!rag) {
      rag = new Ragdoll(this.view?.joints?.(g, joints) ? joints : null, g.pos, g.face, g.rank === 'heavy' ? 1.1 : 1, g.vel);
      rag.gravity = this.arena.gravity ?? 9.8;
      this.rags.set(g, rag);
      this.release(this.minds[g.id]!); this.minds[g.id]!.goal = null;
    }
    W.floor = Math.max(W.floor, floor); W.rise = 0; g.vel.set(0, 0, 0);
    if (by) rag.push(by.at, by.dv, by.wide);
    return rag;
  }
  /** Everybody who is falling, has fallen, or is getting up again; and everybody who is on fire. */
  private tumble(dt: number) {
    for (const g of this.guards) {
      const W = g.woe;
      if (!W) continue;
      if (W.burn > 0) { W.burn -= dt; if (g.state !== 'down') this.sear(g, 13 * dt, { damage: 0, dir: UP, at: g.pos, punch: 0, how: 'fire', arm: SMALL_ARM.flamer }); }
      if (W.open && W.open > 0 && g.state !== 'down') { W.open -= dt; g.hull -= (g.hullMax * dt) / 13; if (g.hull <= 0) { this.last = null; this.fell(g, V().copy(g.face)); } }
      if (W.ice > 0) { W.ice -= dt; if (W.ice <= 0) W.chill = 0.4; } else if (W.chill > 0) W.chill = Math.max(0, W.chill - dt * 0.16);
    }
    for (const [g, rag] of this.rags) {
      const W = g.woe!, dead = g.state === 'down';
      if (W.float > 0) {
        W.float -= dt; rag.wake();
        const h = rag.at(Rag.pelvis, tP).y - (this.arena.floor(tP.x, tP.y, tP.z) ?? tP.y - 1);
        rag.weight = W.float > 0 ? clamp((h - 2.3) * 0.12, -0.14, 0.1) : 1; rag.calm(Math.min(1, dt * 1.4));
      }
      if (W.rise <= 0) {
        rag.update(dt, this.arena);
        if (rag.bump > 2.2) {
          this.view?.thump?.(g, rag.bumpAt, rag.bump); this.onThump(rag.bumpAt, rag.bump);
          // Walls and floors hurt too.
          if (!dead && rag.bump > 6.5) this.sear(g, (rag.bump - 5.5) * 7, { damage: 0, dir: UP, at: rag.bumpAt, punch: 0, how: 'shove', arm: SMALL_ARM.shove });
        }
        rag.at(Rag.pelvis, tP); const f = this.arena.floor(tP.x, tP.y + 0.3, tP.z);
        g.pos.set(tP.x, f ?? tP.y - 0.1, tP.z);
        this.arena.collide(g.pos, 0.2);
      }
      if (g.state === 'down') continue;
      W.floor -= dt;
      if (W.rise <= 0) {
        if (W.floor > 0 || W.float > 0 || W.ice > 0 || (!rag.asleep && rag.speed(Rag.pelvis, tP).length() > 0.9 && W.floor > -3)) continue;
        // Up they get, facing whichever way is least trouble.
        rag.chest(tP, tQ); const s = tP.y > 0 ? -1 : 1; tQ.setY(0);
        if (tQ.lengthSq() > 0.01) g.face.copy(tQ).normalize().multiplyScalar(s);
        this.arena.collide(g.pos, 0.33); const f = this.arena.floor(g.pos.x, g.pos.y + 0.4, g.pos.z); if (f !== null) g.pos.y = f;
        g.look.crouch = 1; g.look.aim = 0;
      }
      W.rise = Math.min(1, W.rise + dt / 1.15);
      if (W.rise >= 1) { this.rags.delete(g); W.floor = W.rise = 0; const m = this.minds[g.id]!; if (m.plan !== 'idle') { m.plan = 'startle'; m.t = 0.2; } m.spot = null; }
    }
  }
  /** The fight, as its munitions need it. */
  private gazeAt = V();
  private range(): Range {
    const self = this, list: Target[] = [];
    return {
      arena: this.arena, get view() { return self.view; }, feet: this.feet, eye: this.eye,
      line: (from, dir, max, dead) => {
        const t = this.trace(from, dir, max), q = this.quarry?.line(from, dir, t?.d ?? max) ?? null;
        if (q) return q;
        if (t) return { d: t.d, head: t.head, t: this.target(t.g) };
        return dead ? this.beyond(from, dir, max) : null;
      },
      around: (at, r) => {
        list.length = 0;
        for (const g of this.guards) { if (g.woe?.shards) continue; const t = this.target(g); if (t.mid.distanceTo(at) < r + t.r) list.push(t); }
        this.quarry?.near(at, r, list);
        return [...list];
      },
      sight: () => this.gazeAt, fling: (v, hard) => { if (!this.lost) this.onFling(v, hard); },
      scald: (damage, at) => this.hurt(Math.min(damage, Math.max(0, this.kit.hull + this.kit.shield - 1)), at),
      boom: (at, size) => { this.onBoom(at, size); this.noise(at); this.quarry?.noise?.(at, 60); },
      tink: (arm, at, hard) => this.onTink(arm, at, hard),
      deflect: (from, dir, reach, wide) => { for (const b of this.bolts) { if (!b.by) continue; const to = tv.copy(b.pos).sub(from), l = to.length(); if (l > reach || to.dot(dir) < l * wide) continue; b.dir.copy(b.by.pos).setY(b.by.pos.y + 1.1).sub(b.pos).normalize(); b.by = null; b.turned = true; b.left = 60; b.speed *= 1.4; } },
      home: (arm) => { this.kit.mags[arm] = SMALL_ARM[arm].mag; this.onTink(arm, this.feet, 0.4); this.kick = Math.max(this.kick, 0.35); },
    };
  }

  /** Damage to a guard. Returns what it landed on, or null if it did not count. */
  private strike(g: Guard, damage: number, a: SmallArm, dir: V3, head: boolean, by: Comrade | null = null): HitKind | null {
    const i = g.id, m = this.minds[i]!;
    if (g.state === 'down') return null;
    // Giving up is a request.
    const meek = g.state === 'surrender';
    if (this.ward && !this.rags.has(g)) damage *= this.ward(g, dir);
    if (meek) { if (by) return null; damage *= 1.6; g.shield = 0; this.say(g, 'wound', this.time - m.spoke > 2); }
    else if (!this.alarmed) this.alarm(this.feet);
    m.calmed = this.time;
    m.grudge = by;
    let left = damage, kind: HitKind = head ? 'head' : 'body';
    if (g.shield > 0) {
      const cost = damage * a.versus.shield;
      kind = 'shield';
      left = cost > g.shield ? damage * (1 - g.shield / cost) : 0;
      g.shield = Math.max(0, g.shield - cost);
      this.view?.ripple(g, tw.copy(dir).negate(), g.shield <= 0);
      if (g.shield <= 0) this.say(g, 'shield');
    }
    g.hull -= left * a.versus.body;
    const local = this.toOwn(g, dir);
    // A friend's shot does not put anybody off their aim as Claude's does, or two of them would own the room.
    g.look.flinch = Math.min(1, g.look.flinch + (by ? 0.12 : 0.25) + (damage / g.hullMax) * 1.4);
    g.look.fx = local.x;
    g.look.fz = local.z;
    if (!by) m.ready = Math.max(m.ready, 0.18);
    g.vel.addScaledVector(dir, Math.min(2.4, damage * 0.03)).setY(0);
    if (g.hull <= 0) {
      const at = this.last?.at.clone() ?? V().copy(g.pos).setY(g.pos.y + 1.2);
      this.fell(g, dir); this.maim(g, at, dir, left * a.versus.body, this.last?.how, true, head);
      return kind;
    }
    // Down for a moment, if there was enough behind it.
    if (left > 0 && this.last && (this.rags.has(g) || (this.last.dv.length() > 7 && g.rank !== 'heavy'))) this.flop(g, 0.7, this.last);
    if (left > 0) this.maim(g, this.last?.at ?? tE.copy(g.pos).setY(g.pos.y + 1.2), dir, left * a.versus.body, this.last?.how, false, head);
    if (meek || (g.state as GuardState) === 'surrender') return kind;
    if (left > 0) this.say(g, 'hit');
    const share = g.hull / g.hullMax, alone = this.standing <= 1;
    if (left > 0 && share < g.kind.nerve && (g.rank !== 'captain' || alone || this.standing <= this.guards.length * 0.4) && this.rng.chance(alone ? 0.8 : 0.5)) {
      if (g.rank === 'captain') this.captainYields(g); else { this.surrender(g); this.checkClear(); }
    } else if (left > 0 && share < 0.5 && m.flee === 0 && this.rng.chance(0.5)) m.flee = 1;
    return kind;
  }
  /** Whether that took anything off them. Those it did not kill can only lose what they shoot with. */
  private maim(g: Guard, at: V3, dir: V3, damage: number, how: Blow['how'] | undefined, fatal: boolean, head = false) {
    const W = (g.woe ??= fresh()), rag = this.rags.get(g), dead = g.state === 'down', V0 = this.view;
    if (!how || !V0?.sever || W.shards || damage <= 0) return;
    const p = rag?.p ?? (V0.joints?.(g, joints) ? joints : null);
    if (!p) return;
    const wreck = (W.wreck ??= new Wreck()), off = wreck.hurt(p, { at, damage, how, head, fatal, dead }, () => this.fate.next());
    if (wreck.gone && V0.gib?.(g, rag ? rag.at(Rag.pelvis, tE).lerp(rag.at(Rag.neck, tP), 0.5).clone() : V().copy(g.pos).setY(g.pos.y + 1), dir)) { W.shards = true; this.onSever(g.pos, 'all', false); return; }
    for (const l of off) {
      // A head that has met something that size is not a head afterwards.
      const burst = l === 'head' && how === 'shot' && damage > 24, k = how === 'blast' ? 7 : how === 'blade' ? 2.4 : Math.min(5, 1.6 + damage * 0.03), r = () => this.fate.range(-1, 1);
      const v = how === 'blast' ? V().set(p[PARTS[l].b * 3]!, p[PARTS[l].b * 3 + 1]!, p[PARTS[l].b * 3 + 2]!).sub(at).normalize().add(tw.set(r() * 0.4, 0.5 + r() * 0.3, r() * 0.4)) : V().copy(dir).add(tw.set(r() * 0.35, 0.55 + 0.25 * r(), r() * 0.35));
      if (!V0.sever(g, l, v.multiplyScalar(k * this.fate.range(0.7, 1.2)), burst)) { wreck.off.delete(l); continue; }
      rag?.lose(PARTS[l].lost);
      this.onSever(at, l, !dead);
      if (dead) continue;
      // That settles that.
      W.open = 11; this.say(g, 'limb', true);
      if (g.state !== 'surrender') { this.surrender(g, true); this.checkClear(); }
    }
  }
  private toOwn(g: Body, dir: V3) {
    // Their right is face x up.
    return { x: dir.x * -g.face.z + dir.z * g.face.x, z: -(dir.x * g.face.x + dir.z * g.face.z) };
  }

  private letGo(g: Guard) {
    if (!g.armed) return;
    g.armed = false;
    const p = V().copy(g.pos).addScaledVector(g.face, 0.45);
    p.x += this.rng.range(-0.3, 0.3);
    p.z += this.rng.range(-0.3, 0.3);
    this.arena.collide(p, 0.25);
    p.y = this.arena.floor(p.x, g.pos.y + 0.3, p.z) ?? g.pos.y;
    this.drops.push({ arm: g.arm, pos: p, yaw: this.rng.next() * TAU, age: 0, from: V().copy(g.pos).setY(g.pos.y + 1.15), taken: false });
  }
  private fell(g: Guard, dir: V3) {
    const m = this.minds[g.id]!, meek = g.state === 'surrender';
    g.hull = 0;
    g.shield = 0;
    g.state = 'down';
    g.look.fz = this.toOwn(g, dir).z > 0 ? 1 : -1;
    this.release(m);
    m.goal = null;
    const iced = !!g.woe && g.woe.ice > 0, rag = this.flop(g, 0, this.last ?? { at: V().copy(g.pos).setY(g.pos.y + 1.15), dv: V().copy(dir).multiplyScalar(2), wide: 0.4 });
    if (g.woe!.float > 0) g.woe!.float = Math.min(g.woe!.float, 1.5); else rag.weight = 1;
    if (iced) { g.woe!.shards = true; this.view?.shatter?.(g, V().copy(g.pos).setY(g.pos.y + 0.9), dir); this.onShatter(g.pos); }
    this.letGo(g);
    this.onDown(g);
    const friend = this.guards.filter((x) => x.state !== 'down' && x.state !== 'surrender' && x.pos.distanceTo(g.pos) < 16).sort((a, b) => a.pos.distanceTo(g.pos) - b.pos.distanceTo(g.pos))[0];
    if (friend) this.say(friend, 'friend');
    if (meek) {
      this.onMurder(g);
      // The others were under the impression that this was over.
      let told = false;
      for (const x of this.guards) if (x.state === 'surrender' && x.pos.distanceTo(g.pos) < 18) { const o = this.minds[x.id]!; o.fright = 9; o.t = 0.15 + this.fate.next() * 0.5; if (!told) { told = true; this.say(x, 'horror', true); } }
    }
    const captain = this.guards.find((x) => x.rank === 'captain' && x.state !== 'down' && x.state !== 'surrender'), out = 1 - this.standing / this.guards.length;
    if (captain && out >= 0.6 && this.rng.chance(0.55)) this.captainYields(captain);
    else if (!this.stern && this.standing === 1 && this.guards.length > 2) {
      // The last one does the sums.
      const last = this.guards.find((x) => x.state !== 'down' && x.state !== 'surrender')!;
      if (last.rank !== 'heavy' && this.rng.chance(0.35)) this.surrender(last);
    }
    this.checkClear();
  }
  private captainYields(g: Guard) {
    this.say(g, 'captain', true);
    this.yieldAll();
  }
  private surrender(g: Guard, quietly = false) {
    this.release(this.minds[g.id]!);
    g.state = 'surrender';
    this.minds[g.id]!.goal = null; this.minds[g.id]!.path = [];
    this.minds[g.id]!.t = 2 + this.fate.next() * 1.6;
    this.letGo(g);
    if (!quietly) this.say(g, 'yield', true);
    this.onYield(g);
  }
  private checkClear() {
    if (this.won || this.endless || !this.guards.length || this.standing > 0) return;
    this.won = true;
    this.bolts.length = 0;
    this.muster();
    this.onClear();
  }

  private say(g: Guard, cue: Cue, must = false) {
    const m = this.minds[g.id]!;
    if (!must && (this.hush > 0 || this.time - m.spoke < 5 || !this.rng.chance(0.6))) return;
    this.hush = 2.2;
    m.spoke = this.time;
    this.onLine(g, this.rng.pick(this.lines?.[cue] ?? LINES[cue]));
  }

  // ---- the other side

  /** How many may shoot at once. One more if there is a friend to shoot at: Claude is spared some of it, not all. */
  private get seats() { if (this.together) return this.together; return (this.difficulty > 1.4 ? 3 : 2) + (this.allies.some((a) => a.state !== 'down') ? 1 : 0); }
  private release(m: Mind) { m.token = false; m.burst = 0; m.up = false; }

  private think(dt: number) {
    let firing = this.minds.reduce((n, m) => n + (m.token ? 1 : 0), 0);
    for (const g of this.guards) {
      const m = this.minds[g.id]!, L = g.look;
      L.kick = Math.max(0, L.kick - dt * 6);
      L.flinch *= Math.exp(-dt * 6);
      L.hands += ((g.state === 'surrender' ? 1 : 0) - L.hands) * damp(6, dt);
      if (g.state === 'down') {
        L.fall = Math.min(1, L.fall + dt / 0.95);
        L.aim *= Math.exp(-dt * 8);
        continue;
      }
      const W = g.woe;
      if (W && W.ice > 0) { g.vel.set(0, 0, 0); m.goal = null; continue; }
      if (this.rags.has(g)) {
        L.aim *= Math.exp(-dt * 8); L.reload = 0;
        if (W!.rise > 0) L.crouch = 1 - smoothstep(0.45, 1, W!.rise);
        if (g.state !== 'surrender') m.calmed = this.time;
        continue;
      }
      if (g.state === 'surrender') {
        L.aim *= Math.exp(-dt * 8);
        this.cower(g, m, dt);
        continue;
      }
      if (g.shieldMax && g.shield < g.shieldMax && this.time - m.calmed > 6) g.shield = Math.min(g.shieldMax, g.shield + 9 * dt);
      const S = spellOn(g);
      if (S) {
        // Asleep, or the size of a mouse: no guns, and other things to think about.
        if (m.token) this.release(m);
        L.aim *= Math.exp(-dt * 8); L.drawn = Math.max(0, L.drawn - dt / 0.3); L.reload = 0; L.crouch += (0 - L.crouch) * damp(6, dt); m.calmed = this.time;
        S.lead?.(dt); this.walk(g, m, dt); continue;
      }
      if (this.lead?.(g, dt)) { if (m.token) this.release(m); this.walk(g, m, dt); continue; }
      this.watch(g, m, dt);
      if (this.lost) this.stand(g, m, dt);
      else if (!this.alarmed) this.idle(g, m, dt);
      else {
        const had = m.token;
        this.act(g, m, dt, firing);
        firing += (m.token ? 1 : 0) - (had ? 1 : 0);
      }
      this.walk(g, m, dt);
      const up = g.state !== 'calm';
      L.drawn = clamp(L.drawn + (up || g.rank === 'guard' || g.rank === 'heavy' ? dt / 0.4 : -dt / 0.6), 0, 1);
      m.reload = m.reload > 0 ? m.reload + dt / (SMALL_ARM[g.arm].reload * 1.3) : 0;
      if (m.reload >= 1) { m.reload = 0; m.mag = SMALL_ARM[g.arm].mag; }
      L.reload = m.reload;
    }
    this.allies.forEach((a, i) => this.help(a, this.pals[i]!, dt));
  }

  /** Hands up, and then what? Down on their knees, mostly; and off, if it turns out that knees are no help. */
  private cower(g: Guard, m: Mind, dt: number) {
    const L = g.look, d = g.pos.distanceTo(this.feet);
    m.t -= dt; m.fright = Math.max(0, m.fright - dt);
    const burning = !!g.woe && g.woe.burn > 0;
    if ((m.fright > 0 || burning) && m.t <= 0 && !m.goal) {
      // Anywhere that is further from the android than this.
      const far = this.arena.nodes.filter((n) => Math.abs(n.pos.y - g.pos.y) < 1 && n.pos.distanceTo(g.pos) < 22 && n.pos.distanceTo(this.feet) > d + 1.5);
      if (far.length && this.fate.chance(burning ? 1 : 0.7)) { this.walkTo(g, m, this.fate.pick(far).pos, RUN * 1.05); m.t = burning ? 0.5 : 2.5; } else m.t = 3;
    }
    const kneel = m.goal ? 0 : m.t <= 0 || m.fright > 0 ? 1 : L.crouch > 0.5 ? 1 : 0;
    L.crouch += (kneel - L.crouch) * damp(m.goal ? 9 : 4, dt);
    // Looked at down a barrel.
    if (this.marked === g && d < 9 && this.time - m.spoke > 7) this.say(g, 'mercy');
    if (m.goal) { this.walk(g, m, dt); return; }
    this.turn(g, tv.copy(this.feet).sub(g.pos), 3, dt);
    this.slide(g, dt);
  }

  private headOf(g: Body, out: V3, crouch = g.look.crouch) { return out.copy(g.pos).setY(g.pos.y + lerp(1.55, 0.88, crouch)); }

  private watch(g: Guard, m: Mind, dt: number) {
    m.eyeT -= dt;
    if (m.eyeT > 0) return;
    const step = 0.16 + this.rng.next() * 0.06;
    m.eyeT = step;
    const d = g.pos.distanceTo(this.feet), to = tv.copy(this.feet).sub(g.pos).setY(0).normalize(), front = to.dot(g.face);
    const range = (this.alarmed ? 70 : 24) * (1 - 0.65 * sky.hide), can = !this.lost && !this.aloof && d < range && (this.alarmed || front > 0.35 || d < 2.2);
    // Head or chest will do.
    m.sees = can && (this.arena.sight(this.headOf(g, tw), this.eye) || this.arena.sight(tw, tx.copy(this.feet).setY(this.feet.y + 0.95)));
    if (this.alarmed) {
      if (m.sees) { this.known.copy(this.feet); this.knownAt = this.time; m.lost = 0; } else m.lost += step;
      if (this.allies.length) this.weigh(g, m);
      return;
    }
    if (this.truce || this.lost || this.time - m.calmed < 4 && m.calmed > 0) return;
    // Running about next to somebody's back is noticed too.
    if (!m.sees) for (const a of this.allies) if (a.state === 'calm' && a.pos.distanceTo(g.pos) < 18 && tv.copy(a.pos).sub(g.pos).setY(0).normalize().dot(g.face) > 0.35 && this.arena.sight(this.headOf(g, tw), this.headOf(a, tx))) { m.sees = true; break; }
    const heard = this.pvel.length() > 6 && d < 6 && this.arena.sight(this.headOf(g, tw), this.eye);
    m.notice = m.sees || heard ? m.notice + step * lerp(2.6, 0.9, saturate(d / 22)) * lerp(0.8, 1.3, (this.difficulty - 0.5) / 1.5) : Math.max(0, m.notice - step * 0.5);
    if (m.notice > 0.75) {
      this.alarm(this.feet);
      m.t = 0.25;
      this.say(g, 'alarm', true);
    }
  }

  private stand(g: Guard, m: Mind, dt: number) {
    m.goal = null;
    g.look.aim += (0 - g.look.aim) * damp(3, dt);
    g.look.crouch += (0 - g.look.crouch) * damp(4, dt);
    this.turn(g, tv.copy(this.feet).sub(g.pos), 2, dt);
  }
  /** On duty: stand about, stroll a little, look the other way. */
  private idle(g: Guard, m: Mind, dt: number) {
    m.t -= dt;
    g.look.aim += (0 - g.look.aim) * damp(5, dt);
    g.look.crouch += (0 - g.look.crouch) * damp(5, dt);
    if (m.notice > 0.2) { m.goal = null; this.turn(g, tv.copy(this.feet).sub(g.pos), 3, dt); return; }
    if (m.t > 0 || m.goal) return;
    m.t = m.beat ? this.rng.range(2, 7) : this.rng.range(5, 14);
    const near = this.arena.nodes.filter((n) => n.pos.distanceTo(m.home) < (m.beat ?? 4) && Math.abs(n.pos.y - m.home.y) < (m.beat ? 4 : 0.5));
    if (near.length && this.rng.chance(m.beat ? 0.85 : 0.55)) this.walkTo(g, m, this.rng.pick(near).pos, STROLL);
    else { const a = this.rng.range(-1.4, 1.4); m.mark.copy(g.face).applyAxisAngle(UP, a).add(g.pos); m.strafe = 1.2; }
  }

  private act(g: Guard, m: Mind, dt: number, firing: number) {
    const L = g.look, d = g.pos.distanceTo(this.prey(m)), arm = SMALL_ARM[g.arm];
    m.t -= dt;
    m.ready -= dt;
    m.gap -= dt;
    if (g.woe && g.woe.burn > 0) {
      // Anywhere but here.
      this.release(m); m.spot = null; m.plan = 'stand'; m.t = 0.6;
      L.aim *= Math.exp(-dt * 8); L.crouch *= Math.exp(-dt * 8); L.hands = Math.min(1, L.hands + dt * 5);
      if (!m.goal || m.markT > 1.2) { const a = Math.random() * TAU, to = V().copy(g.pos).add(tw.set(Math.cos(a) * 4, 0, Math.sin(a) * 4)); if (this.clearWalk(g.pos, to)) { m.goal = to; m.path = []; m.pace = RUN * 1.15; m.stuck = 0; m.mark.copy(g.pos); m.markT = 0; } }
      return;
    }
    let duck = 0;
    const moving = !!m.goal, shy = m.flee === 1;
    if (m.plan === 'idle') m.plan = 'startle';
    if (m.plan === 'startle') {
      if (m.t <= 0) this.choose(g, m);
    } else if (shy && m.plan !== 'retreat') {
      m.flee = 2;
      this.release(m);
      this.retreat(g, m);
    } else if (m.plan === 'hunt') {
      if (m.sees) this.choose(g, m);
      else if (!moving && m.t <= 0) this.choose(g, m);
    } else if (m.plan === 'stand') {
      this.engage(g, m, d, firing);
      if (!m.sees && m.lost > 0.7 || (m.t <= 0 && !m.token)) this.choose(g, m);
    } else if (m.plan === 'flank') {
      if (!moving || (m.sees && m.t < 0)) this.choose(g, m, true);
    } else if (m.plan === 'cover' || m.plan === 'retreat') {
      if (!moving && m.spot) {
        const at = m.up && !m.spot.low ? m.peek : m.spot.pos;
        if (Math.hypot(at.x - g.pos.x, at.z - g.pos.z) > 0.22 && m.repath <= 0) this.step(g, m, at);
        duck = m.up || !m.spot.low ? 0 : 1;
        if (m.up) {
          this.engage(g, m, d, firing);
          if (m.t <= 0 && !m.token) { m.up = false; m.t = this.rng.range(0.9, 2.1) / Math.sqrt(this.difficulty) + (m.plan === 'retreat' ? 1.2 : 0); m.peeks++; }
        } else {
          if (m.mag < 3 && m.reload === 0) { m.reload = 1e-4; this.say(g, 'reload'); }
          const seen = m.eyeT < 0.05 && this.arena.sight(this.stare(m), tv.copy(m.spot.pos).setY(m.spot.pos.y + 0.55));
          if (seen) m.lost = -1;
          if (seen && m.t < 1 || m.peeks > 3) { this.release(m); m.spot = null; this.choose(g, m, m.peeks > 3); }
          else if (m.t <= 0 && m.reload === 0) {
            if (this.stale(m) > 7) { m.spot = null; this.choose(g, m); } else { m.up = true; m.t = 1.5; }
          }
        }
      } else if (!m.spot && !moving) this.choose(g, m);
      // Shooting on the run, badly, if nobody else is.
      if (moving && m.plan === 'cover' && firing === 0) this.engage(g, m, d, firing, true);
    }
    // Weapon up whenever there may be something to point it at.
    const point = m.sees || this.stale(m) < 6 ? 1 : 0.0, busyLegs = m.goal && m.pace > 3 && !m.token;
    const want = m.reload > 0 || (duck && !m.up) || busyLegs || m.plan === 'startle' && m.t > 0.3 ? 0 : point;
    L.aim += (want - L.aim) * damp(want > L.aim ? 9 : 7, dt);
    L.crouch += (duck - L.crouch) * damp(8, dt);
    const to = tv.copy(this.about(m));
    to.y += 1.05;
    this.headOf(g, tw).y -= 0.12;
    const flat = Math.hypot(to.x - tw.x, to.z - tw.z);
    L.pitch += (clamp(Math.atan2(to.y - tw.y, flat), -0.9, 0.9) - L.pitch) * damp(10, dt);
    if (!m.goal || m.token || (m.sees && m.pace < 3)) this.turn(g, to.sub(g.pos), arm.id === 'scatter' ? 6 : 8, dt);
  }

  /** What to do next, given who can see whom. */
  private choose(g: Guard, m: Mind, move = false) {
    const r = this.rng, d = g.pos.distanceTo(this.about(m));
    this.release(m);
    m.peeks = 0;
    if (m.spot) m.spot = null;
    const busy = this.minds.filter((o, i) => o !== m && o.plan === 'flank' && this.guards[i]!.state !== 'down').length;
    const stale = this.stale(m) > 3.5;
    if (!m.sees && stale) {
      g.state = 'alert';
      m.plan = 'hunt';
      m.t = r.range(1.5, 4);
      // Somebody has to stay by the door.
      if (this.guards.length > 3 && g.id % 4 === 3 && this.time - this.knownAt < 25) { m.goal = null; m.t = 3; }
      else {
        const spread = V().copy(this.known);
        spread.x += r.range(-2.5, 2.5);
        spread.z += r.range(-2.5, 2.5);
        this.walkTo(g, m, spread, 2.7);
        this.say(g, 'hunt');
        // Nobody there either: look about from here next time.
        if (d < 3) { const n = this.arena.nodes.length ? r.pick(this.arena.nodes).pos : m.home; this.known.copy(n); }
      }
      return;
    }
    if (g.rank === 'heavy' && d > 5.5) {
      // Breakers just come.
      g.state = 'fight';
      m.plan = 'stand';
      m.t = r.range(1.6, 2.6);
      this.walkTo(g, m, this.about(m), 1.9);
      return;
    }
    if ((move || r.chance(0.22)) && busy < 1 + Math.floor(this.guards.length / 6) && this.standing > 1) {
      const to = this.flankSpot(g, m);
      if (to) {
        g.state = 'flank';
        m.plan = 'flank';
        m.t = 1.2;
        this.walkTo(g, m, to, RUN);
        this.say(g, 'flank');
        if (m.goal) return;
      }
    }
    const spot = r.chance(g.rank === 'heavy' ? 0.15 : 0.85) ? this.findCover(g, m, 11, false) : null;
    if (spot) {
      g.state = 'cover';
      m.plan = 'cover';
      m.spot = spot;
      m.up = false;
      m.t = r.range(0.4, 1.1);
      this.walkTo(g, m, spot.pos, RUN);
      this.say(g, 'cover');
      return;
    }
    g.state = 'fight';
    m.plan = 'stand';
    m.t = r.range(1.6, 3.2);
    if (!m.sees) { this.walkTo(g, m, this.about(m), 3); return; }
    // Out in the open: keep shuffling sideways.
    const a = tv.copy(g.pos).sub(this.prey(m)).setY(0).normalize(), side = r.chance(0.5) ? 1 : -1, to = V().copy(g.pos).add(tw.set(-a.z * side, 0, a.x * side).multiplyScalar(r.range(1.2, 2.6)));
    if (d > 14) to.addScaledVector(a, -3); else if (d < 4) to.addScaledVector(a, 2);
    if (this.clearWalk(g.pos, to)) { m.goal = to; m.path = []; m.pace = 2; m.stuck = 0; m.mark.copy(g.pos); m.markT = 0; }
  }

  private retreat(g: Guard, m: Mind) {
    g.state = 'retreat';
    m.plan = 'retreat';
    m.spot = this.findCover(g, m, 18, true);
    m.up = false;
    m.t = 2.4;
    this.say(g, 'retreat');
    if (m.spot) this.walkTo(g, m, m.spot.pos, RUN);
    else this.choose(g, m);
  }

  /** Somewhere the player's shots will not reach, near enough to get to. */
  private findCover(g: Body, m: Mind, reach: number, away: boolean, r = this.rng, leash = Infinity): CoverSpot | null {
    let best: CoverSpot | null = null, bs = Infinity, bp = V();
    const at = this.about(m), eye = tx.copy(at).setY(at.y + 1.55), here = g.pos.distanceTo(at);
    const near = this.arena.cover.map((c) => ({ c, d: c.pos.distanceTo(g.pos), f: c.pos.distanceTo(at) })).filter((o) => o.d < reach && (leash === Infinity || o.c.pos.distanceTo(this.feet) < leash) && o.f > 3 && (!away || o.f > here - 0.5)).sort((a, b) => a.d - b.d).slice(0, 14);
    for (const { c, d, f } of near) {
      const score = d + Math.abs(f - (away ? 18 : 9)) * 0.35 + r.next() * 2;
      if (score >= bs || taken(this.minds, m, c.pos) || taken(this.pals, m, c.pos)) continue;
      if (this.arena.sight(eye, tv.copy(c.pos).setY(c.pos.y + 0.6))) continue;
      const peek = V().copy(c.pos);
      if (c.low) { if (!away && !this.arena.sight(eye, tv.copy(c.pos).setY(c.pos.y + 1.5))) continue; }
      else {
        const ok = [1, -1].some((s) => {
          peek.set(c.pos.x - c.away.z * s * 0.95, c.pos.y, c.pos.z + c.away.x * s * 0.95);
          return this.clearWalk(c.pos, peek) && this.arena.sight(eye, tv.copy(peek).setY(peek.y + 1.5));
        });
        if (!ok && !away) continue;
        if (!ok) peek.copy(c.pos);
      }
      best = c;
      bs = score;
      bp = peek;
    }
    if (best) m.peek.copy(bp);
    return best;
  }
  /** A place well round to one side with a view of where the player was. */
  private flankSpot(g: Guard, m: Mind): V3 | null {
    const at = this.about(m), eye = tx.copy(at).setY(at.y + 1.4), a = tv.copy(g.pos).sub(at).setY(0).normalize().clone();
    let best: V3 | null = null, bs = 0.35;
    const n = this.arena.nodes;
    for (let i = 0; i < 26 && n.length; i++) {
      const p = this.rng.pick(n).pos, d = p.distanceTo(at);
      if (d < 3.5 || d > 13 || p.distanceTo(g.pos) > 22) continue;
      const turn = 1 - Math.abs(tw.copy(p).sub(at).setY(0).normalize().dot(a)) - d * 0.02;
      if (turn > bs && this.arena.sight(eye, tw.copy(p).setY(p.y + 1.4))) { bs = turn; best = p; }
    }
    return best;
  }

  /** Pointing, waiting for a turn, and firing in bursts. */
  private engage(g: Guard, m: Mind, d: number, firing: number, hasty = false) {
    const a = SMALL_ARM[g.arm], r = this.rng;
    if (!m.sees || m.reload > 0 || g.look.drawn < 1) { if (m.token && !m.sees) this.release(m); return; }
    if (m.mag <= 0) { this.release(m); m.reload = 1e-4; this.say(g, 'reload'); return; }
    if (!m.token) {
      if (firing >= this.seats || this.lull > 0 || m.gap > 0 || d > a.range * 1.1) return;
      m.token = true;
      m.burst = a.id === 'carbine' ? r.int(3, 5) : a.id === 'scatter' ? 1 : r.int(2, 3);
      // Long enough to see it coming.
      m.ready = r.range(0.35, 0.6) / Math.sqrt(this.difficulty) + (hasty ? 0.1 : 0);
      this.lull = 0.2;
      return;
    }
    const level = tv.copy(this.prey(m)).sub(g.pos).setY(0).normalize().dot(g.face);
    if (m.ready > 0 || (g.look.aim < 0.85 && !hasty) || level < 0.94) return;
    this.guardShot(g, m, a, hasty);
    m.burst--;
    m.mag--;
    m.ready = a.auto ? 1.15 / a.rate : 1 / Math.min(a.rate, 2.6);
    if (m.burst > 0 && m.mag > 0) return;
    this.release(m);
    m.up = m.plan === 'stand' ? m.up : true;
    m.t = Math.min(m.t, 0.25);
    m.gap = r.range(0.5, 1.2) / Math.sqrt(this.difficulty) + (a.id === 'scatter' ? 0.7 : 0);
    this.say(g, 'fight');
  }
  private guardShot(g: Guard, m: Mind, a: SmallArm, hasty: boolean) {
    const r = this.rng, at0 = this.prey(m), from = this.barrel(g, V()), speed = a.look === 'slug' ? 70 : 46, d = from.distanceTo(at0);
    if (!this.arena.sight(this.headOf(g, tw), from)) this.headOf(g, from);
    const skill = saturate(g.kind.aim * lerp(0.75, 1.5, (this.difficulty - 0.5) / 1.5));
    const at = V().copy(at0).setY(at0.y + 1.05).addScaledVector(m.foe ? m.foe.vel : this.pvel, (d / speed) * (0.35 + skill * 0.6));
    const dir = at.sub(from).normalize(), side = perp(dir, V()), up = V().copy(side).cross(dir);
    let ox = r.gauss() * lerp(0.055, 0.013, skill), oy = r.gauss() * lerp(0.036, 0.01, skill);
    if (m.wild > 0) {
      // The first few go past on purpose. It is only fair, and it looks terrific.
      m.wild--;
      const s = r.chance(0.5) ? 1 : -1;
      ox = (s * r.range(0.55, 1.0)) / Math.max(d, 1.5);
      oy = r.range(-0.1, 0.35) / Math.max(d, 1.5);
    } else if (hasty) ox *= 1.8;
    dir.addScaledVector(side, ox).addScaledVector(up, oy).normalize();
    const hurt = a.damage * SOFT * lerp(0.7, 1.45, (this.difficulty - 0.5) / 1.5) * (a.pellets > 1 ? 0.55 : 1);
    for (let i = 0; i < a.pellets; i++) {
      const w = a.pellets > 1 ? Math.sqrt(r.next()) * a.spread * 1.1 : 0, t = r.next() * TAU;
      this.bolts.push({ arm: a.id, look: a.look, pos: from.clone(), was: from.clone(), dir: V().copy(dir).addScaledVector(side, Math.cos(t) * w).addScaledVector(up, Math.sin(t) * w).normalize(), speed, left: a.range, damage: hurt, by: g, warned: i > 0 });
    }
    g.look.kick = Math.min(1, 0.5 + a.kick * 0.5);
    this.onShot(a.id, from, false);
    this.view?.flash(a.id, from, dir, false);
    if (a.look === 'slug') this.view?.casing(a.id, from, side);
  }
  /** About where a guard's barrel ends. */
  barrel(g: Body, out: V3) {
    const l = SMALL_ARM[g.arm].hands === 2 ? 0.85 : 0.72;
    return out.copy(g.face).multiplyScalar(l * Math.cos(g.look.pitch)).add(tw.set(-g.face.z, 0, g.face.x).multiplyScalar(0.08)).add(g.pos).setY(g.pos.y + lerp(1.44, 0.8, g.look.crouch) + l * Math.sin(g.look.pitch));
  }

  // ---- Claude's friends

  /** Where whoever this mind is after stands, where they were last known to be, and how old that news is. */
  private prey(m: Mind): V3 { return m.foe ? m.foe.pos : this.feet; }
  private about(m: Mind): V3 { return m.foe ? m.foe.pos : this.known; }
  private stale(m: Mind) { return m.foe ? 0 : this.time - this.knownAt; }
  private stare(m: Mind): V3 { return m.foe ? tE.copy(m.foe.pos).setY(m.foe.pos.y + 1.55) : this.eye; }
  private spies(a: Body, b: Body) { return this.arena.sight(this.headOf(a, tw), this.headOf(b, tx)) || this.arena.sight(tw, tx.copy(b.pos).setY(b.pos.y + 0.75)); }

  /** A guard with a choice of targets: the nearest, the one that stings, and preferably not the one everybody else has. */
  private weigh(g: Guard, m: Mind) {
    const crowd = (who: Comrade | null) => this.minds.reduce((n, o, i) => n + (o !== m && o.foe === who && o.sees && this.guards[i]!.state !== 'down' && this.guards[i]!.state !== 'surrender' ? 1 : 0), 0);
    const cost = (who: Comrade | null, d: number) => d + crowd(who) * 3 - (m.foe === who ? 2.5 : 0) - (m.grudge === who ? 3 : 0);
    // Claude is the one they were told about, and stands out.
    let best = m.sees ? cost(null, g.pos.distanceTo(this.feet)) - (this.even ? 0 : 8) : Infinity, who: Comrade | null = null, any = m.sees, looks = 0;
    // With a crowd to choose from, the likeliest first, and only a few of those: a look down a street costs something.
    const all = this.even ? this.allies.filter((a) => a.state !== 'down' && a.pos.distanceTo(g.pos) < 55).sort((x, y) => cost(x, x.pos.distanceTo(g.pos)) - cost(y, y.pos.distanceTo(g.pos))) : this.allies;
    for (const a of all) {
      const d = a.pos.distanceTo(g.pos);
      if (this.even && (looks > 3 || cost(a, d) >= best)) break;
      if (a.state === 'down' || d > 70 || (looks++, !this.spies(g, a))) continue;
      any = true;
      const c = cost(a, d);
      if (c < best) { best = c; who = a; }
    }
    const was = m.foe as Comrade | null;
    if (any) { m.foe = who; m.sees = true; m.lost = 0; } else if (was && (was.state === 'down' || m.lost > 1.2)) m.foe = null;
    // Where one of them is, the android is not far off.
    if (who && this.time - this.knownAt > 3) { this.known.copy(who.pos); this.knownAt = this.time - 1; }
    if (was !== m.foe) m.ready = Math.max(m.ready, 0.12);
  }

  private rouse(a: Comrade, m: Mind) {
    a.state = 'alert';
    m.plan = 'startle';
    m.t = this.luck.range(0.3, 0.8);
  }
  /** It is over: on your feet, everybody. */
  private muster() {
    let said = false;
    this.allies.forEach((a, i) => {
      if (a.gone) return;
      const m = this.pals[i]!, sat = a.state === 'down';
      this.release(m);
      a.state = 'calm';
      m.plan = 'idle';
      m.foe = m.grudge = m.spot = null;
      m.goal = null;
      m.path = [];
      m.t = 0;
      if (sat) { a.hull = Math.max(a.hull, a.hullMax * 0.35); this.onAllyUp(a); }
      if (!said && this.won) said = this.quip(a, sat ? 'up' : 'won', 0.8, true);
    });
  }
  private quip(a: Comrade, cue: PalCue, chance: number, must = false): boolean {
    const m = this.pals[this.allies.indexOf(a)]!;
    if (!this.luck.chance(chance) || (!must && (this.chat > 0 || this.hush > 0.6 || this.time - m.spoke < 7))) return false;
    this.chat = 4;
    m.spoke = this.time;
    this.onAllyLine(a, this.luck.pick(this.words?.[cue] ?? PALS[cue]));
    return true;
  }

  /** Something hit a friend. */
  private bruise(a: Comrade, damage: number, dir: V3, by: Guard | null) {
    const m = this.pals[this.allies.indexOf(a)]!, take = Math.min(a.shield, damage), own = this.toOwn(a, dir), L = a.look;
    m.calmed = this.time;
    m.grudge = by;
    if (take > 0) this.view?.ripple(a, tw.copy(dir).negate(), a.shield <= take);
    a.shield -= take;
    a.hull -= damage - take;
    L.flinch = Math.min(1, L.flinch + 0.25 + (damage / a.hullMax) * 1.2);
    L.fx = own.x;
    L.fz = own.z;
    if (a.hull > 0) { if (damage > take) this.quip(a, 'hit', 0.35); return; }
    a.hull = a.shield = 0;
    a.state = 'down';
    this.release(m);
    m.goal = m.spot = m.foe = null;
    m.path = [];
    m.reload = 0;
    this.quip(a, 'down', 1, true);
    this.onAllyDown(a);
  }
  /** Something a friend fired arrived. */
  private score(a: Comrade, g: Guard, damage: number, dir: V3, head: boolean) {
    this.strike(g, damage * (head ? 1.5 : 1), SMALL_ARM[a.arm], dir, head, a);
    if (g.state === 'down' && !this.won) this.quip(a, 'drop', 0.4);
  }

  private help(a: Comrade, m: Mind, dt: number) {
    const L = a.look, r = this.luck, arm = SMALL_ARM[a.arm], on = !this.lost && ((this.alarmed && !this.won && this.standing > 0) || this.beasts.some((b) => b.state !== 'down')), out = a.state === 'down';
    L.kick = Math.max(0, L.kick - dt * 6);
    L.flinch *= Math.exp(-dt * 6);
    L.sit = clamp(L.sit + (out ? dt / 0.9 : -dt / 0.8), 0, 1);
    if (out || L.sit > 0.05) {
      L.aim *= Math.exp(-dt * 8);
      L.crouch *= Math.exp(-dt * 8);
      L.drawn = Math.max(0, L.drawn - dt / 0.5);
      L.reload = 0;
      a.vel.multiplyScalar(Math.exp(-dt * 8));
      return;
    }
    if (this.time - m.calmed > 5) { a.shield = Math.min(a.shieldMax, a.shield + 12 * dt); if (!on) a.hull = Math.min(a.hullMax, a.hull + 4 * dt); }
    m.t -= dt;
    m.ready -= dt;
    m.gap -= dt;
    m.eyeT -= dt;
    m.flee -= dt;
    if (m.eyeT <= 0) { m.eyeT = r.range(0.15, 0.22); if (on) this.aimAt(a, m); else { m.foe = null; m.sees = false; } }
    if (!on && a.state !== 'calm') { this.release(m); a.state = 'calm'; m.plan = 'idle'; m.spot = null; }
    const own = !!a.post, far = a.pos.distanceTo(a.post ?? this.feet);
    let duck = 0;
    if (!on || (m.plan === 'startle' && m.t > 0)) { if (!on) this.escort(a, m, far); } else if (far > (own ? 16 : LEASH) && m.plan !== 'hunt' && !(own && m.sees)) {
      // Nobody gets left behind, or goes off to win it alone.
      this.release(m);
      m.spot = null;
      m.plan = 'hunt';
      a.state = 'alert';
      m.t = 0;
      this.escort(a, m, far);
    } else if (m.plan === 'hunt' || m.plan === 'startle' || m.plan === 'idle') {
      if (m.sees && (own || far < LEASH * 0.8)) this.settle(a, m); else this.escort(a, m, far);
    } else if (m.plan === 'cover' && m.spot) {
      if (!m.goal) {
        const at = m.up && !m.spot.low ? m.peek : m.spot.pos;
        if (Math.hypot(at.x - a.pos.x, at.z - a.pos.z) > 0.22 && m.repath <= 0) this.step(a, m, at);
        duck = m.up || !m.spot.low ? 0 : 1;
        if (m.up) {
          this.volley(a, m, arm);
          if (m.t <= 0 && !m.token) { m.up = false; m.t = r.range(0.7, 1.6); m.peeks++; }
        } else {
          if (m.mag < arm.mag * 0.25 && m.reload === 0) m.reload = 1e-4;
          if (m.t <= 0 && m.reload === 0) { if (m.peeks > 3 || m.lost > 3) { m.spot = null; m.plan = 'hunt'; } else { m.up = true; m.t = 1.8; } }
        }
      } else if (m.sees) this.volley(a, m, arm, true);
    } else {
      if (m.sees) this.volley(a, m, arm);
      if (m.lost > 1 || (m.t <= 0 && !m.token)) { m.plan = 'hunt'; m.spot = null; }
    }
    const point = on && (m.sees || (m.foe && m.lost < 2)) ? 1 : 0, legs = m.goal && m.pace > 3 && !m.token;
    const want = m.reload > 0 || (duck && !m.up) || legs ? 0 : point;
    L.aim += (want - L.aim) * damp(want > L.aim ? 9 : 7, dt);
    L.crouch += (duck - L.crouch) * damp(8, dt);
    const gaze = tv.copy(this.gaze);
    if (m.foe && on) {
      gaze.copy(m.foe.pos).setY(m.foe.pos.y + 1.05);
      this.headOf(a, tw).y -= 0.12;
      L.pitch += (clamp(Math.atan2(gaze.y - tw.y, Math.hypot(gaze.x - tw.x, gaze.z - tw.z)), -0.9, 0.9) - L.pitch) * damp(10, dt);
      gaze.sub(a.pos);
    } else {
      L.pitch *= Math.exp(-dt * 6);
      if (this.won) gaze.copy(this.feet).sub(a.pos);
    }
    if (!m.goal || m.token || (m.sees && m.pace < 3)) this.turn(a, gaze, on ? 8 : 3, dt);
    // Out of the android's way, before anybody apologises.
    const ax = a.pos.x - this.feet.x, az = a.pos.z - this.feet.z, l = Math.hypot(ax, az);
    if (l < 0.9 && l > 1e-3) { const k = (0.9 - l) * 22 * dt; a.vel.x += (ax / l) * k; a.vel.z += (az / l) * k; }
    this.walk(a, m, dt);
    const drawn = on || (!this.won && !this.lost && this.standing > 0);
    L.drawn = clamp(L.drawn + (drawn ? dt / 0.4 : -dt / 0.6), 0, 1);
    m.reload = m.reload > 0 ? m.reload + dt / (arm.reload * 1.2) : 0;
    if (m.reload >= 1) { m.reload = 0; m.mag = arm.mag; }
    L.reload = m.reload;
  }

  /** Picks somebody to be cross with: in sight, near, busy with Claude, and not already spoken for. */
  private aimAt(a: Comrade, m: Mind) {
    let best = Infinity, who: Guard | null = null;
    if (this.even) {
      const near = this.guards.filter((g) => g.state !== 'down' && g.state !== 'surrender' && g.pos.distanceTo(a.pos) < Math.min(50, SMALL_ARM[a.arm].range)).map((g) => ({ g, c: g.pos.distanceTo(a.pos) + this.pals.reduce((n, o) => n + (o !== m && o.foe === g ? 3 : 0), 0) - (m.foe === g ? 3 : 0) - (m.grudge === g ? 2 : 0) })).sort((x, y) => x.c - y.c);
      for (let i = 0; i < near.length && i < 3 && !who; i++) if (this.spies(a, near[i]!.g)) who = near[i]!.g;
    } else (this.beasts.length ? [...this.guards, ...this.beasts] : this.guards).forEach((g, i) => {
      if (g.state === 'down' || g.state === 'surrender') return;
      const d = g.pos.distanceTo(a.pos);
      if (d > Math.min(45, SMALL_ARM[a.arm].range) || !this.spies(a, g)) return;
      const c = d + this.pals.reduce((n, o) => n + (o !== m && o.foe === g ? 3 : 0), 0) - (m.foe === g ? 3 : 0) - (m.grudge === g ? 2 : 0) - (this.minds[i]?.token ? 1.5 : 0);
      if (c < best) { best = c; who = g; }
    });
    m.sees = !!who;
    if (who) {
      if (who !== m.foe) m.ready = Math.max(m.ready, lerp(0.7, 0.25, a.skill));
      m.foe = who;
      m.lost = 0;
      return;
    }
    m.lost += 0.18;
    const g = m.foe;
    if (g && (g.state === 'down' || g.state === 'surrender' || m.lost > 4)) m.foe = null;
    m.token = false;
  }

  /** Near Claude, a little behind, and out of the line of fire. */
  private escort(a: Comrade, m: Mind, far: number) {
    if (m.t > 0) return;
    m.t = 0.5;
    if (a.post) { if (far < 1.6) { m.goal = null; m.path = []; } else if (!m.goal || m.notice-- <= 0) { m.notice = 5; this.walkTo(a, m, a.post, far > 9 ? 4.7 : 2.4); } return; }
    const ahead = far < 4 ? tv.copy(a.pos).sub(this.feet).setY(0).normalize().dot(this.gaze) : -1, ok = far < 3.6 && far > 1.1 && ahead < 0.5;
    if (ok && (m.goal || this.pvel.length() < 1)) { if (far < 2.8 && m.goal) { m.goal = null; m.path = []; } return; }
    const me = this.allies.indexOf(a);
    let best = Infinity, to: V3 | null = null;
    for (let i = 0; i < 10; i++) {
      const t = (i / 10) * TAU, k = i % 2 ? 1.6 : 2.4, p = V().set(this.feet.x + Math.sin(t) * k, this.feet.y, this.feet.z + Math.cos(t) * k), front = (Math.sin(t) * this.gaze.x + Math.cos(t) * this.gaze.z);
      const c = a.pos.distanceTo(p) * 0.6 + Math.max(0, front + 0.2) * 5 + this.allies.reduce((n, o, j) => n + (j !== me && o.pos.distanceTo(p) < 1.1 ? 4 : 0), 0);
      if (c >= best || !this.clearWalk(this.feet, p)) continue;
      best = c;
      to = p;
    }
    this.walkTo(a, m, to ?? V().copy(this.feet), far > 10 ? 6.4 : far > 4 || this.pvel.length() > 3 ? 4.8 : 2.4);
    // No way through on foot. If nobody is looking, they were always here.
    if (m.goal || far < 6) { m.notice = 0; return; }
    if ((m.notice += 0.5) < 3) return;
    for (const n of this.arena.nodes) {
      const d = n.pos.distanceTo(this.feet);
      if (d < 2 || d > 9 || tv.copy(n.pos).sub(this.feet).setY(0).normalize().dot(this.gaze) > -0.1 && this.arena.sight(this.eye, tv.copy(n.pos).setY(n.pos.y + 1.2))) continue;
      a.pos.copy(n.pos);
      m.notice = 0;
      return;
    }
  }

  /** Somebody is in sight: behind something if there is anything, else sideways. */
  private settle(a: Comrade, m: Mind) {
    const r = this.luck, spot = r.chance(0.8) ? this.findCover(a, m, a.post ? 11 : 6, false, r, a.post ? Infinity : LEASH * 0.85) : null;
    m.peeks = 0;
    m.up = false;
    if (spot) {
      a.state = m.plan = 'cover';
      m.spot = spot;
      m.t = r.range(0.2, 0.7);
      this.walkTo(a, m, spot.pos, RUN);
      this.quip(a, 'cover', 0.25);
      return;
    }
    a.state = 'fight';
    m.plan = 'stand';
    m.t = r.range(1.4, 2.6);
    this.sidestep(a, m);
  }
  private sidestep(a: Comrade, m: Mind) {
    if (!m.foe) return;
    const to = V().copy(a.pos).sub(m.foe.pos).setY(0).normalize(), d = a.pos.distanceTo(m.foe.pos), k = this.luck.chance(0.5) ? 1 : -1;
    for (const s of [k, -k]) {
      const p = V().set(-to.z * s, 0, to.x * s).multiplyScalar(this.luck.range(0.9, 1.8)).add(a.pos).addScaledVector(to, d < 4 ? 1.2 : 0);
      if ((!a.post && p.distanceTo(this.feet) > LEASH) || p.distanceTo(this.feet) < 0.9 || !this.clearWalk(a.pos, p)) continue;
      this.step(a, m, p);
      return;
    }
  }

  private volley(a: Comrade, m: Mind, arm: SmallArm, hasty = false) {
    const r = this.luck, foe = m.foe;
    if (!m.sees || !foe || m.reload > 0 || a.look.drawn < 1) { m.token = false; return; }
    if (m.mag <= 0) { m.token = false; m.reload = 1e-4; return; }
    if (!m.token) {
      if (m.gap > 0 || foe.pos.distanceTo(a.pos) > arm.range * 1.1) return;
      m.token = true;
      m.burst = arm.auto ? r.int(3, 5) : arm.rate < 2 ? 1 : r.int(2, 3);
      m.ready = Math.max(m.ready, lerp(0.5, 0.2, a.skill));
      return;
    }
    if (m.ready > 0 || a.look.aim < (hasty ? 0.5 : 0.85) || tv.copy(foe.pos).sub(a.pos).setY(0).normalize().dot(a.face) < 0.94) return;
    const from = this.barrel(a, V());
    if (!this.arena.sight(this.headOf(a, tw), from)) this.headOf(a, from);
    const speed = arm.look === 'slug' ? 70 : 46, d = from.distanceTo(foe.pos);
    const dir = V().copy(foe.pos).setY(foe.pos.y + (foe.look.crouch > 0.5 ? 0.75 : 1.1)).addScaledVector(foe.vel, (d / speed) * a.skill).sub(from).normalize();
    // Not through Claude, nor through each other. A shot like that would go straight past, but nobody needs to see it.
    const inWay = (p: V3) => { const t = cross(from, dir, p, 1.75, 0.42); return t !== null && t < d; };
    if (inWay(this.feet) || this.allies.some((o) => o !== a && o.state !== 'down' && inWay(o.pos))) {
      m.token = false;
      m.gap = 0.3;
      if (!m.goal && m.plan === 'stand') this.sidestep(a, m);
      return;
    }
    const side = perp(dir, V()), up = V().copy(side).cross(dir), off = lerp(0.055, 0.012, a.skill) * (hasty ? 1.8 : 1);
    dir.addScaledVector(side, r.gauss() * off).addScaledVector(up, r.gauss() * off * 0.7).normalize();
    const hurt = arm.damage * lerp(0.18, 0.5, a.skill);
    if (arm.look === 'arc') {
      const wall = this.arena.ray(from, dir, arm.range), hit = this.trace(from, dir, wall?.d ?? arm.range, true), end = V().copy(from).addScaledVector(dir, hit?.d ?? wall?.d ?? arm.range);
      this.view?.arc(from, end, !!hit || !!wall);
      if (hit) this.score(a, hit.g, hurt, dir, hit.head);
      else if (this.beasts.length) { const q = this.quarry?.line(from, dir, wall?.d ?? arm.range); q?.t.blow({ damage: hurt, dir: dir.clone(), at: V().copy(from).addScaledVector(dir, q.d), punch: arm.punch, how: 'shot', arm, head: q.head }); }
    } else for (let i = 0; i < arm.pellets; i++) {
      const w = arm.pellets > 1 ? Math.sqrt(r.next()) * arm.spread : 0, t = r.next() * TAU;
      this.bolts.push({ arm: arm.id, look: arm.look, pos: from.clone(), was: from.clone(), dir: V().copy(dir).addScaledVector(side, Math.cos(t) * w).addScaledVector(up, Math.sin(t) * w).normalize(), speed: arm.way === 'shell' ? 48 : speed, left: arm.range, damage: hurt, by: null, warned: true, pal: a });
    }
    a.look.kick = Math.min(1, 0.5 + arm.kick * 0.5);
    this.onShot(arm.id, from, false);
    this.view?.flash(arm.id, from, dir, false);
    if (arm.look === 'slug') this.view?.casing(arm.id, from, side);
    m.mag--;
    m.ready = arm.auto ? 1.15 / arm.rate : 1 / Math.min(arm.rate, 2.6);
    if (--m.burst > 0 && m.mag > 0) return;
    m.token = false;
    m.gap = r.range(0.9, 1.8) * lerp(1.7, 0.8, a.skill);
    if (!m.goal && m.plan === 'stand' && r.chance(0.5)) this.sidestep(a, m);
    this.quip(a, 'fight', 0.12);
  }

  // ---- shots in flight

  private fly(dt: number) {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      // Whatever the last one hit may have ended everything.
      if (!b) return;
      const step = Math.min(b.speed * dt, b.left);
      b.was.copy(b.pos);
      const wall = this.arena.ray(b.pos, b.dir, step);
      let d = wall?.d ?? step, gone = false;
      if (b.by) {
        const t = this.lost || this.aloof ? null : cross(b.pos, b.dir, this.feet, 1.72, 0.3);
        if (this.allies.length && !this.lost) {
          let near: Comrade | null = null, nd = Math.min(d, t ?? Infinity);
          for (const a of this.allies) { const ta = a.state === 'down' ? null : cross(b.pos, b.dir, a.pos, this.height(a), 0.3); if (ta !== null && ta <= nd) { nd = ta; near = a; } }
          if (near) {
            b.pos.addScaledVector(b.dir, nd);
            const had = near.hull;
            this.bruise(near, b.damage, b.dir, b.by);
            this.view?.thud(b.pos, b.dir, b.arm, near, had - near.hull);
            this.bolts.splice(i, 1);
            continue;
          }
        }
        if (t !== null && t <= d) {
          d = t;
          gone = true;
          b.pos.addScaledVector(b.dir, d);
          this.view?.thud(b.pos, b.dir, b.arm);
          this.hurt(b.damage, b.by.pos);
          if (this.lost) return;
          this.bolts.splice(i, 1);
          continue;
        }
        if (!b.warned) {
          const to = tv.copy(this.eye).sub(b.pos), l = to.dot(b.dir);
          if (l > 0 && l < step && to.addScaledVector(b.dir, -l).length() < 1.3) { b.warned = true; this.onWhizz(tw.copy(b.pos).addScaledVector(b.dir, l)); }
        }
      } else if (b.turned) {
        const hit = this.trace(b.pos, b.dir, d);
        if (hit) { d = hit.d; gone = true; this.target(hit.g).blow({ damage: b.damage * 2.5, dir: b.dir.clone(), at: V().copy(b.pos).addScaledVector(b.dir, d), punch: 5, how: 'shot', arm: SMALL_ARM[b.arm], head: hit.head }); if (this.won) return; }
      } else {
        const hit = this.trace(b.pos, b.dir, d, !!b.pal), other = b.pal && !this.beasts.length ? null : this.quarry?.line(b.pos, b.dir, hit?.d ?? d);
        if (other) { d = other.d; gone = true; if (b.pal && b.arm !== 'breacher') other.t.blow({ damage: b.damage, dir: b.dir.clone(), at: V().copy(b.pos).addScaledVector(b.dir, d), punch: SMALL_ARM[b.arm].punch, how: 'shot', arm: SMALL_ARM[b.arm], head: other.head }); } else
        if (hit) {
          d = hit.d;
          gone = true;
          if (b.pal && b.arm !== 'breacher') {
            b.pos.addScaledVector(b.dir, d);
            const had = hit.g.hull, who = hit.g;
            this.last = { at: b.pos.clone(), dv: V().copy(b.dir).multiplyScalar(SMALL_ARM[b.arm].punch), wide: 0.3 };
            this.score(b.pal, hit.g, b.damage, b.dir, hit.head);
            this.last = null;
            this.view?.thud(b.pos, b.dir, b.arm, who, had - who.hull);
            if (this.won) return;
            this.bolts.splice(this.bolts.indexOf(b), 1);
            continue;
          }
        }
      }
      b.pos.addScaledVector(b.dir, d);
      b.left -= step;
      if (!gone && !wall && b.left > 1e-3) continue;
      if (b.arm === 'breacher') this.burst(b, wall?.normal ?? tw.copy(b.dir).negate().clone());
      else if (wall) this.view?.spark(b.pos, wall.normal, b.arm);
      this.bolts.splice(this.bolts.indexOf(b), 1);
      if (this.won) return;
    }
  }
  private burst(b: Bolt, normal: V3) {
    const at = V().copy(b.pos).addScaledVector(normal, 0.12), a = SMALL_ARM[b.arm];
    this.view?.blast(at, normal);
    this.onBlast(at);
    let struck: Guard | null = null, killed = false, kind: HitKind = 'body';
    for (const g of this.guards) {
      if (g.state === 'down' || (b.pal && g.state === 'surrender')) continue;
      const mid = V().copy(g.pos).setY(g.pos.y + this.height(g) * 0.55), d = mid.distanceTo(at);
      if (d > BREACH_BLAST || (d > 0.8 && !this.arena.sight(at, mid))) continue;
      const had = g.hull, k = 1 - (d / BREACH_BLAST) * 0.7;
      this.last = { at: at.clone(), dv: V().copy(mid).sub(at).normalize().addScaledVector(UP, 0.5).normalize().multiplyScalar(a.punch * k), wide: 1.3, how: 'blast' };
      const got = this.strike(g, (b.pal ? b.damage : a.damage) * Math.pow(1 - (d / BREACH_BLAST) * 0.8, 0.8), a, mid.sub(at).normalize(), false, b.pal);
      if (got && had > g.hull) this.view?.thud(V().copy(g.pos).setY(g.pos.y + 1.1), mid, a.id, g, had - g.hull);
      this.last = null;
      if (!got) continue;
      struck = g;
      kind = got;
      killed ||= (g.state as GuardState) === 'down';
    }
    for (const [g, rag] of this.rags) if (g.state === 'down' && !g.woe?.shards && rag.at(Rag.pelvis, tP).distanceTo(at) < BREACH_BLAST * 1.3) { rag.blast(at, BREACH_BLAST * 1.5, a.punch); if (g !== struck) this.maim(g, at, UP, a.damage * Math.max(0, 1 - tP.distanceTo(at) / (BREACH_BLAST * 1.1)), 'blast', false); }
    // Friends are careful where they put these. Nobody asks how.
    if (b.pal && !this.beasts.length) return;
    const near: Target[] = [];
    this.quarry?.near(at, BREACH_BLAST, near); this.quarry?.noise?.(at, 60);
    for (const t of near) { const to = V().copy(t.mid).sub(at), k = Math.max(0, 1 - (Math.max(0, to.length() - t.r * 0.5) / BREACH_BLAST) * 0.8); if (k > 0) t.blow({ damage: (b.pal ? b.damage : a.damage) * k, dir: to.normalize().addScaledVector(UP, 0.5).normalize(), at: at.clone(), punch: a.punch * k, how: 'blast', arm: a }); }
    if (b.pal) return;
    if (struck) this.onHit(kind, killed, struck);
    const d = tv.copy(this.feet).setY(this.feet.y + 1).distanceTo(at);
    // Sharing one's own fireworks is a lesson, not an ending.
    if (d < BREACH_BLAST && this.arena.sight(at, this.eye)) this.hurt(Math.min(40 * (1 - d / BREACH_BLAST), Math.max(0, this.kit.hull + this.kit.shield - 1)), at);
    if (d < BREACH_BLAST) { const v = V().copy(this.feet).setY(this.feet.y + 1).sub(at).normalize().multiplyScalar(4 + 7 * (1 - d / BREACH_BLAST)); v.y = Math.max(v.y, 4); this.onFling(v, 0); }
    this.noise(at);
  }

  // ---- legs

  private turn(g: Body, to: V3, rate: number, dt: number) {
    to.y = 0;
    if (to.lengthSq() < 1e-4) return;
    to.normalize();
    const off = Math.atan2(g.face.z * to.x - g.face.x * to.z, g.face.dot(to));
    g.face.applyAxisAngle(UP, clamp(off * damp(rate, dt), -9 * dt, 9 * dt)).setY(0).normalize();
  }
  /** Room to walk straight from one place to another. */
  private clearWalk(a: V3, b: V3): boolean {
    if (Math.abs(a.y - b.y) > 0.7) return false;
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    if (d < 0.05) return true;
    const sx = (-(b.z - a.z) / d) * 0.3, sz = ((b.x - a.x) / d) * 0.3, p = tP, q = tQ;
    for (const s of [1, -1]) if (!this.arena.sight(p.set(a.x + sx * s, a.y + 0.45, a.z + sz * s), q.set(b.x + sx * s, b.y + 0.45, b.z + sz * s))) return false;
    for (let t = 0.6; t < d; t += 0.6) if (this.arena.floor(a.x + ((b.x - a.x) * t) / d, a.y + 0.4, a.z + ((b.z - a.z) * t) / d) === null) return false;
    p.copy(b);
    this.arena.collide(p, 0.3);
    return p.distanceToSquared(b) < 0.09 && this.arena.floor(b.x, b.y + 0.4, b.z) !== null;
  }
  private nearestNode(p: V3): number {
    const list = this.arena.nodes.map((n, i) => ({ i, d: n.pos.distanceToSquared(p) + (Math.abs(n.pos.y - p.y) > 1 ? 1e4 : 0) })).sort((a, b) => a.d - b.d).slice(0, 8);
    return (list.find((o) => this.clearWalk(p, this.arena.nodes[o.i]!.pos)) ?? list[0])?.i ?? -1;
  }
  private walkTo(g: Body, m: Mind, to: V3, pace: number) {
    m.pace = pace;
    m.stuck = 0;
    m.markT = 0;
    m.mark.copy(g.pos);
    m.path = [];
    m.goal = null;
    if (g.pos.distanceTo(to) < 0.3) return;
    if (this.clearWalk(g.pos, to)) { m.goal = V().copy(to); return; }
    const way = this.route(this.nearestNode(g.pos), this.nearestNode(to));
    // Open country has no nodes, and a slope is no reason to stand still: straight there, feeling round whatever is in the way.
    if (!way) { if (!this.arena.nodes.length) m.goal = V().copy(to); return; }
    m.path = way.map((i) => this.arena.nodes[i]!.pos);
    if (this.clearWalk(m.path[m.path.length - 1]!, to)) m.path.push(V().copy(to));
    m.goal = m.path.shift() ?? null;
  }
  /** Fewest metres from node to node. */
  private route(a: number, b: number): number[] | null {
    const N = this.arena.nodes;
    if (a < 0 || b < 0) return null;
    const cost = new Map<number, number>([[a, 0]]), via = new Map<number, number>(), open = new Set([a]), done = new Set<number>();
    while (open.size) {
      let c = -1, best = Infinity;
      for (const i of open) { const f = cost.get(i)! + N[i]!.pos.distanceTo(N[b]!.pos); if (f < best) { best = f; c = i; } }
      if (c === b) { const out = [b]; while (via.has(out[0]!)) out.unshift(via.get(out[0]!)!); return out; }
      open.delete(c);
      done.add(c);
      for (const n of N[c]!.to) {
        if (done.has(n)) continue;
        const k = cost.get(c)! + N[c]!.pos.distanceTo(N[n]!.pos);
        if (k >= (cost.get(n) ?? Infinity)) continue;
        cost.set(n, k);
        via.set(n, c);
        open.add(n);
      }
    }
    return null;
  }
  /** A shuffle to somewhere within arm's reach. */
  private step(g: Body, m: Mind, to: V3) { m.goal = V().copy(to); m.path = []; m.pace = 2.2; m.stuck = 0; m.mark.copy(g.pos); m.markT = 0; m.repath = 0.6; }

  private walk(g: Body, m: Mind, dt: number) {
    m.repath -= dt;
    if (!m.goal) {
      // Looking about, when there is nowhere to go.
      if (g.state === 'calm' && m.strafe > 0) { m.strafe -= dt; this.turn(g, tv.copy(m.mark).sub(g.pos), 2.5, dt); }
      g.vel.multiplyScalar(Math.exp(-dt * 9));
      this.slide(g, dt);
      return;
    }
    // Cut corners: whichever later point can be walked to straight away.
    if (m.path.length && m.repath <= 0) { m.repath = 0.25; const n = m.path[Math.min(1, m.path.length - 1)]!; if (this.clearWalk(g.pos, n)) { m.goal = n; m.path.splice(0, Math.min(2, m.path.length)); } }
    const to = tv.copy(m.goal).sub(g.pos).setY(0), d = to.length(), last = !m.path.length;
    if (d < (last ? 0.14 : 0.45)) {
      m.goal = m.path.shift() ?? null;
      if (!m.goal && last) g.vel.multiplyScalar(0.4);
      return;
    }
    to.divideScalar(d);
    const pace = m.pace * (g.rank === 'heavy' ? 0.8 : 1) * (last ? clamp(d * 3 + 0.3, 0.4, 1) : 1) * (1 - 0.6 * g.look.flinch);
    g.vel.lerp(to.clone().multiplyScalar(pace), damp(9, dt));
    // Round each other, keeping to the right.
    for (const o of this.allies.length ? [...this.guards, ...this.allies] : this.guards) {
      if (o === g || o.state === 'down') continue;
      const ax = g.pos.x - o.pos.x, az = g.pos.z - o.pos.z, l = Math.hypot(ax, az);
      if (l > 0.95 || l < 1e-4 || Math.abs(g.pos.y - o.pos.y) > 1) continue;
      const k = (0.95 - l) * 9;
      g.vel.x += ((ax / l) * k - to.z * k * 0.7) * dt * 8;
      g.vel.z += ((az / l) * k + to.x * k * 0.7) * dt * 8;
    }
    if (m.pace > 3 && !m.token || g.state === 'calm' || (!m.sees && this.time - this.knownAt > 2)) this.turn(g, tw.copy(g.vel), 9, dt);
    this.slide(g, dt);
    m.markT += dt;
    if (m.markT < 0.7) return;
    m.markT = 0;
    if (g.pos.distanceTo(m.mark) < Math.min(0.22, pace * 0.12)) {
      m.stuck++;
      const end = m.path[m.path.length - 1] ?? m.goal;
      if (m.stuck === 1) { const s = m.stuck; this.walkTo(g, m, V().copy(end), m.pace); m.stuck = s; }
      else { m.goal = null; m.path = []; m.spot = null; if (this.alarmed && g.state !== 'surrender') { m.plan = 'stand'; g.state = 'fight'; m.t = 1.5; } }
    }
    m.mark.copy(g.pos);
  }
  /** Carries a body along with whatever speed it has, minding walls, edges and Claude. */
  private slide(g: Body, dt: number) {
    if (g.state === 'down' || (g.state === 'surrender' && !(('rank' in g) && this.minds[(g as Guard).id]?.goal))) g.vel.multiplyScalar(Math.exp(-dt * 6));
    if (g.vel.lengthSq() < 1e-6) return;
    const p = tP.copy(g.pos).addScaledVector(g.vel, dt), ax = p.x - this.feet.x, az = p.z - this.feet.z, l = Math.hypot(ax, az);
    if (l < 0.65 && l > 1e-4 && g.state !== 'down' && Math.abs(p.y - this.feet.y) < 1) { p.x = this.feet.x + (ax / l) * 0.65; p.z = this.feet.z + (az / l) * 0.65; }
    this.arena.collide(p, 0.33);
    const f = this.arena.floor(p.x, g.pos.y + 0.4, p.z);
    if (f === null || Math.abs(f - g.pos.y) > 0.8) { g.vel.multiplyScalar(0.2); return; }
    p.y = g.pos.y + (f - g.pos.y) * damp(18, dt);
    g.pos.copy(p);
  }
}

const mindOf = (r: Rng, at: V3, arm: ArmId): Mind => ({
  plan: 'idle', t: r.range(2, 9), sees: false, notice: 0, eyeT: r.next() * 0.2, lost: 0, path: [], goal: null, pace: RUN, stuck: 0, mark: at.clone(), markT: 0, repath: 0,
  spot: null, peek: V(), up: false, peeks: 0, burst: 0, gap: 0, ready: 0, wild: 2, mag: SMALL_ARM[arm].mag, reload: 0, token: false, calmed: 0, spoke: -9, strafe: 0, home: at.clone(), flee: 0, fright: 0, foe: null, grudge: null,
});
const fresh = (): Woe => ({ burn: 0, chill: 0, ice: 0, float: 0, floor: 0, rise: 0, shards: false });
const taken = (minds: readonly Mind[], m: Mind, p: V3) => minds.some((o) => o !== m && o.spot && o.spot.pos.distanceToSquared(p) < 0.8);
const UP = new THREE.Vector3(0, 1, 0);
const joints = new Float64Array(RAG * 3);
const tv = V(), tw = V(), tx = V(), tE = V(), tP = V(), tQ = V(), qa = new THREE.Quaternion();
/** Something square to a direction, level if possible: its right. */
const perp = (dir: V3, out: V3) => { out.copy(dir).cross(UP); return out.lengthSq() < 1e-6 ? out.set(1, 0, 0) : out.normalize(); };
/** Where a line enters an upright capsule standing on `foot`, or null. */
function cross(from: V3, dir: V3, foot: V3, h: number, r: number): number | null {
  const ox = from.x - foot.x, oz = from.z - foot.z, a = dir.x * dir.x + dir.z * dir.z;
  if (a > 1e-8) {
    const b = ox * dir.x + oz * dir.z, c = ox * ox + oz * oz - r * r, disc = b * b - a * c;
    if (disc < 0) return null;
    const t = Math.max(0, (-b - Math.sqrt(disc)) / a), t1 = (-b + Math.sqrt(disc)) / a;
    if (t1 < 0) return null;
    const y = from.y + dir.y * t - foot.y;
    if (y >= 0 && y <= h) return t;
  }
  // Over the top or in at the feet: only the ends are left.
  for (const y of [h - r, r]) {
    const oy = from.y - foot.y - y, b = ox * dir.x + oy * dir.y + oz * dir.z, c = ox * ox + oy * oy + oz * oz - r * r, disc = b * b - c;
    if (disc >= 0 && -b + Math.sqrt(disc) >= 0) return Math.max(0, -b - Math.sqrt(disc));
  }
  return null;
}
