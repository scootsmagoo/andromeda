import type { Audio } from '../../audio';
import { GiftSound } from '../../strange/gifts-sound';

/** What the Maw sounds like: a hum that goes down with the ship, the fire going by, and everybody else's radio getting quicker and higher. */
export class MawSound {
  readonly s: GiftSound; private rig: { stop(): void; low: OscillatorNode; five: OscillatorNode; hum: GainNode; roar: GainNode; cut: BiquadFilterNode; wail: OscillatorNode; cry: GainNode } | null = null; private next = 0;
  constructor(private audio: Audio) { this.s = new GiftSound(audio); }
  private start() {
    const d = this.audio.desk; if (!d || this.rig) return; const c = d.ctx, osc = (t: OscillatorType, f: number, to: AudioNode) => { const o = c.createOscillator(); o.type = t; o.frequency.value = f; o.connect(to); o.start(); return o; }, gain = (v: number, to: AudioNode) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const hum = gain(0, d.out), roar = gain(0, d.out), cry = gain(0, d.hall), soft = c.createBiquadFilter(), cut = c.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 240; soft.connect(hum); cut.type = 'bandpass'; cut.frequency.value = 300; cut.Q.value = 0.6; cut.connect(roar);
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), x = b.getChannelData(0); let q = 0; for (let i = 0; i < x.length; i++) x[i] = q = q * 0.86 + (Math.random() * 2 - 1) * 0.3; const n = c.createBufferSource(); n.buffer = b; n.loop = true; n.connect(cut); n.start();
    const low = osc('sawtooth', 55, soft), five = osc('triangle', 82.5, soft), wail = osc('sine', 220, cry), all = [low, five, wail, n]; this.rig = { low, five, hum, roar, cut, wail, cry, stop: () => { for (const o of all) { try { o.stop(); } catch { /* Done already. */ } o.disconnect(); } for (const g of [hum, roar, cry, soft, cut]) g.disconnect(); } };
  }
  /** `deep` 0 far off to 1 at the edge, `fire` how near the fire is, `speed` 0 to 1, `rate` how many seconds go by outside for one here. */
  update(time: number, deep: number, fire: number, speed: number, rate: number) {
    this.start(); const r = this.rig, d = this.audio.desk; if (!r || !d) return; const t = d.ctx.currentTime, to = (p: AudioParam, v: number, k = 0.15) => p.setTargetAtTime(v, t, k);
    to(r.hum.gain, 0.03 + 0.24 * deep); to(r.low.frequency, 62 - 30 * deep, 0.3); to(r.five.frequency, 93 - 46.5 * deep + Math.sin(time * 0.7) * 0.6, 0.3); to(r.roar.gain, 0.32 * fire + 0.05 * speed); to(r.cut.frequency, 220 + 900 * fire * speed + 500 * speed); to(r.cry.gain, 0.05 * deep * deep); to(r.wail.frequency, 180 + 60 * Math.sin(time * 0.23) + 900 * deep ** 3, 0.4);
    // Somebody talking, a long way out. The further down one is, the faster they do it.
    if (deep > 0.08 && time > this.next) { const k = Math.min(6, 1 + Math.log(rate) * 0.32), f = 330 * k, n = 3 + Math.floor(Math.random() * 5); for (let i = 0; i < n; i++) this.s.tone(f * (0.8 + Math.random() * 0.7), f * (0.8 + Math.random() * 0.7), 0.13 / k, 0.022, { at: (i * 0.16) / k, type: 'square', wet: 0.5 }); this.next = time + (1.1 + Math.random() * 2) / k; }
  }
  dispose() { this.rig?.stop(); this.rig = null; this.s.dispose(); }
}
