import { clamp, lerp } from '../core/math';
import type { Rng } from '../core/rng';
import type { CityLook } from './citylook';
import type { HullStyle } from './civ';
import { Pen, Skin, type Block, type SkinId, type Ward } from './cityvol';

/** Building forms: what each people puts on a plot, by neighbourhood. Everything stays inside the plot, off the pavement. */

export type Rect = readonly [number, number, number, number];
/** Who builds here: their style, the town's look, the usual roof height. */
export interface Taste { style: HullStyle; look: CityLook; H: number; world: boolean; /** Venar Prime. */ prime?: boolean }
type Mix = readonly (readonly [SkinId, number])[];
const S = Skin;

const LOW: Record<HullStyle, Mix> = {
  brass: [[S.Brick, 5], [S.Punched, 5]], clean: [[S.Ribbon, 4], [S.Punched, 3], [S.Curtain, 2]], patched: [[S.Industrial, 5], [S.Punched, 2], [S.Brick, 2], [S.Metal, 0.7]],
  crystal: [[S.Crystal, 5], [S.Curtain, 2]], organic: [[S.Terrace, 5], [S.Punched, 2], [S.Wood, 1]],
  iron: [[S.Punched, 6], [S.Brick, 1]],
};
const HIGH: Record<HullStyle, Mix> = {
  brass: [[S.Punched, 6], [S.Brick, 3], [S.Ribbon, 1]], clean: [[S.Curtain, 5], [S.Ribbon, 4], [S.Punched, 1.5]], patched: [[S.Industrial, 5], [S.Ribbon, 2], [S.Punched, 2]],
  crystal: [[S.Crystal, 6], [S.Curtain, 3]], organic: [[S.Terrace, 6], [S.Ribbon, 2]],
  iron: [[S.Punched, 6], [S.Curtain, 1]],
};
const TRIM: Record<HullStyle, SkinId> = { brass: S.Metal, clean: S.Solid, patched: S.Metal, crystal: S.Crystal, organic: S.Green, iron: S.Solid };

export const box = ([x0, x1, z0, z1]: Rect) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2 });
export const inset = ([x0, x1, z0, z1]: Rect, d: number): Rect => [x0 + d, x1 - d, z0 + d, z1 - d];

