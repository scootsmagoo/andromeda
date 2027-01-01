import * as THREE from 'three';
import { CITY_FRAG, CITY_VERT, CITY_VERT_PARS, chunkAddress, cityPaint } from './citypaint';
import { standIn } from './warmup';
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
  /** Colour of the world below as it lights what hangs over it. Black where something else sees to that. */
  uShine: { value: THREE.Color };
  /** Straight up where the camera is, view space: what still water and polished floors are square to. */
  uUpV: { value: THREE.Vector3 };
  /** Daylight lost per metre down, by colour, while the eye is under water (`w` 1). See undersea.ts. */
  uSea: { value: THREE.Vector4 };
  /** What the weather has done to the ground: how wet, the height snow lies down to, how much of something lies on things here, how bare the boughs. What lies there; and what the season makes of leaves, and how far. See layers/weather. */
  uWx: { value: THREE.Vector4 }; uWxCoat: { value: THREE.Color }; uWxLeaf: { value: THREE.Vector4 };
  /** Lamps on the ground: view-space place and reach, and how bright. */
  uLampN: { value: number }; uLamp: { value: THREE.Vector4[] }; uLampC: { value: THREE.Vector3[] };
}
export const makeLit = (): LitUniforms => ({
  uPC: { value: new THREE.Vector3(0, -1e9, 0) }, uPR: { value: 1 }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunE: { value: new THREE.Color(10, 10, 10) },
  uTau: { value: new THREE.Vector3() }, uAtmoH: { value: 0 }, uSkyAmb: { value: new THREE.Color(0, 0, 0) }, uStarAmb: { value: new THREE.Color(0.05, 0.05, 0.06) },
  uTown: { value: 0 }, uShine: { value: new THREE.Color(0, 0, 0) }, uUpV: { value: new THREE.Vector3(0, 1, 0) }, uSea: { value: new THREE.Vector4() }, uWx: { value: new THREE.Vector4(0, 1e9, 0, 0) }, uWxCoat: { value: new THREE.Color(0.78, 0.82, 0.88) }, uWxLeaf: { value: new THREE.Vector4() }, uLampN: { value: 0 }, uLamp: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, 0, 0, 1)) }, uLampC: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3()) },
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
  /** How much light gets through, as a colour: leaves, grass, skin of a sail. */
  thin?: string;
  /** How much of a mirror a wet or polished floor is, 0 to 1. See SURFACE_FRAG. */
  wet?: string;
  /** How much of the star's own highlight to keep. */
  gloss?: string;
  key: string;
}

/** Shadow of the star: the sharp map near by, the wide one round it, and a fade where that ends too. */
const SHADE = /* glsl */ `
  float litS = 1.0;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  if ( receiveShadow ) {
    #if NUM_DIR_LIGHT_SHADOWS > 1
      vec3 q0 = abs( vDirectionalShadowCoord[ 0 ].xyz - 0.5 ), q1 = abs( vDirectionalShadowCoord[ 1 ].xyz - 0.5 );
      float out0 = max( smoothstep( 0.42, 0.495, max( q0.x, q0.y ) ), step( 0.5, q0.z ) ), out1 = max( smoothstep( 0.36, 0.495, max( q1.x, q1.y ) ), step( 0.5, q1.z ) );
      float s1 = 1.0;
      if ( out0 > 0.0 && out1 < 1.0 ) s1 = mix( getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] ), 1.0, out1 );
      if ( out0 < 1.0 ) litS = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
      litS = mix( litS, s1, out0 );
    #else
      litS = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
    #endif
  }
  #endif`;

