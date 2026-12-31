import './prix.css';
import { clamp } from '../../../core/math';
import { el } from '../../../ui/dom';
import { ORDINAL, RIVAL, type RivalId } from './cast';
import { face, thing, type FaceId } from './faces';
import type { Track } from './plan';
import { ITEMS, type Item, type Race, type Racer } from './sim';

/** Place, lap, time and a map, and whoever is talking. It is only there while there is a race, but for the talking. */

const ORD = ['', 'st', 'nd', 'rd', 'th', 'th', 'th', 'th', 'th'];
export const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
export const nameOf = (r: { id: string; me: boolean }) => (r.me ? 'You' : RIVAL[r.id as RivalId]?.short ?? 'Your best lap');
export const cssOf = (r: { id: string; me: boolean }) => (r.me ? '#fff' : RIVAL[r.id as RivalId]?.css ?? '#9adfff');
const wipe = (e: HTMLElement, c: string) => { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); };
export interface Row { place: string; name: string; note?: string; time: string; pay: string; me: boolean }

export class RaceHud {
  readonly root = el('div', 'prix off'); private talkBox = el('div', 'prix');
  private num = el('span'); private sup = el('sup'); private big = el('b', '', this.num, this.sup); private lap = el('b'); private time = el('span'); private best = el('small'); private placeBox = el('div', 'px-place', this.big, el('div', 'px-lap', this.lap, this.time, this.best));
  private list = el('ol', 'px-list'); private rows = new Map<string, { li: HTMLElement; gap: HTMLElement; y: number }>(); private map = document.createElement('canvas'); private road: Path2D | null = null; private fit = { x: 0, y: 0, k: 1, ax: 0, ay: 2 };
  private itemC = document.createElement('canvas'); private item = el('div', 'px-item', this.itemC); private fuel = el('i'); private fuelBox = el('div', 'px-fuel', el('span', '', this.fuel)); private word = el('p'); private low = el('div', 'px-low', this.item, this.fuelBox);
  private pic = document.createElement('canvas'); private who = el('b'); private line = el('p'); private say = el('div', 'px-say', this.pic, el('div', '', this.who, this.line)); private count = el('div', 'px-big'); private tags = Array.from({ length: 8 }, () => el('span', 'px-tag')); private keys = el('div', 'px-keys'); private speed = el('b'); private speedBox = el('div', 'px-speed', this.speed, el('small', '', 'm/s')); private noteEl = el('div', 'px-note'); private card: HTMLElement | null = null;
  private host: HTMLElement | null; private was = { place: 0, item: '' as string, word: '', sec: -1, lap: '' }; private t = 0; private talk: { id: FaceId; left: number; full: number; len: number } | null = null; private mapT = 0;
  constructor() {
    this.host = document.querySelector('.hud'); this.fuelBox.append(this.word); this.map.className = 'px-map'; this.map.width = this.map.height = 420; this.itemC.width = this.itemC.height = 148; this.pic.width = this.pic.height = 184;
    this.root.append(...this.tags, this.placeBox, this.list, this.speedBox, this.keys, this.map, this.low, this.count, this.noteEl); this.talkBox.append(this.say); this.host?.append(this.root, this.talkBox); this.say.setAttribute('aria-live', 'polite');
  }
  track(t: Track) {
    // Seen from whichever side shows most of it.
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < t.n; i += 8) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a]!, t.p[i * 3 + a]!); hi[a] = Math.max(hi[a]!, t.p[i * 3 + a]!); } const s = [0, 1, 2].map((a) => hi[a]! - lo[a]!), ay = s[1]! > Math.min(s[0]!, s[2]!) * 1.4 ? 1 : 2, F = this.fit; F.ax = 0; F.ay = ay; const m = Math.max(s[0]!, s[ay]!); F.k = 372 / m; F.x = (lo[0]! + hi[0]!) / 2; F.y = (lo[ay]! + hi[ay]!) / 2;
    const p = (this.road = new Path2D()); for (let i = 0; i < t.n; i += 5) { const x = this.mx(t.p[i * 3]!), y = this.my(t.p[i * 3 + ay]!); if (i) p.lineTo(x, y); else p.moveTo(x, y); } p.closePath(); void (lo = hi = []); this.start = [this.mx(t.p[0]!), this.my(t.p[ay]!)];
  }
  private start = [0, 0]; private mx(x: number) { return 210 + (x - this.fit.x) * this.fit.k; } private my(y: number) { return 210 + (y - this.fit.y) * this.fit.k * (this.fit.ay === 1 ? -1 : 1); }
  show(on: boolean) { this.root.classList.toggle('off', !on); this.host?.classList.toggle('racing', on); if (!on) { this.host?.classList.remove('told'); this.legend(null); this.rows.clear(); this.list.replaceChildren(); this.was = { place: 0, item: '', word: '', sec: -1, lap: '' }; } }
  /** Only the talking, and the way past it if `intro`. */
  told(on: boolean, intro = false) { this.root.classList.toggle('told', on); this.host?.classList.toggle('told', on && intro); }
  number(n: string, sub = '') { this.count.replaceChildren(n, ...(sub ? [el('small', '', sub)] : [])); wipe(this.count, 'on'); }
  note(s: string, css = '') { this.noteEl.textContent = s; this.noteEl.style.color = css; wipe(this.noteEl, 'on'); }
  /** Somebody speaks. */
  speak(id: FaceId, name: string, css: string, text: string, secs: number) { this.talk = { id, left: secs, full: secs, len: text.length }; this.who.textContent = name; this.line.textContent = text; this.say.style.setProperty('--c', css); this.say.classList.add('on'); this.mapT = 0; }
  /** Somebody’s name over their ship. `x` and `y` are -1 to 1 across the picture. */
  tag(i: number, k: number, x: number, y: number, r: Racer | null) { const e = this.tags[i]!; if (k <= 0.02 || !r) { if (e.style.opacity !== '0') e.style.opacity = '0'; return; } if (e.dataset.r !== r.id) { e.dataset.r = r.id; e.textContent = nameOf(r); e.style.color = cssOf(r); } e.style.opacity = k.toFixed(2); e.style.transform = `translate(${((x * 0.5 + 0.5) * innerWidth).toFixed(1)}px, ${((0.5 - y * 0.5) * innerHeight).toFixed(1)}px) translate(-50%, -100%)`; }
  hush() { this.noteEl.classList.remove('on'); }
  /** The keys, for somebody who has not raced before. */
  legend(keys: readonly [string, string][] | null) { this.keys.replaceChildren(...(keys ?? []).map(([k, w]) => el('span', '', ...k.split(' ').map((q) => el('kbd', '', q)), w))); }
  get talking() { return !!this.talk; }
  update(dt: number, race: Race | null, track: Track, solo: { best: number | null; ghost: { s: number; x: number } | null } | null) {
    this.t += dt; const S = this.talk, tick = (this.mapT -= dt) <= 0; if (tick) this.mapT = 1 / 24;
    if (S) { S.left -= dt; if (S.left <= 0) { this.talk = null; this.say.classList.remove('on'); } else if (tick) { const g = this.pic.getContext('2d'); const run = S.left > 0.5 && S.full - S.left < S.len * 0.06 ? 1 : 0; if (g) face(g, S.id, run * clamp(0.5 + 0.55 * Math.sin(this.t * 17) * Math.sin(this.t * 7.3 + 1), 0, 1), this.t); } }
    const me = race?.me; if (!race || !me) return; const W = this.was;
    if (me.place !== W.place) { this.num.textContent = `${me.place}`; this.sup.textContent = ORD[me.place] ?? 'th'; if (W.place && race.rolling) wipe(this.big, me.place < W.place ? 'up' : 'down'); this.big.classList.toggle(me.place < W.place ? 'down' : 'up', false); W.place = me.place; }
    this.big.style.display = solo ? 'none' : ''; const lap = `Lap ${clamp(me.lap + 1, 1, race.laps)} of ${race.laps}`; if (lap !== W.lap) this.lap.textContent = W.lap = lap; const t = me.done || Math.max(0, race.t), sec = Math.floor(t * 20); if (sec !== W.sec) { W.sec = sec; this.time.textContent = clock(solo ? Math.max(0, race.t - me.mark) : t); const b = solo ? solo.best : me.laps.length ? Math.min(...me.laps) : 0; this.best.textContent = b ? `Best lap ${clock(b)}` : ''; }
    const it = me.item ?? ''; if (it !== W.item) { W.item = it; const c = it ? ITEMS[it as Item].css : ''; this.item.classList.toggle('full', !!it); this.item.style.setProperty('--c', c); const g = this.itemC.getContext('2d'); if (g) thing(g, me.item, c); }
    this.speed.textContent = `${Math.round(me.v / 5) * 5}`; this.item.style.display = race.items ? '' : 'none'; this.fuel.style.transform = `scaleX(${me.fuel.toFixed(3)})`; this.fuelBox.classList.toggle('hot', me.burning);
    const word = me.item ? `Space|${ITEMS[me.item].name}` : me.slip > 0.6 && !solo ? '|In their wake' : `Shift|Boost`; if (word !== W.word) { W.word = word; const [k, s] = word.split('|') as [string, string]; this.word.replaceChildren(...(k ? [el('kbd', '', k)] : []), s); }
    if (!tick) return;
    if (!solo) for (const r of race.order) { let q = this.rows.get(r.id); if (!q) { const li = el('li', r.me ? 'me' : ''), i = el('i'), gap = el('em'); li.style.color = r.me ? '' : ''; i.style.background = cssOf(r); li.append(i, nameOf(r), gap); this.list.append(li); q = { li, gap, y: -1 }; this.rows.set(r.id, q); } if (q.y !== r.place) { q.y = r.place; q.li.style.transform = `translateY(${(r.place - 1) * 23}px)`; } const g = r.me ? 0 : r.done && me.done ? r.done - me.done : (me.d - r.d) / Math.max(700, me.v), s = r.me || race.t < 3 ? '' : `${g > 0 ? '+' : '−'}${Math.abs(g).toFixed(1)}`; if (q.gap.textContent !== s) q.gap.textContent = s; }
    const g = this.map.getContext('2d'); if (!g || !this.road) return; g.clearRect(0, 0, 420, 420); g.lineJoin = 'round'; g.strokeStyle = 'rgb(10 9 14 / 0.7)'; g.lineWidth = 15; g.stroke(this.road); g.strokeStyle = 'rgb(243 238 230 / 0.9)'; g.lineWidth = 6; g.stroke(this.road); g.fillStyle = '#fff'; g.fillRect(this.start[0]! - 2.5, this.start[1]! - 14, 5, 28);
    const dot = (s: number, css: string, r: number) => { const i = track.i(track.wrap(s)) * 3, x = this.mx(track.p[i]!), y = this.my(track.p[i + this.fit.ay]!); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = css; g.fill(); g.lineWidth = 3; g.strokeStyle = '#17151b'; g.stroke(); };
    if (solo?.ghost) dot(solo.ghost.s, '#9adfff', 8); for (let i = race.order.length - 1; i >= 0; i--) { const r = race.order[i]!; if (!r.me) dot(r.d, cssOf(r), 8); } dot(me.d, '#ffb03a', 12);
  }
  /** How it came out. `photo`: seconds either side of the player, for the picture from the line. */
  result(title: string, sub: string, rows: readonly Row[], photo: readonly { r: Racer; dt: number }[] | null) {
    this.clear(); const t = el('table', '', el('tbody', '', ...rows.map((r) => el('tr', r.me ? 'me' : '', el('td', '', r.place), el('td', '', r.name, r.note ? el('small', '', r.note) : null), el('td', '', r.time), el('td', '', r.pay))))); let c: HTMLCanvasElement | null = null;
    if (photo) { c = document.createElement('canvas'); c.width = 1140; c.height = 200; finish(c, photo); } this.card = el('div', 'px-card', el('h2', '', title), el('p', '', sub), c, t); this.root.append(this.card); this.told(true);
  }
  get shown() { return !!this.card; }
  clear() { this.card?.remove(); this.card = null; this.told(false); }
  dispose() { this.show(false); this.root.remove(); this.talkBox.remove(); }
}
/** One thin slice of the line, looked at for a third of a second. */
function finish(c: HTMLCanvasElement, all: readonly { r: Racer; dt: number }[]) {
  const g = c.getContext('2d'); if (!g) return; const W = c.width, H = c.height, px = W * 2.2, X = W * 0.5; g.fillStyle = '#b9b2a4'; g.fillRect(0, 0, W, H); for (let x = 0; x < W; x += 2) { g.fillStyle = `rgb(20 16 24 / ${(0.05 + 0.09 * Math.abs(Math.sin(x * 12.9898) * 43758.5453 % 1)).toFixed(3)})`; g.fillRect(x, 0, 2, H); } g.fillStyle = 'rgb(30 24 34 / 0.25)'; for (let i = 1; i < 8; i++) g.fillRect(0, (i * H) / 8, W, 1);
  const best = Math.min(...all.map((q) => q.dt)); for (const { r, dt } of [...all].sort((a, b) => b.dt - a.dt)) { const x = X + (dt - best) * px - 130, y = H * (0.5 + clamp(r.x / 330, -0.34, 0.34)), l = 60 + r.trim.len * 3.4, h = 9 + r.trim.half * 0.9; g.fillStyle = cssOf(r); g.strokeStyle = '#1d1a22'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l * 0.35, y - h * 0.8); g.lineTo(x + l * 0.72, y - h * 0.9); g.lineTo(x + l, y - h * 2); g.lineTo(x + l * 0.93, y); g.lineTo(x + l, y + h * 1.6); g.lineTo(x + l * 0.6, y + h * 0.8); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#1d1a22'; g.beginPath(); g.ellipse(x + l * 0.34, y - h * 0.25, l * 0.1, h * 0.28, 0, 0, 7); g.fill(); g.fillStyle = 'rgb(255 170 60 / 0.6)'; g.fillRect(x + l, y - h * 0.4, 90, h * 0.8); g.fillStyle = '#17151b'; g.font = '600 22px "Barlow Semi Condensed", sans-serif'; g.fillText(`${nameOf(r)}${dt > best ? `  +${(dt - best).toFixed(3)}` : ''}`, Math.min(W - 200, x + l + 100), y + 7); }
  g.fillStyle = '#c2202e'; g.fillRect(X - 131, 0, 2, H);
}
export { ORDINAL };
