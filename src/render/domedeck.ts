import * as THREE from 'three';
import { clamp, damp, type Rgb } from '../core/math';
import { NARROW, floorIn, openIn, roofIn, waterAt, type DomePlan } from '../universe/domeplan';
import { drawInside, drawOutside, type DomeLook, type Inside } from './domekit';
import { Hulk, hulkMat, shadeHulk } from './hulkkit';
import { LAMPS } from './lit';
import { RoomDeck, type RoomHit } from './roomdeck';
import type { SeaLook } from './seakit';
import { DEPTH_GLSL } from './shaders/common';
import type { World } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** What there is to see of the sea from somewhere dry. Drawn on whatever pane it is seen through, by asking where that pane looks. */
const SEA = /* glsl */ `uniform vec3 uSea, uSun; uniform float uTime, uBed, uDay; uniform sampler2D uDetail;
  vec3 seaOut(vec3 eye, vec3 d) {
    vec3 far = uSea * (0.15 + 0.4 * uDay), up = uSea * 0.75 * (0.08 + uDay) + uSun * 0.02 * uDay; float h = d.y; vec3 c = mix(far * 0.35, far, smoothstep(-0.5, 0.15, h)); c = mix(c, up * 2.2, pow(clamp(h, 0.0, 1.0), 1.6));
    // Rays, leaning, from nowhere that can be pointed at.
    float az = atan(d.z, d.x), ry = texture2D(uDetail, vec2(az * 0.5 + h * 0.16 + uTime * 0.004, 0.13 + uTime * 0.003)).r * texture2D(uDetail, vec2(az * 1.3 + h * 0.4 - uTime * 0.006, 0.7)).g; c += up * 2.4 * smoothstep(0.18, 0.5, ry) * smoothstep(-0.1, 0.5, h) * uDay * 0.8;
    // Hills, one behind another.
    for (int i = 2; i >= 0; i--) { float k = float(i), r = 0.02 + 0.1 * (2.0 - k) * 0.3 + 0.34 * (texture2D(uDetail, vec2(az * 0.19 + k * 0.37, 0.31 + k * 0.2)).r - 0.42) + 0.09 * (texture2D(uDetail, vec2(az * 1.1 + k * 0.7, 0.8)).g - 0.4) - eye.y * 0.004; c = mix(c, far * (0.3 + 0.18 * k), smoothstep(r + 0.012 * (k + 1.0), r, h) * 0.85); }
    if (d.y < -0.02) { float t = (eye.y - uBed) / -d.y; vec2 q = eye.xz + d.xz * t; float g = texture2D(uDetail, q / 7.0).r, w = pow(texture2D(uDetail, q / 5.0 + uTime * 0.02).g * texture2D(uDetail, q / 4.1 - uTime * 0.017).r * 2.6, 3.0); vec3 s = (uSea * 2.2 + vec3(0.03)) * (0.35 + 0.8 * g) * (0.1 + uDay) * (0.8 + w * 0.9); c = mix(far * 0.6, s, exp(-t * 0.055)); }
    return c; }`;
const EYE = 'varying vec3 vR; varying vec3 vL; varying float vVZ;', EYE_V = 'vec4 w = modelMatrix * vec4(position, 1.0); mat3 inv = transpose(mat3(viewDeck)); vR = inv * w.xyz; vL = vR + uAt; gl_Position = projectionMatrix * viewMatrix * w; vVZ = -(viewMatrix * w).z;';

const LV = '\n#include <common>\n#include <logdepthbuf_pars_vertex>\n', LV2 = '\n#include <logdepthbuf_vertex>\n', LF = '\n#include <common>\n#include <logdepthbuf_pars_fragment>\n', LF2 = '\n#include <logdepthbuf_fragment>\n';
/** Things in `fx` are laid over a finished picture, so they look for themselves whether anything is in front of them. */
const OVER = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const, HID = `uniform vec2 uRes; ${DEPTH_GLSL} void hidden() { if (viewDepth(gl_FragCoord.xy / uRes) < vVZ - 0.01) discard; }`;

