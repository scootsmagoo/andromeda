import { freshField, type FieldSave } from './field-save';
import { freshCheats, type CheatState } from './cheats';
import { bareSuit, type Suit } from '../universe/bench';
import { freshStable, type Stable } from '../universe/beasts';
import type { Mined } from '../universe/lodes';
import type { Colony } from '../universe/colony';
import type { Errand } from '../universe/favours';
import type { KinSave } from '../universe/enclave-life';
import type { Contact, Traffic } from '../render/traffic';
import type { RoverSave } from '../universe/rover';
import { Rng } from '../core/rng';
import { FITS, WEAPONS, fitScale, modelOf, resale, tooBig, type FitId, type ModelId, type PrizeId, type ShipId, type ShotKind } from '../universe/arms';
import { FACTIONS } from '../universe/civ';
import { GOOD, GOODS, GROUPS, HOLDS, LOCKERS, RANKS, deals, glutNow, jobsAt, neighbours, quote, rankOf, reach, stockOf, type Glut, type Good, type Job, type Neighbour, type Port } from '../universe/trade';
import { generateSystem } from '../universe/system';
import type { Host } from './legion';
import { DEATHSTAR, type Posse } from '../universe/deathstar';
import { SMALL_ARM, type ArmId } from '../universe/smallarms';
import { battleAt, freshWar, type WarSave } from '../universe/war';
import { bountiesAt, type Bounty, type Front } from '../universe/trouble';
import type { Losses } from '../universe/lost';
import { HAND, bunks, type Trade } from '../universe/hands';
import type { MoraleSave } from './crew';
import type { SaveData } from './save';
import type { LawSave } from './law';
import { shipLoad } from './steads/load';

/** What is bolted to one ship. */
export interface Fitout {
  /** Bought for this ship, and the ones in use. */
  weapons: ShotKind[]; weapon: ShotKind;
  fits: Record<FitId, number>;
  /** What is left of the hull, 0 to 1, and of the missiles. */
  hull: number; missiles: number;
}
/** Missiles a ship can carry: one for each gun and six for luck, and four more for every rack added. */
export const rackOf = (guns: number, rack: number) => 6 + guns + 4 * rack;
export const freshFit = (): Fitout => ({ weapons: ['pulse'], weapon: 'pulse', fits: { shield: 0, armour: 0, engine: 0, reactor: 0, rack: 0 }, hull: 1, missiles: 8 });
/** The command ship, once there is one. */
export interface Flag { name: string; hull: number; shield: number; morale: MoraleSave | null; /** She has a small moon bolted to the bottom of her: see universe/deathstar.ts. */ moon?: boolean }
/** What a fitted ship can do. */
export interface Stats { hull: number; shield: number; energy: number; missiles: number; speed: number; turn: number; guns: number; /** Bigger ships carry bigger guns. */ punch: number }

