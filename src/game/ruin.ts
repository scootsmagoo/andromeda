import * as THREE from 'three';
import { clamp, saturate, smoothstep } from '../core/math';
import { BattleMoon } from '../render/battlemoon';
import type { PlanetBody } from '../render/planet';
import { Arrival, Burn, Burst, Rubble } from '../render/sunder';
import type { Traffic } from '../render/traffic';
import type { World } from '../render/world';
import { COOL, REACH, SHOT, count, outrage, souls, warning, type Prey } from '../universe/deathstar';
import { encodeAddress } from '../universe/galaxy';
import { losePlanet, loseStation, lossesAt, relicOf } from '../universe/lost';
import type { Audio } from './audio';
import type { Foe } from './combat';
import type { Dealings } from './dealings';
import type { Doom } from './doom';
import type { Mark } from './flight';

type Say = (title: string, sub?: string, bad?: boolean) => void;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const EMBER = new THREE.Color(0.25, 1, 0.42), FIRE = new THREE.Color(1, 0.5, 0.2);

/** What the gun is pointed at. */
export interface Aim { kind: Prey; key: string; name: string; radius: number; pos: THREE.Vector3; body?: PlanetBody; mark?: Mark; id?: string }
export interface RuinHooks {
  /** The system over again, with one thing fewer in it. Called while nobody can see. */
  resettle(): void;
  /** Whatever of the player's stands on that world, by name. */
  mine(b: PlanetBody): string | null;
  /** Somebody has died of this who was not on a planet: the story and the log may want to know. */
  gone(name: string): void;
  save(): void;
  /** It has started on something that cannot be put back, with this many people on it and this many stations. */
  alarm(people: number, stations: number): void;
  /** Somewhere with people on it has gone, and whose it was. */
  wrong(faction: number): void;
}

/**
 * The gun, and everything it does. It fills, it fires, and whatever was on the other end of it is taken off the
 * map for good. What is left of worlds already gone is kept here too, whoever's save that comes from.
 */
export class Ruin {
  phase: 'idle' | 'charge' | 'burn' | 'flash' | 'cool' = 'idle';
  /** Seconds into it. */
  t = 0;
  aim: Aim | null = null;
  /** White, over everything, 0 to 1. */
  glare = 0;
  shake = 0;
  /** The view from outside that goes with a shot. V turns it off for that one. */
  watch = false;
  private asked = { key: '', until: 0 };
  private burn: Burn | null = null;
  private bursts: Burst[] = [];
  private rubble: Rubble[] = [];
  private spot = V();
  private now = 0;
  /** The target is over the horizon, or a very long way off: the beam goes the short way, and so does the camera. */
  far = false;
  private inn: Arrival | null = null;
  private size = 1;

  constructor(private world: World, private deals: Dealings, private doom: Doom, private audio: Audio, private say: Say, private on: RuinHooks) {}

  /** Call after a system has loaded, or changed. */
  settle(same = false) {
    this.burn?.dispose(); this.burn = null; this.inn?.dispose(); this.inn = null;
    for (const r of this.rubble) r.dispose();
    const loss = lossesAt(this.world.sys.star);
    this.rubble = this.world.planets.filter((b) => b.def.rubble).map((b) => new Rubble(this.world, b, loss?.planets.find((p) => p.id === b.def.id)?.at ?? 0));
    if (same) return;
    for (const b of this.bursts) b.dispose();
    this.bursts = []; this.phase = 'idle'; this.aim = null; this.watch = false; this.glare = 0;
  }
  get busy() { return this.phase === 'charge' || this.phase === 'burn' || this.phase === 'flash'; }
  /** 0 to 1: how full, or how far back it is from being ready to fill. */
  get full() { return this.phase === 'charge' ? saturate(this.t / this.shot.charge) : this.phase === 'burn' ? 1 - 0.6 * saturate(this.t / this.shot.burn) : this.phase === 'cool' ? saturate(this.t / COOL) : this.phase === 'flash' ? 0 : 1; }
  private get shot() { return SHOT[this.aim?.kind ?? 'world']; }
  /** Metres to the nearest large rock. */
  gap(p: THREE.Vector3) { let g = Infinity; for (const r of this.rubble) g = Math.min(g, r.gap(p)); return g; }
  keepOut(pos: THREE.Vector3, vel: THREE.Vector3, r: number) { let hit = false; for (const q of this.rubble) hit = q.keepOut(pos, vel, r) || hit; return hit; }

