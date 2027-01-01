import * as THREE from 'three';
import { NOISE_GLSL } from '../shaders/common';
import { LOG_F, LOG_V, RING_GLSL, type RingLight } from './ring-light';
import { LEVEL_GLSL } from './ring-land';
import type { Mold } from './deep-skin';

type V3 = THREE.Vector3;
/** Own light: under 1 it shines all day; 2 and over, only once it is dark. A little under nought: plated. */
const VERT = (o: { many?: boolean; bend?: string; pars?: string; /** Finds its own place, instead of being told. */ place?: string }) => /* glsl */ `${LOG_V}
${RING_GLSL}
${LEVEL_GLSL}
attribute vec4 aCol; attribute vec3 aSway; uniform mat4 uW2F; varying vec4 vC; varying vec3 vP, vN, vM; varying float vSeed;
${o.many && !o.place ? 'attribute vec4 aPlace, aTone; // round, across, facing, size; height or less than -9000 for on the ground, tint, luck, way it leans' : ''}
${o.pars ?? ''}
void main() {
  vec3 p = position, n = normal; vC = aCol; vM = position; vSeed = 0.0;
  ${o.place ? o.place : o.many ? `
  float dth = aPlace.x - uTurn.y; dth -= 6.2831853 * floor(dth / 6.2831853 + 0.5); vec3 al, up; axesAt(dth, al, up); vSeed = aTone.z; float size = aPlace.w; ${o.bend ?? ''}
  float c = cos(aPlace.z), s = sin(aPlace.z), h = aTone.x; if (h < -9000.0) h = groundH(lieAt(dth, -aPlace.y)); else if (h < -4000.0) h = level(dth, -aPlace.y);
  p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z); n.xz = vec2(c * n.x + s * n.z, -s * n.x + c * n.z); p *= size;
  vP = placeAt(dth, h, -aPlace.y) + al * p.x + up * p.y + vec3(0.0, 0.0, 1.0) * p.z; vN = al * n.x + up * n.y + vec3(0.0, 0.0, 1.0) * n.z; if (aTone.y >= 2.0) vC.rgb *= 0.45 + 1.1 * vec3(fract(aTone.y * 7.0), fract(aTone.y * 13.0), fract(aTone.y * 23.0)); else if (aTone.y >= 0.0) vC.rgb *= (0.7 + 0.6 * fract(aTone.y * 7.0)) * mix(vec3(1.12, 0.96, 0.8), vec3(0.94, 1.0, 1.06), fract(aTone.y * 13.0));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);` : `${o.bend ?? ''}
  vec4 w = modelMatrix * vec4(p, 1.0); vP = (uW2F * w).xyz; vN = mat3(uW2F) * (mat3(modelMatrix) * n); gl_Position = projectionMatrix * viewMatrix * w;`}
  #include <logdepthbuf_vertex>
}`;
const FRAG = (o: { paint?: string; pars?: string }) => /* glsl */ `${LOG_F}
${RING_GLSL}
${NOISE_GLSL}
uniform vec3 uStar, uStarC; varying vec4 vC; varying vec3 vP, vN, vM; varying float vSeed; ${o.pars ?? ''}
float grid(vec2 g, float w, vec2 fw) { vec2 e = abs(fract(g) - 0.5); vec2 k = smoothstep(0.5 - w - fw, vec2(0.5 - w * 0.4), e); return max(k.x, k.y) * (1.0 - smoothstep(0.25, 0.8, max(fw.x, fw.y))); }
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN + 1e-6), e = uEye - vP; float l = max(length(e), 0.1); e /= l; if (!gl_FrontFacing) n = -n; vec3 col = vC.rgb, own = vec3(0.0); float day = dayAt(vP), dth = roundAt(vP), rr = length(vec2(RR - vP.y, vP.x)), gloss = 0.0, amb = 1.0, cut = 0.0; vec3 up = normalize(vec3(-vP.x, RR - vP.y, 0.0));
  ${o.paint ?? ''}
  float in_ = (1.0 - smoothstep(HALFW + 100.0, HALFW + 700.0, abs(vP.z))) * (1.0 - smoothstep(RR - 100.0, RR + 300.0, rr)); vec3 way = in_ > 0.5 ? sunWay(vP, day, dth) : normalize(uSunF - vP), sun = sunHere(vP, day);
  float nl = max(dot(n, way), 0.0), back = max(-dot(n, way), 0.0); vec3 c = col * (sun * 0.3183 * nl + mix(vec3(0.14, 0.16, 0.21), skyHere(day, dot(n, up)), in_) * amb);
  c += col * uStarC * 0.3183 * max(dot(n, uStar), 0.0) * (1.0 - in_) * step(0.0, max(rr - RR, abs(vP.z) - HALFW));
  vec3 hv = normalize(way + e); c += sun * gloss * pow(max(dot(n, hv), 0.0), 40.0) * 0.6 + uStarC * (1.0 - in_) * gloss * pow(max(dot(n, normalize(uStar + e)), 0.0), 40.0) * 0.4;
  float g = vC.a; own += vC.rgb * (g >= 2.0 ? (g - 2.0) * (1.0 - smoothstep(0.05, 0.5, day * in_)) : max(g, 0.0));
  gl_FragColor = vec4(max(c + own, vec3(0.0)), 1.0);
}`;
export class Skins {
  readonly u: Record<string, THREE.IUniform>; readonly w2f = new THREE.Matrix4(); readonly star = new THREE.Vector3(0, 1, 0); private bin: THREE.Material[] = [];
  constructor(readonly L: RingLight) { this.u = { ...L.u, uW2F: { value: this.w2f }, uStar: { value: this.star }, uStarC: { value: new THREE.Color(8, 7.6, 7) } }; }
  make(o: { many?: boolean; bend?: string; place?: string; vpars?: string; pars?: string; paint?: string; uniforms?: Record<string, THREE.IUniform>; both?: boolean } = {}) { const m = new THREE.ShaderMaterial({ vertexShader: VERT({ many: o.many, bend: o.bend, pars: o.vpars, place: o.place }), fragmentShader: FRAG(o), uniforms: { ...this.u, ...o.uniforms }, side: o.both ? THREE.DoubleSide : THREE.FrontSide }); this.bin.push(m); return m; }
  /** Light laid over the picture: `frag` is the body, and sets `c`. */
  glow(vert: string, frag: string, uniforms: Record<string, THREE.IUniform> = {}, vars = '', attrs = '') {
    const m = new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...this.u, ...uniforms }, vertexShader: `${LOG_V}\n${RING_GLSL}\n${LEVEL_GLSL}\nuniform mat4 uW2F; ${attrs} ${vars}\nvoid main() { ${vert}\n#include <logdepthbuf_vertex>\n}`, fragmentShader: `${LOG_F}\n${RING_GLSL}\n${NOISE_GLSL}\n${vars}\nvoid main() {\n#include <logdepthbuf_fragment>\nvec3 c = vec3(0.0); ${frag}\ngl_FragColor = vec4(max(c, vec3(0.0)), 1.0); }` }); this.bin.push(m); return m;
  }
  dispose() { for (const m of this.bin) m.dispose(); }
}

