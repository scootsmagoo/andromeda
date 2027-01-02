import * as THREE from 'three';
import { TAU, clamp, mixRgb, smoothstep } from '../core/math';
import { Noise } from '../core/noise';
import { Rng } from '../core/rng';
import type { Life } from './life';
import { Species, vp, vq, vx, vy, vz, type BodyCall, type Coat, type Swarm } from './life-core';
import { blade, bone, egg, smin, table, tangents, type Cell, type Sdf, type SdfJob } from './life-mesh';
import { FX_DEPTH, SKIN_BEGIN } from './life-skin';
import { DEPTH_GLSL, LIT_PARS } from './shaders/common';

// The high places: titans that never land, and jellies that never decided anything.

interface GliderShape { kind: 'whale' | 'manta'; span: number; sweep: number; chord: number; fins: number; tail: number; seed: number; lumps: number }

function gliderJob(s: GliderShape, q: number, fat = 0): SdfJob {
  const noise = new Noise(s.seed);
  let sdf: Sdf;
  let min: [number, number, number], max: [number, number, number], cell: [number, number, number];
  if (s.kind === 'whale') {
    const rx = [[-0.5, 0.008], [-0.42, 0.016], [-0.2, 0.05], [0.04, 0.102], [0.22, 0.118], [0.36, 0.108], [0.45, 0.082], [0.5, 0.03]] as const;
    const ry = [[-0.5, 0.01], [-0.42, 0.022], [-0.2, 0.05], [0.04, 0.085], [0.2, 0.094], [0.36, 0.07], [0.46, 0.042], [0.5, 0.018]] as const;
    const yc = [[-0.5, 0.03], [-0.2, 0.012], [0.1, 0], [0.4, -0.006], [0.5, 0.006]] as const;
    sdf = (x, y, z) => {
      const ax = Math.abs(x), zc = clamp(z, -0.5, 0.5);
      const a = table(rx, zc), b = table(ry, zc), yy = y - table(yc, zc);
      const k = Math.hypot(ax / a, yy / b);
      let d = (k - 1) * Math.min(a, b) * (0.6 + 0.4 * Math.min(1, 1 / Math.max(k, 0.01)));
      d = z !== zc ? Math.hypot(Math.max(d, 0), z - zc) : d;
      if (s.lumps > 0 && d < 0.05 && y > 0) d -= s.lumps * smoothstep(0.02, 0.07, yy) * Math.max(0, noise.get(x * 26, 3, z * 26) + 0.12) * 0.02;
      // Brow ridge and mouth line.
      d = smin(d, egg(ax - 0.07, y - 0.03, z - 0.39, 0.02, 0.014, 0.05), 0.03);
      d = smin(d, blade(ax, y, z, { x0: 0.085, z0: 0.2, y0: -0.035, span: s.span, c0: s.chord, c1: 0.03, sweep: s.sweep, th: 0.017, droop: -0.06 }), 0.045);
      if (s.fins > 1) d = smin(d, blade(ax, y, z, { x0: 0.05, z0: -0.08, y0: -0.015, span: s.span * 0.6, c0: s.chord * 0.7, c1: 0.02, sweep: s.sweep * 0.9, th: 0.011, droop: -0.03 }), 0.03);
      if (s.fins > 2) d = smin(d, blade(ax, y, z, { x0: 0.02, z0: -0.27, y0: 0.005, span: s.span * 0.36, c0: s.chord * 0.5, c1: 0.015, sweep: s.sweep * 0.7, th: 0.008, droop: -0.015 }), 0.025);
      d = smin(d, blade(ax, y, z, { x0: 0.004, z0: -0.465, y0: 0.03, span: 0.15 * s.tail, c0: 0.085, c1: 0.016, sweep: 0.075, th: 0.011, droop: 0.012, hook: 1.8 }), 0.02);
      // Low sails down the spine.
      d = smin(d, blade(y - 0.03, x, z, { x0: 0.02, z0: -0.1, y0: 0, span: 0.075, c0: 0.15, c1: 0.02, sweep: 0.09, th: 0.007, droop: 0 }), 0.02);
      return d;
    };
    min = [-0.1 - s.span, -0.16, -0.62]; max = [0.1 + s.span, 0.15, 0.53];
    cell = [0.0085 * q, 0.0052 * q, 0.0085 * q];
  } else {
    sdf = (x, y, z) => {
      const ax = Math.abs(x);
      let d = egg(x, y - 0.012, z - 0.09, 0.15, 0.058, 0.3);
      d = smin(d, blade(ax, y, z, { x0: 0.06, z0: 0.08, y0: 0, span: s.span, c0: 0.5 * s.chord, c1: 0.035, sweep: s.sweep, th: 0.034, droop: 0.02, hook: 1.7 }), 0.06);
      // Curled horns either side of the mouth, and a long tail.
      d = smin(d, bone(ax, y, z, [0.095, 0, 0.33], [0.075, -0.022, 0.45], 0.026, 0.011), 0.04);
      d = smin(d, bone(x, y, z, [0, 0.012, -0.15], [0, 0.02, -0.15 - 0.32 * s.tail], 0.024, 0.0085), 0.06);
      d = smin(d, bone(x, y, z, [0, 0.02, -0.15 - 0.32 * s.tail], [0, 0.0, -0.15 - 0.72 * s.tail], 0.0085, 0.0075), 0.01);
      d = smin(d, blade(ax, y, z, { x0: 0.01, z0: -0.17, y0: 0.006, span: 0.13, c0: 0.13, c1: 0.02, sweep: 0.11, th: 0.009, droop: 0.0 }), 0.025);
      d = smin(d, blade(y, x, z, { x0: 0.05, z0: -0.09, y0: 0, span: 0.055, c0: 0.11, c1: 0.02, sweep: 0.06, th: 0.007, droop: 0 }), 0.02);
      if (s.lumps > 0 && d < 0.05 && y > 0.02) d -= s.lumps * smoothstep(0.03, 0.06, y) * Math.max(0, noise.get(x * 24, 3, z * 24)) * 0.014;
      return d;
    };
    min = [-0.08 - s.span, -0.07, -0.18 - 0.74 * s.tail]; max = [0.08 + s.span, 0.13, 0.48];
    cell = [0.0095 * q, 0.0042 * q, 0.0095 * q];
  }
  return { sdf: fat ? (x, y, z) => sdf(x, y, z) - fat : sdf, min, max, cell };
}

