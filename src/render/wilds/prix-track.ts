import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { spend } from '../../core/spare';
import { THEMES, LOOK, Z, spot, type Track } from '../../game/wilds/prix/plan';
import type { Race } from '../../game/wilds/prix/sim';
import { patchLit } from '../lit';
import { DEPTH_GLSL } from '../shaders/common';
import type { World } from '../world';

/** The road: a ribbon with lights along it, the fields that keep people on it, and what lies about on it. Everything is in metres round the middle of the circuit. */

type V3 = THREE.Vector3;
export const OVER = { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;
/** Behind something solid: nothing to add. */
export const HID = /* glsl */ `if (viewDepth(gl_FragCoord.xy / uRes) < 0.999 / gl_FragCoord.w) discard;`;
const m4 = new THREE.Matrix4(), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), o = spot();
/** Stands something on the road at s, x across and y up, nose along the way. */
export function stand(t: Track, s: number, x: number, y: number, out: THREE.Matrix4, k = 1) {
  t.at(s, o); va.set(o.rx, o.ry, o.rz).multiplyScalar(k); vb.set(o.ux, o.uy, o.uz).multiplyScalar(k); vc.set(-o.tx, -o.ty, -o.tz).multiplyScalar(k);
  return out.makeBasis(va, vb, vc).setPosition(o.px + o.rx * x + o.ux * y, o.py + o.ry * x + o.uy * y, o.pz + o.rz * x + o.uz * y);
}
export const place = (t: Track, s: number, x: number, y: number, out: V3) => { t.at(s, o); return out.set(o.px + o.rx * x + o.ux * y, o.py + o.ry * x + o.uy * y, o.pz + o.rz * x + o.uz * y); };

/** Shape of the road from side to side: how far out from its edge, how high, which part of it, and which way it faces. */
const CUT: readonly [side: number, out: number, up: number, part: number, nx: number, ny: number][] = [
  [-1, 0, 0, 0, 0, 1], [1, 0, 0, 0, 0, 1],
  [1, 0, 0, 1, -0.7, 0.7], [1, 7, 7, 1, -0.7, 0.7], [1, 7, 7, 1, 0, 1], [1, 15, 7, 1, 0, 1], [1, 15, 7, 2, 1, 0], [1, 15, -7, 2, 1, 0], [1, 15, -7, 2, 0.3, -0.95], [0, 0, -24, 2, 0, -1],
  [0, 0, -24, 2, 0, -1], [-1, 15, -7, 2, -0.3, -0.95], [-1, 15, -7, 2, -1, 0], [-1, 15, 7, 2, -1, 0], [-1, 15, 7, 1, 0, 1], [-1, 7, 7, 1, 0, 1], [-1, 7, 7, 1, 0.7, 0.7], [-1, 0, 0, 1, 0.7, 0.7],
];
const ROWS = 90;

