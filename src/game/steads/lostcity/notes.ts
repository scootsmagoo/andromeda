import { carve } from '../../../render/steads/lostcity-art';
import type { Folk } from '../../../universe/lostcity-tongue';

/** A page of the player’s own notes, at the edge of the screen while there is something here to read: the signs of one people and what is known of each. */
export class Notes {
  private root: HTMLElement | null = null; private was = ''; private timer = 0;
  constructor(private folk: Folk) {}
  private build() {
    const r = this.root = document.createElement('section'); r.setAttribute('aria-label', `Signs of ${this.folk.name}`); r.className = 'lc-notes';
    r.style.cssText = 'position:fixed;left:22px;top:50%;transform:translateY(-58%);width:214px;padding:12px 14px;pointer-events:none;z-index:6;color:#efe6d2;background:rgba(14,12,10,.72);border:1px solid rgba(239,230,210,.2);border-radius:6px;font:13px/1.35 inherit;opacity:0;transition:opacity .25s'; document.body.append(r); return r;
  }
  /** `what` is what to call each sign, or null for one that cannot be read; `ask` is the question on the door; `row` its signs. Null hides it. */
  show(v: { what: (string | null)[]; ask?: string; row?: readonly number[] } | null) {
    if (!v) { if (this.root) { this.root.style.opacity = '0'; } this.was = ''; return; } const key = JSON.stringify(v), r = this.root ?? this.build(); r.style.opacity = '1'; if (key === this.was) return; this.was = key; r.replaceChildren();
    const txt = (tag: string, s: string, css: string) => { const e = document.createElement(tag); e.textContent = s; e.style.cssText = css; return e; }, glyph = (i: number, px: number, on: boolean) => { const c = document.createElement('canvas'); c.width = c.height = 72; c.style.cssText = `width:${px}px;height:${px}px;flex:none`; const g = c.getContext('2d'); if (g) { g.translate(36, 36); g.strokeStyle = g.fillStyle = on ? '#ffd98a' : '#a89f8c'; carve(g, this.folk.id, i, 62, 0.16); } return c; };
    r.append(txt('h3', `Signs of ${this.folk.name}`, 'margin:0 0 8px;font-size:13px;font-weight:600;letter-spacing:.02em')); if (v.ask) { const d = document.createElement('div'); d.style.cssText = 'padding:0 0 10px;margin:0 0 9px;border-bottom:1px solid rgba(239,230,210,.18)'; if (v.row) { const q = document.createElement('div'); q.style.cssText = 'display:flex;gap:7px;margin:0 0 6px'; for (const i of v.row) q.append(glyph(i, 32, !!v.what[i])); d.append(q); } d.append(txt('p', v.ask, 'margin:0')); r.append(d); }
    const l = document.createElement('div'); l.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:7px 8px'; v.what.forEach((w, i) => { const e = document.createElement('div'); e.style.cssText = `display:flex;align-items:center;gap:6px;opacity:${w ? 1 : 0.55}`; e.append(glyph(i, 26, !!w), txt('span', w ?? 'not read yet', 'font-size:12px;line-height:1.15')); l.append(e); }); r.append(l);
  }
  dispose() { clearTimeout(this.timer); this.root?.remove(); this.root = null; }
}
