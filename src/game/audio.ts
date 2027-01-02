import type { ArmId } from '../universe/smallarms';
import { clamp, lerp, saturate } from '../core/math';
import type { ShotKind } from '../universe/arms';
import { Samples, type Takes } from './samples';

/** Engines, weather, footsteps and a slow score that never repeats itself are all synthesised. Weapons and what they do to people are recordings, with a little synthesiser underneath. */

export interface AudioState {
  mode: 'map' | 'ship' | 'foot' | 'warp' | 'title';
  throttle: number; boost: number; pulse: number;
  /** Metres per second. */
  speed: number;
  /** 0 in vacuum to 1 at sea level. */
  air: number;
  wind: number;
  /** 0 to 1 nearness of the sea when low. */
  water: number;
  night: number; life: number;
  /** Streets all round: how much of a town this is, how many people are close by, and how late it stays up. All 0 to 1. */
  town?: number; crowd?: number; lively?: number;
}
export type StepKind = 'soft' | 'rock' | 'snow' | 'sand';

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const rand = (a: number, b: number) => a + (b - a) * Math.random();
const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)]!;

type MoodName = 'space' | 'alive' | 'dead' | 'map';
interface Mood {
  /** Voicings, low to high, in MIDI notes. Any can follow any other. */
  chords: readonly (readonly number[])[];
  /** Notes a melody may use, as pitch classes. */
  scale: readonly number[];
  hold: readonly [number, number];
  /** Pad filter ceiling in Hz and level. */
  bright: number; pad: number;
  /** Seconds of silence between phrases. */
  rest: readonly [number, number];
  range: readonly [number, number];
  voice: 'bell' | 'keys' | 'glass';
}
const MOODS: Record<MoodName, Mood> = {
  // D lydian: wide, weightless.
  space: { chords: [[38, 45, 52, 54, 61], [35, 42, 50, 57, 61], [43, 50, 54, 57, 64], [40, 47, 54, 55, 62], [33, 45, 52, 59, 61], [42, 49, 52, 57, 64]], scale: [2, 4, 6, 8, 9, 11, 1], hold: [15, 24], bright: 900, pad: 0.9, rest: [6, 15], range: [62, 86], voice: 'bell' },
  // F major: warm and close, with a felt piano.
  alive: { chords: [[41, 48, 55, 57, 64], [36, 48, 52, 55, 62], [38, 45, 53, 60, 64], [34, 46, 53, 57, 62], [43, 50, 53, 58, 65], [45, 52, 55, 60, 67]], scale: [5, 7, 9, 0, 2, 4], hold: [11, 18], bright: 1250, pad: 0.8, rest: [3.5, 9], range: [60, 84], voice: 'keys' },
  // C minor with a flat sixth: bare rock and long shadows.
  dead: { chords: [[36, 43, 50, 51, 58], [32, 44, 51, 55, 62], [34, 41, 50, 53, 60], [29, 41, 48, 51, 56], [31, 43, 50, 53, 58]], scale: [0, 2, 3, 7, 10], hold: [18, 29], bright: 560, pad: 0.95, rest: [9, 22], range: [58, 82], voice: 'glass' },
  // A major, high and still, for looking at charts.
  map: { chords: [[45, 52, 59, 61, 68], [42, 54, 57, 61, 68], [38, 50, 57, 64, 66], [40, 52, 59, 66, 68], [47, 54, 57, 62, 66]], scale: [9, 11, 1, 4, 6], hold: [13, 21], bright: 1500, pad: 0.65, rest: [4, 10], range: [69, 93], voice: 'bell' },
};

/** Every node that lives as long as the page does. */
interface Rig {
  out: GainNode; sfx: GainNode; music: GainNode; echo: GainNode; hall: GainNode;
  white: AudioBuffer; brown: AudioBuffer;
  set: Record<string, AudioParam>;
}

export class Audio {
  private ctx: BaseAudioContext | null = null;
  private rig: Rig | null = null;
  private muted = false;
  private level = 0.8;
  private tick = 0;
  private last = new Map<AudioParam, number>();
  private mood: MoodName = 'space';
  private chord: readonly number[] = MOODS.space.chords[0]!;
  private nextChord = 0;
  private nextPhrase = 0;
  private motif: number[] = [];
  private nextCall = 0;
  private jetOn = false;
  private left = false;
  private tape = new Samples();
  private voices = 0;
  /** 0 to 1: how far the score gets out of the way of music that belongs to a place. Whoever sets it puts it back. */
  aside = 0;

  /** `make` lets tests supply an offline context. */
  constructor(private make: () => BaseAudioContext = () => new AudioContext({ latencyHint: 'interactive' })) {}

  /** Call from a click or key press: browsers keep sound off until then. */
  unlock() {
    try {
      if (!this.ctx) {
        this.ctx = this.make();
        this.rig = this.build(this.ctx);
        void this.tape.load(this.ctx);
      }
      if (this.ctx.state === 'suspended' && this.ctx instanceof AudioContext) void this.ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = null;
      this.rig = null;
    }
  }

  /** For sounds that go on for as long as something does: where to plug them in. Null until there is sound at all. siren.ts */
  get desk() { const c = this.ctx, r = this.rig; return c && r && (!(c instanceof AudioContext) || c.state === 'running') ? { ctx: c, out: r.sfx, hall: r.hall } : null; }

  setMuted(b: boolean) {
    this.muted = b;
    this.applyLevel();
  }
  get volume() {
    return this.level;
  }
  set volume(v: number) {
    this.level = saturate(v);
    this.applyLevel();
  }
  private applyLevel() {
    if (this.ctx && this.rig) this.rig.out.gain.setTargetAtTime(this.muted ? 0 : this.level * this.level, this.ctx.currentTime, 0.08);
  }

  // -------------------------------------------------------------- plumbing

