import type { Audio } from '../../audio';
import { RiverSound } from '../undertow/sound';

/** Notes the hollow is tuned to: each piece of ice that goes is the next one up. */
const TUNE = [196, 220, 246.9, 293.7, 329.6, 392, 440, 493.9, 587.3];
/** Ice, wind and a tune with a hole in it. The rush of the river is the one from the Undertow, which is after all also a river. */
export class IceSound {
  private r: RiverSound; private hums = 0; constructor(private audio: Audio) { this.r = new RiverSound(audio); }
  bed(k: number, speed: number, rough: number, wide: number) { this.r.bedAt(k, speed, rough, wide); }
  crest() { this.r.tone(330, 494, 0.35, 0.10, 0, 'triangle'); this.r.tone(494, 740, 0.5, 0.07, 0.08, 'sine'); }
  launch(k: number) { this.r.tone(180, 520, 0.55, 0.07 + 0.08 * k, 0, 'sine'); this.audio.whoosh(0.4 + 0.5 * k); }
  land(k: number) { this.r.tone(110, 42, 0.4, 0.25 * k + 0.08); this.audio.whoosh(0.5 + 0.4 * k); }
  points(n: number) { for (let i = 0; i < Math.min(6, n); i++) this.r.tone(523 * 2 ** ([0, 4, 7, 12, 16, 19][i]! / 12), 523 * 2 ** ([0, 4, 7, 12, 16, 19][i]! / 12), 0.4, 0.09, i * 0.07, 'triangle'); }
  halo(n: number) { const f = 392 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][n % 8]! / 12); this.r.tone(f, f, 0.6, 0.13, 0, 'triangle'); this.r.tone(f * 2, f * 2.01, 0.5, 0.06, 0.04); }
  crack(k = 1) { for (let i = 0; i < 4; i++) this.r.tone(900 - 170 * i + Math.random() * 300, 120, 0.09, 0.13 * k, i * 0.035 + Math.random() * 0.03, 'square', 0.002, 0.7); this.r.tone(95, 34, 0.9, 0.35 * k); this.audio.crash(0.25 * k, 1); }
  steam(k: number) { this.audio.whoosh(k); this.r.tone(70, 46, 1.4, 0.2 * k); }
  piece(n: number) { const f = TUNE[Math.min(n, 8)]!; this.r.tone(f, f, 2.4, 0.16, 0, 'triangle', 0.01, 1); this.r.tone(f * 1.5, f * 1.5, 2, 0.08, 0.12, 'sine', 0.02, 1); this.crack(0.6); }
  /** Somebody humming under the ice, always the same few notes. */
  hum(k: number) { const n = [0, 2, 4, 2, 0, 5, 4][this.hums++ % 7]!; this.r.tone(164.8 * 2 ** (n / 12), 163 * 2 ** (n / 12), 1.1, 0.10 * k, 0, 'sine', 0.2, 1); }
  spring() { [130.8, 196, 261.6, 329.6, 392, 493.9, 587.3, 784].forEach((f, i) => { this.r.tone(f, f * 1.002, 5.5 - i * 0.3, 0.10, i * 0.24, i < 2 ? 'sine' : 'triangle', 0.5, 1); }); }
  roar(k: number) { this.r.tone(52 + Math.random() * 14, 30, 1.3, 0.35 * k); this.audio.crash(0.16 * k, 1); }
  go() { [392, 392, 784].forEach((f, i) => this.r.tone(f, f, i < 2 ? 0.16 : 0.6, 0.14, i * 0.28, 'square', 0.005, 0.3)); }
  dispose() { this.r.dispose(); }
}
