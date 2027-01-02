import type { FieldSave } from './field-save';

/**
 * What the player has already had their hands on, away from any site: finds taken from the ground, boxes emptied, bushes picked.
 * All of it is a number made from where the thing is, so nothing has to be written down until it is gone.
 */
const TAKEN = 1500, PICKED = 400;
/** Seconds of play until a picked plant has something on it again. */
export const REGROW = 900;
export class Touched {
  private from: number[] | null = null; private set = new Set<number>();
  constructor(private save: () => FieldSave, private clock: () => number, private changed: () => void = () => {}) {}
  private get list() { const s = this.save(); s.taken ??= []; if (s.taken !== this.from) { this.from = s.taken; this.set = new Set(s.taken); } return s.taken; }
  /** Gone for good. The oldest are forgotten in the end, and somebody will have left another. */
  taken(id: number) { void this.list; return this.set.has(id); }
  take(id: number) {
    const l = this.list;
    if (this.set.has(id)) return;
    l.push(id); this.set.add(id);
    while (l.length > TAKEN) this.set.delete(l.shift()!);
    this.changed();
  }
  /** 0 just after it was picked, up to 1 once it has grown back. */
  grown(id: number): number {
    const s = this.save(), p = s.picked?.find((x) => x[0] === id);
    return p ? Math.max(0, Math.min(1, (this.clock() - p[1]) / REGROW)) : 1;
  }
  pick(id: number) {
    const s = this.save();
    s.picked = [...(s.picked ?? []).filter((x) => x[0] !== id && this.clock() - x[1] < REGROW), [id, Math.round(this.clock())] as [number, number]].slice(-PICKED);
    this.changed();
  }
}
