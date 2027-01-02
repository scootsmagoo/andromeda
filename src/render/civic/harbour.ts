import type { Rgb } from '../../core/math';
import { hash32 } from '../../core/rng';
import { BOX, docks, exchange, type Slot } from '../../universe/civic/harbour';
import type { Live, Lump } from '../../game/towns/civic-live/stand';
import { Mat } from '../streetkit';
import { WARN, LAMP, ease, gantry, hammerhead, type Gantry } from './cranes';
import { arch, blend, dim, type P3, type Piece, type Stand } from './kit';

/** What freight comes in: the town's own colours, and everybody else's. */
const paints = (s: Stand): Rgb[] => [...s.look.cloth.map((c) => dim(c, 0.62)), [0.34, 0.08, 0.05], [0.06, 0.17, 0.3], [0.5, 0.26, 0.05], [0.09, 0.23, 0.17], [0.42, 0.42, 0.4]];

function* stacks(s: Stand, slots: readonly Slot[]) {
  const all = paints(s), r = s.rng(31);
  for (let i = 0; i < slots.length; i += 6) {
    const p = s.piece();
    for (const q of slots.slice(i, i + 6)) for (let k = 0; k < q.n; k++) for (const e of [-1, 1]) {
      if (k === q.n - 1 && k && r.chance(0.18)) continue;
      const c = r.pick(all), y = k * BOX.h, z = q.z + e * (BOX.w + 0.09);
      // Long ones, and pairs of short ones end to end.
      if (r.chance(0.7)) p.container(q.x, y, z, BOX.l, 0, c); else { p.container(q.x - 3.08, y, z, 3, 0, c); p.container(q.x + 3.08, y, z, 3, 0, r.pick(all)); }
    }
    p.done(); yield;
  }
}

/** One box each, for ever carried from the top of one stack to the top of another. */
function haul(s: Stand, slots: readonly Slot[], n: number, beat: number, phase: number, h: number) {
  const list = slots.filter((q) => q.n > 0 && q.n * BOX.h + 7 < h), box = s.frame(), p = s.piece(box, 20), all = paints(s); p.container(0, 0, 0, BOX.l, 0, all[hash32(s.o.key, n) % all.length]!); p.done();
  // Which side of a stack has room on top is the same every time.
  const at = (k: number): P3 => { const i = hash32(s.o.key, n, k, 5), q = list[i % Math.max(1, list.length)]; return q ? [q.x, q.n * BOX.h, q.z + ((i >>> 9) & 1 ? 1 : -1) * (BOX.w + 0.09)] : [0, 0, 0]; };
  return (time: number, move: (x: number, y: number, z: number) => void) => {
    const u = time / beat + phase, k = Math.floor(u), t = u - k, a = at(k), b = at(k + 1), up = Math.max(a[1], b[1], h - 8), go = ease((t - 0.2) / 0.45), y = t < 0.2 ? a[1] + (up - a[1]) * ease(t / 0.18) : t < 0.65 ? up : up + (b[1] - up) * ease((t - 0.65) / 0.2), x = a[0] + (b[0] - a[0]) * go, z = a[2] + (b[2] - a[2]) * ease((t - 0.24) / 0.38);
    box.position.set(x, y, z); move(x, y, z);
  };
}

