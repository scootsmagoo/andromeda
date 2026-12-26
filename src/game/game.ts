import * as THREE from 'three';
import { clamp, damp, saturate, smoothstep } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { Android } from '../render/android';
import { Life } from '../render/life';
import { Monoliths } from '../render/monolith';
import type { PlanetBody } from '../render/planet';
import { Ship } from '../render/ship';
import { WarpFx } from '../render/warp';
import { Weather } from '../render/weather';
import type { World } from '../render/world';
import { FACTIONS, capitalStars } from '../universe/civ';
import { GALAXY_RADIUS, decodeAddress, distLy, encodeAddress, regionName, starsNear } from '../universe/galaxy';
import { speciesName } from '../universe/names';
import { TYPE_LABEL, generateSystem, starDescription } from '../universe/system';
import type { StarRef } from '../universe/types';
import { fmtDist } from '../ui/dom';
import { Hud, type Marker } from '../ui/hud';
import { GalaxyMap } from '../ui/map';
import { Desk, type Place, type Tab } from '../ui/desk';
import { Menus } from '../ui/menus';
import { Audio } from './audio';
import { Dealings, cr } from './dealings';
import { Flight, lookQuat, type Mark } from './flight';
import { DeckFooting, GroundFooting, type Footing } from './footing';
import { Input } from './input';
import { Locals, STATION_LABEL } from './locals';
import { loadSave, storeSave, type Discovery } from './save';
import { Walker } from './walker';

type Mode = 'title' | 'ship' | 'foot' | 'warp';
const V = () => new THREE.Vector3();
const STILL = new THREE.Vector3(), f1 = V(), f2 = V();

/** First stop: a temperate world with a moon, in the Ring of Fire. Found by search, same for everyone. */
export function findHome(): StarRef {
  const stars = starsNear([-20_500, 0, 25_800], 45).filter((s) => s.kind === 'G' || s.kind === 'F' || s.kind === 'K');
  let fallback = stars[0]!;
  for (const s of stars) {
    const ps = generateSystem(s).planets;
    const t = ps.find((p) => p.type === 'terran' && p.parent < 0 && p.radius > 5.2e5 && p.snowLine > 2150 && (p.flora?.trees ?? 0) > 0.7 && p.cities.length > 0);
    if (!t) continue;
    fallback = s;
    if (ps.some((p) => p.parent === t.id) && ps.some((p) => p.ring && p.id !== t.id) && ps.some((p) => p.type === 'exotic' || p.type === 'ocean')) return s;
  }
  return fallback;
}

export class Game {
  readonly save = loadSave();
  readonly input: Input;
  readonly audio = new Audio();
  readonly hud: Hud;
  readonly map: GalaxyMap;
  readonly menus: Menus;
  readonly desk: Desk;
  readonly deals: Dealings;
  readonly ship: Ship;
  readonly flight: Flight;
  readonly locals: Locals;
  readonly android: Android;
  private warpFx: WarpFx;
  private weather: Weather;
  walker: Walker | null = null;
  mode: Mode = 'title';
  paused = false;
  time = 0;
  /** The world whose life and monoliths are loaded. */
  private near: { body: PlanetBody; life: Life; stones: Monoliths } | null = null;
  private lamp = false;
  private camPos = V();
  private camQuat = new THREE.Quaternion();
  private chase = { quat: new THREE.Quaternion(), dist: 24, orbit: 0, tilt: 0 };
  private warpS = { t: 0, star: null as StarRef | null, loaded: false, planet: -1, odd: false };
  private scanT = -1;
  private scanned: { pos: () => THREE.Vector3; label: string; until: number; key: string }[] = [];
  private saidHello = new Set<string>();
  private fade = 0;
  private air = 0;
  private hidden = false;
  private talks = 0;
  private hitch = 0;
  private saved = 0;
  private lastRise = 0;

  constructor(readonly world: World, root: HTMLElement, canvas: HTMLElement) {
    this.input = new Input(canvas);
    this.hud = new Hud(root);
    this.ship = new Ship(world);
    this.flight = new Flight(world, this.ship.clearance);
    this.warpFx = new WarpFx(world);
    this.weather = new Weather(world);
    this.locals = new Locals(world);
    this.android = new Android(world);
    this.android.visible = false;
    this.audio.volume = this.save.volume;
    this.map = new GalaxyMap(world, root, {
      warp: (s) => this.beginWarp(s),
      close: () => this.closeMap(),
      bookmarks: () => this.save.places,
      hover: () => this.audio.blip(),
      select: () => this.audio.confirm(),
    });
    this.deals = new Dealings(this.save, (title, sub = '', bad = false) => {
      this.hud.toast(title, sub);
      if (this.desk?.isOpen) this.desk.tell(title, sub);
      if (bad) this.audio.deny();
      else this.audio.confirm();
    }, () => storeSave(this.save));
    this.desk = new Desk(root, this.deals, {
      places: () => this.places(),
      go: (key) => this.travel(key),
      mark: (key) => (this.flight.target = this.locals.marks.find((m) => m.key === key) ?? this.flight.target),
      warp: (n) => {
        const star = typeof n === 'string' ? decodeAddress(n) : n.star;
        this.closeDesk();
        if (star) this.leaveFor(star);
      },
      close: () => this.closeDesk(),
      blip: () => this.audio.blip(),
      grounded: () => (this.mode === 'foot' ? 'Board the ship first' : this.flight.mode === 'landing' && this.flight.berth ? 'The station has the ship' : null),
    });
    this.menus = new Menus(root, this.save, {
      start: (fresh) => this.start(fresh),
      resume: () => this.setPaused(false),
      change: (k, v) => {
        (this.save as unknown as Record<string, unknown>)[k] = v;
        if (k === 'volume') this.audio.volume = v as number;
        storeSave(this.save);
      },
      quality: (q) => {
        this.save.quality = q;
        this.persist();
        location.reload();
      },
    });
    this.input.onUnlock = () => {
      if (this.mode === 'ship' || this.mode === 'foot') this.setPaused(true);
    };
    this.wireFlight();
    const star = (this.save.address && decodeAddress(this.save.address)) || findHome();
    this.arrive(star, this.save.address ? this.save.planet : -1);
    this.hud.show(false);
    if (!this.save.places.length) {
      // Everybody knows where the big cities are.
      const from = this.world.sys.star.pos;
      this.save.places = capitalStars().sort((a, b) => distLy(a.star.pos, from) - distLy(b.star.pos, from)).map((c) => ({ name: c.star.name, address: encodeAddress(c.star), note: `Capital of ${c.faction.name.replace(/^The /, 'the ')}` }));
    }
  }

