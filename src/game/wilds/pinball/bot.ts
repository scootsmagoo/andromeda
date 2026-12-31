import { R } from './plan';
import type { Sim } from './sim';

/** Plays by itself: not badly, not well. For the table when nobody is there, and for finding out whether the table is any good. */
export class Bot {
  private hold = [0, 0]; private pick = [0.7, 0.7]; private wait = 0;
  constructor(private sim: Sim, private rng: () => number = Math.random, /** 0 to 1. */ public skill = 0.8, /** Which of the six shots are worth having. */ private lit: (() => boolean[]) | null = null) {}
  /** How far along the flipper to let the ball come, for a shot the bot would like. Each side reaches some of them. */
  private choose() {
    const L = this.lit?.(), on = [[-1, -1, 0.1, 0.3, 0.7, 0.85], [0.85, 0.7, 0.48, 0.12, -1, -1]] as const; for (const s of [0, 1] as const) { const c = L ? on[s].filter((t, i) => t > 0 && L[i]) : []; this.pick[s] = c.length && this.rng() < this.skill ? Math.max(0.1, c[Math.floor(this.rng() * c.length)]! + (this.rng() + this.rng() - 1) * 0.3 * (1.15 - this.skill)) : 0.3 + 0.65 * this.rng(); }
  }
  update(dt: number) {
    const S = this.sim, want = [false, false];
    for (const b of S.balls) {
      if (b.held || b.way >= 0) continue;
      for (const f of S.flippers) {
        const p = f.p; if (p.lvl !== b.lvl) continue; const x = b.x - p.at[0], z = b.z - p.at[1], c = Math.cos(p.rest), s = Math.sin(p.rest), t = (x * c + z * s) / p.len, off = Math.abs(-x * s + z * c), above = z < x * (s / c) + 1;
        if (t < 0.2 || t > 1.25 || !above || off > R + 260 + Math.max(0, b.vz) * 0.03) continue;
        if (t > this.pick[p.side]! || (b.vz > 2500 && t > 0.3) || (b.vx * c > 1800 && t > 0.35)) want[p.side] = true;
      }
    }
    for (const s of [0, 1] as const) {
      if (want[s] && this.hold[s]! <= 0 && this.rng() < this.skill * dt * 60) { this.hold[s] = 0.2; this.choose(); }
      this.hold[s]! -= dt; S.flip(s, this.hold[s]! > 0);
    }
    if (S.waiting && (this.wait += dt) > 1.2) { this.wait = 0; S.plunge(0.55 + 0.45 * this.rng()); }
  }
}
