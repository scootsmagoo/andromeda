import * as THREE from 'three';
import type { PlanetBody } from '../../render/planet';
import { FightScene } from '../../render/guards';
import { K } from '../../render/stationkit';
import { thingGeo, thingMat } from '../../render/things';
import { LIVERY, dressed, type Post } from '../../render/uniforms';
import { clamp, damp } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import type { CityLayout } from '../../universe/citylayout';
import { districtName } from '../../universe/citymap';
import { Cruisers } from './pursuit-cars';
import { precinctPlan } from '../../universe/civic/precinct';
import { properName } from '../../universe/names';
import { PURPOSES } from '../../universe/character';
import { SMALL_ARM, type ArmId, type GuardKind, type GuardRank } from '../../universe/smallarms';
import type { Scheme } from '../../universe/zoning';
import { GROWN, type Folk } from '../falls';
import type { Act, Ctx, Layer, Sight } from '../field';
import { Firefight, GroundArena, type Guard } from '../firefight';
import type { Footing } from '../footing';
import { freshLaw, words, type Report, type TownLaw, type Witness } from '../law';
import type { TalkOption } from '../../ui/talk';
import { Beats, inBlock } from './beats';
import { GRACE, mannerOf, type Manner } from './policing';
import { Station } from './station';
import { Custody } from './custody';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), fwd3 = V(), right3 = V(), up3 = V(), a = V(), b = V(), e = V(), m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);

/** Seconds between one pair turning up and the next, by level. */
const EVERY = [9, 6, 5, 4.5, 3.6, 2.6];
/** Fired in a street, these are rude and no more: whoever is hit by one can say so. */
const SOFT = new Set<string>(['shove', 'lift']);
/** Beds in the scene, the ones on the floor included. */
const BEDS = 18;
/** How far off they come from, and when they are let go. */
const FROM = 48, TO = 105, GONE = 165;
/** How fast they come: they can be outrun, but not at a walk. */
const HASTE = [1.3, 4.4, 6.9, 6, 5.6, 6.2];

/** What one of their hits is worth, by level: there are more of them each time, and it should be a fight for a minute and not a firing squad. */
const FELT = [1, 1, 0.8, 0.55, 0.44, 0.36];

/** How near each sort comes when there is shooting, metres. */
const RING: Record<Post, number> = { beat: 20, desk: 20, call: 16, shield: 7, elite: 12 };

const KIND: Record<Post, GuardKind & { rank: GuardRank }> = {
  beat: { rank: 'hand', name: '', hull: 55, shield: 0, arm: 'sidearm', aim: 0.3, nerve: 0 },
  desk: { rank: 'hand', name: '', hull: 55, shield: 0, arm: 'sidearm', aim: 0.3, nerve: 0 },
  call: { rank: 'guard', name: '', hull: 60, shield: 25, arm: 'carbine', aim: 0.42, nerve: 0 },
  shield: { rank: 'heavy', name: '', hull: 90, shield: 40, arm: 'sidearm', aim: 0.4, nerve: 0 },
  elite: { rank: 'guard', name: '', hull: 90, shield: 70, arm: 'carbine', aim: 0.7, nerve: 0 },
};
/** Said aloud. They are at work, and would rather be at lunch. */
const SAY = {
  word: ['Excuse me. A word.', 'You there. Just a moment, please.', 'Hold on. Yes, you. The android.'],
  stop: ['Stop there, please!', 'Do not make me run. I have a knee.', 'Stop! I am asking nicely, and I will stop doing that.'],
  hands: ['Weapon down and stand still!', 'Hands where I can see them!', 'Stand still! Nobody else has to get hurt!'],
  seen: ['There! By the corner!', 'I have them! Over here!', 'That is our android!'],
  lost: ['Where did they go?', 'Lost them. Spread out.', 'They were just here.', 'Check the doorways.'],
  over: ['Nothing. Back to it.', 'They are long gone. Write it up.', 'Call it off. My feet hurt.'],
  met: ['Got you. Easy now.', 'That will do. Come along.'],
  paid: ['Thank you. Mind how you go.', 'There. That was not so bad. Good day.', 'Settled. Try not to make me write another.'],
  poor: ['No money? Then have a talking to. Consider yourself talked to.', 'Nothing in your pockets at all? Off you go, before I feel sorry for you.'],
} as const;
const VOICE = {
  alarm: ['Shots! Get those people off the street!', 'Weapon! Everybody down!'], fight: ['Keep them pinned!', 'Watch the crowd behind!', 'Steady. Aim, then fire.'], cover: ['Moving to cover!', 'Behind here!'],
  flank: ['Going left! Cover me!', 'I will take the far side!', 'Going round!'], hit: ['I am hit! Still up!', 'Taking fire!'], shield: ['Shield is down!'], hunt: ['Anybody see them?', 'Check that corner.', 'Quiet. Listen.'],
  friend: ['Officer down! Officer down!', 'Get a medic here!'], reload: ['Reloading!', 'Changing cells!'], retreat: ['Falling back!'], yield: ['All right! I am done!'], mercy: ['I am done. Please.'], wound: ['I was finished!'],
  horror: ['They had given up!'], limb: ['My arm!'], captain: ['Stand down, all of you.'], win: ['They are down. Hold your fire!', 'It is over. Somebody bring the wagon.'], off: [''],
} as const;

interface Officer {
  g: Guard; post: Post; seed: number; mate: Officer | null; /** The one who decides where the pair goes. */ first: boolean;
  t: number; /** Node they are bound for, and the one before. */ node: number; was: number; eye: number; sees: boolean; /** Seconds of looking at a face from the file. */ know: number;
  zap: number; wind: number; path: number; /** Where on the ring round somebody. */ slot: number; home: V3 | null; look: V3 | null; dead: number; dodge: number; /** Where they were last told to go. */ sent: V3 | null; /** On the way in, under fire. */ press: boolean; /** Came in a car, and seconds left of being called back to it. */ ride: boolean; recall: number; /** One more than are wanted: stands off and watches. */ spare: boolean;
}

/** The law on foot: who walks which street in what, what they see, and what they do about it. Rules in law.ts; what comes after in custody.ts. */
export class Watch implements Layer {
  private on: Footing | null = null;
  private beats: Beats | null = null; private L: CityLayout | null = null;
  private arena: GroundArena | null = null;
  private fight: Firefight | null = null; private scene: FightScene | null = null;
  private crew = new Map<Guard, Officer>();
  private town: (TownLaw & { scheme: Scheme; ways: Manner }) | null = null;
  /** On their feet at once. From a car only a couple are any use; the rest are in cars of their own. */
  private many(l: number) { const n = this.town!.ways.many[l] ?? 0; return this.c.cars.at && this.pace > 9 ? Math.min(n, 4) : n; }
  private asked = 0; private next = 2; private rng = new Rng(1);
  /** Feet, planet axes and the arena's, and how fast. */
  private me = V(); private at = V(); private was = V(); private vel = V(); private pace = 0;
  /** Until the street is told again to get out of the way. */ private run = 0;
  private hot = false; private meek = 0; private still = 0; private grab = 0; private jolt = 0; private chat = 0; private ran = 0; private spoke = 0; private warned = 0; private argued = -1;
  private door: { at: V3; t: number } | null = null; private state = 'calm';
  private guards: { spots: V3[]; face: V3 } | null = null;
  private shields: THREE.InstancedMesh | null = null;
  readonly custody: Custody;
  private gun = 0;

