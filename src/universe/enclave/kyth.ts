import { clamp, lerp } from '../../core/math';
import { Skin, type Block } from '../cityvol';
import type { EnclaveForm } from './index';
import { dress } from './homeware';
import { Kin, facing, gates, middle, noted, pick4, strung, swap, type Rect } from './weave';

/**
 * A Kyth block is one house with a few hundred rooms. Everything is set out on the same six-sided grid, wall against wall;
 * what looks like a street between two combs is a room that has not been roofed yet.
 */
const S = Skin, TAU = Math.PI * 2, R3 = Math.sqrt(3);
interface Cell { x: number; z: number; i: number; j: number; /** Free sides, by number: sides look along 0, 60, 120 ... degrees. */ open: number[]; h: number; /** Roofed way through at street level: rooms above, none below. */ under?: boolean }
/** Cells of half width `w` that fit wholly in a piece of ground, middle of the grid at its middle. */
function lattice([x0, x1, z0, z1]: Rect, w: number): Cell[] {
  const out: Cell[] = [], mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, m = Math.ceil((z1 - z0) / 2 / (w * R3)), n = Math.ceil((x1 - x0) / 2 / (2 * w)) + 1, tip = (2 * w) / R3;
  for (let j = -m; j <= m; j++) for (let i = -n; i <= n; i++) { const x = mx + (2 * i + (j & 1)) * w, z = mz + j * w * R3; if (x - w >= x0 && x + w <= x1 && z - tip >= z0 && z + tip <= z1) out.push({ x, z, i, j, open: [], h: 0 }); }
  return out;
}
const side = (k: number): [number, number] => [Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3)];
/** Works out which walls nobody has built against. */
function settle(cells: readonly Cell[], w: number) { const key = (a: number, b: number) => (a + 4096) * 8192 + b + 4096, at = new Map(cells.map((c) => [key(Math.round(c.x * 2), Math.round(c.z * 2)), c])), get = (x: number, z: number) => { for (const a of [0, -1, 1]) for (const b of [0, -1, 1]) { const c = at.get(key(Math.round(x * 2) + a, Math.round(z * 2) + b)); if (c) return c; } return undefined; }; for (const c of cells) { c.open = []; for (let k = 0; k < 6; k++) { const [a, b] = side(k), q = get(c.x + a * 2 * w, c.z + b * 2 * w); if (!q || q.h <= 0 || q.under) c.open.push(k); } } }
/** Nobody gets walled in: every court has a way out to the street, under somebody's floor if need be. */
function letOut(cells: readonly Cell[], w: number) {
  const reach = (w * 2.2) ** 2, near = cells.map((c) => { const l: number[] = []; for (let i = 0; i < cells.length; i++) { const q = cells[i]!, x = q.x - c.x, z = q.z - c.z; if (q !== c && x * x + z * z < reach) l.push(i); } return l; }), out = new Set<number>(), spread = (i: number) => { const todo = [i]; while (todo.length) { const k = todo.pop()!; if (out.has(k)) continue; out.add(k); for (const j of near[k]!) if (cells[j]!.h <= 0 || cells[j]!.under) todo.push(j); } };
  cells.forEach((c, i) => { if (c.h <= 0 && near[i]!.length < 6) spread(i); });
  for (let i = 0; i < cells.length; i++) {
    if (cells[i]!.h > 0 || out.has(i)) continue;
    // Shortest way through the walls to somewhere that is let out already, or to the edge.
    const from = new Map<number, number>([[i, -1]]), line = [i]; let end = -1; for (let n = 0; n < line.length && end < 0; n++) { const k = line[n]!; if (out.has(k) || (k !== i && near[k]!.length < 6)) end = k; else for (const j of near[k]!) if (!from.has(j)) { from.set(j, k); line.push(j); } }
    for (let k = end; k >= 0; k = from.get(k)!) { const c = cells[k]!; if (c.h > 0) { if (c.h < 6) c.h = 0; else c.under = true; } } spread(i);
  }
}
/** One room and whatever is stacked on it, with a wax lid. */
function cell(p: Kin, c: Cell, w: number, lid: 'flat' | 'wax' | 'lamp' | 'spire') {
  p.next(); const { x, z, h } = c, hex = (k: number, b: number, t: number, taper = 1, skin: typeof S.Comb | typeof S.Glow = S.Comb) => p.drum(x, z, w * k, b, t, skin, taper, 6);
  hex(1, c.under ? 3.3 : 0, h);
  if (lid === 'wax') { hex(1, h, h + 0.9, 0.84); hex(0.84, h + 0.9, h + 1.5, 0.5); } else if (lid === 'lamp') { hex(1.02, h, h + 0.5); hex(0.72, h + 0.5, h + 1, 0.9, S.Glow); hex(0.78, h + 1, h + 1.9, 0.12); }
  else if (lid === 'spire') { let y = h, k = 0.8; for (let i = 0; i < 3; i++) { hex(k, y, y + w * (1 - i * 0.18), 0.93); y += w * (1 - i * 0.18); hex(k * 1.08, y - 0.35, y); k *= 0.74; } hex(k, y, y + w * 0.9, 0.05); } else hex(1.02, h, h + 0.35);
}
/** Doors on the free walls that look at open ground; shops on the ones that look at the street. */
function mouths(p: Kin, c: Cell, w: number, o: Block, share = 0.42) {
  const g = p.r; let door = false; if (c.under) return;
  for (const k of c.open) {
    const [a, b] = side(k), x = c.x + a * w, z = c.z + b * w, street = x > o.lot[1] - 4.5 || x < o.lot[0] + 4.5 || z > o.lot[3] - 6 || z < o.lot[2] + 6; if (!g.chance(street ? 0.95 : share)) continue;
    const shop = street && (door || g.chance(0.65)); p.note(shop ? 'x:kyth-shop' : 'x:kyth-door', x, z, facing(a, b), shop ? 1.5 : 1.2, shop ? 0.7 : 0.4, 2.8, shop); if (!shop) door = true;
  }
}
/** A skep: rings of wax wound one on another. */
function skep(p: Kin, x: number, z: number, R: number, a: number, tall = 1.25) {
  p.next(); const n = clamp(Math.round((R * tall) / 1.7), 4, 7), H = R * tall, r = (t: number) => R * Math.pow(Math.max(0, 1 - Math.pow(t, 2.3)), 0.52); let q = R * 0.94;
  for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, top = Math.max(r(t1), R * 0.1); p.spun(x, z, [[q * 1.02, t0 * H], [Math.max(q, top) * 1.06, (t0 + 0.42 / n) * H], [top, t1 * H]], S.Comb); q = top; }
  p.drum(x, z, R * 0.16, H - 0.1, H + 1, S.Glow, 0.8, 6); p.drum(x, z, R * 0.2, H + 1, H + 2.2, S.Comb, 0.1, 6);
  for (const e of [0, 2.094, 4.189]) p.wall('x:kyth-door', x, z, R * 0.99, a + e, 1.2, 0.4, 2.8); if (R > 5) for (const e of [0.62, -0.62]) p.wall('x:kyth-shop', x, z, R * 0.99, a + e * Math.min(1, 6 / R), 1.5, 0.44, 2.8, true);
}
/** Combs hung from a beam, as bees do it: lobes of wax, thin, with a way under. */
function hung(p: Kin, x: number, z: number, half: number, h: number, alongX: boolean, n: number) {
  p.next(); const put = (t: number, q: number, a: number, b: number, y0: number, y1: number, skin: typeof S.Comb, taper = 1) => (alongX ? p.box(x + t, z + q, a, b, y0, y1, skin, taper) : p.box(x + q, z + t, b, a, y0, y1, skin, taper)), w = (n - 1) * 1.6 + 1.2;
  for (const s of [-1, 1]) for (const e of [-1, 1]) { const [px, pz] = alongX ? [x + s * half, z + e * w] : [x + e * w, z + s * half]; p.drum(px, pz, 0.7, 0, h + 0.8, S.Comb, 0.8, 6); }
  put(0, 0, half + 1, w + 0.8, h + 0.4, h + 1.3, S.Comb, 0.92);
  for (let i = 0; i < n; i++) { const q = (i - (n - 1) / 2) * 3.2, d = h * (0.34 + 0.1 * ((i * 2) % 3)); let y = h + 0.4; for (const [k, f] of [[0.86, 0.45], [0.74, 0.3], [0.5, 0.17], [0.24, 0.08]] as const) { const t = y - d * f; put(((i % 2) - 0.5) * 0.8, q, half * k, 0.42, t, y, S.Comb); y = t; } }
}

