import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { FxFollow } from '../life-mesh';
import { patchLit, type LitUniforms } from '../lit';
import type { PlanetBody } from '../planet';
import { DEPTH_GLSL, LIT_PARS } from '../shaders/common';
import type { World } from '../world';

/** What marvels are made of: one stuff for all that stands, one for all that runs, one for leaves. */
export interface MarvelUniforms extends Record<string, THREE.IUniform> { uDetail: { value: THREE.Texture }; uTime: { value: number }; /** How strong light of its own looks to an eye used to the day or the night. */ uDim: { value: number }; /** How brightly whatever glows is glowing, 1 usual; and its colour where the stuff itself has none. */ uGlow: { value: number }; uHue: { value: THREE.Color }; /** What lies on top of everything: colour, and how much. */ uLie: { value: THREE.Vector4 }; /** A spot that is lit up: where, and how far round. */ uSpot: { value: THREE.Vector4 }; uWind: { value: number } }
export const marvelUniforms = (detail: THREE.Texture, lie: THREE.Vector4, hue: Rgb): MarvelUniforms => ({ uDetail: { value: detail }, uTime: { value: 0 }, uDim: { value: 1 }, uGlow: { value: 1 }, uHue: { value: new THREE.Color(...hue) }, uLie: { value: lie }, uSpot: { value: new THREE.Vector4(0, 0, 0, 0) }, uWind: { value: 0.4 } });