  constructor(private body: PlanetBody, private c: Ctx) {
    this.custody = new Custody(body, c, () => this.town);
    const law = c.law, d = c.deals;
    law.store = () => (d.p.law ??= freshLaw());
    law.onWord = (t, s) => c.say(t, s, true);
    law.eyes.push(this.saw);
    Cruisers.onOfficers = this.alight; Cruisers.onAboard = this.board;
  }
  dispose() {
    if (Cruisers.onOfficers === this.alight) { Cruisers.onOfficers = (_at, _face, n) => n; Cruisers.onAboard = (_at, n) => n; }
    this.close(); this.custody.dispose();
    const i = this.c.law.eyes.indexOf(this.saw); if (i >= 0) this.c.law.eyes.splice(i, 1);
    if (this.c.law.state === 'arrest') this.c.law.leave();
    this.c.law.visit(null);
  }

  // ---- Every frame

  update(dt: number, c: Ctx) {
    const law = c.law, L = c.city?.layout ?? null, inside = !!c.room, car = c.cars.at;
    if (c.walker?.on.body) this.on = c.walker.on;
    if (!inside) this.me.copy(c.near);
    if ((this.asked -= dt) <= 0 && !inside) { this.asked = 0.8; this.where(L, c); }
    law.visit(this.town);
    // Behind a door is out of sight, but they saw which door.
    if (inside) { if (this.door && law.state === 'chase' && (this.door.t -= dt) > 0) law.spot(this.door.at, c.time); } else this.door = null;
    law.update(dt, c.time, inside ? null : this.me, c.deals.p.clock);
    this.custody.update(dt, c);
    const high = this.me.length() - this.body.def.radius - this.body.heightAt(a.copy(this.me).normalize()), out = !!this.on && !inside && (!!c.walker || !!car);
    if (!L || !this.town || !out || high > 90 || law.martial) {
      if (inside && this.fight && law.state === 'chase' && !this.door && [...this.crew.keys()].some((g) => g.state !== 'down' && g.pos.distanceTo(this.at) < 30)) this.door = { at: this.me.clone(), t: 22 };
      // Whoever is in the street has no say indoors, if there is somebody in there who has.
      if (inside && this.fight) this.fight.spare = true;
      if (!inside || law.martial || c.room instanceof Station || (this.fight && c.armed.fight !== this.fight)) this.close();
      return;
    }
    if (this.L !== L) { this.close(); this.L = L; this.beats = new Beats(L); }
    this.open(c, L);
    const f = this.fight, A = this.arena;
    if (!f || !A || c.armed.fight !== f) { if (this.scene) this.scene.group.visible = false; return; }
    this.scene!.group.visible = true;
    A.stay(); A.inTo(this.me, this.at);
    let moved = false;
    if (this.at.lengthSq() > 260 * 260) { this.shift(A); moved = true; }
    this.beats!.update(this.me, A, moved);
    if (dt > 0 && !moved && this.was.lengthSq()) this.vel.lerp(e.copy(this.at).sub(this.was).divideScalar(dt).clampLength(0, 40), damp(9, dt)); this.pace = this.vel.length(); this.was.copy(this.at);
    this.lawful(dt, c, f); this.elbows(dt, c, A); this.mark(A);
    if (this.beats!.ready) { this.call(dt, c, f, A); this.retire(dt, c, f, A); }
    if (car && c.cars.speed ? Math.abs(c.cars.speed) > 2.5 : c.riding && !c.riding.carried && c.riding.speed > 2.5) this.wheels(car ? car.fwd : c.look, Math.abs(car ? c.cars.speed : c.riding!.speed), !!car, f, A);
    this.hold(A);
  }

  /** Which town this is, whose ideas of order hold here, and who is on the door. */
  private where(L: CityLayout | null, c: Ctx) {
    const law = c.law;
    if (!L) { this.town = null; return; }
    a.copy(c.near).normalize();
    const site = L.terrain.cityAt(a.x, a.y, a.z), cell = L.toCell(a.x, a.y, a.z);
    if (!site && !L.world) { this.town = null; return; }
    const s = L.scheme({ face: cell.face, cx: cell.cx, cy: cell.cy, site }), key = `${c.star}/${this.body.def.id}/${s.key}`;
    // On a world that is all one city, whoever is after somebody does not stop at the end of the district.
    if (this.town?.key === key || (this.town && L.world && law.level)) return;
    this.town = { key, scheme: s, ways: mannerOf(s.purpose), order: PURPOSES[s.purpose].order, name: site?.name ?? districtName(L, cell.face, cell.cx, cell.cy) };
    this.guards = null;
    const o = s.civic.precinct && L.block(s.face, ...s.civic.precinct);
    if (o) { const p = precinctPlan(o); this.guards = { spots: p.guard.map(([x, z]) => inBlock(L, o, x, z, V())), face: inBlock(L, o, p.foot[0] + p.out[0] * 20, p.foot[1] + p.out[1] * 20, V()) }; this.custody.front = { o, plan: p }; }
    else this.custody.front = null;
  }

  // ---- Fight, scene and arena, there for as long as somebody is out in a street

