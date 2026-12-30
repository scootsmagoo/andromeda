import type { Rng } from '../../core/rng';
import { Pen, RIDGE, Skin, type Block } from '../cityvol';
import { floorAt, type Plan } from '../streetplan';
import type { EnclaveForm } from './index';
import type { Enclave } from '../zoning';
import { afloat, dress } from './homeware';
import { along, facing, gates, inset, kerbs, mid, on, open, pieces, set, thin, tint, turn, walls, type Rect } from './lay';

/**
 * The Veshi let the river in. A plot is flooded wall to wall, planked over where one has to walk, and the houses stand on what
 * is left: boat sheds below, screens and lamplight above, and a keel-up hull of reeds on top, since the first roofs were boats.
 */
const S = Skin;
const RED = tint('#7a2a22', 0.85), DARK = tint('#3d2a22', 0.8), TEAL = tint('#2f4f4c', 1.1), REED = tint('#c9b48a', 0.72), THATCH = ['#a8925e', '#8c8468', '#9a8a4e', '#7d7f5c', '#b39a62'] as const, DECK = tint('#8a6a48', 0.7), WATER = tint('#0c2c30'), STONE = tint('#7d8078', 0.6);
const DECK_T = 0.42, EAVE = 1.05;
/** How steep a Veshi roof is; the trim on it is drawn to match. */
export const PITCH = 1.12;