/** Comes down out of the sky with a hold full of boxes, waits over the yard, and leaves again. */
function lighter(s: Stand, x: number, z: number, y: number) {
  const f = s.frame(x, y, z), p = s.piece(f, 40), P = s.pal, r = s.rng(8), all = paints(s);
  p.use(Mat.Plate, dim(P.trim, 0.8), P.metal, 2.4); p.loft([{ x: -25, w: 3, h: 1.6, y: 5.4, sq: 5 }, { x: -20, w: 6.4, h: 2.6, y: 5.2, sq: 5 }, { x: -12, w: 7.4, h: 2.8, y: 5, sq: 6 }, { x: 14, w: 7.4, h: 2.8, y: 5, sq: 6 }, { x: 21, w: 5.4, h: 2.6, y: 5, sq: 4 }, { x: 27, w: 1.4, h: 0.9, y: 4.4, sq: 3 }], 20);
  p.use(Mat.Glaze, P.glass, P.dark, 1.2); p.loft([{ x: 14, w: 3.4, h: 1.6, y: 8 }, { x: 19, w: 3, h: 1.7, y: 7.6 }, { x: 24, w: 1, h: 0.6, y: 6.4 }], 12);
  for (let i = -1; i <= 1; i++) for (const e of [-1, 0, 1]) p.container(i * 12.4, 0.0, e * 2.6, BOX.l, 0, r.pick(all), false);
  for (const i of [-1, 1]) for (const e of [-1, 1]) { p.use(Mat.Metal, P.metal); p.lathe(i * 15 - 2, 3.4, e * 9.6, [[1.9, 0], [2.5, 0.7], [2.5, 2.6], [1.8, 3.4], [0.02, 3.6]], 14); p.beam([i * 15 - 2, 5.2, e * 6], [i * 15 - 2, 5.2, e * 8.4], 1.6, 0.9); p.use(Mat.Lamp, P.glow, P.glow, 8); p.lathe(i * 15 - 2, 3.45, e * 9.6, [[0.02, 0], [1.75, 0.02]], 12); }
  p.use(Mat.Lamp, WARN, WARN, 9); p.g.bulb(-24, 7.4, 0, 0.5); p.use(Mat.Lamp, [0.1, 1, 0.3], [0.1, 1, 0.3], 7); p.g.bulb(0, 5, 7.9, 0.4); p.use(Mat.Lamp, WARN, WARN, 7); p.g.bulb(0, 5, -7.9, 0.4); p.done();
  return (time: number) => { const T = 150, t = (time + (s.o.key % T)) % T, d = t < 34 ? 1 - ease(t / 34) : t < 112 ? 0 : ease((t - 112) / 38), out = t < 60 ? 1 : -1; f.visible = d < 0.995; f.position.set(x + out * d * 420, y + Math.sin(time * 0.6) * 0.5 + d * d * 260, z - d * 160); f.rotation.z = out * d * 0.12; };
}

