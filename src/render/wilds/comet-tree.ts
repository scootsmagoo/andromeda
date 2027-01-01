import * as THREE from 'three';
import { TAU, clamp, smoothstep } from '../../core/math';
import { Rng } from '../../core/rng';
import type { World } from '../world';
import { iceMaterial, lump, type HeadView, type HeartU } from './comet-head';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type Rgb = [number, number, number];
/** Where the middle of the crown is, how far out the ice round it sits, how big each piece is, and how many. */
export const CROWN = V(0, 60, 0), ICE_AT = 520, ICE = 285, PIECES = 9;
const LOG = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', LOGF = '#include <common>\n#include <logdepthbuf_pars_fragment>\n';

/** Bark, brass and enamel: colours painted on, lit by hand, since the same thing stands first in a cave and then in the sun. */
function plain(u: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({ uniforms: u, vertexShader: `${LOG} attribute vec3 aC; attribute float aE; varying vec3 vC, vN, vV, vP; varying float vE; void main() { vC = aC; vE = aE; vP = position; mat4 m = modelViewMatrix;
#ifdef USE_INSTANCING
  m = m * instanceMatrix;
#endif
  vN = mat3(m) * normal; vec4 mvPosition = m * vec4(position, 1.0); vV = -mvPosition.xyz; gl_Position = projectionMatrix * mvPosition; #include <logdepthbuf_vertex>
}`.replace('; #include', ';\n#include'), fragmentShader: /* glsl */ `${LOGF} uniform vec3 uSunV, uSunC, uAmb, uHeartC; uniform vec4 uHeart; uniform float uWake, uT; varying vec3 vC, vN, vV, vP; varying float vE;
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), v = normalize(vV), d = uHeart.xyz + vV; float l = length(d), rim = 1.0 - clamp(dot(n, v), 0.0, 1.0), up = 0.7 + 0.3 * n.y;
  vec3 c = mix(vC * vec3(0.55, 0.8, 1.0) + vec3(0.02, 0.05, 0.07), vC, uWake), o = c * (uAmb * up + uSunC * max(dot(n, uSunV), 0.0) + uHeartC * 0.8 * (0.35 + 0.65 * max(0.0, dot(n, d / max(l, 1.0)))) / (1.0 + l * l / (uHeart.w * uHeart.w)));
  o += c * rim * rim * rim * (uAmb + uHeartC * 0.3) * 1.2; if (vE > 0.0) o += vC * vE * uWake * (0.8 + 0.2 * sin(uT * 2.0 + vP.y * 0.05)); else if (vE < 0.0) { float s = sin(vP.y * 0.045 - uT * 1.6 + sin(vP.x * 0.03) * 2.0); o += vec3(1.0, 0.62, 0.45) * smoothstep(0.8, 1.0, s) * uWake * 0.35; }
  gl_FragColor = vec4(min(o, vec3(12.0)), 1.0);
}` });
}
/** Solid shapes run together into one, with a colour for each. `e`: how brightly it burns; less than nothing for bark. */
class Clay {
  p: number[] = []; n: number[] = []; c: number[] = []; e: number[] = []; ix: number[] = [];
  put(g: THREE.BufferGeometry, m: THREE.Matrix4, c: Rgb, e = 0) { const P = g.getAttribute('position'), N = g.getAttribute('normal'), o = this.e.length, v = V(), nm = new THREE.Matrix3().getNormalMatrix(m); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z); this.c.push(...c); this.e.push(e); } const I = g.index; if (I) for (let i = 0; i < I.count; i++) this.ix.push(I.getX(i) + o); else for (let i = 0; i < P.count; i++) this.ix.push(o + i); g.dispose(); return this; }
  ball(x: number, y: number, z: number, r: number, c: Rgb, sy = 1, e = 0) { return this.put(new THREE.SphereGeometry(r, 22, 14), new THREE.Matrix4().makeScale(1, sy, 1).setPosition(x, y, z), c, e); }
  rod(a: V3, b: V3, r0: number, r1: number, c: Rgb, sides = 9, e = 0) { const d = b.clone().sub(a), l = d.length(); return this.put(new THREE.CylinderGeometry(r1, r0, l, sides, 1), new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)), c, e); }
  lathe(pts: [number, number][], x: number, y: number, z: number, c: Rgb, e = 0) { return this.put(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 30), new THREE.Matrix4().makeTranslation(x, y, z), c, e); }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(this.e, 1)); g.setIndex(this.ix); return g; }
}

