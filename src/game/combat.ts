import * as THREE from 'three';
import { clamp } from '../core/math';
import type { PlayerCraft } from '../render/craft';
import { Ordnance, type Body } from '../render/ordnance';
import type { Traffic } from '../render/traffic';
import { leadPoint } from '../render/traffic-war';
import type { World } from '../render/world';
import { WEAPONS, type ShotKind, type Weapon } from '../universe/arms';
import { FACTIONS } from '../universe/civ';
import type { Audio } from './audio';
import type { Dealings } from './dealings';
import type { Flight } from './flight';

/** Anything that can be shot at and shown on the display. */
export interface Foe extends Body { name: string; kind: string; hull: number; hullMax: number; shield: number; shieldMax: number; hostile: boolean; title?: string; wanted?: number }

const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V(), nose = V();
const MISSILE = { damage: 130, range: 9000, speed: 620 };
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
  /** Chosen by hand, so it stays until it dies or the player picks another. */
  /** The player chose it, rather than the sights. */
  held = false;
  /** Seconds since the last hit, and since the last shot. */
  quiet = 99;
  private idle = 99;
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
  }
  /** 1 at the ear to 0 far off. Space is quiet, but the speakers help. */
  near(p: THREE.Vector3) { return 1 / (1 + p.distanceTo(this.ear) / 900); }

  get hull() { return this.deals.fitout.hull * this.deals.stats.hull; }

  /** Full shield and batteries, fresh from a port or a new system. */
  rest() {
    const s = this.deals.stats;
    this.shield = s.shield;
    this.energy = s.energy;
    this.quiet = 99;
  }
  /** A new sky: nobody from the old one followed. */
  clear() {
    this.ord.clear();
    this.foe = null;
    this.held = false;
    this.threat = Infinity;
  }

  get untouchable() { return this.deals.cheats.god; }
  /** Damage from a shot, at a point on the hull. */
  take(damage: number, at: THREE.Vector3, me: Body) {
    if (this.quiet > 6) this.warned = false;
    this.quiet = 0;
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
  /** Points the sights at whatever is nearest the middle of the view. Asked again, it moves on to the next. */
  pick(foes: readonly Foe[], from: THREE.Vector3, look: THREE.Vector3): Foe | null {
    let best: Foe | null = null, score = 0.32;
    const was = this.held ? this.foe : null;
    for (const o of foes) {
      if (o === was) continue;
      const d = a.copy(o.pos).sub(from).length();
      if (d > 26e3) continue;
      const off = look.angleTo(a) - Math.min(0.4, o.radius / d) - (o.hostile ? 0.08 : 0);
      if (off < score) { score = off; best = o; }
    }
    if (best) this.hold(best);
    return best;
  }

  /** For the bridge of something bigger: only picks, never shoots. */
  sight(foes: readonly Foe[], from: THREE.Vector3, look: THREE.Vector3) {
    nose.copy(look);
    this.choose(foes, from);
  }
  private choose(foes: readonly Foe[], from: THREE.Vector3) {
    if (this.foe && (!foes.includes(this.foe) || this.foe.pos.distanceTo(from) > 30e3)) { this.foe = null; this.held = false; }
    const calm = this.threat > 9000;
    this.threat = Infinity;
    for (const o of foes) if (o.hostile) this.threat = Math.min(this.threat, o.pos.distanceTo(from) - o.radius);
    // Trouble turning up takes over from sightseeing.
    if (calm && this.threat < 9000 && this.foe && !this.foe.hostile) this.held = false;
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

  /**
   * One step for the player's own ship. `free` is false whenever the guns should stay cold: docked, in
   * pulse, under a roof.
   */
  update(dt: number, s: { flight: Flight; craft: PlayerCraft; traffic: Traffic | null; foes: readonly Foe[]; free: boolean; trigger: boolean; missile: boolean }) {
    const st = this.deals.stats, f = s.flight, fit = this.deals.fitout;
    this.quiet += dt;
    this.idle += dt;
    this.settle(dt);
    if (this.quiet > REST) this.shield = Math.min(st.shield, this.shield + st.shield * REGAIN * dt);
    this.shield = Math.min(this.shield, st.shield);
    this.energy = Math.min(st.energy, this.energy + st.energy * (this.idle > 0.6 ? 0.34 : 0.15) * dt);
    if (this.deals.cheats.ammo) { this.energy = st.energy; fit.missiles = st.missiles; }
    this.next -= dt;
    this.reload -= dt;
    this.foes = s.foes;
    nose.set(0, 0, -1).applyQuaternion(f.quat);
    this.choose(s.foes, f.pos);
    s.craft.damage = 1 - fit.hull;
    this.leads = false;
    const foe = this.foe, W = WEAPONS.find((w) => w.id === fit.weapon)!;
    if (foe && s.free) {
      if (W.speed && W.id !== 'swarm') leadPoint(f.pos, f.vel, foe.pos, foe.vel, W.speed, this.lead);
      else this.lead.copy(foe.pos);
      this.leads = true;
    }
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
    if (s.free && s.missile) this.launch(s.craft, f, st.punch);
    this.turrets(dt, s.craft, f, s.free ? (foe?.hostile ? foe : null) : null, st.punch);
  }
  fadeOut(dt: number) {
    if (this.spin || this.charge) { this.spin = this.charge = 0; this.audio.whirr(0, 0, 0); }
    this.settle(dt);
  }
  private settle(dt: number) {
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
  /** Straight ahead, unless there is somebody close enough to straight ahead. */
  private along(from: THREE.Vector3, f: Flight, W: { speed: number; range: number }): THREE.Vector3 {
    const out = V().set(0, 0, -1).applyQuaternion(f.quat), foe = this.foe;
    if (!foe) return out;
    c.copy(foe.pos).sub(from);
    const d = c.length();
    if (d > W.range * 1.3 + foe.radius) return out;
    if (W.speed) leadPoint(from, f.vel, foe.pos, foe.vel, W.speed, c).sub(from);
    const off = out.angleTo(c), room = Math.atan2(foe.radius * 0.6, d);
    if (off < room) return out;
    return off - room < ((foe.hostile ? HELP : HELP_CALM) * Math.PI) / 180 ? c.normalize().clone() : out;
  }
  private launch(craft: PlayerCraft, f: Flight, punch: number) {
    const fit = this.deals.fitout, foe = this.foe;
    if (this.reload > 0) return;
    // With nobody in the sights it goes where the nose points, if there is a wall there.
    const dumb = !foe && this.ord.wall(f.pos, a.set(0, 0, -1).applyQuaternion(f.quat).clone(), 2600) < 2600;
    if ((!foe && !dumb) || fit.missiles <= 0 || (foe && foe.pos.distanceTo(f.pos) > MISSILE.range)) {
      this.audio.dry();
      this.reload = 0.4;
      return;
    }
    fit.missiles--;
    this.reload = 0.55;
    const side = fit.missiles % 2 ? 1 : -1, at = V().set(side * craft.radius * 0.25, -craft.radius * 0.1, -craft.radius * 0.3).applyQuaternion(f.quat).add(f.pos);
    this.ord.fire({ by: 'player', side: -2, kind: 'missile', pos: at, vel: f.vel.clone(), dir: V().set(dumb ? 0 : side * 0.12, dumb ? 0 : -0.03, -1).normalize().applyQuaternion(f.quat), damage: MISSILE.damage * punch, range: MISSILE.range, speed: MISSILE.speed, target: foe, css: SHOT_CSS.missile });
    this.audio.shot('missile', 1, true);
  }
  private turrets(dt: number, craft: PlayerCraft, f: Flight, foe: Foe | null, punch: number) {
    if (!craft.turrets.length) return;
    if (!foe || foe.pos.distanceTo(f.pos) > TURRET.range * 1.6 + foe.radius) { craft.aim(null); return; }
    leadPoint(f.pos, f.vel, foe.pos, foe.vel, TURRET.speed, a);
    craft.aim(a.sub(f.pos));
    if (foe.pos.distanceTo(f.pos) > TURRET.range + foe.radius) return;
    for (let i = 0; i < craft.turrets.length; i++) {
      const left = (this.turretAt[i] = (this.turretAt[i] ?? i * 0.13) - dt);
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
