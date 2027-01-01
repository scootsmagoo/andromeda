import * as THREE from 'three';
import { TAU, clamp, lerp, smoothstep, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import { KIND, SIZE, type Kind, type Plan, type Wreck } from '../../game/wilds/kraken/plan';
import { buildHull, buildMini, colours, shipSkin, type ShipClass } from '../hulls';
import { K, Kit, hullUniforms, livery, oval, type Ring } from '../stationkit';
import type { World } from '../world';
import { belong, type Gloom } from './kraken-skin';

/** Nine hundred ships that did not get where they were going. Near ones have all their windows; far ones are the right shape and colour. */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const RUST: Rgb[] = [[0.24, 0.12, 0.075], [0.16, 0.15, 0.15], [0.3, 0.27, 0.22], [0.1, 0.13, 0.16]];

/** Keeps only the triangles that pass. */
function cut(k: Kit, keep: (x: number, y: number, z: number) => boolean) { let n = 0; const { idx, pos } = k; for (let i = 0; i < k.ni; i += 3) { let x = 0, y = 0, z = 0; for (let j = 0; j < 3; j++) { const v = idx[i + j]! * 3; x += pos[v]! / 3; y += pos[v + 1]! / 3; z += pos[v + 2]! / 3; } if (keep(x, y, z)) { idx[n] = idx[i]!; idx[n + 1] = idx[i + 1]!; idx[n + 2] = idx[i + 2]!; n += 3; } } k.ni = n; }
/** Half a warship, open where the other half was. */
function broken(far: boolean): Kit {
  const k = new Kit(), rng = new Rng(77), src = far ? buildMini('capital', 2) : buildHull('capital', 2, 0, false).geo; k.merge(src, new THREE.Matrix4().makeTranslation(0, 0, -200));
  const jag = (x: number, y: number) => -240 + 34 * Math.sin(x * 0.11 + 1) + 26 * Math.sin(y * 0.17) + 18 * Math.sin((x + y) * 0.37); if (!far) cut(k, (x, y, z) => z > jag(x, y)); else cut(k, (_x, _y, z) => z > -260);
  for (let d = -3; d <= 3; d++) { const w = 62 * Math.sqrt(1 - (d / 4) ** 2), l = rng.range(30, 95); k.mat(RUST[(d + 3) % 4]!, d % 2 ? K.windows : K.metal, d).box(rng.range(-6, 6), d * 13, -225 + l * 0.3, w * 2 * rng.range(0.8, 1), 2.4, l + 40); }
  if (!far) for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, x = Math.cos(a) * 62, y = Math.sin(a) * 44; k.mat([0.12, 0.1, 0.09], K.metal, i).bar([x, y, -170], [x * rng.range(0.85, 1.25), y * rng.range(0.85, 1.25), -250 - rng.range(0, 70)], 3.2); if (i % 5 === 0) k.glow([1, 0.35, 0.1], 5).box(x * 0.7, y * 0.7, -214, 5, 1.5, 5); }
  return k;
}
/** What is left when everything that could be unbolted has been. */
function ribs(far: boolean): Kit {
  const k = new Kit(), rng = new Rng(5), n = far ? 9 : 17, seg = far ? 3 : 13; k.mat([0.17, 0.13, 0.11], K.hull, 3).box(0, -13, 0, 24, 26, 1040); k.mat([0.1, 0.1, 0.1], K.metal).box(0, 16, 60, 9, 9, 860);
  for (let i = 0; i < n; i++) {
    const z = lerp(-500, 490, i / (n - 1)), R = 58 + 78 * Math.sin((Math.PI * (i + 2)) / (n + 4)), gone = rng.range(0.15, 1.5), lean = rng.range(-0.1, 0.1); k.mat(RUST[i % 4]!, K.hull, i);
    for (const s of [-1, 1]) { let p: Ring[0] | null = null; for (let j = 0; j <= seg; j++) { const a = -Math.PI / 2 + (j / seg) * (Math.PI - (s > 0 ? gone : gone * 0.5)), x = s * Math.cos(a) * R, y = Math.sin(a) * R * 0.92 + R * 0.75, q: Ring[0] = [x, y, z + y * lean]; if (p) k.bar(p, q, 7.5, 11); p = q; } }
    if (!far && i < n - 1) for (let j = 0; j < 5; j++) if (rng.chance(0.4)) { const s = rng.chance(0.5) ? 1 : -1, a = -1.2 + j * 0.42; k.mat(RUST[(i + j) % 4]!, rng.chance(0.3) ? K.windows : K.hull, i * 7 + j).at(s * Math.cos(a) * (R + 5), Math.sin(a) * R * 0.92 + R * 0.75, z + 30, () => { k.box(0, -14, 0, 3, 30, 56); }, 0, 0, s * (Math.PI / 2 - a) * -0.8 + 1.2 * s); }
  }
  return k;
}
/** Three quarters of a ring somebody used to live in. */
function wheel(far: boolean): Kit {
  const k = new Kit(), rng = new Rng(9), n = 26, R = 700, L = livery(null); const at = (a: number, r: number): Ring[0] => [Math.cos(a) * r, Math.sin(a) * r, 0];
  for (let i = 0; i < n; i++) { if (i > 19 && i < 24) continue; const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, rings: Ring[] = [a, (a + b) / 2, b].map((t) => { const c = Math.cos(t), s = Math.sin(t); return oval(0, 64, 46, 0, 3.4, far ? 6 : 12, 0, 0.5).map(([x, y]) => [c * (R + y), s * (R + y), x] as Ring[0]); }); k.mat(i % 5 === 2 ? L.alt : L.main, i % 4 === 3 ? K.hull : K.windows, i).loft(rings, { crease: 0.6, caps: i === 19 || i === 24 }); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.2; if (i === 5) continue; k.mat(L.steel, K.hull, i); const e = i === 4 ? 380 : R - 30; if (far) k.bar(at(a, 60), at(a, e), 26); else k.truss(at(a, 60), at(a, e), 26, 4); }
  k.mat(L.main, K.windows, 3); k.at(0, 0, -150, () => { k.lathe([[0, 0], [60, 10], [84, 60], [84, 240], [50, 290], [20, 300], [20, 380], [0, 384]], far ? 8 : 18); }, 0, Math.PI / 2); k.glow([1, 0.7, 0.4], 6); for (let i = 0; i < 5; i++) if (rng.chance(0.7)) k.box(Math.cos(i) * 60, Math.sin(i) * 60, 152, 7, 7, 5);
  return k;
}
/** A tanker with both ends off. Room in it for a small ship and a deep breath. */
function hulk(): Kit {
  const k = new Kit(), rng = new Rng(21), n = 14, m = 12, R = 140, Z = 640; const w = 2 * R * Math.tan(Math.PI / n) * 1.03;
  for (let j = 0; j < m; j++) { const z = lerp(-Z, Z, (j + 0.5) / m); for (let i = 0; i < n; i++) { if (rng.chance(j === 0 || j === m - 1 ? 0.45 : 0.13)) continue; const a = (i / n) * TAU; k.mat(RUST[(i + j * 3) % 4]!, rng.chance(0.2) ? K.windows : K.hull, i + j * 20).at(Math.cos(a) * R, Math.sin(a) * R, z, () => { k.box(0, -5, 0, w, 10, (Z * 2) / m - 3); }, 0, 0, a - Math.PI / 2); } }
  for (let j = 0; j <= m; j++) { const z = lerp(-Z, Z, j / m); for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; k.mat([0.11, 0.1, 0.1], K.metal).bar([Math.cos(a) * 126, Math.sin(a) * 126, z], [Math.cos(b) * 126, Math.sin(b) * 126, z], 9); if (i % 7 === (j * 2) % 7) k.glow(j % 3 ? [1, 0.55, 0.2] : [0.4, 0.8, 1], 9).box(Math.cos(a) * 119, Math.sin(a) * 119, z, 3, 3, 16); } }
  return k;
}
const MINI: Partial<Record<Kind, [ShipClass, number]>> = { capital: ['capital', 3], hauler: ['hauler', 1], barge: ['barge', 0], freighter: ['freighter', 4], courier: ['courier', 2] };

