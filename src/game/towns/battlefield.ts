import * as THREE from 'three';
import { clamp, damp, type Vec3 } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { FightScene, type Dress } from '../../render/guards';
import { Pall, Puff, rnd } from '../../render/pall';
import type { PlanetBody } from '../../render/planet';
import { Floating, Glints } from '../../render/stationkit';
import { propGeo, thingMat } from '../../render/things';
import { Crossing, Flyer } from '../../render/warworks';
import { FACTIONS } from '../../universe/civ';
import { roadHalf, type CityLayout } from '../../universe/citylayout';
import { properName } from '../../universe/names';
import { intoBlock, outOfBlock } from '../../universe/hullhit';
import { RAZED, blow, houses, scars, shellHurt, type Blow, type House } from '../../universe/shelling';
import { How } from '../../universe/wreck';
import { LETTERS, type Side } from '../../universe/siege';
import { cornerDir, warStreet } from '../../universe/siegemap';
import { SMALL_ARM, type ArmId, type GuardRank } from '../../universe/smallarms';
import type { CitySite } from '../../universe/terrain';
import { RANKS } from '../../universe/war';
import type { Act, Ctx, Layer, Sight } from '../field';
import { Firefight, GroundArena, type Comrade, type Guard } from '../firefight';
import type { Footing } from '../footing';
import { friends } from '../skirmish';
import { MERIT, theirs, type Battle } from '../war';
import { Beats } from './beats';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), e = V(), q0 = new THREE.Quaternion(), ZERO = V(), v3: Vec3 = [0, 0, 0];

/** On their feet at once: the player's side, and the others by the size of the battle. */
const OURS = 8, THEIRS = [0, 7, 9, 10], BEDS = 22, FRIENDLY = 26;
/** Metres: how near a crossing one has to stand to count, how near somebody has to be for the fight to be there at all, and how far to go to be rid of it. */
const GROUND = 26, NEAR = 230, GONE = 300;
/** How far off the works are put up, and the smoke is seen from. */
const BUILD = 1100, SMOKE = 14e3;
/** What one of their hits is worth: there are a great many of them. */
const FELT = 0.5;

type Role = 'line' | 'heavy' | 'officer' | 'scout';
const KIND: Record<Role, { rank: GuardRank; hull: number; shield: number; arm: ArmId; aim: number; skill: number }> = {
  line: { rank: 'guard', hull: 55, shield: 20, arm: 'carbine', aim: 0.38, skill: 0.55 },
  scout: { rank: 'hand', hull: 45, shield: 10, arm: 'sidearm', aim: 0.34, skill: 0.45 },
  heavy: { rank: 'heavy', hull: 120, shield: 50, arm: 'scatter', aim: 0.4, skill: 0.6 },
  officer: { rank: 'guard', hull: 90, shield: 70, arm: 'carbine', aim: 0.6, skill: 0.85 },
};
const CALLED: Record<Role, string> = { line: 'Trooper', scout: 'Private', heavy: 'Bulwark', officer: 'Captain' };

/** What is shouted across a street. */
const FOE = {
  alarm: ['Contact! Contact front!'], fight: ['Keep firing!', 'Do not let them settle!', 'Hold this line!', 'They are in the open!'], cover: ['Moving!', 'Get behind something!'], flank: ['Going round the side!', 'Cover me, I am crossing!'],
  hit: ['I am hit!', 'That was close enough!'], shield: ['Shield is gone!'], hunt: ['Where did they go?', 'Watch the windows.'], friend: ['We have lost one!', 'Somebody get to them!'], reload: ['Reloading!'], retreat: ['Falling back!'],
  yield: ['I give up! I give up!'], mercy: ['Please. I am only here because my sister signed the form.'], wound: ['I had my hands up!'], horror: ['They had given up!'], limb: ['My arm!'], captain: ['Stand down.'], win: ['The android is down!'], off: [''],
} as const;
const PAL = {
  alarm: ['Here they come!'], fight: ['Pour it on!', 'Give them no peace!', 'Left side, left side!'], cover: ['Heads down!', 'Behind the sandbags!'], hit: ['I am hit, keep going!', 'Still here!'],
  down: ['I am down!', 'I cannot stand up!', 'Go on without me! No, come back!'], up: ['Thank you. Where were we?', 'Right. Again, then.'], drop: ['Got one!', 'One less!'], won: ['It is over. Is it over?', 'I want to go home now.'],
} as const;
const RADIO = {
  took: ['is ours. Do not stop there.', 'is ours! Move up, all of you!', 'is taken. Dig in and get ready for the next one.'],
  lost: ['is gone. Get it back.', 'has fallen. Hold the next one, whatever it takes.', 'is lost. Somebody tell me something good.'],
  low: ['We are running out of people down there. Make them count.', 'That is nearly everybody I have. Finish it.'], beat: ['They are close to breaking. One more push!', 'They have nobody left to send. Keep at it!'],
} as const;

/** Somebody in the battle, on whichever side. */
interface Trooper {
  side: Side; role: Role; seed: number; name: string;
  /** Where they are to be, planet axes, and for how long yet. */ post: V3; stay: number;
  /** Running at it, whoever is shooting. */ dash: number; rest: number; sent: number; dead: number; helped: boolean;
  /** Goes where the player goes. */ mine: boolean;
}
interface Shell { at: V3; t: number; /** Whose, and whether the player asked for it. */ side: Side; mine: boolean; size: number; /** The house it is meant for. */ blow?: Blow; from: V3 }

/** A battle for a town as one walks into it: a street of crossings, two armies' worth of people arriving at it a few at a time, and all that falls on them. Rules in universe/siege.ts. */
export class Battlefield implements Layer {
  private B: Battle | null = null; private L: CityLayout | null = null; private site: CitySite | null = null;
  private works: Crossing[] = []; private corners: V3[] = []; private along = V(); private dud = ''; private asked = 0; private fresh: [boolean, boolean] = [true, true];
  private on: Footing | null = null; private beats: Beats | null = null; private arena: GroundArena | null = null;
  private fight: Firefight | null = null; private scene: FightScene | null = null;
  private foes = new Map<Guard, Trooper>(); private pals = new Map<Comrade, Trooper>();
  private focus = 0; private rng = new Rng(1); private next: [number, number] = [0, 0]; private n: [number, number] = [0, 0];
  private me = V(); private at = V(); private hides: { pos: V3; away: V3; low: boolean }[] = []; private laid: unknown = null;
  private pall: Pall | null = null; private glints: Glints | null = null; private floating: Floating | null = null; private base = V();
  private shells: Shell[] = []; private flyers: Flyer[] = []; private nextShell = 6; private nextFlyer = 14; private far = 1e9; private owed = 0;
  /** What stands along the street, the one being shelled just now and for how many more, what is on its way down, and how many have gone. */
  private houses: House[] = []; private aim: { h: House; n: number } | null = null; private falls: { at: V3; r: number; t: number; H: number }[] = []; private razed = 0; private fires: V3[] = [];
  private pods: { mesh: THREE.Mesh; at: V3; h: number; v: number; t: number }[] = [];
  private told = { low: false, beat: false, neutral: 0 }; private radioed = -99; private calm = 0;

