import * as THREE from 'three';

import { hash32 } from '../../core/rng';
import { GAUGE, spot, type Spot } from '../../game/wilds/express/plan';
import { DEPTH_GLSL } from '../shaders/common';
import type { World } from '../world';
import { OVER } from './prix-track';

/** Rails of light. They lay themselves in front of the train, out of nothing, and there is nothing again soon after it has gone. */
type V3 = THREE.Vector3; type At = (s: number, o: Spot) => Spot;
const o = spot(), SLEEPERS = 460, EVERY = 22;

export class Rails {
  readonly group = new THREE.Group(); /** How far in front they are laid and how long they last behind, metres. */ front = 6200; back = 2600; power = 1; /** Which way round the colour is: 0 amber to 1 red, for a line that ends badly. */ alarm = 0;
  private g: THREE.BufferGeometry; private pos: THREE.BufferAttribute; private tan: THREE.BufferAttribute; private inf: THREE.BufferAttribute; private u: Record<string, THREE.IUniform>; private m: THREE.ShaderMaterial; private ties: THREE.InstancedBufferGeometry; private tA: THREE.InstancedBufferAttribute; private tB: THREE.InstancedBufferAttribute; private tC: THREE.InstancedBufferAttribute; private tm: THREE.ShaderMaterial; private n: number;
  constructor(world: World, readonly rows = 330) {
    this.n = rows; const v = rows * 6, g = (this.g = new THREE.BufferGeometry()), dyn = (n: number) => new THREE.BufferAttribute(new Float32Array(v * n), n).setUsage(THREE.DynamicDrawUsage), side = new Float32Array(v * 2), ix: number[] = [];
    for (let r = 0; r < rows; r++) for (let k = 0; k < 6; k++) { const i = r * 6 + k; side[i * 2] = k % 2 ? 1 : -1; side[i * 2 + 1] = k >> 1; if (r < rows - 1 && k % 2 === 0) ix.push(i, i + 1, i + 7, i, i + 7, i + 6); }
    g.setAttribute('position', (this.pos = dyn(3))); g.setAttribute('aT', (this.tan = dyn(3))); g.setAttribute('aS', (this.inf = dyn(2))); g.setAttribute('aE', new THREE.BufferAttribute(side, 2)); g.setIndex(ix);
    this.u = { ...world.pipe.depthUniforms, uT: { value: 0 }, uHead: { value: 0 }, uFront: { value: 1 }, uBack: { value: 1 }, uPower: { value: 1 }, uA: { value: new THREE.Color(1, 0.55, 0.16) }, uTail: { value: 11000 } };
    this.m = new THREE.ShaderMaterial({ ...OVER, uniforms: this.u, vertexShader: /* glsl */ `
      attribute vec3 aT; attribute vec2 aS, aE; uniform vec2 uRes; varying vec2 vS; varying float vX, vW, vK;
      void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vec3 t = mat3(modelViewMatrix) * aT, sd = cross(t, v.xyz); float l = length(sd), dist = max(length(v.xyz), 1.0); sd = l > 1e-3 ? sd / l : vec3(1.0, 0.0, 0.0);
        float px = 2.0 * dist / (projectionMatrix[1][1] * uRes.y), w = aE.y > 1.5 ? 26.0 : 5.0, wide = max(w, px * (aE.y > 1.5 ? 5.0 : 2.0)); v.xyz += sd * aE.x * wide; vX = aE.x; vW = w / wide; vK = aE.y; vS = aS; gl_Position = projectionMatrix * v; }`, fragmentShader: `varying vec2 vS; varying float vX, vW, vK; uniform vec2 uRes; uniform vec3 uA; uniform float uT, uFront, uBack, uTail, uPower;\n${DEPTH_GLSL}\nvoid main() { if (viewDepth(gl_FragCoord.xy / uRes) < 0.985 / gl_FragCoord.w) discard;
        // vS.x: metres in front of the engine, less than nothing beside and behind it.
        float s = vS.x, on = smoothstep(uFront, uFront - 500.0, s) * smoothstep(-uTail - uBack, -uTail - 100.0, s), tip = exp(-abs(s - uFront + 420.0) / 260.0), gone = smoothstep(-uTail, -uTail - 700.0, s), a = 1.0 - abs(vX);
        float run = pow(max(0.0, 1.0 - fract(s / 1500.0 - uT * 1.1)), 9.0) * step(0.0, s), under = s < 0.0 && s > -uTail ? 1.0 : 0.0; vec3 c = mix(uA, vec3(1.0, 0.18, 0.05), gone * 0.8) * (1.5 + 2.6 * run + 6.0 * tip + 0.9 * under);
        float k = vK > 1.5 ? a * a * 0.05 : pow(a, 8.0) * 2.2 + a * a * 0.2; gl_FragColor = vec4(c * k * on * uPower * pow(vW, vK > 1.5 ? 1.0 : 0.4), 0.0); }` });
    const mesh = new THREE.Mesh(g, this.m); mesh.frustumCulled = false; mesh.renderOrder = 3; this.group.add(mesh);
    // Sleepers: bars of light that come tumbling in from the sides and drop into place.
    const t = (this.ties = new THREE.InstancedBufferGeometry()); t.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); t.setIndex([0, 1, 2, 0, 2, 3]); const ia = () => new THREE.InstancedBufferAttribute(new Float32Array(SLEEPERS * 4), 4).setUsage(THREE.DynamicDrawUsage); t.setAttribute('aA', (this.tA = ia())); t.setAttribute('aB', (this.tB = ia())); t.setAttribute('aC', (this.tC = ia()));
    this.tm = new THREE.ShaderMaterial({ ...OVER, uniforms: this.u, vertexShader: /* glsl */ `
      attribute vec4 aA, aB, aC; uniform vec2 uRes; uniform float uFront, uT; varying vec2 vQ; varying float vS, vK;
      void main() { // aA: where it belongs, and how far in front; aB: along the bar; aC: which way the line goes, and a number of its own.
        float d = uFront - 300.0 - aA.w, k = clamp(d / 1500.0, 0.0, 1.0), e = 1.0 - (1.0 - k) * (1.0 - k) * (1.0 - k), h = aC.w, g = 1.0 - e; vec3 r = aB.xyz, t = aC.xyz, u = cross(r, t);
        float sd = h < 0.5 ? -1.0 : 1.0, ang = g * (6.0 + 9.0 * h) * sd, cs = cos(ang), sn = sin(ang); vec3 bar = (r * cs + u * sn) * aB.w, at = aA.xyz + r * sd * g * (140.0 + 500.0 * h) + u * g * (200.0 * sin(h * 40.0) + 160.0) + t * g * 240.0;
        vec4 v = modelViewMatrix * vec4(at + bar * position.x, 1.0); vec3 ax = mat3(modelViewMatrix) * bar, sv = cross(ax, v.xyz); float l = length(sv), dist = max(length(v.xyz), 1.0); sv = l > 1e-3 ? sv / l : vec3(0.0, 1.0, 0.0); float px = 2.0 * dist / (projectionMatrix[1][1] * uRes.y), w = 1.9, wide = max(w, px * 1.2); v.xyz += sv * position.y * wide; vQ = position.xy; vK = w / wide * step(0.0, d) * (1.0 + 2.5 * g); vS = aA.w; gl_Position = projectionMatrix * v; }`, fragmentShader: `varying vec2 vQ; varying float vS, vK; uniform vec2 uRes; uniform vec3 uA; uniform float uBack, uTail, uPower;\n${DEPTH_GLSL}\nvoid main() { if (viewDepth(gl_FragCoord.xy / uRes) < 0.99 / gl_FragCoord.w) discard; float a = 1.0 - abs(vQ.y), e = smoothstep(1.0, 0.9, abs(vQ.x)), on = smoothstep(-uTail - uBack * 0.6, -uTail, vS); gl_FragColor = vec4(uA * vec3(1.0, 1.15, 1.6) * (a * a * 1.7) * e * on * vK * uPower, 0.0); }` });
    const tie = new THREE.Mesh(t, this.tm); tie.frustumCulled = false; tie.renderOrder = 3; this.group.add(tie);
  }
  /** `head` is the front of the engine, `tail` how long the train is. The rest as for the train: the group hangs from a point near the eye, whose place on the line is about `eyeS` (in front of the engine is more). */
  set(head: number, tail: number, at: At, ox: number, oy: number, oz: number, eyeS: number, time: number) {
    const u = this.u; u.uT!.value = time % 1000; u.uFront!.value = this.front; u.uBack!.value = this.back; u.uTail!.value = tail; u.uPower!.value = this.power; (u.uA!.value as THREE.Color).setRGB(1, 0.55 - 0.4 * this.alarm, 0.16 - 0.12 * this.alarm);
    const n = this.n, S0 = head - tail - this.back, S1 = head + this.front, e = Math.max(S0, Math.min(S1, eyeS)), P = this.pos.array as Float32Array, T = this.tan.array as Float32Array, F = this.inf.array as Float32Array;
    // Close together where the eye is, and far apart a long way off.
    const spread = (q: number) => Math.sign(q) * (Math.abs(q) * 0.25 + Math.abs(q) ** 3 * 0.75); for (let r = 0; r < n; r++) {
      const q = (r / (n - 1)) * 2 - 1, k = spread(q), s = k < 0 ? e + (e - S0) * k : e + (S1 - e) * k; at(s, o);
      for (let j = 0; j < 3; j++) { const x = j === 0 ? -GAUGE : j === 1 ? GAUGE : 0; for (let c = 0; c < 2; c++) { const i = (r * 6 + j * 2 + c) * 3; P[i] = o.px + o.rx * x + ox; P[i + 1] = o.py + o.ry * x + oy; P[i + 2] = o.pz + o.rz * x + oz; T[i] = o.tx; T[i + 1] = o.ty; T[i + 2] = o.tz; const f = (r * 6 + j * 2 + c) * 2; F[f] = s - head; } }
    }
    this.pos.needsUpdate = this.tan.needsUpdate = this.inf.needsUpdate = true;
    const a = this.tA.array as Float32Array, b = this.tB.array as Float32Array, d = this.tC.array as Float32Array, half = (SLEEPERS * EVERY) / 2, lo = Math.max(S0, Math.min(e - half, S1 - half * 2)), i0 = Math.ceil(lo / EVERY); let m = 0;
    for (let i = i0; m < SLEEPERS && i * EVERY < S1; i++, m++) { const s = i * EVERY, j = m * 4; at(s, o); a[j] = o.px + ox - o.ux * 1.4; a[j + 1] = o.py + oy - o.uy * 1.4; a[j + 2] = o.pz + oz - o.uz * 1.4; a[j + 3] = s - head; b[j] = o.rx; b[j + 1] = o.ry; b[j + 2] = o.rz; b[j + 3] = 22; d[j] = o.tx; d[j + 1] = o.ty; d[j + 2] = o.tz; d[j + 3] = (hash32(i, 7) >>> 0) / 4294967296; }
    this.ties.instanceCount = m; this.tA.needsUpdate = this.tB.needsUpdate = this.tC.needsUpdate = true; this.group.visible = this.power > 0.002;
  }
  dispose() { this.group.removeFromParent(); this.g.dispose(); this.m.dispose(); this.ties.dispose(); this.tm.dispose(); }
}

