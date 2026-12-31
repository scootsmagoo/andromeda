import * as THREE from 'three';
import { TAU, clamp, lerp, smoothstep } from '../../core/math';
import { Rng } from '../../core/rng';
import { DEPTH_GLSL } from '../shaders/common';
import { Floating } from '../stationkit';
import type { World } from '../world';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V();
/** Samples of the way in, the way round, and the way out. */
const IN = 128, LOOP = 512, ALL = IN + LOOP + IN;
export const WAKES = 40, STIRS = 44;

/** Where the road goes: a river of living light that comes in out of the dark, goes round once, and leaves again. Metres from the middle of it. */
export class Course {
  readonly pts: V3[] = []; private far: number[] = []; readonly long: number; private p: [number, number, number];
  constructor(seed: number) {
    const r = new Rng(seed); this.p = [r.range(0, TAU), r.range(0, TAU), r.range(0, TAU)];
    for (let i = 0; i < ALL; i++) this.pts.push(this.shape(((i - IN) / LOOP) * TAU, V()));
    let l = 0; for (let i = 0; i <= LOOP; i++) { this.far.push(l); if (i < LOOP) l += this.pts[IN + i]!.distanceTo(this.pts[IN + ((i + 1) % LOOP)]!); } this.long = l;
  }
  private shape(t: number, o: V3) { const [p, q, s] = this.p, over = t < 0 ? -t : t > TAU ? t - TAU : 0, R = 23500 * (1 + 0.13 * Math.cos(2 * t + p)) * (1 + 0.62 * over ** 1.6); return o.set(Math.cos(t) * R, 4300 * Math.sin(2 * t + q) + 1500 * Math.sin(3 * t + s) + (t < 0 ? 1 : -1) * 15000 * over ** 1.5, Math.sin(t) * R * 0.94); }
  /** So many metres along. */
  at(s: number, o: V3): V3 { const f = this.index(s), i = Math.floor(f); return o.lerpVectors(this.pts[IN + (i % LOOP)]!, this.pts[IN + ((i + 1) % LOOP)]!, f - i); }
  /** Which way it runs there. */
  way(s: number, o: V3): V3 { this.at(s + 160, o); return o.sub(this.at(s - 160, b)).normalize(); }
  private index(s: number) { s = ((s % this.long) + this.long) % this.long; let lo = 0, hi = LOOP; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.far[m]! <= s) lo = m; else hi = m; } return lo + (s - this.far[lo]!) / Math.max(1e-3, this.far[lo + 1]! - this.far[lo]!); }
  /** The nearest part of it to a point, metres along. */
  near(p: V3): number { let n = 0, bd = Infinity; for (let i = 0; i < LOOP; i += 6) { const d = this.pts[IN + i]!.distanceToSquared(p); if (d < bd) { bd = d; n = i; } } for (let i = n - 6; i <= n + 6; i++) { const k = (i + LOOP) % LOOP, d = this.pts[IN + k]!.distanceToSquared(p); if (d < bd) { bd = d; n = k; } } n = (n + LOOP) % LOOP; const s = this.far[n]!; this.way(s, a); return s + b.copy(p).sub(this.pts[IN + n]!).dot(a); }
}

const PATH = /* glsl */ `uniform highp sampler2D uPath;
  vec3 path(float i) { float k = floor(i); int n = int(k); return mix(texelFetch(uPath, ivec2(n, 0), 0).xyz, texelFetch(uPath, ivec2(min(n + 1, ${ALL - 1}), 0), 0).xyz, i - k); }`;
const ADD = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;

