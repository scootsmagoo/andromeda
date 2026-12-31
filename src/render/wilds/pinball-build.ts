import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { BUMP, BUMPERS, DECK, DROPS, FLIPPERS, GALLERY, GATE, GEMS, GOLDS, GUIDE, HOLE, LANE, SCOOP, SIDE, SLING, SPINNERS, WALLS, WAYS, type P2 } from '../../game/wilds/pinball/plan';
import { Track } from '../../game/wilds/pinball/sim';
import { K, Kit, type Prof, type Signs } from '../stationkit';
import { FIELD } from './pinball-art';
import { M, PANEL } from './pinball-look';

const CREAM: Rgb = [0.75, 0.66, 0.48], RED: Rgb = [0.72, 0.03, 0.035], GOLD: Rgb = [0.85, 0.5, 0.08], STEEL: Rgb = [0.62, 0.64, 0.68], DARK: Rgb = [0.04, 0.045, 0.08], BLUE: Rgb = [0.04, 0.12, 0.5], TEAL: Rgb = [0.02, 0.4, 0.45], WHITE: Rgb = [1, 0.93, 0.8];
/** A bar standing on edge between two points of the table. */
const bar = (k: Kit, a: P2, b: P2, y: number, h: number, w: number, over = 0) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); k.at((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, () => k.box(0, 0, 0, l + over, h, w), -Math.atan2(dz, dx)); };
const peg = (k: Kit, x: number, z: number, y: number, h: number, r: number, n = 12) => k.at(x, y, z, () => k.lathe([[r, 0], [r, h], [0, h]], n));

