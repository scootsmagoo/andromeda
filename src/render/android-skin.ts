import * as THREE from 'three';
import type { Body } from './android-body';
import { FIGURE_PARS } from './capital/shopwear';
import { patchLit } from './lit';
import { nearDepth } from './sidearms';
import type { World } from './world';

/** Middle of the right eyeball in a body standing straight, and how big it is. As in android_parts.py. */
export const EYE = new THREE.Vector3(0.0335, 1.63, -0.0695), EYE_R = 0.0205;

const PARS = /* glsl */ `
  varying vec3 vBP; varying vec3 vBN; varying vec2 vAt; varying float vKind;
  uniform sampler2D uShape, uPaint, uStuff, uDetail; uniform float uFill, uGain, uJet, uDusty, uSpan; uniform vec3 uDust; uniform vec4 uEye; uniform vec2 uLids; uniform vec3 uBounce; uniform vec4 uCoat, uScarf; ${FIGURE_PARS}
  int gK; float gRough, gMetal, gH, gAo, gLid; vec3 gLight, gTilt;
  // Bends the normal by a height in metres, whatever the surface is doing.
  vec3 raise(vec3 n, float h) {
    vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), a = cross(py, n), b = cross(n, px);
    float d = dot(px, a);
    vec3 g = sign(d) * (dFdx(h) * a + dFdy(h) * b);
    float l = length(g);
    return normalize(n - g / max(max(l / 0.8, abs(d)), 1e-20));
  }
  // The frame the maps were read in: along the grain of uv, square to the smooth normal.
  vec3 carve(vec3 n) {
    vec3 p0 = dFdx(-vViewPosition), p1 = dFdy(-vViewPosition), a = cross(p1, n), b = cross(n, p0); vec2 s0 = dFdx(vAt), s1 = dFdy(vAt);
    vec3 t = a * s0.x + b * s1.x, v = a * s0.y + b * s1.y;
    if (dot(t, t) < 1e-30) return n;
    t = normalize(t - n * dot(t, n)); vec3 w = cross(n, t); w *= dot(w, v) < 0.0 ? -1.0 : 1.0;
    return normalize(t * gTilt.x + w * gTilt.y + n * gTilt.z);
  }`;

