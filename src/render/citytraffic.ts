import * as THREE from 'three';
import type { Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { Faction } from '../universe/civ';
import { DISTRICT, Skin, cellHash, domeHeight, roadHalf, type CityLayout } from '../universe/citylayout';
import { dirToFace, faceDir } from '../universe/cubesphere';
import { PrismBag, cityMaterial, freeTile, type KitUniforms } from './citykit';
import { FxFollow, SlowWork } from './life';
import { patchLit } from './lit';
import type { PlanetBody } from './planet';
import { DEPTH_GLSL, LIT_PARS } from './shaders/common';
import type { World } from './world';

const TILE = 8, REACH = 3400, FLOATS = 16;

/** A small flying car, nose toward +z, metres: a soft shell lofted through a few sections. */
function carShape(n: number, keep: readonly number[]): THREE.BufferGeometry {
  // Position along, half width, floor, roof.
  const S = [[-2.6, 0.62, 0.42, 0.9], [-2.45, 0.86, 0.3, 1.02], [-1.4, 0.97, 0.22, 1.32], [-0.2, 0.98, 0.2, 1.42], [0.9, 0.95, 0.2, 1.12], [2.2, 0.84, 0.26, 0.76], [2.62, 0.6, 0.36, 0.62]].filter((_, i) => keep.includes(i)) as [number, number, number, number][];
  const p: number[] = [], idx: number[] = [];
  for (const [z, w, y0, y1] of S) for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * 6.2832, c = Math.cos(a), s = Math.sin(a), k = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.62);
    p.push(k(c) * w * (s > 0 ? 1 - 0.22 * s : 1), (y0 + y1) / 2 + k(s) * (y1 - y0) * 0.5, z);
  }
  for (let r = 0; r + 1 < S.length; r++) for (let i = 0; i < n; i++) {
    const a = r * n + i, b = r * n + ((i + 1) % n), c = a + n, d = b + n;
    idx.push(a, b, c, b, d, c);
  }
  for (let i = 1; i + 1 < n; i++) { idx.push(0, i + 1, i); const e = (S.length - 1) * n; idx.push(e, e + i, e + i + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

interface Tile { group: THREE.Group; geos: THREE.InstancedBufferGeometry[]; parked: THREE.Mesh | null; dead: boolean }

/** Cars in the lanes between towers, parked ones along the kerb, freight overhead, and the glass over airless towns. */
export class CityTraffic {
  private root = new THREE.Group();
  private sky: FxFollow;
  private shape = carShape(12, [0, 1, 2, 3, 4, 5, 6]);
  /** For the ones overhead. */
  private light = carShape(8, [0, 1, 3, 5, 6]);
  private mat: THREE.MeshStandardMaterial;
  private tiles = new Map<number, Tile>();
  private work = new SlowWork();
  private last = new THREE.Vector3(1e12, 0, 0);
  private hull: { mat: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } | null = null;
  private hullGeos: THREE.BufferGeometry[] = [];
  private barges: THREE.Group[] = [];
  private domes: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private d: Vec3 = [0, 0, 0];
  private e: Vec3 = [0, 0, 0];
  private vx = new THREE.Vector3();
  private vy = new THREE.Vector3();
  private vz = new THREE.Vector3();

  constructor(private world: World, private body: PlanetBody, private layout: CityLayout, private faction: Faction, kit: KitUniforms) {
    body.group.add(this.root);
    this.sky = new FxFollow(body.group);
    world.fx.add(this.sky);
    this.mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.35 }), body.lit, {
      key: 'citycar', uniforms: { uClock: kit.uClock, uCLight: kit.uCLight, uHull: { value: new THREE.Color(...faction.hull) } },
      vertPars: /* glsl */ `
        attribute vec4 aA, aB, aU, aK; uniform float uClock; uniform vec3 uSunV, uPC; varying vec3 vL; varying vec4 vK; varying float vFar;
        mat3 carM; vec3 carO; float carS;
        void carPlace() {
          float parked = step(1e5, aB.w), t = parked > 0.5 ? aA.w : fract(aA.w + uClock / aB.w);
          vec3 F = normalize(aB.xyz), U = normalize(aU.xyz - F * dot(F, aU.xyz)); carM = mat3(cross(U, F), U, F);
          carO = aA.xyz + aB.xyz * t + U * (sin(uClock * 0.7 + aK.x * 40.0) * 0.4 * (1.0 - parked));
          vec3 v = (modelViewMatrix * vec4(carO, 1.0)).xyz; vFar = length(v); vec3 q = v - uPC;
          float night = 1.0 - smoothstep(-0.05, 0.12, dot(q, uSunV) / length(q));
          // Headlights stay visible long after the car itself is too small to see.
          carS = mix(clamp(vFar / 1500.0, 1.0, 1.9), clamp(vFar / 620.0, 1.0, 4.5), night) * aU.w * (1.0 - smoothstep(0.8, 1.0, vFar / (parked > 0.5 ? 640.0 : ${REACH}.0)));
        }`,
      vertNormal: 'carPlace(); objectNormal = carM * objectNormal; vL = position; vK = aK;',
      vertBegin: 'transformed = carO + carM * (position * carS);',
      fragPars: 'uniform vec3 uCLight, uHull; varying vec3 vL; varying vec4 vK; varying float vFar; float cGlass; vec3 cGlow;',
      color: /* glsl */ `
        {
          float s = vK.x; vec3 q = -vViewPosition - uPC; float night = 1.0 - smoothstep(-0.05, 0.12, dot(q, uSunV) / length(q));
          vec3 paint = s < 0.34 ? vec3(0.5, 0.51, 0.52) : s < 0.5 ? vec3(0.035, 0.037, 0.042) : s < 0.66 ? uHull * 0.8 : s < 0.78 ? vec3(0.3, 0.05, 0.035) : s < 0.9 ? vec3(0.05, 0.13, 0.22) : vec3(0.55, 0.36, 0.08);
          cGlass = smoothstep(0.84, 0.9, vL.y + 0.1 * smoothstep(0.8, 1.7, vL.z)) * smoothstep(1.38, 1.3, vL.y) * smoothstep(-2.2, -2.0, vL.z);
          diffuseColor.rgb = mix(paint, vec3(0.02, 0.024, 0.028), cGlass) * mix(0.35, 1.0, smoothstep(0.2, 0.5, vL.y));
          float band = smoothstep(0.42, 0.47, vL.y) * smoothstep(0.68, 0.62, vL.y), on = vK.y * mix(0.35, 1.0, night);
          float far = smoothstep(150.0, 900.0, vFar);
          cGlow = vec3(1.0, 0.93, 0.82) * smoothstep(2.3, 2.45, vL.z) * mix(band * smoothstep(0.25, 0.4, abs(vL.x)), 1.0, far) * 9.0 * on;
          cGlow += vec3(1.0, 0.05, 0.025) * smoothstep(-2.42, -2.5, vL.z) * mix(smoothstep(0.55, 0.6, vL.y) * smoothstep(0.8, 0.74, vL.y), 1.0, far) * 5.0 * on;
          cGlow += uCLight * smoothstep(0.3, 0.22, vL.y) * 0.5 * on;
        }`,
      rough: 'roughnessFactor = mix(0.32, 0.08, cGlass);', emissive: 'totalEmissiveRadiance += cGlow;',
    });
    if (layout.world) this.freight(kit);
    for (const c of layout.terrain.cities) if (c.dome) this.dome(c);
  }

  update(_dt: number, time: number, f: THREE.Vector3, near: boolean) {
    this.root.visible = near;
    for (const d of this.domes) d.visible = near;
    if (!near) return;
    if (this.last.distanceToSquared(f) > 150 * 150) {
      this.last.copy(f);
      this.sweep(f);
    }
    this.work.run(2);
    if (this.barges.length) this.fly(time, f);
  }

  // Cars.

  private sweep(f: THREE.Vector3) {
    const L = this.layout, R = L.R, r = f.length(), up = f.clone().divideScalar(r), h = r - R - this.body.heightAt(up);
    const want = new Set<number>(), side = (TILE * R * Math.PI * 0.5) / L.N, near = new Map<number, number>();
    if (h < REACH) {
      const e = new THREE.Vector3(Math.abs(up.y) < 0.9 ? 0 : 1, Math.abs(up.y) < 0.9 ? 1 : 0, 0).cross(up).normalize(), n = up.clone().cross(e), q = new THREE.Vector3(), flat = Math.sqrt(REACH * REACH - Math.max(h, 0) ** 2), m = Math.ceil(flat / (side * 0.45));
      for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) {
        const d = Math.hypot(i, j) * side * 0.45;
        if (d > flat) continue;
        q.copy(up).addScaledVector(e, (i * side * 0.45) / R).addScaledVector(n, (j * side * 0.45) / R).normalize();
        if (!L.world && !L.terrain.cityAt(q.x, q.y, q.z, 1.2)) continue;
        const c = dirToFace(q.x, q.y, q.z), last = L.N / TILE - 1, k = (c.face * 8192 + Math.min(last, Math.floor(((c.u + 1) * L.N) / 2 / TILE))) * 8192 + Math.min(last, Math.floor(((c.v + 1) * L.N) / 2 / TILE));
        want.add(k);
        near.set(k, Math.min(near.get(k) ?? 1e9, d));
      }
    }
    for (const [k, t] of this.tiles) if (!want.has(k)) {
      this.drop(t);
      this.tiles.delete(k);
    }
    for (const k of want) if (!this.tiles.has(k)) {
      const t: Tile = { group: new THREE.Group(), geos: [], parked: null, dead: false };
      this.tiles.set(k, t);
      this.work.add(this.fill(k, t));
    }
    for (const [k, t] of this.tiles) if (t.parked) t.parked.visible = near.get(k)! + h < side * 0.6 + 650;
  }

  private *fill(key: number, t: Tile): Generator<void, void> {
    const L = this.layout, N = L.N, T = L.terrain, face = Math.floor(key / 67108864), x0 = (Math.floor(key / 8192) % 8192) * TILE, y0 = (key % 8192) * TILE;
    const dir = (cx: number, cy: number): Vec3 => faceDir(face, (cx * 2) / N - 1, (cy * 2) / N - 1, [0, 0, 0]);
    const c = dir(x0 + TILE / 2, y0 + TILE / 2), anchor = c.map((v) => v * L.R) as Vec3, out: number[] = [], still: number[] = [];
    const pos = (d: Vec3, h: number): Vec3 => [d[0] * (L.R + h) - anchor[0], d[1] * (L.R + h) - anchor[1], d[2] * (L.R + h) - anchor[2]];
    for (let axis = 0; axis < 2; axis++) for (let i = 0; i < TILE; i++) {
      const line = (axis ? y0 : x0) + i, w = roadHalf(line), h = cellHash(face + 100 + axis, line, 7, N), rnd = (h & 255) / 255;
      const levels = L.world ? (w > 15 ? [44, 78, 130, 215] : w > 8 ? [36, 64] : rnd < 0.4 ? [22 + rnd * 20] : []) : w > 8 ? [30, 48] : rnd < 0.22 ? [22] : [];
      if (!levels.length) continue;
      const a = axis ? dir(x0, line) : dir(line, y0), b = axis ? dir(x0 + TILE, line) : dir(line, y0 + TILE);
      if (!L.world && !(axis ? L.skyline(face, x0, line) && L.skyline(face, x0 + TILE - 1, line) : L.skyline(face, line, y0) && L.skyline(face, line, y0 + TILE - 1))) continue;
      const ga = T.height(...a), gb = T.height(...b);
      for (let v = 0; v < levels.length; v++) for (const s of [1, -1]) {
        const p = pos(s > 0 ? a : b, (s > 0 ? ga : gb) + levels[v]! + s * 1.6), q = pos(s > 0 ? b : a, (s > 0 ? gb : ga) + levels[v]! + s * 1.6), D: Vec3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
        const l = Math.hypot(...D), sx = (D[1] * c[2] - D[2] * c[1]) / l, sy = (D[2] * c[0] - D[0] * c[2]) / l, sz = (D[0] * c[1] - D[1] * c[0]) / l, off = Math.min(w * 0.55, 6.5);
        const n = Math.round((w > 15 ? 17 : w > 8 ? 12 : 6) * (L.world ? 1 : 0.45)), period = w > 15 ? 30 : w > 8 ? 40 : 50;
        // Same cars at the same phase on every stretch of a line, so one leaves as its twin arrives.
        const r = new Rng(hash32(h, v, s));
        for (let k = 0; k < n; k++) {
          const lane = off + r.range(-1.4, 1.4);
          out.push(p[0] + sx * lane, p[1] + sy * lane, p[2] + sz * lane, (k + r.range(0, 0.8)) / n, D[0], D[1], D[2], period, c[0], c[1], c[2], r.range(0.9, 1.5) * (r.chance(0.1) ? 1.9 : 1), r.next(), 1, 0, 0);
        }
      }
    }
    yield;
    // Kerbside.
    for (let i = 0; i < TILE; i++) {
      for (let j = 0; j < TILE; j++) {
        if (t.dead) return;
        const o = L.block(face, x0 + i, y0 + j);
        if (!o) continue;
        const r = new Rng(hash32(o.key, 0xca5)), g = [0, 0, 0, 0];
        if (L.world) for (let k = 0; k < 4; k++) {
          const d = dir(o.cx + (k & 1), o.cy + (k >> 1));
          g[k] = T.height(...d) - o.ground;
        }
        const base = pos(o.dir, o.ground);
        for (let side = 0; side < 4; side++) {
          const along = side < 2, s = side & 1 ? 1 : -1, w = roadHalf(along ? o.cx + (side & 1) : o.cy + (side & 1)), len = along ? o.lv : o.lu, wide = along ? o.lu : o.lv;
          const at = s * (wide / 2 - w + 1.35);
          for (let q = -len / 2 + 30; q < len / 2 - 30; q += 6.6) {
            if (!r.chance(L.world ? 0.42 : 0.3)) continue;
            const px = along ? at : q, pz = along ? q : at, u = px / o.lu + 0.5, v = pz / o.lv + 0.5, h = (g[0]! * (1 - u) + g[1]! * u) * (1 - v) + (g[2]! * (1 - u) + g[3]! * u) * v - 0.12;
            const f = along ? o.ev : o.eu, turn = s * (along ? 1 : -1);
            still.push(base[0] + o.eu[0] * px + o.ev[0] * pz + o.dir[0] * h, base[1] + o.eu[1] * px + o.ev[1] * pz + o.dir[1] * h, base[2] + o.eu[2] * px + o.ev[2] * pz + o.dir[2] * h, 0, f[0] * turn, f[1] * turn, f[2] * turn, 1e6, c[0], c[1], c[2], r.range(0.88, 1.06), r.next(), 0, 0, 0);
          }
        }
      }
      yield;
    }
    if (t.dead) return;
    const mesh = (data: number[], shape: THREE.BufferGeometry) => {
      const g = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(data), FLOATS);
      g.index = shape.index;
      for (const k of ['position', 'normal']) g.setAttribute(k, shape.getAttribute(k));
      ['aA', 'aB', 'aU', 'aK'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
      g.instanceCount = data.length / FLOATS;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1500);
      t.geos.push(g);
      const m = new THREE.Mesh(g, this.mat);
      m.receiveShadow = true;
      t.group.add(m);
      return m;
    };
    if (out.length) mesh(out, this.light);
    if (still.length) t.parked = mesh(still, this.shape);
    if (t.parked) t.parked.visible = false;
    t.group.position.set(...anchor);
    this.root.add(t.group);
    this.last.setScalar(1e12);
  }

  private drop(t: Tile) {
    t.dead = true;
    this.root.remove(t.group);
    for (const g of t.geos) {
      g.deleteAttribute('position');
      g.deleteAttribute('normal');
      g.setIndex(null);
      g.dispose();
    }
  }

  // Freight.

  /** A hauler a quarter of a kilometre long, built from the same prisms as the city. */
  private freight(kit: KitUniforms) {
    this.hull = cityMaterial(this.body.lit, kit, 24_000, 30_000, false);
    this.hull.mat.side = THREE.DoubleSide;
    const X = [1, 0, 0], Z = [0, 0, -1], f = this.faction, r = new Rng(hash32(this.body.def.seed, 0xba6e)), bag = new PrismBag(false);
    const add = (x: number, z: number, hx: number, hz: number, b: number, t: number, n: number, tp: number, sk: Parameters<PrismBag['add']>[11], c: readonly number[], w = 0) => bag.add(x, 0, z, X, hx, Z, hz, b, t, n, tp, sk, r.seed(), c[0]!, c[1]!, c[2]!, w);
    const hull = f.hull.map((v) => v * 0.7), dark = [0.07, 0.07, 0.075];
    add(0, 0, 9, 1.7, 0.1, 9, 4, 14, Skin.Metal, dark);
    add(0, 0, 126, 24, 9, 24, 4, 1, Skin.Industrial, hull);
    add(0, 0, 131, 21, 13, 19, 4, 1, Skin.Metal, dark);
    for (let i = -4; i <= 3; i++) for (const s of [-1, 1]) {
      const h = r.range(9, 17);
      if (r.chance(0.86)) add(i * 25 + 8, s * 11.5, 11.4, 10.4, 24, 24 + h, 4, 1, r.chance(0.7) ? Skin.Industrial : Skin.Metal, [r.range(0.15, 0.5), r.range(0.14, 0.34), r.range(0.1, 0.3)]);
    }
    add(112, 0, 11, 19, 24, 42, 4, 0.9, Skin.Ribbon, hull);
    add(114, 0, 7, 13, 42, 50, 4, 0.92, Skin.Curtain, hull);
    add(116, 6, 0.6, 0.6, 50, 72, 8, 0.4, Skin.Metal, dark);
    for (const s of [-1, 1]) {
      add(-132, s * 13, 6, 8, 11, 22, 8, 0.9, Skin.Metal, dark);
      add(-138.4, s * 13, 0.5, 5.6, 13, 20, 4, 1, Skin.Lamp, f.light, 4);
      for (let i = -4; i <= 4; i++) add(i * 27, s * 24.4, 0.5, 0.25, 12, 12.7, 4, 1, Skin.Lamp, i === 4 ? [1, 0.1, 0.05] : [1, 0.85, 0.65], 9);
    }
    const { full } = bag.meshes(this.hull, 160, this.hullGeos);
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      for (const m of full) {
        const c = m.clone();
        c.matrixAutoUpdate = true;
        g.add(c);
      }
      g.matrixAutoUpdate = false;
      g.visible = false;
      this.root.add(g);
      this.barges.push(g);
    }
  }

  /** Barges keep to the boulevards, one every dozen kilometres or so. */
  private fly(time: number, f: THREE.Vector3) {
    const L = this.layout, N = L.N, r = f.length(), at = dirToFace(f.x / r, f.y / r, f.z / r), P = [((at.u + 1) * N) / 2, ((at.v + 1) * N) / 2], gap = 64;
    let n = 0;
    for (let axis = 0; axis < 2; axis++) for (let l = Math.round(P[axis]! / DISTRICT) - 2; l <= Math.round(P[axis]! / DISTRICT) + 2; l++) {
      if (l <= 0 || l * DISTRICT >= N) continue;
      const way = l & 1 ? 1 : -1, shift = (time * 0.17) % N, along = P[1 - axis]!;
      for (let k = Math.ceil((along - 80 - way * shift) / gap); k * gap + way * shift < along + 80 && n < this.barges.length; k++) {
        const slot = ((k % (N / gap)) + N / gap) % (N / gap) | 0, h = cellHash(at.face + 120 + axis, l, slot, N);
        if ((h & 255) > 120) continue;
        const s = k * gap + way * shift;
        if (s < 1 || s > N - 1) continue;
        const a = (axis ? s : l * DISTRICT) * 2 / N - 1, b = (axis ? l * DISTRICT : s) * 2 / N - 1, e = 0.5 / N;
        faceDir(at.face, a, b, this.d);
        faceDir(at.face, a + (axis ? e * way : 0), b + (axis ? 0 : e * way), this.e);
        const alt = L.R + L.terrain.height(this.d[0], this.d[1], this.d[2], 4000) + 330 + ((h >>> 8) & 255) * 2.2;
        this.vy.set(...this.d);
        this.vx.set(this.e[0] - this.d[0], this.e[1] - this.d[1], this.e[2] - this.d[2]);
        this.vx.addScaledVector(this.vy, -this.vx.dot(this.vy)).normalize();
        this.vz.crossVectors(this.vx, this.vy);
        const g = this.barges[n++]!;
        g.matrix.makeBasis(this.vx, this.vy, this.vz).setPosition(this.d[0] * alt, this.d[1] * alt, this.d[2] * alt);
        g.visible = true;
      }
    }
    for (; n < this.barges.length; n++) this.barges[n]!.visible = false;
  }

  // Domes.

  private dome(c: { x: number; y: number; z: number; h: number; radius: number; seed: number }) {
    const R = this.layout.R, H = domeHeight(c), p: number[] = [], q: number[] = [], idx: number[] = [], A = 96, B = 26;
    const up = new THREE.Vector3(c.x, c.y, c.z), e = new THREE.Vector3(Math.abs(up.y) < 0.9 ? 0 : 1, Math.abs(up.y) < 0.9 ? 1 : 0, 0).cross(up).normalize(), n = up.clone().cross(e), v = new THREE.Vector3(), centre = up.clone().multiplyScalar(R + c.h);
    for (let j = 0; j <= B; j++) {
      const t = Math.sin((j / B) * Math.PI * 0.5), y = H * Math.cos((j / B) * Math.PI * 0.5) - (j === B ? 12 : 0);
      for (let i = 0; i <= A; i++) {
        const a = (i / A) * 6.28318, x = (Math.cos(a) * t * c.radius) / R, z = (Math.sin(a) * t * c.radius) / R;
        v.copy(up).addScaledVector(e, x).addScaledVector(n, z).normalize().multiplyScalar(R + c.h + y).sub(centre);
        p.push(v.x, v.y, v.z);
        q.push(Math.cos(a) * t * c.radius, Math.sin(a) * t * c.radius, y / H);
        if (i < A && j < B) { const o = j * (A + 1) + i; idx.push(o, o + A + 1, o + 1, o + 1, o + A + 1, o + A + 2); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.body.lit, ...this.world.pipe.depthUniforms, uCLight: { value: new THREE.Color(...this.faction.light) }, uCell: { value: Math.max(46, c.radius / 26) } },
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec3 aQ; varying vec3 vP, vN, vQ; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vP = v.xyz; vQ = aQ; vN = mat3(modelViewMatrix) * normal; gl_Position = projectionMatrix * v; }',
      fragmentShader: /* glsl */ `
        varying vec3 vP, vN, vQ; uniform vec3 uCLight; uniform vec2 uRes; uniform float uCell;
        ${LIT_PARS}
        ${DEPTH_GLSL}
        float hexEdge(vec2 p) { p = abs(p); return max(p.x, p.x * 0.5 + p.y * 0.8660254); }
        void main() {
          float gap = viewDepth(gl_FragCoord.xy / uRes) + vP.z; if (gap < 0.0) discard;
          vec3 V = normalize(vP), N = normalize(vN); if (dot(N, V) > 0.0) N = -N;
          vec2 g = vQ.xy / uCell, s = vec2(1.0, 1.7320508), a = mod(g, s) - s * 0.5, b = mod(g - s * 0.5, s) - s * 0.5, h = dot(a, a) < dot(b, b) ? a : b;
          float w = max(fwidth(g.x), fwidth(g.y)), e = 0.5 - hexEdge(h), bar = 0.02;
          float strut = clamp((bar - e) / w + 0.5, 0.0, 1.0) * min(1.0, bar * 2.0 / w + 0.15);
          strut = max(strut, smoothstep(0.035, 0.02, vQ.z));
          float f = 0.03 + 0.97 * pow(1.0 - abs(dot(N, V)), 4.0);
          vec3 q = vP - uPC; float night = 1.0 - smoothstep(-0.05, 0.12, dot(q, uSunV) / length(q));
          vec3 E = sunAt(vP), S = skyAt(vP, reflect(V, N)); vec3 H = normalize(uSunV - V);
          vec3 glass = S * 0.32 * f + E * pow(max(dot(N, H), 0.0), 900.0) * 6.0 + E * 0.0035 + uCLight * f * night * 0.05;
          vec3 frame = vec3(0.3, 0.31, 0.32) * (E * max(dot(N, uSunV), 0.0) * 0.32 + S * 0.32) + uCLight * night * 0.05;
          float al = mix(0.05 + 0.4 * f, 0.92, strut);
          gl_FragColor = vec4(mix(glass, frame, strut), al) * clamp(gap / 0.5, 0.0, 1.0);
        }`,
    });
    const m = new THREE.Mesh(g, mat);
    m.position.copy(centre);
    m.frustumCulled = false;
    this.domes.push(m);
    this.sky.add(m);
  }

  dispose() {
    this.work.clear();
    for (const t of this.tiles.values()) this.drop(t);
    this.tiles.clear();
    this.shape.dispose();
    this.light.dispose();
    this.mat.dispose();
    this.hullGeos.forEach(freeTile);
    this.hull?.mat.dispose();
    this.hull?.depth.dispose();
    for (const d of this.domes) {
      d.geometry.dispose();
      d.material.dispose();
    }
    this.body.group.remove(this.root);
    this.world.fx.remove(this.sky);
  }
}
