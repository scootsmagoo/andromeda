import './desk.css';
import type { Dealings } from '../game/dealings';
import { MAX_JOBS, cr } from '../game/dealings';
import { FACTIONS } from '../universe/civ';
import { GOOD, GOODS, GROUPS, HOLDS, LOCKERS, RANKS, deals, midPrice, rankOf, standingName, type Job, type Neighbour, type Port } from '../universe/trade';
import { el, fmtDist } from './dom';

export type Tab = 'places' | 'market' | 'work' | 'ship' | 'groups';
/** Somewhere the ship can go in this system. */
export interface Place { key: string; name: string; kind: string; far: number; faction: number; port: Port | null; here: boolean; target: boolean }
export interface DeskHooks {
  places(): Place[];
  /** Fly there without further help. */
  go(key: string): void;
  mark(key: string): void;
  warp(n: Neighbour | string): void;
  close(): void;
  blip(ok: boolean): void;
  /** Why the ship cannot leave right now, or null. */
  grounded(): string | null;
}
const TABS: [Tab, string][] = [['places', 'Places'], ['market', 'Market'], ['work', 'Contracts'], ['ship', 'Ship and cargo'], ['groups', 'Groups']];
const css = (f: number) => FACTIONS[f]?.css ?? '#b9bdb6';
const folk = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} billion people` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} million people` : `${n.toLocaleString('en-US')} people`);
const ly = (n: number) => `${n.toFixed(1)} light years`;