/** Steam, smoke, fire and sparks: soft lumps in one draw, each thrown once and then left to get on with it. */
export const enum Puff { steam, fire, spark }

export class Steam {
  readonly mesh: THREE.Mesh; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private c: THREE.InstancedBufferAttribute; private u: Record<string, THREE.IUniform>; private next = 0; private g: THREE.InstancedBufferGeometry; private m: THREE.ShaderMaterial; private at: Float64Array; private life: Float32Array;
  constructor(world: World, readonly cap: number) {
    const g = (this.g = new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const ia = () => new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aA', (this.a = ia())); g.setAttribute('aB', (this.b = ia())); g.setAttribute('aC', (this.c = ia())); this.at = new Float64Array(cap * 3); this.life = new Float32Array(cap).fill(1); (this.a.array as Float32Array).fill(-1e6); this.birth = new Float64Array(cap).fill(-1e6);
    this.u = { ...world.pipe.depthUniforms, uDet: { value: world.tex.detail } };
    this.m = new THREE.ShaderMaterial({ ...OVER, uniforms: this.u, vertexShader: /* glsl */ `
      attribute vec4 aA, aB, aC; uniform vec2 uRes; varying vec2 vQ; varying vec4 vK; varying float vZ;
      void main() { // aA: where from the eye, age 0 to 1; aB: which way it is going, m/s, and its size now; aC: kind, seed, brightness.
        if (aA.w <= 0.0 || aA.w >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vec4 v = viewMatrix * vec4(aA.xyz, 1.0); float dist = max(length(v.xyz), 0.5), px = 2.0 * dist / (projectionMatrix[1][1] * uRes.y); vK = vec4(aC.xyz, aA.w); vQ = position.xy;
        if (aC.x > 1.5) { vec3 e = mat3(viewMatrix) * aB.xyz, sd = cross(e, v.xyz); float l = length(sd); sd = l > 1e-4 ? sd / l : vec3(1.0, 0.0, 0.0); float w = max(aB.w, px * 1.1); vK.z *= aB.w / w; v.xyz += e * (0.018 * position.x) + sd * position.y * w; }
        else { float a = aC.y * 40.0 + aA.w * (aC.y - 0.5) * 2.0, c = cos(a), s = sin(a); v.xy += mat2(c, -s, s, c) * position.xy * aB.w; } vZ = -v.z; gl_Position = projectionMatrix * v; if (v.z > -0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`, fragmentShader: `varying vec2 vQ; varying vec4 vK; varying float vZ; uniform vec2 uRes; uniform sampler2D uDet;\n${DEPTH_GLSL}\nvoid main() { float gap = viewDepth(gl_FragCoord.xy / uRes) - vZ; if (gap < 0.0) discard; float r = length(vQ), age = vK.w; if (vK.x > 1.5) { float a = (1.0 - abs(vQ.y)) * (1.0 - abs(vQ.x)); gl_FragColor = vec4(mix(vec3(6.0, 4.2, 2.0), vec3(3.0, 0.7, 0.1), age) * a * vK.z * (1.0 - age), 0.0); return; }
        if (r > 1.0) discard; float n = texture2D(uDet, vQ * 0.19 + vK.y * 7.0).r * 0.62 + texture2D(uDet, vQ * 0.53 - vK.y * 3.0 + age * 0.12).r * 0.38, body = smoothstep(0.0, 0.85, (1.0 - r) * 1.5 + (n - 0.56) * 2.1), soft = clamp(gap / 26.0, 0.0, 1.0) * smoothstep(8.0, 90.0, vZ); 
        if (vK.x < 0.5) { float a = body * smoothstep(0.0, 0.04, age) * (1.0 - age) * (1.0 - age); gl_FragColor = vec4(mix(vec3(0.62, 0.5, 0.42), vec3(0.2, 0.22, 0.3), smoothstep(0.0, 0.5, age)) * a * vK.z * 0.42 * (0.55 + n) * soft, 0.0); }
        else { float h = body * (1.0 - age) * (0.5 + n); gl_FragColor = vec4(mix(vec3(0.9, 0.12, 0.02), vec3(3.4, 1.7, 0.5), smoothstep(0.35, 1.0, h)) * h * vK.z * soft, 0.0); } }` });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  private birth: Float64Array; private now = 0;
  /** Throws one: where in system space, how fast, how big it starts and ends, how long it lasts. */
  add(kind: Puff, p: V3, v: V3, r0: number, r1: number, secs: number, bright = 1) { const i = this.next; this.next = (i + 1) % this.cap; this.at[i * 3] = p.x; this.at[i * 3 + 1] = p.y; this.at[i * 3 + 2] = p.z; this.birth[i] = this.now; this.life[i] = secs; const b = this.b.array as Float32Array, c = this.c.array as Float32Array, j = i * 4; b[j] = v.x; b[j + 1] = v.y; b[j + 2] = v.z; b[j + 3] = r0; c[j] = kind; c[j + 1] = Math.random(); c[j + 2] = bright; c[j + 3] = 0; this.r0[i] = r0; this.r1[i] = r1; this.live = Math.max(this.live, this.now + secs); }
  private r0 = new Float32Array(4096); private r1 = new Float32Array(4096); private live = 0;
  update(dt: number, cam: V3) {
    this.now += dt; if (!(this.mesh.visible = this.live > this.now)) return; const a = this.a.array as Float32Array, b = this.b.array as Float32Array; for (let i = 0; i < this.cap; i++) { const t = this.now - this.birth[i]!, k = t / this.life[i]!, j = i * 4; if (k >= 1) { a[j + 3] = 1; continue; } const drag = t; a[j] = this.at[i * 3]! + b[j]! * drag - cam.x; a[j + 1] = this.at[i * 3 + 1]! + b[j + 1]! * drag - cam.y; a[j + 2] = this.at[i * 3 + 2]! + b[j + 2]! * drag - cam.z; a[j + 3] = Math.max(1e-4, k); b[j + 3] = this.r0[i]! + (this.r1[i]! - this.r0[i]!) * Math.sqrt(k); }
    this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
  }
  /** In the picture's own axes: the eye is at nothing. */
  hang(world: World) { world.fx.add(this.mesh); }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); this.m.dispose(); }
}