/** The part of a saved game that is about making a living. */
export interface Purse {
  credits: number;
  /** Seconds of play. Prices, boards and deadlines run on this. */
  clock: number;
  hold: number;
  locker: number;
  cargo: Record<string, { n: number; paid: number }>;
  jobs: Job[];
  /** Board entries already taken. */
  taken: string[];
  glut: Record<string, Glut>;
  standing: number[];
  group: { id: number; done: number } | null;
  quiet: number;
  delivered: number;
  /** The ship being flown, and every ship owned. */
  ship: ShipId;
  ships: Partial<Record<ShipId, Fitout>>;
  /** Hand weapons owned, and the one in use. */
  arms: { owned: ArmId[]; current: ArmId | null };
  /** Keepers of counters met: how often, and what was spent there last. */
  met: Record<string, { n: number; bought: number }>;
  flag: Flag | null;
  /** What is no longer on any map because of the player: see universe/lost.ts. Older games have none. */
  lost?: Losses;
  /** Who is following the death star about, if it has given anybody cause. */
  posse?: Posse | null;
  /** What the legions have been told to do, and what they have taken. */
  legion?: Host;
  bounties: Bounty[];
  /** Ships beaten, bounties paid, battles won, machines stopped, ships taken. */
  score: { kills: number; bounties: number; battles: number; engines: number; prizes: number };
  /** Quiet Engines and shots undone, for the schedule. */
  stopped: Record<string, number>;
  /** News already told. */
  told: string[];
  /** Hired crew, in the order they came aboard. */
  hands: Hand[];
  /** Land the player has claimed. */
  colonies: Colony[];
  /** Life in cities: favours under way and done, back doors that have been pointed out, and what the player has on. */
  town: { open: Errand[]; done: string[]; dens: string[]; scarf: Tint | null; coat: Tint | null };
  /** What the peoples of the cities think of the player, and what has gone on with them: see universe/enclave-life.ts. Older games have none. */
  kin?: KinSave;
  /** Small things picked up on foot, by id: see universe/items.ts. */
  pack: Record<string, number>;
  /** Ore taken lately, so that it stays taken: see lodes.ts. And what has been done to the suit: see bench.ts. */
  mined: Mined; suit: Suit;
  /** Everything with legs that has agreed to come along: see universe/beasts.ts. */
  beasts: Stable;
  /** What has been done at places out in the open: see field.ts. */
  field: FieldSave;
  /** The rover, and where it was left: see universe/rover.ts. Older games have none until it is asked for. */
  rover?: RoverSave;
  /** Warrants out for the player, by town, and what an evidence locker has of theirs. Older games have none. */
  law?: LawSave;
  /** Who has won what, and what the player had to do with it: see universe/war.ts. Older games are at peace until loaded. */
  war?: WarSave;
  /** What has been typed into the console and left on. */
  cheats: CheatState;
}
export type Tint = readonly [number, number, number];
/** `past` counts how much of their story they have told, last at `spoke`. `party` walks with the player on foot. */
export interface Hand { id: string; since: number; past: number; spoke: number; party: boolean }
export const freshPurse = (): Purse => ({ credits: 600, clock: 0, hold: 0, locker: 0, cargo: {}, jobs: [], taken: [], glut: {}, standing: FACTIONS.map(() => 0), group: null, quiet: 0, delivered: 0,
  ship: 'wayfarer', ships: { wayfarer: freshFit() }, arms: { owned: ['sidearm'], current: 'sidearm' }, met: {}, flag: null, bounties: [], score: { kills: 0, bounties: 0, battles: 0, engines: 0, prizes: 0 }, stopped: {}, told: [], hands: [], colonies: [], pack: {}, mined: {}, suit: bareSuit(), beasts: freshStable(), field: freshField(), town: { open: [], done: [], dens: [], scarf: null, coat: null }, cheats: freshCheats(), war: freshWar() });
export const MAX_JOBS = 5, MAX_BOUNTIES = 3;
export const cr = (n: number) => `${Math.round(n).toLocaleString('en-US')} cr`;

export interface Surroundings { traffic: Traffic | null; pos: { distanceTo(p: Contact['pos']): number }; /** In open flight, not docked, landed or warping. */ flying: boolean; pulsing: boolean; settled: number; /** Close enough to anyone for a patrol to care. */ watched: boolean }

/** Money, cargo, contracts, reputation and the law. No drawing here: it speaks through `say`. */
export class Dealings {
  /** Where the ship is parked, if there is a till there. */
  port: Port | null = null;
  local: Port[] = [];
  /** Under inspection: who, and seconds until they have seen everything. */
  stop: { by: Contact; left: number; near: boolean; age: number } | null = null;
  /** Aboard the command ship, which has its own workshop. */
  aboard = false;
  /** The ship or what is fitted to it changed. */
  onShip: (swap: boolean) => void = () => {};
  onFlag: () => void = () => {};
  private calm = 70;
  private far: { star: string; list: Neighbour[] } | null = null;
  private home: { star: Parameters<typeof neighbours>[0]; id: string } | null = null;
  private rng = new Rng((Math.random() * 2 ** 32) >>> 0);

  constructor(private save: SaveData, private say: (title: string, sub?: string, bad?: boolean) => void, private changed: () => void) {}

  get p() {
    return this.save.purse;
  }
  arrive(star: Parameters<typeof neighbours>[0], id: string, local: Port[]) {
    this.home = { star, id };
    this.local = local;
    this.port = null;
    this.stop = null;
    this.calm = 60;
  }
  /** Settled systems nearby. Worked out the first time anyone asks. */
  get neighbours(): Neighbour[] {
    if (!this.home) return [];
    if (this.far?.star !== this.home.id) this.far = { star: this.home.id, list: neighbours(this.home.star) };
    return this.far.list;
  }