  constructor(private body: PlanetBody, private c: Ctx) {}
  dispose() {
    this.shut(); this.clear(); this.pall?.dispose(); this.pall = null; this.glints?.dispose(); this.floating?.removeFromParent(); this.glints = null;
    const c = this.c; c.law.martial = false; if (c.city?.traffic) c.city.traffic.still = false;
  }
  private clear() {
    for (const w of this.works) w.dispose(); for (const f of this.flyers) f.dispose(); for (const p of this.pods) p.mesh.removeFromParent();
    this.works = []; this.corners = []; this.flyers = []; this.pods = []; this.shells = []; this.houses = []; this.aim = null; this.falls = []; this.fires = []; this.razed = 0; this.B = null; this.site = null;
    if (this.c.war.near === this) this.c.war.near = null;
  }
  /** Whether the player is in the thick of it. */
  get active() { return !!this.fight; }

  // ---- Every frame

  update(dt: number, c: Ctx) {
    const L = c.city?.layout ?? null, inside = !!c.room;
    if (c.walker?.on.body) this.on = c.walker.on;
    if (!inside) this.me.copy(c.near);
    if ((this.asked -= dt) <= 0) { this.asked = 1; this.where(L, c); }
    const B = this.B; if (!B || !L) { if (this.fight) this.shut(); return; }
    this.far = Math.min(...this.corners.map((p) => p.distanceTo(this.me)));
    const under = B.siege.over === null, town = !!this.site && this.me.angleTo(b.set(this.site.x, this.site.y, this.site.z)) * this.body.def.radius < this.site.radius * 1.3;
    c.law.martial = town && (under || B.over < 60); if (c.city?.traffic) c.city.traffic.still = under || B.over < 45; if (c.people?.street) c.people.street.hushed = under || B.over < 45;
    if (this.works.length < this.corners.length && this.far < BUILD) this.raise(L);
    if (under && dt > 0) { this.pick(); B.siege.step(dt, this.fight && c.armed.fight === this.fight ? { i: this.focus, n: this.n } : null); }
    const T = c.time; for (const [i, w] of this.works.entries()) w.update(dt, T, B.siege.points[i]!.hold, B.at.holds, B.at.comes, 0.7 + Math.sin(T * 0.13) * 0.3);
    this.skies(dt, c, B);
    if (c.free && under && this.far < 260 && c.input.pressed('KeyY')) this.call();
    const high = this.me.length() - this.body.def.radius - this.body.heightAt(a.copy(this.me).normalize());
    const want = !!c.walker && !inside && !!this.on && high < 60 && this.works.length === this.corners.length && this.corners[this.focus]!.distanceTo(this.me) < (this.fight ? GONE : NEAR) && (under || B.over < 75);
    if (!want) { if (this.fight) this.shut(); return; }
    if (this.L !== L) { this.L = L; this.beats = new Beats(L); }
    this.open(c, B);
    const f = this.fight, A = this.arena; if (!f || !A || c.armed.fight !== f) { if (this.scene) this.scene.group.visible = false; return; }
    this.scene!.group.visible = true;
    A.stay(); A.inTo(this.me, this.at); let moved = false;
    if (this.at.lengthSq() > 260 * 260) { this.shift(A); moved = true; }
    this.beats!.update(this.me, A, moved); this.shelter(A, moved);
    if (f.lost) return;
    f.aloof = B.side === null; if (under && !f.alarmed) f.alarm(A.inTo(this.corners[this.focus]!, V()));
    if (this.beats!.ready && under) { this.muster(dt, c, B, f, A); if (B.side === null) this.invite(dt, c, B); }
    this.tend(dt, c, B, f, A); this.count(B, A);
    if (!under) this.peace(dt, c, B, f, A);
  }

  /** Whether there is a battle for a town on this world, and where in it. */
  private where(L: CityLayout | null, c: Ctx) {
    const at = c.war.here(), mine = at && at.planet.id === this.body.def.id && L && !L.world ? at : null;
    if (!mine) { if (this.B && (!c.war.live || c.war.live !== this.B) && this.far > 260) { this.shut(); this.clear(); } return; }
    if (this.B || this.dud === mine.front.id) return;
    const site = L!.terrain.cities.find((s) => s.seed === mine.city.seed); if (!site || a.copy(this.me).normalize().angleTo(b.set(site.x, site.y, site.z)) * this.body.def.radius > SMOKE) return;
    const B = c.war.meet()!, street = warStreet(L!, site, B.siege.n, B.at.front.seed);
    if (!street) { this.dud = mine.front.id; c.war.live = null; return; }
    this.B = B; this.site = site; this.street = street; c.war.near = this;
    this.corners = street.map((p) => { const d = V(...cornerDir(L!.N, p)); return d.multiplyScalar(this.body.def.radius + this.body.heightAt(d)); });
    this.along.copy(this.corners[1]!).sub(this.corners[0]!).normalize(); this.focus = Math.max(0, B.siege.goal(1)); this.rng = new Rng(hash32(B.at.front.seed, 0xf1e1d));
    B.siege.onTurn = (i, to) => this.turned(i, to);
    this.houses = houses(L!, this.corners.map((p) => [p.x, p.y, p.z])); c.havoc.batter(scars(this.houses, B.at.front.seed, (i) => B.siege.points[i]!.owner === 1)); this.burning();
    this.pall ??= new Pall(c.world, this.body); this.pall.wind.copy(this.along).multiplyScalar(1.6);
    if (!this.glints) { this.glints = new Glints(160, c.world.pipe.depthUniforms, thingMat(c.world, this.body.lit).u.uTime!); this.floating = new Floating(c.world, this.base); this.floating.add(this.glints.mesh); c.world.fx.add(this.floating); }
  }
  private street: { face: number; x: number; y: number }[] = [];
  private raise(L: CityLayout) { const i = this.works.length, p = this.street[i]!; this.works.push(new Crossing(this.c.world, this.body, L, p, this.along, this.B!.at.front.seed, Math.max(roadHalf(p.x), roadHalf(p.y)))); this.laid = null; }
  /** Which crossing there is most to do at: of the two on the line, the one the player is nearer to. */
  private pick() {
    const S = this.B!.siege, all = [S.goal(1), S.goal(0)].filter((i) => i >= 0); if (!all.length) return;
    const d = (i: number) => this.corners[i]!.distanceTo(this.me) - (i === this.focus ? 25 : 0); this.focus = all.sort((x, y) => d(x) - d(y))[0]!;
  }

  // ---- The fight, there for as long as somebody is out in the street

