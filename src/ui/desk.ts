import { DEATHSTAR } from '../universe/deathstar';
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
import { el } from './dom';
import { POWER, type ToolId } from '../game/strange/powers';
import { record, type WildPlace } from '../game/wilds/word';
import type { Odd } from '../game/strange/word';
import type { Stall } from '../game/stall';
import { fanPage } from './fanpage';
import type { Empire } from '../game/empire';
import { warPage, type WarHooks } from './warpage';
import { beastPage } from './beastpage';
import { packPage, sellPack, type Bits } from './packpage';
import { AtlasPage, type AtlasHooks } from './atlas';
import type { Progress, SiteWord } from '../universe/finder';
import type { SpotKind } from '../universe/finder';

export type Tab = 'journal' | 'places' | 'colony' | 'market' | 'work' | 'hunt' | 'yard' | 'arms' | 'ship' | 'groups' | 'pack' | 'beasts' | 'war' | 'fans' | /** A page of somebody else's: `more`. */ `+${string}`;
/** Somewhere the ship can go in this system. */
/** Ways of getting to a place that has been picked from a list. */
/** `alone` is appearing there without the command ship the player is at the helm of. */
export type Way = 'appear' | 'warp' | 'alone';
export interface Place { key: string; name: string; kind: string; /** For a town: what it is known for. */ about?: string; far: number; faction: number; port: Port | null; here: boolean; target: boolean; /** A battle, a bounty, or something worse. */ trouble: boolean; /** One of the nine. */ strange: boolean; /** Something in wild space. */ wild?: boolean; /** One of the three death stars over Venar Prime, and whose it is: 0 the Paramount’s, 1 out of action, 2 broken, 3 the player’s. */ moon?: { what: string; todo: string; commander: string; css: string; state: number }; /** The player's command ship. */ own: boolean; /** The world it is, or is on, or goes round. */ on: number; /** Something out in the open to be found, and how far the player has got with it. */ site: { kind: SpotKind; tier: 1 | 2 | 3; progress: Progress; word?: SiteWord } | null }
export interface Story {
  pages: { title: string; text: string; now: boolean }[];
  /** `go` is false when there is nowhere in particular to be. */
  step: { text: string; go: boolean } | null;
  crew: { id: string; name: string; trade: string; does: string; party: boolean; aboard: boolean; full: boolean }[];
  bunks: number;
}
/** The quarter outside, when the player is near one. */
export interface Quarter { name: string; venues: { trade: string; name: string; label: string; /** For places outside the quarter: what to draw them as, and where they are. */ icon?: string; where?: string; /** What anybody should know about it. */ about?: string }[]; /** Why nobody can walk in from here just now. */ off: string | null }
export interface DeskHooks {
  /** Pages that some part of the game adds for a player who has business with it, asked for each time the desk is opened: see game/pages.ts. */
  more?(): readonly { id: string; name: string; page(): HTMLElement }[];
  places(): Place[];
  /** For the page about the war. */
  front: WarHooks;
  /** For the Paramount's page. */ readonly empire: Empire; /** The stalls in town that sell what this world makes for itself, if the ship is at one. */ local?(): { world: string; open(): void } | null;
  /** For the page of places. */
  atlas: AtlasHooks;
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
  /** The nine lost places and how things stand with each. */
  /** Where the Paramount speaks. */ parade(): Odd;
  strange(): Odd[]; /** Puts one of their powers, or a piece of gear, in the hand. */ hold(id: ToolId): void;
  /** Everything wild here and the nearest of the rest, and whether the charts are still being read. */ wild(): WildPlace[]; charting(): boolean;
  /** Why the ship cannot leave right now, or null. */
  grounded(): string | null;
  /** The command ship the player is steering, or null. */
  helm(): string | null;
}
/** What to expect of the ones that do more than go bang. */
const WAYS: Partial<Record<Fires, string>> = { shell: 'Bursts', grenade: 'Bounces, then bursts', flame: 'Sets fire to things', frost: 'Freezes them solid', rail: 'Hold to charge, let go to fire. Goes through everybody', swarm: 'Finds its own way', disc: 'Comes back to you. Press R to call it back early', well: 'Pulls everything in, then bursts', shove: 'Throws them, and you too if you aim it at a wall', bubble: 'Lifts them up, then drops them' };
const TABS: [Tab, string][] = [['journal', 'Journal'], ['pack', 'Pack'], ['beasts', 'Beasts'], ['places', 'Places'], ['colony', 'Colonies'], ['market', 'Market'], ['work', 'Contracts'], ['hunt', 'Bounties'], ['war', 'War'], ['fans', 'StrictlyFans'], ['yard', 'Shipyard'], ['arms', 'Armourer'], ['ship', 'Cargo'], ['groups', 'Groups']];
const css = (f: number) => FACTIONS[f]?.css ?? '#b9bdb6';
const ly = (n: number) => `${n.toFixed(1)} light years`;

