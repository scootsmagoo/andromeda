import * as THREE from 'three';
import { TAU, clamp, lerp, smoothstep, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { half, outP, skin, type Piece, type Shape, type WreckPlan } from '../universe/wreckplan';
import type { Lamp, Spark } from './colonykit';
import { cloth, drawBox, type Look } from './openkit';
import type { PlanetBody } from './planet';
import type { Seat } from './seat';
import { K, Kit } from './stationkit';

/** One of the game's own ships after it has met a planet: cut in two, dented, lined, floored and half buried. */

type P3 = [number, number, number];

/** How much room there is inside a hull: rays out from the keel line against slices of its skin. */
export function shapeOf(k: Kit, n = 24): Shape {
  let z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < k.nv; i++) { z0 = Math.min(z0, k.pos[i * 3 + 2]!); z1 = Math.max(z1, k.pos[i * 3 + 2]!); }
  z0 += 0.6; z1 -= 0.6;
  const m = 34, dz = (z1 - z0) / (m - 1), r: number[][] = [], P = k.pos, I = k.idx;
  for (let s = 0; s < m; s++) {
    const z = z0 + s * dz + 0.013, seg: number[] = [], row: number[] = [];
    for (let t = 0; t < k.ni; t += 3) {
      const i = [I[t]! * 3, I[t + 1]! * 3, I[t + 2]! * 3], c: number[] = [];
      for (let e = 0; e < 3; e++) { const A = i[e]!, B = i[(e + 1) % 3]!, za = P[A + 2]! - z, zb = P[B + 2]! - z; if (za * zb < 0) { const u = za / (za - zb); c.push(P[A]! + (P[B]! - P[A]!) * u, P[A + 1]! + (P[B + 1]! - P[A + 1]!) * u); } }
      if (c.length === 4) seg.push(...c);
    }
    for (let j = 0; j < n; j++) {
      const a = (j / n) * TAU + 0.004, dx = Math.cos(a), dy = Math.sin(a); let best = NaN;
      for (let q = 0; q < seg.length; q += 4) { const ax = seg[q]!, ay = seg[q + 1]!, ex = seg[q + 2]! - ax, ey = seg[q + 3]! - ay, d = dx * ey - dy * ex; if (Math.abs(d) < 1e-9) continue; const t = (ax * ey - ay * ex) / d, u = (ax * dy - ay * dx) / d; if (t > 0.9 && u >= 0 && u <= 1 && !(t > best)) best = t; }
      row.push(best);
    }
    r.push(row);
  }
  // Gaps in the skin are filled in from whoever is next to them, and nothing sticks out alone.
  for (let j = 0; j < n; j++) { let last = NaN; for (let s = 0; s < m; s++) { if (Number.isNaN(r[s]![j]!)) r[s]![j] = last; else last = r[s]![j]!; } last = NaN; for (let s = m - 1; s >= 0; s--) { if (Number.isNaN(r[s]![j]!)) r[s]![j] = last; else last = r[s]![j]!; } }
  const calm = r.map((row, s) => row.map((v, j) => { const w: number[] = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = r[clamp(s + a, 0, m - 1)]![(j + b + n) % n]!; if (!Number.isNaN(q)) w.push(q); } w.sort((x, y) => x - y); return Number.isNaN(v) ? 1.2 : Math.min(v, w[w.length >> 1]! * 1.06); }));
  return { z0, z1, dz, n, r: calm };
}

/** What the shader is told the seed of a ramp is, so that it can be told from the deck. */
const PLATE = Math.floor(((5 * 0.618034) % 1) * 255);
const wob = (x: number, y: number, z: number) => Math.sin(x * 1.7 + z * 0.9) * Math.sin(y * 2.1 - z * 0.6 + 1.3) * 0.6 + Math.sin(z * 2.3 + x * 0.8 + 2) * Math.sin(y * 1.3 + 0.7) * 0.4;
/** Numbers the material wants for every corner drawn so far: closeness to a tear, soot, rot, sky. */
export class Torn { a = new Float32Array(1 << 16); set(i: number, t: number, s: number, h: number, sky: number) { if (i * 4 + 4 > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; } this.a[i * 4] = t; this.a[i * 4 + 1] = s; this.a[i * 4 + 2] = h; this.a[i * 4 + 3] = sky; } }

