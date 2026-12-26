import * as THREE from 'three';
import { TAU, clamp, damp, lerp, saturate, smoothstep } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { properName } from '../universe/names';
import { BREACH_BLAST, FRAME, GUARDS, SMALL_ARM, SMALL_ARMS, type ArmId, type GuardKind, type GuardRank, type SmallArm } from '../universe/smallarms';
import type { Footing } from './footing';

/**
 * Fights on foot: Claude's weapon, and the people who would rather Claude left. Rules only, in the arena's own axes
 * (metres, +Y up). Whatever is drawn is drawn by a `FightView`, and there need not be one.
 */

type V3 = THREE.Vector3;
export interface CoverSpot { pos: V3; /** Has to be crouched behind. */ low: boolean; /** From the spot towards what shields it. */ away: V3 }
export interface GuardSpawn { pos: V3; face: V3; room: string | number; rank: GuardRank }
export interface Arena {
  floor(x: number, y: number, z: number): number | null;
  collide(p: V3, r: number): void;
  sight(a: V3, b: V3): boolean;
  ray(from: V3, dir: V3, max: number): { d: number; normal: V3 } | null;
  nodes: { pos: V3; to: number[] }[];
  cover: CoverSpot[];
  spawns: GuardSpawn[];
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

/** Any footing at all as an open arena, in level axes of its own round a point. Works on planets that turn. */
export class GroundArena implements Arena, Frame {
  readonly nodes = [];
  readonly cover = [];
  readonly spawns = [];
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
    if (this.on.body) this.q0.setFromUnitVectors(this.a.set(0, 1, 0), this.on.up(this.p0, this.b));
    else this.p0.set(0, 0, 0);
    this.place();
  }
  /** Call once a frame, before anything asks. True if the axes had to move because the player has wandered off. */
  follow(feetWorld: V3): boolean {
    this.place();
    if (!this.on.body || this.pos.distanceToSquared(feetWorld) < 250 * 250) return false;
    this.rebase(feetWorld);
    return true;
  }
  private place() {
    this.pos.copy(this.p0).applyQuaternion(this.on.quat).add(this.on.pos);
    this.quat.copy(this.on.quat).multiply(this.q0);
  }
  /** Into the footing's axes. */
  private out(x: number, y: number, z: number) { return this.a.set(x, y, z).applyQuaternion(this.q0).add(this.p0); }
  floor(x: number, y: number, z: number): number | null {
    const p = this.out(x, y, z), f = this.on.floor(p);
    return f === -Infinity ? null : y + Math.max(f, this.on.sea) - this.on.height(p);
  }
  collide(p: V3, r: number) {
    this.on.collide(this.b.copy(this.out(p.x, p.y, p.z)), r);
    p.copy(this.b).sub(this.p0).applyQuaternion(qa.copy(this.q0).invert());
  }
  sight(a: V3, b: V3) { return this.open.sight(a, b); }
  ray(from: V3, dir: V3, max: number) {
    const hit = this.open.ray(from, dir, max);
    // Houses and bulkheads: only as fine as the footing knows them.
    for (let t = 0.5, end = Math.min(hit?.d ?? max, 80); t < end; t += 0.35 + t * 0.02) {
      if (!this.on.blocked(this.out(from.x + dir.x * t, from.y + dir.y * t, from.z + dir.z * t))) continue;
      return { d: Math.max(0.1, t - 0.2), normal: new THREE.Vector3(-dir.x, 0, -dir.z).normalize() };
    }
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
  /** Seconds since anything hurt. */
  quiet = 99;
  has(id: ArmId) { return this.owned.includes(id); }
  rounds(id = this.current) { return id ? (this.mags[id] ?? SMALL_ARM[id].mag) : 0; }
  give(id: ArmId) {
    if (!this.has(id)) this.owned.push(id);
    this.owned.sort((a, b) => SMALL_ARMS.indexOf(SMALL_ARM[a]) - SMALL_ARMS.indexOf(SMALL_ARM[b]));
    this.mags[id] = SMALL_ARM[id].mag;
  }
  heal() { this.hull = FRAME.hull; this.shield = FRAME.shield; this.quiet = 99; }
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
}
export interface Bolt { arm: ArmId; look: SmallArm['look']; pos: V3; was: V3; dir: V3; speed: number; left: number; damage: number; by: Guard | null; warned: boolean }
export interface Drop { arm: ArmId; pos: V3; yaw: number; /** Seconds since it left somebody's hand, and where that was. */ age: number; from: V3; taken: boolean }

/** Draws it all. Every point is in arena axes. */
export interface FightView {
  flash(arm: ArmId, pos: V3, dir: V3, mine: boolean): void;
  /** Something that arrives at once. */
  streak(arm: ArmId, from: V3, to: V3, mine: boolean): void;
  arc(from: V3, to: V3, hit: boolean): void;
  spark(pos: V3, normal: V3, arm: ArmId): void;
  thud(pos: V3, dir: V3, arm: ArmId): void;
  ripple(who: Guard | null, dir: V3, broke: boolean): void;
  blast(pos: V3, normal: V3): void;
  casing(arm: ArmId, pos: V3, dir: V3): void;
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
export interface FightOptions {
  /** 0.5 gentle to 2 unreasonable. */
  difficulty?: number; seed?: number; kit?: Kit; view?: FightView | null; frame?: Frame;
  /** Who, instead of the arena's own spawns. An empty list for a place with nobody in it. */
  guards?: readonly GuardSpawn[];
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
  mercy: ['I have surrendered! It is binding!', 'Hands! Up! These are them!', 'Is this about the crates? Take the crates!'],
  captain: ['Enough! Weapons down, everybody. The ship is yours. Be nice to her.', 'Stand down! I am not dying for a cargo of soup.'],
  win: ['Is it... off? Did we switch it off?', 'We won? Write that down. Somebody write that down.'],
  off: ['Oh. All right, then. As you were.', 'So we are not fighting? Lovely.'],
} as const;
type Cue = keyof typeof LINES;

/** What a crew’s shots are worth beside the same gun in Claude’s hands, at even odds. The difficulty bends it. */
const SOFT = 1.12;
const TALL = 1.72, LOW = 1.02, THICK = 0.33;
const RUN = 4.3, STROLL = 1.25;

/** What a guard is up to, which nobody else needs to know. */
interface Mind {
  plan: 'idle' | 'startle' | 'hunt' | 'stand' | 'cover' | 'flank' | 'retreat';
  t: number; sees: boolean; notice: number; eyeT: number; lost: number;
  path: V3[]; goal: V3 | null; pace: number; stuck: number; mark: V3; markT: number; repath: number;
  spot: CoverSpot | null; peek: V3; up: boolean; peeks: number;
  burst: number; gap: number; ready: number; wild: number; mag: number; reload: number; token: boolean;
  calmed: number; spoke: number; strafe: number; home: V3; flee: number;
}

export class Firefight {
  readonly guards: Guard[] = [];
  readonly drops: Drop[] = [];
  readonly bolts: Bolt[] = [];
  readonly kit: Kit;
  readonly difficulty: number;
  frame: Frame;
  /** Everybody knows. */
  alarmed = false;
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
  onLine: (guard: Guard, text: string) => void = () => {};

