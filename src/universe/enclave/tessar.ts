import type { Rgb } from '../../core/math';
import type { Rng } from '../../core/rng';
import { Pen, Skin, type Block, type SkinId } from '../cityvol';
import type { Plan } from '../streetplan';
import type { Enclave } from '../zoning';
import type { EnclaveForm } from './index';
import { along, facing, gates, inset, kerbs, low, mid, on, open, pieces, set, thin, tint, turn, walls, type Rect, type Wall } from './lay';

/**
 * The Tessar build against the sun. Houses stand close and look inward, streets are as narrow as a loaded beast allows and roofed
 * with cloth, and each has its thread of water down the middle. Six sides wherever six will go: they say four is for boxes.
 */
const S = Skin;
const WALLS = ['#e8d4a8', '#d8b078', '#f4ead0', '#dcbc8c'] as const, CLOTH = ['#1f6fb0', '#e8dcc0', '#c84a1f', '#e0a020'] as const;
const BLUE: Rgb = [0.02, 0.13, 0.36], SEA: Rgb = [0.02, 0.24, 0.27], FIRED: Rgb = [0.42, 0.12, 0.03], OCHRE: Rgb = [0.5, 0.29, 0.05], SAND = tint('#d8b078', 0.62), POST = tint('#7a5230', 0.9), GOLD = tint('#ffc060', 0.9), COOL = tint('#5ac8ff', 0.6), WATER = tint('#1a6a80', 0.7);
const LANE = 4.1, ARC = 3.1;
const wall = (r: Rng) => tint(r.pick(WALLS), r.range(0.82, 1)), tile = (r: Rng) => r.weighted([[BLUE, 5], [SEA, 4], [FIRED, 2], [OCHRE, 2]] as const);

