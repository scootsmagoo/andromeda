import * as THREE from 'three';
import { clamp } from '../core/math';

/** An upright box. `see` stops eyes, `hit` stops shots; everything stops feet. */
export interface Solid { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; see: boolean; hit: boolean; off?: boolean; /** Part of a door, which baked light ignores. */ leaf?: boolean }
export interface Hit { d: number; normal: THREE.Vector3 }

/** Highest thing a foot will step onto without jumping, and headroom a body needs. */
export const STEP = 0.42, TALL = 1.75;
const CELL = 2, FAR = 1e9;

/** Everything solid aboard one ship, sorted into two-metre squares. */
export class Solids {
  readonly all: Solid[] = [];
  private cells: number[][] = [];
  private ox = 0;
  private oz = 0;
  private nx = 0;
  private nz = 0;
  private mark = new Int32Array(0);
  private turn = 0;

  add(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, see = true, hit = true): Solid {
    const s = { x0, x1, y0, y1, z0, z1, see, hit };
    this.all.push(s);
    return s;
  }
  /** Call once everything is in place. Boxes may shrink afterwards, not grow. */
  sort() {
    let x0 = FAR, x1 = -FAR, z0 = FAR, z1 = -FAR;
    for (const s of this.all) { x0 = Math.min(x0, s.x0); x1 = Math.max(x1, s.x1); z0 = Math.min(z0, s.z0); z1 = Math.max(z1, s.z1); }
    this.ox = x0 - 0.01; this.oz = z0 - 0.01;
    this.nx = Math.floor((x1 - this.ox) / CELL) + 1; this.nz = Math.floor((z1 - this.oz) / CELL) + 1;
    this.cells = Array.from({ length: this.nx * this.nz }, () => []);
    this.mark = new Int32Array(this.all.length);
    this.all.forEach((s, i) => {
      for (let a = this.cx(s.x0); a <= this.cx(s.x1); a++) for (let b = this.cz(s.z0); b <= this.cz(s.z1); b++) this.cells[b * this.nx + a]!.push(i);
    });
  }
  private cx(x: number) { return clamp(Math.floor((x - this.ox) / CELL), 0, this.nx - 1); }
  private cz(z: number) { return clamp(Math.floor((z - this.oz) / CELL), 0, this.nz - 1); }

  /** Top of whatever a foot at `y` would rest on, or null over nothing. */
  floor(x: number, y: number, z: number): number | null {
    if (x < this.ox || z < this.oz || x > this.ox + this.nx * CELL || z > this.oz + this.nz * CELL) return null;
    let h = -Infinity;
    for (const i of this.cells[this.cz(z) * this.nx + this.cx(x)]!) {
      const s = this.all[i]!;
      if (s.y1 > h && s.y1 <= y + STEP && !s.off && x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1) h = s.y1;
    }
    return h === -Infinity ? null : h;
  }
  /** Underside of the lowest thing over a head standing at `y`, or Infinity. */
  ceiling(x: number, y: number, z: number): number {
    if (x < this.ox || z < this.oz || x > this.ox + this.nx * CELL || z > this.oz + this.nz * CELL) return Infinity;
    let h = Infinity;
    for (const i of this.cells[this.cz(z) * this.nx + this.cx(x)]!) {
      const s = this.all[i]!;
      if (s.y0 < h && s.y0 >= y + 1 && !s.off && x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1) h = s.y0;
    }
    return h;
  }
  /** Pushes an upright body out of everything it cannot step over or duck under. */
  collide(p: THREE.Vector3, r: number) {
    for (let k = 0; k < 3; k++) {
      let moved = false;
      this.turn++;
      for (let b = this.cz(p.z - r); b <= this.cz(p.z + r); b++) for (let a = this.cx(p.x - r); a <= this.cx(p.x + r); a++) for (const i of this.cells[b * this.nx + a]!) {
        if (this.mark[i] === this.turn) continue;
        this.mark[i] = this.turn;
        const s = this.all[i]!;
        if (s.off || s.x0 > p.x + r || s.x1 < p.x - r || s.z0 > p.z + r || s.z1 < p.z - r || s.y1 <= p.y + STEP || s.y0 > p.y + TALL) continue;
        const cx = clamp(p.x, s.x0, s.x1), cz = clamp(p.z, s.z0, s.z1), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        moved = true;
        if (d2 > 1e-8) { const q = r / Math.sqrt(d2); p.x = cx + dx * q; p.z = cz + dz * q; }
        else {
          const w = p.x - s.x0, e = s.x1 - p.x, n = p.z - s.z0, o = s.z1 - p.z, m = Math.min(w, e, n, o);
          if (m === w) p.x = s.x0 - r; else if (m === e) p.x = s.x1 + r; else if (m === n) p.z = s.z0 - r; else p.z = s.z1 + r;
        }
      }
      if (!moved) return;
    }
  }
  /** Whether a body stands clear here. */
  free(x: number, y: number, z: number, r: number): boolean {
    probe.set(x, y, z);
    this.collide(probe, r);
    return Math.abs(probe.x - x) + Math.abs(probe.z - z) < 1e-6;
  }