export function solidMaterial(lit: LitUniforms, u: MarvelUniforms): THREE.MeshStandardMaterial {
  return patchLit(new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: THREE.DoubleSide }), lit, {
    key: 'marvel-solid', uniforms: u,
    vertPars: 'attribute vec4 aC, aM; varying vec4 vC, vM; varying vec3 vP, vNo;',
    vertBegin: `vC = aC; vM = aM; vP = position; vNo = normal;
      #ifdef USE_INSTANCING
      vP *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vP += vec3(37.0, 11.0, 23.0) * float(gl_InstanceID);
      #endif`,
    fragPars: `varying vec4 vC, vM; varying vec3 vP, vNo; uniform sampler2D uDetail; uniform float uTime, uDim, uGlow; uniform vec3 uHue; uniform vec4 uLie, uSpot; uniform mat4 modelViewMatrix;
      float gThin, gR, gWet; vec3 gB, gE;
      vec4 tri(float s, float t, vec3 w) { vec3 q = vP / s; q.y /= t; return texture2D(uDetail, q.zy) * w.x + texture2D(uDetail, q.xz) * w.y + texture2D(uDetail, q.xy) * w.z; }
      vec3 bump(float s, float t, vec3 w) { vec3 q = vP / s; q.y /= t; vec3 a = texture2D(uDetail, q.zy).rgb, b = texture2D(uDetail, q.xz).rgb, c = texture2D(uDetail, q.xy).rgb; return vec3(0.0, a.b - 0.5, a.g - 0.5) * w.x + vec3(b.g - 0.5, 0.0, b.b - 0.5) * w.y + vec3(c.gb - 0.5, 0.0) * w.z; }`,
    color: `{
      float k = floor(vM.x * 8.5 + 0.5), face = gl_FrontFacing ? 1.0 : -1.0; vec3 base = vC.rgb * vC.rgb, n = vNo / max(length(vNo), 1e-4) * face, w = abs(n); w *= w; w *= w; w /= max(w.x + w.y + w.z, 1e-4);
      float dist = length(vViewPosition), near = 1.0 - smoothstep(14.0, 70.0, dist), mid = 1.0 - smoothstep(90.0, 420.0, dist), wall = 1.0 - w.y, ao = vM.y, glow = vC.a;
      gThin = 0.0; gR = 0.93; gWet = 0.0; gB = vec3(0.0); gE = vec3(0.0);
      vec4 A = tri(131.0, 1.0, w), B = tri(29.0, 1.0, w), C = tri(6.1, 1.0, w), D = tri(1.3, 1.0, w); vec3 lit = base;
      if (k < 0.5) { float h = vP.y + (A.r - 0.5) * 34.0, band = texture2D(uDetail, vec2(h / 61.0, 0.37)).r, thin = texture2D(uDetail, vec2(h / 9.0, 0.71)).r; base *= (0.5 + 0.9 * A.r) * (0.68 + 0.64 * B.r) * mix(1.0, 0.72 + 0.56 * C.r, mid) * mix(1.0, 0.8 + 0.4 * D.r, near); base *= mix(1.0, (0.55 + 0.9 * band) * mix(1.0, 0.72 + 0.56 * thin, mid), wall * 0.85);
        gB = bump(29.0, 1.0, w) * 1.3 + bump(6.1, 1.0, w) * 1.0 * mid + bump(1.3, 1.0, w) * 0.7 * near + vec3(0.0, thin - 0.5, 0.0) * wall * 0.5 * mid; }
      else if (k < 1.5) { vec4 a = tri(17.0, 7.0, w), b = tri(4.3, 6.0, w); float deep = smoothstep(0.62, 0.3, a.r * 0.6 + b.r * 0.4); base *= (0.6 + 0.7 * A.r) * mix(1.0, 0.34, deep * wall) * (0.8 + 0.4 * b.r) * mix(1.0, 0.8 + 0.4 * D.r, near); gB = bump(17.0, 7.0, w) * 1.6 + bump(4.3, 6.0, w) * 1.1 * mid + bump(1.3, 2.0, w) * 0.5 * near; }
      else if (k < 2.5) { float crack = 1.0 - smoothstep(0.0, 0.05, abs(A.r + (B.r - 0.5) * 0.3 - 0.5)), fine = (1.0 - smoothstep(0.0, 0.04, abs(C.r + (D.r - 0.5) * 0.2 - 0.5))) * mid, deep = smoothstep(0.3, 0.7, B.g * 0.6 + A.g * 0.4); base = mix(base, base * vec3(0.26, 0.6, 0.84), 0.25 + 0.6 * deep); base = mix(base, vec3(0.7, 0.84, 0.9), crack * 0.4 + fine * 0.3); gThin = 0.5; gR = 0.16 + 0.35 * C.r; gB = bump(29.0, 1.0, w) * 0.8 + bump(6.1, 1.0, w) * 0.4 * mid; }
      else if (k < 3.5) { float h = vP.y * 1.1 + (C.r - 0.5) * 2.0, rib = texture2D(uDetail, vec2(h / 3.0, 0.2)).r; base *= (0.74 + 0.5 * B.r) * (0.84 + 0.32 * C.r) * mix(1.0, 0.72 + 0.5 * rib, wall * mid); gR = 0.42 + 0.3 * C.r; gB = bump(6.1, 3.0, w) * 0.7 * mid + bump(1.3, 2.0, w) * 0.4 * near; gThin = 0.12; }
      else if (k < 4.5) { base *= (0.55 + 0.8 * B.r) * (0.7 + 0.6 * C.r) * mix(1.0, 0.6 + 0.8 * D.r, near); gB = bump(6.1, 1.0, w) * 0.8 * mid + bump(1.3, 1.0, w) * 0.9 * near; gR = 0.97; gThin = 0.1; }
      else if (k < 5.5) { float fr = 1.0 - abs(dot(normalize(vViewPosition), normalize(vNormal))), vein = smoothstep(0.04, 0.0, abs(B.g + (A.r - 0.5) * 0.6 - 0.5)); base *= (0.5 + 0.5 * B.r) * 0.75; base = mix(base, base * 2.2 + vec3(0.3, 0.34, 0.36), fr * fr * 0.55); base = mix(base, base * 3.0 + 0.02, vein * 0.5); gR = 0.05 + 0.13 * C.r; gThin = 0.45; gB = bump(29.0, 1.0, w) * 0.45 + bump(6.1, 1.0, w) * 0.12 * mid; }
      else if (k < 6.5) { vec2 q = vP.xz; vec2 a = texture2D(uDetail, q * 0.11 + uTime * vec2(0.013, 0.009)).gb, b = texture2D(uDetail, q * 0.31 - uTime * vec2(0.021, 0.017)).gb, t = a + b - 1.0; gB = vec3(t.x, 0.0, t.y) * 0.24; gR = 0.06; gWet = 0.75; base *= 0.8 + 0.4 * A.r; }
      else { float pit = smoothstep(0.42, 0.3, C.r), worn = smoothstep(0.5, 0.75, B.r); base *= (0.6 + 0.7 * B.r) * (1.0 - 0.5 * pit); base = mix(base, vec3(0.2, 0.09, 0.04), worn * 0.5); gR = 0.35 + 0.4 * C.r; gB = bump(6.1, 1.0, w) * 0.8 + bump(1.3, 1.0, w) * 0.5 * near; }
      float up = smoothstep(0.42, 0.86, n.y + (B.r - 0.5) * 0.5 + (C.r - 0.5) * 0.35), lies = up * smoothstep(1.0 - uLie.w * vM.z, 1.25 - uLie.w * vM.z, B.g * 0.5 + A.r * 0.5 + 0.25) * step(0.01, vM.z); base = mix(base, uLie.rgb * (0.66 + 0.7 * C.r) * mix(1.0, 0.7 + 0.6 * D.r, near), lies); gR = mix(gR, 0.95, lies); gThin *= 1.0 - lies;
      float sp = uSpot.w > 0.0 ? max(0.0, 1.0 - length(vP - uSpot.xyz) / uSpot.w) : 0.0;
      if (glow > 0.003 || sp > 0.0) { vec3 h = mix(uHue, lit * 3.0, step(4.5, k) * (1.0 - step(5.5, k)) * 0.0); gE = h * (glow * glow * 9.0 * uGlow * (0.6 + 0.8 * C.r) + sp * sp * 1.6) * uDim * (1.0 - lies * 0.7); }
      base *= 0.25 + 0.75 * ao; diffuseColor.rgb = clamp(base, 0.0, 1.0); gThin *= 0.4 + 0.6 * ao;
    }`,
    normal: '{ vec3 b = mat3(modelViewMatrix) * gB; vec3 q = normal - b * 0.85; if (dot(q, q) > 1e-6) normal = normalize(q); }',
    rough: 'roughnessFactor = clamp(gR, 0.05, 1.0);', thin: 'gThin', gloss: '(gR < 0.5 ? 1.0 : 0.25)', emissive: 'totalEmissiveRadiance += gE;', wet: 'gWet * smoothstep(0.9, 0.99, vNo.y)',
  });
}

