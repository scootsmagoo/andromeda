import { Rng, hash32 } from '../core/rng';
import { plates } from '../game/towns/inside/one-rules';
import { el } from './dom';

export type LensView = { kind: 'ground' | 'rings' | 'comet' | 'cluster'; seed: number; css: string } | { kind: 'plates'; seed: number };
/** What is seen with one eye shut: a round picture in the dark, from a telescope or a table of plates. Drawn once, but for the plates, which take turns. */
export class Lens {
  private root = el('div'); private cv = el('canvas'); private g = this.cv.getContext('2d')!; private cap = el('p'); private v: LensView | null = null; private t = 0; private side = -1;
  constructor() {
    this.root.className = 'inside-lens'; this.root.style.cssText = 'position:fixed;inset:0;z-index:6;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.2vh;pointer-events:none;background:radial-gradient(circle at 50% 44%,rgba(0,0,0,.25) 0,rgba(0,0,0,.62) 34vh,rgba(0,0,0,.86) 70vh);opacity:0;transition:opacity .35s';
    this.cv.width = this.cv.height = 560; this.cv.style.cssText = 'width:60vh;height:60vh;margin-top:-13vh;border-radius:50%;box-shadow:0 0 0 .7vh #6b4a1c,0 0 0 1vh #2a1c0a,0 0 9vh #000'; this.cap.style.cssText = 'margin:0;color:#f3e6cc;font:500 max(14px,1.9vh)/1.4 inherit;text-align:center;max-width:60ch;text-shadow:0 1px 3px #000';
    this.root.append(this.cv, this.cap); document.body.append(this.root);
  }
  get open() { return !!this.v; }
  show(v: LensView, caption: string) { this.v = v; this.t = 0; this.side = -1; this.cap.textContent = caption; this.root.style.opacity = '1'; this.draw(0); }
  hide() { this.v = null; this.root.style.opacity = '0'; }
  update(dt: number) { if (!this.v) return; this.t += dt; const s = Math.floor(this.t / 0.65) % 2; if (s !== this.side) { this.side = s; if (this.v.kind === 'plates') this.draw(s); } }
  private draw(side: number) {
    const { g } = this, v = this.v!, S = 560, r = new Rng(hash32(v.seed, 0x1e25)); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = v.kind === 'plates' ? '#d9d2bf' : '#03050c'; g.fillRect(0, 0, S, S);
    if (v.kind === 'plates') {
      // Black stars on a pale plate, as they come out of the bath.
      const p = plates(v.seed); g.fillStyle = 'rgba(90,70,40,.12)'; for (let i = 0; i < 60; i++) g.fillRect(r.next() * S, r.next() * S, 2, 2); p.stars.forEach((s, i) => { const m = p.marks[p.moved] === i && side === 1, x = (s.x + (m ? p.dx : 0) + 1) * S * 0.5, y = (s.y + (m ? p.dy : 0) + 1) * S * 0.5; g.beginPath(); g.arc(x, y, 1.8 + s.r * 4.4, 0, 7); g.fillStyle = '#14100c'; g.fill(); });
      g.font = '600 19px sans-serif'; g.textAlign = 'center'; p.marks.forEach((m, i) => { const s = p.stars[m]!, x = (s.x + 1) * S * 0.5, y = (s.y + 1) * S * 0.5; g.strokeStyle = '#a3341c'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 21, 0, 7); g.stroke(); g.fillStyle = '#a3341c'; g.fillText(String(i + 1), x + (x > S * 0.8 ? -32 : 32), y + 7); }); g.fillStyle = '#6b5a3c'; g.font = '500 15px sans-serif'; g.fillText(side ? 'Second plate' : 'First plate', S / 2, S - 26); return;
    }
    const star = (x: number, y: number, k: number, c = '#dfe8ff') => { const q = g.createRadialGradient(x, y, 0, x, y, k * 5); q.addColorStop(0, '#fff'); q.addColorStop(0.18, c); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - k * 5, y - k * 5, k * 10, k * 10); }; for (let i = 0; i < 130; i++) star(r.next() * S, r.next() * S, 0.4 + r.next() ** 4 * 2.2);
    if (v.kind === 'ground') {
      // The other end of the instrument, turned down: hills, haze, and something with straight sides.
      const sky = g.createLinearGradient(0, 0, 0, S); sky.addColorStop(0, '#0e1a2c'); sky.addColorStop(0.55, v.css); sky.addColorStop(1, '#20180f'); g.fillStyle = sky; g.fillRect(0, 0, S, S); for (let l = 0; l < 5; l++) { const y0 = S * (0.5 + l * 0.085), a = r.range(0, 9), k = 0.15 + l * 0.17; g.fillStyle = `rgba(${20 + 22 * (1 - k)},${22 + 24 * (1 - k)},${26 + 34 * (1 - k)},${0.55 + 0.1 * l})`; g.beginPath(); g.moveTo(0, S); for (let x = 0; x <= S; x += 6) g.lineTo(x, y0 + Math.sin(x * 0.011 * (1 + l * 0.4) + a) * 20 + Math.sin(x * 0.041 + a * 2) * 7 + Math.sin(x * 0.13 + a) * 2); g.lineTo(S, S); g.fill(); if (l === 2) { const x = S * 0.52, y = y0 + Math.sin(x * 0.0198 + a) * 20; g.fillStyle = '#0c0d10'; g.fillRect(x - 16, y - 44, 32, 56); g.fillRect(x - 40, y - 14, 80, 26); g.fillRect(x + 5, y - 78, 3, 40); star(x + 6, y - 80, 2.4, '#ff8a4a'); star(x - 24, y - 4, 1.3, '#ffd9a0'); } }
    } else if (v.kind === 'rings') { g.save(); g.translate(S / 2, S / 2); g.rotate(-0.35); const R = 92; const ring = (a: number, b: number) => { for (let k = 0; k < 26; k++) { const q = R * (1.35 + k * 0.038); g.strokeStyle = `rgba(${225 - k * 3},${200 - k * 3},${160 - k * 2},${k === 15 ? 0.05 : 0.5 + 0.35 * Math.sin(k * 2.1)})`; g.lineWidth = 3.2; g.beginPath(); g.ellipse(0, 0, q, q * 0.3, 0, a, b); g.stroke(); } }; ring(Math.PI, Math.PI * 2); const c = g.createLinearGradient(-R, 0, R, 0); c.addColorStop(0, '#1a120c'); c.addColorStop(0.35, v.css); c.addColorStop(1, '#fff0d0'); g.beginPath(); g.arc(0, 0, R, 0, 7); g.fillStyle = c; g.fill(); g.save(); g.clip(); for (let y = -R; y < R; y += 9) { g.fillStyle = `rgba(60,30,10,${0.08 + r.next() * 0.16})`; g.fillRect(-R, y, R * 2, 4 + r.next() * 4); } g.restore(); ring(0, Math.PI); g.restore(); }
    else if (v.kind === 'comet') { g.save(); g.translate(S * 0.36, S * 0.6); for (let i = 0; i < 260; i++) { const u = r.next(), w = (r.next() - 0.5) * (12 + u * 150), x = u * 330, y = -u * 235 + w, q = g.createRadialGradient(x, y, 0, x, y, 24); q.addColorStop(0, `rgba(150,205,255,${0.1 * (1 - u)})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - 24, y - 24, 48, 48); } star(0, 0, 13, v.css); g.restore(); }
    else for (let i = 0; i < 420; i++) { const a = r.next() * 6.28, k = r.next() ** 2.2 * 210; star(S / 2 + Math.cos(a) * k, S / 2 + Math.sin(a) * k, 0.5 + r.next() ** 3 * 2.6, i % 5 ? '#ffe2b0' : v.css); }
    const e = g.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.5); e.addColorStop(0, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,.85)'); g.fillStyle = e; g.fillRect(0, 0, S, S); g.strokeStyle = 'rgba(255,210,150,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, S / 2); g.lineTo(S, S / 2); g.moveTo(S / 2, 0); g.lineTo(S / 2, S); g.stroke();
  }
  dispose() { this.root.remove(); }
}
