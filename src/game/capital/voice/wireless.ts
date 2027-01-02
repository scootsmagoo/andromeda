import type { Audio } from '../../audio';
import { airOf as airs, patter, DJ } from '../../../universe/capital/voice/programme';
import type { Ctx } from '../../field';
import type { Air } from './air';

type Tune = { bpm: number; /** Steps to a bar of eight. */ chords: readonly (readonly number[])[]; lead: readonly number[]; feel: 'march' | 'slink' | 'swing' | 'hymn'; wave: OscillatorType };
const R = -99, T = (bpm: number, feel: Tune['feel'], wave: OscillatorType, chords: Tune['chords'], lead: readonly number[]): Tune => ({ bpm, feel, wave, chords, lead });
/** The records there are. Notes are from middle C; -99 is a rest. */
const MARCH = T(116, 'march', 'square', [[0, 4, 7], [0, 4, 7], [5, 9, 12], [7, 11, 14]], [12, R, 12, 12, 16, R, 12, R, 19, R, 16, R, 12, R, 7, R, 17, R, 17, 17, 21, R, 17, R, 19, R, 23, R, 19, R, R, R]);
const ANTHEM = T(84, 'march', 'sawtooth', [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], [7, R, R, 7, 12, R, R, R, 14, R, 12, R, 9, R, R, R, 11, R, R, 11, 14, R, 17, R, 16, R, R, R, 12, R, R, R]);
const SLINK = T(92, 'slink', 'triangle', [[-3, 0, 4, 7], [2, 5, 9, 12], [-5, -1, 2, 5], [0, 4, 7, 11]], [R, R, 12, 14, 16, R, 14, 12, R, 9, R, R, 17, R, 16, R, R, R, 14, 16, 17, R, 14, 11, R, 12, R, R, R, R, 7, R]);
const SWING = T(138, 'swing', 'triangle', [[0, 4, 9], [-3, 4, 7], [2, 5, 9], [-5, 2, 5]], [16, R, 12, 9, R, 12, R, R, 16, R, 12, 9, R, 7, R, R, 14, R, 17, R, 21, R, 17, 14, 19, 17, 14, 11, 12, R, R, R]);
const LULL = T(70, 'slink', 'sine', [[0, 7, 16], [-3, 4, 12], [5, 9, 12], [-5, 5, 11]], [19, R, R, R, 16, R, 14, R, 12, R, R, R, R, R, R, R, 17, R, R, R, 16, R, 12, R, 14, R, R, R, R, R, R, R]);
const LONGHARP = T(104, 'swing', 'triangle', [[2, 5, 9], [0, 4, 7], [-2, 2, 5], [-3, 1, 4]], [14, 17, 21, R, 17, R, 14, R, 12, 16, 19, R, 16, R, 12, R, 10, 14, 17, R, 21, R, 22, 21, 19, 16, 13, R, 14, R, R, R]);
const CRATE: Record<string, readonly Tune[]> = { firm: [MARCH, ANTHEM], loose: [MARCH, SLINK, ANTHEM, LULL], free: [SWING, LONGHARP, SLINK, LULL], seized: [LONGHARP, SWING], straight: [ANTHEM], usurped: [LULL, SLINK, MARCH] };

/**
 * Venar Prime One, out of a small loudspeaker: records, and Ottoline Pax between them. What is in the crate goes by who holds the ward. Plays
 * on the game’s own desk through a box that makes it small, a little ahead of time; silent, it costs nothing.
 */
