import * as THREE from 'three';
import { patchLit, type LitUniforms } from './lit';
import { sprigUniforms, type SprigUniforms } from './sprig';
import type { World } from './world';

/**
 * Stone, bone and anything else that has been out in the weather: vertex colours broken up by the same detail the ground has,
 * three ways round so that nothing smears. `aG.x` glows, as in sprig.ts; `aG.y` is how wet it is. `moss` grows on what faces up.
 */
export function mineralMat(world: World, lit: LitUniforms, o: { u?: SprigUniforms; moss?: readonly [number, number, number]; scale?: number; ripe?: boolean } = {}): THREE.MeshStandardMaterial {
  const u = o.u ?? sprigUniforms();
  return patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: THREE.DoubleSide }), lit, {
    key: `mineral${o.moss ? '-moss' : ''}`, uniforms: { ...u, uDetail: { value: world.tex.detail }, uMoss: { value: new THREE.Color(...(o.moss ?? [0, 0, 0])) }, uGrain: { value: o.scale ?? 1 } },
    vertPars: 'attribute vec2 aG; varying vec2 vG; varying vec3 vAt, vUpN;', vertBegin: 'vG = aG; vAt = transformed; vUpN = normal;',
    fragPars: `varying vec2 vG; varying vec3 vAt, vUpN; uniform sampler2D uDetail; uniform vec3 uMoss; uniform float uTime, uGrain, uGlow;
      vec4 tri(float s) { vec3 w = pow(abs(normalize(vUpN)), vec3(4.0)); w /= w.x + w.y + w.z; vec3 p = vAt / (s * uGrain); return texture2D(uDetail, p.zy) * w.x + texture2D(uDetail, p.xz) * w.y + texture2D(uDetail, p.xy) * w.z; }`,
    color: `vec4 g1 = tri(7.0), g2 = tri(1.7), g3 = tri(0.45); float gn = g1.r * 0.45 + g2.r * 0.35 + g3.r * 0.2;
      diffuseColor.rgb *= mix(0.55 + 0.9 * gn, 1.0, vG.y);
      ${o.moss ? 'float mo = smoothstep(0.35, 0.85, normalize(vUpN).y + (g2.r - 0.5) * 0.9 + (g1.r - 0.5) * 0.8) * (1.0 - smoothstep(4.0, 11.0, vAt.y) * 0.6); diffuseColor.rgb = mix(diffuseColor.rgb, uMoss * (0.5 + 0.9 * g3.r), mo * 0.85);' : ''}`,
    normal: 'normal = normalize(normal + (vec3(g2.gb - 0.5, 0.0) * 0.55 + vec3(g3.gb - 0.5, 0.0) * 0.4) * (1.0 - vG.y) + vec3(sin(vAt.x * 2.1 + uTime * 1.3), cos(vAt.z * 2.4 - uTime), 0.0) * 0.012 * vG.y);',
    rough: 'roughnessFactor = mix(0.72 + 0.26 * g2.r, 0.09, vG.y);',
    emissive: 'totalEmissiveRadiance += vColor.rgb * vG.x * uGlow * (0.8 + 0.4 * g1.r);',
  });
}
