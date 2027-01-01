import * as THREE from 'three';
import { TAU, clamp, damp, lerp, saturate, smoothstep } from '../../core/math';
import { hash32 } from '../../core/rng';
import { Android, type AndroidPose } from '../../render/android';
import { buildCraft, type PlayerCraft } from '../../render/craft';
import type { Life } from '../../render/life';
import { Ground, type Beastie, type Herd } from '../../render/life-ground';
import type { Shot } from '../../render/ordnance';
import type { PlanetBody } from '../../render/planet';
import type { Contact, Ship, Traffic } from '../../render/traffic';
import type { World } from '../../render/world';
import { Bob, Door, Glass, Pip, SeedWorld, Through, V, Wave, Zeds, type Prop, type WaveKind } from '../../render/strange/gifts';
import type { Leviathan } from '../../render/strange/gifts-animal';
import type { Bank, GiftHud, GiftState, Whither } from '../../ui/strange';
import { SMALL_ARM } from '../../universe/smallarms';
import { STRANGE, STRANGE_BY, type StrangeId, type StrangeSave } from '../../universe/strange';
import type { Armed } from '../armed';
import type { Audio } from '../audio';
import type { Bystanders } from '../bystanders';
import type { Combat } from '../combat';
import type { Dealings } from '../dealings';
import { GROWN, type Folk } from '../falls';
import type { Comrade, Firefight, Guard } from '../firefight';
import type { Flight } from '../flight';
import type { Footing } from '../footing';
import type { Input } from '../input';
import type { People } from '../people';
import type { Touch } from '../touch';
import type { Walker } from '../walker';
import { GiftSound } from './gifts-sound';
import type { WildId } from '../../universe/wilds';
import type { Rack } from '../wilds/rack';
import { PICK_KEY, POWER, POWERS, USE_KEY, isGear, tool, type ToolId } from './powers';
import { cast, lift, napNow, spellOn } from './spell';

type V3 = THREE.Vector3; type Q = THREE.Quaternion;
const Quat = () => new THREE.Quaternion();
const a = V(), b = V(), c = V(), q0 = Quat();

/** What the powers ask of the game. */
export interface GiftHost {
  world: World; canvas: HTMLElement; input: Input; audio: Audio; armed: Armed; flight: Flight; combat: Combat; deals: Dealings; others: Bystanders; touch: Touch; hud: GiftHud;
  /** Gear for the ship out of wild space: it goes in the same row. */ rack: Pick<Rack, 'owned' | 'state' | 'use' | 'fresh' | 'recharge'>;
  /** Where the camera is and which way it looks, as of the last frame drawn. */ cam: V3; look: Q;
  save(): StrangeSave;
  /** In the ship, on foot, or neither. */ mode(): 'ship' | 'foot' | null;
  walker(): Walker | null; craft(): PlayerCraft; people(): People | null; life(): Life | null; traffic(): Traffic | null;
  /** Something else has the keys. */ busy(): boolean;
  /** What to do first, somewhere no power works at all. */ instead(): string | null;
  /** Why the staff key would not work here, or null. */ shut(): string | null;
  /** In one of the nine now. */ inside(): boolean;
  visit(id: StrangeId): void; fetch(id: StrangeId): void;
  say(title: string, sub?: string, bad?: boolean): void; shake(k: number): void;
  /** The police stop looking. */ forget(): void;
  /** Things worth showing, system space. */ useful(): { pos: V3; label: string }[];
}
/** One of them at work. `step` before the camera moves, `draw` after; false when it is over. */
interface Work { id: StrangeId; left: number; step(dt: number): boolean; draw?(dt: number): void; end?(): void }
/** A moment ago. */
interface Moment { t: number; pos: V3; body: PlanetBody | null; look: V3; pitch: number; quat: Q; vel: V3; throttle: number; hull: number; shield: number; mags: Record<string, number>; missiles: number; them: [object, V3, V3 | Q][] }
/** Metres. */
const REACH = 38, YAWN = 32, FORK = 30, DROP = 130, SEEDS = 2.7;
const SECS = { pinch: 16, seed: 12, sleep: 30, twin: 30, show: 9, back: 8, door: 24 };
const SPEECH = {
  small: ['Why is the floor so big?', 'I can see my own boots. They are enormous!', 'Nobody step backwards! Nobody!', 'I was in the middle of something! I was TALLER!', 'Do not pick me up. I mean it.'],
  sleepy: ['I am just going to rest my', 'Is it late? It feels', 'Five minutes. Tell the captain', 'Who put a pillow in my'],
  woken: ['I was awake! I was thinking!', 'What? Who? Present!', 'I had such a nice dream. There was a cat.'],
  orbit: ['I can see my house!', 'Round again! Hello!', 'I did not have a big lunch, and I am glad.'],
};
const any = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]!;

export class Gifts {
  readonly sound: GiftSound;
  private wait = new Map<StrangeId, number>(); private works: Work[] = []; private open = 0;
  /** What is in hand: in the ship anything, on foot only a power. */ private hand: { ship: ToolId | null; foot: StrangeId | null } = { ship: null, foot: null }; private most = new Map<StrangeId, number>(); private going: number | null = null;
  /** The camera as it was last drawn, in the axes of whatever is being stood on: worlds go a long way between frames. */
  private eye = V(); private gaze = V(0, 0, -1);
  private where: object | null = null; private past: Moment[] = []; private pastOf: object | null = null; private tick = 0; private run: { step(dt: number): boolean } | null = null; private time = 0;
  /** Everybody under some spell or other, and what their size was before. */
  private small = new Map<object, { t: number; was: number; put: number; next: number; kind: 'guard' | 'folk' | 'beast' | 'ship'; h?: Herd; squash: number }>();
  private asleep = new Map<object, { t: number; from: number; hp: number; kind: 'guard' | 'folk' | 'beast'; h?: Herd; snore: number; /** In a seat already. */ sat?: boolean }>(); private zeds: Zeds | null = null;
  /** How far the body is turned to fall, and where to. */
  private tip: { up: V3; k: number } | null = null;
  constructor(private h: GiftHost) {
    this.sound = new GiftSound(h.audio); h.armed.kit.spare = () => this.spare();
    h.armed.onLoud = () => this.noise(26);
    const shot = h.combat.ord.onFire; h.combat.ord.onFire = (s) => { shot(s); this.echo(s); };
  }

  // ---- What there is

  owned(): StrangeId[] { const s = this.h.save(); return POWERS.filter((p) => s[p.id]?.includes('gift')).map((p) => p.id); }
  has(id: StrangeId) { return !!this.h.save()[id]?.includes('gift'); }
  /** Just won: it goes straight into the hand, ready. */
  won(id: StrangeId) { this.hand = { ship: id, foot: id }; this.wait.delete(id); this.crow(id); }
  /** The same with gear for the ship. */
  geared(id: WildId) { this.hand.ship = id; this.h.rack.fresh(id); this.crow(id); }
  private crow(id: ToolId) { this.sound.won(); this.h.hud.win(id, this.owned().length + this.h.rack.owned().length < 2); }
  private get current(): ToolId | null { return this.h.mode() === 'foot' ? this.hand.foot : this.hand.ship; }
  private set current(id: ToolId | null) { if (this.h.mode() !== 'foot') this.hand.ship = id; if (!id || !isGear(id)) this.hand.foot = id as StrangeId | null; }
  /** What there is to pick from here, nine to a page: gear for the ship first, and on foot only the powers. */
  private banks(): Bank[] {
    const gear = this.h.mode() === 'ship' ? this.h.rack.owned() : [], own = this.owned(), out: Bank[] = []; for (let i = 0; i < gear.length; i += 9) out.push({ name: i ? 'More ship gear' : 'Ship gear', ids: gear.slice(i, i + 9) });
    if (own.length) out.push({ name: 'Powers', ids: own }); return out;
  }
  private leftOf(id: StrangeId) { return this.works.reduce((n, w) => (w.id === id ? Math.max(n, w.left) : n), 0); }
  private off(id: StrangeId): string | null {
    const p = POWER[id], m = this.h.mode();
    if (m === 'ship' && !p.ship) return 'Only works on foot';
    if (m === 'foot' && !p.foot) return 'Only works in your ship';
    if (id === 'office') return this.h.shut();
    if (m === 'ship' && this.h.flight.mode !== 'fly' && this.h.flight.mode !== 'pulse') return this.h.flight.mode === 'landed' ? 'Take off first' : 'Wait until you are flying';
    if (id === 'animal' && this.h.flight.clear < 9000) return 'Too close to a planet. Fly up to 10 km';
    return null;
  }
  state(id: ToolId): GiftState { if (isGear(id)) { const s = this.h.rack.state(id); return { id, full: s.left ? 0 : s.full, wait: s.left ? 0 : s.wait, left: 0, part: s.left, off: s.off }; } const w = Math.max(0, this.wait.get(id) ?? 0), left = this.leftOf(id), most = left > 0 ? Math.max(left, this.most.get(id) ?? 0) : 0; this.most.set(id, most); return { id, part: most && left / most, full: left > 0 ? 0 : 1 - w / POWER[id].wait, wait: w, left, off: this.off(id) }; }
  /** Straight into the hand, for whoever is looking at them in a list. */
  choose(id: ToolId) { if (isGear(id)) { if (this.h.rack.owned().includes(id)) this.hand.ship = id; } else if (this.has(id)) this.hand = { ship: id, foot: id }; }
  recharge() { this.wait.clear(); this.h.rack.recharge(); }

  // ---- Every frame

