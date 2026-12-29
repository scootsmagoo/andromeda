import { Rng, hash32 } from '../core/rng';
import { Bulk, type P3 } from './bulk';
import { Rock, bit, lump, type Bit } from './rock';

/** A coral city: where its rocks are, which way through them, and who lives in what. Patch metres, y from the middle of the site. Pure. */

export type ReefShape = 'city' | 'canyon' | 'ring';
export type HeadKind = 'arch' | 'tower' | 'wall' | 'table' | 'tunnel' | 'den';
export interface Head { kind: HeadKind; x: number; z: number; r: number; rock: Rock }
export interface Clam { x: number; y: number; z: number; r: number; size: number; black: boolean }
export interface ReefPlan {
  shape: ReefShape; heads: Head[]; solids: Bulk; clams: Clam[]; anchor: { x: number; y: number; z: number; r: number };
  /** The box somebody tied to the anchor, and forgot. */ box: { x: number; y: number; z: number; r: number };
  eggs: { x: number; y: number; z: number; s: number }[];
  /** Where to float while being cleaned. */ cleaner: { x: number; y: number; z: number; r: number };
  /** The eel: its mouth of cave, which way out of it, and what is at the back. */
  den: { mouth: P3; out: P3; inside: P3; hoard: P3; vent: P3 };
  /** Middles of every way through, for whoever would like to know that there is one. */ ways: P3[]; gardens: { x: number; z: number; r: number }[];
}
type Ground = (x: number, z: number) => number;

