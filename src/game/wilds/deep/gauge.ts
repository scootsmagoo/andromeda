import { el } from '../../../ui/dom';

const set = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; };
const CSS = `.hud-deep{position:absolute;right:26px;top:56%;height:min(40vh,320px);transform:translateY(-50%);display:flex;flex-direction:row-reverse;gap:14px;opacity:0;transition:opacity .5s;pointer-events:none;color:#fff3e2;text-shadow:0 0 8px rgba(0,0,0,.75)}
.hud-deep.on{opacity:1}.hud-deep>div{position:relative;width:16px;height:100%;border-right:1px solid rgba(255,243,226,.8);background:repeating-linear-gradient(to bottom,rgba(255,243,226,.6) 0 1px,transparent 1px 8.3333%) right/8px 100% no-repeat}
.hud-deep s{position:absolute;right:0;bottom:0;width:7px;background:linear-gradient(to bottom,rgba(255,110,70,.25),rgba(255,70,40,.75))}
.hud-deep u{position:absolute;right:-4px;width:22px;height:0;border-top:2px solid #ff8a5c}.hud-deep i{position:absolute;right:-6px;top:0;width:20px;height:4px;margin-top:-2px;border-radius:2px;background:currentColor;box-shadow:0 0 9px rgba(0,0,0,.9);will-change:transform}
.hud-deep p{margin:0;align-self:flex-start;text-align:right;display:flex;flex-direction:column;align-items:flex-end}.hud-deep b{font-size:27px;font-weight:500;line-height:1;font-variant-numeric:tabular-nums}.hud-deep span{font-size:13px;opacity:.82;margin-top:5px}
.hud-deep em{position:relative;display:block;width:104px;height:6px;margin-top:9px;border-radius:3px;background:rgba(255,243,226,.22);overflow:hidden}.hud-deep em::after{content:'';position:absolute;inset:0;border-radius:3px;background:currentColor;transform-origin:left;transform:scaleX(var(--k,0))}
.hud-deep small{font-size:12px;opacity:.85;margin-top:5px;letter-spacing:.02em}.hud-deep .cells{display:flex;gap:4px;margin-top:9px}.hud-deep .cells>q{quotes:none;position:relative;display:block;width:22px;height:9px;border:1px solid rgba(255,243,226,.7);border-radius:3px;overflow:hidden}.hud-deep .cells>q::before{content:'';position:absolute;inset:0;background:#8ff0d2;transform-origin:left;transform:scaleX(var(--k,0));transition:transform .2s}
.hud-deep.warn{color:#ffd27a}.hud-deep.bad{color:#ff8164}.hud-deep.bad em{animation:hud-deep-b .45s infinite alternate}@keyframes hud-deep-b{to{opacity:.4}}`;

/** How far down it is, how far is wise, how tired the hull has got, and what is in its cells. */
export class Gauge {
  private css = document.createElement('style'); private mark = el('i'); private line = el('u'); private red = el('s'); private n = el('b'); private name = el('span'); private bar = el('em'); private note = el('small'); private cells = [0, 1, 2, 3].map(() => el('q')); private rail = el('div', '', this.red, this.line, this.mark);
  private root = el('div', 'hud-deep', this.rail, el('p', '', this.n, this.name, this.bar, this.note, el('div', 'cells', ...this.cells)));
  constructor(private most: number) { this.css.textContent = CSS; document.head.append(this.css); this.root.setAttribute('aria-hidden', 'true'); }
  set(on: boolean, km: number, rate: number, tired: number, layer: string, note: string, cells: number) {
    const home = document.querySelector('.hud'); if (home && this.root.parentElement !== home) home.append(this.root);
    this.root.classList.toggle('on', on); if (!on) return; const h = this.rail.clientHeight || 260, over = km > rate;
    this.root.classList.toggle('warn', (over || tired > 0.4) && tired < 0.75); this.root.classList.toggle('bad', tired >= 0.75);
    set(this.n, `${km < 0 ? '+' : ''}${Math.abs(km).toFixed(1)} km`); set(this.name, layer); set(this.note, note); this.bar.style.setProperty('--k', tired.toFixed(3));
    this.mark.style.transform = `translateY(${(Math.min(1, Math.max(0, km / this.most)) * h).toFixed(1)}px)`; const at = `${(Math.min(1, rate / this.most) * 100).toFixed(1)}%`; this.line.style.top = at; this.red.style.top = at;
    this.cells.forEach((c, i) => c.style.setProperty('--k', Math.min(1, Math.max(0, cells - i)).toFixed(3)));
  }
  dispose() { this.root.remove(); this.css.remove(); }
}
