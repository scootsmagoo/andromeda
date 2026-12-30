import './wanted.css';
import type { Law } from '../game/law';
import { el } from './dom';

/** Five badges over the round map while a town is after somebody, and the dark when they are taken in. */
export class WantedView {
  readonly root = el('div', 'wanted');
  private pips = Array.from({ length: 5 }, () => el('i'));
  private note = el('span'); private bar = el('u'); private long = -1;
  private dark = el('div', 'wanted-dark');
  private was = ''; private shade = -1;
  constructor(parent: HTMLElement, private law: Law) {
    this.root.append(el('div', 'wanted-row', ...this.pips), this.note, this.bar); this.root.hidden = true; this.root.setAttribute('role', 'status');
    this.dark.hidden = true; parent.append(this.root, this.dark);
  }
  update() {
    const L = this.law, on = L.level > 0 && L.state !== 'arrest', state = on ? `${L.level}${L.state}${L.calls > 0}${L.away}${L.other}` : L.calls ? 'calls' : '';
    if (state !== this.was) {
      this.was = state; this.root.hidden = !state;
      this.pips.forEach((p, i) => { p.className = i < L.level ? 'on' : ''; }); this.root.dataset.state = on ? L.state : 'calls'; this.bar.hidden = !on || L.state === 'chase';
      this.note.textContent = !on ? 'Somebody is calling the police' : L.state === 'chase' ? 'They can see you' : L.state === 'search' ? (L.other ? 'They do not know this car' : L.away ? 'You are outside the search area' : 'They are searching this area') : L.away ? 'They do not know where you are' : 'Officers are on the way here';
      this.root.setAttribute('aria-label', on ? `Wanted, level ${L.level} of 5` : 'Not wanted yet');
    }
    // How long until they give it up.
    const n = Math.round(L.heat * 40) / 40; if (on && n !== this.long) { this.long = n; this.bar.style.setProperty('--left', `${n}`); }
    const d = Math.round(L.dark * 50) / 50; if (d !== this.shade) { this.shade = d; this.dark.hidden = d <= 0; this.dark.style.opacity = `${d}`; }
  }
  dispose() { this.root.remove(); this.dark.remove(); }
}