  // ---- Crew

  get cheats() { return (this.p.cheats ??= freshCheats()); }
  /** Those with a bunk on the ship being flown. The rest follow on the next freighter. */
  get aboardship(): Hand[] { return this.p.hands.slice(0, bunks(this.p.ship)); }
  has(trade: Trade) { return (this.cheats.crew ? this.p.hands : this.aboardship).some((h) => HAND[h.id]?.trade === trade); }

  // ---- Hold

  roomOn(id: ShipId) { return modelOf(id).hold + HOLDS[this.p.hold]!.units - HOLDS[0].units; }
  get room() { return this.roomOn(this.p.ship); }
  get secret() { return LOCKERS[this.p.locker]!.units; }
  get used() {
    let n = 0;
    for (const id in this.p.cargo) n += this.p.cargo[id]!.n;
    for (const j of this.p.jobs) n += j.units;
    return n + shipLoad(this.save.life);
  }
  /** The locker is extra space, but only for things you would rather not discuss. */
  get free() {
    const hot = Math.min(this.secret, this.hot(-1));
    return this.room - (this.used - hot);
  }
  freeFor(g: { kind: string }) {
    return this.free + (g.kind === 'hot' ? Math.max(0, this.secret - this.hot(-1)) : 0);
  }
  /** Units this faction would object to. -1 counts everything anyone would. */
  hot(faction: number) {
    let n = 0;
    for (const id in this.p.cargo) if (GOOD[id]!.kind === 'hot' && (faction < 0 || GOOD[id]!.banned.includes(faction))) n += this.p.cargo[id]!.n;
    for (const j of this.p.jobs) if (j.hot && faction !== 2) n += j.units;
    return n;
  }
  exposed(faction: number) {
    return Math.max(0, this.hot(faction) - this.secret);
  }

  // ---- Standing and groups

  perk(id: number): number {
    const g = this.p.group;
    return g?.id === id ? reach(g.done) : 0;
  }
  regard(faction: number, by: number) {
    const s = this.p.standing;
    if (faction >= 0 && faction < s.length) s[faction] = Math.max(-100, Math.min(100, s[faction]! + by));
  }
  canJoin(id: number, port = this.port): string | null {
    const g = GROUPS[id]!;
    if (this.p.group?.id === id) return 'You are a member';
    if (!port) return 'You can only join at a port';
    if (g.faction >= 0 && port.faction !== g.faction) return `You can only join at a ${FACTIONS[g.faction]!.short} port`;
    if (g.faction < 0) return this.p.quiet > 0 ? null : 'Deliver one smuggling contract first';
    return this.p.standing[g.faction]! >= 3 ? null : `Do some trade with ${g.faction === 2 ? 'Rustwake' : FACTIONS[g.faction]!.name.replace(/^The /, 'the ')} first`;
  }
  join(id: number) {
    if (this.canJoin(id)) return;
    this.p.group = { id, done: 0 };
    this.say(`You joined ${GROUPS[id]!.name.replace(/^The /, 'the ')}`, GROUPS[id]!.perk);
    this.changed();
  }
  quit() {
    if (!this.p.group) return;
    this.p.jobs = this.p.jobs.filter((j) => j.group < 0);
    this.p.group = null;
    this.changed();
  }

  // ---- Market

