import * as THREE from 'three';
import type { Rgb } from '../core/math';
import type { Rng } from '../core/rng';
import type { Beast, Heritage } from './life-body';
import type { Coat } from './life-core';
import { SKIN_GLOW, rot2 } from './life-skin';
import { patchLit, type LitUniforms } from './lit';

// How a beast moves and what it wears. One program serves every ground animal on every world.
// Feet are placed by the gait and the legs solved to reach them, so nothing skates.

const RIG = /* glsl */ `
  attribute vec4 aRig, aBit, aPose, aMood, aSlope;
  uniform vec4 uHip[8], uKnee[8], uAnk[8], uFoot[8], uNeck[4], uGraze, uGait, uMove; uniform float uTime;
  varying vec3 vOP, vON; varying vec4 vX; varying vec3 vY;
  ${rot2}
  // aPose: stride phase, stride length, head down, own number. aMood: head yaw, crouch, gallop, folded legs.
  // aSlope: ground rise to the right and ahead, head up, own shade.
  // uGait: lie depth, bounce, spine flex, front drop. uMove: step height, undulation, sideways, neck length.
  vec3 turn(vec3 a, vec3 b, vec3 v) { vec3 c = cross(a, b); float d = dot(a, b); return v * d + cross(c, v) + c * dot(c, v) / max(1.0 + d, 0.05); }
  vec3 trunkOf(vec3 p) {
    float ph = aPose.x * 6.28318, mv = min(1.0, aPose.y * 1.7), g = aMood.z * mv, w = mv - g;
    p.y -= uGait.w * aPose.z * smoothstep(-0.45, 0.55, p.z);
    p.y += g * uGait.z * (0.13 * sin(ph + 0.6) * p.z + 0.1 * cos(ph + 0.4) * (0.22 - p.z * p.z)) + g * uGait.y * 2.6 * sin(ph + 3.6);
    p.y += w * uGait.y * cos(ph * 2.0 + 0.7);
    p.x += w * uGait.y * 1.2 * sin(ph) + mv * uMove.y * sin(ph + p.z * 2.4) * (abs(p.z) + 0.08);
    p.y -= aMood.y * uGait.x;
    p.y += aSlope.y * p.z * 0.88 + aSlope.x * p.x * 0.5 - 0.05 * dot(aSlope.xy, aSlope.xy);
    return p;
  }
  void limb(int i, inout vec3 p, inout vec3 n, float t) {
    vec3 H = uHip[i].xyz, K = uKnee[i].xyz, A = uAnk[i].xyz, F = uFoot[i].xyz;
    float g = aMood.z, mv = min(1.0, aPose.y * 1.7), beta = mix(0.63, 0.36, g), sweep = aPose.y * beta;
    float f = fract(aPose.x + mix(uHip[i].w, uKnee[i].w, g)), z, lift = 0.0, curl;
    if (f < beta) { float q = f / beta; z = sweep * (0.5 - q); curl = 0.42 * smoothstep(0.66, 1.0, q) * mv; }
    else {
      float q = (f - beta) / (1.0 - beta), b = sin(3.14159 * q);
      z = sweep * (-0.5 + q * q * (3.0 - 2.0 * q)); lift = uMove.x * b * mv * (1.0 + 0.9 * g); curl = (0.42 * (1.0 - q) + b * uAnk[i].w) * mv;
    }
    vec3 T = F; T.z += z * (1.0 - uMove.z); T.x += z * uMove.z;
    // Leaping, or lying down: legs gather under the body.
    float k = aMood.w; T.y += lift + k * 0.24 * H.y; T.z += k * (H.z > 0.0 ? 0.12 : -0.3) * H.y; curl += k * uAnk[i].w * 0.6;
    float lie = smoothstep(0.45, 1.0, aMood.y); T.z += lie * (H.z > 0.0 ? 0.12 : 0.1) * H.y; T.x += lie * sign(H.x) * 0.05 * H.y; curl += lie * uAnk[i].w * 0.35;
    T.y += dot(aSlope.xy, T.xz);
    vec3 A2 = T; vec3 ra = A - F; ra.yz = rt(ra.yz, curl); A2 += ra;
    vec3 h2 = trunkOf(H), d = A2 - h2; float l1 = length(K - H), l2 = length(A - K), L = clamp(length(d), abs(l1 - l2) + 0.02, (l1 + l2) * 0.998);
    vec3 u = normalize(d); A2 = h2 + u * L;
    vec3 ha = A - H, pole = K - H - ha * dot(K - H, ha) / dot(ha, ha); pole -= u * dot(pole, u); pole = normalize(pole);
    float c = clamp((l1 * l1 + L * L - l2 * l2) / (2.0 * l1 * L), -1.0, 1.0);
    vec3 K2 = h2 + u * (l1 * c) + pole * (l1 * sqrt(max(0.0, 1.0 - c * c)));
    vec3 ta = (K - H) / l1, tb = (K2 - h2) / l1, sa = (A - K) / l2, sb = normalize(A2 - K2);
    float w1 = smoothstep(0.82, 1.18, t), w2 = smoothstep(1.86, 2.14, t), w3 = smoothstep(2.72, 2.9, t) * 0.65;
    vec3 q3 = p - A, m3 = n; q3.yz = rt(q3.yz, curl); m3.yz = rt(m3.yz, curl);
    vec3 sole = p - F; sole.y += dot(aSlope.xy, sole.xz);
    vec3 fa = F - A; fa.yz = rt(fa.yz, curl);
    q3 = mix(A2 + q3, A2 + fa + sole, w3);
    p = mix(mix(h2 + turn(ta, tb, p - H), K2 + turn(sa, sb, p - K), w1), q3, w2);
    n = mix(mix(turn(ta, tb, n), turn(sa, sb, n), w1), m3, w2);
  }
  void bend(inout vec3 p, inout vec3 n, vec3 c, float a) { p.yz = rt(p.yz - c.yz, a) + c.yz; n.yz = rt(n.yz, a); }
  void rig(inout vec3 p, inout vec3 n) {
    vOP = p; vON = n; vX = vec4(aBit.x, aBit.y, aRig.z, aBit.w); vY = vec3(aRig.y, aPose.w, aSlope.w);
    float me = aPose.w * 40.0, s = aBit.x, t = aBit.y;
    vec3 lp = p, ln = n;
    if (s > 0.0) {
      if (aBit.z > 0.0) {
        // A trunk: swings with the walk, reaches down to feed and curls back up to the mouth.
        float k = aBit.z, a = k * k * (0.35 * sin(uTime * 0.9 + me) + 0.2 * sin(uTime * 0.37 + me * 2.0) - 0.5 * aPose.z * (1.0 + sin(uTime * 0.6 + me)));
        bend(p, n, vec3(0.0, uNeck[3].y - 0.08, uNeck[3].z + 0.2), a * 0.6); p.x += k * k * 0.12 * sin(uTime * 0.7 + me * 3.0);
      }
      float g = aPose.z, id = sin(uTime * 0.31 + me) * 0.05 + sin(uTime * 0.83 + me * 2.3) * 0.025, up = aSlope.z;
      float nod = min(1.0, aPose.y * 1.7) * 0.045 * sin(aPose.x * 12.566 + 1.0), chew = g * 0.04 * sin(uTime * 5.0 + me);
      vec4 b = uGraze * g + vec4(id - up * 0.22 + nod, -id - up * 0.1, id - 0.05 * up, up * 0.12 - nod * 1.2 + chew);
      bend(p, n, uNeck[3].xyz, b.w * smoothstep(0.82, 0.97, s));
      bend(p, n, uNeck[2].xyz, b.z * smoothstep(0.48, 0.74, s));
      bend(p, n, uNeck[1].xyz, b.y * smoothstep(0.18, 0.44, s));
      bend(p, n, uNeck[0].xyz, b.x * smoothstep(0.0, 0.24, s));
      // Looking round is shared between the neck and the head.
      float yaw = (aMood.x + 0.16 * sin(uTime * 0.23 + me * 1.7) * (1.0 - g)) * (0.55 * smoothstep(0.0, 0.7, s) + 0.45 * smoothstep(0.75, 1.0, s));
      vec2 c = uNeck[0].xz; p.xz = rt(p.xz - c, -yaw) + c; n.xz = rt(n.xz, -yaw);
      lp = p; ln = n;
    } else if (t > 0.0) {
      float sw = sin(uTime * 1.3 + me - t * 2.6) * 0.5 + 0.5 * sin(uTime * 0.41 + me * 1.3), len = uMove.w;
      p.x += (sw * 0.2 + min(1.0, aPose.y * 1.7) * 0.22 * sin(aPose.x * 6.283 - t * 2.4)) * t * t * len;
      p.y += (0.05 * sin(uTime * 0.9 + me * 1.9 - t * 2.0) + aMood.z * 0.3) * t * t * len + aMood.y * uGait.x * t * 0.55;
    } else {
      // Breath.
      float br = sin(uTime * (1.5 + aMood.z * 4.0) + me) * 0.011 * (1.0 + aMood.z); p.x *= 1.0 + br; p.y += br * 0.3 * (p.y - uHip[0].y);
    }
    p = trunkOf(p);
    n.z -= n.y * (aSlope.y * 0.88); n.x -= n.y * aSlope.x * 0.5;
    if (aRig.z > 0.004) {
      limb(int(aRig.x + 0.5), lp, ln, aRig.y);
      p = mix(p, lp, aRig.z); n = mix(n, ln, aRig.z);
    }
    n = normalize(n);
  }`;

