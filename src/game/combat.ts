import * as THREE from 'three';
import { clamp } from '../core/math';
import type { PlayerCraft } from '../render/craft';
import { Ordnance, type Body, type Inbound } from '../render/ordnance';
import type { Traffic } from '../render/traffic';
import { leadPoint } from '../render/traffic-war';
import type { World } from '../render/world';
import { WEAPONS, type ShotKind, type Weapon } from '../universe/arms';
import { FACTIONS } from '../universe/civ';
import type { Audio } from './audio';
import type { Dealings } from './dealings';
import type { Flight } from './flight';
import { LOCK, Lock, Picker, between } from './locking';

/** Anything that can be shot at and shown on the display. */
export interface Foe extends Body { name: string; kind: string; hull: number; hullMax: number; shield: number; shieldMax: number; hostile: boolean; title?: string; wanted?: number; adrift?: boolean; skill?: number; cls?: string }
/** Something said under the sights for a moment. */
export interface Note { text: string; sub: string; tone: 'good' | 'bad' | 'plain'; t: number; /** Seconds it stays. */ stay: number }

const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V(), nose = V();
const MISSILE = { damage: 140, range: LOCK.range, speed: 680, turn: 3.8 };
/** Seconds of holding the button before it starts to paint, between marks, and most marks. */
const PAINT = { after: 0.32, every: 0.26, most: 6, cone: 0.55 };
/** Seconds to print one missile out of scrap, and the share of the rack it will bother to fill. */
export const PRINT = { every: 24, share: 0.5 };
/** Flares aboard, and seconds to make another. */
const FLARES = { most: 4, every: 11, gap: 0.6 };
const TURRET = { damage: 6, rate: 1.6, range: 2300, speed: 1300 };
/** Quiet seconds before the shield starts back, and how much of it returns each second. */
const REST = 4, REGAIN = 0.1;
/** Degrees off the nose within which the guns do the rest. */
const HELP = 7.5, HELP_CALM = 2.2;
const SHOT_CSS: Record<ShotKind, string> = { pulse: '#8fe3ff', cannon: '#ffe2a6', beam: '#9dffcb', flak: '#ffd08a', missile: '#ffb27a', lance: '#a9d8ff', gatling: '#ffd36b', mortar: '#6dff8f', arc: '#b79bff', swarm: '#ffc08a', nova: '#9fe4ff', well: '#a274ff', mine: '#ff6d5a' };

/** How much of a shot the pilot feels in the seat. */
const KICK: Partial<Record<ShotKind, number>> = { cannon: 0.1, gatling: 0.09, mortar: 0.24, swarm: 0.3, mine: 0.14, well: 0.4, nova: 0.9 };

/** The player's end of a fight: guns, shield, hull, and what happens when they run out. */
export class Combat {
  readonly ord: Ordnance;
  shield = 100;
  energy = 100;
  /** Whoever the sights are on. */
  foe: Foe | null = null;
  /** The player chose it, rather than the sights, so it stays until it dies or they pick another. */
  held = false;
  readonly lock = new Lock();
  private picker = new Picker();
  /** The round is on its way to where they will be: the lead mark is under the guns. */
  onIt = false;
  /** Within reach of the guns. */
  inReach = false;
  /** The last thing worth saying, for under the sights. */
  note: Note | null = null;
  /** A hit of the player's, fading: how much, whether a shield took it, and whether it was the last one. */
  hitK = 0; hitShield = false; hitLast = false;
  /** Where the last few blows came from, system axes, fading. */
  readonly blows: { dir: THREE.Vector3; t: number; shield: boolean }[] = [];
  /** Missiles on their way here, nearest first. */
  inbound: Inbound[] = [];
  /** Ships marked for the salvo being held, in order; the same one may be there twice. */
  painted: Foe[] = [];
  private ripple: Foe[] = [];
  private rippleT = 0;
  private pressed = -1;
  private paintT = 0;
  flares = FLARES.most;
  private flareT = 0;
  private flareGap = 0;
  /** Progress on the next missile, 0 to 1. */
  print = 0;
  private beep = 0;
  private tick = 0;
  private clock = 0;
  /** Ship last shot at on purpose, and when. */
  private meant = { id: '', at: -99 };
  /** The lock was made on somebody who has done nothing. */
  onLock: (foe: Foe) => void = () => {};
  orbs: readonly { pos: THREE.Vector3; radius: number }[] = [];
  /** Seconds since the last hit, and since the last shot. */
  quiet = 99;
  idle = 99;
  /** Flashes for the display, fading. */
  hurt = 0;
  ping = 0;
  shake = 0;
  /** Where the camera is. */
  readonly ear = V();
  private next = 0;
  private foes: readonly Foe[] = [];
  private gun = 0;
  private turretAt: number[] = [];
  private reload = 0;
  private warned = false;
  /** Barrels up to speed, and a charge held back: 0 to 1. */
  spin = 0; charge = 0;
  /** Where to point, when there is somebody to point at. */
  readonly lead = V();
  leads = false;
  /** Range to the nearest enemy, or Infinity. */
  threat = Infinity;
  onDeath: () => void = () => {};

