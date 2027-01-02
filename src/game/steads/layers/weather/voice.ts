import { saturate } from '../../../../core/math';
import type { Audio } from '../../../audio';

/** What weather sounds like. Four noises that go on and are only ever turned up and down, and a few that happen. */
type Loop = 'rain' | 'roof' | 'wind' | 'fizz';
const LOOP: Record<Loop, { type: BiquadFilterType; hz: number; q: number; vol: number }> = { rain: { type: 'highpass', hz: 1900, q: 0.3, vol: 0.05 }, roof: { type: 'lowpass', hz: 620, q: 0.5, vol: 0.2 }, wind: { type: 'bandpass', hz: 330, q: 0.9, vol: 0.34 }, fizz: { type: 'bandpass', hz: 5200, q: 2.5, vol: 0.05 } };
export class Voice {
  private noise: AudioBuffer | null = null; private on = new Map<Loop, { s: AudioBufferSourceNode; f: BiquadFilterNode; g: GainNode; v: number }>(); private live = new Set<AudioScheduledSourceNode>(); private t = 0;
  constructor(private audio: Audio) {}
  private hush(ctx: BaseAudioContext) { if (this.noise) return this.noise; const n = ctx.sampleRate * 3, b = (this.noise = ctx.createBuffer(1, n, ctx.sampleRate)), a = b.getChannelData(0); let low = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; low += (w - low) * 0.2; a[i] = w * 0.55 + low * 0.9; } return b; }
  /** Once a frame; each 0 to 1. */
  set(dt: number, want: Record<Loop, number>, gust: number) {
    if ((this.t -= dt) > 0) return; this.t = 0.08; const d = this.audio.desk; if (!d) return; const now = d.ctx.currentTime;
    for (const k of ['rain', 'roof', 'wind', 'fizz'] as const) {
      const v = saturate(want[k]), L = LOOP[k]; let n = this.on.get(k); if (!n) { if (v < 0.01) continue; const s = d.ctx.createBufferSource(), f = d.ctx.createBiquadFilter(), g = d.ctx.createGain(); s.buffer = this.hush(d.ctx); s.loop = true; s.playbackRate.value = 0.9 + 0.07 * this.on.size; f.type = L.type; f.frequency.value = L.hz; f.Q.value = L.q; g.gain.value = 0; s.connect(f).connect(g).connect(d.out); s.start(); n = { s, f, g, v: 0 }; this.on.set(k, n); }
      if (v < 0.005 && n.v < 0.005) { if (v === 0) { n.s.stop(); n.s.disconnect(); n.f.disconnect(); n.g.disconnect(); this.on.delete(k); } continue; }
      n.v = v; n.g.gain.setTargetAtTime(v * L.vol, now, 0.35); if (k === 'wind') n.f.frequency.setTargetAtTime(230 + 420 * v * gust, now, 0.5);
    }
  }
  /** A struck bell, `near` 0 to 1. */
  bell(near: number) { for (const [m, a, l] of [[1, 0.2, 2.6], [2.76, 0.1, 1.5], [5.4, 0.05, 0.7]] as const) this.tone(620 * m, 612 * m, l, near * a, 0.5); }
  /** The sky saying something back: one note of a chord, higher each time. */
  glass(i: number, near = 1) { const f = [262, 330, 392, 494, 587][i % 5]!; this.tone(f, f * 1.003, 2.8, 0.1 * near, 1, 0.25); this.tone(f * 2.01, f * 2, 2, 0.035 * near, 1, 0.35); }
  tick(near: number) { this.tone(2600 + Math.random() * 1500, 900, 0.03, 0.12 * near, 0.05); }
  fall(near: number) { this.tone(900, 90, 2.4, 0.09 * near, 0.6, 0.8); }
  private tone(f0: number, f1: number, len: number, vol: number, hall: number, rise = 0.003) { const d = this.audio.desk; if (!d || vol < 0.001 || this.live.size > 24) return; const t = d.ctx.currentTime + 0.01, o = d.ctx.createOscillator(), g = d.ctx.createGain(), h = d.ctx.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + rise); g.gain.exponentialRampToValueAtTime(vol * 0.008, t + len); h.gain.value = hall * 0.5; o.connect(g); g.connect(d.out); g.connect(h).connect(d.hall); this.live.add(o); o.onended = () => { this.live.delete(o); o.disconnect(); g.disconnect(); h.disconnect(); }; o.start(t); o.stop(t + len + 0.05); }
  dispose() { for (const n of this.on.values()) { try { n.s.stop(); } catch { /* not begun */ } n.s.disconnect(); n.f.disconnect(); n.g.disconnect(); } this.on.clear(); for (const o of this.live) { try { o.stop(); } catch { /* not begun */ } } this.live.clear(); }
}