export interface Fate { plan: WreckPlan; shape: Shape; seed: number }
/** Closeness to where a piece ends, or to the hole in its side: over 1 is off it. */
function tear(f: Fate, p: Piece, x: number, y: number, z: number): number {
  const P = f.plan, d = p === P.front ? P.cut - z : z - P.cut, edge = 1 - d / 1.7;
  if (p !== P.rear) return edge;
  const hz = (z - P.hole) / 1.55, hy = (y - (P.deck + 1.05)) / 1.75, r = Math.hypot(hz, hy), side = x * P.holeSide > 0.9 ? 1 - (r - 1) * 1.5 : -1;
  return Math.max(edge, Math.min(1.9, side));
}

/** The outside: every triangle of the real hull that belongs to a piece, cut fine near the tears, dented, and put where it lies. */
export function* carve(out: Kit, torn: Torn, src: Kit, f: Fate, p: Piece): Generator<void, void> {
  const P = f.plan, front = p === P.front, cs = Math.cos(p.r), sn = Math.sin(p.r), age = P.age, len = f.shape.z1 - f.shape.z0;
  const pos = src.pos, I = src.idx;
  const put = (v: number[]): number => {
    let x = v[0]!, y = v[1]!, z = v[2]!;
    const t = tear(f, p, x, y, z), r = Math.hypot(x, y) || 1, body = Math.min(1, r / Math.max(0.5, skin(f.shape, z, Math.atan2(y, x) / TAU)));
    // Dents everywhere, plates peeled back round the tears, and a nose that arrived first.
    const n = wob(x + f.seed % 9, y, z), dent = -Math.max(0, n - 0.12) * 0.42 * body, peel = Math.max(0, t) ** 2 * (0.35 + 0.4 * wob(x * 2, y * 2 + 3, z)) * 0.8, near = front ? smoothstep(P.nose + len * 0.1, f.shape.z0, z) : 0;
    x *= 1 + (dent + peel) / r; y *= 1 + (dent + peel) / r;
    if (near > 0) { z += near * len * 0.055; x += near * wob(z, y, x) * 0.7; y += near * (0.3 + wob(y, z, x) * 0.5); }
    const w = outP(p, x, y - P.deck, z), nx = v[3]!, nz = v[5]!, i = out.vert(w[0], w[1], w[2], cs * nx + sn * nz, v[4]!, -sn * nx + cs * nz, v[6]!, v[7]!);
    for (let c = 0; c < 4; c++) { out.col[i * 4 + c] = v[8 + c]!; out.lit[i * 4 + c] = v[12 + c]!; }
    const soot = age === 'burning' ? 0.25 + 0.75 * Math.max(0, t) + near * 0.7 : age === 'cold' ? 0.12 + 0.6 * Math.max(0, t) + near * 0.4 : Math.max(0, t) * 0.4 + 0.1;
    torn.set(i, t, clamp(soot + 0.35 * smoothstep(0.1, 0.8, wob(z * 0.4, x * 0.4, y)), 0, 1), age === 'old' ? 0.52 : 0, 0.98);
    return i;
  };
  const read = (i: number): number[] => { const k = src.col[i * 4 + 3]!, e = k === K.engine || k === K.windows || k === K.lamp || k === K.sign; return [pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!, src.nor[i * 4]! / 127, src.nor[i * 4 + 1]! / 127, src.nor[i * 4 + 2]! / 127, src.uv[i * 2]!, src.uv[i * 2 + 1]!, src.col[i * 4]!, src.col[i * 4 + 1]!, src.col[i * 4 + 2]!, k === K.windows ? K.hull : e ? K.glass : k, 0, 0, 0, src.lit[i * 4 + 3]!]; };
  const mid = (a: number[], b: number[]) => a.map((v, i) => (i === 11 || i === 15 ? v : (v + b[i]!) / 2)), long = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
  const emit = (a: number[], b: number[], c: number[], deep: number) => {
    const ab = long(a, b), bc = long(b, c), ca = long(c, a), m = Math.max(ab, bc, ca), zs = (a[2]! + b[2]! + c[2]!) / 3, hot = Math.min(Math.abs(zs - P.cut), p === P.rear ? Math.abs(zs - P.hole) + Math.max(0, 0.9 - (a[0]! + b[0]! + c[0]!) / 3 * P.holeSide) * 9 : 99) < 2.6 + m;
    if (deep < 6 && m > (hot ? 0.9 : 3)) {
      if (m === ab) { const q = mid(a, b); emit(a, q, c, deep + 1); emit(q, b, c, deep + 1); } else if (m === bc) { const q = mid(b, c); emit(a, b, q, deep + 1); emit(a, q, c, deep + 1); } else { const q = mid(c, a); emit(a, b, q, deep + 1); emit(q, b, c, deep + 1); }
      return;
    }
    if (Math.min(...[a, b, c].map((v) => tear(f, p, v[0]!, v[1]!, v[2]!))) > 1.45) return;
    const i = put(a), j = put(b), k = put(c); out.face(i, j, k);
  };
  for (let t = 0, n = 0; t < src.ni; t += 3) {
    const a = I[t]!, b = I[t + 1]!, c = I[t + 2]!, za = pos[a * 3 + 2]!, zb = pos[b * 3 + 2]!, zc = pos[c * 3 + 2]!;
    if (front ? Math.min(za, zb, zc) > P.cut + 1.2 : Math.max(za, zb, zc) < P.cut - 1.2) continue;
    emit(read(a), read(b), read(c), 0);
    if (++n % 500 === 0) yield;
  }
}

