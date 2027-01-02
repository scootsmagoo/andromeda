import * as THREE from 'three';
import { hsl } from '../core/math';
import { Rng } from '../core/rng';
import type { HullStyle } from '../universe/civ';
import { patchLit } from './lit';
import type { PlanetBody } from './planet';

export interface TreeSpot { x: number; y: number; z: number; s: number; seed: number; /** 0 the town's usual tree, 1 its other one. */ k: number }

type Habit = 'broad' | 'column' | 'layers' | 'weeping' | 'parasol';
/** What each people plants along its streets, and what it plants to set that off. */
const HABITS: Record<HullStyle, readonly [Habit, Habit]> = { brass: ['broad', 'column'], clean: ['broad', 'layers'], patched: ['broad', 'parasol'], crystal: ['layers', 'weeping'], organic: ['parasol', 'weeping'], iron: ['column', 'column'] };
/** One planted tree, a unit tall: a forked trunk and overlapping clumps whose edges are cut into leaves. */
function treeShape(seed: number, habit: Habit): THREE.BufferGeometry {
  const rng = new Rng(seed), p: number[] = [], n: number[] = [], a: number[] = [], idx: number[] = [];
  const limb = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r0: number, r1: number) => {
    const o = p.length / 3;
    for (let k = 0; k <= 1; k++) for (let i = 0; i < 6; i++) {
      const t = (i / 6) * 6.2832, c = Math.cos(t), s = Math.sin(t), r = k ? r1 : r0;
      p.push((k ? x1 : x0) + c * r, k ? y1 : y0, (k ? z1 : z0) + s * r);
      n.push(c, 0.1, s);
      a.push(0, 0);
    }
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; idx.push(o + i, o + 6 + i, o + j, o + j, o + 6 + i, o + 6 + j); }
  };
  limb(0, -0.05, 0, 0.01, habit === 'parasol' ? 0.62 : habit === 'layers' ? 0.8 : 0.42, 0, 0.026, 0.017);
  const fine = new THREE.IcosahedronGeometry(1, 1), rough = new THREE.IcosahedronGeometry(1, 0);
  for (let i = 0; i < 9; i++) {
    const t = i * 2.4 + rng.range(-0.4, 0.4), e = i / 8;
    // Where a clump sits, how wide it is, and how tall for its width.
    let r = i > 1 ? rng.range(0.13, 0.22) : 0, y = i > 1 ? 0.48 + 0.34 * ((i * 0.38) % 1) : i ? 0.64 : 0.82, w = i > 1 ? rng.range(0.13, 0.19) : i ? 0.25 : 0.16, tall = 0.82;
    if (habit === 'column') { r = 0.015; y = 0.16 + e * 0.72; w = 0.115 * Math.sin((0.16 + e * 0.8) * Math.PI) + 0.03; tall = 1.5; }
    else if (habit === 'layers') { r = i % 2 ? 0.1 * (1 - e) : 0.02; y = 0.27 + e * 0.6; w = 0.27 * (1.05 - e * 0.72); tall = 0.36 + e * 0.5; }
    else if (habit === 'weeping') { r = i > 2 ? 0.24 : 0.07 * i; y = i > 2 ? 0.44 + 0.06 * (i % 2) : 0.78 - i * 0.04; w = i > 2 ? 0.125 : 0.23; tall = i > 2 ? 1.9 : 0.7; }
    else if (habit === 'parasol') { r = i ? 0.17 + 0.1 * (i % 2) : 0; y = i ? 0.8 + 0.05 * (i % 2) : 0.9; w = i ? 0.17 : 0.24; tall = 0.36; }
    const x = Math.cos(t) * r, z = Math.sin(t) * r;
    if (habit !== 'column' && i > 1 && i < 6) limb(0.005, habit === 'parasol' ? 0.5 : 0.34, 0, x, y, z, 0.013, 0.005);
    const o = p.length / 3, bp = (i < 3 ? fine : rough).getAttribute('position');
    for (let k = 0; k < bp.count; k++) {
      const nx = bp.getX(k), ny = bp.getY(k), nz = bp.getZ(k), j = 1 + 0.3 * Math.sin(nx * 5 + i) * Math.sin(ny * 4 + i * 2) + 0.16 * Math.sin(nz * 7 + i * 3);
      p.push(x + nx * w * j, y + ny * w * tall * j, z + nz * w * j);
      n.push(nx * 0.75 + x * 1.4, ny * 0.75 + 0.35, nz * 0.75 + z * 1.4);
      a.push(1, 0.55 + 0.45 * Math.max(-0.5, y + ny * w * tall - 0.4) / 0.6);
      idx.push(o + k);
    }
  }
  fine.dispose();
  rough.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(a, 2));
  g.setIndex(idx);
  return g;
}

/** Trees of streets, squares and parks, planted tile by tile with the street furniture. */
export class CityTrees {
  readonly group = new THREE.Group();
  private shapes: THREE.BufferGeometry[];
  private mat: THREE.MeshStandardMaterial;
  private depth: THREE.MeshDepthMaterial;
  private tiles = new Map<number, THREE.InstancedMesh[]>();
  /** Which tree each one is, so that one can be felled. */
  private who = new WeakMap<TreeSpot, [THREE.InstancedMesh, number]>();
  private leaf: THREE.Color[];

