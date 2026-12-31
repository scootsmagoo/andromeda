import type { Audio } from '../../audio';

type Desk = NonNullable<Audio['desk']>;
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
/** Sixteen bars of a slow waltz in G: what the bass does, the chord over it, and a tune. Midi. 0 is a rest. */
const BASS = [43, 47, 40, 45, 48, 43, 45, 38, 43, 47, 40, 45, 48, 42, 43, 43], CHORD = [[59, 62], [59, 62], [59, 64], [60, 64], [60, 64], [59, 62], [61, 67], [60, 66], [59, 62], [59, 66], [59, 64], [60, 64], [60, 63], [60, 62], [59, 62], [59, 62]];
const TUNE = [[74, 0, 71], [74, 0, 78], [79, 0, 76], [72, 0, 0], [76, 0, 79], [74, 0, 71], [73, 0, 76], [74, 0, 0], [74, 0, 71], [78, 0, 74], [79, 83, 81], [79, 76, 72], [75, 0, 79], [78, 0, 81], [79, 0, 0], [0, 0, 0]];
/** How each floor would play it: wave, how high, how long, how loud. Green box, rose reed, yellow glass, blue bell, amber piano, violet whistle. */
const VOICE = [['triangle', 0, 1.1, 0.05], ['sine', -12, 1.6, 0.06], ['sine', 12, 0.9, 0.032], ['sine', 0, 2.4, 0.045], ['triangle', 0, 1.5, 0.06], ['square', 12, 0.5, 0.009]] as const;