const PARS = /* glsl */ `
  uniform sampler2D uDetail; uniform vec3 uCA, uCB, uCC, uGlowC, uIris; uniform float uTime, uSize; uniform vec4 uPat, uKind, uHeadF, uHeadS, uTrim, uGaze;
  varying vec3 vOP, vON; varying vec4 vX; varying vec3 vY;
  vec4 skD(vec3 p, vec3 w) { return texture2D(uDetail, p.yz) * w.x + texture2D(uDetail, p.xz) * w.y + texture2D(uDetail, p.xy) * w.z; }
  vec4 sk1, sk2; float skEye, skGlow, skH, skRough, skSheen;
  vec3 bumpBy(vec3 n, float h) {
    vec3 p = -vViewPosition, dx = dFdx(p), dy = dFdy(p), r1 = cross(dy, n), r2 = cross(n, dx); float d = dot(dx, r1);
    vec3 g = sign(d) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(d) * n - g);
  }`;

const COLOR = /* glsl */ `
  {
    // uPat: family, scale, strength, seed. uKind: fur, scale, plate, gloss. uTrim: stockings, mask, tail tip, colour of display.
    vec3 sN = normalize(vON), sw = pow(abs(sN), vec3(4.0)); sw /= sw.x + sw.y + sw.z;
    float m = floor(vX.w + 0.5), leg = vX.z, S = uPat.w; vec3 P = vOP + vec3(0.0, S, S * 1.7);
    sk1 = skD(P * 1.7, sw); sk2 = skD(P * 8.0 + 0.31, sw); vec4 sk0 = skD(P * 0.42 + 0.7, sw);
    skEye = 0.0; skGlow = 0.0; skH = 0.0; skRough = 0.78; skSheen = 0.0;
    // How far up the body this is, wherever the legs end.
    float y0 = uHeadF.z, up = sN.y, along = vOP.z;
    float warp = (sk0.r - 0.5) * 0.5;
    float q = mix(along + 0.22 * vOP.y, vOP.y * 1.15, smoothstep(0.2, 0.7, leg));
    if (vX.x > 0.25) q = mix(q, vOP.y * 0.8 - along * 0.6, 0.8);
    float mark = 0.0, f = uPat.x;
    if (f < 0.5) mark = smoothstep(0.42, 0.66, sk0.r * 0.7 + sk1.r * 0.3) * 0.6;
    else if (f < 1.5) { float w = sin((q + warp * 0.55) * uPat.y * 11.0 + sin(vOP.y * 5.0 + S) * 0.7); mark = smoothstep(-0.1, 0.22, w + (sk1.r - 0.5) * 0.7); }
    else if (f < 2.5) { float a = skD(P * 0.36 * uPat.y, sw).a; mark = smoothstep(0.4, 0.3, a + (sk1.r - 0.5) * 0.2); }
    else if (f < 3.5) { float a = skD(P * 0.21 * uPat.y, sw).a; mark = smoothstep(0.56, 0.47, a + (sk1.r - 0.5) * 0.16); }
    else if (f < 4.5) { float w = along + warp * 0.9 + 0.3 * (vOP.y - y0); mark = smoothstep(0.02, 0.1, w - 0.12) + smoothstep(-0.2, -0.28, w); mark = uPat.y > 1.0 ? 1.0 - clamp(mark, 0.0, 1.0) : clamp(mark, 0.0, 1.0); }
    else { float a = skD(P * 0.3 * uPat.y, sw).a; mark = smoothstep(0.5, 0.42, a) * (1.0 - 0.75 * smoothstep(0.3, 0.2, a)); }
    mark *= uPat.z;
    vec3 base = uCA * (0.84 + 0.32 * vY.z), c = mix(base, uCB, mark);
    // Dark along the back, pale beneath: the oldest trick for not being noticed.
    float low = smoothstep(y0 + 0.05, y0 - 0.2, vOP.y) * (1.0 - leg);
    c = mix(c, uCC, clamp((1.0 - smoothstep(-0.7, 0.05, up + (sk1.r - 0.5) * 0.35)) * 0.85 + low * 0.35, 0.0, 0.9) * (1.0 - smoothstep(0.35, 0.8, leg)) * (1.0 - 0.6 * vX.x));
    c *= 1.0 - 0.33 * smoothstep(0.45, 1.0, up + (sk0.r - 0.5) * 0.5) * (1.0 - leg);
    vec3 dark = min(uCA, uCB) * 0.32 + 0.003;
    c = mix(c, uTrim.x > 0.0 ? dark : uCC, smoothstep(0.55, 0.22, vOP.y / y0 + (sk1.r - 0.5) * 0.28) * leg * abs(uTrim.x));
    c = mix(c, dark, smoothstep(0.62, 0.9, vX.y) * uTrim.z);
    c *= 1.0 - 0.4 * leg * smoothstep(0.1, -0.7, sN.x * sign(vOP.x)) * smoothstep(0.3 * y0, 0.8 * y0, vOP.y);
    // The face, in its own frame: x across, y out along the snout, z up.
    vec2 hp = vOP.yz - uHeadF.xy; float ct = uHeadS.z, st = uHeadS.w;
    vec3 h = vec3(abs(vOP.x), -hp.x * st + hp.y * ct, hp.x * ct + hp.y * st);
    float face = smoothstep(0.86, 0.97, vX.x), L = uHeadS.x, R = uHeadS.y;
    if (face > 0.0 && m < 0.5) {
      float fs = h.y / L;
      c = mix(c, uTrim.y > 0.0 ? dark : uCC * 0.9, face * smoothstep(0.55, 0.85, fs + (sk1.r - 0.5) * 0.15) * abs(uTrim.y));
      c = mix(c, mix(uGlowC, c, 0.5) * 0.5, face * uTrim.w * smoothstep(0.25, 0.4, fs) * smoothstep(0.85, 0.6, fs) * smoothstep(0.1, 0.5, up) * 0.8);
      float lip = -R * mix(0.42, 0.5, fs) + R * 0.1 * sin(fs * 6.0), jaw = smoothstep(0.12, 0.3, fs);
      float line = smoothstep(R * 0.055, R * 0.015, abs(h.z - lip)) * jaw * smoothstep(0.2, 0.6, abs(sN.x) + smoothstep(0.7, 1.0, fs));
      c *= 1.0 - 0.8 * line * uHeadF.w; skH -= line * 0.006 * uHeadF.w;
      vec2 nq = vec2(h.y - L * 0.93, (h.z + R * 0.12)) / R; float no = smoothstep(0.17, 0.08, length(nq * vec2(1.0, 1.5))) * step(R * 0.1, h.x);
      c *= 1.0 - 0.85 * no * uHeadF.w;
      c = mix(c, dark, 0.65 * smoothstep(0.86, 0.97, fs) * uHeadF.w);
    }
    // Coverings. Fine relief fades before it can shimmer.
    float px = fwidth(vOP.x) + fwidth(vOP.y) + fwidth(vOP.z), near = 1.0 - smoothstep(0.004, 0.016, px);
    vec3 fp = mix(vec3(P.x, P.y + P.z * 0.35, P.z * 0.13), vec3(P.x, P.y * 0.13, P.z), smoothstep(0.3, 0.7, leg)) * 11.0;
    float fur = skD(fp, sw).r, fur2 = skD(fp * 2.7 + 0.2, sw).r;
    float cell = skD(P * mix(2.3, 0.9, uKind.z), sw).a, scale = smoothstep(0.62, 0.3, cell);
    float tone = mix(0.62 + 0.42 * sk1.r + 0.34 * sk2.r, 0.42 + 0.62 * fur + 0.5 * fur2 + 0.16 * sk1.r, uKind.x);
    tone = mix(tone, (0.74 + 0.34 * scale) * (0.72 + 0.5 * sk1.r), max(uKind.y, uKind.z) * 0.8);
    c *= tone;
    skH += near * ((fur * 0.6 + fur2 * 0.4) * 0.012 * uKind.x + scale * 0.005 * uKind.y + scale * 0.011 * uKind.z + (sk2.r * 0.007 + sk1.r * 0.02) * (1.0 - uKind.x) * (1.0 - uKind.y * 0.5));
    // Folds where the limbs work.
    if (leg > 0.3 && uKind.x < 0.5) { float fo = abs(vY.x - 1.0) < 0.5 ? exp(-pow((vY.x - 1.0) * 7.0, 2.0)) : exp(-pow((vY.x - 2.0) * 7.0, 2.0)); float wr = sin(vOP.y * 170.0 + sk1.r * 8.0); c *= 1.0 - 0.25 * fo * smoothstep(0.2, 0.9, wr); skH -= near * 0.004 * fo * wr; }
    skRough = mix(mix(0.72, 0.55, max(uKind.y, uKind.z)), 0.35, uKind.w); skSheen = uKind.x;
    if (m > 0.5) {
      skSheen = 0.0; skH *= 0.25;
      if (m < 1.5) { float g = smoothstep(0.35, 0.75, sk2.r); c = mix(vec3(0.11, 0.09, 0.065), vec3(0.3, 0.255, 0.19), uGaze.w) * (0.55 + 0.5 * g + 0.3 * sk1.r); skRough = 0.42; }
      else if (m < 2.5) {
        vec3 ax = normalize(vec3(sign(vOP.x) * uGaze.x, uGaze.y, uGaze.z)), n = normalize(vON), side = normalize(cross(vec3(0.0, 1.0, 0.0), ax)), top = cross(ax, side);
        vec2 e = vec2(dot(n, side), dot(n, top)); float d = dot(n, ax), r = length(e);
        float ang = atan(e.y, e.x), t = uTime * 0.37 + vY.y * 40.0, lid = smoothstep(0.972, 0.985, sin(t) * 0.5 + 0.5 + 0.03 * sin(t * 5.3));
        vec3 iris = mix(uIris * 0.75, uIris * 0.18, smoothstep(0.45, 0.76, r)) * (0.65 + 0.35 * sin(ang * 37.0 + sin(ang * 5.0) * 3.0));
        float slit = uPupil;
        float pu = slit < 0.5 ? r / 0.42 : slit < 1.5 ? pow(pow(abs(e.x) / 0.56, 3.0) + pow(abs(e.y) / 0.24, 3.0), 0.333) : pow(pow(abs(e.x) / 0.15, 1.6) + pow(abs(e.y) / 0.62, 1.6), 0.62);
        vec3 k = mix(iris, vec3(0.012, 0.009, 0.007), smoothstep(0.74, 0.84, r)); k = mix(k, vec3(0.002), smoothstep(1.08, 0.94, pu)); k = d > 0.0 ? k : vec3(0.01);
        // Lids rest over the top of the eye, and drop now and then.
        float cover = max(smoothstep(0.42, 0.48, e.y - 0.12 * e.x), smoothstep(-0.62, -0.68, e.y)); cover = max(cover, lid);
        c = mix(k, dark * 1.6 + uCA * 0.25, cover); skEye = 1.0 - cover; skRough = mix(0.06, 0.7, cover);
        skH = 0.0;
      }
      else if (m < 3.5) { c = mix(dark, mix(uCB, uCA, 0.35), 0.35 + 0.4 * sk2.r) * (0.55 + 0.7 * vY.y); skRough = 0.7; skSheen = 0.7; }
      else if (m < 4.5) c = mix(vec3(0.34, 0.16, 0.13), uCA, 0.45) * (0.6 + 0.5 * sk2.r);
      else if (m < 5.5) { float rib = 0.5 + 0.5 * sin((vOP.z * 0.7 + vOP.y * 0.7 + vOP.x) * 60.0); c = mix(mix(uCA, uCB, 0.5), uGlowC * 0.6, uTrim.w * (0.55 + 0.45 * sk0.r)) * (0.55 + 0.3 * rib + 0.4 * sk2.r); skRough = 0.6; }
      else if (m < 6.5) { c = mix(vec3(0.035, 0.03, 0.026), dark, 0.3) * (0.7 + 0.6 * sk2.r); skRough = 0.45; }
      else {
        // Shell: big worn plates with growth rings.
        float a = skD(P * 0.11, sw).a, edge = smoothstep(0.5, 0.62, a), ring = 0.5 + 0.5 * sin(a * 62.0);
        c = mix(mix(uCB, uCA, 0.3 + 0.4 * sk1.r), uCC, smoothstep(0.34, 0.12, a) * 0.35) * (0.62 + 0.25 * ring + 0.35 * sk2.r) * (1.0 - 0.6 * edge);
        skH = near * (0.004 * ring + 0.005 * sk2.r) - 0.028 * edge; skRough = 0.46;
      }
    }
    skGlow += uLight * smoothstep(0.42, 0.3, skD(P * 0.31, sw).a) * step(m, 0.5) * smoothstep(-0.3, 0.3, up) * mark;
    diffuseColor.rgb = max(c, vec3(0.0025));
  }`;