  /** Before anybody moves. True if the player is being moved by one of these and nothing else should. */
  update(dt: number): boolean {
    const h = this.h, mode = h.mode(), at = h.walker()?.on ?? h.flight; this.time += dt; (h.armed.fight?.frame as { stay?(): void } | undefined)?.stay?.(); if (at !== this.where) { this.clear(); this.where = at; }
    for (const [id, t] of this.wait) if (!this.works.some((w) => w.id === id && w.left > 0)) { if (t - dt <= 0) { this.wait.delete(id); if (id === this.current) this.sound.tone(1319, 1319, 0.4, 0.035, { wet: 0.8 }); } else this.wait.set(id, t - dt); }
    this.shrunk(dt); this.dozing(dt); if (this.has('tuesday')) this.remember(dt); else this.past.length = 0;
    for (const w of [...this.works]) { w.left -= dt; if (!w.step(dt)) { w.end?.(); this.works = this.works.filter((q) => q !== w); } }
    const banks = this.banks(), mine = banks.flatMap((b) => b.ids); if (mode && (!this.current || !mine.includes(this.current))) this.current = mine[0] ?? null;
    if (!mode && h.input.pressed(PICK_KEY, USE_KEY) && mine.length + h.rack.owned().length && h.instead()) h.say('You cannot use a power now', `${h.instead()}.`, true);
    if (!mode || h.busy()) this.shutRow();
    else if (!this.run) this.keys(dt, mine, banks);
    this.show(mode, banks);
    if (!this.run) return false;
    if (!mode || !this.run.step(dt)) { this.run = null; this.tip = null; return false; }
    return true;
  }
  /** Once the camera is where it will be. */
  draw(dt: number) { const on = this.h.walker()?.on; if (on) { on.toLocal(this.h.cam, this.eye); this.gaze.set(0, 0, -1).applyQuaternion(this.h.look).applyQuaternion(q0.copy(on.quat).invert()); } this.nap(); for (const w of this.works) w.draw?.(dt); }
  private shutRow() { if (this.open || this.going !== null) { this.open = 0; this.going = null; this.h.hud.pick(null, null); this.h.hud.places(null, 0); } }
  private show(mode: 'ship' | 'foot' | null, banks: Bank[]) {
    const H = this.h.hud; H.hold(mode && this.current && !this.h.busy() ? this.state(this.current) : null);
    if (this.going !== null) H.places(this.whither(), this.going); else if (this.open > 0) { const at = this.page(banks); H.pick(banks[at]?.ids.map((id) => this.state(id)) ?? [], this.current, banks, at); }
  }
  /** The page that what is in hand is on. */
  private page(banks: Bank[]) { return Math.max(0, banks.findIndex((b) => b.ids.includes(this.current!))); }
  private keys(dt: number, mine: ToolId[], banks: Bank[]) {
    const i = this.h.input, digit = () => { for (let n = 1; n < 10; n++) if (i.pressed(`Digit${n}`, `Numpad${n}`)) return n - 1; return -1; }, eat = () => { for (let n = 0; n < 10; n++) i.eat(`Digit${n}`, `Numpad${n}`); i.wheel = 0; };
    if (this.going !== null) {
      const d = digit(), go = d >= 0 ? d : i.pressed(USE_KEY, 'NumpadEnter') ? this.going : -1; if (i.wheel) this.going = (this.going + Math.sign(i.wheel) + 9) % 9;
      if (i.pressed(PICK_KEY)) { this.shutRow(); eat(); i.eat(PICK_KEY); return; }
      eat(); if (go < 0) return; i.eat(USE_KEY, 'NumpadEnter'); this.shutRow(); this.door(STRANGE[go]!.id); return;
    }
    if (i.pressed(PICK_KEY)) { i.eat(PICK_KEY); if (!mine.length && this.h.rack.owned().length) { this.h.say('You have no powers to use on foot', 'Your ship’s gear works when you are flying it. You win a power for each lost place you put right.', true); return; } if (!mine.length) { this.h.say('You have no gear or powers yet', 'Win gear for your ship out in wild space, and a power for each lost place you put right. Press N to see where they are.', true); return; } if (this.open > 0) this.shutRow(); else { this.open = 9; this.sound.tone(700, 900, 0.08, 0.06); } }
    if (this.open > 0) {
      const d = digit(), at = Math.max(0, mine.indexOf(this.current!)), was = this.current; this.open -= dt;
      const p = this.page(banks), on = banks[p]?.ids ?? [];
      if (d >= 0 && on[d]) { this.current = on[d]!; this.open = 5; } else if (banks.length > 1 && i.pressed('Digit0', 'Numpad0')) { this.current = banks[(p + 1) % banks.length]!.ids[0]!; this.open = 9; } else if (i.wheel) { this.current = mine[(at + Math.sign(i.wheel) + mine.length) % mine.length]!; this.open = 9; }
      if (this.current !== was) this.sound.tone(900, 1100, 0.05, 0.06); eat(); if (this.open <= 0) this.shutRow();
    }
    if (i.pressed(USE_KEY, 'NumpadEnter') && this.current) { i.eat(USE_KEY, 'NumpadEnter'); this.shutRow(); this.use(this.current); }
  }
  /** Uses one, or says why not. */
  use(id: ToolId): boolean {
    if (isGear(id)) return this.fit(id);
    const no = (t: string, s = '') => { this.h.say(t, s, true); return false; }, P = POWER[id], w = this.wait.get(id) ?? 0, off = this.off(id);
    if (this.run) return false;
    if (this.leftOf(id) > 0) return no(`${P.name} is still working`, `It lasts another ${Math.ceil(this.leftOf(id))} seconds.`);
    if (w > 0) return no(`${P.name} is not ready`, `It needs another ${Math.ceil(w)} seconds.`);
    if (off) return no(`You cannot use ${P.name.toLowerCase()} here`, `${off}.`);
    const foot = this.h.mode() === 'foot', W = this.h.walker();
    if (foot && !W) return false;
    if (id === 'office') { this.going = 0; return true; }
    const ok = id === 'kitchen' ? (foot ? this.pinch(W!) : this.pinchShips()) : id === 'orchard' ? this.seed(W!) : id === 'animal' ? this.whistle() : id === 'house' ? this.fall(W!) : id === 'tuesday' ? this.rewind(false) : id === 'song' ? (foot ? this.fork(W!) : this.forkShip()) : id === 'sleeper' ? (foot ? this.yawn(W!) : this.yawnShip()) : foot ? this.twin(W!) : this.wing();
    if (ok) this.wait.set(id, P.wait); return ok;
  }

  /** Sets a piece of gear going, or says plainly why it will not. */
  private fit(id: WildId): boolean {
    const name = tool(id).name, s = this.h.rack.state(id), why = this.h.rack.use(id); if (!why) { if (!s.left) this.sound.tone(520, 780, 0.12, 0.05, { type: 'triangle' }); return true; }
    const secs = Math.ceil(s.wait), full = why.replace(/[.!]?$/, '.'); this.h.say(s.left ? `${name} is already working` : s.wait > 0 && !s.off ? `${name} is not ready` : `You cannot use ${name.replace(/^The /, 'the ')} now`, s.left ? '' : s.wait > 0 && !s.off ? `It needs another ${secs} ${secs === 1 ? 'second' : 'seconds'}.` : full, true); return false;
  }

  // ---- Who is about

  private fight(w: Walker): Firefight { return this.h.armed.open(w)!; }
  private out(on: Footing, p: V3, o = V()) { return o.copy(p).applyQuaternion(on.quat).add(on.pos); }
  private upOut(on: Footing, p: V3, o = V()) { return on.up(p, o).applyQuaternion(on.quat); }
  private folk(): readonly Folk[] { return this.h.inside() ? [] : (this.h.people()?.folk ?? []).filter((f) => f.here > 0.5 && !f.hit?.gone && !f.aboard); }
  private beasts(): { h: Herd; w: Beastie }[] { const L = this.h.inside() ? null : this.h.life(); return L ? L.everyone.flatMap((s) => (s instanceof Ground ? s.herds.flatMap((h) => h.list.filter((w) => w.seen && !w.fall).map((w) => ({ h, w }))) : [])) : []; }
  private feet(f: Folk) { return f.hit?.pos ?? f.p; }
  private guards(F: Firefight): Guard[] { return F.guards.filter((g) => g.state !== 'down' && !g.gone); }
  private wave(kind: WaveKind, css: string, at: () => V3, reach: number, secs: number, id: StrangeId, on?: (r: number) => void): void {
    const p = this.hold(new Wave(this.h.world, kind, css)); let t = 0;
    this.works.push({ id, left: 0, step: (dt) => { t += dt; on?.(reach * this.ease(t / secs)); return t < secs; }, draw: () => { const k = t / secs; p.show(at(), Quat(), Math.max(0.05, reach * this.ease(k))); p.set(smoothstep(1, 0.55, k) * smoothstep(0, 0.08, k), this.time); }, end: () => this.drop(p) });
  }
  private ease(k: number) { return 1 - (1 - saturate(k)) ** 1.8; }
  private props = new Set<Prop>();
  private hold<T extends Prop>(p: T): T { this.props.add(p); return p; }
  private drop(p: Prop) { this.props.delete(p); p.dispose(); }

  // ---- The pinch

