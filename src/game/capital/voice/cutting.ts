import '../../../ui/desk.css';
import './cutting.css';
import { shot } from '../../../render/capital/voice-pics';
import { AWAKE, LONG, MOST, REELS, check, fault, lengthOf, shotsOf, wordsOver, type Clip, type Verdict } from '../../../universe/capital/voice/cut';
import { el } from '../../../ui/dom';

/** The cutting bench. Six reels of six shots; drag over the shots to cut a piece out; put at most four pieces one after the other; send it out. */
export interface BenchHooks { /** What was on the bench. */ cut: readonly Clip[]; /** Whether anybody checks it before it goes out. */ checked: boolean; click(ok: boolean): void; close(): void; send(cut: Clip[], v: Verdict): void }
const W = 124, H = 82;
export class Bench {
  readonly el: HTMLElement; private cut: Clip[]; private view = el('canvas'); private over = el('p'); private line = el('div', 'vc-cut'); private head = el('b'); private said = el('p', 'desk-news'); private out: HTMLButtonElement; private playing = -1; private idle: [number, number] = [0, 0]; private from: [number, number] | null = null; private raf = 0; private t0 = performance.now(); private marks: HTMLButtonElement[][] = [];
  constructor(private on: BenchHooks) {
    this.cut = on.cut.map((c) => ({ ...c })); this.view.width = 480; this.view.height = 320; this.said.setAttribute('role', 'status');
    const B = (t: string, go: () => void) => { const b = el('button', '', t); b.type = 'button'; b.onclick = go; return b; }; this.out = B('Send it out', () => this.send()); const play = B('Watch it', () => { this.playing = this.cut.length ? 0 : -1; this.t0 = performance.now(); });
    const reels = REELS.map((R, r) => { const row = R.shots.map((q, i) => { const c = this.thumb(r, i), b = el('button', '', c); b.type = 'button'; b.title = q.t; b.setAttribute('aria-label', `${R.name}: ${q.t}`);
      b.onpointerdown = (e) => { e.preventDefault(); b.focus(); this.from = [r, i]; this.mark(r, i, i); }; b.onpointerenter = () => { this.idle = [r, i]; this.playing = -1; this.t0 = performance.now(); if (this.from?.[0] === r) this.mark(r, this.from[1], i); }; b.onfocus = () => { this.idle = [r, i]; this.playing = -1; }; b.onkeydown = (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); if (this.from?.[0] === r) this.take(r, this.from[1], i); else { this.from = [r, i]; this.mark(r, i, i); } }; return b; }); this.marks.push(row); return el('div', 'vc-reel', el('b', '', R.name), el('div', 'vc-strip', ...row)); });
    const up = (e: PointerEvent) => { if (!this.from) return; const [r, a] = this.from, t = document.elementFromPoint(e.clientX, e.clientY)?.closest('button'), i = this.marks[r]!.findIndex((b) => b === t); if (i >= 0) this.take(r, a, i); else { this.from = null; this.mark(-1, 0, 0); } };
    this.el = el('section', 'desk vc', el('div', 'desk-box', el('header', '', el('div', 'desk-tabs', el('b', '', 'The evening news')), play, this.out, B('Leave', () => on.close())), this.said, el('div', 'vc-main', el('div', 'vc-view', this.view, this.over, el('p', 'vc-rule', `Drag across the shots of a reel to cut a piece. At least two pieces and at most ${MOST}; ${LONG - 4} to ${LONG} shots in all.`), on.checked ? el('p', 'vc-rule', `Ablett Tace checks it: he watches the first ${AWAKE} shots, sleeps, and wakes for the last one. Those are marked red.`) : el('p', 'vc-rule', 'Nobody checks it now.')), el('div', 'vc-reels', ...reels), el('div', 'vc-line', el('header', '', this.head), this.line))));
    this.el.setAttribute('role', 'dialog'); this.el.setAttribute('aria-label', 'The cutting bench'); this.el.onpointerup = up; this.lay(); const go = () => { if (!this.el.isConnected && this.raf) { this.raf = 0; return; } this.raf = requestAnimationFrame(go); this.paint(); }; this.raf = requestAnimationFrame(() => { this.raf = requestAnimationFrame(go); });
  }
  private thumb(r: number, i: number) { const c = el('canvas'); c.width = W; c.height = H; shot(c.getContext('2d')!, W, H, r, i, 1.1, 1.7); return c; }
  private mark(r: number, a: number, b: number) { this.marks.forEach((m, k) => m.forEach((q, i) => q.classList.toggle('in', k === r && i >= Math.min(a, b) && i <= Math.max(a, b)))); }
  private take(r: number, a: number, b: number) { this.from = null; this.mark(-1, 0, 0); if (this.cut.length >= MOST) return this.tell(`There is room for ${MOST} pieces. Take one out first.`, false); this.cut.push({ r, a: Math.min(a, b), b: Math.max(a, b) }); this.tell(''); this.on.click(true); this.lay(); }
  private tell(t: string, ok = true) { this.said.textContent = t; this.said.classList.toggle('bad', !ok); if (!ok) this.on.click(false); }
  private lay() {
    const n = lengthOf(this.cut), total = n; let at = 0; this.head.textContent = `The programme: ${n} of ${LONG} shots`; this.line.replaceChildren(...(this.cut.length ? this.cut.map((c, k) => { const shots = Array.from({ length: c.b - c.a + 1 }, (_, i) => { const q = this.thumb(c.r, c.a + i); q.title = REELS[c.r]!.shots[c.a + i]!.t; if (this.on.checked && (at < AWAKE || at === total - 1)) q.classList.add('seen'); at++; return q; }), b = (t: string, label: string, go: () => void, off = false) => { const e = el('button', '', t); e.type = 'button'; e.disabled = off; e.setAttribute('aria-label', label); e.onclick = () => { go(); this.on.click(true); this.lay(); }; return e; }; const move = (d: number) => { const [x] = this.cut.splice(k, 1); this.cut.splice(k + d, 0, x!); }; return el('div', 'vc-clip', el('div', 'vc-shots', ...shots), el('div', '', b('Earlier', 'Move earlier', () => move(-1), !k), b('Later', 'Move later', () => move(1), k === this.cut.length - 1), b('Take out', 'Take out', () => { this.cut.splice(k, 1); }))); }) : [el('p', 'vc-none', 'Nothing yet.')])); this.out.disabled = !!fault(this.cut); this.out.title = fault(this.cut) ?? '';
  }
  private paint() {
    const g = this.view.getContext('2d')!, t = performance.now() / 1000, s = (performance.now() - this.t0) / 1000; let r = this.idle[0], i = this.idle[1], k = s % 2.6, over = `${REELS[r]!.name}: ${REELS[r]!.shots[i]!.t.toLowerCase()}`;
    if (this.playing >= 0 && this.cut.length) { const all = shotsOf(this.cut), n = Math.floor(s / 1.6), q = all[n]; if (!q) this.playing = -1; else { r = q.r; i = q.i; k = s % 1.6; let m = 0; for (const c of this.cut) { m += c.b - c.a + 1; if (n < m) { over = `Hester Vale says: “${wordsOver(c)}”`; break; } } } }
    shot(g, 480, 320, r, i, k, t % 3600); if (this.over.textContent !== over) this.over.textContent = over;
  }
  private send() { const f = fault(this.cut); if (f) return this.tell(f, false); const v = check(this.cut, this.on.checked); if (!v.pass) { if (!this.on.checked) return void this.on.send(this.cut, { pass: true, kind: shotsOf(this.cut).filter((q) => q.k < 0).length >= 5 ? 'true' : 'mild', truth: 5 }); return this.tell(`Ablett Tace has sent it back. ${v.why}.`, false); } this.on.send(this.cut, v); }
  dispose() { cancelAnimationFrame(this.raf); this.raf = 0; }
}