  private minds: Mind[] = [];
  private rng: Rng;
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
  private view: FightView | null;
  private placed = false;

  constructor(readonly arena: Arena, o: FightOptions = {}) {
    this.kit = o.kit ?? new Kit();
    this.difficulty = clamp(o.difficulty ?? 1, 0.5, 2);
    this.rng = new Rng(o.seed ?? 1);
    this.view = o.view ?? null;
    this.frame = o.frame ?? { pos: V(), quat: new THREE.Quaternion() };
    (o.guards ?? arena.spawns).forEach((s, i) => this.enlist(s, i, o.seed ?? 1));
  }

  private enlist(s: GuardSpawn, i: number, seed: number) {
    const kind = GUARDS[s.rank], own = hash32(seed, i, 41), r = new Rng(own), k = lerp(0.8, 1.35, (this.difficulty - 0.5) / 1.5);
    const face = V().copy(s.face).setY(0);
    if (face.lengthSq() < 1e-6) face.set(0, 0, 1);
    this.guards.push({
      id: i, rank: s.rank, kind, name: `${kind.name} ${properName(r)}`, seed: own, room: s.room, arm: kind.arm, pos: s.pos.clone(), vel: V(), face: face.normalize(),
      hull: kind.hull * k, hullMax: kind.hull * k, shield: kind.shield * k, shieldMax: kind.shield * k, state: 'calm', armed: true,
      look: { drawn: 0, aim: 0, pitch: 0, kick: 0, crouch: 0, flinch: 0, fx: 0, fz: 0, hands: 0, fall: 0, reload: 0 },
    });
    this.minds.push({
      plan: 'idle', t: r.range(2, 9), sees: false, notice: 0, eyeT: r.next() * 0.2, lost: 0, path: [], goal: null, pace: RUN, stuck: 0, mark: s.pos.clone(), markT: 0, repath: 0,
      spot: null, peek: V(), up: false, peeks: 0, burst: 0, gap: 0, ready: 0, wild: 2, mag: SMALL_ARM[kind.arm].mag, reload: 0, token: false, calmed: 0, spoke: -9, strafe: 0, home: s.pos.clone(), flee: 0,
    });
  }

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
    if (first) this.onAlarm();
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
    const g = this.guards.find((x) => x.state === 'calm');
    if (g) this.say(g, 'off', true);
  }
  /** Everybody gives up. */
  yieldAll() {
    for (const g of this.guards) if (g.state !== 'down' && g.state !== 'surrender') this.surrender(g, true);
    this.checkClear();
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
    this.swapT = 0.5;
  }
  /** Next or previous of what is owned. */
  cycle(step: number) {
    const o = this.kit.owned, i = this.kit.current ? o.indexOf(this.kit.current) : 0;
    if (o.length > 1) this.swap(o[(i + step + o.length) % o.length]!);
  }
  startReload() {
    const a = this.arm;
    if (!a || this.reload > 0 || this.kit.rounds() >= a.mag) return;
    this.reload = 1e-4;
    this.onReload(a.id);
  }