  private wireFlight() {
    this.flight.onEvent = (e) => {
      switch (e) {
        case 'landed': {
          this.audio.land(0.5);
          const b = this.flight.body;
          this.discover({ kind: 'world', name: b.def.name, where: `${TYPE_LABEL[b.def.type].toLowerCase()} at ${this.world.sys.star.name}` });
          const l = b.toLocal(this.flight.pos, V()).normalize(), town = b.terrain?.cityAt(l.x, l.y, l.z);
          if (town) this.discover({ kind: 'city', name: town.name, where: `${FACTIONS[town.faction]!.name}, ${b.def.name}` });
          this.done('land');
          this.moor();
          this.persist();
          break;
        }
        case 'docked': {
          this.audio.land(0.5);
          const s = this.flight.berth!.station;
          this.discover({ kind: 'station', name: s.def.name, where: `${STATION_LABEL[s.def.kind]}, ${FACTIONS[s.def.faction]!.name.replace(/^The /, 'the ')}` });
          this.done('land');
          this.done('dock');
          this.moor();
          break;
        }
        case 'takeoff': this.audio.gear(); this.deals.port = null; break;
        case 'pulse-on': this.audio.confirm(); this.done('pulse'); break;
        case 'pulse-off': this.audio.blip(); break;
        case 'arrived': this.greet(this.flight.target); break;
        case 'bump': this.audio.land(0.8); break;
        case 'pressure': this.hud.toast('Hull pressure rising', 'Nothing to land on below. The ship will not sink further.'); this.audio.deny(); break;
        case 'hot': this.hud.toast('Too close to the star', 'The ship is pulling away.'); this.audio.deny(); break;
        case 'horizon': this.fallIn(); break;
      }
    };
  }

  // ---- Title, pause, saving

  private start(fresh: boolean) {
    this.audio.unlock();
    this.audio.confirm();
    if (fresh) {
      const rng = new Rng((Math.random() * 2 ** 32) >>> 0);
      this.save.address = null;
      this.arrive(this.randomStar(rng, true), -1);
    }
    this.menus.title.hidden = true;
    this.mode = 'ship';
    this.input.enabled = true;
    this.input.lock();
    this.hud.show(true);
    this.chase.quat.copy(this.flight.quat);
    const s = this.world.sys.star;
    this.hud.announce(s.name, this.whose());
    this.persist();
  }

  /** What the banner says about a system. */
  private whose() {
    const s = this.world.sys, c = s.civ;
    const who = c.capital ? `Capital of ${c.faction!.name.replace(/^The /, 'the ')}` : c.faction ? `${c.strength > 0.6 ? '' : 'Edge of '}${c.faction.short} space` : 'Nobody lives here';
    return `${starDescription(s.star.kind)}, ${regionName(s.star.pos)}. ${who}.`;
  }

  setPaused(on: boolean) {
    if (this.mode === 'title' || this.map.isOpen || this.desk.isOpen) return;
    this.paused = on;
    this.input.enabled = !on;
    this.menus.showPause(on, this.save);
    if (on) this.input.unlock();
    else this.input.lock();
    this.audio.setMuted(on);
  }

  private persist() {
    this.save.address = encodeAddress(this.world.sys.star);
    this.save.planet = this.flight.body.def.id;
    storeSave(this.save);
  }

  private done(hint: string) {
    if (!this.save.hints.includes(hint)) this.save.hints.push(hint);
  }

  private discover(d: Discovery): boolean {
    if (this.save.log.some((x) => x.name === d.name && x.kind === d.kind)) return false;
    this.save.log.push(d);
    this.hud.toast(`${{ world: 'First footprint', creature: 'New creature', plant: 'New plant', star: 'New star', monolith: 'Monolith', city: 'New city', station: 'New station' }[d.kind]}: ${d.name}`, d.where);
    this.audio.discover();
    storeSave(this.save);
    return true;
  }

  // ---- Travel between stars

  private randomStar(rng: Rng, gentle: boolean): StarRef {
    for (let i = 0; i < 400; i++) {
      const r = GALAXY_RADIUS * (0.1 + 0.75 * Math.sqrt(rng.next())), a = rng.range(0, 6.283);
      const stars = starsNear([Math.cos(a) * r, rng.gauss() * 200, Math.sin(a) * r], 26, 40);
      for (const s of stars) {
        if (!gentle) return s;
        if (s.kind !== 'blackhole' && s.kind !== 'neutron' && generateSystem(s).planets.some((p) => p.type === 'terran' || p.type === 'ocean' || p.type === 'exotic')) return s;
      }
    }
    return findHome();
  }

  openMap() {
    if (this.mode === 'foot') {
      this.hud.toast('The galaxy map is in the ship', 'Press R to call it over.');
      this.audio.deny();
      return;
    }
    if (this.mode !== 'ship') return;
    this.input.unlock();
    this.input.enabled = false;
    this.hud.show(false);
    this.map.open(this.world.sys.star);
    this.audio.confirm();
  }
  private closeMap() {
    this.map.close();
    this.input.enabled = true;
    this.hud.show(!this.hidden);
    this.input.lock();
  }

  // ---- Getting about, and making a living

  private openDesk(tab: Tab) {
    if (this.mode !== 'ship' && this.mode !== 'foot') return;
    this.input.unlock();
    this.input.enabled = false;
    this.hud.show(false);
    this.desk.open(tab);
    this.done(tab === 'places' ? 'places' : 'trade');
    this.audio.confirm();
  }
  private closeDesk() {
    this.desk.close();
    this.input.enabled = true;
    this.hud.show(!this.hidden);
    this.input.lock();
    storeSave(this.save);
  }
  private places(): Place[] {
    const f = this.flight, at = this.focus();
    return this.locals.marks.map((m) => {
      const port = this.locals.portOf(m);
      return { key: m.key, name: m.name, kind: m.city || m.station ? `${m.kind}${m.city ? `, ${m.body.def.name}` : ''}` : m.kind, far: Math.max(0, at.distanceTo(m.pos) - m.radius), faction: port?.faction ?? -1, port, here: !!port && this.deals.port?.id === port.id, target: m === f.target };
    });
  }
  /** Hands the ship to the autopilot. */
  private travel(key: string) {
    const m = this.locals.marks.find((q) => q.key === key);
    if (!m) return;
    this.closeDesk();
    this.flight.target = m;
    this.flight.auto = true;
    this.hud.toast(`On the way to ${m.name}`, 'Touch the controls to take over.');
  }
  private leaveFor(star: StarRef) {
    if (this.flight.mode === 'landed') this.deals.port = null;
    this.flight.auto = false;
    this.beginWarp(star);
  }
  /** Looks up whose pad the ship is standing on. */
  private moor() {
    const f = this.flight;
    let port = null;
    if (f.berth) port = this.locals.ports.find((p) => p.key === f.berth!.station.def.id) ?? null;
    else {
      const b = f.body, l = b.toLocal(f.pos, V()).normalize(), town = b.terrain?.cityAt(l.x, l.y, l.z, 1.1);
      port = this.locals.ports.find((p) => p.key === (town ? `c${b.def.id}-${town.index}` : `p${b.def.id}`)) ?? null;
    }
    this.deals.berth(port);
  }