  constructor(world: World, private deals: Dealings, private audio: Audio) {
    this.ord = new Ordnance(world);
    this.ord.onFire = (s) => { if (s.by !== 'player') this.audio.shot(s.kind, this.near(s.pos), false); };
    this.ord.onBoom = (p, size) => {
      const k = this.near(p);
      this.audio.boom(size, k);
      this.shake = Math.max(this.shake, clamp((size / 60) * k * k, 0, 1));
    };
    this.ord.onSpoil = (shot, how, _at, by) => {
      const mine = shot.by === 'player', atMe = by === 'player';
      if (mine && how === 'flare') this.say('Missile missed: it hit their flares', 'Fire from closer.', 'bad');
      else if (mine) this.say('They shot down your missile', '', 'bad');
      else if (atMe && how === 'flare') { this.say('Missile dodged', '', 'good'); this.audio.confirm(); }
      else if (atMe) { this.say('Incoming missile shot down', '', 'good'); this.audio.strike(true); }
    };
  }
  /** 1 at the ear to 0 far off. Space is quiet, but the speakers help. */
  near(p: THREE.Vector3) { return 1 / (1 + p.distanceTo(this.ear) / 900); }

  get hull() { return this.deals.fitout.hull * this.deals.stats.hull; }

  say(text: string, sub = '', tone: Note['tone'] = 'plain', stay = 1.9) { this.note = { text, sub, tone, t: 0, stay }; }
  /** One of the player's own shots went home. */
  landed(foe: Foe, damage: number, shield: boolean, last: boolean) {
    this.hitK = Math.min(1, Math.max(this.hitK * 0.7, 0.45 + damage / 60)); this.hitShield = shield; this.hitLast = last;
    this.meant = { id: foe.id, at: this.clock };
    if (last) this.audio.felled(); else this.audio.ping(shield, clamp(damage / 60, 0.1, 1));
  }
  get flareMost() { return FLARES.most + this.deals.fitout.fits.rack; }
  /** Shooting, being shot at, or about to. */
  get busy() { return this.idle < 5 || this.quiet < 12 || this.pressed >= 0 || this.ripple.length > 0 || this.inbound.length > 0; }
  get missileMost() { return this.deals.stats.missiles; }
  /** Seconds until the next missile is ready to go, 0 when it is. */
  get reloading() { return Math.max(0, this.reload); }

  /** Full shield and batteries, fresh from a port or a new system. */
  rest() {
    const s = this.deals.stats;
    this.shield = s.shield;
    this.energy = s.energy;
    this.flares = this.flareMost;
    this.quiet = 99;
  }
  /** A new sky: nobody from the old one followed. */
  clear() {
    this.ord.clear();
    this.foe = null;
    this.held = false;
    this.threat = Infinity;
    this.lock.clear(); this.drop();
    this.inbound = []; this.blows.length = 0; this.note = null;
  }
  /** Lets go of a half-made salvo. */
  private drop() { this.painted = []; this.ripple = []; this.pressed = -1; }

