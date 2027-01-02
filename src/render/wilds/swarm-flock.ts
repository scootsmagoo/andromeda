import * as THREE from 'three';
import { DEPTH_GLSL } from '../shaders/common';
import { Floating } from '../stationkit';
import type { World } from '../world';
import { BONES } from './swarm-rig';
import type { Stand } from './swarm-sculpt';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), W = () => new THREE.Vector4();
/** Things that can happen to it at once: something drawing it in, or a blow going out through it. */
export const EVENTS = 8;
/** How many of them there are, by how good the machine is. */
export const MANY = { least: 14_400, low: 32_400, medium: 102_400, high: 129_600 } as const;

const MATHS = /* glsl */ `
  float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  uniform mat4 uBone[${BONES}]; uniform mat4 uRoot; uniform float uUnit;
  void bones(float code, out mat4 M) { float c = floor(code + 0.0005), a = floor(c / 32.0), b = c - a * 32.0, k = clamp((code - c) / 0.98, 0.0, 1.0); int i = int(clamp(a, 0.0, ${BONES - 1}.0)), j = int(clamp(b, 0.0, ${BONES - 1}.0)); M = uBone[i] * k + uBone[j] * (1.0 - k); }
`;
/** The same for the card that moves them: already put where the figure is, three rows to a bone, and how it all lay a moment ago. */
const ROWS = /* glsl */ `
  float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  uniform vec4 uRow[${BONES * 3}], uWas[${BONES * 3}]; uniform float uUnit;
  vec3 by(int i, vec4 p) { return vec3(dot(uRow[i * 3], p), dot(uRow[i * 3 + 1], p), dot(uRow[i * 3 + 2], p)); }
  vec3 was(int i, vec4 p) { return vec3(dot(uWas[i * 3], p), dot(uWas[i * 3 + 1], p), dot(uWas[i * 3 + 2], p)); }
`;
const STEP = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
layout(location = 0) out vec4 oP; layout(location = 1) out vec4 oV;
uniform sampler2D uP, uV, uA; uniform vec2 uWide; uniform float uDt, uRate, uT, uForm, uShare, uStiff, uTop, uCrowd, uFresh, uSpread, uLoose, uPart, uAlong, uHeal, uCourt, uQuick; uniform vec3 uMove, uDrift, uShip, uShipV, uMid, uBody; uniform vec4 uEvt[${EVENTS}], uKind[${EVENTS}]; uniform vec4 uTwist;
${ROWS}
// A ball of smoke, folded over and over: every fold is a slow wave through all of them at once, so that neighbours stay neighbours.
vec3 cloud(vec3 s, float t) {
  vec3 p = s * vec3(1.0, 0.66, 0.7);
  p += 0.42 * sin(p.zxy * 1.7 + vec3(t * 0.23, t * 0.19 + 2.0, t * 0.17 + 4.0));
  p += 0.3 * sin(p.yzx * 2.9 + vec3(t * 0.31 + 1.0, -t * 0.27, t * 0.21 + 3.0));
  p += 0.16 * sin(p.zxy * 5.3 + vec3(-t * 0.43, t * 0.37 + 5.0, t * 0.33 + 1.0));
  // A waist that runs along it, so thin at times that it nearly comes in two.
  float w = 0.45 + 0.55 * smoothstep(-0.6, 0.7, sin(p.x * 2.1 - t * 0.29)); p.yz *= w; p.y += 0.34 * sin(p.x * 1.6 + t * 0.21); p.z += 0.3 * cos(p.x * 1.3 - t * 0.17);
  p += 0.055 * sin(p.yzx * 13.0 + t * vec3(0.9, 0.7, 0.8));
  return p;
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); float id = float(at.y) * uWide.x + float(at.x), n = uWide.x * uWide.y, along = id / n; vec4 P = texelFetch(uP, at, 0), S = texelFetch(uV, at, 0), A = texelFetch(uA, at, 0);
  float r1 = h1(id * 0.137 + 1.7), r2 = h1(id * 0.071 + 9.1), r3 = h1(id * 0.313 + 4.3), r4 = h1(id * 0.051 + 27.1);
  float z = r1 * 2.0 - 1.0, an = r2 * 6.2832, q = sqrt(max(1.0 - z * z, 0.0)), rad = pow(r3, 0.42); vec3 seed = vec3(q * cos(an), z, q * sin(an)) * rad;
  // A good half of them fly in sheets, which is what makes the folds show.
  float leaf = h1(id * 0.191 + 3.3); if (leaf < 0.62) seed.y = (floor(leaf * 4.84) - 1.0) * 0.42 + seed.y * 0.07;
  vec3 free = uMid + cloud(seed, uT) * uBody; float in0 = step(r4, uShare), turn = along * 0.55 + r2 * 0.12, k = in0 * smoothstep(turn, turn + 0.33, uForm);
  vec3 goal = free, own = uDrift; float stiff = 0.85;
  // Some of them leave the rest to keep the ship company: a long loose cloud round it, going its way.
  float court = smoothstep(1.0 - 0.17 * uCourt - 0.01, 1.0 - 0.17 * uCourt, r4) * step(0.001, uCourt) * (1.0 - step(0.01, k)); if (court > 0.0) { float sp0 = length(uShipV); vec3 w = sp0 > 1.0 ? uShipV / sp0 : vec3(0.0, 0.0, 1.0), c = normalize(seed + vec3(1e-3)) * (170.0 + 1500.0 * r3 * r3); c += w * dot(c, w) * 0.9 + 60.0 * sin(vec3(uT * 1.1 + r1 * 50.0, uT * 0.9 + r2 * 50.0, uT * 1.3 + r3 * 50.0)) + w * sp0 * 0.25; goal = mix(goal, uShip + c, court); own = mix(own, uShipV, court); stiff = mix(stiff, 1.1, court); }
  if (k > 0.0) { float bc = floor(A.w + 0.0005), ba = floor(bc / 32.0), bk = clamp((A.w - bc) / 0.98, 0.0, 1.0); int bi = int(clamp(ba, 0.0, ${BONES - 1}.0)), bj = int(clamp(bc - ba * 32.0, 0.0, ${BONES - 1}.0)); vec4 rest = vec4(A.xyz, 1.0); vec3 f = by(bi, rest) * bk + by(bj, rest) * (1.0 - bk), go = (f - was(bi, rest) * bk - was(bj, rest) * (1.0 - bk)) * uRate; go *= min(1.0, 9000.0 / max(length(go), 1.0)); float stray = step(r1, uLoose); vec3 off = (vec3(r2, r3, h1(id * 0.77)) - 0.5); f += off * uUnit * (0.02 + stray * 0.9 * r3) + stray * uUnit * 0.3 * sin(vec3(uT * 0.7 + r2 * 40.0, uT * 0.9 + r3 * 40.0, uT * 0.8 + r1 * 40.0)); goal = mix(free, f, k); own = mix(uDrift, go * 0.94, k); stiff = mix(0.85, uStiff, k); }
  vec3 x = P.xyz - uMove, v = S.xyz; float charge = P.w;
  if (uFresh > 0.5) { x = goal; v = own; charge = 1.0; }
  vec3 to = goal - x; float d = length(to); stiff *= mix(0.12, 1.0, charge); vec3 want = to * min(stiff, uTop / max(d, 1.0));
  // On the way from one thing to another they do not go straight.
  float astray = smoothstep(uUnit * 0.15, uUnit * 2.5, d); vec3 e = x / (uUnit * 2.2); want += astray * min(d * 0.5, uTop * 0.42) * cross(normalize(to + vec3(1e-3)), vec3(sin(e.y * 2.1 + uT * 0.6) + cos(e.z * 1.3), sin(e.z * 1.9 - uT * 0.5) + cos(e.x * 1.5), sin(e.x * 1.7 + uT * 0.4) + cos(e.y * 1.2))) * 0.62;
  want += own * charge; v += (want - v) * (1.0 - exp(-uDt * mix(1.0, uQuick, charge)));
  for (int i = 0; i < ${EVENTS}; i++) { vec4 c = uEvt[i], g = uKind[i]; if (c.w <= 0.0) continue; vec3 o = c.xyz - x; float l = length(o); if (l > c.w) continue; o /= max(l, 1.0);
    if (g.x < 1.5) { float f = 1.0 - l / c.w; v += o * g.y * f * f * uDt * (0.3 + r1); v += cross(o, vec3(0.3, 0.9, 0.2)) * g.y * f * 0.5 * uDt; charge -= uDt * f * g.z; if (l < g.w) { x -= o * c.w * (0.8 + r2); charge = 0.0; } }
    else { float f = smoothstep(g.w, 0.0, abs(l - g.z)); v -= o * g.y * f * uDt * (0.4 + r1); charge = min(charge, 1.0 - f * 0.97); } }
  // They make way for the ship, and those nearest go along with it.
  vec3 o = x - uShip; float l = length(o); vec3 od = l > 0.01 ? o / l : vec3(0.0, 1.0, 0.0); float sp = length(uShipV); vec3 sd = sp > 1.0 ? uShipV / sp : vec3(0.0); 
  float near = exp(-l * l / (uCrowd * uCrowd)) * uAlong * step(r2, 0.62); v += (uShipV * (0.86 + 0.2 * r3) + cross(sd, od) * 34.0 - v) * near * (1.0 - exp(-uDt * 5.0));
  float ahead = dot(o, sd), side = length(o - sd * ahead); vec3 out1 = side > 0.01 ? (o - sd * ahead) / side : od; float room = smoothstep(uPart * 3.0, uPart, side) * smoothstep(-uPart * 2.0, 0.0, ahead) * smoothstep(uPart * 3.0 + sp * 0.9, uPart, ahead); v += out1 * room * (60.0 + sp * 0.35) * min(uDt * 6.0, 1.0);
  x += v * uDt; o = x - uShip - uShipV * uDt; l = length(o); if (l < uPart) x += (l > 0.01 ? o / l : od) * (uPart - l) * (0.35 + 0.65 * r3);
  charge = clamp(charge + uDt * uHeal * (0.5 + r4), 0.0, 1.0); float there = k * (1.0 - smoothstep(uUnit * 0.1, uUnit * 0.9, d));
  if (!(dot(x, x) < 1e14)) { x = goal; v = vec3(0.0); }
  oP = vec4(x, charge); oV = vec4(v, there);
}`;
const DRAW = /* glsl */ `
precision highp sampler2D; precision highp int;
uniform sampler2D uP, uV, uA, uB; uniform vec2 uWide, uRes; uniform float uT, uSize, uLamp, uThick, uGlow, uSolid, uPale, uGlee, uSoft, uFat; uniform vec2 uNear; uniform float uClear; uniform vec3 uSun, uBright; attribute float aEnd; varying vec4 vC; varying float vW; varying vec2 vQ; varying vec2 vN;
${MATHS}
void main() {
  int id = gl_InstanceID, w = int(uWide.x); ivec2 at = ivec2(id % w, id / w); vec4 P = texelFetch(uP, at, 0), S = texelFetch(uV, at, 0); float r1 = h1(float(id) * 0.137 + 1.7), r2 = h1(float(id) * 0.071 + 9.1), r3 = h1(float(id) * 0.313 + 4.3), there = S.w;
  vec3 c = (modelViewMatrix * vec4(P.xyz, 1.0)).xyz; float far = length(c); if (c.z > -1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  mat3 R = mat3(modelViewMatrix); float sp = length(S.xyz); vec3 fwd = sp > 0.5 ? S.xyz / sp : vec3(0.0, 0.0, 1.0), n = normalize(sin(P.xyz * 0.00023 + vec3(0.3, 1.7, 3.1) + uT * 0.11) + vec3(0.01, 0.6, 0.02)); float tint = 0.0; vec4 B = vec4(0.0);
  if (there > 0.01) { vec4 A = texelFetch(uA, at, 0); B = texelFetch(uB, at, 0); mat4 M; bones(A.w, M); vec3 m = mat3(uRoot) * (mat3(M) * B.xyz); float l = length(m); m = l > 1e-9 ? m / l : vec3(0.0, 1.0, 0.0); n = normalize(mix(n, m, there) + vec3(1e-4)); tint = floor(B.w + 0.5); vec3 lie = cross(n, vec3(0.31, 0.9, 0.3)); fwd = normalize(mix(fwd, normalize(lie + vec3(1e-4)), there * 0.93) + vec3(1e-4)); }
  // Waves of turning run through them, the way they do through starlings.
  float wave = sin(dot(P.xyz, vec3(0.00061, 0.00038, 0.00052)) - uT * 1.9 + 1.6 * sin(P.y * 0.00021 + uT * 0.3)), roll = (r1 - 0.5) * mix(1.6, 0.5, there) + wave * mix(1.1, 0.28, there) + sin(uT * (1.5 + 3.0 * r2) + r3 * 60.0) * 0.3;
  vec3 side = cross(fwd, n); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0); vec3 top = cross(side, fwd), nn = normalize(top * cos(roll) + side * sin(roll)), ss = cross(fwd, nn);
  // Shape first, sparkle after.
  vec3 eye = -c / far, N = R * n, F = R * nn, L = uSun; vec3 key = normalize(L * 0.45 + vec3(-0.62, 0.66, 0.42)); float face = dot(N, eye), lam = max(dot(N, key), 0.0), soft = 0.5 + 0.5 * dot(N, key), deep = length((modelViewMatrix * vec4(uRoot[3].xyz, 1.0)).xyz); vec3 H = normalize(L + eye + vec3(1e-4)); float g1 = max(dot(F, H), 0.0), g2 = max(-dot(F, H), 0.0), g = max(g1, g2), glint = pow(max(g, 1e-3), 42.0);
  float flash = there * 0.0 + smoothstep(0.55, 1.0, wave) * (1.0 - there);
  vec3 gold = mix(vec3(1.0, 0.62, 0.17), vec3(1.0, 0.76, 0.36), r2); if (tint == 1.0) gold = vec3(1.0, 0.85, 0.55); else if (tint == 2.0) gold = vec3(1.0, 0.3, 0.07); else if (tint == 3.0) gold = vec3(0.34, 0.15, 0.07); else if (tint == 4.0) gold = vec3(0.82, 0.86, 0.95); else if (tint == 6.0) gold = vec3(1.0, 0.33, 0.24); gold = mix(vec3(1.0, 0.66, 0.24), gold, smoothstep(0.3, 0.9, there)); gold = mix(gold, vec3(1.0, 0.9, 0.7), uPale);
  float rim = pow(clamp(1.0 - abs(face), 0.0, 1.0), 3.0); vec3 col = gold * mix(0.2 + 0.42 * soft, 0.1 + 1.4 * lam * lam + 0.45 * lam + (0.14 + uSoft) * soft, there) + vec3(1.0, 0.5, 0.16) * rim * 0.5 * there + mix(gold, vec3(1.0), 0.45) * (glint * mix(5.5, 5.0, there) + there * step(0.955, r1) * 3.4 * pow(0.5 + 0.5 * sin(uT * (2.0 + 5.0 * r2) + r3 * 60.0), 9.0)) + gold * flash * 0.5; col *= uBright;
  float em = 0.0; if (tint == 1.0) em = 2.6; else if (tint == 5.0) em = step(r3, uLamp) * (0.65 + 0.5 * r1) * 2.1; else if (tint == 2.0) em = 0.35; col = mix(col, gold * (tint == 5.0 ? vec3(1.0, 0.95, 0.8) : vec3(1.0)) * em + col * 0.5, there * step(0.01, em)); if (tint == 5.0) col *= mix(1.0, mix(0.35, 1.0, step(r3, uLamp)), there);
  // What is further round the back of it is dimmer, so that one thing stands in front of another.
  col *= mix(1.0, mix(1.25, 0.45, smoothstep(-uUnit * 3.5, uUnit * 5.0, far - deep)), there * step(deep, uUnit * 40.0));
  col += gold * uGlow * (0.5 + r1); col += vec3(1.0, 0.7, 0.3) * uGlee * smoothstep(0.93, 1.0, sin(uT * (3.0 + r1 * 4.0) + r2 * 60.0)) * 2.0;
  float charge = P.w; col = mix(vec3(0.035, 0.03, 0.045) * uBright + vec3(0.2, 0.03, 0.01) * step(0.86, fract(r1 * 7.0 + uT * (1.0 + r2))), col, smoothstep(0.15, 0.95, charge));
  // Those round the back of a figure are not seen, unless one is right in among them.
  float back = tint == 1.0 ? 1.0 : mix(1.0, smoothstep(-0.12, 0.1, face), there * uSolid * smoothstep(900.0, 2600.0, far)); 
  float pix = 2.0 * far / (projectionMatrix[1][1] * uRes.y), size = uSize * (0.55 + 0.75 * r3 * r3) * mix(1.0, clamp(uUnit * 0.0021, 0.7, 2.4), there) * uFat, wide = size * mix(0.26, 0.46, there), W = max(wide, 0.62 * pix), Ln = max(size, 0.85 * pix); float cover = clamp((wide * size) / (W * Ln), 0.0, 1.0); cover = min(1.0, pow(max(cover, 1e-5), mix(0.42, 0.34, there)) * uThick);
  float fade = smoothstep(uNear.x, uNear.y, far) * back * mix(1.0, smoothstep(0.1, 0.34, length(c.xy) / -c.z), uClear); if (fade < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float beat = sin(uT * (9.0 + 5.0 * r1) + r2 * 50.0) * 0.35; vec3 o = fwd * position.y * Ln + (ss * position.x + nn * abs(position.x) * (0.45 + beat)) * W; vec3 v = c + R * o; float tail = 1.0 - 0.45 * step(position.y, -0.1); float half1 = 1.0 + 0.55 * sign(position.x) * dot(R * ss, L) * (1.0 - there * 0.6);
  vC = vec4(col * half1 * tail * cover * fade, cover * fade); vW = -c.z; vQ = position.xy; vN = vec2(smoothstep(900.0, 250.0, far), step(0.97, r1)); gl_Position = projectionMatrix * vec4(v, 1.0);
}`;
const PAINT = /* glsl */ `precision highp float; varying vec4 vC; varying float vW; varying vec2 vQ, vN; uniform vec2 uRes; ${DEPTH_GLSL} void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vW) discard;
  // Near to, each is a little machine: a bright spine, dark joints in the wings, and a spark at the tail.
  float x = abs(vQ.x), y = vQ.y, spine = smoothstep(0.1, 0.0, x), rib = smoothstep(0.06, 0.0, abs(fract(x * 3.0 + y * 0.9) - 0.5) - 0.02), tail = exp(-dot(vQ - vec2(0.0, -0.55), vQ - vec2(0.0, -0.55)) * 60.0); vec3 c = vC.rgb * (0.62 + 0.75 * smoothstep(-0.7, 0.9, y)) * (1.0 - 0.45 * rib) + vC.rgb * spine * 1.1 + vC.a * vec3(1.0, 0.55, 0.18) * tail * 3.0; gl_FragColor = vec4(mix(vC.rgb, c, vN.x), vC.a); }`;
/** The glow of the crowd: some of them carry a soft light as big as a hill, very faint. In a figure the same ones carry a little dark, so that the sky does not show through it. */
const HAZE = /* glsl */ `
precision highp sampler2D; precision highp int; uniform sampler2D uP, uV; uniform vec2 uWide, uRes; uniform float uHaze, uPuff, uUnit, uThin; uniform int uSkip; varying vec2 vQ; varying vec4 vC; varying float vW;
void main() { int id = gl_InstanceID * uSkip + 7, w = int(uWide.x); ivec2 at = ivec2(id % w, id / w); vec4 P = texelFetch(uP, at, 0), S = texelFetch(uV, at, 0); vec4 v = modelViewMatrix * vec4(P.xyz, 1.0); float few = step(float(gl_InstanceID % 5), 0.5), k = smoothstep(0.3, 0.9, S.w), d = length(v.xyz), s = mix(uPuff, uUnit * 0.3 * uThin, k); vQ = position.xy; vec4 glow = vec4(vec3(1.0, 0.45, 0.12) * uHaze * P.w * few, 0.0), body = vec4(vec3(0.085, 0.042, 0.011), 0.42); vC = mix(glow, body, k) * smoothstep(s * 0.8, s * 4.0, d); vW = -v.z; v.xy += position.xy * s; gl_Position = v.z > -1.0 || vC.r < 1e-5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v; }`;
const HAZE_F = /* glsl */ `precision highp float; varying vec2 vQ; varying vec4 vC; varying float vW; uniform vec2 uRes; ${DEPTH_GLSL} void main() { float r = dot(vQ, vQ); if (r > 1.0 || viewDepth(gl_FragCoord.xy / uRes) < vW) discard; float k = (1.0 - r) * (1.0 - r); gl_FragColor = vC * k; }`;

export interface Event { at: V3; /** Metres. */ reach: number; /** 1 draws them in and 2 throws them off. */ kind: 0 | 1 | 2; push: number; /** Drawing in: how fast it drains them. Throwing off: how far out the blow has got. */ x: number; /** Drawing in: how near is swallowed. Throwing off: how thick the blow is. */ y: number }

/** Very many small machines. Where each is and how fast it is going lives on the graphics card and never comes back from there. */
export class Flock {
  readonly side: number; readonly many: number; readonly at = V(); private targets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]; private now = 0; private scene = new THREE.Scene(); private cam = new THREE.Camera(); private stepM: THREE.ShaderMaterial; private drawM: THREE.ShaderMaterial; private hazeM: THREE.ShaderMaterial; private bin: { dispose(): void }[] = []; private hold: Floating; private none: [THREE.DataTexture, THREE.DataTexture]; private haze: THREE.Mesh; readonly mesh: THREE.Mesh; private there = false;
  readonly u; readonly events: Event[] = Array.from({ length: EVENTS }, () => ({ at: V(), reach: 0, kind: 0, push: 0, x: 0, y: 0 }));
  constructor(private world: World, many: number, size: number, puff: number) {
    this.side = Math.ceil(Math.sqrt(many)); this.many = this.side * this.side; const s = this.side, u = <T>(value: T) => ({ value });
    this.u = { uBone: u(Array.from({ length: BONES }, () => new THREE.Matrix4())), uRoot: u(new THREE.Matrix4()), uUnit: u(1000), uP: u<THREE.Texture | null>(null), uV: u<THREE.Texture | null>(null), uA: u<THREE.Texture | null>(null), uB: u<THREE.Texture | null>(null), uWide: u(new THREE.Vector2(s, s)), uDt: u(0), uT: u(0), uForm: u(0), uShare: u(1), uStiff: u(3.2), uTop: u(2600), uCrowd: u(700), uFresh: u(1), uSpread: u(1), uLoose: u(0.05), uPart: u(75), uAlong: u(0.6), uHeal: u(0.22), uCourt: u(0), uMove: u(V()), uDrift: u(V()), uShip: u(V(0, 1e8, 0)), uShipV: u(V()), uMid: u(V()), uBody: u(V(9500, 9500, 9500)), uRate: u(0), uRow: u(Array.from({ length: BONES * 3 }, W)), uWas: u(Array.from({ length: BONES * 3 }, W)), uEvt: u(Array.from({ length: EVENTS }, W)), uKind: u(Array.from({ length: EVENTS }, W)), uTwist: u(W()), uSize: u(size), uThick: u(Math.min(1.9, Math.sqrt(1e5 / many))), uLamp: u(1), uGlow: u(0), uSolid: u(1), uPale: u(0), uGlee: u(0), uSoft: u(0), uFat: u(1), uQuick: u(5.5), uClear: u(0), uNear: u(new THREE.Vector2(8, 26)), uSun: u(V(0, 1, 0)), uBright: u(new THREE.Vector3(2.1, 2.05, 1.95)), uHaze: u(0.02), uPuff: u(puff), uSkip: u(1), uThin: u(world.tier === 'least' ? 1.9 : world.tier === 'low' ? 1.5 : 1) };
    const mk = () => new THREE.WebGLRenderTarget(s, s, { count: 2, type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false }); this.targets = [mk(), mk()];
    this.stepM = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: STEP });
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const pass = new THREE.Mesh(tri, this.stepM); pass.frustumCulled = false; this.scene.add(pass);
    const blank = (w: number) => { const t = new THREE.DataTexture(new Float32Array([0, 0, 0, w]), 1, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }; this.none = [blank(0), blank(0)]; this.u.uA.value = this.none[0]; this.u.uB.value = this.none[1];
    const all = { ...this.u, ...world.pipe.depthUniforms }, over = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, side: THREE.DoubleSide } as const;
    // Two small wings and a point at either end.
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 0, -1, -0.35, 0, 0, -0.75, 0, 1, -0.35, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = this.many;
    this.drawM = new THREE.ShaderMaterial({ ...over, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: all, vertexShader: DRAW, fragmentShader: PAINT }); this.mesh = new THREE.Mesh(g, this.drawM); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
    const h = new THREE.InstancedBufferGeometry(), n = Math.min(world.tier === 'least' ? 500 : world.tier === 'low' ? 900 : 2200, this.many >> 3); h.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); h.setIndex([0, 1, 2, 0, 2, 3]); h.instanceCount = n; this.u.uSkip.value = Math.floor((this.many - 8) / n);
    this.hazeM = new THREE.ShaderMaterial({ ...over, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: all, vertexShader: HAZE, fragmentShader: HAZE_F }); this.haze = new THREE.Mesh(h, this.hazeM); this.haze.frustumCulled = false; this.haze.renderOrder = 2;
    this.hold = new Floating(world, this.at); world.fx.add(this.hold); void world.pipe.warm.ahead(this.scene, this.cam, pass, [[this.stepM, this.targets[0]]]).then(() => { this.there = true; }); this.bin.push(tri, this.stepM, g, this.drawM, h, this.hazeM, ...this.none, ...this.targets);
  }
  /** Places to stand, as something the card can read. */
  cast(s: Stand): [THREE.DataTexture, THREE.DataTexture] { const mk = (d: Float32Array) => { const t = new THREE.DataTexture(d as Float32Array<ArrayBuffer>, this.side, this.side, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; this.bin.push(t); return t; }; return [mk(s.A), mk(s.B)]; }
  /** Moves the middle of everything it is reckoned from, leaving them all where they are. */
  shift(to: V3) { this.u.uMove.value.add(to).sub(this.at); this.at.copy(to); }
  /** Everybody at once to where they ought to be. */
  fresh() { this.u.uFresh.value = 1; }
  set visible(v: boolean) { this.hold.visible = v; }
  private m = new THREE.Matrix4();
  /** Where the bones lie now, after `uBone` and `uRoot` have been set. `jump`: somewhere quite new, so that they did not get there by moving. */
  lay(dt: number, jump: boolean) { const u = this.u, R = u.uRow.value, O = u.uWas.value; if (dt <= 1e-4 && !jump) return; for (let i = 0; i < BONES; i++) { const e = this.m.multiplyMatrices(u.uRoot.value, u.uBone.value[i]!).elements; for (let j = 0; j < 3; j++) { const r = R[i * 3 + j]!; O[i * 3 + j]!.copy(r); r.set(e[j]!, e[4 + j]!, e[8 + j]!, e[12 + j]!); if (jump) O[i * 3 + j]!.copy(r); } } u.uRate.value = jump || dt <= 1e-4 ? 0 : 1 / dt; }
  step(dt: number, time: number, sun: V3) {
    const u = this.u, r = this.world.renderer; dt = Math.min(dt, 0.05); u.uT.value = time % 40000; u.uSun.value.copy(sun).transformDirection(this.world.camera.matrixWorldInverse).normalize(); if (!this.there || (dt <= 1e-4 && u.uFresh.value < 0.5)) return; if (!this.haze.parent) this.hold.add(this.haze, this.mesh);
    this.events.forEach((e, i) => { u.uEvt.value[i]!.set(e.at.x - this.at.x, e.at.y - this.at.y, e.at.z - this.at.z, e.kind ? e.reach : 0); u.uKind.value[i]!.set(e.kind, e.push, e.x, e.y); });
    const from = this.targets[this.now]!, to = this.targets[1 - this.now]!; u.uDt.value = dt; u.uP.value = from.textures[0]!; u.uV.value = from.textures[1]!;
    const was = r.getRenderTarget(), shadows = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(to); r.render(this.scene, this.cam); r.setRenderTarget(was); r.shadowMap.autoUpdate = shadows;
    this.now = 1 - this.now; u.uP.value = to.textures[0]!; u.uV.value = to.textures[1]!; u.uFresh.value = 0; u.uMove.value.set(0, 0, 0);
  }
  dispose() { this.hold.removeFromParent(); for (const b of this.bin) b.dispose(); this.bin.length = 0; }
}
