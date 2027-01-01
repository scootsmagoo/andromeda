import type { Audio } from '../../audio';

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
/** What a port sounds like: water under boards, gulls, a bell, a horn in the murk, people selling fish. Nothing here minds there being no sound. */
export class Voice {
  private live = new Set<AudioScheduledSourceNode>(); private nodes = new Set<AudioNode>(); private noise: AudioBuffer | null = null; private beds: Record<string, { g: GainNode; f: BiquadFilterNode }> = {}; private gone = false;
  constructor(private audio: Audio) {}
  private get d() { return this.gone ? null : this.audio.desk; }
  private hush(ctx: BaseAudioContext) { if (!this.noise) { this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); const q = this.noise.getChannelData(0); let l = 0; for (let i = 0; i < q.length; i++) { l = l * 0.9 + (Math.random() * 2 - 1) * 0.2; q[i] = l * 2; } } return this.noise; }
  private track(o: AudioScheduledSourceNode, at: number, len: number, own: AudioNode[]) { this.live.add(o); for (const n of own) this.nodes.add(n); o.onended = () => { this.live.delete(o); o.disconnect(); for (const n of own) { n.disconnect(); this.nodes.delete(n); } }; o.start(at); o.stop(at + len + 0.05); }
  private tone(type: OscillatorType, f0: number, f1: number, t: number, a: number, len: number, vol: number, cut = 6000, hall = 0.3, wob = 0) {
    const d = this.d; if (!d || vol < 0.002) return; const { ctx, out } = d, at = ctx.currentTime + 0.01 + t, o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(), h = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), at + len); f.type = 'lowpass'; f.frequency.value = cut; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + a); g.gain.exponentialRampToValueAtTime(0.0006, at + len); h.gain.value = hall; o.connect(f).connect(g); g.connect(out); g.connect(h).connect(d.hall); const own: AudioNode[] = [f, g, h];
    if (wob) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.5; lg.gain.value = f0 * wob; l.connect(lg).connect(o.frequency); own.push(lg); this.track(l, at, len, []); } this.track(o, at, len, own);
  }
  private puff(cut: number, q: number, t: number, a: number, len: number, vol: number) { const d = this.d; if (!d || vol < 0.002) return; const { ctx, out } = d, at = ctx.currentTime + 0.01 + t, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = this.hush(ctx); s.loop = true; f.type = 'bandpass'; f.frequency.value = cut; f.Q.value = q; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + a); g.gain.linearRampToValueAtTime(0, at + len); s.connect(f).connect(g).connect(out); this.track(s, at, len, [f, g]); }
  /** A noise that goes on: how loud, and how high. */
  bed(name: 'sea' | 'crowd' | 'fire', k: number, cut: number, q = 0.6) { const d = this.d; if (!d) return; let b = this.beds[name]; if (!b) { if (k < 0.005) return; const { ctx, out } = d, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = this.hush(ctx); s.loop = true; s.playbackRate.value = name === 'crowd' ? 0.6 : 1; f.type = name === 'crowd' ? 'bandpass' : 'lowpass'; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(g).connect(out); s.start(ctx.currentTime, Math.random() * 2); this.live.add(s); this.nodes.add(f); this.nodes.add(g); b = this.beds[name] = { g, f }; } b.g.gain.setTargetAtTime(k, d.ctx.currentTime, 0.4); b.f.frequency.setTargetAtTime(cut, d.ctx.currentTime, 0.4); }
  gull(near: number, seed: number) { const f = 1050 + (seed % 7) * 90, n = 1 + (seed % 4); for (let i = 0; i < n; i++) { this.tone('sawtooth', f * 1.25, f * 0.72, i * 0.26, 0.03, 0.24, 0.028 * near, 2600, 0.5, 0.02); this.tone('triangle', f * 1.25, f * 0.72, i * 0.26, 0.03, 0.24, 0.04 * near, 4000, 0.5); } }
  bell(near: number, n = 1, f = 392) { for (let i = 0; i < n; i++) { const t = i * 1.05; this.tone('sine', f, f * 0.998, t, 0.004, 3, 0.16 * near, 8000, 0.9); this.tone('sine', f * 2.01, f * 2, t, 0.003, 1.9, 0.07 * near, 8000, 0.8); this.tone('sine', f * 2.97, f * 2.96, t, 0.002, 1.1, 0.05 * near, 9000, 0.7); this.puff(3000, 2, t, 0.002, 0.03, 0.1 * near); } }
  horn(near: number) { this.tone('sawtooth', 78, 76, 0, 0.35, 3.6, 0.2 * near, 260, 0.9); this.tone('sawtooth', 117.5, 114, 0.02, 0.4, 3.4, 0.1 * near, 420, 0.9); this.tone('sine', 39, 38, 0, 0.4, 3.6, 0.22 * near, 200, 0.5); }
  hammer(near: number) { for (const t of [0, 0.42]) { this.tone('triangle', 620, 300, t, 0.002, 0.09, 0.07 * near, 3000, 0.4); this.puff(1500, 1.5, t, 0.001, 0.05, 0.14 * near); } }
  creak(near: number) { const f = 90 + Math.random() * 70; this.tone('sawtooth', f, f * 1.5, 0, 0.1, 0.5, 0.03 * near, 700, 0.3, 0.05); }
  chain(near: number) { for (let i = 0; i < 7; i++) this.puff(2600 + (i % 3) * 500, 7, i * 0.07, 0.002, 0.04, 0.09 * near); }
  slap(near = 1) { this.puff(700, 0.8, 0, 0.004, 0.09, 0.3 * near); this.tone('sine', 190, 80, 0, 0.003, 0.1, 0.14 * near, 900, 0.1); }
  /** A shout from a stall: no words, only the tune of them. */
  cry(near: number, seed: number) { const f = 150 + (seed % 9) * 17, up = seed % 2 ? 1.5 : 1.33; for (const [i, k] of [1, up, 1.12].entries()) { this.tone('sawtooth', f * k, f * k * 0.94, i * 0.2, 0.03, i === 1 ? 0.5 : 0.2, 0.035 * near, 900 + (seed % 5) * 150, 0.35, 0.012); } }
  /** One bar of something everybody here knows, on whatever instrument they have. Returns how long it is. */
  tune(near: number, bar: number, seed: number, what: string): number {
    const scale = [0, 2, 3, 5, 7, 9, 10, 12], root = 50 + (seed % 7), beat = 0.24 + (seed % 3) * 0.03, r = (i: number) => (Math.imul(seed ^ (bar % 8 > 3 ? 77 : 3) ^ ((bar % 2) * 31 + i * 101), 2654435761) >>> 0) / 4294967296, soft = what.includes('flute') || what.includes('whistle') || what.includes('horn') || what.includes('box');
    for (let i = 0; i < 8; i++) { if (r(i) < 0.24 && i % 4) continue; const n = root + 12 + scale[Math.floor(r(i + 40) * 8)]!, len = beat * (r(i + 20) < 0.3 ? 2 : 1); if (what.includes('drum')) { this.tone('sine', 150 + n, 60, i * beat, 0.003, 0.2, 0.13 * near, 900, 0.3); continue; } this.tone(soft ? 'triangle' : 'triangle', hz(n), hz(n), i * beat, soft ? 0.05 : 0.004, soft ? len * 1.1 : 0.9, 0.06 * near, soft ? 2200 : 4200, 0.4, soft ? 0.008 : 0); if (what.includes('box')) this.tone('sawtooth', hz(n - 12), hz(n - 12), i * beat, 0.05, len, 0.018 * near, 1400, 0.3); }
    for (const i of [0, 4]) this.tone('triangle', hz(root - 12 + (i && r(70) > 0.5 ? 7 : 0)), hz(root - 12), i * beat, 0.006, 0.8, 0.07 * near, 700, 0.3); return beat * 8;
  }
  /** Somebody a long way off, and a long time ago. */
  moan(near: number) { this.tone('sine', 110, 98, 0, 1.2, 5, 0.09 * near, 500, 1, 0.01); this.tone('sine', 165.4, 147, 0.4, 1.4, 4.6, 0.05 * near, 700, 1, 0.012); }
  dispose() { this.gone = true; for (const s of this.live) { s.onended = null; try { s.stop(); } catch { /* it had not begun */ } s.disconnect(); } for (const n of this.nodes) n.disconnect(); this.live.clear(); this.nodes.clear(); this.beds = {}; }
}
