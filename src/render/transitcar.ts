import type { Rgb } from '../core/math';
import type { HullStyle } from '../universe/civ';
import { MAKES, type Line } from '../universe/transit';
import { cabin } from '../universe/transitworks';
import { Mat, Soup, type MatId } from './streetkit';
import type { Taste, TransitSheet } from './transitsheet';

/** Carriages, inside and out. x to the right, y up from the floor, z back towards the tail: as in universe/transitworks.ts. */
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], DARK: Rgb = [0.03, 0.03, 0.035];
const dim = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

/** A box out of flat pieces. `skip` leaves out sides by letter: l r b t f k (low x, high x, bottom, top, front, back). */
export function slabBox(s: Soup, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, skip = '') {
  if (!skip.includes('t')) s.quad(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0);
  if (!skip.includes('b')) s.quad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1);
  if (!skip.includes('k')) s.quad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1);
  if (!skip.includes('f')) s.quad(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0);
  if (!skip.includes('r')) s.quad(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1);
  if (!skip.includes('l')) s.quad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0);
}

/** One carriage with everything in it but the doors. `end` is 0 for the first, 2 for the last, 1 between; `only` for one by itself. */
export function carriage(line: Line, end: 0 | 1 | 2, only: boolean, style: HullStyle, T: Taste, S: TransitSheet): Soup {
  const s = new Soup(), m = MAKES[line.mode], w = m.hw, L = m.long / 2, H = m.high, C = line.colour, cab = cabin(line.mode), use = (k: MatId, c: Rgb, i: Rgb = c, n = 1) => s.use(k, c, i, n), t = 0.09, sill = 0.92, head = 2.02;
  const nose = end === 0 || only, tail = end === 2 || only, paint = dim(C, style === 'patched' ? 0.55 : 0.8), air = line.mode === 'cable' || line.mode === 'ferry' || line.mode === 'express';
  s.block(0, 0, 0, X, Z, Y);
  // Floor, and what hangs under it.
  use(Mat.Plain, style === 'brass' || style === 'organic' ? [0.15, 0.09, 0.05] : [0.11, 0.115, 0.12]); s.quad(-w, 0, L, w, 0, L, w, 0, -L, -w, 0, -L);
  use(Mat.Metal, T.steel); slabBox(s, -w, w, -0.28, -0.01, -L, L, 't');
  if (!air) for (const z of [-L * 0.62, L * 0.62]) { use(Mat.Metal, DARK); slabBox(s, -w * 0.62, w * 0.62, line.mode === 'tram' ? -0.42 : -0.85, -0.28, z - 0.9, z + 0.9, 't'); }
  /** A stretch of side: panel, window, panel over it. Outside at `x`, inside a hand's breadth in. */
  const side = (g: number, a: number, b: number) => {
    const o = g * w, i = g * (w - t), n = Math.max(1, Math.round((b - a) / 1.55));
    use(Mat.Metal, paint); s.quad(o, -0.05, a, o, -0.05, b, o, sill, b, o, sill, a);
    use(Mat.Plain, T.body); s.quad(o * 1.003, sill - 0.2, a, o * 1.003, sill - 0.2, b, o * 1.003, sill - 0.08, b, o * 1.003, sill - 0.08, a);
    use(Mat.Metal, T.body); s.quad(o, head, a, o, head, b, o, H, b, o, H, a);
    use(Mat.Lamp, T.inner, T.inner, 0.28); s.quad(i, 0, a, i, 0, b, i, sill, b, i, sill, a); s.quad(i, head, a, i, head, b, i, H, b, i, H, a);
    use(Mat.Metal, T.metal); s.quad(o, sill, a, o, sill, b, i, sill, b, i, sill, a); s.quad(o, head, a, o, head, b, i, head, b, i, head, a);
    for (let k = 0; k <= n; k++) { const z = a + ((b - a) * k) / n; slabBox(s, Math.min(o, i), Math.max(o, i), sill, head, Math.max(a, z - 0.035), Math.min(b, z + 0.035), 'tb'); }
  };
  side(-1, -L, L);
  const cuts = m.doors.map((z) => [z - m.door, z + m.door] as const).sort((a, b) => a[0] - b[0]);
  let z0 = -L; for (const [a, b] of [...cuts, [L, L] as const]) { if (a - z0 > 0.05) side(1, z0, a); z0 = b; }
  for (const [a, b] of cuts) {
    use(Mat.Metal, T.body); s.quad(w, 2.1, a, w, 2.1, b, w, H, b, w, H, a); use(Mat.Lamp, T.inner, T.inner, 0.28); s.quad(w - t, 2.1, a, w - t, 2.1, b, w - t, H, b, w - t, H, a);
    use(Mat.Metal, T.metal); for (const z of [a, b]) slabBox(s, w - t, w + 0.02, 0, 2.1, z - 0.03, z + 0.03, 'tb');
    use(Mat.Lamp, C, C, 1.6); s.quad(w - t - 0.012, 2.12, a, w - t - 0.012, 2.12, b, w - t - 0.012, 2.17, b, w - t - 0.012, 2.17, a);
    // The edge of the floor, to be minded.
    use(Mat.Lamp, [0.9, 0.7, 0.2], C, 0.5); s.quad(w - 0.22, 0.006, b, w - 0.02, 0.006, b, w - 0.02, 0.006, a, w - 0.22, 0.006, a);
    // Something to hold on to.
    use(Mat.Metal, T.metal); for (const z of [a - 0.12, b + 0.12]) s.rod(w - 0.62, 0, z, w - 0.62, H, z, 0.02, 0.02, 6);
  }
  // Ends. The one in front is mostly window.
  for (const g of [-1, 1]) {
    const z = g * L, i = g * (L - t), out = (g < 0 && nose) || (g > 0 && tail), lean = out ? (style === 'clean' ? 0.75 : style === 'organic' ? 0.6 : style === 'crystal' ? 0.9 : 0.22) * (air ? 0.5 : 1) : 0, zz = z + g * lean, top = out ? 1.1 : sill;
    use(Mat.Metal, paint);
    if (lean) { s.quad(-w * 0.86, -0.2, zz, w * 0.86, -0.2, zz, w * 0.9, top, zz, -w * 0.9, top, zz); for (const e of [-1, 1]) s.quad(e * w, -0.2, z, e * w * 0.86, -0.2, zz, e * w * 0.9, top, zz, e * w, top, z); s.quad(-w, top, z, w, top, z, w * 0.9, top, zz, -w * 0.9, top, zz); s.quad(-w, -0.2, z, w, -0.2, z, w * 0.86, -0.2, zz, -w * 0.86, -0.2, zz); }
    else s.quad(-w, -0.2, z, w, -0.2, z, w, top, z, -w, top, z);
    use(Mat.Metal, T.body); s.quad(-w, head + 0.1, z, w, head + 0.1, z, w, H, z, -w, H, z);
    use(Mat.Lamp, T.inner, T.inner, 0.28); s.quad(-w, 0, i, w, 0, i, w, top, i, -w, top, i); s.quad(-w, head + 0.1, i, w, head + 0.1, i, w, H, i, -w, H, i);
    use(Mat.Metal, T.metal); for (const x of out ? [-w + 0.06, w - 0.06] : [-w + 0.06, -0.42, 0.42, w - 0.06]) { if (lean) s.rod(x * 0.93, top, zz, x, head + 0.1, z, 0.045, 0.045, 4); else slabBox(s, x - 0.05, x + 0.05, top, head + 0.1, Math.min(z, i), Math.max(z, i), 'tb'); }
    if (out) for (const e of [-1, 1]) { const zl = zz + g * 0.02; use(Mat.Lamp, g < 0 ? [1, 0.95, 0.82] : [0.9, 0.04, 0.02], C, g < 0 ? 9 : 4); s.quad(e * w * 0.62 - 0.17, 0.42, zl, e * w * 0.62 + 0.17, 0.42, zl, e * w * 0.62 + 0.17, 0.58, zl, e * w * 0.62 - 0.17, 0.58, zl); }
    if (out) { use(Mat.Lightbox, T.board, T.ink, 1.1); s.sign(0, H - 0.24, z + g * 0.015, 1.0, 0.11, S.lines[line.id]!, g < 0 ? Math.PI : 0); }
    // The stops, on whichever wall is solid enough, for those inside.
    if (!(g < 0 && nose)) list(s, S, line, 0, 1.36, i - g * 0.012, 0.3, g > 0 ? Math.PI : 0, -1);
  }
  // Roof and ceiling.
  use(Mat.Metal, style === 'brass' ? T.metal : dim(T.body, 0.7)); const hump = style === 'brass' ? 0.34 : 0.16;
  s.quad(-w, H, L, -w, H, -L, -w * 0.6, H + hump, -L, -w * 0.6, H + hump, L); s.quad(-w * 0.6, H + hump, L, -w * 0.6, H + hump, -L, w * 0.6, H + hump, -L, w * 0.6, H + hump, L); s.quad(w * 0.6, H + hump, L, w * 0.6, H + hump, -L, w, H, -L, w, H, L);
  for (const z of [-L, L]) s.quad(-w, H, z, w, H, z, w * 0.6, H + hump, z, -w * 0.6, H + hump, z);
  use(Mat.Lamp, T.inner, T.inner, 0.34); s.quad(-w, H - 0.06, -L, w, H - 0.06, -L, w, H - 0.06, L, -w, H - 0.06, L);
  use(Mat.Lamp, T.warm, T.warm, 3.4); for (const x of [-w * 0.45, w * 0.45]) s.quad(x - 0.07, H - 0.075, -L + 0.3, x + 0.07, H - 0.075, -L + 0.3, x + 0.07, H - 0.075, L - 0.3, x - 0.07, H - 0.075, L - 0.3);
  use(Mat.Metal, T.metal); s.rod(-w + 0.62, 2.05, -L + 0.2, -w + 0.62, 2.05, L - 0.2, 0.018, 0.018, 5); for (let z = -L + 0.7; z < L; z += 1.5) s.rod(-w + 0.62, 2.05, z, -w + 0.62, H, z, 0.012, 0.012, 4);
  // Seats: a cushion, a back and something to stand on.
  const cloth: Rgb = style === 'clean' ? [0.1, 0.16, 0.26] : dim(C, 0.45);
  for (const b of cab.slabs) if (b.k === 'bench') { const left = b.x0 < 0, back = left ? b.x0 : b.x1, f = left ? 1 : -1; use(Mat.Metal, T.steel); slabBox(s, Math.min(back, back + f * 0.36), Math.max(back, back + f * 0.36), 0, 0.34, b.z0 + 0.05, b.z1 - 0.05, 'b'); use(Mat.Cloth, cloth, dim(cloth, 0.7), 0.3); slabBox(s, b.x0, b.x1, 0.34, 0.47, b.z0, b.z1); s.quad(back + f * 0.05, 0.47, b.z0, back + f * 0.05, 0.47, b.z1, back + f * 0.02, sill, b.z1, back + f * 0.02, sill, b.z0); }
  if (line.mode === 'cable') {
    use(Mat.Metal, T.steel); s.rod(0, H, -0.5, 0, 3, 0, 0.09, 0.07, 6); s.rod(0, H, 0.5, 0, 3, 0, 0.09, 0.07, 6); slabBox(s, -0.12, 0.12, 2.86, 3.1, -0.7, 0.7);
    for (const z of [-0.5, 0.5]) { use(Mat.Metal, DARK); s.turned(0, 3, z, [[0.001, -0.06], [0.2, -0.06], [0.2, 0.06], [0.001, 0.06]], 8); }
  } else if (line.mode === 'ferry' || line.mode === 'express') {
    // Holds itself up: a keel that glows, and a fin either side.
    use(Mat.Metal, T.metal); slabBox(s, -w * 0.5, w * 0.5, -0.62, -0.28, -L * 0.8, L * 0.8, 't'); use(Mat.Lamp, C, C, 6); s.quad(-w * 0.36, -0.63, -L * 0.7, w * 0.36, -0.63, -L * 0.7, w * 0.36, -0.63, L * 0.7, -w * 0.36, -0.63, L * 0.7);
    for (const e of [-1, 1]) { use(Mat.Metal, T.steel); s.quad(e * w, H - 0.1, -L * 0.5, e * w, H - 0.1, L * 0.7, e * (w + 0.12), H + 0.9, L, e * (w + 0.05), H + 0.75, L * 0.35); use(Mat.Lamp, e < 0 ? [0.9, 0.05, 0.03] : [0.05, 0.8, 0.2], C, 5); s.bulb(e * (w + 0.12), H + 0.92, L, 0.07); }
  } else if (line.mode === 'tram' && end === 1) { use(Mat.Metal, T.steel); s.rod(-0.5, H + hump, 0.6, -0.1, H + 1.1, -0.5, 0.03); s.rod(0.5, H + hump, 0.6, 0.1, H + 1.1, -0.5, 0.03); s.rod(-0.7, H + 1.1, -0.5, 0.7, H + 1.1, -0.5, 0.035); }
  if (!nose) { use(Mat.Cloth, DARK, DARK); slabBox(s, -0.55, 0.55, 0.02, 2.1, -L - m.gap, -L, 'fk'); }
  return s;
}

