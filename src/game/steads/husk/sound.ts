import { clamp } from '../../../core/math';
import type { Audio } from '../../audio';

/** What a base does when nobody is in it. Half of every one of these tales is told by ear, and all of them can be finished with the sound off. */
type Kind = 'tap' | 'chain' | 'sob' | 'voice' | 'bell' | 'organ' | 'cloth' | 'knock' | 'purr' | 'zap';
export class HuskSound {
  private made: { ctx: BaseAudioContext; out: AudioNode; hall: AudioNode; live: AudioNode[]; hum: GainNode; humF: BiquadFilterNode; wind: GainNode; hiss: GainNode; pipe: GainNode } | null = null; private off = false; private creak = 4; private noise: AudioBuffer | null = null;
  private owed = 0; private last = 0; private walked = 0; private tail = 0;
  constructor(private audio: Audio) {}
  private get desk() {
    if (this.off) return null; if (this.made) return this.made; const d = this.audio.desk; if (!d) return null;
    const { ctx, out, hall } = d, live: AudioNode[] = [], G = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; live.push(g); return g; }, osc = (f: number, t: OscillatorType, to: AudioNode, v: number) => { const o = ctx.createOscillator(), g = G(v); o.type = t; o.frequency.value = f; o.connect(g).connect(to); o.start(); live.push(o); };
    const B = (this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)), x = B.getChannelData(0); let b = 0; for (let i = 0; i < x.length; i++) { b = b * 0.97 + (Math.random() * 2 - 1) * 0.09; x[i] = b; }
    const loop = (to: AudioNode, rate: number) => { const s = ctx.createBufferSource(); s.buffer = B; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(); live.push(s); }, filt = (type: BiquadFilterType, f: number, q = 0.7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; live.push(n); return n; };
    const hum = G(), humF = filt('lowpass', 420); osc(50, 'triangle', humF, 0.6); osc(100.3, 'sawtooth', humF, 0.16); osc(149.2, 'sine', humF, 0.12); humF.connect(hum).connect(out); hum.connect(hall);
    const wind = G(), wf = filt('bandpass', 190, 1.4); loop(wf, 0.5); wf.connect(wind).connect(hall); wind.connect(out); const hiss = G(), hf = filt('bandpass', 2400, 0.6); loop(hf, 2); hf.connect(hiss).connect(out); const pipe = G(); osc(220, 'sine', pipe, 0.5); osc(440.6, 'sine', pipe, 0.14); osc(219.2, 'sine', pipe, 0.35); pipe.connect(out); pipe.connect(hall);
    return (this.made = { ctx, out, hall, live, hum, humF, wind, hiss, pipe });
  }
  /** Every frame: how much machinery is running near, how much dark there is, a leak, and how near the one cold pipe is. */
  update(dt: number, hum: number, dark: number, leak = 0, pipe = 0) {
    const d = this.desk; if (d) { const t = d.ctx.currentTime; d.hum.gain.setTargetAtTime(0.055 * hum, t, 0.5); d.humF.frequency.setTargetAtTime(160 + 380 * hum, t, 0.8); d.wind.gain.setTargetAtTime(0.05 + 0.16 * dark, t, 1.5); d.hiss.gain.setTargetAtTime(0.1 * leak, t, 0.2); d.pipe.gain.setTargetAtTime(0.06 * pipe, t, 0.3); }
    if ((this.creak -= dt) < 0) { this.creak = 5 + Math.random() * 14; const k = Math.random(), p = Math.random() * 1.6 - 0.8; if (k < 0.4) this.audio.groan(0.12 + 0.3 * dark * Math.random()); else if (k < 0.62) this.tap(3 + Math.floor(Math.random() * 4), 0.35, p); else if (k < 0.8) this.make('knock', 0.25, p); else this.make('chain', 0.05, p); }
  }
  /** Somebody walking about behind whoever is listening, who stops when they do. Nearly. `speed` is theirs, `near` 0 for not there at all. */
  steps(dt: number, speed: number, near: number, late = 0.33) {
    if (speed > 0.6) { this.walked += dt; this.tail = this.walked > 2.2 ? 0.75 : 0; } else { this.walked = Math.max(0, this.walked - dt * 4); this.tail -= dt; } const on = near > 0 && (speed > 0.6 ? this.walked > 0.9 : this.tail > 0); if (!on) { this.owed = 0; return false; }
    this.owed += dt; if (this.owed > (speed > 0.6 ? 0.56 : 0.44)) { this.owed = 0; this.last ^= 1; this.foot(0.1 * near, this.last ? 0.35 : 0.15, late); return true; } return false;
  }
  foot(v: number, pan = 0, at = 0) { this.tone(88, at, 0.11, v, pan, 'sine', 0.55); this.burst(at, 0.05, v * 0.7, 900, 1.2, pan); }
  tap(n: number, v: number, pan = 0) { for (let i = 0; i < n; i++) { const f = 900 + Math.random() * 300; this.tone(f, i * (0.13 + Math.random() * 0.09), 0.25, 0.018 * v * (1 - i / (n + 2)), pan, 'triangle', 0.97); } }
  tone(f: number, at: number, long: number, vol: number, pan = 0, kind: OscillatorType = 'sine', bend = 1, soft = 0.008) {
    const d = this.desk; if (!d || vol < 1e-4) return; const t = d.ctx.currentTime + at, o = d.ctx.createOscillator(), g = d.ctx.createGain(), p = d.ctx.createStereoPanner(); o.type = kind; o.frequency.setValueAtTime(f, t); if (bend !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * bend), t + long); p.pan.value = clamp(pan, -1, 1); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + soft); g.gain.exponentialRampToValueAtTime(0.0001, t + long); o.connect(g).connect(p); p.connect(d.out); p.connect(d.hall); o.start(t); o.stop(t + long + 0.05); o.onended = () => { o.disconnect(); g.disconnect(); p.disconnect(); };
  }
  private burst(at: number, long: number, vol: number, f: number, q: number, pan = 0, to = f) { const d = this.desk; if (!d || !this.noise) return; const t = d.ctx.currentTime + at, s = d.ctx.createBufferSource(), n = d.ctx.createBiquadFilter(), g = d.ctx.createGain(), p = d.ctx.createStereoPanner(); s.buffer = this.noise; s.playbackRate.value = 2; n.type = 'bandpass'; n.Q.value = q; n.frequency.setValueAtTime(f, t); n.frequency.exponentialRampToValueAtTime(to, t + long); p.pan.value = pan; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * 6, t + Math.min(0.02, long / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + long); s.connect(n).connect(g).connect(p); p.connect(d.out); p.connect(d.hall); s.start(t, Math.random()); s.stop(t + long + 0.05); s.onended = () => { s.disconnect(); n.disconnect(); g.disconnect(); p.disconnect(); }; }
  make(k: Kind, v = 1, pan = 0) {
    const R = Math.random; if (v < 0.01) return;
    if (k === 'tap') this.tap(5, v, pan); else if (k === 'knock') for (let i = 0; i < 3; i++) { this.tone(130, i * 0.34, 0.2, 0.16 * v, pan, 'sine', 0.6); this.burst(i * 0.34, 0.05, 0.1 * v, 500, 1, pan); }
    else if (k === 'chain') for (let i = 0; i < 13; i++) this.tone(1500 + R() * 2200, i * 0.07 + R() * 0.05, 0.12, 0.022 * v, pan, 'triangle', 0.9);
    else if (k === 'sob') for (let i = 0; i < 3; i++) { const f = 420 + 40 * i; this.tone(f, i * 1.1, 1, 0.05 * v, pan, 'sine', 0.8, 0.3); this.tone(f * 1.5, i * 1.1 + 0.1, 0.8, 0.014 * v, pan, 'sine', 0.78, 0.3); }
    else if (k === 'voice') { const f = 95 + R() * 25; for (let i = 0; i < 7; i++) { this.tone(f * (0.9 + R() * 0.35), i * 0.15, 0.14, 0.05 * v, pan, 'sawtooth', 0.95, 0.02); this.burst(i * 0.15, 0.1, 0.035 * v, [600, 900, 1400, 2100][i % 4]!, 5, pan); } }
    else if (k === 'bell') for (const [f, a, l] of [[1244, 0.1, 3], [2489, 0.05, 2], [3322, 0.03, 1.4], [622, 0.03, 2.2]] as const) this.tone(f, 0, l, a * v, pan);
    else if (k === 'organ') for (const [i, n] of [0, 3, 6, 9].entries()) this.tone(110 * 2 ** (n / 12), i * 0.05, 2.6, 0.045 * v, pan, 'sawtooth', 0.99, 0.15);
    else if (k === 'cloth') this.burst(0, 1.6, 0.05 * v, 500, 0.8, pan, 1500); else if (k === 'purr') for (let i = 0; i < 24; i++) this.tone(54 + (i % 2) * 6, i * 0.055, 0.06, 0.07 * v, pan, 'triangle');
    else { this.burst(0, 0.07, 0.25 * v, 3000, 0.7, pan); this.tone(60, 0, 0.1, 0.1 * v, pan, 'square'); }
  }
  /** Notes, as numbers of semitones over A. */
  play(notes: readonly number[], v: number, gap = 0.42, pan = 0) { notes.forEach((n, i) => { const f = 220 * 2 ** (n / 12); this.tone(f, i * gap, gap * 1.5, 0.05 * v, pan, 'triangle', 1, 0.02); this.tone(f * 2.003, i * gap, gap, 0.012 * v, pan); }); }
  dispose() { this.off = true; const d = this.made; if (!d) return; this.made = null; for (const g of [d.hum, d.wind, d.hiss, d.pipe]) g.gain.setTargetAtTime(0, d.ctx.currentTime, 0.08); setTimeout(() => { for (const n of d.live) { if (n instanceof OscillatorNode || n instanceof AudioBufferSourceNode) n.stop(); n.disconnect(); } }, 400); }
}
