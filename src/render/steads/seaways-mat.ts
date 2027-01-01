import * as THREE from 'three';
import { patchLit, type LitUniforms } from '../lit';
import { DEPTH_GLSL, LIT_PARS } from '../shaders/common';
import { FxFollow } from '../life-mesh';
import type { PlanetBody } from '../planet';
import type { World } from '../world';

/** What ships are painted with, and the marks they and the wind leave on the sea. */
const U = <T>(value: T) => ({ value });
export const shipUniforms = (worn: number) => ({
  uWorn: U(worn), /** Lamps lit, 0 to 1. */ uNight: U(0), uTime: U(0), /** How full the sails are, and to which side: -1 to 1, minus is to port. */ uFill: U(0.6), /** Sail set, 0 stowed to 1. */ uSet: U(1),
  /** Radians the booms are out, to starboard; the yards are round; the flags lie, and the wheels have gone. */ uBoom: U(0.5), uBrace: U(0.2), uFlag: U(0), uSpin: U(0), /** Wind gone out of them, 0 to 1. */ uLuff: U(0), /** Wet above the line, metres. */ uWet: U(0.25),
});
export type ShipUniforms = ReturnType<typeof shipUniforms>;

const RIG = /* glsl */ `
attribute vec4 aRig, aPiv; attribute vec3 aBil, aTop; uniform float uTime, uFill, uSet, uBoom, uBrace, uFlag, uSpin, uLuff;
vec3 rigged(vec3 p, inout vec3 n) {
  float how = aPiv.w, a; vec3 q = p;
  if (how > 1.5 && how < 2.5) { a = uSpin * aPiv.z; float c = cos(a), s = sin(a); vec2 d = p.yz - aPiv.xy; n = vec3(n.x, c * n.y - s * n.z, s * n.y + c * n.z); return vec3(p.x, aPiv.x + c * d.x - s * d.y, aPiv.y + s * d.x + c * d.y); }
  if (how > 2.5) { float l = p.z - aPiv.y; q.x += sin(l * 3.1 - uTime * 7.0 + aPiv.y) * 0.16 * min(l, 1.6) + sin(l * 1.3 - uTime * 4.1) * 0.1 * l; a = uFlag; n = normalize(vec3(1.0, 0.0, -0.5 * cos(l * 3.1 - uTime * 7.0 + aPiv.y))); }
  else {
    float f = how > 0.5 ? abs(uFill) : uFill, L = dot(abs(aBil), vec3(1.0));
    if (L > 0.0) {
      q += aBil * f * (1.0 + 0.05 * sin(uTime * 1.7 + p.y)) + sign(aBil + 1e-6) * step(1e-5, abs(aBil)) * uLuff * sin(p.y * 1.9 + p.z * 1.3 - uTime * 11.0) * min(L, 0.5) * 0.4;
      n = how > 0.5 ? normalize(vec3(n.xy * f, n.z)) : normalize(vec3(n.x * (f < 0.0 ? -1.0 : 1.0), n.yz * abs(f)));
    }
    q = mix(aTop, q, uSet); a = how > 0.5 ? uBrace : uBoom * aPiv.z;
  }
  float c = cos(a), s = sin(a); vec2 d = q.xz - aPiv.xy; n = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x);
  return vec3(aPiv.x + c * d.x + s * d.y, q.y, aPiv.y + c * d.y - s * d.x);
}`;
/** From far off a rope is less than a dot wide, and a line of half dots is worse than a line that is a little too thick. */
const STOUT = (k: string) => `if (abs(${k} - 6.0) < 0.5) { float away = length((modelViewMatrix * vec4(transformed, 1.0)).xyz); transformed += objectNormal * clamp(away * 0.00075 - 0.01, 0.0, 0.05); }`;
const PAINT = /* glsl */ `
uniform sampler2D uDetail; uniform float uWorn, uNight, uTime, uWet; varying vec3 vLP; varying vec2 vM; varying vec4 vC; varying vec3 vL; float gR, gM, gB; vec3 gE, gN;
float seam(float x, float w) { float f = abs(fract(x) - 0.5), e = fwidth(x); return e > 0.35 ? 0.0 : (1.0 - smoothstep(w, w + e, 0.5 - f)) * (1.0 - smoothstep(0.1, 0.35, e)); }`;
const COLOR = /* glsl */ `{
  float kind = floor(vC.a + 0.5); vec3 c = vC.rgb; gR = 0.72; gM = 0.0; gE = vec3(0.0); gB = 0.0;
  vec3 N0 = abs(normalize(cross(dFdx(vLP), dFdy(vLP)))); vec2 q = N0.x > 0.6 ? vLP.zy : N0.y > 0.6 ? vLP.xz : vLP.xy;
  vec4 d1 = texture2D(uDetail, q / 2.9), d2 = texture2D(uDetail, q / 0.7 + 0.37); float m = d1.r, fine = d2.r, far = 1.0 - smoothstep(25.0, 90.0, length(vViewPosition)); gN = vec3(d2.gb - 0.5, 0.0);
  if (kind < 0.5) { c *= 0.86 + 0.28 * m; float chip = smoothstep(0.64 - uWorn * 0.16, 0.7 - uWorn * 0.16, fine * 0.6 + m * 0.4); c = mix(c, vec3(0.2, 0.15, 0.1), chip * uWorn); gR = 0.5 + 0.3 * m; gB = 0.15; }
  else if (kind < 1.5) {
    float row = vM.y / 0.21, id = floor(row), butt = vM.x / 3.1 + fract(sin(id * 17.3) * 43.7), gap = max(seam(row, 0.045), seam(butt, 0.004) * 0.8);
    c *= 0.84 + 0.2 * fract(sin(id * 7.7 + floor(butt) * 3.1) * 91.7) * (0.3 + uWorn) + 0.22 * (texture2D(uDetail, vec2(vM.x / 2.4, vM.y * 2.1)).r - 0.3);
    c = mix(c, vec3(0.24, 0.17, 0.11), smoothstep(0.66 - uWorn * 0.2, 0.74 - uWorn * 0.2, m * 0.55 + fine * 0.45) * uWorn * 0.85); c *= 1.0 - gap * 0.6; gR = 0.62 + 0.2 * fine; gB = 0.2;
    float salt = smoothstep(1.0, 0.1, vLP.y) * smoothstep(0.35, 0.7, m * 0.7 + fine * 0.3) * 0.3; c = mix(c, vec3(0.5, 0.5, 0.46), salt * 0.55);
  }
  else if (kind < 2.5) { float row = vM.x / 0.145, id = floor(row), butt = vM.y / 2.7 + fract(sin(id * 11.3) * 51.7); c *= 0.78 + 0.3 * fract(sin(id * 5.3 + floor(butt) * 2.7) * 77.7) + 0.35 * (texture2D(uDetail, vec2(vM.x * 1.7, vM.y / 1.9)).r - 0.35); c = mix(c, vec3(0.34, 0.32, 0.28), 0.25 + 0.4 * uWorn * m); c *= 1.0 - 0.72 * max(seam(row, 0.05), seam(butt, 0.0035)); gR = 0.78; gB = 0.12; }
  else if (kind < 3.5) { gE = vL * (0.05 + uNight); c = vec3(0.3, 0.27, 0.2); gR = 0.3; }
  else if (kind < 4.5) {
    vec2 pl = vec2(q.x / 2.3 + floor(q.y / 0.95) * 0.5, q.y / 0.95); float gap = max(seam(pl.x, 0.006), seam(pl.y, 0.014)), rust = smoothstep(0.62, 0.3, texture2D(uDetail, q / vec2(1.1, 6.5)).r + (1.0 - uWorn) * 0.45 - 0.12 * gap) * 0.9; rust = max(rust, smoothstep(0.55, 0.75, m * 0.5 + fine * 0.5 + uWorn * 0.12) * uWorn); rust = max(rust, gap * uWorn * 0.8);
    vec2 rv = abs(fract(vec2(q.x / 0.19, pl.y)) - vec2(0.5, 0.06)); float riv = far * (1.0 - smoothstep(0.1, 0.2, length(rv * vec2(1.0, 5.0)))); c *= 0.82 + 0.3 * m; c = mix(c, mix(vec3(0.24, 0.075, 0.025), vec3(0.07, 0.035, 0.022), fine), rust); c *= 1.0 - gap * 0.45 + riv * 0.25; gR = mix(0.45, 0.9, rust); gM = 0.1; gB = 0.3 + 0.5 * rust;
  }
  else if (kind < 5.5) { float s = max(seam(vM.x / 0.72, 0.012), seam(vM.y / 2.6, 0.006)); c *= 0.86 + 0.24 * m - 0.16 * s; c = mix(c, c * vec3(0.72, 0.64, 0.5), uWorn * 0.6 * smoothstep(0.45, 0.75, m)); gR = 0.9; gB = 0.1; }
  else if (kind < 6.5) { c *= 0.65 + 0.6 * abs(fract((vLP.x + vLP.y + vLP.z) * 14.0) - 0.5) * 2.0 * far + 0.3 * (1.0 - far); gR = 0.95; }
  else if (kind < 7.5) { vec2 w = fract(vM * 2.0); gE = vL * uNight * (0.65 + 0.35 * m); c = mix(vec3(0.05, 0.07, 0.08), vec3(0.16, 0.12, 0.08), 0.3 * m); gR = 0.12; }
  else if (kind < 8.5) { c *= 0.75 + 0.5 * texture2D(uDetail, vec2(q.x / 0.35, q.y / 2.2)).r; gR = mix(0.38, 0.8, uWorn); gB = 0.1; }
  else if (kind < 10.5) { c *= 0.55 + 0.9 * texture2D(uDetail, vec2(q.x * 3.1, q.y / 0.9)).r; gR = 0.97; gB = 0.6; }
  else { c *= 0.8 + 0.3 * m; gR = 0.32; gM = 0.75; }
  // Where the sea has been: dark and wet, and under that, green.
  if (kind < 1.5 || kind > 3.5 && kind < 4.5) { float y = vLP.y + (m - 0.5) * 0.3, wet = smoothstep(uWet + 0.14, uWet - 0.08, y); c *= 1.0 - 0.42 * wet; gR = mix(gR, 0.16, wet * 0.8); float weed = smoothstep(0.14, -0.2, y) * (0.35 + 0.65 * uWorn) * smoothstep(0.25, 0.6, fine); c = mix(c, vec3(0.03, 0.075, 0.02), weed); }
  gE += c * vL * uNight * (kind < 2.9 || kind > 3.1 && kind < 6.9 || kind > 7.1 ? 1.0 : 0.0);
  diffuseColor.rgb = c;
}`;

