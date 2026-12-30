import './minimap.css';
import { glyph, glyphSize, type BlipKind } from './glyphs';
import { el } from './dom';
import { Lens, houses, type Atlas } from './mapink';
import type { House } from '../universe/quarter';
import type { Net } from '../universe/transit';
import { drawLines, drawStops } from './transitmap';

type V3 = { x: number; y: number; z: number };
/** Something on the map. Planet axes. Those with an `edge` wait on the rim when they are out of range. */
export interface Blip { kind: BlipKind; x: number; y: number; z: number; edge: boolean; label: string; sub: string }
/** A settlement without streets: where it stands and what is in it. */
export interface Hamlet { at: V3; x: V3; z: V3; size: number; built: readonly House[]; ready(h: House): boolean; stamp: string }

/** Open country, where there is neither town nor colony: see game/countrymap.ts. */
export interface Land { draw(c: CanvasRenderingContext2D, lens: Lens, W: number, k: number): void }

/** Everything the round map shows, filled in by game/wayfind.ts and read here. Nothing in it is made anew from frame to frame. */
export class Chart {
  atlas: Atlas | null = null;
  hamlet: Hamlet | null = null;
  land: Land | null = null;
  /** Public transport round here, and the time it runs to. */
  nets: readonly Net[] = [];
  time = 0;
  readonly me: V3 = { x: 0, y: 1, z: 0 };
  /** Which way the view and the player look. */
  readonly view: V3 = { x: 1, y: 0, z: 0 };
  readonly face: V3 = { x: 1, y: 0, z: 0 };
  /** Metres from the middle to the rim, and how far below the middle the player sits, as a share of that. */
  span = 130;
  drop = 0;
  /** Whether other things may be said to be above or below. */
  storeys = false;
  blips: Blip[] = [];
  count = 0;
  /** People who are moving about: x, y, z each. */
  readonly mates = new Float64Array(24);
  mateCount = 0;
  /** Corners of the way to go, from the player's end: x, y, z each. */
  route = new Float64Array(0);
  legs = 0;
  /** Where officers are looking for the player: a place and metres round it, or 0. */
  readonly hunt: V3 & { r: number } = { x: 0, y: 0, z: 0, r: 0 };
  /** Officers, their cars and whatever they fly, while they are after the player: the first `n`. */
  readonly police: { list: readonly { x: number; y: number; z: number; fx: number; fy: number; fz: number; kind: string; sees: boolean }[]; n: number } = { list: [], n: 0 };
  /** The way to a place the player picked, or to somewhere the game wants them. */
  own = false;
  /** Offsets of things on the move, as CityTraffic.dots gives them. */
  readonly dots = new Float32Array(4 * 420);
  dotCount = 0;

  put(kind: BlipKind, at: V3, edge: boolean, label = '', sub = '') {
    const b = this.blips[this.count] ??= { kind, x: 0, y: 0, z: 0, edge, label, sub };
    b.kind = kind; b.x = at.x; b.y = at.y; b.z = at.z; b.edge = edge; b.label = label; b.sub = sub;
    this.count++;
  }
}

/** Strokes the way to go in dots. Drawn from the far end, so that the dots stay where they are as the player eats them up. */
export function drawRoute(c: CanvasRenderingContext2D, lens: Lens, q: Chart, k: number) {
  if (q.legs < 2) return;
  c.beginPath();
  for (let i = q.legs - 1; i >= 0; i--) { lens.to(q.route[i * 3]!, q.route[i * 3 + 1]!, q.route[i * 3 + 2]!); if (i === q.legs - 1) c.moveTo(lens.px, lens.py); else c.lineTo(lens.px, lens.py); }
  c.lineCap = c.lineJoin = 'round';
  DASH[1] = 7.5 * k;
  c.setLineDash(DASH);
  c.lineWidth = 6.6 * k; c.strokeStyle = 'rgba(10,9,12,0.8)'; c.stroke();
  c.lineWidth = 4.4 * k; c.strokeStyle = q.own ? '#ff7fae' : '#ffd07a'; c.stroke();
  c.setLineDash(NONE);
}
const DASH = [0.01, 7], NONE: number[] = [];
/** The player: an arrowhead. */
export function drawMe(c: CanvasRenderingContext2D, x: number, y: number, turn: number, k: number) {
  c.save();
  c.translate(x, y); c.rotate(turn); c.scale(k, k);
  c.beginPath(); c.moveTo(0, -9.5); c.lineTo(7, 7.5); c.lineTo(0, 4); c.lineTo(-7, 7.5); c.closePath();
  c.lineJoin = 'round'; c.lineWidth = 3.4; c.strokeStyle = 'rgba(10,9,12,0.9)'; c.stroke();
  c.fillStyle = '#ffffff'; c.fill();
  c.restore();
}
export const stamp = (c: CanvasRenderingContext2D, kind: BlipKind, x: number, y: number, k: number, size = 1) => { const g = glyph(kind, k), w = g.width * size; c.drawImage(g, x - w / 2, y - w / 2, w, w); };

