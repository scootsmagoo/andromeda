import { Rng, hash32 } from '../../../../core/rng';
import type { Culture } from '../../../../universe/culture';
import { el } from '../../../../ui/dom';
import type { Ctx } from '../../kit';

/** The instrument every house here has, under the keys: two rows of eight, five notes to the scale so that there are no wrong ones, and whoever is near plays along. */
const LOW = ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma'], HIGH = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK'];
const SCALES = [[0, 2, 4, 7, 9], [0, 3, 5, 7, 10], [0, 2, 5, 7, 9], [0, 2, 3, 7, 8]];
/** One note on what this world has for an instrument: struck, plucked or blown. */
export function note(c: Ctx, what: string, m: number, k: number, wet = true) {
  const d = c.audio.desk; if (!d) return; const { ctx, out, hall } = d, t = ctx.currentTime + 0.008, f = 440 * 2 ** ((m - 69) / 12), blown = /flute|whistle|horn|squeeze/.test(what), o = ctx.createOscillator(), p = ctx.createOscillator(), g = ctx.createGain(), h = ctx.createGain(), L = ctx.createBiquadFilter(), len = blown ? 0.7 : /glass/.test(what) ? 2.2 : 1.3;
  o.type = /squeeze|horn|string/.test(what) ? 'sawtooth' : blown || /glass/.test(what) ? 'sine' : 'triangle'; p.type = 'sine'; o.frequency.value = f; p.frequency.value = f * (/drum/.test(what) ? 1.5 : /thumb|glass/.test(what) ? 3.01 : 2.003); if (/drum/.test(what)) { o.frequency.setValueAtTime(f * 0.75, t); o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.14); }
  L.type = 'lowpass'; L.frequency.setValueAtTime(blown ? 1700 : 3600, t); L.frequency.exponentialRampToValueAtTime(blown ? 1200 : 520, t + len * 0.6); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.1 * k, t + (blown ? 0.05 : 0.005)); if (blown) g.gain.setValueAtTime(0.1 * k, t + len * 0.5); g.gain.exponentialRampToValueAtTime(0.0004, t + len); h.gain.value = /glass/.test(what) ? 0.15 : 0.33; o.connect(L); p.connect(h).connect(L); L.connect(g); g.connect(out); if (wet) g.connect(hall); o.start(t); p.start(t); o.stop(t + len + 0.05); p.stop(t + len + 0.05); o.onended = () => g.disconnect();
}
export class Player {
  private root: HTMLElement | null = null; private keys: HTMLElement[] = []; private off: (() => void) | null = null; private t = 0; private beat = 0; private last = -9; private played = 0; private near = 0; private root0 = 0; private scale: number[] = []; private bar: number[] = []; private tune: number[] = []; private at = 0; private hint!: HTMLElement;
  /** Called when they have put it down, with how many notes it was and whether the tune from here was in it. */
  constructor(private c: Ctx, private C: Culture) { const r = new Rng(hash32(C.seed, 0x50ca)); this.scale = r.pick(SCALES); this.root0 = 48 + (C.seed % 6); this.bar = Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? r.pick([0, 0, 3, 4]) : r.chance(0.45) ? r.int(0, 7) : -1)); let n = r.int(2, 5); this.tune = Array.from({ length: 9 }, (_, i) => { if (i === 8) return 0; n += n > 5 ? r.pick([-3, -2, -1]) : n < 2 ? r.pick([1, 2, 3]) : r.pick([-2, -1, 1, 2]); return n; }); }
  get on() { return !!this.root; }
  private pitch(i: number) { const s = this.scale; return this.root0 + s[i % 5]! + 12 * Math.floor(i / 5); }
  /** `near` is how many others are about to join in. */
  start(near: number, done: (notes: number, knew: boolean) => void) {
    if (this.root) return; this.near = near; this.played = 0; this.t = 0; this.last = -9; this.at = 0; const row = (l: string[], from: number, names: string) => el('div', 'hm-keys', ...l.map((_, i) => { const k = el('i', '', el('kbd', '', names[i]!)); k.style.setProperty('--n', String((from + i) / 16)); this.keys[from + i] = k; return k; }));
    const spell = this.tune.map((i) => 'ASDFGHJK'[i]).join(' '); this.hint = el('p', '', `A tune from here: ${spell}`); this.root = el('div', 'hm-play', el('b', '', this.C.music[0]!.toUpperCase() + this.C.music.slice(1)), el('span', '', near ? 'Keep a beat, and the others join in' : 'No wrong notes'), row(HIGH, 8, 'ASDFGHJK'), row(LOW, 0, 'ZXCVBNM,'), this.hint, el('small', '', el('kbd', '', 'E'), ' Put it down')); document.querySelector('.hud')?.append(this.root); let knew = false; const down = new Set<string>();
    const press = (e: KeyboardEvent) => { this.c.input.eat(e.code); const i = HIGH.indexOf(e.code), j = LOW.indexOf(e.code); if (e.code === 'Escape' || e.code === 'KeyE') { e.preventDefault(); e.stopImmediatePropagation(); this.stop(); done(this.played, knew); return; } if (i < 0 && j < 0) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat || down.has(e.code)) return; down.add(e.code); const n = i >= 0 ? 8 + i : j; this.hit(n, 1); this.played++; this.last = this.t; if (i >= 0) { this.at = i === this.tune[this.at] ? this.at + 1 : i === this.tune[0] ? 1 : 0; if (this.at === this.tune.length) { this.at = 0; if (!knew) { knew = true; this.hint.textContent = near ? 'That is the one. They know all the words.' : 'That is the one.'; } } else if (!knew) this.hint.replaceChildren('A tune from here: ', ...this.tune.map((q, x) => el('span', x < this.at ? 'hit' : '', `${'ASDFGHJK'[q]} `))); } };
    const up = (e: KeyboardEvent) => down.delete(e.code); addEventListener('keydown', press, true); addEventListener('keyup', up, true); this.off = () => { removeEventListener('keydown', press, true); removeEventListener('keyup', up, true); };
  }
  private hit(i: number, k: number) { note(this.c, this.C.music, this.pitch(i), 0.9 * k); const e = this.keys[i]; if (e) { e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); } }
  stop() { this.off?.(); this.off = null; this.root?.remove(); this.root = null; }
  update(dt: number) {
    if (!this.root) return; this.t += dt; const since = this.t - this.last; // They play under it, and stop when they do.
    if (this.near > 0 && this.played > 5 && since < 3.5 && this.c.audio.desk) { this.beat += dt; const step = 0.27; while (this.beat > step) { this.beat -= step; const n = Math.floor(this.t / step) % 16, q = this.bar[n]!, k = Math.min(1, this.played / 18) * 0.5; if (q >= 0) note(this.c, 'thumb piano', this.pitch(q) - (n % 4 ? 0 : 12), k); if (this.near > 1 && n % 4 === 0) note(this.c, 'kettle drum', n % 8 ? 50 : 43, k * 1.1); } }
  }
}