  private open(c: Ctx, B: Battle) {
    const A = c.armed; if (this.fight && A.fight === this.fight) return;
    if (B.siege.over !== null && !this.fight) return;
    if (A.fight?.guards.length && !A.fight.spare && !(this.fight?.lost)) return;
    if (this.fight?.lost) this.shut();
    const on = this.on!, w = c.walker!, was = A.drawn, side = B.side ?? 0;
    if (!this.fight) {
      this.arena = new GroundArena(on, a.copy(this.me).applyQuaternion(on.quat).add(on.pos)); this.at.set(0, 0, 0);
      const us = this.power(side), them = this.power(side ? 0 : 1);
      this.scene = new FightScene(c.world, { lit: this.body.lit, max: BEDS, friends: FRIENDLY, faction: them, dress: (g) => outfit(them, this.foes.get(g)?.role ?? 'line', g.seed), ally: (g) => outfit(us, this.pals.get(g)?.role ?? 'line', g.seed) });
      const f = (this.fight = new Firefight(this.arena, { kit: A.kit, frame: this.arena, seed: B.at.front.seed, guards: [], view: this.scene, difficulty: 1, allies: B.side === null ? [] : friends(c, this.arena, ZERO, this.arena.inDir(w.look, V())) }));
      f.shell = (d) => d * FELT; f.stern = f.endless = f.even = true; f.aloof = B.side === null; f.lines = FOE; f.words = PAL; f.lead = (g, dt) => this.lead(g, dt); f.together = 7;
      this.beats = new Beats(this.L!); this.laid = null; this.next = [0, 0]; this.fresh = [true, true];
    }
    const f = this.fight; A.join(f);
    if (A.others) { A.others.arena = this.arena; f.quarry = A.others; } else f.quarry = c.quarry;
    f.onLine = (g, t) => { if (t && g.pos.distanceTo(this.at) < 45) c.shout(g.name, t); }; f.onAllyLine = (g, t) => { if (t && g.pos.distanceTo(this.at) < 45) c.shout(g.name, t); };
    f.onFall = () => { const S = B.siege; if (B.side !== null) S.fell(B.side, 3); c.fall(); };
    const down = f.onDown, hit = f.onHit;
    f.onDown = (g) => { down(g); const t = this.foes.get(g); if (!t || t.dead) return; t.dead = 0.01; B.siege.fell(t.side, t.role === 'officer' ? 2.5 : 1); };
    f.onHit = (kind, killed, g) => {
      hit(kind, killed, g); const t = g && this.foes.get(g); if (!t || kind === 'wall') return;
      if (B.side === null) { this.c.war.join(t.side ? 0 : 1); f.aloof = false; }
      if (killed) this.c.war.earn(t.role === 'officer' ? MERIT.officer : MERIT.down);
    };
    f.onAllyDown = (g) => { const t = this.pals.get(g); if (!t || t.dead) return; t.dead = 0.01; B.siege.fell(t.side, 0.8); };
    f.onAllyUp = (g) => { const t = this.pals.get(g); if (t) t.dead = 0; };
    A.onFire = () => {};
    if (was) A.draw(true, w);
  }
  private shut() {
    const c = this.c; if (!this.fight) return;
    if (c.armed.fight === this.fight) { const was = c.armed.drawn, w = c.walker; c.armed.join(null); if (was && w && c.free) c.armed.draw(true, w); }
    this.fight.dispose(); this.fight = null; this.scene = null; this.arena = null; this.foes.clear(); this.pals.clear(); this.n = [0, 0]; this.shells = this.shells.filter((s) => !s.mine);
  }
  /** The player has gone over to those who came: everybody where they are, seen from the other side. */
  private swap(B: Battle, c: Ctx) {
    const A = this.arena, was: { t: Trooper; pos: V3; face: V3 }[] = []; if (!A || !this.fight) return;
    for (const [g, t] of [...this.foes, ...this.pals]) if (!t.dead && g.state !== 'down') was.push({ t, pos: A.outTo(g.pos, V()), face: A.outDir(g.face, V()) });
    this.shut(); this.open(c, B); this.fresh = [false, false]; const f = this.fight as Firefight | null, N = this.arena as GroundArena | null; if (!f || !N) return;
    for (const q of was) this.enlist(q.t.side, q.t.role, N.inTo(q.pos, V()), N.inDir(q.face, V()), q.t);
  }
  private shift(A: GroundArena) {
    const f = this.fight!, on = this.on!;
    for (const g of f.guards) if (!g.gone && g.state === 'down') { this.foes.delete(g); f.vacate(g); }
    f.shift((p) => A.outTo(a.copy(p), p), (v) => A.outDir(a.copy(v), v)); A.follow(V().copy(this.me).applyQuaternion(on.quat).add(on.pos)); f.shift((p) => A.inTo(a.copy(p), p), (v) => A.inDir(a.copy(v), v));
    A.inTo(this.me, this.at); this.laid = null;
  }
  /** What has been built in the street is as good to get behind as anything that was there before. */
  private shelter(A: GroundArena, moved: boolean) {
    if (moved) this.laid = null;
    if (this.laid !== A.nodes[0] || (this.hides.length && !A.cover.includes(this.hides[0] as never))) {
      this.laid = A.nodes[0];
      this.hides = this.works.filter((w) => w.at.distanceTo(this.me) < 330).flatMap((w) => w.hides.map((h) => { const p = w.global(h.x, h.z, V()), q = w.global(h.x + h.ax, h.z + h.az, V()), pos = A.inTo(p, V()); return { pos, away: A.inTo(q, q).sub(pos).setY(0).normalize(), low: h.low }; }));
      A.cover.unshift(...this.hides);
    }
  }
  private power(s: Side) { const at = this.B!.at; return s ? at.comes : at.holds; }

  // ---- Who is about

