/** The noises of the place, all made here. Everything does nothing at all when there is no sound to be had. */
interface Desk { ctx: BaseAudioContext; out: AudioNode; hall: AudioNode }
type Voice = { gain: GainNode; tone?: BiquadFilterNode; stop: { stop(): void }[]; all: AudioNode[] };
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class Sound {
  private d: Desk | null = null; private noise: AudioBuffer | null = null; private loops = new Map<string, Voice>(); private bus: GainNode | null = null; private wet: GainNode | null = null; private tune: { notes: readonly (readonly [number, number, number])[]; beat: number; i: number; at: number; kind: 'box' | 'waltz'; loud: number } | null = null;
  constructor(private find: () => Desk | null) {}
  private get desk(): Desk | null {
    if (this.d) return this.d; const d = this.find(); if (!d) return null; this.d = d;
    this.bus = d.ctx.createGain(); this.bus.connect(d.out); this.wet = d.ctx.createGain(); this.wet.connect(d.hall);
    const n = d.ctx.sampleRate * 3, b = d.ctx.createBuffer(1, n, d.ctx.sampleRate), x = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { l = l * 0.97 + (Math.random() * 2 - 1) * 0.12; x[i] = l + (Math.random() * 2 - 1) * 0.1; } this.noise = b;
    return d;
  }
  private get now() { return this.d!.ctx.currentTime; }
  /** A noise that goes on: `v` how loud, `f` how bright. Made when it is first wanted, let go when it has been 0 for a while. */
  air(key: string, v: number, f: number, q = 0.7, kind: BiquadFilterType = 'lowpass') {
    let L = this.loops.get(key); if (!L && v < 0.001) return; const d = this.desk; if (!d) return;
    if (!L) { const s = d.ctx.createBufferSource(), g = d.ctx.createGain(), t = d.ctx.createBiquadFilter(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = 0.8 + Math.random() * 0.3; t.type = kind; t.Q.value = q; t.frequency.value = f; g.gain.value = 0; s.connect(t).connect(g); g.connect(this.bus!); const w = d.ctx.createGain(); w.gain.value = 0.25; g.connect(w).connect(this.wet!); s.start(0, Math.random() * 2); L = { gain: g, tone: t, stop: [s], all: [s, g, t, w] }; this.loops.set(key, L); }
    L.gain.gain.setTargetAtTime(v, this.now, 0.25); L.tone!.frequency.setTargetAtTime(f, this.now, 0.2);
  }
  /** A chord that hangs there. */
  hum(key: string, v: number, notes: readonly number[], type: OscillatorType = 'sine') {
    let L = this.loops.get(key); if (!L && v < 0.001) return; const d = this.desk; if (!d) return;
    if (!L) { const g = d.ctx.createGain(), t = d.ctx.createBiquadFilter(); g.gain.value = 0; t.type = 'lowpass'; t.frequency.value = 900; t.connect(g); g.connect(this.bus!); g.connect(this.wet!); const stop: { stop(): void }[] = [], all: AudioNode[] = [g, t]; notes.forEach((m, i) => { for (const e of [-1, 1]) { const o = d.ctx.createOscillator(), k = d.ctx.createGain(), l = d.ctx.createOscillator(), lg = d.ctx.createGain(); o.type = type; o.frequency.value = hz(m) * (1 + e * 0.0016 * (i + 1)); k.gain.value = 0.5 / notes.length; l.frequency.value = 0.05 + 0.031 * i + 0.02 * e; lg.gain.value = 0.22 / notes.length; l.connect(lg).connect(k.gain); o.connect(k).connect(t); o.start(); l.start(); stop.push(o, l); all.push(o, k, l, lg); } }); L = { gain: g, tone: t, stop, all }; this.loops.set(key, L); }
    L.gain.gain.setTargetAtTime(v, this.now, 1.2);
  }
  /** Lets go of every noise that goes on, but for those named. */
  clear(keep: readonly string[] = []) { for (const [k, L] of this.loops) if (!keep.includes(k)) this.drop(k, L); this.tune = null; }
  private drop(k: string, L: Voice) { this.loops.delete(k); if (!this.d) return; const t = this.now; L.gain.gain.cancelScheduledValues(t); L.gain.gain.setTargetAtTime(0, t, 0.35); setTimeout(() => { for (const s of L.stop) try { s.stop(); } catch { /* it had */ } for (const n of L.all) n.disconnect(); }, 1800); }
  private once(nodes: AudioNode[], src: AudioScheduledSourceNode, end: number) { src.stop(end); src.onended = () => { for (const n of nodes) n.disconnect(); src.disconnect(); }; }
  private route(g: GainNode, pan: number, hall: number) { const d = this.d!, p = d.ctx.createStereoPanner(), w = d.ctx.createGain(); p.pan.value = Math.max(-1, Math.min(1, pan)); w.gain.value = hall; g.connect(p); p.connect(this.bus!); p.connect(w); w.connect(this.wet!); return [p, w, g] as AudioNode[]; }
  /** One footstep: wet, dry leaves, wood, or carpet. */
  step(kind: 'wet' | 'dry' | 'wood' | 'soft', v: number, pan: number) {
    const d = v > 0.004 ? this.desk : null; if (!d) return; const t = this.now, s = d.ctx.createBufferSource(), f = d.ctx.createBiquadFilter(), g = d.ctx.createGain(); s.buffer = this.noise; const [fr, q, len, k] = { wet: [900, 1.2, 0.34, 2.6], dry: [2600, 0.8, 0.22, 2.2], wood: [240, 2.5, 0.12, 5], soft: [160, 1, 0.16, 4] }[kind] as [number, number, number, number];
    f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(fr * (0.9 + Math.random() * 0.2), t); f.frequency.exponentialRampToValueAtTime(fr * 0.55, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * k, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(f).connect(g); const r = this.route(g, pan, 0.4); s.start(t, Math.random() * 2); this.once([f, ...r], s, t + len + 0.05);
  }
  /** A struck note. */
  note(midi: number, v: number, secs = 1.6, pan = 0, type: OscillatorType = 'sine', hall = 0.6, at = 0) {
    const d = v > 0.001 ? this.desk : null; if (!d) return; const t = this.now + at, o = d.ctx.createOscillator(), g = d.ctx.createGain(); o.type = type; o.frequency.value = hz(midi); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + secs); o.connect(g); const r = this.route(g, pan, hall); o.start(t); this.once(r, o, t + secs + 0.05);
  }
  /** Something behind you is not as it was. */
  turned(pan = 0, v = 0.05) { const b = 74 + Math.floor(Math.random() * 3) * 2; this.note(b, v, 2.2, pan, 'sine', 0.9); this.note(b + 7.02, v * 0.6, 2.8, pan, 'sine', 0.9, 0.07); this.puff(v * 1.2, 700, 0.5, pan); }
  puff(v: number, f: number, secs: number, pan = 0) { const d = v > 0.001 ? this.desk : null; if (!d) return; const t = this.now, s = d.ctx.createBufferSource(), b = d.ctx.createBiquadFilter(), g = d.ctx.createGain(); s.buffer = this.noise; s.loop = true; b.type = 'bandpass'; b.Q.value = 0.8; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f * 0.4, t + secs); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * 2.2, t + secs * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + secs); s.connect(b).connect(g); const r = this.route(g, pan, 0.6); s.start(t, Math.random()); this.once([b, ...r], s, t + secs + 0.05); }
  bell(v: number, pan = 0) { for (const [m, k, l] of [[57, 1, 4.5], [69.1, 0.6, 3.4], [76.3, 0.34, 2.2], [84.7, 0.2, 1.4]] as const) this.note(m, v * k, l, pan, 'sine', 0.8); }
  heart(v: number) { for (const [at, k] of [[0, 1], [0.24, 0.7]] as const) this.note(26, v * k, 0.24, 0, 'sine', 0.1, at); }
  /** Plays a tune round and round: midi note, beats it lasts, how loud. Call `sing` every frame. */
  play(kind: 'box' | 'waltz', loud: number) { if (this.tune?.kind === kind) { this.tune.loud = loud; return; } this.tune = { kind, loud, notes: kind === 'box' ? LULLABY : WALTZ, beat: kind === 'box' ? 0.52 : 0.4, i: 0, at: 0 }; }
  sing() {
    const u = this.tune; if (!u || u.loud < 0.002) return; const d = this.desk; if (!d) return; const t = d.ctx.currentTime; if (u.at < t - 0.5) u.at = t + 0.1;
    while (u.at < t + 0.25) { const [m, b, k] = u.notes[u.i]!, at = u.at - t; if (m > 0) { if (u.kind === 'box') { this.note(m + 12, u.loud * k, 1.8, Math.sin(u.i) * 0.2, 'sine', 0.7, at); this.note(m + 24.04, u.loud * k * 0.25, 0.7, 0, 'sine', 0.6, at); } else { this.note(m, u.loud * k * 0.55, b * u.beat * 1.3, -0.2, 'triangle', 0.8, at); } }
      if (u.kind === 'waltz' && b >= 0) { const bar = [45, 52, 57], alt = [40, 52, 56], w = u.i % 8 < 4 ? bar : alt; for (let q = 0; q < Math.round(b); q++) this.note(q ? w[1 + (q % 2)]! : w[0]!, u.loud * (q ? 0.16 : 0.3), 0.35, 0.2, 'triangle', 0.6, at + q * u.beat); }
      u.at += b * u.beat; u.i = (u.i + 1) % u.notes.length; }
  }
  dispose() { for (const [k, L] of this.loops) this.drop(k, L); this.tune = null; const b = this.bus, w = this.wet; if (b && w && this.d) { b.gain.setTargetAtTime(0, this.now, 0.3); w.gain.setTargetAtTime(0, this.now, 0.3); setTimeout(() => { b.disconnect(); w.disconnect(); }, 2200); } this.d = null; this.bus = this.wet = null; this.noise = null; }
}
/** What was hummed at the door. */
const LULLABY: readonly (readonly [number, number, number])[] = [[64, 1, 1], [67, 1, 0.8], [72, 2, 1], [71, 1, 0.8], [67, 1, 0.7], [69, 2, 0.9], [64, 1, 0.9], [65, 1, 0.7], [67, 2, 0.9], [62, 1, 0.8], [64, 1, 0.7], [60, 3, 0.9], [0, 2, 0], [64, 1, 0.9], [67, 1, 0.8], [74, 2, 1], [72, 1, 0.8], [69, 1, 0.7], [67, 2, 0.9], [65, 1, 0.8], [62, 1, 0.7], [64, 1, 0.8], [62, 1, 0.7], [60, 4, 0.9], [0, 5, 0]];
const WALTZ: readonly (readonly [number, number, number])[] = [[76, 3, 1], [75, 3, 0.8], [76, 3, 0.9], [81, 3, 1], [80, 3, 0.9], [76, 3, 0.8], [74, 3, 0.9], [71, 3, 0.8], [72, 3, 1], [71, 3, 0.8], [69, 3, 0.9], [76, 3, 1], [74, 3, 0.8], [71, 3, 0.8], [69, 3, 1], [0, 3, 0]];
