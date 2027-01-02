import './page.css';
import * as THREE from 'three';
import { clamp } from '../../../core/math';
import { el, fmtDist } from '../../../ui/dom';
import { DEEDS, type PlotAt } from '../../../universe/capital';
import { DANGER } from '../../../universe/finder';
import { findPrime } from '../../../universe/capital/guide/find';
import { PEOPLES } from '../../../universe/peoples';
import type { Ctx } from '../../field';
import { fetchTellers } from '../next';
import { reignOf, type Reign } from '../reign';
import { plotIcon, primeIcon, wardIcon } from './icons';
import { aboutOf, asNow } from '../../../universe/capital/rising/after';
import { ABOUT, MOONS, MOON_STATE, PRIZES, WARDS, WARD_IDS, bodyHere, clock, facing, gripWord, holdOf, hourThere, keyOf, midOf, onMap, plotBy, plotPos, plots, programme, seenOf, stands, steps, tips, type On, type Step, type WardId, whole, walk } from './model';
import { HOLD, SIDE, beside, paint, portrait, primeOf, wardBox, type Hold, type View } from './relief';
import { WAYS, type Open } from './ways';

/**
 * The map of the Metropole, and everything one might want to know before setting out: who holds what, what is on, what to do next, and how
 * to be there in one press. Two heights: the whole of it, ward by ward, and one ward with everything in it. Mouse or keys.
 */
type Sel = { k: 'home' } | { k: 'ward'; w: WardId } | { k: 'plot'; p: PlotAt } | { k: 'moon'; i: 0 | 1 | 2 } | { k: 'seen' } | { k: 'find' };
interface Painted { can: HTMLCanvasElement; v: View; done: boolean }
/** Pictures already painted, by what is in them and who held what. */
const kept = new Map<string, Painted>();
const keep = (k: string, p: Painted) => { kept.set(k, p); while (kept.size > 7) kept.delete(kept.keys().next().value!); };
let now: Page | null = null;
export function open(c: Ctx, at: Open) { void fetchTellers().then(() => now?.again()); const p = new Page(c, at); c.sheet.open(p.root, () => { p.dispose(); if (now === p) now = null; }); now = p; p.shown(); }
/** For scripts. */ export const current = () => now;

const V = () => new THREE.Vector3(), NS = 'http://www.w3.org/2000/svg';
const bar = (n: number, h: Hold) => { const b = el('i', 'vp-bar'), f = el('i'); f.style.width = `${clamp(n, 0, 100)}%`; f.style.background = HOLD[h].css; b.append(f); return b; };
const btn = (cls: string, f: () => void, ...k: Parameters<typeof el>[2][]) => { const b = el('button', cls, ...k); b.onclick = f; return b; };

