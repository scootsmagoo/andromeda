import type { Block, SkinId } from '../cityvol';
import { Pen, Skin } from '../cityvol';
import type { Taste } from '../cityforms';
import type { Rng } from '../../core/rng';
import type { HullStyle } from '../civ';
import { ground } from './doors';
import { about } from './harbour';
import type { CivicForm } from './index';

const S = Skin;
/** Half widths of the nave and of the aisles beside it, and where their vaults spring from. */
export const NAVE = { half: 9, spring: 11.5, rise: 8.5 }, AISLE = { spring: 7, rise: 5 };
/** The Grand Bazaar: a nave from the street gate to the guildhall, another across it, aisles in the four corners, shops all round the outside. */
export function market(o: Block) {
  const g = ground(o), X = g.W - 5, zf = g.z + g.D - 13, zb = g.z - g.D + 5, back = zb + 12, n = Math.max(2, Math.round((X - 5.5 - NAVE.half) / 14)), half = (X - 5.5 - NAVE.half) / n / 2, mid = (zf + back) / 2;
  const aisles = [-1, 1].flatMap((s) => Array.from({ length: n }, (_, i) => g.x + s * (NAVE.half + half * (2 * i + 1)))), bays = Math.round((zf - back - NAVE.half * 2) / 2 / 11), bay = ((zf - back) / 2 - NAVE.half) / bays;
  const lines = [-1, 1].flatMap((s) => Array.from({ length: bays + 1 }, (_, i) => mid + s * (NAVE.half + bay * i)));
  return { ...g, X, zf, zb, back, n, half, mid, aisles, bays, bay, lines, towers: [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => ({ x: g.x + a! * (X - 1), z: b! > 0 ? zf - 1 : zb + 1 })) };
}
/** The Caravan court: rooms over an arcade round four sides, a gate to the street, and a hall at the end. */
export function court(o: Block) {
  const g = ground(o), X = g.W - 6, zf = g.z + g.D - 10, zb = g.z - g.D + 5, deep = 9, arc = 4.4;
  return { ...g, X, zf, zb, deep, arc, in: { x: X - deep - arc, z0: zb + 12 + 1, z1: zf - deep - arc }, mid: (zf + zb + 12) / 2, wind: { x: g.x - X + 4.5, z: zb + 5, t: 34 } };
}
const WALL: Record<HullStyle, SkinId> = { brass: S.Punched, clean: S.Ribbon, patched: S.Brick, crystal: S.Curtain, organic: S.Terrace, iron: S.Punched };