  private open(c: Ctx, L: CityLayout) {
    const A = c.armed; if (this.fight && A.fight === this.fight) return;
    // One fight at a time, and this one is the least important of them until it is not.
    if (A.fight?.guards.length && !A.fight.spare) return;
    if (this.fight?.lost) this.close();
    const on = this.on!, w = c.walker, was = A.drawn, world = a.copy(this.me).applyQuaternion(on.quat).add(on.pos);
    if (!this.fight) {
      this.arena = new GroundArena(on, world);
      const style = L.style, scheme = this.town!.scheme, dye = this.town!.ways.dye, peoples = scheme.enclaves.map((x) => x.people);
      this.scene = new FightScene(c.world, { lit: this.body.lit, max: BEDS, dress: (g) => { const o = this.crew.get(g); return dressed(style, o?.post ?? 'beat', g.seed, peoples, dye); } });
      const f = (this.fight = new Firefight(this.arena, { kit: A.kit, frame: this.arena, seed: hash32(scheme.seed, 0x1a3), guards: [], view: this.scene, difficulty: 1 }));
      f.shell = this.shell; f.stern = true; f.lines = VOICE; f.lead = (g, dt) => this.lead(g, dt);
      f.ward = (g, dir) => (this.crew.get(g)?.post === 'shield' && dir.dot(g.face) < -0.25 ? 0.12 : 1);
      this.rng = new Rng(hash32(scheme.seed, 0xbea7)); this.beats = new Beats(L); this.was.set(0, 0, 0); this.pace = 0; this.hot = false; this.spoke = 0; this.next = 0.4;
      const mesh = (this.shields = new THREE.InstancedMesh(shieldGeo(), thingMat(c.world, this.body.lit).mat, 6)); mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = true; this.scene.group.add(mesh);
    }
    const f = this.fight;
    A.join(f);
    if (A.others) { A.others.arena = this.arena; f.quarry = A.others; } else f.quarry = c.quarry;
    f.onLine = (g, t) => { if (t) c.shout(g.name, t); }; f.onFall = () => c.fall();
    const down = f.onDown, hit = f.onHit;
    f.onDown = (g) => { down(g); const o = this.crew.get(g); if (o) { o.dead = 0.01; if (o.mate) o.mate.mate = null; } c.law.hush(g); c.law.report('officer', this.arena!.outTo(g.pos, V()), 1.9); };
    f.onHit = (kind, killed, g) => { hit(kind, killed, g); if (g && !killed && kind !== 'wall') c.law.report('officer', this.arena!.outTo(g.pos, V()), 0.5); };
    A.onFire = () => { if (!this.fight || A.fight !== this.fight) return; this.gun = 2; this.meek = 0; if (this.town && c.law.level < 3 && !SOFT.has(this.fight.arm?.id ?? '')) c.law.report('reckless', this.me); };
    if (was && w) A.draw(true, w);
  }
  private close() {
    const c = this.c; if (!this.fight) return; if (c.people?.street) c.people.street.also.length = 0;
    if (c.armed.fight === this.fight) { const was = c.armed.drawn, w = c.walker; c.armed.join(null); if (was && w && c.free) c.armed.draw(true, w); }
    this.shields?.dispose(); this.shields = null;
    this.fight.dispose(); this.fight = null; this.scene = null; this.arena = null; this.crew.clear(); this.hot = false; this.grab = this.still = 0;
  }
  /** The player has gone a long way: new axes round where they are now. */
  private shift(A: GroundArena) {
    const f = this.fight!, on = this.on!;
    // Whoever is lying in pieces a street or two back stays there without us.
    for (const g of f.guards) if (!g.gone && (g.state === 'down' || g.pos.distanceTo(this.at) > GONE)) { this.drop(f, g); }
    f.shift((p) => A.outTo(a.copy(p), p), (v) => A.outDir(a.copy(v), v));
    A.follow(V().copy(this.me).applyQuaternion(on.quat).add(on.pos));
    f.shift((p) => A.inTo(a.copy(p), p), (v) => A.inDir(a.copy(v), v));
    for (const o of this.crew.values()) { o.look = null; o.node = o.was = -1; }
    A.inTo(this.me, this.at);
  }
  private drop(f: Firefight, g: Guard) { const o = this.crew.get(g); if (o?.mate) o.mate.mate = null; if (o?.mate && !o.mate.first) o.mate.first = true; this.crew.delete(g); f.vacate(g); }

  // ---- Who is about