/** The stops of a line on a board, top to bottom, with the line drawn beside them in its own colour. `here` is where one is standing, or -1. */
export function list(s: Soup, S: TransitSheet, line: Line, x: number, y: number, z: number, hw: number, turn: number, here: number) {
  const hh = (hw * 1024) / 400, n = line.stops.length, c = Math.cos(turn), k = Math.sin(turn), at = (e: number, o: number): [number, number] => [x + e * c - o * k, z + e * k + o * c], px = (p: number) => (p / 200 - 1) * hw, Y = (i: number) => y + hh * (1 - 2 * S.down(line.id, i));
  s.use(Mat.Lightbox, [0.78, 0.76, 0.7], [0.03, 0.035, 0.05], 0.75); s.sign(x, y, z, hw, hh, S.lists[line.id]!, turn);
  const dot = (e: number, y0: number, a: number, b: number, o: number, col: Rgb, k0: number) => { const [ax, az] = at(e - a, o), [bx, bz] = at(e + a, o); s.use(Mat.Lamp, col, col, k0); s.quad(ax, y0 - b, az, bx, y0 - b, bz, bx, y0 + b, bz, ax, y0 + b, az); };
  const e = px(40), w = hw * 0.03; dot(e, (Y(0) + Y(n - 1)) / 2, w, (Y(0) - Y(n - 1)) / 2, 0.004, line.colour, 0.9);
  if (line.loop) for (const i of [0, n - 1]) dot(e, Y(i) + (i ? -1 : 1) * hh * 0.022, w, hh * 0.022, 0.004, line.colour, 0.9);
  for (let i = 0; i < n; i++) { dot(e, Y(i), w * 1.9, w * 1.9, 0.006, i === here ? [0.95, 0.12, 0.05] : line.colour, i === here ? 3 : 0.9); dot(e, Y(i), w * 1.05, w * 1.05, 0.008, [0.95, 0.95, 0.92], 0.9); if (i === here) dot(px(200), Y(i) - hh * 0.026, hw * 0.92, 0.003, 0.004, [0.95, 0.12, 0.05], 2); }
}

