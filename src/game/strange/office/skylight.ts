import * as THREE from 'three';
import { Heaven } from '../kit';
import type { Office } from './realm';

/** Overhead: the hole that everything came down, a very long way up. On an afternoon: the sky, as somebody remembers it. */
export class Skylight extends Heaven {
  readonly day: THREE.IUniform<number>; readonly top: THREE.IUniform<THREE.Color>; readonly low: THREE.IUniform<THREE.Color>; readonly at: THREE.IUniform<THREE.Vector3>; readonly up: THREE.IUniform<number>;
  constructor(o: Office) {
    const day = { value: 0 }, top = { value: new THREE.Color() }, low = { value: new THREE.Color() }, at = { value: new THREE.Vector3(0, 1, 0) }, up = { value: 0 };
    super(o, /* glsl */ `
      if (uDay > 0.5) {
        float h = max(d.y, 0.0), s = max(dot(d, uSun), 0.0); vec3 c = mix(uLow, uTop, sqrt(h)); vec2 q = d.xz / (0.16 + h); float n = texture2D(uDet, q * 0.045 + uT * 0.0006).r * 0.6 + texture2D(uDet, q * 0.13 + 0.3).r * 0.4, cl = smoothstep(0.5, 0.72, n) * smoothstep(0.02, 0.22, h);
        c = mix(c, uLow * 1.25 + 0.12, cl * 0.75); float s2 = s * s, s8 = s2 * s2 * s2 * s2, s64 = s8 * s8 * s8 * s8 * s8 * s8 * s8 * s8; return c + vec3(1.0, 0.72, 0.4) * (0.3 * s8 + 1.4 * s64) + vec3(9.0, 7.0, 4.6) * smoothstep(0.9993, 0.9997, s);
      }
      // The far shelves are only lights by now.
      vec3 c = mix(vec3(0.062, 0.05, 0.03), vec3(0.012, 0.011, 0.011), smoothstep(0.0, 0.75, abs(d.y)));
      float a = atan(d.x, -d.z); vec2 g = vec2(a * 90.0, d.y * 90.0), id = floor(g), f = fract(g) - 0.5; float h = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5), tw = fract(h * 91.0); c += vec3(1.0, 0.64, 0.3) * step(h, 0.09 * smoothstep(0.55, 0.0, abs(d.y))) * smoothstep(0.02, 0.0, dot(f, f)) * (0.35 + 0.35 * tw);
      // Straight up: a ring of light, and what is still on its way down.
      vec3 r0 = normalize(vec3(0.12, 1.0, 0.16)); float up = dot(d, r0); if (up > 0.2) {
        vec3 e1 = normalize(cross(r0, vec3(0.0, 0.0, 1.0))), e2 = cross(r0, e1); vec2 p = vec2(dot(d, e1), dot(d, e2)) / up; float r = length(p), th = atan(p.y, p.x) / 6.28318, sw = th + 0.5 * log(r + 0.02);
        float n = texture2D(uDet, vec2(sw * 3.0 + uT * 0.006, r * 1.4 - uT * 0.004)).r, n2 = texture2D(uDet, vec2(sw * 7.0 + uT * 0.012, r * 0.6)).r, ring = smoothstep(0.17, 0.2, r) * smoothstep(0.52, 0.2, r), thin = smoothstep(0.012, 0.0, abs(r - 0.185));
        c += mix(vec3(1.0, 0.82, 0.58), vec3(0.9, 0.4, 0.16), smoothstep(0.2, 0.5, r)) * (ring * ring * (0.3 + 1.6 * n * n2) * 1.7 + thin * 1.9); c += vec3(0.5, 0.3, 0.14) * smoothstep(0.5, 0.75, n * 0.6 + n2 * 0.5) * smoothstep(2.4, 0.4, r) * 0.22; c *= mix(1.0, 0.02, smoothstep(0.175, 0.165, r));
      }
      return c * uUp;`, { uDay: day, uTop: top, uLow: low, uSun: at, uUp: up, uDet: { value: o.c.world.tex.detail } }, 'uniform float uDay, uUp; uniform vec3 uTop, uLow, uSun; uniform sampler2D uDet;');
    up.value = 1; this.day = day; this.top = top; this.low = low; this.at = at; this.up = up;
  }
  dispose() { /* the realm's bin has it all */ }
}
