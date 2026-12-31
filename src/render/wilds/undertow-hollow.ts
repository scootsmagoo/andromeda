import * as THREE from 'three';
import { TAU } from '../../core/math';
import { Rng } from '../../core/rng';
import { Floating } from '../stationkit';
import type { World } from '../world';

/** The hollow where all the arms of the river meet: a ball of night ten kilometres across, with water for walls and stars in the water. */
export const HOLLOW = 5200;
const LOGV_PARS = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', LOGV = '\n#include <logdepthbuf_vertex>\n', LOGF_PARS = '#include <common>\n#include <logdepthbuf_pars_fragment>\n', LOGF = '\n#include <logdepthbuf_fragment>\n';
const WATER = /* glsl */ `uniform highp sampler3D uVol; uniform float uT, uDim; float thread(float n, float k) { float q = (n - 0.5) * k; return exp(-q * q); }`;
/** Doors there may be. */
const DOORS = 6;
export class HollowView {
  readonly group: Floating; readonly pos = new THREE.Vector3(); private bin: { dispose(): void }[] = [];
  readonly u: Record<string, THREE.IUniform>; private ribbons: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private heart: THREE.Mesh; private ring: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private wall: THREE.Mesh; private motes: THREE.Mesh;
  constructor(private world: World) {
    this.group = new Floating(world, this.pos); const keep = <T extends { dispose(): void }>(x: T) => { this.bin.push(x); return x; }, g = new Rng(0x4011), lean = world.least || world.quality === 'low', eye = new THREE.Vector3();
    this.u = { uVol: { value: world.tex.volume }, uSky: { value: world.sky.cube.texture }, uT: { value: 0 }, uDim: { value: 1 }, uE: { value: eye }, uHole: { value: new THREE.Vector4(0, 0, 1, 2) }, uDoor: { value: Array.from({ length: DOORS }, () => new THREE.Vector4(0, 0, 1, 0)) }, uDoorC: { value: Array.from({ length: DOORS }, () => new THREE.Color()) }, uFlow: { value: 0 }, uHeart: { value: 0 }, uA: { value: new THREE.Color(0.1, 0.4, 0.8) }, uB: { value: new THREE.Color(0.7, 0.2, 0.6) }, uBang: { value: 0 } };
    const add = <G extends THREE.BufferGeometry>(geo: G, m: THREE.ShaderMaterial, order: number) => { const o = new THREE.Mesh(keep(geo), keep(m)); o.frustumCulled = false; o.renderOrder = order; this.group.add(o); return o; }, glow = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide } as const;
    this.wall = add(new THREE.SphereGeometry(1, 64, 40), new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, vertexShader: `${LOGV_PARS} varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position * ${HOLLOW.toFixed(1)}, 1.0); ${LOGV} }`,
      fragmentShader: /* glsl */ `${LOGF_PARS}
${WATER}
uniform samplerCube uSky; uniform vec4 uHole; uniform vec4 uDoor[${DOORS}]; uniform vec3 uDoorC[${DOORS}], uA, uB; uniform float uFlow; varying vec3 vP;
float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
vec3 stars(vec3 d, float k) { vec3 q = d * k, id = floor(q), f = fract(q) - 0.5; float h = h31(id); return h > 0.94 ? mix(vec3(1.0, 0.75, 0.5), vec3(0.65, 0.8, 1.0), fract(h * 311.0)) * (1.0 - smoothstep(0.0, 0.34, length(f))) * (0.3 + 6.0 * pow(fract(h * 733.0), 5.0)) : vec3(0.0); }
void main() {
  vec3 d = normalize(vP); float hole = acos(clamp(dot(d, uHole.xyz), -1.0, 1.0)); if (hole < uHole.w) discard;
  ${LOGF}
  // Round and round the long way, quicker nearer the ends, and bent about by itself.
  float turn = uT * 0.012 + 1.3 * d.y * d.y; float c = cos(turn), s = sin(turn); vec3 q = vec3(c * d.x - s * d.z, d.y, s * d.x + c * d.z);
  vec4 w = texture(uVol, q * 0.35 + vec3(0.0, uT * 0.004, 0.0)); vec3 b = q + (w.gbr - 0.5) * 0.55; vec4 n1 = texture(uVol, b * 0.62), n2 = texture(uVol, b * 1.7 + vec3(uT * 0.006));
  float cloud = smoothstep(0.42, 0.86, n1.r * 0.72 + n2.r * 0.36), lane = smoothstep(0.45, 0.7, n1.g), fil = thread(n1.b, 17.0) * (0.25 + cloud), fine = thread(n2.a, 13.0) * cloud; vec3 tone = mix(uA, uB, smoothstep(0.36, 0.66, w.r + 0.12 * d.y));
  vec3 col = tone * (0.012 + 0.75 * cloud * cloud * (1.0 - 0.7 * lane) + 0.42 * fil + 0.3 * fine) + mix(tone, vec3(1.0, 0.92, 0.8), 0.7) * (pow(cloud, 5.0) * 1.1 + fil * fine * 1.2);
  col += (stars(d, 90.0) + stars(d.zxy, 47.0) * 1.4 + textureCube(uSky, d).rgb * 0.6) * (1.0 - 0.75 * cloud);
  for (int i = 0; i < ${DOORS}; i++) { vec4 D = uDoor[i]; if (D.w <= 0.0) continue; float a = acos(clamp(dot(d, D.xyz), -1.0, 1.0)); vec3 e = normalize(d - D.xyz * dot(d, D.xyz) + 1e-5); float arm = texture(uVol, e * 0.5 + D.xyz * (a * 1.6 - uT * 0.05)).b; col += uDoorC[i] * D.w * (0.5 * exp(-a * 5.0) + thread(arm, 11.0) * exp(-a * 2.6) * 0.75); }
  col += mix(uA, vec3(1.0), 0.5) * 1.6 * exp(-(hole - uHole.w) * 26.0) * step(0.001, uHole.w);
  gl_FragColor = vec4(min(col, vec3(10.0)) * uDim, 1.0);
}` }), -20);
    // Water in the air, going from each door to the middle and round it.
    const p: number[] = [], ix: number[] = [], NY = 70; for (let j = 0; j <= NY; j++) p.push(-1, j / NY, 0, 1, j / NY, 0); for (let j = 0; j < NY; j++) { const o = j * 2; ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } const each = lean ? 4 : 7, N = DOORS * each, a = new Float32Array(N * 4); for (let i = 0; i < N; i++) a.set([Math.floor(i / each), g.range(0, TAU), g.next(), g.next()], i * 4);
    const R = new THREE.InstancedBufferGeometry(); R.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); R.setIndex(ix); R.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); R.instanceCount = N;
    this.ribbons = add(R, new THREE.ShaderMaterial({ ...glow, uniforms: this.u, vertexShader: /* glsl */ `${LOGV_PARS}
attribute vec4 aA; uniform vec4 uDoor[${DOORS}]; uniform vec3 uDoorC[${DOORS}], uE; uniform float uT, uFlow; varying vec2 vQ; varying vec3 vC; varying float vK;
vec3 way(float t, vec3 D, vec3 S, vec3 Up) { float r = mix(0.93, 0.13, pow(t, 0.8)), sw = 2.5 * t * t + 0.35 * sin(t * 5.0 + aA.y) * t; vec3 o = (S * cos(aA.y + uT * 0.05) + Up * sin(aA.y + uT * 0.05)) * (0.10 + 0.15 * aA.z) * sin(t * 3.0 + 0.15); vec3 q = D * cos(sw) + S * sin(sw); return (q * r + o) * ${HOLLOW.toFixed(1)}; }
void main() { int i = int(aA.x); vec4 Q = uDoor[i]; float t = position.y; vec3 D = Q.xyz, S = normalize(cross(vec3(0.13, 1.0, 0.07), D)), Up = cross(D, S), p = way(t, D, S, Up), n = way(t + 0.012, D, S, Up); vec3 side = normalize(cross(n - p, p - uE) + 1e-4); p += side * position.x * (60.0 + 190.0 * aA.w) * (1.0 - 0.5 * t); vQ = vec2(position.x, t); vC = mix(uDoorC[i], vec3(1.0), 0.18 + 0.3 * t) * Q.w; float far = length(p - uE); vK = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.8, 1.0, t)) * smoothstep(80.0, 900.0, far) * uFlow; gl_Position = vK * Q.w <= 0.001 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * vec4(p, 1.0); ${LOGV} }`,
      fragmentShader: `${LOGF_PARS}\n${WATER} varying vec2 vQ; varying vec3 vC; varying float vK; void main() { ${LOGF} float e = 1.0 - vQ.x * vQ.x; vec4 n = texture(uVol, vec3(vQ.x * 0.25, vQ.y * 2.4 - uT * 0.16, vC.r)); gl_FragColor = vec4(min(vC * e * e * (0.05 + 0.75 * thread(n.b, 9.0) + 0.5 * thread(n.a, 13.0) * n.r) * vK * uDim, vec3(6.0)), 1.0); }` }), 3);
    // Points of light going round, near and far.
    const M = new THREE.InstancedBufferGeometry(), NM = lean ? 500 : 1100, ma = new Float32Array(NM * 4); for (let i = 0; i < ma.length; i++) ma[i] = g.next(); M.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); M.setIndex([0, 1, 2, 0, 2, 3]); M.setAttribute('aA', new THREE.InstancedBufferAttribute(ma, 4)); M.instanceCount = NM;
    this.motes = add(M, new THREE.ShaderMaterial({ ...glow, uniforms: this.u, vertexShader: `${LOGV_PARS} attribute vec4 aA; uniform float uT, uBang; uniform vec3 uA, uB; varying vec2 vQ; varying vec3 vC; void main() { float r = pow(aA.x, 0.6) * ${(HOLLOW * 0.95).toFixed(1)}, z = aA.z * 2.0 - 1.0, a = aA.y * 6.2831853 + uT * (0.02 + 60.0 / (r + 900.0)); vec3 p = vec3(cos(a) * sqrt(1.0 - z * z), z * 0.85, sin(a) * sqrt(1.0 - z * z)) * r; vec4 m = modelViewMatrix * vec4(p, 1.0); float far = length(m.xyz); m.xy += position.xy * (1.2 + 3.0 * aA.w * aA.w + far * 0.0011); vQ = position.xy; vC = mix(mix(uA, uB, aA.z), vec3(1.0, 0.95, 0.8), 0.6) * (0.2 + 2.2 * aA.w * aA.w * aA.w) * smoothstep(20.0, 160.0, far); gl_Position = projectionMatrix * m; ${LOGV} }`,
      fragmentShader: `${LOGF_PARS} uniform float uDim; varying vec2 vQ; varying vec3 vC; void main() { ${LOGF} float r = length(vQ); gl_FragColor = vec4(vC * max(1.0 - r, 0.0) * (1.0 - min(r, 1.0)) * uDim, 1.0); }` }), 4);
    // What is in the middle once the way is clear.
    this.heart = add(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...glow, uniforms: this.u, vertexShader: `${LOGV_PARS} varying vec2 vQ; uniform float uHeart; void main() { vQ = position.xy; vec4 m = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); m.xy += position.xy * 1500.0 * (0.6 + 0.4 * uHeart); gl_Position = projectionMatrix * m; ${LOGV} }`,
      fragmentShader: `${LOGF_PARS}\n${WATER} uniform vec3 uA, uB; uniform float uHeart; varying vec2 vQ; void main() { ${LOGF} float r = length(vQ); if (r > 1.0) discard; float l = log(max(r, 0.02)), a = l * 2.2 + uT * 0.5; vec2 e = vQ / max(r, 1e-3), q = vec2(cos(a) * e.x - sin(a) * e.y, sin(a) * e.x + cos(a) * e.y); vec4 n = texture(uVol, vec3(q * 0.5, l * 0.6 + uT * 0.12)); float f = 1.0 - r; vec3 c = mix(uB, uA, r) * thread(n.b, 10.0) * f * f * 1.6 + mix(uA, vec3(1.0, 0.95, 0.85), 0.8) * (0.012 / (r * r + 0.006) * f * f + exp(-r * 16.0) * 2.0); gl_FragColor = vec4(min(c, vec3(8.0)) * uHeart * uDim, 1.0); }` }), 5);
    // The ring that goes out when the dam does.
    this.ring = add(new THREE.SphereGeometry(1, 40, 24), new THREE.ShaderMaterial({ ...glow, side: THREE.DoubleSide, uniforms: this.u, vertexShader: `${LOGV_PARS} uniform float uBang; uniform vec3 uE; varying vec3 vN, vV; void main() { vec3 p = position * (300.0 + ${(HOLLOW * 0.98).toFixed(1)} * (1.0 - pow(1.0 - uBang, 2.2))); vN = position; vV = p - uE; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); ${LOGV} }`,
      fragmentShader: `${LOGF_PARS}\n${WATER} uniform vec3 uA, uB; uniform float uBang; varying vec3 vN, vV; void main() { ${LOGF} float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); vec4 n = texture(uVol, vN * 1.4 + vec3(uT * 0.2)); gl_FragColor = vec4((mix(uA, vec3(1.0), 0.6) * pow(f, 7.0) * 0.9 + mix(uA, uB, n.r) * thread(n.b, 15.0) * (0.12 + f * f) * 0.9) * (1.0 - uBang) * (1.0 - uBang) * 1.6 * uDim, 1.0); }` }), 6);
    this.wall.onBeforeRender = this.ribbons.onBeforeRender = () => { eye.copy(world.camPos).sub(this.pos); }; world.scene.add(this.group); this.group.visible = false;
  }
  /** The way in: a round of the wall that is not there, `r` metres across the middle. */
  hole(dir: THREE.Vector3, r: number) { (this.u.uHole!.value as THREE.Vector4).set(dir.x, dir.y, dir.z, r <= 0 ? 0 : Math.asin(Math.min(1, r / HOLLOW))); }
  door(i: number, dir: THREE.Vector3, lit: number, css: readonly number[]) { (this.u.uDoor!.value as THREE.Vector4[])[i]!.set(dir.x, dir.y, dir.z, lit); (this.u.uDoorC!.value as THREE.Color[])[i]!.setRGB(css[0]!, css[1]!, css[2]!); }
  /** `flow` 0 to 1: how much of the water is getting through; `bang` 0 to 1 while it goes. */
  update(time: number, flow: number, heart: number, bang: number, dim = 1) { const u = this.u; u.uT!.value = time % 3600; u.uFlow!.value = flow; u.uHeart!.value = heart; u.uBang!.value = bang; u.uDim!.value = dim; u.uSky!.value = this.world.sky.cube.texture; this.heart.visible = heart > 0; this.ring.visible = bang > 0 && bang < 1; this.wall.visible = this.motes.visible = true; }
  rest() { this.group.visible = true; this.u.uDim!.value = 0; this.wall.visible = false; this.heart.visible = this.ring.visible = true; this.u.uBang!.value = 0; }
  set visible(v: boolean) { this.group.visible = v; }
  dispose() { this.world.scene.remove(this.group); for (const b of this.bin) b.dispose(); }
}