  private count(alive = true) { let n = 0; for (const g of this.crew.keys()) if ((g.state !== 'down') === alive) n++; return n; }
  /** Those on their feet who are any use: not the two on the door, and not somebody three streets away. */
  private active() { let n = 0; for (const [g, o] of this.crew) if (g.state !== 'down' && !o.home && g.pos.distanceTo(this.at) < 70) n++; return n; }
  /** Who runs after somebody and who keeps the street: as many as the level allows, those out of cars and those nearest first. */
  private ranks(l: number) {
    const far = (o: Officer) => o.g.pos.distanceTo(this.at) - (o.ride ? 14 : 0) - (o.spare ? 0 : 4), Q = [...this.crew.values()].filter((o) => o.g.state !== 'down' && !o.home).sort((x, y) => far(x) - far(y)), most = l ? this.many(l) : 99;
    Q.forEach((o, i) => { const was = o.spare; o.spare = i >= most; if (was !== o.spare) { o.path = 0; o.sent = null; if (o.spare) { o.wind = 0; this.fight!.halt(o.g); } } });
  }
  private ranked = 0;
  /** Whether the player could see somebody appear at a place, arena axes. */
  private plain(p: V3, c: Ctx) {
    const A = this.arena!; A.inDir(a.copy(c.look).applyQuaternion(q0.copy(this.body.quat).invert()), a); e.copy(p).sub(this.at); const d = e.length();
    if (a.dot(e) / Math.max(d, 1e-3) < 0.25) return false;
    return A.sight(b.copy(this.at).setY(this.at.y + 1.7), e.copy(p).setY(p.y + 1.4));
  }
  /** Sends for more, and has them come round a corner. */
  private call(dt: number, c: Ctx, f: Firefight, A: GroundArena) {
    if ((this.next -= dt) > 0) return;
    const law = c.law, l = law.state === 'calm' ? 0 : law.level, ways = this.town!.ways, n = this.count();
    this.next = l ? EVERY[l]! * (law.state === 'search' ? 1.8 : 1) : 1.4;
    if (law.state === 'arrest' || this.custody.busy) return;
    // The two on the door.
    const G = this.guards; if (G && !l && n < 8) for (const s of G.spots) {
      const p = A.inTo(s, V()), d = p.distanceTo(this.at); if (d > 130 || [...this.crew.values()].some((o) => o.home && o.home.distanceTo(s) < 1)) continue;
      if (d < 28 || this.plain(p, c)) if (d < 90 && this.spoke > 6) continue;
      const o = this.enlist(f, 'desk', p, A.inTo(G.face, V()).sub(p)); if (o) o.home = s;
    }
    // Whoever is on the way in a car is one of the number too.
    if (l ? this.active() + Cruisers.coming() + 1 >= this.many(l) : [...this.crew.values()].filter((o) => !o.home && o.g.state !== 'down').length >= 2 * ways.pairs || c.deals.p.law?.held && this.custody.busy) return;
    const out = this.beats!.out, focus = l && law.seen ? A.inTo(law.seen.at, V()) : this.at, ahead = l ? 0 : 0.2;
    for (let i = 0, k = this.rng.int(0, out.length - 1); i < out.length; i++, k = (k + 131) % out.length) {
      const p = A.nodes[k]!.pos, d = p.distanceTo(this.at);
      if (d < FROM || d > (l ? TO : TO + 25) || (l && p.distanceTo(focus) > TO + 20) || this.plain(p, c) || [...this.crew.keys()].some((g) => g.state !== 'down' && g.pos.distanceTo(p) < 25)) continue;
      const pair: Officer[] = [], two = l >= 4 && this.rng.chance(l === 4 ? 0.6 : 0.35) ? (['shield', l > 4 ? 'elite' : 'call'] as const) : l >= 5 ? (['elite', 'elite'] as const) : l >= 3 ? (['call', 'call'] as const) : (['beat', 'beat'] as const);
      for (const [j, post] of two.entries()) { const o = this.enlist(f, post, a.copy(p).add(b.set(j * 0.9, 0, j * 0.4)).clone(), b.copy(this.at).sub(p).clone()); if (o) { o.node = k; pair.push(o); } }
      if (pair.length === 2) { pair[0]!.mate = pair[1]!; pair[1]!.mate = pair[0]!; pair[1]!.first = false; }
      this.next += ahead; return;
    }
    this.next = Math.min(this.next, 0.5);
  }
  private enlist(f: Firefight, post: Post, pos: V3, face: V3): Officer | null {
    const seed = this.rng.seed(), K = KIND[post], live = LIVERY[this.L!.style];
    if (f.guards.filter((g) => !g.gone).length >= BEDS - 1) { const old = [...this.crew.values()].filter((o) => o.dead).sort((x, y) => y.dead - x.dead)[0]; if (!old) return null; this.drop(f, old.g); }
    pos.y = (this.arena!.floor(pos.x, pos.y + 1, pos.z) ?? pos.y);
    // Known to the crew before the scene asks what they wear.
    const o: Officer = { g: null as never, post, seed, mate: null, first: true, t: this.rng.range(0, 2), node: -1, was: -1, eye: this.rng.range(0, 0.3), sees: false, know: 0, zap: 1.5, wind: 0, path: 0, slot: this.crew.size * 2.4, home: null, look: null, dead: 0, dodge: 0, sent: null, press: false, ride: false, recall: 0, spare: false };
    const g = f.reinforce({ pos, face, room: 0, rank: K.rank, as: { kind: K, name: `${live.one} ${properName(new Rng(seed))}`, seed } });
    o.g = g; this.crew.set(g, o); g.arm = K.arm;
    return o;
  }
  /** Out of a car, planet axes. If there is no room for more of them in the street they stay in it. Returns how many got out. */
  private alight = (at: V3, face: V3, n: number): number => {
    const f = this.fight, A = this.arena, l = this.c.law.level; if (!f || !A || !this.town || this.c.armed.fight !== f) return 0;
    const p = A.inTo(at, V()), to = A.inDir(face, V()).setY(0).normalize(), pair: Officer[] = [], post: Post = l >= 5 ? 'elite' : l >= 3 ? 'call' : 'beat', most = Math.max(2, this.town.ways.many[l] ?? 0);
    let rode = 0; for (const [g, o] of this.crew) if (o.ride && g.state !== 'down') rode++;
    for (let i = 0; i < n && rode + i < most && (rode + i < 2 || this.count() < most); i++) { const o = this.enlist(f, post, V().copy(p).addScaledVector(to, i * 1.1), to.clone()); if (o) { o.ride = true; o.t = 0; pair.push(o); } }
    if (pair.length === 2) { pair[0]!.mate = pair[1]!; pair[1]!.mate = pair[0]!; pair[1]!.first = false; }
    this.ranked = 0; return pair.length;
  }
  /** Back into one: those beside it get in, those further off are called back, and it is left if there are none. */
  private board = (at: V3, n: number): number => {
    const f = this.fight, A = this.arena; if (!f || !A) return n;
    const p = A.inTo(at, V()), near = [...this.crew].filter(([g, o]) => o.ride && g.state !== 'down' && !f.rags.has(g) && g.pos.distanceTo(p) < 70).sort((x, y) => x[0].pos.distanceToSquared(p) - y[0].pos.distanceToSquared(p)).slice(0, n);
    if (!near.length) return 0;
    const [g0] = near[0]!; if (g0.pos.distanceTo(p) < 3.2) { let k = 0; for (const [g] of near) if (g.pos.distanceTo(p) < 14) { this.drop(f, g); k++; } return k; }
    for (const [g, o] of near) { o.recall = 1; if (!f.going(g) || !o.sent || o.sent.distanceTo(p) > 1.5) { (o.sent ??= V()).copy(p); f.send(g, p.clone(), 4.6); } }
    return -1;
  }
  /** Those who are a long way off, or nobody is looking at, are not needed. */
  private retire(dt: number, c: Ctx, f: Firefight, _A: GroundArena) {
    const l = c.law.state === 'calm' ? 0 : c.law.level;
    this.spoke += dt; if ((this.ranked -= dt) <= 0) { this.ranked = 0.5; this.ranks(l); }
    for (const [g, o] of this.crew) {
      const d = g.pos.distanceTo(this.at);
      if (o.dead) { o.dead += dt; if ((o.dead > 45 && d > 40 && !this.plain(g.pos, c)) || d > GONE + 60) this.drop(f, g); continue; }
      if (d > GONE + (o.home ? 20 : 0)) { this.drop(f, g); continue; }
      // More than are wanted: the far ones go round a corner and are not seen again.
      if (l > 1 && o.spare && d > 30 && !this.plain(g.pos, c)) { this.drop(f, g); continue; }
      if (!l && o.post !== 'beat' && !o.home && d > 42 && !this.plain(g.pos, c)) this.drop(f, g);
    }
  }

  // ---- What the law makes of it

  private lawful(dt: number, c: Ctx, f: Firefight) {
    const law = c.law, l = law.level, drawn = c.armed.drawn, chase = law.state === 'chase', slow = this.pace < 0.7 && !c.walker?.dazed;
    this.gun -= dt; this.jolt -= dt; this.chat -= dt; this.warned -= dt;
    f.spare = law.state === 'calm';
    f.together = [0, 0, 0, 2, 3, 4][l]!;
    if (law.state !== this.state) {
      const near = this.nearest(60);
      if (law.state === 'search' && near) this.tell(near, 'lost'); else if (law.state === 'chase' && near) this.tell(near, this.state === 'search' ? 'seen' : l < 2 ? 'word' : l < 3 ? 'stop' : 'hands'); else if (law.state === 'calm' && this.state === 'search' && near) this.tell(near, 'over');
      for (const o of this.crew.values()) { o.look = null; o.t = this.rng.range(0, 0.6); o.path = 0; }
      if (law.state === 'calm') { this.ran = 0; this.argued = -1; }
      this.state = law.state;
    }
    // Weapon away and standing still is giving up, and they would all much rather that.
    let near = 1e9, eyes = false; for (const [g, o] of this.crew) if (g.state !== 'down') { near = Math.min(near, g.pos.distanceTo(this.at)); eyes ||= o.sees; }
    const quiet = chase && !drawn && slow && this.gun <= 0;
    this.meek = quiet && eyes ? this.meek + dt : Math.max(0, this.meek - dt * 3);
    const hot = l >= 3 && chase && this.meek < 1.1 && !this.custody.busy;
    if (hot && (this.run -= dt) <= 0) { this.run = 7; c.people?.scare(this.me.clone(), 46); }
    if (hot !== this.hot) { this.hot = hot; if (hot) f.alarm(this.at); else if (f.alarmed) f.callOff(); } else if (!hot && f.alarmed) f.callOff();
    if (hot && eyes) f.alarm(this.at);
    if (!chase) { this.still = this.grab = 0; return; }
    if (l === 1) {
      this.still = quiet && near < 4.5 ? this.still + dt : 0;
      if (this.still > 2.6 && !c.talk.isOpen) { this.still = 0; this.settle(c); return; }
      this.ran = !slow && near < 35 ? this.ran + dt : this.ran; if (this.ran > 16) { this.ran = 0; law.resist(); }
      return;
    }
    const hands = quiet && this.meek > (l > 2 ? 1.4 : 0.8) && near < 2.6;
    this.still = hands ? this.still + dt : 0;
    let grip = 0; if (l === 2 && !c.cars.at) for (const [g] of this.crew) if (g.state !== 'down' && !f.rags.has(g) && g.pos.distanceTo(this.at) < 1.5) grip++;
    if (grip && this.grab <= 0) c.say('An officer has hold of you', 'Run, or be arrested.', true);
    this.grab = grip ? this.grab + dt * (0.3 + 0.2 * grip) * (this.pace > 3 ? 0.55 : 1) : Math.max(0, this.grab - dt * 0.5);
    if (this.still > 1.3 || this.grab >= 1) this.take(c);
  }
  private take(c: Ctx) { const o = this.nearest(12); if (o) this.tell(o, 'met'); this.still = this.grab = this.meek = 0; this.custody.arrest(c); }
  private nearest(reach: number): Officer | null { let best: Officer | null = null, bd = reach; for (const [g, o] of this.crew) if (g.state !== 'down' && !this.fight!.rags.has(g)) { const d = g.pos.distanceTo(this.at); if (d < bd) { bd = d; best = o; } } return best; }
  private tell(o: Officer, what: keyof typeof SAY) { if (this.chat > 0) return; this.chat = 1.4; this.c.shout(o.g.name, SAY[what][hash32(o.seed, this.c.time | 0) % SAY[what].length]!); }
  /** On the pavement: what it costs, and no more said. */
  private settle(c: Ctx, k = 1) {
    const law = c.law, fine = Math.round((law.fine * k) / 5) * 5, o = this.nearest(8), what = words(law.charges());
    if (c.deals.p.credits >= fine) { c.deals.earn(-fine); c.say(`Fined ${fine} credits`, `For ${what}.`); this.chat = 0; if (o) this.tell(o, 'paid'); }
    else { c.say('Let off with a warning', 'You could not pay the fine.'); this.chat = 0; if (o) this.tell(o, 'poor'); }
    law.clear(); c.audio.confirm();
  }

