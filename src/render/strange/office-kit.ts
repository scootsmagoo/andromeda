import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { Hulk } from '../hulkkit';
import { patchLit, type LitUniforms } from '../lit';

/**
 * What the Office of Lost Property is made of: polished wood, brass, green glass, paper, and shelves without end. One material does
 * all of it. A shelf is two triangles: what stands in it is worked out behind the glass, so there can be as much as anybody likes.
 */
export const STUFF = { plaster: 'paint', floor: 'rust', wood: 'timber', brass: 'brass', glass: 'glass', lamp: 'lamp', cloth: 'cloth', paper: 'clean', shelf: 'skin' } as const;
export type Stuff = keyof typeof STUFF;
/** A lamp that has been painted into whatever stands near it. */
export interface Lamp { x: number; y: number; z: number; r: number; rgb: Rgb; /** No halo: something else shows where it is. */ dark?: boolean; /** Matters to whatever moves from this much further off. */ first?: number }

export class Works extends Hulk {
  ink(s: Stuff, c: Rgb): this { return this.mat(STUFF[s], c); }
  /** Finished, with the lamps painted in. */
  make(lamps: readonly Lamp[] = []): THREE.BufferGeometry { return bake(this, this.build(), lamps); }
  get empty() { return !this.i.length; }
}
/** Light from every lamp near each corner. No shadows: the lamps are many, and the air is full of paper. */
export function bake(k: Hulk, g: THREE.BufferGeometry, lamps: readonly Lamp[]): THREE.BufferGeometry {
  const n = k.count, L = new Float32Array(n * 3), S = 12, at = new Map<string, Lamp[]>();
  for (const l of lamps) for (let x = Math.floor((l.x - l.r) / S); x <= Math.floor((l.x + l.r) / S); x++) for (let z = Math.floor((l.z - l.r) / S); z <= Math.floor((l.z + l.r) / S); z++) { const q = `${x},${z}`; let a = at.get(q); if (!a) at.set(q, (a = [])); a.push(l); }
  if (lamps.length) for (let i = 0; i < n; i++) {
    const o = i * 3, x = k.p[o]!, y = k.p[o + 1]!, z = k.p[o + 2]!, near = at.get(`${Math.floor(x / S)},${Math.floor(z / S)}`); if (!near) continue;
    for (const l of near) { const dx = l.x - x, dy = l.y - y, dz = l.z - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d >= l.r) continue; const f = 1 - d / l.r, c = Math.max(0, (dx * k.n[o]! + dy * k.n[o + 1]! + dz * k.n[o + 2]!) / Math.max(d, 0.01)), w = (f * f * (0.2 + 0.8 * c)) / (1 + d * d * 0.07); L[o]! += l.rgb[0] * w; L[o + 1]! += l.rgb[1] * w; L[o + 2]! += l.rgb[2] * w; }
  }
  g.setAttribute('aLm', new THREE.BufferAttribute(L, 3)); return g;
}

/** Things every surface in there goes by. */
export interface OfficeAir {
  [k: string]: THREE.IUniform;
  uT: { value: number };
  /** What the distance is made of, and how thick it is. */ uHaze: { value: THREE.Color }; uThick: { value: number };
  /** How many of the shelf lamps are lit, 0 to 1; and how far the light has got when they are all being lit, metres. */ uWake: { value: number }; uWave: { value: number };
}
export const makeAir = (): OfficeAir => ({ uT: { value: 0 }, uHaze: { value: new THREE.Color(0.05, 0.042, 0.026) }, uThick: { value: 0.0016 }, uWake: { value: 0.35 }, uWave: { value: 0 } });

/** The same light as `lit`, less the ten lamps that follow the player about: for what has its own painted in. */
export const still = (lit: LitUniforms): LitUniforms => ({ ...lit, uLampN: { value: 0 } });

