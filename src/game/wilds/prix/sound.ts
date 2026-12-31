import { clamp, damp } from '../../../core/math';
import type { Audio } from '../../audio';
import { GiftSound } from '../../strange/gifts-sound';

/** The band, the crowd, everybody’s voice, and what a road sounds like at a kilometre a second. */

const N = (n: number) => 55 * 2 ** (n / 12);
/** Roots of the chords, in semitones over A, and whether each is minor. Two tunes: one for the rounds, one for the final. */
const SONGS: readonly { bpm: number; ch: readonly [number, number][]; lead: readonly number[]; bass: readonly number[] }[] = [
  { bpm: 156, ch: [[0, 1], [-4, 0], [3, 0], [-2, 0], [0, 1], [-4, 0], [5, 1], [7, 0]], lead: [12, -1, -1, 15, -1, -1, 19, -1, 17, -1, 15, -1, 14, -1, 10, -1, 12, -1, -1, 8, -1, -1, 15, -1, 14, -1, 12, -1, 10, -1, 7, -1], bass: [0, 0, 12, 0, 0, 12, 0, 10, 0, 0, 12, 0, 7, 0, 12, 10] },
  { bpm: 172, ch: [[0, 1], [0, 1], [1, 0], [1, 0], [5, 1], [3, 0], [1, 0], [7, 0]], lead: [12, 12, -1, 13, -1, 12, -1, 10, 12, -1, 7, -1, 8, -1, 10, -1, 12, 12, -1, 15, -1, 17, -1, 19, 20, -1, 19, -1, 17, -1, 13, -1], bass: [0, 12, 0, 0, 12, 0, 1, 0, 0, 12, 0, 0, 7, 0, 8, 7] },
];
interface Loop { g: GainNode; f: BiquadFilterNode; p?: AudioParam; v: number; stop(): void }

