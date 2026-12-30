import { clamp } from '../../core/math';
import { Skin } from '../cityvol';
import type { EnclaveForm } from './index';
import { Kin, ahead, facing, front, gates, middle, noted, pick4, spanOf, strung, swap, type Plot, type Rect } from './weave';

/**
 * Thessil houses are planted, not built. A street of theirs is young trees grown shoulder to shoulder and hollowed as they went;
 * behind it stand the old ones, joined at the shoulder by roots that somebody has been training for a hundred years.
 */
const S = Skin, TAU = Math.PI * 2;
/** A bough's worth of leaves. */
function bough(p: Kin, x: number, y: number, z: number, R: number, squash = 0.72, n = 20) {
  const k = R * squash; if (R < 3.3) return p.spun(x, z, [[R * 0.6, y - k * 0.5], [R, y], [R * 0.12, y + k * 0.9]], S.Crown, 8);
  p.spun(x, z, [[R * 0.5, y - k * 0.6], [R, y - k * 0.08], [R * 0.78, y + k * 0.52], [R * 0.1, y + k * 0.92]], S.Crown, n);
}
/** A living house: flared foot, door toward `a`, leaves above. `C` is how far its crown reaches. */
function houseTree(p: Kin, x: number, z: number, r: number, h: number, C: number, a: number, trade = true) {
  const g = p.r; p.next();
  p.spun(x, z, [[r * 1.42, 0], [r * 1.06, 1.5], [r * 0.86, h * 0.55], [r * 0.5, h]], S.Bark);
  const roots = r > 2.6 ? 5 : 3; for (let i = 0; i < roots; i++) { const b = a + ((i + 0.5) / roots) * TAU, [dx, dz] = ahead(b); if (Math.abs(Math.sin((b - a) / 2)) < 0.42) continue; p.drum(x + dx * r * 1.45, z + dz * r * 1.45, r * 0.34, 0, r * g.range(0.6, 1), S.Bark, 0.2, 8); }
  if (h > 11 && r > 2.4) { const y = h * g.range(0.38, 0.48); p.drum(x, z, r * 1.25, y - 0.7, y, S.Bark, 1.32); p.drum(x, z, r * 1.65, y, y + 0.28, S.Wood); }
  // Boughs: one over the top, the rest where there is light.
  const n = C > 7 ? 4 : 3, b0 = g.range(0, TAU);
  for (let i = 0; i < n; i++) { const b = b0 + i * 2.4, k = C * g.range(0.42, 0.55), R = C * g.range(0.44, 0.56), y = h * g.range(0.78, 1) + R * 0.1; bough(p, x + Math.cos(b) * k, y, z + Math.sin(b) * k, R); if (C > 7) p.drum(x + Math.cos(b) * k * 0.42, z + Math.sin(b) * k * 0.42, r * 0.3, h * 0.6, y, S.Bark, 0.6, 8); }
  bough(p, x, h + C * 0.26, z, C * 0.6, 0.85);
  p.wall('x:thessil-door', x, z, r * 1.24, a, 1.2, 0.4, 3);
  if (trade) for (const e of r > 4 ? [-1, 1] : [1]) p.wall('x:thessil-shop', x, z, r * 1.17, a + e * Math.min(1.2, 3.9 / r), 1.4, 0.44, 2.7, true);
}
/** One that was cut long ago, by somebody else, and never stopped growing. A garden on top. */
function stump(p: Kin, x: number, z: number, rx: number, rz: number, h: number, a: number, half: number) {
  const g = p.r, r = Math.min(rx, rz); p.next(); const layer = (k0: number, k1: number, b: number, t: number, skin: typeof S.Bark | typeof S.Crown | typeof S.Green) => p.add(x, z, rx * k0, rz * k0, b, t, 20, k1 / k0, skin);
  layer(1, 0.95, 0, 1.3, S.Bark); layer(0.95, 0.9, 1.3, h, S.Bark); layer(0.94, 0.9, h - 0.5, h + 0.35, S.Bark); layer(0.72, 0.62, h + 0.35, h + 1, S.Green);
  if (g.chance(0.75)) { const q = r * 0.3; p.drum(x + g.range(-1, 1) * q, z + g.range(-1, 1) * q, 0.32, h, h + 4, S.Bark, 0.6, 8); bough(p, x, h + 4.4, z, r * g.range(0.62, 0.85)); } else for (let i = 0; i < 4; i++) bough(p, x + Math.cos(i * 1.6) * rx * 0.55, h + 0.7, z + Math.sin(i * 1.6) * rz * 0.55, r * 0.3, 0.8, 8);
  const out = Math.abs(Math.sin(a)) > 0.7 ? rx : rz, side = Math.abs(Math.sin(a)) > 0.7 ? rz : rx, tx = Math.cos(a), tz = Math.sin(a), [dx, dz] = ahead(a);
  const n = Math.max(1, Math.floor((half * 1.5) / 5)); for (let i = 0; i <= n; i++) { const t = (i / n - 0.5) * 2 * side * 0.62, k = out * Math.sqrt(1 - (t / side) ** 2) * 0.98, b = a - Math.asin(clamp(t / side, -1, 1)) * 0.7; if (i === n >> 1) p.note('x:thessil-door', x + dx * k + tx * t, z + dz * k + tz * t, b, 1.2, 0.4, 3); else p.note('x:thessil-shop', x + dx * k + tx * t, z + dz * k + tz * t, b, 1.4, 0.44, 2.7, true); }
}
/** Cellars under a bank: a wall of roots with doors in it, turf and saplings over. */
function bank(p: Kin, q: Plot, h: number) {
  const g = p.r, [hx, hz] = spanOf(q), [dx, dz] = ahead(q.a), tx = Math.cos(q.a), tz = Math.sin(q.a); p.next();
  p.box(q.x, q.z, hx, hz, 0, h, S.Bark, 0.95); p.box(q.x, q.z, hx * 0.98, hz * 0.98, h, h + 1.5, S.Green, 0.78); p.box(q.x, q.z, hx * 0.76, hz * 0.76, h + 1.5, h + 2.6, S.Green, 0.5);
  const n = Math.max(2, Math.round(q.w / 4)); for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n - 0.5) * 1.8 * q.w, back = g.range(-0.5, 0.3) * q.d, C = g.range(1.8, 3.2), y = h + g.range(3.5, 6); p.drum(q.x + tx * t + dx * back, q.z + tz * t + dz * back, 0.26, h, y, S.Bark, 0.6, 8); bough(p, q.x + tx * t + dx * back, y + C * 0.3, q.z + tz * t + dz * back, C, 0.85, 8); }
  const m = Math.max(1, Math.round(q.w / 3.5)), door = g.int(0, m - 1); for (let i = 0; i < m; i++) { const t = ((i + 0.5) / m - 0.5) * 2 * q.w; p.note(i === door ? 'x:thessil-door' : 'x:thessil-shop', q.x + dx * (q.d * 0.985 + 0.1) + tx * t, q.z + dz * (q.d * 0.985 + 0.1) + tz * t, q.a, 1.3, 0.44, 2.9, i !== door); }
}
/** A hall: two rows of trees planted to lean together. `long` along x or z. */
function hall(p: Kin, x: number, z: number, half: number, wide: number, h: number, alongX: boolean) {
  p.next(); const n = Math.max(2, Math.round(half / 3)), at = (t: number, q: number): [number, number] => (alongX ? [x + t, z + q] : [x + q, z + t]);
  p.box(x, z, alongX ? half - 0.8 : wide - 0.6, alongX ? wide - 0.6 : half - 0.8, 0, h, S.Wood);
  for (let i = 0; i <= n; i++) { const t = (i / n - 0.5) * 2 * half; for (const s of [-1, 1]) { const [a, b] = at(t, s * wide * 0.96); p.drum(a, b, 0.66, 0, h + 1.2, S.Bark, 0.7, 8); } }
  // Their crowns have run together: fewer than there are trunks.
  const m = Math.max(2, Math.round(half / 4.7)); for (let i = 0; i < m; i++) { const [a, b] = at(((i + 0.5) / m - 0.5) * 2 * half, 0); bough(p, a, h + 0.9, b, wide * 1.2, 0.64); }
  for (const s of [-1, 1]) { const [a, b] = at(s * (half - 0.75), 0); p.note('x:thessil-door', a, b, alongX ? facing(s, 0) : facing(0, s), 1.2, 0.4, 3); for (const e of [-1, 1]) { const [c, d] = at(e * half * 0.45, s * (wide - 0.55)); p.note('x:thessil-shop', c, d, alongX ? facing(0, s) : facing(s, 0), 1.4, 0.44, 2.7, true); } }
}
/** What grows where nobody has planted: bushes in knots, a sapling in some of them. Knots stand at least a lane apart. */
function brush(p: Kin, [x0, x1, z0, z1]: Rect, tries: number, clear = 1.5, lanes = 0) {
  const g = p.r; for (let i = 0; i < tries; i++) {
    const x = g.range(x0, x1), z = g.range(z0, z1), R = g.range(1.2, 3); if (Math.min(Math.abs(x - (x0 + x1) / 2), Math.abs(z - (z0 + z1) / 2)) < lanes + R || !p.free(x, z, R + clear)) continue; p.next();
    const n = R > 2 ? 3 : 1; for (let j = 0; j < n; j++) { const a = j * 2.1 + i, k = n > 1 ? R * 0.55 : 0, q = R * (n > 1 ? 0.5 : 0.8), y = q * g.range(0.9, 1.6); p.spun(x + Math.cos(a) * k, z + Math.sin(a) * k, [[q * 0.8, 0], [q, y * 0.4], [q * 0.25, y]], S.Crown, 8); }
    if (g.chance(0.45)) { const h = g.range(3.4, 6.5), C = g.range(1.7, 3); p.drum(x, z, 0.3, 0, h, S.Bark, 0.6, 8); bough(p, x, h + C * 0.25, z, C, 0.85, 8); }
  }
}
/** Bridges from one trunk to the next. */
const joined = (p: Kin, l: readonly (readonly [number, number, number])[], y: number) => { for (let i = 1; i < l.length; i++) { const [ax, az, ar] = l[i - 1]!, [bx, bz, br] = l[i]!, d = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / d, uz = (bz - az) / d, from = ar, to = d - br, m = (from + to) / 2; if (to - from > 2.5 && to - from < 34) p.note('x:thessil-bridge', ax + ux * m, az + uz * m, Math.atan2(uz, ux), (to - from) / 2, 0.7, y + (i % 2) * 1.2, false, true); } };

