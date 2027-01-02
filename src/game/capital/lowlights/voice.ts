import type { Ctx } from '../../field';
import { Band } from '../../steads/layers/nightlife/club';

/**
 * The house bands of the Low Lights. Six steps to every two beats, so that everything can swing; each tune is a function of the step it is
 * on. The beat is the game's own, so whoever is on the stage and whoever is in the pit agree about where it falls.
 */
export type Tune = 'lounge' | 'crawl' | 'tango' | 'hocus' | 'torch' | 'march' | 'anthem' | 'wrong' | 'drunk';
/** What they stand up for. Eight bars of it, one note a beat, 0 for holding on; over 60. */
export const ANTHEM: readonly number[] = [0, 0, 4, 4, 7, 7, 4, -99, 5, 5, 9, 7, 4, -99, 2, -99, 0, 0, 4, 4, 7, 7, 12, -99, 11, 9, 7, 5, 4, 2, 0, -99];
const BPM: Record<Tune, number> = { lounge: 84, crawl: 92, tango: 116, hocus: 104, torch: 72, march: 108, anthem: 92, wrong: 138, drunk: 78 };
const BLUES = [0, 0, 5, 0, 7, 5, 0, 7] as const, CRAWL = [[0, 12], [2, 15], [3, 16], [5, 12], [8, 10], [9, 12], [14, 7], [15, 10], [17, 12], [20, 3], [21, 4], [23, 7]] as const;
const TANGO = [12, -99, 11, 12, 15, -99, 14, 12, 11, -99, 8, 11, 12, -99, -99, -99, 15, -99, 14, 15, 19, -99, 17, 15, 14, -99, 11, 14, 12, -99, -99, -99] as const, TCH = [[0, 3, 7], [-1, 5, 7], [-1, 2, 7], [0, 3, 7]] as const;
const TORCH = [[0, 7, 5], [6, 10, 2], [9, 12, 7], [18, 11, 3], [21, 12, 3], [24, 8, 8], [33, 7, 3], [36, 5, 9], [48, 3, 5], [54, 7, 3], [57, 10, 6], [66, 8, 3], [69, 7, 3], [72, 3, 6], [78, 2, 3], [81, 0, 12]] as const, TORCHB = [0, 5, 7, 0] as const;
export class Pit {
  readonly band: Band; tune: Tune | null = null; /** Beats since it began. */ beat = 0; private last = -1; vol = 1; /** How pleased everybody is, 0 to 1: more brass. */ heat = 0; private gap = 0;
  constructor(private c: Ctx, band?: Band) { this.band = band ?? new Band(c); }
  play(t: Tune | null, from = 0) { if (this.tune === t && !from) return; this.tune = t; this.beat = from; this.last = Math.ceil(from * 3) - 1; }
  get bpm() { return this.tune ? BPM[this.tune] : 60; }
  /** Where in the beat it is, 0 to 1. */ get frac() { return this.beat - Math.floor(this.beat); }
  tick(dt: number, speed = 1) { const t = this.tune; if (!t) return; this.beat += (Math.min(dt, 0.1) * BPM[t] * speed) / 60; const s = Math.floor(this.beat * 3); if (s <= this.last) return; this.last = s; if (this.vol < 0.03 || !this.c.audio.desk) return; this.step(t, s, this.band.now + 0.02, 20 / BPM[t] / speed); }
  /** A roll of the drum, and a bump at the end of it. */
  sting(k = 1) { const b = this.band, t = b.now; for (let i = 0; i < 9; i++) b.hit(t + i * 0.045, 0.06, (0.03 + i * 0.008) * k * this.vol, 1500, 'bandpass'); b.note(33, t + 0.42, 0.5, 0.3 * k * this.vol, 'sine', 300, 0.1, 2.4); b.hit(t + 0.42, 0.9, 0.12 * k * this.vol, 5200); }
  private brass(ns: readonly number[], t: number, len: number, v: number, slide = 0.94) { for (const n of ns) { this.band.note(n, t, len, v * this.vol, 'sawtooth', 1500 + 1500 * this.heat, 0.35, slide); } }
  private step(t: Tune, s: number, at: number, sec: number) {
    const b = this.band, v = this.vol, i = s % 12, bar = Math.floor(s / 12), q = i % 3 === 0;
    const kick = (k = 1) => b.note(34, at, 0.2, 0.3 * k * v, 'sine', 260, 0.05, 3), snare = (k = 1) => { b.hit(at, 0.16, 0.1 * k * v, 1700, 'bandpass'); b.hit(at, 0.08, 0.05 * k * v, 5000); }, tick = (k = 1) => b.hit(at, 0.045, 0.035 * k * v, 7600);
    if (t === 'lounge') { const r = 45 + BLUES[bar % 8]!; if (q) b.note(r + [0, 4, 7, 9][i / 3]!, at, sec * 2.6, 0.13 * v, 'triangle', 500, 0.1); if (q || i % 3 === 2) tick(q ? 0.7 : 1); if (i === 5 || i === 9) for (const n of [16, 19, 22]) b.note(r + n, at, sec * 2, 0.022 * v, 'triangle', 1700, 0.5); if ((s * 7) % 11 < 3) b.note(r + 24 + [0, 3, 5, 7, 10][(s * 5) % 5]!, at, sec * 2.2, 0.028 * v, 'sine', 2600, 0.6); }
    else if (t === 'crawl') { const k = 48 + [0, 0, 5, 0, 5, 5, 0, 7][bar % 8]!; if (i === 0 || i === 6) kick(); if (i === 3 || i === 9) snare(1.1); if (i === 11) kick(0.7); if (i % 3 !== 1) tick(); if (q) b.note(k - 12 + [0, 3, 5, 6][i / 3]!, at, sec * 2.8, 0.2 * v, 'sawtooth', 380, 0.05); if (i === 8 || i === 9) this.brass([k + 12, k + 16, k + 22], at, sec * (i === 9 ? 2.4 : 0.9), 0.03 + 0.025 * this.heat); const p = s % 24; for (const [w, n] of CRAWL) if (w === p) b.note(k + 12 + n, at, sec * 2.6, 0.075 * v, 'sawtooth', 1300, 0.45, 0.93); }
    else if (t === 'tango') { const e = Math.floor((s % 48) / 1.5), on = s % 1.5 === 0 || s % 3 === 2, c = TCH[bar % 4]!; if (i === 0 || i === 3 || i === 6 || i === 9 || i === 11) { b.note(36 + c[0]! + (i === 6 ? 7 : 0), at, sec * 1.8, 0.17 * v, 'triangle', 600, 0.1); if (i !== 11) for (const n of c) b.note(60 + n, at, sec * 1.1, 0.025 * v, 'square', 1200, 0.25); } if (q) tick(); if (i === 9 || i === 11) snare(0.5); void e; if (on && s % 3 !== 1) { const m = TANGO[Math.floor((s % 48) / 3) * 2 + (s % 3 ? 1 : 0)]!; if (m > -50) b.note(60 + m, at, sec * 2.6, 0.06 * v, 'sawtooth', 1700, 0.5, 0.97); } }
    else if (t === 'hocus') { const k = [57, 56, 55, 52][bar % 4]!; if (i === 0) b.note(k - 24, at, sec * 11, 0.14 * v, 'triangle', 300, 0.3); b.note(k + [0, 3, 7, 12, 7, 3, 0, 3, 8, 12, 8, 3][i]! + 12, at, sec * 2.5, 0.035 * v, 'sine', 4200, 0.9); if (i === 6) b.note(k - 12, at, sec * 4, 0.07 * v, 'sawtooth', 300, 0.3); if (i === 9 && bar % 2) for (const n of [0, 3, 6]) b.note(k + 24 + n, at, sec * 4, 0.018 * v, 'sine', 5000, 1); if (q) tick(0.5); }
    else if (t === 'torch') { const r = 41 + TORCHB[Math.floor(bar / 1) % 4]!; if (i === 0) b.note(r - 5, at, sec * 6, 0.2 * v, 'triangle', 420, 0.2); if (i === 6) b.note(r + 2, at, sec * 5, 0.13 * v, 'triangle', 420, 0.2); if (q) for (const n of [0, 3, 7, 10]) b.note(r + 19 + n, at, sec * 2.9, 0.017 * v, 'triangle', 1500, 0.5); if (i === 3 || i === 9) b.hit(at, 0.3, 0.025 * v, 3000); const p = s % 96; for (const [w, n, l] of TORCH) if (w === p) { b.note(64 + n, at, sec * l, 0.12 * v, 'triangle', 2600, 0.9, 0.95); b.note(64.06 + n, at + 0.03, sec * l, 0.05 * v, 'sawtooth', 1100, 0.9, 0.94); } }
    else if (t === 'march') { if (i === 0 || i === 6) kick(); if (i === 3 || i === 9) { snare(1.3); } if (i === 8 || i === 11 || (bar % 4 === 3 && i > 5)) snare(0.45); if (q) b.note(36 + (i % 6 ? 7 : 0) + [0, 0, 5, 7][bar % 4]!, at, sec * 1.8, 0.16 * v, 'sawtooth', 420, 0.05); const k = 60 + [0, 0, 5, 7][bar % 4]!; if (bar % 2 === 0 ? i === 0 || i === 2 || i === 3 : i === 6 || i === 9) this.brass([k, k + 4, k + 7], at, sec * (i === 3 || i === 9 ? 2.6 : 1.2), 0.04, 0.88); if (bar % 4 === 1 && i >= 6) b.note(k + 12 + (i - 6), at, sec * 1.4, 0.05 * v, 'sawtooth', 1800, 0.4); }
    else { const n = ANTHEM.length, m = Math.floor(s / 3) % n, a = ANTHEM[m]!, k = 60; if (t === 'anthem') { if (q && a > -50) { for (const e of [0, -12]) b.note(k + a + e, at, sec * 3, 0.07 * v, 'sawtooth', 1500, 0.5); } if (q && m % 2 === 0) { kick(0.6); b.note(36 + (m % 4 ? 7 : 0), at, sec * 2.5, 0.12 * v, 'sawtooth', 400, 0.2); } if (q && m % 4 === 3) snare(0.6); }
      else if (t === 'wrong') { if (q) b.note(m % 2 ? 48 : 36 + (m % 4 ? 7 : 0), at, sec * 1.6, 0.17 * v, 'sawtooth', 460, 0.05); if (i % 6 === 3) { snare(0.8); for (const e of [0, 4, 7]) b.note(60 + e, at, sec, 0.03 * v, 'square', 1500, 0.2); } if (q && a > -50) this.brass([k + 12 + a], at, sec * 1.9, 0.09, 0.9); if (s % 3 === 2 && a > -50) b.note(k + 12 + a + 1, at, sec * 0.9, 0.05 * v, 'sawtooth', 2000, 0.3); tick(); }
      else if (q && a > -50) { for (const e of [0, 0.3, -12.2]) b.note(53 + a + e + 0.6 * Math.sin(s * 1.7), at + Math.random() * 0.09, sec * 3.4, 0.035 * v, 'sawtooth', 620, 0.5, 0.94); } }
  }
  /** Comes in after a while, for somebody who was only passing. */
  rest(dt: number, t: Tune, after = 2) { if (this.tune) { this.gap = 0; return; } if ((this.gap += dt) > after) this.play(t); }
  dispose() { this.tune = null; this.band.dispose(); }
}
