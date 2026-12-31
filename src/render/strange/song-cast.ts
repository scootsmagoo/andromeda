import * as THREE from 'three';
import { TAU, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { DIRS, ISLE, LEDGE, LIFT, LOFT, LOW, PIPES, SINGERS, fromLow, ray } from '../../game/strange/song/plan';
import { Clay, MADE as M, TINT } from './song-look';

/** What the place is made of: broken pieces of instruments, a great deal too big. And who lives there, who are instruments, about the right size. */
const BRASS: Rgb = [0.66, 0.42, 0.15], COPPER: Rgb = [0.62, 0.24, 0.1], LACQ: Rgb = [0.022, 0.018, 0.026], WOOD: Rgb = [0.3, 0.12, 0.045], PALE: Rgb = [0.55, 0.36, 0.17], EBONY: Rgb = [0.025, 0.02, 0.018], TIN: Rgb = [0.42, 0.44, 0.48], HIDE: Rgb = [0.62, 0.5, 0.36], PAPER: Rgb = [0.78, 0.7, 0.56];
const lit = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
/** The outline of a fiddle, one unit from chin to neck, or near enough. */
function fiddle(k = 1): THREE.Shape {
  const s = new THREE.Shape(), q = (x: number, y: number) => [x * k, y * k] as const, R: [number, number, number, number, number, number][] = [[0.13, 0, 0.27, 0.03, 0.29, 0.17], [0.3, 0.27, 0.22, 0.3, 0.17, 0.37], [0.13, 0.43, 0.13, 0.52, 0.19, 0.59], [0.26, 0.62, 0.25, 0.72, 0.2, 0.83], [0.15, 0.92, 0.06, 0.96, 0, 0.96]];
  s.moveTo(...q(0, 0)); for (const [a, b, c, d, e, f] of R) s.bezierCurveTo(...q(a, b), ...q(c, d), ...q(e, f));
  for (let i = R.length - 1; i >= 0; i--) { const [a, b, c, d] = R[i]!, to = i ? R[i - 1]! : ([0, 0, 0, 0, 0, 0] as const); s.bezierCurveTo(...q(-c, d), ...q(-a, b), ...q(-to[4], to[5])); } return s;
}
const slab = (s: THREE.Shape, deep: number, bevel: number) => new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, -deep / 2);
/** A scroll, rolled up in the plane of x and y, going away from the origin along +y. */
function scroll(k: Clay, R: number, thick: number) { const pts: [number, number, number][] = []; for (let i = 0; i <= 34; i++) { const t = i / 34, a = -Math.PI * 0.5 + t * TAU * 1.9, r = R * (1 - t) ** 0.75 + 0.02 * R; pts.push([Math.cos(a) * r, R + Math.sin(a) * r, 0]); } k.tube(pts, (t) => thick * (1 - 0.72 * t), 110, 12); k.at(0, R, 0, () => k.ball(thick * 0.62, 14, 10)); }
/** A bowl made of strips, like the back of a lute. */
function bowl(k: Clay, r: number, deep: number, ribs: number, a: Rgb, b: Rgb, kind: number = M.wood) {
  const prof = Array.from({ length: 13 }, (_, i) => { const t = i / 12, w = Math.sin(t * Math.PI * 0.5); return [Math.max(0.01, r * w ** 0.8), -deep * (1 - t) ** 1.25 - 0.55] as const; });
  for (let i = 0; i < ribs; i++) k.of({ col: i % 2 ? a : b, kind }).turn(prof, 4, (i / ribs) * TAU, TAU / ribs);
  k.of({ col: BRASS, kind: M.brass }).at(0, -deep - 0.5, 0, () => k.turn([[0, -deep * 0.16], [r * 0.02, -deep * 0.12], [r * 0.05, -deep * 0.04], [r * 0.03, 0], [r * 0.09, deep * 0.05]], 16));
}
/** The lip round the top of an isle. */
function lip(k: Clay, r: number, c: Rgb = LACQ) { k.of({ col: c, kind: M.wood }).turn([[r * 0.93, -0.75], [r * 1.0, -0.62], [r + 0.16, -0.36], [r + 0.16, -0.14], [r, 0.0]], 72); k.of({ col: BRASS, kind: M.brass }).at(0, -0.02, 0, () => k.hoop(r - 0.02, 0.055, 90, 6), 0, Math.PI / 2); }
function ringTop(k: Clay, r0: number, r1: number, o: Parameters<Clay['of']>[0]) { k.of({ ...o, uv: (x, _y, z) => [x / r1, z / r1] }).add(new THREE.RingGeometry(r0, r1, 72, 8).rotateX(-Math.PI / 2)); }
/** An organ pipe, on its foot, with its mouth to +z. */
function pipe(k: Clay, r: number, h: number, c: Rgb, mouth: Rgb, part = 2, seg = 22) {
  k.of({ col: c, kind: M.brass }).turn([[r * 0.25, 0], [r * 0.3, 0.02 * h], [r * 0.96, h * 0.16], [r, h * 0.17]], seg).turn([[r, h * 0.17], [r, h * 0.98], [r * 1.06, h * 0.985], [r * 1.06, h], [r * 0.9, h], [r * 0.88, h * 0.9]], seg);
  const y = h * 0.185, w = r * 1.05; k.of({ col: [0.01, 0.01, 0.01], glow: mouth, part }).at(0, y + r * 0.42, r * 0.74, () => k.box(w, r * 0.52, r * 0.62)); k.of({ col: c, kind: M.brass }).at(0, y + r * 1.25, r * 0.86, () => k.box(w * 1.16, r * 1.15, r * 0.42), 0, -0.16).at(0, y - r * 0.16, r * 0.84, () => k.box(w * 1.16, r * 0.6, r * 0.5), 0, 0.2);
}
function chair(k: Clay, col: Rgb = EBONY) { k.of({ col, kind: M.wood }).at(0, 0.45, 0, () => k.box(0.46, 0.05, 0.44)); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) k.at(x * 0.2, 0, z * 0.19, () => k.rod(0.018, 0.022, z > 0 ? 0.45 : 0.98, 6)); for (const y of [0.68, 0.82, 0.95]) k.at(0, y, -0.19, () => k.box(0.42, 0.06, 0.025)); }
function stand(k: Clay, paper = true) { k.of({ col: EBONY, kind: M.brass }).rod(0.016, 0.014, 1.12, 8); for (let i = 0; i < 3; i++) k.at(0, 0.16, 0, () => k.tube([[0, 0, 0], [0.12, 0.02, 0], [0.32, -0.16, 0]], 0.012, 8, 6), (i / 3) * TAU); k.at(0, 1.2, 0, () => { k.box(0.6, 0.4, 0.015); if (paper) k.of({ col: PAPER, kind: M.paper, uv: (x, y) => [x + 0.5, y + 0.5], seed: 1 }).at(0, 0, 0.014, () => k.box(0.5, 0.36, 0.008)); }, 0, -0.5); }

