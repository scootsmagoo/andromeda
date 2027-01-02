import type { Rgb } from '../../core/math';
import type { HullStyle } from '../civ';
import { Skin, type Block } from '../cityvol';
import { Lay, RISE, doorAt, lotOf, mix, trim, type Doors, type StreetFit } from './lay';
import type { CivicForm } from './index';

const S = Skin;
/** What a place that sells evenings is lit with: first, second, and the bulbs. */
export const NEON: Record<HullStyle, readonly [Rgb, Rgb, Rgb]> = { brass: [[1, 0.35, 0.1], [1, 0.75, 0.3], [1, 0.7, 0.35]], clean: [[0.1, 0.55, 1], [1, 0.2, 0.55], [0.85, 0.95, 1]], patched: [[1, 0.16, 0.3], [0.1, 0.85, 0.75], [1, 0.62, 0.22]], crystal: [[0.65, 0.2, 1], [0.1, 0.8, 1], [1, 0.8, 1]], organic: [[0.4, 1, 0.3], [1, 0.6, 0.15], [1, 0.9, 0.5]], iron: [[1, 0.06, 0.05], [1, 0.9, 0.85], [1, 0.2, 0.12]] };
/** Height of one row of seats and how deep it is. */
export const ROW = { up: 0.45, deep: 0.74 };
/** The Bowl: `R` to the ring of towers that is its outside, `r0` to the first row, `rows` of them, then a walk round the top. */
export function bowl(o: Block) {
  const { W, D } = lotOf(o), R = Math.min(W - 6.5, D - 13), z = -D + R + 6, r0 = R * 0.4, rows = Math.floor((R - 8.2 - r0) / ROW.deep), r1 = r0 + rows * ROW.deep, top = rows * ROW.up;
  return { W, D, R, z, r0, rows, r1, top, gates: 8, gate: 2.3, head: 4.1, lobby: { z0: z + R - 6, z1: D - 9.6, hx: 17 }, cube: { b: top + 12, t: top + 21, h: 5.5 } };
}
/** What the seats are at a place `x`, `z` from the middle of the field: how high they stand, and if one is in a way out below them. */
export function seats(q: ReturnType<typeof bowl>, x: number, z: number): { h: number; way: boolean } {
  const r = Math.hypot(x, z); if (r < q.r0 || r > q.R - 2.6) return { h: 0, way: false };
  const h = r >= q.r1 ? q.top : (Math.floor((r - q.r0) / ROW.deep) + 1) * ROW.up, step = (Math.PI * 2) / q.gates, a = Math.atan2(z, x) - step / 2, d = a - Math.round(a / step) * step;
  return { h, way: Math.abs(Math.sin(d) * r) < q.gate };
}
const great: CivicForm = {
  build(o, r, T) {
    const p = new Lay(o, r, T), q = bowl(o), c = p.d, [A, B, bulb] = NEON[T.style], { R, z, gates } = q, step = 6.2832 / gates;
    // Its wall is towers shoulder to shoulder, their tops in a long wave, every third one a front of moving lamps. Gaps for the ways in, with a beam over.
    const N = Math.round((R * 6.2832) / 5.6 / gates) * gates, rr = ((R * 6.2832) / N) * 0.56;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * 6.2832, off = a - step / 2, d = off - Math.round(off / step) * step, x = Math.cos(a) * R, y = z + Math.sin(a) * R, h = q.top + 9 + 5 * Math.sin(a * 4 + 0.6) + 2.5 * Math.sin(a * 2 + 2), low = Math.abs(Math.sin(d) * R) < q.gate + rr * 0.9 ? 5.2 : 0;
      p.next(); const show = i % 3 === 1; p.c(show ? (i % 2 ? A : B) : i % 3 ? mix(c.pale, c.stone, 0.3) : c.pale).add(x, y, rr, rr, low, h, show ? 20 : 8, 1, show ? S.Show : T.style === 'patched' ? S.Metal : S.Stone);
      p.lamp(x, y, rr * 0.94, rr * 0.94, h, h + 0.35, show ? bulb : i % 2 ? A : B, show ? 20 : 8); if (low) p.lamp(x, y, rr * 1.03, rr * 1.03, low + 0.2, low + 0.7, bulb, 20);
    }
    // Field and stage.
    p.next(); p.c([0.03, 0.035, 0.045]).drum(0, z, q.r0, 0, 0.1, S.Stone); p.c([0.05, 0.05, 0.06]).drum(0, z, 8.6, 0.1, RISE, S.Metal); p.drum(0, z, 7.6, RISE, RISE * 2, S.Metal); p.lamp(0, z, 8.7, 8.7, 0.24, 0.36, A, 20); p.lamp(0, z, 7.7, 7.7, RISE + 0.2, RISE + 0.32, B, 20);
    // The picture that hangs over it, on all four sides, and eight masts that hold it and the shades up.
    const k = q.cube; p.next(); p.c(A).box(0, z, k.h, k.h, k.b, k.t, S.Show); p.c(c.dark).box(0, z, k.h + 0.4, k.h + 0.4, k.t, k.t + 0.8, S.Metal); p.box(0, z, k.h + 0.4, k.h + 0.4, k.b - 0.7, k.b, S.Metal); p.lamp(0, z, k.h + 0.45, k.h + 0.45, k.b - 0.45, k.b - 0.25, bulb);
    for (let i = 0; i < gates; i++) { const a = i * step + (i % 2 ? 0.09 : -0.09), x = Math.cos(a) * (R + 1.2), y = z + Math.sin(a) * (R + 1.2), H = k.t + 14; p.next(); p.c(c.metal).drum(x, y, 0.95, 0, H, S.Metal, 0.45, 8); p.lamp(x, y, 0.6, 0.6, H, H + 1.2, [1, 0.12, 0.08], 8); }
    // The lobby: glass, three doors' width of light, a roof that comes out over whoever is waiting.
    const l = q.lobby, zc = (l.z0 + l.z1) / 2, hz = (l.z1 - l.z0) / 2; p.next(); p.stone(0, zc, l.hx, hz, 0, 0.8, c.dark); p.c(mix(c.glow, c.pale, 0.5)).box(0, zc, l.hx, hz, 0.8, 9.4, S.Curtain); p.stone(0, zc, l.hx + 0.5, hz + 0.5, 9.4, 10.2, c.pale); p.c(B).box(0, zc - 1, l.hx - 2, hz - 1, 10.2, 17, S.Show); p.stone(0, zc - 1, l.hx - 1.6, hz - 0.6, 17, 17.6, c.pale);
    for (const s of [-1, 1]) { p.c(A).drum(s * (l.hx + 0.6), l.z1 - 1.8, 2.4, 0, 24, S.Show); p.lamp(s * (l.hx + 0.6), l.z1 - 1.8, 2.1, 2.1, 24, 25, bulb, 20); }
    p.next(); p.c(c.dark).box(0, l.z1 + 3.4, l.hx - 3.4, 3.6, 5.5, 6.3, S.Metal); p.lamp(0, l.z1 + 7.02, l.hx - 3.5, 0.05, 5.65, 6.15, B); for (const s of [-1, 1]) { p.lamp(s * (l.hx - 3.38), l.z1 + 3.4, 0.05, 3.5, 5.65, 6.15, B); p.c(c.metal).drum(s * (l.hx - 4.6), l.z1 + 6.2, 0.28, 0, 5.5, S.Metal, 1, 8); }
    for (const s of [-1, 1]) for (const [x, y] of [[q.W - 4, q.D - 5], [q.W - 12, q.D - 3.5]] as const) { p.next(); p.c(c.dark).drum(s * x, y, 1.6, 0, 0.9, S.Stone, 1, 8); p.c(s > 0 ? A : B).drum(s * x, y, 1, 0.9, 10, S.Show, 1, 8); }
  },
  fit(p) {
    const q = bowl(p.o), l = lotOf(p.o), step = 6.2832 / q.gates; trim(p, 'pleasure.doors', 0, q.lobby.z1 + 0.05, 0, 6, 0.5, 5, 0, [3]); trim(p, 'pleasure.under', 0, q.lobby.z1 + 3.4, 5.46, q.lobby.hx - 3.6, 3.4, 0.1);
    for (let i = 0; i < q.gates; i++) { const a = (i + 0.5) * step, x = Math.cos(a), y = Math.sin(a); trim(p, 'pleasure.gate', x * (q.R + 3.2), q.z + y * (q.R + 3.2), 0, q.gate, 0.4, 5.4, a - Math.PI / 2, [i]); }
    for (let i = 0; i < q.gates * 2; i++) { const a = (i / 2 + 0.25) * step, x = Math.cos(a) * (q.R + 3.5), y = q.z + Math.sin(a) * (q.R + 3.5); if (y > q.lobby.z0 - 3 && Math.abs(x) < q.lobby.hx + 4) continue; trim(p, 'pleasure.banner', x, y, 5, 1.5, 0.2, q.top + 1, a - Math.PI / 2, [i]); }
    for (const s of [-1, 1]) for (const z of [-0.86, 0.86]) p.try('tree', l.x + s * (q.W - 5), l.z + z * q.D, 0.8, 0.8, 0.1, false, 0, true);
  },
};