/** The headlamp: a long cone of light that thickens where it is looked along. */
export class Beam {
  readonly mesh: THREE.Mesh; private m: THREE.ShaderMaterial; private g: THREE.BufferGeometry;
  constructor(world: World, readonly long = 5200, wide = 520) {
    const n = 40, p: number[] = [], ix: number[] = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; p.push(Math.cos(a) * 11, Math.sin(a) * 11, 0, Math.cos(a) * wide, Math.sin(a) * wide, -long); if (i < n) ix.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); }
    this.g = new THREE.BufferGeometry(); this.g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); this.g.setIndex(ix);
    this.m = new THREE.ShaderMaterial({ ...OVER, uniforms: { ...world.pipe.depthUniforms, uK: { value: 1 }, uL: { value: long }, uDet: { value: world.tex.detail }, uT: { value: 0 } }, vertexShader: 'varying vec3 vP, vV, vN; varying float vZ; void main() { vP = position; vec4 v = modelViewMatrix * vec4(position, 1.0); vV = v.xyz; vN = mat3(modelViewMatrix) * vec3(position.xy, 0.0); vZ = -v.z; gl_Position = projectionMatrix * v; }', fragmentShader: `varying vec3 vP, vV, vN; varying float vZ; uniform float uK, uL, uT; uniform vec2 uRes; uniform sampler2D uDet;\n${DEPTH_GLSL}\nvoid main() { float gap = viewDepth(gl_FragCoord.xy / uRes) - vZ; if (gap < 0.0) discard; float d = clamp(-vP.z / uL, 0.0, 1.0), f = abs(dot(normalize(vN + vec3(1e-5)), normalize(vV))), n = texture2D(uDet, vec2(atan(vP.y, vP.x) * 0.3, vP.z / 2600.0 + uT * 0.4)).r; gl_FragColor = vec4(vec3(1.0, 0.82, 0.55) * uK * 0.13 * f * f * (0.6 + 0.8 * n) * pow(1.0 - d, 2.2) / (0.25 + d * 3.0) * clamp(gap / 40.0, 0.0, 1.0), 0.0); }` });
    this.mesh = new THREE.Mesh(this.g, this.m); this.mesh.matrixAutoUpdate = false; this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
  }
  set(m: THREE.Matrix4, k: number, time: number) { this.mesh.matrix.copy(m); const e = m.elements; this.mesh.matrix.setPosition(e[12]! + e[4]! * 104 - e[8]! * 276, e[13]! + e[5]! * 104 - e[9]! * 276, e[14]! + e[6]! * 104 - e[10]! * 276); this.m.uniforms.uK!.value = k; this.m.uniforms.uT!.value = time % 100; this.mesh.visible = k > 0.01; }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); this.m.dispose(); }
}


