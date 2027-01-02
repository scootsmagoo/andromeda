import * as THREE from 'three';
import { TAU, type Rgb } from '../../core/math';
import { ARCS, LOFT, LOW, PIPES, RINGS, SEA, STRANDS, TALL, along } from '../../game/strange/song/plan';
import { patchLit } from '../lit';
import { NOISE_GLSL } from '../shaders/common';
import type { World } from '../world';
import { FIGURE, FX, TINT, glow, seaGlsl, type Beat } from './song-look';

/** The ground that is not in pieces: hills made of bass, strings wide enough to run along, walls of voices, and what comes up out of the dark at the end. */
const f = (v: number) => (Number.isInteger(v) ? `${v}.0` : `${v}`);

/** Heights are worked out on the card by the sum that `hill` in plan.ts does. */
export class Hills {
  readonly mesh: THREE.Mesh; private bin: { dispose(): void }[] = []; readonly h = { value: [0, 0, 0, 0] }; readonly woke = { value: 0 };
  constructor(world: World, beat: Beat) {
    const P: number[] = [], I: number[] = [], R = 62, S = 120; for (let i = 0; i <= R; i++) for (let j = 0; j <= S; j++) { const r = LOW.r * (i / R), a = (j / S) * TAU; P.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
    for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, b = a + S + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(I);
    const bumps = PIPES.map((p, i) => `h += ${f(p.h)} * uH[${i}] * exp(-dot(p - vec2(${f(p.hx)}, ${f(p.hz)}), p - vec2(${f(p.hx)}, ${f(p.hz)})) / ${i === 2 ? '74.0' : '60.0'});`).join(' ');
    const m = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.75 }), world.self, {
      key: 'song-hills', uniforms: { ...beat, uH: this.h, uWoke: this.woke },
      vertPars: `uniform float uH[4]; varying vec3 vP; float hill(vec2 p) { float e = 1.0 - smoothstep(38.0, 50.0, length(p)), h = 1.15 * uH[3] * cos(p.x * 0.19) * cos(p.y * 0.16 + 0.6); ${bumps} return h * e; }`,
      vertNormal: 'float h0 = hill(position.xz), hx = hill(position.xz + vec2(0.4, 0.0)), hz = hill(position.xz + vec2(0.0, 0.4)); objectNormal = normalize(vec3((h0 - hx) / 0.4, 1.0, (h0 - hz) / 0.4));', vertBegin: 'transformed.y += h0; vP = transformed;',
      fragPars: `varying vec3 vP; uniform float uCh[5], uSw[5], uT, uWoke, uAir; ${NOISE_GLSL}`,
      color: `float gN = vfbm(vec3(vP.xz * 0.22, 1.0), 4), gM = vnoise(vec3(vP.xz * 3.1, 2.0)); diffuseColor.rgb = mix(vec3(0.012, 0.03, 0.045), vec3(0.05, 0.16, 0.15), smoothstep(0.3, 0.75, gN + vP.y * 0.05)) * (0.7 + 0.5 * gM);`,
      emissive: `{ float q = vP.y / 0.62 + (gN - 0.5) * 1.1, w = max(fwidth(q), 1e-4), line = 1.0 - smoothstep(0.03 + w * 0.5, 0.07 + w * 1.6, abs(fract(q) - 0.5)); line *= 1.0 - smoothstep(0.25, 0.7, w);
        float far = 1.0 - smoothstep(30.0, 50.0, length(vP.xz)), ring = 0.5 + 0.5 * sin(length(vP.xz - vec2(0.0, 40.0)) * 0.5 - uT * 2.2); vec3 lo = vec3(0.02, 0.3, 0.42), hi = vec3(0.35, 1.0, 0.55);
        totalEmissiveRadiance += mix(lo, hi, smoothstep(-0.5, 7.0, vP.y)) * (line * (0.12 + 0.35 * uSw[2] + 1.2 * uCh[2] * (0.4 + 0.6 * ring)) * (0.45 + 0.55 * far) * (0.3 + 0.7 * uAir) + 0.02 * uCh[2] * (1.0 + vP.y)); }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.position.set(LOW.x, LOW.y, LOW.z); this.mesh.rotation.y = -(82 * Math.PI) / 180; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.bin.push(g, m);
  }
  dispose() { for (const b of this.bin) b.dispose(); }
}

/** Wound with gold wire, each as thick as a tree. Not there at all unless it is sounding. */
export class Ropes {
  readonly mesh: THREE.Mesh; readonly on = { value: STRANDS.map(() => 0) }; private bin: { dispose(): void }[] = [];
  constructor(world: World, beat: Beat) {
    const P: number[] = [], N: number[] = [], T: number[] = [], I: number[] = [], S = 150, Q = 14, a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 }, t = new THREE.Vector3(), r = new THREE.Vector3(), u = new THREE.Vector3();
    for (const s of STRANDS) for (let i = 0; i <= S; i++) {
      const k = i / S; along(s, k, a); along(s, Math.min(1, k + 0.002), b); if (k >= 0.998) { b.x = a.x; b.y = a.y; b.z = a.z; along(s, 0.997, a); } t.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize(); r.set(-t.z, 0, t.x).normalize(); u.crossVectors(r, t).negate(); if (u.y < 0) u.negate(); along(s, k, a);
      for (let j = 0; j <= Q; j++) { const w = (j / Q) * TAU, c = Math.cos(w), n = Math.sin(w); P.push(a.x + r.x * c * s.r + u.x * n * s.r * 0.5, a.y - s.r * 0.5 + u.y * n * s.r * 0.5, a.z + r.z * c * s.r + u.z * n * s.r * 0.5); N.push(r.x * c + u.x * n, u.y * n, r.z * c + u.z * n); T.push(k, w / TAU, s.id, i ? 1 : 0); }
      if (i < S) for (let j = 0; j < Q; j++) { const q = STRANDS.indexOf(s) * (S + 1) * (Q + 1) + i * (Q + 1) + j, e = q + Q + 1; I.push(q, q + 1, e, e, q + 1, e + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 4)); g.setIndex(I);
    const m = patchLit(new THREE.MeshStandardMaterial({ color: 0x8a5a1c, roughness: 0.34, side: THREE.DoubleSide }), world.self, {
      key: 'song-ropes', uniforms: { ...beat, uOn: this.on }, vertPars: `uniform float uOn[${STRANDS.length}], uB; attribute vec4 aT; varying vec4 vT; varying float vOn; varying vec3 vP;`,
      vertBegin: 'vOn = uOn[int(aT.z + 0.5)]; vT = aT; vP = position; transformed.y += 0.32 * vOn * sin(aT.x * 18.849556) * cos(uB * 6.2831853 + aT.z);',
      fragPars: `varying vec4 vT; varying float vOn; varying vec3 vP; uniform float uT, uCh[5]; ${NOISE_GLSL}`,
      color: '{ if (hash12(floor(vec2(vT.x * 900.0, vT.y * 14.0))) * 0.97 > vOn * 1.15) discard; float w = 0.5 + 0.5 * sin((vT.x * 190.0 + vT.y) * 6.28318); diffuseColor.rgb *= 0.45 + 0.75 * w; }',
      emissive: '{ float w = 0.5 + 0.5 * sin((vT.x * 190.0 + vT.y) * 6.28318), run = pow(0.5 + 0.5 * sin(vT.x * 60.0 - uT * 9.0), 6.0), top = smoothstep(0.08, 0.25, vT.y) * smoothstep(0.42, 0.25, vT.y), edge = 1.0 - smoothstep(0.0, 0.07, abs(vT.y - 0.5) > 0.25 ? min(vT.y, 1.0 - vT.y) : abs(vT.y - 0.5)); totalEmissiveRadiance += vec3(1.0, 0.6, 0.14) * vOn * (0.05 + top * (0.12 * w + 0.7 * run + 0.4 * uCh[3] * w) + edge * 0.9); }',
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.bin.push(g, m);
  }
  dispose() { for (const b of this.bin) b.dispose(); }
}

/** Walls that are being sung: tall arches of light, side by side, as solid as anything until the breath runs out. */
export class Walls {
  readonly mesh: THREE.Mesh; private lv: THREE.InstancedBufferAttribute; private geo = new THREE.InstancedBufferGeometry(); private mat: THREE.ShaderMaterial;
  constructor(world: World, beat: Beat) {
    const P: number[] = [], I: number[] = [], S = 14, g = this.geo; for (let i = 0; i <= S; i++) P.push(i / S, 0, 0, i / S, 1, 0); for (let i = 0; i < S; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const n = RINGS.length * ARCS, A = new Float32Array(n * 3), L = new Float32Array(n * 2); for (let r = 0; r < 3; r++) for (let a = 0; a < ARCS; a++) A.set([RINGS[r]!, (a / ARCS) * TAU, r], (r * ARCS + a) * 3); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 3)); this.lv = new THREE.InstancedBufferAttribute(L, 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aL', this.lv); g.instanceCount = n;
    this.mat = glow(world, beat, `attribute vec3 aA; attribute vec2 aL; varying vec3 vQ; varying vec2 vL; varying vec3 vV; void main() { float a = aA.y + position.x * ${f(TAU / ARCS)}; vQ = vec3(position.xy, aA.z); vL = aL; vec4 v = modelViewMatrix * vec4(sin(a) * aA.x, position.y * ${f(TALL)}, -cos(a) * aA.x, 1.0); vV = v.xyz; gl_Position = projectionMatrix * v; }`,
      `varying vec3 vQ; varying vec2 vL; uniform float uT, uCh[5], uAir; ${FX} ${NOISE_GLSL}
      void main() { if (gap() < 0.0) discard; float n = 3.0 + vQ.z, u = fract(vQ.x * n) - 0.5, id = floor(vQ.x * n), y = vQ.y * ${f(TALL)}, tall = 0.62 + 0.3 * hash12(vec2(id, vQ.z * 7.0 + 1.0)), up = vL.x; y /= max(0.05, up);
        float half1 = 0.4 * sqrt(max(0.0, 1.0 - smoothstep(tall * 0.55, tall, vQ.y / max(up, 0.05)) * 1.0)), rim = 1.0 - smoothstep(0.0, 0.05, abs(abs(u) - half1)), inside = step(abs(u), half1) * step(vQ.y, tall * up);
        float ribs = 0.5 + 0.5 * sin(u * 60.0 + sin(vQ.y * 5.0 + uT * 1.4 + id) * 1.6), mouth = 1.0 - smoothstep(0.05, 0.16, length(vec2(u * 1.3, vQ.y - tall * 0.66 * up))), breathing = 0.6 + 0.4 * sin(uT * 2.0 + id * 1.7);
        vec3 c = mix(vec3(0.55, 0.16, 0.95), vec3(1.0, 0.42, 0.66), smoothstep(0.0, 0.8, vQ.y)); float near = smoothstep(0.6, 3.5, -vV.z);
        float body = inside * (0.1 + 0.16 * ribs) * (0.45 + 0.8 * uCh[4]) * (1.0 - 0.75 * vQ.y) + rim * step(vQ.y, tall * up) * 0.5 + inside * mouth * breathing * 0.8 * (0.3 + uCh[4]);
        float foot = (1.0 - smoothstep(0.0, 0.012, vQ.y)) * (up > 0.5 ? 1.0 : 0.0), next = (1.0 - smoothstep(0.0, 0.02, vQ.y)) * vL.y * step(0.5, fract(vQ.x * 9.0));
        gl_FragColor = vec4((c * body * up * (0.35 + 0.65 * near) + c * foot + vec3(0.9, 0.95, 1.0) * next * 1.4) * 1.1, 0.0); }`);
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.position.set(LOFT.x, LOFT.y + 0.03, LOFT.z); this.mesh.frustumCulled = false;
  }
  /** `lv` how much of it there is; `soon` whether it is about to open. */
  set(ring: number, arc: number, lv: number, soon: number) { this.lv.setXY(ring * ARCS + arc, lv, soon); }
  flush() { this.lv.needsUpdate = true; }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

/** What fills the dark once it has been finished: a country, a tide, a turning wheel or the player's own seven colours. The sum is `sea` in plan.ts. */
export class Shore {
  readonly mesh: THREE.Mesh; readonly up = { value: 0 }; private bin: { dispose(): void }[] = [];
  constructor(world: World, beat: Beat) {
    const P: number[] = [], I: number[] = [], R = 120, S = 200; for (let i = 0; i <= R; i++) for (let j = 0; j <= S; j++) { const r = SEA.r * (i / R) ** 1.25, a = (j / S) * TAU; P.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
    for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, b = a + S + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(I);
    const m = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.6 }), world.self, {
      key: 'song-shore', uniforms: { ...beat, uUp: this.up }, vertPars: `uniform float uT, uUp, uWave; varying vec3 vP; ${seaGlsl(SEA.y)}`,
      vertNormal: 'float h0 = sea(position.xz), hx = sea(position.xz + vec2(1.0, 0.0)), hz = sea(position.xz + vec2(0.0, 1.0)); objectNormal = normalize(vec3(h0 - hx, 1.0, h0 - hz));', vertBegin: 'transformed.y += h0 - 40.0 * (1.0 - uUp); vP = transformed;',
      fragPars: `varying vec3 vP; uniform float uT, uB, uUp, uWave, uCh[5]; uniform vec4 uEnd; uniform vec3 uOwn[7]; ${NOISE_GLSL} ${FIGURE} float gLine; vec3 gHue;`,
      color: `{ float r = length(vP.xz); if (r > uWave || uUp < 0.01) discard; float a = r > 0.01 ? atan(vP.z, vP.x) : 0.0, n = vfbm(vec3(vP.xz * 0.045, 3.0), 4), n2 = vnoise(vec3(vP.xz * 0.9, 1.0)), n3 = vnoise(vec3(vP.xz * vec2(4.2, 4.2), 5.0));
        // A country, with paths through it. A clear sea. A wheel. Seven colours, in the order they were played.
        float field = n * 1.4 + 0.25 * n2, path = 1.0 - smoothstep(0.012, 0.03, abs(n - 0.47)); vec3 land = mix(mix(vec3(0.42, 0.22, 0.05), vec3(0.66, 0.42, 0.08), smoothstep(0.4, 0.95, field)), vec3(0.2, 0.3, 0.07), smoothstep(0.62, 0.42, field) * 0.8) * (0.65 + 0.6 * n3), tide = mix(vec3(0.004, 0.05, 0.075), vec3(0.03, 0.3, 0.28), n), wheel = mix(vec3(0.3, 0.05, 0.09), vec3(0.72, 0.24, 0.2), 0.5 + 0.5 * sin(a * 6.0 + r * 0.05 - uT * 0.12));
        float ring = r / 26.0 + (n - 0.5) * 0.35; int i = int(mod(floor(ring), 7.0)); vec3 own = uOwn[i]; vec3 mine = own * (0.16 + 0.3 * n) * (0.7 + 0.5 * n3);
        float roll = 0.45 + 0.75 * smoothstep(0.25, 0.75, vnoise(vec3(vP.xz * 0.02, 8.0))); diffuseColor.rgb = (land * 0.62 * uEnd.x + tide * 0.7 * uEnd.y + wheel * 0.42 * uEnd.z + mine * 0.6 * uEnd.w) * roll;
        float rip = pow(0.5 + 0.5 * sin(r * 0.42 - uB * 1.5708), 10.0), rings = 1.0 - smoothstep(0.02, 0.07, abs(fract(ring) - 0.5) - 0.42 > 0.0 ? 0.0 : 1.0), spoke = 1.0 - smoothstep(0.0, 0.05, abs(sin(a * 6.0 + r * 0.05 - uT * 0.12)));
        float front = exp(-abs(r - uWave) * 0.12);
        gHue = vec3(1.0, 0.7, 0.25) * (path * 0.8 + rip * 0.12) * uEnd.x + vec3(0.15, 1.0, 0.85) * (rip * 0.7 + 0.8 * step(0.986, hash12(floor(vP.xz * 1.3))) * (0.5 + 0.5 * sin(uT * 2.0 + vP.x))) * uEnd.y + vec3(1.0, 0.42, 0.45) * (spoke * 0.7 + rip * 0.4) * uEnd.z + own * (rip * 0.55 + smoothstep(0.44, 0.5, abs(fract(ring) - 0.5)) * 1.1) * uEnd.w; gHue += vec3(1.0, 0.85, 0.6) * front * 3.0; }`,
      rough: 'roughnessFactor = mix(0.8, 0.16, uEnd.y);', emissive: 'totalEmissiveRadiance += gHue * (0.5 + 0.7 * uCh[0] + 0.4 * uCh[2]);',
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.bin.push(g, m);
  }
  dispose() { for (const b of this.bin) b.dispose(); }
}

/** A gong the size of a hill, hung over the orchestra like a moon. Round its rim goes the round, a mark to a beat, with the place where it stops left blank. */
export class Moon {
  readonly mesh: THREE.Mesh; readonly dir = new THREE.Vector3(0.05, 0.42, -1).normalize(); private bin: { dispose(): void }[] = []; readonly hue = { value: new THREE.Vector3(...TINT[0]!) }; readonly lit = { value: 0 }; readonly ever = { value: 0 };
  constructor(_world: World, beat: Beat) {
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...beat, uHue: this.hue, uLit: this.lit, uEver: this.ever },
      vertexShader: `varying vec2 vQ;\n#include <common>\n#include <logdepthbuf_pars_vertex>\nvoid main() { vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}`,
      fragmentShader: `varying vec2 vQ; uniform float uT, uB, uAir, uLit, uEver, uCh[5]; uniform vec3 uHue;\n#include <common>\n#include <logdepthbuf_pars_fragment>\n${NOISE_GLSL} ${FIGURE}
      void main() {\n#include <logdepthbuf_fragment>
        float r = length(vQ), a = r > 1e-4 ? fract(atan(vQ.x, vQ.y) / 6.2831853 + 1.0) : 0.0, bar = floor(uB / 4.0), k = fract(uB / 4.0); vec2 q = vQ * 1.16;
        float s0 = hash12(vec2(bar, 3.0)), s1 = hash12(vec2(bar + 1.0, 3.0)), g0 = sand(q, 2.0 + floor(s0 * 4.0), 6.0 + floor(fract(s0 * 7.0) * 4.0), 0.09), g1 = sand(q, 2.0 + floor(s1 * 4.0), 6.0 + floor(fract(s1 * 7.0) * 4.0), 0.09), g = mix(g0, g1, smoothstep(0.85, 1.0, k)) * (1.0 - smoothstep(0.8, 0.84, r));
        float hammer = vnoise(vec3(vQ * 22.0, 1.0)), pulse = uCh[0] * 0.7 + uCh[3] * 0.4 + uCh[4] * 0.4 + uCh[1] * 0.25, face = (0.35 + 0.65 * smoothstep(1.0, 0.1, length(vQ - vec2(-0.25, 0.3)))) * (0.75 + 0.5 * hammer);
        vec3 c = uHue * face * (0.05 + 0.32 * uAir * (0.6 + 0.4 * pulse)) + mix(uHue, vec3(1.0), 0.5) * g * (0.12 + 1.3 * uAir * (0.35 + pulse));
        // The rim.
        float beat = floor(a * 32.0), f = fract(a * 32.0), mark = smoothstep(0.06, 0.12, f) * smoothstep(0.94, 0.88, f) * smoothstep(0.865, 0.875, r) * smoothstep(0.955, 0.945, r), blank = beat >= 26.0 ? 1.0 - uEver : 0.0, past = step(a * 32.0, uB), strong = mod(beat, 4.0) < 0.5 ? 1.0 : 0.6;
        c += mark * mix(mix(uHue * 0.14, mix(uHue, vec3(1.0), 0.55) * 2.6, past) * strong, vec3(0.012), blank); float outline = smoothstep(0.865, 0.87, r) * smoothstep(0.95, 0.945, r) * (1.0 - smoothstep(0.0, 0.006, min(abs(r - 0.872), abs(r - 0.942)))); c += blank * outline * vec3(0.5) + blank * past * mark * vec3(0.1, 0.1, 0.12);
        float head = 1.0 - smoothstep(0.0, 0.035, length(vQ - 0.91 * vec2(sin(uB / 32.0 * 6.2831853), cos(uB / 32.0 * 6.2831853)))); c += vec3(3.0) * head * head;
        c *= 1.0 - smoothstep(0.985, 1.0, r) * 0.9; gl_FragColor = vec4(max(c * uLit, vec3(0.0005)), 1.0); }` });
    const g = new THREE.CircleGeometry(1, 128); this.mesh = new THREE.Mesh(g, m); const at = this.dir.clone().multiplyScalar(720); this.mesh.position.copy(at); this.mesh.scale.setScalar(150); this.mesh.lookAt(0, 0, 0); this.mesh.frustumCulled = false; this.bin.push(g, m);
  }
  dispose() { for (const b of this.bin) b.dispose(); }
}
/** The dark, and what colour it goes. */
export const SKY = /* glsl */ `
  float up = d.y, a = atan(d.x, -d.z); vec3 c = vec3(0.0022, 0.0028, 0.0055) + vec3(0.004, 0.005, 0.012) * exp(-abs(up) * 4.0);
  float curl = sin(a * 7.0 + sin(up * 9.0 + uT * 0.12) * 1.6) * 0.5 + 0.5, high = exp(-abs(up - 0.16 - 0.06 * sin(a * 3.0 + uT * 0.05)) * 7.0);
  for (int i = 0; i < 5; i++) { float w = float(i) == 1.0 ? -1.4 : float(i) == 2.0 ? 1.43 : float(i) == 3.0 ? -0.47 : float(i) == 4.0 ? 0.52 : 0.0, x = cos(a - w); c += uTint[i] * (0.006 + 0.03 * uCh[i]) * uSw[i] * pow(max(0.0, 0.5 + 0.5 * x), 6.0) * (exp(-abs(up) * 3.5) + high * curl); }
  float day = uDay; if (day > 0.0) {
    float m = pow(max(0.0, 0.5 + 0.5 * dot(d, uMoon)), 8.0), low = exp(-max(up, 0.0) * 3.6), neb = vfbm(d * 3.0 + vec3(0.0, uT * 0.008, 0.0), 4);
    vec3 home = mix(vec3(0.02, 0.022, 0.085), vec3(0.8, 0.27, 0.07), low * (0.12 + 0.88 * m)) + vec3(1.2, 0.55, 0.16) * m * m * 0.4 + vec3(0.5, 0.2, 0.12) * smoothstep(0.45, 0.8, neb) * (1.0 - low) * 0.5;
    float cur = pow(max(0.0, sin(a * 4.0 + neb * 9.0 + uT * 0.06)), 3.0) * smoothstep(0.02, 0.25, up) * smoothstep(1.0, 0.3, up); vec3 away = vec3(0.006, 0.02, 0.06) + vec3(0.012, 0.09, 0.12) * low + mix(vec3(0.05, 0.9, 0.5), vec3(0.3, 0.2, 1.0), smoothstep(0.1, 0.6, up)) * cur * (0.55 + 0.6 * uCh[4]);
    float rr = acos(clamp(dot(d, uMoon), -1.0, 1.0)), wheel = pow(0.5 + 0.5 * sin(rr * 26.0 - uT * 0.35), 5.0); vec3 again = mix(vec3(0.045, 0.016, 0.075), vec3(0.75, 0.2, 0.19), exp(-rr * 1.9)) * (0.45 + 0.55 * low) + vec3(1.0, 0.42, 0.4) * wheel * 0.3 * exp(-rr * 0.9);
    float band = rr * 4.0 + neb * 2.6 - uT * 0.02 + 7.0, bf = smoothstep(0.25, 0.75, fract(band)); vec3 own = mix(uOwn[int(mod(floor(band), 7.0))], uOwn[int(mod(floor(band) + 1.0, 7.0))], bf); vec3 mine = own * (0.025 + 0.14 * low + 0.5 * pow(smoothstep(0.35, 0.8, neb), 2.0) + 0.1 * exp(-abs(fract(band) - 0.5) * 9.0)) + vec3(0.008, 0.008, 0.03);
    c = mix(c, home * uEnd.x + away * uEnd.y + again * uEnd.z + mine * uEnd.w, day); }
  return c;`;
