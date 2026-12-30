import * as THREE from 'three';
import type { Vol } from '../universe/cityvol';
import { SEG, SHARED, freeTile, shape } from './citykit';

/** Numbers per prism: the twenty every city prism has, then what still stands of it, a hole and another hole. */
const N = 32;
const SEGS = [4, 6, 8, SEG] as const;
type V3 = ArrayLike<number>;

/** City prisms that move or are broken: laid out afresh whenever something changes, at any angle. */
export class PrismSheet {
  readonly group = new THREE.Group();
  private data: Float32Array[] = SEGS.map(() => new Float32Array(N * 24));
  private n = [0, 0, 0, 0];
  private mesh: (THREE.Mesh<THREE.InstancedBufferGeometry> | null)[] = [null, null, null, null];
  private at = 0;
  private arr = this.data[0]!;
  constructor(private mat: THREE.Material, private depth: THREE.Material, private radius = 1e5) { this.group.matrixAutoUpdate = false; }
  get size() { return this.n[0]! + this.n[1]! + this.n[2]! + this.n[3]!; }
  begin() { this.n.fill(0); }
  /**
   * One prism. `p` is the spot its own height zero falls on, measured from the group, `X` and `Z` which way its sides point.
   * `state` as in cityruin.ts.
   */
  put(v: Vol, px: number, py: number, pz: number, X: V3, Z: V3, tone: V3, lo: number, hi: number, burn: number, state: number, y0 = v.b, y1 = v.t) {
    const s = v.n === 4 || v.n === 5 ? 0 : v.n === 6 ? 1 : v.n === 8 ? 2 : 3, i = this.n[s]!++ * N;
    let a = this.data[s]!;
    if (i + N > a.length) { const b = new Float32Array(a.length * 2); b.set(a); this.data[s] = a = b; }
    a[i] = px; a[i + 1] = py; a[i + 2] = pz; a[i + 3] = y0;
    a[i + 4] = X[0]!; a[i + 5] = X[1]!; a[i + 6] = X[2]!; a[i + 7] = v.hx;
    a[i + 8] = Z[0]!; a[i + 9] = Z[1]!; a[i + 10] = Z[2]!; a[i + 11] = v.hz;
    a[i + 12] = y1; a[i + 13] = v.taper; a[i + 14] = v.skin + 32 * (s === 3 ? SEG : v.n); a[i + 15] = (v.seed >>> 0) / 4294967296;
    a[i + 16] = tone[0]!; a[i + 17] = tone[1]!; a[i + 18] = tone[2]!; a[i + 19] = tone[3]!;
    a[i + 20] = lo; a[i + 21] = hi; a[i + 22] = burn; a[i + 23] = state;
    for (let k = 24; k < N; k++) a[i + k] = 0;
    this.arr = a; this.at = i;
  }
  /** A hole in the prism last put down, in its own axes. */
  hole(second: boolean, x: number, y: number, z: number, r: number) { const i = this.at + (second ? 28 : 24), a = this.arr; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = r; }
  end() {
    SEGS.forEach((seg, s) => {
      const n = this.n[s]!, d = this.data[s]!;
      let m = this.mesh[s]!;
      if (!n) { if (m) m.visible = false; return; }
      if (!m || (m.geometry.getAttribute('aPos') as THREE.InterleavedBufferAttribute).data.array !== d) {
        if (m) { this.group.remove(m); freeTile(m.geometry); }
        const src = shape(seg, false), g = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(d, N).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer;
        g.index = src.index;
        for (const k of SHARED) g.setAttribute(k, src.getAttribute(k));
        ['aPos', 'aX', 'aZ', 'aS', 'aT', 'aCut', 'aHole', 'aScar'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), this.radius);
        m = this.mesh[s] = new THREE.Mesh(g, this.mat);
        m.customDepthMaterial = this.depth;
        m.receiveShadow = m.castShadow = true;
        m.matrixAutoUpdate = false;
        this.group.add(m);
      }
      m.visible = true;
      m.geometry.instanceCount = n;
      const b = (m.geometry.getAttribute('aPos') as THREE.InterleavedBufferAttribute).data;
      b.clearUpdateRanges(); b.addUpdateRange(0, n * N); b.needsUpdate = true;
    });
  }
  dispose() { for (const m of this.mesh) if (m) freeTile(m.geometry); this.group.removeFromParent(); }
}
