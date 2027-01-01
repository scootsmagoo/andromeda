import * as THREE from 'three';
import { TAU, clamp, type Rgb } from '../../core/math';

/** Shapes the size of a mountain, a skin at a time. What each bit is made of goes with every corner; the grain of it is the material's business (marvel-mat.ts). */
export const S = { rock: 0, bark: 1, ice: 2, flow: 3, turf: 4, glass: 5, water: 6, iron: 7 } as const;
export interface Pt { x: number; y: number; z: number; c: Rgb; /** One of `S`. */ k: number; /** How much sky gets in, 0 to 1. */ ao: number; /** Light of its own, 0 to 1 of the most there is. */ glow: number; /** How far what falls from the sky lies on it, 0 to 1. */ lie: number }
const enc = (v: number) => Math.round(Math.sqrt(clamp(v, 0, 1)) * 255), lin = (v: number) => Math.round(clamp(v, 0, 1) * 255);
/** Numbers that go on getting longer, without a hundred thousand pushes of them. */
class Long<T extends Float32Array | Uint8Array | Uint32Array> { n = 0; constructor(public a: T) {} room(k: number) { if (this.n + k > this.a.length) { const b = new (this.a.constructor as new (n: number) => T)(Math.max(this.a.length * 2, this.n + k)); b.set(this.a as never); this.a = b; } } get cut(): T { return this.a.slice(0, this.n) as T; } }