const EMIT = /* glsl */ `
  ${SKIN_GLOW}
  {
    // Fur catches light at its edges.
    float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
    totalEmissiveRadiance += skSheen * rim * diffuseColor.rgb * (sunAt(-vViewPosition) * max(0.0, 0.35 + 0.65 * dot(normal, uSunV)) * 0.16 + skyAt(-vViewPosition, normal) * 0.4);
  }`;

const arr = (n: number, f: (i: number) => THREE.Vector4) => Array.from({ length: n }, (_, i) => f(i));

export function beastUniforms(b: Beast, time: THREE.IUniform): Record<string, THREE.IUniform> {
  const { g, legs } = b, last = legs[legs.length - 1]!;
  const L = (i: number) => legs[i] ?? last;
  const heavy = g.thick > 1.3 ? 1.25 : 1, arch = g.leg === 'arch';
  return {
    uTime: time,
    uHip: { value: arr(8, (i) => new THREE.Vector4(...L(i).hip, L(i).walk)) },
    uKnee: { value: arr(8, (i) => new THREE.Vector4(...L(i).knee, L(i).run)) },
    uAnk: { value: arr(8, (i) => new THREE.Vector4(...L(i).ank, L(i).curl)) },
    uFoot: { value: arr(8, (i) => new THREE.Vector4(...L(i).foot, 0)) },
    uNeck: { value: arr(4, (i) => new THREE.Vector4(...b.neck[i]!, 0)) },
    uGraze: { value: new THREE.Vector4(...b.graze) },
    uGait: { value: new THREE.Vector4(b.lie, (arch ? 0.006 : 0.013) * heavy, arch || g.leg === 'column' ? 0.2 : g.leg === 'sprawl' ? 0.1 : 1, b.drop) },
    uMove: { value: new THREE.Vector4(arch ? 0.1 : g.leg === 'column' ? 0.075 : g.leg === 'sprawl' ? 0.06 : 0.11 * g.hip, g.leg === 'sprawl' ? 0.13 : 0.008, arch ? 1 : 0, g.tail.len) },
  };
}