/** All that never moves. */
export function scenery(): THREE.BufferGeometry {
  const k = new Clay(), r = new Rng(0x1d); const W = TINT[0]!;
  // The pier: the end of a music box, with its comb.
  { const q = ISLE.pier; k.at(q.x, q.y, q.z, () => { ringTop(k, 0.01, q.r, { col: LACQ, kind: M.lacquer, seed: 0.2, glow: lit(W, 0.9), part: 0 }); lip(k, q.r); bowl(k, q.r * 0.95, 6, 18, [0.5, 0.31, 0.11], [0.32, 0.18, 0.06], M.brass);
    for (let i = 0; i < 15; i++) { const a = Math.PI * 0.62 + (i / 14) * Math.PI * 0.76 - Math.PI * 0.5; k.of({ col: TIN, kind: M.brass }).at(-Math.sin(a - Math.PI / 2) * (q.r - 0.5), 0, Math.cos(a - Math.PI / 2) * (q.r - 0.5), () => k.rod(0.09, 0.07, 1.1 + 0.16 * i, 8)); } }); }
  // The podium: a lute on its back.
  { const q = ISLE.podium, R = q.r; ringTop(k, LIFT, R, { col: [0.05, 0.026, 0.018], kind: M.lacquer, seed: 0.62, glow: lit(W, 0.8), part: 0 }); lip(k, R, [0.12, 0.045, 0.02]); bowl(k, R * 0.95, 15, 26, [0.34, 0.13, 0.045], [0.52, 0.27, 0.1]); k.of({ col: BRASS, kind: M.brass }).at(0, -0.01, 0, () => k.hoop(LIFT + 0.05, 0.07, 72, 8), 0, Math.PI / 2);
    // Down which the silence goes.
    k.of({ col: [0.03, 0.03, 0.04], kind: M.plain }).turn([[LIFT, 0], [LIFT, -5]], 40);
    // A rail to lean on, open to the front where the roads go and to the back where people come in.
    for (const [a0, a1] of [[1.95, 2.8], [3.5, 4.35]] as const) { const pt = (a: number, y: number, rr = R - 0.6): [number, number, number] => [Math.sin(a) * rr, y, -Math.cos(a) * rr], L = Array.from({ length: 9 }, (_, i) => pt(a0 + ((a1 - a0) * i) / 8, 1.05)); k.of({ col: BRASS, kind: M.brass }).tube(L, 0.045, 40, 8); for (let i = 0; i < 9; i++) { const p = pt(a0 + ((a1 - a0) * i) / 8, 0); k.at(p[0], 0, p[2], () => k.turn([[0.09, 0], [0.05, 0.08], [0.03, 0.4], [0.055, 0.55], [0.03, 0.7], [0.03, 1.05]], 8)); } }
    // The conductor's desk, much written on.
    k.at(0, 0, -9.4, () => { k.of({ col: [0.16, 0.06, 0.025], kind: M.wood }).at(0, 0.14, 0, () => k.box(3.4, 0.28, 2.2)).at(0, 0.95, -0.55, () => k.box(1.5, 0.07, 0.8), 0, 0.42); k.of({ col: BRASS, kind: M.brass }).at(0, 0.28, -0.55, () => k.turn([[0.3, 0], [0.12, 0.06], [0.05, 0.14], [0.05, 0.6]], 12)); k.of({ col: PAPER, kind: M.paper, seed: 2, uv: (x, _y, z) => [x + 0.5, z * 1.3 + 0.5] }).at(-0.36, 1.0, -0.53, () => k.box(0.68, 0.03, 0.7), 0, 0.42).at(0.36, 1.0, -0.53, () => k.box(0.68, 0.03, 0.7), 0, 0.42); });
    // Five music stands for five lots of people, pointing at where they went.
    for (const [a, y] of [[DIRS.stones, 0], [DIRS.long, 0], [DIRS.choir, 0], [DIRS.low, 0]] as const) { const p = ray(a + 9, 11.4); k.at(p.x, y, p.z, () => stand(k), (-a * Math.PI) / 180 + Math.PI); }
  }
  // A kettledrum.
  { const q = ISLE.skin, R = q.r; k.at(q.x, q.y, q.z, () => { ringTop(k, 0.01, R, { col: HIDE, kind: M.hide, seed: 0.37, glow: [1.5, 0.45, 0.11], part: 1 }); k.of({ col: BRASS, kind: M.brass }).at(0, 0.02, 0, () => k.hoop(R, 0.3, 90, 10), 0, Math.PI / 2); k.of({ col: COPPER, kind: M.brass }).turn([[0.3, -13], [4, -12.4], [9, -9.6], [13, -5], [R - 0.5, -1], [R - 0.3, -0.2]], 64); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; k.of({ col: BRASS, kind: M.brass }).at(Math.cos(a) * (R + 0.15), -2.6, Math.sin(a) * (R + 0.15), () => { k.rod(0.09, 0.09, 2.7, 8).at(0, 2.75, 0, () => k.box(0.5, 0.16, 0.16), -a).at(0, -0.3, 0, () => k.ball(0.26, 10, 8)); }); } for (let i = 0; i < 3; i++) k.of({ col: EBONY, kind: M.brass }).at(0, -6, 0, () => k.tube([[11.5, 0, 0], [13, -4, 0], [9, -12, 0], [11, -17, 0]], (t) => 0.34 - 0.2 * t, 24, 8), (i / 3) * TAU); }); }
  // Where the gongs hang.
  for (const id of ['perch0', 'perch1', 'perch2'] as const) { const q = ISLE[id], a = facing(id); k.at(q.x, q.y, q.z, () => { ringTop(k, 0.01, q.r, { col: LACQ, kind: M.lacquer, seed: 0.1 + q.y * 0.03, glow: [1.4, 0.5, 0.16], part: 1 }); lip(k, q.r, [0.16, 0.03, 0.015]); bowl(k, q.r * 0.94, 4, 14, [0.24, 0.04, 0.02], [0.4, 0.09, 0.03]); gongFrame(k); }, a); }
  // The low country stands in the mouth of something that must have been a very serious horn.
  k.at(LOW.x, LOW.y, LOW.z, () => { k.of({ col: [0.16, 0.2, 0.19], kind: M.brass }).turn([[3, -74], [3.4, -60], [5, -44], [9, -30], [18, -17], [33, -7], [46, -2.4], [LOW.r + 1.4, -0.5], [LOW.r + 1.8, 0.05], [LOW.r + 1.2, 0.4], [LOW.r - 0.2, 0.02]], 110); for (const [rr, y] of [[9.4, -30], [18.5, -17], [33.5, -7]] as const) k.of({ col: BRASS, kind: M.brass }).at(0, y, 0, () => k.hoop(rr, 0.42, 90, 8), 0, Math.PI / 2); });
  { const q = ISLE.shore; k.at(q.x, q.y, q.z, () => { ringTop(k, 0.01, q.r, { col: LACQ, kind: M.lacquer, seed: 0.81, glow: [0.1, 1, 0.8], part: 2 }); lip(k, q.r); bowl(k, q.r * 0.94, 5, 14, [0.05, 0.1, 0.1], [0.09, 0.17, 0.16]); }); }
  // The three great pipes, each on its plinth, and a wood of small ones round the edge.
  const la = (DIRS.low * Math.PI) / 180;
  PIPES.forEach((p, i) => { const c = fromLow(p.x, p.z); k.at(c.x, LOW.y, c.z, () => { k.of({ col: [0.05, 0.08, 0.085], kind: M.wood }).turn([[LEDGE + 0.5, -2], [LEDGE + 0.25, 0.4], [LEDGE - 0.12, 0.8], [LEDGE - 0.12, p.y - 0.5], [LEDGE, p.y - 0.35], [LEDGE, p.y - 0.06]], 40); ringTop2(k, p.y, LEDGE); k.of({ col: BRASS, kind: M.brass }).at(0, p.y - 0.04, 0, () => k.hoop(LEDGE, 0.07, 48, 6), 0, Math.PI / 2); for (let j = 0; j < 12; j++) k.of({ col: [0.03, 0.05, 0.055], kind: M.wood }).at(Math.cos((j / 12) * TAU) * LEDGE * 0.97, 0.7, Math.sin((j / 12) * TAU) * LEDGE * 0.97, () => k.rod(0.16, 0.16, Math.max(0.3, p.y - 1.1), 6)); k.at(0, p.y, 0, () => pipe(k, 0.86, 13 + 4 * i, [0.34, 0.46, 0.46], [0.25, 2.6, 1.9])); }, -la + Math.atan2(p.hx - p.x, p.hz - p.z)); });
  for (let i = 0; i < 150; i++) { const a = r.range(-2.5, 2.5) + Math.PI, rr = r.range(43, 49), c = fromLow(Math.sin(a) * rr, Math.cos(a) * rr), h = r.range(2, 6) * (1 + 1.2 * Math.max(0, -Math.cos(a - 0) * -1) * (rr - 42) / 7); k.at(c.x, LOW.y - 0.3, c.z, () => pipe(k, 0.13 + h * 0.022, h, r.chance(0.3) ? [0.5, 0.36, 0.16] : [0.26, 0.36, 0.38], [0.1, 1.5, 1.1], 2, 9), r.range(0, TAU), r.range(-0.05, 0.05)); }
  // The long strings go from a scroll to a bridge.
  const lo = -(DIRS.long * Math.PI) / 180;
  { const q = ISLE.scroll; k.at(q.x, q.y, q.z, () => { ringTop(k, 0.01, q.r, { col: [0.14, 0.05, 0.018], kind: M.lacquer, seed: 0.44, glow: [1.5, 0.95, 0.25], part: 3 }); lip(k, q.r, WOOD); bowl(k, q.r * 0.95, 9, 20, [0.4, 0.15, 0.05], [0.55, 0.29, 0.1]); k.of({ col: WOOD, kind: M.wood }); for (const s of [-1, 1]) k.at(s * 8.4, 0, 2.5, () => { k.tube([[0, -3, 0], [0, 2, 0.6], [0, 7, 0]], (t) => 0.95 - 0.25 * t, 20, 12).at(0, 6.6, 0, () => scroll(k, 2.6, 0.72), Math.PI / 2); for (let i = 0; i < 2; i++) k.of({ col: EBONY, kind: M.wood }).at(0, 2.6 + i * 1.9, 0.3, () => k.turn([[0, -1.9], [0.12, -1.9], [0.14, 1.1], [0.42, 1.5], [0.5, 2], [0, 2.5]], 14), 0, 0, -s * Math.PI / 2).of({ col: WOOD, kind: M.wood }); }); }, lo); }
  { const q = ISLE.bridge; k.at(q.x, q.y, q.z, () => { ringTop(k, 0.01, q.r, { col: [0.2, 0.08, 0.025], kind: M.lacquer, seed: 0.71, glow: [1.5, 0.95, 0.25], part: 3 }); lip(k, q.r, WOOD); bowl(k, q.r * 0.95, 11, 22, [0.42, 0.16, 0.05], [0.6, 0.33, 0.12]);
    // The bridge itself, with its heart cut out of it.
    const s = new THREE.Shape(); s.moveTo(-10, 0); s.lineTo(-7.2, 0); s.bezierCurveTo(-6.4, 3.4, -3.4, 3.8, 0, 3.8); s.bezierCurveTo(3.4, 3.8, 6.4, 3.4, 7.2, 0); s.lineTo(10, 0); s.bezierCurveTo(9.4, 2, 8.2, 2.6, 8.6, 5); s.bezierCurveTo(9, 6.6, 9.6, 7.4, 8.8, 9.4); s.bezierCurveTo(4, 12.2, -4, 12.2, -8.8, 9.4); s.bezierCurveTo(-9.6, 7.4, -9, 6.6, -8.6, 5); s.bezierCurveTo(-8.2, 2.6, -9.4, 2, -10, 0);
    const h = new THREE.Path(); h.moveTo(0, 5.4); h.bezierCurveTo(1.6, 6.6, 1.9, 8.6, 0.7, 8.6); h.bezierCurveTo(0.2, 8.6, 0, 8.2, 0, 8); h.bezierCurveTo(0, 8.2, -0.2, 8.6, -0.7, 8.6); h.bezierCurveTo(-1.9, 8.6, -1.6, 6.6, 0, 5.4); s.holes.push(h); for (const e of [-1, 1]) { const o = new THREE.Path(); o.absellipse(e * 5.2, 6.8, 1.25, 1.6, 0, TAU, false, 0); s.holes.push(o); }
    k.of({ col: PALE, kind: M.wood }).at(0, 0, 4.5, () => k.add(slab(s, 0.7, 0.16)));
  }, lo); }
  { const q = ISLE.half; k.at(q.x, q.y, q.z, () => { ringTop(k, 0.01, q.r, { col: LACQ, kind: M.lacquer, seed: 0.55, glow: [1.4, 0.8, 0.5], part: 3 }); lip(k, q.r); bowl(k, q.r * 0.94, 7, 16, [0.5, 0.3, 0.1], [0.3, 0.14, 0.05]); }); }
  // The loft: the front of an organ that went on being built.
  const ch = -(DIRS.choir * Math.PI) / 180;
  k.at(LOFT.x, LOFT.y, LOFT.z, () => {
    ringTop(k, 0.01, LOFT.r, { col: [0.035, 0.02, 0.045], kind: M.lacquer, seed: 0.93, glow: [1.3, 0.4, 1.1], part: 4 }); lip(k, LOFT.r, [0.1, 0.04, 0.08]); bowl(k, LOFT.r * 0.96, 24, 34, [0.14, 0.05, 0.1], [0.24, 0.1, 0.16]);
    for (let i = 0; i < 58; i++) { const t = i / 57, a = (t - 0.5) * Math.PI * 1.22, tower = Math.abs(((t * 5) % 1) - 0.5) * 2, h = 20 + 30 * Math.cos(a * 0.8) ** 2 - 9 * tower, q = 34.2 - 0.5 * (1 - tower); k.at(Math.sin(a) * q, -0.5, -Math.cos(a) * q, () => pipe(k, 0.56 + h * 0.011, h, i % 2 ? [0.6, 0.5, 0.5] : [0.5, 0.34, 0.2], [2.2, 0.7, 1.7], 4, 14), -a); }
    for (let i = 0; i < 6; i++) { const a = ((i / 5 - 0.5) * Math.PI) * 1.22; k.of({ col: [0.16, 0.06, 0.1], kind: M.wood }).at(Math.sin(a) * 32.9, 0, -Math.cos(a) * 32.9, () => { k.turn([[1.2, 0], [0.8, 0.6], [0.5, 1.2], [0.42, 20], [0.7, 21], [0.95, 22], [0.3, 23], [0, 26]], 16); }); }
  }, ch);
  SINGERS.forEach((p, i) => k.at(p.x, p.y, p.z, () => singer(k, i), ch + Math.PI * 0 + (i === 1 ? -0.4 : i === 0 ? 0.5 : 0)));
  // And under it all, the floor of the silence, laid for an orchestra.
  { const q = ISLE.floor; k.at(q.x, q.y, q.z, () => { ringTop(k, 0.01, q.r, { col: [0.2, 0.21, 0.23], kind: M.lacquer, seed: 0.31 }); k.of({ col: [0.16, 0.165, 0.18], kind: M.plain }).turn([[q.r * 0.4, -14], [q.r * 0.8, -6], [q.r, -1], [q.r, 0]], 90);
    for (let row = 0; row < 4; row++) { const R = 17 + row * 5.4, n = 9 + row * 4; for (let i = 0; i < n; i++) { const a = (i / (n - 1) - 0.5) * Math.PI * 1.05; if (row === 1 && i === 6) continue; k.at(Math.sin(a) * R, 0, -Math.cos(a) * R, () => { chair(k, [0.12, 0.115, 0.12]); if ((i + row) % 2 === 0) k.at(0.3, 0, 0.75, () => stand(k, r.chance(0.5)), Math.PI); }, -a + r.range(-0.14, 0.14)); } } }); }
  return k.build();
}
function ringTop2(k: Clay, y: number, r: number) { k.at(0, y, 0, () => ringTop(k, 0.01, r, { col: LACQ, kind: M.lacquer, seed: 0.27, glow: [0.1, 1, 0.8], part: 2 })); }
/** Which way a gong looks: at the drum. */
export const facing = (id: 'perch0' | 'perch1' | 'perch2') => { const q = ISLE[id], s = ISLE.skin; return Math.atan2(s.x - q.x, s.z - q.z); };
/** Where the chair is that nobody sits in, in the floor's own axes and the realm's. */
export const SEAT = (() => { const R = 17 + 5.4, a = (6 / 12 - 0.5) * Math.PI * 1.05; return { x: Math.sin(a) * R, y: ISLE.floor.y, z: -Math.cos(a) * R }; })();
function gongFrame(k: Clay) { k.of({ col: [0.2, 0.035, 0.018], kind: M.wood }); for (const s of [-1, 1]) k.at(s * 2.7, 0, -1.7, () => k.turn([[0.42, 0], [0.3, 0.3], [0.2, 0.5], [0.17, 5.3], [0.26, 5.5], [0.2, 5.8]], 14)); k.tube([[-3.6, 5.5, -1.7], [-2.7, 5.2, -1.7], [0, 5.35, -1.7], [2.7, 5.2, -1.7], [3.6, 5.5, -1.7]], (t) => 0.2 + 0.06 * Math.abs(t - 0.5), 30, 10); }
/** The gong, hanging from the origin. */
export function gong(): THREE.BufferGeometry { const k = new Clay(); k.of({ col: [0.72, 0.42, 0.14], kind: M.brass, glow: [0.7, 0.24, 0.06], part: 1 }).at(0, -2.55, 0, () => k.turn([[0, 0.34], [0.42, 0.3], [0.55, 0.16], [0.9, 0.1], [1.75, 0.02], [1.98, -0.06], [2.06, -0.36], [1.98, -0.36], [1.9, -0.12], [0.9, 0.0], [0, 0.02]], 56), 0, Math.PI / 2); k.of({ col: HIDE }).at(-0.7, -0.75, 0, () => k.rod(0.025, 0.025, 0.85, 6)).at(0.7, -0.75, 0, () => k.rod(0.025, 0.025, 0.85, 6)); return k.build(); }
/** The first bell, hanging from the origin; and the crook it hangs on. */
export function bell(): THREE.BufferGeometry { const k = new Clay(); k.of({ col: [0.7, 0.62, 0.42], kind: M.brass, glow: [0.05, 0.07, 0.1], part: 0 }).turn([[0.72, -1.45], [0.62, -1.3], [0.47, -0.95], [0.4, -0.5], [0.3, -0.25], [0.1, -0.14], [0.06, 0]], 36); k.of({ col: EBONY, kind: M.brass }).at(0, -1.52, 0, () => k.ball(0.12, 12, 8)).at(0, -1.5, 0, () => k.rod(0.02, 0.02, 1, 6)); return k.build(); }
export function crook(): THREE.BufferGeometry { const k = new Clay(); k.of({ col: EBONY, kind: M.brass }).tube([[0, 0, 0], [0, 1.6, 0], [0.1, 2.7, 0], [0.55, 3.25, 0], [1.1, 3.1, 0], [1.2, 2.75, 0]], (t) => 0.1 - 0.05 * t, 40, 10).turn([[0.4, 0], [0.34, 0.08], [0.14, 0.2], [0.1, 0.3]], 16); return k.build(); }
/** The middle of the podium, which goes down when there is nothing to hold it up. */
export function lift(): THREE.BufferGeometry { const k = new Clay(); ringTop(k, 0.01, LIFT - 0.06, { col: [0.03, 0.03, 0.04], kind: M.lacquer, seed: 0.1, glow: [0.4, 0.46, 0.6], part: 6 }); k.of({ col: BRASS, kind: M.brass }).turn([[0, -1.4], [1.2, -1.1], [LIFT - 0.4, -0.45], [LIFT - 0.06, -0.3], [LIFT - 0.06, 0]], 48); return k.build(); }

