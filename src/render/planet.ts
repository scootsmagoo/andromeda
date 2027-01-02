import * as THREE from 'three';
import { LATE } from './depth';
import { TAU, clamp } from '../core/math';
import { faceDir, nodeSize } from '../universe/cubesphere';
import { isGiant } from '../universe/system';
import { Terrain } from '../universe/terrain';
import type { Scar } from '../universe/breaker';
import type { PlanetDef } from '../universe/types';
import { GRID, TILE, chunkIndex, type ChunkResult, type ScatterResult } from '../workers/build';
import type { BuildJob, BuildPool } from '../workers/pool';
import { giantMaterial, ringMesh } from './celestial';
import { FloraKit } from './flora';
import { LAMPS, makeLit, makeScars, terrainMaterial, type LitUniforms } from './lit';
import type { PlanetView, QualitySpec } from './pipeline';
import { SCARS } from './shaders/scar';
import type { SharedTextures } from './textures';
import { SeaFrame, optics, seaUniforms } from './undersea';

let sharedIndex: THREE.BufferAttribute | null = null;
const getIndex = () => (sharedIndex ??= new THREE.BufferAttribute(chunkIndex(), 1));

interface Node {
  face: number; level: number; x: number; y: number; size: number;
  dir: THREE.Vector3;
  h: number;
  mesh: THREE.Mesh | null;
  job: BuildJob | null;
  kids: Node[] | null;
  scatter: Scatter | null;
  grass: Scatter | null; shrubs: Scatter | null;
  dist: number;
}
interface Scatter { job: BuildJob | null; group: THREE.Group | null }

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const VOL_PERIOD = 30720 * 4; // wraps for clouds (30720 m) and stays float-safe

/** Ground kept clear, planet axes. `tall`: only of trees, so that there is something to see from a way off. */
export interface Plot { pos: THREE.Vector3; r: number; tall?: boolean }

/** A planet or moon: adaptive terrain for solid worlds, a shader sphere for giants. */
export class PlanetBody {
  readonly group = new THREE.Group();
  readonly pos: THREE.Vector3;
  readonly quat = new THREE.Quaternion();
  readonly axis: THREE.Vector3;
  readonly terrain: Terrain | null;
  readonly giant: boolean;
  readonly lit: LitUniforms = makeLit(); /** Wetness underfoot that no rain is to blame for, 0 to 1. The weather layer never goes below it. */ damp = 0;
  readonly sunDir = new THREE.Vector3();
  readonly sunE = new THREE.Color();
  readonly view: PlanetView;
  readonly scarU = makeScars();
  private wounds: readonly Pick<Scar, 'dir' | 'size' | 'heat'>[] = [];
  private roots: Node[] = [];
  private mat: THREE.MeshStandardMaterial | null = null;
  private gmat: THREE.ShaderMaterial | null = null;
  private ring: THREE.Mesh | null = null;
  private ball: THREE.Mesh | null = null;
  private maxLevel = 0;
  private scatterLevel = 0;
  private grassLevel = 0;
  private flora: FloraKit | null = null;
  private chunks = 0;
  private spec: QualitySpec;
  private sea = new SeaFrame();

