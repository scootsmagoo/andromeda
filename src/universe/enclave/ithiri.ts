import type { Rng } from '../../core/rng';
import { Pen, Skin, type Block, type Vol } from '../cityvol';
import type { Plan } from '../streetplan';
import type { Enclave } from '../zoning';
import type { EnclaveForm } from './index';
import { along, crowded, facing, gates, kerbs, low, mid, on, open, pieces, set, thin, tint, turn, walls, type Wall } from './lay';

/**
 * The Ithiri had cliffs, so here they make some. Everything is thin and tall and swells towards the top, where the good rooms
 * are; ground is for goats and customers. Whatever stands within a rope's throw of something else has a rope to it.
 */
const S = Skin;
const WALL = ['#e6d8bc', '#c9a878', '#a86a4a', '#d8b890'] as const, SAIL = ['#e8b02a', '#2a5fb0', '#d83a4a', '#f2f0e8', '#2f9a7a'] as const, STRAW = ['#a58a5c', '#8a6f48', '#b59c6a', '#77664a'] as const;
const SAND = tint('#b89a70', 0.62), WOOD = tint('#7a5a3c', 0.8), GOLD = tint('#ffc878', 0.75), SKY = tint('#8fd4ff', 0.75);
const GAP = 4.8;
const plaster = (r: Rng) => tint(r.weighted([[WALL[0], 3], [WALL[1], 4], [WALL[2], 3], [WALL[3], 4]] as const), r.range(0.85, 1.05));

