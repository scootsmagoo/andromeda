import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { DEPTH_GLSL } from '../shaders/common';

type P = [number, number, number];
/** Joints, table axes. The head is where the player has been looking from all along. */
const J: Record<string, P> = { head: [275, 7900, 11000], neck: [275, 6500, 11300], chest: [275, 4400, 11600], belly: [275, 1400, 11700], hips: [275, -1900, 11600], sl: [-2100, 5700, 11400], sr: [2650, 5700, 11400], el: [-4700, 3400, 9900], er: [5250, 3400, 9900], hl: [-3500, 420, 5700], hr: [4050, 420, 5700], kl: [-1300, -7200, 11300], kr: [1850, -7200, 11300], fl: [-1700, -13500, 12200], fr: [2250, -13500, 12200] };
const BONES: [string, string, number, number][] = [['neck', 'sl', 700, 26], ['neck', 'sr', 700, 26], ['sl', 'el', 620, 40], ['sr', 'er', 620, 40], ['el', 'hl', 430, 44], ['er', 'hr', 430, 44], ['neck', 'chest', 1700, 60], ['chest', 'belly', 1900, 80], ['belly', 'hips', 1500, 60], ['hips', 'kl', 900, 44], ['hips', 'kr', 900, 44], ['kl', 'fl', 620, 34], ['kr', 'fr', 620, 34]];
interface Star { a: string; b: string; t: number; o: P; s: number; tw: number }