/** What a Tessar puts over a room. A bowl, held up to the sky for the dew; plates lapped like the ones on their own backs; or a lid with a slot to let the heat out. */
function cap(p: Pen, x: number, z: number, q: number, b: number, hue: Rgb, skin: SkinId = S.Scales, tall = 1.15, kind = p.r.weighted([['bowl', 5], ['plates', q > 4 ? 6 : 2], ['lid', q > 4 ? 1 : 5]] as const)) {
  p.hue = hue;
  if (kind === 'bowl') { const n = b + q * 0.42 * tall, t = n + q * 0.52 * tall; p.hue = tint(WALLS[0], 0.8); p.drum(x, z, q * 0.62, b, n, S.Solid, 0.7, 6); p.hue = hue; p.drum(x, z, q * 0.43, n, t, skin, 2.5, 6); if (q > 3) p.drum(x, z, q * 1.1, t, t + 0.18 + q * 0.04, S.Glaze, 1, 6); p.hue = WATER; p.drum(x, z, q * 0.98, t, t + 0.21 + q * 0.04, S.Water, 1, 6); return; }
  if (kind === 'lid') { p.drum(x, z, q, b, b + q * 0.5, skin, 0.7, 6); if (q > 2) { p.hue = GOLD; p.drum(x, z, q * 0.5, b + q * 0.5, b + q * 0.5 + 0.35, S.Lamp, 1, 6); p.hue = hue; p.drum(x, z, q * 0.82, b + q * 0.5 + 0.35, b + q * 0.5 + 0.6, S.Glaze, 0.94, 6); } return; }
  const h = q * 0.52 * tall; for (let i = 0; i < 3; i++) p.drum(x, z, q * [1.06, 0.9, 0.66][i]!, b + i * h * 0.86, b + i * h * 0.86 + h, skin, [0.66, 0.56, 0.24][i]!, 6); p.hue = GOLD; p.drum(x, z, q * 0.1 + 0.1, b + 2.7 * h, b + 2.7 * h + q * 0.36, S.Lamp, 0.4, 6);
}
/** Tower that catches what wind there is and sends it down to the cellar. */
function vent(p: Pen, x: number, z: number, w: number, b: number, t: number, r: Rng) {
  p.next(); const c = wall(r); p.hue = c; p.box(x, z, w, w, b, t - 4.4, S.Solid, 0.86); p.hue = tint('#241a12'); p.box(x, z, w * 0.72, w * 0.72, t - 4.1, t - 0.8, S.Solid); p.hue = c;
  for (const s of [-1, 1]) { p.box(x + s * w * 0.42, z, w * 0.16, w * 0.9, t - 4.1, t - 0.8, S.Solid); p.box(x, z + s * w * 0.42, w * 0.9, w * 0.16, t - 4.1, t - 0.8, S.Solid); }
  p.box(x, z, w * 1.02, w * 1.02, t - 0.85, t, S.Solid, 1.16); p.hue = tile(r); p.box(x, z, w * 1.2, w * 1.2, t, t + 0.35, S.Glaze);
}
/** Cloth on four posts, for whoever sleeps on the roof; which is everyone. */
function tent(p: Pen, x: number, z: number, hx: number, hz: number, b: number, r: Rng) { p.hue = POST; for (const s of [-1, 1]) p.box(x + s * hx * 0.9, z + s * hz * 0.9, 0.09, 0.09, b, b + 2.6, S.Wood); p.hue = tint(r.pick(CLOTH), 0.9); p.box(x, z, hx, hz, b + 2.5, b + 2.62, S.Cloth); }
function parapet(p: Pen, x: number, z: number, hx: number, hz: number, h: number, hue: Rgb) { p.hue = hue; for (const s of [-1, 1]) { p.box(x, z + s * (hz - 0.14), hx, 0.14, h, h + 0.95, S.Glaze); p.box(x + s * (hx - 0.14), z, 0.14, hz - 0.28, h, h + 0.95, S.Glaze); } }
/** Plain block of rooms, a second one on its back, and the roof lived on. */
function house(p: Pen, x: number, z: number, hx: number, hz: number, r: Rng, tall = 1) {
  p.next(); const c = wall(r), t = tile(r), h = r.pick([5, 8.6, 9]) * tall, sw = hx < hz, P = turn(sw), L = Math.max(hx, hz), W = Math.min(hx, hz), e = r.pick([-1, 1]); p.hue = c; p.box(x, z, hx, hz, 0, h, S.Tiled); if (r.chance(0.12)) parapet(p, x, z, hx, hz, h, t);
  const u = L * r.range(0.36, 0.5), top = h + r.range(3.6, 4.4), [dx, dz] = P(e * (L - u), 0), [ax, az] = P(u, W); p.next(); p.hue = c; if (r.chance(0.75)) p.box(x + dx, z + dz, ax, az, h, top, S.Tiled); else cap(p, x + dx, z + dz, Math.min(u, W) * 0.95, h, t);
  const [ex, ez] = P(-e * (u + 0.1), 0), [bx, bz] = P(L - u - 0.7, W - 0.7), k = r.next(); if (k < 0.5) tent(p, x + ex, z + ez, bx, bz, h, r); else if (k < 0.75) cap(p, x + ex, z + ez, Math.min(bx, bz) * 0.8, h, t);
  if (r.chance(0.3)) { const w = r.range(1.2, 1.7), [vx, vz] = P(-e * (L - w - 0.3), r.pick([-1, 1]) * (W - w - 0.3)); vent(p, x + vx, z + vz, w, h, h + r.range(9, 14), r); }
}
/** Rooms round a court, one way in, cloth drawn over the half of it that needs it. */
function court(p: Pen, x: number, z: number, hx: number, hz: number, r: Rng) {
  p.next(); const c = wall(r), t = tile(r), h = r.pick([5, 8.8]), w = r.range(3.3, 4), way = r.int(0, 3), ix = hx - w * 2, iz = hz - w * 2;
  for (const [i, s] of [-1, 1, -1, 1].entries()) {
    const z_ = i < 2, L = z_ ? hx : iz, b = r.chance(0.25) ? h + 3.6 : h; p.hue = c; const B = (u: number, a: number, y0: number, y1: number, skin: SkinId) => (z_ ? p.box(x + u, z + s * (hz - w), a, w, y0, y1, skin) : p.box(x + s * (hx - w), z + u, w, a, y0, y1, skin));
    if (i === way) { const g = 1.6, a = (L - g) / 2; B(-(g + a), a, 0, b, S.Tiled); B(g + a, a, 0, b, S.Tiled); B(0, g, 3.6, b, S.Tiled); p.hue = t; z_ ? p.box(x, z + s * (hz + 0.16), 2.3, 0.2, 3.5, b + 1.4, S.Glaze) : p.box(x + s * (hx + 0.16), z, 0.2, 2.3, 3.5, b + 1.4, S.Glaze); for (const e of [-1, 1]) z_ ? p.box(x + e * 1.95, z + s * (hz + 0.16), 0.35, 0.2, 0, 3.5, S.Glaze) : p.box(x + s * (hx + 0.16), z + e * 1.95, 0.2, 0.35, 0, 3.5, S.Glaze); }
    else B(0, L, 0, b, S.Tiled);
  }
  p.hue = WATER; p.drum(x, z, Math.min(ix, iz) * 0.42, 0.1, 0.5, S.Water, 1, 6); p.hue = t; p.drum(x, z, Math.min(ix, iz) * 0.42 + 0.35, 0, 0.44, S.Glaze, 1, 6);
  p.hue = tint(r.pick(CLOTH), 0.9); const half = r.pick([-1, 1]); p.box(x + (half * ix) / 2, z, ix / 2 - 0.1, iz - 0.05, h - 0.7, h - 0.6, S.Cloth);
  const e = r.pick([-1, 1]), f = r.pick([-1, 1]), q = w * 0.98; p.next(); p.hue = c; if (r.chance(0.6)) { p.drum(x + e * (hx - w), z + f * (hz - w), q, h, h + 4.6, S.Tiled, 1, 6); cap(p, x + e * (hx - w), z + f * (hz - w), q, h + 4.6, t); } if (r.chance(0.5)) vent(p, x - e * (hx - 1.7), z - f * (hz - 1.7), 1.5, h, h + r.range(9, 13), r); if (r.chance(0.6)) tent(p, x + e * (hx - w), z - f * (hz - w), w - 0.5, w - 0.5, h, r);
}
/** Six-sided house, each floor a little less than the one under it. */
function hexhouse(p: Pen, x: number, z: number, q: number, floors: number, r: Rng) {
  p.next(); const c = wall(r), t = tile(r); let b = 0, a = q; for (let i = 0; i < floors; i++) { const h = i ? 4.3 : 5.1; p.hue = c; p.drum(x, z, a, b, b + h, S.Tiled, 1, 6); b += h; if (i === floors - 1 || i === 0) { p.hue = t; p.drum(x, z, a + 0.3, b - 0.1, b + 0.45, S.Glaze, 1.04, 6); b += 0.3; } a *= i % 2 ? 0.8 : 0.93; } cap(p, x, z, a * 0.96, b, t, r.chance(0.35) ? S.Glaze : S.Scales, r.range(1, 1.5));
}
/** Storehouse: thick walls, and a dome to each room. */
function stores(p: Pen, x: number, z: number, hx: number, hz: number, r: Rng) {
  p.next(); const t = tile(r), h = r.range(5, 6.4), n = Math.max(1, Math.round(hx / 4)), m = Math.max(1, Math.round(hz / 4)), q = Math.min(hx / n, hz / m) * 0.92; p.hue = wall(r); p.box(x, z, hx, hz, 0, h, S.Tiled); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) cap(p, x + ((i + 0.5) / n - 0.5) * 2 * hx, z + ((j + 0.5) / m - 0.5) * 2 * hz, q, h, (i + j) % 3 ? t : [0.55, 0.45, 0.3], S.Scales, 0.95);
}
/** Rooms over a covered walk: `out` says which way the walk lies, both ways if `two`. */
function arcade(p: Pen, x: number, z: number, hu: number, dep: number, sw: boolean, out: number, floors: number, r: Rng, two = false, posts = true) {
  const P = turn(sw), c = wall(r), t = tile(r), B = (u: number, v: number, a: number, b: number, y0: number, y1: number, skin: SkinId) => { const [dx, dz] = P(u, v), [hx, hz] = P(a, b); p.box(x + dx, z + dz, hx, hz, y0, y1, skin); }, rise = 4.2, h = rise + floors * 4.1; p.next(); p.hue = c;
  B(0, two ? 0 : (-out * ARC) / 2, hu, two ? dep / 2 - ARC : (dep - ARC) / 2, 0, rise, S.Tiled); B(0, 0, hu, dep / 2, rise, h, S.Tiled); p.hue = t; B(0, 0, hu + 0.12, dep / 2 + 0.12, rise - 0.42, rise, S.Glaze);
  if (posts) { const n = Math.max(1, Math.round((hu * 2 - 0.9) / 5.6)); for (const s of two ? [-1, 1] : [out]) for (let i = 0; i <= n; i++) { const [dx, dz] = P((i / n - 0.5) * (hu * 2 - 0.9), s * (dep / 2 - 0.42)); p.hue = i % 2 ? t : c; p.drum(x + dx, z + dz, 0.36, 0, rise - 0.4, S.Glaze, 1, 6); } }
  return h;
}
const pave = (o: Block, p: Pen) => { const c = mid(o.lot); p.next(); p.hue = SAND; p.box(c.x, c.z, c.hx, c.hz, 0, 0.12, S.Flags); return c; };
/** Water down the middle of a street between two rows of tile, with a glimmer in it. */
function runnel(p: Pen, [x0, x1, z0, z1]: Rect) { const sw = z1 - z0 > x1 - x0, c = mid([x0, x1, z0, z1]), P = turn(sw), L = sw ? c.hz : c.hx, B = (v: number, w: number, t: number, skin: SkinId, hue: Rgb) => { const [dx, dz] = P(0, v), [hx, hz] = P(L, w); p.hue = hue; p.box(c.x + dx, c.z + dz, hx, hz, 0, t, skin); }; B(0, 0.42, 0.15, S.Glaze, SEA); B(0, 0.24, 0.17, S.Water, WATER); B(0.28, 0.035, 0.19, S.Lamp, COOL); }
/** Cloth from wall to wall, a length here and a length there. */
function shade(p: Pen, [x0, x1, z0, z1]: Rect, r: Rng, much = 0.62) {
  const sw = z1 - z0 > x1 - x0, a = sw ? z0 : x0, b = sw ? z1 : x1, w = sw ? (x1 - x0) / 2 : (z1 - z0) / 2, m = sw ? (x0 + x1) / 2 : (z0 + z1) / 2, P = turn(sw); if (b - a < 5) return; p.next();
  for (const [u, h] of pieces(a, b, [7, 13], 0.8, r)) if (r.chance(much)) { const [x, z] = P(u, m), [hx, hz] = P(h, w - 0.02), y = r.range(4.15, 4.8); p.hue = tint(r.pick(CLOTH), r.range(0.75, 1)); p.box(x, z, hx, hz, y, y + 0.09, S.Cloth); }
}
function edge(o: Block, p: Pen, r: Rng, dep: number) {
  const l = o.lot, c = mid(l), K = 6.9;
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) hexhouse(p, c.x + a * (c.hx - K - 0.1), c.z + b * (c.hz - K * 1.1547 - 0.1), K, r.int(2, 4), r);
  for (const s of [-1, 1]) for (const sw of [false, true]) {
    const P = turn(sw), [a, b] = sw ? [l[2], l[3]] : [l[0], l[1]], A = a + K * 2.31 + 2.8, B = b - K * 2.31 - 2.8, v = (sw ? c.x : c.z) + s * ((sw ? c.hx : c.hz) - dep / 2 - 0.2);
    for (const [m, h] of pieces(A, B, [14, 24], LANE, r)) { const [x, z] = P(m, v), top = arcade(p, x, z, h, dep, sw, s, r.int(1, 2), r), t = tile(r), k = r.next(); if (k < 0.45) { const n = Math.max(1, Math.round(h / 6.5)); for (let i = 0; i < n; i++) cap(p, ...P(m + ((i + 0.5) / n - 0.5) * 2 * h, v), Math.min(3.9, h / n * 0.86), top, t); } else { const [hx, hz] = P(h, dep / 2); if (r.chance(0.3)) parapet(p, x, z, hx, hz, top, t); const [ax, az] = P(h * 0.4, dep / 2 - 1.2), e = r.pick([-1, 1]); tent(p, ...P(m + e * h * 0.45, v), ax, az, top, r); if (k < 0.8) vent(p, ...P(m - e * h * 0.6, v - s * 1.6), 1.6, top, top + r.range(8, 12), r); } }
  }
}
function block(o: Block, r: Rng) {
  const p = new Pen(o, r), c = pave(o, p), dep = 10.5, l = inset(o.lot, dep + 0.4), lanes: Rect[] = [], plots: Rect[] = []; edge(o, p, r, dep);
  const I = inset(l, LANE); lanes.push([l[0], l[1], l[2], I[2]], [l[0], l[1], I[3], l[3]], [l[0], I[0], I[2], I[3]], [I[1], l[1], I[2], I[3]]);
  // Cut, and cut again, until what is left is the size of a family.
  const cut = (q: Rect, first: boolean) => { const w = q[1] - q[0], d = q[3] - q[2], m = Math.max(w, d), g = (first ? 5.4 : LANE) / 2; if (m < 25 || (m < 32 && r.chance(0.4))) return void plots.push(q); const f = r.range(0.4, 0.6); if (w > d) { const x = q[0] + w * f; lanes.push([x - g, x + g, q[2], q[3]]); cut([q[0], x - g, q[2], q[3]], false); cut([x + g, q[1], q[2], q[3]], false); } else { const z = q[2] + d * f; lanes.push([q[0], q[1], z - g, z + g]); cut([q[0], q[1], q[2], z - g], false); cut([q[0], q[1], z + g, q[3]], false); } };
  cut(I, true); let open_ = 0;
  for (const q of plots) {
    const { x, z, hx, hz } = mid(q), a = Math.min(hx, hz), k = o.vols.length > 560 ? r.range(0.5, 0.75) : r.next();
    if ((k < 0.14 || (!open_ && q === plots[plots.length - 1])) && open_ < 2) { open_++; p.next(); p.hue = tile(r); p.drum(x, z, 2.5, 0, 0.55, S.Glaze, 1, 6); p.hue = WATER; p.drum(x, z, 2.1, 0.3, 0.6, S.Water, 1, 6); p.hue = tint(WALLS[2], 0.9); p.drum(x, z, 0.5, 0, 2, S.Glaze, 0.7, 6); continue; }
    if (k < 0.5 && a > 7.6) court(p, x, z, hx, hz, r); else if (k < 0.7 && a > 4.6) { const n = Math.max(1, Math.round((Math.max(hx, hz) / a) * 0.8)), P = turn(hz > hx), L = Math.max(hx, hz); for (let i = 0; i < n; i++) { const [dx, dz] = P(((i + 0.5) / n - 0.5) * 2 * L, 0); hexhouse(p, x + dx, z + dz, Math.min(hx > hz ? L / n : hx, (hx > hz ? hz : L / n) / 1.1547) - 0.05, r.int(2, 5), r); } } else if (k < 0.8) stores(p, x, z, hx, hz, r); else if (Math.max(hx, hz) > 9) { const w = hx > hz ? 0 : 1, m = (w ? hz : hx) / 2; for (const s of [-1, 1]) house(p, x + (w ? 0 : s * (m + 0.05)), z + (w ? s * (m + 0.05) : 0), w ? hx : m - 0.05, w ? m - 0.05 : hz, r); } else house(p, x, z, hx, hz, r);
  }
  for (const q of lanes) { p.next(); runnel(p, q); if (o.vols.length < 760) shade(p, q, r); } void c;
}

