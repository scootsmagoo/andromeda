import * as THREE from 'three';
import { TAU, type Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import type { StarRef, SystemDef } from '../../universe/types';
import { Floating } from '../stationkit';
import type { World } from '../world';

/** A round hole in space with another sky in it. The same thing serves as a mouth among the stars, as a door in the hollow, and for the short cut. */
const LOGV_PARS = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', LOGV = '\n#include <logdepthbuf_vertex>\n', LOGF_PARS = '#include <common>\n#include <logdepthbuf_pars_fragment>\n', LOGF = '\n#include <logdepthbuf_fragment>\n';
/** How far round it the sky is bent, in its own radii. */
const LENS = 2.1;
const NOISE = /* glsl */ `uniform highp sampler3D uVol; vec2 spin(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); } float thread(float n, float k) { float q = (n - 0.5) * k; return exp(-q * q); }`;
const HOLE_V = /* glsl */ `${LOGV_PARS} uniform float uR; varying vec3 vP; void main() { vP = position * ${LENS.toFixed(2)}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position * uR * ${LENS.toFixed(2)}, 1.0); ${LOGV} }`;
const PLUG_V = /* glsl */ `${LOGV_PARS} uniform float uR; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position * uR, 1.0); ${LOGV} }`;
const PLUG_F = /* glsl */ `${LOGF_PARS}
void main() { ${LOGF} gl_FragColor = vec4(0.0); }`;
const HOLE_F = /* glsl */ `${LOGF_PARS}
${NOISE}
uniform vec3 uE; uniform samplerCube uSky; uniform vec3 uGlow, uStar; uniform float uT, uOpen, uDim, uSeed, uSwirl; uniform vec4 uPl[3], uBody; uniform vec3 uPlC[3]; varying vec3 vP;
float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
vec3 stars(vec3 d, float k) { vec3 q = d * k, id = floor(q), f = fract(q) - 0.5; float h = h31(id + uSeed); return h > 0.965 ? mix(vec3(1.0, 0.75, 0.5), vec3(0.65, 0.8, 1.0), fract(h * 311.0)) * (1.0 - smoothstep(0.02, 0.32, length(f))) * (0.3 + 4.0 * pow(fract(h * 733.0), 4.0)) : vec3(0.0); }
void main() {
  ${LOGF}
  vec3 d = normalize(vP - uE); float along = -dot(uE, d), b2 = max(dot(uE, uE) - along * along, 0.0), b = sqrt(b2); vec3 n = (uE + d * along) / max(b, 1e-3);
  // Looking away from it, or past the edge of what it bends.
  if (along < 0.0 && dot(uE, uE) > 1.0) discard;
  float edge = fwidth(b) + 1e-4, hole = 1.0 - smoothstep(1.0 - edge, 1.0 + edge, b); vec3 col = vec3(0.0); float alpha = 1.0;
  if (b < 1.0 + edge) {
    float q = min(b, 1.0), th = 0.62 * q + 1.7 * q * q * q * q * q;
    // Square to whoever is looking, so that there is always something to see in it.
    vec3 z = -uE / max(length(uE), 1e-3), x = cross(z, vec3(0.0, 1.0, 0.0)); x /= max(length(x), 1e-3); vec3 y = cross(x, z), w = vec3(vec2(dot(n, x), dot(n, y)) * sin(th), cos(th)); w = normalize(w + vec3(0.12 * z.x, 0.12 * z.y, 0.0));
    vec3 o = x * w.x + y * w.y + z * w.z;
    vec3 far = textureCube(uSky, vec3(o.z, -o.y, o.x)).rgb * 0.62; far = far * mix(vec3(1.0), uStar, 0.5) + stars(w, 70.0) * 1.1;
    vec3 sd = normalize(vec3(-0.27, 0.15, 1.0)); float a = acos(clamp(dot(w, sd), -1.0, 1.0)); far += uStar * (9.0 * (1.0 - smoothstep(0.036, 0.044, a)) + 1.1 * exp(-a * 12.0) + 0.12 * exp(-a * 3.0));
    for (int i = 0; i < 3; i++) { vec4 P = uPl[i]; if (P.w <= 0.0) continue; vec3 pd = normalize(P.xyz), e = w - pd * dot(w, pd); float r = length(e) / P.w; if (dot(w, pd) > 0.0 && r < 1.0) { vec3 nn = normalize(e / P.w - pd * sqrt(max(1.0 - r * r, 0.0))); float lit = max(dot(nn, normalize(sd * 0.72 - pd + vec3(0.0, 0.0, -0.25))), 0.0), band = texture(uVol, vec3(nn.xy * 0.22, float(i) * 0.31 + 0.1)).r; far = mix(far, uPlC[i] * (0.35 + 1.1 * band) * (lit * 1.9 + 0.015) + uStar * pow(r, 7.0) * lit * 0.5, 1.0 - smoothstep(0.96, 1.0, r)); } }
    float depth = -log(max(1.012 - q, 0.012)), ang = depth * 1.15 * uSwirl - uT * 0.32; vec2 ca = spin(normalize(vec2(dot(n, x), dot(n, y)) + 1e-5), ang);
    vec4 n1 = texture(uVol, vec3(ca * 0.55, depth * 0.34 + uT * 0.13 + uSeed)), n2 = texture(uVol, vec3(ca * 1.35, depth * 0.7 + uT * 0.3)); float body = smoothstep(0.3, 0.75, n1.r), t1 = thread(n1.b, 14.0), t2 = thread(n2.a, 11.0), wall = smoothstep(0.30, 0.94, q + (n1.g - 0.5) * 0.35);
    vec3 river = uGlow * (0.05 + 0.32 * body + t1 * (0.55 + body) + 0.4 * t2 * body) + mix(uGlow, vec3(1.0), 0.6) * t1 * t2 * 1.6;
    col = mix(far, river, wall * 0.92) + river * 0.12 + mix(uGlow, vec3(1.0), 0.55) * (1.7 * pow(q, 26.0) + 0.25 * pow(q, 7.0));
    vec3 shut = vec3(0.02, 0.022, 0.026) * (0.5 + 2.0 * n1.r) + uGlow * 0.16 * thread(n1.b, 26.0) * body + uGlow * 0.12 * pow(q, 9.0); col = mix(shut, col, uOpen);
  }
  if (hole < 1.0) {
    float k = clamp((b - 1.0) / ${(LENS - 1).toFixed(2)}, 0.0, 1.0), th = 1.25 * (1.0 - k) * (1.0 - k) / (b * b); vec3 o = d * cos(th) - n * sin(th); vec3 lens = textureCube(uSky, o).rgb + stars(o, 60.0) * 0.5 * (1.0 - k) + uGlow * (0.55 * exp(-(b - 1.0) * 17.0) + 0.05 * exp(-(b - 1.0) * 3.5)) * mix(0.3, 1.0, uOpen);
    // A world behind it is not in the picture of the sky, so it is left as it is and not painted over with stars.
    float over = uBody.w > 0.0 ? smoothstep(0.985, 1.0, acos(clamp(dot(d, uBody.xyz), -1.0, 1.0)) / uBody.w) : 1.0;
    alpha = mix((1.0 - smoothstep(0.45, 1.0, k)) * over, 1.0, hole); col = mix(lens, col, hole);
  }
  gl_FragColor = vec4(min(col, vec3(14.0)) * uDim, alpha);
}`;

const DISC_V = /* glsl */ `${LOGV_PARS} attribute vec4 aT; uniform float uR; varying vec3 vP; varying float vK; void main() { float r = length(position.xz), a = atan(position.z, position.x); vec3 p = position; p.y += r * (0.05 * sin(a * 2.0 + r * 0.9 + aT.w) + 0.02 * sin(a * 3.0 - r * 1.7)); float c = cos(aT.x), s = sin(aT.x); p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z); c = cos(aT.y); s = sin(aT.y); p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y); vP = p; vK = aT.z; vQ_ gl_Position = projectionMatrix * modelViewMatrix * vec4(p * uR, 1.0); ${LOGV} }`;
const DISC_F = /* glsl */ `${LOGF_PARS}
${NOISE}
uniform vec3 uE, uGlow, uStar; uniform float uT, uDim; varying vec3 vP, vF; varying float vK;
void main() { ${LOGF}
  // Whatever goes round the back is hidden by the hole.
  vec3 ray = vP - uE; float far = length(ray), al, m; vec3 d = ray / max(far, 1e-3); al = -dot(uE, d); m = dot(uE, uE) - al * al; if (m < 1.0 && al > 0.0 && al - sqrt(max(1.0 - m, 0.0)) < far) discard;
  float r = length(vF.xz); vec2 ca = vF.xz / max(r, 1e-3); float l = log(max(r, 0.5)), arm = l * 2.9 + uT * (0.10 + 0.5 / (r * r));
  vec2 q = spin(ca, arm); vec4 n1 = texture(uVol, vec3(q * 0.42, l * 0.75 + uT * 0.05 + vK)), n2 = texture(uVol, vec3(q * 1.3, l * 1.9 + uT * 0.11)); float body = smoothstep(0.40, 0.8, n1.r), t = thread(n1.b, 13.0) * body + 0.5 * thread(n2.a, 10.0) * body * body;
  float fall = (1.0 - smoothstep(3.0, 7.0, r)) * smoothstep(1.02, 1.35, r) / (0.5 + 0.42 * r); vec3 c = mix(uGlow, mix(uGlow.gbr, uStar, 0.6), smoothstep(2.0, 6.0, r) * 0.65);
  vec3 col = c * (0.15 * body + 1.15 * t) + mix(c, vec3(1.0), 0.6) * t * t * (1.0 - smoothstep(1.2, 3.6, r)) * 1.3; gl_FragColor = vec4(min(col * fall * 1.25, vec3(6.0)) * uDim, 1.0); }`;
const DUST_V = /* glsl */ `${LOGV_PARS} attribute vec4 aA; uniform float uR, uT; uniform vec3 uE, uGlow, uStar; varying vec2 vQ; varying vec3 vC;
void main() { float f = fract(aA.x + uT / (46.0 + 40.0 * aA.w)), r = mix(7.4, 0.98, pow(f, 0.75)), a = aA.y * 6.2831853 + 5.0 * log(7.5 / r) + uT * 0.05, h = (aA.z - 0.5) * r * 0.62; vec3 p = vec3(cos(a) * r, h, sin(a) * r), t = vec3(-sin(a), -0.12 * sign(h), cos(a)) - vec3(cos(a), h / r, sin(a)) * 0.35;
  vec3 e = p - uE; float far = length(e), al = -dot(uE, e / max(far, 1e-3)), m = dot(uE, uE) - al * al; vec3 side = normalize(cross(t, e) + 1e-5); float w = max(0.0011 * (0.4 + aA.w), far * 0.00075) , ln = w + 0.012 * r * 0.3 / max(r - 0.6, 0.4) * (0.4 + aA.w); if (m < 1.0 && al > 0.0 && al < far) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  p += side * position.x * w + normalize(t) * position.y * ln; vQ = position.xy; vC = mix(uStar, uGlow, step(0.55, aA.w)) * (0.25 + 1.6 * aA.w * aA.w) * smoothstep(0.0, 0.08, f) * (1.0 - smoothstep(0.93, 1.0, f)) * smoothstep(0.004, 0.03, far); gl_Position = projectionMatrix * modelViewMatrix * vec4(p * uR, 1.0); ${LOGV} }`;
const DUST_F = /* glsl */ `${LOGF_PARS} varying vec2 vQ; varying vec3 vC; uniform float uDim; void main() { ${LOGF} gl_FragColor = vec4(vC * (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y) * uDim, 1.0); }`;

export class Mouth {
  readonly group: Floating; private bin: { dispose(): void }[] = []; readonly u: Record<string, THREE.IUniform>; private eye = new THREE.Vector3(); private ball!: THREE.Mesh;
  /** `rich`: with the river of dust pouring into it, for those among the stars. */
  constructor(private world: World, readonly pos: THREE.Vector3, public radius: number, seed: number, glow: Rgb, rich: boolean) {
    this.group = new Floating(world, pos); const keep = <T extends { dispose(): void }>(x: T) => { this.bin.push(x); return x; }, g = new Rng(seed);
    this.u = { uR: { value: radius }, uE: { value: this.eye }, uBody: { value: new THREE.Vector4() }, uVol: { value: world.tex.volume }, uSky: { value: world.sky.cube.texture }, uGlow: { value: new THREE.Color(...glow) }, uStar: { value: new THREE.Color(1, 0.9, 0.7) }, uT: { value: 0 }, uOpen: { value: 1 }, uDim: { value: 1 }, uSeed: { value: g.next() }, uSwirl: { value: g.chance(0.5) ? 1 : -1 }, uPl: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uPlC: { value: [0, 1, 2].map(() => new THREE.Color()) } };
    const add = (geo: THREE.BufferGeometry, m: THREE.ShaderMaterial, order: number) => { const o = new THREE.Mesh(keep(geo), keep(m)); o.frustumCulled = false; o.renderOrder = order; o.onBeforeRender = () => { this.eye.copy(world.camPos).sub(this.pos).divideScalar(Math.max(this.radius, 0.01)); }; this.group.add(o); return o; };
    this.ball = add(new THREE.SphereGeometry(1.03, 48, 32), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: HOLE_V, fragmentShader: HOLE_F, side: THREE.BackSide, transparent: true, depthWrite: false }), -10);
    // Nothing to see: only says how far off the hole is, or the clouds and air of a world behind it, which are painted on afterwards, go over the top of it.
    const plug = add(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: PLUG_V, fragmentShader: PLUG_F, side: THREE.BackSide, transparent: true, colorWrite: false }), -9.5); this.plug = plug;
    const glowy = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide } as const;
    if (rich) {
      const D = new THREE.InstancedBufferGeometry(), p: number[] = [], ix: number[] = [], NA = 72, NR = 16; for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) { const r = 1 + 6 * (j / NR) ** 1.4, a = (i / NA) * TAU; p.push(Math.cos(a) * r, 0, Math.sin(a) * r); } for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const o = j * (NA + 1) + i; ix.push(o, o + 1, o + NA + 1, o + 1, o + NA + 2, o + NA + 1); }
      D.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); D.setIndex(ix); const lean = world.least || world.quality === 'low', tilt = [[0.16, 0.1, 0, 0], [-0.2, 0.12, 0.37, 2], [0.05, -0.3, 0.71, 4]].slice(0, lean ? 2 : 3); D.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(tilt.flat()), 4)); D.instanceCount = tilt.length;
      add(D, new THREE.ShaderMaterial({ ...glowy, uniforms: this.u, vertexShader: DISC_V.replace('varying float vK;', 'varying float vK; varying vec3 vF;').replace('vQ_', 'vF = position;'), fragmentShader: DISC_F }), -9);
      const Q = new THREE.InstancedBufferGeometry(), N = lean ? 500 : 1300, a = new Float32Array(N * 4); for (let i = 0; i < a.length; i++) a[i] = g.next(); Q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); Q.setIndex([0, 1, 2, 0, 2, 3]); Q.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); Q.instanceCount = N;
      add(Q, new THREE.ShaderMaterial({ ...glowy, uniforms: this.u, vertexShader: DUST_V, fragmentShader: DUST_F }), -8);
    }
    world.scene.add(this.group);
  }
  /** What is on the other side of it. */
  show(star: StarRef, sys: SystemDef | null, glow?: Rgb) {
    (this.u.uStar!.value as THREE.Color).setRGB(...star.color); if (glow) (this.u.uGlow!.value as THREE.Color).setRGB(...glow);
    const P = this.u.uPl!.value as THREE.Vector4[], C = this.u.uPlC!.value as THREE.Color[], ps = (sys?.planets ?? []).filter((p) => p.parent < 0 && !p.rubble).sort((a, b) => b.radius - a.radius), at = [[0.2, -0.1, 1, 0.15], [0.42, 0.24, 1, 0.055], [-0.14, -0.34, 1, 0.07]] as const;
    for (let i = 0; i < 3; i++) { const p = ps[i]; if (p) { P[i]!.set(at[i]![0], at[i]![1], at[i]![2], at[i]![3] * (0.7 + 0.3 * Math.min(1, p.radius / 6e6))); const b = p.bands[1] ?? p.palette.low, o = p.ocean?.color; C[i]!.setRGB(b[0] * 0.7 + (o ? o[0] * 0.6 : 0) + 0.04, b[1] * 0.7 + (o ? o[1] * 0.6 : 0) + 0.04, b[2] * 0.7 + (o ? o[2] * 0.6 + 0.05 : 0) + 0.04); } else P[i]!.w = 0; }
  }
  set open(k: number) { this.u.uOpen!.value = k; }
  /** The hole itself, as against what goes round it. */
  set hole(v: boolean) { this.ball.visible = v; }
  get open() { return this.u.uOpen!.value as number; }
  private plug!: THREE.Mesh;
  update(time: number) { this.plug.visible = this.world.camPos.distanceTo(this.pos) > this.radius * 1.15; const B = this.u.uBody!.value as THREE.Vector4, P = this.world.planets, c = this.world.camPos; B.w = 0; for (let i = 0; i < P.length; i++) { const q = P[i]!, l = q.pos.distanceTo(c), a = Math.asin(Math.min(1, q.def.radius / l)); if (a > B.w) B.set((q.pos.x - c.x) / l, (q.pos.y - c.y) / l, (q.pos.z - c.z) / l, a); } this.u.uT!.value = time % 3600; this.u.uR!.value = this.radius; this.u.uSky!.value = this.world.sky.cube.texture; }
  dispose() { this.world.scene.remove(this.group); for (const b of this.bin) b.dispose(); }
}

