import type { Audio } from '../../audio';
import { GiftSound } from '../../strange/gifts-sound';

/** What it sounds like: somebody very large, a long way down, saying numbers. */
export class Count extends GiftSound {
  private own: Audio; constructor(a: Audio) { super(a); this.own = a; }
  /** One number, in so many syllables. `glad`: afterwards, when it has nothing left to fret about. */
  say(syllables: number, glad = 0, vol = 1) { const base = 46 * (1 + 0.5 * glad); for (let i = 0; i < Math.min(9, syllables); i++) { const f = base * [1, 1.19, 1.12, 1.33, 1, 0.94, 1.19, 1.06, 0.84][i]!, at = i * 0.3; this.tone(f, f * 0.94, 0.42, 0.5 * vol, { at, type: 'sawtooth', soft: 0.09, wet: 0.7, wobble: 2, hz: 5 }); this.tone(f * 2.02, f * 1.9, 0.36, 0.22 * vol, { at, soft: 0.08, wet: 0.8 }); } }
  /** Lost its place. */ lost() { this.tone(92, 31, 2.4, 0.7, { type: 'sawtooth', soft: 0.1, wet: 0.8, wobble: 9, hz: 6 }); this.tone(61, 40, 3, 0.5, { at: 0.2, soft: 0.4, wet: 0.7 }); this.own.groan(1.6); }
  /** A bead pushed along its rod. */ click(n = 0) { this.tone(900 + 60 * (n % 5), 300, 0.05, 0.14, { type: 'triangle', wet: 0.5 }); this.tone(1900, 1500, 0.02, 0.07, { at: 0.02 }); }
  /** The light on the player. */ look(k: number) { this.tone(360 + 420 * k, 380 + 440 * k, 0.16, 0.05 + 0.09 * k, { type: 'triangle', wet: 0.4, soft: 0.03 }); }
  knot() { this.tone(260, 60, 0.5, 0.4, { type: 'triangle', wet: 0.5 }); this.air(2400, 300, 0.5, 0.35, { wet: 0.5 }); }
  /** A star, on its way home. */ star(i: number) { const N = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; this.tone(330 * 2 ** (N[i % N.length]! / 12), 330 * 2 ** (N[i % N.length]! / 12), 1.5, 0.13, { type: 'triangle', soft: 0.005, wet: 0.9 }); }
  /** The heart of it, catching. */ light() { for (const [i, n] of [0, 7, 12, 16, 19, 24].entries()) this.tone(65.4 * 2 ** (n / 12), 65.4 * 2 ** (n / 12), 7 - i * 0.5, 0.3, { at: i * 0.24, soft: 0.9, wet: 0.8, type: i < 2 ? 'sawtooth' : 'triangle' }); this.air(200, 2600, 5, 0.3, { soft: 2, q: 0.5, wet: 0.8 }); }
  rush(k: number) { this.air(140 + 160 * k, 220 + 200 * k, 0.7, 0.16 * k, { q: 0.6, soft: 0.25 }); }
}