  /** Works out what a place or a ship on the display would mean to the gun. */
  static read(foe: Foe | null, m: Mark | null, engine: Doom['here']): Aim | null {
    if (foe?.id.startsWith('quiet:') || (!foe && m?.key === 'quiet')) return engine ? { kind: 'engine', key: 'quiet', name: engine.engine.name, radius: engine.body.radius * 0.6, pos: engine.body.pos } : null;
    if (foe) return { kind: 'ship', key: foe.id, id: foe.id, name: foe.title || foe.name, radius: foe.radius, pos: foe.pos };
    if (!m || m.key === 'flag') return null;
    if (m.station) return { kind: 'station', key: m.key, name: m.name, radius: m.radius, pos: m.pos, mark: m };
    // A battle, a wreck, somebody in trouble: whoever is there.
    if (m.spot && !m.city && m.pos.distanceTo(m.body.pos) > m.body.def.radius * 1.02) return { kind: 'ship', key: m.key, name: m.name, radius: 4000, pos: m.pos, mark: m };
    return { kind: 'world', key: `p${m.body.def.id}`, name: m.body.def.name, radius: m.body.def.radius, pos: m.body.pos, body: m.body, mark: m };
  }
  /** Why not, or null. */
  whyNot(a: Aim | null, from: THREE.Vector3): string | null {
    if (this.phase === 'cool') return `The dish is cooling: ${Math.ceil(COOL - this.t)} s`;
    if (!a) return 'Pick something first: T or Tab';
    if (a.body?.def.rubble) return 'That has been seen to';
    if (a.kind === 'ship' && from.distanceTo(a.pos) > REACH) return `The gunners cannot make out ships from here. Press J to jump to ${a.name}`;
    return null;
  }
  /** Whether it has to go round, or through nowhere, to get there. */
  private around(a: Aim, from: THREE.Vector3): boolean {
    const d = from.distanceTo(a.pos), to = V().copy(a.pos).sub(from).divideScalar(d);
    if (d - a.radius > REACH) return true;
    return this.world.planets.some((b) => {
      if (b === a.body || (a.mark?.body === b && a.kind !== 'world' && b.pos.distanceTo(a.pos) < b.def.radius)) return false;
      const l = V().copy(b.pos).sub(from), along = l.dot(to);
      return along > 0 && along < d - a.radius && l.addScaledVector(to, -along).length() < b.def.radius;
    });
  }
  /** X. Asks first about anything that cannot be taken back, then starts filling the dish. */
  press(a: Aim | null, from: THREE.Vector3) {
    if (this.phase === 'charge') return this.cancel();
    if (this.busy) return;
    const why = this.whyNot(a, from);
    if (why) { this.audio.deny(); this.say(why); return; }
    if ((a!.kind === 'world' || a!.kind === 'station') && (this.asked.key !== a!.key || this.now > this.asked.until)) {
      this.asked = { key: a!.key, until: this.now + 12 };
      this.audio.alarm();
      this.say(`Destroy ${a!.name}?`, a!.body ? warning(a!.body.def, this.on.mine(a!.body), this.world.sys.civ.stations.filter((s) => s.planet === a!.body!.def.id).length) : 'Everybody aboard would rather you did not. Press X again if you mean it.', true);
      return;
    }
    this.asked.key = '';
    this.aim = a; this.phase = 'charge'; this.t = 0; this.watch = false; this.far = this.around(a!, from); this.size = a!.radius;
    this.audio.doom();
    this.say(`The dish is filling. Target: ${a!.name}`, this.far ? 'It is a long way off. The beam knows a short cut. X again calls it off.' : 'X again calls it off.');
    if (a!.kind === 'world' || a!.kind === 'station') this.on.alarm(a!.body ? souls(a!.body.def) : 5000, a!.body ? this.world.sys.civ.stations.filter((s) => s.planet === a!.body!.def.id).length : 1);
  }
  cancel(why = 'You have called it off') {
    if (this.phase !== 'charge') return;
    this.phase = 'cool'; this.t = COOL * 0.6; this.watch = false; this.aim = null;
    this.say(why, 'Somebody on the gun deck breathes out.');
  }
  /** Which way the ship has to point for the shot, while there is one. */
  heading(moon: BattleMoon, out: THREE.Quaternion) { return this.aim && (this.phase === 'charge' || this.phase === 'burn') ? BattleMoon.heading(V().copy(this.aim.pos).sub(moon.muzzle()), moon.quat, out) : null; }

