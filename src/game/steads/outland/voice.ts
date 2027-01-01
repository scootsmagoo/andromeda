import type { Audio } from '../../audio';

/** Scales people here sing in, in semitones. Whose it is depends on the world. */
const SCALE = [[0, 2, 3, 7, 8], [0, 1, 4, 5, 7], [0, 3, 5, 7, 10], [0, 2, 4, 7, 9], [0, 2, 3, 6, 7]] as const;
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
/** The noises a settlement makes that nothing else has a noise for: wind over it, a horn, and a tune of an evening. Does not mind there being no sound at all. */
export class Voice {
  private live = new Set<AudioScheduledSourceNode>(); private nodes = new Set<AudioNode>(); private wind: { g: GainNode; f: BiquadFilterNode } | null = null; private gone = false; private bar = 0;
  constructor(private audio: Audio, private seed: number, private music: string) {}
  private get d() { return this.gone ? null : this.audio.desk; }
  private track(o: AudioScheduledSourceNode, at: number, len: number, own: AudioNode[]) { this.live.add(o); for (const n of own) this.nodes.add(n); o.onended = () => { this.live.delete(o); o.disconnect(); for (const n of own) { n.disconnect(); this.nodes.delete(n); } }; o.start(at); o.stop(at + len + 0.05); }
  private note(type: OscillatorType, f: number, at: number, len: number, vol: number, cut: number, up: number, bend = 1, hall = 0.4) {
    const d = this.d; if (!d || vol < 0.001) return; const c = d.ctx, o = c.createOscillator(), g = c.createGain(), q = c.createBiquadFilter(), h = c.createGain(); o.type = type; o.frequency.setValueAtTime(f * bend, at); if (bend !== 1) o.frequency.exponentialRampToValueAtTime(f, at + 0.08); q.type = 'lowpass'; q.frequency.value = cut;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + up); g.gain.exponentialRampToValueAtTime(Math.max(1e-4, vol * 0.02), at + len); h.gain.value = hall; o.connect(q).connect(g); g.connect(d.out); g.connect(h).connect(d.hall); this.track(o, at, len, [q, g, h]);
  }
  /** One phrase on the instrument everybody has here. The same tune for the same place, and it goes somewhere. Returns how long it takes. */
  tune(near: number, lively = false): number {
    const d = this.d; if (!d || near < 0.02) return 6; const t0 = d.ctx.currentTime + 0.05, s = SCALE[this.seed % SCALE.length]!, root = 50 + (this.seed >> 4) % 9, beat = lively ? 0.21 : 0.34, b = this.bar++ % 4, rnd = (i: number) => { const x = Math.sin((this.seed % 971) * 12.9898 + i * 78.233) * 43758.5453; return x - Math.floor(x); };
    let at = t0; for (let i = 0; i < 12; i++) {
      const q = Math.floor(rnd(i + (b === 3 ? 40 : 0)) * 7) + (b === 2 ? 2 : 0), len = rnd(i + 90) < 0.3 ? 2 : 1, m = root + 12 + s[q % 5]! + 12 * Math.floor(q / 5), last = i === 11; if (rnd(i + 200) > 0.13 || last) this.play(hz(last ? root + 12 : m), at, beat * len * (last ? 3 : 1), near); if (i % 4 === 0) this.note('sine', hz(root - 12), at, 0.5, 0.11 * near, 300, 0.005, 1.4, 0.2); if (i % 4 === 2) this.note('triangle', hz(root - 5), at, 0.22, 0.05 * near, 500, 0.004, 1.3, 0.2); at += beat * len; }
    return at - t0 + beat * 3;
  }
  private play(f: number, at: number, len: number, near: number) {
    const m = this.music; if (/flute|whistle/.test(m)) { this.note('sine', f * 2, at, len * 1.3, 0.07 * near, 4000, 0.05, 0.97); this.note('triangle', f * 2, at, len * 1.2, 0.025 * near, 2600, 0.06, 0.97); } else if (/drum/.test(m)) { this.note('sine', f * 0.5, at, 0.45, 0.16 * near, 700, 0.004, 1.5); this.note('triangle', f, at, 0.2, 0.05 * near, 900, 0.003, 1.2); } else if (/harp|piano/.test(m)) { this.note('sine', f, at, 1.5, 0.08 * near, 5000, 0.004, 1, 0.8); this.note('sine', f * 3, at, 0.5, 0.02 * near, 6000, 0.003, 1, 0.8); } else if (/horn/.test(m)) { this.note('sawtooth', f * 0.5, at, len * 1.4, 0.05 * near, 700, 0.09, 0.98, 0.7); } else if (/box/.test(m)) { this.note('sawtooth', f, at, len * 1.1, 0.03 * near, 1800, 0.04); this.note('sawtooth', f * 1.006, at, len * 1.1, 0.03 * near, 1800, 0.04); } else { this.note('sawtooth', f, at, len * 1.6, 0.045 * near, 1500, 0.006, 1.02); this.note('triangle', f, at, len * 2, 0.05 * near, 2400, 0.005); }
  }
  /** Somebody blowing down something very long, twice. Everybody here knows what it means. */
  horn(near: number) { const t = (this.d?.ctx.currentTime ?? 0) + 0.02, f = 73 + (this.seed % 5) * 7; for (const [a, l] of [[0, 1.5], [1.8, 2.8]] as const) { this.note('sawtooth', f, t + a, l, 0.2 * near, 520, 0.22, 0.9, 1); this.note('triangle', f * 1.5, t + a + 0.05, l, 0.1 * near, 900, 0.3, 0.92, 1); } }
  /** One clear bell, for when it is over. */
  bell(near: number) { const t = (this.d?.ctx.currentTime ?? 0) + 0.02; for (const [r, v] of [[1, 0.12], [2.41, 0.05], [3.9, 0.025]] as const) this.note('sine', 392 * r, t, 3.4 / r, v * near, 8000, 0.004, 1, 0.9); }
  /** Air going by, 0 to 1. */
  air(k: number, pitch: number) {
    const d = this.d; if (!d) return; const { ctx, out } = d;
    if (!this.wind) { if (k < 0.01) return; const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), q = buf.getChannelData(0); let l = 0; for (let i = 0; i < q.length; i++) { l = l * 0.95 + (Math.random() * 2 - 1) * 0.11; q[i] = l * 2.2; } const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.3; g.gain.value = 0; s.connect(f).connect(g).connect(out); s.start(); this.live.add(s); this.nodes.add(f); this.nodes.add(g); this.wind = { g, f }; }
    const t = ctx.currentTime; this.wind.g.gain.setTargetAtTime(k * 0.45, t, 0.4); this.wind.f.frequency.setTargetAtTime(200 + 900 * pitch, t, 0.5);
  }
  /** A tower with the wind across the top of it: one of four notes that agree. */
  pipe(i: number, near: number) { const t = (this.d?.ctx.currentTime ?? 0) + 0.02, f = 196 * [1, 1.25, 1.5, 2][i % 4]!; this.note('sine', f, t, 7, 0.07 * near, 2000, 1.6, 0.99, 0.9); this.note('triangle', f * 2, t, 6, 0.012 * near, 1800, 2, 0.99, 0.9); }
  /** Steam let go: how hard, and for how long. */
  steam(k: number, secs: number) { const d = this.d; if (!d) return; const { ctx, out } = d, n = Math.floor(ctx.sampleRate * secs), buf = ctx.createBuffer(1, n, ctx.sampleRate), q = buf.getChannelData(0); for (let i = 0; i < n; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 1.6 * Math.min(1, i / 2400); const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf; f.type = 'highpass'; f.frequency.value = 1500; g.gain.value = 0.14 * k; s.connect(f).connect(g).connect(out); this.track(s, ctx.currentTime, secs, [f, g]); }
  dispose() { this.gone = true; for (const s of this.live) { s.onended = null; try { s.stop(); } catch { /* it had not begun */ } s.disconnect(); } for (const n of this.nodes) n.disconnect(); this.live.clear(); this.nodes.clear(); this.wind = null; }
}
