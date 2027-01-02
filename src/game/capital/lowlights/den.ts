import * as THREE from 'three';
import type { Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import type { HallDeck } from '../../../render/inside-two-deck';
import { css } from '../../../render/steads/nightlife-room';
import { LOWLIGHTS } from '../../../universe/capital/lowlights/names';
import { freshLow, mendLow, type LowSave } from '../../../universe/capital/lowlights/save';
import type { Site } from '../../../universe/sites';
import type { TalkOption } from '../../../ui/talk';
import type { Ctx } from '../../field';
import type { Live } from '../../steads/layers/nightlife/club';
import { raise } from '../../towns/inside/two-host';
import { reignOf } from '../reign';
import { Pit } from './voice';

const mended = new WeakSet<object>();
export function low(c: Pick<Ctx, 'bag'>): LowSave { const b = c.bag<LowSave>('prime-lowlights', freshLow); if (!mended.has(b)) { mendLow(b); mended.add(b); } return b; }
/** What every room of the ward has to hand. */
export class Den {
  readonly rng: Rng; readonly pit: Pit; readonly seed: number;
  constructor(readonly c: Ctx, readonly key: string, readonly name: string, readonly light: Rgb) { this.seed = hash32(0x10e1, [...key].reduce((n, q) => (n * 31 + q.charCodeAt(0)) | 0, 5)); this.rng = new Rng(this.seed); this.pit = new Pit(c); }
  get s() { return low(this.c); } get reign() { return reignOf(this.c); } get grip() { return this.reign.grip('lowlights'); } get css() { return css(this.light); }
  /** His flags are down here. */ get free() { return !this.reign.flies('lowlights'); }
  get clock() { return this.c.deals.p.clock; }
  keep() { this.c.keep(); }
  earn(n: number) { this.c.deals.earn(n); this.c.audio.coin(); }
  /** A deed of the ward's: counted, felt, paid for, and worth less every time. Returns how often it has been done. */
  deed(word: string, by: number, pay: number, why: string): number { const n = this.reign.do(`lowlights.${word}`), k = 1 / (1 + 0.6 * (n - 1)); this.reign.sway('lowlights', Math.round(by * k * 10) / 10, why); if (pay) this.earn(Math.round(pay * k)); this.keep(); return n; }
  friend(n: number) { this.s.friend = Math.max(0, Math.min(100, this.s.friend + n)); this.keep(); }
  /** One of its people says something and there is no more to it. */
  tell(h: Live, who: string, title: string, line: string, more: TalkOption[] = [], bye = 'I see') { h.ask(who, title, line, [...more, h.bye(bye)], this.css); }
}
export type Make = (d: HallDeck, h: Live, D: Den) => Generator<void, void>;
/** Goes in from the street. `dir` is the door, from the middle of the planet, and `h` how high it stands. */
export function enter(c: Ctx, key: keyof typeof LOWLIGHTS, make: Make, dir: THREE.Vector3, h: number) {
  if (c.room) return null; const q = LOWLIGHTS[key], D = new Den(c, key, q.name, q.light as unknown as Rgb);
  const room = raise(c, { what: 'great', purpose: 'pleasure', name: q.name, town: 'The Low Lights', style: 'iron', seed: D.seed, scheme: { key: `low${key}` } as never, block: null as never }, (d, r) => { r.after(() => D.pit.dispose()); r.each(() => { if ((r as Live).busy && c.armed.drawn && c.walker) c.armed.draw(false, c.walker); }); return make(d, r as Live, D); });
  c.enter(room, { id: `low${key}`, kind: 'outpost', seed: D.seed, name: `${q.name}, The Low Lights`, hint: '', radius: 20, dir: dir.clone().normalize(), h: h - 90, turn: 0, tier: 1 } as unknown as Site); return room;
}