/** Bell, frilled arms and tentacles, as parameters the vertex shader turns into shape. */
export function jellyGeometry(rng: Rng, far: boolean): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  // position = (angle, distance along the part, side); aPart = (part, random).
  const part: number[] = [];
  const U = far ? 16 : 40, V = far ? 7 : 18;
  const strip = (kind: number, ang: number, r: number, rnd: number, len: number, n: number) => {
    const b = pos.length / 3;
    for (let i = 0; i <= n; i++)
      for (const s of [-1, 1]) {
        pos.push(ang, i / n, s);
        part.push(kind, rnd, r, len);
      }
    for (let i = 0; i < n; i++) idx.push(b + i * 2, b + i * 2 + 1, b + i * 2 + 2, b + i * 2 + 1, b + i * 2 + 3, b + i * 2 + 2);
  };
  const threads = far ? 10 : 26;
  for (let k = 0; k < threads; k++) strip(1, (k / threads) * TAU + rng.range(-0.08, 0.08), 0.93, rng.next(), rng.range(0.45, 1), far ? 7 : 22);
  for (let k = 0; k < 5; k++) for (let j = 0; j < 2; j++) strip(2, (k / 5) * TAU + j * 0.35, 0.16, rng.next(), rng.range(0.32, 0.55), far ? 7 : 26);
  for (const kind of [3, 0]) {
    const b = pos.length / 3;
    for (let v = 0; v <= V; v++)
      for (let u = 0; u <= U; u++) {
        pos.push((u / U) * TAU, v / V, 0);
        part.push(kind, 0, 1, 1);
      }
    for (let v = 0; v < V; v++)
      for (let u = 0; u < U; u++) {
        const a = b + v * (U + 1) + u;
        idx.push(a, a + 1, a + U + 1, a + 1, a + U + 2, a + U + 1);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 4));
  g.setIndex(idx);
  return g;
}

const GLIDER_VERT = /* glsl */ `
  attribute vec4 aPose; uniform float uTime; uniform vec4 uFlap;
  varying vec3 vOP; varying vec3 vON; varying vec4 vX;
  // aPose: the beat, own number, sideways bend, arch of the back. uFlap: wave along the body, wing height, reach, tail.
  // Only whole multiples of the beat are used, so that it can wrap.
  float lift(vec2 q) {
    float t = aPose.x, r = abs(q.x) / uFlap.z, k = clamp(0.32 - q.y, 0.0, 1.3);
    float w = pow(max(r, 0.0001), 1.4) * uFlap.y * (sin(t - r * 1.5 + q.y * 1.1) + 0.22 * sin(2.0 * t - r * 2.0) + 0.16);
    // The wave starts behind the head and grows all the way to the flukes, which whip.
    float wave = k * k * uFlap.w * (sin(t + q.y * uFlap.x - 0.6) + 0.18 * sin(2.0 * t + q.y * uFlap.x * 1.6));
    return w + wave - uFlap.w * 0.12 * sin(t - 0.4) * smoothstep(0.0, 0.5, q.y) - aPose.w * q.y * q.y - uFlap.y * 0.1 * sin(t);
  }
  void rig(inout vec3 p, inout vec3 n) {
    vOP = p; vON = n; vX = vec4(aPose.y, 0.0, 0.0, 0.0);
    float e = 0.012, y = lift(p.xz);
    vec2 g = vec2(lift(p.xz + vec2(e, 0.0)) - y, lift(p.xz + vec2(0.0, e)) - y) / e;
    n = normalize(n - vec3(g.x, 0.0, g.y) * n.y);
    // Rolling the wingtips in a little as they rise keeps their length honest.
    p.x *= 1.0 - 0.35 * g.x * g.x * step(0.08, abs(p.x)); p.y += y;
    p.x += aPose.z * p.z * p.z * 0.6;
  }`;

