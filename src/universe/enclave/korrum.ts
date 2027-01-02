import type { Rgb } from '../../core/math';
import type { Rng } from '../../core/rng';
import { Pen, Skin, type Block } from '../cityvol';
import type { Plan } from '../streetplan';
import type { EnclaveForm } from './index';
import type { Enclave } from '../zoning';
import { dress } from './homeware';
import { crowded, facing, gates, kerbs, low, mid, on, open, pieces, set, thin, tint, turn, walls } from './lay';

/**
 * The Korrum do not put a town up, they take away what is not town. A plot is one worked mass: thick leaning walls round the
 * outside, trenches for streets, and in the middle of it the fire everybody shares. Things here are low, because at home up is hard work.
 */
const S = Skin;
const ROCK = ['#3a3836', '#4a4642', '#55504a', '#3f3a3a', '#5c4d42'] as const, FLOOR = tint('#55504a', 0.62), IRON = tint('#4a3226', 0.8), RUST = tint('#7a3a1c', 0.9), EMBER = tint('#ff5a14', 0.9);
const LANE = 4.6;

/** A mass in steps, each leaning in. Returns its top. */
function mass(p: Pen, x: number, z: number, hx: number, hz: number, tiers: number, r: Rng, lift = 1): number {
  p.next(); p.hue = tint(r.pick(ROCK), r.range(0.85, 1.12)); let b = 0, ax = hx, az = hz;
  for (let i = 0; i < tiers && Math.min(ax, az) > 1.9; i++) {
    const h = (i ? r.range(3.6, 4.8) : r.range(4.8, 6.4)) * lift, lean = 0.075 * h, k = 1 - lean / Math.min(ax, az);
    p.box(x, z, ax, az, b, b + h, S.Carved, k); b += h; ax *= k; az *= k;
    // A lip of iron or of the same stone, thrown out past the wall.
    const hue: Rgb | undefined = p.hue; if (r.chance(0.4)) p.hue = IRON; p.box(x, z, ax + 0.4, az + 0.4, b - 0.15, b + 0.55, S.Solid, 1); p.hue = hue; b += 0.55;
    const s = r.range(1.9, 3.4); ax -= s; az -= s * r.range(0.7, 1); 
  }
  return b;
}
/** Hall under a low iron roof, ribs of stone down its long sides. */
function hold(p: Pen, x: number, z: number, hx: number, hz: number, h: number, r: Rng) {
  p.next(); p.hue = tint(r.pick(ROCK), r.range(0.9, 1.1)); const wide = hx > hz, L = wide ? hx : hz, W = wide ? hz : hx, k = 1 - (0.07 * h) / W, P = turn(!wide);
  p.box(x, z, hx, hz, 0, h, S.Carved, k); const n = Math.max(2, Math.round(L / 3.6));
  const rib = p.hue; for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const [dx, dz] = P(((i / n) * 2 - 1) * (L - 0.7), s * (W + 0.1)), [ax, az] = P(0.6, 0.85); p.hue = tint(rib, 1.25); p.box(x + dx, z + dz, ax, az, 0, h + 0.5, S.Solid, 0.62); }
  p.hue = r.chance(0.5) ? RUST : IRON; const [ex, ez] = P(L * k + 0.7, W * k + 0.9); p.ridge(x, z, ex, ez, h - 0.1, h + W * 0.62, S.Metal, 0.28);
  p.hue = EMBER; const [gx, gz] = P(L * k * 0.8, W * k * 0.2); p.box(x, z, gx, gz, h + W * 0.6, h + W * 0.6 + 0.35, S.Lamp);
}
/** Smelting drum with its stack, a red eye at the top of it. */
function kiln(p: Pen, x: number, z: number, q: number, h: number, r: Rng) {
  p.next(); p.hue = tint(r.pick(ROCK), 1.1); p.drum(x, z, q, 0, h * 0.42, S.Carved, 0.78, 8); p.hue = IRON; p.drum(x, z, q * 0.86, h * 0.42 - 0.2, h * 0.42 + 0.5, S.Metal, 1, 8);
  p.hue = tint('#4a4040'); p.drum(x, z, q * 0.62, h * 0.42 + 0.5, h, S.Solid, 0.5, 8); p.hue = IRON; p.drum(x, z, q * 0.4, h - 0.5, h + 0.3, S.Metal, 1.1, 8); p.hue = EMBER; p.drum(x, z, q * 0.27, h + 0.1, h + 0.65, S.Lamp, 0.7, 8);
}
/** The wall round the plot: masses shoulder to shoulder, with a way in between every two or three, heavier at the corners. */
function rampart(o: Block, p: Pen, r: Rng, dep: number, tall: number) {
  const l = o.lot, c = mid(l), K = 8.5;
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { const h = r.range(12, 19) * tall; p.next(); p.hue = tint(r.pick(ROCK), 0.95); const x = c.x + a * (c.hx - K), z = c.z + b * (c.hz - K); p.box(x, z, K, K, 0, h, S.Carved, 0.8); p.hue = tint(p.hue, 1.3); p.box(x, z, K * 0.8 + 0.7, K * 0.8 + 0.7, h, h + 1.1, S.Solid); p.hue = RUST; p.box(x, z, K * 0.7, K * 0.7, h + 1.1, h + 4.6, S.Metal, 0.2); p.hue = EMBER; p.box(x, z, K * 0.15, K * 0.15, h + 4.4, h + 5.3, S.Lamp, 0.6); }
  for (const s of [-1, 1]) for (const sw of [false, true]) {
    const P = turn(sw), [a, b] = sw ? [l[2], l[3]] : [l[0], l[1]], A = a + K * 2 + LANE, B = b - K * 2 - LANE, v = (d: number) => (sw ? c.x + s * (c.hx - d) : c.z + s * (c.hz - d));
    for (const [m, h] of pieces(A, B, [15, 24], LANE, r)) {
      const d = dep * r.range(0.82, 1), [x, z] = P(m, v(d / 2)), [hx, hz] = P(h, d / 2); mass(p, x, z, hx, hz, r.weighted([[1, 2], [2, 5], [3, 2 * tall]] as const), r);
    }
  }
}
/** Pit with a stone rim. The fire in it is drawn close by; from far off a hot cone will do. */
function hearth(p: Pen, x: number, z: number, q: number) {
  p.next(); p.hue = tint('#6e5a48', 0.75); p.drum(x, z, q + 1.6, 0, 0.42, S.Flags, 1, 8); p.hue = tint('#3a3836'); p.drum(x, z, q, 0, 1.05, S.Solid, 1.08, 8); p.hue = tint('#ff4a0c', 1.3); p.drum(x, z, q * 0.84, 1, 1.12, S.Lamp, 0.9, 8); p.drum(x, z, q * 0.42, 1.1, 1.1 + q * 1.1, S.Lamp, 0.12, 6);
}
/** Gutters that carry the last of the slag away, still hot. */
const vein = (p: Pen, x0: number, x1: number, z0: number, z1: number) => { p.hue = tint('#ff4408', 0.55); p.box((x0 + x1) / 2, (z0 + z1) / 2, Math.max(0.13, Math.abs(x1 - x0) / 2), Math.max(0.13, Math.abs(z1 - z0) / 2), 0.1, 0.17, S.Lamp); };
const pave = (o: Block, p: Pen) => { const c = mid(o.lot); p.next(); p.hue = FLOOR; p.box(c.x, c.z, c.hx, c.hz, 0, 0.12, S.Flags); return c; };

