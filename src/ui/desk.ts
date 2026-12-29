import './desk.css';
import type { Dealings } from '../game/dealings';
import { MAX_BOUNTIES, MAX_JOBS, cr } from '../game/dealings';
import type { Sighting } from '../game/doom';
import { PIECE, REWARD, clockText } from '../game/doom';
import { FITS, MODEL, MODELS, WEAPONS, modelOf, readPrize, resale, type ShipId } from '../universe/arms';
import { type Way as Fires, SMALL_ARMS, type ArmId } from '../universe/smallarms';
import { KEEPER_LABEL, type KeeperRole } from '../universe/keepers';
import { FACTIONS } from '../universe/civ';
import { BUILD, CLAIM, moodName, needs, repairCost, tally, tierName, type Built, type Colony } from '../universe/colony';
import { LEVELS, PIRATE_SIDE, sideName, type Bounty } from '../universe/trouble';
import { GOOD, GOODS, GROUPS, HOLDS, LOCKERS, RANKS, deals, midPrice, rankOf, standingName, type Job, type Port } from '../universe/trade';
import { decodeAddress } from '../universe/galaxy';
import type { StarRef } from '../universe/types';
import type { Outfitting } from '../game/outfit';
import { el, fmtDist } from './dom';
import type { Stall } from '../game/stall';
import { beastPage } from './beastpage';
import { packPage, sellPack } from './packpage';

export type Tab = 'journal' | 'places' | 'colony' | 'market' | 'work' | 'hunt' | 'yard' | 'arms' | 'ship' | 'groups' | 'pack' | 'beasts';
/** Somewhere the ship can go in this system. */
/** Ways of getting to a place that has been picked from a list. */
export type Way = 'appear' | 'warp';
export interface Place { key: string; name: string; kind: string; far: number; faction: number; port: Port | null; here: boolean; target: boolean; /** A battle, a bounty, or something worse. */ trouble: boolean; /** The player's command ship. */ own: boolean }
export interface Story {
  pages: { title: string; text: string; now: boolean }[];
  /** `go` is false when there is nowhere in particular to be. */
  step: { text: string; go: boolean } | null;
  crew: { id: string; name: string; trade: string; does: string; party: boolean; aboard: boolean; full: boolean }[];
  bunks: number;
}
/** The quarter outside, when the player is near one. */
export interface Quarter { name: string; venues: { trade: string; name: string; label: string }[]; /** Why nobody can walk in from here just now. */ off: string | null }
export interface DeskHooks {
  places(): Place[];
  quarter(): Quarter | null;
  /** To the doorstep of a venue, or a marker over it. */
  call(trade: string, how: 'appear' | 'mark'): void;
  /** Things promised to people in cities. */
  favours(): { title: string; note: string; city: string; here: boolean; go(how: Way): void }[];
  /** To exactly that place, in this system or another: there at once, or by warp and then down by itself. */
  go(key: string, how: Way, star?: StarRef): void;
  mark(key: string): void;
  close(): void;
  doom(): Sighting[];
  portrait(id: ShipId): Promise<HTMLCanvasElement>;
  armPortrait(id: ArmId): Promise<HTMLCanvasElement>;
  /** Brings the command ship to the player. */
  callFlag(): void;
  blip(ok: boolean): void;
  story(): Story;
  /** What is in the pack, and what can be done with it. */
  readonly pack: Outfitting;
  /** Whoever has agreed to come along on four legs, or six, or two. */
  readonly beasts: Stall;
  /** Sets off for wherever the story goes next. */
  pursue(how: Way): void;
  /** Has one of the crew come along on foot, or stay. */
  bring(id: string, on: boolean): void;
  /** The player's own colonies, and what can be done with them from here. */
  homes: { list(): Colony[]; here(): Colony | null; loading(): boolean; collect(c: Colony): void; load(c: Colony, good: string): void; mend(c: Colony, q: Built): void; rename(c: Colony, name: string): void; visit(c: Colony, how: Way): void; local(c: Colony): boolean };
  /** Why the ship cannot leave right now, or null. */
  grounded(): string | null;
}
/** What to expect of the ones that do more than go bang. */
const WAYS: Partial<Record<Fires, string>> = { shell: 'Bursts', grenade: 'Bounces, then bursts', flame: 'Sets fire to things', frost: 'Freezes them solid', rail: 'Hold to charge, let go to fire. Goes through everybody', swarm: 'Finds its own way', disc: 'Comes back. R calls it home early', well: 'Pulls everything in, then bursts', shove: 'Throws them, and you too if you aim it at a wall', bubble: 'They float off, and then they do not' };
const TABS: [Tab, string][] = [['journal', 'Journal'], ['pack', 'Pack'], ['beasts', 'Beasts'], ['places', 'Places'], ['colony', 'Colonies'], ['market', 'Market'], ['work', 'Contracts'], ['hunt', 'Bounties'], ['yard', 'Shipyard'], ['arms', 'Armourer'], ['ship', 'Cargo'], ['groups', 'Groups']];
const css = (f: number) => FACTIONS[f]?.css ?? '#b9bdb6';
const folk = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} billion people` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} million people` : `${n.toLocaleString('en-US')} people`);
const ly = (n: number) => `${n.toFixed(1)} light years`;

