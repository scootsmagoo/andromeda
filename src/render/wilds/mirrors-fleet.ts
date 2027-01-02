import * as THREE from 'three';
import { TAU } from '../../core/math';
import { K, Kit } from '../stationkit';
import type { World } from '../world';
import type { Light } from './mirrors-light';
import { M, skin } from './mirrors-skin';

/** Dunn & Dunn, Recoveries: strongboxes with engines, some behind black parasols, and the thing they mean to put the star out with. Noses to -z. */
type P3 = [number, number, number];
const IRON = [0.07, 0.065, 0.07] as P3, BRASS = [0.72, 0.44, 0.14] as P3, WAX = [0.5, 0.02, 0.02] as P3;
/** Lying along z: a box from its middle. */
const slab = (k: Kit, x: number, y: number, z: number, sx: number, sy: number, sz: number, b = 0) => k.box(x, y - sy / 2, z, sx, sy, sz, b);
function cutter(): Kit {
  const k = new Kit(); k.mat(IRON, K.hull); slab(k, 0, 0, 0, 150, 120, 330, 14); k.mat(BRASS, M.gold); for (const z of [-120, 0, 120]) slab(k, 0, 0, z, 158, 128, 16, 3); for (const s of [-1, 1]) for (const t of [-1, 1]) for (const e of [-1, 1]) slab(k, s * 66, t * 51, e * 152, 30, 30, 36, 6);
  // A lid that has never been known to open, and the firm's seal on the front.
  k.mat([0.1, 0.09, 0.09], K.hull); slab(k, 0, 74, 10, 118, 34, 250, 10); k.in(new THREE.Matrix4().makeRotationX(-Math.PI / 2), () => { k.mat(WAX, M.seal).lathe([[0, 164], [52, 164], [60, 170], [55, 182], [38, 186], [36, 180], [0, 180]], 20); k.mat(BRASS, M.gold).lathe([[64, 160], [70, 168], [64, 174]], 20); });
  for (const s of [-1, 1]) { k.mat(IRON, K.hull); k.rod([s * 60, -10, 120], [s * 150, -34, 190], 13, 6); k.in(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(s * 158, -36, 110), () => { k.mat([0.12, 0.11, 0.11], K.hull).lathe([[0, 0], [22, 6], [34, 60], [34, 130], [26, 160]], 14); k.glow([1, 0.34, 0.12], 16).lathe([[0, 158], [25, 158]], 14); }); k.mat(BRASS, M.gold).rod([s * 40, 88, -130], [s * 74, 128, -210], 4, 5); k.glow([1, 0.45, 0.16], 22).ball(s * 74, 118, -212, 10, 8, 14); }
  k.mat([0.3, 0.26, 0.2], M.wall, 12); slab(k, 0, 112, 90, 60, 44, 70); return k;
}
function parasol(): Kit {
  const k = new Kit(), n = 12, R = 430; const at = (i: number, f: number): P3 => { const w = (i / n) * TAU, r = R * f; return [Math.cos(w) * r, Math.sin(w) * r, -470 + 170 * f * f + (i % 1 ? 0 : 0)]; };
  for (let i = 0; i < n; i++) { k.mat(i % 2 ? [0.05, 0.045, 0.06] : [0.09, 0.03, 0.04], K.hull); for (let j = 0; j < 4; j++) { const a = at(i, j / 4), b = at(i + 1, j / 4), c = at(i + 1, (j + 1) / 4), d = at(i, (j + 1) / 4); if (j) k.quad(a, b, c, d); else k.tri(a, c, d); } k.mat(BRASS, M.gold); for (let j = 0; j < 4; j++) k.rod(at(i, j / 4), at(i, (j + 1) / 4), 4, 4); k.glow([1, 0.4, 0.14], 9).ball(...at(i, 1.02), 8, 6); }
  k.mat(BRASS, M.gold).rod([0, 0, -150], [0, 0, -540], 9, 6, 2); return k;
}
/** Holds the bell up by its lip. */
function winch(): Kit { const k = new Kit(); k.mat(IRON, K.hull); slab(k, 0, 0, 0, 260, 210, 420, 26); k.mat(BRASS, M.gold); for (const z of [-140, 140]) slab(k, 0, 0, z, 274, 224, 30, 4); k.in(new THREE.Matrix4().makeRotationZ(Math.PI / 2), () => k.mat([0.3, 0.2, 0.1], K.metal).lathe([[0, -190], [120, -190], [120, -160], [70, -150], [70, 150], [120, 160], [120, 190], [0, 190]], 18)); for (const s of [-1, 1]) k.glow([1, 0.42, 0.14], 20).ball(s * 110, 120, -200, 24, 10); return k; }
/** The Extinguisher: you have seen one next to a candle. Its mouth is toward -z. */
export const BELL = { r: 2300, h: 3300 };
function bell(): Kit {
  const k = new Kit(), { r, h } = BELL; k.in(new THREE.Matrix4().makeRotationX(Math.PI / 2), () => {
    k.mat([0.1, 0.085, 0.08], K.hull).lathe([[r, 0], [r * 0.97, 140], [r * 0.74, 700], [r * 0.52, 1500], [r * 0.3, 2400], [r * 0.12, h - 160], [0, h - 60]], 48, { crease: 1 }); k.mat([0.03, 0.025, 0.025], K.hull).lathe([[r * 0.95, 0], [r * 0.7, 700], [r * 0.48, 1500], [r * 0.25, 2400], [0, 3000]].reverse() as [number, number][], 48, { crease: 1 });
    k.mat(BRASS, M.gold).lathe([[r * 0.93, 0], [r * 0.95, -60], [r * 1.05, -60], [r * 1.07, 40], [r * 1.02, 120], [r * 0.98, 130]], 48); for (const [q, y] of [[0.75, 690], [0.53, 1490], [0.31, 2390]] as const) k.lathe([[r * q - 10, y - 40], [r * q + 40, y], [r * q - 20, y + 60]], 40);
    for (let i = 0; i < 16; i++) { const w = (i / 16) * TAU, c = Math.cos(w), s = Math.sin(w); k.mat(BRASS, M.gold).rod([c * r * 1.0, 100, s * r * 1.0], [c * r * 0.76, 700, s * r * 0.76], 24, 5); k.rod([c * r * 0.76, 700, s * r * 0.76], [c * r * 0.31, 2390, s * r * 0.31], 20, 5); k.glow([1, 0.4, 0.14], 14).ball(c * r * 1.09, -10, s * r * 1.09, 38, 8); k.glow([1, 0.08, 0.02], 3).rod([c * r * 0.92, 30, s * r * 0.92], [c * r * 0.27, 2300, s * r * 0.27], 16, 4); }
    k.glow([1, 0.16, 0.04], 5).lathe([[0, 2850], [220, 2700]], 24); k.mat(BRASS, M.gold).ball(0, h, 0, 170, 20); let p: P3 = [0, h, 0]; for (let i = 1; i <= 12; i++) { const t = i / 12, q: P3 = [0, h + 1500 * Math.sin(t * 1.5), 2600 * (1 - Math.cos(t * 1.5))]; k.rod(p, q, 75 - 25 * t, 8); p = q; } k.mat(IRON, K.hull).ball(p[0], p[1], p[2], 300, 16, 220); k.glow([1, 0.5, 0.2], 6).lathe([[0, 0]], 3);
  }); return k;
}
function shard(): Kit { const k = new Kit(), n = 5, w = 420, t = 46; k.mat([0.1, 0.085, 0.08], K.hull); const at = (i: number, j: number, s: number): P3 => { const x = (i / n - 0.5) * 2, y = (j / n - 0.5) * 2; return [x * w * (1 - 0.3 * Math.abs(Math.sin(j * 2.3))), y * w * (1 - 0.25 * Math.abs(Math.sin(i * 1.7 + 1))), -0.32 * w * (x * x + y * y) + s * t]; }; for (const s of [1, -1]) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q: [P3, P3, P3, P3] = [at(i, j, s), at(i + 1, j, s), at(i + 1, j + 1, s), at(i, j + 1, s)]; if (s > 0) k.quad(...q); else k.quad(q[3], q[2], q[1], q[0]); } return k; }
/** A paddle on the edge of a mirror, there to be pushed: lit, on those that are waiting for somebody to push it. */
function vane(): Kit { const k = new Kit(), r = 120; const c = (i: number, q: number, z: number): P3 => [Math.cos((i / 8) * TAU) * q, Math.sin((i / 8) * TAU) * q, z]; for (let i = 0; i < 8; i++) { k.glow([1, 0.5, 0.12], 4.6); k.tri([0, 0, 12], c(i, r, 12), c(i + 1, r, 12)); k.tri([0, 0, -12], c(i + 1, r, -12), c(i, r, -12)); k.mat(BRASS, M.gold).bar(c(i, r + 8, 0), c(i + 1, r + 8, 0), 26, 40); k.rod([0, 0, 0], c(i, r, 0), 7, 4); } k.glow([1, 0.9, 0.7], 22).ball(0, 0, 0, 26, 10); k.mat(BRASS, M.gold).rod([-r, 0, 0], [-r - 200, 0, 0], 15, 6); return k; }

