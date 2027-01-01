import type { Audio } from '../../../audio';

/** The calls of the animals of poor worlds. On a world with no air there is nobody to hear them: only `ground` gets through, by way of the boots. */
type Shape = OscillatorType | 'noise';
/** One note: from and to in Hz (for noise, where it is loudest), when it begins, how it rises and how long it lasts, how loud, how much of it comes back off the hills, and a shake. */
type Note = readonly [Shape, number, number, number, number, number, number, number?, number?];
const N = (n: number, f: (i: number) => Note): Note[] => Array.from({ length: n }, (_, i) => f(i));
/** Seconds between calls, about: for the voices that are calls, and not something done. */
export const EVERY: Partial<Record<string, number>> = { dune: 21, drip: 11, rim: 15, canvas: 10, hollow: 17, pane: 12, murmur: 7, kettle: 13, skirl: 14, glassharp: 10, whale: 19, squelch: 9, glop: 12, rustle: 9, tink: 11, chirr: 9, croak: 13, bellows: 8, flutter: 7, grunt: 12 };
const CALLS: Record<string, readonly Note[]> = {
  // Sand.
  dune: [['sawtooth', 62, 48, 0, 0.5, 2.6, 0.16, 0.6, 0.03], ['noise', 260, 120, 0, 0.4, 2.4, 0.3, 0.3]], burst: [['noise', 900, 200, 0, 0.02, 1.1, 0.8, 0.3], ['sine', 90, 38, 0, 0.01, 0.5, 0.5]], splash: [['noise', 420, 120, 0, 0.01, 1.3, 0.8, 0.3], ['sine', 64, 30, 0, 0.005, 0.5, 0.6]],
  drip: N(4, (i) => ['sine', 820 + 190 * ((i * 3) % 4), 1500 + 210 * i, i * 0.37, 0.004, 0.07, 0.16, 0.7]), rim: [['sine', 1180, 1174, 0, 0.9, 3.2, 0.07, 1, 0.003], ['sine', 2371, 2360, 0.2, 1, 2.6, 0.025, 1]], sing: [['sine', 1567, 1560, 0, 0.3, 2.2, 0.09, 1, 0.003], ['sine', 2093, 2088, 0.3, 0.4, 2.2, 0.05, 1]],
  canvas: [['noise', 700, 320, 0, 0.005, 0.14, 0.6, 0.1], ['noise', 620, 260, 0.19, 0.005, 0.16, 0.45, 0.1], ['triangle', 510, 760, 0.45, 0.1, 0.5, 0.06, 0.7]], hollow: [['sine', 73, 69, 0, 0.5, 3, 0.3, 0.8], ['triangle', 146, 138, 0.1, 0.6, 2.4, 0.08, 0.8], ['noise', 180, 120, 0, 0.5, 2.6, 0.16, 0.4]], dig: N(6, (i) => ['noise', 480 - 30 * i, 200, i * 0.75, 0.08, 0.5, 0.5, 0.1]), well: [['noise', 1500, 500, 0, 0.05, 1.6, 0.35, 0.2], ...N(7, (i): Note => ['sine', 500 + 90 * ((i * 5) % 7), 1000 + 60 * i, 0.3 + i * 0.16, 0.004, 0.09, 0.14, 0.4])],
  // Ice.
  pane: N(3, (i) => ['triangle', 2300 + 420 * i, 2100 + 400 * i, i * 0.06, 0.002, 0.3, 0.06, 0.9]), crack: [['noise', 3600, 900, 0, 0.001, 0.09, 0.9, 0.5], ['triangle', 1900, 700, 0, 0.001, 0.2, 0.16, 0.7], ['noise', 5200, 2600, 0.06, 0.001, 0.22, 0.2, 0.6]], shut: [['noise', 1900, 700, 0, 0.001, 0.07, 0.6, 0.4], ['sine', 420, 210, 0, 0.001, 0.12, 0.2, 0.3]],
  murmur: N(4, (i) => ['sawtooth', 210 + 24 * ((i * 3) % 4), 180, i * 0.17, 0.03, 0.14, 0.05, 0.1, 0.05]), kettle: [['noise', 1900, 2600, 0, 0.5, 1.7, 0.22, 0.3], ['sine', 920, 1380, 0.5, 0.6, 1.2, 0.09, 0.5, 0.01], ['sawtooth', 96, 80, 1.7, 0.1, 0.9, 0.12, 0.3]], skirl: [['triangle', 980, 1480, 0, 0.05, 0.5, 0.11, 0.9, 0.012], ['triangle', 1480, 1100, 0.46, 0.03, 0.9, 0.1, 0.9, 0.012]], glassharp: [['sine', 784, 786, 0, 1.3, 4.5, 0.05, 1, 0.002], ['sine', 988, 986, 0.7, 1.3, 4, 0.04, 1, 0.002], ['sine', 1175, 1175, 1.4, 1.3, 3.6, 0.03, 1]],
  // Bad air.
  whale: [['sine', 58, 92, 0, 1, 2.6, 0.34, 0.9], ['sine', 92, 66, 2.3, 0.6, 2.8, 0.3, 0.9], ['triangle', 232, 330, 1, 1, 2.4, 0.04, 1]], squelch: [['noise', 380, 900, 0, 0.05, 0.16, 0.5, 0.1], ['sine', 190, 330, 0.1, 0.03, 0.14, 0.14, 0.1], ['noise', 700, 260, 0.24, 0.03, 0.2, 0.35, 0.1]], glop: [['sine', 130, 420, 0, 0.01, 0.12, 0.34, 0.2], ['sine', 110, 300, 0.24, 0.01, 0.1, 0.22, 0.2]], rise: N(5, (i) => ['sine', 120 + 40 * i, 320 + 90 * i, i * 0.11, 0.01, 0.12, 0.2, 0.2]), rustle: [['noise', 2600, 1700, 0, 0.3, 0.9, 0.16, 0.2], ['noise', 3100, 2100, 0.6, 0.3, 0.9, 0.12, 0.2]],
  tink: [['triangle', 1240, 1236, 0, 0.002, 0.5, 0.08, 0.6]], bell2: [['square', 1046, 1040, 0, 0.002, 0.42, 0.07, 0.8], ['triangle', 2093, 2080, 0, 0.002, 0.6, 0.11, 0.9], ['triangle', 1568, 1560, 0.2, 0.002, 0.5, 0.12, 0.9], ['noise', 4000, 2600, 0, 0.001, 0.03, 0.3]], clap: [['sine', 520, 240, 0, 0.001, 0.14, 0.3, 0.3], ['noise', 1300, 500, 0, 0.001, 0.08, 0.5, 0.2]],
  // Fire.
  chirr: N(7, (i) => ['square', 2500, 2300, i * 0.05, 0.002, 0.022, 0.035, 0.2]), sizzle: [['noise', 5200, 3000, 0, 0.01, 0.35, 0.25, 0.05]], tik: [['noise', 2800, 1500, 0, 0.001, 0.025, 0.2]], croak: [['sawtooth', 170, 120, 0, 0.02, 0.28, 0.2, 0.5, 0.08], ['sawtooth', 150, 96, 0.36, 0.02, 0.5, 0.2, 0.5, 0.08]], snap: [['noise', 2200, 600, 0, 0.001, 0.07, 0.8, 0.2], ['square', 700, 300, 0, 0.001, 0.05, 0.14]], hiss: [['noise', 4600, 1800, 0, 0.02, 1.2, 0.6, 0.2]], gulp: [['sine', 260, 120, 0, 0.02, 0.2, 0.3, 0.1], ['sine', 120, 210, 0.22, 0.02, 0.1, 0.2, 0.1]],
  bellows: [['noise', 300, 700, 0, 0.9, 1.3, 0.34, 0.2], ['noise', 560, 180, 1.4, 0.3, 1.8, 0.42, 0.2], ['sawtooth', 46, 40, 1.4, 0.3, 1.6, 0.1, 0.2, 0.05]], flutter: N(5, (i) => ['noise', 1500, 900, i * 0.08, 0.02, 0.06, 0.16]), grunt: [['sawtooth', 120, 76, 0, 0.03, 0.34, 0.22, 0.3, 0.06], ['noise', 300, 180, 0, 0.03, 0.3, 0.2]], anvil: [['triangle', 1318, 1310, 0, 0.001, 1.1, 0.2, 0.8], ['triangle', 3130, 3100, 0, 0.001, 0.5, 0.07, 0.8], ['noise', 3000, 1400, 0, 0.001, 0.04, 0.6, 0.2], ['sine', 110, 52, 0, 0.001, 0.12, 0.5]],
  // No air: what comes up through the soles. Low, dull, and close.
  rap3: N(3, (i) => ['sine', 92, 46, i * 0.46 + 0.33, 0.002, 0.13, 0.6]), rap2: N(2, (i) => ['sine', 92, 46, i * 0.46 + 0.33, 0.002, 0.13, 0.5]), knock: [['sine', 74, 40, 0, 0.002, 0.2, 0.7]], stir: [['noise', 80, 50, 0, 0.3, 1.6, 0.7]], mine: N(3, (i) => ['sine', 110, 50, i * 0.46, 0.002, 0.14, 0.7]),
  // The ground getting ready, and then not waiting.
  hum: [['sine', 31, 47, 0, 2, 5.2, 0.5], ['noise', 70, 140, 0, 2.5, 5, 0.5]], blow: [['noise', 700, 180, 0, 0.1, 6.5, 1, 0.4], ['noise', 2600, 900, 0.1, 0.3, 5.5, 0.35, 0.3], ['sine', 44, 30, 0, 0.1, 5, 0.5]], sip: [['noise', 1800, 900, 0, 0.05, 0.25, 0.14], ['noise', 1500, 800, 0.4, 0.05, 0.25, 0.14]],
};
/** What can be felt through the floor of a moon. */
const GROUND = new Set(['rap3', 'rap2', 'knock', 'stir', 'mine', 'hum', 'blow']);