export const sign = (g: Rng) => (g.chance(0.5) ? 1 : -1);
function shuffle<V>(g: Rng, a: V[]): V[] {
  for (let i = a.length - 1; i > 0; i--) { const j = g.int(0, i); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
}

/** Cuts a plot in two until the pieces are the right size, leaving alleys. */
export function split([x0, x1, z0, z1]: Rect, min: number, gap: number, rng: Rng, out: Rect[] = []): Rect[] {
  const w = x1 - x0, d = z1 - z0, long = Math.max(w, d);
  if (long < min * 2 + gap || (long < min * 3 && rng.chance(0.18))) {
    out.push([x0, x1, z0, z1]);
    return out;
  }
  const c = clamp(rng.range(0.36, 0.64) * long, min, long - min);
  if (w > d) {
    split([x0, x0 + c - gap / 2, z0, z1], min, gap, rng, out);
    split([x0 + c + gap / 2, x1, z0, z1], min, gap, rng, out);
  } else {
    split([x0, x1, z0, z0 + c - gap / 2], min, gap, rng, out);
    split([x0, x1, z0 + c + gap / 2, z1], min, gap, rng, out);
  }
  return out;
}

export function build(o: Block, rng: Rng, T: Taste) {
  const p = new Pen(o, rng), lot = o.lot, { style, H } = T;
  // On a city world every people also builds plain housing.
  const t: Taste = T.world && style !== 'clean' && rng.chance(0.2) ? { ...T, style: 'clean' } : T;
  const each = (min: number, gap: number, f: (r: Rect, h: number, i: number) => void) => split(lot, min, gap, rng).forEach((r, i) => { p.next(); f(r, H * rng.range(0.55, 1.4), i); });
  const w: Ward = o.ward;
  if (w === 'suburb') return suburb(p, lot, t);
  if (w === 'works') return works(p, lot, t);
  if (w === 'old') return t.style === 'patched' ? each(24, 5, (r, h) => stack(p, r, h, t)) : terraces(p, lot, t, o.density);
  if (w === 'core') {
    let square = rng.chance(0.4);
    return each(52, 10, (r, h, i) => {
      if (square && i && r[1] - r[0] < 90) { square = false; return pocket(p, r, t); }
      if (t.style === 'patched' && rng.chance(0.5)) return stack(p, r, h, t);
      if (t.style === 'crystal' && rng.chance(0.45)) return cluster(p, r, h, t);
      tower(p, r, h, t);
    });
  }
  if (w === 'market' && t.style === 'brass') return terraces(p, lot, t, o.density);
  if (w === 'garden') {
    return each(54, 20, (r, h) => {
      const q = inset(r, 6);
      if (h < 14 && t.style !== 'crystal') return villa(p, q, t);
      if (t.style === 'crystal') return cluster(p, q, h, t);
      if (t.style === 'organic' || rng.chance(0.6)) stepped(p, q, h, t);
      else court(p, q, h, t);
    });
  }
  const min = t.style === 'patched' ? (H > 45 ? 38 : 27) : H > 45 ? 50 : 42;
  each(min, t.style === 'patched' ? 5 : 9, (r, h) => {
    const k = rng.next();
    if (t.style === 'patched') return k < 0.8 ? stack(p, r, h, t) : court(p, r, h, t);
    if (t.style === 'crystal') return k < 0.6 ? cluster(p, r, h, t) : k < 0.8 ? court(p, r, h, t) : tower(p, r, h, t);
    if (t.style === 'organic') return k < 0.65 ? mushroom(p, r, h, t) : k < 0.8 ? stepped(p, r, h, t) : k < 0.93 ? court(p, r, h, t) : pocket(p, r, t);
    if (h > 42) return tower(p, r, h, t);
    if (k < 0.4) court(p, r, h, t);
    else if (k < 0.62) stepped(p, r, h, t);
    else if (k < 0.92) slabs(p, r, h, t);
    else pocket(p, r, t);
  });
}

// ---------------------------------------------------------------------------------------------
// Tall.

/** Podium of shops, a terrace garden, a shaft in one of several plans, and something on top. */
export function tower(p: Pen, r: Rect, h: number, T: Taste) {
  const { x, z, hx, hz } = box(r), g = p.r, m = Math.min(hx, hz), st = T.style, trim = TRIM[st];
  const skin = g.weighted(h > 40 ? HIGH[st] : LOW[st]), pod = clamp(h * g.range(0.1, 0.2), 6, 24);
  if (T.look.lively > 0.5) {
    p.box(x, z, hx, hz, 0, 5.2, S.Shop);
    p.box(x, z, hx - 0.6, hz - 0.6, 5.2, pod, st === 'brass' ? S.Punched : S.Ribbon);
  } else p.box(x, z, hx, hz, 0, pod, st === 'brass' ? S.Punched : S.Ribbon);
  if (T.look.green > g.next()) p.box(x, z, hx - 2.4, hz - 2.4, pod, pod + 0.7, S.Green);
  const ax = Math.min(hx * 0.8, m * 1.2), az = Math.min(hz * 0.8, m * 1.2), k = g.next();
  let top = h, w = m * 0.4;
  if (k < 0.24) {
    // A bundle of tubes, each stopping at its own height.
    const q = Math.min(ax, az) * 0.5, order = shuffle(g, [1, g.range(0.72, 0.9), g.range(0.5, 0.7), g.range(0.32, 0.55)]);
    for (let i = 0; i < 4; i++) p.box(x + (i & 1 ? q : -q) * 0.98, z + (i & 2 ? q : -q) * 0.98, q, q, pod, h * order[i]!, skin);
    const i = order.indexOf(1);
    return crown(p, x + (i & 1 ? q : -q) * 0.98, z + (i & 2 ? q : -q) * 0.98, q, q, h, 4, T, h);
  }
  if (k < 0.44) {
    // Two slabs crossed, one higher.
    const t2 = h * g.range(0.72, 0.92);
    p.box(x, z, ax, az * 0.42, pod, h, skin);
    p.box(x, z, ax * 0.42, az, pod, t2, skin);
    p.box(x, z, ax * 0.42, az * 0.41, h, h + 4, trim === S.Green ? S.Solid : trim);
    w = Math.min(ax, az) * 0.3;
    top = h + 4;
  } else if (k < 0.62) {
    // A thin blade against a taller fin.
    const long = ax > az ? 1 : 0, bx = long ? ax : ax * 0.4, bz = long ? az * 0.4 : az, s = sign(g);
    p.box(x, z, bx, bz, pod, h, skin);
    p.box(x + (long ? s * bx * 0.55 : bx + 0.8), z + (long ? bz + 0.8 : s * bz * 0.55), long ? bx * 0.12 : 1, long ? 1 : bz * 0.12, pod, h * 1.1, S.Solid);
    w = Math.min(bx, bz) * 0.7;
  } else if (k < 0.8) {
    // Round or many-sided, narrowing.
    const n = g.pick([20, 8, 6]), q = Math.min(ax, az), at = h * g.range(0.55, 0.75);
    p.drum(x, z, q, pod, at, skin, g.range(0.88, 1), n);
    p.drum(x, z, q * 0.76, at, at + 5, S.Metal, 1, n);
    p.drum(x, z, q * 0.84, at + 5, h, skin, g.range(0.7, 1), n);
    return crown(p, x, z, q * 0.6, q * 0.6, h, n, T, h);
  } else {
    // Setbacks, with a dark open floor under each.
    const steps = h > 80 ? 3 : 2;
    let b = pod, q = 1;
    for (let i = 0; i < steps; i++) {
      const t = i === steps - 1 ? h : lerp(pod, h, (i + 1) / steps + g.range(-0.08, 0.14));
      p.box(x, z, ax * q, az * q, b, t, skin);
      if (i < steps - 1 && t > 40) p.box(x, z, ax * q * 0.74, az * q * 0.74, t, (b = t + 4.5), S.Metal); else b = t;
      q *= g.range(0.7, 0.86);
    }
    return crown(p, x, z, ax * q, az * q, h, 4, T, h);
  }
  crown(p, x, z, w, w, top, 4, T, h);
}

/** The top of a tower, which is most of what anyone sees of it. */
function crown(p: Pen, x: number, z: number, hx: number, hz: number, t: number, n: number, T: Taste, h: number) {
  const g = p.r, m = Math.min(hx, hz), st = T.style, k = g.next();
  if (st === 'crystal') return p.drum(x, z, m * 0.8, t, t + m * g.range(2, 4), S.Crystal, 0.06, 6);
  if (st === 'brass') {
    if (k < 0.5) { p.add(x, z, m * 0.82, m * 0.82, t, t + m * 0.5, 8, 1, S.Punched); return p.mast(x, z, 0.5, p.dome(x, z, m * 0.78, t + m * 0.5, S.Metal, 1.15, 2) - 1, t + m * 1.4 + h * 0.08); }
    p.add(x, z, hx * 0.94, hz * 0.94, t, t + m * 1.3, 4, 0.18, S.Metal);
    return p.mast(x, z, 0.5, t + m, t + m * 1.3 + h * 0.08);
  }
  if (st === 'organic') { p.drum(x, z, m, t, t + m * 0.6, S.Green, 0.6); return; }
  if (k < 0.55) {
    // Glass lantern, then a mast.
    p.add(x, z, hx * 0.72, hz * 0.72, t, t + clamp(h * 0.07, 4, 14), n, 1, st === 'patched' ? S.Metal : S.Curtain);
    if (h > 60) p.mast(x, z, clamp(h * 0.007, 0.5, 2), t + 4, t + h * g.range(0.14, 0.28));
  } else if (k < 0.78 && n === 4) {
    // Walls carried up past the roof on two sides.
    const u = clamp(h * 0.08, 4, 16);
    p.box(x, z - hz * 0.94, hx, hz * 0.05, t, t + u, S.Solid);
    p.box(x, z + hz * 0.94, hx, hz * 0.05, t, t + u * 0.7, S.Solid);
    p.box(x, z, hx * 0.5, hz * 0.5, t, t + 4, S.Metal);
  } else {
    // A saucer on a neck: restaurant, or somewhere to set down a small ship.
    p.drum(x, z, m * 0.3, t, t + 8, S.Metal);
    p.drum(x, z, m * 0.4, t + 6, t + 8.5, S.Solid, 2.4);
    p.drum(x, z, m * 0.96, t + 8.5, t + 12, S.Curtain, 0.95);
    if (h > 90) p.mast(x, z, 0.8, t + 12, t + 12 + h * 0.12);
  }
}

/** Hulls and hold sections, stacked as they arrived. */
function stack(p: Pen, r: Rect, h: number, T: Taste) {
  const [x0, x1, z0, z1] = r, g = p.r, big = h > 45;
  let { x: cx, z: cz, hx: ax, hz: az } = box(r), b = 0, i = 0;
  if (T.look.lively > 0.7 && g.chance(0.55)) { p.box(cx, cz, ax, az, 0, 4.8, S.Shop); b = 4.8; ax -= 0.5; az -= 0.5; }
  while (b < h) {
    const t = b + g.range(5, 13) * (big ? 1.9 : 1.1);
    if (i++) p.next();
    p.add(cx, cz, ax, az, b, t, g.chance(0.84) ? 4 : 8, g.chance(0.2) ? 0.88 : 1, g.weighted(LOW.patched));
    const nx = ax * g.range(0.66, 1), nz = az * g.range(0.66, 1);
    // Some storeys stick out over the one below, a little.
    cx = clamp(cx + g.range(-1, 1) * (ax - nx + 1.6), x0 + nx, x1 - nx);
    cz = clamp(cz + g.range(-1, 1) * (az - nz + 1.6), z0 + nz, z1 - nz);
    ax = nx; az = nz; b = t;
    if (ax < 4 || az < 4) break;
  }
  const k = g.next();
  if (k < 0.3) {
    // Water tower.
    for (const s of [-1, 1]) p.box(cx + s * 1.7, cz, 0.18, 1.8, b, b + 5, S.Metal);
    p.drum(cx, cz, 2.6, b + 5, b + 9.5, S.Wood, 0.96);
    p.drum(cx, cz, 2.8, b + 9.5, b + 11.2, S.Metal, 0.1);
  }
  else if (k < 0.64) {
    // A crane nobody took down.
    const l = Math.min(ax * 0.9, 14), u = b + g.range(12, 22);
    p.box(cx - l * 0.4, cz, 0.7, 0.7, b, u + 4, S.Metal);
    p.box(cx + l * 0.1, cz, l, 0.5, u, u + 1.1, S.Metal);
  } else p.drum(cx + ax * 0.4, cz - az * 0.4, 1.1, b, b + g.range(6, 18), S.Metal, 0.7, 8);
}

/** Grown spires on a common plinth: slender whatever their height. */
function cluster(p: Pen, r: Rect, h: number, T: Taste) {
  // Low ones do not sprawl.
  const c = box(r), most = 9 + h * 0.8, { x, z } = c, hx = Math.min(c.hx, most), hz = Math.min(c.hz, most), g = p.r, m = Math.min(hx, hz), top = h * 1.3, w0 = Math.min(m * 0.5, 3.4 + top * 0.11), a0 = g.range(0, 6.28), k = g.next();
  if (T.look.lively > 0.6 && g.chance(0.6)) p.box(x, z, hx, hz, 0, 5, S.Shop, 0.97);
  else p.box(x, z, hx, hz, 0, 1.1, S.Solid, 0.98);
  if (k < 0.25) {
    // Facets shoulder to shoulder, like one stone split by frost.
    const n = g.int(3, 4), long = hx > hz;
    for (let i = 0; i < n; i++) {
      const f = ((i + 0.5) / n - 0.5) * 2, t = top * [0.62, 1, 0.8, 0.45][(i + (n === 3 ? 0 : 3)) % 4]! * g.range(0.85, 1.1), w = (long ? hx : hz) / n;
      p.add(x + (long ? f * hx * 0.9 : 0), z + (long ? 0 : f * hz * 0.9), long ? w * 1.1 : hx * 0.62, long ? hz * 0.62 : w * 1.1, 1.1, t, 4, g.range(0.3, 0.75), S.Crystal);
    }
    return;
  }
  p.drum(x, z, w0, 1.1, top, S.Crystal, g.range(0.05, 0.16), 6);
  const n = g.int(4, 6);
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * 6.28, t = top * g.range(0.2, 0.72), w = Math.min(m * 0.26, 1.8 + t * 0.1), d = Math.min(m - w * 1.2, w0 + w * g.range(0.1, 2.4));
    p.drum(x + Math.cos(a) * d, z + Math.sin(a) * d, w, 1.1, t, S.Crystal, g.range(0.03, 0.14), 6);
  }
  if (k > 0.86) {
    // A shard that never came down.
    const q = w0 * 0.55, y = top * 1.04;
    p.drum(x, z, q * 0.1, y, y + q * 2.2, S.Crystal, 10, 6);
    p.drum(x, z, q, y + q * 2.2, y + q * 4, S.Crystal, 0.08, 6);
  }
}