const CAPS = { cutter: 30, parasol: 8, winch: 4, bell: 1, shard: 46, vane: 5 } as const;
export type Piece = keyof typeof CAPS;
const MAKE: Record<Piece, () => Kit> = { cutter, parasol, winch, bell, shard, vane };
interface Batch { mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; P: THREE.InstancedBufferAttribute; Q: THREE.InstancedBufferAttribute; H: THREE.InstancedBufferAttribute; n: number }
export class Fleet {
  private b = new Map<Piece, Batch>(); private bin: { dispose(): void }[] = []; private mat: THREE.ShaderMaterial; private todo: Piece[] = ['vane', 'cutter', 'parasol', 'winch', 'shard', 'bell'];
  constructor(world: World, private light: Light, private group: THREE.Object3D) { this.mat = skin(light, world.tex.detail, 'ship'); this.bin.push(this.mat); }
  get ready() { return !this.todo.length; }
  /** One more of them made. */
  step() {
    const p = this.todo.shift(); if (!p) return true; const s = MAKE[p]().build(), g = new THREE.InstancedBufferGeometry(), f = () => new THREE.InstancedBufferAttribute(new Float32Array(CAPS[p] * 4), 4).setUsage(THREE.DynamicDrawUsage), P = f(), Q = f(), H = f(); g.setIndex(s.index); for (const q of ['position', 'normal', 'uv', 'aCol', 'aL']) g.setAttribute(q, s.getAttribute(q)); g.setAttribute('aP', P); g.setAttribute('aQ', Q); g.setAttribute('aH', H); g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, this.mat); mesh.frustumCulled = false; mesh.visible = false; mesh.onBeforeRender = this.light.sync; this.group.add(mesh); this.bin.push(g, s); this.b.set(p, { mesh, P, Q, H, n: 0 }); return this.ready;
  }
  begin() { for (const o of this.b.values()) o.n = 0; }
  /** `heat` 0 to 1.3: from cold to white. */
  add(p: Piece, at: THREE.Vector3, q: THREE.Quaternion, size: number, heat: number, seed: number) { const o = this.b.get(p); if (!o || o.n >= CAPS[p]) return; const i = o.n++ * 4; (o.P.array as Float32Array).set([at.x, at.y, at.z, size], i); (o.Q.array as Float32Array).set([q.x, q.y, q.z, q.w], i); (o.H.array as Float32Array).set([heat, 0, seed, 0], i); }
  flush() { for (const o of this.b.values()) { o.mesh.visible = o.n > 0; if (!o.n) continue; o.mesh.geometry.instanceCount = o.n; o.P.needsUpdate = o.Q.needsUpdate = o.H.needsUpdate = true; } }
  dispose() { for (const o of this.b.values()) o.mesh.removeFromParent(); for (const t of this.bin) t.dispose(); }
}
