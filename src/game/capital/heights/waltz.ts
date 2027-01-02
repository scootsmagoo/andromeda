import { Rng } from '../../../core/rng';
import { Band } from '../../steads/layers/nightlife/club';
import type { Ctx } from '../../field';

/** What the quartet plays: a waltz that goes round and never quite gets home. Written a quarter of a second ahead and forgotten. */
const CHORDS = [[50, 57, 62, 66], [55, 62, 67, 71], [57, 61, 64, 69], [50, 57, 62, 66], [47, 54, 59, 62], [52, 59, 64, 67], [57, 61, 64, 67], [50, 57, 62, 66]] as const, SCALE = [74, 76, 78, 79, 81, 83, 85, 86, 88] as const;
export class Waltz {
  readonly band: Band; private next = 0; private i = 0; private line: (number | null)[];
  constructor(c: Ctx, seed: number, readonly beat = 0.44) { this.band = new Band(c); const r = new Rng(seed); let at = 3; this.line = Array.from({ length: 48 }, (_, i) => { at = Math.max(0, Math.min(SCALE.length - 1, at + r.int(-2, 2))); return i % 3 && r.chance(0.42) ? null : SCALE[at]!; }); }
  /** Goes on for as long as this is called every frame. `near` 0 to 1. */
  play(near: number) {
    const now = this.band.now; if (near < 0.03 || !now) return; if (this.next < now - 1 || this.next > now + 4) this.next = now + 0.05;
    while (this.next < now + 0.25) { const q = CHORDS[Math.floor(this.i / 3) % CHORDS.length]!, t = this.next, b = this.i % 3; if (!b) this.band.note(q[0] - 12, t, 0.7, 0.05 * near, 'triangle', 500, 0.4); else for (const n of q.slice(1)) this.band.note(n, t, 0.24, 0.014 * near, 'triangle', 1500, 0.5); const m = this.line[this.i % 48]; if (m) this.band.note(m, t, b ? 0.42 : 0.85, 0.022 * near, 'sawtooth', 1700, 0.9, 0.985); this.next += this.beat; this.i++; }
  }
  dispose() { this.band.dispose(); }
}