/** Leaves, blades and fronds by the thousand: one tuft, many times over. `uv.y` is how far from its root a corner is, for the wind. */
export function leafMaterial(lit: LitUniforms, u: MarvelUniforms, back: Rgb): THREE.MeshStandardMaterial {
  return patchLit(new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0, side: THREE.DoubleSide }), lit, {
    key: 'marvel-leaf', uniforms: { ...u, uBack: { value: new THREE.Color(...back) } },
    vertPars: 'attribute vec3 aTint; uniform float uTime, uWind; varying vec3 vT; varying vec2 vU; varying float vSh;',
    vertBegin: `vT = aTint; vU = uv; vSh = 0.35 + 0.65 * clamp(length(position) * 1.1, 0.0, 1.0);
      #ifdef USE_INSTANCING
      { vec3 o = instanceMatrix[3].xyz; float h = dot(o, vec3(0.031, 0.043, 0.027)); transformed += vec3(0.3, 0.55, 0.24) * uv.y * (0.05 + 0.16 * uWind) * (sin(uTime * 1.1 + h * 6.0 + position.x * 2.0) * 0.7 + sin(uTime * 2.7 + h * 17.0 + position.z * 4.0) * 0.3); }
      #endif`,
    fragPars: 'varying vec3 vT; varying vec2 vU; varying float vSh; uniform vec3 uBack, uHue; uniform float uGlow, uDim;',
    color: `{ float rib = smoothstep(0.06, 0.0, abs(vU.x - 0.5)); vec3 c = vT * vSh * (0.8 + 0.35 * vU.y); c = mix(c, c * 1.5 + 0.01, rib * 0.5); if (!gl_FrontFacing) c = mix(c, uBack, 0.35); diffuseColor.rgb = clamp(c, 0.0, 1.0); }`,
    thin: '0.7', emissive: 'totalEmissiveRadiance += uHue * uGlow * uDim * 0.02 * vU.y * vU.y;',
  });
}

