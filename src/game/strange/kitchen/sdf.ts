import * as THREE from 'three';
import type { Rgb } from '../../../core/math';

/** Living shapes: round lumps run together, a skin drawn over the lot, and each bit of skin hung on the bones whose lumps it came from. */
export interface Lump {
  /** Which bone carries it. */ bone: number;
  /** From one end to the other, and how thick each is. The same point twice is a ball. */ a: readonly [number, number, number]; b: readonly [number, number, number]; ra: number; rb: number;
  /** Flattened: thickness times this, along x, y and z. */ sq?: readonly [number, number, number];
  col: Rgb; /** What the skin is made of, for the shader. */ kind?: number;
  /** Cuts a hollow instead. */ dig?: boolean;
  /** How far it runs into its neighbours. */ k?: number;
}
export interface Skin { pos: Float32Array; nor: Float32Array; col: Float32Array; kind: Float32Array; si: Uint16Array; sw: Float32Array; index: Uint32Array }

function far(l: Lump, x: number, y: number, z: number): number {
  const s = l.sq, sx = s ? s[0] : 1, sy = s ? s[1] : 1, sz = s ? s[2] : 1, ax = l.a[0], ay = l.a[1], az = l.a[2];
  const px = (x - ax) / sx, py = (y - ay) / sy, pz = (z - az) / sz, bx = (l.b[0] - ax) / sx, by = (l.b[1] - ay) / sy, bz = (l.b[2] - az) / sz, bb = bx * bx + by * by + bz * bz;
  const t = bb < 1e-9 ? 0 : Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / bb)), dx = px - bx * t, dy = py - by * t, dz = pz - bz * t;
  return (Math.sqrt(dx * dx + dy * dy + dz * dz) - (l.ra + (l.rb - l.ra) * t)) * Math.min(sx, sy, sz);
}
export function field(lumps: readonly Lump[], k0: number, x: number, y: number, z: number): number {
  let d = 1e3;
  for (const l of lumps) { const e = far(l, x, y, z), k = l.k ?? k0; if (l.dig) { const h = Math.max(k - Math.abs(d + e), 0) / k; d = Math.max(d, -e) + h * h * k * 0.25; } else { const h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; } }
  return d;
}