/** What anybody can look up without leaving the ship. The rest is across a counter from somebody. */
const OWN: readonly Tab[] = ['journal', 'pack', 'beasts', 'places', 'colony', 'work', 'hunt', 'ship'];

/** The one screen for getting around and getting paid. The game waits while it is open. */
export class Desk {
  readonly root = el('div', 'desk');
  isOpen = false;
  private tab: Tab = 'places';
  /** The counter it was opened at, if any. Only that trade is done there. */
  shop: KeeperRole | null = null;
  private body = el('div', 'desk-body');
  private tabs = el('div', 'desk-tabs');
  private money = el('b');
  private hold = el('span');
  private news = el('p', 'desk-news');

  constructor(parent: HTMLElement, private d: Dealings, private on: DeskHooks) {
    const shut = el('button', '', 'Close');
    shut.onclick = () => on.close();
    this.tabs.setAttribute('role', 'tablist');
    for (const [id, name] of TABS) {
      const b = el('button', '', name);
      b.dataset.tab = id;
      b.setAttribute('role', 'tab');
      b.onclick = () => this.show(id);
      this.tabs.append(b);
    }
    this.news.setAttribute('role', 'status');
    this.root.append(el('div', 'desk-box', el('header', '', this.tabs, el('div', 'desk-purse', this.money, this.hold), shut), this.news, this.body));
    this.root.hidden = true;
    parent.append(this.root);
    addEventListener('keydown', (e) => {
      if (!this.isOpen || e.repeat || (e.target instanceof HTMLInputElement && e.code !== 'Escape')) return;
      if (e.code === 'Escape' || e.code === 'KeyN' || e.code === 'KeyB' || e.code === 'KeyO' || e.code === 'KeyY' || (e.code === 'Tab' && this.tab === 'pack' && document.activeElement === document.body)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        on.close();
      }
    }, true);
  }

  open(tab: Tab, shop: KeeperRole | null = null) {
    this.shop = shop;
    for (const b of this.tabs.children) {
      const t = (b as HTMLElement).dataset.tab as Tab;
      (b as HTMLElement).hidden = shop ? t !== tab && t !== 'ship' && t !== 'pack' : !OWN.includes(t);
    }
    this.isOpen = true;
    this.root.hidden = false;
    this.news.textContent = '';
    this.show(tab);
  }
  close() {
    this.isOpen = false;
    this.root.hidden = true;
  }
  /** The same page again, from what is true now. */
  refresh() { this.show(this.tab); }
  /** Results of what was just done, since toasts are behind the panel. */
  tell(title: string, sub = '') {
    this.news.textContent = sub ? `${title}. ${sub}` : title;
  }

  private show(tab: Tab) {
    const same = tab === this.tab, at = this.body.scrollTop;
    this.tab = tab;
    for (const b of this.tabs.children) b.setAttribute('aria-selected', String((b as HTMLElement).dataset.tab === tab));
    this.money.textContent = cr(this.d.p.credits);
    this.hold.textContent = `Hold ${this.d.used} of ${this.d.room}${this.d.secret ? ` + ${this.d.secret} hidden` : ''}`;
    this.body.replaceChildren(...{ journal: () => this.journal(), pack: () => packPage(this.d, this.on.pack, this.bits), beasts: () => beastPage(this.on.beasts, this.bits), places: () => this.places(), colony: () => this.colonies(), market: () => this.market(), work: () => this.work(), hunt: () => this.hunt(), yard: () => this.yard(), arms: () => this.arms(), ship: () => this.ship(), groups: () => this.groups() }[tab]());
    this.body.scrollTop = same ? at : 0;
  }
  private bits = { act: (n: string, fn: () => void, why: string | null = null, cls = '') => this.act(n, fn, why, cls), tell: (t: string, s?: string) => this.tell(t, s) };
  private act(name: string, fn: () => void, why: string | null = null, cls = '') {
    const b = el('button', cls, name);
    b.disabled = !!why;
    if (why) b.title = why;
    b.onclick = () => {
      this.news.textContent = '';
      fn();
      this.on.blip(true);
      if (this.isOpen) this.show(this.tab);
    };
    return b;
  }
  private dot(faction: number) {
    const i = el('i', 'desk-dot');
    i.style.background = css(faction);
    return i;
  }
  private empty(t: string) {
    return el('p', 'desk-empty', t);
  }

  // ---- The story so far, and who is in it