  constructor(body: PlanetBody, style: HullStyle, detail: THREE.Texture) {
    this.shapes = HABITS[style].map((h, i) => treeShape(body.def.seed ^ (0x7e + i), h));
    const fl = body.def.flora;
    this.leaf = style === 'crystal' ? [hsl(0.76, 0.32, 0.36), hsl(0.62, 0.28, 0.4)].map((c) => new THREE.Color(...c)) : fl ? [new THREE.Color(...fl.leaf), new THREE.Color(...fl.leafAlt)] : [hsl(0.27, 0.42, 0.24), hsl(0.2, 0.46, 0.28)].map((c) => new THREE.Color(...c));
    const cut = /* glsl */ `
      if (vLeaf.x > 0.5) {
        vec3 w = pow(abs(normalize(vTn)), vec3(3.0)); w /= w.x + w.y + w.z; vec3 q = vTp * 1.6;
        float c = texture2D(uDetail, q.yz).a * w.x + texture2D(uDetail, q.xz).a * w.y + texture2D(uDetail, q.xy).a * w.z;
        q *= 3.6; float nearby = 1.0 - smoothstep(12.0, 60.0, length(vViewPosition));
        c = mix(c, 0.4 * c + 0.6 * (texture2D(uDetail, q.yz).a * w.x + texture2D(uDetail, q.xz).a * w.y + texture2D(uDetail, q.xy).a * w.z), nearby);
        float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
        if (c > mix(0.6, 0.36, smoothstep(0.35, 0.95, rim)) + 0.1 * smoothstep(20.0, 160.0, length(vViewPosition))) discard;
      }`;
    const pars = 'attribute vec2 aLeaf; varying vec2 vLeaf; varying vec3 vTp; varying vec3 vTn;';
    const vert = 'vLeaf = aLeaf; vTn = normal; vTp = position * length(instanceMatrix[1].xyz) * 0.14 + instanceMatrix[3].xyz * 0.13;';
    this.mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), body.lit, {
      key: 'citytree', uniforms: { uDetail: { value: detail } }, vertPars: pars, vertBegin: vert,
      fragPars: 'uniform sampler2D uDetail; varying vec2 vLeaf; varying vec3 vTp; varying vec3 vTn;',
      color: `${cut}
        { float v = 0.5 * texture2D(uDetail, vTp.xy * 2.1 + vTp.z).r + 0.5 * texture2D(uDetail, vTp.zy * 7.0 + vTp.x).b; diffuseColor.rgb = mix(vec3(0.085, 0.06, 0.042), vColor.rgb * (0.22 + 0.62 * vLeaf.y * vLeaf.y), vLeaf.x) * (0.25 + 1.2 * v); }`,
      normal: 'normal = normalize(vNormal);', thin: 'vec3(1.2, 1.12, 0.5) * vLeaf.x',
      // Street lamps from below, or a town's trees are holes in the night.
      emissive: '{ vec3 u = normalize(-vViewPosition - uPC); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.66, 0.32) * (1.0 - smoothstep(-0.05, 0.12, dot(u, uSunV))) * (0.1 + 0.34 * smoothstep(0.7, -0.7, dot(normalize(vNormal), u))); }',
    });
    this.mat.vertexColors = false;
    this.depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  }

  plant(key: number, anchor: THREE.Vector3, all: TreeSpot[], span: number) {
    const up = anchor.clone().normalize(), q0 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up), q = new THREE.Quaternion(), M = new THREE.Matrix4(), c = new THREE.Color(), made: THREE.InstancedMesh[] = [];
    this.shapes.forEach((shape, k) => {
      const spots = all.filter((s) => s.k === k);
      if (!spots.length) return;
      const m = new THREE.InstancedMesh(shape, this.mat, spots.length);
      spots.forEach((s, i) => {
        const r = new Rng(s.seed), w = s.s * r.range(0.8, 1.2), h = s.s * (k ? 1.15 : 1);
        q.setFromAxisAngle(up, r.range(0, 6.28)).multiply(q0);
        M.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(w, h, w));
        m.setMatrixAt(i, M);
        this.who.set(s, [m, i]);
        m.setColorAt(i, c.copy(this.leaf[k]!).lerp(this.leaf[1 - k]!, r.next() * 0.6).multiplyScalar(r.range(0.6, 1.05)));
      });
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), span);
      m.position.copy(anchor);
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      m.receiveShadow = true;
      m.customDepthMaterial = this.depth;
      made.push(m);
      this.group.add(m);
    });
    this.tiles.set(key, made);
  }
  /** Takes a tree out of its row and hands it back by itself, standing at nothing. */
  fell(s: TreeSpot): THREE.InstancedMesh | null {
    const q = this.who.get(s);
    if (!q) return null;
    const [m, i] = q, one = new THREE.InstancedMesh(m.geometry, this.mat, 1), r = new Rng(s.seed), w = s.s * r.range(0.8, 1.2), h = s.s * (s.k ? 1.15 : 1), c = new THREE.Color();
    one.setMatrixAt(0, new THREE.Matrix4().makeScale(w, h, w)); m.getColorAt(i, c); one.setColorAt(0, c);
    one.receiveShadow = one.castShadow = true; one.customDepthMaterial = this.depth; one.frustumCulled = false;
    m.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); m.instanceMatrix.needsUpdate = true;
    return one;
  }
  /** Shadows only matter close by. */
  sweep(f: THREE.Vector3) {
    for (const t of this.tiles.values()) for (const m of t) m.castShadow = m.position.distanceTo(f) < 700;
  }
  clear(key: number) {
    for (const m of this.tiles.get(key) ?? []) { this.group.remove(m); m.dispose(); }
    this.tiles.delete(key);
  }
  dispose() {
    for (const k of [...this.tiles.keys()]) this.clear(k);
    this.shapes.forEach((g) => g.dispose());
    this.mat.dispose();
    this.depth.dispose();
  }
}
