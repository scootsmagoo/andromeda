import * as THREE from 'three';
import { TAU, clamp, lerp, smoothstep } from '../../core/math';
import { patchLit } from '../lit';
import type { World } from '../world';
import { Prop, V, glowMat } from './gifts';

/** The Long Animal, come when it was called: nose at 0, tail at `LONG`, laid along whatever way it is given. Not the one people live in; that one is asleep. */
export const LONG = 6400, WIDE = 620;
const NODES = 28, RINGS = 150, ROUND = 40;
type V3 = THREE.Vector3;
const curve = (k: readonly (readonly [number, number])[]) => (u: number) => { let i = 1; while (i < k.length - 1 && u > k[i]![0]) i++; const a = k[i - 1]!, b = k[i]!; return lerp(a[1], b[1], smoothstep(0, 1, clamp((u - a[0]) / (b[0] - a[0]), 0, 1))); };
const wide = curve([[0, 0.7], [0.05, 0.92], [0.13, 1], [0.24, 0.94], [0.42, 0.66], [0.62, 0.36], [0.82, 0.15], [1, 0.03]]);
const high = curve([[0, 0.34], [0.05, 0.52], [0.14, 0.7], [0.26, 0.72], [0.42, 0.55], [0.62, 0.32], [0.82, 0.16], [1, 0.04]]);
const EYE = { u: 0.085, y: 0.16, r: 92 };

const BEND = /* glsl */ `
  uniform vec3 uSp[${NODES}]; uniform float uJaw; uniform float uFlap; uniform vec3 uSky; attribute vec3 aLim; varying vec3 vB; varying vec3 vLim;
  void spine(float u, out vec3 p, out vec3 t) { float x = clamp(u, 0.0, 1.0) * float(${NODES - 3}); int i = int(min(floor(x), float(${NODES - 4}))); float f = x - float(i), g = 1.0 - f; vec3 a = uSp[i], b = uSp[i + 1], c = uSp[i + 2], d = uSp[i + 3];
    p = (g * g * g * a + (3.0 * f * f * f - 6.0 * f * f + 4.0) * b + (3.0 * g * g * g - 6.0 * g * g + 4.0) * c + f * f * f * d) / 6.0; t = normalize(-g * g * a + (3.0 * f * f - 4.0 * f) * b + (1.0 + 2.0 * f - 3.0 * f * f) * c + f * f * d + vec3(1e-4)); }
  vec3 lay(vec3 q, out mat3 m) { vec3 p, t; spine(q.z / ${LONG.toFixed(1)}, p, t); vec3 s = normalize(cross(t, uSky) + vec3(1e-4, 0.0, 0.0)), n = cross(s, t); m = mat3(-s, n, t); return p - s * q.x + n * q.y; }
  vec3 limb(vec3 q) { float f = aLim.x; q.y += (sin(uFlap - f * 1.7) * 640.0 * f * f + 190.0 * f * f); if (aLim.y > 0.0) { float a = aLim.y * uJaw * 0.72; float z = q.z - 900.0; float c = cos(a), s = sin(a); vec2 r = vec2(q.y * c + z * s, -q.y * s + z * c); q.y = r.x; q.z = r.y + 900.0; } return q; }`;

class Skin { p: number[] = []; n: number[] = []; l: number[] = []; i: number[] = [];
  sheet(w: number, h: number, f: (i: number, j: number) => { p: V3; fin?: number; jaw?: number; kind?: number }, flip = false) { const at = this.p.length / 3, a = V(), b = V(), e = 0.05; for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const q = f(i, j), P = q.p.clone(); a.copy(f(Math.min(w, i + e), j).p).sub(f(Math.max(0, i - e), j).p); b.copy(f(i, Math.min(h, j + e)).p).sub(f(i, Math.max(0, j - e)).p); a.cross(b); if (a.lengthSq() < 1e-9) a.set(0, 1, 0); a.normalize(); if (flip) a.negate(); this.p.push(P.x, P.y, P.z); this.n.push(a.x, a.y, a.z); this.l.push(q.fin ?? 0, q.jaw ?? 0, q.kind ?? 0); if (i < w && j < h) { const k = at + j * (w + 1) + i, l = k + w + 1; if (flip) this.i.push(k, l, k + 1, k + 1, l, l + 1); else this.i.push(k, k + 1, l, k + 1, l + 1, l); } } } }