export const kyth: EnclaveForm = {
  gate(p, e) { gates(p, e, 'x:kyth-gatepost', 'x:kyth-gate', 8, 0.5); },
  block(o, r, _T, e) {
    const p = new Kin(o, r), plan = pick4(o, e), L = middle(o.lot), m = Math.min(L.hx, L.hz);
    if (plan === 1) {
      // Skeps down both sides with cells filling in between.
      const n = Math.max(3, Math.round(L.hx / 11)), q = Math.max(3, Math.round(L.hz / 11)), w = L.hx / n, d = L.hz / q;
      for (let i = 0; i < n; i++) for (let j = 0; j < q; j++) { const edge = i === 0 || j === 0 || i === n - 1 || j === q - 1, x = L.x - L.hx + (2 * i + 1) * w, z = L.z - L.hz + (2 * j + 1) * d; if (!edge && (i + j) % 2) continue; const a = j === 0 ? facing(0, -1) : j === q - 1 ? facing(0, 1) : i === 0 ? facing(-1, 0) : facing(1, 0); skep(p, x, z, Math.min(w, d) * r.range(0.8, 0.94), a, r.range(1.05, 1.75)); }
    } else {
      const w = plan === 2 ? 5.6 : 4.7, cells = lattice(o.lot, w), twist = r.range(0, TAU);
      for (const c of cells) {
        const dx = (c.x - L.x) / L.hx, dz = (c.z - L.z) / L.hz, far = Math.max(Math.abs(dx), Math.abs(dz)), wave = 0.5 + 0.5 * Math.sin(dx * 4.2 + twist) * Math.cos(dz * 3.7 - twist);
        // 0: a comb with courts eaten out of it. 2: six tall stacks in a low one. 3: a hill, stepped up to the middle.
        if (plan === 0) c.h = (((c.i * 2 + c.j * 3 + 60) % 7 === 0 && far < 0.8) || (Math.abs(c.j) === 2 && far < 0.92)) ? 0 : 3.4 * Math.round(1.1 + wave * 2.6 + r.next() * 0.9);
        else if (plan === 2) { const stack = (((c.i + (c.j >> 1)) % 3) + 3) % 3 === 0 && ((c.j % 3) + 3) % 3 === 0; c.h = stack ? r.range(17, 30) : r.chance(0.42) ? 3.5 * r.int(1, 2) : 0; }
        else c.h = far < 0.2 ? 0 : 3.3 * Math.max(1, Math.round((1 - far) * 6.4 + r.range(-0.5, 0.6))) * (Math.abs(dx) < 0.09 || Math.abs(dz) < 0.05 ? 0 : 1);
      }
      letOut(cells, w); settle(cells, w);
      for (const c of cells) if (c.h > 0) { cell(p, c, w, c.h > 16 ? (r.chance(0.5) ? 'spire' : 'lamp') : r.weighted([['wax', 4], ['flat', 3], ['lamp', 1.4]] as const)); mouths(p, c, w, o); } else if (r.chance(0.5)) p.note(r.pick(['x:kyth-seat', 'x:kyth-pot', 'x:kyth-counter'] as const), c.x, c.z, r.int(0, 5) * 1.0472, 1, 0.8, 1, true, true);
      if (plan === 3) { p.next(); p.drum(L.x, L.z, m * 0.09, 0, 0.8, S.Glow, 1, 6); }
    }
  },

  /** The great comb: a well of light at the bottom, cells standing about it like the pipes of an organ, the tallest at the back. */
  heart(o, r) {
    const p = new Kin(o, r), L = middle(o.lot), w = 4.6, cells = lattice(o.lot, w), m = Math.min(L.hx, L.hz), { x, z } = L;
    for (const c of cells) {
      const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz), one = (((c.i - ((c.j - (c.j & 1)) >> 1)) - c.j) % 3 + 300) % 3 === 0, back = clamp(-dz / m, -1, 1), way = Math.abs(dx) < 5 || Math.abs(dz) < 4.2;
      if (d < 13.5 || way) c.h = 0;
      else if (d < m * 0.62) c.h = one ? lerp(6.6, 20, clamp(back * 0.5 + 0.5, 0, 1)) + (c.i & 1) * 3.3 : 0;
      else c.h = Math.max(3.4, 3.4 * Math.round((clamp(back + 0.25, 0, 1) * 34 + 5 + 4 * Math.sin(c.i * 1.7 + c.j)) / 3.4));
      if (back > 0.62 && Math.abs(dx) < m * 0.35 && !way) c.h = Math.max(c.h, 36 + 6 * Math.cos((dx / m) * 5));
    }
    letOut(cells, w); settle(cells, w);
    // The halls between the pillars have ceilings, high enough to forget about.
    for (const c of cells) {
      const d = Math.hypot(c.x - x, c.z - z);
      if (c.h > 0) { cell(p, c, w, c.h > 26 ? 'spire' : r.weighted([['wax', 2], ['lamp', 1], ['flat', 3]] as const)); mouths(p, c, w, o, 0.45); }
      else if (d > 13.5 && d < m * 0.62 && (c.i * 5 + c.j * 3 + 90) % 4 && c.z < z + 6) { p.next(); const y = lerp(9.5, 5.6, clamp((c.z - z + m * 0.6) / m, 0, 1)); p.drum(c.x, c.z, w * 0.96, y, y + 1.1, S.Comb, 1, 6); p.drum(c.x, c.z, w * 0.9, y + 1.1, y + 2, S.Comb, 0.5, 6); p.note('x:kyth-halo', c.x, c.z, 0, 6, 6, y - 1.4, false, true); }
    }
    p.next(); p.drum(x, z, 5.2, 0, 0.72, S.Comb, 1, 6); p.drum(x, z, 4.5, 0, 0.82, S.Glow, 1, 6);
    for (const k of [0, 2, 4]) { const [a, b] = side(k + 0.5); p.drum(x + a * 5.6, z + b * 5.6, 0.75, 0, 17, S.Comb, 0.8, 6); } p.drum(x, z, 6.6, 17, 18, S.Comb, 0.96, 6); p.drum(x, z, 5.4, 18, 20.4, S.Comb, 0.6, 6); p.drum(x, z, 2.6, 13, 17, S.Glow, 1.5, 6); p.drum(x, z, 1.4, 11, 13, S.Glow, 1.8, 6); p.note('x:kyth-halo', x, z, 0, 15, 15, 8, false, true);
    hung(p, x - m * 0.42, z + m * 0.42, 6, 13, true, 3); hung(p, x + m * 0.42, z + m * 0.42, 6, 13, true, 3);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, c = Math.cos(a), s = Math.sin(a), seat = i % 3 === 0; if (seat) p.note('x:kyth-seat', x + c * 7.8, z + s * 7.8, facing(c, s), 1.2, 0.4, 0.5, false, true); else if (Math.min(Math.abs(c), Math.abs(s)) > 0.24) p.note(i % 3 === 1 ? 'x:kyth-stall' : 'x:kyth-counter', x + c * 11.6, z + s * 11.6, facing(-c, -s), 1.6, 1.1, 2.6, true, true); }
    for (const [ux, uz, len] of [[1, 0, L.hx], [-1, 0, L.hx], [0, 1, L.hz], [0, -1, L.hz]] as const) { p.note('x:kyth-arch', x + ux * (len - 0.8), z + uz * (len - 0.8), ux ? Math.PI / 2 : 0, 4, 0.6, 7, false, true); for (const s of [-1, 1]) p.note('x:kyth-post', x + ux * (len - 0.8) - uz * s * 4, z + uz * (len - 0.8) + ux * s * 4, 0, 0.5, 0.5, 5, true, true); for (let i = 0; i < 4; i++) { const t = 16 + ((len - 18) * (i + 0.5)) / 4; p.note('x:kyth-string', x + ux * t, z + uz * t, ux ? Math.PI / 2 : 0, 4.4, 0.1, 5.4, false, true); } }
    p.note('x:kyth-shrine', x, z + 7.4, facing(0, 1), 0.8, 0.5, 1.8, true, true);
  },

  fit(p, e, heart) {
    const { r, o } = p, lot = o.lot, L = middle(lot);
    swap(p, { tree: 'x:kyth-tree', bench: 'x:kyth-seat', planter: 'x:kyth-bed', kiosk: 'x:kyth-stall', cart: 'x:kyth-stall', hydrant: 'x:gone', cabinet: 'x:kyth-pot', parklet: 'x:kyth-bed', bin: 'x:kyth-pot', post: 'x:kyth-pot', charger: 'x:kyth-pot' }, 0.3);
    noted(p); this.gate(p, e); strung(p, 'x:kyth-string', 7.4, 0.55); dress(p, 'kyth', heart);
    for (let i = 0; i < 70; i++) {
      const x = r.range(lot[0] + 1.2, lot[1] - 1.2), z = r.range(lot[2] + 1.2, lot[3] - 1.2), k = r.weighted([['x:kyth-pot', 3], ['x:kyth-bed', 3], ['x:kyth-seat', 2], ['x:kyth-stall', 0.6], ['x:kyth-tree', 1.6]] as const); if (heart && (Math.min(Math.abs(x - L.x), Math.abs(z - L.z)) < 3.4 || Math.hypot(x - L.x, z - L.z) < 15)) continue;
      const [hx, hz, t, solid] = ({ 'x:kyth-pot': [0.45, 0.45, 1, true], 'x:kyth-bed': [1.4, 0.5, 0.6, false], 'x:kyth-seat': [1.2, 0.4, 0.5, false], 'x:kyth-stall': [1.6, 1.1, 2.6, true], 'x:kyth-tree': [0.3, 0.3, 2.5, true] } as const)[k]; p.try(k, x, z, hx, hz, t, solid, r.int(0, 3) * 1.5708, true);
    }
  },
};
