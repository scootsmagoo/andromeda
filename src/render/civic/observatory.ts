import type { Rgb } from '../../core/math';
import { clamp } from '../../core/math';
import { hash32 } from '../../core/rng';
import { eye, museum } from '../../universe/civic/observatory';
import type { Live, Lump } from '../../game/towns/civic-live/stand';
import { WORLDS } from '../fits/observatory';
import { Mat } from '../streetkit';
import { ease } from './cranes';
import { globe, ray } from './extras';
import { arch, blend, dim, type P3, type Stand } from './kit';

const GOLD: Rgb = [0.6, 0.39, 0.12], NIGHT: Rgb = [0.02, 0.026, 0.05], RED: Rgb = [1, 0.16, 0.06];
/** Half the width of the slit, in radians, and how far each shutter goes to clear it. */
const SLIT = 0.19, AWAY = 0.42;
/** A dome that turns, with shutters over the slit and a telescope under them. The slit is towards x in its own frame. */
function dome(s: Stand, x: number, y: number, z: number, r: number, plates: number) {
  const P = s.pal, st = s.style, f = s.frame(x, y, z), n = 48, m = 11, p = s.piece(f, r * 1.5), shell: Rgb = st === 'brass' ? [0.44, 0.27, 0.1] : st === 'clean' ? [0.78, 0.79, 0.8] : st === 'crystal' ? P.trim : P.roof2;
  // Skin, lining, and ribs. The panels are cut to the slit, so the sides of it run up true.
  const seg = [SLIT, 6.28319 - SLIT] as const, prof = (k: number, j0 = 0) => Array.from({ length: m + 1 - j0 }, (_, i) => { const t = ((i + j0) / m) * 1.5708; return [Math.max(0.02, r * k * Math.cos(t)), r * k * Math.sin(t)] as const; });
  p.use(st === 'brass' ? Mat.Metal : Mat.Plate, shell, dim(shell, 0.7), plates); p.lathe(0, 0, 0, prof(1), n, ...seg); p.lathe(0, 0, 0, prof(1).slice(0, 2), 3, -SLIT, SLIT); p.use(Mat.Plain, NIGHT); p.lathe(0, 0, 0, prof(0.965), n, ...seg);
  p.use(Mat.Metal, st === 'brass' ? P.roof : P.metal); for (let i = 0; i <= 16; i++) { const a = SLIT + ((6.28319 - SLIT * 2) * i) / 16, q = prof(1.004), w = i === 0 || i === 16 ? 0.9 : 0.32; for (let j = 1; j < q.length; j++) p.beam([Math.cos(a) * q[j - 1]![0], q[j - 1]![1], Math.sin(a) * q[j - 1]![0]], [Math.cos(a) * q[j]![0], q[j]![1], Math.sin(a) * q[j]![0]], w, w); }
  p.ring(0, 0.3, 0, r + 0.1, 0.5, 48); p.use(Mat.Metal, P.dark); for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.28319; p.box(Math.cos(a) * (r + 0.2), -0.5, Math.sin(a) * (r + 0.2), 0.5, 0.4, 0.22, a); } p.use(Mat.Metal, GOLD); p.lathe(0, r * 0.995, 0, [[r * 0.09, 0], [r * 0.07, r * 0.05], [r * 0.03, r * 0.07], [0.02, r * 0.2]], 12);
  // Red lamps inside: nobody has to wait for their eyes.
  p.use(Mat.Lamp, RED, RED, 2.2); for (let i = 0; i < 14; i++) { const a = 0.5 + (i / 14) * 5.4; p.box(Math.cos(a) * r * 0.93, r * 0.12, Math.sin(a) * r * 0.93, 0.12, 0.16, 0.5, a); } p.done();
  const shutters = [-1, 1].map((e) => { const g = s.frame(0, 0, 0, f), q = s.piece(g, r * 1.5); q.use(st === 'brass' ? Mat.Metal : Mat.Plate, dim(shell, 0.86), dim(shell, 0.6), plates); q.lathe(0, 0, 0, prof(1.022, 1), 4, e < 0 ? -SLIT - 0.02 : 0, e < 0 ? 0 : SLIT + 0.02); q.done(); return g; });
  // The tube, on a fork, and its far end is glass.
  const fork = s.frame(0, r * 0.2, 0, f), tube = s.frame(0, 0, 0, fork), t = s.piece(tube, r * 1.8), w = r * 0.145, long = r * 1.3; fork.rotation.z = -1.5708; tube.rotation.z = 0;
  t.use(Mat.Plate, st === 'clean' ? [0.7, 0.71, 0.72] : [0.34, 0.33, 0.34], NIGHT, 1.2); t.lathe(0, 0, 0, [[w * 0.62, -r * 0.42], [w * 0.62, -r * 0.2], [w * 0.95, -r * 0.16], [w * 0.95, long * 0.5], [w * 1.16, long * 0.53], [w * 1.16, long], [w * 0.98, long], [w * 0.98, long * 0.9]], 28); t.use(Mat.Metal, GOLD); for (const u of [-0.17, 0.12, 0.34, 0.56, 1]) t.ring(0, long * u, 0, w * (u > 0.5 ? 1.18 : 0.99), 0.22, 30); t.use(Mat.Glaze, [0.3, 0.55, 1], NIGHT, 30); t.lathe(0, long * 0.93, 0, [[w * 0.98, 0], [w * 0.6, w * 0.14], [0.02, w * 0.2]], 28); t.use(Mat.Metal, P.metal); for (const e of [-1, 1]) t.rod([0, 0, e * w * 0.8], [0, 0, e * w * 1.8], w * 0.3, 10); t.done();
  return { f, shutters, fork, tube, r };
}
/** Where they are looking tonight: a new part of the sky every couple of minutes. */
const aim = (s: Stand, time: number, i: number) => { const u = time / 130 + (s.o.key % 13), k = Math.floor(u), g = ease((u - k) / 0.24), at = (j: number) => { const h = hash32(s.o.key, j, i); return [((h & 1023) / 1023) * 6.2832, 0.72 + (((h >>> 10) & 255) / 255) * 0.55] as const; }, A = at(k - 1), B = at(k); return { a: A[0] + Math.atan2(Math.sin(B[0] - A[0]), Math.cos(B[0] - A[0])) * g, e: A[1] + (B[1] - A[1]) * g }; };
/** Opened at dusk, shut at dawn. */
const work = (d: ReturnType<typeof dome>, a: number, e: number, open: number) => { d.f.rotation.y = a; d.shutters.forEach((g, i) => { g.rotation.y = (i ? -1 : 1) * AWAY * ease(open / 0.55); }); d.tube.position.y = -0.44 * d.r * (1 - ease((open - 0.55) / 0.45)); d.fork.rotation.z = -1.5708 + (0.25 + (e - 0.25) * ease((open - 0.4) / 0.6)); };