function block(o: Block, r: Rng) {
  const p = new Pen(o, r), c = pave(o, p), dep = 13, ring = 6, ix = c.hx - dep - ring, iz = c.hz - dep - ring, k = r.next();
  rampart(o, p, r, dep, 1);
  if (k < 0.42) {
    // Four holds about a fire.
    const q = Math.min(ix, iz) * r.range(0.3, 0.36); hearth(p, c.x, c.z, 3.2);
    for (const s of [-1, 1]) { const w = (iz - q) / 2; if (w > 4) { hold(p, c.x + s * (ix * 0.5 + 1.6), c.z + s * (q + w), ix * 0.5 - 2.6, w - 1.2, r.range(6.5, 9), r); if (r.chance(0.5)) hold(p, c.x - s * (ix * 0.5 + 1.6), c.z + s * (q + w), ix * 0.5 - 2.6, w - 1.2, r.range(6, 8), r); else for (const e of [-0.45, 0.45]) kiln(p, c.x - s * (ix * 0.5 + 1.6) + e * ix * 0.9, c.z + s * (q + w), Math.min(w - 1, 5.2), r.range(15, 22), r); } mass(p, c.x + s * (q + (ix - q) / 2 + 2), c.z, (ix - q) / 2 - 2.4, q * 0.62, 2, r); }
    vein(p, c.x - ix, c.x - 4.8, c.z, c.z); vein(p, c.x + 4.8, c.x + ix, c.z, c.z); vein(p, c.x, c.x, c.z - iz, c.z - 4.8); vein(p, c.x, c.x, c.z + 4.8, c.z + iz);
  } else if (k < 0.75) {
    // Trenches: long rows with narrow ways between them, stacks at the ends.
    const sw = r.chance(0.5), P = turn(sw), U = sw ? iz : ix, V = sw ? ix : iz, cu = sw ? c.z : c.x, cv = sw ? c.x : c.z, n = Math.max(2, Math.round((V * 2) / 17)), w = (V * 2 - LANE * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
      const v = cv - V + w / 2 + i * (w + LANE); if (i) { const [x0, z0] = P(cu - U, v - w / 2 - LANE / 2), [x1, z1] = P(cu + U, v - w / 2 - LANE / 2); vein(p, x0, x1, z0, z1); }
      for (const [m, h] of pieces(cu - U, cu + U, [16, 27], LANE, r)) { const [x, z] = P(m, v), [hx, hz] = P(h, w / 2), q = r.next(); if (q < 0.2) { const e = Math.min(h, w / 2, 5.6); for (const s of h > e * 2.1 ? [-1, 1] : [0]) { const [kx, kz] = P(m + s * (h - e), v); kiln(p, kx, kz, e, r.range(13, 23), r); } } else if (q < 0.3) hearth(p, x, z, 2.4); else if (q < 0.62) hold(p, x, z, hx - 1, hz - 1, r.range(6, 9), r); else mass(p, x, z, hx, hz, r.int(1, 3), r); }
    }
  } else {
    // One mountain, with a fire on its head.
    const q = Math.min(ix, iz) - 2; p.next(); p.hue = tint(r.pick(ROCK), 1.05); let b = 0, a = q, i = 0; const deep = [7, 6, 5.2, 4.6];
    for (const h of deep) { p.box(c.x, c.z, a, a, b, b + h, S.Carved, 1 - (0.09 * h) / a); b += h; a -= 0.09 * h; const rock: Rgb = p.hue!; p.hue = tint(rock, 1.35); p.box(c.x, c.z, a + 0.5, a + 0.5, b, b + 0.8, S.Solid); p.hue = rock; b += 0.8; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) if (i < 3) { p.hue = tint('#4a4040'); p.box(c.x + u * (a - 1.3), c.z + v * (a - 1.3), 1.1, 1.1, b, b + 3.2, S.Solid, 0.7); p.hue = EMBER; p.box(c.x + u * (a - 1.3), c.z + v * (a - 1.3), 0.45, 0.45, b + 3.2, b + 3.9, S.Lamp, 0.5); p.hue = rock; } a -= q * 0.19; i++; }
    p.hue = IRON; p.drum(c.x, c.z, a * 0.8, b, b + 1.6, S.Metal, 1.25, 8); p.hue = tint('#ff4a0c', 1.4); p.drum(c.x, c.z, a * 0.8, b + 1.5, b + 1.8, S.Lamp, 1, 8); p.drum(c.x, c.z, a * 0.42, b + 1.7, b + 6, S.Lamp, 0.1, 6);
    // What is left of the plot either side of it is kilns.
    for (const s of [-1, 1]) { if (ix - q > 9) kiln(p, c.x + s * (q + (ix - q) / 2 + 1), c.z, Math.min(5, (ix - q) / 2 - 2), 17, r); if (iz - q > 9) kiln(p, c.x, c.z + s * (q + (iz - q) / 2 + 1), Math.min(5, (iz - q) / 2 - 2), 17, r); }
    vein(p, c.x - ix, c.x - ix, c.z - iz, c.z + iz); vein(p, c.x + ix, c.x + ix, c.z - iz, c.z + iz);
  }
}

