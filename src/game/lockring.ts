/**
 * The lock: a light runs round a ring, and E has to go down while it is in the gap. Three gaps, each the other way round and a
 * little faster. This is only the sums; ui/lockring.ts draws it.
 */
export const TURN = Math.PI * 2;
export class Ring {
  /** Radians. */ at = 0;
  gap = 0; wide = 0; pace = 0;
  won = 0; lost = 0;
  constructor(private rnd: () => number, readonly need = 3, readonly hard = 1) { this.next(); }
  private next() {
    const way = this.won % 2 ? -1 : 1;
    this.wide = Math.max(0.42, 1.02 - 0.16 * this.won - 0.12 * this.hard);
    this.pace = way * (2.2 + 0.5 * this.won + 0.35 * this.hard);
    // Never so near that there is no time to see it.
    this.gap = (this.at + way * (1.9 + this.rnd() * 3) + TURN * 2) % TURN;
  }
  get done() { return this.won >= this.need; }
  /** It has had enough of being poked at. */ get jammed() { return this.lost >= 3; }
  tick(dt: number) { this.at = (((this.at + this.pace * dt) % TURN) + TURN) % TURN; }
  /** Whether the light is in the gap. */
  get in() { const d = Math.abs(((this.at - this.gap + Math.PI * 3) % TURN) - Math.PI); return d < this.wide / 2 + 0.05; }
  strike(): boolean { if (this.in) { this.won++; if (!this.done) this.next(); return true; } this.lost++; return false; }
}
