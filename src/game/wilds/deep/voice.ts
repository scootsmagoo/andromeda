import type { Audio } from '../../audio';

/** What it sounds like in there: one long breath of wind that changes with the depth, and a handful of voices over it. Silent where there is no sound to be had. */
export class Voice {
  private live = new Set<AudioScheduledSourceNode>(); private noise: AudioBuffer | null = null;
  private wind: { s: AudioBufferSourceNode; f: BiquadFilterNode; g: GainNode; l: BiquadFilterNode; h: GainNode; o: OscillatorNode; k: GainNode } | null = null;
  constructor(private audio: Audio) {}
  private get d() { return this.audio.desk; }
  private hiss() {
    const c = this.d!.ctx; if (!this.noise || this.noise.sampleRate !== c.sampleRate) { this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); const x = this.noise.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; } return this.noise;
  }
  /** `k` how loud the air is, `hz` how high it whistles, `low` how much of a rumble is under it, `drone` how close the great dark is. */
  air(k: number, hz: number, low: number, drone: number) {
    const d = this.d; if (!d) return; const c = d.ctx, t = c.currentTime;
    if (!this.wind) {
      if (k + low + drone < 0.01) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), l = c.createBiquadFilter(), h = c.createGain(), o = c.createOscillator(), q = c.createGain();
      s.buffer = this.hiss(); s.loop = true; f.type = 'bandpass'; f.Q.value = 0.8; l.type = 'lowpass'; l.frequency.value = 95; g.gain.value = h.gain.value = q.gain.value = 0; o.type = 'sine'; o.frequency.value = 33; s.connect(f); f.connect(g); g.connect(d.out); s.connect(l); l.connect(h); h.connect(d.out); o.connect(q); q.connect(d.out); s.start(); o.start(); this.wind = { s, f, g, l, h, o, k: q };
    }
    const w = this.wind; w.f.frequency.setTargetAtTime(hz, t, 0.4); w.g.gain.setTargetAtTime(k, t, 0.35); w.h.gain.setTargetAtTime(low, t, 0.5); w.k.gain.setTargetAtTime(drone, t, 0.8); w.o.frequency.setTargetAtTime(33 + 2 * Math.sin(t * 0.21), t, 0.5);
  }
  private tone(a: number, b: number, s: number, vol: number, o: { at?: number; type?: OscillatorType; wet?: number; soft?: number; wobble?: number; hz?: number } = {}) {
    const d = this.d; if (!d || vol < 0.002) return; const c = d.ctx, t = c.currentTime + (o.at ?? 0), q = c.createOscillator(), g = c.createGain(), w = c.createGain(), soft = Math.min(o.soft ?? 0.01, s * 0.5);
    q.type = o.type ?? 'sine'; q.frequency.setValueAtTime(Math.max(12, a), t); q.frequency.exponentialRampToValueAtTime(Math.max(12, b), t + s); let l: OscillatorNode | null = null, m: GainNode | null = null;
    if (o.wobble) { l = c.createOscillator(); m = c.createGain(); l.frequency.value = o.hz ?? 5; m.gain.value = o.wobble; l.connect(m); m.connect(q.frequency); l.start(t); l.stop(t + s); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + soft); g.gain.exponentialRampToValueAtTime(0.0001, t + s); w.gain.value = o.wet ?? 0.5; q.connect(g); g.connect(d.out); g.connect(w); w.connect(d.hall);
    this.live.add(q); q.addEventListener('ended', () => { this.live.delete(q); for (const n of [q, g, w, l, m]) n?.disconnect(); }); q.start(t); q.stop(t + s + 0.02);
  }
  /** One of the grazers has been greeted, or frightened. */
  coo(near: number, big: number) { const f = 190 / big; this.tone(f, f * 1.5, 0.5, 0.12 * near, { type: 'triangle', soft: 0.12, wobble: 6, hz: 7, wet: 0.9 }); this.tone(f * 1.5, f * 1.12, 0.8, 0.13 * near, { at: 0.45, type: 'triangle', soft: 0.1, wobble: 7, hz: 6, wet: 0.9 }); }
  puff(near: number) { this.tone(320, 70, 0.4, 0.2 * near, { type: 'triangle', wobble: 40, hz: 23 }); }
  /** The rays have fallen in. */
  flock() { [659, 880, 988, 1319].forEach((f, i) => this.tone(f, f * 1.02, 0.5, 0.06, { at: i * 0.09, soft: 0.03, wet: 1 })); }
  /** The bell, a long way off or close by. */
  bell(near: number) { for (const [k, v, s] of [[1, 0.2, 3.4], [2.76, 0.09, 1.6], [5.4, 0.05, 0.7], [0.5, 0.12, 4]] as const) this.tone(311 * k, 310 * k, s, v * near, { soft: 0.003, wet: 1 }); }
  /** The Floor has something to say. `k` 0 to 1. */
  floor(k: number) { for (const [f, d, v] of [[38, 0, 0.5], [57, 0.15, 0.34], [114, 0.3, 0.15], [228, 0.5, 0.06]] as const) { this.tone(f * 0.7, f * 1.3, 2.2, v * k, { at: d, soft: 0.8, wobble: f * 0.03, hz: 3.4, wet: 1 }); this.tone(f * 1.3, f * 0.55, 3, v * k, { at: d + 2, soft: 0.4, wobble: f * 0.05, hz: 4.2, wet: 1 }); } }
  snap() { this.tone(2100, 240, 0.5, 0.2, { type: 'sawtooth' }); this.tone(170, 34, 1.4, 0.5, { wet: 0.9 }); for (let i = 0; i < 9; i++) this.tone(1500 - i * 110, 900 - i * 60, 0.05, 0.12, { at: 0.12 + i * 0.045, type: 'square' }); }
  hook() { this.tone(900, 300, 0.07, 0.2, { type: 'square' }); this.tone(130, 60, 0.3, 0.3, { at: 0.06 }); this.bell(0.5); }
  /** The ship lets go of all its helium at once. */
  blow() { this.tone(60, 420, 1.6, 0.35, { type: 'sawtooth', soft: 0.5, wobble: 30, hz: 17 }); this.tone(900, 2600, 1.4, 0.1, { soft: 0.7 }); }
  dispose() { for (const s of this.live) { try { s.stop(); } catch { /* Done already. */ } } this.live.clear(); const w = this.wind; if (w) { const t = this.d?.ctx.currentTime ?? 0; for (const g of [w.g, w.h, w.k]) g.gain.setTargetAtTime(0, t, 0.1); w.s.stop(t + 0.6); w.o.stop(t + 0.6); w.s.addEventListener('ended', () => { for (const n of [w.s, w.f, w.g, w.l, w.h, w.o, w.k]) n.disconnect(); }); this.wind = null; } }
}