/** Everything about a station that takes a while to make. Made while somebody is still swimming towards it, and kept. */
export class DomeKit {
  inside: Inside | null = null; geo: THREE.BufferGeometry | null = null; leaf: THREE.BufferGeometry | null = null; out: THREE.BufferGeometry | null = null;
  constructor(readonly plan: DomePlan, readonly look: DomeLook, readonly seed: number, readonly bed: number) {}
  *build(): Generator<void, void> {
    const p = this.plan, i = drawInside(p, this.look, this.seed); yield; const ray = (x: number, y: number, z: number, a: number, b: number, c: number, m: number) => march(p, x, y, z, a, b, c, Math.min(m, 6), () => false).d * (m / Math.min(m, 6)), same = (q: readonly [number, number, number]) => q, s = yield* shadeHulk(i.hulk, ray, same, same, 0.12); yield;
    this.geo = i.hulk.build(s); yield; this.leaf = i.leaf.build(); this.out = drawOutside(p, this.look, () => this.bed, { hall: false, lit: p.mood === 'kept' }).build(); this.inside = i;
  }
  dispose() { this.geo?.dispose(); this.leaf?.dispose(); this.out?.dispose(); }
}
function march(p: DomePlan, x: number, y: number, z: number, a: number, b: number, c: number, max: number, shut: (l: number) => boolean): { d: number; wall: boolean } {
  let t = 0; for (let k = 0; k < 60 && t < max; k++) { const X = x + a * t, Y = y + b * t, Z = z + c * t, o = -openIn(p, X, Z, shut), f = Y - floorIn(p, X, Z), r = roofIn(p, X, Z) - Y, e = Math.min(o, f, r); if (e < 0.02) return { d: t, wall: o <= Math.min(f, r) }; t += Math.max(0.05, e * 0.8); } return { d: max, wall: false };
}