function form() {
  const S = new Skin();
  /** Round the body: angle 0 out to the right, a quarter turn up. The mouth is a wide flat smile across the front, and all of it below the middle is jaw. */
  const at = (u: number, a: number, k = 1) => { const c = Math.cos(a), s = Math.sin(a); return V(c * wide(u) * WIDE * k, s * Math.abs(s) ** -0.12 * high(u) * WIDE * k, u * LONG); };
  const jaw = (u: number, a: number) => (Math.sin(a) < 0 ? smoothstep(0.17, 0.04, u) * smoothstep(0, 0.35, -Math.sin(a)) : 0);
  S.sheet(ROUND, RINGS, (i, j) => { const u = (j / RINGS) ** 1.25, a = (i / ROUND) * TAU + 1e-3; return { p: at(u, a), jaw: jaw(u, a), kind: 0 }; }, true);
  // Down its throat.
  S.sheet(ROUND, 18, (i, j) => { const f = j / 18, u = f * 0.15, a = (i / ROUND) * TAU + 1e-3; return { p: at(u, a, 0.93 * (1 - f * f)), jaw: jaw(u, a), kind: 2 }; });
  S.sheet(ROUND, 1, (i, j) => { const a = (i / ROUND) * TAU + 1e-3; return { p: at(0, a, 1 - 0.07 * j).add(V(0, 0, -14 * (1 - Math.abs(j - 0.5) * 2))), jaw: jaw(0, a), kind: 2 }; }, false);
  // Two great wings, a small one on its back, and flukes.
  for (const s of [1, -1]) for (const d of [1, -1]) {
    S.sheet(26, 12, (i, j) => { const f = i / 26, g = j / 12, z = lerp(0.17, 0.36, g) * LONG * (1 - f * 0.0) + f * f * 1500 - (1 - g) * f * 160, chord = 1 - f ** 2.4 * 0.9, zz = lerp(0.265 * LONG + f * f * 1650, z, chord); return { p: V(s * (wide(0.26) * WIDE * 0.72 + f * 2300), d * 46 * (1 - f) * Math.sin(Math.PI * g) - 60, zz), fin: f, kind: 1 }; }, s * d > 0);
    S.sheet(14, 8, (i, j) => { const f = i / 14, g = j / 8, zz = LONG * 0.955 + f * f * 520 + g * 360 * (1 - f ** 1.8 * 0.92); return { p: V(s * (10 + f * 860), d * 16 * (1 - f) * Math.sin(Math.PI * g), Math.min(zz, LONG * 1.12)), fin: f * 0.25, kind: 1 }; }, s * d > 0);
  }
  for (const d of [1, -1]) S.sheet(10, 10, (i, j) => { const f = i / 10, g = j / 10; return { p: V(d * 22 * (1 - f) * Math.sin(Math.PI * g), high(0.45) * WIDE * 0.9 + f * 420, LONG * 0.45 + f * 460 + g * 620 * (1 - f * 0.85)), kind: 1 }; }, d < 0);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(S.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(S.n, 3)); g.setAttribute('aLim', new THREE.Float32BufferAttribute(S.l, 3)); g.setIndex(S.i); return g;
}

