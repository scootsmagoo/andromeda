import './atlas.css';
import { cr, type Dealings } from '../game/dealings';
import { PIECE, REWARD, clockText } from '../game/doom';
import { DANGER, GROUP, SITE_GROUPS, SPOT_KINDS, WORD, danger, kindsIn, riches, type Progress, type SiteGroup, type SpotKind } from '../universe/finder';
import { FACTIONS } from '../universe/civ';
import { tierName } from '../universe/colony';
import { decodeAddress } from '../universe/galaxy';
import { LEVELS, PIRATE_SIDE, sideName } from '../universe/trouble';
import type { StarRef } from '../universe/types';
import type { DeskHooks, Place, Tab, Way } from './desk';
import { el, fmtDist } from './dom';
import { pictogram, type BlipKind } from './glyphs';
import type { Bits } from './packpage';

/** What the page of places asks the game for, besides what every page of the desk gets. */
export interface AtlasHooks {
  worlds(): WorldRow[];
  /** Worlds that have not been read yet. The game gets on with it while the page is open, and calls `news` as each is done. */
  left(): number; news(f: () => void): void;
  /** Looks for the nearest of a kind, on one world or anywhere in the system, that is not finished with and not one of `skip`. */
  find(kind: SpotKind, on: number | null, skip: readonly string[], then: (f: { key: string } | null) => void): void;
  /** Places kept for later, from any system. */
  pins(): PinRow[]; pin(key: string): void;
}
export interface PinRow { star: string; system: string; key: string; name: string; what: string; world: string; /** In this system. */ here: boolean }
export interface WorldRow { id: number; name: string; kind: string; parent: number; far: number; /** Has ground, with things on it. */ open: boolean; wet: boolean; /** The one the player is at. */ here: boolean }

type Group = 'all' | 'cities' | 'stations' | SiteGroup | 'trouble' | 'mine' | 'worlds' | 'systems';
const GROUPS: readonly (readonly [Group, string, BlipKind, string] | string)[] = [
  ['all', 'Everything here', 'all', 'Everything in this system, nearest world first'],
  ['cities', 'Cities', 'city', 'Shops, work, people and somewhere to land'],
  ['stations', 'Space stations', 'station', 'Dock, trade, and find work'],
  'Things to find',
  ...SITE_GROUPS.map((g) => [g, GROUP[g].name, ({ dungeons: 'cave', fights: 'camp', salvage: 'wreck', sights: 'geyser', country: 'hamlet', wonders: 'crystals', sea: 'reef' } as const)[g], GROUP[g].note] as const),
  'Out in space',
  ['trouble', 'Battles and bounties', 'battle', 'Fights you can join, and ships with a price on them'],
  ['worlds', 'Worlds and moons', 'world', 'Every planet and moon in this system'],
  ['systems', 'Other systems', 'system', 'Settled stars nearby. Open the galaxy map with M for the rest'],
  'For you',
  ['mine', 'Yours', 'mine', 'Your ships and colonies, deliveries, favours, the story, and places you kept'],
];
const css = (f: number) => FACTIONS[f]?.css ?? '#d9d5cc';
const folk = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} billion people` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} million people` : `${n.toLocaleString('en-US')} people`);
const ly = (n: number) => `${n < 1000 ? n.toFixed(1) : Math.round(n).toLocaleString('en-US')} light years`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const cap = (s: string) => s && s[0]!.toUpperCase() + s.slice(1);

/** One line of the list, and everything the panel beside it says. */
interface Row {
  /** Unique on the page. */
  id: string; groups: Group[]; icon: BlipKind; css: string; name: string; sub: string;
  /** Which heading it goes under: a world, or a word. */
  under: number | 'space' | 'beside' | 'town' | 'away'; far: number; dist: string;
  here?: boolean; target?: boolean; tag?: string; hot?: boolean; state?: Progress;
  /** For the panel. */
  kind: string; where: string; what: string; facts: [string, string, string?][]; note?: string;
  key?: string; star?: StarRef; go?(how: Way): void; mark?(): void; link?: [Tab, string]; more?: [string, () => void, string | null][]; pin?: boolean; world?: number;
}