const GLIDER_COLOR = /* glsl */ `
  {
    ${SKIN_BEGIN}
    float up = sN.y;
    float mott = smoothstep(0.42, 0.62, sk3.r * 0.75 + sk1.r * 0.3);
    vec3 c = mix(uCA, uCB, mott * 0.7);
    // Pale underside, with a ragged border where the two tones meet.
    c = mix(c, uCC, smoothstep(0.12, -0.35, up + (sk3.r - 0.5) * 0.7));
    // Old scars and lighter wing edges.
    c = mix(c, uCC * 0.8, smoothstep(0.7, 0.78, sk1.a) * 0.35);
    c *= 0.62 + 0.4 * sk1.r + 0.35 * sk2.r;
    // A garden rides on the oldest ones.
    float moss = uMark.x * smoothstep(0.55, 0.9, up) * smoothstep(0.48, 0.62, sk3.r * 0.7 + sk2.r * 0.2 + sk1.r * 0.2) * smoothstep(0.34, 0.2, abs(vOP.z - 0.02)) * (1.0 - smoothstep(0.1, 0.16, abs(vOP.x)));
    c = mix(c, uGlowC * 0.02 + vec3(0.05, 0.085, 0.022) * (0.5 + sk2.r), moss);
    // Throat grooves.
    float pl = uMark.y * smoothstep(-0.25, -0.7, up) * smoothstep(-0.02, 0.1, vOP.z) * smoothstep(0.47, 0.4, vOP.z) * (1.0 - smoothstep(0.07, 0.1, abs(vOP.x)));
    float gr = sin(vOP.x * 420.0); c *= 1.0 - pl * 0.45 * smoothstep(0.2, 0.9, gr);
    // Lights down each flank, and a freckling across the wings: faint by day, plain at night.
    float row = smoothstep(0.32, 0.2, abs(vOP.z)) * smoothstep(0.02, 0.06, abs(vOP.x)) * (1.0 - smoothstep(0.12, 0.13, abs(vOP.x)));
    vec2 dq = vec2((fract(vOP.z * 46.0) - 0.5) / 46.0, (vOP.y - 0.006 - 0.02 * sin(vOP.z * 9.0)) * 0.8);
    float dots = smoothstep(0.0066, 0.003, length(dq)) * row;
    float freck = smoothstep(0.7, 0.8, sk1.a) * smoothstep(0.0, -0.4, up) * smoothstep(0.1, 0.25, abs(vOP.x));
    float pulse = 0.55 + 0.45 * sin(uTime * 0.7 - vOP.z * 11.0 + vX.x * 6.0);
    skGlow = uMark.z * (dots * 2.4 + freck * 1.1) * pulse;
    diffuseColor.rgb = c;
  }`;

