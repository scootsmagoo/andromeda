import { clamp } from '../core/math';
import type { Home } from '../universe/economy';
import { PACE, trips, type Track, type Vec } from '../universe/economy-routes';
import { glyph } from './glyphs';

/** The world's trade as somebody at one stall would draw it: this place in the middle, everybody else the right way off and more or less the right distance, what each would pay in gold for dear and blue for cheap, and everybody who is on the road. */
export interface MapSource { here: Home; homes: readonly Home[]; tracks: readonly Track[]; clock: number; /** Metres over the sea at a direction; the sea is 0 if there is one. */ height(x: number, y: number, z: number): number; sea: boolean; /** Linear or not, a colour to tint the land by, 0 to 255. */ land: readonly [number, number, number] }
/** For one ware: credits and how that compares, 1 ordinary. Null draws the names instead. */
export type Priced = ((h: Home) => { text: string; level: number }) | null;
const W = 400, MID = W / 2, RIM = 186, N = 130;
export class TradeMap {
  readonly el = document.createElement('canvas'); private ctx: CanvasRenderingContext2D; private back = document.createElement('canvas'); private at = new Map<Home, [number, number]>(); private e: Vec; private f: Vec; private u: Vec; private far = 1; private near = 1; private row = 0; private alive = true; private cut: number;
  hover: Home | null = null; chosen: Home | null = null; price: Priced = null; top: readonly Home[] = [];
  constructor(private S: MapSource, pick: (h: Home | null) => void) {
    const k = Math.min(2, devicePixelRatio || 1); this.el.width = this.el.height = W * k; this.el.className = 'mk-map'; this.el.setAttribute('role', 'img'); this.el.setAttribute('aria-label', 'Map of the trade of this world. This place is in the middle.'); this.ctx = this.el.getContext('2d')!; this.ctx.scale(k, k); this.back.width = this.back.height = N;
    const d = S.here.dir, l = Math.hypot(d.x, d.y, d.z); this.u = { x: d.x / l, y: d.y / l, z: d.z / l }; const u = this.u, h = Math.abs(u.y) > 0.95 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 }; let e = { x: h.y * u.z - h.z * u.y, y: h.z * u.x - h.x * u.z, z: h.x * u.y - h.y * u.x }; const m = Math.hypot(e.x, e.y, e.z); e = { x: e.x / m, y: e.y / m, z: e.z / m }; this.e = e; this.f = { x: u.y * e.z - u.z * e.y, y: u.z * e.x - u.x * e.z, z: u.x * e.y - u.y * e.x };
    const as = S.homes.map((q) => this.angle(q.dir)).sort((a, b) => a - b); this.cut = Math.max(0.004, as[as.length - 1] ?? 1); this.far = this.cut * 1.06; this.near = Math.min(this.far, Math.max(0.002, as[Math.min(as.length - 1, 4)] ?? 0.01)) * 0.8; for (const q of S.homes) this.at.set(q, this.put(q.dir));
    const near = (ev: PointerEvent) => { const r = this.el.getBoundingClientRect(), x = ((ev.clientX - r.left) / r.width) * W, y = ((ev.clientY - r.top) / r.height) * W; let b: Home | null = null, bd = 18; for (const [q, [a, c]] of this.at) { const g = Math.hypot(a - x, c - y); if (g < bd) { bd = g; b = q; } } return b; };
    this.el.onpointermove = (ev) => { const q = near(ev); if (q !== this.hover) { this.hover = q; this.el.style.cursor = q ? 'pointer' : ''; this.draw(); } }; this.el.onpointerleave = () => { this.hover = null; this.draw(); }; this.el.onclick = (ev) => pick(near(ev as unknown as PointerEvent)); this.work();
  }
  private angle(p: Vec) { const l = Math.hypot(p.x, p.y, p.z); return Math.acos(clamp((p.x * this.u.x + p.y * this.u.y + p.z * this.u.z) / l, -1, 1)); }
  /** What is near is spread out and what is far is drawn in. */
  private bend(a: number) { return (RIM * Math.log(1 + Math.min(a, this.far) / this.near)) / Math.log(1 + this.far / this.near); }
  private put(p: Vec): [number, number] { const x = p.x * this.e.x + p.y * this.e.y + p.z * this.e.z, y = p.x * this.f.x + p.y * this.f.y + p.z * this.f.z, l = Math.hypot(x, y) || 1, r = this.bend(this.angle(p)); return [MID + (x / l) * r, MID - (y / l) * r]; }
  /** The lie of the land, a few rows at a time. */
  private work() {
    if (!this.alive) return; const g = this.back.getContext('2d')!, end = performance.now() + 7, S = this.S, L = S.land; const img = g.createImageData(N, 1);
    while (this.row < N && performance.now() < end) {
      const j = this.row++; for (let i = 0; i < N; i++) { const x = ((i + 0.5) / N) * 2 - 1, y = 1 - ((j + 0.5) / N) * 2, r = Math.hypot(x, y) * (MID / RIM), o = i * 4; if (r > 1.02) { img.data[o + 3] = 0; continue; } const a = this.near * (Math.exp(Math.min(1, r) * Math.log(1 + this.far / this.near)) - 1), c = Math.cos(a), s = Math.sin(a) / (Math.hypot(x, y) || 1), h = S.height(this.u.x * c + (this.e.x * x + this.f.x * y) * s, this.u.y * c + (this.e.y * x + this.f.y * y) * s, this.u.z * c + (this.e.z * x + this.f.z * y) * s), wet = S.sea && h < 0, k = wet ? clamp(1 + h / 2600, 0.45, 1) : 0.42 + clamp(h / 5200, 0, 0.55), q = wet ? [26, 48, 66] : L; for (let m = 0; m < 3; m++) img.data[o + m] = q[m]! * k; img.data[o + 3] = 255; }
      g.putImageData(img, 0, j);
    }
    this.draw(); if (this.row < N) requestAnimationFrame(() => this.work());
  }
  draw() {
    const c = this.ctx, S = this.S; c.clearRect(0, 0, W, W); c.save(); c.beginPath(); c.arc(MID, MID, RIM, 0, 7); c.clip(); c.fillStyle = '#16181d'; c.fillRect(0, 0, W, W); c.imageSmoothingEnabled = true; c.drawImage(this.back, 0, 0, W, W); c.lineCap = c.lineJoin = 'round';
    for (const t of S.tracks) { const air = PACE[t.train].air, own = t.a === S.here || t.b === S.here, n = Math.min(24, t.at.length - 1); c.beginPath(); for (let i = 0; i <= n; i++) { const [x, y] = this.put(t.at[Math.round((i / n) * (t.at.length - 1))]!); if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.setLineDash(air ? [2, 5] : []); c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = own ? 4.2 : 3; c.stroke(); c.strokeStyle = own ? 'rgba(242,214,160,0.95)' : 'rgba(226,206,170,0.5)'; c.lineWidth = own ? 2 : 1.2; c.stroke(); }
    c.setLineDash([]); const p = { x: 0, y: 0, z: 0 }; for (const t of S.tracks) for (const q of trips(t, S.clock, -1, 1e12, Math.max(1, Math.round(t.metres / PACE[t.train].gap / 7)))) { if (q.there) continue; let i = 0; while (i < t.run.length - 2 && t.run[i + 1]! < q.s) i++; const a = t.at[i]!, b = t.at[i + 1]!, k = (q.s - t.run[i]!) / Math.max(1, t.run[i + 1]! - t.run[i]!); p.x = a.x + (b.x - a.x) * k; p.y = a.y + (b.y - a.y) * k; p.z = a.z + (b.z - a.z) * k; const [x, y] = this.put(p), own = t.a === S.here || t.b === S.here; c.beginPath(); c.arc(x, y, own ? 2.2 : 1.5, 0, 7); c.fillStyle = PACE[t.train].air ? '#cfe0ff' : '#fff3d8'; c.globalAlpha = own ? 0.95 : 0.55; c.fill(); c.globalAlpha = 1; }
    c.restore(); c.beginPath(); c.arc(MID, MID, RIM, 0, 7); c.strokeStyle = 'rgba(243,238,230,0.25)'; c.lineWidth = 1.2; c.stroke();
    const said: [number, number, number, number][] = [], label = (q: Home, text: string, css: string, strong: boolean) => { const [x, y] = this.at.get(q)!; c.font = `${strong ? 600 : 500} ${strong ? 15 : 13}px 'Barlow Semi Condensed', sans-serif`; const w = c.measureText(text).width, tx = clamp(x - w / 2, 3, W - w - 3); for (const ty of [y + 21, y - 12, y + 34]) { if (said.some((s) => tx < s[0] + s[2] && tx + w > s[0] && ty - 12 < s[1] + s[3] && ty > s[1]) && !strong) continue; said.push([tx - 3, ty - 12, w + 6, 15]); c.lineWidth = 3.5; c.strokeStyle = 'rgba(10,10,14,0.9)'; c.strokeText(text, tx, ty); c.fillStyle = css; c.fillText(text, tx, ty); break; } };
    const order = [...S.homes].sort((a, b) => this.rank(a) - this.rank(b)), tint = (l: number) => (l > 1 ? `hsl(${38 - clamp((l - 1) * 30, 0, 22)} ${clamp(30 + (l - 1) * 90, 30, 92)}% ${70 - clamp((l - 1) * 10, 0, 8)}%)` : `hsl(212 ${clamp(30 + (1 - l) * 140, 30, 85)}% 74%)`);
    for (const q of order) { const [x, y] = this.at.get(q)!, g = glyph(q.kind === 'city' ? 'city' : q.kind, 2), z = (g.width / 2) * (q === S.here ? 1.05 : 0.82), P = this.price?.(q); if (P) { c.beginPath(); c.arc(x, y, z * 0.56, 0, 7); c.strokeStyle = tint(P.level); c.lineWidth = 3; c.stroke(); } if (q === this.hover || q === this.chosen || q === S.here) { c.beginPath(); c.arc(x, y, z * 0.66, 0, 7); c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.stroke(); } c.drawImage(g, x - z / 2, y - z / 2, z, z); }
    for (const q of order.reverse()) { const P = this.price?.(q), strong = q === this.hover || q === this.chosen || q === S.here; if (strong) label(q, P ? `${q.name} ${P.text}` : q.name, P ? tint(P.level) : '#fff', true); else if (P) label(q, this.top.includes(q) ? `${q.name} ${P.text}` : P.text, tint(P.level), false); else if (this.bend(this.angle(q.dir)) < RIM * 0.72) label(q, q.name, 'rgba(243,238,230,0.8)', false); }
  }
  private rank(q: Home) { return q === this.hover ? 9 : q === this.chosen ? 8 : q === this.S.here ? 7 : this.top.includes(q) ? 5 : q.kind === 'city' ? 2 : 1; }
  dispose() { this.alive = false; }
}