function* great(s: Stand): Generator<void, Live> {
  const E = exchange(s.o), { hall: h, tower: w } = E, P = s.pal, st = s.style, solid: Lump[] = [], z = h.z, foot = h.t + 1.6;
  const p = s.piece();
  // The great room: glass on ribs, from one end of the house to the other.
  const wide = h.hz - 0.6, rise = st === 'clean' ? 7 : 10.5, curve = arch(wide, rise, 16, st === 'organic' ? 0.55 : st === 'patched' ? 0.15 : 0);
  if (st === 'patched') p.use(Mat.Plate, dim(P.paint2, 0.9), P.roof, 2.2); else p.use(Mat.Glaze, P.glass, st === 'brass' ? P.roof2 : P.trim, 2.1);
  p.along(curve, h.x - h.hx, h.x + h.hx, z, false, foot); for (const e of [-1, 1]) { p.gable(curve, h.x + e * h.hx, z, false, foot, e); }
  yield;
  const ribs = Math.round(h.hx / 5.5); p.use(st === 'brass' || st === 'patched' ? Mat.Metal : Mat.Plain, st === 'brass' ? P.roof : st === 'patched' ? P.metal : P.trim);
  for (let i = -ribs; i <= ribs; i++) { const x = h.x + (i / ribs) * h.hx; for (let j = 1; j < curve.length; j++) { const a = curve[j - 1]!, b = curve[j]!; p.beam([x, foot + a[1] + 0.15, z + a[0]], [x, foot + b[1] + 0.15, z + b[0]], 0.5, 0.5); } }
  p.box(h.x, foot + rise + 0.5, z, h.hx + 0.6, 0.5, 1.1);
  for (let i = -4; i <= 4; i++) { p.use(Mat.Metal, P.metal); p.lathe(h.x + (i / 4.4) * h.hx, foot + rise + 0.9, z, [[0.7, 0], [0.5, 0.5], [0.12, 0.8], [0.35, 1.3], [0, 2.6]], 8); }
  yield;
  // Over the door: a fan of glass, the town's own arms, and what the port is called to strangers.
  const fz = z + h.hz + 1.5, fan = arch(5.6, 5.6, 14); p.use(Mat.Glaze, P.glow, P.dark, 1); p.gable(fan, fz - 0.4, h.x, true, 5, 1); p.use(Mat.Plain, P.trim);
  for (let j = 1; j < fan.length; j++) p.beam([h.x + fan[j - 1]![0], 5 + fan[j - 1]![1], fz], [h.x + fan[j]![0], 5 + fan[j]![1], fz], 0.7, 0.9);
  for (let i = 1; i < 6; i++) { const a = (i / 6) * Math.PI; p.use(Mat.Metal, P.metal); p.rod([h.x, 5, fz - 0.2], [h.x + Math.cos(a) * 5.6, 5 + Math.sin(a) * 5.6, fz - 0.2], 0.09, 4); }
  p.use(Mat.Glaze, P.glow, P.dark, 0.9); p.box(h.x, 2.6, fz - 0.9, 5.4, 2.4, 0.3); p.use(Mat.Metal, P.metal); p.box(h.x, 5.05, fz - 0.4, 5.9, 0.22, 0.5); for (const i of [-2.7, 0, 2.7]) p.box(h.x + i, 2.6, fz - 0.5, 0.16, 2.5, 0.14);
  p.use(Mat.Lamp, P.glow, P.glow, 5); for (const e of [-1, 1]) p.g.egg(h.x + e * 6.9, 3.4, fz + 0.9, 0.35, 0.55, 0.35, 8, 5);
  p.emblem(h.x, 14.4, fz + 0.1, 2.5, dim(s.look.cloth[0]!, 0.5), [0.8, 0.72, 0.5]);
  yield;
  // Board of ships expected, along the front between the piers: the one thing everybody here looks up at.
  for (const e of [-1, 1]) for (let k = 0; k < 3; k++) { const x = h.x + e * (h.hx * 0.36 + k * h.hx * 0.23); p.use(Mat.Metal, P.dark); p.box(x, 13.2, z + h.hz + 0.35, h.hx * 0.09, 2.1, 0.22); p.use(Mat.Glaze, blend(s.look.neon[0]!, [1, 0.7, 0.3], 0.5), P.dark, 0.62); p.face([x - h.hx * 0.085, 15.1, z + h.hz + 0.6], [x + h.hx * 0.085, 15.1, z + h.hz + 0.6], [x + h.hx * 0.085, 11.3, z + h.hz + 0.6], [x - h.hx * 0.085, 11.3, z + h.hz + 0.6]); }
  // Clock faces, and the cap of the tower.
  const cy = w.t * 0.87, cap = w.t + 6;
  for (const [i, k, a] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, -Math.PI / 2], [-1, 0, Math.PI / 2]] as const) {
    const R = w.w * 0.62, X = w.x + i * (w.w - 0.35), Z = w.z + k * (w.w - 0.35), sx = Math.cos(a), sz = Math.sin(a), at = (u: number, v: number, o = 0): P3 => [X + sx * u + i * o, cy + v, Z + sz * u + k * o];
    p.use(Mat.Lamp, blend(P.glow, [1, 1, 1], 0.4), P.glow, 2.2); const c = p.g.v(...at(0, 0), i, 0, k), rim = Array.from({ length: 24 }, (_, j) => p.g.v(...at(Math.cos((j / 24) * 6.2832) * R, Math.sin((j / 24) * 6.2832) * R), i, 0, k)); rim.forEach((q, j) => p.g.tri(c, q, rim[(j + 1) % 24]!));
    p.use(Mat.Metal, P.metal); for (let j = 0; j < 24; j++) { const A = (j / 24) * 6.2832, B = ((j + 1) / 24) * 6.2832; p.beam(at(Math.cos(A) * R, Math.sin(A) * R, 0.1), at(Math.cos(B) * R, Math.sin(B) * R, 0.1), 0.35, 0.35); }
    p.use(Mat.Plain, P.dark); for (let j = 0; j < 12; j++) { const A = (j / 12) * 6.2832; p.beam(at(Math.cos(A) * R * 0.78, Math.sin(A) * R * 0.78, 0.08), at(Math.cos(A) * R * 0.92, Math.sin(A) * R * 0.92, 0.08), 0.22, 0.1); }
  }
  if (st === 'brass') { p.use(Mat.Tile, P.roof, P.roof2, 0.9); p.lathe(w.x, cap, w.z, [[w.w * 0.95, 0], [w.w * 0.8, 1.6], [w.w * 0.42, 4], [w.w * 0.16, 7], [0.1, 9]], 8, 0.3927, 6.6759); } else if (st === 'clean') { p.use(Mat.Plain, P.trim); p.lathe(w.x, cap, w.z, [[w.w * 0.8, 0], [w.w * 0.9, 0.7], [0.3, 1.6]], 24); } else if (st === 'organic') { p.use(Mat.Tile, P.roof, P.roof2, 1); p.dome(w.x, cap, w.z, w.w * 0.92, 0.9, 20, 5); } else { p.use(Mat.Metal, P.metal); p.truss([w.x, cap, w.z], [w.x, cap + 12, w.z], 3); }
  p.done(); yield;
  yield* stacks(s, E.slots);
  // Rails, painted lines, and lights on posts at the ends of the lanes.
  const q = s.piece(); for (const l of E.lanes) for (const e of [-1, 1]) { q.use(Mat.Metal, [0.3, 0.3, 0.31]); for (let i = 0; i < 6; i++) { const L = (E.W * 2 - 4) / 6; q.box(E.x - E.W + 2 + L * (i + 0.5), 0.06, l.z + e * (l.half - 1.2), L / 2, 0.07, 0.09); } q.use(Mat.Plain, [0.55, 0.42, 0.06]); for (let i = 0; i < 6; i++) { const L = (E.W * 2 - 4) / 6; q.box(E.x - E.W + 2 + L * (i + 0.5), 0.02, l.z + e * 3.7, L / 2 - 0.6, 0.03, 0.1); } }
  for (const i of [-1, 1]) for (const l of E.lanes) { const x = E.x + i * (E.W - 1.6); q.use(Mat.Metal, P.metal); q.g.rod(x, 0, l.z + l.half + 0.2, x, 21, l.z + l.half + 0.2, 0.28, 0.16, 7); q.box(x - i, 21, l.z + l.half + 0.2, 1.7, 0.3, 0.5); q.use(Mat.Lamp, LAMP, LAMP, 11); q.box(x - i, 20.66, l.z + l.half + 0.2, 1.5, 0.06, 0.4); solid.push({ x, z: l.z + l.half + 0.2, hx: 0.3, hz: 0.3, b: 0, t: 21 }); }
  q.done(); yield;
  const colours = [P.paint, P.paint2, s.look.cloth[1]!], rigs: { g: Gantry; run: ReturnType<typeof haul>; legs: Lump[] }[] = [];
  for (const [i, l] of E.lanes.entries()) {
    const g = gantry(s, l.half - 1.2, 23, dim(colours[i % 3]!, 0.9)); g.base.position.z = l.z; yield;
    const legs = [-1, 1].flatMap((a) => [-1, 1].map((e): Lump => ({ x: a, z: l.z + e * g.half, hx: 1.7, hz: 0.6, b: 0, t: 3 }))); solid.push(...legs);
    rigs.push({ g, run: haul(s, E.slots.filter((k) => Math.abs(k.z - l.z) < l.half), i, 46 + i * 7, i * 0.37, 23), legs }); yield;
  }
  const ship = lighter(s, E.x + E.W * 0.2, E.lanes[0]!.z + 6, 44); yield;
  return { solid, update(_dt, time) { for (const { g, run, legs } of rigs) run(time, (x, y, zz) => { g.base.position.x = x; const lz = zz - g.base.position.z; g.cab.position.z = lz; g.hook.position.set(0, y + BOX.h, lz); g.ropes.position.set(0, y + BOX.h + 0.9, lz); g.ropes.scale.y = Math.max(0.1, g.h + 2.8 - y - BOX.h); legs.forEach((q, i) => { q.x = x + (i < 2 ? -6.4 : 6.4); }); }); ship(time); } };
}

