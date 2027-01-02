import type { Audio } from '../../audio';

/** What the Tangle sounds like: a slow heart, bending steel, and something very large breathing. All made of oscillators that see themselves out. */
export class Voice {
  private live = new Set<AudioScheduledSourceNode>(); private noise: AudioBuffer | null = null;
  constructor(private audio: Audio) {}
  private run(src: AudioScheduledSourceNode, g: GainNode, t0: number, t1: number, wet: number) {
    const d = this.audio.desk!; g.connect(d.out); if (wet > 0) { const w = d.ctx.createGain(); w.gain.value = wet; g.connect(w); w.connect(d.hall); src.addEventListener('ended', () => w.disconnect()); }
    this.live.add(src); src.addEventListener('ended', () => { this.live.delete(src); g.disconnect(); src.disconnect(); }); src.start(t0); src.stop(t1);
  }
  tone(a: number, b: number, s: number, vol: number, o: { at?: number; type?: OscillatorType; wet?: number; soft?: number; wobble?: number; hz?: number } = {}) {
    const d = this.audio.desk; if (!d || vol < 0.002) return; const c = d.ctx, t = c.currentTime + (o.at ?? 0), q = c.createOscillator(), g = c.createGain();
    q.type = o.type ?? 'sine'; q.frequency.setValueAtTime(Math.max(12, a), t); q.frequency.exponentialRampToValueAtTime(Math.max(12, b), t + s);
    if (o.wobble) { const l = c.createOscillator(), k = c.createGain(); l.frequency.value = o.hz ?? 6; k.gain.value = o.wobble; l.connect(k); k.connect(q.frequency); l.start(t); l.stop(t + s); l.addEventListener('ended', () => { l.disconnect(); k.disconnect(); }); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(o.soft ?? 0.012, s * 0.5)); g.gain.exponentialRampToValueAtTime(0.0001, t + s); q.connect(g); this.run(q, g, t, t + s + 0.02, o.wet ?? 0.4);
  }
  air(a: number, b: number, s: number, vol: number, o: { at?: number; q?: number; soft?: number; wet?: number } = {}) {
    const d = this.audio.desk; if (!d || vol < 0.002) return; const c = d.ctx, t = c.currentTime + (o.at ?? 0);
    if (!this.noise || this.noise.sampleRate !== c.sampleRate) { this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const x = this.noise.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; }
    const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.noise; n.loop = true; f.type = 'bandpass'; f.Q.value = o.q ?? 1.2; f.frequency.setValueAtTime(a, t); f.frequency.exponentialRampToValueAtTime(b, t + s);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(o.soft ?? 0.05, s * 0.6)); g.gain.exponentialRampToValueAtTime(0.0001, t + s); n.connect(f); f.connect(g); n.addEventListener('ended', () => f.disconnect()); this.run(n, g, t, t + s + 0.02, o.wet ?? 0.4);
  }
  /** The heart of the place. A second, quicker one is in with it, if anybody listens. */
  beat(k: number, warm: number) { this.tone(52, 34, 0.32, 0.3 * k, { wet: 0.7 }); this.tone(46, 30, 0.36, 0.22 * k, { at: 0.34, wet: 0.7 }); if (warm > 0.05) for (let i = 0; i < 4; i++) this.tone(150, 110, 0.09, 0.06 * warm * k, { at: 0.1 + i * 0.36, wet: 0.5 }); }
  creak(k: number) { const f = 70 + Math.random() * 90; this.tone(f, f * (0.6 + Math.random()), 1.3 + Math.random(), 0.09 * k, { type: 'sawtooth', soft: 0.5, wobble: f * 0.22, hz: 5 + Math.random() * 9, wet: 1 }); this.air(260, 90, 1.8, 0.09 * k, { soft: 0.6, q: 4, wet: 1 }); }
  roar(k = 1) { for (const [f, v] of [[38, 0.5], [57, 0.34], [91, 0.2], [143, 0.1]] as const) { this.tone(f * 0.8, f * 1.5, 0.9, v * k, { type: 'sawtooth', soft: 0.3, wobble: f * 0.2, hz: 17, wet: 0.9 }); this.tone(f * 1.5, f * 0.5, 2.2, v * k, { at: 0.8, type: 'sawtooth', soft: 0.1, wobble: f * 0.26, hz: 13, wet: 1 }); } this.air(180, 700, 1, 0.4 * k, { soft: 0.4 }); this.air(700, 90, 2.4, 0.4 * k, { at: 0.9 }); }
  wind(k: number) { this.tone(70, 260, 1.05, 0.15 * k, { type: 'triangle', soft: 0.7, wobble: 14, hz: 21, wet: 0.6 }); this.air(200, 1500, 1.1, 0.16 * k, { soft: 0.9, q: 2 }); }
  whip(k: number) { this.air(1900, 160, 0.6, 0.5 * k, { soft: 0.12, q: 0.8 }); this.tone(130, 36, 0.6, 0.32 * k); }
  slap(k = 1) { this.tone(95, 26, 0.5, 0.6 * k, { wet: 0.7 }); this.air(900, 90, 0.35, 0.5 * k); }
  tap() { for (const t of [0, 0.42, 0.6]) { this.tone(640, 420, 0.07, 0.12, { at: t, type: 'triangle', wet: 0.6 }); this.tone(170, 120, 0.12, 0.2, { at: t, wet: 0.5 }); } }
  snap() { this.air(2600, 400, 0.18, 0.3, { q: 1 }); this.tone(330, 60, 0.4, 0.3, { type: 'sawtooth', wet: 0.6 }); }
  yelp(k = 1) { this.tone(210, 420, 0.25, 0.16 * k, { type: 'sawtooth', wobble: 40, hz: 24, wet: 0.8 }); this.tone(420, 90, 0.9, 0.2 * k, { at: 0.22, type: 'sawtooth', wobble: 30, hz: 18, wet: 1 }); }
  /** What it says when it is not afraid. */
  coo(k = 1, up = 1) { for (const [m, v] of [[1, 0.2], [1.5, 0.1], [2.01, 0.06]] as const) { this.tone(82 * m, 123 * m * up, 1.5, v * k, { soft: 0.6, wobble: 2.4, hz: 4, wet: 1 }); this.tone(123 * m * up, 98 * m, 1.9, v * k, { at: 1.3, soft: 0.3, wobble: 3, hz: 5, wet: 1 }); } }
  squeak() { const f = 620 + Math.random() * 420; this.tone(f, f * 1.7, 0.13, 0.09, { type: 'triangle', wet: 0.6 }); this.tone(f * 1.6, f * 1.1, 0.16, 0.08, { at: 0.13, type: 'triangle', wet: 0.6 }); if (Math.random() < 0.5) this.tone(f * 1.2, f * 2, 0.12, 0.07, { at: 0.34, type: 'triangle', wet: 0.6 }); }
  warm(n: number) { [196, 247, 294, 392, 494].slice(0, 2 + n).forEach((f, i) => { this.tone(f, f * 1.002, 2.6, 0.09, { at: i * 0.14, soft: 0.1, wet: 1 }); this.tone(f * 2, f * 2, 1.4, 0.03, { at: i * 0.14, wet: 1 }); }); this.tone(49, 98, 1.6, 0.3, { soft: 0.6 }); }
  bloom() { [98, 147, 196, 247, 294, 392, 494, 587, 784].forEach((f, i) => this.tone(f, f * 1.003, 7 - i * 0.3, 0.09, { at: i * 0.38, soft: 0.6, wet: 1, wobble: f * 0.006, hz: 5 })); this.air(200, 3800, 5, 0.18, { soft: 3 }); }
  gate(n: number) { const f = 392 * 2 ** (([0, 2, 4, 7, 9][n % 5]! + 12 * Math.floor((n % 10) / 5)) / 12); this.tone(f, f, 0.9, 0.12, { type: 'triangle', wet: 0.7 }); this.tone(f * 2, f * 2, 0.5, 0.05, { wet: 0.8 }); }
  dispose() { for (const s of this.live) { try { s.stop(); } catch { /* Over already. */ } } this.live.clear(); }
}