  constructor(readonly def: PlanetDef, starColor: THREE.Color, starLum: number, private tex: SharedTextures, spec: QualitySpec) {
    this.spec = spec;
    this.pos = new THREE.Vector3(...def.pos);
    this.axis = new THREE.Vector3(...def.axis);
    this.giant = isGiant(def);
    this.sunDir.copy(this.pos).negate().normalize();
    const au = this.pos.length() / 1.496e10;
    // Real light falls off with distance squared; squeezed here so every world is readable.
    const e = 10 * clamp(Math.pow(starLum / (au * au), 0.13), 0.62, 1.45);
    this.sunE.copy(starColor).lerp(new THREE.Color(1, 1, 1), 0.45).multiplyScalar(e);
    this.terrain = this.giant ? null : new Terrain(def);

    if (this.giant) {
      this.gmat = giantMaterial(def);
      this.group.add(this.ball = new THREE.Mesh(new THREE.SphereGeometry(def.radius, 192, 128), this.gmat));
    } else {
      this.mat = terrainMaterial(this.lit, tex.detail, new THREE.Color(...(def.type === 'exotic' ? def.palette.grass : ([1, 0.2, 0.035] as const))).multiplyScalar(def.type === 'exotic' ? 0.3 : 1.6), this.scarU, { wind: def.atmosphere ? 1 : 0, sea: def.ocean ? 1 : 0, damp: def.ocean && def.clouds ? Math.min(1, 0.45 + def.clouds.coverage * 0.8) : 0, brook: this.spec.lush && (def.type === 'terran' || def.type === 'ocean' || def.type === 'toxic') ? 1 : 0 }, this.terrain!.cityWorld || this.terrain!.cities.length > 0, true, this.spec.plain);
      this.maxLevel = Math.max(2, Math.round(Math.log2((def.radius * Math.PI * 0.5) / GRID / 0.9)));
      this.scatterLevel = Math.max(1, Math.round(Math.log2((def.radius * Math.PI * 0.5) / 230)));
      this.grassLevel = this.scatterLevel + 2;
      for (let f = 0; f < 6; f++) this.roots.push(this.node(f, 0, 0, 0));
    }
    if (def.ring) {
      this.ring = ringMesh(def);
      this.group.add(this.ring);
    }
    this.view = this.makeView();
    const a = def.atmosphere;
    if (a) {
      this.lit.uTau.value.set(a.rayleigh[0] * a.scaleHeight + a.mie * a.mieHeight, a.rayleigh[1] * a.scaleHeight + a.mie * a.mieHeight, a.rayleigh[2] * a.scaleHeight + a.mie * a.mieHeight);
      this.lit.uAtmoH.value = a.scaleHeight;
    }
    this.lit.uPR.value = def.radius;
    this.lit.uSunE.value.copy(this.sunE);
    this.lit.uSkyAmb.value.copy(this.view.skyAmb);
    this.lit.uStarAmb.value.copy(this.view.starAmb);
  }

  private node(face: number, level: number, x: number, y: number, h = 0): Node {
    const s = 2 / (1 << level);
    const d = faceDir(face, -1 + (x + 0.5) * s, -1 + (y + 0.5) * s, [0, 0, 0]);
    return { face, level, x, y, size: nodeSize(this.def.radius, level), dir: new THREE.Vector3(...d), h, mesh: null, job: null, kids: null, scatter: null, grass: null, shrubs: null, dist: 0 };
  }

  private makeView(): PlanetView {
    const d = this.def, a = d.atmosphere, c = d.clouds, o = d.ocean;
    const sky = new THREE.Color(0, 0, 0);
    if (a) {
      const t = [a.rayleigh[0] * a.scaleHeight, a.rayleigh[1] * a.scaleHeight, a.rayleigh[2] * a.scaleHeight];
      const m = a.mie * a.mieHeight;
      // Skylight reaching the ground at noon, from the same optical depths the sky is drawn with.
      sky.setRGB(1 - Math.exp(-t[0]! * 1.6 - m * a.mieColor[0]), 1 - Math.exp(-t[1]! * 1.6 - m * a.mieColor[1]), 1 - Math.exp(-t[2]! * 1.6 - m * a.mieColor[2]));
      sky.multiply(this.sunE).multiplyScalar(0.33);
    }
    return {
      c: new THREE.Vector3(), r: d.radius, alt: 1e9, sunD: this.sunDir, sunE: this.sunE, toLocal: new THREE.Matrix3(), camTile: new THREE.Vector3(),
      betaR: a ? new THREE.Vector3(...a.rayleigh) : new THREE.Vector3(), betaM: a?.mie ?? 0, mieCol: new THREE.Color(...(a?.mieColor ?? [1, 1, 1])),
      hr: a?.scaleHeight ?? 1, hm: a?.mieHeight ?? 1, top: a?.top ?? 1, g: a?.g ?? 0.7,
      atmo: !!a, ocean: !!o, cloud: !!c, giant: this.giant,
      waterCol: new THREE.Color(...(o?.color ?? [0, 0, 0])), absorb: new THREE.Vector3(...(o?.absorb ?? [0, 0, 0])), wave: o?.wave ?? 0,
      skyAmb: sky, starAmb: new THREE.Color(0.07, 0.08, 0.115),
      under: seaUniforms(o), scars: this.scarU, front: [new THREE.Vector4(), new THREE.Vector4()], frontK: [new THREE.Vector4(), new THREE.Vector4()], bolt: new THREE.Vector4(), cover: c?.coverage ?? 0, cBase: c?.base ?? 1, cThick: c?.thickness ?? 1, cSeed: c?.seed ?? 0, cloudCol: new THREE.Color(...(c?.color ?? [1, 1, 1])),
    };
  }

