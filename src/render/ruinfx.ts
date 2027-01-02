import * as THREE from 'three';
import { clamp } from '../core/math';
import { DEPTH_GLSL } from './shaders/common';
import type { World } from './world';

const MOST = 360, SPECKS = 260;
/** What a stroke is: a line of light, a round glow, a ring lying flat, smoke, or a pane that somebody hides behind. */
export const Ray = { Beam: 0, Glow: 1, Ring: 2, Smoke: 3, Pane: 4, Spark: 5 } as const;
type Speck = { k: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number; grow: number; fall: number; r: number; g: number; b: number; a: number };

/**
 * Light with edges you can see: beams, rings, glows, sparks and dust, in the axes of whatever it is hung on. Drawn afresh every
 * frame: `begin`, any number of strokes, `end`. Works as well under a roof as outside, which the game's other sparks do not.
 */
export class Rays {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private c: THREE.InstancedBufferAttribute; private k: THREE.InstancedBufferAttribute;
  private n = 0;
  private specks: Speck[] = [];
  /** Where sparks stop falling. */
  floor: (x: number, y: number, z: number) => number = () => -1e9;
  constructor(world: World, time: THREE.IUniform = { value: 0 }) {
    const g = new THREE.InstancedBufferGeometry(), at = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(MOST * n), n).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aA', (this.a = at(4))); g.setAttribute('aB', (this.b = at(4))); g.setAttribute('aC', (this.c = at(4))); g.setAttribute('aK', (this.k = at(2)));
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...world.pipe.depthUniforms, uDetail: { value: world.tex.detail }, uTime: time },
      side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aA, aB, aC; attribute vec2 aK; varying vec2 vQ; varying vec3 vP; varying vec4 vC; flat varying vec2 vK; varying float vL;
        void main() {
          vec2 q = position.xy; vQ = q; vC = aC; vK = aK; vec4 v; float k = aK.x; vL = aB.w;
          if (k < 0.5 || k > 4.5) {
            // Broad side to whoever looks, whichever way it runs, and never too thin to see.
            vec3 p = (modelViewMatrix * vec4(aA.xyz, 1.0)).xyz, e = (modelViewMatrix * vec4(aB.xyz, 1.0)).xyz, m = mix(p, e, q.y * 0.5 + 0.5), s = cross(e - p, m); float l = length(s), w = max(aA.w, -m.z * 0.0011);
            vC.rgb *= pow(aA.w / w, 0.8); v = vec4(m + (l > 1e-5 ? s / l : vec3(1.0, 0.0, 0.0)) * q.x * w, 1.0); vL = length(e - p);
          } else if (k > 1.5 && k < 2.5) v = modelViewMatrix * vec4(aA.xyz + vec3(q.x, 0.0, q.y) * aA.w, 1.0);
          else if (k > 3.5) { vec3 f = normalize(aB.xyz), r = normalize(vec3(f.z, 0.0, -f.x)); v = modelViewMatrix * vec4(aA.xyz + r * q.x * aA.w + vec3(0.0, 1.0, 0.0) * q.y * aB.w, 1.0); }
          else { v = modelViewMatrix * vec4(aA.xyz, 1.0); float a = aK.y * 6.28 + (k > 2.5 ? aB.w * 0.6 : 0.0), c = cos(a), s = sin(a); v.xy += mat2(c, s, -s, c) * q * aA.w; }
          vP = v.xyz; gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec3 vP; varying vec4 vC; flat varying vec2 vK; varying float vL; uniform vec2 uRes; uniform sampler2D uDetail; uniform float uTime;
        ${DEPTH_GLSL}
        void main() {
          float gap = viewDepth(gl_FragCoord.xy / uRes) + vP.z, k = vK.x, r = length(vQ); if (gap < 0.0 && !(k > 1.5 && k < 2.5)) discard;
          float near = smoothstep(0.15, 0.7, -vP.z);
          if (k < 0.5) { float x = abs(vQ.x), core = smoothstep(0.34, 0.06, x), wide = pow(1.0 - x, 2.4), d = texture2D(uDetail, vec2(vQ.y * vL * 0.11 - uTime * 0.05, vK.y + vQ.x * 0.03)).r, end = min(1.0, min(vQ.y + 1.0, 1.0 - vQ.y) * vL * 1.4 + 0.45); gl_FragColor = vec4((vC.rgb * (wide * 0.42 * (0.55 + 0.9 * d) * smoothstep(0.0, 0.5, gap)) + mix(vC.rgb, vec3(1.0), 0.45) * core * 1.5) * end * near * vC.a, 0.0); return; }
          if (k > 4.5) { float a = (1.0 - abs(vQ.x)) * (1.0 - vQ.y * vQ.y); gl_FragColor = vec4(vC.rgb * a * vC.a * near, 0.0); return; }
          if (k < 1.5) { if (r > 1.0) discard; float a = pow(1.0 - r, 2.6) * smoothstep(0.0, 0.35, gap + 0.12); gl_FragColor = vec4(vC.rgb * a * vC.a * near, 0.0); return; }
          if (k < 2.5) { if (r > 1.0) discard; float hid = smoothstep(-0.55, -0.1, gap) * (1.0 - smoothstep(0.7, 1.4, gap)), w = max(0.035, fwidth(r) * 1.5), edge = smoothstep(1.0, 1.0 - w * 0.5, r) * smoothstep(1.0 - w * 2.2, 1.0 - w, r), fill = 0.16 * smoothstep(0.2, 1.0, r) * vK.y; gl_FragColor = vec4(vC.rgb * (edge + fill) * hid * vC.a * near, 0.0); return; }
          if (k < 3.5) { if (r > 1.0) discard; float n = texture2D(uDetail, vQ * 0.21 + vK.y * 3.7 + vL * 0.03).r, a = smoothstep(1.0, 0.1, r + (n - 0.5) * 0.9) * vC.a * smoothstep(0.0, 0.7, gap) * smoothstep(0.3, 1.4, -vP.z); gl_FragColor = vec4(vC.rgb * a, a); return; }
          vec2 e = abs(vQ); float edge = smoothstep(0.86, 1.0, max(e.x, e.y)), hex = smoothstep(0.44, 0.5, texture2D(uDetail, vP.xy * 0.4 + uTime * 0.02).r); gl_FragColor = vec4(vC.rgb * (0.1 + 0.2 * hex + 0.9 * edge) * vC.a * near, 0.0);
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  begin() { this.n = 0; }
  private put(k: number, ax: number, ay: number, az: number, aw: number, bx: number, by: number, bz: number, bw: number, r: number, g: number, b: number, a: number, seed: number) {
    if (this.n >= MOST) return;
    const i = this.n++;
    this.a.setXYZW(i, ax, ay, az, aw); this.b.setXYZW(i, bx, by, bz, bw); this.c.setXYZW(i, r, g, b, a); this.k.setXY(i, k, seed);
  }
  beam(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, c: readonly [number, number, number], a = 1) { this.put(Ray.Beam, ax, ay, az, w, bx, by, bz, 0, c[0], c[1], c[2], a, 0.37); }
  glow(x: number, y: number, z: number, s: number, c: readonly [number, number, number], a = 1) { this.put(Ray.Glow, x, y, z, s, 0, 0, 0, 0, c[0], c[1], c[2], a, 0); }
  /** Lying on the ground. `fill` 0 to 1 is how much of the middle is lit too. */
  ring(x: number, y: number, z: number, R: number, c: readonly [number, number, number], a = 1, fill = 0) { this.put(Ray.Ring, x, y, z, R, 0, 0, 0, 0, c[0], c[1], c[2], a, fill); }
  pane(x: number, y: number, z: number, fx: number, fz: number, w: number, h: number, c: readonly [number, number, number], a = 1) { this.put(Ray.Pane, x, y, z, w, fx, 0, fz, h, c[0], c[1], c[2], a, 0); }

  // ---- Things that go on by themselves once thrown

  private add(s: Speck) { if (this.specks.length >= SPECKS) this.specks.shift(); this.specks.push(s); }
  sparks(n: number, x: number, y: number, z: number, wild: number, c: readonly [number, number, number], up = 2, size = 0.03) {
    const q = () => (Math.random() + Math.random() - 1) * wild;
    for (let i = 0; i < n; i++) this.add({ k: Ray.Spark, x, y, z, vx: q(), vy: q() * 0.8 + up, vz: q(), age: 0, life: 0.35 + Math.random() * 0.6, size, grow: 0, fall: 9, r: c[0], g: c[1], b: c[2], a: 5 });
  }
  /** Dust or smoke, already the colour it should look. */
  puff(n: number, x: number, y: number, z: number, wide: number, c: readonly [number, number, number], o: { up?: number; size?: number; life?: number; a?: number } = {}) {
    const q = () => (Math.random() * 2 - 1) * wide;
    for (let i = 0; i < n; i++) this.add({ k: Ray.Smoke, x: x + q(), y: y + Math.random() * 0.3, z: z + q(), vx: q() * 0.5, vy: (o.up ?? 0.5) * (0.4 + Math.random()), vz: q() * 0.5, age: 0, life: (o.life ?? 2.2) * (0.7 + Math.random() * 0.6), size: (o.size ?? 0.8) * (0.7 + Math.random() * 0.6), grow: 1.4, fall: 0, r: c[0], g: c[1], b: c[2], a: o.a ?? 0.3 });
  }
  mote(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, c: readonly [number, number, number], a = 1) { this.add({ k: Ray.Glow, x, y, z, vx, vy, vz, age: 0, life, size, grow: 0, fall: 0, r: c[0], g: c[1], b: c[2], a }); }
  get busy() { return this.specks.length > 0; }
  end(dt: number, time: number) {
    for (let i = this.specks.length - 1; i >= 0; i--) {
      const s = this.specks[i]!;
      if ((s.age += dt) >= s.life) { this.specks.splice(i, 1); continue; }
      const t = s.age / s.life;
      s.vy -= s.fall * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (s.k === Ray.Smoke) { const d = Math.exp(-dt * 1.3); s.vx *= d; s.vy *= d; s.vz *= d; this.put(Ray.Smoke, s.x, s.y, s.z, s.size * (1 + s.grow * Math.sqrt(t)), 0, 0, 0, s.age, s.r, s.g, s.b, s.a * Math.min(1, t * 8) * (1 - t) ** 1.3, (s.life * 7.1) % 1); continue; }
      if (s.k === Ray.Glow) { this.put(Ray.Glow, s.x, s.y, s.z, s.size, 0, 0, 0, 0, s.r, s.g, s.b, s.a * Math.sin(Math.PI * t), 0); continue; }
      if (s.fall && s.vy < 0) { const f = this.floor(s.x, s.y + 0.3, s.z); if (s.y < f) { s.y = f; s.vy *= -0.35; s.vx *= 0.6; s.vz *= 0.6; } }
      this.put(Ray.Spark, s.x, s.y, s.z, s.size, s.x - s.vx * 0.035, s.y - s.vy * 0.035, s.z - s.vz * 0.035, 0, s.r, s.g, s.b, s.a * clamp((1 - t) * 1.6, 0, 1), 0);
    }
    this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = this.k.needsUpdate = true;
    this.mesh.material.uniforms.uTime!.value = time % 3600;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