/** The inside of a station. */
export class DomeDeck extends RoomDeck {
  readonly door: { pos: THREE.Vector3; face: THREE.Vector3 }; readonly doors: { leaf: THREE.Mesh; k: number }[] = []; /** Height of the water over each room's floor, deck metres; far below if dry. */ readonly level: number[];
  /** How much light each room has, 0 to 1 and over. */ readonly power: number[]; /** Lamps that are not the station's: a torch, a spark. */ readonly extra: { x: number; y: number; z: number; r: number; c: Rgb }[] = [];
  private u: Record<string, THREE.IUniform>; private w: Record<string, THREE.IUniform>; private bin: { dispose(): void }[] = []; private tops: { m: THREE.Mesh; i: number; base: number }[] = []; private fog: THREE.Mesh; private at = V(); readonly time2 = { value: 0 };
  day = 1;
  constructor(world: World, readonly kit: DomeKit, id: string, name: string, sea: SeaLook, readonly shut: (link: number) => boolean, water: THREE.Color) {
    super(world, { id, name, seed: kit.seed }, 60); const p = kit.plan, I = kit.inside!, pool = p.rooms[0]!, dir = V(p.rooms[1]!.x - pool.x, 0, p.rooms[1]!.z - pool.z).normalize(), D = world.tex.detail, keep = <T extends { dispose(): void }>(x: T) => { this.bin.push(x); return x; };
    this.door = { pos: V(pool.x - dir.z * 3.1, 0, pool.z + dir.x * 3.1), face: dir.clone() }; this.level = p.rooms.map(() => -9); this.power = p.rooms.map(() => 0);
    const grown = p.mood === 'kept' ? 0 : 0.7, mat = keep(hulkMat(world.self, D, this.time2, { line: -99, under: [0, 0, 0], grown, turf: sea.turf, crust: sea.crust, silt: [0.1, 0.11, 0.08], worn: p.mood === 'kept' ? 0.12 : 0.9 })), body = new THREE.Mesh(kit.geo!, mat); body.receiveShadow = true; this.group.add(body);
    p.links.forEach((l) => { const m = new THREE.Mesh(kit.leaf!, mat); m.position.set(l.dx, floorIn(p, l.dx, l.dz), l.dz); m.rotation.y = l.dr; m.visible = l.door; this.group.add(m); this.doors.push({ leaf: m, k: 1 }); });
    // Outdoors, such as it is.
    const u = this.u = { uTime: this.time2, uDetail: { value: D }, uSea: { value: water.clone() }, uSun: { value: new THREE.Color(1, 0.95, 0.85) }, uBed: { value: kit.bed }, uDay: { value: 1 }, uAt: { value: V() }, viewDeck: { value: new THREE.Matrix4() } }, pane = keep(new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: `${LV} uniform mat4 viewDeck; uniform vec3 uAt; ${EYE} void main() { ${EYE_V} ${LV2} }`, fragmentShader: `${LF} ${EYE} uniform vec3 uAt; ${SEA} void main() { ${LF2} gl_FragColor = vec4(seaOut(uAt, normalize(vR)), 1.0); }` }));
    const ball = keep(new THREE.SphereGeometry(44, 40, 24)), sky = new THREE.Mesh(ball, pane); sky.position.set(p.rooms[1]!.x, 0, p.rooms[1]!.z); sky.frustumCulled = false; this.group.add(sky);
    const disc = keep(new THREE.CircleGeometry(0.42, 24)); for (const q of I.ports) { const m = new THREE.Mesh(disc, pane); m.position.set(q.x + Math.sin(q.r) * 0.03, q.y, q.z + Math.cos(q.r) * 0.03); m.rotation.y = q.r; this.group.add(m); }
    this.group.add(new THREE.Mesh(kit.out!, keep(hulkMat(world.self, D, this.time2, { line: -99, under: [0, 0, 0], grown: 1, turf: sea.turf, crust: sea.crust, silt: [0.2, 0.2, 0.15] }))));
    this.shoal(keep, sea.live);
    // The pool, which is the front door, and lit from under by whatever day there is.
    const top = (g: THREE.BufferGeometry, uu: Record<string, THREE.IUniform>, frag: string) => { const m = new THREE.Mesh(keep(g), keep(new THREE.ShaderMaterial({ uniforms: { ...world.pipe.depthUniforms, ...uu }, ...OVER, side: THREE.DoubleSide, vertexShader: `uniform mat4 viewDeck; uniform vec3 uAt; ${EYE} void main() { ${EYE_V} }`, fragmentShader: frag }))); m.renderOrder = 2; this.fx.add(m); return m; }, rip = /* glsl */ `uniform vec3 uAt, uMurk; uniform sampler2D uDetail; uniform float uTime; vec3 ripple(vec2 q) { vec2 a = texture2D(uDetail, q * 0.11 + uTime * 0.012).rg, b = texture2D(uDetail, q * 0.29 - uTime * 0.017).rg; return normalize(vec3((a.x + b.x - 0.9) * 0.55, 1.0, (a.y + b.y - 0.9) * 0.55)); }`;
    const pg = new THREE.CircleGeometry(p.pool.r + 0.02, 40).rotateX(-Math.PI / 2), pm = top(pg, { ...u, uMurk: { value: water } }, `${EYE} ${SEA} ${rip.replace('uniform sampler2D uDetail; uniform float uTime;', '')} ${HID} void main() { hidden(); vec3 v = normalize(vR), n = ripple(vL.xz * 2.0); float f = pow(1.0 - abs(dot(v, n)), 4.0), e = length(vL.xz - vec2(${p.pool.x.toFixed(3)}, ${p.pool.z.toFixed(3)})); vec3 c = uSea * (0.5 + 2.2 * uDay) * (0.7 + 0.9 * pow(texture2D(uDetail, (vL.xz + n.xz * 0.6) * 0.4 + uTime * 0.02).r, 2.0) * 2.0); c += vec3(0.5, 0.42, 0.3) * f * 0.5 + pow(max(0.0, n.x * 1.6), 6.0) * 2.0; c *= 0.55 + 0.45 * smoothstep(${p.pool.r.toFixed(2)}, ${(p.pool.r - 0.6).toFixed(2)}, e); gl_FragColor = vec4(c * 0.96, 0.96); }`); pm.position.set(p.pool.x, -0.24, p.pool.z);
    // Water where there should not be any.
    const w = this.w = { ...u, ...world.pipe.depthUniforms, uMurk: { value: water.clone().multiplyScalar(0.4).add(new THREE.Color(0.006, 0.012, 0.01)) }, uLit: { value: 0 }, uLevel: { value: -9 } }, surf = `${EYE} ${rip} uniform float uLit; ${HID} void main() { hidden(); vec3 v = normalize(vR), n = ripple(vL.xz); float up = step(0.0, uAt.y - vL.y), f = 0.06 + 0.94 * pow(1.0 - abs(dot(v, n)), 4.0), d = texture2D(uDetail, vL.xz * 0.7 + 0.3).g; vec3 c = uMurk * (0.35 + 0.5 * uLit) + vec3(0.11, 0.12, 0.11) * f * (0.12 + uLit) + smoothstep(0.62, 0.72, d) * vec3(0.03, 0.035, 0.02); float al = mix(0.35 + 0.4 * f, 0.8 + 0.2 * f, up); gl_FragColor = vec4(c * al, al); }`;
    p.rooms.forEach((q, i) => { if (!i) return; const m = top(new THREE.CircleGeometry(q.r, 40).rotateX(-Math.PI / 2), w, surf); m.position.set(q.x, 0, q.z); this.tops.push({ m, i, base: q.y }); });
    p.links.forEach((l) => { const L0 = Math.hypot(l.x1 - l.x0, l.z1 - l.z0), A = p.rooms[l.a]!, B = p.rooms[l.b]!, e = 1.4 - (A.r - Math.sqrt(A.r * A.r - NARROW * NARROW)), g = 1.4 - (B.r - Math.sqrt(B.r * B.r - NARROW * NARROW)), mid = l.door ? Math.hypot(l.dx - l.x0, l.dz - l.z0) : L0 - g, put = (u0: number, u1: number, i: number) => { const m = top(new THREE.PlaneGeometry(NARROW * 2, u1 - u0).rotateX(-Math.PI / 2), w, surf), u = (u0 + u1) / 2 / L0; m.position.set(l.x0 + (l.x1 - l.x0) * u, 0, l.z0 + (l.z1 - l.z0) * u); m.rotation.y = l.dr; this.tops.push({ m, i, base: -2.4 }); }; put(e, mid, l.a); if (l.door) put(mid, L0 - g, l.b); });
    const fg = keep(new THREE.BufferGeometry()); fg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.fog = new THREE.Mesh(fg, keep(new THREE.ShaderMaterial({ uniforms: w, ...OVER, vertexShader: 'varying vec2 vU; void main() { vU = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: /* glsl */ `varying vec2 vU; uniform vec3 uMurk; uniform float uLit; ${DEPTH_GLSL} void main() { float d = viewDepth(vU); float al = 1.0 - exp(-0.05 - d * 0.2); gl_FragColor = vec4(uMurk * (0.3 + 0.7 * uLit) * al, al); }` }))); this.fog.frustumCulled = false; this.fog.renderOrder = 5; this.fx.add(this.fog);
    const last = new THREE.Object3D(); last.updateMatrixWorld = () => this.aim(); this.group.add(last);
  }
  /** Fish, going round, looking in. */
  private shoal(keep: <T extends { dispose(): void }>(x: T) => T, live: readonly Rgb[]) {
    const k = new Hulk(); k.mat('clean', [1, 1, 1]).at(0, 0, 0, () => k.lathe([[0.001, -0.5], [0.07, -0.34], [0.15, -0.05], [0.12, 0.2], [0.001, 0.42]], 8), 0, Math.PI / 2); k.quad([0, 0, -0.44], [0, 0.17, -0.72], [0, 0, -0.62], [0, -0.17, -0.72]); const b = k.build(), g = keep(new THREE.InstancedBufferGeometry()), n = 70, a = new Float32Array(n * 4), c = new Float32Array(n * 3); g.setAttribute('position', b.getAttribute('position')); g.setAttribute('normal', b.getAttribute('normal')); g.setIndex(b.index);
    for (let i = 0; i < n; i++) { const s = i % 3, h = (i * 0.618) % 1, h2 = (i * 0.755) % 1; a.set([[10.5, 14, 19][s]! + h * 3, [3.5, 7.5, 5][s]! + h2 * 2.6, s * 2.1 + (i / n) * 2.4 + h * 0.4, [0.5, 0.8, 1.7][s]!], i * 4); c.set(live[(s * 2) % live.length]!, i * 3); }
    g.setAttribute('aO', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(c, 3)); g.instanceCount = n; const q = this.kit.plan.rooms[1]!;
    const m = new THREE.Mesh(g, keep(new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.DoubleSide, vertexShader: /* glsl */ `${LV} attribute vec4 aO; attribute vec3 aC; uniform float uTime; varying vec3 vN, vC; varying float vD; void main() { float a = aO.z + uTime * 0.7 / aO.x * (aO.w > 1.0 ? -1.0 : 1.0), dir = aO.w > 1.0 ? -1.0 : 1.0; vec3 p = position * aO.w; p.x += sin(uTime * 7.0 + aO.z * 40.0 - position.z * 5.0) * 0.07 * aO.w * (0.5 - position.z); vec3 T = vec3(-sin(a), 0.0, cos(a)) * dir, X = normalize(cross(vec3(0.0, 1.0, 0.0), T)); vec3 w = vec3(cos(a), 0.0, sin(a)) * (aO.x + sin(uTime * 0.3 + aO.z * 9.0)) + vec3(0.0, aO.y + sin(uTime * 0.4 + aO.z * 5.0) * 0.5, 0.0) + X * p.x + vec3(0.0, p.y, 0.0) + T * p.z; vN = X * normal.x + vec3(0.0, normal.y, 0.0) + T * normal.z; vC = aC; vec4 v = modelViewMatrix * vec4(w, 1.0); vD = length(v.xyz); gl_Position = projectionMatrix * v; ${LV2} }`, fragmentShader: /* glsl */ `${LF} varying vec3 vN, vC; varying float vD; uniform vec3 uSea; uniform float uDay; void main() { ${LF2} float up = 0.5 + 0.5 * normalize(vN).y; vec3 c = mix(vec3(0.5), vC, 0.7) * (uSea * 3.0 + 0.02) * (0.1 + up * 1.9) * (0.12 + uDay); gl_FragColor = vec4(mix(uSea * (0.15 + 0.4 * uDay), c, exp(-vD * 0.06)), 1.0); }` }))); m.position.set(q.x, q.y + 1, q.z); m.frustumCulled = false; this.group.add(m);
  }
  get ready() { return true; }
  private in2(x: number, z: number) { return openIn(this.kit.plan, x, z, this.shut); }
  inPool(x: number, z: number) { const p = this.kit.plan.pool; return Math.hypot(x - p.x, z - p.z) < p.r - 0.15; }
  floor(x: number, y: number, z: number) { const p = this.kit.plan; if (openIn(p, x, z) > 0.4) return null; if (this.inPool(x, z)) return -1.9; let f = floorIn(p, x, z); for (const s of this.kit.inside!.stuff) if (Math.hypot(x - s.x, z - s.z) < s.r && y > f + s.h - 0.45) f = Math.max(f, floorIn(p, s.x, s.z) + s.h); return f; }
  ceiling(x: number, _y: number, z: number) { return roofIn(this.kit.plan, x, z); }
  collide(p: THREE.Vector3, r: number) {
    for (let k = 0; k < 3; k++) {
      for (const s of this.kit.inside!.stuff) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), top = floorIn(this.kit.plan, s.x, s.z) + s.h; if (d < s.r + r && d > 1e-4 && p.y < top - 0.3 && p.y > top - s.h - 1) { const q = (s.r + r - d) / d; p.x += dx * q; p.z += dz * q; } }
      const d = this.in2(p.x, p.z) + r; if (d <= 1e-3) break; const e = 0.03, gx = this.in2(p.x + e, p.z) - this.in2(p.x - e, p.z), gz = this.in2(p.x, p.z + e) - this.in2(p.x, p.z - e), l = Math.hypot(gx, gz); if (l < 1e-6) break; p.x -= (gx / l) * Math.min(d, 0.6); p.z -= (gz / l) * Math.min(d, 0.6);
    }
  }
  ray(o: THREE.Vector3, d: THREE.Vector3, max: number): RoomHit | null {
    const h = march(this.kit.plan, o.x, o.y, o.z, d.x, d.y, d.z, max, this.shut); if (h.d >= max) return null; const x = o.x + d.x * h.d, z = o.z + d.z * h.d, e = 0.03;
    if (!h.wall) return { d: h.d, normal: V(0, d.y < 0 ? 1 : -1, 0) }; return { d: h.d, normal: V(this.in2(x - e, z) - this.in2(x + e, z), 0, this.in2(x, z - e) - this.in2(x, z + e)).normalize() };
  }
  override update(dt: number, time: number, cam: THREE.Vector3) {
    super.update(dt, time, cam); this.world.eye = 0.85; this.time2.value = time % 3600; const u = this.u; u.uDay!.value = this.day; this.toLocal(cam, this.at); (u.uAt!.value as THREE.Vector3).copy(this.at); const p = this.kit.plan;
    this.doors.forEach((d, i) => { if (!p.links[i]!.door) return; const want = this.shut(i) ? 0 : 1; d.k += (want - d.k) * damp(3.2, dt); d.leaf.position.y = floorIn(p, p.links[i]!.dx, p.links[i]!.dz) - 2.44 * d.k; });
    for (const t of this.tops) { const y = this.level[t.i]!; t.m.visible = y > t.base + 0.03; t.m.position.y = y; }
    const here = waterAt(p, this.at.x, this.at.z), lit = clamp(this.power[here] ?? 0, 0, 1); this.w.uLit!.value = lit; this.fog.visible = here > 0 && this.at.y < this.level[here]!;
  }
  /** Whether a spot is under water in here, and by how much. */
  under(p: THREE.Vector3) { return this.level[waterAt(this.kit.plan, p.x, p.z)]! - p.y; }
  private aim() {
    const { world } = this, L = world.self, view = world.camera.matrixWorldInverse, I = this.kit.inside!, v = V(); (this.u.viewDeck!.value as THREE.Matrix4).makeRotationFromQuaternion(this.quat);
    const all = [...this.extra.map((e) => ({ ...e, p: 1, s: -99 })), ...I.lamps.map((l) => { const k = (this.power[l.room] ?? 0) * l.p * 2.4, y = this.level[l.room]! > l.y - 0.3 ? 0.4 : 1; return { x: l.x, y: l.y, z: l.z, r: l.r, c: l.c, p: k * y, s: Math.hypot(l.x - this.at.x, l.z - this.at.z) - l.r }; }).filter((l) => l.p > 0.01)].sort((a, b) => a.s - b.s).slice(0, LAMPS);
    all.forEach((l, i) => { v.set(l.x, l.y, l.z).applyQuaternion(this.quat).add(this.pos).sub(world.camPos).applyMatrix4(view); L.uLamp.value[i]!.set(v.x, v.y, v.z, l.r); L.uLampC.value[i]!.set(l.c[0] * l.p, l.c[1] * l.p, l.c[2] * l.p); }); L.uLampN.value = all.length;
  }
  override dispose() { super.dispose(); this.world.eye = null; this.world.self.uLampN.value = 0; for (const b of this.bin) b.dispose(); }
}
