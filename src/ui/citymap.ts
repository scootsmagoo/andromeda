import { el, fmtDist } from './dom';
import { glyph, type BlipKind } from './glyphs';
import { Lens } from './mapink';
import { drawMe, drawRoute, stamp, type Chart } from './minimap';
import { WARDS, isPrime, wardAt } from '../universe/capital';
import { AVENUE, DISTRICT, type CityLayout } from '../universe/citylayout';
import { districtName, faceOf, placeName, streetName, wardName, type Streets } from '../universe/citymap';

import { advice, drawLines, drawStops, stopAt, stopSub } from './transitmap';

type V3 = { x: number; y: number; z: number };
export interface MapPlace { kind: BlipKind; name: string; sub: string; at: V3 }
export interface MapHooks {
  close(): void;
  /** Sets the place to go, or takes it away. */
  mark(at: V3 | null, name: string): void;
  way(): V3 | null;
  blip(): void;
}
const KEY: [BlipKind | 'me', string][] = [['me', 'You'], ['ship', 'Your ship'], ['car', 'Your cars'], ['way', 'Your marker'], ['favour', 'Favours'], ['wish', 'Offers a job'], ['story', 'The story'], ['job', 'Contracts'], ['station', 'Stations'], ['port', 'Landing pads'], ['quarter', 'Old quarter'], ['enclave', 'Peoples’ quarters'], ['civic', 'Public buildings'], ['evening', 'An evening out'], ['landmark', 'Landmark'], ['target', 'Next town']];
const FONT = '"Barlow Semi Condensed", "Arial Narrow", sans-serif';
/** Most and least pixels to a metre. */
const MOST = 2.4;

/** The whole town on the whole screen: look about, read the street names, click on where to go. */
export class CityMap {
  isOpen = false;
  private can = el('canvas');
  private c = this.can.getContext('2d')!;
  private name = el('h2');
  private sub = el('p');
  private list = el('ul', 'cm-list');
  private tipB = el('b');
  private tipS = el('span');
  /** What the marks mean. Only those that are on this map: a key to what is not there is no help. */
  private key = new Map<BlipKind | 'me', HTMLElement>();
  private tip = el('div', 'cm-tip', this.tipB, this.tipS);
  private foot = el('span', '', 'Click where you want to go. Click again to clear it');
  private root = el('div', 'cmap');
  private lens = new Lens();
  /** What is at the top of the screen, planet axes. It stays put while the map is moved about. */
  private top: V3 = { x: 0, y: 1, z: 0 };
  private q!: Chart;
  private streets!: Streets;
  private places: MapPlace[] = [];
  private least = 0.05;
  private want = 1;
  private limit: { at: V3; r: number } | null = null;
  private drag: { x: number; y: number; far: number } | null = null;
  private mouse = { x: -1, y: -1 };
  private stale = true;
  private keys = new Set<string>();

