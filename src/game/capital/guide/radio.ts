import type { Audio } from '../../audio';

/** Somebody at a microphone, as it arrives: a click, a bit of hiss, and the tune of what they say without the words, which are on the screen. */
export class Radio {
  private live = new Set<AudioScheduledSourceNode>(); private noise: AudioBuffer | null = null; private until = 0;
  constructor(private audio: Audio) {}
  /** As long as the line takes to say. `pitch` in hertz; `plain` for somebody across a counter and not over the air. */
  say(line: string, pitch: number, plain = false) {
    const d = this.audio.desk; if (!d) return; const { ctx, out } = d, t0 = Math.max(ctx.currentTime + 0.03, 0); if (t0 < this.until) this.stop();
    const g = ctx.createGain(), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = plain ? 160 : 420; lp.type = 'lowpass'; lp.frequency.value = plain ? 3800 : 2500; g.gain.value = plain ? 0.5 : 0.62; hp.connect(lp).connect(g).connect(out);
    // One note to a syllable, near enough: up at a question, down at a stop, and a breath at a comma.
    const words = line.replace(/[“”"]/g, '').split(/\s+/).slice(0, 42); let t = t0 + (plain ? 0 : 0.16), n = 0; const vow = [[700, 1200], [420, 1900], [320, 2300], [500, 950], [360, 800], [600, 1700]] as const;
    for (const w of words) {
      const syl = Math.max(1, (w.match(/[aeiouy]+/gi) ?? []).length), ends = /[.!]$/.test(w), asks = /\?$/.test(w);
      for (let i = 0; i < syl; i++) {
        const len = 0.085 + 0.05 * Math.random() + (i === syl - 1 && (ends || asks) ? 0.1 : 0), f = pitch * (1 + 0.14 * Math.sin(n * 1.7) + 0.06 * Math.random()) * (asks && i === syl - 1 ? 1.35 : ends ? 0.82 : 1), o = ctx.createOscillator(), e = ctx.createGain(), v = vow[(w.charCodeAt(i % w.length) + i) % 6]!; o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * (asks ? 1.15 : 0.93), t + len);
        e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.2, t + 0.018); e.gain.setValueAtTime(0.2, t + len * 0.6); e.gain.linearRampToValueAtTime(0, t + len); const own: AudioNode[] = [e]; for (const q of v) { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = q * (0.94 + 0.12 * Math.random()); b.Q.value = 6; o.connect(b).connect(e); own.push(b); } e.connect(hp); this.run(o, t, len, own); t += len + 0.012; n++;
      }
      t += ends || asks ? 0.24 : /[,;:]$/.test(w) ? 0.15 : 0.035;
    }
    this.until = t; if (plain) { this.fin(g, hp, lp, t); return; }
    if (!this.noise) { this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const a = this.noise.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
    const s = ctx.createBufferSource(), ng = ctx.createGain(); s.buffer = this.noise; s.loop = true; ng.gain.setValueAtTime(0.16, t0); ng.gain.linearRampToValueAtTime(0.022, t0 + 0.07); ng.gain.setValueAtTime(0.022, t); ng.gain.linearRampToValueAtTime(0.12, t + 0.03); ng.gain.linearRampToValueAtTime(0, t + 0.09); s.connect(ng).connect(hp); this.run(s, t0, t - t0 + 0.1, [ng]); this.fin(g, hp, lp, t + 0.2);
  }
  /** A tail nobody hears, so that the desk is cleared when they have finished. */
  private fin(g: GainNode, a: AudioNode, b: AudioNode, at: number) { const d = this.audio.desk; if (!d) return; const o = d.ctx.createOscillator(), z = d.ctx.createGain(); z.gain.value = 0; o.connect(z).connect(a); this.run(o, at, 0.02, [z, a, b, g]); }
  private run(s: AudioScheduledSourceNode, at: number, len: number, own: AudioNode[]) { this.live.add(s); s.onended = () => { this.live.delete(s); s.disconnect(); for (const n of own) n.disconnect(); }; s.start(at); s.stop(at + len + 0.02); }
  private stop() { for (const s of this.live) { try { s.stop(); } catch { /* It had not begun. */ } } this.until = 0; }
  dispose() { this.stop(); }
}