  private glutKey = (port: Port, g: Good) => `${port.id}/${g.id}`;
  glut(port: Port, g: Good) {
    return glutNow(this.p.glut[this.glutKey(port, g)], this.p.clock);
  }
  /** Regulars get a better deal; people they distrust pay for it. */
  private edge(port: Port) {
    return Math.max(-0.08, Math.min(0.03, (this.p.standing[port.faction] ?? 0) * 0.0008)) + (this.has('trader') ? 0.045 : 0);
  }
  price(port: Port, g: Good, n: number, buy: boolean) {
    const q = quote(port, g, n, buy, this.p.clock, this.glut(port, g), this.edge(port));
    return buy || g.kind !== 'living' ? (buy || g.kind !== 'hot' ? q : Math.round(q * (1 + 0.25 * this.perk(5)))) : Math.round(q * (1 + 0.15 * this.perk(4)));
  }
  stock(port: Port, g: Good) {
    return stockOf(port, g, this.glut(port, g));
  }
  /** The best place to sell one unit, among ports whose prices the ship can hear. */
  bestSale(g: Good, but: Port): { port: Port; each: number; ly: number } | null {
    let best: { port: Port; each: number; ly: number } | null = null;
    const look = (q: Port, ly: number) => {
      if (q.id === but.id || !deals(q, g)) return;
      const each = this.price(q, g, 1, false);
      if (!best || each > best.each) best = { port: q, each, ly };
    };
    for (const q of this.local) look(q, 0);
    if (this.perk(3) || this.has('scout') || this.p.told.includes('map')) for (const n of this.neighbours) for (const q of n.ports) look(q, n.ly);
    return best;
  }
  /** How many could be bought right now. */
  most(g: Good) {
    const port = this.port;
    if (!port) return 0;
    let n = Math.max(0, Math.min(this.stock(port, g), this.freeFor(g)));
    while (n > 0 && this.price(port, g, n, true) > this.p.credits) n--;
    return n;
  }
  buy(g: Good, n: number) {
    const port = this.port;
    n = Math.min(n, this.most(g));
    if (!port || n <= 0) return;
    const cost = this.price(port, g, n, true), c = (this.p.cargo[g.id] ??= { n: 0, paid: 0 });
    this.p.credits -= cost;
    c.n += n;
    c.paid += cost;
    this.shift(port, g, -n);
    this.regard(port.faction, cost / 1500);
    this.changed();
  }
  sell(g: Good, n: number) {
    const port = this.port, c = this.p.cargo[g.id];
    if (!port || !c || !deals(port, g)) return;
    n = Math.min(n, c.n);
    if (n <= 0) return;
    const got = this.price(port, g, n, false), cost = (c.paid / c.n) * n;
    this.p.credits += got;
    c.paid -= cost;
    c.n -= n;
    if (!c.n) delete this.p.cargo[g.id];
    this.shift(port, g, n);
    this.regard(port.faction, got / 1500);
    this.say(`Sold ${n} ${g.name.toLowerCase()} for ${cr(got)}`, got >= cost ? `${cr(got - cost)} profit` : `${cr(cost - got)} loss`);
    this.changed();
  }
  private shift(port: Port, g: Good, n: number) {
    this.p.glut[this.glutKey(port, g)] = { n: this.glut(port, g) + n, t: this.p.clock };
    for (const k in this.p.glut) if (Math.abs(glutNow(this.p.glut[k], this.p.clock)) < 0.5) delete this.p.glut[k];
  }

  // ---- Fittings

  fitCost(what: 'hold' | 'locker'): number | null {
    const next = (what === 'hold' ? HOLDS : LOCKERS)[this.p[what] + 1];
    return next ? Math.round(next.cost * (1 - Math.min(0.5, 0.3 * this.perk(2)))) : null;
  }
  fit(what: 'hold' | 'locker') {
    const cost = this.fitCost(what);
    if (cost === null || cost > this.p.credits || !this.port) return;
    this.p.credits -= cost;
    this.p[what]++;
    this.say(what === 'hold' ? `The hold now takes ${this.room} units` : `Hidden locker: ${this.secret} units`, what === 'hold' ? '' : 'Patrols cannot find what is in it.');
    this.changed();
  }

  // ---- The shipyard