  private pinch(W: Walker): boolean {
    const h = this.h, F = this.fight(W), on = W.on, eye = F.toLocal(this.out(on, this.eye), V()), dir = F.dirToLocal(V().copy(this.gaze).applyQuaternion(on.quat), V()), got: { o: object; at: V3; kind: 'guard' | 'folk' | 'beast'; h?: Herd }[] = [];
    const see = (world: V3, tall: number) => { const p = F.toLocal(world, V()); p.y += tall; const to = p.clone().sub(eye), d = to.length(); return d < REACH && (d < 3 || to.dot(dir) / d > 0.82) && F.arena.sight(eye, p) ? p : null; };
    for (const g of this.guards(F)) { const p = see(F.toWorld(g.pos, V()), 1); if (p) got.push({ o: g, at: p, kind: 'guard' }); }
    for (const f of this.folk()) if (f.scale >= GROWN && !f.rooted && !this.small.has(f)) { const p = see(this.out(on, this.feet(f)), 1); if (p) got.push({ o: f, at: p, kind: 'folk' }); }
    for (const { h: herd, w } of this.beasts()) { const p = see(this.out(on, w.p), 0.6); if (p) got.push({ o: w, at: p, kind: 'beast', h: herd }); }
    if (!got.length) { h.say('Nobody to shrink', 'Look at an enemy, a person or an animal within 38 metres, then use the pinch.', true); return false; }
    const mid = got.reduce((m, g) => m.add(g.at), V()).divideScalar(got.length), way = V(); this.sound.pinch(); h.shake(0.25);
    // Finger and thumb, a long way off, coming together.
    const p = this.hold(new Wave(h.world, 'pinch', STRANGE_BY.kitchen.css)); let t = 0;
    this.works.push({ id: 'kitchen', left: 0, step: (dt) => (t += dt) < 0.62, draw: () => { const k = t / 0.62; p.show(F.toWorld(way.copy(mid), V()), Quat(), Math.max(0.05, 7 * (1 - this.ease(k * 1.05)))); p.set(smoothstep(0, 0.15, k) * smoothstep(1, 0.9, k), this.time); }, end: () => this.drop(p) });
    this.works.push({ id: 'kitchen', left: SECS.pinch, step: () => [...this.small.values()].some((s) => s.kind !== 'ship') });
    for (const g of got) {
      this.wake(g.o); const f = g.o as Folk, w = g.o as Beastie, was = g.kind === 'folk' ? f.scale : g.kind === 'beast' ? w.s : 1; this.small.set(g.o, { t: 0, was, put: was, next: Math.random() * 0.4, kind: g.kind, h: g.h, squash: 0 });
      if (g.kind === 'guard') { const G = g.o as Guard, S = cast(G); S.lead = () => this.scurry(F, G); if (Math.random() < 0.6 / Math.sqrt(got.length)) F.onLine(G, any(SPEECH.small)); }
      F.view?.boom?.(g.at, V(0, 1, 0), -1);
    }
    if (got.some((g) => g.kind === 'beast')) h.life()?.startle(W.pos, REACH, 'horn');
    return true;
  }
  private scurry(F: Firefight, g: Guard) { const s = this.small.get(g); if (!s || F.going(g)) return; s.next -= 1 / 60; if (s.next > 0) return; s.next = Math.random() * 0.5; const t = Math.random() * TAU, r = 2 + Math.random() * 5, away = a.copy(g.pos).sub(F.standsAt).setY(0); if (away.lengthSq() < 25) away.normalize().multiplyScalar(3); else away.set(0, 0, 0); F.send(g, V(g.pos.x + Math.cos(t) * r + away.x, g.pos.y, g.pos.z + Math.sin(t) * r + away.z), 2.6 + Math.random() * 2); }
  private shrunk(dt: number) {
    if (!this.small.size) return; const W = this.h.walker(), F = this.h.armed.fight;
    for (const [o, s] of this.small) {
      s.t += dt; s.squash = Math.max(0, s.squash - dt * 2); const last = s.kind === 'ship' ? 20 : SECS.pinch, g = o as Guard, f = o as Folk, w = o as Beastie, k = s.t < last ? lerp(1, 0.16, smoothstep(0, 0.42, s.t)) : lerp(0.16, 1, smoothstep(last, last + 0.55, s.t)) + 0.12 * Math.sin(Math.PI * saturate((s.t - last) / 0.55)), size = k * (1 - 0.6 * s.squash);
      const gone = s.kind === 'guard' ? g.state === 'down' || !!g.gone || !F?.guards.includes(g) : s.kind === 'folk' ? f.here <= 0 || Math.abs(f.scale - s.put) > 1e-5 : s.kind === 'beast' ? !!w.fall || Math.abs(w.s - s.put) > 1e-5 : (o as Contact).hull <= 0;
      if (gone || s.t > last + 0.55) { if (s.kind === 'folk' && Math.abs(f.scale - s.put) < 1e-5) f.scale = s.was; if (s.kind === 'beast' && Math.abs(w.s - s.put) < 1e-5) w.s = s.was; lift(o); this.small.delete(o); continue; }
      if (s.t - dt < last && s.t >= last) this.sound.regrow();
      if (s.kind === 'guard' || s.kind === 'ship') cast(o).size = size; else if (s.kind === 'folk') f.scale = s.put = s.was * size; else { w.s = s.put = s.was * size; if (s.h && s.h.mood !== 'flee') { s.h.mood = 'flee'; s.h.until = 3; } }
      if (s.kind === 'ship' || !W || s.t > last) continue;
      // Underfoot. It is only a squeak.
      const at = s.kind === 'guard' ? W.on.toLocal(F!.toWorld(g.pos, a), a) : s.kind === 'folk' ? a.copy(this.feet(f)) : a.copy(w.p), d = at.distanceTo(W.pos);
      if ((s.next -= dt * 0.5) < -1.5 && d < 14) { s.next = Math.random(); this.sound.squeak(1 / (1 + d * 0.3), g.seed ?? 0); }
      if (d < 0.5 && W.grounded && W.speed > 0.5 && s.squash <= 0) { s.squash = 1; this.sound.squeak(1, 5); if (s.kind === 'guard') F!.send(g, V().copy(g.pos).add(V(Math.random() - 0.5, 0, Math.random() - 0.5).normalize().multiplyScalar(4)), 5); }
    }
  }
  private pinchShips(): boolean {
    const h = this.h, f = h.flight, look = V(0, 0, -1).applyQuaternion(h.look), all = (h.traffic()?.contacts ?? []).filter((o) => o.hostile && !o.adrift && o.pos.distanceTo(f.pos) < 9000 && a.copy(o.pos).sub(f.pos).normalize().dot(look) > 0.7), l = all.filter((o) => o.radius < 70);
    if (!l.length) { h.say(all.length ? 'That ship is too big to shrink' : 'No enemy ship to shrink', all.length ? 'The pinch works on small ships only.' : 'Point at an enemy ship within 9 km, then use the pinch.', true); return false; }
    this.sound.pinch(); for (const o of l) { this.small.set(o, { t: 0, was: 1, put: 1, next: 0, kind: 'ship', squash: 0 }); cast(o); h.combat.ord.shieldHit(o, f.pos, 2, STRANGE_BY.kitchen.css); }
    this.wave('pinch', STRANGE_BY.kitchen.css, () => l[0]!.pos, 260, 0.7, 'kitchen'); this.works.push({ id: 'kitchen', left: 20, step: () => [...this.small.values()].some((s) => s.kind === 'ship') });
    h.say(l.length === 1 ? 'One ship shrunk' : `${l.length} ships shrunk`, 'They cannot shoot until they grow back.'); return true;
  }

  // ---- The seed

