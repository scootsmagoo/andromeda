import { span } from './well';

const el = (css: string, text = '') => { const e = document.createElement('div'); e.style.cssText = css; e.textContent = text; return e; };
/** Two clocks, and how much burn and heat there is. Only while they matter. */
export class Dials {
  private root = el('position:absolute;right:24px;top:218px;width:158px;box-sizing:border-box;padding:9px 13px 12px;background:rgb(14 13 18 / .72);border-radius:4px;pointer-events:none;transition:opacity .4s;opacity:0;font-size:14px;line-height:1.3;text-shadow:0 1px 6px #000'); private mine = el('font-size:19px;font-weight:600'); private theirs = el('font-size:19px;font-weight:600;color:#a9c2ff'); private burn; private hot; private last = '';
  constructor() {
    const row = (label: string, v: HTMLElement) => { const r = el('margin-bottom:4px'); r.append(el('color:rgb(243 238 230 / .66)', label), v); return r; }, bar = (label: string, css: string) => { const r = el('margin-top:7px'), t = el('height:4px;margin-top:3px;background:rgb(243 238 230 / .18);border-radius:2px;overflow:hidden'), f = el(`height:100%;width:100%;transform-origin:left;background:${css}`), n = el('color:rgb(243 238 230 / .66)', label); t.append(f); r.append(n, t); return { r, f, n }; };
    this.burn = bar('Burn', '#ffb060'); this.hot = bar('Heat', '#ff5a3c'); this.root.append(row('Your clock', this.mine), row('Outside', this.theirs), this.burn.r, this.hot.r); document.querySelector('.hud')?.append(this.root);
  }
  /** `own` and `out` seconds since the slope was entered, `burn` 0 to 1 of a tank, or over, `on` whether to show it. */
  set(on: boolean, own: number, out: number, burn: number, heat: number) {
    this.root.style.opacity = on ? '1' : '0'; if (!on) return;
    const a = `${Math.floor(own / 60)}:${String(Math.floor(own % 60)).padStart(2, '0')}`, b = out < 0 ? `${span(-out)} ago` : out < 90 ? `${Math.floor(out / 60)}:${String(Math.floor(out % 60)).padStart(2, '0')}` : span(out), k = a + b; if (k !== this.last) { this.last = k; this.mine.textContent = a; this.theirs.textContent = b; }
    this.burn.f.style.transform = `scaleX(${Math.min(1, burn).toFixed(3)})`; this.burn.f.style.background = burn > 1.02 ? '#fff0c8' : '#ffb060'; this.hot.f.style.transform = `scaleX(${Math.min(1, heat).toFixed(3)})`; this.hot.r.style.opacity = heat > 0.02 ? '1' : '0.35';
  }
  dispose() { this.root.remove(); }
}
