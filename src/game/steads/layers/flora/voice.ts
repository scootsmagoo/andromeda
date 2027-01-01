import type { Audio } from '../../../audio';

/** The few plants that make a noise. */
/** Two octaves of five notes that cannot be played wrong. */
const NOTE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
export class Notes {
  private live = new Set<AudioScheduledSourceNode>(); private noise: AudioBuffer | null = null;
  constructor(private audio: Audio) {}
  bell(k: number, v: number) { const d = this.audio.desk; if (!d || v < 0.04) return; const t = d.ctx.currentTime + 0.01, f = 523 * 2 ** (NOTE[k % 10]! / 12); for (const [m, l, q] of [[1, 2.4, 0.11], [2.76, 1.1, 0.04], [5.4, 0.4, 0.02]] as const) this.tone(f * m, f * m, t, 0.003, l, v * q, 0.5); }
  glow(k: number, v: number) { const d = this.audio.desk; if (!d) return; const t = d.ctx.currentTime + 0.01, f = 262 * 2 ** (NOTE[k % 10]! / 12); this.tone(f, f * 1.01, t, 0.12, 0.7, v * 0.05, 0.6); }
  pop(v: number) { const d = this.audio.desk; if (!d) return; const t = d.ctx.currentTime + 0.01; this.tone(190, 620, t, 0.003, 0.08, v * 0.25, 0.2); this.hiss(t, 0.14, 1900, 0.9, v * 0.4); this.hiss(t + 0.1, 0.8, 4200, 0.8, v * 0.08); }
  rustle(v: number) { const d = this.audio.desk; if (!d) return; const t = d.ctx.currentTime + 0.01; for (let i = 0; i < 4; i++) this.hiss(t + i * 0.055, 0.09, 2400 + 500 * i, 1.4, v * 0.1); }
  private tone(f0: number, f1: number, at: number, rise: number, len: number, vol: number, hall: number) {
    const d = this.audio.desk; if (!d || this.live.size > 40) return; const o = d.ctx.createOscillator(), g = d.ctx.createGain(), h = d.ctx.createGain(); o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + len); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + rise); g.gain.exponentialRampToValueAtTime(vol * 0.008, at + len); h.gain.value = hall; o.connect(g); g.connect(d.out); g.connect(h).connect(d.hall); this.run(o, at, len, [g, h]);
  }
  private hiss(at: number, len: number, hz: number, q: number, vol: number) {
    const d = this.audio.desk; if (!d || this.live.size > 40) return; if (!this.noise) { this.noise = d.ctx.createBuffer(1, d.ctx.sampleRate >> 1, d.ctx.sampleRate); const a = this.noise.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
    const s = d.ctx.createBufferSource(), f = d.ctx.createBiquadFilter(), g = d.ctx.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(vol * 0.01, at + len); s.connect(f).connect(g).connect(d.out); this.run(s, at, len, [f, g]);
  }
  private run(o: AudioScheduledSourceNode, at: number, len: number, own: AudioNode[]) { this.live.add(o); o.onended = () => { this.live.delete(o); o.disconnect(); for (const n of own) n.disconnect(); }; o.start(at); o.stop(at + len + 0.03); }
  dispose() { for (const o of this.live) { try { o.stop(); } catch { /* it had not begun */ } } this.live.clear(); }
}