export interface Dress { coat: Coat; pattern: number; scale: number; strength: number; hide: Heritage['hide']; stockings: number; mask: number; tail: number; show: number; iris: Rgb; pupil: number; horn: number; light: number }

export function dress(H: Heritage, coat: Coat, rng: Rng, glow: number): Dress {
  return {
    coat, pattern: rng.chance(0.55) ? H.pattern : rng.pick([0, 0, 4, 1, 2]), scale: rng.range(0.75, 1.5), strength: rng.range(0.55, 1),
    hide: rng.chance(0.78) ? H.hide : rng.pick(['fur', 'scale', 'hide'] as const), stockings: rng.pick([0.9, 0.7, 0, -0.75]), mask: rng.pick([0.85, 0.5, 0, -0.8]), tail: rng.chance(0.5) ? 0.8 : 0.2,
    show: rng.chance(0.55) ? rng.range(0.4, 1) : 0.12, iris: rng.pick([[0.55, 0.27, 0.04], [0.32, 0.17, 0.06], [0.5, 0.42, 0.09], [0.14, 0.26, 0.24], [0.42, 0.1, 0.03]] as Rgb[]), pupil: H.pupil, horn: rng.next(), light: glow,
  };
}

export function beastSkin(b: Beast, d: Dress, size: number, lit: LitUniforms, detail: THREE.Texture, rig: Record<string, THREE.IUniform>, /** Moves some other way: its own program, and a name for it. */ own?: { rig: string; key: string }): THREE.MeshStandardMaterial {
  const c = (v: Rgb) => ({ value: new THREE.Color(...v) }), v4 = (x: number, y: number, z: number, w: number) => ({ value: new THREE.Vector4(x, y, z, w) });
  const h = b.g.head;
  return patchLit(new THREE.MeshStandardMaterial({ roughness: 0.8 }), lit, {
    key: own?.key ?? 'life-beast',
    uniforms: {
      ...rig, uDetail: { value: detail }, uCA: c(d.coat.a), uCB: c(d.coat.b), uCC: c(d.coat.belly), uGlowC: c(d.coat.glow), uIris: c(d.iris), uSize: { value: size },
      uPat: v4(d.pattern, d.scale, d.strength, (d.horn * 13) % 1), uKind: v4(d.hide === 'fur' ? 1 : 0, d.hide === 'scale' ? 1 : 0, d.hide === 'plate' ? 1 : 0, b.g.leg === 'arch' ? 0.8 : d.hide === 'hide' ? 0.15 : 0),
      uHeadF: v4(b.head.y, b.head.z, b.g.hip, h.kind === 'beak' ? 0 : 1), uHeadS: v4(h.long, h.r, Math.cos(h.tilt), Math.sin(h.tilt)),
      uTrim: v4(d.stockings, d.mask, d.tail, d.show), uGaze: v4(b.eyeDir[0], b.eyeDir[1], b.eyeDir[2], d.horn), uPupil: { value: d.pupil }, uLight: { value: d.light },
    },
    vertPars: own?.rig ?? RIG, vertNormal: 'vec3 rp = position; rig(rp, objectNormal);', vertBegin: 'transformed = rp;',
    fragPars: `${PARS}\nuniform float uPupil, uLight;`, color: COLOR,
    normal: 'normal = bumpBy(normal, skH * uSize);', rough: 'roughnessFactor = skRough;', emissive: EMIT,
  });
}
export { RIG as BEAST_RIG };
