import * as THREE from 'three';
import type { Rgb } from '../../core/math';
import { Rng } from '../../core/rng';
import type { HallDeck } from '../inside-two-deck';
import { airMat } from '../inside-two-air';
import { Kit } from '../stationkit';

/** What the rooms of an evening have in common: a board with writing that changes, and a house full of people in one drawing. */
export class Board {
  readonly mesh: THREE.Mesh; readonly W: number; readonly H: number; private g: CanvasRenderingContext2D; private tex: THREE.CanvasTexture; private last = '';
  /** `w` by `h` metres, by its middle, facing `a` (0 is +z). */
  constructor(d: HallDeck, x: number, y: number, z: number, a: number, w: number, h: number, dots = 110, glow = 0.85) {
    const c = document.createElement('canvas'); c.width = this.W = Math.min(1024, Math.round(w * dots)); c.height = this.H = Math.round((this.W * h) / w); this.g = c.getContext('2d')!; this.tex = d.own(new THREE.CanvasTexture(c)); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.mesh = new THREE.Mesh(d.own(new THREE.PlaneGeometry(w, h)), d.own(new THREE.MeshBasicMaterial({ map: this.tex, color: new THREE.Color(glow, glow, glow) }))); this.mesh.position.set(x, y, z); this.mesh.rotation.y = a; d.group.add(this.mesh);
  }
  show(state: string, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void) { if (state === this.last) return; this.last = state; this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.shadowBlur = 0; this.g.textBaseline = 'middle'; draw(this.g, this.W, this.H); this.tex.needsUpdate = true; }
}
export const font = (px: number, w = 600) => `${w} ${Math.round(px)}px "Space Grotesk", "Segoe UI", system-ui, sans-serif`;
export const css = (c: readonly number[], k = 1) => `rgb(${c.map((v) => Math.round(255 * Math.min(1, Math.pow(Math.max(0, v * k), 1 / 2.2)))).join(',')})`;
/** Writes as large as it will go, and no larger than `px`. */
export function fit(g: CanvasRenderingContext2D, s: string, x: number, y: number, px: number, wide: number, w = 600) { g.font = font(px, w); const m = g.measureText(s).width; if (m > wide) g.font = font((px * wide) / m, w); g.fillText(s, x, y); }