/** Saltgate: the great inn. Two floors of rooms about a court a caravan can turn round in, four gates, water in the middle, and everything in the world for sale. */
function heart(o: Block, r: Rng) {
  const p = new Pen(o, r), c = pave(o, p), l = o.lot, dep = 13, K = 8.6, g = 5.6;
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { const x = c.x + a * (c.hx - K), z = c.z + b * (c.hz - K * 1.1547 - 0.1); p.next(); p.hue = tint(WALLS[2], 0.92); p.drum(x, z, K, 0, 12.6, S.Tiled, 1, 6); p.hue = BLUE; p.drum(x, z, K + 0.35, 12.5, 13.3, S.Glaze, 1.03, 6); p.hue = tint(WALLS[0], 0.92); p.drum(x, z, K * 0.82, 13.3, 17.5, S.Tiled, 1, 6); cap(p, x, z, K * 0.82, 17.5, a * b > 0 ? BLUE : SEA, S.Scales, 1.3, 'plates'); }
  for (const s of [-1, 1]) for (const sw of [false, true]) {
    const P = turn(sw), cu = sw ? c.z : c.x, H = sw ? c.hz : c.hx, v = (sw ? c.x : c.z) + s * ((sw ? c.hx : c.hz) - dep / 2 - 0.5), len = (H - K * 2 + 1 - g) / 2;
    for (const e of [-1, 1]) { const m = cu + e * (g + len), [x, z] = P(m, v), top = arcade(p, x, z, len, dep, sw, s, 1, r, true); const n = Math.max(1, Math.round(len / 7)); for (let i = 0; i < n; i++) cap(p, ...P(m + ((i + 0.5) / n - 0.5) * 2 * len, v), Math.min(3.9, (len / n) * 0.86), top, i % 2 ? tint(WALLS[1], 0.8) : SEA); }
    // The way in: two pylons and a great deal of tile over one's head.
    p.next(); const [px, pz] = P(1.15, dep / 2 + 0.3); p.hue = tint(WALLS[2], 0.95); for (const e of [-1, 1]) { const [x, z] = P(cu + e * (g - 1.15), v); p.box(x, z, px, pz, 0, 16, S.Tiled); } const [lx, lz] = P(g - 2.3, dep / 2 + 0.1), [x, z] = P(cu, v); p.hue = BLUE; p.box(x, z, lx, lz, 8.6, 16, S.Glaze); const [bx, bz] = P(g + 0.3, dep / 2 + 0.55); p.hue = SEA; p.box(x, z, bx, bz, 16, 17, S.Glaze); cap(p, x, z, 5, 17, BLUE, S.Glaze, 1.2, 'bowl');
    p.hue = GOLD; for (const e of [-1, 1]) { const [x, z] = P(cu + e * (g - 2.42), v), [ax, az] = P(0.05, dep / 2 - 0.6); p.box(x, z, ax, az, 7.6, 7.8, S.Lamp); }
  }
  // The pool, and somewhere to sit in the middle of it.
  p.next(); p.hue = BLUE; p.drum(c.x, c.z, 12, 0, 0.3, S.Glaze, 1, 6); p.hue = tint(WALLS[2], 0.9); p.drum(c.x, c.z, 11, 0, 0.62, S.Glaze, 1, 6); p.hue = WATER; p.drum(c.x, c.z, 10.4, 0.3, 0.68, S.Water, 1, 6); p.hue = COOL; p.drum(c.x, c.z, 5.2, 0.3, 0.76, S.Lamp, 1, 6); p.hue = SEA; p.drum(c.x, c.z, 5, 0, 0.95, S.Glaze, 1, 6);
  p.hue = SAND; p.box(c.x, c.z, 11.4, 1.3, 0, 0.8, S.Flags); for (let i = 0; i < 6; i++) { const a = (i + 0.5) * 1.0472; p.hue = i % 2 ? BLUE : tint(WALLS[2], 0.95); p.drum(c.x + Math.cos(a) * 4.4, c.z + Math.sin(a) * 4.4, 0.42, 0, 5.4, S.Glaze, 0.9, 6); } p.hue = tint(WALLS[0], 0.95); p.drum(c.x, c.z, 5.3, 5.3, 6.5, S.Tiled, 1.06, 6); cap(p, c.x, c.z, 7.4, 6.5, BLUE, S.Glaze, 1.05, 'bowl');
  // Shade over the market, in strips, on poles.
  const ix = c.hx - dep - 5, iz = c.hz - dep - 5; for (const s of [-1, 1]) for (const e of [-1, 1]) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const w = (ix - 4) / 3, d = (iz - 4) / 3, x = c.x + s * (4 + (i + 0.5) * w), z = c.z + e * (4 + (j + 0.5) * d); if (Math.hypot(x - c.x, z - c.z) < 13 + Math.max(w, d) / 2 || r.chance(0.12)) continue; const y = 4.6 + ((i + j) % 2) * 0.7; p.next(); p.hue = tint(CLOTH[(i + j * 2 + (s > 0 ? 1 : 0)) % 4]!, 0.92); p.box(x, z, w / 2 - 0.35, d / 2 - 0.35, y, y + 0.1, S.Cloth); p.hue = POST; for (const a of [-1, 1]) for (const b of [-1, 1]) p.box(x + a * (w / 2 - 0.4), z + b * (d / 2 - 0.4), 0.1, 0.1, 0, y + 0.5, S.Wood); }
  for (const q of [[c.x + 12.2, c.x + c.hx - 1, c.z - 0.5, c.z + 0.5], [c.x - c.hx + 1, c.x - 12.2, c.z - 0.5, c.z + 0.5], [c.x - 0.5, c.x + 0.5, c.z + 10.8, c.z + c.hz - 1], [c.x - 0.5, c.x + 0.5, c.z - c.hz + 1, c.z - 10.8]] as Rect[]) runnel(p, q); void l;
}