export const JELLY_VERT = /* glsl */ `
  attribute vec4 aPart; attribute vec4 aPose; uniform float uTime, uTail, uDome;
  varying vec3 vP; varying vec3 vN; varying vec4 vQ; varying float vPulse;
  float beat(float t) { float x = fract(t); return smoothstep(0.0, 0.22, x) * (1.0 - smoothstep(0.22, 0.95, x)); }
  vec3 bell(float a, float v, float c, float in1) {
    float th = v * 1.72, rim = smoothstep(0.55, 1.0, v);
    // Slightly out of round, and flaring at the margin as it relaxes.
    float r = sin(th) * (1.0 - 0.22 * c * v) * (1.0 + 0.05 * cos(a * 16.0) * rim) * (1.0 + 0.05 * sin(a * 2.0 + uTime * 0.4) * v + 0.03 * sin(a * 3.0 - uTime * 0.31)) * mix(1.0, 0.8, in1);
    r += 0.13 * rim * rim * (1.0 - c);
    float y = cos(th) * uDome * (1.0 + 0.16 * c) * mix(1.0, 0.62, in1) - 0.12 * rim * (1.0 - c) - 0.05 * rim * cos(a * 16.0);
    return vec3(cos(a) * r, y, sin(a) * r);
  }
  // Threads lag behind the drift, and each beat runs down them as a wave.
  vec3 thread(float a, float v, float rnd, float r0, float len, float c, float t) {
    float L = uTail * len * v;
    vec3 root = r0 > 0.5 ? bell(a, 0.99, c, 0.0) : vec3(cos(a) * r0, uDome * 0.12, sin(a) * r0);
    float k = v * v * 0.55 + v * 0.45;
    vec3 p = root * vec3(1.0 - 0.35 * v, 1.0, 1.0 - 0.35 * v); p.y -= L * (1.0 - 0.06 * v);
    float w = v * 6.2 - t * 1.25 + rnd * 6.28;
    p.x += (sin(w) * 0.16 + sin(w * 0.43 + a) * 0.5) * k * (0.35 + 0.22 * uTail);
    p.z += (cos(w * 0.87 + 1.7) * 0.16 + sin(w * 0.37 + a * 1.7) * 0.5) * k * (0.35 + 0.22 * uTail);
    return p;
  }
  void main() {
    float t = uTime * aPose.y + aPose.x * 13.0, c = beat(t * 0.36);
    vPulse = c; vQ = vec4(aPart.x, position.y, position.z, position.x);
    float a = position.x, v = position.y;
    mat4 mv = modelViewMatrix * instanceMatrix;
    if (aPart.x < 0.5 || aPart.x > 2.5) {
      float in1 = step(2.5, aPart.x);
      vec3 p = bell(a, v, c, in1), e = bell(a + 0.02, max(v, 0.02), c, in1), f = bell(a, v + 0.02, c, in1), o = bell(a, max(v, 0.02), c, in1);
      vN = normalize(mat3(mv) * normalize(cross(f - p, e - o)));
      vec4 q = mv * vec4(p, 1.0); vP = q.xyz; gl_Position = projectionMatrix * q;
    } else {
      vec4 q = mv * vec4(thread(a, v, aPart.y, aPart.z, aPart.w, c, t), 1.0), q2 = mv * vec4(thread(a, v + 0.03, aPart.y, aPart.z, aPart.w, c, t), 1.0);
      vec3 s = normalize(cross(q2.xyz - q.xyz, q.xyz));
      float sc = length(instanceMatrix[0].xyz);
      float w = aPart.x > 1.5 ? 0.12 * (1.0 - v) * (0.7 + 0.5 * sin(v * 60.0 + t * 2.0 + aPart.y * 9.0)) + 0.012 : 0.016 * (1.0 - 0.6 * v);
      float want = w * sc, least = -q.z * 0.0011; vQ.w = want / max(want, least);
      q.xyz += s * position.z * max(want, least);
      vN = normalize(-q.xyz); vP = q.xyz; gl_Position = projectionMatrix * q;
    }
  }`;
export const JELLY_FRAG = /* glsl */ `
  varying vec3 vP; varying vec3 vN; varying vec4 vQ; varying float vPulse;
  uniform vec3 uTint, uTint2; uniform float uGlow, uTime;
  ${LIT_PARS}
  ${FX_DEPTH}
  void main() {
    vec3 V = -normalize(vP), n = normalize(vN); if (dot(n, V) < 0.0) n = -n;
    float ndv = dot(n, V);
    vec3 E = sunAt(vP), S = skyAt(vP, n); float day = smoothstep(-0.12, 0.2, dot(-uPC, uSunV) / length(uPC));
    // Light passing through from behind is what makes them glow against the sun.
    float thru = pow(max(dot(-V, uSunV), 0.0), 5.0), wrap = 0.5 + 0.5 * dot(n, uSunV);
    float a; vec3 c, em = vec3(0.0);
    if (vQ.x < 0.5 || vQ.x > 2.5) {
      float v = vQ.y, ang = vQ.w;
      float canal = pow(0.5 + 0.5 * cos(ang * 16.0), 14.0) * smoothstep(0.22, 0.45, v);
      float fine = pow(0.5 + 0.5 * cos(ang * 64.0 + sin(v * 30.0)), 5.0) * smoothstep(0.5, 0.9, v);
      float rim = smoothstep(0.9, 0.99, v);
      // Four horseshoes near the crown, as in any respectable jelly.
      vec2 q = vec2(cos(ang), sin(ang)) * v; q = abs(q); float hr = length(q - vec2(0.2));
      float organ = (smoothstep(0.075, 0.02, abs(hr - 0.13)) + 0.35 * smoothstep(0.14, 0.05, hr)) * smoothstep(0.62, 0.45, v) * (0.65 + 0.35 * sin(hr * 90.0));
      float fres = pow(1.0 - ndv, 2.2);
      if (vQ.x > 2.5) { a = 0.1 + 0.42 * organ + 0.18 * fres; c = mix(uTint2, uTint, 0.3) * (0.6 + organ); em = uTint2 * organ * 0.6; }
      else {
        a = 0.1 + 0.6 * fres + 0.14 * canal + 0.08 * fine + 0.3 * rim;
        c = mix(uTint, vec3(0.92, 0.95, 1.0), fres * 0.55); c = mix(c, uTint2, 0.7 * max(canal, rim));
        em = uTint2 * (canal * 0.5 + rim * 0.9 + 0.08) * (0.35 + 0.9 * vPulse);
      }
    } else {
      float s = abs(vQ.z), v = vQ.y;
      a = (vQ.x > 1.5 ? 0.42 : 0.5) * (1.0 - v * 0.75) * vQ.w * (1.0 - s * s * 0.6) * (vQ.x > 1.5 ? smoothstep(0.0, 0.2, v) * 0.75 : 1.0);
      c = mix(uTint2, uTint, v);
      float run = pow(0.5 + 0.5 * sin(v * 9.0 - uTime * 1.6 + vQ.x), 6.0);
      em = uTint2 * (0.12 + run) * (1.0 - v) * 0.8;
    }
    vec3 L = c * (E * (0.1 + 0.2 * wrap + 0.85 * thru) + S * 0.55) * 0.55 + em * uGlow * mix(5.0, 1.0, day);
    // Distant ones sink into the haze; nothing else dims what is drawn this late.
    float dist = length(vP), k = uAtmoH > 0.0 ? dot(uTau, vec3(0.333)) / uAtmoH : 0.0;
    float vis = exp(-k * dist) * clearOf(-vP.z, 0.6) * smoothstep(0.3, 1.6, dist);
    a = clamp(a, 0.0, 0.95) * vis;
    gl_FragColor = vec4(L * a, a * 0.8);
  }`;