  get model() { return modelOf(this.p.ship); }
  get fitout() { return (this.p.ships[this.p.ship] ??= freshFit()); }
  get stats(): Stats {
    const m = this.model, f = this.fitout.fits, tough = this.has('engineer') ? 1.2 : 1, quick = this.has('pilot') ? 1.1 : 1;
    return {
      hull: Math.round(m.hull * (1 + 0.3 * f.armour) * tough), shield: Math.round(m.shield * (1 + 0.35 * f.shield) * tough), energy: 50 * m.guns * (1 + 0.3 * f.reactor), missiles: rackOf(m.guns, f.rack),
      speed: m.speed * (1 + 0.12 * f.engine) * quick, turn: m.turn * (1 + 0.12 * f.engine) * quick, guns: m.guns, punch: Math.sqrt(Math.max(1, m.length / 17)) * (this.has('gunner') ? 1.25 : 1),
    };
  }
  /** Work can be done at any port, or in the command ship's own hangar. */
  get yard() { return !!this.port || this.aboard; }
  private off(cost: number) { return Math.round(cost * (1 - Math.min(0.5, 0.3 * this.perk(2)))); }
  weaponCost(id: ShotKind) { return this.off(WEAPONS.find((w) => w.id === id)!.cost * fitScale(this.model)); }
  upgradeCost(id: FitId): number | null {
    const next = FITS.find((f) => f.id === id)!.costs[this.fitout.fits[id]];
    return next === undefined ? null : this.off(next * fitScale(this.model));
  }
  private spend(cost: number) {
    if (!this.yard || cost > this.p.credits) return false;
    this.p.credits -= cost;
    return true;
  }
  buyShip(id: ModelId, name = '') {
    const m = modelOf(id);
    if (id === 'sovereign') {
      if (this.p.flag || !this.port || !this.spend(m.cost)) return;
      this.p.flag = { name: name.trim().slice(0, 18) || m.name, hull: 1, shield: 1, morale: null };
      this.say(`The ${this.p.flag.name} is yours`, 'It is waiting nearby. Press N and pick it to go aboard.');
      this.changed();
      this.onFlag();
      return;
    }
    if (this.p.ships[id] || !this.spend(m.cost)) return;
    this.p.ships[id] = freshFit();
    this.say(`The ${m.name} is yours`, 'Your other ships wait for you at any port.');
    if (this.used <= this.roomOn(id)) this.fly(id);
    this.changed();
  }
  /** What the yard wants for a death star. A command ship is taken in part exchange: they build the rest onto it. */
  get moonCost() { return DEATHSTAR.cost - (this.p.flag ? modelOf('sovereign').cost : 0); }
  buyMoon(name = '') {
    if (this.p.flag?.moon || !this.port || !this.spend(this.moonCost)) return;
    this.giveMoon(name);
    this.say(`The ${this.p.flag!.name} is yours`, 'It is waiting nearby with its escort. Press N and pick it to go aboard.');
    this.changed();
    this.onFlag();
  }
  /** Hers, however it was paid for. */
  giveMoon(name = '') {
    const f = this.p.flag, called = name.trim().slice(0, 18);
    this.p.flag = { name: called || (f && f.name !== modelOf('sovereign').name ? f.name : DEATHSTAR.name), hull: 1, shield: 1, morale: f?.morale ?? null, moon: true };
  }
  /** Drops whatever was bound for somewhere that no longer exists. How many contracts and colonies that was. */
  bereave(star: string, keys: (key: string) => boolean, planets: (id: number) => boolean) {
    const L = this.p.legion;
    if (L) { L.realm = L.realm.filter((h) => h.star !== star || !keys(h.key)); L.jobs = L.jobs.filter((j) => j.star !== star || !keys(j.key)); }
    const P = this.p, jobs = P.jobs.length, homes = P.colonies.length;
    P.jobs = P.jobs.filter((j) => j.to.star !== star || !keys(j.to.key));
    P.colonies = P.colonies.filter((c) => c.star !== star || !planets(c.planet));
    this.far = null;
    this.changed();
    return { jobs: jobs - P.jobs.length, homes: homes - P.colonies.length };
  }
  whyNotFly(id: ShipId): string | null {
    if (!this.yard) return 'You can only change ships at a port with a shipyard';
    if (tooBig(id) && (this.port?.kind === 'city' || this.port?.kind === 'world')) return 'This ship is too big to land. Pick it up at a station';
    return this.used > this.roomOn(id) ? 'Your cargo does not fit in this ship' : null;
  }
  fly(id: ShipId) {
    if (!this.p.ships[id] || this.p.ship === id || this.whyNotFly(id)) return;
    this.p.ship = id;
    this.service();
    this.onShip(true);
    this.changed();
  }
  /** One of the armada's, for as long as it is wanted. It comes as it is and goes on the list with the rest. */
  draw(id: ShipId) {
    this.p.ships[id] ??= freshFit();
    this.p.ship = id;
    this.service();
    this.onShip(true);
    this.changed();
  }
  /** Puts the player in a ship taken in flight. What fits of its cargo stays in the hold; what the player had comes along whether it fits or not. */
  seize(cls: PrizeId, hull: number, goods: readonly { good: string; n: number }[]): { cramped: boolean; kept: number } {
    this.p.ships[cls] = { ...freshFit(), hull: Math.max(0.35, Math.min(1, hull)), missiles: 2 };
    this.p.score.prizes++;
    const cramped = this.used > this.roomOn(cls);
    this.p.ship = cls;
    let kept = 0;
    for (const g of goods) kept += this.stow(g.good, g.n);
    this.onShip(true);
    this.changed();
    return { cramped, kept };
  }
  whyNotSell(id: ShipId): string | null {
    return !this.yard ? 'You can only sell ships at a port with a shipyard' : this.p.ship === id ? 'You are flying it. Switch ships first' : id === 'wayfarer' ? 'Your first ship cannot be sold' : null;
  }
  sellShip(id: ShipId) {
    if (!this.p.ships[id] || this.whyNotSell(id)) return;
    const pay = resale(id);
    delete this.p.ships[id];
    this.say(`Sold the ${modelOf(id).name.toLowerCase()} for ${cr(pay)}`, '');
    this.earn(pay);
  }
  /** Finds room for goods nobody paid for. Returns how many fitted. */
  stow(good: string, n: number): number {
    const g = GOOD[good];
    if (!g || (n = Math.min(n, this.freeFor(g))) <= 0) return 0;
    (this.p.cargo[good] ??= { n: 0, paid: 0 }).n += n;
    this.changed();
    return n;
  }