function great(o: Block, rng: Rng, T: Taste) {
  const p = new Pen(o, rng), M = market(o), { X, zf, zb, half, mid } = M, wall = WALL[T.style], x = M.x, g = NAVE.half;
  // Shops round the outside, two floors, with a gate wherever a nave comes out and a door for every other aisle.
  const run = (a: number, b: number, at: number, along: boolean) => { if (b - a < 3) return; const c = (a + b) / 2, l = (b - a) / 2; if (along) { p.box(c, at, l, 2.5, 0, 4.8, S.Shop); p.box(c, at, l, 2.4, 4.8, 8, wall); p.box(c, at, l + 0.3, 2.9, 8, 8.8, S.Solid); } else { p.box(at, c, 2.5, l, 0, 4.8, S.Shop); p.box(at, c, 2.4, l, 4.8, 8, wall); p.box(at, c, 2.9, l + 0.3, 8, 8.8, S.Solid); } };
  for (const s of [-1, 1]) {
    for (const [z, k] of [[zf - 2.5, 1], [zb + 2.5, -1]] as const) { let a = g + (k > 0 ? 5 : 1); for (let i = 0; i < M.n; i++) { const c = g + half * (2 * i + 1); if (i % 2 === 0 && k > 0) { run(Math.min(x + s * a, x + s * (c - 2.6)), Math.max(x + s * a, x + s * (c - 2.6)), z, true); a = c + 2.6; } } run(Math.min(x + s * a, x + s * X), Math.max(x + s * a, x + s * X), z, true); p.next(); }
    for (const [a, b] of [[zb + 5, mid - g - 1], [mid + g + 1, zf - 5]] as const) run(a, b, x + s * (X - 2.5), false);
  }
  p.next();
  // Piers, with the nave's own walls over them.
  const post = T.style === 'patched' ? 0.55 : 0.8;
  for (const z of M.lines) for (const s of [-1, 1]) for (let i = 0; i <= M.n; i++) { if (i === M.n) continue; const w = i ? post : post + 0.35, q = x + s * (g + half * 2 * i); if (Math.abs(z - mid) < g + 0.1 && i === 0) continue; if (z > zf - 5 && i) continue; if (z < M.back + 0.5 && !i) continue; p.box(q, z, w, w, 0, i ? AISLE.spring : NAVE.spring, S.Solid); p.box(q, z, w + 0.35, w + 0.35, AISLE.spring - 0.6, AISLE.spring, S.Solid); }
  for (const s of [-1, 1]) for (const [a, b] of [[M.back, mid - g], [mid + g, zf - 1]] as const) p.box(x + s * g, (a + b) / 2, 0.45, (b - a) / 2, AISLE.spring + AISLE.rise + 0.2, NAVE.spring + 0.4, S.Solid);
  for (const s of [-1, 1]) for (const e of [-1, 1]) { p.box(x + s * (g + (X - g) / 2), mid + e * g, (X - g) / 2, 0.45, AISLE.spring + AISLE.rise + 0.2, NAVE.spring + 0.4, S.Solid); p.box(x + s * (g + 0.5), mid + e * (g + 0.5), 1.9, 1.9, 0, NAVE.spring + 5, S.Solid); }
  p.next();
  // The street gate: tall, plain, and with a great deal of sky cut out of it.
  for (const s of [-1, 1]) p.box(x + s * (g + 2), zf + 0.2, 3.4, 3.2, 0, 24, wall === S.Ribbon ? S.Solid : wall); p.box(x, zf + 0.2, g + 5.4, 3.2, 17.5, 25, S.Solid); p.box(x, zf + 0.2, g + 6, 3.8, 25, 26.2, S.Solid);
  for (const s of [-1, 1]) for (const e of [-1, 1]) p.box(x + s * (X - 1.2), mid + e * (g - 0.3), 2.6, 1.8, 0, 17, S.Solid); for (const s of [-1, 1]) p.box(x + s * (X - 1.2), mid, 2.6, g + 1.6, 14.5, 18, S.Solid);
  p.next();
  // Guildhall at the end of the nave.
  p.box(x, zb + 6, g + 3.4, 6, 0, 16, wall); p.box(x, zb + 6, g + 4, 6.5, 16, 17.2, S.Solid); p.box(x, zb + 5, g, 4.4, 17.2, 22, S.Solid, 0.8);
  p.next(); for (const t of M.towers) { p.drum(t.x, t.z, 3.2, 0, 19, S.Brick, 0.94, 8); p.drum(t.x, t.z, 3.9, 19, 20.2, S.Solid, 1, 8); p.drum(t.x, t.z, 2.4, 20.2, 24, S.Solid, 1, 8); }
}

