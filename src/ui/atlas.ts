import './atlas.css';
import { cr, type Dealings } from '../game/dealings';
import { PIECE, REWARD, clockText } from '../game/doom';
import { DANGER, GROUP, SITE_GROUPS, SPOT_KINDS, WORD, wordOf, danger, kindsIn, riches, type Progress, type SiteGroup, type SpotKind } from '../universe/finder';
import { FACTIONS } from '../universe/civ';
import type { Hit, Quarry, StarNote } from '../game/starbook';
import { PURPOSES, type Purpose } from '../universe/character';
import { typeLabel } from '../universe/system';
import { tierName } from '../universe/colony';
import { decodeAddress, distLy } from '../universe/galaxy';
import { LEVELS, PIRATE_SIDE, sideName } from '../universe/trouble';
import type { StarRef } from '../universe/types';
import type { DeskHooks, Place, Tab, Way } from './desk';
import { POWER } from '../game/strange/powers';
import { record } from '../game/wilds/word';
import { el, fmtDist } from './dom';
import { pictogram, type BlipKind } from './glyphs';
import { findPrime } from '../universe/capital/guide/find';
import { WARDS, WARD_IDS, type WardId } from '../universe/capital';
import { MOONS } from '../universe/capital/moons/plan';
import { ABOUT, gripWord, holdOf, keyOf, seenOf, stands } from '../game/capital/guide/model';
import { aboutOf, asNow, lineOf } from '../universe/capital/rising/after';
import { homeOf, portrait } from '../game/capital/guide/relief';
import { plotIcon, primeIcon } from '../game/capital/guide/icons';
import { WAYS, openPrime } from '../game/capital/guide/ways';
import { reignOf } from '../game/capital/reign';
import type { Bits } from './packpage';

/** What the page of places asks the game for, besides what every page of the desk gets. */
export interface AtlasHooks {
  worlds(): WorldRow[];
  /** Worlds that have not been read yet. The game gets on with it while the page is open, and calls `news` as each is done. */
  left(): number; news(f: () => void): void;
  /** Looks for the nearest of a kind, on one world or anywhere in the system, that is not finished with and not one of `skip`. */
  find(kind: SpotKind, on: number | null, skip: readonly string[], then: (f: { key: string } | null) => void): void;
  /** What is known of other systems, nearest first: the closest stars, and the closest with people. Asking starts the reading. */
  beyond(): { home: StarRef | null; near: readonly StarNote[]; settled: readonly StarNote[]; reading: boolean };
  /** Looks for the nearest of something in any other system. */
  seek(q: Quarry, skip: readonly string[], then: (h: Hit | null) => void): void;
  /** Places kept for later, from any system. */
  pins(): PinRow[]; pin(key: string): void;
}
export interface PinRow { star: string; system: string; key: string; name: string; what: string; world: string; /** In this system. */ here: boolean }
export interface WorldRow { id: number; name: string; kind: string; parent: number; far: number; /** Has ground, with things on it. */ open: boolean; wet: boolean; /** The one the player is at. */ here: boolean }

/** Whatever can be asked for by name of kind. */
type Want = SpotKind | 'dock' | `town:${Purpose | 'any' | 'world'}`;
const town = (w: Want) => (w.startsWith('town:') ? (w.slice(5) as Purpose | 'any' | 'world') : null);
const quarry = (w: Want): Quarry => { const t = town(w); return t ? { town: t } : w === 'dock' ? { dock: true } : { site: w as SpotKind }; };
const oneOf = (w: Want) => { const t = town(w); return t === 'any' ? 'City' : t === 'world' ? 'City world' : t ? PURPOSES[t].label : w === 'dock' ? 'Space station' : WORD[w as SpotKind].one; };
const TOWNS: readonly Want[] = ['town:any', 'town:world', ...(Object.keys(PURPOSES) as Purpose[]).map((p) => `town:${p}` as const)];
/** Where to look: anywhere, only here, only elsewhere, or on one world. */
type Scope = 'any' | 'here' | 'away' | number;

type Group = 'all' | 'town' | 'cities' | 'stations' | SiteGroup | 'trouble' | 'wild' | 'strange' | 'mine' | 'worlds' | 'systems';
const GROUPS: readonly (readonly [Group, string, BlipKind, string] | string)[] = [
  ['all', 'Everything here', 'all', 'Everything in this system, nearest world first'],
  ['capital', GROUP.capital.name, 'ward', 'A planet that is one city, run by one man. Every place in it, ward by ward'],
  ['town', 'In this town', 'quarter', 'Shops, quarters and public buildings near you'],
  ['cities', 'Cities', 'city', 'Every city in this system, then the nearest in other systems'],
  ['stations', 'Space stations', 'station', 'Every station in this system, then the nearest in other systems'],
  'Things to find',
  ...SITE_GROUPS.filter((g) => g !== 'capital').map((g) => [g, GROUP[g].name, ({ capital: 'ward', homes: 'village', bases: 'moonbase', dungeons: 'cave', fights: 'camp', salvage: 'wreck', sights: 'geyser', country: 'hamlet', wonders: 'crystals', sea: 'reef' } as const)[g], GROUP[g].note] as const),
  'Out in space',
  ['trouble', 'Battles and bounties', 'battle', 'Fights you can join, and ships with a price on them'],
  ['wild', 'Wild space', 'wild', 'Huge things to fly about in. Finish one to win gear for your ship'],
  ['strange', 'Lost property', 'lost', 'Nine places that should not exist. Put one right and you win a power'],
  ['worlds', 'Worlds and moons', 'world', 'Every planet and moon in this system'],
  ['systems', 'Other systems', 'system', 'The nearest settled systems. Pick one to see its cities, stations and worlds'],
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
  /** In another system, by its seed. */ sys?: number; /** Turned up by a search, so it shows wherever they are looking. */ found?: boolean;
  here?: boolean; target?: boolean; tag?: string; hot?: boolean; state?: Progress;
  /** For the panel. */
  kind: string; where: string; what: string; facts: [string, string, string?][]; note?: string;
  key?: string; star?: StarRef; go?(how: Way): void; mark?(): void; link?: [Tab, string]; more?: [string, () => void, string | null][]; pin?: boolean; world?: number;
  /** On Venar Prime: what the search there calls it, and a picture of its own. */ prime?: string; ward?: WardId; art?(): SVGSVGElement; shot?(): HTMLElement;
}

