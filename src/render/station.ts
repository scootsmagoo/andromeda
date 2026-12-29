import * as THREE from 'three';
import { clamp, smoothstep } from '../core/math';
import { FACTIONS, type StationDef } from '../universe/civ';
import type { Post } from '../universe/keepers';
import { SlowWork } from './life';
import { DEPTH_GLSL, NOISE_GLSL } from './shaders/common';
import { CON, Deck, FLOORS, HALL, PADS, blobMesh, type Block } from './stationdeck';
import { Builder, type Shape } from './stationforms';
import { FLOODS, Floating, Glints, Kit, Signs, hullMaterial, hullUniforms, livery, planetshine, type HullUniforms } from './stationkit';
import type { World } from './world';

export interface Dock { pos: THREE.Vector3; quat: THREE.Quaternion }

/** Below the ship's centre when its gear is down: matches Ship.clearance. */
const CLEAR = 2.65;
const BUILD = 150e3, DECK = 14e3, DROP = 600e3;
const tmp = new THREE.Vector3(), qi = new THREE.Quaternion();

/**
 * One station. Its plan is fixed by its seed; the outside is built as the player closes in, the decks
 * a little later, and beyond that it is a spark among the stars.
 */
export class Station {
  readonly pos: THREE.Vector3;
  /** Decks have +Y up, the hall opens toward +Z and the concourse looks at the planet along +X or -X: see `side`. */
  readonly quat = new THREE.Quaternion();
  readonly radius: number;
  /** 1 when the concourse is at +X, -1 when the plan is mirrored and it is at -X. */
  readonly side: number;
  readonly docks: Dock[] = [];
  /** Pads at the back of the hall that local traffic comes and goes from. */
  readonly slots: Dock[] = [];
  /** Where big ships lie alongside: position and heading, station axes. */
  readonly berths: { pos: THREE.Vector3; dir: THREE.Vector3 }[] = [];
  readonly approach: THREE.Vector3;
  readonly walks: { pos: THREE.Vector3; dir: THREE.Vector3; length: number }[] = [];
  /** Everybody with a counter. Filled in when the decks are. */
  readonly posts: Post<THREE.Vector3>[] = [];
  /** Station-local position of a ship standing on the deck, for the shadow under it. Null for none. */
  guest: THREE.Vector3 | null = null;
  private group: Floating;
  private fx: Floating;
  private rotor = new THREE.Group();
  private shape: Shape | null = null;
  readonly offset: THREE.Vector3;
  private inv = new THREE.Quaternion();
  private blocks: Block[] = [];
  private work = new SlowWork();
  private stage = 0;
  private near: THREE.Object3D[] = [];
  private inner: THREE.Object3D[] = [];
  private cover: THREE.Object3D[] = [];
  private u: HullUniforms;
  private signs: Signs | null = null;
  private lights: Glints;
  private speck: Glints;
  private curtain: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  private guestBlob: THREE.Mesh | null = null;
  private spun: THREE.MeshStandardMaterial | null = null;
  private trash: { dispose(): void }[] = [];
  private shade: THREE.WebGLRenderTarget | null = null;
  private time = { value: 0 };
  private spin = { value: 0 };
  private L;
  private tint: THREE.Color;
  private shineDir = new THREE.Vector3();
  private lastFrame = -1;
  private dead = false;