function lesser(o: Block, rng: Rng, T: Taste) {
  const p = new Pen(o, rng), C = court(o), wall = WALL[T.style], { X, zf, zb, deep: d, arc, x } = C, gate = 5.2, lo = 5.2, hi = 10.5;
  const wing = (cx: number, cz: number, hx: number, hz: number, ax: number, az: number) => { p.box(cx, cz, hx, hz, 0, lo, S.Shop); p.box(cx + ax * arc / 2, cz + az * arc / 2, hx + Math.abs(ax) * arc / 2, hz + Math.abs(az) * arc / 2, lo, hi, wall); p.box(cx + ax * arc / 2, cz + az * arc / 2, hx + Math.abs(ax) * arc / 2 + 0.4, hz + Math.abs(az) * arc / 2 + 0.4, hi, hi + 1.1, S.Solid); };
  for (const s of [-1, 1]) { wing(x + s * (gate + (X - gate) / 2), zf - d / 2, (X - gate) / 2, d / 2, 0, -1); wing(x + s * (X - d / 2), (zf - d + zb + 12) / 2, d / 2, (zf - d - zb - 12) / 2, -s, 0); }
  // Posts of the arcade.
  const post = (a: number, b: number) => p.box(a, b, 0.5, 0.5, 0, lo, S.Solid), nz = Math.round((C.in.z1 - C.in.z0) / 6.2), nx = Math.round((C.in.x - gate) / 6.2);
  for (const s of [-1, 1]) { for (let i = 0; i <= nz; i++) post(x + s * (C.in.x + 0.4), C.in.z0 + ((C.in.z1 - C.in.z0) * i) / nz); for (let i = 0; i < nx; i++) post(x + s * (gate + 0.6 + ((C.in.x - gate) * i) / nx), C.in.z1 + 0.4); }
  p.next();
  for (const s of [-1, 1]) p.box(x + s * (gate + 2.4), zf - d / 2 + 0.4, 2.8, d / 2 + 1, 0, 17, S.Brick); p.box(x, zf - d / 2 + 0.4, gate + 5.2, d / 2 + 1, 9.5, 17, S.Brick); p.box(x, zf - d / 2 + 0.4, gate + 5.8, d / 2 + 1.6, 17, 18.2, S.Solid);
  // The hall, and the tower that catches the wind for it.
  p.next(); p.box(x, zb + 6, X, 6, 0, 13.5, wall); p.box(x, zb + 6, X + 0.4, 6.4, 13.5, 14.6, S.Solid); p.box(x, zb + 5.6, X * 0.3, 5, 14.6, 19, S.Solid, 0.9);
  const w = C.wind; p.box(w.x, w.z, 3.6, 3.6, 0, w.t - 9, S.Brick, 0.94); p.box(w.x, w.z, 4, 4, w.t - 9, w.t - 8, S.Solid); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [1, 0], [-1, 0]] as const) p.box(w.x + i * 3, w.z + j * 3, 0.35, 0.35, w.t - 8, w.t, S.Solid); p.box(w.x, w.z, 2.2, 2.2, w.t - 8, w.t, S.Metal); p.box(w.x, w.z, 4, 4, w.t, w.t + 1.2, S.Solid);
}