// ---- Who is there

const eyes = (k: Clay, x: number, y: number, z: number, r: number, c: Rgb = [2.2, 2.0, 1.5]) => { k.of({ col: [0.02, 0.02, 0.02], glow: c, part: 5 }); for (const s of [-1, 1]) k.at(s * x, y, z, () => k.ball(r, 12, 9), 0, 0, 0, [1, 1.35, 0.6]); };
const pleats = (n: number, k: number) => (g: THREE.BufferGeometry) => { const P = g.attributes.position!; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), y = P.getY(i), a = Math.atan2(z, x), f = 1 + k * Math.cos(a * n + y * 0.4) * Math.max(0, 1 - y * 0.42); P.setX(i, x * f); P.setZ(i, z * f); } g.computeVertexNormals(); return g; };
const lathe = (p: readonly (readonly [number, number])[], seg: number) => new THREE.LatheGeometry(p.map(([r, h]) => new THREE.Vector2(r, h)), seg);
/** Somebody eleven metres tall with their mouth open. */
function singer(k: Clay, i: number) {
  const h = [8.4, 9.6, 11.5][i]!, s = h / 3; k.of({ col: [0.06, 0.03, 0.07], kind: M.wood }).turn([[2.1, 0], [2, 0.3], [1.7, 0.42], [1.65, 0.9], [1.9, 1.0], [1.9, 1.12], [0, 1.13]], 36);
  k.at(0, 1.1, 0, () => { k.of({ col: [0.34, 0.2, 0.34], kind: M.plain, glow: [0.05, 0.014, 0.04], part: 4 }).add(pleats(13, 0.13)(lathe([[0.62, 0], [0.55, 0.3], [0.4, 1.1], [0.3, 1.7], [0.34, 2.05], [0.31, 2.22], [0.13, 2.34], [0.1, 2.44]], 92)));
    k.of({ col: [0.5, 0.38, 0.4], kind: M.plain }).at(0, 2.68, 0.04, () => k.ball(0.25, 26, 20), 0, -0.24, 0, [0.86, 1.16, 0.95]); k.of({ col: [0.02, 0.01, 0.02], glow: [5, 1.9, 3.2], part: 4 }).at(0, 2.6, 0.27, () => k.ball(0.075, 14, 10), 0, -0.24, 0, [0.8, 1.35, 0.4]); k.of({ col: [0.03, 0.02, 0.03] }); for (const e of [-1, 1]) k.at(e * 0.085, 2.77, 0.245, () => k.box(0.075, 0.012, 0.02), 0, -0.24, e * 0.12);
    // Hair, or a hood: they have never said.
    k.of({ col: [0.2, 0.1, 0.22], kind: M.plain }).at(0, 2.7, -0.03, () => k.add(new THREE.SphereGeometry(0.3, 28, 18, 0, TAU, 0, Math.PI * 0.62).rotateX(-0.75)), 0, 0, 0, [0.96, 1.16, 1]);
    for (const e of [-1, 1]) k.of({ col: [0.3, 0.17, 0.3], kind: M.plain }).tube([[e * 0.3, 2.12, 0], [e * 0.4, 1.7, 0.12], [e * 0.2, 1.52, 0.36], [e * 0.03, 1.56, 0.42]], (t) => 0.115 - 0.05 * t, 18, 10); k.of({ col: PAPER, kind: M.paper, uv: (x, y) => [x + 0.5, y + 0.5], seed: 3 }).at(0, 1.62, 0.47, () => k.box(0.42, 0.3, 0.02), 0, -0.7);
  }, 0, 0, 0, s);
}
/** The one who left it unfinished, in a coat made of the drafts. */
export function maestro(): THREE.BufferGeometry {
  const k = new Clay(); k.of({ col: PAPER, kind: M.paper, seed: 4, uv: (x, y, z) => [Math.atan2(z, x) * 0.5 + 2, y * 0.55] }).add(pleats(11, 0.12)(lathe([[0.44, 0.06], [0.4, 0.3], [0.29, 0.85], [0.2, 1.25], [0.23, 1.5], [0.24, 1.62], [0.12, 1.74], [0.09, 1.8]], 88)));
  k.of({ col: EBONY, kind: M.plain }).turn([[0.36, 0.0], [0.38, 0.08], [0.2, 0.2]], 24); k.of({ col: [0.1, 0.09, 0.1], kind: M.plain }).turn([[0.075, 1.72], [0.07, 1.9]], 14).at(0, 2.02, 0.01, () => k.ball(0.15, 26, 20), 0, 0, 0, [0.84, 1.16, 0.95]); eyes(k, 0.052, 2.04, 0.135, 0.017); k.of({ col: [0.16, 0.14, 0.15], kind: M.plain }).at(0, 1.985, 0.15, () => k.turn([[0.022, -0.03], [0.016, 0.0], [0.006, 0.045]], 8), 0, -0.3);
  // Hair like a page somebody has scribbled out.
  const r = new Rng(9); for (let i = 0; i < 34; i++) { const a = r.range(0, TAU), up = r.range(0.2, 1), x = Math.cos(a) * 0.12, z = Math.sin(a) * 0.12 - 0.02; k.of({ col: i % 4 ? [0.52, 0.5, 0.5] : [0.75, 0.72, 0.7], kind: M.plain }).tube([[x, 2.08 + up * 0.08, Math.min(z, 0.07)], [x * 2.0, 2.18 + up * 0.13, Math.min(z * 1.9, 0.1) - 0.03], [x * 2.5 + r.range(-0.05, 0.05), 2.14 + up * 0.26, z * 2.1 - 0.1]], (t) => 0.022 * (1 - t * 0.85), 8, 5); }
  const arm = (e: number, pts: [number, number, number][]) => { k.of({ col: PAPER, kind: M.paper, seed: 6, uv: (x, y) => [x, y] }).tube(pts, (t) => 0.075 - 0.025 * t, 18, 10); const q = pts.at(-1)!; k.of({ col: [0.1, 0.09, 0.1] }).at(q[0], q[1], q[2], () => k.ball(0.045, 10, 8)); void e; };
  arm(-1, [[-0.2, 1.58, 0], [-0.36, 1.3, 0.06], [-0.3, 1.08, 0.24]]); arm(1, [[0.2, 1.58, 0], [0.42, 1.42, 0.1], [0.46, 1.62, 0.34]]); k.of({ col: [0.9, 0.86, 0.75], glow: [0.35, 0.33, 0.25], part: 5 }).at(0.46, 1.62, 0.34, () => k.rod(0.009, 0.004, 0.42, 6), 0.4, 0.5, 0.2);
  // One long scarf, of the only part that is any good.
  k.of({ col: [0.3, 0.02, 0.035], kind: M.plain }).tube([[0.02, 1.72, 0.13], [0.16, 1.73, 0.02], [0, 1.74, -0.14], [-0.16, 1.72, 0.02], [-0.04, 1.68, 0.16], [-0.1, 1.4, 0.24], [-0.08, 1.05, 0.3]], 0.05, 44, 8); return k.build();
}
/** Peal, who is a bell. */
export function peal(): THREE.BufferGeometry { const k = new Clay(); k.of({ col: [0.72, 0.66, 0.5], kind: M.brass, glow: [0.12, 0.16, 0.24], part: 0 }).turn([[0.5, 0.26], [0.56, 0.3], [0.47, 0.44], [0.37, 0.72], [0.33, 1.02], [0.25, 1.2], [0.08, 1.28], [0, 1.29]], 40).at(0, 1.34, 0, () => k.hoop(0.09, 0.03, 20, 8)); eyes(k, 0.1, 0.93, 0.325, 0.034); k.of({ col: [0.02, 0.02, 0.02] }).at(0, 0.8, 0.345, () => k.hoop(0.05, 0.012, 14, 6, Math.PI), 0, -0.2, Math.PI); k.of({ col: EBONY, kind: M.brass }); for (const e of [-1, 1]) k.at(e * 0.17, 0, 0.02, () => k.rod(0.03, 0.03, 0.4, 8).at(0, 0.07, 0.05, () => k.ball(0.11, 14, 10), 0, 0, 0, [0.9, 0.65, 1.3])); return k.build(); }
/** Mrs Tamber, who is a drum, and has sticks. */
export function tamber(): THREE.BufferGeometry { const k = new Clay(); k.of({ col: COPPER, kind: M.brass }).turn([[0.1, 0.42], [0.36, 0.5], [0.58, 0.78], [0.66, 1.12], [0.66, 1.2]], 44); k.of({ col: BRASS, kind: M.brass }).at(0, 1.2, 0, () => k.hoop(0.67, 0.045, 48, 8), 0, Math.PI / 2); k.at(0, 1.2, 0, () => { k.of({ col: HIDE, kind: M.hide, seed: 0.6, glow: [0.8, 0.26, 0.06], part: 1 }).plate(0.65, 40); }); eyes(k, 0.15, 0.98, 0.625, 0.045); k.of({ col: [0.02, 0.01, 0.01] }).at(0, 0.8, 0.585, () => k.hoop(0.12, 0.016, 18, 6, Math.PI), 0, 0.35, Math.PI);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; k.of({ col: BRASS, kind: M.brass }).at(Math.sin(a) * 0.67, 0.86, Math.cos(a) * 0.67, () => k.rod(0.014, 0.014, 0.36, 6)); } for (let i = 0; i < 3; i++) k.of({ col: EBONY, kind: M.brass }).tube([[0.18, 0.52, 0], [0.36, 0.3, 0], [0.3, 0, 0]].map(([x, y]) => [Math.cos(i * 2.094 + 0.52) * x!, y!, Math.sin(i * 2.094 + 0.52) * x!] as [number, number, number]), 0.035, 12, 8);
  for (const e of [-1, 1]) { k.of({ col: PALE, kind: M.wood }).tube([[e * 0.62, 1.0, 0.1], [e * 0.95, 1.05, 0.2], [e * 0.72, 1.56, 0.4]], 0.028, 14, 8); k.of({ col: [0.75, 0.68, 0.6], kind: M.fur }).at(e * 0.7, 1.62, 0.42, () => k.ball(0.12, 14, 10)); } return k.build(); }
