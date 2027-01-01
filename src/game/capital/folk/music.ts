import { Rng, hash32 } from '../../../core/rng';
import { FEASTS, type Feast } from '../../../universe/capital/folk/feasts';
import type { PeopleId } from '../../../universe/peoples';
import { Band } from '../../steads/layers/nightlife/club';
import type { Ctx } from '../../field';

/**
 * What each people plays when nobody has asked them to. Every street of their wards has a tune coming out of it, and where two
 * meet, one hears both, which the peoples think of as a third tune. Notes are written a quarter of a second ahead and forgotten.
 */
interface Voice { scale: readonly number[]; root: number; bpm: number; wave: OscillatorType; cut: number; len: number; /** How often a step has a note at all. */ busy: number; slide: number; hall: number; drum: string }
const VOICE: Record<PeopleId, Voice> = {
  veshi: { scale: [0, 2, 5, 7, 9], root: 62, bpm: 84, wave: 'sine', cut: 2400, len: 0.9, busy: 0.5, slide: 0.94, hall: 0.9, drum: '1000001000100000' },
  korrum: { scale: [0, 3, 5, 7, 10], root: 43, bpm: 76, wave: 'sawtooth', cut: 620, len: 0.7, busy: 0.45, slide: 1, hall: 0.5, drum: '2000100020001010' },
  ithiri: { scale: [0, 2, 4, 7, 11], root: 74, bpm: 132, wave: 'triangle', cut: 5200, len: 0.5, busy: 0.72, slide: 1, hall: 1, drum: '0000000000000000' },
  tessar: { scale: [0, 2, 3, 6, 7, 9], root: 64, bpm: 108, wave: 'triangle', cut: 2100, len: 0.28, busy: 0.66, slide: 1.03, hall: 0.35, drum: '2010010020100100' },
  nuumi: { scale: [0, 2, 3, 7, 8], root: 69, bpm: 52, wave: 'sine', cut: 1500, len: 1.9, busy: 0.34, slide: 1, hall: 1, drum: '0000000000000000' },
  kyth: { scale: [0, 4, 7, 9, 14], root: 55, bpm: 96, wave: 'sawtooth', cut: 900, len: 0.5, busy: 0.85, slide: 1, hall: 0.6, drum: '1010101010101010' },
  thessil: { scale: [0, 2, 4, 7, 9], root: 57, bpm: 44, wave: 'sine', cut: 1100, len: 2.6, busy: 0.4, slide: 0.97, hall: 1, drum: '0000000010000000' },
  unowned: { scale: [0, 2, 4, 5, 7, 9], root: 67, bpm: 120, wave: 'square', cut: 1700, len: 0.13, busy: 0.6, slide: 1, hall: 0.2, drum: '1000100010001000' },
};
/** One bar after another of a people's own, always the same ones, so that a street can be known by it. */
function bars(w: PeopleId): (number | null)[] { const V = VOICE[w], r = new Rng(hash32(0x51c, w.length * 31 + w.charCodeAt(1))), out: (number | null)[] = []; let at = 2; for (let b = 0; b < 4; b++) for (let i = 0; i < 16; i++) { if (b === 2) { out.push(out[i]!); continue; } at = Math.max(0, Math.min(V.scale.length * 2 - 1, at + r.int(-2, 2))); out.push(i % 2 && !r.chance(V.busy * 0.55) ? null : r.chance(i % 4 ? V.busy : 0.95) ? V.root + V.scale[at % V.scale.length]! + 12 * Math.floor(at / V.scale.length) : null); } return out; }

export class Tune {
  readonly band: Band; private next = new Map<string, { t: number; i: number }>(); private notes = new Map<PeopleId, (number | null)[]>();
  constructor(c: Ctx) { this.band = new Band(c); }
  /** Goes on playing for as long as this is called every frame. `near` 0 to 1. */
  play(w: PeopleId, near: number) {
    if (near < 0.03 || !this.band.now) return; const V = VOICE[w]; let s = this.notes.get(w); if (!s) this.notes.set(w, (s = bars(w))); const step = 15 / V.bpm, now = this.band.now, q = this.at(w, now);
    while (q.t < now + 0.25) { const m = s[q.i % s.length]!, k = 0.026 * near * (w === 'korrum' ? 1.5 : w === 'kyth' ? 0.7 : w === 'unowned' ? 0.5 : 1); if (m !== null) { this.band.note(m, q.t, V.len * (q.i % 4 ? 1 : 1.5), k, V.wave, V.cut, V.hall, V.slide); if (w === 'kyth' && !(q.i % 4)) this.band.note(m - 12, q.t, 0.9, k * 0.8, 'sawtooth', 500, 0.5); } const d = V.drum[q.i % 16]!; if (d !== '0') this.drum(q.t, +d, near * 0.5, w === 'korrum' ? 90 : 210); q.t += step; q.i++; }
  }
  /** The drums of a feast. Gives the time to the beat a dancer should be on, in seconds: less than nothing if it has just gone. */
  feast(f: Feast, near: number) {
    const step = 15 / f.bpm, now = this.band.now || performance.now() / 1000, q = this.at(`f${f.id}`, now);
    while (q.t < now + 0.2) { const d = +f.beat[q.i % 16]!; if (d && near > 0.03) { this.drum(q.t, d, near, d > 1 ? 74 : 190); if (d > 1 && near > 0.3) this.band.hit(q.t, 0.05, 0.05 * near, 5200); } q.t += step; q.i++; }
  }
  /** How far off the nearest hard beat of a feast is, in seconds, and how long till the next. */
  beat(f: Feast): { off: number; next: number } { const step = 15 / f.bpm, now = this.band.now || performance.now() / 1000, q = this.at(`f${f.id}`, now); let off = 9, next = 9; for (let j = -16; j < 20; j++) { const i = (((q.i + j) % 16) + 16) % 16; if (f.beat[i] !== '2') continue; const t = q.t + j * step - now; if (Math.abs(t) < Math.abs(off)) off = t; if (t > 0 && t < next) next = t; } return { off, next }; }
  drum(t: number, hard: number, near: number, cut: number) { this.band.note(cut < 120 ? 33 : 45, t, 0.28, 0.13 * near * hard * 0.6, 'sine', 700, 0.3, 1.7); this.band.hit(t, 0.06, 0.05 * near * hard, cut * 9, 'bandpass'); }
  private at(k: string, now: number) { let q = this.next.get(k); if (!q || q.t < now - 1 || q.t > now + 4) this.next.set(k, (q = { t: now + 0.05, i: q ? (q.i + 15) & ~15 : 0 })); return q; }
  dispose() { this.band.dispose(); }
}
export { FEASTS };