function* great(s: Stand): Generator<void, Live> {
  const c = eye(s.o), P = s.pal, solid: Lump[] = [], { x, z } = c, R = c.r - 0.6, stone = blend(P.trim, [0.7, 0.68, 0.62], 0.5), big = dome(s, x, c.spring, z, R, 2.6); yield;
  for (const [k, b, t] of [[0.68, 0, 0.62], [0.5, 0.62, 0.82], [0.28, 0.82, 0.97]] as const) for (const a of [0, 0.7854]) solid.push({ x, z, hx: R * k, hz: R * k, b: c.spring - 0.4 + b * R, t: c.spring + t * R, a });
  const small = c.small.map((q) => dome(s, q.x, q.t + 1.2, q.z, q.r - 0.4, 1.2)); for (const q of c.small) solid.push({ x: q.x, z: q.z, hx: q.r * 0.66, hz: q.r * 0.66, b: q.t, t: q.t + q.r * 0.7 }); yield;
  // Porch: a round-headed door with the sky of the day the town was founded over it, in brass.
  const p = s.piece(), zf = c.front, a = arch(3.4, 3.4, 14); p.use(Mat.Glaze, P.glow, P.dark, 0.8); p.box(x, 1.9, zf + 0.06, 3.3, 1.9, 0.06); p.gable(a, zf + 0.13, x, true, 3.8); p.use(Mat.Plain, stone); for (const e of [-1, 1]) p.box(x + e * 3.8, 1.9, zf + 0.3, 0.45, 1.9, 0.35); for (let j = 1; j < a.length; j++) p.beam([x + a[j - 1]![0] * 1.1, 3.8 + a[j - 1]![1] * 1.1, zf + 0.3], [x + a[j]![0] * 1.1, 3.8 + a[j]![1] * 1.1, zf + 0.3], 0.8, 0.8); p.use(Mat.Metal, GOLD); for (const k of [-3.3, 0, 3.3]) p.box(x + k, 1.9, zf + 0.18, 0.12, 1.9, 0.08); const r = s.rng(3); for (let i = 0; i < 26; i++) { const u = r.range(-7.6, 7.6), v = r.range(1, 10); if (Math.hypot(u, v - 3.8) < 5) continue; p.g.bulb(x + u, v, zf + 0.12, r.range(0.09, 0.24)); } p.emblem(x, 9.1, zf + 0.1, 1, dim(s.look.cloth[0]!, 0.6), [0.8, 0.74, 0.55]);
  // Gallery round the house, tall lights in the drum, lanterns at the foot.
  p.use(Mat.Rail, GOLD, GOLD, 1.3); p.lathe(x, c.base + 0.9, z, [[c.r2 + 0.2, 0], [c.r2 + 0.2, 1.1]], 48); for (let i = 0; i < 16; i++) { const g = (i / 16) * 6.28319; p.use(Mat.Glaze, P.glow, P.dark, 0.9); p.box(x + Math.cos(g) * (c.r + 0.02), (c.base + c.spring) / 2, z + Math.sin(g) * (c.r + 0.02), 0.1, 4.6, 1.3, g); p.use(Mat.Plain, stone); for (const e of [-1, 1]) p.box(x + Math.cos(g) * (c.r + 0.1) - Math.sin(g) * e * 1.5, (c.base + c.spring) / 2, z + Math.sin(g) * (c.r + 0.1) + Math.cos(g) * e * 1.5, 0.2, 4.9, 0.2, g); } p.done(); yield;
  // Worlds, each at its own angle in a brass hoop, and all to one scale but the big ones.
  const h = s.piece(), balls = c.worlds.map((w) => { const y = 1.5 + w.r * 1.12, kind = WORLDS[(hash32(s.o.key, w.k) + w.k) % WORLDS.length]!, tilt = 0.2 + (w.k % 5) * 0.11, bands = (w.k + s.o.key) % 4 === 1, f = s.frame(w.x, y, w.z); f.rotation.z = tilt; const g = globe(s, 0, 0, 0, w.r, kind, bands, f); h.use(Mat.Metal, GOLD); const pts = Array.from({ length: 25 }, (_, i): P3 => { const u = -1.5708 + (i / 24) * 3.14159, q = w.r * 1.1; const px = -Math.cos(u) * q, py = Math.sin(u) * q; return [w.x + px * Math.cos(tilt) - py * Math.sin(tilt), y + px * Math.sin(tilt) + py * Math.cos(tilt), w.z]; }); h.g.bend(pts, 0.1 + w.r * 0.02, 0.1 + w.r * 0.02, 6); solid.push({ x: w.x, z: w.z, hx: w.r * 0.8, hz: w.r * 0.8, b: 1.2, t: y + w.r * 0.8 }); if (bands || w.r > 2.8) { h.use(Mat.Metal, [0.5, 0.42, 0.3]); h.lathe(w.x, y, w.z, [[w.r * 1.35, 0], [w.r * 1.85, 0.03]], 40); } return { ...g, v: 0.05 + 0.03 * (w.k % 3) }; }); h.done(); yield;
  const beam = ray(s, x, c.spring + R * 0.2, z, 2600, 0.5, [0.16, 0.5, 0.14]); beam.on(0); let open = -1; yield;
  return { solid, update(dt, time, _eye, dark) {
    open = open < 0 ? dark : clamp(open + clamp((dark > 0.5 ? 1 : 0) - open, -dt / 26, dt / 26), 0, 1); const w = aim(s, time, 0); work(big, w.a, w.e, open); small.forEach((d, i) => { const q = aim(s, time * 1.3, i + 1); work(d, q.a, q.e, open); });
    beam.on(ease((open - 0.9) / 0.1) * 0.9 * dark); beam.mesh.rotation.set(0, w.a, -(1.5708 - w.e));
    for (const b of balls) { b.mesh.rotation.y = time * b.v; b.glow.value = dark * 0.16; }
  } };
}