  /** Before the world is drawn. `moon` is null without one here. */
  update(dt: number, time: number, moon: BattleMoon | null, traffic: Traffic | null, foes: readonly Foe[]) {
    this.now += dt;
    this.shake *= Math.exp(-dt * 0.7);
    if (this.phase !== 'flash') this.glare *= Math.exp(-dt * 1.5);
    if (this.glare < 0.004) this.glare = 0;
    const cam = this.world.camPos;
    for (const r of this.rubble) r.update(this.deals.p.clock, time, cam);
    this.bursts = this.bursts.filter((b) => { b.update(dt, time); if (b.done) b.dispose(); return !b.done; });
    if (!moon) { if (this.busy && this.phase !== 'flash') { this.phase = 'idle'; this.aim = null; } if (this.phase !== 'flash') return; }
    const a = this.aim;
    if (this.phase === 'cool') { if ((this.t += dt) > COOL) this.phase = 'idle'; }
    if (moon) { moon.charge = this.phase === 'charge' ? this.full : 0; moon.shot = null; moon.alarm = this.busy ? 1 : 0; }
    if (!a) return;
    if (a.kind === 'ship' && a.id && this.phase === 'charge' && !foes.some((f) => f.id === a.id)) return this.cancel(`${a.name} is not there any more`);
    if (this.phase === 'charge' && moon) {
      const way = V().copy(a.pos).sub(moon.muzzle()), off = moon.aim().angleTo(way), S = this.shot;
      this.t = Math.min(this.t + dt, off < 0.05 ? S.charge : S.charge * 0.92);
      if (this.t > S.charge * 0.5 && !this.watch && this.t - dt <= S.charge * 0.5) this.watch = true;
      this.shake = Math.max(this.shake, 0.25 * smoothstep(0.5, 1, this.full));
      if (this.t >= S.charge) this.loose(moon);
    } else if (this.phase === 'burn' && moon) {
      this.t += dt;
      const S = this.shot, k = this.t / S.burn, power = smoothstep(0, 0.08, k) * (a.kind === 'world' ? 1 : 1 - smoothstep(0.86, 1, k)), from = moon.muzzle(), d = V().copy(a.pos).sub(from), far = d.length();
      // It lands on the near side.
      if (a.body) { const sun = V().copy(a.body.sunDir), l = d.divideScalar(far); this.spot.copy(a.pos).addScaledVector(l, -a.radius); if (a.kind === 'world') { this.spot.addScaledVector(sun, a.radius * 0.12).sub(a.pos).setLength(a.radius).add(a.pos); } }
      else this.spot.copy(a.pos);
      const reach = saturate(this.t / 0.7);
      if (this.far) {
        // Out of the dish and gone, a little way off; and out of nowhere at the other end.
        moon.shot = { to: V().copy(from).addScaledVector(moon.aim(), 150e3), power, reach: saturate(this.t / 0.35), away: true };
        const back = V().copy(this.spot).sub(a.pos).normalize(); if (!a.body) back.copy(from).sub(a.pos).normalize();
        (this.inn ??= new Arrival(this.world, EMBER)).update(time, V().copy(this.spot).addScaledVector(back, a.radius * 2.2).addScaledVector(V().set(0, 1, 0), a.radius * 1.1), this.spot, power, saturate((this.t - 0.3) / 0.4));
      } else moon.shot = { to: this.spot, power, reach };
      this.shake = Math.max(this.shake, 0.4 * power);
      if (reach >= 1 && a.body && a.kind === 'world') {
        this.burn ??= new Burn(this.world, a.body, this.spot, EMBER);
        this.burn.update(dt, time, saturate((k - 0.08) / 0.92), power);
        this.glare = Math.max(this.glare, 0.35 * smoothstep(0.86, 1, k) ** 2);
      }
      if (k >= 1) this.strike(a, traffic);
    } else if (this.phase === 'flash') {
      this.t += dt;
      // A quarter of a second of nothing to see, in which a good deal happens.
      if (this.t > 0.22) this.after(a);
    }
  }
  private loose(moon: BattleMoon) {
    this.phase = 'burn'; this.t = 0;
    this.audio.boom(600, 1);
    this.audio.shot('lance', 1, true);
    this.spot.copy(moon.muzzle());
  }
  private strike(a: Aim, traffic: Traffic | null) {
    this.audio.boom(600, 1);
    this.shake = 1;
    if (a.kind === 'world' || a.kind === 'station') { this.phase = 'flash'; this.t = 0; this.glare = 1; return; }
    if (a.kind === 'engine') {
      // Six of everything that matters, and one of the thing that matters most.
      for (let i = 0; i < 9 && this.doom.foes().length; i++) for (const f of [...this.doom.foes()]) this.doom.hurt(f.id, 1e9);
    } else {
      const near = (traffic?.contacts ?? []).filter((c) => c.faction !== -2 && c.pos.distanceTo(a.pos) < (a.id ? 1500 : 12e3) + c.radius);
      for (const c of near) traffic!.slay(c.id);
      this.say(near.length > 1 ? `${near.length} ships gone` : near.length ? `${a.name} is gone` : 'There was nobody there', near.length ? 'So is the part of space it was in, briefly.' : 'There is certainly nobody there now.');
      this.bursts.push(new Burst(this.world, a.pos, a.id ? clamp(a.radius * 7, 500, 9000) : 9000, FIRE, false));
    }
    this.rest();
  }
  private rest() { this.phase = 'cool'; this.t = 0; this.aim = null; this.burn?.dispose(); this.burn = null; this.inn?.dispose(); this.inn = null; }

