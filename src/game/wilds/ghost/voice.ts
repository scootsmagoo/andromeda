import type { Audio } from '../../audio';
import { GiftSound } from '../../strange/gifts-sound';

/** The noises of the Long Patience, and the Admiral over an old radio: not words, but the shape of them. */
export class Voice extends GiftSound {
  private nodes = new Set<AudioScheduledSourceNode>(); private quiet = 0; private bed = 0;
  constructor(private au: Audio) { super(au); }
  /** Says a line. A tired voice, two formants, and a good deal of space in between. Returns how long it takes. */
  say(text: string, wet = 0.35): number {
    const d = this.au.desk; if (!d) return text.length * 0.05; const { ctx } = d, out = ctx.createGain(), band = ctx.createBiquadFilter(), t0 = Math.max(ctx.currentTime + 0.12, this.quiet); band.type = 'bandpass'; band.frequency.value = 1150; band.Q.value = 0.55; out.gain.value = 0.5; band.connect(out).connect(d.out); const w = ctx.createGain(); w.gain.value = wet; out.connect(w).connect(d.hall);
    const o = ctx.createOscillator(), f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; f1.type = f2.type = 'bandpass'; f1.Q.value = 5; f2.Q.value = 8; g.gain.value = 0; o.connect(f1).connect(g); o.connect(f2).connect(g); g.connect(band);
    const V: Record<string, [number, number]> = { a: [720, 1200], e: [520, 1750], i: [340, 2150], o: [480, 860], u: [340, 760], y: [360, 1900] }, beats = text.toLowerCase().match(/[aeiouy]+|[.,?!]/g) ?? []; let t = t0; const n = Math.min(beats.length, 80); o.frequency.setValueAtTime(96, t0);
    for (let i = 0; i < n; i++) { const b = beats[i]!; if (/[.,?!]/.test(b)) { t += b === ',' ? 0.16 : 0.34; continue; } const v = V[b[0]!]!, l = b.length > 1 ? 0.17 : 0.115, fall = 1 - (i / n) * 0.16, p = (88 + (b.charCodeAt(0) * 7 + i * 13) % 26) * fall; o.frequency.linearRampToValueAtTime(p, t + 0.03); f1.frequency.setTargetAtTime(v[0], t, 0.025); f2.frequency.setTargetAtTime(v[1], t, 0.025); g.gain.setTargetAtTime(0.5, t, 0.012); g.gain.setTargetAtTime(0.03, t + l * 0.75, 0.02); t += l; }
    g.gain.setTargetAtTime(0, t, 0.03); o.start(t0); o.stop(t + 0.25); this.nodes.add(o); o.onended = () => { this.nodes.delete(o); for (const q of [o, f1, f2, g, band, out, w]) q.disconnect(); }; this.air(1900, 1500, t - t0 + 0.5, 0.018, { at: t0 - ctx.currentTime, q: 0.7, soft: 0.05, wet: 0 }); this.tone(1240, 1240, 0.05, 0.05, { at: t0 - ctx.currentTime - 0.1, type: 'square', wet: 0.1 }); this.quiet = t + 0.35; return t - ctx.currentTime;
  }
  /** What she sounds like when nothing is happening: called every frame, `k` how near. */
  hum(k = 1, awake = 0, dt = 0.016) { if ((this.bed -= dt) > 0 || k < 0.02) return; this.bed = 3.4; this.tone(36.7, 36.4, 5.4, 0.22 * k, { soft: 2.2, wet: 0.5, wobble: 0.5, hz: 0.31 }); this.tone(55, 54.6, 5.2, 0.09 * k, { soft: 2.4, wet: 0.9, type: 'triangle' }); if (awake) this.tone(110, 116.5, 5, 0.035 * k, { soft: 2.5, wet: 1, type: 'triangle', wobble: 1.4, hz: 3 }); else if (Math.random() < 0.4) this.tone(440 + Math.random() * 300, 330, 3.2, 0.012 * k, { soft: 1.2, wet: 1 }); }
  lamp(n: number) { this.tone(1480, 1480, n % 3 ? 0.06 : 0.17, 0.05, { type: 'square', wet: 0.4 }); }
  /** A deck's worth of lamps, thrown at once. */
  deck(i: number) { this.tone(92 - i * 2, 40, 0.5, 0.5, { wet: 0.7 }); this.air(2400, 500, 0.12, 0.3, { q: 0.7, soft: 0.003, wet: 0.8 }); this.tone(120 + i * 6, 122 + i * 6, 1.4, 0.06, { at: 0.05, type: 'sawtooth', soft: 0.2, wobble: 5, hz: 50, wet: 0.8 }); }
  drums() { for (let bar = 0; bar < 3; bar++) for (const [at, v] of [[0, 1], [0.42, 0.55], [0.56, 0.55], [0.7, 1], [1.12, 0.5], [1.26, 0.7]] as const) { this.tone(104, 58, 0.24, 0.42 * v, { at: bar * 1.55 + at, wet: 0.5 }); this.air(900, 300, 0.08, 0.16 * v, { at: bar * 1.55 + at, soft: 0.002, wet: 0.4 }); } }
  bell(near = 1) { for (const [f, v, s] of [[392, 0.2, 5], [394, 0.13, 5], [788, 0.13, 3.2], [1086, 0.09, 2.4], [1580, 0.06, 1.5], [196, 0.12, 6]] as const) this.tone(f, f * 0.999, s, v * near, { soft: 0.003, wet: 1 }); }
  /** Guns running out: `s` seconds of warning. */
  charge(s: number) { this.tone(140, 620, s, 0.1, { type: 'sawtooth', soft: s * 0.8, wet: 0.5 }); for (let i = 0; i < 4; i++) this.tone(880, 880, 0.07, 0.07, { at: s * (0.2 + i * 0.22), type: 'square', wet: 0.2 }); }
  broadside() { for (let i = 0; i < 5; i++) { this.tone(150 - i * 14, 30, 0.9, 0.5, { at: i * 0.06, wet: 0.7 }); this.air(2600, 130, 0.8, 0.45, { at: i * 0.06, q: 0.5, soft: 0.004, wet: 0.7 }); } }
  flak(near: number) { this.air(1500 + Math.random() * 900, 200, 0.22, 0.24 * near, { q: 0.6, soft: 0.002, wet: 0.5 }); this.tone(190, 60, 0.16, 0.2 * near, { wet: 0.3 }); }
  zap() { this.air(5200, 800, 0.35, 0.3, { q: 1.4, soft: 0.003 }); this.tone(1700, 90, 0.3, 0.13, { type: 'sawtooth' }); }
  beat(k: number) { this.tone(68, 30, 0.36, 0.6 * k, { wet: 0.5 }); this.tone(60, 34, 0.32, 0.4 * k, { at: 0.27, wet: 0.5 }); }
  /** Everything behind you going up. `k` how close it is. */
  roar(k: number) { this.air(90, 260, 0.7, 0.35 + 0.5 * k, { q: 0.4, soft: 0.2, wet: 0.4 }); this.tone(44, 34, 0.7, 0.4 * k, { soft: 0.15 }); }
  crash(k = 1) { this.tone(70, 22, 2.4, 0.7 * k, { wet: 0.8 }); this.air(700, 50, 2.6, 0.6 * k, { q: 0.4, soft: 0.01, wet: 0.8 }); }
  /** Four thousand metres of keel giving way. */
  back() { for (const [f, at] of [[58, 0], [41, 0.7], [73, 1.6], [34, 2.6]] as const) this.tone(f * 1.7, f, 2.8, 0.3, { at, type: 'sawtooth', soft: 0.5, wobble: f * 0.2, hz: 11, wet: 1 }); this.crash(1.2); }
  bulkhead(near: number) { this.tone(88, 52, 0.5, 0.35 * near, { wet: 0.7 }); this.air(420, 160, 0.4, 0.2 * near, { wet: 0.7 }); }
  /** The tune the fleet went home to, on somebody's pipe. */
  home() { const s = [0, 4, 7, 12, 11, 7, 9, 7, 4, 5, 2, 0], at = [0, 0.7, 1.2, 1.7, 2.8, 3.3, 3.8, 5, 5.6, 6.1, 6.6, 7.4]; s.forEach((n, i) => { const f = 523 * 2 ** (n / 12); this.tone(f, f, i === 11 ? 3.6 : 1.3, 0.09, { at: at[i]!, soft: 0.05, wobble: 3, hz: 5.2, wet: 1 }); this.tone(f / 2, f / 2, 1.8, 0.05, { at: at[i]!, soft: 0.2, type: 'triangle', wet: 1 }); }); }
  override dispose() { super.dispose(); for (const n of this.nodes) { n.onended = null; try { n.stop(); } catch { /* It had not begun. */ } n.disconnect(); } this.nodes.clear(); }
}
