import { clamp } from '../../core/math';
import type { Rng } from '../../core/rng';
import { Skin, type SkinId } from '../cityvol';
import type { EnclaveForm } from './index';
import { dress } from './homeware';
import { Kin, ahead, facing, front, gates, middle, noted, pick4, spanOf, strung, swap, type Plot, type Rect } from './weave';

/**
 * The Unowned live in cabins of one size, because a cabin of one size fits any frame, any crane and any friend's roof.
 * What they do with them is their own affair, and it shows.
 */
const S = Skin, TAU = Math.PI * 2;
/** Half length, half breadth and height of a cabin. */
const A = 4.4, B = 1.75, C = 3.1;
/** One cabin, lying along x or z. */
const cabin = (p: Kin, x: number, z: number, b: number, alongX: boolean, half = A) => p.box(x, z, alongX ? half : B, alongX ? B : half, b, b + C - 0.08, S.Cabin);
/** How high whatever stands over a spot goes. */
const over = (p: Kin, x: number, z: number) => p.block.vols.reduce((h, v) => (v.skin === S.Cabin && Math.abs(v.x - x) < v.hx - 0.6 && Math.abs(v.z - z) < v.hz - 0.6 ? Math.max(h, v.t) : h), 0);
/** Whoever came last parks where there is room, and next year somebody else lands on top. `lanes` keeps the ways in open. */
function parked(p: Kin, [x0, x1, z0, z1]: Rect, tries: number, lanes = 0) {
  const g = p.r; for (let i = 0; i < tries; i++) {
    const x = g.range(x0, x1), z = g.range(z0, z1), alongX = g.chance(0.5), s = g.chance(0.5) ? 1 : -1; if (Math.min(Math.abs(x - (x0 + x1) / 2), Math.abs(z - (z0 + z1) / 2)) < lanes + A || !p.free(x, z, A + 2.6)) continue;
    p.next(); cabin(p, x, z, 0, alongX); if (g.chance(0.4)) cabin(p, x + (alongX ? g.range(-1.5, 1.5) : 0), z + (alongX ? 0 : g.range(-1.5, 1.5)), C, alongX); else if (g.chance(0.3)) cabin(p, x, z, C, !alongX);
    const a = alongX ? facing(s, 0) : facing(0, s), [dx, dz] = ahead(a); p.note(g.chance(0.5) ? 'x:unowned-shop' : 'x:unowned-door', x + dx * A, z + dz * A, a, 1.5, 0.44, 2.6, true); const b = alongX ? facing(0, s) : facing(s, 0), [ex, ez] = ahead(b); p.note(g.chance(0.5) ? 'x:unowned-seat' : 'x:unowned-bed', x + ex * (B + 0.6), z + ez * (B + 0.6), b, 1.2, 0.4, 0.6, false);
  }
}
/** Cabins stacked in a frame, two deep, no two floors alike, workshop underneath. */
function stack(p: Kin, q: Plot, floors: number) {
  const g = p.r, [hx, hz] = spanOf(q), [dx, dz] = ahead(q.a), tx = Math.cos(q.a), tz = Math.sin(q.a), along = Math.abs(tx) > 0.5, at = (t: number, d: number): [number, number] => [q.x + tx * t + dx * d, q.z + tz * t + dz * d]; p.next();
  const n = Math.max(1, Math.floor((q.w * 2 - 0.6) / (B * 2 + 0.12))), w = (n * (B * 2 + 0.12)) / 2, deep = Math.min(q.d - 1.2, A + 0.9);
  // Ground floor: posts and a back wall, or cabins with their ends open for trade.
  const works = g.chance(0.5), y0 = works ? 4.3 : C + 0.1;
  if (works) { const [bx, bz] = at(0, -deep * 0.45); p.box(bx, bz, along ? w : deep * 0.5, along ? deep * 0.5 : w, 0, y0 - 0.4, S.Cabin); p.box(q.x, q.z, along ? w + 0.3 : deep + 0.3, along ? deep + 0.3 : w + 0.3, y0 - 0.4, y0, S.Metal); for (const s of [-1, 1]) { const [cx, cz] = at(s * w, deep); p.box(cx, cz, 0.22, 0.22, 0, y0 - 0.4, S.Metal); } const m = Math.max(1, Math.floor(w / 3)); for (let i = 0; i < m; i++) { const [cx, cz] = at(((i + 0.5) / m - 0.5) * 2 * w, deep * 0.05 + 0.62); p.note(i === (m >> 1) && m > 1 ? 'x:unowned-door' : 'x:unowned-bench', cx, cz, q.a, 1.7, 0.7, 2.4, i !== (m >> 1) || m === 1); } }
  else for (let i = 0; i < n; i++) { const [cx, cz] = at((i - (n - 1) / 2) * (B * 2 + 0.12), 0); cabin(p, cx, cz, 0, !along, deep); const [ex, ez] = at((i - (n - 1) / 2) * (B * 2 + 0.12), deep); p.note(i % 3 === 1 || n === 1 ? 'x:unowned-door' : 'x:unowned-shop', ex, ez, q.a, 1.5, 0.44, 2.6, i % 3 !== 1 && n > 1); }
  for (let f = 0; f < floors; f++) {
    const b = y0 + f * C, thin = f > floors - 3 ? 0.3 : 0.08;
    if (g.chance(0.22) && w > 4.6) { const k = Math.floor((w * 2) / (A * 2 + 0.1)); for (let i = 0; i < k; i++) for (const d of [-1, 1]) if (!g.chance(thin)) { const [cx, cz] = at((i - (k - 1) / 2) * (A * 2 + 0.1), d * (B + 0.1)); cabin(p, cx, cz, b, along); } }
    else for (let i = 0; i < n; i++) if (!g.chance(thin)) { const [cx, cz] = at((i - (n - 1) / 2) * (B * 2 + 0.12), g.pick([-0.4, 0, 0, 0.5, 1.1])); cabin(p, cx, cz, b, !along); }
  }
  const top = y0 + floors * C, [ex, ez] = at(-w - 0.25, -deep * 0.3); if (floors > 2) { p.box(ex, ez, 0.22, 0.22, 0, top + 2.6, S.Metal); p.drum(ex, ez, 0.34, top + 2.6, top + 3.3, S.Glow, 0.6, 6); } void hx; void hz;
  if (g.chance(0.6)) { const [sx, sz] = at(w * 0.2, 0); const h = over(p, sx, sz); if (h > 3) p.note('x:unowned-roof', sx, sz, q.a, Math.min(w * 0.4, 1.6), 1.6, h, false); }
  if (floors > 3) { const [sx, sz] = at(w + 0.1, 0); p.note('x:unowned-stairs', sx, sz, q.a + Math.PI / 2, 3.2, 0.7, Math.min(top, 16), false); }
}
/** A core with cabins plugged into all four sides, and a lamp that says who is home. */
function plugs(p: Kin, x: number, z: number, h: number, a: number) {
  const g = p.r, c = 2.5; p.next(); p.box(x, z, c, c, 0, h, S.Metal); p.box(x, z, c + 3.6, c + 3.6, 0, 3.6, S.Cabin); p.box(x, z, c + 3.9, c + 3.9, 3.6, 4, S.Metal);
  const n = Math.floor((h - 5.5) / C); for (let f = 0; f < n; f++) for (let s = 0; s < 4; s++) { if (g.chance(0.12)) continue; const [dx, dz] = ahead(s * 1.5708), off = ((f + s) % 2 ? 1 : -1) * 0.85, k = c + 1.9 + g.pick([0, 0, 0.5]), y = 4.6 + f * C + s * 0.4; p.box(x + dx * k + dz * off, z + dz * k - dx * off, dx ? 1.95 : 1.7, dx ? 1.7 : 1.95, y, y + 2.75, S.Cabin); }
  p.box(x, z, c + 0.5, c + 0.5, h, h + 0.5, S.Metal); p.drum(x, z, 1.5, h + 0.5, h + 1.3, S.Glow, 1, 6); p.drum(x, z, 1.7, h + 1.3, h + 1.8, S.Metal, 0.6, 6); p.mast(x, z, 0.3, h + 1.8, h + 9);
  for (let s = 0; s < 4; s++) { const b = a + s * 1.5708; p.wall(s ? 'x:unowned-shop' : 'x:unowned-door', x, z, c + 3.6, b, 1.5, 0.44, 2.6, !!s); }
}
/** Crane on legs over a yard, with somebody's new front room in its hook. */
function gantry(p: Kin, x: number, z: number, hx: number, hz: number, h: number, alongX: boolean) {
  const g = p.r; p.next(); const L = alongX ? hx : hz, W = alongX ? hz : hx, at = (t: number, q: number): [number, number] => (alongX ? [x + t, z + q] : [x + q, z + t]), put = (t: number, q: number, a: number, b: number, y0: number, y1: number, skin: SkinId) => { const [cx, cz] = at(t, q); p.box(cx, cz, alongX ? a : b, alongX ? b : a, y0, y1, skin); };
  for (const s of [-1, 1]) { for (const e of [-1, 1]) { put(e * L, s * W, 0.42, 0.42, 0, h, S.Metal); put(e * L, s * W, 0.9, 0.9, 0, 0.7, S.Solid); } put(0, s * W, L + 0.8, 0.4, h, h + 1.1, S.Metal); }
  const t = g.range(-0.5, 0.5) * L, y = h * g.range(0.42, 0.55), q = g.range(-0.3, 0.3) * W; put(t, 0, 0.55, W + 0.6, h + 1.1, h + 2.1, S.Metal); put(t, q, 1.1, 1.1, h + 0.2, h + 1.1, S.Metal); put(t, q, 4.2, 1.7, y, y + 3, S.Cabin); put(t, q, 0.05, 0.05, y + 3, h + 0.2, S.Metal);
  const [lx, lz] = at(t, W + 0.6); p.drum(lx, lz, 0.4, h + 2.1, h + 2.7, S.Glow, 1, 6);
}
/** Open shed: back and side walls, a saw-toothed roof, work going on under it. */
function shed(p: Kin, x: number, z: number, w: number, d: number, a: number) {
  const [dx, dz] = ahead(a), tx = Math.cos(a), tz = Math.sin(a), along = Math.abs(tx) > 0.5, put = (t: number, q: number, u: number, v: number, b: number, h: number, skin: typeof S.Cabin | typeof S.Metal, taper = 1) => p.box(x + tx * t + dx * q, z + tz * t + dz * q, along ? u : v, along ? v : u, b, h, skin, taper); p.next();
  put(0, -d + 0.25, w, 0.25, 0, 5, S.Cabin); for (const s of [-1, 1]) { put(s * (w - 0.25), 0, 0.25, d, 0, 5, S.Cabin); } put(0, 0, w + 0.4, d + 0.8, 5, 5.45, S.Metal); const n = Math.max(1, Math.round(w / 3)); for (let i = 0; i < n; i++) put(((i + 0.5) / n - 0.5) * 2 * w, 0, w / n - 0.15, d * 0.9, 5.45, 6.7, S.Cabin, 0.62);
  const m = Math.max(1, Math.floor(w / 3.2)); for (let i = 0; i < m; i++) { const t = ((i + 0.5) / m - 0.5) * 1.8 * w; p.note('x:unowned-bench', x + tx * t - dx * (d - 1.4), z + tz * t - dz * (d - 1.4), a, 1.7, 0.7, 2.4, true); } p.note('x:unowned-lift', x + dx * 0.5, z + dz * 0.5, a, 1.6, 1.4, 2.2, true); p.note('x:unowned-halo', x, z, 0, 7, 7, 4.4);
}