  /** Whether the player could see somebody appear at a place, arena axes. */
  private plain(p: V3, c: Ctx) {
    const A = this.arena!; A.inDir(a.copy(c.look).applyQuaternion(q0.copy(this.body.quat).invert()), a); e.copy(p).sub(this.at); const d = e.length();
    if (d < 6) return true; if (a.dot(e) / d < 0.25) return false;
    return A.sight(b.copy(this.at).setY(this.at.y + 1.7), e.copy(p).setY(p.y + 1.4));
  }
  private standing(s: Side) { const B = this.B!, own = (B.side ?? 0) === s; let n = 0; if (own) { for (const [g, t] of this.pals) if (!t.dead && !t.mine && g.state !== 'down') n++; } else for (const [g, t] of this.foes) if (!t.dead && g.state !== 'down') n++; return n; }
  /** More of both sides, a few at a time, from their own end of the street. */
  private muster(dt: number, c: Ctx, B: Battle, f: Firefight, A: GroundArena) {
    const S = B.siege;
    for (const s of [0, 1] as const) {
      const own = (B.side ?? 0) === s, most = Math.round((own ? OURS : THEIRS[B.at.front.size]!) * (S.left[s] < 12 ? 0.6 : 1)), n = this.standing(s);
      if ((this.next[s] -= dt) > 0 || n >= most) continue;
      // It was going on before anybody came to look.
      if (this.fresh[s]) { this.fresh[s] = false; if (this.corners[this.focus]!.distanceTo(this.me) > 45) { for (let i = 0; i < most; i++) { const t = this.enlist(s, this.rng.weighted([['line', 6], ['scout', 2.4], ['heavy', 1], ['officer', i ? 0 : 1]] as const), V(), V(0, 0, 1)); if (t) this.settle(t); } this.next[s] = 4; continue; } }
      const start = n === 0, p = this.gate(s, c, start); if (!p) { this.next[s] = 0.6; continue; }
      const squad = Math.min(most - n, start ? 4 : this.rng.int(2, 3)), face = A.inTo(this.corners[this.focus]!, V()).sub(p);
      for (let i = 0; i < squad; i++) this.enlist(s, this.rng.weighted([['line', 6], ['scout', 2.4], ['heavy', 1], ['officer', i ? 0 : 1]] as const), p.clone().add(V((i % 2) * 1.2, 0, Math.floor(i / 2) * 1.2)), face);
      this.next[s] = start ? 0.5 : this.rng.range(4.5, 8);
    }
    void f;
  }
  /** Where some of a side come in, arena axes: round a corner at their own end, and not into view. */
  private gate(s: Side, c: Ctx, start: boolean): V3 | null {
    const A = this.arena!, w = this.works[this.focus]!, sign = s ? -1 : 1, out = this.beats!.out; let best: V3 | null = null, top = -1e9;
    for (let i = 0, k = this.rng.int(0, out.length - 1); i < 46 && i < out.length; i++, k = (k + 37) % out.length) {
      w.local(out[k]!, a); const z = a.z * sign, x = Math.abs(a.x); if (z < (start ? 14 : 30) || z > 120 || x > 95) continue;
      const p = A.nodes[k]!.pos, d = p.distanceTo(this.at); if (d < 20) continue;
      const seen = this.plain(p, c); if (seen && !(start && d > 45)) continue;
      const score = -Math.abs(z - (start ? 26 : 48)) - x * 0.4 - (seen ? 40 : 0) + this.rng.next() * 14; if (score > top) { top = score; best = p; }
    }
    return best?.clone() ?? null;
  }
  private enlist(side: Side, role: Role, pos: V3, face: V3, was: Trooper | null = null, mine = false): Trooper | null {
    const f = this.fight!, A = this.arena!, B = this.B!, own = (B.side ?? 0) === side, K = KIND[role], seed = was?.seed ?? this.rng.seed();
    const t: Trooper = was ?? { side, role, seed, name: `${CALLED[role]} ${properName(new Rng(seed))}`, post: V(), stay: 0, dash: this.rng.range(2, 5), rest: 0, sent: 0, dead: 0, helped: false, mine };
    pos.y = A.floor(pos.x, pos.y + 1, pos.z) ?? pos.y; this.station(t);
    if (!own) {
      if (f.guards.filter((g) => !g.gone).length >= BEDS) { const old = [...this.foes].filter(([, o]) => o.dead).sort((x, y) => y[1].dead - x[1].dead)[0]; if (!old) return null; this.foes.delete(old[0]); f.vacate(old[0]); }
      const g = f.reinforce({ pos, face, room: 0, rank: K.rank, as: { kind: { name: CALLED[role], hull: K.hull, shield: K.shield, arm: K.arm, aim: K.aim, nerve: 0 }, name: t.name, seed } }); this.foes.set(g, t); g.arm = K.arm; return t;
    }
    if (f.allies.filter((g) => !g.gone).length >= FRIENDLY) { const old = [...this.pals].find(([, o]) => o.dead); if (!old) return null; this.pals.delete(old[0]); f.dismiss(old[0]); }
    const g = f.addAlly({ id: `w${seed}`, name: t.name, seed, arm: K.arm, pos, face, hull: K.hull, shield: K.shield, skill: K.skill }); g.post = mine ? null : A.inTo(t.post, V()); this.pals.set(g, t); return t;
  }
  /** Somewhere to be: near the crossing, on their own side of it, behind something if there is anything. One in three goes for the middle. */
  private station(t: Trooper) {
    const w = this.works[this.focus]!, sign = t.side ? -1 : 1, r = this.rng, eager = this.B!.siege.goal(t.side) === this.focus, push = r.chance(eager ? 0.5 : 0.3); t.stay = r.range(11, 22);
    const near = (x: number, z: number) => { let d = 1e9; w.global(x, z, a); for (const m of [this.foes, this.pals]) for (const o of (m as Map<unknown, Trooper>).values()) if (o !== t && !o.dead && !o.mine) d = Math.min(d, o.post.distanceTo(a)); return d; };
    let best: { x: number; z: number } | null = null, top = -1e9;
    for (let i = 0; i < 16; i++) {
      const h = i < 12 && w.hides.length ? r.pick(w.hides) : null, x = h ? h.x : r.range(-11, 11), z = h ? h.z : sign * r.range(push ? 0 : 5, push ? 9 : 26); if (Math.hypot(x, z) > 30) continue;
      // Behind it as seen from the other end.
      const behind = h ? h.az * -sign : 0, own = z * sign, score = (own < -7 ? -20 : 0) + Math.min(near(x, z), 5) * 1.6 + (h ? 3 + behind * 5 : 0) - Math.abs(own - (push ? 5 : 15)) * 0.35 + r.next() * 3; if (score > top) { top = score; best = { x, z }; }
    }
    w.global(best?.x ?? 0, best?.z ?? sign * 8, t.post);
  }

  /** Straight to where they are supposed to be. */
  private settle(t: Trooper) {
    const A = this.arena!, p = A.inTo(t.post, V()), to = A.inTo(this.works[this.focus]!.global(0, t.side ? 30 : -30, V()), V()).sub(p).setY(0).normalize(); A.collide(p, 0.35);
    for (const m of [this.foes, this.pals] as Map<Guard | Comrade, Trooper>[]) for (const [g, o] of m) if (o === t) { g.pos.copy(p); g.face.copy(to); }
  }
  /** Soldiers of the other side. Arena axes. True if that was all of it. */
  private lead(g: Guard, dt: number): boolean {
    const t = this.foes.get(g), f = this.fight!, A = this.arena!; if (!t || g.state === 'down') return false;
    if (this.B!.siege.over !== null) { f.halt(g); g.look.aim *= Math.exp(-dt * 5); g.look.crouch *= Math.exp(-dt * 4); return true; }
    const sees = f.scout(g, dt), p = A.inTo(t.post, b), d = Math.hypot(p.x - g.pos.x, p.z - g.pos.z);
    if ((t.stay -= dt) <= 0) { this.station(t); t.sent = 0; t.dash = this.rng.range(1.5, 3.5); return sees; }
    if (sees) {
      t.sent = 0;
      // By turns: a few seconds of running, whoever is shooting, and then down behind something.
      if (d < 9) t.dash = 0; if (t.dash <= 0) { if ((t.rest -= dt) <= 0 && d > 14) { t.dash = this.rng.range(1.6, 3); t.rest = this.rng.range(3, 6); } return false; }
      t.dash -= dt;
    }
    g.look.drawn += (1 - g.look.drawn) * damp(8, dt); g.look.crouch *= Math.exp(-dt * 6); g.look.reload = 0;
    if (d > 1.4) { g.look.aim *= Math.exp(-dt * 6); if ((t.sent -= dt) <= 0 || !f.going(g)) { t.sent = 1.6; f.send(g, p.clone(), d > 45 ? 6 : 4.9); if (!f.going(g)) { this.station(t); t.sent = 0.4; } } return true; }
    f.halt(g); g.look.crouch += (1 - g.look.crouch) * damp(6, dt); f.face(g, A.inTo(this.works[this.focus]!.global(0, t.side ? 30 : -30, a), a), dt, 4); return true;
  }
  /** The player's side do their own thinking: they are told where to be, and helped up. The dead are carried off once nobody is looking. */
  private tend(dt: number, c: Ctx, B: Battle, f: Firefight, A: GroundArena) {
    for (const [g, t] of this.pals) {
      if (t.dead) { t.dead += dt; if (t.dead > 26 && (!this.plain(g.pos, c) || t.dead > 60)) { this.pals.delete(g); f.dismiss(g); } continue; }
      if (t.mine) { g.post = null; continue; }
      if ((t.stay -= dt) <= 0) this.station(t); if (B.siege.over === null) (g.post ??= V()).copy(A.inTo(t.post, a));
      if (g.pos.distanceTo(this.at) > 190 && !this.plain(g.pos, c)) { this.pals.delete(g); f.dismiss(g); }
    }
    for (const [g, t] of this.foes) {
      const d = g.pos.distanceTo(this.at);
      if (t.dead) { t.dead += dt; if ((t.dead > 30 && d > 25 && !this.plain(g.pos, c)) || d > 210) { this.foes.delete(g); f.vacate(g); } continue; }
      if (d > 200 && !this.plain(g.pos, c)) { this.foes.delete(g); f.vacate(g); }
    }
  }
  /** How many of each side are standing at the crossing. The player is worth two. */
  private count(B: Battle, A: GroundArena) {
    const p = A.inTo(this.corners[this.focus]!, a), n: [number, number] = [0, 0];
    for (const [g, t] of this.foes) if (!t.dead && g.state !== 'down' && g.pos.distanceTo(p) < GROUND) n[t.side]++;
    for (const [g, t] of this.pals) if (!t.dead && g.state !== 'down' && g.pos.distanceTo(p) < GROUND) n[t.side]++;
    if (B.side !== null && this.at.distanceTo(p) < GROUND) n[B.side] += 2; this.n = n;
  }
  /** A crossing has changed hands. */
  private turned(i: number, to: Side) {
    const B = this.B; if (!B || B.siege.over !== null) return; const c = this.c, near = this.corners[i]!.distanceTo(this.me) < 60, mine = B.side === to;
    for (const m of [this.foes, this.pals]) for (const t of (m as Map<unknown, Trooper>).values()) t.stay = Math.min(t.stay, this.rng.range(0.5, 4));
    if (this.far < 900 && B.side !== null) { this.radio(`Crossing ${LETTERS[i]} ${this.rng.pick(mine ? RADIO.took : RADIO.lost)}`, true); if (mine) c.audio.confirm(); else c.audio.horn(3, 0.5); }
    if (mine && near) { c.war.earn(MERIT.crossing); c.say(`Crossing ${LETTERS[i]} taken`, `${MERIT.crossing} merit.`); }
  }
  private radio(line: string, must = false) { const B = this.B!, c = this.c; if (B.side === null || (!must && c.time - this.radioed < 12)) return; this.radioed = c.time; c.shout(`Command, ${FACTIONS[this.power(B.side)]!.short}`, line); }