export class Voices {
  private live = new Set<AudioScheduledSourceNode>(); private noise: AudioBuffer | null = null;
  constructor(private audio: Audio, private air: boolean) {}
  /** `near` 0 to 1, `size` metres beside `usual`, `own` 0 to 1 its own pitch. `felt`: standing on the ground, and not in a suit in the sky. */
  call(what: string, near: number, size = 1, own = 0.5, felt = true) {
    const d = this.audio.desk, notes = CALLS[what]; if (!d || !notes || near < 0.03 || this.live.size > 34 || (!this.air && (!felt || !GROUND.has(what)))) return; const k = Math.pow(1 / Math.max(0.3, size), 0.4) * (0.92 + 0.16 * own), t = d.ctx.currentTime + 0.01;
    for (const [s, a, b, at, rise, len, v, hall = 0, wob = 0] of notes) this.note(s, a * k, b * k, t + at, rise, len, v * near * 0.55, this.air ? hall : 0, wob);
  }
  private note(s: Shape, a: number, b: number, at: number, rise: number, len: number, vol: number, hall: number, wob: number) {
    if (vol < 0.001) return; const { ctx, out, hall: H } = this.audio.desk!, g = ctx.createGain(), h = ctx.createGain(), f = ctx.createBiquadFilter(), own: AudioNode[] = [g, h, f]; let o: AudioScheduledSourceNode; if (s === 'noise') { if (!this.noise) { this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const q = this.noise.getChannelData(0); for (let i = 0; i < q.length; i++) q[i] = Math.random() * 2 - 1; } const n = ctx.createBufferSource(); n.buffer = this.noise; n.loop = true; f.type = 'bandpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(a, at); f.frequency.exponentialRampToValueAtTime(b, at + len); o = n; } else { const n = ctx.createOscillator(); n.type = s; n.frequency.setValueAtTime(a, at); n.frequency.exponentialRampToValueAtTime(b, at + len); f.type = 'lowpass'; f.frequency.value = this.air ? Math.min(9000, a * (s === 'sine' ? 6 : 5) + 600) : 220; if (wob) { const l = ctx.createOscillator(), q = ctx.createGain(); l.frequency.value = a < 300 ? 21 : 6; q.gain.value = a * wob; l.connect(q).connect(n.frequency); l.start(at); l.stop(at + len); own.push(l, q); } o = n; }
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + Math.min(rise, len * 0.8)); g.gain.exponentialRampToValueAtTime(vol * 0.008, at + len); h.gain.value = hall * 0.5; o.connect(f).connect(g); g.connect(out); g.connect(h).connect(H); this.live.add(o); o.onended = () => { this.live.delete(o); o.disconnect(); for (const n of own) n.disconnect(); }; o.start(at); o.stop(at + len + 0.04);
  }
  dispose() { for (const o of this.live) { try { o.stop(); } catch { /* it had not begun */ } } this.live.clear(); }
}
export const known = (word: string) => word in CALLS;