export class Page {
  readonly root = el('div', 'vp'); private stage = el('div', 'vp-map'); private ground = el('div', 'vp-ground'); private marks = el('div', 'vp-marks'); private side = el('section', 'vp-side'); private body = el('div', 'vp-body'); private tip = el('div', 'vp-tip'); private note = el('p', 'vp-note'); private search = el('input'); private back = el('button', 'vp-back');
  private R: Reign; private P = primeOf(); private sel: Sel = { k: 'home' }; private ward: WardId | null = null; private cam = { x: 16, y: 15, s: 20 }; private to = { x: 16, y: 15, s: 20 }; private W = 1; private H = 1;
  private jobs: { g: Generator<void, void>; p: Painted; el: HTMLCanvasElement; key: string }[] = []; private layers: { p: Painted; key: string }[] = []; private raf = 0; private last = 0; private gone = false;
  private pins: { e: HTMLElement; x: number; y: number; plot?: PlotAt; ward?: WardId; box?: [number, number] }[] = []; private me: HTMLElement | null = null; private flag: HTMLElement | null = null; private on: On[]; private hits: Sel[] = []; private hit = 0;
  constructor(private c: Ctx, at: Open) {
    this.R = reignOf(c); this.on = programme(c); this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-label', 'Map of Venar Prime'); this.root.tabIndex = -1;
    this.search.type = 'search'; this.search.placeholder = 'Find anything: casino, hotel, food'; this.search.spellcheck = false; this.search.setAttribute('aria-label', 'Find a place on Venar Prime'); this.search.oninput = () => this.look(); this.back.onclick = () => this.up();
    const W = WAYS.at, foot = el('footer', 'vp-foot', btn('', () => this.pick({ k: 'seen' }), 'Seen and done'), W && bodyHere(c) ? btn('', () => this.leave(() => W.streets()), 'Street map') : null, W ? btn('', () => this.leave(() => W.galaxy()), 'Galaxy map') : null, btn('vp-shut', () => c.sheet.close(), 'Close'));
    this.tip.hidden = true; this.note.hidden = true; this.stage.append(this.ground, this.marks, this.back, this.tip, this.note); this.side.append(this.search, this.body, foot); this.root.append(this.stage, this.side); this.body.setAttribute('aria-live', 'polite');
    this.stage.addEventListener('click', (e) => this.click(e)); this.stage.addEventListener('wheel', (e) => { e.preventDefault(); if (Math.abs(e.deltaY) < 8 || performance.now() - this.spun < 450) return; this.spun = performance.now(); if (e.deltaY > 0) this.up(); else if (!this.ward) { const w = this.wardAt(e.clientX, e.clientY); if (w) this.pick({ k: 'ward', w }); } }, { passive: false });
    addEventListener('keydown', this.key, true); addEventListener('resize', this.size);
    this.build(); if (at === 'seen') this.sel = { k: 'seen' }; else if (at && 'plot' in at) { const p = plotBy(at.plot); if (p) { this.sel = { k: 'plot', p }; this.ward = p.ward; } } else if (at && 'ward' in at && at.ward in WARDS) { this.sel = { k: 'ward', w: at.ward as WardId }; this.ward = at.ward as WardId; } else if (at && 'moon' in at) this.sel = { k: 'moon', i: at.moon as 0 };
  }
  private spun = 0;
  /** It is on the page now, and has a size. */
  shown() { this.size(); this.cam = { ...this.to }; this.tell(); this.root.focus({ preventScroll: true }); this.last = performance.now(); this.raf = requestAnimationFrame(this.step); }
  /** Something more is known than when it was opened. */
  again() { if (this.gone) return; this.on = programme(this.c); this.build(); this.tell(); this.place(); }
  dispose() { this.gone = true; cancelAnimationFrame(this.raf); removeEventListener('keydown', this.key, true); removeEventListener('resize', this.size); this.jobs = []; }
  private leave(f: () => void) { this.c.sheet.close(); f(); }
  private blip() { this.c.audio.blip(); }

  // ---- Where one looks from

