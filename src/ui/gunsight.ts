import * as THREE from 'three';
import { TAU, clamp } from '../core/math';
import type { Note } from '../game/combat';
import type { LockState } from '../game/locking';
import type { Inbound } from '../render/ordnance';
import { fmtDist } from './dom';

/** Everything the sights need to know for one frame. Positions are system space. */
export interface SightView {
  cam: THREE.PerspectiveCamera; eye: THREE.Vector3;
  /** A point the guns are looking at, or null for a ship without a nose to point: then it all hangs on the middle of the screen. */
  nose: THREE.Vector3 | null;
  foe: { pos: THREE.Vector3; radius: number; hostile: boolean; css?: string } | null;
  lock: { k: number; state: LockState } | null;
  lead: THREE.Vector3 | null; onIt: boolean; inReach: boolean;
  hit: { k: number; shield: boolean; last: boolean };
  note: Note | null;
  painted: readonly { pos: THREE.Vector3; radius: number }[];
  inbound: readonly Inbound[];
  blows: readonly { dir: THREE.Vector3; t: number; shield: boolean }[];
  /** Round the reticle: what the guns and the rack have left. Null for none. */
  arms: { energy: number; missiles: number; most: number; print: number; ready: boolean; flares: number; flareMost: number } | null;
  time: number;
}
const INK = 'rgb(243 238 230 / 0.92)', DIM = 'rgb(243 238 230 / 0.3)', RED = '#ff6a4d', GOLD = '#f2c485', BLUE = '#8fd4ff', UNDER = 'rgb(0 0 0 / 0.55)';
const WHY: Partial<Record<LockState, string>> = { far: 'Too far to lock', aside: 'Bring them to the middle', hidden: 'Hidden', locking: 'Locking' };
const v = new THREE.Vector3(), q = new THREE.Quaternion();

/** The part of the display that is about shooting: reticle, lock, lead, hits, and whatever is on its way here. One canvas, drawn only when there is something to say. */
export class Gunsight {
  readonly root = document.createElement('canvas');
  private c = this.root.getContext('2d')!;
  private blank = true;
  private px = 0; private W = 0; private H = 0;
  private u = 1;
  /** Eased, so that things settle rather than jump. */
  private tight = 0; private up = 0; private snap = 0; private full = false;
  constructor() { this.root.className = 'hud-sight'; }

