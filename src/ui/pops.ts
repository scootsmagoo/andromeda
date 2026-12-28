import { ITEM } from '../universe/items';
import { el } from './dom';
import { icon } from './icons';
import './mining.css';

/** "+3 Titanium", and a moment later "+5 Titanium": what has just gone into the pack, beside where the player is looking. */
class Pops {
  private root: HTMLElement | null = null;
  private rows = new Map<string, { n: number; e: HTMLElement; b: HTMLElement; off: number }>();
  add(id: string, n: number) {
    if (typeof document === 'undefined') return;
    const hud = document.querySelector('.hud');
    if (!hud) return;
    if (!this.root?.isConnected) { this.rows.clear(); hud.append((this.root = el('div', 'pops'))); }
    let r = this.rows.get(id);
    if (!r) {
      const b = el('b');
      this.rows.set(id, (r = { n: 0, b, e: el('div', 'pop', icon(id), b, el('span', '', ITEM[id]?.name ?? id)), off: 0 }));
      this.root.append(r.e);
      if (this.rows.size > 5) { const [k, old] = [...this.rows][0]!; clearTimeout(old.off); old.e.remove(); this.rows.delete(k); }
    }
    const row = r;
    row.n += n; row.b.textContent = `+${row.n}`;
    row.e.classList.remove('hop'); void row.e.offsetWidth; row.e.classList.add('hop');
    clearTimeout(row.off);
    row.off = window.setTimeout(() => { row.e.classList.add('gone'); this.rows.delete(id); setTimeout(() => row.e.remove(), 450); }, 2600);
  }
}
export const pops = new Pops();