/** Years of it: the paint has gone brown and grey, whoever's it was. */
function old<T extends THREE.MeshStandardMaterial>(m: T): T { const was = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m); m.onBeforeCompile = (s, r) => { was(s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', 'if (gKind != 3.0 && gKind != 14.0) { float ln = dot(diffuseColor.rgb, vec3(0.34)), ru = texture2D(uDetail, vLP.zx / 90.0 + vInst.z * 3.0).r; diffuseColor.rgb = mix(vec3(ln) * mix(vec3(0.95, 0.92, 0.9), vec3(1.2, 0.72, 0.46), smoothstep(0.42, 0.62, ru)), diffuseColor.rgb, 0.36) * 1.05; }\n#include <lights_physical_fragment>'); }; m.customProgramCacheKey = () => `${key()}-old`; return m; }
interface Group { near: THREE.InstancedMesh; far: THREE.InstancedMesh; n: number; f: number }
const m4 = new THREE.Matrix4(), sc = V(), e = V();
export class Wrecks {
  readonly group = new THREE.Group(); private g = new Map<Kind, Group>(); private made: { dispose(): void }[] = []; private bits: THREE.InstancedMesh; private from: { w: Wreck; off: V3; s: V3; q: THREE.Quaternion }[] = []; private last = V(1e12, 0, 0); private faced = V(); private near2: number;
  /** A place has changed: everything is laid out again next time. */ dirty = true;
  static *build(world: World, gloom: Gloom, plan: Plan): Generator<void, Wrecks> {
    const w = new Wrecks(world, gloom, plan);
    for (const kind of KIND) { const mini = MINI[kind], near = mini ? buildHull(mini[0], mini[1], 0, false).geo : kind === 'broken' ? broken(false) : kind === 'ribs' ? ribs(false) : kind === 'wheel' ? wheel(false) : hulk(); yield; const far = mini ? buildMini(mini[0], mini[1]) : kind === 'broken' ? broken(true) : kind === 'ribs' ? ribs(true) : kind === 'wheel' ? wheel(true) : hulk(); w.put(kind, near.build(), far.build()); yield; }
    w.scatter(world); return w;
  }
  private grown = 1; private mat: THREE.MeshStandardMaterial; private time: THREE.IUniform;
  private constructor(world: World, gloom: Gloom, private plan: Plan) {
    const u = hullUniforms(world.tex.detail, colours(3), null); this.time = u.uTime!; this.mat = belong(old(shipSkin(world.lit, u)), gloom, true); this.made.push(this.mat); this.near2 = (world.least ? 1500 : world.quality === 'low' ? 2400 : world.quality === 'medium' ? 3200 : 5200) ** 2;
    this.bits = null as unknown as THREE.InstancedMesh;
  }
  private put(kind: Kind, near: THREE.BufferGeometry, far: THREE.BufferGeometry) {
    const all = this.plan.wrecks.filter((q) => q.kind === kind).length, cap = Math.max(4, all + 4), mk = (g: THREE.BufferGeometry, n: number) => { g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)); const m = new THREE.InstancedMesh(g, this.mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; this.group.add(m); this.made.push(g, m); return m; };
    this.g.set(kind, { near: mk(near, cap), far: mk(far, cap), n: 0, f: 0 });
  }
  /** Crates and plates that came out of them. */
  private scatter(world: World) {
    const rng = new Rng(this.plan.seed ^ 0x51), hosts = this.plan.wrecks.filter((w) => w.kind !== 'courier'), n = Math.round((world.least ? 700 : world.quality === 'low' ? 1300 : 2600)), k = new Kit(); k.mat([0.22, 0.16, 0.12], K.box, 1).box(0, -0.5, 0, 1, 1, 1);
    const g = k.build(), inst = new Float32Array(n * 4), m = new THREE.InstancedMesh(g, this.mat, n); this.made.push(g, m);
    for (let i = 0; i < n; i++) { const w = rng.pick(hosts), r = SIZE[w.kind][0] * w.s, plate = rng.chance(0.4), s = rng.range(7, 19) * (rng.chance(0.08) ? 3 : 1); this.from.push({ w, off: V(rng.gauss(), rng.gauss(), rng.gauss()).multiplyScalar(r * 0.45 + 60), s: plate ? V(s * 1.8, s * 0.12, s * 2.3) : V(s, s, s * 2.4), q: new THREE.Quaternion(rng.gauss(), rng.gauss(), rng.gauss(), rng.gauss() + 0.01).normalize() }); inst.set([0, 0, rng.next(), rng.range(0.1, 0.8)], i * 4); m.setColorAt(i, new THREE.Color().setRGB(1, 1, 1)); }
    m.instanceColor = null; g.setAttribute('aInst', new THREE.InstancedBufferAttribute(inst, 4)); m.frustumCulled = false; this.bits = m; this.group.add(m);
  }
  /** Whether the loose bits are worth drawing. */
  crumbs(on: boolean) { this.bits.visible = on; }
  private write(w: Wreck, m: THREE.InstancedMesh, i: number) { m4.compose(w.pos, w.quat, sc.setScalar(w.gone ? 1e-3 : w.s > 3.7 || w.loose ? w.s : w.s * this.grown)); m.setMatrixAt(i, m4); (m.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute).setXYZW(i, w.lit > 0.9 ? 0.6 : 0, w.lit * 0.8, w.seed, lerp(0.85, 0.3, clamp(w.lit, 0, 1))); }
  /** `look` is which way the camera faces: what is well behind it is not drawn. */
  update(cam: V3, look: V3, time: number) {
    this.time.value = time % 3600; /* From far off they are drawn bigger than they are, or they would be crumbs. */ this.grown = 1 + 1.3 * smoothstep(23e3, 37e3, cam.length()); const redo = this.dirty || cam.distanceToSquared(this.last) > 200 ** 2 || look.dot(this.faced) < 0.99;
    if (redo) {
      for (const q of this.g.values()) q.n = q.f = 0;
      for (const w of this.plan.wrecks) if (!w.loose) { const q = this.g.get(w.kind)!, reach = SIZE[w.kind][0] * w.s, l = e.copy(w.pos).sub(cam).length(), d = Math.max(0, l - reach); if (e.dot(look) < l * 0.36 - reach * 1.6 - 260) continue; if (d * d < this.near2 * (reach > 300 ? 2 : 1)) this.write(w, q.near, q.n++); else this.write(w, q.far, q.f++); }
      if (this.dirty) { for (let i = 0; i < this.from.length; i++) { const b = this.from[i]!; m4.compose(e.copy(b.w.pos).add(b.off), b.q, b.w.gone ? sc.setScalar(1e-3) : b.s); this.bits.setMatrixAt(i, m4); } this.bits.instanceMatrix.needsUpdate = true; }
      this.dirty = false; this.last.copy(cam); this.faced.copy(look);
    }
    for (const q of this.g.values()) { q.near.count = q.n; q.far.count = q.f; }
    let any = redo; for (const w of this.plan.wrecks) if (w.loose) { const q = this.g.get(w.kind)!; if (q.near.count < q.near.instanceMatrix.count) this.write(w, q.near, q.near.count++); any = true; }
    if (any) for (const q of this.g.values()) for (const m of [q.near, q.far]) { m.instanceMatrix.needsUpdate = true; (m.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute).needsUpdate = true; m.visible = m.count > 0; }
  }
  dispose() { this.group.removeFromParent(); for (const m of this.made) m.dispose(); }
}