/** Everything on the playfield that does not move. */
export function* fixtures(): Generator<void, Kit> {
  const k = new Kit(), r = new Rng(808);
  for (const w of WALLS) {
    if (w.lvl || w.kind === 'gate' || w.kind === 'drop' || w.kind === 'gold') continue; const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    if (w.kind === 'sling' || w.kind === 'rubber') { if (w.h) { k.mat(DARK, M.paint); bar(k, w.a, w.b, 0, 240, w.r * 2); } k.mat(w.kind === 'sling' ? [0.9, 0.86, 0.78] : [0.75, 0.7, 0.62], M.rubber); bar(k, w.a, w.b, 110, 90, w.r * 2.1); for (const p of [w.a, w.b]) { k.mat(STEEL, M.chrome); peg(k, p[0], p[1], 0, 300, 55); k.mat(RED, M.rubber); peg(k, p[0], p[1], 100, 110, 78); } continue; }
    if (w.kind === 'ramp') continue; if (w.kind === 'post') { k.mat(CREAM, M.cap); bar(k, w.a, w.b, 0, 260, w.r * 1.4); for (const p of [w.a, w.b]) peg(k, p[0], p[1], 0, 300, w.r); k.glow(WHITE, 1.6, M.tube); bar(k, w.a, w.b, 262, 16, 34); continue; }
    const h = Math.max(w.h, 200); k.mat(STEEL, M.chrome); bar(k, w.a, w.b, 0, h * 0.72, w.r * 2); k.mat(DARK, M.paint); bar(k, w.a, w.b, h * 0.72, h * 0.28, w.r * 2.3); k.glow(WHITE, 1.5, M.tube); bar(k, w.a, w.b, h, 14, w.r * 0.9, 4); if (len > 300) { k.mat(DARK, M.paint); peg(k, w.a[0], w.a[1], 0, h, w.r * 1.15, 8); }
  } yield;
  // Slings: a plastic on three posts, with a light under it.
  for (const s of [-1, 1]) { const p = SLING.map(([x, z]): P2 => [x * -s, z]), c: P2 = [(p[0]![0] + p[1]![0] + p[2]![0]) / 3, (p[0]![1] + p[1]![1] + p[2]![1]) / 3], q = p.map(([x, z]): P2 => [c[0] + (x - c[0]) * 0.96, c[1] + (z - c[1]) * 0.96]); k.mat(RED, M.cap); plate(k, q, 300, 24); k.mat(GOLD, M.cap); plate(k, q.map(([x, z]): P2 => [c[0] + (x - c[0]) * 0.62, c[1] + (z - c[1]) * 0.62]), 326, 12); }
  // Bumpers: a skirt with windows in it, a drum, and a dish on top with a world's name nowhere on it.
  BUMPERS.forEach(([x, z], i) => { const c = [RED, TEAL, GOLD][i]!; k.at(x, 0, z, () => {
    k.mat(CREAM, M.skirt).lathe([[BUMP, 0], [BUMP * 0.98, 60], [BUMP * 0.8, 90], [BUMP * 0.78, 400], [BUMP * 0.86, 430]] as Prof[], 40); k.mat(c, M.cap).lathe([[BUMP * 0.9, 430], [BUMP * 1.16, 470], [BUMP * 1.16, 505], [BUMP * 0.95, 560], [BUMP * 0.4, 610], [0, 620]] as Prof[], 40); k.mat(WHITE, M.cap); for (let j = 0; j < 8; j++) { const a = (j / 8) * Math.PI * 2; k.at(Math.cos(a) * BUMP * 0.66, 588, Math.sin(a) * BUMP * 0.66, () => k.box(0, 0, 0, 40, 22, 120), -a); }
    k.glow([1, 0.9, 0.6], 2.4, M.lamp).lathe([[70, 612], [70, 660], [30, 690], [0, 694]] as Prof[], 16); k.glow(c, 5, M.tube).lathe([[BUMP * 1.17, 474], [BUMP * 1.17, 500]] as Prof[], 40);
  }); }); yield;
  // The scoop's collar, the pegs of the flippers, posts at the mouths of the ramps, and the arches the spinners hang in.
  k.at(SCOOP[0], 0, SCOOP[1], () => { k.mat(STEEL, M.chrome).lathe([[HOLE + 34, 0], [HOLE + 30, 26], [HOLE + 4, 30], [HOLE, -120]] as Prof[], 48); k.glow([0.6, 0.8, 1], 3, M.tube).lathe([[HOLE + 22, 30], [HOLE + 22, 38], [HOLE + 8, 38]] as Prof[], 48); });
  for (const f of FLIPPERS) { const y = f.lvl * DECK; k.mat(STEEL, M.chrome); peg(k, f.at[0], f.at[1], y, 330, 46, 14); k.mat(RED, M.cap); peg(k, f.at[0], f.at[1], y + 330, 30, 80, 18); }
  for (const w of WAYS) for (const s of [-1, 1]) { const m = w.mouth, x = m.at[0] - m.dir[1] * m.half * s, z = m.at[1] + m.dir[0] * m.half * s; k.mat(STEEL, M.chrome); peg(k, x, z, 0, 520, 44); k.mat(RED, M.rubber); peg(k, x, z, 110, 100, 74); k.glow([0.2, 0.9, 1], 4, M.tube); peg(k, x, z, 520, 60, 40); }
  for (const [x, z] of SPINNERS) for (const s of [-1, 1]) { k.mat(STEEL, M.chrome); peg(k, x + s * 262, z, 0, 470, 24, 8); } k.mat(STEEL, M.chrome); for (const [x, z] of SPINNERS) bar(k, [x - 262, z], [x + 262, z], 455, 26, 26); yield;
  // Behind the targets, where no ball goes: the works. Towers with their lights on, which say how large all this is.
  const works = (x: number, z: number, w: number, d: number, h: number) => { k.mat([0.16, 0.17, 0.24], M.tower, r.next()); k.box(x, 0, z, w, h, d); if (h > 180 && r.chance(0.5)) { k.box(x + w * 0.1, h, z, w * 0.5, h * 0.3, d * 0.5); k.glow([1, 0.12, 0.08], 5, M.lamp).box(x + w * 0.1, h * 1.3, z, 10, 16, 10); } };
  for (let i = 0; i < 130; i++) { const x = r.range(-1950, 1950), z = r.range(-1950, -1300), low = -1330 - (x > -1000 && x < 700 ? 290 : 0) - (Math.abs(x) > 1000 ? (Math.abs(x) - 1000) * 0.05 : 0), high = -1990 + Math.abs(x) * 0.183; const rampy = WAYS.some((w) => { const m = w.mouth, dx = x - m.at[0], dz = z - m.at[1]; return Math.abs(dx * m.dir[1] - dz * m.dir[0]) < 380; }); if (z < high + 90 || z > low - 90 || rampy) continue; works(x, z, r.range(50, 130), r.range(50, 130), r.range(90, 330)); } yield;
  for (const s of [-1, 1]) for (let i = 0; i < 60; i++) { const x = s < 0 ? r.range(-2950, -1500) : r.range(1900, 3500), z = r.range(-6250, -4400), e = ((x - 275) / 3075) ** 2 + ((z + 3200) / 2800) ** 2; if (e < 1.12 || x < -2950 || x > 3480) continue; works(x, z, r.range(70, 190), r.range(70, 190), r.range(160, 620)); } yield;
  // A walk along each rail with lamps on it, and people's boats tied up for the evening.
  for (const s of [-1, 1]) { const x = s < 0 ? -SIDE - 90 : LANE + 90; for (let z = -5900; z < 5800; z += 190) { k.mat(DARK, M.paint).box(x, 300, z, 110, 14, 186); k.glow([1, 0.72, 0.36], 3, M.lamp).box(x - s * 40, 340, z, 9, 9, 9); if (r.chance(0.35)) { k.mat(r.pick([RED, CREAM, BLUE, TEAL]), M.tower, 1).box(x + r.range(-20, 20), 318, z + 60, 26, 22, 66); } } }
  k.mat(STEEL, M.chrome); bar(k, GATE[0], GATE[1], 420, 24, 24); for (const g of GATE) peg(k, g[0], g[1], 0, 440, 26, 8); k.mat(CREAM, M.cap); for (let i = 1; i < 9; i++) { const t = i / 9; k.box(GATE[0][0] + (GATE[1][0] - GATE[0][0]) * t, 250, GATE[0][1] + (GATE[1][1] - GATE[0][1]) * t, 16, 170, 16); }
  for (const w of WAYS) { const T = new Track(w.pts, 8); rails(k, T, w.id ? 0.55 : 0.36); } void GUIDE; return k;
}
/** A flat plate the shape of some points. */
function plate(k: Kit, p: P2[], y: number, h: number) { const area = p.reduce((s, [x, z], i) => { const [u, v] = p[(i + 1) % p.length]!; return s + x * v - u * z; }, 0), q = area > 0 ? [...p].reverse() : p; for (let i = 1; i < q.length - 1; i++) { k.tri([q[0]![0], y + h, q[0]![1]], [q[i]![0], y + h, q[i]![1]], [q[i + 1]![0], y + h, q[i + 1]![1]]); k.tri([q[0]![0], y, q[0]![1]], [q[i + 1]![0], y, q[i + 1]![1]], [q[i]![0], y, q[i]![1]]); } q.forEach((a, i) => { const b = q[(i + 1) % q.length]!; k.quad([a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + h, b[1]], [a[0], y + h, a[1]]); }); }
const o = { x: 0, y: 0, z: 0 }, t = { x: 0, y: 0, z: 0 };
/** Wire for the part of a way that is all wire, from this share of it on. */
function rails(k: Kit, T: Track, from: number) {
  k.mat(STEEL, M.chrome); const at = (s: number, side: number, up: number): [number, number, number] => { T.at(s, o, t); const l = Math.hypot(t.x, t.z) || 1; return [o.x - (t.z / l) * side, o.y + up, o.z + (t.x / l) * side]; };
  const n = 34, s0 = T.long * from; for (let i = 0; i < n; i++) { const a = s0 + ((T.long - s0) * i) / n, b = s0 + ((T.long - s0) * (i + 1)) / n; for (const [d, u] of [[-150, 60], [150, 60], [-218, 210], [218, 210]] as const) k.rod(at(a, d, u), at(b, d, u), 15, 5); if (i % 3 === 0) { const L = [at(a, -218, 210), at(a, -150, 60), at(a, 0, 20), at(a, 150, 60), at(a, 218, 210)]; for (let j = 0; j < 4; j++) k.rod(L[j]!, L[j + 1]!, 13, 5); if (i % 6 === 0) { const p = at(a, 230, 40); k.rod(p, [p[0], 0, p[2]], 17, 6); } } }
}
/** Ramps and gallery: see-through. Kinds 1 and 2 are the ramps, 3 the gallery. */
export function clear(): Kit {
  const k = new Kit();
  for (const w of WAYS) {
    const T = new Track(w.pts, 8), end = T.long * (w.id ? 0.58 : 0.4), n = 26, col: Rgb = w.id ? [0.95, 0.25, 0.08] : [0.05, 0.6, 0.95]; k.mat(col, w.id + 1); const row = (s: number) => { T.at(s, o, t); const l = Math.hypot(t.x, t.z) || 1, nx = -t.z / l, nz = t.x / l, wide = 250 + 60 * Math.max(0, 1 - s / 500); return [[-wide - 26, 300], [-wide, 6], [wide, 6], [wide + 26, 300]].map(([d, u]) => [o.x + nx * d!, o.y + u!, o.z + nz * d!] as [number, number, number]); };
    for (let i = 0; i < n; i++) { const a = (end * i) / n, b = (end * (i + 1)) / n, A = row(a), B = row(b); for (let j = 0; j < 3; j++) { const v0 = j === 0 ? 0 : j === 1 ? 0.12 : 0.5, v1 = j === 0 ? 0.5 : j === 1 ? 0.88 : 1, N = new THREE.Vector3().subVectors(new THREE.Vector3(...B[j]!), new THREE.Vector3(...A[j]!)).cross(new THREE.Vector3().subVectors(new THREE.Vector3(...A[j + 1]!), new THREE.Vector3(...A[j]!))).normalize(); const q = k.vert(...A[j]!, N.x, N.y, N.z, a, v0); k.vert(...B[j]!, N.x, N.y, N.z, b, v0); k.vert(...B[j + 1]!, N.x, N.y, N.z, b, v1); k.vert(...A[j + 1]!, N.x, N.y, N.z, a, v1); k.face(q, q + 1, q + 2); k.face(q, q + 2, q + 3); } }
  }
  const G = GALLERY; k.mat([0.5, 0.75, 1], 3); const e: P2[] = [[G.x1, -4312], [G.x1, -4900], [G.x1 - 450, G.z0], [G.x0 + 450, G.z0], [G.x0, -4900], [G.x0, -4300], [-640, -3680], [-640, -3460], [728, -3460], [728, -3818]], c: P2 = [0, -4500];
  e.forEach((a, i) => { const b = e[(i + 1) % e.length]!; let q = k.vert(c[0], DECK, c[1], 0, 1, 0, 0, 0.5); k.vert(a[0], DECK, a[1], 0, 1, 0, 0, 0.02); k.vert(b[0], DECK, b[1], 0, 1, 0, 0, 0.02); k.face(q, q + 1, q + 2); if (a[1] > -3700 && b[1] > -3700 && a[1] < -3300 && i > 5 && i < 9) return; q = k.vert(a[0], DECK, a[1], 0, 0, 1, 0, 0); k.vert(b[0], DECK, b[1], 0, 0, 1, 0, 0); k.vert(b[0], DECK + 200, b[1], 0, 0, 1, 0, 1); k.vert(a[0], DECK + 200, a[1], 0, 0, 1, 0, 1); k.face(q, q + 1, q + 2); k.face(q, q + 2, q + 3); });
  return k;
}
/** Things that move, each about its own middle. */
export const movers = {
  flipper(i: number) { const f = FLIPPERS[i]!, k = new Kit(), n = 9, out = (r0: number, r1: number): P2[] => { const p: P2[] = [], a = Math.acos((r0 - r1) / f.len); for (let j = 0; j <= n; j++) { const q = a + ((2 * Math.PI - 2 * a) * j) / n; p.push([Math.cos(q) * r0, Math.sin(q) * r0]); } for (let j = 0; j <= n; j++) { const q = -a + (2 * a * j) / n; p.push([f.len + Math.cos(q) * r1, Math.sin(q) * r1]); } return p; }; k.mat(CREAM, M.cap); plate(k, out(f.r0 - 14, f.r1 - 12), 40, 210); k.mat(RED, M.rubber); plate(k, out(f.r0, f.r1), 90, 100); k.mat(RED, M.cap); plate(k, out(f.r0 * 0.66, f.r1 * 0.6), 250, 10); k.glow(i === 2 ? [0.3, 0.9, 1] : [1, 0.75, 0.3], 3, M.lamp); for (let j = 1; j < 7; j++) k.box(f.r0 + (f.len - f.r0) * (j / 7), 260, 0, 26, 10, 26); return k; },
  target(a: P2, b: P2, col: Rgb, face: Rgb) { const k = new Kit(), l = Math.hypot(b[0] - a[0], b[1] - a[1]); k.mat(col, M.cap).box(0, 0, 0, l, 330, 60, 8); k.mat(face, M.cap).box(0, 60, 0, l * 0.66, 200, 66); k.glow(face, 1.5, M.tube).box(0, 330, 0, l * 0.9, 12, 40); return k; },
  spinner() { const k = new Kit(); k.mat(CREAM, M.cap).box(0, -190, 0, 420, 380, 16); k.mat(RED, M.cap).box(0, -130, 0, 300, 90, 20); k.mat(BLUE, M.cap).box(0, 40, 0, 300, 90, 20); return k; },
  ring() { const k = new Kit(); k.mat(STEEL, M.chrome).lathe([[BUMP * 0.84, 0], [BUMP * 1.2, 26], [BUMP * 1.2, 44], [BUMP * 0.84, 60]] as Prof[], 36); return k; },
  plunger() { const k = new Kit(); k.mat(STEEL, M.chrome); k.rod([0, 0, 0], [0, 0, 900], 40, 10); k.rod([0, 0, -40], [0, 0, 30], 105, 16, 105, true); for (let i = 0; i < 26; i++) { const a = i * 0.9, b = (i + 1) * 0.9; k.rod([Math.cos(a) * 74, Math.sin(a) * 74, 60 + i * 16], [Math.cos(b) * 74, Math.sin(b) * 74, 76 + i * 16], 11, 4); } return k; },
};
export const DROP_AT = DROPS, GOLD_AT = GOLDS, GEM_AT = GEMS;

