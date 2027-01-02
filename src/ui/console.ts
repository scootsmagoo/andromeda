import './console.css';
import { el } from './dom';

export interface ConsoleHooks {
  /** One line, as typed. What comes back is printed; a tab in it makes two columns. */
  run(line: string): string[];
  complete(start: string): string[];
  close(): void;
  blip(): void;
}

const MOST = 200;

/** A line to type into, over whatever the game was showing. Opened and closed with the key under Escape. */
export class Console {
  readonly root: HTMLElement;
  isOpen = false;
  private out = el('ol');
  private line = el('input');
  private ghost = el('span', 'cheat-ghost');
  private past: string[] = [];
  private at = 0;
  private met = false;

  constructor(parent: HTMLElement, private on: ConsoleHooks) {
    const i = this.line;
    i.type = 'text'; i.spellcheck = false; i.autocomplete = 'off'; i.maxLength = 80;
    i.setAttribute('aria-label', 'Command');
    i.setAttribute('autocapitalize', 'off');
    this.out.setAttribute('aria-live', 'polite');
    this.out.tabIndex = 0;
    this.root = el('section', 'cheat', this.out, el('label', '', el('b', '', '>'), el('span', 'cheat-line', this.ghost, i)));
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Console');
    // Before anybody else hears it: nothing typed here is meant for the ship.
    addEventListener('keydown', (e) => { if (this.isOpen) this.key(e); }, true);
    i.oninput = () => this.hint();
    parent.append(this.root);
  }

  open() {
    this.isOpen = true;
    this.root.hidden = false;
    this.line.value = '';
    this.at = this.past.length;
    this.hint();
    if (!this.met) this.print(['Type a cheat and press Enter. Type help for the list. ~ closes this.']);
    this.met = true;
    this.line.focus();
    this.out.scrollTop = this.out.scrollHeight;
  }
  close() {
    this.isOpen = false;
    this.root.hidden = true;
    this.line.blur();
  }
  print(lines: string[], cls = '') {
    for (const t of lines) { const [a, b] = t.split('\t'); this.out.append(b === undefined ? el('li', cls, a!) : el('li', 'two', el('b', '', a!), el('span', '', b))); }
    while (this.out.children.length > MOST) this.out.firstChild!.remove();
    this.out.scrollTop = this.out.scrollHeight;
  }

  private key(e: KeyboardEvent) {
    e.stopImmediatePropagation();
    const i = this.line;
    if (isTilde(e) || e.code === 'Escape') { e.preventDefault(); if (!e.repeat) this.on.close(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault();
      const t = i.value.trim();
      if (!t || e.repeat) return;
      if (this.past.at(-1) !== t) this.past.push(t);
      this.at = this.past.length;
      i.value = '';
      this.print([`> ${t}`], 'said');
      if (t === 'clear') this.out.replaceChildren(); else this.print(this.on.run(t));
      this.on.blip();
    } else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      e.preventDefault();
      this.at = Math.max(0, Math.min(this.past.length, this.at + (e.code === 'ArrowUp' ? -1 : 1)));
      i.value = this.past[this.at] ?? '';
      i.setSelectionRange(i.value.length, i.value.length);
    } else if (e.code === 'Tab') {
      e.preventDefault();
      const all = this.on.complete(i.value);
      if (all.length === 1) i.value = all[0]!; else if (all.length) this.print([all.join('  ')]);
    } else if (e.target !== i && e.key.length === 1) i.focus();
    this.hint();
  }
  /** The rest of the word, faintly, when there is only one thing it could be. */
  private hint() {
    const v = this.line.value, all = this.on.complete(v);
    this.ghost.textContent = all.length === 1 && all[0]!.startsWith(v) ? all[0]! : '';
  }
}
/** The key left of 1, whatever is printed on it, or a tilde from wherever the layout keeps one. */
export const isTilde = (e: KeyboardEvent) => e.code === 'Backquote' || e.key === '~';