/** One for a hull and one for what is over it, and one more for the shadow of that. */
export function shipMaterials(lit: LitUniforms, detail: THREE.Texture, u: ShipUniforms) {
  const uniforms = { ...u, uDetail: U(detail) }, frag = { fragPars: PAINT, color: COLOR, rough: 'roughnessFactor = gR; ', normal: 'if (dot(normal, vViewPosition) < 0.0) normal = -normal; normal = normalize(normal + gN * gB);', emissive: 'totalEmissiveRadiance += gE;' };
  const hull = patchLit(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), lit, { key: 'ship-hull', uniforms, ...frag, vertPars: 'attribute vec4 aCol, aL; varying vec3 vLP; varying vec2 vM; varying vec4 vC; varying vec3 vL;', vertBegin: 'vLP = position; vM = uv; vC = vec4(aCol.rgb * aCol.rgb, aCol.a * 255.0); vL = aL.rgb * aL.rgb * 40.0; ' + STOUT('aCol.a * 255.0') });
  const rig = patchLit(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), lit, { key: 'ship-rig', uniforms, ...frag, thin: 'step(4.5, vC.a) * step(vC.a, 5.5) * vec3(0.8, 0.72, 0.55)', vertPars: `${RIG} varying vec3 vLP; varying vec2 vM; varying vec4 vC; varying vec3 vL;`, vertNormal: 'vec3 rp = rigged(position, objectNormal);', vertBegin: 'transformed = rp; vLP = position; vM = uv; vC = aRig; vL = vec3(0.0); ' + STOUT('aRig.a') });
  const shade = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); shade.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${RIG}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 dn = vec3(0.0, 1.0, 0.0); transformed = rigged(position, dn);'); }; shade.customProgramCacheKey = () => 'ship-shade';
  return { hull, rig, shade, dispose() { hull.dispose(); rig.dispose(); shade.dispose(); } };
}