  /** Nobody has to be in it. How to be, said once in a while. */
  private invite(dt: number, c: Ctx, B: Battle) { this.told.neutral -= dt; if (this.told.neutral > 0 || this.far > 150) return; this.told.neutral = 1e9; c.say(`${FACTIONS[B.at.comes]!.short} soldiers are attacking ${B.at.city.name}`, 'Press Y to pick a side. Nobody will shoot at you until you do.'); }
  /** Decided. Whoever lost puts their hands up, and the street is nobody's business for a while. */
  private peace(dt: number, c: Ctx, B: Battle, f: Firefight, A: GroundArena) {
    if (!this.calm) { this.calm = 0.01; f.spare = true; if (B.side === null || B.side === B.siege.over) { f.endless = false; f.yieldAll(); } else f.callOff(); }
    this.calm += dt; if (this.calm < 14) return;
    for (const [g, t] of this.foes) if (!t.dead && !this.plain(g.pos, c)) { this.foes.delete(g); f.vacate(g); }
    for (const [g] of this.pals) if (!this.plain(g.pos, c)) { this.pals.delete(g); f.dismiss(g); } void A;
  }

  // ---- What comes down on it

  /** Where the smoke that can be seen from far off comes from: the houses that are worst off. */
  private burning() { const L = this.c.city?.layout; if (!L) return; this.fires = this.houses.map((h) => ({ h, how: this.c.havoc.taken(h).how ?? 0 })).filter((q) => q.how > 0).sort((p, q) => q.how - p.how || q.h.V - p.h.V).slice(0, 5).map(({ h }) => { outOfBlock(h.o, L.R, h.x, 4, h.z, v3); return V(...v3); }); }
  /** A shell for a house by the crossing where the fight is: the same one until it has had enough. */
  private atHouse(w: Crossing, s: Side): boolean {
    const r = this.rng, H = this.c.havoc; void w;
    if (!this.aim || this.aim.n <= 0 || this.aim.h.i !== this.focus || (H.taken(this.aim.h).how ?? 0) >= How.fall) {
      const all = this.houses.filter((h) => h.i === this.focus && h.d < 120 && (H.taken(h).how ?? 0) < How.fall && h.V < 4e5); if (!all.length) return false;
      // Whatever is damaged already draws more of it, and so does whatever is near.
      this.aim = { h: r.weighted(all.map((h) => [h, (1 + Math.min(H.taken(h).hurt, 1500) / 500) * (1.2 - h.d / 120)] as const)), n: r.int(3, 8) };
    }
    if (this.razed >= RAZED && this.aim.h.V < 1.2e5 || (H.show?.falling ?? 0) > 1) return false;
    this.aim.n--; return this.pound(this.aim.h, s, false, 1.5);
  }
  private pound(h: House, s: Side, mine: boolean, t: number) { const L = this.c.city?.layout; if (!L) return false; const b = blow(h, this.rng, shellHurt(this.rng, h)); outOfBlock(h.o, L.R, b.at[0], b.at[1], b.at[2], v3); this.lob(V(...v3), s, mine, t, 1, b); return true; }
  /** The house by whatever has just gone off in the street, if it is right under its wall. */
  private beside(at: V3): House | null { const L = this.c.city?.layout; if (!L) return null; let best: House | null = null, d = 9; for (const h of this.houses) { intoBlock(h.o, L.R, at.x, at.y, at.z, v3); const g = Math.hypot(Math.max(0, Math.abs(v3[0] - h.x) - h.hx), Math.max(0, Math.abs(v3[2] - h.z) - h.hz)); if (g < d) { d = g; best = h; } } return best; }
  /** Hits a house, and sees to whoever is standing under it. */
  private smash(b: Blow, damage: number) {
    const did = this.c.havoc.shelled(b, damage); if (!did) return; if (did.how < How.top) { if (did.how > How.mark && this.fires.length < 4) this.burning(); return; }
    if (did.how >= How.fall) { this.razed++; this.laid = null; } this.burning();
    const L = this.c.city!.layout; outOfBlock(b.h.o, L.R, b.h.x, 0, b.h.z, v3); const q = { at: V(...v3), r: Math.max(b.h.hx, b.h.hz) + 7, t: did.how >= How.fall ? 4.5 : 5, H: did.H }; this.falls.push(q);
    if (this.fight && this.c.feet && !this.c.room && q.at.distanceTo(this.me) < q.r + 28) { const near = [...this.pals.keys()][0]; this.c.shout(near ? this.pals.get(near)!.name : 'Somebody', this.rng.pick(['It is coming down! Get clear!', 'The building is going! Move!', 'Run! Run!'])); }
  }
  private under(dt: number, c: Ctx) {
    for (const q of this.falls) if ((q.t -= dt) <= 0) {
      const d = q.at.distanceTo(this.me), f = this.fight, A = this.arena, on = !!c.feet && !c.room;
      if (f && A && c.armed.fight === f) {
        const p = A.inTo(q.at, V()); for (const [g, t] of this.pals) { const l = Math.hypot(g.pos.x - p.x, g.pos.z - p.z); if (!t.dead && l < q.r) f.maul(g, 200, a.copy(g.pos).sub(p).setY(2).normalize()); }
        if (this.B!.side !== null) { p.y = (A.floor(p.x, p.y + 2, p.z) ?? p.y) + 2; f.munitions.burst(SMALL_ARM.breacher, p, V(0, 1, 0), q.r, 200, 14, 2.2); if (on && d < q.r) f.hurt(q.r - d > 5 ? 80 : 40, p); }
        if (on && d < q.r + 3) f.onFling(V().copy(this.at).sub(p).setY(0).normalize().multiplyScalar(9).setY(4), 0.6);
      } else if (on && d < q.r) c.hurt(45);
      if (d < 220) c.shake(0.8 * (1 - d / 220));
    }
    this.falls = this.falls.filter((q) => q.t > 0);
  }

