import * as THREE from 'three';

/** What can be stood on and walked into in there: upright boxes, at any angle to the wall, and round things. Metres. */
export interface Block { x: number; z: number; hx: number; hz: number; y0: number; y1: number; c: number; s: number; /** Round, if it has one. */ r: number; /** Not there just now. */ off?: boolean; /** Feet do not stop at it, but the camera does not go through it either. */ soft?: boolean }
const S = 12, STEP = 0.76, TALL = 1.75;
export class Ground {
  private cells = new Map<number, Block[]>(); readonly all: Block[] = [];
  private key = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096);
  add(b: Block): Block {
    this.all.push(b); const ex = b.r || Math.abs(b.hx * b.c) + Math.abs(b.hz * b.s), ez = b.r || Math.abs(b.hx * b.s) + Math.abs(b.hz * b.c), m = 0.6;
    for (let i = Math.floor((b.x - ex - m) / S); i <= Math.floor((b.x + ex + m) / S); i++) for (let j = Math.floor((b.z - ez - m) / S); j <= Math.floor((b.z + ez + m) / S); j++) { const k = this.key(i, j); let a = this.cells.get(k); if (!a) this.cells.set(k, (a = [])); a.push(b); } return b;
  }
  /** Middle, width, height from `y`, length, and a turn about upright. */
  box(x: number, y: number, z: number, w: number, h: number, l: number, turn = 0) { return this.add({ x, z, hx: w / 2, hz: l / 2, y0: y, y1: y + h, c: Math.cos(turn), s: Math.sin(turn), r: 0 }); }
  drum(x: number, y: number, z: number, r: number, h: number) { return this.add({ x, z, hx: r, hz: r, y0: y, y1: y + h, c: 1, s: 0, r }); }
  near(p: { x: number; z: number }): readonly Block[] { return this.cells.get(this.key(Math.floor(p.x / S), Math.floor(p.z / S))) ?? NONE; }
  private within(b: Block, x: number, z: number, m = 0) { const dx = x - b.x, dz = z - b.z; if (b.r) return dx * dx + dz * dz < (b.r + m) ** 2; return Math.abs(dx * b.c - dz * b.s) < b.hx + m && Math.abs(dx * b.s + dz * b.c) < b.hz + m; }
  /** The highest thing under a pair of feet that they could be standing on. */
  floor(p: THREE.Vector3, least: number) { let f = least; for (const b of this.near(p)) if (!b.off && !b.soft && b.y1 > f && b.y1 <= p.y + STEP && this.within(b, p.x, p.z)) f = b.y1; return f; }
  ceiling(p: THREE.Vector3) { let c = Infinity; for (const b of this.near(p)) if (!b.off && !b.soft && b.y0 < c && b.y0 > p.y + 0.9 && this.within(b, p.x, p.z)) c = b.y0; return c; }
  inside(p: THREE.Vector3, m = 0) { for (const b of this.near(p)) if (!b.off && p.y > b.y0 - m && p.y < b.y1 + m && this.within(b, p.x, p.z, m)) return true; return false; }
  collide(p: THREE.Vector3, r: number) {
    for (let k = 0; k < 2; k++) for (const b of this.near(p)) {
      if (b.off || b.soft || b.y1 <= p.y + STEP || b.y0 >= p.y + TALL) continue; const dx = p.x - b.x, dz = p.z - b.z;
      if (b.r) { const d = Math.hypot(dx, dz), w = b.r + r; if (d < w) { if (d > 1e-4) { p.x = b.x + (dx / d) * w; p.z = b.z + (dz / d) * w; } else p.x = b.x + w; } continue; }
      const u = dx * b.c - dz * b.s, v = dx * b.s + dz * b.c, qx = Math.max(-b.hx, Math.min(b.hx, u)), qz = Math.max(-b.hz, Math.min(b.hz, v)); let nu = u, nv = v;
      if (qx === u && qz === v) { const a = b.hx + r - Math.abs(u), e = b.hz + r - Math.abs(v); if (a < e) nu = (u < 0 ? -1 : 1) * (b.hx + r); else nv = (v < 0 ? -1 : 1) * (b.hz + r); }
      else { const ex = u - qx, ez = v - qz, d = Math.hypot(ex, ez); if (d >= r) continue; nu = qx + (ex / d) * r; nv = qz + (ez / d) * r; }
      p.x = b.x + nu * b.c + nv * b.s; p.z = b.z - nu * b.s + nv * b.c;
    }
  }
}
const NONE: readonly Block[] = [];
