import { TAU, clamp } from '../../../core/math';
import type { Audio } from '../../audio';

type Desk = NonNullable<Audio['desk']>;
/** A small waltz for a machine with a horn. Semitones from A, one to a beat, null for a rest. */
const TUNE: readonly (number | null)[] = [7, 12, 16, 19, null, 16, 17, 14, 11, 7, null, null, 9, 12, 17, 21, null, 17, 19, 16, 12, 7, null, null, 7, 12, 16, 19, null, 24, 23, 19, 17, 14, null, 11, 12, null, 7, 4, null, 7, 12, null, null, null, null, null], BASS = [0, 7, 7, 0, 7, 7, 5, 9, 9, 7, 11, 11];
export const BEAT = 0.36;

/** Everything in there that makes a noise. It all goes by the time of day, so it slows when the day does, and it can be played backwards. */
export class Noise {
  private lost = false; private going: { stop(): void }[] = []; private hum: { g: GainNode; f: BiquadFilterNode; o: OscillatorNode; o2: OscillatorNode } | null = null; private lid: BiquadFilterNode | null = null; private bus: GainNode | null = null; private lastTick = 0;
  constructor(private audio: Audio) {}
  private get desk(): Desk | null { if (this.lost) return null; const d = this.audio.desk; if (d && !this.bus) { const c = d.ctx; this.bus = c.createGain(); this.lid = c.createBiquadFilter(); this.lid.type = 'lowpass'; this.lid.frequency.value = 18000; this.bus.connect(this.lid).connect(d.out); } return d; }
  private note(f0: number, f1: number, v: number, secs: number, type: OscillatorType = 'sine', hall = 0.2, late = 0) {
    const d = this.desk; if (!d || v < 0.0015) return; const c = d.ctx, t = c.currentTime + late, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(Math.max(20, f0), t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + secs); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + secs); o.connect(g).connect(this.bus!); let h: GainNode | null = null; if (hall) { h = c.createGain(); h.gain.value = hall; g.connect(h).connect(d.hall); } o.start(t); o.stop(t + secs + 0.02); o.onended = () => { o.disconnect(); g.disconnect(); h?.disconnect(); };
  }
  private noise(secs: number, shape: (t: number) => number, v: number, cut: [number, number], late = 0) {
    const d = this.desk; if (!d) return; const c = d.ctx, n = Math.floor(c.sampleRate * secs), b = c.createBuffer(1, n, c.sampleRate), x = b.getChannelData(0); let s = 0; for (let i = 0; i < n; i++) { s = (s + 0.09 * (Math.random() * 2 - 1)) / 1.03; x[i] = (s * 2.4 + (Math.random() - 0.5) * 0.35) * shape(i / n); }
    const q = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), h = c.createGain(), t = c.currentTime + late; q.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(cut[0], t); f.frequency.exponentialRampToValueAtTime(cut[1], t + secs); g.gain.value = v; h.gain.value = 0.5; q.connect(f).connect(g).connect(d.out); g.connect(h).connect(d.hall); q.start(t); q.onended = () => { q.disconnect(); f.disconnect(); g.disconnect(); h.disconnect(); }; this.going.push(q);
  }
  /** `loud` 0 to 1: the clock is always there, and at the end it is all there is. */
  tick(second: number, loud: number) { const now = performance.now(); if (now - this.lastTick < 45) return; this.lastTick = now; const f = second % 2 ? 1750 : 1350; this.note(f, f * 0.6, 0.03 + 0.16 * loud, 0.045, 'square', 0.25); this.note(f * 0.14, f * 0.09, 0.05 + 0.3 * loud, 0.14, 'sine', 0.4); }
  strike(v = 0.5) { for (const [m, k, s] of [[1, 1, 4.5], [2.02, 0.5, 3], [2.98, 0.34, 2.2], [4.17, 0.2, 1.4], [5.43, 0.12, 0.9]] as const) this.note(196 * m, 195 * m, v * k * 0.42, s, 'sine', 0.8); }
  bell(v: number) { this.note(2140, 2120, v * 0.13, 0.12, 'triangle', 0.3); this.note(3260, 3250, v * 0.07, 0.09, 'sine', 0.3); }
  music(beat: number, v: number, slow: number) { const n = TUNE[((beat % TUNE.length) + TUNE.length) % TUNE.length], b = BASS[((beat % 12) + 12) % 12]!, hz = (s: number) => 440 * 2 ** (s / 12) * slow; if (n !== null && n !== undefined) { this.note(hz(n), hz(n), v * 0.13, 0.75, 'triangle', 0.35); this.note(hz(n + 12), hz(n + 12), v * 0.05, 0.35, 'sine', 0.35); } this.note(hz(b - 24 + 5), hz(b - 24 + 5), v * (beat % 3 ? 0.05 : 0.1), 0.4, 'triangle', 0.1); }
  smash(v: number) { for (let i = 0; i < 7; i++) this.note(1800 + i * 640, 1500 + i * 520, v * 0.06, 0.09 + i * 0.02, 'square', 0.2, i * 0.012); this.noise(0.25, (t) => (1 - t) ** 3, v * 0.5, [5000, 900]); }
  /** The engine, by how hard it is pushed and how near; and how much of everything gets through, 0 to 1. */
  update(push: number, near: number, open: number) {
    const d = this.desk; if (!d) return; const c = d.ctx, t = c.currentTime;
    if (!this.hum) { const o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g).connect(this.bus!); o.start(); o2.start(); this.hum = { g, f, o, o2 }; }
    const H = this.hum, beat = 0.75 + 0.25 * Math.sin(t * TAU * (1.2 + push * 3)); H.o.frequency.setTargetAtTime(38 + push * 30, t, 0.2); H.o2.frequency.setTargetAtTime(57.4 + push * 47, t, 0.2); H.f.frequency.setTargetAtTime(110 + 520 * push * near, t, 0.2); H.g.gain.setTargetAtTime((0.025 + 0.16 * near) * (0.35 + push) * beat * open, t, 0.05);
    this.lid!.frequency.setTargetAtTime(240 + 17000 * clamp(open, 0, 1) ** 2, t, 0.15);
  }
  bang() { this.noise(6, (t) => Math.min(1, t * 90) * Math.exp(-t * 4.2) + 0.16 * Math.exp(-t * 1.4) * (1 - t), 1.5, [7000, 70]); this.note(95, 22, 0.9, 2.6, 'sine', 0.5); this.note(44, 20, 0.7, 4.5, 'sine', 0.3); }
  /** All of that, the wrong way round. */
  unbang(secs: number) { this.noise(secs, (t) => t ** 5 * (t > 0.985 ? (1 - t) / 0.015 : 1), 1.3, [90, 9000]); this.note(24, 120, 0.35, secs, 'sine', 0.3); }
  whirl(secs: number) { this.noise(secs, (t) => Math.sin(Math.PI * t) ** 2 * 0.5, 0.5, [500, 4200]); }
  dispose() { this.lost = true; for (const s of this.going) try { s.stop(); } catch { /* It had finished. */ } this.hum?.o.stop(); this.hum?.o2.stop(); this.hum?.o.disconnect(); this.hum?.o2.disconnect(); this.hum?.g.disconnect(); this.hum?.f.disconnect(); this.bus?.disconnect(); this.lid?.disconnect(); }
}
