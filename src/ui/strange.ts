import './strange.css';
import type { StrangeId } from '../universe/strange';
import { STRANGE_BY } from '../universe/strange';
import { KEY_NAME, PICK_KEY, USE_KEY, isGear, tool, type ToolId } from '../game/strange/powers';
import { el } from './dom';
import { pictogram } from './glyphs';

const NS = 'http://www.w3.org/2000/svg', TURN = 2 * Math.PI * 20;
const svg = (tag: string, at: Record<string, string | number>, ...kids: SVGElement[]) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, String(v)); e.append(...kids); return e as SVGElement; };
const setText = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; };
const key = (k: string, does: string) => el('span', '', el('kbd', '', k), does);

/** How things stand with one power, or one piece of gear. */
export interface GiftState { id: ToolId; /** 0 just used to 1 ready. */ full: number; /** Seconds to go, while it is charging. */ wait: number; /** Seconds left of it, while it is at work. */ left: number; /** 0 to 1 of it left, for whatever cannot say how many seconds that is, or for the dial. */ part?: number; /** Why it cannot be used just now. */ off: string | null }
/** One page of the row. */
export interface Bank { name: string; ids: ToolId[] }
export interface Whither { id: StrangeId; note: string }

/** A picture of a power with a ring round it that fills as it charges. */
class Dial {
  readonly root: HTMLElement; private arc = svg('circle', { cx: 22, cy: 22, r: 20, 'stroke-dasharray': TURN }); private was = -1; private ready = true;
  constructor(id: ToolId) { this.root = el('div', 'gift-dial'); this.root.style.setProperty('--c', tool(id).css); this.root.append(svg('svg', { class: 'ring', viewBox: '0 0 44 44' }, svg('circle', { cx: 22, cy: 22, r: 20 }), this.arc) as unknown as Node, pictogram(tool(id).icon)); }
  /** Filling as it charges, or running out while it is at work. */
  show(s: GiftState) { const on = s.left > 0 || !!s.part; this.root.classList.toggle('works', on); if (on) { this.set(s.part ?? 1, false); } else this.set(s.full); }
  private set(k: number, idle = true) { const r = Math.round(k * 200) / 200; if ((idle ? r : r + 2) === this.was) return; this.was = idle ? r : r + 2; this.arc.setAttribute('stroke-dashoffset', String(TURN * (1 - r))); const now = idle && k >= 1; this.root.classList.toggle('gift-wait', idle && !now); if (now !== this.ready) { this.ready = now; this.root.classList.toggle('ready', now); } }
}

