import * as THREE from 'three';
import { TAU } from '../core/math';
import { patchLit, type LitUniforms } from './lit';

/**
 * What goes on top of a uniform: a peaked cap, a flight helmet, and the boards on a pair of shoulders.
 * All of it in the axes of the bone it sits on, metres, facing -Z.
 */

/** Parts: 0 the cloth of whoever wears it, 1 black and polished, 2 their second colour, 3 lit, 4 lit for somebody you might be glad to see. */
class Hat {
  private P: number[] = []; private N: number[] = []; private A: number[] = []; private I: number[] = [];
  /** Rings of an oval joined into a skin: height, half width, half depth, how far back, and how far the front stands up. */
  shell(part: number, rings: readonly (readonly [y: number, rx: number, rz: number, z: number, up?: number])[], from = 0, to = TAU, n = 28) {
    const at = this.P.length / 3, w = n + 1;
    for (const [y, rx, rz, z, up = 0] of rings) for (let i = 0; i <= n; i++) { const a = from + ((to - from) * i) / n, s = Math.sin(a), c = -Math.cos(a); this.P.push(s * rx, y + up * Math.max(0, -c) ** 2, z + c * rz); this.A.push(part); }
    for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < n; i++) { const a = at + j * w + i, b = a + 1, c = a + w, d = c + 1; this.I.push(a, c, b, b, c, d); }
    this.shade(at); return this;
  }
  slab(part: number, x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0) {
    const g = new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z), at = this.P.length / 3;
    this.P.push(...g.attributes.position!.array); this.N.push(...g.attributes.normal!.array); for (let i = 0; i < 24; i++) this.A.push(part); for (const i of g.index!.array) this.I.push(at + i); g.dispose(); return this;
  }
  private shade(at: number) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P.slice(at * 3), 3)); g.setIndex(this.I.filter((i) => i >= at).map((i) => i - at)); g.computeVertexNormals();
    this.N.push(...g.attributes.normal!.array); g.dispose();
  }
  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.A, 1)); g.setIndex(this.I);
    return g;
  }
}
const cap = () => new Hat()
  .shell(2, [[0.072, 0.0925, 0.112, -0.004], [0.112, 0.095, 0.115, -0.003]])
  .shell(0, [[0.11, 0.0945, 0.1145, -0.003], [0.134, 0.116, 0.136, -0.002, 0.012], [0.15, 0.128, 0.146, 0, 0.022], [0.158, 0.124, 0.141, 0.001, 0.03], [0.16, 0.06, 0.07, 0, 0.026], [0.158, 0.001, 0.001, 0, 0.02]])
  .shell(1, [[0.076, 0.0935, 0.1135, -0.004], [0.066, 0.099, 0.142, -0.008], [0.046, 0.094, 0.166, -0.012]], -1.12, 1.12, 16)
  .slab(2, 0, 0.083, -0.122, 0.13, 0.007, 0.007).slab(3, 0, 0.142, -0.137, 0.026, 0.026, 0.008, -0.35).done();
const helm = () => new Hat()
  .shell(1, [[-0.012, 0.102, 0.112, 0.012], [0.05, 0.108, 0.126, 0.004], [0.105, 0.106, 0.128, 0], [0.15, 0.084, 0.104, 0], [0.176, 0.048, 0.06, 0.002], [0.184, 0.001, 0.001, 0.002]], 0.95, TAU - 0.95)
  .shell(1, [[0.066, 0.108, 0.13, 0.003], [0.105, 0.106, 0.128, 0], [0.15, 0.084, 0.104, 0], [0.176, 0.048, 0.06, 0.002], [0.184, 0.001, 0.001, 0.002]], -0.97, 0.97, 14)
  .slab(3, 0, 0.074, -0.131, 0.15, 0.007, 0.008).slab(2, 0, 0.168, 0, 0.022, 0.04, 0.2).slab(1, 0.108, 0.02, 0.0, 0.024, 0.07, 0.07).slab(1, -0.108, 0.02, 0.0, 0.024, 0.07, 0.07).slab(1, 0.082, -0.036, -0.075, 0.01, 0.01, 0.08).done();
const board = () => new Hat().slab(1, 0, 0, 0, 0.105, 0.014, 0.062).slab(2, 0.008, 0.009, 0, 0.075, 0.006, 0.044).slab(3, 0.036, 0.0125, 0, 0.007, 0.004, 0.03).done();