  beginWarp(star: StarRef, odd = false) {
    if (this.map.isOpen) this.map.close();
    if (star.seed === this.world.sys.star.seed && !odd) {
      this.closeMap();
      this.hud.toast('You are already here', 'Pick a different star.');
      return;
    }
    this.input.enabled = true;
    this.input.lock();
    this.mode = 'warp';
    this.done('warp');
    this.warpS = { t: 0, star, loaded: false, planet: -1, odd };
    this.flight.mode = 'fly';
    this.warpFx.start(new THREE.Color(...star.color));
    this.audio.warpCharge();
    this.hud.show(false);
  }

  /** Nothing comes back out of a black hole. Not where it went in, anyway. */
  private fallIn() {
    if (this.mode !== 'ship') return;
    const rng = new Rng(hash32(this.world.sys.star.seed, Math.floor(this.time)));
    this.beginWarp(this.randomStar(rng, false), true);
  }

  private stepWarp(dt: number) {
    const w = this.warpS, D = 8.5;
    // Hold in the tunnel until the new system has ground to show.
    if (!(w.loaded && w.t / D > 0.78 && this.world.pool.pending > 0 && this.hitch < 6)) w.t += dt;
    else this.hitch += dt;
    const p = saturate(w.t / D);
    if (p > 0.42 && !w.loaded) {
      w.loaded = true;
      this.hitch = 0;
      this.arrive(w.star!, -1);
      return;
    }
    this.flight.vel.set(0, 0, 0);
    if (p < 0.14) this.flight.pos.addScaledVector(V().set(0, 0, -1).applyQuaternion(this.flight.quat), p * 60_000 * dt);
    this.warpFx.update(dt, p);
    if (p >= 1) {
      this.warpFx.stop();
      this.mode = 'ship';
      this.audio.warpArrive();
      this.hud.show(!this.hidden);
      const s = this.world.sys.star;
      this.hud.announce(s.name, w.odd ? 'The black hole let you go. You are somewhere else now.' : this.whose(), 6);
      if (['blackhole', 'neutron', 'whitedwarf', 'giant', 'O'].includes(s.kind)) this.discover({ kind: 'star', name: s.name, where: starDescription(s.kind) });
      this.remember(s);
      this.persist();
    }
  }

  private remember(s: StarRef) {
    const address = encodeAddress(s);
    this.save.places = [{ name: s.name, address, note: starDescription(s.kind) }, ...this.save.places.filter((p) => p.address !== address)].slice(0, 30);
  }

  /** Load a system and hang the ship over one of its worlds. */
  arrive(star: StarRef, planet: number) {
    this.leaveBody();
    if (this.walker) this.walker = null;
    this.locals.leave();
    this.world.loadSystem(star);
    this.world.spinPlanets(this.time);
    this.locals.settle();
    this.flight.stations = this.locals.stations;
    this.deals.arrive(star, encodeAddress(star), this.locals.ports);
    this.locals.update(0, this.time, this.flight.pos, this.flight.vel, this.camPos);
    this.scanned = [];
    const ps = this.world.planets;
    const rank: Record<string, number> = { city: 9, terran: 6, exotic: 5.5, ocean: 5, desert: 3, toxic: 3, ice: 2.5, gas: 2.8, icegiant: 2.4, molten: 2, barren: 1 };
    const pick = ps[planet] ?? ps.filter((p) => p.def.parent < 0).sort((a, b) => (rank[b.def.type]! + (b.def.ring ? 1 : 0)) - (rank[a.def.type]! + (a.def.ring ? 1 : 0)))[0]!;
    const hole = star.kind === 'blackhole' && planet < 0;
    const S = pick.sunDir;
    const side = V().set(0, 1, 0).cross(S).normalize();
    if (hole) {
      // Stars like this are the reason you came.
      const pos = S.clone().multiplyScalar(-this.world.sys.starRadius * 34).add(V().set(0, this.world.sys.starRadius * 5, 0));
      this.flight.place(pos, V());
    } else {
      const out = S.clone().multiplyScalar(0.72).addScaledVector(side, 0.66).add(V().set(0, 0.2, 0)).normalize();
      const alt = pick.def.ring ? pick.def.ring.outer * 1.5 : pick.def.radius * (pick.giant ? 2.7 : 2.5);
      const pos = pick.pos.clone().addScaledVector(out, alt);
      // Aim a little to one side so the world hangs in view beside the ship.
      const look = pick.pos.clone().addScaledVector(side.clone().addScaledVector(out, -side.dot(out)).normalize(), -pick.def.radius * 0.5).add(V().set(0, pick.def.radius * 0.35, 0));
      this.flight.place(pos, look);
      this.flight.vel.setLength(800);
    }
    this.flight.target = this.locals.marks[pick.def.id]!;
    this.chase.quat.copy(this.flight.quat);
    this.chase.orbit = 0;
    this.fade = this.mode === 'title' ? 0 : 1;
    this.placeCamera(0);
    this.world.place(this.camPos, this.camQuat, this.flight.pos, 0);
  }

  private greet(m: Mark | null) {
    if (!m) return;
    if (m.station) this.hud.announce(m.name, `${m.kind}. Press L to dock.`);
    else if (m.city) this.hud.announce(m.name, `${m.kind}, ${m.body.def.name}`);
    else this.hud.announce(m.name, `${m.kind}. ${m.body.def.tagline}`);
    this.audio.discover();
    this.persist();
  }

  // ---- Ship

  private keysShared() {
    const i = this.input;
    if (i.pressed('KeyM')) this.openMap();
    if (i.pressed('KeyN')) this.openDesk('places');
    if (i.pressed('KeyB')) this.openDesk(this.deals.port ? 'market' : 'work');
    if (i.pressed('KeyF')) this.scan();
    if (i.pressed('KeyH')) {
      this.lamp = !this.lamp;
      this.audio.blip();
    }
    if (i.pressed('KeyU')) {
      this.hidden = !this.hidden;
      this.hud.show(!this.hidden);
    }
    if (i.pressed('Escape', 'KeyP')) this.setPaused(true);
  }

  private tell(why: string | null) {
    if (!why) return;
    this.hud.toast(why);
    this.audio.deny();
  }