/** The inside of a piece: lining, frames, deck, and what was bolted to it. */
export function inside(k: Kit, torn: Torn, f: Fate, p: Piece, L: Look, lamps: Lamp[], sparks: Spark[], ground: (x: number, z: number) => number) {
  const P = f.plan, S = f.shape, front = p === P.front, rng = new Rng(hash32(f.seed, front ? 1 : 2, 0x1e5)), from = k.nv, steel: Rgb = [0.2, 0.2, 0.205], wallC: Rgb = front ? [0.34, 0.33, 0.31] : [0.24, 0.24, 0.235];
  const at = (x: number, y: number, z: number): P3 => outP(p, x, y, z), n = 22, ring = (z: number, inset: number, u: number): P3 => { const r = skin(S, z, u) - inset, x = Math.cos(u * TAU) * r, y = Math.max(P.deck - 0.02, Math.sin(u * TAU) * r); return at(x, y - P.deck, z); };
  const nz = Math.ceil((p.z1 - p.z0) / 0.9), sheet = (inset: number) => {
    const base = k.nv;
    for (let i = 0; i <= nz; i++) for (let j = 0; j <= n; j++) { const z = lerp(p.z0, p.z1, i / nz), u = j / n, q = ring(z, inset, u), nx = -Math.cos(u * TAU), ny = -Math.sin(u * TAU); k.vert(...q, Math.cos(p.r) * nx, ny, -Math.sin(p.r) * nx, z, u * TAU * 3); }
    for (let i = 0; i < nz; i++) for (let j = 0; j < n; j++) { const m = ((j + 0.5) / n) % 1, down = m > 0.55 && m < 0.95 && Math.sin(m * TAU) * (skin(S, lerp(p.z0, p.z1, i / nz), m) - inset) < P.deck + 0.05; if (down) continue; const a = base + i * (n + 1) + j; k.face(a, a + n + 1, a + n + 2); k.face(a, a + n + 2, a + 1); }
  };
  k.mat(wallC, K.wall, 3); sheet(0.3);
  // Frames stand proud of the lining, and stay when it goes.
  k.mat(steel, K.metal, 2);
  for (let i = 0; i <= Math.floor((p.z1 - p.z0) / 1.9); i++) { const z = p.z0 + 0.15 + i * 1.9; if (z > p.z1) break; let q: P3 | null = null; for (let j = 0; j <= n; j++) { const u = j / n, m = Math.sin(u * TAU) * skin(S, z, u); if (m < P.deck - 0.2 || (p === P.rear && Math.cos(u * TAU) * P.holeSide > 0.3 && Math.abs(z - P.hole) < 1.2 && m < P.deck + 2.4)) { q = null; continue; } const w = ring(z, 0.36, u); if (q) k.bar(q, w, 0.13, 0.13); q = w; } }
  // Deck, in plates. One or two have been levered up already.
  for (let z = p.z0; z < p.z1 - 0.2; z += 1.2) {
    const l = half(S, z + 0.6, P.deck, -1) - 0.15, r = half(S, z + 0.6, P.deck, 1) - 0.15, m = 3;
    for (let i = 0; i < m; i++) { const a = lerp(-l, r, i / m) + 0.02, b = lerp(-l, r, (i + 1) / m) - 0.02, up = rng.chance(0.07) ? rng.range(0.05, 0.22) : 0; k.mat(rng.chance(0.12) ? L.trim : [0.17, 0.17, 0.175], K.deck, i); k.quad(at(a, -0.01, z + 1.18), at(b, -0.01, z + 1.18), at(b, up - 0.01, z), at(a, up - 0.01, z)); }
  }
  k.mat([0.05, 0.05, 0.055]); k.quad(at(-half(S, p.z0 + 0.6, P.deck, -1), -0.08, p.z1), at(half(S, p.z1 - 0.6, P.deck, 1), -0.08, p.z1), at(half(S, p.z0 + 0.6, P.deck, 1), -0.08, p.z0), at(-half(S, p.z0 + 0.6, P.deck, -1), -0.08, p.z0));
  // Pipes along the ceiling, and cable that has come down.
  for (const s of [-1, 1]) { const u = s > 0 ? 0.19 : 0.31; k.mat(s > 0 ? L.trim : [0.3, 0.29, 0.27], K.metal); let q: P3 | null = null; for (let z = p.z0 + 0.4; z <= p.z1 + 0.7; z += 1.5) { const w = ring(Math.min(z, p.z1), 0.5, u); if (z > p.z1) { w[1] -= 0.5; } if (q) k.rod(q, w, 0.055, 7); q = w; } }
  for (let i = 0; i < 5; i++) { const z = lerp(p.z0 + 1, p.z1 - 0.4, rng.next()), u = rng.range(0.14, 0.36); let q = ring(z, 0.4, u); k.mat(rng.pick([[0.05, 0.05, 0.05], [0.3, 0.07, 0.03], [0.06, 0.12, 0.2]] as Rgb[])); const l = rng.range(0.6, 1.7); for (let j = 1; j <= 5; j++) { const w: P3 = [q[0] + rng.range(-0.06, 0.06), q[1] - l / 5, q[2] + rng.range(-0.06, 0.06)]; k.rod(q, w, 0.014, 4); q = w; } if (P.live && i < 2) sparks.push({ x: q[0], y: q[1], z: q[2], s: 0.5, c: [0.9, 1.3, 2], k: 0.2 + i * 0.4 }); }
  const put = (q: { x: number; y: number; z: number; r: number }, fn: () => void) => k.at(q.x, q.y, q.z, fn, q.r), G = P.spot;
  const locker = (q: { x: number; y: number; z: number; r: number }, i: number) => put(q, () => { k.mat(L.paint[i % 3]!, K.metal, i + 2).box(0, 0, 0, 0.88, 1.9, 0.56, 0.02); k.mat(L.dark); for (const y of [1.5, 1.6, 1.7]) k.box(0, y, 0.285, 0.4, 0.025, 0.02); k.box(0.3, 0.95, 0.29, 0.04, 0.2, 0.05, 0.01); });
  if (front) {
    // Two seats, one of them pushed back, and a console that was talking until quite recently.
    put(G.box, () => { k.mat(L.dark, K.metal, 1).box(0, 0, 0, 1.6, 0.85, 0.6, 0.04); k.at(0, 0.85, -0.12, () => { k.mat([0.08, 0.08, 0.09]).box(0, 0, 0, 1.6, 0.42, 0.1, 0.02); if (P.live) k.glow([1, 0.45, 0.12], 0.8); else k.mat([0.02, 0.022, 0.026], K.glass); for (const x of [-0.5, 0, 0.5]) k.box(x, 0.05, 0.055, 0.42, 0.3, 0.02); }, 0, -0.35); k.mat([0.6, 0.22, 0.02], K.hazard).box(0.55, 0.86, 0.14, 0.34, 0.2, 0.24, 0.02); k.glow([1, 0.12, 0.05], 5).box(0.55, 1.06, 0.14, 0.06, 0.03, 0.06); });
    sparks.push({ x: G.box.x, y: G.box.y + 1.15, z: G.box.z, s: 0.6, c: [1.6, 0.2, 0.08], k: 1.4 });
    for (const [x, d, r] of [[-0.55, 1.15, 0.1], [0.6, 1.5, 0.9]] as const) { const q = at(x, 0, P.nose + 1.1 + d); k.at(...q, () => { k.mat([0.14, 0.13, 0.12], K.leaf, 4).box(0, 0.42, 0, 0.54, 0.13, 0.52, 0.04); k.box(0, 0.5, 0.26, 0.54, 0.78, 0.13, 0.05); k.mat(steel).box(0, 0, 0, 0.14, 0.42, 0.3, 0.02); }, p.r + r); }
    for (const [i, q] of G.lockers.slice(0, 2).entries()) locker(q, i);
    // A bunk each side, one still made.
    for (const s of [-1, 1]) { const z = lerp(P.nose, P.cut, 0.3), w = Math.min(half(S, z, P.deck + 1, s as 1 | -1), half(S, z, P.deck, s as 1 | -1)) - 0.6, q = at(s * w, 0, z); if (w > 1.3) k.at(...q, () => { k.mat(steel).box(0, 0.35, 0, 0.75, 0.06, 1.9, 0.02); k.mat(L.cloth[s > 0 ? 0 : 1]!, K.leaf); cloth(k, 5, 7, (u, v) => [lerp(-0.36, 0.36, u), 0.43 + 0.1 * Math.sin(u * Math.PI) * (s > 0 ? 1 : 0.6 + 0.6 * Math.sin(v * 11)), lerp(0.93, -0.5, v)]); k.mat([0.5, 0.48, 0.44], K.leaf).box(0, 0.42, -0.75, 0.5, 0.12, 0.32, 0.05); }, p.r); }
    if (P.live) { const q = at(0, 1.9, lerp(P.nose, P.cut, 0.55)); lamps.push({ x: q[0], y: q[1], z: q[2], c: [1, 0.3, 0.14], p: 3, r: 6.5 }); sparks.push({ x: q[0], y: q[1] + 0.15, z: q[2], s: 0.8, c: [1.6, 0.35, 0.12], k: 1.1 }); }
  } else {
    locker(G.lockers[2] ?? G.lockers[1]!, 2);
    // Freight, some of it still strapped.
    for (const q of G.cargo) put(q, () => drawBox(k, 0, 0, 0, 1.18, 0.64, 0.8, rng.pick(L.paint), L, rng.next() * 9));
    // The wall across, with a doorway in it.
    const wl = half(S, P.wall, P.deck + 1.2, -1), wr = half(S, P.wall, P.deck + 1.2, 1), top = skin(S, P.wall, 0.25) - P.deck - 0.2;
    k.mat([0.27, 0.26, 0.245], K.wall, 5); for (const [a, b, y0] of [[-wl, -0.62, 0], [0.62, wr, 0], [-0.62, 0.62, 2.12]] as const) for (const s of [-1, 1]) { const z = P.wall + s * 0.09, q0 = at(a, y0, z), q1 = at(b, y0, z), h = (u: number) => Math.min(top, Math.sqrt(Math.max(0.05, 1 - (u / Math.max(wl, wr) * 0.95) ** 2)) * top), q2 = at(b, Math.max(y0 + 0.1, h(b)), z), q3 = at(a, Math.max(y0 + 0.1, h(a)), z); if (s > 0) k.quad(q0, q1, q2, q3); else k.quad(q1, q0, q3, q2); }
    k.mat([0.5, 0.3, 0.03], K.hazard); for (const s of [-1, 1]) k.bar(at(s * 0.68, 0, P.wall), at(s * 0.68, 2.15, P.wall), 0.14, 0.26); k.bar(at(-0.74, 2.16, P.wall), at(0.74, 2.16, P.wall), 0.26, 0.14);
    // Reactor: a drum, pipes into it, and a ring that ought to be turning.
    put(G.coil, () => {
      k.mat([0.23, 0.23, 0.24], K.metal, 4).lathe([[0, 0], [0.62, 0], [0.62, 0.35], [0.45, 0.45], [0.4, 0.8]], 18, { crease: 0.4 }); k.lathe([[0.4, 1.55], [0.46, 1.8], [0.6, 1.95], [0.6, 2.25], [0, 2.3]], 18, { crease: 0.4 }); k.mat(steel); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; k.rod([Math.cos(a) * 0.5, 0.4, Math.sin(a) * 0.5], [Math.cos(a) * 0.5, 1.9, Math.sin(a) * 0.5], 0.035, 6); }
      if (P.live) k.glow([0.25, 0.75, 1], 2.4); else k.mat([0.1, 0.12, 0.14], K.glass); k.lathe([[0.3, 0.8], [0.3, 1.55]], 16); k.mat(L.trim, K.metal, 1); for (const s of [-1, 1]) k.rod([s * 0.5, 0.2, 0], [s * 1.6, 0.12, 0.6], 0.08, 8);
    });
    if (P.live) { lamps.push({ x: G.coil.x, y: G.coil.y + 1.5, z: G.coil.z, c: [0.3, 0.75, 1], p: 5, r: 7 }); sparks.push({ x: G.coil.x, y: G.coil.y + 1.2, z: G.coil.z, s: 2, c: [0.35, 1, 1.5], k: 1.7 }); const q = at(0, 2.2, (P.cut + P.wall) / 2); lamps.push({ x: q[0], y: q[1], z: q[2], c: [1, 0.3, 0.14], p: 3, r: 7 }); }
  }
  // A plate bent down to the ground wherever one can walk in.
  const plate = (x: number, z: number, turn: number) => { const q = at(x, 0, z); k.at(q[0], 0, q[2], () => { const cs = Math.cos(p.r + turn), sn = Math.sin(p.r + turn); k.mat([0.2, 0.2, 0.205], K.deck, 5); cloth(k, 3, 4, (u, v) => { const a = (u - 0.5) * 2, b = v * 2.1; return [a, Math.max(-9, lerp(q[1] - 0.02, ground(q[0] + cs * a + sn * b, q[2] - sn * a + cs * b) - 0.05, v)) + 0.03 * Math.sin(u * 7), b]; }); }, p.r + turn); };
  plate(0, P.cut + (front ? 0.1 : -0.1), front ? 0 : Math.PI);
  if (!front) plate(P.holeSide * (half(S, P.hole, P.deck, P.holeSide) - 0.1), P.hole, (P.holeSide * Math.PI) / 2);
  // Lit as well as the nearest way out allows.
  const cutAt = at(0, 1, P.cut), holeAt = p === P.rear ? at(P.holeSide * 3, 1, P.hole) : null, sc = -Math.sin(p.r), cc = Math.cos(p.r);
  for (let i = from; i < k.nv; i++) {
    const x = k.pos[i * 3]!, y = k.pos[i * 3 + 1]!, z = k.pos[i * 3 + 2]!, dx = x - p.x, dz = z - p.z, u = cc * dx + sc * dz, v = Math.sin(p.r) * dx + cc * dz + p.zm, hy = y - p.y - p.sx * u - p.sz * (v - p.zm) + P.deck;
    const kind = k.col[i * 4 + 3]!, lining = kind === K.wall && Math.hypot(u, hy) > skin(S, v, Math.atan2(hy, u) / TAU) * 0.8, t = kind === K.lamp || (kind === K.deck && k.lit[i * 4 + 3] === PLATE) ? -1 : tear(f, p, u, hy, v) - (lining ? 0.05 : kind === K.deck ? 0.35 : 0.5);
    const far = Math.min(Math.hypot(x - cutAt[0], z - cutAt[2]), holeAt ? Math.hypot(x - holeAt[0], z - holeAt[2]) : 99), behind = p === P.rear && v > P.wall ? 0.35 : 1;
    torn.set(i, t, P.age === 'burning' ? 0.3 : 0.12, lining ? (P.age === 'old' ? 0.6 : 0.34) : 0, clamp(0.09 + 0.75 * Math.exp(-Math.max(0, far - 0.5) / 2.4) * behind, 0, 0.9));
  }
}