export interface Seated { x: number; y: number; z: number; /** They face -z turned by this. */ a: number; stand?: boolean }
/** Everybody in the stands: they breathe, they lean, and when `cheer` goes up so do their arms. One drawing however many there are. */
export function crowd(d: HallDeck, at: readonly Seated[], cloth: readonly Rgb[], skin: readonly Rgb[], seed: number, light: readonly [number, number, number] = [0.5, 0.45, 0.4]) {
  const k = new Kit(), g = new THREE.InstancedBufferGeometry(), r = new Rng(seed), part = (n: number, fn: () => void) => { const v = k.nv; fn(); for (let i = v; i < k.nv; i++) tags.push(n); }, tags: number[] = [];
  // Tag 0 clothes, 1 skin, 2 an arm, 3 a hand, 4 legs. Seat at y 0.45, feet at 0.
  part(0, () => k.at(0, 0.42, 0, () => k.lathe([[0.17, 0], [0.19, 0.12], [0.16, 0.3], [0.2, 0.48], [0.1, 0.58], [0.06, 0.6]], 7)));
  part(1, () => k.ball(0, 1.17, -0.01, 0.105, 7, 0.135)); part(4, () => { for (const s of [-1, 1]) { k.bar([s * 0.09, 0.47, 0], [s * 0.1, 0.46, -0.38], 0.13); k.bar([s * 0.1, 0.46, -0.38], [s * 0.1, 0, -0.38], 0.1); } });
  for (const s of [-1, 1]) { part(2, () => k.bar([s * 0.22, 0.95, 0], [s * 0.25, 0.68, -0.16], 0.08)); part(2, () => k.bar([s * 0.25, 0.68, -0.16], [s * 0.15, 0.58, -0.36], 0.07)); part(3, () => k.ball(s * 0.14, 0.58, -0.39, 0.045, 5)); }
  const b = d.own(k.build()); g.setIndex(b.index!); g.setAttribute('position', b.attributes.position!); g.setAttribute('normal', b.attributes.normal!); g.setAttribute('aTag', new THREE.Float32BufferAttribute(tags, 1));
  const P = new Float32Array(at.length * 4), C = new Float32Array(at.length * 4), S = new Float32Array(at.length * 4); at.forEach((q, i) => { P.set([q.x, q.y, q.z, q.a], i * 4); const c = r.pick(cloth), s = r.pick(skin), v = r.range(0.6, 1.1); C.set([c[0] * v, c[1] * v, c[2] * v, r.range(0, 6.28)], i * 4); S.set([s[0], s[1], s[2], q.stand ? 1 : 0], i * 4); });
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 4)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(S, 4)); g.instanceCount = at.length; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 200);
  const cheer = { value: 0 }, lamp = { value: new THREE.Vector3(...light) };
  const m = airMat(d, `attribute float aTag; attribute vec4 aP, aC, aS; uniform float uCheer; varying vec3 vC; varying vec3 vN;
    void main() { float w = aC.w, t = uTime, up = clamp(uCheer * (0.75 + 0.5 * sin(w * 7.0)), 0.0, 1.0); vec3 p = position, n = normal; float upper = smoothstep(0.42, 1.0, p.y) * step(aTag, 3.5);
      if (aTag > 1.5 && aTag < 3.5) { float s = sign(p.x), k = clamp((0.95 - p.y) / 0.37, 0.0, 1.0); vec3 hi = vec3(s * (0.22 + 0.1 * k + 0.05 * sin(t * 9.0 + w)), 0.95 + 0.62 * k, -0.08 * k); p = mix(p, hi + vec3((p.x - s * 0.2) * 0.3, 0.0, 0.0), up); }
      if (aS.w > 0.5) { if (aTag > 3.5) { float s = sign(p.x), k = clamp(-p.z / 0.38, 0.0, 1.0) * 0.45 + (p.y < 0.4 ? 0.45 * (1.0 - p.y / 0.46) : 0.0); p = vec3(s * 0.1 + (p.x - s * 0.1), 0.86 * (1.0 - clamp(k / 0.9, 0.0, 1.0)), (p.z + 0.38 * clamp(-position.z / 0.38, 0.0, 1.0)) * 0.6); } else p.y += 0.4; }
      p.y += up * 0.1 * abs(sin(t * 6.0 + w * 2.0)); p.z -= upper * (0.05 + 0.05 * sin(t * 0.5 + w * 3.0)); p.x += upper * 0.035 * sin(t * 0.7 + w * 5.0);
      float c = cos(aP.w), q = sin(aP.w); p = vec3(p.x * c + p.z * q, p.y, -p.x * q + p.z * c) * (0.94 + 0.12 * fract(w * 3.7)); n = vec3(n.x * c + n.z * q, n.y, -n.x * q + n.z * c);
      vC = aTag < 0.5 || (aTag > 1.5 && aTag < 2.5) ? aC.rgb : aTag > 3.5 ? aC.rgb * 0.35 + 0.01 : aTag > 0.5 && aTag < 1.5 && fract(w * 5.3) < 0.8 && position.y + position.z * 0.9 > 1.19 ? vec3(0.02, 0.014, 0.01) + vec3(0.2, 0.1, 0.03) * step(0.6, fract(w * 9.1)) * fract(w * 3.3) : aS.rgb; vN = n; gl_Position = projectionMatrix * modelViewMatrix * vec4(p + aP.xyz, 1.0);
      #include <logdepthbuf_vertex>
    }`, `uniform vec3 uLight; varying vec3 vC; varying vec3 vN;
    void main() {
      #include <logdepthbuf_fragment>
      vec3 n = normalize(vN + 1e-5); gl_FragColor = vec4(vC * uLight * (0.55 + 0.7 * max(0.0, n.y) + 0.25 * abs(n.x)), 1.0);
    }`, { solid: true, u: { uCheer: cheer, uLight: lamp } });
  const mesh = new THREE.Mesh(d.own(g), m); mesh.frustumCulled = false; d.group.add(mesh); return { cheer, light: lamp.value, mesh };
}