export class Leviathan extends Prop {
  /** Where its back is: one point past each end, so that the ends are where they should be. */
  readonly spine = Array.from({ length: NODES }, () => V());
  private u = { uSp: { value: this.spine }, uJaw: { value: 0 }, uFlap: { value: 0 }, uSky: { value: V(0, 1, 0) }, uTime: { value: 0 }, uLight: { value: 1 } };
  private eyes: { mesh: THREE.Mesh; look: V3 }[] = []; private eu = [V(0, 0, 1), V(0, 0, 1)].map((v) => ({ uLook: { value: v }, uLid: { value: 0 }, uLight: this.u.uLight }));
  private wake: THREE.ShaderMaterial;
  constructor(world: World) {
    super(world);
    const skin = this.keep(patchLit(new THREE.MeshStandardMaterial({ roughness: 0.55, side: THREE.DoubleSide }), world.lit, {
      key: 'leviathan', uniforms: this.u as unknown as Record<string, THREE.IUniform>, vertPars: BEND, vertNormal: 'mat3 lm; vec3 lq = lay(limb(position), lm); objectNormal = lm * objectNormal;', vertBegin: 'transformed = lq; vB = position; vLim = aLim;',
      fragPars: `uniform float uTime; uniform float uLight; varying vec3 vB; varying vec3 vLim;
        float h31(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
        float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }`,
      color: `float cl = n3(vB * 0.004) * 0.6 + n3(vB * 0.013) * 0.4; float belly = smoothstep(40.0, -210.0, vB.y + 120.0 * (cl - 0.5)) * step(vLim.z, 0.5); vec3 top = mix(vec3(0.016, 0.045, 0.085), vec3(0.045, 0.13, 0.19), cl);
        diffuseColor.rgb = vLim.z > 1.5 ? vec3(0.17, 0.03, 0.05) * (0.5 + cl) : mix(top, vec3(0.52, 0.6, 0.62) * (0.7 + 0.3 * cl), belly * 0.85);
        if (vLim.z < 0.5 && vB.y < -60.0) diffuseColor.rgb *= 0.72 + 0.28 * smoothstep(0.0, 0.25, abs(fract(vB.x * 0.012) - 0.5) * smoothstep(3400.0, 2200.0, vB.z) + step(2900.0, vB.z));`,
      // A map of somewhere, in lights, down each flank and along the wings.
      emissive: `vec3 cell = vB * 0.0125; vec3 ci = floor(cell), cf = fract(cell) - 0.5; float has = step(0.86, h31(ci)); float dotl = has * smoothstep(0.32, 0.05, length(cf + 0.3 * (vec3(h31(ci + 7.0), h31(ci + 3.0), h31(ci + 5.0)) - 0.5)));
        float run = 0.55 + 0.45 * sin(vB.z * 0.0032 - uTime * 3.2); float flank = smoothstep(-150.0, 20.0, vB.y); float line = smoothstep(14.0, 2.0, abs(vB.y - 40.0 - 55.0 * sin(vB.z * 0.0042))) * step(vLim.z, 0.5) * step(260.0, vB.z);
        totalEmissiveRadiance += uLight * (vec3(0.35, 0.95, 1.25) * (dotl * flank * 2.6 * step(vLim.z, 1.5) + line * 1.3) * run + (vLim.z > 1.5 ? vec3(0.8, 0.16, 0.1) * 0.22 * (0.6 + 0.4 * sin(vB.z * 0.02 - uTime * 6.0)) : vec3(0.0)) + (vLim.z > 0.5 && vLim.z < 1.5 ? vec3(0.1, 0.42, 0.6) * smoothstep(0.55, 1.0, vLim.x) * 0.7 * run : vec3(0.0)));`,
    }));
    const m = new THREE.Mesh(this.keep(form()), skin); m.frustumCulled = false; this.solid.add(m);
    for (const i of [0, 1]) {
      const eye = this.keep(patchLit(new THREE.MeshStandardMaterial({ roughness: 0.08, color: 0xffffff }), world.lit, { key: 'leviathan-eye', uniforms: this.eu[i] as unknown as Record<string, THREE.IUniform>, vertPars: 'varying vec3 vO;', vertBegin: 'vO = position;', fragPars: 'uniform vec3 uLook; uniform float uLid; uniform float uLight; varying vec3 vO;',
        color: 'vec3 od = normalize(vO); float ang = acos(clamp(dot(od, uLook), -1.0, 1.0)); float iris = smoothstep(0.62, 0.58, ang), pup = smoothstep(0.27, 0.24, ang); float lid = step(0.86 - 1.75 * uLid, abs(od.y)); diffuseColor.rgb = mix(mix(mix(vec3(0.5, 0.55, 0.55), vec3(0.5, 0.33, 0.06), iris), vec3(0.004), pup), vec3(0.03, 0.08, 0.12), lid);',
        emissive: 'float fib = 0.6 + 0.4 * sin(atan(od.y - uLook.y, od.z - uLook.z + 1e-5) * 34.0 + ang * 20.0); totalEmissiveRadiance += uLight * (1.0 - lid) * (vec3(1.5, 0.95, 0.24) * iris * (1.0 - pup) * fib * smoothstep(0.18, 0.5, ang) * 0.95 + vec3(1.6) * smoothstep(0.13, 0.05, distance(od, normalize(uLook + vec3(0.0, 0.26, 0.17)))));' }));
      const e = new THREE.Mesh(this.keep(new THREE.SphereGeometry(EYE.r, 40, 28)), eye); e.frustumCulled = false; this.solid.add(e); this.eyes.push({ mesh: e, look: this.eu[i]!.uLook.value });
    }
    // Motes that come out of nowhere with it.
    const N = 900, pos = new Float32Array(N * 3), al = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const a = Math.random() * TAU, u = Math.random(), r = 0.9 + 1.5 * Math.random() ** 2; pos.set([Math.cos(a) * wide(u) * WIDE * r, Math.sin(a) * (high(u) + 0.25) * WIDE * r, u * LONG * 1.05], i * 3); al[i * 3 + 2] = Math.random(); }
    const pg = this.keep(new THREE.BufferGeometry()); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('aLim', new THREE.BufferAttribute(al, 3));
    this.wake = this.keep(new THREE.ShaderMaterial({ uniforms: this.u as unknown as Record<string, THREE.IUniform>, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `${BEND}\n uniform float uTime; varying float vA;\n#include <common>\n#include <logdepthbuf_pars_vertex>\nvoid main() { mat3 m; vec3 q = lay(position + 60.0 * vec3(sin(uTime + aLim.z * 40.0), cos(uTime * 0.8 + aLim.z * 60.0), 0.0), m); vA = 0.4 + 0.6 * sin(uTime * 3.0 + aLim.z * 90.0); vB = position; vLim = aLim; vec4 mv = modelViewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(9000.0 / max(-mv.z, 1.0), 1.5, 9.0);\n#include <logdepthbuf_vertex>\n}`,
      fragmentShader: 'uniform float uLight; varying float vA;\n#include <common>\n#include <logdepthbuf_pars_fragment>\nvoid main() {\n#include <logdepthbuf_fragment>\n float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.35, 0.85, 1.1) * smoothstep(0.5, 0.0, d) * max(vA, 0.0) * uLight, 1.0); }' }));
    const w = new THREE.Points(pg, this.wake); w.frustumCulled = false; this.glow.add(w);
    this.glow.add(new THREE.Mesh(this.keep(new THREE.SphereGeometry(0.01, 3, 2)), this.keep(glowMat('c = vec3(0.0);'))));
  }
  /** `anchor` system space; the spine is measured from it. `look` too is from there: whoever it is looking at. `light` 0 to 1 brings it out of the dark. */
  pose(anchor: V3, up: V3, o: { jaw: number; flap: number; time: number; light: number; look: V3 | null; lid: number }) {
    const u = this.u; u.uJaw.value = o.jaw; u.uFlap.value = o.flap; u.uSky.value.copy(up); u.uTime.value = o.time % 1000; u.uLight.value = o.light;
    this.show(anchor, q1.identity());
    const f = EYE.u * (NODES - 3), i = Math.floor(f), k = f - i, S = this.spine, p = a.copy(S[i + 1]!).lerp(S[i + 2]!, k), t = b.copy(S[i + 2]!).sub(S[i + 1]!).normalize(), s = c.copy(t).cross(up).normalize().clone(), n = d.copy(s).cross(t).clone();
    this.eyes.forEach((e, j) => { const side = j ? 1 : -1; e.mesh.position.copy(p).addScaledVector(s, side * wide(EYE.u) * WIDE * 0.955).addScaledVector(n, EYE.y * WIDE); e.mesh.quaternion.setFromRotationMatrix(m1.makeBasis(s, n, t)); this.eu[j]!.uLid.value = o.lid; const L = o.look ? a1.copy(o.look).sub(e.mesh.position).applyQuaternion(q1.copy(e.mesh.quaternion).invert()).normalize() : a1.set(side, 0, -0.4).normalize(); if (L.x * side < 0.3) L.set(side, L.y * 0.4, -0.5).normalize(); e.look.lerp(L, 0.25).normalize(); });
  }
  /** Lays the back along a way, head at `head` metres along it. `sway` metres it swims up and down by at the tail. */
  lay(way: (l: number, out: V3) => V3, head: number, stroke: number, up: V3, sway: number) { for (let i = 0; i < NODES; i++) { const u = (i - 1) / (NODES - 3), p = way(head - u * LONG, this.spine[i]!); p.addScaledVector(up, Math.sin(stroke - u * 7.5) * sway * (0.06 + Math.max(u, 0) ** 1.5)); } }
}
const a = V(), b = V(), c = V(), d = V(), a1 = V(), q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4();