  private skies(dt: number, c: Ctx, B: Battle) {
    const P = this.pall!, G = this.glints!, under = B.siege.over === null, r = this.rng; P.update(dt, c.time);
    this.base.copy(this.corners[Math.floor(this.corners.length / 2)]!).applyQuaternion(this.body.quat).add(this.body.pos); this.floating!.quaternion.copy(this.body.quat); G.n = 0;
    const mid = this.corners[Math.floor(this.corners.length / 2)]!, k = clamp(0.9 / c.world.pipe.exposure ** 0.5, 0.3, 2.5);
    this.under(dt, c);
    // Smoke to steer by from the far side of the sky: it comes from the houses that are burning. Nearer than that they see to it themselves, in render/wreckage.ts.
    if (dt > 0 && this.fires.length && (under || B.over < 120) && this.far < SMOKE && this.far > 1600 && P.room > 0.25) {
      this.owed += dt * 5; while (this.owed >= 1) {
        this.owed--; const p = V().copy(r.pick(this.fires)), up = a.copy(p).normalize();
        P.puff(p, V().copy(up).multiplyScalar(7), { dur: 26, s0: 4.5, s1: 34, rgb: [0.045, 0.042, 0.04], alpha: 0.8, heat: 0.5, drag: 0.32, lift: 2.1, wind: 0.9 });
        if (r.chance(0.6)) P.puff(p, V().copy(up).multiplyScalar(1.5), { kind: Puff.Flame, dur: 1.4, s0: 4, s1: 6, alpha: 0.9, lift: 1.5, wind: 0.4 });
      }
    }
    // Lights over friends, so that nobody has to wonder.
    if (this.fight && this.arena && B.side !== null) { const s = FACTIONS[this.power(B.side)]!.light; for (const [g, t] of this.pals) if (!t.dead && !g.gone) { this.arena.outTo(a.copy(g.pos).setY(g.pos.y + 2.25), a).sub(mid); G.add(a.x, a.y, a.z, 0.16, s[0] * 2.2 * k, s[1] * 2.2 * k, s[2] * 2.2 * k); } }
    // Shells.
    if (under && this.far < 900 && (this.nextShell -= dt) <= 0) {
      this.nextShell = r.range(3.5, 8); const i = r.chance(0.6) ? this.focus : r.int(0, this.corners.length - 1), w = this.works[i];
      if (w && !(r.chance(0.62) && this.atHouse(w, r.chance(0.5) ? 1 : 0))) this.lob(w.global(r.range(-7, 7), r.range(14, 60) * (r.chance(0.5) ? 1 : -1), V()), r.chance(0.5) ? 1 : 0, false, 1.4);
    }
    for (let i = this.shells.length - 1; i >= 0; i--) { const s = this.shells[i]!; if ((s.t -= dt) > 0) { if (s.t < 1 && s.t + dt >= 1 && s.at.distanceTo(this.me) < 90) c.audio.whoosh(1); if (s.t < 0.9 && G.n < 150) { const h = s.t * 230; G.add(s.at.x - mid.x + s.from.x * h, s.at.y - mid.y + s.from.y * h, s.at.z - mid.z + s.from.z * h, 0.5, 5 * k, 2.6 * k, 0.9 * k); } continue; } this.shells.splice(i, 1); this.burst(s, c, B); }
    // Both sides are brought in by air, when there is anybody to see it.
    if (under && this.far < 420 && this.works.length === this.corners.length && (this.nextFlyer -= dt) <= 0) { this.nextFlyer = r.range(28, 46); if (this.flyers.length < 2) { const s: Side = r.chance(0.5) ? 1 : 0; if (r.chance(0.55)) this.ferry(s, 0); else this.strafe(s, false, r.range(-4, 4)); } }
    this.flyers = this.flyers.filter((f) => { const on = f.update(dt); if (on) f.glow(G, mid, k); else f.dispose(); return on; });
    for (const p of this.pods) if (p.h > 0) { p.v = Math.min(p.v + 9 * dt, 24); p.h -= p.v * dt; if (p.h <= 0) { p.h = 0; c.audio.thump(1, 7); c.shake(0.2); this.dust(p.at, 5); } p.mesh.position.copy(p.at).setLength(p.at.length() + p.h + 0.45); } else p.t += dt;
    this.pods = this.pods.filter((p) => { if (p.t < 90) return true; p.mesh.removeFromParent(); return false; });
    // Gunfire a street or two away.
    if (under && !this.fight && this.far < 1500 && dt > 0 && r.chance(dt * 2.2)) c.audio.arm(r.pick(['carbine', 'sidearm', 'scatter'] as ArmId[]), 0.12 * clamp(1 - this.far / 1600, 0.1, 1), false, 1);
    const low = this.told, S = B.siege; if (under && B.side !== null) { if (!low.low && S.left[B.side] < 22) { low.low = true; this.radio(r.pick(RADIO.low), true); } if (!low.beat && S.left[B.side ? 0 : 1] < 22) { low.beat = true; this.radio(r.pick(RADIO.beat), true); } }
  }
  private dust(at: V3, n: number) { const up = V().copy(at).normalize(); for (let i = 0; i < n; i++) this.pall!.puff(V().copy(at).addScaledVector(up, 0.4), V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(4).addScaledVector(up, 1.5), { dur: rnd(1.6, 3), s0: 0.7, s1: 3.4, rgb: [0.3, 0.26, 0.2], alpha: 0.5, drag: 1.8, wind: 0.5 }); }
  lob(at: V3, side: Side, mine: boolean, t: number, size = 1, blow?: Blow) {
    // It comes in over the roofs across the street, from whichever end is theirs.
    const up = V().copy(at).normalize(), from = V().copy(this.along).multiplyScalar(side ? -0.6 : 0.6).addScaledVector(up, 0.75);
    if (blow) { const o = blow.h.o; from.x -= o.eu[0] * blow.dx * 0.6 + o.ev[0] * blow.dz * 0.6; from.y -= o.eu[1] * blow.dx * 0.6 + o.ev[1] * blow.dz * 0.6; from.z -= o.eu[2] * blow.dx * 0.6 + o.ev[2] * blow.dz * 0.6; }
    this.shells.push({ at, side, mine, t, size, blow, from: from.normalize() });
  }
  private burst(s: Shell, c: Ctx, B: Battle) {
    const up = V().copy(s.at).normalize(), d = s.at.distanceTo(this.me), f = this.fight, A = this.arena, P = this.pall!;
    for (let i = 0; i < 9; i++) P.puff(V().copy(s.at).addScaledVector(up, 0.8), V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(6).addScaledVector(up, rnd(3, 9)), { dur: rnd(2.6, 5), s0: 1.2, s1: rnd(5, 8), rgb: [0.12, 0.105, 0.09], alpha: 0.75, heat: 0.9, drag: 1.5, lift: 0.5, wind: 0.6 });
    for (let i = 0; i < 10; i++) P.puff(V().copy(s.at).addScaledVector(up, 0.5), V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(13).addScaledVector(up, rnd(8, 17)), { kind: Puff.Ember, dur: rnd(0.7, 1.5), s0: 0.05, s1: 0.02, rgb: [4, 1.6, 0.4], drag: 0.5, lift: -9 });
    P.puff(V().copy(s.at).addScaledVector(up, 1), V(), { kind: Puff.Glow, dur: 0.3, s0: 9, s1: 14, rgb: [6, 3.4, 1.2] });
    if (s.blow) { this.smash(s.blow, s.blow.hurt); c.audio.boom(26, 1 / (1 + d / 60)); if (d < 160) c.shake(0.3 * (1 - d / 160)); return; }
    const by = this.beside(s.at); if (by) this.smash(blow(by, this.rng, 0), 0.5 * s.size * shellHurt(this.rng, by));
    if (!f || !A || c.armed.fight !== f) { c.audio.boom(20, 1 / (1 + d / 60)); if (d < 140) c.shake(0.35 * (1 - d / 140)); if (d < 7 && c.feet) c.hurt(20); return; }
    const p = A.inTo(s.at, V()); p.y = (A.floor(p.x, p.y + 2, p.z) ?? p.y) + 0.3;
    // One the player asked for: whoever it lands on is to their credit.
    if (s.mine) { const was = f.guards.filter((g) => g.state === 'down').length; f.munitions.burst(SMALL_ARM.breacher, p, V(0, 1, 0), 7.5 * s.size, 130, 15, 1.7 * s.size); const n = f.guards.filter((g) => g.state === 'down').length - was; if (n > 0) c.war.earn(MERIT.down * n); return; }
    f.view?.boom?.(p, V(0, 1, 0), 1.5); f.onBoom(p, 1.5); const own = B.side ?? 0;
    for (const [g, t] of this.pals) if (!t.dead && s.side !== own && g.pos.distanceTo(p) < 5) f.maul(g, 60 * (1 - g.pos.distanceTo(p) / 6), a.copy(g.pos).sub(p).setY(0.3).normalize());
    if (s.side === own) f.munitions.burst(SMALL_ARM.breacher, p, V(0, 1, 0), 0.1, 0, 0, 0.1);
    const l = this.at.distanceTo(p); if (l < 7 && B.side !== null) { f.hurt(40 * (1 - l / 8), p); f.onFling(V().copy(this.at).sub(p).setY(0).normalize().multiplyScalar(6 * (1 - l / 8)).setY(3.5), l < 2.5 ? 0.5 : 0); }
  }
  /** A dropship to a side's end of the street, `extra` of them for the player. */
  private ferry(s: Side, extra: number) {
    const w = this.works[this.focus]!, sign = s ? -1 : 1, z = sign * 62, side = this.rng.chance(0.5) ? 1 : -1, c = this.c, y0 = w.seat.ground(0, z);
    const path = (t: number, out: V3, feet: number) => { const o = t < 8 ? (1 - t / 8) ** 2 : t < 13 ? 0 : ((t - 13) / 8) ** 2, lift = t < 8 || t >= 13 ? o : 0; w.seat.global(side * o * 120, y0 + feet * 0.55 + 0.4 + lift * 170 + (o > 0 ? Math.min(1, o * 12) * 26 : 0), z + sign * o * 330, out); };
    this.flyers.push(new Flyer(c.world, this.body, 'shuttle', this.power(s), 21, path, (t, was) => {
      if (t > 5.5 && t < 15) this.dust(w.global(rnd(-5, 5), z + rnd(-5, 5), V()), 1);
      if (was < 8.6 && t >= 8.6) {
        const f = this.fight, A = this.arena; c.audio.thump(0.6, 6); if (!f || !A || this.B?.siege.over !== null || this.at.distanceTo(A.inTo(w.global(0, z, V()), V())) > 170) return;
        for (let i = 0; i < (extra || 3); i++) this.enlist(s, i ? 'line' : 'officer', A.inTo(w.global((i % 3 - 1) * 2, z - sign * (3.5 + Math.floor(i / 3) * 1.6), V()), V()), A.inDir(V().copy(this.along).multiplyScalar(-sign), V()));
      }
    }, 0.72));
  }
  /** Something fast, low down the street, putting a line of holes in it. */
  private strafe(s: Side, mine: boolean, x: number) {
    const w = this.works[this.focus]!, sign = s ? 1 : -1, c = this.c, y0 = 62, from = sign > 0 ? -1 : 1; let i = 0, sung = false;
    // From their own end to the other, a little askew.
    const path = (t: number, out: V3) => { const z = -sign * 620 + sign * t * 118; w.seat.global(x + z * 0.03, y0 + Math.abs(z) * 0.1 + (z * sign > 60 ? (z * sign - 60) * 0.25 : 0), z, out); };
    this.flyers.push(new Flyer(c.world, this.body, mine ? 'gunship' : 'interceptor', this.power(s), 11, path, (t) => {
      const z = -620 + t * 118; if (!sung && z > -330) { sung = true; c.audio.whoosh(1.5); c.audio.rumble(8, 0.7, 'roar'); }
      while (i < (mine ? 9 : 5) && z > -26 + i * 7) { const at = mine ? (4 + i * 6.5) : (12 + i * 9); this.lob(w.global(x * 0.6 + rnd(-3, 3), sign * at, V()), s, mine, 0.35 + i * 0.02, mine ? 0.85 : 0.7); i++; }
    }, mine ? 0.8 : 1)); void from;
  }