function* lesser(s: Stand): Generator<void, Live> {
  const c = museum(s.o), P = s.pal, h = c.hall, solid: Lump[] = [], zf = h.z + h.hz, stone = blend(P.trim, [0.7, 0.68, 0.62], 0.5), p = s.piece();
  p.use(Mat.Glaze, P.glow, P.dark, 1); for (const e of [-1, 1]) p.box(h.x + e * (7 + (h.hx - 8.4) / 2), h.t * 0.52, h.z - 1.6 + h.hz - 2.3, (h.hx - 8.4) / 2, h.t * 0.36, 0.06); p.use(Mat.Glaze, P.glow, P.dark, 0.8); p.box(h.x, 2.3, zf + 0.08, 2.4, 2.3, 0.08); p.use(Mat.Plain, stone); for (const e of [-1, 1]) p.box(h.x + e * 2.9, 2.4, zf + 0.3, 0.45, 2.4, 0.35); p.box(h.x, 5.1, zf + 0.5, 3.9, 0.35, 0.7); p.use(Mat.Metal, GOLD); for (const e of [-1, 0, 1]) p.box(h.x + e * 2.3, 2.3, zf + 0.2, 0.1, 2.3, 0.08); p.emblem(h.x, 7.8, zf + 0.12, 1.5, dim(s.look.cloth[0]!, 0.6), [0.8, 0.74, 0.55]);
  const by = h.t + 4 + c.ball * 0.72, b = globe(s, h.x, by, h.z, c.ball, WORLDS[0]!, false); b.mesh.rotation.z = 0.35; p.use(Mat.Metal, GOLD); p.ring(h.x, h.t + 4.6, h.z, c.ball * 0.82, 0.5, 44); const meridian = (tilt: number) => p.g.bend(Array.from({ length: 41 }, (_, i): P3 => { const u = (i / 40) * 6.28319, q = c.ball * 1.05, X = Math.cos(u) * q, Y = Math.sin(u) * q; return [h.x + X * Math.cos(tilt) - Y * Math.sin(tilt), Math.max(h.t + 1, by + X * Math.sin(tilt) + Y * Math.cos(tilt)), h.z]; }), 0.32, 0.32, 7); meridian(0.35);
  for (const [k, t0, t1] of [[0.62, -0.7, 0.6], [0.4, 0.6, 0.95]] as const) for (const a of [0, 0.7854]) solid.push({ x: h.x, z: h.z, hx: c.ball * k, hz: c.ball * k, b: by + t0 * c.ball, t: by + t1 * c.ball, a }); yield;
  // The orrery: rings in the paving, a sun on a pillar, and arms that go round over everybody's heads.
  const y = c.yard, n = Math.max(4, Math.min(7, Math.floor(y.R / 4.6))), rad = (i: number) => 6.5 + ((y.R - 9.5) * i) / (n - 1); p.use(Mat.Metal, GOLD); for (let i = 0; i < n; i++) p.lathe(y.x, 0.03, y.z, [[rad(i) - 0.12, 0], [rad(i) + 0.12, 0]], 64); p.use(Mat.Plain, dim(stone, 0.75)); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28319; p.box(y.x + Math.cos(a) * (y.R - 2.4), 0.02, y.z + Math.sin(a) * (y.R - 2.4), 1, 0.03, 0.12, a); }
  p.use(Mat.Metal, GOLD); p.lathe(y.x, 7, y.z, [[0.9, 0], [1.3, 0.3], [0.5, 0.8], [0.4, 2.2]], 14); p.use(Mat.Lamp, [1, 0.72, 0.3], [1, 0.72, 0.3], 7); p.g.egg(y.x, 11.4, y.z, 2.3, 2.3, 2.3, 24, 14); p.use(Mat.Metal, GOLD); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28319; p.rod([y.x + Math.cos(a) * 2.4, 11.4, y.z + Math.sin(a) * 2.4], [y.x + Math.cos(a) * 3.5, 11.4, y.z + Math.sin(a) * 3.5], 0.13, 4, 0.02); } p.done(); yield;
  const arms = Array.from({ length: n }, (_, i) => { const f = s.frame(y.x, 0, y.z), q = s.piece(f, y.R + 4), R = rad(i), hy = 9 - i * 0.62, r = [0.7, 1, 1.15, 0.9, 2, 1.7, 1.3][i]!, k = (hash32(c.key, i) + i) % WORLDS.length; q.use(Mat.Metal, GOLD); q.rod([0, hy, 0], [R, hy, 0], 0.13, 6); q.rod([0, hy, 0], [-R * 0.28, hy, 0], 0.13, 6); q.g.egg(-R * 0.28, hy, 0, 0.42, 0.42, 0.42, 9, 6); q.lathe(0, hy - 0.25, 0, [[0.6, 0], [0.6, 0.5]], 14); q.rod([R, hy, 0], [R, hy - r - 0.5, 0], 0.07, 5); if (i === 4) { q.use(Mat.Metal, [0.55, 0.45, 0.3]); q.lathe(R, hy - r - 0.5, 0, [[r * 1.35, 0], [r * 2, 0.02]], 32); } if (i === 2) { q.rod([R, hy - 0.2, 0], [R + 2, hy - 1, 0], 0.05, 4); q.use(Mat.Plain, [0.5, 0.5, 0.48]); q.g.egg(R + 2, hy - 1.3, 0, 0.3, 0.3, 0.3, 9, 6); } q.done(); const g = globe(s, R, hy - r - 0.5, 0, r, WORLDS[k]!, i === 4 || i === 5, f); return { f, g, v: 0.34 / (1 + i * 0.75), ph: i * 2.1 }; }); yield;
  return { solid, update(_dt, time, _eye, dark) { b.mesh.rotation.y = time * 0.03; b.glow.value = dark * 0.1; for (const a of arms) { a.f.rotation.y = -(a.ph + time * a.v * 0.5); a.g.mesh.rotation.y = time * 0.3; a.g.glow.value = dark * 0.2; } } };
}
export const observatory = (s: Stand): Generator<void, Live> => (s.part === 'great' ? great(s) : lesser(s));