export const thessil: EnclaveForm = {
  gate(p, e) { gates(p, e, 'x:thessil-gatepost', 'x:thessil-gate', 8, 0.5); },
  block(o, r, _T, e) {
    const p = new Kin(o, r), plan = pick4(o, e), lot = o.lot, L = middle(lot);
    if (plan === 0) {
      // Stumps along the street, an orchard of old houses behind, bridged.
      const { plots, yard } = front(lot, r, 13, [13, 18], 3, 4.5), Y = middle(yard); for (const q of plots) { const [hx, hz] = spanOf(q); stump(p, q.x, q.z, hx * 0.97, hz * 0.93, r.range(4.6, 8), q.a, q.w); }
      const l: [number, number, number][] = []; for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + r.range(-0.2, 0.2), x = Y.x + Math.cos(a) * Y.hx * 0.66, z = Y.z + Math.sin(a) * Y.hz * 0.66, q = r.range(2.6, 3.6); houseTree(p, x, z, q, r.range(13, 20), r.range(7.5, 10), facing(Y.x - x, Y.z - z)); l.push([x, z, q]); }
      l.push(l[0]!); joined(p, l, 6.2); p.note('x:thessil-shrine', Y.x, Y.z, 0, 0.8, 0.8, 2, true, true);
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.5, x = Y.x + Math.cos(a) * (Y.hx - 6.5), z = Y.z + Math.sin(a) * (Y.hz - 6.5); if (p.free(x, z, 4.5)) houseTree(p, x, z, r.range(1.9, 2.4), r.range(8, 12), r.range(4.6, 6), facing(Y.x - x, Y.z - z), i % 3 === 0); } brush(p, yard, 60);
    } else if (plan === 1) {
      // Banks of cellars, and one great tree on the green between them.
      const { plots, yard } = front(lot, r, 12, [18, 26], 1, 5), Y = middle(yard); for (const q of plots) bank(p, q, r.range(3.6, 4.6));
      houseTree(p, Y.x, Y.z, 5.4, r.range(24, 29), Math.min(Y.hx, Y.hz) * 0.62, r.int(0, 3) * 1.5708);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) stump(p, Y.x + sx * Y.hx * 0.72, Y.z + sz * Y.hz * 0.72, 5, 5, r.range(4, 6), facing(-sx, 0), 3);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + 0.31, x = Y.x + Math.cos(a) * Y.hx * 0.6, z = Y.z + Math.sin(a) * Y.hz * 0.6; if (p.free(x, z, 4.5)) houseTree(p, x, z, r.range(2, 2.7), r.range(9, 14), r.range(5, 7), facing(Y.x - x, Y.z - z), i % 2 === 0); } brush(p, yard, 60);
    } else if (plan === 2) {
      // High forest: big trees on a grid close enough that their crowns make one roof.
      const n = clamp(Math.round(L.hx / 13), 2, 5), m = clamp(Math.round(L.hz / 13), 2, 5), w = L.hx / n, d = L.hz / m, k = Math.min(w, d), rows: [number, number, number][][] = [];
      for (let j = 0; j < m; j++) { rows.push([]); for (let i = 0; i < n; i++) { const x = L.x - L.hx + (2 * i + 1) * w + r.range(-1, 1), z = L.z - L.hz + (2 * j + 1) * d + r.range(-1, 1), q = k * r.range(0.27, 0.36), edge = j === 0 ? facing(0, -1) : j === m - 1 ? facing(0, 1) : i === 0 ? facing(-1, 0) : i === n - 1 ? facing(1, 0) : facing(0, 1); houseTree(p, x, z, q, r.range(16, 27), k * 0.98, edge); rows[j]!.push([x, z, q]); } joined(p, rows[j]!, 7 + (j % 2) * 2); }
      for (let j = 1; j < m; j++) joined(p, [rows[j - 1]![j % n]!, rows[j]![j % n]!], 9.4);
    } else {
      // Halls side by side with beds between, trees at the corners.
      const n = Math.max(3, Math.floor((L.hz * 2 - 20) / 17)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) houseTree(p, L.x + sx * (L.hx - 6.5), L.z + sz * (L.hz - 6.5), 3.8, r.range(13, 19), 6.4, facing(0, sz));
      for (let i = 0; i < n; i++) { const z = L.z + ((i + 0.5) / n - 0.5) * (L.hz * 2 - 30), l = L.hx * 0.44; for (const s of [-1, 1]) hall(p, L.x + s * (l + 3), z, l - 1, 4.1, r.range(4.4, 5.6), true); for (let j = 0; j < 7; j++) if (i) p.note('x:thessil-bed', L.x + ((j + 0.5) / 7 - 0.5) * L.hx * 1.6, z - (L.hz * 2 - 30) / n / 2, 0, 1.5, 0.45, 0.6, false, true); }
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = L.x + (i - 1) * (L.hx * 0.5), w = L.hx * 0.21; stump(p, x, L.z + s * (L.hz - 5.5), w, 5, r.range(4, 6.5), facing(0, s), w); }
    }
    if (plan > 1) brush(p, lot, plan === 2 ? 40 : 26);
  },

  /** The grove: the mother tree, seven of her children round her, and roots to walk under between them. */
  heart(o, r) {
    const p = new Kin(o, r), L = middle(o.lot), m = Math.min(L.hx, L.hz), { x, z } = L, w = clamp(m * 0.12, 5, 7.6), H = 47;
    p.next(); p.spun(x, z, [[w * 1.6, 0], [w * 1.18, 3], [w * 0.95, 11], [w * 0.8, 25], [w * 0.62, H]], S.Bark);
    for (let i = 0; i < 9; i++) { const b = (i / 9) * TAU + 0.35; if (i % 2) p.drum(x + Math.cos(b) * w * 1.5, z + Math.sin(b) * w * 1.5, w * 0.32, 0, r.range(5, 9), S.Bark, 0.25, 8); p.drum(x + Math.cos(b) * w * 0.7, z + Math.sin(b) * w * 0.7, w * 0.34, 9, r.range(28, 36), S.Bark, 0.5, 8); }
    for (const [y, k] of [[13, 1.85], [21, 1.6]] as const) { p.drum(x, z, w * 1.05, y - 1.6, y, S.Bark, k / 1.05); p.drum(x, z, w * k, y, y + 0.35, S.Wood); }
    for (let i = 0; i < 9; i++) { const b = i * 0.698 + 0.2, k = m * (i % 2 ? 0.42 : 0.28), R = m * (i % 2 ? 0.27 : 0.23), y = i % 2 ? r.range(30, 35) : r.range(41, 47); bough(p, x + Math.cos(b) * k, y, z + Math.sin(b) * k, R, 0.6); p.drum(x + Math.cos(b) * k * 0.45, z + Math.sin(b) * k * 0.45, w * 0.3, y - 14, y, S.Bark, 0.6, 8); }
    bough(p, x, H + 6, z, m * 0.33, 0.62);
    for (let i = 0; i < 4; i++) p.wall('x:thessil-door', x, z, w * 1.44, i * 1.5708, 1.3, 0.4, 3.2);
    const l: [number, number, number][] = [];
    for (let i = 0; i < 8; i++) {
      const b = (i / 8) * TAU + 0.3927, k = m * 0.7, q = r.range(2.7, 3.5), cx = x + Math.cos(b) * k, cz = z + Math.sin(b) * k; houseTree(p, cx, cz, q, r.range(12, 17), r.range(6.5, 8.5), facing(-Math.cos(b), -Math.sin(b)), true); l.push([cx, cz, q]);
      // Roots leave the trunk high up and come down beyond the walk. Where they land they are as solid as the tree.
      const f = b + 0.3927, far = m * 0.44; if (i % 2 === 0) { p.note('x:thessil-root', x, z, f - Math.PI / 2, far, w, 9 + (i % 4), false, true); p.next(); p.drum(x + Math.cos(f) * far, z + Math.sin(f) * far, 1.5, 0, 2.4, S.Bark, 0.55, 8); }
    }
    l.push(l[0]!); joined(p, l, 5.6);
    for (let i = 0; i < 8; i++) { const b = (i / 8) * TAU + 0.3927, a = Math.atan2(Math.sin(b), Math.cos(b)), from = w * 1.6, to = m * 0.7 - 3.2; p.note('x:thessil-bridge', x + Math.cos(b) * (from + to) / 2, z + Math.sin(b) * (from + to) / 2, a, (to - from) / 2, 0.7, 13.2 - (i % 2) * 0.01, false, true); }
    // Behind the ring, groves of younger houses; under everything, whatever will grow there.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const [u, v] of [[0.86, 0.5], [0.5, 0.86], [0.68, 0.72]] as const) { const cx = x + sx * L.hx * u, cz = z + sz * L.hz * v; if (p.free(cx, cz, 4)) houseTree(p, cx, cz, r.range(2, 2.8), r.range(9, 15), r.range(5, 7), facing(-sx, 0), u > 0.8); }
    // Corners of the block belong to the banks.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { stump(p, x + sx * (L.hx - 6), z + sz * (L.hz - 6), 5.8, 5.8, r.range(5, 8), sx * sz > 0 ? facing(0, sz) : facing(sx, 0), 4.5); }
    for (let i = 0; i < 20; i++) { const b = (i / 20) * TAU, c = Math.cos(b), s = Math.sin(b), k = m * 0.44; if (i % 5 === 0) { p.note('x:thessil-shrine', x + c * (w * 1.6 + 2), z + s * (w * 1.6 + 2), facing(c, s), 0.8, 0.8, 2, true, true); continue; } const f = i % 2 ? 'x:thessil-stall' : 'x:thessil-seat'; if (o.vols.some((v) => v.b < 3 && Math.hypot(v.x - x - c * k, v.z - z - s * k) < v.hx + 2.2)) continue; p.note(f, x + c * k, z + s * k, facing(-c, -s), i % 2 ? 1.7 : 1, i % 2 ? 1.1 : 0.35, i % 2 ? 2.6 : 0.5, i % 2 === 1, true); }
    for (let i = 0; i < 26; i++) { const b = i * 2.4, k = m * (0.24 + 0.024 * i); p.note('x:thessil-drop', x + Math.cos(b) * k, z + Math.sin(b) * k, b, 0.3, 0.3, i % 2 ? 24 : 16, false, true); }
    for (const [ux, uz, len] of [[1, 0, L.hx], [-1, 0, L.hx], [0, 1, L.hz], [0, -1, L.hz]] as const) { for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const t = len - 4 - i * 4.6; p.note(i === 1 ? 'x:thessil-counter' : 'x:thessil-stall', x + ux * t - uz * s * 4.3, z + uz * t + ux * s * 4.3, facing(uz * s, -ux * s), 1.7, 1.1, 2.6, true, true); } p.note('x:thessil-arch', x + ux * (len - 0.8), z + uz * (len - 0.8), ux ? Math.PI / 2 : 0, 4.4, 0.6, 7, false, true); for (const s of [-1, 1]) p.note('x:thessil-post', x + ux * (len - 0.8) - uz * s * 4.4, z + uz * (len - 0.8) + ux * s * 4.4, 0, 0.5, 0.5, 5, true, true); }
    brush(p, o.lot, 150, 1.5, 6);
  },

  fit(p, e, heart) {
    const { r, o } = p, lot = o.lot, L = middle(lot);
    swap(p, { bench: 'x:thessil-seat', planter: 'x:thessil-bed', kiosk: 'x:thessil-stall', cart: 'x:thessil-stall', hydrant: 'x:gone', cabinet: 'x:thessil-fern', parklet: 'x:thessil-bed', bin: 'x:thessil-pot', post: 'x:thessil-pot', charger: 'x:thessil-pot', bikes: 'x:thessil-fern' });
    noted(p); this.gate(p, e); strung(p, 'x:thessil-string', 7.6, 0.5);
    for (let i = 0; i < 110; i++) {
      const x = r.range(lot[0] + 1.2, lot[1] - 1.2), z = r.range(lot[2] + 1.2, lot[3] - 1.2), k = r.weighted([['x:thessil-fern', 7], ['tree', heart ? 0.3 : 1.3], ['x:thessil-seat', 0.8], ['x:thessil-pot', 1], ['x:thessil-bed', 1.4], ['rock', 0.8]] as const); if (heart && Math.min(Math.abs(x - L.x), Math.abs(z - L.z)) < 3.4) continue;
      const [hx, hz, t, solid] = ({ 'x:thessil-fern': [0.6, 0.6, 0.8, false], tree: [0.8, 0.8, 0.12, false], 'x:thessil-seat': [1, 0.35, 0.5, false], 'x:thessil-pot': [0.35, 0.35, 1, true], 'x:thessil-bed': [1.5, 0.45, 0.6, false], rock: [0.7, 0.6, 1, false] } as const)[k]; p.try(k, x, z, hx, hz, t, solid, r.int(0, 3) * 1.5708, true);
    }
  },
};
