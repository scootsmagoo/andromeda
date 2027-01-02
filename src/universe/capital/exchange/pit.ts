import { Rng } from '../../../core/rng';

/**
 * Open outcry, as a game: eight people round a pit, each with something to shout, and about a minute and a quarter until the bell.
 * `day` is a day's work: buy what is offered too cheap and sell to whoever bids too much. `run` is selling to the Ministry's buyers faster than they
 * get their nerve back. `prop` is the other side of it: nothing that is thrown may reach the floor. Pure; the room draws it and the tests play it.
 */
export type Job = 'day' | 'run' | 'prop';
export const PLACES = 8, BELL = 75, LOTS = 5;
export interface Call { /** 1 if they sell, so that one buys. */ side: 1 | -1; at: number; left: number; life: number }
const WORDS = { up: ['Something good about slats!', 'The Ministry is ordering!', 'He has been seen smiling!'], down: ['Something bad about slats!', 'There is a window open on Nine!', 'The glue is the wrong glue!'] };
export class Pit {
  t = 0; /** What it is really worth, and what the board says, which is a moment behind. */ fair = 100; shown = 100; lots = 0; cash = 0; /** Nerve of the Ministry's buyers, or the price that has to hold. */ bar = 100; streak = 0; taken = 0; over: 'won' | 'lost' | null = null; /** What was shouted last, and how long ago. */ word = ''; wordAt = -9;
  readonly calls: (Call | null)[] = Array.from({ length: PLACES }, () => null); private wait = 1.2; private push = 0; private next: number; private r: Rng;
  constructor(readonly job: Job, seed: number, /** 0 as it is, and up to 1 kinder after a few tries. */ readonly ease = 0) { this.r = new Rng(seed); this.next = 14 + this.r.next() * 6; if (job === 'prop') this.bar = 70; }
  get left() { return Math.max(0, BELL - this.t); }
  /** What a day has come to: all of it, with what is still held let go at the board's price. */ get score() { return this.cash + this.lots * this.shown; }
  step(dt: number) {
    if (this.over) return; const r = this.r, J = this.job; this.t += dt; this.fair += (r.next() - 0.5) * 2.6 * Math.sqrt(dt) + this.push * dt; this.push *= Math.exp(-dt / 5); this.shown += (this.fair - this.shown) * Math.min(1, dt * 1.6);
    if (J === 'day' && this.t > this.next && this.left > 8) { const up = r.chance(0.5); this.word = r.pick(up ? WORDS.up : WORDS.down); this.wordAt = this.t; this.push = (up ? 1 : -1) * r.range(1.6, 2.8); this.next = this.t + r.range(15, 22); }
    for (let i = 0; i < PLACES; i++) { const q = this.calls[i]; if (q && (q.left -= dt) <= 0) { this.calls[i] = null; if (J === 'run') { this.streak = 0; this.bar = Math.min(100, this.bar + 3 - this.ease); } if (J === 'prop') { this.streak = 0; this.bar -= 7 - 2.5 * this.ease; } } }
    if (J === 'run') this.bar = Math.min(100, this.bar + dt * (0.55 - 0.3 * this.ease));
    if ((this.wait -= dt) <= 0) { const late = Math.min(1, this.t / BELL); this.wait = J === 'day' ? r.range(0.7, 1.5) : J === 'run' ? r.range(1.0, 1.9) : r.range(1.9, 2.9) - 0.75 * late; const free = this.calls.map((q, i) => (q ? -1 : i)).filter((i) => i >= 0); if (free.length > 2) { const i = r.pick(free), life = J === 'day' ? r.range(3.2, 5) : J === 'run' ? r.range(3, 4.2) + this.ease : r.range(4.4, 5.6) + this.ease, side: 1 | -1 = J === 'day' ? (r.chance(0.5) ? 1 : -1) : J === 'run' ? -1 : 1; this.calls[i] = { side, at: Math.round(J === 'day' ? this.fair + side * r.range(-5.5, 4.5) : J === 'run' ? 60 + this.bar * 0.4 : this.bar), left: life, life }; } }
    if (J === 'run' && this.bar <= 0) this.over = 'won'; if (J === 'prop' && this.bar < 25) this.over = 'lost'; if (!this.over && this.t >= BELL) this.over = J === 'run' ? 'lost' : 'won';
  }
  /** Why a call cannot be taken, or null. */ why(i: number): string | null { const q = this.calls[i]; if (!q || this.over) return 'Too late'; if (this.job === 'day' && Math.abs(this.lots + q.side) > LOTS) return q.side > 0 ? `You have ${LOTS} already. Sell some first` : `You owe ${LOTS} already. Buy some first`; return null; }
  take(i: number): boolean { if (this.why(i)) return false; const q = this.calls[i]!; this.calls[i] = null; this.taken++; this.streak++; if (this.job === 'day') { this.lots += q.side; this.cash -= q.side * q.at; } else if (this.job === 'run') this.bar -= 4.2 + Math.min(6, this.streak) * 0.75 + this.ease * 2; else this.bar = Math.min(100, this.bar + 1.6); return true; }
}
/** Credits for a day's work: never a loss, never much, and a little less each time. Buying whatever is cheapest makes about 85; the top is for somebody who reads the board and the shouting as well. */
export const wage = (score: number, days: number) => Math.round(Math.min(650, Math.max(0, score) * 3.7 + 60) / (1 + Math.min(20, days) * 0.12));
/** Slips: which pit each is for, and what running them pays. */
export const SLIPS = 6, RUN_TIME = 80; export const slipPay = (done: number, left: number, runs: number) => Math.round((done * 32 + (done >= SLIPS ? 60 + left * 2 : 0)) / (1 + Math.min(20, runs) * 0.1));