  // ---- What each of them does. Arena axes. True if that was all of it.

  private lead(g: Guard, dt: number): boolean {
    const o = this.crew.get(g), c = this.c, f = this.fight!; if (!o) return false;
    const law = c.law, l = law.state === 'calm' ? 0 : law.level, k = g.look, d = g.pos.distanceTo(this.at);
    if ((o.eye -= dt) <= 0) {
      o.eye = 0.22 + (d > 50 ? 0.25 : 0); const range = (l ? 42 + l * 7 : 26) * law.keen;
      const cone = b.copy(this.at).sub(g.pos).setY(0).normalize().dot(g.face);
      o.sees = d < range && (cone > (l ? -0.1 : 0.2) || d < 5) && f.sees(g);
      if (o.sees && l) { law.ride = c.cars.at; law.spot(this.me, c.time); }
      else if (o.sees && !l && law.warrant && !law.warrant.alias && d < 10) { if ((o.know += 0.25) > 2) { o.know = 0; law.recognise(this.me); } } else o.know = Math.max(0, o.know - 0.1);
      if (o.sees && !l && c.armed.drawn && d < 18) this.weapon(o, g, c, f);
    }
    if (o.dodge > 0) { o.dodge -= dt; return true; }
    if (o.recall > 0) { o.recall -= dt; return true; }
    if (this.hot) return this.press(o, dt, d, f);
    const up = l >= 3 || (l === 2 && law.state === 'chase') ? 1 : 0, aim = law.state === 'chase' && l >= 2 && o.sees && d < 22 ? 1 : 0;
    k.drawn += (up - k.drawn) * damp(6, dt); k.crouch *= Math.exp(-dt * 5); k.reload = 0;
    const want = o.wind > 0 ? 1 : l >= 3 ? aim : 0; k.aim += (want - k.aim) * damp(9, dt); k.pitch *= Math.exp(-dt * 4);
    o.t -= dt; o.path -= dt;
    if (law.state === 'arrest') { f.halt(g); f.face(g, this.at, dt); return true; }
    if (!l) this.stroll(o, dt, f); else if (law.state === 'chase') this.close2(o, dt, d, f, c); else this.comb(o, dt, f);
    return true;
  }
  private gunned = -1e9;
  /** Somebody is walking about with a gun in their hand. What that is depends on the town. */
  private weapon(o: Officer, g: Guard, c: Ctx, f: Firefight) {
    const { gun, put } = this.town!.ways, grace = GRACE[gun], since = c.time - this.gunned;
    if (this.warned <= 0 && since > 20) {
      this.warned = 14; this.gunned = c.time; this.chat = 1.4; c.shout(o.g.name, put[hash32(o.seed, c.time | 0) % put.length]!); if (gun === 'shrug') return;
      o.look = this.at.clone(); o.t = 3; f.halt(g);
      if (grace < 1e9) c.say('Put your weapon away', gun === 'fine' ? 'It is an offence to carry one drawn in this town.' : 'A drawn weapon is a serious matter in this town.', true);
    } else if (grace < 1e9 && since > grace && since < grace + 12) { this.gunned = -1e9; this.warned = 14; c.law.report('weapon', this.me, gun === 'alarm' ? 1.8 : 1); }
  }
  /** Shots are being exchanged. They close in by turns, one of a pair running while the other keeps heads down, as near as their sort goes; from there the fight is `Firefight`'s own. */
  private press(o: Officer, dt: number, d: number, f: Firefight): boolean {
    const g = o.g, near = o.spare ? 34 : RING[o.post], m = o.mate; o.path -= dt;
    if (o.home || g.state === 'down') return false;
    if (o.press ? d < near : d < near * 1.35 + 4 && (o.sees || d < near)) { o.press = false; return false; }
    if (!o.press && m && m.press && m.g.state !== 'down' && d < 40) return false;
    // Not for longer than anybody can run in the open.
    if (o.press && (o.t -= dt) <= 0 && d < 45) { o.press = false; o.path = 1.6; return false; }
    if (!o.press) { if (o.path > 0) return false; o.press = true; o.t = 3.5; o.sent = null; }
    g.look.drawn += (1 - g.look.drawn) * damp(8, dt); g.look.aim *= Math.exp(-dt * 5);
    const w = o.slot, p = V().set(Math.cos(w), 0, Math.sin(w)).multiplyScalar(near * 0.7).add(this.at);
    if (!f.going(g) || !o.sent || o.sent.distanceTo(p) > d * 0.2) { (o.sent ??= V()).copy(p); f.send(g, p, o.post === 'shield' ? 3.4 : HASTE[4]!); if (!f.going(g)) f.send(g, this.at.clone(), HASTE[4]!); }
    return true;
  }
  /** Nothing is wrong. Round the block, side by side, with stops. */
  private stroll(o: Officer, dt: number, f: Firefight) {
    const g = o.g, A = this.arena!;
    if (o.home) {
      const p = A.inTo(o.home, a), d = p.distanceTo(g.pos);
      if (d > 0.6) { if (o.path <= 0) { o.path = 1; f.send(g, p.clone(), 1.6); } } else { if (o.t <= 0) { o.t = this.rng.range(3, 8); o.look = this.guards ? A.inTo(this.guards.face, V()).add(b.set(this.rng.range(-14, 14), 0, this.rng.range(-14, 14))) : null; } if (o.look) f.face(g, o.look, dt, 2.2); }
      return;
    }
    const m = o.mate;
    if (m && !o.first) {
      // Half a step behind, on the side away from the road.
      const p = b.copy(m.g.face).cross(UP).multiplyScalar(0.95).add(m.g.pos).addScaledVector(m.g.face, -0.25), d = p.distanceTo(g.pos);
      if (f.going(m.g) || d > 1.6) { if (o.path <= 0) { o.path = 0.35; const to = p.clone().addScaledVector(m.g.vel, 0.7); f.send(g, to, clamp(1.1 + d * 0.45, 0.8, 3.4)); } } else if (d < 1.2) { f.halt(g); f.face(g, m.look ?? m.g.pos, dt, 3); }
      return;
    }
    if (f.going(g)) return;
    if (o.t > 0) { if (o.look) f.face(g, o.look, dt, 2.4); return; }
    const N = A.nodes; if (o.node < 0 || !N[o.node]) { let bd = 1e9; N.forEach((n, i) => { const d = n.pos.distanceToSquared(g.pos); if (d < bd) { bd = d; o.node = i; } }); }
    if (o.node < 0) return;
    // Stopping on a corner now and then is most of the work.
    if (o.look === null && this.rng.chance(0.4)) { o.t = this.rng.range(3, 8); o.look = (m && this.rng.chance(0.5) ? m.g.pos.clone() : g.pos.clone().add(b.set(this.rng.range(-9, 9), 0, this.rng.range(-9, 9)))); return; }
    o.look = null;
    const to = N[o.node]!.to.filter((i) => i !== o.was && N[i]!.pos.distanceTo(this.at) < TO + 10), n = to.length ? this.rng.pick(to) : o.was >= 0 ? o.was : N[o.node]!.to[0]!;
    o.was = o.node; o.node = n; f.send(g, N[n]!.pos, 1.3);
  }
  /** Somebody can see the player. */
  private close2(o: Officer, dt: number, d: number, f: Firefight, c: Ctx) {
    const g = o.g, law = c.law, l = law.level, k = l === 1 ? 2.1 : this.meek > 0.6 ? 1.5 : 0.7, quick = (l === 1 && this.pace < 1.6 ? 2.6 : HASTE[l]!) * this.town!.ways.haste;
    const goal = o.sees || !law.seen ? this.at : this.arena!.inTo(law.seen.at, e);
    if (o.wind > 0) { f.halt(g); f.face(g, this.at, dt, 12); if ((o.wind -= dt) <= 0) this.stun(o, d, f, c); return; }
    // Enough of them are at it already. The rest keep people back, and an eye open.
    if (o.spare) { if (d < 12 && f.going(g) && o.path < 0) f.halt(g); if (d > 22 || !o.sees) { if (o.path <= 0) { o.path = 1.2; f.send(g, V().copy(g.pos).sub(goal).setY(0).setLength(13).add(goal), quick * 0.7); } } else if (d < 7) { if (o.path <= 0) { o.path = 1.2; f.send(g, V().copy(g.pos).sub(this.at).setY(0).setLength(6).add(g.pos), 2.2); } } else if (d < 16) f.halt(g); if (!f.going(g)) f.face(g, this.at, dt, 5); return; }
    if (d < k + 0.5 && o.sees) { f.halt(g); f.face(g, this.at, dt, 9); if (l === 1) this.tell1(o); return; }
    if (l === 2 && o.sees && d < 9.5 && d > 1.3 && (o.zap -= dt) <= 0 && this.jolt <= 0 && this.meek < 0.5) { o.zap = 3.6; o.wind = 0.55; this.jolt = 1.9; return; }
    if (o.path <= 0) {
      // From all round, and a little ahead of somebody who is running.
      o.path = d < 14 ? 0.3 : 0.8;
      const p = V().copy(goal); if (o.sees) p.addScaledVector(this.vel, Math.min(1.1, d / 9)); p.x += Math.cos(o.slot) * k; p.z += Math.sin(o.slot) * k;
      // A new way round starts at the nearest corner, which may be the one just passed: not for the sake of a step or two.
      if (!f.going(g) || !o.sent || o.sent.distanceTo(p) > Math.max(0.6, d * 0.12)) { (o.sent ??= V()).copy(p); f.send(g, p, quick); }
    }
    if (!f.going(g)) f.face(g, this.at, dt, 6);
  }
  private tell1(o: Officer) { if (this.ran < 99 && this.chat < -6) this.tell(o, 'word'); }
  /** A stunner: it does not hurt much, but it is hard to run with. */
  private stun(o: Officer, d: number, f: Firefight, c: Ctx) {
    const g = o.g, from = V().copy(g.pos).setY(g.pos.y + 1.35).addScaledVector(g.face, 0.55), hit = o.sees && d < 11 && this.rng.chance(clamp(1.05 - d * 0.045 - this.pace * 0.035, 0.15, 0.95));
    const to = V().copy(this.at).setY(this.at.y + 1.1); if (!hit) to.add(b.set(this.rng.range(-1, 1), this.rng.range(-0.4, 0.8), this.rng.range(-1, 1)));
    f.view?.arc(from, to, hit); c.audio.arm('arc', 1 / (1 + d / 14), false);
    if (!hit) return;
    c.hurt(7); c.shake(0.5); this.grab += 0.18;
    const v = this.arena!.outDir(b.copy(this.at).sub(g.pos).setY(0).normalize().multiplyScalar(1.6), V()); c.shove(v, 0.35);
  }
  /** Nobody can: round the place where somebody last could, in twos, trying corners. */
  private comb(o: Officer, dt: number, f: Firefight) {
    const g = o.g, law = this.c.law, A = this.arena!, m = o.mate; if (!law.seen) return;
    if (m && !o.first && m.g.state !== 'down') { const p = b.copy(m.g.face).cross(UP).multiplyScalar(1.7).add(m.g.pos); if (o.path <= 0 && p.distanceTo(g.pos) > 1) { o.path = 0.5; f.send(g, p.clone(), 3.6); } else if (!f.going(g) && m.look) f.face(g, b.copy(g.pos).multiplyScalar(2).sub(m.look), dt, 3); return; }
    if (f.going(g)) return;
    if (o.t > 0) { if (o.look) f.face(g, o.look, dt, 3); return; }
    const at = A.inTo(law.seen.at, V()), far = g.pos.distanceTo(at), R = law.circle;
    if (o.look === null) { o.look = g.pos.clone().add(b.set(this.rng.range(-9, 9), 0, this.rng.range(-9, 9))); o.t = this.rng.range(0.8, 2.4); if (far < R) return; }
    o.look = null;
    if (far > Math.max(16, R * 0.9)) { f.send(g, at, HASTE[Math.max(2, law.level)]! * 0.85); return; }
    const spots = A.nodes.filter((n) => n.pos.distanceTo(at) < R * 0.9 && n.pos.distanceTo(g.pos) > 8);
    if (spots.length) f.send(g, this.rng.pick(spots).pos, 3.1);
  }
  /** Something heavy with the player on or in it. */
  private wheels(fwd: V3, v: number, car: boolean, f: Firefight, A: GroundArena) {
    A.inDir(car ? fwd : a.copy(fwd).applyQuaternion(q0.copy(this.body.quat).invert()), a).setY(0).normalize(); b.copy(a).cross(UP);
    const dir = a.clone(), side = b.clone(), hw = car ? 1.15 : 0.7, hl = car ? 2.3 : 1.4;
    for (const [g, o] of this.crew) {
      if (g.state === 'down' || f.rags.has(g) || Math.abs(g.pos.y - this.at.y) > 2.2) continue;
      e.copy(g.pos).sub(this.at); const z = e.dot(dir), x = e.dot(side);
      if (Math.abs(x) < hw + 0.3 && Math.abs(z) < hl + 0.3 && v > 3.5) {
        const t = f.near(b.copy(g.pos).setY(g.pos.y + 1), 0.8).find((q) => q.key === g);
        t?.blow({ how: 'shove', arm: SMALL_ARM.shove, damage: v * 4.5, punch: Math.min(13, v * 0.9), dir: dir.clone().setY(0.35).normalize(), at: g.pos.clone().setY(g.pos.y + 0.8) } as never);
        this.c.audio.thump(1, 7); this.c.law.report('officer', this.me); continue;
      }
      if (o.dodge <= 0 && z > 0 && z < hl + v * 0.85 && Math.abs(x) < hw + 1 && (hash32(o.seed, (this.c.time * 1.3) | 0) & 7) > 0) { o.dodge = 0.7; o.path = 0; f.send(g, V().copy(g.pos).addScaledVector(side, (Math.sign(x) || 1) * 3), 7.5); }
    }
  }
  /** People out in the street go round them, and they round people. */
  private elbows(dt: number, c: Ctx, A: GroundArena) {
    const S = c.people?.street; if (!S) return;
    const all = S.also; let n = 0;
    for (const g of this.crew.keys()) {
      if (g.state === 'down' || this.fight!.rags.has(g) || n >= 16) continue;
      const v = Math.hypot(g.vel.x, g.vel.z), q = (all[n++] ??= { id: 0, p: V(), face: V(), speed: 0 }), id = -2 - g.id;
      if (dt > 0 && S.press.part(id, A.outTo(g.pos, q.p), (1.8 + v * 0.7) * dt)) { A.inTo(q.p, a).setY(g.pos.y); A.collide(a, 0.33); g.pos.x = a.x; g.pos.z = a.z; }
      // Running, they swerve for whoever is standing there, and do not count on being made way for.
      if (dt > 0 && v > 1.6 && S.press.has(id)) {
        const d = b.copy(g.vel).setY(0).divideScalar(v), out = A.outDir(d, fwd3), r = right3.copy(out).cross(up3.copy(q.p).normalize()), w = S.press.dodge(id, out, r, Math.min(v, 5));
        if (w) { A.inDir(r.multiplyScalar(w * Math.min(4.5, 1.4 + v * 0.45) * dt), a).setY(0).add(g.pos); A.collide(a, 0.33); g.pos.x = a.x; g.pos.z = a.z; }
      }
      q.id = id; A.outTo(g.pos, q.p); q.speed = v; A.outDir(v > 0.3 ? b.copy(g.vel).setY(0).divideScalar(v) : g.face, q.face);
    }
    all.length = n;
  }
  private mark(A: GroundArena) { const l = this.c.law; if (l.hot || (l.warrant && !l.warrant.alias)) for (const [g, o] of this.crew) if (g.state !== 'down') l.unit('foot', A.outTo(g.pos, a), A.outDir(g.face, b), o.sees); }
  /** In a car, it is the car that is shot at. What comes through the glass is not nothing. */
  private shell = (damage: number, from: V3): number => {
    const k = this.c.cars.at; if (!k || !this.arena) return damage * FELT[this.c.law.level]!;
    this.c.cars.pile.wound(k, damage * 0.16, this.arena.outDir(b.copy(this.at).sub(from).setY(0).normalize(), V())); return damage * 0.1;
  };
  /** Shields, on the arm of whoever carries one. */
  private hold(_A: GroundArena) {
    const M = this.shields; if (!M) return; let n = 0;
    for (const [g, o] of this.crew) if (o.post === 'shield' && g.state !== 'down' && !this.fight!.rags.has(g) && n < 6) {
      const low = g.look.crouch * 0.45; q0.setFromAxisAngle(UP, Math.atan2(g.face.x, g.face.z));
      m4.compose(a.copy(g.pos).addScaledVector(g.face, 0.52).add(b.copy(g.face).cross(UP).multiplyScalar(-0.12)).setY(g.pos.y + 0.28 - low * 0.4), q0, ONE); M.setMatrixAt(n++, m4);
    }
    M.count = n; M.instanceMatrix.needsUpdate = true;
  }