/** A floor sticking out all round, with a line of light under its edge. */
function ledge(p: Pen, x: number, z: number, q: number, y: number, n = 8, glow = GOLD) {
  const was = p.hue; p.hue = tint(glow, 0.4); p.drum(x, z, q, y - 0.3, y - 0.08, S.Lamp, 1.04, n); p.hue = WOOD; p.drum(x, z, q * 1.06, y - 0.08, y + 0.2, S.Wood, 1, n); p.hue = was;
}
/** Cloth on a mast. All of them stand the same way: there is only one wind. */
function sail(p: Pen, x: number, z: number, w: number, y: number, h: number, hue: string, k = 1) { p.hue = tint(hue, 0.9 * k); p.box(x, z, w * 1.5, 0.07, y, y + h * 0.8, S.Solid, 0.4); }
/** What goes on top: a nest of sticks with a light in it and a sail over it, sails alone, or a brim of thatch against the noon. */
function crown(p: Pen, x: number, z: number, q: number, y: number, r: Rng, kind = r.weighted([['nest', 6], ['crest', 4], ['brim', 3]] as const)) {
  const c = r.pick(SAIL), straw = tint(r.pick(STRAW), 0.9), n = q > 3 ? 12 : 8;
  if (kind === 'brim') { p.hue = straw; p.drum(x, z, q * 1.55, y - 0.1, y + 0.4, S.Thatch, 0.96, n); p.drum(x, z, q * 1.49, y + 0.4, y + 0.4 + q * 0.62, S.Thatch, 0.18, n); p.hue = WOOD; p.drum(x, z, 0.13, y + q * 0.5, y + q * 2, S.Wood, 0.5, 6); return; }
  if (kind === 'nest') { p.hue = straw; p.drum(x, z, q * 0.98, y - 0.2, y + q * 0.62, S.Thatch, 1.5, n); p.hue = tint(GOLD, 0.6); p.drum(x, z, q * 0.3, y + q * 0.6, y + q * 0.72, S.Lamp, 0.8, 8); p.hue = WOOD; p.drum(x, z, 0.16, y, y + q * 3.1, S.Wood, 0.6, 6); sail(p, x + q * 0.42, z, q * 0.42, y + q * 1.1, q * 1.9, c); return; }
  p.hue = WOOD; p.drum(x, z, q * 1.1, y, y + 0.6, S.Wood, 1.1, n); p.drum(x, z, 0.17, y, y + q * 3.6, S.Wood, 0.6, 6); sail(p, x + q * 0.52, z, q * 0.5, y + 1, q * 2.5, c); sail(p, x - q * 0.42, z + q * 0.3, q * 0.4, y + 0.9, q * 1.7, c, 0.8); if (q > 3) sail(p, x + q * 0.2, z - q * 0.5, q * 0.42, y + 0.9, q * 1.3, '#f2f0e8', 0.9);
}
/** Somebody's room stuck on a wall by the swallows' method: a clay belly under a lid of straw. */
function pod(p: Pen, x: number, z: number, q: number, y: number, h: number, r: Rng) { p.next(); p.hue = plaster(r); p.drum(x, z, q * 0.3, y - q * 0.9, y, S.Roost, 3.33, 8); p.drum(x, z, q, y, y + h, S.Roost, 0.92, 8); p.hue = tint(r.pick(STRAW), 0.9); p.drum(x, z, q * 1.22, y + h - 0.1, y + h + q * 0.6, S.Thatch, 0.15, 8); }
/** One roost: stands on a narrow foot, wider as it goes up. Gives its radius at the head. */
function roost(p: Pen, x: number, z: number, q: number, h: number, r: Rng, kind?: 'nest' | 'crest' | 'brim') {
  p.next(); const N = q > 4.1 ? 12 : 8, c = plaster(r), a = h * r.range(0.26, 0.36), b = h * r.range(0.6, 0.72), glow = r.chance(0.3) ? SKY : GOLD; p.hue = c;
  p.drum(x, z, q, 0, a, S.Roost, 0.78, N); p.drum(x, z, q * 0.78, a, b, S.Roost, 1.14, N); p.drum(x, z, q * 0.89, b, h, S.Roost, 1.24, N);
  if (a > 3.6) ledge(p, x, z, q * 0.78 + 1.2, a, 8, glow); if (h > 20) ledge(p, x, z, q * 0.89 + 1.3, b, 8, glow);
  if (h > 15) { p.hue = tint(r.pick(SAIL), 0.9); const L = Math.min(9, (b - a) * 0.7), s = r.pick([-1, 1]), t = r.pick([-1, 1]), d = q * 0.89 + 1.36; if (r.chance(0.75)) p.box(x + s * d, z, 0.06, q * 0.34, b - L, b - 0.2, S.Cloth); if (r.chance(0.75)) p.box(x, z + t * d, q * 0.34, 0.06, b - L * 0.8, b - 0.2, S.Cloth); }
  crown(p, x, z, q * 1.1, h, r, kind);
}
/** Several grown together, none the height of the next. */
function clump(p: Pen, x: number, z: number, q: number, h: number, r: Rng) {
  const n = r.int(2, 4), a = r.range(0, 6.28); roost(p, x, z, q * 0.6, h, r);
  for (let i = 0; i < n; i++) { const t = a + (i / n) * 6.2832, k = q * r.range(0.42, 0.52), y = h * r.range(0.25, 0.72), X = x + Math.cos(t) * (q - k), Z = z + Math.sin(t) * (q - k); p.next(); p.hue = plaster(r); p.drum(X, Z, k, 0, y, S.Roost, 1.08, 8); if (r.chance(0.4)) crown(p, X, Z, k * 1.02, y, r, 'brim'); else ledge(p, X, Z, k * 1.02 + 0.8, y); }
}
/** Hut for somebody with bad knees. */
const hut = (p: Pen, x: number, z: number, q: number, r: Rng) => { const h = r.range(3.8, 6.5); p.next(); p.hue = plaster(r); p.drum(x, z, q, 0, h, S.Roost, 1.06, 8); crown(p, x, z, q * 1.04, h, r, 'brim'); };
/** A cliff with people in it: a thin house, rooms hung off both faces of it, no two at one height. `u` is the long way. */
function cliff(p: Pen, x: number, z: number, hu: number, hv: number, h: number, sw: boolean, r: Rng, jut = 1.5) {
  const P = turn(sw), B = (u: number, v: number, a: number, b: number, y0: number, y1: number, skin: Vol['skin'], k = 1) => { const [dx, dz] = P(u, v), [hx, hz] = P(a, b); p.box(x + dx, z + dz, hx, hz, y0, y1, skin, k); };
  p.next(); const c = plaster(r); p.hue = c; const m = h * r.range(0.4, 0.55); B(0, 0, hu, hv, 0, m, S.Roost); B(0, 0, hu + 0.35, hv + 0.35, m, h, S.Roost); p.hue = WOOD; B(0, 0, hu + 0.55, hv + 0.75, m - 0.18, m + 0.12, S.Wood);
  const n = jut ? Math.max(1, Math.round(h / 12)) : 0; for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, w = Math.min(hu * 0.7, r.range(1.5, 2.3)), u = r.range(-1, 1) * (hu - w), y = 4.4 + ((i + r.next()) / n) * Math.max(0, h - 9); if (y + 3.4 > h) continue; const [dx, dz] = P(u, s * (hv + jut * 0.3)), q = Math.min(w, jut * 0.7 + 0.5); pod(p, x + dx, z + dz, q, Math.max(y, 3.2 + q * 0.9), r.range(2.2, 3), r); }
  const e = r.pick([-1, 1]), q = hv + 0.4, [dx, dz] = P(e * Math.max(0, hu - q), 0); p.next(); p.hue = plaster(r); p.drum(x + dx, z + dz, q * 0.86, h, h + 3.6, S.Roost, 1.15, 8); crown(p, x + dx, z + dz, q, h + 3.6, r);
  // The rest of the roof is a floor with straw over some of it.
  if (hu > 4.6) { const [ax, az] = P(-e * hu * 0.42, 0), [sx, sz] = P(hu * 0.5, hv + 0.5); p.hue = tint(r.pick(STRAW), 0.9); p.box(x + ax, z + az, sx, sz, h, h + 1.3, S.Thatch, 0.4); }
}
/** Low shop with a floor to sit on over it, and a roost through the roof. */
function terrace(p: Pen, x: number, z: number, hu: number, hv: number, sw: boolean, r: Rng) {
  const P = turn(sw), h = r.range(4.3, 5), e = r.pick([-1, 1]), q = Math.min(hv - 0.3, r.range(3, 3.9)); p.next(); p.hue = plaster(r); const [hx, hz] = P(hu, hv); p.box(x, z, hx, hz, 0, h, S.Roost); p.hue = tint(GOLD, 0.55); p.box(x, z, hx + 0.42, hz + 0.42, h, h + 0.12, S.Lamp); p.hue = WOOD; p.box(x, z, hx + 0.5, hz + 0.5, h + 0.12, h + 0.34, S.Wood);
  if (hu > q + 1) { const [dx, dz] = P(e * (hu - q - 0.3), 0), top = r.range(13, 26); p.next(); p.hue = plaster(r); p.drum(x + dx, z + dz, q * 0.8, h, top, S.Roost, 1.3, 8); if (top > 16) ledge(p, x + dx, z + dz, q * 0.92 + 1.1, h + (top - h) * 0.5); crown(p, x + dx, z + dz, q * 1.04, top, r); if (hu > 6) { const [ax, az] = P(-e * hu * 0.45, 0); p.hue = tint(r.pick(SAIL), 0.95); const [sx, sz] = P(hu * 0.42, hv * 0.8); p.ridge(x + ax, z + az, sx, sz, h + 2.6, h + 4.4, S.Cloth, 0.05); p.hue = WOOD; for (const a of [-1, 1]) p.box(x + ax + a * sx * 0.92, z + az + a * sz * 0.92, 0.09, 0.09, h + 0.3, h + 2.7, S.Wood); } }
}
/** The side towards the town: thin houses and shops with air between them, and something tall at each corner. */
function edge(o: Block, p: Pen, r: Rng, dep: number, tall: number) {
  const l = o.lot, c = mid(l), K = 6.4;
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { const x = c.x + a * (c.hx - K), z = c.z + b * (c.hz - K); if (r.chance(0.6)) roost(p, x, z, r.range(4.2, 4.8), r.range(24, 36) * tall, r); else clump(p, x, z, K - 0.6, r.range(20, 30) * tall, r); }
  for (const s of [-1, 1]) for (const sw of [false, true]) {
    const P = turn(sw), [a, b] = sw ? [l[2], l[3]] : [l[0], l[1]], A = a + K * 2 + 2.6, B = b - K * 2 - 2.6, v = (sw ? c.x : c.z) + s * ((sw ? c.hx : c.hz) - dep / 2 - 1.3);
    for (const [m, h] of pieces(A, B, [11, 18], GAP, r)) {
      const [x, z] = P(m, v), k = r.next();
      if (h < 5.4 && k < 0.35) roost(p, x, z, Math.min(h, 4.2), r.range(15, 28) * tall, r); else if (k < 0.62) terrace(p, x, z, h, dep / 2, sw, r);
      else if (h > 7.6) { const w = (h - 0.25) / 2; for (const e of [-1, 1]) cliff(p, ...P(m + e * (w + 0.25), v), w, 2.6, r.range(11, 23) * tall, sw, r, 1.3); } else cliff(p, x, z, h, 2.7, r.range(12, 24) * tall, sw, r, 1.3);
    }
  }
}
const pave = (o: Block, p: Pen) => { const c = mid(o.lot); p.next(); p.hue = SAND; p.box(c.x, c.z, c.hx, c.hz, 0, 0.12, S.Flags); return c; };
/** One great pole with houses hung off it like fruit, each a turn higher. */
function hung(p: Pen, x: number, z: number, h: number, r: Rng) {
  p.next(); p.hue = SAND; p.drum(x, z, 3.4, 0, 0.6, S.Flags, 0.95, 12); p.hue = WOOD; p.drum(x, z, 0.95, 0, h * 0.55, S.Wood, 0.8, 8); p.drum(x, z, 0.76, h * 0.55, h, S.Wood, 0.55, 8);
  let i = r.int(0, 3); for (let y = 6; y < h - 5; y += r.range(3, 4.4), i++) {
    const [a, b] = ([[1, 0], [0, 1], [-1, 0], [0, -1]] as const)[i % 4]!, k = 1 - (y / h) * 0.35, d = r.range(5.4, 7.4) * k, q = r.range(2.1, 2.9) * k, X = x + a * d, Z = z + b * d; p.next();
    p.hue = WOOD; p.box(x + a * d * 0.55, z + b * d * 0.55, a ? d * 0.6 : 0.17, b ? d * 0.6 : 0.17, y + 5.2 * k, y + 5.2 * k + 0.35, S.Wood); p.drum(X, Z, 0.07, y + 4, y + 5.3 * k, S.Metal, 1, 4);
    pod(p, X, Z, q, y, 2.5 * k, r); p.hue = r.chance(0.3) ? SKY : GOLD; p.drum(X, Z, 0.3, y - q * 0.9 - 0.7, y - q * 0.9, S.Lamp, 1.4, 6);
  }
  p.hue = tint(r.pick(SAIL), 1); p.box(x + 2.3, z, 2.2, 0.06, h - 6.5, h - 0.2, S.Cloth, 0.08);
}

