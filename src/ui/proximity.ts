import { el } from './dom';

const setText = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; };

/** Two brackets that close in as a wall does, and a word about it. */
export class Proximity {
  private word = el('b');
  private root = el('div', 'hud-wall', el('i'), this.word, el('i'));
  constructor(parent: HTMLElement) {
    const css = document.createElement('style');
    css.textContent = `.hud-wall{position:absolute;left:50%;top:31%;display:flex;gap:var(--gap,60px);align-items:center;transform:translate(-50%,-50%);opacity:0;transition:opacity .15s;pointer-events:none;color:#ffb35c;text-shadow:0 0 8px rgba(0,0,0,.6)}
.hud-wall b{font-weight:600;font-size:15px;letter-spacing:.04em;min-width:5em;text-align:center}
.hud-wall i{width:9px;height:30px;border:2px solid currentColor;border-right:0;filter:drop-shadow(0 0 5px rgba(0,0,0,.5))}.hud-wall i:last-child{transform:scaleX(-1)}
.hud-wall.now{color:#ff5a3c}`;
    document.head.append(css);
    parent.append(this.root);
  }
  /** `warn` is how soon something is ahead, `close` how near something is alongside, both 0 to 1. */
  set(warn: number, close: number) {
    const k = Math.max(warn > 0.35 ? warn : 0, close * 0.5), s = this.root.style;
    s.opacity = k > 0.12 ? String(Math.min(1, 0.35 + k)) : '0';
    if (k <= 0.12) return;
    setText(this.word, warn > 0.72 ? 'Turn away' : warn > 0.35 ? 'Wall ahead' : 'Close');
    this.root.classList.toggle('now', warn > 0.72);
    s.setProperty('--gap', `${Math.round(70 - 58 * k)}px`);
  }
}
