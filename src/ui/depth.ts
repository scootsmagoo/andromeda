import { el } from './dom';

const setText = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; };
/** How far down, against how far down is wise: a line with a mark on it that goes the way the diver goes. */
export class DepthGauge {
  private mark = el('i'); private limit = el('u'); private n = el('b'); private sub = el('span'); private rail = el('div', '', this.limit, this.mark);
  private root = el('div', 'hud-depth', this.rail, el('p', '', this.n, this.sub));
  constructor() {
    const css = document.createElement('style');
    css.textContent = `.hud-depth{position:absolute;right:24px;top:46%;flex-direction:row-reverse;height:min(34vh,260px);transform:translateY(-50%);display:flex;gap:12px;opacity:0;transition:opacity .4s;pointer-events:none;color:#dff4f6;text-shadow:0 0 8px rgba(0,20,30,.7)}
.hud-depth.on{opacity:1}.hud-depth>div{position:relative;width:14px;height:100%;background:repeating-linear-gradient(to bottom,rgba(223,244,246,.55) 0 1px,transparent 1px 10%) right/7px 100% no-repeat;border-right:1px solid rgba(223,244,246,.7)}
.hud-depth i{position:absolute;right:-4px;top:0;width:15px;height:3px;margin-top:-1px;background:currentColor;border-radius:2px;box-shadow:0 0 8px rgba(0,20,30,.8);will-change:transform}
.hud-depth u{position:absolute;right:-3px;left:0;height:0;border-top:2px dashed #ff8a5c}.hud-depth p{margin:0;align-self:center;display:flex;flex-direction:column;text-align:right}
.hud-depth b{font-size:26px;font-weight:500;line-height:1}.hud-depth span{font-size:13px;opacity:.75;margin-top:4px;max-width:9em}
.hud-depth.warn{color:#ffd27a}.hud-depth.bad{color:#ff7a5a}.hud-depth.bad b{animation:hud-depth-b .5s infinite alternate}@keyframes hud-depth-b{to{opacity:.45}}`;
    document.head.append(css);
  }
  /** Metres down, or null in the dry; what the hull was made for, and how it is taking it: 0 well, 1 creaking, 2 badly. */
  set(m: number | null, rated: number, state: 0 | 1 | 2, note = '') {
    const home = document.querySelector('.hud');
    if (home && this.root.parentElement !== home) home.append(this.root);
    this.root.classList.toggle('on', m !== null);
    if (m === null) return;
    const all = rated * 1.35, h = this.rail.clientHeight || 200;
    this.root.classList.toggle('warn', state === 1); this.root.classList.toggle('bad', state === 2);
    setText(this.n, `${m < 10 ? m.toFixed(1) : Math.round(m)} m`); setText(this.sub, note);
    this.mark.style.transform = `translateY(${(Math.min(1, m / all) * h).toFixed(1)}px)`; this.limit.style.top = `${(100 / 1.35).toFixed(1)}%`;
  }
  dispose() { this.root.remove(); }
}
