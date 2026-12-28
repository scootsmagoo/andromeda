import type { Contact } from '../render/traffic';
import { berthing } from './flight';

/** Seconds of holding on to get through somebody's airlock, and how far through that the grapples bite. */
export const FORCE = 4, BITE = 0.3;
/** Metres between hulls within which the grapples reach: as far off as the ship keeps by itself, and a bit. */
export const grip = (c: { radius: number }) => berthing(c as Contact) + 70 + c.radius * 0.15;

export type Moment = 'throw' | 'bite' | 'in' | 'slip';

/** Holding on to a ship that would rather you did not. Only the arithmetic: src/render/grapple.ts has the cables. */
export class Breach {
  contact: Contact | null = null;
  /** 0 to 1. */
  t = 0;
  bitten = false;

  /**
   * One step. `held` is the key, `c` the ship within reach that has said no, if any, and `gap` the metres to the
   * one being held on to. Says when something has happened.
   */
  update(dt: number, held: boolean, c: Contact | null, gap: (c: Contact) => number): Moment | null {
    const on = this.contact;
    if (!on) {
      if (!held || !c) return null;
      this.contact = c;
      this.t = 0;
      this.bitten = false;
      return 'throw';
    }
    // The cables stretch further than they throw.
    if (!on.boardable || gap(on) > grip(on) * 1.8 + 60) return this.drop();
    this.t += held ? dt / FORCE : (-dt / FORCE) * 1.6;
    if (this.t <= 0) return this.drop();
    // A ship in dock has to be dragged out into the open first.
    if (this.t >= 1 && on.snug && this.bitten) { this.t = 0.99; return null; }
    if (this.t >= 1) { this.t = 1; return 'in'; }
    if (!this.bitten && this.t >= BITE) { this.bitten = true; return 'bite'; }
    return null;
  }
  private drop(): Moment { this.t = 0; return 'slip'; }
  /** Forgets about it. Call once 'in' or 'slip' has been dealt with. */
  clear() { this.contact = null; this.t = 0; this.bitten = false; }
}