/** The page of places: what there is on the left, where it is in the middle, and what one can do there on the right. */
export class AtlasPage {
  readonly root = el('div', 'atlas');
  private left = el('nav', 'atlas-kinds'); private list = el('div', 'atlas-list'); private info = el('section', 'atlas-info'); private head = el('header', 'atlas-head'); private find = el('div', 'atlas-find');
  private search = el('input'); private order = el('button', 'atlas-order');
  private group: Group = 'all'; private near = false; private sel = ''; private on: number | null = null;
  private rows: Row[] = []; private shown: Row[] = [];
  private hunt: { kind: SpotKind; skip: string[]; busy: boolean } | null = null;
  private miss = '';
  private first = false;
  constructor(private d: Dealings, private hooks: DeskHooks, private bits: Bits, private show: (t: Tab) => void) {
    this.search.type = 'search'; this.search.placeholder = 'Search'; this.search.setAttribute('aria-label', 'Search everything'); this.search.spellcheck = false;
    this.search.oninput = () => { this.sel = ''; this.draw(); };
    this.order.onclick = () => { this.near = !this.near; this.draw(); };
    this.list.setAttribute('role', 'listbox'); this.list.setAttribute('aria-label', 'Places');
    this.info.setAttribute('aria-live', 'polite');
    this.root.append(this.left, el('div', 'atlas-mid', this.head, this.find, this.list), this.info);
    hooks.atlas.news(() => { if (this.root.isConnected) this.draw(); });
  }
  private get q() { return this.search.value.trim().toLowerCase(); }