/** What the road is made of: far off a braid of sparks, round it a haze, and close to, living specks that light up when something swims through them. */
export class Plankton {
  private bin: { dispose(): void }[] = []; private group: Floating; private mid = V(); private ref = V(); private by: Floating; private near: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private time = { value: 0 }; readonly glee = { value: 0 };
  /** Places that stir it up, metres from the camera, and how far round them; and where the ship has been, and how brightly. */
  readonly stirs = Array.from({ length: STIRS }, () => new THREE.Vector4(0, 1e7, 0, 1)); readonly wake = Array.from({ length: WAKES }, () => new THREE.Vector4(0, 1e7, 0, 0));
  private u = { uAxis: { value: V() }, uWay: { value: V(1, 0, 0) }, uSlide: { value: V() }, uGo: { value: V() } };
  constructor(world: World, readonly course: Course) {
    this.group = new Floating(world, this.mid); this.by = new Floating(world, this.ref); const lean = world.tier, many = { least: 9000, low: 16000, medium: 30000, high: 42000 }[lean], few = { least: 1700, low: 3600, medium: 8200, high: 11500 }[lean], r = new Rng(77);
    const D = new Float32Array(ALL * 4); course.pts.forEach((p, i) => D.set([p.x, p.y, p.z, 0], i * 4)); const path = new THREE.DataTexture(D, ALL, 1, THREE.RGBAFormat, THREE.FloatType); path.minFilter = path.magFilter = THREE.NearestFilter; path.needsUpdate = true; this.bin.push(path); const depth = world.pipe.depthUniforms, uPath = { value: path };
    // Far off.
    const P = new Float32Array(many * 4), g = new THREE.BufferGeometry(), S = new Float32Array(many * 3);
    for (let i = 0; i < many; i++) { const strand = r.next(), knot = Math.sqrt(-2 * Math.log(1 - r.next() * 0.985)); let s = r.next(); if (r.next() < 0.4) { const c = Math.floor(r.next() * 40); s = ((c + 0.5 * (r.next() + r.next() - 1)) / 40 + 1) % 1; } const loose = r.next() < 0.28; P.set([s, loose ? -1 : Math.floor(strand * 5), knot * (loose ? 900 : 190), r.range(0, TAU)], i * 4); const w = r.next(); S.set([r.next(), 0.25 + 1.9 * w ** 5 + 0.5 * w, r.next() < 0.17 ? (r.next() < 0.5 ? 1 : 2) : 0], i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(P.slice(0, many * 3), 3)); g.setAttribute('aP', new THREE.BufferAttribute(P, 4)); g.setAttribute('aS', new THREE.BufferAttribute(S, 3));
    const dots = new THREE.ShaderMaterial({ ...ADD, uniforms: { ...depth, uPath, uTime: this.time, uGlee: this.glee }, vertexShader: /* glsl */ `
      attribute vec4 aP; attribute vec3 aS; uniform float uTime, uGlee; uniform vec2 uRes; varying vec3 vC; varying float vW; ${PATH}
      void main() {
        // Some of it is on the way in, some on the way out; most goes round.
        float s, i, dim = 1.0; if (aS.z < 0.5) { s = fract(aP.x + uTime * 0.00042); i = ${IN}.0 + s * ${LOOP}.0; if (i > ${IN + LOOP - 1}.0) { float e = i - ${IN + LOOP - 1}.0; i = ${IN + LOOP - 1}.0; dim = 0.0; } } else { s = fract(aP.x + uTime * 0.0012); i = aS.z < 1.5 ? s * ${IN}.0 : ${IN + LOOP}.0 + s * ${IN - 2}.0; float e = aS.z < 1.5 ? s : 1.0 - s; dim = smoothstep(0.0, 0.7, e) * 0.8; }
        vec3 c = path(i), t = normalize(path(min(i + 1.0, ${ALL - 1}.0)) - path(max(i - 1.0, 0.0)) + vec3(1e-4)), x = normalize(cross(t, vec3(0.0, 1.0, 0.0))), y = cross(x, t); float turn = i * 0.21;
        vec2 o = aP.y < -0.5 ? vec2(0.0) : vec2(cos(turn + aP.y * 1.2566), sin(turn + aP.y * 1.2566)) * (620.0 + 260.0 * sin(i * 0.11 + aP.y)); o += vec2(cos(aP.w + uTime * 0.05), sin(aP.w + uTime * 0.05)) * aP.z; vec4 v = modelViewMatrix * vec4(c + x * o.x + y * o.y, 1.0);
        float d = length(v.xyz), pix = projectionMatrix[1][1] * uRes.y * 0.5, size = (5.0 + 9.0 * aS.y) * pix / max(d, 1.0), px = clamp(size, 1.7, 7.0); gl_PointSize = px; gl_Position = projectionMatrix * v; vW = -v.z;
        float tw = 0.7 + 0.3 * sin(uTime * (0.6 + aS.x) + aS.x * 60.0); vec3 cold = mix(vec3(0.05, 0.62, 0.78), vec3(0.3, 0.32, 1.0), smoothstep(-0.4, 0.6, sin(i * 0.0245 + aP.y))); vC = mix(cold, vec3(1.0, 0.62, 0.28), step(0.9, aS.x) + uGlee * 0.5 * step(0.4, aS.x)) * aS.y * tw * dim * min(1.0, pow(max(size / px, 1e-4), 0.62)) * smoothstep(300.0, 1300.0, d) * 2.0;
      }`, fragmentShader: /* glsl */ `varying vec3 vC; varying float vW; uniform vec2 uRes; ${DEPTH_GLSL} void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vW) discard; vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); gl_FragColor = vec4(vC * exp(-r * 2.6) * smoothstep(1.0, 0.6, r), 0.0); }` });
    const pts = new THREE.Points(g, dots); pts.frustumCulled = false; pts.renderOrder = 3; this.group.add(pts); this.bin.push(g, dots);
    // The haze between, in soft lumps. Those near enough to fill the picture fade away first.
    const quad = () => { const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); this.bin.push(q); return q; };
    { const n = lean === 'least' ? 150 : 330, q = quad(), A = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const tail = i % 6 === 5; A.set([tail ? (i % 12 === 5 ? r.next() * IN : IN + LOOP + r.next() * (IN - 2)) : IN + ((i + r.next()) / n) * (LOOP - 1), r.next(), r.range(1500, 3000), r.next() * TAU], i * 4); } q.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); q.instanceCount = n;
      const m = new THREE.ShaderMaterial({ ...ADD, uniforms: { ...depth, uPath, uTime: this.time, uVol: { value: world.tex.volume }, uGlee: this.glee }, vertexShader: /* glsl */ `attribute vec4 aA; uniform float uTime; varying vec2 vQ; varying vec4 vC; varying vec2 vW; ${PATH}
        void main() { vec3 c = path(aA.x); float an = aA.w + aA.x * 0.21; c += vec3(cos(an) * 700.0, sin(an) * 700.0, sin(an * 1.7) * 400.0); vec4 v = modelViewMatrix * vec4(c, 1.0); float d = length(v.xyz), e = min(aA.x, ${ALL}.0 - aA.x) / ${IN}.0; vC = vec4(mix(vec3(0.03, 0.42, 0.55), vec3(0.24, 0.16, 0.78), smoothstep(-0.3, 0.7, sin(aA.x * 0.0245 + aA.y))), smoothstep(0.0, 0.9, e) * smoothstep(1500.0, 7000.0, d)); vQ = position.xy; vW = vec2(-v.z, aA.y); v.xy += position.xy * aA.z; if (vC.a < 0.004) v.z = 10.0; gl_Position = projectionMatrix * v; }`,
        fragmentShader: /* glsl */ `varying vec2 vQ; varying vec4 vC; varying vec2 vW; uniform float uTime, uGlee; uniform vec2 uRes; uniform highp sampler3D uVol; ${DEPTH_GLSL} void main() { float r = dot(vQ, vQ); if (r > 1.0) discard; float room = viewDepth(gl_FragCoord.xy / uRes) - vW.x; if (room < 0.0) discard; vec3 p = vec3(vQ * 0.21 + vW.y * 7.0, vW.y + uTime * 0.0021); float n = textureLod(uVol, p, 0.0).r * 0.65 + textureLod(uVol, p * 2.3, 0.0).g * 0.35, k = smoothstep(0.36, 0.8, n) * (1.0 - r) * (1.0 - r); gl_FragColor = vec4(mix(vC.rgb, vec3(0.7, 0.4, 0.14), uGlee * 0.45) * k * vC.a * 0.17 * smoothstep(0.0, 1500.0, room), 0.0); }` });
      const mesh = new THREE.Mesh(q, m); mesh.frustumCulled = false; mesh.renderOrder = 2; this.group.add(mesh); this.bin.push(m); }
    // Round the ship.
    { const q = quad(), A = new Float32Array(few * 4); for (let i = 0; i < few; i++) A.set([r.next(), r.next(), r.next(), r.next()], i * 4); q.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); q.instanceCount = few;
      const m = new THREE.ShaderMaterial({ ...ADD, uniforms: { ...depth, ...this.u, uTime: this.time, uStir: { value: this.stirs }, uWake: { value: this.wake }, uGlee: this.glee }, vertexShader: /* glsl */ `attribute vec4 aA; uniform vec3 uAxis, uWay, uSlide, uGo; uniform float uTime, uGlee; uniform vec2 uRes; uniform vec4 uStir[${STIRS}]; uniform vec4 uWake[${WAKES}]; varying vec2 vQ; varying vec3 vC; varying vec2 vW;
        void main() {
          const float BOX = 1300.0; vec3 p = (fract(aA.xyz - uSlide) - 0.5) * BOX; p += 9.0 * vec3(sin(uTime * 0.5 + aA.w * 40.0), sin(uTime * 0.37 + aA.w * 71.0), sin(uTime * 0.43 + aA.w * 13.0)); vec3 o = p - uAxis; float off = length(o - uWay * dot(o, uWay)), dens = exp(-off * off / 2.4e6), far = length(p); if (fract(aA.w * 91.7) > 0.12 + 0.95 * dens || far > BOX * 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float hot = 0.0; for (int i = 0; i < ${STIRS}; i++) { vec3 d = p - uStir[i].xyz; hot += exp(-dot(d, d) / (uStir[i].w * uStir[i].w)); } hot *= 0.8; float mine = 0.0; for (int i = 0; i < ${WAKES}; i++) { vec3 d = p - uWake[i].xyz; mine += uWake[i].w * exp(-dot(d, d) * 0.0009); } mine = min(mine, 2.2);
          float big = step(0.965, aA.w), size = mix(0.45 + 0.9 * fract(aA.w * 17.0), 4.2, big) * (1.0 + 0.6 * min(hot + mine, 1.5)); vec4 v = modelViewMatrix * vec4(p, 1.0); float pix = 2.0 / (projectionMatrix[1][1] * uRes.y), w = max(size, 1.1 * far * pix);
          vec3 e = mat3(modelViewMatrix) * uGo * (1.0 - big); float el = length(e), l0 = el; vec3 ax = el > 0.05 ? e / el : vec3(0.0, 1.0, 0.0), look = v.xyz / max(far, 0.1), sd = cross(ax, look); float sl = length(sd); sd = sl > 1e-3 ? sd / sl : vec3(1.0, 0.0, 0.0); vec3 up = cross(look, sd); v.xyz += sd * position.x * w + up * position.y * w + e * (position.y * 0.5);
          vec3 cold = mix(vec3(0.06, 0.7, 0.8), vec3(0.3, 0.4, 1.0), fract(aA.w * 7.0)); cold = mix(cold, vec3(1.0, 0.6, 0.25), step(0.86, fract(aA.w * 33.0)) + uGlee * 0.4); float lit0 = 0.44 + 0.2 * sin(uTime * 1.3 + aA.w * 90.0); vC = (cold * (lit0 + 2.6 * hot + 1.7 * mine) + vec3(0.5, 0.9, 1.0) * (hot * hot + mine * 0.7) * 0.7) * (size * size) / (w * w) * smoothstep(BOX * 0.5, BOX * 0.36, far) * smoothstep(6.0, 40.0, far) * (w / (w + 0.25 * l0)); vC *= mix(1.7, 1.0, big);
          vQ = position.xy; vW = vec2(-v.z, big); gl_Position = projectionMatrix * v; if (v.z > -1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`, fragmentShader: /* glsl */ `varying vec2 vQ; varying vec3 vC; varying vec2 vW; uniform vec2 uRes; ${DEPTH_GLSL} void main() { float r = length(vQ); if (r > 1.0 || viewDepth(gl_FragCoord.xy / uRes) < vW.x) discard; float bell = (0.35 * smoothstep(0.75, 0.86, r) * smoothstep(1.0, 0.88, r) + 0.08 * r) * (0.6 + 0.4 * step(-0.1, vQ.y)) + 1.2 * exp(-r * r * 60.0); gl_FragColor = vec4(vC * mix(exp(-r * r * 4.0) * (1.0 - r), bell, vW.y), 0.0); }` });
      this.near = new THREE.Mesh(q, m); this.near.frustumCulled = false; this.near.renderOrder = 4; this.by.add(this.near); world.fx.add(this.by); this.bin.push(m); }
    world.fx.add(this.group);
  }
  /** `mid` is the middle of the road's own axes, system space; `go` how fast the camera is moving through it. */
  update(mid: V3, cam: V3, go: V3, time: number) {
    this.time.value = time % 20000; this.mid.copy(mid); this.ref.copy(cam); a.copy(cam).sub(mid); const s = this.course.near(a), far = this.course.at(s, this.u.uAxis.value).sub(a).length(); this.course.way(s, this.u.uWay.value); this.near.visible = far < 9000;
    const B = 1300, f = (n: number) => ((n / B) % 1 + 1) % 1; this.u.uSlide.value.set(f(cam.x), f(cam.y), f(cam.z)); this.u.uGo.value.copy(go).multiplyScalar(0.022).clampLength(0, 46);
  }
  dispose() { this.group.removeFromParent(); this.by.removeFromParent(); for (const q of this.bin) q.dispose(); }
}