/** Sunlight blocked by something enormous overhead, drawn over the finished ground. */
export const SHADE_FRAG = /* glsl */ `
  varying vec2 vUv; uniform mat4 uInvProj; uniform vec4 uTC[4]; uniform vec3 uTF[4], uTR[4]; uniform float uManta;
  ${LIT_PARS}
  ${DEPTH_GLSL}
  void main() {
    vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, nearNdc, 1.0); vec3 rd = v.xyz / v.w; rd /= -rd.z;
    float z = viewDepth(vUv); if (z > 6000.0) discard;
    vec3 p = rd * z; float k = 0.0;
    float mu = dot(uSunV, uUpV);
    for (int i = 0; i < 4; i++) {
      if (uTC[i].w <= 0.0) continue;
      vec3 d = uTC[i].xyz - p; float t = dot(d, uUpV) / max(mu, 0.05); if (t < 5.0) continue;
      vec3 q = (uSunV * t - d) / uTC[i].w; float x = abs(dot(q, uTR[i])), y = dot(q, uTF[i]);
      float soft = 0.012 + t * 0.006 / uTC[i].w;
      float bw = mix(0.1, 0.15, uManta) * sqrt(max(0.0, 1.0 - pow(clamp(abs(y - 0.06) / 0.5, 0.0, 1.0), 2.0)));
      float b = smoothstep(bw + soft, bw - soft, x) * smoothstep(0.52 + soft, 0.52 - soft, abs(y));
      float wy = y - mix(0.14, 0.12, uManta) + x * mix(0.55, 0.45, uManta), wc = mix(0.07, 0.24, uManta) * max(0.0, 1.0 - x / mix(0.45, 0.72, uManta));
      b = max(b, smoothstep(wc + soft, wc - soft, abs(wy)) * step(0.001, wc));
      k = max(k, b * exp(-t / 2600.0));
    }
    k *= smoothstep(0.03, 0.2, mu) * (1.0 - smoothstep(2500.0, 6000.0, z)) * 0.55;
    if (k < 0.004) discard;
    gl_FragColor = vec4(vec3(0.0), k);
  }`;


const tv = new THREE.Vector3();
interface Giant { lag: number; side: number; up: number; s: number; ph: number; /** Where in its stroke it is. */ beat: number; hp: number; flinch: number; blew: number; p: THREE.Vector3; f: THREE.Vector3; seen: boolean }
interface TitanPod { key: string; o: THREE.Vector3; e: THREE.Vector3; n: THREE.Vector3; alt: number; a: number; b: number; w: number; /** How far round they are. */ u: number; ph: number; /** How deep they dive between climbs, metres, and how many times a lap. */ dive: number; laps: number; fear: number; climb: number; list: Giant[] }

