import type { Audio } from '../../audio';

/** High, middle and low: what the player can sing, and what the herd is asked in. Half tones over the singer's own ground note. */
export type Note = 'H' | 'M' | 'L';
const STEP: Record<Note, number> = { L: 0, M: 5, H: 12 };
const up = (f: number, st: number) => f * 2 ** (st / 12);

/** Everything the herd says, and what the hunters do to the quiet. With no sound there is nothing to do. */
export class Voice {
  private live = new Set<AudioScheduledSourceNode>(); private nodes = new Set<AudioNode>(); private noise: AudioBuffer | null = null; private bed: { g: GainNode; f: BiquadFilterNode; air: GainNode; af: BiquadFilterNode } | null = null; private gone = false;
  constructor(private audio: Audio) {}
  private get d() { return this.gone ? null : this.audio.desk; }
  private keep(s: AudioScheduledSourceNode, at: number, len: number, own: AudioNode[]) { this.live.add(s); for (const n of own) this.nodes.add(n); s.onended = () => { this.live.delete(s); s.disconnect(); for (const n of own) { n.disconnect(); this.nodes.delete(n); } }; s.start(at); s.stop(at + len + 0.05); }
  /** One voice, sliding through some frequencies, with a throat round it: `open` is where the mouth is, low to high, in hertz. */
  private voice(type: OscillatorType, hz: readonly number[], at: number, len: number, vol: number, open: number, hall = 0.8, wob = 0) {
    const d = this.d; if (!d || vol < 0.0015) return; const { ctx, out } = d, t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(), h = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(hz[0]!, t); hz.forEach((q, i) => { if (i) o.frequency.exponentialRampToValueAtTime(Math.max(12, q), t + (len * i) / (hz.length - 1)); });
    f.type = 'lowpass'; f.Q.value = 2; f.frequency.setValueAtTime(open * 0.5, t); f.frequency.linearRampToValueAtTime(open, t + len * 0.4); f.frequency.linearRampToValueAtTime(open * 0.45, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.5, len * 0.28)); g.gain.setValueAtTime(vol, t + len * 0.55); g.gain.linearRampToValueAtTime(0, t + len); h.gain.value = hall; o.connect(f).connect(g); g.connect(out); g.connect(h).connect(d.hall); const own: AudioNode[] = [f, g, h];
    if (wob) { const l = ctx.createOscillator(), k = ctx.createGain(); l.frequency.value = 4.8; k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(hz[0]! * wob, t + len * 0.6); l.connect(k).connect(o.frequency); l.start(t); l.stop(t + len); own.push(l, k); }
    this.keep(o, t, len, own);
  }
  private air(at: number, len: number, a: number, b: number, vol: number, q = 1, hall = 0.4, soft = 0.1) {
    const d = this.d; if (!d || vol < 0.002) return; const { ctx, out } = d, t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), h = ctx.createGain(); s.buffer = this.hiss(ctx); s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(a, t); f.frequency.exponentialRampToValueAtTime(b, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(soft, len * 0.7)); g.gain.exponentialRampToValueAtTime(0.0005, t + len); h.gain.value = hall; s.connect(f).connect(g); g.connect(out); g.connect(h).connect(d.hall); this.keep(s, t, len, [f, g, h]);
  }
  private hiss(ctx: BaseAudioContext) { if (!this.noise) { this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const x = this.noise.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; } return this.noise; }
  /** A note as a whale of a size sings it. `base` is how deep it is: about 98 for a grown one, 49 for the matriarch, 294 for a calf. */
  note(n: Note, base: number, near = 1, len = 1.1, at = 0) {
    const f = up(base, STEP[n]), v = 0.24 * near; this.voice('triangle', [f * 0.94, f, f, f * 0.985], at, len, v, 900 + f * 3, 0.9, 0.006); this.voice('sine', [f * 1.9, f * 2, f * 2.003], at + 0.03, len, v * 0.45, 4000, 1, 0.008); this.voice('sine', [f * 3, f * 3.01], at + 0.08, len * 0.8, v * 0.14, 6000, 1, 0.01); if (base < 160) this.voice('sawtooth', [f / 2, f / 2], at, len, v * 0.4, 210, 0.3);
  }
  /** The player's ship, singing: its engines, more or less in tune. */
  mine(n: Note) { const f = up(196, STEP[n]); this.voice('square', [f * 0.97, f, f], 0, 0.85, 0.055, 1500, 0.8, 0.005); this.voice('triangle', [f, f * 1.002], 0, 1.1, 0.16, 2600, 0.9); this.voice('sine', [f * 2, f * 2], 0.02, 0.6, 0.06, 5000, 0.9); }
  wrong() { this.voice('triangle', [147, 131, 98], 0, 0.9, 0.2, 700, 0.7, 0.02); this.voice('sine', [294, 262, 196], 0.02, 0.8, 0.08, 1600, 0.9, 0.02); }
  /** All of them at once, a chord that opens out. */
  choir(near = 1) { [[49, 0], [98, 0.15], [147, 0.4], [196, 0.6], [233, 0.9], [294, 1.2], [392, 1.6], [587, 2.1]].forEach(([f, at], i) => { this.voice(i < 2 ? 'sawtooth' : 'triangle', [f! * 0.96, f!, f!, f! * 1.003], at!, 5.4 - at! * 0.6, (i < 2 ? 0.16 : 0.13 - i * 0.007) * near, i < 2 ? 260 : 700 + f! * 4, 1, 0.006); this.voice('sine', [f! * 2, f! * 2.004], at! + 0.2, 4.4 - at! * 0.5, 0.045 * near, 5000, 1, 0.008); }); this.air(0, 4.5, 300, 1400, 0.05 * near, 1.5, 1, 1.6); }
  /** Something said to nobody in particular. */
  moan(base: number, near: number, seed: number) { const k = [[1, 1.5, 1.2], [1.33, 1, 0.75], [1, 1.12, 1.68], [1.5, 1.4, 0.9]][seed & 3]!, len = 2.2 + (seed % 5) * 0.3; this.voice('triangle', k.map((q) => q * base), 0, len, 0.13 * near, 700 + base * 2, 1, 0.012); this.voice('sine', k.map((q) => q * base * 2.003), 0.05, len, 0.06 * near, 2600, 1, 0.014); }
  /** The one that was thought to be gone. It is felt before it is heard. */
  deep(near = 1) { this.voice('sawtooth', [27, 41, 55, 49], 0, 5.5, 0.34 * near, 170, 0.6, 0.01); this.voice('triangle', [55, 82, 110, 98], 0.3, 5.2, 0.32 * near, 600, 1, 0.012); this.voice('sine', [110, 165, 220, 196], 0.6, 4.8, 0.15 * near, 1700, 1, 0.014); this.voice('sine', [165, 247, 330, 294], 0.9, 4.3, 0.08 * near, 2600, 1, 0.014); this.air(0, 5, 50, 170, 0.4 * near, 0.9, 0.5, 2); }
  chirp(near: number, seed = 0) { const f = 620 + (seed % 7) * 70; this.voice('sine', [f, f * 1.7, f * 1.4], 0, 0.24, 0.1 * near, 6000, 0.7); this.voice('triangle', [f * 1.4, f * 2.3, f * 1.9], 0.2, 0.3, 0.075 * near, 6000, 0.7); if (seed % 3 === 0) this.voice('sine', [f * 1.9, f * 1.1, f * 2], 0.48, 0.42, 0.07 * near, 6000, 0.8); }
  /** Small, and on its own. */
  cry(near: number) { this.voice('triangle', [440, 523, 392, 330], 0, 1.5, 0.15 * near, 2200, 1, 0.02); this.voice('sine', [880, 1046, 784, 660], 0.04, 1.4, 0.06 * near, 4000, 1, 0.02); }
  breath(near: number) { this.air(0, 2.2, 1900, 320, 0.3 * near, 0.8, 0.9, 0.12); this.voice('sine', [70, 38], 0, 1.1, 0.35 * near, 300, 0.5); }
  /** Coming up through the light. */
  burst(near = 1) { this.air(0, 0.9, 120, 2600, 0.4 * near, 0.7, 0.8, 0.5); this.air(0.7, 3, 3400, 240, 0.42 * near, 0.7, 1, 0.06); this.voice('sine', [95, 30], 0.62, 1.7, 0.7 * near, 260, 0.5); }
  harpoon(near: number) { this.air(0, 0.3, 2400, 300, 0.35 * near, 1, 0.5, 0.01); this.voice('square', [170, 46], 0, 0.35, 0.22 * near, 900, 0.5); for (let i = 0; i < 9; i++) this.voice('square', [900 - i * 40, 700 - i * 30], 0.12 + i * 0.05, 0.03, 0.04 * near, 3000, 0.3); }
  /** A cable under load, and one that has just stopped being. */
  creak(near: number) { this.voice('sawtooth', [66, 58, 71, 62], 0, 1.3, 0.11 * near, 520, 0.4, 0.05); }
  twang(near = 1) { this.voice('sawtooth', [520, 130, 96], 0, 0.9, 0.2 * near, 2600, 0.8, 0.05); this.voice('triangle', [1300, 300], 0, 0.35, 0.16 * near, 5000, 0.7); this.air(0, 0.5, 5200, 700, 0.25 * near, 1.2, 0.6, 0.01); }
  net(near: number) { this.air(0, 0.7, 500, 2600, 0.28 * near, 1.4, 0.5, 0.2); this.voice('sawtooth', [90, 180, 140], 0, 0.7, 0.14 * near, 900, 0.5, 0.04); }
  bloom(i: number) { const f = up(392, [0, 3, 5, 7, 10, 12, 15, 17][i % 8]!); this.voice('sine', [f, f], 0, 1.2, 0.12, 5000, 1); this.voice('triangle', [f * 2, f * 2], 0.03, 0.5, 0.05, 6000, 1); this.air(0, 0.5, 700, 2600, 0.12, 1, 0.5, 0.1); }
  shimmer(k = 1) { for (let i = 0; i < 12; i++) { const f = up(587, [0, 3, 5, 7, 10, 12, 15, 19][(i * 5) % 8]!); this.voice('sine', [f, f * 1.002], i * 0.16, 1.7, 0.05 * k, 7000, 1); } }
  /** What is always there near them: a low chord, louder the nearer they are; and water, or what passes for it, going by. */
  sea(near: number, slip: number) {
    const d = this.d; if (!d) return; const { ctx, out } = d;
    if (!this.bed) { const g = ctx.createGain(), f = ctx.createBiquadFilter(), h = ctx.createGain(), air = ctx.createGain(), af = ctx.createBiquadFilter(), s = ctx.createBufferSource(); f.type = 'lowpass'; f.frequency.value = 300; g.gain.value = air.gain.value = 0; h.gain.value = 0.8; for (const q of [49, 73.6, 98.3, 147.2]) { const o = ctx.createOscillator(); o.type = q < 60 ? 'sawtooth' : 'triangle'; o.frequency.value = q; o.connect(f); o.start(); this.live.add(o); } f.connect(g); g.connect(out); g.connect(h).connect(d.hall); s.buffer = this.hiss(ctx); s.loop = true; af.type = 'bandpass'; af.Q.value = 0.9; s.connect(af).connect(air).connect(out); s.start(); this.live.add(s); for (const n of [g, f, h, air, af]) this.nodes.add(n); this.bed = { g, f, air, af }; }
    const t = ctx.currentTime, b = this.bed; b.g.gain.setTargetAtTime(0.045 * near, t, 0.8); b.f.frequency.setTargetAtTime(240 + 460 * near + 500 * slip, t, 0.8); b.air.gain.setTargetAtTime(0.16 * slip, t, 0.3); b.af.frequency.setTargetAtTime(260 + 900 * slip, t, 0.4);
  }
  dispose() { this.gone = true; for (const s of this.live) { s.onended = null; try { s.stop(); } catch { /* not begun */ } s.disconnect(); } for (const n of this.nodes) n.disconnect(); this.live.clear(); this.nodes.clear(); this.bed = null; }
}
