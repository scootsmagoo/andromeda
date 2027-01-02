import type { StrangeCtx } from '../kit';
import type { WorldId } from './plan';

/** What each world sounds like when nobody is saying anything: how much wind, how high it whistles, and the notes that go with it. */
const AIR: Record<WorldId | 'within', readonly [wind: number, hz: number, notes: readonly number[]]> = {
  step: [0.05, 700, [67, 69, 72, 74, 79]], pond: [0.07, 420, [62, 65, 69, 72, 76]], winder: [0.025, 1500, [72, 76, 79, 83, 84]], snow: [0.05, 1100, [64, 67, 71, 74, 76]], storm: [0.3, 320, [50, 53, 57]], desert: [0.075, 900, [61, 62, 66, 69, 73]], mountain: [0.13, 620, [60, 67, 72, 74]],
  city: [0.03, 1000, [65, 69, 72, 76]], ring: [0.06, 560, [57, 60, 64, 67, 71]], hollow: [0.04, 260, [58, 61, 65, 70]], unripe: [0.03, 1300, [69, 71, 73, 76, 78]], bruise: [0.06, 210, [49, 52, 55]], fresh: [0.05, 800, [60, 64, 67, 71, 74, 79]], within: [0.018, 180, [58, 61, 65, 68, 70, 77]],
};
/** The orchard's own noise: air through leaves, a low hum that is the sap going up, and a note now and then. Silent, and quite safe, with no desk to play it on. */
export class Hum {
  private n: { stop(): void }[] = []; private wind: GainNode | null = null; private tone: BiquadFilterNode | null = null; private sap: GainNode | null = null; private nodes: AudioNode[] = []; private t = 3;
  private wake(c: StrangeCtx) {
    const d = c.audio.desk; if (!d) return; const { ctx, out } = d, b = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), x = b.getChannelData(0); let l = 0; for (let i = 0; i < x.length; i++) { l = l * 0.97 + (Math.random() * 2 - 1) * 0.1; x[i] = l * Math.min(1, i / 4000, (x.length - i) / 4000); }
    const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; const f = this.tone = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.7; const g = this.wind = ctx.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(out); s.start();
    const h = this.sap = ctx.createGain(); h.gain.value = 0; h.connect(out); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; lp.connect(h); for (const hz of [49, 49.3, 73.5, 98.2]) { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz; o.connect(lp); o.start(); this.n.push(o); this.nodes.push(o); } this.n.push(s); this.nodes.push(s, f, g, h, lp);
  }
  update(dt: number, c: StrangeCtx, on: keyof typeof AIR, moving: number) {
    if (!this.wind) this.wake(c); const a = AIR[on], d = c.audio.desk; if (this.wind && d) { const t = d.ctx.currentTime; this.wind.gain.setTargetAtTime((a[0] + 0.22 * moving) * (0.8 + 0.3 * Math.sin(c.time * 0.37)), t, 0.6); this.tone!.frequency.setTargetAtTime(a[1] * (1 + 0.8 * moving), t, 0.5); this.sap!.gain.setTargetAtTime(on === 'within' ? 0.05 : 0.026, t, 1.5); }
    if ((this.t -= dt) < 0) { this.t = 2.2 + Math.random() * 6; const n = a[2], k = Math.floor(Math.random() * n.length); c.audio.chime(n[k]!, 0.3, 1.6, Math.random() - 0.5); if (Math.random() < 0.35) c.audio.chime(n[(k + 2) % n.length]!, 0.16, 1.6, Math.random() - 0.5); }
  }
  dispose() { for (const o of this.n) try { o.stop(); } catch { /* it had not begun */ } for (const n of this.nodes) n.disconnect(); this.n = []; this.nodes = []; this.wind = this.sap = null; this.tone = null; }
}