const COLOR = /* glsl */ `
  {
    gK = int(vKind + 0.5);
    vec3 shape = texture2D(uShape, vAt).rgb, stuff = texture2D(uStuff, vAt).rgb, c = texture2D(uPaint, vAt).rgb;
    gTilt = vec3(shape.xy * 2.0 - 1.0, 0.0); gTilt.z = sqrt(max(0.02, 1.0 - dot(gTilt.xy, gTilt.xy)));
    gRough = stuff.r; gMetal = stuff.g; gAo = shape.b; gLight = vec3(0.0); gH = 0.0; gLid = 1.0;
    // Metres on the surface, for weaves too fine for the maps, and how many a pixel spans.
    vec2 m = vAt * uSpan; float px = length(fwidth(vBP)) + 1e-6;
    vec4 fine = texture2D(uDetail, m * 7.0), grit = texture2D(uDetail, m * 23.0); float close = 1.0 - smoothstep(0.0003, 0.0012, px);
    if (gK == 0 || gK == 2) {
      // Glaze is never quite even.
      gRough += (grit.r - 0.5) * 0.12 * close + (fine.r - 0.5) * 0.08; gH = grit.a * 0.00006 * close * (1.0 - gMetal);
      gLight = c * stuff.b * 5.0;
      if (stuff.b > 0.02) c *= 0.4;
      // Painted over by somebody who was paid to: the joints keep their own colour.
      else if (uHull.a > 0.5) { float l = clamp(dot(c, vec3(0.3, 0.6, 0.1)) * 1.9, 0.12, 1.15), on = gK == 0 ? 1.0 : 0.0; vec3 pc = mix(uHull.rgb, uHullB.rgb, figure(vBP, uHullB.a, uHullB.a > 2.5 && uHullB.a < 3.5 ? 22.0 : 11.0, px)); c = mix(c, pc * l, on); gMetal = mix(gMetal, uHullK.x, on); gRough = mix(gRough, clamp(1.02 - uHullK.y + (grit.r - 0.5) * 0.06, 0.05, 1.0), on); }
    } else if (gK == 1) {
      // Basket weave over rubber.
      vec2 q = m * 1500.0; float f = 1.0 - smoothstep(0.0006, 0.0018, px), over = step(0.0, sin(q.x * 0.5) * sin(q.y * 0.5)), wv = mix(abs(sin(q.x)), abs(sin(q.y)), over);
      c *= 1.0 + (0.7 * wv - 0.4) * f; gH = 0.00016 * wv * f;
    } else if (gK == 4) {
      float l = dot(c, vec3(0.3, 0.6, 0.1)) / 0.150; c = mix(c, mix(uCoat.rgb, uCoatB.rgb, figure(vBP, uCoatB.a, uCoatB.a < 1.5 ? 42.0 : uCoatB.a < 3.5 ? 26.0 : 15.0, px)) * l, uCoat.a * step(0.02, stuff.b));
      float tw = sin((m.x + m.y) * 3300.0), f = 1.0 - smoothstep(0.0004, 0.0013, px);
      c *= 1.0 + 0.17 * tw * f + 0.25 * (fine.r - 0.5); gH = 0.00007 * tw * f + 0.00025 * fine.r;
    } else if (gK == 5) {
      c *= 1.0 + 0.3 * (fine.r - 0.5); gH = 0.0002 * grit.r * close;
    } else if (gK == 6) {
      float l = dot(c, vec3(0.3, 0.6, 0.1)) / 0.215; c = mix(c, mix(uScarf.rgb, uScarfB.rgb, figure(vBP.yxz * vec3(1.0, 1.0, -1.0), uScarfB.a, 34.0, px)) * l, uScarf.a * step(0.02, stuff.b));
      float f = 1.0 - smoothstep(0.0005, 0.0017, px), kn = sin(m.x * 2100.0) * sin(m.y * 2100.0);
      c *= 1.0 + 0.26 * kn * f + 0.3 * (fine.r - 0.5); gH = 0.00012 * kn * f + 0.0003 * fine.r;
    } else if (gK == 7) {
      gLight = mix(vec3(0.05, 0.012, 0.004), vec3(2.6, 3.2, 5.0), uJet) * (0.12 + uJet * 3.0) * stuff.b;
    } else if (gK == 3) {
      // An eye is a lens: dark glass, and an iris some way down it.
      vec3 e = vec3(vBP.x < 0.0 ? -${EYE.x.toFixed(4)} : ${EYE.x.toFixed(4)}, ${EYE.y.toFixed(4)}, ${EYE.z.toFixed(4)}), d = normalize(vBP - e), g = normalize(vec3(uEye.x, uEye.y, -1.0));
      vec3 gx = normalize(cross(g, vec3(0.0, 1.0, 0.0))), gy = cross(gx, g); vec2 q = vec2(dot(d, gx), dot(d, gy)); float r = length(q), an = atan(q.y, q.x), w = fwidth(r) + 0.004;
      float iris = smoothstep(0.68 + w, 0.68 - w, r) * step(0.0, dot(d, g)), pr = 0.25 * uEye.z, pupil = smoothstep(pr + w, pr - w, r);
      float rays = 0.72 + 0.28 * sin(an * 26.0 + 5.0 * sin(an * 5.0)) * smoothstep(0.02, 0.006, w), t = (r - pr) / (0.68 - pr);
      vec3 hue = mix(vec3(1.0, 0.62, 0.26), vec3(0.86, 0.24, 0.05), smoothstep(0.1, 0.95, t));
      c = vec3(0.012); gRough = 0.05; gMetal = 0.0;
      gLight = hue * iris * (1.0 - pupil) * rays * 1.7 * (1.0 - 0.75 * smoothstep(0.80, 1.0, t)) * (0.55 + 0.7 * exp(-t * 3.0)) * uEye.w;
      gLight += vec3(0.9, 0.36, 0.12) * 0.12 * uEye.w * smoothstep(0.92, 0.68, r) * (1.0 - iris);
      // A painted-in window, so that there is always somebody home.
      vec2 k = q - vec2(-0.20, 0.23) - g.xy * 0.2; gLight += vec3(1.0, 0.93, 0.84) * uEye.w * 1.25 * smoothstep(0.105 + w, 0.105 - w, length(k * vec2(1.0, 1.15)));
      gAo = max(gAo, 0.55); gTilt = vec3(0.0, 0.0, 1.0);
      // The upper lid shades the top of the ball.
      gLight *= 0.45 + 0.55 * smoothstep(uLids.x + 0.02, uLids.x - 0.32, atan(d.y, -d.z));
    }
    float dust = uDusty * smoothstep(0.66, 0.0, vBP.y + (fine.r - 0.5) * 0.35) * (0.25 + 0.75 * smoothstep(0.30, 0.70, grit.r * 0.5 + fine.r * 0.6 + 0.25 * vBN.y + 0.35 * (1.0 - gAo))) * (gK == 3 || gK == 7 ? 0.0 : 1.0);
    c = mix(c, uDust, dust * 0.6); gRough = mix(gRough, 0.95, dust); gMetal *= 1.0 - dust;
    c *= mix(gAo, 1.0, 0.14);
    diffuseColor.rgb = c;
  }`;