/** Round decks on a stalk or a stump, each with its own garden. */
function mushroom(p: Pen, r: Rect, h: number, T: Taste) {
  const { x, z, hx, hz } = box(r), g = p.r, m = Math.min(hx, hz), k = g.next();
  if (k < 0.45 || h < 24) {
    // A stump: drum on drum, growing in, under a green dome.
    const tiers = clamp(Math.round(h / 12), 1, 5), n = g.chance(0.75) ? 20 : 8;
    let ax = Math.min(hx, m * 1.35), az = Math.min(hz, m * 1.35), b = 0;
    for (let i = 0; i < tiers; i++) {
      const t = b + (h / tiers) * g.range(0.8, 1.2);
      p.add(x, z, ax, az, b, t, n, i ? 1 : 0.94, T.look.lively > 0.7 && !i && h > 20 ? S.Ribbon : S.Terrace);
      const q = g.range(0.72, 0.9);
      ax *= q; az *= q; b = t;
    }
    p.add(x, z, ax, az, b, b + m * 0.22, 20, 0.72, S.Green);
    p.add(x, z, ax * 0.72, az * 0.72, b + m * 0.22, b + m * 0.34, 20, 0.2, S.Green);
    if (hx > hz * 1.5 || hz > hx * 1.5) for (const s of [-1, 1]) p.drum(x + (hx > hz ? s * (hx - m * 0.3) : 0), z + (hx > hz ? 0 : s * (hz - m * 0.3)), m * 0.28, 0, h * g.range(0.3, 0.6), S.Terrace, 0.9);
    return;
  }
  // Caps, one over another, off centre.
  const caps = h > 60 ? 3 : 2;
  p.drum(x, z, m * 0.62, 0, 5, S.Shop, 0.8);
  p.drum(x, z, m * 0.3, 5, h, S.Wood, 0.8);
  for (let i = 0; i < caps; i++) {
    const y = h * ((i + 1) / caps) - h * 0.14, q = m * (0.86 - i * 0.2), a = g.range(0, 6.28), dx = Math.cos(a) * m * 0.1, dz = Math.sin(a) * m * 0.1, u = clamp(h * 0.09, 4, 12);
    if (y - u < 7.5) continue;
    p.drum(x + dx, z + dz, q * 0.4, y - u, y, S.Wood, 2.45);
    p.drum(x + dx, z + dz, q, y, y + u, S.Terrace, 0.94);
    p.drum(x + dx, z + dz, q * 0.9, y + u, y + u + q * 0.22, S.Green, 0.5);
  }
}