  /** What the ground is drawn with, for anything that heaps some of it up. */
  get earth() { return this.mat; }
  /** Lamps people have put up, planet axes: the nearest few light the ground. `dim` is how they look to an eye used to the dark. */
  lamps: { pos: THREE.Vector3; rgb: readonly [number, number, number]; reach: number }[] = [];
  dim = 1;
  private light(cam: THREE.Vector3, viewRot: THREE.Matrix4) {
    const L = this.lit;
    if (!this.lamps.length) { L.uLampN.value = 0; return; }
    const near = this.lamps.map((l) => ({ l, d: l.pos.distanceTo(cam) - l.reach })).filter((q) => q.d < 260).sort((a, b) => a.d - b.d).slice(0, LAMPS);
    L.uLampN.value = near.length;
    near.forEach(({ l, d }, i) => {
      tmpA.copy(l.pos).applyQuaternion(this.quat).add(this.group.position).applyMatrix4(viewRot);
      L.uLamp.value[i]!.set(tmpA.x, tmpA.y, tmpA.z, l.reach);
      // The last of them fades in, so that walking along a street does not flick switches.
      const k = this.dim * (near.length < LAMPS ? 1 : Math.min(1, Math.max(0, (near[LAMPS - 1]!.d - d) / 8 + (i < LAMPS - 1 ? 0.15 : 0))));
      L.uLampC.value[i]!.set(l.rgb[0] * k, l.rgb[1] * k, l.rgb[2] * k);
    });
  }

  /** Whoever is walking among the plants, planet axes, the player first, and how wide they are: grass lies down for the first few, and some plants do more. */
  treads: { pos: THREE.Vector3; r: number }[] = [];
  /** What grows here, once anything does. */ get growth() { return this.flora; }
  private tread(cam: THREE.Vector3, viewRot: THREE.Matrix4) {
    const F = this.flora!; F.feet.value.forEach((q, i) => { const t = this.treads[i]; if (!t) { q.w = 0; return; } tmpA.copy(t.pos).applyQuaternion(this.quat).add(this.group.position).applyMatrix4(viewRot); q.set(tmpA.x, tmpA.y, tmpA.z, t.r); });
    const s = tmpA.copy(cam).normalize().applyQuaternion(this.quat).dot(this.sunDir); F.day.value = clamp((s + 0.05) / 0.17, 0, 1);
  }

  /** Ground somebody has built on, planet axes: nothing grows inside these. */
  private plots: Plot[] = [];
  set cleared(list: Plot[]) {
    const had = new Set(this.plots), more = list.filter((p) => !had.has(p)); this.plots = list; if (!more.length) return;
    // Whatever is already standing there comes down. Where it was clear before, it is clear already.
    for (const g of this.group.children) if (g.userData.scatter) this.weed(g as THREE.Group, more);
  }
  get cleared() { return this.plots; }
  private weed(g: THREE.Group, plots = this.plots) {
    if (!plots.length) return;
    // How far out anything of it stands, worked out once: most of what has been built is nowhere near most of what grows.
    const reach = (g.userData.reach ??= Math.sqrt(g.children.reduce((m, c) => { const a = (c as THREE.InstancedMesh).instanceMatrix.array; for (let i = 12; i < a.length; i += 16) { const d = a[i]! ** 2 + a[i + 1]! ** 2 + a[i + 2]! ** 2; if (d > m) m = d; } return m; }, 0))) as number, near = plots.filter((p) => p.pos.distanceTo(g.position) < reach + p.r + 5);
    if (!near.length) return;
    for (const c of g.children) {
      const m = c as THREE.InstancedMesh, a = m.instanceMatrix.array, x0 = g.position.x, y0 = g.position.y, z0 = g.position.z;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      // A tree that stands outside may still have its crown over somebody's roof.
      const B = m.geometry.boundingBox!, top = B.max.y, wide = Math.max(B.max.x, -B.min.x, B.max.z, -B.min.z);
      let hit = false;
      for (let i = 0; i < a.length; i += 16) { const size = Math.hypot(a[i]!, a[i + 1]!, a[i + 2]!), tree = size * top > 2.4, lean = tree ? Math.min(5, size * wide * 0.7) : 0; if (size) for (const p of near) {
        if (p.tall && !tree) continue;
        const dx = a[i + 12]! + x0 - p.pos.x, dy = a[i + 13]! + y0 - p.pos.y, dz = a[i + 14]! + z0 - p.pos.z;
        if (dx * dx + dy * dy + dz * dz > (p.r + lean) * (p.r + lean)) continue;
        // Shrunk to nothing where it stands: cheaper than closing the ranks.
        for (let q = 0; q < 12; q++) a[i + q] = 0;
        hit = true;
        break;
      } }
      if (hit) m.instanceMatrix.needsUpdate = true;
    }
  }

