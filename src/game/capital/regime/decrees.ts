import '../../../ui/desk.css';
import './page.css';
import { el } from '../../../ui/dom';
import type { Ctx } from '../../field';
import { reignOf } from '../reign';
import { regimeOf } from './office';

/** What can be had by writing it down. Each is seen in the streets (life.ts) as soon as one goes out. `tired` is what it has come to, later on. */
export interface Law { id: string; name: string; what: string; tired: string }
export const LAWS: readonly Law[] = [
  { id: 'cheer', name: 'Everybody is to be pleased to see me', what: 'A crowd wherever you go, and it cheers.', tired: 'A crowd wherever you go. It has done this before.' },
  { id: 'paper', name: 'Confetti', what: 'It falls wherever you walk.', tired: 'It falls wherever you walk. Somebody sweeps behind you.' },
  { id: 'statue', name: 'A statue of me on every corner', what: 'You, in stone, pointing at something.', tired: 'They point at one another, mostly.' },
  { id: 'lights', name: 'The lights are to salute', what: 'Searchlights over you, after dark.', tired: 'You have begun to sleep badly.' },
  { id: 'yes', name: 'Nobody is to say no', what: 'People agree with whatever you were going to say.', tired: 'You asked somebody the way, and they said yes.' },
  { id: 'moon', name: 'The moons are to be polished', what: 'And your name is on the middle one.', tired: 'One cannot read it from here.' },
];
/** From here on it is less fun than it was. */
export const PALL = 7, STALE = 14;
export class DecreesPage {
  readonly el: HTMLElement; private box = el('div', 'rs-laws'); private said = el('p', 'desk-news');
  constructor(private c: Ctx, close: () => void) {
    const shut = el('button', '', 'Close'); shut.type = 'button'; shut.onclick = () => { c.audio.blip(); close(); }; this.said.setAttribute('role', 'status'); this.el = el('section', 'desk rs', el('div', 'desk-box', el('header', '', el('h2', '', 'Decrees'), shut), this.said, this.box)); this.el.setAttribute('role', 'dialog'); this.el.setAttribute('aria-label', 'Decrees'); this.draw();
  }
  private draw() {
    const c = this.c, s = regimeOf(c), dull = s.decreed >= PALL; this.box.replaceChildren(...LAWS.map((l) => { const on = s.laws.includes(l.id), b = el('button', '', el('b', '', l.name), el('span', '', dull && on ? l.tired : l.what), el('span', '', on ? 'In force' : 'Not in force')); b.type = 'button'; b.setAttribute('aria-pressed', String(on)); b.onclick = () => { s.laws = on ? s.laws.filter((q) => q !== l.id) : [...s.laws, l.id]; s.decreed++; c.audio.blip(); c.keep(); this.said.textContent = s.decreed >= STALE ? 'It has been done. Nobody looked up' : on ? 'They have stopped' : 'So it is written. Go outside and look'; this.draw(); }; return b; }));
    if (s.decreed >= PALL) { const b = el('button', '', el('b', '', 'Nobody is to sit here any more'), el('span', '', 'You too. The city holds an election, the worlds go back, and you walk home like everybody else.'), el('span', '', 'This cannot be undone')); b.type = 'button'; b.onclick = () => { const R = reignOf(c); s.laws = []; c.keep(); R.over('free'); c.sheet.close(); c.audio.confirm(); c.announce('The chair is empty', 'You wrote one last thing down, and put the cap back on the pen', 9); c.leave(); }; this.box.append(b); }
  }
  dispose() { /* Nothing is kept running. */ }
}