/** A second row inside the first, looking out at a lane behind the street, and whatever is left in the very middle. */
function within(_p: Kin, y: readonly [number, number, number, number], r: Rng, mid: (x: number, z: number, hx: number, hz: number) => void, each: (q: Plot) => void) {
  const { plots, yard } = front([y[0] + 5, y[1] - 5, y[2] + 5, y[3] - 5], r, 12, [10, 17], 2, 6), M = middle(yard); for (const q of plots) each(q); if (Math.min(M.hx, M.hz) > 9) mid(M.x, M.z, M.hx, M.hz);
}

export const unowned: EnclaveForm = {
  gate(p, e) { gates(p, e, 'x:unowned-gatepost', 'x:unowned-gate', 8, 0.5); },
  block(o, r, _T, e) {
    const p = new Kin(o, r), plan = pick4(o, e), lot = o.lot, L = middle(lot), up = clamp(1 + Math.round(o.density * 3), 1, 3);
    if (plan === 0) {
      // Stacks all round, a yard with docks in the middle.
      const { plots, yard } = front(lot, r, 13, [9, 15], 3, 4.5); for (const q of plots) stack(p, q, r.int(2, 5) + up);
      within(p, yard, r, (x, z, hx, hz) => { gantry(p, x, z, hx * 0.8, hz * 0.6, 15, true); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) p.note('x:unowned-dock', x + (i - 2.5) * 4.6, z + s * hz * 0.8, facing(0, -s), 0.9, 0.5, 2.4, true, true); }, (q) => (q.at < -0.3 && q.side < 2 ? shed(p, q.x, q.z, q.w - 0.4, q.d - 0.8, q.a) : stack(p, q, r.int(1, 3))));
    } else if (plan === 1) {
      // Workshops open to the street on the long sides, stacks at the ends.
      const { plots, yard } = front(lot, r, 12, [15, 19], 2, 4.5), Y = middle(yard); for (const q of plots) if (q.side < 2 && Math.abs(q.at) < 0.72) shed(p, q.x, q.z, q.w - 0.6, q.d - 0.8, q.a); else stack(p, q, r.int(3, 6) + up);
      for (const e of [-1, 1]) { gantry(p, Y.x + e * Y.hx * 0.5, Y.z, Y.hx * 0.42, Y.hz * 0.86, 18, false); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) stack(p, { x: Y.x + e * (6 + Y.hx * 0.15 + i * (Y.hx - 6) * 0.31), z: Y.z + s * Y.hz * 0.3, w: Y.hx * 0.13, d: Math.min(7, Y.hz * 0.2), a: facing(0, s * (i % 2 ? 1 : -1)), at: 0, side: 0 }, r.int(1, 3)); for (const s of [-1, 1]) shed(p, Y.x + e * Y.hx * 0.5, Y.z + s * Y.hz * 0.72, Y.hx * 0.3, 4.5, facing(0, -s)); }
    } else if (plan === 2) {
      // Plug towers, low rows between them.
      const n = clamp(Math.round(L.hx / 15), 2, 4), m = clamp(Math.round(L.hz / 15), 2, 4), w = L.hx / n, d = L.hz / m;
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const x = L.x - L.hx + (2 * i + 1) * w, z = L.z - L.hz + (2 * j + 1) * d, a = j === 0 ? facing(0, -1) : j === m - 1 ? facing(0, 1) : i === 0 ? facing(-1, 0) : facing(1, 0); if ((i + j) % 2 === 0) plugs(p, x, z, r.range(20, 34) + up * 2, a); else stack(p, { x, z, w: (Math.abs(Math.cos(a)) > 0.5 ? w : d) - 2, d: (Math.abs(Math.cos(a)) > 0.5 ? d : w) - 2, a, at: 0, side: Math.abs(Math.cos(a)) > 0.5 ? 0 : 2 }, r.int(1, 4)); }
    } else {
      // Two long terraces of cabins with a street of their own between.
      const { plots, yard } = front(lot, r, 13, [18, 24], 2, 5), Y = middle(yard); for (const q of plots) stack(p, q, (q.side < 2 ? r.int(1, 3) : r.int(4, 7)) + up);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) stack(p, { x: Y.x + (i - 1) * Y.hx * 0.68, z: Y.z + s * (4 + 6.4), w: Y.hx * 0.32, d: 6.2, a: facing(0, -s), at: 0, side: 0 }, r.int(1, 4)); plugs(p, Y.x - Y.hx + 3, Y.z + Y.hz - 3, 26, 0); plugs(p, Y.x + Y.hx - 3, Y.z - Y.hz + 3, 30, 0);
    }
    parked(p, lot, 70);
  },

  /** The charging plaza: a mast with everybody's light on it, sails that drink the sun, docks under them, open workshops looking on. */
  heart(o, r) {
    const p = new Kin(o, r), L = middle(o.lot), { x, z } = L, m = Math.min(L.hx, L.hz);
    p.next(); p.drum(x, z, 7, 0, 0.35, S.Solid, 1, 8); p.drum(x, z, 1.9, 0, 30, S.Metal, 0.6, 8); for (let i = 0; i < 9; i++) { const y = 7 + i * 2.6; p.drum(x, z, 3.4 - i * 0.2, y, y + 0.5, S.Metal, 1, 8); p.drum(x, z, 3.15 - i * 0.2, y + 0.5, y + 0.95, S.Glow, 1, 8); } p.drum(x, z, 3.6, 30, 33, S.Cabin, 1.25, 8); p.drum(x, z, 4.7, 33, 33.6, S.Metal, 1, 8); p.drum(x, z, 3.6, 33.6, 34.6, S.Glow, 0.8, 8); p.mast(x, z, 0.6, 34, 46);
    p.note('x:unowned-halo', x, z, 0, 14, 14, 9, false, true);
    // Sails: a stalk and a tilted-looking dish of cells, docks round the foot.
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.3927, k = m * 0.4, cx = x + Math.cos(a) * k, cz = z + Math.sin(a) * k, h = i % 2 ? 7.4 : 9.2, R = m * 0.115; p.next(); p.drum(cx, cz, 0.42, 0, h, S.Metal, 0.7, 6); p.drum(cx, cz, 0.7, h - 1.3, h, S.Metal, R / 0.75, 6); p.drum(cx, cz, R * 1.02, h, h + 0.3, S.Glow, 1, 6); p.drum(cx, cz, R, h + 0.3, h + 0.6, S.Cabin, 0.97, 6); p.note('x:unowned-halo', cx, cz, 0, 6, 6, h - 1, false, true); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const cx = x + sx * (L.hx - 7.5), cz = z + sz * (L.hz - 7.5); if (sx * sz > 0) plugs(p, cx, cz, r.range(31, 38), facing(0, sz)); else { stack(p, { x: cx - sx * 1, z: cz, w: 7.6, d: 6.6, a: facing(0, sz), at: 0, side: 0 }, 8); } shed(p, cx - sx * 20, cz + sz * 1.5, 8, 5, facing(0, -sz)); shed(p, cx + sx * 1.5, cz - sz * 20, 8, 5, facing(-sx, 0)); }
    // Rows down both sides of every way in, so that the plaza has walls, and a crane over each to say where the way is.
    for (const [ux, uz, len] of [[1, 0, L.hx], [-1, 0, L.hx], [0, 1, L.hz], [0, -1, L.hz]] as const) { const t = len * 0.67, w = len * 0.17; for (const s of [-1, 1]) stack(p, { x: x + ux * t - uz * s * 13.6, z: z + uz * t + ux * s * 13.6, w, d: 6, a: facing(uz * s, -ux * s), at: 0, side: ux ? 0 : 2 }, r.int(2, 4)); gantry(p, x + ux * len * 0.44, z + uz * len * 0.44, 7, 7, 13.5, !!uz); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const k = m * 0.46; stack(p, { x: x + sx * k, z: z + sz * k, w: 6, d: 6, a: facing(0, -sz), at: 0, side: 0 }, r.int(1, 3)); }
    parked(p, o.lot, 90, 5);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.26; p.note(i % 3 ? 'x:unowned-seat' : 'x:unowned-shrine', x + Math.cos(a) * 8.6, z + Math.sin(a) * 8.6, facing(Math.cos(a), Math.sin(a)), i % 3 ? 1.2 : 0.6, 0.4, i % 3 ? 0.5 : 1.8, !(i % 3), true); }
    for (const [ux, uz, len] of [[1, 0, L.hx], [-1, 0, L.hx], [0, 1, L.hz], [0, -1, L.hz]] as const) { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const t = len - 5 - i * 4.4; p.note(i % 2 ? 'x:unowned-counter' : 'x:unowned-stall', x + ux * t - uz * s * 4.4, z + uz * t + ux * s * 4.4, facing(uz * s, -ux * s), 1.7, 1.1, 2.6, true, true); } for (let i = 0; i < 3; i++) { const t = len - 3 - i * 7; p.note('x:unowned-string', x + ux * t, z + uz * t, ux ? Math.PI / 2 : 0, 5.6, 0.1, 5.4, false, true); } }
    // Docks last: not where a crane has put its foot.
    for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { const a = (i / 8) * TAU + 0.3927, b = j * 1.5708 + 0.785, cx = x + Math.cos(a) * m * 0.4 + Math.cos(b) * 2.3, cz = z + Math.sin(a) * m * 0.4 + Math.sin(b) * 2.3; if (!o.vols.some((v) => v.n === 4 && v.b < 2 && Math.abs(v.x - cx) < v.hx + 0.9 && Math.abs(v.z - cz) < v.hz + 0.9)) p.note('x:unowned-dock', cx, cz, facing(Math.cos(b), Math.sin(b)), 0.9, 0.5, 2.4, true, true); }
  },

  fit(p, e, heart) {
    const { r, o } = p, lot = o.lot, L = middle(lot);
    swap(p, { tree: 'x:unowned-tree', bench: 'x:unowned-seat', planter: 'x:unowned-bed', kiosk: 'x:unowned-stall', cart: 'x:unowned-stall', hydrant: 'x:gone', parklet: 'x:unowned-bed', bin: 'x:unowned-crate', post: 'x:unowned-crate', charger: 'x:unowned-dock' }, 0.22);
    noted(p); this.gate(p, e); strung(p, 'x:unowned-string', 7.6, 0.5); dress(p, 'unowned', heart);
    for (let i = 0; i < 130; i++) {
      const x = r.range(lot[0] + 1.2, lot[1] - 1.2), z = r.range(lot[2] + 1.2, lot[3] - 1.2), k = r.weighted([['x:unowned-crate', 4], ['x:unowned-bed', 3.4], ['x:unowned-seat', 1.4], ['x:unowned-dock', 1.6], ['x:unowned-tree', 2.6], ['tank', 0.7], ['x:unowned-lift', 0.5]] as const); if (heart && (Math.min(Math.abs(x - L.x), Math.abs(z - L.z)) < 3.6 || Math.hypot(x - L.x, z - L.z) < 11)) continue;
      const [hx, hz, t, solid] = ({ 'x:unowned-crate': [0.6, 0.6, 1, true], 'x:unowned-bed': [1.4, 0.45, 0.6, false], 'x:unowned-seat': [1.2, 0.4, 0.5, false], 'x:unowned-dock': [0.9, 0.5, 2.4, true], 'x:unowned-tree': [0.22, 0.22, 2.5, true], tank: [1.2, 1.2, 2.6, true], 'x:unowned-lift': [1.6, 1.4, 2.2, true] } as const)[k]; p.try(k, x, z, hx, hz, t, solid, r.int(0, 3) * 1.5708, true);
    }
  },
};