/** Many of one thing, standing about on the ring. */
export class Lots {
  readonly mesh: THREE.Mesh; readonly place: Float32Array; readonly tone: Float32Array; private g: THREE.InstancedBufferGeometry; private a: THREE.InstancedBufferAttribute[];
  constructor(m: Mold, mat: THREE.Material, readonly n: number, moves = false) {
    this.g = m.done(n) as THREE.InstancedBufferGeometry; this.place = new Float32Array(n * 4); this.tone = new Float32Array(n * 4); this.a = [this.place, this.tone].map((x) => new THREE.InstancedBufferAttribute(x, 4)); if (moves) for (const a of this.a) a.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute('aPlace', this.a[0]!); this.g.setAttribute('aTone', this.a[1]!); this.g.instanceCount = n; this.mesh = new THREE.Mesh(this.g, mat); this.mesh.frustumCulled = false;
  }
  set(i: number, th: number, y: number, face: number, size: number, h = -9999, tint = -1, luck = 0) { this.place.set([th, y, face, size], i * 4); this.tone.set([h, tint, luck, 0], i * 4); }
  move(i: number, th: number, y: number, face: number, h: number) { const o = i * 4, p = this.place; p[o] = th; p[o + 1] = y; p[o + 2] = face; this.tone[o] = h; }
  send(n = this.n) { this.g.instanceCount = n; for (const a of this.a) a.needsUpdate = true; }
  dispose() { this.g.dispose(); }
}
export type { V3 };
