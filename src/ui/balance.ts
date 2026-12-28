/** Staying on: a bubble in a curved glass, and which way the animal is about to throw it. */
export class BalanceView {
  private c = document.createElement('canvas'); private on = false; private at = 0;
  constructor() { Object.assign(this.c.style, { position: 'fixed', left: '50%', top: '60%', width: '380px', height: '130px', transform: 'translate(-50%,-50%)', pointerEvents: 'none', display: 'none', zIndex: '20' }); this.c.width = 760; this.c.height = 260; }
  show(on: boolean) { if (on === this.on) return; this.on = on; this.at = 0; if (on && !this.c.parentNode) document.body.append(this.c); this.c.style.display = on ? 'block' : 'none'; }
  /** `lean` -1 to 1, `coming` and `throwing` which way it is going, `way` how much of it there is left. */
  draw(b: { lean: number; coming: number; throwing: number; way: number }, dt: number, who: string) {
    const g = this.c.getContext('2d')!, X = 380, Y = 520, R = 400, W = 0.62, bad = Math.abs(b.lean) > 0.66;
    this.at += (b.lean - this.at) * (1 - Math.exp(-dt * 22));
    g.clearRect(0, 0, 760, 260);
    const arc = (a: number, z: number, r: number, w: number, col: string | CanvasGradient) => { g.beginPath(); g.arc(X, Y, r, a - Math.PI / 2, z - Math.PI / 2); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
    g.lineCap = 'round';
    arc(-W, W, R, 46, 'rgba(8,12,16,.62)');
    const glass = g.createLinearGradient(X - 240, 0, X + 240, 0); for (const [k, c] of [[0, 'rgba(224,84,48,.75)'], [0.2, 'rgba(236,166,84,.4)'], [0.42, 'rgba(150,205,180,.34)'], [0.58, 'rgba(150,205,180,.34)'], [0.8, 'rgba(236,166,84,.4)'], [1, 'rgba(224,84,48,.75)']] as const) glass.addColorStop(k, c);
    arc(-W, W, R, 32, glass);
    g.lineCap = 'butt'; for (const a of [-0.13, 0.13]) arc(a - 0.004, a + 0.004, R, 34, 'rgba(240,246,248,.7)');
    // Where it is about to go, a moment before it does.
    for (const s of [-1, 1]) { const k = b.throwing === s ? 1 : b.coming === s ? 0.55 : 0.1; g.fillStyle = `rgba(255,214,150,${k})`; for (let i = 0; i < 3; i++) { const a = s * (W + 0.07 + i * 0.045) - Math.PI / 2, x = X + Math.cos(a) * R, y = Y + Math.sin(a) * R; g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2 + (s < 0 ? Math.PI : 0)); g.beginPath(); g.moveTo(-6, -11); g.lineTo(8, 0); g.lineTo(-6, 11); g.fill(); g.restore(); } }
    const a = this.at * W * 0.94 - Math.PI / 2, x = X + Math.cos(a) * R, y = Y + Math.sin(a) * R;
    g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2); g.beginPath(); g.ellipse(0, 0, 24, 13, 0, 0, 7); g.fillStyle = bad ? '#ffb08c' : '#eef6f4'; g.shadowColor = bad ? '#ff6a3c' : '#bfe8da'; g.shadowBlur = 16; g.fill(); g.restore(); g.shadowBlur = 0;
    g.lineCap = 'round'; arc(-0.3, 0.3, R - 42, 5, 'rgba(8,12,16,.6)'); arc(-0.3, -0.3 + 0.6 * b.way + 0.001, R - 42, 5, '#e8c98f');
    g.font = '600 25px system-ui, sans-serif'; g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 8; g.fillStyle = '#e8eef2'; g.fillText(b.throwing || b.coming ? ((b.throwing || b.coming) > 0 ? 'Lean left, A' : 'Lean right, D') : who, X, 226); g.shadowBlur = 0;
  }
  dispose() { this.c.remove(); }
}