/** The page of places: what there is on the left, where it is in the middle, and what one can do there on the right. */
/** More buttons at the head of the page, from whoever has something to open there. Each is asked every time the page is drawn, and says nothing when it has nothing. */
export const AT_HEAD = new Set<() => { label: string; title: string; go(): void } | null>();
export class AtlasPage {
  readonly root = el('div', 'atlas');
  private left = el('nav', 'atlas-kinds'); private list = el('div', 'atlas-list'); private info = el('section', 'atlas-info'); private head = el('header', 'atlas-head'); private find = el('div', 'atlas-find');
  private search = el('input'); private order = el('button', 'atlas-order');
  private group: Group = 'all'; private near = false; private sel = ''; private on: Scope = 'any'; private want: Want = 'town:any'; private finds: Hit[] = []; private drawn = '';
  private rows: Row[] = []; private shown: Row[] = [];
  private hunt: { kind: Want; skip: string[]; busy: boolean } | null = null;
  private miss = '';
  private first = false;
  /** Headings somebody has asked to see all of, by list. */ private whole = new Set<string>();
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
    if (fresh) this.hooks.front.war.look();
    if (fresh) { this.first = true; this.search.value = ''; this.sel = ''; this.miss = ''; this.hunt = null; this.whole.clear(); }
    // Told again from wherever they have got to since.
    const home = this.hooks.atlas.beyond().home;
    if (home) this.finds = this.finds.filter((h) => h.note.star.seed !== home.seed).map((h) => ({ ...h, note: { ...h.note, ly: distLy(h.note.star.pos, home.pos) } }));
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
      if (p.strange || p.wild || p.moon || p.site?.word) continue;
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
    this.capital(out, all);
    // The nine, wherever they are.
    for (const o of H.strange()) {
      const D = o.def, P = POWER[D.id], p = all.find((q) => q.key === o.key), row: Row = {
        id: o.key, groups: ['strange', ...(p?.target ? ['mine' as const] : [])], icon: D.id, css: D.css, name: D.name, sub: o.ly ? `${D.what.replace(/\.$/, '')}. ${o.star.name}` : D.what, under: o.ly ? 'away' : 'space', far: p?.far ?? o.ly * 1e16, dist: p ? fmtDist(p.far) : o.ly ? ly(o.ly) : 'In this system', here: false, target: p?.target,
        tag: o.over ? 'Done' : o.been ? 'Visited' : undefined, state: o.over ? 'over' : o.been ? 'been' : undefined, kind: 'Lost property', where: o.ly ? `In space, ${o.star.name}` : 'In space, in this system', what: D.what,
        facts: [['To do', D.todo], ['You win', `${P.name}. ${P.does}`, 'gold'], ['So far', o.over ? 'You have put it right.' : o.been ? 'You have been here. There is more to do.' : 'You have not been here.'], ...(o.gift ? [['To use it', 'Backspace picks a power, Enter uses it.'] as [string, string]] : [])],
        go: (how) => H.go(o.key, how, o.ly ? o.star : undefined),
      };
      if (p) { row.key = p.key; row.mark = () => { H.mark(p.key); this.bits.tell(`${p.name} is marked`); }; }
      if (o.gift) row.more = [['Hold this power', () => { H.hold(D.id); this.bits.tell(`You are holding ${P.name.toLowerCase()}`, 'Press Enter to use it.'); }, null]];
      out.push(row);
    }
    // What is wild: all of it here, and the nearest of whatever is not.
    for (const o of H.wild()) {
      const D = o.def, g = D.gear, p = o.ly ? undefined : all.find((q) => q.key === o.key), body = D.id === 'deep' && p ? worlds.get(p.on)?.name : undefined, row: Row = {
        id: o.ly ? `${o.star.seed}/${o.key}` : o.key, groups: ['wild', ...(p?.target ? ['mine' as const] : [])], icon: `wild-${D.id}`, css: D.css, name: o.name, sub: o.ly ? `${D.what.replace(/\.$/, '')}. ${o.star.name}` : D.what, under: o.ly ? 'away' : 'space', far: p?.far ?? o.ly * 1e16, dist: p ? fmtDist(p.far) : o.ly ? ly(o.ly) : 'In this system', target: p?.target,
        tag: o.over ? 'Done' : o.been ? 'Visited' : undefined, state: o.over ? 'over' : o.been ? 'been' : undefined, kind: o.name === D.name ? 'Wild space' : `Wild space, ${D.name}`, where: o.ly ? `In space, ${o.star.name}` : body ? `Inside ${body}` : 'In space, in this system', what: D.what,
        facts: [['To do', D.todo], ['You win', `${g.name}, for your ship. ${g.does}`, 'gold'], ['So far', o.over ? 'You have done what there is to do. You can always go back.' : o.been ? 'You have been here. There is more to do.' : D.often || D.id === 'deep' ? 'You have not been to one of these.' : 'You have not been here.'], ...o.best.map(([k, v]) => { const r = record(k, v); return [r.name, r.value] as [string, string]; }), ...(o.gear ? [['To use the gear', 'In your ship, Backspace picks it and Enter uses it.'] as [string, string]] : [])],
        go: (how) => H.go(o.key, how, o.ly ? o.star : undefined),
      };
      if (p) { row.key = p.key; row.pin = true; row.mark = () => { H.mark(p.key); this.bits.tell(`${o.name} is marked`); }; }
      if (o.gear) row.more = [['Hold this gear', () => { H.hold(D.id); this.bits.tell(`You are holding ${g.name.replace(/^The /, 'the ')}`, 'Press Enter to use it when you are flying.'); }, null]];
      out.push(row);
    }
    // And the one that wants to be found.
    { const o = H.parade(), D = o.def, p = all.find((q) => q.key === o.key), row: Row = { id: o.key, groups: ['trouble', ...(p?.target ? ['mine' as const] : [])], icon: 'parade', css: D.css, name: D.name, sub: o.ly ? `${D.what.replace(/\.$/, '')}. ${o.star.name}` : D.what, under: o.ly ? 'away' : 'space', far: p?.far ?? o.ly * 1e16, dist: p ? fmtDist(p.far) : o.ly ? ly(o.ly) : 'In this system', here: false, target: p?.target, tag: o.over ? 'Done' : o.been ? 'Visited' : undefined, state: o.over ? 'over' : o.been ? 'been' : undefined, kind: 'The Dominion', where: o.ly ? `In space, ${o.star.name}` : 'In space, in this system', what: D.what, facts: [['To do', D.todo], ['Belongs to', 'The Glorious Dominion'], ['So far', o.over ? 'The Paramount has fallen.' : o.been ? 'You have been here. The Paramount is still speaking.' : 'You have not been here.']], go: (how) => H.go(o.key, how, o.ly ? o.star : undefined) };
      if (p) { row.key = p.key; row.mark = () => { H.mark(p.key); this.bits.tell(`${p.name} is marked`); }; } out.push(row); }
    const Q = H.quarter();
    if (Q) for (const [i, v] of Q.venues.entries()) out.push({ id: `q:${v.trade}`, groups: ['town'], icon: (v.icon ?? v.trade) as BlipKind, css: '#e8c79a', name: v.name, sub: v.label, under: v.where ? 'town' : 'beside', far: v.where ? i * 1e-9 : 0, dist: '', kind: v.label, where: v.where ?? Q.name, what: v.where ? v.about ?? 'In this town.' : 'Close to where you are standing.', facts: [], go: () => H.call(v.trade, 'appear'), mark: () => { H.call(v.trade, 'mark'); this.bits.tell(`${v.name} is marked`); }, note: Q.off ?? undefined });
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
    // Battles on the ground, which are for a town rather than for the money.
    for (const c of H.front.war.clashes) { const { at } = c, w = FACTIONS[at.comes]!, h = FACTIONS[at.holds]!, low = (s: string) => s.replace(/^The /, 'the '), p = c.ly ? null : all.find((q) => q.key === c.key); out.push({ id: `war${c.star.seed}`, groups: ['trouble'], icon: 'battle', css: '#ff9a84', name: `Battle for ${at.city.name}`, sub: `${w.short} against ${h.short}, in the streets`, under: c.ly ? 'away' : at.planet.id, far: c.ly ? c.ly * 1e16 : p?.far ?? 0, dist: c.ly ? ly(c.ly) : p ? (p.here ? 'You are here' : fmtDist(p.far)) : '', here: p?.here, hot: true, kind: 'Battle for a city', where: `${at.planet.name}${c.ly ? `, ${c.star.name}` : ''}`, what: `${w.name} ${w.id === 4 ? 'are' : 'is'} attacking and ${low(h.name)} ${h.id === 4 ? 'are' : 'is'} holding on. Pick a side and fight for the crossings. Whoever wins has the city and the system.`, facts: [['Size', ['', 'Small', 'Large', 'Huge'][at.front.size]!], ['Over in', clockText(at.front.until - d.p.clock)]], go: (how) => H.front.go(c, how as 'appear' | 'warp'), link: ['war', 'All about the war'] }); }
    for (const q of H.doom()) if (!q.here) out.push({ id: `quiet${q.engine.id}`, groups: ['trouble'], icon: 'battle', css: q.engine.css, name: q.engine.name, sub: `Quiet Engine, ${q.where.star.name}`, under: 'away', far: q.ly * 1e16, dist: ly(q.ly), hot: true, kind: 'Quiet Engine', where: q.where.star.name, what: 'A war machine the size of a moon. It burns a hole in one world, then goes to the next.', facts: [['Danger', 'Bring a big ship', 'bad'], ['Reward', `${cr(PIECE)} an emitter, ${cr(REWARD)} for all of it`]], go: (how) => H.go('quiet', how, q.where.star), link: ['hunt', 'All bounties and battles'] });
    const B = H.atlas.beyond(), notes = new Map([...B.settled, ...B.near].map((n) => [n.star.seed, n]));
    for (const n of away) if (!notes.has(n.star.seed)) this.system(out, { star: n.star, ly: n.ly, faction: n.faction, capital: n.capital, st: n.ports.filter((q) => q.kind !== 'world').length, cities: n.cities, world: n.ports.some((q) => q.kind === 'world'), ids: n.ports.map((q) => q.id) });
    for (const n of notes.values()) {
      const c = n.sys.civ, at = { sys: n.star.seed, under: 'away' as const, far: n.ly * 1e16, dist: ly(n.ly), facts: [] as Row['facts'] };
      this.system(out, { star: n.star, ly: n.ly, faction: c.faction, capital: c.capital, st: n.stations.length, cities: n.towns.filter((t) => t.purpose).length, world: n.towns.some((t) => !t.purpose), ids: [...n.stations, ...n.towns.map((t) => t.port)].map((q) => q.id) });
      for (const t of n.towns) out.push(this.abroad({ id: `${n.address}/${t.port.key}`, note: n, key: t.port.key, town: t }));
      for (const q of n.stations) out.push(this.abroad({ id: `${n.address}/${q.key}`, note: n, key: q.key, dock: q }));
      for (const p of n.sys.planets) if (p.type !== 'city') { const up = n.sys.planets.find((q) => q.id === p.parent); out.push({ ...at, id: `${n.address}/p${p.id}`, groups: [], icon: up ? 'moon' : 'world', css: '#cfd8ea', name: p.name, sub: `${typeLabel(p)}, ${n.star.name}`, kind: typeLabel(p), where: `${up ? `Moon of ${up.name}, ` : ''}${n.star.name}`, what: p.cities.length ? `${plural(p.cities.length, 'city', 'cities')} on it.` : 'Nobody lives here.', go: (how) => H.go(`p${p.id}`, how, n.star) }); }
    }
    // Whatever a search turned up further out than the lists go.
    for (const h of this.finds) { const r = out.find((q) => q.id === h.id); if (r) r.found = true; else out.push({ ...this.abroad(h), found: true }); }
    return out;
  }

  /** Venar Prime: always on the list, from any star, with everything in it. */
  private capital(out: Row[], all: readonly Place[]) {
    const W = WAYS.at; if (!W) return; const H = this.hooks, { star, def } = homeOf(), B = H.atlas.beyond(), here = B.home?.seed === star.seed, off = !here && B.home ? distLy(B.home.pos, star.pos) : 0, R = reignOf(W.c), S = seenOf(W.c), by = new Map(here ? all.map((p) => [p.key, p]) : []), pins = H.atlas.pins();
    const base = (key: string, id: string, name: string) => { const p = by.get(key); return { id: here ? key : `${star.seed}/${key}`, key: here ? key : undefined, prime: id, name, under: here ? def.id : ('away' as const), far: p?.far ?? off * 1e16, dist: p ? (p.here ? 'You are here' : fmtDist(p.far)) : off ? ly(off) : '', target: p?.target, go: (how: Way) => H.go(key, how, star), ...(p ? { pin: true, mark: () => { H.mark(key); this.bits.tell(`${name} is marked`); } } : {}) }; };
    const kept = (key: string) => (here && pins.some((q) => q.here && q.key === key) ? ['mine' as const] : []), places = WARD_IDS.reduce((n, w) => n + WARDS[w].plots.length, 0), self = by.get(`p${def.id}`), onIt = !!H.atlas.worlds().find((w) => w.id === def.id && w.here) && here, hold = Math.round(R.hold), map = (at: Parameters<typeof openPrime>[1]): [string, () => void, string | null] => ['Open its map', () => { H.close(); openPrime(W.c, at); }, null];
    out.push({ ...base(`p${def.id}`, 'world', def.name), id: 'prime', far: self?.far ?? off * 1e16, dist: onIt ? 'You are here' : self ? fmtDist(self.far) : off ? ly(off) : '', here: onIt, groups: ['capital'], icon: 'ward', css: '#ff8a70', art: () => primeIcon(), sub: `${lineOf(R.end)}. ${places} places to go`, kind: 'City world', where: here ? 'In this system' : `Near the star ${star.name}`, what: aboutOf(R.end, ABOUT), facts: [['To do', `See the town: casinos, clubs, shops, races, eight peoples and their food.${R.end ? '' : ' Or do something about him.'}`], ['You are set down', 'By the palace, where a taxi will take you anywhere'], ['Who has it', `${R.his ? `The Paramount holds ${hold}% of it. ` : ''}${stands(R)}`]], more: [map(null)] });
    for (const w of WARD_IDS) for (const q of WARDS[w].plots) {
      const p = asNow(q, R.end), key = keyOf(p.id), b = base(key, p.id, p.name), been = S.been.includes(p.id), k = p.risk ?? 0;
      out.push({ ...b, ward: w, groups: ['capital', ...(b.target ? ['mine' as const] : kept(key))], icon: 'ward', css: GROUP.capital.css, art: () => plotIcon(p), shot: () => portrait(p.id, holdOf(R.grip(w)), 284, 178), sub: p.what, tag: been ? 'Visited' : undefined, state: been ? 'been' : undefined, kind: WARDS[w].name, where: `${WARDS[w].name}, ${def.name}`, what: p.what, facts: [['To do', p.todo], ['You get', p.gain], ['Danger', DANGER[k], ['good', '', 'gold', 'bad'][k]], ['The ward', `${gripWord(R.grip(w))}.`]], more: [map({ plot: p.id })] });
    }
    for (const m of MOONS) { const s = R.moon(m.id); out.push({ ...base(m.key, `moon:${m.id}`, m.name), groups: ['capital'], icon: 'moon', css: s === 3 ? '#8fe0b0' : s ? '#8d8a86' : m.css, sub: ['Death star', s === 3 ? 'On your side' : s === 2 ? 'Broken' : s ? 'Out of action' : 'The Paramount’s'].join('. '), tag: s === 3 ? 'Yours' : s ? 'Done' : undefined, kind: 'Death star', where: `In space, over ${def.name}`, what: m.what,
      facts: [['To do', s === 3 ? 'Nothing. It looks after you.' : s === 2 ? 'Nothing but to look at it.' : s ? 'Nothing. It is switched off.' : m.todo], ['Belongs to', s === 3 ? 'You' : s ? 'Nobody now' : 'The Glorious Dominion'], ...(s === 2 || s === 1 ? [] : [['Commander', m.commander] as [string, string]])] }); }
  }
  /** A settled system, or one nobody lives in, which only a search will show. */
  private system(out: Row[], n: { star: StarRef; ly: number; faction: { css: string; short: string; name: string } | null; capital: boolean; st: number; cities: number; world: boolean; ids: string[] }) {
    const jobs = this.d.p.jobs.filter((j) => n.ids.includes(j.to.id)).length, f = n.faction;
    out.push({ id: `sys${n.star.seed}`, sys: n.star.seed, groups: f ? ['systems'] : [], icon: 'system', css: f?.css ?? '#cfd8ea', name: n.star.name, sub: f ? [`${f.short} space`, plural(n.st, 'station'), n.cities ? plural(n.cities, 'city', 'cities') : '', n.world ? 'a city world' : ''].filter(Boolean).join(', ') : 'Nobody lives here', under: 'away', far: n.ly * 1e16, dist: ly(n.ly), tag: jobs ? 'Delivery due' : n.capital ? 'Capital' : undefined, kind: n.capital ? 'Capital system' : f ? 'Settled system' : 'Empty system', where: `${ly(n.ly)} from here`, what: f ? `${cap(f.name.replace(/^The /, 'the '))} run it.` : 'No cities or stations.',
      facts: f ? [['Stations', String(n.st)], ['Cities', n.world ? 'A whole world of it' : String(n.cities)], ...(jobs ? [['Due here', plural(jobs, 'delivery', 'deliveries'), 'gold'] as [string, string, string]] : [])] : [], go: (how) => this.hooks.go('', how, n.star) });
  }
  /** A place in another system. */
  private abroad(h: Hit): Row {
    const n = h.note, base = { id: h.id, sys: n.star.seed, under: 'away' as const, far: n.ly * 1e16, dist: ly(n.ly), go: (how: Way) => this.hooks.go(h.key, how, n.star) }, port = h.town?.port ?? h.dock, f = port && FACTIONS[port.faction]!;
    if (h.town) { const t = h.town, P = t.purpose && PURPOSES[t.purpose], kind = P ? P.label : 'City world'; return { ...base, groups: ['cities'], icon: 'city', css: f!.css, name: port!.name, sub: `${kind}, ${folk(port!.souls)}. ${t.purpose ? `On ${t.planet.name}` : n.star.name}`, kind, where: t.purpose ? `${t.planet.name}, ${n.star.name}` : n.star.name, what: P ? `${P.about} Land at the port and walk in.` : 'One city from pole to pole. Land anywhere.', facts: [['People', folk(port!.souls)], ['Belongs to', f!.name]] }; }
    if (h.dock) return { ...base, groups: ['stations'], icon: 'station', css: f!.css, name: port!.name, sub: `${cap(`${f!.short} station`)}, ${folk(port!.souls)}. ${n.star.name}`, kind: 'Space station', where: n.star.name, what: 'Dock here to trade, repair and find work.', facts: [['People', folk(port!.souls)], ['Belongs to', f!.name]] };
    const x = h.site!, W = wordOf(x), k = danger(x);
    return { ...base, groups: [W.group], icon: x.kind, css: GROUP[W.group].css, name: x.name, sub: `${x.name === W.one ? '' : `${W.one}. `}${DANGER[k]}. On ${h.planet!.name}`, kind: W.one, where: `${h.planet!.name}, ${n.star.name}`, what: W.what, facts: [['To do', W.todo], ['Danger', DANGER[k], ['good', '', 'gold', 'bad'][k]], ['Reward', `${W.gain}. ${riches(x.tier)}.`]] };
  }

  // ---- Drawing

  private in(r: Row, g: Group) { return g === 'all' ? r.id === 'prime' || r.under !== 'away' || !!r.found : r.groups.includes(g); }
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
    this.head.replaceChildren(el('div', '', el('b', '', q ? 'Found' : G[1]), el('span', '', q ? 'From every list, and other systems' : G[3])), this.search, ...[...AT_HEAD].flatMap((f) => { const a = f(); if (!a) return []; const b = el('button', 'atlas-order', a.label); b.title = a.title; b.onclick = () => { this.hooks.close(); a.go(); }; return [b]; }), this.order);
    if (typing) this.search.focus();
    this.finder(worlds);
    this.fill(worlds, q);
    this.detail();
  }
  private fill(worlds: WorldRow[], q: string) {
    const words = q.replace(/\bcities\b/g, 'city').replace(/\bharbor/g, 'harbour').replace(/\b(cave|ruin|nest|camp|station|hamlet|moon|world|shrine|wreck|outpost|village|harbour|dungeon|wonder|fight|base)s\b/g, '$1').split(/\s+/), meant = new Map((q ? findPrime(q) : []).map((h) => [h.id, h.score])), hits = this.rows.filter((r) => (r.prime ? !q && this.in(r, this.group) && (this.group !== 'all' || r.prime === 'world') : q ? ((t: string) => words.every((w) => t.includes(w)))(`${r.name} ${r.kind} ${r.sub} ${r.where} ${r.groups.includes('cities') ? 'city' : ''} ${(['dungeons', 'wonders', 'fights'] as const).filter((g) => r.groups.includes(g)).join(' ')} ${r.tag ?? ''}`.toLowerCase()) : this.in(r, this.group))), by = new Map(worlds.map((w) => [w.id, w])), out: HTMLElement[] = [];
    this.shown = [];
    const add = (l: Row[]) => { for (const r of l.sort((a, b) => a.far - b.far || a.name.localeCompare(b.name))) { this.shown.push(r); out.push(this.line(r)); } };
    // A world has dozens of places on it. The nearest few will do until somebody asks, with whatever is marked, due or picked.
    const some = (l: Row[], id: string | number, most: number) => {
      const k = `${this.group}/${id}`; if (q || this.whole.has(k) || l.length <= most + 2) return add(l);
      const by = [...l].sort((a, b) => a.far - b.far || a.name.localeCompare(b.name)), few = by.filter((r, i) => i < most || r.target || r.here || r.id === this.sel || (r.tag && !r.state)); add(few); if (few.length === l.length) return;
      const b = el('button', 'atlas-more', `Show ${l.length - few.length} more`); b.onclick = () => { this.whole.add(k); this.draw(); }; out.push(b);
    };
    const title = (t: string, s: string, far = '') => out.push(el('h4', '', el('b', '', t), el('span', '', s), el('small', '', far))), one = (r: Row, cls = '') => { this.shown.push(r); const e = this.line(r); if (cls) e.classList.add(cls); out.push(e); };
    // What somebody means by a word, and not only whoever has it in their name.
    const theirs = this.rows.filter((r) => r.prime && meant.has(r.prime)).sort((a, b) => meant.get(b.prime!)! - meant.get(a.prime!)!).slice(0, 9), top = theirs.length ? meant.get(theirs[0]!.prime!)! : 0, tell = () => { if (theirs.length) { title('On Venar Prime', 'Best first'); for (const r of theirs) one(r); } };
    if (top >= 60) tell(); const self = hits.find((r) => r.prime === 'world'); if (self) one(self, 'prime');
    if (this.group === 'capital' && !q) {
      const R = WAYS.at && reignOf(WAYS.at.c); for (const w of WARD_IDS) { const l = hits.filter((r) => r.ward === w); title(WARDS[w].name, WARDS[w].about, R ? gripWord(R.grip(w)) : ''); for (const r of l) one(r); } title('Overhead', 'Three death stars that work for him'); for (const r of hits) if (r.prime?.startsWith('moon:')) one(r);
    } else if (this.near && !q) some(hits.filter((r) => r !== self), 'near', 40);
    else {
      const rest = hits.filter((r) => r !== self); hits.length = 0; hits.push(...rest);
      const town = hits.filter((r) => r.under === 'town'), beside = hits.filter((r) => r.under === 'beside'), space = hits.filter((r) => r.under === 'space'), away = hits.filter((r) => r.under === 'away');
      if (town.length) { title(town[0]!.where, 'Quarters, evenings out and public buildings'); add(town); }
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
          some(l, w.id, this.group !== 'all' ? 12 : w.here ? 10 : 4);
        }
      }
      if (space.length) { title('In space', ''); add(space); }
      if (away.length) { if (this.group !== 'systems' || q) title('In other systems', 'Nearest first'); add(away); }
    }
    if (top < 60) tell();
    const left = this.hooks.atlas.left();
    if (left && !q && (this.group === 'all' || this.group in GROUP)) out.push(el('p', 'atlas-wait', `Still loading ${plural(left, 'world')}…`));
    const far = this.group === 'cities' || this.group === 'stations' || this.group === 'systems', B = this.hooks.atlas.beyond();
    if (B.reading && (q || far)) out.push(el('p', 'atlas-wait', 'Reading the charts of nearby systems…'));
    if (this.group === 'wild' && !q && this.hooks.charting()) out.push(el('p', 'atlas-wait', 'Looking for the nearest of the rest…'));
    if (!out.length) out.push(el('p', 'desk-empty', q ? 'Nothing by that name in this system or the nearest ones. To find the nearest of a kind in any system, clear the search and use Find the nearest.' : this.group === 'town' ? 'You are not in a town. Pick Cities to find one.' : this.group === 'cities' || this.group === 'stations' ? 'None found. Use Find the nearest above.' : this.group === 'mine' ? 'Nothing yet. Mark or keep a place and it shows up here.' : this.group === 'trouble' ? 'No battles or bounties here right now.' : this.group === 'systems' ? 'No settled systems found. Press M for the galaxy map and look for coloured areas.' : 'None found in this system yet. Use Find the nearest above.'));
    const at = this.list.scrollTop;
    this.list.replaceChildren(...out);
    this.list.scrollTop = at;
    if (!this.shown.some((r) => r.id === this.sel)) this.sel = (this.shown.find((r) => !r.here && r.go) ?? this.shown[0])?.id ?? '';
    this.pick(this.sel);
  }
  private line(r: Row) {
    const e = el('button', `atlas-row${r.state === 'over' ? ' over' : ''}${r.here ? ' here' : ''}`, r.art?.() ?? pictogram(r.icon), el('span', 'grow', el('b', '', r.name), el('span', '', r.sub)), el('span', 'end', el('span', '', r.dist), r.target ? el('em', 'on', 'Marked') : r.tag ? el('em', r.hot ? 'hot' : '', r.tag) : null));
    (e.firstElementChild as SVGElement).style.color = r.css;
    e.dataset.id = r.id; e.setAttribute('role', 'option'); e.tabIndex = -1;
    e.onclick = () => this.pick(r.id);
    e.ondblclick = () => { if (r.go && !this.hooks.grounded()) r.go('appear'); };
    return e;
  }
  /** The bar that finds the nearest of something nobody has been near yet, here or under any other star. */
  private finder(worlds: WorldRow[]) {
    const g = this.group, all: readonly Want[] = g === 'capital' ? [] : g in GROUP ? kindsIn(g as SiteGroup) : g === 'cities' ? TOWNS : g === 'stations' ? ['dock'] : g === 'all' || g === 'systems' ? [...TOWNS, 'dock', ...SPOT_KINDS] : [], q = this.q;
    // Somebody typing "cave" is offered the nearest cave.
    const kinds = q ? (q.length < 3 ? [] : [...TOWNS, 'dock' as const, ...SPOT_KINDS].filter((k) => oneOf(k).toLowerCase().startsWith(q.replace(/ies$/, 'y').replace(/s$/, '')) || oneOf(k).toLowerCase().split(' ').some((w) => w.startsWith(q.replace(/ies$/, 'y').replace(/s$/, '')))).slice(0, 4)) : all;
    this.find.hidden = !kinds.length;
    if (this.find.hidden) { this.drawn = ''; return; }
    const open = worlds.filter((w) => w.open).sort((a, b) => a.far - b.far), busy = !!this.hunt?.busy;
    if (typeof this.on === 'number' && !open.some((w) => w.id === this.on)) this.on = 'any';
    // News from the charts must not shut a list somebody is choosing from.
    const now = [g, kinds.join(), busy, this.miss, open.map((w) => `${w.id}${w.here}`).join()].join('|');
    if (now === this.drawn && this.find.contains(document.activeElement)) return;
    this.drawn = now;
    const on = el('select'), go = (k: Want) => this.look(k), chips = kinds.length <= 4, option = (v: string, t: string) => { const o = el('option', '', t); o.value = v; return o; };
    on.setAttribute('aria-label', 'Where to look');
    on.append(option('any', 'in any system'), option('here', 'in this system'), option('away', 'in other systems'));
    const ground = el('optgroup'); ground.label = 'On one world'; ground.append(...open.map((w) => option(String(w.id), `on ${w.name}${w.here ? ' (here)' : ''}`)));
    /** Stations are not on worlds. */
    const suit = (k: Want) => { if (k === 'dock' || !open.length) { ground.remove(); if (typeof this.on === 'number') this.on = 'any'; } else on.append(ground); on.value = String(this.on); };
    on.onchange = () => { this.on = /^\d+$/.test(on.value) ? Number(on.value) : (on.value as Scope); this.hunt = null; this.miss = ''; };
    let what: HTMLElement[];
    if (chips) { what = kinds.map((k) => { const b = el('button', 'chip', pictogram(town(k) ? 'city' : k === 'dock' ? 'station' : (k as SpotKind)), oneOf(k)); b.dataset.kind = k; b.disabled = busy; b.onclick = () => go(k); return b; }); suit(kinds[0]!); }
    else {
      const s = el('select', 'kinds'), b = el('button', '', 'Find'); s.setAttribute('aria-label', 'What to look for');
      const some = (label: string, l: readonly Want[]) => { if (!l.length) return; const o = el('optgroup'); o.label = label; for (const k of l) o.append(option(k, town(k) === 'any' ? 'any city' : oneOf(k).toLowerCase())); s.append(o); };
      some('Cities', kinds.filter((k) => town(k))); some('In space', kinds.filter((k) => k === 'dock'));
      for (const sg of SITE_GROUPS) some(GROUP[sg].name, kindsIn(sg).filter((k) => kinds.includes(k)));
      if (!kinds.includes(this.want)) this.want = kinds[0]!;
      s.value = this.want; s.onchange = () => { this.want = s.value as Want; this.miss = ''; suit(this.want); };
      b.disabled = busy; b.dataset.find = '1'; b.onclick = () => go(s.value as Want);
      what = [s, on, b]; suit(this.want);
    }
    this.find.replaceChildren(el('span', '', 'Find the nearest'), ...what, ...(chips ? [on] : []), el('em', '', busy ? 'Looking…' : this.miss));
    this.find.style.setProperty('--c', g in GROUP ? GROUP[g as SiteGroup].css : '#f2c485');
  }
  private look(kind: Want) {
    // Asked again, it is the next one they want.
    const again = this.hunt?.kind === kind ? this.hunt.skip : [], H = this.hooks.atlas, on = this.on, hunt = { kind, skip: again, busy: true };
    this.hunt = hunt; this.want = kind; this.miss = ''; this.search.value = '';
    const show = (id: string) => { hunt.busy = false; hunt.skip = [...again, id]; this.sel = id; this.rows = this.gather(); const r = this.rows.find((q) => q.id === id); if (r && !this.in(r, this.group)) this.group = r.groups.find((g) => g !== 'mine') ?? 'all'; this.draw(); };
    const none = () => {
      hunt.busy = false; this.hunt = null;
      const one = oneOf(kind).toLowerCase(), where = on === 'here' ? 'in this system' : typeof on === 'number' ? `on ${H.worlds().find((w) => w.id === on)?.name}` : on === 'away' ? 'in the systems within reach' : 'here or in the systems within reach';
      this.miss = again.length ? `There are no more ${where}` : `There ${/s$/.test(one) ? 'are' : 'is'} no ${one} ${where}`; this.draw();
    };
    const beyond = () => (on === 'here' || typeof on === 'number' ? none() : H.seek(quarry(kind), again, (h) => { if (this.hunt !== hunt) return; if (!h) return none(); if (!this.finds.some((f) => f.id === h.id)) this.finds = [...this.finds, h].slice(-12); show(h.id); }));
    const t = town(kind);
    this.finder(H.worlds());
    if (on === 'away') return beyond();
    if (t || kind === 'dock') {
      const l = this.gather().filter((r) => r.sys === undefined && r.key && !r.here && !again.includes(r.id) && (kind === 'dock' ? r.groups.includes('stations') : r.groups.includes('cities') && (t === 'any' || (t === 'world' ? r.key[0] === 'p' : r.key[0] === 'c' && r.kind.toLowerCase().endsWith(PURPOSES[t as Purpose].label.toLowerCase())))) && (typeof on !== 'number' || r.world === on || r.under === on)).sort((a, b) => a.far - b.far);
      return l[0] ? show(l[0].id) : beyond();
    }
    H.find(kind as SpotKind, typeof on === 'number' ? on : null, again, (f) => { if (this.hunt !== hunt) return; if (f) show(f.key); else beyond(); });
  }
  private detail() {
    const r = this.shown.find((q) => q.id === this.sel);
    if (!r) { this.info.replaceChildren(); return; }
    const H = this.hooks, A = this.bits, helm = H.helm(), stuck = r.note && r.id[0] === 'q' ? r.note : H.grounded(), icon = r.art?.() ?? pictogram(r.icon), go = r.go, pinned = r.key && H.atlas.pins().some((p) => p.here && p.key === r.key), beside = r.id.startsWith('q:');
    icon.style.color = r.css;
    const link = (t: Tab, name: string) => { const b = el('button', 'plain', name); b.onclick = () => this.show(t); return b; };
    const body = el('div', 'atlas-say',
      el('div', 'atlas-title', icon, el('div', '', el('b', '', r.name), el('span', '', r.kind))),
      el('p', 'atlas-where', r.where, r.dist && r.dist !== r.where && !r.where.startsWith(r.dist) ? el('span', '', r.dist) : null),
      r.shot ? el('div', 'atlas-shot', r.shot()) : null,
      el('p', '', r.what),
      r.facts.length ? el('dl', '', ...r.facts.flatMap(([k, v, c]) => [el('dt', '', k), el('dd', c ?? '', v)])) : null,
      r.note && !beside ? el('p', 'dim', r.note) : null);
    if (r.world !== undefined && r.key === `p${r.world}`) {
      const l = this.rows.filter((o) => o.under === r.world && o.id !== r.id && !o.prime).sort((a, b) => a.far - b.far).slice(0, 14);
      if (l.length) body.append(el('ul', 'atlas-there', ...l.map((o) => { const b = el('button', 'plain', pictogram(o.icon), o.name); (b.firstElementChild as SVGElement).style.color = o.css; b.onclick = () => { if (this.shown.some((q) => q.id === o.id)) return this.pick(o.id); this.turn('all'); this.sel = o.id; this.draw(); }; return el('li', '', b); })));
    }
    if (r.icon === 'system' && r.sys !== undefined) {
      const l = this.rows.filter((o) => o.sys === r.sys && o.id !== r.id);
      if (l.length) body.append(el('ul', 'atlas-there', ...l.map((o) => { const b = el('button', 'plain', pictogram(o.icon), o.name); (b.firstElementChild as SVGElement).style.color = o.css; b.title = o.kind; b.onclick = () => { this.search.value = r.name; this.sel = o.id; this.draw(); }; return el('li', '', b); })));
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