  // ---- Things to hold

  armCost(id: ArmId) { return this.off(SMALL_ARM[id].cost); }
  buyArm(id: ArmId): boolean {
    if (this.p.arms.owned.includes(id) || !this.spend(this.armCost(id))) return false;
    this.p.arms.owned.push(id);
    this.p.arms.current = id;
    this.changed();
    return true;
  }

  mount(id: ShotKind) {
    const f = this.fitout;
    if (!f.weapons.includes(id)) {
      if (!this.spend(this.weaponCost(id))) return;
      f.weapons.push(id);
    }
    f.weapon = id;
    this.onShip(false);
    this.changed();
  }
  upgrade(id: FitId) {
    const cost = this.upgradeCost(id);
    if (cost === null || !this.spend(cost)) return;
    this.fitout.fits[id]++;
    this.service();
    this.onShip(false);
    this.changed();
  }
  /** Dock crews patch and refill whatever comes in. It is on the house. */
  private service() {
    const f = this.fitout;
    f.hull = 1;
    f.missiles = this.stats.missiles;
  }
  /** Comes to rest aboard the command ship. */
  come() {
    this.aboard = true;
    if (this.fitout.hull < 0.99) this.say('Hull repaired', 'Free on your command ship.');
    this.service();
    this.onShip(false);
  }

  // ---- Bounties