export function planReef(o: { seed: number; tier: 1 | 2 | 3; /** Metres of water over the middle. */ depth: number }, ground: Ground): ReefPlan {
  const r = new Rng(hash32(o.seed, 0x4eef)), shape = r.weighted([['city', 3], ['canyon', 2.4], ['ring', 2]] as const) as ReefShape, S = new Bulk(), heads: Head[] = [], ways: P3[] = [], tall = Math.max(4.5, Math.min(15, o.depth - 3.5));
  const low = (x: number, z: number, k: number) => { let y = 1e9; for (let i = 0; i < 6; i++) y = Math.min(y, ground(x + Math.cos(i * 1.05) * k, z + Math.sin(i * 1.05) * k)); return Math.min(y, ground(x, z)); };
  const put = (kind: HeadKind, x: number, z: number, R: number, add: Bit[], cut: Bit[] = [], rough = 0.42) => { const rock = new Rock(add, cut, rough, r.range(0, 50)); S.add(rock.lump); heads.push({ kind, x, z, r: R, rock }); return rock; };
  /** Two directions along the bed, by angle. */
  const dir = (a: number): [number, number] => [Math.cos(a), Math.sin(a)];

  const arch = (x: number, z: number, a: number, k: number) => {
    const [cx, cz] = dir(a), w = r.range(4.2, 5.6) * k, h = Math.min(tall - 1, r.range(5.2, 7.6) * k), R = Math.min(r.range(1.5, 2.1) * k, h * 0.27), foot = (s: number, u: number) => { const px = x + cx * w * s * u, pz = z + cz * w * s * u; return [px, ground(px, pz), pz] as const; }, add: Bit[] = [], g = ground(x, z);
    const [lx, ly, lz] = foot(-1, 1.12), [rx, ry, rz] = foot(1, 1.12), pts: [number, number, number][] = [];
    for (let i = 0; i <= 5; i++) { const t = i / 5, s = Math.sin(t * Math.PI); pts.push([lx + (rx - lx) * t - cz * s * 0.9, (ly + (ry - ly) * t) - 0.8 + s * (h + 0.8) + (g - (ly + ry) / 2) * s, lz + (rz - lz) * t + cx * s * 0.9]); }
    for (let i = 0; i < 5; i++) add.push(bit(...pts[i]!, ...pts[i + 1]!, R * (i === 0 || i === 4 ? 1.3 : 1) * (i === 0 ? 1.2 : 1), R * (i === 4 ? 1.5 : 1)));
    add.push(lump(lx, ly, lz, R * 1.8, 0.7), lump(rx, ry, rz, R * 1.8, 0.7));
    put('arch', x, z, w + R * 2, add); ways.push({ x, y: g + 1.6, z });
  };
  const tower = (x: number, z: number, k: number) => {
    const n = r.int(2, 4), g = low(x, z, 3 * k), add: Bit[] = [], H = Math.min(tall, r.range(6, 13) * k); let R = r.range(2.6, 3.8) * k, px = x, pz = z;
    add.push(lump(x, g, z, R * 1.35, 0.6));
    for (let i = 0; i < n; i++) { const y0 = g + (H - R * 0.6) * (i / n), y1 = g + (H - R * 0.6) * ((i + 1) / n), nx = px + r.range(-1.2, 1.2) * k, nz = pz + r.range(-1.2, 1.2) * k; add.push(bit(px, y0, pz, nx, y1, nz, R, R * 0.8)); if (r.chance(0.8)) { const a = r.range(0, 6.28); add.push(lump(px + Math.cos(a) * R, y1, pz + Math.sin(a) * R, R * r.range(0.7, 1.1), 0.34)); } px = nx; pz = nz; R *= 0.82; }
    put('tower', x, z, 4.6 * k, add);
  };
  const table = (x: number, z: number, k: number) => { const g = low(x, z, 1.5), add: Bit[] = [bit(x, g - 0.5, z, x + r.range(-0.6, 0.6), g + 2.6 * k, z + r.range(-0.6, 0.6), 1.5 * k, 0.9 * k)], n = r.int(1, 3); for (let i = 0; i < n; i++) { const a = r.range(0, 6.28); add.push(lump(x + Math.cos(a) * 1.1 * i, g + (2.8 + i * 1.5) * k, z + Math.sin(a) * 1.1 * i, (4.2 - i * 0.9) * k, 0.2)); } put('table', x, z, 4.4 * k, add, [], 0.2); };
  /** A long back of rock from one place to another, holed where it was told to be. */
  const wall = (x0: number, z0: number, x1: number, z1: number, H: number, thick: number, holes: number, kind: HeadKind = 'wall') => {
    const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 5)), add: Bit[] = [], cut: Bit[] = [], ux = (x1 - x0) / l, uz = (z1 - z0) / l; let px = x0, pz = z0, ph = H * 0.6;
    for (let i = 1; i <= n; i++) { const t = i / n, w = i < n ? r.range(-1.3, 1.3) : 0, nx = x0 + (x1 - x0) * t - uz * w, nz = z0 + (z1 - z0) * t + ux * w, nh = Math.min(tall, H * r.range(0.75, 1.15) * (i === n ? 0.55 : 1)), ya = ground(px, pz), yb = ground(nx, nz); add.push(bit(px, ya, pz, nx, yb, nz, thick * 1.2, thick * 1.15), bit(px, ya + ph - thick, pz, nx, yb + nh - thick, nz, thick * 0.95, thick * 0.9)); if (ph > thick * 2.5) add.push(bit(px, ya + ph * 0.5, pz, nx, yb + nh * 0.5, nz, thick)); px = nx; pz = nz; ph = nh; }
    for (let i = 0; i < holes; i++) { const t = (i + 0.5 + r.range(-0.12, 0.12)) / holes, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, y = Math.max(ground(x - uz * 3, z + ux * 3), ground(x + uz * 3, z - ux * 3), ground(x, z)) + 1.5, L = thick * 2.6 + 1.5; cut.push(bit(x - uz * L, y + 0.2, z + ux * L, x + uz * L, y + 0.2, z - ux * L, 1.75)); ways.push({ x, y, z }); }
    put(kind, (x0 + x1) / 2, (z0 + z1) / 2, l / 2 + thick, add, cut);
  };
  /** A lump the size of a house with somebody at home. */
  const den = (x: number, z: number, a: number): ReefPlan['den'] => {
    const [cx, cz] = dir(a), g = ground(x, z), at = (u: number, v: number, y: number): [number, number, number] => [x + cx * u - cz * v, y, z + cz * u + cx * v], yg = Math.max(ground(x + cx * 9, z + cz * 9), g), y = yg + 1.9, m0 = at(9.5, 0, y), m1 = at(2, 0, y + 0.2);
    const add = [bit(...at(-3.4, 0, g + 1), ...at(3.6, 0, g + 1), 5.8, 5), bit(...at(-2, 2.2, g + 3.4), ...at(2.4, -1.6, g + 3), 4.2, 3.6), lump(...at(6.2, 3.4, g + 0.8), 3), lump(...at(6, -3.6, g + 0.6), 2.8)];
    const cut = [bit(...m0, ...m1, 1.75, 1.7), bit(...at(1.6, 0, y + 0.4), ...at(-3.6, 0, y + 0.3), 2.6, 2.7), bit(...at(-3.4, 0.4, y + 1), ...at(-4.4, 0.8, y + 9), 1.25, 1.3)];
    put('den', x, z, 9.5, add, cut, 0.34); const P = (q: [number, number, number]): P3 => ({ x: q[0], y: q[1], z: q[2] });
    ways.push(P(at(0, 0, y))); return { mouth: P(at(7.2, 0, y)), out: { x: cx, y: 0, z: cz }, inside: P(at(-0.4, 0, y)), hoard: P(at(-4.3, 0, y - 1.6)), vent: P(at(-4.2, 0.7, y + 5.4)) };
  };

  const free = (x: number, z: number, R: number) => heads.every((h) => Math.hypot(h.x - x, h.z - z) > h.r + R), spot = (R: number, d0: number, d1: number, tries = 60): [number, number] | null => { for (let i = 0; i < tries; i++) { const a = r.range(0, 6.28), d = d0 + (d1 - d0) * Math.sqrt(r.next()), x = Math.cos(a) * d, z = Math.sin(a) * d; if (free(x, z, R)) return [x, z]; } return null; };
  let D: ReefPlan['den'];
  if (shape === 'canyon') {
    // Two backs with a street between them, bridged.
    const w = r.range(6.5, 8.5), bend = r.range(-4, 4);
    for (const s of [-1, 1]) for (const [a, b] of [[-36, -13], [-10, 11], [14, 37]] as const) wall(s * w * 1.35 + bend * Math.cos(a * 0.06) + s * 1.5, a, s * w * 1.35 + bend * Math.cos(b * 0.06) + s * 1.5, b, r.range(6, 9.5), 2.5, a === -10 ? 2 : 1);
    arch(bend * 0.8, -11.5, 0.08, 1.22); arch(bend * 0.55, 12.5, -0.08, 1.3);
    D = den(r.pick([-1, 1]) * 27, r.range(-10, 10), r.range(0, 6.28));
  } else if (shape === 'ring') {
    const n = 6, R = r.range(23, 27), a0 = r.range(0, 6.28);
    for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.283, b = a + 0.72, q = a + 0.875; wall(Math.cos(a) * R, Math.sin(a) * R, Math.cos(b) * R, Math.sin(b) * R, r.range(5.5, 9), 2.4, 1); if (i % 2) arch(Math.cos(q) * R, Math.sin(q) * R, q + 1.57, 0.95); }
    tower(0, 0, 1.15); D = den(...(() => { const a = a0 + 0.875 + 1.047 * 2; return [Math.cos(a) * (R + 18), Math.sin(a) * (R + 18), a + 3.1] as const; })());
  } else {
    arch(0, 0, r.range(0, 3.1), 1.45); D = den(...(() => { const a = r.range(0, 6.28); return [Math.cos(a) * 25, Math.sin(a) * 25, a + r.pick([2.2, 3.1, 4])] as const; })());
    for (let i = 0; i < 3; i++) { const q = spot(8.5, 12, 34); if (q) { const a = r.range(0, 6.28), [cx, cz] = dir(a); wall(q[0] - cx * 6.5, q[1] - cz * 6.5, q[0] + cx * 6.5, q[1] + cz * 6.5, r.range(5.5, 9), 2.7, 1, 'tunnel'); } }
    for (let i = 0; i < 2; i++) { const q = spot(8, 14, 38); if (q) arch(q[0], q[1], r.range(0, 3.1), r.range(0.85, 1.1)); }
  }
  for (let i = 0; i < (shape === 'city' ? 7 : 4); i++) { const k = r.range(0.75, 1.15), q = spot(4.6 * k + 1.6, 10, 46); if (q) tower(q[0], q[1], k); }
  for (let i = 0; i < 6; i++) { const k = r.range(0.55, 1), q = spot(4.4 * k + 1.2, 8, 50); if (q) table(q[0], q[1], k); }

  const flat = (R: number, d0: number, d1: number) => { const q = spot(R, d0, d1, 160) ?? spot(R * 0.5, d0, 54, 200) ?? [d1, 0] as [number, number]; return { x: q[0], y: ground(q[0], q[1]), z: q[1] }; }, busy: { x: number; z: number }[] = [], apart = (R: number, d0: number, d1: number, gap: number) => { for (let i = 0; i < 40; i++) { const q = flat(R, d0, d1); if (busy.every((b) => Math.hypot(b.x - q.x, b.z - q.z) > gap)) { busy.push(q); return q; } } const q = flat(R, d0, 52); busy.push(q); return q; };
  const anchor = { ...apart(3.4, 12, 44, 8), r: r.range(0, 6.28) }, turn = anchor.r + 1.2, box = { x: anchor.x + Math.cos(turn) * 3.1, z: anchor.z + Math.sin(turn) * 3.1, y: 0, r: r.range(0, 6.28) }; box.y = ground(box.x, box.z); busy.push(box);
  const clams: Clam[] = Array.from({ length: 5 + o.tier }, (_, i) => ({ ...apart(1.3, 6, 44, 4.5), r: r.range(0, 6.28), size: i < 2 ? r.range(1.15, 1.5) : r.range(0.75, 1.1), black: i < o.tier - 1 }));
  const eggs = Array.from({ length: 2 + o.tier }, () => ({ ...apart(1.1, 8, 46, 4), s: r.range(0.8, 1.25) })), cl = apart(3.6, 8, 40, 7), cleaner = { ...cl, r: r.range(1.3, 1.7) };
  S.ball({ x: cl.x, y: cl.y + cleaner.r * 0.35, z: cl.z }, cleaner.r);
  for (const c of clams) S.ball({ x: c.x, y: c.y + 0.1 * c.size, z: c.z }, 0.5 * c.size);
  const gardens = Array.from({ length: 9 }, () => { const q = flat(1.5, 4, 50); return { x: q.x, z: q.z, r: r.range(4, 8) }; });
  return { shape, heads, solids: S, clams, anchor, box, eggs, cleaner, den: D, ways, gardens };
}
