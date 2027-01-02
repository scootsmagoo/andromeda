import { HUSH } from './hush';
import * as THREE from 'three';
import { CLAIM, tierName, unfit } from '../universe/colony';
import { Homestead } from './homestead';
import { Gazetteer } from './atlas';
import { Starbook } from './starbook';
import { Empire } from './empire';
import { Strangeness } from './strange';
import { RealmFooting, type Realm } from './strange/kit';
import { isStrange, type StrangeId } from '../universe/strange';
import { Gifts } from './strange/gifts';
import { hearsay, odds, rally } from './strange/word';
import { GiftHud } from '../ui/strange';
import { MADE, WILD, Wilds, isWild, wildStars, type WildBase, type WildId } from './wilds';
import { wildsay } from './wilds/word';
import { commonAt } from '../universe/wilds';
import { rollOf } from './steads/roll';
import { Nowhere } from './radio-nowhere';
import { Field, isSpot, type Ctx, type Room, type Sight } from './field';
import { Outfitting } from './outfit';
import { Pack } from './pack';
import type { Mount } from './ride';
import { Stall } from './stall';
import { Firefight } from './firefight';
import { FightScene } from '../render/guards';
import { Downtown } from './downtown';
import type { Trade } from '../universe/quarter';
import { clamp, damp, saturate, smoothstep } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { newFrame, spare, spent } from '../core/spare';
import { Android } from '../render/android';
import { Life } from '../render/life';
import { Monoliths } from '../render/monolith';
import type { PlanetBody } from '../render/planet';
import { Scuff, type Ground } from '../render/scuff';
import { buildCraft, craftPortrait, type PlayerCraft } from '../render/craft';
import type { Body } from '../render/ordnance';
import { armPortrait } from '../render/sidearms';
import { WarpFx } from '../render/warp';
import { Grapple } from '../render/grapple';
import { sky } from './shelter';
import { Weather, inTown } from '../render/weather';
import { Tracers } from '../render/tracers';
import type { World } from '../render/world';
import { FACTIONS, capitalStars } from '../universe/civ';
import { WARDS, isPrime, wardOf } from '../universe/capital';
import { MOONS } from '../universe/capital/moons/plan';
import { reignOf } from './capital/reign';
import { isMoon, moonId } from './capital/moons/spots';
import { knownFor } from '../universe/civic/known';
import { alarmed, souls } from '../universe/deathstar';
import type { FleetShip } from '../render/deep';
import { Legion } from './legion';
import { Pursuit } from './pursuit';
import { GALAXY_RADIUS, decodeAddress, distLy, encodeAddress, regionName, starsNear } from '../universe/galaxy';
import { speciesName } from '../universe/names';
import { GROUP, WORD, progress, sum, work, wordOf } from '../universe/finder';
import { explorable } from '../universe/sites';
import { FRAME, SMALL_ARM, slotHint } from '../universe/smallarms';
import { WEAPONS, modelOf, tooBig } from '../universe/arms';
import { KEEPER_LABEL, type KeeperRole } from '../universe/keepers';
import { typeLabel, generateSystem, starDescription } from '../universe/system';
import type { StarRef } from '../universe/types';
import { TRADE_NOTE, HAND, bunks } from '../universe/hands';
import { fmtDist, fmtSpeed } from '../ui/dom';
import { Hud, type Marker } from '../ui/hud';
import { GalaxyMap } from '../ui/map';
import { CityLayout } from '../universe/citylayout';
import { Beacons, type Beacon } from '../render/beacons';
import { Cars, modelName } from './cars';
import { RoadSense } from './roadsense';
import { Console, isTilde } from '../ui/console';
import { book } from '../ui/pressed';
import { morePages } from './pages';
import { Desk, type Place, type Story, type Tab, type Way } from '../ui/desk';
import type { AtlasHooks } from '../ui/atlas';
import { Compass, type Bearing } from '../ui/compass';
import { Menus } from '../ui/menus';
import { Proximity } from '../ui/proximity';
import { Talk } from '../ui/talk';
import { Sheet } from '../ui/sheet';
import { knotOf } from '../universe/capital';
import { doorOf } from './capital/guide/door';
import { seenOf } from './capital/guide/model';
import { WAYS, openPrime } from './capital/guide/ways';
import { openCity } from './steads/market';
import { Armed } from './armed';
import { fittings } from './fittings';
import { WantedView } from '../ui/wanted';
import { Touch } from './touch';
import { Touched } from './touched';
import { Audio } from './audio';
import { Cabin } from './cabin';
import { DeckPile, Ranks } from './deckfolk';
import { Bystanders } from './bystanders';
import { Law } from './law';
import { Boarding } from './boarding';
import { BITE, Breach, grip } from './breach';
import { Cheats } from './cheats';
import { Combat, type Foe } from './combat';
import { Gunnery } from './gunnery';
import { LINES } from '../render/traffic-war';
import { Command } from './command';
import { Counter } from './counter';
import { Dealings, cr } from './dealings';
import { Doom } from './doom';
import { Flight, berthing, lookQuat, type Mark } from './flight';
import { ShipCam } from './shipcam';
import { DeckFooting, GroundFooting, type Footing } from './footing';
import { Hail } from './hail';
import { Havoc, type Crash } from './havoc';
import { Hands } from './hands';
import { Input } from './input';
import { Locals, STATION_LABEL } from './locals';
import type { Contact } from '../render/traffic';
import { Saga } from './saga';
import { forget } from '../ui/rescue';
import { unlearn } from '../render/tier';
import { keeping, loadSave, storeSave, type Discovery } from './save';
import { Ruin } from './ruin';
import { MOON } from '../render/battlemoon';
import { reckon, restoreAll } from '../universe/lost';
import { annex, callBattle, freshWar, wage } from '../universe/war';
import { War } from './war';
import { FrontView } from '../ui/front';
import { Trouble } from './trouble';
import { sea } from './swimming';
import { ahead, turnedTo } from './nearest';
import { Garage } from './motor/garage';
import { Walker } from './walker';
import { Wayfinder } from './wayfind';

type Mode = 'title' | 'ship' | 'foot' | 'warp' | 'helm' | 'dead';
const V = () => new THREE.Vector3();
const ASIDE = new THREE.Vector3(0, 4e12, 0);
const STILL = new THREE.Vector3(), me0 = V(), f1 = V(), f2 = V(), fq = new THREE.Quaternion();

const pickOne = (l: readonly string[]) => l[Math.floor(Math.random() * l.length)]!;
/** What is said by a ship with grapples in it, and by one with a visitor in it. */
const HELD = ['Something has hold of us. It is you. Why is it you?', 'Those are grapples. People do not do that. That is a thing from films.', 'Let go of our ship. We are using it.', 'Has anybody got scissors? Very large scissors?', 'That had better buff out.'];
const BROKEN = ['They are through the door! It was a good door!', 'Everybody up! This is not the drill with the biscuits!', 'Visitors! The other kind!', 'To the corridor! Mind the wet floor!'];