const across = () => Math.round(Math.min(212, Math.max(150, innerHeight * 0.272)));
const BOX = { r: 0, t: 0, b: 0 };
/** The corner of the window that the map takes up, with room for the words of a marker. */
export const mapBox = () => { BOX.r = 36 + across() + 66; BOX.b = innerHeight - (innerWidth > 1000 ? 112 : 212); BOX.t = BOX.b - across() - 118 - (document.querySelector('.wanted:not([hidden])') ? 62 : 0); return BOX; };

/** Spare canvas round the disc, for things that sit on its rim. */
const ROOM = 16;

/** The round map in the corner. */
export class MiniMap {
  readonly root = el('div', 'mini');
  private can = el('canvas');
  private c = this.can.getContext('2d')!;
  private street = el('b');
  private ward = el('span');
  private lens = new Lens();
  private rim: HTMLCanvasElement | null = null;
  private town: { can: HTMLCanvasElement; stamp: string } | null = null;
  /** Radius in canvas pixels, and pixels to a CSS pixel. */
  private R = 98;
  private k = 1;
  on = false;

  constructor(parent: HTMLElement) {
    this.root.append(this.can, el('div', 'mini-say', this.street, this.ward));
    this.root.setAttribute('aria-hidden', 'true');
    parent.append(this.root);
    this.fit();
    addEventListener('resize', () => this.fit());
  }
  private fit() {
    const d = across();
    this.k = Math.min(3, Math.max(1, devicePixelRatio || 1));
    this.root.style.setProperty('--d', `${d}px`);
    this.R = (d / 2) * this.k;
    this.can.width = this.can.height = Math.round((d + ROOM * 2) * this.k);
    this.rim = null;
  }
  show(on: boolean) {
    if (on === this.on) return;
    this.on = on;
    this.root.classList.toggle('on', on);
  }
  say(street: string, ward: string) {
    if (this.street.textContent !== street) this.street.textContent = street;
    if (this.ward.textContent !== ward) this.ward.textContent = ward;
  }

