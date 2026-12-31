import type { Audio } from '../../audio';

/** What the river sounds like. The rush goes on for as long as one is in it; the rest are small and see themselves out. Without sound there is nothing to do. */
export class RiverSound {
  private live = new Set<AudioScheduledSourceNode>(); private bed: { stop: () => void; hiss: GainNode; low: GainNode; f: BiquadFilterNode; l: BiquadFilterNode; hum: GainNode; o: OscillatorNode } | null = null; private noise: AudioBuffer | null = null;
  constructor(private audio: Audio) {}
  private buf(c: BaseAudioContext) { if (!this.noise || this.noise.sampleRate !== c.sampleRate) { const b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; this.noise = b; } return this.noise; }
  /** Every frame: `k` 0 to 1 is how loud, `speed` metres a second, `rough` 0 to 1 white water, `wide` 0 to 1 out in the open. */
  bedAt(k: number, speed: number, rough: number, wide: number) {
    const d = this.audio.desk; if (!d || k <= 0) { this.hush(); return; } const c = d.ctx, t = c.currentTime;
    if (!this.bed) {
      const n = c.createBufferSource(), n2 = c.createBufferSource(), f = c.createBiquadFilter(), l = c.createBiquadFilter(), hiss = c.createGain(), low = c.createGain(), hum = c.createGain(), o = c.createOscillator(), o2 = c.createOscillator(); n.buffer = n2.buffer = this.buf(c); n.loop = n2.loop = true; n2.playbackRate.value = 0.37; f.type = 'bandpass'; f.Q.value = 0.7; l.type = 'lowpass'; hiss.gain.value = low.gain.value = hum.gain.value = 0; o.type = 'triangle'; o.frequency.value = 55; o2.frequency.value = 82.6;
      n.connect(f); f.connect(hiss); n2.connect(l); l.connect(low); o.connect(hum); o2.connect(hum); for (const g of [hiss, low, hum]) g.connect(d.out); hum.connect(d.hall); for (const s of [n, n2, o, o2]) s.start();
      this.bed = { hiss, low, f, l, hum, o, stop: () => { for (const s of [n, n2, o, o2]) { try { s.stop(); } catch { /* Stopped. */ } s.disconnect(); } for (const g of [f, l, hiss, low, hum]) g.disconnect(); } };
    }
    const b = this.bed, v = Math.min(1, speed / 5000); b.f.frequency.setTargetAtTime(500 + 2300 * v + 900 * rough, t, 0.2); b.l.frequency.setTargetAtTime(130 + 330 * v + 260 * rough, t, 0.2); b.hiss.gain.setTargetAtTime(k * (0.015 + 0.05 * v + 0.07 * rough) * (1 - 0.6 * wide), t, 0.25); b.low.gain.setTargetAtTime(k * (0.10 + 0.22 * v + 0.2 * rough) * (1 - 0.5 * wide), t, 0.25); b.hum.gain.setTargetAtTime(k * (0.018 + 0.045 * wide), t, 0.6); b.o.frequency.setTargetAtTime(48 + 20 * v, t, 0.4);
  }
  hush() { this.bed?.stop(); this.bed = null; }
  private play(src: AudioScheduledSourceNode, gain: GainNode, t0: number, t1: number, wet: number) { const d = this.audio.desk!; gain.connect(d.out); if (wet > 0) { const w = d.ctx.createGain(); w.gain.value = wet; gain.connect(w); w.connect(d.hall); src.addEventListener('ended', () => w.disconnect()); } this.live.add(src); src.addEventListener('ended', () => { this.live.delete(src); gain.disconnect(); src.disconnect(); }); src.start(t0); src.stop(t1); }
  tone(a: number, b: number, s: number, vol: number, at = 0, type: OscillatorType = 'sine', soft = 0.012, wet = 0.5) { const d = this.audio.desk; if (!d) return; const c = d.ctx, t = c.currentTime + at, q = c.createOscillator(), g = c.createGain(); q.type = type; q.frequency.setValueAtTime(a, t); q.frequency.exponentialRampToValueAtTime(b, t + s); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(soft, s / 2)); g.gain.exponentialRampToValueAtTime(0.0001, t + s); q.connect(g); this.play(q, g, t, t + s + 0.02, wet); }
  air(a: number, b: number, s: number, vol: number, at = 0, q = 1.2, soft = 0.05, wet = 0.4) { const d = this.audio.desk; if (!d) return; const c = d.ctx, t = c.currentTime + at, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.buf(c); n.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(a, t); f.frequency.exponentialRampToValueAtTime(b, t + s); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(soft, s * 0.6)); g.gain.exponentialRampToValueAtTime(0.0001, t + s); n.connect(f); f.connect(g); n.addEventListener('ended', () => f.disconnect()); this.play(n, g, t, t + s + 0.02, wet); }
  /** Up the scale, one for each in a row. */
  glint(chain: number) { const n = [0, 2, 4, 7, 9][(chain - 1) % 5]! + 12 * Math.min(2, Math.floor((chain - 1) / 5)), f = 587 * 2 ** (n / 12); this.tone(f, f * 1.003, 0.5, 0.085, 0, 'triangle', 0.005, 0.8); this.tone(f * 2, f * 2, 0.25, 0.03, 0.03); }
  splash(k = 1) { this.air(3200, 240, 0.9, 0.42 * k, 0, 0.6, 0.02, 0.8); this.tone(150, 46, 0.7, 0.4 * k); }
  gulp() { this.air(300, 2600, 1.1, 0.3, 0, 0.8, 0.5, 0.9); this.tone(60, 190, 1, 0.3, 0, 'sine', 0.5); }
  bump(hard: number) { this.tone(130, 38, 0.32, 0.5 * hard); this.air(900, 160, 0.4, 0.45 * hard, 0, 0.8, 0.01); this.tone(410, 180, 0.14, 0.1 * hard, 0.01, 'square'); }
  whoosh(k: number, big: boolean) { this.air(big ? 260 : 700, big ? 90 : 260, big ? 1.3 : 0.5, 0.4 * k, 0, 0.9, big ? 0.35 : 0.12); }
  surge() { this.air(500, 3000, 0.7, 0.14, 0, 1.4, 0.3); this.tone(220, 440, 0.5, 0.05, 0, 'triangle', 0.2, 0.8); }
  wheel() { for (let i = 0; i < 7; i++) this.tone(300 - i * 9, 190, 0.09, 0.2, i * 0.13, 'square', 0.004, 0.5); [196, 294, 392, 587].forEach((f, i) => this.tone(f, f, 1.8, 0.1, 0.9 + i * 0.12, 'triangle', 0.02, 1)); this.air(200, 900, 1.8, 0.24, 0.5, 0.8, 0.7); }
  /** Dobbin has things to say, and one pipe to say them on. */
  toot(sad = false) { const f = sad ? 155 : 207; for (const k of [1, 1.26, 1.5]) { this.tone(f * k, f * k * (sad ? 0.8 : 1.02), sad ? 1.6 : 0.5, 0.09, 0, 'sawtooth', 0.06, 0.9); if (!sad) this.tone(f * k * 1.06, f * k * 1.08, 0.7, 0.09, 0.55, 'sawtooth', 0.05, 0.9); } }
  clank() { for (const [f, t] of [[620, 0], [470, 0.08], [880, 0.15]] as const) this.tone(f, f * 0.97, 0.35, 0.14, t, 'square', 0.003, 0.7); }
  pop() { this.tone(240, 1100, 0.12, 0.3); this.air(2400, 300, 0.8, 0.4, 0.05, 0.7, 0.02, 0.8); this.tone(98, 40, 0.8, 0.5, 0.04); }
  /** The dam goes. */
  roar() { this.air(90, 420, 5.5, 0.9, 0, 0.5, 0.5, 1); this.air(1800, 300, 3.5, 0.5, 0.15, 0.6, 0.1, 1); this.tone(70, 26, 3, 0.7); [131, 196, 262, 330, 392, 523].forEach((f, i) => this.tone(f, f * 1.002, 5 - i * 0.4, 0.09, 1 + i * 0.28, 'triangle', 0.5, 1)); }
  door(i: number) { const f = [262, 330, 392, 494, 587][i % 5]!; this.tone(f, f, 1.6, 0.12, 0, 'triangle', 0.03, 1); this.tone(f * 2, f * 2, 1, 0.05, 0.05, 'sine', 0.03, 1); }
  dispose() { this.hush(); for (const s of this.live) { try { s.stop(); } catch { /* Done already. */ } } this.live.clear(); }
}
