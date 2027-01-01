import type { Rgb } from '../../core/math';
import { TAU } from '../../core/math';
import type { Rng } from '../../core/rng';
import type { Works } from '../strange/office-kit';

/** Everything that grows on the green. Leaves are little diamonds, each lit as the whole crown would be just there, so that a tree is soft and not a pile of stones. Drawn from the front only. */
export class Growth {
  constructor(private k: Works, private g: Rng) { k.ink('plaster', [0, 0, 0]); this.kind = (k as unknown as { kind: number }).kind; }
  private kind: number;
  private v(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: Rgb, s: number) { const k = this.k; k.p.push(x, y, z); k.n.push(nx, ny, nz); k.c.push(c[0] * s, c[1] * s, c[2] * s); k.k.push(this.kind); }
  /** One leaf, or a spray of them: where, which way it faces, what light it takes, how big, and how bright. */
  leaf(x: number, y: number, z: number, n: readonly [number, number, number], lit: readonly [number, number, number], r: number, c: Rgb, s = 1, slim = 0.55) {
    const g = this.g, w = g.next() * TAU; let [fx, fy, fz] = n; fx += (g.next() - 0.5) * 0.9; fy += (g.next() - 0.5) * 0.9; fz += (g.next() - 0.5) * 0.9; let l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
    // Two ways across it, whichever way it faces.
    const flat = Math.abs(fy) > 0.9; let ax = flat ? 0 : fz, ay = flat ? -fz : 0, az = flat ? fy : -fx; l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l; const bx = fy * az - fz * ay, by = fz * ax - fx * az, bz = fx * ay - fy * ax, C = Math.cos(w), S = Math.sin(w), ux = ax * C + bx * S, uy = ay * C + by * S, uz = az * C + bz * S, vx = bx * C - ax * S, vy = by * C - ay * S, vz = bz * C - az * S, q = r * slim, o = this.k.count, [lx, ly, lz] = lit;
    this.v(x - ux * r, y - uy * r, z - uz * r, lx, ly, lz, c, s * 0.78); this.v(x + vx * q, y + vy * q, z + vz * q, lx, ly, lz, c, s); this.v(x + ux * r, y + uy * r, z + uz * r, lx, ly, lz, c, s * 1.16); this.v(x - vx * q, y - vy * q, z - vz * q, lx, ly, lz, c, s); this.k.i.push(o, o + 3, o + 2, o, o + 2, o + 1);
  }
  /** A round of leaves: middle, size, how many; `mid` is the middle of the whole crown. */
  clump(x: number, y: number, z: number, r: number, sq: number, n: number, size: number, c: Rgb, c2: Rgb, mid: readonly [number, number, number], others: readonly (readonly [number, number, number, number])[] = [], mix = 0.2) {
    const g = this.g; for (let i = 0; i < n; i++) {
      const u = g.next() * 2 - 1, w = g.next() * TAU, h = Math.sqrt(1 - u * u), nx = Math.cos(w) * h, nz = Math.sin(w) * h, q = r * g.range(0.9, 1.1), px = x + nx * q, py = y + u * q * sq, pz = z + nz * q; if (py < 0.08 || others.some((o) => o[3] !== r && Math.hypot(px - o[0], (py - o[1]) / sq, pz - o[2]) < o[3] * 0.82)) continue;
      let lx = nx * 0.6 + (px - mid[0]) * 0.12, ly = u * 0.6 + 0.35 + (py - mid[1]) * 0.1, lz = nz * 0.6 + (pz - mid[2]) * 0.12; const l = Math.hypot(lx, ly, lz) || 1; lx /= l; ly /= l; lz /= l; this.leaf(px, py, pz, [nx, u, nz], [lx, ly, lz], size * g.range(0.7, 1.3), g.next() < mix ? c2 : c, (0.72 + 0.34 * u) * g.range(0.8, 1.22));
    }
  }
  /** A tree: trunk and boughs in `wood`, a dark heart to it, and leaves all over. */
  tree(wood: Works, x: number, z: number, h: number, c: Rgb, c2: Rgb, n: number, mix = 0.2) {
    const g = this.g, top = h * 0.66, B: [number, number, number, number][] = [[x, top + h * 0.1, z, h * 0.25]]; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + g.range(-0.3, 0.3), d = h * g.range(0.2, 0.29); B.push([x + Math.cos(a) * d, top + h * (i % 2 ? -0.08 : 0.07) + g.range(-0.4, 0.4), z + Math.sin(a) * d, h * g.range(0.14, 0.19)]); }
    wood.ink('wood', [0.17, 0.11, 0.07]); wood.at(x, 0, z, () => wood.lathe([[h * 0.085, 0], [h * 0.05, h * 0.04], [h * 0.038, h * 0.2], [h * 0.033, h * 0.5]], 12)); for (const b of B) wood.rod([x, h * 0.4, z], [b[0], b[1], b[2]], h * 0.018, h * 0.008, 6);
    wood.ink('plaster', [c[0] * 0.34, c[1] * 0.34, c[2] * 0.34]); for (const b of B) wood.ball(b[0], b[1], b[2], b[3] * 0.9, 12, 0.86); const all = B.reduce((s, b) => s + b[3] * b[3], 0); for (const b of B) this.clump(b[0], b[1], b[2], b[3], 0.86, Math.round((n * b[3] * b[3]) / all), h * 0.026, c, c2, [x, top, z], B, mix);
  }
  /** A blade or three, standing up. Seen from either side. */
  tuft(x: number, z: number, h: number, c: Rgb, n = 2, wide = 0.028) { const g = this.g; for (let i = 0; i < n; i++) { const w = g.next() * TAU, X = Math.cos(w) * wide, Z = Math.sin(w) * wide, px = x + (g.next() - 0.5) * 0.16, pz = z + (g.next() - 0.5) * 0.16, t = h * g.range(0.7, 1.25), o = this.k.count; this.v(px - X, 0, pz - Z, 0, 1, 0, c, 0.8); this.v(px + X, 0, pz + Z, 0, 1, 0, c, 0.8); this.v(px + (g.next() - 0.5) * h * 0.9, t, pz + (g.next() - 0.5) * h * 0.9, 0, 1, 0, c, 1.85); this.k.i.push(o, o + 1, o + 2, o, o + 2, o + 1); } }
  /** A flower on a stalk. */
  bloom(x: number, z: number, h: number, r: number, c: Rgb) { this.tuft(x, z, h, [0.06, 0.12, 0.025], 1, 0.012); for (let i = 0; i < 2; i++) this.leaf(x, h + i * 0.012, z, [0, 1, 0], [0, 1, 0], r, c, 1 - i * 0.05, 0.9); }
}
