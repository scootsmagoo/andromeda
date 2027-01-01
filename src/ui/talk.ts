import './talk.css';
import { el } from './dom';

export interface TalkOption { label: string; note?: string; /** Why it cannot be picked just now. */ off?: string; pick(): void }
export interface TalkView {
  name: string; title: string;
  /** Colour of their people. */
  css?: string;
  line: string;
  /** Over the air rather than across a counter. */
  radio?: boolean;
  options: TalkOption[];
}

/** Somebody saying something, and what can be said back. Picking an option never closes it: the option decides. */
export class Talk {
  readonly root: HTMLElement;
  private name = el('b');
  private title = el('span');
  private line = el('p', 'talk-line');
  private list = el('ol');
  private view: TalkView | null = null;

  constructor(parent: HTMLElement) {
    const wave = el('i', 'talk-wave', ...Array.from({ length: 14 }, (_, i) => { const b = el('s'); b.style.animationDelay = `${-((i * 0.37) % 1.1)}s`; return b; }));
    this.root = el('div', 'talk', el('header', '', el('i', 'talk-dot'), this.name, this.title, wave), this.line, this.list);
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.line.setAttribute('aria-live', 'polite');
    parent.append(this.root);
  }

  get isOpen() { return !!this.view; }
  /** Whoever else has something to bring up with somebody, whatever they were going to be asked: looked through whenever something is said, and put in before the last answer as far as there is room. */
  readonly more = new Set<(t: TalkView) => TalkOption[]>();

  /** Opens, or carries on with the next thing said. */
  open(t: TalkView) {
    for (const f of this.more) { const q = t.options.length < 9 ? f(t).slice(0, 9 - t.options.length) : []; if (q.length) t = { ...t, options: [...t.options.slice(0, -1), ...q, ...t.options.slice(-1)] }; }
    this.view = t;
    this.root.hidden = false;
    this.root.classList.toggle('radio', !!t.radio);
    this.root.style.setProperty('--who', t.css ?? 'var(--gold)');
    this.root.setAttribute('aria-label', t.radio ? `On the radio: ${t.name}` : `Talking to ${t.name}`);
    this.name.textContent = t.name;
    this.title.textContent = t.title;
    this.line.textContent = t.line;
    // A new line every time, so that the entrance plays again.
    this.line.style.animation = 'none';
    void this.line.offsetWidth;
    this.line.style.animation = '';
    this.list.replaceChildren(...t.options.slice(0, 9).map((o, i) => {
      const b = el('button', '', el('kbd', '', String(i + 1)), el('span', '', o.label), (o.off || o.note) && el('small', '', o.off || o.note));
      b.disabled = !!o.off;
      // Keys are the game's to hand out. A focused button would take Enter and Space for itself.
      b.onmousedown = (e) => e.preventDefault();
      b.onclick = () => this.choose(i);
      return el('li', '', b);
    }));
  }

  /** Picks an option, counted from 0. Nothing happens if there is no such option or it is off. */
  choose(i: number) {
    const o = this.view?.options[i];
    if (o && !o.off && i < 9) o.pick();
  }

  close() {
    this.view = null;
    this.root.hidden = true;
  }
}