  wanted(): Bounty[] {
    const port = this.port;
    return port ? bountiesAt(port, this.p.clock, { star: port.star, system: port.system }, this.neighbours).filter((b) => !this.p.taken.includes(b.id)) : [];
  }
  /** Battles here and in the systems around. */
  fronts(): { front: Front; star: Neighbour['star']; ly: number }[] {
    if (!this.home) return [];
    return [{ star: this.home.star, ly: 0 }, ...this.neighbours].flatMap(({ star, ly }) => { const front = battleAt(star, generateSystem(star).civ, this.p.clock); return front && front.id !== this.over ? [{ front, star, ly }] : []; });
  }
  /** The battle already settled here. */
  over = '';
  hunt(b: Bounty) {
    if (this.p.bounties.length >= MAX_BOUNTIES) return;
    this.p.bounties.push(b);
    this.p.taken = [...this.p.taken, b.id].slice(-60);
    this.changed();
  }
  forget(id: string) {
    this.p.bounties = this.p.bounties.filter((b) => b.id !== id);
    this.changed();
  }
  earn(n: number) { this.p.credits += n; this.changed(); }
  claim(b: Bounty) {
    this.p.bounties = this.p.bounties.filter((q) => q.id !== b.id);
    this.p.score.bounties++;
    this.regard(b.faction, 2 + b.level * 1.5);
    this.say(`Bounty collected: ${b.who}`, `${cr(b.pay)} paid by ${FACTIONS[b.faction]!.name.replace(/^The /, 'the ')}.`);
    this.earn(b.pay);
  }
  /** Whatever was drifting in the wreck, if there is room for it. */
  salvage(size: number): string | null {
    const g = this.rng.pick(GOODS.filter((q) => q.kind !== 'living')), n = Math.min(this.freeFor(g), this.rng.int(1, 2 + size * 3));
    if (n <= 0) return null;
    (this.p.cargo[g.id] ??= { n: 0, paid: 0 }).n += n;
    this.changed();
    return `${n} ${g.name.toLowerCase()}`;
  }
  /** The ship is gone; you are not. Cargo goes with it, and the salvage crew wants paying. */
  lose(): number {
    const fee = Math.round(Math.min(this.p.credits * 0.1, 2500));
    this.p.credits -= fee;
    this.p.cargo = {};
    this.p.jobs = [];
    this.service();
    this.changed();
    return fee;
  }

  // ---- Contracts

  board(): Job[] {
    const port = this.port;
    if (!port) return [];
    return jobsAt(port, this.p.clock, this.local, this.neighbours, this.p.group && (GROUPS[this.p.group.id]!.faction === port.faction || this.p.group.id === 5) ? this.p.group.id : -1).filter((j) => !this.p.taken.includes(j.id));
  }
  pay(j: Job) {
    const k = j.kind === 'freight' ? 0.2 * this.perk(0) : j.kind === 'quiet' ? 0.25 * this.perk(5) : 0.25 * this.perk(1);
    return Math.round(j.pay * (1 + k));
  }
  whyNot(j: Job): string | null {
    if (this.p.jobs.length >= MAX_JOBS) return `You can only carry ${MAX_JOBS} contracts at once`;
    if (j.units > this.freeFor({ kind: j.hot ? 'hot' : '' })) return 'Not enough room in your hold';
    if ((this.p.standing[j.faction] ?? 0) <= -40 && !j.hot) return 'Your standing with them is too low';
    return null;
  }
  take(j: Job) {
    if (this.whyNot(j)) return;
    this.p.jobs.push({ ...j, due: j.limit ? this.p.clock + j.limit : 0 });
    this.p.taken = [...this.p.taken, j.id].slice(-60);
    this.changed();
  }
  drop(id: string) {
    const j = this.p.jobs.find((q) => q.id === id);
    if (!j) return;
    this.p.jobs = this.p.jobs.filter((q) => q !== j);
    this.regard(j.faction, -4);
    this.changed();
  }
  /** Called when the ship comes to rest somewhere. */
  berth(port: Port | null) {
    this.port = port;
    this.aboard = false;
    if (!port) return;
    if (this.fitout.hull < 0.99) this.say('Hull repaired', 'Free at any port.');
    this.service();
    this.onShip(false);
    this.dockside(port);
    for (const j of this.p.jobs.filter((q) => q.to.id === port.id)) {
      const late = j.due > 0 && this.p.clock > j.due, pay = Math.round(this.pay(j) * (late ? 0.4 : 1));
      this.p.jobs = this.p.jobs.filter((q) => q !== j);
      this.p.credits += pay;
      this.p.delivered++;
      if (j.hot) this.p.quiet++;
      this.regard(j.faction, j.hot ? 0.5 : 3);
      this.regard(port.faction, j.hot ? 0 : 1.5);
      this.say(`Delivered: ${j.what}`, late ? `${cr(pay)} paid, reduced for being late.` : `${cr(pay)} paid.`);
      const g = this.p.group;
      if (g) {
        const was = rankOf(g.done++), now = rankOf(g.done);
        if (now > was) this.say(`${GROUPS[g.id]!.name}: you are now ${now === 2 ? 'an' : 'a'} ${RANKS[now]}`, 'Your member benefit is now bigger.');
      }
    }
    this.changed();
  }

  // ---- The law