const SHELF = /* glsl */ `
float h21(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13 + p.y); }
vec3 wares(float h) { return h < 0.3 ? vec3(0.34, 0.22, 0.11) : h < 0.45 ? vec3(0.2, 0.07, 0.045) : h < 0.6 ? vec3(0.055, 0.12, 0.085) : h < 0.72 ? vec3(0.42, 0.36, 0.25) : h < 0.84 ? vec3(0.07, 0.085, 0.15) : h < 0.93 ? vec3(0.3, 0.16, 0.05) : vec3(0.33, 0.06, 0.07); }
/** One wall of pigeonholes: looks in past the front edge, at whatever has been put away in there. rgb, and light of its own in glowS. */
vec3 shelf(vec3 pos, vec3 n, vec3 ray, float wake, float wave, float far, out vec3 glowS) {
  vec3 t = vec3(n.z, 0.0, -n.x); vec2 p = vec2(dot(pos, t), pos.y), S = vec2(2.4, 1.55), id = floor(p / S), f = p - id * S;
  float px = max(length(dFdx(p)), length(dFdy(p))), far1 = smoothstep(0.1, 0.55, px), rz = max(-dot(ray, n), 0.06); vec2 rr = vec2(dot(ray, t), ray.y) / rz;
  vec3 wood = vec3(0.115, 0.058, 0.026), c; float h = h21(id + 0.5), edge = min(min(f.x, S.x - f.x) - 0.045, min(f.y, S.y - f.y) - 0.04);
  if (edge < 0.0) c = wood * (1.15 + 0.5 * step(f.y, 0.04));
  else {
    // Out through the back, or into a side, whichever comes first.
    vec2 e = vec2(rr.x > 0.0 ? S.x - f.x : f.x, rr.y > 0.0 ? S.y - f.y : f.y) / max(abs(rr), vec2(1e-3)); float d = min(0.85, min(e.x, e.y));
    c = wood * mix(0.62, 0.16, d / 0.85);
    float k = h < 0.42 ? 15.0 : h < 0.78 ? 3.0 : h < 0.93 ? 5.0 : 0.0, set = 0.1 + 0.2 * fract(h * 57.0);
    if (k > 0.0 && set < d) {
      vec2 q = f + rr * set; float col = floor(q.x / S.x * k), u = fract(q.x / S.x * k), v = h21(id * 7.0 + col + 0.3), tall = S.y * (k > 9.0 ? 0.5 + 0.34 * v : 0.24 + 0.52 * v);
      if (q.y < tall && v > 0.09) {
        c = wares(fract(v * 13.7 + h * 3.1)) * (0.5 + 0.5 * sqrt(max(0.0, 1.0 - (u * 2.0 - 1.0) * (u * 2.0 - 1.0)))) * (0.75 + 0.25 * q.y / S.y);
        // String round the parcels, bands on the spines, and a ticket on everything.
        if (k < 9.0) { c *= 1.0 - 0.45 * step(abs(u - 0.5), 0.02) - 0.35 * step(abs(q.y / tall - 0.55), 0.03); if (abs(u - 0.68) < 0.1 && abs(q.y / tall - 0.3) < 0.1) c = vec3(0.6, 0.52, 0.36); }
        else c = mix(c, vec3(0.5, 0.36, 0.12), 0.6 * step(abs(q.y / tall - 0.78), 0.025));
        c *= 0.95;
      }
    }
  }
  c = mix(c, vec3(0.135, 0.085, 0.045) * (0.8 + 0.4 * h21(floor(id / 3.0))), far1);
  // A lamp every so often, along every fourth shelf. Not all of them are lit.
  vec2 L = vec2(9.6, 6.2), li = floor(p / L), lp = p - (li + vec2(0.5, 0.72)) * L; float lh = h21(li + 0.25), on = step(lh, wake); on = max(on, step(far, wave)) * (0.86 + 0.14 * sin(uT * (1.0 + lh * 3.0) + lh * 40.0)); float crest = (far - wave) / (6.0 + wave * 0.12); on += step(0.5, wave) * 1.5 * exp(-crest * crest);
  float pool = exp(-dot(lp * vec2(0.42, 0.5), lp * vec2(0.42, 0.5))) * on + 0.12 * wake; glowS = c * vec3(1.0, 0.74, 0.42) * pool * 3.4;
  float r = length(lp * vec2(0.8, 1.6)), w = max(0.2, px * 0.8); glowS += vec3(1.0, 0.66, 0.3) * on * 5.0 * smoothstep(w, w * 0.4, r) * min(1.0, 0.05 / (w * w) + 0.12);
  return c;
}`;

