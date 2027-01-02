import { Band } from '../../steads/layers/nightlife/club';
import type { Ctx } from '../../field';

/**
 * The tune of the street: four bars that go round, each of which somebody here knows, and nobody knows all of. In three, because one walks
 * round corners in three. Notes are semitones from D; null holds the one before.
 */
export const PHRASES: Record<string, { name: string; who: string; notes: readonly (number | null)[] }> = {
  a: { name: 'The way in', who: 'the instrument maker', notes: [0, null, 4, 7, null, 4, 9, 7, 4, 2, null, null] },
  b: { name: 'The bit that goes round', who: 'the washing line on The Crook', notes: [4, 5, 7, 9, null, 12, 11, 9, 7, 9, null, null] },
  c: { name: 'The wrong turning', who: 'the two who argue at The Bent Spoon', notes: [12, null, 11, 9, 5, 9, 7, null, 3, 4, null, null] },
  d: { name: 'And home', who: 'the sexton', notes: [7, 9, 7, 4, null, 2, 4, 2, -3, 0, null, null] },
};
export const ORDER = ['a', 'b', 'c', 'd'] as const, BEAT = 0.3;
export class Voice {
  readonly band: Band; private ticks = [0, 0, 0, 0, 0]; private next = 0; private at = 0; private drip = 0;
  constructor(readonly c: Ctx) { this.band = new Band(c); }
  /** One phrase, as somebody would hum it. Returns how long it takes. */
  phrase(id: string, near = 1, t = this.band.now + 0.05, full = false): number {
    const P = PHRASES[id]; if (!P || !this.band.now) return 0; const B = this.band; let i = 0; while (i < P.notes.length) { const m = P.notes[i]; let l = 1; while (i + l < P.notes.length && P.notes[i + l] === null) l++; if (m !== null && m !== undefined) { B.note(74 + m, t + i * BEAT, l * BEAT * 1.3, 0.075 * near, 'triangle', 3200, 0.7); if (full) { B.note(62 + m, t + i * BEAT, l * BEAT, 0.04 * near, 'sawtooth', 900, 0.5); } } i += l; }
    if (full) for (let b = 0; b < 4; b++) { B.note([38, 43, 45, 38][b]!, t + b * 3 * BEAT, 0.8, 0.09 * near, 'triangle', 500, 0.3); for (const q of [1, 2]) { B.hit(t + (b * 3 + q) * BEAT, 0.05, 0.03 * near, 3200, 'bandpass'); B.note([57, 59, 61, 57][b]!, t + (b * 3 + q) * BEAT, 0.2, 0.03 * near, 'sawtooth', 1100, 0.4); } }
    return P.notes.length * BEAT;
  }
  /** Goes on and on, for a feast. `know` is how much of it the street has been taught back. */
  dance(near: number, know: readonly string[]) { const now = this.band.now; if (!now || near < 0.03) return; if (this.next < now) this.next = now + 0.05; while (this.next < now + 0.4) { const id = ORDER[this.at % 4]!; this.at++; this.next += know.includes(id) || know.length === 0 ? this.phrase(id, near, this.next, true) : this.phrase(id, near * 0.5, this.next); } }
  get beat() { return Math.max(0, this.band.now - this.next); }
  /** Five clocks, none of which agrees with the others, and each of which is sure. */
  clocks(dt: number, near: number) { if (near < 0.05) return; const every = [1, 0.97, 1.06, 0.5, 1.31]; for (let i = 0; i < 5; i++) if ((this.ticks[i]! -= dt) < 0) { this.ticks[i] = every[i]!; this.band.hit(this.band.now, 0.02, 0.05 * near, 1900 + i * 620, 'bandpass'); } }
  /** Water going somewhere, slowly. */
  water(dt: number, near: number) { if (near < 0.05 || (this.drip -= dt) > 0) return; this.drip = 0.22 + Math.random() * 0.5; this.c.audio.bubbles(1 + Math.floor(Math.random() * 2), near * 0.16); this.band.hit(this.band.now, 0.5, 0.012 * near, 700 + Math.random() * 500, 'bandpass'); }
  /** The big one. `k` 0 to 1. */
  toll(k: number) { const t = this.band.now; for (const [m, l, v] of [[38, 7, 0.2], [50, 5, 0.12], [53, 4, 0.07], [57, 3, 0.05], [62, 2, 0.04]] as const) this.band.note(m, t, l, v * k, 'sine', 3000, 1); this.band.hit(t, 0.06, 0.1 * k, 1400, 'bandpass'); }
  meow(near: number) { const t = this.band.now; this.band.note(79, t, 0.34, 0.03 * near, 'sawtooth', 2100, 0.4, 0.78); this.band.note(76, t + 0.2, 0.3, 0.02 * near, 'sawtooth', 1500, 0.4, 1.12); }
  dispose() { this.band.dispose(); }
}