export class RaceSound extends GiftSound {
  private ctx: BaseAudioContext | null = null; private bus: GainNode | null = null; private cut: BiquadFilterNode | null = null; private loops: Record<string, Loop> = {}; private buf: AudioBuffer | null = null;
  private at = 0; private beat = 0; private on = -1; private hush = 1;
  /** 0 to 1. */ heat = 0; crowd = 0; slide = 0; scrape = 0; wind = 0; /** Time running slow. */ slow = 0;
  constructor(private desk: Audio) { super(desk); }
  /** Starts one of the tunes from the top, or stops with -1. */
  song(n: number) { if (n === this.on) return; this.on = n; this.beat = 0; this.at = 0; }
  get playing() { return this.on >= 0; }
  private rig(): BaseAudioContext | null {
    const d = this.desk.desk; if (!d) return null; if (this.ctx === d.ctx) return d.ctx; this.drop(); const c = (this.ctx = d.ctx), b = (this.buf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate)), x = b.getChannelData(0); let br = 0; for (let i = 0; i < x.length; i++) { const w = Math.random() * 2 - 1; br = br * 0.94 + w * 0.06; x[i] = w * 0.5 + br * 2; }
    this.bus = c.createGain(); this.bus.gain.value = 0.55; this.cut = c.createBiquadFilter(); this.cut.type = 'lowpass'; this.cut.frequency.value = 18000; this.bus.connect(this.cut); this.cut.connect(d.out);
    const loop = (type: BiquadFilterType, hz: number, q: number, rate: number, wob = 0): Loop => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(d.out); let l: OscillatorNode | null = null, k: GainNode | null = null; if (wob) { l = c.createOscillator(); k = c.createGain(); l.frequency.value = wob; k.gain.value = hz * 0.25; l.connect(k); k.connect(f.frequency); l.start(); } s.start(); return { g, f, v: 0, stop() { try { s.stop(); l?.stop(); } catch { /* Never started. */ } s.disconnect(); f.disconnect(); g.disconnect(); l?.disconnect(); k?.disconnect(); } }; };
    this.loops = { roar: loop('bandpass', 760, 0.6, 1, 0.7), high: loop('bandpass', 1900, 2.2, 0.8, 1.9), slide: loop('bandpass', 2300, 5, 1.2, 11), scrape: loop('bandpass', 1100, 1.4, 0.6, 27), wind: loop('bandpass', 420, 0.5, 1) }; return c;
  }
  private drop() { for (const l of Object.values(this.loops)) l.stop(); this.loops = {}; this.bus?.disconnect(); this.cut?.disconnect(); this.bus = this.cut = null; this.ctx = null; }
  /** Every frame. */
  update(dt: number) {
    const c = this.rig(); if (!c) return; const t = c.currentTime, set = (k: string, v: number, hz?: number) => { const l = this.loops[k]!; l.v += (v - l.v) * damp(9, dt || 0.016); l.g.gain.setTargetAtTime(l.v < 0.0005 ? 0 : l.v, t, 0.04); if (hz) l.f.frequency.setTargetAtTime(hz, t, 0.06); };
    set('roar', this.crowd * 0.42); set('high', this.crowd * this.crowd * 0.2); set('slide', this.slide * 0.16, 1500 + 1500 * this.slide); set('scrape', this.scrape * 0.5); set('wind', this.wind * 0.3, 260 + 1500 * this.wind);
    this.hush += ((this.slow ? 0.16 : 1) - this.hush) * damp(6, dt || 0.016); this.cut!.frequency.setTargetAtTime(18000 * this.hush * this.hush + 260, t, 0.05); this.desk.aside = this.on >= 0 ? 1 : 0;
    if (this.on < 0) return; const S = SONGS[this.on]!, st = 60 / S.bpm / 4; if (this.at < t) this.at = t + 0.05; while (this.at < t + 0.16) { this.play16(S, this.at); this.at += st; this.beat++; }
  }
  private note(f: number, t: number, s: number, v: number, type: OscillatorType, cut = 0, to = f) { const c = this.ctx!, q = c.createOscillator(), g = c.createGain(); q.type = type; q.frequency.setValueAtTime(f, t); if (to !== f) q.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + s); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + s); let last: AudioNode = q; let fl: BiquadFilterNode | null = null; if (cut) { fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 5; fl.frequency.setValueAtTime(cut, t); fl.frequency.exponentialRampToValueAtTime(Math.max(80, cut * 0.2), t + s); q.connect(fl); last = fl; } last.connect(g); g.connect(this.bus!); q.start(t); q.stop(t + s + 0.02); q.onended = () => { q.disconnect(); fl?.disconnect(); g.disconnect(); }; }
  private hiss(hz: number, t: number, s: number, v: number, type: BiquadFilterType = 'highpass') { const c = this.ctx!, q = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); q.buffer = this.buf; f.type = type; f.frequency.value = hz; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + s); q.connect(f); f.connect(g); g.connect(this.bus!); q.start(t, (this.beat * 0.137) % 2); q.stop(t + s + 0.02); q.onended = () => { q.disconnect(); f.disconnect(); g.disconnect(); }; }
  private play16(S: (typeof SONGS)[number], t: number) {
    const b = this.beat, i = b % 16, bar = Math.floor(b / 16), [root, minor] = S.ch[bar % S.ch.length]!, h = this.heat, r = root + 0;
    if (i % 4 === 0) this.note(150, t, 0.2, 0.75, 'sine', 0, 42); if (h > 0.15 && i % 8 === 4) { this.hiss(1500, t, 0.16, 0.34, 'bandpass'); this.note(210, t, 0.09, 0.2, 'triangle', 0, 120); } if (h > 0.1) this.hiss(8200, t, i % 4 === 2 ? 0.11 : 0.035, i % 4 === 2 ? 0.17 : 0.08);
    this.note(N(r + S.bass[i]!) * (r + S.bass[i]! > 12 ? 0.5 : 1), t, 0.13, 0.32, 'sawtooth', 420 + 1500 * h);
    if (i % 16 === 0 || i === 6 || i === 11) for (const k of [0, minor ? 3 : 4, 7, 12]) this.note(N(r + 24 + k), t, i ? 0.13 : 0.3, 0.055, 'sawtooth', 1500 + 2500 * h);
    if (h > 0.45) { const a = [0, 7, 12, minor ? 15 : 16, 19, 12][b % 6]!; this.note(N(r + 36 + a), t, 0.09, 0.05 * h, 'square', 3800); }
    if (h > 0.3 && bar % 8 >= (h > 0.75 ? 0 : 4)) { const l = S.lead[b % 32]!; if (l >= 0) { this.note(N(l + 36), t, 0.24, 0.12, 'square', 3200); this.note(N(l + 36) * 1.006, t, 0.24, 0.08, 'sawtooth', 2600); } }
    if (bar % 8 === 7 && i >= 8) this.hiss(1200 + i * 120, t, 0.08, 0.12 + (i - 8) * 0.03, 'bandpass'); if (bar % 8 === 0 && i === 0) this.hiss(4200, t, 1.1, 0.24);
  }
  /** What somebody sounds like when they say that. Nobody has ever caught a word of it. */
  babble(v: { hz: number; type: OscillatorType; pace: number; sway: number }, text: string, vol = 1) {
    if (text.startsWith('(')) { if (/bell/.test(text)) this.tone(1046, 1044, 2.2, 0.12 * vol, { wet: 1 }); else { this.air(500, 1300, 0.8, 0.12 * vol, { soft: 0.5 }); this.air(1100, 380, 1, 0.1 * vol, { at: 0.9, soft: 0.3 }); } return; }
    const syl = text.toLowerCase().match(/[aeiouy]+/g) ?? [], loud = text === text.toUpperCase(); let t = 0; for (let i = 0; i < Math.min(syl.length, 26); i++) { const c = syl[i]!.charCodeAt(0), q = text.length ? (i / syl.length) : 0, end = text.endsWith('?') && q > 0.8 ? 1.35 : text.endsWith('!') ? 1.12 : 1 - 0.12 * q, f = v.hz * end * (1 + v.sway * Math.sin(i * 2.4 + c) * 0.6) * (loud ? 1 : 1 + ((c % 7) - 3) * 0.03), d = v.pace * (0.8 + (c % 5) * 0.12); this.tone(f, f * (1 + 0.1 * Math.sin(c)), d * 0.92, 0.055 * vol, { at: t, type: v.type, wet: 0.12 }); this.tone(f * (2 + (c % 3)), f * (2 + (c % 3)), d * 0.7, 0.022 * vol, { at: t, type: 'sine', wet: 0.1 }); t += d + (i % 5 === 4 ? v.pace * 0.7 : 0); }
  }
  lamp(n: number) { this.tone(330, 330, 0.28, 0.24, { type: 'square', wet: 0.6 }); this.tone(165, 165, 0.35, 0.2); void n; }
  green() { this.tone(660, 660, 0.9, 0.24, { type: 'square', wet: 0.8 }); this.tone(990, 990, 0.9, 0.14, { type: 'square', wet: 0.8 }); this.air(200, 3000, 0.7, 0.4); }
  pad() { this.tone(240, 1500, 0.3, 0.16, { type: 'sawtooth' }); this.air(500, 4200, 0.45, 0.4, { q: 1 }); this.tone(70, 40, 0.3, 0.4); }
  hoop(n: number) { const f = 523 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, n)]! / 12); this.tone(f, f, 0.5, 0.15, { type: 'triangle', wet: 0.7 }); this.tone(f * 2, f * 2, 0.3, 0.06, { wet: 0.8 }); }
  drift(n: number) { [392, 523, 698, 880].slice(0, n + 1).forEach((f, i) => this.tone(f, f * 1.02, 0.16, 0.12, { at: i * 0.045, type: 'square', wet: 0.4 })); this.air(400, 3000 + n * 1200, 0.4, 0.22 + n * 0.08); }
  step(n: number) { this.tone(500 + n * 260, 640 + n * 320, 0.09, 0.12, { type: 'square', wet: 0.2 }); }
  crate() { [659, 784, 988, 1318].forEach((f, i) => this.tone(f, f, 0.12, 0.11, { at: i * 0.05, type: 'triangle', wet: 0.4 })); }
  clang(k = 1) { for (const f of [210, 527, 843, 1290]) this.tone(f, f * 0.98, 0.5, 0.13 * k, { type: 'triangle', wet: 0.5 }); this.tone(90, 38, 0.3, 0.55 * k); this.air(900, 200, 0.25, 0.4 * k); }
  item(k: string, near = 1) {
    if (k === 'wind') { this.air(200, 2600, 3.2, 0.5 * near, { soft: 0.4, q: 0.7 }); this.tone(1200, 700, 0.08, 0.2 * near, { type: 'square' }); } else if (k === 'invoice') { this.tone(1760, 1760, 0.08, 0.14 * near, { type: 'square' }); this.tone(2093, 2093, 0.4, 0.14 * near, { at: 0.08, type: 'square', wet: 0.5 }); this.air(3000, 5000, 0.2, 0.16 * near); }
    else if (k === 'soup') { for (let i = 0; i < 6; i++) this.tone(260 - i * 18, 480 - i * 20, 0.09, 0.14 * near, { at: i * 0.07 + (i % 2) * 0.02 }); this.air(700, 200, 0.5, 0.3 * near); } else if (k === 'umbrella') { this.air(300, 2200, 0.18, 0.4 * near); this.tone(330, 990, 0.25, 0.14 * near, { at: 0.1, type: 'triangle', wet: 0.8 }); }
    else if (k === 'anvil') { this.clang(1.2 * near); this.tone(60, 30, 0.9, 0.6 * near); } else { for (let i = 0; i < 9; i++) this.tone(1400 - i * 130, 700 + i * 130, 0.05, 0.12 * near, { at: i * 0.035, type: 'square' }); this.tone(520, 519, 0.6, 0.14 * near, { at: 0.36, wet: 0.8 }); }
  }
  boing() { this.tone(320, 1200, 0.3, 0.16, { type: 'triangle', wobble: 90, hz: 24, wet: 0.7 }); }
  bang(near: number) { this.tone(110, 34, 0.6, 0.5 * near, { wet: 0.8 }); this.air(1800, 200, 0.6, 0.35 * near); this.air(5200, 3000, 1.2, 0.09 * near, { at: 0.3, q: 0.5 }); }
  bell(near: number) { for (const [m, v, s] of [[1, 0.4, 5], [2.0, 0.24, 4], [2.4, 0.18, 3.2], [3, 0.12, 2.4], [4.5, 0.08, 1.4]] as const) this.tone(98 * m, 97.8 * m, s, v * near, { soft: 0.004, wet: 0.8 }); }
  tada(best: boolean) { const n = best ? [523, 659, 784, 1046, 1318, 1568] : [392, 494, 587]; n.forEach((f, i) => { this.tone(f, f, 1.7 - i * 0.12, 0.14, { at: i * 0.1, type: 'sawtooth', wet: 0.6, soft: 0.01 }); this.tone(f / 2, f / 2, 1.4, 0.1, { at: i * 0.1, type: 'square', wet: 0.4 }); }); }
  shutter() { this.air(6000, 2400, 0.05, 0.6, { soft: 0.002, wet: 0.2 }); this.air(3000, 7000, 0.06, 0.5, { at: 0.09, soft: 0.002 }); }
  sad() { [330, 311, 294, 277].forEach((f, i) => this.tone(f, i === 3 ? f * 0.8 : f, i === 3 ? 1.1 : 0.3, 0.12, { at: i * 0.32, type: 'triangle', wobble: i === 3 ? 9 : 0, hz: 6, wet: 0.5 })); }
  volume(near: number) { return clamp(near, 0, 1); }
  override dispose() { this.on = -1; this.desk.aside = 0; this.drop(); super.dispose(); }
}