  constructor(private world: World, readonly def: StationDef) {
    this.pos = new THREE.Vector3(...def.pos);
    this.radius = def.radius;
    this.L = livery(FACTIONS[def.faction] ?? null);
    this.tint = new THREE.Color(...this.L.light);
    // Concourse toward the planet, hall toward the sun. Half of them are built left-handed to manage both.
    const planet = world.planets[def.planet]!, x = planet.pos.clone().sub(this.pos).normalize(), sun = this.pos.clone().negate().normalize();
    const y = new THREE.Vector3(0, 1, 0).addScaledVector(x, -x.y).normalize(), z = x.clone().cross(y);
    this.side = z.dot(sun) < 0 ? -1 : 1;
    if (this.side < 0) { x.negate(); z.negate(); }
    this.quat.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    this.inv.copy(this.quat).invert();
    // The plan's fixed points are known without building anything.
    const o = { ring: [-14, -18, 172], spindle: [-14, -18, 214], yard: [-14, -18, 262], spire: [-14, -14, 258] }[def.kind];
    this.offset = new THREE.Vector3(o[0]! * this.side, o[1], o[2]);
    PADS.forEach(([px, pz], i) => (i < 2 ? this.docks : this.slots).push({ pos: new THREE.Vector3(px * this.side, CLEAR, pz).add(this.offset), quat: new THREE.Quaternion() }));
    this.approach = new THREE.Vector3(0, 15, 1500).add(this.offset);
    this.u = hullUniforms(world.tex.detail, this.L, null);
    this.u.uTime = this.time;
    (this.u.uDeck!.value as THREE.Vector3).copy(this.offset);
    (this.u.uSunL!.value as THREE.Vector3).copy(sun).applyQuaternion(this.inv);
    this.u.uSide!.value = this.side;
    this.lights = new Glints(256, world.pipe.depthUniforms, this.time);
    this.speck = new Glints(1, world.pipe.depthUniforms, this.time);
    this.group = new Floating(world, this.pos);
    this.fx = new Floating(world, this.pos);
    this.group.add(this.rotor);
    this.fx.add(this.lights.mesh, this.speck.mesh);
    world.scene.add(this.group);
    world.fx.add(this.fx);
  }

  /** True once there is a deck to stand on. */
  get ready() { return this.stage >= 4; }

  toLocal(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    return out.copy(p).sub(this.pos).applyQuaternion(this.inv);
  }
  toWorld(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    return out.copy(p).applyQuaternion(this.quat).add(this.pos);
  }

  private mesh(k: Kit, mat: THREE.Material, parent: THREE.Object3D): THREE.Mesh {
    const g = k.build(), m = new THREE.Mesh(g, mat);
    m.matrixAutoUpdate = false;
    m.receiveShadow = true;
    m.onBeforeRender = this.sync;
    parent.add(m);
    this.trash.push(g);
    return m;
  }

  private *raise(): Generator<void, void> {
    const signs = (this.signs = new Signs(1024, 2048));
    this.u.uSign!.value = signs.tex;
    const b = new Builder(this.def, this.L, signs, this.side < 0), side = this.side;
    yield* b.build();
    if (this.dead) return;
    const mat = hullMaterial(this.world.lit, this.u, 'station');
    this.spun = hullMaterial(this.world.lit, { ...this.u, uSpin: this.spin }, 'station');
    this.trash.push(mat, this.spun);
    this.mesh(b.main, mat, this.group);
    yield;
    if (b.rotor.nv) this.mesh(b.rotor, this.spun, this.rotor);
    yield;
    this.near.push(this.mesh(b.detail, mat, this.group));
    if (b.rotorDetail.nv) this.near.push(this.mesh(b.rotorDetail, this.spun, this.rotor));
    yield;
    // Lit panels stand in for the rooms behind the openings until someone can see into them.
    const c = new Kit(side < 0), O = this.offset;
    c.at(O.x * side, O.y, O.z, () => {
      c.glow([1, 0.88, 0.72], 0.75).quad([-HALL.open, 0, 88], [HALL.open, 0, 88], [HALL.open, HALL.lintel, 88], [-HALL.open, HALL.lintel, 88]);
      for (let i = 0; i < 12; i++) c.glow([1, 0.8, 0.55], i % 3 ? 0.8 : 1.3).quad([CON.x1 - 1, 0, -CON.z + i * 18 + 17], [CON.x1 - 1, 0, -CON.z + i * 18 + 1], [CON.x1 - 1, CON.h, -CON.z + i * 18 + 1], [CON.x1 - 1, CON.h, -CON.z + i * 18 + 17]);
    });
    this.cover.push(this.mesh(c, mat, this.group));
    this.shape = b;
    b.floods.slice(0, FLOODS).forEach((f, i) => (this.u.uFloodC!.value as THREE.Vector3[])[i]!.set(...f.c));
    for (const l of b.lamps) this.lights.add(l.p[0] * side, l.p[1], l.p[2], l.size, l.c[0] * 7, l.c[1] * 7, l.c[2] * 7, l.blink);
    this.lights.flush();
    for (const q of b.berths) this.berths.push({ pos: new THREE.Vector3(q.p[0] * side, q.p[1], q.p[2]), dir: new THREE.Vector3(q.d[0] * side, q.d[1], q.d[2]).normalize() });
    this.makeCurtain();
    this.stage = 2;
  }