/** Whoever put the coin in: made of stars, seventeen kilometres tall, and leaning on the table. One draw. */
export class Owner {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; /** 0 not here, 1 here. */ here = 0; /** Fingers down, each side. */ readonly press = [0, 0]; /** Clapping. */ clap = 0;
  private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private c: THREE.InstancedBufferAttribute; private stars: Star[] = []; private n = 0; private j: Record<string, P> = structuredClone(J); private cap = 1100;
  private u = { uTime: { value: 0 }, uHere: { value: 0 }, uBold: { value: 1 } };
  constructor(depth: Record<string, THREE.IUniform>) {
    const r = new Rng(1717); for (const [a, b, w, n] of BONES) for (let i = 0; i < n; i++) { const an = r.range(0, 6.283), q = w * Math.sqrt(r.next()); this.stars.push({ a, b, t: r.next(), o: [Math.cos(an) * q, Math.sin(an) * q * 0.6, Math.sin(an) * q * 0.75], s: 34 + 80 * r.next() ** 4, tw: r.range(0, 1) }); }
    for (let i = 0; i < 130; i++) { const z = r.range(-1, 1), an = r.range(0, 6.283), q = Math.sqrt(1 - z * z); this.stars.push({ a: 'head', b: 'head', t: 0, o: [Math.cos(an) * q * 1080, z * 1380, Math.sin(an) * q * 1080], s: 34 + 70 * r.next() ** 4, tw: r.next() }); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const at = () => new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aA', (this.a = at())); g.setAttribute('aB', (this.b = at())); g.setAttribute('aC', (this.c = at()));
    // A: where, and how large. B: where it ends, for lines, and what it is (0 star, 1 line, 2 cloud). C: colour, twinkle.
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...depth, ...this.u }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aA, aB, aC; varying vec2 vQ; varying vec4 vC; varying float vK, vD; uniform vec2 uRes; uniform float uTime;
        void main() {
          vQ = position.xy; vK = aB.w; vC = aC; vec4 v = modelViewMatrix * vec4(aA.xyz, 1.0); float px = 2.0 / (projectionMatrix[1][1] * uRes.y);
          if (vK == 1.0) { vec4 e = modelViewMatrix * vec4(aB.xyz, 1.0); vec3 d = e.xyz - v.xyz, m = mix(v.xyz, e.xyz, position.y * 0.5 + 0.5), s = cross(d, m); s /= max(length(s), 1e-3); v.xyz = m + s * position.x * max(aA.w, 1.6 * px * length(m)); }
          else { float w = max(aA.w, (vK < 0.5 ? 2.2 : 0.0) * px * length(v.xyz)); if (vK < 0.5) vC.rgb *= 0.6 + 0.6 * sin(uTime * (1.0 + aC.w * 3.0) + aC.w * 40.0) * sin(uTime * 0.7 + aC.w * 90.0); v.xy += position.xy * w; }
          vD = -v.z; gl_Position = projectionMatrix * v; if (v.z > -20.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          // Nobody wants a star in the eye.
          vC.rgb *= smoothstep(1500.0, 5200.0, vD);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec4 vC; varying float vK, vD; uniform vec2 uRes; uniform float uHere, uBold; ${DEPTH_GLSL}
        void main() { if (viewDepth(gl_FragCoord.xy / uRes) < vD) discard; float r = length(vQ), k;
          if (vK > 1.5) { k = max(1.0 - r, 0.0); k = k * k * 0.5; } else if (vK > 0.5) k = exp(-vQ.x * vQ.x * 7.0) * 0.5 * (1.0 - vQ.x * vQ.x); else { if (r > 1.0) discard; k = (exp(-r * r * 60.0) * 4.0 + exp(-r * 7.0) * 0.5 + 0.12 * exp(-abs(vQ.x * vQ.y) * 220.0)) * (1.0 - r); }
          gl_FragColor = vec4(vC.rgb * k * uHere * uBold, 0.0); }` })); this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  private put(x: number, y: number, z: number, s: number, k: number, r: number, g: number, b: number, tw = 0, ex = 0, ey = 0, ez = 0) { if (this.n >= this.cap) return; const i = this.n++; this.a.setXYZW(i, x, y, z, s); this.b.setXYZW(i, ex, ey, ez, k); this.c.setXYZW(i, r, g, b, tw); }
  /** `inside`: seen from between its own eyes, which are then left out, with everything but the arms. */
  update(dt: number, time: number, inside: boolean) {
    this.u.uTime.value = time % 3600; this.u.uHere.value = this.here; this.u.uBold.value = inside ? 1 : 1.9; this.mesh.visible = this.here > 0.01; if (!this.mesh.visible) return; const S = Math.sin, q = this.j, sway = S(time * 0.7) * 120; this.n = 0;
    for (const k in J) { const a = J[k]!, o = q[k]!, h = Math.max(0, (a[1] + 2000) / 11000); o[0] = a[0] + sway * h; o[1] = a[1] + S(time * 0.9) * 60 * h; o[2] = a[2] + S(time * 0.5) * 90 * h; }
    this.clap = Math.max(0, this.clap - dt); const cl = Math.min(1, this.clap), beat = Math.abs(S(time * 7.5));
    for (const [h, s] of [['hl', -1], ['hr', 1]] as const) { const a = J[h]!, o = q[h]!; o[0] = a[0] + ((275 + s * (260 + 900 * beat)) - a[0]) * cl; o[1] = a[1] + (4700 - a[1]) * cl; o[2] = a[2] + (7600 - a[2]) * cl; const e = q[s < 0 ? 'el' : 'er']!; e[1] += 700 * cl; }
    const see = (k: string) => !inside || k === 'hl' || k === 'hr' || k === 'el' || k === 'er';
    for (const s of this.stars) { if (!see(s.a) || !see(s.b)) continue; const a = q[s.a]!, b = q[s.b]!, t = s.t; this.put(a[0] + (b[0] - a[0]) * t + s.o[0], a[1] + (b[1] - a[1]) * t + s.o[1], a[2] + (b[2] - a[2]) * t + s.o[2], s.s, 0, 0.75, 0.88, 1.15, s.tw); }
    for (const [a, b, w] of BONES) { if (!see(a) || !see(b)) continue; const A = q[a]!, B = q[b]!; this.put(A[0], A[1], A[2], 26, 1, 0.5, 0.72, 1.1, 0, B[0], B[1], B[2]); if (!inside) for (let i = 0; i < 4; i++) { const t = (i + 0.5) / 4; this.put(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t, w * 2.4, 2, 0.05, 0.075, 0.2); } }
    // Hands: a palm on the side of the cabinet, four fingers over the edge, one of them on the button.
    for (const [h, s, p] of [['hl', -1, 0], ['hr', 1, 1]] as const) {
      const o = q[h]!, push = this.press[p]!; let last: P | null = null; for (let f = 0; f < 5; f++) { const z = o[2] - 640 + f * 300, th = f === 4, k: P = [o[0] + s * 40, o[1] + (th ? 180 : 330), z], down = f === 1 ? push * 170 : 0, m: P = [o[0] - s * (th ? 260 : 420) * 0.5, o[1] + 420 - down * 0.5, z - 40], e: P = [o[0] - s * (th ? 420 : 640), o[1] + 170 - down, z - 90]; for (const [a, b] of [[o, k], [k, m], [m, e]] as const) this.put(a[0], a[1], a[2], 24, 1, 0.6, 0.8, 1.2, 0, b[0], b[1], b[2]); for (const a of [k, m, e]) this.put(a[0], a[1], a[2], 120 + (a === e ? 60 + down : 0), 0, 0.9, 1, 1.2, 0.3 + f * 0.1); if (last) this.put(last[0], last[1], last[2], 20, 1, 0.4, 0.6, 1, 0, k[0], k[1], k[2]); last = k; } this.put(o[0], o[1] + 160, o[2], 1100, 2, 0.05, 0.08, 0.2); }
    if (!inside) { const h = q.head!, blink = S(time * 0.83) > 0.985 ? 0.1 : 1; for (const s of [-1, 1]) { const x = h[0] + s * 430, y = h[1] + 130, z = h[2] - 980; this.put(x, y, z, 620, 0, 1.6 * blink, 1.5 * blink, 1.2 * blink, 0.1); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, b = ((i + 1) / 12) * 6.283; this.put(x + Math.cos(a) * 270, y + S(a) * 200 * blink, z, 22, 1, 0.8, 0.95, 1.2, 0, x + Math.cos(b) * 270, y + S(b) * 200 * blink, z); } } for (let i = 0; i < 9; i++) { const a = -0.9 + (i / 9) * 1.8, b = -0.9 + ((i + 1) / 9) * 1.8; this.put(h[0] + S(a) * 560, h[1] - 330 - Math.cos(a) * 260, h[2] - 960, 24, 1, 0.8, 0.95, 1.2, 0, h[0] + S(b) * 560, h[1] - 330 - Math.cos(b) * 260, h[2] - 960); } for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283, b = ((i + 1) / 26) * 6.283; this.put(h[0] + Math.cos(a) * 1120, h[1] + S(a) * 1420, h[2], 26, 1, 0.5, 0.72, 1.1, 0, h[0] + Math.cos(b) * 1120, h[1] + S(b) * 1420, h[2]); } this.put(h[0], h[1], h[2], 2600, 2, 0.09, 0.12, 0.3); }
    this.mesh.geometry.instanceCount = this.n; this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