/** What anybody can look up without leaving the ship. The rest is across a counter from somebody. */
const OWN: readonly Tab[] = ['journal', 'pack', 'beasts', 'places', 'colony', 'work', 'hunt', 'war', 'fans', 'ship'];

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
  private atlas!: AtlasPage;
  /** Just opened, rather than shown again. */
  private fresh = false;
  private extra: ReturnType<NonNullable<DeskHooks['more']>> = [];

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
    this.atlas = new AtlasPage(d, on, this.bits, (t) => this.show(t));
    this.root.hidden = true;
    parent.append(this.root);
    addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (this.tab === 'places' && this.atlas.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (e.repeat || (e.target instanceof HTMLInputElement && e.code !== 'Escape')) return;
      if (e.code === 'Escape' || e.code === 'KeyN' || e.code === 'KeyB' || e.code === 'KeyO' || (e.code === 'Tab' && this.tab === 'pack' && document.activeElement === document.body)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        on.close();
      }
    }, true);
  }

  open(tab: Tab, shop: KeeperRole | null = null) {
    this.shop = shop;
    this.tabs.querySelectorAll('[data-more]').forEach((b) => b.remove()); this.extra = shop ? [] : this.on.more?.() ?? [];
    for (const q of this.extra) { const b = el('button', '', q.name); b.dataset.tab = `+${q.id}`; b.dataset.more = ''; b.setAttribute('role', 'tab'); b.onclick = () => this.show(`+${q.id}`); this.tabs.append(b); }
    for (const b of this.tabs.children) {
      const t = (b as HTMLElement).dataset.tab as Tab;
      (b as HTMLElement).hidden = shop ? t !== tab && t !== 'ship' && t !== 'pack' : !OWN.includes(t) && !t.startsWith('+');
    }
    this.isOpen = true;
    this.root.hidden = false;
    this.news.textContent = '';
    this.fresh = true;
    this.show(tab);
    this.fresh = false;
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
    const own = this.extra.find((q) => `+${q.id}` === tab); if (own) { this.body.replaceChildren(own.page()); return; }
    this.body.replaceChildren(...{ journal: () => this.journal(), pack: () => packPage(this.d, this.on.pack, this.bits), beasts: () => beastPage(this.on.beasts, this.bits), places: () => this.atlas.page(!same || this.fresh), colony: () => this.colonies(), market: () => this.market(), work: () => this.work(), war: () => { const F = this.on.front; F.war.onFound = () => { if (this.isOpen && (this.tab === 'war' || this.tab === 'places')) this.show(this.tab); }; F.war.look(); return warPage(F, this.bits); }, fans: () => fanPage({ empire: this.on.empire, live: () => { const o = this.on.parade(); this.on.go(o.key, 'appear', o.ly ? o.star : undefined); }, again: () => this.show('fans') }, this.bits), hunt: () => this.hunt(), yard: () => this.yard(), arms: () => this.arms(), ship: () => this.ship(), groups: () => this.groups() }[tab as Exclude<Tab, `+${string}`>]());
    this.body.scrollTop = same ? at : 0;
  }
  private bits: Bits = { act: (n: string, fn: () => void, why: string | null = null, cls = '') => this.act(n, fn, why, cls), tell: (t: string, s?: string) => this.tell(t, s) };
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
      now.length || past.length ? '' : this.empty('Nothing yet. Visit stations and cities to find work.'),
      ...(favours.length ? [el('h3', '', 'Favours'), el('ul', 'desk-list', ...favours.map((f) => el('li', f.here ? 'on' : '', el('div', 'grow', el('b', '', f.title), el('span', '', `${f.note}. ${f.city}`)), f.here ? el('span', 'num', 'Here') : this.pair((how) => f.go(how)))))] : []),
      ...this.lost(),
      ...this.wild(),
      el('h3', '', `Crew (${s.crew.length} of ${s.bunks} bunks)`),
      s.crew.length ? el('ul', 'desk-list', ...s.crew.map((c) => el('li', c.party ? 'on' : '', el('div', 'grow', el('b', '', c.name), el('em', '', c.trade), el('span', '', c.aboard ? c.does : 'Waiting at port. This ship has no free bunk for them.')),
        c.aboard ? this.act(c.party ? 'Stay with the ship' : 'Come with me', () => this.on.bring(c.id, !c.party), !c.party && c.full ? 'You can take two people at a time' : null) : ''))) : this.empty('You have no crew yet. People looking for a ship stand near the counters at stations and in cities.'),
      past.length ? el('h3', '', 'Earlier') : '',
      past.length ? el('div', 'desk-past', ...past.map(page)) : '',
    ].filter((x) => x !== '') as HTMLElement[];
  }

  /** Lost property: the ones they have been to, and what each still wants. */
  private lost(): HTMLElement[] {
    const all = this.on.strange(), l = all.filter((o) => o.been || o.over); if (!l.length) return [];
    const n = all.filter((o) => o.over).length;
    return [el('h3', '', `Lost property (${n} of ${all.length} put right)`), el('ul', 'desk-list', ...l.sort((a, b) => +a.over - +b.over || a.ly - b.ly).map((o) => {
      const p = POWER[o.def.id], li = el('li', '', el('div', 'grow', el('b', '', o.def.name), o.over ? el('em', '', 'Put right') : '', el('span', '', o.over ? `${p.name}: ${p.does}` : `${o.def.todo} You win ${p.name.toLowerCase()}.`)));
      li.append(o.over ? (o.gift ? this.act('Hold this one', () => { this.on.hold(o.def.id); this.tell(`You are holding ${p.name.toLowerCase()}`, 'Press Enter to use it.'); }) : '') : this.pair((how) => this.on.go(o.key, how, o.ly ? o.star : undefined))); return li;
    }))];
  }
  /** Wild space: what has been found, the best the player has done there, and the gear it gave. */
  private wild(): HTMLElement[] {
    const all = new Map<string, WildPlace>(); for (const p of this.on.wild()) if (!all.has(p.def.id)) all.set(p.def.id, p);
    const l = [...all.values()].filter((p) => p.been || p.over); if (!l.length) return [];
    return [el('h3', '', `Wild space (${l.filter((p) => p.over).length} of ${all.size} done)`), el('ul', 'desk-list', ...l.sort((a, b) => +a.over - +b.over || a.ly - b.ly).map((p) => {
      const g = p.def.gear, best = p.best.map(([k, v]) => { const r = record(k, v); return `${r.name}: ${r.value}`; }).join('. '), li = el('li', '', el('div', 'grow', el('b', '', p.def.name), p.over ? el('em', '', 'Done') : '', el('span', '', p.over ? `${g.name}: ${g.does}` : `${p.def.todo} You win ${g.name.replace(/^The /, 'the ')}.`), best && el('span', '', `${best}.`)));
      if (p.gear) li.append(this.act('Hold this one', () => { this.on.hold(p.def.id); this.tell(`You are holding ${g.name.replace(/^The /, 'the ')}`, 'Press Enter to use it when you are flying.'); }));
      li.append(this.pair((how) => this.on.go(p.key, how, p.ly ? p.star : undefined))); return li;
    }))];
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
            el('p', 'desk-tip', want.length ? `${want.map((w) => w.text).join('. ')}.` : 'Nobody has any complaints.')),
          el('ul', 'desk-list', ...c.log.slice(0, 5).map((l) => el('li', '', el('span', '', l.text))))),
        el('ul', 'desk-list',
          el('li', 'on', el('div', 'grow', el('b', '', cr(Math.floor(c.till))), el('span', '', 'In the till: rent, taxes and whatever the freighter paid')), 
            !near && this.pair((how) => H.visit(c, how)), this.act('Collect', () => H.collect(c), c.till < 1 ? 'There is nothing to collect yet' : null, 'primary')),
          ...Object.entries(c.stock).filter(([, k]) => k > 0).map(([g, k]) => el('li', '', el('div', 'grow', el('b', '', GOOD[g]!.name), el('span', '', `Worth about ${cr(GOOD[g]!.base)} each if you carry it yourself`)), el('span', 'num', `${k} units`), near && this.act('Load the ship', () => H.load(c, g), H.loading() ? null : 'Land the ship here first'))),
          el('li', '', el('div', 'grow', el('b', '', 'Freighters'), el('span', '', c.sell ? 'They come every eight minutes and buy what is in store, for less than the market pays' : 'They are not buying your goods')), this.act(c.sell ? 'Keep it all for me' : 'Sell for me', () => { c.sell = !c.sell; })),
          ...hurt.map((q) => el('li', '', el('div', 'grow', el('b', '', BUILD[q.k].name), el('em', 'hot', 'Damaged')), el('span', 'num', cr(repairCost(q))), this.act('Repair', () => H.mend(c, q), repairCost(q) > this.d.p.credits ? 'Not enough credits' : null)))),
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
        el('td', 'acts', this.act('Buy 1', () => d.buy(g, 1), most < 1 ? 'You have no room or credits, or they have no stock' : null), this.act(most > 1 ? `Buy ${most}` : 'Buy max', () => d.buy(g, most), most < 2 ? 'You have no room or credits, or they have no stock' : null),
          this.act('Sell all', () => d.sell(g, have?.n ?? 0), !have ? 'You have none' : !open ? 'They do not buy this here' : null, have && open ? 'primary' : ''), open && have && el('span', '', `${cr(d.price(port, g, have.n, false))} for all`), open && !have && el('span', '', `sells for ${cr(sell)}`)));
    });
    return [
      el('h3', '', `${KEEPER_LABEL.market.shop} at ${port.name}`),
      ...(() => { const l = this.on.local?.(); return l ? [el('div', 'desk-big', el('b', '', `Goods of ${l.world}`), el('p', '', 'What the towns, villages and harbours of this world make and trade among themselves. The stalls are next door.'), el('footer', '', this.act('Go to the stalls', () => l.open(), null, 'primary')))] : []; })(),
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
      mine ? this.act('Drop', () => { d.drop(j.id); this.tell('Contract dropped', 'Your standing with them has dropped.'); }) : this.act('Accept', () => { d.take(j); this.tell('Contract accepted', here ? 'The Places tab will fly you there' : `${j.to.system} is in your list of nearby systems`); }, why, 'primary'),
      mine && this.ways(j.to.key, here ? undefined : decodeAddress(j.to.star) ?? undefined));
  }
  private work() {
    const d = this.d, board = d.board(), at = this.shop === 'work';
    return [
      el('h3', '', `Your contracts (${d.p.jobs.length} of ${MAX_JOBS})`),
      d.p.jobs.length ? el('ul', 'desk-list', ...d.p.jobs.map((j) => this.job(j, true))) : this.empty('You have no contracts. Deliveries pay as soon as you dock or land at the right place.'),
      el('h3', '', at ? `Board at ${d.port?.name}` : 'New work'),
      at ? (board.length ? el('ul', 'desk-list', ...board.map((j) => this.job(j, false))) : this.empty('The board is empty. New work goes up every quarter of an hour.')) : this.empty('Ask at the freight office of any station or city.'),
    ];
  }

  // ---- Bounties, battles and the machines

  private bounty(b: Bounty, mine: boolean) {
    const d = this.d, here = d.local.some((p) => p.star === b.star), full = d.p.bounties.length >= MAX_BOUNTIES, n = b.classes.length - 1;
    const fleet = `${{ interceptor: 'A fighter', gunship: 'A gunship', capital: 'A warship' }[b.classes[0] as 'interceptor']}${n ? ` and ${n} ${n === 1 ? 'friend' : 'friends'}` : ', alone'}`;
    return el('li', '', this.dot(b.faction),
      el('div', 'grow', el('b', '', b.who), el('em', b.level > 2 ? 'hot' : '', LEVELS[b.level]), el('span', '', b.crime), el('span', '', `${fleet}. ${here ? 'In this system' : `${b.system}${mine ? '' : `, ${ly(b.ly)}`}`}`)),
      el('span', 'num', cr(b.pay)),
      mine ? this.act('Drop', () => d.forget(b.id)) : this.act('Take it', () => { d.hunt(b); this.tell('Bounty taken', here ? 'They are marked on the Places tab' : `Warp to ${b.system} and they will be on your list`); }, full ? `You can hold ${MAX_BOUNTIES} bounties at a time` : null, 'primary'),
      mine && this.ways(`b${b.id}`, here ? undefined : decodeAddress(b.star) ?? undefined));
  }
  private hunt() {
    const d = this.d, board = d.wanted(), fronts = d.fronts(), s = d.p.score, at = this.shop === 'hunt';
    const war = fronts.map(({ front: f, star, ly: far }) => el('li', '', this.dot(f.a), el('div', 'grow', el('b', '', `${sideName(f.a)} against ${f.b === PIRATE_SIDE ? 'pirates' : sideName(f.b)}`), el('em', f.size > 1 ? 'hot' : '', ['', 'Skirmish', 'Fleet action', 'Major battle'][f.size]!),
      el('span', '', `${far ? `${star.name}, ${ly(far)}` : 'In this system'}. Ends in ${clockText(f.until - d.p.clock)}. Shoot at one side and the other pays you.`)), el('span', 'num', `${cr(f.pay)} to win`),
      this.ways('front', far ? star : undefined)));
    const doom = this.on.doom().map((q) => {
      const w = q.where, dot = el('i', 'desk-dot'), state = q.here ? (w.phase === 'firing' ? 'Firing now' : w.phase === 'cooling' ? (w.spoiled ? 'Shot broken off. Leaving' : 'Done here. Leaving') : `Fires in ${clockText(w.fires)}`) : w.phase === 'travelling' || w.phase === 'arriving' ? `On its way. Fires in ${clockText(w.fires)}` : w.phase === 'charging' ? `Charging. Fires in ${clockText(w.fires)}` : w.phase === 'firing' ? 'Firing now' : 'Moving on soon';
      dot.style.background = q.engine.css;
      return el('li', '', dot, el('div', 'grow', el('b', '', q.engine.name), el('em', 'hot', state), el('span', '', q.engine.lore[w.stop % q.engine.lore.length]!), el('span', '', q.here ? 'In this system' : `${w.star.name}, ${ly(q.ly)}`)), el('span', 'num', cr(REWARD)),
        this.ways('quiet', q.here ? undefined : w.star));
    });
    return [
      el('h3', '', `Your bounties (${d.p.bounties.length} of ${MAX_BOUNTIES})`),
      d.p.bounties.length ? el('ul', 'desk-list', ...d.p.bounties.map((b) => this.bounty(b, true))) : this.empty('You have no bounties. They pay as soon as the ship is destroyed.'),
      el('h3', '', at ? `Wanted at ${d.port?.name}` : 'New bounties'),
      at ? (board.length ? el('ul', 'desk-list', ...board.map((b) => this.bounty(b, false))) : this.empty('You have taken them all. New bounties appear every twenty minutes.')) : this.empty('Ask the clerk at the bounty office of any station or city.'),
      el('h3', '', 'Battles nearby'),
      war.length ? el('ul', 'desk-list', ...war) : this.empty('There are no battles nearby right now.'),
      el('h3', '', 'The Quiet Engines'),
      el('p', 'desk-tip', `War machines the size of moons, left over from a war nobody remembers. They go from world to world and burn a hole in each. Break three of the six emitters and the shot fails. Break all six, then the core, and it stops for good. ${cr(PIECE)} an emitter, ${cr(REWARD)} for the machine. Bring a big ship.`),
      doom.length ? el('ul', 'desk-list', ...doom) : this.empty('You have stopped all three.'),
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
    const d = this.d, st = d.stats, fit = d.fitout, shut = d.yard ? null : 'Dock at a port first', poor = (n: number) => shut ?? (n > d.p.credits ? 'Not enough credits' : null);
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
    const moon = el('input');
    moon.value = d.p.flag && !d.p.flag.moon && d.p.flag.name !== big.name ? d.p.flag.name : DEATHSTAR.name;
    moon.maxLength = 18;
    moon.setAttribute('aria-label', 'Name for the death star');
    return [
      el('h3', '', `Modifications: ${d.model.name}`),
      el('p', 'desk-tip', shut ? 'Dock at a station or land in a city to buy parts or change ships.' : 'Parts stay with the ship they are fitted to. Repairs and missiles are free wherever you park. Away from a port the ship refills only half its missiles.'),
      el('ul', 'desk-list', ...FITS.map((f) => {
        const n = fit.fits[f.id], cost = d.upgradeCost(f.id);
        return el('li', '', el('div', 'grow', el('b', '', f.name), el('span', '', `${f.note} ${f.per}.`)), el('span', 'desk-pips', ...f.costs.map((_, i) => el('i', i < n ? 'on' : ''))), cost === null ? el('span', 'num', 'Highest level') : el('span', 'num', cr(cost)), cost !== null && this.act(`Fit level ${n + 1}`, () => { d.upgrade(f.id); this.tell(`${f.name} at level ${n + 1}`); }, poor(cost), 'primary'));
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
        this.fit('locker', 'Hidden locker', d.secret ? `${d.secret} units that no patrol will find` : 'Not fitted. Extra space that no patrol will find.', LOCKERS[d.p.locker + 1] ? `Fit ${LOCKERS[d.p.locker + 1]!.units} units` : null)),
      ...(taken.length ? [el('h3', '', 'Captured ships'), el('p', 'desk-tip', 'Fly them, or sell them here.'), el('div', 'desk-ships', ...taken.map(card))] : []),
      el('h3', '', 'Ships'),
      el('div', 'desk-ships', ...MODELS.filter((m) => m.id !== 'sovereign').map((m) => card(m.id))),
      el('h3', '', 'Very large ships'),
      el('div', 'desk-big', el('div', '', el('b', '', d.p.flag ? d.p.flag.name : `${big.name}, ${big.role.toLowerCase()}`), el('p', '', d.p.flag ? 'Yours. It jumps with you from star to star. Land in its hangar, take the lift to the bridge and sit in the captain’s chair to fly it.' : big.note),
        el('p', 'desk-tip', `${big.length.toLocaleString('en-US')} m. ${big.crew.toLocaleString('en-US')} crew, lance batteries and a fighter wing. You can walk around inside and fly it yourself. You keep the ship you fly now: it is stored in the hangar.`)),
        d.p.flag ? '' : el('footer', '', el('label', '', 'Name', name), el('span', 'num', cr(big.cost)), this.act('Buy it', () => d.buyShip('sovereign', name.value), !d.port ? 'Dock at a port first' : poor(big.cost), 'primary'))),
      el('div', 'desk-big', el('div', '', el('b', '', d.p.flag?.moon ? d.p.flag.name : `${DEATHSTAR.name}, ${DEATHSTAR.role.toLowerCase()}`), el('p', '', d.p.flag?.moon ? 'Yours. Take the helm, pick a target with T or Tab, and press X to fire. A destroyed planet does not come back.' : DEATHSTAR.note),
        el('p', 'desk-tip', `${DEATHSTAR.across} km across, built on to the bottom of a Sovereign, with the same crew, hangar and bridge. It comes with an escort that goes wherever it goes: two warships, four gunships and eight fighters. Lost escorts are replaced.${d.p.flag && !d.p.flag.moon ? ` They take the ${d.p.flag.name} in part exchange, and you keep it.` : ''}`)),
        d.p.flag?.moon ? '' : el('footer', '', el('label', '', 'Name', moon), el('span', 'num', cr(d.moonCost)), this.act('Buy it', () => d.buyMoon(moon.value), !d.port ? 'Dock at a port first' : poor(d.moonCost), 'primary'))),
    ];
  }

  // ---- Ship

  private ship() {
    const d = this.d, goods = Object.entries(d.p.cargo);
    const hot = d.hot(-1);
    return [
      el('h3', '', `Cargo, ${d.used} of ${d.room} units${d.secret ? `, and ${d.secret} more hidden from patrols` : ''}`),
      goods.length || d.p.jobs.length ? el('ul', 'desk-list',
        ...goods.map(([id, c]) => el('li', '', el('div', 'grow', el('b', '', GOOD[id]!.name), GOOD[id]!.kind === 'hot' && el('em', 'hot', 'Illegal in most places'), el('span', '', GOOD[id]!.note)), el('span', 'num', `${c.n} units, paid ${cr(c.paid)}`))),
        ...d.p.jobs.map((j) => el('li', '', el('div', 'grow', el('b', '', `${j.what[0]!.toUpperCase()}${j.what.slice(1)}`), j.hot && el('em', 'hot', 'Illegal cargo'), el('span', '', `For ${j.to.name}, ${j.to.system}`)), el('span', 'num', `${j.units} units`)))) : this.empty('The hold is empty.'),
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
      el('p', 'desk-tip', 'For fighting on foot and boarding ships. Ammunition is free. Press Q to draw or holster. Shooting in town brings the constables.'),
      el('div', 'desk-ships', ...SMALL_ARMS.map((a) => {
        const own = k.owned.includes(a.id), on = k.current === a.id, cost = d.armCost(a.id);
        return el('article', on ? 'on' : '', this.picture(`arm:${a.id}`, () => this.on.armPortrait(a.id)), el('header', '', el('b', '', a.name), el('em', '', a.maker)), el('p', '', a.note),
          el('p', 'desk-tip', `${a.damage}${a.pellets > 1 ? ` × ${a.pellets}` : ''} damage, ${a.rate} a second, ${a.mag} in the magazine, good to ${a.range} m${a.versus.shield >= 1.5 ? '. Hard on shields' : a.versus.body > 1.1 ? '. Hard on people' : a.way && WAYS[a.way] ? `. ${WAYS[a.way]}` : ''}`),
          el('footer', '', own ? '' : el('span', 'num', cr(cost)), on ? el('em', '', 'In your holster') : own ? this.act('Carry this one', () => { k.current = a.id; this.tell(`Carrying the ${a.name}`); }, null, 'primary') : this.act('Buy', () => { if (d.buyArm(a.id)) this.tell(`${a.name} bought`, 'Press Q to draw it.'); }, !d.yard ? 'Dock at a port first' : cost > d.p.credits ? 'Not enough credits' : null, 'primary')));
      })),
    ];
  }
  private fit(what: 'hold' | 'locker', name: string, now: string, next: string | null) {
    const d = this.d, cost = d.fitCost(what);
    return el('li', '', el('div', 'grow', el('b', '', name), el('span', '', now)), cost !== null && el('span', 'num', cr(cost)), next && cost !== null ? this.act(next, () => d.fit(what), !d.port ? 'Dock at a port first' : cost > d.p.credits ? 'Not enough credits' : null, 'primary') : el('span', 'num', 'Largest size'));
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