  // ---- Who saw that

  private saw = (r: Report): Witness[] => {
    const out: Witness[] = [], A = this.arena, law = this.c.law, loud = r.crime === 'wreckage' || r.crime === 'murder' || r.crime === 'officer';
    // From the air everybody has seen it, and the ground shook.
    // Indoors somebody has to get to a telephone.
    if (this.c.room) return [{ who: null, secs: 5 }];
    if (r.crime === 'insult' && (!A || !this.fight)) return out;
    if (!A || !this.fight || r.crime === 'fare') return [{ who: null, secs: r.crime === 'wreckage' ? 2 : 1 }];
    const p = A.inTo(r.at, V()), head = V();
    for (const [g] of this.crew) if (g.state !== 'down') { const d = g.pos.distanceTo(p); if (d < 12 || (d < 48 && A.sight(head.copy(g.pos).setY(g.pos.y + 1.6), a.copy(p).setY(p.y + 1.3).clone()))) out.push({ who: g, secs: law.level ? 0 : 1.1 }); }
    // Nobody else tells on somebody for that.
    if (r.crime === 'insult' || (r.crime === 'reckless' && !out.length && this.town!.order < 0.4)) return out;
    const folk = this.c.people?.folk ?? [], reach = loud ? 48 : 26; let n = 0;
    for (const f of folk) {
      if (n >= 3 || f.scale < GROWN || f.here < 0.5 || f.hit?.dead || f.hit?.gone) continue;
      const d = f.p.distanceTo(r.at); if (d > reach || (d < 1.3 && !f.hit)) continue;
      A.inTo(f.p, a); if (d > 9 && !A.sight(head.copy(a).setY(a.y + 1.6), b.copy(p).setY(p.y + 1.2).clone())) continue;
      // Whoever it was done to takes longer about it.
      out.push({ who: f, secs: (f.hit ? 10 : 3.5) + (hash32(f.seed, r.time | 0) % 50) / 10 }); n++;
    }
    if (n) this.told = out.map((w) => w.who).filter((w): w is Folk => !!w && 'here' in (w as object));
    return out;
  };
  private told: Folk[] = [];

