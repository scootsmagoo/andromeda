import type { Audio } from '../../audio';

/** What the office sounds like: paper, brass, a long way off a train, and one tune that somebody used to hum. */
export type Desk = NonNullable<Audio['desk']>;
/** Something that goes on until it is told to stop. */
export interface Hum { level(k: number): void; pitch?(k: number): void; stop(): void }
export const hush = (h: Hum | null) => h?.stop();

let air: { ctx: BaseAudioContext; buf: AudioBuffer } | null = null;
function hiss(ctx: BaseAudioContext) {
  if (air?.ctx === ctx) return air.buf;
  const n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let s = 0; for (let i = 0; i < n; i++) { s = s * 0.97 + (Math.random() * 2 - 1) * 0.12; d[i] = s; } for (let i = 0; i < 2000; i++) d[i] = d[i]! * (i / 2000) + d[n - 2000 + i]! * (1 - i / 2000);
  air = { ctx, buf: b }; return b;
}
/** Oscillators and air through one filter and one tap. */
function drone(d: Desk, o: { tones: [OscillatorType, number, number][]; air?: number; cut: number; q?: number; wet?: number; sway?: [number, number]; type?: BiquadFilterType }): Hum {
  const { ctx } = d, out = ctx.createGain(), f = ctx.createBiquadFilter(), send = ctx.createGain(), all: AudioScheduledSourceNode[] = [], nodes: AudioNode[] = [out, f, send], fs: OscillatorNode[] = [];
  f.type = o.type ?? 'lowpass'; f.frequency.value = o.cut; f.Q.value = o.q ?? 0.7; out.gain.value = 0; send.gain.value = o.wet ?? 0.4; f.connect(out).connect(d.out); out.connect(send).connect(d.hall);
  for (const [t, hz, v] of o.tones) { const a = ctx.createOscillator(), g = ctx.createGain(); a.type = t; a.frequency.value = hz; g.gain.value = v; a.connect(g).connect(f); a.start(); all.push(a); fs.push(a); nodes.push(a, g); }
  if (o.air) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = hiss(ctx); s.loop = true; g.gain.value = o.air; s.connect(g).connect(f); s.start(); all.push(s); nodes.push(s, g); }
  if (o.sway) { const l = ctx.createOscillator(), g = ctx.createGain(); l.frequency.value = o.sway[0]; g.gain.value = o.sway[1]; l.connect(g).connect(f.frequency); l.start(); all.push(l); nodes.push(l, g); }
  let dead = false;
  return { level: (k) => { if (!dead) out.gain.setTargetAtTime(k, ctx.currentTime, 0.25); }, pitch: (k) => { if (!dead) o.tones.forEach(([, hz], i) => fs[i]!.frequency.setTargetAtTime(hz * k, ctx.currentTime, 0.15)); },
    stop: () => { if (dead) return; dead = true; out.gain.setTargetAtTime(0, ctx.currentTime, 0.12); setTimeout(() => { for (const a of all) try { a.stop(); } catch { /* it had */ } for (const n of nodes) n.disconnect(); }, 700); } };
}
/** The whirlpool: a long way down, turning. */ export const swirl = (d: Desk) => drone(d, { tones: [['sine', 41, 0.5], ['triangle', 61.7, 0.16]], air: 1.1, cut: 240, q: 3, sway: [0.11, 120] });
/** The hall: a great deal of paper, breathing. */ export const stacks = (d: Desk) => drone(d, { tones: [['sine', 55, 0.16], ['sine', 82.6, 0.07]], air: 0.35, cut: 420, sway: [0.07, 160], wet: 0.7 });
/** Down a brass pipe. */ export const pipe = (d: Desk) => drone(d, { tones: [['sawtooth', 73, 0.05]], air: 1.8, cut: 900, q: 2.5, type: 'bandpass', sway: [5, 180] });
/** The hall of tempers, before anybody has opened anything. */ export const seethe = (d: Desk) => drone(d, { tones: [['sawtooth', 48, 0.22], ['square', 50.6, 0.1], ['sawtooth', 97, 0.08]], air: 0.5, cut: 300, q: 4, sway: [3.3, 140] });
/** Water that is not going anywhere. */ export const water = (d: Desk) => drone(d, { tones: [['sine', 220, 0.05], ['sine', 330.6, 0.035], ['sine', 277.6, 0.03]], air: 0.12, cut: 900, sway: [0.09, 300], wet: 1 });
/** A summer: insects, mostly. */ export const summer = (d: Desk) => drone(d, { tones: [['triangle', 2350, 0.004], ['triangle', 2391, 0.004]], air: 0.35, cut: 2600, sway: [0.4, 700], wet: 0.1 });
/** The sea, a long way out. */ export const shore = (d: Desk) => drone(d, { tones: [], air: 1.6, cut: 620, sway: [0.13, 420], wet: 0.2 });