  private stepShip(dt: number) {
    const i = this.input, f = this.flight;
    i.steer(dt, this.save.look);
    if (i.pressed('KeyX') && !this.deals.jettison()) this.tell('Nothing on board you would need to hide');
    if (i.pressed('KeyJ')) this.tell(f.togglePulse());
    if (i.pressed('KeyL')) {
      const was = f.mode;
      const why = f.toggleLanding();
      if (f.mode === 'landing' && was !== 'landing') {
        this.audio.gear();
        if (why) this.hud.toast(why);
        else if (f.berth) this.hud.toast(`${f.berth.station.def.name} has the ship`, this.locals.answer(f.berth.station.def.faction, f.berth.station.def.name, 0));
      } else this.tell(why);
    }
    if (i.pressed('KeyV')) this.ship.cockpit = !this.ship.cockpit;
    if (i.pressed('Tab')) {
      // Places with people first, nearest first, then empty worlds.
      const ps = this.locals.marks.filter((m) => !m.city || m.body === f.attached).map((m) => ({ m, d: m.pos.distanceTo(f.pos) + (this.locals.portOf(m) ? 0 : 1e14) })).sort((x, y) => x.d - y.d).map((x) => x.m);
      const k = f.target ? ps.indexOf(f.target) : -1;
      f.target = ps[(k + 1) % ps.length]!;
      this.audio.blip();
    }
    if (i.pressed('KeyT')) this.pickTarget();
    if (i.pressed('KeyG')) this.hail();
    if (i.pressed('KeyE')) {
      if (f.mode === 'landed') {
        this.stepOut();
        return;
      }
      this.tell('Land first, then step outside');
    }
    const steering = f.mode !== 'landed';
    f.update(dt, {
      x: steering ? i.stick.x : 0, y: steering ? i.stick.y * (this.save.invertY ? -1 : 1) : 0,
      roll: (i.held('KeyA', 'ArrowLeft') ? 1 : 0) - (i.held('KeyD', 'ArrowRight') ? 1 : 0),
      lift: (i.held('Space') ? 1 : 0) - (i.held('KeyC', 'ControlLeft') ? 1 : 0),
      throttleUp: i.held('KeyW', 'ArrowUp'), throttleDown: i.held('KeyS', 'ArrowDown'), boost: i.held('ShiftLeft', 'ShiftRight'),
    });
    this.keysShared();
  }

  private pickTarget() {
    let best: Mark | null = null, bd = 0.5;
    const f = V().set(0, 0, -1).applyQuaternion(this.camQuat);
    for (const p of this.locals.marks) {
      if (p.city && p.body !== this.flight.attached) continue;
      const d = V().copy(p.pos).sub(this.camPos);
      // Small things in front of a planet should win over the planet.
      const ang = f.angleTo(d) - Math.asin(Math.min(1, p.radius / d.length())) * 0.8 - (p.station || p.city ? 0.12 : 0);
      if (p.body === this.flight.attached && !p.city && !p.station && this.flight.clear < p.radius * 0.5) continue;
      if (ang < bd) {
        bd = ang;
        best = p;
      }
    }
    if (best) {
      this.flight.target = best;
      this.audio.confirm();
      this.done('target');
    } else this.tell('Nothing there to target');
  }

  private hail() {
    const h = this.locals.hailable(this.flight.pos, V().set(0, 0, -1).applyQuaternion(this.camQuat));
    if (!h) {
      this.tell('Nobody in range to hail');
      return;
    }
    if (h.contact) this.locals.traffic!.react(h.contact.id);
    this.audio.confirm();
    this.done('hail');
    this.hud.read(`${h.name}, ${h.kind.toLowerCase().replace(/^(compact|assembly|rustwake|choir|verdant)/, (m) => m[0]!.toUpperCase() + m.slice(1))}`, this.locals.answer(h.faction, h.name, this.talks++));
  }

  // ---- On foot

  private stepOut() {
    const b = this.flight.body, berth = this.flight.berth;
    const on: Footing = berth ? new DeckFooting(berth.station) : new GroundFooting(b, () => (this.locals.city && this.near?.body === b ? this.locals.city.layout : null));
    const w = this.walker = new Walker(on);
    w.third = this.save.third;
    const at = this.ship.ramp.clone().add(V().set(-3.5, 0, -1)).applyQuaternion(this.flight.quat).add(this.flight.pos);
    const look = V().set(-1, 0, -0.7).applyQuaternion(this.flight.quat);
    w.enter(at, look);
    this.locals.meet(on);
    w.onStep = () => {
      if (berth) return this.audio.step('rock');
      const g = b.def;
      const h = b.heightAt(w.pos.clone().normalize());
      this.audio.step(b.terrain && b.terrain.urban(...(w.pos.clone().normalize().toArray() as [number, number, number])) > 0.5 ? 'rock' : h > g.snowLine || g.type === 'ice' ? 'snow' : g.type === 'desert' || (g.ocean && h < 12) ? 'sand' : g.flora ? 'soft' : 'rock');
    };
    w.onLand = (v) => this.audio.land(v * 0.4);
    w.onJump = () => this.audio.jump();
    this.mode = 'foot';
    this.ship.cockpit = false;
    this.done('exit');
    this.persist();
  }

  private stepFoot(dt: number) {
    const i = this.input, w = this.walker!;
    const k = 0.0021 * this.save.look;
    w.update(dt, {
      lookX: i.dx * k + ((i.held('ArrowRight') ? 1 : 0) - (i.held('ArrowLeft') ? 1 : 0)) * dt * 1.8,
      lookY: (i.dy * k + ((i.held('ArrowDown') ? 1 : 0) - (i.held('ArrowUp') ? 1 : 0)) * dt * 1.2) * (this.save.invertY ? -1 : 1),
      x: (i.held('KeyD') ? 1 : 0) - (i.held('KeyA') ? 1 : 0), z: (i.held('KeyW') ? 1 : 0) - (i.held('KeyS') ? 1 : 0),
      sprint: i.held('ShiftLeft', 'ShiftRight'), jump: i.pressed('Space'), jet: i.held('Space'),
    });
    this.audio.jet(w.jetting);
    // The parked ship turns with the planet too, and keeps finishing any landing.
    this.flight.update(dt, { x: 0, y: 0, roll: 0, lift: 0, throttleUp: false, throttleDown: false, boost: false });
    const feet = w.world(V());
    const toShip = feet.distanceTo(this.flight.pos);
    const stone = this.near?.stones.nearest(feet);
    const who = this.locals.people?.nearest(feet, 2.8);
    if (i.pressed('KeyV')) {
      w.third = this.save.third = !w.third;
      storeSave(this.save);
    }
    if (i.pressed('KeyG')) {
      this.android.wave();
      this.done('wave');
    }
    if (i.pressed('KeyE')) {
      if (stone && stone.dist < 32 && !(toShip < 13)) this.readStone(stone.id);
      else if (who && toShip > 9) this.chat(who.id);
      else if (toShip < 15 && this.flight.mode === 'landed') this.board();
    }
    if (i.pressed('KeyR')) {
      if (w.on.station) this.hud.toast(toShip > 40 ? 'The ship is on its pad in the hall' : 'The ship is right here');
      else if (toShip > 40) {
        this.flight.parkNear(w.on.body!, w.pos.clone().add(V().set(0, 1, 0).cross(w.pos.clone().normalize()).normalize().multiplyScalar(30)));
        this.audio.confirm();
        this.hud.toast('The ship is on its way');
      } else this.hud.toast('The ship is right here');
    }
    this.keysShared();
  }

