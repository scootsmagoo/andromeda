import './dial.css';
import { el } from './dom';

/** A bar with a mark on it and a place for the mark to be. Up only while something is being played: see game/towns/enclave-customs.ts. */
export class Dial {
  private zone = el('i'); private mark = el('u'); private bar = el('div', '', this.zone, this.mark); private name = el('b'); private sub = el('span'); private pips = el('p');
  private root = el('div', 'dial', this.name, this.bar, this.sub, this.pips);
  private was = '';
  constructor(parent: HTMLElement = document.body) { parent.append(this.root); }
  /** `at` and `zone` run from 0 to 1. `marks`: one letter each, y for right, n for wrong, anything else for still to come. */
  show(o: { name: string; sub?: string; at?: number; zone?: readonly [number, number] | null; marks?: string }) {
    this.root.classList.add('on');
    if (this.name.textContent !== o.name) this.name.textContent = o.name;
    if (this.sub.textContent !== (o.sub ?? '')) this.sub.textContent = o.sub ?? '';
    this.bar.hidden = o.at === undefined;
    if (o.at !== undefined) this.mark.style.left = `${(Math.min(1, Math.max(0, o.at)) * 100).toFixed(1)}%`;
    this.zone.hidden = !o.zone;
    if (o.zone) { this.zone.style.left = `${(o.zone[0] * 100).toFixed(1)}%`; this.zone.style.width = `${((o.zone[1] - o.zone[0]) * 100).toFixed(1)}%`; }
    const m = o.marks ?? '';
    if (m !== this.was) { this.was = m; this.pips.replaceChildren(...[...m].map((c) => el('em', c === 'y' ? 'yes' : c === 'n' ? 'no' : ''))); }
  }
  hide() { this.root.classList.remove('on'); }
  dispose() { this.root.remove(); }
}
