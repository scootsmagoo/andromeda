import * as THREE from 'three';
import { damp, smoothstep, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { ACT, Crowd, type Walkers } from '../render/crowd';
import { BLOOD } from '../render/guards';
import { Props } from '../render/crowd-props';
import { kinBlood } from '../render/kin';
import type { Ground } from '../render/figures';
import { Gore } from '../render/gore';
import type { Tracers } from '../render/tracers';
import type { World } from '../render/world';
import { FACTIONS } from '../universe/civ';
import type { CityLayout } from '../universe/citylayout';
import type { KeeperRole, Post } from '../universe/keepers';
import { kinTalk } from '../universe/kinlines';
import { properName } from '../universe/names';
import { deckKin } from '../universe/passers';
import { kinCast, kinOf } from '../universe/peoples';
import { GROWN, type Fall, type Folk } from './falls';
import type { Limb } from './gore';
import type { Footing } from './footing';
import { covered, gesture } from './nerves';
import { keeperAt, type Keeper } from './keepers';
import { Press } from './steer';
import { work } from './homework';
import { StreetLife } from './streetlife';

/** A free stretch to walk: footing axes. */
export interface Path { pos: THREE.Vector3; dir: THREE.Vector3; length: number; /** A job to be done here, by one person who stays, and whether they do it sitting down. */ post?: string; sit?: boolean; /** What their hands do there: writes an `ACT` at `o`. `k` is how much their mind is on it, 0 to 1. */ act?(t: number, k: number, A: Float32Array, o: number): void }
/** People with names and jobs, where there are any. */
export interface Company {
  /** Somebody who belongs at a point (footing axes), or -1 for a stranger. */
  pick(p: THREE.Vector3, rng: Rng, post?: string): number;
  /** What those behind the counters are made to wear, if it is not up to them. */
  keeps?: { cloth: readonly number[]; trim: readonly number[]; cast: number };
  look(id: number): { seed: number; scale: number; cast: number; uniform: readonly number[]; /** Second colour. */ trim?: readonly number[]; hat?: number };
  talk(id: number): { name: string; line: string };
  /** Somebody else draws this one, in armour: told where they are at every step. */
  armour?(id: number, slot: number, p: THREE.Vector3, face: THREE.Vector3, speed: number, dt: number): boolean;
  /** How likely somebody is to be standing at their post here, 0 to 1. */
  posted(p: THREE.Vector3): number;
}
interface Soul extends Folk { /** Number on the roster, or -1. */ who: number; path: Path; at: number; way: number; pace: number; want: number; /** Chance of standing still. */ idle: number; till: number; h: number; look: number; live: boolean; /** Place in the crowd. */ slot: number; /** Drawn by somebody else, in armour. */ plated: boolean; /** Seconds of fright left, and what of. */ fear: number; from: THREE.Vector3; /** Metres to the right of their path, to let somebody by. */ side?: number }
/** Somebody behind a counter. They keep the first slots in the crowd. */
interface Clerk { who: Keeper | null; guest?: Guest; post: Pick<Post<THREE.Vector3>, 'pos' | 'face' | 'front'>; face: THREE.Vector3; look: number; folk?: Folk; /** Nobody is near enough to see what becomes of them. */ far?: boolean; /** Seconds of fright left. */ fear?: number }
/** Somebody waiting about by the counters for the player in particular. */
export interface Guest { id: string; name: string; note: string; look: { cast: number; scale: number; cloth: readonly number[]; trim: readonly number[]; seed: number }; /** A place of their own to stand, if they have one, in footing axes. */ post?: Pick<Post<THREE.Vector3>, 'pos' | 'face' | 'front'>; /** Behind a counter: how far off they can be spoken to. */ reach?: number; /** For those who were put there by a layer of the outdoors: what talking to them does. */ meet?(): void; /** What their hands and knees are at while nobody bothers them (`ACT` numbers from `o`), and how fast their feet go. */ pose?(act: Float32Array, o: number): void; pace?: number }
/** Slots kept for them, and how close a customer has to be before they look up. */
const CLERKS = 10, REGULARS = 22, HOSTED = 46, NOTICE = 6.5;
/** What they wear to work: linear cloth, and which body it goes on. Bodies are the crowd's: 0 coat, 1 work suit, 2 hood, 3 stocky, 4 tall, 5 robot. */
const DRESS: Record<KeeperRole, { cloth: readonly [number, number, number]; cast: readonly number[] }> = {
  market: { cloth: [0.25, 0.1, 0.04], cast: [0, 3, 4] }, work: { cloth: [0.07, 0.13, 0.2], cast: [0, 5, 3] }, hunt: { cloth: [0.13, 0.035, 0.035], cast: [0, 2, 4] },
  yard: { cloth: [0.24, 0.14, 0.035], cast: [1, 3, 5] }, arms: { cloth: [0.08, 0.095, 0.055], cast: [1, 3, 0] }, groups: { cloth: [0.13, 0.075, 0.2], cast: [4, 0, 2] },
};

const ANY = [
  'You walk like someone with excellent knees.', 'I have been waiting for a ship since Tuesday. I do not know which Tuesday.', 'Is it true androids dream? I do, and I am not sure I recommend it.',
  'Lovely weather. For here, I mean.', 'Everyone says they are only passing through. I said it eleven years ago.', 'My cousin landed on a gas giant once. Well. Toward it.',
  'If a monolith gives you advice, get a second opinion.', 'You have kind lights.', 'The best soup is always one gate further along.', 'They say there are eighty billion stars out there. I have seen four.',
  'I collect rocks. Have you any rocks?', 'Claude, is it? There was a Claude through here last week. Also polite.', 'Do not mind me, I am working out if I left the lamp on. On another planet.',
  'I once saw a sky whale eat a kite. Nobody believes me.', 'You are taller than I thought you would be, and I had not thought about it.',
];
const LOCAL: readonly (readonly string[])[] = [
  ['Every Compact house keeps one lantern lit for strangers. Tonight that is you.', 'Buy low, sell high, and never trade with your own mother.', 'The Compact has only ever lost one war. We bought it back afterwards.'],
  ['The Assembly runs on time. Nobody is sure which time.', 'I voted on the colour of this walkway. Twice.', 'There is a committee for that. There is a committee for this conversation, too.'],
  ['That wall used to be a freighter. So did that one.', 'In Rustwake we say: if it still hums, it still has a job.', 'Careful where you stand. Somebody might fix you.'],
  ['We heard you before you landed. Your engines are a little flat.', 'I used to be three people. It is quieter now.', 'The Choir keeps a seat for you, cousin. It is not urgent. Nothing is.'],
  ['This street is a hybrid. Mostly fern.', 'Water something before you go. It is considered polite.', 'My house flowered this spring. We had to climb in through the window.'],
  ['Chins up! Sorry. It is a reflex now.', 'Everyone here is happy. There was a survey. It had one box.', 'My street used to have a bend in it. We do not talk about the bend.', 'He waved at my balcony once. I have not washed the balcony.', 'I am in the front row this year. My cousin was in the front row last year. He says it is mostly fans.', 'I love him. I have the certificate. It is renewed monthly.'],
];

/** The people around the player, on whatever is being walked on. */
/** How far off somebody is to be spoken to: right in front of their counter is as near as one gets, whoever keeps the next one. */
const near = (p: { pos: THREE.Vector3; front: THREE.Vector3 }, reach: number | undefined, f: THREE.Vector3) => { const d = p.pos.distanceTo(f); return reach && d < reach ? Math.min(d, p.front.distanceTo(f)) : d; };
/** More people out there than these, kept and drawn by somebody else: who of them is near enough to matter, and what comes of talking to them. Footing axes. */
export interface Others { readonly folk: readonly Folk[]; nearest(f: THREE.Vector3, reach: number): { id: number; pos: THREE.Vector3; d: number } | null; talk(id: number, times: number): { name: string; line: string } | null; scare(p: THREE.Vector3, loud: number): void }
export class People {
  others: Others | null = null;
  private group = new THREE.Group();
  private crowd: Crowd;
  private souls: Soul[] = [];
  private data: Walkers;
  private anchor = new THREE.Vector3();
  private paths: Path[] = [];
  private fetched = new THREE.Vector3(1e12, 0, 0);
  private rng: Rng;
  private turn = 0;
  private parent: THREE.Object3D;
  private clerks: Clerk[] = [];
  private gone = new Set<string>();
  private opened = -1;
  /** Fewer than there is room for, where only so many live. */
  limit = Infinity;
  /** Crowd slots before the first passer-by. */
  private kept: number;

  /**
   * `find` lists stretches of pavement around a point. Decks have one list; streets change as you go.
   * `posts` are counters with a keeper each, who are the same people for the same `house`.
   */
  constructor(world: World, private on: Footing, private faction: number, private find: (p: THREE.Vector3) => Path[], private max: number, seed: number, private company: Company | null = null, private posts: readonly Post<THREE.Vector3>[] | null = null, private house = seed, private guests: readonly Guest[] = [], /** People with a place of their own in town. The list may change as the player goes about. */ private regulars: Guest[] | null = null, /** Streets with a life of their own, in place of strolling to and fro. */ town: CityLayout | null = null) {
    const slots = max + (this.kept = (posts ? CLERKS : 0) + (regulars ? REGULARS + HOSTED : 0));
    this.rng = new Rng(seed);
    this.parent = on.body ? on.body.group : world.scene;
    this.parent.add(this.group);
    this.crowd = town ? new Crowd(world, on.body!.lit, this.group, slots, 14, 13) : new Crowd(world, on.body ? on.body.lit : world.self, this.group, slots);
    this.data = { count: 0, pos: new Float32Array(slots * 3), dir: new Float32Array(slots * 3), up: new Float32Array(slots * 3), speed: new Float32Array(slots), seed: new Uint32Array(slots) };
    Object.assign(this.data, { scale: new Float32Array(slots).fill(1), uniform: new Float32Array(slots * 3).fill(-1), trim: new Float32Array(slots * 3).fill(-1), cast: new Uint8Array(slots).fill(255) });
    if (company && !town) this.data.hat = new Uint8Array(slots);
    Object.assign(this.data, { act: new Float32Array(slots * ACT), tumble: new Float32Array(slots * 5), rag: new Float32Array(slots * 46), gaze: new Float32Array(slots * 2), idle: new Uint8Array(slots).fill(255) });
    if (town) {
      this.data.scale!.fill(0);
      this.props = new Props(this.group, on.body!.lit);
      this.street = new StreetLife(on, town, max, this.kept, seed, this.props, () => this.find(this.on.toLocal(this.focus, foc)));
    }
    this.open();
  }
  private focus = new THREE.Vector3();
  /** A gun being pointed, footing axes. */
  menace: { p: THREE.Vector3; d: THREE.Vector3 } | null = null;
  /** Turns a head towards `at`, as far as necks go. Whoever has nothing to look at looks where they like. */
  private look(i: number, p: THREE.Vector3, face: THREE.Vector3, up: THREE.Vector3, at: THREE.Vector3 | null, dt: number) {
    const G = this.data.gaze!, o = i * 2; let to = 0, k = 0;
    if (at) { aim.copy(at).sub(p); aim.addScaledVector(up, -aim.dot(up)); if (aim.lengthSq() > 0.04) { to = Math.atan2(side.copy(face).cross(aim).dot(up), face.dot(aim)); k = Math.abs(to) < 1.9 ? 1 : 0; } }
    if (k) G[o] = G[o]! + (Math.min(1.15, Math.max(-1.15, to)) - G[o]!) * damp(6, dt);
    G[o + 1] = G[o + 1]! + (k - G[o + 1]!) * damp(k ? 5 : 2, dt);
  }
  street: StreetLife | null = null;
  /** Everybody about who could be run into or shot, those with a doorstep or a counter of their own included. */
  get folk(): readonly Folk[] {
    all.length = 0;
    if (this.street) for (const s of this.street.people) all.push(s); else for (const s of this.souls) all.push(s);
    this.clerks.forEach((c, i) => { const f = (c.folk ??= { p: c.post.pos, face: c.face, scale: c.guest?.look.scale ?? 1, here: 0, seed: this.data.seed[i]!, rooted: !!c.who }); f.here = (this.data.scale![i]! > 0 || f.hit?.gone) && !(f.hit?.dead && c.far) ? 1 : 0; all.push(f); });
    if (this.others) for (const f of this.others.folk) all.push(f);
    return all;
  }
  private slotOf(f: Folk): number { const s = (f as { slot?: number }).slot; return s !== undefined ? s : this.clerks.findIndex((c) => c.folk === f); }
  /** Where their joints are drawn, planet axes. */
  joints(f: Folk, out: Float64Array): boolean {
    const i = this.slotOf(f);
    if (i < 0 || (f as Partial<Soul>).plated || !this.crowd.joints(i, out)) return false;
    for (let k = 0; k < out.length; k += 3) { out[k] = out[k]! + this.anchor.x; out[k + 1] = out[k + 1]! + this.anchor.y; out[k + 2] = out[k + 2]! + this.anchor.z; }
    return true;
  }
  /** What somebody is full of. */
  blood(f: Folk): Rgb { const i = this.slotOf(f), k = this.crowd.kin(i); return k >= 0 ? kinBlood(k) : BLOOD[this.crowd.sort(i)] ?? BLOOD[0]!; }
  wound(f: Folk, at: THREE.Vector3, size: number) { const i = this.slotOf(f); if (i >= 0) this.crowd.wound(i, tmp.copy(at).sub(this.anchor), size, this.blood(f)); }
  /** Takes something off somebody. `vel` in planet axes; `gore` is whoever keeps the mess. */
  sever(gore: Gore, f: Folk, limb: Limb, vel: THREE.Vector3, burst: boolean) { return f.scale >= GROWN && gore.sever(f, this.slotOf(f), limb, vel, this.blood(f), burst); }
  /** Everything back where it was. The clinic charges by the limb. */
  heal(f: Folk) { const i = this.slotOf(f); if (i >= 0) this.crowd.clean(i); }
  /** For whoever draws what is spilt: `to` and `way` go from the planet's axes to theirs. */
  spill(T: Tracers, to: (p: THREE.Vector3) => THREE.Vector3, way: (d: THREE.Vector3) => THREE.Vector3) { return new Gore(this.crowd, T, (p) => to(p.add(this.anchor)), way); }
  tint(f: Folk, rgb: Rgb, k: number) { const i = this.slotOf(f); if (i >= 0) this.crowd.tint(i, rgb, k); }
  /** Writes somebody down where they have been thrown instead of where they ought to be. */
  private fallen(i: number, h: Fall) {
    const D = this.data;
    tmp.copy(h.pos).sub(this.anchor).toArray(D.pos, i * 3); h.face.toArray(D.dir, i * 3); D.speed[i] = h.speed;
    D.act!.set(h.act, i * ACT); h.turn.toArray(D.tumble!, i * 5); D.tumble![i * 5 + 4] = h.high;
    D.idle![i] = 0; D.rag!.set(h.bones, i * 46);
    if (h.gone) D.scale![i] = 0;
  }
  private props: Props | null = null;
  private press = new Press();
  private lie: Ground = { up: new THREE.Vector3(0, 1, 0), gravity: 9.8, alt: (p) => { lo.copy(p).add(this.anchor); return this.on.height(lo) - this.on.floor(lo); } };

  private hosted = new Map<unknown, readonly Guest[]>(); private stale = false;
  /** People a layer of the outdoors has standing about somewhere, or none any more. Each needs a `post`. */
  host(who: unknown, list: readonly Guest[] | null) { if (list) this.hosted.set(who, list); else if (!this.hosted.delete(who)) return; this.stale = true; }
  /** What has been done to one of the guests, if anything. */
  felt(id: string): Fall | null { return this.clerks.find((c) => c.guest?.id === id)?.folk?.hit ?? null; }
  /** Puts a keeper at every post. A deck still being built has none yet, so this is asked again later. */
  private open() {
    const D = this.data, was = this.clerks;
    this.clerks = (this.posts ?? []).slice(0, CLERKS).map((post, i): Clerk => {
      const who = keeperAt(hash32(this.house, 0x5e11, 'market work hunt yard arms groups'.indexOf(post.role)), post.role, this.faction), d = DRESS[post.role], cast = d.cast[hash32(who.seed, 3) % d.cast.length]!;
      D.seed[i] = who.seed;
      D.cast![i] = cast;
      D.uniform!.set(d.cloth, i * 3);
      const own = this.company?.keeps;
      if (own) { D.cast![i] = own.cast; D.uniform!.set(own.cloth, i * 3); D.trim!.set(own.trim, i * 3); }
      return { who, post, face: post.face.clone(), look: 0 };
    });
    this.guests.slice(0, this.posts?.length ? CLERKS - this.clerks.length : 0).forEach((g, n) => {
      const p = this.posts![(n * 2 + 1) % this.posts!.length]!, i = this.clerks.length, up = this.on.up(p.front, new THREE.Vector3()), side = p.face.clone().cross(up).normalize();
      // Beside a queue, not in it. The other side will do if there is a wall in the way.
      const spots = [2.3, -2.3, 3.2].map((k) => { const at = p.front.clone().addScaledVector(side, k).addScaledVector(p.face, 0.7), was = at.clone(); this.on.collide(at, 0.45); return { at, off: at.distanceTo(was) }; });
      const { at } = spots.find((s) => s.off < 0.2) ?? spots.sort((a, b) => a.off - b.off)[0]!, h = this.on.floor(at);
      if (h > -Infinity) this.on.setHeight(at, h);
      D.seed[i] = g.look.seed;
      D.cast![i] = g.look.cast;
      D.uniform!.set(g.look.cloth, i * 3);
      D.trim!.set(g.look.trim, i * 3);
      this.clerks.push({ who: null, guest: g, post: { pos: at, face: p.face.clone(), front: at }, face: p.face.clone(), look: 0 });
    });
    for (const g of [...(this.regulars ?? []).slice(0, REGULARS), ...[...this.hosted.values()].flat()].slice(0, this.kept - this.clerks.length)) {
      const i = this.clerks.length;
      D.seed[i] = g.look.seed;
      D.cast![i] = g.look.cast;
      D.uniform!.set(g.look.cloth, i * 3);
      D.trim!.set(g.look.trim, i * 3);
      this.clerks.push({ who: null, guest: g, post: g.post!, face: g.post!.face.clone(), look: 0 });
    }
    // Whoever was here already is the same person, fallen over or not.
    this.clerks.forEach((c, i) => { const w = c.guest && was.find((q) => q.guest?.id === c.guest!.id); if (w) { c.folk = w.folk; c.face = w.face; c.look = w.look; c.fear = w.fear; } if (was[i]?.guest && was[i]!.guest!.id !== c.guest?.id) this.crowd.clean(i); });
    // Empty slots are nobody at all.
    for (let i = this.clerks.length; i < this.kept; i++) D.scale![i] = 0;
  }
  private serve(dt: number, f: THREE.Vector3) {
    const here = (this.posts?.length ?? 0) + (this.regulars?.length ?? 0) * 100;
    if (this.kept && (this.opened !== here || this.stale)) { this.opened = here; this.stale = false; this.open(); }
    const D = this.data;
    this.clerks.forEach((c, i) => {
      const { pos, face } = c.post, d = pos.distanceTo(f), up = this.on.up(pos, upv);
      // Not through the floor of another deck.
      D.scale![i] = d < 170 && !(c.guest && this.gone.has(c.guest.id)) ? c.guest?.look.scale ?? 1 : 0;
      c.far = d > 130;
      c.look += ((d < NOTICE && !c.guest?.pose ? 1 : 0) - c.look) * damp(4, dt);
      aim.copy(f).sub(pos).addScaledVector(up, -aim.dot(up));
      const to = aim.lengthSq() > 0.01 ? Math.atan2(dir.copy(face).cross(aim.normalize()).dot(up), face.dot(aim)) : 0;
      // They look round as far as a counter allows, and not over their shoulder.
      dir.copy(face).applyAxisAngle(up, Math.min(Math.max(to, -1.25), 1.25) * c.look);
      const off = Math.atan2(aim.copy(c.face).cross(dir).dot(up), c.face.dot(dir));
      c.face.applyAxisAngle(up, off * damp(5, dt)).normalize();
      // Short people get a box to stand on.
      tmp.copy(pos).addScaledVector(up, D.cast![i] === 3 && !c.guest ? 0.5 : 0).sub(this.anchor).toArray(D.pos, i * 3);
      c.face.toArray(D.dir, i * 3);
      up.toArray(D.up, i * 3);
      if (D.tumble) { D.tumble.fill(0, i * 5, i * 5 + 5); D.rag![i * 46] = 0; if (D.act) D.act.fill(0, i * ACT, i * ACT + ACT); D.speed[i] = 0; if (c.folk?.hit) this.fallen(i, c.folk.hit); else { D.idle![i] = 255; c.guest?.pose?.(D.act!, i * ACT); D.speed[i] = c.guest?.pace ?? 0; if (covered(this.menace, pos, this.on.up(pos, upv))) { c.fear = 3; D.act!.set([0.34, 1.68, -0.16, 1, -0.34, 1.68, -0.16, 1], i * ACT); } else if ((c.fear = (c.fear ?? 0) - dt) > 0) { const k = Math.min(1, c.fear * 2); D.act!.set([0.18, 1.5, -0.12, k, -0.18, 1.5, -0.12, k, 0.7 * k, 0.3 * k], i * ACT); } } }
    });
  }

  /** Something loud and unwelcome, footing axes. Those without a rifle of their own run for it, or get down where they are. */
  scare(p: THREE.Vector3, loud: number) {
    this.others?.scare(p, loud); for (const c of this.clerks) if (c.post.pos.distanceTo(p) < loud) c.fear = 8;
    if (this.street) return this.street.scare(p, loud);
    for (const s of this.souls) if (!s.hit && s.p.distanceTo(p) < loud * 1.1) { s.fear = 9 + (s.seed % 60) / 10; s.from.copy(p); }
  }

  /** Paths nobody has a claim to. */
  private free: Path[] = [];
  private seat(s: Soul, f: THREE.Vector3, fresh: boolean) {
    const rng = this.rng;
    for (let i = 0; !s.path.post && i < 14; i++) {
      // Long halls hold more people than doorsteps do.
      const a = rng.pick(this.free), b = rng.pick(this.free), p = this.on.station && b.length > a.length ? b : a;
      // One person to a stool. Whoever finds it taken goes for a walk.
      if (i < 13 && p0(p) && this.souls.some((o) => o !== s && o.path === p)) continue;
      s.path = p;
      s.at = rng.next() * p.length;
      if (fresh || this.on.station || this.where(s, tmp).distanceTo(f) > 45) break;
    }
    s.way = s.path.post || rng.chance(0.5) ? 1 : -1;
    s.idle = this.company?.posted(this.where(s, tmp)) ?? 0.2;
    s.want = p0(s.path) || rng.chance(s.idle) ? 0 : rng.range(0.9, 1.6);
    s.pace = s.want;
    s.till = rng.range(8, 50);
    s.face.copy(s.path.dir).multiplyScalar(s.way);
    s.who = this.company?.pick(this.where(s, tmp), rng, s.path.post) ?? -1;
    s.seed = s.who >= 0 ? this.company!.look(s.who).seed : rng.seed();
    // A few of everybody pass through a station.
    if (this.on.station && !this.company) { const kin = deckKin(FACTIONS[this.faction]?.style ?? 'clean', s.seed); this.data.cast![s.slot] = kin ? kinCast(kin) : 255; }
    s.h = this.on.floor(this.where(s, tmp));
    s.live = s.h > -Infinity;
  }
  /** Hands on the desk, for whoever has one. They leave off when they are looked at. */
  private toil(s: Soul, i: number, time: number) {
    const A = this.data.act!, o = i * ACT, t = time + (s.seed % 97), k = s.path.sit ? 1 - s.look : 0, tap = (n: number) => Math.max(0, Math.sin(t * 7 + n) * Math.sin(t * 1.3 + n * 2)) * 0.03, reach = 0.05 * Math.sin(t * 0.31);
    A.fill(0, o, o + ACT);
    if (s.path.act) return s.path.act(t, 1 - s.look, A, o);
    if (!s.path.sit) return;
    A.set([0.19 + reach, 0.86 + tap(0), -0.46, k, -0.19 + reach, 0.86 + tap(2), -0.46, k, 3, 0.12 * k, 0.12 * Math.sin(t * 0.23) * k, 0], o);
  }
  /** What fright has somebody do: null for nothing, 0 to run, up to 1 to get down with their hands over their head. */
  private fright(s: Soul, dt: number): number | null {
    if (s.fear <= 0) return null;
    s.fear -= dt;
    if (s.plated) return null;
    const ease = Math.min(1, s.fear * 2);
    if (s.path.post || s.path.length < 6) { s.pace = 0; return ease; }
    s.way = aim.copy(s.p).sub(s.from).dot(s.path.dir) >= 0 ? 1 : -1;
    const stuck = s.way > 0 ? s.at >= s.path.length - 0.05 : s.at <= 0.05;
    s.pace += ((stuck ? 0 : 3.6 + (s.seed % 5) * 0.3) - s.pace) * damp(6, dt);
    return stuck ? ease : 0;
  }
  private where(s: Soul, out: THREE.Vector3) {
    return out.copy(s.path.pos).addScaledVector(s.path.dir, s.at);
  }

  /** The streets have changed, or who lives in them. Whoever is out stays out. */
  refresh(limit: number) { this.limit = limit; this.fetched.set(1e12, 0, 0); this.souls.length = Math.min(this.souls.length, limit); }

  update(dt: number, time: number, focusWorld: THREE.Vector3, camWorld: THREE.Vector3) {
    const f = this.on.toLocal(this.focus.copy(focusWorld), foc);
    if (!this.street && f.distanceTo(this.fetched) > 45 && (this.on.body || !this.paths.length)) {
      const first = !this.paths.length;
      this.paths = this.find(f);
      this.fetched.copy(f);
      const jobs = this.paths.filter((p) => p.post);
      this.free = jobs.length ? this.paths.filter((p) => !p.post) : this.paths;
      const n = this.limit < Infinity ? Math.min(this.max, this.limit) : Math.min(this.max, jobs.length + Math.round(this.free.length * (!this.on.station ? 1.3 : (this.company?.posted(this.paths[0]?.pos ?? f) ?? 0) > 0.5 ? 1.8 : 3)));
      while (this.paths.length && this.souls.length < n) {
        const s: Soul = { who: -1, path: jobs[this.souls.length] ?? this.free[0]!, at: 0, way: 1, pace: 0, want: 0, idle: 0, till: 0, face: new THREE.Vector3(1, 0, 0), seed: 0, h: 0, look: 0, live: true, p: new THREE.Vector3(), scale: 1, here: 1, slot: this.souls.length + this.kept, plated: false, fear: 0, from: new THREE.Vector3() };
        this.seat(s, f, first);
        if (s.who >= 0) {
          const l = this.company!.look(s.who), i = this.souls.length + this.kept, D = this.data;
          D.scale![i] = s.scale = l.scale;
          D.cast![i] = l.cast;
          D.uniform!.set(l.uniform, i * 3);
          if (l.trim) D.trim!.set(l.trim, i * 3);
          if (D.hat) D.hat[i] = l.hat ?? 0;
        }
        this.souls.push(s);
      }
    }
    if (f.distanceToSquared(this.anchor) > 300 * 300) { this.anchor.copy(f); this.crowd.sweep(); }
    const D = this.data, up = upv;
    let n = this.clerks.length;
    this.turn++;
    this.serve(dt, f);
    if (!this.street && this.souls.length) {
      const P = this.press; P.begin(f, this.on.up(f, up)); P.add(-1, -1, f, up, 0, 0.32);
      for (const s of this.souls) if (s.here && Math.abs(this.on.height(s.p) - this.on.height(f)) < 2) P.add(s.slot, s.slot, s.hit ? s.hit.pos : s.p, s.face, s.hit ? 0 : s.pace, 0.27);
    }
    this.souls.forEach((s, j) => {
      const i = j + this.kept;
      s.here = s.live && s.h > -Infinity ? 1 : 0;
      if (D.tumble) { D.tumble.fill(0, i * 5, i * 5 + 5); D.rag![i * 46] = 0; }
      if (s.hit) {
        // Out of the armour and into the crowd, who know how to fall over.
        if (s.plated) { s.plated = false; if (D.hat) D.hat[i] = 2; }
        D.scale![i] = s.scale; D.seed[i] = s.seed; s.fear = 0;
        this.on.up(s.p, up).toArray(D.up, i * 3);
        this.fallen(i, s.hit);
        n = i + 1;
        return;
      }
      D.idle![i] = 255;
      if (this.on.body && this.paths.length && this.where(s, tmp).distanceTo(f) > 210) this.seat(s, f, false);
      const near = this.where(s, tmp).distanceTo(f);
      // People notice someone standing right in front of them.
      s.look += ((near < 2.6 ? 1 : 0) - s.look) * damp(4, dt);
      s.till -= dt;
      if (s.till < 0) {
        s.till = this.rng.range(6, 45);
        s.want = p0(s.path) || this.rng.chance(Math.max(0.25, s.idle)) ? 0 : this.rng.range(0.9, 1.6);
      }
      const held = !s.plated && s.scale >= GROWN && covered(this.menace, s.p, up.set(0, 1, 0)), cower = held ? null : this.fright(s, dt);
      if (held) { s.fear = Math.max(s.fear, 3); s.from.copy(f); s.look = Math.max(s.look, 0.9); s.pace = 0; }
      if (cower === null) s.pace += (s.want * (near < 1.6 ? 0 : 1) - s.pace) * damp(3, dt);
      s.at += s.pace * s.way * dt;
      if (s.at < 0 || s.at > s.path.length) {
        s.at = Math.min(Math.max(s.at, 0), s.path.length);
        if (cower === null) s.way *= -1;
      }
      this.where(s, tmp);
      if ((this.turn + i) % 10 === 0) s.h = this.on.floor(tmp);
      if (!s.live || s.h === -Infinity) return;
      this.on.setHeight(tmp, s.h);
      this.on.up(tmp, up);
      dir.copy(s.path.dir).multiplyScalar(s.way);
      if (near < 40 && !s.path.post) {
        // To one side for whoever is coming, and back again. The side stays the same side of the path when they turn round.
        side.copy(s.path.dir).cross(up).normalize(); s.side = (s.side ?? 0) + ((s.pace > 0.1 ? this.press.dodge(s.slot, dir, side, s.pace) * 0.75 : s.side ?? 0) - (s.side ?? 0)) * damp(3, dt);
        if (Math.abs(s.side) > 0.01) { tmp.addScaledVector(side, s.side); this.on.collide(tmp, 0.3); }
      }
      s.p.copy(tmp);
      if (s.look > 0.01 && cower === null) dir.lerp(aim.copy(f).sub(tmp).normalize(), s.look);
      dir.addScaledVector(up, -dir.dot(up));
      if (dir.lengthSq() > 1e-6) {
        // Turned by angle: blending two opposite directions goes nowhere, and they would walk off backwards.
        const off = Math.atan2(aim.copy(s.face).cross(dir.normalize()).dot(up), s.face.dot(dir));
        s.face.applyAxisAngle(up, off * damp(7, dt)).addScaledVector(up, -s.face.dot(up)).normalize();
        // Nobody sets off before they have come about.
        if (Math.abs(off) > 0.9 && s.look < 0.5) s.pace *= Math.exp(-dt * 14);
      }
      if (s.who >= 0 && this.company?.armour?.(s.who, i, tmp, s.face, s.pace, dt)) { s.plated = true; D.scale![i] = 0; n = i + 1; return; }
      s.plated = false;
      tmp.sub(this.anchor).toArray(D.pos, i * 3);
      s.face.toArray(D.dir, i * 3);
      up.toArray(D.up, i * 3);
      D.speed[i] = s.pace;
      D.seed[i] = s.seed;
      if (s.path.post && D.act) this.toil(s, i, time); else D.act!.fill(0, i * ACT, i * ACT + ACT);
      this.look(i, s.p, s.face, up, near < 5 ? f : null, dt);
      if (held) D.act!.set([0.34, s.path.sit ? 1.3 : 1.68, -0.16, 1, -0.34, s.path.sit ? 1.3 : 1.68, -0.16, 1], i * ACT);
      else if (cower) { const o = i * ACT, A = D.act!, k = cower, sat = s.path.sit; A.set([0.18, sat ? 1.15 : 1.5, -0.12, k, -0.18, sat ? 1.15 : 1.5, -0.12, k], o); if (sat) A[o + 9] = 0.45 * k; else { A[o + 8] = 0.95 * k; A[o + 9] = 0.3 * k; } }
      n = i + 1;
    });
    if (this.street) {
      const S = this.street, b = this.on.body!, P = this.props!;
      P.anchor.copy(this.anchor);
      P.begin(time);
      D.scale!.fill(0, this.kept);
      S.nerves.gun = this.menace;
      S.update(dt, time, f, 1 - smoothstep(-0.12, 0.05, up.copy(focusWorld).sub(b.pos).normalize().dot(b.sunDir)));
      for (const s of S.people) {
        const i = s.slot, j = i * 3, o = i * ACT, A = D.act!;
        tmp.copy(s.p).sub(this.anchor).toArray(D.pos, j);
        s.face.toArray(D.dir, j);
        this.on.up(s.p, up).toArray(D.up, j);
        D.speed[i] = Math.max(s.speed, s.step ?? 0); D.seed[i] = s.seed; D.scale![i] = s.scale * smoothstep(0, 1, s.here); D.cast![i] = s.cast; D.idle![i] = s.idle;
        if (s.coat) { D.uniform!.set(s.coat, j); D.trim!.set(s.trim, j); } else D.uniform![j] = -1;
        A.fill(0, o, o + ACT);
        D.tumble!.fill(0, i * 5, i * 5 + 5); D.rag![i * 46] = 0;
        if (s.hit) { this.fallen(i, s.hit); continue; }
        const dist = s.p.distanceToSquared(f);
        if (dist < 900) this.look(i, s.p, s.face, up, s.idle === 3 && dist > 6 ? null : dist < 20 + (s.seed % 30) ? f : S.nearest(s.p, 22), dt); else D.gaze![i * 2 + 1] = 0;
        if (s.sit) A[o + 8] = s.sit;
        if (s.nerve && (s.nerve.k > 0.02 || s.nerve.sore > 0)) gesture(s.nerve, s.seed, !!s.sit, time, A, o);
        else if (s.plays) {
          // One hand on the strings, the other going up and down the neck.
          const k = this.crowd.sizeOf(i, s.seed, s.cast), t = time * 5.2 + s.slot;
          A.set([0.1 + 0.03 * Math.sin(t), (0.98 + 0.05 * Math.sin(t)), -0.27, 1, -0.4 - 0.05 * Math.sin(time * 0.9), 1.2 + 0.03 * Math.sin(time * 0.9), -0.24, 1, 0, 0.06 + 0.04 * Math.sin(time * 2.6), 0.08 * Math.sin(time * 1.3), 0], o);
          if (s.here > 0.5) P.lute(s.p, s.face, up, k);
        } else if (s.does && dist < 8100) work(s.does, s.seed, !!s.sit, time, A, o);
      }
      P.end();
      n = D.scale!.length;
    }
    D.count = n;
    if (this.on.body) this.group.position.copy(this.anchor);
    else {
      this.group.quaternion.copy(this.on.quat);
      this.group.position.copy(this.anchor).applyQuaternion(this.on.quat).add(this.on.pos).sub(camWorld);
    }
    this.group.updateMatrixWorld();
    this.lie.up.copy(this.on.up(this.anchor, up)); this.lie.gravity = this.on.gravity; this.crowd.ground = this.lie;
    // Night streets still have lamps over them.
    const b = this.on.body;
    const night = b ? 1 - smoothstep(-0.08, 0.12, up.copy(focusWorld).sub(b.pos).normalize().dot(b.sunDir)) : 0;
    // Decks are lit from above, and faces look down out of it. The rest comes back off floors and counters.
    this.crowd.ambient.setRGB(0.42, 0.33, 0.23).multiplyScalar(b ? night : 0.8);
    this.crowd.update(dt, time, D, this.on.toLocal(camWorld, tmp).sub(this.anchor));
  }

  /** Whoever is serving at the counter somebody is standing at. */
  keeper(focusWorld: THREE.Vector3, reach: number): Keeper | null {
    const f = this.on.toLocal(focusWorld, foc);
    let best: Keeper | null = null, bd = reach;
    for (const { who, post, folk } of this.clerks) {
      if (folk?.hit) continue;
      const d = Math.min(post.front.distanceTo(f), post.pos.distanceTo(f));
      if (who && d < bd) { bd = d; best = who; }
    }
    return best;
  }
  /** Every counter here and who is at it, `pos` just over their head, in system space. */
  keepers(): { role: KeeperRole; name: string; pos: THREE.Vector3 }[] {
    return this.clerks.flatMap(({ who, post }) => (who ? [{ role: who.role, name: who.name, pos: this.over(post.pos) }] : []));
  }
  private over(p: THREE.Vector3) { return this.on.up(p, new THREE.Vector3()).multiplyScalar(2.1).add(p).applyQuaternion(this.on.quat).add(this.on.pos); }
  /** Somebody who was waiting has got what they came for. */
  excuse(id: string) { this.gone.add(id); }
  /** The same for whoever is waiting for the player, `d` metres off. */
  waiting(focusWorld: THREE.Vector3): { guest: Guest; d: number; pos: THREE.Vector3 }[] {
    const f = this.on.toLocal(focusWorld, foc);
    return this.clerks.flatMap(({ guest, post, folk }) => (guest && !folk?.hit && !this.gone.has(guest.id) ? [{ guest, d: near(post, guest.reach, f), pos: this.over(post.pos) }] : []));
  }

  /** Whoever is around, nearest first, for the display. */
  around(focusWorld: THREE.Vector3, reach: number, count: number): THREE.Vector3[] {
    const f = this.on.toLocal(focusWorld, foc);
    if (this.street) return this.street.people.map((s) => ({ s, d: s.p.distanceTo(f) })).filter((x) => x.d < reach && x.d > 3).sort((a, b) => a.d - b.d).slice(0, count).map(({ s }) => this.over(s.p));
    return this.souls.filter((s) => s.live && !s.hit).map((s) => ({ s, d: this.where(s, tmp).distanceTo(f) })).filter((x) => x.d < reach && x.d > 3).sort((a, b) => a.d - b.d).slice(0, count)
      .map(({ s }) => {
        const p = this.where(s, new THREE.Vector3());
        this.on.setHeight(p, s.h + 2.1);
        return p.applyQuaternion(this.on.quat).add(this.on.pos);
      });
  }

  /** Someone close enough to talk to. */
  nearest(focusWorld: THREE.Vector3, reach: number): { id: number; pos: THREE.Vector3 } | null {
    const f = this.on.toLocal(focusWorld, foc);
    if (this.street) {
      const near = this.street.people.reduce<{ s: StreetLife['people'][0]; d: number } | null>((b, s) => { const d = s.p.distanceTo(f); return d < (b?.d ?? reach) && !s.plays && !s.hit?.dead ? { s, d } : b; }, null);
      const more = this.others?.nearest(f, near?.d ?? reach); if (more) return more;
      return near && { id: near.s.seed, pos: near.s.p.clone() };
    }
    let best: Soul | null = null, bd = reach;
    for (const s of this.souls) {
      const d = this.where(s, tmp).distanceTo(f);
      if (s.live && !s.hit && d < bd) {
        bd = d;
        best = s;
      }
    }
    return best && { id: best.seed, pos: this.where(best, new THREE.Vector3()) };
  }

  talk(id: number, times: number): { name: string; line: string } {
    const said = this.others?.talk(id, times); if (said) return said;
    this.street?.hold(id);
    const known = this.souls.find((s) => s.seed === id && s.who >= 0);
    if (known) return this.company!.talk(known.who);
    const at = this.street ? this.street.people.find((s) => s.seed === id)?.slot : this.souls.find((s) => s.seed === id)?.slot, kin = at === undefined ? null : kinOf(this.data.cast![at]!);
    if (kin) return kinTalk(kin, id, times);
    const rng = new Rng(hash32(id, 5)), name = properName(rng);
    const lines = [...ANY, ...(LOCAL[this.faction] ?? []), ...(LOCAL[this.faction] ?? [])];
    return { name: `${name}, ${FACTIONS[this.faction]?.short ?? 'free'} ${rng.pick(['trader', 'pilot', 'cook', 'surveyor', 'mechanic', 'clerk', 'gardener', 'student', 'courier', 'nobody in particular'])}`, line: lines[(rng.int(0, 999) + times * 7) % lines.length]! };
  }

  dispose() {
    this.props?.dispose();
    this.crowd.dispose();
    this.parent.remove(this.group);
  }
}
const all: Folk[] = [];
const p0 = (p: Path) => p.length < 1.5;
const lo = new THREE.Vector3(), tmp = new THREE.Vector3(), foc = new THREE.Vector3(), dir = new THREE.Vector3(), aim = new THREE.Vector3(), upv = new THREE.Vector3(), side = new THREE.Vector3();
