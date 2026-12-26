import type * as THREE from 'three';
import { cabinMaterial } from './prize-look';
import type { HullUniforms } from './stationkit';
import type { World } from './world';

/** Surfaces nobody puts in a ship they mean to sell: wood, wool, patchwork and paper. Numbered on from the station kit's own. */
export const H = { wood: 17, cloth: 18, quilt: 19, knit: 20, rug: 21, print: 22, boards: 23, plank: 24, brass: 25 } as const;

/** Lines of the shared shader these are let into. A test checks that they are still there. */
export const SEAMS = {
  last: '} else { gEmit = texture2D(uSign, p).rgb * L',
  light: 'totalEmissiveRadiance += diffuseColor.rgb * (1.0 - 0.5 * gMetal) * E * 0.3183 + gEmit;',
} as const;

/** The boarded ships' material with the comforts of home. Wood has grain along the length of a piece, `plank` across it. */
export function homeMaterial(world: World, u: HullUniforms): THREE.MeshStandardMaterial {
  const m = cabinMaterial(world, u), base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r);
    s.fragmentShader = s.fragmentShader.replace(SEAMS.last, /* glsl */ `
  } else if (gKind > 16.5) {
    vec2 q = p * 0.5; float qx = px * 0.5; // metres
    if (gKind < 17.5 || (gKind > 22.5 && gKind < 24.5)) {
      vec2 g = gKind > 23.5 ? q.yx : q; float tone = 1.0;
      if (gKind > 22.5 && gKind < 23.5) {
        // Boards run the length of the room.
        g = q.yx; float w = 0.145, id = floor(g.y / w), o = h21(vec2(id, 3.0)) * 1.9, n = floor((g.x + o) / 1.9), h = h21(vec2(id, n + 9.0));
        vec2 e = vec2(min(fract((g.x + o) / 1.9), 1.0 - fract((g.x + o) / 1.9)) * 1.9, min(fract(g.y / w), 1.0 - fract(g.y / w)) * w);
        tone = (0.72 + 0.5 * h) * (1.0 - 0.75 * (1.0 - smoothstep(0.0015, 0.0025 + qx, min(e.x, e.y))) * clamp(0.006 / qx, 0.0, 1.0)); g += h * 7.0;
        // Paler where feet have been.
        tone *= 0.86 + 0.3 * d1.r;
      }
      g += sd * 5.0;
      float ring = texture2D(uDetail, vec2(g.x * 0.09, g.y * 0.9)).r, fine = texture2D(uDetail, vec2(g.x * 0.45, g.y * 9.0)).r;
      float line = sin((g.y * 34.0 + ring * 11.0 + sin(g.x * 1.3 + sd * 9.0) * 0.8) * 2.0) * (1.0 - smoothstep(0.004, 0.016, qx));
      base *= tone * (0.62 + 0.5 * ring + 0.38 * mix(0.5, fine, near)) * (1.0 + 0.13 * line);
      base = mix(base, base * vec3(1.12, 0.92, 0.74), ring);
      gRough = 0.36 + 0.24 * fine; gTilt = vec2(0.0, (fine - 0.5) * 0.12) * near;
    } else if (gKind < 18.5) {
      // Plain weave, with creases where people sit.
      float k = 1.0 - smoothstep(0.0012, 0.004, qx); vec2 w = q * 900.0;
      base *= (0.74 + 0.4 * d2.r + 0.16 * d3.g) * (1.0 + 0.22 * k * sin(w.x) * sin(w.y));
      gTilt = vec2(cos(w.x) * sin(w.y), sin(w.x) * cos(w.y)) * 0.3 * k + (d2.gb - 0.5) * 0.7; gRough = 0.92;
    } else if (gKind < 19.5) {
      // Patchwork, puffed between the stitches.
      vec2 c = q / 0.17, id = floor(c), f = fract(c) - 0.5; float h = h21(id + 5.0), t = h21(id.yx + 21.0), k = 1.0 - smoothstep(0.004, 0.012, qx);
      vec3 a = h < 0.22 ? vec3(0.46, 0.12, 0.05) : h < 0.42 ? vec3(0.5, 0.31, 0.07) : h < 0.6 ? vec3(0.08, 0.2, 0.2) : h < 0.78 ? vec3(0.5, 0.44, 0.33) : vec3(0.1, 0.12, 0.24);
      float mark = t < 0.25 ? step(0.5, fract((f.x + f.y) * 4.0)) : t < 0.45 ? step(length(fract(f * 4.0) - 0.5), 0.2) : t < 0.6 ? step(0.5, fract(f.x * 5.0)) : t < 0.75 ? step(f.x, f.y) : 0.0;
      base = mix(a, base, 0.25) * (1.0 - 0.36 * mark) * (0.8 + 0.35 * d3.r);
      vec2 e = abs(f); float seam = smoothstep(0.42, 0.5, max(e.x, e.y)); base *= 1.0 - 0.45 * seam;
      gTilt = f * abs(f) * vec2(4.5) * k + (d2.gb - 0.5) * 0.5; gRough = 0.95;
    } else if (gKind < 20.5) {
      // Knitting: columns of little Vs.
      vec2 c = q / vec2(0.021, 0.017); float x = fract(c.x) - 0.5, y = fract(c.y + abs(x) * 1.4) - 0.5, k = 1.0 - smoothstep(0.002, 0.007, qx);
      base *= (0.75 + 0.45 * d2.r) * (1.0 - k * (0.5 * smoothstep(0.26, 0.5, abs(y)) + 0.35 * smoothstep(0.12, 0.0, abs(x))));
      base *= 1.0 - 0.45 * step(0.75, fract(q.y / 0.23)); gTilt = vec2(sign(x) * (0.25 - abs(abs(x) - 0.25)) * 2.0, y) * 0.55 * k; gRough = 0.96;
    } else if (gKind < 22.5) {
      vec3 t = texture2D(uSign, p).rgb; base *= t * t; vec2 w = (abs(vLN.y) > 0.6 ? vLP.xz : vec2(vLP.x + vLP.z, vLP.y)); vec4 dd = texture2D(uDetail, w * 1.7);
      if (gKind < 21.5) { float k = 1.0 - smoothstep(0.0015, 0.006, fwidth(w.x) + fwidth(w.y)); base *= (0.66 + 0.6 * dd.r) * (1.0 + 0.28 * k * sin(w.x * 520.0) * sin(w.y * 380.0)); gRough = 0.97; }
      else { base *= 0.86 + 0.24 * dd.r; gRough = 0.5; }
    } else {
      // Brass, rubbed bright where hands go.
      base *= 0.7 + 0.6 * d2.r; gRough = 0.24 + 0.3 * d3.r; gMetal = 0.7; gTilt = (d2.gb - 0.5) * 0.25 * near;
    }
  ${SEAMS.last}`)
      .replace(SEAMS.light, /* glsl */ `
  // Baked light has no direction, so the grain of things borrows one, and polish shows at a slant.
  vec3 eye = normalize(vViewPosition); float slant = pow(1.0 - clamp(dot(normal, eye), 0.0, 1.0), 4.0), wool = step(17.5, gKind) * step(gKind, 21.5), shine = 1.0 - gRough;
  E *= 1.0 + dot(gTilt, vec2(0.45, 0.9)) * step(16.5, gKind);
  ${SEAMS.light}
  totalEmissiveRadiance += gBake * 0.3183 * (wool * diffuseColor.rgb * slant * 0.9 + (1.0 - wool) * mix(vec3(1.0), diffuseColor.rgb * 3.0, gMetal) * (0.05 + slant * 0.55 + gMetal * 0.3 * step(24.5, gKind)) * shine * shine);`);
  };
  m.customProgramCacheKey = () => 'home-cabin';
  return m;
}
