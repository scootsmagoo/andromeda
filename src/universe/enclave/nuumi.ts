import { clamp } from '../../core/math';
import type { Rng } from '../../core/rng';
import { Skin, type Block } from '../cityvol';
import type { EnclaveForm } from './index';
import { Kin, ahead, facing, front, gates, middle, noted, pick4, spanOf, strung, swap, type Plot, type Rect } from './weave';

/**
 * Nuumi houses are grown from the dark half of a locked world: stalks to live in, caps to keep the sun off the street,
 * light only where somebody needs it. Seen from a roof the quarter is all caps, and the lanes are under them.
 */
const S = Skin, TAU = Math.PI * 2;
type Shape = 'broad' | 'bell' | 'point' | 'flat';
/** A cap as it stands on its stalk: gills sloping out, then skin over the top. `y` is where the gills begin. Returns its top. */
function cap(p: Kin, x: number, z: number, y: number, R: number, neck: number, shape: Shape, n = 20): number {
  const g = Math.min(1.5, R * 0.17), b = y + g;
  p.add(x, z, neck, neck, y, b, n, R / neck, S.Cap);
  const by = { broad: [[1, 0], [0.98, 0.1], [0.84, 0.3], [0.55, 0.46], [0.02, 0.54]], bell: [[1, 0], [0.96, 0.3], [0.8, 0.66], [0.48, 0.96], [0.02, 1.1]], point: [[1, 0], [0.8, 0.24], [0.42, 0.72], [0.18, 1.15], [0.02, 1.5]], flat: [[1, 0], [1.02, 0.08], [0.8, 0.2], [0.02, 0.27]] }[shape];
  p.spun(x, z, by.map(([r, h]) => [r! * R, b + h! * R] as const), S.Cap, n);
  return b + by[by.length - 1]![1]! * R;
}
/** Somebody's house: a stalk, its cap, a door toward `a`. */
function mooncap(p: Kin, x: number, z: number, r: number, h: number, a: number, over = 1.5, trade = true) {
  const g = p.r; p.next();
  p.spun(x, z, [[r * 1.12, 0], [r, 1.2], [r * 0.9, h + 0.6]], S.Stem);
  cap(p, x, z, h, r * over, r * 0.86, g.weighted([['broad', 4], ['bell', 3], ['point', 1.4]] as const));
  p.wall('x:nuumi-door', x, z, r * 1.02, a, 1.1, 0.35, 2.8);
  if (trade && r > 3.6) for (const e of g.chance(0.6) ? [-1, 1] : [1]) p.wall('x:nuumi-shop', x, z, r * 1.0, a + e * Math.min(1.1, 3.6 / r), 1.35, 0.44, 2.7, true);
}
/** Shelves of fungus up one stalk, a household on each. */
function shelves(p: Kin, x: number, z: number, m: number, h: number, a: number) {
  const g = p.r, r = m * 0.46, n = h > 26 ? 4 : 3; p.next();
  p.spun(x, z, [[r * 1.25, 0], [r, h * 0.2], [r * 0.72, h]], S.Stem);
  for (let i = 0; i < n; i++) {
    const f = (i + 1) / n, last = i === n - 1, R = m * (1.02 - 0.17 * i) * g.range(0.92, 1.05), y = h * (0.12 + 0.88 * f) - R * 0.17, k = last ? 0 : g.range(0.12, 0.26) * m, b = g.range(0, TAU);
    cap(p, x + Math.cos(b) * k, z + Math.sin(b) * k, Math.max(4.4, y), R, r * (last ? 0.76 : 0.98), last ? g.pick(['bell', 'point', 'broad'] as const) : 'flat');
  }
  p.wall('x:nuumi-door', x, z, r * 1.17, a, 1.1, 0.35, 2.8);
  for (const e of [-1, 1]) p.wall('x:nuumi-shop', x, z, r * 1.17, a + e * Math.min(1.1, 3.9 / r), 1.35, 0.44, 2.7, true);
}
/** A terrace that something has grown on: a long low wall, brackets out over the pavement at two heights, a loaf of a roof. */
function brackets(p: Kin, q: Plot, h: number) {
  const g = p.r, [hx, hz] = spanOf(q), [dx, dz] = ahead(q.a), back = 1.5, x = q.x - dx * back / 2, z = q.z - dz * back / 2, ax = hx - Math.abs(dx) * back / 2, az = hz - Math.abs(dz) * back / 2, d = q.d - back / 2; p.next();
  p.box(x, z, ax, az, 0, h, S.Stem);
  p.box(x, z, ax + 0.35, az + 0.35, h, h + 0.5, S.Cap); p.box(x, z, ax + 0.3, az + 0.3, h + 0.5, h + 1.5, S.Cap, 0.86); p.box(x, z, ax * 0.84, az * 0.84, h + 1.5, h + 2.1, S.Cap, 0.6);
  const n = Math.max(2, Math.round(q.w / 2.3)), tx = Math.cos(q.a), tz = Math.sin(q.a);
  for (let l = 0; l < (h > 8 ? 2 : 1); l++) for (let i = 0; i < n; i++) {
    const t = ((i + (l ? 0.95 : 0.5)) / n - 0.5) * 2 * q.w; if (Math.abs(t) > q.w - 1.2 || g.chance(0.12)) continue;
    const R = g.range(1.7, 2.6), y = 3.35 + l * 3.4 + g.range(-0.15, 0.3), bx = x + dx * d + tx * t, bz = z + dz * d + tz * t;
    p.drum(bx, bz, R * 0.55, y, y + 0.4, S.Cap, 1.8); p.drum(bx, bz, R, y + 0.4, y + 0.85, S.Cap, 0.62);
  }
  const m = Math.max(1, Math.round(q.w / 2.1)), door = g.int(0, m - 1);
  for (let i = 0; i < m; i++) { const t = ((i + 0.5) / m - 0.5) * 2 * q.w, X = x + dx * d + tx * t, Z = z + dz * d + tz * t; if (i === door) p.note('x:nuumi-door', X, Z, q.a, 1.1, 0.35, 2.8); else p.note('x:nuumi-shop', X, Z, q.a, 1.35, 0.44, 2.7, true); }
}
/** Bath house, hush hall, granary: a ball that has settled into the ground. */
function puffball(p: Kin, x: number, z: number, R: number, a: number) {
  p.next(); p.spun(x, z, [[R * 0.86, 0], [R, R * 0.36], [R * 0.96, R * 0.7], [R * 0.76, R * 1.04], [R * 0.42, R * 1.26], [R * 0.05, R * 1.34]], S.Cap);
  p.drum(x, z, R * 0.2, R * 1.24, R * 1.42, S.Glow, 0.7, 8);
  for (const e of [0, 2.1, 4.2]) { const b = a + e, [dx, dz] = ahead(b); p.drum(x + dx * R * 0.86, z + dz * R * 0.86, 1.9, 0, 3, S.Stem, 0.92); p.drum(x + dx * R * 0.86, z + dz * R * 0.86, 1.75, 3, 4.1, S.Cap, 0.3); p.wall('x:nuumi-door', x, z, R * 0.86 + 1.85, b, 1.1, 0.35, 2.8); }
}
/** Round houses leave corners between them: somebody always sets up a counter there. */
function gaps(p: Kin, plots: readonly Plot[]) {
  for (const q of plots) { const tx = Math.cos(q.a), tz = Math.sin(q.a), [dx, dz] = ahead(q.a); if (p.r.chance(0.8)) p.note(p.r.chance(0.6) ? 'x:nuumi-stall' : 'x:nuumi-counter', q.x + tx * q.w + dx * (q.d - 1.6), q.z + tz * q.w + dz * (q.d - 1.6), q.a, 1.5, 1.05, 2.6, true, true); }
}
/** Tall thin ones that nobody lives in: they are the trees here. */
function inkcap(p: Kin, x: number, z: number, h: number) {
  const g = p.r, r = 0.1 + h * 0.014, R = 0.7 + h * 0.14; p.next();
  p.drum(x, z, r * 1.5, 0, h, S.Stem, 0.6, 8); cap(p, x, z, h - 0.1, R, r, g.pick(['point', 'bell', 'broad'] as const), 8);
}
/** Scatter over a yard, clear of what stands there already. */
function scatter(o: Block, g: Rng, [x0, x1, z0, z1]: Rect, n: number, gap: number, f: (x: number, z: number) => void) {
  for (let i = 0; i < n; i++) { const x = g.range(x0, x1), z = g.range(z0, z1); if (!o.vols.some((v) => v.b < 4 && Math.abs(v.x - x) < v.hx + gap && Math.abs(v.z - z) < v.hz + gap)) f(x, z); }
}