  /** Called whenever the desk shows the page, and after anything on it has been pressed. */
  page(fresh: boolean): HTMLElement[] {
    if (fresh) { this.first = true; this.search.value = ''; this.sel = ''; this.miss = ''; this.hunt = null; }
    this.draw();
    return [this.root];
  }
  /** Keys, while the page is up. True if it was one of ours. */
  key(e: KeyboardEvent): boolean {
    const typing = e.target instanceof HTMLInputElement, menu = e.target instanceof HTMLSelectElement;
    if (menu || e.ctrlKey || e.metaKey || e.altKey) return false;
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      const i = this.shown.findIndex((r) => r.id === this.sel), n = this.shown.length;
      if (n) this.pick(this.shown[(i + (e.code === 'ArrowDown' ? 1 : -1) + n) % n]!.id);
      return true;
    }
    if (typing && e.code === 'Escape' && this.q) { this.search.value = ''; this.draw(); return true; }
    if (typing && e.code !== 'Enter') return false;
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      const G = GROUPS.filter((g) => typeof g !== 'string'), i = G.findIndex((g) => g[0] === this.group);
      this.turn(G[(i + (e.code === 'ArrowRight' ? 1 : -1) + G.length) % G.length]![0]);
      return true;
    }
    if (e.code === 'Slash' && !typing) { this.search.focus(); return true; }
    if (e.code === 'Enter' && (typing || !(e.target instanceof HTMLButtonElement) || this.list.contains(e.target))) { this.info.querySelector<HTMLButtonElement>('button.primary:not(:disabled)')?.click(); return true; }
    return false;
  }
  private turn(g: Group) { this.group = g; this.sel = ''; this.miss = ''; this.hunt = null; this.search.value = ''; this.list.scrollTop = 0; this.draw(); }
  private pick(id: string) {
    this.sel = id;
    for (const e of this.list.querySelectorAll('[data-id]')) { const on = (e as HTMLElement).dataset.id === id; e.setAttribute('aria-selected', String(on)); if (on) e.scrollIntoView({ block: 'nearest' }); }
    this.detail();
  }

  // ---- What there is

  private gather(): Row[] {
    const H = this.hooks, d = this.d, worlds = new Map(H.atlas.worlds().map((w) => [w.id, w])), all = H.places(), out: Row[] = [], pins = H.atlas.pins();
    const where = (p: Place) => { const w = worlds.get(p.on)!, up = worlds.get(w.parent); return up ? `${w.name}, moon of ${up.name}` : w.name; };
    const due = (id: string | undefined) => (id ? d.p.jobs.filter((j) => j.to.id === id) : []);
    for (const p of all) {
      const base = { id: p.key, key: p.key, name: p.name, far: p.far, dist: p.here ? 'You are here' : fmtDist(p.far), here: p.here, target: p.target, facts: [] as Row['facts'], pin: true, mark: () => { H.mark(p.key); this.bits.tell(`${p.name} is marked`); }, go: (how: Way) => H.go(p.key, how) }, jobs = due(p.port?.id), late = jobs.length ? (jobs.length === 1 ? 'Delivery due' : `${jobs.length} deliveries due`) : undefined;
      const own = p.port ? FACTIONS[p.port.faction] : null, kept = pins.some((q) => q.here && q.key === p.key), mine: Group[] = kept || p.target || jobs.length ? ['mine'] : [];
      if (late) base.facts.push(['Due here', jobs.map((j) => `${cap(j.what)}, ${cr(d.pay(j))}`).join('. '), 'gold']);
      if (p.site) {
        const W = WORD[p.site.kind], k = danger(p.site), over = p.site.progress === 'over';
        out.push({ ...base, groups: [W.group, ...mine], icon: p.site.kind, css: GROUP[W.group].css, sub: [p.name === W.one ? '' : W.one, over ? '' : DANGER[k]].filter(Boolean).join('. '), under: p.on, state: p.site.progress, tag: over ? 'Done' : p.site.progress === 'been' ? 'Visited' : undefined, kind: W.one, where: where(p), what: W.what, world: p.on,
          facts: [['To do', W.todo], ['Danger', DANGER[k], ['good', '', 'gold', 'bad'][k]], ['Reward', `${W.gain}. ${riches(p.site.tier)}.`], ['So far', over ? `${W.then}.` : p.site.progress === 'been' ? 'You have been here. There is more to do.' : 'You have not been here.'], ...base.facts] });
      } else if (p.own) out.push({ ...base, groups: ['mine'], icon: 'ship', css: '#f3eee6', sub: p.kind, under: 'space', tag: 'Yours', kind: p.kind, where: 'In space', what: p.kind === 'Your death star' ? 'Your death star. Fire its gun from the bridge.' : 'Your command ship. Fly it from the bridge.', dist: d.aboard ? 'You are aboard' : fmtDist(p.far), here: d.aboard, more: d.aboard ? [] : [['Call it here', () => H.callFlag(), H.grounded()]] });
      else if (p.trouble) {
        const war = p.key === 'front' ? d.fronts().find((f) => !f.ly)?.front : null, b = d.p.bounties.find((q) => `b${q.id}` === p.key), q = p.key === 'quiet' ? H.doom().find((s) => s.here) : null;
        out.push({ ...base, pin: false, groups: ['trouble', ...(b || p.target ? ['mine' as const] : [])], icon: b ? 'hunt' : p.key === 'mayday' ? 'pod' : 'battle', css: '#ff9a84', sub: p.kind, under: 'space', hot: true, kind: b ? 'Bounty' : war ? 'Battle' : q ? 'Quiet Engine' : p.kind, where: 'In space',
          what: war ? 'Two fleets are shooting at each other. Shoot at one side and the other pays you.' : b ? `${b.crime.replace(/\.$/, '')}. Beat the ship and the money is yours.` : q ? 'A war machine the size of a moon. It burns a hole in one world, then goes to the next. Break three of its six emitters and the shot fails.' : p.key === 'mayday' ? 'A ship is calling for help.' : 'Something is happening here. Fly there to find out what.',
          facts: war ? [['Danger', ['', 'Dangerous', 'Very dangerous', 'Very dangerous'][war.size]!, 'bad'], ['Reward', `${cr(war.pay)} if your side wins, and more for every ship`], ['Over in', clockText(war.until - d.p.clock)]] : b ? [['Danger', LEVELS[b.level], b.level > 2 ? 'bad' : ''], ['Reward', cr(b.pay)], ['Company', b.classes.length > 1 ? `${plural(b.classes.length - 1, 'friend')} along` : 'Alone']] : q ? [['Danger', 'Bring a big ship', 'bad'], ['Reward', `${cr(PIECE)} an emitter, ${cr(REWARD)} for all of it`], ['Fires in', q.where.phase === 'charging' ? clockText(q.where.fires) : 'It has fired, or is about to']] : [['Reward', 'Credits, and better standing']],
          link: b || war || q ? ['hunt', 'All bounties and battles'] : undefined });
      } else if (p.key[0] === 'p' && worlds.has(p.on)) {
        const w = worlds.get(p.on)!, there = all.filter((o) => o.on === p.on && o.key !== p.key), n = there.filter((o) => o.site).length, c = there.filter((o) => o.key[0] === 'c').length, up = worlds.get(w.parent);
        out.push({ ...base, dist: p.here || w.here ? 'You are here' : base.dist, groups: ['worlds', ...(p.port ? ['cities' as const] : []), ...mine], icon: up ? 'moon' : 'world', css: p.port ? css(p.port.faction) : '#cfd8ea', sub: `${p.kind}${up ? `, moon of ${up.name}` : ''}`, under: p.on, tag: late, kind: p.kind, where: up ? `Moon of ${up.name}` : 'Orbits the star', world: p.on,
          what: p.port ? 'One city from pole to pole. Land anywhere.' : w.open ? 'Solid ground. You can land and walk about.' : 'It has no solid ground, so you cannot land.',
          facts: [...(p.port ? [['People', `${folk(p.port.souls)}, ${own!.name.replace(/^The /, 'the ')}`] as [string, string]] : c ? [['Cities', String(c)] as [string, string]] : w.open ? [['People', 'Nobody lives here'] as [string, string]] : []), ...(w.open ? [['Known for', n ? `${plural(n, 'place')} worth a visit` : 'Still loading'] as [string, string]] : []), ...base.facts] });
      } else {
        const city = p.key[0] === 'c', yours = p.key[0] === 'y', st = !city && !yours && !!p.port;
        if (yours) continue;
        out.push({ ...base, groups: [city ? 'cities' : st ? 'stations' : 'mine', ...mine], icon: city ? 'city' : st ? 'station' : 'story', css: own ? css(p.port!.faction) : '#ffd07a', sub: `${p.kind.split(', ')[0]!}${p.port ? `, ${folk(p.port.souls)}` : ''}`, under: city ? p.on : 'space', tag: late, kind: p.kind.split(', ')[0]!, where: city ? where(p) : st ? `In space, by ${worlds.get(p.on)?.name ?? 'the star'}` : 'In space',
          what: city ? `${p.about ? `${p.about} ` : ''}Land at the port and walk in. Shops and people with jobs are close by.` : st ? 'Dock here to trade, repair and find work.' : 'Part of the story.',
          facts: p.port ? [['People', folk(p.port.souls)], ['Belongs to', own!.name], ['Find here', city ? 'Market, freight, bounties, shipyard, armourer, and a quarter full of shops' : 'Market, freight, bounties, shipyard, armourer'], ...base.facts] : [] });
      }
    }
    const Q = H.quarter();
    if (Q) for (const [i, v] of Q.venues.entries()) out.push({ id: `q:${v.trade}`, groups: ['cities'], icon: (v.icon ?? v.trade) as BlipKind, css: '#e8c79a', name: v.name, sub: v.label, under: v.where ? 'town' : 'beside', far: v.where ? i * 1e-9 : 0, dist: '', kind: v.label, where: v.where ?? Q.name, what: v.where ? v.about ?? 'In this town.' : 'Close to where you are standing.', facts: [], go: () => H.call(v.trade, 'appear'), mark: () => { H.call(v.trade, 'mark'); this.bits.tell(`${v.name} is marked`); }, note: Q.off ?? undefined });
    const star = (address: string) => decodeAddress(address) ?? undefined, away = d.neighbours, lyTo = (s: string) => away.find((n) => n.ports[0]?.star === s)?.ly, off = (s: string) => { const n = lyTo(s); return n === undefined ? 'Far away' : ly(n); };
    // Yours, here and elsewhere.
    for (const c of H.homes.list()) { const here = H.homes.local(c), p = all.find((q) => q.key === `y${c.planet}` && here); out.push({ id: `home${c.id}`, groups: ['mine'], icon: 'quarter', css: '#ffd9a0', name: c.name, sub: `Your ${tierName(c.folk.length).toLowerCase()} on ${c.world}`, under: here ? c.planet : 'away', far: p?.far ?? 1e18, dist: here ? (c === H.homes.here() ? 'You are here' : p ? fmtDist(p.far) : '') : off(c.star), here: c === H.homes.here(), tag: c.till >= 1 ? `${cr(Math.floor(c.till))} in the till` : 'Yours', kind: tierName(c.folk.length), where: here ? c.world : `${c.world}, ${c.system}`, what: c.log[0]?.text ?? 'Your colony.', facts: [['People', String(c.folk.length)], ['In the till', cr(Math.floor(c.till))]], go: (how) => H.homes.visit(c, how), ...(p ? { mark: () => { H.mark(p.key); this.bits.tell(`${c.name} is marked`); } } : {}), link: ['colony', 'Open your colonies'] }); }
    for (const j of d.p.jobs) if (!all.some((p) => p.port?.id === j.to.id)) out.push({ id: `j${j.id}`, groups: ['mine'], icon: 'job', css: '#ffd07a', name: cap(j.what), sub: `To ${j.to.name}, ${j.to.system}`, under: 'away', far: (lyTo(j.to.star) ?? 99) * 1e16, dist: off(j.to.star), tag: 'Delivery', kind: 'Delivery', where: `${j.to.name}, ${j.to.system}`, what: 'It pays the moment you dock or land there.', facts: [['Pays', cr(d.pay(j)), 'gold'], ...(j.limit ? [['Time left', j.due > d.p.clock ? clockText(j.due - d.p.clock) : 'Late'] as [string, string]] : [])], go: (how) => H.go(j.to.key, how, star(j.to.star)), link: ['work', 'All contracts'] });
    for (const b of d.p.bounties) if (!all.some((p) => p.key === `b${b.id}`)) out.push({ id: `b${b.id}`, groups: ['trouble', 'mine'], icon: 'hunt', css: '#ff9a84', name: b.who, sub: `Wanted in ${b.system}, ${cr(b.pay)}`, under: 'away', far: b.ly * 1e16, dist: ly(b.ly), tag: 'Bounty', hot: true, kind: 'Bounty', where: b.system, what: `${b.crime.replace(/\.$/, '')}. Beat the ship and the money is yours.`, facts: [['Danger', LEVELS[b.level], b.level > 2 ? 'bad' : ''], ['Reward', cr(b.pay)]], go: (how) => H.go(`b${b.id}`, how, star(b.star)), link: ['hunt', 'All bounties and battles'] });
    H.favours().forEach((f, i) => out.push({ id: `fav${i}`, groups: ['mine'], icon: 'favour', css: '#ffd07a', name: f.title, sub: f.city, under: f.here ? 'beside' : 'away', far: 0, dist: f.here ? 'Here' : '', here: f.here, tag: 'Favour', kind: 'Favour', where: f.city, what: f.note, facts: [], go: f.here ? undefined : (how) => f.go(how), link: ['journal', 'Open the journal'] }));
    const s = H.story();
    if (s.step) out.push({ id: 'story', groups: ['mine'], icon: 'story', css: '#ffd07a', name: s.pages.find((p) => p.now)?.title ?? 'The story', sub: s.step.text, under: 'beside', far: 0, dist: '', tag: 'Story', kind: 'The story', where: 'The next step', what: s.step.text, facts: [], go: s.step.go ? (how) => H.pursue(how) : undefined, link: ['journal', 'Open the journal'] });
    for (const p of pins) if (!p.here) out.push({ id: `pin${p.star}${p.key}`, groups: ['mine'], icon: 'mine', css: '#cfd8ea', name: p.name, sub: `${p.what} on ${p.world}`, under: 'away', far: (lyTo(p.star) ?? 99) * 1e16, dist: off(p.star), tag: 'Kept', kind: p.what, where: `${p.world}, ${p.system}`, what: 'You kept this one for later.', facts: [], go: (how) => H.go(p.key, how, star(p.star)) });
    for (const { front: f, star: at, ly: far } of d.fronts()) if (far) out.push({ id: `front${at.seed}`, groups: ['trouble'], icon: 'battle', css: '#ff9a84', name: `${sideName(f.a)} against ${f.b === PIRATE_SIDE ? 'pirates' : sideName(f.b)}`, sub: `${['', 'Skirmish', 'Fleet action', 'Major battle'][f.size]!}, ${at.name}`, under: 'away', far: far * 1e16, dist: ly(far), hot: true, kind: 'Battle', where: at.name, what: 'Two fleets are shooting at each other. Shoot at one side and the other pays you.', facts: [['Reward', `${cr(f.pay)} if your side wins, and more for every ship`], ['Over in', clockText(f.until - d.p.clock)]], go: (how) => H.go('front', how, at), link: ['hunt', 'All bounties and battles'] });
    for (const q of H.doom()) if (!q.here) out.push({ id: `quiet${q.engine.id}`, groups: ['trouble'], icon: 'battle', css: q.engine.css, name: q.engine.name, sub: `Quiet Engine, ${q.where.star.name}`, under: 'away', far: q.ly * 1e16, dist: ly(q.ly), hot: true, kind: 'Quiet Engine', where: q.where.star.name, what: 'A war machine the size of a moon. It burns a hole in one world, then goes to the next.', facts: [['Danger', 'Bring a big ship', 'bad'], ['Reward', `${cr(PIECE)} an emitter, ${cr(REWARD)} for all of it`]], go: (how) => H.go('quiet', how, q.where.star), link: ['hunt', 'All bounties and battles'] });
    for (const n of away) {
      const jobs = d.p.jobs.filter((j) => n.ports.some((q) => q.id === j.to.id)).length, st = n.ports.filter((q) => q.kind !== 'world').length, city = n.ports.some((q) => q.kind === 'world');
      out.push({ id: `sys${n.star.seed}`, groups: ['systems'], icon: 'system', css: n.faction.css, name: n.star.name, sub: [`${n.faction.short} space`, plural(st, 'station'), n.cities ? plural(n.cities, 'city', 'cities') : '', city ? 'a city world' : ''].filter(Boolean).join(', '), under: 'away', far: n.ly * 1e16, dist: ly(n.ly), tag: jobs ? 'Delivery due' : n.capital ? 'Capital' : undefined, kind: n.capital ? 'Capital system' : 'Settled system', where: `${ly(n.ly)} from here`, what: `${cap(n.faction.name.replace(/^The /, 'the '))} run it.`, facts: [['Stations', String(st)], ['Cities', city ? 'A whole world of it' : String(n.cities)], ...(jobs ? [['Due here', plural(jobs, 'delivery', 'deliveries'), 'gold'] as [string, string, string]] : [])], go: (how) => H.go('', how, n.star), note: 'Its caves, ruins and the rest are on this page once you are there.' });
    }
    return out;
  }

  // ---- Drawing

  private in(r: Row, g: Group) { return g === 'all' ? r.under !== 'away' : r.groups.includes(g); }
  private draw() {
    this.rows = this.gather();
    if (!this.q && !this.rows.some((r) => this.in(r, this.group)) && this.first) this.group = 'all';
    this.first = false;
    const q = this.q, H = this.hooks.atlas, worlds = H.worlds(), G = GROUPS.find((g) => typeof g !== 'string' && g[0] === this.group) as readonly [Group, string, BlipKind, string];
    this.left.replaceChildren(...GROUPS.map((g) => {
      if (typeof g === 'string') return el('h4', '', g);
      const b = el('button', '', pictogram(g[2]), el('span', '', g[1]), el('small', '', String(this.rows.filter((r) => this.in(r, g[0])).length)));
      if (g[0] in GROUP) (b.firstElementChild as SVGElement).style.color = GROUP[g[0] as SiteGroup].css;
      b.setAttribute('aria-pressed', String(!q && g[0] === this.group));
      b.dataset.group = g[0]; b.title = g[3];
      b.onclick = () => this.turn(g[0]);
      return b;
    }));
    this.order.textContent = this.near ? 'Sorted by distance' : 'Sorted by world';
    this.order.title = this.near ? 'Sort by world' : 'Sort by distance';
    const typing = document.activeElement === this.search;
    this.head.replaceChildren(el('div', '', el('b', '', q ? 'Found' : G[1]), el('span', '', q ? 'From every list, and other systems' : G[3])), this.search, this.order);
    if (typing) this.search.focus();
    this.finder(worlds);
    this.fill(worlds, q);
    this.detail();
  }
  private fill(worlds: WorldRow[], q: string) {
    const hits = this.rows.filter((r) => (q ? `${r.name} ${r.kind} ${r.sub} ${r.where} ${r.tag ?? ''}`.toLowerCase().includes(q) : this.in(r, this.group))), by = new Map(worlds.map((w) => [w.id, w])), out: HTMLElement[] = [];
    this.shown = [];
    const add = (l: Row[]) => { for (const r of l.sort((a, b) => a.far - b.far || a.name.localeCompare(b.name))) { this.shown.push(r); out.push(this.line(r)); } };
    if (this.near && !q) add(hits);
    else {
      const title = (t: string, s: string, far = '') => out.push(el('h4', '', el('b', '', t), el('span', '', s), el('small', '', far)));
      const town = hits.filter((r) => r.under === 'town'), beside = hits.filter((r) => r.under === 'beside'), space = hits.filter((r) => r.under === 'space'), away = hits.filter((r) => r.under === 'away');
      if (town.length) { title(town[0]!.where, 'Quarters and public buildings'); add(town); }
      if (beside.length) { title(this.hooks.quarter()?.name ?? 'Right here', ''); add(beside); }
      if (this.group === 'worlds' && !q) { const fam = (w: WorldRow) => by.get(w.parent) ?? w, close = (w: WorldRow) => Math.min(...worlds.filter((o) => fam(o) === fam(w)).map((o) => o.far)); const row = (w: WorldRow) => hits.find((r) => r.world === w.id && r.key === `p${w.id}`); for (const w of worlds.filter((o) => o.parent < 0).sort((a, b) => close(a) - close(b))) for (const o of [w, ...worlds.filter((m) => m.parent === w.id).sort((a, b) => a.far - b.far)]) { const r = row(o); if (r) { this.shown.push(r); const e = this.line(r); if (o !== w) e.classList.add('moon'); out.push(e); } } }
      else {
        // Each planet with its moons after it, whichever of them is closest first.
        const root = (w: WorldRow) => by.get(w.parent) ?? w, close = new Map<number, number>();
        for (const w of worlds) close.set(root(w).id, Math.min(close.get(root(w).id) ?? Infinity, w.far));
        for (const w of [...worlds].sort((a, b) => close.get(root(a).id)! - close.get(root(b).id)! || +b.here - +a.here || +(a.parent >= 0) - +(b.parent >= 0) || a.far - b.far)) {
          const l = hits.filter((r) => r.under === w.id && r.key !== `p${w.id}`), self = hits.find((r) => r.key === `p${w.id}`), up = by.get(w.parent);
          if (!l.length && !self) continue;
          if (self) { this.shown.push(self); const e = this.line(self); e.classList.add('world'); out.push(e); } else title(w.name, `${up ? `Moon of ${up.name}. ` : ''}${w.kind}`, w.here ? 'You are here' : fmtDist(w.far));
          add(l);
        }
      }
      if (space.length) { title('In space', ''); add(space); }
      if (away.length) { if (this.group !== 'systems' || q) title('In other systems', ''); add(away); }
    }
    const left = this.hooks.atlas.left();
    if (left && !q && (this.group === 'all' || this.group in GROUP)) out.push(el('p', 'atlas-wait', `Still loading ${plural(left, 'world')}…`));
    if (!out.length) out.push(el('p', 'desk-empty', q ? 'Nothing by that name. Try a word like cave, city or moon.' : this.group === 'cities' || this.group === 'stations' ? 'None in this system. See Other systems for where people live.' : this.group === 'mine' ? 'Nothing yet. Mark or keep a place and it shows up here.' : this.group === 'trouble' ? 'No battles or bounties here right now.' : this.group === 'systems' ? 'No settled systems within 42 light years. Press M for the galaxy map and look for coloured areas.' : 'None found in this system yet. Use Find the nearest above.'));
    const at = this.list.scrollTop;
    this.list.replaceChildren(...out);
    this.list.scrollTop = at;
    if (!this.shown.some((r) => r.id === this.sel)) this.sel = (this.shown.find((r) => !r.here && r.go) ?? this.shown[0])?.id ?? '';
    this.pick(this.sel);
  }
  private line(r: Row) {
    const e = el('button', `atlas-row${r.state === 'over' ? ' over' : ''}${r.here ? ' here' : ''}`, pictogram(r.icon), el('span', 'grow', el('b', '', r.name), el('span', '', r.sub)), el('span', 'end', el('span', '', r.dist), r.target ? el('em', 'on', 'Marked') : r.tag ? el('em', r.hot ? 'hot' : '', r.tag) : null));
    (e.firstElementChild as SVGElement).style.color = r.css;
    e.dataset.id = r.id; e.setAttribute('role', 'option'); e.tabIndex = -1;
    e.onclick = () => this.pick(r.id);
    e.ondblclick = () => { if (r.go && !this.hooks.grounded()) r.go('appear'); };
    return e;
  }
  /** The bar that finds the nearest of something nobody has been near yet. */
  private finder(worlds: WorldRow[]) {
    const g = this.group, kinds = g in GROUP ? kindsIn(g as SiteGroup) : g === 'all' ? SPOT_KINDS : [];
    this.find.hidden = !kinds.length || !!this.q;
    if (this.find.hidden) return;
    const open = worlds.filter((w) => w.open).sort((a, b) => a.far - b.far), on = el('select');
    if (!open.length) { this.find.replaceChildren(el('span', '', 'There is no ground to walk on in this system.')); return; }
    if (this.on !== null && !open.some((w) => w.id === this.on)) this.on = null;
    on.setAttribute('aria-label', 'Where to look');
    for (const [v, t] of [['', 'on any world here'], ...open.map((w) => [String(w.id), `on ${w.name}${w.here ? ' (here)' : ''}`])] as const) { const o = el('option', '', t); o.value = v; on.append(o); }
    on.value = this.on === null ? '' : String(this.on);
    on.onchange = () => { this.on = on.value ? Number(on.value) : null; this.hunt = null; };
    const busy = !!this.hunt?.busy, go = (k: SpotKind) => this.look(k);
    const chip = (k: SpotKind) => { const b = el('button', 'chip', pictogram(k), WORD[k].one); b.dataset.kind = k; b.disabled = busy; b.onclick = () => go(k); return b; };
    let what: HTMLElement[];
    if (kinds.length <= 4) what = kinds.map(chip);
    else {
      const s = el('select'), b = el('button', '', 'Find'); s.setAttribute('aria-label', 'What to look for');
      for (const sg of SITE_GROUPS) { const o = el('optgroup'); o.label = GROUP[sg].name; for (const k of kindsIn(sg)) { const q = el('option', '', WORD[k].one.toLowerCase()); q.value = k; o.append(q); } s.append(o); }
      s.value = this.hunt?.kind ?? 'cave'; b.disabled = busy; b.dataset.find = '1'; b.onclick = () => go(s.value as SpotKind);
      what = [s, on, b];
    }
    this.find.replaceChildren(el('span', '', 'Find the nearest'), ...what, ...(kinds.length <= 4 ? [on] : []), el('em', '', busy ? 'Looking…' : this.miss));
    this.find.style.setProperty('--c', g in GROUP ? GROUP[g as SiteGroup].css : '#f2c485');
  }
  private look(kind: SpotKind) {
    // Asked again, it is the next one they want.
    const again = this.hunt?.kind === kind ? this.hunt.skip : [];
    this.hunt = { kind, skip: again, busy: true };
    this.miss = '';
    const H = this.hooks.atlas;
    H.find(kind, this.on, again, (f) => {
      if (!this.hunt) return;
      this.hunt.busy = false;
      if (f) { this.hunt.skip = [...again, f.key]; this.sel = f.key; } else {
        const W = WORD[kind], spot = this.on === null ? 'in this system' : `on ${H.worlds().find((w) => w.id === this.on)?.name}`;
        this.miss = again.length ? 'There are no more of those here' : `There ${/s$/.test(W.one) ? 'are' : 'is'} no ${W.one.toLowerCase()} ${spot}`; this.hunt = null;
      }
      this.draw();
    });
    this.finder(H.worlds());
  }
  private detail() {
    const r = this.shown.find((q) => q.id === this.sel);
    if (!r) { this.info.replaceChildren(); return; }
    const H = this.hooks, A = this.bits, helm = H.helm(), stuck = r.note && r.id[0] === 'q' ? r.note : H.grounded(), icon = pictogram(r.icon), go = r.go, pinned = r.key && H.atlas.pins().some((p) => p.here && p.key === r.key), beside = r.id.startsWith('q:');
    icon.style.color = r.css;
    const link = (t: Tab, name: string) => { const b = el('button', 'plain', name); b.onclick = () => this.show(t); return b; };
    const body = el('div', 'atlas-say',
      el('div', 'atlas-title', icon, el('div', '', el('b', '', r.name), el('span', '', r.kind))),
      el('p', 'atlas-where', r.where, r.dist && r.dist !== r.where && !r.where.startsWith(r.dist) ? el('span', '', r.dist) : null),
      el('p', '', r.what),
      r.facts.length ? el('dl', '', ...r.facts.flatMap(([k, v, c]) => [el('dt', '', k), el('dd', c ?? '', v)])) : null,
      r.note && !beside ? el('p', 'dim', r.note) : null);
    if (r.world !== undefined && r.key === `p${r.world}`) {
      const l = this.rows.filter((o) => o.under === r.world && o.id !== r.id);
      if (l.length) body.append(el('ul', 'atlas-there', ...l.map((o) => { const b = el('button', 'plain', pictogram(o.icon), o.name); (b.firstElementChild as SVGElement).style.color = o.css; b.onclick = () => { if (!this.shown.some((q) => q.id === o.id)) this.turn('all'); this.pick(o.id); }; return el('li', '', b); })));
    }
    const acts = el('div', 'atlas-acts',
      go && !r.here ? el('div', 'pair', A.act('Appear there', () => go('appear'), stuck, 'primary'), beside ? null : A.act('Warp there', () => go('warp'), stuck, 'primary')) : r.here ? el('p', '', 'You are here.') : null,
      go && !r.here ? el('p', stuck ? '' : 'soft', stuck ? stuck : beside ? '' : helm ? `Both bring the ${helm} with you.` : 'Appear takes you straight there. Warp shows the flight.') : null,
      go && !r.here && helm && !beside ? A.act('Go alone in your own ship', () => go('alone'), null) : null,
      ...(r.more ?? []).map(([n, f, why]) => A.act(n, f, why)),
      el('div', 'pair', r.mark && !r.here ? A.act(r.target ? 'Marked' : 'Mark it', r.mark, r.target ? 'Already marked' : null) : null, r.pin && r.key ? A.act(pinned ? 'Stop keeping it' : 'Keep for later', () => { H.atlas.pin(r.key!); A.tell(pinned ? `${r.name} is off your list` : `${r.name} is on your list, wherever you go`); }) : null),
      r.link ? link(...r.link) : null);
    this.info.replaceChildren(body, acts);
  }
}
