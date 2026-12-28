import type { Ring } from '../game/lockring';

/** Draws a lock in the middle of the screen while somebody is at it. */
export class RingView {
  private c = document.createElement('canvas'); private flash = 0; private was = 0; private lost = 0;
  constructor() { Object.assign(this.c.style, { position: 'fixed', left: '50%', top: '56%', width: '190px', height: '220px', transform: 'translate(-50%,-50%)', pointerEvents: 'none', display: 'none', zIndex: '20' }); this.c.width = 380; this.c.height = 440; }
  show(on: boolean) { if (on && !this.c.parentNode) document.body.append(this.c); this.c.style.display = on ? 'block' : 'none'; if (on) { this.was = this.lost = this.flash = 0; } }
  draw(r: Ring, dt: number, hint: string) {
    const g = this.c.getContext('2d')!, x = 190, y = 180, R = 118;
    if (r.won !== this.was) { this.was = r.won; this.flash = 1; } if (r.lost !== this.lost) { this.lost = r.lost; this.flash = -1; }
    this.flash *= Math.exp(-dt * 6);
    g.clearRect(0, 0, 380, 440);
    const back = g.createRadialGradient(x, y, 20, x, y, 172); back.addColorStop(0, 'rgba(8,12,16,.72)'); back.addColorStop(0.75, 'rgba(8,12,16,.5)'); back.addColorStop(1, 'rgba(8,12,16,0)');
    g.fillStyle = back; g.fillRect(0, 0, 380, 380);
    const arc = (a: number, b: number, rad: number, w: number, col: string) => { g.beginPath(); g.arc(x, y, rad, a - Math.PI / 2, b - Math.PI / 2); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
    g.lineCap = 'butt'; arc(0, 7, R, 16, this.flash < -0.05 ? `rgba(230,70,40,${0.25 - this.flash * 0.6})` : 'rgba(180,200,210,.2)');
    arc(r.gap - r.wide / 2, r.gap + r.wide / 2, R, 16, r.in ? '#ffd9a0' : 'rgba(255,170,90,.8)');
    for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; arc(a, a + 0.012, R + 18, 7, 'rgba(200,215,225,.35)'); }
    g.lineCap = 'round'; arc(r.at - 0.02, r.at + 0.02, R, 30, '#f4f8fa');
    for (let i = 0; i < 7; i++) arc(r.at - Math.sign(r.pace) * 0.05 * (i + 1), r.at - Math.sign(r.pace) * 0.05 * (i + 1) + 0.03, R, 13 - i, `rgba(244,248,250,${0.3 - i * 0.04})`);
    // One pin for each gap.
    for (let i = 0; i < r.need; i++) { g.beginPath(); g.arc(x + (i - (r.need - 1) / 2) * 30, y + 6, 8, 0, 7); g.fillStyle = i < r.won ? '#7fe0a0' : 'rgba(180,200,210,.25)'; g.fill(); }
    if (this.flash > 0.05) arc(0, 7, R - 26, 6, `rgba(127,224,160,${this.flash})`);
    g.font = '600 25px system-ui, sans-serif'; g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 8; g.fillStyle = '#e8eef2'; g.fillText(hint, x, 372); g.shadowBlur = 0;
  }
  dispose() { this.c.remove(); }
}
