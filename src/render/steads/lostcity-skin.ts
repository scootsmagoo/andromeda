import * as THREE from 'three';
import type { Buf } from '../../universe/lostcity-mason';
import type { Ground } from '../../universe/lostcity-plan';
import { patchLit, type LitUniforms } from '../lit';

/** One skin for a whole dead city: blocks, brick, tile, glass, paint, running water and leaves, told apart by a number at each corner. */

export const CHANNELS = 40;
export interface Skin { solid: THREE.MeshStandardMaterial; flat: THREE.MeshStandardMaterial; leaf: THREE.MeshStandardMaterial; /** By channel: how bright, or how far the water has got in metres. */ glow: Float32Array; u: { uTime: { value: number }; uGain: { value: number }; uLush: { value: number }; /** Starlight, for a city with no lamps. */ uMoon: { value: number } }; dispose(): void }
const PARS = /* glsl */ `varying vec3 vP; varying vec3 vN3; varying vec4 vC; varying vec4 vM; varying vec2 vT; varying float vG;`;
export function skin(lit: LitUniforms, detail: THREE.Texture, sheet: THREE.Texture, gr: Ground): Skin {
  const glow = new Float32Array(CHANNELS), u = { uTime: { value: 0 }, uGain: { value: 1 }, uLush: { value: 0 }, uMoon: { value: 0 } }, shared = { ...u, uDetail: { value: detail }, uSheet: { value: sheet }, uG: { value: glow }, uCover: { value: new THREE.Vector4(...gr.cover, gr.lie) }, uMoss: { value: new THREE.Vector4(...(gr.green ?? gr.cover), gr.green ? 1 : 0.35) } };
  const make = (sort: 'solid' | 'flat' | 'leaf') => {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: sort === 'flat' ? THREE.FrontSide : THREE.DoubleSide }); patchLit(mat, lit, {
      key: `lostcity-${sort}`, uniforms: shared,
      vertPars: `attribute vec4 aCol, aMat; attribute vec2 aUv; uniform float uG[${CHANNELS}]; uniform float uTime; ${PARS}`,
      vertBegin: `vP = transformed; vN3 = objectNormal; vC = vec4(aCol.rgb * aCol.rgb, aCol.a); vM = aMat; vT = aUv; vG = uG[int(aMat.y * 255.0 + 0.5)];
        #ifdef USE_INSTANCING
          vP = (instanceMatrix * vec4(transformed, 1.0)).xyz; vN3 = mat3(instanceMatrix) * objectNormal;
        #endif
        ${sort === 'leaf' ? `{ vec3 w = vP; float k = sin(uTime * 1.3 + w.x * 0.35 + w.z * 0.27) * 0.05 + sin(uTime * 3.1 + w.x * 1.7 + w.y * 1.3) * 0.018; transformed.x += k; transformed.z += k * 0.7; }` : ''}`,
      fragPars: `${PARS} uniform sampler2D uDetail, uSheet; uniform vec4 uCover, uMoss; uniform float uTime, uGain, uLush, uMoon; float gRo, gMe, gSk; vec3 gEm; float gHi;
        /** Blocks of a size, every other row moved along. x: 0 in the joint to 1; y: a number for the block. */
        vec2 course(vec2 p, vec2 s, float gap) { float row = floor(p.y / s.y), sh = fract(sin(row * 91.7) * 437.5); vec2 q = vec2(p.x / s.x + 0.5 * mod(row, 2.0) + 0.3 * sh, p.y / s.y), c = floor(q), f = fract(q); vec2 e = min(f, 1.0 - f) * s, w = vec2(length(vec2(dFdx(p.x), dFdy(p.x))), length(vec2(dFdx(p.y), dFdy(p.y)))) + 1e-4; float j = min(smoothstep(gap - w.x, gap + w.x * 1.5 + 0.01, e.x), smoothstep(gap - w.y, gap + w.y * 1.5 + 0.01, e.y)); return vec2(mix(j, 1.0, clamp(max(w.x / s.x, w.y / s.y) * 2.5, 0.0, 1.0)), fract(sin(dot(c, vec2(127.1, 311.7))) * 437.58)); }`,
      color: /* glsl */ `
      {
        float k = floor(vM.x * 255.0 + 0.5), far = length(vViewPosition), near = 1.0 - smoothstep(18.0, 90.0, far); vec3 ln = normalize(vN3 + vec3(1e-5)); vec3 base = vC.rgb; gRo = 0.93; gMe = 0.0; gEm = vec3(0.0); gSk = vC.a; gHi = 0.0;
        vec2 mp = vP.xz + vP.y * vec2(0.61, -0.47); float n0 = texture2D(uDetail, mp / 23.0).r, n1 = texture2D(uDetail, mp / 4.7 + 0.3).r, n2 = texture2D(uDetail, mp.yx / 0.9).r; float cov = vM.w;
        ${sort === 'leaf' ? `
          vec2 q = vT * 2.0 - 1.0; float s = length(q * vec2(1.0, 0.72)) + (texture2D(uDetail, vT * 0.33 + vM.z * 3.7).r - 0.5) * 1.5; if (s > 0.86) discard;
          base *= (0.55 + 0.9 * n2) * (0.75 + 0.5 * n1) * mix(0.8, 1.25, vT.y); base = mix(base, base * vec3(1.5, 1.1, 0.5), smoothstep(0.55, 0.75, n0) * 0.5); gRo = 0.8; cov = 0.0;
        ` : sort === 'flat' ? `
          if (k < 7.5) { if (k > 3.5) {
            vec2 c = course(vT + (n1 - 0.5) * 0.1, vec2(1.5, 1.05), 0.03); float gone = smoothstep(0.6, 0.68, n0 * 0.55 + n1 * 0.3 + c.y * 0.17); if (gone > 0.5) discard; base *= (0.72 + 0.5 * c.y) * (0.75 + 0.5 * n1) * mix(0.42, 1.0, c.x); base = mix(base, uMoss.rgb * (0.7 + 0.6 * n2), (1.0 - c.x) * 0.8 * uMoss.w * near + smoothstep(0.42, 0.6, n0 * 0.6 + n1 * 0.4) * 0.55 * uMoss.w); base = mix(base, uCover.rgb, smoothstep(0.52, 0.34, n0) * uCover.w * 0.9); gHi = c.x * 0.03 + n2 * 0.014; } cov = 0.0;
          } else if (k < 9.5) {
            // Water: only as far as it has got, with a white edge to it.
            float gap = vG - vT.y; if (gap < 0.0) discard; float fl = uTime * 1.9; vec2 w = vec2(vT.x * 0.5, (vT.y - fl) * 0.22); float a = texture2D(uDetail, w).r, b = texture2D(uDetail, w * 2.3 + 0.37).r, steep = 1.0 - smoothstep(0.6, 0.95, ln.y), foam = smoothstep(0.52 - steep * 0.16, 0.7, a * 0.6 + b * 0.4) * (0.25 + 0.75 * steep) + exp(-gap * 0.7) * 0.9; base = mix(base * (0.5 + 0.8 * a), vec3(0.72, 0.84, 0.86), clamp(foam, 0.0, 0.92)); gRo = mix(0.08, 0.5, clamp(foam, 0.0, 1.0)); gHi = (a + b) * 0.03; cov = 0.0;
          } else { base *= (0.8 + 0.45 * n1) * (0.85 + 0.3 * n2) * (0.85 + 0.3 * n0); gHi = n1 * 0.05 + n2 * 0.012; cov = 0.0; }
        ` : `
          float stain = texture2D(uDetail, vec2((vP.x + vP.z) * 0.21, vP.y * 0.035)).r;
          if (k > 11.5 && k < 12.5) { vec4 t = texture2D(uSheet, vT); vec3 wall = vec3(0.5, 0.44, 0.34) * 0.75 * (0.75 + 0.5 * n1); float a = t.a * smoothstep(0.18, 0.4, n2 * 0.4 + n1 * 0.6 + 0.12); if (vT.y < 0.25) { wall = vC.rgb * 0.62; if (t.a < 0.35 && vM.y * 255.0 < 0.5) discard; base = mix(wall, vC.rgb * (0.85 + 0.3 * n1), t.a); gEm = vC.rgb * vec3(0.55, 0.95, 1.0) * t.a * vG * uGain * 1.6; } else { base = mix(wall, t.rgb * (0.8 + 0.3 * n1), a); gEm = base * clamp((3.0 - uGain) * 0.4, 0.0, 1.0) * 0.1; } gHi = t.a * 0.01; cov *= 0.3; }
          else if (k > 7.5 && k < 8.5) { if (vG < 0.01) discard; gEm = base * vG * uGain * 3.0; base *= 0.4; cov = 0.0; }
          else if (k > 5.5 && k < 6.5) {
            // Thick glass, old: bubbles, bands, a light of its own when there is one.
            float band = texture2D(uDetail, vec2(vP.y * 0.09, vT.x * 0.05 + vM.z)).r, bub = smoothstep(0.6, 0.75, n2); vec3 V2 = normalize(vViewPosition); float fres = pow(1.0 - clamp(abs(dot(normalize(vNormal + vec3(1e-5)), V2)), 0.0, 1.0), 2.0);
            base = base * (0.55 + 1.1 * band) * (0.85 + 0.3 * n0); base = mix(base, base * vec3(0.45, 0.6, 0.85), 0.6 - 0.6 * fres); gMe = 0.62; base += 0.1 * bub * near * vC.rgb; gRo = 0.07 + 0.2 * stain; float lit2 = uG2() * (0.12 + 0.88 * uLush); gEm = vC.rgb * (0.05 + 0.3 * fres) * 0.55 * uGain * (0.35 + lit2 * 5.0 * (0.35 + 0.65 * band)); gHi = band * 0.05; cov *= 0.45;
          } else {
            vec2 c = vec2(1.0, 0.5); if (k > 0.5 && k < 1.5) { c = course(vT, vec2(1.35, 0.62), 0.016); gHi = 0.022 * c.x; } else if (k > 1.5 && k < 2.5) { vec2 wv = vT + (texture2D(uDetail, vT * 0.06).rg - 0.5) * 2.2; c = course(wv, vec2(2.3, 1.35), 0.035); gHi = 0.05 * c.x; } else if (k > 2.5 && k < 3.5) { c = course(vT, vec2(0.44, 0.15), 0.014); gHi = 0.012 * c.x; }
            else if (k > 4.5 && k < 5.5) { c = course(vT, vec2(0.36, 0.42), 0.02); float up = fract(vT.y / 0.42); base *= 0.62 + 0.55 * up; gHi = 0.03 * up; gRo = 0.6; } else if (k > 6.5 && k < 7.5) { float rust = smoothstep(0.35, 0.65, n0 * 0.5 + stain * 0.5); base = mix(base * 1.5, vec3(0.12, 0.3, 0.25) * (0.7 + 0.6 * n1), rust * 0.75); gMe = 0.85 * (1.0 - rust); gRo = mix(0.34, 0.85, rust); } else if (k > 12.5) { float gr2 = texture2D(uDetail, vec2(vT.x * 0.9 + vT.y * 0.05, vT.y * 0.06 + vM.z)).r; base *= 0.55 + 0.8 * gr2; gHi = gr2 * 0.02; } else if (k < 0.5) { float fl = smoothstep(0.53, 0.58, n0 * 0.55 + n1 * 0.45 - 0.02); vec2 c2 = course(vT, vec2(0.8, 0.34), 0.012); base = mix(base, base * vec3(0.62, 0.56, 0.5) * (0.8 + 0.4 * c2.y) * mix(0.6, 1.0, c2.x), fl); gHi = -0.03 * fl + 0.006 * n2; }
            if (k < 3.5) base *= mix(0.45, 1.0, c.x) * (0.8 + 0.4 * c.y); base *= (0.72 + 0.56 * n0) * (0.86 + 0.28 * n1) * (1.0 + (n2 - 0.5) * 0.45 * near);
          }
          // Weather: dark runs down the walls, green where it is wet, and whatever lies on top of everything.
          float wall = 1.0 - smoothstep(0.25, 0.7, abs(ln.y)); if (cov > 0.05) { base *= 1.0 - 0.42 * wall * cov * smoothstep(0.42, 0.72, stain); float m = smoothstep(0.52 - 0.14 * uLush, 0.74, n0 * 0.5 + n1 * 0.3 + stain * 0.2) * cov * (0.55 + 0.45 * wall); base = mix(base, uMoss.rgb * (0.55 + 0.9 * n2), m * uMoss.w * 0.8); float up = smoothstep(0.45, 0.85, ln.y) * step(0.5, vC.a), lie = smoothstep(0.95 - uCover.w * 0.62, 1.08 - uCover.w * 0.5, n0 * 0.35 + n1 * 0.45 + 0.28) * up * cov; base = mix(base, uCover.rgb * (0.75 + 0.5 * n2), lie); gRo = mix(gRo, 0.95, lie); gMe *= 1.0 - lie; }
        `}
        gEm += base * vec3(0.55, 0.75, 1.0) * uMoon * (0.35 + 0.65 * max(dot(ln, vec3(0.37, 0.74, 0.56)), 0.0)) * mix(0.3, 1.0, gSk);
        diffuseColor.rgb = base * mix(0.35, 1.0, gSk);
      }`.replace('uG2()', 'vG'),
      normal: sort === 'leaf' ? undefined : `{ float h = gHi * (1.0 - smoothstep(14.0, 60.0, length(vViewPosition))); vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1); det = max(abs(det), 1e-7); vec3 g = (dFdx(h) * r1 + dFdy(h) * r2); vec3 nn = normal * det - g; float l = length(nn); if (l > 1e-9) normal = nn / l; }`,
      rough: 'roughnessFactor = gRo;', emissive: 'totalEmissiveRadiance += gEm;', thin: sort === 'leaf' ? 'vec3(0.7, 1.0, 0.35)' : undefined, gloss: sort === 'solid' ? 'mix(0.35, 1.0, step(0.5, 1.0 - gRo) + gMe)' : undefined,
    }); const was = mat.onBeforeCompile.bind(mat);
    mat.onBeforeCompile = (s, r) => {
      was(s, r); s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = gMe;').replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float q = mix(0.14, 1.0, gSk * gSk); reflectedLight.indirectDiffuse *= q; reflectedLight.indirectSpecular *= q; }').replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (!(gl_FragColor.r + gl_FragColor.g + gl_FragColor.b < 6e4)) gl_FragColor.rgb = vec3(0.02);');
      // The ground is drawn coarser from afar and would swallow the paving: it is a hair nearer the eye than it looks.
      if (sort === 'flat') s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ float d = length(mvPosition.xyz); gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 - clamp(d * 1.6e-5, 0.0004, 0.012)), 1.0); }');
    }; return mat;
  };
  const solid = make('solid'), flat = make('flat'), leaf = make('leaf'); return { solid, flat, leaf, glow, u, dispose() { solid.dispose(); flat.dispose(); leaf.dispose(); sheet.dispose(); } };
}
/** Corners and faces, as the card wants them. */
export function geometry(b: Buf): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(b.pos.slice(0, b.n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(b.nor.slice(0, b.n * 4), 4, true)); g.setAttribute('aCol', new THREE.BufferAttribute(b.col.slice(0, b.n * 4), 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(b.mat.slice(0, b.n * 4), 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(b.uv.slice(0, b.n * 2), 2)); g.setIndex(new THREE.BufferAttribute(b.n < 65536 ? Uint16Array.from(b.idx.subarray(0, b.m)) : b.idx.slice(0, b.m), 1)); g.computeBoundingSphere(); return g;
}
