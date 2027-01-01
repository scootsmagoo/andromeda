import * as THREE from 'three';
import { DEPTH_GLSL } from '../shaders/common';
import type { World } from '../world';

/**
 * The end of the star, and what is there afterwards. Three pictures, each worked out along the line of sight and none of them marched through: the ball it goes up in, the
 * wall that comes after whoever is running from it, and the cloud that is left. Kilometres in the shaders.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Drawn over everything there is to see, on the inside of a ball round the eye. `uBase` turns a direction in system axes to the axes the picture is made in. */
class Sheet {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>; readonly base = { value: new THREE.Matrix3() };
  constructor(world: World, frag: string, uniforms: Record<string, THREE.IUniform>, order: number) {
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 16, 10), new THREE.ShaderMaterial({ uniforms: { ...world.pipe.depthUniforms, uVol: { value: world.tex.volume }, uBase: this.base, ...uniforms }, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'uniform mat3 uBase; varying vec3 vD, vE; void main() { vE = mat3(modelViewMatrix) * position; vD = uBase * position; gl_Position = projectionMatrix * vec4(vE, 1.0); }',
      fragmentShader: `precision highp sampler3D; uniform sampler3D uVol; uniform vec2 uRes; varying vec3 vD, vE;\n${DEPTH_GLSL}\n/** Kilometres to whatever solid there is that way. */ float solid() { return viewDepth(gl_FragCoord.xy / uRes) * length(vE) / max(-vE.z, 1e-3) * 0.001; }\n${frag}` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false; world.fx.add(this.mesh);
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

const BALL = /* glsl */ `
uniform vec3 uC; uniform float uR, uHot, uDark, uTime, uSpark, uDisc;
void main() {
  vec3 rd = normalize(vD); float along = dot(uC, rd), CC = dot(uC, uC), b2 = max(CC - along * along, 0.0), b = sqrt(b2), D = solid(); vec3 col = vec3(0.0); float al = uDark;
  if (uR > 0.0 && along > 0.0) {
    if (b < uR) {
      float t = along - sqrt(max(uR * uR - b2, 0.0)); if (t < D) { vec3 e = (rd * t - uC) / uR; float mu = clamp(-dot(e, rd), 0.0, 1.0);
        vec3 w = vec3(textureLod(uVol, e * 0.7 + uTime * 0.02, 0.0).ba, 0.5) - 0.5; float n = textureLod(uVol, e * 1.15 - e * uR * 0.012 + w * 0.5, 0.0).r, m = textureLod(uVol, e * 3.4 - e * uR * 0.03 + w * 0.9, 0.0).g, f = textureLod(uVol, e * 11.0 + w * 1.5 - e * uR * 0.05, 0.0).g, vein = 1.0 - abs(textureLod(uVol, e * 1.8 + w * 0.8, 0.0).a * 2.0 - 1.0), k = clamp((n * 0.6 + m * 0.45 + f * 0.25 - 0.42) * 2.3, 0.0, 1.0);
        // White hot to begin with, and then it tears, and what is under it is redder.
        float hot = clamp(k * 0.75 + uHot * 1.15 - 0.72 + pow(vein, 5.0) * 0.35, 0.0, 1.3); col = mix(vec3(0.5, 0.03, 0.01), vec3(1.0, 0.24, 0.035) * 1.9, smoothstep(0.02, 0.4, hot)); col = mix(col, vec3(1.0, 0.55, 0.16) * 4.2, smoothstep(0.35, 0.72, hot)); col = mix(col, vec3(1.0, 0.9, 0.78) * 11.0, smoothstep(0.7, 1.2, hot)); col *= 0.35 + 0.65 * mu; col += vec3(1.0, 0.42, 0.12) * pow(1.0 - mu, 2.5) * 4.5; al = 1.0; } }
    float h = max(b / uR - 1.0, 0.0), see = smoothstep(-uR, uR, D - along); vec3 e = rd * along - uC; e /= max(length(e), 1e-3); float ray = textureLod(uVol, e * 6.3, 0.0).b, ray2 = textureLod(uVol, e * 19.0, 0.0).a, far = textureLod(uVol, e * 2.1 + 0.3, 0.0).b, reach = 0.5 + 2.6 * far * far;
    col += (vec3(1.0, 0.5, 0.2) * exp(-h * 5.0) * 3.0 + vec3(1.0, 0.3, 0.09) * exp(-h * 1.5) * 0.75 + vec3(1.0, 0.34, 0.1) * exp(-h / reach * 1.5) * pow(clamp(ray * 0.75 + ray2 * 0.5 - 0.1, 0.0, 1.0), 4.0) * 5.0) * uHot * see * step(uR, b);
    // The first ring, thin and quick, flat as a plate.
    if (uDisc > 0.0 && abs(rd.y) > 1e-4) { float t = uC.y / rd.y; if (t > 0.0 && t < D) { float r = length((rd * t - uC).xz), w = (r - uDisc) / (0.12 * uDisc + 0.4); col += vec3(0.9, 0.85, 1.0) * (exp(-w * w * 6.0) * 2.4 + exp(-abs(w) * 1.6) * step(w, 0.0) * 0.5) * (0.5 + ray) * smoothstep(120.0, 30.0, uDisc); } }
  }
  // All that is left of it, for a second.
  if (uSpark > 0.0 && along > 0.0 && along < D) { float a = b / along; col += vec3(0.8, 0.9, 1.0) * uSpark * (0.00018 / (a * a + 0.0000045) + 0.005 / (a + 0.005)); }
  gl_FragColor = vec4(min(max(col, vec3(0.0)), vec3(40.0)), clamp(al, 0.0, 1.0));
}`;

/** The wall: a great bowl of fire with the ship in it, open to the front. What can still be seen of the sky is the way out. */
const WALL = /* glsl */ `
uniform float uGap, uA, uRim, uFlow, uPower, uTime, uWhite; uniform vec2 uO;
float bowl(vec3 d, float gap, float a, out vec2 q, out float z) {
  float A = dot(d.xy, d.xy) / (2.0 * a), B = dot(uO, d.xy) / a - d.z, C = min(dot(uO, uO) / (2.0 * a) - gap, -0.02), s = sqrt(max(B * B - 4.0 * A * C, 0.0)), t = B > 0.0 ? -2.0 * C / max(B + s, 1e-5) : (s - B) / max(2.0 * A, 1e-7);
  t = min(t, 9000.0); q = uO + d.xy * t; z = d.z * t; return t;
}
void main() {
  vec3 d = normalize(vD); float D = solid(); vec3 col = vec3(0.0); float al = 0.0; vec2 q; float z;
  // Far off and further along, then the near one, which has holes in it.
  for (int i = 0; i < 2; i++) {
    float back = i == 0 ? 1.0 : 0.0, t = bowl(d, uGap + back * 3.0, uA * (1.0 + 0.7 * back), q, z), r = length(q); vec2 e = q / max(r, 1e-3); float lr = log(r + 1.2);
    // Streaming outward from the middle of it and along the sides.
    vec3 p = vec3(e * (0.55 + 0.2 * back), lr * 0.42 - uFlow * 0.055 + back * 0.37), p2 = vec3(e * 1.7, lr * 1.1 - uFlow * 0.12), p3 = vec3(e * 5.2, lr * 2.6 - uFlow * 0.3); vec3 near = vec3(q * 0.11, uFlow * 0.09);
    float mixN = smoothstep(0.6, 3.0, r), n = mix(textureLod(uVol, near, 0.0).r, textureLod(uVol, p, 0.0).r, mixN), m = mix(textureLod(uVol, near * 3.1, 0.0).g, textureLod(uVol, p2 + n * 0.25, 0.0).g, mixN), f = textureLod(uVol, p3 + m * 0.3, 0.0).g, k = n * 0.62 + m * 0.36 + f * 0.2;
    // Tongues of it reach out in front.
    float tongue = textureLod(uVol, vec3(e * 1.05, uTime * 0.05), 0.0).b, tip = textureLod(uVol, vec3(e * 3.4, uTime * 0.11 + 0.3), 0.0).a, rim = uRim * (0.35 + 1.5 * tongue * tongue * 1.6 + 0.35 * tip) * (1.0 + 0.4 * back), edge = smoothstep(rim, rim * 0.45, z), body = smoothstep(0.30 + 0.32 * (1.0 - edge) - 0.2 * back, 0.62 + 0.2 * (1.0 - edge), k) * edge; body = max(body, smoothstep(6.0, 0.0, t) * 0.7);
    float hot = clamp(edge * (0.25 + 0.9 * smoothstep(0.35, 0.85, k)) + 0.5 * exp(-t * 0.09) + 0.25 * back, 0.0, 1.6), lip = smoothstep(0.02, 0.3, edge) * smoothstep(0.75, 0.25, edge);
    vec3 c = mix(vec3(0.75, 0.06, 0.02), vec3(1.0, 0.3, 0.06) * 1.5, smoothstep(0.1, 0.55, hot)); c = mix(c, vec3(1.0, 0.68, 0.34) * 2.8, smoothstep(0.5, 0.95, hot)); c = mix(c, vec3(1.0, 0.94, 0.88) * 6.0, smoothstep(0.92, 1.5, hot)); c += vec3(0.45, 0.6, 1.0) * lip * (0.3 + m) * 0.9;
    float see = smoothstep(0.0, 0.4, D - t), a = body * see * mix(0.94, 0.86, back); col = mix(col, c * uPower, a); al = al + a * (1.0 - al); if (i == 1) col += vec3(1.0, 0.5, 0.2) * edge * see * 0.1 * uPower;
  }
  // The whole of what is ahead catches the light.
  col += vec3(1.0, 0.45, 0.2) * uPower * (0.035 + 0.12 * exp(-uGap * 0.3)) * smoothstep(1.0, -0.4, d.z); col += vec3(1.0, 0.93, 0.85) * uWhite * 6.0; al = max(al, min(uWhite * 1.4, 1.0));
  gl_FragColor = vec4(min(max(col, vec3(0.0)), vec3(30.0)), clamp(al, 0.0, 1.0));
}`;

/** The young cloud: eight veils, one inside another, each a skin of threads. Close to the middle a haze that shines by itself, and in the middle of that, the heart. */
const CLOUD = (n: number) => /* glsl */ `
uniform vec3 uC; uniform float uGrown, uTime, uBeat, uPower;
float thread(float n) { return 1.0 - abs(n * 2.0 - 1.0); }
void main() {
  vec3 rd = normalize(vD); float along = dot(uC, rd), CC = dot(uC, uC), b2 = max(CC - along * along, 0.0), D = solid(), b = sqrt(b2); vec3 col = vec3(0.0); float al = 0.0;
  for (int i = 0; i < ${n}; i++) {
    float u = (float(i) + 0.5) / ${n.toFixed(1)}, R = mix(15.0, 74.0, u) * uGrown; vec3 off = vec3(u * 3.7, u * 1.9, u * 5.3); if (b > R * 1.25) continue;
    for (int s = 0; s < 2; s++) {
      // Not quite round: the way in is guessed, then put right by the bulge that is found there.
      float r = R, t = 0.0, bump = 0.0; vec3 e = rd; bool miss = false;
      for (int j = 0; j < 2; j++) { float h2 = r * r - b2; if (h2 <= 0.0) { h2 = 0.0; if (j == 1) miss = true; } t = along + (s == 0 ? -1.0 : 1.0) * sqrt(h2); e = normalize(rd * t - uC); bump = textureLod(uVol, e * 0.36 + off, 0.0).b - 0.5; r = R * (1.0 + bump * 0.62); }
      if (miss || t < 0.4 || t > D) continue;
      float mu = abs(dot(e, rd)); vec3 w = vec3(textureLod(uVol, e * 0.8 + off.yzx, 0.0).ba, bump) - vec3(0.5, 0.5, 0.0); float n1 = thread(textureLod(uVol, e * 0.95 + w * 0.42 + off, 0.0).a), n2 = thread(textureLod(uVol, e * 2.5 + w * 0.8 + off.zxy, 0.0).b), n3 = textureLod(uVol, e * 7.5 + w * 1.4, 0.0).g;
      float f = pow(max(n1, 0.0), 11.0) * 0.5 + pow(max(n2, 0.0), 13.0) * 0.42 * smoothstep(0.4, 0.85, n1), veil = smoothstep(0.45, 0.95, n1) * 0.035; f *= 0.45 + 1.1 * smoothstep(0.3, 0.75, n3); f = (f + veil) / (0.34 + mu * 0.9) * smoothstep(0.4, 5.0, t);
      vec3 c = mix(vec3(0.12, 0.38, 1.0), vec3(0.03, 0.72, 0.6), smoothstep(0.05, 0.4, u)); c = mix(c, vec3(1.0, 0.27, 0.05), smoothstep(0.35, 0.72, u + bump * 0.7)); c = mix(c, vec3(0.9, 0.04, 0.09), smoothstep(0.72, 1.0, u + bump * 0.5)); c = mix(c, vec3(1.0, 0.7, 0.42), smoothstep(0.7, 1.6, f));
      col += c * f * (1.05 - 0.45 * u); al += f * 0.05;
    }
  }
  // Round the heart: rings and a haze, blue, and beating.
  float see = smoothstep(-6.0, 3.0, D - along) * (along > 0.0 ? 1.0 : 0.0), h = b / max(uGrown, 0.2); vec3 e = rd * along - uC; e /= max(length(e), 1e-3); float n = textureLod(uVol, e * 0.7 + uTime * 0.004, 0.0).b, m = textureLod(uVol, e * 1.9 - vec3(uTime * 0.01), 0.0).r;
  col += vec3(0.35, 0.55, 1.0) * see * (exp(-h * 0.16) * (0.32 + 0.6 * n) * (0.35 + 0.9 * m) + 0.3 * exp(-pow((h - 5.4 - n * 2.0) * 1.1, 2.0)) * m);
  float a = b / max(along, 0.05), g = along > 0.0 ? 1.0 : 0.0; col += vec3(0.8, 0.9, 1.0) * see * g * (1.0 + uBeat * 1.4) * (0.7 / (1.0 + h * h * 9.0) + 0.0045 / (a + 0.003) + 0.00045 / (a * a + 0.000011));
  gl_FragColor = vec4(min(max(col * uPower, vec3(0.0)), vec3(30.0)), clamp(al * uPower, 0.0, 0.6));
}`;

export class Burst {
  readonly ball: Sheet; readonly wall: Sheet; readonly cloud: Sheet; private inv = new THREE.Matrix3(); private m4 = new THREE.Matrix4();
  readonly b = { uC: { value: V() }, uR: { value: 0 }, uHot: { value: 1 }, uDark: { value: 0 }, uTime: { value: 0 }, uSpark: { value: 0 }, uDisc: { value: 0 } };
  readonly w = { uGap: { value: 7 }, uA: { value: 5 }, uRim: { value: 30 }, uFlow: { value: 0 }, uPower: { value: 1 }, uTime: { value: 0 }, uWhite: { value: 0 }, uO: { value: new THREE.Vector2() } };
  readonly n = { uC: this.b.uC, uGrown: { value: 1 }, uTime: this.b.uTime, uBeat: { value: 0 }, uPower: { value: 1 } };
  constructor(world: World, quat: THREE.Quaternion) {
    const low = world.tier === 'least' ? 4 : world.tier === 'low' ? 5 : world.tier === 'medium' ? 7 : 9; this.ball = new Sheet(world, BALL, this.b, 8); this.wall = new Sheet(world, WALL, this.w, 0); this.cloud = new Sheet(world, CLOUD(low), this.n, -2);
    this.inv.setFromMatrix4(this.m4.makeRotationFromQuaternion(quat.clone().invert())); this.ball.base.value.copy(this.inv); this.cloud.base.value.copy(this.inv);
  }
  /** Which way is out, star axes: `u` and `v` across it. */
  course(axis: V3, u: V3, v: V3) { const m = this.wall.base.value; m.set(u.x, u.y, u.z, v.x, v.y, v.z, axis.x, axis.y, axis.z).multiply(this.inv); }
  /** `eye`: the camera, star axes, metres from the middle. */
  update(time: number, eye: V3) { this.b.uC.value.copy(eye).multiplyScalar(-0.001); this.b.uTime.value = this.w.uTime.value = time % 3600; }
  dispose() { for (const s of [this.ball, this.wall, this.cloud]) s.dispose(); }
}