  private size = () => { const r = this.stage.getBoundingClientRect(); this.W = Math.max(60, r.width); this.H = Math.max(60, r.height); this.aim(); this.cam = { ...this.to }; this.place(); };
  private aim() {
    if (this.ward) { const [x, y] = wardBox(this.P.M, this.ward); this.to = { s: Math.min(this.W / 9, (this.H - 30) / 9.5), x: x + 4, y: y + 3.75 }; } else this.to = { s: Math.min(this.W / 32.8, this.H / 35), x: 16, y: 14.9 };
    this.back.hidden = !this.ward; this.back.textContent = 'Whole city'; this.root.classList.toggle('near', !!this.ward); this.picture();
  }
  /** Sees to it that there is a picture for where one is going. */
  private picture() {
    const k = Math.min(2, devicePixelRatio || 1), holds = WARD_IDS.map((w) => holdOf(this.R.grip(w))[0]).join(''), ask = (key: string, v: Omit<View, 'hold'>) => {
      let p = kept.get(key); if (!p) { const can = document.createElement('canvas'); can.width = Math.round(v.w * v.s); can.height = Math.round(v.h * v.s); p = { can, v: { ...v, hold: (w) => holdOf(this.R.grip(w)) }, done: false }; } if (!p.done && !this.jobs.some((j) => j.key === key)) this.jobs.push({ g: paint(p.can.getContext('2d')!, this.P, p.v), p, el: p.can, key }); else keep(key, p);
      this.layers = [...this.layers.filter((l) => l.key !== key && l.p.v.w > 30), { p, key }].slice(-3); return p;
    };
    const s0 = clamp(Math.round(Math.min(this.W / 32.8, this.H / 35) * k), 8, 44); ask(`city${holds}${s0}`, { x: -0.4, y: -2.6, w: 32.8, h: 35, s: s0 });
    if (this.ward) { const t = this.to, s = clamp(Math.round(t.s * k), 20, 150), w = Math.min(this.W / t.s + 0.2, 20), h = Math.min(this.H / t.s + 0.2, 20); ask(`${this.ward}${holds}${s},${Math.round(w * 4)},${Math.round(h * 4)}`, { x: t.x - w / 2, y: t.y - h / 2, w, h, s }); }
    this.ground.replaceChildren(...this.layers.map((l) => l.p.can)); for (const l of this.layers) l.p.can.style.opacity = l.p.done || l.p.v.w > 30 ? '1' : '0';
  }
  private step = (t: number) => {
    if (this.gone) return; this.raf = requestAnimationFrame(this.step); const dt = Math.min(0.1, (t - this.last) / 1000); this.last = t;
    const c = this.cam, o = this.to, far = Math.abs(o.x - c.x) + Math.abs(o.y - c.y) + Math.abs(o.s / c.s - 1) * 20; if (far > 0.002) { const q = far < 0.02 || matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1 - Math.exp(-dt * 9), s = c.s * (o.s / c.s) ** q; c.x += (o.x - c.x) * q; c.y += (o.y - c.y) * q; c.s = s; this.place(); }
    const end = performance.now() + 11; while (this.jobs.length && performance.now() < end) { const j = this.jobs[this.jobs.length - 1]!; if (j.g.next().done) { j.p.done = true; j.el.style.opacity = '1'; keep(j.key, j.p); this.jobs.splice(this.jobs.indexOf(j), 1); } }
  };
  /** Whether everything is painted and nothing moves, for scripts. */ get still() { return !this.jobs.length && Math.abs(this.to.s / this.cam.s - 1) < 0.003; }
  private X(x: number) { return (x - this.cam.x) * this.cam.s + this.W / 2; } private Y(y: number) { return (y - this.cam.y) * this.cam.s + this.H / 2; }
  private place() {
    const s = this.cam.s, k = this.ward ? 1 : 0; for (const l of this.layers) { const v = l.p.v, e = l.p.can; e.style.width = `${v.w * s}px`; e.style.height = `${v.h * s}px`; e.style.transform = `translate(${this.X(v.x)}px, ${this.Y(v.y)}px)`; }
    const d = clamp(s * (k ? 0.42 : 0.84), 13, k ? 38 : 27); this.marks.style.setProperty('--d', `${d}px`); this.marks.style.setProperty('--b', `${Math.max(60, s * 0.97)}px`);
    for (const p of this.pins) { const x = this.X(p.x), y = this.Y(p.y), out = x < -40 || y < -40 || x > this.W + 40 || y > this.H + 40; p.e.hidden = out || (!!p.ward && !!k) || (!!p.plot && !!k && p.plot.ward !== this.ward); if (!p.e.hidden) p.e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, ${p.plot ? `${-d / 2}px` : '-50%'})`; }
    const b = bodyHere(this.c); if (this.me && b) { const m = onMap(this.c.near), x = clamp(this.X(m.x), 20, this.W - 20), y = clamp(this.Y(m.y), 20, this.H - 20), off = Math.abs(x - this.X(m.x)) + Math.abs(y - this.Y(m.y)) > 1, a = off ? Math.atan2(this.X(m.x) - x, y - this.Y(m.y)) : facing(this.c, b); this.me.classList.toggle('off', off); this.me.title = m.in ? 'You are here' : `You are ${fmtDist(m.far)} away, that way`; this.me.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${a}rad)`; }
    const way = this.c.bound; if (this.flag) { const m = way && b === way.body ? onMap(way.pos) : null; this.flag.hidden = !m?.in; if (m?.in) this.flag.style.transform = `translate(${this.X(m.x)}px, ${this.Y(m.y)}px) translate(-50%, -100%)`; }
  }

  // ---- What lies on it

  private build() {
    const S = seenOf(this.c), M = this.P.M, all = plots(); this.pins = []; this.marks.replaceChildren();
    for (const w of WARD_IDS) {
      // Its name goes in whichever row of it has least in it.
      const [x, y] = wardBox(M, w), g = this.R.grip(w), h = holdOf(g), mine = all.filter((p) => p.ward === w).map(midOf); let best = 0, low = 1e9; for (const r of [1, 6, 7, 2, 3, 5, 4]) { const n = mine.reduce((a, m) => a + Math.max(0, 1.25 - Math.abs(m[1] - (y + r + 0.15))) * (Math.abs(m[0] - x - 4) < 3.6 ? 1 : 0.35), 0) + ([1, 6, 7, 2, 3, 5, 4].indexOf(r)) * 0.02; if (n < low) { low = n; best = r; } }
      const b = btn(`vp-ward ${h}`, () => this.pick({ k: 'ward', w }), el('b', '', WARDS[w].name), bar(g, h)); b.setAttribute('aria-label', `${WARDS[w].name}. ${gripWord(g)}`); this.marks.append(b); this.pins.push({ e: b, x: x + 4, y: y + best + 0.15, ward: w });
    }
    for (const p of all) {
      const on = this.on.find((o) => o.s.plot === p.def.id && o.in === 0), been = S.been.includes(p.def.id), b = btn(`vp-plot${been ? ' been' : ''}${on ? ' on' : ''}`, () => this.pick({ k: 'plot', p }), el('i', '', plotIcon(p.def)), el('b', '', p.def.name), on ? el('em', '', 'On now') : null), [x, y] = midOf(p);
      b.setAttribute('aria-label', `${p.def.name}, ${WARDS[p.ward].name}${been ? '. You have been here' : ''}${on ? `. On now: ${on.s.name}` : ''}`); b.onpointerenter = b.onfocus = () => this.point(b, p); b.onpointerleave = b.onblur = () => { this.tip.hidden = true; }; this.marks.append(b); this.pins.push({ e: b, x, y, plot: p });
    }
    const moons = el('div', 'vp-moons', ...MOONS.map((m, i) => { const s = this.R.moon(i as 0), b = btn(`vp-moon s${s}`, () => this.pick({ k: 'moon', i: i as 0 }), el('i', `m${i}`), el('span', '', m.name, el('small', '', MOON_STATE[s]))); b.style.setProperty('--c', m.css); return b; })); this.marks.append(moons);
    const arrow = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path'); arrow.setAttribute('viewBox', '0 0 24 24'); path.setAttribute('d', 'M12 2 20 21 12 16.500 4 21z'); arrow.append(path); this.me = bodyHere(this.c) ? el('div', 'vp-me', arrow) : null; this.flag = el('div', 'vp-flag'); this.flag.hidden = true; if (this.me) this.marks.append(this.me); this.marks.append(this.flag); this.choose();
  }
  private choose() { for (const p of this.pins) p.e.setAttribute('aria-pressed', String((this.sel.k === 'plot' && p.plot === this.sel.p) || (this.sel.k === 'ward' && p.ward === this.sel.w))); }
  private point(b: HTMLElement, p: PlotAt) { if (this.ward) return; const r = b.getBoundingClientRect(), o = this.stage.getBoundingClientRect(); this.tip.replaceChildren(el('b', '', p.def.name), el('span', '', this.now(p).what)); this.tip.hidden = false; const w = this.tip.offsetWidth, h = this.tip.offsetHeight, x = clamp(r.left - o.left + r.width / 2 - w / 2, 6, Math.max(6, this.W - w - 6)), y = r.top - o.top > h + 12 ? r.top - o.top - h - 8 : r.bottom - o.top + 8; this.tip.style.transform = `translate(${x}px, ${y}px)`; }

  // ---- Choosing

  pick(s: Sel) { const w = s.k === 'plot' ? s.p.ward : s.k === 'ward' ? s.w : s.k === 'home' ? null : this.ward; this.sel = s; this.tip.hidden = true; if (w !== this.ward) { this.ward = w; this.aim(); this.place(); } this.choose(); this.tell(); this.blip(); }
  /** One level out: from a place to its ward, from there to the city. */
  private up() { if (this.search.value) { this.search.value = ''; this.search.blur(); } if (this.sel.k === 'plot') this.pick({ k: 'ward', w: this.sel.p.ward }); else if (this.sel.k !== 'home') this.pick({ k: 'home' }); }
  private spot(x: number, y: number): [number, number] { const o = this.stage.getBoundingClientRect(); return [(x - o.left - this.W / 2) / this.cam.s + this.cam.x, (y - o.top - this.H / 2) / this.cam.s + this.cam.y]; }
  private wardAt(x: number, y: number): WardId | null { const [a, b] = this.spot(x, y); return WARD_IDS.find((w) => { const q = wardBox(this.P.M, w); return a >= q[0] && b >= q[1] && a < q[0] + 8 && b < q[1] + 8; }) ?? null; }
  private click(e: MouseEvent) {
    if ((e.target as HTMLElement).closest('button')) return; const w = this.wardAt(e.clientX, e.clientY); if (!w) return this.ward ? this.pick({ k: 'home' }) : undefined; if (w !== this.ward) return this.pick({ k: 'ward', w });
    const b = bodyHere(this.c); if (!b || !WAYS.at) return; const [x, y] = this.spot(e.clientX, e.clientY), { L, M } = this.P, d = L.spot(M.face, M.x0 + x - 0.5, M.y0 + SIDE - y - 0.5), way = this.c.bound; this.blip();
    if (way) { const m = onMap(way.pos); if (Math.hypot(m.x - x, m.y - y) < 0.3) { WAYS.at.mark(null, ''); this.say('Marker cleared'); this.place(); return; } }
    WAYS.at.mark(V().set(...d).multiplyScalar(L.R + L.terrain!.height(...d)), `${WARDS[w].name}, your marker`); this.say('Marker set. The dots on the street map lead to it'); this.place();
  }
  private say(t: string) { this.note.textContent = t; this.note.hidden = false; clearTimeout(this.hush); this.hush = setTimeout(() => { this.note.hidden = true; }, 3600) as unknown as number; }
  private hush = 0;
  private key = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.code === 'Escape') return; const typing = e.target === this.search, arrows = /^Arrow(Up|Down|Left|Right)$/.exec(e.code)?.[1], take = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (this.sel.k === 'find' && (arrows === 'Up' || arrows === 'Down')) { take(); const n = this.hits.length; if (n) { this.hit = (this.hit + (arrows === 'Down' ? 1 : n - 1)) % n; this.tell(); } return; }
    if (e.code === 'Enter' && typing) { take(); const h = this.hits[this.hit]; if (h) { this.search.value = ''; this.search.blur(); this.pick(h); this.root.focus(); } return; }
    if (typing) { e.stopPropagation(); return; }
    if (e.code === 'Slash') { take(); this.search.focus(); return; } if (e.code === 'KeyM') { take(); if (!e.repeat) this.c.sheet.close(); return; } if (e.code === 'Backspace' || e.code === 'Minus') { take(); this.up(); return; }
    if (e.code === 'KeyN' && WAYS.at) { take(); return this.leave(() => WAYS.at!.places()); }
    if (e.code === 'Enter' || e.code === 'Space') { if (e.target instanceof HTMLButtonElement && e.target.closest('.vp-side')) return; take(); if (this.sel.k === 'ward') { const p = plots().find((q) => q.ward === (this.sel as { w: WardId }).w); if (p) this.pick({ k: 'plot', p }); } else if (this.sel.k === 'home') { const me = bodyHere(this.c) ? onMap(this.c.near) : null, w = me?.in ? WARD_IDS.find((q) => { const b = wardBox(this.P.M, q); return me.x >= b[0] && me.y >= b[1] && me.x < b[0] + 8 && me.y < b[1] + 8; }) : 'palace'; this.pick({ k: 'ward', w: w ?? 'palace' }); } else this.body.querySelector<HTMLButtonElement>('button.primary:not(:disabled)')?.click(); return; }
    if (arrows) { take(); const dx = arrows === 'Right' ? 1 : arrows === 'Left' ? -1 : 0, dy = arrows === 'Down' ? 1 : arrows === 'Up' ? -1 : 0; this.move(dx, dy); }
  };
  /** The next thing that way: within a ward from place to place, and over its edge into the next. */
  private move(dx: number, dy: number) {
    const s = this.sel; if (s.k === 'plot') { const [x, y] = midOf(s.p); let best: PlotAt | null = null, low = 1e9; for (const p of plots()) { if (p === s.p || p.ward !== s.p.ward) continue; const [a, b] = midOf(p), on = (a - x) * dx + (b - y) * dy, off = Math.abs((a - x) * dy) + Math.abs((b - y) * dx); if (on < 0.5) continue; const k = on + off * 1.6; if (k < low) { low = k; best = p; } } if (best) return this.pick({ k: 'plot', p: best }); const w = beside(this.P.M, s.p.ward, dx, dy); if (w !== s.p.ward) this.pick({ k: 'ward', w }); return; }
    if (s.k === 'ward') { const w = beside(this.P.M, s.w, dx, dy); if (w !== s.w) this.pick({ k: 'ward', w }); return; } this.pick({ k: 'ward', w: 'palace' });
  }

  // ---- The words beside it

  private tell() { const s = this.sel, at = this.body.scrollTop, kids = s.k === 'home' ? this.home() : s.k === 'ward' ? this.wardly(s.w) : s.k === 'plot' ? this.plotly(s.p) : s.k === 'moon' ? this.moonly(s.i) : s.k === 'seen' ? this.seen() : this.found(); this.body.replaceChildren(...kids.filter((k): k is HTMLElement => !!k)); this.body.scrollTop = s.k === 'find' ? at : 0; }
  private line(p: PlotAt, sub: string, cls = '') { const b = btn(`vp-row ${cls}`, () => this.pick({ k: 'plot', p }), plotIcon(p.def), el('span', '', el('b', '', p.def.name), el('small', '', sub))); if (seenOf(this.c).been.includes(p.def.id)) b.append(el('em', '', 'Seen')); return b; }
  private home(): (HTMLElement | null)[] {
    const R = this.R, c = this.c, h = hourThere(c), loose = R.end ? [] : R.loose, st = steps(c), on = this.on.filter((o) => o.in < 3).slice(0, 5), hold = Math.round(R.hold);
    return [
      el('header', 'vp-title', primeIcon(), el('div', '', el('h2', '', 'Venar Prime'), el('p', '', h === null ? `Near the star ${this.P.star.name}` : `${clock(h)} in the city`))), el('p', '', aboutOf(this.R.end, ABOUT)),
      el('div', 'vp-hold', el('b', '', 'The Paramount’s hold on the city', el('span', '', `${hold}%`)), bar(hold, holdOf(hold)), el('p', '', stands(R)), loose.length ? el('p', 'free', `Free: ${loose.map((w) => WARDS[w].name).join(', ')}.`) : null, el('ul', 'vp-key', ...(['his', 'slack', 'free'] as const).map((k) => { const i = el('i'); i.style.background = HOLD[k].css; return el('li', '', i, { his: 'His', slack: 'Wavering', free: 'Free of him' }[k]); }))),
      st.length ? el('h3', '', R.side === 'none' && !R.end ? 'Two ways in' : 'Next') : null, ...st.map((s) => this.stepCard(s)),
      el('h3', '', 'Three places to go now'), ...tips(c).map((t) => this.line(t.plot, t.why)),
      on.length ? el('h3', '', 'What is on') : null, ...on.map((o) => this.onLine(o)),
    ];
  }
  private onLine(o: On) { const p = plotBy(o.s.plot)!; return this.line(p, `${o.s.name}. ${o.in === 0 ? 'On now' : `Starts at ${clock((hourThere(this.c) ?? 0) + o.in)}`}`, o.in === 0 ? 'on' : ''); }
  private stepCard(s: Step) {
    const p = s.plot ? plotBy(s.plot) : null, W = WAYS.at, go = p ? () => this.travel(keyOf(p.def.id)) : s.moon !== undefined ? () => this.travel(`moon-${s.moon}`) : s.key ? () => this.travel(s.key!) : null, off = W?.stuck() ?? null;
    const b = go ? btn('primary', go, 'Go there') : null; if (b && off) { b.disabled = true; b.title = off; } return el('article', `vp-step ${s.side ?? ''}`, el('small', '', s.from), el('b', '', s.title), el('p', '', s.todo), s.far !== undefined ? bar(s.far * 100, 'slack') : null, b || p ? el('div', 'vp-acts', b, p ? btn('', () => this.pick({ k: 'plot', p }), 'Show on the map') : null) : null);
  }
  private wardly(w: WardId): (HTMLElement | null)[] {
    const D = WARDS[w], g = this.R.grip(w), h = holdOf(g), mine = plots().filter((p) => p.ward === w), S = seenOf(this.c), jobs = this.deedsOn((d) => d.ward === w);
    return [el('header', 'vp-title', wardIcon(w), el('div', '', el('h2', '', D.name), el('p', '', `A ward of the Metropole. You have seen ${mine.filter((p) => S.been.includes(p.def.id)).length} of its ${mine.length} places`))), el('p', '', D.about),
      el('div', 'vp-hold', el('b', '', gripWord(g), el('span', '', `${Math.round(g)}%`)), bar(g, h)), D.folk?.length ? el('p', 'dim', `Who lives here: ${D.folk.map((f) => PEOPLES[f.people].of).join(', ')}.`) : null,
      el('h3', '', 'Places'), ...mine.map((p) => { const on = this.on.find((o) => o.s.plot === p.def.id && o.in === 0); return this.line(p, on ? `On now: ${on.s.name}` : this.now(p).what, on ? 'on' : ''); }), jobs.length ? el('h3', '', this.jobHead) : null, ...jobs.map((d) => this.deed(d))];
  }
  private deed(d: (typeof DEEDS)[number]) { const p = plotBy(d.plot), done = this.R.did(d.key), kids = [el('small', '', `${d.side === 'rising' ? 'Against him' : 'For him'}${done ? '. Done' : ''}`), el('b', '', d.name), el('span', '', whole(d.todo))], cls = `vp-deed ${d.side}${done ? ' done' : ''}`; return p && !(this.sel.k === 'plot' && this.sel.p === p) ? btn(cls, () => this.pick({ k: 'plot', p }), ...kids) : el('div', cls, ...kids); }
  private travel(key: string, how: 'appear' | 'warp' = 'appear') { const W = WAYS.at; if (W) this.leave(() => W.go(key, how, this.P.star)); }
  private acts(key: string, at: PlotAt | null) {
    const W = WAYS.at; if (!W) return null; const off = W.stuck(), b = bodyHere(this.c), go = btn('primary', () => this.travel(key), 'Go there now'), fly = btn('', () => this.travel(key, 'warp'), 'Fly there'), d = at && b ? plotPos(at).distanceTo(this.c.near) : null, marked = at && this.c.bound?.name === at.def.name, M = this.P.M;
    go.disabled = fly.disabled = !!off; return el('div', 'vp-go', d !== null && d < 75 ? el('p', '', 'You are here.') : el('div', 'vp-acts', go, fly, at && b && onMap(this.c.near).far < 20_000 ? btn('', () => { W.mark(marked ? null : plotPos(at), at.def.name); this.say(marked ? 'Marker cleared' : `${at.def.name} is marked. Follow the dots`); this.blip(); this.tell(); this.place(); }, marked ? 'Clear the marker' : 'Mark the way') : null), off ? el('p', 'bad', off) : el('p', 'dim', d !== null && d >= 75 ? `${fmtDist(d)} from you${d < 6000 ? `, ${walk(d)} on foot` : ''}.` : M && !b ? 'You will be set down at the door.' : ''));
  }
  private now(p: PlotAt) { return asNow(p.def, this.R.end); }
  /** What can be done about him: once he is out of it, only what was. */
  private deedsOn(f: (d: (typeof DEEDS)[number]) => boolean) { return DEEDS.filter((d) => f(d) && (!this.R.end || this.R.did(d.key))); }
  private get jobHead() { return this.R.end ? 'What you did here' : 'What you can do about him'; }
  private plotly(p: PlotAt): (HTMLElement | null)[] {
    const D = this.now(p), jobs = this.deedsOn((d) => d.plot === D.id), on = this.on.filter((o) => o.s.plot === D.id), been = seenOf(this.c).been.includes(D.id), risk = D.risk ?? 0;
    return [el('header', 'vp-title', plotIcon(D), el('div', '', el('h2', '', D.name), btn('plain', () => this.pick({ k: 'ward', w: p.ward }), WARDS[p.ward].name))), this.shot(p), this.acts(keyOf(D.id), p), el('p', '', D.what),
      el('dl', '', el('dt', '', 'To do'), el('dd', '', D.todo), el('dt', '', 'You get'), el('dd', '', D.gain), el('dt', '', 'Danger'), el('dd', risk > 1 ? 'bad' : '', DANGER[risk]), ...on.flatMap((o) => [el('dt', '', o.in === 0 ? 'On now' : `At ${clock(o.s.from)}`), el('dd', o.in === 0 ? 'gold' : '', `${o.s.name}. ${o.s.what}`)]), el('dt', '', 'So far'), el('dd', '', been ? 'You have been here.' : 'You have not been here.')),
      jobs.length ? el('h3', '', this.jobHead) : null, ...jobs.map((d) => this.deed(d))];
  }
  /** The place itself, out of the same plan the street is built from. */
  private shot(p: PlotAt) { return el('div', 'vp-shot', portrait(p.def.id, holdOf(this.R.grip(p.ward)))); }
  private moonly(i: 0 | 1 | 2): (HTMLElement | null)[] { const m = MOONS[i], s = this.R.moon(i), jobs = this.deedsOn((d) => d.plot === m.key), pic = el('i', `m${i}`), e = el('div', `vp-moon big s${s}`, pic); e.style.setProperty('--c', m.css); return [el('header', 'vp-title', e, el('div', '', el('h2', '', m.name), el('p', '', `Death star. ${['The Paramount’s', 'Out of action', 'Destroyed', 'Yours'][s]}`))), s === 2 ? null : this.acts(m.key, null), el('p', '', m.what), el('dl', '', el('dt', '', 'To do'), el('dd', '', s === 0 ? m.todo : 'Nothing more. It has been dealt with.'), el('dt', '', 'Commander'), el('dd', '', m.commander)), jobs.length ? el('h3', '', this.jobHead) : null, ...jobs.map((d) => this.deed(d))]; }
  private seen(): (HTMLElement | null)[] {
    const S = seenOf(this.c), all = plots(), n = all.filter((p) => S.been.includes(p.def.id)).length, R = this.R, next = PRIZES.find((_, i) => i >= S.won), sides = (['rising', 'regime'] as const).map((s) => { const l = DEEDS.filter((d) => d.side === s); return [s, l.filter((d) => R.did(d.key)).length, l.length] as const; });
    return [el('header', 'vp-title', primeIcon(), el('div', '', el('h2', '', 'Seen and done'), el('p', '', `${n} of ${all.length} places`))), bar((n / all.length) * 100, 'slack'), el('p', '', next ? (n >= next.at ? `You are owed something: ${low(next.what)}. Ask the host at any port.` : `At ${next.at} places the host at any port gives you: ${low(next.what)}.`) : 'You have had everything there is to have for getting about.'),
      ...WARD_IDS.map((w) => { const mine = all.filter((p) => p.ward === w); return el('div', 'vp-set', btn('plain', () => this.pick({ k: 'ward', w }), WARDS[w].name), el('div', '', ...mine.map((p) => { const b = btn(`vp-coin${S.been.includes(p.def.id) ? ' got' : ''}`, () => this.pick({ k: 'plot', p }), plotIcon(p.def)); b.title = p.def.name; b.setAttribute('aria-label', `${p.def.name}${S.been.includes(p.def.id) ? ', seen' : ', not seen yet'}`); return b; }))); }),
      el('h3', '', 'What you have done about him'), ...sides.map(([s, k, of]) => el('p', 'vp-tally', el('span', '', s === 'rising' ? 'Against him' : 'For him'), el('b', '', `${k} of ${of}`))), ...DEEDS.filter((d) => R.did(d.key)).map((d) => this.deed(d))];
  }

  // ---- Looking for something

  private look() { const q = this.search.value.trim(); if (!q) { if (this.sel.k === 'find') { this.sel = this.ward ? { k: 'ward', w: this.ward } : { k: 'home' }; this.tell(); } return; } this.hit = 0; this.sel = { k: 'find' }; this.hits = findPrime(q).slice(0, 14).flatMap(({ id }): Sel[] => { if (id === 'world') return [{ k: 'home' }]; if (id.startsWith('ward:')) return [{ k: 'ward', w: id.slice(5) as WardId }]; if (id.startsWith('moon:')) return [{ k: 'moon', i: +id.slice(5) as 0 }]; const p = plotBy(id); return p ? [{ k: 'plot', p }] : []; }); this.tell(); }
  private found(): HTMLElement[] {
    if (!this.hits.length) return [el('p', 'dim', `Nothing here goes by “${this.search.value.trim()}”. Try a plainer word, such as shop, food, music or work.`)];
    return [el('h3', '', 'Found'), ...this.hits.map((h, i) => { const go = () => { this.search.value = ''; this.pick(h); }, b = h.k === 'plot' ? btn('vp-row', go, plotIcon(h.p.def), el('span', '', el('b', '', h.p.def.name), el('small', '', `${WARDS[h.p.ward].name}. ${this.now(h.p).what}`))) : h.k === 'ward' ? btn('vp-row', go, wardIcon(h.w), el('span', '', el('b', '', WARDS[h.w].name), el('small', '', WARDS[h.w].about))) : h.k === 'moon' ? btn('vp-row', go, primeIcon(), el('span', '', el('b', '', MOONS[h.i].name), el('small', '', 'Death star'))) : btn('vp-row', go, primeIcon(), el('span', '', el('b', '', 'Venar Prime'), el('small', '', 'The planet, and who runs it'))); b.setAttribute('aria-current', String(i === this.hit)); return b; })];
  }
}
const low = (s: string) => s[0]!.toLowerCase() + s.slice(1);
