import { clamp, damp } from '../../../core/math';
import type { Audio } from '../../audio';
import { BAR, FINALE, PARTS, ROUND, SPB, STOP, beatOf, finale, round, type End, type Ev, type Move, type Part, type Voice } from './score';
/** How hard the whole band is driven, at its nearest. */
const LOUD = 1.2;

type Desk = NonNullable<Audio['desk']>;
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
/** Seconds of the page read ahead for the ears. */
const AHEAD = 0.16;
/** How fast the light of a struck thing goes, a second. */
const FALL: Record<Part, number> = { bell: 1.5, drum: 3.4, bass: 2.2, string: 3, choir: 1.6 };

/** All the voices, plugged into the game's desk. Made when there is sound at all, and made again if there is a new desk. */
class Rack {
  readonly bus: GainNode; private lp: BiquadFilterNode; private wet: GainNode; private room: ConvolverNode; private mouth: GainNode; private strings: GainNode; private live = new Set<AudioScheduledSourceNode>(); private hiss: AudioBuffer; private all: AudioNode[] = [];
  constructor(readonly desk: Desk) {
    const x = desk.ctx, gain = (v: number, to?: AudioNode) => { const g = x.createGain(); g.gain.value = v; if (to) g.connect(to); this.all.push(g); return g; };
    this.lp = x.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 18000; this.lp.Q.value = 0.4; const out = gain(0.9, desk.out); this.lp.connect(out);
    const squash = x.createDynamicsCompressor(); squash.threshold.value = -16; squash.ratio.value = 3.5; squash.attack.value = 0.01; squash.release.value = 0.25; squash.connect(this.lp); this.bus = gain(LOUD, squash);
    // A room that nobody has ever built, nearly five seconds long, darker towards the back.
    this.room = x.createConvolver(); const n = Math.floor(x.sampleRate * 4.6), ir = x.createBuffer(2, n, x.sampleRate); let s = 0x2f6e2b1;
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { s = (Math.imul(s, 1664525) + 1013904223) | 0; const k = i / n, w = s / 2147483648; lp += (w - lp) * (0.75 - 0.66 * k); d[i] = lp * (1 - k) ** 3.2 * Math.min(1, i / 900); } }
    this.room.buffer = ir; this.wet = gain(0.55, squash); this.room.connect(this.wet); this.bus.connect(this.room);
    // The choir is one mouth, which is the shape of an ah.
    this.mouth = gain(1); for (const [f, q, g] of [[660, 5, 0.9], [1120, 7, 0.55], [2650, 9, 0.22], [3300, 10, 0.12]] as const) { const b = x.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; this.mouth.connect(b); b.connect(gain(g, this.bus)); this.all.push(b); }
    this.strings = gain(1); const body = x.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 480; body.gain.value = 5; body.Q.value = 0.9; this.strings.connect(body); body.connect(this.bus);
    this.hiss = x.createBuffer(1, x.sampleRate >> 1, x.sampleRate); const h = this.hiss.getChannelData(0); for (let i = 0; i < h.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) | 0; h[i] = s / 2147483648; }
    this.all.push(this.lp, squash, this.room, body);
  }
  /** How loud, and how much of the top gets through: 1 is being in the middle of it. */
  far(level: number, clear: number) { const t = this.desk.ctx.currentTime; this.bus.gain.setTargetAtTime(LOUD * level, t, 0.15); this.lp.frequency.setTargetAtTime(220 + 17000 * clear * clear, t, 0.2); }
  /** The room itself holds its breath. */
  hold(at: number, on: boolean) { this.wet.gain.setTargetAtTime(on ? 0.12 : 0.55, at, on ? 0.12 : 0.05); }
  private osc(type: OscillatorType, f: number, at: number, end: number, to: AudioNode, cents = 0) { const o = this.desk.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents; o.connect(to); o.start(at); o.stop(end); this.live.add(o); o.onended = () => { o.disconnect(); this.live.delete(o); }; return o; }
  private amp(to: AudioNode, at: number, pts: readonly (readonly [number, number])[], pan = 0) {
    const x = this.desk.ctx, g = x.createGain(); g.gain.setValueAtTime(0.0001, at); for (const [t, v] of pts) g.gain.linearRampToValueAtTime(v, at + t);
    if (pan) { const p = x.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p).connect(to); } else g.connect(to); return g;
  }
  private ring(to: AudioNode, at: number, v: number, secs: number, pan = 0, hit = 0.004) { const g = this.amp(to, at, [[hit, v]], pan); g.gain.setTargetAtTime(0, at + hit, secs / 4.5); return g; }
  play(v: Voice, m: number, at: number, secs: number, vel: number, pan = 0) {
    const f = hz(m), x = this.desk.ctx, B = this.bus; at = Math.max(at, x.currentTime + 0.002); if (this.live.size > 150) return;
    if (v === 'chime' || v === 'box') {
      const soft = v === 'box', L = soft ? 1.8 : 3.4; for (const [k, a, d] of soft ? [[1, 0.13, 1], [3.01, 0.028, 0.4]] as const : [[1, 0.15, 1], [2.003, 0.05, 0.8], [2.76, 0.035, 0.5], [5.4, 0.018, 0.25]] as const) this.osc('sine', f * k, at, at + L * d, this.ring(B, at, a * vel, L * d, pan));
    } else if (v === 'gong') {
      for (const [k, a, d] of [[1, 0.24, 7], [1.48, 0.15, 6], [2.09, 0.12, 5], [2.56, 0.09, 4], [3.39, 0.07, 3], [4.08, 0.05, 2.2], [5.3, 0.03, 1.4]] as const) this.osc('sine', f * k, at, at + d, this.ring(B, at, a * vel, d, pan, 0.02), k * 3);
    } else if (v === 'thud') { const g = this.ring(B, at, 0.85 * vel, 0.9, pan, 0.003), o = this.osc('sine', f * 2.4, at, at + 0.9, g); o.frequency.setTargetAtTime(f * 0.86, at, 0.035); }
    else if (v === 'skin') { const g = this.ring(B, at, 0.5 * vel, 0.5, pan, 0.003), o = this.osc('sine', f * 1.7, at, at + 0.5, g); o.frequency.setTargetAtTime(f, at, 0.02); this.noise(at, 0.09, 900, 1, 0.12 * vel, pan); }
    else if (v === 'wood') { this.osc('sine', f * 2, at, at + 0.14, this.ring(B, at, 0.12 * vel, 0.13, pan, 0.002)); this.osc('triangle', f * 5.3, at, at + 0.05, this.ring(B, at, 0.03 * vel, 0.05, pan, 0.001)); }
    else if (v === 'pipe') { const g = this.amp(B, at, [[0.12, 0.3 * vel], [Math.max(0.2, secs - 0.08), 0.24 * vel], [secs + 0.16, 0]], pan * 0.5), e = at + secs + 0.2; this.osc('sine', f, at, e, g); this.osc('triangle', f * 2, at, e, this.quiet(g, 0.32)); this.osc('sine', f * 3, at, e, this.quiet(g, 0.13)); this.osc('triangle', f, at, e, this.quiet(g, 0.4), 5); this.noise(at, 0.12, f * 6, 3, 0.03 * vel, pan); }
    else if (v === 'pluck') { const lp = x.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 7, at); lp.frequency.setTargetAtTime(f * 1.4, at, 0.12); lp.connect(B); this.osc('triangle', f, at, at + 1.7, this.ring(lp, at, 0.2 * vel, 1.6, pan)); this.osc('sawtooth', f, at, at + 0.6, this.ring(lp, at, 0.05 * vel, 0.5, pan), 4); }
    else if (v === 'bow') { const up = Math.min(0.34, secs * 0.35), lp = x.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(700 + f, at); lp.frequency.linearRampToValueAtTime(1300 + f * 2.6, at + secs * 0.6); lp.connect(this.strings); const g = this.amp(lp, at, [[up, 0.085 * vel], [Math.max(up + 0.02, secs - 0.05), 0.075 * vel], [secs + 0.12, 0]], pan), e = at + secs + 0.16; for (const ct of [-7, 6]) this.wob(this.osc('sawtooth', f, at, e, g, ct), at, 5.4, 7); }
    else { const up = Math.min(0.42, secs * 0.4), g = this.amp(this.mouth, at, [[up, 0.12 * vel], [Math.max(up + 0.02, secs - 0.06), 0.11 * vel], [secs + 0.15, 0]], pan), e = at + secs + 0.2; for (const ct of [-11, 2, 10]) this.wob(this.osc('sawtooth', f, at, e, g, ct), at, 4.7 + ct * 0.03, 13); }
  }
  private quiet(to: AudioNode, v: number) { const g = this.desk.ctx.createGain(); g.gain.value = v; g.connect(to); return g; }
  private wob(o: OscillatorNode, at: number, rate: number, cents: number) { const g = this.desk.ctx.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(cents, at + 0.6); g.connect(o.detune); const l = this.desk.ctx.createOscillator(); l.frequency.value = rate; l.connect(g); l.start(at); this.live.add(l); const was = o.onended; o.onended = (e) => { l.stop(); l.disconnect(); g.disconnect(); this.live.delete(l); was?.call(o, e); }; }
  private noise(at: number, secs: number, f: number, q: number, v: number, pan: number) { const x = this.desk.ctx, s = x.createBufferSource(), b = x.createBiquadFilter(); s.buffer = this.hiss; b.type = 'bandpass'; b.frequency.value = Math.min(f, 9000); b.Q.value = q; s.connect(b); b.connect(this.ring(this.bus, at, v, secs, pan, 0.002)); s.start(at, 0, secs); this.live.add(s); s.onended = () => { s.disconnect(); b.disconnect(); this.live.delete(s); }; }
  dispose() { for (const o of this.live) { try { o.onended = null; o.stop(); o.disconnect(); } catch { /* it had not begun */ } } this.live.clear(); for (const n of this.all) n.disconnect(); }
}

