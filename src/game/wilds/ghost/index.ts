import * as THREE from 'three';
import { TAU, clamp, damp, smoothstep } from '../../../core/math';
import { GLOW, GhostShip } from '../../../render/wilds/ghost-ship';
import { BAYS, BELL, BORE, BOW, BREACH, BREAK, HALL, HEART, PYLONS, TRENCH, TURRETS, WAY, ajar, aside, girth, hollow, stops } from '../../../render/wilds/ghost-plan';
import type { Shot } from '../../../render/ordnance';
import type { Foe } from '../../combat';
import { lookQuat, type Flight, type FlightInput } from '../../flight';
import type { WildCtx, Wonder, WonderMaker } from '../kit';
import { Boys, SIDE } from './boys';
import { Voice } from './voice';
import { CSS, HAIL, LAMPS, LINES, LOG, RELIEF, SHIP, WHO } from './words';

type V3 = THREE.Vector3;
type Stage = 'quiet' | 'hail' | 'wake' | 'strafe' | 'trench' | 'breach' | 'heart' | 'flee' | 'end' | 'over';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), d = V(), e = V(), O = V(), q0 = new THREE.Quaternion(), UP = V(0, 1, 0);
const pick = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]!;
/** Where each stage starts again from, in her axes, and what it looks at. */
const POST = { strafe: [[900, 760, -7300], [120, 200, -3600]], trench: [[0, 470, -4700], [0, 235, -1500]], breach: [[1750, 160, -1900], [360, -80, -880]], heart: [[0, -150, 3080], [0, -60, 3300]], flee: [[0, 20, 3010], [0, BORE.y, 0]] } as const;
const NEXT = { gun: 180, ghost: 110, bay: 230, pylon: 75, clamp: 140, heart: 720 };
interface Volley { from: V3; to: V3; t: number; hit: boolean }

class Patience implements Wonder {
  readonly ship: GhostShip; stage: Stage = 'quiet'; private boys: Boys; private voice: Voice; private c: WildCtx;
  /** Everything of hers to shoot, whatever stage it belongs to; and the list the game gets, which changes only with the stage. */
  private guns: Foe[]; private bays: Foe[]; private pylons: Foe[]; private clamps: Foe[]; private core: Foe; private list: Foe[] = [];
  private l = V(); private lv = V(); private t = 0; private film: { kind: 'wake' | 'open' | 'end'; t: number; len: number } | null = null;
  private volleys: Volley[] = []; private nextVolley = 7; private gunT: number[] = TURRETS.map((_, i) => 2 + i * 0.7); private bayT = [3, 6]; private flakT = 0; private flakHurt = 0; private burning: V3[] = []; private burnT = 0; private stormT = 3; private bolts: { to: V3; t: number; hit: boolean }[] = [];
  private fireZ = 4000; private chase = false; private fleeT = 0; private popT = 0; private roarT = 0; private kind = false; private dream = false; private clock = 0; private counting = false; private told = new Set<string>(); private next = 0; private queue: { at: number; run: () => void }[] = []; private now = 0; private lampT = 0; private doorWas = [0, 0, 0, 0]; private beatT = 0; private race = -1; private raceWas = 0; private bellT = -1; private endDir = V(); private falls = 0; private endHit = 0;

  constructor(c: WildCtx) {
    this.c = c; /* A little above the middle, where whoever has just come sees her across the bright of the galaxy. */ this.ship = new GhostShip(c.world, c.at.clone().add(V(0, 2500, 0)), c.spot.seed); this.boys = new Boys(c, c.world.least ? 4 : 6); this.voice = new Voice(c.audio);
    const foe = (id: string, name: string, kind: string, hull: number, radius: number, p: V3, gap?: (p: V3) => number): Foe => ({ id: `wild:ghost-${id}`, name, kind, pos: this.ship.toWorld(p, V()), vel: V(), radius, side: SIDE, hull, hullMax: hull, shield: 0, shieldMax: 0, hostile: true, gap });
    this.guns = TURRETS.map((t, i) => { const p = V(t.x + t.n[0] * 34, t.y + t.n[1] * 34, t.z), f = foe(`gun${i}`, t.name, t.ghost ? 'Gun, there only in the green light' : 'Gun', t.ghost ? NEXT.ghost : NEXT.gun, 74, p); if (t.ghost) f.gap = (q) => (this.ship.shown(t.z) > 0.2 ? q.distanceTo(f.pos) - 74 : 1e6); return f; });
    this.bays = BAYS.map((b, i) => foe(`bay${i}`, i ? 'Starboard launch bay' : 'Port launch bay', 'Launch bay', NEXT.bay, 76, V(b.x + b.s * 6, b.y, b.z)));
    this.pylons = PYLONS.map((p, i) => foe(`pylon${i}`, 'Shield pylon', 'Pylon', NEXT.pylon, 30, V(p.x, TRENCH.floor + 62, p.z)));
    this.clamps = [0, 1, 2, 3].map((i) => { const w = (i / 4) * TAU + 0.78; return foe(`clamp${i}`, 'Clamp', 'Holds the heart still', NEXT.clamp, 48, V(HEART.x + Math.cos(w) * 214, HEART.y, HEART.z + Math.sin(w) * 214)); });
    this.core = foe('heart', 'The heart', 'Reactor', NEXT.heart, HEART.r + 4, V(HEART.x, HEART.y, HEART.z));
    this.reset(c.has('over') ? 'over' : 'quiet');
  }
  get ready() { return this.ship.ready; }
  get calm() { return true; }
  get sub() { return this.stage === 'over' ? 'Her fight is over' : this.stage === 'quiet' ? 'Two dead fleets' : SHIP; }
  /** Said once a fight, unless `again`. */
  private say(key: string, line: string, again = false) { if (!again && this.told.has(key)) return; this.told.add(key); this.c.shout(WHO, line); this.voice.say(line); }
  private after(secs: number, run: () => void) { this.queue.push({ at: this.now + secs, run }); }
  private world(x: number, y: number, z: number, out = V()) { return this.ship.toWorld(out.set(x, y, z), out); }
  private put(k: keyof typeof POST, dark = true) { const [p, l] = POST[k], o = 90; const at = V(...p), look = V(...l); if (k === 'strafe') at.x += o; this.c.put(this.ship.toWorld(at, at), this.ship.toWorld(look, look), k === 'flee' ? 60 : k === 'heart' ? 10 : 300, dark); }

