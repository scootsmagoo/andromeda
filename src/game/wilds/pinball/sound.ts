import type { Audio } from '../../audio';
import type { Noise } from './rules';

type Opt = { at?: number; type?: OscillatorType; wet?: number; soft?: number; wobble?: number; hz?: number; pan?: number };
const N = (m: number) => 440 * 2 ** ((m - 69) / 12);
/** What the band plays, by mood: roots of four bars, whether it is minor, beats a minute, how busy. */
const TUNES = { idle: { roots: [48, 45, 41, 43], minor: [0, 1, 0, 0], bpm: 104, busy: 0.4 }, play: { roots: [45, 45, 41, 43], minor: [1, 1, 0, 0], bpm: 138, busy: 0.75 }, dark: { roots: [40, 40, 41, 39], minor: [1, 1, 0, 1], bpm: 120, busy: 0.45 }, coin: { roots: [48, 53, 50, 55], minor: [0, 0, 1, 0], bpm: 150, busy: 0.8 }, house: { roots: [38, 41, 38, 44], minor: [1, 0, 1, 0], bpm: 152, busy: 0.9 }, jail: { roots: [45, 48, 50, 53], minor: [1, 0, 1, 0], bpm: 162, busy: 1 }, owner: { roots: [41, 48, 43, 50], minor: [0, 0, 0, 1], bpm: 132, busy: 1 } } as const;
export type Tune = keyof typeof TUNES;

