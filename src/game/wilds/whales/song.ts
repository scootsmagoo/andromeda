import type { Note } from './voice';

/** What the herd asks for, one phrase after another: each is the last one grown a little. */
export const PHRASES: readonly (readonly Note[])[] = [['L', 'M', 'H'], ['L', 'M', 'H', 'M'], ['H', 'M', 'L', 'M', 'H']];
/** Seconds between notes as they are sung, and the wait before a phrase is sung again. */
export const BEAT = 0.72, REST = 1.1;
export type Heard = 'right' | 'phrase' | 'song' | 'wrong';
/**
 * Call and answer. The whale sings a phrase, and waits as long as it takes to be answered. A wrong note is only a wrong note: it sings the
 * phrase again, and nothing is lost.
 */
export class Song {
  phrase = 0; /** Notes of this phrase answered. */ got = 0; /** Notes the whale has sung so far, when it is singing. */ sung = 0; private wait = REST; /** Has the player's turn come? */ yours = false;
  constructor(readonly all: readonly (readonly Note[])[] = PHRASES) {}
  get notes(): readonly Note[] { return this.all[Math.min(this.phrase, this.all.length - 1)]!; }
  get done() { return this.phrase >= this.all.length; }
  /** Time goes by. Returns the note the whale sings now, if it does. */
  tick(dt: number): Note | null {
    if (this.done || this.yours || (this.wait -= dt) > 0) return null;
    if (this.sung >= this.notes.length) { this.yours = true; return null; }
    this.wait = this.sung === this.notes.length - 1 ? BEAT * 0.8 : BEAT; return this.notes[this.sung++]!;
  }
  /** The player sings. Anything before the whale has finished is only joining in. */
  answer(n: Note): Heard | null {
    if (this.done || !this.yours) return null;
    if (n !== this.notes[this.got]) { this.again(REST); return 'wrong'; }
    if (++this.got < this.notes.length) return 'right';
    this.phrase++; this.again(REST * 2.6); return this.done ? 'song' : 'phrase';
  }
  again(wait: number) { this.got = this.sung = 0; this.yours = false; this.wait = wait; }
}