  /** Back into the fight beside the nearest thing still to be shot at. */
  private near() { let k = 0, bd = 1e9; const at = [...TURRETS.map((t) => ({ z: t.z, n: t.n as readonly number[], x: t.x, y: t.y })), ...BAYS.map((b) => ({ z: b.z, n: [b.s, 0, 0], x: b.x, y: b.y }))]; [...this.guns, ...this.bays].forEach((o, i) => { const g = o.hull > 0 ? o.pos.distanceTo(this.c.here) : 1e9; if (g < bd) { bd = g; k = i; } }); const o = at[k]!, p = V(o.x + o.n[0]! * 900, o.y + o.n[1]! * 900 + 160, o.z - 1300); this.c.put(this.ship.toWorld(p, p), this.world(o.x, o.y, o.z), 300, true); }
  /** How hard she hits. Less, the more often she has had to tow somebody clear. */
  private get edge() { return Math.max(0.5, 1 - 0.13 * this.falls); }
  /** Everything as it is when a stage begins, whichever way it was come to. */
  private reset(stage: Stage) {
    const S = this.ship, order: Stage[] = ['quiet', 'hail', 'wake', 'strafe', 'trench', 'breach', 'heart', 'flee', 'end', 'over'], past = (s: Stage) => order.indexOf(stage) > order.indexOf(s); this.stage = stage; this.t = 0; this.volleys = []; this.bolts = []; this.film = null;
    this.guns.forEach((f, i) => { const off = past('strafe'); f.hull = off ? 0 : f.hullMax; S.guns[i]!.gone = off ? 900 : -1; S.moving.guns[i]!.off = off; }); this.bays.forEach((f) => (f.hull = past('strafe') ? 0 : f.hullMax)); if (!past('strafe')) this.burning = [];
    this.pylons.forEach((f, i) => { const off = past('trench'); f.hull = off ? 0 : f.hullMax; S.pylons[i] = off ? 99 : -1; S.moving.pylons[i]!.off = off; }); S.shieldOn = past('trench') ? 0 : 1; S.moving.shield.off = past('trench');
    this.clamps.forEach((f, i) => { const off = past('heart'); f.hull = off ? 0 : f.hullMax; S.clamps[i] = off ? 99 : -1; }); this.core.hull = past('heart') ? 0 : this.core.hullMax; S.heartGone = past('flee'); S.moving.core = !past('heart'); S.heat = past('heart') ? 1.6 : 0.6; S.open = 0; S.blockOpen = past('heart') ? 1 : 0; S.capOpen = past('flee') ? 1 : 0; S.fireK = 0; this.fireZ = 4100; this.chase = false; this.fleeT = 0;
    const over = stage === 'over'; S.moving.broken = over ? 1 : 0; S.dead = over; S.lit = past('wake') ? 1.1 : 0; S.life = over ? 0 : 1; S.sweepK = past('wake') && !over ? 1 : 0; if (over) S.crew = 0; if (stage === 'quiet') { this.told.clear(); this.falls = 0; } this.boys.recall(); this.choose();
    if (over) for (const o of [...this.guns, ...this.bays]) o.hull = 0;
  }
  /** Who there is to shoot at now. The same list, filled again. */
  private choose() { const s = this.stage, L = this.list; L.length = 0; if (s === 'strafe') L.push(...this.guns, ...this.bays, ...this.boys.foes); else if (s === 'trench') L.push(...this.pylons, ...this.boys.foes); else if (s === 'heart') L.push(...(this.clamps.some((o) => o.hull > 0) ? this.clamps : [this.core])); }
  foes() { return this.list; }

  // ------------------------------------------------------------ where things are

  gap(p: V3) { const l = this.ship.toLocal(p, a), g = this.ship.gap(l), fat = Math.max(0, this.c.me.radius - 24); return fat && this.ship.inside > 0.4 ? g + fat : g; }
  private where(l: V3): 'out' | 'trench' | 'way' | 'hall' | 'heart' | 'barrel' {
    if (Math.abs(l.x) > 700 || Math.abs(l.y) > 420) return 'out'; if (Math.abs(l.x) < 115 && l.y > TRENCH.floor - 10 && l.y < 400 && l.z > TRENCH.z0 - 200 && l.z < TRENCH.z1) return 'trench'; if (this.ship.moving.broken > 0) { const h = this.fore(l, d); return Math.hypot(h.x, h.y - BORE.y) < BORE.r + 30 && h.z < BREAK + 100 && h.z > BOW - 100 ? 'barrel' : 'out'; }
    if (hollow(l.x, l.y, l.z, true) > 25 || l.x > 470) return 'out'; if (Math.hypot(l.x - HEART.x, l.y - HEART.y, l.z - HEART.z) < HEART.room + 20) return 'heart'; if (Math.hypot(l.x, l.y - BORE.y) < BORE.r + 25) return 'barrel'; return l.z > HALL.z0 ? 'hall' : 'way';
  }
  /** Into the axes of the front half, once there are two. */
  private fore(l: V3, out: V3) { this.ship.settle(e.set(0, 0, BREAK - 1), e); out.copy(l).sub(e); const p = this.ship.settle(b.set(0, 0, BREAK - 2), b).sub(e).normalize(), y = this.ship.settle(V(0, 1, BREAK - 1), V()).sub(e).normalize(), x = V().crossVectors(p, y); return out.set(out.dot(x), out.dot(y), -out.dot(p) + BREAK - 1); }
  limit(p: V3) {
    if (this.stage === 'hail' || this.stage === 'wake') return 70; const l = this.ship.toLocal(p, a), far = l.length(); if (far > 40e3) return Math.max(2200, (far - 24e3) * 0.36);
    const w = this.where(l); if (w === 'way') return 170; if (w === 'hall') return 230; if (w === 'heart') return 210; if (w === 'barrel') return this.stage === 'over' ? 270 : 345; if (w === 'trench') return 330;
    return clamp(330 + (this.ship.gap(a) - 300) * 0.42, 330, 3800);
  }
  private side: [number, number] = [0, 0];
  /** Eases the ship round whatever lies across the way. The player will think it was them. */
  push(_p: V3, _v: V3, out: V3) {
    const l = this.l;
    // In at the hole: whoever is pointing at it more or less, goes in.
    if (this.stage === 'breach' && !this.film && l.x > 380 && l.x < 1400) { const y = -72 - l.y, z = -940 + (560 - l.x) * 0.45 - l.z, off = Math.hypot(y, z), nose = this.ship.dirLocal(d.set(0, 0, -1).applyQuaternion(this.c.flight.quat), d).x; if (off > 12 && off < 420 && nose < -0.45) return this.ship.dirWorld(out.set(0, y / off, z / off), out).multiplyScalar(90 * Math.min(1, off / 110)); }
    if (this.film || Math.abs(l.x) > 420 || Math.abs(l.y) > 330 || Math.abs(this.lv.z) < 20 && this.c.flight.throttle < 0.1) return out.set(0, 0, 0); const nose = this.ship.dirLocal(d.set(0, 0, -1).applyQuaternion(this.c.flight.quat), d).z, k = aside(l.x, l.y, l.z, nose, 20, this.side); return k ? this.ship.dirWorld(out.set(this.side[0], this.side[1], 0), out).multiplyScalar(150 * k) : out.set(0, 0, 0); }
  wall(from: V3, dir: V3, range: number) { this.ship.toLocal(from, d); if (d.lengthSq() > 2e8) return Infinity; return stops(d, this.ship.dirLocal(dir, e), range, this.ship.moving); }
  chipped(at: V3) { if (this.stage === 'trench' || this.stage === 'strafe') { const l = this.ship.toLocal(at, a); if (Math.abs(l.x - BREACH.x) < 60 && Math.hypot((l.y - BREACH.y) / 150, (l.z - BREACH.z) / 210) < 1 && this.ship.shieldOn > 0.5) { this.ship.shieldHit = 1; if (this.stage === 'strafe') this.hint('shield', 'The shield stops everything', 'Deal with her guns first'); } } }
  private hints = new Set<string>(); private hint(k: string, t: string, s = '') { if (this.hints.has(k)) return; this.hints.add(k); this.c.say(t, s); }
  held() { if (this.film) return 'Not just now'; return this.ship.inside > 0.6 && this.stage !== 'over' ? (this.stage === 'flee' ? 'There is no room in here. Fly out of the bow' : 'There is no room in here. Fly back out first') : null; }

  // ------------------------------------------------------------ being hit, and hitting