  private chat(id: number) {
    const said = this.locals.people!.talk(id, this.talks++);
    this.audio.blip();
    this.done('talk');
    // Now and then somebody knows the way to somewhere.
    const r = this.locals.rumour(), address = encodeAddress(r.star);
    if (this.talks % 4 === 0 && !this.save.places.some((p) => p.address === address)) {
      this.save.places.unshift({ name: r.star.name, address, note: `Capital of ${r.faction.name.replace(/^The /, 'the ')}` });
      storeSave(this.save);
      said.line = `If you want to see something, go to ${r.star.name}. ${r.faction.blurb} It is ${Math.round(distLy(r.star.pos, this.world.sys.star.pos)).toLocaleString('en-US')} light years, so pack lunch.`;
      this.hud.toast(`Saved in the galaxy map: ${r.star.name}`);
    }
    this.hud.read(said.name, said.line);
  }

  private board() {
    this.walker = null;
    this.locals.part();
    this.audio.jet(false);
    this.mode = 'ship';
    this.chase.quat.copy(this.flight.quat);
    this.audio.confirm();
    this.done('board');
  }

  private readStone(id: string) {
    const r = this.near!.stones.read(id);
    this.hud.read(r.title, r.text);
    this.audio.monolith();
    if (this.save.read.includes(id)) return;
    this.save.read.push(id);
    this.near!.stones.markRead([id]);
    const here = this.world.sys.star;
    this.discover({ kind: 'monolith', name: r.title, where: this.world.nearest.def.name });
    // Each stone gives up directions to somewhere odd.
    const rng = new Rng(hash32(here.seed, this.save.read.length));
    const near = starsNear(here.pos, 70).filter((s) => (s.kind === 'blackhole' || s.kind === 'neutron') && s.seed !== here.seed && !this.save.places.some((p) => p.address === encodeAddress(s)));
    if (near.length) {
      const s = rng.pick(near);
      this.save.places.unshift({ name: s.name, address: encodeAddress(s), note: `${starDescription(s.kind)}, from a monolith` });
      this.hud.toast(`The carving is a chart: ${s.name}`, `${starDescription(s.kind)}, ${distLy(s.pos, here.pos).toFixed(0)} light years away. Saved in the galaxy map.`);
    }
    storeSave(this.save);
  }

  private scan() {
    if (this.scanT >= 0) return;
    const b = this.world.nearest, p = this.focus();
    this.scanT = 0;
    this.audio.scan();
    this.done('scan');
    const alt = p.distanceTo(b.pos) - b.def.radius;
    if (alt > 40_000 || !this.near || b.giant) {
      const d = b.def;
      this.hud.toast(`${d.name}: ${TYPE_LABEL[d.type].toLowerCase()}`, `${Math.round(d.tempK - 273)} °C, gravity ${(d.gravity / 9.81).toFixed(2)} g. ${d.type === 'city' ? 'City lights from pole to pole.' : d.cities.length ? `${d.cities.length === 1 ? 'One city' : `${d.cities.length} cities`}.` : 'Uninhabited.'} ${d.creatures || (this.near?.body === b && this.near.life.kinds.length) ? 'Signs of life.' : d.flora ? 'Plants, nothing that moves.' : ''}`);
      return;
    }
    const until = this.time + 45;
    const stone = this.near.stones.nearest(p);
    if (stone) {
      const local = b.toLocal(stone.pos, V());
      this.scanned = this.scanned.filter((s) => s.key !== stone.id);
      this.scanned.push({ key: stone.id, pos: () => local.clone().applyQuaternion(b.quat).add(b.pos), label: stone.read ? 'Monolith, read' : 'Monolith', until: this.time + 240 });
    }
    const seen = this.near.life.nearby(p, 6);
    seen.forEach((c, k) => {
      const reach = c.dist < 9000;
      if (!reach) return;
      const local = b.toLocal(c.pos, V());
      this.scanned.push({ key: `c${this.time}${k}`, pos: () => local.clone().applyQuaternion(b.quat).add(b.pos), label: c.name, until: this.time + 9 });
      if (k < 3) this.discover({ kind: 'creature', name: c.name, where: `${c.note.replace(/\.$/, '')}. ${b.def.name}` });
    });
    if (b.def.flora && alt - Math.max(0, b.groundHeight(p)) < 400) {
      const rng = new Rng(b.def.flora.seed ^ 0xf10a);
      const names = [speciesName(rng), speciesName(rng)];
      const n = names.find((x) => !this.save.log.some((l) => l.name === x));
      if (n) this.discover({ kind: 'plant', name: n, where: b.def.name });
    }
    if (!stone && !seen.length && !b.def.flora) this.hud.toast('Scan complete', 'Rock, dust and quiet.');
    this.scanned = this.scanned.filter((s) => s.until > this.time && until > 0);
  }

  // ---- Per frame

  /** Where the player is: feet, or the ship. */
  private focus(): THREE.Vector3 {
    return this.walker ? this.walker.world(V()) : this.flight.pos;
  }

  private leaveBody() {
    this.near?.life.dispose();
    this.near?.stones.dispose();
    this.near = null;
    this.locals.part();
    this.locals.far();
    this.flight.city = null;
  }

  private tendBody(dt: number) {
    const f = this.focus();
    const b = this.world.findNearest(f);
    this.world.nearest = b;
    const alt = f.distanceTo(b.pos) - b.def.radius;
    if (this.near && (this.near.body !== b || alt > 120_000)) this.leaveBody();
    if (!this.near && !b.giant && alt < 80_000 && this.mode !== 'warp') {
      this.near = { body: b, life: new Life(this.world, b), stones: new Monoliths(this.world, b) };
      this.near.stones.markRead(this.save.read);
      this.locals.near(b);
      const c = this.locals.city!;
      this.flight.city = c.layout.empty ? null : c.layout;
    }
    this.locals.city?.update(dt, this.time, f);
    this.near?.life.update(dt, this.time, f);
    this.near?.stones.update(dt, this.time, f);
  }