function block(o: Block, r: Rng) {
  const p = new Pen(o, r), c = pave(o, p), dep = 9, ring = dep + 7, ix = c.hx - ring, iz = c.hz - ring, k = r.next();
  edge(o, p, r, dep, 1);
  if (k < 0.45) flock(p, c.x, c.z, ix, iz, r, 0, 60, o);
  else if (k < 0.75) {
    // A canyon or two: long cliffs with a way between them, and planks across from face to face.
    const sw = r.chance(0.5), P = turn(sw), U = sw ? iz : ix, V = sw ? ix : iz, n = Math.max(2, Math.round((V * 2 + 7) / 19)), step = (V * 2 - 6.4) / (n - 1), cu = sw ? c.z : c.x, cv = sw ? c.x : c.z;
    const bays = pieces(cu - U, cu + U, [15, 24], GAP, r);
    for (let i = 0; i < n; i++) { const v = cv - V + 3.2 + i * step; for (const [m, h] of bays) { const j = Math.max(1, Math.round(h / 8.5)), w = h / j; for (let q = 0; q < j; q++) cliff(p, ...P(m - h + w * (2 * q + 1), v), w - 0.4, 2.7, r.range(12, 30), sw, r, o.vols.length > 420 ? 0 : 1.2);
      if (i + 1 < n) for (let q = 0; q < 2; q++) if (r.chance(0.75)) { const u = m + r.range(-0.8, 0.8) * h, y = r.range(5.5, 10), [x, z] = P(u, v + step / 2), [hx, hz] = P(0.75, step / 2 - 2.4); p.next(); p.hue = WOOD; p.box(x, z, hx, hz, y, y + 0.2, S.Wood); } } }
  } else {
    const h = r.range(36, 43); hung(p, c.x, c.z, h, r); flock(p, c.x, c.z, ix, iz, r, 14, 50, o);
  }
}
/** Towers wherever there is room for one more, and a rope's length between them. */
function flock(p: Pen, x: number, z: number, ix: number, iz: number, r: Rng, hole: number, tries: number, o: Block) {
  const at: [number, number, number][] = [];
  for (let i = 0; i < tries * 3 && o.vols.length < 560; i++) {
    const k = r.next(), q = k < 0.5 ? r.range(3.4, 4.8) : k < 0.75 ? r.range(5.6, 7) : r.range(2.5, 3.6), X = x + r.range(-1, 1) * (ix - q), Z = z + r.range(-1, 1) * (iz - q);
    if (Math.hypot(X - x, Z - z) < hole + q || at.some(([a, b, c]) => Math.hypot(X - a, Z - b) < c + q + GAP)) continue; at.push([X, Z, q]);
    if (k < 0.5) roost(p, X, Z, q, r.range(17, 38), r); else if (k < 0.75) clump(p, X, Z, q, r.range(16, 30), r); else hut(p, X, Z, q, r);
  }
}