/** Draws a skin over lumps inside a box, on a grid of `cell`. In slices. `blend` is how far a joint's bend is spread. */
export function* skin(lumps: readonly Lump[], lo: readonly [number, number, number], hi: readonly [number, number, number], cell: number, k = 2, blend = 1.1): Generator<void, Skin> {
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1, D = new Float32Array(nx * ny * nz).fill(9), at = (i: number, j: number, l: number) => (l * ny + j) * nx + i, B = 4, reach = B * cell * 0.95;
  let work = 0;
  // Most of a box round a cat is not cat: big blocks first, and only those with some skin in them looked at closely.
  for (let l = 0; l < nz; l += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const m = field(lumps, k, lo[0] + (i + B / 2 - 0.5) * cell, lo[1] + (j + B / 2 - 0.5) * cell, lo[2] + (l + B / 2 - 0.5) * cell), near = Math.abs(m) < reach * 1.9;
    for (let c = l; c < Math.min(l + B, nz); c++) for (let b = j; b < Math.min(j + B, ny); b++) for (let a = i; a < Math.min(i + B, nx); a++) D[at(a, b, c)] = near ? field(lumps, k, lo[0] + a * cell, lo[1] + b * cell, lo[2] + c * cell) : m;
    if ((work += near ? 65 : 1) > 900) { work = 0; yield; }
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), P: number[] = [], I: number[] = [], C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]] as const, E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;
  for (let l = 0; l < nz - 1; l++) { for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0; for (let c = 0; c < 8; c++) if (D[at(i + C[c]![0], j + C[c]![1], l + C[c]![2])]! < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of E) { if (((mask >> a) & 1) === ((mask >> b) & 1)) continue; const A = C[a]!, Q = C[b]!, da = D[at(i + A[0], j + A[1], l + A[2])]!, db = D[at(i + Q[0], j + Q[1], l + Q[2])]!, t = da / (da - db); x += A[0] + (Q[0] - A[0]) * t; y += A[1] + (Q[1] - A[1]) * t; z += A[2] + (Q[2] - A[2]) * t; n++; }
    id[at(i, j, l)] = P.length / 3; P.push(lo[0] + (i + x / n) * cell, lo[1] + (j + y / n) * cell, lo[2] + (l + z / n) * cell);
  } if (l % 6 === 0) yield; }
  for (let l = 1; l < nz - 1; l++) { for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = D[at(i, j, l)]! < 0, quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
    if (s !== D[at(i + 1, j, l)]! < 0) quad(id[at(i, j - 1, l - 1)]!, id[at(i, j, l - 1)]!, id[at(i, j, l)]!, id[at(i, j - 1, l)]!, !s);
    if (s !== D[at(i, j + 1, l)]! < 0) quad(id[at(i - 1, j, l - 1)]!, id[at(i - 1, j, l)]!, id[at(i, j, l)]!, id[at(i, j, l - 1)]!, !s);
    if (s !== D[at(i, j, l + 1)]! < 0) quad(id[at(i - 1, j - 1, l)]!, id[at(i, j - 1, l)]!, id[at(i, j, l)]!, id[at(i - 1, j, l)]!, !s);
  } if (l % 6 === 0) yield; }
  const n = P.length / 3, out: Skin = { pos: new Float32Array(P), nor: new Float32Array(n * 3), col: new Float32Array(n * 3), kind: new Float32Array(n), si: new Uint16Array(n * 4), sw: new Float32Array(n * 4), index: new Uint32Array(I) }, e = cell * 0.4, bones = Math.max(...lumps.map((q) => q.bone)) + 1, W = new Float64Array(bones), solid = lumps.filter((q) => !q.dig);
  for (let v = 0; v < n; v++) {
    const x = P[v * 3]!, y = P[v * 3 + 1]!, z = P[v * 3 + 2]!; let gx = field(lumps, k, x + e, y, z) - field(lumps, k, x - e, y, z), gy = field(lumps, k, x, y + e, z) - field(lumps, k, x, y - e, z), gz = field(lumps, k, x, y, z + e) - field(lumps, k, x, y, z - e); const g = Math.hypot(gx, gy, gz) || 1; gx /= g; gy /= g; gz /= g; out.nor.set([gx, gy, gz], v * 3);
    W.fill(0); let all = 0, r = 0, gr = 0, b = 0, cw = 0, best = 0, kd = 0;
    for (const q of solid) { const d = far(q, x, y, z), w = Math.exp(-Math.max(d, -1.5) / blend), c = Math.exp(-Math.max(d, -1) / (cell * 0.9)); W[q.bone]! += w; r += q.col[0] * c; gr += q.col[1] * c; b += q.col[2] * c; cw += c; if (c > best) { best = c; kd = q.kind ?? 0; } }
    out.col.set([r / cw, gr / cw, b / cw], v * 3); out.kind[v] = kd;
    const top = [...W.keys()].sort((p, q) => W[q]! - W[p]!).slice(0, 4); for (const t of top) all += W[t]!; top.forEach((t, i) => { out.si[v * 4 + i] = t; out.sw[v * 4 + i] = W[t]! / all; });
    if (v % 90 === 0) yield;
  }
  return out;
}
/** Several skins as one. */
export function join(list: readonly Skin[]): THREE.BufferGeometry {
  const n = list.reduce((a, s) => a + s.kind.length, 0), m = list.reduce((a, s) => a + s.index.length, 0), g = new THREE.BufferGeometry(), F = (k: 'pos' | 'nor' | 'col' | 'sw' | 'kind', w: number) => { const a = new Float32Array(n * w); let o = 0; for (const s of list) { a.set(s[k], o); o += s[k].length; } return new THREE.BufferAttribute(a, w); }, si = new Uint16Array(n * 4), ix = new Uint32Array(m); let o = 0, p = 0;
  for (const s of list) { si.set(s.si, o * 4); for (let i = 0; i < s.index.length; i++) ix[p + i] = s.index[i]! + o; p += s.index.length; o += s.kind.length; }
  g.setAttribute('position', F('pos', 3)); g.setAttribute('normal', F('nor', 3)); g.setAttribute('color', F('col', 3)); g.setAttribute('aKind', F('kind', 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', F('sw', 4)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); return g;
}

/** Bones that are told where to be, rather than hung from each other by Three. `rest` is where each one turns about. */
export class Bones extends THREE.Skeleton {
  constructor(readonly rest: readonly THREE.Vector3[]) { super(rest.map(() => new THREE.Bone()), rest.map(() => new THREE.Matrix4())); }
  private m = new THREE.Matrix4(); private t = new THREE.Matrix4(); private one = new THREE.Vector3(1, 1, 1);
  /** Carries bone `i` so that its joint is at `p`, turned by `q` from how it was made. */
  set(i: number, p: THREE.Vector3, q: THREE.Quaternion, s = 1) { const r = this.rest[i]!; this.m.compose(p, q, s === 1 ? this.one : new THREE.Vector3(s, s, s)).multiply(this.t.makeTranslation(-r.x, -r.y, -r.z)).toArray(this.boneMatrices as Float32Array, i * 16); }
  /** Call when they have all been set. */
  sent() { if (this.boneTexture) this.boneTexture.needsUpdate = true; }
  override calculateInverses() {}
  override update() {}
}