  hurt(damage: number, from: V3) {
    const k = this.kit;
    if (this.lost || this.grace > 0 || damage <= 0) return;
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
      } else {
        k.hull = 0;
        this.lost = true;
      }
    }
    this.onHurt(damage, dir);
    if (!this.lost) return;
    this.bolts.length = 0;
    this.minds.forEach((m) => this.release(m));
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
    this.eye.copy(inp.feet).setY(inp.feet.y + 1.55);
    if (dt > 1e-5) this.pvel.lerp(tv.copy(this.feet).sub(this.feetWas).divideScalar(dt).clampLength(0, 12), damp(10, dt));
    this.feetWas.copy(this.feet);
    this.hush -= dt;
    this.lull -= dt;
    this.grace -= dt;
    const k = this.kit;
    k.quiet += dt;
    if (!this.lost) {
      if (k.quiet > FRAME.rest) k.shield = Math.min(FRAME.shield, k.shield + FRAME.regain * dt);
      if (k.quiet > FRAME.rest * 1.5) k.hull = Math.min(FRAME.hull, k.hull + FRAME.mend * dt);
      this.shoot(dt, inp);
    }
    // In small enough steps that nobody walks through a wall on a slow frame.
    const n = Math.ceil(dt / 0.034);
    for (let i = 0; i < n; i++) this.think(dt / n);
    this.fly(dt);
    for (const d of this.drops) d.age += dt;
  }

  // ---- Claude's side

  private shoot(dt: number, inp: FightInput) {
    const a = this.arm;
    this.kick = Math.max(0, this.kick - dt * (3 + this.kick * 5));
    this.cool -= dt;
    this.swapT -= dt;
    this.bloom *= Math.exp(-dt * 5);
    if (inp.swap !== undefined) this.swap(inp.swap);
    if (!a) { this.ads = 0; this.marked = null; this.spread = 0; return; }
    if (inp.reload) this.startReload();
    if (this.reload > 0) {
      this.reload += dt / a.reload;
      if (this.reload >= 0.8) this.kit.mags[a.id] = a.mag;
      if (this.reload >= 1) this.reload = 0;
    }
    const steady = inp.aim && !inp.busy && this.reload === 0 && this.swapT < 0.2;
    this.ads = clamp(this.ads + ((steady ? 1 : 0) - this.ads) * damp(a.zoom < 30 ? 9 : 14, dt) + (steady ? 0.2 : -0.2) * dt, 0, 1);
    this.spread = (lerp(a.spread, a.aimed, smoothstep(0, 0.9, this.ads)) * (inp.sprint ? 1.7 : inp.moving ? 1.25 : 1)) + this.bloom;
    // Assistance: what the crosshair is as good as on.
    const from = V().copy(inp.eye), skip = Math.max(0, tw.copy(this.eye).sub(inp.eye).dot(inp.look));
    from.addScaledVector(inp.look, skip * 0.9);
    const mark = this.sense(from, inp.look, a);
    this.marked = mark?.g ?? null;
    if (inp.pressed) this.eager = 0.18;
    this.eager -= dt;
    if (inp.busy || this.swapT > 0) return;
    const wants = a.auto ? inp.trigger || this.eager > 0 : this.eager > 0;
    if (!wants) return;
    if (this.kit.rounds() <= 0) {
      if (this.reload === 0) { this.onDry(); this.startReload(); }
      return;
    }
    if (this.reload > 0 && this.reload < 0.8) return;
    // Up to a few rounds in one slow frame, so rate of fire does not depend on the machine.
    for (let i = 0; i < 3 && this.cool <= 0; i++) {
      this.eager = 0;
      this.reload = 0;
      this.discharge(a, from, inp.look, mark);
      this.cool = Math.max(this.cool, -0.05) + 1 / a.rate;
      if (!a.auto || this.kit.rounds() <= 0) break;
    }
  }

  /** The guard nearest the line of fire, and where on them it would land. Generous. */
  private sense(from: V3, look: V3, a: SmallArm): { g: Guard; at: V3 } | null {
    let best: { g: Guard; at: V3 } | null = null, bs = 1;
    const cone = (a.look === 'arc' ? 0.12 : lerp(0.042, 0.026, this.ads)) * (a.zoom < 30 ? lerp(1, 0.35, this.ads) : 1);
    for (const g of this.guards) {
      if (g.state === 'down') continue;
      const h = this.height(g), dx = tw.copy(g.pos).sub(from), d = dx.dot(look);
      if (d < 0.2 || d > a.range * 1.3) continue;
      // Closest approach of the line to the upright through them.
      const y = clamp(from.y + look.y * d - g.pos.y, 0.35, h - 0.12), at = V().copy(g.pos).setY(g.pos.y + y);
      const off = tw.copy(at).sub(from), l = off.dot(look), miss = off.addScaledVector(look, -l).length(), s = miss / (THICK * 0.8 + Math.min(0.55, l * cone));
      if (s >= bs || !this.arena.sight(from, at)) continue;
      bs = s;
      best = { g, at };
    }
    return best;
  }

  private discharge(a: SmallArm, from: V3, look: V3, mark: { g: Guard; at: V3 } | null) {
    const kit = this.kit, r = this.rng, dir = V().copy(look);
    kit.mags[a.id] = kit.rounds() - 1;
    // Bend towards the mark, not all the way: aiming still matters.
    if (mark && mark.g.state !== 'surrender') dir.lerp(tw.copy(mark.at).sub(from).normalize(), a.look === 'arc' ? 1 : 0.72).normalize();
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
    if (a.look === 'slug' && a.id !== 'breacher' && !this.scoped) this.view?.casing(a.id, gun, side);
    if (a.id === 'breacher') {
      const end = this.arena.ray(from, dir, a.range)?.d ?? a.range, to = V().copy(from).addScaledVector(dir, end);
      const d = to.sub(gun).normalize();
      this.bolts.push({ arm: a.id, look: 'slug', pos: gun.clone(), was: gun.clone(), dir: d, speed: 48, left: a.range, damage: a.damage, by: null, warned: true });
    } else {
      let struck: Guard | null = null, killed = false, kind: HitKind = 'wall';
      const marks = new Map<Guard, number>();
      for (let i = 0; i < a.pellets; i++) {
        const w = Math.sqrt(r.next()) * this.spread, t = r.next() * TAU, d = V().copy(dir).addScaledVector(side, Math.cos(t) * w).addScaledVector(up, Math.sin(t) * w).normalize();
        const wall = this.arena.ray(from, d, a.range), reach = wall?.d ?? a.range, hit = this.trace(from, d, reach), end = V().copy(from).addScaledVector(d, hit?.d ?? reach);
        if (a.look === 'arc') this.view?.arc(gun, end, !!hit || !!wall);
        else this.view?.streak(a.id, gun, end, true);
        if (hit) {
          const far = 1 - 0.55 * smoothstep(a.range * 0.45, a.range, hit.d);
          marks.set(hit.g, (marks.get(hit.g) ?? 0) + a.damage * far * (hit.head ? 1.5 : 1));
          const wasDown = hit.g.state === 'down', got = this.strike(hit.g, a.damage * far * (hit.head ? 1.5 : 1), a, d, hit.head);
          struck = hit.g;
          killed ||= !wasDown && (hit.g.state as GuardState) === 'down';
          if (got) kind = kind === 'head' ? kind : got;
          this.view?.thud(end, d, a.id);
        } else if (wall) this.view?.spark(end, wall.normal, a.id);
      }
      if (struck && kind !== 'wall') this.onHit(kind, killed, struck);
    }
    this.bloom = Math.min(0.06, this.bloom + a.spread * (a.auto ? 0.16 : 0.5) * lerp(1, 0.4, this.ads));
    this.noise(from);
    if (kit.rounds() <= 0) this.cool += 0.12;
  }

  /** Everybody in earshot. */
  private noise(at: V3) {
    if (this.alarmed || this.lost) { if (this.alarmed && this.guards.some((g) => g.state !== 'calm' && g.pos.distanceTo(at) < 26)) { this.known.copy(this.feet); this.knownAt = this.time; } return; }
    const g = this.guards.find((x) => x.state === 'calm' && x.pos.distanceTo(at) < 34);
    if (g) { this.alarm(this.feet); this.say(g, 'alarm', true); }
  }

  private height(g: Guard) { return lerp(TALL, LOW, g.look.crouch) * (g.rank === 'heavy' ? 1.1 : 1); }
  /** First guard along a line: an upright capsule with a head on it. */
  private trace(from: V3, dir: V3, max: number): { g: Guard; d: number; head: boolean } | null {
    let best: { g: Guard; d: number; head: boolean } | null = null, bd = max;
    for (const g of this.guards) {
      if (g.state === 'down') continue;
      const h = this.height(g), t = cross(from, dir, g.pos, h, THICK);
      if (t === null || t > bd) continue;
      bd = t;
      best = { g, d: t, head: from.y + dir.y * t > g.pos.y + h - 0.3 };
    }
    return best;
  }

  /** Damage to a guard. Returns what it landed on, or null if it did not count. */
  private strike(g: Guard, damage: number, a: SmallArm, dir: V3, head: boolean): HitKind | null {
    const i = g.id, m = this.minds[i]!;
    if (g.state === 'down') return null;
    if (g.state === 'surrender') { this.say(g, 'mercy'); return null; }
    if (!this.alarmed) { this.alarm(this.feet); }
    m.calmed = this.time;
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
    g.look.flinch = Math.min(1, g.look.flinch + 0.25 + (damage / g.hullMax) * 1.4);
    g.look.fx = local.x;
    g.look.fz = local.z;
    m.ready = Math.max(m.ready, 0.18);
    g.vel.addScaledVector(dir, Math.min(2.4, damage * 0.03)).setY(0);
    if (g.hull <= 0) { this.fell(g, dir); return kind; }
    if (left > 0) this.say(g, 'hit');
    const share = g.hull / g.hullMax, alone = this.standing <= 1;
    if (left > 0 && share < g.kind.nerve && (g.rank !== 'captain' || alone || this.standing <= this.guards.length * 0.4) && this.rng.chance(alone ? 0.8 : 0.5)) {
      if (g.rank === 'captain') this.captainYields(g); else { this.surrender(g); this.checkClear(); }
    } else if (left > 0 && share < 0.5 && m.flee === 0 && this.rng.chance(0.5)) m.flee = 1;
    return kind;
  }
  private toOwn(g: Guard, dir: V3) {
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
    const m = this.minds[g.id]!;
    g.hull = 0;
    g.shield = 0;
    g.state = 'down';
    g.look.fz = this.toOwn(g, dir).z > 0 ? 1 : -1;
    this.release(m);
    m.goal = null;
    this.letGo(g);
    this.onDown(g);
    const friend = this.guards.filter((x) => x.state !== 'down' && x.state !== 'surrender' && x.pos.distanceTo(g.pos) < 16).sort((a, b) => a.pos.distanceTo(g.pos) - b.pos.distanceTo(g.pos))[0];
    if (friend) this.say(friend, 'friend');
    const captain = this.guards.find((x) => x.rank === 'captain' && x.state !== 'down' && x.state !== 'surrender'), out = 1 - this.standing / this.guards.length;
    if (captain && out >= 0.6 && this.rng.chance(0.55)) this.captainYields(captain);
    else if (this.standing === 1 && this.guards.length > 2) {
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
    this.minds[g.id]!.goal = null;
    this.letGo(g);
    if (!quietly) this.say(g, 'yield', true);
    this.onYield(g);
  }
  private checkClear() {
    if (this.won || !this.guards.length || this.standing > 0) return;
    this.won = true;
    this.bolts.length = 0;
    this.onClear();
  }

  private say(g: Guard, cue: Cue, must = false) {
    const m = this.minds[g.id]!;
    if (!must && (this.hush > 0 || this.time - m.spoke < 5 || !this.rng.chance(0.6))) return;
    this.hush = 2.2;
    m.spoke = this.time;
    this.onLine(g, this.rng.pick(LINES[cue]));
  }

  // ---- the other side

  private get seats() { return this.difficulty > 1.4 ? 3 : 2; }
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
        this.slide(g, dt);
        continue;
      }
      if (g.state === 'surrender') {
        L.aim *= Math.exp(-dt * 8);
        L.crouch += (0 - L.crouch) * damp(5, dt);
        this.turn(g, tv.copy(this.feet).sub(g.pos), 3, dt);
        this.slide(g, dt);
        continue;
      }
      if (g.shieldMax && g.shield < g.shieldMax && this.time - m.calmed > 6) g.shield = Math.min(g.shieldMax, g.shield + 9 * dt);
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
  }

  private headOf(g: Guard, out: V3, crouch = g.look.crouch) { return out.copy(g.pos).setY(g.pos.y + lerp(1.55, 0.88, crouch)); }

  private watch(g: Guard, m: Mind, dt: number) {
    m.eyeT -= dt;
    if (m.eyeT > 0) return;
    const step = 0.16 + this.rng.next() * 0.06;
    m.eyeT = step;
    const d = g.pos.distanceTo(this.feet), to = tv.copy(this.feet).sub(g.pos).setY(0).normalize(), front = to.dot(g.face);
    const range = this.alarmed ? 70 : 24, can = !this.lost && d < range && (this.alarmed || front > 0.35 || d < 2.2);
    // Head or chest will do.
    m.sees = can && (this.arena.sight(this.headOf(g, tw), this.eye) || this.arena.sight(tw, tx.copy(this.feet).setY(this.feet.y + 0.95)));
    if (this.alarmed) {
      if (m.sees) { this.known.copy(this.feet); this.knownAt = this.time; m.lost = 0; } else m.lost += step;
      return;
    }
    if (this.lost || this.time - m.calmed < 4 && m.calmed > 0) return;
    // Running about next to somebody's back is noticed too.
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
    m.t = this.rng.range(5, 14);
    const near = this.arena.nodes.filter((n) => n.pos.distanceTo(m.home) < 4 && Math.abs(n.pos.y - m.home.y) < 0.5);
    if (near.length && this.rng.chance(0.55)) this.walkTo(g, m, this.rng.pick(near).pos, STROLL);
    else { const a = this.rng.range(-1.4, 1.4); m.mark.copy(g.face).applyAxisAngle(UP, a).add(g.pos); m.strafe = 1.2; }
  }

  private act(g: Guard, m: Mind, dt: number, firing: number) {
    const L = g.look, d = g.pos.distanceTo(this.feet), arm = SMALL_ARM[g.arm];
    m.t -= dt;
    m.ready -= dt;
    m.gap -= dt;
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
          const seen = m.eyeT < 0.05 && this.arena.sight(this.eye, tv.copy(m.spot.pos).setY(m.spot.pos.y + 0.55));
          if (seen) m.lost = -1;
          if (seen && m.t < 1 || m.peeks > 3) { this.release(m); m.spot = null; this.choose(g, m, m.peeks > 3); }
          else if (m.t <= 0 && m.reload === 0) {
            if (this.time - this.knownAt > 7) { m.spot = null; this.choose(g, m); } else { m.up = true; m.t = 1.5; }
          }
        }
      } else if (!m.spot && !moving) this.choose(g, m);
      // Shooting on the run, badly, if nobody else is.
      if (moving && m.plan === 'cover' && firing === 0) this.engage(g, m, d, firing, true);
    }
    // Weapon up whenever there may be something to point it at.
    const point = m.sees || this.time - this.knownAt < 6 ? 1 : 0.0, busyLegs = m.goal && m.pace > 3 && !m.token;
    const want = m.reload > 0 || (duck && !m.up) || busyLegs || m.plan === 'startle' && m.t > 0.3 ? 0 : point;
    L.aim += (want - L.aim) * damp(want > L.aim ? 9 : 7, dt);
    L.crouch += (duck - L.crouch) * damp(8, dt);
    const to = tv.copy(this.known);
    to.y += 1.05;
    this.headOf(g, tw).y -= 0.12;
    const flat = Math.hypot(to.x - tw.x, to.z - tw.z);
    L.pitch += (clamp(Math.atan2(to.y - tw.y, flat), -0.9, 0.9) - L.pitch) * damp(10, dt);
    if (!m.goal || m.token || (m.sees && m.pace < 3)) this.turn(g, to.sub(g.pos), arm.id === 'scatter' ? 6 : 8, dt);
  }

  /** What to do next, given who can see whom. */
  private choose(g: Guard, m: Mind, move = false) {
    const r = this.rng, d = g.pos.distanceTo(this.known);
    this.release(m);
    m.peeks = 0;
    if (m.spot) m.spot = null;
    const busy = this.minds.filter((o, i) => o !== m && o.plan === 'flank' && this.guards[i]!.state !== 'down').length;
    const stale = this.time - this.knownAt > 3.5;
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
      this.walkTo(g, m, this.known, 1.9);
      return;
    }
    if ((move || r.chance(0.22)) && busy < 1 + Math.floor(this.guards.length / 6) && this.standing > 1) {
      const to = this.flankSpot(g);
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
    if (!m.sees) { this.walkTo(g, m, this.known, 3); return; }
    // Out in the open: keep shuffling sideways.
    const a = tv.copy(g.pos).sub(this.feet).setY(0).normalize(), side = r.chance(0.5) ? 1 : -1, to = V().copy(g.pos).add(tw.set(-a.z * side, 0, a.x * side).multiplyScalar(r.range(1.2, 2.6)));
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
  private findCover(g: Guard, m: Mind, reach: number, away: boolean): CoverSpot | null {
    let best: CoverSpot | null = null, bs = Infinity, bp = V();
    const eye = tx.copy(this.known).setY(this.known.y + 1.55), here = g.pos.distanceTo(this.known);
    const near = this.arena.cover.map((c) => ({ c, d: c.pos.distanceTo(g.pos), f: c.pos.distanceTo(this.known) })).filter((o) => o.d < reach && o.f > 3 && (!away || o.f > here - 0.5)).sort((a, b) => a.d - b.d).slice(0, 14);
    for (const { c, d, f } of near) {
      const score = d + Math.abs(f - (away ? 18 : 9)) * 0.35 + this.rng.next() * 2;
      if (score >= bs || this.minds.some((o) => o !== m && o.spot && o.spot.pos.distanceToSquared(c.pos) < 0.8)) continue;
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
  private flankSpot(g: Guard): V3 | null {
    const eye = tx.copy(this.known).setY(this.known.y + 1.4), a = tv.copy(g.pos).sub(this.known).setY(0).normalize().clone();
    let best: V3 | null = null, bs = 0.35;
    const n = this.arena.nodes;
    for (let i = 0; i < 26 && n.length; i++) {
      const p = this.rng.pick(n).pos, d = p.distanceTo(this.known);
      if (d < 3.5 || d > 13 || p.distanceTo(g.pos) > 22) continue;
      const turn = 1 - Math.abs(tw.copy(p).sub(this.known).setY(0).normalize().dot(a)) - d * 0.02;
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
    const level = tv.copy(this.feet).sub(g.pos).setY(0).normalize().dot(g.face);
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
    const r = this.rng, from = this.barrel(g, V()), speed = a.look === 'slug' ? 70 : 46, d = from.distanceTo(this.feet);
    if (!this.arena.sight(this.headOf(g, tw), from)) this.headOf(g, from);
    const skill = saturate(g.kind.aim * lerp(0.75, 1.5, (this.difficulty - 0.5) / 1.5));
    const at = V().copy(this.feet).setY(this.feet.y + 1.05).addScaledVector(this.pvel, (d / speed) * (0.35 + skill * 0.6));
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
  barrel(g: Guard, out: V3) {
    const l = SMALL_ARM[g.arm].hands === 2 ? 0.85 : 0.72;
    return out.copy(g.face).multiplyScalar(l * Math.cos(g.look.pitch)).add(tw.set(-g.face.z, 0, g.face.x).multiplyScalar(0.08)).add(g.pos).setY(g.pos.y + lerp(1.44, 0.8, g.look.crouch) + l * Math.sin(g.look.pitch));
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
        const t = this.lost ? null : cross(b.pos, b.dir, this.feet, 1.72, 0.3);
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
      } else {
        const hit = this.trace(b.pos, b.dir, d);
        if (hit) { d = hit.d; gone = true; }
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
      if (g.state === 'down') continue;
      const mid = V().copy(g.pos).setY(g.pos.y + this.height(g) * 0.55), d = mid.distanceTo(at);
      if (d > BREACH_BLAST || (d > 0.8 && !this.arena.sight(at, mid))) continue;
      const got = this.strike(g, a.damage * Math.pow(1 - (d / BREACH_BLAST) * 0.8, 0.8), a, mid.sub(at).normalize(), false);
      if (!got) continue;
      struck = g;
      kind = got;
      killed ||= (g.state as GuardState) === 'down';
    }
    if (struck) this.onHit(kind, killed, struck);
    const d = tv.copy(this.feet).setY(this.feet.y + 1).distanceTo(at);
    // Sharing one's own fireworks is a lesson, not an ending.
    if (d < BREACH_BLAST && this.arena.sight(at, this.eye)) this.hurt(Math.min(40 * (1 - d / BREACH_BLAST), Math.max(0, this.kit.hull + this.kit.shield - 1)), at);
    this.noise(at);
  }

  // ---- legs

  private turn(g: Guard, to: V3, rate: number, dt: number) {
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
  private walkTo(g: Guard, m: Mind, to: V3, pace: number) {
    m.pace = pace;
    m.stuck = 0;
    m.markT = 0;
    m.mark.copy(g.pos);
    m.path = [];
    m.goal = null;
    if (g.pos.distanceTo(to) < 0.3) return;
    if (this.clearWalk(g.pos, to)) { m.goal = V().copy(to); return; }
    const way = this.route(this.nearestNode(g.pos), this.nearestNode(to));
    if (!way) return;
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
  private step(g: Guard, m: Mind, to: V3) { m.goal = V().copy(to); m.path = []; m.pace = 2.2; m.stuck = 0; m.mark.copy(g.pos); m.markT = 0; m.repath = 0.6; }

  private walk(g: Guard, m: Mind, dt: number) {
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
    for (const o of this.guards) {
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
      else { m.goal = null; m.path = []; m.spot = null; if (this.alarmed) { m.plan = 'stand'; g.state = 'fight'; m.t = 1.5; } }
    }
    m.mark.copy(g.pos);
  }
  /** Carries a body along with whatever speed it has, minding walls, edges and Claude. */
  private slide(g: Guard, dt: number) {
    if (g.state === 'down' || g.state === 'surrender') g.vel.multiplyScalar(Math.exp(-dt * 6));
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

const UP = new THREE.Vector3(0, 1, 0);
const tv = V(), tw = V(), tx = V(), tP = V(), tQ = V(), qa = new THREE.Quaternion();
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