export class Clay {
  readonly pos = new Long(new Float32Array(30000)); readonly col = new Long(new Uint8Array(40000)); readonly mat = new Long(new Uint8Array(40000)); readonly idx = new Long(new Uint32Array(60000));
  /** What is solid: from and to, in `idx`. */ readonly solid: [number, number][] = [];
  get nv() { return this.pos.n / 3; }
  private p: Pt = { x: 0, y: 0, z: 0, c: [0.3, 0.3, 0.3], k: 0, ao: 1, glow: 0, lie: 0 };
  /** A skin over a grid of `nu` by `nv`. `f` fills in a corner. `wrap` joins the last column to the first. Faces the way u turns to v, or the other way if `flip`. Rests after each few rows. */
  *skin(nu: number, nv: number, f: (u: number, v: number, p: Pt) => void, o: { wrap?: boolean; flip?: boolean; soft?: boolean; /** Squares left out. */ gap?: (u: number, v: number) => boolean } = {}): Generator<void, void> {
    const at = this.nv, W = o.wrap ? nu : nu + 1, p = this.p; this.pos.room(W * (nv + 1) * 3); this.col.room(W * (nv + 1) * 4); this.mat.room(W * (nv + 1) * 4); let t = 0;
    for (let j = 0; j <= nv; j++) { for (let i = 0; i < W; i++) { p.ao = 1; p.glow = 0; p.lie = 0; f(i / nu, j / nv, p); const q = this.pos, c = this.col, m = this.mat; q.a[q.n++] = p.x; q.a[q.n++] = p.y; q.a[q.n++] = p.z; c.a[c.n++] = enc(p.c[0]); c.a[c.n++] = enc(p.c[1]); c.a[c.n++] = enc(p.c[2]); c.a[c.n++] = lin(p.glow); m.a[m.n++] = p.k * 30; m.a[m.n++] = lin(p.ao); m.a[m.n++] = lin(p.lie); m.a[m.n++] = 255; } if ((t += W) > 260) { t = 0; yield; } }
    const I = this.idx, from = I.n; I.room(nu * nv * 6);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (o.gap?.((i + 0.5) / nu, (j + 0.5) / nv)) continue; const a = at + j * W + i, b = at + j * W + (i + 1) % W, d = a + W, c = b + W; if (o.flip) { I.a[I.n++] = a; I.a[I.n++] = c; I.a[I.n++] = b; I.a[I.n++] = a; I.a[I.n++] = d; I.a[I.n++] = c; } else { I.a[I.n++] = a; I.a[I.n++] = b; I.a[I.n++] = c; I.a[I.n++] = a; I.a[I.n++] = c; I.a[I.n++] = d; } }
    if (!o.soft) this.solid.push([from, I.n]); yield;
  }
  /** Something round about a line: `spine` is where its middle goes and how thick it is; `f` gets the corner already in place, with how far round (radians) and along, and may move it. */
  *tube(nu: number, nv: number, spine: (v: number, o: number[]) => void, f: (a: number, v: number, p: Pt, out: { x: number; y: number; z: number }) => void, o: { soft?: boolean; inward?: boolean } = {}): Generator<void, void> {
    const c = [0, 0, 0, 0], d = [0, 0, 0, 0], T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), n = { x: 0, y: 0, z: 0 }; let row = -1, started = false;
    yield* this.skin(nu, nv, (u, v, p) => {
      if (v !== row) { row = v; const e = 0.5 / nv; spine(Math.max(0, v - e), c); spine(Math.min(1, v + e), d); T.set(d[0]! - c[0]!, d[1]! - c[1]!, d[2]! - c[2]!); if (T.lengthSq() < 1e-12) T.set(0, 1, 0); T.normalize(); spine(v, c); if (!started) { started = true; N.set(0, 0, 1); if (Math.abs(T.z) > 0.9) N.set(1, 0, 0); } N.addScaledVector(T, -N.dot(T)); if (N.lengthSq() < 1e-9) N.set(T.y, -T.x, 0.01); N.normalize(); B.crossVectors(T, N); }
      const a = u * TAU, cs = Math.cos(a), sn = Math.sin(a); n.x = N.x * cs + B.x * sn; n.y = N.y * cs + B.y * sn; n.z = N.z * cs + B.z * sn; p.x = c[0]! + n.x * c[3]!; p.y = c[1]! + n.y * c[3]!; p.z = c[2]! + n.z * c[3]!; f(a, v, p, n);
    }, { wrap: true, flip: o.inward, soft: o.soft });
  }
  /** Something turned about an upright line through `x`, `z`: `f` is given which way and how far along, and says how far out and how high. */
  *turned(nu: number, nv: number, x: number, z: number, f: (a: number, v: number, p: Pt) => readonly [number, number], o: { soft?: boolean; inward?: boolean; gap?: (u: number, v: number) => boolean } = {}): Generator<void, void> {
    yield* this.skin(nu, nv, (u, v, p) => { const a = u * TAU, [r, y] = f(a, v, p); p.x = x + Math.cos(a) * r; p.z = z + Math.sin(a) * r; p.y = y; }, { wrap: true, flip: !o.inward, soft: o.soft, gap: o.gap });
  }
  /** All of it, with its normals, a slice at a time. */
  *build(): Generator<void, THREE.BufferGeometry> {
    const pos = this.pos.cut, idx = this.idx.cut, n = new Float32Array(pos.length); yield;
    for (let t = 0; t < idx.length; t += 3) { if (t % 12000 === 11997) yield; const a = idx[t]! * 3, b = idx[t + 1]! * 3, c = idx[t + 2]! * 3, ux = pos[b]! - pos[a]!, uy = pos[b + 1]! - pos[a + 1]!, uz = pos[b + 2]! - pos[a + 2]!, vx = pos[c]! - pos[a]!, vy = pos[c + 1]! - pos[a + 1]!, vz = pos[c + 2]! - pos[a + 2]!, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [a, b, c]) { n[k]! += x; n[k + 1]! += y; n[k + 2]! += z; } }
    yield; for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i]!, n[i + 1]!, n[i + 2]!); if (l < 1e-9) { n[i] = 0; n[i + 1] = 1; n[i + 2] = 0; } else { n[i]! /= l; n[i + 1]! /= l; n[i + 2]! /= l; } if (i % 60000 === 59997) yield; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('aC', new THREE.BufferAttribute(this.col.cut, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(this.mat.cut, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); yield; g.computeBoundingSphere(); return g;
  }
}
