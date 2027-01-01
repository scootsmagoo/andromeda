import type { Audio } from '../../audio';
import { GiftSound } from '../../strange/gifts-sound';

/** What eleven kilometres of train sounds like: a beat that gets quicker, iron, a great deal of air, and a whistle with three voices. */
export class TrainSound {
  readonly s: GiftSound; private rig: { stop(): void; roar: GainNode; cut: BiquadFilterNode; hum: GainNode; low: OscillatorNode; five: OscillatorNode; sing: GainNode; rail: OscillatorNode; grind: GainNode } | null = null; private beat = 0; private nth = 0; private clack = 0;
  constructor(private audio: Audio) { this.s = new GiftSound(audio); }
  private start() {
    const d = this.audio.desk; if (!d || this.rig) return; const c = d.ctx, gain = (v: number, to: AudioNode) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }, osc = (t: OscillatorType, f: number, to: AudioNode) => { const o = c.createOscillator(); o.type = t; o.frequency.value = f; o.connect(to); o.start(); return o; };
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), x = buf.getChannelData(0); let q = 0; for (let i = 0; i < x.length; i++) { q = q * 0.9 + (Math.random() * 2 - 1) * 0.3; x[i] = q; } const n = c.createBufferSource(); n.buffer = buf; n.loop = true;
    const roar = gain(0, d.out), cut = c.createBiquadFilter(); cut.type = 'lowpass'; cut.frequency.value = 400; n.connect(cut); cut.connect(roar); const hum = gain(0, d.out), low = osc('triangle', 42, hum), five = osc('sine', 63, hum), sing = gain(0, d.out), rail = osc('triangle', 660, sing), grind = gain(0, d.out), band = c.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 2600; band.Q.value = 2.4; n.connect(band); band.connect(grind); n.start();
    const wet = gain(0.3, d.hall); hum.connect(wet); roar.connect(wet); grind.connect(wet); this.rig = { roar, cut, hum, low, five, sing, rail, grind, stop: () => { for (const o of [n, low, five, rail]) o.stop(); for (const g of [roar, hum, sing, grind, wet, cut, band]) g.disconnect(); } };
  }
  /** `engine` and `cars`: how near each is, 0 to 1; `v` metres a second; `slip` how fast the carriages go by the ship; `brake` 0 to 1. */
  update(dt: number, engine: number, cars: number, v: number, slip: number, brake = 0) {
    this.start(); const r = this.rig, d = this.audio.desk; if (!r || !d) return; const t = d.ctx.currentTime, k = Math.min(1.3, v / 1000), set = (p: AudioParam, x: number, q = 0.1) => p.setTargetAtTime(x, t, q);
    set(r.roar.gain, 0.5 * Math.max(engine, cars * 0.55) * k); set(r.cut.frequency, 180 + 700 * k * Math.max(engine, cars * 0.6)); set(r.hum.gain, 0.22 * engine * (0.4 + k)); set(r.low.frequency, 34 + 22 * k); set(r.five.frequency, 51 + 34 * k); set(r.sing.gain, 0.012 * cars * k); set(r.rail.frequency, 520 + 260 * k); set(r.grind.gain, 1.1 * brake * Math.max(0.15, engine, cars));
    this.beat -= dt; if (this.beat <= 0 && v > 3) { const rate = 1.1 + 7 * Math.min(1, v / 1300); this.beat = 1 / rate; this.nth++; if (engine > 0.03) { const a = this.nth % 4 === 0 ? 1.25 : 1; this.s.air(520, 140, Math.min(0.3, 0.75 / rate), 0.34 * engine * a, { q: 0.7, soft: 0.012, wet: 0.25 }); this.s.tone(74, 40, 0.11, 0.3 * engine * a, { wet: 0.1 }); } }
    this.clack -= dt * Math.min(3.2, 0.5 + Math.abs(slip) / 250); if (this.clack <= 0 && cars > 0.04 && v > 20) { this.clack = 1; for (const [at, f] of [[0, 190], [0.11, 160]] as const) { this.s.tone(f, 80, 0.07, 0.2 * cars, { at, type: 'triangle', wet: 0.15 }); this.s.air(2300, 900, 0.05, 0.09 * cars, { at, q: 1.5, wet: 0.1 }); } }
  }
  quiet() { const r = this.rig, d = this.audio.desk; if (r && d) for (const g of [r.roar, r.hum, r.sing, r.grind]) g.gain.setTargetAtTime(0, d.ctx.currentTime, 0.3); }
  /** The whistle. A sixth chord, which is a question, and it leans on it. */
  whistle(secs = 2.2, vol = 1, at = 0) { for (const [f, v] of [[233, 0.16], [294, 0.15], [349, 0.15], [440, 0.12], [466, 0.07]] as const) { this.s.tone(f * 0.94, f, 0.16, v * vol * 0.8, { at, type: 'sawtooth', soft: 0.06, wet: 0.9 }); this.s.tone(f, f * 0.985, secs, v * vol, { at: at + 0.1, type: 'triangle', soft: 0.12, wobble: f * 0.006, hz: 5.2, wet: 1 }); this.s.tone(f * 2, f * 1.97, secs * 0.9, v * vol * 0.3, { at: at + 0.1, type: 'sawtooth', soft: 0.15, wobble: f * 0.01, hz: 5.2, wet: 1 }); } this.s.air(2400, 1900, secs + 0.2, 0.09 * vol, { at, q: 1.2, soft: 0.1, wet: 0.9 }); }
  toot(at = 0) { this.whistle(0.34, 0.8, at); }
  bell(n = 1) { for (let i = 0; i < n; i++) for (const [f, v, l] of [[880, 0.16, 1.5], [1760, 0.07, 0.9], [2637, 0.04, 0.6]] as const) this.s.tone(f, f * 0.998, l, v, { at: i * 0.34, soft: 0.003, wet: 0.8 }); }
  /** A coupling lets go. */ snap() { this.s.tone(240, 60, 0.3, 0.5, { type: 'square', wet: 0.6 }); this.s.tone(1900, 700, 0.4, 0.16, { type: 'triangle', wet: 0.8 }); this.s.air(3000, 500, 0.5, 0.35, { wet: 0.6 }); }
  crash(k = 1) { this.s.tone(92, 26, 1.5, 0.7 * k, { wet: 0.7 }); this.s.air(900, 90, 1.7, 0.7 * k, { q: 0.5, soft: 0.01, wet: 0.8 }); for (let i = 0; i < 7; i++) this.s.tone(300 + Math.random() * 900, 120, 0.3 + Math.random() * 0.5, 0.07 * k, { at: Math.random() * 0.5, type: 'square', wet: 0.9 }); }
  /** Points going over. */ points() { this.s.tone(130, 70, 0.12, 0.4, { type: 'square', wet: 0.5 }); this.s.tone(520, 300, 0.1, 0.2, { at: 0.12, type: 'triangle', wet: 0.6 }); this.s.tone(660, 660, 0.9, 0.12, { at: 0.24, wet: 0.9 }); this.s.tone(990, 990, 0.9, 0.08, { at: 0.34, wet: 0.9 }); }
  /** Something heavy, going over iron at a distance: `f` picks which. */ clank(f = 220, v = 0.3) { this.s.tone(f, f * 0.6, 0.18, v, { type: 'square', wet: 0.5 }); this.s.tone(f * 3.1, f * 2.9, 0.5, v * 0.3, { type: 'triangle', wet: 0.8 }); }
  hiss(secs = 1.2, v = 0.25) { this.s.air(5200, 2600, secs, v, { q: 0.5, soft: 0.05, wet: 0.5 }); }
  /** All of it, trying to stop. */ shriek(secs: number) { for (const [f, v] of [[2093, 0.045], [2217, 0.045], [3136, 0.03], [1480, 0.05]] as const) this.s.tone(f, f * 0.55, secs, v, { type: 'sawtooth', soft: 0.4, wobble: 60, hz: 13, wet: 0.9 }); this.s.tone(60, 24, secs, 0.5, { type: 'sawtooth', soft: 0.3, wet: 0.5 }); this.s.air(3600, 500, secs, 0.5, { q: 0.6, soft: 0.3, wet: 0.7 }); }
  tune() { for (const [i, n] of [67, 72, 76, 74, 72, 79, 76].entries()) this.s.tone(440 * 2 ** ((n - 69) / 12), 440 * 2 ** ((n - 69) / 12), 0.9, 0.09, { at: i * 0.24, type: 'triangle', wet: 0.9 }); }
  dispose() { this.rig?.stop(); this.rig = null; this.s.dispose(); }
}