  // ---- What the player may ask for: ui/front.ts and the radio

  /** Everything there is to ask for, and why not. */
  support(): { id: string; label: string; note: string; off?: string; every: number; do(): void }[] {
    const c = this.c, B = this.B!, rank = c.war.w.side === (B.side === null ? null : this.power(B.side)) ? c.war.rank : -1, half = rank >= 7 ? 0.5 : 1, w = this.works[this.focus]!;
    const all = [
      { id: 'supply', at: 1, label: 'Supplies', note: 'A crate that heals and reloads you', every: 60, do: () => this.pod() },
      { id: 'squad', at: 2, label: rank >= 4 ? 'Four soldiers' : 'Two soldiers', note: 'They go where you go', every: 90, do: () => { const n = rank >= 4 ? 4 : 2, p = this.gate(B.side!, c, true); for (let i = 0; p && i < n; i++) this.enlist(B.side!, i ? 'line' : 'officer', V().copy(p).add(V(i * 1.1, 0, 0)), V().copy(this.at).sub(p), null, true); this.radio('Two of mine are on their way to you. Bring them back.'.replace('Two', n > 2 ? 'Four' : 'Two'), true); } },
      { id: 'shells', at: 3, label: 'Artillery', note: 'Shells where you are looking', every: 80, do: () => { const p = this.spot(); for (let i = 0; i < 8; i++) { const q = V().copy(p).add(V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(i ? 7 : 0)); q.setLength(this.body.def.radius + this.body.heightAt(V().copy(q).normalize())); this.lob(q, B.side!, true, 2.6 + i * 0.45); } { const h = this.houses.filter((q) => (c.havoc.taken(q).how ?? 0) < How.fall).map((q) => ({ q, d: V(...outOfBlock(q.o, c.city!.layout.R, q.x, 0, q.z, v3)).distanceTo(p) - Math.max(q.hx, q.hz) })).sort((x, y) => x.d - y.d)[0]; if (h && h.d < 25) for (let i = 0; i < 4; i++) this.pound(h.q, B.side!, true, 3 + i * 0.7); } this.radio('Rounds on the way. Keep your head down.', true); } },
      { id: 'gunship', at: 5, label: 'Gunship', note: 'A run down the street, toward them', every: 110, do: () => { this.strafe(B.side!, true, 0); this.radio('Gunship coming over you now.', true); } },
      { id: 'drop', at: 6, label: 'Reinforcements', note: 'A dropship with six soldiers', every: 150, do: () => { this.ferry(B.side!, 6); this.radio('A dropship is coming in behind you with six more.', true); } },
    ];
    return all.map((o) => { const t = B.wait[o.id] ?? 0; return { ...o, every: o.every * half, off: rank < o.at ? `Needs ${RANKS[o.at]!.name}` : t > 0 ? `Ready in ${Math.ceil(t)} s` : undefined }; }).map((o) => ({ ...o, do: () => { B.wait[o.id] = o.every; o.do(); void w; } }));
  }
  /** Where the player is looking, on the ground, planet axes. */
  private spot(): V3 {
    const A = this.arena, up = V().copy(this.me).normalize(), d = V().copy(this.c.look).applyQuaternion(q0.copy(this.body.quat).invert()), eye = V().copy(this.me).addScaledVector(up, 1.7);
    if (A) { const o = A.inTo(eye, V()), v = A.inDir(d, V()), hit = A.ray(o, v, 130), l = Math.max(9, hit ? hit.d - 0.5 : 45); eye.addScaledVector(d, l); } else eye.addScaledVector(d, 40);
    return eye.setLength(this.body.def.radius + this.body.heightAt(V().copy(eye).normalize()));
  }
  private pod() {
    const c = this.c, up = V().copy(this.me).normalize(), d = V().copy(c.look).applyQuaternion(q0.copy(this.body.quat).invert()); d.addScaledVector(up, -d.dot(up)).normalize();
    const at = V().copy(this.me).addScaledVector(d, 5), n = V().copy(at).normalize(), roof = c.city?.layout.roof(n.x, n.y, n.z) ?? -Infinity; if (roof > -Infinity) at.copy(this.me);
    at.setLength(this.body.def.radius + this.body.heightAt(n.copy(at).normalize()));
    const mesh = new THREE.Mesh(propGeo('crate', 1), thingMat(c.world, this.body.lit).mat); mesh.scale.setScalar(1.25); mesh.castShadow = true; mesh.quaternion.setFromUnitVectors(V(0, 1, 0), up); this.body.group.add(mesh); this.pods.push({ mesh, at, h: 70, v: 12, t: 0 }); c.audio.whoosh(1);
  }

