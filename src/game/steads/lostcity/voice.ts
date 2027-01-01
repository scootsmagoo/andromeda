import type { Audio } from '../../audio';

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
/** What a dead city sounds like: bells of any size, glass, stone moving, water and wind. Nothing here minds there being no sound at all. */
export class Voice {
  private live = new Set<AudioScheduledSourceNode>(); private nodes = new Set<AudioNode>(); private noise: AudioBuffer | null = null; private beds = new Map<string, { g: GainNode; f: BiquadFilterNode }>(); private gone = false;
  constructor(private a: Audio) {}
  private get d() { return this.gone ? null : this.a.desk; }
  private own(o: AudioScheduledSourceNode, at: number, len: number, list: AudioNode[]) { this.live.add(o); for (const n of list) this.nodes.add(n); o.onended = () => { this.live.delete(o); o.disconnect(); for (const n of list) { n.disconnect(); this.nodes.delete(n); } }; o.start(at); o.stop(at + len + 0.05); }
  private tone(type: OscillatorType, f0: number, f1: number, at: number, len: number, vol: number, soft: number, hall: number) {
    const d = this.d; if (!d || vol < 0.0015) return; const { ctx, out } = d, o = ctx.createOscillator(), g = ctx.createGain(), h = ctx.createGain(), t = ctx.currentTime + at + 0.005; o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + soft); g.gain.exponentialRampToValueAtTime(0.0006, t + len); h.gain.value = hall; o.connect(g); g.connect(out); g.connect(h).connect(d.hall); this.own(o, t, len, [g, h]);
  }
  private hiss(at: number, len: number, f0: number, f1: number, vol: number, soft: number, hall = 0.4) {
    const d = this.d, n = this.grain(); if (!d || !n || vol < 0.0015) return; const { ctx, out } = d, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), h = ctx.createGain(), t = ctx.currentTime + at + 0.005; s.buffer = n; s.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + soft); g.gain.linearRampToValueAtTime(0, t + len); h.gain.value = hall; s.connect(f).connect(g); g.connect(out); g.connect(h).connect(d.hall); this.own(s, t, len, [f, g, h]);
  }
  private grain() { const d = this.d; if (!d) return null; if (!this.noise) { const c = d.ctx, b = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), q = b.getChannelData(0); for (let i = 0; i < q.length; i++) q[i] = Math.random() * 2 - 1; } return this.noise; }
  /** A bell. Small ones are thin and quick, large ones are felt first. */
  bell(midi: number, near: number, big = 0.5, at = 0) { const f = hz(midi), len = 1.6 + 5.5 * big, v = 0.16 * near; for (const [k, a, l] of [[0.5, 0.5 * big, 1], [1, 0.7, 0.9], [1.19, 0.4, 0.6], [1.5, 0.22, 0.45], [2, 0.5, 0.5], [2.74, 0.25, 0.3], [4.07, 0.12, 0.16]] as const) this.tone('sine', f * k, f * k * 0.9985, at, len * l, v * a, 0.004, 0.7); this.hiss(at, 0.07, 3800, 900, 0.05 * near, 0.002); }
  /** A wet finger on the rim. */
  glass(midi: number, near: number, len = 3.5, at = 0) { const f = hz(midi); this.tone('sine', f, f * 1.001, at, len, 0.1 * near, len * 0.3, 1); this.tone('sine', f * 2.006, f * 2.006, at + 0.03, len * 0.8, 0.035 * near, len * 0.35, 1); this.tone('triangle', f * 3.01, f * 3.01, at, len * 0.4, 0.014 * near, len * 0.15, 1); }
  /** Stone that has not moved for a very long time, moving. */
  stone(secs: number, near: number, deep = 1) { this.hiss(0, secs, 420 / deep, 90, 0.5 * near, secs * 0.2, 0.5); this.tone('sawtooth', 44 / deep, 31 / deep, 0, secs, 0.14 * near, secs * 0.25, 0.3); for (let i = 0; i < secs * 5; i++) this.hiss(Math.random() * secs, 0.08, 900, 200, 0.14 * near * Math.random(), 0.004, 0.3); }
  thud(near: number, big = 1) { this.tone('sine', 86 / big, 27, 0, 0.5 * big, 0.6 * near, 0.006, 0.4); this.hiss(0, 0.28 * big, 700, 110, 0.4 * near, 0.005, 0.5); }
  /** A long low chord, for something the size of a hill. */
  swell(root: number, near: number, secs: number, notes: readonly number[] = [0, 7, 12, 16, 19, 24]) { notes.forEach((n, i) => { const f = hz(root + n); this.tone(i < 2 ? 'sawtooth' : 'triangle', f, f, i * 0.35, secs, (i < 2 ? 0.045 : 0.07) * near, secs * 0.35, 0.9); this.tone('sine', f * 1.004, f * 1.004, i * 0.35, secs, 0.06 * near, secs * 0.4, 0.9); }); }
  /** Something that goes on for as long as it is asked to: water or wind, 0 to 1. */
  bed(name: 'water' | 'wind', k: number, bright: number) {
    const d = this.d; let b = this.beds.get(name); if (!b) { const n = k > 0.01 && d ? this.grain() : null; if (!d || !n) return; const { ctx, out } = d, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = n; s.loop = true; s.playbackRate.value = name === 'wind' ? 0.5 : 1; f.type = name === 'wind' ? 'bandpass' : 'lowpass'; f.Q.value = name === 'wind' ? 3.5 : 0.4; g.gain.value = 0; s.connect(f).connect(g).connect(out); s.start(); this.live.add(s); this.nodes.add(f); this.nodes.add(g); this.beds.set(name, (b = { g, f })); }
    if (!d) return; const t = d.ctx.currentTime; b.g.gain.setTargetAtTime(k, t, 0.3); b.f.frequency.setTargetAtTime(bright, t, 0.4);
  }
  dispose() { this.gone = true; for (const s of this.live) { try { s.onended = null; s.stop(); } catch { /* It had not begun. */ } s.disconnect(); } for (const n of this.nodes) n.disconnect(); this.live.clear(); this.nodes.clear(); }
}
