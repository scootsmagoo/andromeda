import * as THREE from 'three';

/** Stone to walk on, under and into: boxes, ramps and drums in a patch's own metres, +Y up. Knows nothing of the ground they stand on. */

export interface Solid {
  /** Upright drum instead of a box: `hw` is its radius. */
  round?: boolean;
  x: number; z: number; /** Turn about up, as `rotation.y`. */ r: number;
  hw: number; hd: number; y0: number; y1: number;
  /** For ramps: how much the top rises per metre along its own +Z. `y1` is the top at the middle. */
  g: number;
  /** Doors and the like: not there while true. */
  off?: boolean;
  c: number; s: number; stamp: number;
}
/** How high a step feet will take, and how much of a body is in the way of things that hang. */
export const STEP = 0.6, CHEST = 1.0;
const CELL = 4, SPAN = 64, key = (i: number, j: number) => (i + SPAN) * SPAN * 2 + j + SPAN;

export class Masonry {
  readonly solids: Solid[] = [];
  private grid = new Map<number, Solid[]>();
  private tick = 0;
  /** Metres from the middle beyond which there is nothing. */
  reach = 0;

  add(o: { x: number; z: number; r?: number; hw: number; hd?: number; y0: number; y1: number; g?: number; round?: boolean }): Solid {
    const r = o.r ?? 0, s: Solid = { round: o.round, x: o.x, z: o.z, r, hw: o.hw, hd: o.hd ?? o.hw, y0: o.y0, y1: o.y1, g: o.g ?? 0, c: Math.cos(r), s: Math.sin(r), stamp: 0 };
    const ex = s.round ? s.hw : Math.abs(s.c) * s.hw + Math.abs(s.s) * s.hd, ez = s.round ? s.hw : Math.abs(s.s) * s.hw + Math.abs(s.c) * s.hd, m = 1.4;
    for (let i = Math.floor((s.x - ex - m) / CELL); i <= Math.floor((s.x + ex + m) / CELL); i++) for (let j = Math.floor((s.z - ez - m) / CELL); j <= Math.floor((s.z + ez + m) / CELL); j++) {
      const k = key(i, j), l = this.grid.get(k);
      if (l) l.push(s); else this.grid.set(k, [s]);
    }
    this.reach = Math.max(this.reach, Math.hypot(s.x, s.z) + Math.hypot(ex, ez));
    this.solids.push(s);
    return s;
  }
  private at(x: number, z: number): readonly Solid[] { return this.grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? NONE; }