export class Wireless {
  private gain: GainNode | null = null; private chain: AudioNode[] = []; private ctx: BaseAudioContext | null = null; private at = 0; private step = 0; private rec = 0; private noise: AudioBuffer | null = null; private said = 0; private wait = 7; private vol = 0; private was = '';
  constructor(private audio: Audio) {}
  get on() { return this.vol > 0.02; }
  private open(): boolean {
    const d = this.audio.desk; if (!d) return false; if (this.ctx === d.ctx && this.gain) return true; this.shut(); const x = d.ctx, g = x.createGain(), lo = x.createBiquadFilter(), hi = x.createBiquadFilter(); g.gain.value = 0; hi.type = 'highpass'; hi.frequency.value = 260; lo.type = 'lowpass'; lo.frequency.value = 3300; g.connect(hi).connect(lo).connect(d.out); this.gain = g; this.chain = [hi, lo]; this.ctx = x; this.at = x.currentTime + 0.1;
    const n = x.createBuffer(1, x.sampleRate / 4, x.sampleRate), q = n.getChannelData(0); for (let i = 0; i < q.length; i++) q[i] = Math.random() * 2 - 1; this.noise = n; return true;
  }
  private note(f: number, t: number, len: number, v: number, type: OscillatorType, slide = 1) { const x = this.ctx!, o = x.createOscillator(), g = x.createGain(); o.type = type; o.frequency.setValueAtTime(f * slide, t); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(f, t + 0.05); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0006, t + len); o.connect(g).connect(this.gain!); o.onended = () => { o.disconnect(); g.disconnect(); }; o.start(t); o.stop(t + len + 0.03); }
  private tap(t: number, len: number, v: number, f: number) { const x = this.ctx!, s = x.createBufferSource(), g = x.createGain(), q = x.createBiquadFilter(); s.buffer = this.noise; q.type = 'bandpass'; q.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0006, t + len); s.connect(q).connect(g).connect(this.gain!); s.onended = () => { s.disconnect(); q.disconnect(); g.disconnect(); }; s.start(t); s.stop(t + len + 0.02); }
  private play(u: Tune) {
    const i = this.step, bar = Math.floor(i / 8) % 4, q = i % 8, e = 30 / u.bpm, t = this.at, C = u.chords[bar]!, hz = (n: number) => 261.63 * 2 ** (n / 12), L = u.lead[i % 32]!, turn = Math.floor(i / 32) % 4;
    if (u.feel === 'march') { if (q % 2 === 0) this.note(hz(C[q % 4 ? 2 : 0]! - 24), t, e * 1.5, 0.2, 'triangle'); else for (const n of C) this.note(hz(n - 12), t, e * 0.6, 0.04, 'square'); this.tap(t, 0.05, q % 2 ? 0.05 : 0.11, 1800); if (q === 7 && bar === 3) for (let k = 0; k < 3; k++) this.tap(t + (k * e) / 3, 0.04, 0.07, 1800); }
    else { const late = u.feel === 'swing' && q % 2 ? e * 0.28 : 0; if (q % 2 === 0) this.note(hz([C[0]!, C[2]!, C[1]!, C[2]! + (bar % 2 ? 1 : -1)][q / 2]! - 24), t, e * 1.9, 0.22, 'sine'); if (q === 2 || q === 5) for (const n of C) this.note(hz(n), t + late, e * 1.4, 0.035, 'triangle'); this.tap(t + late, q % 4 === 2 ? 0.12 : 0.03, q % 4 === 2 ? 0.045 : 0.028, q % 4 === 2 ? 2600 : 5200); if (L !== R && turn !== 3) this.note(hz(L), t + late, e * 1.8, 0.11, u.wave, 0.97); this.at += e; this.step++; return; }
    if (L !== R && turn !== 3) for (const d of [1, 1.006]) this.note(hz(L) * d, t, e * 1.5, 0.05, u.wave); this.at += e; this.step++;
  }
  /** `want` 0 to 1: how well it can be heard from here. */
  update(dt: number, want: number, a: Air, c: Ctx, talk: boolean) {
    this.vol += (want - this.vol) * Math.min(1, dt * 2.5); if (this.vol < 0.01 && want < 0.01) { if (this.gain) this.gain.gain.value = 0; return; } if (!this.open()) return; const x = this.ctx!, key = airs(a.mood, a.R.end, a.seized), crate = CRATE[key]!; if (key !== this.was) { this.was = key; this.step = 0; this.wait = Math.min(this.wait, 2.5); }
    // The record is turned down while she talks.
    this.said = Math.max(0, this.said - dt); this.gain!.gain.setTargetAtTime(this.vol * (this.said > 0 ? 0.1 : 0.3), x.currentTime, 0.15); if (this.at < x.currentTime) this.at = x.currentTime + 0.05; for (let n = 0; this.at < x.currentTime + 0.35 && n < 6; n++) { this.play(crate[this.rec % crate.length]!); if (this.step >= 32 * 5) { this.step = 0; this.rec++; } }
    if (!talk || (this.wait -= dt) > 0) return; this.wait = 34 + (this.rec % 3) * 7; this.said = 6.5; const n = a.count('dj', 1); c.shout(DJ.name, patter(key, n));
  }
  private shut() { this.gain?.disconnect(); for (const n of this.chain) n.disconnect(); this.gain = null; this.chain = []; this.ctx = null; }
  dispose() { this.shut(); }
}
