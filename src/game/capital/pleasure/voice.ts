import type { Ctx } from '../../field';
import { Band } from '../../steads/layers/nightlife/club';

/** Tunes of the Permitted Gardens: a note of the tune and its beats, the chord under each bar, beats to a bar, and beats a minute. All of them made up here. */
export interface Tune { line: readonly (readonly [midi: number, beats: number])[]; bass: readonly number[]; of: 3 | 4; bpm: number; /** Intervals over the bass for the off beats. */ minor?: readonly number[] }
const T = (s: string): [number, number][] => s.trim().split(/\s+/).map((q) => { const [n, b] = q.split('/'); return [n === '-' ? 0 : +n!, +(b ?? 1)]; });
export const TUNES = {
  /** What the big organ plays. */ fair: { of: 3, bpm: 172, bass: [48, 48, 43, 43, 53, 48, 43, 48, 48, 45, 50, 43, 53, 48, 43, 48], line: T('76/2 79 84/2 83 81 79 77 74/3 72 77 81 79/2 76 74 76 77 72/3 79 76 79 81/2 76 78 81 84 83/2 79 81 79 77 76 79 72 71 74 77 72/3') },
  /** By the lake, slowly. */ lake: { of: 3, bpm: 96, bass: [45, 50, 43, 48, 53, 50, 52, 45], minor: [3, 7], line: T('69/2 72 74/2 77 76/2 74 72/3 69/2 65 69 71 72 71/2 68 69/3') },
  /** The Level Field's own, which has no black keys in it. */ field: { of: 4, bpm: 112, bass: [48, 43, 53, 48, 48, 50, 43, 48], line: T('67 67 72/2 74 74 67/2 69 72 77 76 74/2 72/2 72 76 79/2 77 74 69/2 71 74 79 77 76/2 72/2') },
  /** What grows behind the hedge. */ crooked: { of: 3, bpm: 138, bass: [50, 45, 51, 46, 50, 41, 45, 50], minor: [3, 7], line: T('74 77 78 81/2 80 79 75 72 74/2 70 69 74 78 77/2 72 76 75 73 74/3') },
  song0: { of: 4, bpm: 152, bass: [45, 45, 41, 43, 45, 50, 52, 45], minor: [3, 7], line: T('69 69 72 76 74/2 72/2 77 76 74 72 71/2 67/2 69 72 76 81 79 77 74/2 76 74 72 71 69/4') },
  song1: { of: 4, bpm: 126, bass: [43, 48, 50, 43, 48, 45, 50, 43], line: T('74/2 71 74 76/3 72 78/2 76 74 71/4 72 76 79 81 79/2 76/2 78 74 72 69 67/4') },
  song2: { of: 3, bpm: 188, bass: [48, 53, 48, 43, 48, 53, 43, 48], line: T('72 76 79 81/2 77 79/2 76 74/3 72 76 79 84/2 81 79 77 74 72/3') },
} as const satisfies Record<string, Tune>;
export type TuneId = keyof typeof TUNES;
export const SONGS = ['Here Comes the Kettle', 'The Long Way Up', 'Mind Your Hats'] as const;
const KIND = { organ: ['square', 2100, 0.022], band: ['sawtooth', 1500, 0.028], crowd: ['sawtooth', 620, 0.04] } as const;
/** Plays one tune round and round off the game's own desk, as loudly as `vol` says this moment. */
export class Music {
  private id: TuneId | null = null; private next = 0; private i = 0; private beat = 0; private owed = 0; readonly band: Band;
  constructor(c: Ctx) { this.band = new Band(c); }
  play(id: TuneId | null, vol: number, how: keyof typeof KIND = 'organ') {
    const now = this.band.now; if (!id || vol < 0.02 || !now) { this.id = null; return; } const t: Tune = TUNES[id], b = 60 / t.bpm; if (this.id !== id || this.next < now - 0.5) { this.id = id; this.next = now + 0.05; this.i = this.beat = 0; this.owed = 0; }
    const [type, cut, loud] = KIND[how]; while (this.next < now + 0.28) {
      if (this.owed <= 0) { const q = t.line[this.i++ % t.line.length]!; this.owed = q[1]; if (q[0]) { this.band.note(q[0], this.next, q[1] * b * 0.92, loud * vol, type, cut, 0.3); if (how === 'organ') this.band.note(q[0] + 12, this.next, q[1] * b * 0.7, loud * vol * 0.5, 'triangle', 5200, 0.3); } }
      const bar = Math.floor(this.beat / t.of) % t.bass.length, n = this.beat % t.of, root = t.bass[bar]!; if (n === 0) { this.band.note(root, this.next, b * 0.9, loud * vol * 1.7, 'triangle', 900, 0.15); this.band.hit(this.next, 0.09, 0.03 * vol, 170, 'lowpass'); } else if (t.of === 3 || n !== 2) { for (const k of t.minor ?? [4, 7]) this.band.note(root + 12 + k, this.next, b * 0.45, loud * vol * 0.55, type, cut, 0.2); this.band.hit(this.next, 0.03, 0.012 * vol, 6000); } else this.band.note(root + 7 - 12, this.next, b * 0.9, loud * vol * 1.3, 'triangle', 800, 0.1);
      this.beat++; this.owed--; this.next += b;
    }
  }
  /** Something good has happened: four notes going up. */ cheer(k = 1) { const n = this.band.now; [67, 72, 76, 84].forEach((m, i) => this.band.note(m, n + i * 0.09, 0.3, 0.05 * k, 'square', 2600, 0.4)); this.band.roar(k); }
  dispose() { this.band.dispose(); }
}