  /** Where something is on the screen, and the way to turn if it is not on it. */
  private at(p: THREE.Vector3, s: SightView) {
    v.copy(p).sub(s.eye).applyQuaternion(q);
    const ty = Math.tan((s.cam.fov * Math.PI) / 360), tx = ty * s.cam.aspect, z = Math.max(-v.z, 0.01), x = v.x / (z * tx), y = v.y / (z * ty);
    return { x: (x * 0.5 + 0.5) * this.W, y: (0.5 - y * 0.5) * this.H, seen: v.z < 0 && Math.abs(x) < 0.97 && Math.abs(y) < 0.94, turn: Math.atan2(-v.y, v.x), per: (this.H * 0.5) / (z * ty) };
  }
  private line(css: string, w: number, draw: () => void) {
    const c = this.c;
    c.beginPath(); draw();
    c.strokeStyle = UNDER; c.lineWidth = (w + 2.4) * this.u; c.stroke();
    c.strokeStyle = css; c.lineWidth = w * this.u; c.stroke();
  }
  private solid(css: string, draw: () => void) {
    const c = this.c;
    c.beginPath(); draw(); c.closePath();
    c.strokeStyle = UNDER; c.lineWidth = 2.4 * this.u; c.stroke(); c.fillStyle = css; c.fill();
  }
  private text(t: string, x: number, y: number, css: string, size: number, weight = 600) {
    const c = this.c;
    c.font = `${weight} ${(size * this.u).toFixed(1)}px 'Barlow Semi Condensed', 'Arial Narrow', sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 3.2 * this.u; c.lineJoin = 'round'; c.strokeStyle = 'rgb(0 0 0 / 0.6)'; c.strokeText(t, x, y);
    c.fillStyle = css; c.fillText(t, x, y);
  }

  draw(s: SightView | null, dt: number) {
    const c = this.c;
    if (!s) { if (!this.blank) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.root.width, this.root.height); this.blank = true; } this.up = 0; return; }
    const px = Math.min(devicePixelRatio || 1, 2);
    if (this.W !== innerWidth || this.H !== innerHeight || this.px !== px) { this.W = innerWidth; this.H = innerHeight; this.px = px; this.root.width = Math.round(this.W * px); this.root.height = Math.round(this.H * px); }
    c.setTransform(px, 0, 0, px, 0, 0); c.clearRect(0, 0, this.W, this.H); this.blank = false;
    c.lineCap = 'butt';
    const u = (this.u = clamp(this.H / 860, 0.78, 1.5)), ease = (k: number) => 1 - Math.exp(-dt * k);
    q.copy(s.cam.quaternion).invert();
    const n = s.nose ? this.at(s.nose, s) : null, X = n?.seen ? n.x : this.W / 2, Y = n?.seen ? n.y : this.H / 2;
    this.up += ((s.arms ? 1 : 0) - this.up) * ease(9);
    this.tight += ((s.onIt ? 1 : 0) - this.tight) * ease(22);
    this.snap = Math.max(0, this.snap - dt * 3.2);

    this.blows(s, X, Y);
    if (s.foe) this.target(s, X, Y);
    this.marks(s);
    this.reticle(s, X, Y);
    if (s.arms) this.arms(s.arms, X, Y);
    this.incoming(s, X, Y);
    if (s.note) {
      const N = s.note, a = Math.min(1, (N.stay - N.t) * 4, 0.3 + N.t * 9), y = Y + (s.arms ? 78 : 58) * u;
      c.globalAlpha = Math.max(0, a);
      this.text(N.text, X, y, N.tone === 'good' ? GOLD : N.tone === 'bad' ? '#ffb39f' : INK, 19);
      if (N.sub) this.text(N.sub, X, y + 19 * u, INK, 15, 400);
      c.globalAlpha = 1;
    }
  }

  private reticle(s: SightView, X: number, Y: number) {
    const c = this.c, u = this.u, k = this.tight, hot = s.onIt, css = hot ? RED : INK, r = (15 - 5 * k) * u, l = (7 + 2 * k) * u;
    c.globalAlpha = s.foe && !s.inReach ? 0.5 : 1;
    this.line(css, 1.7 + 0.5 * k, () => { for (let i = 0; i < 4; i++) { const x = Math.cos((i / 4) * TAU), y = Math.sin((i / 4) * TAU); c.moveTo(X + x * r, Y + y * r); c.lineTo(X + x * (r + l), Y + y * (r + l)); } });
    // The dot steps aside once it is on them: by then it is only in front of the thing being looked at.
    c.globalAlpha *= 1 - k; if (k < 0.95) this.solid(css, () => c.arc(X, Y, 1.7 * u, 0, TAU));
    c.globalAlpha = 1;
    const h = s.hit;
    if (h.k > 0.04) {
      const a = (h.last ? 13 : 7) * u + (h.last ? (1 - h.k) * 16 : (1 - h.k) * 5) * u, b = a + (h.last ? 15 : 8.5) * u;
      c.globalAlpha = Math.min(1, h.k * 1.5);
      // A shield gives a broken circle, hull a cross, and the last of it a big cross with a ring going out.
      if (h.last) this.line(GOLD, 0.6 + 2.6 * h.k, () => c.arc(X, Y, (24 + (1 - h.k) * 70) * u, 0, TAU));
      if (h.shield && !h.last) this.line(BLUE, 2.6, () => { for (let i = 0; i < 4; i++) { const w = ((i + 0.5) / 4) * TAU, r = b + 2 * u; c.moveTo(X + Math.cos(w - 0.36) * r, Y + Math.sin(w - 0.36) * r); c.arc(X, Y, r, w - 0.36, w + 0.36); } });
      else this.line(h.last ? RED : '#fff', h.last ? 3.4 : 2.6, () => { for (let i = 0; i < 4; i++) { const w = ((i + 0.5) / 4) * TAU, x = Math.cos(w), y = Math.sin(w); c.moveTo(X + x * a, Y + y * a); c.lineTo(X + x * b, Y + y * b); } });
      c.globalAlpha = 1;
    }
  }

  /** The brackets that close, the ring that fills, and where to point the guns. */
  private target(s: SightView, X: number, Y: number) {
    const c = this.c, u = this.u, f = s.foe!, p = this.at(f.pos, s), L = s.lock, k = L?.k ?? 0, css = f.hostile ? RED : f.css ?? INK;
    if (k >= 1 && !this.full) this.snap = 1;
    this.full = k >= 1;
    if (!p.seen) {
      // Which way to turn, going round the reticle.
      const w = p.turn, r = 62 * u, x = X + Math.cos(w) * r, y = Y + Math.sin(w) * r, n = 11 * u;
      this.solid(css, () => { c.moveTo(x + Math.cos(w) * n, y + Math.sin(w) * n); c.lineTo(x + Math.cos(w + 2.35) * n * 0.9, y + Math.sin(w + 2.35) * n * 0.9); c.lineTo(x + Math.cos(w) * n * 0.05, y + Math.sin(w) * n * 0.05); c.lineTo(x + Math.cos(w - 2.35) * n * 0.9, y + Math.sin(w - 2.35) * n * 0.9); });
      return;
    }
    const R = clamp(f.radius * 1.15 * p.per, 21 * u, this.H * 0.34) + 9 * u;
    if (L && (k > 0 || L.state === 'locking')) {
      const open = 1 - k, r = R * (1 + 1.25 * open * open) + 18 * open * u + 7 * this.snap * u, tilt = Math.PI / 4 + open * 1.5, col = this.full ? RED : k > 0.6 ? GOLD : INK, n = (this.full ? 11 : 9) * u;
      c.globalAlpha = 0.45 + 0.55 * k;
      for (let i = 0; i < 4; i++) {
        const w = tilt + (i / 4) * TAU, x = p.x + Math.cos(w) * r * 1.16, y = p.y + Math.sin(w) * r * 1.16, dx = Math.cos(w), dy = Math.sin(w);
        this.solid(col, () => { c.moveTo(x - dx * n, y - dy * n); c.lineTo(x + dx * n * 0.35 - dy * n * 0.75, y + dy * n * 0.35 + dx * n * 0.75); c.lineTo(x + dx * n * 0.35 + dy * n * 0.75, y + dy * n * 0.35 - dx * n * 0.75); });
      }
      if (!this.full) this.line(col, 2, () => c.arc(p.x, p.y, R, -Math.PI / 2, -Math.PI / 2 + TAU * k));
      else {
        this.line(RED, 1.4 + 2.8 * this.snap, () => c.arc(p.x, p.y, R, 0, TAU));
        if (this.snap > 0) { c.globalAlpha = this.snap; this.line('#fff', 1.4, () => c.arc(p.x, p.y, R + (1 - this.snap) * 34 * u, 0, TAU)); }
      }
      c.globalAlpha = 1;
    }
    if (L && L.state !== 'none') {
      const word = this.full ? 'LOCKED' : WHY[L.state];
      if (word) { c.globalAlpha = this.full ? (0.82 + 0.18 * Math.sin(s.time * 9)) : L.state === 'locking' ? 1 : 0.6; this.text(word, p.x, p.y + R + 16 * u, this.full ? RED : L.state === 'locking' ? GOLD : INK, this.full ? 18 : 14, this.full ? 600 : 500); c.globalAlpha = 1; }
    }
    if (s.lead) {
      const q0 = this.at(s.lead, s);
      if (!q0.seen) return;
      const r = 8.5 * u, d = Math.hypot(q0.x - p.x, q0.y - p.y), on = this.tight;
      c.globalAlpha = s.inReach ? 1 : 0.4;
      if (d > R + r) { c.setLineDash([3 * u, 5 * u]); this.line(css, 1, () => { c.moveTo(p.x + ((q0.x - p.x) / d) * R, p.y + ((q0.y - p.y) / d) * R); c.lineTo(q0.x - ((q0.x - p.x) / d) * r, q0.y - ((q0.y - p.y) / d) * r); }); c.setLineDash([]); }
      this.line(css, 1.7 + 1.5 * on, () => c.arc(q0.x, q0.y, r + 2 * on * u, 0, TAU));
      if (on < 0.95) { c.globalAlpha *= 1 - on; this.solid(css, () => c.arc(q0.x, q0.y, 1.8 * u, 0, TAU)); }
      c.globalAlpha = 1;
    }
  }

  /** Numbers on everybody the salvo is for. */
  private marks(s: SightView) {
    const seen = new Map<string, number[]>(), u = this.u;
    s.painted.forEach((o, i) => { const p = this.at(o.pos, s); if (!p.seen) return; const k = `${p.x.toFixed(0)},${p.y.toFixed(0)}`, l = seen.get(k); if (l) l.push(i + 1); else seen.set(k, [i + 1]); });
    for (const [k, l] of seen) { const [x, y] = k.split(',').map(Number) as [number, number], r = 17 * u, c = this.c; this.line(RED, 2, () => { c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); }); this.text(l.join(' '), x, y - r - 12 * u, RED, 17); }
  }

  /** Power on the left of the reticle, missiles on the right, flares underneath them. */
  private arms(a: NonNullable<SightView['arms']>, X: number, Y: number) {
    const c = this.c, u = this.u, r = (42 + (1 - this.up) * 8) * u, span = 0.95;
    c.globalAlpha = this.up * 0.95;
    this.line(DIM, 3, () => c.arc(X, Y, r, Math.PI - span / 2, Math.PI + span / 2));
    if (a.energy > 0.01) { c.beginPath(); c.arc(X, Y, r, Math.PI + span / 2 - span * clamp(a.energy, 0, 1), Math.PI + span / 2); c.strokeStyle = a.energy < 0.2 ? RED : GOLD; c.lineWidth = 3 * u; c.stroke(); }
    const n = Math.min(a.most, 24), wide = Math.min(span * 1.15, n * 0.15), step = wide / n, gap = Math.min(0.035, step * 0.3);
    for (let i = 0; i < n; i++) {
      // Filled from the bottom, so that the ones used up are at the top.
      const w1 = wide / 2 - i * step, w0 = w1 - step + gap, have = i < a.missiles, part = i === a.missiles ? a.print : 0;
      this.line(have ? (a.ready ? '#ffb27a' : 'rgb(255 178 122 / 0.55)') : DIM, have ? 5 : 3, () => c.arc(X, Y, r, w0, w1));
      if (part > 0) { c.beginPath(); c.arc(X, Y, r, w1 - (w1 - w0) * part, w1); c.strokeStyle = 'rgb(255 178 122 / 0.8)'; c.lineWidth = 3 * u; c.stroke(); }
    }
    for (let i = 0; i < a.flareMost; i++) { const w = wide / 2 - i * 0.12; c.beginPath(); c.arc(X + Math.cos(w) * (r + 9 * u), Y + Math.sin(w) * (r + 9 * u), 1.9 * u, 0, TAU); c.fillStyle = i < a.flares ? '#fff3cf' : DIM; c.fill(); }
    c.globalAlpha = 1;
  }

  private incoming(s: SightView, X: number, Y: number) {
    const c = this.c, u = this.u, all = s.inbound;
    if (!all.length) return;
    all.slice(0, 5).forEach((m, i) => {
      const p = this.at(m.pos, s), near = clamp(1 - m.eta / 6, 0, 1), beat = 0.55 + 0.45 * Math.sin(s.time * (9 + 26 * near)), w = p.turn, r = 96 * u, wide = 0.12 + 0.2 * near;
      c.globalAlpha = i ? 0.6 : 0.65 + 0.35 * beat;
      if (p.seen) { const d = 9 * u; this.line(RED, 2, () => { c.moveTo(p.x, p.y - d); c.lineTo(p.x + d, p.y); c.lineTo(p.x, p.y + d); c.lineTo(p.x - d, p.y); c.closePath(); }); if (!i) this.text(fmtDist(m.far), p.x, p.y + d + 11 * u, RED, 14); }
      // From behind it is still somewhere round the ring.
      this.solid(RED, () => { c.arc(X, Y, r + 9 * u, w - wide, w + wide); c.lineTo(X + Math.cos(w) * (r - 4 * u), Y + Math.sin(w) * (r - 4 * u)); });
    });
    const m = all[0]!, k = clamp(1 - m.eta / 6, 0, 1);
    c.globalAlpha = 0.75 + 0.25 * Math.sin(s.time * (9 + 26 * k));
    this.text(all.length > 1 ? `${all.length} MISSILES` : 'MISSILE', X, Y - 136 * u, RED, 24);
    c.globalAlpha = 1;
    this.text(`${fmtDist(m.far)}${!s.arms ? '' : s.arms.flares > 0 ? '. Y throws flares' : '. Turn hard, or shoot it'}`, X, Y - 114 * u, INK, 16, 500);
  }

  /** Which way the last few blows came from. */
  private blows(s: SightView, X: number, Y: number) {
    const c = this.c, u = this.u;
    for (const b of s.blows) {
      v.copy(b.dir).applyQuaternion(q);
      const w = Math.atan2(-v.y, v.x), k = Math.max(0, 1 - b.t / 1.3);
      c.globalAlpha = k * 0.85; c.beginPath(); c.arc(X, Y, 124 * u, w - 0.24, w + 0.24); c.strokeStyle = b.shield ? BLUE : RED; c.lineWidth = (3 + 5 * k) * u; c.stroke();
    }
    c.globalAlpha = 1;
  }
}
