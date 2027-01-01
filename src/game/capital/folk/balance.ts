import { Dial } from '../../../ui/dial';
import type { Ctx } from '../../field';

/** Holding something steady in a wind: the mark wanders, A and D pull it back, and it has to spend so many seconds inside the bright part. */
export class Balance {
  at = 0.5; private v = 0; private held = 0; private bad = 0; private t = 0; over = false; private dial = new Dial();
  constructor(private c: Ctx, private title: string, private need: number, private wild: number, private done: (ok: boolean) => void) {}
  get share() { return Math.min(1, this.held / this.need); }
  update(dt: number) {
    if (this.over) return; this.t += dt; const I = this.c.input, t = this.t, push = (Math.sin(t * 0.9) + 0.7 * Math.sin(t * 2.3 + 1) + 0.5 * Math.sin(t * 0.37 + 2)) * this.wild, pull = (I.held('KeyD' as never) ? 1 : 0) - (I.held('KeyA' as never) ? 1 : 0); this.v += (push * 0.55 + pull * 1.5 - this.v * 1.4) * dt; this.at = Math.min(1, Math.max(0, this.at + this.v * dt)); if (this.at <= 0 || this.at >= 1) this.v = 0;
    if (Math.abs(this.at - 0.5) < 0.17) this.held += dt; else this.bad += dt; const n = 10; this.dial.show({ name: `${this.title}: A pulls left, D pulls right`, sub: 'Keep the mark inside the bright part', at: this.at, zone: [0.33, 0.67], marks: Array.from({ length: n }, (_, i) => (i < this.share * n ? 'y' : '.')).join('') });
    if (this.held >= this.need) this.end(true); else if (this.bad > this.need * 1.3) this.end(false);
  }
  private end(ok: boolean) { this.stop(); this.done(ok); } stop() { if (this.over) return; this.over = true; this.dial.hide(); this.dial.dispose(); }
}