  /** What the clerks would have to do, if there were any left. */
  private after(a: Aim) {
    const W = this.world, star = W.sys.star, here = encodeAddress(star), P = this.deals.p, at = a.pos.clone(), body = a.body, holder = W.sys.civ.faction?.id ?? -1;
    const over = body ? W.sys.civ.stations.filter((s) => s.planet === body.def.id) : [], keys = new Set(body ? [...over.map((s) => s.id), `p${body.def.id}`] : [a.key]);
    if (body) {
      losePlanet(star, body.def.id, P.clock, relicOf(star, body.def, souls(body.def)));
      if (souls(body.def) || over.length) outrage(body.def, holder).forEach((n, i) => this.deals.regard(i, n));
      else for (let i = 0; i < 5; i++) this.deals.regard(i, -4);
    } else { loseStation(star, a.key); for (let i = 0; i < 5; i++) this.deals.regard(i, i === (a.mark?.station?.def.faction ?? holder) ? -60 : -15); }
    const lost = this.deals.bereave(here, (k) => keys.has(k) || (!!body && k.startsWith(`c${body.def.id}-`)), (id) => id === body?.def.id), people = body ? souls(body.def) : 0;
    this.on.resettle();
    this.settle(true);
    this.bursts.push(new Burst(W, at, body ? body.def.radius * 1.02 : Math.max(a.radius * 2.4, 3000), body ? FIRE : EMBER, !!body));
    this.rest();
    this.say(`${a.name} is gone`, [people ? `About ${count(people)} people have stopped writing letters.` : body ? 'Nobody lived there. Several rocks have been inconvenienced.' : 'There was a gift shop.', lost.homes ? 'Your colony was on it.' : '', lost.jobs ? `${lost.jobs === 1 ? 'A contract has' : `${lost.jobs} contracts have`} lapsed, there being nowhere to deliver to.` : ''].filter(Boolean).join(' '), true);
    if (people || !body) this.on.wrong(a.mark?.station?.def.faction ?? holder);
    this.on.gone(a.name);
    this.on.save();
  }
  /** Where to stand to see a shot. True while there is one worth going outside for. */
  view(moon: BattleMoon | null, pos: THREE.Vector3, quat: THREE.Quaternion, up: THREE.Vector3): boolean {
    if (!this.watch || !moon) return false;
    if (this.phase !== 'cool' && this.aim) this.last.copy(this.aim.pos);
    else if (this.phase === 'cool' && this.t > COOL - 0.5) { this.watch = false; return false; }
    if (this.far && this.phase !== 'charge') {
      // Somebody left a camera there.
      const L = this.last, d = V().copy(moon.centre).sub(L).normalize(), s = V().copy(d).cross(V(0, 1, 0)).normalize(), at = V().copy(d).multiplyScalar(0.55).addScaledVector(s, 0.8).addScaledVector(V(0, 1, 0), 0.32).normalize();
      pos.copy(L).addScaledVector(at, Math.max(this.size * (this.phase === 'cool' ? 4.4 + this.t * 0.25 : 3.3), 1500));
      quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, L, V(0, 1, 0)));
      return true;
    }
    const c = moon.centre, dir = V().copy(this.last).sub(c), far = dir.length(); dir.divideScalar(far);
    const side = V().copy(dir).cross(up).normalize(), top = V().copy(side).cross(dir), look = V();
    pos.copy(c).addScaledVector(side, 24e3).addScaledVector(dir, -31e3).addScaledVector(top, 13e3);
    look.copy(this.last).addScaledVector(side, far * 0.02).sub(pos).normalize().lerp(V().copy(c).addScaledVector(dir, 26e3).sub(pos).normalize(), 0.42);
    quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), look, top));
    return true;
  }
  private last = V();
}