/** First stop: a temperate world with a moon, in the Ring of Fire. Found by search, same for everyone. */
let homeStar: StarRef | null = null;
export const findHome = (): StarRef => (homeStar ??= seekHome());
function seekHome(): StarRef {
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
  /** The big gun, and what it has done. */
  readonly ruin: Ruin;
  readonly pursuit: Pursuit;
  readonly legion: Legion;
  private slew = new THREE.Quaternion();
  private white = document.createElement('div');
  /** What T picked last: a ship, or a place. */
  private pointed: 'foe' | 'mark' = 'mark';
  readonly input: Input;
  readonly audio = new Audio();
  readonly hud: Hud;
  readonly map: GalaxyMap;
  readonly menus: Menus;
  readonly desk: Desk;
  /** What is in the pack, put to use. */
  readonly outfit: Outfitting;
  readonly deals: Dealings;
  ship: PlayerCraft;
  readonly flight: Flight;
  readonly locals: Locals;
  readonly android: Android;
  readonly combat: Combat;
  readonly gunnery: Gunnery;
  readonly command: Command;
  readonly trouble: Trouble; readonly war: War;
  readonly doom: Doom;
  readonly talk: Talk; /** Somebody's own page over everything: see ui/sheet.ts. */ readonly sheet: Sheet;
  readonly counter: Counter;
  readonly radio: Hail;
  readonly armed: Armed;
  readonly others: Bystanders;
  readonly boarding: Boarding;
  readonly hands: Hands;
  readonly cabin: Cabin;
  readonly saga: Saga;
  readonly homes: Homestead;
  readonly downtown: Downtown;
  readonly pack: Pack;
  /** Everything to do on a world outside its towns. */
  readonly field: Field;
  /** What there is to find in this system, and the strip that points at it. */
  readonly atlas: Gazetteer;
  /** What the universe has mislaid. */
  readonly empire: Empire; readonly strange: Strangeness; readonly wild: Wilds; readonly gifts: Gifts; readonly nowhere: Nowhere;
  readonly book: Starbook;
  readonly compass: Compass;
  /** Everything done with bare hands. */ readonly touch: Touch;
  private outdoors: Ctx;
  readonly way: Wayfinder;
  readonly cheats: Cheats;
  readonly console: Console;
  readonly breach = new Breach();
  private grapple: Grapple;
  private scuff: Scuff;
  private deckUp = new THREE.Vector3();
  /** Whether the controls were live when the console opened. */
  private typing = false;
  /** Where the way back to the ship is, when that is a lock or a shuttle and not a stair. Deck axes. */
  private gate: THREE.Vector3 | null = null;
  /** The player's own ship, for anyone aiming at it. */
  private me: Body & { alive: boolean };
  /** Seconds since the ship was lost. */
  private gone = 0;
  private liftOpen = false;
  /** Who a hail would reach just now. */
  private glance: ReturnType<Locals['hailable']> = null;
  /** Distance to the ship picked out, and how fast it is shrinking. */
  private closing = { of: '', far: 0, t: 0, rate: 0 };
  private zone = '';
  private foes: Foe[] = [];
  private warpFx: WarpFx;
  private weather: Weather;
  walker: Walker | null = null;
  readonly cars: Cars;
  private road!: RoadSense;
  private beacons: Beacons;
  /** What could be got into from where the player stands. */
  private lift: ReturnType<Cars['near']> = null;
  mode: Mode = 'title';
  paused = false;
  time = this.save.time;
  /** The world whose life and monoliths are loaded. */
  private near: { body: PlanetBody; life: Life; stones: Monoliths } | null = null;
  private lamp = false;
  private camPos = V();
  private camQuat = new THREE.Quaternion();
  private chase = new ShipCam();
  private warpS = { t: 0, star: null as StarRef | null, hop: null as Mark | null, loaded: false, planet: -1, odd: false, back: 'ship' as Mode };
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
  /** What the crew last saw, to have something to say about it. */
  private seen = { kills: 0, prizes: 0, hull: 1, engine: false };

  constructor(readonly world: World, root: HTMLElement, canvas: HTMLElement) {
    this.input = new Input(canvas);
    this.hud = new Hud(root);
    this.cars = new Cars(world);
    this.ship = buildCraft(world, this.save.purse.ship);
    this.flight = new Flight(world);
    this.warpFx = new WarpFx(world);
    this.beacons = new Beacons(world);
    this.weather = new Weather(world);
    this.locals = new Locals(world);
    this.android = new Android(world);
    this.android.visible = false;
    this.audio.volume = this.save.volume;
    this.map = new GalaxyMap(world, root, {
      warp: (s) => this.beginWarp(s),
      close: () => this.closeMap(),
      battles: () => this.war.clashes.map((c) => ({ star: c.star, title: `Battle for ${c.at.city.name}`, note: c.ly ? `${c.star.name}, ${Math.round(c.ly).toLocaleString('en-US')} light years` : 'In this system', css: '#ff9a84' })),
      bookmarks: () => this.save.places,
      wild: (s, sys) => { const all = WILD.map((d) => d.id).filter((id) => MADE(id) && this.wild.open(id)); if (!s) return all; const got = new Set<WildId>(commonAt(s, findHome())); for (const [id, at] of wildStars(findHome())) if (at.seed === s.seed) got.add(id); if ((sys ?? generateSystem(s)).planets.some((p) => (p.type === 'gas' || p.type === 'icegiant') && !p.rubble)) got.add('deep'); return all.filter((id) => got.has(id)); },
      hover: () => this.audio.blip(),
      select: () => this.audio.confirm(),
    });
    this.deals = new Dealings(this.save, (title, sub = '', bad = false) => {
      this.hud.toast(title, sub);
      if (this.desk?.isOpen) this.desk.tell(title, sub);
      if (bad) this.audio.deny();
      else this.audio.confirm();
    }, () => storeSave(this.save));
    const say = (title: string, sub = '', bad = false) => {
      this.hud.toast(title, sub);
      if (bad) this.audio.alarm();
      else this.audio.confirm();
    };
    this.combat = new Combat(world, this.deals, this.audio);
    reckon(this.save.purse.lost ??= {}); wage(this.save.purse.war ??= freshWar(), () => this.save.purse.clock);
    this.command = new Command(world, this.deals, this.combat, this.audio, say);
    this.trouble = new Trouble(world, this.deals, say);
    this.war = new War(this.deals, {
      star: () => world.sys.star, sys: () => world.sys, say, announce: (t, s = '', secs) => this.hud.announce(t, s, secs), store: () => storeSave(this.save), changed: () => this.owned(), cheer: (won) => (won ? this.audio.discover() : this.audio.alarm()),
    });
    this.empire = new Empire(this.deals, this.war, {
      fans: () => this.save.fans, parade: () => this.save.strange.parade, ousted: () => { const e = (this.save.life.reign as { end?: string } | undefined)?.end; return e === 'free' || e === 'usurped'; }, whose: () => (this.mode === 'warp' || this.mode === 'title' ? -1 : world.sys.civ.faction?.id ?? -1), store: () => storeSave(this.save), say,
      quiet: () => !this.talk.isOpen && !this.strange.inside && !this.saga.vault?.inside && !this.combat.foe?.hostile && !this.armed.fight?.alarmed && !this.law.martial && this.fade > 0.9 && !this.slate && !this.wild.bare,
      shout: (n, l) => this.hud.shout(n, l), loose: () => { const t = this.locals.traffic, f = this.flight; return t && this.mode === 'ship' && f.mode === 'fly' && f.clear > 6000 && f.stationGap() > 8000 ? { pos: f.pos, traffic: t } : null; },
    });
    this.trouble.onTaken = (by) => { annex(world.sys, by); this.owned(); }; this.trouble.onServed = (to, size) => this.war.served(to, size);
    this.doom = new Doom(world, this.deals, this.audio, say);
    this.ruin = new Ruin(world, this.deals, this.doom, this.audio, say, {
      resettle: () => this.resettle(),
      mine: (b) => this.homes.upon(b)?.name ?? (this.legion.holds(encodeAddress(this.world.sys.star), `p${b.def.id}`) ? 'your garrison' : null),
      gone: () => this.saga.moved(),
      save: () => this.persist(),
      alarm: (people, stations) => this.alarm(people, stations),
      wrong: (faction) => this.pursuit.wrong(faction < 0 ? this.passing() : faction),
    });
    keeping.lost = (t, w) => this.hud.toast(t, w);
    this.pursuit = new Pursuit(this.deals, (t, s) => this.hud.toast(t, s), (who, line) => this.hud.shout(who, line));
    this.legion = new Legion(this.deals, (t, s) => this.hud.toast(t, s), (who, line) => this.hud.shout(who, line));
    Object.assign(this.white.style, { position: 'absolute', inset: '0', background: '#fff', opacity: '0', pointerEvents: 'none' });
    this.hud.root.parentElement!.insertBefore(this.white, this.hud.root);
    this.talk = new Talk(root);
    this.sheet = new Sheet(root, { opened: () => { this.hud.setMenu('', null); this.liftOpen = false; this.input.unlock(); this.input.enabled = false; this.hud.show(false); }, closed: () => { this.input.enabled = true; this.hud.show(!this.hidden); this.input.lock(); storeSave(this.save); } });
    this.counter = new Counter(this.deals, this.talk, {
      trade: (tab, role) => {
        if (!this.deals.port && this.homes.at(this.focus(), 0)) return this.hud.toast('Your ship is too far away to load', 'Press R to call it here.');
        this.openDesk(tab, role);
      },
      look: () => ({ hurt: false, armed: this.armed.status.name, ship: modelOf(this.save.purse.ship).name }),
      done: () => storeSave(this.save),
    });
    this.radio = new Hail(this.deals, this.talk, {
      traffic: () => this.locals.traffic,
      line: (c) => { const h = this.talks % 4 === 3 ? this.word(this.talks >> 2) : null; if (h) { this.talks++; return h; } return this.locals.answer(c.faction, c.name, this.talks++); },
      stopped: (c, guest) => this.boarding.expect(c, guest),
      release: (c) => this.boarding.release(c),
      approach: (c) => { if (this.flight.tail !== c) { this.flight.tail = null; this.goBeside(c); } },
      dared: (c, line) => this.hud.shout(c.title || c.name, line),
      end: () => this.audio.blip(),
    });
    this.armed = new Armed(world, this.audio, this.android, () => this.save.purse);
    this.others = this.armed.others = new Bystanders(world, {
      around: () => (this.walker?.on.station ? { life: null, people: this.locals.people, pile: this.deckPile, ranks: this.aboard ? this.ranks : null } : { life: this.near?.life ?? null, people: this.walker ? this.locals.people : null, pile: this.cars.pile }),
      onHit: (down, head) => this.armed.fight?.onHit(head ? 'head' : 'body', down, null),
      // Nobody fines the captain aboard their own ship.
      onPerson: (down) => { if (!this.aboard) this.road.gun(down); if (down) this.audio.scream(0.7, Math.random() * 99); },
      onSever: (what, far) => this.armed.sever(what, 1 / (1 + far / 14)),
      onFlop: (far, speed) => this.audio.flop(1 / (1 + far / 14), speed),
      onSplash: (k, rgb) => this.hud.splash(k, rgb),
      onGame: (name, size) => { if (size > 2.5) this.hud.toast(`Killed: ${name}`); },
      onThump: (at, speed) => { const w = this.walker; if (w) this.audio.thump(1 / (1 + at.distanceTo(w.pos) / 14), speed); },
      onMaul: (damage, dir, shove) => { if (this.mode !== 'foot' || this.cars.at) return; this.bruise(damage); this.armed.struck(dir.clone().negate(), damage); this.walker?.shove(dir.clone().multiplyScalar(shove), saturate(shove / 14)); this.audio.crash(0.4, 1, true); },
    });
    this.others.listen({ life: null, people: null, pile: this.deckPile });
    for (const e of [this.deckPile.elbows, this.cars.pile.elbows]) { e.onWord = (f, line) => this.outdoors.shout(this.locals.people?.talk(f.seed, 0).name ?? 'Somebody', line); e.onRam = (_f, v) => { this.audio.crash(0.12 + v * 0.01, 1, true); }; }
    this.ranks = new Ranks(() => this.command.ship?.ranks() ?? null, (down, head, wet) => { this.armed.fight?.onHit(head ? 'head' : 'body', down, null); if (down) this.audio.scream(0.7, Math.random() * 99); if (wet) this.others.spill(wet); });
    this.armed.onSplash = (k, rgb) => this.hud.splash(k, rgb);
    Tracers.gore = this.save.gore !== false;
    this.boarding = new Boarding(world, this.deals, this.locals, this.armed, this.audio, say);
    this.boarding.walker = () => this.walker;
    this.boarding.onLine = (name, text) => this.hud.shout(name, text);
    this.boarding.onFall = () => this.fall();
    this.hands = new Hands(this.deals, this.talk, {
      bark: (name, line) => this.hud.shout(name, line),
      tell: (title, sub) => { this.hud.toast(title, sub); this.audio.confirm(); storeSave(this.save); },
      changed: () => this.muster(),
      chapter: () => this.saga.stage,
      home: () => this.cabin.inside,
    });
    this.cabin = new Cabin(world, this.hands);
    this.saga = new Saga(world, this.save, this.deals, this.locals, this.doom, this.talk, {
      say,
      read: (title, text) => this.hud.read(title, text),
      announce: (title, sub, secs) => this.hud.announce(title, sub, secs),
      chime: () => this.audio.discover(),
      save: () => storeSave(this.save),
      changed: () => { if (this.saga.goal()?.star?.seed === world.sys.star.seed) this.flight.target = this.locals.marks.find((m) => m.key === this.saga.goal()!.key) ?? this.flight.target; },
    });
    this.saga.hull = () => ({ radius: this.ship.radius, clearance: this.ship.clearance });
    this.homes = new Homestead(world, this.deals, this.locals, this.combat, say, {
      meet: () => { if (this.walker?.on.body) this.locals.meet(this.walker.on); },
      announce: (title, sub, secs) => this.hud.announce(title, sub, secs),
      ship: () => ({ pos: this.flight.pos, parked: this.flight.mode === 'landed', radius: this.ship.radius }),
      changed: () => storeSave(this.save),
      chime: () => this.audio.discover(),
    });
    this.road = new RoadSense(this.cars, {
      scene: () => ({
        feet: this.walker && !this.cars.at ? this.walker.pos : null, folk: this.locals.people?.folk ?? [], audio: this.audio,
        blocks: (add) => {
          const f = this.flight, b = this.walker?.on.body, r = this.ship.radius;
          if (!b) return;
          if (f.mode === 'landed' && !f.berth) { const q = b.quat.clone().invert(); add(b.toLocal(f.pos, V()), V().set(1, 0, 0).applyQuaternion(f.quat).applyQuaternion(q), V().set(0, 0, 1).applyQuaternion(f.quat).applyQuaternion(q), r * 0.42, -this.ship.clearance, r * 0.3, r * 0.86, true); }
          if (this.locals.bazaar?.body === b) this.locals.bazaar.boxes(add);
        },
      }),
      toast: (t, s) => this.hud.toast(t, s), tell: (t) => this.tell(t),
      hurt: (n) => this.bruise(n),
      shove: (v, hard) => this.walker?.shove(v, hard), eject: () => { if (this.cars.at) this.getOut(); },
      purse: () => this.save.purse.credits, pay: (n) => { this.deals.earn(-n); storeSave(this.save); }, crime: (what) => this.law.street(what, this.outdoors.near),
    });
    this.downtown = new Downtown(world, this.deals, this.locals, this.talk, {
      say, read: (name, text) => this.hud.read(name, text), announce: (title, sub, secs) => this.hud.announce(title, sub, secs),
      chime: () => this.audio.discover(), blip: () => this.audio.blip(), save: () => storeSave(this.save),
      mend: () => { const k = this.armed.kit, hurt = k.hull < FRAME.hull; k.hull = FRAME.hull; return hurt; },
      dress: () => { this.android.dress(this.save.purse.town.scarf, this.save.purse.town.coat); if (this.law.warrant && this.law.dressed()) say('Nobody here will know you in that', 'Until you are caught at something else.'); },
      bring: (pos, fwd) => { const on = this.walker?.on; if (on?.body && this.locals.city?.traffic) this.cars.bring(on, this.locals.city, pos, fwd); },
      gossip: (seed) => this.road.gossip(seed), odd: () => this.word(this.drinks++),
      town: () => {
        const b = this.near!.body, at = this.focus(), c = this.locals.marks.filter((m) => m.key[0] === 'c' && m.body === b && m.city).sort((x, y) => x.pos.distanceTo(at) - y.pos.distanceTo(at))[0];
        return { star: encodeAddress(world.sys.star), key: c?.key ?? `p${b.def.id}`, name: c?.name ?? b.def.name };
      },
    });
    this.pack = new Pack(() => this.save.purse, { earn: (n) => this.deals.earn(n), arm: (id) => this.armed.take(id) });
    const g = this;
    this.outdoors = {
      talk: this.talk, sheet: this.sheet, travel: (k, how, star) => { this.sheet.close(); this.travel(k, how, star); }, crew: this.hands, around: (m) => this.field.around(m),
      time: 0, dt: 0, cam: this.camPos, look: V(), feet: null, near: V(), walker: null, free: false, input: this.input, world, audio: this.audio, armed: this.armed, deals: this.deals, pack: this.pack,
      say, read: (t, x) => this.hud.read(t, x), announce: (t, s = '', secs) => this.hud.announce(t, s, secs), shout: (n, l) => this.hud.shout(n, l),
      hurt: (n) => this.bruise(n), shove: (v, hard) => this.walker?.shove(v, hard), shake: (k) => { this.armed.shake = Math.min(1.5, this.armed.shake + k); }, fall: () => this.fall(),
      rest: (secs, awake) => { this.save.time = this.time += secs; if (!awake) this.fade = 0; },
      enter: (r, s) => { this.hud.settle(); this.field.enter(r, s); }, leave: (to) => this.field.leave(to), get room() { return g.field.inside; }, get radio() { return g.save.radio; }, get quarry() { return g.field.quarry; }, get touch() { return g.touch; }, get riding() { return g.mount; }, get mates() { return g.cabin.mates; }, craft: { get group() { return g.ship.group; }, pos: this.flight.pos, quat: this.flight.quat, get radius() { return g.ship.radius; }, get clear() { return g.ship.clearance; }, get door() { return g.ship.ramp; }, get parked() { return g.flight.mode === 'landed' && !g.flight.berth; } }, ride: (m) => this.getOn(m), dismount: () => this.dismount(), aloft: (at, look) => { this.board(); if (this.mode === 'foot') this.board(); if (this.mode !== 'ship') return; const f = this.flight; this.cast(); this.leaveBody(); f.mode = 'fly'; f.berth = null; f.target = null; f.place(at, look); f.vel.set(0, 0, 0); f.throttle = 0; this.fade = 0; },
      get city() { const C = g.locals.city; return C && g.near?.body === C.body && !C.layout.empty ? C : null; }, get people() { return g.walker?.on.body ? g.locals.people : null; }, get cars() { return g.cars; }, law: this.law, war: this.war, get havoc() { return g.havoc; }, get ships() { return g.locals.traffic; },
      get bound() { return g.way.way; }, get life() { return g.near?.life ?? null; }, get parked() { const b = g.near?.body; return b && g.flight.mode === 'landed' ? b.toLocal(g.flight.pos, V()) : null; }, get home() { const b = g.near?.body, h = b && g.homes.upon(b); return h ? V().set(...h.dir).multiplyScalar(b.def.radius + h.h) : null; }, get star() { return encodeAddress(world.sys.star); },
      party: (at) => this.cabin.allies(at), has: (s, w) => this.field.has(s, w), done: (s, w) => this.field.done(s, w),
      found: (s, note) => { if (!this.field.has(s, 'been')) { this.field.done(s, 'seen'); this.field.done(s, 'been'); this.discover({ kind: 'site', name: s.name, where: `${note}. ${this.world.nearest.def.name}` }); } },
      loot: (s, t, salt, title) => this.field.loot(s, t, salt, title),
      steads: () => (this.near ? rollOf(this.near.body).near(this.outdoors.near) : []),
      bag: <T extends object>(n: string, fresh: () => T) => { const L = this.save.life, o = L[n]; return (typeof o === 'object' && o !== null && !Array.isArray(o) ? o : (L[n] = fresh())) as T; }, keep: () => storeSave(this.save),
      housed: (b, s, name) => { const S = this.save, star = encodeAddress(this.world.sys.star), key = this.atlas.mark(b, s).key, what = 'Your house', world = b.def.name; S.pins = [{ star, system: this.world.sys.star.name, key, name, what, world }, ...S.pins.filter((p) => p.star !== star || (p.key !== key && (p.what !== what || p.world !== world)))].slice(0, 30); storeSave(S); },
      get snug() { return g.field.snug; }, get past() { return g.save; },
    };
    WAYS.at = { c: this.outdoors, go: (k, how, star) => this.travel(k, how, star), mark: (at, name) => this.way.send(at, name), land: (b, at, name) => this.cab(b, at, name), streets: () => this.openTown(), galaxy: () => this.openMap(), places: () => this.openDesk('places'), stuck: () => (this.mode === 'warp' || this.mode === 'dead' ? 'You cannot travel just now' : this.saga.vault?.inside ? 'You cannot travel from inside the Engine. Go back to your ship first' : null) };
    this.touch = new Touch(this.outdoors, new Touched(() => this.save.purse.field, () => this.save.purse.clock, () => storeSave(this.save)), {
      walker: () => (this.mode === 'foot' && !this.strange.inside && !this.cars.at && !this.mount ? this.walker : null), force: (t, l) => this.hud.setForce(t, l), pay: (n) => { this.deals.earn(-n); storeSave(this.save); },
      layout: () => (this.near && this.locals.city && this.locals.city.body === this.near.body && !this.locals.city.layout.empty ? this.locals.city.layout : null),
      person: (at, r) => { const P = this.locals.people, q = P?.nearest(at, r); return q ? { line: (said) => this.outdoors.shout(P!.talk(q.id, 0).name, said) } : null; },
    });
    this.strange = new Strangeness(world, this.outdoors, {
      home: findHome, save: () => this.save.strange, stored: () => storeSave(this.save), member: () => this.save.fans.on,
      into: (r) => this.crossOver(r), out: () => this.crossBack(),
      put: (p, f) => { const w = this.walker, q = w?.on.quat; if (!w || !q || !w.on.round) return; w.enter(p.clone().applyQuaternion(q).add(w.on.pos), f.clone().applyQuaternion(q)); w.pos.copy(p); }, dark: () => { this.fade = 0; },
      gift: (d) => { this.hud.announce('Put right', d.name, 5); this.gifts.won(d.id); },
      found: (d) => this.discover({ kind: 'site', name: d.name, where: `${d.what} ${this.world.sys.star.name}` }),
    });
    this.wild = new Wilds(world, Object.defineProperties({
      input: this.input, world, audio: this.audio, deals: this.deals, pack: this.pack, talk: this.talk, crew: this.hands, cam: this.camPos, look: this.outdoors.look, flight: this.flight, combat: this.combat, ord: this.combat.ord,
      say, read: this.outdoors.read, announce: this.outdoors.announce, shout: this.outdoors.shout, shake: (k: number) => { this.combat.shake = Math.min(1.5, this.combat.shake + k); },
      hurt: (n: number, from: THREE.Vector3) => { if (this.mode === 'ship' || this.cabin.inside) this.strikeMe(n, V().copy(this.flight.pos).add(V().copy(from).sub(this.flight.pos).setLength(this.ship.radius * 0.8))); },
      pay: (n: number, why: string) => { this.deals.earn(n); this.hud.toast(cr(n), why); storeSave(this.save); },
      put: (pos: THREE.Vector3, look: THREE.Vector3, speed = 0, dark = false, up?: THREE.Vector3) => { const f = this.flight; f.place(pos.clone(), look.clone(), up); f.vel.set(0, 0, -speed).applyQuaternion(f.quat); f.throttle = speed ? Math.min(1, speed / 600) : 0; f.auto = false; f.tail = null; this.chase.quat.copy(f.quat); if (dark) this.fade = 0; },
      jump: (star: StarRef, id?: WildId, through?: boolean) => this.elsewhere(star, id, through), point: (m: Mark | null) => { this.flight.target = m; },
      member: () => this.save.fans.on,
    }, {
      reign: { get: () => reignOf(this.outdoors) }, me: { get: () => this.me }, time: { get: () => this.time }, dt: { get: () => this.tick }, here: { get: () => (this.riding ? this.command.ship!.pos : this.flight.pos) }, flying: { get: () => this.mode === 'ship' && this.flight.mode === 'fly' && !this.talk.isOpen && !this.cabin.inside },
      traffic: { get: () => this.locals.traffic }, group: { get: () => this.ship.group }, foes: { get: () => this.foes.filter((o) => o.hostile && o.hull > 0) },
    }) as unknown as WildBase, {
      home: findHome, save: () => this.save.wild, stored: () => storeSave(this.save),
      won: (d) => { this.hud.announce('Done', d.name, 5); this.gifts.geared(d.id); },
      found: (d, name) => { this.hud.announce(name, d.what, 7); this.discover({ kind: 'site', name, where: `${d.what} ${this.world.sys.star.name}` }); },
      lend: (name, make, has, done) => { if (this.mode === 'ship' && !this.cabin.inside) this.strange.lend(name, make, has, done, this.flight.pos); },
    });
    this.touch.fit = (d, parent) => fittings(this.outdoors, d, parent);
    this.field = new Field(this.outdoors, () => this.save.purse.field, () => encodeAddress(world.sys.star), {
      indoors: (r, at, face) => this.indoors(r, at, face), force: (t, l) => this.hud.setForce(t, l), log: () => {}, changed: () => storeSave(this.save), mark: (b, s) => this.atlas.mark(b, s),
    });
    this.book = new Starbook((address, planet, s) => progress(s.kind, this.save.purse.field.sites[`${address}/${planet}/${s.id}`]) === 'over');
    this.atlas = new Gazetteer(world, this.field, () => this.focus());
    this.compass = new Compass(this.hud.root);
    this.field.arena = () => this.others.arena;
    this.others.more = { line: (a, d, m) => (this.strange.inside ? this.strange.quarry : this.field.quarry).line(a, d, m), near: (a, r, o) => (this.strange.inside ? this.strange.quarry : this.field.quarry).near(a, r, o), noise: (a, l) => (this.strange.inside ? this.strange.quarry : this.field.quarry).noise?.(a, l) };
    this.homes.taken = (p) => this.field.taken(p, 90);
    this.flight.shun = (n, dir) => this.near?.body === n && (this.field.taken(V().copy(dir).multiplyScalar(n.def.radius), this.ship.radius + 4) || this.field.bouldery(dir, this.ship.radius));
    this.way = new Wayfinder(this, root);
    this.wanted = new WantedView(this.hud.root, this.law); this.frontView = new FrontView(this.hud.root, this.war);
    this.law.feet = () => this.walker;
    this.law.seize = () => { if (this.cars.at) this.getOut(); this.outdoors.dismount(); if (this.mode === 'dead') { this.mode = 'foot'; this.fade = 0; this.hud.show(!this.hidden); } };
    this.android.dress(this.save.purse.town.scarf, this.save.purse.town.coat);
    this.locals.guests = () => [...this.saga.guests(), ...this.hands.seekers()];
    this.boarding.onFind = (c) => this.saga.found(c);
    this.boarding.party = () => this.cabin.allies(this.boarding.deck!.airlock);
    this.seen = { kills: this.save.purse.score.kills, prizes: this.save.purse.score.prizes, hull: 1, engine: false };
    const at = this.flight.quat, half = new THREE.Vector3();
    this.me = { id: 'player', pos: this.flight.pos, vel: this.flight.vel, radius: 9, side: -2, at, half, alive: false };
    this.combat.onDeath = () => this.die();
    this.havoc = new Havoc({
      world, flight: this.flight, combat: this.combat, deals: this.deals, audio: this.audio, me: () => this.me, ledger: this.save.wrecks, star: () => encodeAddress(this.world.sys.star),
      town: () => this.downtown.here, home: () => this.homes.here, street: () => this.locals.people?.street ?? null,
      tell: (t, s) => this.hud.toast(t, s), lost: (c) => this.die(c), store: () => storeSave(this.save), war: () => this.law.martial, crime: (V) => this.law.report('wreckage', this.outdoors.near, Math.min(5, 1 + V / 9000)),
    });
    { const o = this.combat.ord, wall = o.wall, stop = o.onWall; o.wall = (p, d, r) => Math.min(wall(p, d, r), this.wild.wall(p, d, r)); o.onWall = (p, d, s) => { if (!this.wild.chipped(p, d, s)) stop(p, d, s); else this.combat.ord.hullHit(p, STILL, Math.min(6, 1 + s.damage / 40)); }; }
    this.flight.giantFloor = (n) => this.wild.floor(n.def.id);
    this.flight.hard = this.havoc;
    this.cars.pile.onWall = (at, dir, e) => this.havoc.impact(at, dir, e);
    this.wallMark = new Proximity(this.hud.root);
    this.combat.ord.onHit = (t, damage, point, shot) => {
      if (t.id === 'player') this.strikeMe(damage, point);
      else if (t.id.startsWith('wild:')) {
        const o = this.foes.find((q) => q.id === t.id), mine = shot.by === 'player' || shot.by === 'flag', up = !!o && o.shield > 0; if (!o) return;
        if (up) this.combat.ord.shieldHit(t, point, Math.min(1.4, 0.4 + damage / 60)); else this.combat.ord.hullHit(point, STILL, Math.min(8, 1 + damage / 30));
        this.wild.struck(t.id, damage, point, shot, mine); if (mine) this.combat.landed(o, damage, up, o.hull <= 0);
      }
      else if (t.id === 'flag') this.command.take(damage, point);
      else if (t.id.startsWith('quiet:')) {
        this.combat.ord.hullHit(point, STILL, Math.min(8, 1 + damage / 30));
        this.doom.hurt(t.id, damage);
      } else {
        const c = this.locals.traffic, o = c?.contacts.find((q) => q.id === t.id), mine = shot.by === 'player' && !!o && (this.mode !== 'helm' || shot.kind === 'missile' || shot.kind === 'lance'), up = !!o && o.shield > 0, drift = !!o && o.adrift;
        // Passers-by do not take a stray shot for a quarrel, in the middle of something wild.
        if (mine && !o.hostile && this.wild.in && this.combat.foe !== o) { this.combat.ord.hullHit(point, STILL, 1); return; }
        c?.hurt(t.id, damage, shot.by, point, shot.kind);
        if (mine) this.combat.landed(o, damage, up, o.hull <= 0 || (o.adrift && !drift));
      }
    };
    this.gunnery = new Gunnery(world, this.combat, this.deals, this.pack, this.audio, (t, s) => this.hud.toast(t, s));
    this.trouble.fell = (v) => this.pursuit.fell(v.id);
    this.trouble.spill = (v) => this.gunnery.spill(v);
    this.trouble.shout = (who, line) => this.hud.shout(who, line);
    let before: Mark | null = null;
    this.trouble.point = (m) => {
      const f = this.flight;
      if (!m) { if (f.target?.key === 'mayday') f.target = before && this.locals.marks.includes(before) ? before : null; }
      else if (this.mode === 'ship' && f.mode === 'fly' && !f.auto) { before = f.target; f.target = m; }
    };
    this.combat.onLock = (o) => { this.hud.shout(o.title || o.name, LINES.mind[Math.floor(Math.random() * LINES.mind.length)]!); this.combat.say('This ship is not an enemy', `Fire on the ${o.name} and it will fight back`, 'plain', 3); };
    this.deals.onShip = (swap) => this.refit(swap);
    this.deals.onFlag = () => {
      this.bringFlag();
      this.desk.tell(`The ${this.save.purse.flag!.name} is yours`, 'It is waiting nearby. Pick it in the Places list to fly there');
    };
    this.refit(false);
    book.from = () => this.save.life.pressed;
    this.outfit = new Outfitting({ deals: this.deals, kit: () => this.armed.kit, walker: () => this.walker, say: (t, s) => this.hud.toast(t, s), sound: (ok) => (ok ? this.audio.confirm() : this.audio.deny()) });
    this.desk = new Desk(root, this.deals, {
      more: () => morePages(this.outdoors, this.save.life),
      pack: this.outfit,
      beasts: new Stall(world, this.deals, this.pack, () => encodeAddress(world.sys.star)),
      places: () => this.places(),
      quarter: () => (this.downtown.here && this.mode !== 'helm' ? { name: this.downtown.name, venues: [...this.downtown.list(), ...this.way.venues()], off: this.mode === 'foot' || this.flight.mode === 'landed' ? null : 'Land the ship first' } : null),
      call: (t, how) => this.callOn(t as Trade, how === 'appear'),
      favours: () => this.downtown.notes().map((n) => ({ ...n, go: (how) => this.travel(n.key, how, decodeAddress(n.star) ?? undefined) })),
      go: (key, how, star) => this.travel(key, how, star),
      mark: (key) => { this.flight.target = this.markOf(key) ?? this.flight.target; },
      empire: this.empire,
      local: () => { const q = this.deals.port, b = this.flight.body, m = q?.kind === 'city' ? /^c(\d+)-(\d+)$/.exec(q.key) : null, n = m && +m[1]! === b.def.id ? +m[2]! : -1; return n >= 0 && b.terrain && !b.terrain.cityWorld ? { world: b.def.name, open: () => { this.closeDesk(); this.counter.keeper = null; openCity(this.outdoors, n, b); } } : null; },
      front: { war: this.war, here: () => world.sys.star.pos, clock: () => this.save.purse.clock, grounded: () => (this.mode === 'helm' ? null : this.saga.vault?.inside ? 'You cannot travel from inside the Engine. Go back to your ship first' : null), go: (c, how) => this.travel(c.key, how, c.ly ? c.star : undefined) },
      atlas: this.survey(),
      close: () => this.closeDesk(),
      blip: () => this.audio.blip(),
      doom: () => this.doom.sightings(),
      story: () => this.story(),
      pursue: (how) => this.pursue(how),
      bring: (id, on) => {
        const h = this.save.purse.hands.find((q) => q.id === id);
        if (h) h.party = on;
        this.muster();
      },
      homes: {
        list: () => this.homes.all, here: () => this.homes.at(this.focus(), 300), loading: () => this.homes.loading,
        collect: (c) => this.homes.collect(c), load: (c, g) => this.homes.load(c, g), mend: (c, q) => this.homes.mend(c, q), rename: (c, n) => this.homes.rename(c, n),
        local: (c) => c.star === encodeAddress(world.sys.star),
        visit: (c, how) => this.travel(`y${c.planet}`, how, decodeAddress(c.star) ?? undefined),
      },
      portrait: (id) => craftPortrait(world, id),
      armPortrait: (id) => armPortrait(world, id),
      callFlag: () => {
        this.closeDesk();
        this.bringFlag();
        this.audio.warpArrive();
        this.hud.toast(`The ${this.save.purse.flag!.name} is alongside`, 'Press N and pick it to fly there.');
      },
      helm: () => (this.mode === 'helm' ? this.command.flag!.name : null),
      strange: () => this.odds(), parade: () => rally(this.save.strange, this.world.sys.star), hold: (id) => this.gifts.choose(id), wild: () => this.wild.book.list(), charting: () => this.wild.book.looking,
      grounded: () => (this.mode === 'helm' ? null : this.saga.vault?.inside ? 'You cannot travel from inside the Engine. Go back to your ship first' : null),
    });
    this.cheats = new Cheats(this.deals, {
      arm: (id) => { this.armed.kit.give(id); this.save.purse.arms.owned = [...this.armed.kit.owned]; },
      swap: () => this.whyNotSwap(),
      crewed: () => { this.deals.onShip(false); this.muster(); },
      flagged: () => { if (this.mode !== 'warp' && this.mode !== 'dead') { if (this.riding) this.refloat(); else this.bringFlag(true); this.hoist(); } },
      bridge: () => this.takeBridge(),
      battle: () => { const S = this.world.sys; if (!S.planets.some((p) => p.cities.length) || S.civ.capital || !S.civ.faction) return null; this.war.leave(); const f = callBattle(S.star, S.civ), at = f && this.war.here(); if (!at) return null; this.trouble.sync(); return at.city.name; },
      aboard: () => this.riding,
      rebuild: () => {
        const here = this.world.planets.some((b) => b.def.rubble) || this.world.sys.civ.stations.length, n = restoreAll();
        this.pursuit.forgive();
        if (here && this.mode !== 'warp') { this.resettle(); this.ruin.settle(); }
        return n;
      },
      mend: () => {
        const P = this.save.purse, fit = this.deals.fitout;
        this.armed.kit.heal();
        fit.hull = 1;
        fit.missiles = this.deals.stats.missiles;
        if (P.flag) P.flag.hull = P.flag.shield = 1;
        this.combat.rest();
      },
      smite: () => {
        const T = this.locals.traffic, bad = (T?.contacts ?? []).filter((c) => c.hostile && c !== this.boarding.ship);
        for (const c of bad) T!.slay(c.id);
        return bad.length + (this.armed.fight?.alarmed ? this.armed.fight.smite() : 0);
      },
      calm: () => { this.pursuit.forgive(); this.locals.traffic?.calm(); },
      parade: (fresh) => { if (fresh) { delete this.save.strange.parade; delete this.war.w.fell; } if (this.mode === 'warp' || this.mode === 'dead' || this.mode === 'helm') return false; void this.through('parade'); return true; },
      strange: (id, on) => { const s = this.save.strange, had = s[id] ?? []; s[id] = on ? [...new Set([...had, 'been', 'over', 'gift'])] : had.filter((q) => q !== 'over' && q !== 'gift'); if (on) this.gifts.choose(id); this.gifts.recharge(); },
      done: (id) => !!this.save.strange[id]?.includes('over'),
      wild: (id, on) => { for (const w of ['been', 'over', 'gear', ...(id === 'eater' ? ['called'] : [])]) if (on) this.wild.done(id, w); else if (w !== 'been') this.wild.undo(id, w); if (on) this.gifts.choose(id); this.gifts.recharge(); },
      tamed: (id) => this.wild.has(id, 'over'),
      save: () => storeSave(this.save),
    });
    this.console = new Console(root, { run: (l) => this.cheats.run(l), complete: (l) => this.cheats.complete(l), close: () => this.closeConsole(), blip: () => this.audio.blip() });
    addEventListener('keydown', (e) => {
      if (!isTilde(e) || e.repeat || e.ctrlKey || e.metaKey || e.altKey || this.console.isOpen || this.mode === 'title' || (e.target instanceof HTMLInputElement && e.target.type === 'text')) return;
      e.preventDefault();
      this.openConsole();
    });
    this.grapple = new Grapple(world);
    this.scuff = new Scuff(world);
    this.menus = new Menus(root, this.save, {
      start: (fresh) => this.start(fresh),
      resume: () => this.setPaused(false),
      change: (k, v) => {
        (this.save as unknown as Record<string, unknown>)[k] = v;
        if (k === 'volume') this.audio.volume = v as number;
        if (k === 'gore') Tracers.gore = v as boolean;
        storeSave(this.save);
      },
      quality: (q) => {
        this.save.graphics = q; if (q !== 'auto') this.save.quality = q === 'least' ? 'low' : q; forget(); unlearn();
        this.persist();
        location.reload();
      },
    }, world.tier);
    this.input.onUnlock = () => {
      // Escape out of a conversation only ends the conversation. They still want the mouse.
      if (this.hush()) return true;
      if (this.mode === 'ship' || this.mode === 'foot' || this.mode === 'helm') this.setPaused(true);
      return !this.paused;
    };
    this.input.onRefused = () => { if (this.input.enabled) this.hud.toast('Click to give the game your mouse', 'Your browser is holding on to it. You can still look around and steer.'); };
    this.wireFlight();
    this.gifts = this.wireGifts(canvas); this.nowhere = this.wireNowhere();
    const star = (this.save.address && decodeAddress(this.save.address)) || findHome();
    this.arrive(star, this.save.address ? this.save.planet : -1);
    this.hud.show(false);
    if (!this.save.places.length) {
      // Everybody knows where the big cities are.
      const from = this.world.sys.star.pos;
      this.save.places = [...capitalStars()].sort((a, b) => distLy(a.star.pos, from) - distLy(b.star.pos, from)).map((c) => ({ name: c.star.name, address: encodeAddress(c.star), note: `Capital of ${c.faction.name.replace(/^The /, 'the ')}` }));
    }
  }

  private wireGifts(canvas: HTMLElement): Gifts {
    const g = this, hud = new GiftHud(this.hud.root);
    return new Gifts({
      world: this.world, canvas, input: this.input, audio: this.audio, armed: this.armed, flight: this.flight, combat: this.combat, deals: this.deals, others: this.others, touch: this.touch, hud, rack: this.wild.rack, cam: this.camPos, look: this.camQuat,
      save: () => this.save.strange, mode: () => (this.mode === 'ship' ? 'ship' : this.mode === 'foot' && this.walker && !this.cars.at && !this.mount ? 'foot' : null), walker: () => this.walker, craft: () => g.ship,
      people: () => this.locals.people ?? null, life: () => (this.walker?.on.body && !this.field.inside ? this.near?.life ?? null : null), traffic: () => this.locals.traffic,
      busy: () => this.talk.isOpen || !!this.homes.building || !!this.slate || this.liftOpen || !!this.strange.inside?.held || !!this.summoned || this.patience > 0,
      instead: () => (this.mode === 'helm' ? 'Leave the captain’s chair first. Press E' : this.mode !== 'foot' ? null : this.cars.at ? 'Get out of the car first' : this.mount ? 'Get off first' : null),
      shut: () => (this.mode === 'ship' ? (this.flight.mode === 'fly' ? (this.boarding.near(this.flight.pos) ? 'Too close to another ship' : null) : this.flight.mode === 'pulse' ? 'Slow down first' : 'Take off first') : this.cabin.inside ? 'Go back to your seat first' : this.field.inside ? 'Go back outside first' : this.saga.vault?.inside || (this.boarding.deck && this.walker?.on.station === this.boarding.deck) ? 'Go back to your own ship first' : null),
      inside: () => !!this.strange.inside, fetch: (id) => this.strange.fetch(id), visit: (id) => void this.through(id), say: (t, s, bad) => { this.hud.toast(t, s); if (bad) this.audio.deny(); },
      shake: (k) => { if (this.mode === 'foot') this.armed.shake = Math.min(1.4, this.armed.shake + k); else this.combat.shake = Math.min(1, this.combat.shake + k); },
      forget: () => { if (this.law.level) this.law.clear(); }, useful: () => (this.near && !this.strange.inside ? this.field.sights().map((s) => ({ pos: s.pos, label: s.label })) : []),
    });
  }
  /** Through a door of their own, to one of the nine. */
  private async through(id: StrangeId) {
    const S = this.strange, was = !!S.inside, mode = this.mode, w = this.walker;
    if (S.inside && S.near?.def.id === id) return this.tell(`You are already in ${S.near.def.name.replace(/^The /, 'the ')}`);
    if (mode === 'foot' && !was) this.stay = w;
    if (await S.visit(id, this.focus().clone(), () => this.mode === mode && this.walker === w)) return;
    if (!was) this.stay = null; else if (!S.inside) this.crossBack(true);
    this.tell('The door would not open. Try again');
  }
  private odds() { return odds(this.save.strange, this.world.sys.star, findHome()); }
  /** The pirate station, which keeps quiet whenever anything else is going on. */
  private wireNowhere() {
    const f = this.flight, S = this.save;
    return new Nowhere({
      on: () => S.radio, save: () => S.nowhere, stored: () => storeSave(S), audio: this.audio, talk: this.talk, sys: () => this.world.sys, wilds: () => this.wild.book.list(), lost: () => this.odds(), fell: () => !!this.empire.fell, purse: () => S.purse, hurt: () => this.deals.fitout.hull < 0.6,
      free: () => this.mode === 'ship' && (f.mode === 'fly' || f.mode === 'pulse') && !this.cabin.inside && !this.talk.isOpen && !this.paused && this.fade > 0.9 && !this.slate && !this.law.martial && !this.deals.stop && !this.saga.vault && !this.combat.inbound.length && !this.wild.in && !this.wild.calm && !this.wild.held()
        && !this.trouble.battle && !this.foes.some((o) => o.hostile && o.hull > 0 && o.pos.distanceTo(f.pos) < 40e3) && !this.hud.root.querySelector('.hud-bark.on, .hud-read.on, .hud-banner.on, .gift-row.on, .gift-won.on'),
      say: (name, line) => this.hud.shout(name, line), show: (p) => this.passOn(p.name, 'Wild space'), pay: (n, why) => { this.deals.earn(n); this.hud.toast(cr(n), why); this.audio.discover(); storeSave(S); },
    });
  }
  /** What somebody has heard, of wild space and of lost property turn about, and where to look for it. `n` is anything that goes up. */
  private word(n: number): string | null {
    const wild = () => { const h = wildsay(this.wild.book.list(), n >> 1); if (h) this.passOn(h.place.name, 'Wild space'); return h?.line; }, lost = () => { const h = hearsay(this.odds(), n >> 1); if (h) this.passOn(h.odd.def.name); return h?.line; };
    return (n % 2 ? lost() ?? wild() : wild() ?? lost()) ?? null;
  }
  /** The first of them is close to home, and somebody is bound to mention it. Once. */
  private stepOdd(dt: number) {
    if (this.save.hints.includes('strange') || this.mode !== 'ship' || this.flight.mode !== 'fly' || this.combat.foe?.hostile || this.talk.isOpen || this.fade < 0.9) return;
    if (this.save.strange.kitchen?.includes('been')) return this.done('strange');
    if (this.wild.shut || (this.heard += dt) < 200) return;
    const o = this.odds()[0]!; this.done('strange'); this.audio.blip(); this.hud.read('Harbour control', `Courier, a favour. There is a kitchen on ${o.ly ? 'the long range screen' : 'my screen'}, out where there should be nothing. The light is on. Nobody will go and look, because nobody wants to write the report.`);
    this.hud.toast(o.ly ? `${o.def.name} is near ${o.star.name}` : `${o.def.name} is in this system`, 'Press N and pick Lost property to go there.');
  }
  /** Once, in the first minutes: where most of what there is to do happens to be. */
  private stepPrime(dt: number) {
    if (this.save.hints.includes('prime') || this.mode !== 'ship' || this.flight.mode !== 'fly' || this.combat.foe?.hostile || this.talk.isOpen || this.fade < 0.9) return;
    if (this.near?.body.def.prime || seenOf(this.outdoors).been.length) return this.done('prime'); if ((this.flown += dt) < 75) return;
    this.done('prime'); this.audio.blip(); this.hud.shout('Harbour control', 'If it’s company you want, courier, try Venar Prime. It’s one enormous city: casinos, races, palaces, and a man in charge who’d like it known that he’s in charge.');
    this.hud.toast('Venar Prime is on your list of places', 'Press N and pick it to go there. M shows its map once you are there.');
  }
  private flown = 0; private heard = 0; private drinks = 0; private tick = 0;

  private wireFlight() {
    this.flight.onEvent = (e) => {
      switch (e) {
        case 'landed': {
          this.audio.land(0.5);
          const b = this.flight.body;
          if (this.flight.wet) this.audio.plunge(0.8);
          this.discover({ kind: 'world', name: b.def.name, where: `${typeLabel(b.def).toLowerCase()} at ${this.world.sys.star.name}` });
          const l = b.toLocal(this.flight.pos, V()).normalize(), town = b.terrain?.cityAt(l.x, l.y, l.z);
          if (town) this.discover({ kind: 'city', name: town.name, where: `${FACTIONS[town.owner ?? town.faction]!.name}, ${b.def.name}` });
          this.done('land');
          this.moor();
          this.persist();
          if (this.greeting) this.greet(this.greeting);
          this.greeting = null;
          if (this.doorstep) this.doorstep.down = true;
          this.hands.bark('land');
          break;
        }
        case 'docked': {
          this.audio.land(0.5);
          const s = this.flight.berth!.station;
          if (s === this.saga.vault?.deck) {
            this.hud.announce('The door', 'Press E to go in.', 6);
            break;
          }
          if (s === this.boarding.deck) {
            this.hud.announce(s.def.name, this.boarding.guest ? 'Docked. Press E to go aboard.' : 'Docked. Press E to go aboard. The crew will attack you.');
            this.done('alongside');
            break;
          }
          this.locals.traffic?.calm();
          if (s === this.command.ship) {
            this.hud.announce(s.def.name, this.command.ship?.citadel ? 'Your death star. Press E to step outside.' : 'Your command ship. Press E to step outside.');
            this.done('dock');
            this.moor();
            break;
          }
          this.discover({ kind: 'station', name: s.def.name, where: this.whoseDeck(s.def) });
          this.done('land');
          this.done('dock');
          this.moor();
          this.hands.bark('dock');
          break;
        }
        case 'takeoff': this.doorstep = null; this.audio.gear(); this.deals.port = null; this.deals.aboard = false; break;
        case 'pulse-on': this.audio.confirm(); this.done('pulse'); break;
        case 'pulse-off': this.audio.blip(); break;
        case 'arrived': this.greet(this.flight.target); break;
        case 'bump': this.audio.land(0.8); break;
        case 'beside': {
          const c = this.chosen;
          this.audio.confirm();
          if (c && !this.breach.contact) this.hud.toast(`Alongside the ${c.name}`, this.boarding.willing(c) ? 'Press L to dock.' : c.boardable ? 'Press G to hail it, or hold L to force the airlock.' : 'Press G to hail it.');
          break;
        }
        case 'pressure': this.hud.toast('Your ship cannot go any deeper', 'This planet has no solid ground to land on.'); this.audio.deny(); break;
        case 'hot': this.hud.toast('Too close to the star', 'The ship is turning away by itself.'); this.audio.deny(); break;
        case 'horizon': this.fallIn(); break;
      }
    };
  }

  private whoseDeck(d: { kind: keyof typeof STATION_LABEL; faction: number }) {
    return `${STATION_LABEL[d.kind]}, ${d.kind === 'flagship' ? 'yours' : FACTIONS[d.faction]!.name.replace(/^The /, 'the ')}`;
  }

  // ---- The ship being flown, and the big one

  /** Brings everything into line with what has been bought. `swap` puts the player in a different hull. */
  private refit(swap: boolean) {
    const id = this.save.purse.ship;
    if (swap || this.ship.model !== id) {
      this.cabin.shut();
      const next = buildCraft(this.world, id);
      this.ship.dispose();
      this.ship = next;
    }
    const s = this.deals.stats, c = this.ship;
    this.flight.refit({ speed: s.speed, turn: s.turn, clearance: c.clearance, radius: c.radius, big: tooBig(id) });
    this.world.girth = c.radius * 1.15;
    this.me.radius = c.radius;
    this.me.half!.set(c.radius * 0.72, c.radius * 0.4, c.radius);
    this.combat.rest();
  }
  /** On the command ship's deck, on foot, at the helm, or parked in her hangar. */
  /** Where people fall over indoors, and the massed ranks aboard a death star. */
  private deckPile = new DeckPile();
  private ranks!: Ranks;
  private get riding() {
    const f = this.command.ship;
    return !!f && (this.walker?.on.station === f || (this.flight.berth?.station === f && this.flight.mode === 'landed'));
  }
  /** Puts the command ship close to wherever the player is, clear of everything. */
  /** `ahead` puts it where the player is looking, near wherever they are, on foot or not. */
  private bringFlag(ahead = false) {
    if (!this.save.purse.flag || this.riding) return;
    const p = ahead ? this.focus().clone() : this.flight.pos, n = this.world.findNearest(p), R = n.def.radius, up = V().copy(p).sub(n.pos).normalize(), side = V().set(0, 1, 0).cross(up).normalize();
    if (ahead) { const l = V().set(0, 0, -1).applyQuaternion(this.camQuat); if (p.distanceTo(n.pos) < R * 1.3) l.addScaledVector(up, -l.dot(up)); if (l.lengthSq() > 0.01) side.copy(l.normalize()); }
    const moon = !!this.save.purse.flag.moon, wide = moon ? 2 * MOON + 8000 : 0;
    const at = p.clone().addScaledVector(side, 7000 + wide * (ahead ? 1.5 : 0.8)).addScaledVector(up, 1500), low = (n.giant ? n.atmoTop + 30e3 : 9000) + wide;
    const st = this.locals.stations.find((s) => s.pos.distanceTo(p) < s.radius + 12e3);
    if (st) at.copy(st.pos).addScaledVector(V().copy(st.pos).sub(n.pos).normalize(), st.radius + 5200 + wide * 1.2).addScaledVector(side, 3500);
    const h = at.distanceTo(n.pos) - R;
    if (h < low) at.addScaledVector(V().copy(at).sub(n.pos).normalize(), low - h);
    this.command.place(at, at.clone().add(side.addScaledVector(up, 0.05)));
    this.hoist();
  }
  /** Something has been built on to her with the player aboard: moved clear of the ground first, and nobody spills anything. */
  private refloat() {
    const c = this.command, s = c.ship!, b = this.flight.berth, at = s.pos.clone(), n = this.world.findNearest(at), need = n.def.radius + (n.giant ? n.atmoTop + 30e3 : 9000) + 2 * MOON + 8000, up = V().copy(at).sub(n.pos), look = V().set(0, 0, -1000).applyQuaternion(s.quat);
    if (up.length() < need) at.copy(n.pos).addScaledVector(up.normalize(), need);
    c.place(at, look.add(at));
    if (b?.station === s) this.flight.berthAt(s, b.dock);
    this.hoist();
  }
  private hoist() {
    const c = this.command;
    this.locals.flag = c.ship && c.mark ? { deck: c.ship, mark: c.mark, company: () => c.company } : null;
    this.flight.stations = this.locals.halls;
  }

  /** Out-shot in somebody else's corridor. */
  private fall() {
    if (this.mode !== 'foot') return;
    if (this.gifts.spare()) return;
    if (this.strange.inside) return this.comeTo();
    this.mode = 'dead';
    this.gone = 0;
    this.talk.close();
    this.audio.boom(12, 0.6);
    this.audio.jet(false);
    this.hud.setCross(null);
    this.hud.show(false);
  }
  private thrownOut() {
    const name = this.boarding.ship!.name, doc = this.deals.has('medic'), fee = doc ? 0 : Math.round(Math.min(this.save.purse.credits * 0.05, 1500));
    this.save.purse.credits -= fee;
    this.armed.kit.heal();
    this.board();
    this.flight.takeoff();
    this.fade = 0;
    this.hud.show(!this.hidden);
    this.hud.announce('You were knocked out', `The crew of the ${name} put you back on your own ship.`, 7);
    this.hud.toast(doc ? 'Your medic repaired you for free' : fee ? `The crew took ${cr(fee)}` : 'Fully repaired', doc || !fee ? '' : 'A medic in your crew would prevent this.');
    storeSave(this.save);
  }
  /** Came off worst out in the open, or under it. */
  private carried() {
    const doc = this.deals.has('medic'), fee = doc ? 0 : Math.round(Math.min(this.save.purse.credits * 0.04, 900));
    this.save.purse.credits -= fee;
    this.armed.kit.heal();
    this.mode = 'foot';
    this.board();
    this.fade = 0;
    this.hud.show(!this.hidden);
    this.hud.announce('You were knocked out', 'Your ship came and picked you up.', 7);
    this.hud.toast(doc ? 'Your medic repaired you for free' : fee ? `Repairs cost ${cr(fee)}` : 'Fully repaired', doc || !fee ? '' : 'A medic in your crew would make this free.');
    storeSave(this.save);
  }
  private crash: Crash | null = null;
  readonly law = new Law();
  private wanted!: WantedView; private frontView!: FrontView;
  private havoc!: Havoc;
  private wallMark!: Proximity;
  private die(crash: Crash | null = null) {
    if (this.mode !== 'ship') return;
    if (this.deals.cheats.god) { this.deals.fitout.hull = 1; return; }
    if (this.gifts.spare() || this.wild.spare()) { if (crash) this.havoc.leave(); return; }
    this.crash = crash;
    const f = this.flight;
    this.mode = 'dead';
    this.gone = 0;
    this.me.alive = false;
    if (!crash) this.combat.ord.explode(f.pos.clone(), f.vel.clone(), Math.max(26, this.ship.radius * 1.4));
    this.ship.setVisible(false);
    this.locals.traffic?.calm();
    f.auto = false;
    f.throttle = 0;
    this.hud.setGauges(null);
    this.hud.setFoe(null);
    this.hud.sight.draw(null, 0);
    this.hud.show(false);
  }
  /** An android is hard to finish off. Somebody always fishes the core out and builds a new body round it. */
  private revive() {
    if (this.walker && this.boarding.deck) return this.thrownOut();
    if (this.walker && this.law.taken()) return;
    if (this.walker) return this.carried();
    const c = this.command.ship, near = [...this.locals.stations].sort((x, y) => x.pos.distanceTo(this.flight.pos) - y.pos.distanceTo(this.flight.pos))[0], deck = c ?? near;
    const fee = this.deals.lose();
    const crash = this.crash;
    this.crash = null;
    this.havoc.leave();
    this.mode = 'ship'; this.ship.cockpit = this.save.cockpit;
    this.ship.setVisible(true);
    this.combat.clear();
    this.trouble.rest();
    if (deck) {
      this.flight.berthAt(deck);
      this.moor();
    } else this.arrive(this.world.sys.star, -1);
    this.combat.rest();
    this.chase.quat.copy(this.flight.quat);
    this.fade = 0;
    this.placeCamera(0);
    this.hud.show(!this.hidden);
    this.hud.announce('Your ship was destroyed', deck ? `You have been rebuilt at ${deck.def.name}.` : 'You and your ship have been rebuilt.', 7);
    this.hud.toast(`Rebuilding cost ${cr(fee)}`, 'Your cargo is lost.');
    if (crash) {
      if (crash.fee) this.hud.toast(`The city fined you ${cr(crash.fee)}`, crash.line);
      else this.hud.toast(crash.line);
    }
    storeSave(this.save);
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
    this.mode = 'ship'; this.ship.cockpit = this.save.cockpit;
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
    const who = c.capital ? `Capital of ${c.faction!.name.replace(/^The /, 'the ')}` : c.faction ? `${c.strength > 0.6 ? '' : 'Edge of '}${c.faction.short} space` : 'Uninhabited';
    return `${starDescription(s.star.kind)}, ${regionName(s.star.pos)}. ${who}.`;
  }

  setPaused(on: boolean) {
    this.audio.rub(0, 0);
    if (this.mode === 'title' || this.map.isOpen || this.desk.isOpen || this.way.big.isOpen || this.sheet.isOpen) return;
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
    this.hud.toast(`${{ world: 'First footprint', creature: 'New creature', plant: 'New plant', star: 'New star', monolith: 'Monolith', city: 'New city', station: 'New station', site: 'Found' }[d.kind]}: ${d.name}`, d.where);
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
      if (this.strange.inside) this.hud.toast('The galaxy map only opens in your ship', 'Go back out first, or press N to travel to a place.');
      else if (this.cabin.inside) this.hud.toast('The galaxy map opens from the pilot’s seat', 'Press K to go back to it.');
      else this.hud.toast('The galaxy map only opens in your ship', 'Press R to call the ship.');
      this.audio.deny();
      return;
    }
    if (this.mode !== 'ship' && this.mode !== 'helm') return;
    this.input.unlock();
    this.input.enabled = false;
    this.hud.show(false);
    this.war.onFound = () => { if (this.map.isOpen) this.map.refight(); }; this.war.look(); this.map.open(this.world.sys.star);
    this.audio.confirm();
  }
  private closeMap() {
    this.map.close();
    this.input.enabled = true;
    this.hud.show(!this.hidden);
    this.input.lock();
  }

  /** On Venar Prime, or low over it. */
  private onPrime() { return !!this.near?.body.def.prime && (this.mode === 'foot' || this.flight.mode === 'landed' || this.flight.clear < 9000); }
  /** The map of the town the player is in or over. */
  private openTown() {
    const why = this.way.open();
    if (why) return this.tell(why);
    this.hud.setMenu('', null);
    this.input.unlock();
    this.input.enabled = false;
    this.hud.show(false);
    this.done('town');
    this.audio.confirm();
  }
  closeTown() {
    this.way.big.close();
    this.input.enabled = true;
    this.hud.show(!this.hidden);
    this.input.lock();
  }

  // ---- Getting about, and making a living

  /** Everything stops while somebody is typing. */
  private openConsole() {
    this.typing = this.input.enabled;
    this.input.unlock();
    this.input.enabled = false;
    this.audio.rub(0, 0);
    this.console.open();
  }
  private closeConsole() {
    this.console.close();
    this.input.enabled = this.typing;
    if (this.typing) this.input.lock();
    // Prices and ships in an open window may not be what they were.
    if (this.desk.isOpen) this.desk.refresh();
  }
  /** Why another ship cannot take the place of this one just here, for the console. */
  private whyNotSwap(): string | null {
    const f = this.flight;
    if (this.mode === 'warp' || this.mode === 'dead') return 'you cannot change ships right now';
    if (this.cabin.inside) return 'you are standing inside your current ship';
    if (this.boarding.deck || this.saga.vault) return 'your ship is docked with another ship';
    return f.mode === 'landing' || f.mode === 'takeoff' ? 'your ship is landing or taking off' : null;
  }
  private openDesk(tab: Tab, shop: KeeperRole | null = null) {
    if (this.mode !== 'ship' && this.mode !== 'foot' && this.mode !== 'helm') return;
    this.hud.setMenu('', null);
    this.liftOpen = false;
    this.input.unlock();
    this.input.enabled = false;
    this.hud.show(false);
    this.desk.open(tab, shop);
    this.done(tab === 'places' ? 'places' : tab === 'journal' ? 'journal' : 'trade');
    this.audio.confirm();
  }
  private closeDesk() {
    this.desk.close();
    this.input.enabled = true;
    this.hud.show(!this.hidden);
    this.input.lock();
    if (this.desk.shop === 'arms') this.armed.sync();
    if (this.desk.shop) this.counter.back();
    this.desk.shop = null;
    storeSave(this.save);
  }
  /** What the page of places can ask for. */
  private survey(): AtlasHooks {
    const A = this.atlas, S = this.save, star = () => encodeAddress(this.world.sys.star);
    return {
      worlds: () => this.world.planets.map((b) => ({ id: b.def.id, name: b.def.name, kind: typeLabel(b.def), parent: b.def.parent, far: Math.max(0, this.focus().distanceTo(b.pos) - b.def.radius), open: !!b.terrain && explorable(b.def), wet: !!b.def.ocean, here: this.near?.body === b })),
      left: () => A.left,
      beyond: () => { this.book.open(); return { home: this.book.home, near: this.book.near, settled: this.book.settled, reading: this.book.reading }; },
      seek: (q, skip, then) => this.book.find(q, skip, then),
      find: (kind, on, skip, then) => A.find(kind, on, (f) => skip.includes(f.key) || A.progress(f) === 'over', (f) => { this.locals.extra = this.sights(); then(f && { key: f.key }); }),
      pins: () => S.pins.map((p) => ({ ...p, here: p.star === star() })),
      pin: (key) => {
        const at = S.pins.findIndex((p) => p.key === key && p.star === star()), m = this.markOf(key), e = m && this.atlas.of(m);
        if (at >= 0) S.pins.splice(at, 1);
        else if (m) S.pins = [{ star: star(), system: this.world.sys.star.name, key, name: m.name, what: e ? WORD[e.site.kind].one : m.kind, world: m.body.def.name }, ...S.pins].slice(0, 30);
        storeSave(S);
      },
      news: (f) => { A.onNews = () => { this.locals.extra = this.sights(); f(); }; this.book.onNews = f; },
    };
  }
  /** A place by its key. One out in the open that nobody has been near is worked out from the key itself. */
  private markOf(key: string): Mark | null {
    if (isSpot({ key }) && this.atlas.want(key)) this.locals.extra = this.sights();
    return this.locals.marks.find((m) => m.key === key) ?? null;
  }
  /** What the strip along the top points at: everything to be found within a walk or a drive, the ship, and wherever the player is going. */
  private bearings(): Bearing[] {
    const w = this.walker!, b = w.on.body!, me = b.toLocal(this.focus(), V()), up = me.clone().normalize(), north = V().set(0, 1, 0).addScaledVector(up, -up.y).normalize(), east = north.clone().cross(up), out: Bearing[] = [], T = this.flight.target;
    const add = (p: THREE.Vector3, o: Omit<Bearing, 'at' | 'far'>) => { const d = p.clone().sub(me), far = d.length(); if (far > 4) out.push({ ...o, far, at: Math.atan2(d.dot(east), d.dot(north)) }); };
    for (const s of this.field.about) {
      if (out.length > 6) break;
      const m = this.atlas.mark(b, s), W = WORD[s.kind], known = this.field.has(s, 'seen'), p = V().copy(s.dir).multiplyScalar(b.def.radius + s.h);
      if (m === T || p.distanceTo(me) < s.radius * 0.6) continue;
      add(p, { kind: s.kind, name: known ? `${W.one}: ${s.name}` : W.one, css: GROUP[W.group].css, keep: false, over: this.atlas.progress({ site: s, body: b }) === 'over' });
    }
    const near = out.length ? out.reduce((x, y) => (!y.over && (x.over || y.far < x.far) ? y : x)) : null;
    if (near) near.keep = true;
    if (!this.gate) add(b.toLocal(this.flight.pos, V()), { kind: 'ship', name: 'Your ship', css: '#f3eee6', keep: true });
    const town = this.nearestCity();
    if (town && town !== T) { const p = b.toLocal(town.pos, V()); if (p.distanceTo(me) < 60e3) add(p, { kind: 'city', name: town.name, css: FACTIONS[town.city!.owner ?? town.city!.faction]?.css ?? '#f2c485', keep: false }); }
    if (T?.city && T.body === b) add(b.toLocal(T.pos, V()), { kind: this.atlas.of(T)?.site.kind ?? 'target', name: T.name, css: '#ffffff', keep: true });
    return out;
  }
  private steerBy(dt: number) {
    const w = this.walker, b = this.mode === 'foot' && !this.cabin.inside && !this.field.inside && w?.on.body && !this.hidden && (!this.way.mini.on || this.way.wild) && !this.homes.building ? w.on.body : null;
    if (!b) return this.compass.update(dt, 0, null);
    const up = b.toLocal(this.focus(), V()).normalize(), north = V().set(0, 1, 0).addScaledVector(up, -up.y).normalize(), east = north.clone().cross(up), look = V().set(0, 0, -1).applyQuaternion(this.camQuat).applyQuaternion(b.quat.clone().invert());
    this.compass.update(dt, Math.atan2(look.dot(east), look.dot(north)), () => this.bearings());
  }
  private places(): Place[] {
    const f = this.flight, at = this.focus();
    return this.locals.marks.map((m) => {
      const port = this.locals.portOf(m);
      const e = this.atlas.of(m);
      return { key: m.key, name: m.name, about: port && m.city ? knownFor(m.city).about : undefined, on: m.body.def.id, site: e && { kind: e.site.kind, tier: e.site.tier, progress: this.atlas.progress(e), word: e.site.plot && wordOf(e.site) }, wild: isWild(m.key), moon: isMoon(m.key) ? { ...MOONS[moonId(m.key)], state: reignOf(this.outdoors).moon(moonId(m.key)) } : undefined, trouble: !!m.spot && !isStrange(m.key) && !isWild(m.key) && !isMoon(m.key), strange: isStrange(m.key), own: m.key === 'flag', kind: isSpot(m) || m.city ? `${m.kind}, ${m.body.def.name}` : m.kind, far: Math.max(0, at.distanceTo(m.pos) - m.radius), faction: port?.faction ?? -1, port, here: !!port && this.deals.port?.id === port.id, target: m === f.target };
    });
  }
  /**
   * Takes the player to exactly the place they picked, in this system or another. Appearing is over in a blink;
   * by warp there is a tunnel, a view of the place from above, and the ship coming down on it by itself.
   */
  travel(key: string, how: Way = 'warp', star?: StarRef) {
    const away = star && star.seed !== this.world.sys.star.seed ? star : null, m = away ? null : this.markOf(key);
    if (!away && !m) return;
    if (this.desk.isOpen) this.closeDesk();
    this.counter.leave();
    this.hush();
    if (this.mode === 'helm' && how !== 'alone') {
      if (key === 'flag' && !away) return this.tell(`You are already aboard the ${this.command.flag!.name}`);
      if (how === 'appear') return this.shift(key, away, m);
      if (m) return this.hop(m);
      this.errand = { key, how };
      return this.leaveFor(away!);
    }
    if (how === 'alone') how = 'appear';
    if (this.mode === 'helm') this.mode = 'foot';
    if (this.mode === 'foot') this.board();
    // Out of somewhere strange by its own door, and then into the ship.
    if (this.mode === 'foot') this.board();
    if (this.mode !== 'ship') return;
    if (m && how === 'appear') return this.put(m, true);
    if (how === 'warp') {
      this.errand = { key, how };
      if (away) return this.leaveFor(away);
      this.cast();
      this.flight.target = m!;
      this.mode = 'warp';
      this.warpS = { t: 0, star: null, hop: m!, loaded: false, planet: -1, odd: false, back: 'ship' };
      this.warpFx.start(new THREE.Color(1, 0.85, 0.65));
      this.audio.warpCharge();
      return this.hud.show(false);
    }
    this.cast();
    this.flight.mode = 'fly';
    this.flight.berth = null;
    this.arrive(away!, -1);
    this.done('warp');
    this.remember(away!);
    this.fade = 0;
    this.audio.warpArrive();
    const there = this.markOf(key);
    if (there) this.put(there, true);
    else {
      this.hud.announce(away!.name, this.whose(), 6);
      if (key) this.tell('That place no longer exists. Pick another in the Places list');
    }
    this.persist();
  }
  /** To a port that is on nobody's list: see guide/ways.ts. */
  private cab(b: PlanetBody, at: THREE.Vector3, name: string) {
    if (this.mode === 'helm') this.mode = 'foot';
    if (this.mode === 'foot') this.board(); if (this.mode === 'foot') this.board(); if (this.mode !== 'ship') return; const d = at.clone().normalize(), h = b.heightAt(d);
    this.put({ key: 'port', name, kind: 'Port', pos: d.clone().multiplyScalar(b.def.radius + h).applyQuaternion(b.quat).add(b.pos), radius: 0, body: b, city: { index: -1, wild: true, seed: 1, name, faction: -1, radius: 120, dome: false, x: d.x, y: d.y, z: d.z, h } }, true);
  }
  /** The command ship, and the player at the helm of it, somewhere else at once. However near or far that is. */
  private shift(key: string, away: StarRef | null, m: Mark | null) {
    if (this.ruin.busy) return this.tell('You cannot travel while the main gun is charging or firing. Press X to stop it');
    if (away) {
      this.combat.clear();
      this.arrive(away, -1);
      this.done('warp');
      this.remember(away);
      m = this.markOf(key);
    }
    if (m) { this.flight.target = m; this.hopTo(m); this.greet(m); }
    else { this.hud.announce(away!.name, this.whose(), 6); if (key) this.tell('That place no longer exists. Pick another in the Places list'); }
    this.fade = 0;
    this.audio.warpArrive();
    this.persist();
  }
  /** Stands the player on a doorstep in the quarter outside, or points it out. */
  private callOn(t: Trade, now: boolean) {
    const D = this.downtown, far = this.way.stop(t);
    if (!now) { if (far) this.way.send(far.pos, far.name); else D.marked = t; return; }
    if (this.desk.isOpen) this.closeDesk();
    this.hush();
    this.counter.leave();
    if (this.cabin.inside) this.board();
    if (this.mode === 'ship' && this.flight.mode === 'landed') this.stepOut();
    const w = this.walker, at = far ?? D.door(t);
    if (!w?.on.body || !at) return this.tell('You cannot travel to a shop from here. Land at the town first');
    if (this.cars.at) this.cars.leave();
    w.pos.copy(at.pos);
    w.enter(at.pos.clone().applyQuaternion(w.on.quat).add(w.on.pos), at.look.clone().applyQuaternion(w.on.quat));
    this.fade = 0;
    this.patience = 5;
    this.audio.warpArrive();
  }
  /** Where to be put once the tunnel ends. */
  private errand: { key: string; how: Way } | null = null;
  /** Lets go of everything that ties the ship to where it is. */
  private cast() {
    this.combat.clear();
    this.gunnery.salvage.clear();
    this.radio.bye();
    this.boarding.end();
    this.flight.auto = false;
    this.flight.tail = null;
    this.deals.port = null;
    this.deals.aboard = false;
  }
  /** Puts the ship at a place: standing on it, docked at it or facing it. Without `now` it comes down by itself, from close above. */
  private put(m: Mark, now: boolean) {
    const f = this.flight, b = m.body, R = b.def.radius;
    this.cast();
    this.doorstep = this.atlas.of(m)?.site.plot ? { m, now } : null;
    f.target = m;
    this.leaveBody();
    if (now) { this.fade = 0; this.patience = 6; this.settled = 0; this.waited = 0.3; }
    if (m.station) {
      const s = m.station;
      f.place(s.toWorld(V().copy(s.approach).multiplyScalar(1.6), V()), s.pos);
      f.vel.set(0, 0, 0);
      f.throttle = 0.1;
      if (now) {
        f.berthAt(s);
        f.onEvent('docked');
        if (s.def.kind !== 'flagship') this.greet(m);
      } else f.auto = true;
    } else if (m.spot || (b.giant && !m.city)) {
      const reach = m.spot ? m.spot * 0.9 : (b.def.ring ? b.def.ring.outer : R) * 1.9, apart = !!m.spot && m.pos.distanceTo(b.pos) > 1, out = V().copy(m.pos).sub(apart ? b.pos : V()).normalize().multiplyScalar(apart ? 1 : -1).addScaledVector(V().set(0, 1, 0), 0.3).normalize();
      f.place(V().copy(m.pos).addScaledVector(apart && (isWild(m.key) || isMoon(m.key)) ? this.vista(m.pos, reach) : out, reach), m.pos);
      if (isWild(m.key) || isMoon(m.key)) this.wild.expect(m);
      f.vel.set(0, 0, 0);
      f.throttle = 0;
      if (now) this.greet(m);
    } else {
      // Straight over the pad itself, when it can be known from here.
      // Nobody asks for Venar Prime to be put down on the far side of it: the port beside the palace, by day or by night.
      const at = m.city ?? (b.def.prime && b.terrain && !isSpot(m) ? V().set(...knotOf(new CityLayout(b.terrain, 'iron')).dir) : this.ashore(b)), pad = b.terrain && m.key[0] !== 'y' && (!isSpot(m) || b.def.prime) ? new CityLayout(b.terrain, 'clean').pad(at.x, at.y, at.z, 14_000) : null;
      const down = f.drop(b, pad ? V().set(...pad.dir) : at, now ? 90 : 380, now, !!m.city || !!b.terrain?.cityWorld);
      if (!down) this.hud.toast(this.ship.radius && f.perf.big ? 'This ship is too big to land' : 'No flat ground to land on here', 'You are in the air above it.');
      this.greeting = now && down ? m : null;
      if (!now || !down) this.greet(m);
    }
    this.chase.quat.copy(f.quat);
    this.chase.orbit = 0;
    this.world.spinPlanets(this.time);
  }
  /** Which side of something in space to come to it from: with the sun on it, and no world behind it or in the way. */
  private vista(at: THREE.Vector3, reach: number) {
    const d = V(), from = V(), to = V(), best = V().set(0, 0.3, 1).normalize(), sun = at.clone().negate().normalize(); let top = -Infinity;
    for (let i = 0; i < 90; i++) {
      const y = -0.15 + 0.6 * ((i * 0.618) % 1), a = i * 2.39996, r = Math.sqrt(1 - y * y); d.set(Math.cos(a) * r, y, Math.sin(a) * r); from.copy(at).addScaledVector(d, reach); let k = -Math.abs(d.dot(sun) - 0.45) * 0.8;
      for (const p of this.world.planets) { const l = to.copy(p.pos).sub(from).length(), wide = Math.asin(Math.min(1, p.def.radius / Math.max(l, 1))); if (l < p.def.radius * 1.15) k -= 9; if (wide > 0.03) k -= Math.max(0, 1 - Math.max(0, Math.acos(clamp(-to.dot(d) / l, -1, 1)) - wide) / 0.75) * 2; }
      if (k > top) { top = k; best.copy(d); }
    }
    return best;
  }
  private greeting: Mark | null = null;
  /** A place of Venar Prime somebody has asked for by name. Ships land at ports and doors are in streets, so a taxi takes them on from one to the other. */
  private doorstep: { m: Mark; now: boolean; down?: boolean } | null = null;
  private toDoor() {
    const d = this.doorstep, w = this.walker, b = this.flight.body; this.doorstep = null; if (!d || !w?.on.body || w.on.body !== b || d.m.body !== b) return; const s = this.atlas.of(d.m)?.site, at = s && doorOf(b, s); if (!at || at.pos.distanceTo(w.pos) > 9000) return;
    w.enter(at.pos.clone().applyQuaternion(w.on.quat).add(w.on.pos), at.look.clone().applyQuaternion(w.on.quat)); w.pos.copy(at.pos); w.vel.set(0, 0, 0); w.pitch = at.pitch; this.fade = 0; this.patience = 6; this.usher(s.plot!.def.name, s.plot!.def.todo);
    if (!d.now) this.hud.toast('A taxi took you to the door', 'Your ship is at the port. Press R to call it.');
  }
  /** What to say of where one has just been set down, as soon as it can be seen: only that, for a few seconds. */
  private hailing: [string, string] | null = null;
  private usher(name: string, sub: string) { this.hud.calm(60); this.hailing = [name, sub]; }
  /** Seconds the screen may still be kept dark for a place to finish being built. */
  private patience = 0; private settled = 0; private waited = 0;
  /** Dry, flat enough and in daylight: somewhere to be put on a world that has no address on it. Planet axes. */
  private ashore(b: PlanetBody) {
    const sun = V().copy(b.sunDir).applyQuaternion(b.quat.clone().invert()), side = V().set(0, 1, 0).cross(sun).normalize(), up = sun.clone().cross(side), d = V();
    for (let i = 0; i < 400; i++) {
      const a = i * 2.39996, r = 0.35 + 0.9 * Math.sqrt(i / 400);
      d.copy(sun).addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
      if (!b.def.ocean || b.heightAt(d) > 8) break;
    }
    return d;
  }
  private story(): Story {
    const g = this.saga.goal(), here = !!g?.star && g.star.seed === this.world.sys.star.seed, m = here ? this.locals.marks.find((q) => q.key === g!.key) : null, party = this.hands.party, aboard = this.hands.aboard;
    return {
      pages: this.saga.pages(), bunks: bunks(this.save.purse.ship),
      step: g && { text: g.step, go: !!g.star && (!here || (!!m && this.deals.port?.key !== g.key)) },
      crew: this.save.purse.hands.map((h) => { const d = HAND[h.id]!; return { id: d.id, name: d.name, trade: d.trade[0]!.toUpperCase() + d.trade.slice(1), does: `${TRADE_NOTE[d.trade]}.`, party: party.includes(h), aboard: aboard.includes(h), full: party.length > 1 }; }),
    };
  }
  /** Off to wherever the story goes next. */
  private pursue(how: Way) {
    const g = this.saga.goal();
    if (g?.star) this.travel(g.key, how, g.star);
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
    if (f.berth && f.berth.station === this.command.ship) {
      this.deals.port = null;
      this.deals.come();
      return;
    }
    if (f.berth) port = this.locals.ports.find((p) => p.key === f.berth!.station.def.id) ?? null;
    else {
      const b = f.body, at = b.toLocal(f.pos, V()), l = at.clone().normalize(), town = b.terrain?.cityAt(l.x, l.y, l.z, 1.1);
      port = this.locals.ports.find((p) => p.key === (town ? `c${b.def.id}-${town.index}` : `p${b.def.id}`)) ?? null;
      const mine = port ? null : this.homes.at(f.pos, 120);
      if (mine) port = this.homes.port(mine);
      else if (port) this.locals.trade(b, at, town ?? null, this.ship.radius);
      if (this.walker?.on.body === b) this.locals.meet(this.walker.on);
    }
    this.deals.berth(port);
  }

  beginWarp(star: StarRef, odd = false) {
    if (this.map.isOpen) this.map.close();
    if (star.seed === this.world.sys.star.seed && !odd) {
      this.closeMap();
      this.hud.toast('You are already at this star', 'Pick a different one to warp to.');
      return;
    }
    this.input.enabled = true;
    this.input.lock();
    if (this.cabin.inside) this.board();
    const back = this.mode === 'helm' ? 'helm' : 'ship';
    this.mode = 'warp';
    this.done('warp');
    this.warpS = { t: 0, star, hop: null, loaded: false, planet: -1, odd, back };
    if (!this.riding) {
      this.flight.mode = 'fly';
      this.flight.berth = null;
    }
    this.combat.clear();
    this.radio.bye();
    this.boarding.end();
    this.warpFx.start(new THREE.Color(...star.color));
    this.audio.warpCharge();
    this.hud.show(false);
  }

  /** The command ship crosses a system the short way. */
  private hop(m: Mark) {
    if (m.key === 'flag') return this.tell(`You are already aboard the ${this.command.flag!.name}`);
    this.flight.target = m;
    this.mode = 'warp';
    this.warpS = { t: 0, star: null, hop: m, loaded: false, planet: -1, odd: false, back: 'helm' };
    this.warpFx.start(new THREE.Color(1, 0.85, 0.65));
    this.audio.warpCharge();
    this.hud.show(false);
  }
  private hopTo(m: Mark) {
    const s = this.command.ship!, b = m.body, R = b.def.radius, at = V(), look = V(), big = this.command.moon ? 1 : 0;
    if (m.city) {
      // Over the rooftops, where everybody can see her.
      const up = V().copy(m.pos).sub(b.pos).normalize(), east = V().set(0, 1, 0).cross(up).normalize();
      at.copy(m.pos).addScaledVector(up, 14e3 + big * 34e3).addScaledVector(east, -9000 - big * 30e3);
      look.copy(at).addScaledVector(east, 1000).addScaledVector(up, -40);
    } else if (m.station) {
      m.station.toWorld(V().copy(m.station.approach).normalize().multiplyScalar(m.radius + 7500 + big * 45e3), at);
      look.copy(m.pos);
    } else if (m.spot) {
      const out = V().copy(m.pos).sub(b.pos).normalize().cross(V().set(0, 1, 0)).normalize().addScaledVector(V().copy(m.pos).normalize(), -0.4).normalize();
      at.copy(m.pos).addScaledVector(out, m.spot * 0.9 + big * 45e3);
      look.copy(m.pos);
    } else {
      const S = b.sunDir, side = V().set(0, 1, 0).cross(S).normalize();
      at.copy(b.pos).addScaledVector(S, (b.def.ring ? b.def.ring.outer : R) * 1.5).addScaledVector(side, (b.def.ring ? b.def.ring.outer : R) * 1.1);
      look.copy(b.pos).addScaledVector(side, -R * 0.6);
    }
    this.command.place(at, look);
    if (this.flight.berth?.station === s) this.flight.berthAt(s, this.flight.berth.dock);
    this.leaveBody();
    this.locals.meet(this.walker!.on);
    this.command.tell('jump', 0.5);
    this.pursuit.moved();
  }

  /** Nothing comes back out of a black hole. Not where it went in, anyway. */
  private fallIn() {
    if (this.cabin.inside) this.board();
    if (this.mode !== 'ship') return;
    const rng = new Rng(hash32(this.world.sys.star.seed, Math.floor(this.time)));
    this.beginWarp(this.randomStar(rng, false), true);
  }

  private stepWarp(dt: number) {
    const w = this.warpS, D = w.hop ? 5 : 8.5;
    // Hold in the tunnel until the new system has ground to show.
    if (!(w.loaded && w.t / D > 0.78 && this.world.pool.pending > 0 && this.hitch < 6)) w.t += dt;
    else this.hitch += dt;
    const p = saturate(w.t / D);
    if (p > 0.42 && !w.loaded) {
      w.loaded = true;
      this.hitch = 0;
      if (w.hop && w.back === 'helm') this.hopTo(w.hop);
      else if (w.hop) this.put(w.hop, false);
      else {
        this.arrive(w.star!, -1);
        const e = this.errand, m = e && this.markOf(e.key);
        if (m && !w.odd) {
          this.flight.target = m;
          if (w.back === 'helm') this.hopTo(m);
          else this.put(m, false);
        } else if (e?.key && !w.odd) this.hud.toast('Your destination no longer exists', 'You are in the right system. Press N to pick another place.');
      }
      this.errand = null;
      return;
    }
    if (!this.riding) this.flight.vel.set(0, 0, 0);
    if (p < 0.14 && !this.riding) this.flight.pos.addScaledVector(V().set(0, 0, -1).applyQuaternion(this.flight.quat), p * 60_000 * dt);
    this.warpFx.update(dt, p);
    if (p >= 1) {
      this.warpFx.stop();
      this.mode = w.back;
      this.audio.warpArrive();
      this.hud.show(!this.hidden);
      if (w.hop) {
        if (w.back === 'helm') this.greet(w.hop);
        return;
      }
      const s = this.world.sys.star;
      this.hands.bark('warp', true);
      this.hud.announce(s.name, w.odd ? 'The black hole moved you to this system.' : this.whose(), 6);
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
    const aboard = this.riding;
    this.war.leave();
    this.leaveBody();
    if (!aboard) {
      this.walker = null;
      this.cabin.scatter();
    }
    this.saga.shut();
    this.seen.engine = false;
    this.trouble.marks = [];
    this.doom.leave();
    this.combat.clear();
    this.radio.bye();
    this.boarding.end();
    this.locals.leave();
    this.world.loadSystem(star);
    this.world.spinPlanets(this.time);
    this.locals.settle();
    this.deals.arrive(star, encodeAddress(star), this.locals.ports);
    this.people();
    this.ruin.settle();
    this.pursuit.moved(); this.legion.regroup();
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
    if (aboard) {
      const c = this.command, p = this.flight.pos.clone();
      c.place(p, p.clone().add(V().set(0, 0, -1000).applyQuaternion(this.flight.quat)));
      this.flight.berthAt(c.ship!);
      if (this.walker) this.locals.meet(this.walker.on);
      c.tell('jump', 0.6);
    } else if (this.save.purse.flag) this.bringFlag();
    this.hoist();
    this.chase.quat.copy(this.flight.quat);
    this.chase.orbit = 0;
    this.fade = this.mode === 'title' ? 0 : 1;
    this.placeCamera(0);
    this.locals.update(0, this.time, this.focus(), this.flight.vel, this.camPos);
    this.world.place(this.camPos, this.camQuat, this.focus(), 0);
  }

  /** Word of who has taken what, being gone through. */
  private rounds: { gen: Generator<unknown, void>; done?: boolean } | null = null;
  /** The system has changed hands under everybody's feet: new names over the same doors. */
  private owned() {
    const star = this.world.sys.star, port = this.deals.port?.key; this.locals.rename();
    this.deals.arrive(star, encodeAddress(star), this.locals.ports); if (port) this.deals.port = this.locals.ports.find((p) => p.key === port) ?? null;
    storeSave(this.save);
  }
  /** Everything that lives in a system, once its places are known. */
  private people() {
    const traffic = this.locals.traffic!;
    traffic.ordnance = this.combat.ord;
    this.trouble.settle(traffic); this.rounds = { gen: this.war.rounds() };
    this.doom.settle();
    this.saga.settle();
    this.homes.settle();
    this.strange.settle(this.world.sys.star); if (this.wild.live.length) this.hud.quiet(); this.wild.settle(this.world.sys.star);
    this.atlas.settle(); this.book.settle(this.world.sys.star);
    this.locals.extra = this.sights();
    this.scanned = [];
    this.command.regroup();
  }
  /** The same system over again, after something has been taken out of it or put back. The player stays exactly where they are. */
  private resettle() {
    const f = this.flight, key = f.target?.key, star = this.world.sys.star, port = this.deals.port?.key, berth = f.berth, sore = this.riding ? this.locals.traffic?.carry() ?? [] : [], foe = this.combat.foe?.id;
    this.leaveBody();
    this.saga.shut();
    this.trouble.marks = [];
    this.doom.leave();
    this.combat.clear();
    this.radio.bye();
    this.boarding.end();
    this.locals.leave();
    this.world.rebuild();
    this.world.spinPlanets(this.time);
    this.combat.orbs = [];
    this.locals.settle();
    this.deals.arrive(star, encodeAddress(star), this.locals.ports);
    if (port) this.deals.port = this.locals.ports.find((p) => p.key === port) ?? null;
    this.people();
    this.world.nearest = this.world.findNearest(this.focus());
    f.attached = null; f.tail = null;
    f.target = (key && this.locals.marks.find((m) => m.key === key)) || null;
    if (this.command.mark && this.command.ship) this.command.mark.body = this.world.findNearest(this.command.ship.pos);
    this.hoist();
    if (berth && berth.station === this.command.ship) f.berthAt(berth.station, berth.dock);
    if (this.walker) this.locals.meet(this.walker.on);
    // Whoever was fighting still is. They were not on the planet.
    this.locals.traffic?.restore(sore);
    this.pursuit.renumber((id) => `c${id}`);
    this.legion.regroup();
    if (foe) this.combat.foe = this.locals.traffic?.contacts.find((c) => c.id === `c${foe}`) ?? null;
  }
  /** Whoever happens to be in the neighbourhood, where nobody is in charge of it. */
  private passing() { return hash32(this.world.sys.star.seed, 77) % FACTIONS.length; }
  /** Somebody has seen what the dish is pointed at. */
  private alarm(people: number, stations: number) {
    const t = this.locals.traffic, c = this.command, M = c.moon, holder = this.world.sys.civ.faction?.id ?? this.passing();
    if (!t || !M) return;
    const n = t.uproar(120e3), sore = t.contacts.filter((q) => q.hostile).length;
    const come = sore > 18 ? [] : t.raise({ faction: holder, classes: alarmed(people, stations), at: V().set(-7e3, 7e3, -20e3).applyQuaternion(c.ship!.quat).add(c.ship!.pos), against: 'player' });
    if (n + come.length) this.hud.toast(`${n + come.length} ships are coming to stop you`, 'Press G to launch your fighters.');
  }
  /** Out of the pilot's seat and into the captain's chair, wherever they both were. The bridge may still be under construction. */
  private takeBridge(): boolean {
    if (this.mode === 'helm') return true;
    if (this.mode !== 'ship' || this.cabin.inside || this.boarding.deck || this.saga.vault) return false;
    this.bringFlag();
    this.flight.berthAt(this.command.ship!);
    this.moor();
    this.chase.quat.copy(this.flight.quat);
    this.summoned = true;
    return true;
  }
  private summoned = false;
  private stepSummons() {
    const c = this.command, s = c.ship, stop = s?.lifts.find((l) => l.zone === 'bridge');
    if (!s || this.mode !== 'ship' || this.flight.berth?.station !== s) { this.summoned = false; return; }
    this.fade = 0;
    if (!stop) return;
    this.summoned = false;
    this.stepOut();
    this.ride(stop);
    this.takeChair();
    if (this.save.bridge === null) c.outside = true;
  }

  private greet(m: Mark | null) {
    if (!m) return;
    if (m.station) this.hud.announce(m.name, this.mode === 'helm' ? m.kind : `${m.kind}. Press L to dock.`);
    else if (this.strange.marks.includes(m)) this.hud.announce(m.name, this.mode === 'helm' ? 'This ship is too big to go in. Fly your own ship up to it and press L.' : 'Fly up to the way in and press L.');
    else if (isWild(m.key) || isMoon(m.key)) this.hud.announce(m.name, this.mode === 'helm' ? 'Take your own ship in. Press E to leave the captain’s chair.' : this.wild.spots.find((s) => s.mark === m)?.spot.def.todo ?? m.kind, 8);
    else if (m.spot) this.hud.announce(m.name, m.kind);
    else if (m.city) this.hud.announce(m.name, this.locals.portOf(m) ? knownFor(m.city).line : `${m.kind}, ${m.body.def.name}`);
    else this.hud.announce(m.name, m.kind);
    this.audio.discover();
    this.persist();
  }

  // ---- Ship

  private keysShared() {
    const i = this.input;
    if (i.pressed('KeyI')) return this.openTown();
    // On foot in town, this is the only map there is.
    // On Venar Prime there is a better one, with everything on it.
    if (i.pressed('KeyM') && this.onPrime()) { this.done('primemap'); return openPrime(this.outdoors); }
    if (i.pressed('KeyM')) { if (this.mode === 'foot' && this.way.mini.on && !this.way.wild) return this.openTown(); this.openMap(); }
    if (i.pressed('KeyN')) this.openDesk('places');
    if (i.pressed('KeyB')) this.openDesk('work');
    if (i.pressed('KeyO')) this.openDesk('journal');
    if (this.mode === 'foot' && i.pressed('Tab')) this.openDesk('pack');
    if (this.mode === 'foot' && !this.mount && i.pressed('KeyJ') && !this.homes.building) this.outfit.quick();
    if (i.pressed('KeyF') && !(this.mode === 'ship' && this.saga.listen(this.flight.pos))) this.scan();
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

  /** How fast it is wise to go. */
  private govern() {
    const f = this.flight, brawl = this.trouble.battle ? this.trouble.frontMark!.pos.distanceTo(f.pos) : Infinity;
    f.limit = Math.min(this.combat.limit(this.deals.stats.speed), Math.max(400, (brawl - 6000) * 0.3), Math.max(180, this.doom.gap(f.pos) * 0.3), Math.max(180, this.ruin.gap(f.pos) * 0.35), this.command.moon ? Math.max(180, this.command.moon.gap(f.pos) * 0.3) : Infinity, Math.max(140, (this.strange.gap(f.pos) ?? Infinity) * 0.35), this.wild.limit(f.pos));
    // Canisters are easy to miss at nine kilometres a second. Holding boost means they do not want them.
    const can = this.input.held('ShiftLeft', 'ShiftRight') ? Infinity : this.gunnery.pull(f.pos, f1.set(0, 0, -1).applyQuaternion(f.quat));
    f.limit = Math.min(f.limit, can);
    f.free = this.doom.gap(f.pos) < 150e3 || !!this.wild.in;
    const around = this.locals.traffic?.contacts ?? [], mine = this.chosen;
    if (f.tail && !around.includes(f.tail as Contact)) {
      f.tail = null;
      this.tell('The ship you were following has left. You have the controls');
    }
    f.hulls = around;
    f.pace = mine && !mine.hostile ? mine : null;
    const caller = (f.tail as Contact | null) ?? this.radio.contact ?? (mine && f.pace && f.gapTo(mine) < 14e3 ? mine : null);
    if (this.locals.traffic) this.locals.traffic.courted = caller?.id ?? null;
    this.glance = this.mode === 'ship' && f.mode === 'fly' && !this.wild.shut ? this.callee() : null;
    f.ahead = this.glance?.contact ?? null;
  }
  /** The ship that has been picked out, if that is what is in the sights. */
  private get chosen(): Contact | null { return this.locals.traffic?.contacts.find((c) => c === this.combat.foe) ?? null; }
  /** Who would answer: the ship picked out, unless it is off to one side and something else is not. */
  private callee(): ReturnType<Locals['hailable']> {
    const c = this.chosen, look = V().set(0, 0, -1).applyQuaternion(this.camQuat), from = this.flight.pos;
    const mine = c && c.pos.distanceTo(from) - c.radius < 15e3 ? { name: c.name, kind: c.kind, faction: c.faction, contact: c } : null;
    if (mine && this.combat.held && look.angleTo(V().copy(c!.pos).sub(from)) < 0.5) return mine;
    return this.locals.hailable(from, look, this.glance?.contact) ?? mine;
  }
  /** Flies over to the ship picked out, or the one in view, and stays with it. */
  private goBeside(c = this.glance?.contact ?? this.chosen) {
    const f = this.flight;
    if (f.tail) {
      f.tail = null;
      return this.tell('You have the controls');
    }
    if (!c) return this.tell('No ship selected. Point at one and press T');
    if (f.mode !== 'fly') return this.tell(f.mode === 'pulse' ? 'You cannot follow a ship in pulse. Press S to slow down first' : 'You cannot follow a ship while landed. Press W to take off');
    if (c.hostile && !c.boardable) return this.tell('You cannot fly alongside a ship that is attacking you');
    this.combat.hold(c);
    f.auto = false;
    f.tail = c;
    this.audio.confirm();
    this.done('beside');
  }
  private stepShip(dt: number) {
    const i = this.input, f = this.flight;
    i.steer(dt, this.save.look);
    if (i.pressed('KeyX') && !this.deals.jettison()) this.tell('No illegal cargo to throw overboard');
    const fast = this.wild.held(); if (i.pressed('KeyJ')) this.tell(fast ?? f.togglePulse());
    this.govern();
    const talking = this.speakUp();
    const prey = f.mode === 'fly' && !this.breach.contact ? this.boarding.near(f.pos) : null;
    const vault = this.saga.vault;
    const odd = f.mode === 'fly' ? this.strange.atDoor(f.pos) : null;
    if (odd && i.pressed('KeyL')) { this.hush(); this.radio.bye(); if (this.strange.enter()) return; }
    else if (i.pressed('KeyL') && f.mode === 'fly' && !talking && this.wild.act()) { this.wild.act()!.do(); if (this.mode !== 'ship') return; }
    else if (this.stepBreach(dt)) { /* L is busy. */ }
    else if (i.pressed('KeyL') && !prey && vault && f.mode === 'fly' && vault.near(f.pos)) {
      this.hush();
      vault.dock(f);
      this.chase.quat.copy(f.quat);
      this.fade = 0;
      this.audio.gear();
    } else if (i.pressed('KeyL') && prey) {
      this.radio.bye();
      f.auto = false;
      if (this.boarding.dock(prey, f)) this.audio.gear();
      else this.tell('Could not dock: the ship moved away');
    } else if (i.pressed('KeyL')) {
      const was = f.mode;
      const why = f.toggleLanding();
      if (f.mode === 'landing' && was !== 'landing') {
        this.audio.gear();
        if (why) this.hud.toast(why);
        else if (f.berth && f.berth.station === this.command.ship) this.hud.toast('Docking with your command ship');
        else if (f.berth) this.hud.toast(`Docking at ${f.berth.station.def.name}`, this.locals.answer(f.berth.station.def.faction, f.berth.station.def.name, 0));
      } else this.tell(why);
    }
    if (i.pressed('KeyV')) this.swapView();
    if (i.pressed('Tab')) {
      // Places with people first, nearest first, then empty worlds.
      const ps = this.locals.marks.filter((m) => m.body === f.attached || (!isSpot(m) && !m.city)).map((m) => ({ m, d: m.pos.distanceTo(f.pos) + (this.locals.portOf(m) || m.spot || m.station ? 0 : 1e14) })).sort((x, y) => x.d - y.d).map((x) => x.m);
      const k = f.target ? ps.indexOf(f.target) : -1;
      f.target = ps[(k + 1) % ps.length]!;
      this.audio.blip();
    }
    if (i.pressed('KeyT')) this.pickTarget();
    if (i.pressed('KeyQ')) this.goBeside();
    if (i.pressed('KeyG')) { if (this.talk.isOpen) this.hush(); else if (!this.saga.hail(f.pos)) this.hail(); }
    if (!talking && i.pressed('KeyK')) return this.goAft();
    if (i.pressed('KeyE')) {
      if (f.mode === 'landed') {
        this.stepOut();
        return;
      }
      if (!talking) return this.goAft();
    }
    const steering = f.mode !== 'landed', inp = {
      x: steering ? i.stick.x : 0, y: steering ? i.stick.y * (this.save.invertY ? -1 : 1) : 0,
      roll: (i.held('KeyA') ? 1 : 0) - (i.held('KeyD') ? 1 : 0),
      lift: (i.held('Space') ? 1 : 0) - (i.held('KeyC', 'ControlLeft') ? 1 : 0),
      throttleUp: i.held('KeyW'), throttleDown: i.held('KeyS'), boost: i.held('ShiftLeft', 'ShiftRight'),
    };
    if (f.mode === 'fly') this.wild.push(f.pos, f.vel, dt);
    if (f.mode !== 'fly' || !this.wild.steer(dt, inp, f)) { f.update(dt, inp); if (f.mode === 'fly' && sky.gale.lengthSq() > 1) f.pos.addScaledVector(sky.gale, 0.25 * dt); this.shun(); this.shy(); }
    if (!talking) this.keysShared();
  }
  /** Keeps the ship out of whatever hangs there. */
  private shun() {
    const f = this.flight, S = this.strange, g = f.mode === 'fly' ? S.gap(f.pos) : null, r = this.ship.radius + 2; if (g === null || g > r) return;
    const n = V(), q = V(), e = 1; for (const k of ['x', 'y', 'z'] as const) { q.copy(f.pos); q[k] += e; n[k] = (S.gap(q) ?? g) - g; }
    // Eased out, not snapped, or two walls that meet pass the ship back and forth. A blow stops it; a scrape slides along.
    if (n.lengthSq() < 1e-9) n.copy(f.pos).sub(S.near!.mark.pos); if (n.lengthSq() < 1e-9) return; n.normalize(); f.pos.addScaledVector(n, Math.min((r - g) * 0.5 + 0.02, 40)); const into = -f.vel.dot(n);
    if (into > 0) { f.vel.addScaledVector(n, into * (into > 25 ? 1.15 : 1)); if (into > 25) { f.shake = Math.min(1, f.shake + 0.4); this.audio.land(0.6); f.throttle *= 0.4; } }
  }

  /** The same for what is out in wild space. */
  private shy() {
    const f = this.flight, S = this.wild; if (f.mode !== 'fly') return;
    const g = S.gap(f.pos), r = this.ship.radius + 2; if (!(g < r)) return;
    const n = V(), q = V(); for (const k of ['x', 'y', 'z'] as const) { q.copy(f.pos); q[k] += 1; n[k] = S.gap(q) - g; }
    if (n.lengthSq() < 1e-9) return; n.normalize(); f.pos.addScaledVector(n, Math.min((r - g) * 0.5 + 0.02, 60)); const into = -f.vel.dot(n);
    if (into > 0) { f.vel.addScaledVector(n, into * (into > 25 ? 1.15 : 1)); if (into > 25 && !S.knock(into, n)) { f.shake = Math.min(1, f.shake + 0.4); this.audio.land(0.6); f.throttle *= 0.4; } }
  }
  /** The player's ship is hit, by anything at all. */
  private strikeMe(damage: number, at: THREE.Vector3) { const n = this.wild.ward(damage, at); if (n > 0) this.combat.take(n, at, this.me); }
  /** Out at another star, by some way that is not a warp. */
  private elsewhere(star: StarRef, id?: WildId, through = false) {
    this.cast(); this.flight.mode = 'fly'; this.flight.berth = null; if (star.seed !== this.world.sys.star.seed) { this.arrive(star, -1); this.done('warp'); this.remember(star); }
    const m = id && this.wild.spots.find((s) => s.spot.def.id === id)?.mark; if (m && through) { const f = this.flight; f.target = null; f.place(V().copy(m.pos).add(V().set(0, 0, m.spot!)), m.pos); f.vel.set(0, 0, 0); this.chase.quat.copy(f.quat); this.persist(); return; }
    this.fade = 0; if (m) this.put(m, true); else this.hud.announce(star.name, this.whose(), 6); this.persist();
  }

  /** The ship alongside that has not agreed to anything, if the grapples would reach it. */
  private unwilling(): Contact | null {
    const f = this.flight, c = this.locals.traffic?.contacts.find((q) => q === f.tail) ?? this.chosen;
    if (!c || f.mode !== 'fly' || f.berth || !c.boardable || this.boarding.willing(c) || this.boarding.deck || f.gapTo(c) > grip(c)) return null;
    // With a berth or a beach to hand, L means that, unless the ship was flown to on purpose.
    if (f.tail !== c && (f.dockable() || (f.attached && f.clear < 4000))) return null;
    return c;
  }
  /** Holding L beside somebody who said no. True while the key is spoken for. */
  private stepBreach(dt: number): boolean {
    const B = this.breach, i = this.input, f = this.flight, was = B.contact, c = was ?? this.unwilling();
    if (!c) return false;
    const gone = !!was && (f.mode !== 'fly' || !this.locals.traffic?.contacts.includes(was));
    const what = gone ? 'slip' : B.update(dt, i.held('KeyL'), was ? null : i.pressed('KeyL') ? c : null, (q) => f.gapTo(q)), lawful = c.side >= 0, name = c.title || c.name;
    if (what === 'throw') {
      this.radio.bye();
      f.auto = false;
      if (f.tail !== c) f.tail = c;
      this.audio.gear();
      this.hud.shout(name, pickOne(HELD));
    } else if (what === 'bite') {
      this.grapple.ends.forEach((p, n) => this.combat.ord.later(n * 0.09, p, c.vel, (q, v) => this.combat.ord.hullHit(q, v, 2.2)));
      this.audio.crash(0.5, 1);
      this.combat.shake = Math.max(this.combat.shake, 0.5);
      // Caught, whatever its engines think about it.
      this.locals.traffic!.heave(c.id, true);
    } else if (what === 'slip') {
      const caught = B.bitten;
      B.clear();
      if (caught && !gone) this.boarding.release(c);
      this.audio.dry();
      this.tell(gone || !c.boardable ? 'Boarding failed: the ship got away' : 'Grapples released. Hold L to try again');
    } else if (what === 'in') {
      B.clear();
      f.tail = null;
      if (lawful) this.deals.regard(c.side, -8);
      if (this.boarding.dock(c, f, true)) {
        this.audio.crash(0.7, 1);
        this.hud.toast(`You broke into the ${c.name}`, 'Press E to go aboard. The crew will attack you.');
        this.hud.shout(name, pickOne(BROKEN));
        this.done('force');
      } else { this.boarding.release(c); this.tell('Could not board: the ship got away'); }
    }
    return !!B.contact || !!what;
  }

  private pickTarget() {
    let best: Mark | null = null, bd = 0.5;
    const f = V().set(0, 0, -1).applyQuaternion(this.camQuat), first = this.mode === 'ship' ? this.glance?.contact : undefined;
    // The one in brackets is the one you get.
    const at = (p: { pos: THREE.Vector3 }) => f.angleTo(f2.copy(p.pos).sub(this.camPos)), big = this.mode === 'helm' && this.command.moon;
    const under = big && !this.foes.some((o) => at(o) < 0.07) ? this.locals.marks.find((m) => m.key === `p${m.body.def.id}` && !m.body.def.rubble && at(m) < Math.max(0.02, Math.asin(Math.min(1, m.radius / m.pos.distanceTo(this.camPos))))) : undefined;
    if (under) { this.flight.target = under; this.pointed = 'mark'; this.audio.confirm(); this.hud.toast(under.name, 'Targeted. Press X to destroy it.'); return; }
    // In the pilot's seat "the middle" is the cross, which is on the nose and not always in the middle of the picture.
    const own = this.mode === 'ship', foe = this.combat.pick(this.foes, own ? this.flight.pos : this.camPos, own ? V().set(0, 0, -1).applyQuaternion(this.flight.quat) : f, first ?? null);
    if (foe) {
      this.pointed = 'foe';
      this.audio.confirm();
      return;
    }
    for (const p of this.locals.marks) {
      if (p.body !== this.flight.attached ? isSpot(p) || p.city : isSpot(p) && this.behind(p)) continue;
      const d = V().copy(p.pos).sub(this.camPos);
      // Small things in front of a planet should win over the planet.
      const ang = f.angleTo(d) - Math.asin(Math.min(1, p.radius / d.length())) * 0.8 - (p.station || p.spot || isSpot(p) || p.city ? 0.12 : 0);
      if (p.key === 'flag' && this.mode === 'helm') continue;
      if (p.body === this.flight.attached && !p.station && !p.spot && !isSpot(p) && !p.city && this.flight.clear < p.radius * 0.5) continue;
      if (ang < bd) {
        bd = ang;
        best = p;
      }
    }
    if (best) {
      this.flight.target = best; this.pointed = 'mark';
      this.audio.confirm();
      this.done('target');
    } else this.tell('Nothing there to target. Point at a ship or planet, then press T');
  }

  // ---- The captain's chair

  /**
   * V, wherever the player is: through somebody's eyes, or from behind them. On foot, in the saddle and at a wheel it is
   * one choice; the ship has its own, and so does a bridge. All three are kept for next time.
   */
  private swapView() {
    const S = this.save, w = this.walker, c = this.command;
    if (this.mode === 'ship') S.cockpit = this.ship.cockpit = !this.ship.cockpit;
    else if (this.mode === 'helm') { if (this.ruin.watch) this.ruin.watch = false; else S.bridge = !(c.outside = !c.outside); }
    else if (this.mode !== 'foot' || !w) return;
    else if (this.cars.at) S.third = !(this.cars.inside = !this.cars.inside);
    else if (this.mount) { const out = this.mount.view?.(); if (typeof out === 'boolean') S.third = out; }
    else S.third = w.third = !w.third;
    if (w) w.third = S.third;
    this.audio.blip();
    storeSave(S);
  }
  private stepHelm(dt: number) {
    const i = this.input, c = this.command;
    i.steer(dt, this.save.look);
    c.swing(dt, i.stick, i.held('KeyQ', 'Mouse1'), i.wheel);
    if (i.pressed('KeyE')) {
      this.mode = 'foot';
      this.slate = null;
      this.audio.blip();
      return;
    }
    if (i.pressed('KeyV')) this.swapView();
    if (i.pressed('KeyT')) this.pickTarget();
    if (i.pressed('KeyG')) this.tell(c.launch(this.locals.traffic));
    if (i.pressed('KeyX')) {
      if (c.moon) this.ruin.press(this.aimed(), c.moon.muzzle());
      else this.tell('This ship has no gun for planets. Shipyards sell a death star that does');
    }
    if (i.pressed('KeyY') && c.moon) this.tell(c.pulse());
    if (i.pressed('Tab')) {
      const n = this.pages().length, s = this.slate;
      this.slate = s?.kind === 'targets' ? (s.page + 1 < n ? { kind: 'targets', page: s.page + 1 } : null) : n ? { kind: 'targets', page: 0 } : null;
      this.audio.blip();
    }
    if (i.pressed('KeyC') && c.moon) this.askOrders();
    if (this.stepSlate()) return;
    if (i.pressed('KeyJ')) {
      if (this.ruin.busy) this.tell('You cannot jump while the gun is in use');
      else if (this.flight.target) this.hop(this.flight.target);
      else this.tell('No destination. Press T or Tab to pick one');
      if (this.mode !== 'helm') return;
    }
    this.keysShared();
  }
  /** A list along the side, picked from by number: things to point the gun at, or things to tell people to do. */
  private slate: { kind: 'targets' | 'orders'; page: number } | null = null;
  private askOrders() { this.done('orders'); this.slate = this.slate?.kind === 'orders' ? null : { kind: 'orders', page: 0 }; this.liftOpen = false; this.audio.blip(); }
  /** Everything here, sorted by what it is, nearest first, nine to a page. */
  private pages(): { title: string; items: { label: string; run(): void }[] }[] {
    const from = this.command.ship!.pos, here = encodeAddress(this.world.sys.star), by = (x: { pos: THREE.Vector3 }, y: { pos: THREE.Vector3 }) => x.pos.distanceToSquared(from) - y.pos.distanceToSquared(from), far = (m: { pos: THREE.Vector3; radius: number }) => fmtDist(Math.max(0, m.pos.distanceTo(from) - m.radius));
    const mark = (m: Mark, note: string) => ({ label: `${m.name}. ${note}${this.legion.holds(here, m.key) ? 'Yours, ' : ''}${far(m)}`, run: () => { this.flight.target = m; this.pointed = 'mark'; } });
    const ship = (o: Foe) => ({ label: `${o.title || o.name}. ${o.kind}, ${far(o)}`, run: () => { this.combat.hold(o); this.pointed = 'foe'; } });
    const marks = this.locals.marks.filter((m) => m.key !== 'flag' && !isSpot(m) && !m.city), worlds = marks.filter((m) => !m.station && !m.spot && m.key === `p${m.body.def.id}` && !m.body.def.rubble).sort(by), bad = this.foes.filter((o) => o.hostile).sort(by), rest = (this.locals.traffic?.contacts ?? []).filter((q) => !q.hostile && q.faction !== -2).sort(by);
    const lists: [string, { label: string; run(): void }[]][] = [
      ['Enemies', bad.map(ship)],
      ['Worlds', worlds.map((m) => { const n = souls(m.body.def); return mark(m, n ? 'Inhabited, ' : `${typeLabel(m.body.def)}, `); })],
      ['Stations', marks.filter((m) => m.station).sort(by).map((m) => mark(m, ''))],
      ['Trouble', [...this.trouble.marks, ...(this.doom.here ? [this.doom.here.mark] : [])].sort(by).map((m) => mark(m, `${m.kind}, `))],
      ['Wild space', this.wild.marks.filter((m) => !isMoon(m.key)).sort(by).map((m) => mark(m, ''))], ['Death stars', this.wild.marks.filter((m) => isMoon(m.key)).map((m) => mark(m, ''))],
      ['Lost property', [...this.strange.marks].sort(by).map((m) => mark(m, ''))],
      ['Other ships', rest.map(ship)],
    ];
    return lists.flatMap(([title, all]) => Array.from({ length: Math.ceil(Math.min(all.length, 27) / 9) }, (_, p) => ({ title: all.length > 9 ? `${title} ${p + 1}` : title, items: all.slice(p * 9, p * 9 + 9) })));
  }
  private slateNow(): { title: string; items: { label: string; run(): void }[] } | null {
    const s = this.slate, c = this.command;
    if (!s || !c.ship) return null;
    if (s.kind === 'targets') return this.pages()[s.page] ?? null;
    return { title: 'Orders', items: this.legion.orders(this.aimed(), encodeAddress(this.world.sys.star), this.world.sys.civ.faction?.id ?? -1, this.locals.traffic, c.ship).map((o) => ({ label: o.label, run: () => this.tell(o.run()) })) };
  }
  /** True if a number was used up. */
  private stepSlate(): boolean {
    if (!this.slate || this.talk.isOpen) return false;
    const k = Array.from({ length: 9 }, (_, n) => n).find((n) => this.input.pressed(`Digit${n + 1}`, `Numpad${n + 1}`));
    if (k === undefined) return false;
    const it = this.slateNow()?.items[k];
    if (!it) return false;
    this.slate = null;
    this.audio.confirm();
    it.run();
    return true;
  }
  /** What the gun would shoot at if X were pressed now. */
  private aimed() { return Ruin.read(this.pointed === 'foe' ? this.combat.foe : null, this.flight.target, this.doom.here); }
  private takeChair() {
    if (this.armed.drawn) this.armed.draw(false, this.walker);
    this.mode = 'helm';
    this.input.stick.x = this.input.stick.y = 0;
    this.command.outside = this.save.bridge === null ? !!this.command.moon : !this.save.bridge;
    this.slate = null;
    this.audio.confirm();
    this.hud.announce(this.command.flag!.name, 'Press E to leave the chair');
  }
  /** Any ship in the armada, out of the great doors and away. */
  private takeOut(q: FleetShip) {
    const c = this.command, s = c.ship!, M = c.moon!, f = this.flight, aft = V().copy(s.sally!.dir).applyQuaternion(s.quat);
    for (const o of s.fleet) o.out = false;
    q.out = true;
    this.deals.draw(q.model);
    this.board();
    this.deals.port = null;
    f.berth = null; f.attached = null; f.mode = 'fly'; f.gear = 0;
    f.pos.copy(M.centre).addScaledVector(aft, MOON + 420);
    f.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), aft, V().set(0, 1, 0).applyQuaternion(s.quat)));
    f.vel.copy(aft).multiplyScalar(160).add(s.vel); f.throttle = 0.5;
    this.chase.quat.copy(f.quat);
    this.fade = 0;
    this.audio.gear();
    this.hud.announce(`You are flying the ${modelOf(q.model).name}`, '');
    this.persist();
  }
  private ride(to: { name: string; pos: THREE.Vector3; face: THREE.Vector3 }) {
    const s = this.command.ship!;
    this.liftOpen = false;
    this.walker!.enter(s.toWorld(to.pos, V()), V().copy(to.face).applyQuaternion(s.quat));
    this.fade = 0;
    this.audio.gear();
    this.hud.announce(to.name, this.command.flag!.name, 2.5);
  }

  /** Places that come and go. */
  /** The Metropole has something to point at on every side. Whoever walks there is shown the nearest few, and told more about the one they look at. */
  private few(l: Sight[]): Sight[] {
    if (!this.walker || this.field.inside || !this.near?.body.def.prime) return l; const at = this.camPos, look = V().set(0, 0, -1).applyQuaternion(this.world.camera.quaternion), far = new Map(l.map((s) => [s, s.pos.distanceTo(at)])), most = this.hud.calming ? 1 : 3;
    const jobs = l.filter((s) => s.job), rest = l.filter((s) => !s.job).sort((a, b) => far.get(a)! - far.get(b)!).slice(0, most), all = [...jobs, ...rest]; let best: Sight | null = null, bk = 0.9; for (const s of rest) { const k = V().copy(s.pos).sub(at).normalize().dot(look); if (k > bk) { bk = k; best = s; } }
    return all.map((s) => (s.job || s === best ? s : { ...s, sub: '' }));
  }
  private sights(): Mark[] { return [...this.homes.sights, ...new Set([...this.field.spots(), ...this.atlas.marks()]), ...this.trouble.marks, ...(this.doom.here ? [this.doom.here.mark] : []), ...(this.saga.mark ? [this.saga.mark] : []), ...this.strange.marks, ...this.wild.shown]; }

  /** Everything about fighting that happens whether or not the player is looking. */
  private stepWar(dt: number) {
    const f = this.flight, t = this.locals.traffic, c = this.command, i = this.input, C = this.combat;
    if (!t) return;
    if (C.orbs.length !== this.world.planets.length || C.orbs[0]?.pos !== this.world.planets[0]?.pos) C.orbs = this.world.planets.map((p) => ({ pos: p.pos, radius: p.def.radius }));
    this.foes = [...t.contacts, ...this.doom.foes(), ...this.wild.foes()];
    const own = this.mode === 'ship' && !f.berth && f.mode !== 'landed', big = this.riding && c.body;
    this.me.alive = own && !this.wild.hidden;
    t.player = big ? Object.assign(c.body!, { alive: true }) as Body & { alive: boolean } : this.me;
    const free = own && f.mode === 'fly', armed = free && !this.wild.bare;
    if (own) {
      // The guns aboard, in the order they were made: numbers pick, unless they are answering somebody, and the wheel goes round.
      const guns = WEAPONS.filter((w) => this.deals.fitout.weapons.includes(w.id)), n = this.talk.isOpen ? -1 : guns.findIndex((_, k) => i.pressed(k === 9 ? 'Digit0' : `Digit${k + 1}`)), now = guns.findIndex((w) => w.id === this.deals.fitout.weapon), next = n >= 0 ? guns[n] : i.wheel && guns.length > 1 ? guns[(now + Math.sign(i.wheel) + guns.length) % guns.length] : null, name = next && C.arm(next.id);
      if (name) this.hud.toast(name, next!.how ?? next!.note);
    }
    if (this.mode === 'ship') C.update(dt, { flight: f, craft: this.ship, traffic: t, foes: this.foes, free, trigger: armed && i.held('Mouse0', 'KeyZ'), missile: armed && i.held('KeyR', 'Mouse2'), flare: armed && i.pressed('KeyY', 'Mouse1'), polite: !!f.tail || f.auto || (!!this.radio.contact && this.radio.contact === C.foe), me: this.me });
    else {
      if (big) C.sight(this.foes, c.ship!.pos, f1.set(0, 0, -1).applyQuaternion(this.camQuat), dt, this.mode === 'helm');
      C.fadeOut(dt);
    }
    c.tend(dt, t);
    this.pursuit.update(dt, t, big && c.moon && c.ship && !this.ruin.watch ? c.ship : null);
    this.legion.update(dt, t, own && f.mode !== 'takeoff' && f.mode !== 'landing' ? f : null);
    this.trouble.hushed = c.pulsing;
    if (c.ship) c.fight(dt, this.foes, t, this.mode === 'helm' ? { trigger: i.held('Mouse0'), missile: i.pressed('KeyR', 'Mouse2'), look: V().set(0, 0, -1).applyQuaternion(this.camQuat) } : null);
    this.ruin.update(dt, this.time, c.moon, t, this.foes);
    if (free) { if (c.moon && this.fend(c.moon)) this.flight.onEvent('bump'); if (this.ruin.keepOut(f.pos, f.vel, this.ship.radius)) this.flight.onEvent('bump'); }
    if ((free || (this.cabin.inside && f.mode === 'fly')) && this.doom.keepOut(f.pos, f.vel, this.ship.radius * 0.6)) this.flight.onEvent('bump');
    const body = big ? c.body! : own ? this.me : null;
    this.doom.update(dt, this.time, this.camPos, body, (damage, at) => (big ? c.take(damage, at) : this.strikeMe(damage, at)));
    this.gunnery.update(dt, this.time, big ? c.body! : own && f.mode === 'fly' ? this.me : null, big ? 420 : this.ship.radius);
    this.trouble.update(dt, { pos: this.focus(), look: V().set(0, 0, -1).applyQuaternion(f.quat), loose: free && !this.wild.calm && f.clear > 6000 && f.stationGap() > 8000, pulsing: f.mode === 'pulse', settled: this.world.sys.civ.faction?.id ?? -1, snare: () => { f.vel.clampLength(0, 500); f.shake = 1; f.auto = false; } });
    /* No news of the war down a river or on a wave: it waits. */ if (!this.wild.shut && !this.wild.bare) { this.war.update(dt); this.empire.update(dt); } if (this.rounds && this.mode !== 'warp' && work(this.rounds as never, 0.6)) this.rounds = null;
    this.locals.extra = this.sights();
    const bodies: Body[] = [...t.bodies(), ...this.doom.foes(), ...this.wild.foes()];
    if (own) bodies.push(this.me);
    if (c.body && c.ship!.pos.distanceTo(this.camPos) < 60e3) bodies.push(...c.bodies);
    C.ear.copy(this.camPos);
    C.ord.update(dt, this.time, bodies, this.camPos);
    if (big && c.beaten) {
      c.limp();
      t.calm();
      const away = this.locals.marks.find((m) => m.station && m.key !== 'flag') ?? this.locals.marks[0]!;
      this.hud.toast('Your command ship was beaten and pulled out', 'The crew is repairing it.');
      if (this.mode !== 'helm') this.mode = 'helm';
      this.hop(away);
    }
  }

  /** Nobody flies through a small moon, not even its owner. */
  private fend(m: { gap(p: THREE.Vector3): number; centre: THREE.Vector3 }): boolean {
    const f = this.flight, g = m.gap(f.pos) - this.ship.radius - 20, look = f.vel.length() * 0.5;
    if (g > look) return false;
    const n = V().copy(f.pos).sub(m.centre).normalize(), into = f.vel.dot(n) - this.command.ship!.vel.dot(n);
    if (into < 0) f.vel.addScaledVector(n, -into * (1 - Math.max(0, g) / (look + 1)));
    if (g < 0) { f.pos.addScaledVector(n, Math.min(-g, 200)); return into < -40; }
    return false;
  }

  // ---- Talking

  /** Numbers answer whoever is talking. True if somebody was. */
  private speakUp() {
    if (!this.talk.isOpen) return false;
    const i = this.input, k = Array.from({ length: 9 }, (_, n) => n).find((n) => i.pressed(`Digit${n + 1}`, `Numpad${n + 1}`));
    if (i.pressed('Escape') || (this.walker && i.pressed('KeyE'))) this.hush();
    else if (k !== undefined) {
      this.audio.blip();
      this.talk.choose(k);
    }
    return true;
  }
  /** Ends any conversation. */
  private hush() {
    if (!this.talk.isOpen) return false;
    this.counter.leave();
    this.radio.bye();
    this.talk.close();
    return true;
  }

  // ---- Other people's ships

  private takeSeat() {
    const B = this.boarding, c = B.ship!;
    if (B.guest) return this.talk.open({
      name: c.name, title: 'Pilot’s chair', css: FACTIONS[c.faction]?.css, line: 'The pilot looks at you, then at the chair, then at you.',
      options: [
        { label: 'Up you get. This is my ship now', note: 'They will not like it', pick: () => { this.talk.close(); B.turn(); } },
        { label: 'Just admiring the upholstery', pick: () => this.hush() },
      ],
    });
    if (B.fight?.standing && B.fight.alarmed) return this.tell('You cannot take the ship while its crew is shooting. Defeat them first');
    if (B.fight?.standing) return this.tell('You cannot take the ship until its crew is defeated');
    this.audio.confirm();
    this.talk.open({
      name: c.name, title: 'Pilot’s chair', css: FACTIONS[c.faction]?.css ?? '#ff8a70', line: 'The crew is defeated. What do you want to do with the ship?',
      options: [
        { label: 'Take the ship', note: 'Take this ship and fly it', pick: () => this.takeShip() },
        { label: 'Call a salvage crew', note: `${cr(B.worth)}, paid now`, pick: () => this.scrap() },
        { label: 'Leave it for now', pick: () => this.hush() },
      ],
    });
  }
  /** Out of somebody else's ship and into whatever is left. */
  private strike() {
    const c = this.boarding.ship!;
    this.talk.close();
    this.trouble.taken(c);
    this.saga.found(c);
    this.board();
    this.boarding.end();
    this.locals.traffic!.remove(c.id);
    this.flight.mode = 'fly';
    this.flight.berth = null;
    this.flight.throttle = 0;
  }
  private takeShip() {
    const B = this.boarding, c = B.ship!, id = B.id, goods = B.cargo, pos = c.pos.clone(), quat = c.quat.clone(), was = this.deals.model.name, f = this.flight;
    this.strike();
    const r = this.deals.seize(id, Math.max(0.4, c.hull / c.hullMax), goods);
    this.fade = 0;
    this.audio.discover();
    f.place(pos, V().set(0, 0, -100).applyQuaternion(quat).add(pos), V().set(0, 1, 0).applyQuaternion(quat));
    f.vel.set(0, 0, 0);
    f.throttle = 0;
    this.chase.quat.copy(f.quat);
    this.placeCamera(0);
    this.hud.announce(`The ${c.name} is yours`, `Your old ship, the ${was}, waits for you at any port.${r.kept ? ` ${r.kept} units of cargo came with it.` : ''}`, 7);
    if (tooBig(id)) this.hud.toast('This ship is too big to land', 'Dock at a station instead. Any shipyard will buy it.');
    else this.hud.toast('Keep it or sell it', 'Any shipyard will buy it.');
    if (r.cramped) this.hud.toast('Your hold is over full', 'Your cargo moved with you. Sell some before you can carry more.');
    this.persist();
  }
  private scrap() {
    const pay = this.boarding.worth, name = this.boarding.ship!.name;
    this.strike();
    this.deals.earn(pay);
    this.hud.announce(`${cr(pay)} for the ${name}`, 'Sold to a salvage crew.');
  }

  private hail() {
    const h = this.callee();
    if (!h) {
      this.tell('Nobody in range to hail. Fly closer to a ship or station');
      return;
    }
    this.audio.confirm();
    this.done('hail');
    if (h.contact) {
      this.locals.traffic!.react(h.contact.id);
      this.combat.hold(h.contact);
      this.radio.open(h.contact);
      return;
    }
    this.hud.read(`${h.name}, ${h.kind.toLowerCase().replace(/^(compact|assembly|rustwake|choir|verdant)/, (m) => m[0]!.toUpperCase() + m.slice(1))}`, this.locals.answer(h.faction, h.name, this.talks++));
  }

  // ---- On foot

  private stepOut() {
    const b = this.flight.body, berth = this.flight.berth;
    const on: Footing = berth ? new DeckFooting(berth.station) : new GroundFooting(b, () => (this.locals.city && this.near?.body === b ? this.locals.city.layout : null), (p, r) => { if (this.locals.bazaar?.body === b) this.locals.bazaar.collide(p, r); if (this.near?.body === b && !this.cars.at) this.cars.collide(p, r); if (this.near?.body === b) this.field.collide(p, r); }, () => (this.downtown.here?.body === b && this.downtown.inside(this.walker?.pos ?? V(), 60) ? this.downtown.here : this.homes.here?.body === b ? this.homes.here : null), this.field);
    const prize = berth?.station === this.boarding.deck ? this.boarding.deck : null, vault = berth && berth.station === this.saga.vault?.deck ? this.saga.vault : null;
    this.goOut();
    const w = this.walker = new Walker(on);
    w.third = this.save.third;
    const at = this.ship.ramp.clone().add(V().set(-3.5, 0, -1)).applyQuaternion(this.flight.quat).add(this.flight.pos);
    const look = V().set(-1, 0, -0.7).applyQuaternion(this.flight.quat);
    this.gate = null;
    if (prize) {
      this.gate = prize.airlock.pos;
      w.enter(prize.toWorld(this.gate, V()), V().copy(prize.airlock.face).applyQuaternion(prize.quat));
      w.pos.copy(this.gate);
    } else if (vault) {
      const l = vault.deck.lock;
      this.gate = l.pos;
      w.enter(vault.deck.toWorld(l.pos, V()), V().copy(l.face).applyQuaternion(vault.deck.quat));
      vault.enter();
      this.locals.room = vault.deck;
      this.fade = 0;
      this.hud.announce(vault.deck.def.name, '', 7);
    } else if (berth?.aside) {
      // Too big for the hall, so the station sent a shuttle.
      const d = berth.station.docks[0]!;
      w.enter(berth.station.toWorld(d.pos, V()), V().set(berth.station.side, 0, -0.2).applyQuaternion(berth.station.quat));
      this.gate = w.pos.clone();
      this.hud.toast('A shuttle brought you across', 'Your ship is too big for the hall. Go back to the shuttle to leave.');
    } else {
      // Out of the door and looking at whatever they came for, if there is a place close by.
      const roll = this.near?.body === b && b.terrain ? rollOf(b) : null, here = roll?.all ? this.near!.body.toLocal(at, V()) : null, s = here && roll!.near(here)[0];
      if (s) { const to = s.dir.clone().multiplyScalar(b.def.radius + s.h), d = to.distanceTo(here); if (d < s.radius + 350 && d > s.radius * 0.5) look.copy(to).applyQuaternion(b.quat).add(b.pos).sub(at).normalize(); }
      w.enter(at, look);
    }
    this.locals.meet(on);
    // Through the door in the dark: a street full of people is a lot to meet in one frame, and this way nobody sees them arrive.
    if (on.body && this.locals.city) { this.fade = 0; this.patience = 1.5; this.settled = 0; }
    w.onStep = () => {
      const g = berth ? 'rock' : this.underfoot(b, w.pos);
      this.audio.step(g);
      if (w.on.body && !this.paved(b, w.pos)) this.scuff.step(b, w.pos, w.vel, g, this.wading(b, w.pos));
    };
    w.onLand = (v) => { this.audio.land(v * 0.4); if (w.on.body && !this.paved(b, w.pos)) this.scuff.land(b, w.pos, v, this.underfoot(b, w.pos), this.wading(b, w.pos)); };
    w.onJump = () => this.audio.jump();
    this.mode = 'foot';
    this.ship.cockpit = false;
    if (this.doorstep) this.toDoor(); else if (on.body?.def.prime && !berth) { const L = this.locals.city?.layout, w = L && wardOf(L, on.body.toLocal(this.flight.pos, V())); if (w) this.usher(WARDS[w].name, WARDS[w].about); else this.hud.calm(3); }
    this.muster();
    if (prize) {
      this.boarding.enter();
      // Anybody who was in on it last time is still in there.
      for (const a of this.boarding.fight?.allies ?? []) this.cabin.mates?.hidden.add(a.id);
      this.fade = 0;
    }
    this.done('exit');
    this.persist();
  }

  /** Down a hole, or back up out of it. */
  private indoors(r: Room | null, at: THREE.Vector3, face: THREE.Vector3) {
    const was = this.walker!, armed = this.armed.drawn, d = r?.deck;
    this.hush();
    this.cabin.scatter();
    this.locals.part();
    this.armed.join(null);
    this.hole?.dispose(); this.hole = null;
    this.locals.room = d ?? null;
    const w = this.walker = new Walker(d ? new DeckFooting(d) : this.under ?? was.on), q = w.on.quat;
    this.under = d ? was.on : null;
    w.third = this.save.third;
    w.enter(at.clone().applyQuaternion(q).add(w.on.pos), face.clone().applyQuaternion(q));
    w.pos.copy(at);
    w.onJump = () => this.audio.jump();
    if (d) { this.stepWas = { step: was.onStep, land: was.onLand }; w.onStep = () => this.audio.step('rock'); w.onLand = (v) => this.audio.land(v * 0.4); }
    else { w.onStep = this.stepWas.step; w.onLand = this.stepWas.land; }
    this.world.sealed = d ? d.glow : null; this.world.shut = !!d;
    // Behind a shut door nobody sees the ship, which was a hundred thousand triangles of every room.
    this.ship.setVisible(!d);
    // Somewhere dark, the lamp sees to itself, and is put back as it was.
    if (r?.lamp) { this.lampWas = this.lamp; this.lamp = true; } else if (!r && this.lampWas !== null) { this.lamp = this.lampWas; this.lampWas = null; }
    this.gate = null;
    this.fade = 0;
    if (r?.throng) this.locals.people = r.throng(w.on);
    else if (d) {
      // Somewhere to fire a gun in, until the room has a fight of its own.
      this.hole = new Firefight(d as never, { kit: this.armed.kit, frame: d, guards: [], view: new FightScene(this.world, { max: 1 }) });
      this.hole.quarry = this.field.quarry;
      this.armed.join(this.hole);
    }
    if (armed) this.armed.draw(true, w);
    if (!d) this.locals.meet(w.on);
    this.muster();
  }
  private hole: Firefight | null = null;
  private lampWas: boolean | null = null;
  private under: Footing | null = null;
  private stepWas = { step: () => {}, land: (_v: number) => {} };

  // ---- At home, between places

  // ---- Lost property

  /** Out of the ship and into somewhere that is not quite anywhere. */
  private crossOver(r: Realm) {
    const f = this.flight; this.hush(); this.radio.bye(); this.combat.clear(); this.others.clear();
    f.vel.set(0, 0, 0); f.throttle = 0; f.auto = false; f.tail = null;
    this.locals.part(); this.lampWent = this.lamp;
    const w = this.walker = new Walker(new RealmFooting(r)), q = r.quat;
    w.third = this.save.third;
    w.enter(V().copy(r.door.pos).applyQuaternion(q).add(r.pos), V().copy(r.door.face).applyQuaternion(q)); w.pos.copy(r.door.pos);
    w.onStep = () => { const s = this.strange.inside?.step ?? 'rock'; if (s) this.audio.step(s); };
    w.onLand = (v) => this.audio.land(v * 0.4);
    w.onJump = () => this.audio.jump();
    this.gate = null; this.mode = 'foot'; this.ship.cockpit = false; this.ship.setVisible(false); this.fade = 0;
    this.world.sealed = r.glow; this.world.eye = r.eye;
    this.audio.gear(); this.hud.announce(r.name, '', 5); this.persist();
  }
  private crossBack(anyway = false) {
    if (!this.strange.inside && !anyway) return;
    this.hush(); this.armed.drop(); this.hud.setForce(null); this.audio.jet(false); this.walker = null; this.others.clear();
    this.strange.shut();
    this.world.sealed = null; this.world.sealedSun = null; this.world.eye = null; this.lamp = this.lampWent;
    this.ship.setVisible(true);
    // Come by a door of their own: back to where they were standing.
    const was = this.stay; this.stay = null;
    if (was) {
      const w = this.walker = was; w.third = this.save.third; w.vel.set(0, 0, 0);
      this.fade = 0; this.locals.meet(w.on); this.muster(); this.audio.confirm(); this.persist(); return;
    }
    this.mode = 'ship'; this.ship.cockpit = this.save.cockpit; this.chase.quat.copy(this.flight.quat); this.fade = 0;
    this.audio.confirm(); this.persist();
  }
  /** Whoever stands where the player left from, when they left on foot; and whether the lamp was on. */
  private stay: Walker | null = null; private lampWent = false;
  /** Came off worst in there. Nobody pays for it. */
  private comeTo() {
    const r = this.strange.inside!, w = this.walker!, q = r.quat; this.armed.kit.heal(); this.fade = 0;
    if (r.fell?.()) return;
    w.enter(V().copy(r.door.pos).applyQuaternion(q).add(r.pos), V().copy(r.door.face).applyQuaternion(q)); w.pos.copy(r.door.pos);
    this.hud.toast('You were knocked out', 'You woke up where you came in.');
  }
  private stepStrange(dt: number, talking: boolean, w: Walker) {
    const i = this.input, A = this.armed, r = this.strange.inside!, still = talking || !!r.held;
    if (A.kit.hull <= 0) return this.fall();
    const k = 0.0021 * this.save.look * (A.drawn && A.fight ? A.fight.steady : 1), aiming = A.drawn && (A.fight?.ads ?? 0) > 0.4, h = (...c: string[]) => i.held(...c);
    w.update(dt, still ? { lookX: talking ? 0 : i.dx * k, lookY: talking ? 0 : i.dy * k * (this.save.invertY ? -1 : 1), x: 0, z: 0, sprint: false, jump: false, jet: false } : {
      lookX: i.dx * k + ((h('ArrowRight') ? 1 : 0) - (h('ArrowLeft') ? 1 : 0)) * dt * 1.8, lookY: (i.dy * k + ((h('ArrowDown') ? 1 : 0) - (h('ArrowUp') ? 1 : 0)) * dt * 1.2) * (this.save.invertY ? -1 : 1),
      x: (h('KeyD') ? 1 : 0) - (h('KeyA') ? 1 : 0), z: (h('KeyW') ? 1 : 0) - (h('KeyS') ? 1 : 0), sprint: !aiming && h('ShiftLeft', 'ShiftRight'), jump: i.pressed('Space'), jet: h('Space'), down: h('KeyC'),
    });
    this.audio.jet(w.jetting);
    // The ship left on a planet turns with it, and finishes any landing.
    if (this.stay) this.flight.update(dt, { x: 0, y: 0, roll: 0, lift: 0, throttleUp: false, throttleDown: false, boost: false }); else this.flight.vel.set(0, 0, 0);
    if (talking) return;
    if (!r.held) {
      A.keys(i, w, true, dt);
      if (i.pressed('KeyQ')) { A.draw(!A.drawn, w); this.done('draw'); }
      const far = this.strange.use(dt); this.hud.setForce(far, far === null ? '' : this.strange.act?.label ?? '');
      if (!this.strange.inside) return;
    }
    if (i.pressed('KeyV')) this.swapView();
    if (i.pressed('KeyG')) { this.android.wave(); this.done('wave'); }
    // The rest of the desk, less what would take the player somewhere else without the realm knowing.
    if (i.pressed('KeyO')) this.openDesk('journal');
    if (i.pressed('KeyN')) this.openDesk('places');
    if (i.pressed('KeyB')) this.openDesk('work');
    if (i.pressed('KeyM')) { if (this.onPrime()) { this.done('primemap'); openPrime(this.outdoors); } else this.openMap(); }
    if (i.pressed('KeyF')) this.tell('There is nothing to scan in here');
    if (i.pressed('KeyI')) this.tell('There is no street map in here');
    if (i.pressed('Tab')) this.openDesk('pack');
    if (i.pressed('KeyJ')) this.outfit.quick();
    if (i.pressed('KeyH')) { this.lamp = !this.lamp; this.audio.blip(); }
    if (i.pressed('KeyU')) { this.hidden = !this.hidden; this.hud.show(!this.hidden); }
    if (i.pressed('Escape', 'KeyP')) this.setPaused(true);
  }
  private showStrange(marks: Marker[]) {
    const h = this.hud, S = this.strange, r = S.inside!, w = this.walker!, a = S.act, p: [string, string][] = [];
    for (const s of S.sights()) marks.push({ key: s.key, pos: V().copy(s.pos).applyQuaternion(r.quat).add(r.pos), label: s.label, sub: s.sub, icon: s.icon, css: s.job ? undefined : s.css, kind: s.job ? 'job' : 'poi', edge: s.edge });
    if (!r.held) { if (a) p.push([a.hold ? 'Hold E' : 'E', a.off ? `${a.label} (${a.off})` : a.label]); if (this.armed.drawn) p.push(['R', 'Reload'], ['Q', 'Put it away']); }
    p.push(...(r.prompts?.() ?? []));
    h.setMenu('', null); h.setStrip(null); h.setFlight(w.speed, null, 0, false); h.setStick(0, 0, r.held ? 'none' : 'foot'); h.setJet(r.held ? null : w.fuel);
    h.setPrompts(this.talk.isOpen ? [] : p);
  }

  /** Up out of the seat, or in through the lock. */
  private goAft(lock = false) {
    const f = this.flight, id = this.save.purse.ship;
    if (!this.cabin.has(id)) return this.tell('You cannot get up: this ship has no cabin');
    if (f.mode === 'takeoff' || f.mode === 'landing') return this.tell('You cannot get up while the ship is landing or taking off');
    if (this.combat.threat < 30e3) return this.tell('You cannot get up while enemies are near');
    if (f.mode === 'pulse' && !f.auto) {
      if (!f.target) return this.tell('You cannot get up in pulse without a target. Press Tab to pick one');
      f.auto = true;
    }
    this.hush();
    const home = this.cabin.open(id, this.ship, this.me.half!), at = lock ? home.airlock : home.seat;
    if (!f.auto) f.throttle = 0;
    this.cabin.follow(f);
    home.inside = true;
    home.cargo = this.deals.used / Math.max(1, this.deals.room);
    home.trophies = this.save.read.length + this.save.purse.score.prizes + this.save.purse.score.engines * 2;
    this.locals.part();
    this.locals.room = home.deck;
    const w = this.walker = new Walker(new DeckFooting(home.deck));
    w.third = this.save.third;
    // Turned away from the console, unless there is more to see coming in.
    w.enter(home.toWorld(at.pos, V()), V().copy(at.face).multiplyScalar(lock ? 1 : -1).applyQuaternion(home.quat));
    w.onStep = () => this.audio.step('rock');
    w.onLand = (v) => this.audio.land(v * 0.4);
    w.onJump = () => this.audio.jump();
    this.gate = null;
    this.mode = 'foot';
    this.ship.cockpit = false;
    this.ship.setVisible(false);
    this.fade = 0;
    this.muster();
    this.audio.gear();
    this.done('aft');
    this.hands.bark('home');
  }
  /** Puts away whatever room the player was in. */
  private goOut() {
    if (this.cabin.home) this.cabin.home.inside = false;
    this.saga.vault?.leave();
    this.locals.room = null;
    this.cabin.scatter();
    this.ship.setVisible(true);
  }
  /** Gets the right people standing about. */
  private muster() {
    if (this.mode !== 'foot' || !this.walker) return;
    const w = this.walker, focus = this.focus(), was = this.locals.people?.waiting(focus) ?? [];
    const joined = was.find((q) => this.save.purse.hands.some((h) => h.id === q.guest.id));
    this.cabin.gather(w.on, joined ? { id: joined.guest.id, pos: w.on.toLocal(joined.pos, V()) } : null);
    if (joined) this.locals.people!.excuse(joined.guest.id);
  }
  /** One of the crew, close enough to talk to. T always does it; E only when there is nothing else for it to do. */
  private mateHere() {
    return this.boarding.deck && this.walker!.on.station === this.boarding.deck ? null : this.cabin.mates?.nearest(this.walker!.pos, 2.2) ?? null;
  }
  private confide(id: string) {
    this.audio.blip();
    this.hands.chat(id);
  }
  /** What E would do in the player's own ship. */
  private atHome(): { what: 'seat' | 'lock' | 'mate'; id: string } | null {
    const h = this.cabin.home!, p = this.walker!.pos, m = this.mateHere(), all = [{ what: 'seat' as const, id: '', d: h.seat.pos.distanceTo(p) - 1.7 }, { what: 'lock' as const, id: '', d: h.airlock.pos.distanceTo(p) - 1.9 }];
    // The crew stand where they like, and never in the way of a chair or a door.
    return all.filter((q) => q.d < 0).sort((x, y) => x.d - y.d)[0] ?? (m && { what: 'mate', id: m.id });
  }
  private stepHome() {
    const i = this.input, f = this.flight, at = this.atHome();
    if (i.pressed('KeyV')) this.swapView();
    if (i.pressed('KeyG')) this.android.wave();
    this.armed.keys(i, this.walker!, true);
    if (i.pressed('KeyQ')) { this.armed.draw(!this.armed.drawn, this.walker); this.done('draw'); }
    if (i.pressed('KeyK') || (i.pressed('KeyE') && at?.what === 'seat')) return this.board();
    const mate = this.mateHere();
    if (mate && (i.pressed('KeyT') || (i.pressed('KeyE') && at?.what === 'mate'))) this.confide(mate.id);
    else if (i.pressed('KeyE') && !at && this.touch.act) this.touch.use();
    else if (i.pressed('KeyE') && at?.what === 'lock') {
      if (f.mode !== 'landed') return this.tell('You cannot go outside in flight. Land or dock first');
      return this.stepOut();
    }
    this.keysShared();
  }
  /** The crew passing comment. */
  private murmur(dt: number) {
    const s = this.seen, p = this.save.purse, hull = this.deals.fitout.hull, D = this.doom.here;
    if (p.score.kills > s.kills) this.hands.bark('kill');
    if (p.score.prizes > s.prizes) this.hands.bark('prize', true);
    if (hull < 0.5 && s.hull >= 0.5) this.hands.bark('hurt', true);
    if (D && !s.engine && D.body.gap(this.flight.pos) < 900e3) {
      s.engine = true;
      this.hands.bark('engine', true);
    }
    s.kills = p.score.kills;
    s.prizes = p.score.prizes;
    s.hull = hull;
    if (this.deals.has('engineer') && hull < 1 && this.flight.mode !== 'landed') this.deals.fitout.hull = Math.min(1, hull + dt * 0.0025);
    const k = this.armed.kit;
    if (this.deals.has('medic') && this.mode === 'foot' && k.hull < FRAME.hull) k.hull = Math.min(FRAME.hull, k.hull + dt * 3);
  }

  private stepFoot(dt: number) {
    const i = this.input, w = this.walker!, talking = this.speakUp(), A = this.armed;
    if (this.mode !== 'foot' || this.walker !== w) return;
    // A conversation is no reason to wait.
    if (talking && this.talk.isOpen && i.pressed('KeyQ')) { this.hush(); if (!A.drawn && !this.cars.at && !this.mount) A.draw(true, w); return; }
    if (this.strange.inside) return this.stepStrange(dt, talking, w);
    if (this.cars.at) return this.stepDrive(dt, talking);
    if (this.mount) return this.stepRide(dt, talking, this.mount);
    if (this.field.inside?.busy) { w.update(dt, { lookX: 0, lookY: 0, x: 0, z: 0, sprint: false, jump: false, jet: false }); this.audio.jet(false); this.flight.update(dt, { x: 0, y: 0, roll: 0, lift: 0, throttleUp: false, throttleDown: false, boost: false }); this.cabin.follow(this.flight); if (!talking) this.keysShared(); return; }
    this.lift = w.on.body ? this.cars.near(w.pos, this.locals.city) : null;
    // Traffic going by behind one's back is no offer of a lift.
    if (this.lift?.moving && ahead(w, (this.lift.car ?? this.lift.ride!).pos) < 0.4) this.lift = null;
    this.cars.update(dt, this.time, null, w.on, this.locals.city, w.pos);
    this.road.update(dt);
    const k = 0.0021 * this.save.look * (A.drawn && A.fight ? A.fight.steady : 1), aiming = A.drawn && (A.fight?.ads ?? 0) > 0.4;
    if (talking) w.update(dt, { lookX: 0, lookY: 0, x: 0, z: 0, sprint: false, jump: false, jet: false });
    else w.update(dt, {
      lookX: i.dx * k + ((i.held('ArrowRight') ? 1 : 0) - (i.held('ArrowLeft') ? 1 : 0)) * dt * 1.8,
      lookY: (i.dy * k + ((i.held('ArrowDown') ? 1 : 0) - (i.held('ArrowUp') ? 1 : 0)) * dt * 1.2) * (this.save.invertY ? -1 : 1),
      x: (i.held('KeyD') ? 1 : 0) - (i.held('KeyA') ? 1 : 0), z: (i.held('KeyW') ? 1 : 0) - (i.held('KeyS') ? 1 : 0),
      sprint: !aiming && i.held('ShiftLeft', 'ShiftRight'), jump: i.pressed('Space'), jet: i.held('Space'), down: i.held('KeyC'),
    });
    this.audio.jet(w.jetting);
    if (this.cabin.inside) this.govern();
    // The parked ship turns with the planet too, and keeps finishing any landing.
    this.flight.update(dt, { x: 0, y: 0, roll: 0, lift: 0, throttleUp: false, throttleDown: false, boost: false });
    this.cabin.follow(this.flight);
    const feet = w.world(V());
    const toShip = feet.distanceTo(this.flight.pos);
    if (talking) return;
    if (!this.homes.building && this.touch.keys(dt, w)) return this.keysShared();
    if (this.cabin.inside) return this.stepHome();
    const vault = this.saga.vault?.inside ? this.saga.vault : null, mate = this.mateHere();
    const guest = this.locals.people?.waiting(feet).filter((q) => q.d < (q.guest.reach ?? 2.8)).sort((x, y) => x.d - y.d)[0] ?? null;
    const B = w.on.station && w.on.station === this.boarding.deck ? this.boarding : null, keeper = this.locals.people?.keeper(feet, 2.4) ?? null;
    const stone = this.near?.stones.nearest(feet);
    const who = this.locals.people?.nearest(feet, 2.8);
    const home = this.aboard ? this.command : null, lift = home?.lift(feet) ?? null;
    if (home && this.zone !== `${home.ship!.zone}${home.ship!.complete}`) {
      this.zone = `${home.ship!.zone}${home.ship!.complete}`;
      this.locals.meet(w.on);
    }
    if (!lift) this.liftOpen = false;
    if (home?.moon && i.pressed('KeyC')) this.askOrders();
    if (this.stepSlate()) return;
    if (lift && this.liftOpen) {
      const k = lift.stops.findIndex((_, n) => i.pressed(`Digit${n + 1}`, `Numpad${n + 1}`));
      if (k >= 0) return this.ride(lift.stops[k]!);
    }
    if (this.stepBuild(w, feet)) return;
    const loading = A.keys(i, w, !this.liftOpen && !this.slate, dt);
    if (i.pressed('KeyQ')) {
      A.draw(!A.drawn, w);
      this.done('draw');
    }
    if (i.pressed('KeyV')) this.swapView();
    if (i.pressed('KeyG')) {
      this.android.wave();
      this.done('wave');
    }
    if (i.pressed('KeyE')) {
      const door = this.doorway(feet);
      if (vault && this.saga.prompt(w.pos)) {
        if (this.saga.use(w.pos)) this.board();
        return;
      }
      if (home?.atChair(feet) || home?.atThrone(feet)) {
        this.takeChair();
        return;
      }
      const own = home?.berthed(feet);
      if (own) return this.takeOut(own);
      if (B) {
        const gun = B.fight?.dropNear(w.pos) ?? -1, box = B.crateNear(w.pos);
        if (gun >= 0) {
          const id = B.fight!.take(gun)!, a = SMALL_ARM[id];
          A.take(id);
          this.audio.reload();
          this.hud.toast(`${a.name}, by ${a.maker}`, slotHint(A.kit.owned.indexOf(id)));
        } else if (B.atSeat(w.pos)) this.takeSeat();
        else if (box >= 0) B.open(box);
        else if (who && door > 5) this.chat(who.id);
        else if (door < 9) this.board();
      } else if (guest && (!keeper || guest.d < 1.7)) {
        this.audio.blip();
        this.done('talk');
        if (A.drawn) A.draw(false, w);
        if (guest.guest.meet) guest.guest.meet();
        else if (guest.guest.id === 'saga') this.saga.meet();
        else if (this.downtown.owns(guest.guest.id)) this.downtown.meet(guest.guest.id);
        else this.hands.interview(guest.guest.id);
      } else if (keeper) {
        if (A.drawn) A.draw(false, w);
        this.counter.greet(keeper);
        this.audio.blip();
        this.done('talk');
        this.done('counter');
      } else if (lift) {
        if (lift.to) return this.ride(lift.to);
        this.liftOpen = !this.liftOpen;
        this.audio.blip();
      } else if (who && door > 5 && this.addressed(w, who.pos)) this.chat(who.id);
      else if (this.field.act) this.field.use();
      else if (this.touch.act) this.touch.use();
      else if (stone && stone.dist < 32 && door > 8) this.readStone(stone.id);
      else if (this.lift && (!who || this.lift.moving || door < 5 || this.atWheel(w, who.pos))) this.getIn();
      else if (who && door > 5) this.chat(who.id);
      else if (door < 9 && this.flight.mode === 'landed') this.board();
      else if (mate) this.confide(mate.id);
    } else if (mate && i.pressed('KeyT')) this.confide(mate.id);
    if (i.pressed('KeyK') && !B && !vault && this.flight.mode === 'landed') {
      if (this.doorway(feet) > 9) this.tell('You are too far from your ship. Press R to call it');
      else if (this.cabin.has(this.save.purse.ship)) {
        this.board();
        return this.goAft(true);
      } else this.tell('This ship has no cabin to walk about in');
    }
    if (i.pressed('KeyR') && !loading) {
      if (B || vault) this.hud.toast('You cannot call the ship in here. Walk back to the airlock');
      else if (this.field.inside) this.hud.toast('You cannot call the ship underground', 'Go back outside first.');
      else if (w.on.station) this.hud.toast(toShip > 40 ? 'You cannot call the ship indoors. It is on its landing pad' : 'The ship is right here');
      else if (toShip > 40) {
        this.flight.parkNear(w.on.body!, w.pos.clone().add(V().set(0, 1, 0).cross(w.pos.clone().normalize()).normalize().multiplyScalar(30)));
        this.audio.confirm();
        this.hud.toast('The ship is on its way');
      } else this.hud.toast('The ship is right here');
    }
    this.keysShared();
  }

  // ---- Behind the wheel

  private getIn() {
    const w = this.walker!, it = this.lift;
    if (!it || !w.on.body) return;
    if (this.armed.drawn) this.armed.draw(false, w);
    this.hush();
    this.cars.inside = !this.save.third;
    const theirs = !!it.ride || it.moving || !!it.car?.lent, line = this.cars.enter(it, w.on, this.locals.city), name = this.cars.at!.label ?? modelName(this.cars.at!.seed);
    this.lift = null;
    this.audio.gear();
    this.done('drive');
    this.hud.toast(this.cars.at!.label ?? `The ${name} is yours`, 'Press E to get out.');
    const mine = theirs && this.law.robbed(this.cars.at!.seed, w.pos, !line);
    if (line) this.hud.read('Whoever was driving', mine || line);
  }
  private getOut() {
    const w = this.walker!;
    w.pos.copy(this.cars.leave());
    w.enter(w.pos.clone().applyQuaternion(w.on.quat).add(w.on.pos), V().set(0, 0, -1).applyQuaternion(this.camQuat));
    this.audio.land(0.4);
  }
  /** What the player is sitting on out in the open. */
  private mount: Mount | null = null;
  private getOn(m: Mount): boolean {
    const w = this.walker;
    if (!w?.on.body || this.mode !== 'foot' || this.cars.at || this.mount || w.dazed || this.field.inside) return false;
    this.armed.draw(false, w);
    this.mount = m; m.taken?.(true); m.view?.(this.save.third);
    this.lift = null;
    this.outdoors.free = false;
    return true;
  }
  private dismount() {
    const m = this.mount, w = this.walker;
    if (!m) return;
    this.mount = null; m.taken?.(false);
    if (!w) return;
    const look = V().set(0, 0, -1).applyQuaternion(this.camQuat);
    w.pos.copy(m.off(w.on));
    w.pose.sit = 0; w.vel.set(0, 0, 0);
    const p = w.pos.clone();
    w.enter(V().copy(p).applyQuaternion(w.on.quat).add(w.on.pos), look);
    // Whatever height it was, or a diver would come out standing on the bottom.
    if (w.on.height(p) > w.on.floor(p)) w.pos.copy(p);
  }
  private stepRide(dt: number, talking: boolean, m: Mount) {
    const i = this.input, w = this.walker!, on = w.on, k = 0.0021 * this.save.look, held = (...q: string[]) => (!talking && i.held(...q) ? 1 : 0);
    m.drive(dt, {
      yaw: talking ? 0 : i.dx * k, pitch: talking ? 0 : -i.dy * k * (this.save.invertY ? -1 : 1) + (held('ArrowUp') - held('ArrowDown')) * dt * 0.9,
      turn: held('KeyA', 'ArrowLeft') - held('KeyD', 'ArrowRight'), go: held('KeyW') - held('KeyS'), lift: held('Space') - held('KeyC', 'ControlLeft'), rush: !!held('ShiftLeft', 'ShiftRight'),
      fire: !!held('Mouse0', 'KeyZ'), aim: !!held('Mouse2'), input: i,
    }, on, this.outdoors);
    this.audio.jet(false);
    this.flight.update(dt, { x: 0, y: 0, roll: 0, lift: 0, throttleUp: false, throttleDown: false, boost: false });
    this.cars.update(dt, this.time, null, on, this.locals.city, w.pos);
    this.road.update(dt);
    // It may have thrown them off, or taken them home.
    if (this.mount !== m || this.walker !== w) return;
    w.pos.copy(m.pos); w.vel.set(0, 0, 0); w.grounded = true;
    if (talking) return;
    if (i.pressed('KeyV')) this.swapView();
    if (i.pressed('KeyQ') && !m.armed && !m.stuck?.()) { this.dismount(); this.armed.draw(true, w); return; }
    if (i.pressed('KeyE')) { const why = m.stuck?.(); if (why) this.tell(why); else this.dismount(); return; }
    this.keysShared();
  }

  private stepDrive(dt: number, talking: boolean) {
    const i = this.input, w = this.walker!, C = this.cars, on = w.on, k = 0.0021 * this.save.look, held = (...q: string[]) => (!talking && i.held(...q) ? 1 : 0);
    C.update(dt, this.time, {
      yaw: talking ? 0 : i.dx * k, pitch: talking ? 0 : -i.dy * k * (this.save.invertY ? -1 : 1) + (held('ArrowUp') - held('ArrowDown')) * dt * 0.9,
      turn: held('KeyA', 'ArrowLeft') - held('KeyD', 'ArrowRight'), go: held('KeyW') - held('KeyS'), lift: held('Space') - held('KeyC', 'ControlLeft'), rush: !!held('ShiftLeft', 'ShiftRight'),
    }, on, this.locals.city, w.pos);
    this.road.update(dt);
    // It has gone up, and the driver with it.
    if (!C.at) return;
    w.pos.copy(C.at.pos);
    this.audio.jet(false);
    this.flight.update(dt, { x: 0, y: 0, roll: 0, lift: 0, throttleUp: false, throttleDown: false, boost: false });
    if (talking) return;
    if (i.pressed('KeyV')) this.swapView();
    if (i.pressed('KeyE')) return this.getOut();
    if (i.pressed('KeyQ')) { this.getOut(); this.armed.draw(true, this.walker); return; }
    if (i.pressed('KeyR')) this.tell('You cannot call the ship from a car. Press E to get out first');
    this.keysShared();
  }

  /** Whether a place is inside a city. System space. */
  private town(p: THREE.Vector3) {
    const b = this.walker?.on.body, l = b?.toLocal(p, V()).normalize();
    return !!b?.terrain && (b.terrain.cityWorld || !!b.terrain.cityAt(l!.x, l!.y, l!.z, 1.1));
  }

  /** Claiming land, and choosing where things go on it. True if it has used this frame's keys. */
  private stepBuild(w: Walker, feet: THREE.Vector3): boolean {
    const i = this.input, H = this.homes, b = w.on.body, c = b && H.here?.body === b ? H.at(feet, 0) : null;
    if (H.building && (!c || this.mode !== 'foot')) H.stop();
    if (b && i.pressed('KeyC') && !this.armed.drawn && !w.swimming) {
      if (H.building) H.stop();
      else if (c) { H.start(); this.done('build'); }
      else if (H.claim(b, w.pos, w.look, this.time)) { this.done('claim'); this.audio.confirm(); if (this.flight.mode === 'landed') this.moor(); }
      this.audio.blip();
      return true;
    }
    if (!H.building) return false;
    if (i.pressed('Escape', 'KeyB', 'KeyN', 'KeyO', 'KeyM')) { H.stop(); return i.pressed('Escape'); }
    const by = Math.sign(i.wheel) + (i.pressed('KeyE', 'ArrowDown') ? 1 : 0) - (i.pressed('KeyQ', 'ArrowUp') ? 1 : 0);
    if (by) { H.shift(by); this.audio.blip(); }
    if (i.pressed('KeyR')) H.turn(Math.PI / 4);
    if (i.pressed('KeyX')) H.undo();
    if (i.pressed('KeyV')) this.swapView();
    if (i.pressed('KeyH')) this.lamp = !this.lamp;
    if (i.pressed('Mouse0', 'KeyZ', 'Enter') && H.put(feet)) this.audio.land(0.5);
    return true;
  }

  /** Something that is not a fight has hurt the player. Never the last of them. */
  private bruise(n: number) { if (this.armed.kit.safe || this.mount?.hurt?.(n)) return; const k = this.armed.kit, s = Math.min(k.shield, n); k.shield -= s; k.hull = Math.max(Math.min(k.hull, 12), k.hull - (n - s)); k.quiet = 0; this.armed.hurt = Math.min(1, this.armed.hurt + 0.2 + n * 0.02); }

  /** On foot somewhere in the command ship. */
  private get aboard() { return !!this.command.ship && this.walker?.on.station === this.command.ship; }
  /** Whether the passer-by in front is who E is about, and not what else is near. */
  private addressed(w: Walker, who: THREE.Vector3) { const a = this.field.act ?? this.touch.act; if (this.field.act?.first) return false; return (!!a || (!!this.lift && !this.atWheel(w, who))) && turnedTo(w, who, a?.pos ?? null); }
  /** Whether E is about the car at hand though somebody stands by: one’s own if it is anywhere in front, any other if it is looked at more squarely than they are. */
  private atWheel(w: Walker, who: THREE.Vector3) { const k = this.lift?.car; if (!k || this.lift!.moving) return false; const a = ahead(w, k.pos); return k === Garage.here?.car ? a > 0.3 : a > 0.6 && a > ahead(w, who) + 0.05; }
  /** Metres to the foot of the ship's stair, or to its side and a bit, so nobody has to go looking for the stair. From any side of any ship. */
  private doorway(feet: THREE.Vector3) {
    // Corridors are tight: a couple of metres from the lock, not from the ship.
    if (this.gate && this.walker) return this.walker.pos.distanceTo(this.gate) * (this.walker.on.station === this.boarding.deck || this.saga.vault?.inside ? 4.5 : 1.8);
    const f = this.flight, r = this.ship.radius, at = f2.copy(feet).sub(f.pos).applyQuaternion(fq.copy(f.quat).invert());
    const side = 3 + Math.hypot(Math.max(0, Math.abs(at.x) - r * 0.42), Math.max(0, at.y - r * 0.3, -this.ship.clearance - 1 - at.y), Math.max(0, Math.abs(at.z) - r * 0.86));
    return Math.min(side, f2.copy(this.ship.ramp).applyQuaternion(this.flight.quat).add(this.flight.pos).distanceTo(feet));
  }

  private chat(id: number) {
    this.done('visit');
    const said = this.locals.people!.talk(id, this.talks++), his = this.empire.local(this.world.sys.civ.faction?.id ?? -1, id, this.talks); if (his) said.line = his;
    this.audio.blip();
    this.done('talk');
    if (this.aboard) {
      this.hud.read(said.name, said.line);
      return;
    }
    // Now and then somebody knows the way to somewhere.
    const r = this.locals.rumour(), address = encodeAddress(r.star);
    if (this.talks % 4 === 0 && !this.save.places.some((p) => p.address === address)) {
      this.save.places.unshift({ name: r.star.name, address, note: `Capital of ${r.faction.name.replace(/^The /, 'the ')}` });
      storeSave(this.save);
      said.line = `If you want to see something, go to ${r.star.name}. ${r.faction.blurb} It is ${Math.round(distLy(r.star.pos, this.world.sys.star.pos)).toLocaleString('en-US')} light years, so pack lunch.`;
      this.hud.toast(`Saved in the galaxy map: ${r.star.name}`);
    }
    else if (this.talks % 4 === 2) { const h = this.word(this.talks >> 2); if (h) said.line = h; }
    this.hud.read(said.name, said.line);
  }
  private passOn(name: string, group = 'Lost property') { this.hud.toast(name, `Press N and pick ${group} to go there.`); }

  private board() {
    this.hush();
    if (this.strange.inside) { this.crossBack(); return; }
    this.boarding.leave();
    this.dismount();
    if (this.field.inside) { this.field.leave(); this.fade = 0; }
    this.goOut();
    this.armed.drop();
    this.command.ship?.relieve();
    this.gate = null;
    this.walker = null;
    this.cars.pile.settle();
    this.locals.part();
    this.audio.jet(false);
    this.mode = 'ship'; this.ship.cockpit = this.save.cockpit;
    this.chase.quat.copy(this.flight.quat);
    this.audio.confirm();
    this.done('board');
  }

  private readStone(id: string) {
    const r = this.near!.stones.read(id);
    this.hud.read(...(this.saga.stone() ?? [r.title, r.text] as const));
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
      this.hud.toast(`The monolith shows a star: ${s.name}`, `${starDescription(s.kind)}, ${distLy(s.pos, here.pos).toFixed(0)} light years away. Saved in the galaxy map.`);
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
      this.hud.toast(`${d.name}: ${typeLabel(d).toLowerCase()}`, `${Math.round(d.tempK - 273)} °C, gravity ${(d.gravity / 9.81).toFixed(2)} g. ${d.type === 'city' ? 'One city covers the whole planet.' : d.cities.length ? `${d.cities.length === 1 ? 'One city' : `${d.cities.length} cities`}.` : 'Uninhabited.'} ${d.creatures || (this.near?.body === b && this.near.life.kinds.length) ? 'Signs of life.' : d.flora ? 'Plants, but no animals.' : ''}`);
      return;
    }
    const sites = this.field.scan();
    if (sites) this.hud.toast(sites, 'Marked on screen. Press N for the full list.');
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
    if (!stone && !seen.length && !sites && !b.def.flora) this.hud.toast('Scan complete', 'Nothing found nearby.');
    this.scanned = this.scanned.filter((s) => s.until > this.time && until > 0);
  }

  // ---- Per frame

  /** Where the player is: feet, or the ship. */
  private focus(): THREE.Vector3 {
    return this.strange.inside ? this.stay?.world(V()) ?? this.flight.pos : this.walker ? this.walker.world(V()) : this.flight.pos;
  }

  private leaveBody() {
    this.others.clear();
    this.cars.clear();
    this.lift = null;
    this.havoc.far();
    this.near?.life.dispose();
    this.near?.stones.dispose();
    this.near = null;
    this.locals.part();
    this.locals.far();
    this.homes.far();
    this.field.far(); this.touch.far();
    if (this.under) this.ship.setVisible(true); this.under = null; this.world.sealed = null; this.world.shut = false;
    this.downtown.far();
    this.way.leave();
    this.flight.city = null;
  }

  /** Frames since a world came near. */
  private opened = 0;
  private tendBody(dt: number) {
    const f = this.focus();
    const b = this.world.findNearest(f);
    this.world.nearest = b;
    const alt = f.distanceTo(b.pos) - b.def.radius;
    if (this.near && (this.near.body !== b || alt > 120_000)) this.leaveBody();
    if (!this.near && !b.giant && alt < 80_000 && this.mode !== 'warp') {
      this.near = { body: b, life: new Life(this.world, b), stones: new Monoliths(this.world, b) }; this.opened = 0;
      this.near.stones.markRead(this.save.read);
      this.locals.near(b);
      this.others.listen({ life: this.near.life, people: null, pile: this.cars.pile });
      this.homes.near(b);
      this.touch.open(b, new GroundFooting(b, () => null, (p, r) => this.field.collide(p, r), () => null, this.field));
      this.field.open(b);
      const c = this.locals.city!;
      this.flight.city = c.layout.empty ? null : c.layout;
      this.havoc.near(c);
    }
    // From high up nobody misses the first frames of anything, and all their first frames in one are a hitch.
    const turn = alt > 6000 && this.near ? this.opened++ : 99;
    if (turn > 0) this.locals.city?.update(dt, this.time, f);
    if (turn > 2) this.havoc.update(this.mode === 'title' || this.mode === 'warp' ? 0 : dt, this.time);
    this.flight.plot = this.homes.here;
    if (turn > 4) this.homes.update(this.mode === 'title' || this.mode === 'warp' ? 0 : dt, { focus: f, cam: this.camPos, time: this.time, foot: this.mode === 'foot' && !!this.walker?.on.body });
    if (turn > 6 && this.mode !== 'title' && this.mode !== 'warp') this.downtown.update(dt, { focus: f, cam: this.camPos, time: this.time, body: this.near?.body ?? null, feet: this.mode === 'foot' && this.walker?.on.body ? this.cars.at?.pos ?? this.walker.pos : null, driving: !!this.cars.at });
    if (turn > 8) this.stepField(this.mode === 'title' || this.mode === 'warp' ? 0 : dt);
    if (turn > 10 && !this.field.inside) this.near?.life.update(dt, this.time, f);
    if (turn > 12) this.near?.stones.update(dt, this.time, f);
  }

  private stepTouch(dt: number) { this.outdoors.time = this.time; this.outdoors.look.set(0, 0, -1).applyQuaternion(this.camQuat); this.touch.update(dt); }
  private stepField(dt: number) {
    const o = this.outdoors, F = this.field, w = this.walker, b = this.near?.body;
    if (b) F.follow();
    this.stepTouch(dt);
    if (!b) return;
    const out = !!w && this.mode === 'foot' && (!!w.on.body || !!F.inside) && !this.cars.at;
    o.time = this.time; o.dt = dt; o.walker = out ? w : null; o.feet = out ? w!.pos : null;
    b.toLocal(this.focus(), o.near); o.look.set(0, 0, -1).applyQuaternion(this.camQuat);
    o.free = out && !this.mount && !this.talk.isOpen && !this.homes.building && !F.inside?.busy;
    F.update(dt);
    this.wanted.update(); this.frontView.update(this.mode === 'foot');
  }

  private placeCamera(dt: number) {
    const f = this.flight, cam = this.world.camera, calm = !this.save.motion, parked = f.mode === 'landed' || this.mode === 'title';
    let fov = 62;
    const ride = { pos: f.pos, quat: f.quat, vel: f.vel, free: this.mode === 'ship' && (f.mode === 'fly' || f.mode === 'pulse'), parked, boost: f.boost, pulse: f.pulse, near: f.berth && !f.berth.aside && f.mode !== 'fly' ? Math.min(1, 48 / this.ship.chase.dist) : 1, stick: this.input.stick, recoil: calm ? 0 : this.combat.recoil, jolt: calm ? STILL : this.combat.jolt };
    if (!this.walker) this.chase.watch(dt, ride);
    if (this.mode === 'helm' || (this.mode === 'warp' && this.warpS.back === 'helm')) {
      const M = this.command.moon, show = this.ruin.view(M, this.camPos, this.camQuat, V().set(0, 1, 0).applyQuaternion(this.command.ship!.quat));
      if (!show) this.command.camera(dt, this.camPos, this.camQuat, this.input.stick);
      fov = show || this.command.outside ? 55 : 68;
    } else if (this.walker && this.cars.at) {
      this.cars.camera(this.camPos, this.camQuat, this.walker.on, dt);
      fov = 62 + Math.min(18, Math.abs(this.cars.speed) * 0.13);
    } else if (this.walker && this.mount) {
      this.mount.camera(this.camPos, this.camQuat, this.walker.on, dt);
      fov = this.mount.fov?.() ?? 64;
    } else if (this.walker) {
      this.walker.camera(this.camPos, this.camQuat, dt);
      const own = this.strange.inside?.camera?.(this.camPos, this.camQuat, dt) ?? this.field.inside?.camera?.(this.camPos, this.camQuat, dt) ?? null;
      if (own !== null) { cam.fov = own; cam.updateProjectionMatrix(); return; }
      fov = 64 + this.walker.speed * 0.5;
      if (this.armed.drawn && this.armed.fight) fov = this.armed.fight.fov(66);
      fov += this.gifts.sway(this.camQuat, this.walker);
    } else if (this.mode === 'dead' && this.crash && this.havoc.view(this.camPos, this.camQuat)) {
      fov = 58;
    } else if (this.ship.cockpit) {
      this.chase.seat(this.ship.eye, ride, this.camPos, this.camQuat);
      fov = 62 + f.boost * 10 + f.pulse * 10;
    } else {
      this.chase.chase(dt, this.ship.chase, ride, this.camPos, this.camQuat);
      const b = f.body;
      if (!b.giant && this.camPos.distanceTo(b.pos) - b.def.radius < 12_000) {
        const g = b.groundHeight(this.camPos), low = Math.max(g, b.def.ocean ? 0 : -1e9) + 2.2 - (this.camPos.distanceTo(b.pos) - b.def.radius);
        if (low > 0) {
          this.camPos.addScaledVector(V().copy(this.camPos).sub(b.pos).normalize(), low);
          if (parked) lookQuat(f.pos.clone().sub(this.camPos).add(V().set(0, 3, 0).applyQuaternion(f.quat)), f.up(V()), this.camQuat);
        }
      }
      fov = 60 + f.boost * 12 + f.pulse * 14;
    }
    if (this.mode === 'ship' && !this.walker && f.mode === 'fly') { const own = this.wild.camera(this.camPos, this.camQuat, dt); if (own !== null) fov = own; }
    const sh = f.shake * (this.walker ? 0 : 1) + this.air * 0.12 + this.combat.shake * 0.8 + this.armed.shake * 0.9 + this.havoc.shake + (this.doom.shake + this.ruin.shake) * (this.mode === 'foot' && this.walker?.on.station ? 0.2 : 0.7);
    if (sh > 0.002) {
      const n = (s: number) => Math.sin(this.time * 47 * s) * Math.sin(this.time * 31.7 * s + s * 9);
      this.camQuat.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(n(1) * sh * 0.016, n(1.31) * sh * 0.016, n(0.83) * sh * 0.02)));
    }
    cam.fov += (fov - cam.fov) * (dt === 0 ? 1 : damp(this.armed.drawn ? 18 : this.mode === 'ship' ? 6 : 4, dt));
    cam.updateProjectionMatrix();
  }

  /** After a frame that went wrong half way: keys must not count twice, and whatever is there still gets drawn. */
  /** For when there may be no other chance. */
  saveNow() { this.persist(); }
  recover() {
    this.input.endFrame();
    try { this.world.draw(); } catch { /* Next time, perhaps. */ }
  }
  step(dt: number) {
    const i = this.input;
    this.cheats.tick();
    if (this.console.isOpen) {
      this.audio.update(dt, { mode: 'map', throttle: 0, boost: 0, pulse: 0, speed: 0, air: 0, wind: 0, water: 0, night: 0, life: 0 });
      i.endFrame();
      return;
    }
    const C = this.deals.cheats, K = this.armed.kit;
    K.safe = C.god;
    K.endless = C.ammo;
    if (C.ammo && this.walker) this.walker.fuel = 1;
    if (this.map.isOpen) {
      this.time += dt;
      this.war.work(5); this.map.update(dt);
      this.map.draw();
      this.audio.update(dt, { mode: 'map', throttle: 0, boost: 0, pulse: 0, speed: 0, air: 0, wind: 0, water: 0, night: 0, life: 0 });
      i.endFrame();
      return;
    }
    if (this.desk.isOpen || this.way.big.isOpen || this.sheet.isOpen) {
      if (this.way.big.isOpen) this.way.big.update(dt);
      else { this.atlas.work(7); this.book.work(5); this.war.work(7); }
      this.audio.update(dt, { mode: 'map', throttle: 0, boost: 0, pulse: 0, speed: 0, air: 0, wind: 0, water: 0, night: 0, life: 0 });
      i.endFrame();
      return;
    }
    if (this.paused) {
      if (i.struck('Escape', 'KeyP')) this.setPaused(false);
      i.endFrame();
      return;
    }
    if (this.mode === 'foot') i.look(dt);
    dt *= this.combat.tempo(dt, this.save.motion && this.mode === 'ship');
    newFrame(dt, this.fade < 0.15 || this.mode === 'warp', this.fade < 0.15 && this.mode !== 'warp' && this.mode !== 'title');
    this.save.time = this.time += dt;
    const w = this.world, f = this.flight;
    w.spinPlanets(this.time);
    this.combat.ord.carry(this.camPos);
    const cmd = this.command, stick = i.stick;
    cmd.stations = this.locals.stations;
    cmd.move(dt, this.mode === 'helm' ? { yaw: i.held('KeyQ', 'Mouse1') ? 0 : stick.x, pitch: i.held('KeyQ', 'Mouse1') ? 0 : -stick.y * (this.save.invertY ? -1 : 1), up: i.held('KeyW'), down: i.held('KeyS'), slide: (i.held('KeyD') ? 1 : 0) - (i.held('KeyA') ? 1 : 0), lift: (i.held('Space') ? 1 : 0) - (i.held('KeyZ') ? 1 : 0), boost: i.held('ShiftLeft', 'ShiftRight') } : null, (p) => Math.min(this.doom.gap(p), this.ruin.gap(p), (this.strange.gap(p) ?? Infinity) - 900, ...this.locals.stations.map((q) => q.pos.distanceTo(p) - q.radius - 900)), cmd.moon ? this.ruin.heading(cmd.moon, this.slew) : null);
    sea.t = this.time;
    f.carry();
    w.camera.userData.focus = this.focus();
    if (cmd.ship) cmd.ship.manned = this.mode === 'helm';
    // Whoever is shut up in something wild is nowhere that ordinary ships go.
    if (this.locals.traffic) this.locals.traffic.hush = this.wild.calm;
    this.locals.update(dt, this.time, this.wild.shut ? ASIDE : this.focus(), this.riding ? cmd.ship!.vel : this.walker && !this.cabin.inside ? STILL : f.vel, this.camPos);
    if ((this.boarding.deck || this.saga.vault) && f.berth) f.carry();
    this.cabin.follow(f);
    if (this.boarding.won) this.done('fight');
    this.boarding.update(dt, f, this.boarding.inside ? this.walker?.pos ?? null : null, this.cabin.feet());
    this.stepSaga(dt);
    if (this.mode !== 'title' && this.mode !== 'warp') this.strange.update(dt, { ship: f.pos, walker: this.walker, free: this.mode === 'foot' && !this.talk.isOpen, time: this.time });
    if (this.mode !== 'title' && this.mode !== 'warp' && this.mode !== 'dead') { this.tick = dt; this.wild.update(dt, !!this.strange.inside); }
    if (this.summoned) this.stepSummons();
    if (!this.wild.in) { this.stepOdd(dt); this.stepPrime(dt); } this.nowhere.update(dt);
    if (this.nowhere.open && this.mode === 'ship' && !this.talk.isOpen && i.pressed('KeyH')) { i.eat('KeyH'); this.nowhere.answer(); }
    // Held by one of their own powers: nothing else moves them.
    if (this.gifts.update(dt)) { if (this.mode === 'foot' && (!this.strange.inside || this.stay)) { f.update(dt, { x: 0, y: 0, roll: 0, lift: 0, throttleUp: false, throttleDown: false, boost: false }); this.cabin.follow(f); } }
    else if (this.mode === 'ship') { this.stepShip(dt); if (this.doorstep?.down && this.doorstep.now && this.mode === 'ship' && f.mode === 'landed' && !this.cabin.inside) this.stepOut(); }
    else if (this.mode === 'foot') this.stepFoot(dt);
    else if (this.mode === 'helm') this.stepHelm(dt);
    else if (this.mode === 'dead') {
      f.vel.set(0, 0, 0);
      if ((this.gone += dt) > (this.walker ? 3.2 : this.crash?.secs ?? 4.5) || (this.crash && this.gone > 2.5 && i.pressed('Space', 'Enter'))) this.revive();
    }
    else if (this.mode === 'warp') this.stepWarp(dt);
    else f.vel.set(0, 0, 0);
    if (this.map.isOpen || this.desk.isOpen || this.way.big.isOpen || this.sheet.isOpen) {
      i.endFrame();
      return;
    }
    if (this.mode === 'helm') this.flight.update(dt, { x: 0, y: 0, roll: 0, lift: 0, throttleUp: false, throttleDown: false, boost: false });
    if (this.mode === 'ship' || this.mode === 'foot' || this.mode === 'helm') {
      this.deals.update(dt, { traffic: this.locals.traffic, pos: f.pos, flying: this.mode === 'ship' && f.mode === 'fly', pulsing: f.mode === 'pulse', settled: w.sys.civ.faction?.id ?? -1, watched: f.stationGap() < 60_000 || (!!f.attached && this.locals.ports.length > 0) });
      if ((this.saved += dt) > 20) {
        this.saved = 0;
        storeSave(this.save);
      }
    }

    this.tendBody(dt);
    if (this.mode !== 'title') this.stepWar(this.mode === 'warp' ? 0 : dt);
    if (this.mode !== 'title' && this.mode !== 'warp') this.homes.fight(dt, this.focus());
    if (this.mode !== 'title' && this.mode !== 'warp') this.murmur(dt);
    const b = w.nearest;
    const dens = w.airDensity(f.pos);
    const rush = this.walker ? 0 : saturate((f.speed - 900) / 5000) * smoothstep(0.0004, 0.03, dens);
    this.air += (rush - this.air) * damp(2, dt);
    this.placeCamera(dt);
    const seat = this.mode === 'helm' && (this.command.outside || this.ruin.watch) ? this.camPos : this.focus(), roofed = this.locals.decks.find((s) => s.pos.distanceToSquared(seat) < 2000 * 2000);
    const R = this.strange.inside;
    w.sealedSun = R?.sun ? { dir: V().copy(R.sun.dir).normalize().applyQuaternion(R.quat), color: R.sun.color } : null;
    if (R) { w.sealed = R.glow; w.eye = R.eye; }
    w.indoors += ((R || this.field.roofed || roofed?.sheltered(roofed.toLocal(seat, V())) ? 1 : 0) - w.indoors) * (dt > 0 ? damp(2.5, dt) : 1);
    w.onFoot = this.mode === 'foot'; sky.calm = !this.save.motion;
    const car = this.walker ? this.cars.at : null, flying = !this.walker && this.mode === 'ship';
    w.rush = !this.save.motion ? 0 : this.mount ? smoothstep(16, 60, this.mount.speed) : car ? smoothstep(9, 45, Math.abs(this.cars.speed)) : flying ? smoothstep(60, 420, f.speed) * (f.mode === 'landed' ? 0 : 1) : 0;
    w.keep = car ? 11 : this.ship.cockpit ? Math.max(12, this.ship.radius) : this.camPos.distanceTo(f.pos) + this.ship.radius * 1.2;
    w.floorUp = this.walker && !this.walker.on.body ? this.walker.on.up(this.walker.pos, this.deckUp).applyQuaternion(this.walker.on.quat) : null;
    w.place(this.camPos, this.camQuat, R && this.walker ? this.walker.world(V()) : seat, dt);
    this.command.moon?.update(dt, this.time, this.camPos);
    this.white.style.opacity = this.ruin.glare.toFixed(3);
    if (this.saga.vault?.inside && this.walker) this.saga.vault.deck.lightAt(this.walker.pos, w.self.uStarAmb.value);
    // Placed again now that the camera has settled, so nothing nearby lags a frame.
    for (const st of this.locals.decks) {
      if (st === this.locals.room && !this.saga.vault?.inside) continue;
      st.guest = f.berth?.station === st ? st.toLocal(f.pos, V()) : null;
      st.update(0, this.time, this.camPos);
    }
    this.cabin.home?.update(this.cabin.inside ? 0 : dt, this.time, this.camPos);
    this.stepScuff(dt);
    this.poseAndroid(dt); this.gifts.draw(dt);
    const held = this.breach.contact;
    if (held && this.mode === 'ship') this.grapple.show({ pos: f.pos, quat: f.quat, radius: this.ship.radius }, held, this.breach.t / BITE, this.time);
    else { this.grapple.hide(); if (this.mode !== 'foot') this.hud.setForce(null); if (held) { this.boarding.release(held); this.breach.clear(); } }
    if (this.walker) this.cabin.update(dt, this.time, this.walker, this.camPos);
    this.locals.people?.update(dt, this.time, this.focus(), this.camPos);
    this.deckPile.update(dt, this.walker?.on.station ? this.walker.on : null, this.walker?.pos, this.locals.people?.folk);
    if (this.mode !== 'warp' && this.mode !== 'title') this.others.update(dt, this.time, this.walker?.on ?? null, this.focus(), this.camPos);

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
    // Settling, or going by so low that the ground notices.
    s.dust = (f.mode === 'landing' || f.mode === 'takeoff') ? low : f.mode === 'fly' && this.mode === 'ship' ? low * smoothstep(20, 160, f.speed) * 0.3 : 0;
    s.update(dt, this.time);
    this.lights();

    const eyeH = b.giant ? 1e9 : this.camPos.distanceTo(b.pos) - b.def.radius;
    this.weather.update(dt, this.time, b, eyeH < 9000 && (eyeH > 0 || !b.def.ocean) && this.mode !== 'warp' ? smoothstep(9000, 3000, eyeH) * (this.locals.room ? 0 : 1) * (b.def.ocean && f.mode !== 'landed' && !this.walker ? 0.4 : 1) : 0);

    if (this.scanT >= 0) {
      this.scanT += dt;
      w.pipe.scan = this.scanT * (300 + this.scanT * 900);
      if (this.scanT > 1.7) {
        this.scanT = -1;
        w.pipe.scan = -1;
      }
    }
    // Black until there is a place to see.
    if (this.patience > 0) {
      this.patience -= dt;
      // The far streets and the finer ground can go on arriving after that. A few quiet frames, because each piece of ground asks for the next.
      this.settled = f.snap || w.pool.urgent || this.locals.city?.raw || w.pipe.warm.blank ? 0 : this.settled + 1;
      if (this.settled < 5) this.fade = 0;
      else this.patience = 0;
      this.hud.waiting((this.waited += dt) > 0.5 && this.patience > 0 ? (this.locals.city ? 'Loading the city' : 'Loading') : '');
    } else if (this.waited) { this.waited = 0; this.hud.waiting('');
    }
    if ((this.cabin.inside && !this.cabin.home!.ready) || this.strange.inside?.ready === false || this.field.inside?.deck.ready === false || (this.mode === 'foot' && this.aboard && !this.command.ship!.built(this.walker!.pos))) this.fade = 0;
    if (this.mode === 'ship' && this.wild.arriving(dt)) this.fade = 0;
    // Quite black for as long as it is held, or a slow machine shows a dim view of a town half built.
    if (this.patience <= 0 || this.fade > 0) this.fade += (1 - this.fade) * damp(1.4, dt);
    if (this.hailing && (this.patience <= 0 || !this.walker)) { const [t, s] = this.hailing; this.hailing = null; this.hud.calm(7, t, s); } this.hud.pace(dt); if (this.hud.calming && !this.hailing && ['KeyE', 'Mouse0', 'KeyG', 'KeyR', 'KeyL'].some((k) => this.input.pressed(k))) this.hud.stir();
    w.pipe.fade = this.fade;
    this.showBeacons();
    this.display();
    this.way.update(dt);
    this.steerBy(dt);
    if (this.mode !== 'title') { const t = performance.now(); this.atlas.work(spare(this.mode === 'warp' ? 5 : this.atlas.pressing ? 1.2 : 0.4)); spent(performance.now() - t); }
    this.sound(dt, dens);
    w.draw();
    i.endFrame();
  }

  private paved(b: PlanetBody, p: THREE.Vector3) { const u = V().copy(p).normalize(); return !!b.terrain && b.terrain.urban(u.x, u.y, u.z) > 0.5; }
  private wading(b: PlanetBody, p: THREE.Vector3) { return !!b.def.ocean && p.length() - b.def.radius < 0.12; }
  /** What somebody at `p` (planet axes) is standing on. */
  private underfoot(b: PlanetBody, p: THREE.Vector3): Ground {
    const g = b.def, h = b.heightAt(V().copy(p).normalize());
    return this.paved(b, p) ? 'rock' : h > g.snowLine || g.type === 'ice' ? 'snow' : g.type === 'desert' || (g.ocean && h < 12) ? 'sand' : g.flora ? 'soft' : 'rock';
  }
  private stepScuff(dt: number) {
    const w = this.walker, b = w?.on.body;
    if (w && b && w.jetting && !this.paved(b, w.pos)) {
      const sea = b.def.ocean ? 0 : -Infinity, floor = Math.max(w.on.floor(w.pos), sea), at = V().copy(w.pos).setLength(b.def.radius + floor);
      this.scuff.blow(b, at, w.on.height(w.pos) - floor, dt, this.underfoot(b, w.pos), floor === sea);
    }
    this.scuff.update(dt);
  }

  private stepSaga(dt: number) {
    const f = this.flight, v = this.saga.vault, home = this.cabin.home;
    if (home && this.cabin.inside) home.movers = [this.walker!.pos, ...this.cabin.feet()];
    this.saga.update(this.mode === 'title' || this.mode === 'warp' ? 0 : dt, {
      pos: f.pos, cam: this.camPos, time: this.time, feet: v?.inside ? this.walker?.pos ?? null : null,
      free: this.mode === 'ship' && f.mode === 'fly' && !this.wild.in && !this.wild.held() && !this.wild.calm && this.combat.threat > 40e3 && !this.combat.busy && !this.trouble.near && !this.deals.stop && !this.wild.shut && !this.wild.engaged && !this.wild.bare,
    });
  }

  private poseAndroid(dt: number) {
    const w = this.walker, a = this.android;
    a.visible = !!w && !this.cars.at && (w.outside || !!this.field.inside?.busy) && !this.field.inside?.unseen && (this.mode === 'foot' || (this.mode === 'dead' && this.gone < 3));
    if (!w) return;
    w.world(a.group.position).sub(this.camPos);
    w.stance(a.group.quaternion);
    w.flop(a.group.position, a.group.quaternion); this.gifts.tilt(a.group, w);
    if (this.mount) { const at = V(); a.visible = this.mode === 'foot' && this.mount.seat(at, a.group.quaternion, w.pose, w.on); a.group.position.copy(at).sub(this.camPos); }
    // Worlds move a long way in a frame, so this waits until the camera has caught up with this one.
    if (this.homes.building) this.homes.look(this.camPos, V().set(0, 0, -1).applyQuaternion(this.camQuat), this.focus());
    if (this.mode === 'dead') w.pose.crouch = 1;
    this.armed.update(dt, this.time, this.input, w, this.camPos, this.camQuat, this.mode === 'foot' && !this.talk.isOpen);
  }

  private lights() {
    const L = this.world.lamp;
    const r = this.field.inside?.lamp;
    L.intensity = this.lamp ? (this.walker ? 260 * (r?.k ?? 1) : 9000) : 0; L.decay = r?.decay ?? 1.4;
    L.angle = r?.wide ?? 0.5; L.penumbra = r ? 1 : 0.6;
    L.distance = this.walker ? 60 : 420;
    if (this.mount?.lamps) return this.mount.lamps(L, this.lamp, this.camPos, this.walker!.on);
    // Water eats light, so there is more of it, in a wider and softer beam.
    if (this.walker && this.world.deep > 0) { L.intensity *= 0.3; L.decay = 1; L.angle = 0.72; L.penumbra = 1; }
    if (!this.lamp) return;
    // A mount with a lamp of its own points it where it is going.
    const at = V(), dir = V(), own = this.walker && this.mount?.lamp?.(at, dir, this.walker.on);
    if (own) { L.intensity *= own; L.position.copy(at).sub(this.camPos); L.target.position.copy(dir).multiplyScalar(20).add(L.position); L.target.updateMatrixWorld(); return; }
    if (this.walker) L.position.set(r ? 0.5 : 0.25, r ? 0.36 : -0.2, 0).applyQuaternion(this.camQuat);
    else L.position.copy(this.ship.lampPos).applyQuaternion(this.flight.quat).add(this.ship.group.position);
    // Under water a beam is a thing to look at, so it starts where the lamp is: on the chest, not behind the camera.
    if (this.walker && this.world.deep > 0 && !r && this.walker.outside && !this.mount) L.position.copy(this.walker.pos).addScaledVector(V().copy(this.walker.pos).normalize(), 1.1).applyQuaternion(this.walker.on.quat).add(this.walker.on.pos).sub(this.camPos).addScaledVector(V().set(0, 0, -1).applyQuaternion(this.camQuat), 0.75);
    L.target.position.set(0, this.walker ? 0 : -0.16, -1).applyQuaternion(this.walker ? this.camQuat : this.flight.quat).multiplyScalar(20).add(L.position);
    L.target.updateMatrixWorld();
  }

  private sound(dt: number, dens: number) {
    const f = this.flight, b = this.world.nearest, p = this.focus();
    const alt = p.distanceTo(b.pos) - b.def.radius;
    const mu = p.clone().sub(b.pos).normalize().dot(b.sunDir);
    this.audio.update(dt, {
      mode: this.mode === 'helm' || this.mode === 'dead' || this.cars.at ? 'ship' : this.mode, throttle: this.cars.at ? 0.12 + Math.min(0.5, Math.abs(this.cars.speed) / 200) : this.mode === 'helm' ? Math.abs(this.command.throttle) * 0.7 : this.ship.throttle, boost: f.boost, pulse: f.pulse, speed: f.speed, air: dens,
      wind: this.near ? dens * clamp(0.25 + (alt - 200) / 4000 + (this.mount ? (this.mount.speed / 45) ** 2 : 0), 0.15, 0.95) : 0,
      water: b.def.ocean && alt < 60 ? 1 - smoothstep(4, 45, alt) : 0,
      night: alt < 50_000 ? 1 - smoothstep(-0.15, 0.1, mu) : 0,
      life: alt < 20_000 ? Math.max(this.near?.life.sound().calls ?? 0, b.def.flora ? 0.4 : 0) : 0,
      town: this.locals.city && !this.locals.room ? inTown(b, b.toLocal(p, new THREE.Vector3())) * (1 - smoothstep(60, 900, this.walker ? 0 : f.clear)) : 0, crowd: this.locals.people?.street?.stir ?? 0.25, lively: this.locals.people?.street?.lively ?? 0.6,
    });
  }

  /** The closest city on the world the player is at. */
  private nearestCity(): Mark | null {
    const b = this.world.nearest, p = this.focus();
    if (p.distanceTo(b.pos) > b.def.radius * 6) return null;
    let best: Mark | null = null, bd = Infinity;
    for (const m of this.locals.marks) if (m.body === b && !isSpot(m) && m.city) { const d = m.pos.distanceTo(p); if (d < bd) { bd = d; best = m; } }
    return best;
  }
  private showBeacons() {
    const cam = this.camPos, b = this.world.nearest, on = this.flight.target, inside = this.locals.room || this.world.deep > 0 || (this.walker && !this.walker.on.body);
    const list: Beacon[] = inside || this.mode === 'title' ? [] : this.locals.marks.filter((m) => !isSpot(m) && m.city && m.pos.distanceTo(cam) < m.body.def.radius * 60).sort((x, y) => x.pos.distanceTo(cam) - y.pos.distanceTo(cam)).map((m) => ({ pos: m.pos, centre: m.body.pos, radius: m.body.def.radius, css: FACTIONS[m.city!.faction]?.css ?? '#f2c485', on: m === on, size: m.city!.radius }));
    // Lower, thinner and in beads, so that nobody takes a cave for a city.
    if (!inside && this.mode !== 'title') for (const m of new Set([...this.famous(8), ...(on && isSpot(on) ? [on] : [])])) list.push({ pos: m.pos, centre: m.body.pos, radius: m.body.def.radius, css: this.tint(m) ?? '#f2c485', on: m === on, size: 260, wild: true });
    this.beacons.update(this.time, cam, list, smoothstep(12e3, 5e3, cam.distanceTo(b.pos) - b.def.radius), inTown(b, b.toLocal(cam, new THREE.Vector3())) * smoothstep(9e3, 4e3, cam.distanceTo(b.pos) - b.def.radius));
  }

  private display() {
    const h = this.hud, f = this.flight, b = this.world.nearest, d = b.def;
    h.root.classList.toggle('talking', this.talk.isOpen);
    if (this.mode === 'title' || this.mode === 'warp' || this.mode === 'dead') return;
    const marks: Marker[] = [], helm = this.mode === 'helm', c = this.command;
    this.showFight(marks);
    const loose = this.mode === 'ship' && f.mode === 'fly' && !f.auto && !f.tail;
    this.wallMark.set(loose ? this.havoc.warn : 0, loose ? this.havoc.close : 0);
    const goal = this.goal();
    h.setGoal((this.strange.inside?.goal?.()) || (this.mode === 'ship' && this.wild.goal()) || (this.walker?.on.body && (this.field.goal() ?? this.downtown.goal())) || (this.mode === 'ship' && this.field.prime && this.field.goal()) || (/* Errands on other stars can wait while one walks about the Metropole. */ this.walker && !this.strange.inside && this.near?.body.def.prime && (this.saga.s.ch === 1 || this.told.g?.star?.seed !== this.world.sys.star.seed) ? null : goal), !!this.strange.inside || (this.mode === 'ship' && !!this.wild.goal()));
    if (this.walker && this.strange.inside) this.showStrange(marks);
    else if (this.walker && this.cabin.inside) this.showHome(marks);
    else if (this.walker && this.saga.vault?.inside) this.showVault(marks);
    else if (this.walker && !helm) {
      const feet = this.focus();
      const toShip = feet.distanceTo(f.pos), door = this.doorway(feet), home = this.aboard ? c : null, lift = home?.lift(feet) ?? null;
      const stone = this.near?.stones.nearest(feet);
      const B = this.walker.on.station && this.walker.on.station === this.boarding.deck ? this.boarding : null, keeper = this.locals.people?.keeper(feet, 2.4) ?? null, me = this.walker.pos;
      if (door > 14 && !this.field.inside && (!home || home.ship!.zone === 'decks')) marks.push({ key: 'ship', pos: this.gate ? this.walker.on.station!.toWorld(V().copy(this.gate).setY(this.gate.y + 1.7), V()) : f.pos.clone().add(f.up(V()).multiplyScalar(4)), label: B ? 'Airlock' : this.gate ? 'Shuttle' : 'Ship', kind: 'target', edge: true });
      if (B && !B.guest && me.distanceTo(B.deck!.seat.pos) > 2.5) marks.push({ key: 'seat', pos: B.deck!.toWorld(V().copy(B.deck!.seat.pos).setY(B.deck!.seat.pos.y + 1.4), V()), label: 'Pilot’s chair', sub: B.won ? 'Press E to take the ship' : undefined, kind: 'poi', edge: true });
      const town = this.walker.on.body ? this.nearestCity() : null;
      if (town && town.pos.distanceTo(feet) > 2500 && (!this.field.snug || f.target?.key === town.key)) marks.push({ key: town.key, pos: town.pos, label: town.name, sub: `City, ${fmtDist(town.pos.distanceTo(feet))}`, kind: 'poi', css: FACTIONS[town.city!.owner ?? town.city!.faction]?.css, edge: true });
      const stalls = (this.locals.people?.keepers() ?? []).map((q) => ({ q, d: q.pos.distanceTo(feet) })).filter((x) => x.d < 130 && x.d > 3).sort((x, y) => x.d - y.d);
      for (const { q } of stalls) marks.push({ key: `k${q.role}`, pos: q.pos, label: KEEPER_LABEL[q.role].shop, sub: q.name, kind: 'poi' });
      const waiting = B ? [] : this.locals.people?.waiting(feet) ?? [], guest = waiting.filter((q) => q.d < (q.guest.reach ?? 2.8)).sort((x, y) => x.d - y.d)[0] ?? null, mate = this.mateHere();
      for (const { guest: g, d, pos } of waiting) if (d > 2.5 && !g.meet && !this.downtown.owns(g.id)) marks.push({ key: `g${g.id}`, pos, label: g.name, sub: g.note, kind: g.id === 'saga' && this.saga.due ? 'job' : 'poi', edge: g.id === 'saga' && this.saga.due });
      if (this.walker.on.body) this.showTown(marks);
      this.showMates(marks, feet);
      const car = this.cars.at;
      if (car) h.setFlight(Math.abs(this.cars.speed), this.cars.height(this.walker.on), Math.min(1, Math.abs(this.cars.speed) / 85), this.input.held('ShiftLeft', 'ShiftRight'));
      else h.setFlight(this.mount?.speed ?? this.walker.speed, null, 0, false);
      const prompts: [string, string][] = [];
      const on = this.walker.on.station;
      { const L = this.slateNow(); if (L) h.setMenu(L.title, L.items.map((q) => q.label)); else h.setMenu('Lift', lift && this.liftOpen ? lift.stops.map((q) => q.name) : null); }
      if (home) {
        if (home.ship!.zone === 'bridge') marks.push({ key: 'chair', pos: home.ship!.toWorld(V().copy(home.ship!.chairPos).setY(home.ship!.chairPos.y + 1.6), V()), label: 'Captain’s chair', sub: 'Press E there to take the helm', kind: 'poi', edge: true });
        else {
          const near = home.ship!.toLocal(feet, V()), door = [...home.ship!.calls].sort((x, y) => x.pos.distanceTo(near) - y.pos.distanceTo(near))[0];
          if (door && !lift) marks.push({ key: 'lift', pos: home.ship!.toWorld(V().copy(door.pos).setY(door.pos.y + 2), V()), label: 'Lift', sub: 'To the bridge and other decks', kind: 'poi', edge: true });
        }
      } else if (on && !B && !this.field.inside) {
        // The way to where everybody is.
        const door = on.toWorld(V().set(86 * on.side, 2, -4).add(on.offset), V());
        if (Math.abs(on.toLocal(feet, V()).sub(on.offset).x) < 66) marks.push({ key: 'hall', pos: door, label: 'Concourse', sub: 'Shops', kind: 'poi', edge: true });
      }
      // In a full street only those within a few steps are pointed at, or the pointers are all one sees.
      const full = !!this.walker.on.body && !!this.locals.city;
      (this.locals.people?.around(feet, full ? 8 : 70, full ? 2 : 6) ?? []).forEach((pos, k) => marks.push({ key: `who${k}`, pos, label: '', sub: '', kind: 'person' }));
      const passer = this.locals.people?.nearest(feet, 2.8) ?? null;
      const gun = B?.fight?.dropNear(me) ?? -1, box = B?.crateNear(me) ?? -1;
      const own0 = home?.berthed(feet);
      if (home?.atChair(feet) || home?.atThrone(feet)) prompts.push(['E', home.atChair(feet) ? 'Take the helm' : 'Sit on the throne'], ...(this.save.purse.flag?.moon ? [['C', 'Give orders'] as [string, string]] : []));
      else if (own0) prompts.push(['E', `Fly the ${modelOf(own0.model).name}`]);
      else if (gun >= 0) prompts.push(['E', `Pick up the ${SMALL_ARM[B!.fight!.drops[gun]!.arm].name}`]);
      else if (B?.atSeat(me)) prompts.push(['E', B.guest ? 'Take the pilot’s chair' : 'Sit down']);
      else if (box >= 0) prompts.push(['E', `${B!.guest ? 'Rob' : 'Open'} the ${B!.crateName(box)}`]);
      else if (guest && (!keeper || guest.d < 1.7)) prompts.push(['E', `Talk to ${guest.guest.name}`]);
      else if (keeper) prompts.push(['E', `Talk to ${keeper.name}`]);
      else if (lift) prompts.push(['E', lift.to ? `Lift to ${lift.to.name}` : this.liftOpen ? 'Close' : 'Call the lift']);
      else if (door > 5 && passer && this.addressed(this.walker, passer.pos)) prompts.push(['E', 'Talk']);
      else if (this.field.act) prompts.push([this.field.act.hold ? 'Hold E' : 'E', this.field.act.off ? `${this.field.act.label} (${this.field.act.off})` : this.field.act.label]);
      else if (this.touch.act) prompts.push(['E', this.touch.act.label]);
      else if (stone && stone.dist < 32 && door > 8) prompts.push(['E', 'Read the monolith']);
      else if (this.lift && (this.lift.moving || door < 5 || !passer || this.atWheel(this.walker, passer.pos))) prompts.push(['E', `${this.lift.moving ? 'Flag down' : 'Take'} the ${this.lift.name.replace(/^The /, '')}`]);
      else if (door > 5 && this.locals.people?.nearest(feet, 2.8)) prompts.push(['E', 'Talk']);
      else if (door < 9 && f.mode === 'landed') prompts.push(['E', B ? 'Back to your ship' : this.gate ? 'Take the shuttle back' : 'Board the ship'], ...(B || !this.cabin.has(this.save.purse.ship) ? [] : [['K', 'Go in through the airlock'] as [string, string]]));
      else if (toShip > 400 && !this.walker.on.station && !this.armed.drawn && !this.walker.under) prompts.push(['R', 'Call the ship']);
      if (this.armed.drawn) prompts.push(['R', 'Reload'], ['Q', 'Put it away']);
      else if (B) prompts.push(['Q', 'Draw']);
      const H = this.homes, land = this.walker.on.body, own = land && H.here ? H.at(feet, 0) : null;
      if (H.building) prompts.splice(0, 9, ['Click', 'Build'], ['Q E', 'Choose'], ['R', 'Turn'], ['X', H.building.aim?.hurt ? 'Mend it' : 'Take down'], ['C', 'Done']);
      else if (land && !this.armed.drawn && !this.walker.swimming && prompts.length < 2) { if (own) prompts.push(['C', 'Build']); else if (!prompts.length && !this.field.amid && !H.upon(land) && !unfit(land.def) && !this.town(feet)) prompts.push(['C', 'Claim this land']); }
      if (this.walker.swimming && !this.armed.drawn) prompts.push(...(this.walker.under > 0 ? [['Space', 'Up'], ['C', 'Down']] as [string, string][] : [['C', 'Dive']] as [string, string][]), ...(this.world.deep > 12 && !this.lamp ? [['H', 'Lamp'] as [string, string]] : []));
      const cure = this.outfit.hint();
      if (cure) prompts.push(['J', cure]);
      if (mate && !H.building) prompts.push([prompts.some(([k]) => k === 'E') ? 'T' : 'E', `Talk to ${HAND[mate.id]!.name}`]);
      if (!car && !H.building) this.touch.prompts(this.walker, prompts);
      if (!car && !this.mount && !H.building && !this.armed.drawn && prompts.length < 4) prompts.push(...this.field.prompts());
      if (car) prompts.splice(0, 9, ['W S', 'Drive'], ['Space', 'Up'], ['C', 'Down'], ['Shift', 'Faster'], ['V', 'View'], ...(car.keys ?? []), ['E', 'Get out']);
      if (this.mount) prompts.splice(0, 99, ...(this.mount.prompts?.() ?? []), ['E', this.mount.parting ?? 'Get off']);
      if (this.field.inside?.busy) prompts.splice(0, 99, ...(this.field.inside.keys?.() ?? []));
      h.setStrip(this.talk.isOpen ? null : H.strip());
      h.setPrompts(this.talk.isOpen ? [] : prompts);
      h.setStick(0, 0, 'foot');
      h.setJet(car || this.mount ? null : this.walker.fuel);
    } else {
      { const L = helm ? this.slateNow() : null; h.setMenu(L ? (this.slate!.kind === 'targets' ? `${L.title}. Tab for more` : L.title) : '', L?.items.map((q) => q.label) ?? null, helm); }
      h.setStrip(null);
      const alt = f.clear;
      const hot = f.boost > 0.3 || f.mode === 'pulse';
      if (helm) h.setFlight(Math.abs(c.ship!.speed), null, Math.abs(c.throttle), c.throttle < 0);
      else h.setFlight(f.speed, f.attached ? alt : null, f.mode === 'pulse' ? 1 : f.throttle, hot);
      h.setJet(null);
      h.setStick(this.input.stick.x, this.input.stick.y, (f.mode === 'landed' && !helm) || this.wild.bare ? 'none' : 'ship');
      const p: [string, string][] = [];
      const dock = f.dockable(), holding = this.breach.contact, prey = !helm && !holding && f.mode === 'fly' ? this.boarding.near(f.pos) : null, wall = helm || prey ? null : holding ?? this.unwilling();
      h.setForce(holding ? this.breach.t : null, holding ? (this.breach.bitten ? 'Forcing the airlock' : 'Grapples away') : '');
      if (helm) {
        if (c.moon) p.push(['Tab', 'Targets'], ['X', 'Fire'], ['C', 'Orders']);
        if (this.combat.foe) p.push(['Click', 'Lances'], ['R', 'Missiles']);
        if (c.moon && this.foes.some((o) => o.hostile) && c.pulseIn <= 0) p.push(['Y', 'Ion pulse']);
        if (this.foes.some((o) => o.hostile) && c.wingReady) p.push(['G', 'Launch fighters']);
        p.push(...(c.moon ? [] : [['N', 'Set a course']] as [string, string][]), ['M', 'Galaxy map'], ['V', c.outside ? 'Bridge' : 'Outside view'], ['E', 'Stand up']);
      } else if (f.mode === 'landed' && f.berth && f.berth.station === this.saga.vault?.deck) p.push(['E', 'Go in'], ['W', 'Cast off']);
      else if (f.mode === 'landed' && f.berth?.station === this.boarding.deck && f.berth) p.push(['E', 'Go aboard'], ['W', 'Cast off']);
      else if (f.mode === 'landed') p.push(['E', f.berth?.aside ? 'Take the shuttle in' : f.wet ? 'Into the water' : 'Step outside'], ['N', 'Places'], ['W', 'Take off']);
      else if (holding) p.push(['L', 'Keep holding']);
      else if (f.auto || (f.tail && !prey)) p.push(...(wall ? [['L', `Hold to force your way into the ${wall.name}`] as [string, string]] : []), [f.tail ? 'Q' : 'S', 'Take the controls']);
      else if (f.mode === 'landing') p.push(['W', 'Cancel landing']);
      else if (f.mode === 'pulse') p.push(['S', 'Drop out of pulse']);
      else if (f.mode === 'takeoff') p.length = 0;
      else if (prey) p.push(['L', `Dock with the ${prey.name}`]);
      else if (wall) p.push(['L', `Hold to force your way into the ${wall.name}`]);
      else if (f.mode === 'fly' && this.strange.atDoor(f.pos)) p.push(['L', this.strange.atDoor(f.pos)!.enter]);
      else if (f.mode === 'fly' && this.wild.act()) p.push(['L', this.wild.act()!.label]);
      else if (this.saga.vault?.near(f.pos) && f.mode === 'fly') p.push(['L', 'Go to the door']);
      else if (dock) p.push(['L', `Dock at ${dock.def.name}`]);
      else if (!b.giant && f.attached && f.target?.city && f.target.body === b) p.push(['L', `Land at ${f.target.name}`]);
      else if (!b.giant && f.attached && (alt < 4000 || b.def.type === 'city')) p.push(['L', 'Land']);
      else if (f.target && !f.canPulse() && f.worthPulse(f.target)) p.push(['J', `Fly to ${f.target.name}`]);
      if (!helm && f.mode === 'fly' && !f.auto && !this.wild.held()) {
        const c = this.chosen, g = this.glance, them = g?.contact ?? c;
        if (them && (!them.hostile || (them.boardable && them.shield <= 0 && them.hull < them.hullMax * 0.5)) && !f.tail && f.gapTo(them) > berthing(them) * 1.6) p.push(['Q', `Fly to the ${them.name}`]);
        if (g && !holding && !c?.hostile) p.push(['G', `Hail ${g.contact ? 'the ' : ''}${g.name}`]);
      }
      if (f.mode === 'fly' && !f.auto) p.push(['N', 'Places']);
      if (this.nowhere.open && !helm) p.unshift(['H', 'Answer the radio']);
      if (this.wild.bare && !helm) { const a = this.wild.act(); p.length = 0; if (a) p.push(['L', a.label]); }
      if (f.mode === 'fly' && !helm) { p.unshift(...this.wild.prompts()); for (const s of this.wild.sights()) marks.push({ key: s.key, pos: s.pos, label: s.label, sub: s.sub, css: s.css, kind: 'poi', edge: s.edge }); }
      const h0 = this.doom.here;
      if (h0 && f.mode === 'fly' && !this.saga.vault && !helm && h0.body.gap(f.pos) < 60e3) {
        if (this.saga.s.ch === 4) p.unshift(['F', 'Listen']);
        if (this.saga.s.ch === 6) p.unshift(['G', `Hail ${h0.engine.name}`]);
      }
      h.setPrompts(this.talk.isOpen ? [] : p);
      for (const q of helm || f.berth ? [] : this.locals.traffic?.contacts ?? []) if (this.boarding.willing(q) && q !== this.combat.foe) marks.push({ key: q.id, pos: q.pos, label: q.name, sub: `${q.adrift ? 'Adrift' : 'Waiting for you'}, ${fmtDist(Math.max(0, q.pos.distanceTo(f.pos) - q.radius))}`, kind: 'job', edge: q.pos.distanceTo(f.pos) < 30e3 });
      this.showGlance(marks, helm);
      const space = helm || alt > 25_000 || !f.attached, closest = this.nearestCity(), seen = new Set(this.famous(space ? 5 : 3));
      const shut = !helm && this.mode === 'ship' && this.wild.shut, amid = !helm && this.mode === 'ship' && !!this.wild.in;
      for (const m of shut || (f.berth && f.mode === 'landed' && !helm) ? [] : this.locals.marks) {
        if (isSpot(m) && m !== f.target && !seen.has(m)) continue;
        // In the thick of something wild there is enough to look at.
        if (amid && m !== f.target && (m.station || m.spot || isSpot(m) || m.city)) continue;
        if (helm && m.key === 'flag') continue;
        const wild = isWild(m.key) ? this.wild.spots.find((s) => s.mark === m)?.spot : undefined;
        // In the middle of one, its middle is no news. And a giant has its own name up: what is under the clouds shows from close by.
        if (wild && (this.wild.in?.mark === m || (wild.def.id === 'deep' && m !== f.target && m.pos.distanceTo(this.camPos) > m.body.def.radius * 2.6))) continue;
        const t = m === f.target, far = m.pos.distanceTo(this.camPos);
        if (m.city) {
          // Every town of the world ahead has its name up, and the closest one is always somewhere on the screen.
          const r = this.camPos.distanceTo(m.body.pos), R = m.body.def.radius, over = m.body === f.attached;
          if (!t && !over && (m.body !== b || r > R * 22)) continue;
          const round = far > Math.sqrt(Math.max(0, r * r - R * R)) + R * 0.12;
          if ((far < 2500 && !t) || (round && !t && m !== closest)) continue;
        } else if (m.spot) {
          if (!space && !t) continue;
        } else if (m.station) {
          if ((!t && !space) || f.berth?.station === m.station) continue;
        } else {
          if (m.body === f.attached && !t && alt < d.radius) continue;
          if (!space && !t) continue;
          if (m.body === f.attached && alt < d.radius * 0.6) continue;
        }
        const port = this.locals.portOf(m), quest = goal?.star?.seed === this.world.sys.star.seed && goal.key === m.key && (this.saga.s.ch !== 1 || !!t), due = quest || (!!port && this.save.purse.jobs.some((j) => j.to.id === port.id));
        marks.push({ key: m.key, pos: m.pos, label: m.name, icon: wild ? `wild-${wild.def.id}` : this.atlas.of(m)?.site.kind, kind: t ? 'target' : due ? 'job' : wild || isSpot(m) ? 'site' : m.spot ? 'doom' : m.station || m.city ? 'poi' : m.body.def.parent >= 0 ? 'moon' : '', css: wild ? wild.def.css : this.tint(m) ?? (port && !due) ? this.tint(m) ?? FACTIONS[port!.faction]?.css : m.key === 'quiet' ? this.doom.here?.engine.css : undefined, edge: m === closest || t || due, sub: due ? `${quest ? goal!.title : 'Delivery'}, ${fmtDist(Math.max(0, far - m.radius))}` : t || port || m.spot || m.key === 'flag' || isSpot(m) ? `${this.sort(m)}, ${fmtDist(Math.max(0, far - m.radius))}` : undefined });
      }
      const ships = (shut || (f.berth && f.mode === 'landed' && !helm) ? [] : this.locals.traffic?.contacts ?? []).filter((q) => !q.hostile && q !== this.combat.foe && !marks.some((m) => m.key === q.id) && !this.boarding.willing(q)).map((c) => ({ c, far: c.pos.distanceTo(this.camPos) })).filter((x) => x.far < 9000 && x.far > x.c.radius * 2.5).sort((x, y) => x.far - y.far).filter((x) => x.c === this.deals.stop?.by || f1.set(0, 0, -1).applyQuaternion(this.camQuat).angleTo(f2.copy(x.c.pos).sub(this.camPos)) < 0.42).slice(0, 3);
      for (const { c } of ships) marks.push({ key: c.id, pos: c.pos, label: c.name, sub: c.cargo ? `${c.kind}, ${c.cargo}` : c.kind, kind: 'moon', css: c === this.deals.stop?.by ? '#ff8a70' : undefined });
      const rank = { call: -2, pick: -1, ship: 0, foe: -1, lead: -1, can: 1.5, doom: 1, target: 0, job: 1, poi: 2, site: 2.5, '': 3, moon: 4, aim: 5, person: 5 };
      marks.sort((x, y) => rank[x.kind] - rank[y.kind]);
      if (space && !shut) marks.push({ key: 'star', pos: V(), label: this.world.sys.star.name, kind: '', sub: starDescription(this.world.sys.star.kind) });
    }
    this.scanned = this.scanned.filter((s) => s.until > this.time);
    for (const s of this.scanned) marks.push({ key: s.key, pos: s.pos(), label: s.label, kind: 'poi', edge: s.label.startsWith('Monolith') && !!this.walker });
    if (this.near && !this.cabin.inside && !this.strange.inside && this.mode !== 'helm' && !f.berth) for (const s of this.few(this.field.sights())) if ((s.key !== f.target?.key || this.walker) && !marks.some((m) => m.key === s.key)) marks.push({ key: s.key, pos: s.pos, label: s.label, sub: s.sub, icon: s.icon, css: s.job ? undefined : s.css, kind: s.job ? 'job' : 'poi', edge: s.edge });
    for (const s of this.gifts.marks()) if (!marks.some((m) => m.pos.distanceToSquared(s.pos) < 1)) marks.push({ key: `ring${s.label}${Math.round(s.pos.x)}`, pos: s.pos, label: s.label, kind: 'poi', css: '#ff8fc8' });
    this.way.marks(marks);
    // While something wild has hold of the ship, what it points at is all there is to look at.
    if (this.mode === 'ship' && this.wild.held()) for (let k = marks.length; k--;) if (!marks[k]!.key.startsWith('wild:')) marks.splice(k, 1);
    this.gunnery.quiet(marks, f1.copy(f.pos), f2.set(0, 0, -1).applyQuaternion(f.quat), this.mode === 'ship' && f.mode === 'fly');
    h.root.classList.toggle('bare', this.wild.bare && this.mode === 'ship'); h.root.classList.toggle('aside', this.wild.beside && this.mode === 'ship');
    const only = this.walker && this.field.only; if (only) marks.splice(0, marks.length, ...marks.filter((m) => m.key.startsWith(only)));
    if (this.wild.bare && this.mode === 'ship') { const s = new Set(this.wild.sights().map((q) => q.key)); marks.splice(0, marks.length, ...marks.filter((m) => s.has(m.key))); }
    h.setMarkers(marks, this.world.camera, this.camPos);

    const close = this.focus().distanceTo(b.pos) < d.radius * 3;
    const at = b.toLocal(this.focus(), V()), town = at.length() < d.radius + 6000 ? b.terrain?.cityAt(...(at.normalize().toArray() as [number, number, number]), 1.15) : null;
    const deck = this.walker?.on.station?.def ?? (f.berth && f.mode === 'landed' ? f.berth.station.def : null);
    if (town && !this.saidHello.has(town.name)) {
      this.saidHello.add(town.name);
      this.lastRise = this.time;
      h.announce(town.name, knownFor(town).line);
    }
    const yours = close ? this.homes.at(this.focus()) : null;
    if (this.strange.inside) h.setPlace(this.strange.inside.name, this.strange.inside.sub ?? 'Lost property');
    else if (this.cabin.inside) h.setPlace(`Aboard the ${this.deals.model.name}`, f.auto ? `Flying to ${f.target?.name ?? 'somewhere'}` : f.mode === 'landed' ? `${f.berth ? 'Docked at' : f.wet ? 'Afloat on' : 'Parked on'} ${f.berth?.station.def.name ?? d.name}` : 'In open space');
    else if (deck && !this.walker && deck === this.saga.vault?.deck.def) h.setPlace(deck.name, 'Docked');
    else if (this.saga.vault?.inside) h.setPlace(this.saga.vault.deck.def.name, 'Inside the Engine');
    else if (this.field.inside) h.setPlace(this.field.inside.deck.def.name, town ? `${town.name}, ${d.name}` : d.type === 'city' ? d.name : `Under ${d.name}`);
    else if (deck && deck === this.boarding.deck?.def) h.setPlace(deck.name, `${this.boarding.ship!.kind}. ${this.boarding.guest ? 'You are a guest' : this.boarding.won ? 'Crew defeated' : 'Hostile crew'}`);
    else if (deck) h.setPlace(deck.name, deck.kind === 'flagship' ? c.ship?.citadel ? 'Your death star' : `Your command ship. Crew morale: ${c.morale.label.toLowerCase()}` : this.whoseDeck(deck));
    else if (town) h.setPlace(town.name, `${d.name}, ${FACTIONS[town.owner ?? town.faction]!.name.replace(/^The /, 'the ')}`);
    else if (yours) h.setPlace(yours.name, `Your ${tierName(yours.folk.length).toLowerCase()} on ${d.name}`);
    else if (this.mode === 'ship' && this.wild.in?.thing?.sub) h.setPlace(this.wild.in.spot.name, this.wild.in.thing.sub);
    else h.setPlace(close ? d.name : this.world.sys.star.name, close ? typeLabel(d) : `${starDescription(this.world.sys.star.kind)}, ${this.world.sys.planets.length} worlds`);
    const D = this.deals, urgent = this.save.purse.jobs.filter((j) => j.due > 0).sort((x, y) => x.due - y.due)[0];
    const jobs = this.save.purse.jobs.length, hot = D.stop && D.exposed(this.world.sys.civ.faction?.id ?? -1) > 0;
    h.setPurse(D.cheats.money ? 'Endless cr' : cr(this.save.purse.credits), `Hold ${D.used} of ${D.room}${jobs ? `\n${jobs} ${jobs === 1 ? 'contract' : 'contracts'}` : ''}${urgent ? `, ${Math.max(0, Math.ceil((urgent.due - this.save.purse.clock) / 60))} min left` : ''}`, !!hot);
    h.setHint(D.stop ? `${D.stop.by.name} ${D.stop.left < 13 ? `is scanning the hold: ${Math.ceil(D.stop.left)}` : 'is coming alongside'}${hot ? '. Press J to run or X to dump the illegal cargo' : ''}` : this.doom.status() || this.nudge());

    // Say hello once when dropping into a new sky.
    if (f.attached === b && !this.walker && f.clear < Math.max(b.atmoTop, 20_000) && !this.saidHello.has(d.name) && f.mode === 'fly' && this.time - this.lastRise > 6) {
      this.saidHello.add(d.name);
      this.lastRise = this.time;
      h.announce(d.name, typeLabel(d));
      this.brief = b;
    }
    // Then what is down there, once somebody has finished looking it up.
    if (this.brief && (this.brief !== b || this.walker)) this.brief = null;
    const known = this.brief && (b.terrain && explorable(d) ? this.atlas.on(b) : []);
    if (known) {
      this.brief = null;
      if (known.length) h.toast('Places to visit down there', `${sum(known, d.cities.length)}. Press N for the list.`);
    }
  }
  private brief: PlanetBody | null = null;
  /** What sort of place a mark is, in plain words, and the colour that goes with it. */
  private sort(m: Mark) { const e = this.atlas.of(m); return e ? WORD[e.site.kind].one : m.kind; }
  private tint(m: Mark) { const e = this.atlas.of(m); return e ? GROUP[WORD[e.site.kind].group].css : undefined; }
  /** Whether the bulk of its own world is in the way. */
  private behind(m: Mark) { const r = this.camPos.distanceTo(m.body.pos), R = m.body.def.radius; return m.pos.distanceTo(this.camPos) > Math.sqrt(Math.max(0, r * r - R * R)) + R * 0.12; }
  /** The places the world ahead is known for, on this side of it and not dealt with yet: the closest few. */
  private famous(most: number): Mark[] {
    const b = this.world.nearest, l = this.atlas.on(b);
    if (!l || this.camPos.distanceTo(b.pos) > b.def.radius * 9) return [];
    // Asked twice a frame, and the answer is the same for a good few of them.
    const F = this.known; if (F.list === l && F.asks++ < 16 && F.at.distanceToSquared(b.toLocal(this.camPos, f1)) < 250_000) return F.out.slice(0, most);
    const far = (m: Mark) => m.pos.distanceToSquared(this.camPos); F.list = l; F.asks = 0; b.toLocal(this.camPos, F.at);
    F.out = l.filter((s) => this.atlas.progress({ site: s, body: b }) !== 'over').map((s) => this.atlas.mark(b, s)).filter((m) => !this.behind(m)).sort((x, y) => far(x) - far(y)).slice(0, 8); return F.out.slice(0, most);
  }
  private known: { list: unknown; asks: number; at: THREE.Vector3; out: Mark[] } = { list: null, asks: 0, at: V(), out: [] };

  private told: { at: number; g: ReturnType<Saga['goal']> } = { at: -9, g: null };
  /** Looked up now and then: it has to ask where the Engines are. */
  private goal() {
    if (Math.abs(this.time - this.told.at) > 0.5) this.told = { at: this.time, g: this.saga.goal() };
    return this.told.g;
  }
  /** Doors, people and errands in the part of town around here. */
  private showTown(marks: Marker[]) {
    const D = this.downtown, b = this.walker!.on.body!, at = this.cars.at?.pos ?? me0.copy(this.walker!.pos), out = (p: THREE.Vector3) => p.applyQuaternion(b.quat).add(b.pos);
    if (D.here?.body !== b) return;
    for (const s of D.sights(at)) marks.push({ key: s.key, pos: out(s.pos), label: s.label, sub: s.sub, kind: s.goal ? 'job' : 'poi', edge: s.goal });
    const d = D.here.origin.distanceTo(at);
    if (!D.inside(at, 25) && d < (this.walker && this.near?.body.def.prime ? 260 : 2600)) marks.push({ key: 'quarter', pos: out(D.here.origin.clone().setLength(D.here.origin.length() + 9)), label: D.name, sub: `Shops, ${fmtDist(d)}`, kind: 'poi', edge: d < 700 });
  }
  private showMates(marks: Marker[], feet: THREE.Vector3) {
    for (const m of this.cabin.mates?.heads() ?? []) {
      const d = m.pos.distanceTo(feet);
      if (d < 14 && d > 2.4) marks.push({ key: `m${m.id}`, pos: m.pos, label: m.name, sub: '', kind: 'person' });
    }
  }
  private showHome(marks: Marker[]) {
    const h = this.hud, H = this.cabin.home!, w = this.walker!, at = this.atHome(), f = this.flight, p: [string, string][] = [];
    this.showMates(marks, this.focus());
    if (H.seat.pos.distanceTo(w.pos) > 3) marks.push({ key: 'seat', pos: H.toWorld(V().copy(H.seat.pos).setY(H.seat.pos.y + 1.3), V()), label: 'Pilot’s seat', sub: '', kind: 'poi' });
    if (f.mode === 'landed' && H.airlock.pos.distanceTo(w.pos) > 3) marks.push({ key: 'lock', pos: H.toWorld(V().copy(H.airlock.pos).setY(H.airlock.pos.y + 1.6), V()), label: 'Way out', sub: '', kind: 'poi' });
    if (at?.what === 'seat') p.push(['E', 'Sit down and fly']);
    else if (at?.what === 'lock') p.push(['E', f.mode === 'landed' ? f.wet ? 'Into the water' : 'Step outside' : 'Look out of the window']);
    const mate = this.mateHere();
    if (mate) p.push([at?.what === 'mate' ? 'E' : 'T', `Talk to ${HAND[mate.id]!.name}`]);
    if (!at && !mate && this.touch.act) p.push(['E', this.touch.act.label]);
    if (at?.what !== 'seat') p.push(['K', 'Back to the controls']);
    this.touch.prompts(w, p);
    h.setMenu('', null);
    h.setFlight(f.mode === 'landed' ? 0 : f.speed, null, 0, false);
    h.setPrompts(this.talk.isOpen || !H.ready ? [] : p);
    h.setStick(0, 0, 'none');
    h.setJet(w.fuel);
  }
  private showVault(marks: Marker[]) {
    const h = this.hud, v = this.saga.vault!, w = this.walker!, say = this.saga.prompt(w.pos), d = v.deck, s = this.saga.s;
    this.showMates(marks, this.focus());
    const mark = (key: string, pos: THREE.Vector3, label: string, y: number, kind: Marker['kind'] = 'poi') => { const far = pos.distanceTo(w.pos); if (far > 3 && far < 60) marks.push({ key, pos: d.toWorld(V().copy(pos).setY(pos.y + y), V()), label, sub: '', kind }); };
    d.leaves.forEach((l, i) => { if (!s.read.includes(i)) mark(`leaf${i}`, l.pos, '', 1.8); });
    if (s.ending) mark('lock', d.lock.pos, 'Your ship', 1.8);
    h.setMenu('', null);
    h.setFlight(w.speed, null, 0, false);
    h.setPrompts(this.talk.isOpen || !say ? [] : [['E', say]]);
    h.setStick(0, 0, 'none');
    h.setJet(w.fuel);
  }

  private drawn = 0;
  /** Bars, sights and everyone with a gun out. */
  private showFight(marks: Marker[]) {
    const h = this.hud, C = this.combat, f = this.flight, c = this.command, helm = this.mode === 'helm', st = this.deals.stats, fit = this.deals.fitout;
    const own = this.mode === 'ship' && f.mode !== 'landed' && !(f.berth && f.mode === 'landing') && !this.wild.bare, foe0 = C.held ? C.foe : null;
    if (helm) h.setGauges({ shield: c.flag!.shield, hull: c.flag!.hull, energy: c.moon && this.ruin.phase !== 'idle' ? this.ruin.full : c.lances, power: c.moon && this.ruin.phase !== 'idle' ? 'Dish' : 'Lances', missiles: null, note: c.moon ? this.gunNote() : c.loaded >= 1 ? `${c.salvo} missiles ready` : `Tubes loading, ${Math.round(c.loaded * 100)}%`, hot: C.threat < 20e3 || c.alert });
    else h.setGauges(own ? { shield: C.shield / st.shield, hull: fit.hull, energy: C.energy / st.energy, power: WEAPONS.find((w) => w.id === fit.weapon)!.tag, missiles: fit.missiles, rack: { most: st.missiles, print: C.print, flares: C.flares, flareMost: C.flareMost }, hot: !!foe0 || C.threat < 20e3 || C.quiet < 20 || C.energy < st.energy * 0.98 || fit.hull < 0.6 } : null);
    const A = this.armed, up = this.mode === 'foot' && A.drawn;
    if (this.mode === 'foot' && (A.drawn || (this.boarding.inside && !this.boarding.guest))) {
      const s = A.status;
      h.setGauges({ shield: A.kit.shield / A.kit.room, hull: A.kit.hull / FRAME.hull, energy: Math.min(1, s.rounds / s.mag), power: 'Rounds', missiles: null, note: `${s.name}, ${s.rounds} of ${s.mag}`, hot: true });
    } else if (this.mode === 'foot' && this.mount?.gauges) h.setGauges(this.mount.gauges());
    else if (this.mode === 'foot' && this.walker && (A.kit.hull < FRAME.hull - 1 || A.kit.shield < A.kit.room - 1)) h.setGauges({ shield: A.kit.shield / A.kit.room, hull: A.kit.hull / FRAME.hull, energy: this.walker.fuel, power: 'Jetpack', missiles: null, hot: true });
const F = up ? A.fight : null;
    h.setCross(F && !this.talk.isOpen ? { px: A.scoped ? 0 : (Math.tan(F.spread) / Math.tan((this.world.camera.fov * Math.PI) / 360)) * innerHeight / 2, scoped: A.scoped, over: F.over, hit: A.hit, kind: A.hitKind, down: A.hitDown, foe: A.sized() } : null);
    h.setBlows(this.mode === 'foot' ? A.from(this.camQuat, this.walker!.on.quat) : []);
    h.setFlash(Math.max(C.hurt, A.hurt), C.ping);
    const foe = (own || helm) && f.mode !== 'pulse' ? C.foe : null, from = helm ? c.ship!.pos : f.pos;
    const word = foe ? this.gunnery.skill(foe) : '';
    h.setFoe(foe ? { ...this.gunnery.mood(foe), name: foe.title || foe.name, kind: `${foe.title ? `${foe.kind}, ${foe.name}` : foe.kind}${word ? `. ${word}` : ''}`, speed: fmtSpeed(foe.vel.length()).join(' '), hostile: foe.hostile, armoured: foe.shieldMax > 0, shield: foe.shieldMax ? foe.shield / foe.shieldMax : 0, hull: foe.hull / foe.hullMax, far: this.range(foe, from) } : null);
    h.sight.draw((own && f.mode === 'fly') || helm ? this.gunnery.sight(this.time, foe, helm ? null : { pos: f.pos, quat: f.quat }) : null, Math.min(0.1, Math.max(0, this.time - this.drawn)));
    this.drawn = this.time;
    if (!own && !helm) return;
    this.gunnery.marks(marks, from);
    const near = this.foes.filter((o) => o.hostile && o !== foe).map((o) => ({ o, d: o.pos.distanceTo(from) })).filter((x) => x.d < 30e3 + x.o.radius).sort((x, y) => x.d - y.d).slice(0, 7);
    const call = this.radio.contact;
    if (foe) marks.push({ key: 'foe', pos: foe.pos, label: foe.title || foe.name, sub: `${foe === call ? 'On the radio, ' : f.tail === foe ? (f.beside ? 'Keeping pace, ' : 'Flying to it, ') : ''}${fmtDist(Math.max(0, foe.pos.distanceTo(from) - foe.radius))}`, kind: foe === call ? 'call' : foe.hostile ? 'foe' : 'pick', size: foe.radius, edge: true });
    if (call && call !== foe) marks.push({ key: 'call', pos: call.pos, label: call.title || call.name, sub: 'On the radio', kind: 'call', size: call.radius, edge: true });
    for (const { o } of near) marks.push({ key: o.id, pos: o.pos, label: '', sub: '', kind: 'foe', edge: true });
  }

  private gunNote() {
    const R = this.ruin, a = R.aim ?? this.aimed(), pc = `${Math.round(R.full * 100)}%`;
    return R.phase === 'charge' ? `Dish filling, ${pc}. X calls it off` : R.phase === 'burn' ? 'Firing' : R.phase === 'cool' ? `Dish cooling, ${pc}` : a && !a.body?.def.rubble ? `X destroys ${a.name}` : 'Dish ready. T or Tab picks a target';
  }

  /** How far, and whether that is getting better. */
  private range(o: Foe, from: THREE.Vector3): string {
    const far = Math.max(0, o.pos.distanceTo(from) - o.radius), c = this.closing, dt = this.time - c.t;
    if (c.of !== o.id || dt > 1) Object.assign(c, { of: o.id, far, t: this.time, rate: 0 });
    else if (dt > 0.2) Object.assign(c, { far, t: this.time, rate: c.rate + ((c.far - far) / dt - c.rate) * 0.6 });
    const r = Math.abs(c.rate);
    return `${fmtDist(far)}, ${r < 4 ? 'holding distance' : `${c.rate > 0 ? 'closing' : 'moving apart'} at ${fmtSpeed(r).join(' ')}`}`;
  }
  /** Brackets on whoever would answer, before anybody says anything. */
  private showGlance(marks: Marker[], helm: boolean) {
    const c = helm ? null : this.glance?.contact;
    if (!c || c === this.combat.foe || this.flight.mode !== 'fly' || c.hostile) return;
    const k = marks.findIndex((m) => m.key === c.id);
    if (k >= 0) marks.splice(k, 1);
    marks.push({ key: c.id, pos: c.pos, label: c.name, sub: `${c.adrift ? 'Adrift' : c.hove ? 'Waiting for you' : c.kind}, ${fmtDist(Math.max(0, c.pos.distanceTo(this.flight.pos) - c.radius))}`, kind: 'ship', size: c.radius });
  }

  /** What to press in a fight, one thing at a time, until somebody has won one. Null when there is nothing to say about it. */
  private warTip(): string | null {
    const C = this.combat, f = this.flight, had = (k: string) => this.save.hints.includes(k), foe = C.foe, asked = this.trouble.calling && f.target?.key === 'mayday';
    if (asked && (f.auto || f.mode === 'pulse')) this.done('mayday');
    if (f.mode !== 'fly') return null;
    if (C.inbound.length && !had('flares')) { if (C.flares < C.flareMost) this.done('flares'); return 'Missile incoming. Press Y for flares, then turn hard'; }
    if (C.threat < 9000 && foe?.hostile) {
      if (this.save.purse.score.kills >= 1) return null;
      if (!C.lock.on) return C.lock.state === 'aside' || C.lock.state === 'none' ? 'Turn toward the red arrow to face the enemy' : 'Keep the enemy in front until it says locked';
      return this.deals.fitout.missiles ? this.combat.idle < 3 ? 'Press R to fire a missile. Hold R to mark several enemies, then let go' : 'Locked. Left mouse fires the guns, R fires a missile' : 'Left mouse fires the guns. Aim at the small circle ahead of the enemy';
    }
    if (!had('scoop') && this.gunnery.salvage.cans.length) { if (this.gunnery.salvage.cans.some((c) => c.caught)) this.done('scoop'); return 'Fly close to the floating canisters to pick them up'; }
    if (asked && !had('mayday') && !f.auto) return `Press J to fly to the ${this.trouble.calling} and help it`;
    return null;
  }
  /** Seconds each line has been up. Nothing stays for ever: forty seconds of it is plenty, taken up or not. */
  private nags = new Map<string, number>();
  private nagAt = 0;
  private nudge(): string {
    const t = this.hint(), dt = clamp(this.time - this.nagAt, 0, 1), k = t.slice(0, 24), n = (this.nags.get(k) ?? 0) + dt; // The same advice about another part of town is the same advice.
    this.nagAt = this.time;
    if (t) this.nags.set(k, n);
    return n < 40 ? t : '';
  }
  /** One thing to press at a time, only until you have done it once. */
  private hint(): string {
    if (HUSH.on()) return '';
    const had = (k: string) => this.save.hints.includes(k);
    // On Venar Prime one thing is said at a time, and there is nothing there to scan for.
    const prime = !!this.walker && !this.field.inside && !!this.near?.body.def.prime; if (prime && (this.hud.calming || this.hud.speaking)) return '';
    const f = this.flight;
    if (this.mode === 'helm') return this.command.throttle ? (this.done('helm'), '') : had('helm') || this.combat.foe ? '' : 'W and S set the speed, the mouse steers';
    if (this.mode === 'ship') { const tip = this.warTip(); if (tip !== null) return tip; if (this.wild.in) return ''; }
    if (this.cabin.inside || this.saga.vault?.inside || this.strange.inside) return '';
    if (this.walker) {
      if (this.armed.drawn && this.walker.on.station !== this.boarding.deck) return '';
      if (this.aboard) return this.command.ship?.citadel ? (had('orders') ? '' : 'Press C to give orders') : had('talk') ? '' : 'Press E near someone to talk';
      if (this.walker.on.station && this.walker.on.station === this.boarding.deck) {
        if (this.boarding.guest) return had('visit') ? '' : 'Press E near someone to talk. Opening the crates counts as robbery';
        if (this.armed.drawn && this.armed.status.rounds < this.armed.status.mag) this.done('fight');
        return had('fight') ? '' : 'Left mouse fires, right mouse aims, R reloads. Number keys or the wheel change weapon';
      }
      if (this.field.inside) return '';
      if (this.walker.on.station) return !had('counter') ? 'Follow the markers to a shop and press E at the counter' : had('talk') ? '' : 'Press E near someone to talk';
      if (this.cars.at) return '';
      if (!this.war.near && this.downtown.here && !had('quarter') && !(this.locals.city && isPrime(this.locals.city.layout))) { if (this.downtown.inside(this.walker.pos)) this.done('quarter'); else return `Shops and side jobs are in the ${this.downtown.name}. Follow the marker, or press N`; }
      if (this.lift && !had('drive')) return 'Press E beside a car to take it, then hold Space to fly it';
      if (this.locals.people && !had('talk') && this.locals.people.nearest(this.focus(), 25)) return 'Walk up to someone and press E to talk';
      if (this.homes.here && !had('build') && this.homes.at(this.focus(), 0)) return 'Press C to build. Start with a landing pad so settlers can arrive';
      if (this.war.near) return '';
      if (this.field.amid) return '';
      if (prime) return had('primemap') ? '' : 'Press M for the map of the city. It can take you to any place on it';
      if (!had('scan')) return 'Press F to scan for animals, plants and places nearby';
      if (!had('board')) return 'Press R to call the ship to you';
      if (!had('claim') && this.save.purse.credits > CLAIM && this.walker.on.body && !unfit(this.walker.on.body.def)) return `Press C to claim this land for ${CLAIM.toLocaleString('en-US')} credits and build a colony`;
      return '';
    }
    if (f.auto) return '';
    if (f.mode === 'landed' && f.berth && f.berth.station === this.saga.vault?.deck) return '';
    if (f.mode === 'landed' && f.berth && f.berth.station === this.boarding.deck) return had('visit') || had('fight') ? '' : this.boarding.guest ? 'Press E to go aboard' : 'Press E to go aboard. The crew will attack you';
    if (f.mode === 'landed' && this.deals.port && !had('trade') && !this.homes.at(f.pos, 120)) return 'Press E to step outside, then find a shop to trade or take jobs';
    if (f.mode === 'landed') return had('exit') ? (had('warp') ? '' : 'Press M for the galaxy map, then pick another star') : 'Press E to step outside';
    if (f.berth || f.tail) return '';
    if (this.glance?.contact && this.chosen !== this.glance.contact && !had('beside') && !had('hail') && !this.combat.foe?.hostile) return 'Press G to hail the ship in brackets, or Q to fly to it';
    if (this.boarding.near(f.pos) && !had('alongside')) return 'Press L to dock with this ship';
    if (this.combat.foe?.hostile) return '';
    if (!had('places') && f.mode === 'fly') return 'Press N for a list of places to visit, then pick one to travel there';
    if (!had('dock') && f.mode === 'fly' && this.locals.stations.some((s) => f.pos.distanceTo(s.pos) < s.radius + 9000)) return 'Press L to dock at the station';
    if (!had('land')) {
      if (this.wild.in) return '';
      if (f.mode === 'pulse' || f.mode === 'landing') return '';
      if (f.body.giant) return 'This planet has no solid ground. Press Tab to pick another, then J to fly there';
      if (!f.attached && f.target && f.worthPulse(f.target) && f.pos.distanceTo(f.target.pos) > f.target.radius * 8) return `Press J to fly fast to ${f.target.name}`;
      if (!f.attached || f.clear > f.body.def.radius * 0.12) return 'Point at the planet and hold W. The ship slows down by itself near it';
      return f.clear > 2500 ? 'Fly lower to land' : 'Press L to land';
    }
    if (!had('dock') && f.mode === 'fly' && this.locals.stations.length && f.clear > 30_000) return 'Press N and pick a station to dock at';
    if (!had('warp') && f.mode === 'fly' && f.clear > 30_000) return 'Press M for the galaxy map, then pick a star to warp to';
    if (!had('aft') && f.mode === 'fly' && this.cabin.has(this.save.purse.ship) && f.speed < 3000) return 'Press K to get up and walk about your ship';
    return '';
  }
}