  struck(id: string, damage: number, at: V3, _shot: Shot, mine: boolean) {
    const c = this.c, S = this.ship; const boy = this.boys.foes.find((o) => o.id === id); if (boy) { this.boys.struck(boy, damage, c); return; }
    const hit = (o: Foe) => { if (o.hull <= 0) return false; o.hull = Math.max(0, o.hull - damage); return o.hull <= 0; };
    const g = this.guns.findIndex((o) => o.id === id); if (g >= 0) { if (hit(this.guns[g]!)) this.gunDown(g); return; }
    const y = this.bays.findIndex((o) => o.id === id); if (y >= 0) { if (hit(this.bays[y]!)) { const s = BAYS[y]!, p = this.bays[y]!.pos; c.ord.explode(p.clone(), O, 90); for (let i = 0; i < 6; i++) this.after(i * 0.28, () => this.boom(V(s.x + s.s * 20, s.y + (Math.random() - 0.5) * 70, s.z + (Math.random() - 0.5) * 210), 150, 2.6)); this.burning.push(V(s.x + s.s * 14, s.y, s.z)); c.shake(0.7); this.say('bay', LINES.bay); this.breath(); this.count(); } return; }
    const p = this.pylons.findIndex((o) => o.id === id); if (p >= 0) { if (hit(this.pylons[p]!)) { S.pylons[p] = 0; S.moving.pylons[p]!.off = true; const q = this.pylons[p]!.pos; c.ord.blast(q, O, 34, 1); this.boom(V(PYLONS[p]!.x, TRENCH.floor + 70, PYLONS[p]!.z), 70, 1.5); this.voice.zap(); c.shake(0.5); const left = this.pylons.filter((o) => o.hull > 0).length; if (left && left % 2) this.say(`pylon${left}`, LINES.pylon[Math.min(3, (7 - left) >> 1)]!); if (!left) this.opened(); } return; }
    const k = this.clamps.findIndex((o) => o.id === id); if (k >= 0) { if (hit(this.clamps[k]!)) { S.clamps[k] = 0; c.ord.blast(this.clamps[k]!.pos, O, 40, 1); this.boom(this.ship.toLocal(this.clamps[k]!.pos, V()), 90, 1.8); c.shake(0.6); S.heat += 0.16; const n = this.clamps.filter((o) => o.hull <= 0).length; this.say(`clamp${n}`, LINES.clamp[n - 1]!); if (n === 4) { S.open = 1; this.choose(); } } return; }
    if (id === this.core.id) { S.heat = Math.min(2.1, S.heat + damage * 0.0009); if (mine && Math.random() < 0.3) this.boom(S.toLocal(at, V()), 26, 0.7); if (hit(this.core)) this.burst(false); }
  }
  private boom(p: V3, size: number, secs: number, heat = 1.5, vel: V3 | null = null) { this.ship.fires.add(this.ship.settle(p, p), vel, size, secs, heat); }
  private gunDown(i: number) {
    const c = this.c, t = TURRETS[i]!, S = this.ship, p = V(t.x + t.n[0] * 20, t.y + t.n[1] * 20, t.z); S.blowGun(i); c.ord.explode(this.guns[i]!.pos.clone(), O, 62); this.boom(p.clone(), 230, 2.6, 1.7, V(...t.n).multiplyScalar(40)); this.after(0.25, () => this.boom(p.clone().add(V(0, 20, 60)), 150, 2.4)); this.after(0.5, () => this.boom(p.clone().add(V(0, 10, -70)), 170, 3)); this.burning.push(p); this.voice.crash(0.8); c.shake(0.9); this.breath();
    if (t.ghost) this.say('ghostgun', LINES.ghost); else this.say(`gun${i}`, LINES.gun[i % LINES.gun.length]!); this.count();
  }
  private count() { const L = [...this.guns, ...this.bays], left = L.filter((o) => o.hull > 0).length; if (left === 5) this.after(5, () => this.say('half', LINES.half)); if (left || this.stage !== 'strafe') return; this.stage = 'trench'; this.t = 0; this.volleys = []; this.mark('trench'); this.boys.recall(); this.choose(); this.after(2.4, () => this.say('trench', LINES.trench)); this.c.announce('Her guns are silent', 'The shield comes from the pylons in the trench along her spine', 5); this.c.audio.discover(); }
  /** Something big has gone: a moment to get the shield up. */
  private breath() { const c = this.c; c.combat.shield = Math.min(c.deals.stats.shield, c.combat.shield + 45); this.nextVolley = Math.max(this.nextVolley, 4); }
  /** Where to start from next time, however long that is. */
  private mark(s: Stage) { if (!this.dream) this.c.done(`at-${s}`); }
  private opened() { const S = this.ship; this.stage = 'breach'; this.t = 0; this.choose(); this.boys.recall(); this.mark('breach'); S.moving.shield.off = true; this.voice.zap(); this.film = { kind: 'open', t: 0, len: 4.6 }; this.after(3.2, () => this.say('open', LINES.open)); this.after(4.7, () => this.c.announce('The shield is down', 'There is a hole in her starboard side', 4)); }
  /** Her heart stops, one way or the other. */
  private burst(kind: boolean) {
    const c = this.c, S = this.ship; this.kind = kind; this.stage = 'flee'; this.t = 0; this.fleeT = 0; this.core.hull = 0; S.moving.core = false; this.choose(); this.bolts = []; this.mark('flee'); S.heat = kind ? 1 : 2; c.shake(1.3); this.fireZ = 4100; this.chase = false; this.voice.crash(1.2);
    for (let i = 0; i < (kind ? 3 : 9); i++) this.after(i * 0.14, () => { const w = V().randomDirection(); this.boom(V(HEART.x, HEART.y, HEART.z).addScaledVector(w, 60 + 120 * Math.random()), 170, 2, 1.7, w.multiplyScalar(60)); });
    this.after(0.5, () => this.voice.bulkhead(1)); if (!kind) this.say('dead', LINES.dead); c.announce(kind ? 'The watch is yours' : 'Her heart has stopped', 'Fly out through the great gun, forward', 4);
  }
  spare() {
    const s = this.stage; if (s === 'quiet' || s === 'over' || s === 'hail') return false; const c = this.c, to = s === 'wake' ? 'strafe' : s === 'end' ? null : s === 'breach' && this.ship.inside > 0.5 ? 'breach' : (s as keyof typeof POST); c.deals.fitout.hull = 1; c.combat.shield = c.deals.stats.shield; if (!to) return true;
    c.ord.explode(c.flight.pos.clone(), O, 24); c.ord.still(c.flight.pos, 9e3, 'player'); this.volleys = []; this.bolts = []; this.nextVolley = 6; this.stormT = 4; this.flakHurt = 0; this.boys.recall(); if (s === 'flee') { this.fireZ = 4100; this.chase = false; this.fleeT = 0; this.ship.fireK = 0; }
    if (to === 'strafe') this.near(); else this.put(to); c.combat.rest(); this.after(0.8, () => { this.say('down', LINES.down[this.falls++ % LINES.down.length]!, true); c.say('Your ship gave out', 'She has been patched up. You are back at the start of this part'); }); return true;
  }

  // ------------------------------------------------------------ every frame