/** Trails of light: off the ends of fins, and behind the ship. */
export class Ribbons {
  private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private pos: THREE.BufferAttribute; private to: THREE.BufferAttribute; private col: THREE.BufferAttribute; private ref = V(); private hold: Floating; private lines: { p: V3[]; top: number; n: number; since: number }[] = [];
  constructor(world: World, readonly many: number, readonly pts: number) {
    const N = many * pts * 2, g = new THREE.BufferGeometry(), mk = (k: number) => new THREE.BufferAttribute(new Float32Array(N * k), k).setUsage(THREE.DynamicDrawUsage), I: number[] = []; this.pos = mk(4); this.to = mk(3); this.col = mk(4);
    for (let l = 0; l < many; l++) { this.lines.push({ p: Array.from({ length: pts }, () => V()), top: 0, n: 0, since: 0 }); for (let i = 0; i < pts - 1; i++) { const o = (l * pts + i) * 2; I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } }
    g.setAttribute('position', this.pos); g.setAttribute('aTo', this.to); g.setAttribute('aCol', this.col); g.setIndex(I);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: world.pipe.depthUniforms, vertexShader: /* glsl */ `attribute vec4 aCol; attribute vec3 aTo; varying vec4 vC; varying float vX, vW; uniform vec2 uRes; void main() { vec3 v = (modelViewMatrix * vec4(position.xyz, 1.0)).xyz, e = (viewMatrix * vec4(aTo, 0.0)).xyz, s = cross(e, v); float l = length(s), sgn = sign(aCol.a), wide = abs(aCol.a), pix = 2.4 * length(v) / (projectionMatrix[1][1] * uRes.y), w = max(wide, pix); s = l > 1e-4 ? s / l : vec3(0.0); vX = sgn; vC = vec4(aCol.rgb * min(1.0, wide / w), 1.0); v += s * sgn * w; vW = -v.z; gl_Position = projectionMatrix * vec4(v, 1.0); }`, fragmentShader: /* glsl */ `varying vec4 vC; varying float vX, vW; uniform vec2 uRes; ${DEPTH_GLSL} void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vW) discard; float x = vX * vX; gl_FragColor = vec4(vC.rgb * (exp(-x * 14.0) * 0.8 + exp(-x * 2.6) * (1.0 - x) * 0.35), 0.0); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.hold = new Floating(world, this.ref); this.hold.add(this.mesh); world.fx.add(this.hold);
  }
  clear(l: number) { const q = this.lines[l]!; q.n = 0; }
  /** Moves the end of one on. `gap` is metres between the places it remembers. */
  feed(l: number, p: V3, gap: number) { const q = this.lines[l]!, last = q.p[q.top]!; if (q.n && last.distanceTo(p) > gap * 40) q.n = 0; if (!q.n || last.distanceTo(p) > gap) { q.top = (q.top + this.pts - 1) % this.pts; q.n = Math.min(this.pts - 1, q.n + 1); } q.p[q.top]!.copy(p); }
  /** Everything drawn, in the colours given: `look` says how wide and what colour one is, given how far along it a place is. */
  flush(cam: V3, look: (l: number, f: number, out: THREE.Vector4) => void) {
    this.ref.copy(cam); const P = this.pos.array as Float32Array, T = this.to.array as Float32Array, C = this.col.array as Float32Array, c = this.c; let any = false;
    for (let l = 0; l < this.many; l++) { const q = this.lines[l]!; for (let i = 0; i < this.pts; i++) { const k = Math.min(i, Math.max(q.n - 1, 0)), p = q.p[(q.top + k) % this.pts]!, n = q.p[(q.top + Math.min(k + 1, Math.max(q.n - 1, 0))) % this.pts]!, m = q.p[(q.top + Math.max(k - 1, 0)) % this.pts]!, f = i / (this.pts - 1); if (q.n > 1) { look(l, f, c); any = true; } else c.set(0, 0, 0, 0.01); const o = (l * this.pts + i) * 2; for (let s = 0; s < 2; s++) { const x = (o + s) * 4, y = (o + s) * 3; P[x] = p.x - cam.x; P[x + 1] = p.y - cam.y; P[x + 2] = p.z - cam.z; T[y] = m.x - n.x; T[y + 1] = m.y - n.y; T[y + 2] = m.z - n.z; C[x] = c.x; C[x + 1] = c.y; C[x + 2] = c.z; C[x + 3] = s ? c.w : -c.w; } } }
    this.mesh.visible = any; this.pos.needsUpdate = this.to.needsUpdate = this.col.needsUpdate = true;
  }
  private c = new THREE.Vector4();
  dispose() { this.hold.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

export const enum Spark { Glow, Ring, Puff, Streak }
interface Mote { k: Spark; p: V3; v: V3; n: V3; t: number; dur: number; s0: number; s1: number; r: number; g: number; b: number; drag: number; /** Goes to this, late in life. */ home: V3 | null }
/** Splashes, rings and drops of light, and lamps that are put up for one frame only. */
export class Sparks {
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private A; private B; private C; private motes: Mote[] = []; private spare: Mote[] = []; private n = 0; private ref = V(); private hold: Floating;
  constructor(world: World, readonly cap: number) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const mk = (name: string) => { const q = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, q); return q; }; this.A = mk('aA'); this.B = mk('aB'); this.C = mk('aC');
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: { ...world.pipe.depthUniforms, uVol: { value: world.tex.volume } }, vertexShader: /* glsl */ `attribute vec4 aA, aB, aC; uniform vec2 uRes; varying vec2 vQ; varying vec3 vC; varying vec3 vK;
      void main() { vec4 v = modelViewMatrix * vec4(aA.xyz, 1.0); float d = max(length(v.xyz), 0.1), pix = 2.0 * d / (projectionMatrix[1][1] * uRes.y), s = aA.w, w = max(s, 1.3 * pix); vQ = position.xy; vC = aB.rgb * (s / w) * (s / w); vK = vec3(aB.w, 0.0, fract(aC.w));
        if (aB.w > 0.5 && aB.w < 1.5) { vec3 n = normalize(mat3(modelViewMatrix) * aC.xyz + vec3(1e-6)), u = normalize(abs(n.x) < 0.8 ? cross(n, vec3(1.0, 0.0, 0.0)) : cross(n, vec3(0.0, 1.0, 0.0))); v.xyz += (u * position.x + cross(n, u) * position.y) * s; }
        else if (aB.w > 2.5) { vec3 e = mat3(modelViewMatrix) * aC.xyz, sd = cross(e, v.xyz); float l = length(sd); sd = l > 1e-4 ? sd / l : vec3(1.0, 0.0, 0.0); v.xyz += sd * position.x * w + e * position.y * 0.5; }
        else v.xy += position.xy * w;
        if (aB.w < 0.5 || aB.w > 1.5) vC *= smoothstep(0.3, 2.0, d / max(s, 0.1)); vK.y = -v.z; gl_Position = projectionMatrix * v; if (v.z > -0.3) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`, fragmentShader: /* glsl */ `varying vec2 vQ; varying vec3 vC, vK; uniform vec2 uRes; uniform highp sampler3D uVol; ${DEPTH_GLSL}
      void main() { float r = length(vQ), room = viewDepth(gl_FragCoord.xy / uRes) - vK.y, k; if (r > 1.0 && vK.x < 2.5) discard; if (vK.x < 0.5) k = (exp(-r * r * 38.0) * 2.0 + exp(-r * 5.0) * 0.4) * (1.0 - r) * smoothstep(-1.0, 1.0, room); else if (vK.x < 1.5) { float q = (r - 0.9) / 0.05; k = (exp(-q * q) + 0.22 * smoothstep(0.3, 0.9, r) * step(r, 0.93)) * smoothstep(0.0, 6.0, room); } else if (vK.x < 2.5) { float n = textureLod(uVol, vec3(vQ * 0.23, vK.z), 0.0).r; k = (1.0 - r) * (1.0 - r) * smoothstep(0.35, 0.75, n) * smoothstep(0.0, 60.0, room); } else { k = exp(-vQ.x * vQ.x * 9.0) * (1.0 - vQ.y * vQ.y) * step(0.0, room); } gl_FragColor = vec4(vC * k, 0.0); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.hold = new Floating(world, this.ref); this.hold.add(this.mesh); world.fx.add(this.hold);
  }
  /** One that lives by itself. `s0` to `s1` metres across over `dur` seconds. */
  fly(k: Spark, p: V3, v: V3, dur: number, s0: number, s1: number, r: number, g: number, bl: number, n?: V3, drag = 0, home: V3 | null = null) { if (this.motes.length >= this.cap - 140) return; const m = this.spare.pop() ?? { k, p: V(), v: V(), n: V(0, 0, 1), t: 0, dur, s0, s1, r, g, b: bl, drag, home }; m.k = k; m.p.copy(p); m.v.copy(v); if (n) m.n.copy(n); else m.n.set(0, 0, 1); m.t = 0; m.dur = dur; m.s0 = s0; m.s1 = s1; m.r = r; m.g = g; m.b = bl; m.drag = drag; m.home = home; this.motes.push(m); }
  /** Begins a frame: moves what is alive and writes it down. After it, `lamp` may add more until `flush`. */
  begin(dt: number, cam: V3) { this.ref.copy(cam); this.n = 0; for (let i = this.motes.length - 1; i >= 0; i--) { const m = this.motes[i]!; m.t += dt; if (m.t >= m.dur) { this.motes[i] = this.motes[this.motes.length - 1]!; this.motes.pop(); this.spare.push(m); continue; } const f = m.t / m.dur; if (m.drag) m.v.multiplyScalar(Math.exp(-m.drag * dt)); m.p.addScaledVector(m.v, dt); if (m.home) m.p.lerp(m.home, clamp(dt * 3.2 * f * f, 0, 1)); const s = lerp(m.s0, m.s1, 1 - (1 - f) * (1 - f)), e = smoothstep(0, 0.08, f) * (1 - f) * (m.k === Spark.Ring ? 1 - f : 1); this.write(m.k, m.p, cam, s, m.r * e, m.g * e, m.b * e, m.n, i * 0.37); } }
  private write(k: Spark, p: V3, cam: V3, s: number, r: number, g: number, bl: number, n: V3, id: number) { if (this.n >= this.cap) return; const o = this.n++ * 4; this.A.setXYZW(o >> 2, p.x - cam.x, p.y - cam.y, p.z - cam.z, s); this.B.setXYZW(o >> 2, r, g, bl, k); this.C.setXYZW(o >> 2, n.x, n.y, n.z, id % 97); }
  lamp(p: V3, cam: V3, s: number, r: number, g: number, bl: number, k = Spark.Glow, n: V3 = Z) { this.write(k, p, cam, s, r, g, bl, n, 0.3); }
  flush() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true; }
  dispose() { this.hold.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
const Z = V(0, 0, 1);
