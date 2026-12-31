import * as THREE from 'three';
import { makeLit, patchLit, type LitUniforms } from '../lit';
import type { World } from '../world';

/**
 * How the Other Side looks: one half of everything black, the other half white, and still water under both. The heaven, what
 * polished things see of it and the haze in the distance are the same few lines, so they always agree.
 */
/** One colour a side: hers and yours. */
export const AMBER = new THREE.Color(1, 0.56, 0.16), MINT = new THREE.Color(0.22, 1, 0.8);
/** How things are finished, packed in `aFin`. */
export const FIN = { matte: 0, chrome: 1, glow: 2, far: 3 } as const;
export const RIPPLES = 10;

export const mirrorUniforms = (detail: THREE.Texture) => ({
  uT: { value: 0 }, uDetail: { value: detail },
  /** 1: the player's half is the black one. -1: they have changed places. */ uSide: { value: 1 },
  /** Rings on the water: x, z, when, how strong. And on the pane: height, z, when, how strong. */
  uRip: { value: Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0)) }, uTap: { value: Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0)) },
  /** Whoever is by the pane, and how far back along z it has been drawn. */ uNear: { value: new THREE.Vector3(0, -99, 0) }, uPane: { value: 1 }, uKick: { value: 0 },
});
export type MirrorUniforms = ReturnType<typeof mirrorUniforms>;

/** `heaven(d)`: everything there is to see in a direction. `haze(d)`: the same, less the stars. Below the water is above it, upside down. */
const SKY = /* glsl */ `
  uniform float uT, uSide;
  const vec3 AMBER = vec3(${AMBER.toArray().map((v) => v.toFixed(3)).join(', ')}), MINT = vec3(${MINT.toArray().map((v) => v.toFixed(3)).join(', ')});
  float h31(vec3 p) { vec3 q = fract(p * 0.1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
  /** Points on the sphere of directions, the same on either side of the line. All but one of them. */
  float dots(vec3 d, float n, float few) {
    vec3 p = vec3(abs(d.x), abs(d.y), d.z) * n, c = floor(p); float a = h31(c + 7.0);
    if (a > few) return 0.0;
    vec3 o = vec3(h31(c + 1.0), h31(c + 2.0), h31(c + 3.0)) * 0.6 - 0.3; float l = length(fract(p) - 0.5 - o);
    return smoothstep(0.13, 0.03, l) * (0.3 + 0.7 * fract(a * 517.0));
  }
  vec3 haze(vec3 d) {
    float s = d.x * uSide, y = abs(d.y), w = smoothstep(0.0012, -0.0012, s);
    vec3 dark = vec3(0.0055, 0.007, 0.0115) + vec3(0.020, 0.030, 0.052) * exp(-y * 3.6) + AMBER * 0.10 * exp(-y * 21.0);
    vec3 pale = mix(vec3(2.75, 2.9, 2.92), vec3(1.5, 1.85, 1.98), smoothstep(0.0, 0.8, y)) - vec3(1.5, 0.42, 0.55) * exp(-y * 21.0);
    return mix(dark, pale, w);
  }
  vec3 heaven(vec3 d) {
    float s = d.x * uSide; vec3 c = haze(d); float st = dots(d, 46.0, 0.055) + 0.55 * dots(d, 92.0, 0.06);
    c = s > 0.0 ? c + vec3(0.9, 0.95, 1.05) * st * 1.6 : c * (1.0 - 0.85 * min(st, 1.0));
    // The line itself, all the way up and over.
    float l = abs(d.x); c += vec3(1.0) * (0.9 * smoothstep(0.0022, 0.0004, l) + 0.10 * exp(-l * 46.0));
    return c;
  }`;
export const HEAVEN = { pars: SKY.replace('uniform float uT, uSide;', 'uniform float uSide;'), frag: 'return heaven(d);' };

