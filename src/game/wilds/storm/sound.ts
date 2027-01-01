import type { Audio } from '../../audio';

/** Thunder, wind, static and one long chord. All made here; with no sound at all there is nothing to do. */
export class Sounds {
  private live = new Set<AudioScheduledSourceNode>(); private nodes = new Set<AudioNode>(); private brown: AudioBuffer | null = null; private white: AudioBuffer | null = null; private bed: { wind: GainNode; tone: BiquadFilterNode; hum: GainNode; pitch: OscillatorNode; heart: GainNode; rate: OscillatorNode } | null = null; private gone = false;
  constructor(private audio: Audio) {}
  private get d() { return this.gone ? null : this.audio.desk; }
  private noise(kind: 'brown' | 'white') { const have = this[kind]; if (have) return have; const c = this.d!.ctx, b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), x = b.getChannelData(0); let l = 0; for (let i = 0; i < x.length; i++) { const w = Math.random() * 2 - 1; l = (l + 0.03 * w) / 1.03; x[i] = kind === 'white' ? w : l * 9; } return (this[kind] = b); }
  private keep(s: AudioScheduledSourceNode, own: AudioNode[], t: number, len: number) { this.live.add(s); for (const n of own) this.nodes.add(n); s.onended = () => { this.live.delete(s); s.disconnect(); for (const n of own) { n.disconnect(); this.nodes.delete(n); } }; s.start(t); s.stop(t + len); }
  private puff(kind: 'brown' | 'white', type: BiquadFilterType, f0: number, f1: number, at: number, up: number, len: number, vol: number, wet: number, q = 0.7) {
    const d = this.d; if (!d || vol < 0.002) return; const c = d.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), h = c.createGain(); s.buffer = this.noise(kind); s.loop = true; s.playbackRate.value = 0.8 + Math.random() * 0.4; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + up); g.gain.exponentialRampToValueAtTime(0.0001, t + len); h.gain.value = wet; s.connect(f).connect(g); g.connect(d.out); g.connect(h).connect(d.hall); this.keep(s, [f, g, h], t, len + 0.05);
  }
  private tone(type: OscillatorType, f0: number, f1: number, at: number, up: number, len: number, vol: number, cut = 4000, wet = 0.5) {
    const d = this.d; if (!d || vol < 0.002) return; const c = d.ctx, t = c.currentTime + at, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), h = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(12, f1), t + len); f.type = 'lowpass'; f.frequency.value = cut;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + up); g.gain.exponentialRampToValueAtTime(0.0001, t + len); h.gain.value = wet; o.connect(f).connect(g); g.connect(d.out); g.connect(h).connect(d.hall); this.keep(o, [f, g, h], t, len + 0.05);
  }
  /** `near` 1 on top of you to 0 far away. Near ones crack; far ones roll. It is the caller who waits for it to arrive. */
  thunder(near: number, size = 1) {
    if (!this.d) return; const v = (0.18 + 0.82 * near) * size, far = 1 - near;
    if (near > 0.35) { const k = (near - 0.35) / 0.65; this.puff('white', 'highpass', 2600, 700, 0, 0.002, 0.16, 0.5 * k * size, 0.4); this.puff('white', 'bandpass', 1900, 240, 0.015, 0.002, 0.5, 0.75 * k * size, 0.6); for (let i = 0; i < 5; i++) this.puff('white', 'bandpass', 900 + Math.random() * 2200, 300, 0.03 + Math.random() * 0.3, 0.002, 0.07, 0.3 * k * size, 0.4, 2); }
    this.tone('sine', 74, 26, 0, 0.01, 1.1 + far, 0.75 * v * (0.4 + near), 200, 0.3); this.puff('brown', 'lowpass', 420 * (0.35 + near), 70, 0, 0.03 + far * 0.4, 1.6 + far, 1.5 * v, 0.8);
    for (let i = 0, t = 0.2 + Math.random() * 0.3; i < 5; i++) { this.puff('brown', 'lowpass', 130 + 260 * near * Math.random(), 50, t, 0.12 + far * 0.3, 1.2 + Math.random() * 1.4, 1.2 * v * (1 - i * 0.16), 0.9); t += 0.25 + Math.random() * 0.6; }
  }
  /** A thread going taut: about to go. */
  taut(k: number) { this.tone('sawtooth', 420 + 900 * k, 460 + 1100 * k, 0, 0.02, 0.09, 0.02 + 0.03 * k, 3000, 0.2); this.puff('white', 'highpass', 6000, 7000, 0, 0.01, 0.05, 0.05 + 0.06 * k, 0.1); }
  /** One caught, and the ship full of it. */
  caught(n: number) { [0, 7, 12].forEach((s, i) => this.tone('triangle', 220 * 2 ** ((s + n * 5) / 12), 220 * 2 ** ((s + n * 5) / 12), 0.05 * i, 0.005, 0.7, 0.13, 5000, 0.7)); this.puff('white', 'bandpass', 3000, 6500, 0, 0.004, 0.3, 0.22, 0.3, 2); this.tone('sawtooth', 60, 118, 0, 0.02, 0.35, 0.12, 900, 0.2); }
  /** Yours, going out. */
  loosed(big = 1) { this.puff('white', 'highpass', 3200, 500, 0, 0.001, 0.22, 0.6 * big, 0.4); this.puff('white', 'bandpass', 2400, 180, 0, 0.002, 0.6 * big, 0.8, 0.6); this.tone('sawtooth', 900, 46, 0, 0.002, 0.45, 0.24, 2600, 0.4); this.tone('sine', 120, 28, 0, 0.004, 0.9 * big, 0.8, 300, 0.3); for (let i = 0; i < 6; i++) this.puff('white', 'bandpass', 1500 + Math.random() * 3000, 600, 0.05 + Math.random() * 0.4 * big, 0.001, 0.05, 0.3, 0.3, 3); }
  /** Into cloud, or out of it. */
  burst(k: number, out: boolean) { this.puff('brown', 'bandpass', out ? 300 : 1300, out ? 1500 : 220, 0, 0.06, 0.75, 1.1 * k, 0.4); this.puff('white', 'bandpass', out ? 700 : 2600, out ? 3000 : 500, 0, 0.05, 0.5, 0.12 * k, 0.3); }
  wake() { [130.8, 196, 261.6, 392, 523.3].forEach((f, i) => this.tone(i % 2 ? 'triangle' : 'sine', f * 0.5, f, i * 0.09, 0.25, 2.6, 0.11, 3000, 0.9)); this.tone('sawtooth', 40, 80, 0, 0.6, 1.8, 0.16, 420, 0.4); }
  knot(n: number) { const f = 440 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][n % 8]! / 12); this.tone('triangle', f, f, 0, 0.004, 0.5, 0.15, 6000, 0.6); this.tone('sine', f * 2, f * 2, 0.03, 0.004, 0.4, 0.08, 8000, 0.8); }
  /** Somebody a long way off with a bad radio. */
  call(k: number) { this.puff('white', 'bandpass', 1500, 1700, 0, 0.02, 0.7, 0.05 + 0.05 * k, 0.2, 3); for (let i = 0; i < 3; i++) this.tone('square', 740, 736, 0.1 + i * 0.17, 0.004, 0.09, 0.02 + 0.04 * k, 1800, 0.5); }
  /** It. */
  moan(near: number) { for (const [m, v, a] of [[1, 0.3, 0], [1.5, 0.16, 0.1], [2.02, 0.12, 0.2], [3, 0.05, 0.3]] as const) { this.tone('sine', 46 * m, 78 * m, a, 0.7, 2.2, v * near, 900, 1); this.tone('triangle', 78 * m, 38 * m, a + 1.6, 0.4, 3, v * near, 700, 1); } }
  /** The clouds part. */
  dawn() { [65.4, 130.8, 196, 246.9, 329.6, 493.9, 587.3].forEach((f, i) => { this.tone(i < 2 ? 'sawtooth' : 'triangle', f, f * 1.002, i * 0.16, 1.4, 8 - i * 0.4, i < 2 ? 0.1 : 0.1, i < 2 ? 380 : 3500, 1); }); }
  horn() { for (const f of [98, 146.8, 196]) this.tone('sawtooth', f, f * 0.995, 0, 0.12, 2.6, 0.16, 700, 0.9); }
  /** What is always there: wind 0 to 1 and how thick it is about you, static, and the engine's beat. */
  tend(wind: number, thick: number, hum: number, heart: number, rate: number) {
    const d = this.d; if (!d) return; const c = d.ctx;
    if (!this.bed) {
      const s = c.createBufferSource(), tone = c.createBiquadFilter(), w = c.createGain(); s.buffer = this.noise('brown'); s.loop = true; tone.type = 'lowpass'; tone.frequency.value = 500; w.gain.value = 0; s.connect(tone).connect(w).connect(d.out); s.start();
      const o = c.createOscillator(), of = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 100; of.type = 'bandpass'; of.frequency.value = 1300; of.Q.value = 1.2; g.gain.value = 0; o.connect(of).connect(g).connect(d.out); o.start();
      const b = c.createOscillator(), a = c.createGain(), l = c.createOscillator(), h = c.createGain(); b.frequency.value = 43; a.gain.value = 0; l.frequency.value = 1; const lg = c.createGain(); lg.gain.value = 0.5; h.gain.value = 0; l.connect(lg).connect(a.gain); b.connect(a).connect(h).connect(d.out); b.start(); l.start();
      for (const q of [s, o, b, l]) this.live.add(q); for (const q of [tone, w, of, g, a, lg, h]) this.nodes.add(q); this.bed = { wind: w, tone, hum: g, pitch: o, heart: h, rate: l };
    }
    const B = this.bed, t = c.currentTime; B.wind.gain.setTargetAtTime(wind * (0.32 + 0.35 * thick), t, 0.3); B.tone.frequency.setTargetAtTime(700 - 420 * thick + 500 * wind, t, 0.3); B.hum.gain.setTargetAtTime(hum * 0.075, t, 0.12); B.pitch.frequency.setTargetAtTime(90 + 70 * hum, t, 0.2); B.heart.gain.setTargetAtTime(heart * 0.7, t, 0.3); B.rate.frequency.setTargetAtTime(rate, t, 0.3);
  }
  dispose() { this.gone = true; for (const s of this.live) { s.onended = null; try { s.stop(); } catch { /* It had not begun. */ } s.disconnect(); } for (const n of this.nodes) n.disconnect(); this.live.clear(); this.nodes.clear(); this.bed = null; }
}