  constructor(parent: HTMLElement, private on: MapHooks) {
    const shut = el('button', 'cm-close', 'Close');
    shut.onclick = () => on.close();
    const key = el('ul', 'cm-key', ...KEY.map(([k, t]) => { const i = el('i'); i.append(k === 'me' ? this.me() : this.icon(k)); const e = el('li', '', i, t); this.key.set(k, e); return e; }));
    this.root.append(this.can, el('div', 'cm-side', this.name, this.sub, el('h3', '', 'Places'), this.list, el('h3', '', 'Key'), key), shut, el('div', 'cm-foot', this.foot), this.tip);
    this.root.hidden = this.tip.hidden = true;
    parent.append(this.root);
    addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (['Escape', 'KeyI', 'KeyM'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) on.close(); }
      else if (/^(Key[WASD]|Arrow\w+|Equal|Minus|NumpadAdd|NumpadSubtract)$/.test(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); this.keys.add(e.code); }
    }, true);
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('resize', () => { if (this.isOpen) this.fit(); });
    const can = this.can;
    can.addEventListener('pointerdown', (e) => { can.setPointerCapture(e.pointerId); this.drag = { x: e.clientX, y: e.clientY, far: 0 }; });
    can.addEventListener('pointermove', (e) => {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      const d = this.drag;
      if (d) {
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        d.far += Math.abs(dx) + Math.abs(dy); d.x = e.clientX; d.y = e.clientY;
        if (d.far > 5) { this.pan(-dx, -dy); can.classList.add('drag'); }
      }
      this.point();
    });
    can.addEventListener('pointerup', (e) => { const d = this.drag; this.drag = null; can.classList.remove('drag'); if (d && d.far <= 5) this.click(e.clientX, e.clientY, e.button === 2); });
    can.addEventListener('pointerleave', () => { this.mouse.x = -1; this.tip.hidden = true; });
    can.addEventListener('contextmenu', (e) => e.preventDefault());
    can.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(-Math.sign(e.deltaY) * Math.min(0.4, Math.abs(e.deltaY) * 0.0022 + 0.05)), e.clientX, e.clientY); }, { passive: false });
  }
  private icon(k: BlipKind) { const g = glyph(k, 2), c = el('canvas'); c.width = g.width; c.height = g.height; c.style.width = `${g.width / 2}px`; c.getContext('2d')!.drawImage(g, 0, k === 'way' ? g.height * 0.24 : 0); return c; }
  private me() { const c = el('canvas'); c.width = c.height = 44; c.style.width = '22px'; drawMe(c.getContext('2d')!, 22, 23, 0.5, 1.7); return c; }

  /** `limit` keeps the view over the town. City worlds go on for ever. */
  open(o: { chart: Chart; streets: Streets; title: string; sub: string; places: MapPlace[]; limit: { at: V3; r: number } | null }) {
    this.q = o.chart; this.streets = o.streets; this.limit = o.limit; this.places = o.places;
    this.name.textContent = o.title; this.sub.textContent = o.sub;
    this.isOpen = true;
    this.root.hidden = false;
    this.fit();
    const { lens } = this, me = this.q.me, L = this.q.atlas!.L, w = innerWidth - 300, h = innerHeight;
    // Streets run square to the screen, with whichever way is nearest north at the top.
    const f = this.face(me.x, me.y, me.z), e = 0.5, l = L.R, a = this.at(f, g.x, g.y - e), b = this.at(f, g.x, g.y + e), v = { x: (b.x - a.x) * l, y: (b.y - a.y) * l, z: (b.z - a.z) * l }, up = { x: me.x, y: me.y, z: me.z };
    lens.aim(up, v.x, v.y, v.z);
    const best = [[lens.d, -1], [lens.d, 1], [lens.r, 1], [lens.r, -1]].map(([p, s]) => ({ p: p as V3, s: s as number })).sort((p, q) => q.p.y * q.s - p.p.y * p.s)[0]!;
    this.top = { x: best.p.x * best.s, y: best.p.y * best.s, z: best.p.z * best.s };
    this.least = this.limit ? Math.min(w, h) / (this.limit.r * 2.5) : 0.09;
    lens.s = this.want = Math.max(this.least, Math.min(0.55, this.limit ? h / 1500 : h / 1700));
    this.move(up);
    this.fill();
    this.foot.textContent = 'Click where you want to go. Click again to clear it';
  }
  close() { this.isOpen = false; this.root.hidden = this.tip.hidden = true; this.keys.clear(); this.drag = null; }
  private fit() {
    const k = Math.min(2, devicePixelRatio || 1);
    this.can.width = Math.round(innerWidth * k); this.can.height = Math.round(innerHeight * k);
    this.stale = true;
  }
  private get k() { return this.can.width / innerWidth; }
  private fill() {
    const way = this.on.way();
    this.list.replaceChildren(...(this.places.length ? this.places : []).map((p) => {
      const i = el('i'), b = el('button', way && far(way, p.at) < 3 ? 'on' : '', i, el('div', '', el('b', '', p.name), el('span', '', p.sub)));
      i.append(this.icon(p.kind));
      b.onclick = () => { const w = this.on.way(), had = w && far(w, p.at) < 3; this.on.mark(had ? null : p.at, p.name); if (!had) { this.move(p.at); this.anchor.x = this.mid; this.anchor.y = innerHeight / 2; this.want = Math.max(this.want, 0.7); } this.foot.textContent = had ? 'Marker cleared' : this.told(p.name, p.at); this.fill(); this.on.blip(); this.stale = true; };
      return el('li', '', b);
    }));
    const on = new Set<string>(['me', ...this.places.map((p) => p.kind)]);
    for (let i = 0; i < this.q.count; i++) on.add(this.q.blips[i]!.kind);
    if (way) on.add('way');
    for (const [k, e] of this.key) e.style.display = on.has(k) ? '' : 'none';
  }

  // ---- Looking about

  private move(p: V3) {
    const q = this.limit, R = Math.hypot(this.q.me.x, this.q.me.y, this.q.me.z);
    let { x, y, z } = p;
    if (q) { const l = Math.hypot(x, y, z), d = Math.hypot(x / l - q.at.x, y / l - q.at.y, z / l - q.at.z) * R; if (d > q.r) { const t = q.r / d; x = q.at.x + (x / l - q.at.x) * t; y = q.at.y + (y / l - q.at.y) * t; z = q.at.z + (z / l - q.at.z) * t; } }
    const l = R / Math.hypot(x, y, z);
    this.lens.aim({ x: x * l, y: y * l, z: z * l }, this.top.x, this.top.y, this.top.z);
    this.stale = true;
  }
  /** Moves the view by so many CSS pixels. */
  private pan(dx: number, dy: number) { this.move(this.under(this.mid + dx, innerHeight / 2 + dy)); }
  /** The panel covers the left of the screen, so the middle is right of the middle. */
  private get mid() { return innerWidth > 800 ? (innerWidth + 296) / 2 : innerWidth / 2; }
  /** The ground under a point of the screen, planet axes. */
  private under(px: number, py: number): V3 {
    const { o, r, d, s } = this.lens, x = (px - this.mid) / s, y = (py - innerHeight / 2) / s, p = { x: o.x + r.x * x + d.x * y, y: o.y + r.y * x + d.y * y, z: o.z + r.z * x + d.z * y }, l = Math.hypot(o.x, o.y, o.z) / Math.hypot(p.x, p.y, p.z);
    return { x: p.x * l, y: p.y * l, z: p.z * l };
  }
  private anchor = { x: 0, y: 0 };
  private zoom(f: number, x = this.mid, y = innerHeight / 2) {
    this.want = Math.min(MOST, Math.max(this.least, this.want * f));
    this.anchor.x = x; this.anchor.y = y;
  }

  // ---- Pointing

  private hit(x: number, y: number): { at: V3; name: string; sub: string; way: boolean } | null {
    const { lens, q } = this, way = this.on.way(), near = (p: V3, r: number, up = 0) => { lens.to(p.x, p.y, p.z); return Math.hypot(lens.px - lens.x + this.mid - x, lens.py - lens.y + innerHeight / 2 - up - y) < r; };
    if (way && near(way, 13, 7)) return { at: way, name: 'Where you are going', sub: 'Click to clear it', way: true };
    for (const p of this.places) if (near(p.at, 12)) return { at: p.at, name: p.name, sub: p.sub, way: false };
    for (let i = q.count - 1; i >= 0; i--) { const b = q.blips[i]!; if (b.label && near(b, 12)) return { at: { x: b.x, y: b.y, z: b.z }, name: b.label, sub: b.sub, way: false }; }
    for (const n of q.nets) for (const s of n.stations) { const p = stopAt(q.atlas!.L, n, s, Math.hypot(q.me.x, q.me.y, q.me.z)); if (near(p, 9)) return { at: p, name: s.name, sub: stopSub(n, s), way: false }; }
    for (const f of q.atlas!.fixtures.values()) if (f.kind !== 'quarter') { const p = this.world(f.face, f.x, f.y); if (near(p, 13)) return { at: p, name: f.kind === 'port' ? 'Landing pads' : placeName(q.atlas!.L, 'landmark', f.key)!, sub: f.kind === 'port' ? 'Ships land here' : 'Landmark', way: false }; }
    return null;
  }
  /** What it says once somewhere has been chosen, with the train to take if there is a good one. */
  private told(name: string, at: V3) {
    const f = this.face(at.x, at.y, at.z), x = g.x, y = g.y, F = this.face(this.q.me.x, this.q.me.y, this.q.me.z), by = f === F ? advice(this.q.nets, f, g.x, g.y, x, y) : '';
    return `${name}, ${fmtDist(far(at, this.q.me))}. ${by ? `${by}, or follow the dots` : 'Follow the dots'}`;
  }
  private point() {
    const { x, y } = this.mouse;
    if (x < 0 || this.drag?.far! > 5) { this.tip.hidden = true; return; }
    const h = this.hit(x, y), p = h?.at ?? this.under(x, y), what = h ?? this.describe(p);
    this.can.classList.toggle('over', !!h);
    this.tip.hidden = !what;
    if (!what) return;
    this.tipB.textContent = what.name;
    this.tipS.textContent = `${what.sub ? `${what.sub}, ` : ''}${fmtDist(far(p, this.q.me))}`;
    const w = this.tip.offsetWidth;
    this.tip.style.transform = `translate(${x + 18 + w > innerWidth ? x - 14 - w : x + 18}px, ${Math.min(innerHeight - 60, y + 14)}px)`;
  }
  private click(x: number, y: number, clear: boolean) {
    const h = this.hit(x, y);
    if (h?.way || clear) { this.on.mark(null, ''); this.foot.textContent = 'Marker cleared'; }
    else {
      const at = h?.at ?? this.under(x, y), what = h ?? this.describe(at);
      if (!what) { this.foot.textContent = 'There is nothing to mark out there. Click inside the city'; return; }
      this.on.mark(at, what.name);
      this.foot.textContent = this.told(what.name, at);
    }
    this.on.blip();
    this.fill();
    this.point();
    this.stale = true;
  }
  /** What is there: a named place, or the nearest street. */
  describe(p: V3): { name: string; sub: string } | null {
    const L = this.q.atlas!.L, f = this.face(p.x, p.y, p.z), x = g.x, y = g.y, b = L.brief(f, Math.floor(x), Math.floor(y)), s = this.streets.snap(f, x, y);
    if (!s || (!b && s.far > 0.3)) return null;
    const own = wardAt(L, f, Math.floor(x), Math.floor(y)), o = L.world || !b ? null : b, name = b && s.far > 0.09 ? placeName(L, b.kind, (f * 8192 + Math.floor(x)) * 8192 + Math.floor(y)) : null;
    return { name: name ?? streetName(L, f, s.axis, s.line, s.at), sub: b ? (own ? WARDS[own].name : isPrime(L) ? districtName(L, f, Math.floor(x), Math.floor(y)) : `${wardName(b.ward)}${o ? '' : `, ${districtName(L, f, Math.floor(x), Math.floor(y))}`}`) : '' };
  }

  // ---- Drawing

  /** Leaves the grid spot in `g`. */
  private face(x: number, y: number, z: number) { return faceOf(this.q.atlas!.L.N, x, y, z, g); }
  private at(face: number, x: number, y: number): V3 { return this.q.atlas!.spot(face, x, y); }
  private world(face: number, x: number, y: number): V3 { const p = this.at(face, x, y), R = Math.hypot(this.q.me.x, this.q.me.y, this.q.me.z); return { x: p.x * R, y: p.y * R, z: p.z * R }; }

  update(dt: number) {
    const K = this.keys, { lens } = this, go = 620 * dt;
    if (K.size) {
      const on = (...c: string[]) => (c.some((q) => K.has(q)) ? 1 : 0), x = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), y = on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp'), z = on('Equal', 'NumpadAdd') - on('Minus', 'NumpadSubtract');
      if (x || y) this.pan(x * go, y * go);
      if (z) this.zoom(Math.exp(z * dt * 2.2));
    }
    if (Math.abs(this.want / lens.s - 1) > 0.002) {
      // Whatever is under the mouse stays under it.
      const { x, y } = this.anchor, a = this.under(x, y);
      lens.s = Math.abs(this.want / lens.s - 1) < 0.01 ? this.want : lens.s * Math.exp(Math.log(this.want / lens.s) * (1 - Math.exp(-dt * 14)));
      const b = this.under(x, y);
      this.move({ x: lens.o.x + a.x - b.x, y: lens.o.y + a.y - b.y, z: lens.o.z + a.z - b.z });
    }
    if (this.q.atlas!.work(7)) this.stale = true;
    if (this.stale) this.draw();
  }

  private draw() {
    this.stale = false;
    const { c, lens, q, k } = this, W = this.can.width, H = this.can.height, A = q.atlas!, L = A.L, s = lens.s;
    lens.s = s * k; lens.x = this.mid * k; lens.y = (H / 2);
    const before = A.fresh;
    A.draw(c, lens, W, H);
    if (A.pending || A.fresh !== before) this.stale = true;
    this.boxes.length = 0;
    const r = Math.hypot(q.me.x, q.me.y, q.me.z); drawLines(c, lens, L, q.nets, r, k, s < 0.2 ? 2.6 : 4, q.time);
    this.letters(L, W, H, k);
    drawRoute(c, lens, q, k * 1.15);
    for (const f of A.fixtures.values()) if (f.kind !== 'quarter') { const p = this.world(f.face, f.x, f.y); lens.to(p.x, p.y, p.z); if (seen(lens, W, H)) stamp(c, f.kind, lens.px, lens.py, k, s < 0.15 ? 0.8 : 1.1); }
    // A stop called after the quarter it is in, or after the other platform across the road, has its name up already.
    const up = new Set(this.places.filter((p) => p.kind === 'enclave').map((p) => p.name));
    drawStops(c, lens, L, q.nets, r, k, s < 0.2 ? 3.2 : 4.6, (t, _n, x, y) => { if (s > 0.36 && !up.has(t.name) && x > 0 && y > 0 && x < W && y < H) up.add(t.name), this.write(t.name, x, y + 15 * k, `600 ${13 * k}px ${FONT}`, '#ffffff', 0, true); });
    // Shops are on top of one another from far off.
    if (s > 0.42) for (const p of this.places) if (p.kind !== 'port' && p.kind !== 'station' && p.kind !== 'landmark' && p.kind !== 'quarter' && p.kind !== 'enclave' && p.kind !== 'civic' && p.kind !== 'evening') { lens.to(p.at.x, p.at.y, p.at.z); if (seen(lens, W, H)) stamp(c, p.kind, lens.px, lens.py, k, s > 0.9 ? 1.2 : 1); }
    for (const p of this.places) if (p.kind === 'quarter' && s <= 0.42) { lens.to(p.at.x, p.at.y, p.at.z); stamp(c, 'quarter', lens.px, lens.py, k); }
    for (const p of this.places) if (p.kind === 'enclave' || p.kind === 'civic' || p.kind === 'evening') { lens.to(p.at.x, p.at.y, p.at.z); if (!seen(lens, W, H)) continue; stamp(c, p.kind, lens.px, lens.py, k, p.kind === 'enclave' ? 1.15 : 0.95); if (p.kind === 'evening' && s > 0.3) this.write(p.name, lens.px, lens.py + 20 * k, `600 ${13 * k}px ${FONT}`, '#ffd6f4'); if (p.kind === 'enclave' && s > 0.2) this.write(p.name, lens.px, lens.py + 21 * k, `600 ${14 * k}px ${FONT}`, '#ffd3dd'); }
    for (let i = 0; i < q.count; i++) { const b = q.blips[i]!; if (b.kind === 'port' || b.kind === 'landmark' || b.kind === 'quarter' || this.places.some((p) => p.kind === b.kind)) continue; lens.to(b.x, b.y, b.z); if (seen(lens, W, H)) stamp(c, b.kind, lens.px, lens.py, k, 1.15); }
    lens.to(q.me.x, q.me.y, q.me.z);
    const f = q.face;
    drawMe(c, lens.px, lens.py, Math.atan2(f.x * lens.r.x + f.y * lens.r.y + f.z * lens.r.z, -(f.x * lens.d.x + f.y * lens.d.y + f.z * lens.d.z)), k * 1.35);
    this.scale(W, H, k, s);
    lens.s = s;
  }
  private boxes: number[] = [];
  private write(t: string, x: number, y: number, font: string, ink: string, turn = 0, shy = false) {
    const c = this.c;
    c.font = font;
    // Names keep clear of one another. Whoever comes first is read.
    const w = c.measureText(t).width / 2 + 5 * this.k, h = 11 * this.k, u = Math.abs(Math.cos(turn)), v = Math.abs(Math.sin(turn)), X = w * u + h * v, Y = w * v + h * u, B = this.boxes;
    if (shy) for (let i = 0; i < B.length; i += 4) if (Math.abs(B[i]! - x) < B[i + 2]! + X && Math.abs(B[i + 1]! - y) < B[i + 3]! + Y) return;
    B.push(x, y, X, Y);
    c.save(); c.translate(x, y); if (turn) c.rotate(turn);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = 3.4 * this.k; c.strokeStyle = 'rgba(14,16,21,0.88)'; c.strokeText(t, 0, 0);
    c.fillStyle = ink; c.fillText(t, 0, 0);
    c.restore();
  }
  /** Names: streets along themselves, neighbourhoods and districts across theirs. */
  private letters(L: CityLayout, W: number, H: number, k: number) {
    const { lens } = this, f = this.face(lens.o.x, lens.o.y, lens.o.z), gx = g.x, gy = g.y, cell = this.q.atlas!.S * lens.s, css = cell / k, rx = Math.ceil((Math.hypot(W, H) / cell) * 0.6), S = this.streets, to = (x: number, y: number) => { const p = this.world(f, x, y); lens.to(p.x, p.y, p.z); };
    to(gx + 1, gy); const ax = lens.px - lens.x, ay = lens.py - lens.y;
    const tilt = (a: number) => { while (a > Math.PI / 2 + 0.01) a -= Math.PI; while (a < -Math.PI / 2 + 0.01) a += Math.PI; return a; }, tx = tilt(Math.atan2(ay, ax));
    to(gx, gy + 1); const ty = tilt(Math.atan2(lens.py - lens.y, lens.px - lens.x));
    const x0 = Math.max(0, Math.floor(gx) - rx), x1 = Math.min(L.N - 1, Math.ceil(gx) + rx), y0 = Math.max(0, Math.floor(gy) - rx), y1 = Math.min(L.N - 1, Math.ceil(gy) + rx);
    // Neighbourhoods first, so that street names lie over them.
    if (L.world) { if (css < 46) for (let i = x0 >> 5; i <= x1 >> 5; i++) for (let j = y0 >> 5; j <= y1 >> 5; j++) { to(i * DISTRICT + 16, j * DISTRICT + 20); if (seen(lens, W, H)) this.write(districtName(L, f, i * DISTRICT, j * DISTRICT), lens.px, lens.py, `600 ${22 * k}px ${FONT}`, 'rgba(255,240,214,0.95)'); } }
    if (css > (L.world ? 18 : 9) && css < 90) {
      const prime = isPrime(L), step = prime || css < 22 ? 8 : 4, said: [number, number][] = [];
      for (let i = x0 - (x0 % step); i <= x1; i += step) for (let j = y0 - (y0 % step); j <= y1; j += step) {
        // The Metropole’s wards have names of their own, and the rest of its planet has districts.
        const own = prime ? wardAt(L, f, i, j) : null; if (prime && !own) continue;
        const n = new Map<string, number>();
        for (const [a, b] of [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8], [0.5, 0.5]] as const) { const q = L.brief(f, i + Math.floor(a * step), j + Math.floor(b * step)); if (q) n.set(q.ward, (n.get(q.ward) ?? 0) + 1); }
        const [w, most] = [...n].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
        if (most < 4 && !own) continue;
        to(i + step / 2, j + step / 2);
        const X = lens.px, Y = lens.py;
        if (!seen(lens, W, H) || said.some(([a, b]) => Math.abs(a - X) < 130 * k && Math.abs(b - Y) < 60 * k)) continue;
        said.push([X, Y]);
        this.write(own ? WARDS[own].name : wardName(w as never), X, Y, `500 ${(css < 22 ? 14 : 16) * k}px ${FONT}`, 'rgba(214,220,232,0.82)');
      }
    }
    const lines = css >= 105 ? 1 : css >= 24 ? AVENUE : css >= 9 ? DISTRICT : 0;
    if (!lines) return;
    // The great streets have first say.
    for (const pass of [DISTRICT, AVENUE, 1]) for (const axis of [0, 1] as const) {
      const a0 = axis ? y0 : x0, a1 = axis ? y1 : x1, b0 = axis ? x0 : y0, b1 = axis ? x1 : y1, turn = axis ? tx : ty;
      for (let line = a0; line <= a1 + 1; line++) {
        if (line % lines || (line % DISTRICT === 0 ? DISTRICT : line % AVENUE === 0 ? AVENUE : 1) !== pass) continue;
        const great = line % DISTRICT === 0, wide = line % AVENUE === 0, size = (great ? 15 : wide ? 14 : 12.5) * k, every = Math.max(wide ? 2 : 1, Math.ceil(((great ? 330 : wide ? 290 : 210) * k) / cell)), font = `${wide ? 600 : 500} ${size}px ${FONT}`;
        for (let at = b0 - (b0 % every) + (line * 3) % every; at <= b1; at += every) {
          if (at < 0 || !S.road(f, axis, line, at)) continue;
          if (axis) to(at + 0.5, line); else to(line, at + 0.5);
          if (seen(lens, W, H)) this.write(streetName(L, f, axis, line, at), lens.px, lens.py, font, great ? '#fff0d2' : wide ? '#f3eee6' : '#cfd3dc', turn, true);
        }
      }
    }
    // Parks, squares and the one great thing, once there is room to write.
    if (css >= 62) for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) {
      const b = L.brief(f, i, j), n = b && placeName(L, b.kind, (f * 8192 + i) * 8192 + j);
      if (!n) continue;
      to(i + 0.5, j + 0.5);
      if (seen(lens, W, H)) this.write(n, lens.px, lens.py + (b.kind === 'landmark' ? 20 * k : 0), `500 ${13.5 * k}px ${FONT}`, b.kind === 'park' ? '#c4e8b8' : '#ffe3b0', 0, true);
    }
  }
  /** How far is far, and which way is north. */
  private scale(W: number, H: number, k: number, s: number) {
    const c = this.c, n = [50, 100, 200, 500, 1000, 2000, 5000].find((m) => m * s > 70) ?? 5000, w = n * s * k, x = W - 26 * k - w, y = H - 26 * k;
    c.strokeStyle = '#f3eee6'; c.lineWidth = 2 * k; c.lineCap = 'butt';
    c.beginPath(); c.moveTo(x, y - 6 * k); c.lineTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y - 6 * k); c.stroke();
    this.write(fmtDist(n), x + w / 2, y - 11 * k, `500 ${14 * k}px ${FONT}`, '#f3eee6');
    const a = Math.atan2(this.lens.r.y, -this.lens.d.y), X = W - 44 * k, Y = H - 82 * k;
    c.save(); c.translate(X, Y); c.rotate(a);
    c.fillStyle = 'rgba(14,13,18,0.8)'; c.beginPath(); c.arc(0, 0, 21 * k, 0, 7); c.fill();
    c.fillStyle = '#ff8a70'; c.beginPath(); c.moveTo(0, -17 * k); c.lineTo(4.5 * k, 0); c.lineTo(-4.5 * k, 0); c.fill();
    c.fillStyle = '#f3eee6'; c.beginPath(); c.moveTo(0, 17 * k); c.lineTo(4.5 * k, 0); c.lineTo(-4.5 * k, 0); c.fill();
    c.restore();
    this.write('N', X + Math.sin(a) * 29 * k, Y - Math.cos(a) * 29 * k, `600 ${13 * k}px ${FONT}`, '#f3eee6');
  }
  /** The map has to be drawn again: something on it has changed. */
  touch() { this.stale = true; }
}
const g = { x: 0, y: 0 };
const far = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const seen = (l: Lens, W: number, H: number) => l.px > -60 && l.py > -20 && l.px < W + 60 && l.py < H + 20;
