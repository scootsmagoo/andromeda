import type { Audio } from '../../audio';

const hz = (st: number) => 523.25 * 2 ** (st / 12);
/** The tune: a cradle song, half tones over C, and the beats each note begins on. The flock only knows bits of it, until the end. */
export const TUNE: readonly (readonly [number, number])[] = [[0, 0], [4, 1], [7, 2], [9, 3], [7, 4], [4, 5.5], [2, 6], [0, 7], [2, 8], [5, 9], [9, 10], [12, 11], [11, 12], [7, 13.5], [9, 14], [7, 15], [0, 16], [4, 17], [7, 18], [12, 19], [14, 20], [12, 21.5], [9, 22], [7, 23], [5, 24], [4, 25], [2, 26], [-1, 27], [0, 28]];
const BASS = [[-24, 0], [-19, 4], [-22, 8], [-17, 12], [-24, 16], [-15, 20], [-17, 24], [-24, 28]] as const;

/** A hundred thousand wings, and what they have to say: glass, wind, and half a cradle song. With no sound there is nothing to do. */
export class Voice {
  private live = new Set<AudioScheduledSourceNode>(); private nodes = new Set<AudioNode>(); private noise: AudioBuffer | null = null; private gone = false; private bed: { g: GainNode; f: BiquadFilterNode; low: GainNode; lf: BiquadFilterNode; hum: GainNode } | null = null;
  constructor(private audio: Audio) {}
  private get d() { return this.gone ? null : this.audio.desk; }
  private keep(s: AudioScheduledSourceNode, at: number, len: number, own: AudioNode[]) { this.live.add(s); for (const n of own) this.nodes.add(n); s.onended = () => { this.live.delete(s); s.disconnect(); for (const n of own) { n.disconnect(); this.nodes.delete(n); } }; s.start(at); s.stop(at + len + 0.05); }
  private hiss(ctx: BaseAudioContext) { if (!this.noise) { this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const x = this.noise.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; } return this.noise; }
  private note(type: OscillatorType, f: readonly number[], at: number, len: number, vol: number, cut = 6000, hall = 0.8, soft = 0.006) {
    const d = this.d; if (!d || vol < 0.001) return; const { ctx, out } = d, t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(), q = ctx.createBiquadFilter(), h = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f[0]!, t); f.forEach((v, i) => { if (i) o.frequency.exponentialRampToValueAtTime(Math.max(12, v), t + (len * i) / (f.length - 1)); }); q.type = 'lowpass'; q.frequency.value = cut; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + soft); g.gain.exponentialRampToValueAtTime(0.0004, t + len); h.gain.value = hall; o.connect(q).connect(g); g.connect(out); g.connect(h).connect(d.hall); this.keep(o, t, len, [q, g, h]);
  }
  private air(at: number, len: number, a: number, b: number, vol: number, q = 1, soft = 0.2, hall = 0.4) { const d = this.d; if (!d || vol < 0.002) return; const { ctx, out } = d, t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), h = ctx.createGain(); s.buffer = this.hiss(ctx); s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(a, t); f.frequency.exponentialRampToValueAtTime(b, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(soft, len * 0.7)); g.gain.exponentialRampToValueAtTime(0.0005, t + len); h.gain.value = hall; s.connect(f).connect(g); g.connect(out); g.connect(h).connect(d.hall); this.keep(s, t, len, [f, g, h]); }
  /** One small bell. */
  bell(st: number, k = 1, at = 0) { const f = hz(st); this.note('sine', [f, f], at, 2.6, 0.13 * k, 9000, 1); this.note('sine', [f * 2.756, f * 2.756], at, 0.9, 0.035 * k, 12000, 1); this.note('triangle', [f * 0.5, f * 0.5], at, 1.6, 0.05 * k, 1800, 0.8); }
  /** So many notes of the tune, from one of them on. */
  tune(from: number, n: number, k = 1, beat = 0.42) { const t0 = TUNE[from]?.[1] ?? 0; for (let i = from; i < Math.min(TUNE.length, from + n); i++) { const [st, b] = TUNE[i]!; this.bell(st, k, (b - t0) * beat); } }
  /** All of it, with everybody joining in. */
  whole(k = 1) { const B = 0.5; this.tune(0, TUNE.length, 1.15 * k, B); for (const [st, b] of BASS) for (const [q, v] of [[0, 1], [7, 0.55], [12, 0.6], [16, 0.35]] as const) { const f = hz(st + q); this.note('triangle', [f, f * 1.001], b * B, 3.4 * B + 1.4, 0.085 * v * k, 700 + f, 1, 0.5); } }
  /** Pouring from one thing into another. */
  gather(k = 1) { this.air(0, 3, 500, 3400, 0.2 * k, 1.1, 1.8, 0.8); this.air(0.4, 2.6, 180, 900, 0.2 * k, 0.8, 1.2, 0.6); for (let i = 0; i < 16; i++) this.bell([0, 4, 7, 9, 12, 14, 16, 19][(i * 3) % 8]! + (i > 8 ? 12 : 0), 0.22 * k, 0.3 + i * 0.13); }
  burst(k = 1) { this.air(0, 1.8, 3600, 300, 0.4 * k, 0.8, 0.03, 0.9); this.note('sine', [130, 42], 0, 0.9, 0.3 * k, 400, 0.5); for (let i = 0; i < 12; i++) this.bell(24 - i * 2 + (i % 3), 0.2 * k, i * 0.05); }
  yes(n = 0) { [0, 4, 7, 12].forEach((s, i) => this.bell(s + [0, 2, 5, 7][n % 4]!, 0.8, i * 0.1)); }
  /** Something small, hiding: quicker as one gets near. */
  peep(near: number) { this.note('sine', [1568, 2093, 1865], 0, 0.24, 0.05 + 0.09 * near, 9000, 0.9); this.note('sine', [2093, 2637], 0.16, 0.2, 0.03 + 0.05 * near, 9000, 0.9); }
  laugh() { for (let i = 0; i < 9; i++) this.note('sine', [1319 * 1.06 ** (i % 4), 1760 * 1.05 ** (i % 4)], i * 0.085, 0.13, 0.07, 9000, 0.9); }
  /** Hurt, all of them at once. */
  hurt(k = 1) { for (let i = 0; i < 8; i++) this.note('sawtooth', [980 + i * 73, 420 + i * 21, 610 + i * 40], i * 0.02, 1.3, 0.028 * k, 2600, 0.9, 0.05); this.air(0, 1.1, 5200, 900, 0.25 * k, 1.4, 0.02, 0.7); }
  pulse(k: number) { this.note('sine', [220, 28], 0, 1.3, 0.5 * k, 500, 0.5); this.note('square', [90, 45], 0, 0.7, 0.12 * k, 420, 0.4); this.air(0, 0.8, 200, 2400, 0.25 * k, 1, 0.02, 0.6); }
  spear(k = 1) { this.air(0, 1.1, 900, 5200, 0.4 * k, 1.2, 0.05, 0.7); this.note('sawtooth', [160, 640, 990], 0, 0.7, 0.09 * k, 3000, 0.7, 0.02); for (let i = 0; i < 7; i++) this.bell(12 + i * 2, 0.2 * k, i * 0.045); }
  strike(k = 1) { this.air(0, 0.7, 6000, 500, 0.4 * k, 0.9, 0.004, 0.7); this.note('sine', [180, 40], 0, 0.6, 0.45 * k, 600, 0.4); }
  eat() { this.note('sine', [1200 + Math.random() * 900, 2600], 0, 0.12, 0.06, 9000, 0.6); this.air(0, 0.14, 4000, 7000, 0.07, 2, 0.004, 0.4); }
  roar(k = 1) { this.note('sawtooth', [55, 92, 70, 48], 0, 2.4, 0.3 * k, 900, 0.9, 0.12); this.note('sawtooth', [83, 139, 104, 71], 0.03, 2.3, 0.2 * k, 1400, 0.9, 0.12); this.air(0, 2.2, 300, 1500, 0.4 * k, 0.8, 0.3, 0.9); for (let i = 0; i < 10; i++) this.bell(7 + ((i * 5) % 12), 0.12 * k, 0.2 + i * 0.1); }
  hoof(k: number) { this.note('sine', [150, 52], 0, 0.16, 0.24 * k, 500, 0.4); this.air(0, 0.1, 1800, 500, 0.1 * k, 1, 0.004, 0.4); }
  flap(k: number) { this.air(0, 0.7, 160, 520, 0.2 * k, 0.8, 0.3, 0.6); }
  /** What is always there: wings, more the nearer one is; under them a chord, warmer the better it likes one. */
  bedding(near: number, rush: number, warm: number) {
    const d = this.d; if (!d) return; const { ctx, out } = d;
    if (!this.bed) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), h = ctx.createGain(), low = ctx.createGain(), lf = ctx.createBiquadFilter(), trem = ctx.createOscillator(), tg = ctx.createGain(), hum = ctx.createGain(); s.buffer = this.hiss(ctx); s.loop = true; f.type = 'bandpass'; f.Q.value = 0.7; f.frequency.value = 2600; g.gain.value = low.gain.value = hum.gain.value = 0; h.gain.value = 0.7; trem.frequency.value = 13; tg.gain.value = 700; trem.connect(tg).connect(f.frequency); trem.start(); s.connect(f).connect(g); g.connect(out); g.connect(h).connect(d.hall); lf.type = 'lowpass'; lf.frequency.value = 260; s.connect(lf).connect(low).connect(out); s.start(); for (const st of [-24, -17, -12, -8, 0]) { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(st) * (1 + st * 0.00007); o.connect(hum); o.start(); this.live.add(o); } hum.connect(out); hum.connect(h); this.live.add(s); this.live.add(trem); for (const n of [f, g, h, low, lf, tg, hum]) this.nodes.add(n); this.bed = { g, f, low, lf, hum }; }
    const t = ctx.currentTime, b = this.bed; b.g.gain.setTargetAtTime(0.05 * near + 0.06 * rush, t, 0.25); b.f.frequency.setTargetAtTime(1700 + 1500 * near + 1800 * rush, t, 0.3); b.low.gain.setTargetAtTime(0.16 * near + 0.2 * rush, t, 0.3); b.hum.gain.setTargetAtTime(0.012 * near * (0.3 + warm), t, 0.8);
  }
  dispose() { this.gone = true; for (const s of this.live) { s.onended = null; try { s.stop(); } catch { /* not begun */ } s.disconnect(); } for (const n of this.nodes) n.disconnect(); this.live.clear(); this.nodes.clear(); this.bed = null; }
}
