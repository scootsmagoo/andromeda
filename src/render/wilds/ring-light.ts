import * as THREE from 'three';
import { HALF, NX, NY, R, SHADES, SHADE_HALF, SHADE_R, SUN_R, near, type Baked } from '../../game/wilds/ring/plan';
import type { World } from '../world';

type V3 = THREE.Vector3;
const f = (x: number) => x.toFixed(4), a = new THREE.Vector3();
/**
 * Everything is drawn from a place on the ground somewhere under the eye, the `frame`: x along the ring, y up toward the sun, z across it. Near things are then
 * small numbers, which is all a graphics card is good at. The middle of the ring is at (0, R, 0) less where the frame is across it.
 */
export const RING_GLSL = /* glsl */ `
#define RR ${f(R)}
#define HALFW ${f(HALF)}
uniform highp sampler2D uLieA; uniform sampler2D uLieB; uniform sampler2D uDet; uniform highp sampler3D uVol;
uniform vec3 uSunF, uSunC; uniform vec4 uTurn; // which way the shades are; where the frame is round the ring; time; how much light there is at night
uniform vec4 uWave, uSurge; uniform vec3 uEye; // the sea: how high it leans, which way, how much it runs about; where from it is seen
vec2 lieAt(float dth, float z) { return vec2(uTurn.y / 6.2831853 + 0.5 + dth / 6.2831853 - 0.5, 0.5 - z / (2.0 * HALFW)); }
// As smooth as can be had for four looks.
float groundH(vec2 uv) {
  vec2 S = vec2(${f(NX)}, ${f(NY)}), p = uv * S - 0.5, i = floor(p), q = p - i, q2 = q * q, q3 = q2 * q; vec2 w0 = (1.0 - q) * (1.0 - q) * (1.0 - q) / 6.0, w1 = (3.0 * q3 - 6.0 * q2 + 4.0) / 6.0, w3 = q3 / 6.0, w2 = 1.0 - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3, h0 = (w1 / g0 - 0.5 + i) / S, h1 = (w3 / g1 + 1.5 + i) / S;
  return g0.y * (g0.x * textureLod(uLieA, vec2(h0.x, h0.y), 0.0).r + g1.x * textureLod(uLieA, vec2(h1.x, h0.y), 0.0).r) + g1.y * (g0.x * textureLod(uLieA, vec2(h0.x, h1.y), 0.0).r + g1.x * textureLod(uLieA, vec2(h1.x, h1.y), 0.0).r);
}
// The way things are here: along, up, across.
void axesAt(float dth, out vec3 al, out vec3 up) { float c = cos(dth), s = sin(dth); al = vec3(c, s, 0.0); up = vec3(-s, c, 0.0); }
vec3 placeAt(float dth, float h, float z) { float r = RR - h, s = sin(dth * 0.5); return vec3(r * sin(dth), 2.0 * r * s * s + h, z); }
float roundAt(vec3 p) { return atan(p.x, RR - p.y); }
// Which way round the shades are seen from the sun, and so whether it is day.
float dayAt(vec3 p) {
  vec2 s = vec2(RR - uSunF.y, uSunF.x), q = vec2(RR - p.y, p.x) - s; float l = max(length(q), 1.0); q /= l; float b = dot(s, q), t = -b + sqrt(max(0.0, b * b - dot(s, s) + ${f(SHADE_R * SHADE_R)})); if (l < t) return 1.0;
  vec2 e = s + q * t; float a = atan(e.y, e.x) - uTurn.x, st = 6.2831853 / ${f(SHADES)}, k = abs(a - st * floor(a / st + 0.5)); return smoothstep(${f(SHADE_HALF - 0.075)}, ${f(SHADE_HALF + 0.095)}, k);
}
// Sunlight as it gets here: less the further off, and red where only the edge of the sun shows.
vec3 sunHere(vec3 p, float day) { vec3 d = uSunF - p; return uSunC * mix(vec3(1.0, 0.36, 0.12), vec3(1.0), smoothstep(0.0, 0.62, day)) * day * min(6.0, RR * RR / max(dot(d, d), 1.0)); }
// Where it seems to come from. Straight overhead all day would leave every hill flat, so morning and evening lean, as they do elsewhere.
vec3 sunWay(vec3 p, float day, float dth) { vec3 d = normalize(uSunF - p); float c = cos(dth), s = sin(dth); return normalize(d + vec3(c, s, 0.0) * 0.72 + vec3(0.0, 0.0, 0.34)); }
// The sky by day, and at night all the lit land on the other side.
vec3 skyHere(float day, float up) { return mix(vec3(0.11, 0.155, 0.25) * uTurn.w, vec3(0.62, 0.86, 1.28) * uSunC.g * 0.09, day) * (0.62 + 0.38 * up); }
float hash21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;
export const LOG_V = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', LOG_F = '#include <common>\n#include <logdepthbuf_pars_fragment>\n';

/** What everything drawn there has in common, and where the frame is just now. */
export class RingLight {
  /** Where the sun is, ring axes: nought is where it ought to be. */ readonly sun = new THREE.Vector3();
  turn = 0; /** Which way round the frame is, and turning ring axes into it. */ th0 = 0; readonly toFrame = new THREE.Matrix4(); readonly frame = new THREE.Matrix4();
  readonly u: Record<string, THREE.IUniform>; readonly a: THREE.DataTexture; readonly b: THREE.DataTexture; readonly eye = new THREE.Vector3();
  constructor(world: World, k: Baked) {
    this.a = new THREE.DataTexture(k.a, NX, NY, THREE.RGBAFormat, THREE.HalfFloatType); this.b = new THREE.DataTexture(k.b, NX, NY, THREE.RGBAFormat); for (const t of [this.a, this.b]) { t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = world.lean < 1 ? 2 : 8; t.needsUpdate = true; }
    this.u = { uLieA: { value: this.a }, uLieB: { value: this.b }, uDet: { value: world.tex.detail }, uVol: { value: world.tex.volume }, uSunF: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color(13.2, 12.3, 10.8) }, uTurn: { value: new THREE.Vector4(0, 0, 0, 1) }, uWave: { value: new THREE.Vector4() }, /** One great wave on its way along the river: where round the ring, how high, how long in radians. */ uSurge: { value: new THREE.Vector4(0, 0, 0.01, 0) }, uEye: { value: this.eye }, uNil: { value: 0 } };
  }
  /** Once a frame. `cam` in ring axes. */
  update(cam: V3, time: number) {
    // In steps that the patterns on the ground repeat by, so that nothing slides.
    const step = 4096 / R; this.th0 = near(Math.round(Math.atan2(cam.z, cam.x) / step) * step); const c = Math.cos(this.th0), s = Math.sin(this.th0);
    this.frame.set(-s, -c, 0, R * c, 0, 0, -1, 0, c, -s, 0, R * s, 0, 0, 0, 1); this.toFrame.copy(this.frame).invert();
    this.eye.copy(cam).applyMatrix4(this.toFrame); (this.u.uSunF!.value as V3).copy(this.sun).applyMatrix4(this.toFrame); (this.u.uTurn!.value as THREE.Vector4).set(near(this.turn - this.th0), this.th0, time % 3600, 1);
  }
  /** Ring axes to the frame's. */
  into(p: V3, out: V3) { return out.copy(p).applyMatrix4(this.toFrame); }
  /** How bright the sun is somewhere, ring axes: its colour there, by day. */
  force(p: V3) { return Math.min(6, (R * R) / Math.max(1, a.copy(this.sun).sub(p).lengthSq())); }
  dispose() { this.a.dispose(); this.b.dispose(); }
}
export { SUN_R };
