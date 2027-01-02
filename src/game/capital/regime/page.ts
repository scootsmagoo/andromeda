import '../../../ui/desk.css';
import './page.css';
import { MOST, PRICE, ROWS, WAIT, allies, giveBack, income, odds, send, sizeOf, type Aim, type World } from '../../../universe/capital/regime/straighten';
import { DOMINION, FACTIONS } from '../../../universe/civ';
import { decodeAddress } from '../../../universe/galaxy';
import { generateSystem } from '../../../universe/system';
import { battleAt, callBattle, decide } from '../../../universe/war';
import { el } from '../../../ui/dom';
import { warMap } from '../../../ui/realm';
import type { Ctx } from '../../field';
import { cr } from '../../dealings';
import { theirs } from '../../war';
import { reignOf } from '../reign';
import { credit, regimeOf, slip, warHand } from './office';
import { targets } from './targets';

const HALF = 80_000, cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
/** Worlds that were found for the table, until something is taken: looking for them takes a while. */
let found: { key: string; list: Aim[] } | null = null;
/** The Straightening: the galaxy, what could be had, what has been, and what it costs. The game stands still behind it. */
export class MapPage {
  readonly el: HTMLElement; private side = el('div', 'rs-side'); private disc = el('div', 'rs-disc'); private foot = el('footer', 'rs-foot'); private said = el('p', 'desk-news'); private pick: { aim?: Aim; world?: World } = {}; private list: Aim[] = []; private looking = false; private dead = false;
  constructor(private c: Ctx, private on: { close(): void; may: boolean }) {
    const shut = this.btn('Close', '', () => on.close()); this.said.setAttribute('role', 'status'); this.el = el('section', 'desk rs', el('div', 'desk-box', el('header', '', el('h2', '', 'The Straightening'), shut), this.said, el('div', 'rs-body', el('div', 'rs-map', this.disc), this.side), this.foot)); this.el.setAttribute('role', 'dialog'); this.el.setAttribute('aria-label', 'The Straightening');
    const S = this.S; if (S.aim) this.pick = { aim: S.aim }; else { const w = S.worlds.find((q) => q.stage === 'taken'); if (w) this.pick = { world: w }; } this.look(); this.draw();
  }
  private get S() { return regimeOf(this.c).straight; }
  private btn(t: string, sub: string, go: () => void, why: string | null = null) { const b = el('button', '', el('b', '', t), sub || why ? el('span', '', why ?? sub) : null); b.type = 'button'; if (why) b.disabled = true; b.onclick = () => { this.c.audio.blip(); go(); if (!this.dead) this.draw(); }; return b; }
  private tell(t: string) { this.said.textContent = t; }
  /** A few milliseconds at a time, and the answer is kept until the map has changed. */
  private look() {
    const S = this.S, key = S.worlds.map((w) => w.seed).join(); if (found?.key === key) { this.list = found.list; return; } this.looking = true; const g = targets(new Set(S.worlds.map((w) => w.seed)));
    const go = () => { if (this.dead) return; const t = performance.now(); for (;;) { const r = g.next(); if (r.done) { this.list = r.value; found = { key, list: r.value }; this.looking = false; return this.draw(); } if (performance.now() - t > 9) break; } setTimeout(go, 0); }; setTimeout(go, 30);
  }
  private map: { key: string; cv: HTMLCanvasElement } | null = null;
  private draw() {
    const c = this.c, S = this.S, k = S.worlds.length + JSON.stringify(c.war.w.push); if (this.map?.key !== k) this.map = { key: k, cv: warMap(620, HALF, FACTIONS[DOMINION]!.seat, []) };
    const at = (star: string, cls: string, name: string, on: boolean, go: () => void) => { const s = decodeAddress(star); if (!s) return null; const b = el('button', `rs-at${cls}`, el('i')); b.type = 'button'; b.title = name; b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', String(on)); b.style.left = `${(s.pos[0] / HALF / 2 + 0.5) * 100}%`; b.style.top = `${(s.pos[2] / HALF / 2 + 0.5) * 100}%`; b.onclick = () => { c.audio.blip(); go(); this.draw(); }; return b; };
    const aims = S.aim && !this.list.some((a) => a.seed === S.aim!.seed) ? [...this.list, S.aim] : this.list; this.disc.replaceChildren(this.map.cv, ...[...aims.map((a) => at(a.star, '', a.name, this.pick.aim?.seed === a.seed, () => { this.pick = { aim: S.aim?.seed === a.seed ? S.aim : a }; })), ...S.worlds.map((w) => at(w.star, ' ours', w.name, this.pick.world === w, () => { this.pick = { world: w }; }))].filter((q): q is HTMLButtonElement => !!q));
    this.side.replaceChildren(...(this.pick.aim ? this.aim(this.pick.aim) : this.pick.world && S.worlds.includes(this.pick.world) ? this.world(this.pick.world) : this.front())); const A = allies(S), hate = el('div', 'rs-hate', el('i')); (hate.firstChild as HTMLElement).style.width = `${S.hate}%`;
    const cell = (t: string, v: string | HTMLElement) => el('div', '', el('span', '', t), typeof v === 'string' ? el('b', '', v) : v); this.foot.replaceChildren(cell('Worlds', `${S.worlds.length} of ${MOST}`), cell('Moved out of the city', `${Math.round(S.moved).toLocaleString('en-US')} million`), cell('Coming in', `${income(S)} cr a minute`), cell(A.length ? `Allied against him: ${A.length}` : 'How much he is hated', hate), this.btn(`Collect ${cr(Math.floor(S.tin))}`, '', () => { const n = Math.floor(S.tin); S.tin = 0; c.deals.earn(n); c.audio.coin(); c.keep(); this.tell(`${cr(n)} from worlds that have been settled`); }, !this.on.may ? 'For officers of the Bureau' : S.tin < 1 ? 'Nothing yet' : null));
  }
  /** Somewhere the player has kept, on a world that is up for it. */
  private yours(star: string, what: string) { const p = this.c.past.pins.find((q) => q.star === star); return p ? [el('p', 'bad', `${what}: ${p.name}.`)] : []; }
  private front() {
    const S = this.S, A = allies(S), row = (w: World) => this.btn(w.name, w.stage === 'taken' ? 'Waiting for settlers' : w.press ? 'Under attack' : w.stage === 'straight' ? 'Straight' : w.stage === 'shared' ? 'Shared, on the quiet' : `${w.rows} rows of ${ROWS}`, () => { this.pick = { world: w }; });
    return [el('h3', '', 'Worlds to take'), el('p', 'dim', this.looking ? 'The stars near the front are being counted.' : 'Each is on the near edge of somebody else’s space. Pick one here or on the map.'), el('div', 'rs-acts', ...this.list.map((a) => this.btn(a.name, `${theirs(a.was)}, ${a.ly.toLocaleString('en-US')} light years`, () => { this.pick = { aim: S.aim?.seed === a.seed ? S.aim : a }; }))), S.worlds.length ? el('h3', '', 'Worlds that are his') : el('p', 'dim', 'None yet.'), S.worlds.length ? el('div', 'rs-acts', ...S.worlds.map(row)) : el('p'), A.length ? el('p', '', `${A.map((f) => cap(theirs(f))).join(', ')} ${A.length > 1 ? 'have' : 'has'} stopped quarrelling with the others, and now fight${A.length > 1 ? '' : 's'} only him.`) : el('p')];
  }
  private aim(a: Aim) {
    const c = this.c, S = this.S, R = reignOf(c), on = S.aim?.seed === a.seed, busy = S.aim && !on ? `${S.aim.name} comes first` : null, now = c.deals.p.clock, may = !this.on.may ? 'For officers of the Bureau' : S.worlds.length >= MOST ? 'There are enough worlds' : busy, set = () => { if (!on) { S.aim = { ...a }; this.pick = { aim: S.aim }; } return S.aim!; }, pay = (n: number) => { if (c.deals.p.credits < n) { this.tell(`You need ${cr(n)}`); c.audio.deny(); return false; } c.deals.earn(-n); c.audio.coin(); return true; }; const s = decodeAddress(a.star), left = a.due ? Math.max(1, Math.ceil((a.due - now) / 60)) : 0;
    const prep = (w: 'bribe' | 'block', t: string, sub: string, n: number) => this.btn(t, a[w] ? 'Done' : `${cr(n)}. ${sub}`, () => { if (!pay(n)) return; set()[w] = true; c.keep(); }, a[w] ? 'Done' : may ?? (a.due ? 'The Marshal is on his way' : null));
    return [el('h3', '', a.name), el('p', '', `${a.city} is its largest town. It belongs to ${theirs(a.was)}, ${a.ly.toLocaleString('en-US')} light years from here.`), ...this.yours(a.star, 'You have a place of your own there'), el('p', 'dim', `Resistance: ${['', 'light', 'some', 'strong'][sizeOf(a)]}. Left to the Marshal, the odds are ${Math.round(odds(a, S.hate) * 100)} in a hundred.`), el('div', 'rs-acts',
      prep('bribe', 'Bribe the harbour master', 'Less resistance', PRICE.bribe), prep('block', 'Blockade it', 'Less resistance', PRICE.block),
      this.btn('Move a death star there', a.moon ? '' : 'Its fleet will leave. Everybody will hear of it', () => { const q = set(); q.moon = true; S.hate = Math.min(100, S.hate + 8); for (const f of FACTIONS) if (f.id !== DOMINION) c.deals.regard(f.id, f.id === a.was ? -12 : -4); c.keep(); this.tell('A death star is on its way there. Their fleet has left'); }, a.moon ? 'Done' : may ?? (R.rank() < 6 ? 'For a Grand Perpendicular' : R.moon(0) !== 3 && R.moon(0) !== 0 ? 'There is none to send' : a.due ? 'The Marshal is on his way' : null)),
      this.btn('Lead it yourself', `Battle size ${sizeOf(a)}${a.moon ? ', the town only' : ', in space and in the town'}`, () => { const q = set(); if (!s) return; const sys = generateSystem(s), f = callBattle(s, sys.civ, now, { b: DOMINION, size: sizeOf(q) }); if (!f) return this.tell('There is nothing there to fight about any more'); if (q.moon) decide(f, s, DOMINION, 'fleet', false); q.due = 0; c.keep(); this.dead = true; c.sheet.close(); c.travel(q.key, 'appear', s); c.say(`Take ${q.name}`, q.moon ? 'Its fleet has gone. Fight for the town' : 'Win in space, then land and fight for the town'); }, may ?? (a.due ? 'The Marshal is on his way' : null)),
      this.btn('Leave it to the Marshal', a.due ? '' : `He reports in ${Math.round(WAIT / 60)} minutes`, () => { set().due = now + WAIT; c.keep(); this.tell(`The Marshal has set out. He reports in ${Math.round(WAIT / 60)} minutes`); }, a.due ? `He reports in ${left} minute${left === 1 ? '' : 's'}` : may),
      ...(on && !a.due ? [this.btn('Leave them alone', 'What has been paid is gone', () => { S.aim = null; this.pick = {}; c.keep(); })] : []), this.btn('Back', '', () => { this.pick = {}; }))];
  }
  private world(w: World) {
    const c = this.c, S = this.S, s = decodeAddress(w.star), R = reignOf(c), may = this.on.may ? null : 'For officers of the Bureau', now = c.deals.p.clock, bar = el('div', 'rs-rows', ...Array.from({ length: ROWS }, (_, i) => el('i', i < w.rows ? 'on' : ''))); bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', `${w.rows} rows of ${ROWS}`);
    const text = w.stage === 'taken' ? 'His flag is up. The people who live there are waiting to hear what happens now. Ships are ready at Venar Prime.' : w.stage === 'settling' ? 'Ships come in every other minute. Each brings a row of houses. Whoever lived there carries their chairs up the hill.' : w.stage === 'straight' ? 'It is full. There is a house for everybody who came. After dark there are lamps in the hills, where the people who lived here are now. They can see their own windows.' : 'A few ships went, and were asked in. On paper, every street there is straight.';
    return [el('h3', '', w.name), el('p', 'dim', `${w.city}. It belonged to ${theirs(w.was)}.`), ...this.yours(w.star, 'You have a place of your own there. It has been left alone'), bar, el('p', '', text), w.press ? el('p', 'bad', `${cap(theirs(w.was))} will come for it in ${Math.max(1, Math.ceil((w.press - now) / 60))} minutes. You can go and defend it.`) : el('p'), el('div', 'rs-acts',
      ...(w.stage === 'taken' ? [this.btn('Send the settlers', 'The people who live there lose their homes. 20 merit, and money', () => { send(S, w); credit(c); c.deals.regard(w.was, -14); R.sway('launch', 2); this.tell(`The first ships have left for ${w.name}. They are singing`); }, may), this.btn('Send a few, and ask first', 'Nobody loses a home. 20 merit, no money. The Bureau may wonder', () => { send(S, w, true); credit(c); slip(c, 7); this.tell(`Four ships have left for ${w.name}. They will ask before they land`); }, may)] : []),
      ...(w.press ? [this.btn('Go and defend it', `Battle size ${Math.min(3, 1 + Math.floor(S.hate / 34))}`, () => { if (!s) return; const sys = generateSystem(s), f = callBattle(s, sys.civ, now, { b: w.was, size: Math.min(3, 1 + Math.floor(S.hate / 34)) as 1 }); if (!f) return; w.press = 0; c.keep(); this.dead = true; c.sheet.close(); c.travel(w.key, 'appear', s); c.say(`Hold ${w.name}`, 'They have come to take it back'); }, may)] : []),
      this.btn('Go there', 'And see what it is like', () => { if (!s) return; const f = battleAt(s, generateSystem(s).civ); if (f && !w.press) decide(f, s, DOMINION, 'town', true); /* Skirmishes at the border wait while somebody only comes to look: whoever wants it back says so first. */ this.dead = true; c.sheet.close(); c.travel(w.key, 'appear', s); }), this.btn('Give it back', `To ${theirs(w.was)}`, () => { giveBack(S, w, warHand(c)); c.deals.regard(w.was, 8); this.pick = {}; slip(c, 10); R.sway('palace', -3, 'A world has been given back.'); c.keep(); this.tell(`${w.name} has been given back. On paper it was lost`); }, this.on.may || R.end === 'usurped' ? null : 'For officers of the Bureau'), this.btn('Back', '', () => { this.pick = {}; }))];
  }
  dispose() { this.dead = true; }
}