  private journal() {
    const favours = this.on.favours(), s = this.on.story(), now = s.pages.filter((p) => p.now), past = s.pages.filter((p) => !p.now).reverse();
    const page = (p: { title: string; text: string }) => el('article', '', el('b', '', p.title), el('p', '', p.text));
    return [
      ...now.map((p) => el('div', 'desk-now', page(p), s.step && el('footer', '', el('span', '', s.step.text), s.step.go ? this.pair((how) => this.on.pursue(how)) : ''))),
      now.length || past.length ? '' : this.empty('Nothing yet. Fly about for a bit. Somebody will want something, they always do.'),
      ...(favours.length ? [el('h3', '', 'Favours'), el('ul', 'desk-list', ...favours.map((f) => el('li', f.here ? 'on' : '', el('div', 'grow', el('b', '', f.title), el('span', '', `${f.note}. ${f.city}`)), f.here ? el('span', 'num', 'Here') : this.pair((how) => f.go(how)))))] : []),
      el('h3', '', `Crew (${s.crew.length} of ${s.bunks} bunks)`),
      s.crew.length ? el('ul', 'desk-list', ...s.crew.map((c) => el('li', c.party ? 'on' : '', el('div', 'grow', el('b', '', c.name), el('em', '', c.trade), el('span', '', c.aboard ? c.does : 'Waiting at port. There is no bunk for them on this ship.')),
        c.aboard ? this.act(c.party ? 'Stay with the ship' : 'Come with me', () => this.on.bring(c.id, !c.party), !c.party && c.full ? 'Two at a time' : null) : ''))) : this.empty('Just you. People looking for a ship stand near the counters at stations and in cities. Somebody will be there most days.'),
      past.length ? el('h3', '', 'Before that') : '',
      past.length ? el('div', 'desk-past', ...past.map(page)) : '',
    ].filter((x) => x !== '') as HTMLElement[];
  }

  // ---- Places

  private places() {
    const all = this.on.places().sort((a, b) => a.far - b.far), lived = all.filter((p) => p.port), rough = all.filter((p) => p.trouble), own = all.find((p) => p.own), wild = all.filter((p) => !p.port && !p.trouble && !p.own), stuck = this.on.grounded();
    const row = (p: Place): HTMLElement => {
      const due = this.d.p.jobs.filter((j) => j.to.id === p.port?.id).length;
      return el('li', p.target ? 'on' : '', this.dot(p.faction),
        el('div', 'grow', el('b', '', p.name), due > 0 && el('em', '', due === 1 ? 'Delivery due here' : `${due} deliveries due here`), el('span', '', `${p.kind}${p.port ? `, ${folk(p.port.souls)}` : ''}`)),
        el('span', 'num', p.here ? 'You are here' : fmtDist(p.far)),
        !p.here && this.act('Mark', () => { this.on.mark(p.key); this.tell(`${p.name} is marked`); }),
        !p.here && this.ways(p.key));
    };
    const near = this.d.neighbours, q = this.on.quarter();
    return [
      own ? el('ul', 'desk-list', el('li', 'on', this.dot(-1), el('div', 'grow', el('b', '', own.name), el('em', '', 'Yours'), el('span', '', own.kind)), el('span', 'num', this.d.aboard ? 'You are aboard' : fmtDist(own.far)), !this.d.aboard && this.act('Call her over', () => this.on.callFlag(), stuck), !this.d.aboard && this.ways(own.key))) : '',
      rough.length ? el('h3', '', 'Trouble in this system') : '',
      rough.length ? el('ul', 'desk-list rough', ...rough.map(row)) : '',
      el('h3', '', 'Where people live in this system'),
      lived.length ? el('ul', 'desk-list', ...lived.map(row)) : this.empty('Nobody lives here. The nearest settled systems are below.'),
      ...(q ? [el('h3', '', q.name), el('ul', 'desk-list', ...q.venues.map((v) => el('li', '', this.dot(-1), el('div', 'grow', el('b', '', v.name), el('span', '', v.label)), this.act('Mark', () => { this.on.call(v.trade, 'mark'); this.tell(`${v.name} is marked`); }), this.act('Appear there', () => this.on.call(v.trade, 'appear'), q.off ?? this.on.grounded(), 'primary'))))] : []),
      el('h3', '', 'Settled systems nearby'),
      near.length ? el('ul', 'desk-list', ...near.map((n) => {
        const due = this.d.p.jobs.filter((j) => n.ports.some((q) => q.id === j.to.id)).length, st = n.ports.filter((q) => q.kind !== 'world').length;
        return el('li', '', this.dot(n.faction.id), el('div', 'grow', el('b', '', n.star.name), n.capital && el('em', '', 'Capital'), due > 0 && el('em', '', 'Delivery due here'),
          el('span', '', `${n.faction.short} space. ${st} ${st === 1 ? 'station' : 'stations'}${n.cities ? `, ${n.cities} ${n.cities === 1 ? 'city' : 'cities'}` : ''}${n.ports.some((q) => q.kind === 'world') ? ', a city world' : ''}`)),
        el('span', 'num', ly(n.ly)), this.ways('', n.star));
      })) : this.empty('Nobody within 42 light years. Open the galaxy map and look for coloured territory.'),
      wild.length ? el('h3', '', 'Other worlds here') : '',
      wild.length ? el('ul', 'desk-list', ...wild.map(row)) : '',
    ].filter((x) => x !== '') as HTMLElement[];
  }

  /** The two ways of being taken somewhere, side by side. */
  private pair(go: (how: Way) => void) {
    const stuck = this.on.grounded();
    return el('span', 'desk-ways', this.act('Appear there', () => go('appear'), stuck, 'primary'), this.act('Warp there', () => go('warp'), stuck, 'primary'));
  }
  private ways(key: string, star?: StarRef) { return this.pair((how) => this.on.go(key, how, star)); }

  // ---- Colonies

