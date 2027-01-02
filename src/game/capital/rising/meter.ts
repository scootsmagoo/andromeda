import { WARDS, WARD_IDS, type WardId } from '../../../universe/capital';
import { el } from '../../../ui/dom';
import type { Ctx } from '../../field';
import { LOOSE, gripWord, onReign, reignOf } from '../reign';
import './meter.css';

/** Seconds it is looked at. */
const LONG = 6.5;
/**
 * What has just been done to his hold on a ward, seen to happen: a bar that shrinks from where it was to where it is, with a notch in it where a
 * ward is rid of him. Without it a deed is a number that nobody sees until the word for it changes. Several wards at once are shown as the whole city.
 */
export class Meter {
  private box: HTMLElement | null = null; private stop: () => void; private q = new Map<WardId, { was: number; now: number }>(); private wait = -1; private left = 0; private show: { name: string; was: number; now: number; note: string; notch: boolean } | null = null; private t = 0;
  constructor(private c: Ctx) { this.stop = onReign((w, was, now) => { if (!w) return; const q = this.q.get(w); if (q) q.now = now; else this.q.set(w, { was, now }); this.wait = 0.5; }); }
  /** A change too small to be worth anybody's eye: somebody stood up straight for a moment. */
  private take() {
    const L = [...this.q].filter(([, q]) => q.was !== q.now); this.q.clear(); if (!L.length) return; const R = reignOf(this.c), n = R.loose.length, big = L.sort((a, b) => Math.abs(b[1].now - b[1].was) - Math.abs(a[1].now - a[1].was)), [w, q] = big[0]!, turned = gripWord(q.was) !== gripWord(q.now);
    if (L.length > 4) { const was = WARD_IDS.reduce((s, v) => s + (L.find(([k]) => k === v)?.[1].was ?? R.grip(v)), 0) / WARD_IDS.length; this.put({ name: 'The whole city', was, now: R.hold, note: `${n} of 16 wards free of him`, notch: false }); return; }
    if (Math.abs(q.now - q.was) < 2 && !turned) return; this.put({ name: WARDS[w].name, was: q.was, now: q.now, note: q.now < LOOSE ? `Free of him. ${n} ${n === 1 ? 'ward' : 'wards'} of 16` : `${gripWord(q.now)}, ${Math.round(q.now)}%`, notch: true });
  }
  private put(s: NonNullable<Meter['show']>) {
    this.box?.remove(); this.show = s; this.left = LONG; this.t = 0; const down = s.now < s.was, free = s.notch && s.now < LOOSE;
    const was = el('u'), now = el('i'), bar = el('div', 'grip-bar', was, now, s.notch ? el('s') : null); was.style.width = `${Math.max(s.was, s.now)}%`; now.style.width = `${s.was}%`; if (s.notch) (bar.querySelector('s') as HTMLElement).style.left = `${LOOSE}%`;
    this.box = el('div', `grip-meter${down ? '' : ' up'}${free ? ' free' : ''}`, el('span', '', down ? 'His hold is slipping' : 'His hold is tightening'), el('b', '', s.name), bar, el('em', '', s.note)); (document.querySelector('.hud') ?? document.body).append(this.box);
  }
  update(dt: number) {
    if (this.wait > 0 && (this.wait -= dt) <= 0) { if (this.c.talk.isOpen) this.wait = 0.3; else { this.wait = -1; this.take(); } } if (!this.show || !this.box) return; const was = this.t; this.t += dt; this.left -= dt;
    if (was < 0.7 && this.t >= 0.7) { (this.box.querySelector('i') as HTMLElement).style.width = `${this.show.now}%`; this.c.audio.chime(this.show.now < this.show.was ? 74 : 50, 0.35, 1.6); } this.box.classList.toggle('on', this.left > 0.4); if (this.left <= 0) { this.box.remove(); this.box = null; this.show = null; }
  }
  dispose() { this.stop(); this.box?.remove(); this.box = null; }
}