  away(dt: number) { this.ship.update(dt, this.c.time, this.c.cam, O); }
  update(dt: number, c: WildCtx) {
    const S = this.ship, f = c.flight; this.now += dt; this.t += dt; for (let i = this.queue.length - 1; i >= 0; i--) if (this.queue[i]!.at <= this.now) this.queue.splice(i, 1)[0]!.run();
    S.toLocal(c.here, this.l); S.dirLocal(f.vel, this.lv); S.rays.reset(); S.signals.length = 0; if (!S.ready) { S.update(dt, c.time, c.cam, f.vel); return; }
    const far = this.l.length(); this.voice.hum(clamp(1.3 - far / 30e3, 0, 1), this.stage === 'quiet' || this.stage === 'over' ? 0 : 1, dt); if (this.counting && !this.film) this.clock += dt;
    if (S.sweepK > 0) { const last = this.stage === 'strafe' && [...this.guns, ...this.bays].every((o, i) => o.hull <= 0 || TURRETS[i]?.ghost); S.sweep += dt * (last ? 300 : 560); if (S.sweep > 6800) S.sweep = -5400;
      // With nothing else left to shoot at, the light goes slowly, and only over the ones it shows.
      if (last) { let lo = 1e9, hi = -1e9; this.guns.forEach((o, i) => { if (o.hull > 0) { lo = Math.min(lo, TURRETS[i]!.z); hi = Math.max(hi, TURRETS[i]!.z); } }); if (hi > -1e9 && (S.sweep > hi + 3600 || S.sweep < lo - 1300)) S.sweep = lo - 1000; } this.beams(); }
    this.lanterns(dt); this.burn(dt); this.boys.update(dt, c, (p) => S.gap(S.toLocal(p, d)));
    switch (this.stage) {
      case 'quiet': if (far < 7800 && c.flying && c.within) this.hail(); break;
      case 'hail': if (!c.talk.isOpen) this.answer(null); break;
      case 'strafe': this.fight(dt); break;
      case 'trench': this.run(dt); break;
      case 'breach': this.enter(dt); break;
      case 'heart': this.storm(dt); break;
      case 'flee': this.flee(dt); break;
      case 'end': this.finale(dt); break;
      case 'over': this.wreck(dt); break;
    }
    if (this.film) this.roll(dt); this.shots(dt); S.update(dt, c.time, c.cam, this.film ? O : f.vel);
  }
  /** Searchlights, and the green light itself. */
  private beams() {
    const S = this.ship, t = this.c.time, k = S.sweepK * S.life; if (S.inside > 0.6 || k < 0.02) return;
    for (const [i, z] of [-3700, -1950, 900, 2700].entries()) for (const s of [-1, 1]) { const [g, y0] = girth(z), p = a.set(s * 300 * g, 260 * g + y0, z), w = t * 0.21 + i * 1.7 + s; b.set(s * (1.1 + 0.5 * Math.sin(w)), 0.55 + 0.4 * Math.sin(w * 1.3), 0.9 * Math.sin(w * 0.7)).normalize().multiplyScalar(3400).add(p); S.rays.add(p, b, 6, 190, [0.45, 1, 0.75], 0.17 * k, 0); }
    // One great lamp, going slowly down the length of her.
    const z = S.sweep; if (z > BOW - 600 && z < 5100) for (const s of [-1, 1]) { a.set(s * 1500, 1700, z - 350); b.set(s * 90, 100, z); S.rays.add(a, b, 26, 420, GLOW, 0.3 * k, 0); }
  }
  private burn(dt: number) {
    const S = this.ship; if ((this.burnT -= dt) > 0) return; this.burnT = 0.13; const o = this.burning.length ? pick(this.burning) : null; if (o && S.inside < 0.5 && o.distanceTo(this.l) < 7000) this.boom(V(o.x + (Math.random() - 0.5) * 50, o.y, o.z + (Math.random() - 0.5) * 60), 62 + Math.random() * 60, 2.8, 0.85, V(o.x > 0 ? 16 : -16, 34, 30));
    // Where she broke, something is still warm.
    if (this.stage === 'over' && Math.random() < 0.3) { const s = Math.random() < 0.5 ? -1 : 1; this.boom(V((Math.random() - 0.5) * 520, (Math.random() - 0.6) * 520, BREAK + s * 60), 110, 5, 0.7, V(0, 9, 0)); }
  }

  // ------------------------------------------------------------ the lamps in the graveyard

  private get read() { return this.c.has('order') ? 3 : this.c.has('lamp2') ? 2 : this.c.has('lamp1') ? 1 : 0; }
  private lanterns(dt: number) {
    const S = this.ship, n = this.read, L = S.yard.lanterns; if (n > 2) return; const on = this.lampT > 0 ? Math.sin(this.now * 31) > -0.1 : ((this.now * 0.9) % 2.4 < 0.7 && (this.now * 5.4) % 1 < 0.55); S.signals.push({ p: L[n]!.p, k: on ? 1 : 0.08 }); if (this.lampT > 0 && (this.lampT -= dt) > 0 && Math.floor(this.now * 9) !== this.next) { this.next = Math.floor(this.now * 9); this.voice.lamp(this.next); }
  }
  private hear() {
    const n = this.read, m = LAMPS[n as 0 | 1 | 2]; this.lampT = 3.4; this.c.shout(m.ship, m.line); this.after(3.5, () => { this.c.done(n === 2 ? 'order' : `lamp${n + 1}`); this.c.say(n === 2 ? 'You have the order from the Linnet' : 'The lamp goes out', this.stage === 'over' && n === 2 ? 'Take it to the bell, on the bridge of the wreck' : m.next); this.voice.bell(0.5); if (n === 2) this.c.audio.discover(); });
  }
  private nearLamp() { const n = this.read; return n < 3 && this.lampT <= 0 && this.ship.yard.lanterns[n]!.p.distanceTo(this.l) < 900; }

  // ------------------------------------------------------------ hello

  private hail() {
    const c = this.c; this.stage = 'hail'; this.t = 0; const line = this.resume() === 'strafe' && !this.dream ? HAIL.line : HAIL.again; this.voice.say(line);
    c.talk.open({ name: 'Admiral Everard Quill', title: `Flagship ${SHIP}`, css: CSS, radio: true, line, options: [...(c.has('order') ? [HAIL.order] : []), ...HAIL.say].map((o) => ({ label: o.label, pick: () => this.answer(o.back) })) });
  }
  private resume(): keyof typeof POST { const c = this.c; if (this.dream) return 'strafe'; return c.has('at-flee') || c.has('at-heart') ? 'heart' : c.has('at-breach') ? 'breach' : c.has('at-trench') ? 'trench' : 'strafe'; }
  private answer(back: string | null) {
    if (this.stage !== 'hail') return; const c = this.c; c.talk.close(); this.stage = 'wake'; this.t = 0; const line = back ?? HAIL.none; c.shout(WHO, line); const l = Math.min(4.6, Math.max(2, this.voice.say(line) * 0.55)); this.after(l, () => { if (this.stage !== 'wake') return; this.film = { kind: 'wake', t: 0, len: 8.4 }; this.next = 0; this.ship.lit = 0; this.voice.drums(); c.shout(WHO, HAIL.wake); });
  }

  // ------------------------------------------------------------ the pictures

  private roll(dt: number) {
    const F = this.film!, S = this.ship, c = this.c; F.t += dt; if (F.t > 0.5 && F.kind !== 'end' && c.input.pressed('Space', 'Mouse0', 'Enter', 'KeyL')) F.t = Math.max(F.t, F.len);
    if (F.kind === 'wake') { S.lit = clamp((F.t - 0.9) / 5.4, 0, 1.1); const n = Math.floor(S.lit * 9); if (n > this.next) { this.next = n; this.voice.deck(n); c.shake(0.12); } S.sweepK = smoothstep(5.6, 7, F.t); if (F.t < 5.6) S.sweep = BOW - 900; }
    if (F.kind === 'open') S.shieldOn = 1 - smoothstep(0.7, 2.6, F.t);
    if (F.t < F.len) return; this.film = null;
    if (F.kind === 'wake') { S.lit = 1.1; S.sweepK = 1; const to = this.resume(); this.reset(to); this.put(to === 'heart' ? 'breach' : to, false); if (to === 'heart') { this.reset('breach'); } this.counting = true; this.clock = 0; this.nextVolley = 5; if (to === 'strafe') { this.after(1, () => this.say('strafe', LINES.strafe)); c.announce(SHIP, 'Silence her guns and her launch bays', 4); } }
    if (F.kind === 'open') { S.shieldOn = 0; this.put('breach', false); }
    if (F.kind === 'end') this.done();
  }
  camera(pos: V3, quat: THREE.Quaternion): number | null {
    const F = this.film; if (!F) return null; const S = this.ship, L = (p: V3, at: V3, up = UP) => { S.toWorld(p, pos); S.toWorld(at, d); lookQuat(d.sub(pos), S.dirWorld(up, e), quat); };
    if (F.kind === 'wake') { const t = smoothstep(0, 8.4, F.t); L(a.set(620 + 420 * t, 40 + 330 * t, -5350 + 1300 * t), b.set(150 - 60 * t, 120, -2600 + 2600 * t)); return 50; }
    if (F.kind === 'open') { const t = smoothstep(0, 4.6, F.t); L(a.set(1500 - 620 * t, 120 - 120 * t, -1700 + 330 * t), b.set(BREACH.x, BREACH.y, BREACH.z)); return 48; }
    // First beside the muzzle as they come out of it, then out and away until all of her fits.
    const t = F.t, near = 1 - smoothstep(1.5, 5, t); this.ship.toLocal(this.c.here, b); if (near > 0.98) { L(a.set(760, 330, -5700), b.set(b.x * 0.5, BORE.y, Math.max(b.z, -6000) + 420)); return 58; }
    const w = smoothstep(1.3, 6, t), z = t * 60; L(a.set(760 + 3100 * w + z, 330 + 900 * w, -5700 + 2300 * w), b.set(0, -40 * w, THREE.MathUtils.lerp(-5580, -260, w))); return 58 + 4 * w;
  }
  steer(dt: number, _i: FlightInput, f: Flight): boolean {
    const F = this.film; if (!F) return false; if (F.kind !== 'end') { f.vel.multiplyScalar(Math.exp(-dt * 1.5)); f.pos.addScaledVector(f.vel, dt); return true; }
    f.vel.lerp(this.endDir, damp(1.2, dt)); f.pos.addScaledVector(f.vel, dt); lookQuat(f.vel, this.ship.dirWorld(UP, a), q0); f.quat.slerp(q0, damp(2, dt)); return true;
  }