/** Old Bourdon, sixteen foot stopped, though he says it is nearer three metres. */
export function bourdon(): THREE.BufferGeometry { const k = new Clay(), h = 3.0, r = 0.3; pipe(k, r, h, [0.4, 0.46, 0.46], [0.5, 1.9, 1.4], 2, 26); eyes(k, 0.11, h * 0.185 + r * 2.5, 0.285, 0.04); k.of({ col: [0.4, 0.42, 0.42], kind: M.fur }); for (const e of [-1, 1]) k.at(e * 0.12, h * 0.185 + r * 2.85, 0.3, () => k.box(0.15, 0.035, 0.04), 0, 0, -e * 0.25); k.of({ col: WOOD, kind: M.wood }).at(0, h, 0, () => k.turn([[0.27, 0], [0.33, 0.02], [0.33, 0.12], [0.1, 0.18], [0.09, 0.3], [0.14, 0.38], [0, 0.44]], 22)); return k.build(); }
/** Rosin and her bow. */
export function rosin(): THREE.BufferGeometry { const k = new Clay(); k.at(0, 0.42, 0, () => { k.of({ col: [0.5, 0.17, 0.045], kind: M.wood }).add(slab(fiddle(1.28), 0.14, 0.06)); k.of({ col: EBONY, kind: M.wood }).at(0, 1.24, 0.11, () => k.box(0.11, 1.0, 0.05)).at(0, 0.3, 0.13, () => k.box(0.12, 0.36, 0.05)); k.of({ col: WOOD, kind: M.wood }).at(0, 1.74, 0.02, () => scroll(k, 0.12, 0.05), Math.PI / 2);
    k.of({ col: [0.02, 0.02, 0.02], glow: [1.8, 1.1, 0.35], part: 5 }); for (const e of [-1, 1]) k.at(e * 0.145, 0.56, 0.135, () => k.tube([[0.03, 0.14, 0], [-0.012, 0.13, 0], [0.0, 0, 0], [0.012, -0.13, 0], [-0.03, -0.14, 0]], 0.011, 20, 6).at(0, 0.0, 0, () => k.ball(0.022, 8, 6)), 0, 0, e * -0.16, [e, 1, 1]); k.of({ col: [0.9, 0.8, 0.6], glow: [0.5, 0.33, 0.08], part: 3 }); for (let i = 0; i < 4; i++) k.at((i - 1.5) * 0.022, 0.3, 0.17, () => k.rod(0.004, 0.003, 1.45, 5)); });
  k.of({ col: EBONY, kind: M.wood }); for (const e of [-1, 1]) k.tube([[e * 0.2, 0.55, 0], [e * 0.26, 0.28, 0.04], [e * 0.2, 0, 0.02]], 0.022, 12, 7).at(e * 0.2, 0.02, 0.08, () => k.ball(0.055, 10, 8), 0, 0, 0, [0.8, 0.5, 1.8]);
  k.of({ col: EBONY, kind: M.wood }).tube([[0.24, 1.0, 0], [0.52, 0.9, 0.12], [0.6, 1.05, 0.34]], 0.024, 14, 7); k.at(0.6, 1.05, 0.34, () => { k.of({ col: WOOD, kind: M.wood }).tube([[0.1, -0.2, 0], [0, 0.35, 0.02], [0.03, 1.1, 0]], 0.012, 20, 6); k.of({ col: [0.85, 0.82, 0.75] }).at(0.075, -0.18, 0, () => k.rod(0.007, 0.007, 1.26, 5), 0, 0, 0.03); }, 0, 0.3, 0.3); return k.build(); }