/** Bent plate, a length of frame, a tank: things that came off. */
export function drawDebris(k: Kit, q: WreckPlan['debris'][number], y: number, main: Rgb, L: Look) {
  const r = new Rng(q.seed), s = q.s;
  k.at(q.x, y, q.z, () => {
    k.fine = 2;
    if (q.k < 2) { k.mat(r.chance(0.7) ? main : L.trim, K.hull, r.next() * 9); cloth(k, 7, 5, (u, v) => { const a = (u - 0.5) * 1.5; return [Math.sin(a) * s * 1.2, -0.12 + (1 - Math.cos(a)) * s * 0.9 + 0.09 * Math.sin(u * 9 + v * 5) * s, (v - 0.5) * s * 1.7]; }); }
    else if (q.k === 2) { k.mat([0.17, 0.17, 0.18]); let p: P3 | null = null; for (let i = 0; i <= 8; i++) { const a = (i / 8) * 1.9 + 0.3, w: P3 = [Math.cos(a) * s * 1.5, Math.sin(a) * s * 1.1 - 0.4, 0]; if (p) k.bar(p, w, 0.13); p = w; } }
    else if (q.k === 3) { k.mat(L.paint[1]!, K.metal, 3).at(0, 0.12 * s, 0, () => k.lathe([[0, -s * 0.7], [0.3 * s, -s * 0.6], [0.36 * s, -s * 0.4], [0.36 * s, s * 0.4], [0.3 * s, s * 0.6], [0, s * 0.7]], 14), 0, Math.PI / 2); }
    else { k.mat(main, K.hull, 2).box(0, -0.2, 0, s * 1.5, 0.3 + s * 0.35, s * 0.9, 0.05); k.mat(L.dark); for (let i = 0; i < 4; i++) k.rod([r.range(-0.6, 0.6) * s, 0.2, r.range(-0.3, 0.3) * s], [r.range(-0.8, 0.8) * s, 0.5 + r.next() * s * 0.6, r.range(-0.5, 0.5) * s], 0.03, 5); }
    k.fine = 1;
  }, q.r, q.k < 2 ? q.tilt : q.tilt * 0.4, q.tilt * 0.5);
}

