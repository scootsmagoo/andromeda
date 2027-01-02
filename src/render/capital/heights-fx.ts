import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { Works, put } from '../civic/live';

/** What moves up there: water in pools and off the edges of things, the cloud the city stands in of a morning, and a lit ring to fly through. */

/** Still water with people in it now and then: sky on top, tiles below, lit from under after dark. `rects` are x, y, z and half sizes; a round one has 0 for its second half size. */
export function pools(g: THREE.Object3D, w: Works, rects: readonly (readonly [number, number, number, number, number])[], deep: Rgb = [0.02, 0.2, 0.24], thick = 0.94) {
  const p: number[] = [], q: number[] = [], ix: number[] = []; for (const [x, y, z, hx, hz] of rects) { const at = p.length / 3; if (hz) { p.push(x - hx, y, z - hz, x - hx, y, z + hz, x + hx, y, z + hz, x + hx, y, z - hz); q.push(-hx, -hz, -hx, hz, hx, hz, hx, -hz); ix.push(at, at + 1, at + 2, at, at + 2, at + 3); } else { p.push(x, y, z); q.push(0, 0); for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; p.push(x + Math.cos(a) * hx, y, z + Math.sin(a) * hx); q.push(Math.cos(a) * hx, Math.sin(a) * hx); ix.push(at, at + 1 + ((i + 1) % 40), at + 1 + i); } } }
  const geo = w.own(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 2)); geo.setIndex(ix);
  const m = w.shader(`attribute vec2 aQ; varying vec3 vP, vU, vX, vZ; varying vec2 vQ; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vP = v.xyz; vU = normalMatrix * vec3(0.0, 1.0, 0.0); vX = normalMatrix * vec3(1.0, 0.0, 0.0); vZ = normalMatrix * vec3(0.0, 0.0, 1.0); vQ = aQ; gl_Position = projectionMatrix * v;
    #include <logdepthbuf_vertex>
    }`, `varying vec3 vP, vU, vX, vZ; varying vec2 vQ; uniform vec3 uDeep; uniform float uThick;
    void main() {
      #include <logdepthbuf_fragment>
      vec3 V = normalize(vP); float d = length(vP), near = exp(-d * 0.012); vec2 s = vec2(0.0); float t = uTime;
      for (int i = 0; i < 4; i++) { float f = float(i), a = f * 1.9 + 0.4, k = 1.3 + f * 1.1; vec2 e = vec2(cos(a), sin(a)); s += e * cos(dot(vQ, e) * k + t * (0.9 + f * 0.35)) * 0.022; }
      vec3 N = normalize(vU - (vX * s.x + vZ * s.y) * near); float F = 0.03 + 0.97 * pow(1.0 - clamp(-dot(V, N), 0.0, 1.0), 5.0); vec3 R = reflect(V, N), up = normalize(vP - uPC), E = sunAt(vP), day = E * max(dot(up, uSunV), 0.0) * 0.16 + skyAt(vP, up) * 0.2;
      float net = pow(0.5 + 0.5 * sin(vQ.x * 2.1 + sin(vQ.y * 1.7 + t * 0.8) * 1.6 + t * 0.5) * sin(vQ.y * 2.3 + sin(vQ.x * 1.3 - t * 0.6) * 1.5), 6.0) * near;
      vec2 b = abs(fract(vQ * 0.5 + s * 3.0) - 0.5); float tile = 1.0 - 0.25 * near * smoothstep(0.46, 0.49, max(b.x, b.y));
      vec3 c = uDeep * tile * (day * (1.0 + 2.2 * net) + uNight * vec3(0.5, 0.75, 0.7) * (0.7 + 1.4 * net)); c = mix(c, skyAt(vP, R) * 0.9, F) + E * 0.6 * pow(max(dot(R, uSunV), 0.0), 500.0);
      float al = mix(uThick, 1.0, F); gl_FragColor = vec4(c * al, al);
    }`, { u: { uDeep: { value: new THREE.Color(...deep) }, uThick: { value: thick } } });
  return put(g, geo, m, 2);
}