const EMIT = /* glsl */ `
  {
    vec3 V = normalize(vViewPosition), up = normalize(-vViewPosition - uPC);
    totalEmissiveRadiance += gLight * uGain;
    // Enough of a lift on the dark side that the player is never lost at night, and light off the ground.
    vec3 body = diffuseColor.rgb;
    totalEmissiveRadiance += body * (uFill * (0.75 + 0.25 * normal.y) + uBounce);
    totalEmissiveRadiance += body * sunAt(-vViewPosition) * max(dot(up, uSunV), 0.0) * 0.055 * (0.5 - 0.5 * dot(normal, up)) * gAo;
    // What the eyes shine on: their own rims, the lids and the face about them.
    if (gK != 3 && vBP.z < -0.03 && vBP.y > 1.56) { vec3 d = vec3(abs(vBP.x) - ${EYE.x.toFixed(4)}, vBP.y - ${EYE.y.toFixed(4)}, vBP.z + 0.095); totalEmissiveRadiance += (body + 0.012) * vec3(1.0, 0.5, 0.2) * uGain * uEye.w * uLids.y * 0.00042 / (0.00028 + dot(d, d)); }
    float rim = 1.0 - saturate(dot(normal, V));
    if (gK == 3) {
      vec3 r = reflect(-V, normal); float fr = 0.05 + 0.95 * pow(rim, 5.0), h = dot(r, up);
      totalEmissiveRadiance += skyAt(-vViewPosition, up) * 0.32 * mix(0.22, 1.0 + 0.9 * exp(-abs(h) * 7.0), smoothstep(-0.03, 0.03, h)) * (fr + 0.02);
    }
    if (gK == 4 || gK == 6) totalEmissiveRadiance += body * skyAt(-vViewPosition, normal) * 0.3 * rim * rim * rim;
    // Jet light on the backs of the legs.
    if (uJet > 0.01) { vec3 d = vec3(abs(vBP.x) - 0.108, vBP.y - 0.9, vBP.z - 0.19); totalEmissiveRadiance += body * vec3(0.7, 0.85, 1.3) * uJet * uGain * 0.16 / (0.03 + dot(d, d)) * max(0.0, dot(normalize(vBN), normalize(-d)) * 0.8 + 0.2); }
  }`;

/** Paint for the modelled body. `near`: for hands seen from inside, which must not sink into walls. */
export function bodySkin(world: World, u: Record<string, THREE.IUniform>, body: Body, near = false) {
  const mat = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 }), world.self, {
    key: near ? 'android-body-near' : 'android-body',
    uniforms: { ...u, uShape: { value: body.shape }, uPaint: { value: body.paint }, uStuff: { value: body.stuff }, uDetail: { value: world.tex.detail }, uSpan: { value: body.span } },
    vertPars: 'attribute float aKind; varying vec3 vBP; varying vec3 vBN; varying vec2 vAt; varying float vKind;',
    vertBegin: 'vBP = position; vBN = normal; vAt = uv; vKind = aKind;',
    fragPars: PARS, color: COLOR,
    rough: 'roughnessFactor = clamp(gRough, 0.04, 1.0);',
    normal: 'metalnessFactor = gMetal; normal = raise(carve(normal), gH);',
    emissive: EMIT,
  });
  return near ? nearDepth(mat) : mat;
}

