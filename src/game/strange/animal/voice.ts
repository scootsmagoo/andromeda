import type { StrangeCtx } from '../kit';

/** Five notes. The last is the long one, and it has not been able to hold it for a hundred and forty years. */
export const SONG = [{ at: 0, st: 0, to: 0, l: 2.6 }, { at: 2.4, st: 7, to: 5, l: 2.2 }, { at: 4.5, st: 3, to: 3, l: 1.9 }, { at: 6.3, st: -2, to: 0, l: 2.8 }, { at: 9, st: 5, to: 12, l: 7 }] as const;
const hz = (base: number, st: number) => base * 2 ** (st / 12);

/** Everything it says, and the noises of being inside it. Nothing here minds there being no sound at all. */
export class Voice {
  private live = new Set<AudioScheduledSourceNode>(); private nodes = new Set<AudioNode>(); private wind: { g: GainNode; f: BiquadFilterNode } | null = null; private hum: { g: GainNode; o: OscillatorNode } | null = null; private noise: AudioBuffer | null = null; private gone = false;
  constructor(private c: StrangeCtx) {}
  private get d() { return this.gone ? null : this.c.audio.desk; }
  private voice(type: OscillatorType, f0: number, f1: number, at: number, len: number, vol: number, cut: number, hall = 0.6, wob = 0) {
    const d = this.d; if (!d || vol < 0.002) return; const { ctx, out } = d, o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(), h = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(Math.max(8, f1), at + len * 0.8); f.type = 'lowpass'; f.frequency.value = cut; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + Math.min(0.7, len * 0.3)); g.gain.setValueAtTime(vol, at + len * 0.6); g.gain.linearRampToValueAtTime(0, at + len); h.gain.value = hall;
    o.connect(f).connect(g); g.connect(out); g.connect(h).connect(d.hall); const own: AudioNode[] = [f, g, h];
    if (wob) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 4.6; lg.gain.value = f0 * wob; l.connect(lg).connect(o.frequency); l.start(at); l.stop(at + len); own.push(lg, l); }
    this.track(o, at, len, own);
  }
  private track(o: AudioScheduledSourceNode, at: number, len: number, own: AudioNode[]) { this.live.add(o); for (const n of own) this.nodes.add(n); o.onended = () => { this.live.delete(o); o.disconnect(); for (const n of own) { n.disconnect(); this.nodes.delete(n); } }; o.start(at); o.stop(at + len + 0.05); }
  /** Sings. `whole` with the long note in it. Returns how long it takes. `small` is somebody a good deal younger. */
  sing(near: number, whole: boolean, small = false): number {
    const d = this.d, t = (d?.ctx.currentTime ?? 0) + 0.05, base = small ? 233 : 58.27, v = (small ? 0.09 : 0.3) * near;
    for (const n of SONG) { const last = n === SONG[4]; if (last && !whole) { this.voice('sawtooth', hz(base, 5), hz(base, 3.4), t + n.at, 0.8, v * 0.4, 380, 0.8, 0.03); break; } const a = hz(base, n.st), b = hz(base, n.to); this.voice('triangle', a, b, t + n.at, n.l, v, 900, 0.8, 0.006); this.voice('sine', a * 2.003, b * 2.003, t + n.at + 0.04, n.l, v * 0.5, 2400, 1, 0.008); this.voice('sine', a * 3.01, b * 3.01, t + n.at + 0.1, n.l * 0.9, v * 0.18, 3000, 1, 0.01); if (!small) this.voice('sawtooth', a / 2, b / 2, t + n.at, n.l, v * 0.45, 170, 0.3); if (last && !small) { this.voice('sine', hz(base, 12) * 2, hz(base, 19) * 2, t + n.at + 1.6, 5, v * 0.3, 3000, 1, 0.01); this.voice('sine', hz(base, 12) * 3, hz(base, 28), t + n.at + 2.6, 4.4, v * 0.16, 4000, 1, 0.01); } }
    return whole ? 16 : 10;
  }
  /** One low call. */
  call(near: number) { const t = (this.d?.ctx.currentTime ?? 0) + 0.02; this.voice('triangle', 82, 49, t, 3.4, 0.3 * near, 700, 0.9, 0.01); this.voice('sine', 165, 98, t, 3.2, 0.12 * near, 1800, 1, 0.012); this.voice('sawtooth', 41, 25, t, 3.6, 0.2 * near, 150, 0.2); }
  /** Two thumps. */
  beat(near: number, hard: number) { const t = (this.d?.ctx.currentTime ?? 0) + 0.005; this.voice('sine', 74, 30, t, 0.34, 0.75 * near * hard, 260, 0.35); this.voice('triangle', 120, 42, t, 0.16, 0.3 * near * hard, 420, 0.3); this.voice('sine', 62, 34, t + 0.27, 0.3, 0.5 * near * hard, 220, 0.35); }
  /** A pluck, for something small being let go or answered. */
  note(st: number, near = 1) { const t = (this.d?.ctx.currentTime ?? 0) + 0.005; this.voice('sine', hz(233, st), hz(233, st), t, 1.4, 0.13 * near, 3000, 0.9); this.voice('triangle', hz(466, st), hz(466, st), t, 0.6, 0.05 * near, 3000, 0.9); }
  /** Wet, and not pleased about it. */
  squelch(near = 1) { const t = (this.d?.ctx.currentTime ?? 0) + 0.005; this.voice('sawtooth', 210, 60, t, 0.22, 0.12 * near, 500, 0.1); this.voice('sine', 480, 120, t + 0.05, 0.14, 0.12 * near, 900, 0.1); }
  /** Air going by, 0 to 1, and how high it whistles; and the anchor's hum, 0 to 1. */
  air(k: number, pitch: number, hum: number) {
    const d = this.d; if (!d) return; const { ctx, out } = d;
    if (!this.wind) { if (!this.noise) { this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const q = this.noise.getChannelData(0); let l = 0; for (let i = 0; i < q.length; i++) { l = l * 0.94 + (Math.random() * 2 - 1) * 0.12; q[i] = l * 2.4; } } const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 0.8; g.gain.value = 0; s.connect(f).connect(g).connect(out); s.start(); this.live.add(s); this.nodes.add(f); this.nodes.add(g); this.wind = { g, f }; }
    if (!this.hum) { const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = 77.8; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0; o.connect(f).connect(g).connect(out); o.start(); this.live.add(o); this.nodes.add(f); this.nodes.add(g); this.hum = { g, o }; }
    const t = ctx.currentTime; this.wind.g.gain.setTargetAtTime(k * 0.5, t, 0.25); this.wind.f.frequency.setTargetAtTime(240 + 700 * pitch, t, 0.3); this.hum.g.gain.setTargetAtTime(hum * 0.05, t, 0.3);
  }
  dispose() { this.gone = true; for (const s of this.live) { s.onended = null; try { s.stop(); } catch { /* it had not begun */ } s.disconnect(); } for (const n of this.nodes) n.disconnect(); this.live.clear(); this.nodes.clear(); this.wind = this.hum = null; }
}