/** The six flat sides of the six-sided ones. */
function sides(o: Block): Wall[] {
  const out: Wall[] = [], [x0, x1, z0, z1] = o.lot;
  for (const v of o.intact ?? o.vols) if (v.n === 6 && v.b <= 0 && v.skin === S.Tiled && v.hx > 3) for (let i = 0; i < 6; i++) { const a = i * 1.0472, c = Math.cos(a), s = Math.sin(a), q = v.hx, x = v.x + c * q, z = v.z + s * q; out.push({ x, z, a: facing(c, s), half: v.hx * 0.54, v, edge: Math.min(x - x0, x1 - x, z - z0, z1 - z) }); }
  return out;
}
function fit(p: Plan, e: Enclave, main: boolean) {
  const { o, r } = p, l = o.lot, c = mid(l), vols = o.intact ?? o.vols;
  thin(p, r, { tree: 0.35, kiosk: 0.15, shelter: 0.25, cart: 0.5, planter: 0.3, bikes: 0.1, cabinet: 0.1, vent: 0.1, charger: 0.1, parklet: 0.1, bench: 0.2, bin: 0.7 }, 0.4);
  gate(p, e);
  const homes = vols.filter((v) => v.t > 4.5 && v.b < 0.5 && v.skin === S.Tiled), water = vols.filter((v) => v.skin === S.Water && v.n === 4), room = (x: number, z: number, d: number) => !low(o).some((v) => Math.abs(x - v.x) < v.hx + d && Math.abs(z - v.z) < v.hz + d), wet = (x: number, z: number, d: number) => water.some((v) => Math.abs(x - v.x) < v.hx + d && Math.abs(z - v.z) < v.hz + d);
  // Arches between the posts of a walk, with a lantern in every other one.
  const posts = vols.filter((v) => v.n === 6 && v.b <= 0 && v.skin === S.Glaze && v.t > 3 && v.t < 4 && v.hx < 0.5); posts.forEach((v, i) => { const w = posts[i + 1]; if (!w) return; const dx = w.x - v.x, dz = w.z - v.z, d = Math.hypot(dx, dz); if (d < 9 && (Math.abs(dx) < 0.01 || Math.abs(dz) < 0.01)) p.put('x:tessar.arch.trim', (v.x + w.x) / 2, (v.z + w.z) / 2, d / 2, 0.2, v.t, i % 2 === 0, along(dx, dz)); }); for (const f of p.out) if (f.k === 'x:tessar.arch.trim') { f.hz = f.solid ? 0.3 : 0.2; f.solid = false; }
  if (main) {
    p.put('x:tessar.fall.trim', c.x, c.z, 7.4 * 1.075, 7.4 * 1.075, 6.5 + 7.4 * 0.94 * 1.05 + 0.4);
    const ix = c.hx - 18, iz = c.hz - 18, w = (ix - 4) / 3, d = (iz - 4) / 3; for (const s of [-1, 1]) for (const f of [-1, 1]) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const x = c.x + s * (4 + (i + 0.5) * w), z = c.z + f * (4 + (j + 0.5) * d); if (Math.hypot(x - c.x, z - c.z) < 15) continue; for (const q of [-1, 1]) for (const u of w > 9 ? [-0.24, 0.24] : [0]) if (r.chance(0.82)) set(p, r.weighted([['x:tessar.stall', 6], ['x:tessar.grill', 1], ['x:tessar.rug.stall', 2]] as const), x + u * w, z + q * 1.55, 1.55, 0.75, 1.1, true, q > 0 ? 0 : Math.PI, 0.1); p.put('x:tessar.lantern.over', x, z, w / 2 - 0.5, 0.1, 4.3); }
    for (let i = 0; i < 6; i++) { const a = i * 1.0472; for (const u of [-3, 3]) set(p, 'x:tessar.seat', c.x + Math.cos(a) * 13.2 - Math.sin(a) * u, c.z + Math.sin(a) * 13.2 + Math.cos(a) * u, 1.2, 0.3, 0.5, false, facing(Math.cos(a), Math.sin(a)), -1); }
  }
  for (const w of [...walls(o, [S.Tiled], 1.6), ...sides(o)]) {
    const n = Math.max(1, Math.floor(w.half / 1.75)), door = r.int(0, n - 1), street = w.edge < 5;
    for (let i = 0; i < n; i++) {
      const at = ((2 * i + 1) / n - 1) * w.half, [x, z] = on(w, at, 0), k = r.next(), tight = w.edge < 1.6; if (!open(p, w, at, 1.3, tight ? Math.max(0.2, Math.min(1, w.edge)) : street ? 2 : 1.6, false)) continue;
      if (i === door && r.chance(street ? 0.7 : 0.34)) { p.put('x:tessar.door', x, z, 1, 0.15, 2.9, false, w.a); continue; }
      if (k < (street ? (w.v.n === 6 ? 0.85 : 0.5) : 0.1)) p.put('x:tessar.shopface', x, z, 1.45, 0.1, 2.9, false, w.a);
      else if (k < 0.3 && !street) { const [cx, cz] = on(w, at, 0.5); if (open(p, w, at, 1.3, 3.2)) set(p, 'x:tessar.counter', cx, cz, 1.35, 0.42, 1.05, true, w.a, 0); }
      else if (k < 0.42 && !tight) { const [cx, cz] = on(w, at, 0.42); set(p, r.pick(['x:tessar.seat', 'x:tessar.jars', 'x:tessar.jars'] as const), cx, cz, 1, 0.3, 0.6, false, w.a, 0); }
      else if (k < 0.67) p.put('x:tessar.rug.trim', x, z, 0.8, 0.1, 2.9, false, w.a);
      else if (k < 0.76) p.put('x:tessar.sconce.trim', x, z, 0.2, 0.2, 2.6, false, w.a);
    }
  }
  const far = (k: string, x: number, z: number, d: number) => !p.out.some((f) => f.k === k && Math.hypot(f.x - x, f.z - z) < d);
  for (let i = 0; i < 380; i++) {
    const x = r.range(l[0] + 1.4, l[1] - 1.4), z = r.range(l[2] + 1.4, l[3] - 1.4), k = r.next(), a = r.int(0, 3) * 1.5708; if (main && Math.hypot(x - c.x, z - c.z) < 13.5) continue;
    const wide = room(x, z, 3.2) && !wet(x, z, 1.4), side = !wide && room(x, z, 0.5) && !room(x, z, 1) && !wet(x, z, 0.8); if (!wide && !side) continue;
    if (k < 0.3) { if (far('x:tessar.planter', x, z, 8)) set(p, 'x:tessar.planter', x, z, 0.42, 0.42, 0.7, true, 0, 0.05); }
    else if (k < 0.4) { if (far('x:tessar.jars', x, z, 6)) set(p, 'x:tessar.jars', x, z, 0.9, 0.3, 0.7, false, a, 0.05); }
    else if (!wide) continue;
    else if (k < 0.6) set(p, 'x:tessar.stall', x, z, 1.55, 0.75, 1.1, true, a, 1.4);
    else if (k < 0.68) set(p, 'x:tessar.grill', x, z, 1.4, 0.6, 1, true, a, 1.4);
    else if (k < 0.76) { if (far('x:tessar.font.shrine', x, z, 28)) set(p, 'x:tessar.font.shrine', x, z, 0.7, 0.7, 2.6, true, a, 1.4); }
    else if (k < 0.86) set(p, 'tree', x, z, 0.5, 0.5, 0.05, false, 0, 1.2);
    else set(p, 'x:tessar.seat', x, z, 1.2, 0.3, 0.5, false, a, 1);
  }
  // Lanterns on cords across the lanes, under the cloth.
  let n = 0; for (let i = 0; i < 360 && n < 24; i++) {
    const x = r.range(l[0] + 8, l[1] - 8), z = r.range(l[2] + 8, l[3] - 8), sw = r.chance(0.5); if (!room(x, z, 0.5)) continue;
    const hit = (s: number) => { for (let q = 0.5; q < 6; q += 0.25) { const X = x + (sw ? 0 : s * q), Z = z + (sw ? s * q : 0); if (homes.some((v) => Math.abs(X - v.x) < v.hx && Math.abs(Z - v.z) < v.hz)) return q; } return 99; }, a = hit(-1), b = hit(1); if (a + b > 7) continue;
    const X = x + (sw ? 0 : (b - a) / 2), Z = z + (sw ? (b - a) / 2 : 0); if (!far('x:tessar.lantern.over', X, Z, 8)) continue; p.put('x:tessar.lantern.over', X, Z, (a + b) / 2, 0.1, 4, false, sw ? Math.PI / 2 : 0); n++;
  }
  kerbs(p, 12, 1.5, 0.45, (x, z, a, i, narrow, rh) => { if (narrow && i % 2 === 0) p.put('x:tessar.street.over', x, z, 0.16, 0.16, rh, false, a); else { const k = r.next(); if (k < 0.75) p.put(r.pick(['x:tessar.stall', 'x:tessar.planter', 'x:tessar.stall', 'x:tessar.grill', 'x:tessar.jars'] as const), x, z, 1.4, 0.45, 1, true, a); } });
}
const gate = (p: Plan, e: Enclave) => gates(p, e, 'x:tessar.gate', 0.5);
export const tessar: EnclaveForm = { block, heart, fit, gate };