/** Bones the modelled body has beyond the old set: lids (right upper, right lower, left the same), then per hand four fingers and a thumb of three joints. */
export const LID = 27, DIG = [31, 46] as const;
const JOINT: readonly (readonly [y: number, z: number, l0: number, l1: number])[] = [[-0.086, -0.0315, 0.041, 0.025], [-0.09, -0.0105, 0.045, 0.028], [-0.086, 0.0105, 0.042, 0.026], [-0.078, 0.03, 0.033, 0.02]];
const THUMB = [-0.25, -0.84, -0.48] as const, THUMB_AT = [-0.006, -0.026, -0.028] as const, THUMB_L = [0.042, 0.032] as const;
/** Hangs the extra bones on a skeleton whose first 27 are the old ones. */
export function extraBones(b: THREE.Bone[], head: THREE.Bone, headAt: THREE.Vector3, hands: readonly [THREE.Bone, THREE.Bone]) {
  const make = (i: number, parent: THREE.Bone, x: number, y: number, z: number) => { const o = b[i] = new THREE.Bone(); o.position.set(x, y, z); parent.add(o); return o; };
  for (const [k, s] of [[0, 1], [1, -1]] as const) {
    for (let j = 0; j < 2; j++) make(LID + k * 2 + j, head, s * EYE.x, EYE.y - headAt.y, EYE.z - headAt.z);
    let i: number = DIG[k];
    for (const [y, z, l0, l1] of JOINT) { const a = make(i++, hands[k], 0, y, z), c = make(i++, a, 0, -l0, 0); make(i++, c, 0, -l1, 0); }
    const n = Math.hypot(...THUMB), at = (l: number) => [(s * THUMB[0] * l) / n, (THUMB[1] * l) / n, (THUMB[2] * l) / n] as const;
    const a = make(i++, hands[k], s * THUMB_AT[0], THUMB_AT[1], THUMB_AT[2]), c = make(i++, a, ...at(THUMB_L[0]));
    make(i, c, ...at(THUMB_L[1]));
  }
}

const Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0), ax = new THREE.Vector3(), q = new THREE.Quaternion();
/** Fingers from the old pair of joints: each closes a little after its neighbour, and an open hand spreads. `fidget` is a clock. */
export function digits(b: THREE.Bone[], fing: readonly [number, number], fidget = 0) {
  for (let k = 0; k < 2; k++) {
    const s = k ? -1 : 1, f = b[fing[k]!]!.quaternion, t = b[fing[k]! + 1]!.quaternion, c0 = 2 * Math.atan2(-s * f.z, f.w), c1 = 2 * Math.atan2(-s * t.z, t.w), open = Math.max(0, 1 - c0 * 1.1);
    let i: number = DIG[k]!;
    for (let j = 0; j < 4; j++) {
      const lag = open * (0.05 * j + 0.05 * Math.sin(fidget * (0.7 + 0.13 * j) + j * 1.9 + k * 2));
      b[i++]!.quaternion.setFromAxisAngle(Z, -s * (c0 * (0.92 + 0.05 * j) + lag)).multiply(q.setFromAxisAngle(X, (j - 1.4) * -0.075 * open));
      b[i++]!.quaternion.setFromAxisAngle(Z, -s * (c1 + lag * 1.2 + 0.08));
      b[i++]!.quaternion.setFromAxisAngle(Z, -s * (c1 * 0.62 + lag + 0.05));
    }
    ax.set(0, s * 0.496, -s * 0.868);
    b[i++]!.quaternion.setFromAxisAngle(ax, 0.1 + 0.32 * c0);
    b[i++]!.quaternion.setFromAxisAngle(ax, 0.12 + 0.42 * c1);
    b[i]!.quaternion.setFromAxisAngle(ax, 0.1 + 0.5 * c1);
  }
}