/** Earth thrown up along a line (`flat`: round a ring that ends where it began), drawn with the planet's own ground. Planet axes, from the seat's origin: put it there and do not turn it. */
export function banks(...a: Parameters<typeof heap>): THREE.BufferGeometry { const g = heap(...a); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** The same a few rows at a time, since the ground takes its time to say what colour it is. */
export function* heap(seat: Seat, body: PlanetBody, line: readonly { x: number; z: number; w: number; h: number }[], burnt: number, flat = false): Generator<void, THREE.BufferGeometry> {
  const prof: [number, number][] = flat ? [[-1.5, 0], [-1, 0.55], [-0.7, 0.9], [-0.35, 0.25], [0, 0], [0.35, 0.25], [0.7, 0.9], [1, 0.55], [1.5, 0]] : [[-2.05, -0.12], [-1.6, 0.35], [-1.28, 0.86], [-1.06, 1], [-0.84, 0.62], [-0.5, 0.12], [-0.2, 0.05], [0.2, 0.05], [0.5, 0.12], [0.84, 0.62], [1.06, 1], [1.28, 0.86], [1.6, 0.35], [2.05, -0.12]];
  const m = prof.length, sub = 4, n = (line.length - 1) * sub + 1, cnt = n * m, pos = new Float32Array(cnt * 3), nor = new Int16Array(cnt * 4), col = new Uint8Array(cnt * 4), mat = new Uint8Array(cnt * 4), tile = new Float32Array(cnt * 3), p = new THREE.Vector3(), P: THREE.Vector3[] = [], T = body.terrain!, o = { r: 0, g: 0, b: 0, ao: 1, rock: 0, snow: 0, green: 0, lava: 0 } as never as { r: number; g: number; b: number; rock: number; snow: number };
  const at = (i: number) => { const t = Math.min(line.length - 1.0001, i / sub), a = Math.floor(t), A = line[a]!, B = line[a + 1]!, k = t - a; return { x: lerp(A.x, B.x, k), z: lerp(A.z, B.z, k), w: lerp(A.w, B.w, k), h: lerp(A.h, B.h, k) }; };
  for (let i = 0; i < n; i++) {
    if (i % 9 === 8) yield;
    const c = at(i), d = at(flat && i === n - 1 ? 1 : Math.min(n - 1, i + 1)), e = at(flat && !i ? n - 2 : Math.max(0, i - 1)), tx = d.x - e.x, tz = d.z - e.z, l = Math.hypot(tx, tz) || 1, end = flat ? 1 : Math.min(1, (n - 1 - i) / 6) * Math.min(1, 0.25 + i / 5), bump = flat ? i % (n - 1) : i;
    for (const [j, [u, h]] of prof.entries()) {
      const wig = Math.sin(bump * 1.9 + j * 2.7) * 0.5 + Math.sin(bump * 0.83 + j * 1.3) * 0.5, x = c.x + (tz / l) * u * c.w * (1 + 0.07 * wig), z = c.z - (tx / l) * u * c.w * (1 + 0.07 * wig), y = seat.ground(x, z) + h * c.h * end * (1 + 0.38 * wig * (h > 0.2 ? 1 : 0)) + (h < 0 ? 0 : 0.03);
      const q = seat.global(x, y, z, new THREE.Vector3()), v = i * m + j; P.push(q); for (let a = 0; a < 3; a++) pos[v * 3 + a] = q.getComponent(a) - seat.origin.getComponent(a); for (let a = 0; a < 3; a++) tile[v * 3 + a] = (((q.getComponent(a) % 4096) + 4096) % 4096);
      p.copy(q).normalize(); T.surface(p.x, p.y, p.z, y + seat.h, 0.04 + 0.05 * h, o as never);
      // Fresh earth is darker than what has been lying in the sun, and burnt earth darker still.
      const dark = (h > 0.1 ? 0.72 : 0.85) * (1 - burnt * 0.62 * (1 - Math.min(1, Math.abs(u) / 1.7)) * (flat ? 1 : 1 - i / n)), snow = o.snow * (h > 0.1 ? 0.35 : 0.5);
      for (const [a, s] of [o.r, o.g, o.b].entries()) col[v * 4 + a] = Math.round(Math.sqrt(clamp(s * dark, 0, 1)) * 255);
      col[v * 4 + 3] = Math.round(255 * (h < 0.3 && h > 0 ? 0.8 : 1)); mat[v * 4] = Math.round(clamp(o.rock * 0.5 + (h > 0.5 ? 0.25 : 0), 0, 1) * 255); mat[v * 4 + 1] = Math.round(clamp(snow, 0, 1) * 255); mat[v * 4 + 2] = 0; mat[v * 4 + 3] = 0;
    }
  }
  const N = P.map(() => new THREE.Vector3()), idx: number[] = [], e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + 1, c = a + m + 1, d = a + m; for (const [x, y, z] of [[a, b, c], [a, c, d]] as const) { e1.copy(P[y]!).sub(P[x]!); e2.copy(P[z]!).sub(P[x]!); e1.cross(e2); const out = e1.dot(P[x]!) > 0; if (!out) e1.negate(); for (const q of [x, y, z]) N[q]!.add(e1); idx.push(x, out ? y : z, out ? z : y); } }
  N.forEach((q, i) => { q.normalize(); nor[i * 4] = q.x * 32767; nor[i * 4 + 1] = q.y * 32767; nor[i * 4 + 2] = q.z * 32767; });
  const g = new THREE.BufferGeometry(), c = P[P.length >> 1]!.clone().sub(seat.origin);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4, true)); g.setAttribute('aTile', new THREE.BufferAttribute(tile, 3)); g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(c, 70);
  return g;
}