/** What runs, falls or hangs in the air: sheets with a way they go. `uv` is metres across and along, `aF` how fast, how thick (0 to 1), how far in from its edge (0 at the edge to 1), and how much it is torn. */
export class Flow {
  pos: number[] = []; uv: number[] = []; f: number[] = []; idx: number[] = []; private sky: FxFollow | null = null; private geo: THREE.BufferGeometry | null = null; private mat: THREE.ShaderMaterial | null = null; mesh: THREE.Mesh | null = null; readonly u = { uMul: { value: 1 }, uTint: { value: new THREE.Color(0.85, 0.93, 1) }, uHot: { value: 0 }, uTime: { value: 0 }, uDimF: { value: 1 }, uSolid: { value: 0 } };
  sheet(nu: number, nv: number, fn: (u: number, v: number) => { p: readonly [number, number, number]; uv: readonly [number, number]; speed: number; a: number; edge?: number; torn?: number }) { const at = this.pos.length / 3, W = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = fn(i / nu, j / nv); this.pos.push(...q.p); this.uv.push(...q.uv); this.f.push(q.speed, q.a, q.edge ?? Math.min(1, Math.min(i, nu - i) / nu * 5), q.torn ?? 0.5); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = at + j * W + i; this.idx.push(a, a + 1, a + W + 1, a, a + W + 1, a + W); } }
  make(world: World, body: PlanetBody, at: THREE.Vector3, q: THREE.Quaternion) {
    const g = (this.geo = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('aF', new THREE.Float32BufferAttribute(this.f, 4)); g.setIndex(this.idx); g.computeBoundingSphere(); this.pos = []; this.uv = []; this.f = []; this.idx = [];
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...body.lit, ...world.pipe.depthUniforms, uDetail: { value: world.tex.detail }, ...this.u }, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec4 aF; varying vec4 vF; varying vec2 vU; varying vec3 vP; void main() { vF = aF; vU = uv; vec4 v = modelViewMatrix * vec4(position, 1.0); vP = v.xyz; gl_Position = projectionMatrix * v; }',
      fragmentShader: /* glsl */ `varying vec4 vF; varying vec2 vU; varying vec3 vP; uniform vec2 uRes; uniform sampler2D uDetail; uniform vec3 uTint; uniform float uMul, uHot, uTime, uDimF, uSolid;
        ${LIT_PARS}
        ${DEPTH_GLSL}
        void main() {
          float gap = viewDepth(gl_FragCoord.xy / uRes) + vP.z; if (gap < 0.0 || vP.z > -0.05) discard;
          float y = vU.y - uTime * vF.x, a = texture2D(uDetail, vec2(vU.x / 19.0, y / 83.0)).r, b = texture2D(uDetail, vec2(vU.x / 5.3 + 0.3, y / 31.0)).r, c = texture2D(uDetail, vec2(vU.x / 1.7, y / 11.0)).r, d = texture2D(uDetail, vec2(vU.x / 47.0 + 0.6, y / 140.0)).r;
          float n = a * 0.34 + b * 0.3 + c * 0.14 + d * 0.22, body = smoothstep(0.5 - 0.42 * vF.y, 0.72 - 0.3 * vF.y, n + (vF.z - 1.0) * 0.5 * (0.4 + vF.w)), alpha = clamp(body * (0.25 + 0.75 * vF.y) * smoothstep(0.0, 0.25, vF.z) * uMul, 0.0, 1.0); alpha = mix(alpha, step(0.02, vF.y) * smoothstep(0.0, 0.1, vF.z + n * 0.3 - 0.15), uSolid) * smoothstep(0.0, 1.5, gap + uSolid * 1.5); if (alpha < 0.003) discard;
          vec3 E = sunAt(vP), S = skyAt(vP, vec3(0.0, 1.0, 0.0)); float back = pow(max(dot(normalize(vP), uSunV), 0.0), 5.0), white = smoothstep(0.4, 0.68, n);
          vec3 L = E * (0.15 + 0.5 * back) * (0.55 + 0.7 * white) + S * (0.3 + 0.25 * white) + vec3(0.01, 0.011, 0.013), col = uTint * L * 1.3;
          if (uHot > 0.0) { float h = smoothstep(0.62, 0.4, n); col = mix(vec3(0.03, 0.022, 0.02) * (E * 0.25 + S * 0.3), vec3(1.0, 0.2, 0.025) * 3.2 * uHot + vec3(1.0, 0.6, 0.15) * h * h * h * 5.0 * uHot, 0.15 + 0.85 * h) * mix(1.0, uDimF, 0.5); }
          gl_FragColor = vec4(col * alpha, alpha);
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.renderOrder = 3; this.mesh.position.copy(at); this.mesh.quaternion.copy(q); this.sky = new FxFollow(body.group); this.sky.add(this.mesh); world.fx.add(this.sky);
  }
  dispose() { this.sky?.removeFromParent(); this.geo?.dispose(); this.mat?.dispose(); this.sky = null; }
}