/** The Harp: four great roosts, decks from one to the next, and strung up in the middle of them the thing that plays when it blows. */
function heart(o: Block, r: Rng) {
  const p = new Pen(o, r), c = pave(o, p), Q = harpAt(o);
  edge(o, p, r, 9, 0.75);
  for (const [a, b, h] of [[-1, -1, 50], [1, -1, 42], [1, 1, 54], [-1, 1, 45]] as const) {
    const x = c.x + a * Q, z = c.z + b * Q; p.next(); p.hue = tint(WALL[a * b > 0 ? 3 : 0], 1); const q = 5.4;
    p.drum(x, z, q + 0.6, 0, 9, S.Roost, 0.8, 12); p.drum(x, z, q * 0.86, 9, 22, S.Roost, 0.96, 12); p.drum(x, z, q * 0.83, 22, h * 0.76, S.Roost, 1.12, 12); p.drum(x, z, q * 0.93, h * 0.76, h, S.Roost, 1.3, 12);
    ledge(p, x, z, q + 1.6, 9, 12, GOLD); ledge(p, x, z, q + 1.5, 22, 12, SKY); ledge(p, x, z, q + 1.7, h * 0.76, 12, GOLD); crown(p, x, z, q * 1.18, h, r, 'nest');
    p.hue = tint(SAIL[(a + 1 + (b + 1) / 2) % 3]!, 0.95); for (const s of [-1, 1]) { p.box(x + s * (q + 1.78), z, 0.06, 1.7, h * 0.76 - 11, h * 0.76 - 0.2, S.Cloth); p.box(x, z + s * (q + 1.78), 1.7, 0.06, h * 0.76 - 11, h * 0.76 - 0.2, S.Cloth); }
  }
  // Decks: the near ones broad enough to pass on, the high ones not.
  for (const s of [-1, 1]) for (const [y, w] of [[9, 1.3], [22, 0.8]] as const) { p.next(); p.hue = WOOD; const L = Q - 6; p.box(c.x, c.z + s * Q, L, w, y - 0.1, y + 0.15, S.Wood); p.box(c.x + s * Q, c.z, w, L, y - 0.1, y + 0.15, S.Wood); }
  p.next(); p.hue = tint('#c9a878', 0.7); p.drum(c.x, c.z, 9.5, 0, 0.45, S.Flags, 1, 20); p.hue = tint('#e6d8bc', 0.8); p.drum(c.x, c.z, 7, 0, 0.95, S.Flags, 1, 20); p.hue = tint('#a86a4a', 1); p.drum(c.x, c.z, 4.6, 0, 1.9, S.Roost, 0.94, 20); p.hue = SKY; p.drum(c.x, c.z, 4.4, 1.9, 2, S.Lamp, 1, 20); p.hue = tint('#e6d8bc', 0.8); p.drum(c.x, c.z, 4.1, 1.9, 2.15, S.Flags, 1, 20);
  // Outside the four, if the plot goes on far enough.
  const far = Q + 13; if (c.hx - 16 > far + 5) for (const s of [-1, 1]) for (const e of [-1, 1]) roost(p, c.x + s * (far + 2), c.z + e * Q * 0.42, 3.6, r.range(16, 26), r); if (c.hz - 16 > far + 5) for (const s of [-1, 1]) for (const e of [-1, 1]) roost(p, c.x + e * Q * 0.42, c.z + s * (far + 2), 3.6, r.range(16, 26), r);
}
const harpAt = (o: Block) => { const c = mid(o.lot); return Math.min(24, Math.min(c.hx, c.hz) - 16.5 - 6.5); };

