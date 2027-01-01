import * as THREE from 'three';
import type { LitUniforms } from '../lit';
import { openMaterial } from '../openkit';
import type { HullUniforms } from '../stationkit';

/** What a town by the sea is made of, besides what `K` in stationkit.ts has. Texture coordinates are metres. */
export const M = { brick: 20, plank: 21, tile: 22, cobble: 23, plaster: 24, thatch: 25, block: 26, turf: 27, nacre: 28, strake: 29, board: 30, net: 31, stripe: 32 } as const;

const SKINS = /* glsl */ `
  } else if (gKind > 19.5) {
    float fineK = clamp(1.0 - px / 0.05, 0.0, 1.0), midK = clamp(1.0 - px / 0.16, 0.0, 1.0);
    if (gKind < 20.5) { // brick, running bond
      float row = floor(p.y / 0.15), x = p.x / 0.44 + fract(row * 0.5) + h21(vec2(row, sd)) * 0.06; vec2 f = vec2(fract(x), fract(p.y / 0.15)), e = min(f, 1.0 - f) * vec2(0.44, 0.15); float m = (1.0 - smoothstep(0.008, 0.014 + px, min(e.x, e.y))) * midK, h = h21(vec2(floor(x), row));
      base *= (0.7 + 0.5 * mix(0.5, h, midK)) * (0.72 + 0.5 * grime) * (0.85 + 0.3 * run); if (h > 0.93) base *= mix(1.0, 0.55, midK); base = mix(base, vec3(0.27, 0.25, 0.22) * (0.7 + 0.4 * d2.r), m * 0.8); gRough = 0.86; gTilt = (vec2(h, h21(vec2(row, h * 9.0))) - 0.5) * 0.16 * midK;
    } else if (gKind < 21.5 || (gKind > 28.5 && gKind < 30.5)) { // boards: lying, a hull's strakes, and standing
      vec2 q = gKind > 29.5 ? p.yx : p; float wide = gKind > 28.5 && gKind < 29.5 ? 0.26 : 0.21, row = floor(q.y / wide), h = h21(vec2(row, sd * 37.0)), x = q.x / 3.1 + h * 5.0, h2 = h21(vec2(floor(x), row + sd * 11.0)); float fy = fract(q.y / wide), gap = (1.0 - smoothstep(0.012, 0.02 + px, min(fy, 1.0 - fy) * wide)) * midK, butt = (1.0 - smoothstep(0.006, 0.01 + px, min(fract(x), 1.0 - fract(x)) * 3.1)) * midK;
      float grain = texture2D(uDetail, vec2(q.x / 2.3, q.y / 0.19) + h2).r, tone = 0.72 + 0.5 * mix(0.5, h2, midK); vec3 bare = vec3(0.2, 0.19, 0.17) * (0.6 + 0.9 * grain); float peel = smoothstep(0.56, 0.68, d2.r * 0.6 + grain * 0.4 + 0.04);
      base = mix(base * (0.72 + 0.55 * grain), bare, peel * 0.55) * tone * (0.75 + 0.45 * grime); base *= 1.0 - 0.75 * max(gap, butt); gRough = 0.8; gTilt = vec2(0.0, (fy - 0.5) * 0.3 * midK) + (d3.gb - 0.5) * 0.1 * near;
    } else if (gKind < 22.5) { // pantiles
      float row = floor(p.y / 0.36), x = p.x / 0.27, h = h21(vec2(floor(x), row + sd * 19.0)); vec2 f = vec2(fract(x), fract(p.y / 0.36)); float hump = sin(f.x * 6.2832);
      base *= (0.66 + 0.62 * mix(0.5, h, midK)) * (0.62 + 0.62 * grime) * (1.0 - 0.5 * midK * smoothstep(0.24, 0.0, f.y)) * (1.0 - 0.3 * midK * smoothstep(0.3, 1.0, -hump)); base = mix(base, vec3(0.1, 0.12, 0.05), smoothstep(0.56, 0.75, d1.r * 0.5 + d2.r * 0.5) * 0.5); gRough = 0.78; gTilt = vec2(cos(f.x * 6.2832) * 0.5, -0.14) * midK;
    } else if (gKind < 23.5) { // setts, worn round
      float row = floor(p.y / 0.17), x = p.x / 0.24 + fract(row * 0.5) + h21(vec2(row, 3.0)) * 0.4, h = h21(vec2(floor(x), row)); vec2 f = vec2(fract(x), fract(p.y / 0.17)) - 0.5; float r = max(abs(f.x) * 1.02, abs(f.y)) * 0.6 + length(f) * 0.5, joint = smoothstep(0.42, 0.53, r) * midK;
      base *= (0.68 + 0.55 * mix(0.5, h, midK)) * (0.5 + 0.95 * grime) * (1.0 - 0.62 * joint); float pud = smoothstep(0.58, 0.66, d1.r * 0.7 + d2.r * 0.3); base *= 1.0 - 0.35 * pud; gRough = mix(0.72, 0.16, pud * (1.0 - joint)); gTilt = f * 0.7 * midK * (1.0 - pud);
    } else if (gKind < 24.5) { // limewash
      float crack = smoothstep(0.02, 0.0, abs(d1.g - 0.5)) * 0.25 * near; base *= (0.84 + 0.22 * d2.r) * (0.86 + 0.26 * run) * (1.0 - crack); base = mix(base, base * vec3(0.72, 0.63, 0.5), smoothstep(0.6, 0.72, d1.r * 0.6 + d2.r * 0.4) * 0.7); gRough = 0.9; gTilt = (d3.gb - 0.5) * 0.14 * near;
    } else if (gKind < 25.5) { // thatch
      float s = texture2D(uDetail, vec2(p.x / 0.42, p.y / 5.0) + sd).r, c = fract(p.y / 0.85 + 0.25 * texture2D(uDetail, vec2(p.x / 3.0, 0.3)).r); base *= (0.45 + 1.0 * s) * (0.65 + 0.6 * grime) * (1.0 - 0.45 * smoothstep(0.18, 0.0, c) * midK); gRough = 0.95; gTilt = vec2((s - 0.45) * 0.9, 0.0) * midK;
    } else if (gKind < 26.5) { // dressed stone
      vec4 a = plates(p, vec2(1.25, 0.52), 0.014, sd, px); base *= (0.74 + 0.42 * a.y) * (0.58 + 0.76 * grime) * (0.84 + 0.3 * run) * (1.0 - 0.55 * a.x); gRough = 0.84; gTilt = a.zw * 0.12 * midK + (d3.gb - 0.5) * 0.2 * near;
    } else if (gKind < 27.5) { // turf
      float t = d3.r * 0.6 + d2.r * 0.4; base *= (0.35 + 1.25 * t) * (0.7 + 0.5 * grime); base = mix(base, base * vec3(1.7, 1.25, 0.6), smoothstep(0.52, 0.66, d2.g)); if (h21(floor(p / 0.11)) > 0.992 && midK > 0.3) base = mix(base, vec3(0.6, 0.55, 0.3), midK); gRough = 0.96; gTilt = (d3.gb - 0.5) * 0.9 * near;
    } else if (gKind > 31.5) { // awning
      float st = step(0.5, fract(p.x / 0.62)); base = mix(base, vec3(0.5, 0.47, 0.4), mix(0.5, st, clamp(1.0 - px / 0.3, 0.0, 1.0))) * (0.75 + 0.35 * d2.r); gRough = 0.9;
    } else if (gKind > 30.5) { // net: only the twine
      vec2 q = vec2(p.x + p.y, p.x - p.y) / 0.17, e = abs(fract(q) - 0.5) * 0.17; if (0.085 - max(e.x, e.y) > max(0.0065, px * 0.42)) discard; base *= 0.7 + 0.6 * d3.r; gRough = 0.95;
    } else { // shell
      float w = sin(p.y * 9.0 + 2.5 * d1.r) * 0.5 + 0.5, lus = d1.g + 0.25 * sin(p.y * 1.3 + p.x * 0.2); base *= (0.72 + 0.34 * w * midK + 0.16 * (1.0 - midK)) * (0.8 + 0.3 * d2.r); base = mix(base, base * vec3(0.8, 1.02, 1.2) + vec3(0.02, 0.03, 0.05), smoothstep(0.35, 0.75, lus)); gRough = 0.3 + 0.25 * d2.r; gMetal = 0.12; gTilt = vec2(0.0, cos(p.y * 9.0) * 0.22 * midK);
    }
    // Where the sea has been, twice a day, since it was built.
    float tide = smoothstep(1.35, 0.35, vLP.y + (d2.r - 0.5) * 1.1) * uTide; base = mix(base, vec3(0.035, 0.05, 0.024) * (0.6 + d3.r), tide * 0.82); gRough = mix(gRough, 0.35, tide);
    if (uHose.w > 0.0 && vLN.y > 0.8) { float w = uHose.w * smoothstep(1.0, 0.8, length((vLP.xz - uHose.xy) / uHose.z) + (d2.r - 0.5) * 0.3); base *= 1.0 - 0.45 * w; gRough = mix(gRough, 0.12, w * 0.85); }
  } else { gEmit = texture2D(uSign, p).rgb * L`;

/** `openMaterial`, and the above. `hose` is a circle of wet stone: x, z, metres, how wet. */
export function portMaterial(lit: LitUniforms, u: HullUniforms, cover: THREE.IUniform, hose: THREE.IUniform, tide = 1): THREE.MeshStandardMaterial {
  const mat = openMaterial(lit, u, cover), base = mat.onBeforeCompile.bind(mat), t = { value: tide };
  mat.onBeforeCompile = (s, r) => {
    base(s, r); s.uniforms.uHose = hose; s.uniforms.uTide = t; const at = '} else { gEmit = texture2D(uSign, p).rgb * L';
    if (!s.fragmentShader.includes(at)) throw new Error('the hull material has changed: see harbour-mat.ts');
    s.fragmentShader = s.fragmentShader.replace('varying vec4 vTorn;', 'varying vec4 vTorn; uniform vec4 uHose; uniform float uTide;').replace(at, SKINS);
  };
  mat.customProgramCacheKey = () => 'port-skins';
  return mat;
}
