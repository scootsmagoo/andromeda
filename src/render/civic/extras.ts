import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { patchLit } from '../lit';
import { NOISE_GLSL } from '../shaders/common';
import { GAIN, type Stand } from './kit';

const col = (c: Rgb) => ({ value: new THREE.Color(...c) });
/** Cloth on a pole, in the wind: `w` out from the pole by `h` down. Two colours: a band of the second down the middle, along it, or by the pole. */
export function banner(s: Stand, x: number, y: number, z: number, w: number, h: number, a: number, c: Rgb, ink: Rgb, kind = 0, into: THREE.Object3D = s.root) {
  const g = new THREE.PlaneGeometry(w, h, 14, 4); g.translate(w / 2, -h / 2, 0);
  const m = patchLit(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.95 }), s.yard.body.lit, {
    key: 'civic-banner', uniforms: { uClock: s.yard.clock, uA: col(c), uB: col(ink), uKind: { value: kind }, uLong: { value: w }, uSalt: { value: (s.o.key + x * 3 + z) % 17 } },
    vertPars: 'uniform float uClock, uLong, uSalt; varying vec2 vUvB; varying float vFold;',
    vertNormal: 'float wv = uClock * 4.2 + uSalt - position.x * 6.0 / sqrt(uLong * 3.0), am = position.x / uLong; objectNormal = normalize(vec3(-cos(wv) * am * 0.9, 0.0, 1.0));',
    vertBegin: 'vUvB = uv; vFold = cos(wv) * am; transformed.z += sin(wv) * am * uLong * 0.085 + sin(wv * 0.43 + position.y) * am * uLong * 0.05; transformed.y -= am * am * uLong * (0.07 + 0.03 * sin(uClock * 0.7 + uSalt)); transformed.x *= 0.96;',
    fragPars: 'uniform vec3 uA, uB; uniform float uKind; varying vec2 vUvB; varying float vFold;',
    color: 'float bnd = uKind < 0.5 ? step(abs(vUvB.y - 0.5), 0.17) : uKind < 1.5 ? step(vUvB.x, 0.34) : step(length((vUvB - 0.5) * vec2(1.5, 1.0)), 0.26); diffuseColor.rgb = mix(uA, uB, bnd) * (0.88 + 0.12 * vFold);',
  });
  const mesh = s.add(new THREE.Mesh(g, m), into); mesh.position.set(x, y, z); mesh.rotation.y = -a; mesh.receiveShadow = true;
  return mesh;
}

/** A model of a world, big enough to walk round. `seas` 0 to 1; bands instead of land for those that have none. */
export function globe(s: Stand, x: number, y: number, z: number, r: number, c: readonly Rgb[], bands: boolean, into: THREE.Object3D = s.root, lit = 0) {
  const glow = { value: lit }, m = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.45 }), s.yard.body.lit, {
    key: 'civic-globe', uniforms: { uA: col(c[0]!), uB: col(c[1]!), uC: col(c[2]!), uBands: { value: bands ? 1 : 0 }, uLitG: glow, uSalt: { value: (x * 1.7 + r * 3.1) % 9 } },
    vertPars: 'varying vec3 vBall;', vertBegin: 'vBall = normalize(position);',
    fragPars: `uniform vec3 uA, uB, uC; uniform float uBands, uLitG, uSalt; varying vec3 vBall; ${NOISE_GLSL}
      vec3 ballCol() { vec3 p = normalize(vBall); float n = vnoise(p * 2.1 + uSalt) * 0.55 + vnoise(p * 4.7 + uSalt) * 0.3 + vnoise(p * 11.0 + uSalt) * 0.15;
        if (uBands > 0.5) { float b = sin(p.y * 13.0 + (n - 0.5) * 3.0) * 0.5 + 0.5; return mix(mix(uA, uB, b), uC, smoothstep(0.78, 1.0, sin(p.y * 31.0 + n * 5.0)) * 0.6); }
        float land = smoothstep(0.5, 0.515, n), ice = smoothstep(0.8, 0.86, abs(p.y) + (n - 0.5) * 0.25); float line = max(1.0 - smoothstep(0.0, 0.012, abs(n - 0.507)), 0.0);
        vec3 k = mix(uA * (0.7 + 0.6 * n), uB * (0.6 + 1.0 * vnoise(p * 17.0)), land); return mix(mix(k, uC, ice), uC * 0.7, line * 0.35); }`,
    color: 'vec3 bc = ballCol(); diffuseColor.rgb = bc;', emissive: 'totalEmissiveRadiance += bc * uLitG;',
  });
  const mesh = s.add(new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), m), into); mesh.position.set(x, y, z); mesh.receiveShadow = true;
  return { mesh, glow };
}