// ---------------------------------------------------------------------------------------------
// Middling.

/** Wings of different heights round a green court, a tower on one corner. */
function court(p: Pen, r: Rect, h: number, T: Taste) {
  const { x, z, hx, hz } = box(r), g = p.r, m = Math.min(hx, hz), d = clamp(m * 0.3, 5, 9), st = T.style, skin = g.weighted(LOW[st] as Mix), open = g.int(0, 3);
  if (m < 15) return void p.box(x, z, hx, hz, 0, h, skin);
  const shops = T.look.lively > 0.6;
  const wing = (cx: number, cz: number, wx: number, wz: number, i: number) => {
    const t = i === open ? Math.min(6, h * 0.4) : Math.max(5, h * g.range(0.6, 1));
    if (shops && t > 9 && i < 2) { p.box(cx, cz, wx, wz, 0, 4.6, S.Shop); p.box(cx, cz, wx - 0.3, wz - 0.3, 4.6, t, skin); } else p.box(cx, cz, wx, wz, 0, t, i === open ? S.Shop : skin);
    if (i !== open && g.chance(0.5)) roof(p, cx, cz, wx, wz, t, T);
  };
  wing(x, z - hz + d, hx, d, 0);
  wing(x, z + hz - d, hx, d, 1);
  wing(x - hx + d, z, d - 0.1, hz - d * 2, 2);
  wing(x + hx - d, z, d - 0.1, hz - d * 2, 3);
  const sx = sign(g), sz = sign(g), t = h * g.range(1.2, 1.7), tx = x + sx * (hx - d), tz = z + sz * (hz - d);
  p.box(tx, tz, d + 0.25, d + 0.25, 0, t, skin);
  crown(p, tx, tz, d, d, t, 4, T, t);
  const ix = hx - d * 2 - 2, iz = hz - d * 2 - 2;
  if (ix > 3 && iz > 3) {
    p.box(x, z, ix, iz, 0, 0.35, S.Green);
    if (ix > 6 && iz > 6) p.drum(x, z, Math.min(ix, iz) * 0.3, 0.35, 0.6, S.Water);
  }
}

/** Terraces stepping back from the sun side, planted all the way up. */
function stepped(p: Pen, r: Rect, h: number, T: Taste) {
  const { x, z, hx, hz } = box(r), g = p.r, n = clamp(Math.round(h / 9), 2, 6), long = hx > hz, s = sign(g);
  let a = long ? hx : hz, c = 0;
  const skin = g.chance(0.7) ? S.Terrace : g.weighted(LOW[T.style]), cut = a * g.range(0.55, 0.8) / n;
  for (let i = 0; i < n; i++) {
    const b = (h / n) * i, u = (h / n) * (i + 1), w = (long ? hz : hx) * (1 - i * 0.05);
    p.box(x + (long ? c : 0), z + (long ? 0 : c), long ? a : w, long ? w : a, b, u, !i && T.look.lively > 0.6 ? S.Shop : skin);
    a -= cut; c += s * cut;
  }
  roof(p, x + (long ? c - s * cut : 0), z + (long ? 0 : c - s * cut), long ? a : hx * 0.7, long ? hz * 0.7 : a, h, T);
}

/** Two or three slabs on a shared deck of shops, with gardens between and a bridge. */
function slabs(p: Pen, r: Rect, h: number, T: Taste) {
  const { x, z, hx, hz } = box(r), g = p.r, long = hx > hz, a = long ? hx : hz, w = long ? hz : hx, n = a > 34 ? 3 : 2, d = Math.min(8, a / n * 0.52), skin = g.weighted(LOW[T.style]);
  p.box(x, z, hx, hz, 0, 5, S.Shop);
  p.box(x, z, hx - 1.5, hz - 1.5, 5, 5.5, S.Green);
  let low = 1e9;
  for (let i = 0; i < n; i++) {
    const c = ((i + 0.5) / n - 0.5) * 2 * (a - 1), t = Math.max(9, h * g.range(0.7, 1.3)), s = w * g.range(0.7, 0.95);
    low = Math.min(low, t);
    p.box(x + (long ? c : 0), z + (long ? 0 : c), long ? d : s, long ? s : d, 5, t, skin);
    if (g.chance(0.7)) roof(p, x + (long ? c : 0), z + (long ? 0 : c), long ? d : s, long ? s : d, t, T);
  }
  if (low > 16) p.box(x, z, long ? a - d : 1.6, long ? 1.6 : a - d, low * 0.6, low * 0.6 + 3.4, S.Curtain);
}

/** What goes on an ordinary roof. */
function roof(p: Pen, x: number, z: number, hx: number, hz: number, t: number, T: Taste) {
  const g = p.r, k = g.next(), m = Math.min(hx, hz), st = T.style;
  if (st === 'brass') {
    if (k < 0.45) return p.box(x, z, hx * 0.985, hz * 0.96, t, t + 3.8, S.Metal, 0.6);
    if (k < 0.7) { p.box(x, z, hx * 0.985, hz * 0.98, t, t + 4.6, S.Wood, 0.42); return p.box(x + hx * 0.5, z, 0.8, 0.8, t, t + 6, S.Brick); }
    if (k < 0.85) { p.drum(x, z, m * 0.72, t, t + 3.4, S.Punched); p.dome(x, z, m * 0.72, t + 3.4, S.Metal, 1.1, 2); return; }
    return p.box(x, z, hx * 0.5, hz * 0.5, t, t + 3, S.Solid);
  }
  if (st === 'crystal') return p.drum(x, z, m * 0.8, t, t + m * 1.8, S.Crystal, 0.1, 6);
  if (st === 'organic') return p.add(x, z, hx * 0.9, hz * 0.9, t, t + m * 0.4, 20, 0.6, S.Green);
  if (st === 'patched') return k < 0.5 ? p.drum(x + hx * 0.4, z, Math.min(2.4, m * 0.6), t, t + 4.4, S.Metal, 0.96) : p.box(x, z, hx * 0.8, hz * 0.7, t, t + 2.6, S.Metal, 0.7);
  if (k < T.look.green * 0.6) p.box(x, z, hx - 1, hz - 1, t, t + 0.8, S.Green);
  p.box(x, z, hx * 0.62, hz * 0.62, t, t + 4, S.Curtain);
  if (k > 0.5) p.box(x + hx * 0.4, z, hx * 0.14, hz * 0.3, t, t + 6, S.Solid);
}

