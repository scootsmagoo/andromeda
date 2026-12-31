import type { Page } from './rules';

/** The display: this many dots across and down, each 0 to 255. */
export const DW = 128, DH = 32;
// Five columns a letter, seven dots each, lowest bit at the top. From the space to Z.
const F = '0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649552250 0005030000 001C224100 0041221C00 14083E0814 08083E0808 0050300000 0808080808 0060600000 2010080402 3E5149453E 00427F4000 4261514946 2141454B31 1814127F10 2745454539 3C4A494930 0171090503 3649494936 064949291E 0036360000 0056360000 0814224100 1414141414 0041221408 0201510906 324979413E 7E1111117E 7F49494936 3E41414122 7F4141221C 7F49494941 7F09090901 3E4149497A 7F0808087F 00417F4100 2040413F01 7F08142241 7F40404040 7F020C027F 7F0408107F 3E4141413E 7F09090906 3E4151215E 7F09192946 4649494931 01017F0101 3F4040403F 1F2040201F 3F4038403F 6314081463 0708700807 6151494543'.split(' ').map((h) => [0, 2, 4, 6, 8].map((i) => parseInt(h.slice(i, i + 2), 16)));
const TAU = Math.PI * 2;
export const RULES: readonly [string, string][] = [['Drop 4 targets', 'to light the scoop'], ['Scoop starts', 'the next chapter'], ['3 ramps', 'let the pirates out'], ['3 chapters', 'and the owner comes']];