  draw(q: Chart) {
    const { c, R, k, lens } = this, W = this.can.width, m = W / 2, s = R / q.span;
    lens.aim(q.me, q.view.x, q.view.y, q.view.z);
    lens.s = s; lens.x = m; lens.y = m + R * q.drop;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, W, W);
    c.save();
    c.beginPath(); c.arc(m, m, R, 0, 6.2832); c.clip();
    if (q.atlas) q.atlas.draw(c, lens, W, W);
    else if (q.land) q.land.draw(c, lens, W, k);
    else { c.fillStyle = '#262c2a'; c.fillRect(0, 0, W, W); }
    if (q.hamlet) this.village(q.hamlet);
    if (q.atlas) { const r = Math.hypot(q.me.x, q.me.y, q.me.z); drawLines(c, lens, q.atlas.L, q.nets, r, k, 2.4, q.time); drawStops(c, lens, q.atlas.L, q.nets, r, k, q.span > 500 ? 2.6 : 3.6); }
    // Whatever is on the move, faintly.
    const r2 = R * R;
    for (let i = 0; i < q.dotCount; i++) {
      const train = q.dots[i * 4 + 3]! > 0.5, w = (train ? 1.9 : 1.15) * k;
      lens.by(q.dots[i * 4]!, q.dots[i * 4 + 1]!, q.dots[i * 4 + 2]!);
      c.fillStyle = train ? '#8fe0d0' : 'rgba(255,246,226,0.72)';
      c.fillRect(lens.px - w, lens.py - w, w * 2, w * 2);
    }
    if (q.hunt.r > 0) {
      lens.to(q.hunt.x, q.hunt.y, q.hunt.z);
      c.beginPath(); c.arc(lens.px, lens.py, q.hunt.r * s, 0, 6.2832); c.fillStyle = 'rgba(95,151,255,0.2)'; c.fill(); c.lineWidth = 2.2 * k; c.strokeStyle = 'rgba(150,190,255,0.9)'; c.stroke();
    }
    drawRoute(c, lens, q, k);
    this.police(q, s);
    c.restore();
    c.drawImage(this.rim ??= this.frame(), 0, 0);
    // The planet's north, on the rim.
    let x = lens.r.y, y = lens.d.y;
    const n = Math.hypot(x, y);
    if (n > 1e-4) {
      x = m + (x / n) * R; y = m + (y / n) * R;
      c.beginPath(); c.arc(x, y, 7.6 * k, 0, 7); c.fillStyle = '#14161b'; c.fill();
      c.fillStyle = '#f3eee6'; c.font = `600 ${11.5 * k}px "Barlow Semi Condensed", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('N', x, y + 0.6 * k);
    }
    // The least important first, so that the rest lie on top.
    const high = Math.hypot(q.me.x, q.me.y, q.me.z), in2 = (R - 5 * k) ** 2;
    for (let i = 0; i < q.count; i++) {
      const b = q.blips[i]!;
      lens.to(b.x, b.y, b.z);
      let px = lens.px, py = lens.py, dx = px - m, dy = py - m;
      const d2 = dx * dx + dy * dy;
      if (d2 > in2) {
        if (!b.edge) continue;
        const d = Math.sqrt(d2);
        dx /= d; dy /= d; px = m + dx * (R - 1 * k); py = m + dy * (R - 1 * k);
        // A tooth on the outside says that there is more to go.
        const a = R + 13 * k, e = R + 7.5 * k;
        c.beginPath(); c.moveTo(m + dx * a, m + dy * a); c.lineTo(m + dx * e - dy * 5 * k, m + dy * e + dx * 5 * k); c.lineTo(m + dx * e + dy * 5 * k, m + dy * e - dx * 5 * k); c.closePath();
        c.fillStyle = '#f3eee6'; c.fill();
        stamp(c, b.kind, px, b.kind === 'way' ? py + 6 * k : py, k, 0.92);
        continue;
      }
      stamp(c, b.kind, px, py, k);
      const rise = q.storeys ? Math.hypot(b.x, b.y, b.z) - high : 0;
      if (Math.abs(rise) > 9) {
        const u = rise > 0 ? -1 : 1, X = px + (glyphSize(b.kind) / 2 + 4) * k, w = 3.2 * k;
        c.beginPath(); c.moveTo(X - w, py - u * w * 0.55); c.lineTo(X, py + u * w * 0.55); c.lineTo(X + w, py - u * w * 0.55);
        c.lineCap = c.lineJoin = 'round'; c.lineWidth = 4.2 * k; c.strokeStyle = 'rgba(10,9,12,0.85)'; c.stroke(); c.lineWidth = 2 * k; c.strokeStyle = '#ffffff'; c.stroke();
      }
    }
    for (let i = 0; i < q.mateCount; i++) {
      lens.to(q.mates[i * 3]!, q.mates[i * 3 + 1]!, q.mates[i * 3 + 2]!);
      if ((lens.px - m) ** 2 + (lens.py - m) ** 2 < r2) stamp(c, 'mate', lens.px, lens.py, k);
    }
    const f = q.face, L = lens;
    drawMe(c, L.x, L.y, Math.atan2(f.x * L.r.x + f.y * L.r.y + f.z * L.r.z, -(f.x * L.d.x + f.y * L.d.y + f.z * L.d.z)), k);
  }

  /** Where each of them is, and how far in front of them they would see somebody. */
  private police(q: Chart, s: number) {
    const { c, k, lens } = this, blink = q.time % 0.7 < 0.35;
    for (let i = 0; i < q.police.n; i++) {
      const u = q.police.list[i]!, foot = u.kind === 'foot', w = (foot ? 3.6 : u.kind === 'car' ? 5 : 4.4) * k;
      lens.to(u.x, u.y, u.z); const x = lens.px, y = lens.py, a = Math.atan2(u.fx * lens.d.x + u.fy * lens.d.y + u.fz * lens.d.z, u.fx * lens.r.x + u.fy * lens.r.y + u.fz * lens.r.z), red = u.sees ? '255,106,78' : '110,168,255';
      if (u.kind !== 'air') { const far = (foot ? 42 : 70) * s, wide = foot ? 0.95 : 0.6; c.beginPath(); c.moveTo(x, y); c.arc(x, y, far, a - wide, a + wide); c.closePath(); c.fillStyle = `rgba(${red},0.16)`; c.fill(); }
      c.beginPath(); if (foot) c.arc(x, y, w, 0, 6.2832); else if (u.kind === 'car') c.roundRect(x - w, y - w, w * 2, w * 2, 2 * k); else { c.moveTo(x, y - w * 1.2); c.lineTo(x + w * 1.1, y + w * 0.8); c.lineTo(x - w * 1.1, y + w * 0.8); c.closePath(); }
      c.fillStyle = foot || blink ? `rgb(${red})` : '#f3eee6'; c.fill(); c.lineWidth = 1.6 * k; c.strokeStyle = 'rgba(10,9,12,0.9)'; c.stroke();
    }
  }
  /** A place with buildings and no streets. */
  private village(h: Hamlet) {
    const px = 640, t = this.town ??= { can: document.createElement('canvas'), stamp: '' }, { c, lens } = this, e = px / (h.size * 2);
    if (t.stamp !== h.stamp) {
      t.stamp = h.stamp;
      t.can.width = t.can.height = px;
      const g = t.can.getContext('2d')!;
      g.translate(px / 2, px / 2); g.scale(e, e);
      g.fillStyle = '#2f3833'; g.beginPath(); g.arc(0, 0, h.size, 0, 7); g.fill();
      // Paths worn between the doors and the middle.
      g.strokeStyle = '#4d4a40'; g.lineWidth = 2.4; g.lineCap = 'round';
      for (const b of h.built) if (b.k !== 'lamp' && b.k !== 'tree' && b.k !== 'turret') { g.beginPath(); g.moveTo(b.x, b.z); g.lineTo(0, 0); g.stroke(); }
      houses(g, h.built, h.ready);
    }
    const { r, d, s } = lens, on = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
    lens.to(h.at.x, h.at.y, h.at.z);
    c.setTransform((on(h.x, r) * s) / e, (on(h.x, d) * s) / e, (on(h.z, r) * s) / e, (on(h.z, d) * s) / e, lens.px, lens.py);
    c.drawImage(t.can, -px / 2, -px / 2);
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
  /** Darker toward the edge, and a ring round it. */
  private frame() {
    const can = document.createElement('canvas'), W = (can.width = can.height = this.can.width), m = W / 2, { R, k } = this, c = can.getContext('2d')!, g = c.createRadialGradient(m, m, R * 0.72, m, m, R);
    g.addColorStop(0, 'rgba(12,13,17,0)'); g.addColorStop(1, 'rgba(12,13,17,0.5)');
    c.beginPath(); c.arc(m, m, R, 0, 7); c.fillStyle = g; c.fill();
    c.lineWidth = 4.5 * k; c.strokeStyle = 'rgba(16,17,22,0.95)'; c.stroke();
    c.lineWidth = 1.4 * k; c.strokeStyle = 'rgba(243,238,230,0.55)'; c.stroke();
    return can;
  }
}