/** What the player sees of their powers: the one in hand, the row to pick from, where the staff key may lead, and the moment a new one is theirs. */
export class GiftHud {
  private chip = el('div', 'gift-chip'); private name = el('b'); private note = el('span'); private dial: Dial | null = null; private of: ToolId | null = null;
  private row = el('div', 'gift-row'); private slots: { id: ToolId; li: HTMLElement; dial: Dial }[] = []; private built = ''; private say = el('p', 'gift-say');
  private won = el('div', 'gift-won'); private timer = 0;
  private watch = el('div', 'gift-watch'); private hands: SVGElement[] = [];
  constructor(parent: HTMLElement) {
    this.chip.append(el('div', '', this.name, this.note)); parent.append(this.watch, this.chip, this.row, this.won);
    // The face of it: hours, and two hands that will be going the wrong way.
    const ticks = Array.from({ length: 60 }, (_, i) => svg('line', { x1: 100, x2: 100, y1: 8, y2: i % 5 ? 12 : 19, stroke: '#ffe2b8', 'stroke-width': i % 5 ? 0.7 : 1.8, transform: `rotate(${i * 6} 100 100)` }));
    this.hands = [svg('path', { d: 'M100 108 98.3 100 100 46 101.7 100z', fill: '#ffe2b8' }), svg('path', { d: 'M100 112 98.9 100 100 20 101.1 100z', fill: '#ffb27a' })];
    this.watch.append(svg('svg', { viewBox: '0 0 200 200' }, svg('circle', { cx: 100, cy: 100, r: 96, fill: 'none', stroke: '#ffe2b8', 'stroke-width': 1.6 }), svg('circle', { cx: 100, cy: 100, r: 3, fill: '#ffe2b8' }), ...ticks, ...this.hands) as unknown as Node);
  }
  /** The one in hand, or null for none. */
  hold(s: GiftState | null) {
    this.chip.classList.toggle('on', !!s); if (!s) return;
    if (this.of !== s.id) { this.of = s.id; this.dial?.root.remove(); this.dial = new Dial(s.id); this.chip.append(this.dial.root); }
    this.dial!.show(s); setText(this.name, tool(s.id).name);
    setText(this.note, s.left > 0 ? `Working: ${Math.ceil(s.left)} s` : s.part ? 'Working' : s.wait > 0 ? `Ready in ${Math.ceil(s.wait)} s` : s.off ? s.off : `Press ${KEY_NAME[USE_KEY]}`);
  }
  /** `all` is one page of what there is; `banks` names the pages, when there is more than one. */
  pick(all: readonly GiftState[] | null, sel: ToolId | null, banks: readonly Bank[] = [], at = 0) {
    this.row.classList.toggle('on', !!all); if (!all) { this.built = this.built === 'places' ? '' : this.built; return; }
    const k = `${all.map((s) => s.id).join()}|${banks.length}`;
    if (this.built !== k) {
      this.built = k; this.slots = all.map((s, i) => { const dial = new Dial(s.id), li = el('li', '', el('kbd', '', String(i + 1)), dial.root, tool(s.id).name.replace(/^The /, '').replace(/^./, (c) => c.toUpperCase())); li.style.setProperty('--c', tool(s.id).css); return { id: s.id, li, dial }; });
      this.row.replaceChildren(...(banks.length > 1 ? [el('div', 'gift-banks', ...banks.map((b, i) => el('b', i === at ? 'on' : '', b.name)))] : []), el('ol', '', ...this.slots.map((s) => s.li)), this.say, el('div', 'gift-keys', key(this.slots.length > 1 ? `1 to ${this.slots.length}` : '1', 'Choose'), ...(banks.length > 1 ? [key('0', 'Next page')] : []), key(KEY_NAME[USE_KEY], 'Use it'), key(KEY_NAME[PICK_KEY], 'Close')));
    }
    all.forEach((s, i) => { const q = this.slots[i]!; q.dial.show(s); q.li.classList.toggle('sel', s.id === sel); q.li.classList.toggle('no', !!s.off); });
    const s = all.find((q) => q.id === sel); if (s) { const T = tool(s.id), why = s.left > 0 ? `Working for another ${Math.ceil(s.left)} seconds.` : s.part ? 'Working now.' : s.wait > 0 ? `Ready in ${Math.ceil(s.wait)} seconds.` : s.off ? `${s.off}.` : ''; const t = `${T.does}|${why}`; if (this.say.dataset.t !== t) { this.say.dataset.t = t; this.say.replaceChildren(`${T.does} `, ...(why ? [el('em', '', why)] : [])); } }
  }
  /** Where the staff key could lead. */
  places(all: readonly Whither[] | null, sel: number) {
    this.row.classList.toggle('on', !!all); if (!all) { this.built = ''; return; }
    if (this.built !== 'places') { this.built = 'places'; this.row.replaceChildren(el('p', 'gift-say', 'Where should the door lead?'), el('ol', 'gift-places', ...all.map((w, i) => { const li = el('li', '', el('kbd', '', String(i + 1)), pictogram(w.id), el('span', '', STRANGE_BY[w.id].name, el('small', '', w.note))); li.style.setProperty('--c', STRANGE_BY[w.id].css); return li; })), el('div', 'gift-keys', key('1 to 9', 'Open a door'), key(KEY_NAME[USE_KEY], 'Open the marked one'), key(KEY_NAME[PICK_KEY], 'Never mind'))); }
    this.row.querySelectorAll('.gift-places li').forEach((li, i) => li.classList.toggle('sel', i === sel));
  }
  /** A new one. */
  win(id: ToolId, first: boolean) {
    const p = tool(id), medal = el('div', 'gift-medal', pictogram(p.icon)); this.won.style.setProperty('--c', p.css);
    this.won.replaceChildren(medal, el('b', '', `${p.name} is yours`), el('p', '', p.does, p.foot && p.ship ? '' : p.foot ? ' It works on foot.' : isGear(id) ? ' It is fitted to your ship and works anywhere out in space.' : ' It works in your ship, out in space.'), el('div', 'k', key(KEY_NAME[USE_KEY], 'Use it'), key(KEY_NAME[PICK_KEY], first ? 'See what you have' : 'Choose another')));
    this.won.classList.add('on'); clearTimeout(this.timer); this.timer = window.setTimeout(() => this.won.classList.remove('on'), 10_000);
  }
  /** Time going backwards: 0 for not, and how far it has got, 0 to 1. */
  rewind(k: number, far: number, canvas: HTMLElement) {
    const on = k > 0.001, s = this.watch.style; s.opacity = on ? k.toFixed(2) : '0'; canvas.style.filter = on ? `sepia(${(0.75 * k).toFixed(2)}) saturate(${(1 - 0.35 * k).toFixed(2)}) contrast(${(1 + 0.18 * k).toFixed(2)}) blur(${(0.8 * k * Math.sin(Math.PI * far)).toFixed(1)}px)` : '';
    if (on) { this.hands[1]!.setAttribute('transform', `rotate(${(-far * 2880).toFixed(1)} 100 100)`); this.hands[0]!.setAttribute('transform', `rotate(${(130 - far * 240).toFixed(1)} 100 100)`); }
  }
  dispose() { clearTimeout(this.timer); for (const e of [this.chip, this.row, this.won, this.watch]) e.remove(); }
}