  get untouchable() { return this.deals.cheats.god; }
  /** Damage from a shot, at a point on the hull. */
  take(damage: number, at: THREE.Vector3, me: Body) {
    if (this.quiet > 6) this.warned = false;
    this.quiet = 0;
    this.blows.unshift({ dir: V().copy(at).sub(me.pos).normalize(), t: 0, shield: this.shield > 0 }); this.blows.length = Math.min(this.blows.length, 5);
    if (this.deals.cheats.god) { this.ord.shieldHit(me, at, clamp(damage / 14, 0.4, 1.4)); if (damage > 3) this.audio.hit(true); return; }
    const f = this.deals.fitout, max = this.deals.stats.hull;
    if (this.shield > 0) {
      this.shield = Math.max(0, this.shield - damage);
      this.ord.shieldHit(me, at, clamp(damage / 14, 0.4, 1.4));
      this.audio.hit(true);
      this.ping = 1;
      if (this.shield === 0) this.audio.alarm();
      return;
    }
    f.hull = Math.max(0, f.hull - damage / max);
    this.ord.hullHit(at, me.vel, clamp(damage / 9, 0.7, 3));
    this.audio.hit(false);
    this.hurt = Math.min(1, this.hurt + 0.25 + (damage / max) * 3);
    this.shake = Math.min(1, this.shake + 0.3);
    if (f.hull < 0.3 && !this.warned) {
      this.warned = true;
      this.audio.alarm();
    }
    if (f.hull <= 0) this.onDeath();
  }

  /** Settles on one ship until told otherwise. */
  hold(o: Foe) { this.foe = o; this.held = true; }
  /** Points the sights at whoever is nearest the middle of the view. Asked again, it goes on to the next, and round. */
  pick(foes: readonly Foe[], from: THREE.Vector3, look: THREE.Vector3, prefer: Body | null = null): Foe | null {
    const o = this.picker.next(foes, from, look, this.foe, this.clock, prefer);
    if (o) this.hold(o);
    return o;
  }

  /** For the bridge of something bigger: only picks, never shoots. */
  sight(foes: readonly Foe[], from: THREE.Vector3, look: THREE.Vector3, dt: number, chair = true) {
    nose.copy(look); this.clock += dt;
    this.foes = foes;
    this.choose(foes, from);
    this.aimLock(dt, from, chair);
    this.watch(dt, 'flag');
  }
  private choose(foes: readonly Foe[], from: THREE.Vector3) {
    if (this.foe && (!foes.includes(this.foe) || this.foe.pos.distanceTo(from) > 30e3)) { this.foe = null; this.held = false; }
    const calm = this.threat > 9000;
    this.threat = Infinity;
    for (const o of foes) if (o.hostile) this.threat = Math.min(this.threat, o.pos.distanceTo(from) - o.radius);
    // Trouble turning up takes over from sightseeing.
    if (calm && this.threat < 9000 && this.foe && !this.foe.hostile && !(this.meant.id === this.foe.id && this.clock - this.meant.at < 25)) this.held = false;
    let best: Foe | null = null, score = this.held && this.foe ? -1 : Infinity;
    for (const o of foes) {
      if (!o.hostile) continue;
      const d = a.copy(o.pos).sub(from).length();
      if (d > 30e3 + o.radius) continue;
      const s = (nose.angleTo(a) + 0.15) * (d + 1500) * (o === this.foe ? 0.7 : 1);
      if (s < score) { score = s; best = o; }
    }
    if (best) this.foe = best;
    else if (this.foe && !this.held && !this.foe.hostile) this.foe = null;
  }

  /** Works on the lock, and makes the noise that goes with it. */
  private aimLock(dt: number, from: THREE.Vector3, on: boolean) {
    const L = this.lock, foe = on ? this.foe : null, k = L.k, what = L.update(dt, from, nose, foe && !foe.adrift ? foe : null, this.orbs);
    if (what === 'made') { this.audio.lockOn(); if (foe && !foe.hostile) this.onLock(foe); }
    else if (what === 'lost') { this.audio.lockOff(); if (foe && foe.hull > 0) this.say('Lock lost', L.state === 'hidden' ? 'Something is blocking the view' : 'Keep the enemy in front', 'bad'); }
    else if (L.k > k && L.k < 1 && (this.tick -= dt) <= 0) { this.tick = 0.17 - 0.11 * L.k; this.audio.lockTick(L.k); }
    else if (L.k >= 1 && foe?.hostile && (this.tick -= dt) <= 0) { this.tick = 1.1; this.audio.lockHum(); }
  }
  /** Listens for missiles, and says so louder the closer they are. */
  private watch(dt: number, id: string) {
    this.inbound = this.ord.inbound(id);
    const m = this.inbound[0];
    if (!m) { this.beep = 0; return; }
    if ((this.beep -= dt) > 0) return;
    this.beep = clamp(m.eta * 0.13, 0.085, 0.55);
    this.audio.warnMissile(clamp(1 - m.eta / 6, 0, 1));
  }
  private pop(craft: PlayerCraft, f: Flight, me: Body) {
    if (this.flareGap > 0) return;
    if (this.flares <= 0) { this.audio.dry(); this.flareGap = 0.3; this.say('No flares left', `Next one in ${Math.ceil(FLARES.every - this.flareT)} s`, 'bad'); return; }
    this.flares--; this.flareGap = FLARES.gap;
    const n = this.inbound.length, got = this.ord.flare(Object.assign(this.tail, { id: me.id, side: me.side, pos: me.pos, vel: me.vel, radius: craft.radius }), a.set(0, -0.25, 1).normalize().applyQuaternion(f.quat).clone(), 7);
    this.audio.flares();
    if (n) this.say(got ? 'The missile is following the flares' : 'The missile is still coming', got ? '' : 'Turn hard', got ? 'good' : 'bad');
  }
  private tail = {} as Body;

