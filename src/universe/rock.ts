import type { Far, Lump, P3 } from './bulk';

/** Rock that grew or was worn: round lumps melted together, with holes taken out of them. The mesh and the feet are both asked the same question, so they agree. */
export interface Bit { a: P3; b: P3; r: number; r2: number; /** Squashed flat, for shelves: metres of height for each metre across. */ flat: number }
export const bit = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, r2 = r, flat = 1): Bit => ({ a: { x: ax, y: ay, z: az }, b: { x: bx, y: by, z: bz }, r, r2, flat });
export const lump = (x: number, y: number, z: number, r: number, flat = 1) => bit(x, y, z, x, y, z, r, r, flat);

export function toBit(q: Bit, x: number, y: number, z: number): number {
  const f = 1 / q.flat, ux = q.b.x - q.a.x, uy = (q.b.y - q.a.y) * f, uz = q.b.z - q.a.z, px = x - q.a.x, py = (y - q.a.y) * f, pz = z - q.a.z, l = ux * ux + uy * uy + uz * uz, t = l > 1e-6 ? Math.max(0, Math.min(1, (px * ux + py * uy + pz * uz) / l)) : 0;
  const d = Math.hypot(px - ux * t, py - uy * t, pz - uz * t) - q.r - (q.r2 - q.r) * t;
  // Squashing shortens distances up and down: never claim more room than there is.
  return q.flat < 1 ? d * (0.45 + 0.55 * q.flat) : d;
}
export const melt = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** Lumps the size of a fist to the size of a car. Cheap, and the same every time. */
export const knobs = (x: number, y: number, z: number, s: number) => 0.5 * Math.sin(x * 0.9 + s) * Math.sin(y * 1.1 + s * 2) * Math.sin(z * 0.95 - s) + 0.28 * Math.sin(x * 2.3 + z * 0.7 + s) * Math.sin(y * 2.1 - x * 0.4) * Math.sin(z * 2.5 + s) + 0.12 * Math.sin(x * 5.1 + y * 1.3) * Math.sin(y * 4.7 + z) * Math.sin(z * 5.3 - s);

export class Rock {
  x0 = 1e9; y0 = 1e9; z0 = 1e9; x1 = -1e9; y1 = -1e9; z1 = -1e9;
  constructor(readonly add: readonly Bit[], readonly cut: readonly Bit[], readonly rough = 0.4, readonly seed = 0, private soft = 1.3) {
    for (const q of add) for (const p of [q.a, q.b]) { const r = Math.max(q.r, q.r2) + rough + 0.3, h = r * Math.max(q.flat, 0.4); this.x0 = Math.min(this.x0, p.x - r); this.x1 = Math.max(this.x1, p.x + r); this.y0 = Math.min(this.y0, p.y - h); this.y1 = Math.max(this.y1, p.y + h); this.z0 = Math.min(this.z0, p.z - r); this.z1 = Math.max(this.z1, p.z + r); }
  }
  /** Distance to it, patch metres; negative inside. */
  readonly d: Far = (x, y, z) => {
    const off = Math.max(this.x0 - x, x - this.x1, this.y0 - y, y - this.y1, this.z0 - z, z - this.z1);
    if (off > 2.5) return off;
    let d = 1e9; for (const q of this.add) d = melt(d, toBit(q, x, y, z), this.soft);
    d += this.rough * knobs(x, y, z, this.seed) * 0.9;
    // Ways through are worn smoother than the rest, and kept as wide as they were drawn.
    for (const q of this.cut) { const c = -toBit(q, x, y, z); if (c > d - 0.7) d = -melt(-d, -c, 0.7); }
    return d * 0.86;
  };
  get lump(): Lump { return { d: this.d, x0: this.x0, y0: this.y0, z0: this.z0, x1: this.x1, y1: this.y1, z1: this.z1 }; }
}