  // ---- What E does, and what is in the air

  private talkable(): Officer | null { const l = this.c.law.state === 'calm' ? 0 : this.c.law.level; return l > 2 || (l && this.c.law.state !== 'chase') ? null : this.nearest(l ? 4.2 : 2.2); }
  acts(feet: V3): Act[] {
    const c = this.c, out = this.custody.acts(feet); if (!this.fight || c.armed.fight !== this.fight || this.custody.busy) return out;
    const o = this.talkable(); if (o) out.push({ key: 'officer', pos: this.arena!.outTo(o.g.pos, V()), reach: 4.4, label: c.law.level ? 'Talk to the officer' : `Talk to ${o.g.name}`, do: () => this.speak(o, c) });
    this.tidy();
    for (const f of this.told) out.push({ key: `hush${f.seed}`, pos: f.p, reach: 2.6, label: 'Pay 40 credits to say nothing', off: c.deals.p.credits < 40 ? 'You do not have 40 credits' : null, do: () => { c.deals.earn(-40); c.law.hush(f); this.tidy(); c.say('They will not tell anybody'); c.audio.confirm(); } });
    // Whatever one of them dropped.
    const F = this.fight, i = F.dropNear(this.at); if (i >= 0) { const d = F.drops[i]!, g = SMALL_ARM[d.arm as ArmId]; if (!c.armed.kit.has(d.arm)) out.push({ key: `gun${i}`, pos: this.arena!.outTo(d.pos, V()), reach: 2, label: `Pick up the ${g.name}`, do: () => { const id = F.take(i); if (id) { c.armed.take(id); c.audio.reload(); c.say(g.name, `By ${g.maker}`); } } }); }
    return out;
  }
  private tidy() { const c = this.c; if (this.told.length) this.told = this.told.filter((f) => f.here > 0.5 && c.law.telling(f) && (!f.hit?.dead || (c.law.hush(f), false))); }
  sights(feet: V3): Sight[] {
    const out = this.custody.sights(feet); this.tidy();
    for (const f of this.told) out.push({ key: `w${f.seed}`, pos: V().copy(f.p).setLength(f.p.length() + 2.3), label: 'Witness', sub: 'About to call it in', css: '#ffb14a', edge: true });
    return out;
  }
  prompts(): [string, string][] {
    const l = this.c.law; if (l.state !== 'chase' || !this.fight || this.custody.busy) return [];
    return l.level === 1 ? [['Stand still', `Pay the fine: ${l.fine} cr`]] : [[this.c.armed.drawn ? 'Weapon away, stand still' : 'Stand still', 'Give yourself up']];
  }
  quarry = undefined;