function* lesser(s: Stand): Generator<void, Live> {
  const E = docks(s.o), { shed: h, crane: c, master: m } = E, P = s.pal, p = s.piece(), solid: Lump[] = [], x0 = h.x - 7 - (h.hx - 7), len = (h.hx - 7) * 2, n = Math.round(len / 9);
  // Saw-tooth roof, glazed to one side; doors along the front, some of them up.
  for (let i = 0; i < n; i++) {
    const a = x0 + (len * i) / n, b = x0 + (len * (i + 1)) / n, y = h.t + 0.9;
    p.use(Mat.Plate, P.roof, P.roof2, 1.8); p.face([b, y + 4.2, h.z - h.hz], [b, y + 4.2, h.z + h.hz], [a, y, h.z + h.hz], [a, y, h.z - h.hz]); p.use(Mat.Glaze, P.glass, P.dark, 1.3); p.face([b, y + 4.2, h.z + h.hz], [b, y + 4.2, h.z - h.hz], [b, y, h.z - h.hz], [b, y, h.z + h.hz]);
    p.use(Mat.Plate, P.wall, P.trim, 1.8); for (const e of [-1, 1]) { const k = [p.g.v(a, y, h.z + e * h.hz, 0, 0, e, 0, 0), p.g.v(b, y, h.z + e * h.hz, 0, 0, e, 0.14, 0), p.g.v(b, y + 4.2, h.z + e * h.hz, 0, 0, e, 0.14, 0.06)] as const; p.g.tri(...k); }
    const mid = (a + b) / 2, open = Math.abs(mid - s.o.lot[0] / 2 - s.o.lot[1] / 2) < 5; if (i % 2 && !open) continue;
    p.use(Mat.Plate, open ? P.paint : s.look.cloth[i % s.look.cloth.length]!, P.dark, 0.9); p.box(mid, open ? 4.6 : 2.4, h.z + h.hz + 0.12, 3, open ? 0.4 : 2.4, 0.14);
    if (open) { p.use(Mat.Glaze, P.glow, P.dark, 1); p.box(mid, 2.1, h.z + h.hz + 0.08, 2.8, 2.1, 0.1); }
  }
  p.emblem(E.x, 8, h.z + h.hz + 0.2, 1.5, dim(s.look.cloth[0]!, 0.5), [0.8, 0.72, 0.5]); p.done(); yield;
  yield* stacks(s, E.slots);
  // The hammerhead: a lattice tower, and an arm on it that never quite stops.
  const swing = hammerhead(s, { x: c.x, z: c.z, h: c.h, reach: c.reach, foot: 5, col: P.paint, beat: 38, low: 5, high: 14, over: 24 }, (u) => { u.container(0, -2.6, 0, BOX.l, Math.PI / 2, [0.45, 0.12, 0.05]); u.use(Mat.Metal, P.dark); for (const e of [-1, 1]) u.rod([0, 1.8, 0], [0, 0, e * 5.4], 0.07, 3); }); solid.push(...swing.solid); yield;
  // A light on the harbour master's roof, for whoever comes in at night.
  const beam = s.frame(m.x, m.t * 0.7 + 7.4, m.z), b = s.piece(beam, 30); b.use(Mat.Metal, P.metal); b.g.rod(0, -1.6, 0, 0, 0, 0, 0.3, 0.3, 6); b.box(0, 0.4, 0, 1.3, 0.5, 0.5); b.use(Mat.Lamp, LAMP, LAMP, 14); for (const e of [-1, 1]) b.box(e * 1.35, 0.4, 0, 0.08, 0.42, 0.42); b.done();
  return { solid, update(_dt, time) { swing.run(time); beam.rotation.y = time * 0.9; } };
}

export const harbour = (s: Stand): Generator<void, Live> => (s.part === 'great' ? great(s) : lesser(s));
export type { Piece };