export const bazaar: { great: CivicForm; lesser: CivicForm } = {
  great: {
    build: great,
    fit(p) {
      const M = market(p.o), { r } = p, side = (x: number, z: number, a: number) => { if (r.chance(0.86)) p.try('stall', x, z, 1.85, 1.1, 2.6, true, a); else p.try(r.pick(['x:rugrack', 'x:jars', 'x:barrow'] as const), x, z, 1.2, 0.6, 2, true, a); };
      // Stalls with their backs to the piers, both sides of every way through, and a clear path between.
      for (const [i, x] of M.aisles.entries()) for (const [a, b] of [[M.back + 2, M.mid - NAVE.half - 2.5], [M.mid + NAVE.half + 2.5, M.zf - 8]] as const) {
        for (let z = a + 2; z < b - 1.6; z += 4.5) for (const s of [-1, 1]) side(x + s * (M.half - 2), z, s > 0 ? Math.PI / 2 : -Math.PI / 2);
        for (let z = a + 6; z < b - 4; z += 11 + (i % 3)) if (r.chance(0.5)) p.try(r.pick(['x:brazier', 'x:jars', 'x:barrow', 'table'] as const), x + r.range(-0.6, 0.6), z, 0.8, 0.6, 1.4, true, r.range(0, 3), true);
        for (let k = 0; k < M.bays; k++) p.put('x:hanglamp', x, a > M.mid ? M.mid + NAVE.half + M.bay * (k + 0.5) : M.mid - NAVE.half - M.bay * (k + 0.5), 0.1, 0.1, AISLE.spring + AISLE.rise - 0.6);
      }
      for (const e of [-1, 1]) for (let k = 0; k < M.bays; k++) { const z = M.mid + e * (NAVE.half + M.bay * (k + 0.5)); if (z > M.back + 9) for (const s of [-1, 1]) { side(M.x + s * (NAVE.half - 2.4), z - 2.3, s > 0 ? Math.PI / 2 : -Math.PI / 2); side(M.x + s * (NAVE.half - 2.4), z + 2.3, s > 0 ? Math.PI / 2 : -Math.PI / 2); } if (k && z > M.back + 9) for (const s of [-1, 1]) p.try('stall', M.x, z + s * 1.2, 1.85, 1.1, 2.6, true, s > 0 ? 0 : Math.PI); p.put('x:hanglamp', M.x, z, 0.2, 0.2, NAVE.spring + NAVE.rise - 0.8); }
      for (const s of [-1, 1]) for (let q = NAVE.half + 6; q < M.X - 9; q += 11.5) { p.put('x:hanglamp', M.x + s * q, M.mid, 0.2, 0.2, NAVE.spring + NAVE.rise - 0.8); for (const e of [-1, 1]) { side(M.x + s * (q - 2.3), M.mid + e * (NAVE.half - 2.4), e > 0 ? Math.PI : 0); side(M.x + s * (q + 2.3), M.mid + e * (NAVE.half - 2.4), e > 0 ? Math.PI : 0); } }
      // Under the dome: the well everybody arranges to meet at.
      p.put('pool', M.x, M.mid, 3, 3, 0.6, true, 0.01); p.put('jet', M.x, M.mid, 0.5, 0.5, 3.4); for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.5; p.put('bench', M.x + Math.cos(a) * 5.2, M.mid + Math.sin(a) * 5.2, 1.1, 0.35, 0.5, false, a - Math.PI / 2); }
      for (const s of [-1, 1]) for (const k of [16, 30, 44]) { p.try('x:barrow', M.x + s * k, M.zf + 6.5, 1.15, 0.6, 1.9, true, 0); p.try(k === 30 ? 'x:brazier' : 'x:jars', M.x + s * (k + 6), M.zf + 6.5, 0.9, 0.5, 1.1, true, 0); }
    },
  },
  lesser: {
    build: lesser,
    fit(p) {
      const C = court(p.o), { r } = p, m = C.mid;
      p.put('pool', C.x, m, 5, 5, 0.6, true, 0.01); p.put('jet', C.x, m, 0.8, 0.8, 4);
      for (const s of [-1, 1]) for (const e of [-1, 1]) { p.try('x:awning', C.x + s * C.in.x * 0.62, m + e * 14, 3, 2.6, 3.2, false, 0); p.try('tree', C.x + s * 10, m + e * 9, 0.9, 0.9, 0.1); p.try('x:sled', C.x + s * C.in.x * 0.3, m + e * 20, 3.6, 1.4, 2.6, true, r.range(-0.2, 0.2), true); }
      p.put('string', C.x, m - 11, C.in.x * 0.7, 0.1, 5); p.put('string', C.x, m + 11, C.in.x * 0.7, 0.1, 5);
      about(p, 40, [['x:jars', 3, 0.9, 0.5, 1.1, true], ['x:barrow', 2, 1.15, 0.6, 1.9, true], ['x:rugrack', 2, 1.2, 0.4, 2, true], ['x:brazier', 1.4, 0.4, 0.4, 1.2, true], ['x:sled', 1, 3.6, 1.4, 2.6, true], ['crates', 1, 1.1, 0.8, 1.5, true]], [C.x - C.in.x + 3, C.x + C.in.x - 3, C.in.z0 + 9, C.in.z1 - 3]);
      for (const s of [-1, 1]) p.try('lamp', C.x + s * 8, C.zf + 4, 0.2, 0.2, 4.2);
    },
  },
};