  private colonies() {
    const H = this.on.homes, all = H.list(), here = H.here();
    if (!all.length) return [el('h3', '', 'Colonies'), this.empty(`You have no land yet. Walk to somewhere you like on almost any world and press C. A claim costs ${cr(CLAIM)}, one to a world, and comes with a charter house. Build a landing pad next and people will start to arrive.`)];
    return [...all].sort((a, b) => +(b === here) - +(a === here)).flatMap((c) => {
      const t = tally(c), want = needs(c, t).slice(0, 3), hurt = c.built.filter((q) => q.hurt), near = c === here, name = el('input'), n = c.folk.length;
      name.value = c.name;
      name.maxLength = 24;
      name.setAttribute('aria-label', 'Name of the colony');
      name.onchange = () => { H.rename(c, name.value); this.show(this.tab); };
      const bar = (label: string, v: number, max: number, text: string) => { const i = el('i'); i.style.width = `${Math.max(2, Math.min(1, v / Math.max(1, max)) * 100)}%`; return el('div', 'desk-stat', el('span', '', label), el('div', '', i), el('span', '', text)); };
      return [
        el('h3', 'colony-name', name, el('em', '', `${tierName(n)} on ${c.world}${H.local(c) ? '' : `, ${c.system}`}`)),
        el('div', 'colony',
          el('div', '',
            bar('People', n, t.beds, `${n} of ${t.beds} beds`), bar('Mood', c.mood, 100, moodName(c.mood)), bar('Power', t.made, Math.max(t.used, t.made), `${Math.round(t.made)} made, ${t.used} used`),
            bar('Food', t.feeds, Math.max(n, t.feeds), `feeds ${Math.floor(t.feeds)}`), bar('Work', Math.min(n, t.jobs), t.jobs, `${Math.min(n, t.jobs)} of ${t.jobs} jobs`), bar('Store', t.stocked, t.store, `${t.stocked} of ${t.store}`),
            el('p', 'desk-tip', want.length ? `${want.map((w) => w.text).join('. ')}.` : 'Nobody has a single complaint. It is unnerving.')),
          el('ul', 'desk-list', ...c.log.slice(0, 5).map((l) => el('li', '', el('span', '', l.text))))),
        el('ul', 'desk-list',
          el('li', 'on', el('div', 'grow', el('b', '', cr(Math.floor(c.till))), el('span', '', 'In the till: rent, taxes and whatever the freighter paid')), 
            !near && this.pair((how) => H.visit(c, how)), this.act('Collect', () => H.collect(c), c.till < 1 ? 'Nothing yet' : null, 'primary')),
          ...Object.entries(c.stock).filter(([, k]) => k > 0).map(([g, k]) => el('li', '', el('div', 'grow', el('b', '', GOOD[g]!.name), el('span', '', `Worth about ${cr(GOOD[g]!.base)} each if you carry it yourself`)), el('span', 'num', `${k} units`), near && this.act('Load the ship', () => H.load(c, g), H.loading() ? null : 'Land the ship here first'))),
          el('li', '', el('div', 'grow', el('b', '', 'Freighters'), el('span', '', c.sell ? 'Call every eight minutes and buy what is in store, at a freighter’s price' : 'Told to leave the warehouse alone')), this.act(c.sell ? 'Keep it all for me' : 'Sell for me', () => { c.sell = !c.sell; })),
          ...hurt.map((q) => el('li', '', el('div', 'grow', el('b', '', BUILD[q.k].name), el('em', 'hot', 'Damaged')), el('span', 'num', cr(repairCost(q))), this.act('Mend', () => H.mend(c, q), repairCost(q) > this.d.p.credits ? 'Not enough credits' : null)))),
      ];
    });
  }

  // ---- Market

  private market() {
    const d = this.d, port = d.port;
    if (!port) return [this.empty('Dock at a station or land in a city to trade. The Places tab shows the nearest.')];
    const rows = GOODS.filter((g) => deals(port, g) || d.p.cargo[g.id]).map((g) => {
      const have = d.p.cargo[g.id], stock = d.stock(port, g), most = d.most(g), sale = d.bestSale(g, port), open = deals(port, g);
      const buy = d.price(port, g, 1, true), sell = d.price(port, g, 1, false), k = midPrice(port, g, d.p.clock, d.glut(port, g)) / g.base;
      const gain = sale ? sale.each - (have ? Math.min(have.paid / have.n, buy) : buy) : 0;
      return el('tr', '',
        el('td', '', el('b', '', g.name), g.kind === 'hot' && el('em', 'hot', g.banned.includes(port.faction) ? 'Illegal here' : 'Illegal elsewhere'), el('span', '', g.note)),
        el('td', 'num', open ? cr(buy) : 'Not traded', open && el('span', k < 0.88 ? 'good' : k > 1.15 ? 'bad' : '', k < 0.88 ? 'Cheap' : k > 1.15 ? 'Dear' : 'Fair')),
        el('td', 'num', String(stock)),
        el('td', 'num', have ? String(have.n) : '', have && el('span', '', `paid ${cr(have.paid / have.n)}`)),
        el('td', '', sale ? el('b', gain > 0 ? 'good' : '', `${gain > 0 ? '+' : ''}${Math.round(gain).toLocaleString('en-US')} each`) : '', sale && el('span', '', `${sale.port.name}${sale.ly ? `, ${ly(sale.ly)}` : ''}`)),
        el('td', 'acts', this.act('Buy 1', () => d.buy(g, 1), most < 1 ? 'No room, stock or money' : null), this.act(most > 1 ? `Buy ${most}` : 'Buy max', () => d.buy(g, most), most < 2 ? 'No room, stock or money' : null),
          this.act('Sell all', () => d.sell(g, have?.n ?? 0), !have ? 'You have none' : !open ? 'Nobody here will touch it' : null, have && open ? 'primary' : ''), open && have && el('span', '', `${cr(d.price(port, g, have.n, false))} for all`), open && !have && el('span', '', `sells for ${cr(sell)}`)));
    });
    return [
      el('h3', '', `${KEEPER_LABEL.market.shop} at ${port.name}`),
      el('p', 'desk-tip', 'Buy what is cheap here and carry it to where the next column says it sells. Selling a lot at once pushes the price down for a while.'),
      el('table', 'desk-table', el('thead', '', el('tr', '', ...['Goods', 'Price', 'In stock', 'You have', 'Sells best at', ''].map((t) => el('th', '', t)))), el('tbody', '', ...rows)),
      ...sellPack(d, port, this.bits),
    ];
  }