  private placeCamera(dt: number) {
    const f = this.flight, cam = this.world.camera;
    let fov = 62;
    if (this.walker) {
      this.walker.camera(this.camPos, this.camQuat, dt);
      fov = 64 + this.walker.speed * 0.5;
    } else if (this.ship.cockpit) {
      this.camPos.copy(this.ship.eye).applyQuaternion(f.quat).add(f.pos);
      this.camQuat.copy(f.quat);
      fov = 62 + f.boost * 7 + f.pulse * 10;
    } else {
      const c = this.chase;
      if (dt === 0) c.quat.copy(f.quat);
      // The planet turns under the camera as well as the ship.
      c.quat.slerp(f.quat, damp(5.5, dt));
      const parked = f.mode === 'landed' || this.mode === 'title';
      c.orbit += ((parked ? this.input.stick.x * 2.4 + 0.5 : 0) - c.orbit) * damp(2, dt);
      c.tilt += ((parked ? 0.12 + this.input.stick.y * 0.35 : 0) - c.tilt) * damp(2, dt);
      c.dist += (22 + f.boost * 5 + f.pulse * 8 - c.dist) * damp(2.5, dt);
      const q = c.quat.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-c.tilt, -c.orbit, 0, 'YXZ')));
      const back = V().set(0, 5.2, c.dist).applyQuaternion(q);
      this.camPos.copy(f.pos).add(back);
      this.camQuat.copy(q);
      const b = f.body;
      if (!b.giant && this.camPos.distanceTo(b.pos) - b.def.radius < 12_000) {
        const g = b.groundHeight(this.camPos), low = Math.max(g, b.def.ocean ? 0 : -1e9) + 2.2 - (this.camPos.distanceTo(b.pos) - b.def.radius);
        if (low > 0) {
          this.camPos.addScaledVector(V().copy(this.camPos).sub(b.pos).normalize(), low);
          if (parked) lookQuat(f.pos.clone().sub(this.camPos).add(V().set(0, 3, 0).applyQuaternion(f.quat)), f.up(V()), this.camQuat);
        }
      }
      fov = 60 + f.boost * 9 + f.pulse * 14;
    }
    const sh = f.shake * (this.walker ? 0 : 1) + this.air * 0.12;
    if (sh > 0.002) {
      const n = (s: number) => Math.sin(this.time * 47 * s) * Math.sin(this.time * 31.7 * s + s * 9);
      this.camQuat.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(n(1) * sh * 0.016, n(1.31) * sh * 0.016, n(0.83) * sh * 0.02)));
    }
    cam.fov += (fov - cam.fov) * (dt === 0 ? 1 : damp(4, dt));
    cam.updateProjectionMatrix();
  }

  step(dt: number) {
    const i = this.input;
    if (this.map.isOpen) {
      this.time += dt;
      this.map.update(dt);
      this.map.draw();
      this.audio.update(dt, { mode: 'map', throttle: 0, boost: 0, pulse: 0, speed: 0, air: 0, wind: 0, water: 0, night: 0, life: 0 });
      i.endFrame();
      return;
    }
    if (this.desk.isOpen) {
      this.audio.update(dt, { mode: 'map', throttle: 0, boost: 0, pulse: 0, speed: 0, air: 0, wind: 0, water: 0, night: 0, life: 0 });
      i.endFrame();
      return;
    }
    if (this.paused) {
      if (i.pressed('Escape')) this.setPaused(false);
      i.endFrame();
      return;
    }
    this.time += dt;
    const w = this.world, f = this.flight;
    w.spinPlanets(this.time);
    f.carry();
    this.locals.update(dt, this.time, this.focus(), this.walker ? STILL : f.vel, this.camPos);
    if (this.mode === 'ship') this.stepShip(dt);
    else if (this.mode === 'foot') this.stepFoot(dt);
    else if (this.mode === 'warp') this.stepWarp(dt);
    else f.vel.set(0, 0, 0);
    if (this.map.isOpen || this.desk.isOpen) {
      i.endFrame();
      return;
    }
    if (this.mode === 'ship' || this.mode === 'foot') {
      this.deals.update(dt, { traffic: this.locals.traffic, pos: f.pos, flying: this.mode === 'ship' && f.mode === 'fly', pulsing: f.mode === 'pulse', settled: w.sys.civ.faction?.id ?? -1, watched: f.stationGap() < 60_000 || (!!f.attached && this.locals.ports.length > 0) });
      if ((this.saved += dt) > 20) {
        this.saved = 0;
        storeSave(this.save);
      }
    }

    this.tendBody(dt);
    const b = w.nearest;
    const dens = w.airDensity(f.pos);
    const rush = this.walker ? 0 : saturate((f.speed - 900) / 5000) * smoothstep(0.0004, 0.03, dens);
    this.air += (rush - this.air) * damp(2, dt);
    this.placeCamera(dt);
    const roofed = this.locals.stations.find((s) => s.pos.distanceToSquared(this.focus()) < 2000 * 2000);
    w.indoors += ((roofed?.sheltered(roofed.toLocal(this.focus(), V())) ? 1 : 0) - w.indoors) * (dt > 0 ? damp(2.5, dt) : 1);
    w.onFoot = !!this.walker;
    w.place(this.camPos, this.camQuat, this.focus(), dt);
    // Placed again now that the camera has settled, so nothing nearby lags a frame.
    for (const st of this.locals.stations) {
      st.guest = f.berth?.station === st ? st.toLocal(f.pos, V()) : null;
      st.update(0, this.time, this.camPos);
    }
    this.poseAndroid(dt);
    this.locals.people?.update(dt, this.time, this.focus(), this.camPos);

    const s = this.ship;
    s.group.position.copy(f.pos).sub(this.camPos);
    s.group.quaternion.copy(f.quat);
    s.gear = f.gear;
    const parked = f.mode === 'landed';
    s.throttle += ((parked ? 0 : f.mode === 'landing' || f.mode === 'takeoff' ? 0.45 : f.throttle) - s.throttle) * damp(4, dt);
    s.boost = f.boost;
    s.pulse = Math.max(f.pulse, this.mode === 'warp' ? 1 : 0);
    s.heat = this.air;
    const low = b.giant ? 0 : 1 - smoothstep(8, 45, f.clear);
    s.dust = (f.mode === 'landing' || f.mode === 'takeoff') ? low : 0;
    s.update(dt, this.time);
    this.lights();

    const eyeH = b.giant ? 1e9 : this.camPos.distanceTo(b.pos) - b.def.radius;
    this.weather.update(dt, this.time, b, eyeH < 9000 && (eyeH > 0 || !b.def.ocean) && this.mode !== 'warp' ? smoothstep(9000, 3000, eyeH) * (b.def.ocean && f.mode !== 'landed' && !this.walker ? 0.4 : 1) : 0);

    if (this.scanT >= 0) {
      this.scanT += dt;
      w.pipe.scan = this.scanT * (300 + this.scanT * 900);
      if (this.scanT > 1.7) {
        this.scanT = -1;
        w.pipe.scan = -1;
      }
    }
    this.fade += (1 - this.fade) * damp(1.4, dt);
    w.pipe.fade = this.fade;
    this.display();
    this.sound(dt, dens);
    w.draw();
    i.endFrame();
  }

  private poseAndroid(dt: number) {
    const w = this.walker, a = this.android;
    a.visible = !!w && w.third;
    if (!w) return;
    w.world(a.group.position).sub(this.camPos);
    w.stance(a.group.quaternion);
    a.update(dt, this.time, w.pose);
  }

  private lights() {
    const L = this.world.lamp;
    L.intensity = this.lamp ? (this.walker ? 260 : 9000) : 0;
    L.distance = this.walker ? 60 : 420;
    if (!this.lamp) return;
    if (this.walker) L.position.set(0.25, -0.2, 0).applyQuaternion(this.camQuat);
    else L.position.copy(this.ship.lampPos).applyQuaternion(this.flight.quat).add(this.ship.group.position);
    L.target.position.set(0, this.walker ? 0 : -0.16, -1).applyQuaternion(this.walker ? this.camQuat : this.flight.quat).multiplyScalar(20).add(L.position);
    L.target.updateMatrixWorld();
  }

  private sound(dt: number, dens: number) {
    const f = this.flight, b = this.world.nearest, p = this.focus();
    const alt = p.distanceTo(b.pos) - b.def.radius;
    const mu = p.clone().sub(b.pos).normalize().dot(b.sunDir);
    this.audio.update(dt, {
      mode: this.mode, throttle: this.ship.throttle, boost: f.boost, pulse: f.pulse, speed: f.speed, air: dens,
      wind: this.near ? dens * clamp(0.25 + (alt - 200) / 4000, 0.15, 0.8) : 0,
      water: b.def.ocean && alt < 60 ? 1 - smoothstep(4, 45, alt) : 0,
      night: alt < 50_000 ? 1 - smoothstep(-0.15, 0.1, mu) : 0,
      life: alt < 20_000 ? Math.max(this.near?.life.sound().calls ?? 0, b.def.flora ? 0.4 : 0) : 0,
    });
  }

  private display() {
    const h = this.hud, f = this.flight, b = this.world.nearest, d = b.def;
    if (this.mode === 'title' || this.mode === 'warp') return;
    const marks: Marker[] = [];
    if (this.walker) {
      const feet = this.focus();
      const toShip = feet.distanceTo(f.pos);
      const stone = this.near?.stones.nearest(feet);
      if (toShip > 14) marks.push({ key: 'ship', pos: f.pos.clone().add(f.up(V()).multiplyScalar(4)), label: 'Ship', kind: 'target', edge: true });
      h.setFlight(this.walker.speed, null, 0, false);
      const prompts: [string, string][] = [];
      const on = this.walker.on.station;
      if (on) {
        // The way to where everybody is.
        const door = on.toWorld(V().set(86 * on.side, 2, -4).add(on.offset), V());
        if (Math.abs(on.toLocal(feet, V()).sub(on.offset).x) < 66) marks.push({ key: 'hall', pos: door, label: 'Concourse', sub: 'Shops and people', kind: 'poi', edge: true });
      }
      (this.locals.people?.around(feet, 70, 6) ?? []).forEach((pos, k) => marks.push({ key: `who${k}`, pos, label: '', sub: '', kind: 'person' }));
      if (stone && stone.dist < 32) prompts.push(['E', 'Read the monolith']);
      else if (toShip > 9 && this.locals.people?.nearest(feet, 2.8)) prompts.push(['E', 'Talk']);
      else if (toShip < 15 && f.mode === 'landed') prompts.push(['E', 'Board the ship']);
      else if (toShip > 400 && !this.walker.on.station) prompts.push(['R', 'Call the ship']);
      if (this.deals.port) prompts.push(['B', 'Market and contracts']);
      h.setPrompts(prompts);
      h.setStick(0, 0, 'foot');
      h.setJet(this.walker.fuel);
    } else {
      const alt = f.clear;
      const hot = f.boost > 0.3 || f.mode === 'pulse';
      h.setFlight(f.speed, f.attached ? alt : null, f.mode === 'pulse' ? 1 : f.throttle, hot);
      h.setJet(null);
      h.setStick(this.input.stick.x, this.input.stick.y, f.mode === 'landed' ? 'none' : 'ship');
      const p: [string, string][] = [];
      const dock = this.locals.stations.find((s) => f.pos.distanceTo(s.pos) < s.radius + 9000);
      if (f.mode === 'landed') p.push(['E', 'Step outside'], ...(this.deals.port ? [['B', 'Market and contracts'] as [string, string]] : []), ['N', 'Places'], ['W', 'Take off']);
      else if (f.auto) p.push(['S', 'Take the controls']);
      else if (f.mode === 'landing') p.push(['W', 'Cancel landing']);
      else if (f.mode === 'pulse') p.push(['S', 'Drop out of pulse']);
      else if (f.mode === 'takeoff') p.length = 0;
      else if (dock) p.push(['L', `Dock at ${dock.def.name}`]);
      else if (!b.giant && f.attached && f.target?.city && f.target.body === b) p.push(['L', `Land at ${f.target.name}`]);
      else if (!b.giant && f.attached && (alt < 4000 || b.def.type === 'city')) p.push(['L', 'Land']);
      else if (f.target && !f.canPulse() && f.worthPulse(f.target)) p.push(['J', `Fly to ${f.target.name}`]);
      if (f.mode === 'fly' && !f.auto) p.push(['N', 'Places']);
      h.setPrompts(p);
      const space = alt > 25_000 || !f.attached;
      for (const m of f.berth && f.mode === 'landed' ? [] : this.locals.marks) {
        const t = m === f.target, far = m.pos.distanceTo(this.camPos);
        if (m.city) {
          // Towns show once you are over their world, on this side of it.
          const r = this.camPos.distanceTo(m.body.pos), R = m.body.def.radius;
          if (m.body !== f.attached && (m.body !== b || r > R * 6)) continue;
          if (far > Math.sqrt(Math.max(0, r * r - R * R)) + R * 0.12 || (far < 2500 && !t)) continue;
        } else if (m.station) {
          if ((!t && !space) || f.berth?.station === m.station) continue;
        } else {
          if (m.body === f.attached && !t && alt < d.radius) continue;
          if (!space && !t) continue;
          if (m.body === f.attached && alt < d.radius * 0.6) continue;
        }
        const port = this.locals.portOf(m), due = !!port && this.save.purse.jobs.some((j) => j.to.id === port.id);
        marks.push({ key: m.key, pos: m.pos, label: m.name, kind: t ? 'target' : due ? 'job' : m.station || m.city ? 'poi' : m.body.def.parent >= 0 ? 'moon' : '', css: port && !due ? FACTIONS[port.faction]?.css : undefined, edge: t || due, sub: due ? `Delivery, ${fmtDist(far - m.radius)}` : t || port ? `${m.kind}, ${fmtDist(far - m.radius)}` : undefined });
      }
      const ships = (f.berth && f.mode === 'landed' ? [] : this.locals.traffic?.contacts ?? []).map((c) => ({ c, far: c.pos.distanceTo(this.camPos) })).filter((x) => x.far < 9000 && x.far > x.c.radius * 2.5).sort((x, y) => x.far - y.far).filter((x) => x.c === this.deals.stop?.by || f1.set(0, 0, -1).applyQuaternion(this.camQuat).angleTo(f2.copy(x.c.pos).sub(this.camPos)) < 0.42).slice(0, 3);
      for (const { c } of ships) marks.push({ key: c.id, pos: c.pos, label: c.name, sub: c.cargo ? `${c.kind}, ${c.cargo}` : c.kind, kind: 'moon', css: c === this.deals.stop?.by ? '#ff8a70' : undefined });
      const rank = { target: 0, job: 1, poi: 2, '': 3, moon: 4, aim: 5, person: 5 };
      marks.sort((x, y) => rank[x.kind] - rank[y.kind]);
      if (space) marks.push({ key: 'star', pos: V(), label: this.world.sys.star.name, kind: '', sub: starDescription(this.world.sys.star.kind) });
      const aim = V().set(0, 0, -1).applyQuaternion(f.quat).multiplyScalar(4000).add(f.pos);
      if (!this.ship.cockpit && f.mode === 'fly') marks.push({ key: 'nose', pos: aim, label: '', sub: '', kind: 'aim' });
    }
    this.scanned = this.scanned.filter((s) => s.until > this.time);
    for (const s of this.scanned) marks.push({ key: s.key, pos: s.pos(), label: s.label, kind: 'poi', edge: s.label.startsWith('Monolith') && !!this.walker });
    h.setMarkers(marks, this.world.camera, this.camPos);

    const close = this.focus().distanceTo(b.pos) < d.radius * 3;
    const at = b.toLocal(this.focus(), V()), town = at.length() < d.radius + 6000 ? b.terrain?.cityAt(...(at.normalize().toArray() as [number, number, number]), 1.15) : null;
    const deck = f.berth && (f.mode === 'landed' || this.walker) ? f.berth.station.def : null;
    if (town && !this.saidHello.has(town.name)) {
      this.saidHello.add(town.name);
      this.lastRise = this.time;
      h.announce(town.name, `${FACTIONS[town.faction]!.short} city. ${FACTIONS[town.faction]!.blurb}`);
    }
    if (deck) h.setPlace(deck.name, `${STATION_LABEL[deck.kind]}, ${FACTIONS[deck.faction]!.name.replace(/^The /, 'the ')}`);
    else if (town) h.setPlace(town.name, `${d.name}, ${FACTIONS[town.faction]!.name.replace(/^The /, 'the ')}`);
    else h.setPlace(close ? d.name : this.world.sys.star.name, close ? TYPE_LABEL[d.type] : `${starDescription(this.world.sys.star.kind)}, ${this.world.sys.planets.length} worlds`);
    const D = this.deals, urgent = this.save.purse.jobs.filter((j) => j.due > 0).sort((x, y) => x.due - y.due)[0];
    const jobs = this.save.purse.jobs.length, hot = D.stop && D.exposed(this.world.sys.civ.faction?.id ?? -1) > 0;
    h.setPurse(cr(this.save.purse.credits), `Hold ${D.used} of ${D.room}${jobs ? `\n${jobs} ${jobs === 1 ? 'contract' : 'contracts'}` : ''}${urgent ? `, ${Math.max(0, Math.ceil((urgent.due - this.save.purse.clock) / 60))} min left` : ''}`, !!hot);
    h.setHint(D.stop ? `${D.stop.by.name} ${D.stop.left < 13 ? `is scanning the hold: ${Math.ceil(D.stop.left)}` : 'is coming alongside'}${hot ? '. J to run, X to dump it' : ''}` : this.hint());

    // Say hello once when dropping into a new sky.
    if (f.attached === b && !this.walker && f.clear < Math.max(b.atmoTop, 20_000) && !this.saidHello.has(d.name) && f.mode === 'fly' && this.time - this.lastRise > 6) {
      this.saidHello.add(d.name);
      this.lastRise = this.time;
      h.announce(d.name, `${TYPE_LABEL[d.type]}. ${d.tagline}`);
    }
  }

  /** One nudge at a time, only until you have done the thing once. */
  private hint(): string {
    const had = (k: string) => this.save.hints.includes(k);
    const f = this.flight;
    if (this.walker) {
      if (this.walker.on.station) return had('talk') ? '' : 'The long hall with the windows is through the side doors. Press E near someone to talk';
      if (this.locals.people && !had('talk') && this.locals.people.nearest(this.focus(), 25)) return 'Walk up to someone and press E to talk. V changes the view, G waves';
      if (!had('scan')) return 'Press F to scan. It names what lives here and points to the nearest monolith';
      if (!had('board')) return 'Wander as far as you like. R calls the ship when you want a lift';
      return '';
    }
    if (f.auto) return `Flying to ${f.target?.name ?? 'the target'}`;
    if (f.mode === 'landed' && this.deals.port && !had('trade')) return 'Press B to see the market and who is hiring';
    if (f.mode === 'landed') return had('exit') ? (had('warp') ? '' : 'Press M for the galaxy map, then pick another star') : 'Press E to step outside';
    if (f.berth) return 'Sit back. The station is bringing the ship in';
    if (!had('places') && f.mode === 'fly' && this.locals.ports.length) return 'Press N for a list of stations and cities. Pick one and the ship will take you there';
    if (!had('dock') && f.mode === 'fly' && this.locals.stations.some((s) => f.pos.distanceTo(s.pos) < s.radius + 9000)) return 'Press L and the station will bring you in';
    if (!had('land')) {
      if (f.body.giant) return 'This one has no ground. Press Tab to pick another world, then J to fly there';
      if (!f.attached && f.target && f.worthPulse(f.target) && f.pos.distanceTo(f.target.pos) > f.target.radius * 8) return f.mode === 'pulse' ? 'Hold on' : `Press J and the pulse drive will take you to ${f.target.name}`;
      if (!f.attached || f.clear > f.body.def.radius * 0.12) return f.mode === 'pulse' ? 'Hold on' : 'Point at the planet and hold W. You slow down by yourself as you get close';
      if (f.clear > 2500) return 'Keep descending';
      return f.mode === 'landing' ? 'Sit back. The ship is landing itself' : 'Press L and the ship will find good ground and land itself';
    }
    if (!had('dock') && f.mode === 'fly' && this.locals.stations.length && f.clear > 30_000) return 'Press N, pick a station, and the ship will take you there';
    if (!had('warp') && f.mode === 'fly' && f.clear > 30_000) return 'Press M for the galaxy map, then pick any star to warp there';
    return '';
  }
}