/** Underhall: a hill made hollow. Piers as thick as houses, courses closing in over them to a smoke hole, and under it the fire the quarter is named for. */
function heart(o: Block, r: Rng) {
  const p = new Pen(o, r), c = pave(o, p), H = Math.min(27, Math.min(c.hx, c.hz) - 26);
  rampart(o, p, r, 11, 0.8);
  p.next(); const rock = tint('#4a4642', 1.05), pale = tint('#6e5a48', 1);
  const at = [-1, -0.36, 0.36, 1];
  for (const a of at) for (const b of at) if (Math.abs(a) === 1 || Math.abs(b) === 1) { const big = Math.abs(a) === 1 && Math.abs(b) === 1, w = big ? 4.4 : 2.7; p.hue = rock; p.box(c.x + a * H, c.z + b * H, w, w, 0, 14, S.Carved, 0.82); p.hue = pale; p.box(c.x + a * H, c.z + b * H, w + 0.5, w + 0.5, 0, 1, S.Solid, 0.95); }
  let b = 14, q = H + 1.2;
  for (let i = 0; i < 6; i++) {
    const h = i ? 4.1 : 5.4, w = 3.1; p.next(); p.hue = i % 2 ? tint('#55504a') : rock;
    for (const s of [-1, 1]) { p.box(c.x, c.z + s * (q - w / 2), q, w, b, b + h, S.Carved); p.box(c.x + s * (q - w / 2), c.z, w, q - w * 1.5, b, b + h, S.Carved); }
    p.hue = pale; for (const s of [-1, 1]) { p.box(c.x, c.z + s * (q + 0.4), q + 0.8, 0.45, b + h - 0.6, b + h + 0.35, S.Solid); p.box(c.x + s * (q + 0.4), c.z, 0.45, q, b + h - 0.6, b + h + 0.35, S.Solid); }
    b += h; q -= 3.1; if (q < 7) break;
  }
  // Horns at the mouth of it, and the glow that shows over the roofs.
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { p.hue = IRON; p.box(c.x + u * q, c.z + v * q, 1.3, 1.3, b, b + 7, S.Metal, 0.25); p.hue = EMBER; p.box(c.x + u * q, c.z + v * q, 0.45, 0.45, b + 6.9, b + 7.9, S.Lamp, 0.5); }
  // The fire, up three steps.
  p.next(); p.hue = FLOOR; p.drum(c.x, c.z, 13.5, 0, 0.5, S.Flags, 1, 8); p.hue = pale; p.drum(c.x, c.z, 11, 0, 0.95, S.Flags, 1, 8); p.hue = tint('#3a3836'); p.drum(c.x, c.z, 7.6, 0, 2, S.Carved, 1.05, 8); p.hue = tint('#ff4a0c', 1.4); p.drum(c.x, c.z, 6.7, 1.9, 2.12, S.Lamp, 0.95, 8); p.drum(c.x, c.z, 3.2, 2.1, 9, S.Lamp, 0.1, 6);
  for (const s of [-1, 1]) { vein(p, c.x + s * 13.6, c.x + s * (c.hx - 1), c.z, c.z); vein(p, c.x, c.x, c.z + s * 13.6, c.z + s * (c.hz - 1)); }
  // Forges at the four corners of the yard.
  const fx = (H + 5 + c.hx - 14) / 2, room = (c.hx - 14 - H - 5) / 2; if (room > 4) for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) kiln(p, c.x + u * fx, c.z + v * H * 0.68, Math.min(4.6, room - 1.6), r.range(14, 20), r);
}

