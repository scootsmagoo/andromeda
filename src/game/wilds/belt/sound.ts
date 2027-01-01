import type { Audio } from '../../audio';
import { GiftSound } from '../../strange/gifts-sound';

/** Five notes that go well one after another, however many of them there are. */
const STEP = [0, 2, 4, 7, 9];
const hz = (n: number) => 262 * 2 ** ((STEP[n % 5]! + 12 * Math.floor(n / 5)) / 12);
/** The noises of the belt: rock on rock, a near miss, and a mountain with something wrong inside it. */
export class BeltSound {
  private s: GiftSound; constructor(audio: Audio) { this.s = new GiftSound(audio); }
  /** A near miss: air, though there is none, and a note that climbs with the chain. */
  shave(n: number, near: number) { const f = hz(Math.min(n, 14)); this.s.air(420, 2600 + near * 1800, 0.26, 0.2 + 0.14 * near, { q: 1.6, soft: 0.08 }); this.s.tone(f, f * 1.003, 0.5, 0.12, { at: 0.04, type: 'triangle', wet: 0.6 }); if (n > 4) this.s.tone(f * 1.5, f * 1.5, 0.4, 0.05, { at: 0.08, wet: 0.7 }); }
  /** The chain has been cashed, or lost. */
  bank(n: number) { for (let i = 0; i < Math.min(n, 6); i++) this.s.tone(hz(i + 3), hz(i + 3), 0.35, 0.07, { at: i * 0.055, type: 'triangle', wet: 0.7 }); }
  lost() { this.s.tone(330, 140, 0.3, 0.09, { type: 'triangle' }); }
  /** Two hills meeting. Felt more than heard. */
  knock(near: number) { if (near < 0.03) return; this.s.tone(62, 24, 1.6, 0.6 * near, { wet: 0.7 }); this.s.tone(118, 40, 0.5, 0.3 * near, { wet: 0.4 }); this.s.air(420, 70, 1.4, 0.4 * near, { soft: 0.02, wet: 0.8 }); }
  seam(k: number) { this.s.tone(180 + 240 * k, 120, 0.12, 0.1, { type: 'sawtooth', wet: 0.3 }); this.s.air(2400, 900, 0.12, 0.12, { q: 2 }); }
  burst(near: number) { this.s.air(1800, 90, 1.3, 0.5 * near, { soft: 0.01, wet: 0.8 }); this.s.tone(120, 30, 1.1, 0.55 * near, { wet: 0.6 }); [784, 988, 1175, 1568].forEach((f, i) => this.s.tone(f, f, 0.8, 0.05 * near, { at: 0.12 + i * 0.07, wet: 0.9 })); }
  /** Somebody has switched their engines on, not far behind. */
  wake() { for (let i = 0; i < 3; i++) this.s.tone(90, 240, 0.5, 0.14, { at: i * 0.22, type: 'sawtooth', wet: 0.5 }); this.s.tone(1240, 1240, 0.09, 0.1, { at: 0.1, type: 'square' }); this.s.tone(1240, 1240, 0.09, 0.1, { at: 0.28, type: 'square' }); }
  storm(k: number) { this.s.air(70, 170, 2.6, 0.34 * k, { soft: 1.2, wet: 0.8 }); this.s.tone(38, 52, 2.4, 0.3 * k, { soft: 1, wobble: 4, hz: 5 }); }
  siren() { this.s.tone(420, 760, 0.55, 0.12, { type: 'sawtooth', soft: 0.08, wet: 0.8 }); this.s.tone(760, 420, 0.55, 0.12, { at: 0.55, type: 'sawtooth', soft: 0.08, wet: 0.8 }); }
  rumble(k: number) { this.s.tone(46, 30, 0.9, 0.3 * k, { soft: 0.1, wobble: 9, hz: 13, wet: 0.4 }); this.s.air(240, 70, 0.9, 0.24 * k, { soft: 0.2, wet: 0.4 }); }
  clamp() { this.s.tone(1400, 300, 0.7, 0.16, { type: 'sawtooth', wet: 0.7 }); this.s.tone(84, 28, 1.4, 0.5, { wet: 0.6 }); this.s.air(3000, 200, 0.9, 0.3); }
  go() { [392, 523, 784].forEach((f, i) => this.s.tone(f, f, 0.5, 0.12, { at: i * 0.09, type: 'triangle', wet: 0.6 })); }
  mark(good: boolean) { this.s.tone(good ? 1046 : 660, good ? 1050 : 640, 0.35, 0.1, { type: 'triangle', wet: 0.6 }); }
  won() { this.s.won(); }
  /** The tether: thrown, caught, taut, and let go. */
  shoot() { this.s.air(700, 3800, 0.3, 0.2, { q: 2 }); this.s.tone(300, 900, 0.22, 0.1, { type: 'triangle' }); }
  hook() { this.s.tone(210, 96, 0.35, 0.32, { type: 'square', wet: 0.4 }); this.s.tone(1900, 1500, 0.07, 0.1, { type: 'square' }); }
  creak(k: number) { const f = 70 + 60 * k; this.s.tone(f, f * 1.3, 0.5, 0.09 * k + 0.02, { type: 'sawtooth', soft: 0.2, wobble: 8, hz: 11, wet: 0.5 }); }
  sling(k: number) { this.s.tone(110, 520, 0.32, 0.2, { type: 'triangle' }); this.s.air(300, 3000, 0.55, 0.3 * k + 0.1, { soft: 0.1 }); }
  smash(k: number) { this.s.tone(140, 26, 0.9, 0.5 * k, { wet: 0.5 }); this.s.air(1600, 110, 0.8, 0.4 * k, { soft: 0.01 }); }
  dispose() { this.s.dispose(); }
}
