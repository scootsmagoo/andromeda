import * as THREE from 'three';
import { LIGHT_GLSL, TURN_GLSL, type Light } from './mirrors-light';

/** One skin for everything that people made, and grew, out here. The kind of each corner says what it is; the light is worked out where it falls. Kinds are those of `K` in stationkit, and these. */
export const M = { mirror: 20, gold: 21, roof: 22, glass: 23, leaf: 24, rock: 25, wall: 26, bloom: 27, seal: 28 } as const;
export type Form = 'still' | 'glass' | 'petal' | 'ship';

const VERT = (form: Form) => /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aCol, aL; varying vec4 vCol, vGlow; varying vec3 vP, vN, vT, vB, vL; varying vec2 vU; varying float vSeed, vHeat, vWas;
${TURN_GLSL}
${form === 'glass' ? 'attribute vec4 aP, aN;' : form === 'ship' ? 'attribute vec4 aP, aQ, aH; vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }' : ''}
${form === 'petal' ? /* glsl */ `attribute vec4 aLeaf; uniform float uOpen, uSway; // which way round, how long, inner or outer, seed
  // Up the middle of a petal, a bit at a time, leaning as it goes; and then out to the side of it.
  vec3 petal(vec2 q) {
    float o = clamp(uOpen * 1.25 - 0.25 * aLeaf.z - 0.0, 0.0, 1.0); o = o * o * (3.0 - 2.0 * o); float L = aLeaf.y, h = 0.0, r = 190.0 + 60.0 * aLeaf.z, v = q.y, lean = 0.0;
    for (int i = 0; i < 10; i++) { float t = (float(i) + 0.5) * 0.1 * v; lean = mix(1.0 - 2.15 * t, 0.62 + 0.36 * aLeaf.z + 0.75 * t + 0.05 * sin(uSway + aLeaf.x * 3.0) * t, o); h += cos(lean) * 0.1 * v * L; r += sin(lean) * 0.1 * v * L; }
    float w = L * 0.36 * pow(max(sin(3.14159 * pow(clamp(v, 0.0, 1.0), 0.72)), 0.0), 0.62) + 26.0 * (1.0 - v), cup = mix(0.62, 0.26, o); vec3 R = vec3(cos(aLeaf.x), 0.0, sin(aLeaf.x)), T = vec3(-R.z, 0.0, R.x), N = vec3(-R.x * cos(lean), sin(lean), -R.z * cos(lean));
    return R * r + vec3(0.0, h, 0.0) + T * q.x * w * (1.0 - 0.1 * cup) + N * (q.x * q.x * w * cup);
  }` : ''}