  private noise(ctx: BaseAudioContext, seconds: number, brown: boolean): AudioBuffer {
    const n = Math.floor(ctx.sampleRate * seconds), x = Math.floor(ctx.sampleRate * 0.25), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const raw = new Float32Array(n + x), d = b.getChannelData(c);
      let s = 0;
      for (let i = 0; i < raw.length; i++) {
        const w = Math.random() * 2 - 1;
        s = (s + 0.02 * w) / 1.02;
        raw[i] = brown ? s * 3.2 : w * 0.6;
      }
      // Fold the tail over the head so the loop has no seam.
      for (let i = 0; i < n; i++) d[i] = i < x ? raw[i]! * Math.sqrt(i / x) + raw[n + i]! * Math.sqrt(1 - i / x) : raw[i]!;
    }
    return b;
  }

  private build(ctx: BaseAudioContext): Rig {
    const gain = (v: number, to?: AudioNode) => {
      const g = ctx.createGain();
      g.gain.value = v;
      if (to) g.connect(to);
      return g;
    };
    const filter = (type: BiquadFilterType, f: number, q: number, to: AudioNode) => {
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      b.connect(to);
      return b;
    };
    const osc = (type: OscillatorType, f: number, to: AudioNode | AudioParam) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      if (to instanceof AudioParam) o.connect(to);
      else o.connect(to);
      o.start();
      return o;
    };

    // Master: volume, then a limiter, then a curve that cannot pass 0.95 whatever arrives.
    const clip = ctx.createWaveShaper(), curve = new Float32Array(2049);
    for (let i = 0; i < 2049; i++) {
      const x = (i / 1024 - 1) * 1, a = Math.abs(x);
      curve[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35));
    }
    clip.curve = curve;
    clip.connect(ctx.destination);
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -12;
    limit.knee.value = 8;
    limit.ratio.value = 14;
    limit.attack.value = 0.003;
    limit.release.value = 0.22;
    const trim = gain(0.72, clip);
    limit.connect(trim);
    const out = gain(0, limit);
    out.gain.setTargetAtTime(this.muted ? 0 : this.level * this.level, ctx.currentTime, 0.6);

    // A long soft hall, made of decaying noise that darkens as it fades.
    const conv = ctx.createConvolver(), n = Math.floor(ctx.sampleRate * 4.6), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n, k = lerp(0.55, 0.05, Math.sqrt(t));
        lp += (Math.random() * 2 - 1 - lp) * k;
        d[i] = lp * Math.pow(1 - t, 2.6) * Math.min(1, i / (ctx.sampleRate * 0.018));
      }
    }
    conv.buffer = ir;
    const hall = gain(1, conv);
    conv.connect(gain(0.9, out));

    // Crossed echoes for the melody.
    const echo = gain(1), dl = ctx.createDelay(2), dr = ctx.createDelay(2), fb = gain(0.42), pl = ctx.createStereoPanner(), pr = ctx.createStereoPanner();
    dl.delayTime.value = 0.53;
    dr.delayTime.value = 0.79;
    pl.pan.value = -0.7;
    pr.pan.value = 0.7;
    const damp = filter('lowpass', 1800, 0.3, dl);
    echo.connect(damp);
    dl.connect(pl).connect(out);
    dl.connect(dr);
    dr.connect(pr).connect(out);
    dr.connect(fb).connect(damp);
    dl.connect(gain(0.5, hall));

    const muff = filter('lowpass', 20000, 0.3, out), sfx = gain(0.9, muff), music = gain(0.8, out);
    sfx.connect(gain(0.12, hall));

    const white = this.noise(ctx, 3.7, false), brown = this.noise(ctx, 7.3, true);
    const loop = (b: AudioBuffer, to: AudioNode, rate = 1) => {
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.loop = true;
      s.playbackRate.value = rate;
      s.connect(to);
      s.start(0, Math.random() * b.duration);
    };
    const set: Record<string, AudioParam> = {};

    // Engine: two uneasy saws and a turbine whine under a roar.
    const eng = gain(0, sfx), engLp = filter('lowpass', 140, 0.8, eng), a = osc('sawtooth', 44, gain(0.34, engLp)), b = osc('sawtooth', 44.4, gain(0.3, engLp)), sub = osc('sine', 33, gain(0.42, eng));
    set.eng = eng.gain;
    set.engLp = engLp.frequency;
    set.engA = a.frequency;
    set.engB = b.frequency;
    set.engSub = sub.frequency;
    const whine = gain(0, sfx), wh = osc('sine', 620, whine), wh2 = osc('triangle', 934, gain(0.3, whine));
    set.whine = whine.gain;
    set.whineF = wh.frequency;
    set.whineF2 = wh2.frequency;
    const roar = gain(0, sfx), roarF = filter('lowpass', 300, 0.4, roar);
    loop(brown, roarF, 1.15);
    set.roar = roar.gain;
    set.roarF = roarF.frequency;
    const boost = gain(0, sfx), boostF = filter('bandpass', 480, 0.5, boost);
    loop(white, boostF, 0.8);
    set.boost = boost.gain;
    // Long-range drive: stacked fifths, slowly beating.
    const pulse = gain(0, sfx);
    pulse.connect(gain(0.3, hall));
    const pf = filter('lowpass', 700, 1.2, pulse);
    [55, 82.6, 110.3, 165.2].forEach((f, i) => (set[`pulse${i}`] = osc(i % 2 ? 'triangle' : 'sawtooth', f, gain(0.2 / (1 + i * 0.4), pf)).frequency));
    set.pulse = pulse.gain;
    set.pulseF = pf.frequency;
    // Cabin hum: air handling, faint.
    const cabin = gain(0, sfx);
    osc('sine', 98, gain(0.28, cabin));
    osc('sine', 147.4, gain(0.08, cabin));
    loop(brown, filter('bandpass', 260, 0.6, cabin), 0.7);
    set.cabin = cabin.gain;
    // Air over the hull, and weather.
    const rush = gain(0, sfx), rushF = filter('bandpass', 700, 0.45, rush);
    loop(white, rushF);
    set.rush = rush.gain;
    set.rushF = rushF.frequency;
    const wind = gain(0, sfx), gust = gain(1, wind), w1 = filter('bandpass', 330, 1.1, gust), w2 = filter('bandpass', 720, 3.2, gain(0.4, gust));
    loop(brown, w1, 1.6);
    loop(white, w2, 0.6);
    // Several unrelated slow waves make gusts that never fall into step.
    for (const [f, d] of [[0.071, 0.26], [0.117, 0.2], [0.031, 0.24]] as const) osc('sine', f, gain(d)).connect(gain(d)).connect(gust.gain);
    for (const [f, d] of [[0.053, 190], [0.143, 110]] as const) {
      const g = gain(d);
      g.connect(w2.frequency);
      osc('sine', f, g);
    }
    set.wind = wind.gain;
    // Sea: two sets of swells.
    const sea = gain(0, sfx);
    for (const [f, cut, rate] of [[0.093, 520, 0.9], [0.127, 1500, 0.6]] as const) {
      const g = gain(0.42), m = gain(0.36);
      g.connect(sea);
      m.connect(g.gain);
      osc('sine', f, m);
      loop(cut > 1000 ? white : brown, filter('lowpass', cut, 0.3, cut > 1000 ? gain(0.13, g) : g), rate);
    }
    set.sea = sea.gain; set.muff = muff.frequency;
    // Under it: a weight of water, and something a very long way off that may be an engine.
    const deep = gain(0, out), dq = filter('lowpass', 150, 0.7, deep), dm = gain(0.5, dq); loop(brown, dq, 0.55); loop(brown, filter('bandpass', 420, 1.2, gain(0.16, deep)), 0.8);
    osc('sine', 41, dm); osc('sine', 61.7, gain(0.22, dq)); osc('sine', 0.043, gain(0.35)).connect(dm.gain); set.deep = deep.gain; set.deepF = dq.frequency;
    // Two small screws, not quite in step.
    const sc = gain(0, sfx), scF = filter('lowpass', 700, 0.7, sc);
    for (const [n, f] of [['screwA', 74], ['screwB', 77.3]] as const) { const o = osc('sawtooth', f, scF); set[n] = o.frequency; } osc('sine', 148, scF); set.screw = sc.gain;
    // A town: tyres and fans a street away, and a crowd whose words cannot be made out.
    const hum = gain(0, sfx), swell = gain(1, hum);
    loop(brown, filter('lowpass', 210, 0.4, swell), 0.9);
    loop(brown, filter('bandpass', 620, 0.5, gain(0.32, swell)), 1.4);
    for (const [f, d] of [[0.047, 0.2], [0.083, 0.17], [0.021, 0.18]] as const) osc('sine', f, gain(d)).connect(gain(d)).connect(swell.gain);
    set.hum = hum.gain;
    const talk = gain(0, sfx);
    talk.connect(gain(0.35, hall));
    // Four knots of talkers, each a throat and a mouth that open and close at the pace of speech.
    for (const [f0, f1, rate, pan] of [[380, 1150, 3.1, -0.7], [460, 1500, 4.3, 0.6], [330, 980, 2.6, 0.15], [540, 1750, 3.7, -0.25]] as const) {
      const p = ctx.createStereoPanner(), g = gain(0.5);
      p.pan.value = pan;
      g.connect(p).connect(talk);
      loop(brown, filter('bandpass', f0, 5, g), 1.7);
      loop(white, filter('bandpass', f1, 7, gain(0.075, g)), 0.8);
      for (const [r, d] of [[rate, 0.2], [rate * 0.61, 0.16], [rate * 0.137, 0.22]] as const) osc('sine', r, gain(d)).connect(g.gain);
    }
    set.talk = talk.gain;
    // Jetpack.
    const jet = gain(0, sfx);
    loop(white, filter('bandpass', 900, 0.5, gain(0.5, jet)), 0.9);
    loop(brown, filter('lowpass', 420, 0.5, jet), 1.8);
    set.jet = jet.gain;
    // A barrel going round, a charge going up, and somewhere warm.
    const whirr = gain(0, sfx), wo = osc('sawtooth', 70, filter('lowpass', 900, 0.7, whirr)), chg = gain(0, sfx), co = osc('triangle', 160, chg), burn = gain(0, sfx);
    loop(brown, filter('bandpass', 520, 0.6, burn), 1.2); set.whirr = whirr.gain; set.whirrF = wo.frequency; set.charge = chg.gain; set.chargeF = co.frequency; set.burn = burn.gain;
    {
      const cut = gain(0, sfx), cf = osc('sawtooth', 118, filter('lowpass', 1500, 0.8, cut)), low = gain(0, sfx), hf = osc('triangle', 59, low), sizz = gain(0, sfx), sf = filter('bandpass', 1700, 0.55, sizz), high = gain(0, sfx), wf = osc('triangle', 700, high);
      loop(white, sf, 0.9); Object.assign(set, { cut: cut.gain, cutF: cf.frequency, cutHum: low.gain, cutHumF: hf.frequency, sizz: sizz.gain, sizzF: sf.frequency, squeal: high.gain, squealF: wf.frequency });
    }
    // Six motors, what they stand on, and air going out of the bottom.
    { const g = gain(0, sfx), lp = filter('lowpass', 900, 0.8, g), a = osc('sawtooth', 60, gain(0.5, lp)), b = osc('triangle', 121, lp), w = gain(0, sfx), hi = osc('sine', 700, w), t = gain(0, sfx), tf = filter('bandpass', 300, 0.6, t), h = gain(0, sfx); loop(brown, tf, 1.5); loop(white, filter('bandpass', 1500, 0.5, gain(0.35, t)), 0.8); loop(white, filter('bandpass', 700, 0.4, h), 1.1); Object.assign(set, { rov: g.gain, rovLp: lp.frequency, rovA: a.frequency, rovB: b.frequency, rovW: w.gain, rovWf: hi.frequency, rovT: t.gain, rovTf: tf.frequency, rovJ: h.gain }); }
    // Bodywork along a wall, and four pads that would rather be going the other way.
    const scrape = gain(0, sfx), sf = filter('bandpass', 2300, 1.4, scrape);
    loop(white, sf, 1.3); loop(brown, filter('bandpass', 420, 2, gain(1.4, scrape)), 2.2);
    set.scrape = scrape.gain; set.scrapeF = sf.frequency;
    const squeal = gain(0, sfx), sq = osc('sawtooth', 830, filter('bandpass', 1250, 6, squeal)), sr = osc('sawtooth', 1117, filter('bandpass', 1700, 8, gain(0.6, squeal)));
    set.squeal = squeal.gain; set.squealF = sq.frequency; set.squealG = sr.frequency;
    // Warp tunnel.
    const warp = gain(0, sfx);
    warp.connect(gain(0.35, hall));
    const wf = filter('bandpass', 420, 0.7, warp);
    loop(brown, wf, 2);
    osc('sine', 48, gain(0.5, warp));
    osc('sine', 72.4, gain(0.24, warp));
    const wm = gain(230);
    wm.connect(wf.frequency);
    osc('sine', 0.19, wm);
    set.warp = warp.gain;

    return { out, sfx, music, echo, hall, white, brown, set };
  }

  /** Glide a continuous control, skipping changes too small to hear. */
  private to(name: string, v: number, tau = 0.15) {
    const p = this.rig!.set[name]!, was = this.last.get(p);
    if (was !== undefined && Math.abs(was - v) <= Math.abs(v) * 0.004 + 1e-5) return;
    this.last.set(p, v);
    p.setTargetAtTime(v, this.ctx!.currentTime, tau);
  }

  // -------------------------------------------------------------- every frame

  update(dt: number, s: AudioState) {
    const ctx = this.ctx, rig = this.rig;
    if (!ctx || !rig || (ctx instanceof AudioContext && ctx.state !== 'running')) return;
    this.tick -= dt;
    if (this.tick > 0) return;
    this.tick = 0.045;
    const fly = s.mode === 'ship', out = s.mode === 'foot', here = fly || out;
    const th = fly ? saturate(s.throttle) : 0, bo = fly ? saturate(s.boost) : 0, pu = fly ? saturate(s.pulse) : 0, air = saturate(s.air), sp = Math.max(0, s.speed);
    this.to('eng', fly ? 0.05 + 0.17 * th + 0.07 * bo : 0, 0.25);
    this.to('engLp', 110 + 320 * th + 420 * bo, 0.3);
    const rev = 40 + 17 * th + 11 * bo;
    this.to('engA', rev, 0.35);
    this.to('engB', rev * 1.0085 + 0.2, 0.35);
    this.to('engSub', rev * 0.75, 0.35);
    this.to('whine', (0.0035 + 0.008 * th) * (fly ? 1 : 0), 0.4);
    this.to('whineF', 520 + 520 * th + 260 * bo, 0.6);
    this.to('whineF2', (520 + 520 * th + 260 * bo) * 1.507, 0.6);
    this.to('roar', 0.22 * th * th + 0.3 * bo, 0.25);
    this.to('roarF', 190 + 500 * th + 900 * bo, 0.25);
    this.to('boost', 0.085 * bo, 0.18);
    this.to('pulse', 0.2 * pu, 0.6);
    this.to('pulseF', 240 + 1300 * pu * pu, 0.8);
    [55, 82.6, 110.3, 165.2].forEach((f, i) => this.to(`pulse${i}`, f * (0.62 + 0.38 * pu), 1.1));
    this.to('cabin', fly ? 0.045 : 0, 0.5);
    const q = saturate(Math.sqrt(sp / 900));
    this.to('rush', here ? 0.2 * air * q * (fly ? 1 : 0.6) : 0, 0.3);
    this.to('rushF', 260 + 1500 * q, 0.4);
    this.to('wind', out ? 0.42 * saturate(s.wind) * Math.sqrt(air) : fly ? 0.07 * saturate(s.wind) * air : 0, 0.9);
    this.to('sea', here ? 0.3 * saturate(s.water) * (out ? 1 : 0.4) : 0, 0.9);
    const town = here ? saturate(s.town ?? 0) * Math.sqrt(air) * (out ? 1 : 0.3) : 0, crowd = saturate(s.crowd ?? 0), late = 1 - s.night * (0.75 - 0.6 * (s.lively ?? 0.6));
    this.to('hum', 0.17 * town * (0.45 + 0.55 * late), 1.2);
    this.to('talk', 0.2 * town * (0.12 + 0.88 * crowd) * (0.4 + 0.6 * late), 1.4);
    if (town > 0.15) this.street(town, crowd, late, s.lively ?? 0.6);
    this.to('jet', out && this.jetOn ? 0.24 : 0, this.jetOn ? 0.05 : 0.14);
    this.to('warp', s.mode === 'warp' ? 0.34 : 0, 0.7);
    const duck = (s.mode === 'warp' ? 0.35 : 0.8 - 0.22 * Math.max(bo, th * 0.5)) * (1 - saturate(this.aside));
    if (Math.abs((this.last.get(rig.music.gain) ?? 0) - duck) > 0.01) {
      this.last.set(rig.music.gain, duck);
      rig.music.gain.setTargetAtTime(duck, ctx.currentTime, 1.2);
    }

    const low = here && (air > 0.12 || out);
    this.score(s.mode === 'map' ? 'map' : !low ? 'space' : s.life > 0.15 ? 'alive' : 'dead', saturate(s.night) * (low ? 1 : 0));
    if (out && s.life > 0.1 && town < 0.5) this.wildlife(s.life, s.night, air);
  }

  // -------------------------------------------------------------- the score

  private score(want: MoodName, night: number) {
    const now = this.ctx!.currentTime;
    if (want !== this.mood) {
      this.mood = want;
      // Turn toward the new mood at the next breath, not mid-note.
      this.nextChord = Math.min(this.nextChord, now + 1.2);
      this.nextPhrase = Math.max(this.nextPhrase, now + 4);
      this.motif = [];
    }
    const m = MOODS[this.mood];
    if (now + 0.1 >= this.nextChord) {
      const first = this.nextChord === 0;
      this.chord = pick(m.chords.filter((c) => c !== this.chord));
      const hold = rand(...m.hold) * (1 + night * 0.25);
      this.pad(m, now + 0.1, hold, night, first);
      this.nextChord = now + hold;
      if (first) this.nextPhrase = now + 5;
    }
    if (now + 0.1 >= this.nextPhrase) this.nextPhrase = now + this.phrase(m, now + 0.1, night) + rand(...m.rest) * (1 + night * 0.5);
  }

  /** One chord, breathing in while the last one breathes out. */
  private pad(m: Mood, t: number, hold: number, night: number, first: boolean) {
    const ctx = this.ctx!, rig = this.rig!;
    this.chord.forEach((note, i) => {
      if (i > 1 && Math.random() < 0.14) return;
      const f = hz(note + (i === 4 && Math.random() < 0.3 ? 12 : 0)), at = t + (i === 0 ? 0 : rand(0, first ? 1 : 2.6)), rise = rand(3.2, 6) * (first ? 0.6 : 1), fall = rand(5.5, 9), end = at + hold + fall;
      const lp = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
      lp.type = 'lowpass';
      lp.Q.value = 0.4;
      const top = clamp(m.bright * rand(0.75, 1.2) * (1 - night * 0.3), 200, 4000) + f * 0.5;
      lp.frequency.setValueAtTime(top * 0.35, at);
      lp.frequency.linearRampToValueAtTime(top, at + hold * rand(0.4, 0.65));
      lp.frequency.linearRampToValueAtTime(top * 0.4, end);
      const v = (i === 0 ? 0.075 : 0.05) * m.pad * Math.min(1, 210 / f + 0.35);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(v, at + rise);
      g.gain.setValueAtTime(v, at + Math.max(rise, hold - 0.5));
      g.gain.linearRampToValueAtTime(0, end);
      p.pan.value = i === 0 ? 0 : rand(-0.65, 0.65);
      for (const [type, cents, amt] of [['sawtooth', rand(-7, -4), 0.42], ['sawtooth', rand(4, 7), 0.42], ['triangle', rand(-2, 2), 0.7]] as const) {
        const o = ctx.createOscillator(), k = ctx.createGain();
        o.type = type;
        o.frequency.value = f;
        o.detune.setValueAtTime(cents, at);
        o.detune.linearRampToValueAtTime(cents + rand(-4, 4), end);
        k.gain.value = amt;
        o.connect(k).connect(lp);
        o.start(at);
        o.stop(end + 0.05);
      }
      lp.connect(g).connect(p);
      p.connect(rig.music);
      const send = ctx.createGain();
      send.gain.value = 0.55;
      p.connect(send).connect(rig.hall);
    });
  }

  /** A few notes, sometimes remembering the shape of the last few. Returns its length in seconds. */
  private phrase(m: Mood, t: number, night: number): number {
    const [lo, hi] = m.range, pool: number[] = [];
    for (let n = lo; n <= hi; n++) if (m.scale.includes(n % 12)) pool.push(n);
    const tones = pool.filter((n) => this.chord.some((c) => c % 12 === n % 12));
    let i = pool.indexOf(pick(tones.length ? tones.slice(0, Math.max(3, Math.ceil(tones.length * 0.7))) : pool));
    if (!this.motif.length || Math.random() < 0.55) {
      const n = pick([1, 2, 3, 3, 4, 5]);
      this.motif = Array.from({ length: n }, (_, k) => (k ? pick([-3, -2, -1, -1, 1, 1, 2, 4]) : 0));
    } else if (Math.random() < 0.4) this.motif = this.motif.map((x) => -x);
    let at = 0;
    this.motif.forEach((step, k) => {
      i = clamp(i + step, 0, pool.length - 1);
      const loud = rand(0.55, 1) * (k ? 0.85 : 1) * (1 - night * 0.25);
      this.note(m.voice, hz(pool[i]!), t + at, loud);
      if (k === 0 && Math.random() < 0.3) this.note(m.voice, hz(pool[Math.max(0, i - 4)]!), t + at + 0.02, loud * 0.55);
      at += pick([0.55, 0.8, 0.8, 1.2, 1.7, 2.4]) * rand(0.92, 1.12);
    });
    return at;
  }

  private note(voice: Mood['voice'], f: number, t: number, loud: number) {
    const ctx = this.ctx!, rig = this.rig!, g = ctx.createGain(), p = ctx.createStereoPanner();
    p.pan.value = rand(-0.45, 0.45);
    const partials: readonly (readonly [number, number, number])[] =
      voice === 'keys' ? [[1, 1, 3.4], [2.001, 0.34, 2.1], [3.004, 0.13, 1.2], [4.01, 0.05, 0.7]]
      : voice === 'bell' ? [[1, 1, 5], [2.003, 0.22, 3.4], [2.76, 0.16, 2.2], [5.4, 0.05, 0.9]]
      : [[1, 0.9, 6.5], [1.004, 0.5, 6.5], [3.01, 0.08, 3]];
    const attack = voice === 'glass' ? 0.35 : voice === 'keys' ? 0.007 : 0.012;
    for (const [r, a, d] of partials) {
      if (f * r > 9000) continue;
      const o = ctx.createOscillator(), k = ctx.createGain(), len = d * Math.min(1.25, Math.pow(520 / f, 0.4));
      o.frequency.value = f * r;
      k.gain.setValueAtTime(0, t);
      k.gain.linearRampToValueAtTime(a, t + attack);
      k.gain.setTargetAtTime(0, t + attack, len / 4.6);
      o.connect(k).connect(g);
      o.start(t);
      o.stop(t + attack + len * 1.7);
    }
    g.gain.value = 0.062 * loud * Math.min(1, Math.pow(700 / f, 0.35));
    g.connect(p).connect(rig.music);
    for (const [bus, amt] of [[rig.echo, 0.32], [rig.hall, 0.6]] as const) {
      const s = ctx.createGain();
      s.gain.value = amt;
      p.connect(s).connect(bus);
    }
  }

  /** Small voices far off: whistles by day, ticking insects after dark. */
  private wildlife(life: number, night: number, air: number) {
    const now = this.ctx!.currentTime;
    if (now < this.nextCall) return;
    this.nextCall = now + rand(1.4, 7) / (0.35 + life);
    const v = 0.03 * Math.sqrt(air) * rand(0.35, 1), pan = rand(-0.9, 0.9);
    if (Math.random() < night) {
      const f = rand(2600, 4300), n = Math.floor(rand(5, 13)), gap = rand(0.045, 0.075);
      for (let i = 0; i < n; i++) this.tone('sine', f, f * 0.985, now + 0.05 + i * gap, 0.012, 0.03, v * 0.45, { pan, hall: 0.25 });
    } else {
      const base = rand(900, 2100), n = Math.floor(rand(1, 5));
      let t = now + 0.05;
      for (let i = 0; i < n; i++) {
        const f = base * pick([1, 1.125, 1.25, 1.5]), d = rand(0.09, 0.28);
        this.tone('sine', f, f * rand(0.8, 1.3), t, 0.03, d, v, { pan, hall: 0.9 });
        t += d + rand(0.05, 0.2);
      }
    }
  }

  private nextStreet = 0;
  private nextBar = 0;
  private tune: readonly number[] = [];
  /** What a town does now and then: somebody passes overhead, a horn a few streets off, a clock, a tune through a door. */
  private street(town: number, crowd: number, late: number, lively: number) {
    const now = this.ctx!.currentTime, pan = rand(-0.8, 0.8);
    if (now >= this.nextStreet) {
      this.nextStreet = now + rand(2.5, 9) / (0.4 + late * 0.8);
      const what = Math.random(), v = town * rand(0.5, 1);
      if (what < 0.5) {
        // Something with fans going by.
        const f = rand(260, 480);
        this.hiss(true, 'bandpass', f * 1.5, f * 0.8, 0.9, now + 0.05, rand(0.7, 1.3), rand(1.4, 2.6), 0.16 * v, 0.25, pan);
        this.tone('triangle', f * 0.62, f * 0.5, now + 0.05, 1, 1.8, 0.01 * v, { pan, cut: 700, hall: 0.4 });
      } else if (what < 0.68) {
        const f = pick([311, 349, 392]) * rand(0.97, 1.03), n = pick([1, 1, 2]);
        for (let i = 0; i < n; i++) for (const k of [1, 1.26]) this.tone('sawtooth', f * k, f * k * 0.995, now + 0.05 + i * 0.32, 0.03, 0.2, 0.007 * v, { pan, cut: 850, hall: 1.4, hold: n > 1 ? 0.08 : 0.3 });
      } else if (what < 0.8) {
        // The elevated line: a long breath over the joints in the beam.
        this.hiss(true, 'lowpass', 260, 420, 0.5, now + 0.05, 2.2, 3.4, 0.3 * v, 0.3, pan);
        for (let i = 0; i < 6; i++) this.tone('sine', 96, 70, now + 1 + i * 0.42, 0.01, 0.12, 0.02 * v, { pan });
      } else if (what < 0.8 + 0.14 * crowd) {
        // Somebody laughs.
        const f = rand(210, 380);
        for (let i = 0, n = 3 + Math.floor(rand(0, 4)); i < n; i++) this.tone('triangle', f * (1.15 - i * 0.05), f * (0.9 - i * 0.04), now + 0.05 + i * 0.17, 0.03, 0.1, 0.011 * v, { pan, cut: 1500, hall: 0.8 });
      } else if (lively < 0.75) for (let i = 0; i < 2; i++) for (const [k, a] of [[1, 1], [2.76, 0.3], [5.4, 0.1]] as const) this.tone('sine', 392 * k * (i ? 0.75 : 1), 392 * k * (i ? 0.75 : 1), now + 0.05 + i * 1.3, 0.01, 2.6 / Math.sqrt(k), 0.011 * a * v, { pan: 0.4, hall: 1.2 });
    }
    // Music from indoors, bar by bar, with the top taken off by a wall. Quiet stretches in between.
    if (now < this.nextBar) return;
    if (!this.tune.length || Math.random() < 0.12) {
      this.tune = this.tune.length ? [] : Array.from({ length: 8 }, () => (Math.random() < 0.3 ? -99 : pick([0, 3, 5, 7, 10, 12, 15])));
      if (!this.tune.length) { this.nextBar = now + rand(8, 26); return; }
    }
    const beat = 0.27, root = 45, v = 0.02 * town * (0.25 + 0.75 * crowd) * late * (0.4 + 0.6 * lively);
    this.nextBar = now + beat * 8;
    if (v < 0.001) return;
    this.tune.forEach((n, i) => {
      const t = now + 0.12 + i * beat;
      if (i % 2 === 0) this.tone('sine', 82, 44, t, 0.006, 0.14, v * 1.5, { pan: 0.35, cut: 300 });
      if (i % 4 === 0) this.tone('triangle', hz(root - 12), hz(root - 12), t, 0.02, 0.4, v * 1.1, { pan: 0.35, cut: 420 });
      if (n > -99) this.tone('triangle', hz(root + 12 + n), hz(root + 12 + n), t, 0.012, 0.24, v * 0.8, { pan: 0.35, cut: 900, hall: 0.5 });
    });
  }

  // -------------------------------------------------------------- one-shots

  /** Ready to sound right now, or null when audio is missing, blocked or still asleep. */
  private now(): number | null {
    if (!this.ctx || !this.rig || (this.ctx instanceof AudioContext && this.ctx.state !== 'running')) return null;
    return this.ctx.currentTime + 0.008;
  }

  private tone(type: OscillatorType, f0: number, f1: number, t: number, attack: number, decay: number, v: number, o: { pan?: number; hall?: number; cut?: number; hold?: number } = {}) {
    const ctx = this.ctx!, rig = this.rig!, osc = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(), hold = o.hold ?? 0, end = t + attack + hold + decay;
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(f0, 1), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), end);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + attack);
    g.gain.setTargetAtTime(0, t + attack + hold, decay / 4);
    p.pan.value = o.pan ?? 0;
    if (o.cut) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = o.cut;
      osc.connect(lp).connect(g);
    } else osc.connect(g);
    g.connect(p).connect(rig.sfx);
    if (o.hall) {
      const s = ctx.createGain();
      s.gain.value = o.hall;
      p.connect(s).connect(rig.hall);
    }
    osc.start(t);
    osc.stop(end + decay * 0.8);
  }

  private hiss(brown: boolean, type: BiquadFilterType, f0: number, f1: number, q: number, t: number, attack: number, decay: number, v: number, hall = 0, pan = 0) {
    const ctx = this.ctx!, rig = this.rig!, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(), end = t + attack + decay;
    s.buffer = brown ? rig.brown : rig.white;
    s.loop = true;
    b.type = type;
    b.Q.value = q;
    b.frequency.setValueAtTime(f0, t);
    b.frequency.exponentialRampToValueAtTime(f1, end);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + attack);
    g.gain.setTargetAtTime(0, t + attack, decay / 4);
    p.pan.value = pan;
    s.connect(b).connect(g).connect(p).connect(rig.sfx);
    if (hall) {
      const h = ctx.createGain();
      h.gain.value = hall;
      p.connect(h).connect(rig.hall);
    }
    s.start(t, Math.random() * 3);
    s.stop(end + decay * 0.8);
  }

  blip() {
    const t = this.now();
    if (t === null) return;
    this.tone('sine', 1180, 1240, t, 0.004, 0.06, 0.05, { hall: 0.1 });
  }
  confirm() {
    const t = this.now();
    if (t === null) return;
    this.tone('triangle', 587, 587, t, 0.006, 0.14, 0.08, { hall: 0.3 });
    this.tone('triangle', 880, 880, t + 0.085, 0.006, 0.26, 0.08, { hall: 0.4 });
  }
  deny() {
    const t = this.now();
    if (t === null) return;
    this.tone('triangle', 233, 220, t, 0.008, 0.13, 0.12, { cut: 900 });
    this.tone('triangle', 185, 174, t + 0.12, 0.008, 0.2, 0.12, { cut: 800 });
  }
  scan() {
    const t = this.now();
    if (t === null) return;
    this.tone('sine', 420, 1750, t, 0.05, 0.75, 0.075, { hall: 0.8 });
    this.tone('sine', 1260, 5200, t, 0.05, 0.6, 0.016, { hall: 0.8 });
    this.hiss(false, 'bandpass', 600, 5200, 2.2, t, 0.12, 0.8, 0.05, 0.5);
    for (let i = 0; i < 3; i++) this.tone('sine', 1760, 1755, t + 0.85 + i * 0.19, 0.004, 0.2, 0.028 / (1 + i * 0.6), { hall: 0.9, pan: i * 0.3 - 0.3 });
  }
  step(kind: StepKind) {
    const t = this.now();
    if (t === null) return;
    this.left = !this.left;
    const pan = this.left ? -0.14 : 0.14, v = rand(0.75, 1.1), k = rand(0.88, 1.13);
    this.tone('sine', 92 * k, 52, t, 0.004, 0.09, 0.13 * v, { pan });
    if (kind === 'rock') {
      this.hiss(false, 'bandpass', 2300 * k, 1500, 1.3, t, 0.002, 0.055, 0.17 * v, 0.06, pan);
      this.hiss(false, 'highpass', 3800, 3000, 0.7, t + rand(0.03, 0.06), 0.002, 0.03, 0.045 * v, 0, pan);
    } else if (kind === 'snow') {
      // Packed crystals creak rather than crack.
      for (let i = 0; i < 4; i++) this.hiss(false, 'bandpass', rand(1500, 3200), rand(900, 1500), 2.8, t + i * rand(0.018, 0.032), 0.008, 0.06, 0.1 * v, 0, pan);
    } else if (kind === 'sand') {
      this.hiss(false, 'bandpass', 1900 * k, 700, 0.7, t, 0.022, 0.15, 0.11 * v, 0, pan);
    } else {
      this.hiss(true, 'lowpass', 1200 * k, 420, 0.6, t, 0.006, 0.11, 0.42 * v, 0, pan);
      this.hiss(false, 'bandpass', 3400 * k, 2200, 0.9, t + 0.012, 0.02, 0.07, 0.028 * v, 0, pan);
    }
  }
  jump() {
    const t = this.now();
    if (t === null) return;
    this.hiss(true, 'lowpass', 900, 260, 0.6, t, 0.01, 0.16, 0.4);
    this.hiss(false, 'bandpass', 700, 1500, 1, t, 0.03, 0.16, 0.05);
  }
  jet(on: boolean) {
    if (on === this.jetOn) return;
    this.jetOn = on;
    const t = this.now();
    if (t === null) return;
    // Do not wait for the next tick: thrust should answer the key.
    this.to('jet', on ? 0.24 : 0, on ? 0.05 : 0.14);
    if (on) this.hiss(false, 'bandpass', 2400, 900, 0.8, t, 0.006, 0.12, 0.1);
  }
  land(strength: number) {
    const t = this.now();
    if (t === null) return;
    const s = clamp(strength, 0.08, 1);
    this.tone('sine', 78, 34, t, 0.005, 0.34 + s * 0.3, 0.42 * s, {});
    this.hiss(true, 'lowpass', 700 + 900 * s, 120, 0.5, t, 0.004, 0.3 + 0.3 * s, 0.75 * s, 0.15);
    if (s > 0.35) {
      this.tone('triangle', 231, 226, t + 0.03, 0.003, 0.4, 0.035 * s, { hall: 0.2 });
      this.hiss(false, 'bandpass', 1500, 500, 0.8, t + 0.1, 0.05, 0.9, 0.06 * s, 0.1);
    }
  }
  gear() {
    const t = this.now();
    if (t === null) return;
    this.tone('triangle', 130, 124, t, 0.004, 0.07, 0.14, { cut: 900 });
    this.tone('sawtooth', 92, 148, t + 0.06, 0.12, 0.3, 0.05, { cut: 620, hold: 0.95 });
    this.tone('sine', 520, 770, t + 0.06, 0.15, 0.3, 0.011, { hold: 0.9 });
    this.hiss(false, 'bandpass', 2600, 1800, 1.2, t + 0.05, 0.08, 1, 0.024);
    this.hiss(true, 'lowpass', 900, 200, 0.7, t + 1.38, 0.003, 0.14, 0.6, 0.12);
    this.tone('sine', 104, 58, t + 1.38, 0.003, 0.17, 0.24);
  }
  /** One of the recordings of something: `v` how loud, `rate` how fast and so how high. Far things lose their edge before they lose their weight. False if there is nothing to play. */
  private play(k: Takes, t: number, v: number, o: { rate?: number; near?: number; pan?: number; hall?: number; cut?: number; secs?: number } = {}): boolean {
    if (!this.tape.ready) return false;
    if (this.voices > 40 || v < 0.004) return true;
    const take = this.tape.take(k);
    if (!take) return false;
    const ctx = this.ctx!, rig = this.rig!, s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(), near = saturate(o.near ?? 1), cut = Math.min(o.cut ?? 2e4, 700 + 19000 * near ** 1.6);
    s.buffer = take.buf; s.playbackRate.value = (o.rate ?? 1) * rand(0.95, 1.055);
    g.gain.setValueAtTime(v * rand(0.88, 1.1), t);
    if (o.secs) g.gain.setTargetAtTime(0, t + o.secs * 0.6, o.secs * 0.14);
    p.pan.value = clamp(o.pan ?? 0, -1, 1);
    if (cut < 16000) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cut; lp.Q.value = 0.4; s.connect(lp).connect(g); } else s.connect(g);
    g.connect(p).connect(rig.sfx);
    // More of the room and less of the thing, the further off it is.
    const wet = (o.hall ?? 0) + 0.25 * (1 - near);
    if (wet > 0.02) { const h = ctx.createGain(); h.gain.value = wet; p.connect(h).connect(rig.hall); }
    this.voices++;
    s.onended = () => { this.voices--; };
    s.start(t, take.from);
    if (o.secs) s.stop(t + o.secs * 1.3);
    return true;
  }

  // Fights are loud. Nothing here may sound more than a few times in the same instant.
  private guns = 0;
  /** The recorded half of a ship's gun. */
  private shotTape(kind: ShotKind, t: number, v: number, near: number, pan: number): boolean {
    const o = { near, pan }, P = (k: Takes, vol: number, x: Parameters<Audio['play']>[3] = {}, late = 0) => this.play(k, t + late, vol * v, { ...o, ...x });
    switch (kind) {
      case 'gatling': return P('snap', 0.42, { rate: 0.82, secs: 0.2 });
      case 'cannon': return P('bang', 0.5, { rate: 0.72, hall: 0.12 }) && P('thud', 0.34, { rate: 0.6 });
      case 'flak': return P('thud', 0.5, { rate: 0.8 }) && P('burst', 0.24, { rate: 0.8 }, 0.02);
      case 'mortar': return P('deep', 0.6, { rate: 1.5, hall: 0.2 }) && P('thud', 0.5, { rate: 0.5 });
      case 'arc': return P('volt', 0.42, { rate: 0.9, secs: 0.3 });
      case 'swarm': for (let i = 0; i < 4; i++) P('thrust', 0.2, { rate: rand(1.3, 1.9), pan: rand(-0.7, 0.7), secs: 0.8 }, i * 0.08); return P('thud', 0.4, { rate: 0.8 });
      case 'mine': return P('latch', 0.4, { rate: 0.6 }) && P('clang', 0.3, { rate: 0.6 }, 0.05);
      case 'well': return P('field', 0.5, { rate: 0.5, hall: 0.5 });
      case 'nova': return P('boom', 0.6, { rate: 0.7, hall: 0.5 }) && P('beam', 0.4, { rate: 0.5, hall: 0.5 });
      case 'pulse': return P('zap', 0.3, { rate: 0.85 }) && P('thud', 0.16, { rate: 1.2 });
      case 'beam': return P('beam', 0.17, { rate: 0.8, secs: 0.24 });
      case 'missile': return P('thrust', 0.42, { rate: 0.95, hall: 0.15 }) && P('thud', 0.34, { rate: 0.7 });
      default: return P('deep', 0.6, { rate: 0.7, hall: 0.4 }, 0.9) && P('beam', 0.5, { rate: 0.35, hall: 0.5 }, 0.9);
    }
  }
  /** `near` runs from 1 beside the ear to 0 far away. */
  shot(kind: ShotKind, near: number, mine: boolean) {
    const t = this.now();
    if (t === null || near < 0.12 || t - this.guns < (mine ? 0.03 : 0.07)) return;
    this.guns = t;
    const loud = near * (mine ? 1 : 0.55), k = rand(0.94, 1.06), pan = rand(-0.25, 0.25), v = this.shotTape(kind, t, loud, near, pan) ? loud * 0.5 : loud;
    if (kind === 'gatling') {
      this.tone('sine', 260 * k, 70, t, 0.001, 0.06, 0.16 * v, { pan }); this.hiss(false, 'bandpass', 2600 * k, 800, 0.8, t, 0.001, 0.05, 0.13 * v, 0.06, pan);
    } else if (kind === 'mortar') {
      this.tone('sine', 130 * k, 40, t, 0.004, 0.45, 0.42 * v, { pan, hall: 0.2 }); this.tone('triangle', 520 * k, 180, t, 0.01, 0.4, 0.06 * v, { pan, hall: 0.4 });
    } else if (kind === 'arc') {
      this.hiss(false, 'bandpass', 3000 * k, 6200, 3, t, 0.001, 0.13, 0.2 * v, 0.2, pan); this.tone('sawtooth', 92 * k, 70, t, 0.002, 0.16, 0.07 * v, { cut: 2600, pan });
    } else if (kind === 'swarm') {
      this.tone('sine', 110, 44, t, 0.004, 0.3, 0.3 * v, { pan });
      for (let i = 0; i < 8; i++) this.hiss(false, 'bandpass', rand(600, 1100), rand(2800, 5000), 1.4, t + i * 0.04, 0.02, rand(0.4, 0.8), 0.06 * v, 0.2, rand(-0.7, 0.7));
    } else if (kind === 'mine') {
      this.tone('sine', 200, 90, t, 0.002, 0.16, 0.25 * v, { pan }); this.tone('square', 1760, 1760, t + 0.3, 0.002, 0.05, 0.02 * v); this.tone('square', 2349, 2349, t + 0.42, 0.002, 0.07, 0.02 * v);
    } else if (kind === 'well') {
      this.tone('sine', 300, 34, t, 0.01, 1.2, 0.45 * v, { pan, hall: 0.4 }); this.tone('sawtooth', 48, 110, t + 0.3, 0.6, 1.4, 0.07 * v, { cut: 420, hold: 1.4, hall: 0.6 });
    } else if (kind === 'nova') {
      this.hiss(false, 'highpass', 6500, 900, 0.7, t, 0.001, 0.4, 0.3 * v, 0.5); this.tone('sawtooth', 1900, 46, t, 0.001, 0.6, 0.16 * v, { cut: 4200, hall: 0.6 }); this.tone('sine', 88, 24, t, 0.002, 1.3, 0.55 * v, { hall: 0.4 });
    } else if (kind === 'pulse') {
      this.tone('square', 1450 * k, 210, t, 0.002, 0.1, 0.035 * v, { cut: 2600, pan });
      this.tone('sine', 520 * k, 90, t, 0.002, 0.09, 0.08 * v, { pan });
    } else if (kind === 'cannon' || kind === 'flak') {
      this.tone('sine', 190 * k, 38, t, 0.002, 0.24, 0.26 * v, { pan });
      this.hiss(false, 'bandpass', kind === 'flak' ? 1500 : 3200, 500, 0.8, t, 0.001, 0.12, 0.16 * v, 0.1, pan);
    } else if (kind === 'beam') this.tone('sawtooth', 330 * k, 322, t, 0.02, 0.12, 0.035 * v, { cut: 1500, pan });
    else if (kind === 'missile') {
      this.hiss(false, 'bandpass', 500, 2600, 0.8, t, 0.03, 0.9, 0.13 * v, 0.2, pan);
      this.tone('sine', 120, 50, t, 0.004, 0.25, 0.2 * v, { pan });
    } else {
      this.tone('sawtooth', 58, 64, t, 0.9, 0.9, 0.13 * v, { cut: 420, hold: 1.2, hall: 0.4 });
      this.tone('sine', 880, 1320, t, 0.95, 0.4, 0.03 * v, { hall: 0.6 });
      this.hiss(true, 'lowpass', 300, 2400, 0.5, t + 0.9, 0.05, 1.6, 0.5 * v, 0.4);
    }
  }
  /** The recorded half of a hand weapon, with its spent cases if it is yours. */
  private armTape(id: ArmId, t: number, v: number, near: number, pan: number, mine: boolean, power: number): boolean {
    const o = { near, pan }, P = (k: Takes, vol: number, x: Parameters<Audio['play']>[3] = {}, late = 0) => this.play(k, t + late, vol * v, { ...o, ...x });
    const brass = (chance: number, rate = 1, late = 0.42) => { if (mine && Math.random() < chance) P('case', 0.1, { rate, pan: rand(0.2, 0.6), secs: 0.5 }, late + rand(0, 0.12)); };
    switch (id) {
      case 'sidearm': return P('zap', 0.26, { rate: 1.05, hall: 0.05 }) && P('snap', 0.34, { rate: 1.12, hall: 0.08 });
      case 'carbine': brass(0.35, 1.25); return P('snap', 0.42, { rate: 1, hall: 0.06 }) && P('zap', 0.1, { rate: 1.4 });
      case 'scatter': brass(1, 0.72, 0.62); P('load', 0.2, { rate: 1.1, secs: 0.3 }, 0.34); return P('bang', 0.62, { rate: 0.8, hall: 0.16 }) && P('burst', 0.34, { rate: 0.9, secs: 0.5 });
      case 'longrifle': brass(1, 0.85, 0.7); P('latch', 0.2, {}, 0.45); return P('crack', 0.62, { rate: 1.06, hall: 0.4 }) && P('bang', 0.4, { rate: 0.85 });
      case 'breacher': brass(1, 0.55, 0.7); P('load', 0.26, { rate: 0.8, secs: 0.4 }, 0.42); return P('crack', 0.62, { rate: 0.66, hall: 0.25 }) && P('boom', 0.44, { rate: 1.35, secs: 0.7 }) && P('thud', 0.4, { rate: 0.6 });
      case 'gatling': brass(0.4, 1.15); return P('snap', 0.42, { rate: 0.88, secs: 0.17 }) && P('tick', 0.1, { rate: 0.8 });
      case 'arc': return P('volt', 0.4, { rate: 1.1, secs: 0.2 });
      case 'lobber': return P('thud', 0.5, { rate: 0.75 }) && P('punch', 0.3, { rate: 0.8 });
      case 'swarm': for (let i = 0; i < 4; i++) P('thrust', 0.18, { rate: rand(1.5, 2.3), pan: rand(-0.6, 0.6), secs: 0.6 }, i * 0.05); return P('thud', 0.4, { rate: 0.95 });
      case 'flamer': return P('thrust', 0.17, { rate: 1.3, secs: 0.34 }) && (Math.random() > 0.25 || P('fire', 0.4, { secs: 0.7 }));
      case 'frost': return P('gas', 0.2, { rate: 1.25, secs: 0.3 }) && (Math.random() > 0.16 || P('ice', 0.2, { rate: 1.3, secs: 0.5 }));
      case 'rail': { const p = 0.5 + 0.5 * power; return P('crack', 0.6 * p, { rate: 0.8, hall: 0.4 }) && P('beam', 0.42 * p, { rate: 0.7, hall: 0.3 }) && P('volt', 0.24 * p, { rate: 1.4 }, 0.05); }
      case 'disc': return P('blade', 0.36, { rate: 1.2, hall: 0.2 }) && P('whoosh', 0.24, { rate: 1.9, secs: 0.45 });
      case 'well': return P('field', 0.4, { rate: 0.7, hall: 0.4 });
      case 'shove': return P('deep', 0.5, { rate: 1.8, secs: 0.6 }) && P('whoosh', 0.34, { rate: 1.4, secs: 0.5 });
      case 'lift': return P('retro', 0.14, { rate: 1.3, hall: 0.3 }) && P('field', 0.2, { rate: 1.5, secs: 0.4 });
    }
  }
  /** Hand weapons, up close. */
  arm(id: ArmId, near: number, mine: boolean, power = 1) {
    const t = this.now();
    if (t === null || near < 0.08 || t - this.guns < (mine ? 0.03 : 0.05)) return;
    this.guns = t;
    const loud = near * (mine ? 1 : 0.6), k = rand(0.95, 1.05), pan = mine ? 0.08 : rand(-0.5, 0.5), v = this.armTape(id, t, loud, near, pan, mine, power) ? loud * 0.45 : loud;
    if (id === 'sidearm' || id === 'carbine') {
      this.tone('square', (id === 'carbine' ? 1750 : 1250) * k, 240, t, 0.001, 0.08, 0.04 * v, { cut: 3200, pan, hall: 0.12 });
      this.tone('sine', 340 * k, 70, t, 0.001, 0.09, 0.15 * v, { pan });
      this.hiss(false, 'highpass', 5200, 2600, 0.7, t, 0.001, 0.05, 0.06 * v, 0.1, pan);
    } else if (id === 'arc') {
      this.hiss(false, 'bandpass', 3400 * k, 5200, 3, t, 0.002, 0.07, 0.11 * v, 0.15, pan);
      this.tone('sawtooth', 660 * k, 990, t, 0.004, 0.07, 0.022 * v, { cut: 2800, pan, hall: 0.3 });
    } else if (id === 'gatling') {
      this.tone('sine', 230 * k, 60, t, 0.001, 0.06, 0.24 * v, { pan });
      this.hiss(false, 'bandpass', 2900 * k, 900, 0.7, t, 0.001, 0.045, 0.2 * v, 0.1, pan);
    } else if (id === 'lobber' || id === 'swarm') {
      // A cork, and then somebody's cousin going past with a firework.
      this.tone('sine', 150 * k, 62, t, 0.002, 0.16, 0.4 * v, { pan, hall: 0.1 });
      this.hiss(false, 'bandpass', 900, 380, 1.2, t, 0.002, 0.1, 0.2 * v, 0.1, pan);
      if (id === 'swarm') for (let i = 0; i < 6; i++) this.hiss(false, 'bandpass', rand(700, 1200), rand(3000, 5200), 1.6, t + i * 0.035, 0.02, rand(0.3, 0.6), 0.075 * v, 0.2, rand(-0.6, 0.6));
    } else if (id === 'flamer') {
      this.hiss(true, 'lowpass', 900 * k, 380, 0.5, t, 0.03, 0.2, 0.36 * v, 0.05, pan);
      this.hiss(false, 'bandpass', 1500 * k, 700, 0.7, t, 0.03, 0.16, 0.05 * v, 0, pan);
    } else if (id === 'frost') {
      this.hiss(false, 'highpass', 5200 * k, 7600, 0.8, t, 0.02, 0.13, 0.085 * v, 0.12, pan);
      if (Math.random() < 0.3) this.tone('sine', rand(2600, 4300), rand(2400, 4000), t, 0.002, 0.12, 0.014 * v, { hall: 0.5, pan: rand(-0.4, 0.4) });
    } else if (id === 'rail') {
      const p = 0.5 + 0.5 * power;
      this.hiss(false, 'highpass', 7000, 1800, 0.7, t, 0.001, 0.09, 0.3 * v * p, 0.4, pan);
      this.tone('sawtooth', 2600 * k, 60, t, 0.001, 0.22, 0.12 * v * p, { cut: 5200, pan, hall: 0.5 });
      this.tone('sine', 120, 26, t, 0.001, 0.55, 0.5 * v * p, { pan, hall: 0.3 });
    } else if (id === 'disc') {
      this.tone('triangle', 1480 * k, 1470, t, 0.001, 0.5, 0.06 * v, { hall: 0.5, pan }); this.tone('triangle', 2217 * k, 2200, t, 0.001, 0.35, 0.03 * v, { hall: 0.5, pan });
      this.hiss(false, 'bandpass', 1800, 4200, 2.4, t, 0.01, 0.22, 0.1 * v, 0.15, pan);
    } else if (id === 'well') {
      this.tone('sine', 420, 55, t, 0.004, 0.5, 0.3 * v, { pan, hall: 0.4 }); this.tone('triangle', 640, 82, t, 0.004, 0.45, 0.07 * v, { pan, hall: 0.6, cut: 1500 });
    } else if (id === 'shove') {
      this.tone('sine', 88 * k, 28, t, 0.002, 0.4, 0.6 * v, { pan, hall: 0.2 }); this.hiss(true, 'lowpass', 2400, 160, 0.5, t, 0.004, 0.35, 0.8 * v, 0.2, pan);
    } else if (id === 'lift') {
      // The first two notes of something from a hotel.
      this.tone('sine', 523 * k, 530, t, 0.004, 0.2, 0.09 * v, { hall: 0.6, pan }); this.tone('sine', 784 * k, 790, t + 0.09, 0.004, 0.32, 0.08 * v, { hall: 0.7, pan });
      this.tone('sine', 190, 620, t, 0.01, 0.14, 0.12 * v, { pan });
    } else {
      const big = id === 'breacher' ? 1.5 : id === 'longrifle' ? 1.2 : 1;
      this.tone('sine', 210 * k, 34, t, 0.001, 0.22 * big, 0.34 * v, { pan, hall: 0.15 });
      this.hiss(false, 'bandpass', id === 'longrifle' ? 4200 : 2200, 420, 0.6, t, 0.001, 0.13 * big, 0.26 * v, 0.25, pan);
    }
  }
  /** Whatever this one needs doing to it before it will go again. `quiet` for only taking it out. */
  reload(id?: ArmId, quiet = false) {
    const t = this.now();
    if (t === null) return;
    if (this.tape.ready) {
      const P = (k: Takes, at: number, v: number, rate = 1, secs?: number) => this.play(k, t + at, v, { rate, pan: 0.1, secs });
      if (quiet) { if (id === 'disc') P('blade', 0, 0.26, 1.3); else { P('latch', 0.02, 0.24); P('load', 0.14, 0.2, 1.15, 0.25); } return; }
      if (id === 'scatter' || id === 'breacher') { for (let i = 0; i < 3; i++) P('latch', 0.1 + i * 0.19, 0.26, 0.8 + 0.05 * i); P('load', 0.74, 0.36, id === 'breacher' ? 0.72 : 0.92); }
      else if (id === 'arc' || id === 'rail' || id === 'well' || id === 'shove' || id === 'lift') { P('latch', 0.03, 0.26, 0.8); P('volt', 0.3, 0.13, 0.8, 0.4); P('field', 0.42, 0.16, 1.4, 0.6); }
      else if (id === 'flamer' || id === 'frost') { P('gas', 0.04, 0.2, 1.1, 0.5); P('clang', 0.42, 0.24, 0.7); P('load', 0.56, 0.24, 0.9); }
      else if (id === 'disc') { P('blade', 0.05, 0.3); P('slice', 0.4, 0.2, 1.3); }
      else if (id === 'gatling' || id === 'lobber' || id === 'swarm') { P('clang', 0.04, 0.3, 0.6); P('load', 0.25, 0.36, 0.8); P('latch', 0.7, 0.32, 0.75); }
      else { P('latch', 0.03, 0.26, 1.1); P('ting', 0.24, 0.1, 0.8); P('load', 0.36, 0.34, 1.05); }
      return;
    }
    for (const [d, f] of [[0.05, 900], [0.5, 1300], [0.62, 700]] as const) this.hiss(false, 'bandpass', f * 2.2, f, 3, t + d, 0.001, 0.045, 0.13, 0.05);
  }
  private tinked = 0;
  /** Something of yours bounced, burst, stuck or came home. */
  tink(id: ArmId, near: number, hard: number) {
    const t = this.now();
    if (t === null || near < 0.06 || t - this.tinked < 0.03) return;
    this.tinked = t;
    const v = near * (0.35 + 0.65 * hard), pan = rand(-0.4, 0.4);
    if (id === 'lift') { this.tone('sine', 700, 1500, t, 0.001, 0.05, 0.12 * v, { pan }); this.hiss(false, 'highpass', 4000, 7000, 0.7, t, 0.001, 0.04, 0.09 * v); return; }
    if (id === 'well') { this.tone('sine', 40, 74, t, 0.3, 1.2, 0.5 * v, { hold: 1.9, hall: 0.4 }); this.tone('sawtooth', 61, 124, t, 0.5, 1, 0.1 * v, { hold: 1.8, cut: 380, hall: 0.6 }); return; }
    if (this.play(id === 'disc' ? 'ting' : 'clang', t, 0.4 * v, { near, pan, hall: 0.12, rate: id === 'disc' ? 1.5 : 0.8 })) { if (id === 'disc') this.tone('triangle', 1900 * rand(0.92, 1.1), 1850, t, 0.001, 0.4, 0.04 * v, { hall: 0.3, pan }); return; }
    const f = id === 'disc' ? 1900 : id === 'rail' ? 640 : 380;
    this.tone('triangle', f * rand(0.92, 1.1), f * 0.97, t, 0.001, id === 'disc' ? 0.4 : 0.14, 0.1 * v, { hall: 0.3, pan });
    this.hiss(false, 'bandpass', f * 3, f * 2, 2, t, 0.001, 0.04, 0.12 * v, 0.05, pan);
  }
  private thumped = 0;
  /** Somebody meeting the floor. */
  thump(near: number, speed: number) {
    const t = this.now(), v = near * saturate(speed / 9);
    if (t === null || v < 0.05 || t - this.thumped < 0.05) return;
    this.thumped = t;
    const pan = rand(-0.4, 0.4);
    const w = this.play('punch', t, 0.55 * v, { near, pan, rate: 0.75, cut: 3500 }) ? v * 0.5 : v;
    this.tone('sine', 105, 42, t, 0.002, 0.12, 0.34 * w, { pan }); this.hiss(true, 'lowpass', 700, 180, 0.6, t, 0.003, 0.12, 0.6 * w, 0.06, pan);
  }
  private wet = 0;
  /** Wet, and rather dwelt upon. */
  splat(near: number) {
    const t = this.now();
    if (t === null || near < 0.06 || t - this.wet < 0.04) return;
    this.wet = t;
    if (this.play('squish', t, 0.42 * near, { near, rate: rand(0.85, 1.25), pan: rand(-0.3, 0.3) })) { this.play('punch', t, 0.3 * near, { near, rate: 1.1 }); return; }
    this.hiss(true, 'bandpass', 900, 240, 1.4, t, 0.002, 0.07, 0.5 * near); this.hiss(false, 'bandpass', 2400, 900, 1.6, t + 0.012, 0.002, 0.05, 0.06 * near);
  }
  private snapped = 0;
  /** Something coming off somebody. `k` is how much of them. */
  snap(near: number, k: number) {
    const t = this.now();
    if (t === null || near < 0.06 || t - this.snapped < 0.06) return;
    this.snapped = t;
    const pan = rand(-0.35, 0.35), o = { near, pan };
    if (this.play('bone', t, 0.5 * near, { ...o, rate: 1.1 - 0.35 * k })) {
      this.play('chop', t, 0.45 * near, { ...o, rate: 0.95 - 0.25 * k }); this.play('squish', t + 0.03, 0.5 * near, { ...o, rate: 0.85 });
      if (k > 0.6) { this.play('slime', t + 0.05, 0.4 * near, { ...o, secs: 0.7 }); this.play('splash', t + 0.02, 0.24 * near * k, { ...o, rate: 0.8 }); }
      return;
    }
    this.hiss(false, 'bandpass', 2100, 900, 2, t, 0.001, 0.05, 0.4 * near, 0.05, pan); this.hiss(true, 'bandpass', 800, 200, 1.2, t + 0.02, 0.004, 0.2, 0.6 * near, 0.05, pan);
  }
  private flopped = 0;
  /** A piece of somebody, landing. */
  flop(near: number, speed: number) {
    const t = this.now(), v = near * saturate(0.15 + speed / 9);
    if (t === null || v < 0.04 || t - this.flopped < 0.05) return;
    this.flopped = t;
    const o = { near, pan: rand(-0.4, 0.4) };
    if (this.play('squish', t, 0.34 * v, { ...o, rate: 0.75 })) { this.play('punch', t, 0.3 * v, { ...o, rate: 0.9, cut: 2600 }); return; }
    this.hiss(true, 'lowpass', 900, 200, 0.6, t, 0.003, 0.1, 0.5 * v, 0.05, o.pan);
  }
  private screamed = 0;
  /** Everybody has their own voice, more or less, and not everybody gets the whole of it out. */
  scream(near: number, seed: number) {
    const t = this.now();
    if (t === null || near < 0.08 || t - this.screamed < 0.45) return;
    this.screamed = t;
    const own = Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1, o = { near, pan: rand(-0.4, 0.4), hall: 0.12 };
    if (Math.random() < 0.45) this.play('gasp', t, 0.5 * near, { ...o, rate: 0.72 + 0.4 * own });
    else this.play('scream', t, 0.3 * near, { ...o, rate: 0.74 + 0.55 * own, secs: rand(0.5, 1.5) });
  }
  /** The last one down, slowly. */
  /** Things with too many legs. `size` 0.2 for a small one to 2 for one that fills the tunnel; `near` 0 to 1. */
  beast(what: 'chitter' | 'hiss' | 'roar' | 'spit' | 'creak' | 'shriek' | 'die' | 'skitter', near: number, size: number) {
    const t = this.now();
    if (t === null || near < 0.05 || (what === 'skitter' || what === 'chitter' ? t - this.beastly < 0.07 : t - this.beastly < 0.02)) return;
    this.beastly = t;
    const p = 1 / Math.sqrt(size), v = near * near, pan = rand(-0.4, 0.4), hall = 0.35;
    if (what === 'skitter') { for (let i = 0; i < 3; i++) this.hiss(false, 'bandpass', 3400 * p * rand(0.7, 1.2), 2200, 6, t + i * rand(0.03, 0.05), 0.001, 0.018, 0.05 * v, 0.2, pan); return; }
    if (what === 'chitter') { const n = 4 + ((Math.random() * 5) | 0); for (let i = 0; i < n; i++) this.tone('square', 1500 * p * rand(0.8, 1.3), 620 * p, t + i * rand(0.032, 0.05), 0.002, 0.024, 0.022 * v, { pan, hall, cut: 3800 }); return; }
    if (what === 'creak') { for (let i = 0; i < 5; i++) this.tone('sawtooth', rand(90, 150) * p, 60, t + i * 0.07 + rand(0, 0.03), 0.002, 0.03, 0.07 * v, { pan, hall, cut: 1400 }); return; }
    if (what === 'spit') { this.hiss(true, 'bandpass', 420, 1500, 2, t, 0.01, 0.16, 0.5 * v, hall, pan); this.tone('sine', 190 * p, 520 * p, t, 0.01, 0.12, 0.13 * v, { pan, hall }); return; }
    if (what === 'hiss') { this.hiss(false, 'bandpass', 2600 * p, 5200 * p, 1.2, t, 0.09, 0.42, 0.13 * v, hall, pan); return; }
    if (what === 'shriek') { this.tone('sawtooth', 900 * p, 2300 * p, t, 0.04, 0.26, 0.07 * v, { pan, hall: 0.6, cut: 4200 }); this.tone('sawtooth', 960 * p, 1700 * p, t + 0.03, 0.03, 0.4, 0.05 * v, { pan, hall: 0.6, cut: 3000 }); this.hiss(false, 'bandpass', 3000, 1600, 2, t, 0.05, 0.4, 0.09 * v, 0.5, pan); return; }
    if (what === 'die') { this.tone('sawtooth', 620 * p, 110 * p, t, 0.01, 0.5, 0.08 * v, { pan, hall, cut: 2200 }); this.hiss(true, 'bandpass', 900, 200, 1.5, t, 0.01, 0.5, 0.4 * v, hall, pan); return; }
    // From somewhere lower than a throat ought to go.
    for (const [f, k] of [[62, 1], [93, 0.6], [147, 0.4]] as const) this.tone('sawtooth', f * p * 1.5, f * p * 0.8, t, 0.12, 0.9, 0.16 * k * v, { pan, hall: 0.6, cut: 700 + 500 * p, hold: 0.2 * size });
    this.hiss(true, 'bandpass', 340 * p, 180 * p, 2.4, t, 0.1, 1 + 0.3 * size, 0.9 * v, 0.6, pan); this.hiss(false, 'bandpass', 1500 * p, 700, 1.4, t + 0.05, 0.1, 0.8, 0.06 * v, 0.5, pan);
  }
  private beastly = -1;
  hush() { const t = this.now(); if (t !== null) { this.tone('sine', 72, 30, t, 0.01, 1.1, 0.4, { hall: 0.4 }); this.hiss(true, 'lowpass', 600, 90, 0.6, t, 0.05, 1, 0.3, 0.3); } }
  /** Loops, 0 to 1: a barrel up to speed, a charge building, and something burning. */
  whirr(spin: number, charge: number, fire: number) {
    if (this.now() === null) return;
    this.to('whirr', 0.05 * saturate(spin * 1.6), 0.05); this.to('whirrF', 70 + 210 * spin, 0.05);
    this.to('charge', charge > 0.01 ? 0.02 + 0.045 * charge : 0, 0.03); this.to('chargeF', 160 * 2 ** (charge * 3.2), 0.03);
    this.to('burn', 0.2 * saturate(fire), 0.12);
  }
  // ---- Mining: the cutter, the rock, and what comes of it.
  /** Every frame. `bite` is how well it is eating, `heat` how long there is left of that. */
  cutter(on: number, bite: number, heat: number) {
    if (this.now() === null) return;
    this.to('cut', on ? 0.028 + 0.02 * bite : 0, on ? 0.03 : 0.07); this.to('cutF', 118 + 96 * bite + 60 * heat, 0.08);
    this.to('cutHum', on ? 0.05 + 0.03 * bite : 0, 0.05); this.to('cutHumF', 59 + 48 * bite, 0.1);
    this.to('sizz', on ? 0.035 + 0.2 * bite : 0, 0.05); this.to('sizzF', 1700 + 2600 * bite, 0.12);
    this.to('squeal', on * Math.max(0, heat - 0.55) * 0.055, 0.05); this.to('squealF', 700 + 1500 * heat, 0.05);
  }
  cutOn() { const t = this.now(); if (t !== null) { this.play('beam', t, 0.14, { rate: 1.5, secs: 0.3 }); this.tone('sawtooth', 90, 240, t, 0.004, 0.16, 0.04, { cut: 1600 }); } }
  cutHot() { const t = this.now(); if (t !== null) { this.play('gas', t, 0.34, { rate: 0.9 }); this.tone('square', 520, 150, t, 0.003, 0.34, 0.05, { cut: 1500 }); this.hiss(false, 'highpass', 3600, 1800, 0.7, t, 0.01, 1.5, 0.12, 0.1); } }
  /** A piece of rock giving up. */
  crack(near: number, crystal: boolean, size: number) {
    const t = this.now();
    if (t === null || near < 0.04) return;
    const v = near * clamp(0.45 + 0.4 * size, 0.4, 1), pan = rand(-0.25, 0.25);
    this.play('thud', t, 0.5 * v, { near, rate: rand(0.62, 0.85), pan }); this.hiss(false, 'bandpass', rand(1500, 2400), 420, 0.9, t, 0.001, 0.13, 0.34 * v, 0.12, pan);
    this.hiss(true, 'lowpass', 900, 140, 0.6, t + 0.02, 0.004, 0.55, 0.5 * v, 0.15, pan); this.tone('sine', 88, 34, t, 0.002, 0.24, 0.3 * v, { pan });
    for (let i = 0; i < 5; i++) this.hiss(false, 'bandpass', rand(900, 2800), rand(400, 900), 2.2, t + 0.08 + 0.55 * Math.random(), 0.001, rand(0.03, 0.09), rand(0.04, 0.12) * v, 0.1, clamp(pan + rand(-0.5, 0.5), -1, 1));
    if (crystal) for (let i = 0; i < 7; i++) { const h = rand(1500, 4600); this.tone('sine', h, h * 0.985, t + rand(0, 0.35), 0.001, rand(0.15, 0.6), 0.03 * v, { hall: 0.35, pan: rand(-0.5, 0.5) }); }
  }
  private pebbled = 0;
  pebble(v: number, crystal: boolean) {
    const t = this.now();
    if (t === null || v < 0.04 || t - this.pebbled < 0.045) return;
    this.pebbled = t;
    if (crystal) this.tone('sine', rand(2200, 4200), 2000, t, 0.001, 0.12, 0.03 * v, { hall: 0.2, pan: rand(-0.4, 0.4) }); else this.hiss(false, 'bandpass', rand(700, 1500), 380, 2, t, 0.001, 0.05, 0.2 * v, 0.05, rand(-0.4, 0.4));
  }
  private picked = 0; private rung = 0;
  /** Something into the pack: a run of them climbs a scale, and dearer things ring longer. */
  pick(worth: number) {
    const t = this.now();
    if (t === null) return;
    this.rung = t - this.picked < 1.1 ? Math.min(this.rung + 1, 9) : 0;
    this.picked = t;
    const f = 440 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21][this.rung]! / 12);
    this.tone('triangle', f, f, t, 0.003, 0.13, 0.075, { hall: 0.12 });
    if (worth > 40) this.tone('sine', f * 2, f * 2, t + 0.03, 0.003, 0.4, 0.035, { hall: 0.4 });
  }
  /** A charge that is thinking about it. `k` 0 to 1. */
  fuse(near: number, k: number) { const t = this.now(); if (t !== null) this.tone('square', 900 + 700 * k, 900 + 700 * k, t, 0.002, 0.06, 0.07 * near ** 0.7, { cut: 3200, hall: 0.05 }); }
  /** A shot of yours went home. */
  strike(down: boolean, kind: 'shield' | 'body' | 'head' | 'wall' = 'body') {
    const t = this.now();
    if (t === null) return;
    const r = rand(0.97, 1.04);
    if (down) { this.tone('sine', 1320, 660, t, 0.001, 0.16, 0.08); this.tone('sine', 190, 62, t, 0.001, 0.2, 0.2); this.tone('triangle', 1980, 1320, t + 0.045, 0.001, 0.14, 0.035); return; }
    // Glass for a shield, a knock for a body, a bell for a head.
    if (kind === 'shield') { this.tone('triangle', 3100 * r, 2300, t, 0.001, 0.05, 0.022); this.tone('sine', 1650 * r, 1250, t, 0.001, 0.06, 0.03); }
    else if (kind === 'head') { this.tone('sine', 2640 * r, 2600, t, 0.001, 0.12, 0.05); this.tone('triangle', 3960 * r, 3900, t, 0.001, 0.06, 0.02); }
    else { this.tone('sine', 2100 * r, 1900, t, 0.001, 0.035, 0.038); this.tone('sine', 420 * r, 180, t, 0.001, 0.05, 0.07); }
  }
  /** Working on a lock: quicker and higher the nearer it is. */
  lockTick(k: number) { const t = this.now(); if (t !== null) this.tone('square', 760 + 620 * k, 760 + 620 * k, t, 0.002, 0.03, 0.013 + 0.012 * k, { cut: 2600 }); }
  lockOn() {
    const t = this.now();
    if (t === null) return;
    for (const d of [0, 0.09]) { this.tone('square', 1568, 1568, t + d, 0.002, 0.06, 0.03, { cut: 3200, hall: 0.12 }); this.tone('sine', 2349, 2349, t + d, 0.002, 0.07, 0.035, { hall: 0.2 }); }
    this.tone('sine', 1568, 1568, t + 0.18, 0.004, 0.3, 0.045, { hall: 0.3 });
  }
  lockHum() { const t = this.now(); if (t !== null) this.tone('sine', 1568, 1562, t, 0.01, 0.09, 0.016, { hall: 0.1 }); }
  lockOff() { const t = this.now(); if (t !== null) this.tone('triangle', 880, 392, t, 0.004, 0.22, 0.05, { hall: 0.15 }); }
  /** One more name on the list. */
  paint(n: number) { const t = this.now(); if (t !== null) { const f = 880 * Math.pow(2, (n * 2) / 12); this.tone('square', f, f, t, 0.002, 0.05, 0.028, { cut: 3400, hall: 0.1 }); this.tone('sine', f * 2, f * 2, t, 0.002, 0.06, 0.02); } }
  /** Something is coming, and how soon. */
  warnMissile(k: number) { const t = this.now(); if (t !== null) { this.tone('square', 980 + 520 * k, 940 + 500 * k, t, 0.002, 0.05, 0.035 + 0.02 * k, { cut: 2400 }); this.tone('triangle', 490 + 260 * k, 470, t, 0.002, 0.05, 0.05); } }
  flares() {
    const t = this.now();
    if (t === null) return;
    for (let i = 0; i < 6; i++) { const p = rand(-0.5, 0.5); if (!this.play('thud', t + i * 0.07, 0.16, { rate: 1.5, pan: p, secs: 0.2 })) this.tone('sine', 240, 90, t + i * 0.07, 0.002, 0.08, 0.14, { pan: p }); this.hiss(false, 'highpass', 3600, 1800, 0.7, t + i * 0.07, 0.004, rand(0.4, 0.8), 0.045, 0.15, p); }
  }
  racked() { const t = this.now(); if (t !== null) { if (!this.play('load', t, 0.26, { rate: 0.8, secs: 0.5 })) this.tone('triangle', 330, 220, t, 0.003, 0.1, 0.1); this.tone('sine', 1175, 1175, t + 0.16, 0.003, 0.09, 0.03); } }
  private pinged = 0;
  /** A shot of the player's arriving: glassy off a shield, a knock on bare hull. */
  ping(shield: boolean, k: number) {
    const t = this.now();
    if (t === null || t - this.pinged < 0.055) return;
    this.pinged = t;
    const r = rand(0.96, 1.05);
    if (shield) { this.tone('sine', 1900 * r, 1500, t, 0.001, 0.07, 0.022 + 0.03 * k, { hall: 0.12 }); this.tone('triangle', 3300 * r, 2500, t, 0.001, 0.04, 0.012); }
    else { this.tone('sine', 330 * r, 130, t, 0.001, 0.08, 0.1 + 0.14 * k); this.hiss(false, 'bandpass', 2700 * r, 1300, 1.6, t, 0.001, 0.05, 0.06 + 0.08 * k); if (k > 0.5) this.play('clang', t, 0.2, { rate: 0.8 }); }
  }
  /** That was the last of them. */
  felled() {
    const t = this.now();
    if (t === null) return;
    this.tone('sine', 220, 70, t, 0.002, 0.3, 0.26); [523, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, t + 0.1 + i * 0.07, 0.004, 0.24, 0.05, { hall: 0.35 }));
  }
  /** Something found its way into the hold. */
  scoop() { const t = this.now(); if (t !== null) { this.play('latch', t, 0.24, { rate: 0.9 }); this.tone('sine', 660, 990, t, 0.004, 0.12, 0.07, { hall: 0.25 }); this.tone('sine', 1320, 1320, t + 0.1, 0.004, 0.18, 0.045, { hall: 0.35 }); } }
  private banged = 0;
  boom(size: number, near: number) {
    const t = this.now();
    if (t === null || near < 0.06 || t - this.banged < 0.06) return;
    this.banged = t;
    const big = clamp(Math.log2(Math.max(size, 4)) / 9, 0.2, 1), v = clamp(near * (0.5 + big), 0, 1);
    if (this.play('boom', t, 0.62 * v, { near, rate: 1.25 - 0.6 * big, hall: 0.18, pan: rand(-0.3, 0.3) })) this.play('deep', t, 0.6 * v, { near, rate: 1.4 - 0.7 * big, hall: 0.15 });
    this.tone('sine', 95 - 45 * big, 24, t, 0.004, 0.5 + 2.4 * big, 0.45 * v, { hall: 0.2 });
    this.hiss(true, 'lowpass', 1800, 80, 0.5, t, 0.004, 0.5 + 2.2 * big, 0.8 * v, 0.3);
    this.hiss(false, 'bandpass', 3800, 400, 0.7, t, 0.002, 0.35 + big * 0.5, 0.13 * v, 0.2);
  }
  /** Something large, giving way. */
  rumble(size: number, near: number, kind: 'thud' | 'crack' | 'roar') {
    const t = this.now();
    if (t === null || near < 0.04) return;
    const big = clamp(size / 60, 0.1, 1), v = clamp(near * (0.55 + big), 0, 1), late = (1 / near - 1) * 0.25;
    if (kind === 'thud') { this.tone('sine', 62, 27, t + late, 0.004, 0.5, 0.34 * v); this.hiss(true, 'lowpass', 520, 90, 0.5, t + late, 0.01, 0.7, 0.5 * v, 0.2); return; }
    this.hiss(true, 'lowpass', kind === 'roar' ? 260 : 900, kind === 'roar' ? 620 : 70, 0.5, t + late, kind === 'roar' ? 0.9 : 0.01, kind === 'roar' ? 7 + 6 * big : 4 + 4 * big, 0.95 * v, 0.35);
    this.tone('sine', 44, 21, t + late, 0.02, 2 + 3 * big, 0.42 * v, { hall: 0.3 });
    if (kind === 'crack') for (let i = 0; i < 9; i++) this.hiss(false, 'bandpass', rand(700, 2600), rand(200, 500), 1.4, t + late + Math.random() ** 1.6 * 3.5, 0.003, rand(0.1, 0.5), rand(0.05, 0.16) * v, 0.3, rand(-0.7, 0.7));
    else for (let i = 0; i < 6; i++) this.tone('sawtooth', rand(60, 130), rand(30, 55), t + late + i * rand(0.15, 0.4), 0.06, rand(0.4, 1.1), 0.05 * v, { cut: 420, hall: 0.4, pan: rand(-0.5, 0.5) });
  }
  /** Hull along a wall. */
  scrape(v: number) {
    const t = this.now();
    if (t === null) return;
    this.hiss(false, 'bandpass', rand(1400, 2600), rand(700, 1300), 2.4, t, 0.015, 0.28, 0.2 * v, 0.1, rand(-0.4, 0.4));
    this.tone('sawtooth', rand(150, 240), rand(110, 170), t, 0.02, 0.24, 0.045 * v, { cut: 1300 });
  }
  /** A wall is coming. Quicker and higher as it does. */
  close(k: number) { const t = this.now(); if (t !== null) this.tone('triangle', 620 + 420 * k, 600 + 400 * k, t, 0.004, 0.07, 0.035 + 0.05 * k, { hall: 0.05 }); }
  /** The town's own warning, which is very good. */
  siren(v: number) {
    const t = this.now();
    if (t === null) return;
    for (let i = 0; i < 4; i++) { this.tone('triangle', 330, 520, t + i * 2.2, 0.5, 1.3, 0.035 * v, { hall: 0.7, hold: 0.5, pan: -0.5 }); this.tone('triangle', 415, 655, t + i * 2.2, 0.5, 1.3, 0.022 * v, { hall: 0.7, hold: 0.5, pan: -0.4 }); }
  }
  private crunched = 0;
  /** Metal meeting something. `force` 0 to 1, `near` 0 to 1, `soft` for a person or a bush, who do not clang. */
  crash(force: number, near = 1, soft = false) {
    const t = this.now(), f = clamp(force, 0, 1), v = near * (0.25 + 0.75 * f);
    if (t === null || v < 0.04 || t - this.crunched < 0.05) return;
    this.crunched = t;
    const pan = rand(-0.4, 0.4);
    this.tone('sine', 120 - 50 * f, 32, t, 0.003, 0.18 + 0.35 * f, (soft ? 0.3 : 0.5) * v, { pan });
    if (soft) { this.hiss(true, 'lowpass', 900, 200, 0.6, t, 0.002, 0.14, 0.4 * v, 0.05, pan); return; }
    this.hiss(false, 'bandpass', 1700 + 900 * f, 380, 0.7, t, 0.002, 0.16 + 0.4 * f, 0.42 * v, 0.12, pan);
    this.hiss(true, 'lowpass', 2600, 160, 0.6, t, 0.002, 0.25 + 0.5 * f, 0.7 * v, 0.15, pan);
    // Panels ring at notes nobody chose.
    for (let i = 0; i < 2 + Math.round(4 * f); i++) { const h = rand(240, 1500); this.tone(i & 1 ? 'triangle' : 'square', h, h * rand(0.7, 0.96), t + rand(0, 0.03 + 0.12 * f), 0.002, rand(0.08, 0.35), 0.035 * v, { cut: 2600, pan: clamp(pan + rand(-0.3, 0.3), -1, 1) }); }
    if (f > 0.45) this.glass(near * f);
  }
  glass(near: number) {
    const t = this.now();
    if (t === null || near < 0.05) return;
    for (let i = 0; i < 3; i++) this.play('glass', t + i * 0.06, 0.3 * near, { near, rate: 1 + 0.25 * i, pan: rand(-0.5, 0.5) });
    this.hiss(false, 'highpass', 5200, 2600, 0.8, t + 0.02, 0.002, 0.3, 0.14 * near, 0.15);
    for (let i = 0; i < 9; i++) { const h = rand(2300, 6800); this.tone('sine', h, h * 0.97, t + 0.03 + rand(0, 0.5) ** 1.5, 0.001, rand(0.05, 0.22), 0.026 * near, { hall: 0.15, pan: rand(-0.6, 0.6) }); }
  }
  /** Somebody in a car has an opinion. Every car has its own two notes. */
  horn(seed: number, near: number, long = false) {
    const t = this.now();
    if (t === null || near < 0.05) return;
    const f = 300 + 190 * seed, n = long ? 1 : 1 + Math.floor(seed * 7.3) % 3;
    for (let i = 0; i < n; i++) for (const k of [1, seed < 0.5 ? 1.26 : 1.335]) this.tone('sawtooth', f * k, f * k * 0.995, t + i * 0.24, 0.012, 0.09, 0.05 * near, { hold: long ? 0.7 : n > 1 ? 0.09 : 0.3, cut: 1500, hall: 0.12, pan: rand(-0.3, 0.3) });
  }
  /** Loops of a rover, once a frame: whether it is awake, how fast its wheels turn (m/s), how hard it is trying, how much ground is going by and how hard that is (0 powder, 1 stone), and its jets. */
  rover(on: number, wheel: number, load: number, tyre: number, hard: number, jets: number) {
    if (this.now() === null) return;
    const v = Math.abs(wheel), f = 44 + v * 4.6 + load * 14;
    this.to('rov', on * (0.028 + 0.075 * saturate(load) + 0.02 * saturate(v / 30)), 0.07); this.to('rovLp', 300 + 900 * saturate(load) + v * 26, 0.08); this.to('rovA', f, 0.07); this.to('rovB', f * 2.013, 0.07);
    this.to('rovW', on * 0.012 * saturate(v / 14) * (0.35 + 0.65 * load), 0.1); this.to('rovWf', 260 + v * 46, 0.09);
    this.to('rovT', 0.32 * saturate(tyre), 0.06); this.to('rovTf', 160 + 620 * hard + v * 9, 0.1); this.to('rovJ', 0.26 * saturate(jets), 0.05);
  }
  /** Loops: bodywork on stone and tyres on nothing much, 0 to 1. */
  rub(scrape: number, squeal: number) {
    if (this.now() === null) return;
    this.to('scrape', 0.3 * saturate(scrape), 0.03); this.to('scrapeF', 1300 + 1900 * saturate(scrape), 0.05);
    this.to('squeal', 0.075 * saturate(squeal), 0.05); this.to('squealF', 700 + 260 * saturate(squeal), 0.12); this.to('squealG', 990 + 300 * saturate(squeal), 0.12);
  }
  hit(shield: boolean) {
    const t = this.now();
    if (t === null) return;
    if (shield) {
      this.tone('sine', 980, 420, t, 0.002, 0.2, 0.06, { hall: 0.4, pan: rand(-0.6, 0.6) });
      this.tone('triangle', 1960, 700, t, 0.002, 0.12, 0.022, { hall: 0.4 });
    } else {
      this.tone('sine', 120, 40, t, 0.002, 0.22, 0.32, { pan: rand(-0.5, 0.5) });
      this.hiss(false, 'bandpass', 2400, 600, 1.1, t, 0.001, 0.14, 0.16, 0.1, rand(-0.6, 0.6));
      this.play('clang', t, 0.3, { rate: 0.6, pan: rand(-0.5, 0.5) });
    }
  }
  dry() {
    const t = this.now();
    if (t !== null && !this.play('latch', t, 0.22, { rate: 1.5, secs: 0.12 })) this.tone('square', 210, 190, t, 0.002, 0.05, 0.035, { cut: 900 });
  }
  alarm() {
    const t = this.now();
    if (t === null) return;
    for (let i = 0; i < 3; i++) this.tone('triangle', 740, 560, t + i * 0.24, 0.01, 0.17, 0.09, { hall: 0.2 });
  }
  /** The beam: a minute of the lowest note there is. */
  doom() {
    const t = this.now();
    if (t === null) return;
    [24, 31, 36.03, 43].forEach((n, i) => this.tone(i ? 'sawtooth' : 'sine', hz(n), hz(n - 0.4), t, 1.6, 12, i ? 0.07 : 0.32, { hold: 24, cut: 260 + i * 160, hall: 0.7, pan: (i - 1.5) * 0.4 }));
    this.hiss(true, 'lowpass', 160, 620, 0.6, t, 2.5, 30, 0.55, 0.5);
  }
  /** A three-second climb. */
  warpCharge() {
    const t = this.now();
    if (t === null) return;
    [55, 82.5, 110, 164.8].forEach((f, i) => this.tone(i % 2 ? 'triangle' : 'sawtooth', f, f * 4, t, 2.7, 0.5, 0.07, { cut: 500 + i * 500, hall: 0.4, pan: (i - 1.5) * 0.3 }));
    this.hiss(false, 'bandpass', 180, 5200, 1.4, t, 2.8, 0.45, 0.12, 0.4);
    for (let i = 0; i < 14; i++) this.tone('sine', 440 * 1.06 ** i, 440 * 1.06 ** (i + 1), t + 3 * (1 - 0.86 ** (i + 1)) * 1.02, 0.008, 0.12, 0.02, { hall: 0.6, pan: i % 2 ? 0.5 : -0.5 });
  }
  warpArrive() {
    const t = this.now();
    if (t === null) return;
    this.tone('sine', 86, 27, t, 0.008, 2.3, 0.45, { hall: 0.15 });
    this.hiss(true, 'lowpass', 3200, 90, 0.5, t, 0.008, 2.1, 0.7, 0.3);
    this.hiss(false, 'bandpass', 6000, 500, 0.7, t, 0.01, 1.5, 0.1, 0.5);
    [50, 57, 64, 69, 76].forEach((n, i) => this.tone('triangle', hz(n), hz(n), t + 0.25 + i * 0.09, 0.5, 3.4, 0.032, { hall: 0.9, pan: (i - 2) * 0.3, cut: 2200 }));
  }
  discover() {
    const t = this.now();
    if (t === null) return;
    [62, 69, 74, 78, 81, 86].forEach((n, i) => {
      this.tone('sine', hz(n), hz(n), t + i * 0.12, 0.008, 1.7, 0.055, { hall: 0.8, pan: (i - 2.5) * 0.16 });
      this.tone('sine', hz(n) * 2.004, hz(n) * 2, t + i * 0.12, 0.006, 0.8, 0.014, { hall: 0.7 });
    });
    for (const n of [50, 57, 66]) this.tone('triangle', hz(n), hz(n), t, 0.35, 2.6, 0.036, { hall: 0.6, cut: 1200 });
  }
  /** Something old and very large takes notice. */
  monolith() {
    const t = this.now();
    if (t === null) return;
    [36, 48, 49.02, 55, 60.3, 66, 67.1].forEach((n, i) => this.tone(i ? 'triangle' : 'sine', hz(n), hz(n + rand(-0.25, 0.25)), t + i * 0.32, 2.4, 4.5, i ? 0.045 : 0.19, { hall: 0.95, hold: 1.8, cut: 700 + i * 130, pan: i ? rand(-0.8, 0.8) : 0 }));
    this.tone('sine', 41, 30, t, 0.03, 3.2, 0.28, { hall: 0.3 });
    this.hiss(true, 'bandpass', 220, 640, 4, t + 0.5, 3, 3.5, 0.3, 0.8);
  }
  // ---- Old stone. `near` is 0 to 1 throughout.
  /** One note out of a rock. */
  chime(midi: number, near: number, long = 1, pan = 0) {
    const t = this.now();
    if (t === null || near < 0.02) return;
    for (const [k, v, d] of [[1, 0.11, 2.2], [2.01, 0.035, 1.3], [3.02, 0.012, 0.7], [0.5, 0.05, 1.6]] as const) this.tone(k < 1 ? 'triangle' : 'sine', hz(midi) * k, hz(midi) * k * 0.999, t, 0.008, d * long, v * near, { hall: 0.7, pan });
    this.hiss(false, 'bandpass', 2600, 1500, 1.4, t, 0.001, 0.03, 0.05 * near, 0.1, pan);
  }
  /** Something heavy being dragged over something else that is heavy. */
  grind(near: number, secs: number) {
    const t = this.now();
    if (t === null || near < 0.02) return;
    this.hiss(true, 'lowpass', 240, 420, 0.8, t, 0.25, secs, 0.85 * near, 0.35); this.hiss(false, 'bandpass', 620, 380, 2.2, t, 0.3, secs * 0.9, 0.07 * near, 0.2);
    for (let i = 0, n = Math.ceil(secs * 7); i < n; i++) this.hiss(false, 'bandpass', rand(300, 900), rand(160, 340), 1.8, t + 0.1 + (i / n) * secs * 0.85 + rand(0, 0.08), 0.004, rand(0.05, 0.16), rand(0.05, 0.15) * near, 0.25, rand(-0.3, 0.3));
    this.tone('sine', 48, 38, t, 0.3, secs, 0.24 * near); this.tone('sine', 66, 30, t + secs * 0.92, 0.004, 0.5, 0.34 * near, { hall: 0.3 });
  }
  /** The hum old places have when nobody else is talking. */
  drone(midi: number, near: number, secs = 7) {
    const t = this.now();
    if (t === null || near < 0.02) return;
    for (const [k, v] of [[1, 0.1], [1.5, 0.035], [2.004, 0.03], [3.01, 0.008]] as const) this.tone('sine', hz(midi) * k, hz(midi) * k * rand(0.997, 1.003), t + rand(0, 0.5), secs * 0.35, secs * 0.4, v * near, { hold: secs * 0.3, hall: 0.8, pan: rand(-0.4, 0.4) });
  }
  /** An old machine: waking, winding itself up for something, or letting go of it. */
  machine(what: 'wake' | 'wind' | 'beam' | 'step' | 'stop', near: number, secs = 1) {
    const t = this.now();
    if (t === null || near < 0.02) return;
    if (what === 'wake') { this.tone('sawtooth', 38, 92, t, 0.9, 0.7, 0.13 * near, { cut: 700, hall: 0.4, hold: 0.4 }); [60, 63, 69].forEach((n, i) => this.tone('triangle', hz(n), hz(n), t + 0.7 + i * 0.22, 0.01, 0.7, 0.07 * near, { hall: 0.6 })); this.grind(near * 0.5, 1.2); }
    else if (what === 'wind') { this.tone('sawtooth', 150, 620, t, secs * 0.9, 0.08, 0.05 * near, { cut: 2200, hall: 0.3 }); this.tone('sine', 300, 1500, t, secs * 0.95, 0.06, 0.06 * near, { hall: 0.3 }); }
    else if (what === 'beam') { this.tone('sawtooth', 210, 204, t, 0.02, 0.2, 0.09 * near, { cut: 2600, hold: secs, hall: 0.3 }); this.tone('square', 417, 410, t, 0.02, 0.2, 0.035 * near, { cut: 3000, hold: secs }); this.hiss(false, 'bandpass', 3400, 3000, 1.4, t, 0.02, secs + 0.2, 0.08 * near, 0.2); }
    else if (what === 'step') { this.tone('sine', 92, 40, t, 0.003, 0.16, 0.28 * near); this.hiss(false, 'bandpass', 900, 400, 1.3, t, 0.002, 0.09, 0.12 * near, 0.1); this.tone('triangle', rand(380, 460), 300, t, 0.003, 0.06, 0.02 * near, { hall: 0.2 }); }
    else { this.tone('sawtooth', 320, 28, t, 0.01, 1.5, 0.12 * near, { cut: 900, hall: 0.5 }); [69, 63, 57, 50].forEach((n, i) => this.tone('triangle', hz(n), hz(n - 0.4), t + i * 0.16, 0.01, 0.5, 0.06 * near, { hall: 0.7 })); }
  }
  /** Something with legs, or wings, and what it thinks. `seed` is its voice and `size` how big a chest it comes out of. */
  steed(what: 'hoof' | 'snort' | 'call' | 'ask' | 'stamp' | 'wing' | 'brush' | 'happy' | 'grumble', near: number, size: number, seed = 0) {
    const t = this.now();
    if (t === null || near < 0.02) return;
    const h = (k: number) => { const x = Math.sin(seed * 12.9 + k * 78.2) * 43758.5; return x - Math.floor(x); }, base = (320 + 260 * h(1)) / Math.pow(Math.max(0.6, size), 0.75), v = near * near, wave: OscillatorType = h(2) < 0.5 ? 'sawtooth' : 'triangle', cut = 700 + 900 * h(3);
    if (what === 'hoof') { const k = rand(0.85, 1.15) / Math.sqrt(size); this.tone('sine', 120 * k, 52 * k, t, 0.003, 0.08, 0.13 * v, {}); this.hiss(true, 'lowpass', 900 * k, 260, 0.7, t, 0.003, 0.07, 0.26 * v); }
    else if (what === 'stamp') { this.tone('sine', 92 / Math.sqrt(size), 38, t, 0.004, 0.2, 0.3 * v, {}); this.hiss(true, 'lowpass', 700, 180, 0.6, t, 0.004, 0.16, 0.5 * v, 0.1); }
    else if (what === 'snort') { this.hiss(false, 'bandpass', 900 + 500 * h(4), 420, 0.9, t, 0.02, 0.28, 0.2 * v, 0.08); this.hiss(true, 'lowpass', 500, 200, 0.8, t + 0.05, 0.03, 0.22, 0.3 * v); }
    else if (what === 'wing') this.hiss(true, 'lowpass', 620 / Math.sqrt(size / 2), 170, 0.6, t, 0.09, 0.24, 0.55 * v, 0.05);
    else if (what === 'brush') this.hiss(false, 'bandpass', 2600, 1700, 0.8, t, 0.12, 0.2, 0.05 * v);
    else {
      // Every one of them has its own few notes, and says different things with them.
      const n = what === 'call' ? 2 + Math.floor(h(5) * 3) : what === 'happy' ? 3 : what === 'grumble' ? 1 : 2;
      for (let i = 0; i < n; i++) {
        const u = base * (1 + 0.28 * (h(6 + i) - 0.4)), to = what === 'grumble' ? 0.72 : what === 'ask' ? 1.35 : 0.8 + 0.5 * h(11 + i), len = (what === 'call' ? 0.34 : 0.15) * (0.7 + 0.6 * h(16 + i)) * Math.sqrt(size), at = t + i * (len + 0.06);
        this.tone(wave, u, u * to, at, 0.03, len, (what === 'call' ? 0.06 : 0.034) * v, { cut: cut * (what === 'grumble' ? 0.5 : 1), hall: what === 'call' ? 0.8 : 0.2 });
        this.tone('sine', u * 0.5, u * 0.5 * to, at, 0.03, len, 0.05 * v, {});
      }
    }
  }
  /** Two fingers and no lips: it is a skill. */
  whistle() {
    const t = this.now();
    if (t === null) return;
    this.tone('sine', 1350, 2300, t, 0.03, 0.2, 0.09, { hall: 0.7 }); this.tone('sine', 2250, 1500, t + 0.2, 0.02, 0.16, 0.08, { hall: 0.7 }); this.tone('sine', 1700, 2650, t + 0.38, 0.02, 0.34, 0.09, { hall: 1 });
    this.hiss(false, 'bandpass', 2400, 3200, 3, t, 0.03, 0.6, 0.02, 0.2);
  }

  // ---- Hands, and what they are on

  /** Something loose against something that is not: `hard` in metres a second. */
  rap(kind: 'wood' | 'metal' | 'drum' | 'stone' | 'soft' | 'china', near: number, hard: number) {
    const t = this.now(), v = Math.min(1, hard / 11) ** 0.8 * near;
    if (t === null || v < 0.02) return;
    const k = rand(0.88, 1.14);
    if (kind === 'metal') { for (const [f, d, a] of [[410, 0.16, 0.12], [1130, 0.2, 0.06], [1890, 0.12, 0.035]] as const) this.tone('triangle', f * k, f * k * 0.98, t, 0.002, d, a * v, { hall: 0.18 }); this.hiss(true, 'lowpass', 900, 240, 0.8, t, 0.002, 0.09, 0.5 * v); }
    else if (kind === 'drum') { for (const [f, d, a] of [[92, 0.42, 0.34], [171, 0.5, 0.14], [402, 0.3, 0.05]] as const) this.tone('sine', f * k, f * k * 0.94, t, 0.003, d, a * v, { hall: 0.3 }); this.hiss(true, 'bandpass', 700, 300, 1.2, t, 0.002, 0.08, 0.5 * v); }
    else if (kind === 'stone') { this.hiss(false, 'bandpass', 1500 * k, 900, 2.4, t, 0.001, 0.045, 0.34 * v, 0.1); this.tone('sine', 190 * k, 110, t, 0.002, 0.08, 0.22 * v); }
    else if (kind === 'soft') { this.tone('sine', 150 * k, 74, t, 0.003, 0.12, 0.34 * v); this.hiss(true, 'lowpass', 620, 160, 0.7, t, 0.003, 0.08, 0.42 * v); }
    else if (kind === 'china') { for (const f of [2300, 3650, 5200]) this.tone('sine', f * k, f * k, t, 0.001, hard > 12 ? 0.35 : 0.09, 0.05 * v, { hall: 0.2 }); if (hard > 12) this.hiss(false, 'highpass', 4200, 6000, 0.7, t, 0.001, 0.14, 0.16 * v); }
    else { this.tone('triangle', 340 * k, 250, t, 0.002, 0.07, 0.24 * v); this.hiss(true, 'bandpass', 800, 420, 1.6, t, 0.002, 0.05, 0.4 * v); }
  }
  whoosh(k: number) { const t = this.now(); if (t !== null) this.hiss(false, 'bandpass', 420 + 500 * k, 1100 + 900 * k, 1.1, t, 0.05, 0.2, 0.05 + 0.13 * k); }
  /** Into the pack. */
  pocket() { const t = this.now(); if (t === null) return; const n = 74 + Math.floor(rand(0, 4)) * 2; this.tone('sine', hz(n), hz(n + 7), t, 0.004, 0.09, 0.05); this.tone('triangle', hz(n + 12), hz(n + 12), t + 0.03, 0.003, 0.12, 0.022, { hall: 0.3 }); }
  /** A lock being poked at: `k` 0 to 1, or wrong. */
  click(k: number, bad = false) { const t = this.now(); if (t === null) return; if (bad) { this.tone('square', 120, 82, t, 0.003, 0.16, 0.07, { cut: 800 }); this.hiss(false, 'bandpass', 2400, 900, 3, t, 0.001, 0.05, 0.2); } else { this.tone('square', 900 + 700 * k, 800 + 700 * k, t, 0.001, 0.035, 0.04, { cut: 4200 }); this.tone('sine', 2100, 1800, t, 0.001, 0.05, 0.05); } }
  /** Hinges. */
  lid(hard: number, small: boolean) { const t = this.now(); if (t === null) return; const f = small ? 2.1 : 1; this.hiss(false, 'bandpass', 900 * f, 2300 * f, 9, t, 0.04, 0.3, 0.16, 0.2); this.tone('sawtooth', 210 * f, 340 * f, t + 0.02, 0.05, 0.28, 0.022, { cut: 1500, hall: 0.2 }); this.rap(small ? 'metal' : 'drum', 1, 3 + hard * 10); }
  munch() { const t = this.now(); if (t === null) return; for (let i = 0; i < 4; i++) this.hiss(true, 'bandpass', 1300 - i * 130, 500, 1.4, t + i * 0.17, 0.008, 0.07, 0.5); [76, 83, 88].forEach((n, i) => this.tone('sine', hz(n), hz(n), t + 0.75 + i * 0.07, 0.01, 0.9, 0.035, { hall: 0.7 })); }
  /** One soft note of a scale that has no wrong ones in it: `n` counts up from 0. */
  tinkle(n: number, near = 1, pan = 0) { const t = this.now(); if (t === null || near < 0.03) return; const m = 57 + 12 * Math.floor(n / 5) + [0, 3, 5, 7, 10][((n % 5) + 5) % 5]!; this.tone('sine', hz(m), hz(m), t, 0.012, 1.9, 0.07 * near, { hall: 0.8, pan }); this.tone('sine', hz(m) * 2.76, hz(m) * 2.76, t, 0.004, 0.5, 0.014 * near, { hall: 0.6, pan }); this.tone('triangle', hz(m - 12), hz(m - 12), t, 0.05, 1.2, 0.03 * near, { hall: 0.6, pan }); }
  /** Water with something to say. `k` 0 is a warning, 1 the thing itself. */
  spout(k: number, near: number) { const t = this.now(); if (t === null || near < 0.03) return; if (k < 0.5) { for (let i = 0; i < 7; i++) this.tone('sine', 90 + rand(0, 90), 210 + rand(0, 140), t + i * 0.13, 0.01, 0.09, 0.12 * near); return; } this.hiss(false, 'bandpass', 480, 2600, 0.5, t, 0.12, 2.6, 0.4 * near, 0.35); this.hiss(true, 'lowpass', 260, 90, 0.6, t, 0.05, 2.4, 1.1 * near, 0.3); }
  purr() { const t = this.now(); if (t === null) return; for (let i = 0; i < 44; i++) this.hiss(true, 'bandpass', i % 22 < 11 ? 190 : 150, 110, 2, t + i * 0.042, 0.006, 0.03, 0.42); }
  mew(seed: number) { const t = this.now(); if (t === null) return; const f = 560 + (seed % 5) * 60; this.tone('sawtooth', f, f * 1.5, t, 0.06, 0.16, 0.035, { cut: 2200 }); this.tone('sawtooth', f * 1.5, f * 0.85, t + 0.16, 0.03, 0.34, 0.04, { cut: 1800, hall: 0.15 }); }
  /** Every frame in or near the sea: 0 in the air to 1 with the head under, and metres down. */
  dive(k: number, deep: number) { if (this.now() === null) return; this.to('muff', k > 0.02 ? 20000 * Math.pow(0.045, k) * (1 - 0.35 * Math.min(1, deep / 200)) : 20000, 0.07); this.to('deep', k * (0.2 + 0.24 * Math.min(1, deep / 150)), 0.25); this.to('deepF', 190 - 90 * Math.min(1, deep / 200), 0.5); }
  /** An electric motor with a screw on it, 0 to 1. */
  screw(k: number) { if (this.now() === null) return; this.to('screw', 0.09 * Math.min(1, k), 0.12); this.to('screwA', 52 + 78 * k, 0.2); this.to('screwB', 54.3 + 80 * k, 0.2); }
  /** A few bubbles, by the size of them. */
  bubbles(n: number, near = 1) { const t = this.now(); if (t === null || near < 0.03) return; for (let i = 0; i < n; i++) { const f = rand(320, 980); this.tone('sine', f, f * rand(1.5, 2.3), t + rand(0, 0.05 + n * 0.035), 0.004, rand(0.04, 0.09), rand(0.03, 0.07) * near, { pan: rand(-0.4, 0.4) }); } }
  /** In at the top, and what follows one down. `k` 0 to 1. */
  plunge(k: number) { const t = this.now(); if (t === null) return; this.splash(0.4 + 0.6 * k); this.play('splash', t, 0.3 + 0.4 * k, { rate: 0.8 }); this.hiss(true, 'lowpass', 900, 160, 0.6, t, 0.02, 0.5 + 0.7 * k, 0.7 * k + 0.15); this.bubbles(5 + Math.round(9 * k)); }
  /** Plates finding out how deep it is. */
  groan(k: number) { const t = this.now(); if (t === null) return; const f = rand(58, 96); this.tone('sawtooth', f, f * rand(0.72, 1.3), t, 0.18, 0.7 + k, 0.1 + 0.13 * k, { cut: 520, hold: 0.2, hall: 0.35 }); this.tone('triangle', f * 3.02, f * 2.5, t + 0.05, 0.1, 0.6, 0.05 + 0.05 * k, { cut: 900, hall: 0.35 }); if (k > 0.5) this.hiss(false, 'bandpass', 620, 1100, 7, t + 0.12, 0.02, 0.2, 0.3 * k, 0.3); }
  /** One of the large ones, saying where it is. */
  song(near: number, big: number, seed: number) { const t = this.now(); if (t === null || near < 0.03) return; const f = (150 + (seed % 7) * 17) / (0.6 + big); let at = t; for (let i = 0; i < 3; i++) { const a = f * [1, 1.5, 0.75, 1.25][(seed + i * 5) % 4]!, b1 = f * [0.7, 1.9, 1.1, 0.55][(seed * 3 + i) % 4]!, d = 0.9 + ((seed >> i) % 4) * 0.35; this.tone('sine', a, b1, at, 0.3, d, 0.17 * near, { hall: 0.9, hold: d * 0.4, pan: rand(-0.3, 0.3) }); this.tone('triangle', a * 2.01, b1 * 2, at + 0.05, 0.3, d, 0.035 * near, { hall: 0.9, cut: 900 }); at += d * 1.15; } }
  /** A question put to the dark, and later the answer: `near` 0 is the asking. */
  sonar(near = 0) { const t = this.now(); if (t === null) return; if (!near) { this.tone('sine', 1180, 1165, t, 0.004, 1.5, 0.13, { hall: 0.9 }); this.tone('sine', 1770, 1750, t, 0.004, 0.5, 0.03, { hall: 0.8 }); } else this.tone('sine', 960 + 300 * near, 930 + 300 * near, t, 0.01, 0.5, 0.05 * near + 0.012, { hall: 0.9, pan: rand(-0.5, 0.5) }); }
  splash(k: number) { const t = this.now(); if (t === null) return; this.hiss(false, 'bandpass', 900, 2400, 0.7, t, 0.01, 0.16 + 0.3 * k, 0.12 + 0.2 * k, 0.1); for (let i = 0; i < 5; i++) this.tone('sine', 500 + rand(0, 500), 900 + rand(0, 700), t + 0.05 + i * 0.06, 0.005, 0.06, 0.03); }
  coin() { const t = this.now(); if (t === null) return; for (const [f, d] of [[2637, 0], [3951, 0.07]] as const) this.tone('triangle', f, f, t + d, 0.002, 0.4, 0.04, { hall: 0.3 }); }
  /** A few bars of something, out of a small speaker. */
  jingle(seed: number) { const t = this.now(); if (t === null) return; const s = [0, 3, 5, 7, 10, 12, 15]; let x = seed >>> 0; for (let i = 0; i < 20; i++) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; const n = 60 + (seed % 5) + s[(x >>> 16) % 7]!, at = t + i * 0.21; if ((x >>> 9) % 5) this.tone('square', hz(n), hz(n), at, 0.006, 0.19, 0.025, { cut: 1500 }); if (i % 4 === 0) this.tone('triangle', hz(36 + (seed % 5) + (i % 8 ? 7 : 0)), hz(36 + (seed % 5)), at, 0.005, 0.24, 0.06, { cut: 700 }); if (i % 2) this.hiss(false, 'highpass', 5200, 6000, 0.7, at, 0.001, 0.03, 0.05); } }
}