  /** A word on the pavement. */
  private speak(o: Officer, c: Ctx) {
    const law = c.law, T = c.talk, name = o.g.name, title = `${LIVERY[this.L!.style].one}, ${this.town!.name}`, { order, ways } = this.town!, bye: TalkOption = { label: 'Goodbye', pick: () => T.close() };
    this.fight!.halt(o.g); o.t = 6; o.look = this.at.clone(); const css = '#8fb8ff';
    if (!law.level) {
      const w = law.warrant, { about, rules } = this.town!.ways;
      const say = (line: string) => T.open({ name, title, css, line, options: [bye] });
      T.open({ name, title, css, line: about, options: [
        { label: 'What do you mind most here?', pick: () => say(rules) },
        { label: 'What happens to people who break the law here?', pick: () => say(order > 0.8 ? 'We come at once, and we come in numbers. Stand still and it goes easily. Pay what you owe at the precinct and nobody will mention it again.' : 'Small things are a fine on the spot. Bigger ones are a cell. If you run, we look for a while, and then we remember.') },
        { label: 'Where is the precinct?', pick: () => { const F = this.custody.front; if (F) { this.custody.point(); say('I have marked it for you. Look for the blue lamps.'); } else say('We have no house of our own in this town. We borrow a room.'); } },
        ...(w ? [{ label: 'Am I in any trouble?', pick: () => (w.alias ? say('Not that I know of. Should you be? You look like somebody. New coat?') : (T.close(), law.recognise(this.me))) }] : []), bye] });
      return;
    }
    const fine = law.fine, bribe = Math.max(20, Math.round((fine * (0.5 + order)) / 10) * 10), have = c.deals.p.credits, what = words(law.charges()), seed = hash32(o.seed, law.book.length, 5) % 100;
    const stand = law.level === 1;
    T.open({ name, title, css, line: stand ? `That was ${what}, in front of half the street. It will be ${fine} credits, and then we both get on with our day.` : `You are wanted for ${what}. You can walk to the precinct with me, or you can be carried.`, options: [
      ...(stand ? [{ label: `Pay ${fine} credits`, off: have < fine ? 'You cannot afford it' : undefined, pick: () => { T.close(); this.settle(c); } }] : [{ label: 'Go quietly', pick: () => { T.close(); this.take(c); } }]),
      { label: 'Argue', off: this.argued >= 0 ? 'You have tried that' : undefined, pick: () => {
        this.argued = 1; const won = seed < ways.argue * (stand ? 75 : 18);
        if (won) { T.open({ name, title, css, line: 'You know, it was a long shift and I may have been looking the other way. Go on. Before I remember.', options: [bye] }); law.clear(); } else this.speak2(o, c, 'I have heard that one. I have heard it better.');
      } },
      { label: `Offer ${bribe} credits to forget it`, off: have < bribe ? 'You cannot afford it' : undefined, pick: () => {
        T.close(); if (seed % 50 < ways.bribe * 50) { c.deals.earn(-bribe); law.clear(); c.shout(name, 'Forget what? Good day to you.'); c.say(`You paid ${bribe} credits`, 'The officer has forgotten all about it.'); } else { c.shout(name, 'And now it is bribery as well.'); law.report('officer', this.me, 1.4); }
      } },
      { label: 'Run', pick: () => { T.close(); law.resist(); } },
    ] });
  }
  private speak2(o: Officer, c: Ctx, line: string) { const T = c.talk; T.open({ name: o.g.name, title: this.town!.name, css: '#8fb8ff', line, options: [{ label: 'All right', pick: () => this.speak(o, c) }] }); }
}

const shieldGeo = () => thingGeo('riot shield', (k) => {
  // Bowed, taller than it is wide, with a slot to look through and a lit strip along the top.
  const N = 6, W = 0.42, w = (2 * W) / N;
  for (let i = 0; i < N; i++) {
    const u = ((i + 0.5) / N) * 2 - 1, x = u * W, z = -0.17 * u * u, turn = Math.atan(0.34 * u / W * 0.5);
    k.at(x, 0, z, () => { k.mat([0.035, 0.04, 0.06], K.hull).box(0, 0, 0, w * 1.12, 0.98, 0.025); k.box(0, 1.24, 0, w * 1.12, 0.2, 0.025); k.mat([0.2, 0.32, 0.4], K.glass).box(0, 0.98, 0, w * 1.1, 0.26, 0.012); }, turn);
  }
  k.glow([0.35, 0.6, 1], 2).box(0, 1.33, 0.03, 0.34, 0.035, 0.015); k.mat([0.5, 0.5, 0.52], K.metal).box(0, 0.5, 0.025, 0.2, 0.2, 0.012, 0.004);
});