/** One for things that stay where they are (`lit` from `still`), another for things that move. */
export function officeMat(lit: LitUniforms, detail: THREE.Texture, air: OfficeAir, o: { shelves?: boolean; wave?: string; pars?: string; key?: string } = {}): THREE.MeshStandardMaterial {
  const m = patchLit(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 }), lit, {
    key: `office${o.shelves ? '-s' : ''}${o.key ?? ''}`, uniforms: { uDetail: { value: detail }, ...air },
    vertPars: `attribute vec2 aSk; attribute vec3 aLm; varying vec3 vRP, vRN, vLm, vEye${o.shelves ? ', vLook' : ''}; varying float vK; uniform float uT; ${o.pars ?? ''}`,
    vertBegin: `vRP = position; vRN = normal; vLm = aLm; vK = aSk.x; ${o.wave ?? ''} { vec4 wp = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n wp = instanceMatrix * wp;\n#endif\n vEye = (modelMatrix * wp).xyz; ${o.shelves ? 'vLook = transpose(mat3(modelMatrix)) * vEye;' : ''} }`,
    fragPars: /* glsl */ `varying vec3 vRP, vRN, vLm, vEye${o.shelves ? ', vLook' : ''}; varying float vK; uniform sampler2D uDetail; uniform float uT, uThick, uWake, uWave; uniform vec3 uHaze; float ofR = 0.8, ofM = 0.0, ofW = 0.0; vec3 ofG = vec3(0.0);
      ${o.shelves ? SHELF : ''}`,
    color: /* glsl */ `{
      float kd = floor(vK + 0.5); vec3 rn = vRN / max(length(vRN), 1e-4), an = abs(rn), base = diffuseColor.rgb; float far = length(vEye);
      vec2 q = an.y > 0.7 ? vRP.zx : an.x > an.z ? vRP.zy : vRP.xy; vec3 d1 = texture2D(uDetail, q / 2.3).rgb;
      if (kd < 0.5) base *= 0.82 + 0.36 * d1.r;
      else if (kd < 1.5) {
        // Linoleum, in squares, worn pale down the middle where people have queued.
        vec2 c = vRP.xz / 1.5; float ch = mod(floor(c.x) + floor(c.y), 2.0), sm = 1.0 - smoothstep(0.1, 0.5, max(length(dFdx(c)), length(dFdy(c)))); vec2 e = min(fract(c), 1.0 - fract(c)); float wear = texture2D(uDetail, vRP.xz / 19.0).r;
        base = mix(base * 0.72, base * mix(0.72, 1.45, ch), sm) * (0.72 + 0.6 * wear); base *= 1.0 - 0.5 * sm * smoothstep(0.02, 0.008, min(e.x, e.y)); ofR = 0.35 + 0.3 * wear; ofW = 0.5 * smoothstep(0.8, 0.98, rn.y) * (1.2 - wear);
      } else if (kd < 2.5) { vec3 g = texture2D(uDetail, vec2(q.x / 3.1, q.y / 0.33)).rgb, g2 = texture2D(uDetail, vec2(q.x / 0.35, q.y / 3.1)).rgb; float gr = an.y > 0.7 || an.x + an.z > 1.3 ? g.r : g2.r; base *= 0.55 + 0.9 * gr; ofR = 0.42; ofM = 0.12; }
      else if (kd < 3.5) { base *= 0.8 + 0.4 * d1.g; ofR = 0.3; ofM = 1.0; }
      else if (kd < 4.5) { ofG = base * 0.9; ofM = 0.5; ofR = 0.2; }
      else if (kd < 5.5) { ofG = base * 3.2; base *= 0.2; }
      else if (kd < 6.5) base *= 0.72 + 0.4 * texture2D(uDetail, q / 0.31).g + 0.12 * sin(q.x * 70.0) * sin(q.y * 70.0) * (1.0 - smoothstep(3.0, 14.0, far));
      else if (kd < 7.5) base *= 0.9 + 0.2 * d1.r;
      ${o.shelves ? 'else { vec3 gs; base = shelf(vRP, rn, vLook / max(far, 0.01), uWake, uWave, far, gs); ofG = gs; ofR = 0.9; }' : ''}
      diffuseColor.rgb = base; }`,
    rough: 'roughnessFactor = ofR;',
    // Brass has nothing much to reflect in a room this dark, so it is told: a warm lamp overhead, and the shelves all round.
    emissive: /* glsl */ `{ totalEmissiveRadiance += ofG + diffuseColor.rgb * vLm * 0.3183;
      if (ofM > 0.0) { vec3 v = normalize(vViewPosition), r = reflect(-v, normal); float u = dot(r, uUpV), fr = 1.0 - max(dot(v, normal), 0.0), hot = smoothstep(0.55, 0.95, u) + 0.35 * smoothstep(0.1, 0.0, abs(u + 0.12)); float li = clamp(dot(vLm + lampAt(-vViewPosition, normal), vec3(0.3)), 0.05, 2.5); totalEmissiveRadiance += mix(vec3(0.3, 0.26, 0.2), diffuseColor.rgb, min(ofM, 1.0)) * ofM * li * (hot * 1.1 + 0.12 + 0.3 * fr * fr); } }`,
    wet: 'ofW',
  });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { base.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '{ float d = length(vEye); outgoingLight = mix(outgoingLight, uHaze, 1.0 - exp(-d * uThick)); }\n#include <opaque_fragment>'); };
  return m;
}