  // ---- Contracts

  private job(j: Job, mine: boolean) {
    const d = this.d, left = j.due - d.p.clock, here = d.local.some((p) => p.id === j.to.id), why = d.whyNot(j);
    const kind = { freight: 'Freight', urgent: 'Urgent', people: 'Passengers', quiet: 'No questions' }[j.kind];
    return el('li', '', this.dot(j.faction),
      el('div', 'grow', el('b', '', `${j.what[0]!.toUpperCase()}${j.what.slice(1)}`), el('em', j.hot ? 'hot' : '', kind), j.group >= 0 && el('em', '', 'Members only'),
        el('span', '', `${mine ? `From ${j.from} to` : 'To'} ${j.to.name}${here ? '' : `, ${j.to.system}${mine ? '' : `, ${ly(j.ly)}`}`}. ${j.units} ${j.kind === 'people' ? 'cabin units' : 'units'}${j.limit ? `, ${mine ? (left > 0 ? `${Math.ceil(left / 60)} min left` : 'late') : `within ${j.limit / 60} min`}` : ''}`)),
      el('span', 'num', cr(d.pay(j))),
      mine ? this.act('Drop', () => { d.drop(j.id); this.tell('Contract dropped', 'They will remember.'); }) : this.act('Accept', () => { d.take(j); this.tell('Contract accepted', here ? 'The Places tab will fly you there' : `${j.to.system} is in your list of nearby systems`); }, why, 'primary'),
      mine && this.ways(j.to.key, here ? undefined : decodeAddress(j.to.star) ?? undefined));
  }
  private work() {
    const d = this.d, board = d.board(), at = this.shop === 'work';
    return [
      el('h3', '', `Your contracts (${d.p.jobs.length} of ${MAX_JOBS})`),
      d.p.jobs.length ? el('ul', 'desk-list', ...d.p.jobs.map((j) => this.job(j, true))) : this.empty('Nothing on. Deliveries pay the moment you dock or land at the right place.'),
      el('h3', '', at ? `Board at ${d.port?.name}` : 'New work'),
      at ? (board.length ? el('ul', 'desk-list', ...board.map((j) => this.job(j, false))) : this.empty('The board is empty. New work goes up every quarter of an hour.')) : this.empty('Freight agents have it. Find the freight office at any station or city and ask.'),
    ];
  }

  // ---- Bounties, battles and the machines

