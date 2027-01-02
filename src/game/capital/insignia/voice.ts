import type { Audio } from '../../audio';

const hz = (n: number) => 440 * 2 ** ((n - 69) / 12), rand = (a: number, b: number) => a + Math.random() * (b - a);
/** A dance tune for a loudspeaker: notes over a bass that goes up and down stairs. Semitones from D, in eighths. */
const TUNE = [0, -1, 4, 7, 9, 7, 4, -1, 2, -1, 5, 9, 7, 5, 2, -1, 4, 4, 7, 12, 11, 9, 7, 4, 5, 4, 2, 5, 4, 2, 0, -1], LOW = [-24, -17, -24, -17, -22, -17, -22, -15, -20, -12, -19, -12, -17, -22, -24, -12];
/** The noises his things make, and what people make of it when they come down. */
export class Voice {
  private live = new Set<AudioScheduledSourceNode>(); private noise: AudioBuffer | null = null; private gone = false; private next = 0; private step = 0; private air: { g: GainNode; f: BiquadFilterNode } | null = null;
  constructor(private audio: Audio) {}
  private get d() { return this.gone ? null : this.audio.desk; }
  private hiss(at: number, len: number, v: number, f0: number, f1: number, q = 1, hall = 0.15, attack = 0.01) {
    const d = this.d; if (!d || v < 0.002) return; const { ctx, out } = d; if (!this.noise) { this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const a = this.noise.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), h = ctx.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + len); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + attack); g.gain.exponentialRampToValueAtTime(0.0008, at + len); h.gain.value = hall; s.connect(f).connect(g); g.connect(out); g.connect(h).connect(d.hall); this.run(s, at, len, [f, g, h]);
  }
  private tone(type: OscillatorType, f0: number, f1: number, at: number, len: number, v: number, cut: number, hall = 0.3, attack = 0.006, horn = false) {
    const d = this.d; if (!d || v < 0.0015) return; const { ctx, out } = d, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), h = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + len); f.type = horn ? 'bandpass' : 'lowpass'; f.Q.value = horn ? 1.3 : 0.5; f.frequency.value = cut; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + attack); g.gain.exponentialRampToValueAtTime(0.0008, at + len); h.gain.value = hall; o.connect(f).connect(g); g.connect(out); g.connect(h).connect(d.hall); this.run(o, at, len, [f, g, h]);
  }
  private run(s: AudioScheduledSourceNode, at: number, len: number, own: AudioNode[]) { this.live.add(s); s.onended = () => { this.live.delete(s); s.disconnect(); for (const n of own) n.disconnect(); }; s.start(at); s.stop(at + len + 0.03); }
  private get t() { return (this.d?.ctx.currentTime ?? 0) + 0.01; }
  /** Silk parting from a hook, and the long breath of it coming down. */
  rip(k: number) { const t = this.t; this.hiss(t, 0.28, 0.5 * k, 2400, 5200, 1.4); for (let i = 0; i < 5; i++) this.hiss(t + 0.04 * i, 0.05, 0.3 * k, 3200 + i * 300, 1800, 4); }
  fall(k: number, secs: number) { const t = this.t; this.hiss(t, secs, 0.34 * k, 900, 260, 0.7, 0.3, secs * 0.5); for (let i = 0; i < secs * 5; i++) this.hiss(t + i * 0.2 + rand(0, 0.06), 0.12, 0.2 * k, 500, 240, 1.2); }
  flump(k: number) { const t = this.t; this.hiss(t, 0.5, 0.5 * k, 380, 90, 0.7); this.tone('sine', 90, 38, t, 0.3, 0.3 * k, 400, 0.2); }
  /** Rope through a block, faster and faster. */
  rope(k: number) { const t = this.t; for (let i = 0; i < 16; i++) this.tone('square', 300 + i * 34, 240 + i * 30, t + 0.9 * Math.sqrt(i / 16), 0.03, 0.045 * k, 1900, 0.1); this.hiss(t, 1.1, 0.3 * k, 500, 2600, 1, 0.2, 0.9); }
  spark(k: number) { const t = this.t; for (let i = 0; i < 7; i++) this.hiss(t + rand(0, 0.5), 0.05, 0.4 * k, 5200, 2600, 2); this.tone('sawtooth', 118, 60, t, 0.5, 0.14 * k, 900); this.tone('sine', 1900, 120, t, 0.35, 0.07 * k, 4000); }
  groan(k: number) { const t = this.t; for (let i = 0; i < 4; i++) this.tone('sawtooth', rand(60, 95), rand(44, 130), t + i * 0.45, 0.6, 0.16 * k, 480, 0.5, 0.15); this.hiss(t, 2, 0.1 * k, 240, 700, 3, 0.4, 1); }
  clang(k: number) { const t = this.t; for (const [f, v] of [[131, 0.4], [223, 0.24], [347, 0.18], [571, 0.12], [869, 0.07]] as const) this.tone('triangle', f, f * 0.99, t, 2.6, v * k, 5000, 0.8); }
  /** A street that has waited some time to do this. `n` how many. */
  cheer(k: number, n: number) { const t = this.t; for (let i = 0; i < Math.min(9, 2 + n); i++) { const f = rand(190, 420), s = t + rand(0, 0.45); this.tone('sawtooth', f, f * rand(1.25, 1.7), s, rand(0.5, 1), 0.05 * k, rand(800, 1500), 0.5, 0.08, true); } for (let i = 0; i < 12 + n * 3; i++) this.hiss(t + 0.2 + rand(0, 1.9), 0.045, 0.16 * k, rand(1300, 2100), 900, 1.6, 0.25); }
  /** Three notes that go straight, and then his voice as it is by the time it has been through a horn. */
  hour(k: number, words: number) { const t = this.t; [62, 62, 69].forEach((n, i) => { this.tone('triangle', hz(n), hz(n), t + i * 0.42, 1.2, 0.2 * k, 2600, 0.6, 0.01, true); this.tone('sine', hz(n - 12), hz(n - 12), t + i * 0.42, 1, 0.14 * k, 900, 0.5); }); let at = t + 1.7, f = 128; for (let i = 0; i < words; i++) { const l = rand(0.09, 0.2); f += rand(-16, 17); f = Math.min(185, Math.max(96, f)); this.tone('sawtooth', f, f * rand(0.86, 1.1), at, l, 0.34 * k, rand(650, 1900), 0.35, 0.02, true); at += l + (i % 6 === 5 ? 0.3 : 0.02); } }
  /** Dancing, for as long as it is asked for. */
  tune(k: number, seed: number) {
    const d = this.d; if (!d || k < 0.02) { this.next = 0; return; } const now = d.ctx.currentTime, L = 0.158; if (this.next < now) this.next = now + 0.05;
    while (this.next < now + 0.35) { const i = this.step++ % 64, n = TUNE[i % 32]! + (i > 31 && i % 4 === 0 ? 12 : 0), r = 74 + (seed % 4) - 1, t = this.next; this.tone('square', hz(r + n), hz(r + n), t, 0.2, 0.05 * k, 2300, 0.25, 0.008, true); this.tone('triangle', hz(r + n), hz(r + n), t, 0.22, 0.08 * k, 3600, 0.25); if (i % 2 === 0) { const b = r + LOW[(i >> 1) % 16]! + 12; this.tone('sawtooth', hz(b), hz(b), t, 0.22, 0.12 * k, 560, 0.1); } else { for (const c of [0, 4, 7]) this.tone('square', hz(r - 12 + c), hz(r - 12 + c), t, 0.07, 0.018 * k, 1500); this.hiss(t, 0.05, 0.08 * k, 6000, 4000, 1); } this.next += L; }
  }
  /** Air round somebody coming down under silk, 0 to 1. */
  wind(k: number) { const d = this.d; if (!d) return; if (!this.air) { if (k <= 0) return; this.hiss(d.ctx.currentTime, 0.02, 0.003, 400, 400); const s = d.ctx.createBufferSource(), f = d.ctx.createBiquadFilter(), g = d.ctx.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 0.6; g.gain.value = 0; s.connect(f).connect(g).connect(d.out); s.start(); this.live.add(s); this.air = { g, f }; } this.air.g.gain.setTargetAtTime(k * 0.3, d.ctx.currentTime, 0.15); this.air.f.frequency.setTargetAtTime(260 + 620 * k, d.ctx.currentTime, 0.2); }
  dispose() { this.gone = true; for (const s of this.live) { try { s.stop(); } catch { /* It had not begun. */ } s.disconnect(); } this.live.clear(); this.air?.g.disconnect(); this.air = null; }
}