/** The loop over directional lights, turned into one star. */
export function sunLoop(chunk: string, thin?: string): string {
  const at = chunk.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), a = chunk.indexOf('#pragma unroll_loop_start', at), end = '#pragma unroll_loop_end', b = chunk.indexOf(end, a) + end.length;
  if (at < 0 || a < 0 || b < a) throw new Error('three has moved its lights');
  // Light through a leaf shows most with the star behind it, and shade from the leaves around dims it less than it dims a surface.
  const through = thin ? `{
      float back = max( dot( - geometryNormal, uSunV ), 0.0 ), toward = pow( max( dot( - geometryViewDir, uSunV ), 0.0 ), 3.0 );
      reflectedLight.directDiffuse += litC * mix( litS, 1.0, 0.22 ) * BRDF_Lambert( material.diffuseColor ) * ( ${thin} ) * ( 0.42 * back + 0.16 + 0.95 * toward );
    }` : '';
  return `${chunk.slice(0, a)}{
    directLight.visible = true; directLight.direction = uSunV; directLight.color = sunAt( geometryPosition );
    vec3 litC = directLight.color;
    ${SHADE}
    directLight.color *= litS;
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    ${through}
  }${chunk.slice(b)}`;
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
    const begin = sunLoop(THREE.ShaderChunk.lights_fragment_begin, h.thin)
      .replace('vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );', 'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor ) + skyAt( geometryPosition, geometryNormal ) + lampAt( geometryPosition, geometryNormal );');
    f = f.replace('#include <lights_fragment_begin>', begin);
    f = f.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      #if defined( RE_IndirectSpecular )
        radiance += skyAt( geometryPosition, reflect( -geometryViewDir, geometryNormal ) ) * ( 0.3183 * mirrorAt( geometryPosition, reflect( -geometryViewDir, geometryNormal ), material.roughness ) );
      #endif`);
    if (h.color) f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${h.color}`);
    if (h.normal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${h.normal}`);
    if (h.rough) f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${h.rough}`);
    if (h.emissive) f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${h.emissive}`);
    if (h.gloss) f = f.replace('#include <aomap_fragment>', `#include <aomap_fragment>\nreflectedLight.directSpecular *= ${h.gloss};`);
    if (h.wet) f = f.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n{ float w = ${h.wet}; if (w > 0.01) gl_FragColor.a = -w; }`);
    s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => `lit-${h.key}`;
  return mat;
}

/** Wounds on one world, for its ground and for the sea and sky over it. */
export type ScarUniforms = { uScarN: { value: number }; uScar: { value: THREE.Vector4[] }; uScarHeat: { value: THREE.Vector4 } };
export const makeScars = (): ScarUniforms => ({ uScarN: { value: 0 }, uScar: { value: Array.from({ length: SCARS }, () => new THREE.Vector4()) }, uScarHeat: { value: new THREE.Vector4() } });

/** Ground: vertex biome colours broken up by three scales of triplanar detail. */
export function terrainMaterial(lit: LitUniforms, detail: THREE.Texture, lava: THREE.Color, scars = makeScars(), air: { wind: number; sea: number; damp: number; /** Brooks run here, where the ground says so in what is lava elsewhere. */ brook?: number } = { wind: 1, sea: 0, damp: 0 }, towns = false, craters = true, plain = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  // Streets take the longest of all to build a shader for, so ground without any has none, and ground with them starts out bare.
  m.defines = { ...m.defines, TOWNS: towns ? 1 : 0, CRATERS: craters ? 1 : 0, PLAIN: plain ? 1 : 0 };
  if (towns) { let bare: THREE.Material | null = null; standIn(m, () => (bare ??= terrainMaterial(lit, detail, lava, scars, air, false, false, plain))); m.addEventListener('dispose', () => bare?.dispose()); }
  patchLit(m, lit, {
    key: 'terrain',
    uniforms: { uDetail: { value: detail }, uLava: { value: lava }, uAir: { value: new THREE.Vector3(air.wind, air.sea, air.damp) }, uBrook: { value: air.brook ?? 0 }, ...cityPaint(lit), ...scars },
    vertPars: `${CITY_VERT_PARS}
      attribute vec4 aCol; attribute vec4 aMat; attribute vec3 aTile;\nvarying vec4 vCol; varying vec4 vMat; varying vec3 vTile; varying vec3 vLN;`,
    vertBegin: `vCol = aCol; vMat = aMat; vTile = aTile; vLN = normal;\n${CITY_VERT}`,
    fragPars: `
      uniform sampler2D uDetail; uniform vec3 uLava; uniform mat4 modelViewMatrix;
      uniform float uBrook;
      uniform vec3 uAir; // wind enough to shape sand, a sea to wet the shore, rain enough for puddles
      varying vec4 vCol; varying vec4 vMat; varying vec3 vTile; varying vec3 vLN;
      #if PLAIN
      // One look at the grain where the full picture takes three: from whichever side the ground faces, and where it faces between two, some dots from one and some from the other.
      vec3 gDx, gDy; int gSide;
      void pickSide(vec3 w) { float r = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); gSide = r < w.x ? 0 : r < w.x + w.y ? 1 : 2; gDx = dFdx(vTile); gDy = dFdy(vTile); }
      vec4 triD(float s, vec3 w) { return gSide == 0 ? textureGrad(uDetail, vTile.yz / s, gDx.yz / s, gDy.yz / s) : gSide == 1 ? textureGrad(uDetail, vTile.xz / s, gDx.xz / s, gDy.xz / s) : textureGrad(uDetail, vTile.xy / s, gDx.xy / s, gDy.xy / s); }
      vec3 triN(float s, vec3 w, out float hgt) { vec4 a = triD(s, w); hgt = a.r; vec2 g = a.gb - 0.5; return gSide == 0 ? vec3(0.0, g) : gSide == 1 ? vec3(g.x, 0.0, g.y) : vec3(g, 0.0); }
      #else
      vec4 triD(float s, vec3 w) { return texture2D(uDetail, vTile.yz / s) * w.x + texture2D(uDetail, vTile.xz / s) * w.y + texture2D(uDetail, vTile.xy / s) * w.z; }
      vec3 triN(float s, vec3 w, out float hgt) {
        vec4 a = texture2D(uDetail, vTile.yz / s), b = texture2D(uDetail, vTile.xz / s), c = texture2D(uDetail, vTile.xy / s);
        hgt = a.r * w.x + b.r * w.y + c.r * w.z;
        return vec3(0.0, a.gb - 0.5) * w.x + vec3(b.g - 0.5, 0.0, b.b - 0.5) * w.y + vec3(c.gb - 0.5, 0.0) * w.z;
      }
      #endif
      vec3 gBump; float gRock, gSnow, gLava, gFine, gWet;
      /** Ripples the wind has made, waves across k (cycles a metre; whole numbers over 2048 m, where vTile wraps). Slope along k, and height in w. */
      vec4 ripple(vec3 k, float warp, float steep) {
        float ph = dot(vTile, k) + warp, px = length(vec2(dFdx(ph), dFdy(ph))), a = 6.28318 * ph, s = sin(a);
        // Long on the windward side, short on the lee.
        float lean = a + 0.75 * s, on = 1.0 - smoothstep(0.12, 0.4, px);
        return vec4(normalize(k) * cos(lean) * (1.0 + 0.75 * cos(a)) * steep, sin(lean)) * on;
      }
      vec3 gScarE; float gScar;
      float gPave, gGloss; vec3 gCityE;
      ${CITY_FRAG}
      #if CRATERS
      ${SCAR_PARS}
      ${SCAR_GROUND}
      #endif`,
    color: `
      {
        vec3 ln = normalize(vLN);
        vec3 w = pow(abs(ln), vec3(5.0)); w /= w.x + w.y + w.z;
        #if PLAIN
        pickSide(w);
        #endif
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
        gLava = vMat.w * (1.0 - uBrook);
        float bumpy = mix(0.6, 1.0, gRock) * (1.0 - gSnow * 0.65);
        gBump = (n0 * 0.9 * f0 + n1 * 1.3 * f1 + n2 * 1.45 * f2 + n3 * 1.3 * f3) * bumpy;
        vec3 base = vCol.rgb * vCol.rgb;
        float peb = 1.0 - smoothstep(0.16, 0.24, triD(2.0, w).a + (h2 - 0.5) * 0.5);
        float v = 1.0 + ((h0 - 0.5) * 1.0 * f0 + (h1 - 0.5) * 0.6 * f1 + (h2 - 0.5) * 0.55 * f2 + (h3 - 0.5) * 0.7 + (h4 - 0.5) * 0.6) * mix(1.0, 0.35, gSnow);
        base *= clamp(v, 0.35, 1.7);
        base = mix(base, base * vec3(1.12, 1.0, 0.84), clamp((h3 - 0.45) * 2.0, 0.0, 1.0) * (1.0 - gSnow));
        // Loose ground lies in ripples, and in longer waves under them. Two directions, so that every slope has one to show.
        float loose = (1.0 - gRock) * (1.0 - 0.55 * gSnow) * (1.0 - smoothstep(0.1, 0.5, vMat.z)) * uAir.x * (1.0 - gLava);
        if (loose > 0.02 && vd < 1500.0) {
          bool other = abs(ln.x * 0.77 + ln.z * 0.64) > 0.8;
          vec3 k1 = (other ? vec3(1210.0, 4410.0, -1480.0) : vec3(3630.0, 610.0, 3010.0)) / 2048.0, k2 = (other ? vec3(60.0, 290.0, -95.0) : vec3(240.0, 25.0, 170.0)) / 2048.0;
          float where = smoothstep(0.38, 0.58, h3 * 0.45 + h2 * 0.55);
          vec4 r1 = ripple(k1, (h2 - 0.5) * 5.0 + (h3 - 0.5) * 24.0 + (h1 - 0.5) * 0.9, 0.19), r2 = ripple(k2, (h2 - 0.5) * 0.9 + (h3 - 0.5) * 5.0, 0.13);
          r1 *= loose * where * (0.65 + 0.35 * r2.w); r2 *= loose * (0.4 + 0.6 * where);
          gBump *= 1.0 - 0.45 * loose;
          gBump += (r1.xyz - ln * dot(r1.xyz, ln)) + (r2.xyz - ln * dot(r2.xyz, ln));
          base *= 1.0 + 0.1 * r1.w + 0.07 * r2.w;
        }
        if (uWxLeaf.w > 0.0) base = mix(base, uWxLeaf.rgb * (0.3 + 2.6 * dot(base, vec3(0.3, 0.6, 0.1))), vMat.z * uWxLeaf.w * (1.0 - gSnow) * (0.8 + 0.4 * (h3 - 0.5)));
        if (uWx.y < 1e8 || uWx.z > 0.0) {
          // Snow down to where the season lets it lie, or a coat of whatever has been falling.
          float over = length(-vViewPosition - uPC) - uPR, lie = max(smoothstep(-260.0, 240.0, over - uWx.y + (h3 - 0.5) * 700.0 + (h4 - 0.5) * 500.0), uWx.z * smoothstep(1.02 - uWx.z, 1.25 - uWx.z, 0.25 + h2 * 0.6 + h1 * 0.25) * (1.0 - smoothstep(1500.0, 6000.0, vd) * 0.6));
          lie *= (1.0 - 0.9 * gRock) * (1.0 - gSnow) * (1.0 - gLava) * (uAir.y > 0.5 ? smoothstep(0.6, 2.5, over) : 1.0); base = mix(base, uWxCoat * (0.86 + 0.28 * h2), lie); gSnow = max(gSnow, lie); gBump *= 1.0 - 0.45 * lie;
        }
        // Grit: hard little edges, close to.
        base *= 1.0 + (smoothstep(0.4, 0.6, h0) - 0.5) * 0.22 * f0 * (1.0 - gSnow * 0.7);
        // Scattered stones.
        base = mix(base, base * 0.55 + 0.045, peb * f1 * 0.8 * (1.0 - gSnow) * (1.0 - vMat.z * 0.7));
        float ao = vCol.a;
        gPave = 0.0; gGloss = 0.9; gCityE = vec3(0.0);
        #if TOWNS
        cityGround(base, ao, vec4(h0, h1, h2, h3), vd);
        #endif
        gBump *= 1.0 - 0.9 * gPave; gWet = 0.0;
        if (uAir.y > 0.5 && vd < 900.0 && gPave < 0.5) {
          // The sea has just been here.
          float over = length(-vViewPosition - uPC) - uPR, wash = (1.0 - smoothstep(0.15, 1.25, over + (h2 - 0.5) * 1.1)) * (1.0 - gRock * 0.5) * (1.0 - smoothstep(500.0, 900.0, vd));
          base *= 1.0 - 0.42 * wash; gBump *= 1.0 - 0.75 * wash; gWet = 0.7 * wash;
        }
        if (uWx.x > 0.0 && vd < 1600.0 && gPave < 0.5) {
          // It has been raining. Pools where the ground is low and level, and everything a shade darker.
          float low = h2 * 0.6 + h3 * 0.4 + (h1 - 0.5) * 0.05, line = 0.73 - 0.2 * uWx.x, pool = smoothstep(line, line + 0.07, low) * (1.0 - gRock) * (1.0 - gSnow) * (1.0 - smoothstep(500.0, 1100.0, vd)), far = 1.0 - smoothstep(900.0, 1600.0, vd);
          base *= 1.0 - (0.3 + 0.25 * pool) * uWx.x * far; gBump *= 1.0 - 0.92 * pool; gWet = max(gWet, (0.1 + 0.85 * pool) * uWx.x * far);
        }
        if (uBrook > 0.5 && vMat.w > 0.02 && vd < 500.0) {
          // A brook: clear and shallow in the middle, mud at the edges.
          float water = smoothstep(0.42, 0.62, vMat.w + (h1 - 0.5) * 0.22), wash = smoothstep(0.02, 0.4, vMat.w);
          base *= 1.0 - 0.4 * wash; base = mix(base, base * vec3(0.5, 0.62, 0.66), water); gBump *= 1.0 - 0.96 * water; gWet = max(gWet, (0.95 * water + 0.1 * wash) * (1.0 - smoothstep(300.0, 500.0, vd)));
        }
        if (max(uAir.z, uWx.x) > 0.0 && gPave > 0.5 && vd < 420.0) {
          // Rain finds the low places, and stays in them. Around each the paving is only damp.
          float low = h2 * 0.62 + h3 * 0.38 + (h1 - 0.5) * 0.12, line = 0.66 - 0.17 * max(uAir.z, uWx.x), pool = smoothstep(line, line + 0.025, low), damp = smoothstep(line - 0.13, line, low), fade = 1.0 - smoothstep(250.0, 420.0, vd);
          base *= 1.0 - 0.38 * damp * fade; gBump *= 1.0 - pool; gGloss = mix(gGloss, mix(gGloss * 0.72, 0.09, pool), damp * fade); gWet = (0.95 * pool + 0.16 * damp) * fade * smoothstep(0.5, 0.9, gPave);
        }
        #if CRATERS
        if (uScarN > 0) { scorch(base, ao, gBump, vec4(h0, h1, h2, h3), vd); gPave *= 1.0 - gScar; }
        #endif
        diffuseColor.rgb = base * ao;
      }`,
    normal: `
      {
        vec3 ln = normalize(normalize(vLN) - gBump * 1.25);
        normal = normalize(mat3(modelViewMatrix) * ln);
      }`,
    rough: 'roughnessFactor = mix(mix(mix(0.97, 0.86, gRock), 0.7, gSnow) + (gFine - 0.5) * 0.16, gGloss, gPave); if (gPave < 0.5) roughnessFactor = mix(roughnessFactor, 0.3, gWet);',
    // Dry earth has no sheen, even toward a low star.
    gloss: 'mix(0.18 + 0.4 * gSnow, 1.0, max(gPave, clamp(gWet * 1.5, 0.0, 1.0)))',
    wet: 'gWet * smoothstep(0.955, 0.995, dot(normalize(mat3(modelViewMatrix) * normalize(vLN)), uUpV))',
    emissive: `
      #if CRATERS
      if (uScarN > 0) { gCityE *= pow(1.0 - gScar, 2.0); totalEmissiveRadiance += gScarE; }
      #endif
      totalEmissiveRadiance += gCityE;
      if (gLava > 0.01) {
        float h2, h3; vec3 lnw = pow(abs(normalize(vLN)), vec3(5.0)); lnw /= lnw.x + lnw.y + lnw.z;
        // A black crust in plates, and what is under it showing in the joints: two sizes of plate, and hair cracks over both.
        float b = triD(512.0, lnw).r, j = triD(37.0, lnw).r - 0.5, hair = 1.0 - smoothstep(0.0, 0.035, abs(triD(23.0, lnw).r - 0.5));
        float crack = max(max(smoothstep(0.58, 0.9, triD(210.0, lnw).a + j * 0.5), 0.75 * smoothstep(0.62, 0.95, triD(64.0, lnw).a + j * 0.6)), 0.45 * hair);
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
