import * as THREE from 'three';
import { clamp } from '../core/math';
import type { Rng } from '../core/rng';
import { Flagship, type LiftStop } from '../render/flagship';
import type { Body } from '../render/ordnance';
import type { Contact, Traffic } from '../render/traffic';
import { leadPoint } from '../render/traffic-war';
import { Pulse } from '../render/sunder';
import type { FleetShip } from '../render/deep';
import type { World } from '../render/world';
import { MODEL, modelOf } from '../universe/arms';
import type { Audio } from './audio';
import type { Combat, Foe } from './combat';
import { Morale, rosterAt, talkTo, type CrewEvent, type Place, type Roster } from './crew';
import type { Dealings } from './dealings';
import type { Mark } from './flight';
import { BattleMoon, MOON, SEAT } from '../render/battlemoon';
import { ESCORT, ESCORT_NAMES, TOUGHER } from '../universe/deathstar';
import { relics } from '../universe/lost';
import { KEEPING, enlist, isSoldier, report, stationOf, uniform } from './legionnaires';
import type { Company } from './people';

type Say = (title: string, sub?: string, bad?: boolean) => void;
const V = () => new THREE.Vector3();
const a = V(), b = V(), q = new THREE.Quaternion(), qi = new THREE.Quaternion();
const LANCES = { every: 5.5, damage: 2200, range: 42e3, count: 4 };
/** Eight at once out of the forward tubes, for one ship, and only once she has been told which. */
const TUBES = { every: 13, count: 8, damage: 260, speed: 720, range: 12e3 };
/** The same three jobs, done by a small moon. */
const MOONGUNS = { lances: 8, lance: 2600, reach: 70e3, every: 3.2, swarm: 24, apart: 0.07, missile: 300, speed: 1300, far: 48e3, reload: 8, rate: 9, bolt: 62, fast: 3200, cover: 34e3 };
/** Seconds to build up another pulse, and how far it carries. */
export const PULSE = { every: 45, reach: 34e3 };
const BATTERY = { rate: 9, damage: 26, range: 5200, speed: 1500 };
const WING = 6, RELAUNCH = 75;
/** Half extents of the hull, for the shield to hug. */
const HALF = new THREE.Vector3(300, 260, 840);

/** The command ship: owning her, steering her, fighting her, and the eleven hundred people who do the actual work. */
export class Command {
  ship: Flagship | null = null;
  mark: Mark | null = null;
  /** The rest of a death star, for those who have one. */
  moon: BattleMoon | null = null;
  /** What a shot sees when it hits the ball. */
  private ballBody: Body | null = null;
  /** Everything of hers that a shot can hit. */
  get bodies(): Body[] { return [...(this.body ? [this.body] : []), ...(this.ballBody ? [this.ballBody] : [])]; }
  roster: Roster | null = null;
  morale = new Morale();
  body: Body | null = null;
  /** Lever by the captain's chair. */
  throttle = 0;
  outside = false;
  private camQ = new THREE.Quaternion();
  private lance = 0;
  private tubes = 0;
  /** How far along the next salvo is, 0 to 1. */
  get loaded() { return clamp(1 - this.tubes / (this.moon ? MOONGUNS.reload : TUBES.every), 0, 1); }
  get salvo() { return this.moon ? MOONGUNS.swarm : TUBES.count; }
  /** Seconds until another pulse. */
  private ion = 0;
  get pulseIn() { return Math.max(0, this.ion); }
  private wave: { p: Pulse; at: THREE.Vector3; hit: Set<string> } | null = null;
  private skin = 0;
  /** Where the camera has been swung to, and how far out it stands: 1 is the usual. */
  private orbit = { yaw: 0, pitch: 0, free: false };
  zoom = 1;
  private battery = 0;
  private hangar = 0;
  private wing: string[] = [];
  private quiet = 99;
  private fought = 0;
  private spin = new THREE.Quaternion();
  private low = -1;
  private visits = new Map<number, number>();

