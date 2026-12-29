import { TAU, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { NARROW, TALLEST, floorIn, roofIn, type DomePlan, type Link } from '../universe/domeplan';
import { Hulk } from './hulkkit';

/** The station, twice: once from inside, where people hang their coats, and once from outside, where the sea does. Deck metres. */
type P3 = readonly [number, number, number];
export interface DomeLook { wall: Rgb; trim: Rgb; floor: Rgb; soft: Rgb; warm: Rgb; hull: Rgb }
export function domeLook(seed: number): DomeLook {
  const r = new Rng(seed ^ 0xd01), P: DomeLook[] = [
    { wall: [0.46, 0.45, 0.4], trim: [0.5, 0.2, 0.04], floor: [0.13, 0.15, 0.16], soft: [0.42, 0.1, 0.07], warm: [1, 0.8, 0.52], hull: [0.52, 0.42, 0.16] },
    { wall: [0.3, 0.4, 0.4], trim: [0.55, 0.42, 0.1], floor: [0.14, 0.12, 0.1], soft: [0.1, 0.22, 0.34], warm: [1, 0.86, 0.66], hull: [0.48, 0.5, 0.48] },
    { wall: [0.42, 0.34, 0.26], trim: [0.1, 0.24, 0.24], floor: [0.12, 0.13, 0.12], soft: [0.36, 0.26, 0.08], warm: [1, 0.72, 0.42], hull: [0.42, 0.13, 0.08] },
  ];
  return r.pick(P);
}
export interface Ceil { x: number; y: number; z: number; r: number; p: number; room: number; c: Rgb }
export interface Stuff { x: number; z: number; r: number; /** Top, metres over that room's floor. */ h: number }
export interface Inside { hulk: Hulk; leaf: Hulk; ports: { x: number; y: number; z: number; r: number; s: number }[]; lamps: Ceil[]; stuff: Stuff[]; /** Where somebody may stand about, and look. */ posts: { room: number; x: number; z: number; r: number; pose: 'stand' | 'sit' | 'work' }[]; pump: P3; desk: P3 }

const linksOf = (p: DomePlan, i: number) => p.links.filter((l) => l.a === i || l.b === i), away = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** Which way a room's doors are from the middle of it. */
export const doorsOf = (p: DomePlan, i: number) => linksOf(p, i).map((l) => { const q = p.rooms[i]!, o = p.rooms[l.a === i ? l.b : l.a]!; return Math.atan2(o.z - q.z, o.x - q.x); });

export function drawInside(p: DomePlan, L: DomeLook, seed: number): Inside {
  const h = new Hulk(), r = new Rng(hash32(seed, 0x1d)), ports: Inside['ports'] = [], lamps: Ceil[] = [], stuff: Stuff[] = [], posts: Inside['posts'] = [], dark: Rgb = [L.wall[0] * 0.4, L.wall[1] * 0.4, L.wall[2] * 0.42], steel: Rgb = [0.3, 0.31, 0.32], ok = p.mood === 'kept'; let pump: P3 = [0, 0, 0], desk: P3 = [0, 0, 0];
  p.rooms.forEach((q, i) => {
    const doors = doorsOf(p, i), half = Math.asin((NARROW + 0.02) / q.r), hall = i === 1, side = hall ? 2.6 : q.h, top = TALLEST;
    h.at(q.x, q.y, q.z, () => {
      // Floor: plates, a mat in the middle, and a hole if it is that room.
      h.mat('paint', L.floor); if (i === 0) { h.lathe([[p.pool.r, 0], [3.4, 0], [q.r, 0]], 48); h.mat('clean', L.trim).lathe([[p.pool.r, -0.02], [p.pool.r, 0.16], [p.pool.r + 0.24, 0.16], [p.pool.r + 0.24, 0]], 40); h.mat('paint', steel).lathe([[p.pool.r, 0.02], [p.pool.r, -1.9]], 32); h.mat('clean', steel); for (const s of [-1, 1]) h.rod([s * 0.3, -1.6, -p.pool.r + 0.06], [s * 0.3, 0.95, -p.pool.r - 0.16], 0.03); for (let k = 0; k < 7; k++) h.rod([-0.3, -1.4 + k * 0.32, -p.pool.r + 0.08], [0.3, -1.4 + k * 0.32, -p.pool.r + 0.08], 0.02); }
      else { h.lathe([[0.001, 0], [q.r * 0.5, 0], [q.r, 0]], 48); if (hall) { h.mat('cloth', L.soft).lathe([[0.001, 0.02], [3, 0.02]], 40); h.mat('clean', L.trim).lathe([[3, 0], [3, 0.03], [3.12, 0.03], [3.12, 0]], 40); } }
      // Walls, between the doors, and over them.
      const cuts = doors.flatMap((d) => [d - half, d + half]), N = 60, gapped = (a: number) => doors.some((d) => away(a, d) < half), arcs: [number, number, number][] = []; const all = [...Array.from({ length: N }, (_, k) => (k / N) * TAU), ...cuts.map((c) => ((c % TAU) + TAU) % TAU)].sort((a, b) => a - b); all.forEach((a, k) => { const b = k + 1 < all.length ? all[k + 1]! : all[0]! + TAU; if (b - a > 1e-4) arcs.push([a, b, gapped((a + b) / 2) ? top : 0]); });
      const R = q.r, at = (a: number, y: number, rr = R): P3 => [Math.cos(a) * rr, y, Math.sin(a) * rr];
      for (const [a, b, lo] of arcs) { if (lo < side) { if (!lo) { h.mat('paint', dark).quad(at(a, 0), at(b, 0), at(b, 0.95), at(a, 0.95)); h.mat('clean', L.trim).quad(at(a, 0.95, R - 0.03), at(b, 0.95, R - 0.03), at(b, 1.05, R - 0.03), at(a, 1.05, R - 0.03)); h.mat('paint', L.wall).quad(at(a, 1.05), at(b, 1.05), at(b, side), at(a, side)); } else h.mat('paint', L.wall).quad(at(a, lo), at(b, lo), at(b, side), at(a, side)); } }
      if (hall) {
        // Ribs. What is between them is glass, and what is behind that is the point of the place.
        h.mat('clean', steel).lathe([[R, side - 0.1], [R - 0.22, side - 0.1], [R - 0.22, side + 0.14], [R, side + 0.14]], 60); const dome = (f: number): [number, number] => [R * Math.cos(f * 1.36), side + (q.h - 2.6) * Math.sin(f * 1.5708) * 1.0];
        for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; for (let j = 0; j < 8; j++) { const [r0, y0] = dome(j / 8), [r1, y1] = dome((j + 1) / 8); h.mat('clean', k % 3 ? steel : L.trim).bar(at(a, y0, r0), at(a, y1, r1), 0.09, 0.16); } }
        for (const f of [0.33, 0.66, 1]) { const [rr, y] = dome(f); h.mat('clean', steel).lathe([[rr - 0.05, y - 0.05], [rr + 0.05, y - 0.05], [rr + 0.05, y + 0.05], [rr - 0.05, y + 0.05], [rr - 0.05, y - 0.05]], 48); }
      } else {
        h.mat('paint', L.wall).lathe([[R, side], [R * 0.72, side + 0.001], [0.001, side + 0.002]], 48); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI; h.mat('paint', dark).bar(at(a, side - 0.1, R - 0.05), at(a + Math.PI, side - 0.1, R - 0.05), 0.1, 0.18); }
      }
      // Pipes, because water is what it is all about.
      h.mat('paint', steel); for (const [y, w] of [[side - 0.34, 0.055], [side - 0.5, 0.035]] as const) for (const [a, b, lo] of arcs) if (lo < side && y > (lo || 0) + 0.1) h.bar(at(a, y, R - 0.12), at(b + 0.005, y, R - 0.12), w * 2);
      if (hall) for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.26; h.mat(ok ? 'lamp' : 'clean', ok ? L.warm : steel).at(...at(a, 2.36, R - 0.16), () => h.box(0, 0, 0, 0.12, 0.1, 0.7), -a); }
      else { h.mat('clean', steel).lathe([[0.42, side - 0.12], [0.42, side]], 20); h.mat(ok ? 'lamp' : 'clean', ok ? L.warm : dark).lathe([[0.001, side - 0.14], [0.36, side - 0.12]], 20); }
    });
    lamps.push({ x: q.x, y: q.y + (hall ? 3.4 : side - 0.45), z: q.z, r: hall ? 15 : 8.5, p: hall ? 9 : 6, room: i, c: L.warm });
    // Round windows where there is nothing in the way, and furniture under them.
    const taken = [...doors, ...p.spots.filter((s) => s.room === i).map((s) => Math.atan2(s.z - q.z, s.x - q.x))];
    for (let k = 0; k < (hall ? 0 : 16); k++) { const a = (k / 16) * TAU + 0.1; if (doors.some((d) => away(a, d) < half + 0.28) || k % 2) continue; const x = q.x + Math.cos(a) * (q.r - 0.04), z = q.z + Math.sin(a) * (q.r - 0.04), y = q.y + (i ? 1.72 : 1.8), t = -Math.PI / 2 - a; if (p.spots.some((s) => s.room === i && s.k !== 'crate' && s.k !== 'cell' && Math.hypot(s.x - x, s.z - z) < 1.5)) continue; ports.push({ x, y, z, r: t, s: 0.42 }); h.at(x, y, z, () => { h.mat('brass', [0.4, 0.27, 0.1]).at(0, 0, 0, () => h.lathe([[0.42, 0], [0.42, 0.1], [0.56, 0.08], [0.58, 0]], 24), 0, Math.PI / 2); for (let b = 0; b < 8; b++) { const c = (b / 8) * TAU; h.ball(Math.cos(c) * 0.5, Math.sin(c) * 0.5, 0.09, 0.025, 6); } }, t); }
    const put = (a: number, d: number, rr: number, hh: number, fn: () => void) => { const x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d; h.at(x, q.y, z, fn, -Math.PI / 2 - a); stuff.push({ x, z, r: rr, h: hh }); }, free = (w: number, d = q.r - 0.7) => { for (let t = 0; t < 40; t++) { const a = r.range(0, TAU); if (taken.every((b) => away(a, b) > w)) { taken.push(a); void d; return a; } } return null; };
    if (hall) {
      // Somewhere to sit and be looked at by fish.
      h.at(q.x, q.y, q.z, () => { h.mat('timber', [0.3, 0.17, 0.08]).lathe([[0.001, 0.74], [0.86, 0.74], [0.86, 0.69], [0.2, 0.66]], 28); h.mat('clean', steel).lathe([[0.1, 0], [0.1, 0.68]], 12); h.mat('clean', steel).lathe([[0.42, 0.02], [0.4, 0.06], [0.1, 0.1]], 16); h.mat('clean', [0.7, 0.68, 0.6]); for (let k = 0; k < 3; k++) h.at(Math.cos(k * 2.1) * 0.5, 0.74, Math.sin(k * 2.1) * 0.5, () => h.lathe([[0.001, 0.01], [0.035, 0.01], [0.045, 0.1], [0.038, 0.1]], 10)); }); stuff.push({ x: q.x, z: q.z, r: 0.9, h: 0.78 });
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.52, x = q.x + Math.cos(a) * 6.3, z = q.z + Math.sin(a) * 6.3; h.at(x, q.y, z, () => { h.mat('paint', dark).box(0, 0, 0, 2.2, 0.5, 0.7); h.mat('clean', [0.05, 0.03, 0.02]).box(0, 0.46, 0, 2.06, 0.06, 0.56); }, -Math.PI / 2 - a); stuff.push({ x: x - Math.sin(a) * 0.6, z: z + Math.cos(a) * 0.6, r: 0.55, h: 0.55 }, { x: x + Math.sin(a) * 0.6, z: z - Math.cos(a) * 0.6, r: 0.55, h: 0.55 }); }
      for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.35; h.at(q.x + Math.cos(a) * 1.35, q.y, q.z + Math.sin(a) * 1.35, () => { h.mat('cloth', L.soft).lathe([[0.001, 0.48], [0.22, 0.48], [0.24, 0.42]], 14); h.mat('clean', steel).lathe([[0.04, 0], [0.04, 0.44]], 8); }); }
      posts.push({ room: 1, x: q.x + 2.2, z: q.z + 1.6, r: Math.atan2(-2.2, -1.6), pose: 'stand' });
    }
    if (q.k === 'pool') { for (const a of [Math.PI * 0.5, Math.PI * 0.82, Math.PI * 0.18]) { if (taken.some((b) => away(a, b) < 0.6)) continue; put(a, q.r - 0.45, 0.5, 1.9, () => { h.mat('paint', L.trim).box(0, 0, 0, 0.9, 1.9, 0.5); h.mat('clean', [0.03, 0.03, 0.03]).box(0, 1.2, 0.26, 0.5, 0.4, 0.02); for (const s of [-1, 1]) h.mat('brass', [0.45, 0.3, 0.1]).rod([s * 0.2, 0.15, 0.36], [s * 0.2, 1, 0.36], 0.11, 0.11, 12); }); } }
    if (q.k === 'quarters') for (let k = 0; k < 2; k++) { const a = free(0.62); if (a === null) continue; put(a, q.r - 0.62, 0.95, 2, () => { for (const y of [0.35, 1.35]) { h.mat('timber', [0.26, 0.15, 0.07]).box(0, y, 0, 2, 0.12, 0.85); h.mat('cloth', k ? L.soft : [0.36, 0.34, 0.3]).box(0, y + 0.12, 0, 1.9, 0.13, 0.78); h.mat('cloth', [0.6, 0.58, 0.52]).box(-0.7, y + 0.25, 0, 0.4, 0.1, 0.6); } h.mat('clean', steel); for (const s of [-1, 1]) for (const u of [-1, 1]) h.rod([s * 0.98, 0, u * 0.4], [s * 0.98, 1.95, u * 0.4], 0.03); }); }
    if (q.k === 'lab') for (let k = 0; k < 3; k++) { const a = free(0.5); if (a === null) continue; put(a, q.r - 0.6, 0.6, 1.9, () => { h.mat('paint', steel).lathe([[0.001, 0.45], [0.5, 0.45], [0.55, 0]], 18); h.mat('lamp', ok ? [0.03, 0.14, 0.115] : [0.01, 0.05, 0.045]).lathe([[0.42, 0.45], [0.42, 1.7]], 18); h.mat('paint', steel).lathe([[0.5, 1.7], [0.5, 1.85], [0.001, 1.9]], 18); h.mat('clean', [0.02, 0.05, 0.04]); for (let j = 0; j < 5; j++) h.rod([Math.cos(j * 1.3) * 0.2, 0.5, Math.sin(j * 1.3) * 0.2 + 0.24], [Math.cos(j * 1.3) * 0.12, 1.2 + j * 0.06, Math.sin(j) * 0.1 + 0.36], 0.025, 0.008, 5); }); }
    if (q.k === 'store') { const a = free(0.6); if (a !== null) put(a, q.r - 0.5, 0.7, 2, () => { h.mat('clean', steel); for (const s of [-1, 1]) h.box(s * 0.75, 0, 0, 0.06, 2, 0.45); for (const y of [0.3, 0.9, 1.5]) { h.mat('timber', [0.24, 0.15, 0.08]).box(0, y, 0, 1.5, 0.05, 0.45); for (let j = 0; j < 4; j++) if (r.chance(0.75)) { h.mat('clean', r.pick([L.trim, L.soft, [0.5, 0.48, 0.4], [0.1, 0.2, 0.14]] as Rgb[])).box(-0.54 + j * 0.36, y + 0.05, 0, 0.26, r.range(0.18, 0.36), 0.28); } } }); }
  });
  // Ways between.
  p.links.forEach((l) => {
    const A = p.rooms[l.a]!, B = p.rooms[l.b]!, L0 = Math.hypot(B.x - A.x, B.z - A.z), ux = (B.x - A.x) / L0, uz = (B.z - A.z) / L0, w = NARROW, u0 = Math.sqrt(A.r * A.r - w * w), u1 = L0 - Math.sqrt(B.r * B.r - w * w), n = l.door ? 2 : 14, P = (f: number, s: number, up: number): P3 => { const u = u0 + (u1 - u0) * f, x = A.x + ux * u, z = A.z + uz * u; return [x - uz * s * w, floorIn(p, x, z) + up, z + ux * s * w]; };
    for (let k = 0; k < n; k++) { const f = k / n, g = (k + 1) / n; h.mat('paint', L.floor).quad(P(f, -1, 0), P(f, 1, 0), P(g, 1, 0), P(g, -1, 0)); for (const s of [-1, 1]) { h.mat('paint', dark).quad(P(f, s, 0), P(g, s, 0), P(g, s, 0.95), P(f, s, 0.95)); h.mat('paint', L.wall).quad(P(f, s, 0.95), P(g, s, 0.95), P(g, s, TALLEST), P(f, s, TALLEST)); } h.mat('paint', L.wall).quad(P(f, 1, TALLEST), P(f, -1, TALLEST), P(g, -1, TALLEST), P(g, 1, TALLEST)); if (!l.door) h.mat('clean', L.trim).bar(P(f + 0.5 / n, -0.98, 0.02), P(f + 0.5 / n, 0.98, 0.02), 0.05, 0.05); }
    if (l.door) h.at(l.dx, floorIn(p, l.dx, l.dz), l.dz, () => { h.mat('clean', L.trim); for (const s of [-1, 1]) h.box(s * (w - 0.04), 0, 0, 0.16, TALLEST, 0.5); h.box(0, TALLEST - 0.1, 0, w * 2, 0.12, 0.5); h.box(0, -0.02, 0, w * 2, 0.05, 0.5); }, l.dr);
    lamps.push({ x: l.dx, y: roofIn(p, l.dx, l.dz) - 0.35, z: l.dz, r: 6, p: 4, room: l.door ? l.b : 0, c: L.warm });
  });
  // What there is to use.
  for (const s of p.spots) h.at(s.x, s.y, s.z, () => {
    const solid = (rr: number, hh: number) => stuff.push({ x: s.x, z: s.z, r: rr, h: hh });
    if (s.k === 'pump') { pump = [s.x, s.y, s.z]; solid(1, 2); h.mat('paint', [0.1, 0.2, 0.16]).box(0, 0, 0, 1.9, 0.24, 1.2); h.at(0, 0.85, -0.1, () => h.lathe([[0.001, -0.8], [0.46, -0.78], [0.5, -0.5], [0.5, 0.3], [0.4, 0.42], [0.001, 0.44]], 22), 0, 0, Math.PI / 2); h.mat('brass', [0.45, 0.3, 0.1]).at(0.55, 0.85, -0.1, () => h.lathe([[0.001, -0.14], [0.62, -0.12], [0.62, 0.12], [0.001, 0.14]], 26), 0, 0, Math.PI / 2); h.mat('rust', [0.3, 0.14, 0.06]).rod([0.55, 1.3, -0.1], [0.55, 2.7, -0.1], 0.13); h.rod([-0.7, 0.85, -0.1], [-0.7, 2.7, -0.4], 0.13); h.mat('paint', L.trim).box(-0.35, 0.24, 0.55, 0.7, 0.95, 0.24); h.mat('clean', [0.8, 0.78, 0.7]).at(-0.35, 0.95, 0.68, () => h.lathe([[0.001, 0.01], [0.14, 0.01], [0.15, 0]], 18), 0, Math.PI / 2); h.mat('clean', [0.6, 0.05, 0.03]).box(-0.35, 0.5, 0.68, 0.12, 0.2, 0.08); }
    if (s.k === 'console') { desk = [s.x, s.y, s.z]; solid(0.9, 1.1); h.mat('paint', steel).box(0, 0, 0, 2.3, 0.75, 0.7); h.at(0, 0.75, 0.05, () => { h.mat('paint', dark).box(0, 0, 0, 2.3, 0.1, 0.8); h.mat('clean', [0.08, 0.09, 0.1]); for (let j = 0; j < 14; j++) h.mat('clean', r.pick([[0.5, 0.06, 0.04], [0.5, 0.4, 0.06], [0.1, 0.3, 0.12], [0.4, 0.4, 0.38]] as Rgb[])).box(-1 + j * 0.15, 0.09, 0.18 + 0.1 * (j % 2), 0.07, 0.04, 0.06); }, 0, 0.12); for (const x of [-0.72, 0, 0.72]) h.at(x, 0.98, -0.18, () => { h.mat('clean', [0.06, 0.06, 0.065]).box(0, 0, 0, 0.66, 0.5, 0.12); h.mat('lamp', ok ? (x ? [0.02, 0.12, 0.1] : [0.16, 0.1, 0.025]) : [0.004, 0.008, 0.008]).box(0, 0.05, 0.065, 0.56, 0.38, 0.01); }, 0, -0.12); posts.push({ room: s.room, x: s.x + Math.sin(s.r) * 1.25, z: s.z + Math.cos(s.r) * 1.25, r: s.r + Math.PI, pose: 'work' }); }
    if (s.k === 'locker') { solid(0.5, 1.9); for (const x of [-0.27, 0.27]) { h.mat('paint', L.trim).box(x, 0, -0.05, 0.5, 1.85, 0.5); h.mat('clean', [0.02, 0.02, 0.02]); for (let j = 0; j < 3; j++) h.box(x, 1.45 + j * 0.08, 0.205, 0.28, 0.03, 0.02); h.mat('brass', [0.45, 0.3, 0.1]).box(x + 0.17, 0.95, 0.215, 0.03, 0.14, 0.03); } }
    if (s.k === 'crate') { solid(0.55, 0.85); h.mat('timber', [0.34, 0.2, 0.1]).box(0, 0, 0, 1, 0.75, 0.75); h.mat('clean', steel); for (const x of [-0.42, 0.42]) h.box(x, -0.005, 0, 0.07, 0.77, 0.78); }
    if (s.k === 'hoard') { solid(0.9, 1.6); h.mat('paint', [0.06, 0.065, 0.07]).box(0, 0, 0, 1.5, 1.6, 1); h.mat('brass', [0.45, 0.3, 0.1]).at(0, 0.85, 0.51, () => { h.lathe([[0.001, 0.05], [0.12, 0.05], [0.14, 0]], 14); for (let j = 0; j < 5; j++) h.rod([0, 0.06, 0], [Math.cos(j * 1.257) * 0.3, 0.06, Math.sin(j * 1.257) * 0.3], 0.02); }, 0, Math.PI / 2); }
    if (s.k === 'cell') { solid(0.4, 1); h.mat('paint', steel).box(0, 0, 0, 0.9, 0.8, 0.6); h.mat('clean', [0.04, 0.04, 0.045]).box(0, 0.8, 0, 0.6, 0.03, 0.4); }
    if (s.k === 'plates') { solid(0.45, 0.4); h.mat('clean', steel).box(0, 0, 0, 1, 0.12, 0.7); }
    if (s.k === 'logs') { solid(0.5, 0.8); h.mat('timber', [0.28, 0.16, 0.08]).box(0, 0.7, 0, 1.1, 0.06, 0.6); for (const x of [-0.45, 0.45]) h.box(x, 0, 0, 0.07, 0.7, 0.5); h.mat('cloth', [0.16, 0.05, 0.04]).box(0, 0.76, 0.03, 0.34, 0.05, 0.26); h.mat('cloth', [0.7, 0.66, 0.55]).box(0.36, 0.76, 0.05, 0.24, 0.01, 0.32); }
  }, s.r);
  // One leaf does for every door: hung at its sill, the wheel on both sides.
  const leaf = new Hulk(); leaf.mat('paint', L.trim).box(0, 0, 0, NARROW * 2 - 0.1, TALLEST - 0.1, 0.12); leaf.mat('clean', steel); for (const y of [0.25, 1.2, 2.1]) leaf.box(0, y, 0, NARROW * 2 - 0.14, 0.1, 0.17); for (const s of [-1, 1]) leaf.mat('brass', [0.45, 0.3, 0.1]).at(0, 1.25, s * 0.14, () => { leaf.lathe([[0.27, -0.02], [0.33, -0.02], [0.33, 0.02], [0.27, 0.02], [0.27, -0.02]], 20); for (let j = 0; j < 4; j++) leaf.rod([0, 0, 0], [Math.cos(j * 1.571) * 0.3, 0, Math.sin(j * 1.571) * 0.3], 0.018); }, 0, Math.PI / 2);
  return { hulk: h, leaf, ports, lamps, stuff, posts, pump, desk };
}