const GLOW_V = '#include <common>\n#include <logdepthbuf_pars_vertex>\nattribute float aAge; varying float vA; varying vec3 vP; varying vec2 vU; void main() { vA = aAge; vP = position; vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}';
/** Metal poured into moulds one after another every `beat` seconds, each cooling from white through red to grey until its turn comes round again. Boxes: x, y, z of the top, half sizes. */
export function cooling(s: Stand, list: readonly (readonly [number, number, number, number, number])[], beat: number, into: THREE.Object3D = s.root) {
  const pos: number[] = [], uv: number[] = [], age: number[] = [], idx: number[] = [];
  list.forEach(([x, y, z, hx, hz], i) => { const k = pos.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { pos.push(x + a * hx, y, z + b * hz); uv.push(a, b); age.push(i / list.length); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aAge', new THREE.Float32BufferAttribute(age, 1)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 120);
  return s.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uClock: s.yard.clock, uRound: { value: beat * list.length }, uGain: GAIN }, vertexShader: GLOW_V, fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform float uClock, uRound, uGain; varying float vA; varying vec3 vP; varying vec2 vU; ${NOISE_GLSL}
    void main() {
    #include <logdepthbuf_fragment>
      float t = fract(uClock / uRound - vA) * uRound, n = vnoise(vP * 1.6 + vec3(0.0, uClock * 0.05, 0.0)) * 0.6 + vnoise(vP * 5.0) * 0.4, edge = max(abs(vU.x), abs(vU.y)), T = exp(-t / 34.0) * (1.12 - 0.35 * edge * edge) - (1.0 - n) * 0.28 * smoothstep(0.0, 30.0, t);
      vec3 hot = vec3(pow(max(T, 0.0), 1.2) * 9.0, pow(max(T, 0.0), 2.6) * 5.2, pow(max(T, 0.0), 5.0) * 2.2); gl_FragColor = vec4(hot * uGain * 1.6 + vec3(0.012, 0.011, 0.01), 1.0);
    }` })), into);
}

/** Something running down: a stream of melt, or the light over a street from a lamp that is not a lamp. `r` thick at the top, falling from y to y2. */
export function stream(s: Stand, x: number, y: number, z: number, y2: number, r: number, into: THREE.Object3D = s.root) {
  const g = new THREE.CylinderGeometry(r, r * 0.6, y - y2, 9, 6, true); g.translate(0, (y + y2) / 2 - y, 0);
  const m = s.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uClock: s.yard.clock, uGain: GAIN }, vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nuniform float uClock; varying vec3 vP; void main() { vP = position; vec3 p = position; p.xz *= 1.0 + 0.22 * sin(position.y * 2.3 + uClock * 14.0) * 0.6; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);\n#include <logdepthbuf_vertex>\n}', fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform float uClock, uGain; varying vec3 vP; ${NOISE_GLSL}
    void main() {
    #include <logdepthbuf_fragment>
      float n = vnoise(vec3(vP.x * 5.0, vP.y * 0.9 + uClock * 9.0, vP.z * 5.0)); gl_FragColor = vec4(vec3(9.5, 4.6, 1.3) * (0.65 + 0.7 * n) * uGain * 1.7, 1.0);
    }` })), into);
  m.position.set(x, y, z); return m;
}

/** A shaft of light straight up from a point, for as far as anybody can see. */
export function ray(s: Stand, x: number, y: number, z: number, long: number, r: number, c: Rgb, into: THREE.Object3D = s.root) {
  const g = new THREE.PlaneGeometry(2, 1, 1, 24); g.translate(0, 0.5, 0);
  const m = s.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uOn: { value: 0 }, uC: col(c), uGain: GAIN, uR: { value: r }, uLong: { value: long }, uClock: s.yard.clock },
    vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nuniform float uR, uLong; varying vec2 vQ; void main() { vQ = vec2(position.x, uv.y); vec4 a = modelViewMatrix * vec4(0.0, uv.y * uv.y * uLong, 0.0, 1.0); vec3 d = mat3(modelViewMatrix) * vec3(0.0, 1.0, 0.0), k = normalize(cross(d, a.xyz)); float w = max(uR, 0.0016 * -a.z); a.xyz += k * position.x * w; gl_Position = projectionMatrix * a;\n#include <logdepthbuf_vertex>\n}',
    fragmentShader: '#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform vec3 uC; uniform float uOn, uGain, uClock; varying vec2 vQ; void main() {\n#include <logdepthbuf_fragment>\nfloat x = vQ.x; gl_FragColor = vec4(uC * (exp(-x * x * 9.0) + 0.5 * exp(-x * x * 90.0)) * (1.0 - vQ.y) * uOn * uGain, 0.0); }' })), into);
  m.position.set(x, y, z); m.frustumCulled = false; m.renderOrder = 5;
  return { mesh: m, on: (v: number) => { m.material.uniforms.uOn!.value = v; m.visible = v > 0.002; } };
}