/** The noises of the house, and its one tune, which gets another player for every floor that can be got to. */
export class HouseSound {
  private bus: GainNode | null = null; private wet: GainNode | null = null; private d: Desk | null = null; private noise: AudioBuffer | null = null; private water: { g: GainNode; s: AudioBufferSourceNode } | null = null; private wind: { g: GainNode; s: AudioBufferSourceNode } | null = null; private at = 0; private bar = 0; private tick = 0; private tock = false;
  constructor(private audio: Audio) {}
  private open(): Desk | null {
    if (this.d) return this.d; const d = this.audio.desk; if (!d) return null; this.d = d; const c = d.ctx; this.bus = c.createGain(); this.bus.gain.value = 0.8; this.bus.connect(d.out); this.wet = c.createGain(); this.wet.gain.value = 0.45; this.wet.connect(d.hall);
    const b = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), x = b.getChannelData(0); let s = 0; for (let i = 0; i < x.length; i++) { s = (s + 0.05 * (Math.random() * 2 - 1)) / 1.05; x[i] = s * 3; }
    const loop = (f: number, q: number) => { const n = c.createBufferSource(); n.buffer = b; n.loop = true; const w = c.createBiquadFilter(); w.type = 'bandpass'; w.frequency.value = f; w.Q.value = q; const g = c.createGain(); g.gain.value = 0; n.connect(w).connect(g); g.connect(this.bus!); g.connect(this.wet!); n.start(); return { g, s: n }; }; this.water = loop(1500, 0.5); this.wind = loop(260, 0.8); return d;
  }
  private note(f: number, t: number, long: number, k: number, wave: OscillatorType = 'sine', bend = 0) { const d = this.d; if (!d || !this.bus || !this.wet) return; const c = d.ctx, o = c.createOscillator(), g = c.createGain(); o.type = wave; o.frequency.setValueAtTime(f, t); if (bend) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * bend), t + long); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(k, 0.0002), t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + long); o.connect(g); g.connect(this.bus); g.connect(this.wet); o.start(t); o.stop(t + long + 0.05); o.onended = () => { o.disconnect(); g.disconnect(); }; }
  private puff(t: number, long: number, k: number, f0: number, f1: number, type: BiquadFilterType = 'lowpass') { const d = this.d; if (!d || !this.bus || !this.wet || !this.noise) return; const c = d.ctx, n = c.createBufferSource(), w = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.noise; n.loop = true; w.type = type; w.frequency.setValueAtTime(f0, t); w.frequency.exponentialRampToValueAtTime(f1, t + long); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(k, t + Math.min(0.03, long * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + long); n.connect(w).connect(g); g.connect(this.bus); g.connect(this.wet); n.start(t, Math.random()); n.stop(t + long + 0.05); n.onended = () => { n.disconnect(); w.disconnect(); g.disconnect(); }; }
  /** `voices` who can play; `lead` who has the tune; `water` and `wind` 0 to 1; `ticks` once there is a clock. */
  update(dt: number, o: { voices: number; lead: number; water: number; wind: number; ticks: boolean; loud: number }) {
    const d = this.open(); if (!d) return; const c = d.ctx, now = c.currentTime; this.water!.g.gain.setTargetAtTime(o.water * 0.28, now, 0.2); this.wind!.g.gain.setTargetAtTime(o.wind * 0.3, now, 0.6);
    if (o.ticks && (this.tick -= dt) < 0) { this.tick = 1; this.tock = !this.tock; this.note(this.tock ? 1250 : 940, now, 0.05, 0.02, 'square'); }
    const beat = 0.56; if (this.at < now) { this.at = now + 0.1; } if (this.at > now + 0.6) return; const n = this.bar % 16, t = this.at, pass = Math.floor(this.bar / 16) % 3, k = o.loud; this.bar++; this.at += beat * 3; if (k < 0.02) return;
    // Bass and chords come in with the second floor and the third. Once in three rounds everybody rests but the box.
    const play = (i: number, m: number, s: number, l = 1) => { const [w, up, long, v] = VOICE[i]!; this.note(hz(m + up), s, long * l, v * k, w); if (i === 3) this.note(hz(m + up) * 2.76, s, 0.7, v * k * 0.25); if (i === 4) this.note(hz(m + up) * 2, s, 0.5, v * k * 0.3); if (i === 0) this.note(hz(m + up) * 4, s, 0.25, v * k * 0.25); };
    TUNE[n]!.forEach((m, i) => { if (!m) return; const s = t + i * beat + Math.random() * 0.012; play(pass === 2 ? 0 : o.lead, m, s); if (o.voices > 5 && pass === 1) play((o.lead + 2) % 6, m, s); }); if (o.voices > 1 && pass < 2) this.note(hz(BASS[n]!), t, 1.5, 0.07 * k, 'triangle'); if (o.voices > 2 && pass < 2) for (const i of [1, 2]) for (const m of CHORD[n]!) this.note(hz(m), t + i * beat, 0.4, 0.016 * k, 'triangle');
  }
  /** One-off noises. `far` 0 close by to 1 across the house. */
  hit(what: 'cord' | 'thump' | 'carpet' | 'door' | 'gong' | 'strike' | 'chink' | 'fall' | 'keys' | 'splash' | 'meow' | 'lamp', far = 0) {
    const d = this.open(); if (!d) return; const t = d.ctx.currentTime + 0.01, k = 1 - far * 0.7;
    if (what === 'cord') { this.puff(t, 0.12, 0.2, 2400, 900, 'bandpass'); for (const [f, l] of [[1480, 1.6], [2230, 1.1], [3700, 0.6]] as const) this.note(f, t + 0.1, l, 0.06); for (const f of [1480, 2230]) this.note(f, t + 0.32, 0.9, 0.035); }
    if (what === 'thump') { this.note(92, t, 0.5, 0.5 * k, 'sine', 0.4); this.puff(t, 0.35, 0.5 * k, 700, 90); this.puff(t + 0.05, 0.7, 0.12 * k, 2600, 300); }
    if (what === 'fall') this.puff(t, 1.6, 0.12 * k, 300, 1300, 'bandpass'); if (what === 'carpet') { this.puff(t, 3.6, 0.35, 420, 160); for (let i = 0; i < 16; i++) this.puff(t + i * 0.22, 0.14, 0.13, 500, 120); }
    if (what === 'door') { this.note(130, t, 0.18, 0.12, 'triangle', 0.7); this.puff(t, 0.5, 0.12, 900, 200); } if (what === 'chink') for (const f of [2100, 3150, 4400]) this.note(f, t + Math.random() * 0.05, 0.5, 0.03 * k); if (what === 'splash') this.puff(t, 0.5, 0.2 * k, 3000, 700, 'bandpass');
    if (what === 'gong') for (const [f, l, v] of [[74, 7, 0.4], [111.5, 6, 0.26], [173, 5, 0.18], [241, 4, 0.12], [388, 2.6, 0.07], [597, 1.6, 0.05]] as const) this.note(f, t, l, v, 'sine', 0.992);
    if (what === 'strike') for (let i = 0; i < 12; i++) for (const [f, l, v] of [[196, 2.2, 0.16], [392, 1.6, 0.08], [541, 1.1, 0.05], [784, 0.7, 0.03]] as const) this.note(f, t + i * 0.62, l, v);
    if (what === 'keys') for (let i = 0; i < 22; i++) { const m = 31 + Math.floor(Math.random() * 55); this.note(hz(m), t + Math.random() * 0.12, 1.8, 0.03 * k, 'triangle'); }
    if (what === 'meow') { this.note(620, t, 0.42, 0.05, 'triangle', 0.62); this.note(1240, t, 0.36, 0.018, 'sine', 0.6); } if (what === 'lamp') [55, 62, 67, 71, 74, 79, 83, 86].forEach((m, i) => this.note(hz(m), t + i * 0.09, 3.5 - i * 0.2, 0.05, 'triangle'));
  }
  dispose() { for (const q of [this.water, this.wind]) if (q) { try { q.s.stop(); } catch { /* already */ } q.s.disconnect(); q.g.disconnect(); } const b = this.bus, w = this.wet; if (b && this.d) b.gain.setTargetAtTime(0, this.d.ctx.currentTime, 0.08); if (b || w) setTimeout(() => { b?.disconnect(); w?.disconnect(); }, 400); this.bus = this.wet = null; this.d = null; this.water = this.wind = null; this.noise = null; }
}