  // ------------------------------------------------------------ one: along the hull

  private aimAt(from: V3, speed: number, out: V3) { const t = from.distanceTo(this.l) / speed; return out.copy(this.l).addScaledVector(this.lv, t).sub(from).normalize(); }
  private shoot(by: string, from: V3, dir: V3, damage: number, speed: number, range: number, kind: 'cannon' | 'pulse' = 'cannon') { const S = this.ship; this.c.ord.fire({ by, side: SIDE, kind, css: '#6dffab', pos: S.toWorld(from, a), vel: O, dir: S.dirWorld(dir, b), damage: damage * this.edge, range, speed }); }
  private fight(dt: number) {
    const c = this.c, S = this.ship, l = this.l, [g] = girth(clamp(l.z, BOW, 4500)), off = S.gap(l), along = Math.abs(l.z) < 5200, on = c.flying && !this.film;
    // Her big guns: slow, and they have to turn to look at you.
    this.guns.forEach((o, i) => {
      if (o.hull <= 0) return; const t = TURRETS[i]!, G = S.guns[i]!; S.muzzle(i, a, 1); d.set(t.x, t.y, t.z); this.aimAt(d, 1000, G.want); if (t.ghost && S.shown(t.z) < 0.2) return;
      if ((this.gunT[i]! -= dt) > 0 || !on) return; const R = d.distanceTo(l); if (R > 4600 || G.want.dot(e.set(...t.n)) < -0.12 || !S.trained(i)) { this.gunT[i] = 0.3; return; } this.gunT[i] = 2.7 + Math.random() * 1.6;
      for (const n of [0, 1, 2]) this.after(n * 0.14, () => { if (o.hull <= 0) return; const m = S.muzzle(i, V(), n), w = this.aimAt(m, 1000, V()); w.x += (Math.random() - 0.5) * 0.022; w.y += (Math.random() - 0.5) * 0.022; this.shoot(o.id, m, w, 8, 1000, 5600); });
    });
    this.bays.forEach((o, i) => { if (o.hull <= 0 || (this.bayT[i]! -= dt) > 0 || !on || this.boys.up >= (i ? 5 : 4)) return; this.bayT[i] = 6.5; const q = BAYS[i]!; if (o.pos.distanceTo(c.here) > 7500) return; for (const n of [0, 1]) this.after(n * 0.5, () => { if (o.hull > 0 && this.stage === 'strafe') this.boys.launch(this.world(q.x + q.s * 40, q.y, q.z + (n - 0.5) * 80), S.dirWorld(V(q.s, 0.15, -0.2).normalize(), V())); }); });
    if (!on) return;
    // The broadside: a second and a half of thin red lines, and then the whole side of her at once.
    if ((this.nextVolley -= dt) < 0 && along && Math.abs(l.x) > 250 * g && off < 3300) {
      this.nextVolley = 8.5; const s = Math.sign(l.x), T = 1.75, goal = V().copy(this.l).addScaledVector(this.lv, T), n = 6; for (let i = 0; i < n; i++) { const z = clamp(goal.z + (i - (n - 1) / 2) * 230 + (Math.random() - 0.5) * 60, -3900, 4100), [k, y0] = girth(z), from = V(s * (430 * k + 22), 5 * k + y0, z), to = V(goal.x, goal.y + (i === 2 ? 0 : (Math.random() - 0.5) * 420), goal.z + (i === 2 ? 0 : (i - 2) * 125)); d.copy(to).sub(from).normalize(); if (d.x * s < 0.12) continue; this.volleys.push({ from, to: from.clone().addScaledVector(d, 6500), t: -T, hit: false }); }
      if (this.volleys.length) { this.voice.charge(T); this.hint('volley', 'Red lines are where her broadside will go', 'Get off the line before it fires'); }
    }
    // Flak, everywhere but close to her: she will not fire on herself.
    const high = along && off > 1000 && off < 3800; if (high) { this.flakT -= dt; while (this.flakT < 0) { this.flakT += 0.085; const p = V().randomDirection().multiplyScalar(120 + Math.random() * 520).add(e.copy(l).addScaledVector(this.lv, 0.35 + Math.random() * 0.8)); S.toWorld(p, p); c.ord.lamp(p, O, '#ffd9a0', 62, 9); c.ord.puff(p, O, V().randomDirection().multiplyScalar(6), 1.1, 9, 36, 1.5, 0.85); if (Math.random() < 0.4) this.voice.flak(0.5 + Math.random() * 0.5); } this.flakHurt += dt; if (this.flakHurt > 1.8) { this.flakHurt = 0.9; c.hurt(3 * this.edge, S.toWorld(a.copy(l).add(b.randomDirection().multiplyScalar(60)), a)); c.shake(0.3); this.hint('flak', 'Flak', 'Get down close to the hull, where it cannot follow'); } } else this.flakHurt = Math.max(0, this.flakHurt - dt);
  }
  /** Whatever is in the air that is not a bullet: warnings, broadsides, lightning. */
  private shots(dt: number) {
    const S = this.ship, c = this.c, near = (from: V3, to: V3) => { a.copy(to).sub(from); const t = clamp(b.copy(this.l).sub(from).dot(a) / a.lengthSq(), 0, 1); return b.addScaledVector(a, -t).length(); };
    let fired = false; for (let i = this.volleys.length - 1; i >= 0; i--) { const v = this.volleys[i]; if (!v) break; const was = v.t; v.t += dt; if (v.t < 0) { const k = 1 + v.t / 1.75; S.rays.add(v.from, v.to, 1.1 + 2.4 * k, 1.1 + 2.4 * k, [1, 0.16, 0.06], 0.5 + 1.6 * k * k, 2); continue; } if (was < 0) { fired = true; this.boom(v.from.clone(), 120, 1, 1.7, V(Math.sign(v.from.x) * 90, 0, 0)); } S.rays.add(v.from, v.to, 26 * (1 - v.t / 0.5), 26 * (1 - v.t / 0.5), GLOW, 5, 1); if (!v.hit && v.t < 0.28 && near(v.from, v.to) < 36 + c.me.radius * 0.6) { v.hit = true; c.hurt(24 * this.edge, S.toWorld(v.from, a)); c.shake(0.9); } if (v.t > 0.5) this.volleys.splice(i, 1); } if (fired) { this.voice.broadside(); c.shake(0.45); }
    for (let i = this.bolts.length - 1; i >= 0; i--) { const v = this.bolts[i]; if (!v) break; const was = v.t, from = d.set(HEART.x, HEART.y, HEART.z); v.t += dt; if (v.t < 0) { const k = 1 + v.t / 1.15; S.rays.add(from, v.to, 1 + k, 1 + k, [1, 0.16, 0.06], 0.4 + 1.4 * k, 2); continue; } if (was < 0) { this.voice.zap(); c.shake(0.35); } const w = 1 - v.t / 0.4; e.copy(from); for (let n = 1; n <= 7; n++) { const p = V().copy(from).lerp(v.to, n / 7); if (n < 7) p.add(b.randomDirection().multiplyScalar(17)); S.rays.add(e, p, 6 * w, 6 * w, GLOW, 5 * w, 1); e.copy(p); } if (!v.hit && v.t < 0.25 && near(d.set(HEART.x, HEART.y, HEART.z), v.to) < 18 + c.me.radius * 0.5) { v.hit = true; c.shake(0.5); c.hurt(12 * this.edge, S.toWorld(d.set(HEART.x, HEART.y, HEART.z), a)); } if (v.t > 0.4) this.bolts.splice(i, 1); }
  }

