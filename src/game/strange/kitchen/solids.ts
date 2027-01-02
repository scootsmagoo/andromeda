/** What there is to stand on, bump into and hide under. Everything is upright: a box turned about y, or a round thing. Any units, so long as they are all the same. */
export interface Solid {
  x: number; z: number; y0: number; y1: number;
  /** Round ones: outside, and the hole down the middle if there is one. */ r?: number; hole?: number;
  /** Boxes: half across and half along, and how they are turned. */ w?: number; l?: number; c?: number; s?: number;
  /** For tops that are not flat: how high at a point, or -Infinity off the edge of it. */ top?: (x: number, z: number) => number;
  /** Can be stood on but never bumped into: rugs, letters, spilt honey. */ thin?: boolean;
  /** Taken away: pushed off, eaten, moved. */ gone?: boolean;
  /** So that somebody can ask what they are standing on. */ tag?: string;
}
type P = { x: number; y: number; z: number };
const CELL = 14, FAR = -1e4;

export class Solids {
  readonly all: Solid[] = [];
  private big: Solid[] = []; private map = new Map<number, Solid[]>();
  /** How high a step feet will take without being asked, and how tall whoever is taking it is. */
  constructor(readonly step = 0.78, readonly tall = 1.75) {}
  private key(i: number, j: number) { return (i + 512) * 1024 + j + 512; }
  /** `loose` for what gets moved about: it is looked at wherever it is. */
  add(s: Solid, loose = false): Solid {
    this.all.push(s); if (loose) { this.big.push(s); return s; } const R = s.r ?? Math.hypot(s.w!, s.l!), a = Math.floor((s.x - R) / CELL), b = Math.floor((s.x + R) / CELL), c = Math.floor((s.z - R) / CELL), d = Math.floor((s.z + R) / CELL);
    if ((b - a + 1) * (d - c + 1) > 40) this.big.push(s);
    else for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const k = this.key(i, j), l = this.map.get(k); if (l) l.push(s); else this.map.set(k, [s]); }
    return s;
  }
  private *at(x: number, z: number): Generator<Solid> { for (const s of this.big) if (!s.gone) yield s; const l = this.map.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL))); if (l) for (const s of l) if (!s.gone) yield s; }
  private over(s: Solid, x: number, z: number): boolean {
    const dx = x - s.x, dz = z - s.z;
    if (s.r !== undefined) { const q = dx * dx + dz * dz; return q < s.r * s.r && !(s.hole && q < s.hole * s.hole); }
    const c = s.c ?? 1, n = s.s ?? 0; return Math.abs(dx * c - dz * n) < s.w! && Math.abs(dx * n + dz * c) < s.l!;
  }
  private topOf(s: Solid, x: number, z: number) { return s.top ? s.top(x, z) : s.y1; }
  /** The highest thing feet at `p` could be on. */
  floor(p: P): number { let h = FAR; for (const s of this.at(p.x, p.z)) if (s.y0 < p.y + this.step && this.over(s, p.x, p.z)) { const t = this.topOf(s, p.x, p.z); if (t > h && t <= p.y + this.step) h = t; } return h; }
  /** What that is. */
  under(p: P): Solid | null { let h = FAR, o: Solid | null = null; for (const s of this.at(p.x, p.z)) if (this.over(s, p.x, p.z)) { const t = this.topOf(s, p.x, p.z); if (t > h && t <= p.y + this.step) { h = t; o = s; } } return o; }
  ceiling(p: P): number { let h = Infinity; for (const s of this.at(p.x, p.z)) if (!s.thin && s.y0 > p.y + 0.9 && s.y0 < h && this.over(s, p.x, p.z)) h = s.y0; return h; }
  inside(p: P): boolean { for (const s of this.at(p.x, p.z)) if (!s.thin && p.y > s.y0 && p.y < s.y1 && this.over(s, p.x, p.z) && p.y < this.topOf(s, p.x, p.z)) return true; return false; }
  collide(p: P, r: number) {
    for (const s of this.at(p.x, p.z)) {
      if (s.thin || s.y0 > p.y + this.tall || s.y1 < p.y + this.step) continue;
      const dx = p.x - s.x, dz = p.z - s.z;
      if (s.r !== undefined) {
        const d = Math.hypot(dx, dz); if (d > s.r + r || d < 1e-6) continue; if (s.top && s.top(p.x - (dx / d) * r, p.z - (dz / d) * r) < p.y + this.step) continue;
        let to = s.r + r; if (s.hole && d < (s.hole + s.r) / 2) { to = s.hole - r; if (d < to) continue; }
        p.x = s.x + (dx / d) * to; p.z = s.z + (dz / d) * to; continue;
      }
      const c = s.c ?? 1, n = s.s ?? 0, u = dx * c - dz * n, v = dx * n + dz * c, W = s.w!, L = s.l!, cu = Math.max(-W, Math.min(W, u)), cv = Math.max(-L, Math.min(L, v)), eu = u - cu, ev = v - cv, e = Math.hypot(eu, ev);
      if (e >= r) continue; if (s.top && s.top(p.x, p.z) < p.y + this.step) continue;
      let nu = u, nv = v;
      if (e > 1e-6) { nu = cu + (eu / e) * r; nv = cv + (ev / e) * r; } else if (W - Math.abs(u) < L - Math.abs(v)) nu = Math.sign(u || 1) * (W + r); else nv = Math.sign(v || 1) * (L + r);
      p.x = s.x + nu * c + nv * n; p.z = s.z - nu * n + nv * c;
    }
  }
  /** Whether anything solid is on the straight line between two points, looked for every `every` units. */
  between(a: P, b: P, every = 1.2): boolean { const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), n = Math.ceil(d / every), q = { x: 0, y: 0, z: 0 }; for (let i = 1; i < n; i++) { const t = i / n; q.x = a.x + (b.x - a.x) * t; q.y = a.y + (b.y - a.y) * t; q.z = a.z + (b.z - a.z) * t; if (this.inside(q)) return true; } return false; }
}
