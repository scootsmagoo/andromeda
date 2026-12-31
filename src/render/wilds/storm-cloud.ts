import * as THREE from 'three';
import { clamp } from '../../core/math';
import { DEPTH_GLSL } from '../shaders/common';
import type { World } from '../world';
import { LO, SPAN, type P3, type Shape } from './storm-field';

/**
 * The storm as it looks. The grid from storm-field.ts says roughly where the cloud is; the shared noise pushes its surface in and out at every size down to a
 * ship's length, and light is worked out along the way: the sun through a grid worked out beforehand, the sky by how open a place is, lightning as it comes.
 * It is drawn small, a different set of dots each frame, laid over the frames before, and then put into the picture under everything that glows.
 * All of it in kilometres and the storm's own axes, with the eye near the middle, so that nothing big ever gets to the card.
 */
export interface Palette { name: string; /** In the sun, in the shade, and deep inside. */ lit: [number, number, number]; shade: [number, number, number]; deep: [number, number, number]; /** How fast each colour of sunlight gives out on the way in: the slowest is what the edge of the shade looks like. */ thin: [number, number, number]; /** Air between the clouds. */ haze: [number, number, number]; bolt: [number, number, number] }
export const PALETTES: readonly Palette[] = [
  { name: 'violet', lit: [1.0, 0.72, 0.6], shade: [0.2, 0.17, 0.5], deep: [0.075, 0.03, 0.17], thin: [0.62, 1.35, 0.95], haze: [0.36, 0.26, 0.6], bolt: [0.62, 0.55, 1] },
  { name: 'teal', lit: [1.0, 0.8, 0.66], shade: [0.07, 0.3, 0.36], deep: [0.012, 0.07, 0.1], thin: [1.25, 0.8, 0.8], haze: [0.2, 0.46, 0.5], bolt: [0.4, 0.95, 1] },
  { name: 'ember', lit: [1.0, 0.76, 0.52], shade: [0.42, 0.13, 0.17], deep: [0.13, 0.02, 0.035], thin: [0.5, 1.35, 1.5], haze: [0.62, 0.27, 0.22], bolt: [1, 0.62, 0.8] },
  { name: 'slate', lit: [0.98, 0.9, 0.78], shade: [0.13, 0.22, 0.42], deep: [0.025, 0.045, 0.115], thin: [1.1, 0.95, 0.75], haze: [0.27, 0.38, 0.62], bolt: [0.7, 0.85, 1] },
  { name: 'moss', lit: [1.0, 0.92, 0.6], shade: [0.1, 0.28, 0.2], deep: [0.015, 0.06, 0.04], thin: [0.95, 0.7, 1.4], haze: [0.3, 0.5, 0.36], bolt: [0.6, 1, 0.75] },
];
/** Flashes the cloud can be lit by at once. */
export const FLASHES = 6;
export interface Flash { /** A line of light, or a point if the ends are the same; how far it carries, km. */ a: THREE.Vector3; b: THREE.Vector3; reach: number; r: number; g: number; bl: number }