  private bounty(b: Bounty, mine: boolean) {
    const d = this.d, here = d.local.some((p) => p.star === b.star), full = d.p.bounties.length >= MAX_BOUNTIES, n = b.classes.length - 1;
    const fleet = `${{ interceptor: 'A fighter', gunship: 'A gunship', capital: 'A warship' }[b.classes[0] as 'interceptor']}${n ? ` and ${n} ${n === 1 ? 'friend' : 'friends'}` : ', alone'}`;
    return el('li', '', this.dot(b.faction),
      el('div', 'grow', el('b', '', b.who), el('em', b.level > 2 ? 'hot' : '', LEVELS[b.level]), el('span', '', b.crime), el('span', '', `${fleet}. ${here ? 'In this system' : `${b.system}${mine ? '' : `, ${ly(b.ly)}`}`}`)),
      el('span', 'num', cr(b.pay)),
      mine ? this.act('Drop', () => d.forget(b.id)) : this.act('Take it', () => { d.hunt(b); this.tell('Bounty taken', here ? 'They are marked on the Places tab' : `Warp to ${b.system} and they will be on your list`); }, full ? `Three at a time` : null, 'primary'),
      mine && this.ways(`b${b.id}`, here ? undefined : decodeAddress(b.star) ?? undefined));
  }
  private hunt() {
    const d = this.d, board = d.wanted(), fronts = d.fronts(), s = d.p.score, at = this.shop === 'hunt';
    const war = fronts.map(({ front: f, star, ly: far }) => el('li', '', this.dot(f.a), el('div', 'grow', el('b', '', `${sideName(f.a)} against ${f.b === PIRATE_SIDE ? 'pirates' : sideName(f.b)}`), el('em', f.size > 1 ? 'hot' : '', ['', 'Skirmish', 'Fleet action', 'Major battle'][f.size]!),
      el('span', '', `${far ? `${star.name}, ${ly(far)}` : 'In this system'}. Breaks up in ${clockText(f.until - d.p.clock)}. Shoot at one side and the other pays you.`)), el('span', 'num', `${cr(f.pay)} to win`),
      this.ways('front', far ? star : undefined)));
    const doom = this.on.doom().map((q) => {
      const w = q.where, dot = el('i', 'desk-dot'), state = q.here ? (w.phase === 'firing' ? 'Firing now' : w.phase === 'cooling' ? (w.spoiled ? 'Shot broken off. Leaving' : 'Done here. Leaving') : `Fires in ${clockText(w.fires)}`) : w.phase === 'travelling' || w.phase === 'arriving' ? `On its way. Fires in ${clockText(w.fires)}` : w.phase === 'charging' ? `Charging. Fires in ${clockText(w.fires)}` : w.phase === 'firing' ? 'Firing now' : 'Moving on soon';
      dot.style.background = q.engine.css;
      return el('li', '', dot, el('div', 'grow', el('b', '', q.engine.name), el('em', 'hot', state), el('span', '', q.engine.lore[w.stop % q.engine.lore.length]!), el('span', '', q.here ? 'In this system' : `${w.star.name}, ${ly(q.ly)}`)), el('span', 'num', cr(REWARD)),
        this.ways('quiet', q.here ? undefined : w.star));
    });
    return [
      el('h3', '', `Your bounties (${d.p.bounties.length} of ${MAX_BOUNTIES})`),
      d.p.bounties.length ? el('ul', 'desk-list', ...d.p.bounties.map((b) => this.bounty(b, true))) : this.empty('Nobody in your sights. Bounties pay the moment the ship goes up.'),
      el('h3', '', at ? `Wanted at ${d.port?.name}` : 'New faces'),
      at ? (board.length ? el('ul', 'desk-list', ...board.map((b) => this.bounty(b, false))) : this.empty('You have taken the lot. New faces go up every twenty minutes.')) : this.empty('Ask the clerk at the bounty office of any station or city.'),
      el('h3', '', 'Battles nearby'),
      war.length ? el('ul', 'desk-list', ...war) : this.empty('All quiet for the moment.'),
      el('h3', '', 'The Quiet Engines'),
      el('p', 'desk-tip', `War machines the size of moons, left over from a war nobody remembers. They go from world to world and burn a hole in each. Break three of the six emitters and the shot fails. Break all six, then the core, and it stops for good. ${cr(PIECE)} an emitter, ${cr(REWARD)} for the machine. Bring a big ship.`),
      doom.length ? el('ul', 'desk-list', ...doom) : this.empty('All three have stopped. That was you.'),
      s.kills || s.prizes ? el('p', 'desk-tip', `${s.kills} ships beaten, ${s.prizes} taken, ${s.bounties} bounties paid, ${s.battles} battles won, ${s.engines} machines stopped.`) : '',
    ].filter((x) => x !== '') as HTMLElement[];
  }

  // ---- Shipyard

