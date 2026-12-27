import * as THREE from 'three';
import { CITY_FRAG, CITY_VERT, CITY_VERT_PARS, chunkAddress, cityPaint } from './citypaint';
import { LIT_PARS } from './shaders/common';
import { SCARS, SCAR_GROUND, SCAR_PARS } from './shaders/scar';

/** Most lamps that can light the ground at once. */
export const LAMPS = 10;
const LAMP_PARS = /* glsl */ `
uniform float uLampN; uniform vec4 uLamp[${LAMPS}]; uniform vec3 uLampC[${LAMPS}];
vec3 lampAt(vec3 vp, vec3 n) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < ${LAMPS}; i++) {
    if (float(i) >= uLampN) break;
    vec3 d = uLamp[i].xyz - vp; float l = length(d), f = max(0.0, 1.0 - l / uLamp[i].w);
    c += uLampC[i] * f * f * (0.25 + 0.75 * max(0.0, dot(n, d) / max(l, 0.01))) / (1.0 + l * l * 0.12);
  }
  return c;
}`;

/** Light and air around one planet, shared by every material near it. */
export interface LitUniforms {
  [k: string]: THREE.IUniform;
  uPC: { value: THREE.Vector3 }; uPR: { value: number }; uSunV: { value: THREE.Vector3 }; uSunE: { value: THREE.Color };
  uTau: { value: THREE.Vector3 }; uAtmoH: { value: number }; uSkyAmb: { value: THREE.Color }; uStarAmb: { value: THREE.Color };
  /** 0 in the open to 1 among pale walls and paving, which throw a good part of the sun about. */
  uTown: { value: number };
  /** Lamps on the ground: view-space place and reach, and how bright. */
  uLampN: { value: number }; uLamp: { value: THREE.Vector4[] }; uLampC: { value: THREE.Vector3[] };
}
export const makeLit = (): LitUniforms => ({
  uPC: { value: new THREE.Vector3(0, -1e9, 0) }, uPR: { value: 1 }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunE: { value: new THREE.Color(10, 10, 10) },
  uTau: { value: new THREE.Vector3() }, uAtmoH: { value: 0 }, uSkyAmb: { value: new THREE.Color(0, 0, 0) }, uStarAmb: { value: new THREE.Color(0.05, 0.05, 0.06) },
  uTown: { value: 0 }, uLampN: { value: 0 }, uLamp: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, 0, 0, 1)) }, uLampC: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3()) },
});

interface Hooks {
  uniforms?: Record<string, THREE.IUniform>;
  vertPars?: string;
  /** Runs after `transformed` exists. */
  vertBegin?: string;
  vertNormal?: string;
  fragPars?: string;
  color?: string;
  normal?: string;
  rough?: string;
  emissive?: string;
  key: string;
}

/**
 * Replaces three's directional light with our star: coloured by the air it crosses, gone at night,
 * per pixel, so one planet shows day, dusk and night at once. Shadows still come from three.
 */
export function patchLit<T extends THREE.MeshStandardMaterial>(mat: T, lit: LitUniforms, h: Hooks = { key: '' }): T {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, lit, h.uniforms ?? {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${h.vertPars ?? ''}`);
    if (h.vertNormal) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${h.vertNormal}`);
    if (h.vertBegin) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${h.vertBegin}`);
    let f = s.fragmentShader;
    f = f.replace('#include <common>', `#include <common>\n${LIT_PARS}\n${LAMP_PARS}\n${h.fragPars ?? ''}`);
    const begin = THREE.ShaderChunk.lights_fragment_begin
      .replace('getDirectionalLightInfo( directionalLight, directLight );', 'directLight.visible = true; directLight.direction = uSunV; directLight.color = sunAt( geometryPosition );')
      .replace('vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );', 'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor ) + skyAt( geometryPosition, geometryNormal ) + lampAt( geometryPosition, geometryNormal );');
    f = f.replace('#include <lights_fragment_begin>', begin);
    f = f.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      #if defined( RE_IndirectSpecular )
        radiance += skyAt( geometryPosition, reflect( -geometryViewDir, geometryNormal ) ) * 0.3183;
      #endif`);
    if (h.color) f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${h.color}`);
    if (h.normal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${h.normal}`);
    if (h.rough) f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${h.rough}`);
    if (h.emissive) f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${h.emissive}`);
    s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => `lit-${h.key}`;
  return mat;
}

/** Wounds on one world, for its ground and for the sea and sky over it. */
export type ScarUniforms = { uScarN: { value: number }; uScar: { value: THREE.Vector4[] }; uScarHeat: { value: THREE.Vector4 } };
export const makeScars = (): ScarUniforms => ({ uScarN: { value: 0 }, uScar: { value: Array.from({ length: SCARS }, () => new THREE.Vector4()) }, uScarHeat: { value: new THREE.Vector4() } });