  /** Highest top at or just above `y`, or -Infinity. */
  floor(x: number, y: number, z: number, step = STEP): number {
    let best = -Infinity;
    for (const q of this.at(x, z)) {
      if (q.off) continue;
      const t = over(q, x, z);
      if (t > best && t < y + step) best = t;
    }
    return best;
  }
  /** Underside of whatever is overhead, or Infinity. */
  ceiling(x: number, y: number, z: number): number {
    let best = Infinity;
    for (const q of this.at(x, z)) if (!q.off && q.y0 >= y + CHEST && q.y0 < best && over(q, x, z) > -Infinity) best = q.y0;
    return best;
  }
  blocked(x: number, y: number, z: number, m = 0.1): boolean {
    for (const q of this.at(x, z)) {
      if (q.off || y < q.y0 - m) continue;
      const a = x - q.x, b = z - q.z;
      if (q.round) { if (a * a + b * b < (q.hw + m) ** 2 && y < q.y1 + m) return true; continue; }
      const u = a * q.c - b * q.s, v = a * q.s + b * q.c;
      if (Math.abs(u) < q.hw + m && Math.abs(v) < q.hd + m && y < q.y1 + q.g * v + m) return true;
    }
    return false;
  }
  /** Pushes somebody `r` wide out of whatever is too high to step on. True if anything was. */
  collide(p: THREE.Vector3, r: number): boolean {
    let any = false;
    for (let pass = 0; pass < 2; pass++) {
      let hit = false;
      for (const q of this.at(p.x, p.z)) {
        if (q.off || q.y0 > p.y + CHEST) continue;
        const a = p.x - q.x, b = p.z - q.z;
        if (q.round) {
          const d = Math.hypot(a, b), w = q.hw + r;
          if (d >= w || q.y1 < p.y + STEP) continue;
          const k = d > 1e-4 ? w / d : 0;
          p.x = q.x + (k ? a * k : w); p.z = q.z + b * k; hit = true;
          continue;
        }
        let u = a * q.c - b * q.s, v = a * q.s + b * q.c;
        const cu = Math.max(-q.hw, Math.min(q.hw, u)), cv = Math.max(-q.hd, Math.min(q.hd, v)), du = u - cu, dv = v - cv, d2 = du * du + dv * dv;
        if (d2 >= r * r || q.y1 + q.g * cv < p.y + STEP) continue;
        if (d2 > 1e-8) { const k = r / Math.sqrt(d2); u = cu + du * k; v = cv + dv * k; }
        else {
          // Inside: out by the nearest side, but never out of the top of a ramp.
          const l = u + q.hw, m = q.hw - u, n = v + q.hd, f = q.hd - v, e = Math.min(l, m, n, f);
          if (e === l) u = -q.hw - r; else if (e === m) u = q.hw + r; else if (e === n) v = -q.hd - r; else v = q.hd + r;
        }
        p.x = q.x + u * q.c + v * q.s; p.z = q.z - u * q.s + v * q.c; hit = true;
      }
      if (!hit) break;
      any = true;
    }
    return any;
  }
  /** First stone along a unit vector. */
  ray(from: THREE.Vector3, dir: THREE.Vector3, max: number): { d: number; normal: THREE.Vector3 } | null {
    const t = ++this.tick;
    let best = max, hit: Solid | null = null, face = 0;
    const test = (q: Solid) => {
      if (q.off || q.stamp === t) return;
      q.stamp = t;
      const d = cast(q, from, dir, best);
      if (d !== null && d < best) { best = d; hit = q; face = side; }
    };
    // Cell by cell along the way, so that a long shot asks about few stones.
    let i = Math.floor(from.x / CELL), j = Math.floor(from.z / CELL);
    const si = Math.sign(dir.x), sj = Math.sign(dir.z), di = si ? CELL / Math.abs(dir.x) : Infinity, dj = sj ? CELL / Math.abs(dir.z) : Infinity;
    let ti = si ? ((i + (si > 0 ? 1 : 0)) * CELL - from.x) / dir.x : Infinity, tj = sj ? ((j + (sj > 0 ? 1 : 0)) * CELL - from.z) / dir.z : Infinity, at = 0;
    for (let n = 0; n < 120 && at < best; n++) {
      const l = this.grid.get(key(i, j));
      if (l) for (const q of l) test(q);
      if (ti === Infinity && tj === Infinity) break;
      if (ti < tj) { at = ti; ti += di; i += si; } else { at = tj; tj += dj; j += sj; }
    }
    if (!hit) return null;
    const q = hit as Solid, n = new THREE.Vector3();
    if (q.round) { if (face < 2) n.set(from.x + dir.x * best - q.x, 0, from.z + dir.z * best - q.z).normalize(); else n.set(0, face === 2 ? -1 : 1, 0); }
    else {
      const u = face === 0 ? -1 : face === 1 ? 1 : 0, v = face === 2 ? -1 : face === 3 ? 1 : face === 5 ? -q.g : 0;
      n.set(u * q.c + v * q.s, face === 4 ? -1 : face === 5 ? 1 : 0, -u * q.s + v * q.c).normalize();
    }
    return { d: best, normal: n };
  }
}
const NONE: readonly Solid[] = [];
let side = 0;
/** Top of a solid over a point, or -Infinity if it is not over it. */
function over(q: Solid, x: number, z: number): number {
  const a = x - q.x, b = z - q.z;
  if (q.round) return a * a + b * b <= q.hw * q.hw ? q.y1 : -Infinity;
  const u = a * q.c - b * q.s, v = a * q.s + b * q.c;
  return Math.abs(u) <= q.hw && Math.abs(v) <= q.hd ? q.y1 + q.g * v : -Infinity;
}
/** Where a line first enters a solid. Null from inside it, as from outside it altogether. */
function cast(q: Solid, o: THREE.Vector3, d: THREE.Vector3, max: number): number | null {
  const a = o.x - q.x, b = o.z - q.z;
  let t0 = 0, t1 = max, f = -1;
  // Six half-spaces: n·p <= k.
  const clip = (at: number, go: number, i: number) => {
    if (Math.abs(go) < 1e-9) return at <= 0;
    const t = -at / go;
    if (go < 0) { if (t > t0) { t0 = t; f = i; } } else if (t < t1) t1 = t;
    return t0 <= t1;
  };
  if (q.round) {
    const A = d.x * d.x + d.z * d.z, B = a * d.x + b * d.z, C = a * a + b * b - q.hw * q.hw;
    if (A < 1e-9) { if (C > 0) return null; } else { const D = B * B - A * C; if (D < 0) return null; const s = Math.sqrt(D), n = (-B - s) / A; if (n > t0) { t0 = n; f = 0; } t1 = Math.min(t1, (-B + s) / A); if (t0 > t1) return null; }
    if (!clip(q.y0 - o.y, -d.y, 2) || !clip(o.y - q.y1, d.y, 3)) return null;
  } else {
    const u = a * q.c - b * q.s, v = a * q.s + b * q.c, du = d.x * q.c - d.z * q.s, dv = d.x * q.s + d.z * q.c;
    if (!clip(-u - q.hw, -du, 0) || !clip(u - q.hw, du, 1) || !clip(-v - q.hd, -dv, 2) || !clip(v - q.hd, dv, 3) || !clip(q.y0 - o.y, -d.y, 4) || !clip(o.y - q.y1 - q.g * v, d.y - q.g * dv, 5)) return null;
  }
  if (f < 0) return null;
  side = f;
  return t0;
}
