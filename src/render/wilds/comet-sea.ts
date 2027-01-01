import * as THREE from 'three';
import { TAU } from '../../core/math';
import { DEPTH_GLSL } from '../shaders/common';
import type { World } from '../world';
import { LANE, TIDE, WAVES } from './comet-shape';

/** Things that go where the camera goes: they are drawn round nought, turned to the comet’s axes. */
export class Here extends THREE.Group { override updateMatrixWorld() { this.matrixWorld.makeRotationFromQuaternion(this.quaternion); for (const c of this.children) c.matrixWorld.copy(this.matrixWorld); } }
/** Places the ship has been that still show on the water. */
export const TRACK = 14;
const LOGV = '\n#include <logdepthbuf_vertex>\n', LOGF = '\n#include <logdepthbuf_fragment>\n';

/** The river of ice in the middle of the tail, near to: a sheet of it as far as one can see, the waves in it, and what blows off the tops of them. */
export class Sea {
  readonly group = new Here(); readonly mist = new Here(); private bin: { dispose(): void }[] = []; private sheet: THREE.Mesh; private spray: THREE.Mesh; private clouds: THREE.Mesh; private blocks: THREE.Mesh;
  readonly u = { uC: { value: new THREE.Vector3() }, uT: { value: 0 }, uBig: { value: 1 }, uShow: { value: 0 }, uStar: { value: new THREE.Color(1, 1, 1) }, uBloom: { value: 0 }, uFront: { value: new THREE.Vector2(0, 0) }, uTrack: { value: Array.from({ length: TRACK }, () => new THREE.Vector3(0, 1e7, 0)) }, uVol: { value: null as THREE.Texture | null }, uDetail: { value: null as THREE.Texture | null } };
  constructor(world: World, turn: THREE.Quaternion, star: THREE.Color) {
    const U = this.u, keep = <T extends { dispose(): void }>(x: T) => { this.bin.push(x); return x; }, lean = world.tier === 'least' || world.tier === 'low'; U.uVol.value = world.tex.volume; U.uDetail.value = world.tex.detail; U.uStar.value.copy(star); this.group.quaternion.copy(turn); this.mist.quaternion.copy(turn);
    // Rings round the camera, each a little further out than the last.
    const A = lean ? 128 : 192, R = lean ? 110 : 170, g = keep(new THREE.BufferGeometry()), p = new Float32Array((A * R + 1) * 3), ix: number[] = []; const grow = (52e3 / 9) ** (1 / (R - 1));
    for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const r = 9 * grow ** j, a = ((i + (j % 2) * 0.5) / A) * TAU; p.set([Math.cos(a) * r, 0, Math.sin(a) * r], (j * A + i) * 3); if (j < R - 1) { const n = (i + 1) % A, o = j * A, q = o + A; if (j % 2) ix.push(o + i, o + n, q + n, o + i, q + n, q + i); else ix.push(o + i, o + n, q + i, o + n, q + n, q + i); } }
    for (let i = 0; i < A; i++) ix.push(A * R, (i + 1) % A, i); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(ix);
    const m = keep(new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, defines: { LEAN: lean ? 1 : 0 }, vertexShader: /* glsl */ `#include <common>
#include <logdepthbuf_pars_vertex>
${WAVES}
uniform vec3 uC; uniform float uT, uBig; uniform vec2 uFront; varying vec3 vP; varying float vH;
void main() { vec2 q = uC.xz + position.xz; float h = waveAt(q, uT, uBig); if (uFront.y > 0.0) { float e = (q.x - uFront.x) / 900.0; h += uFront.y * 1000.0 * exp(-e * e) * (0.7 + 0.3 * sin(q.y / 260.0 + uT * 2.5133)); } vH = h; vP = vec3(position.x, h - uC.y, position.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0); ${LOGV} }`, fragmentShader: /* glsl */ `#include <common>
#include <logdepthbuf_pars_fragment>
precision highp sampler3D;
${WAVES}
uniform vec3 uC, uStar; uniform float uT, uBig, uShow, uBloom; uniform vec2 uFront; uniform vec3 uTrack[${TRACK}]; uniform highp sampler3D uVol; uniform sampler2D uDetail; varying vec3 vP; varying float vH;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  ${LOGF}
  float d = length(vP); vec2 q = uC.xz + vP.xz; float x = q.x, u = q.y - 0.9e-6 * x * x, edge = abs(u) / (4200.0 + x * 0.045), dith = ign(gl_FragCoord.xy);
  vec3 rd = vP / max(d, 1e-3); float e = 4.0 + 0.004 * d, hx = waveAt(q + vec2(e, 0.0), uT, uBig) - waveAt(q - vec2(e, 0.0), uT, uBig), hz = waveAt(q + vec2(0.0, e), uT, uBig) - waveAt(q - vec2(0.0, e), uT, uBig);
  vec2 k = crests(q, uT); float flow = uT * 260.0, top = clamp(vH / (520.0 * uBig), -0.4, 1.3);
  // Long streaks go down the tail with the water; the grain between them is snow.
  vec4 s0 = textureLod(uVol, vec3((x - flow) / 5200.0, u / 700.0, uT * 0.004), clamp(log2(d / 2500.0), 0.0, 3.0)), s1 = textureLod(uVol, vec3((x - flow) / 1300.0, u / 130.0, 0.3 + uT * 0.007), clamp(log2(d / 500.0), 0.0, 4.0)); vec2 fq = vec2(x - mod(flow, 5200.0), u);
  // It does not end anywhere, it only comes apart into strands.
  float rag = clamp(smoothstep(0.30, 0.70, s0.r * 0.5 + s1.r * 0.5) * 0.6 + dith * 0.4, 0.02, 0.99); if (uShow * (1.0 - smoothstep(30e3, 50e3, d)) * (1.0 - smoothstep(0.74, 1.05, edge)) * smoothstep(4e3, 9e3, x) * (1.0 - smoothstep(160e3, 185e3, x)) <= rag) discard;
  vec4 g0 = texture2D(uDetail, fq / vec2(260.0, 52.0)), g1 = texture2D(uDetail, fq / vec2(41.0, 13.0)); float f0 = 1.0 - smoothstep(900.0, 5000.0, d), f1 = 1.0 - smoothstep(120.0, 700.0, d);
  vec3 n = normalize(vec3(-hx / (2.0 * e) - (g0.g - 0.5) * 0.4 * f0 - (g1.g - 0.5) * 0.35 * f1 - (s1.g - 0.5) * 0.22, 1.0, -hz / (2.0 * e) - (g0.b - 0.5) * 0.9 * f0 - (g1.b - 0.5) * 0.7 * f1 - (s1.r - 0.5) * 0.7 - (s0.g - 0.5) * 0.3)); if (dot(n, rd) > 0.0) n = normalize(n - rd * dot(n, rd) * 1.02);
  float streak = smoothstep(0.42, 0.7, s0.r * 0.5 + s1.r * 0.5), lace = smoothstep(0.5, 0.62, s1.g * 0.6 + g0.r * 0.4 * f0 + 0.2 * (1.0 - f0)), foam = clamp(smoothstep(0.66, 1.0, k.x) * (0.35 + 0.9 * streak) + smoothstep(0.62, 1.0, k.y) * (0.25 + 0.9 * lace) * 0.9 + streak * lace * 0.55, 0.0, 1.0);
  // Where somebody has just been.
  float mine = 0.0; if (d < 2600.0) for (int i = 0; i < ${TRACK - 1}; i++) { vec3 a = uTrack[i], b = uTrack[i + 1]; if (b.z <= 0.0) break; vec2 w = b.xy - a.xy, z = q - a.xy; float t = clamp(dot(z, w) / max(dot(w, w), 1e-3), 0.0, 1.0), o = length(z - w * t), wide = 9.0 + 52.0 * (1.0 - mix(a.z, b.z, t)); float fresh = mix(a.z, b.z, t); mine = max(mine, fresh * smoothstep(1.0, 0.72, fresh) * (exp(-pow(abs(o - wide * 0.7) / (wide * 0.24 + 2.0), 2.0)) + 0.5 * exp(-o * o / (wide * wide * 0.3)))); } foam = max(foam, mine * (0.6 + 0.6 * g0.r));
  if (uFront.y > 0.0) foam = max(foam, uFront.y * smoothstep(uFront.x + 2600.0, uFront.x + 300.0, x) * (0.5 + 0.7 * s1.r));
  float toStar = clamp(-rd.x, 0.0, 1.0), lit = clamp(-n.x * 1.5 + 0.3, 0.0, 1.0), thin = smoothstep(0.15, 1.0, top) * (0.35 + 0.65 * smoothstep(0.0, 0.5, n.x + 0.25)), fres = 0.03 + 0.97 * pow(1.0 - clamp(-dot(n, rd), 0.0, 1.0), 5.0); vec3 rf = reflect(rd, n);
  vec3 ice = mix(vec3(0.012, 0.05, 0.10), vec3(0.05, 0.22, 0.32), smoothstep(-0.2, 0.9, top)), snow = mix(vec3(0.82, 0.92, 1.0), vec3(1.0, 0.62, 0.74), uBloom * smoothstep(0.45, 0.7, s0.g) * 0.75);
  vec3 col = ice * (0.5 + 1.3 * lit) + vec3(0.05, 0.62, 0.66) * thin * (0.2 + 1.15 * toStar * toStar) * (0.6 + 0.6 * s1.b);
  col = mix(col, snow * (vec3(0.19, 0.31, 0.42) + uStar * (0.60 * lit + 0.16 * toStar + 0.45 * toStar * thin)) * (0.55 + 0.9 * g0.r), foam * 0.92);
  float path = pow(clamp(-rf.x, 0.0, 1.0), 26.0), wide = pow(clamp(-rf.x, 0.0, 1.0), 4.0); float spark = smoothstep(0.62, 0.8, g1.r * f1 + g0.r * (1.0 - f1) * f0 + 0.45 * (1.0 - f0)); col += uStar * (path * (0.8 + 5.0 * spark) + wide * (0.12 + 0.5 * spark)) * (1.0 - foam * 0.7) * (0.3 + fres) + vec3(0.03, 0.06, 0.10) * fres;
  // Every so often one grain has the star in it.
  if (d < 1800.0) { vec2 c = fq / 5.0, id = floor(c), f = fract(c) - 0.5; float h = h12(id), on = step(0.93, h) * smoothstep(1.0, 0.2, length(f) / (0.02 + 0.0007 * d)) * pow(0.5 + 0.5 * sin(uT * (3.0 + h * 9.0) + h * 900.0 + d * 0.05), 8.0); col += uStar * on * 5.0 * (1.0 - smoothstep(500.0, 1800.0, d)) * smoothstep(5.0, 40.0, d); }
  float fog = 1.0 - exp(-d / 24e3); vec3 air = vec3(0.045, 0.085, 0.14) + (uStar * 0.5 + vec3(0.0, 0.12, 0.14)) * pow(toStar, 5.0) * 0.55 + vec3(0.10, 0.12, 0.15) * toStar; col = mix(col, air, fog * 0.85);
  gl_FragColor = vec4(max(min(col, vec3(12.0)), vec3(0.0)), 1.0);
}` })); this.sheet = new THREE.Mesh(g, m); this.sheet.frustumCulled = false; this.group.add(this.sheet); world.scene.add(this.group);
    // Snow off the crests, blown down the tail, with the star behind it.
    const quad = (n: number) => { const q = keep(new THREE.InstancedBufferGeometry()); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = i; q.setAttribute('aI', new THREE.InstancedBufferAttribute(a, 1)); q.instanceCount = n; return q; };
    const add = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const, NX = 26, NZ = lean ? 5 : 8;
    const FRAG = /* glsl */ `varying vec2 vQ; varying vec4 vC; varying vec3 vS; uniform vec2 uRes; uniform float uT; uniform highp sampler3D uVol; ${DEPTH_GLSL} void main() { float r = dot(vQ, vQ); if (r > 1.0) discard; float room = viewDepth(gl_FragCoord.xy / uRes) - vS.x; if (room < 0.0) discard; float n = textureLod(uVol, vec3(vQ * 0.24 + vS.y * 3.7, vS.y + uT * vS.z), 0.0).r * 0.65 + textureLod(uVol, vec3(vQ * 0.8 + vS.y, vS.y * 5.0 + uT * vS.z * 2.0), 0.0).g * 0.35, k = smoothstep(0.38, 0.75, n) * (1.0 - r) * (1.0 - r * 0.5) * smoothstep(0.0, 160.0, room); gl_FragColor = vec4(vC.rgb * k, vC.a * k); }`;
    const sp = keep(new THREE.ShaderMaterial({ ...add, uniforms: { ...world.pipe.depthUniforms, ...U }, vertexShader: /* glsl */ `attribute float aI; ${WAVES} uniform vec3 uC, uStar; uniform float uT, uBig, uShow; varying vec2 vQ; varying vec4 vC; varying vec3 vS; float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
      void main() { float i = mod(aI, ${NX}.0), j = floor(aI / ${NX}.0) - ${Math.floor(NZ / 2)}.0, cell = floor(uC.x / 900.0) + i - ${NX / 2 + 4}.0, m0 = floor((uC.z - 0.9e-6 * uC.x * uC.x - 700.0 * sin(uC.x / 2900.0) - 150.0 * sin(uC.x / 1100.0 + 1.3) + 17.0 * uT) / ${LANE}.0 + 0.5) + j, h = h11(cell * 7.3 + m0 * 131.0 + 900.0), life = fract(uT * 0.1 + h), x = cell * 900.0 + h * 800.0 + life * 1500.0;
        float z = 0.9e-6 * x * x + 700.0 * sin(x / 2900.0) + 150.0 * sin(x / 1100.0 + 1.3) + m0 * ${LANE}.0 - 17.0 * uT; vec2 q = vec2(x, z + (h - 0.5) * 300.0); float y = waveAt(q, uT, uBig), edge = abs(z - 0.9e-6 * x * x) / (4200.0 + x * 0.045); vec3 p = vec3(q.x - uC.x, y - uC.y + 40.0 + life * 190.0, q.y - uC.z); vec4 v = modelViewMatrix * vec4(p, 1.0); float d = length(v.xyz), s = 130.0 + 380.0 * life + 120.0 * h;
        vec3 rd = p / max(d, 1.0); float to = clamp(-rd.x, 0.0, 1.0), a = uShow * sin(life * 3.14159) * smoothstep(120.0, 900.0, d) * (1.0 - smoothstep(14e3, 20e3, d)) * (1.0 - smoothstep(0.7, 0.95, edge)) * smoothstep(9e3, 14e3, x) * (1.0 - smoothstep(150e3, 165e3, x)); vC = vec4((uStar * (0.22 + 1.1 * to * to * to) + vec3(0.03, 0.09, 0.13)) * a * 0.55, a * 0.3); vQ = position.xy; vS = vec3(-v.z, h, 0.05); v.xy += position.xy * s; gl_Position = a < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v; }`, fragmentShader: FRAG })); this.spray = new THREE.Mesh(quad(NX * NZ), sp);
    // And what comes down behind when the head goes: a wall of it.
    const NW = lean ? 110 : 210, cl = keep(new THREE.ShaderMaterial({ ...add, uniforms: { ...world.pipe.depthUniforms, ...U }, vertexShader: /* glsl */ `attribute float aI; ${WAVES} uniform vec3 uC, uStar; uniform float uT, uBig, uBloom; uniform vec2 uFront; varying vec2 vQ; varying vec4 vC; varying vec3 vS; float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
      void main() { float h = h11(aI + 3.0), g = h11(aI * 1.7 + 40.0), life = fract(uT * 0.4 + h), side = h11(aI * 3.1 + 9.0) * 2.0 - 1.0, x = uFront.x + 500.0 - 2600.0 * pow(g, 1.5) + sin(life * 6.2832) * 260.0 + 2300.0 * smoothstep(0.22, 0.75, abs(side)), c = 0.9e-6 * x * x, z = clamp(c + side * 5200.0 + (uC.z - c) * 0.85, c - 9000.0, c + 9000.0), y = max(waveAt(vec2(x, z), uT, uBig), -400.0) + 200.0 + life * 1000.0 * (0.5 + h) + 900.0 * g; vec3 p = vec3(x - uC.x, y - uC.y, z - uC.z); vec4 v = modelViewMatrix * vec4(p, 1.0); float d = length(v.xyz), s = 420.0 + 620.0 * life + 300.0 * h, a = uFront.y * smoothstep(0.0, 0.15, life) * (1.0 - life) * smoothstep(200.0, 900.0, d); vec3 lit = mix(uStar, vec3(0.85, 0.95, 1.05), 0.6) * (0.3 + 0.75 * smoothstep(0.0, 1500.0, y)) * mix(vec3(0.8, 0.95, 1.1), vec3(1.0, 0.72, 0.82), uBloom * step(0.6, h)); vC = vec4(lit * a * 1.25, a); vQ = position.xy; vS = vec3(-v.z, h, 0.12); v.xy += position.xy * s; gl_Position = a < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v; }`, fragmentShader: FRAG })); this.clouds = new THREE.Mesh(quad(NW), cl);
    // The ice in that: blocks as big as houses, turning over and over, thrown up and coming down. Some of it is always a little ahead of the rest.
    const NB = lean ? 130 : 300, ico = new THREE.IcosahedronGeometry(1, 1), bg = keep(new THREE.InstancedBufferGeometry()), ip = ico.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < ip.count; i++) { const x = ip.getX(i), y = ip.getY(i), z = ip.getZ(i), k = 0.78 + 0.34 * Math.abs(Math.sin(x * 5.1 + y * 3.7) * Math.cos(z * 4.3 - y * 2.9)); ip.setXYZ(i, x * k, y * k * 0.72, z * k * 1.2); } bg.setAttribute('position', ip); if (ico.index) bg.setIndex(ico.index); const bi = new Float32Array(NB); for (let i = 0; i < NB; i++) bi[i] = i; bg.setAttribute('aI', new THREE.InstancedBufferAttribute(bi, 1)); bg.instanceCount = NB;
    const bm = keep(new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: /* glsl */ `#include <common>
#include <logdepthbuf_pars_vertex>
${WAVES}
attribute float aI; uniform vec3 uC; uniform float uT, uBig; uniform vec2 uFront; varying vec3 vP, vL; varying float vH;
float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
void main() { float h = h11(aI + 5.0), g = h11(aI * 1.9 + 71.0), k = h11(aI * 2.7 + 13.0), sd = h11(aI * 3.3 + 29.0) * 2.0 - 1.0, rate = 0.2 * (1.0 + floor(h * 3.0)), life = fract(uT * rate + g), c = 0.9e-6 * uC.x * uC.x, lead = step(0.72, k);
  float x = uFront.x + mix(-900.0 * h + 260.0, 500.0 + 900.0 * h, lead) + 700.0 * life, z = clamp(c + (uC.z - c) + sign(sd) * (mix(0.0, 210.0, lead) + 2600.0 * sd * sd), c - 9000.0, c + 9000.0), s = (28.0 + 130.0 * g * g) * mix(1.0, 0.55, lead) * smoothstep(60.0, 700.0, length(vec2(x, z) - uC.xz)) * smoothstep(0.0, 0.08, life) * smoothstep(1.0, 0.93, life) * step(0.3, uFront.y);
  float y = waveAt(vec2(x, z), uT, uBig) + mix(900.0 * exp(-pow((x - uFront.x) / 900.0, 2.0)), 0.0, lead) + 4.0 * life * (1.0 - life) * (260.0 + 620.0 * h);
  float a = uT * 0.62831853 * (2.0 + floor(k * 5.0)) + h * 6.28, b = g * 6.28; vec3 q = position * s; q.yz = mat2(cos(a), -sin(a), sin(a), cos(a)) * q.yz; q.xz = mat2(cos(b), -sin(b), sin(b), cos(b)) * q.xz; vL = position; vH = h; vP = vec3(x - uC.x, y - uC.y, z - uC.z) + q; gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0); ${LOGV} }`, fragmentShader: /* glsl */ `#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uStar; uniform float uBloom; uniform sampler2D uDetail; varying vec3 vP, vL; varying float vH;
void main() { ${LOGF} vec3 cr = cross(dFdx(vP), dFdy(vP)), rd = vP / max(length(vP), 1e-3), n = cr / max(length(cr), 1e-9); if (dot(n, rd) > 0.0) n = -n; float g = texture2D(uDetail, vL.xy * 0.7 + vL.z * 0.4 + vH).r, lit = clamp(-n.x * 0.8 + 0.25, 0.0, 1.0), up = clamp(n.y, 0.0, 1.0), rim = pow(1.0 - clamp(-dot(n, rd), 0.0, 1.0), 3.0);
  vec3 ice = mix(vec3(0.03, 0.17, 0.26), vec3(0.11, 0.42, 0.50), g), snow = mix(vec3(0.8, 0.9, 1.0), vec3(1.0, 0.68, 0.78), uBloom * 0.4), c = ice * (0.55 + 1.1 * lit) + snow * (0.16 + 0.55 * lit) * smoothstep(0.35, 0.8, up + g * 0.35) + uStar * (rim * 0.45 + lit * lit * 0.35) + vec3(0.0, 0.16, 0.18) * rim; gl_FragColor = vec4(mix(c, vec3(0.10, 0.14, 0.19), 1.0 - exp(-length(vP) / 20e3)), 1.0); }` })); ico.dispose(); this.blocks = new THREE.Mesh(bg, bm); this.blocks.frustumCulled = false; this.group.add(this.blocks);
    for (const q of [this.spray, this.clouds]) { q.frustumCulled = false; q.renderOrder = 1; this.mist.add(q); } this.clouds.renderOrder = 2; world.fx.add(this.mist); this.seen(false);
  }
  seen(on: boolean) { this.group.visible = on; this.spray.visible = on; this.clouds.visible = this.blocks.visible = on && this.u.uFront.value.y > 0; }
  /** `cam`: the camera in the comet’s axes; `show`: how much of it is there to be seen. */
  update(cam: THREE.Vector3, t: number, show: number) { const U = this.u; U.uC.value.copy(cam); U.uT.value = t % TIDE; U.uShow.value = show; this.seen(show > 0.01); }
  dispose() { this.group.removeFromParent(); this.mist.removeFromParent(); for (const b of this.bin) b.dispose(); }
}