export const SKY_GLSL = /* glsl */ `
uniform highp sampler3D uField, uVol; uniform vec3 uLo, uSpan; uniform vec4 uDoorA, uDoorB;
vec4 fieldAt(vec3 p) {
  vec4 f = textureLod(uField, (p - uLo) / uSpan, 0.0);
  if (uDoorA.w > 0.0) { vec3 d = uDoorB.xyz - uDoorA.xyz, q = p - uDoorA.xyz; f.r = min(f.r, (length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)) - uDoorA.w) * 1.7); }
  return f;
}`;
const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const MARCH = /* glsl */ `
precision highp float; precision highp sampler3D;
layout(location = 1) out vec4 oFar;
varying vec2 vUv; uniform vec3 uEye, uSun, uSunC, uLit, uShade, uDeep, uHazeC, uAmb, uThin; uniform mat3 uRot; uniform vec2 uTan; uniform float uFrame, uTime, uRelief, uCalm; uniform int uSteps;
uniform int uFl; uniform vec4 uFlA[${FLASHES}], uFlB[${FLASHES}]; uniform vec3 uFlC[${FLASHES}];
${DEPTH_GLSL}
${SKY_GLSL}
float hg(float c, float g) { float k = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (k * sqrt(k)); }
vec3 drift(vec3 p) { return p + vec3(uTime * 0.004, uTime * 0.0016, uTime * -0.003); }
// The surface pushed in and out, big lumps to small.
float lumps(vec3 p, float t, float lod) {
  vec3 q = drift(p);
  float a = textureLod(uVol, q / 17.0, lod).r, d = (a - 0.56) * 4.8;
  d += (textureLod(uVol, q / 5.3 + 0.31, lod).r - 0.55) * 1.75;
  if (t < 60.0) d += (textureLod(uVol, q / 1.5 + 0.17, lod + 0.6).g - 0.5) * 0.55 * smoothstep(60.0, 20.0, t);
  if (t < 7.0) d += (textureLod(uVol, q / 0.34, 0.0).g - 0.5) * 0.16 * smoothstep(7.0, 1.5, t);
  return d;
}
vec3 flashes(vec3 p) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < ${FLASHES}; i++) {
    if (i >= uFl) break;
    vec3 d = uFlB[i].xyz - uFlA[i].xyz, q = p - uFlA[i].xyz; float l = length(q - d * clamp(dot(q, d) / max(dot(d, d), 1e-4), 0.0, 1.0)) / uFlA[i].w;
    c += uFlC[i] * exp(-l * 1.6) / (0.24 + l * l * 2.2);
  }
  return c;
}
void main() {
  vec3 vd = vec3((vUv * 2.0 - 1.0) * uTan, -1.0), rd = normalize(uRot * vd); float z = viewDepth(vUv), room = min(z * length(vd) * 0.001, 900.0);
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); oFar = vec4(400.0, room, 0.0, 1.0);
  vec3 inv = 1.0 / (rd + (1.0 - step(1e-5, abs(rd))) * 1e-5), h0 = (uLo - uEye) * inv, h1 = (uLo + uSpan - uEye) * inv, lo = min(h0, h1), hi = max(h0, h1);
  float t = max(max(max(lo.x, lo.y), lo.z), 0.0), t1 = min(min(min(hi.x, hi.y), hi.z), room); if (t >= t1) return;
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uFrame * 0.61803399);
  float mu = dot(rd, uSun), ph = 0.62 * hg(mu, 0.66) + 0.55 * hg(mu, -0.22), phz = 0.5 * hg(mu, 0.72) + 0.4, T = 1.0, D = 0.0, W = 0.0; vec3 C = vec3(0.0);
  vec3 side = normalize(cross(uSun, vec3(0.31, 0.2, 0.93))), top = cross(uSun, side);
  t += jit * (0.05 + 0.004 * t); bool was = false;
  for (int i = 0; i < uSteps; i++) {
    if (t >= t1 || T < 0.012) break;
    vec3 p = uEye + rd * t; vec4 f = fieldAt(p); float s = f.r, dt, mass = 0.0, od = 0.4, crest = 0.5, fine = 0.07 + 0.0056 * t + 0.0011 * float(i) * (1.0 + 0.04 * t), lod = clamp(log2(0.2 + t * 0.016), 0.0, 4.0);
    if (s < -2.45) dt = max((-s - 2.3) * 0.9, fine);
    else {
      float n = lumps(p, t, lod); s += n; dt = s < 0.0 ? max(fine, -s * 0.55) : fine;
      if (s > 0.0) {
        // A hard edge from far off, a soft one from close by; never quite the same all through.
        mass = min(s * mix(2.6, 1.2, smoothstep(50.0, 4.0, t)), 1.0) * mix(3.4, 1.25, smoothstep(45.0, 6.0, t));
        if (t < 9.0) mass *= mix(1.0, 0.25 + 1.5 * textureLod(uVol, drift(p) / 1.7, 0.0).b, smoothstep(9.0, 2.0, t));
        crest = clamp(0.42 + n * 0.3, 0.0, 1.0);
        // Two looks towards the sun: what stands just in front, and what stands behind that.
        if (uRelief > 0.0) { vec3 a = p + uSun * (0.4 + t * 0.004), b = p + uSun * (1.7 + t * 0.008); od = max(fieldAt(a).r + lumps(a, t, lod), 0.0) * 1.5 + max(fieldAt(b).r + lumps(b, t, lod + 0.5), 0.0) * 0.9; }
      }
    }
    dt = min(dt, t1 - t + 1e-4);
    float veil = smoothstep(1.0, 0.45, length(vec3(p.x, (p.y - 6.0) * 1.75, p.z)) / 64.0); float air = uCalm * 0.0062 * mix(0.3, 1.0, smoothstep(6.5, 11.0, length(p.xz))) * veil * veil, murk = f.a * 0.3; if (f.a > 0.02) murk *= 0.25 + 1.6 * smoothstep(0.42, 0.72, textureLod(uVol, drift(p) / 4.3, 0.0).r); float ext = mass + air + murk;
    if (ext > 1e-5) {
      float a = 1.0 - exp(-ext * dt), sunT = f.g * f.g; vec3 sunC = uSunC * exp(uThin * (2.6 * log(max(f.g, 1e-3)) - od)); vec3 fl = flashes(p), col;
      // Light leaning in between the towers, in shafts.
      float ray = textureLod(uVol, vec3(dot(p, side), dot(p, top), 0.13) / 13.0, 0.0).b; ray = smoothstep(0.38, 0.66, ray) * 1.7 + 0.12;
      vec3 thin = uHazeC * (uSunC * sunT * phz * ray * 0.7 + uAmb * (0.1 + 0.5 * f.b)) * mix(1.0, 0.3, murk / (air + murk + 1e-6)) + fl * mix(0.3, 0.75, murk / (air + murk + 1e-6));
      if (mass > 0.0) {
        float body = 0.35 + 0.65 * smoothstep(0.0, 0.8, s), hue = textureLod(uVol, p / 47.0 + 0.6, 0.0).a; vec3 shade = mix(uShade, uShade.gbr * 0.6 + uShade * 0.5, smoothstep(0.45, 0.8, hue) * 0.55);
        vec3 lit = uLit * sunC * ph * mix(0.6, 1.0, body) * (0.55 + 0.6 * crest) + mix(uDeep, shade, f.b * f.b) * uAmb * (0.22 + 1.25 * crest * crest) * (0.55 + 0.6 * exp(-od));
        col = (lit * mass + thin * (air + murk) + fl * mass) / ext;
      } else col = thin;
      C += T * a * col; D += T * a * t; W += T * a; T *= 1.0 - a;
    }
    t += dt;
  }
  gl_FragColor = vec4(min(C, vec3(60.0)), T); oFar = vec4(W > 0.002 ? D / W : 400.0, room, 0.0, 1.0);
}`;
const BLEND = /* glsl */ `
precision highp float; layout(location = 1) out vec4 oFar;
varying vec2 vUv; uniform sampler2D uNow, uNowFar, uWas, uWasFar; uniform vec3 uMove; uniform mat3 uRot, uWasRot; uniform vec2 uTan, uWasTan, uTexel; uniform float uKeep;
void main() {
  vec4 c = texture2D(uNow, vUv), lo = c, hi = c, m = c, m2 = c * c; oFar = texture2D(uNowFar, vUv); float d = oFar.r, n = 1.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { if (x == 0 && y == 0) continue; vec2 u = vUv + vec2(float(x), float(y)) * uTexel, e = texture2D(uNowFar, u).rg;
    // Those looking at something nearer, or past it, have nothing to say about this one.
    if (abs(log(max(min(e.g, 90.0), 1e-4) / max(min(oFar.g, 90.0), 1e-4))) > 0.4) continue; vec4 q = texture2D(uNow, u); m += q; m2 += q * q; n += 1.0; d = min(d, e.r); }
  m /= n; vec4 sd = sqrt(max(m2 / n - m * m, 0.0)); lo = m - sd * 1.35; hi = m + sd * 1.35;
  vec3 p = uRot * normalize(vec3((vUv * 2.0 - 1.0) * uTan, -1.0)) * min(d, 400.0) + uMove, v = transpose(uWasRot) * p; vec2 uv = v.xy / (max(-v.z, 1e-4) * uWasTan) * 0.5 + 0.5;
  vec2 e = abs(uv - 0.5); float ok = v.z < 0.0 && max(e.x, e.y) < 0.5 ? uKeep : 0.0;
  // Something solid has moved off this dot, or on to it.
  float far = texture2D(uWasFar, uv).g; ok *= 1.0 - smoothstep(0.25, 0.6, abs(log(max(far, 1e-4) / max(oFar.g, 1e-4)))) * step(min(far, oFar.g), 60.0);
  gl_FragColor = max(mix(m * 0.5 + c * 0.5, clamp(texture2D(uWas, uv), lo, hi), ok), vec4(0.0));
}`;
const LAY = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D uTex, uFar; uniform vec2 uSize, uTan; uniform float uGain;
${DEPTH_GLSL}
void main() {
  // Of the four dots round this one, those that ended as far off as this one does.
  float room = min(viewDepth(vUv) * length(vec3((vUv * 2.0 - 1.0) * uTan, 1.0)) * 0.001, 900.0); vec2 g = vUv * uSize - 0.5, b = floor(g), f = g - b; vec4 c = vec4(0.0); float w = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(float(i & 1), float(i >> 1)), u = (b + o + 0.5) / uSize; vec2 q = textureLod(uFar, u, 0.0).rg; float far = min(q.g, q.r * 1.5 + 0.5), mine = min(room, q.r * 1.5 + 0.5);
    float k = ((o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y) + 1e-3) / (0.012 + abs(log(max(mine, 1e-4) / max(far, 1e-4)))); c += textureLod(uTex, u, 0.0) * k; w += k;
  }
  // None of them did: the edge of something solid. Somebody a little further out will know what is behind it.
  if (w < 3.0) for (int i = 0; i < 12; i++) {
    float a = float(i) * 0.5236 + 0.2; vec2 u = (g + 0.5 + vec2(cos(a), sin(a)) * (i % 2 == 0 ? 1.7 : 2.9)) / uSize, q = textureLod(uFar, u, 0.0).rg; float far = min(q.g, q.r * 1.5 + 0.5), mine = min(room, q.r * 1.5 + 0.5), k = 0.16 / (0.012 + abs(log(max(mine, 1e-4) / max(far, 1e-4)))); c += textureLod(uTex, u, 0.0) * k; w += k;
  }
  c /= w; gl_FragColor = vec4(c.rgb * uGain, 1.0 - clamp(c.a, 0.0, 1.0));
}`;
const u = <T>(value: T) => ({ value });
interface Look { share: number; steps: number; relief: number; fine: number }
export const LOOKS: Record<'least' | 'low' | 'medium' | 'high', Look> = { least: { share: 0.27, steps: 34, relief: 0, fine: 0.75 }, low: { share: 0.34, steps: 46, relief: 1, fine: 0.85 }, medium: { share: 0.42, steps: 62, relief: 1, fine: 1 }, high: { share: 0.5, steps: 84, relief: 1, fine: 1 } };

export class Cloud {
  readonly field: THREE.Data3DTexture; /** For whoever else has to be seen through it. */ readonly sky: Record<string, THREE.IUniform>;
  readonly flashes: Flash[] = Array.from({ length: FLASHES }, () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), reach: 1, r: 0, g: 0, bl: 0 })); lit = 0;
  readonly eye = new THREE.Vector3(); readonly rot = new THREE.Matrix3(); /** Haze, 1 as it comes. */ calm = 1; /** Bright or dim, all of it. */ gain = 1;
  private mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private march: THREE.ShaderMaterial; private blend: THREE.ShaderMaterial; private now!: THREE.WebGLRenderTarget; private a!: THREE.WebGLRenderTarget; private b!: THREE.WebGLRenderTarget; private w = 0; private h = 0;
  private wasEye = new THREE.Vector3(); private wasRot = new THREE.Matrix3(); private wasTan = new THREE.Vector2(1, 1); private fresh = true; private frame = 0; private hot = 0; private tan = new THREE.Vector2(1, 1); private look: Look; private q = new THREE.Quaternion(); private m4 = new THREE.Matrix4(); private turn = new THREE.Quaternion(); private rel = new THREE.Vector3();
  constructor(private world: World, readonly shape: Shape, pal: Palette, sun: P3, sunCol: THREE.Color, turn: THREE.Quaternion, private at: THREE.Vector3, readonly half: Uint16Array<ArrayBuffer>) {
    this.look = LOOKS[world.tier]; this.turn.copy(turn).invert();
    const f = this.field = new THREE.Data3DTexture(half, shape.nx, shape.ny, shape.nz); f.format = THREE.RGBAFormat; f.type = THREE.HalfFloatType; f.minFilter = f.magFilter = THREE.LinearFilter; f.unpackAlignment = 1; f.needsUpdate = true;
    this.sky = { uField: u(f), uVol: u(world.tex.volume), uLo: u(new THREE.Vector3(LO.x, LO.y, LO.z)), uSpan: u(new THREE.Vector3(SPAN.x, SPAN.y, SPAN.z)), uDoorA: u(new THREE.Vector4()), uDoorB: u(new THREE.Vector4()) };
    const V = (c: readonly number[], k = 1) => u(new THREE.Vector3(c[0]! * k, c[1]! * k, c[2]! * k)), D = world.pipe.depthUniforms, raw = (frag: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
    const top = Math.max(sunCol.r, sunCol.g, sunCol.b, 1e-3), warm = [sunCol.r / top, sunCol.g / top, sunCol.b / top].map((v) => 4.1 * (0.55 + 0.45 * v));
    this.march = raw(MARCH, { ...D, ...this.sky, uEye: u(this.eye), uRot: u(this.rot), uTan: u(this.tan), uSun: u(new THREE.Vector3(sun.x, sun.y, sun.z)), uSunC: V(warm), uLit: V(pal.lit), uShade: V(pal.shade), uDeep: V(pal.deep), uHazeC: V(pal.haze), uAmb: V([1.35, 1.35, 1.35]), uThin: V(pal.thin), uFrame: u(0), uTime: u(0), uRelief: u(this.look.relief), uCalm: u(1), uSteps: u(this.look.steps),
      uFl: u(0), uFlA: u(this.flashes.map(() => new THREE.Vector4(0, 0, 0, 1))), uFlB: u(this.flashes.map(() => new THREE.Vector4())), uFlC: u(this.flashes.map(() => new THREE.Vector3())) });
    this.blend = raw(BLEND, { uNow: u(null), uNowFar: u(null), uWas: u(null), uWasFar: u(null), uMove: u(new THREE.Vector3()), uRot: u(this.rot), uWasRot: u(this.wasRot), uTan: u(this.tan), uWasTan: u(this.wasTan), uTexel: u(new THREE.Vector2()), uKeep: u(0) });
    const lay = raw(LAY, { ...D, uTex: u(null), uFar: u(null), uSize: u(new THREE.Vector2()), uTan: u(this.tan), uGain: u(1) }); lay.transparent = true; lay.blending = THREE.CustomBlending; lay.blendSrc = THREE.OneFactor; lay.blendDst = THREE.OneMinusSrcAlphaFactor;
    const g = new THREE.PlaneGeometry(2, 2); this.quad = new THREE.Mesh(g, this.march); this.quad.frustumCulled = false; this.scene.add(this.quad); this.scene.matrixWorldAutoUpdate = false;
    this.mesh = new THREE.Mesh(g, lay); this.mesh.frustumCulled = false; this.mesh.renderOrder = -90; this.mesh.visible = false; this.mesh.onBeforeRender = () => this.paint();
  }
  /** Asks for its programs, and says when they are there. */
  async ready(): Promise<void> { const r = this.world.renderer, was = r.getRenderTarget(); this.size(); for (const [m, t] of [[this.march, this.now], [this.blend, this.a]] as const) { this.quad.material = m; r.setRenderTarget(t); const p = r.compileAsync(this.scene, this.cam); r.setRenderTarget(was); await p; } }
  show() { this.world.fx.add(this.mesh); this.mesh.visible = true; }
  set seen(on: boolean) { this.mesh.visible = on; }
  private size() {
    const P = this.world.pipe.size, w = Math.max(8, Math.round(P.x * this.look.share)), h = Math.max(8, Math.round(P.y * this.look.share)); if (this.now && w === this.w && h === this.h) return; this.w = w; this.h = h; this.drop();
    const make = () => { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, count: 2, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); return t; }; this.now = make(); this.a = make(); this.b = make(); this.fresh = true;
  }
  private drop() { this.now?.dispose(); this.a?.dispose(); this.b?.dispose(); }
  /** Lines up with where the camera is. Call after it has been placed: this is, from the group that draws it. */
  private paint() {
    const w = this.world, r = w.renderer, was = r.getRenderTarget(), C = w.camera, U = this.march.uniforms, B = this.blend.uniforms, L = this.mesh.material.uniforms; this.size();
    this.wasEye.copy(this.eye); this.wasRot.copy(this.rot); this.wasTan.copy(this.tan);
    this.eye.copy(this.rel.copy(w.camPos).sub(this.at).applyQuaternion(this.turn).multiplyScalar(0.001)); this.q.copy(this.turn).multiply(C.quaternion); this.rot.setFromMatrix4(this.m4.makeRotationFromQuaternion(this.q)); this.tan.set(C.projectionMatrixInverse.elements[0]!, C.projectionMatrixInverse.elements[5]!);
    U.uFrame!.value = this.frame = (this.frame + 1) % 1024; U.uTime!.value = w.time % 36000; U.uCalm!.value = this.calm; U.uFl!.value = this.lit; let now = 0;
    const A = U.uFlA!.value as THREE.Vector4[], E = U.uFlB!.value as THREE.Vector4[], K = U.uFlC!.value as THREE.Vector3[]; for (let i = 0; i < this.lit; i++) { const f = this.flashes[i]!; A[i]!.set(f.a.x, f.a.y, f.a.z, f.reach); E[i]!.set(f.b.x, f.b.y, f.b.z, 0); K[i]!.set(f.r, f.g, f.bl); now += f.r + f.g + f.bl; }
    // While lightning is about, what was there a moment ago is no guide.
    const change = Math.abs(now - this.hot) / (1 + now + this.hot); this.hot = now; const jump = this.wasEye.distanceTo(this.eye) > 9;
    B.uKeep!.value = this.fresh || jump ? 0 : clamp(0.9 - change * 0.8, 0.3, 0.9); (B.uMove!.value as THREE.Vector3).copy(this.eye).sub(this.wasEye); B.uNow!.value = this.now.textures[0]; B.uNowFar!.value = this.now.textures[1]; B.uWas!.value = this.a.textures[0]; B.uWasFar!.value = this.a.textures[1]; (B.uTexel!.value as THREE.Vector2).set(1 / this.w, 1 / this.h);
    this.quad.material = this.march; r.setRenderTarget(this.now); r.render(this.scene, this.cam); this.quad.material = this.blend; r.setRenderTarget(this.b); r.render(this.scene, this.cam); const t = this.a; this.a = this.b; this.b = t; this.fresh = false; r.setRenderTarget(was);
    L.uTex!.value = this.a.textures[0]; L.uFar!.value = this.a.textures[1]; (L.uSize!.value as THREE.Vector2).set(this.w, this.h); L.uGain!.value = this.gain;
  }
  /** How far the way through the wall stands open. */
  door() { const { a, b, r } = this.shape.door, k = this.shape.ajar; (this.sky.uDoorA!.value as THREE.Vector4).set(a.x, a.y, a.z, r * k); (this.sky.uDoorB!.value as THREE.Vector4).set(b.x, b.y, b.z, 0); }
  dispose() { this.mesh.removeFromParent(); this.drop(); this.field.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.march.dispose(); this.blend.dispose(); }
}
/** The grid as the card wants it, a slice at a time. */
export function* pack(s: Shape, out: Uint16Array): Generator<void> { const h = THREE.DataUtils.toHalfFloat; for (let i = 0, o = 0; i < s.s.length; i++) { out[o++] = h(clamp(s.s[i]!, -900, 900)); out[o++] = h(Math.sqrt(s.sun[i]!)); out[o++] = h(clamp(s.open[i]!, 0, 1)); out[o++] = h(s.murk[i]!); if (i % 24000 === 23999) yield; } }
