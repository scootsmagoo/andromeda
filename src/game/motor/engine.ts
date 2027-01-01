import type { Audio } from '../audio';

/** What the player's own vehicle sounds like: a loop that follows its speed, and the horns. Nothing here minds there being no sound at all. */
export class Engine {
  private v: { a: OscillatorNode; b: OscillatorNode; w: OscillatorNode; f: BiquadFilterNode; g: GainNode; d: GainNode; kind: number } | null = null;
  constructor(private audio: Audio) {}
  /** `k` which note, `run` 0 to about 1.5 of its speed, `push` how hard it is being asked. Off when `k` is null. */
  run(k: number | null, run = 0, push = 0) {
    const d = this.audio.desk; if (!d) return; if (k === null) { this.hush(); return; } const { ctx, out } = d, t = ctx.currentTime;
    if (this.v && this.v.kind !== k) this.hush();
    if (!this.v) {
      const osc = (type: OscillatorType) => { const o = ctx.createOscillator(); o.type = type; return o; }, a = osc(['sine', 'sawtooth', 'triangle', 'sawtooth'][k] as OscillatorType), b = osc(['triangle', 'square', 'sawtooth', 'sawtooth'][k] as OscillatorType), w = osc('sine'), f = ctx.createBiquadFilter(), g = ctx.createGain(), q = ctx.createGain();
      f.type = 'lowpass'; f.Q.value = k === 2 ? 5 : 1.4; g.gain.value = 0; q.gain.value = 0; a.connect(f); b.connect(f); f.connect(g).connect(out); w.connect(q).connect(a.frequency); q.connect(b.frequency); for (const o of [a, b, w]) o.start(); this.v = { a, b, w, f, g, d: q, kind: k };
    }
    const q = this.v, base = [70, 38, 130, 27][k]!, r = Math.min(1.6, Math.abs(run)), hz = base * (1 + r * [1.1, 1.9, 3.2, 1.7][k]!);
    q.a.frequency.setTargetAtTime(hz, t, 0.09); q.b.frequency.setTargetAtTime(hz * [2.01, 0.5, 1.007, 1.013][k]!, t, 0.09); q.w.frequency.setTargetAtTime([5, 11 + r * 22, 7, 17 + r * 26][k]!, t, 0.1); q.d.gain.setTargetAtTime(hz * [0.004, 0.06, 0.005, 0.09][k]!, t, 0.1);
    q.f.frequency.setTargetAtTime([500, 380, 1100, 300][k]! * (1 + r * 1.2 + push), t, 0.1); q.g.gain.setTargetAtTime([0.05, 0.05, 0.016, 0.075][k]! * (0.5 + 0.5 * push + 0.35 * r), t, 0.12);
  }
  hush() { const q = this.v; if (!q) return; this.v = null; const d = this.audio.desk; if (d) q.g.gain.setTargetAtTime(0, d.ctx.currentTime, 0.08); setTimeout(() => { for (const o of [q.a, q.b, q.w]) { try { o.stop(); } catch { /* it had not begun */ } o.disconnect(); } q.f.disconnect(); q.g.disconnect(); q.d.disconnect(); }, 400); }
  /** One blast of whichever horn was fitted. */
  horn(k: number) {
    const d = this.audio.desk; if (!d) return; const { ctx, out } = d, t0 = ctx.currentTime + 0.01;
    const note = (type: OscillatorType, f0: number, f1: number, at: number, len: number, vol: number, cut: number) => { const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t0 + at); o.frequency.exponentialRampToValueAtTime(f1, t0 + at + len); f.type = 'lowpass'; f.frequency.value = cut; g.gain.setValueAtTime(0, t0 + at); g.gain.linearRampToValueAtTime(vol, t0 + at + 0.02); g.gain.setValueAtTime(vol, t0 + at + len * 0.75); g.gain.linearRampToValueAtTime(0, t0 + at + len); o.connect(f).connect(g).connect(out); g.connect(d.hall); o.onended = () => { o.disconnect(); f.disconnect(); g.disconnect(); }; o.start(t0 + at); o.stop(t0 + at + len + 0.02); };
    if (k === 0) { note('sawtooth', 440, 438, 0, 0.16, 0.06, 1700); note('sawtooth', 349, 348, 0.19, 0.3, 0.06, 1600); }
    else if (k === 1) for (const i of [0, 1]) { note('sawtooth', 300, 190, i * 0.28, 0.2, 0.09, 1100); note('square', 610, 400, i * 0.28, 0.16, 0.025, 1900); }
    else if (k === 2) { note('sawtooth', 78, 76, 0, 1.3, 0.13, 420); note('triangle', 117, 115, 0.05, 1.25, 0.1, 700); }
    else if (k === 3) [0, 2, 2, -5, 4, 4, 0, 7, 7].forEach((n, i) => note('square', 392 * 2 ** (n / 12), 392 * 2 ** (n / 12), i * 0.17, i % 3 ? 0.08 : 0.15, 0.03, 2200));
    else { note('sawtooth', 520, 1700, 0, 0.35, 0.05, 3600); note('sawtooth', 1700, 900, 0.35, 0.6, 0.06, 3200); note('sawtooth', 1723, 880, 0.35, 0.6, 0.05, 3200); }
  }
}
