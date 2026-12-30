import * as THREE from 'three';
import type { Vol } from '../universe/cityvol';
import { MADES, SEG, SHARED, freeTile, madeOf, shape, type CityStuff } from './citykit';

/** Numbers per prism: the twenty every city prism has, then what still stands of it, a hole and another hole. */
const N = 32;
const SEGS = [4, 6, 8, SEG] as const;
type V3 = ArrayLike<number>;

/** City prisms that move or are broken: laid out afresh whenever something changes, at any angle. */
export class PrismSheet {
  readonly group = new THREE.Group();
  /** One of each for every shape and make, as in PrismBag. */
  private data: (Float32Array<ArrayBuffer> | undefined)[] = [];
  private n = new Int32Array(SEGS.length * MADES);
  private mesh: (THREE.Mesh<THREE.InstancedBufferGeometry> | undefined)[] = [];
  private at = 0;
  private arr: Float32Array = new Float32Array(0);
  constructor(private stuff: CityStuff, private radius = 1e5) { this.group.matrixAutoUpdate = false; }
  get size() { let n = 0; for (const k of this.n) n += k; return n; }
  begin() { this.n.fill(0); }
  /**
   * One prism. `p` is the spot its own height zero falls on, measured from the group, `X` and `Z` which way its sides point.
   * `state` as in cityruin.ts.
   */
  put(v: Vol, px: number, py: number, pz: number, X: V3, Z: V3, tone: V3, lo: number, hi: number, burn: number, state: number, y0 = v.b, y1 = v.t) {
    const s = v.n === 4 || v.n === 5 ? 0 : v.n === 6 ? 1 : v.n === 8 ? 2 : 3, k = s * MADES + madeOf(v.skin, y0), i = this.n[k]!++ * N;
    let a = this.data[k] ??= new Float32Array(N * 8);
    if (i + N > a.length) { const b = new Float32Array(a.length * 2); b.set(a); this.data[k] = a = b; }
    a[i] = px; a[i + 1] = py; a[i + 2] = pz; a[i + 3] = y0;
    a[i + 4] = X[0]!; a[i + 5] = X[1]!; a[i + 6] = X[2]!; a[i + 7] = v.hx;
    a[i + 8] = Z[0]!; a[i + 9] = Z[1]!; a[i + 10] = Z[2]!; a[i + 11] = v.hz;
    a[i + 12] = y1; a[i + 13] = v.taper; a[i + 14] = v.skin + 64 * (s === 3 ? SEG : v.n); a[i + 15] = (v.seed >>> 0) / 4294967296;
    a[i + 16] = tone[0]!; a[i + 17] = tone[1]!; a[i + 18] = tone[2]!; a[i + 19] = tone[3]!;
    a[i + 20] = lo; a[i + 21] = hi; a[i + 22] = burn; a[i + 23] = state;
    for (let j = 24; j < N; j++) a[i + j] = 0;
    this.arr = a; this.at = i;
  }
  /** A hole in the prism last put down, in its own axes. */
  hole(second: boolean, x: number, y: number, z: number, r: number) { const i = this.at + (second ? 28 : 24), a = this.arr; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = r; }
  end() {
    this.data.forEach((d, s) => {
      const n = this.n[s]!, seg = SEGS[Math.floor(s / MADES)]!;
      let m = this.mesh[s]; if (!d) return;
      if (!n) { if (m) m.visible = false; return; }
      if (!m || (m.geometry.getAttribute('aPos') as THREE.InterleavedBufferAttribute).data.array !== d) {
        if (m) { this.group.remove(m); freeTile(m.geometry); }
        const src = shape(seg, false), g = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(d, N).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer;
        g.index = src.index;
        for (const k of SHARED) g.setAttribute(k, src.getAttribute(k));
        ['aPos', 'aX', 'aZ', 'aS', 'aT', 'aCut', 'aHole', 'aScar'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), this.radius);
        m = this.mesh[s] = new THREE.Mesh(g, this.stuff.of(s % MADES));
        m.customDepthMaterial = this.stuff.depth;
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
