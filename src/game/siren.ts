import type { Vector3 } from 'three';
import type { HullStyle } from '../universe/civ';
import type { Audio } from './audio';
import { clamp } from '../core/math';

/** How each house asks people to get out of the way: the pitch at a moment, the second voice against the first, and what makes the noise. `hurry` is for when they can see whoever it is. */
const SONG: Record<HullStyle, { a: OscillatorType; b: OscillatorType; two: number; cut: number; v: number; f(t: number, hurry: boolean): number; throb?(t: number): number }> = {
  // Two notes on a pair of horns, a fourth apart.
  brass: { a: 'sawtooth', b: 'sawtooth', two: 1.004, cut: 1700, v: 1, f: (t, h) => ((t / (h ? 0.32 : 0.62)) % 1 < 0.5 ? 440 : 587) },
  clean: { a: 'square', b: 'sawtooth', two: 0.997, cut: 2600, v: 0.72, f: (t, h) => { const p = (t * (h ? 3.1 : 0.27)) % 1; return h ? 720 + 760 * (1 - p) : 610 + 850 * (0.5 - 0.5 * Math.cos(p * 6.2832)); } },
  // Somebody is turning a handle.
  patched: { a: 'sawtooth', b: 'square', two: 1.19, cut: 1150, v: 1, f: (t, h) => { const p = (t * (h ? 0.55 : 0.2)) % 1; return 260 + 480 * (p < 0.4 ? 1 - Math.exp(-p * 9) : Math.exp(-(p - 0.4) * 3.4) * 0.97) + 7 * Math.sin(t * 41); } },
  crystal: { a: 'sine', b: 'sine', two: 1.498, cut: 5000, v: 1.5, f: (t, h) => { const n = [0, 7, 3, 10], p = t * (h ? 4.4 : 1.7); return 554 * 2 ** (n[Math.floor(p) % 4]! / 12); }, throb: (t) => 0.6 + 0.4 * Math.sin(t * 25) },
  organic: { a: 'triangle', b: 'sine', two: 2.01, cut: 2300, v: 1.35, f: (t, h) => 480 + 210 * Math.sin(t * (h ? 9 : 2.3)) + 55 * Math.sin(t * (h ? 34 : 21)), throb: (t) => 0.75 + 0.25 * Math.sin(t * 13) },
  // One voice, very sure of itself, climbing.
  iron: { a: 'sawtooth', b: 'sawtooth', two: 0.5, cut: 1300, v: 1.1, f: (t, h) => { const p = (t * (h ? 0.9 : 0.4)) % 1; return 190 + 330 * Math.min(1, p * 1.5); } },
};
interface Voice { a: OscillatorNode; b: OscillatorNode; cut: BiquadFilterNode; g: GainNode; pan: StereoPannerNode; send: GainNode }
export interface Wail { at: Vector3; vel: Vector3; seed: number; hurry: boolean }
const MOST = 3, FAR = 420, SOUND = 340;

/** Sirens, for as long as they go on. Planet axes. The three nearest are heard, and as they go by they drop. */
export class Sirens {
  private voices: Voice[] = [];
  private t = 0;
  constructor(private audio: Audio, private style: HullStyle) {}

  private make(): Voice | null {
    const d = this.audio.desk;
    if (!d) return null;
    const { ctx } = d, S = SONG[this.style], a = ctx.createOscillator(), b = ctx.createOscillator(), cut = ctx.createBiquadFilter(), g = ctx.createGain(), pan = ctx.createStereoPanner(), send = ctx.createGain();
    a.type = S.a; b.type = S.b; cut.type = 'lowpass'; cut.Q.value = 1.2; g.gain.value = 0; send.gain.value = 0.35;
    a.connect(cut); b.connect(cut); cut.connect(g).connect(pan).connect(d.out); pan.connect(send).connect(d.hall);
    a.start(); b.start();
    return { a, b, cut, g, pan, send };
  }
  /** `list` nearest first. `ear` and its velocity, and what is to the right of it. */
  update(dt: number, list: readonly Wail[], ear: Vector3, vel: Vector3, right: Vector3, muffled: number) {
    this.t += dt;
    const n = Math.min(MOST, list.length), d = this.audio.desk;
    if (!d) return;
    while (this.voices.length > n) this.stop(this.voices.pop()!);
    const S = SONG[this.style], now = d.ctx.currentTime;
    for (let i = 0; i < n; i++) {
      const w = list[i]!, x = w.at.x - ear.x, y = w.at.y - ear.y, z = w.at.z - ear.z, far = Math.hypot(x, y, z) || 1;
      if (far > FAR) { const v = this.voices[i]; if (v) v.g.gain.setTargetAtTime(0, now, 0.1); continue; }
      const v = (this.voices[i] ??= this.make()!);
      if (!v) return;
      const away = ((w.vel.x - vel.x) * x + (w.vel.y - vel.y) * y + (w.vel.z - vel.z) * z) / far, t = this.t + w.seed * 7, f = (S.f(t, w.hurry) * (1 + ((w.seed * 13) % 1) * 0.05) * SOUND) / (SOUND + clamp(away, -110, 160)), near = Math.min(1, 11 / (far + 5)) * (1 - far / FAR);
      v.a.frequency.setTargetAtTime(f, now, 0.012); v.b.frequency.setTargetAtTime(f * S.two, now, 0.012);
      v.cut.frequency.setTargetAtTime(S.cut * (0.28 + 0.72 * Math.exp(-far / 130)) * (1 - 0.6 * muffled), now, 0.05);
      v.g.gain.setTargetAtTime(0.062 * S.v * near ** 0.8 * (S.throb?.(t) ?? 1) * (1 - 0.45 * muffled), now, 0.03);
      v.pan.pan.setTargetAtTime(clamp(((x * right.x + y * right.y + z * right.z) / far) * 0.8 * Math.min(1, far / 8), -0.8, 0.8), now, 0.05);
      v.send.gain.setTargetAtTime(0.15 + 0.5 * Math.min(1, far / 200), now, 0.1);
    }
  }
  private stop(v: Voice) {
    const d = this.audio.desk, t = d?.ctx.currentTime ?? 0;
    v.g.gain.setTargetAtTime(0, t, 0.06); v.a.stop(t + 0.4); v.b.stop(t + 0.4); v.a.onended = () => { v.pan.disconnect(); v.send.disconnect(); };
  }
  /** Not a sound. */
  hush() { for (const v of this.voices.splice(0)) this.stop(v); }
}