/** The outside of it, standing on its legs. `bed` says where the sand is. Without `hall`, only what can be seen from in the hall. */
export function drawOutside(p: DomePlan, L: DomeLook, bed: (x: number, z: number) => number, o: { hall: boolean; lit: boolean }): Hulk {
  const h = new Hulk(), steel: Rgb = [0.3, 0.31, 0.32], pane: Rgb = o.lit ? [L.warm[0] * 0.5, L.warm[1] * 0.42, L.warm[2] * 0.3] : [0.01, 0.022, 0.026];
  p.rooms.forEach((q, i) => {
    if (i === 1 && !o.hall) return; const R = q.r + 0.32, side = i === 1 ? 2.75 : q.h + 0.1, at = (a: number, y: number, rr = R): P3 => [Math.cos(a) * rr, y, Math.sin(a) * rr];
    h.at(q.x, q.y, q.z, () => {
      h.mat('paint', L.hull).lathe(o.hall ? [[R - 0.5, -0.75], [R, -0.35], [R, side]] : [[R, TALLEST + 0.15], [R, side]], 40); h.mat('clean', L.trim).lathe([[R + 0.05, side - 0.35], [R + 0.05, side - 0.05]], 40);
      if (!o.hall) { /* Nobody sees under it from in there. */ } else if (i === 0) h.mat('paint', steel).lathe([[R - 0.5, -0.75], [p.pool.r + 0.2, -0.75], [p.pool.r + 0.2, -1.5], [p.pool.r, -1.5], [p.pool.r, -0.3]], 32); else h.mat('paint', steel).lathe([[0.001, -0.8], [R - 0.5, -0.75]], 32);
      const cap = i === 1 ? 3.95 : 1.25, dome = (f: number): [number, number] => [Math.max(0.001, R * Math.cos(f * 1.5708)), side + cap * Math.sin(f * 1.5708)];
      if (i === 1) { h.mat('lamp', pane).lathe(Array.from({ length: 9 }, (_, j) => dome(j / 8)), 48); for (let k = 0; k < 12; k++) for (let j = 0; j < 8; j++) { const a = (k / 12) * TAU, [r0, y0] = dome(j / 8), [r1, y1] = dome((j + 1) / 8); h.mat('paint', steel).bar(at(a, y0, r0 + 0.03), at(a, y1, r1 + 0.03), 0.16, 0.16); } for (const f of [0.3, 0.6, 0.85]) { const [rr, y] = dome(f); h.mat('paint', steel).lathe([[rr - 0.02, y - 0.1], [rr + 0.1, y - 0.06], [rr + 0.06, y + 0.1], [rr - 0.1, y + 0.08]], 48); } }
      else { h.mat('paint', L.hull).lathe(Array.from({ length: 6 }, (_, j) => dome(j / 5)), 40); for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + 0.1; if (!o.hall || doorsOf(p, i).some((d) => away(a, d) < 0.55)) continue; h.at(...at(a, 1.7, R + 0.01), () => { h.mat('brass', [0.4, 0.27, 0.1]).lathe([[0.42, 0], [0.44, 0.12], [0.6, 0.08], [0.6, 0]], 20); h.mat('lamp', pane).lathe([[0.001, 0.05], [0.43, 0.04]], 20); }, -a + Math.PI / 2, Math.PI / 2); } h.mat('paint', steel).lathe([[0.3, side + cap - 0.1], [0.3, side + cap + 0.5], [0.45, side + cap + 0.55], [0.001, side + cap + 0.75]], 14); }
      if (o.hall) for (let k = 0; k < (i === 1 ? 6 : 4); k++) { const a = ((k + 0.5) / (i === 1 ? 6 : 4)) * TAU + q.a, d = R - 0.7, x = Math.cos(a) * d, z = Math.sin(a) * d, y = bed(q.x + x * 1.25, q.z + z * 1.25) - q.y; h.mat('rust', [0.3, 0.15, 0.07]).rod([x, -0.6, z], [x * 1.25, y - 0.4, z * 1.25], 0.2, 0.24, 10); h.mat('paint', steel).at(x * 1.25, y, z * 1.25, () => h.lathe([[0.9, -0.3], [0.85, 0.12], [0.25, 0.3]], 14)); }
    });
  });
  p.links.forEach((l: Link) => {
    const A = p.rooms[l.a]!, B = p.rooms[l.b]!, d = Math.hypot(B.x - A.x, B.z - A.z), ux = (B.x - A.x) / d, uz = (B.z - A.z) / d, e0 = o.hall ? -0.2 : 0.36, w = o.hall ? 1.62 : 1.86, a: P3 = [A.x + ux * (A.r + e0), A.y + 1.2, A.z + uz * (A.r + e0)], b: P3 = [B.x - ux * (B.r + e0), B.y + 1.2, B.z - uz * (B.r + e0)]; if (!o.hall && l.a !== 1 && l.b !== 1) return;
    h.mat('paint', L.hull).rod(a, b, w, w, 20, false); h.mat('paint', steel); const n = 3; for (let k = 0; k <= n; k++) { const f = 0.12 + (0.76 * k) / n, c: P3 = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f], e: P3 = [c[0] + ux * 0.16, c[1], c[2] + uz * 0.16]; h.toward(c, e, (len) => h.lathe([[w, 0], [w + 0.14, 0], [w + 0.14, len], [w, len]], 20)); }
  });
  return h;
}