/** The one screen for getting around and getting paid. The game waits while it is open. */
export class Desk {
  readonly root = el('div', 'desk');
  isOpen = false;
  private tab: Tab = 'places';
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
      if (!this.isOpen || e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyN' || e.code === 'KeyB') {
        e.preventDefault();
        e.stopImmediatePropagation();
        on.close();
      }
    }, true);
  }

  open(tab: Tab) {
    this.isOpen = true;
    this.root.hidden = false;
    this.news.textContent = '';
    this.show(tab);
  }
  close() {
    this.isOpen = false;
    this.root.hidden = true;
  }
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
    this.body.replaceChildren(...{ places: () => this.places(), market: () => this.market(), work: () => this.work(), ship: () => this.ship(), groups: () => this.groups() }[tab]());
    this.body.scrollTop = same ? at : 0;
  }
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

  // ---- Places

  private places() {
    const all = this.on.places().sort((a, b) => a.far - b.far), lived = all.filter((p) => p.port), wild = all.filter((p) => !p.port), stuck = this.on.grounded();
    const row = (p: Place) => {
      const due = this.d.p.jobs.filter((j) => j.to.id === p.port?.id).length;
      return el('li', p.target ? 'on' : '', this.dot(p.faction),
        el('div', 'grow', el('b', '', p.name), due > 0 && el('em', '', due === 1 ? 'Delivery due here' : `${due} deliveries due here`), el('span', '', `${p.kind}${p.port ? `, ${folk(p.port.souls)}` : ''}`)),
        el('span', 'num', p.here ? 'You are here' : fmtDist(p.far)),
        !p.here && this.act('Mark', () => { this.on.mark(p.key); this.tell(`${p.name} is marked`); }),
        !p.here && this.act('Take me there', () => this.on.go(p.key), stuck, 'primary'));
    };
    const near = this.d.neighbours;
    return [
      el('h3', '', 'Where people live in this system'),
      lived.length ? el('ul', 'desk-list', ...lived.map(row)) : this.empty('Nobody lives here. The nearest settled systems are below.'),
      el('h3', '', 'Settled systems nearby'),
      near.length ? el('ul', 'desk-list', ...near.map((n) => {
        const due = this.d.p.jobs.filter((j) => n.ports.some((q) => q.id === j.to.id)).length, st = n.ports.filter((q) => q.kind !== 'world').length;
        return el('li', '', this.dot(n.faction.id), el('div', 'grow', el('b', '', n.star.name), n.capital && el('em', '', 'Capital'), due > 0 && el('em', '', 'Delivery due here'),
          el('span', '', `${n.faction.short} space. ${st} ${st === 1 ? 'station' : 'stations'}${n.cities ? `, ${n.cities} ${n.cities === 1 ? 'city' : 'cities'}` : ''}${n.ports.some((q) => q.kind === 'world') ? ', a city world' : ''}`)),
        el('span', 'num', ly(n.ly)), this.act('Warp', () => this.on.warp(n), stuck));
      })) : this.empty('Nobody within 42 light years. Open the galaxy map and look for coloured territory.'),
      wild.length ? el('h3', '', 'Other worlds here') : '',
      wild.length ? el('ul', 'desk-list', ...wild.map(row)) : '',
    ].filter((x) => x !== '') as HTMLElement[];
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
      el('h3', '', `Market at ${port.name}`),
      el('p', 'desk-tip', 'Buy what is cheap here and carry it to where the next column says it sells. Selling a lot at once pushes the price down for a while.'),
      el('table', 'desk-table', el('thead', '', el('tr', '', ...['Goods', 'Price', 'In stock', 'You have', 'Sells best at', ''].map((t) => el('th', '', t)))), el('tbody', '', ...rows)),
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
      mine && (here ? this.act('Take me there', () => this.on.go(j.to.key), this.on.grounded(), 'primary') : this.act(`Warp to ${j.to.system}`, () => this.on.warp(j.to.star), this.on.grounded(), 'primary')));
  }
  private work() {
    const d = this.d, board = d.board();
    return [
      el('h3', '', `Your contracts (${d.p.jobs.length} of ${MAX_JOBS})`),
      d.p.jobs.length ? el('ul', 'desk-list', ...d.p.jobs.map((j) => this.job(j, true))) : this.empty('Nothing on. Deliveries pay the moment you dock or land at the right place.'),
      el('h3', '', d.port ? `Board at ${d.port.name}` : 'Contract boards'),
      d.port ? (board.length ? el('ul', 'desk-list', ...board.map((j) => this.job(j, false))) : this.empty('The board is empty. New work goes up every quarter of an hour.')) : this.empty('Dock at a station or land in a city to see who is hiring.'),
    ];
  }

  // ---- Ship

  private ship() {
    const d = this.d, goods = Object.entries(d.p.cargo);
    const fit = (what: 'hold' | 'locker', name: string, now: string, next: string | null) => {
      const cost = d.fitCost(what);
      return el('li', '', el('div', 'grow', el('b', '', name), el('span', '', now)), cost !== null && el('span', 'num', cr(cost)), next && cost !== null ? this.act(next, () => d.fit(what), !d.port ? 'Fittings are done at a port' : cost > d.p.credits ? 'Not enough credits' : null, 'primary') : el('span', 'num', 'As big as it gets'));
    };
    const hot = d.hot(-1);
    return [
      el('h3', '', 'Fittings'),
      el('ul', 'desk-list',
        fit('hold', 'Cargo hold', `${d.room} units`, HOLDS[d.p.hold + 1] ? `Refit to ${HOLDS[d.p.hold + 1]!.units} units` : null),
        fit('locker', 'Hidden locker', d.secret ? `${d.secret} units that no patrol will find` : 'Not fitted. Extra space that no patrol will find, for things you would rather not discuss.', LOCKERS[d.p.locker + 1] ? `Fit ${LOCKERS[d.p.locker + 1]!.units} units` : null)),
      el('h3', '', `Cargo, ${d.used} units`),
      goods.length || d.p.jobs.length ? el('ul', 'desk-list',
        ...goods.map(([id, c]) => el('li', '', el('div', 'grow', el('b', '', GOOD[id]!.name), GOOD[id]!.kind === 'hot' && el('em', 'hot', 'Illegal in most places'), el('span', '', GOOD[id]!.note)), el('span', 'num', `${c.n} units, paid ${cr(c.paid)}`))),
        ...d.p.jobs.map((j) => el('li', '', el('div', 'grow', el('b', '', `${j.what[0]!.toUpperCase()}${j.what.slice(1)}`), j.hot && el('em', 'hot', 'Do not get searched'), el('span', '', `For ${j.to.name}, ${j.to.system}`)), el('span', 'num', `${j.units} units`)))) : this.empty('Empty, and slightly echoing.'),
      hot > 0 ? this.act('Throw illegal cargo overboard', () => d.jettison()) : '',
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