export class Dots {
  readonly px = new Uint8Array(DW * DH); private t = 0; private page: (Page & { t: number }) | null = null; private queue: Page[] = []; private tick = 0; private wait = 0; private shown = 0;
  show(p: Page) { const n = this.page; if (!n || p.pri >= n.pri || n.t > n.secs * 0.75) { this.page = { ...p, t: 0 }; this.tick = 0; } else if (this.queue.length < 3 && p.pri > 1) this.queue.push(p); }
  clear() { this.page = null; this.queue.length = 0; }
  get busy() { return this.page?.kind ?? null; }
  set(x: number, y: number, v: number) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < DW && y < DH) { const i = y * DW + x; if (v > this.px[i]!) this.px[i] = v; } }
  cut(x: number, y: number, v = 0) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < DW && y < DH) this.px[y * DW + x] = v; }
  width(s: string, k = 1) { return s.length * 6 * k - k; }
  text(s: string, x: number, y: number, k = 1, v = 255) { for (const ch of s.toUpperCase().replace(/’/g, "'")) { const g = F[ch.charCodeAt(0) - 32]; if (g) for (let c = 0; c < 5; c++) for (let r = 0; r < 7; r++) if ((g[c]! >> r) & 1) for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) this.set(x + c * k + a, y + r * k + b, v); x += 6 * k; } }
  mid(s: string, y: number, k = 1, v = 255) { if (this.width(s, k) > DW) k = 1; this.text(s, Math.round((DW - this.width(s, k)) / 2), y, k, v); }
  disc(cx: number, cy: number, r: number, v: number, rim = 0) { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) { const d = Math.hypot(x - cx, y - cy); if (d <= r && (!rim || d > r - rim)) this.set(x, y, v); } }
  line(x0: number, y0: number, x1: number, y1: number, v: number) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) this.set(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), v); }
  /** Two lines, the first as large as it will go. */
  private lines(a: string, b: string | undefined, v = 255) { const big = this.width(a, 2) <= DW; if (b) { this.mid(a, big ? 3 : 6, big ? 2 : 1, v); this.mid(b, 21, 1, v * 0.7); } else this.mid(a, big ? 9 : 12, big ? 2 : 1, v); }

  /** Draws it afresh, thirty times a second. `s`: the ordinary page, or null for nobody playing. Returns true if it changed. */
  update(dt: number, s: { score: string; ball: string; foot: string; left: number } | null, idle: readonly (readonly [string, string])[]): boolean {
    this.t += dt; const p = this.page; if (p && (p.t += dt) > p.secs) { const n = this.queue.shift(); this.page = n ? { ...n, t: 0 } : null; } if ((this.tick -= dt) > 0) return false; this.tick = 1 / 30; this.px.fill(0);
    if (this.page) this.scene(this.page); else if (s) {
      const big = this.width(s.score, 2) <= DW; this.mid(s.score, big ? 5 : 8, big ? 2 : 1); this.text(s.ball, 1, 24, 1, 110); if (s.foot) { const w = this.width(s.foot), room = 88; const x = w > room ? DW - 1 - ((this.t * 26) % (w + 40)) + 40 : DW - w - 1; this.text(s.foot, w > room ? Math.max(x, -200) : x, 24, 1, 170); if (w > room) for (let y = 23; y < 32; y++) for (let q = 0; q < 38; q++) this.cut(q, y, q < 32 ? this.px[y * DW + q]! * 0 : 0); if (w > room) this.text(s.ball, 1, 24, 1, 110); }
      if (s.left > 0) for (let x = 0; x < DW * s.left; x++) this.set(x, 0, 150);
    } else { this.wait += 1 / 30; if (this.wait > 3.4) { this.wait = 0; this.shown++; } const l = idle[this.shown % Math.max(1, idle.length)]; if (l) this.idle(l, this.wait); }
    return true;
  }
  private idle(l: readonly [string, string], t: number) {
    const k = this.shown % 3; if (l[0] === '*') { this.title(t); return; }
    this.lines(l[0], l[1]); // Comes and goes a different way each time.
    const f = t < 0.35 ? t / 0.35 : t > 3.1 ? (3.4 - t) / 0.3 : 1; if (f < 1) for (let y = 0; y < DH; y++) for (let x = 0; x < DW; x++) if ((k === 0 ? x / DW : k === 1 ? ((x * 7 + y * 13) % 32) / 32 : Math.abs(y - 15.5) / 16) > f) this.cut(x, y);
  }
  private title(t: number) { for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU + t * 0.5; this.line(64 + Math.cos(a) * 26, 16 + Math.sin(a) * 26, 64 + Math.cos(a) * 90, 16 + Math.sin(a) * 90, i % 2 ? 60 : 22); } const w = this.width('The Big', 1); this.block(8, 1, 112, 30); this.text('The Big', Math.round(64 - w / 2), 2, 1, 200); const s = 'Table', x0 = 64 - (this.width(s, 3) >> 1); for (let i = 0; i < 5; i++) this.text(s[i]!, x0 + i * 18, 11 + Math.round(Math.sin(t * 5 - i * 0.7) * 1.2), 3, 255); }
  private block(x: number, y: number, w: number, h: number) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.cut(i, j); }
  private rays(t: number, v: number, n = 18) { for (let i = 0; i < n; i++) { const a = (i / n) * TAU + t; this.line(64, 16, 64 + Math.cos(a) * 80, 16 + Math.sin(a) * 80, v * (i % 2 ? 1 : 0.4)); } }
  private sparks(t: number, n: number, v = 220) { for (let i = 0; i < n; i++) { const b = ((i * 37) % 11) / 11, u = (t * 0.9 + b) % 1, a = i * 2.4, cx = 20 + ((i * 53) % 90), r = u * 16; this.set(cx + Math.cos(a) * r, 14 + Math.sin(a) * r + u * u * 10, v * (1 - u)); } }
  private scene(p: Page & { t: number }) {
    const t = p.t, on = t < 0.6 ? Math.floor(t * 12) % 2 === 0 : true;
    switch (p.kind) {
      case 'jackpot': this.rays(t * 1.7, 90); this.block(4, 1, 120, 30); this.sparks(t, 40, 150); this.lines(p.a, p.b, on ? 255 : 90); break;
      case 'top': this.sparks(t, 90); this.lines(p.a, p.b, Math.floor(t * 6) % 2 ? 255 : 170); break;
      case 'coin': { const x = -12 + t * 78, w = Math.abs(Math.cos(t * 7)); for (let y = -11; y <= 11; y++) for (let q = -11; q <= 11; q++) { const d = Math.hypot(q / Math.max(w, 0.12), y); if (d < 11) this.set(x + q, 20 + y, d > 9 ? 255 : Math.abs(q) < 2 * w && Math.abs(y) < 6 ? 255 : 90); } if (t > 0.7) { const k = Math.min(1, (t - 0.7) * 3), cut = Math.max(0, x + 13); this.lines(p.a, p.b, 255 * k); if (cut < DW) for (let y = 0; y < DH; y++) for (let q = Math.floor(cut); q < DW; q++) this.cut(q, y); } break; }
      case 'dark': { if (t < 1.5) for (let i = 0; i < 9; i++) { const lit = i > t * 7 - 0.5; this.disc(8 + i * 14, 14, 5, lit ? 235 : 26, lit ? 0 : 1); this.line(6 + i * 14, 21, 10 + i * 14, 21, lit ? 160 : 40); this.line(6 + i * 14, 23, 10 + i * 14, 23, lit ? 160 : 40); } else { this.lines(p.a, p.b, 255 * Math.min(1, (t - 1.5) * 3)); if (Math.floor(t * 9) % 7 === 0) this.px.fill(0); } break; }
      case 'house': { const y = 20 - Math.abs(Math.sin(t * 5)) * 7, x = 17; this.disc(x, y, 11, 150, 1.2); this.disc(x - 4, y - 2, 2, 255); this.disc(x + 4, y - 2, 2, 255); for (let i = -5; i <= 5; i++) this.set(x + i, y + 6 - Math.abs(i) * 0.4, 255); const s = p.a.split(' '); const w = (q: string, yy: number, v: number) => this.text(q, 34 + Math.max(0, Math.round((92 - this.width(q)) / 2)), yy, 1, v); w(p.a, 4, 255); void s; const b = p.b ?? ''; if (this.width(b) <= 92) w(b, 18, 170); else { const m = b.lastIndexOf(' ', 15); w(b.slice(0, m), 14, 170); w(b.slice(m + 1), 23, 170); } break; }
      case 'owner': { const open = Math.min(1, Math.max(0, (t - 0.5) * 0.9)) * (t % 2.7 > 2.55 ? 0.1 : 1), look = Math.sin(t * 1.4) * 6; if (t < 2.7) for (const c of [38, 90]) { for (let x = -17; x <= 17; x++) { const h = Math.sqrt(Math.max(0, 1 - (x / 17) ** 2)) * 13 * open; for (let y = -h; y <= h; y++) { const d = Math.hypot(x - look, y); this.set(c + x, 16 + y, d < 4 ? 0 : d < 8 ? 255 : d < 9 ? 90 : 38); } this.set(c + x, 16 - h, 200); this.set(c + x, 16 + h, 200); } } else this.lines(p.a, p.b, 255 * Math.min(1, (t - 2.7) * 3)); break; }
      case 'hole': for (let i = 0; i < 7; i++) { const r = 3 * Math.exp(((i + t * 3) % 7) * 0.5); this.disc(64, 16, Math.min(r, 70), 60, 1); } this.block(6, 3, 116, 27); this.lines(p.a, p.b); break;
      case 'jail': { const o = Math.max(0, t - 0.4) * 60; this.lines(p.a, p.b, 255 * Math.min(1, t * 1.5)); for (let i = 0; i < 11; i++) { const x = 4 + i * 12 + (i < 5.5 ? -o : o); for (let y = 0; y < DH; y++) { this.set(x, y, 200); this.set(x + 1, y, 120); } } break; }
      case 'lost': { const y = -8 + t * t * 70; this.disc(64, Math.min(y, 60), 6, 230, 1.4); if (t > 0.8) this.lines(p.a, p.b); break; }
      case 'saved': { const x = 64 + Math.sin(t * 5) * 5, y = 30 - Math.min(1, t * 2.5) * 14; this.lines(p.a, p.b); for (const s of [-1, 1]) this.line(x + s * 62, 31, x + s * 50, y, 180); if (!on) for (let i = 0; i < this.px.length; i++) this.px[i] = 255 - this.px[i]!; break; }
      case 'tilt': { const dx = Math.round(Math.sin(t * 60) * 3 * Math.max(0, 1 - t)); if (p.pri > 8) { for (const s of [0, 1]) this.text('Tilt', 64 - 46 + dx + s, 2, 4, 255); if (Math.floor(t * 5) % 2) for (let i = 0; i < this.px.length; i++) this.px[i] = 255 - this.px[i]!; } else this.lines(p.a, p.b, on ? 255 : 60); break; }
      case 'gems': this.sparks(t * 0.7, 50, 200); for (let i = 0; i < 3; i++) { const x = 12 + i * 5; void x; } this.lines(p.a, p.b, on ? 255 : 120); break;
      default: this.lines(p.a, p.b, on || p.pri < 2 ? 255 : 120);
    }
  }
}