/** Rows of narrow houses round a shared court: no two alike, shops along the busy sides. */
function terraces(p: Pen, lot: Rect, T: Taste, density: number) {
  const g = p.r, [x0, x1, z0, z1] = lot, dep = g.range(11, 15), H = T.H, st = T.style, wide = T.look.temper === 'old' ? [17, 27] as const : [21, 34] as const;
  const row = (a0: number, a1: number, at: number, along: boolean, out: number) => {
    const n = Math.max(2, Math.round((a1 - a0) / g.range(wide[0], wide[1]))), shop = g.chance(T.look.lively);
    if (shop) { p.next(); const c = (a0 + a1) / 2, l = (a1 - a0) / 2; if (along) p.box(c, at, l, dep / 2, 0, 4.7, S.Shop); else p.box(at, c, dep / 2, l, 0, 4.7, S.Shop); }
    let a = a0;
    for (let i = 0; i < n; i++) {
      const e = i === n - 1 ? a1 : a0 + ((a1 - a0) * (i + 1 + g.range(-0.22, 0.22))) / n, end = along && (i === 0 || i === n - 1);
      const h = Math.max(7, H * g.range(0.6, 1.25)) * (end ? 1.15 : 1), hw = (e - a) / 2, c = (a + e) / 2, back = shop ? 0.35 : g.pick([0, 0, 0.6, 1.4]), d = dep / 2 - back / 2, w = at + (out * back) / 2;
      a = e;
      if (g.chance(0.05)) continue;
      p.next();
      const b = shop ? 4.7 : 0, put = (u: number, hu: number, hd: number, lo: number, hi: number, sk: SkinId, tp = 1, nn = 4) => (along ? p.add(c + u, w, hu, hd, lo, hi, nn, tp, sk) : p.add(w, c + u, hd, hu, lo, hi, nn, tp, sk));
      put(0, hw - (shop ? 0.3 : 0), d, b, h, g.weighted(LOW[st]));
      const k = g.next(), m = Math.min(hw, d);
      if (end && k < 0.6 && st !== 'organic') {
        // Corner turret under a cap.
        const u = (i ? 1 : -1) * (hw - 4.4);
        put(u, 4, 4, h, h + 4.5, S.Punched, 1, 8);
        put(u, 4.4, 4.4, h + 4.5, h + 10.5, st === 'crystal' ? S.Crystal : S.Metal, 0.12, 8);
      } else if (st !== 'brass') { if (k < 0.75) roof(p, along ? c : w, along ? w : c, along ? hw : d, along ? d : hw, h, T); }
      else if (k < 0.3) put(0, hw * 0.985, d * 0.96, h, h + 3.8, S.Metal, 0.55);
      else if (k < 0.62) { put(0, hw * 0.985, d * 0.98, h, h + 4.8, S.Wood, 0.4); put(hw * 0.7, 0.8, 0.8, h, h + 6.4, S.Brick); }
      else if (k < 0.8) {
        // Stepped gable to the street.
        put(0, hw * 0.66, d * 0.97, h, h + 2.6, S.Wood);
        put(0, hw * 0.34, d * 0.95, h + 2.6, h + 5, S.Wood);
      } else if (k < 0.9) { put(0, m * 0.7, m * 0.7, h, h + 3.6, S.Punched, 1, 20); put(0, m * 0.7, m * 0.7, h + 3.6, h + 3.6 + m * 0.7, S.Metal, 0.35, 20); }
    }
  };
  row(x0, x1, z0 + dep / 2, true, 1);
  row(x0, x1, z1 - dep / 2, true, -1);
  row(z0 + dep, z1 - dep, x0 + dep / 2, false, 1);
  row(z0 + dep, z1 - dep, x1 - dep / 2, false, -1);
  p.next();
  middle(p, inset(lot, dep + 8), T, density);
}

/** What a court of terraces keeps to itself. */
function middle(p: Pen, r: Rect, T: Taste, density: number) {
  const { x, z, hx, hz } = box(r), g = p.r, m = Math.min(hx, hz), H = T.H, k = g.next() - (density - 0.4) * 0.35;
  if (m < 9) return;
  if (k < 0.2) {
    // Guildhall: stepped stone round a dome.
    const h = Math.max(16, H * g.range(1, 1.5)), q = m * 0.82;
    p.box(x, z, q, q, 0, h * 0.36, S.Punched);
    p.box(x, z, q * 0.72, q * 0.72, h * 0.36, h * 0.62, S.Brick);
    p.drum(x, z, q * 0.5, h * 0.62, h * 0.82, S.Punched, 1, 8);
    p.mast(x, z, 0.5, p.dome(x, z, q * 0.48, h * 0.82, T.style === 'organic' ? S.Green : S.Metal, 1.1) - 1, h + q * 0.5 + 8);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) p.box(x + a * q * 0.86, z + b * q * 0.86, 2.6, 2.6, h * 0.36, h * 0.58, S.Metal, 0.1);
  } else if (k < 0.4) {
    // A long hall and its bell tower.
    const l = hx > hz, a = m * 0.42, b = (l ? hx : hz) * 0.8, h = Math.max(9, H * 0.6), t = Math.max(24, H * 1.5), s = sign(g);
    p.box(x, z, l ? b : a, l ? a : b, 0, h, S.Brick);
    p.box(x, z, l ? b : a, l ? a : b, h, h + a * 0.7, S.Wood, 0.35);
    const tx = x + (l ? s * b * 0.8 : a + 3.4), tz = z + (l ? a + 3.4 : s * b * 0.8);
    p.box(tx, tz, 3.6, 3.6, 0, t, S.Punched);
    p.box(tx, tz, 4, 4, t, t + 1.2, S.Solid);
    p.box(tx, tz, 3.7, 3.7, t + 1.2, t + 12, S.Metal, 0.05);
  } else if (k < 0.7) {
    // Garden: lawn, clipped hedges, a pond.
    p.box(x, z, hx, hz, 0, 0.22, S.Green);
    p.drum(x, z, m * 0.3, 0.22, 0.5, S.Water);
    for (const s of [-1, 1]) { p.box(x + s * hx * 0.72, z, 0.6, hz * 0.7, 0.22, 1.7, S.Hedge); p.box(x, z + s * hz * 0.72, hx * 0.5, 0.6, 0.22, 1.7, S.Hedge); }
    if (k > 0.55) { p.drum(x + hx * 0.4, z + hz * 0.4, 3.2, 0.22, 4, S.Wood, 0.9, 8); p.drum(x + hx * 0.4, z + hz * 0.4, 4.2, 4, 6.8, S.Metal, 0.1, 8); }
  } else {
    // Workshops with a stack.
    for (const s of [-1, 1]) { p.next(); const h = g.range(5, 8); p.box(x + s * hx * 0.55, z, hx * 0.32, hz * 0.8, 0, h, S.Brick); p.box(x + s * hx * 0.55, z, hx * 0.32, hz * 0.8, h, h + 3, S.Wood, 0.45); }
    p.drum(x, z, 1.8, 0, Math.max(18, H * 1.3), S.Brick, 0.65);
  }
}