  private *furnish(): Generator<void, void> {
    const side = this.side, k = new Kit(side < 0), d = new Deck(k, this.L, this.signs!, this.def.seed ^ 0x77, this.def.name, this.def.faction, side), O = this.offset;
    const e = this.world.lit;
    const mat = hullMaterial(e, this.u, 'inside');
    this.trash.push(mat);
    yield* d.build();
    if (this.dead) return;
    yield;
    const g = k.build();
    // Only moved: no call for working all its normals and bounds out anew, as `translate` does.
    const at = g.attributes.position!.array as Float32Array;
    for (let i = 0; i < at.length; i += 3) { at[i]! += O.x; at[i + 1]! += O.y; at[i + 2]! += O.z; }
    g.boundingSphere!.center.add(O);
    this.trash.push(g);
    const m = new THREE.Mesh(g, mat);
    m.matrixAutoUpdate = false;
    m.receiveShadow = false;
    m.onBeforeRender = this.sync;
    yield;
    const b = blobMesh(d.blobs.map((q) => ({ ...q, x: q.x * side })), 0.02);
    b.position.copy(O);
    this.guestBlob = blobMesh([{ x: 0, z: 0, w: 2.6, d: 5.4, soft: 5, a: 0.75 }, { x: 0, z: 2.6, w: 5.4, d: 1.6, soft: 3, a: 0.5 }], 0.024);
    this.guestBlob.visible = false;
    this.trash.push(b.geometry, b.material, this.guestBlob.geometry, this.guestBlob.material as THREE.Material);
    this.inner.push(m, b);
    this.group.add(m, b, this.guestBlob);
    this.blocks = d.blocks;
    for (const w of d.walks) this.walks.push({ pos: new THREE.Vector3(w.x * side, 0, w.z).add(O), dir: new THREE.Vector3(w.dx * side, 0, w.dz).normalize(), length: w.len });
    for (const p of d.posts) this.posts.push({ role: p.role, pos: new THREE.Vector3(p.x * side, 0, p.z).add(O), face: new THREE.Vector3(p.dx * side, 0, p.dz), front: new THREE.Vector3(p.fx * side, 0, p.fz).add(O) });
    this.stage = 4;
  }

