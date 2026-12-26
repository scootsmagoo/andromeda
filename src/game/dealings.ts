import type { Contact, Traffic } from '../render/traffic';
import { Rng } from '../core/rng';
import { FACTIONS } from '../universe/civ';
import { GOOD, GOODS, GROUPS, HOLDS, LOCKERS, RANKS, deals, glutNow, jobsAt, neighbours, quote, rankOf, reach, stockOf, type Glut, type Good, type Job, type Neighbour, type Port } from '../universe/trade';
import type { SaveData } from './save';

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
}
export const freshPurse = (): Purse => ({ credits: 600, clock: 0, hold: 0, locker: 0, cargo: {}, jobs: [], taken: [], glut: {}, standing: [0, 0, 0, 0, 0], group: null, quiet: 0, delivered: 0 });
export const MAX_JOBS = 5;
export const cr = (n: number) => `${Math.round(n).toLocaleString('en-US')} cr`;

export interface Surroundings { traffic: Traffic | null; pos: { distanceTo(p: Contact['pos']): number }; /** In open flight, not docked, landed or warping. */ flying: boolean; pulsing: boolean; settled: number; /** Close enough to anyone for a patrol to care. */ watched: boolean }

/** Money, cargo, contracts, reputation and the law. No drawing here: it speaks through `say`. */
export class Dealings {
  /** Where the ship is parked, if there is a till there. */
  port: Port | null = null;
  local: Port[] = [];
  /** Under inspection: who, and seconds until they have seen everything. */
  stop: { by: Contact; left: number; near: boolean; age: number } | null = null;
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

  // ---- Hold

  get room() { return HOLDS[this.p.hold]!.units; }
  get secret() { return LOCKERS[this.p.locker]!.units; }
  get used() {
    let n = 0;
    for (const id in this.p.cargo) n += this.p.cargo[id]!.n;
    for (const j of this.p.jobs) n += j.units;
    return n;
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
    if (!port) return 'Sign up at a port';
    if (g.faction >= 0 && port.faction !== g.faction) return `Sign up at any ${FACTIONS[g.faction]!.short} port`;
    if (g.faction < 0) return this.p.quiet > 0 ? null : 'Finish one quiet job first';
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
    return Math.max(-0.08, Math.min(0.03, (this.p.standing[port.faction] ?? 0) * 0.0008));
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
    if (this.perk(3)) for (const n of this.neighbours) for (const q of n.ports) look(q, n.ly);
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
    this.say(what === 'hold' ? `The hold now takes ${this.room} units` : `Hidden locker: ${this.secret} units`, what === 'hold' ? '' : 'Patrols will not find it.');
    this.changed();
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
    if (this.p.jobs.length >= MAX_JOBS) return 'You have enough on';
    if (j.units > this.freeFor({ kind: j.hot ? 'hot' : '' })) return 'No room';
    if ((this.p.standing[j.faction] ?? 0) <= -40 && !j.hot) return 'They do not trust you';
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
    if (!port) return;
    this.dockside(port);
    for (const j of this.p.jobs.filter((q) => q.to.id === port.id)) {
      const late = j.due > 0 && this.p.clock > j.due, pay = Math.round(this.pay(j) * (late ? 0.4 : 1));
      this.p.jobs = this.p.jobs.filter((q) => q !== j);
      this.p.credits += pay;
      this.p.delivered++;
      if (j.hot) this.p.quiet++;
      this.regard(j.faction, j.hot ? 0.5 : 3);
      this.regard(port.faction, j.hot ? 0 : 1.5);
      this.say(`Delivered: ${j.what}`, late ? `Late, so ${cr(pay)}.` : `${cr(pay)} paid.`);
      const g = this.p.group;
      if (g) {
        const was = rankOf(g.done++), now = rankOf(g.done);
        if (now > was) this.say(`${GROUPS[g.id]!.name}: you are now ${now === 2 ? 'an' : 'a'} ${RANKS[now]}`, 'Your member benefit just got better.');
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
    else this.say('Nobody looked in the hold', 'This time.');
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
    this.say(`${n} units went out of the airlock`, 'Officially, there was never anything there.');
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
      this.say(`${by.name} wants a look in your hold`, hot ? 'Hold still and be searched, or run: J, or put 8 km behind you. X throws it overboard.' : 'Nothing to hide. Fly steady for a moment.', hot);
      return;
    }
    const q = this.stop, d = s.pos.distanceTo(q.by.pos);
    q.age += dt;
    if (d < 1200) q.near = true;
    const hot = this.exposed(s.settled) > 0;
    if (s.pulsing || (q.near && d > 8000)) {
      s.traffic?.standDown();
      if (hot) this.regard(s.settled, -1.5);
      this.stand(hot ? 'You lost them' : '');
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
      this.say(`${q.by.name}: all in order`, FACTIONS[s.settled]!.style === 'patched' ? 'You could use more junk in there, though.' : 'Thank you for your patience. Safe travels.');
      this.changed();
    }
  }
}
