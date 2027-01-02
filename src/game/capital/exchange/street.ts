import * as THREE from 'three';
import { hash32 } from '../../../core/rng';
import { clamp } from '../../../core/math';
import { Bands, Tape, corners, type Word } from '../../../render/capital/exchange-tape';
import { Papers, Suits, type Lane } from '../../../render/capital/exchange-suits';
import { Seat } from '../../../render/seat';
import type { PlanetBody } from '../../../render/planet';
import { FIRMS } from '../../../universe/capital/exchange/firms';
import { stories, headline } from '../../../universe/capital/exchange/market';
import type { Vec3 } from '../../../core/math';
import type { Ctx, Layer } from '../../field';
import { hourAt } from '../../steads/kit';
import { onReign } from '../reign';
import { accountOf } from './account';
import { LEDGER } from './words';

/** How many of everybody who works here are out on the pavement at an hour. */
export function bustle(h: number): number { const peak = (at: number, w: number) => Math.exp(-(((h - at) / w) ** 2)); return clamp(0.025 + peak(8.7, 1.1) + 0.45 * peak(12.6, 1.3) + 0.85 * peak(17.4, 1.2) + (h > 9 && h < 18 ? 0.16 : 0), 0, 1); }
/** What runs round the buildings: prices, or, once it is out, what the settlers cost. */
export function tapeWords(c: Ctx): Word[] { const A = accountOf(c); if (A.s.led === 2 && Math.floor(A.now / 60) % 2 === 0) return LEDGER.tape.map((text) => ({ text, css: '#ffd9a0' })); return FIRMS.map((F, f) => { const at = A.price(f), ch = A.change(f); return { text: `${F.tick} ${at >= 100 ? at.toFixed(0) : at.toFixed(at < 10 ? 2 : 1)} ${ch >= 0 ? '▲' : '▼'}${Math.abs(ch * 100).toFixed(1)}`, css: ch > 0.0005 ? '#7dffa0' : ch < -0.0005 ? '#ff6a50' : '#ffc870' }; }); }
let shared: Tape | null = null, users = 0;
/** The one tape, for the streets and for the plots. */
export const takeTape = () => { users++; return (shared ??= new Tape()); }; export const leaveTape = () => { if (--users <= 0) { shared?.dispose(); shared = null; users = 0; } };

