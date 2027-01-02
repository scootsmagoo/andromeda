import { PRESSED } from '../universe/plants';
import { el } from './dom';
import './pressed.css';

/** The book of pressed flowers: a page for each kind worth one, and the world it came from. A new one is put in by walking up to it and pressing E: see game/steads/layers/flora. */
export type Pressed = Partial<Record<string, string>>;
export function mendPressed(b: Pressed): Pressed { for (const k of Object.keys(b)) if (typeof b[k] !== 'string' || !b[k] || !PRESSED.some((p) => p.id === k)) delete b[k]; return b; }
/** Where it is kept, said once by the game. */
export const book: { from: () => unknown } = { from: () => null };
/** One flower drawn flat, from nothing but its name: so many petals, so long a stem. */
function drawn(id: string): string {
  let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; const r = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296; };
  const n = 4 + Math.floor(r() * 5), hue = Math.floor(r() * 360), len = 6 + r() * 5, wide = 2 + r() * 3, lean = -6 + r() * 12, x = 30 + lean, y = 20, ink = `hsl(${hue} 38% 52%)`, leaf = 'hsl(82 24% 40%)'; let s = `<path d="M30 74Q${30 - lean} 46 ${x} ${y}" fill="none" stroke="${leaf}" stroke-width="1.6"/>`;
  for (let k = 0; k < 2 + Math.floor(r() * 3); k++) { const ly = 62 - k * 10, d = k % 2 ? 1 : -1, l = 9 + r() * 9; s += `<path d="M${30 - lean * 0.2} ${ly}q${d * l * 0.5} ${-7 - r() * 4} ${d * l} ${-3}q${-d * l * 0.4} 5 ${-d * l} 3z" fill="${leaf}" opacity=".85"/>`; }
  for (let k = 0; k < n; k++) s += `<ellipse cx="${x}" cy="${y - len * 0.62}" rx="${wide}" ry="${len * 0.62}" fill="${ink}" opacity=".82" transform="rotate(${(k * 360) / n + r() * 9} ${x} ${y})"/>`;
  return `<svg viewBox="0 0 60 78" aria-hidden="true">${s}<circle cx="${x}" cy="${y}" r="2.4" fill="hsl(44 50% 46%)"/></svg>`;
}
export function pressedPage(): HTMLElement[] {
  const raw = book.from(), got = (typeof raw === 'object' && raw ? raw : {}) as Pressed, have = PRESSED.filter((p) => typeof got[p.id] === 'string');
  return [el('h3', '', 'Pressed flowers', el('em', '', `${have.length} of ${PRESSED.length}`)), have.length ? el('div', 'pressed', ...have.map((p) => { const pic = el('span', 'pressed-pic'); pic.innerHTML = drawn(p.id); return el('article', '', pic, el('div', '', el('b', '', p.name), el('span', '', p.press!), el('small', '', got[p.id]!))); })) : el('p', 'desk-empty', 'The book is empty. Walk up to a flower you have not seen before and press E.')];
}