  // ------------------------------------------------------------ two: the trench

  private run(dt: number) {
    const S = this.ship, l = this.l, c = this.c, inIt = this.where(l) === 'trench'; for (const [i, o] of this.pylons.entries()) if (o.hull > 0) { const p = PYLONS[i]!; a.set(p.x, TRENCH.floor + 76, p.z); b.set(p.x * 2.6, 900, p.z - 200); S.rays.add(a, b, 5, 22, GLOW, 0.55 + 0.15 * Math.sin(this.now * 7 + i), 1); }
    if (!c.flying || this.film) return;
    // Small guns on the bridges and along the walls, always somewhere ahead.
    if (inIt && (this.stormT -= dt) < 0) { this.stormT = 0.34; const z = l.z + (this.lv.z > 0 ? 1 : -1) * (700 + Math.random() * 500); if (z > TRENCH.z0 + 60 && z < TRENCH.z1 - 60) { const m = V(Math.random() < 0.5 ? -76 : 76, TRENCH.floor + 40 + Math.random() * 70, z), w = this.aimAt(m, 900, V()); w.x += (Math.random() - 0.5) * 0.045; w.y += (Math.random() - 0.5) * 0.045; this.shoot('wild:ghost-wall', m, w, 7, 900, 2600, 'pulse'); } }
    if (!inIt && Math.abs(l.z) < 5000) { const off = S.gap(l); if (off > 700 && off < 3500) { this.flakT -= dt; while (this.flakT < 0) { this.flakT += 0.14; const p = V().randomDirection().multiplyScalar(180 + Math.random() * 520).add(l).addScaledVector(this.lv, 0.6); S.toWorld(p, p); c.ord.lamp(p, O, '#ffd9a0', 56, 8); c.ord.puff(p, O, V(), 1.1, 9, 34, 1.4, 0.8); if (Math.random() < 0.3) this.voice.flak(0.5); } } }
  }

  // ------------------------------------------------------------ three: inside

  private enter(dt: number) {
    const S = this.ship, l = this.l, w = this.where(l), c = this.c; if (w === 'way' && S.inside > 0.5) this.say('inside', LINES.inside); if (w === 'way' && l.z > 560) this.say('doors', LINES.doors);
    for (let i = 0; i < 4; i++) { const o = ajar(i, c.time); if (w === 'way' && this.doorWas[i]! > 0.5 && o <= 0.5) this.voice.bulkhead(clamp(1.2 - Math.abs(l.z - (850 + i * 230)) / 700, 0, 1)); this.doorWas[i] = o; }
    if (w === 'way' && Math.random() < dt * 0.5) this.c.audio.groan(0.4 + Math.random() * 0.5);
    if (w === 'hall' || w === 'heart') { S.crew = Math.min(1.8, S.crew + dt * 0.42); this.say('hall', LINES.hall); if (l.z > 2350) this.say('hall2', LINES.hall2); } if (w === 'heart') { this.stage = 'heart'; this.t = 0; this.stormT = 4; this.mark('heart'); this.choose(); this.say('heart', LINES.heart); c.announce('The heart of the ship', c.has('order') ? 'Fly up to it, and give him his order' : 'Break the four clamps, then the heart', 4); }
  }
  private storm(dt: number) {
    const S = this.ship, c = this.c, w = this.where(this.l); S.crew = Math.min(1.8, S.crew + dt); if ((this.beatT -= dt) < 0) { this.beatT = 2.4 / (0.6 + S.heat); this.voice.beat(w === 'heart' ? 0.8 : 0.4); } if (!c.flying || this.film || w !== 'heart') return;
    // It reaches for you. One place at first; more, the fewer clamps there are.
    if ((this.stormT -= dt) < 0) { const loose = this.clamps.filter((o) => o.hull <= 0).length; this.stormT = 4.4 - loose * 0.4; for (let i = 0; i < 1 + Math.ceil(loose / 2); i++) { const to = V().copy(this.l).addScaledVector(this.lv, 1.1).add(i ? V().randomDirection().multiplyScalar(120) : b.set(0, 0, 0)).sub(d.set(HEART.x, HEART.y, HEART.z)).setLength(HEART.room - 6).add(d); this.bolts.push({ to, t: -1.15, hit: false }); } this.voice.charge(1.1); this.hint('bolt', 'The heart throws lightning along the red lines', 'Keep moving'); }
  }
  private relieve() {
    const c = this.c; this.voice.say(RELIEF.open); c.talk.open({ name: 'Admiral Everard Quill', title: `Flagship ${SHIP}`, css: CSS, radio: true, line: RELIEF.open, options: [{ label: RELIEF.say, pick: () => { this.voice.say(RELIEF.back); c.talk.open({ name: 'Admiral Everard Quill', title: 'Relieved of command', css: CSS, radio: true, line: RELIEF.back, options: [{ label: 'Go home, Admiral.', pick: () => { c.talk.close(); if (!this.dream) c.done('relieved'); c.shout(WHO, RELIEF.go); this.voice.say(RELIEF.go); this.burst(true); } }] }); } }, { label: RELIEF.not, pick: () => c.talk.close() }] });
  }

  // ------------------------------------------------------------ four: out