  private pictures = new Map<string, HTMLCanvasElement>();
  private queue: Promise<unknown> = Promise.resolve();
  private picture(id: string, make: () => Promise<HTMLCanvasElement>) {
    const box = el('div', 'desk-shot'), have = this.pictures.get(id);
    if (have) box.append(have);
    // One at a time: each has to be built before it can be drawn.
    else this.queue = this.queue.then(async () => {
      if (!this.isOpen || (this.tab !== 'yard' && this.tab !== 'arms')) return;
      await new Promise((r) => setTimeout(r, 30));
      const c = await make();
      this.pictures.set(id, c);
      if (box.isConnected) box.replaceChildren(c);
    }).catch(() => {});
    return box;
  }
  private yard() {
    const d = this.d, st = d.stats, fit = d.fitout, shut = d.yard ? null : 'Work is done at a port', poor = (n: number) => shut ?? (n > d.p.credits ? 'Not enough credits' : null);
    const top = (k: 'hull' | 'shield' | 'hold') => Math.max(...MODELS.filter((m) => m.id !== 'sovereign').map((m) => m[k]));
    const bar = (name: string, v: number, max: number, text: string) => { const i = el('i'); i.style.width = `${Math.max(3, Math.min(1, Math.sqrt(v / max)) * 100)}%`; return el('div', 'desk-stat', el('span', '', name), el('div', '', i), el('span', '', text)); };
    const card = (id: ShipId) => {
      const m = modelOf(id), own = !!d.p.ships[id], on = d.p.ship === id, why = d.whyNotFly(id);
      return el('article', on ? 'on' : '', this.picture(id, () => this.on.portrait(id)), el('header', '', el('b', '', m.name), el('em', '', m.role)), el('p', '', m.note),
        bar('Hull', m.hull, top('hull'), String(m.hull)), bar('Shield', m.shield, top('shield'), String(m.shield)), bar('Speed', m.speed, 1.5, `${Math.round(m.speed * 100)}%`), bar('Hold', d.roomOn(id), 364, `${d.roomOn(id)} units`),
        el('p', 'desk-tip', `${m.length} m, ${m.guns} ${m.guns === 1 ? 'gun' : 'guns'}${m.turrets ? `, ${m.turrets} ${m.turrets === 1 ? 'turret' : 'turrets'}` : ''}${m.crew > 1 ? `, crew of ${m.crew}` : ''}`),
        el('footer', '', own ? '' : el('span', 'num', cr(m.cost)), on ? el('em', '', 'You are flying this one') : own ? this.act('Fly this one', () => { d.fly(id); this.tell(`You are in the ${m.name}`); }, why, 'primary') : this.act('Buy', () => d.buyShip(m.id), poor(m.cost), 'primary'), own && !on ? this.act(`Sell for ${cr(resale(id))}`, () => d.sellShip(id), d.whyNotSell(id)) : ''));
    };
    const taken = (Object.keys(d.p.ships) as ShipId[]).filter((id) => readPrize(id));
    const big = MODEL.sovereign, name = el('input');
    name.value = big.name;
    name.maxLength = 18;
    name.setAttribute('aria-label', 'Name for the ship');
    return [
      el('h3', '', `Modifications: ${d.model.name}`),
      el('p', 'desk-tip', shut ? 'Dock at a station or land in a city to buy parts or change ships.' : 'Parts stay with the ship they are fitted to. Repairs and missiles are free wherever you park, and with nobody about the ship prints itself half a rack.'),
      el('ul', 'desk-list', ...FITS.map((f) => {
        const n = fit.fits[f.id], cost = d.upgradeCost(f.id);
        return el('li', '', el('div', 'grow', el('b', '', f.name), el('span', '', `${f.note} ${f.per}.`)), el('span', 'desk-pips', ...f.costs.map((_, i) => el('i', i < n ? 'on' : ''))), cost === null ? el('span', 'num', 'As good as it gets') : el('span', 'num', cr(cost)), cost !== null && this.act(`Fit level ${n + 1}`, () => { d.upgrade(f.id); this.tell(`${f.name} at level ${n + 1}`); }, poor(cost), 'primary'));
      })),
      el('h3', '', `Guns: ${st.guns} ${st.guns === 1 ? 'mount' : 'mounts'}`),
      fit.weapons.length > 1 ? el('p', 'desk-tip', 'All the guns you own for this ship stay aboard. The number keys or the wheel change between them in flight.') : '',
      el('ul', 'desk-list', ...WEAPONS.map((w) => {
        const own = fit.weapons.includes(w.id), on = fit.weapon === w.id, cost = d.weaponCost(w.id), dps = Math.round(w.damage * (w.salvo ?? 1) * w.rate * (w.single ? st.guns ** 0.7 : st.guns) * st.punch);
        return el('li', on ? 'on' : '', el('div', 'grow', el('b', '', w.name), el('span', '', `${w.note}${w.how ? ` ${w.how}.` : ''} About ${dps} damage a second${w.range ? `, out to ${(w.range / 1000).toFixed(1)} km` : ''}.`)), own ? '' : el('span', 'num', cr(cost)), on ? el('span', 'num', 'Fitted') : this.act(own ? 'Fit these' : 'Buy and fit', () => { d.mount(w.id); this.tell(`${w.name} fitted`); }, own ? shut : poor(cost), 'primary'));
      })),
      el('h3', '', 'Cargo space'),
      el('ul', 'desk-list',
        this.fit('hold', 'Cargo hold', `${d.room} units`, HOLDS[d.p.hold + 1] ? `Refit to ${d.room + HOLDS[d.p.hold + 1]!.units - HOLDS[d.p.hold]!.units} units` : null),
        this.fit('locker', 'Hidden locker', d.secret ? `${d.secret} units that no patrol will find` : 'Not fitted. Extra space that no patrol will find, for things you would rather not discuss.', LOCKERS[d.p.locker + 1] ? `Fit ${LOCKERS[d.p.locker + 1]!.units} units` : null)),
      ...(taken.length ? [el('h3', '', 'Ships you came by'), el('p', 'desk-tip', 'Fly them, or sell them here. The yard does not ask questions.'), el('div', 'desk-ships', ...taken.map(card))] : []),
      el('h3', '', 'Ships'),
      el('div', 'desk-ships', ...MODELS.filter((m) => m.id !== 'sovereign').map((m) => card(m.id))),
      el('h3', '', 'Something larger'),
      el('div', 'desk-big', el('div', '', el('b', '', d.p.flag ? d.p.flag.name : `${big.name}, ${big.role.toLowerCase()}`), el('p', '', d.p.flag ? 'Yours. She jumps with you from star to star. Land in her hangar, take the lift to the bridge and sit in the captain’s chair.' : big.note),
        el('p', 'desk-tip', `${big.length.toLocaleString('en-US')} m. ${big.crew.toLocaleString('en-US')} crew, 436 children, a school, a garden, a mess, lance batteries and a fighter wing. You walk around in her, talk to anybody, and fly her yourself. She does not replace the ship you fly now: that one lives in her hangar.`)),
        d.p.flag ? '' : el('footer', '', el('label', '', 'Name', name), el('span', 'num', cr(big.cost)), this.act('Buy her', () => d.buyShip('sovereign', name.value), !d.port ? 'Bought at a port' : poor(big.cost), 'primary'))),
    ];
  }

  // ---- Ship