export const nuumi: EnclaveForm = {
  gate(p, e) { gates(p, e, 'x:nuumi-gatepost', 'x:nuumi-gate', 8.4, 0.5); },
  block(o, r, _T, e) {
    const p = new Kin(o, r), plan = pick4(o, e), lot = o.lot, L = middle(lot), low = o.density < 0.3 ? 0.85 : 1;
    if (plan === 0) {
      // Village: mooncaps shoulder to shoulder round the edge, a lane behind them, more inside.
      const { plots, yard } = front(lot, r, 13, [10.5, 14], 3, 4), Y = middle(yard);
      for (const q of plots) mooncap(p, q.x, q.z, Math.min(q.w - 0.4, q.d - 1.4) * r.range(0.82, 0.98), r.range(5.2, 9.5) * low, q.a, r.range(1.22, 1.42));
      gaps(p, plots);
      const n = Math.max(2, Math.floor((Y.hx * 2) / 19)), m = Math.max(2, Math.floor((Y.hz * 2) / 19));
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const x = Y.x + ((i + 0.5) / n - 0.5) * 2 * Y.hx + r.range(-1.5, 1.5), z = Y.z + ((j + 0.5) / m - 0.5) * 2 * Y.hz + r.range(-1.5, 1.5); if ((i * 3 + j) % 5 === 2) for (let k = 0; k < 5; k++) inkcap(p, x + Math.cos(k * 1.257) * 3.6, z + Math.sin(k * 1.257) * 3.6, r.range(6, 12)); else mooncap(p, x, z, r.range(3.7, 5.1), r.range(5, 11), r.int(0, 3) * 1.5708, r.range(1.35, 1.6)); }
    } else if (plan === 1) {
      // Bracket rows round a bath house.
      const { plots, yard } = front(lot, r, 11, [17, 23], 2, 5), Y = middle(yard);
      for (const q of plots) brackets(p, q, r.range(6.4, 11.5) * low);
      const R = Math.min(Y.hx, Y.hz) * 0.42; puffball(p, Y.x, Y.z, R, r.int(0, 3) * 1.5708);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.26, k = R + 7.5; inkcap(p, Y.x + Math.cos(a) * k, Y.z + Math.sin(a) * k, r.range(5, 10)); }
      scatter(o, r, yard, 40, 3.2, (x, z) => mooncap(p, x, z, r.range(3, 4), r.range(4, 6), facing(Y.x - x, Y.z - z), 1.5, false));
    } else if (plan === 2) {
      // Shelf towers at the crossings of two lanes, houses at their feet.
      const n = clamp(Math.floor((L.hx * 2) / 34), 2, 4), m = clamp(Math.floor((L.hz * 2) / 34), 2, 4), w = L.hx / n, d = L.hz / m, k = Math.min(w, d);
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        const x = L.x - L.hx + (2 * i + 1) * w, z = L.z - L.hz + (2 * j + 1) * d, ox = i === 0 ? -1 : i === n - 1 ? 1 : 0, oz = ox ? 0 : j < m / 2 ? -1 : 1, a = facing(ox, oz);
        if ((i + j) % 2 === 0) { shelves(p, x, z, k * 0.74, r.range(19, 33) * low, a); for (const s of [-1, 1]) mooncap(p, x + s * (w - 4.4), z - s * (d - 4.4), 3.1, r.range(4.2, 6), a, 1.35, false); }
        else for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) mooncap(p, x + sx * (w * 0.5), z + sz * (d * 0.5), Math.min(w, d) * r.range(0.28, 0.35), r.range(5, 12) * low, facing(ox ? sx : 0, ox ? 0 : sz), r.range(1.2, 1.4));
      }
    } else {
      // Two streets of brackets back to back down the middle, mooncaps on the corners, a long garden between.
      const { plots, yard } = front(lot, r, 12, [12, 16], 2, 4.5), Y = middle(yard);
      for (const q of plots) if (q.side < 2) brackets(p, q, r.range(5.5, 9) * low); else if (Math.abs(q.at) < 0.25) shelves(p, q.x, q.z, Math.min(q.w, q.d) * 1.05, r.range(15, 22), q.a); else mooncap(p, q.x, q.z, Math.min(q.w, q.d) * 0.84, r.range(5.5, 9), q.a, 1.3);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const w = Y.hx / 3; brackets(p, { x: Y.x - Y.hx + (2 * i + 1) * w, z: Y.z + s * Y.hz * 0.52, w: w - 1.8, d: 4.6, a: facing(0, -s), at: 0, side: 0 }, r.range(5, 8)); }
      for (let i = 0; i < 9; i++) inkcap(p, Y.x + ((i + 0.5) / 9 - 0.5) * 2 * Y.hx, Y.z + (i % 2 ? 1.6 : -1.6), r.range(7, 14));
    }
  },

  /** The still garden: a pool nobody may disturb, the biggest caps in town leaning over it, and the night market under them. */
  heart(o, r) {
    const p = new Kin(o, r), L = middle(o.lot), m = Math.min(L.hx, L.hz), { x, z } = L, R = clamp(m * 0.25, 9, 16);
    p.next(); p.drum(x, z, R + 1, 0, 0.72, S.Solid, 0.98); p.drum(x, z, R, 0, 0.78, S.Water);
    // The oldest stands in the water.
    const giant = (gx: number, gz: number, h: number, C: number, shape: Shape) => { p.next(); const k = C * 0.13 + 0.5; p.note('x:nuumi-halo', gx, gz, 0, C, C, h * 0.75, false, true); p.spun(gx, gz, [[k * 1.7, 0], [k * 1.15, h * 0.12], [k, h * 0.5], [k * 0.92, h]], S.Stem); cap(p, gx, gz, h - 0.6, C, k * 0.94, shape); };
    giant(x + R * 0.3, z - R * 0.25, 31, m * 0.36, 'broad'); giant(x - R * 0.52, z + R * 0.3, 15, m * 0.17, 'bell');
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39, k = R + (i % 2 ? m * 0.17 : m * 0.3) + 3; giant(x + Math.cos(a) * k, z + Math.sin(a) * k, i % 2 ? r.range(9, 13) : r.range(17, 25), i % 2 ? r.range(5, 6.5) : r.range(9, 13), r.pick(['broad', 'bell', 'broad', 'point'] as const)); }
    // Between the ways in, a wood of smaller ones on mounds of moss.
    for (let q = 0; q < 4; q++) for (let i = 0; i < 9; i++) {
      const a = q * 1.5708 + r.range(0.3, 1.27), k = R + r.range(m * 0.22, m * 0.62), gx = x + Math.cos(a) * k, gz = z + Math.sin(a) * k, big = i < 4; if (Math.min(Math.abs(gx - x), Math.abs(gz - z)) < 8 || o.vols.some((v) => v.b < 3 && v.n === 20 && Math.hypot(v.x - gx, v.z - gz) < v.hx + 4)) continue;
      if (big) giant(gx, gz, r.range(8, 19), r.range(4, 8), r.pick(['broad', 'bell', 'point', 'flat'] as const)); else for (let j = 0; j < 4; j++) inkcap(p, gx + Math.cos(j * 1.6) * 1.9, gz + Math.sin(j * 1.6) * 1.9, r.range(4, 9));
    }
    // Houses close the corners; the four sides stay open to the street.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const cx = x + sx * (L.hx - 9.8), cz = z + sz * (L.hz - 9.8), a = facing(-sx, 0);
      shelves(p, cx, cz, 8.4, r.range(17, 26), sx * sz > 0 ? facing(0, sz) : facing(sx, 0));
      mooncap(p, cx - sx * 15.5, cz + sz * 2.6, 5, r.range(6, 9), facing(0, sz), 1.3); mooncap(p, cx + sx * 2.6, cz - sz * 15.5, 5, r.range(6, 9), facing(sx, 0), 1.3); mooncap(p, cx - sx * 11, cz - sz * 11, 3.4, r.range(4.5, 6), a, 1.5, false);
    }
    // Stalls: a ring that looks at the water, and two rows down each way in.
    const spot = (k: 'x:nuumi-stall' | 'x:nuumi-counter' | 'x:nuumi-seat' | 'x:nuumi-shrine' | 'x:nuumi-shroom', sx: number, sz: number, a: number, hx: number, hz: number, t: number, solid: boolean) => { if (!o.vols.some((v) => v.b < 3 && Math.abs(v.x - sx) < v.hx + Math.max(hx, hz) + 0.7 && Math.abs(v.z - sz) < v.hz + Math.max(hx, hz) + 0.7)) p.note(k, sx, sz, a, hx, hz, t, solid, true); };
    for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU, c = Math.cos(a), s = Math.sin(a), k = R + 3.4; if (Math.min(Math.abs(c), Math.abs(s)) < 0.2) { if (Math.min(Math.abs(c), Math.abs(s)) < 0.05) p.note('x:nuumi-shrine', x + c * (R + 1.9), z + s * (R + 1.9), facing(c, s), 0.7, 0.5, 1.7, true, true); continue; } spot('x:nuumi-seat', x + c * (R + 2.2), z + s * (R + 2.2), facing(c, s), 0.95, 0.35, 0.5, false); if (i % 2) spot('x:nuumi-stall', x + c * (k + 6), z + s * (k + 6), facing(-c, -s), 1.7, 1.1, 2.6, true); }
    for (const [ux, uz, len] of [[1, 0, L.hx], [-1, 0, L.hx], [0, 1, L.hz], [0, -1, L.hz]] as const) {
      const n = Math.floor((len - R - 9) / 4.4);
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const t = R + 11 + i * 4.4; if (t > len - 3) continue; spot(i % 3 === 2 ? 'x:nuumi-counter' : 'x:nuumi-stall', x + ux * t - uz * s * 4.1, z + uz * t + ux * s * 4.1, facing(uz * s, -ux * s), 1.7, 1.1, 2.6, true); }
      for (let i = 0; i < 3; i++) { const t = R + 9 + i * ((len - R - 10) / 3); p.note('x:nuumi-string', x + ux * t, z + uz * t, ux ? Math.PI / 2 : 0, 5.5, 0.1, 5.2, false, true); }
      p.note('x:nuumi-arch', x + ux * (len - 0.8), z + uz * (len - 0.8), ux ? Math.PI / 2 : 0, 4.6, 0.6, 7, false, true);
      for (const s of [-1, 1]) p.note('x:nuumi-post', x + ux * (len - 0.8) - uz * s * 4.6, z + uz * (len - 0.8) + ux * s * 4.6, (ux ? Math.PI / 2 : 0), 0.45, 0.45, 5, true, true);
    }
  },

  fit(p, e, heart) {
    const { o, r } = p, lot = o.lot;
    swap(p, { tree: 'x:nuumi-shroom', bench: 'x:nuumi-seat', planter: 'x:nuumi-bed', kiosk: 'x:nuumi-stall', cart: 'x:nuumi-stall', hydrant: 'x:gone', cabinet: 'x:gone', parklet: 'x:nuumi-bed', bin: 'x:nuumi-jar', post: 'x:nuumi-jar' });
    noted(p); this.gate(p, e); strung(p, 'x:nuumi-string', 7.4, 0.55);
    // What is left of the ground grows by itself.
    const n = heart ? 90 : 70;
    for (let i = 0; i < n; i++) {
      const x = r.range(lot[0] + 1.5, lot[1] - 1.5), z = r.range(lot[2] + 1.5, lot[3] - 1.5), k = r.weighted([['x:nuumi-tuft', 6], ['x:nuumi-shroom', 2], ['x:nuumi-seat', heart ? 0.4 : 1], ['x:nuumi-jar', 1.2], ['x:nuumi-bed', 1]] as const);
      const L = middle(lot); if (heart && Math.min(Math.abs(x - L.x), Math.abs(z - L.z)) < 3.4) continue;
      const [hx, hz, t, solid] = ({ 'x:nuumi-tuft': [0.7, 0.7, 0.8, false], 'x:nuumi-shroom': [0.22, 0.22, 2.5, true], 'x:nuumi-seat': [0.95, 0.35, 0.5, false], 'x:nuumi-jar': [0.35, 0.35, 1, true], 'x:nuumi-bed': [1.4, 0.45, 0.6, false] } as const)[k];
      p.try(k, x, z, hx, hz, t, solid, r.int(0, 3) * 1.5708, true);
    }
  },
};