  // ---- For the outdoors

  /** Y: which side to be on, or what to ask for. */
  call() {
    const c = this.c, B = this.B; if (!B || c.talk.isOpen || B.siege.over !== null) return;
    const close = () => c.talk.close();
    if (B.side === null) {
      const way = (s: Side) => ({ label: `Fight for ${theirs(this.power(s))}`, note: s ? 'They have come to take the city' : 'The city is theirs, and they want to keep it', pick: () => { close(); c.war.join(s); if (s) this.swap(B, c); else if (this.fight) for (const q of friends(c, this.arena, this.at, V(0, 0, 1))) this.fight.addAlly(q); } });
      c.talk.open({ name: `Battle for ${B.at.city.name}`, title: `${FACTIONS[B.at.holds]!.short} against ${FACTIONS[B.at.comes]!.short}`, line: 'Whoever holds the crossings when the other side runs out of soldiers has the city, and the system with it.', options: [way(0), way(1), { label: 'Stay out of it', note: 'Nobody shoots at you', pick: close }] }); return;
    }
    const f = this.power(B.side), own = c.war.w.side === f;
    c.talk.open({ name: 'Command', title: `${FACTIONS[f]!.name}`, css: FACTIONS[f]!.css, radio: true, line: own ? `${RANKS[c.war.rank]!.name}. What do you need?` : 'You are not one of ours yet. Enlist, and there is help to be had.', options: [
      ...(own ? [] : [{ label: `Enlist with ${theirs(f)}`, note: 'Merit you have earned counts toward your rank', pick: () => { c.war.enlist(f); close(); } }]),
      ...this.support().map((o) => ({ label: o.label, note: o.note, off: own ? o.off : 'Enlist first', pick: () => { close(); o.do(); } })), { label: 'Nothing', pick: close }] });
  }
  acts(feet: V3): Act[] {
    const out: Act[] = [], f = this.fight, A = this.arena, c = this.c; if (!this.B) return out;
    for (const p of this.pods) if (p.h <= 0) out.push({ key: `pod${p.at.x}`, pos: p.at, reach: 2.6, label: 'Use the supplies', do: () => { const k = c.armed.kit; k.heal(); for (const id of k.owned) k.mags[id] = SMALL_ARM[id].mag; if (f) for (const [g, t] of this.pals) if (!t.dead && g.pos.distanceTo(this.at) < 12) { g.hull = g.hullMax; g.shield = g.shieldMax; } p.t = 1e3; c.audio.reload('carbine'); c.say('Healed and reloaded', ''); } });
    if (!f || !A || this.B.side === null) return out;
    for (const [g, t] of this.pals) if (t.dead > 0.8 && g.pos.distanceTo(this.at) < 2.4) out.push({ key: `up${t.seed}`, pos: A.outTo(g.pos, V()), reach: 2.4, label: `Help ${t.name} up`, hold: 1.1, do: () => { f.lift(g, 0.75); t.dead = 0; if (!t.helped) c.war.earn(MERIT.lift); t.helped = true; c.audio.confirm(); } });
    const i = f.dropNear(this.at); if (i >= 0) { const d = f.drops[i]!, w = SMALL_ARM[d.arm]; if (!c.armed.kit.has(d.arm)) out.push({ key: `gun${i}`, pos: A.outTo(d.pos, V()), reach: 2, label: `Pick up the ${w.name}`, do: () => { const id = f.take(i); if (id) { c.armed.take(id); c.audio.reload(id); c.say(w.name, `By ${w.maker}.`); } } }); }
    void feet; return out;
  }
  sights(): Sight[] {
    const B = this.B; if (!B || B.siege.over !== null || this.far > 900) return [];
    const S = B.siege, me = B.side; return S.points.flatMap((p, i) => {
      if (me !== null && i !== S.goal(me) && i !== S.brink(me)) return []; const f = FACTIONS[p.owner ? B.at.comes : B.at.holds]!, up = V().copy(this.corners[i]!).normalize();
      return [{ key: `war${i}`, pos: V().copy(this.corners[i]!).addScaledVector(up, 11), label: me === null ? `Crossing ${LETTERS[i]}` : `${i === S.goal(me) ? 'Take' : 'Hold'} ${LETTERS[i]}`, sub: p.hot && Math.abs(p.hold) < 0.98 ? 'Contested' : `Held by ${theirs(f.id)}`, css: f.css, job: me !== null && i === S.goal(me), edge: me !== null && i === S.goal(me) }];
    });
  }
  goal() {
    const B = this.B; if (!B || B.side === null || B.siege.over !== null || this.far > 900) return null; const S = B.siege, i = S.goal(B.side), name = `Battle for ${B.at.city.name}`;
    return { title: name, step: i < 0 ? 'You hold every crossing. Keep them until the other side gives up.' : `Take crossing ${LETTERS[i]}. ${S.brink(B.side) >= 0 ? `Do not lose ${LETTERS[S.brink(B.side)]}.` : ''}` };
  }
  prompts(): [string, string][] { const B = this.B; return !B || B.siege.over !== null || this.far > 260 ? [] : [['Y', B.side === null ? 'Pick a side' : 'Radio for help']]; }
  collide(p: V3, r: number) { for (const w of this.works) if (w.at.distanceToSquared(p) < 60 * 60) w.collide(p, r); }
  floor(p: V3) { let f = -Infinity; for (const w of this.works) if (w.at.distanceToSquared(p) < 60 * 60) f = Math.max(f, w.floor(p)); return f; }
  blocked(p: V3) { for (const w of this.works) if (w.at.distanceToSquared(p) < 60 * 60 && w.blocked(p)) return true; return false; }
}

/** Helmets and the colours of the house, loud enough to be told apart across a smoky street. */
function outfit(f: number, role: Role, seed: number): Dress {
  const F = FACTIONS[f]!, robot = F.style === 'crystal', k = 0.42 + (hash32(seed, 9) % 16) / 100, c = role === 'officer' ? F.trim : F.hull, cloth: Dress['cloth'] = [c[0] * k + 0.01, c[1] * k + 0.01, c[2] * k + 0.01];
  return { cast: robot && role !== 'heavy' ? 5 : role === 'heavy' ? 3 : 1, scale: role === 'heavy' ? 1.3 : 1.02, cloth, trim: role === 'officer' ? F.light : F.trim, hat: robot && role !== 'heavy' ? undefined : role === 'officer' ? 1 : 2 };
}