/** Bells, coils, springs, wood, a crowd and a band. All made on the spot. */
export class PinSound {
  private live = new Set<AudioScheduledSourceNode>(); private noise: AudioBuffer | null = null; tune: Tune | null = null; /** How near, 0 to 1. */ near = 1; private step = 0; private next = 0; private roll: { g: GainNode; f: BiquadFilterNode; s: AudioBufferSourceNode } | null = null;
  constructor(private audio: Audio) {}
  private get d() { return this.audio.desk; }
  private play(src: AudioScheduledSourceNode, gain: GainNode, t0: number, t1: number, wet: number, pan: number) {
    const d = this.d!, tail: AudioNode[] = [gain]; let end: AudioNode = gain; if (pan) { const p = d.ctx.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); gain.connect(p); end = p; tail.push(p); } end.connect(d.out); if (wet > 0) { const w = d.ctx.createGain(); w.gain.value = wet; end.connect(w); w.connect(d.hall); tail.push(w); }
    this.live.add(src); src.addEventListener('ended', () => { this.live.delete(src); src.disconnect(); for (const n of tail) n.disconnect(); }); src.start(t0); src.stop(t1);
  }
  tone(a: number, b: number, s: number, vol: number, o: Opt = {}) {
    const d = this.d; if (!d || vol * this.near < 0.002 || this.live.size > 90) return; const c = d.ctx, t = c.currentTime + (o.at ?? 0), q = c.createOscillator(), g = c.createGain(); q.type = o.type ?? 'sine'; q.frequency.setValueAtTime(Math.max(12, a), t); if (a !== b) q.frequency.exponentialRampToValueAtTime(Math.max(12, b), t + s);
    if (o.wobble) { const l = c.createOscillator(), k = c.createGain(); l.frequency.value = o.hz ?? 6; k.gain.value = o.wobble; l.connect(k); k.connect(q.frequency); l.start(t); l.stop(t + s); l.addEventListener('ended', () => { l.disconnect(); k.disconnect(); }); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * this.near, t + Math.min(o.soft ?? 0.003, s * 0.5)); g.gain.exponentialRampToValueAtTime(0.0001, t + s); q.connect(g); this.play(q, g, t, t + s + 0.02, o.wet ?? 0.25, o.pan ?? 0);
  }
  private hiss(c: BaseAudioContext) { if (!this.noise || this.noise.sampleRate !== c.sampleRate) { this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const x = this.noise.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; } return this.noise; }
  air(a: number, b: number, s: number, vol: number, o: Opt & { q?: number } = {}) {
    const d = this.d; if (!d || vol * this.near < 0.002 || this.live.size > 90) return; const c = d.ctx, t = c.currentTime + (o.at ?? 0), n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.hiss(c); n.loop = true; f.type = 'bandpass'; f.Q.value = o.q ?? 1.2; f.frequency.setValueAtTime(a, t); f.frequency.exponentialRampToValueAtTime(b, t + s);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * this.near, t + Math.min(o.soft ?? 0.002, s * 0.6)); g.gain.exponentialRampToValueAtTime(0.0001, t + s); n.connect(f); f.connect(g); n.addEventListener('ended', () => f.disconnect()); this.play(n, g, t, t + s + 0.02, o.wet ?? 0.15, o.pan ?? 0);
  }
  /** A bell: a note and the notes that do not belong to it. */
  bell(m: number, vol: number, s = 0.9, o: Opt = {}) { const f = N(m); for (const [k, v, l] of [[1, 1, 1], [2.76, 0.42, 0.5], [5.4, 0.2, 0.25], [2, 0.25, 0.8]] as const) this.tone(f * k, f * k, s * l, vol * v, { wet: 0.5, ...o }); }
  /** A coil pulling something iron, somewhere under the floor. */
  coil(vol: number, pitch = 1, pan = 0) { this.tone(170 * pitch, 58 * pitch, 0.07, vol, { type: 'triangle', wet: 0.08, pan }); this.air(2400 * pitch, 900, 0.028, vol * 0.7, { q: 0.8, wet: 0.05, pan }); this.tone(95, 95, 0.05, vol * 0.3, { type: 'square', wet: 0, pan }); }
  crowd(k: number, s = 1.8) { this.air(700, 1050, s, 0.13 * k, { soft: s * 0.25, q: 0.7, wet: 0.5 }); this.air(1500, 1900, s * 0.8, 0.06 * k, { soft: s * 0.2, q: 1.2, wet: 0.5 }); for (let i = 0; i < 14 * k; i++) this.air(1300 + Math.random() * 900, 1200, 0.03, 0.07 * k, { at: 0.15 + Math.random() * s * 0.8, q: 2, wet: 0.3, pan: Math.random() * 1.4 - 0.7 }); }
  private run(notes: readonly number[], gap: number, vol: number, s = 0.7) { notes.forEach((m, i) => this.bell(m, vol, s, { at: i * gap })); }

  make(n: Noise, k = 1, x = 0) {
    switch (n) {
      case 'flip': this.coil(0.34, 1.1, x * 0.5); break; case 'unflip': this.air(900, 500, 0.03, 0.06); break;
      case 'bumper': this.coil(0.3, 0.8 + k * 0.12, x); this.bell([79, 83, 86][k] ?? 79, 0.17, 0.6, { pan: x }); break;
      case 'sling': this.coil(0.32, 1.35, x); this.tone(520, 240, 0.09, 0.12, { type: 'triangle', pan: x }); this.bell(74, 0.06, 0.25, { pan: x }); break;
      case 'drop': this.air(1500, 300, 0.09, 0.32, { pan: -0.2 }); this.tone(240, 90, 0.12, 0.3, { type: 'triangle' }); this.bell([72, 76, 79, 84][k] ?? 72, 0.13, 0.5); break;
      case 'gold': this.air(2200, 900, 0.05, 0.22); this.bell(88 + k * 3, 0.13, 0.5); break; case 'gem': this.bell([84, 88, 91][k] ?? 84, 0.16, 1.3); this.bell(([84, 88, 91][k] ?? 84) + 12, 0.05, 1, { at: 0.05 }); break;
      case 'bank': this.run([72, 76, 79, 84], 0.07, 0.13); this.tone(110, 55, 0.4, 0.25); break; case 'lanes': this.run([79, 83, 86, 91, 95], 0.055, 0.12); this.crowd(0.4, 1); break; case 'lane': this.bell([76, 79, 83, 86][k] ?? 76, 0.11, 0.7); break;
      case 'spin': { const c = Math.round(4 + k * 14); let t = 0; for (let i = 0; i < c; i++) { t += 0.032 + (i / c) ** 2 * 0.09; this.tone(1700, 1100, 0.016, 0.1 * (1 - i / c * 0.5), { at: t, type: 'square', wet: 0.1 }); } break; }
      case 'orbit': this.air(500, 3400, 0.7, 0.13, { soft: 0.3, q: 1.6 }); this.run([67, 72, 76], 0.08, 0.09); break;
      case 'ramp': this.air(700, 2600, 0.8, 0.12, { soft: 0.2, q: 2 }); this.run([72, 76, 79, 84, 88].map((m) => m + Math.round(k * 6)), 0.06, 0.12); this.crowd(0.25 + k * 0.5, 1.1); break;
      case 'scoop': this.tone(300, 45, 0.9, 0.4, { wet: 0.7 }); this.air(1200, 160, 0.9, 0.2, { wet: 0.6 }); break; case 'spit': this.coil(0.5, 0.7); this.air(300, 1500, 0.25, 0.2, { soft: 0.05 }); break;
      case 'knock': if (k > 0.08) { this.air(420 + 500 * k, 180, 0.06 + 0.05 * k, 0.3 * k, { pan: x, q: 0.9 }); this.tone(150 + 60 * k, 70, 0.07, 0.28 * k, { pan: x }); } break;
      case 'clack': this.tone(2300, 2250, 0.05, 0.24 * k, { type: 'triangle', wet: 0.2 }); this.tone(3700, 3600, 0.03, 0.13 * k); break;
      case 'launch': this.air(500, 180, 0.12, 0.4); this.tone(60, 220, 0.12, 0.4, { type: 'triangle' }); this.tone(190, 240, 0.5, 0.12, { type: 'triangle', wobble: 60, hz: 23, wet: 0.3 }); this.air(300, 2400, 1, 0.1 * k + 0.05, { soft: 0.5 }); break;
      case 'drain': this.tone(330, 82, 0.9, 0.2, { type: 'triangle', wet: 0.5 }); this.run([67, 64, 60, 55], 0.14, 0.08, 0.5); this.crowd(0.5 * k, 1.3); break; case 'saved': this.run([72, 79, 84], 0.07, 0.13); this.coil(0.3); break;
      case 'jackpot': this.run([72, 76, 79, 84, 88, 91].map((m) => m + Math.round(k * 5)), 0.05, 0.16, 1); this.bell(96, 0.1, 2, { at: 0.35 }); this.tone(55, 41, 0.9, 0.4); this.crowd(0.9, 2); break;
      case 'super': for (let j = 0; j < 3; j++) this.run([72, 76, 79, 84, 88, 91, 96].map((m) => m + j * 2), 0.05, 0.13, 1.2); this.tone(65, 32, 1.6, 0.5); for (const m of [60, 64, 67, 72, 76]) this.tone(N(m), N(m), 3, 0.07, { type: 'sawtooth', soft: 0.05, wet: 0.7, at: 0.4 }); this.crowd(1.6, 4); this.crowd(1.2, 6); break;
      case 'start': this.run([60, 67, 72, 75, 79], 0.1, 0.12); this.tone(82, 41, 1.4, 0.3); break; case 'done': this.run([72, 76, 79, 84, 79, 84, 88, 91], 0.085, 0.15, 1.2); this.crowd(1.2, 3); break;
      case 'jail': for (let i = 0; i < 7; i++) this.tone(i % 2 ? 660 : 880, i % 2 ? 660 : 880, 0.16, 0.08, { at: i * 0.17, type: 'square', wet: 0.3 }); for (let i = 0; i < 4; i++) this.air(1800, 700, 0.07, 0.3, { at: 0.1 + i * 0.11 }); this.crowd(1, 2.5); break;
      case 'dark': this.tone(110, 28, 2.2, 0.35, { type: 'sawtooth', wet: 0.6 }); for (let i = 0; i < 9; i++) this.air(2600, 1200, 0.03, 0.2, { at: i * 0.16 }); break; case 'relight': this.bell(60 + Math.round(k * 24), 0.09, 0.5); this.air(3000, 3600, 0.02, 0.1); break;
      case 'tilt': this.tone(196, 49, 1.4, 0.4, { type: 'sawtooth', wet: 0.3 }); this.air(500, 80, 1.2, 0.3); break; case 'warn': this.tone(233, 233, 0.2, 0.14, { type: 'square' }); this.tone(233, 233, 0.2, 0.14, { at: 0.28, type: 'square' }); break;
      case 'over': this.run([67, 64, 60, 55, 48], 0.2, 0.12, 1.2); this.crowd(0.8, 3); break; case 'bonus': for (let i = 0; i < 12; i++) this.bell(72 + ((i * 2) % 14), 0.07, 0.2, { at: 0.5 + i * 0.07 }); break; case 'extra': this.coil(0.6, 0.5); this.air(900, 500, 0.05, 0.5); this.run([79, 84, 88, 91, 96, 91, 96], 0.09, 0.14, 1.2); this.crowd(1.2, 2.5); break;
      case 'owner': for (const [f, at] of [[36.7, 0], [55, 0.4], [73.4, 0.9], [110, 1.5], [146.8, 2.1]] as const) this.tone(f, f * 1.003, 5.5, 0.22, { at, soft: 1.4, type: 'triangle', wet: 0.9 }); this.air(80, 240, 5, 0.3, { soft: 2.4, wet: 0.7 }); this.run([62, 69, 74, 81, 86], 0.5, 0.07, 3); break; case 'last': this.run([60, 60, 60, 72], 0.22, 0.14, 0.8); this.tone(65, 65, 1.6, 0.3, { wobble: 4, hz: 7 }); break;
      case 'coin': this.bell(88, 0.13, 0.4); this.bell(93, 0.13, 0.9, { at: 0.08 }); for (let i = 0; i < 5; i++) this.tone(2600 - i * 130, 2500 - i * 130, 0.06, 0.05, { at: 0.35 + i * 0.09 * (1 - i * 0.12), type: 'triangle' }); break;
      case 'kick': this.coil(0.7, 0.6, -0.6); this.air(300, 2600, 0.4, 0.22, { soft: 0.1 }); this.crowd(0.5, 1); break; case 'fell': this.air(900, 300, 0.35, 0.1, { soft: 0.1 }); this.tone(880, 330, 0.36, 0.06, { type: 'triangle' }); break; case 'near': this.crowd(0.25, 0.9); break;
    }
  }
  /** The spring, being pulled: a creak for each coil of it. */
  creak(k: number) { this.tone(95 + k * 150, 105 + k * 170, 0.06, 0.06 + 0.06 * k, { type: 'sawtooth', wet: 0.05 }); this.air(1800 + 1500 * k, 1500, 0.02, 0.07); }
  bubble(k: number) { this.tone(220 + 500 * k, 420 + 900 * k, 0.18, 0.07, { soft: 0.05, wet: 0.7 }); }
  /** Steel on wood: how fast it is rolling, 0 to 1. Call every frame. */
  rolling(v: number, pan: number) {
    const d = this.d; if (!d) return; if (!this.roll) { if (v < 0.02) return; const s = d.ctx.createBufferSource(), f = d.ctx.createBiquadFilter(), g = d.ctx.createGain(); s.buffer = this.hiss(d.ctx); s.loop = true; f.type = 'bandpass'; f.Q.value = 1.4; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(d.out); s.start(); this.roll = { g, f, s }; } void pan;
    const t = d.ctx.currentTime; this.roll.g.gain.setTargetAtTime(Math.min(1, v) * 0.11 * this.near, t, 0.05); this.roll.f.frequency.setTargetAtTime(130 + 620 * v, t, 0.06);
  }
  /** The band. Writes a little way ahead of itself. `k` is how loud. */
  band(k: number) {
    const d = this.d, T = this.tune ? TUNES[this.tune] : null; if (!d || !T || k * this.near < 0.03) { this.next = 0; return; } const now = d.ctx.currentTime, s16 = 60 / T.bpm / 4; if (this.next < now) { this.next = now + 0.06; }
    while (this.next < now + 0.14) {
      const i = this.step % 16, br = Math.floor(this.step / 16) % 4, root = T.roots[br]!, third = T.minor[br] ? 3 : 4, at = this.next - now, v = k * 0.9, ch = [0, third, 7, 12, 12 + third, 19], h = (this.step * 2654435761) >>> 0;
      if ([0, 3, 6, 8, 11, 14].includes(i)) this.tone(N(root - 12 + (i === 6 || i === 14 ? 7 : 0)), N(root - 12 + (i === 6 || i === 14 ? 7 : 0)), s16 * 1.9, 0.13 * v, { at, type: 'triangle', wet: 0.05 });
      if (i % 8 === 0) this.tone(125, 42, 0.13, 0.26 * v, { at, wet: 0 }); if (i % 8 === 4) this.air(1700, 1300, 0.09, 0.12 * v, { at, q: 0.6, wet: 0.2 }); if (T.busy > 0.5 && i % 2 === 0) this.air(7800, 7400, 0.025, 0.035 * v, { at, q: 1.5, wet: 0 });
      if ((h % 100) / 100 < T.busy * 0.62) this.tone(N(root + 24 + ch[(i * 5 + br * 2 + ((h >> 8) % 2)) % 6]!), N(root + 24 + ch[(i * 5 + br * 2 + ((h >> 8) % 2)) % 6]!), s16 * 1.6, 0.034 * v, { at, type: 'square', wet: 0.35, pan: i % 4 < 2 ? -0.35 : 0.35 });
      if (i === 0) for (const m of [0, third, 7]) this.tone(N(root + 12 + m), N(root + 12 + m), s16 * 15, 0.02 * v, { at, type: 'sawtooth', soft: 0.15, wet: 0.5 });
      this.step++; this.next += s16;
    }
  }
  dispose() { for (const s of this.live) { try { s.stop(); } catch { /* Done already. */ } } this.live.clear(); if (this.roll) { try { this.roll.s.stop(); } catch { /* Never began. */ } this.roll.s.disconnect(); this.roll.f.disconnect(); this.roll.g.disconnect(); this.roll = null; } }
}
