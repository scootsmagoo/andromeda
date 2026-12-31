import { clamp } from '../core/math';
import { Rng } from '../core/rng';

/**
 * A battle for a town: a street of crossings from where the attackers came in to where the defenders will not go any
 * further, held one after the other. Rules only: who is near what is told to it, and what nobody is near is guessed.
 */

/** Which side: those who hold the town, and those who have come for it. */
export type Side = 0 | 1;
export interface Point { /** -1 is the defenders', 1 the attackers'. */ hold: number; owner: Side; /** Being fought over by people one can see. */ hot: boolean }
export const LETTERS = 'ABCDE';
/** What each person lost costs, out of 100, and how fast the rest wears away by itself. */
const TOLL = 1.7, WEAR = 0.1, UPPER = 0.075, ROUT = 1.5;
/** Seconds for one pair of boots more than the other side has to turn a crossing halfway. */
const TURN = 15;

export class Siege {
  readonly points: Point[];
  /** What each side has left to send. */
  readonly left: [number, number] = [100, 100];
  over: Side | null = null;
  t = 0;
  private rng: Rng; private next = 18;
  onTurn: (i: number, to: Side) => void = () => {};
  /** `n` crossings, letters from the attackers' end. Half of them have fallen already. */
  constructor(readonly n: number, seed: number, head = 0) {
    this.rng = new Rng(seed);
    const took = clamp(Math.floor(n / 2) + head, 1, n - 1);
    this.points = Array.from({ length: n }, (_, i) => { const owner: Side = i < took ? 1 : 0; return { hold: owner ? 1 : -1, owner, hot: false }; });
  }
  held(s: Side) { return this.points.reduce((k, p) => k + (p.owner === s ? 1 : 0), 0); }
  /** The crossing a side has to take next, or -1 if there is none left: they are taken in order. */
  goal(s: Side): number { if (s) { const i = this.points.findIndex((p) => p.owner === 0); return i; } let i = -1; this.points.forEach((p, k) => { if (p.owner === 1) i = k; }); return i; }
  /** And the one it stands to lose next. */
  brink(s: Side) { return this.goal(s ? 0 : 1); }
  /** Whether a side can take this one yet. */
  open(i: number, s: Side) { return this.goal(s) === i; }

  /** `near`: a crossing somebody is watching, and how many of each side stand at it. Everything else goes on out of sight. */
  step(dt: number, near: { i: number; n: readonly [number, number] } | null) {
    if (this.over !== null || dt <= 0) return;
    this.t += dt;
    this.points.forEach((p, i) => {
      p.hot = near?.i === i && near.n[0] + near.n[1] > 0;
      if (!p.hot) { p.hold += clamp((p.owner ? 1 : -1) - p.hold, -dt / 40, dt / 40); return; }
      const d = near!.n[1] - near!.n[0], to: Side = d > 0 ? 1 : 0;
      if (!d) return;
      if (p.owner !== to && !this.open(i, to)) return;
      this.turn(i, (clamp(d, -4, 4) / TURN) * dt);
    });
    if ((this.next -= dt) <= 0) { this.next = this.rng.range(20, 34); this.elsewhere(near?.i ?? -1); }
    const h = [this.held(0), this.held(1)] as const;
    for (const s of [0, 1] as const) { const e = s ? 0 : 1; this.lose(s, dt * (WEAR + UPPER * Math.max(0, h[e] - h[s]) + (h[s] === 0 ? ROUT : 0))); }
  }
  private turn(i: number, by: number) {
    const p = this.points[i]!; p.hold = clamp(p.hold + by, -1, 1);
    const to: Side = p.hold > 0 ? 1 : 0;
    // Changes hands once it is properly theirs, and not back and forth over the middle.
    if (p.owner !== to && Math.abs(p.hold) >= 0.6) { p.owner = to; this.onTurn(i, to); }
  }
  /** Round the corner somebody has made up their mind. */
  private elsewhere(but: number) {
    const s: Side = this.rng.chance(0.5 + (this.left[1] - this.left[0]) / 260) ? 1 : 0, i = this.goal(s);
    if (i < 0 || i === but || this.rng.chance(0.45)) return;
    // The last one is not lost behind anybody's back.
    if (this.held(s ? 0 : 1) <= 1) return;
    const p = this.points[i]!; p.owner = s; p.hold = s ? 0.7 : -0.7; this.onTurn(i, s);
  }
  /** Somebody is down. */
  fell(s: Side, n = 1) { this.lose(s, TOLL * n); }
  private lose(s: Side, k: number) {
    if (this.over !== null) return;
    this.left[s] = Math.max(0, this.left[s] - k);
    if (this.left[s] <= 0) this.over = s ? 0 : 1;
  }
  /** Settled in a hurry, with nobody there to see it. */
  finish(): Side { if (this.over === null) this.over = this.rng.chance(clamp(0.5 + (this.left[1] - this.left[0]) / 120 + (this.held(1) - this.held(0)) * 0.08, 0.06, 0.94)) ? 1 : 0; return this.over; }
}