export const SKY_PARS = `uniform float uCh[5], uSw[5], uDay; uniform vec3 uTint[5], uMoon, uOwn[7]; uniform vec4 uEnd; ${NOISE_GLSL}`;

/** A shaft of light, from `y1` down to `y0`. */
export class Shaft {
  readonly mesh: THREE.Mesh; readonly k = { value: 0 }; private bin: { dispose(): void }[] = [];
  constructor(world: World, beat: Beat, r0: number, r1: number, h: number, tint: Rgb) {
    const g = new THREE.CylinderGeometry(r1, r0, h, 40, 1, true).translate(0, h / 2, 0), m = glow(world, beat, 'varying vec3 vN, vV; varying float vH; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vV = v.xyz; vN = normalMatrix * normal; vH = uv.y; gl_Position = projectionMatrix * v; }', `uniform float uK, uT; uniform vec3 uTintC; varying vec3 vN; varying float vH; ${FX}\nvoid main() { float d = gap(); if (d < 0.0) discard; float n = abs(dot(normalize(vN + vec3(1e-5)), normalize(vV))), a = n * n * (0.25 + 0.75 * (1.0 - vH)) * smoothstep(0.0, 0.5, d) * smoothstep(1.0, 0.8, vH); gl_FragColor = vec4(uTintC * a * uK * (0.9 + 0.1 * sin(uT * 0.7 + vH * 20.0)), 0.0); }`, { uK: this.k, uTintC: { value: new THREE.Vector3(...tint) } });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.bin.push(g, m);
  }
  dispose() { for (const b of this.bin) b.dispose(); }
}
