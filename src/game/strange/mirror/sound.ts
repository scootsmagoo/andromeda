import type { Audio } from '../../audio';

/** What the Other Side sounds like: two chords that are the same chord, one of them a shade late and a shade flat. Everything works with no sound at all. */
export class MirrorSound {
  private made: { ctx: BaseAudioContext; out: AudioNode; hall: AudioNode; live: AudioNode[]; pads: { gain: GainNode; oscs: OscillatorNode[] }[]; beam: GainNode; beat: number } | null = null;
  private off = false;
  constructor(private audio: Audio) {}
  private get desk() {
    if (this.off) return null; if (this.made) return this.made;
    const d = this.audio.desk; if (!d) return null;
    const { ctx, out, hall } = d, live: AudioNode[] = [], pads = [0.55, -0.55].map((pan, side) => {
      const gain = ctx.createGain(), low = ctx.createBiquadFilter(), p = ctx.createStereoPanner(); gain.gain.value = 0; low.type = 'lowpass'; low.frequency.value = side ? 900 : 520; p.pan.value = pan; gain.connect(low).connect(p).connect(hall); p.connect(out); live.push(gain, low, p);
      const oscs = [55, 82.41, 164.81, side ? 220 : 207.65, 329.63].map((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = i < 2 ? 'triangle' : 'sine'; o.frequency.value = f * (side ? 0.9955 : 1); g.gain.value = [0.5, 0.3, 0.16, 0.1, 0.06][i]!; o.connect(g).connect(gain); o.start(); live.push(o, g); return o; });
      return { gain, oscs };
    });
    const beam = ctx.createGain(), bo = ctx.createOscillator(), b2 = ctx.createOscillator(); beam.gain.value = 0; bo.frequency.value = 415.3; b2.frequency.value = 418; bo.connect(beam); b2.connect(beam); beam.connect(hall); bo.start(); b2.start(); live.push(beam, bo, b2);
    return (this.made = { ctx, out, hall, live, pads, beam, beat: 0 });
  }
  /** Every frame: which side of things the player is nearer, 0 to 1, how uneasy it is, and how much beam there is about. */
  update(near: number, uneasy: number, beam: number) {
    const d = this.desk; if (!d) return; const t = d.ctx.currentTime;
    d.pads[0]!.gain.gain.setTargetAtTime(0.042, t, 1.5); d.pads[1]!.gain.gain.setTargetAtTime(0.022 + 0.03 * near, t, 0.8); d.beam.gain.setTargetAtTime(0.008 * beam, t, 0.3);
    d.pads[1]!.oscs[3]!.frequency.setTargetAtTime((uneasy > 0.5 ? 233.08 : 220) * 0.9955, t, 1.2);
  }
  private tone(f: number, at: number, long: number, vol: number, pan: number, kind: OscillatorType = 'sine', bend = 1) {
    const d = this.desk; if (!d) return; const t = d.ctx.currentTime + at, o = d.ctx.createOscillator(), g = d.ctx.createGain(), p = d.ctx.createStereoPanner();
    o.type = kind; o.frequency.setValueAtTime(f, t); if (bend !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * bend), t + long); p.pan.value = pan; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    o.connect(g).connect(p); p.connect(d.out); p.connect(d.hall); o.start(t); o.stop(t + long + 0.05); o.onended = () => { o.disconnect(); g.disconnect(); p.disconnect(); };
  }
  /** Its feet, a moment after the player's. */
  step(k: number) { this.tone(150, 0.05, 0.08, 0.05 * k, -0.5, 'sine', 0.5); this.tone(2100, 0.05, 0.03, 0.006 * k, -0.5, 'triangle', 0.7); }
  touch() { for (const [i, f] of [659.25, 987.77, 1318.5].entries()) { this.tone(f, i * 0.05, 2.2, 0.035, 0.4); this.tone(f * 0.9955, i * 0.05 + 0.07, 2.2, 0.035, -0.4); } }
  /** Something landing on the glass. */
  ping(k: number) { this.tone(1760 + Math.random() * 500, 0, 0.7, 0.04 * k, 0.2); this.tone(2637 * 0.9955, 0.04, 0.6, 0.03 * k, -0.2); }
  plate(mine: boolean) { this.tone(mine ? 329.63 : 328.1, 0, 0.9, 0.06, mine ? 0.5 : -0.5); this.tone(mine ? 493.88 : 491.7, 0.06, 0.9, 0.04, mine ? 0.5 : -0.5); }
  square(i: number) { const s = [0, 2, 4, 7, 9][i % 5]! + 12 * Math.floor(i / 5); this.tone(220 * 2 ** (s / 12), 0, 1.1, 0.05, 0.4); this.tone(219 * 2 ** (s / 12), 0.08, 1.1, 0.035, -0.4); }
  gate() { this.tone(110, 0, 2.6, 0.12, 0, 'triangle', 0.5); for (let i = 0; i < 6; i++) this.tone(440 * 2 ** ([0, 4, 7, 11, 14, 16][i]! / 12), 0.12 * i, 1.8, 0.03, i % 2 ? 0.6 : -0.6); }
  gong() { for (const [f, v, l] of [[98, 0.2, 5], [147.3, 0.12, 4.4], [233, 0.08, 3.6], [311, 0.05, 2.8], [421, 0.04, 2.2], [597, 0.025, 1.6]] as const) this.tone(f, 0, l, v, -0.5, 'sine', 0.985); }
  turn() { this.tone(520, 0, 0.3, 0.03, 0.4, 'triangle', 1.5); this.tone(780, 0.1, 0.25, 0.02, 0.4, 'triangle', 0.7); }
  splash() { this.tone(300, 0, 0.5, 0.05, -0.3, 'sine', 3.2); this.tone(900, 0.06, 0.4, 0.02, -0.3, 'sine', 0.4); }
  fall() { this.tone(500, 0, 1.4, 0.06, 0, 'sine', 0.2); }
  sink() { this.tone(180, 0, 2.2, 0.12, -0.3, 'sine', 0.35); this.splash(); }
  /** What it all comes to: the two chords the same at last. */
  home() { for (const [i, n] of [0, 7, 12, 16, 19, 24].entries()) { this.tone(110 * 2 ** (n / 12), i * 0.16, 5, 0.05, 0.5 - i * 0.2); this.tone(110 * 2 ** (n / 12), i * 0.16, 5, 0.05, -0.5 + i * 0.2); } }
  dispose() {
    this.off = true; const d = this.made; if (!d) return; this.made = null;
    for (const p of d.pads) p.gain.gain.setTargetAtTime(0, d.ctx.currentTime, 0.1);
    setTimeout(() => { for (const n of d.live) { if (n instanceof OscillatorNode) n.stop(); n.disconnect(); } }, 500);
  }
}