  constructor(private world: World, private deals: Dealings, private combat: Combat, private audio: Audio, private say: Say) {}

  get flag() { return this.deals.p.flag; }
  private get spec() { return MODEL.sovereign; }
  /** Ship's hours run faster than the player's: a whole day every forty minutes. */
  get hours() { return 9 + this.deals.p.clock / 100; }
  get lances() { return clamp(1 - this.lance / (this.moon ? MOONGUNS.every : LANCES.every), 0, 1); }
  get wingReady() { return this.hangar <= 0; }

  /** Brings her into the current system at a point. */
  place(at: THREE.Vector3, look: THREE.Vector3) {
    const f = this.flag;
    if (!f) return;
    if (!this.ship) {
      const w = this.world;
      this.ship = new Flagship(w, { id: 'flag', name: f.name, kind: 'flagship', faction: -1, seed: 1650, planet: 0, pos: at.toArray() as [number, number, number], radius: 850 });
      this.roster = rosterAt(1650);
      this.morale = new Morale(f.morale ?? undefined);
      const s = this.ship;
      this.body = { id: 'flag', pos: s.pos, vel: s.vel, radius: s.radius, side: -2, at: s.quat, half: HALF, gap: (p) => s.gap(a.copy(p).sub(s.pos).applyQuaternion(qi.copy(s.quat).invert())) };
      this.mark = { key: 'flag', name: f.name, kind: 'Your command ship', pos: s.pos, radius: s.radius, body: w.nearest, station: s };
    }
    if (!!f.moon !== !!this.moon) {
      this.moon?.dispose();
      this.moon = f.moon ? new BattleMoon(this.world, this.ship) : null;
      this.ship.bulk = f.moon ? { at: V().set(0, -MOON - SEAT, 0), r: MOON } : undefined;
      const M = this.moon;
      this.ballBody = M && { id: 'flag', pos: M.centre, vel: this.ship.vel, radius: MOON, side: -2, gap: (p) => M.gap(p) };
    }
    this.ship.citadel = !!f.moon;
    this.mark!.name = f.name; this.mark!.kind = f.moon ? 'Your death star' : 'Your command ship';
    this.ship.def.name = f.name;
    const s = this.ship;
    s.pos.copy(at);
    a.copy(look).sub(at).normalize();
    s.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), a, b.set(0, 1, 0)));
    this.camQ.copy(s.quat);
    s.speed = 0;
    s.vel.set(0, 0, 0);
    this.throttle = 0;
    this.low = -1;
    this.wing = [];
    this.mark!.body = this.world.findNearest(at);
    this.moon?.follow();
    this.posts = []; this.wait = [];
  }
  dispose() {
    this.wave?.p.dispose(); this.wave = null;
    this.ship?.dispose();
    this.moon?.dispose();
    this.ship = this.body = this.mark = this.moon = this.ballBody = null;
  }

  private dust = 0;
  /** Moves her for this frame: under the player's hand, or holding station. */
  move(dt: number, helm: { yaw: number; pitch: number; up: boolean; down: boolean; slide?: number; lift?: number; boost?: boolean } | null, near: (p: THREE.Vector3) => number, turn: THREE.Quaternion | null = null) {
    // The gallery hears about new pieces within the second, and puts them up when nobody is looking.
    if (this.ship?.citadel && (this.dust -= dt) < 0) { this.dust = 1; this.ship.show(relics()); }
    const s = this.ship, f = this.flag;
    if (!s || !f) return;
    // Close to a world she turns with it, like everyone else.
    const n = this.world.findNearest(s.pos), R = n.def.radius, low = s.pos.distanceTo(n.pos) < R * 1.7;
    this.mark!.body = n;
    if (low && this.low === n.def.id) {
      q.copy(n.quat).multiply(qi.copy(this.spin).invert());
      s.pos.sub(n.pos).applyQuaternion(q).add(n.pos);
      s.quat.premultiply(q).normalize();
      this.camQ.premultiply(q);
    }
    this.low = low ? n.def.id : -1;
    this.spin.copy(n.quat);
    if (helm) this.throttle = clamp(this.throttle + ((helm.up ? 0.5 : 0) - (helm.down ? 0.6 : 0)) * dt, -0.15, 1);
    else this.throttle *= Math.exp(-dt * 0.6);
    // The great cabin has no brakes: slow down for scenery.
    const M = this.moon, mid = M ? M.centre : s.pos, wide = M ? MOON : 0;
    if (turn) this.throttle *= Math.exp(-dt * 2);
    const boost = !!helm?.boost && this.throttle > 0;
    const room = Math.min(near(mid) - wide, mid.distanceTo(n.pos) - R - wide - (M ? 16e3 : 9000));
    s.helm(dt, { yaw: helm?.yaw ?? 0, pitch: helm?.pitch ?? 0, throttle: this.throttle }, M ? { speed: clamp(room * (boost ? 0.5 : 0.2), 300, boost ? 60e3 : 12e3), accel: boost ? 12e3 : 2200, yaw: 0.52, pitch: 0.4, snap: 3.4 } : { speed: clamp(room * 0.16, 60, 2600), accel: 90, yaw: 0.13, pitch: 0.085 });
    if (turn && !s.quat.equals(turn)) s.quat.rotateTowards(turn, dt * (M ? 0.62 : 0.17) * Math.min(1, 0.15 + s.quat.angleTo(turn) * 5));
    // Sideways and up, for anybody who would rather not turn a moon round.
    const side = helm && !turn ? (M ? clamp(room * 0.15, 150, 3000) : 60) : 0;
    this.drift.lerp(a.set((helm?.slide ?? 0) * side, (helm?.lift ?? 0) * side, 0), 1 - Math.exp(-dt * 1.8));
    if (this.drift.lengthSq() > 1) { a.copy(this.drift).applyQuaternion(s.quat); s.vel.add(a); s.pos.addScaledVector(a, dt); }
    const floor = (n.giant ? n.atmoTop + 20e3 : 6500) + (M ? 2 * MOON + 5000 : 0), h = a.copy(s.pos).sub(n.pos).length() - R;
    if (h < floor) s.pos.addScaledVector(a.normalize(), Math.min(floor - h, 400 * dt + (floor - h) * 0.05));
    for (const st of this.stations) {
      const d = a.copy(mid).sub(st.pos).length() - st.radius - (M ? MOON + 2500 : s.radius + 300);
      if (d < 0) s.pos.addScaledVector(a.normalize(), Math.min(-d, 200 * dt - d * 0.05));
    }
    M?.follow();
    s.damage = 1 - f.hull;
    s.hour = ((this.hours % 24) + 24) % 24;
  }
  private drift = V();
  stations: readonly { pos: THREE.Vector3; radius: number }[] = [];

  // ---- Fighting her

  take(damage: number, at: THREE.Vector3) {
    const f = this.flag, s = this.ship;
    if (!f || !s || !this.body) return;
    this.quiet = 0;
    if (f.moon) damage /= TOUGHER;
    if (this.combat.untouchable) { f.shield = Math.max(f.shield, 0.05); this.combat.ord.shieldHit(this.body, at, clamp(damage / 60, 0.5, 2)); return; }
    if (f.shield > 0) {
      f.shield = Math.max(0, f.shield - damage / this.spec.shield);
      this.combat.ord.shieldHit(this.body, at, clamp(damage / 60, 0.5, 2));
      if (damage > 40) this.audio.hit(true);
      return;
    }
    f.hull = Math.max(0, f.hull - damage / this.spec.hull);
    this.combat.ord.hullHit(at, s.vel, clamp(damage / 40, 1, 6));
    if (damage > 40) this.audio.hit(false);
    this.combat.shake = Math.min(1, this.combat.shake + damage / 900);
  }
  get beaten() { return !!this.flag && this.flag.hull <= 0; }
  /** Broken off by the crew, whatever the captain says. */
  limp() {
    const f = this.flag!;
    f.hull = 0.12;
    f.shield = 0.2;
    this.tell('damage', 1.4);
  }

  /** Guns, wing and repairs. `helm` is the player's own hand on the lances. */
  fight(dt: number, foes: readonly Foe[], traffic: Traffic | null, helm: { trigger: boolean; look: THREE.Vector3; missile?: boolean } | null) {
    const s = this.ship, f = this.flag;
    if (!s || !f) return;
    this.quiet += dt;
    this.lance -= dt; this.tubes -= dt;
    this.battery -= dt;
    this.hangar -= dt; this.ion -= dt; this.skin -= dt;
    this.spread(dt, traffic);
    if (this.quiet > 8) f.shield = Math.min(1, f.shield + 0.035 * dt);
    if (this.quiet > 20) f.hull = Math.min(1, f.hull + 0.0022 * this.morale.effort * dt);
    const hot = foes.filter((o) => o.hostile), foe = this.combat.foe;
    if (helm?.trigger && this.lance <= 0 && s.guns.length) this.fire(helm.look, foe);
    if (helm?.missile) { if (this.moon) this.swarm(hot, foe); else this.volley(foe); }
    if (this.moon && this.skin <= 0) this.surface(hot);
    // Batteries see to anything that comes close.
    let near: Foe | null = null, best = BATTERY.range;
    for (const o of hot) { const d = o.pos.distanceTo(s.pos) - o.radius - 500; if (d < best && !o.id.startsWith('quiet:core')) { best = d; near = o; } }
    // Missiles before anything else.
    const inc = this.combat.inbound[0], at0 = inc && inc.far < 3600 ? inc : near;
    if (at0 && this.battery <= 0 && s.guns.length) {
      this.battery = 1 / BATTERY.rate;
      let gun: THREE.Vector3 | null = null, k = Infinity;
      s.toLocal(at0.pos, b);
      for (let i = 0; i < 8; i++) { const g = s.guns[Math.floor(Math.random() * s.guns.length)]!, d = g.distanceToSquared(b); if (d < k) { k = d; gun = g; } }
      const at = s.toWorld(gun!, V()), dir = leadPoint(at, s.vel, at0.pos, at0.vel, BATTERY.speed, V()).sub(at).normalize().addScaledVector(a.randomDirection(), 0.012).normalize();
      this.combat.ord.fire({ by: 'player', side: -2, kind: Math.random() < 0.3 ? 'flak' : 'pulse', pos: at, vel: s.vel.clone(), dir, damage: BATTERY.damage, range: BATTERY.range * 1.3, speed: BATTERY.speed, css: '#ffd9a0' });
    }
    if (hot.length && this.quiet < 5) this.fought = 1;
    else if (this.fought && !hot.length) {
      this.fought = 0;
      this.tell(f.hull < 0.6 ? 'damage' : 'victory');
      this.say('The fight is over', f.hull < 0.6 ? 'The crew is repairing the hull.' : '');
    }
    this.wing = this.wing.filter((id) => traffic?.contacts.some((c) => c.id === id));
  }
  /** Who is flying with her, by their place in the list, and seconds until an empty place is filled. */
  private posts: (string | null)[] = [];
  private wait: number[] = [];
  /** Keeps the escort up to strength. They arrive with her, and replacements come from wherever such people come from. */
  tend(dt: number, traffic: Traffic | null) {
    const s = this.ship, M = this.moon;
    if (!traffic) return;
    traffic.charge = s && M ? { pos: s.pos, quat: s.quat, vel: s.vel, ball: { centre: M.centre, r: MOON } } : null;
    if (!s || !M) return;
    const first = !this.posts.length, here = new Set(traffic.contacts.map((c) => c.id));
    let caps = 0, guns = 0, small = 0;
    ESCORT.forEach(([cls, x, y, z], i) => {
      const n = cls === 'capital' ? caps++ : cls === 'gunship' ? guns++ : small++, id = this.posts[i];
      if (id && here.has(id)) return;
      if (!first && id) { this.posts[i] = null; this.wait[i] = cls === 'capital' ? 100 : cls === 'gunship' ? 55 : 25; }
      if (!first && (this.wait[i] = (this.wait[i] ?? 0) - dt) > 0) return;
      const name = cls === 'capital' ? ESCORT_NAMES[n]! : cls === 'gunship' ? ESCORT_NAMES[2 + n]! : `Comma ${n + 1}`;
      this.posts[i] = traffic.escort(cls, V().set(x * 1000, y * 1000, z * 1000), name, `${this.flag!.name} escort`, !first).id;
    });
  }
  /** Call when the traffic has been started over: everybody has to be found again. */
  regroup() { this.posts = []; this.wait = []; this.wing = []; }
  get escort() { return this.posts.filter(Boolean).length; }

  private fire(look: THREE.Vector3, foe: Foe | null) {
    const s = this.ship!;
    const M = this.moon, reach = M ? MOONGUNS.reach : LANCES.range;
    this.lance = M ? MOONGUNS.every : LANCES.every;
    // The batteries nearest the bow.
    const at = [...s.turrets].sort((x, y) => x.z - y.z).slice(0, 10), aimAt = V();
    const goal = () => {
      if (foe && foe.hull > 0) return aimAt.copy(foe.pos);
      return aimAt.copy(look).multiplyScalar(reach).add(s.pos);
    };
    const inView = !foe || !!M || look.angleTo(a.copy(foe.pos).sub(s.pos)) < 1.1;
    for (let i = 0; i < (M ? MOONGUNS.lances : LANCES.count); i++) {
      const gun = at[(i * 3) % at.length]!.clone().add(b.set(0, 14, 0)), far = look.clone().multiplyScalar(reach).add(s.pos);
      const aim = (pos: THREE.Vector3, dir: THREE.Vector3) => { s.toWorld(gun, pos); dir.copy(inView ? goal() : far).sub(pos).normalize(); return true; };
      const pos = V(), dir = V();
      aim(pos, dir);
      this.combat.ord.fire({ by: 'player', side: -2, kind: 'lance', pos, vel: s.vel.clone(), dir, damage: M ? MOONGUNS.lance : LANCES.damage, range: reach, speed: 0, target: foe, css: M ? '#7dff9a' : '#ffc98a', gun: i, aim });
    }
    this.audio.shot('lance', 1, true);
  }
  private volley(foe: Foe | null) {
    const s = this.ship!, C = this.combat;
    if (this.tubes > 0) { this.audio.dry(); C.say('Missiles are reloading', `${Math.ceil(this.tubes)} s`, 'bad'); return; }
    if (!foe || !C.lock.on) { this.audio.dry(); C.say('No lock', foe ? 'Keep the enemy in view until it says locked' : 'Press T to select a ship', 'bad'); return; }
    this.tubes = TUBES.every;
    const at = [...s.turrets].sort((x, y) => x.z - y.z);
    for (let i = 0; i < TUBES.count; i++) {
      const from = at[(i * 5) % Math.max(1, at.length)]?.clone().add(b.set(0, 16, 0)) ?? V(), side = i % 2 ? 1 : -1;
      C.ord.later(i * 0.12, s.toWorld(from, V()), s.vel, (p, v) => C.ord.fire({ by: 'player', side: -2, kind: 'missile', pos: p, vel: v, dir: V().set(side * (0.25 + 0.1 * i), 0.8, -0.8).normalize().applyQuaternion(s.quat), damage: TUBES.damage, range: TUBES.range, speed: TUBES.speed, target: foe, locked: true, turn: 2.6, css: '#ffb27a' }));
    }
    this.audio.shot('missile', 1, true);
    C.say(`${TUBES.count} missiles fired`, '', 'plain', 1.4);
  }
  /** The batteries all over the ball. Nobody has to ask them. */
  private surface(hot: readonly Foe[]) {
    const M = this.moon!, near = hot.filter((o) => !o.id.startsWith('quiet:core') && M.gap(o.pos) - o.radius < MOONGUNS.cover);
    if (!near.length) return;
    this.skin = 1 / MOONGUNS.rate;
    const foe = near[Math.floor(Math.random() * near.length)]!, at = V().copy(foe.pos).sub(M.centre).normalize().addScaledVector(a.randomDirection(), 0.5).normalize().multiplyScalar(MOON + 130).add(M.centre);
    for (const k of [-1, 1]) {
      const from = V().copy(at).addScaledVector(b.randomDirection(), 40), dir = leadPoint(from, this.ship!.vel, foe.pos, foe.vel, MOONGUNS.fast, V()).sub(from).normalize().addScaledVector(a.randomDirection(), 0.006 + 0.004 * k).normalize();
      this.combat.ord.fire({ by: 'player', side: -2, kind: 'cannon', pos: from, vel: this.ship!.vel.clone(), dir, damage: MOONGUNS.bolt, range: MOONGUNS.cover * 1.5, speed: MOONGUNS.fast, css: '#6dff8c' });
    }
  }
  /** Two dozen at once, shared out among whoever is asking for them. No lock needed: there are plenty more. */
  private swarm(hot: readonly Foe[], foe: Foe | null) {
    const s = this.ship!, M = this.moon!, C = this.combat;
    if (this.tubes > 0) { this.audio.dry(); C.say('Missiles are reloading', `${Math.ceil(this.tubes)} s`, 'bad'); return; }
    const list = [...(foe ? [foe] : []), ...hot.filter((o) => o !== foe).sort((x, y) => x.pos.distanceToSquared(s.pos) - y.pos.distanceToSquared(s.pos))].filter((o) => o.pos.distanceTo(s.pos) < MOONGUNS.far).slice(0, 8);
    if (!list.length) { this.audio.dry(); C.say('No enemy in missile range', 'Press T to select a ship, or Tab for a list', 'bad'); return; }
    this.tubes = MOONGUNS.reload;
    for (let i = 0; i < MOONGUNS.swarm; i++) {
      const to = list[i % list.length]!, out = V().copy(to.pos).sub(M.centre).normalize().addScaledVector(a.randomDirection(), 0.6).normalize(), at = V().copy(out).multiplyScalar(MOON + 90).add(M.centre);
      C.ord.later(i * MOONGUNS.apart, at, s.vel, (p, v) => C.ord.fire({ by: 'player', side: -2, kind: 'missile', pos: p, vel: v, dir: out, damage: MOONGUNS.missile, range: MOONGUNS.far * 1.3, speed: MOONGUNS.speed, target: to, locked: true, turn: 3.4, css: '#a8ffb8' }));
    }
    this.audio.shot('missile', 1, true);
    C.say(`${MOONGUNS.swarm} missiles fired`, `At ${list.length} ${list.length === 1 ? 'ship' : 'ships'}`, 'plain', 1.6);
  }
  /** Stops every engine for thirty kilometres round, except the ones that matter. Why not, or null. */
  pulse(): string | null {
    const M = this.moon;
    if (!M) return null;
    if (this.ion > 0) return `The ion pulse is recharging: ${Math.ceil(this.ion)} s`;
    this.ion = PULSE.every;
    this.wave = { p: new Pulse(this.world, M.centre, MOON, MOON + PULSE.reach), at: M.centre, hit: new Set() };
    this.audio.boom(400, 1);
    return null;
  }
  private spread(dt: number, traffic: Traffic | null) {
    const w = this.wave;
    if (!w) return;
    w.p.update(dt, performance.now() / 1000);
    for (const c of traffic?.contacts ?? []) if (c.hostile && !w.hit.has(c.id) && c.pos.distanceTo(w.at) < w.p.r) { w.hit.add(c.id); traffic!.cripple(c.id); }
    if (!w.p.done) return;
    w.p.dispose(); this.wave = null;
    if (w.hit.size) this.say(`${w.hit.size} ${w.hit.size === 1 ? 'ship is' : 'ships are'} disabled`, 'Engines and guns are out.');
  }
  /** Six fighters off the deck and at whoever is nearest. */
  launch(traffic: Traffic | null): string | null {
    const s = this.ship;
    if (!s || !traffic) return null;
    const foes = traffic.contacts.filter((c) => c.hostile), foe = foes.sort((x, y) => x.pos.distanceTo(s.pos) - y.pos.distanceTo(s.pos))[0];
    if (this.wing.length) return 'Your fighters are already out';
    if (this.hangar > 0) return `Your fighters are refuelling: ${Math.ceil(this.hangar)} s`;
    if (!foe) return 'No enemies nearby, so the fighters stay in the hangar';
    const bay = s.bays[0], at = bay ? s.toWorld(bay.pos, V()).addScaledVector(V().copy(bay.dir).applyQuaternion(s.quat), 260) : s.pos.clone();
    const out = traffic.raise({ faction: -2, classes: Array(WING).fill('interceptor'), at, from: 'here', against: foe.side });
    out.forEach((c: Contact, i) => { c.name = `Kestrel ${i + 1}`; c.kind = `${this.flag!.name} fighter`; });
    this.wing = out.map((c) => c.id);
    this.hangar = RELAUNCH;
    this.audio.gear();
    this.say('Six fighters launched', 'They attack the nearest enemy.');
    return null;
  }

  // ---- The view from the chair

  /** `free` swings the view about without turning her. It goes back when let go. */
  swing(dt: number, stick: { x: number; y: number }, free: boolean, wheel: number) {
    const o = this.orbit;
    if (wheel) this.zoom = clamp(this.zoom * 1.16 ** wheel, 0.55, 6);
    if (free && !o.free) stick.x = stick.y = 0;
    if (!free && o.free) { stick.x = stick.y = 0; o.yaw = ((o.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; }
    o.free = free;
    if (free) { o.yaw -= stick.x * dt * 2.4; o.pitch = clamp(o.pitch - stick.y * dt * 1.8, -1.35, 1.35); }
    else { const k = Math.exp(-dt * 4); o.yaw *= k; o.pitch *= k; }
  }
  camera(dt: number, pos: THREE.Vector3, quat: THREE.Quaternion, stick: { x: number; y: number }) {
    const s = this.ship!, o = this.orbit, turn = q.setFromEuler(new THREE.Euler(o.pitch, o.yaw, 0, 'YXZ')), lean = o.free ? 0 : 1;
    if (!this.outside) {
      s.toWorld(s.bridgeEye, pos);
      quat.copy(s.quat).multiply(turn).multiply(qi.setFromEuler(new THREE.Euler(-stick.y * 0.25 * lean, -stick.x * 0.5 * lean, 0, 'YXZ')));
      return;
    }
    this.camQ.slerp(s.quat, dt === 0 ? 1 : 1 - Math.exp(-dt * (this.moon ? 4 : 1.4)));
    const z = this.zoom;
    if (this.moon) {
      // Level with the nose and well above the ball, so that what is ahead is in the middle and the moon is along the bottom.
      const up = 20.5e3 * z, away = Math.abs(o.yaw) + Math.abs(o.pitch), k = clamp(away * 1.5, 0, 1);
      pos.set(0, up * (1 - k * 0.45), 41e3 * z).applyQuaternion(turn).applyQuaternion(this.camQ).add(this.moon.centre);
    } else pos.set(0, s.chase.height * z, s.chase.dist * z).applyQuaternion(turn).applyQuaternion(this.camQ).add(s.pos);
    quat.copy(this.camQ).multiply(turn).multiply(qi.setFromEuler(new THREE.Euler((this.moon ? 0 : -0.16) - stick.y * 0.12 * lean, -stick.x * 0.2 * lean, 0, 'YXZ')));
  }

  // ---- The people

  tell(kind: CrewEvent, size = 1, detail?: string) {
    if (!this.flag) return;
    this.morale.happen(kind, this.hours, size, detail);
    this.flag.morale = this.morale.save();
  }
  get alert() { return this.quiet < 25; }
  /** Who is about, for the crowd. */
  get company(): Company | null {
    const s = this.ship, r = this.roster;
    if (!s || !r) return null;
    const lists = new Map<Place, ReturnType<Roster['whoIsHere']>>(), hour = this.hours, alert = this.alert;
    return {
      pick: (p, rng: Rng, post) => {
        const place = s.whereIs(p);
        if (s.citadel) return enlist(place ?? 'hangar', rng, post);
        if (!place) return -1;
        let l = lists.get(place as Place);
        if (!l) lists.set(place as Place, (l = r.whoIsHere(place as Place, hour, alert)));
        return l.length ? rng.pick(l).id : -1;
      },
      posted: (p) => ({ bridge: 0.88, engine: 0.6, school: 0.6, mess: 0.6, garden: 0.45, citadel: 0.52, armada: 0.52, ...(s.citadel ? { bridge: 0.3, garden: 0.7 } : {}) } as Partial<Record<string, number>>)[s.whereIs(p) ?? ''] ?? 0.25,
      look: (id) => (isSoldier(id) ? uniform(id) : r.look(r.people[id]!, hour, alert)),
      keeps: s.citadel ? KEEPING : undefined,
      armour: (id, slot, p, face, speed, dt) => isSoldier(id) && stationOf(id) === 'trooper' && s.drill(slot, p, face, speed, dt),
      talk: (id) => {
        const n = this.visits.get(id) ?? 0, here = this.ship!.whereIs(this.ship!.toLocal(this.world.camera.userData.focus as THREE.Vector3, V()));
        this.visits.set(id, n + 1);
        if (isSoldier(id)) return report(id, here ?? 'citadel', n, this.alert);
        const p = r.people[id]!;
        return talkTo(p, { clock: this.hours, place: (here as Place | null) ?? undefined, morale: this.morale.value, events: this.morale.log, alert: this.alert, visits: n, shipName: this.flag!.name }, r);
      },
    };
  }

  /** There are nine buttons. With a city underneath, those who want the far end of Main Street can walk. */
  private stops(s: Flagship) {
    const deep = ['Bridge', 'Throne', 'Citadel', 'Armada'], at = (n: string) => (deep.indexOf(n) + 1 || 9);
    return s.throne ? s.lifts.filter((l) => l.name !== 'Street end').sort((x, y) => at(x.name) - at(y.name)) : s.lifts;
  }
  /** The lift door within reach, and where it goes. */
  lift(feet: THREE.Vector3): { to: LiftStop | null; stops: LiftStop[] } | null {
    const s = this.ship;
    if (!s) return null;
    s.toLocal(feet, a);
    const c = s.calls.find((k) => k.pos.distanceTo(a) < 3.4);
    if (!c) return null;
    return { to: c.to ? s.lifts.find((l) => l.name === c.to) ?? null : null, stops: this.stops(s).filter((l) => l.pos.distanceTo(a) > 6).slice(0, 9) };
  }
  /** The other chair, for days when the bridge is not grand enough. */
  atThrone(feet: THREE.Vector3) { const t = this.ship?.throne; return !!t && this.ship!.toLocal(feet, a).distanceTo(t.pos) < 3; }
  /** The ship of the armada the player is standing beside. */
  berthed(feet: THREE.Vector3): FleetShip | null {
    const s = this.ship;
    if (!s?.fleet.length) return null;
    s.toLocal(feet, a);
    let best: FleetShip | null = null, bd = Infinity;
    for (const q of s.fleet) { if (q.out) continue; const d = b.copy(q.pos).sub(a).setY(0).length() - modelOf(q.model).length * 0.5; if (d < bd) { bd = d; best = q; } }
    return bd < 4 ? best : null;
  }
  get pulsing() { return !!this.wave; }
  atChair(feet: THREE.Vector3) {
    const s = this.ship;
    return !!s && s.toLocal(feet, a).distanceTo(s.chairPos) < 2.6;
  }
}