  private ship() {
    const d = this.d, goods = Object.entries(d.p.cargo);
    const hot = d.hot(-1);
    return [
      el('h3', '', `Cargo, ${d.used} of ${d.room} units${d.secret ? `, and ${d.secret} more nobody will find` : ''}`),
      goods.length || d.p.jobs.length ? el('ul', 'desk-list',
        ...goods.map(([id, c]) => el('li', '', el('div', 'grow', el('b', '', GOOD[id]!.name), GOOD[id]!.kind === 'hot' && el('em', 'hot', 'Illegal in most places'), el('span', '', GOOD[id]!.note)), el('span', 'num', `${c.n} units, paid ${cr(c.paid)}`))),
        ...d.p.jobs.map((j) => el('li', '', el('div', 'grow', el('b', '', `${j.what[0]!.toUpperCase()}${j.what.slice(1)}`), j.hot && el('em', 'hot', 'Do not get searched'), el('span', '', `For ${j.to.name}, ${j.to.system}`)), el('span', 'num', `${j.units} units`)))) : this.empty('Empty, and slightly echoing.'),
      hot > 0 ? this.act('Throw illegal cargo overboard', () => d.jettison()) : '',
      d.p.group ? el('h3', '', 'Your group') : '',
      d.p.group ? el('ul', 'desk-list', el('li', 'on', this.dot(GROUPS[d.p.group.id]!.faction), el('div', 'grow', el('b', '', GROUPS[d.p.group.id]!.name), el('em', '', `${RANKS[rankOf(d.p.group.done)]}, ${d.p.group.done} contracts`), el('span', 'perk', GROUPS[d.p.group.id]!.perk)))) : '',
      el('h3', '', 'What people think of you'),
      el('ul', 'desk-list', ...FACTIONS.map((f) => {
        const s = d.p.standing[f.id]!, bar = el('i');
        bar.style.background = f.css;
        bar.style.width = `${Math.abs(s) / 2}%`;
        bar.style.left = `${s < 0 ? 50 + s / 2 : 50}%`;
        return el('li', '', this.dot(f.id), el('div', 'grow', el('b', '', f.name), el('span', '', f.blurb)), el('div', 'desk-bar', bar), el('span', 'num', standingName(s)));
      })),
    ].filter((x) => x !== '') as HTMLElement[];
  }

  // ---- Hand weapons

  private arms() {
    const d = this.d, k = d.p.arms;
    return [
      el('p', 'desk-tip', 'For boarding ships, and for places without a door policy. Ammunition is free. Weapons stay holstered on stations. In town they are your own affair, until somebody calls a constable.'),
      el('div', 'desk-ships', ...SMALL_ARMS.map((a) => {
        const own = k.owned.includes(a.id), on = k.current === a.id, cost = d.armCost(a.id);
        return el('article', on ? 'on' : '', this.picture(`arm:${a.id}`, () => this.on.armPortrait(a.id)), el('header', '', el('b', '', a.name), el('em', '', a.maker)), el('p', '', a.note),
          el('p', 'desk-tip', `${a.damage}${a.pellets > 1 ? ` × ${a.pellets}` : ''} damage, ${a.rate} a second, ${a.mag} in the magazine, good to ${a.range} m${a.versus.shield >= 1.5 ? '. Hard on shields' : a.versus.body > 1.1 ? '. Hard on people' : a.way && WAYS[a.way] ? `. ${WAYS[a.way]}` : ''}`),
          el('footer', '', own ? '' : el('span', 'num', cr(cost)), on ? el('em', '', 'In your holster') : own ? this.act('Carry this one', () => { k.current = a.id; this.tell(`${a.name} it is`); }, null, 'primary') : this.act('Buy', () => { if (d.buyArm(a.id)) this.tell(`The ${a.name} is yours`, 'Q draws it, away from polite company'); }, !d.yard ? 'Not here' : cost > d.p.credits ? 'Not enough credits' : null, 'primary')));
      })),
    ];
  }
  private fit(what: 'hold' | 'locker', name: string, now: string, next: string | null) {
    const d = this.d, cost = d.fitCost(what);
    return el('li', '', el('div', 'grow', el('b', '', name), el('span', '', now)), cost !== null && el('span', 'num', cr(cost)), next && cost !== null ? this.act(next, () => d.fit(what), !d.port ? 'Fittings are done at a port' : cost > d.p.credits ? 'Not enough credits' : null, 'primary') : el('span', 'num', 'As big as it gets'));
  }

  // ---- Groups

  private groups() {
    const d = this.d, mine = d.p.group;
    return [
      el('p', 'desk-tip', 'Join one group at a time. Members get extra contracts at the group’s ports, and a benefit that grows with every contract you finish.'),
      el('ul', 'desk-list', ...GROUPS.map((g) => {
        const m = mine?.id === g.id, why = d.canJoin(g.id);
        return el('li', m ? 'on' : '', this.dot(g.faction), el('div', 'grow', el('b', '', g.name), m && el('em', '', `${RANKS[rankOf(mine.done)]}, ${mine.done} contracts`), el('span', '', g.blurb), el('span', 'perk', g.perk)),
          m ? this.act('Leave', () => d.quit()) : why ? el('span', 'num', why) : this.act(mine ? 'Switch to this group' : 'Join', () => d.join(g.id), null, 'primary'));
      })),
    ];
  }
}