function fit(p: Plan, e: Enclave, main: boolean) {
  const { o, r } = p, l = o.lot, c = mid(l);
  thin(p, r, { tree: 0.12, kiosk: 0.1, shelter: 0.25, cart: 0.4, planter: 0.1, bikes: 0.1, cabinet: 0.3, vent: 0.5, charger: 0.2, parklet: 0, bench: 0.3, bin: 0.7 }, 0.4);
  gate(p, e);
  // Fires in the pits: whatever hot cone stands on the ground has flames about it.
  for (const v of o.intact ?? o.vols) if (v.skin === S.Lamp && v.n === 6 && v.t - v.b > 2 && v.taper < 0.2) p.put('x:korrum.blaze.trim', v.x, v.z, v.hx * 2, v.hx * 2, v.b, false, r.range(0, 1));
  if (main) for (let i = 0; i < 8; i++) { const a = (i + 0.5) * 0.7854; set(p, 'x:korrum.long.seat', c.x + Math.cos(a) * 9.4, c.z + Math.sin(a) * 9.4, 1.2, 0.4, 0.5, false, facing(-Math.cos(a), -Math.sin(a)), 0); }
  for (const w of walls(o, [S.Carved], 1.8)) {
    const n = Math.max(1, Math.floor(w.half / 2.3)), door = r.int(0, n - 1), street = w.edge < 4;
    for (let i = 0; i < n; i++) {
      const at = ((2 * i + 1) / n - 1) * w.half, [x, z] = on(w, at, 0), k = r.next(); if (!open(p, w, at, 1.5, street ? Math.min(1, Math.max(0.2, w.edge)) : 2.1, false)) continue;
      if (i === door && r.chance(0.8)) p.put('x:korrum.door', x, z, 1.3, 0.2, 3, false, w.a);
      else if (street) { if (k < 0.62) p.put('x:korrum.shopface', x, z, 1.7, 0.1, 2.8, false, w.a); else if (k < 0.8) p.put('x:korrum.rune.trim', x, z, 1, 0.1, 3, false, w.a); }
      else if (k < 0.24) { const [cx, cz] = on(w, at, 0.55); if (!crowded(p, cx, cz, 1.6, 0.5)) p.put('x:korrum.counter', cx, cz, 1.6, 0.55, 1.05, true, w.a); }
      else if (k < 0.36) { const [cx, cz] = on(w, at, 0.5); set(p, r.pick(['x:korrum.stack', 'x:korrum.coal'] as const), cx, cz, 1.1, 0.42, 1, true, w.a, 0); }
      else if (k < 0.46) p.put('x:korrum.rune.trim', x, z, 1, 0.1, 3, false, w.a);
      else if (k < 0.54) { const [cx, cz] = on(w, at, 0.5); set(p, 'x:korrum.seat', cx, cz, 1.2, 0.34, 0.45, false, w.a, 0); }
    }
  }
  // Braziers wherever two ways meet, and down the longer ones; fires to cook at, anvils, standing stones.
  const far = (k: string, x: number, z: number, d: number) => !p.out.some((f) => f.k === k && Math.hypot(f.x - x, f.z - z) < d), room = (x: number, z: number, d: number) => !low(o).some((v) => Math.abs(x - v.x) < v.hx + d && Math.abs(z - v.z) < v.hz + d);
  for (let i = 0; i < 420; i++) {
    const x = r.range(l[0] + 1.4, l[1] - 1.4), z = r.range(l[2] + 1.4, l[3] - 1.4), k = r.next(), a = r.int(0, 3) * 1.5707963, d = Math.hypot(x - c.x, z - c.z);
    if (d < 8 || Math.abs(x - c.x) < 1.6 || Math.abs(z - c.z) < 1.6) continue;
    // Close to a wall unless there is a square to stand in.
    const wide = room(x, z, 4.4), side = !wide && room(x, z, 0.75) && !room(x, z, 1.35); if (!wide && !side) continue;
    if (k < 0.34) { if (far('x:korrum.brazier', x, z, 10)) set(p, 'x:korrum.brazier', x, z, 0.5, 0.5, 1.5, true, a, 0.1); }
    else if (!wide) continue;
    else if (k < 0.52) set(p, 'x:korrum.stall', x, z, 1.6, 0.95, 1.1, true, a, 1.6);
    else if (k < 0.62) set(p, 'x:korrum.grill', x, z, 1.7, 0.6, 1, true, a, 1.6);
    else if (k < 0.7) { if (far('x:korrum.stone.shrine', x, z, 30)) set(p, 'x:korrum.stone.shrine', x, z, 0.75, 0.5, 4.4, true, a, 2); }
    else if (k < 0.8) set(p, 'x:korrum.anvil', x, z, 0.6, 0.45, 0.95, true, a, 1.4);
    else if (k < 0.9) set(p, 'x:korrum.stack', x, z, 1.1, 0.42, 1, true, a, 1.4);
    else set(p, 'x:korrum.seat', x, z, 1.2, 0.34, 0.45, false, a, 1);
  }
  dress(p, 'korrum', main);
  // Fire cages on chains across the narrow ways.
  const tall = (o.intact ?? o.vols).filter((v) => v.t > 6 && v.b < 0.5 && v.n === 4); let n = 0; for (let i = 0; i < 300 && n < 16; i++) {
    const x = r.range(l[0] + 3, l[1] - 3), z = r.range(l[2] + 3, l[3] - 3), sw = r.chance(0.5); if (!room(x, z, 0.6)) continue;
    const hit = (s: number) => { for (let q = 0.5; q < 8; q += 0.25) { const X = x + (sw ? 0 : s * q), Z = z + (sw ? s * q : 0); if (tall.some((v) => Math.abs(X - v.x) < v.hx * 0.93 && Math.abs(Z - v.z) < v.hz * 0.93)) return q; } return 99; }, a = hit(-1), b = hit(1); if (a + b > 11) continue;
    const X = x + (sw ? 0 : (b - a) / 2), Z = z + (sw ? (b - a) / 2 : 0); if (!far('x:korrum.chain.over', X, Z, 11)) continue; p.put('x:korrum.chain.over', X, Z, (a + b) / 2, 0.1, 5.2, false, sw ? Math.PI / 2 : 0); n++;
  }
  kerbs(p, 13, 1.5, 0.45, (x, z, a, i, narrow, rh) => { if (narrow && i % 3 === 1) p.put('x:korrum.street.over', x, z, 0.2, 0.2, rh, false, a); else { const k = r.next(); if (k < 0.45) p.put('x:korrum.brazier', x, z, 0.45, 0.45, 1.5, true, a); else if (k < 0.8) p.put(r.pick(['x:korrum.stack', 'x:korrum.coal', 'x:korrum.stall', 'x:korrum.grill'] as const), x, z, 1.4, 0.45, 1, true, a); } });
}
const gate = (p: Plan, e: Enclave) => gates(p, e, 'x:korrum.gate', 0.5);
export const korrum: EnclaveForm = { block, heart, fit, gate };