/** The viola on the chair. */
export function viola(): THREE.BufferGeometry { const k = new Clay(); k.at(0, 0, 0, () => { k.of({ col: [0.42, 0.13, 0.035], kind: M.wood }).add(slab(fiddle(0.44), 0.045, 0.02)); k.of({ col: EBONY, kind: M.wood }).at(0, 0.42, 0.04, () => k.box(0.035, 0.36, 0.018)); k.of({ col: WOOD, kind: M.wood }).at(0, 0.6, 0.01, () => scroll(k, 0.04, 0.016), Math.PI / 2); }, 0.3, -0.32); return k.build(); }
/** The one that lives in the silence. It is nearly all ears. Two shapes: itself, and its eyes; a third is the notes it has swallowed. */
export function hush(): { body: THREE.BufferGeometry; eyes: THREE.BufferGeometry; stars: THREE.BufferGeometry } {
  const k = new Clay(), dark: Rgb = [0.05, 0.05, 0.085], soft: Rgb = [0.1, 0.1, 0.16]; k.of({ col: dark, kind: M.fur, tone: (_x, y) => 0.7 + 0.5 * Math.max(0, y) });
  k.at(0, 0.95, -0.25, () => k.ball(0.95, 34, 24), 0, 0, 0, [0.92, 1, 1.12]).at(0, 0.62, 0.35, () => k.ball(0.62, 28, 20), 0, 0, 0, [1, 0.9, 0.9]).at(0, 1.95, 0.42, () => k.ball(0.62, 32, 24), 0, 0, 0, [1.06, 0.92, 0.98]);
  for (const e of [-1, 1]) k.at(e * 0.42, 0.16, 0.85, () => k.ball(0.24, 18, 12), 0, 0, 0, [0.85, 0.62, 1.3]).at(e * 0.72, 0.3, -0.35, () => k.ball(0.44, 18, 14), 0, 0, 0, [0.7, 0.8, 1.25]);
  // Horns off two gramophones, as near as anybody can say.
  for (const e of [-1, 1]) { const pts: [number, number, number][] = [[e * 0.3, 2.3, 0.35], [e * 0.52, 2.8, 0.22], [e * 0.95, 3.35, 0.22], [e * 1.5, 3.75, 0.5], [e * 1.72, 3.86, 0.68]], w = (t: number) => 0.13 + 0.12 * t + 0.95 * t ** 4.2; k.of({ col: soft, kind: M.fur }).tube(pts, w, 44, 30); k.of({ col: [0.32, 0.2, 0.26], kind: M.fur, glow: [0.05, 0.045, 0.08], part: 5 }).at(0, 0, 0, () => { k.tube(pts.map(([x, y, z]) => [x + e * 0.012, y + 0.008, z + 0.012] as [number, number, number]).reverse(), (t) => w(1 - t) * 0.94, 44, 30); }); }
  k.of({ col: dark, kind: M.fur }).tube([[0, 0.45, -1.1], [0.5, 0.28, -1.7], [1.2, 0.22, -1.6], [1.55, 0.26, -0.9], [1.4, 0.3, -0.2]], (t) => 0.2 + 0.1 * Math.sin(t * Math.PI) - 0.1 * t, 34, 14); k.of({ col: [0.25, 0.18, 0.22] }).at(0, 1.86, 1.02, () => k.ball(0.075, 12, 8), 0, 0, 0, [1.3, 0.8, 0.8]);
  const e = new Clay(); e.of({ col: [0.5, 0.5, 0.55], glow: [1.5, 1.7, 2.1], part: 5 }); for (const s of [-1, 1]) { e.at(s * 0.27, 2.03, 0.93, () => e.ball(0.135, 20, 16), 0, 0, 0, [1, 1.1, 0.55]); } e.of({ col: [0.005, 0.005, 0.01] }); for (const s of [-1, 1]) e.at(s * 0.265, 2.03, 0.985, () => e.ball(0.08, 16, 12), 0, 0, 0, [0.9, 1.2, 0.5]);
  const s = new Clay(), r = new Rng(77); for (let i = 0; i < 130; i++) { const a = r.range(0, TAU), z = r.range(-0.85, 0.85), q = Math.sqrt(1 - z * z), t = TINT[i % 5]!; s.of({ col: [0.02, 0.02, 0.02], glow: lit(t, r.range(1.2, 4)), part: i % 5 }).at(Math.cos(a) * q * 0.9, 0.95 + z * 0.97, -0.25 + Math.sin(a) * q * 1.08, () => s.ball(r.range(0.016, 0.042), 6, 5)); }
  return { body: k.build(), eyes: e.build(), stars: s.build() };
}