/** Sides of the round ones, as if each had several short walls. */
function rounds(o: Block, least = 2.2): Wall[] {
  const out: Wall[] = [], [x0, x1, z0, z1] = o.lot;
  for (const v of o.intact ?? o.vols) if ((v.n === 12 || v.n === 8) && v.b <= 0 && v.skin === S.Roost && v.hx >= least) { const n = Math.floor((v.hx * 6.2832) / 3.3 / 2) * 2; for (let i = 0; i < n; i++) { const a = (Math.round((i / n) * v.n) / v.n) * 6.2832, c = Math.cos(a), s = Math.sin(a), q = v.hx, x = v.x + c * q, z = v.z + s * q; out.push({ x, z, a: facing(c, s), half: 1.3, v, edge: Math.min(x - x0, x1 - x, z - z0, z1 - z) }); } }
  return out;
}

function fit(p: Plan, e: Enclave, main: boolean) {
  const { o, r } = p, l = o.lot, c = mid(l), vols = o.intact ?? o.vols;
  thin(p, r, { tree: 0.3, kiosk: 0.1, shelter: 0.25, cart: 0.35, planter: 0.4, bikes: 0.1, cabinet: 0.1, vent: 0.1, charger: 0.1, parklet: 0.1, bench: 0.2, bin: 0.7 }, 0.4);
  gate(p, e);
  const room = (x: number, z: number, d: number) => !low(o).some((v) => Math.abs(x - v.x) < v.hx + d && Math.abs(z - v.z) < v.hz + d);
  if (main) {
    const Q = harpAt(o); p.put('x:ithiri.greatharp.trim', c.x, c.z, Q, Q, 2.15);
    for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * 6.2832, x = Math.cos(a), z = Math.sin(a); set(p, i % 3 === 1 ? 'x:ithiri.grill' : 'x:ithiri.stall', c.x + x * 14.6, c.z + z * 14.6, 1.5, 0.8, 1.1, true, facing(-x, -z), 0.1); set(p, 'x:ithiri.seat', c.x + x * 8.2, c.z + z * 8.2, 1, 0.3, 0.5, false, facing(-x, -z), 0); }
    for (const s of [-1, 1]) for (const [y, w] of [[9, 1.3], [22, 0.8]] as const) { p.put('x:ithiri.rail.trim', c.x, c.z + s * Q, Q - 7, w, y + 0.15); p.put('x:ithiri.rail.trim', c.x + s * Q, c.z, Q - 7, w, y + 0.15, false, Math.PI / 2); }
  }
  // Doors, shops let into the foot of a tower, things leant against it.
  const seen = new Set<Vol>();
  for (const w of [...walls(o, [S.Roost], 1.6), ...rounds(o)]) {
    const n = Math.max(1, Math.floor(w.half / 1.8)), door = r.int(0, n - 1), street = w.edge < 3.4, round = w.v.n !== 4;
    for (let i = 0; i < n; i++) {
      const at = ((2 * i + 1) / n - 1) * w.half, [x, z] = on(w, at, 0), k = r.next(); if (!open(p, w, at, 1.25, street ? Math.min(1, Math.max(0.2, w.edge)) : 2, false)) continue;
      if (round ? !seen.has(w.v) : i === door && r.chance(0.7)) { seen.add(w.v); p.put('x:ithiri.door', x, z, 0.95, 0.15, 2.7, false, w.a); continue; }
      if (k < (street ? 0.5 : 0.1)) p.put('x:ithiri.shopface', x, z, 1.3, 0.1, 2.8, false, w.a);
      else if (k < 0.27 && !street) { const [cx, cz] = on(w, at, 0.55); if (!crowded(p, cx, cz, 1.4, 0.5)) set(p, 'x:ithiri.counter', cx, cz, 1.3, 0.42, 1.05, true, w.a, round ? -0.6 : 0); }
      else if (k < 0.37 && !street) { const [cx, cz] = on(w, at, 0.5); set(p, r.pick(['x:ithiri.seat', 'x:ithiri.pots'] as const), cx, cz, 0.9, 0.3, 0.6, false, w.a, round ? -0.6 : 0); }
      else if (k < 0.6 && w.v.t > 5) p.put('x:ithiri.pegs.trim', x, z, 0.4, 0.1, Math.min(9, w.v.t - 0.5), false, w.a);
    }
  }
  // On the ground between.
  const far = (k: string, x: number, z: number, d: number) => !p.out.some((f) => f.k === k && Math.hypot(f.x - x, f.z - z) < d);
  for (let i = 0; i < 420; i++) {
    const x = r.range(l[0] + 1.4, l[1] - 1.4), z = r.range(l[2] + 1.4, l[3] - 1.4), k = r.next(), a = r.range(0, 6.2832), sq = r.int(0, 3) * 1.5708; if (main && Math.hypot(x - c.x, z - c.z) < 11.5) continue;
    const wide = room(x, z, 3.8), side = !wide && room(x, z, 0.6) && !room(x, z, 1.2); if (!wide && !side) continue;
    if (k < 0.24) { if (far('x:ithiri.banner', x, z, 9)) set(p, 'x:ithiri.banner', x, z, 0.16, 0.16, r.range(6, 9), true, a, 0.1); }
    else if (k < 0.36) { if (far('x:ithiri.lamp', x, z, 11)) set(p, 'x:ithiri.lamp', x, z, 0.2, 0.2, 3.6, true, a, 0.1); }
    else if (!wide) continue;
    else if (k < 0.5) set(p, 'x:ithiri.stall', x, z, 1.5, 0.8, 1.1, true, sq, 1.4);
    else if (k < 0.62) set(p, 'x:ithiri.grill', x, z, 0.9, 0.7, 1, true, sq, 1.4);
    else if (k < 0.7) { if (far('x:ithiri.harp.shrine', x, z, 30)) set(p, 'x:ithiri.harp.shrine', x, z, 0.9, 0.35, 3.6, true, a, 1.6); }
    else if (k < 0.84) set(p, 'x:ithiri.perch.seat', x, z, 1.1, 0.35, 1.6, false, a, 1);
    else if (k < 0.93) set(p, 'x:ithiri.pots', x, z, 0.8, 0.4, 0.8, true, a, 1.2);
    else if (far('x:ithiri.kite.over', x, z, 40)) p.put('x:ithiri.kite.over', x, z, 1, 1, r.range(24, 38), false, a);
  }
  // Ropes: from each tower to the next few, if nothing is in the way of them.
  const T = vols.filter((v) => (v.n === 12 || v.n === 8) && v.skin === S.Roost && v.t > 9).reduce((m, v) => { const k = `${v.x.toFixed(1)},${v.z.toFixed(1)}`, q = m.get(k); if (!q || q.t < v.t) m.set(k, v); return m; }, new Map<string, Vol>()), list = [...T.values()].filter((v) => v.hx > 1.6); const high = vols.filter((v) => v.t > 5); let ropes = 0;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length && ropes < 28; j++) {
    const a = list[i]!, b = list[j]!, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), g = d - a.hx - b.hx; if (g < 3 || g > 21 || (main && Math.abs(d - 2 * harpAt(o)) < 1)) continue;
    const y = Math.min(a.t, b.t) * r.range(0.5, 0.86); if (y < 6 || r.chance(0.25)) continue;
    const ux = dx / d, uz = dz / d, clear = !high.some((v) => { if (v === a || v === b || v.t < y - 1.5 || v.b > y + 2 || (Math.abs(v.x - a.x) < 0.1 && Math.abs(v.z - a.z) < 0.1) || (Math.abs(v.x - b.x) < 0.1 && Math.abs(v.z - b.z) < 0.1)) return false; const s = Math.max(a.hx, Math.min(d - b.hx, (v.x - a.x) * ux + (v.z - a.z) * uz)); return Math.abs(a.x + ux * s - v.x) < v.hx + 0.8 && Math.abs(a.z + uz * s - v.z) < v.hz + 0.8; }); if (!clear) continue;
    const s = (a.hx + (d - b.hx)) / 2; p.put(g < 13 || r.chance(0.4) ? 'x:ithiri.rope.over' : 'x:ithiri.flags.over', a.x + ux * s, a.z + uz * s, g / 2 + 0.3, 0.7, y, false, along(ux, uz)); ropes++;
  }
  kerbs(p, 12, 1.5, 0.45, (x, z, a, i, narrow, rh) => { if (narrow && i % 3 === 1) p.put('x:ithiri.street.over', x, z, 0.16, 0.16, rh, false, a); else { const k = r.next(); if (k < 0.5) p.put('x:ithiri.banner', x, z, 0.16, 0.16, 7, true, a); else if (k < 0.85) p.put(r.pick(['x:ithiri.stall', 'x:ithiri.pots', 'x:ithiri.stall', 'x:ithiri.grill'] as const), x, z, 1.4, 0.45, 1, true, a); } });
}
const gate = (p: Plan, e: Enclave) => gates(p, e, 'x:ithiri.gate', 0.45);
export const ithiri: EnclaveForm = { block, heart, fit, gate };
