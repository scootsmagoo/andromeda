import * as THREE from 'three';
import { Rng } from '../../core/rng';
import type { Rgb } from '../../core/math';
import { ARENA, tierAt } from '../../universe/capital/pleasure/forms';
import { put, type Works } from '../civic/live';

/** Nine thousand people on four square stands: two triangles each, all moved by the card. They sit, get up, wave, and hold up cards that make words. */
export class Stands {
  readonly u = { uJoy: { value: 0.1 }, uCards: { value: 0 }, uWave: { value: -9 }, uT: { value: null as THREE.Texture | null }, uRows: { value: ARENA.tiers } }; private c = document.createElement('canvas'); private tex: THREE.CanvasTexture; private was = ''; readonly count: number;
  constructor(g: THREE.Object3D, w: Works) {
    this.c.width = 512; this.c.height = 64; this.tex = w.own(new THREE.CanvasTexture(this.c)); this.tex.minFilter = THREE.LinearFilter; this.tex.generateMipmaps = false; this.u.uT.value = this.tex; const r = new Rng(9000), a: number[] = [], b: number[] = [], d: number[] = [], A = ARENA;
    for (let i = 0; i < A.tiers; i++) { const { q, y } = tierAt(i), n = Math.floor((2 * q) / 0.86); for (let side = 0; side < 4; side++) for (let j = 0; j < n; j++) { const e = -q + (j + 0.5) * 0.86 + r.range(-0.12, 0.12); if (i % 6 === 5 || (side === 2 && i < 4 && Math.abs(e) < A.gate + 0.5) || Math.abs(Math.abs(e) % 17 - 8.5) < 0.6 || r.chance(0.06)) continue; const s = [[1, 0], [-1, 0], [0, 1], [0, -1]][side]!, x = s[0] ? s[0] * q : e, z = s[0] ? e : s[1]! * q; a.push(x, y, z, r.next()); b.push(-s[0]!, -s[1]!, (e / (A.field + A.tiers * A.deep)) * (s[0] ? s[0] : -s[1]!), i); d.push(r.next(), r.next(), r.next()); } }
    const o = new THREE.InstancedBufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); o.setIndex([0, 1, 2, 0, 2, 3]); this.count = o.instanceCount = a.length / 4; const at = (k: string, v: number[], n: number) => o.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(v), n)); at('aA', a, 4); at('aB', b, 4); at('aD', d, 3); o.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 130);
    const m = w.shader(`attribute vec4 aA, aB; attribute vec3 aD; uniform float uJoy, uCards, uWave; varying vec2 vQ; varying vec3 vC, vS, vP, vN; varying vec4 vK;
      void main() {
        float k = aA.w, beat = uTime * (5.0 + 2.0 * k) + k * 40.0, wave = exp(-pow((fract(atan(aA.x, aA.z) / 6.2832 - uWave) - 0.5) * 16.0, 2.0)) * step(0.0, uWave), up = clamp(step(k, uJoy) * (0.35 + 0.65 * abs(sin(beat))) + wave, 0.0, 1.0), card = smoothstep(0.0, 1.0, uCards * 3.0 - fract(k * 7.0) - 0.9 * aB.z - 0.9);
        vec3 p = aA.xyz, n = vec3(aB.x, 0.0, aB.y), s = vec3(n.z, 0.0, -n.x); float h = 1.16 + 0.5 * up + 0.25 * card; p += s * (position.x * 0.43 + sin(uTime * 1.3 + k * 50.0) * 0.03) + vec3(0.0, position.y * h - 0.04 + 0.16 * up * abs(sin(beat)), 0.0) + n * 0.25;
        vQ = vec2(position.x, position.y * h); vK = vec4(up, card, aB.z, aB.w); vC = mix(vec3(0.34, 0.3, 0.26), 0.5 + 0.5 * cos(6.2832 * (aD.x + vec3(0.0, 0.33, 0.66))), 0.55) * (0.25 + 0.5 * aD.y); vS = mix(vec3(0.62, 0.38, 0.25), vec3(0.16, 0.08, 0.05), aD.z); vec4 v = modelViewMatrix * vec4(p, 1.0); vP = v.xyz; vN = normalize((modelViewMatrix * vec4(n + vec3(0.0, 0.6, 0.0), 0.0)).xyz); gl_Position = projectionMatrix * v;
        #include <logdepthbuf_vertex>
      }`, `varying vec2 vQ; varying vec3 vC, vS, vP, vN; varying vec4 vK; uniform sampler2D uT; uniform float uRows;
      void main() {
        #include <logdepthbuf_fragment>
        vec2 q = vec2(vQ.x * 0.43, vQ.y); float top = 0.86 + 0.44 * vK.x, head = length((q - vec2(0.0, top)) * vec2(1.0, 0.86)) - 0.125, body = max(abs(q.x) - mix(0.27, 0.2, smoothstep(0.0, top, q.y)), q.y - top + 0.12), arm = vK.x > 0.3 ? max(abs(abs(q.x) - 0.25 - 0.14 * (q.y - top + 0.2)) - 0.05, max(top - 0.25 - q.y, q.y - top - 0.34)) : 1.0; vec3 c; bool hit = false;
        if (vK.y > 0.02 && abs(q.x) < 0.4 * vK.y && q.y > 0.42 && q.y < 1.3) { vec2 uv = vec2(vK.z * 0.5 + 0.5, 1.0 - (uRows - vK.w - 0.5) / uRows); float l = texture2D(uT, uv).r; c = mix(vec3(0.4, 0.03, 0.025), vec3(0.95, 0.86, 0.6), step(0.42, l)); hit = true; }
        else if (head < 0.0) { c = vS; if (q.y > top + 0.04 && fract(vC.r * 37.0) > 0.25) c = vC * 0.6; hit = true; } else if (arm < 0.0) { c = vS; hit = true; } else if (body < 0.0) { c = vC * (0.8 + 0.4 * step(0.02, abs(q.x))); hit = true; }
        if (!hit) discard; vec3 N = normalize(vN), up = normalize(vP - uPC); gl_FragColor = vec4(c * (sunAt(vP) * (0.08 + 0.24 * max(dot(N, uSunV), 0.0)) * smoothstep(-0.05, 0.12, dot(up, uSunV)) + skyAt(vP, up) * 0.34 + vec3(1.0, 0.93, 0.8) * 0.55 * uNight), 1.0);
      }`, { u: this.u }); m.transparent = false; m.depthWrite = true; m.blending = THREE.NoBlending; put(g, o, m).frustumCulled = true;
  }
  /** What the cards say, when they are up. */
  words(t: string) { if (t === this.was) return; this.was = t; const g = this.c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, 512, 64); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; let px = 62; g.font = `800 ${px}px "Barlow Semi Condensed", sans-serif`; const w = g.measureText(t).width; if (w > 470) { g.save(); g.translate(256, 34); g.scale(470 / w, 1); g.fillText(t, 0, 0); g.restore(); } else g.fillText(t, 256, 34); this.tex.needsUpdate = true; void px; px = 0; }
}
/** Where a blow is about to fall: a wedge on the sand that fills. */
export function wedge(g: THREE.Object3D, w: Works, u: { uHalf: { value: number }; uFill: { value: number }; uLow: { value: number } }) { const o = new THREE.PlaneGeometry(2, 2); o.rotateX(-Math.PI / 2); return put(g, w.own(o), w.shader(`varying vec2 vQ; void main() { vQ = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}`, `varying vec2 vQ; uniform float uHalf, uFill, uLow; void main() {
    #include <logdepthbuf_fragment>
    float r = length(vQ), a = abs(atan(vQ.x, vQ.y)); if (r > 1.0 || a > uHalf || uFill <= 0.0) discard; float e = smoothstep(0.93, 0.97, r) + smoothstep(uHalf - 0.05, uHalf, a) * step(uHalf, 3.0), f = step(r, uFill); vec3 c = mix(vec3(1.0, 0.28, 0.08), vec3(0.2, 0.7, 1.0), uLow); float k = 0.16 + 0.4 * f + 0.7 * e; gl_FragColor = vec4(c * k, k * 0.45); }`, { u })) as THREE.Mesh; }
const V3 = THREE.Vector3; void V3; export type { Rgb };