  /** Stops it turning, for somebody who is inside it. It goes on from there afterwards. */
  still = false; private slip = 0; private told = 0;
  /** Puts the largest storm of a giant somewhere: planet axes, and how far across it reaches, in radii. */
  storm(dir: THREE.Vector3, size: number) { const s = this.gmat?.uniforms.uS!.value as THREE.Vector4[] | undefined; s?.[0]!.set(dir.x, dir.y, dir.z, size); }
  spin(time: number) {
    if (this.still) this.slip += time - this.told;
    this.told = time; time -= this.slip;
    this.quat.setFromAxisAngle(this.axis, ((time / this.def.day) * TAU + this.def.phase) % TAU);
    if (this.giant || this.ring) {
      // Tip the poles over to match the spin axis.
      this.quat.multiply(tmpQ.setFromUnitVectors(tmpA.set(0, 1, 0), this.axis));
    }
  }

  /** World position to planet axes. */
  toLocal(world: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    return out.copy(world).sub(this.pos).applyQuaternion(tmpQ.copy(this.quat).invert());
  }
  /** Ground height above the datum beneath a world position. */
  groundHeight(world: THREE.Vector3): number {
    if (!this.terrain) return 0;
    const l = this.toLocal(world, tmpB).normalize();
    return this.terrain.height(l.x, l.y, l.z);
  }
  heightAt(localDir: THREE.Vector3): number {
    if (!this.terrain) return 0;
    // A dozen parties ask after the very same spot in one frame, mostly the one underfoot, and each answer is some forty octaves of noise.
    const m = this.asked, x = localDir.x, y = localDir.y, z = localDir.z; for (let i = 0; i < 32; i += 4) if (m[i] === x && m[i + 1] === y && m[i + 2] === z) return m[i + 3]!;
    const o = this.turn, h = this.terrain.height(x, y, z); m[o] = x; m[o + 1] = y; m[o + 2] = z; m[o + 3] = h; this.turn = (o + 4) & 31; return h;
  }
  private asked = new Float64Array(32).fill(9); private turn = 0;

  /** Wounds to show, newest first; only the first few fit. Cheap to set every frame while one is burning. */
  get scars() { return this.wounds; }
  set scars(list: readonly Pick<Scar, 'dir' | 'size' | 'heat'>[]) {
    this.wounds = list.length > SCARS ? list.slice(0, SCARS) : list;
    this.scarU.uScarN.value = this.giant ? 0 : this.wounds.length;
    this.wounds.forEach((s, i) => { this.scarU.uScar.value[i]!.set(...s.dir, s.size); this.scarU.uScarHeat.value.setComponent(i, s.heat); });
  }
  /** Nothing is left growing here. */
  private burnt(d: THREE.Vector3): boolean {
    for (const s of this.wounds) if ((d.x - s.dir[0]) ** 2 + (d.y - s.dir[1]) ** 2 + (d.z - s.dir[2]) ** 2 < (s.size * 1.25) ** 2) return true;
    return false;
  }

  get atmoTop() {
    return this.def.atmosphere?.top ?? 0;
  }
  get busy() {
    return this.chunks;
  }

  update(cam: THREE.Vector3, viewRot: THREE.Matrix4, time: number, pool: BuildPool, detail: boolean) {
    this.group.position.copy(this.pos).sub(cam);
    this.group.quaternion.copy(this.quat);
    const local = this.toLocal(cam, new THREE.Vector3());
    const dist = local.length();
    const alt = dist - this.def.radius;

    const v = this.view;
    v.c.copy(this.group.position);
    v.alt = alt;
    v.toLocal.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(tmpQ.copy(this.quat).invert()));
    const m = (a: number) => a - Math.floor(a / VOL_PERIOD) * VOL_PERIOD;
    v.camTile.set(m(local.x), m(local.y), m(local.z));
    if (this.def.ocean) {
      const wet = alt < 0.6 && detail;
      if (wet || (alt < 60 && detail)) v.under.uBed.value = -this.heightAt(tmpA.copy(local).normalize());
      if (wet) this.sea.follow(local, this.quat, v.under);
      if (alt < 0 && detail) { const o = optics(this.def.ocean); this.lit.uSea.value.set(...o.down, 1); } else this.lit.uSea.value.w = 0;
    }