  private seed(W: Walker): boolean {
    const h = this.h, on = W.on, up = on.up(W.pos, V()), dir = this.gaze.clone(), p = V().copy(W.pos).addScaledVector(up, 1.5).addScaledVector(dir, 0.5), lit = on.body?.lit ?? h.world.self, pip = this.hold(new Pip(h.world, lit)), F = this.fight(W), g = Math.max(3, Math.min(on.gravity, 14));
    // Thrown at whoever is being looked at, or else at wherever the look lands.
    const cam = this.eye, goal = V(), hits = [...this.guards(F).map((x) => on.toLocal(F.toWorld(x.pos, V()), V())), ...this.folk().filter((f) => f.scale >= GROWN && !f.rooted).map((f) => this.feet(f).clone())].map((q) => q.addScaledVector(up, 1)).map((q) => ({ q, d: q.distanceTo(cam), k: a.copy(q).sub(cam).normalize().dot(dir) })).filter((x) => x.d < 26 && x.k > 0.94).sort((x, y) => y.k - x.k)[0];
    if (hits) goal.copy(hits.q); else { let r = cam.distanceTo(W.pos) + 2; const top = r + 18; for (; r < top; r += 0.4) { goal.copy(cam).addScaledVector(dir, r); if (on.height(goal) < on.floor(goal) + 0.2 || on.blocked(goal)) break; } }
    const T = clamp(goal.distanceTo(p) / 17, 0.3, 1.4), v = goal.clone().sub(p).divideScalar(T).addScaledVector(up, (g * T) / 2);
    let t = 0, grown = -1, big: SeedWorld | null = null, R = SEEDS; const mid = V(), turn = Quat(), orbits = new Map<object, number>(); this.sound.air(500, 1800, 0.35, 0.12); this.sound.tone(300, 700, 0.2, 0.08);
    const work: Work = { id: 'orchard', left: SECS.seed, step: (dt) => {
      t += dt; if (on !== h.walker()?.on) return false;
      if (grown < 0) {
        const was = p.clone(); on.up(p, up); v.addScaledVector(up, -g * dt); p.addScaledVector(v, dt); const floor = on.floor(p), hit = on.height(p) < floor + 0.15 || on.blocked(p);
        if (!hit && t < T) return true;
        p.copy(was); on.up(p, up); const f = Math.max(on.floor(p), on.sea > -Infinity ? on.sea : -Infinity), room = on.ceiling(p) - f; R = Math.min(SEEDS, room * 0.24); mid.copy(p); if (f > -Infinity) on.setHeight(mid, Math.min(f + 5.4 * (R / SEEDS), f + room * 0.52));
        big = this.hold(new SeedWorld(h.world, lit, hash32(Math.round(this.time * 1000), 7))); turn.setFromUnitVectors(V(0, 1, 0), up); grown = 0; work.left = SECS.seed; this.sound.seed(); h.shake(0.4); this.noise(0); return true;
      }
      const was = grown; grown += dt; if (Math.floor(was / 2) !== Math.floor(grown / 2)) this.sound.hum();
      if (grown < SECS.seed) this.pull(F, on, mid, R, orbits, grown, dt); else if (was < SECS.seed) { this.sound.burst(); h.shake(0.3); }
      return grown < SECS.seed + 0.5;
    }, draw: () => {
      if (grown < 0) { pip.show(this.out(on, p), on.quat); return; } pip.hide();
      const k = grown < 1 ? 1 - Math.exp(-grown * 5) * Math.cos(grown * 9) : smoothstep(SECS.seed + 0.45, SECS.seed, grown); big!.show(this.out(on, mid), q0.copy(on.quat).multiply(turn), Math.max(0.001, R * k)); big!.turnBy(grown, saturate(k));
    }, end: () => { this.drop(pip); if (big) this.drop(big); } };
    this.works.push(work); return true;
  }
  /** Round and round. Nobody small is made to, and nobody is let fall from any height. */
  private pull(F: Firefight, on: Footing, mid: V3, R: number, orbits: Map<object, number>, t: number, dt: number) {
    const C = F.toLocal(this.out(on, mid), V()), down = smoothstep(SECS.seed - 1.6, SECS.seed - 0.2, t), arm = SMALL_ARM.well ?? SMALL_ARM.sidearm, wideR = R * 1.62, soon = smoothstep(0.3, 1.4, t);
    for (const x of F.near(C, 15)) {
      const k0 = x.key as Partial<Folk> & { blown?: boolean }; if (x.dead || 'blown' in k0 || (k0.scale !== undefined && 'here' in k0 && (k0.scale < GROWN || k0.rooted))) continue;
      let i = orbits.get(x.key); if (i === undefined) { if (orbits.size >= 9) continue; orbits.set(x.key, (i = orbits.size)); if (i < 2 && 'rank' in x.key) F.onLine(x.key as Guard, any(SPEECH.orbit)); }
      // A step further round the circle than they are, and in from wherever they have got to.
      const n = V(Math.sin(i * 2.1) * 0.42, 1, Math.cos(i * 2.1) * 0.42).normalize(), rel = a.copy(x.mid).sub(C), h = rel.dot(n); rel.addScaledVector(n, -h); if (rel.lengthSq() < 0.01) rel.set(1, 0, 0); const go = rel.normalize().clone().applyAxisAngle(n, 0.75).multiplyScalar(wideR + (i % 3) * 0.5).add(C); go.y -= down * (go.y - (F.arena.floor(go.x, C.y, go.z) ?? go.y - 2) - 0.8);
      const to = go.clone().sub(x.mid).multiplyScalar(2.6).clampLength(0, down > 0 ? 3.2 : 6.5), k = damp(5.5 * soon, dt);
      if ('rank' in x.key) F.waft(x.key as Guard, to, k); else if (k0.scale !== undefined && 'here' in k0) { const P = this.h.others.pile; P.falls.waft(x.key as Folk, P.patch.dir(V().copy(to).applyQuaternion(F.frame.quat).applyQuaternion(q0.copy(on.quat).invert()), V()), k); }
      else x.blow({ damage: 0, dir: to.normalize(), at: go, punch: 30 * soon * dt, how: 'pull', arm });
    }
    for (const q of this.h.touch.loose.list) {
      const B = q.b; if (B.pos.distanceTo(mid) > 13) continue; const i = (hash32(q.b.shape ? Math.round(B.shape.mass * 100) : 1, orbits.size) % 7) * 0.5, n = V().copy(on.up(mid, b)), rel = a.copy(B.pos).sub(mid), y = rel.dot(n); rel.addScaledVector(n, -y); if (rel.lengthSq() < 0.01) rel.set(1, 0, 0.3); const go = rel.normalize().applyAxisAngle(n, 0.8).multiplyScalar(R * 1.9 + i * 0.3).add(mid).addScaledVector(n, Math.sin(i * 3) * 0.7); B.still = false; B.vel.lerp(go.sub(B.pos).multiplyScalar(3.4), damp(5 * soon, dt));
    }
    // Shots too, whoever fired them.
    for (const o of F.bolts) { const rel = a.copy(o.pos).sub(C), d = rel.length(); if (d > 12 || d < 0.1) continue; const tan = b.copy(o.dir).addScaledVector(rel, -o.dir.dot(rel) / (d * d)); if (tan.lengthSq() < 1e-4) tan.set(-rel.z, 0, rel.x); tan.normalize().multiplyScalar(1).addScaledVector(rel, (wideR - d) * 0.12 / d); o.dir.lerp(tan.normalize(), damp(9, dt)).normalize(); o.speed = Math.max(14, o.speed * Math.exp(-dt * 1.4)); o.left = Math.max(o.left, 6); if (!('was_' in o)) { Object.assign(o, { was_: 1 }); o.turned = true; o.damage *= 0.2; } }
  }

  // ---- The whistle