// ---------------------------------------------------------------------------------------------
// Low.

/** Sheds with saw-tooth roofs, tanks, stacks, pipes overhead. */
function works(p: Pen, lot: Rect, T: Taste) {
  const g = p.r, st = T.style, shed: SkinId = st === 'brass' ? S.Brick : st === 'crystal' ? S.Curtain : S.Industrial, tall = Math.max(34, T.H * 1.7);
  for (const r of split(lot, 44, 11, g)) {
    p.next();
    const { x, z, hx, hz } = box(inset(r, 1.5)), m = Math.min(hx, hz), long = hx > hz, k = g.next();
    if (k < 0.5) {
      const h = g.range(8, 15), n = clamp(Math.round((long ? hx : hz) / 9), 2, 5), w = (long ? hx : hz) / n;
      p.box(x, z, hx, hz, 0, h, shed);
      for (let i = 0; i < n; i++) { const c = ((i + 0.5) / n - 0.5) * 2 * (long ? hx : hz); p.box(x + (long ? c : 0), z + (long ? 0 : c), long ? w * 0.96 : hx * 0.96, long ? hz * 0.96 : w * 0.96, h, h + 3.6, S.Metal, 0.45); }
      if (g.chance(0.6)) p.drum(x + hx * 0.7, z + hz * 0.7, 2.4, h, tall * g.range(0.7, 1.1), st === 'brass' ? S.Brick : S.Metal, 0.6);
    } else if (k < 0.72) {
      // Tank farm.
      const q = m * 0.42, nx = Math.max(1, Math.floor(hx / (q + 1.5))), nz = Math.max(1, Math.floor(hz / (q + 1.5))), h = g.range(9, 20);
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const a = x + ((i + 0.5) / nx - 0.5) * 2 * hx, c = z + ((j + 0.5) / nz - 0.5) * 2 * hz;
        p.drum(a, c, q, 0, h, S.Metal, 1);
        p.drum(a, c, q * 0.99, h, h + q * 0.3, S.Metal, 0.3);
      }
      p.box(x, z, long ? hx * 0.9 : 0.8, long ? 0.8 : hz * 0.9, h + 2.6, h + 3.6, S.Metal);
    } else {
      // Boiler house and its stacks.
      const h = tall * 0.45;
      p.box(x, z, hx * 0.6, hz * 0.6, 0, h, shed);
      p.box(x, z, hx, hz * 0.4, 0, h * 0.5, shed);
      const n = g.int(2, 3);
      for (let i = 0; i < n; i++) { const c = (i / (n - 1) - 0.5) * m * 0.9; p.drum(x + (long ? c : m * 0.2), z + (long ? m * 0.2 : c), 2.6, h, tall * 1.15, st === 'brass' ? S.Brick : S.Metal, 0.62); }
      p.drum(x + hx * 0.75, z - hz * 0.72, Math.min(hx, hz) * 0.24, 0, h * 0.6, S.Metal, 0.8);
    }
  }
}

/** One house on a plot of its own. */
function villa(p: Pen, r: Rect, T: Taste) {
  const { x, z, hx, hz } = box(r), g = p.r, st = T.style, a = Math.min(hx * 0.62, g.range(8, 13)), c = Math.min(hz * 0.62, g.range(6.5, 10)), h = g.range(5, 9), dx = (hx - a) * g.range(-0.5, 0.5), dz = (hz - c) * g.range(-0.5, 0.5);
  const u = x + dx, v = z + dz;
  if (st === 'organic') {
    p.drum(u, v, c, 0, h * 0.7, S.Terrace, 0.95);
    p.drum(u, v, c * 1.02, h * 0.7, h * 0.7 + c * 0.5, S.Green, 0.45);
    if (g.chance(0.6)) p.drum(u + a * 0.9, v + 1, c * 0.55, 0, h * 0.5, S.Wood, 0.8);
  } else if (st === 'crystal') {
    p.drum(u, v, c, 0, h * 0.8, S.Curtain, 0.9, 6);
    p.drum(u, v, c * 0.88, h * 0.8, h * 0.8 + c * 1.6, S.Crystal, 0.08, 6);
  } else if (st === 'patched') {
    p.box(u, v, a, c * 0.5, 0, 3.2, S.Industrial);
    p.box(u + g.range(-2, 2), v, a * 0.7, c * 0.5, 3.2, 6.2, g.chance(0.5) ? S.Wood : S.Industrial);
    if (g.chance(0.4)) p.drum(u + a * 0.4, v + c, 1.3, 0, 3.4, S.Metal);
  } else if (st === 'clean') {
    p.box(u, v, a, c * 0.8, 0, 3.6, S.Ribbon);
    p.box(u + sign(g) * a * 0.3, v, a * 0.75, c * 0.62, 3.6, 7, S.Curtain);
    if (g.chance(0.4)) p.box(u, v + c * 0.8 + 3.4, a * 0.6, 2, 0, 0.3, S.Water);
  } else {
    p.box(u, v, a, c, 0, h, g.weighted(LOW.brass));
    p.box(u, v, a * 1.06, c * 1.08, h, h + 4, S.Wood, 0.3);
    if (g.chance(0.6)) p.box(u + a * 0.7, v, 0.6, 0.6, h, h + 4.6, S.Brick);
  }
}