/** One note: how high, how loud, how long it hangs about. */
export function ping(d: Desk | null, hz: number, v = 0.2, last = 1.2, type: OscillatorType = 'sine', after = 0, wet = 0.6) {
  if (!d) return; const { ctx } = d, t = ctx.currentTime + 0.005 + after, o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = ctx.createGain(), s = ctx.createGain(); o.type = type; o.frequency.value = hz; o2.frequency.value = hz * 3.01; g2.gain.value = 0.16; s.gain.value = wet;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0004, t + last); o.connect(g); o2.connect(g2).connect(g); g.connect(d.out); g.connect(s).connect(d.hall); o.start(t); o2.start(t); o.stop(t + last + 0.05); o2.stop(t + last + 0.05); o.onended = () => { for (const n of [o, o2, g, g2, s]) n.disconnect(); };
}
/** Air, for a moment: paper, cloth, dust, steam. */
export function puff(d: Desk | null, cut: number, v = 0.3, last = 0.25, after = 0, type: BiquadFilterType = 'bandpass', to = cut) {
  if (!d) return; const { ctx } = d, t = ctx.currentTime + 0.005 + after, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), w = ctx.createGain(); s.buffer = hiss(ctx); s.loop = true; f.type = type; f.Q.value = 0.9; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + last); w.gain.value = 0.3;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.02, last * 0.2)); g.gain.exponentialRampToValueAtTime(0.0004, t + last); s.connect(f).connect(g).connect(d.out); g.connect(w).connect(d.hall); s.start(t, Math.random()); s.stop(t + last + 0.05); s.onended = () => { for (const n of [s, f, g, w]) n.disconnect(); };
}
/** The bell on the counter. */ export const ding = (d: Desk | null) => { ping(d, 1568, 0.22, 2.4); ping(d, 2349, 0.09, 1.6); puff(d, 5000, 0.08, 0.03); };
/** Rubber, ink, oak. */ export const stamp = (d: Desk | null) => { ping(d, 92, 0.7, 0.16, 'triangle', 0, 0.3); puff(d, 700, 0.9, 0.09); puff(d, 2600, 0.2, 0.05, 0.02); };
export const thud = (d: Desk | null, v = 0.6) => { ping(d, 58, v, 0.35, 'sine', 0, 0.4); puff(d, 300, v, 0.25, 0, 'lowpass'); };
export const rustle = (d: Desk | null, v = 0.14) => { puff(d, 3800, v, 0.12); puff(d, 5200, v * 0.7, 0.1, 0.06); };
export const drawer = (d: Desk | null, last = 2) => { puff(d, 260, 0.6, last, 0, 'bandpass', 420); ping(d, 70, 0.4, 0.3, 'triangle', last - 0.1); };
export const whistle = (d: Desk | null, v = 0.05) => { for (const h of [466, 554, 698]) for (const a of [0, 0.75]) { ping(d, h, v, a ? 1.6 : 0.6, 'triangle', a, 1); } puff(d, 1800, v * 1.6, 0.6); puff(d, 1800, v * 1.6, 1.5, 0.75); };
/** Soft hands, a great many of them. */ export const applause = (d: Desk | null, secs = 5) => { for (let i = 0; i < secs * 34; i++) puff(d, 500 + Math.random() * 900, 0.05 + Math.random() * 0.1, 0.05, Math.random() * secs * (0.4 + 0.6 * Math.random())); };
export const roar = (d: Desk | null, k = 1) => { if (!d) return; for (const [h, v] of [[70, 0.35], [107, 0.22], [143, 0.12]] as const) ping(d, h * (0.9 + Math.random() * 0.2), v * k, 0.7, 'sawtooth', 0, 0.8); puff(d, 900, 0.7 * k, 0.6, 0, 'bandpass', 200); };
export const crash = (d: Desk | null, v = 0.2) => { for (let i = 0; i < 7; i++) ping(d, 1700 + Math.random() * 3800, v * Math.random(), 0.2 + Math.random() * 0.3, 'triangle', Math.random() * 0.09); puff(d, 4500, v * 1.6, 0.14); };

/** Somebody used to hum this. The last bar is the one people forget. */
const TUNE: readonly [number, number][] = [[67, 1], [72, 1], [74, 1], [76, 2], [74, 1], [72, 2], [69, 1], [67, 3], [67, 1], [72, 1], [74, 1], [76, 1], [79, 1], [76, 1], [74, 5], [69, 1], [72, 1], [76, 2], [74, 1], [72, 1], [69, 1], [71, 1], [72, 6]];
/** Plays it, `bars` notes of it, on something like a musical box. Seconds until it is over. */
export function tune(d: Desk | null, v = 0.09, beat = 0.42, notes = TUNE.length, low = true): number {
  let t = 0; for (const [i, [n, len]] of TUNE.entries()) { if (i >= notes) break; const hz = 440 * 2 ** ((n - 69) / 12); ping(d, hz * 2, v, 2.2, 'sine', t, 0.9); if (low && len > 1) { ping(d, hz / 2, v * 0.8, 2.6, 'triangle', t, 0.8); ping(d, (hz / 2) * 1.25, v * 0.35, 2.4, 'sine', t + beat, 0.8); } t += len * beat; } return t;
}