  private whistle(): boolean {
    const h = this.h, f = h.flight, foes = () => (h.traffic()?.contacts ?? []).filter((o) => o.hostile && o.hull > 0 && !o.held && o.pos.distanceTo(f.pos) < 14e3), F = V(0, 0, -1).applyQuaternion(f.quat), U = V(0, 1, 0).applyQuaternion(f.quat), R = V(1, 0, 0).applyQuaternion(f.quat), l = foes(), G = V();
    if (l.length) { for (const o of l) G.add(a.copy(o.pos).sub(f.pos)); G.divideScalar(l.length); G.set(G.dot(R), G.dot(U), G.dot(F)); if (G.z < 900) G.z = 900 + (900 - G.z) * 0.2; G.clampLength(1900, 4200); } else G.set(0, 60, 3300);
    this.sound.whistle(); let beast: Leviathan | null = null, t = 0, ate = 0; const total = 16.5;
    // Up from underneath, through whoever it was called about, over, round, and along the ship's side to have a look.
    const P = [V(-5200, -15000, 9000), V(-2600, -8200, 6200), V(-500, -3300, G.z + 600), V(G.x * 0.6, G.y - 1500, G.z + 260), V(G.x, G.y, G.z), V(G.x + 260, G.y + 1700, G.z - 60), V(1700, 2250, 4600), V(2500, 1000, 3900), V(1900, 120, 2650), V(1450, -40, 1500), V(1500, -160, 200), V(2300, -500, -3600), V(5200, -2600, -9500), V(9500, -8000, -16000), V(12000, -15000, -21000)], way = new THREE.CatmullRomCurve3(P, false, 'centripetal'), L = way.getLengths(600), len = (k: number) => L[Math.round((k / (P.length - 1)) * 600)]!, all = L[600]!, pts = way.getPoints(600), at = (d: number, o: V3) => { let lo = 0, hi = 600; if (d <= 0) return o.copy(pts[0]!).addScaledVector(a1.copy(pts[1]!).sub(pts[0]!).normalize(), d); if (d >= all) return o.copy(pts[600]!).addScaledVector(a1.copy(pts[600]!).sub(pts[599]!).normalize(), d - all); while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m]! <= d) lo = m; else hi = m; } return o.lerpVectors(pts[lo]!, pts[hi]!, (d - L[lo]!) / Math.max(1e-3, L[hi]! - L[lo]!)); };
    const T = [[1.1, len(1)], [2.7, len(3)], [3.5, len(4)], [5.2, len(6)], [6.9, len(8)], [8.2, len(9) - 60], [10.6, len(9) + 520], [12.4, len(10) + 1700], [total, all + 9000]] as const;
    const a1 = V(), headAt = (s: number) => { let k = 1; while (k < T.length - 1 && s > T[k]![0]) k++; const [t0, l0] = T[k - 1]!, [t1, l1] = T[k]!, m = (i: number) => (i <= 0 ? (T[1]![1] - T[0]![1]) / (T[1]![0] - T[0]![0]) : i >= T.length - 1 ? 4200 : Math.min((T[i + 1]![1] - T[i]![1]) / (T[i + 1]![0] - T[i]![0]), (T[i]![1] - T[i - 1]![1]) / (T[i]![0] - T[i - 1]![0])) * 1.3), w = t1 - t0, x = clamp((s - t0) / w, 0, 1), x2 = x * x, x3 = x2 * x; return l0 * (2 * x3 - 3 * x2 + 1) + m(k - 1) * w * (x3 - 2 * x2 + x) + l1 * (3 * x2 - 2 * x3) + m(k) * w * (x3 - x2); };
    const world = (o: V3) => { const x = o.x, y = o.y, z = o.z; return o.set(0, 0, 0).addScaledVector(R, x).addScaledVector(U, y).addScaledVector(F, z); }, mouth = V(); const caught = new Set<Contact>();
    void import('../../render/strange/gifts-animal').then((m) => m.Leviathan.make(h.world)).then((l) => { if (t < 90 && this.works.includes(work)) beast = this.hold(l); else l.dispose(); });
    const work: Work = { id: 'animal', left: total, step: (dt) => {
      if (!beast && t > 1) { work.left += dt; return this.h.mode() === 'ship'; }
      const was = t; t += dt; const past = (s: number) => was < s && t >= s; if (past(1.7)) { this.sound.whale(0.55); h.shake(0.3); } if (past(8.3)) this.sound.whale(1); if (past(2.8)) h.shake(0.7);
      world(at(headAt(t), mouth)).add(f.pos);
      if (t > 1.8 && t < 4.4) for (const o of foes()) {
        const d = o.pos.distanceTo(mouth), s = o as Ship; if (o.radius > 260) continue; caught.add(o); cast(o);
        // Drawn in, with everything else that was loose out there.
        const to = V().copy(o.pos).lerp(mouth, saturate(dt * (1.1 + 5 * smoothstep(2.4, 3.5, t)))); this.moveShip(s, to);
        if ((d < 480 && t > 2.7) || t > 4.2) { h.traffic()!.slay(o.id); lift(o); caught.delete(o); if (!ate++) { this.sound.gulp(); h.shake(0.9); } }
      }
      if (past(4.5)) { h.combat.ord.still(f.pos, 9000, 'player'); for (const o of caught) lift(o); if (foes().length) h.traffic()?.calm(); h.say(ate ? (ate === 1 ? 'It swallowed the ship' : `It swallowed ${ate} ships`) : 'Nobody here needed swallowing', ate ? '' : 'It came to see you anyway.'); }
      return t < total && this.h.mode() === 'ship';
    }, draw: () => {
      if (!beast) return; const e = smoothstep(7.4, 8.4, t) * smoothstep(11.8, 10.8, t), up = V().copy(U).lerp(R, -0.25 * e).normalize(); beast.lay((d, o) => world(at(d, o)), headAt(t), t * 2.3, U, 330 * (1 - 0.55 * e));
      const blink = Math.max(0, Math.sin(Math.PI * saturate((t - 9.5) / 0.55))); beast.pose(f.pos, up, { jaw: smoothstep(1.7, 3, t) * smoothstep(3.9, 3.55, t), flap: t * 2.1, time: this.time, light: smoothstep(1, 2.2, t) * smoothstep(total, total - 2.4, t), look: t > 5.5 && t < 12 ? V().copy(h.cam).sub(f.pos) : null, lid: blink });
    }, end: () => { for (const o of caught) lift(o); if (beast) this.drop(beast); } };
    this.works.push(work); return true;
  }
  private moveShip(s: Ship, to: V3) { if (s.body) s.body.toLocal(to, s.p); else s.p.copy(to); s.pos.copy(to); }

  // ---- The plumb bob

  /** Where falling that way would end, footing axes: `over` for a roof reached by way of its edge, `hang` for a wall with nothing to stand on. */
  private below(W: Walker): { to: V3; over: V3 | null; hang: boolean } | null {
    const on = W.on, d = this.gaze.clone(), p = this.eye.clone(), near = Math.max(1.2, p.distanceTo(W.pos)), sea = on.sea, room = (q: V3) => { const f = on.floor(q); return f > -Infinity && on.ceiling(q) - f > 1.9; };
    const settle = (q: V3) => { const s = V().copy(q); if (!room(s)) return null; on.setHeight(s, Math.max(on.floor(s), sea)); on.collide(s, 0.42); if (!room(s)) return null; on.setHeight(s, Math.max(on.floor(s), sea)); return s; };
    const rock = on.cast?.(V().copy(p).addScaledVector(d, near), d, DROP) ?? Infinity, last = V();
    for (let t = near; t < DROP; t += 0.18 + t * 0.006) {
      const q = V().copy(p).addScaledVector(d, t), f = on.floor(q), y = on.height(q);
      if (f > -Infinity && y <= Math.max(f, sea) + 0.05 && f - on.height(last.lengthSq() ? last : W.pos) < 1.2) return ((s) => s && { to: s, over: null, hang: false })(settle(last.lengthSq() ? last : q));
      if (!on.blocked(q) && t < rock + near && !(on.stops?.(q))) { last.copy(q); continue; }
      if (!last.lengthSq()) last.copy(q).addScaledVector(d, -0.6);
      // Something upright. Whatever is on top of it will do nicely.
      const inw = V().copy(d).addScaledVector(on.up(q, a), -d.dot(a)); if (inw.lengthSq() > 0.02) inw.normalize(); const top = V().copy(q).addScaledVector(inw, 1.1), y0 = on.height(q);
      for (let r = 0; r < 70; r += 0.5) { on.setHeight(top, y0 + r); if (on.blocked(top)) continue; const s = settle(top); if (!s || Math.abs(on.height(s) - (y0 + r)) > 2.5 || s.distanceTo(top) > 3) break; const over = V().copy(q).addScaledVector(inw, -1.2); on.setHeight(over, on.height(s) + 2.2); return { to: s, over, hang: false }; }
      const s = V().copy(last).addScaledVector(inw, -0.45); if (on.height(s) - Math.max(on.floor(s), sea) < 2.6) { const g = settle(s); return g && { to: g, over: null, hang: false }; }
      on.setHeight(s, on.height(s) - 1); return { to: s, over: null, hang: true };
    }
    return null;
  }
  private fall(W: Walker): boolean {
    const h = this.h, on = W.on, T = this.below(W); if (!T) { h.say('Nothing to fall towards', `Look at something solid within ${DROP} metres: the ground, a wall or a roof.`, true); return false; }
    const from = W.pos.clone(), far = from.distanceTo(T.to) + (T.over ? 4 : 0); if (far < 2.5) { h.say('You are already there', 'Look at something further away.', true); return false; }
    const secs = clamp(0.4 + Math.sqrt((2 * far) / 24), 0.75, 2.9), up0 = on.up(from, V()), mid = T.over ?? V().copy(from).lerp(T.to, 0.5).addScaledVector(up0, Math.min(3, far * 0.08)), P = (t: number, o: V3) => { const u = 1 - t; return T.over ? o.set(0, 0, 0).addScaledVector(from, u * u * u).addScaledVector(mid, 3 * u * u * t * 0.35 + 3 * u * t * t).addScaledVector(a.copy(from).lerp(mid, 0.55), 3 * u * u * t * 0.65).addScaledVector(T.to, t * t * t) : o.set(0, 0, 0).addScaledVector(from, u * u).addScaledVector(mid, 2 * u * t).addScaledVector(T.to, t * t); };
    const bob = this.hold(new Bob(h.world, on.body?.lit ?? h.world.self)); let t = 0, hung = 0, landed = -1; this.sound.fall(); W.vel.set(0, 0, 0); this.tip = { up: up0.clone(), k: 0 }; const go = V(), was = V();
    this.works.push({ id: 'house', left: 0, step: (dt) => { if (landed >= 0) landed += dt; return landed < 0.5 && (landed >= 0 || !!this.run); }, draw: () => { const w = h.walker(); if (!w || w.on !== on) { bob.hide(); return; } const up = this.upOut(on, w.pos), hand = w.world(V()).addScaledVector(up, 1.25), pull = landed < 0 && !T.hang ? this.out(on, mid).sub(this.out(on, T.to)).multiplyScalar(0) : V(); bob.aim(hand, this.out(on, T.to), pull.lengthSq() ? pull : V().copy(up).negate(), landed < 0 ? smoothstep(0, 0.12, t / secs) : smoothstep(0.5, 0, landed), this.time); }, end: () => this.drop(bob) });
    this.run = { step: (dt) => {
      const w = h.walker(), i = h.input; if (!w || w.on !== on) return false;
      if (t < secs) {
        t = Math.min(secs, t + dt); const u = t / secs, s = smoothstep(0, 1, u ** 1.45); was.copy(w.pos); P(s, w.pos); go.copy(w.pos).sub(was); w.vel.set(0, 0, 0); w.grounded = false; Object.assign(w.pose, { grounded: false, jet: false, speed: 0, vy: -6 });
        this.tip!.k = smoothstep(0, 0.22, u) * smoothstep(1, 0.72, u); if (go.lengthSq() > 1e-8) this.tip!.up.lerp(go.normalize().negate(), damp(9, dt)).normalize();
        this.h.shake(0.12 * smoothstep(0.2, 0.8, u) * smoothstep(1, 0.9, u)); if (t < secs) return true;
        this.sound.touchdown(); if (!T.hang) { landed = 0; w.pos.copy(T.to); w.grounded = true; w.pose.crouch = 0.8; this.fight(w).view?.dust?.(this.fight(w).toLocal(w.world(V()), V()), V(0, 1, 0), 0.8); return false; }
        h.say('You are hanging on', 'Press W or Space to let go.'); return true;
      }
      // On a wall, for as long as they like, within reason.
      hung += dt; w.pos.copy(T.to); this.tip!.k = 0; w.vel.set(0, 0, 0); w.turnTo(w.look.clone().applyAxisAngle(on.up(w.pos, a), -i.dx * 0.0021), clamp(w.lookPitch - i.dy * 0.0021, -1.5, 1.5)); if (hung < 6 && !i.pressed('KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', USE_KEY)) return true;
      landed = 0; if (i.pressed('Space')) w.push(on.up(w.pos, V()).multiplyScalar(4)); return false;
    } };
    return true;
  }
  /** Turns the body so that the feet go first. Call after it has been stood where it goes. */
  tilt(g: THREE.Object3D, W: Walker) { const T = this.tip; if (!T || T.k <= 0.001) return; const up = this.upOut(W.on, W.pos), to = V().copy(T.up).applyQuaternion(W.on.quat).normalize(), q = Quat().setFromUnitVectors(up, to), k = Quat().slerp(q, T.k), mid = up.clone().multiplyScalar(0.95); g.position.add(mid).sub(mid.clone().applyQuaternion(k)); g.quaternion.premultiply(k); }
  /** Leans the view with it, and opens it out. */
  sway(quat: Q, W: Walker | null): number { const T = this.tip; if (!T || !W || T.k <= 0.001) return 0; const to = a.copy(T.up).applyQuaternion(W.on.quat), x = b.set(1, 0, 0).applyQuaternion(quat).dot(to); quat.multiply(q0.setFromAxisAngle(c.set(0, 0, 1), clamp(-x, -0.5, 0.5) * T.k * 0.9)); return 20 * T.k; }

  // ---- The pocket watch

  private remember(dt: number) {
    const h = this.h, mode = h.mode(), W = h.walker(), f = h.flight, of = mode === 'foot' ? W?.on ?? null : mode === 'ship' && (f.mode === 'fly' || f.mode === 'pulse') ? f : null;
    if (of !== this.pastOf) { this.past.length = 0; this.pastOf = of; this.tick = 0; } if (!of || this.run) return; if ((this.tick -= dt) > 0) return; this.tick = 0.1;
    const K = h.armed.kit, foot = mode === 'foot', near = !foot && f.clear < 60e3 ? h.world.nearest : null, M: Moment = { t: this.time, pos: V(), body: near, look: V(), pitch: 0, quat: Quat(), vel: V(), throttle: 0, hull: 1, shield: 0, mags: {}, missiles: 0, them: [] };
    if (foot) { M.pos.copy(W!.pos); M.look.copy(W!.look); M.pitch = W!.lookPitch; M.vel.copy(W!.vel); M.hull = K.hull; M.shield = K.shield; M.mags = { ...K.mags } as Record<string, number>; for (const g of h.armed.fight?.guards ?? []) if (g.state !== 'down' && !g.gone) M.them.push([g, g.pos.clone(), g.face.clone()]); }
    else { if (near) { near.toLocal(f.pos, M.pos); M.quat.copy(near.quat).invert().multiply(f.quat); M.vel.copy(f.vel).applyQuaternion(q0.copy(near.quat).invert()); } else { M.pos.copy(f.pos); M.quat.copy(f.quat); M.vel.copy(f.vel); } M.throttle = f.throttle; M.hull = h.deals.fitout.hull; M.shield = h.combat.shield; M.missiles = h.deals.fitout.missiles; for (const o of h.traffic()?.contacts ?? []) if (o.hostile && o.pos.distanceTo(f.pos) < 20e3) M.them.push([o, o.pos.clone(), o.quat.clone()]); }
    this.past.push(M); while (this.past.length && this.past[0]!.t < this.time - SECS.back) this.past.shift();
  }
  /** Saves the player from the worst, once a charge. True if it has, or is in the middle of it. */
  spare(): boolean {
    if (this.run && this.rewinding) return true;
    const m = this.h.mode(); if (!m || !this.has('tuesday') || (this.wait.get('tuesday') ?? 0) > 0 || this.past.length < 4) return false;
    if (!this.rewind(true)) return false; this.wait.set('tuesday', POWER.tuesday.wait); return true;
  }
  private rewinding = false;
  private rewind(saved: boolean): boolean {
    const h = this.h, list = [...this.past], foot = h.mode() === 'foot', W = h.walker(), f = h.flight; if (list.length < 4) { h.say('The watch has nowhere to go back to yet', 'It needs a second or two in one place first.', true); return false; }
    const secs = 1.35, first = list[0]!; let t = 0; this.rewinding = true; this.run = null; this.tip = null; this.sound.rewind(secs); this.past.length = 0;
    const K = h.armed.kit, better = () => { if (foot) { K.hull = Math.max(first.hull, 35, saved ? 60 : 0); K.shield = Math.max(first.shield, saved ? K.room * 0.5 : 0); K.quiet = 99; Object.assign(K.mags, first.mags); } else { h.deals.fitout.hull = Math.max(first.hull, 0.35); h.combat.shield = Math.max(first.shield, saved ? h.deals.stats.shield * 0.5 : 0); h.deals.fitout.missiles = Math.max(h.deals.fitout.missiles, first.missiles); } };
    better(); h.combat.ord.still(f.pos, 9000, 'player'); const F = h.armed.fight; if (F) for (const o of F.bolts) o.left = 0;
    this.run = { step: (dt) => {
      t += dt; const k = smoothstep(0, 1, t / secs), x = (1 - k) * (list.length - 1), i = Math.min(list.length - 2, Math.floor(x)), u = x - i, A = list[i]!, B = list[i + 1]!, w = h.walker(); if (foot !== (h.mode() === 'foot') || (foot && w !== W)) { this.still_(); return false; }
      if (foot) { w!.pos.copy(A.pos).lerp(B.pos, u); w!.turnTo(a.copy(A.look).lerp(B.look, u).normalize(), lerp(A.pitch, B.pitch, u)); w!.vel.set(0, 0, 0); w!.pose.speed = A.vel.length(); w!.pose.forward = -1; w!.pose.grounded = true; }
      else { const p = V().copy(A.pos).lerp(B.pos, u), q = Quat().copy(A.quat).slerp(B.quat, u); if (A.body && A.body === B.body) { p.applyQuaternion(A.body.quat).add(A.body.pos); q.premultiply(A.body.quat); f.pos.copy(p); f.quat.copy(q); } else if (!A.body && !B.body) { f.pos.copy(p); f.quat.copy(q); } f.vel.set(0, 0, 0); }
      for (const [o, p, r] of A.them) if (foot) { const g = o as Guard; if (g.state === 'down') continue; g.pos.copy(p); g.face.copy(r as V3); } else if ((o as Contact).hull > 0) { this.moveShip(o as Ship, p); }
      h.hud.rewind(smoothstep(0, 0.12, t / secs) * smoothstep(1, 0.86, t / secs), k, h.canvas); if (t < secs) return true;
      this.still_(); better(); if (foot) { w!.vel.copy(first.vel).multiplyScalar(0.3); } else { const v = V().copy(first.vel); if (first.body) v.applyQuaternion(first.body.quat); f.vel.copy(v); f.throttle = first.throttle; }
      h.say(saved ? 'The pocket watch saved you' : 'Eight seconds ago', saved ? 'You are back where you were a few seconds ago. It needs time to wind up again.' : 'You are as you were.'); return false;
    } }; return true;
  }
  private still_() { this.rewinding = false; this.h.hud.rewind(0, 0, this.h.canvas); }

  // ---- The tuning fork

  private fork(W: Walker): boolean {
    const h = this.h, F = this.fight(W), on = W.on, mid = W.pos.clone().addScaledVector(on.up(W.pos, V()), 1.1), C = F.toLocal(this.out(on, mid), V()), done = new Set<object>(); this.sound.fork(); h.shake(0.5); this.noise(FORK);
    if (h.touch.ringOpen(6)) h.say('The lock opened');
    this.wave('song', STRANGE_BY.song.css, () => this.out(on, mid), FORK, 1.15, 'song', (r) => {
      for (const g of this.guards(F)) { const d = g.pos.distanceTo(C); if (done.has(g) || d > r) continue; done.add(g); const dir = V().copy(g.pos).sub(C).setY(0).normalize().addScaledVector(V(0, 1, 0), 0.42).normalize(); F.near(g.pos, 0.9).find((x) => x.key === g)?.blow({ damage: 0, dir, at: V().copy(g.pos).setY(g.pos.y + 1), punch: lerp(13, 6, d / FORK), how: 'shove', arm: SMALL_ARM.shove }); }
      const P = h.others.pile; for (const f of this.folk()) { const at = this.feet(f), d = at.distanceTo(mid); if (done.has(f) || d > r) continue; done.add(f); if (f.rooted) continue; const v = P.patch.dir(a.copy(at).sub(mid).normalize(), V()).multiplyScalar(lerp(3.9, 2, d / FORK)); P.falls.topple(f, v.x, v.z); }
      if (!done.has(on)) { done.add(on); h.life()?.startle(W.pos, FORK + 20, 'horn'); }
      // Hung in the air for a moment, and then not there.
      for (let i = F.bolts.length - 1; i >= 0; i--) { const o = F.bolts[i]!; if ((o.by || o.turned) && o.pos.distanceTo(C) < r) { F.view?.spark(o.pos, V().copy(o.dir).negate(), o.arm); F.bolts.splice(i, 1); } }
    });
    return this.reveal();
  }
  private reveal(): boolean {
    const h = this.h, T = this.hold(new Through(h.world)); let t = 0; const work: Work = { id: 'song', left: SECS.show, step: (dt) => { t += dt; return t < SECS.show && h.mode() === 'foot'; }, draw: () => {
      const W = h.walker(); if (!W) return; T.begin(smoothstep(0, 0.4, t) * smoothstep(SECS.show, SECS.show - 1.5, t), this.time); const on = W.on, F = h.armed.fight, q = Quat(), stand = (p: V3, up: V3, size: number, css: string) => { if (p.distanceTo(h.cam) < 75 && p.distanceTo(h.cam) > 1.2) T.add(p, q.setFromUnitVectors(V(0, 1, 0), up), size, css); };
      if (F) for (const g of this.guards(F)) if (spellOn(g)?.size !== 0) stand(F.toWorld(g.pos, V()), V(0, 1, 0).applyQuaternion(F.frame.quat), spellOn(g)?.size ?? 1, g.state === 'surrender' || g.state === 'calm' ? '#ffd9a0' : '#ff5a4a');
      for (const f of this.folk()) stand(this.out(on, this.feet(f)), this.upOut(on, this.feet(f)), f.scale, '#8fc8ff'); for (const { w } of this.beasts()) stand(this.out(on, w.p), this.upOut(on, w.p), Math.max(0.4, w.s * 0.8), '#9dff8a');
    }, end: () => this.drop(T) }; this.works.push(work); return true;
  }
  /** While it rings: what is worth walking to, for the display. */
  marks(): { pos: V3; label: string }[] { return this.works.some((w) => w.id === 'song' && w.left > 0 && w.draw && w.end) && this.h.mode() === 'foot' ? this.h.useful() : []; }
  private forkShip(): boolean {
    const h = this.h, f = h.flight, R = 1600, done = new Set<object>(); this.sound.fork(); h.shake(0.5); let n = 0;
    this.wave('song', STRANGE_BY.song.css, () => f.pos, R, 1.5, 'song', (r) => { n += h.combat.ord.still(f.pos, r, 'player'); for (const o of h.traffic()?.contacts ?? []) { if (!o.hostile || done.has(o) || o.held || o.pos.distanceTo(f.pos) > r) continue; done.add(o); const s = o as Ship, v = V().copy(o.pos).sub(f.pos).normalize().multiplyScalar(clamp(9000 / o.radius, 60, 520)); if (s.body) v.applyQuaternion(q0.copy(s.body.quat).invert()); s.v.add(v); o.shield = Math.max(0, o.shield - o.shieldMax * 0.3); h.combat.ord.shieldHit(o, f.pos, 1.2); } });
    this.works.push({ id: 'song', left: 1.5, step: () => false }); return true;
  }

  // ---- The yawn

  private yawn(W: Walker): boolean {
    const h = this.h, F = this.fight(W), on = W.on, mid = W.pos.clone().addScaledVector(on.up(W.pos, V()), 0.6), C = F.toLocal(this.out(on, mid), V()), done = new Set<object>(); let n = 0; this.sound.yawn(); h.forget();
    this.wave('yawn', STRANGE_BY.sleeper.css, () => this.out(on, mid), YAWN, 2.6, 'sleeper', (r) => {
      for (const g of this.guards(F)) { const d = g.pos.distanceTo(C); if (done.has(g) || d > r || this.small.has(g)) continue; done.add(g); n++; F.halt(g); cast(g).lead = () => { g.vel.set(0, 0, 0); F.halt(g); }; this.asleep.set(g, { t: 0, from: SECS.sleep + Math.random() * 3, hp: g.hull + g.shield, kind: 'guard', snore: 2 + Math.random() * 3 }); if (Math.random() < 0.35) F.onLine(g, any(SPEECH.sleepy)); }
      for (const f of this.folk()) { if (done.has(f) || this.feet(f).distanceTo(mid) > r) continue; done.add(f); if (!f.rooted && !h.others.pile.falls.doze(f, SECS.sleep)) continue; n++; this.asleep.set(f, { t: 0, from: SECS.sleep, hp: 0, kind: 'folk', sat: f.rooted, snore: 2 + Math.random() * 4 }); }
      for (const { h: herd, w } of this.beasts()) { if (done.has(w) || w.p.distanceTo(mid) > r) continue; done.add(w); n++; this.asleep.set(w, { t: 0, from: SECS.sleep, hp: w.hp, kind: 'beast', h: herd, snore: 2 + Math.random() * 3 }); }
      // When there is nobody left awake to mind, nobody minds.
      if (F.alarmed && done.size && this.guards(F).length && this.guards(F).every((g) => napNow(g) > 0 || this.asleep.has(g) || g.state === 'surrender')) { F.callOff(); for (const g of this.guards(F)) if (this.asleep.has(g)) F.halt(g); }
    });
    this.works.push({ id: 'sleeper', left: SECS.sleep, step: () => this.asleep.size > 0 || done.size === 0 && this.time < born + 2.6 }); const born = this.time; return true;
  }
  /** Somebody's sleep, coming on or going. */
  private dozing(dt: number) {
    for (const [o, s] of this.asleep) {
      s.t += dt; const g = o as Guard, f = o as Folk, w = o as Beastie, out = s.t > s.from; if (s.kind === 'guard') { const S = cast(o); S.nap = clamp(S.nap + (out ? -dt / 0.8 : dt / 1.2), 0, 1); if (g.state === 'down' || g.gone) { lift(o); this.asleep.delete(o); continue; } if (g.hull + g.shield < s.hp - 0.01) this.wake(o); s.hp = g.hull + g.shield; if (out && S.nap <= 0) { lift(o); this.asleep.delete(o); } }
      else if (s.kind === 'folk') { if (out || f.here <= 0 || (!s.sat && f.hit?.stage !== 'nap' && s.t > 0.2)) { h_rouse(this.h.others, f); this.asleep.delete(o); } }
      else { if (out || w.fall || w.hp < s.hp || !s.h) { this.asleep.delete(o); if (s.h) s.h.until = 0; continue; } s.h.mood = 'rest'; s.h.until = 2; s.h.wrath = 0; w.want = 0; w.v *= Math.exp(-dt * 5); w.dx = w.dz = 0; }
    }
  }
  private wake(o: object) { const s = this.asleep.get(o); if (!s) return; s.t = Math.max(s.t, s.from); }
  /** Something loud, `r` metres off or less: nobody sleeps through that. */
  noise(r: number) { if (r <= 0 || !this.asleep.size) return; const W = this.h.walker(), F = this.h.armed.fight; if (!W) return; let n = 0; for (const [o, s] of this.asleep) { if (s.t > s.from) continue; const p = s.kind === 'guard' ? W.on.toLocal(F?.toWorld((o as Guard).pos, V()) ?? V(), V()) : s.kind === 'folk' ? this.feet(o as Folk) : (o as Beastie).p; if (p.distanceTo(W.pos) > r) continue; this.wake(o); if (s.kind === 'guard' && F && !n++) F.onLine(o as Guard, any(SPEECH.woken)); } }
  /** The Zs. */
  private nap() {
    if (!this.asleep.size) { if (this.zeds) { this.drop(this.zeds); this.zeds = null; } return; } const W = this.h.walker(), F = this.h.armed.fight; if (!W) { this.zeds?.hide(); return; } const Z = (this.zeds ??= this.hold(new Zeds(this.h.world))); Z.begin();
    for (const [o, s] of this.asleep) { if (s.t < 1 || s.t > s.from) continue; const g = o as Guard, f = o as Folk, w = o as Beastie, up = s.kind === 'guard' && F ? V(0, 1, 0).applyQuaternion(F.frame.quat) : this.upOut(W.on, W.pos), at = s.kind === 'guard' ? (F ? F.toWorld(g.pos, V()) : null) : this.out(W.on, s.kind === 'folk' ? this.feet(f) : w.p); if (!at) continue; const d = at.distanceTo(this.h.cam); if (d > 60) continue; Z.over(at.addScaledVector(up, s.kind === 'beast' ? w.s * 0.8 : 0.95), up, this.time, g.seed ?? Math.floor(s.snore * 97)); if ((s.snore -= 1 / 60) < 0) { s.snore = 3 + Math.random() * 3; if (d < 14) this.sound.snore(1 / (1 + d * 0.25), g.seed ?? 3); } }
  }
  private yawnShip(): boolean {
    const h = this.h, f = h.flight, near = (h.traffic()?.contacts ?? []).filter((o) => o.hostile && o.pos.distanceTo(f.pos) < 8000); this.sound.yawn(); h.forget(); h.traffic()?.calm(); this.wave('yawn', STRANGE_BY.sleeper.css, () => f.pos, 2600, 2.6, 'sleeper'); this.works.push({ id: 'sleeper', left: 2.6, step: () => false });
    h.say(near.length ? 'They have all nodded off' : 'Nobody here was after you', near.length ? 'The ships that were attacking you have lost interest.' : ''); return true;
  }

  // ---- The reflection

  private twin(W: Walker): boolean {
    const h = this.h, on = W.on, up = on.up(W.pos, V()), side = V().copy(W.look).cross(up).normalize(), spot = V(); let ok = false;
    for (const [s, f] of [[1.5, 0.4], [-1.5, 0.4], [0, 1.8], [1, -1], [-1, -1]] as const) { spot.copy(W.pos).addScaledVector(side, s).addScaledVector(W.look, f); on.setHeight(spot, on.height(W.pos) + 0.6); const fl = on.floor(spot); if (fl === -Infinity || Math.abs(fl - on.height(W.pos)) > 1.2) continue; on.setHeight(spot, fl); a.copy(spot); on.collide(a, 0.4); if (a.distanceTo(spot) < 0.1) { ok = true; break; } } if (!ok) spot.copy(W.pos);
    const body = new Android(h.world), glass = this.hold(new Glass(h.world, 1.15, 2.2)), pose: AndroidPose = { speed: 0, strafe: 0, forward: 1, grounded: true, vy: 0, jet: false, swim: false, lookYaw: 0, lookPitch: 0, crouch: 0 }; let F: Firefight | null = null, me: Comrade | null = null, t = 0, end = -1; const at = V().copy(this.out(on, spot)), local = spot.clone(), face = V().copy(W.look), broke = V();
    // Its own kind of light: a little cold, as if from behind glass.
    body.ambient.set(0.12, 0.2, 0.21); this.sound.glass(true);
    const join = () => { F = this.fight(W); const p = F.toLocal(this.out(on, local), V()); me = F.addAlly({ id: 'twin', name: 'Your reflection', seed: 77, arm: h.armed.kit.current ?? 'sidearm', pos: p, face: F.dirToLocal(V().copy(face).applyQuaternion(on.quat), V()), hull: 140, shield: 110, skill: 1 }); cast(me).size = 0; }; join();
    const work: Work = { id: 'mirror', left: SECS.twin, step: (dt) => {
      t += dt; const w = h.walker(); if (!w || w.on !== on) return false;
      if (end >= 0) return (end += dt) < 1.5;
      if (h.armed.fight !== F) join(); const m = me!; local.copy(on.toLocal(F!.toWorld(m.pos, V()), V())); face.copy(V().copy(m.face).applyQuaternion(F!.frame.quat).applyQuaternion(q0.copy(on.quat).invert())); m.arm = h.armed.kit.current ?? m.arm; cast(m).size = 0;
      if (t > SECS.twin || m.state === 'down') { end = 0; work.left = 0; broke.copy(local); this.sound.glass(false); glass.shatter(); F!.dismiss(m); lift(m); }
      return true;
    }, draw: (dt) => {
      const m = me!, up = this.upOut(on, local), look = V().copy(face).applyQuaternion(on.quat), q = Quat().setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), look, up)); this.out(on, local, at); const here = end < 0 && t > 0.38;
      body.visible = here; body.group.position.copy(at).sub(h.world.camPos); body.group.quaternion.copy(q); body.group.scale.set(-1, 1, 1);
      const v = Math.hypot(m.vel.x, m.vel.z); pose.speed = v; pose.forward = v > 0.1 ? (m.vel.x * m.face.x + m.vel.z * m.face.z) / v : 1; pose.strafe = v > 0.1 ? (m.vel.x * m.face.z - m.vel.z * m.face.x) / v : 0; pose.armed = m.look.drawn > 0.3 || h.armed.drawn; pose.aim = m.look.aim; pose.pitch = m.look.pitch; pose.lookPitch = m.look.pitch; pose.kick = m.look.kick; pose.reload = m.look.reload; pose.crouch = m.look.crouch; body.hold(m.arm); body.update(dt, this.time, pose);
      const g = V().copy(at).addScaledVector(look, 0.12).addScaledVector(up, 0.02), stand = smoothstep(0, 0.35, t) * smoothstep(1.15, 0.8, t); if (end < 0) { glass.show(g, q, t < 1.2 ? 1 : 0); glass.stand(stand, this.time); } else { glass.show(this.out(on, broke), q, 1); glass.scatter(dt, end, 7); }
    }, end: () => { if (F && me && !me.gone && F.allies.includes(me)) F.dismiss(me); if (me) lift(me); body.dispose(); this.drop(glass); } };
    this.works.push(work); return true;
  }
  private second: { at: V3; quat: Q; busy: boolean } | null = null;
  private wing(): boolean {
    const h = this.h, f = h.flight, own = h.craft(), body = buildCraft(h.world, h.deals.p.ship), glass = this.hold(new Glass(h.world, own.radius * 2.6, own.radius * 2.2)); let t = 0, end = -1; const at = V(), q = Quat().copy(f.quat), off = own.radius * 2.5 + 5, S = (this.second = { at, quat: q, busy: false }); at.copy(f.pos); this.sound.glass(true); const from = V();
    const work: Work = { id: 'mirror', left: SECS.twin, step: (dt) => { t += dt; if (h.mode() !== 'ship' || (f.mode !== 'fly' && f.mode !== 'pulse')) return false; if (end >= 0) return (end += dt) < 1.6; if (t > SECS.twin) { end = 0; work.left = 0; this.second = null; from.copy(at).sub(f.pos); glass.shatter(); this.sound.glass(false); } return true; }, draw: (dt) => {
      q.slerp(f.quat, damp(6, dt)); const out = V(1, 0.1, -0.85).multiplyScalar(off * smoothstep(0.1, 1.3, t)).applyQuaternion(f.quat).add(f.pos); if (end < 0) { at.copy(out); at.addScaledVector(V(0, 1, 0).applyQuaternion(q), Math.sin(this.time * 1.1) * own.radius * 0.06); } else at.copy(f.pos).add(from);
      S.at.copy(at); body.setVisible(end < 0 && t > 0.3); body.group.position.copy(at).sub(h.world.camPos); body.group.quaternion.copy(q); body.group.scale.set(-1, 1, 1); body.throttle = own.throttle; body.boost = own.boost; body.pulse = own.pulse; body.gear = own.gear; body.update(dt, this.time);
      const g = V().copy(f.pos).addScaledVector(V(1, 0.05, -0.85).applyQuaternion(f.quat), off * 0.5); if (end < 0) { glass.show(t < 1.4 ? g.addScaledVector(V(0, 1, 0).applyQuaternion(f.quat), -own.radius * 1.1) : at, Quat().copy(f.quat).multiply(Quat().setFromAxisAngle(V(0, 1, 0), Math.PI / 2)), t < 1.4 ? 1 : 0); glass.stand(smoothstep(0, 0.4, t) * smoothstep(1.4, 1, t), this.time); } else { glass.show(at, q, 1); glass.scatter(dt, end, 0); }
    }, end: () => { this.second = null; body.dispose(); this.drop(glass); } };
    this.works.push(work); return true;
  }
  /** Whatever the player's ship fires, so does the other one. */
  private echo(s: Shot) { const S = this.second; if (!S || S.busy || s.by !== 'player' || this.h.mode() !== 'ship') return; S.busy = true; this.h.combat.ord.fire({ ...s, pos: V().copy(s.pos).sub(this.h.flight.pos).add(S.at) }); S.busy = false; }

  // ---- The staff key

  private whither(): Whither[] { const s = this.h.save(); return STRANGE.map((d) => ({ id: d.id, note: s[d.id]?.includes('over') ? 'Put right' : s[d.id]?.includes('been') ? 'You have been here' : 'You have not been here' })); }
  /** Opens a door to one of them, wherever the player is. */
  door(id: StrangeId): boolean {
    const h = this.h, why = this.off('office'); if (why) { h.say('You cannot use the staff key here', `${why}.`, true); return false; } const foot = h.mode() === 'foot', W = h.walker(), f = h.flight, n = STRANGE.findIndex((d) => d.id === id) + 1; let t = 0, gone = -1; h.fetch(id); this.sound.door(); this.wait.set('office', POWER.office.wait);
    const old = this.works.find((w) => w.id === 'office'); if (old) { old.end?.(); this.works = this.works.filter((w) => w !== old); }
    if (foot) {
      const on = W!.on, spot = V(), up = on.up(W!.pos, V()), face = V(); let best = false;
      for (const [turn, far] of [[0, 3], [0.5, 3], [-0.5, 3], [0, 2], [1, 2.4], [-1, 2.4], [2, 2.2], [-2, 2.2], [3.14, 2.2]] as const) { face.copy(W!.look).applyAxisAngle(up, turn); spot.copy(W!.pos).addScaledVector(face, far); on.setHeight(spot, on.height(W!.pos) + 0.8); const fl = on.floor(spot); if (fl === -Infinity || Math.abs(fl - on.height(W!.pos)) > 1 || on.ceiling(spot) - fl < 2.35) continue; on.setHeight(spot, fl); a.copy(spot); on.collide(a, 0.55); if (a.distanceTo(spot) < 0.08) { best = true; break; } }
      if (!best) { h.say('No room for a door here', 'Move somewhere more open and try again.', true); this.wait.delete('office'); return false; }
      const D = this.hold(new Door(h.world, on.body?.lit ?? h.world.self, STRANGE_BY[id].css, n)), q = Quat().setFromRotationMatrix(new THREE.Matrix4().lookAt(face, V(), on.up(spot, V()))), work: Work = { id: 'office', left: SECS.door, step: (dt) => { t += dt; const w = h.walker(); if (!w || w.on !== on) return false; if (gone >= 0) return (gone += dt) < 0.5; if (t > SECS.door) { gone = 0; this.sound.shut(); return true; } if (t > 0.6 && w.pos.distanceTo(spot) < 0.8) { h.visit(id); return false; } return true; }, draw: () => { D.show(this.out(on, spot), q0.copy(on.quat).multiply(q), (0.2 + 0.8 * smoothstep(0, 0.35, t)) * (gone >= 0 ? smoothstep(0.5, 0.25, gone) : 1)); D.swing(gone >= 0 ? smoothstep(0.25, 0, gone) : smoothstep(0.45, 1.5, t), this.time); }, end: () => this.drop(D) };
      this.works.push(work); return true;
    }
    // Out in space it does not wait to be flown through.
    const r = h.craft().radius, size = (r * 3.4) / 2, D = this.hold(new Door(h.world, h.world.lit, STRANGE_BY[id].css, n)), far = r * 9 + 40, dir = V(0, 0, -1).applyQuaternion(f.quat), q = Quat().copy(f.quat); let d = far;
    this.works.push({ id: 'office', left: 4, step: (dt) => { t += dt; if (h.mode() !== 'ship') return false; d = far * (1 - smoothstep(1.7, 3.3, t) * 1.02); if (t > 3.3) { h.visit(id); return false; } return true; }, draw: () => { q.slerp(f.quat, 0.12); dir.set(0, 0, -1).applyQuaternion(f.quat); D.show(V().copy(f.pos).addScaledVector(dir, d).addScaledVector(V(0, 1, 0).applyQuaternion(f.quat), -size * 1.08), q, size * (0.1 + 0.9 * smoothstep(0, 0.4, t))); D.swing(smoothstep(0.5, 1.7, t), this.time); }, end: () => this.drop(D) }); return true;
  }

  /** The player is somewhere else altogether: whatever was going on is not. */
  clear() { for (const w of this.works) w.end?.(); this.works = []; if (this.run && this.rewinding) this.still_(); this.run = null; this.tip = null; for (const [o, s] of this.small) { if (s.kind === 'folk') (o as Folk).scale = s.was; if (s.kind === 'beast') (o as Beastie).s = s.was; lift(o); } this.small.clear(); for (const o of this.asleep.keys()) lift(o); this.asleep.clear(); if (this.zeds) { this.drop(this.zeds); this.zeds = null; } this.past.length = 0; this.pastOf = null; this.shutRow(); }
  dispose() { this.clear(); for (const p of [...this.props]) this.drop(p); this.sound.dispose(); this.h.hud.dispose(); this.h.armed.kit.spare = null; }
}
const h_rouse = (o: Bystanders, f: Folk) => { if (f.hit?.stage === 'nap') o.pile.falls.rouse(f); };