  private flee(dt: number) {
    const S = this.ship, l = this.l, c = this.c, w = this.where(l); this.fleeT += dt; S.blockOpen = smoothstep(0.4, 1.9, this.fleeT); if (l.z < -2900) S.capOpen = Math.min(1, S.capOpen + dt * 0.9); if (!this.chase && w !== 'out' && (l.z < 3000 || this.fleeT > 14)) { this.chase = true; this.fireZ = Math.max(3560, l.z + 900); }
    if (this.chase) { { const g = this.fireZ - l.z, v = g > 440 ? 400 : g > 220 ? 336 : 296; this.fireZ = Math.min(this.fireZ - dt * v * (this.kind ? 0.86 : 1), l.z + (this.kind ? 1500 : 1150)); } S.fireK = 1; S.fire.set(0, BORE.y, this.fireZ); if (w !== 'out') S.life = 0.72 + 0.28 * Math.sin(this.now * 23) * Math.sin(this.now * 7); } else { S.fire.set(0, 0, 3600); S.fireK = this.fleeT * 0.05; }
    const near = clamp(1 - (this.fireZ - l.z) / 900, 0, 1);
    if (this.chase && (this.popT -= dt) < 0) {
      this.popT = 0.055; const r = Math.sqrt(Math.random()) * 80, t = Math.random() * TAU, room = this.fireZ > 3050 ? 2.6 : 1; S.fires.add(V(Math.cos(t) * r * room, BORE.y + Math.sin(t) * r * room, this.fireZ + 40), V(0, 0, -240), 120, 1.1, 1.9);
      if (Math.random() < 0.42) { const z = l.z - 130 - Math.random() * 620, s = Math.random() * TAU; if (z > BOW) { this.boom(V(Math.cos(s) * 90, BORE.y + Math.sin(s) * 90, z), 46, 0.9, 1.7, V(-Math.cos(s) * 36, -Math.sin(s) * 36, 0)); c.ord.hullHit(this.world(Math.cos(s) * 88, BORE.y + Math.sin(s) * 88, z, d), O, 5); if (Math.random() < 0.4) c.audio.boom(18, 0.45); } }
    }
    if ((this.roarT -= dt) < 0) { this.roarT = 0.42; this.voice.roar(this.chase ? 0.3 + 0.7 * near : 0.2); } c.shake(dt * (0.7 + 1.9 * near)); if (this.chase && this.fireZ < l.z + 45 && !this.film) { this.endHit += dt; if (this.endHit > 0.3) { this.endHit = 0; c.hurt(9 * this.edge, S.toWorld(a.set(l.x, l.y, l.z + 30), a)); c.shake(0.6); } }
    if (this.chase) { if (l.z < 2300) this.say('flee0', this.kind ? RELIEF.go : LINES.flee[0]!); if (l.z < 200) this.say('flee1', LINES.flee[1]!); if (l.z < -2400) this.say('flee2', LINES.flee[2]!); }
    if (l.z < BOW - 110) { this.stage = 'end'; this.t = 0; this.counting = false; S.capOpen = 1; this.film = { kind: 'end', t: 0, len: 15.5 }; S.dirWorld(a.set(-0.16, 0.07, -1).normalize(), this.endDir).multiplyScalar(560); this.next = 0; c.flight.boost = 0; }
  }
  private finale(dt: number) {
    const S = this.ship, F = this.film, c = this.c; if (!F) return; const t = F.t, was = t - dt, at = (s: number) => was < s && t >= s;
    // A tongue of fire after them out of the gun, and then the whole length of her.
    if (t < 3.4 && (this.popT -= dt) < 0) { this.popT = 0.04; const r = Math.random() * 50, w = Math.random() * TAU, q = Math.random(); S.fires.add(V(Math.cos(w) * r, BORE.y + Math.sin(w) * r, BOW - 30 - q * 420 * Math.min(1, t)), V(Math.cos(w) * 26, Math.sin(w) * 26, -520 + Math.random() * 260), 100 + 90 * q, 1.2, 1.7); }
    if (t > 2.6 && t < 12 && (this.popT -= dt) < 0) { this.popT = 0.16; const z = t < 6 ? 4300 - ((t - 2.6) / 3.4) * 4400 + (Math.random() - 0.5) * 900 : BREAK + (Math.random() - 0.5) * 5200 * Math.random(), s = Math.random() < 0.6 ? 1 : -1, [k] = girth(clamp(z, BOW, 4400)); this.boom(V(s * 330 * k, (Math.random() - 0.35) * 520 * k, clamp(z, BOW, 4400)), 180 + 330 * Math.random(), 2.6 + Math.random(), 1.6, V(s * 50, 20, 0)); if (Math.random() < 0.5) c.audio.boom(60, 0.5); }
    if (at(0.05)) { this.voice.crash(1.2); c.shake(1); } if (at(4.4)) { this.voice.back(); c.shake(0.6); } if (at(6.2)) { this.boom(V(0, -60, BREAK), 1500, 5.5, 2); this.boom(V(120, 120, BREAK + 300), 900, 5, 1.8); this.boom(V(-60, -180, BREAK - 340), 1000, 5, 1.8); S.fires.add(V(0, 0, BREAK), null, 11000, 6.5, 1.5, true); this.voice.crash(1.4); c.shake(1.2); }
    S.moving.broken = smoothstep(4.2, 15.5, t) ** 0.8; S.life = t < 4 ? 0.8 + 0.2 * Math.sin(t * 40) : Math.max(0, 1 - (t - 4) / 5.5); S.sweepK = Math.max(0, S.sweepK - dt * 0.4); if (t < 6.2) S.fireK = Math.max(0, 1 - t / 4); else { S.fire.set(0, 40, BREAK); S.fireK = 7 * Math.exp(-(t - 6.2) / 2.6); } if (t > 6) { S.heartGone = true; S.heat = 0; }
    if (at(8.2)) { const kind = this.kind; this.c.shout(WHO, kind ? LINES.lastKind : LINES.last); this.voice.say(kind ? LINES.lastKind : LINES.last, 0.9); } if (this.kind) { if (at(10)) this.voice.home(); if (t > 9.5) S.answer = Math.min(1, S.answer + dt * 0.24); }
  }
  private done() {
    const c = this.c, S = this.ship, p = V(), q = new THREE.Quaternion(); this.film = { kind: 'end', t: 15.5, len: 99 }; this.camera(p, q); this.reset('over'); S.dead = true;
    // Left where the picture was taken from, with her in front of them.
    c.put(p, this.world(0, 0, BREAK), 170); const best = c.best('fight'), t = Math.round(this.clock); if (best === null || t < best) { c.setBest('fight', t); if (best !== null) c.say('Your best time yet', clockOf(t)); }
    if (this.dream) { this.dream = false; c.say('The dream is over', `You took ${clockOf(t)}`); return; }
    c.pay(this.kind ? 14000 : 9000, this.kind ? 'Salvage, and a fleet’s back pay' : 'Salvage'); c.finish(); this.after(9, () => c.say('She is a wreck for good now', this.kind ? 'The bell on her bridge is still hanging' : 'There is still one lamp lit, on her bridge'));
  }

  // ------------------------------------------------------------ after

  private bellAt(out: V3) { return this.ship.settle(out.set(BELL.x, BELL.y - 26, BELL.z), out); }
  private wreck(dt: number) {
    const S = this.ship, c = this.c; S.fire.set(0, 20, BREAK); S.fireK = 0.7 + 0.12 * Math.sin(this.now * 5.3) * Math.sin(this.now * 2.1); S.signals.push({ p: S.settle(V(BELL.x + 36, BELL.y - 50, BELL.z - 30), V()), k: 0.5 + 0.2 * Math.sin(this.now * 1.3) });
    if (this.bellT >= 0) { this.bellT += dt; S.answer = this.bellT < 14 ? Math.min(1, this.bellT / 5) : Math.max(0, 1 - (this.bellT - 14) / 5); if (S.answer <= 0) this.bellT = -1; } else S.answer = c.has('relieved') ? 0.0 : 0;
    // The barrel is open at both ends now, and dead straight.
    const h = this.fore(this.l, V()), r = Math.hypot(h.x, h.y - BORE.y); if (this.raceWas > BREAK - 40 && h.z <= BREAK - 40 && r < 110) { this.race = 0; this.voice.bell(0.6); c.say('Through the great gun', this.bestRun()); } else if (this.race >= 0) { this.race += dt; if (h.z < BOW - 30) { const t = this.race, best = c.best('barrel'), new_ = best === null || t < best; if (r < 260) { if (new_) c.setBest('barrel', t); c.announce(`${t.toFixed(2)} seconds`, new_ ? 'A new best time' : this.bestRun(), 4); this.voice.bell(); if (new_ && best === null) c.pay(1500, 'First through the great gun'); } this.race = -1; } else if (r > 200 || this.race > 60) this.race = -1; } this.raceWas = h.z;
  }
  private bestRun() { const t = this.c.best('barrel'); return t === null ? 'Out at the bow, as fast as you can' : `Your best time is ${t.toFixed(2)} seconds`; }
  private ring() { this.bellT = 0; this.ship.toll = 1; this.voice.bell(); this.c.shake(0.35); this.after(1.6, () => this.voice.bell(0.8)); if (this.c.has('relieved')) this.after(3.5, () => this.voice.home()); else this.after(3, () => this.say('bell', LINES.bell, true)); }
  private bell() {
    const c = this.c; if (!c.has('bell')) { c.done('bell'); this.ring(); this.after(4.5, () => { this.log(0); c.pay(4000, 'The bell money, left in an envelope'); }); return; }
    const close = () => c.talk.close(); c.talk.open({ name: 'The ship’s bell', title: SHIP, css: CSS, line: 'It is as tall as a house, and somebody has kept it polished.', options: [
      ...(c.has('order') && !c.has('relieved') ? [{ label: 'Read out the order from the Linnet', pick: () => { close(); c.done('relieved'); this.ring(); this.after(4, () => this.say('late', LINES.late, true)); c.pay(5000, 'A fleet’s back pay'); } }] : []),
      { label: 'Ring it', note: 'The other wrecks answer.', pick: () => { close(); this.ring(); } }, { label: 'Ring for battle stations', note: 'Fight the whole battle again, as she remembers it.', pick: () => { close(); this.again(); } }, { label: 'Read the log again', pick: () => this.log(0) }, { label: 'Leave it be', pick: close }] });
  }
  /** The ship’s log, a page at a time. */
  private log(i: number) {
    const t = this.c.talk, [title, line] = LOG[i]!, more = i < LOG.length - 1; if (!this.c.flying && !t.isOpen) { this.after(1, () => this.log(i)); return; }
    t.open({ name: title, title: `Ship’s log, ${SHIP}`, css: CSS, line, options: [...(more ? [{ label: 'Turn the page', pick: () => this.log(i + 1) }] : []), { label: 'Close the log', pick: () => t.close() }] }); this.voice.say(line, 0.7);
  }
  private again() { this.voice.drums(); this.dream = true; this.kind = false; this.reset('quiet'); this.told.clear(); const p = V(2600, 1300, -11000); this.c.put(this.ship.toWorld(p, p), this.world(0, 100, -2000), 200, true); }