  /** A look in the hold on arrival. Not every time, and never in the locker. */
  private dockside(port: Port) {
    this.stand();
    const n = this.exposed(port.faction);
    if (!n) return;
    if (this.rng.chance(this.perk(5) ? 0.12 : 0.25)) this.caught(port.faction, 'Dock inspectors');
    else this.say('No inspection at this port', 'Your illegal cargo was not found.');
  }
  private caught(faction: number, who: string) {
    let worth = 0, units = 0, spare = this.secret;
    // The locker keeps what fits; everything else hot goes.
    for (const g of GOODS) {
      const c = this.p.cargo[g.id];
      if (!c || g.kind !== 'hot' || !g.banned.includes(faction)) continue;
      const keep = Math.min(spare, c.n), lost = c.n - keep;
      spare -= keep;
      if (!lost) continue;
      worth += g.base * lost;
      units += lost;
      c.paid *= keep / c.n;
      c.n = keep;
      if (!keep) delete this.p.cargo[g.id];
    }
    for (const j of this.p.jobs.filter((q) => q.hot && faction !== 2)) {
      if (j.units <= spare) { spare -= j.units; continue; }
      units += j.units;
      worth += j.pay * 0.5;
      this.p.jobs = this.p.jobs.filter((q) => q !== j);
    }
    if (!units) return;
    const fine = Math.round(Math.min(this.p.credits * 0.5, 150 + worth * 0.3));
    this.p.credits -= fine;
    this.regard(faction, -9);
    this.say(`${who} took ${units} units of cargo`, `Fined ${cr(fine)}. ${FACTIONS[faction]!.short} opinion of you has dropped.`, true);
    this.changed();
  }
  /** Throws anything illegal overboard. */
  jettison(): boolean {
    const n = this.hot(-1);
    if (!n) return false;
    for (const g of GOODS) if (g.kind === 'hot') delete this.p.cargo[g.id];
    for (const j of this.p.jobs.filter((q) => q.hot)) this.p.jobs = this.p.jobs.filter((q) => q !== j);
    this.say(`Threw ${n} units of illegal cargo overboard`, '');
    this.changed();
    return true;
  }
  private stand(why = '') {
    if (!this.stop) return;
    this.stop = null;
    this.calm = this.rng.range(150, 320);
    if (why) this.say(why);
  }

  update(dt: number, s: Surroundings) {
    this.p.clock += dt;
    if (s.settled < 0) return;
    if (!this.stop) {
      // Hot holds draw attention. Honest ones get a glance now and then.
      if (!s.flying || !s.watched || s.pulsing) return;
      const hot = this.exposed(s.settled) > 0;
      this.calm -= dt * (hot ? (this.perk(5) ? 1.2 : 2.4) : 0.18) * ((this.p.standing[s.settled] ?? 0) < -20 ? 1.8 : 1);
      if (this.calm > 0) return;
      this.calm = 60;
      const by = s.traffic?.intercept();
      if (!by) return;
      this.stop = { by, left: 13, near: false, age: 0 };
      this.say(`${by.name} wants to search your ship`, hot ? 'You carry illegal cargo. Press J to run, or X to throw it overboard.' : 'You carry nothing illegal. Wait for it to finish.', hot);
      return;
    }
    const q = this.stop, d = s.pos.distanceTo(q.by.pos);
    q.age += dt;
    if (d < 1200) q.near = true;
    const hot = this.exposed(s.settled) > 0;
    if (s.pulsing || (q.near && d > 8000)) {
      s.traffic?.standDown();
      if (hot) this.regard(s.settled, -1.5);
      this.stand(hot ? 'You escaped the search' : '');
      return;
    }
    if (q.age > 75 || !s.traffic?.contacts.includes(q.by)) {
      s.traffic?.standDown();
      this.stand();
      return;
    }
    if (d < 900) q.left -= dt;
    if (q.left > 0) return;
    s.traffic.standDown();
    this.stop = null;
    this.calm = this.rng.range(150, 320);
    if (hot) this.caught(s.settled, q.by.name);
    else {
      this.regard(s.settled, 0.6);
      this.say('Search over: nothing illegal found', 'You are free to go.');
      this.changed();
    }
  }
}