void main() {
  vec3 p = position, n = normal; vL = position; vU = uv; vCol = aCol; vGlow = vec4(aL.rgb * aL.rgb * 40.0, aL.w); vSeed = aL.w; vHeat = 0.0; vWas = 1.0; vT = vec3(1.0, 0.0, 0.0); vB = vec3(0.0, 1.0, 0.0);
  ${form === 'glass' ? 'float s = aP.w * 0.001; axes(aN, vT, vB); vL *= s; vSeed = fract(aN.w * 17.31 + aL.w); p = (vT * p.x + vB * p.y + aN.xyz * p.z) * s + aP.xyz; n = vT * n.x + vB * n.y + aN.xyz * n.z;' : ''}
  ${form === 'ship' ? 'vHeat = aH.x; vSeed = fract(aH.z + aL.w); p = turn(aQ, p * aP.w * vec3(1.0, 1.0, 1.0 - 0.3 * aH.y)) + aP.xyz; n = turn(aQ, n);' : ''}
  ${form === 'petal' ? 'vec3 e0 = petal(position.xy), e1 = petal(position.xy + vec2(0.02, 0.0)) - petal(position.xy - vec2(0.02, 0.0)), e2 = petal(position.xy + vec2(0.0, 0.02)) - petal(position.xy - vec2(0.0, 0.02)); vT = normalize(e1 + 1e-5); n = normalize(cross(e1, e2) + vec3(0.0, 1e-4, 0.0)); vB = cross(n, vT); vL = vec3(position.x * aLeaf.y * 0.3, position.y * aLeaf.y, 0.0); vSeed = aLeaf.w; p = e0;' : ''}
  ${form === 'still' || form === 'petal' ? 'vec4 w = uHome * vec4(p, 1.0); vN = mat3(uHome) * n; vT = mat3(uHome) * vT; vB = mat3(uHome) * vB;' : 'vec4 w = vec4(p, 1.0); vN = n;'}
  vP = w.xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  #include <logdepthbuf_vertex>
}`;
const FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec4 vCol, vGlow; varying vec3 vP, vN, vT, vB, vL; varying vec2 vU; varying float vSeed, vHeat, vWas;
${LIGHT_GLSL}
uniform float uFrost, uLit, uWake; uniform vec3 uMelt; uniform sampler2D uDetail;
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 ember(float h) { return vec3(1.0, 0.16, 0.02) * smoothstep(0.02, 0.5, h) * 2.2 + vec3(1.0, 0.55, 0.16) * smoothstep(0.35, 0.9, h) * 5.0 + vec3(1.0, 0.9, 0.75) * smoothstep(0.75, 1.3, h) * 14.0; }
vec3 hue(float s) { return clamp(abs(fract(s + vec3(0.0, 0.6667, 0.3333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
void main() {
  #include <logdepthbuf_fragment>
  int kind = int(vCol.w * 255.0 + 0.5); vec3 e = uCam - vP; float far = max(length(e), 0.1); vec3 v = e / far, n = normalize(vN), base = vCol.rgb * vCol.rgb, c, glow = vGlow.rgb * uLit; bool back = dot(n, v) < 0.0;
  if (kind == ${M.mirror} && back) { kind = ${M.gold}; base = vec3(0.78, 0.46, 0.13); }
  if (back) n = -n;
  float px = length(fwidth(vL.xy)) / 95.0, cold = 0.0;
  if (uFrost > 0.0) { float d = textureLod(uDetail, vP.xy * 0.0007 + vP.z * 0.0004, 0.0).r + 0.4 * textureLod(uDetail, vP.zy * 0.004, 0.0).r; cold = smoothstep(0.0, 0.22, uFrost * 2.7 - 1.3 - 0.7 * dot(normalize(vP - uHomeAt), uMelt) + 0.55 * (d - 0.7)); glow *= 1.0 - cold; }
  if (kind == ${M.mirror}) {
    // Six-sided tiles, no two of them set quite alike.
    vec2 q = vL.xy / 95.0, s = vec2(1.0, 1.7320508), a = mod(q, s) - s * 0.5, b = mod(q - s * 0.5, s) - s * 0.5, g = dot(a, a) < dot(b, b) ? a : b, id = q - g + vSeed * 91.0, ag = abs(g); float hx = max(dot(ag, vec2(0.5, 0.8660254)), ag.x), sharp = 1.0 - smoothstep(0.12, 0.7, px), h1 = h21(id), h2 = h21(id + 7.7), h3 = h21(id + 19.1);
    vec3 m = normalize(n + (vT * (h1 - 0.5) + vB * (h2 - 0.5)) * 0.017 * sharp + (vT * g.x + vB * g.y) * 0.006 * sharp); float w = 0.0012 + 0.011 * (1.0 - sharp);
    c = env(vP, reflect(-v, m), w) * mix(vec3(0.93, 0.92, 0.88), vec3(1.0, 0.86, 0.62), 0.25 * h3); vec3 E = lightAt(vP, n); c += E * (0.028 + 0.05 * pow(1.0 - max(dot(n, v), 0.0), 3.0));
    float seam = smoothstep(0.482 - px, 0.5, hx) * sharp; c *= 1.0 - 0.8 * seam; if (h3 > 0.984) c = mix(c, vec3(0.16, 0.1, 0.04) * E, sharp * 0.92);
  } else if (kind == ${M.glass}) {
    float f = 0.05 + 0.95 * pow(1.0 - max(dot(n, v), 0.0), 4.0); vec3 r = vec3(env(vP, refract(-v, n, 0.70), 0.03).r, env(vP, refract(-v, n, 0.66), 0.03).g, env(vP, refract(-v, n, 0.62), 0.03).b), k = beamsOn(vP, n, 1.0);
    c = r * 0.85 * vec3(0.94, 0.98, 1.0) + env(vP, reflect(-v, n), 0.004) * f * 1.3 + k * (0.16 + 0.5 * hue(fract(dot(vP, vec3(0.0007, 0.0011, 0.0005))))) + base * 0.02;
  } else {
    if (kind == ${M.rock}) { vec3 w = abs(n); float d = texture2D(uDetail, (w.x > w.y && w.x > w.z ? vL.yz : w.y > w.z ? vL.xz : vL.xy) * 0.006).r, d2 = texture2D(uDetail, (w.x > w.y && w.x > w.z ? vL.yz : w.y > w.z ? vL.xz : vL.xy) * 0.03).r; base *= 0.45 + 0.75 * d + 0.4 * (d2 - 0.5); n = normalize(n + (vec3(d, d2, fract(d * 7.0)) - 0.5) * 0.35); }
    if (kind == ${M.leaf} || kind == ${M.bloom}) { float s = fract(atan(vL.z, vL.x) * 0.15915494 + 1.0) * 7.0, k = clamp(uWake - floor(s), 0.0, 1.0), hu = floor(s) / 7.0; vec3 lit = kind == ${M.leaf} ? mix(vec3(0.05, 0.16, 0.04), hue(hu) * 0.32 + 0.03, 0.42) * (0.6 + 0.8 * vSeed) : hue(hu + 0.05 * (vSeed - 0.5)) * 0.8 + 0.08; base = mix(vec3(0.03, 0.035, 0.05), lit, k); glow += kind == ${M.bloom} ? lit * k * 0.55 : lit * k * 0.3; }
    vec3 E = lightAt(vP, n);
    if (kind == ${M.gold}) {
      // Beaten sheet: seams across it, and the whole sky in it, softly.
      vec2 g = abs(fract(vU / vec2(46.0, 46.0)) - 0.5); float pw = max(fwidth(vU.x), fwidth(vU.y)) / 46.0, seam = smoothstep(0.47 - pw, 0.5, max(g.x, g.y)) * (1.0 - smoothstep(0.1, 0.4, pw)), hh = h21(floor(vU / 46.0) + vSeed * 13.0); vec3 m = normalize(n + (vec3(hh, fract(hh * 7.1), fract(hh * 13.7)) - 0.5) * 0.1 * (1.0 - smoothstep(0.1, 0.5, pw)));
      vec3 rf = reflect(-v, m); c = base * (E * 0.75 + env(vP, rf, 0.1) * 1.35) * (1.0 - 0.55 * seam) * (0.75 + 0.5 * hh);
      // With the star behind it, light gets through at every seam, and here and there a sheet is thin enough to burn.
      float through = smoothstep(0.1, 0.8, dot(n, normalize(vP))) * uLit * (1.0 - cold); c += vec3(1.0, 0.66, 0.24) * through * (2.6 * seam + 0.16 * hh * hh + 1.1 * step(0.94, hh) * (0.7 + 0.3 * sin(hh * 900.0 + vSeed * 40.0))) ;
      c += vec3(1.0, 0.8, 0.45) * pow(max(1.0 - abs(dot(n, v)), 0.0), 4.0) * 0.5 * (1.0 - cold);
    } else {
      c = base * E; if (kind != ${M.leaf} && kind != ${M.rock}) c += env(vP, reflect(-v, n), 0.3) * 0.05;
      if (kind == ${M.wall}) { vec2 q = vU / vec2(9.0, 11.0), id = floor(q), f = fract(q); float on = step(0.42, h21(id + floor(vSeed * 255.0))), w = step(0.26, f.x) * step(f.x, 0.74) * step(0.24, f.y) * step(f.y, 0.8) * step(4.0, vU.y), pw = max(fwidth(q.x), fwidth(q.y)); w = mix(w, 0.2, smoothstep(0.3, 1.0, pw)); c *= 1.0 - 0.6 * w; glow += vec3(1.0, 0.55, 0.2) * (2.4 * w * on * uLit * (1.0 - cold)) * (0.6 + 0.8 * h21(id + 3.3)); }
      if (kind == ${M.roof}) { float s = fract(vU.y / 5.0); c *= 0.75 + 0.35 * s; }
    }
    if (cold > 0.0) { float sp = pow(max(dot(reflect(-v, n), normalize(-vP)), 0.0), 40.0); c = mix(c, (vec3(0.5, 0.66, 0.86) * E * 0.9 + vec3(0.02, 0.05, 0.09)) + sp * 0.8 + env(vP, reflect(-v, n), 0.05) * 0.12, cold * 0.93); }
  }
  if (vHeat > 0.0) { float d = textureLod(uDetail, vL.xy * 0.0031 + vL.z * 0.0017, 0.0).r, h = vHeat * (0.55 + 0.9 * d); c = c * (1.0 - 0.7 * min(vHeat, 1.0)) + ember(h); }
  gl_FragColor = vec4(min(max(c + glow, vec3(0.0)), vec3(90.0)), 1.0);
}`;
/** `own` are its own numbers: how cold it is (`uFrost`), how brightly its lamps burn (`uLit`), how much has woken (`uWake`). `home` is where the thing stands among the mirrors. */
export function skin(light: Light, detail: THREE.Texture, form: Form, own: Record<string, THREE.IUniform> = {}, home = new THREE.Matrix4()): THREE.ShaderMaterial {
  const at = new THREE.Vector3().setFromMatrixPosition(home), pars = 'uniform mat4 uHome;', m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...light.u, uDetail: { value: detail }, uHome: { value: home }, uHomeAt: { value: at }, uFrost: { value: 0 }, uLit: { value: 1 }, uWake: { value: 0 }, uMelt: { value: new THREE.Vector3(0, 1, 0) }, uOpen: { value: 0 }, uSway: { value: 0 }, ...own }, vertexShader: `${pars}\n${VERT(form)}`, fragmentShader: FRAG.replace('uniform vec3 uMelt;', 'uniform vec3 uMelt, uHomeAt;') });
  return m;
}