// Town officers, by the way their town builds: what is on their heads is how anybody knows them from the far end of a street.
/** A tall felt hat with a brass plate and a brush on top. */
const shako = () => new Hat()
  .shell(2, [[0.07, 0.094, 0.114, -0.004], [0.094, 0.096, 0.116, -0.004]])
  .shell(0, [[0.092, 0.0945, 0.1145, -0.004], [0.2, 0.104, 0.12, 0.004], [0.262, 0.111, 0.126, 0.012], [0.27, 0.105, 0.12, 0.012], [0.272, 0.001, 0.001, 0.012]])
  .shell(2, [[0.25, 0.1125, 0.1275, 0.011], [0.266, 0.113, 0.128, 0.012]])
  .shell(1, [[0.074, 0.0945, 0.1145, -0.004], [0.06, 0.1, 0.146, -0.01], [0.04, 0.094, 0.168, -0.014]], -1.05, 1.05, 16)
  .shell(2, [[0.27, 0.012, 0.012, -0.098], [0.31, 0.022, 0.022, -0.1], [0.37, 0.018, 0.018, -0.104], [0.395, 0.001, 0.001, -0.106]], 0, TAU, 10)
  .slab(2, 0, 0.17, -0.118, 0.062, 0.078, 0.01, 0.06).slab(4, 0, 0.17, -0.126, 0.024, 0.03, 0.006, 0.06).done();
/** Low and round, no peak to speak of, a band of light all the way about. */
const pill = () => new Hat()
  .shell(0, [[0.062, 0.096, 0.117, -0.004], [0.142, 0.099, 0.12, -0.002], [0.154, 0.09, 0.11, -0.002], [0.158, 0.001, 0.001, -0.002]])
  .shell(4, [[0.086, 0.0995, 0.1205, -0.004], [0.1, 0.1002, 0.1212, -0.004]])
  .shell(2, [[0.064, 0.0975, 0.1185, -0.004], [0.078, 0.0985, 0.1195, -0.004]])
  .shell(1, [[0.07, 0.097, 0.118, -0.004], [0.062, 0.099, 0.138, -0.008]], -0.9, 0.9, 12).slab(2, 0, 0.125, -0.122, 0.03, 0.026, 0.006).done();
/** Hard, dented, with a lamp on the front of it and a flap down the back of the neck. */
const lidded = () => new Hat()
  .shell(2, [[0.066, 0.13, 0.156, -0.004], [0.072, 0.1, 0.122, -0.003], [0.115, 0.101, 0.12, -0.002], [0.158, 0.082, 0.1, 0], [0.184, 0.046, 0.056, 0.002], [0.19, 0.001, 0.001, 0.002]])
  .shell(0, [[0.07, 0.1, 0.122, 0.004], [0.0, 0.104, 0.128, 0.014], [-0.05, 0.108, 0.132, 0.022]], 2.0, TAU - 2.0, 14)
  .slab(1, 0, 0.17, 0, 0.03, 0.036, 0.21).slab(1, 0, 0.125, -0.124, 0.056, 0.05, 0.03).slab(4, 0, 0.125, -0.142, 0.04, 0.036, 0.008).slab(1, 0.1, 0.092, 0, 0.012, 0.03, 0.15).slab(1, -0.1, 0.092, 0, 0.012, 0.03, 0.15).done();
/** A band, and a fin of pale glass standing on it from brow to nape. */
const crest = () => new Hat()
  .shell(1, [[0.056, 0.0965, 0.117, -0.003], [0.092, 0.099, 0.1195, -0.003]])
  .shell(0, [[0.09, 0.0965, 0.1165, -0.003], [0.14, 0.087, 0.106, 0], [0.166, 0.06, 0.078, 0.002], [0.174, 0.001, 0.001, 0.004]])
  .slab(4, 0, 0.074, -0.12, 0.11, 0.008, 0.008).slab(2, 0, 0.19, 0.0, 0.01, 0.085, 0.17, 0.12).slab(4, 0, 0.225, 0.012, 0.012, 0.012, 0.17, 0.12).slab(2, 0.098, 0.08, 0, 0.012, 0.05, 0.05).slab(2, -0.098, 0.08, 0, 0.012, 0.05, 0.05).done();