/** All the doors of one carriage, shut. They slide back along the outside of it, together. */
export function doors(line: Line, T: Taste): Soup {
  const s = new Soup(), m = MAKES[line.mode], x = m.hw + 0.045; s.block(0, 0, 0, X, Z, Y);
  for (const d of m.doors) {
    const a = d - m.door - 0.03, b = d + m.door + 0.03;
    s.use(Mat.Metal, dim(line.colour, 0.95)); slabBox(s, x - 0.035, x, 0.0, 0.92, a, b); s.use(Mat.Metal, T.body); slabBox(s, x - 0.035, x, 1.94, 2.12, a, b);
    s.use(Mat.Metal, T.metal); for (const z of [a + 0.06, d, b - 0.06]) slabBox(s, x - 0.035, x, 0.92, 1.94, z - 0.05, z + 0.05, 'tb'); s.use(Mat.Lamp, T.warm, T.warm, 1.2); s.quad(x + 0.003, 0.96, a + 0.14, x + 0.003, 0.96, a + 0.2, x + 0.003, 1.5, a + 0.2, x + 0.003, 1.5, a + 0.14);
  }
  return s;
}

/** What it comes to from a few streets off: a painted box with lit windows. */
export function farCar(line: Line, T: Taste): Soup {
  const s = new Soup(), m = MAKES[line.mode], w = m.hw, L = m.long / 2, H = m.high; s.block(0, 0, 0, X, Z, Y);
  s.use(Mat.Metal, dim(line.colour, 0.8)); slabBox(s, -w, w, -0.35, 0.92, -L, L, 't'); s.use(Mat.Metal, dim(T.body, 0.8)); slabBox(s, -w, w, 2.02, H + 0.12, -L, L, 'b');
  s.use(Mat.Lamp, T.warm, T.warm, 1.3); slabBox(s, -w + 0.05, w - 0.05, 0.92, 2.02, -L + 0.05, L - 0.05, 'tb');
  if (line.mode === 'cable') { s.use(Mat.Metal, T.steel); s.rod(0, H, 0, 0, 3, 0, 0.12, 0.12, 3); }
  // Lit underneath, for those looking up.
  if (line.mode === 'express') { s.use(Mat.Lamp, T.warm, T.warm, 5); s.quad(-w * 0.5, -0.4, -L, w * 0.5, -0.4, -L, w * 0.5, -0.4, L, -w * 0.5, -0.4, L); }
  return s;
}
