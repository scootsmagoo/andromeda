import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { LIT_PARS } from '../shaders/common';
import type { LitUniforms } from '../lit';
import { FULL, strutt } from '../strutt';
import { MARK } from './insignia-glsl';

const LOG_V = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', LOG_F = '#include <common>\n#include <logdepthbuf_pars_fragment>\n';
const glow = (u: Record<string, THREE.IUniform>, vertexShader: string, fragmentShader: string) => new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: LOG_V + vertexShader, fragmentShader: LOG_F + fragmentShader });
/** What hangs in the air over a square after dark: the mark, or his profile, made of light and a good deal of dust; or whatever the ward would sooner look at. */
export class Ghost {
  readonly mesh: THREE.Mesh; private u; private tex: THREE.CanvasTexture; private mat: THREE.ShaderMaterial;
  constructor(lit: LitUniforms) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); const W = '#fff'; strutt(g, 26, 14, 2.1, { ...FULL, back: '#000', skin: '#d8d8d8', shade: '#707070', hair: W, cloth: '#9a9a9a', trim: W, dark: '#303030', red: '#555' }, 'profile', 'proud', 0.8); this.tex = new THREE.CanvasTexture(c);
    this.u = { ...lit, uT: { value: 0 }, uK: { value: 0 }, uBad: { value: 0 }, uWhat: { value: 0 }, uInk: { value: new THREE.Color(1, 0.2, 0.12) }, uTwo: { value: new THREE.Color(1, 0.75, 0.4) }, uFace: { value: this.tex } };
    // Nine sheets, a hand apart: from the side there is something there.
    const p: number[] = [], a: number[] = [], ix: number[] = []; for (let i = 0; i < 9; i++) { const z = (i / 8) * 2 - 1, o = i * 4; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { p.push(x, y, z * 0.09); a.push(z); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    // And the light it comes up on.
    const o = p.length / 3; for (let i = 0; i <= 20; i++) { const t = (i / 20) * 6.2832; p.push(Math.cos(t) * 0.1, -2.0, Math.sin(t) * 0.1, Math.cos(t) * 0.95, -0.9, Math.sin(t) * 0.4); a.push(2, 3); if (i < 20) ix.push(o + i * 2, o + i * 2 + 1, o + i * 2 + 3, o + i * 2, o + i * 2 + 3, o + i * 2 + 2); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('aZ', new THREE.Float32BufferAttribute(a, 1)); G.setIndex(ix); G.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.6);
    this.mat = glow(this.u, 'attribute float aZ; varying vec2 vP; varying float vZ; void main() { vP = position.xy; vZ = aZ; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}', /* glsl */ `varying vec2 vP; varying float vZ; uniform float uT, uK, uBad, uWhat; uniform vec3 uInk, uTwo; uniform sampler2D uFace; ${MARK}
      void main() {
      #include <logdepthbuf_fragment>
        if (vZ > 1.5) { float f = (vZ - 2.0); gl_FragColor = vec4(mix(uTwo, uInk, f) * uK * 0.05 * (1.0 - f) * (0.8 + 0.2 * sin(uT * 7.0)), 1.0); return; }
        vec2 p = vP; float row = floor(p.y * 22.0), tick = floor(uT * 8.0), cut = uBad * step(0.72, h21(vec2(row, tick))); p.x += (h21(vec2(tick, row)) - 0.5) * 0.5 * cut;
        float soft = clamp(fwidth(p.x) + fwidth(p.y), 0.01, 0.3), e = 0.0, f = 0.0; if (uWhat < 0.5) { vec3 m = markAt(p, soft); e = m.y; f = m.x * 0.1; } else if (uWhat < 1.5) { if (max(abs(p.x), abs(p.y)) < 1.0) e = texture2D(uFace, p * 0.5 + 0.5).r; e *= e; } else e = doodle(p, uWhat - 2.0, soft);
        float scan = 0.55 + 0.45 * sin(p.y * 95.0 - uT * 5.0), dust = 0.75 + 0.5 * h21(floor(p * 70.0) + tick * 0.13), dark = uBad > 0.0 ? step(uBad * 0.5, h21(vec2(tick, 3.0))) : 1.0;
        float mid = 1.0 - abs(vZ) * 0.7; gl_FragColor = vec4(mix(uTwo, uInk, abs(vZ)) * (e * 0.34 + f * 0.25) * mid * mix(1.0, scan * dust, 1.0 - smoothstep(0.02, 0.1, soft)) * dark * uK, 1.0);
      }`);
    this.mesh = new THREE.Mesh(G, this.mat); this.mesh.visible = false; this.mesh.renderOrder = 4;
  }
  /** `what`: 0 the mark, 1 his face, 2 and on something of the ward's. `k` how bright. */
  set(t: number, k: number, what: number, bad: number, a: Rgb, b: Rgb) { const u = this.u; u.uT!.value = t % 3600; u.uK!.value = k; u.uWhat!.value = what; u.uBad!.value = bad; (u.uInk!.value as THREE.Color).setRGB(...a); (u.uTwo!.value as THREE.Color).setRGB(...b); this.mesh.visible = k > 0.005; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mat.dispose(); this.tex.dispose(); }
}
/** Four searchlights that between them draw the mark on the clouds, each a side of it. All in one mesh whose middle is the cloud. */
export class Beams {
  readonly mesh: THREE.Mesh; private u; private mat: THREE.ShaderMaterial;
  constructor(lit: LitUniforms, readonly high = 1500, readonly big = 360) {
    this.u = { ...lit, uT: { value: 0 }, uK: { value: 0 }, uAway: { value: 0 } }; const p: number[] = [], a: number[] = [], ix: number[] = [], S = big, feet = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const;
    p.push(-S * 1.3, 0, -S * 1.3, S * 1.3, 0, -S * 1.3, S * 1.3, 0, S * 1.3, -S * 1.3, 0, S * 1.3); a.push(-1.3, -1.3, 2, 1.3, -1.3, 2, 1.3, 1.3, 2, -1.3, 1.3, 2); ix.push(0, 1, 2, 0, 2, 3);
    // Two crossed blades to a beam, wide at the top.
    for (const [x, z] of feet) for (const q of [0, 1]) { const fx = x * 620, fz = z * 620, tx = x * S * 0.5, tz = z * S * 0.5, l = Math.hypot(x, z), nx = q ? x / l : -z / l, nz = q ? z / l : x / l, o = p.length / 3; for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]] as const) { const w = t ? S * 0.26 : 5; p.push((t ? tx : fx) + nx * w * s, t ? 0 : -high, (t ? tz : fz) + nz * w * s); a.push(s, t, 0); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('aQ', new THREE.Float32BufferAttribute(a, 3)); G.setIndex(ix); G.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -high / 2, 0), high);
    this.mat = glow(this.u, 'attribute vec3 aQ; varying vec3 vQ; void main() { vQ = aQ; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}', /* glsl */ `varying vec3 vQ; uniform float uT, uK, uAway; ${LIT_PARS}\n${MARK}
      void main() {
      #include <logdepthbuf_fragment>
        if (vQ.z > 1.0) { vec2 p = vQ.xy; float n = 0.75 + 0.25 * sin(p.x * 5.0 + uT * 0.05 + 2.0 * sin(p.y * 3.1 - uT * 0.03)) + 0.18 * sin(p.y * 13.0 + 3.0 * sin(p.x * 7.0 + uT * 0.07)); vec3 m = markAt(vec2(p.x, p.y), 0.035), h = markAt(p * 0.92, 0.3); gl_FragColor = vec4(vec3(1.0, 0.82, 0.62) * max(0.0, m.y * 0.9 + h.x * 0.07) * max(n, 0.0) * uK, 1.0); return; }
        float s = 1.0 - abs(vQ.x); gl_FragColor = vec4(vec3(1.0, 0.86, 0.7) * s * s * uK * mix(0.5, 0.035, sqrt(clamp(vQ.y, 0.0, 1.0))) * (1.0 - smoothstep(0.93, 1.0, vQ.y)), 1.0);
      }`);
    this.mesh = new THREE.Mesh(G, this.mat); this.mesh.visible = false; this.mesh.renderOrder = 3;
  }
  set(t: number, k: number) { this.u.uT!.value = t % 3600; this.u.uK!.value = k; this.mesh.visible = k > 0.004; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mat.dispose(); }
}
