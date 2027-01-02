import { Dial } from '../../../ui/dial';
import type { Ctx } from '../../field';
import type { Tune } from './music';

/** Keeping time. Marks of a tune come along a bar; the right key as each one crosses the middle is a hit. Everything goes by the game's clock. */
export interface Song { /** Seconds between marks. */ gap: number; /** The keys, one for each mark. */ keys: readonly string[]; /** How far out a hit may be. */ near?: number; title: string }
const NAME: Record<string, string> = { Space: 'Space', KeyA: 'A', KeyD: 'D', KeyW: 'W', KeyS: 'S' };
export class Rhythm {
  private t = -1.6; private i = 0; private got: string[] = []; private miss = false; over = false; private dial: Dial;
  constructor(private c: Ctx, readonly song: Song, private tune: Tune, private on: (hit: boolean, i: number) => void, private done: (hits: number, of: number) => void) { this.dial = new Dial(); }
  get hits() { return this.got.filter((g) => g === 'y').length; } get at() { return this.i; } /** The key that is wanted next. */ get want() { return this.song.keys[this.i] ?? null; }
  /** 0 to 1 across the bar; the middle of the zone is the moment itself. */ get phase() { const g = this.song.gap; return Math.min(1, Math.max(0, 0.89 + (this.t - this.i * g) / g / 1.12)); }
  update(dt: number) {
    if (this.over) return; const S = this.song, g = S.gap, near = S.near ?? Math.min(0.2, g * 0.24), due = this.i * g; this.t += dt; const off = this.t - due, k = S.keys[this.i];
    if (k === undefined) { this.stop(); this.done(this.hits, S.keys.length); return; }
    const pressed = Object.keys(NAME).find((c) => this.c.input.pressed(c as never));
    if (pressed && Math.abs(off) < near * 2.2) this.mark(pressed === k && Math.abs(off) < near); else if (off > near) this.mark(false);
    this.dial.show({ name: `${S.title}: press ${NAME[S.keys[this.i] ?? k] ?? ''}`, sub: this.miss ? 'Wait until the mark is inside the bright part' : 'When the mark is inside the bright part', at: this.phase, zone: [0.89 - near / g / 1.12, 0.89 + near / g / 1.12], marks: [...this.got, ...S.keys.slice(this.i).map(() => '.')].join('').slice(0, 24) });
  }
  private mark(hit: boolean) { this.got.push(hit ? 'y' : 'n'); this.miss = !hit; this.on(hit, this.i); this.i++; void this.tune; }
  stop() { this.over = true; this.dial.hide(); this.dial.dispose(); }
}
