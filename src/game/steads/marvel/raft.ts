import * as THREE from 'three';
import { TAU } from '../../../core/math';
import type { Walker } from '../../walker';

/** Rocks that go about with somebody on them: round an upright line, or up and down. Each is a flat-topped lump, round enough to be a disc to a foot and a barrel to a shoulder. Its owner's own axes. */
export interface Raft { x: number; y: number; z: number; /** How wide its top is, and how thick it is below that. */ r: number; deep: number; turn: number; /** Where it was a moment ago. */ ox: number; oy: number; oz: number; ot: number; i: number }
const a = new THREE.Vector3(), b = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3();
export class Rafts {
  readonly all: Raft[] = []; /** The one underfoot. */ on: Raft | null = null; mesh: THREE.InstancedMesh | null = null;
  add(x: number, y: number, z: number, r: number, deep: number) { const q: Raft = { x, y, z, r, deep, turn: this.all.length * 1.7, ox: x, oy: y, oz: z, ot: 0, i: this.all.length }; q.ot = q.turn; this.all.push(q); return q; }
  /** What is under a spot: a whole top and a little to spare. */
  floor(x: number, y: number, z: number) { let f = -Infinity; for (const q of this.all) { if (y < q.y - 0.8 || q.y <= f || Math.abs(x - q.x) > q.r || Math.abs(z - q.z) > q.r) continue; if ((x - q.x) ** 2 + (z - q.z) ** 2 < q.r * q.r) f = q.y; } return f; }
  shove(x: number, y: number, z: number, r: number): [number, number] | null { for (const q of this.all) { if (y > q.y - 0.55 || y + 1.7 < q.y - q.deep) continue; const k = y + 1 > q.y - q.deep * 0.4 ? 1 : 0.55, R = q.r * k + r, dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz); if (d < R && d > 1e-3) return [q.x + (dx / d) * R, q.z + (dz / d) * R]; } return null; }
  lid(x: number, y: number, z: number) { let f = Infinity; for (const q of this.all) { const h = q.y - q.deep; if (h > y + 0.9 && h < f && (x - q.x) ** 2 + (z - q.z) ** 2 < (q.r * 0.6) ** 2) f = h; } return f; }
  inside(x: number, y: number, z: number) { for (const q of this.all) if (y < q.y - 0.1 && y > q.y - q.deep && (x - q.x) ** 2 + (z - q.z) ** 2 < (q.r * (y > q.y - q.deep * 0.5 ? 0.95 : 0.5)) ** 2) return true; return false; }
  /** Moves each (`go` sets its new place), and takes whoever stands on one along. Say where they are, and get told where they should be, or null. */
  step(go: (q: Raft) => void, at: THREE.Vector3, w: Walker | null, out: THREE.Vector3): THREE.Vector3 | null {
    this.on = null; for (const q of this.all) { q.ox = q.x; q.oy = q.y; q.oz = q.z; q.ot = q.turn; if (w && w.grounded && !this.on && Math.abs(at.y - q.y) < 0.7 && (at.x - q.x) ** 2 + (at.z - q.z) ** 2 < q.r * q.r) this.on = q; go(q); }
    const q = this.on; if (!q) return null; const d = q.turn - q.ot, c = Math.cos(d), s = Math.sin(d), dx = at.x - q.ox, dz = at.z - q.oz; return out.set(q.x + dx * c + dz * s, q.y + 0.01, q.z + dz * c - dx * s);
  }
  draw(scaleY = 1) { const m = this.mesh; if (!m) return; for (const q of this.all) { Q.setFromAxisAngle(Y, q.turn); m.setMatrixAt(q.i, M.compose(P.set(q.x, q.y, q.z), Q, S.set(q.r, q.deep * scaleY, q.r))); } m.instanceMatrix.needsUpdate = true; }
}
/** One such rock: a metre across the top, which is at 0, and a metre deep. */
export function raftGeo(kind: number, top: readonly [number, number, number], side: readonly [number, number, number], lie: number, seed: number): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], mat: number[] = [], idx: number[] = [], nu = 18, rows: readonly (readonly [number, number])[] = [[0.02, 0], [0.55, 0], [0.97, -0.01], [1.06, -0.1], [0.98, -0.32], [0.7, -0.62], [0.34, -0.9], [0.02, -1]], enc = (v: number) => Math.round(Math.sqrt(Math.min(1, v)) * 255);
  rows.forEach(([r, y], j) => { for (let i = 0; i < nu; i++) { const u = (i / nu) * TAU, w = j > 2 ? 1 + 0.13 * Math.sin(u * 3 + seed + j) + 0.09 * Math.sin(u * 7 + seed * 2 - j) : 1, c = j < 3 ? top : side; pos.push(Math.cos(u) * r * w, y * (j > 3 ? 1 + 0.12 * Math.sin(u * 2 + seed) : 1), Math.sin(u) * r * w); col.push(enc(c[0]), enc(c[1]), enc(c[2]), 0); mat.push(kind * 30, j > 4 ? 170 : 255, lie * 255, 255); } });
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < nu; i++) { const o = j * nu + i, n = j * nu + ((i + 1) % nu); idx.push(o, n, n + nu, o, n + nu, o + nu); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(col), 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(mat), 4, true)); g.setIndex(idx); g.computeVertexNormals(); void a; void b; return g;
}
