import { DEPTH_GLSL } from './shaders/common';

// Skin shared by the older residents: titans, jellies and the ones that live in holes.

export const SKIN_PARS = /* glsl */ `
  uniform sampler2D uDetail; uniform vec3 uCA, uCB, uCC, uGlowC; uniform float uTime, uSkin; uniform vec4 uMark;
  varying vec3 vOP; varying vec3 vON; varying vec4 vX;
  vec4 skD(vec3 p, vec3 w) { return texture2D(uDetail, p.yz) * w.x + texture2D(uDetail, p.xz) * w.y + texture2D(uDetail, p.xy) * w.z; }
  vec4 sk1, sk2, sk3; float skEye, skGlow;`;
export const SKIN_BEGIN = /* glsl */ `
  vec3 sw = pow(abs(normalize(vON)), vec3(4.0)); sw /= sw.x + sw.y + sw.z;
  sk1 = skD(vOP * uSkin, sw); sk2 = skD(vOP * uSkin * 5.3 + 0.31, sw); sk3 = skD(vOP * uSkin * 0.27 + 0.7, sw);
  skEye = 0.0; skGlow = 0.0; vec3 sN = normalize(vON);`;

export const rot2 = 'vec2 rt(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }';

export const SKIN_NORMAL = 'normal = normalize(normal + vec3((sk1.gb - 0.5) * 0.7 + (sk2.gb - 0.5) * 0.85, 0.0) * (1.0 - skEye));';
export const SKIN_ROUGH = 'roughnessFactor = mix(0.62 + 0.25 * sk1.r, 0.08, skEye);';
// Light bounced off the ground fills the underside of anything high up; living lights fade by day.
export const SKIN_GLOW = /* glsl */ `
  {
    vec3 q = -vViewPosition - uPC, up = normalize(q); float mu = dot(up, uSunV);
    totalEmissiveRadiance += diffuseColor.rgb * sunAt(-vViewPosition) * max(mu, 0.0) * 0.075 * (0.5 - 0.5 * dot(normal, up));
    totalEmissiveRadiance += uGlowC * skGlow * mix(1.0, 0.3, smoothstep(-0.05, 0.25, mu));
  }`;

export const FX_DEPTH = /* glsl */ `uniform vec2 uRes; ${DEPTH_GLSL}
  float clearOf(float z, float soft) { return clamp((viewDepth(gl_FragCoord.xy / uRes) - z) / soft, 0.0, 1.0); }`;