/** Where it has been, from a long way off: embers and lit steam, going out slowly over sixty kilometres. The whole line is in it, and only the warm part shows. */
export class Trail {
  readonly mesh: THREE.Mesh; private m: THREE.ShaderMaterial; private g = new THREE.BufferGeometry();
  constructor(world: World, L: number, at: At) {
    const n = 900, p: number[] = [], t: number[] = [], a: number[] = [], ix: number[] = []; for (let i = 0; i <= n; i++) { const s = (i / n) * L; at(Math.min(s, L - 0.5), o); for (let k = 0; k < 4; k++) { p.push(o.px + o.ux * 30, o.py + o.uy * 30, o.pz + o.uz * 30); t.push(o.tx, o.ty, o.tz); a.push(s, k % 2 ? 1 : -1, k >> 1); } if (i < n) for (const k of [0, 2]) { const j = i * 4 + k; ix.push(j, j + 1, j + 5, j, j + 5, j + 4); } }
    this.g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); this.g.setAttribute('aT', new THREE.Float32BufferAttribute(t, 3)); this.g.setAttribute('aA', new THREE.Float32BufferAttribute(a, 3)); this.g.setIndex(ix);
    this.m = new THREE.ShaderMaterial({ ...OVER, uniforms: { ...world.pipe.depthUniforms, uH: { value: 0 }, uL: { value: L }, uK: { value: 1 }, uT: { value: 0 } }, vertexShader: /* glsl */ `attribute vec3 aT, aA; uniform vec2 uRes; uniform float uH, uL; varying vec4 vA;
      void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vec3 sd = cross(mat3(modelViewMatrix) * aT, v.xyz); float l = length(sd), d = max(length(v.xyz), 1.0), px = 2.0 * d / (projectionMatrix[1][1] * uRes.y), back = mod(uH - aA.x, uL), wide = max(aA.z > 0.5 ? 130.0 + back * 0.012 : 22.0, px * (aA.z > 0.5 ? 11.0 : 1.7)); v.xyz += (l > 1e-3 ? sd / l : vec3(1.0, 0.0, 0.0)) * aA.y * wide; vA = vec4(back, aA.y, aA.z, smoothstep(3000.0, 14000.0, d)); gl_Position = projectionMatrix * v; }`, fragmentShader: `varying vec4 vA; uniform vec2 uRes; uniform float uK, uT;\n${DEPTH_GLSL}\nvoid main() { if (viewDepth(gl_FragCoord.xy / uRes) < 0.985 / gl_FragCoord.w) discard; float b = vA.x, a = 1.0 - abs(vA.y), tr = 1.0 - smoothstep(9500.0, 11200.0, b), k = exp(-b / 21000.0) * smoothstep(74000.0, 50000.0, b), fl = 0.75 + 0.25 * sin(b * 0.011 + uT * 2.0) * sin(b * 0.0037 - uT); vec3 c = mix(vec3(1.0, 0.2, 0.04), vec3(1.0, 0.62, 0.26), exp(-b / 9000.0) * 0.8 + 0.2 * tr); gl_FragColor = vec4(c * (vA.z > 0.5 ? a * a * 0.55 : a * (1.8 + 4.0 * tr)) * k * fl * vA.w * uK * smoothstep(0.0, 60.0, b), 0.0); }` });
    this.mesh = new THREE.Mesh(this.g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
  }
  set(head: number, time: number, k = 1) { const u = this.m.uniforms; u.uH!.value = head; u.uT!.value = time % 1000; u.uK!.value = k; }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); this.m.dispose(); }
}