/** What everything solid in there is made of. `flip`: lit as it would be from under the water, for the copies that hang there. */
export function hallMaterial(u: MirrorUniforms, lit: LitUniforms, o: { bare?: boolean; /** Goes on under the water line, where nothing else does. */ deep?: boolean } = {}): THREE.MeshStandardMaterial {
  const m = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0 }), lit, {
    key: `mirror-hall${o.bare ? '-bare' : ''}`, uniforms: { ...u, uCut: { value: o.deep ? -99 : -0.04 } },
    vertPars: o.bare ? 'uniform float uSide; varying vec3 vR;' : 'uniform float uSide; attribute vec4 aCol; varying vec4 vC4; varying vec3 vR;', vertBegin: `${o.bare ? '' : 'vC4 = aCol; '}vR = vec3(position.x * uSide, position.yz);`,
    fragPars: `${SKY}\nuniform sampler2D uDetail; uniform float uCut; varying vec3 vR;${o.bare ? '\n#define vC4 vec4(0.62, 0.66, 0.7, 1.0)' : ' varying vec4 vC4;'} float gFin;
      vec3 toRealm(vec3 v) { return (vec4(v, 0.0) * viewMatrix).xyz; }`,
    color: `if (vR.y < uCut) discard; gFin = floor(vC4.a + 0.5); diffuseColor.rgb = vC4.rgb;
      { // Theirs has been out in the weather for a long time, if there were any weather.
        float old = step(vR.x * uSide, 0.0), g = texture2D(uDetail, vR.yz * vec2(0.031, 0.083) + vR.x * 0.021).r * 0.6 + texture2D(uDetail, (vR.xy + vR.zz) * 0.21).r * 0.4;
        if (gFin < 1.5) diffuseColor.rgb *= mix(1.0 + (g - 0.5) * 0.12, 0.72 + g * 0.6, old); if (gFin > 2.5) diffuseColor.rgb *= 0.55 + g * 0.9; }`,
    rough: 'roughnessFactor = gFin < 0.5 ? 0.55 : 0.2;',
    emissive: `{
      if (gFin > 1.5 && gFin < 2.5) { totalEmissiveRadiance += diffuseColor.rgb * 3.4; diffuseColor.rgb *= 0.0; }
      else { vec3 vd = normalize(vViewPosition), wn = toRealm(normal), wr = reflect(-toRealm(vd), wn); float f = pow(1.0 - clamp(dot(vd, normal), 0.0, 1.0), 4.0), k = gFin > 0.5 ? mix(0.62, 1.0, f) : 0.004 + 0.08 * f;
        totalEmissiveRadiance += (gFin > 0.5 ? heaven(normalize(wr)) * (0.35 + 0.65 * diffuseColor.rgb) : haze(normalize(wr))) * k; if (gFin > 0.5) diffuseColor.rgb *= 0.45; } }`,
  });
  finishWith(m, `{ vec3 q = toRealm(-vViewPosition); if (gFin < 0.5) gl_FragColor.rgb = max(gl_FragColor.rgb - reflectedLight.indirectSpecular * 0.85, vec3(0.0)); float l = length(q), a = gFin > 2.5 ? 0.10 : 1.0 - exp(-l * 0.0005); gl_FragColor.rgb = mix(gl_FragColor.rgb, haze(q / max(l, 0.01)), a); }`);
  return m;
}
/** One more line, at the very end of a patched shader. */
function finishWith(m: THREE.Material, glsl: string) { const was = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${glsl}`); }; }

/** The still water. What is under it is the same place upside down, so most of it is a matter of how much to let through. */
export function waterMaterial(u: MirrorUniforms, lit: LitUniforms): THREE.MeshStandardMaterial {
  const m = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.16, metalness: 0, transparent: true }), lit, {
    key: 'mirror-water', uniforms: u, vertPars: 'uniform float uSide; varying vec3 vR;', vertBegin: 'vR = vec3(position.x * uSide, position.yz);',
    fragPars: `${SKY}\nuniform sampler2D uDetail; uniform vec4 uRip[${RIPPLES}]; varying vec3 vR; float gLine; vec2 gWave;
      vec3 toRealm(vec3 v) { return (vec4(v, 0.0) * viewMatrix).xyz; }
      float hair(float d, float w) { float p = max(fwidth(d), 1e-5); return (1.0 - smoothstep(w, w + p * 1.4, abs(d))) * min(1.0, 0.35 + w / p); }`,
    color: `{
      float mine = step(0.0, vR.x * uSide); diffuseColor.rgb = mix(vec3(0.74, 0.80, 0.81), vec3(0.020, 0.024, 0.033), mine); gLine = 0.0; gWave = vec2(0.0);
      for (int i = 0; i < ${RIPPLES}; i++) { float t = uT - uRip[i].z; if (t < 0.0 || t > 3.2) continue; vec2 d = vR.xz - uRip[i].xy; float l = max(length(d), 0.001), x = l - t * 1.7, a = uRip[i].w * exp(-t * 1.5) * exp(-x * x * 22.0); gLine += a * 0.55 * (0.5 + 0.5 * cos(x * 26.0)); gWave += d / l * a * sin(x * 26.0) * 0.12; }
      if (vR.z > -232.0) gLine += hair(vR.x, 0.012) * 2.2; }`,
    normal: 'normal = normalize(normal + (viewMatrix * vec4(gWave.x, 0.0, gWave.y, 0.0)).xyz);',
    emissive: `{
      vec3 vd = normalize(vViewPosition); float mine = step(0.0, vR.x * uSide), c = clamp(dot(vd, normal), 0.0, 1.0), f = pow(1.0 - c, 3.0);
      diffuseColor.a = 1.0 - mix(mix(0.34, 0.86, f), mix(0.30, 0.80, f), mine);
      vec3 li = mix(MINT * 0.7, AMBER, mine) * gLine; if (abs(vR.x) < 0.03) li = vec3(gLine); totalEmissiveRadiance += li * 1.6; diffuseColor.a = max(diffuseColor.a, clamp(gLine, 0.0, 1.0)); }`,
  });
  // On the black half a shadow is where the light has gone to.
  finishWith(m, `{ gl_FragColor.rgb = max(gl_FragColor.rgb - reflectedLight.directSpecular * 0.99, vec3(0.0)); float full = max(dot(normal, uSunV), 0.0) * uSunE.g * diffuseColor.g * RECIPROCAL_PI, sh = full > 1e-5 ? 1.0 - clamp(reflectedLight.directDiffuse.g / full, 0.0, 1.0) : 0.0, mine = step(0.0, vR.x * uSide);
    sh *= mine * smoothstep(45.0, 24.0, length(vViewPosition)); gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.42, 0.48, 0.58), sh * 0.8); gl_FragColor.a = max(gl_FragColor.a, sh * 0.5);
    vec3 q = toRealm(-vViewPosition); float l = length(q), a = 1.0 - exp(-l * 0.0019); gl_FragColor.rgb = mix(gl_FragColor.rgb, haze(q / max(l, 0.01)), a); }`);
  return m;
}

const VERT = '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec3 vR, vW; void main() { vR = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w;\n#include <logdepthbuf_vertex>\n}';
/** Glass down the middle, there only where somebody is near it or something has touched it. */
export function paneMaterial(u: MirrorUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...u }, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VERT,
    fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\n${SKY}\nuniform vec4 uTap[${RIPPLES}]; uniform vec3 uNear; uniform float uPane; varying vec3 vR, vW;
      void main() {\n#include <logdepthbuf_fragment>
        vec2 p = vR.yz; float top = smoothstep(9.0, 2.0, p.x), a = 0.008; vec2 d = p - uNear.yz; float n = exp(-dot(d, d) * 0.35) * clamp(1.0 - uNear.x / 2.4, 0.0, 1.0); a += n * 0.10;
        float g = 0.0; for (int i = 0; i < ${RIPPLES}; i++) { float t = uT - uTap[i].z; if (t < 0.0 || t > 2.6) continue; float x = length(p - uTap[i].xy) - t * 3.4; g += uTap[i].w * exp(-t * 1.9) * exp(-x * x * 5.0) * (0.5 + 0.5 * cos(x * 17.0)); }
        a += g * 0.9; float f = 1.0 - abs(normalize(vW).x); a += 0.02 * f * f * top;
        vec3 c = mix(vec3(0.9, 1.0, 1.0), vW.x * uSide > 0.0 ? AMBER : MINT, 0.35); gl_FragColor = vec4(c * a * top * uPane, 1.0); }`,
  });
}
/** Quicksilver, standing or lying: the way in and out, and what can hold somebody who steps in it. */
export function mercuryMaterial(u: MirrorUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...u }, side: THREE.DoubleSide,
    vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec3 vR, vW, vN; void main() { vR = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz - cameraPosition; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w;\n#include <logdepthbuf_vertex>\n}',
    fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\n${SKY}\nuniform float uKick; varying vec3 vR, vW, vN;
      void main() {\n#include <logdepthbuf_fragment>
        vec3 v = normalize(vW), n = normalize(vN); if (dot(n, v) > 0.0) n = -n; float r = length(vR.xy), k = 0.05 + 0.5 * uKick;
        float s = sin(r * 7.0 - uT * 5.0) * k * exp(-r * 0.35) + 0.05 * sin(vR.x * 3.1 + uT * 0.9) + 0.05 * sin(vR.y * 2.7 - uT * 1.1); vec2 o = vR.xy / max(r, 0.01) * s + 0.04 * vec2(sin(vR.y * 5.0 + uT), cos(vR.x * 4.0 - uT));
        vec3 a = abs(n.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 1.0, 0.0), n)), b = cross(n, a); vec3 m = normalize(n + a * o.x + b * o.y), q = reflect(v, m);
        float f = pow(1.0 - clamp(-dot(v, m), 0.0, 1.0), 4.0); vec3 c = heaven(normalize(q)) * mix(0.8, 1.0, f) + vec3(0.02, 0.025, 0.03); c += vec3(0.5, 0.55, 0.6) * smoothstep(0.86, 1.0, abs(s) * 2.0) * uKick;
        gl_FragColor = vec4(c, 1.0); }`,
  });
}

/** Light for the copies under the water: the same, but the sun is below them. Call `sync` once the camera has settled. */
export class Underlight {
  readonly lit = makeLit();
  constructor(private world: World) {
    const s = world.self; for (const k of Object.keys(this.lit)) if (k !== 'uSunV') this.lit[k] = s[k]!;
  }
  /** The sun is mirrored in the water, in the axes of the picture. */
  sync() { const n = this.world.self.uUpV.value, v = this.lit.uSunV.value.copy(this.world.self.uSunV.value); v.addScaledVector(n, -2 * v.dot(n)); }
}

/**
 * Something that is already being drawn, drawn again somewhere else by a matrix: upside down in the water, or coming the other way
 * in a mirror. It borrows bones, shapes and paint, and owns nothing.
 */
export class Echo extends THREE.Object3D {
  private made = new Map<THREE.Mesh, THREE.Mesh>(); private seen = new Set<THREE.Mesh>();
  /** From the scene as it is to the scene as it is echoed. */ readonly turn = new THREE.Matrix4();
  on = true;
  /** Last thing before it is drawn: the place to say where. */ before: () => void = () => {};
  constructor(private source: () => THREE.Object3D | null | undefined, private layer = 0) { super(); this.frustumCulled = false; }
  private walk(o: THREE.Object3D) {
    if (o instanceof THREE.Mesh) {
      let m = this.made.get(o);
      if (!m) {
        m = o instanceof THREE.SkinnedMesh ? new THREE.SkinnedMesh(o.geometry, o.material) : o instanceof THREE.InstancedMesh ? new THREE.InstancedMesh(o.geometry, o.material, 0) : new THREE.Mesh(o.geometry, o.material);
        m.frustumCulled = false; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.castShadow = m.receiveShadow = false; m.layers.set(this.layer); this.made.set(o, m); this.add(m);
      }
      m.geometry = o.geometry; m.material = o.material; m.visible = true; m.renderOrder = o.renderOrder; m.matrixWorld.multiplyMatrices(this.turn, o.matrixWorld);
      // Bones already know where they are in the world, so all that is left to say is where to put them.
      if (o instanceof THREE.SkinnedMesh) { const s = m as THREE.SkinnedMesh; s.skeleton = o.skeleton; s.bindMatrix.copy(o.bindMatrix); s.bindMatrixInverse.identity(); s.matrixWorld.copy(this.turn); }
      if (o instanceof THREE.InstancedMesh) { const s = m as THREE.InstancedMesh; s.instanceMatrix = o.instanceMatrix; s.instanceColor = o.instanceColor; s.count = o.count; }
      this.seen.add(o);
    }
    for (const c of o.children) if (c.visible && !(c instanceof THREE.Light)) this.walk(c);
  }
  /** Call with the source's matrices up to date. */
  sync() { this.seen.clear(); const s = this.source(); if (s && this.on) this.walk(s); for (const [o, m] of this.made) if (!this.seen.has(o)) { m.visible = false; if (!o.parent) { this.remove(m); this.made.delete(o); } } }
  override updateMatrixWorld() { this.before(); this.sync(); }
  override updateWorldMatrix() { return false; }
  dispose() { this.clear(); this.made.clear(); this.removeFromParent(); }
}
