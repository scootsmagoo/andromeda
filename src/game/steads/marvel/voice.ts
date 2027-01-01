import type { Audio } from '../../audio';

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
/** What very large things sound like: wind across them, water, a note with a hall round it, and somebody whispering. Nothing here minds there being no sound. */
export class Voice {
  private live = new Set<AudioScheduledSourceNode>(); private nodes = new Set<AudioNode>(); private noise: AudioBuffer | null = null; private beds: Record<string, { g: GainNode; f: BiquadFilterNode }> = {}; private gone = false;
  constructor(private audio: Audio) {}
  private get d() { return this.gone ? null : this.audio.desk; }
  private hush(ctx: BaseAudioContext) { if (!this.noise) { this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const q = this.noise.getChannelData(0); let l = 0; for (let i = 0; i < q.length; i++) { l = l * 0.86 + (Math.random() * 2 - 1) * 0.25; q[i] = l * 1.8; } } return this.noise; }
  private track(o: AudioScheduledSourceNode, at: number, len: number, own: AudioNode[]) { this.live.add(o); for (const n of own) this.nodes.add(n); o.onended = () => { this.live.delete(o); o.disconnect(); for (const n of own) { n.disconnect(); this.nodes.delete(n); } }; o.start(at); o.stop(at + len + 0.05); }
  /** One note: when, how long in coming, how long in all, how loud, how much hall. */
  note(type: OscillatorType, midi: number, t: number, a: number, len: number, vol: number, o: { cut?: number; hall?: number; to?: number } = {}) {
    const d = this.d; if (!d || vol < 0.002) return; const { ctx, out } = d, at = ctx.currentTime + 0.01 + t, s = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(), h = ctx.createGain(); s.type = type; s.frequency.setValueAtTime(hz(midi), at); if (o.to !== undefined) s.frequency.exponentialRampToValueAtTime(hz(o.to), at + len); f.type = 'lowpass'; f.frequency.value = o.cut ?? 5000; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + a); g.gain.exponentialRampToValueAtTime(0.0006, at + len); h.gain.value = o.hall ?? 0.6; s.connect(f).connect(g); g.connect(out); g.connect(h).connect(d.hall); this.track(s, at, len, [f, g, h]);
  }
  puff(cut: number, q: number, t: number, a: number, len: number, vol: number, to = cut) { const d = this.d; if (!d || vol < 0.002) return; const { ctx, out } = d, at = ctx.currentTime + 0.01 + t, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = this.hush(ctx); s.loop = true; f.type = 'bandpass'; f.frequency.setValueAtTime(cut, at); f.frequency.linearRampToValueAtTime(to, at + len); f.Q.value = q; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + a); g.gain.linearRampToValueAtTime(0, at + len); s.connect(f).connect(g); g.connect(out); g.connect(d.hall); this.track(s, at, len, [f, g]); }
  /** A noise that goes on: how loud, and how high. */
  bed(name: string, k: number, cut: number) { const d = this.d; if (!d) return; let b = this.beds[name]; if (!b) { if (k < 0.005) return; const { ctx, out } = d, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = this.hush(ctx); s.loop = true; f.type = 'lowpass'; f.Q.value = 0.7; g.gain.value = 0; s.connect(f).connect(g).connect(out); s.start(ctx.currentTime, Math.random()); this.live.add(s); this.nodes.add(f); this.nodes.add(g); b = this.beds[name] = { g, f }; } b.g.gain.setTargetAtTime(k, d.ctx.currentTime, 0.4); b.f.frequency.setTargetAtTime(cut, d.ctx.currentTime, 0.4); }
  /** Stone, glass or a bell, struck. */
  ring(midi: number, near: number, long = 3) { this.note('sine', midi, 0, 0.004, long, 0.16 * near); this.note('sine', midi + 12.05, 0, 0.003, long * 0.6, 0.07 * near); this.note('triangle', midi + 19.1, 0, 0.002, long * 0.35, 0.035 * near); this.puff(2600, 2, 0, 0.002, 0.04, 0.1 * near); }
  /** A pipe with breath in it. */
  pipe(midi: number, near: number, long = 1.6) { this.note('sawtooth', midi, 0, 0.09, long, 0.07 * near, { cut: 500 + midi * 9, hall: 0.9 }); this.note('sine', midi, 0, 0.06, long * 1.1, 0.13 * near, { hall: 0.9 }); this.note('sine', midi - 12, 0, 0.12, long, 0.1 * near, { hall: 0.8 }); this.puff(hz(midi) * 3, 4, 0, 0.03, 0.3, 0.14 * near); }
  /** So many syllables with no voice in them. */
  whisper(n: number, near: number, seed = 1) { let t = 0; for (let i = 0; i < n; i++) { const r = Math.abs(Math.sin(seed * 12.9 + i * 78.2)), l = 0.07 + r * 0.13; this.puff(900 + r * 2200, 3 + r * 4, t, 0.025, l, 0.34 * near, 700 + ((r * 7919) % 1) * 2600); t += l * 0.85 + (i % 4 === 3 ? 0.12 : 0.02); } }
  dispose() { this.gone = true; for (const s of this.live) { s.onended = null; try { s.stop(); } catch { /* Not started. */ } s.disconnect(); } for (const n of this.nodes) n.disconnect(); this.live.clear(); this.nodes.clear(); this.beds = {}; }
}
