import type { Audio } from '../../audio';
import { GiftSound } from '../../strange/gifts-sound';

/** What it sounds like inside: wind that goes with the speed, engines a long way off, water over the edge, and bells. */
export class RingSound {
  readonly s: GiftSound; private rig: { stop(): void; wind: GainNode; cut: BiquadFilterNode; edge: GainNode; hiss: BiquadFilterNode; low: GainNode; osc: OscillatorNode; fall: GainNode } | null = null; private bird = 3;
  constructor(private audio: Audio) { this.s = new GiftSound(audio); }
  private start() {
    const d = this.audio.desk; if (!d || this.rig) return; const c = d.ctx, gain = (to: AudioNode) => { const g = c.createGain(); g.gain.value = 0; g.connect(to); return g; }, band = (type: BiquadFilterType, hz: number, q: number, to: AudioNode) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = hz; b.Q.value = q; b.connect(to); return b; };
    const wind = gain(d.out), edge = gain(d.out), low = gain(d.out), fall = gain(d.hall), cut = band('lowpass', 300, 0.4, wind), hiss = band('bandpass', 1400, 1.4, edge), deep = band('lowpass', 130, 0.7, low), wash = band('lowpass', 900, 0.3, fall);
    const b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), x = b.getChannelData(0); let q = 0; for (let i = 0; i < x.length; i++) x[i] = q = q * 0.8 + (Math.random() * 2 - 1) * 0.34; const n = c.createBufferSource(); n.buffer = b; n.loop = true; for (const f of [cut, hiss, deep, wash]) n.connect(f); n.start(); const osc = c.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 38; osc.connect(deep); osc.start();
    const all = [wind, edge, low, fall, cut, hiss, deep, wash]; this.rig = { wind, cut, edge, hiss, low, osc, fall, stop: () => { for (const o of [n, osc]) { try { o.stop(); } catch { /* Done already. */ } o.disconnect(); } for (const g of all) g.disconnect(); } };
  }
  /** `air` 0 to 1, `speed` metres a second, `engine` and `water` how near one of those is, 0 to 1. */
  update(dt: number, air: number, speed: number, engine: number, water: number, land: number) {
    if (air + engine + water < 0.001 && !this.rig) return; this.start(); const r = this.rig, d = this.audio.desk; if (!r || !d) return; const t = d.ctx.currentTime, to = (p: AudioParam, v: number, k = 0.12) => p.setTargetAtTime(v, t, k), v = Math.min(1, speed / 2600), gust = 0.85 + 0.15 * Math.sin(t * 1.7) * Math.sin(t * 0.6);
    to(r.wind.gain, air * (0.05 + 0.5 * v) * gust); to(r.cut.frequency, 180 + 1500 * v); to(r.edge.gain, air * v * v * 0.3); to(r.hiss.frequency, 900 + 2600 * v); to(r.low.gain, engine * 0.5); to(r.osc.frequency, 32 + 8 * engine, 0.5); to(r.fall.gain, water * 0.45);
    // Low and slow over the fields there are larks.
    if (land > 0.3 && speed < 700 && (this.bird -= dt) < 0) { this.bird = 2 + Math.random() * 5; const f = 2400 + Math.random() * 1500; for (let i = 0; i < 5; i++) this.s.tone(f * (0.9 + Math.random() * 0.4), f * (0.9 + Math.random() * 0.4), 0.06, 0.02 * land, { at: i * 0.09, wet: 0.7 }); }
  }
  /** Somebody on the radio. */
  talk(name: string) { const f = 220 + (name.length * 53) % 260; for (let i = 0; i < 4; i++) this.s.tone(f * (0.85 + Math.random() * 0.4), f * (0.85 + Math.random() * 0.4), 0.08, 0.035, { at: i * 0.1, type: 'triangle', wet: 0.3 }); }
  bells(k = 1) { [392, 523, 440, 587, 392, 659, 523, 784].forEach((f, i) => { this.s.tone(f, f * 0.998, 2.6, 0.09 * k, { at: i * 0.32 + Math.random() * 0.03, wet: 0.9 }); this.s.tone(f * 2.76, f * 2.75, 0.8, 0.02 * k, { at: i * 0.32, wet: 0.9 }); }); }
  quake() { this.s.tone(46, 24, 3.4, 0.6, { type: 'sawtooth', soft: 0.5, wobble: 6, hz: 5 }); this.s.air(60, 190, 3.4, 0.6, { soft: 0.7 }); for (let i = 0; i < 9; i++) this.s.tone(700 + Math.random() * 900, 500, 0.07, 0.04, { at: 0.5 + Math.random() * 2.2, type: 'square', wet: 0.5 }); }
  ignite() { this.s.air(90, 2400, 1.5, 0.6, { soft: 1 }); this.s.tone(40, 130, 2, 0.5, { type: 'sawtooth', soft: 1.3, wobble: 9, hz: 11 }); this.s.tone(120, 32, 2.6, 0.7, { at: 1.5 }); this.s.air(2600, 160, 2.4, 0.7, { at: 1.5 }); }
  heave() { this.s.tone(82, 62, 0.5, 0.6); this.s.air(200, 90, 0.3, 0.4); for (let i = 0; i < 5; i++) this.s.tone(150 + i * 31, 118 + i * 26, 0.7, 0.05, { type: 'sawtooth', at: Math.random() * 0.05, soft: 0.08, wet: 0.8 }); }
  hoop(n: number) { const f = 440 * 2 ** ([0, 2, 4, 7, 9][n % 5]! / 12 + (n % 10 > 4 ? 1 : 0)); this.s.tone(f, f * 1.5, 0.35, 0.14, { type: 'triangle', wet: 0.7 }); this.s.tone(f * 2, f * 2, 0.5, 0.05, { at: 0.06, wet: 0.9 }); }
  dispose() { this.rig?.stop(); this.rig = null; this.s.dispose(); }
}