/** The edge of town: houses in gardens along each street, some plots still waiting, a barn or a glasshouse behind. */
function suburb(p: Pen, lot: Rect, T: Taste) {
  const g = p.r, [x0, x1, z0, z1] = lot, n = g.int(3, 4), w = (x1 - x0) / n, d = (z1 - z0) / 3;
  for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) {
    if (j === 1 && i > 0 && i < n - 1) continue;
    const r: Rect = [x0 + i * w + 1.5, x0 + (i + 1) * w - 1.5, z0 + d * j + 1.5, z0 + d * (j + 1) - 1.5], { x, z, hx, hz } = box(r), k = g.next();
    p.next();
    if (k > 0.9) continue;
    villa(p, inset(r, 3), T);
    if (k < 0.65) p.box(x + sign(g) * hx, z, 0.5, hz * 0.9, 0, 1.5, S.Hedge);
    // Something tall and clipped at the gate.
    if (k < 0.45) p.drum(x - hx * 0.8, z + hz * (j ? 0.8 : -0.8), 1.3, 0, g.range(6, 10), S.Hedge, 0.1, 8);
  }
  p.next();
  const { x, z } = box(lot), hx = (x1 - x0) / 2 - w - 3, hz = d / 2 - 3, k = g.next();
  if (k < 0.3) for (const s of [-1, 0, 1]) p.box(x, z + s * hz * 0.66, hx * 0.9, hz * 0.26, 0, 3.4, S.Curtain, 0.8);
  else if (k < 0.55) { p.box(x, z, hx * 0.6, hz * 0.6, 0, 6, S.Wood); p.box(x, z, hx * 0.62, hz * 0.64, 6, 10.5, S.Metal, 0.35); }
  else if (k < 0.8) { p.drum(x, z, Math.min(hx, hz) * 0.8, 0, 0.35, S.Solid); p.drum(x, z, Math.min(hx, hz) * 0.74, 0.35, 0.42, S.Water); }
}

/** A small square with nothing to sell. */
function pocket(p: Pen, r: Rect, T: Taste) {
  const { x, z, hx, hz } = box(r), g = p.r, m = Math.min(hx, hz);
  p.box(x, z, hx * 0.86, hz * 0.86, 0, 0.3, S.Green);
  p.drum(x, z, m * 0.42, 0.3, 0.55, S.Solid);
  if (g.chance(0.6)) { p.drum(x, z, m * 0.36, 0.55, 0.7, S.Water); p.drum(x, z, 1.2, 0.7, g.range(5, 11), T.style === 'crystal' ? S.Crystal : S.Metal, 0.2, 6); }
  else { p.drum(x, z, m * 0.2, 0.55, 3.8, S.Curtain, 1, 8); p.drum(x, z, m * 0.32, 3.8, 5.6, TRIM[T.style], 0.3, 8); }
  for (const s of [-1, 1]) p.box(x + s * hx * 0.8, z, 0.6, hz * 0.7, 0.3, 1.6, S.Hedge);
}

