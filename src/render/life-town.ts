import * as THREE from 'three';
import { smoothstep, type Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { Block, CityLayout } from '../universe/citylayout';
import { dirToFace } from '../universe/cubesphere';
import { FxFollow } from './life-mesh';
import { patchLit } from './lit';
import type { PlanetBody } from './planet';
import { DEPTH_GLSL, LIT_PARS } from './shaders/common';
import type { World } from './world';

/** Pigeons, or whatever has that job here: a dozen or so going round a square, wings and all. */
const FLOCKS = 4, BIRDS = 13;
/** Steam out of the drains, smoke off the works. A handful, each a column that can be followed down to where it comes from. */
const STEAM = 7, SMOKE = 9, PUFFS = 12;
interface Rise { p: THREE.Vector3; smoke: boolean; seed: number }
interface Found { rise: Rise[]; flock: { p: THREE.Vector3; r: number; h: number; seed: number } | null }

export class TownAir {
  private birds: THREE.InstancedBufferGeometry;
  private flock: THREE.Mesh;
  private puffs: THREE.InstancedBufferGeometry;
  private cloud: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private sky: FxFollow;
  private found = new Map<number, Found>();
  private todo: [number, number, number][] = [];
  private last = new THREE.Vector3(1e12, 0, 0);
  private time = { value: 0 };
  private day = { value: 1 };
  private here: Found[] = [];
  private readonly airy: boolean;

  constructor(private world: World, private body: PlanetBody, private root: THREE.Group, private layout: CityLayout) {
    this.airy = !!body.def.atmosphere;
    const b = (this.birds = new THREE.InstancedBufferGeometry()), p: number[] = [], w: number[] = [], idx: number[] = [];
    // Nose toward +z. `aW` is how far out along the wing.
    const tri = (...q: readonly (readonly [number, number, number])[]) => { const o = p.length / 3; for (const v of q) { p.push(...v); w.push(Math.abs(v[0]) > 0.07 ? Math.abs(v[0]) : 0); } idx.push(o, o + 1, o + 2); if (q.length > 3) idx.push(o, o + 2, o + 3); };
    for (const s of [-1, 1] as const) {
      tri([0, 0.05, 0.1], [0.06 * s, 0, 0.05], [0, 0, 0.34]); tri([0, 0.05, 0.1], [0, 0.02, -0.26], [0.06 * s, 0, 0.05]); tri([0, -0.05, 0.08], [0, 0, 0.34], [0.06 * s, 0, 0.05]); tri([0, -0.05, 0.08], [0.06 * s, 0, 0.05], [0, 0.02, -0.26]);
      tri([0, 0.02, -0.2], [0.09 * s * 0.7, 0.02, -0.44], [0, 0.02, -0.4]);
      tri([0.03 * s, 0.03, 0.17], [0.34 * s, 0.03, 0.2], [0.34 * s, 0.03, -0.06], [0.03 * s, 0.03, -0.09]); tri([0.34 * s, 0.03, 0.2], [0.74 * s, 0.03, -0.02], [0.68 * s, 0.03, -0.1], [0.34 * s, 0.03, -0.06]);
    }
    b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); b.setAttribute('aW', new THREE.Float32BufferAttribute(w, 1)); b.setIndex(idx);
    const at = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    for (const k of ['aC', 'aU', 'aS']) b.setAttribute(k, at(FLOCKS * BIRDS));
    b.instanceCount = 0;
    const mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), body.lit, {
      key: 'townbird', uniforms: { uTime: this.time, uDay: this.day },
      vertPars: `attribute float aW; attribute vec4 aC, aU, aS; uniform float uTime, uDay; varying float vTone;
        void bird(inout vec3 p, inout vec3 n) {
          vec3 U = aU.xyz, E = normalize(cross(abs(U.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), U)), N = cross(U, E);
          float t = uTime * aS.y + aS.x, r = aC.w * (1.0 + 0.22 * sin(t * 0.37 + aS.w * 9.0)), c = cos(t), s = sin(t);
          vec3 F = normalize(N * c - E * s), O = E * c + N * s, at = aC.xyz + O * r + U * (aU.w + 2.4 * sin(t * 0.9 + aS.w * 20.0));
          // A few beats, then a glide, banking into the turn.
          float beat = smoothstep(-0.3, 0.3, sin(uTime * 0.8 + aS.w * 40.0)), a = 0.16 + beat * 0.75 * sin(uTime * (17.0 + aS.w * 4.0) + aS.w * 60.0);
          float side = sign(p.x); vec3 q = vec3(side * min(abs(p.x), 0.34), p.y, p.z), m = vec3(0.0, 1.0, 0.0);
          if (aW > 0.0) { float o = aW; q = vec3(side * o * cos(a * (0.7 + 0.5 * o)), p.y + o * sin(a), p.z); m = vec3(-side * sin(a), cos(a), 0.0); }
          vec3 X = normalize(cross(U, F)), T = normalize(U - O * 0.45); X = normalize(cross(T, F));
          float far = length((modelViewMatrix * vec4(at, 1.0)).xyz), k = aS.z * uDay * smoothstep(230.0, 170.0, far);
          p = at + (X * q.x + T * q.y + F * q.z) * k; n = X * m.x + T * m.y + F * m.z; vTone = aS.w - aW * 0.3;
        }`,
      vertNormal: 'vec3 rp = position; bird(rp, objectNormal);', vertBegin: 'transformed = rp;', fragPars: 'varying float vTone;',
      color: 'diffuseColor.rgb = mix(vec3(0.07, 0.075, 0.085), vec3(0.42, 0.42, 0.43), smoothstep(0.2, 0.9, vTone));',
    });
    this.flock = new THREE.Mesh(b, mat);
    this.flock.frustumCulled = false;
    root.add(this.flock);

    const g = (this.puffs = new THREE.InstancedBufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const k of ['aP', 'aQ']) g.setAttribute(k, at((STEAM + SMOKE) * PUFFS));
    g.instanceCount = 0;
    this.cloud = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...body.lit, ...world.pipe.depthUniforms, uTime: this.time, uDetail: { value: world.tex.detail } },
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aP, aQ; uniform float uTime; varying vec2 vQ; varying vec3 vP; varying vec3 vK;
        void main() {
          // aP: foot, smoke or steam. aQ: up, and where in the column this puff is.
          float smoke = step(0.5, aP.w), luck = fract(aP.w * 7.31), t = fract(uTime / mix(4.5, 17.0, smoke) + aQ.w), lone = fract(aQ.w * 57.3 + luck);
          vec3 U = aQ.xyz, E = normalize(cross(vec3(0.0, 1.0, 0.0), U)), N = cross(U, E);
          float high = mix(4.2, 46.0, smoke) * (1.0 - (1.0 - t) * (1.0 - t) * 0.6 - 0.4 * (1.0 - t)), off = mix(0.9, 26.0, smoke) * t * t, a = lone * 6.28;
          vec3 p = aP.xyz + U * high + E * (off + sin(a + t * 3.0) * t * mix(0.35, 2.4, smoke)) + N * cos(a) * t * mix(0.35, 2.4, smoke);
          vec4 v = modelViewMatrix * vec4(p, 1.0); float size = mix(mix(0.28, 1.25, t), mix(1.5, 9.5, t), smoke), d = length(v.xyz);
          float c = cos(a + t * 0.8), s = sin(a + t * 0.8);
          vQ = position.xy; v.xy += mat2(c, s, -s, c) * position.xy * size; vP = v.xyz;
          vK = vec3(smoothstep(0.0, 0.12, t) * pow(1.0 - t, 1.3) * mix(0.2, 0.34, smoke) * smoothstep(size * 0.4, size * 1.8 + 0.6, d) * (1.0 - smoothstep(0.75, 1.0, d / mix(110.0, 1300.0, smoke))), smoke, lone);
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec3 vP; varying vec3 vK; uniform vec2 uRes; uniform sampler2D uDetail;
        ${LIT_PARS}
        ${DEPTH_GLSL}
        void main() {
          float r = length(vQ); if (r > 1.0) discard;
          float gap = viewDepth(gl_FragCoord.xy / uRes) + vP.z; if (gap < 0.0) discard;
          float n = texture2D(uDetail, vQ * 0.22 + vK.z * 3.7).r, a = smoothstep(1.0, 0.1, r + (n - 0.5) * 0.9) * vK.x * smoothstep(0.0, mix(0.6, 4.0, vK.y), gap);
          vec3 E = sunAt(vP), S = skyAt(vP, vec3(0.0, 1.0, 0.0)); float f = max(dot(normalize(vP), uSunV), 0.0);
          vec3 c = mix(vec3(0.8), vec3(0.3, 0.28, 0.26), vK.y) * (E * (0.1 + 0.25 * pow(f, 6.0) + 0.05 * vQ.y) + S * 0.34 + vec3(0.012, 0.01, 0.007) * (1.0 - vK.y));
          gl_FragColor = vec4(c * a, a);
        }`,
    }));
    this.cloud.frustumCulled = false;
    this.cloud.renderOrder = 3;
    this.sky = new FxFollow(body.group);
    this.sky.add(this.cloud);
    world.fx.add(this.sky);
  }

  /** What rises out of one block, and what circles over it. */
  private look(face: number, cx: number, cy: number): Found {
    const L = this.layout, o = L.block(face, cx, cy), out: Found = { rise: [], flock: null };
    if (!o) return out;
    const look = L.look(o), r = new Rng(hash32(o.key, 0xa1f)), d: Vec3 = [0, 0, 0], at = (x: number, z: number, h: number) => { L.at(o, x, z, d); return new THREE.Vector3(...d).multiplyScalar(L.R + h); };
    // Drains are down the middle of the narrow streets, between the lanes.
    const damp = (L.style === 'patched' || L.style === 'brass' ? 0.34 : 0.14) + (look.temper === 'neon' || look.temper === 'works' ? 0.24 : 0);
    if (cx % 8 && r.chance(damp)) { const z = r.range(-0.3, 0.3) * o.lv; L.at(o, -o.lu / 2, z, d); out.rise.push({ p: at(-o.lu / 2, z, L.terrain.height(...d) + 0.05), smoke: false, seed: r.next() }); }
    if (look.temper === 'works' || (L.style === 'patched' && r.chance(0.3))) {
      const v = this.stack(o);
      if (v) out.rise.push({ p: at(v.x, v.z, o.ground + v.t), smoke: true, seed: r.next() });
    }
    if ((o.kind === 'plaza' || o.kind === 'park') && r.chance(0.8)) out.flock = { p: at(r.range(-12, 12), r.range(-12, 12), o.ground), r: r.range(15, 34), h: r.range(13, 26), seed: r.seed() };
    return out;
  }
  /** A thin round thing on a roof with nothing on top of it is a chimney. */
  private stack(o: Block) {
    return o.vols.filter((v) => v.n >= 8 && v.hx < 3.2 && v.taper > 0.5 && v.t > 14 && !o.vols.some((q) => q !== v && q.t > v.t && Math.abs(q.x - v.x) < q.hx && Math.abs(q.z - v.z) < q.hz)).sort((a, b) => b.t - a.t)[0];
  }

  update(time: number, f: THREE.Vector3, near: boolean) {
    const L = this.layout, high = f.length() - L.R;
    this.flock.visible = this.cloud.visible = near && high < 6000 && this.airy;
    if (!this.flock.visible) return;
    this.time.value = time % 3600;
    const up = u0.copy(f).normalize();
    this.day.value = smoothstep(-0.03, 0.08, u1.copy(this.body.sunDir).applyQuaternion(q0.copy(this.body.quat).invert()).dot(up));
    const next = this.todo.pop();
    if (next) { const k = (next[0] * 8192 + next[1]) * 8192 + next[2]; if (!this.found.has(k)) this.found.set(k, this.look(...next)); }
    if (this.last.distanceToSquared(f) < 40 * 40 && !(next && !this.todo.length)) return;
    this.last.copy(f);
    if (this.found.size > 900) this.found.clear();
    const c = dirToFace(up.x, up.y, up.z), cx = Math.floor(((c.u + 1) * L.N) / 2), cy = Math.floor(((c.v + 1) * L.N) / 2);
    this.here.length = this.todo.length = 0;
    for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
      const x = cx + i, y = cy + j;
      if (x < 0 || y < 0 || x >= L.N || y >= L.N) continue;
      const q = this.found.get((c.face * 8192 + x) * 8192 + y);
      if (q) this.here.push(q); else this.todo.push([c.face, x, y]);
    }
    this.todo.sort((a, b) => Math.hypot(b[1] - cx, b[2] - cy) - Math.hypot(a[1] - cx, a[2] - cy));
    this.fill(f);
  }
  private fill(f: THREE.Vector3) {
    this.root.add(this.flock);
    this.flock.position.copy(f); this.cloud.position.copy(f);
    const G = this.birds.attributes, C = G.aC as THREE.InstancedBufferAttribute, U = G.aU as THREE.InstancedBufferAttribute, S = G.aS as THREE.InstancedBufferAttribute;
    let n = 0;
    for (const q of this.here.flatMap((h) => (h.flock ? [h.flock] : [])).sort((a, b) => a.p.distanceToSquared(f) - b.p.distanceToSquared(f)).slice(0, FLOCKS)) {
      const r = new Rng(q.seed), up = u0.copy(q.p).normalize(), a = r.range(0, 6.28), v = r.range(5.5, 7.5);
      for (let i = 0; i < BIRDS; i++) {
        const R = q.r + r.gauss() * 2.6;
        C.setXYZW(n, q.p.x - f.x, q.p.y - f.y, q.p.z - f.z, R); U.setXYZW(n, up.x, up.y, up.z, q.h + r.gauss() * 1.7);
        S.setXYZW(n++, a + r.gauss() * 0.24, v / q.r, r.range(0.75, 1.05), r.next());
      }
    }
    this.birds.instanceCount = n;
    for (const x of [C, U, S]) x.needsUpdate = true;
    const P = this.puffs.attributes.aP as THREE.InstancedBufferAttribute, Q = this.puffs.attributes.aQ as THREE.InstancedBufferAttribute, all = this.here.flatMap((h) => h.rise).sort((a, b) => a.p.distanceToSquared(f) - b.p.distanceToSquared(f));
    let m = 0;
    for (const s of [...all.filter((q) => !q.smoke).slice(0, STEAM), ...all.filter((q) => q.smoke).slice(0, SMOKE)]) {
      const up = u0.copy(s.p).normalize();
      for (let i = 0; i < PUFFS; i++) { P.setXYZW(m, s.p.x - f.x, s.p.y - f.y, s.p.z - f.z, (s.smoke ? 0.55 : 0.05) + s.seed * 0.4); Q.setXYZW(m++, up.x, up.y, up.z, (i + ((s.seed * 97 * (i + 1)) % 1) * 0.6) / PUFFS); }
    }
    this.puffs.instanceCount = m;
    P.needsUpdate = Q.needsUpdate = true;
  }
  dispose() {
    this.root.remove(this.flock);
    this.world.fx.remove(this.sky);
    for (const m of [this.flock, this.cloud]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
  }
}
const u0 = new THREE.Vector3(), u1 = new THREE.Vector3(), q0 = new THREE.Quaternion();