/** Water going over the edge: a strip from `y0` down to `y1`, thinner and whiter as it goes, and gone before it is anybody's trouble. */
export interface Fall { x: number; z: number; y0: number; y1: number; w: number; /** Which way it faces. */ a: number; k?: number }
export function falls(g: THREE.Object3D, w: Works, list: readonly Fall[]) {
  const p: number[] = [], q: number[] = [], ix: number[] = []; for (const f of list) { const c = Math.cos(f.a), s = Math.sin(f.a), N = 8; for (let j = 0; j <= N; j++) { const t = j / N, y = f.y0 + (f.y1 - f.y0) * t, o = 0.5 + Math.sqrt(t) * 1.6, h = (f.w / 2) * (1 + t * 0.8), at = p.length / 3; for (const e of [-1, 1]) { p.push(f.x + s * o + c * h * e, y, f.z + c * o - s * h * e); q.push(e * 0.5 + 0.5, t, f.w, f.y0 - f.y1); } if (j < N) ix.push(at, at + 2, at + 1, at + 1, at + 2, at + 3); } }
  const geo = w.own(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 4)); geo.setIndex(ix);
  const m = w.shader(`attribute vec4 aQ; varying vec4 vQ; varying vec3 vP; void main() { vec3 o = position; o.x += sin(uTime * 0.7 + position.y * 0.06) * aQ.y * 0.8; vec4 v = modelViewMatrix * vec4(o, 1.0); vP = v.xyz; vQ = aQ; gl_Position = projectionMatrix * v;
    #include <logdepthbuf_vertex>
    }`, `varying vec4 vQ; varying vec3 vP;
    void main() {
      #include <logdepthbuf_fragment>
      float t = sqrt(vQ.y) * 1.3, a = texture2D(uDetail, vec2(vQ.x * vQ.z * 0.09, t * 1.1 - uTime * 0.23)).r, b = texture2D(uDetail, vec2(vQ.x * vQ.z * 0.23 + 0.4, t * 2.3 - uTime * 0.41)).g, k = smoothstep(0.25, 0.75, a * 0.6 + b * 0.5 + 0.12 - vQ.y * 0.25), edge = smoothstep(0.0, 0.22, vQ.x) * smoothstep(1.0, 0.78, vQ.x), fade = smoothstep(1.0, 0.35, vQ.y);
      vec3 up = normalize(vP - uPC), E = sunAt(vP), c = vec3(0.8, 0.88, 0.9) * (E * (0.1 + 0.16 * max(dot(up, uSunV), 0.0)) + skyAt(vP, up) * 0.26 + uNight * vec3(0.05, 0.11, 0.11) * (1.0 - vQ.y)); float al = k * edge * fade * 0.8; gl_FragColor = vec4(c * al, al);
    }`);
  return put(g, geo, m, 3);
}

/** The morning cloud: a few sheets one over the other, thicker in the middle ones, which go with whoever is looking. From above it is a sea with towers in it. */
export class Sea {
  readonly mesh: THREE.Mesh; readonly k: THREE.IUniform<number> = { value: 0 }; private at: THREE.IUniform<THREE.Vector2> = { value: new THREE.Vector2() };
  constructor(g: THREE.Object3D, w: Works, y: number, R: number, sheets: number) {
    const p: number[] = [], e: number[] = [], ix: number[] = [], N = 40, rings = [0, 60, 200, 520, 1200, 2600]; for (let s = 0; s < sheets; s++) { const at = p.length / 3, h = (s + 0.5) / sheets; for (const r of rings) for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; p.push(Math.cos(a) * r, y + (h - 0.5) * 30, Math.sin(a) * r); e.push(h); } for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < N; i++) { const a = at + j * N + i, b = at + j * N + ((i + 1) % N); ix.push(a, b, a + N, b, b + N, a + N); } }
    const geo = w.own(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('aH', new THREE.Float32BufferAttribute(e, 1)); geo.setIndex(ix);
    const m = w.shader(`attribute float aH; uniform vec2 uAt; uniform float uR; varying vec3 vP; varying vec2 vQ; varying float vH, vR; void main() { vec3 o = position; vR = length(position.xz); o.xz += uAt; vQ = o.xz; o.y -= dot(o.xz, o.xz) / (2.0 * uR); vec4 v = modelViewMatrix * vec4(o, 1.0); vP = v.xyz; vH = aH; gl_Position = projectionMatrix * v;
      #include <logdepthbuf_vertex>
      }`, `uniform float uK; varying vec3 vP; varying vec2 vQ; varying float vH, vR;
      void main() {
        #include <logdepthbuf_fragment>
        vec2 w = vQ + vec2(uTime * 1.6, uTime * 0.5); float n = texture2D(uDetail, w * 0.0011).r * 0.5 + texture2D(uDetail, w * 0.0031 + 0.3).g * 0.3 + texture2D(uDetail, w * 0.0093 - uTime * 0.0006).r * 0.2, top = abs(vH - 0.4) * 0.75, a = smoothstep(0.24 + top * 0.5, 0.56 + top * 0.5, n) * uK * smoothstep(2600.0, 1100.0, vR) * smoothstep(2.0, 26.0, length(vP)) * 0.72; if (a < 0.004) discard;
        vec3 up = normalize(vP - uPC), V = normalize(vP), E = sunAt(vP); float mu = max(dot(up, uSunV), 0.0), lit = 0.35 + 0.65 * vH, fwd = pow(max(dot(V, uSunV), 0.0), 6.0);
        vec3 c = vec3(0.9) * (E * (0.05 + 0.24 * mu + 0.16 * fwd) * lit * (0.75 + 0.5 * n) + skyAt(vP, up) * 0.34) + uNight * vec3(0.03, 0.018, 0.009) * (1.3 - vH); gl_FragColor = vec4(c * a, a);
      }`, { u: { uK: this.k, uAt: this.at, uR: { value: R } } });
    this.mesh = put(g, geo, m, 5); this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  /** How thick, 0 to 1, and over whom, in its own axes. */
  update(k: number, x: number, z: number) { this.k.value = k; this.at.value.set(x, z); this.mesh.visible = k > 0.01; }
}