  // ------------------------------------------------------------ what to say about it

  act() {
    if (this.film) return null; if (this.nearLamp()) return { label: 'Read the lamp', do: () => this.hear() };
    if (this.stage === 'heart' && this.c.has('order') && this.where(this.l) === 'heart') return { label: 'Give him the order', do: () => this.relieve() };
    if (this.stage === 'over' && this.bellAt(d).distanceTo(this.l) < 420) return { label: this.c.has('bell') ? 'The ship’s bell' : 'Ring the bell', do: () => this.bell() }; return null;
  }
  prompts(): [string, string][] { return this.film && this.film.kind !== 'end' ? [['Space', 'Skip']] : []; }
  goal() {
    const left = (l: Foe[]) => l.filter((o) => o.hull > 0).length, c = this.c;
    switch (this.stage) {
      case 'quiet': return { title: 'The dead fleets', step: 'Fly in among the wrecks. Something large in the middle still has power' };
      case 'hail': return { title: SHIP, step: 'Answer the hail' };
      case 'strafe': { const g = left(this.guns), y = left(this.bays), only = g > 0 && this.guns.every((o, i) => o.hull <= 0 || TURRETS[i]!.ghost); return { title: SHIP, step: only ? `Destroy the ghost guns: ${g} left. They are only there when the green light has just passed` : `Destroy her guns${g ? `: ${g} left` : ': done'}, and her launch bays${y ? `: ${y} left` : ': done'}. Stay close to the hull` }; }
      case 'trench': return { title: 'The trench', step: `Fly along the trench in her spine and destroy the pylons: ${left(this.pylons)} left` };
      case 'breach': { const w = this.where(this.l); return { title: 'Inside', step: w === 'out' || w === 'trench' ? 'Fly in through the hole in her starboard side' : w === 'hall' ? 'Go on through the hall to the heart' : this.l.z > 650 ? 'Get past the moving bulkheads' : 'Follow the lamps through the fallen decks' }; }
      case 'heart': return this.where(this.l) !== 'heart' ? { title: 'The heart', step: 'Go on through the hall to the heart' } : { title: 'The heart', step: c.has('order') ? 'Press L to give him the order, or put the heart out' : left(this.clamps) ? `Break the clamps round the heart: ${left(this.clamps)} left` : 'Shoot the heart' };
      case 'flee': { const m = Math.max(0, Math.round((this.fireZ - this.l.z) / 10) * 10); return { title: 'Get out', step: this.chase ? `Fly out through the great gun to the bow. The fire is ${m} m behind you` : 'Fly into the great gun, forward of the heart, and out at the bow' }; }
      case 'over': return { title: 'The wreck of the Long Patience', step: this.race >= 0 ? `Out at the bow: ${this.race.toFixed(1)} s` : c.has('bell') ? 'Fly the great gun from the break to the bow against the clock, or ring the bell' : 'One lamp is still lit, on her bridge' };
      default: return null;
    }
  }
  private marks: { key: string; pos: V3; label: string; sub?: string; css?: string; edge?: boolean }[] = [];
  sights() {
    const M = this.marks, S = this.ship, c = this.c; M.length = 0; if (this.film || !c.within) return M; const at = (key: string, p: V3, label: string, sub?: string, edge = false, css: string = CSS) => M.push({ key: `wild:ghost-${key}`, pos: S.toWorld(p, p), label, sub, css, edge }); const n = this.read, s = this.stage;
    if (n < 3 && S.inside < 0.4 && s !== 'end' && s !== 'flee') at('lamp', V().copy(S.yard.lanterns[n]!.p), 'Signal lamp', 'Fly up to it and read it', false, '#e8fff2');
    if (s === 'quiet') at('ship', V(0, 0, 0), 'Something with power', undefined, true);
    // The game draws a box round each of them already: just the nearest gets a word, so that there is always a way to turn.
    if (s === 'strafe') { let o: Foe | null = null, bd = 1e9; for (const l of [this.guns, this.bays]) for (const [i, g] of l.entries()) { const d = g.hull > 0 ? g.pos.distanceTo(c.here) + (l === this.guns && TURRETS[i]!.ghost ? 2500 : 0) : 1e9; if (d < bd) { bd = d; o = g; } } if (o && o !== c.combat.foe) M.push({ key: `${o.id}-at`, pos: o.pos, label: o.name, css: '#ffb08a', edge: true }); }
    if (s === 'trench') { if (this.where(this.l) !== 'trench') { const e = this.l.z > 200 ? 1 : -1; at('in', V(0, 300, e > 0 ? TRENCH.z1 - 150 : TRENCH.z0 + 60), 'Into the trench', undefined, true); } else { let best = -1, bd = 1e9; const way = this.lv.z >= 0 ? 1 : -1; this.pylons.forEach((o, i) => { const q = (PYLONS[i]!.z - this.l.z) * way; if (o.hull > 0 && q > -40 && q < bd) { bd = q; best = i; } }); if (best >= 0) M.push({ key: 'wild:ghost-next', pos: this.pylons[best]!.pos, label: 'Pylon', css: '#ffb08a' }); else at('round', V(0, 520, this.lv.z > 0 ? TRENCH.z1 : TRENCH.z0), 'Pull up, and come round again', undefined, true); } }
    if (s === 'breach' || s === 'heart') { const w = this.where(this.l); if (w === 'out' || w === 'trench') at('hole', V(BREACH.x + 20, BREACH.y, BREACH.z), 'The way in', undefined, true); else if (w === 'way') { const k = WAY.findIndex((q, i) => i > 0 && q[2] > this.l.z + 60), q = WAY[k < 0 ? WAY.length - 1 : k]!; at('on', V(q[0], q[1], q[2]), 'This way'); } else if (w === 'hall') at('on', V(0, -185, 2930), 'The heart'); }
    if (s === 'flee') at('bow', this.l.z > 3090 ? V(0, BORE.y, 3000) : V(0, BORE.y, BOW), this.l.z > 3090 ? 'Into the gun' : 'The bow', undefined, true);
    if (s === 'over') { at('bell', this.bellAt(V()), 'A lamp on the bridge', c.has('bell') ? 'The ship’s bell' : undefined); if (c.has('bell') && this.race < 0) at('gun', S.settle(V(0, BORE.y, BREAK - 20), V()), 'The great gun', this.bestRun()); if (this.race >= 0) at('muzzle', S.settle(V(0, BORE.y, BOW), V()), 'The bow'); }
    return M;
  }
  dispose() { if (this.stage === 'hail') this.c.talk.close(); this.queue.length = 0; this.film = null; this.ship.dispose(); this.boys.dispose(); this.voice.dispose(); }
}
const clockOf = (t: number) => `${Math.floor(t / 60)} min ${String(Math.round(t % 60)).padStart(2, '0')} s`;
const make: WonderMaker = (c) => new Patience(c);
export default make;