/** The old gardener, about as tall as a church. Feet at nought, looking along z. The head comes off, to be turned. */
function gardener(): { body: THREE.BufferGeometry; head: THREE.BufferGeometry } {
  const k = new Clay(), green: Rgb = [0.10, 0.26, 0.20], cream: Rgb = [0.55, 0.50, 0.40], brass: Rgb = [0.46, 0.30, 0.12], dark: Rgb = [0.05, 0.05, 0.055], clay: Rgb = [0.42, 0.17, 0.10];
  k.lathe([[0, 0], [34, 2], [44, 14], [47, 34], [43, 58], [31, 76], [17, 84], [0, 86]], 0, 22, 0, green).lathe([[45.5, 0], [48.5, 2], [48.5, 7], [45.5, 9]], 0, 48, 0, brass).lathe([[30, 0], [33, 1.5], [33, 5], [29, 7]], 0, 97, 0, brass);
  // An apron, with a pocket, and what is in the pocket.
  k.put(new THREE.SphereGeometry(48.6, 20, 14, Math.PI * 0.28, Math.PI * 0.44, Math.PI * 0.3, Math.PI * 0.42), new THREE.Matrix4().makeScale(1, 0.95, 1).setPosition(0, 58, 0), cream).ball(0, 46, 46, 9, clay, 0.7).rod(V(-4, 48, 50), V(-9, 70, 54), 1.4, 1.1, brass).rod(V(4, 48, 50), V(6, 66, 55), 1.6, 1.6, [0.3, 0.34, 0.36]);
  k.lathe([[4, 0], [10, 1], [10, 3], [0, 4]], 0, 72, 0, brass); k.ball(0, 74, 42, 7, [1, 0.62, 0.30], 1, 4);
  for (const s of [-1, 1]) { k.rod(V(s * 20, 26, 6), V(s * 26, 8, 34), 9, 8, dark).ball(s * 26, 7, 38, 13, green, 0.62).ball(s * 42, 88, 4, 12, brass).rod(V(s * 42, 88, 4), V(s * 58, 62, 44), 7, 6, dark).ball(s * 58, 62, 44, 8.5, brass).rod(V(s * 58, 62, 44), V(s * 30, 74, 86), 6, 5, green).ball(s * 30, 74, 86, 8, cream); for (let i = 0; i < 4; i++) k.rod(V(s * 30, 70 + i * 4, 88), V(s * (22 - i), 68 + i * 5, 101), 2.2, 1.6, brass, 6); }
  const h = new Clay(); h.lathe([[0, 0], [15, 1], [21, 10], [22, 22], [17, 32], [0, 35]], 0, 4, 0, cream).lathe([[23, 0], [30, 1], [30, 3], [20, 4], [17, 22], [12, 26], [0, 27]], 0, 33, 0, clay).lathe([[20.6, 0], [21.5, 1], [21, 5], [19.6, 6]], 0, 37, 0, green).rod(V(0, 0, 0), V(0, 8, 0), 8, 8, dark);
  for (const s of [-1, 1]) h.put(new THREE.TorusGeometry(6.4, 1.5, 8, 22), new THREE.Matrix4().makeTranslation(s * 8.6, 23, 20.4), brass).ball(s * 8.6, 23, 18.6, 5.2, [1, 0.74, 0.38], 1, 7); h.rod(V(-5, 11, 21.5), V(5, 11, 21.5), 1.1, 1.1, dark); h.rod(V(10, 58, -4), V(13, 74, -8), 0.8, 0.6, [0.2, 0.42, 0.16]).ball(13.4, 76, -8, 4, [1, 0.55, 0.68], 0.7, 1);
  return { body: k.build(), head: h.build() };
}