const SEA_FRAG = /* glsl */ `${LIT_PARS}\n${DEPTH_GLSL}\nuniform sampler2D uDetail; uniform vec2 uRes; uniform float uTime, uLamp; varying vec3 vP; varying vec2 vQ;
float over() { float gap = viewDepth(gl_FragCoord.xy / uRes) + vP.z; return gap < 0.0 ? 0.0 : smoothstep(0.0, 0.2, gap); }
vec3 foamLight() { vec3 up = normalize(vP - uPC); return sunAt(vP) * (0.3 * max(0.0, dot(up, uSunV)) + 0.04) + skyAt(vP, up) * 0.3183 + vec3(0.012, 0.011, 0.009); }`;
/** White water behind everything that is going anywhere, in one draw. Each is a flat sheet on the sea with the whole pattern in it. */
export class Wakes {
  private g = new THREE.InstancedBufferGeometry(); private at: THREE.InstancedBufferAttribute; private fwd: THREE.InstancedBufferAttribute; private how: THREE.InstancedBufferAttribute; private way: THREE.InstancedBufferAttribute; private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private sky: FxFollow; private n = 0;
  constructor(private world: World, body: PlanetBody, private most = 24) {
    const plane = new THREE.PlaneGeometry(2, 1, 12, 28), g = this.g, A = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(most * n), n).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', plane.attributes.position!); g.index = plane.index;
    g.setAttribute('aAt', (this.at = A(3))); g.setAttribute('aFwd', (this.fwd = A(3))); g.setAttribute('aHow', (this.how = A(4))); g.setAttribute('aWay', (this.way = A(2))); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...body.lit, ...world.pipe.depthUniforms, uDetail: U(world.tex.detail), uTime: U(0), uLamp: U(0), uUpL: U(new THREE.Vector3(0, 1, 0)) }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `uniform vec3 uUpL; attribute vec3 aAt, aFwd; attribute vec4 aHow; attribute vec2 aWay; varying vec2 vQ; varying vec3 vP; flat varying vec4 vH; flat varying vec2 vW;
        void main() { // aHow: length, half breadth, speed, strength. aWay: metres gone, and how hard she is turning, per metre.
          vec3 up = uUpL, r = cross(aFwd, up); float s = position.y + 0.5, far = mix(-1.5, aHow.x * 1.1 + aHow.z * 11.0 + 8.0, s * s), wide = aHow.y * 1.6 + 1.2 + max(far, 0.0) * 0.42, x = position.x * wide;
          float bend = 0.5 * aWay.y * far * far; vec3 p = aAt + aFwd * (aHow.x * 0.5 - far) + r * (x + clamp(bend, -far * 0.7 - 2.0, far * 0.7 + 2.0)) + up * (0.05 + aHow.y * 0.01);
          vQ = vec2(x, far); vH = aHow; vW = aWay; vec4 v = modelViewMatrix * vec4(p, 1.0); vP = v.xyz; gl_Position = projectionMatrix * v; }`,
      fragmentShader: /* glsl */ `${SEA_FRAG} flat varying vec4 vH; flat varying vec2 vW;
        void main() {
          float seen = over(); if (seen <= 0.0) discard; float L = vH.x, B = vH.y, v = vH.z, x = abs(vQ.x), z = vQ.y, side = sign(vQ.x), fast = clamp(v / 9.0, 0.0, 1.4);
          vec2 w = vec2(vQ.x, z - vW.x); vec4 n1 = texture2D(uDetail, w / 7.3), n2 = texture2D(uDetail, w / 2.3 + uTime * 0.013); float n = n1.r * 0.55 + n2.r * 0.45, far = smoothstep(260.0, 90.0, length(vP));
          float edge = B * clamp(1.0 - pow(max(0.0, 1.0 - z / (L * 0.42)), 2.0), 0.0, 1.0) * mix(1.0, 0.72, smoothstep(L * 0.6, L, z));
          // The wave off the bow, thrown aside and left behind, with another inside it.
          float arm = edge + max(z, 0.0) * 0.30, d = x - arm, a1 = exp(-pow(d / (0.35 + z * 0.02), 2.0)) * exp(-z / (6.0 + v * 4.2)) * smoothstep(-0.6, 1.4, z);
          float d3 = x - (B * 0.8 + max(z - L * 0.9, 0.0) * 0.26), a2 = exp(-pow(d3 / (0.5 + z * 0.02), 2.0)) * smoothstep(L * 0.8, L * 1.05, z) * exp(-(z - L) / (5.0 + v * 4.0));
          float rub = smoothstep(0.75, 0.0, x - edge) * step(z, L * 1.02) * step(0.0, z) * 0.75;
          float aft = z - L * 0.96, churn = smoothstep(-0.5, 1.5, aft) * exp(-max(aft, 0.0) / (3.0 + v * 3.6)) * smoothstep(1.0, 0.45, x / (B * 0.85 + max(aft, 0.0) * 0.035));
          // Long low waves riding along outside it all.
          float feather = sin((z * 0.77 - x * 0.64) * 6.28 / (1.4 + v * 0.42) + n1.g * 2.0), fan = smoothstep(arm + 1.0 + z * 0.06, arm, x) * smoothstep(arm * 0.45, arm * 0.9, x) * smoothstep(L * 0.3, L, z) * exp(-z / (12.0 + v * 4.0)) * 0.16 * smoothstep(0.2, 1.0, feather);
          float f = (a1 * 1.0 + a2 * 0.7 + rub * 0.8 + churn * 1.15) * fast * vH.w; f = min(f, 1.25); f = smoothstep(0.36, 0.95, f * (0.2 + 1.5 * n)) * min(1.0, 0.35 + f * 0.6); f *= 0.5 + 0.5 * smoothstep(0.3, 0.62, n2.g * 0.6 + n1.b * 0.4); f = max(f * 0.84, fan * fast * vH.w * (0.4 + n));
          f *= smoothstep(1.0, 0.85, x / (B * 1.6 + 1.2 + max(z, 0.0) * 0.42)) * smoothstep(0.0, 0.12, (L * 1.1 + v * 11.0 + 8.0 - z) / (L + v * 11.0)) * seen * mix(0.55, 1.0, far); if (f < 0.004) discard;
          gl_FragColor = vec4(vec3(0.78, 0.86, 0.88) * foamLight() * f, f * 0.95);
        }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.sky = new FxFollow(body.group); this.sky.add(this.mesh); world.fx.add(this.sky); plane.dispose();
  }
  begin(t: number, origin: THREE.Vector3) { this.n = 0; const u = this.mesh.material.uniforms; u.uTime!.value = t % 4000; this.mesh.position.copy(origin); (u.uUpL!.value as THREE.Vector3).copy(origin).normalize(); }
  /** Middle of her, in planet axes; which way she goes; her length and half breadth; speed; strength 0 to 1; metres gone; turn per metre. */
  add(p: THREE.Vector3, f: THREE.Vector3, L: number, B: number, v: number, k: number, gone: number, turn: number) { if (this.n >= this.most || v < 0.25) return; const i = this.n++, A = this.at.array as Float32Array, o = this.mesh.position; A[i * 3] = p.x - o.x; A[i * 3 + 1] = p.y - o.y; A[i * 3 + 2] = p.z - o.z; f.toArray(this.fwd.array, i * 3); (this.how.array as Float32Array).set([L, B, v, k], i * 4); (this.way.array as Float32Array).set([gone % 7300, turn], i * 2); }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) this.at.needsUpdate = this.fwd.needsUpdate = this.how.needsUpdate = this.way.needsUpdate = true; }
  dispose() { this.world.fx.remove(this.sky); this.g.dispose(); this.mesh.material.dispose(); }
}
/** The wind on the water, for whoever is down on it: dark patches where it comes down hard, and lines of foam along the way it blows. */
export class WindSheet {
  private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private sky: FxFollow; private gone = new THREE.Vector2(); readonly k = { value: 0 };
  constructor(private world: World, body: PlanetBody) {
    const g = new THREE.PlaneGeometry(2, 2, 1, 1); this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...body.lit, ...world.pipe.depthUniforms, uDetail: U(world.tex.detail), uTime: U(0), uLamp: U(0), uK: this.k, uX: U(new THREE.Vector3()), uZ: U(new THREE.Vector3()), uGone: U(this.gone), uBlow: U(8) }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'uniform vec3 uX, uZ; varying vec2 vQ; varying vec3 vP; void main() { vQ = position.xy * 170.0; vec4 v = modelViewMatrix * vec4(uX * vQ.x + uZ * vQ.y, 1.0); vP = v.xyz; gl_Position = projectionMatrix * v; }',
      fragmentShader: /* glsl */ `${SEA_FRAG} uniform float uK, uBlow; uniform vec2 uGone;
        void main() { float seen = over() * uK * smoothstep(165.0, 60.0, length(vQ)); if (seen <= 0.003) discard; vec2 w = vQ + uGone;
          float gust = smoothstep(0.52, 0.72, texture2D(uDetail, vec2(w.x / 120.0, (w.y - uTime * uBlow * 0.9) / 210.0)).r), rip = texture2D(uDetail, vec2(w.x / 2.2, (w.y - uTime * 1.4) / 1.1)).r, line = texture2D(uDetail, vec2(w.x / 9.0, (w.y - uTime * 1.1) / 150.0)).r, thin = texture2D(uDetail, vec2(w.x / 0.9, (w.y - uTime * 1.1) / 5.0)).r, br = texture2D(uDetail, (w - vec2(0.0, uTime * 1.1)) / 9.0).r;
          float foam = smoothstep(0.6, 0.8, line * 0.62 + br * 0.22 + thin * 0.2) * smoothstep(0.36, 0.7, thin) * (0.07 + 0.2 * gust) * smoothstep(3.0, 11.0, uBlow), cat = gust * smoothstep(0.42, 0.75, rip) * 0.34;
          gl_FragColor = vec4(vec3(0.75, 0.84, 0.86) * foamLight() * foam, foam + cat * (1.0 - foam)) * seen; }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.sky = new FxFollow(body.group); this.sky.add(this.mesh); world.fx.add(this.sky); this.mesh.visible = false;
  }
  private was = new THREE.Vector3(); private x = new THREE.Vector3();
  /** `p` in planet axes, `to` the way it blows, `v` how hard. */
  lay(t: number, p: THREE.Vector3, to: THREE.Vector3, v: number, R: number, k: number) {
    this.k.value = k; this.mesh.visible = k > 0.01; if (!this.mesh.visible) return; const u = this.mesh.material.uniforms, up = this.x.copy(p).normalize(), at = this.mesh.position, X = u.uX!.value as THREE.Vector3, Z = u.uZ!.value as THREE.Vector3; at.copy(up).multiplyScalar(R + 0.03); Z.copy(to); X.copy(to).cross(up); u.uTime!.value = t % 4000; u.uBlow!.value = v;
    // The pattern belongs to the sea and not to whoever is looking at it.
    const d = this.was.sub(at); if (d.lengthSq() < 1e6) this.gone.set((this.gone.x - d.dot(X)) % 31200, (this.gone.y - d.dot(Z)) % 31200); this.was.copy(at);
  }
  dispose() { this.world.fx.remove(this.sky); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
