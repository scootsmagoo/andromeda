import type { Audio } from '../audio';

/** The noises the nine powers make. Each is a handful of oscillators that see themselves out; with no sound there is nothing to do. */
export class GiftSound {
  private live = new Set<AudioScheduledSourceNode>();
  constructor(private audio: Audio) {}
  private get d() { return this.audio.desk; }
  private play(src: AudioScheduledSourceNode, gain: GainNode, t0: number, t1: number, wet = 0.4) {
    const d = this.d!; gain.connect(d.out); if (wet > 0) { const w = d.ctx.createGain(); w.gain.value = wet; gain.connect(w); w.connect(d.hall); src.addEventListener('ended', () => w.disconnect()); }
    this.live.add(src); src.addEventListener('ended', () => { this.live.delete(src); gain.disconnect(); src.disconnect(); }); src.start(t0); src.stop(t1);
  }
  /** One voice: frequency from `a` to `b` over `s` seconds, `at` seconds from now. */
  tone(a: number, b: number, s: number, vol: number, o: { at?: number; type?: OscillatorType; wet?: number; soft?: number; wobble?: number; hz?: number } = {}) {
    const d = this.d; if (!d) return; const c = d.ctx, t = c.currentTime + (o.at ?? 0), q = c.createOscillator(), g = c.createGain(), in_ = Math.min(o.soft ?? 0.012, s * 0.5);
    q.type = o.type ?? 'sine'; q.frequency.setValueAtTime(Math.max(12, a), t); q.frequency.exponentialRampToValueAtTime(Math.max(12, b), t + s);
    if (o.wobble) { const l = c.createOscillator(), k = c.createGain(); l.frequency.value = o.hz ?? 6; k.gain.value = o.wobble; l.connect(k); k.connect(q.frequency); l.start(t); l.stop(t + s); l.addEventListener('ended', () => { l.disconnect(); k.disconnect(); }); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + in_); g.gain.exponentialRampToValueAtTime(0.0001, t + s); q.connect(g); this.play(q, g, t, t + s + 0.02, o.wet);
  }
  private noise: AudioBuffer | null = null;
  /** Air: a band of noise sliding from `a` to `b`. */
  air(a: number, b: number, s: number, vol: number, o: { at?: number; q?: number; soft?: number; wet?: number } = {}) {
    const d = this.d; if (!d) return; const c = d.ctx, t = c.currentTime + (o.at ?? 0);
    if (!this.noise || this.noise.sampleRate !== c.sampleRate) { this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const x = this.noise.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; }
    const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.noise; n.loop = true; f.type = 'bandpass'; f.Q.value = o.q ?? 1.2; f.frequency.setValueAtTime(a, t); f.frequency.exponentialRampToValueAtTime(b, t + s);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(o.soft ?? 0.05, s * 0.6)); g.gain.exponentialRampToValueAtTime(0.0001, t + s); n.connect(f); f.connect(g); n.addEventListener('ended', () => f.disconnect()); this.play(n, g, t, t + s + 0.02, o.wet);
  }
  pinch() { this.tone(900, 2600, 0.35, 0.16, { type: 'triangle' }); this.air(600, 5200, 0.4, 0.18, { q: 3 }); this.tone(2600, 3100, 0.09, 0.14, { at: 0.36, type: 'square', wet: 0.6 }); }
  squeak(near = 1, seed = 0) { const f = 1900 + (seed % 9) * 160; this.tone(f, f * 1.5, 0.07, 0.07 * near, { type: 'triangle', wet: 0.1 }); this.tone(f * 1.35, f * 0.9, 0.09, 0.06 * near, { at: 0.08, type: 'triangle', wet: 0.1 }); }
  regrow() { this.tone(180, 620, 0.45, 0.16, { type: 'triangle', wobble: 40, hz: 14 }); this.tone(700, 90, 0.12, 0.12, { at: 0.44 }); }
  seed() { this.tone(70, 220, 1.2, 0.3, { soft: 0.4 }); [262, 330, 392, 523, 659].forEach((f, i) => this.tone(f, f * 1.004, 1.6, 0.06, { at: 0.12 * i, soft: 0.08, wet: 0.9 })); this.air(220, 900, 1.1, 0.12, { soft: 0.5 }); }
  hum() { this.tone(98, 98.6, 2.4, 0.09, { soft: 1, wet: 0.7, wobble: 2.4, hz: 0.7 }); }
  burst() { [523, 392, 330, 196].forEach((f, i) => this.tone(f, f * 0.98, 0.5, 0.08, { at: i * 0.07, wet: 0.8 })); this.air(1400, 260, 0.5, 0.2); this.tone(160, 48, 0.4, 0.3); }
  whistle() { this.tone(1150, 1750, 0.32, 0.14, { soft: 0.05, wobble: 18, hz: 9, wet: 0.9 }); this.tone(1750, 1240, 0.42, 0.14, { at: 0.36, soft: 0.05, wobble: 22, hz: 8, wet: 0.9 }); this.tone(1240, 2050, 0.6, 0.15, { at: 0.82, soft: 0.05, wobble: 26, hz: 8, wet: 1 }); this.air(1500, 2000, 1.4, 0.03, { q: 9 }); }
  /** It answers. `k` 0 to 1 is how near. */
  whale(k: number) { for (const [f, d, v] of [[41, 0, 0.5], [62, 0.1, 0.34], [123, 0.25, 0.16], [246, 0.4, 0.07]] as const) { this.tone(f * 0.72, f * 1.35, 1.7, v * k, { at: d, soft: 0.6, wobble: f * 0.03, hz: 4, wet: 1 }); this.tone(f * 1.35, f * 0.6, 2.3, v * k, { at: d + 1.6, soft: 0.3, wobble: f * 0.04, hz: 5, wet: 1 }); } this.air(60, 160, 3.6, 0.35 * k, { soft: 1.2 }); }
  gulp() { this.tone(150, 38, 0.5, 0.5, { wet: 0.6 }); this.air(500, 90, 0.45, 0.3); this.tone(60, 34, 0.8, 0.4, { at: 0.2 }); }
  fall() { this.air(240, 2200, 0.9, 0.24, { soft: 0.5 }); this.tone(420, 130, 0.8, 0.08, { type: 'triangle' }); this.tone(1568, 1568, 0.5, 0.05, { wet: 0.9 }); }
  touchdown() { this.tone(110, 46, 0.22, 0.32, { wet: 0.2 }); this.air(700, 160, 0.3, 0.14); this.tone(1175, 1174, 0.7, 0.04, { wet: 0.9 }); }
  /** Ticking, and everything that has just been said, the other way round. */
  rewind(s: number) { for (let t = 0, g = 0.14; t < s; t += g, g = Math.max(0.035, g * 0.86)) { this.tone(2900, 2100, 0.022, 0.13, { at: t, type: 'square', wet: 0.1 }); this.tone(1500, 1200, 0.02, 0.07, { at: t + g * 0.5, type: 'square', wet: 0.1 }); } this.air(3200, 260, s, 0.18, { soft: s * 0.9 }); this.tone(880, 110, s, 0.1, { type: 'sawtooth', soft: s * 0.8, wobble: 30, hz: 17 }); this.tone(1319, 1318, 1.8, 0.14, { at: s, wet: 1 }); this.tone(1976, 1975, 1.4, 0.07, { at: s + 0.02, wet: 1 }); }
  fork() { for (const [f, v, s] of [[440, 0.24, 4.2], [441.6, 0.18, 4.2], [2756, 0.07, 1.1], [880, 0.05, 2.6]] as const) this.tone(f, f, s, v, { soft: 0.004, wet: 0.8 }); this.tone(70, 40, 0.5, 0.4); this.air(300, 3600, 0.7, 0.2); }
  yawn() { for (const [k, v] of [[1, 0.16], [2, 0.08], [3.1, 0.05]] as const) { this.tone(150 * k, 265 * k, 0.95, v, { type: 'triangle', soft: 0.5, wobble: 5, hz: 5 }); this.tone(265 * k, 88 * k, 1.35, v, { at: 0.9, type: 'triangle', soft: 0.12, wobble: 6, hz: 4.4 }); } this.air(420, 900, 0.95, 0.1, { soft: 0.6 }); this.air(900, 260, 1.4, 0.14, { at: 0.9 }); }
  /** One of them has gone off. */
  snore(near: number, seed: number) { const f = 62 + (seed % 5) * 9; this.tone(f, f * 1.5, 0.7, 0.06 * near, { type: 'sawtooth', soft: 0.4, wobble: 12, hz: 22, wet: 0.1 }); this.air(1200, 700, 0.8, 0.03 * near, { at: 0.8, soft: 0.2, wet: 0.1 }); }
  glass(up: boolean) { for (let i = 0; i < 9; i++) { const f = 1400 + i * 370 + Math.random() * 300, k = up ? i : 9 - i; this.tone(f, f * (up ? 1.01 : 0.94), 0.5 + Math.random() * 0.5, 0.045, { at: k * 0.035, wet: 0.9 }); } this.air(up ? 2000 : 6000, up ? 7000 : 1500, 0.4, 0.12, { q: 2 }); }
  door() { this.tone(2100, 1500, 0.05, 0.2, { type: 'square', wet: 0.2 }); this.tone(1300, 900, 0.06, 0.2, { at: 0.12, type: 'square', wet: 0.2 }); this.tone(82, 118, 0.9, 0.12, { at: 0.24, type: 'sawtooth', soft: 0.3, wobble: 14, hz: 19 }); for (const f of [196, 294, 440]) this.tone(f, f, 2.8, 0.06, { at: 0.5, soft: 0.8, wet: 1 }); }
  shut() { this.tone(120, 52, 0.25, 0.4); this.air(500, 160, 0.2, 0.2); this.tone(1700, 1200, 0.04, 0.12, { at: 0.06, type: 'square' }); }
  /** A power has been won: a small tune, of the sort that knows it has earned it. */
  won() { [392, 494, 587, 784, 988].forEach((f, i) => { this.tone(f, f, 1.8 - i * 0.12, 0.13, { at: i * 0.15, soft: 0.01, wet: 0.8 }); this.tone(f * 2, f * 2, 0.8, 0.04, { at: i * 0.15, wet: 1 }); }); this.tone(196, 196, 2.6, 0.14, { at: 0.6, soft: 0.2, wet: 0.7 }); }
  dispose() { for (const s of this.live) { try { s.stop(); } catch { /* Done already. */ } } this.live.clear(); }
}