/** A square worth crossing town for: something in the middle, something along the sides. */
export function plaza(o: Block, rng: Rng, T: Taste) {
  const p = new Pen(o, rng), { x, z, hx, hz } = box(o.lot), g = rng, st = T.style, m = Math.min(hx, hz), metal: SkinId = st === 'crystal' ? S.Crystal : S.Metal, k = g.next();
  if (k < 0.36) {
    // Basin with a column.
    p.drum(x, z, 25, 0, 0.55, S.Solid);
    p.drum(x, z, 23.6, 0.55, 0.62, S.Water);
    p.drum(x, z, 7, 0.6, 1.8, S.Solid, 0.92, 8);
    p.drum(x, z, 6.2, 1.8, 1.9, S.Water, 1, 8);
    const h = g.range(20, 34);
    p.box(x, z, 2.4, 2.4, 1.8, 6, S.Solid, 0.9);
    p.add(x, z, 1.7, 1.7, 6, h, st === 'brass' ? 20 : 6, st === 'crystal' ? 0.1 : 0.78, st === 'brass' ? S.Solid : metal);
    if (st === 'brass') { p.box(x, z, 2.1, 2.1, h, h + 1.2, S.Metal); p.drum(x, z, 1.1, h + 1.2, h + 5.2, S.Metal, 0.4, 8); }
    for (let i = 0; i < 4; i++) p.drum(x + Math.cos(i * 1.5708 + 0.785) * 15, z + Math.sin(i * 1.5708 + 0.785) * 15, 1, 0.6, 2.4, metal, 0.5, 8);
  } else if (k < 0.66) {
    // Market hall: a great roof on columns, open on every side.
    const a = Math.min(30, m * 0.46), c = a * 0.55, h = 9;
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) p.drum(x + ((i / 3) * 2 - 1) * (a - 1.5), z + s * (c - 1.5), 0.55, 0, h, S.Metal, 0.8, 8);
    p.box(x, z, a + 1.5, c + 1.5, h, h + 1.2, S.Solid);
    p.box(x, z, a + 1, c + 1, h + 1.2, h + 6, st === 'organic' ? S.Green : st === 'brass' ? S.Metal : S.Curtain, 0.5);
    p.box(x, z, a * 0.5, c * 0.4, h + 6, h + 9, S.Curtain);
    p.box(x, z, a * 0.52, c * 0.44, h + 9, h + 11, metal, 0.5);
  } else if (T.prime) {
    // Steps and a block, and on the block whatever the Paramount’s people, or others, have put there: game/capital/insignia.
    for (let i = 0; i < 4; i++) p.add(x, z, 21 - i * 3.6, 21 - i * 3.6, i * 0.5, i * 0.5 + 0.5, 8, 1, S.Solid);
    p.box(x, z, 5, 5, 2, 7, S.Solid, 0.9);
  } else if (k < 0.86 || st === 'patched') {
    // Something heavy, raised in thanks: steps, plinth, and a figure or a hull fin.
    for (let i = 0; i < 4; i++) p.add(x, z, 21 - i * 3.6, 21 - i * 3.6, i * 0.5, i * 0.5 + 0.5, st === 'brass' ? 4 : 8, 1, S.Solid);
    p.box(x, z, 5, 5, 2, 7, S.Solid, 0.9);
    const h = g.range(24, 42);
    if (st === 'patched' || st === 'clean') for (const s of [-1, 1]) p.box(x + s * 2.4, z, 1.1, 3.4, 7, h * (s > 0 ? 1 : 0.76), S.Metal, 0.35);
    else { p.drum(x, z, 3.4, 7, h, metal, 0.12, 6); for (let i = 0; i < 3; i++) p.drum(x + Math.cos(i * 2.094) * 4, z + Math.sin(i * 2.094) * 4, 1.5, 7, h * 0.45, metal, 0.12, 6); }
  } else {
    // Formal beds.
    for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { p.box(x + a * 15, z + c * 15, 11, 11, 0, 0.4, S.Green); p.box(x + a * 15, z + c * 15, 6.5, 6.5, 0.4, 1.5, S.Hedge); p.drum(x + a * 15, z + c * 15, 1.6, 1.5, 6.5, S.Hedge, 0.1, 8); }
    p.drum(x, z, 3.4, 0, 0.8, S.Solid, 1, 8);
    p.drum(x, z, 1.1, 0.8, 13, metal, 0.3, 8);
  }
  // Two sides get a covered walk, two get kiosks between low hedges.
  const side = g.chance(0.5), long = (side ? hx : hz) - 14, at = (side ? hz : hx) - 5;
  for (const s of [-1, 1]) {
    p.next();
    const put = (u: number, v: number, a: number, c: number, b: number, t: number, sk: SkinId, tp = 1) => (side ? p.box(x + u, z + v, a, c, b, t, sk, tp) : p.box(x + v, z + u, c, a, b, t, sk, tp));
    if (long > 20) {
      for (let i = 0; i < 6; i++) put(((i / 5) * 2 - 1) * long, s * (at - 2.6), 0.4, 0.4, 0, 5, S.Solid);
      put(0, s * (at + 2), long, 1.8, 0, 5, S.Shop);
      put(0, s * at, long + 1, 4.2, 5, 5.9, S.Solid);
      if (st === 'organic' || T.look.green > 0.7) put(0, s * at, long, 3.4, 5.9, 6.6, S.Green);
    }
    for (const e of [-1, 1]) if (g.chance(0.75)) {
      const u = s * ((side ? hx : hz) - 4), v = e * (side ? hz : hx) * 0.42;
      put(u, v, 2.6, 4, 0, 3.4, S.Shop);
      put(u, v, 3.2, 4.6, 3.4, 4.6, st === 'organic' ? S.Green : S.Metal, 0.5);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Giants.

/** A tower that holds a town. */
export function mega(o: Block, rng: Rng, T: Taste) {
  const p = new Pen(o, rng), g = rng, { x, z, hx, hz } = box(o.lot), m = Math.min(hx, hz), { style, H } = T;
  const skin = style === 'crystal' ? S.Crystal : style === 'patched' ? S.Industrial : style === 'organic' ? S.Terrace : style === 'brass' ? S.Punched : S.Curtain;
  const base = g.range(30, 55);
  p.box(x, z, hx, hz, 0, 7, S.Shop);
  p.box(x, z, hx - 1, hz - 1, 7, base, S.Ribbon);
  p.box(x, z, hx - 5, hz - 5, base, base + 1, S.Green);
  if (style === 'crystal') {
    p.drum(x, z, m * 0.7, base, H, skin, 0.08, 6);
    for (let i = 0; i < 5; i++) { const a = g.range(0, 1) + i * 1.2566; p.drum(x + Math.cos(a) * m * 0.62, z + Math.sin(a) * m * 0.62, m * 0.27, base, H * g.range(0.25, 0.62), skin, 0.1, 6); }
    return;
  }
  const k = g.next();
  if (k < 0.2) {
    // Two shafts that hold hands.
    const d = m * 0.5, w = m * 0.34;
    for (const s of [-1, 1]) {
      const h = H * (s > 0 ? 0.94 : g.range(0.7, 0.9));
      p.add(x + s * d, z + s * d * 0.4, w, w, base, h * 0.55, 8, 0.94, skin);
      p.add(x + s * d, z + s * d * 0.4, w * 0.8, w * 0.8, h * 0.55, h, 8, 0.8, skin);
      p.mast(x + s * d, z + s * d * 0.4, 2, h, h * 1.09);
    }
    for (const f of [0.24, 0.42, 0.6]) { p.box(x, z, d, 7, H * f, H * f + 14, S.Curtain); p.box(x, z, d * 0.7, 4, H * f - 6, H * f, S.Metal); }
    return;
  }
  if (k < 0.42) {
    // Nine tubes in a bundle, falling away one by one.
    const w = m * 0.3, hs = shuffle(g, [1, 0.86, 0.72, 0.6, 0.5, 0.42, 0.34, 0.28]);
    p.box(x, z, w, w, base, H * 0.97, skin);
    let i = 0;
    for (const a of [-1, 0, 1]) for (const c of [-1, 0, 1]) if (a || c) p.box(x + a * w * 1.98, z + c * w * 1.98, w, w, base, H * hs[i++]! * 0.86, i % 3 ? skin : S.Ribbon);
    p.box(x, z, w * 0.6, w * 0.6, H * 0.97, H, S.Solid);
    for (const s of [-1, 1]) p.mast(x + s * w * 0.4, z, 2.2, H, H * 1.1);
    return;
  }
  const n = g.weighted(style === 'brass' ? ([[4, 6], [8, 3]] as const) : style === 'organic' ? ([[20, 5], [8, 1]] as const) : ([[8, 4], [4, 4], [20, 2.4]] as const)), tiers = g.int(3, 6);
  let b = base, q = 0.86;
  const kz = n === 4 ? Math.min(1, hz / m) : 1, kx = n === 4 ? Math.min(1.25, hx / m) : 1;
  for (let i = 0; i < tiers; i++) {
    const t = i === tiers - 1 ? H * 0.94 : lerp(base, H * 0.94, Math.pow((i + 1) / tiers, 0.86));
    p.add(x, z, m * q * kx, m * q * kz, b, t, n, g.range(0.9, 0.98), skin);
    // A dark neck of machinery between tiers.
    if (i < tiers - 1) p.add(x, z, m * q * kx * 0.8, m * q * kz * 0.8, t, t + 9, n, 1, S.Metal);
    b = t + (i < tiers - 1 ? 9 : 0);
    q *= g.range(0.76, 0.9);
  }
  // Buttress wings that let go of the shaft part way up.
  const wings = g.int(2, 4), a0 = g.chance(0.5) ? 0 : 0.7854;
  for (let i = 0; i < wings; i++) {
    const a = a0 + (i / wings) * 6.2832, r = m * 0.72;
    p.add(x + Math.cos(a) * r, z + Math.sin(a) * r, m * 0.24, m * 0.24, base, H * g.range(0.22, 0.55), n === 20 ? 20 : 4, 0.82, g.chance(0.5) ? skin : S.Ribbon);
  }
  p.add(x, z, m * q * 0.5, m * q * 0.5, b, b + H * 0.025, n, 0.8, S.Solid);
  p.mast(x, z, 2.4, b + H * 0.02, b + H * g.range(0.07, 0.14));
}