export class Titans extends Species {
  readonly size = 6000;
  readonly range = 13_000;
  private pods: TitanPod[] = [];
  private swarm: Swarm | null = null;
  private far: Swarm | null = null;
  readonly manta: boolean;
  readonly at: { p: THREE.Vector3; f: THREE.Vector3; r: THREE.Vector3; s: number; d: number }[] = [];
  constructor(life: Life, rng: Rng, coat: Coat, salt: number) {
    const manta = rng.chance(0.42);
    super(life, 'titan', rng.pick(manta
      ? ['Never lands. Eats weather.', 'Glides for decades between wingbeats that matter.', 'Its shadow arrives first and stays longest.']
      : ['Filter feeder. The food is up there. Do not ask what it is.', 'Sings below hearing. You felt it before you saw it.', 'Older than the forest on its back.', 'Mass estimate withheld. The scanner is embarrassed.']), 'any', salt);
    this.voice = 0.4;
    this.manta = manta;
    const s: GliderShape = { kind: manta ? 'manta' : 'whale', span: manta ? rng.range(0.55, 0.78) : rng.range(0.27, 0.44), sweep: manta ? rng.range(0.2, 0.42) : rng.range(0.14, 0.3), chord: manta ? rng.range(0.9, 1.15) : rng.range(0.13, 0.19), fins: rng.int(1, 3), tail: rng.range(0.85, 1.35), seed: rng.seed(), lumps: rng.chance(0.65) ? 1 : 0.25 };
    const mat = life.skin('glider', GLIDER_VERT, GLIDER_COLOR, coat, manta ? 7 : 8, new THREE.Vector4(s.lumps > 0.5 ? 1 : 0.15, manta ? 0 : 1, 1, 0), {
      uFlap: { value: new THREE.Vector4(manta ? 2.2 : 3.6, manta ? 0.24 : 0.13, s.span + 0.1, manta ? 0.045 : 0.115) },
    });
    life.grow(gliderJob(s, 3, 0.005), (g) => {
      this.far = life.swarm(g, mat, 40, null, false);
      life.grow(gliderJob(s, 1), (n) => (this.swarm = life.swarm(n, mat, 12, null, false)), () => this.within(2600, 1000 + this.closest / 700));
    }, () => 0.1);
  }
  protected spawn(c: Cell, rng: Rng) {
    if (!rng.chance(0.5)) return;
    const [e, n] = tangents(c.dir);
    const a = rng.range(900, 2100), b = rng.range(900, 2100), R = this.life.R;
    let top = 0;
    for (let i = 0; i < 9; i++) {
      const t = (i / 8) * TAU, k = i === 8 ? 0 : 1;
      top = Math.max(top, this.life.height(vp.copy(c.dir).multiplyScalar(R).addScaledVector(e, Math.cos(t) * a * k).addScaledVector(n, Math.sin(t) * b * k).normalize()));
    }
    const big = rng.range(150, 300) * (this.manta ? 0.85 : 1);
    const list: Giant[] = [], add = (lag: number, side: number, up: number, s: number) => list.push({ lag, side, up, s, ph: rng.range(0, TAU), beat: rng.range(0, TAU), hp: 6 * s, flinch: 0, blew: 0, p: new THREE.Vector3(), f: new THREE.Vector3(0, 0, 1), seen: false });
    add(0, 0, 0, big);
    const kids = rng.weighted([[0, 2], [1, 4], [2, 3], [4, 1]] as const);
    for (let i = 0; i < kids; i++) add(big * (0.35 + 0.5 * i) * rng.range(0.8, 1.2), (i % 2 ? -1 : 1) * big * rng.range(0.6, 0.95), rng.range(-0.15, 0.2) * big, big * rng.range(0.26, 0.55));
    const alt = top + big * 0.6 + rng.range(90, 420), r = (a + b) / 2, speed = rng.range(26, 38);
    // Long swoops: about three quarters of a minute from the top of one to the top of the next.
    const laps = Math.max(2, Math.round((TAU * r) / speed / rng.range(38, 56)));
    this.pods.push({ key: c.key, o: c.dir.clone(), e, n, alt, a, b, w: ((rng.chance(0.5) ? 1 : -1) * speed) / r, u: rng.range(0, TAU), ph: rng.range(0, TAU), dive: Math.min((alt - top - big * 0.42) * 0.9, rng.range(0.3, 0.55) * big), laps, fear: 0, climb: 0, list });
  }
  protected drop(key: string) {
    this.pods = this.pods.filter((p) => p.key !== key);
  }
  /** Where one of them is when the pod is `u` of the way round. */
  private where(p: TitanPod, m: Giant, u: number, time: number, out: THREE.Vector3): THREE.Vector3 {
    const t = u - (Math.sign(p.w) * m.lag) / ((p.a + p.b) / 2), wide = 1 + 0.1 * Math.sin(t * 3 + p.ph), calf = m.lag > 0;
    // Calves will not swim in a straight line if there is a mother to go round.
    const c = calf ? time * 0.16 + m.ph : 0, side = calf ? m.side * (0.72 + 0.28 * Math.cos(c)) : 0, up = m.up + (calf ? Math.sin(c) * Math.abs(m.side) * 0.45 : 0);
    out.copy(p.o).multiplyScalar(this.life.R).addScaledVector(p.e, Math.cos(t) * (p.a * wide + side)).addScaledVector(p.n, Math.sin(t) * (p.b * wide + side));
    return out.setLength(this.life.R + p.alt + up + p.climb + p.dive * Math.sin(t * p.laps + p.ph) + 5 * Math.sin(time * 0.31 + m.ph));
  }
  private owed = 0; private hung = -1;
  update(dt: number, time: number, f: THREE.Vector3) {
    // So large and so far off that every second or third frame is as smooth as anybody can see.
    this.owed += dt; if (this.closest > 900 && this.hung === this.life.anchors && (this.life.frame + this.salt) % (this.closest > 1800 ? 3 : 2)) return;
    dt = Math.min(this.owed, 0.2); this.owed = 0; this.hung = this.life.anchors; this.at.length = 0;
    let i = 0, j = 0;
    for (const p of this.pods) {
      p.fear = Math.max(0, p.fear - dt * 0.05);
      p.climb += ((p.fear > 0.05 ? 260 * Math.min(1, p.fear) : 0) - p.climb) * Math.min(1, dt * 0.12);
      const rush = 1 + 1.3 * Math.min(1, p.fear);
      p.u += dt * p.w * rush;
      for (const m of p.list) {
        this.where(p, m, p.u, time, vp);
        const ahead = this.where(p, m, p.u + p.w * 0.9, time + 0.9, vq), then = this.where(p, m, p.u + p.w * 1.8, time + 1.8, tv);
        vy.copy(vp).normalize();
        vz.copy(ahead).sub(vp).normalize();
        // How hard the path turns and lifts from here on: that is what bends the body and tips the wings.
        then.sub(ahead).normalize();
        vx.copy(vy).cross(vz).normalize();
        const bend = clamp(then.dot(vx) * 5, -0.7, 0.7), lifts = clamp((then.dot(vy) - vz.dot(vy)) * 4, -0.6, 0.6), rise = vz.dot(vy);
        vy.copy(vz).cross(vx);
        // Every so often one of them goes right over, because it can.
        const every = m.lag > 0 ? 34 + m.ph * 5 : 70 + m.ph * 11, over = (time / every + m.ph) % 1, long = (m.lag > 0 ? 6 : 11) / every;
        const roll = bend * 0.9 + 0.1 * Math.sin(time * 0.23 + m.ph) + (over < long ? TAU * smoothstep(0, 1, over / long) : 0) + m.flinch * 0.5 * Math.sin(time * 5);
        vy.multiplyScalar(Math.cos(roll)).addScaledVector(vx, Math.sin(roll)).normalize();
        vx.copy(vy).cross(vz);
        m.flinch *= Math.exp(-dt * 0.9);
        // A stroke takes a big one six seconds and a small one three. Climbing is work; going down is not.
        m.beat = (m.beat + ((dt * TAU) / (1.9 + m.s * 0.019)) * (0.62 + 0.75 * smoothstep(-0.12, 0.25, rise)) * (rush + m.flinch)) % TAU;
        const d = vp.distanceTo(f), s = m.s * smoothstep(this.range, this.range * 0.9, d);
        m.p.copy(vp); m.f.copy(vz); m.seen = s > 0;
        this.at.push({ p: vp.clone(), f: vz.clone(), r: vx.clone(), s, d });
        if (s <= 0) continue;
        // They breathe out at the top of the climb, all at once.
        if (!this.manta && d < 2600 && time - m.blew > 24 && Math.abs(rise) < 0.03 && lifts < 0) { m.blew = time; this.life.foam.plume(vq.copy(vp).addScaledVector(vz, m.s * 0.34).addScaledVector(vy, m.s * 0.07), m.s * 0.16); }
        const near = !!this.swarm && d < 1600 && i < 12, sw = near ? this.swarm : this.far;
        if (sw && (near || j < 40)) this.life.put(sw, near ? i++ : j++, s, m.beat, m.ph / TAU, bend * 0.55, -lifts * 0.35);
      }
    }
    this.at.sort((a, b) => a.d - b.d);
    this.closest = this.at[0]?.d ?? 1e9;
    if (this.swarm) this.life.flush(this.swarm, i);
    if (this.far) this.life.flush(this.far, j);
  }
  bodies(cb: BodyCall) {
    for (const p of this.pods) for (const m of p.list) if (m.seen) cb(m.p, m.f, m.s * 0.36, m.s * (this.manta ? 0.12 : 0.085), (damage) => {
      // Something that size has been hit by lightning and birds. It minds, but it does not die of it.
      m.hp -= damage; m.flinch = Math.min(1, m.flinch + damage / 60 + 0.15); p.fear = Math.min(2, p.fear + 0.3 + damage / 200);
      return { name: this.name, size: m.s * 0.1, down: false };
    }, m);
  }
  each(cb: (p: THREE.Vector3) => void) {
    for (const t of this.at) cb(t.p);
  }
}

