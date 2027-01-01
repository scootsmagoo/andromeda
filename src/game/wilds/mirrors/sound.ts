import { GiftSound } from '../../strange/gifts-sound';

const NOTE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
/** Glass, mostly. Everything here is in one key, so that whatever the light does is in tune with whatever it did before. */
export class Glass extends GiftSound {
  private bed = 0; private hot = 0; private roar = 0; private speech = 0;
  private f(n: number, base = 261.6) { return base * 2 ** ((NOTE[((n % NOTE.length) + NOTE.length) % NOTE.length]!) / 12); }
  /** One wet finger round the rim. */
  ring(n: number, vol = 0.1, s = 2.2, at = 0) { const f = this.f(n, 523.25); this.tone(f, f * 0.9995, s, vol, { at, soft: 0.004, wet: 1 }); this.tone(f * 2.756, f * 2.75, s * 0.45, vol * 0.4, { at, soft: 0.002, wet: 1 }); this.tone(f * 5.404, f * 5.4, s * 0.2, vol * 0.2, { at, soft: 0.002, wet: 0.8 }); }
  /** A mirror has been hit, or bumped. */
  ting(near = 1) { const n = Math.floor(Math.random() * 11); this.ring(n, 0.07 * near, 1.5); }
  /** The light goes home. */
  lock(n: number) { [0, 2, 3, 5].forEach((q, i) => this.ring(n + q, 0.1, 2.4, i * 0.075)); this.tone(130.8, 130.8, 1.6, 0.16, { soft: 0.02, type: 'triangle', wet: 0.8 }); this.air(1200, 6000, 0.5, 0.06, { q: 1.5 }); }
  /** A town's width of gilt and glass, coming round on its bearings. */
  creak(k: number) { const f = 52 + Math.random() * 26; this.tone(f, f * 1.18, 0.5, 0.09 * k, { type: 'sawtooth', soft: 0.1, wobble: 6, hz: 19, wet: 0.7 }); }
  /** Quietly there: called every frame. `near` 0 to 1 the star, `beam` how close the nearest beam is. */
  murmur(dt: number, near: number, beam: number) {
    if ((this.bed -= dt) <= 0 && near > 0.02) { this.bed = 3.1; const r = Math.floor(Math.random() * 5); this.tone(65.4, 65.3, 5, 0.09 * near, { soft: 2, wet: 0.8, type: 'triangle' }); for (const n of [0, 2, 3 + (r % 3)]) this.tone(this.f(n), this.f(n) * 1.001, 4.8, 0.022 * near, { soft: 2, wet: 1, wobble: 0.8, hz: 0.4 + n * 0.1 }); if (r > 1) this.ring(r + 5, 0.018 * near, 3.5, Math.random() * 2); }
    if ((this.roar -= dt) <= 0 && beam > 0.05) { this.roar = 0.45; this.air(420, 520, 1, 0.13 * beam, { q: 0.6, soft: 0.4, wet: 0.3 }); this.tone(98, 98, 1, 0.07 * beam, { soft: 0.4, type: 'triangle', wobble: 1.5, hz: 7 }); }
  }
  alarm(dt: number) { if ((this.hot -= dt) > 0) return; this.hot = 0.32; this.tone(980, 740, 0.13, 0.12, { type: 'square', wet: 0.1 }); this.air(3000, 5200, 0.3, 0.12, { q: 0.8, wet: 0.1 }); }
  crackle() { for (let i = 0; i < 9; i++) { this.air(2600 + Math.random() * 3000, 900, 0.07, 0.16, { at: Math.random() * 0.8, q: 1.4, soft: 0.002, wet: 0.6 }); } this.tone(210, 70, 0.4, 0.14, { wet: 0.6 }); }
  /** The first thing to wake is the kettle. */
  kettle() { this.tone(900, 2350, 1.7, 0.08, { soft: 1, wobble: 30, hz: 11, wet: 0.7 }); this.tone(2350, 2380, 3.4, 0.07, { at: 1.6, soft: 0.1, wobble: 24, hz: 13, wet: 0.8 }); this.air(1500, 4200, 5, 0.09, { soft: 1.5, q: 1.1 }); }
  bells(n = 7, gap = 0.16) { for (let i = 0; i < n; i++) this.ring(i, 0.1, 2.6, i * gap); }
  chord(big = 1) { [65.4, 98, 130.8, 196, 261.6, 329.6, 392, 523.3].forEach((f, i) => this.tone(f, f * 1.001, 6, (i < 3 ? 0.14 : 0.07) * big, { at: i * 0.09, soft: 0.8, type: i < 3 ? 'sawtooth' : 'triangle', wet: 1, wobble: 1.5, hz: 4.6 })); }
  wave() { for (let i = 0; i < 40; i++) this.ring(Math.floor(i / 4), 0.035, 1.4, i * 0.065); this.air(200, 2600, 3, 0.2, { soft: 2, q: 0.7 }); this.tone(49, 98, 3, 0.25, { soft: 2, type: 'sawtooth' }); }
  /** The sword, kept up a slice at a time. `k` 0 to 1, how much of it. */
  blade(k: number) { this.tone(73.4, 73.4, 0.7, 0.16 + 0.12 * k, { soft: 0.3, type: 'sawtooth', wobble: 2, hz: 9, wet: 0.5 }); this.tone(146.8 * (1 + 0.5 * k), 146.8 * (1 + 0.5 * k), 0.7, 0.06 + 0.07 * k, { soft: 0.3, type: 'triangle', wet: 0.7 }); this.air(700 + 900 * k, 800 + 900 * k, 0.7, 0.14 + 0.14 * k, { soft: 0.3, q: 0.5 }); }
  sizzle(k: number) { this.air(3800, 2600, 0.2, 0.1 * k, { q: 1.2, soft: 0.02 }); }
  boom(k = 1) { this.tone(88, 26, 1.3, 0.5 * k, { wet: 0.7 }); this.air(900, 90, 1.2, 0.4 * k, { q: 0.5, soft: 0.004, wet: 0.7 }); }
  /** One bell, six kilometres round, and only ever struck the once. */
  dong() { for (const [m, v, s] of [[1, 0.5, 9], [2, 0.3, 7], [2.4, 0.24, 6], [3, 0.16, 5], [4.1, 0.12, 4], [5.4, 0.08, 3], [0.5, 0.4, 10]] as const) this.tone(73.4 * m, 73.2 * m, s, v, { soft: 0.004, wet: 1 }); }
  shatter() { for (let i = 0; i < 26; i++) this.ring(Math.floor(Math.random() * 11), 0.05, 0.8, Math.random() * 1.6); this.boom(1.3); }
  pen() { this.air(2400 + Math.random() * 800, 3200, 0.22, 0.05, { q: 2, soft: 0.05 }); }
  /** Somebody talking on an old radio: the shape of it only. `p` how high. */
  talk(text: string, p: number) { const n = Math.min(26, Math.ceil(text.length / 5)); let t = Math.max(0, this.speech - performance.now() / 1000); for (let i = 0; i < n; i++) { const c = text.charCodeAt((i * 5) % text.length), f = p * (0.88 + (c % 11) * 0.03) * (1 - 0.12 * (i / n)); this.tone(f, f * (c % 2 ? 1.12 : 0.9), 0.1, 0.045, { at: t, type: 'sawtooth', wet: 0.25, soft: 0.02 }); this.air(700 + (c % 7) * 220, 900 + (c % 5) * 300, 0.09, 0.05, { at: t, q: 4, soft: 0.02, wet: 0.2 }); t += c === 32 ? 0.18 : 0.115; } this.speech = performance.now() / 1000 + t + 0.4; }
}