  /**
   * One step for the player's own ship. `free` is false whenever the guns should stay cold: docked, in
   * pulse, under a roof.
   */
  update(dt: number, s: { flight: Flight; craft: PlayerCraft; traffic: Traffic | null; foes: readonly Foe[]; free: boolean; trigger: boolean; /** The button, held. */ missile: boolean; flare?: boolean; /** Nobody is to be aimed at: the ship is flying itself over to say hello. */ polite?: boolean; me?: Body }) {
    const st = this.deals.stats, f = s.flight, fit = this.deals.fitout;
    this.quiet += dt;
    this.idle += dt;
    this.settle(dt);
    if (this.quiet > REST) this.shield = Math.min(st.shield, this.shield + st.shield * REGAIN * dt);
    this.shield = Math.min(this.shield, st.shield);
    this.energy = Math.min(st.energy, this.energy + st.energy * (this.idle > 0.6 ? 0.34 : 0.15) * dt);
    if (this.deals.cheats.ammo) { this.energy = st.energy; fit.missiles = st.missiles; }
    this.clock += dt; this.next -= dt;
    this.reload -= dt; this.flareGap -= dt;
    this.stock(dt, st.missiles);
    this.foes = s.foes;
    nose.set(0, 0, -1).applyQuaternion(f.quat);
    this.choose(s.foes, f.pos);
    this.aimLock(dt, f.pos, s.free && !s.polite);
    this.watch(dt, 'player');
    if (s.flare && s.free && s.me) this.pop(s.craft, f, s.me);
    s.craft.damage = 1 - fit.hull;
    this.leads = false;
    const foe = this.foe, W = WEAPONS.find((w) => w.id === fit.weapon)!;
    if (foe && s.free) {
      if (W.speed && W.id !== 'swarm') leadPoint(f.pos, f.vel, foe.pos, foe.vel, W.speed, this.lead);
      else this.lead.copy(foe.pos);
      this.leads = true;
    }
    this.sightUp(f, W, foe && s.free ? foe : null);
    const on = s.free && s.trigger;
    if (W.held) {
      // Filled while it is held, and let go all at once.
      const can = on && this.next <= 0 && (this.charge > 0 || this.energy >= W.energy * Math.max(1, s.craft.guns.length));
      if (can) { this.charge = Math.min(1, this.charge + dt / W.wind!); this.idle = 0; this.ord.gather(this.mount(s.craft, f, 0), f.vel, SHOT_CSS[W.id], this.charge); this.shake = Math.max(this.shake, this.charge * 0.18); }
      else { if (this.charge > 0.15 && s.free) this.shoot(s.craft, f, W, st.punch * this.charge); this.charge = 0; }
      this.spin = 0;
    } else {
      this.charge = 0;
      this.spin = W.wind ? clamp(this.spin + (on ? dt / W.wind : -dt / 1.1), 0, 1) : 0;
      if (on && (!W.wind || this.spin > 0.3)) this.shoot(s.craft, f, W, st.punch);
    }
    this.audio.whirr(this.spin, this.charge, 0);
    this.salvo(dt, s.craft, f, st.punch, s.free && s.missile, s.free);
    this.turrets(dt, s.craft, f, s.free ? (foe?.hostile ? foe : null) : null, st.punch, s.free);
  }
  fadeOut(dt: number) {
    this.drop();
    if (this.spin || this.charge) { this.spin = this.charge = 0; this.audio.whirr(0, 0, 0); }
    this.settle(dt);
  }
  /** The rack fills itself, slowly and not all the way, so that nobody is ever stuck out here with nothing. */
  private stock(dt: number, most: number) {
    const fit = this.deals.fitout, room = Math.ceil(most * PRINT.share);
    if (fit.missiles > most) fit.missiles = most;
    if ((fit.missiles < room && this.threat === Infinity) || fit.missiles === 0) { if ((this.print += dt / PRINT.every) >= 1) { this.print = 0; fit.missiles++; this.audio.racked(); } } else if (fit.missiles >= room) this.print = 0;
    if (this.flares >= this.flareMost) this.flareT = 0; else if ((this.flareT += dt) >= FLARES.every) { this.flareT = 0; this.flares++; }
  }
  /** Whether the guns are on the mark. */
  private sightUp(f: Flight, W: Weapon, foe: Foe | null) {
    this.onIt = this.inReach = false;
    if (!foe || !W.range) return;
    const d = foe.pos.distanceTo(f.pos);
    this.inReach = d < W.range + foe.radius;
    const off = nose.angleTo(a.copy(this.lead).sub(f.pos)) - Math.atan2(foe.radius * 0.6, d);
    this.onIt = this.inReach && off < ((foe.hostile ? HELP : HELP_CALM) * Math.PI) / 180;
  }
  private settle(dt: number) {
    this.hitK *= Math.exp(-dt * (this.hitLast ? 2.2 : 6));
    for (const b of this.blows) b.t += dt;
    while (this.blows.length && this.blows[this.blows.length - 1]!.t > 1.3) this.blows.pop();
    if (this.note && (this.note.t += dt) > this.note.stay) this.note = null;
    this.hurt *= Math.exp(-dt * 2.2);
    this.ping *= Math.exp(-dt * 5);
    this.shake *= Math.exp(-dt * 3.4);
  }