/**
 * Keeps time and reads the page, for the ears if there are any and always for the eyes: everything that moves in there moves by this clock.
 * `beat` never stops for want of sound. The sound, if there is some, is laid along it.
 */
export class Band {
  /** Beats since the first note. Nothing at all happens until `going`. */
  beat = 0; going = false;
  /** How brightly each part is playing just now, 0 to about 1. */
  readonly level: Record<Part, number> = { bell: 0, drum: 0, bass: 0, string: 0, choir: 0 };
  /** There is no stop in it any more. */
  whole = false;
  /** Too far off to hear. */
  mute = false;
  /** The last performance, while it lasts. */
  last: { end: End; from: number } | null = null;
  onEv: (e: Ev) => void = () => {};
  onStop: () => void = () => {}; onStart: () => void = () => {};
  private page: Ev[] = []; private ear = 0; private eye = 0; private want: Move = 'coming'; private mv: Move | null = null; private bar = -1; private held: Ev[] = [];
  private rack: Rack | null = null; private zero = NaN; private hush = false; private dead = false;
  constructor(readonly have: Set<Part>, private audio: () => Audio) {}
  get move(): Move { return this.mv ?? this.want; }
  /** The beat of the round, 0 to 32, or of the last performance. */
  get at() { return this.last ? this.beat - this.last.from : beatOf(this.beat); }
  get sounding() { return this.going && (!!this.last || this.whole || this.at < STOP); }
  /** Beats until it stops, or 0 if it has. */
  get left() { return this.last || this.whole ? 99 : Math.max(0, STOP - this.at); }
  begin(at = 0) { this.going = true; this.beat = at; this.zero = NaN; this.mv = null; this.bar = -1; this.last = null; this.held = []; this.hush = false; this.sound()?.hold(0, false); this.turn(); this.onStart(); }
  /** Another movement, from the next bar. */
  go(m: Move) { this.want = m; }
  /** Somebody is back, or has been given something else to play. */
  again() { this.mv = null; this.bar = -1; }
  perform(end: End, own?: readonly number[]) { this.begin(0); this.last = { end, from: 0 }; this.page = finale(end, own); this.ear = this.eye = 0; }
  private turn() {
    if (this.last) return;
    const t = this.at, bar = Math.floor(t / BAR); if (bar === this.bar) return; const wrap = bar < this.bar; this.bar = bar;
    if (this.want === this.mv && !wrap) return;
    const first = !this.page.length || this.beat < 0.2; if (this.want !== this.mv) { this.mv = this.want; this.page = round(this.mv, this.have, this.whole); }
    const from = (b: number) => { const i = this.page.findIndex((e) => e.t >= b); return i < 0 ? this.page.length : i; };
    // What the last page had already sent to the ears is not sent again.
    this.eye = wrap || first ? 0 : from(bar * BAR); this.ear = wrap || first ? 0 : from(t + AHEAD / SPB);
  }
  /** Sound to play with, if any. */
  sound(): Rack | null { const d = this.dead || this.mute ? null : this.audio().desk; if (!d) return null; if (this.rack?.desk.ctx !== d.ctx) { this.rack?.dispose(); this.rack = new Rack(d); this.zero = NaN; } return this.rack; }
  /** How loud and how near it is. */
  far(level: number, clear: number) { this.sound()?.far(level, clear); }
  /** One note from somebody who is not on the page. */
  play(v: Voice, m: number, vel: number, secs = 1, pan = 0, late = 0) { const r = this.sound(); if (r) r.play(v, m, r.desk.ctx.currentTime + late, secs, vel, pan); }
  update(dt: number) {
    for (const p of PARTS) this.level[p] *= Math.exp(-dt * FALL[p] * (this.sounding ? 1 : 2.2));
    if (!this.going) return;
    const was = this.at; this.beat += dt / SPB; const r = this.sound();
    if (this.last && this.at >= FINALE) { this.last = null; this.beat = 0; this.bar = -1; this.mv = null; this.zero = NaN; }
    if (!this.last && this.at < was) this.onStart();
    this.turn();
    // Where beat nought is on the sound's own clock: eased, since frames come when they like and ears notice.
    let now = 0; if (r) { const z = r.desk.ctx.currentTime - this.beat * SPB; this.zero = !(Math.abs(z - this.zero) < 0.09) ? z : this.zero + (z - this.zero) * damp(1.2, dt); now = this.zero + this.beat * SPB; }
    const t = this.at, pg = this.page;
    while (this.ear < pg.length && pg[this.ear]!.t < t + AHEAD / SPB) { const e = pg[this.ear++]!; r?.play(e.v, e.m, now + (e.t - t) * SPB, e.d * SPB, e.vel, PAN[e.part] + ((e.m * 7) % 5 - 2) * 0.09); }
    while (this.eye < pg.length && pg[this.eye]!.t <= t) { const e = pg[this.eye++]!; if (t - e.t > 1) continue; this.held.push(e); this.level[e.part] = Math.max(this.level[e.part], e.vel); this.onEv(e); }
    this.held = this.held.filter((e) => { const on = e.t + e.d > t && e.t <= t; if (on && (e.v === 'bow' || e.v === 'ah' || e.v === 'pipe')) this.level[e.part] = Math.max(this.level[e.part], e.vel * Math.min(1, (t - e.t) * 1.5 + 0.3)); return on; });
    const hush = !this.sounding; if (hush !== this.hush) { this.hush = hush; r?.hold(r.desk.ctx.currentTime, hush); if (hush) this.onStop(); }
  }
  dispose() { this.dead = true; this.rack?.dispose(); this.rack = null; this.going = false; }
}
/** Where they sit. */
const PAN: Record<Part, number> = { bell: 0.05, drum: -0.45, bass: 0.5, string: -0.2, choir: 0.15 };
export { ROUND, STOP };
export type { Rack };