/** A sheet of water across the whole view, gone in half a second: what one flies through on the way in and the way out. `dark` at the narrow place between two arms. */
export class Skin {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private t = -1; private dur = 1; private up = 0; /** Kept shut, whatever happens behind it. */ held = false;
  constructor(private world: World) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uK: { value: 0 }, uGlow: { value: new THREE.Color() }, uVol: { value: world.tex.volume }, uDark: { value: 0 }, uAsp: { value: 1.6 }, uT: { value: 0 }, uIn: { value: 1 } },
      vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = vec4(position.xy, 0.5, 1.0); }',
      fragmentShader: /* glsl */ `${NOISE} varying vec2 vQ; uniform float uK, uDark, uAsp, uT, uIn; uniform vec3 uGlow;
        void main() { vec2 q = vQ * vec2(uAsp, 1.0); float r = length(q); vec2 ca = q / max(r, 1e-3); float n = texture(uVol, vec3(ca * 0.7, r * 0.25 - uT * 0.9)).r, m = texture(uVol, vec3(ca * 1.9, r * 0.5 - uT * 1.6)).b;
          // Tears open from the middle.
          float hole = uK * 3.2, e = r + (n - 0.5) * 1.1 - hole, sheet = smoothstep(-0.12, 0.3, e) * (1.0 - smoothstep(0.75, 1.0, uK)), lip = exp(-e * e * 26.0);
          vec3 c = (uGlow * (0.35 + 1.4 * n * n) + mix(uGlow, vec3(1.0), 0.6) * thread(m, 12.0) * 0.9) * sheet * (1.0 - uDark) + mix(uGlow, vec3(1.0), 0.65) * lip * 2.2 * (1.0 - uK); float a = mix(sheet * 0.85, sheet, min(uDark * 8.0, 1.0)); gl_FragColor = vec4(c, clamp(a, 0.0, 1.0)) * uIn; }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 90; this.mesh.visible = false; world.fx.add(this.mesh);
  }
  burst(glow: THREE.Color, secs = 0.7, dark = 0) { this.t = 0; this.dur = secs; (this.mesh.material.uniforms.uGlow!.value as THREE.Color).copy(glow); this.mesh.material.uniforms.uDark!.value = dark; }
  /** Draws it across and keeps it there until `held` is let go. */
  close(glow: THREE.Color, secs: number, dark: number) { this.burst(glow, secs, dark); this.up = 0; this.held = true; }
  /** 0 to 1: how much of the view it covers. */
  get cover() { return this.t < 0 ? 0 : this.held ? this.up : Math.max(0, 1 - (this.t / this.dur) * 2); }
  update(dt: number, time: number) { if (this.t < 0) return; const u = this.mesh.material.uniforms; if (this.held) this.up = Math.min(1, this.up + dt / 0.35); else { this.t += dt; this.up = 1; } const k = this.t / this.dur; u.uIn!.value = this.up; u.uK!.value = Math.min(k, 1); u.uT!.value = time % 600; u.uAsp!.value = this.world.camera.aspect; this.mesh.visible = k < 1; if (k >= 1) this.t = -1; }
  dispose() { this.world.fx.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