/** Only the first `n` of them have changed: the rest need not go to the card, sixty times a second. */
export function first(a: THREE.BufferAttribute, n: number) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
/** Wide in the brim and pinched in the crown, for people who stand out in all weathers. */
const brim = () => new Hat()
  .shell(0, [[0.066, 0.205, 0.222, -0.002, 0.012], [0.071, 0.2, 0.218, -0.002, 0.012], [0.082, 0.102, 0.122, -0.002], [0.135, 0.094, 0.112, 0], [0.18, 0.074, 0.098, 0.002], [0.188, 0.05, 0.08, 0.002], [0.176, 0.012, 0.05, 0.002], [0.176, 0.001, 0.001, 0.002]])
  .shell(2, [[0.082, 0.1035, 0.1235, -0.002], [0.104, 0.101, 0.1205, -0.002]]).slab(4, 0, 0.094, -0.127, 0.026, 0.03, 0.006).slab(2, 0.1, 0.14, 0.02, 0.006, 0.09, 0.022, -0.35).done();

const MOST = 130;
export class Hats {
  private kinds: { mesh: THREE.InstancedMesh; cloth: THREE.InstancedBufferAttribute; trim: THREE.InstancedBufferAttribute; n: number }[];
  private mat: THREE.Material;
  constructor(private root: THREE.Object3D, lit: LitUniforms, shared: Record<string, THREE.IUniform>) {
    this.mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, side: THREE.DoubleSide }), lit, {
      key: 'hats', uniforms: { ...shared },
      vertPars: 'attribute float aPart; attribute vec3 aCloth, aTrim; varying vec3 vTone; varying float vShown;',
      vertBegin: 'vTone = aPart < 0.5 ? aCloth : aPart < 1.5 ? vec3(0.011, 0.011, 0.013) : aPart < 2.5 ? aTrim : aPart < 3.5 ? vec3(0.3, 0.02, 0.01) : vec3(0.12, 0.24, 0.3); vShown = aPart;',
      fragPars: 'varying vec3 vTone; varying float vShown; uniform vec3 uAmb; uniform float uFill;',
      color: 'diffuseColor.rgb = vTone;', rough: 'roughnessFactor = vShown > 0.5 && vShown < 1.5 ? 0.22 : 0.8;',
      emissive: `{ vec3 up = normalize(-vViewPosition - uPC); totalEmissiveRadiance += diffuseColor.rgb * (uAmb + uFill * (0.7 + 0.3 * normal.y)); if (vShown > 3.5) totalEmissiveRadiance += vec3(0.35, 1.0, 1.5); else if (vShown > 2.5) totalEmissiveRadiance += vec3(1.5, 0.12, 0.05); }`,
    });
    this.kinds = [cap(), helm(), board(), shako(), pill(), lidded(), crest(), brim()].map((g, i) => {
      const most = i === 2 ? MOST * 2 : MOST, mesh = new THREE.InstancedMesh(g, this.mat, most), at = () => new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3).setUsage(THREE.DynamicDrawUsage), cloth = at(), trim = at();
      g.setAttribute('aCloth', cloth); g.setAttribute('aTrim', trim);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.count = 0; mesh.castShadow = mesh.receiveShadow = true; root.add(mesh);
      return { mesh, cloth, trim, n: 0 };
    });
  }
  begin() { for (const k of this.kinds) k.n = 0; }
  /** `kind` 0 a cap, 1 a helmet, 2 a shoulder board. */
  put(kind: number, m: THREE.Matrix4, cloth: ArrayLike<number>, c: number, trim: ArrayLike<number>, t: number) {
    const k = this.kinds[kind]!; if (k.n >= k.mesh.instanceMatrix.count) return;
    m.toArray(k.mesh.instanceMatrix.array as Float32Array, k.n * 16); k.cloth.setXYZ(k.n, cloth[c]!, cloth[c + 1]!, cloth[c + 2]!); k.trim.setXYZ(k.n, trim[t]!, trim[t + 1]!, trim[t + 2]!); k.n++;
  }
  end() { for (const k of this.kinds) { k.mesh.count = k.n; k.mesh.visible = k.n > 0; if (k.n) { first(k.mesh.instanceMatrix, k.n); first(k.cloth, k.n); first(k.trim, k.n); } } }
  dispose() { for (const k of this.kinds) { this.root.remove(k.mesh); k.mesh.geometry.dispose(); k.mesh.dispose(); } this.mat.dispose(); }
}
