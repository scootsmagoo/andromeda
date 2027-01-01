const el = (css: string, text = '') => { const e = document.createElement('div'); e.style.cssText = css; e.textContent = text; return e; };
export const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
export const ORD = ['', '1st', '2nd', '3rd', '4th'] as const;
/** The score, and what the last thing was worth. Only on the water. */
export class RideHud {
  private root = el('position:absolute;left:36px;top:35%;pointer-events:none;transition:opacity .35s;opacity:0;font-size:15px;line-height:1.3;text-shadow:0 1px 8px #000'); private score = el('font-size:38px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.05'); private mult = el('font-size:19px;font-weight:600;color:#8fe9ff;min-height:1.3em'); private line = el('color:rgb(243 238 230 / .8);font-variant-numeric:tabular-nums'); private best = el('color:rgb(243 238 230 / .66)');
  private pop = el('position:absolute;left:50%;top:27%;transform:translate(-50%,0);text-align:center;pointer-events:none;opacity:0;font-size:30px;font-weight:700;text-shadow:0 2px 14px #000;white-space:nowrap'); private what = el(''); private pts = el('font-size:20px;font-weight:600;color:#8fe9ff'); private t = 0; private last = ''; private shown = 0;
  constructor() { this.root.append(this.score, this.mult, this.line, this.best); this.pop.append(this.what, this.pts); document.querySelector('.hud')?.append(this.root, this.pop); }
  /** Something worth points, or worth saying in large letters. */
  flash(what: string, pts = '', secs = 1.7, css = '#fff') { this.what.textContent = what; this.what.style.color = css; this.pts.textContent = pts; this.t = secs; }
  update(dt: number, on: boolean, score: number, mult: number, line: string, best: string) {
    this.root.style.opacity = on ? '1' : '0'; this.t -= dt; const k = Math.max(0, Math.min(1, this.t * 3)); this.pop.style.opacity = k.toFixed(2); this.pop.style.transform = `translate(-50%,${((1 - k) * -14).toFixed(1)}px)`; if (!on) { this.shown = score; return; }
    this.shown += (score - this.shown) * Math.min(1, dt * 9); if (score - this.shown < 1) this.shown = score; const s = Math.round(this.shown).toLocaleString('en-GB'), key = s + mult + line + best; if (key === this.last) return; this.last = key; this.score.textContent = s; this.mult.textContent = mult > 1 ? `×${mult}` : ''; this.line.textContent = line; this.best.textContent = best;
  }
  dispose() { this.root.remove(); this.pop.remove(); }
}