/** One house: `gable` along the way its ridge runs. Roof ends up `t` high. */
function house(p: Pen, x: number, z: number, hx: number, hz: number, floors: number, r: Rng) {
  p.next();
  const timber = r.weighted([[RED, 2.2], [DARK, 3], [TEAL, 4]] as const), foot = 2.9 + DECK_T, eave = foot + floors * 3.05, short = Math.min(hx, hz) + EAVE;
  p.hue = DARK; p.box(x, z, hx - 0.55, hz - 0.55, 0, foot, S.Lattice);
  p.hue = timber; p.box(x, z, hx, hz, foot, eave, S.Lattice);
  p.hue = tint(r.pick(THATCH), r.range(0.85, 1.1));
  const ax = hx + EAVE, az = hz + EAVE;
  if (r.chance(0.4)) return shell(p, x, z, ax, az, eave - 0.25, short * 0.98);
  // A skirt that kicks out, then the hull.
  p.box(x, z, ax, az, eave - 0.25, eave + 0.95, S.Thatch, 1 - 0.95 / short);
  p.ridge(x, z, ax - 0.95, az - 0.95, eave + 0.75, eave + 0.75 + (short - 0.95) * PITCH, S.Thatch, 0.03);
}
/** The other roof: round in the belly like a boat laid keel up, in three strakes. */
function shell(p: Pen, x: number, z: number, hx: number, hz: number, b: number, h: number, n = 8) {
  const at = [[0, 1], [0.36, 0.88], [0.74, 0.62], [1, 0.2]] as const;
  for (let i = 0; i < 3; i++) { const [y0, k0] = at[i]!, [y1, k1] = at[i + 1]!; p.add(x, z, hx * k0, hz * k0, b + h * y0, b + h * y1, n, k1 / k0, S.Thatch); }
}
/** Round store for reeds and grain, under a cone. */
function drum(p: Pen, x: number, z: number, q: number, h: number, r: Rng) {
  p.next(); p.hue = r.chance(0.5) ? TEAL : RED; p.drum(x, z, q, 0, h, S.Lattice, 1, 8); p.hue = REED; p.drum(x, z, q + 1.1, h - 0.3, h + q * 1.25, S.Thatch, 0.06, 20);
}
/** Where they watch for the tide: a lamp on long legs, seen from all over the quarter. */
function heron(p: Pen, x: number, z: number, h: number) {
  p.next(); p.hue = STONE; p.box(x, z, 2.5, 2.5, 0, 1.3, S.Flags, 0.92);
  p.hue = DARK; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) p.box(x + a * 1.7, z + b * 1.7, 0.2, 0.2, 1.3, h, S.Wood);
  p.box(x, z, 2.7, 2.7, h * 0.52, h * 0.52 + 0.25, S.Wood); p.hue = RED; p.box(x, z, 2.5, 2.5, h, h + 3, S.Lattice);
  p.hue = REED; p.box(x, z, 3.6, 3.6, h + 2.8, h + 3.6, S.Thatch, 0.74); p.drum(x, z, 2.7, h + 3.6, h + 8.6, S.Thatch, 0.04, 4);
  p.hue = tint('#58e0c8', 1.6); p.drum(x, z, 0.32, h + 8.4, h + 9.5, S.Lamp, 0.5, 6);
}
const deck = (p: Pen, x0: number, x1: number, z0: number, z1: number) => { p.hue = DECK; p.box((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, 0, DECK_T, S.Wood); };
/** Humped so that a punt with a tall load gets under, or used to. Spans along u. */
function hump(p: Pen, P: (u: number, v: number) => [number, number], u: number, v: number, w: number, span: number) {
  p.next(); p.hue = tint(DECK, 1.15);
  for (let i = 0; i < 3; i++) { const [x, z] = P(u, v), [hx, hz] = P(w, span * (1 - i * 0.24)); p.box(x, z, hx, hz, 0, DECK_T + 0.42 * (i + 1), S.Wood); }
}
function flood(o: Block, p: Pen) {
  const l = o.lot, c = mid(l);
  p.next(); p.hue = WATER; p.box(c.x, c.z, c.hx, c.hz, 0, 0.1, S.Water);
  p.hue = STONE; for (const s of [-1, 1]) { p.box(c.x + s * (c.hx - 0.3), c.z, 0.3, c.hz, 0, 0.34, S.Flags); p.box(c.x, c.z + s * (c.hz - 0.3), c.hx - 0.6, 0.3, 0, 0.34, S.Flags); }
}
/** A row of houses down an island, gables to the water as a rule. */
function row(p: Pen, r: Rng, P: ReturnType<typeof turn>, u0: number, u1: number, v: number, dep: number, bridges: readonly number[], tall = 1) {
  const cuts = [u0 - 1.6, ...bridges, u1 + 1.6];
  for (let c = 0; c + 1 < cuts.length; c++) {
    const a = cuts[c]! + 2.4, b = cuts[c + 1]! - 2.4; if (b - a < 7) continue;
    for (const [m, h] of pieces(a, b, r.chance(0.3) ? [13, 18] : [9, 12.5], 0.5, r)) {
      const k = r.next(), w = h - EAVE - 0.4, [x, z] = P(m, v); if (w < 2) continue;
      if (k < 0.09) { p.next(); continue; }
      if (k < 0.2 && w < 6) { drum(p, x, z, Math.min(w, dep, 4.6), r.range(5.5, 8), r); continue; }
      const d = dep - EAVE - r.range(0, 1.1), [hx, hz] = P(w, d);
      house(p, x, z, hx, hz, tall + (r.chance(0.34) ? 1 : 0) + (r.chance(0.08) ? 1 : 0), r);
    }
  }
}

function block(o: Block, r: Rng) {
  const p = new Pen(o, r), l = o.lot, sw = r.chance(0.5), P = turn(sw), [u0, u1, v0, v1]: Rect = sw ? [l[2], l[3], l[0], l[1]] : l;
  flood(o, p);
  if (r.chance(0.36)) return pond(o, p, r);
  const n = Math.max(3, Math.round((v1 - v0 + 7.5) / 26)), canal = 7.5, w = (v1 - v0 - canal * (n - 1)) / n, nb = Math.max(2, Math.round((u1 - u0) / 38)), bridges = Array.from({ length: nb }, (_, i) => u0 + ((i + 0.5 + r.range(-0.16, 0.16)) / nb) * (u1 - u0)), lead = r.int(0, n - 1);
  for (let i = 0; i < n; i++) {
    const a = v0 + i * (w + canal), c = a + w / 2, [x0, z0] = P(u0, a), [x1, z1] = P(u1, a + w);
    p.next(); deck(p, x0, x1, z0, z1);
    // One island has a square cut out of its row, with the tower on it.
    if (i === lead) { const q = r.pick(bridges); row(p, r, P, u0, q - 7.5, c, w / 2 - 3, bridges.filter((b) => b < q - 9)); row(p, r, P, q + 7.5, u1, c, w / 2 - 3, bridges.filter((b) => b > q + 9)); heron(p, ...P(q, c), r.range(13, 20)); }
    else row(p, r, P, u0, u1, c, w / 2 - 3, bridges);
    if (i + 1 < n) for (const b of bridges) hump(p, P, b, a + w + canal / 2, 1.7, canal / 2 + 1.5);
  }
}
/** The other sort of plot: houses in a ring about still water, and an island in it. */
function pond(o: Block, p: Pen, r: Rng) {
  const l = o.lot, c = mid(l), dep = 9, walk = 3.6, out = dep + walk;
  p.next(); deck(p, l[0], l[1], l[2], l[2] + out); deck(p, l[0], l[1], l[3] - out, l[3]); deck(p, l[0], l[0] + out, l[2] + out, l[3] - out); deck(p, l[1] - out, l[1], l[2] + out, l[3] - out);
  for (const s of [-1, 1]) for (const sw of [false, true]) {
    const P = turn(sw), [a, b] = sw ? [l[2] + out + 2, l[3] - out - 2] : [l[0], l[1]], m = r.range(-0.2, 0.2) * (b - a), v = sw ? c.x + s * (c.hx - dep / 2 - 0.4) : c.z + s * (c.hz - dep / 2 - 0.4);
    row(p, r, P, a, b, v, dep / 2 + 0.2, [(a + b) / 2 + m - (b - a) * 0.26, (a + b) / 2 + m + (b - a) * 0.22]);
  }
  const ix = Math.min(c.hx - out - 11, 34), iz = Math.min(c.hz - out - 11, 34);
  p.next(); deck(p, c.x - ix, c.x + ix, c.z - iz, c.z + iz);
  for (const s of [-1, 1]) { hump(p, turn(false), c.x + s * r.range(0, ix - 4), c.z + s * (iz + c.hz - out) / 2, 1.7, (c.hz - out - iz) / 2 + 1.5); hump(p, turn(true), c.z + s * r.range(0, iz - 4), c.x + s * (ix + c.hx - out) / 2, 1.7, (c.hx - out - ix) / 2 + 1.5); }
  // Houses round a court on the island.
  const q = 6.2; for (const s of [-1, 1]) { row(p, r, turn(false), c.x - ix + 3, c.x + ix - 3, c.z + s * (iz - 3 - q), q, [c.x + r.range(-4, 4)]); if (iz > 26) row(p, r, turn(true), c.z - iz + 18, c.z + iz - 18, c.x + s * (ix - 3 - q), q, []); }
  heron(p, c.x, c.z, r.range(15, 23));
}

/** The basin: open water under lamps, the tide hall in the middle of it, four long bridges, and the fish market down one side. */
function heart(o: Block, r: Rng) {
  const p = new Pen(o, r), l = o.lot, c = mid(l), rim = 13.5;
  flood(o, p);
  p.next(); deck(p, l[0], l[1], l[2], l[2] + rim); deck(p, l[0], l[1], l[3] - rim, l[3]); deck(p, l[0], l[0] + rim, l[2] + rim, l[3] - rim); deck(p, l[1] - rim, l[1], l[2] + rim, l[3] - rim);
  // Houses keep to the corners and the two short sides; the water is seen from the streets between them.
  for (const s of [-1, 1]) { for (const e of [-1, 1]) row(p, r, turn(true), e < 0 ? l[2] : c.z + 9, e < 0 ? c.z - 9 : l[3], c.x + s * (c.hx - 5), 5, [], 2); for (const e of [-1, 1]) if (s < 0) row(p, r, turn(false), e < 0 ? l[0] + 12 : c.x + 9, e < 0 ? c.x - 9 : l[1] - 12, c.z + s * (c.hz - 5), 5, [], 1); }
  // The market: three keels in a row on posts, open all round.
  const mz = l[3] - 8, hall = (c.hx - 20) / 1;
  p.next(); p.hue = REED; for (const e of [-1, 1]) { p.ridge(c.x + e * (hall / 2 + 1.5), mz, hall / 2 - 1.5, 6.6, 5.1, 5.1 + 6.6 * PITCH, S.Thatch, 0.03); }
  p.hue = RED; for (const e of [-1, 1]) for (let i = 0; i < 5; i++) for (const s of [-1, 1]) p.box(c.x + e * (3.4 + (i / 4) * (hall - 4.4)), mz + s * 5.4, 0.2, 0.2, 0, 5.2, S.Wood);
  // The tide hall: one great hull keel up, on legs, over a ring of steps, with the lamp they steer by let out over the water.
  const q = Math.min(13, c.hx * 0.24), long = c.hx > c.hz, HX = long ? q * 1.75 : q, HZ = long ? q : q * 1.75;
  p.next(); p.hue = STONE; p.add(c.x, c.z, HX + 5.5, HZ + 5.5, 0, 0.5, 8, 1, S.Flags); p.hue = DECK; p.add(c.x, c.z, HX + 2.4, HZ + 2.4, 0, 0.95, 8, 1, S.Wood);
  p.next(); p.hue = TEAL; p.add(c.x, c.z, HX - 2, HZ - 2, 0.9, 8.4, 8, 1, S.Lattice);
  for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * 6.2832; p.hue = RED; p.box(c.x + Math.cos(a) * (HX + 0.4), c.z + Math.sin(a) * (HZ + 0.4), 0.28, 0.28, 0, 8, S.Wood); }
  p.hue = tint('#8c8468'); shell(p, c.x, c.z, HX + 3, HZ + 3, 7.6, q * 1.25, 20);
  p.hue = RED; p.add(c.x, c.z, HX * 0.55, HZ * 0.55, 7.6 + q * 0.9, 11 + q * 1.2, 8, 1, S.Lattice); p.hue = REED; shell(p, c.x, c.z, HX * 0.55 + 2, HZ * 0.55 + 2, 10.5 + q * 1.2, q * 0.75, 20);
  const top = 10.5 + q * 1.95; p.hue = DARK; p.drum(c.x, c.z, 0.55, top - 1, top + 9, S.Wood, 0.6, 8); p.hue = tint('#58e0c8', 1.8); p.drum(c.x, c.z, 1.15, top + 9, top + 11.4, S.Lamp, 0.55, 6);
  // Four ways out to it.
  for (const s of [-1, 1]) { const gx = (c.hx - rim + HX + 5) / 2, hx = (c.hx - rim - HX - 5) / 2 + 1.2, gz = (c.hz - rim + HZ + 5) / 2, hz = (c.hz - rim - HZ - 5) / 2 + 1.2; hump(p, turn(true), c.z, c.x + s * gx, 2, hx); hump(p, turn(false), c.x, c.z + s * gz, 2, hz); }
  // Rafts moored by two of the bridges: one to dance on, one to eat on.
  { const gz = (c.hz - rim + HZ + 5) / 2, q = Math.min(9, (c.hz - rim - HZ - 5) / 2 - 1.5); if (q > 5) for (const s of [-1, 1]) { const x = c.x + s * (q + 2.6), z = c.z + s * gz; p.next(); p.hue = tint(DECK, 1.2); p.add(x, z, q, q, 0, DECK_T + 0.1, 8, 1, S.Wood); p.hue = RED; p.add(x, z, q * 0.42, q * 0.42, 0, DECK_T + 0.16, 8, 1, S.Wood); } }
  // Fishers' huts out in the water, one in each quarter of it.
  const fx = (c.hx - rim) * 0.62, fz = (c.hz - rim) * 0.62;
  for (const [a, e] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { const x = c.x + a * fx, z = c.z + e * fz; p.next(); deck(p, x - 7.5, x + 7.5, z - 6.5, z + 6.5); if (r.chance(0.5)) house(p, x, z, 4.6, 3.4, 1, r); else { drum(p, x - 2.5, z, 3, 6, r); drum(p, x + 4, z + 1.4, 1.9, 4.4, r); } const g = c.hx - rim - fx - 7.5; hump(p, turn(true), z, c.x + a * (fx + 7.5 + g / 2), 1.3, g / 2 + 1.2); }
}

/** Where the water is still open, looked up once. Good to a quarter of a metre. */
function waters(o: Block) {
  const [x0, x1, z0, z1] = o.lot, W = Math.ceil((x1 - x0) * 4), D = Math.ceil((z1 - z0) * 4), dry = new Uint8Array(W * D);
  for (const v of o.intact ?? o.vols) if (v.b <= 0 && v.t > 0.3) for (let i = Math.max(0, Math.floor((v.x - v.hx - x0) * 4)); i < Math.min(W, (v.x + v.hx - x0) * 4); i++) dry.fill(1, i * D + Math.max(0, Math.floor((v.z - v.hz - z0) * 4)), i * D + Math.min(D, Math.ceil((v.z + v.hz - z0) * 4)));
  return (x: number, z: number) => { const i = Math.floor((x - x0) * 4), j = Math.floor((z - z0) * 4); return i >= 0 && j >= 0 && i < W && j < D && !dry[i * D + j]; };
}
function fit(p: Plan, _e: unknown, main: boolean) {
  const { o, r } = p, l = o.lot, vols = o.intact ?? o.vols, wet = waters(o);
  thin(p, r, { tree: 0.35, kiosk: 0.15, shelter: 0.3, cart: 0.35, planter: 0.6, bikes: 0.3, cabinet: 0.15, vent: 0.1, charger: 0.2, parklet: 0.3 }, 0.5);
  gate(p, _e as Enclave);
  // Trim on every roof: prows, ridge, lanterns under the eaves.
  for (const v of vols) if (v.n === RIDGE && v.skin === S.Thatch) { const longX = v.hx > v.hz, h = longX ? v.hx : v.hz, w = longX ? v.hz : v.hx; p.put('x:veshi.trim', v.x, v.z, h, w, v.b - floorAt(o, v.x, v.z), false, longX ? 0 : Math.PI / 2); }
  for (const w of walls(o, [S.Lattice], 1.5)) {
    const n = Math.max(1, Math.floor(w.half / 1.9)), door = r.int(0, n - 1), street = w.edge < 4;
    for (let i = 0; i < n; i++) {
      const at = ((2 * i + 1) / n - 1) * w.half, [x, z] = on(w, at, 0);
      if (!open(p, w, at, 1.3, street ? Math.min(1, w.edge) : 2.2, false)) continue;
      if (i === door && r.chance(street ? 0.8 : 0.42)) { p.put('x:veshi.door', x, z, 1, 0.12, 2.6, false, w.a); continue; }
      const k = r.next(), [cx, cz] = on(w, at, 0.5);
      if (k < (street ? 0.75 : main ? 0.6 : 0.4)) { if (!street || w.edge > 1.1) p.put('x:veshi.counter', cx, cz, 1.55, 0.5, 1.05, true, w.a); else p.put('x:veshi.shopface', x, z, 1.55, 0.05, 2.6, false, w.a); }
      else if (k < 0.8) { const [sx, sz] = on(w, at, 0.45); if (!street) set(p, r.pick(['x:veshi.seat', 'x:veshi.creels', 'x:veshi.seat'] as const), sx, sz, 0.95, 0.36, 0.6, r.chance(0.5), w.a, 0); }
    }
  }
  // Down every deck: lantern poles over the water, racks, stalls; and boats, reeds and lilies in it.
  for (let i = 0; i < 700 && p.out.length < 900; i++) {
    const x = r.range(l[0] + 1, l[1] - 1), z = r.range(l[2] + 1, l[3] - 1);
    if (wet(x, z)) {
      // Boats lie along whatever bank they are tied to.
      const ns = [2.4, 3.2].some((d) => !wet(x + d, z)) || [2.4, 3.2].some((d) => !wet(x - d, z)), ew = [2.4, 3.2].some((d) => !wet(x, z + d) || !wet(x, z - d)), k = r.next();
      if (k < 0.2 && ns !== ew) { const a = ns ? Math.PI / 2 : 0, [hx, hz] = ns ? [0.75, 2.7] : [2.7, 0.75]; if ([-1, 1].every((s) => wet(x + s * hx, z + hz) && wet(x + s * hx, z - hz))) set(p, 'x:veshi.boat', x, z, 2.6, 0.7, 0.75, true, a + (r.chance(0.5) ? Math.PI : 0), 0.2); }
      else if (k < 0.34) set(p, 'x:veshi.lily.flat', x, z, 1.2, 1.2, 0.2, false, r.range(0, 6.28), 0.1);
      else if (k < 0.5 && (ns || ew)) set(p, 'x:veshi.reeds', x, z, 0.7, 0.7, 1.8, false, r.range(0, 6.28), 0.1);
      continue;
    }
    // On the planks, but only close by the water, so that the middle of a walk is left for walking.
    const side = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).find(([a, b]) => wet(x + a * 0.75, z + b * 0.75) && !wet(x + a * 0.3, z + b * 0.3) && x + a * 0.75 > l[0] && x + a * 0.75 < l[1] && z + b * 0.75 > l[2] && z + b * 0.75 < l[3]);
    if (!side) continue;
    const a = facing(side[0], side[1]), k = r.next();
    if (k < 0.62) { if (!p.out.some((f) => f.k === 'x:veshi.pole' && Math.hypot(f.x - x, f.z - z) < 9)) set(p, 'x:veshi.pole', x, z, 0.14, 0.14, 3.4, true, a, 0.1); }
    else if (k < 0.72) set(p, 'x:veshi.rack', x, z, 1.3, 0.22, 1.9, true, a, 0.2);
    else if (k < 0.8) set(p, 'x:veshi.creels', x, z, 0.6, 0.35, 0.8, true, a, 0.2);
    else if (k < 0.86) set(p, 'x:veshi.tide.shrine', x, z, 0.35, 0.35, 1.4, true, a, 0.4);
    else if (k < 0.92) set(p, 'x:veshi.seat', x, z, 0.95, 0.36, 0.5, false, a + Math.PI, 0.2);
    else set(p, 'tree', x, z, 0.5, 0.5, 0.05, false, 0, 0.6);
  }
  // Lines of lanterns over the canals, bank to bank.
  let lines = 0;
  for (let i = 0; i < 260 && lines < (main ? 26 : 16); i++) {
    const x = r.range(l[0] + 6, l[1] - 6), z = r.range(l[2] + 6, l[3] - 6), sw = r.chance(0.5); if (!wet(x, z)) continue;
    const reach = (s: number) => { for (let d = 1; d < 16; d += 0.5) if (!wet(x + (sw ? 0 : s * d), z + (sw ? s * d : 0))) return d + 0.6; return 99; }, a = reach(-1), b = reach(1); if (a + b > 22 || a + b < 5) continue;
    const cx = x + (sw ? 0 : (b - a) / 2), cz = z + (sw ? (b - a) / 2 : 0), h = (a + b) / 2;
    if (p.out.some((f) => f.k === 'x:veshi.line.over' && Math.hypot(f.x - cx, f.z - cz) < 7)) continue;
    if (vols.some((v) => v.b < 5.6 && v.t > 1.8 && Math.abs(cx - v.x) < v.hx + (sw ? 0.2 : h) && Math.abs(cz - v.z) < v.hz + (sw ? h : 0.2))) continue;
    p.put('x:veshi.line.over', cx, cz, h, 0.1, 4.6, false, sw ? Math.PI / 2 : 0); lines++;
  }
  if (main) {
    // The market under its keels: two rows of slabs with a way down the middle, fires at the ends.
    const c = mid(l), mz = l[3] - 8, hall = c.hx - 20;
    for (const e of [-1, 1]) { for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const x = c.x + e * (5 + i * 3.6); if (x > c.x + hall - 1.5 || x < c.x - hall + 1.5) continue; set(p, i % 4 === 3 ? 'x:veshi.grill' : 'x:veshi.stall', x, mz + s * 3.1, 1.5, 0.85, 1.1, true, s > 0 ? Math.PI : 0, 0.1); } }
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) p.put('x:veshi.line.over', c.x + s * (i * hall * 0.3 + 6), mz, 5, 0.1, 5, false, Math.PI / 2);
  }
  if (main) for (const v of vols) if (v.n === 8 && v.skin === S.Wood && v.t < 0.55 && v.hx > 5 && v.hx < 9.5) for (let i = 0; i < 8; i++) { const a = (i + 0.5) * 0.7854, x = v.x + Math.cos(a) * v.hx * 0.86, z = v.z + Math.sin(a) * v.hx * 0.86; set(p, i % 2 ? 'x:veshi.pole' : 'x:veshi.seat', x, z, i % 2 ? 0.14 : 0.95, i % 2 ? 0.14 : 0.36, i % 2 ? 3.4 : 0.5, i % 2 > 0, i % 2 ? facing(Math.cos(a), Math.sin(a)) : facing(-Math.cos(a), -Math.sin(a)), 0); }
  dress(p, 'veshi', main); afloat(p, wet, main ? 26 : 10);
  // The town's pavement, taken in hand.
  kerbs(p, 11, 1.5, 0.45, (x, z, a, i, narrow, rh) => {
    if (narrow && i % 3 === 0) p.put('x:veshi.street.over', x, z, 0.12, 0.12, rh, false, a); else if (r.chance(0.6)) p.put(r.pick(['x:veshi.stall', 'x:veshi.grill', 'x:veshi.creels', 'x:veshi.tub', 'x:veshi.tub', 'x:veshi.seat'] as const), x, z, 1.4, 0.45, 1.1, true, a);
  });
  void along; void inset;
}
const gate = (p: Plan, e: Enclave) => gates(p, e, 'x:veshi.gate');
export const veshi: EnclaveForm = { block, heart, fit, gate };
