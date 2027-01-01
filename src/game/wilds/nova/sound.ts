import type { Audio } from '../../audio';
import { GiftSound } from '../../strange/gifts-sound';

/** The sound of it: a fire as big as a county, a heart, and one second of nothing at all. */
export class Noise {
  readonly s: GiftSound; private bed: { low: GainNode; lowF: BiquadFilterNode; high: GainNode; src: AudioBufferSourceNode[]; all: AudioNode[] } | null = null; private hushed: { p: AudioParam; v: number } | null = null; private gone = false;
  constructor(private audio: Audio) { this.s = new GiftSound(audio); }
  /** What is always there: how near the fire is, and how much of the wall is behind them, 0 to 1. */
  tend(fire: number, wall: number) {
    const d = this.audio.desk; if (!d || this.gone) return; const c = d.ctx; if (!this.bed) {
      const n = c.sampleRate * 3, b = c.createBuffer(1, n, c.sampleRate), x = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { l = (l + 0.03 * (Math.random() * 2 - 1)) / 1.03; x[i] = l * 9 * Math.min(1, i / 4000, (n - i) / 4000); }
      const mk = (type: BiquadFilterType, f: number, rate: number) => { const s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; q.type = type; q.frequency.value = f; g.gain.value = 0; s.connect(q).connect(g).connect(d.out); s.start(); return { s, q, g }; }; const a = mk('lowpass', 160, 0.7), h = mk('bandpass', 900, 1.7); this.bed = { low: a.g, lowF: a.q, high: h.g, src: [a.s, h.s], all: [a.q, a.g, h.q, h.g] };
    }
    const B = this.bed, t = c.currentTime; B.low.gain.setTargetAtTime(0.55 * fire + 1.1 * wall, t, 0.2); B.lowF.frequency.setTargetAtTime(130 + 260 * fire + 520 * wall, t, 0.2); B.high.gain.setTargetAtTime(0.1 * fire * fire + 0.42 * wall * wall, t, 0.2);
  }
  /** One beat of it. */
  beat(k: number, age: number) { if (k < 0.02) return; const s = this.s; s.tone(58 + 10 * age, 31, 0.34, 0.6 * k, { soft: 0.01, wet: 0.3 }); s.tone(46, 27, 0.42, 0.42 * k, { at: 0.24 - 0.09 * age, soft: 0.01, wet: 0.3 }); s.air(90, 60, 0.3, 0.12 * k, { q: 0.8 }); }
  tied(n: number) { const f = 392 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][n % 8]! / 12); this.s.tone(f, f, 0.34, 0.16, { type: 'triangle', wet: 0.6 }); this.s.tone(f * 1.5, f * 1.5, 0.4, 0.09, { at: 0.07, type: 'triangle', wet: 0.7 }); this.s.air(1800, 700, 0.14, 0.12, { q: 2 }); }
  toot(seed: number, near: number) { const f = 233 * [1, 1.26, 1.5, 0.84, 1.12][seed % 5]!; this.s.tone(f, f * 0.98, 0.34, 0.1 * near, { type: 'sawtooth', wet: 0.4, soft: 0.02 }); this.s.tone(f * 1.26, f * 1.24, 0.34, 0.08 * near, { type: 'sawtooth', wet: 0.4, soft: 0.02 }); }
  /** A town, getting under way. */
  horn(k = 1) { for (const f of [65.4, 98, 130.8, 164.8]) this.s.tone(f, f * 0.99, 3.4, 0.13 * k, { type: 'sawtooth', soft: 0.25, wet: 0.9 }); }
  tick(k: number) { this.s.tone(620 + 500 * k, 560 + 460 * k, 0.09, 0.1, { type: 'square', wet: 0.2 }); }
  flare() { this.s.air(120, 900, 2.2, 0.75, { soft: 0.3, q: 0.6 }); this.s.tone(90, 34, 2.2, 0.5, { soft: 0.05, wet: 0.6 }); this.s.air(2400, 300, 1.4, 0.2, { at: 0.2 }); }
  thud(k = 1) { this.s.tone(120, 34, 0.5, 0.55 * k, { wet: 0.4 }); this.s.air(700, 110, 0.5, 0.4 * k, { q: 0.7, soft: 0.01 }); }
  /** One caught in the sail. */
  caught(n: number) { const f = 330 * 2 ** ([0, 3, 5, 7, 10, 12, 15, 17][n % 8]! / 12); this.s.air(3200, 500, 0.35, 0.3, { soft: 0.005 }); this.s.tone(f * 2, f * 2, 0.7, 0.12, { type: 'triangle', wet: 0.9 }); this.s.tone(f, f * 0.99, 0.5, 0.16, { wet: 0.6 }); this.s.tone(150, 60, 0.22, 0.3); }
  taut() { this.s.tone(82, 118, 0.7, 0.16, { type: 'sawtooth', soft: 0.1, wet: 0.3 }); this.s.air(500, 1300, 0.4, 0.14, { q: 3 }); }
  /** Everything it ever gave, going back in. */
  fall(secs: number) { this.s.air(200, 5200, secs, 0.5, { soft: secs * 0.92, q: 0.8 }); this.s.tone(60, 760, secs, 0.2, { soft: secs * 0.92, type: 'triangle' }); this.s.tone(30, 150, secs, 0.4, { soft: secs * 0.9 }); }
  /** Nothing whatever, ours or anybody's. It has to be given back. */
  hush(on: boolean) { const d = this.audio.desk, t = d?.ctx.currentTime ?? 0; if (on) { if (!d || this.hushed || !(d.out as GainNode).gain) return; const p = (d.out as GainNode).gain; this.hushed = { p, v: p.value }; p.cancelScheduledValues(t); p.setTargetAtTime(0, t, 0.03); } else if (this.hushed) { const { p, v } = this.hushed; this.hushed = null; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, 0.004); } }
  bang() { const s = this.s; s.tone(96, 18, 4.5, 0.95, { soft: 0.004, wet: 0.5 }); s.tone(52, 21, 6, 0.8, { at: 0.12, soft: 0.05, wet: 0.7 }); s.air(3600, 120, 2.6, 0.8, { soft: 0.004, q: 0.5 }); s.air(400, 50, 6, 1, { at: 0.2, soft: 0.3, q: 0.5, wet: 0.9 }); for (let i = 0; i < 6; i++) s.air(300 + Math.random() * 900, 80, 1.2, 0.4, { at: 0.4 + i * 0.33, soft: 0.05, q: 0.8 }); }
  /** The run has a tune, of a sort: it goes up as the wall comes on. */
  drum(i: number, hurry: number) { const s = this.s, f = [55, 55, 65.4, 55, 73.4, 65.4, 55, 49][i % 8]! * (hurry > 0.7 ? 1.122 : 1); s.tone(92, 38, 0.2, 0.36 + 0.2 * hurry, { wet: 0.15 }); if (i % 2 === 0) s.tone(f, f, 0.34, 0.13, { type: 'sawtooth', soft: 0.012, wet: 0.25 }); s.tone(f * 4 * (i % 4 === 3 ? 1.5 : 1), f * 4, 0.16, 0.035 + 0.05 * hurry, { type: 'sawtooth', wet: 0.5 }); if (i % 2) s.air(5200, 3000, 0.07, 0.11 + 0.1 * hurry, { soft: 0.003, q: 1.4 }); }
  surge() { this.s.air(300, 2600, 0.8, 0.34, { soft: 0.12, q: 1.4 }); this.s.tone(196, 588, 0.55, 0.12, { type: 'triangle', wet: 0.7 }); }
  roar() { this.s.air(140, 700, 1.6, 0.8, { soft: 0.4, q: 0.6 }); this.s.tone(70, 32, 1.6, 0.5, { soft: 0.2 }); }
  /** Afterwards. */
  dawn() { [65.4, 98, 130.8, 196, 246.9, 293.7, 392, 493.9, 587.3].forEach((f, i) => this.s.tone(f, f * 1.002, 11 - i * 0.6, i < 3 ? 0.1 : 0.06, { at: i * 0.28, soft: 1.8, type: i < 2 ? 'sawtooth' : 'triangle', wet: 1 })); }
  chirp() { this.s.tone(988, 987, 0.5, 0.028, { wet: 1 }); this.s.tone(49, 40, 0.25, 0.16, { wet: 0.4 }); }
  chatter(high: boolean) { for (let i = 0; i < 3; i++) this.s.tone((high ? 720 : 300) * (1 + i * 0.13), (high ? 760 : 280), 0.06, 0.03, { at: i * 0.08, type: 'square', wet: 0.3 }); }
  dispose() { this.gone = true; this.hush(false); const B = this.bed; if (B) { for (const q of B.src) { q.stop(); q.disconnect(); } for (const q of B.all) q.disconnect(); this.bed = null; } this.s.dispose(); }
}