  /** Another of the guns aboard. Returns its name, or null if it was that one already. */
  arm(id: ShotKind): string | null {
    const fit = this.deals.fitout;
    if (!fit.weapons.includes(id) || fit.weapon === id) return null;
    fit.weapon = id; this.spin = this.charge = 0; this.next = 0.35;
    this.audio.reload();
    return WEAPONS.find((w) => w.id === id)!.name;
  }
  private mount(craft: PlayerCraft, f: Flight, gun: number) { return b.copy(craft.guns[gun] ?? a.set(0, 0, -5)).applyQuaternion(f.quat).add(f.pos).clone(); }
  private shoot(craft: PlayerCraft, f: Flight, W: Weapon, punch: number) {
    const all = Math.max(1, craft.guns.length), n = W.single ? 1 : all, gap = 1 / (W.rate * n * (W.wind && !W.held ? this.spin : 1)), cost = W.energy * (W.single ? all : 1), worth = W.single ? all ** 0.7 : 1;
    if (this.next < -gap) this.next = 0;
    while (this.next <= 0) {
      if (this.energy < cost) {
        if (this.idle < 0.3) this.audio.dry();
        this.next = 0.25;
        return;
      }
      this.next += gap;
      this.energy -= cost;
      this.idle = 0;
      const gun = this.gun++ % all, at = this.mount(craft, f, gun), dir = this.along(at, f, W), base = { by: 'player', side: -2, kind: W.id, vel: f.vel.clone(), damage: W.damage * punch * worth, range: W.range, speed: W.speed, css: SHOT_CSS[W.id], splash: W.splash, fair: (o: Body) => this.foes.some((c) => c.id === o.id && c.hostile) };
      this.shake = Math.max(this.shake, KICK[W.id] ?? 0);
      if (W.single || W.loose || W.splash || W.id === 'arc') {
        this.audio.shot(W.id, 1, true);
        if (W.id === 'mine') this.ord.fire({ ...base, pos: V().set(0, 0, craft.radius * 0.9).applyQuaternion(f.quat).add(f.pos), dir: V().set(0, 0, 1).applyQuaternion(f.quat) });
        else if (W.id === 'swarm') {
          const near = this.foes.filter((o) => o.hostile && o.pos.distanceTo(f.pos) < W.range).sort((p, q) => p.pos.distanceTo(f.pos) - q.pos.distanceTo(f.pos)), list = this.foe && !near.includes(this.foe) ? [this.foe, ...near] : near;
          for (let i = 0; i < W.salvo!; i++) {
            const w = (i / W.salvo!) * Math.PI * 2, out = V().set(Math.cos(w) * 0.5, Math.sin(w) * 0.42, -1).normalize().applyQuaternion(f.quat);
            this.ord.fire({ ...base, pos: this.mount(craft, f, i % all), dir: out, target: list.length ? list[i % list.length]! : null });
          }
        } else {
          if (W.loose) dir.addScaledVector(a.randomDirection(), W.loose).normalize();
          this.ord.fire({ ...base, pos: at, dir, target: this.foe });
          if (W.id === 'nova') f.vel.addScaledVector(dir, -22);
        }
        continue;
      }
      this.ord.fire({ by: 'player', side: -2, kind: W.id, pos: at, vel: f.vel.clone(), dir, damage: W.damage * punch, range: W.range, speed: W.speed, css: SHOT_CSS[W.id], gun, target: this.foe,
        aim: W.id === 'beam' ? (pos, dir) => { pos.copy(craft.guns[gun]!).applyQuaternion(f.quat).add(f.pos); dir.copy(this.along(pos, f, W)); return true; } : undefined });
      this.audio.shot(W.id, 1, true);
    }
  }
  /** Where the nose is, unless a missile is coming in just beside it: those are worth a little help too. */
  private duck(from: THREE.Vector3, out: THREE.Vector3, W: { speed: number; range: number }): THREE.Vector3 | null {
    const m = this.inbound[0];
    if (!m || m.far > Math.min(W.range, 2400) || !W.speed) return null;
    leadPoint(from, this.mine, m.pos, m.vel, W.speed, c).sub(from);
    return out.angleTo(c) < 0.12 ? c.normalize().clone() : null;
  }
  private mine = V();
  /** Straight ahead, unless there is somebody close enough to straight ahead. */
  private along(from: THREE.Vector3, f: Flight, W: { speed: number; range: number }): THREE.Vector3 {
    const out = V().set(0, 0, -1).applyQuaternion(f.quat), foe = this.foe, m = this.duck(from, out, (this.mine.copy(f.vel), W));
    if (m) return m;
    if (!foe) return out;
    c.copy(foe.pos).sub(from);
    const d = c.length();
    if (d > W.range * 1.3 + foe.radius) return out;
    if (W.speed) leadPoint(from, f.vel, foe.pos, foe.vel, W.speed, c).sub(from);
    const off = out.angleTo(c), room = Math.atan2(foe.radius * 0.6, d);
    if (off < room) return out;
    return off - room < ((foe.hostile ? HELP : HELP_CALM) * Math.PI) / 180 ? c.normalize().clone() : out;
  }
  /** A tap sends one. Held, it goes on marking whoever is in front, and lets them all go together. */
  private salvo(dt: number, craft: PlayerCraft, f: Flight, punch: number, down: boolean, free: boolean) {
    if (!free) this.drop();
    if (down && this.pressed < 0) { this.pressed = 0; this.paintT = 0; this.painted = []; this.launch(craft, f, punch, this.foe); }
    else if (down) {
      this.pressed += dt;
      if (this.pressed > PAINT.after && (this.paintT -= dt) <= 0) { this.paintT = PAINT.every; this.mark(f); }
    } else if (this.pressed >= 0) {
      this.pressed = -1;
      if (this.painted.length) { this.ripple.push(...this.painted); this.painted = []; this.rippleT = 0; }
    }
    this.painted = this.painted.filter((o) => this.foes.includes(o));
    if (this.ripple.length && (this.rippleT -= dt) <= 0) {
      this.rippleT = 0.11; this.reload = 0;
      const o = this.ripple.shift()!;
      this.launch(craft, f, punch, this.foes.includes(o) ? o : this.foe, true);
    }
  }
  private mark(f: Flight) {
    if (this.painted.length + this.ripple.length >= Math.min(PAINT.most, this.deals.fitout.missiles)) return;
    let best: Foe | null = null, score = Infinity;
    for (const o of this.foes) {
      if (o.adrift || (!o.hostile && o !== this.foe)) continue;
      const d = a.copy(o.pos).sub(f.pos).length(), off = nose.angleTo(a), n = this.painted.filter((q) => q === o).length;
      if (d > LOCK.range || off > PAINT.cone || n >= (o.radius > 30 ? 6 : 2) || between(f.pos, o.pos, this.orbs)) continue;
      const k = off + n * 2 - (o === this.foe && this.lock.on ? 0.3 : 0);
      if (k < score) { score = k; best = o; }
    }
    if (!best) return;
    this.painted.push(best);
    this.audio.paint(this.painted.length);
  }
  private launch(craft: PlayerCraft, f: Flight, punch: number, foe: Foe | null, marked = false) {
    const fit = this.deals.fitout;
    if (this.reload > 0) return;
    if (fit.missiles <= 0) {
      this.audio.dry();
      this.reload = 0.4;
      if (!marked) this.say('No missiles left', `Next one in ${Math.ceil((1 - this.print) * PRINT.every)} s. Dock at any port for a full rack`, 'bad');
      return;
    }
    const homing = !!foe && (marked || (foe === this.lock.of && this.lock.on));
    fit.missiles--;
    this.reload = 0.45;
    if (foe) this.meant = { id: foe.id, at: this.clock };
    const side = fit.missiles % 2 ? 1 : -1, at = V().set(side * craft.radius * 0.25, -craft.radius * 0.1, -craft.radius * 0.3).applyQuaternion(f.quat).add(f.pos), fan = marked ? 0.2 + 0.2 * Math.random() : 0.12;
    this.ord.fire({ by: 'player', side: -2, kind: 'missile', pos: at, vel: f.vel.clone(), dir: homing ? V().set(side * fan, marked ? (Math.random() - 0.3) * 0.4 : -0.03, -1).normalize().applyQuaternion(f.quat) : V().set(0, 0, -1).applyQuaternion(f.quat), damage: MISSILE.damage * punch, range: MISSILE.range * 1.2, speed: MISSILE.speed, target: homing ? foe : null, locked: homing, turn: MISSILE.turn, css: SHOT_CSS.missile });
    this.audio.shot('missile', 1, true);
    this.shake = Math.max(this.shake, 0.16);
    if (!homing) this.say('No lock, so the missile flies straight', !foe ? 'Press T to select a ship' : this.lock.state === 'far' ? 'Too far to lock. Get within 9 km' : this.lock.state === 'hidden' ? 'Something is blocking the view' : 'Keep the enemy in front until it says locked', 'bad');
    else if (!marked) this.say('Missile fired', '', 'plain', 1.1);
  }
  private turrets(dt: number, craft: PlayerCraft, f: Flight, foe: Foe | null, punch: number, free: boolean) {
    if (!craft.turrets.length) return;
    // Anything that is about to arrive comes first.
    const m = free ? this.inbound[0] : undefined, inc = m && m.far < 1700 ? m : null;
    if (!inc && (!foe || foe.pos.distanceTo(f.pos) > TURRET.range * 1.6 + foe.radius)) { craft.aim(null); return; }
    const at0 = inc ?? foe!;
    leadPoint(f.pos, f.vel, at0.pos, at0.vel, TURRET.speed, a);
    craft.aim(a.sub(f.pos));
    if (!inc && foe!.pos.distanceTo(f.pos) > TURRET.range + foe!.radius) return;
    for (let i = 0; i < craft.turrets.length; i++) {
      const left = (this.turretAt[i] = (this.turretAt[i] ?? i * 0.13) - dt * (inc ? 2.2 : 1));
      if (left > 0 || !craft.bore(i, b, c)) continue;
      this.turretAt[i] = (1 / TURRET.rate) * (0.8 + Math.random() * 0.4);
      const at = b.clone().applyQuaternion(f.quat).add(f.pos), dir = c.clone().applyQuaternion(f.quat).addScaledVector(a.randomDirection(), 0.008).normalize();
      this.ord.fire({ by: 'player', side: -2, kind: 'pulse', pos: at, vel: f.vel.clone(), dir, damage: TURRET.damage * punch, range: TURRET.range, speed: TURRET.speed, css: SHOT_CSS.pulse });
      this.audio.shot('pulse', 0.45, true);
    }
  }
  /** How fast it makes sense to go with somebody shooting: slow enough to stay in the fight, unless you are leaving. */
  limit(speed: number) {
    return this.threat > 9000 ? Infinity : Math.max(330 * Math.sqrt(speed), (this.threat - 3500) * 0.5);
  }
  tint(side: number) { return side === 100 ? '#ff7a5c' : FACTIONS[side]?.css ?? '#ffb09a'; }
}
