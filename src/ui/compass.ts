import './compass.css';
import { el, fmtDist } from './dom';
import { glyph, glyphSize, type BlipKind } from './glyphs';

/** Something to walk to: which way, clockwise from north in radians, and how far. */
export interface Bearing { kind: BlipKind; at: number; far: number; /** Said when one looks straight at it. */ name: string; css: string; /** Kept at the end of the strip when it is behind. */ keep: boolean; /** Finished with. */ over?: boolean }
const HALF = Math.PI * 0.42, POINTS: [string, number][] = [['N', 0], ['E', 0.5], ['S', 1], ['W', 1.5]];
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The strip along the top while out walking: which way is north, and what is over there. */
export class Compass {
  readonly can = el('canvas');
  readonly say = el('p');
  readonly root = el('div', 'compass', this.can, this.say);
  on = false;
  private had: readonly Bearing[] = []; private age = 9; private faced = NaN; private idle = 0; private inner = 0;
  private wide = 0; private k = 0; private wait = 0;
  /** What was last drawn, for tests. */
  shown: { kind: string; x: number; far: number }[] = [];
  constructor(parent: HTMLElement) { parent.append(this.root); }

  /** `list` null puts it away. `face` is the way the view looks, clockwise from north. */
  update(dt: number, face: number, list: (() => readonly Bearing[]) | null) {
    if (!!list !== this.on) { this.on = !!list; this.root.classList.toggle('on', this.on); this.age = 9; this.faced = NaN; }
    if (!list || (this.wait -= dt) > 0) return;
    this.wait = 1 / 30;
    // Somebody standing still and looking at one thing has the strip they had. What is on it is looked up ten times a second, and drawn again when it or the view has turned.
    const old = ++this.age > 2 || !this.had.length; if (old) { this.age = 0; this.had = list(); } if (Math.abs(turn(face - this.faced)) < 0.0015 && (!old || ++this.idle < 3) && innerWidth === this.inner) return;
    this.faced = face; this.idle = 0; this.inner = innerWidth;
    const k = Math.min(2, devicePixelRatio || 1), W = Math.round(Math.max(280, Math.min(520, innerWidth * 0.36))), H = 56, c = this.can.getContext('2d')!;
    if (W !== this.wide || k !== this.k) { this.wide = W; this.k = k; this.can.width = W * k; this.can.height = H * k; this.can.style.width = `${W}px`; this.can.style.height = `${H}px`; }
    c.setTransform(k, 0, 0, k, 0, 0);
    c.clearRect(0, 0, W, H);
    const mid = W / 2, room = mid - 16, X = (a: number) => mid + (a / HALF) * room, soft = (x: number) => Math.min(1, Math.max(0, (Math.min(x, W - x) - 6) / 46));
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = 'rgba(0,0,0,0.75)'; c.shadowBlur = 3;
    c.strokeStyle = '#f3eee6'; c.lineWidth = 1.4;
    for (let i = 0; i < 24; i++) { const a = turn((i / 12) * Math.PI - face), x = X(a); if (Math.abs(a) > HALF) continue; c.globalAlpha = soft(x) * 0.55; c.beginPath(); c.moveTo(x, 2); c.lineTo(x, i % 6 ? 6 : 9); c.stroke(); }
    c.fillStyle = '#f3eee6';
    const here = this.had.map((b) => ({ b, a: turn(b.at - face) })).sort((p, q) => +(q.b.kind === 'ship') - +(p.b.kind === 'ship') || q.b.far - p.b.far), used: number[] = [];
    c.font = "600 15px 'Barlow Semi Condensed', sans-serif";
    const placed: { b: Bearing; a: number; x: number; clear: boolean }[] = [];
    // The nearest has first call on the room for its words.
    for (const { b, a } of [...here].reverse()) {
      const out = Math.abs(a) > HALF;
      if (out && !b.keep) continue;
      const x = out ? (a < 0 ? 12 : W - 12) : X(a);
      if (used.some((u) => Math.abs(u - x) < 23) && !b.keep) continue;
      placed.push({ b, a, x, clear: !used.some((u) => Math.abs(u - x) < 46) });
      used.push(x);
    }
    for (const [t, q] of POINTS) { const a = turn(q * Math.PI - face), x = X(a); if (Math.abs(a) > HALF || placed.some((p) => Math.abs(p.x - x) < 17)) continue; c.globalAlpha = soft(x); c.fillText(t, x, 22); }
    c.font = "600 14px 'Barlow Semi Condensed', sans-serif";
    this.shown = [];
    let ahead: (typeof placed)[number] | null = null;
    for (const p of placed.reverse()) {
      const { b, x, a } = p, out = Math.abs(a) > HALF, g = glyph(b.kind, k), z = glyphSize(b.kind) + 4;
      c.globalAlpha = out ? 0.95 : Math.max(0.25, soft(x)) * (b.over ? 0.5 : 1);
      c.drawImage(g, x - z / 2, 23 - z / 2, z, z);
      if (p.clear && !out) { c.fillStyle = '#f3eee6'; c.fillText(fmtDist(b.far), x, 46); }
      this.shown.push({ kind: b.kind, x: Math.round(x), far: b.far });
      if (!out && Math.abs(a) < 0.13 && (!ahead || Math.abs(a) < Math.abs(ahead.a))) ahead = p;
    }
    c.globalAlpha = 1; c.shadowBlur = 0;
    const t = ahead ? ahead.b.name : '';
    if (this.say.textContent !== t) this.say.textContent = t;
  }
}