  private ax = 0;
  /** Distance along a ray to the first solid that `see`s or `hit`s, up to `max`. Boxes the ray starts in do not count. */
  private cast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, eyes: boolean, any: boolean, ends: boolean, bake = false): number {
    const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12), sx = dx >= 0 ? 1 : -1, sz = dz >= 0 ? 1 : -1;
    // Into the grid first, if it starts outside.
    const wx = this.ox + this.nx * CELL, wz = this.oz + this.nz * CELL;
    const tx0 = (this.ox - ox) * ix, tx1 = (wx - ox) * ix, tz0 = (this.oz - oz) * iz, tz1 = (wz - oz) * iz;
    const tin = Math.max(0, Math.min(tx0, tx1), Math.min(tz0, tz1)), out = Math.min(max, Math.max(tx0, tx1), Math.max(tz0, tz1));
    if (tin > out) return Infinity;
    let a = this.cx(ox + dx * tin), b = this.cz(oz + dz * tin), best = Infinity;
    let nxT = (this.ox + (a + (sx > 0 ? 1 : 0)) * CELL - ox) * ix, nzT = (this.oz + (b + (sz > 0 ? 1 : 0)) * CELL - oz) * iz;
    const stepX = Math.abs(CELL * ix), stepZ = Math.abs(CELL * iz), turn = ++this.turn;
    for (;;) {
      for (const i of this.cells[b * this.nx + a]!) {
        if (this.mark[i] === turn) continue;
        this.mark[i] = turn;
        const s = this.all[i]!;
        if (s.off || (bake && s.leaf) || !(eyes ? s.see : s.hit)) continue;
        const x0 = (s.x0 - ox) * ix, x1 = (s.x1 - ox) * ix, y0 = (s.y0 - oy) * iy, y1 = (s.y1 - oy) * iy, z0 = (s.z0 - oz) * iz, z1 = (s.z1 - oz) * iz;
        const nx = Math.min(x0, x1), ny = Math.min(y0, y1), nz = Math.min(z0, z1), t0 = Math.max(nx, ny, nz), t1 = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1));
        if (t0 > t1 || t0 <= 0 || t0 > max || t0 >= best || (ends && t1 >= max)) continue;
        best = t0;
        this.ax = t0 === nx ? 0 : t0 === ny ? 1 : 2;
        if (any) return best;
      }
      const t = Math.min(nxT, nzT);
      if (t > out || best <= t) return best;
      if (nxT < nzT) { a += sx; nxT += stepX; if (a < 0 || a >= this.nx) return best; } else { b += sz; nzT += stepZ; if (b < 0 || b >= this.nz) return best; }
    }
  }
  /** Whether two points can see each other. The same both ways round. */
  sight(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const [p, q] = a.x < b.x || (a.x === b.x && (a.z < b.z || (a.z === b.z && a.y <= b.y))) ? [a, b] : [b, a];
    const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, l = Math.hypot(dx, dy, dz);
    return l < 1e-6 || this.cast(p.x, p.y, p.z, dx / l, dy / l, dz / l, l, true, true, true) === Infinity;
  }
  ray(from: THREE.Vector3, dir: THREE.Vector3, max: number): Hit | null {
    const d = this.cast(from.x, from.y, from.z, dir.x, dir.y, dir.z, max, false, false, false);
    if (d === Infinity) return null;
    const v = [dir.x, dir.y, dir.z][this.ax]! > 0 ? -1 : 1;
    return { d, normal: new THREE.Vector3(this.ax === 0 ? v : 0, this.ax === 1 ? v : 0, this.ax === 2 ? v : 0) };
  }
  /** For baking light: is there anything between here and a lamp? */
  dark(x: number, y: number, z: number, lx: number, ly: number, lz: number): boolean {
    const dx = lx - x, dy = ly - y, dz = lz - z, l = Math.hypot(dx, dy, dz);
    return l > 0.2 && this.cast(x, y, z, dx / l, dy / l, dz / l, l - 0.05, true, true, true, true) !== Infinity;
  }

  /** A straight line a body can walk, up and down steps included. */
  walkable(a: THREE.Vector3, b: THREE.Vector3, r: number): boolean {
    const l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(l / 0.28));
    let y = a.y;
    for (let i = 0; i <= n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n, h = this.floor(x, y, z);
      if (h === null || y - h > 0.5 || !this.free(x, h, z, r)) return false;
      y = h;
    }
    return Math.abs(y - b.y) < 0.05;
  }
}
const probe = new THREE.Vector3();