  /** The membrane that keeps the air in: seen mostly at its edges. */
  private makeCurtain() {
    const g = new THREE.PlaneGeometry(HALL.open * 2, HALL.lintel);
    const m = new THREE.ShaderMaterial({
      uniforms: { ...this.world.pipe.depthUniforms, uTime: this.time, uC: { value: this.tint } },
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'varying vec2 vQ; varying vec3 vV; void main() { vQ = position.xy; vec4 v = modelViewMatrix * vec4(position, 1.0); vV = v.xyz; gl_Position = projectionMatrix * v; }',
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec3 vV; uniform vec2 uRes; uniform float uTime; uniform vec3 uC;
        ${DEPTH_GLSL}
        ${NOISE_GLSL}
        void main() {
          if (viewDepth(gl_FragCoord.xy / uRes) < -vV.z * 0.9995) discard;
          vec2 e = vec2(${HALL.open.toFixed(1)}, ${(HALL.lintel / 2).toFixed(1)}) - abs(vQ); float d = min(e.x, e.y);
          float n = vnoise(vec3(vQ * 0.22, uTime * 0.35)) * 0.6 + vnoise(vec3(vQ * vec2(0.9, 0.5) + vec2(0.0, -uTime * 0.8), 3.0)) * 0.4;
          float a = exp(-d * 1.1) * 0.5 + exp(-d * 0.16) * 0.05 * n + 0.004 * smoothstep(0.45, 0.75, n);
          gl_FragColor = vec4(uC * a * (0.7 + 0.5 * n), 0.0);
        }`,
    });
    this.curtain = new THREE.Mesh(g, m);
    this.curtain.position.set(this.offset.x, this.offset.y + HALL.lintel / 2, this.offset.z + HALL.mouth);
    this.fx.add(this.curtain);
    this.trash.push(g, m);
  }

  /** The sun never moves against a station, so its shadows are drawn once. */
  private bakeShadow() {
    const r = this.world.renderer, S = 2048, R = this.radius * 1.2;
    const t = (this.shade = new THREE.WebGLRenderTarget(S, S, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    t.depthTexture = new THREE.DepthTexture(S, S, THREE.FloatType);
    t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter;
    const cam = new THREE.OrthographicCamera(-R, R, R, -R, 0, R * 2), sun = this.u.uSunL!.value as THREE.Vector3, sc = new THREE.Scene();
    cam.position.copy(sun).multiplyScalar(R);
    cam.up.set(0, 1, 0.01);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    const m = new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }', side: THREE.DoubleSide });
    for (const src of [this.group, this.rotor]) for (const c of src.children) if (c instanceof THREE.Mesh && !this.inner.includes(c) && !this.cover.includes(c) && c !== this.guestBlob) { const q = new THREE.Mesh(c.geometry, m); q.frustumCulled = false; sc.add(q); }
    const old = r.getRenderTarget();
    r.setRenderTarget(t);
    r.clear();
    r.render(sc, cam);
    r.setRenderTarget(old);
    m.dispose();
    this.u.uShadow!.value = t.depthTexture;
    (this.u.uShadowM!.value as THREE.Matrix4).makeTranslation(0.5, 0.5, 0.5).multiply(new THREE.Matrix4().makeScale(0.5, 0.5, 0.5)).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    this.u.uShadowOn!.value = 1;
  }

  /** View-space uniforms, brought up to date by whichever part is drawn first. */
  private sync = (r: THREE.WebGLRenderer, _s: THREE.Scene, cam: THREE.Camera) => {
    if (this.lastFrame === r.info.render.frame && r.info.render.frame) return;
    this.lastFrame = r.info.render.frame;
    const f = this.u.uFlood!.value as THREE.Vector4[], s = this.shape;
    if (s) for (let i = 0; i < Math.min(FLOODS, s.floods.length); i++) {
      const q = s.floods[i]!;
      tmp.set(q.p[0] * this.side, q.p[1], q.p[2]).applyMatrix4(this.group.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
      f[i]!.set(tmp.x, tmp.y, tmp.z, q.w);
    }
    qi.setFromRotationMatrix(cam.matrixWorldInverse);
    (this.u.uShineV!.value as THREE.Vector3).copy(this.shineDir).applyQuaternion(qi);
  };

  /** Call before the world is drawn, with the camera in system space. */
  update(_dt: number, time: number, cam: THREE.Vector3) {
    const d = cam.distanceTo(this.pos);
    this.time.value = time % 3600;
    if (this.stage === 0 && d < BUILD) { this.stage = 1; this.work.add(this.raise()); }
    if (this.stage === 2 && d < DECK) { this.stage = 3; this.work.add(this.furnish()); }
    if (!this.work.idle) this.work.run(d < 3000 ? 14 : 5);
    if (this.shape && !this.shade) this.bakeShadow();
    if (this.stage >= 2 && d > DROP) this.strip();

    this.group.quaternion.copy(this.quat);
    this.fx.quaternion.copy(this.quat);
    this.group.visible = d < BUILD * 1.6;
    this.spin.value = (time * 0.05) % (Math.PI * 2);
    this.rotor.rotation.z = this.spin.value;
    const inside = d < 5200 && this.stage >= 4;
    for (const m of this.near) m.visible = d < 11e3;
    for (const m of this.inner) m.visible = inside;
    for (const m of this.cover) m.visible = !inside;
    if (this.curtain) this.curtain.visible = d < 9000;
    this.lights.mesh.visible = this.lights.n > 0 && d < 120e3;
    if (this.guestBlob) {
      this.guestBlob.visible = inside && !!this.guest;
      if (this.guest) this.guestBlob.position.set(this.guest.x, this.offset.y, this.guest.z);
    }
    const u = this.u;
    (u.uEyeL!.value as THREE.Vector3).copy(cam).sub(this.pos).applyQuaternion(this.inv);
    planetshine(this.world.planets[this.def.planet]!, this.pos, u.uShineE!.value as THREE.Color, this.shineDir);
    // Far off, the whole place is one warm spark.
    const far = smoothstep(9e3, 45e3, d) * (1 - smoothstep(3e6, 9e6, d));
    this.speck.reset();
    if (far > 0.01) { const s = d * 0.011, k = far * clamp(1.6e5 / d, 0.12, 0.6); this.speck.add(0, 0, 0, s, this.tint.r * k * 2.6, this.tint.g * k * 2.6, this.tint.b * k * 2.6); }
    this.speck.flush();
  }

  /** Walkable floor height (station-local y) under a station-local point, or null over open space. */
  floor(x: number, y: number, z: number): number | null {
    const O = this.offset, lx = (x - O.x) * this.side, ly = y - O.y, lz = z - O.z;
    if (ly < -3) return null;
    let on = false;
    for (const f of FLOORS) if (lx >= f.x0 && lx <= f.x1 && lz >= f.z0 && lz <= f.z1) { on = true; break; }
    if (!on) return null;
    let h = 0;
    for (const b of this.blocks) if (b.y1 > h && b.y1 <= ly + 0.42 && lx > b.x0 && lx < b.x1 && lz > b.z0 && lz < b.z1) h = b.y1;
    return h + O.y;
  }

  ceiling(x: number, y: number, z: number): number {
    const O = this.offset;
    x = (x - O.x) * this.side; y -= O.y; z -= O.z;
    let top: number = x >= HALL.w ? CON.h : HALL.h;
    for (const b of this.blocks) if (b.y0 < top && b.y0 >= y + 1 && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) top = b.y0;
    return top + O.y;
  }

  /** Pushes a walker out of walls and back from deck edges (station-local feet position). */
  stops(p: THREE.Vector3): boolean {
    const O = this.offset, x = (p.x - O.x) * this.side, y = p.y - O.y, z = p.z - O.z;
    for (const b of this.blocks) if (x > b.x0 - 0.08 && x < b.x1 + 0.08 && z > b.z0 - 0.08 && z < b.z1 + 0.08 && y > b.y0 && y < (b.cover ?? b.y1)) return true;
    return this.floor(p.x, p.y, p.z) === null || p.y > this.ceiling(p.x, p.y, p.z);
  }
  collide(p: THREE.Vector3, r: number): void {
    const O = this.offset;
    let x = (p.x - O.x) * this.side, z = p.z - O.z;
    const y = p.y - O.y;
    for (let pass = 0; pass < 2; pass++) {
      for (const b of this.blocks) {
        // Low enough to stand on, or overhead.
        if (b.y1 <= y + 0.42 || b.y0 > y + 1.75) continue;
        const cx = clamp(x, b.x0, b.x1), cz = clamp(z, b.z0, b.z1), dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) { const k = r / Math.sqrt(d2); x = cx + dx * k; z = cz + dz * k; }
        else {
          const l = x - b.x0, q = b.x1 - x, n = z - b.z0, f = b.z1 - z, m = Math.min(l, q, n, f);
          if (m === l) x = b.x0 - r; else if (m === q) x = b.x1 + r; else if (m === n) z = b.z0 - r; else z = b.z1 + r;
        }
      }
      let best = Infinity, bx = x, bz = z;
      for (const f of FLOORS) {
        const cx = clamp(x, f.x0 + r, f.x1 - r), cz = clamp(z, f.z0 + r, f.z1 - r), d = (cx - x) ** 2 + (cz - z) ** 2;
        if (d < best) { best = d; bx = cx; bz = cz; }
        if (!d) break;
      }
      x = bx; z = bz;
    }
    p.x = x * this.side + O.x;
    p.z = z + O.z;
  }

  /** Roughly how far a station-local point is from anything solid. Negative inside. The hall and its approach are clear. */
  clearance(at: THREE.Vector3): number {
    const p = tmp.copy(at);
    p.x *= this.side;
    const s = this.shape;
    if (!s) return p.length() - this.radius;
    let d = p.length() - this.radius * 1.15;
    if (d > 0) return d;
    d = Infinity;
    for (const q of s.solids) {
      if ('box' in q) {
        const [a, b] = q.box, dx = Math.max(a[0] - p.x, p.x - b[0]), dy = Math.max(a[1] - p.y, p.y - b[1]), dz = Math.max(a[2] - p.z, p.z - b[2]);
        d = Math.min(d, Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dy, dz), 0));
      } else if ('rod' in q) {
        const [a, b, r] = q.rod, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = p.x - a[0], vy = p.y - a[1], vz = p.z - a[2], len = Math.hypot(ux, uy, uz), t = (vx * ux + vy * uy + vz * uz) / (len * len);
        if (r > 60) {
          // Hull drums and discs have flat ends; round ones would reach into the hall.
          const out = Math.hypot(vx - ux * t, vy - uy * t, vz - uz * t) - r, end = (Math.abs(t - 0.5) - 0.5) * len - (r > 130 ? 14 : 0);
          d = Math.min(d, Math.hypot(Math.max(out, 0), Math.max(end, 0)) + Math.min(Math.max(out, end), 0));
        } else { const k = clamp(t, 0, 1); d = Math.min(d, Math.hypot(vx - ux * k, vy - uy * k, vz - uz * k) - r); }
      } else d = Math.min(d, Math.hypot(Math.hypot(p.x, p.y) - q.wheel[0], p.z) - q.wheel[1]);
    }
    return d;
  }

  /** Inside the hall or concourse: the sun is behind a roof there. */
  sheltered(p: THREE.Vector3): boolean {
    const O = this.offset, x = (p.x - O.x) * this.side, y = p.y - O.y, z = p.z - O.z;
    return y > -1 && ((Math.abs(x) < HALL.w && y < HALL.h && z > HALL.back && z < HALL.mouth) || (x >= HALL.w && x < CON.x1 && y < CON.h && Math.abs(z) < CON.z));
  }

  private strip() {
    this.work.clear();
    for (const o of [...this.group.children]) if (o !== this.rotor) this.group.remove(o);
    this.rotor.clear();
    if (this.curtain) this.fx.remove(this.curtain);
    this.curtain = this.guestBlob = null;
    for (const t of this.trash) t.dispose();
    this.shade?.depthTexture?.dispose();
    this.shade?.dispose();
    this.signs?.dispose();
    this.trash = [];
    this.near = [];
    this.inner = [];
    this.cover = [];
    this.blocks = [];
    this.walks.length = this.berths.length = this.posts.length = 0;
    this.shape = this.shade = this.signs = null;
    this.u.uShadowOn!.value = 0;
    this.lights.reset();
    this.lights.flush();
    this.stage = 0;
  }

  dispose() {
    this.dead = true;
    this.strip();
    this.lights.dispose();
    this.speck.dispose();
    this.world.scene.remove(this.group);
    this.world.fx.remove(this.fx);
  }
}