/** Ground: vertex biome colours broken up by three scales of triplanar detail. */
export function terrainMaterial(lit: LitUniforms, detail: THREE.Texture, lava: THREE.Color, scars = makeScars()): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  patchLit(m, lit, {
    key: 'terrain',
    uniforms: { uDetail: { value: detail }, uLava: { value: lava }, ...cityPaint(lit), ...scars },
    vertPars: `${CITY_VERT_PARS}
      attribute vec4 aCol; attribute vec4 aMat; attribute vec3 aTile;\nvarying vec4 vCol; varying vec4 vMat; varying vec3 vTile; varying vec3 vLN;`,
    vertBegin: `vCol = aCol; vMat = aMat; vTile = aTile; vLN = normal;\n${CITY_VERT}`,
    fragPars: `
      uniform sampler2D uDetail; uniform vec3 uLava; uniform mat4 modelViewMatrix;
      varying vec4 vCol; varying vec4 vMat; varying vec3 vTile; varying vec3 vLN;
      vec4 triD(float s, vec3 w) { return texture2D(uDetail, vTile.yz / s) * w.x + texture2D(uDetail, vTile.xz / s) * w.y + texture2D(uDetail, vTile.xy / s) * w.z; }
      vec3 triN(float s, vec3 w, out float hgt) {
        vec4 a = texture2D(uDetail, vTile.yz / s), b = texture2D(uDetail, vTile.xz / s), c = texture2D(uDetail, vTile.xy / s);
        hgt = a.r * w.x + b.r * w.y + c.r * w.z;
        return vec3(0.0, a.gb - 0.5) * w.x + vec3(b.g - 0.5, 0.0, b.b - 0.5) * w.y + vec3(c.gb - 0.5, 0.0) * w.z;
      }
      vec3 gBump; float gRock, gSnow, gLava, gFine;
      vec3 gScarE; float gScar;
      ${CITY_FRAG}
      ${SCAR_PARS}
      ${SCAR_GROUND}`,
    color: `
      {
        vec3 ln = normalize(vLN);
        vec3 w = pow(abs(ln), vec3(5.0)); w /= w.x + w.y + w.z;
        float h0, h1, h2, h3;
        vec3 n0 = triN(1.0, w, h0), n1 = triN(4.0, w, h1), n2 = triN(32.0, w, h2), n3 = triN(256.0, w, h3);
        float h4 = triD(2048.0, w).r;
        float vd = length(vViewPosition);
        float f0 = 1.0 - smoothstep(6.0, 45.0, vd), f1 = 1.0 - smoothstep(20.0, 160.0, vd), f2 = 1.0 - smoothstep(300.0, 2500.0, vd), f3 = 1.0 - smoothstep(4000.0, 22000.0, vd);
        gFine = h1;
        float mixv = (h1 - 0.5) * 0.7 * f1 + (h2 - 0.5) * 0.9 * f2 + (h3 - 0.5) * 0.8;
        // Sharpen soft vertex blends with the texture height.
        gRock = smoothstep(0.32, 0.68, vMat.x + mixv * 0.75 * vMat.x);
        gSnow = smoothstep(0.38, 0.62, vMat.y + mixv * 0.6);
        gLava = vMat.w;
        float bumpy = mix(0.6, 1.0, gRock) * (1.0 - gSnow * 0.65);
        gBump = (n0 * 0.9 * f0 + n1 * 1.3 * f1 + n2 * 1.45 * f2 + n3 * 1.3 * f3) * bumpy;
        vec3 base = vCol.rgb * vCol.rgb;
        float peb = 1.0 - smoothstep(0.16, 0.24, triD(2.0, w).a + (h2 - 0.5) * 0.5);
        float v = 1.0 + ((h0 - 0.5) * 1.0 * f0 + (h1 - 0.5) * 1.1 * f1 + (h2 - 0.5) * 0.8 * f2 + (h3 - 0.5) * 0.7 + (h4 - 0.5) * 0.6) * mix(1.0, 0.35, gSnow);
        base *= clamp(v, 0.35, 1.7);
        base = mix(base, base * vec3(1.12, 1.0, 0.84), clamp((h3 - 0.45) * 2.0, 0.0, 1.0) * (1.0 - gSnow));
        // Scattered stones.
        base = mix(base, base * 0.55 + 0.045, peb * f1 * 0.8 * (1.0 - gSnow) * (1.0 - vMat.z * 0.7));
        float ao = vCol.a;
        cityGround(base, ao, vec4(h0, h1, h2, h3), vd);
        gBump *= 1.0 - 0.9 * gPave;
        if (uScarN > 0) { scorch(base, ao, gBump, vec4(h0, h1, h2, h3), vd); gPave *= 1.0 - gScar; }
        diffuseColor.rgb = base * ao;
      }`,
    normal: `
      {
        vec3 ln = normalize(normalize(vLN) - gBump * 1.25);
        normal = normalize(mat3(modelViewMatrix) * ln);
      }`,
    rough: 'roughnessFactor = mix(mix(mix(0.96, 0.82, gRock), 0.62, gSnow), gGloss, gPave);',
    emissive: `
      if (uScarN > 0) { gCityE *= pow(1.0 - gScar, 2.0); totalEmissiveRadiance += gScarE; }
      totalEmissiveRadiance += gCityE;
      if (gLava > 0.01) {
        float h2, h3; vec3 lnw = pow(abs(normalize(vLN)), vec3(5.0)); lnw /= lnw.x + lnw.y + lnw.z;
        float a = triD(64.0, lnw).a, b = triD(512.0, lnw).r;
        float crack = 1.0 - smoothstep(0.0, 0.5, abs(a - 0.5) * 2.0 * (0.6 + b));
        float heat = gLava * (0.12 + 1.6 * crack * crack + 0.9 * smoothstep(0.55, 0.7, b));
        totalEmissiveRadiance += uLava * heat * 3.2;
      }`,
  });
  // Chunks only move and turn with their planet, so the normal matrix is spare: it carries the chunk's
  // place on the street grid instead, in whole blocks plus a fraction. No float could hold both.
  const lit0 = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    lit0.call(m, s, r);
    s.vertexShader = s.vertexShader.replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = mat3(modelViewMatrix) * objectNormal;');
  };
  m.onBeforeRender = (_r, _s, _c, geometry, object) => chunkAddress(object, geometry, lit.uPR.value);
  return m;
}