export class Road {
  readonly solid = new THREE.Group(); readonly glow = new THREE.Group();
  private bin: { dispose(): void }[] = []; private time = { value: 0 }; private near = { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) }; private power = { value: 1 };
  private crates!: THREE.InstancedMesh; private hoops!: THREE.InstancedMesh; private hot!: THREE.InstancedBufferAttribute; private crateK: Float32Array; private soup!: THREE.InstancedMesh; private bills!: THREE.InstancedMesh;
  private work: Generator<void>; done = false; private hoopT: Float32Array;
  constructor(private world: World, readonly track: Track) { this.crateK = new Float32Array(track.crates.length).fill(1); this.hoopT = new Float32Array(track.hoops.length).fill(9); this.work = this.build(); }
  private keep<T extends { dispose(): void }>(q: T) { this.bin.push(q); return q; }
  grow(ms: number) { if (!this.done && spend(ms, () => !!this.work.next().done)) this.done = true; return this.done; }

  private *build(): Generator<void> {
    const t = this.track, step = 2, rings = Math.ceil(t.n / step), C = CUT.length, road = this.roadSkin(), edge = this.edgeSkin(), wall = this.wallSkin(), edges: THREE.BufferGeometry[] = [], walls: THREE.BufferGeometry[] = [];
    for (let a = 0; a < rings; a += ROWS) {
      const n = Math.min(ROWS, rings - a) + 1, pos = new Float32Array(n * C * 3), nor = new Float32Array(n * C * 3), aR = new Float32Array(n * C * 4), aA = new Float32Array(n * C * 3), aB = new Float32Array(n * C * 3), idx: number[] = [], aG = new Float32Array(n * C);
      const eN = n * 4, eP = new Float32Array(eN * 3), eQ = new Float32Array(eN * 3), eS = new Float32Array(eN * 4), eC = new Float32Array(eN * 3), eI: number[] = [], wP = new Float32Array(eN * 3), wS = new Float32Array(eN * 4), wC = new Float32Array(eN * 3), wI: number[] = [];
      const holes: boolean[] = [];
      for (let r = 0; r < n; r++) {
        const i = ((a + r) * step) % t.n, s = (a + r) * step >= t.n ? t.L : i * t.ds, w = t.w[i]!, L = LOOK[THEMES[t.look[i]!]!]; t.at(s, o); holes.push(!!(t.zone[i]! & Z.gap));
        let lip = 9; for (let q = 1; q < 9; q++) if (t.zone[(i + q * 4) % t.n]! & Z.gap || t.zone[(i - q * 4 + t.n) % t.n]! & Z.gap) { lip = q; break; }
        for (let c = 0; c < C; c++) {
          const [sd, out, up, part, nx, ny] = CUT[c]!, x = sd * (w + out), k = r * C + c; pos[k * 3] = o.px + o.rx * x + o.ux * up; pos[k * 3 + 1] = o.py + o.ry * x + o.uy * up; pos[k * 3 + 2] = o.pz + o.rz * x + o.uz * up;
          nor[k * 3] = o.rx * nx + o.ux * ny; nor[k * 3 + 1] = o.ry * nx + o.uy * ny; nor[k * 3 + 2] = o.rz * nx + o.uz * ny; aR.set([x, s, w, part], k * 4); aA.set(L.a, k * 3); aB.set(L.b, k * 3); aG[k] = 1 - lip / 9;
          if (r < n - 1 && c % 2 === 0) { const p = k, q = k + 1, v = k + C, u = k + C + 1; if (!(holes[r] )) idx.push(p, q, u, p, u, v); }
        }
        for (const [e, sd] of [-1, 1].entries()) for (let q = 0; q < 2; q++) {
          const k = r * 4 + e * 2 + q, x = sd * (w + 7), p = i * 3; eP.set([o.px + o.rx * x + o.ux * 9, o.py + o.ry * x + o.uy * 9, o.pz + o.rz * x + o.uz * 9], k * 3); eQ.set([t.t[p]!, t.t[p + 1]!, t.t[p + 2]!], k * 3); eS.set([q * 2 - 1, s, holes[r] ? 0.25 : 1, sd], k * 4); eC.set(e ? L.a : L.a, k * 3);
          const h = q * 44, y = sd * (w + 3); wP.set([o.px + o.rx * y + o.ux * (4 + h), o.py + o.ry * y + o.uy * (4 + h), o.pz + o.rz * y + o.uz * (4 + h)], k * 3); wS.set([q, s, holes[r] ? 0 : 1, sd], k * 4); wC.set(L.b, k * 3);
          if (r < n - 1 && q === 0) { eI.push(k, k + 1, k + 5, k, k + 5, k + 4); wI.push(k, k + 1, k + 5, k, k + 5, k + 4); }
        }
      }
      const g = this.keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aR', new THREE.BufferAttribute(aR, 4)); g.setAttribute('aA', new THREE.BufferAttribute(aA, 3)); g.setAttribute('aB', new THREE.BufferAttribute(aB, 3)); g.setAttribute('aG', new THREE.BufferAttribute(aG, 1)); g.setIndex(idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, road); m.receiveShadow = false; this.solid.add(m); yield;
      const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.BufferAttribute(eP, 3)); e.setAttribute('aT', new THREE.BufferAttribute(eQ, 3)); e.setAttribute('aS', new THREE.BufferAttribute(eS, 4)); e.setAttribute('aC', new THREE.BufferAttribute(eC, 3)); e.setIndex(eI); edges.push(e);
      const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.BufferAttribute(wP, 3)); f.setAttribute('aS', new THREE.BufferAttribute(wS, 4)); f.setAttribute('aC', new THREE.BufferAttribute(wC, 3)); f.setIndex(wI); walls.push(f); yield;
    }
    // The lit edges are next to nothing each: six lengths of road to a draw.
    for (const [L, m] of [[edges, edge], [walls, wall]] as const) for (let i = 0; i < L.length; i += 6) { const g = this.keep(mergeGeometries(L.slice(i, i + 6))!); g.computeBoundingSphere(); this.glow.add(new THREE.Mesh(g, m)); yield; }
    yield* this.things();
  }
  private roadSkin() {
    const m = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.2 }), this.world.lit, {
      key: 'prix-road', uniforms: { uDetail: { value: this.world.tex.detail }, uT: this.time, uPower: this.power },
      vertPars: 'attribute vec4 aR; attribute vec3 aA, aB; attribute float aG; varying vec4 vR; varying vec3 vA, vB; varying float vG;', vertBegin: 'vR = aR; vA = aA; vB = aB; vG = aG;',
      fragPars: `uniform sampler2D uDetail; uniform float uT, uPower; varying vec4 vR; varying vec3 vA, vB; varying float vG; vec3 gE; float gR;
        float bar(float d, float w, float px) { return clamp((w - abs(d)) / max(px, 1e-4) + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / max(px, 1e-4)); }`,
      color: /* glsl */ `{
        float x = vR.x, s = vR.y, W = vR.z, ax = abs(x), px = max(fwidth(x), 1e-4), ps = max(fwidth(s), 1e-4); gE = vec3(0.0); gR = 0.42;
        vec4 d1 = texture2D(uDetail, vec2(x, s) / 61.0), d2 = texture2D(uDetail, vec2(x / 9.0, s / 140.0)); float grime = d1.r * 0.6 + d2.r * 0.5;
        vec3 base = vec3(0.05, 0.05, 0.056); float fine = 1.0 - smoothstep(4.0, 16.0, ps);
        if (vR.w < 0.5) {
          // Plates of the deck, every one a little different, and seams that say how fast it is all going by.
          vec2 c = vec2(x / 21.0, s / 48.0), id = floor(c); float h = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
          float seam = max(bar(fract(s / 48.0 + 0.5) * 48.0 - 24.0, 0.5, ps), bar(fract(x / 21.0 + 0.5) * 21.0 - 10.5, 0.22, px) * 0.7);
          base *= (0.62 + 0.4 * h * fine) * (0.5 + grime); base *= 1.0 - 0.75 * seam; gR = 0.24 + 0.3 * d1.r + 0.1 * h;
          // Rubber, or what they use for it, along where everybody goes.
          base *= 1.0 - 0.45 * smoothstep(0.42, 0.7, d2.r) * (1.0 - smoothstep(0.3, 0.8, ax / W));
          // Lanes in dashes, a bright line down each side, and arrows that run ahead.
          float dash = smoothstep(0.0, ps / 60.0 + 0.01, abs(fract(s / 120.0) - 0.5) - 0.2), lane = bar(ax - W * 0.34, 1.1, px) * dash;
          gE += vec3(0.75, 0.8, 0.9) * lane * 0.55;
          float side = bar(ax - (W - 5.0), 1.6, px); gE += vA * side * 5.0;
          float run = fract((s + 0.55 * ax) / 240.0 - uT * 1.6), ch = smoothstep(0.0, 0.02 + ps / 240.0, run) * smoothstep(0.17, 0.05, run) * smoothstep(W * 0.99, W * 0.72, ax) * smoothstep(W * 0.6, W * 0.8, ax);
          gE += vB * ch * 1.5;
          // A pulse goes round the whole lap, all day.
          float wave = pow(max(0.0, 1.0 - fract(s / 5200.0 - uT * 0.21)), 18.0); gE += vA * wave * (0.25 + 1.6 * bar(fract(s / 48.0 + 0.5) * 48.0 - 24.0, 1.2, ps));
          // Black and white across where it starts, and red teeth where it stops.
          float line = step(s, 14.0) + step(9e9, s); if (line > 0.5) { float ck = step(0.5, fract(x / 14.0)) == step(0.5, fract(s / 14.0)) ? 1.0 : 0.0; base = mix(vec3(0.02), vec3(0.7), ck); gE = vec3(0.9) * ck; }
          if (vG > 0.0) { float z = step(0.5, fract((s + ax * 0.8) / 46.0)); gE += vec3(1.0, 0.16, 0.05) * z * vG * 1.6; }
          // Light from the edges lies across the deck.
          gE += base * vA * 5.0 * (exp((ax - W) / 11.0) + 0.08) + base * vB * 0.6;
        } else if (vR.w < 1.5) { // kerb
          float z = step(0.5, fract(s / 60.0)); base = mix(vec3(0.42, 0.41, 0.4), vA * 0.45 + 0.02, z) * (0.5 + 0.7 * grime); gE += (base * 0.35 + vA * z * 0.55); gR = 0.5;
        } else { base = vec3(0.11, 0.11, 0.118) * (0.4 + grime) * (1.0 - 0.6 * bar(fract(s / 96.0 + 0.5) * 96.0 - 48.0, 1.4, ps)); float k = bar(fract(s / 192.0 + 0.5) * 192.0 - 96.0, 9.0, ps); gE += vB * k * 0.7 + base * vA * 0.25; gR = 0.6; }
        diffuseColor.rgb = base; }`,
      rough: 'roughnessFactor = gR;', emissive: 'totalEmissiveRadiance += gE * uPower;',
    }); m.side = THREE.DoubleSide; return this.keep(m);
  }
  /** The neon along both sides. Never thinner than a dot and a half, so that the whole circuit can be read from the other side of the system. */
  private edgeSkin() {
    return this.keep(new THREE.ShaderMaterial({ ...OVER, uniforms: { ...this.world.pipe.depthUniforms, uT: this.time, uPower: this.power }, vertexShader: /* glsl */ `
      attribute vec3 aT, aC; attribute vec4 aS; uniform vec2 uRes; uniform float uT, uPower; varying vec3 vC; varying float vX;
      void main() {
        vec4 v = modelViewMatrix * vec4(position, 1.0); vec3 t = mat3(modelViewMatrix) * aT, sd = cross(t, v.xyz); float l = length(sd), dist = max(length(v.xyz), 1.0); sd = l > 1e-3 ? sd / l : vec3(1.0, 0.0, 0.0);
        float px = 2.0 * dist / (projectionMatrix[1][1] * uRes.y), w = 5.5, wide = max(w, px * 2.0); v.xyz += sd * aS.x * wide; vX = aS.x;
        float run = pow(max(0.0, 1.0 - fract(aS.y / 5200.0 - uT * 0.21)), 14.0), far = smoothstep(9e3, 5e4, dist);
        vC = aC * aS.z * uPower * (1.5 + 5.0 * run) * mix(1.0, 3.2, far) * pow(w / wide, 0.55); gl_Position = projectionMatrix * v; if (v.z > -0.3) gl_Position.w = min(gl_Position.w, -1.0);
      }`, fragmentShader: `varying vec3 vC; varying float vX; uniform vec2 uRes;\n${DEPTH_GLSL}\nvoid main() { if (viewDepth(gl_FragCoord.xy / uRes) < 0.985 / gl_FragCoord.w) discard; float a = 1.0 - abs(vX); gl_FragColor = vec4(vC * (pow(a, 7.0) * 2.4 + a * a * 0.26), 0.0); }` }));
  }
  /** Fields at the sides: hardly there, until somebody is about to hit one. */
  private wallSkin() {
    return this.keep(new THREE.ShaderMaterial({ ...OVER, uniforms: { ...this.world.pipe.depthUniforms, uT: this.time, uNear: this.near, uPower: this.power }, vertexShader: 'attribute vec3 aC; attribute vec4 aS; varying vec3 vC, vP; varying vec4 vS; varying float vZ; void main() { vC = aC; vS = aS; vP = position; vec4 v = modelViewMatrix * vec4(position, 1.0); vZ = -v.z; gl_Position = projectionMatrix * v; }',
      fragmentShader: `varying vec3 vC, vP; varying vec4 vS; varying float vZ; uniform vec2 uRes; uniform float uT, uPower; uniform vec4 uNear[8];\n${DEPTH_GLSL}\nvoid main() { if (vZ > 6000.0 || vS.z < 0.01) discard; ${HID}
        float h = vS.x, y = h * 44.0, s = vS.y, px = max(fwidth(s), 1e-3); vec2 q = vec2(s / 22.0, y / 11.0); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = abs(fract(q) - 0.5); float cell = smoothstep(0.42, 0.5, max(f.x, f.y)) * clamp(10.0 / px, 0.0, 1.0);
        float hot = 0.0; for (int i = 0; i < 8; i++) { float d = distance(vP, uNear[i].xyz); hot += uNear[i].w * exp(-d * d / 1500.0); }
        float up = pow(1.0 - h, 2.2), slat = smoothstep(0.03, 0.0, abs(fract(s / 240.0) - 0.5)) * clamp(24.0 / px, 0.0, 1.0);
        gl_FragColor = vec4(vC * (up * (0.035 + 0.05 * cell + 0.5 * slat) + hot * (0.05 + 0.6 * cell) * (1.0 - h * 0.6)) * uPower * smoothstep(6000.0, 3000.0, vZ), 0.0); }` }));
  }
  /** Pads, hoops, crates. */
  private *things(): Generator<void> {
    const t = this.track, w = this.world, flat = { ...OVER, uniforms: { ...w.pipe.depthUniforms, uT: this.time } };
    const pad = this.keep(new THREE.PlaneGeometry(1, 1, 1, 1)); pad.rotateX(-Math.PI / 2); pad.scale(56, 1, 96);
    const pm = this.keep(new THREE.ShaderMaterial({ ...flat, vertexShader: 'varying vec2 vQ; void main() { vQ = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec2 vQ; uniform float uT; uniform vec2 uRes;\n${DEPTH_GLSL}\nvoid main() { if (viewDepth(gl_FragCoord.xy / uRes) < 0.99 / gl_FragCoord.w) discard; float x = abs(vQ.x - 0.5) * 2.0, r = fract(vQ.y * 3.0 - x * 0.75 - uT * 3.2), e = fwidth(vQ.y) * 3.0, c = smoothstep(0.0, 0.05 + e, r) * smoothstep(0.55, 0.45 - e, r), b = smoothstep(0.9, 0.96, x) + smoothstep(0.96, 0.98, abs(vQ.y - 0.5) * 2.0); gl_FragColor = vec4(mix(vec3(0.05, 0.75, 1.0), vec3(0.6, 1.0, 0.9), vQ.y) * (c * 2.6 + b * 1.6 + 0.12), 0.0); }` }));
    const P = new THREE.InstancedMesh(pad, pm, t.pads.length); t.pads.forEach((p, i) => P.setMatrixAt(i, stand(t, p.s, p.x, 1.2, m4))); P.frustumCulled = false; this.glow.add(P); this.bin.push(P); yield;
    const ring = this.keep(new THREE.TorusGeometry(31, 2.1, 8, 40)), hm = this.keep(new THREE.ShaderMaterial({ ...flat, vertexShader: 'attribute float aHot; varying float vHot; varying vec3 vN, vV; void main() { vHot = aHot; mat4 m = modelViewMatrix * instanceMatrix; vec4 v = m * vec4(position * (1.0 + 0.5 * aHot), 1.0); vN = normalize(mat3(m) * normal); vV = normalize(v.xyz); gl_Position = projectionMatrix * v; }', fragmentShader: `varying float vHot; varying vec3 vN, vV; uniform vec2 uRes;\n${DEPTH_GLSL}\nvoid main() { ${HID} float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vec3(1.0, 0.7, 0.22) * (0.5 + 1.7 * f * f) * (1.0 + 5.0 * vHot) * (1.0 - vHot * 0.6), 0.0); }` }));
    this.hoops = new THREE.InstancedMesh(ring, hm, Math.max(1, t.hoops.length)); this.hot = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, t.hoops.length)), 1).setUsage(THREE.DynamicDrawUsage); ring.setAttribute('aHot', this.hot); t.hoops.forEach((h, i) => this.hoops.setMatrixAt(i, stand(t, h.s, h.x, h.y, m4))); this.hoops.frustumCulled = false; this.glow.add(this.hoops); this.bin.push(this.hoops); yield;
    // A crate is a lantern: a cage with something turning in it.
    const box = this.keep(new THREE.BoxGeometry(24, 24, 24)), cm = this.keep(new THREE.ShaderMaterial({ ...flat, vertexShader: 'varying vec2 vQ; varying vec3 vL; void main() { vQ = uv; vL = position; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec2 vQ; varying vec3 vL; uniform float uT; uniform vec2 uRes;\n${DEPTH_GLSL}\nvoid main() { ${HID} vec2 q = abs(vQ - 0.5) * 2.0; float e = max(q.x, q.y), b = smoothstep(0.8, 0.9, e), d = abs(q.x + q.y - 0.75), g = smoothstep(0.14, 0.0, d); vec3 c = 0.55 + 0.45 * cos(6.28318 * (vec3(0.0, 0.33, 0.67) + uT * 0.35 + (vL.x + vL.y) * 0.012)); gl_FragColor = vec4(c * (b * 1.9 + g * 1.3 + 0.16), 0.0); }` }));
    this.crates = new THREE.InstancedMesh(box, cm, Math.max(1, t.crates.length)); this.crates.frustumCulled = false; this.crates.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.glow.add(this.crates); this.bin.push(this.crates);
    const pool = this.keep(new THREE.CircleGeometry(46, 28)); pool.rotateX(-Math.PI / 2);
    this.soup = new THREE.InstancedMesh(pool, this.keep(patchLit(new THREE.MeshStandardMaterial({ color: 0xc8570c, roughness: 0.16, metalness: 0, emissive: 0xff6a10, emissiveIntensity: 0.55 }), w.lit, { key: 'prix-soup', vertPars: 'varying vec2 vQ;', vertBegin: 'vQ = position.xz; transformed.y += 0.5 * sin(position.x * 0.3) * cos(position.z * 0.23);', fragPars: 'varying vec2 vQ;', color: 'float r = length(vQ), a = atan(vQ.y, vQ.x); if (r > 38.0 + 5.0 * sin(a * 5.0) + 3.0 * sin(a * 11.0 + 1.0)) discard; float bit = smoothstep(0.86, 0.9, sin(vQ.x * 0.7) * sin(vQ.y * 0.83 + vQ.x * 0.2)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.4, 0.04), bit);' })), 24); this.soup.count = 0; this.soup.frustumCulled = false; this.solid.add(this.soup); this.bin.push(this.soup);
    // Folded once down the middle and twice at the wings, as everybody learns at school.
    const fold = this.keep(new THREE.BufferGeometry()); fold.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -14, -9, 3, 9, 0, 0, 9, 0, 0, -14, 0, 0, 9, 9, 3, 9, 0, 0, -14, 0, 0, 9, 0, -5, 9], 3)); fold.computeVertexNormals();
    this.bills = new THREE.InstancedMesh(fold, this.keep(patchLit(new THREE.MeshStandardMaterial({ color: 0xfff4e8, roughness: 0.9, side: THREE.DoubleSide, emissive: 0xff8a70, emissiveIntensity: 0.8 }), w.lit, { key: 'prix-bill' })), 8); this.bills.count = 0; this.bills.frustumCulled = false; this.solid.add(this.bills); this.bin.push(this.bills);
  }
  /** Somebody went through one. */
  ping(s: number) { const H = this.track.hoops; let b = -1, e = 200; for (let i = 0; i < H.length; i++) { const d = Math.abs(this.track.ahead(H[i]!.s, s)); if (d < e) { e = d; b = i; } } if (b >= 0) this.hoopT[b] = 0; }
  update(dt: number, time: number, race: Race | null, ships: readonly { p: V3; heat: number }[], power: number) {
    this.time.value = time % 3600; this.power.value = power; if (!this.done) return; const t = this.track;
    for (let i = 0; i < 8; i++) { const q = ships[i], v = this.near.value[i]!; if (q) v.set(q.p.x, q.p.y, q.p.z, q.heat); else v.w = 0; }
    for (let i = 0; i < t.hoops.length; i++) { const q = this.hoopT[i]!; if (q < 1.2) { this.hoopT[i] = q + dt; this.hot.array[i] = Math.max(0, 1 - q / 0.8); this.hot.needsUpdate = true; } }
    const show = !race || race.items; this.crates.visible = show;
    if (show) { for (let i = 0; i < t.crates.length; i++) { const c = t.crates[i]!, on = !race || race.t - race.taken[i]! > 2.2 ? 1 : 0; this.crateK[i]! += (on - this.crateK[i]!) * Math.min(1, dt * (on ? 5 : 16)); stand(t, c.s, c.x, 24 + 4 * Math.sin(time * 2 + i), m4, Math.max(0.001, this.crateK[i]!)); q4.setFromAxisAngle(AX, time * 1.4 + i); m4.multiply(m5.makeRotationFromQuaternion(q4)); this.crates.setMatrixAt(i, m4); } this.crates.instanceMatrix.needsUpdate = true; }
    const S = race?.soups ?? []; this.soup.count = Math.min(24, S.length); for (let i = 0; i < this.soup.count; i++) this.soup.setMatrixAt(i, stand(t, S[i]!.d, S[i]!.x, 1.4, m4, Math.min(1, 0.2 + (race!.t - S[i]!.t) * 2.5))); if (this.soup.count) this.soup.instanceMatrix.needsUpdate = true;
    const B = race?.bills ?? []; this.bills.count = Math.min(8, B.length); for (let i = 0; i < this.bills.count; i++) { stand(t, B[i]!.d, B[i]!.x, B[i]!.y + 5, m4); q4.setFromAxisAngle(AZ, Math.sin(time * 9) * 0.5); m4.multiply(m5.makeRotationFromQuaternion(q4)); this.bills.setMatrixAt(i, m4); } if (this.bills.count) this.bills.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.solid.removeFromParent(); this.glow.removeFromParent(); for (const b of this.bin) b.dispose(); this.bin = []; }
}
const m5 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), AX = new THREE.Vector3(0.3, 0.95, 0.1).normalize(), AZ = new THREE.Vector3(0, 0, 1);