    this.lit.uPC.value.copy(this.group.position).applyMatrix4(viewRot);
    this.lit.uSunV.value.copy(this.sunDir).applyMatrix4(viewRot);
    if (detail) this.light(local, viewRot); else this.lit.uLampN.value = 0;
    if (this.gmat) {
      const u = this.gmat.uniforms;
      (u.uSunW!.value as THREE.Vector3).copy(this.sunDir);
      (u.uSunE!.value as THREE.Color).copy(this.sunE);
      (u.uPole!.value as THREE.Vector3).copy(this.axis);
      u.uTime!.value = time % 36_000;
    }
    if (this.ring) {
      const u = (this.ring.material as THREE.ShaderMaterial).uniforms;
      (u.uSunW!.value as THREE.Vector3).copy(this.sunDir);
      (u.uSunE!.value as THREE.Color).copy(this.sunE);
      (u.uCenter!.value as THREE.Vector3).copy(this.group.position);
    }
    if (this.giant) return;

    // A world a couple of pixels wide needs no mesh.
    const visible = this.def.radius / dist > 0.0012;
    this.group.visible = visible || !!this.ring;
    if (!visible) return;
    if (detail && !this.flora && alt < 20_000) this.flora = new FloraKit(this.def, this.lit, this.tex, this.spec.lush);
    if (this.flora) { this.flora.update(time); if (detail) this.tread(local, viewRot); }
    // Somebody on foot is in the same place as last frame as far as tiles a hundred metres wide can tell, and there are some hundreds of them to ask.
    if (detail && this.sat-- > 0 && local.distanceToSquared(this.seen) < 1) return;
    this.sat = 3; this.seen.copy(local); this.chunks = 0;
    const horizonR = this.def.radius - (this.def.ocean ? 0 : 1500);
    const horizon = Math.sqrt(Math.max(0, dist * dist - horizonR * horizonR));
    for (const n of this.roots) this.visit(n, local, horizon, pool, detail);
  }

  private sat = 0; private seen = new THREE.Vector3();
  private visit(n: Node, cam: THREE.Vector3, horizon: number, pool: BuildPool, detail: boolean) {
    const R = this.def.radius;
    const r = R + n.h, dx = n.dir.x * r - cam.x, dy = n.dir.y * r - cam.y, dz = n.dir.z * r - cam.z; n.dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const edge = Math.max(n.dist - n.size * 0.6, 0);
    // Where there is a town from pole to pole the ground is seen down a street or from over the roofs, and a plain picture can do with less of it.
    const K = (this.spec.splitK + (this.spec.plain && this.terrain?.cityWorld ? 0.28 : 0)) * (n.kids ? 0.9 : 1);
    const wantSplit = n.level < (detail ? this.maxLevel : 3) && edge * K < n.size * 0.62;

    if (!n.mesh && !n.job) {
      n.job = pool.request({ kind: 'chunk', planet: this.def.id, face: n.face, level: n.level, x: n.x, y: n.y, lush: this.spec.lush ?? 0 }, edge / n.size, (r) => this.install(n, r as ChunkResult));
    } else if (n.job) n.job.priority = edge / n.size;
    this.scatter(n, edge, pool);

    if (wantSplit && n.mesh) {
      n.kids ??= [0, 1, 2, 3].map((i) => this.node(n.face, n.level + 1, n.x * 2 + (i & 1), n.y * 2 + (i >> 1), n.h));
      let ready = true;
      for (const k of n.kids) if (!k.mesh) ready = false;
      for (const k of n.kids) this.visit(k, cam, horizon, pool, detail);
      if (ready) {
        n.mesh.visible = false;
        return;
      }
      for (const k of n.kids) this.hide(k);
    } else if (n.kids) {
      for (const k of n.kids) this.drop(k);
      n.kids = null;
    }
    if (n.mesh) {
      const rad = n.mesh.geometry.boundingSphere!.radius;
      const far = Math.sqrt(Math.max(0, 2 * R * Math.max(this.def.ocean ? 200 : 0, n.h + 1500)));
      n.mesh.visible = n.dist - rad < horizon + far;
      if (n.mesh.visible) this.chunks++;
    }
  }

  private hide(n: Node) {
    if (n.mesh) n.mesh.visible = false;
    n.kids?.forEach((k) => this.hide(k));
  }

  private install(n: Node, r: ChunkResult) {
    n.job = null;
    const g = new THREE.BufferGeometry();
    g.setIndex(getIndex());
    g.setAttribute('position', new THREE.BufferAttribute(r.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(r.normal, 4, true));
    g.setAttribute('aCol', new THREE.BufferAttribute(r.color, 4, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(r.mat, 4, true));
    g.setAttribute('aTile', new THREE.BufferAttribute(r.tile, 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), r.radius);
    // Sea bed counts from where it is, or a diver would be shown the coarse version of what is under them.
    n.h = clamp(r.maxH, -9000, 9000) * (n.level > 3 ? 1 : 0);
    const mesh = new THREE.Mesh(g, this.mat!); mesh.renderOrder = LATE.ground;
    mesh.position.set(...r.center);
    mesh.receiveShadow = n.level >= this.maxLevel - 3;
    mesh.visible = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    n.mesh = mesh;
    this.group.add(mesh);
  }

  private scatter(n: Node, edge: number, pool: BuildPool) {
    if (!this.flora) return;
    if (this.wounds.length && (n.scatter || n.grass || n.shrubs || n.level >= this.scatterLevel) && this.burnt(n.dir)) {
      this.dropScatter(n.scatter);
      this.dropScatter(n.grass); this.dropScatter(n.shrubs);
      n.scatter = n.grass = n.shrubs = null;
      return;
    }
    const lush = this.spec.lush ?? 0, place = (kind: 'scatter' | 'shrubs' | 'grass'): Scatter => {
      const s: Scatter = { job: null, group: null };
      s.job = pool.request({ kind, planet: this.def.id, face: n.face, level: n.level, x: n.x, y: n.y, lush }, 0.4 + edge / 400, (r) => {
        s.job = null;
        s.group = this.flora!.instantiate(r as ScatterResult, n.size);
        s.group.userData.scatter = true; s.group.userData.wide = n.size;
        this.weed(s.group);
        this.group.add(s.group);
      });
      return s;
    };
    if (n.level === this.scatterLevel) {
      n.scatter ??= place('scatter');
      if (n.scatter.group) this.flora.lod(n.scatter.group, edge);
    }
    if (n.level === this.scatterLevel + 1 && lush && (this.def.atmosphere || this.def.type === 'barren' || this.def.type === 'molten')) {
      // As far off as they are drawn at all: flora.ts has them shrink to nothing by then.
      const far = this.spec.grass * 2.3; if (edge < far) n.shrubs ??= place('shrubs'); else if (n.shrubs && edge > far * 1.35) { this.dropScatter(n.shrubs); n.shrubs = null; }
      if (n.shrubs?.group) { n.shrubs.group.visible = edge < far; this.flora.lod(n.shrubs.group, edge); }
    }
    if (n.level === this.grassLevel && (this.def.flora || lush)) {
      if (edge < this.spec.grass) n.grass ??= place('grass');
      else if (n.grass && edge > this.spec.grass * 1.4) {
        this.dropScatter(n.grass);
        n.grass = null;
      }
      if (n.grass?.group) {
        n.grass.group.visible = edge < this.spec.grass * 1.1;
        this.flora.lod(n.grass.group, edge);
      }
    }
    if (this.flora) this.flora.grassRange.value = this.spec.grass;
  }

  private dropScatter(s: Scatter | null) {
    if (!s) return;
    if (s.job) s.job.cancelled = true;
    s.job = null;
    if (s.group) {
      this.group.remove(s.group);
      s.group.children.forEach((c) => (c as THREE.InstancedMesh).dispose());
      s.group = null;
    }
  }

  private drop(n: Node) {
    if (n.job) n.job.cancelled = true;
    n.job = null;
    this.dropScatter(n.scatter);
    this.dropScatter(n.grass); this.dropScatter(n.shrubs);
    n.scatter = n.grass = n.shrubs = null;
    if (n.mesh) {
      this.group.remove(n.mesh);
      // Free this chunk's buffers but keep the shared index alive.
      n.mesh.geometry.setIndex(null);
      n.mesh.geometry.dispose();
      n.mesh = null;
    }
    n.kids?.forEach((k) => this.drop(k));
    n.kids = null;
  }

  dispose() {
    for (const n of this.roots) this.drop(n);
    this.mat?.dispose();
    this.gmat?.dispose();
    this.ball?.geometry.dispose();
    if (this.ring) { this.ring.geometry.dispose(); (this.ring.material as THREE.Material).dispose(); }
    this.flora?.dispose();
  }
}
export { TILE };