/** A tree in full leaf, somebody looking after it, and the ice round both. Metres, from the middle of the hollow. */
export class Tree {
  readonly group = new THREE.Group(); readonly nan = new THREE.Group(); readonly head: THREE.Mesh; private bin: { dispose(): void }[] = []; private ice: THREE.InstancedMesh; private bits: THREE.InstancedMesh; readonly pieces: { p: V3; q: THREE.Quaternion; left: number; hit: number; s: number }[] = []; private fly: { p: V3; v: V3; s: number; t: number; q: THREE.Quaternion }[] = []; private nextBit = 0;
  readonly u = { uSunV: { value: V(0, 1, 0) }, uSunC: { value: new THREE.Color(0, 0, 0) }, uAmb: { value: new THREE.Color(0.1, 0.16, 0.22) }, uWake: { value: 0 }, uT: { value: 0 }, uBloom: { value: 0 } } as Record<string, THREE.IUniform>; private geo: { body: THREE.BufferGeometry; head: THREE.BufferGeometry }; readonly mat: THREE.ShaderMaterial;
  constructor(world: World, readonly view: HeadView, seed: number) {
    const keep = <T extends { dispose(): void }>(x: T) => { this.bin.push(x); return x; }, r = new Rng(seed ^ 0x7ee), k = new Clay(), bark: Rgb = [0.16, 0.10, 0.085], tips: { p: V3; d: V3; s: number }[] = [], H = view.u as HeartU; this.u.uHeart = H.uHeart; this.u.uHeartC = H.uHeartC;
    // Grown a joint at a time: each goes on roughly the way the last one went, and wants to be out in the open.
    const grow = (a: V3, d: V3, rad: number, len: number, deep: number) => { let p = a.clone(); const dir = d.clone(), steps = deep === 0 ? 7 : 3; for (let i = 0; i < steps; i++) { const n = p.clone().addScaledVector(dir, len / steps), r0 = rad * (1 - 0.32 * (i / steps)), r1 = rad * (1 - 0.32 * ((i + 1) / steps)); k.rod(p, n, r0, r1, bark, deep < 2 ? 10 : deep < 4 ? 6 : 4, -1); p = n; dir.add(V(r.gauss(), r.gauss(), r.gauss()).multiplyScalar(0.10 + 0.05 * deep)).addScaledVector(p.clone().sub(CROWN).normalize(), deep > 1 ? 0.12 : 0).normalize(); if (deep > 2 && r.chance(0.55)) tips.push({ p: p.clone(), d: dir.clone(), s: r.range(0.6, 1) }); }
      if (deep >= 5) { tips.push({ p, d: dir, s: 1 }, { p: p.clone().addScaledVector(dir, -len * 0.3), d: dir, s: 0.8 }); return; } const n = deep === 0 ? 5 : r.chance(0.35) ? 3 : 2, tw = r.range(0, TAU), x = V(dir.z, 0.3, -dir.x).cross(dir).normalize(), y = dir.clone().cross(x); for (let i = 0; i < n; i++) { const an = tw + (i / n) * TAU + r.range(-0.4, 0.4), lean = deep === 0 ? r.range(0.7, 1.15) : r.range(0.35, 0.75); grow(p, dir.clone().multiplyScalar(Math.cos(lean)).addScaledVector(x, Math.cos(an) * Math.sin(lean)).addScaledVector(y, Math.sin(an) * Math.sin(lean)).normalize(), rad * (n > 2 ? 0.55 : 0.68), len * (deep === 0 ? 0.42 : 0.78), deep + 1); } };
    grow(V(0, -1080, 0), V(0.05, 1, 0.03).normalize(), 52, 860, 0); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + r.range(-0.2, 0.2); let p = V(Math.cos(a) * 26, -1010, Math.sin(a) * 26), d = V(Math.cos(a), -0.35, Math.sin(a)).normalize(), w = r.range(18, 28); for (let j = 0; j < 9; j++) { const n = p.clone().addScaledVector(d, 85); const l = n.length(); if (l > 1080) n.multiplyScalar(1080 / l); k.rod(p, n, w, w * 0.82, bark, 7, -1); w *= 0.82; d = n.clone().sub(p).normalize().add(V(r.gauss(), 0, r.gauss()).multiplyScalar(0.3)).normalize(); p = n; } }
    this.mat = keep(plain(this.u)); const wood = new THREE.Mesh(keep(k.build()), this.mat); wood.frustumCulled = false; this.group.add(wood);
    // Blossom, in bunches.
    const lean = world.tier === 'least' ? 0.4 : world.tier === 'low' ? 0.7 : 1, per = 3, N = Math.min(6200, Math.round(tips.length * per * lean)), A = new Float32Array(N * 4), B = new Float32Array(N * 4); for (let i = 0; i < N; i++) { const t = tips[Math.floor((i / N) * tips.length)]!; A.set([t.p.x + r.gauss() * 15, t.p.y + r.gauss() * 15, t.p.z + r.gauss() * 15, r.range(20, 42) * t.s], i * 4); const d = V(r.gauss(), r.gauss(), r.gauss()).normalize().addScaledVector(t.d, 0.8).normalize(); B.set([d.x, d.y, d.z, r.next()], i * 4); }
    const g = keep(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = N;
    const petals = keep(new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: `${LOG} attribute vec4 aA, aB; uniform float uBloom, uT; varying vec2 vQ; varying vec3 vN, vV; varying vec2 vK; void main() { float far = length(aA.xyz - vec3(0.0, 60.0, 0.0)) / 760.0, k = smoothstep(0.0, 0.28, uBloom * 1.3 - far * 0.9 - 0.12 * aB.w); vec3 n = aB.xyz, x = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), y = cross(n, x); float s = aA.w * mix(0.32, 1.0, k), sw = sin(uT * 0.9 + aB.w * 40.0) * 0.12 * k; n = normalize(n + x * sw); vec3 p = aA.xyz + (x * position.x + y * position.y) * s + aB.xyz * dot(position.xy, position.xy) * s * mix(0.5, 0.22, k); vQ = position.xy; vN = normalMatrix * n; vK = vec2(k, aB.w); vec4 mvPosition = modelViewMatrix * vec4(p, 1.0); vV = -mvPosition.xyz; gl_Position = projectionMatrix * mvPosition;\n#include <logdepthbuf_vertex>\n}`, fragmentShader: /* glsl */ `${LOGF} uniform vec3 uSunV, uSunC, uAmb, uHeartC; uniform float uT; varying vec2 vQ; varying vec3 vN, vV; varying vec2 vK;
void main() {
  float r = length(vQ), a = atan(vQ.y, vQ.x) + vK.y * 6.28, lobes = 0.62 + 0.36 * abs(cos(a * 2.5)); if (r > lobes) discard;
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN); float back = abs(dot(n, uSunV)), e = r / lobes; vec3 ice = vec3(0.16, 0.36, 0.48), c = mix(mix(vec3(1.0, 0.34, 0.50), vec3(1.0, 0.74, 0.80), smoothstep(0.1, 0.9, e)), vec3(1.0, 0.93, 0.9), smoothstep(0.55, 1.0, fract(vK.y * 7.0)) * 0.75); c = mix(c, vec3(1.0, 0.75, 0.3), smoothstep(0.24, 0.12, r)); c = mix(ice, c, vK.x);
  gl_FragColor = vec4(min(c * (uAmb * 1.1 + uSunC * (0.25 + 0.75 * back) * 0.8 + uHeartC * 0.10 + vec3(0.20, 0.13, 0.14) * vK.x) * (0.55 + 0.45 * e), vec3(8.0)), 1.0);
}` })); const P = new THREE.Mesh(g, petals); P.frustumCulled = false; this.group.add(P);
    this.geo = gardener(); keep(this.geo.body); keep(this.geo.head); this.nan.add(new THREE.Mesh(this.geo.body, this.mat)); this.head = new THREE.Mesh(this.geo.head, this.mat); this.head.position.set(0, 106, 0); this.nan.add(this.head); this.nan.traverse((o) => { o.frustumCulled = false; }); this.nan.position.set(150, -905, 125); this.nan.scale.setScalar(1.35); this.nan.lookAt(0, -905, 0); this.head.rotation.x = 0.55; this.group.add(this.nan);
    for (let i = 0; i < PIECES; i++) { const y = 1 - (2 * (i + 0.5)) / PIECES, a = i * 2.399963 + 0.4, q = Math.sqrt(1 - y * y); this.pieces.push({ p: V(Math.cos(a) * q, y, Math.sin(a) * q).multiplyScalar(ICE_AT).add(CROWN), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(r.range(0, 6), r.range(0, 6), r.range(0, 6))), left: 1, hit: 0, s: r.range(0.92, 1.08) }); }
    const m = iceMaterial(view.dark, world, view.u); keep(m); this.ice = new THREE.InstancedMesh(keep(lump(seed ^ 0x1d, [0.10, 0.52, 0.66], 0.35, 4)), m, PIECES); this.bits = new THREE.InstancedMesh(keep(lump(seed ^ 0x2d, [0.10, 0.40, 0.5], 0.5, 1)), m, 90); for (const q of [this.ice, this.bits]) { q.frustumCulled = false; this.bin.push(q); this.group.add(q); } this.bits.count = 0; view.inner.add(this.group);
  }
  /** Another of her, to be put where she is wanted. */
  double() { const g = new THREE.Group(), h = new THREE.Mesh(this.geo.head, this.mat); h.position.set(0, 106, 0); g.add(new THREE.Mesh(this.geo.body, this.mat), h); g.traverse((o) => { o.frustumCulled = false; }); return { g, h }; }
  /** Pieces fly off. */
  chip(at: V3, n: number, s: number) { for (let i = 0; i < n; i++) { const o = (this.fly[this.nextBit] ??= { p: V(), v: V(), s: 0, t: 0, q: new THREE.Quaternion() }); this.nextBit = (this.nextBit + 1) % 90; o.p.copy(at).add(V().randomDirection().multiplyScalar(s * 1.5)); o.v.copy(at).sub(CROWN).normalize().multiplyScalar(60).add(V().randomDirection().multiplyScalar(90)); o.s = s * (0.3 + Math.random()); o.t = 0; o.q.random(); } }
  private m = new THREE.Matrix4(); private s = V(); private v = V(); private spin = new THREE.Quaternion().setFromAxisAngle(V(0.3, 0.8, 0.5).normalize(), 0.03);
  update(dt: number, time: number) {
    this.u.uT!.value = time % 3600; this.pieces.forEach((o, i) => { o.hit = Math.max(0, o.hit - dt * 4); const s = o.left <= 0 ? 0 : ICE * o.s * (0.62 + 0.38 * o.left); this.v.copy(o.p); if (o.hit > 0) this.v.add(V().randomDirection().multiplyScalar(o.hit * 6)); this.ice.setMatrixAt(i, this.m.compose(this.v, o.q, this.s.setScalar(s))); }); this.ice.instanceMatrix.needsUpdate = true;
    let n = 0; for (const o of this.fly) { if (!o || o.t > 6) continue; o.t += dt; o.p.addScaledVector(o.v, dt); o.q.multiply(this.spin); this.bits.setMatrixAt(n++, this.m.compose(o.p, o.q, this.s.setScalar(o.s * clamp((6 - o.t) / 2, 0, 1)))); } this.bits.count = n; this.bits.instanceMatrix.needsUpdate = true; this.ice.visible = this.pieces.some((o) => o.left > 0);
  }
  /** Metres to the ice, the trunk or her. */
  gap(p: { x: number; y: number; z: number }) { let g = 1e9; for (const o of this.pieces) if (o.left > 0) g = Math.min(g, Math.hypot(p.x - o.p.x, p.y - o.p.y, p.z - o.p.z) - ICE * o.s * (0.55 + 0.33 * o.left)); const q = Math.hypot(p.x, p.z); if (p.y < -150) g = Math.min(g, q - 60, Math.hypot(p.x - 150, p.y + 830, p.z - 125) - 105); else g = Math.min(g, Math.hypot(p.x - CROWN.x, p.y - CROWN.y, p.z - CROWN.z) - 60); return g; }
  /** How much of the light in there gets out, from how much ice is gone. */ get free() { return 1 - this.pieces.reduce((a, o) => a + Math.max(0, o.left), 0) / PIECES; }
  dispose() { this.group.removeFromParent(); for (const b of this.bin) b.dispose(); } static ease = smoothstep;
}