const a = new THREE.Vector3();
/** The streets of the Exchange: the crowd of nine o'clock and the papers of midnight, and prices round every other tower. Asleep unless the player is near. */
export class Street implements Layer {
  private seat: Seat | null = null; private key = ''; private root = new THREE.Group(); private suits: Suits | null = null; private papers: Papers | null = null; private bands: THREE.Mesh | null = null; private tape: Tape; private off: () => void; private wait = 0; private word = 0; private t = 0; private last = -1; readonly total: number;
  constructor(private body: PlanetBody, private c: Ctx) { this.tape = takeTape(); this.total = c.world.thrifty ? 700 : 1250; this.off = onReign(() => { this.word = 0; accountOf(this.c).settle(); }); }
  private here(c: Ctx): string | null { const L = c.city?.layout; if (!L || c.city!.body !== this.body) return null; a.copy(c.near).normalize(); const q = L.toCell(a.x, a.y, a.z), o = L.fetch(q.face, q.cx, q.cy); return o && near(L, q.face, q.cx, q.cy) ? `${q.cx},${q.cy}` : null; }
  update(dt: number, c: Ctx) {
    this.c = c; this.t += dt; if (c.room) { this.root.visible = false; if ((this.word -= dt) < 0) { this.word = 3; accountOf(c).settle(); } return; } this.root.visible = !!this.seat;
    if ((this.wait -= dt) < 0) { this.wait = 0.6; const k = this.here(c); if (k !== this.key) { this.key = k ?? ''; this.clear(); if (k) this.lay(c); } }
    if (!this.seat) return; const A = accountOf(c); if ((this.word -= dt) < 0) { this.word = 3; A.settle(); this.tape.show(tapeWords(c)); const s = stories(A.now, 1)[0]; if (s && s.k !== this.last) { if (this.last >= 0) { this.tape.u.uRush.value = 1; const h = headline(s, A.now, A.R.his); if (c.feet && hash32(s.k, 3) % 3 === 0) c.say('News on the tape', h.by ? `${h.by}: ${h.text}` : h.text); } this.last = s.k; } }
    const ex = c.world.pipe.exposure, dim = clamp(1.5 * (0.6 / ex) ** 1.45, 0.16, 1.6), h = hourAt(this.body, a.copy(c.near).normalize()); this.tape.tick(dt, dim); const me = this.seat.local(c.near, a);
    if (this.suits) { const u = this.suits.u, want = bustle(h); u.uTime.value = this.t; u.uOut.value += (want - u.uOut.value) * Math.min(1, dt * 0.5); u.uMe.value.copy(me); this.suits.mesh.visible = me.y < 220; }
    if (this.papers) { const u = this.papers.u; u.uTime.value = this.t; u.uMe.value.copy(me); u.uK.value = h < 5 || h > 20.5 ? 1 : 0.06; u.uDim.value = 0.5 * clamp(0.35 / ex, 0.05, 1.4); this.papers.mesh.visible = me.y < 40 && !!c.feet; }
  }
  private lay(c: Ctx) {
    const L = c.city!.layout, B = this.body, d = a.copy(c.near).normalize().clone(), q = L.toCell(d.x, d.y, d.z), o = L.fetch(q.face, q.cx, q.cy); if (!o) return; const seat = (this.seat = new Seat(B, d, o.ground)); this.root.position.copy(seat.origin); this.root.quaternion.copy(seat.quat); B.group.add(this.root); this.root.visible = true;
    const v = new THREE.Vector3(), w = new THREE.Vector3(), lanes: Lane[] = [], reach = c.world.thrifty ? 150 : 200; for (const q of L.walks(d.x, d.y, d.z, reach, 60)) { const cell = L.toCell(...q.dir), b = L.fetch(cell.face, cell.cx, cell.cy); if (!b || !near(L, cell.face, cell.cx, cell.cy)) continue; seat.local(v.fromArray(q.dir).multiplyScalar(L.R + b.ground + 0.02), v); seat.dirLocal(w.fromArray(q.along), w); lanes.push({ at: [v.x, v.y, v.z], along: [w.x, w.y, w.z], length: q.length, seed: hash32(b.key, Math.round(q.along[0] * 9 + q.along[1] * 99 + q.along[2] * 999)) }); }
    // And over the forecourts of the places themselves, from the pavement to the steps.
    for (const k of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const b = L.fetch(q.face, q.cx + k[0], q.cy + k[1]); if (!b?.plot || !near(L, q.face, q.cx + k[0], q.cy + k[1])) continue; const p = (x: number, z: number, o: THREE.Vector3) => { const e: Vec3 = [0, 0, 0]; L.at(b, x, -z, e); return seat.local(o.fromArray(e).multiplyScalar(L.R + b.ground + 0.02), o); }; for (let i = 0; i < 9; i++) { p((i - 4) * 15, 86, v); p((i - 4) * 2.4, 57, w); const len = w.sub(v).length(); w.divideScalar(len); for (const s of [0, 1]) lanes.push({ at: [v.x, v.y, v.z], along: [w.x, w.y, w.z], length: len, seed: hash32(b.key, 900 + i * 2 + s) }); } }
    this.suits ??= new Suits(B.lit, this.total, 0x5417); this.suits.walk(lanes, c.world.thrifty ? 0.24 : 0.36); this.suits.u.uOut.value = bustle(hourAt(B, d)); this.root.add(this.suits.mesh); this.papers ??= new Papers(); this.root.add(this.papers.mesh);
    // Round the ordinary towers, the tallest of a block, every other block.
    const G = new Bands(), P = (b: typeof o, x: number, y: number, z: number): [number, number, number] => { const e: Vec3 = [0, 0, 0]; L.at(b, x, z, e); seat.local(v.fromArray(e).multiplyScalar(L.R + b.ground + y), v); return [v.x, v.y, v.z]; };
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const b = L.fetch(q.face, q.cx + i, q.cy + j); if (!b || b.plot || !near(L, q.face, q.cx + i, q.cy + j)) continue; const k = hash32(b.key, 0x7a); if (k % 5 > 2) continue; const t = b.vols.filter((n) => (n.n === 4 || n.n === 6 || n.n === 8) && n.t - n.b > 70 && n.b < 25 && n.hx > 6 && n.hz > 6).sort((x, y) => y.t - x.t)[0]; if (!t) continue; const h = 4 + (k % 3), y = Math.min(t.t - 20, 30 + (k >> 4) % 46), at = (y: number) => 1 + (t.taper - 1) * ((y - t.b) / (t.t - t.b)), ring = (y: number) => corners(t.n, t.hx * at(y) + 0.7, t.hz * at(y) + 0.7).map(([x, z]) => P(b, t.x + x, y, t.z + z)); G.ring(ring(y), ring(y + h)); if (k % 2) { const y2 = y + 62; if (y2 + h < t.t - 8) G.ring(ring(y2), ring(y2 + h)); } }
    if (!G.empty) { this.bands = new THREE.Mesh(G.build(), this.tape.mat); this.root.add(this.bands); }
  }
  private clear() { this.bands?.geometry.dispose(); this.bands?.removeFromParent(); this.bands = null; this.root.removeFromParent(); this.seat = null; }
  dispose() { this.off(); this.clear(); this.suits?.dispose(); this.papers?.dispose(); leaveTape(); }
}
import { wardAt } from '../../../universe/capital';
const near = (L: Parameters<typeof wardAt>[0], face: number, cx: number, cy: number) => wardAt(L, face, cx, cy) === 'exchange';