export class Jellies extends Species {
  readonly size = 400;
  readonly range = 1700;
  private list: { key: string; o: THREE.Vector3; e: THREE.Vector3; n: THREE.Vector3; h: number; s: number; ph: number; rate: number; p: THREE.Vector3 }[] = [];
  private swarm: Swarm;
  private far: Swarm;
  private tail: number;
  constructor(life: Life, rng: Rng, coat: Coat, salt: number) {
    super(life, 'jelly', rng.pick(['Mostly air. Entirely patient.', 'No brain, no plan, no predators. Draw your own conclusions.', 'Goes where the wind goes and takes the credit.', 'Harmless, if you do not hold hands.']), 'any', salt);
    this.voice = 0.05;
    this.tail = rng.range(2.2, 5);
    const mat = new THREE.ShaderMaterial({
      vertexShader: JELLY_VERT, fragmentShader: JELLY_FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        ...life.body.lit, ...life.world.pipe.depthUniforms, uTime: life.time, uTail: { value: this.tail }, uDome: { value: rng.range(0.55, 1.15) }, uGlow: { value: rng.range(0.22, 0.5) },
        uTint: { value: new THREE.Color(...mixRgb([0.85, 0.88, 0.92], coat.glow, 0.4)) }, uTint2: { value: new THREE.Color(...mixRgb(coat.glow, [0.9, 0.9, 0.95], 0.4)) },
      },
    });
    life.trash.push(mat);
    this.swarm = life.swarm(jellyGeometry(rng, false), mat, 40, null, true);
    this.far = life.swarm(jellyGeometry(rng, true), mat, 110, null, true);
  }
  protected spawn(c: Cell, rng: Rng) {
    if (!rng.chance(0.4) || this.life.nearCity(c.dir)) return;
    const [e, n] = tangents(c.dir), R = this.life.R;
    const count = rng.int(4, 12);
    const giant = rng.chance(0.3);
    for (let i = 0; i < count; i++) {
      const o = c.dir.clone().multiplyScalar(R).addScaledVector(e, rng.gauss() * 62).addScaledVector(n, rng.gauss() * 62).normalize();
      const s = giant && i === 0 ? rng.range(9, 15) : rng.range(1.4, 4.6);
      const h = Math.max(0, this.life.height(o)) + s * this.tail * 0.8 + 3 + Math.pow(rng.next(), 1.6) * 50;
      this.list.push({ key: c.key, o, e, n, h, s, ph: rng.next(), rate: rng.range(0.8, 1.25) / Math.pow(s / 3, 0.45), p: new THREE.Vector3() });
    }
  }
  protected drop(key: string) {
    this.list = this.list.filter((p) => p.key !== key);
  }
  private hung = -1;
  update(_dt: number, time: number, f: THREE.Vector3) {
    // They drift a hand's breadth a second; the trailing and the pulsing are the card's business.
    if (this.closest > 40 && this.hung === this.life.anchors && (this.life.frame + this.salt) % (this.closest > 120 ? 4 : 2)) return;
    this.hung = this.life.anchors; let i = 0, m = 0;
    this.closest = 1e9;
    const R = this.life.R;
    for (const j of this.list) {
      const t = time * 0.05 + j.ph * 60;
      vp.copy(j.o).multiplyScalar(R + j.h + Math.sin(t * 2.3) * 2.2).addScaledVector(j.e, Math.sin(t) * 13).addScaledVector(j.n, Math.cos(t * 0.8) * 13);
      j.p.copy(vp);
      const d = vp.distanceTo(f), k = smoothstep(this.range, this.range * 0.8, d), near = d < 230 && i < 40;
      if (k <= 0 || (!near && m >= 110)) continue;
      vy.copy(j.o).addScaledVector(j.e, Math.cos(t) * 0.16).addScaledVector(j.n, -Math.sin(t * 0.8) * 0.16).normalize();
      vz.copy(j.n);
      vx.copy(vy).cross(vz).normalize();
      vz.copy(vx).cross(vy);
      this.life.put(near ? this.swarm : this.far, near ? i++ : m++, j.s * k, j.ph, j.rate, 0, 0);
    }
    this.life.flush(this.swarm, i);
    this.life.flush(this.far, m);
  }
  bodies(cb: BodyCall) { for (const j of this.list) if (j.p.lengthSq() > 1) cb(j.p, null, 0, Math.min(2.4, j.s * 0.42), (damage) => { const down = damage > j.s * 12; if (down) this.list = this.list.filter((q) => q !== j); return { name: this.name, size: j.s * 0.3, down }; }, j); }
  each(cb: (p: THREE.Vector3) => void) {
    for (const j of this.list) cb(j.p);
  }
}

