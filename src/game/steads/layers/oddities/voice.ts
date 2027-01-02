import type { Audio } from '../../../audio';

/** The calls of everybody with a body plan of its own: a plan names one as its `voice`, and may `S.say` any of them, or one of the noises, when it does something. */
export type Call = 'bell' | 'clack' | 'hush' | 'peep' | 'reed' | 'sail' | 'pop' | 'creak' | 'tap' | 'water' | 'beat';
/** Seconds between calls, about. None for those who make a noise only when there is a reason. */
export const EVERY: Partial<Record<string, number>> = { bell: 17, hush: 13, peep: 7, reed: 9, sail: 11, pop: 12, creak: 15 };

export class Cries {
  private live = new Set<AudioScheduledSourceNode>(); private noise: AudioBuffer | null = null; private n = 0;
  constructor(private audio: Audio) {}
  /** `near` 0 to 1, `size` metres, `own` 0 to 1 its own pitch, `up` how upset. */
  cry(what: string, near: number, size: number, own: number, up = 0) {
    const d = this.audio.desk; if (!d || near < 0.03 || this.n > 14) return; const t = d.ctx.currentTime + 0.01, k = Math.pow(1.7 / Math.max(0.4, size), 0.55) * (0.9 + 0.2 * own) * (1 + 0.25 * up), v = near * 0.5;
    switch (what) {
      // Something the size of a church, saying where it is.
      case 'bell': for (const [m, a, l] of [[1, 0.26, 5], [2.01, 0.12, 3.6], [2.98, 0.07, 2.4], [4.2, 0.03, 1.4]] as const) this.tone('sine', 150 * k * m, 143 * k * m, t, 0.05, l, v * a, 4000, 0.9); break;
      case 'clack': this.tone('square', 900 * k, 320 * k, t, 0.001, 0.05, v * 0.12, 2600, 0.15); this.hiss(t, 0.06, 1700 * k, 3, v * 0.5, 0.1); this.tone('sine', 300 * k, 170 * k, t, 0.001, 0.09, v * 0.3, 1500, 0.1); break;
      case 'tap': for (let i = 0; i < 4; i++) { this.tone('sine', (420 + 30 * i) * k, 210 * k, t + i * 0.1, 0.001, 0.045, v * 0.2, 1800, 0.05); this.hiss(t + i * 0.1, 0.02, 2200, 2, v * 0.14, 0); } break;
      case 'hush': this.hiss(t, 1.7, 520 * k, 1.2, v * 0.28, 0.5, 0.6); this.tone('sine', 210 * k, 165 * k, t + 0.1, 0.5, 1.5, v * 0.07, 900, 0.7); break;
      case 'peep': for (let i = 0, n = 2 + Math.floor(own * 3); i < n; i++) this.tone('triangle', 900 * k, (i === n - 1 ? 1500 : 1150) * k, t + i * 0.13, 0.01, 0.1, v * 0.14, 5000, 0.3); break;
      case 'reed': this.tone('sawtooth', 300 * k, 420 * k, t, 0.06, 0.42, v * 0.13, 1300 * k, 0.5, 0.02); this.tone('sawtooth', 430 * k, 290 * k, t + 0.44, 0.04, 0.6, v * 0.12, 1100 * k, 0.5, 0.025); break;
      case 'sail': this.hiss(t, 0.16, 900, 0.8, v * 0.45, 0.2); this.hiss(t + 0.2, 0.12, 1200, 0.8, v * 0.3, 0.2); this.tone('sine', 640 * k, 980 * k, t + 0.3, 0.15, 1.1, v * 0.05, 3000, 0.9, 0.012); break;
      case 'pop': this.tone('sine', 240 * k, 760 * k, t, 0.004, 0.08, v * 0.34, 3000, 0.15); this.tone('sine', 300 * k, 900 * k, t + 0.16, 0.004, 0.06, v * 0.2, 3000, 0.15); break;
      case 'creak': for (let i = 0; i < 7; i++) this.tone('sawtooth', (90 + 14 * i) * k, (80 + 12 * i) * k, t + i * 0.07 + 0.02 * Math.sin(i * 7), 0.004, 0.05, v * 0.17, 900, 0.3); break;
      case 'water': this.hiss(t, 4.5, 3800, 0.7, v * 0.16, 0.15, 0.8); for (let i = 0; i < 9; i++) this.tone('sine', 1100 + 130 * ((i * 5) % 7), 1700, t + 0.5 + i * 0.41, 0.004, 0.05, v * 0.05, 5000, 0.3); break;
      case 'beat': this.hiss(t, 0.3, 190, 0.9, v * 0.5, 0.1, 0.1); break;
    }
  }
  private tone(type: OscillatorType, f0: number, f1: number, at: number, rise: number, len: number, vol: number, cut: number, hall: number, wob = 0) {
    const d = this.audio.desk; if (!d || vol < 0.001) return; const { ctx, out } = d, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), h = ctx.createGain(), own: AudioNode[] = [f, g, h]; o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + len); f.type = 'lowpass'; f.frequency.value = cut; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + rise); g.gain.exponentialRampToValueAtTime(vol * 0.01, at + len); h.gain.value = hall * 0.5; o.connect(f).connect(g); g.connect(out); g.connect(h).connect(d.hall);
    if (wob) { const l = ctx.createOscillator(), q = ctx.createGain(); l.frequency.value = 23; q.gain.value = f0 * wob; l.connect(q).connect(o.frequency); l.start(at); l.stop(at + len); own.push(l, q); } this.run(o, at, len, own);
  }
  private hiss(at: number, len: number, hz: number, q: number, vol: number, hall: number, swell = 0) {
    const d = this.audio.desk; if (!d || vol < 0.001) return; const { ctx, out } = d; if (!this.noise) { this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const a = this.noise.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; } const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), h = ctx.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + Math.max(0.002, len * swell * 0.5)); g.gain.exponentialRampToValueAtTime(vol * 0.01, at + len); h.gain.value = hall; s.connect(f).connect(g); g.connect(out); g.connect(h).connect(d.hall); this.run(s, at, len, [f, g, h]);
  }
  private run(o: AudioScheduledSourceNode, at: number, len: number, own: AudioNode[]) { this.live.add(o); this.n = this.live.size >> 1; o.onended = () => { this.live.delete(o); this.n = this.live.size >> 1; o.disconnect(); for (const n of own) n.disconnect(); }; o.start(at); o.stop(at + len + 0.03); }
  dispose() { for (const o of this.live) { try { o.stop(); } catch { /* it had not begun */ } } this.live.clear(); }
}