/** The playfield itself, with a hole in it that the shader cuts, and the glass is only in the imagination. */
export function floorGeo() { const g = new THREE.PlaneGeometry(FIELD.w, FIELD.h, 1, 1).rotateX(-Math.PI / 2).translate(FIELD.x + FIELD.w / 2, 0, FIELD.z + FIELD.h / 2), n = g.getAttribute('position').count; g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true)); g.setAttribute('aL', new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true)); return g; }

/** The cabinet, legs, backbox and coin door, as a hull: people live in the walls of it. */
export function* cabinet(signs: Signs): Generator<void, Kit> {
  const k = new Kit(), red: Rgb = [0.4, 0.028, 0.04], navy: Rgb = [0.05, 0.075, 0.2], gold: Rgb = [0.6, 0.37, 0.08], x0 = -3060, x1 = 3610, cx = 275, W = x1 - x0;
  // Sides, front and floor, taller at the back.
  for (const s of [-1, 1]) { const x = s < 0 ? x0 : x1, xi = x - s * 170; for (let i = 0; i < 12; i++) { const z0 = -6500 + i * 1066.7, z1 = z0 + 1066.7, k.mat(navy, K.metal); if (s < 0) k.quad([xi, 0, z1], [xi, 0, z0], [xi, 330, z0], [xi, 330, z1]); else k.quad([xi, 0, z0], [xi, 0, z1], [xi, 330, z1], [xi, 330, z0]); } k.mat(gold, K.metal).box((x + xi) / 2, 330, -200, 210, 60, 12720, 12); k.glow([1, 0.66, 0.26], 2.6).box(x + s * 12, 285, -200, 24, 30, 12600); k.glow([1, 0.2, 0.1], 2).box(x + s * 12, -330, 900, 20, 22, 10200); } yield;
  k.mat(gold, K.metal).box(cx, 330, 6260, W + 60, 70, 260, 14); k.mat([0.06, 0.065, 0.08], K.hull, 0.2).quad([x0, -2300, -6500], [x1, -2300, -6500], [x1, -1400, 6300], [x0, -1400, 6300]);
  
  // The front: a coin door, the drain that lets the lost ones out, and the knob of the plunger.
  k.mat([0.1, 0.105, 0.12], K.hull, 0.4).box(cx, -1200, 6310, 1500, 1080, 60, 20); for (const s of [-1, 1]) { k.glow([1, 0.24, 0.1], 7).box(cx + s * 330, -640, 6345, 300, 380, 40, 20); k.mat([0.01, 0.01, 0.012], K.metal).box(cx + s * 330, -540, 6372, 40, 200, 30); } k.text(signs, 'One ship', cx, -950, 6350, 190, [1, 0.8, 0.45], 5); k.glow([0.5, 0.75, 1], 4).box(-1700, -1130, 6312, 1300, 34, 30); k.mat([0.004, 0.004, 0.006], K.metal).box(-1700, -1096, 6300, 1240, 520, 30); k.glow([0.5, 0.75, 1], 4).box(-1700, -570, 6312, 1300, 34, 30); k.text(signs, 'Way out', -1700, -440, 6322, 170, [0.6, 0.85, 1], 5);
  k.text(signs, 'The Big Table', cx, 90, 6322, 360, [1, 0.72, 0.28], 6); k.at(3075, -60, 6320, () => { k.mat(gold, K.metal).lathe([[210, 0], [210, 50], [120, 60], [70, 70], [70, 340], [190, 400], [220, 500], [170, 600], [0, 640]] as Prof[], 24); }, 0, Math.PI / 2); yield;
  // Lettering down the sides, readable from a long way off.
  k.at(x0 - 24, -700, 0, () => k.text(signs, 'The Big Table', 0, 0, 0, 1150, [1, 0.7, 0.25], 4.2), -Math.PI / 2); k.at(x1 + 24, -700, 0, () => k.text(signs, 'The Big Table', 0, 0, 0, 1150, [1, 0.7, 0.25], 4.2), Math.PI / 2);
  // Legs. It stands on nothing, but it stands.
  for (const s of [-1, 1]) for (const [z, y] of [[5900, -1450], [-6050, -2250]] as const) { const x = s < 0 ? x0 + 150 : x1 - 150; k.mat([0.5, 0.52, 0.56], K.metal); for (const [dx, dz] of [[0, 0], [-s * 260, 0], [0, z > 0 ? -260 : 260]] as const) k.bar([x + dx, y + 900, z + dz], [x + dx * 0.4 + s * 260, -7300, z + dz * 0.4 + Math.sign(z) * 420], 90, 90); k.mat([0.13, 0.13, 0.15], K.windows, 0.9); k.bar([x - s * 110, y + 700, z - Math.sign(z) * 110], [x + s * 200, -7200, z + Math.sign(z) * 350], 170, 170); k.mat([0.3, 0.31, 0.34], K.metal); k.at(x + s * 260, -7500, z + Math.sign(z) * 420, () => k.lathe([[0, 0], [420, 0], [420, 60], [160, 180], [120, 320], [0, 340]] as Prof[], 20)); k.glow([1, 0.15, 0.08], 9).box(x + s * 260, -7560, z + Math.sign(z) * 420, 60, 40, 60); } yield;
  // The backbox.
  const y0 = 330, y1 = 6900, z0 = -7700, z1 = -6500, bx0 = PANEL.x0 - 330, bx1 = PANEL.x1 + 330; k.mat(red, K.hull).quad([bx0, y1, z1], [bx1, y1, z1], [bx1, y1, z0], [bx0, y1, z0]);
  k.mat(red, K.hull, 0.8); for (const [ax, w, ay, h] of [[(bx0 + PANEL.x0) / 2, 330, y0, y1 - y0], [(bx1 + PANEL.x1) / 2, 330, y0, y1 - y0], [cx, PANEL.x1 - PANEL.x0, PANEL.y1 + 20, y1 - PANEL.y1 - 20], [cx, PANEL.x1 - PANEL.x0, PANEL.d1 + 20, PANEL.y0 - PANEL.d1 - 40], [cx, PANEL.x1 - PANEL.x0, y0, PANEL.d0 - y0 - 20]] as const) k.box(ax, ay, -6480, w, h, 90, 12);
  // The topper: a silver ball on a spike, with a ring round it.
  k.at(cx, y1, -7050, () => { k.mat(gold, K.metal).lathe([[1500, 0], [1500, 90], [700, 160], [220, 420], [160, 700]] as Prof[], 32); k.mat([0.6, 0.62, 0.68], K.metal).ball(0, 1300, 0, 640, 40); k.glow([1, 0.5, 0.16], 4).lathe([[980, 1270], [1030, 1300], [980, 1330], [930, 1300], [980, 1270]] as Prof[], 48); k.glow([1, 0.12, 0.08], 14).ball(0, 2050, 0, 50, 8); k.rod([0, 1900, 0], [0, 2060, 0], 22, 6); });
  // Decks and gantries up the back, where the people who look after it live.
  for (let i = 0; i < 9; i++) { const y = 900 + i * 640; k.mat([0.1, 0.1, 0.13], K.deck).box(cx, y, z0 - 130, 5600 - i * 260, 30, 260); k.glow([1, 0.75, 0.42], 2).box(cx, y - 18, z0 - 200, 5400 - i * 260, 14, 20); } for (const x of [-1800, 275, 2350]) { k.mat([0.2, 0.2, 0.24], K.metal).truss([x, 700, z0 - 200], [x, 6300, z0 - 200], 170, 22); }
  k.mat([0.1, 0.1, 0.13], K.hull); k.box(cx, -3300, -2500, 1500, 1200, 1500, 80); k.mat([0.12, 0.13, 0.18], K.windows, 0.15).box(cx, -4300, -2500, 700, 1000, 700, 60); k.glow([0.5, 0.8, 1], 6).box(cx, -4360, -2500, 420, 60, 420); return k;
}
/** The painted outsides: cabinet and backbox. */
export function sides(): Kit {
  const k = new Kit(), x0 = -3060, x1 = 3610, b0 = PANEL.x0 - 330, b1 = PANEL.x1 + 330; k.mat(RED, M.side); k.quad([x0, -2300, -6500], [x0, -1420, 6300], [x0, 330, 6300], [x0, 330, -6500]); k.quad([x1, -1420, 6300], [x1, -2300, -6500], [x1, 330, -6500], [x1, 330, 6300]); k.quad([x0, -1420, 6300], [x1, -1420, 6300], [x1, 330, 6300], [x0, 330, 6300]); k.quad([x1, -2300, -6500], [x0, -2300, -6500], [x0, 330, -6500], [x1, 330, -6500]);
  k.quad([b0, 330, -7700], [b0, 330, -6500], [b0, 6900, -6500], [b0, 6900, -7700]); k.quad([b1, 330, -6500], [b1, 330, -7700], [b1, 6900, -7700], [b1, 6900, -6500]); k.quad([b1, 330, -7700], [b0, 330, -7700], [b0, 6900, -7700], [b1, 6900, -7700]); return k;
}
/** Bulbs that chase each other round the backbox, along the rails and round the front. */
export function bulbs(): Kit {
  const k = new Kit(), bx0 = PANEL.x0 - 165, bx1 = PANEL.x1 + 165; let n = 0; const run = (a: [number, number, number], b: [number, number, number], step: number, s = 56) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), m = Math.round(l / step); for (let i = 0; i < m; i++) { const t = i / m, c: Rgb = n % 3 === 0 ? [1, 0.85, 0.5] : n % 3 === 1 ? [1, 0.4, 0.12] : [1, 0.75, 0.3]; k.glow(c, 8, M.chase); const v = k.nv; k.box(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - s / 2, a[2] + (b[2] - a[2]) * t, s, s, s); for (let q = v; q < k.nv; q++) k.uv[q * 2] = n; n++; } };
  const z = -6400; run([bx0, 420, z], [bx0, 6640, z], 190); run([bx0, 6640, z], [bx1, 6640, z], 190); run([bx1, 6640, z], [bx1, 420, z], 190); run([bx1, 2589, z], [bx0, 2589, z], 190); run([-3000, 420, z], [3500, 420, z], 260, 44); run([-3120, 420, -6200], [-3120, 420, 6200], 260, 44); run([-3120, 420, 6330], [3670, 420, 6330], 260, 44); run([3670, 420, 6200], [3670, 420, -6200], 260, 44); run([-700, -100, 6350], [1250, -100, 6350], 130, 40); return k;
}