/** What the picture had in it already, and how far off it was: things that are added over it go behind what they are behind. */
const seen: Record<string, THREE.IUniform> = { uDepth: { value: null }, uLogFar: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) } };
export const sees = (u: Record<string, THREE.IUniform>) => { Object.assign(seen, u); };
/** Things that are added over the picture need the same idea of depth as the picture has. */
export const glowMat = (uniforms: Record<string, THREE.IUniform>, vertPars: string, vert: string, fragPars: string, frag: string, side: THREE.Side = THREE.DoubleSide) => new THREE.ShaderMaterial({
  uniforms: { ...uniforms, ...seen }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side,
  vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\n${vertPars}\nvoid main() { ${vert}\n#include <logdepthbuf_vertex>\n}`,
  fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform highp sampler2D uDepth; uniform float uLogFar; uniform vec2 uRes;\n${fragPars}\nvoid main() {\n#include <logdepthbuf_fragment>\n float gone = (exp2(texture2D(uDepth, gl_FragCoord.xy / uRes).r * uLogFar) - 1.0) - 1.0 / gl_FragCoord.w; if (gone < 0.0) discard;\n${frag}\n gl_FragColor.rgb *= min(1.0, gone * 4.0); }`,
});

/** A soft light round every lamp: one draw for all of them. `size` is metres across. */
export function halos(list: readonly { x: number; y: number; z: number; size: number; rgb: Rgb }[], k: THREE.IUniform = { value: 1 }): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((l) => [l.x, l.y, l.z]), 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(list.flatMap((l) => [...l.rgb, l.size]), 4));
  const m = new THREE.Points(g, glowMat({ uK: k, uH: { value: 900 } }, 'attribute vec4 aC; varying vec3 vC; uniform float uK, uH;', 'vec4 v = modelViewMatrix * vec4(position, 1.0); v.xyz *= max(0.0, 1.0 - 0.35 / max(length(v.xyz), 0.4)); gl_Position = projectionMatrix * v; float d = max(-v.z, 0.1), s = aC.w * projectionMatrix[1][1] * uH * 0.5 / d; gl_PointSize = clamp(s, 2.0, 420.0); vC = aC.rgb * uK * min(1.0, s * s / 4.0) * smoothstep(0.5, 3.0, d) * exp(-d * 0.0022);',
    'varying vec3 vC;', 'vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float a = (1.0 - r) * (1.0 - r); gl_FragColor = vec4(vC * (a * a * 0.6 + 0.12 * a), 1.0);'));
  m.onBeforeRender = (r) => { m.material.uniforms.uH!.value = r.getDrawingBufferSize(size).y; };
  m.frustumCulled = false; m.renderOrder = 6; return m;
}
const size = new THREE.Vector2();