/** The House: a glass foot, three round towers with light running up them, a wheel on the roof, a pool up there too. */
export function house(o: Block) {
  const { W, D } = lotOf(o), X = W - 7, z0 = -D + 3, z1 = D - 14, H = RISE * 30, k = Math.min(1, W / 73);
  const q = { W, D, X, z0, z1, H, towers: [{ x: -X + 21 * k, z: z0 + 25 * k, r: 13 * k, h: 74 }, { x: 4 * k, z: z0 + 19 * k, r: 15 * k, h: 104 }, { x: X - 17 * k, z: z0 + 18 * k, r: 12 * k, h: 58 }], wheel: { x: X - 27 * k, z: z1 - 9, r: 19, y: H + 21.5 }, pool: { x: -X + 24 * k, z: z1 - 17 * k, hx: 14 * k, hz: 7 * k }, floor: { x: 0, z: (z0 + 40 * k + z1 - 20) / 2, h: 5.4 }, nooks: [-1, 1].flatMap((s) => [0, 1, 2].map((i) => ({ x: s * (14 + i * 9.5) * k, z: z0 + 46 * k + (i % 2) * 2 }))) };
  // What is left of the roof is a garden: beds in rows wherever there is nothing else within a few steps.
  const beds: { x: number; z: number }[] = [], off = (x: number, z: number, u: { x: number; z: number }, hx: number, hz = hx) => Math.abs(x - u.x) > hx + 5.6 || Math.abs(z - u.z) > hz + 3.4;
  for (let z = z0 + 44 * k; z < z1 - 6; z += 8.5) for (let x = 6.5; x < X - 8; x += 13) for (const s of [-1, 1]) if (off(s * x, z, q.pool, q.pool.hx + 1, q.pool.hz + 3.6) && off(s * x, z, q.floor, q.floor.h + 2) && off(s * x, z, q.wheel, 21, 5) && off(s * x, z, { x: 0, z: z1 - 14 }, 7) && !(s > 0 && x > X - 11 && z > z1 - 24) && q.nooks.every((n) => off(s * x, z, n, 4.6))) beds.push({ x: s * x, z });
  return { ...q, beds };
}
const lesser: CivicForm = {
  build(o, r, T) {
    const p = new Lay(o, r, T), q = house(o), k = Math.min(1, q.W / 73), c = p.d, [A, B, bulb] = NEON[T.style], { X, z0, z1, H } = q, zc = (z0 + z1) / 2, hz = (z1 - z0) / 2;
    p.next(); p.stone(0, zc, X, hz, 0, 1, c.dark); p.c(mix(c.glow, c.pale, 0.35)).box(0, zc, X - 0.3, hz - 0.3, 1, 8, S.Curtain); p.stone(0, zc, X + 0.25, hz + 0.25, 8, 8.6, c.pale); p.c(A).box(0, zc, X, hz, 8.6, H - 0.9, S.Show); p.stone(0, zc, X + 0.35, hz + 0.35, H - 0.9, H, c.pale);
    // Ribs of light down the glass.
    for (let x = -X + 4; x < X; x += 8) if (Math.abs(x) > 11) p.lamp(x, z1 - 0.1, 0.16, 0.12, 1, 8, x % 16 ? A : B); for (const s of [-1, 1]) for (let z = z0 + 4; z < z1; z += 8) p.lamp(s * (X - 0.1), z, 0.12, 0.16, 1, 8, z % 16 ? B : A);
    for (const t of q.towers) {
      // A glass drum with six fins of lamps up it, a collar every so often, and a crown that opens.
      p.next(); const top = H + t.h; p.c(mix(c.pale, c.dark, 0.25)).drum(t.x, t.z, t.r, H, top, S.Curtain);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832 + 0.26; p.c(i % 2 ? A : B).drum(t.x + Math.cos(a) * t.r, t.z + Math.sin(a) * t.r, t.r * 0.155, H, top + 5, S.Show, 1, 8); }
      for (let y = H + 18; y < top - 8; y += 18) { p.c(c.pale).drum(t.x, t.z, t.r + 0.9, y, y + 0.7, S.Metal); p.lamp(t.x, t.z, t.r + 0.95, t.r + 0.95, y + 0.22, y + 0.46, bulb, 20); }
      p.c(c.metal).drum(t.x, t.z, t.r * 1.02, top, top + 6.5, S.Metal, 1.22); p.lamp(t.x, t.z, t.r * 1.26, t.r * 1.26, top + 6.5, top + 7.1, bulb, 20); p.c(B).drum(t.x, t.z, t.r * 1.1, top + 7.1, top + 11, S.Show, 0.7); p.lamp(t.x, t.z, t.r * 0.35, t.r * 0.35, top + 11, top + 15, A, 8); p.mast(t.x, t.z, 0.5, top + 14, top + 29);
    }
    // On the roof: a pool, a bar, planting, rails. And the way up to it from the street.
    const w = q.pool; p.next(); p.stone(w.x, w.z, w.hx + 1.2, w.hz + 1.2, H, H + 0.42, c.pale); p.c(mix(A, [0.2, 0.7, 0.8], 0.7)).box(w.x, w.z, w.hx, w.hz, H + 0.42, H + 0.46, S.Stone); p.c([0.05, 0.2, 0.24]).box(w.x, w.z, w.hx - 0.02, w.hz - 0.02, H + 0.46, H + 0.62, S.Water);
    for (const s of [-1, 1]) p.lamp(w.x, w.z + s * (w.hz + 1.22), w.hx + 1.1, 0.05, H + 0.14, H + 0.26, A);
    p.next(); p.c(c.dark).drum(0, z1 - 14, 5.2, H, H + 1.1, S.Wood); p.c(c.metal).drum(0, z1 - 14, 1.2, H + 1.1, H + 4.4, S.Metal, 1, 8); p.c(B).drum(0, z1 - 14, 6.6, H + 4.4, H + 5.2, S.Show, 1.08);
    // Hedges to sit behind, and a floor to dance on that has its own ideas.
    const y = q.floor; p.next(); p.c(c.dark).box(y.x, y.z, y.h + 0.5, y.h + 0.5, H, H + 0.3, S.Metal); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const t = (i * 2 + j * 3) % 5; p.lamp(y.x + (i - 2.5) * y.h / 3, y.z + (j - 2.5) * y.h / 3, y.h / 6 - 0.07, y.h / 6 - 0.07, H + 0.3, H + 0.36, (t < 2 ? A : t < 4 ? B : bulb).map((v) => v * 0.45) as unknown as Rgb); }
    for (const g of q.nooks) { p.next(); p.c([0.06, 0.12, 0.03]); for (const s of [-1, 1]) { p.box(g.x + s * 3.4, g.z, 0.4, 3.4, H, H + 1.1, S.Hedge); } p.box(g.x, g.z - 3.4, 3.8, 0.4, H, H + 1.1, S.Hedge); }
    // Boards underfoot along the front and out to everything, and beds with a lit edge.
    p.next(); p.c(mix(c.dark, c.pale, 0.35)).box(0, z1 - 4.2, X - 1, 2.6, H, H + 0.06, S.Wood); p.box(0, z0 + 41 * k, X - 1, 1.5, H, H + 0.06, S.Wood); for (const s of [-1, 1]) p.box(s * (X - 3), (z0 + 41 * k + z1 - 6.8) / 2, 1.8, (z1 - 6.8 - z0 - 41 * k) / 2 - 1.5, H, H + 0.06, S.Wood);
    for (const [i, b] of q.beds.entries()) { p.next(); p.stone(b.x, b.z, 4.6, 1.5, H, H + 0.5, c.pale); p.lamp(b.x, b.z, 4.66, 1.56, H + 0.08, H + 0.16, i % 2 ? A : B); p.c([0.07, 0.13, 0.03]).box(b.x, b.z, 4.2, 1.1, H + 0.5, H + 0.95, S.Hedge); }
    p.parapet(-X, X, z1 - 0.2, H, [], 1, c.pale); p.parapet(-X, X, z0 + 0.2, H, [], 1, c.pale); p.stone(-X + 0.2, zc, 0.22, hz, H, H + 1, c.pale); p.stone(X - 0.2, (z0 + z1 - 21) / 2, 0.22, (z1 - 21 - z0) / 2, H, H + 1, c.pale);
    p.next(); p.flight(X + 2.4, 2.1, z1 - 1, z1 - 17.6, 0, H, c.pale); p.stone(X + 2.4, z1 - 19.3, 2.1, 1.72, 0, H, c.pale); p.stone(X + 4.72, z1 - 9.5, 0.22, 11.6, 0, 1, c.pale); for (let i = 0; i < 6; i++) p.stone(X + 4.72, z1 - 3 - i * 3.1, 0.22, 1.6, 0, 1 + H * Math.min(1, (3.6 + i * 3.1) / 16.6), c.pale); p.stone(X + 2.4, z1 - 21.2, 2.4, 0.22, 0, H + 1, c.pale);
    // The roof over the front door, all bulbs underneath.
    p.next(); p.c(c.dark).box(0, z1 + 4.6, 13, 4.8, 6.6, 7.7, S.Metal); p.c(B).box(0, z1 + 4.6, 13.1, 4.9, 7.7, 9.6, S.Show); for (const s of [-1, 1]) for (const z of [8.4]) p.c(c.metal).drum(s * 11.6, z1 + z, 0.55, 0, 6.6, S.Metal, 1, 8);
    // Legs of the wheel.
    const v = q.wheel; for (const e of [-1, 1]) { p.next(); p.stone(v.x + 0, v.z + e * 3.3, 2.6, 0.9, H, H + 1.2, c.stone); } p.next();
    for (const s of [-1, 1]) { p.stone(s * (X - 3), q.D - 3, 1.4, 1.4, 0, 0.8, c.dark); p.c(s > 0 ? A : B).drum(s * (X - 3), q.D - 3, 1, 0.8, 12, S.Show, 1, 8); }
  },
  fit(p) {
    const q = house(p.o), l = lotOf(p.o), { z1, X, H } = q; trim(p, 'pleasure.doors', 0, z1 + 0.05, 0, 6.6, 0.5, 5.8, 0, [4]); trim(p, 'pleasure.under', 0, z1 + 4.6, 6.56, 12.8, 4.6, 0.1); trim(p, 'pleasure.carpet', 0, z1 + 5.2, 0, 3, 5, 0.03);
    const w = q.pool; for (const s of [-1, 1]) for (let i = 0; i < 6; i++) trim(p, i % 3 === 2 ? 'pleasure.palm' : 'pleasure.lounger', w.x + (i - 2.5) * w.hx * 0.36, w.z + s * (w.hz + 2.6), H, 1, 0.5, 0.6, s > 0 ? Math.PI : 0);
    for (let i = 0; i < 8; i++) { const a = i * 0.785; trim(p, 'pleasure.stool', Math.cos(a) * 6.1, z1 - 14 + Math.sin(a) * 6.1, H, 0.25, 0.25, 0.8); }
    for (const g of q.nooks) { trim(p, 'pleasure.sofa', g.x, g.z, H, 2.6, 2.4, 0.8); trim(p, 'pleasure.palm', g.x - 4.4, g.z + 2, H, 0.6, 0.6, 1); }
    for (const [i, b] of q.beds.entries()) { for (const e of [-1, 1]) trim(p, 'pleasure.palm', b.x + e * 2.6, b.z, H + 0.5, 0.6, 0.6, 1); trim(p, 'pleasure.lounger', b.x + (i % 2 ? 1.5 : -1.5), b.z + 2.7, H, 1, 0.5, 0.6); }
    const y = q.floor; for (const s of [-1, 1]) { trim(p, 'pleasure.lights', y.x, y.z + s * (y.h + 1.4), H, y.h + 1.4, 0.2, 4.6); trim(p, 'pleasure.lights', y.x + s * (y.h + 1.4), y.z, H, y.h + 1.4, 0.2, 4.6, Math.PI / 2); }
    for (let x = -X + 5; x < X - 4; x += 9) trim(p, 'pleasure.palm', x, z1 - 2, H, 0.6, 0.6, 1);
    for (const s of [-1, 1]) for (const x of [20, 34, 48]) if (x < X - 4) p.try('tree', l.x + s * x, l.z + q.D - 3, 0.8, 0.8, 0.1, false, 0, true);
  },
};
export const pleasure = { great, lesser };
export const DOOR: Doors = { great: (o) => doorAt(o, 0, bowl(o).lobby.z1), lesser: (o) => doorAt(o, 0, house(o).z1) };
export const STREET: readonly StreetFit[] = [
  { k: 'x:pleasure.lights', hx: 2.6, hz: 0.25, t: 4.6, solid: false, weight: 4 }, { k: 'x:pleasure.kiosk', hx: 1.1, hz: 1.1, t: 2.8, solid: true, weight: 2.5 }, { k: 'x:pleasure.stand', hx: 1.2, hz: 0.6, t: 2.3, solid: true, weight: 2 },
  { k: 'x:pleasure.pillar', hx: 0.4, hz: 0.4, t: 3.4, solid: true, weight: 2.5 }, { k: 'x:pleasure.planter', hx: 0.9, hz: 0.45, t: 0.6, solid: true, weight: 2 },
];
