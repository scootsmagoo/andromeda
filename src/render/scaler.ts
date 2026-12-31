/**
 * Trades how fine the picture is for how smoothly it moves, one rung at a time, and climbs back when there is room.
 *
 * A screen that shows sixty pictures a second never reports better than 16.7 ms however idle the graphics card is, so the only way to find out
 * whether a finer picture would do is to try it. A try that fails is not repeated for a while, and for longer each time. And if coarser pictures
 * bring nothing (a processor out of breath, a laptop saving its battery), there is no point in putting up with them.
 */
export const RUNGS = [1, 0.92, 0.85, 0.78, 0.72, 0.66, 0.6, 0.52, 0.45] as const;
const SLOW = 23, WELL = 18.2, LOOK = 1600, CALM = 5000, REST = 60_000;

export class Scaler {
  rung = 0;
  avg = 16; private since = 0; private calm = 0;
  /** How long things have to go well before the next try, and how long ago the last one was. */
  private wait = CALM; private tried = Infinity;
  /** Where the way down began, and what a frame took then. */
  private from: { rung: number; avg: number } | null = null;
  private rest = 0;
  /** Nothing more to be had from here: as coarse as it gets, or coarser was tried and did not help. */
  get spent() { return this.rung === RUNGS.length - 1 || this.rest > 0; }
  /** Coarser was tried and did not help, so it is not the graphics card that is out of breath. */
  get idle() { return this.rest > 0; }
  constructor(rung = 0) { this.rung = Math.min(RUNGS.length - 2, rung); }
  get scale() { return RUNGS[this.rung]!; }

  /** A frame that took `ms`. True if the rung is another one now. */
  feed(ms: number): boolean {
    // A hitch says nothing about pixels.
    if (ms > 150) return false;
    this.avg += (ms - this.avg) * 0.05;
    this.since += ms; this.tried += ms; this.rest -= ms;
    this.calm = this.avg < WELL ? this.calm + ms : 0;
    if (this.since < LOOK) return false;
    const was = this.rung;
    if (this.avg > SLOW && this.rest <= 0) this.down();
    else if (this.avg < SLOW) { this.from = null; if (this.rung && this.calm > this.wait) { this.rung--; this.calm = this.tried = 0; } }
    if (this.rung === was) return false;
    this.since = 0;
    return true;
  }
  private down() {
    if (this.tried < 8000) { this.wait = Math.min(180_000, this.wait * 2); this.tried = Infinity; }
    this.from ??= { rung: this.rung, avg: this.avg };
    if (this.rung - this.from.rung >= 3 && this.avg > this.from.avg * 0.93) { this.rung = this.from.rung; this.from = null; this.rest = REST; return; }
    this.rung = Math.min(RUNGS.length - 1, this.rung + (this.avg > 55 ? 3 : this.avg > 36 ? 2 : 1));
  }
}
