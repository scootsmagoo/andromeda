import { DEPTH_GLSL, NOISE_GLSL } from './common';
import { SCAR_AIR } from './scar';
import { TRACE_GLSL } from './finish';
import { UNDER_GLSL } from './under';
import { REAL_GLSL } from '../sums';

/**
 * Planet composite. Runs over the finished scene and adds, from the depth buffer:
 * the ocean (an exact ray-sphere hit, so there is no water mesh), volumetric clouds and
 * atmospheric scattering. One set of formulas covers everything from orbit to standing on a beach.
 */
const PLANET_PARS = /* glsl */ `
uniform vec3 uC;          // planet centre relative to the camera, metres
uniform float uR, uAlt;   // radius; camera altitude above the datum (computed in doubles)
uniform vec3 uSunD, uSunE;
uniform vec3 uBetaR, uMieCol;
uniform float uBetaM, uHR, uHM, uTop, uG;
uniform mat3 uToLocal;    // world to planet axes
uniform vec3 uCamTile;    // camera position on the planet, wrapped to a small range
uniform float uTime;

// Entry and exit distances for a shell at height hs. Written to stay exact near the surface.
bool shell(vec3 rd, float hs, out float ta, out float tb) {
  float r0 = uR + uAlt;
  float b = -dot(rd, uC);
  float c = (uAlt - hs) * (2.0 * uR + uAlt + hs);
  float d = b * b - c;
  if (d < 0.0) return false;
  d = sqrt(d);
  if (b > 0.0) { ta = -b - d; tb = c / ta; }
  else { tb = -b + d; ta = c / tb; }
  return tb > 0.0;
}
float altAt(vec3 rd, float t) {
  float r0 = uR + uAlt;
  float k = -2.0 * dot(rd, uC) * t + t * t;
  return uAlt + k / (sqrt(max(r0 * r0 + k, 1.0)) + r0);
}
// Optical depth from a point at height h toward cos angle mu (Schuler's Chapman approximation), in units of H.
float chapman(float X, float h, float mu) {
  float c = sqrt(X + h);
  if (mu >= 0.0) return c / (c * mu + 1.0) * exp(-h);
  float x0 = sqrt(max(1.0 - mu * mu, 0.0)) * (X + h);
  float c0 = sqrt(x0);
  return max(2.0 * c0 * exp(min(X - x0, 30.0)) - c / (1.0 - c * mu) * exp(-h), 0.0);
}
vec3 sunThrough(float h, float mu) {
  float k = uR / (uR + max(h, 0.0));
  float dip = sqrt(max(0.0, 1.0 - k * k));
  float vis = smoothstep(-0.03, 0.01, mu + dip);
  if (vis <= 0.0) return vec3(0.0);
  float od1 = chapman(uR / uHR, max(h, 0.0) / uHR, mu) * uHR;
  float od2 = chapman(uR / uHM, max(h, 0.0) / uHM, mu) * uHM;
  return vis * exp(-(uBetaR * od1 + uBetaM * 1.1 * od2));
}
`;

const CLOUD_FIELD = /* glsl */ `
uniform highp sampler3D uVol;
uniform float uCover, uCBase, uCThick, uCSeed;
// Fronts on their way over: middle and radius, planet axes; how much cloud, how dark, how soft an edge. And a flash inside them.
uniform vec4 uFront[2], uFrontK[2], uBolt;
float frontAt(vec3 n, int i, float ragged) { return uFrontK[i].x > 0.0 || uFrontK[i].y > 0.0 ? 1.0 - smoothstep(1.0 - uFrontK[i].z, 1.0, length(n - uFront[i].xyz) / max(uFront[i].w, 1e-6) + ragged) : 0.0; }
float gloomAt(vec3 n) { return max(frontAt(n, 0, 0.0) * uFrontK[0].y, frontAt(n, 1, 0.0) * uFrontK[1].y); }
// Where weather is: big systems, swirled, addressed by direction so they never tile.
float weather(vec3 n) {
  vec3 w = textureLod(uVol, n * 0.55 + uCSeed, 0.0).rgb - 0.5;
  vec3 q = n + vec3(w.b, w.r, -w.b) * 0.16;
  float a = textureLod(uVol, q * vec3(1.1, 1.9, 1.1) + uCSeed * 1.7, 0.0).b;
  float b = textureLod(uVol, q * 3.7 + uCSeed, 0.0).b;
  float c = textureLod(uVol, q * 11.3 - uCSeed, 0.0).r;
  float v = a * 0.52 + b * 0.3 + c * 0.24;
  float w0 = smoothstep(1.0 - uCover - 0.1, 1.0 - uCover + 0.2, v);
  if (uFrontK[0].x + uFrontK[1].x > 0.0) { float rag = (b - 0.5) * 0.45 + (c - 0.5) * 0.35; w0 = max(w0, max(frontAt(n, 0, rag) * uFrontK[0].x, frontAt(n, 1, rag) * uFrontK[1].x)); }
  return w0;
}
`;

export const CLOUD_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform mat4 uInvProj; uniform mat3 uCamRot;
uniform int uSteps;
${DEPTH_GLSL}
${NOISE_GLSL}
${PLANET_PARS}
${CLOUD_FIELD}
float density(vec3 tile, float cover, float hf, float lod) {
  float profile = smoothstep(0.0, 0.18, hf) * smoothstep(1.0, 0.35, hf);
  vec3 p = tile / 30720.0;
  float s = textureLod(uVol, p, lod).r;
  float d = s * 0.72 + 0.28 * textureLod(uVol, p * 3.0 + 0.37, lod + 1.0).r;
  d = d - (1.0 - cover * profile) * 0.86;
  if (d <= 0.0) return 0.0;
  float e = textureLod(uVol, tile / 3072.0, lod + 2.0).g;
  d -= (1.0 - e) * 0.13 * (1.0 - smoothstep(0.1, 0.5, d));
  return clamp(d * 4.2, 0.0, 1.0);
}
void main() {
  vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, nearNdc, 1.0);
  vec3 vd = normalize(v.xyz / v.w);
  vec3 rd = normalize(uCamRot * vd);
  float dist = viewDepth(vUv) / -vd.z;
  gl_FragColor = vec4(0.0);
  float a0, a1, b0, b1;
  float topH = uCBase + uCThick;
  if (!shell(rd, topH, a0, a1)) return;
  float t0 = max(a0, 0.0), t1 = a1;
  bool hitBase = shell(rd, uCBase, b0, b1);
  if (uAlt > topH) { if (hitBase && b0 > 0.0) t1 = b0; }
  else if (uAlt < uCBase) { if (!hitBase) return; t0 = b1; }
  else if (hitBase && b0 > 0.0) t1 = b0;
  float g0, g1;
  if (shell(rd, 0.0, g0, g1) && g0 > 0.0) t1 = min(t1, g0);
  t1 = min(t1, dist);
  float reach = uAlt < topH ? 170e3 : 1e9;
  t1 = min(t1, reach);
  if (t1 <= t0) return;

  float n = float(uSteps);
  float span = t1 - t0;
  float ds = span / n;
  float jit = ign(gl_FragCoord.xy);
  vec3 up0 = -normalize(uC);
  float cosS = dot(rd, uSunD);
  // Silver lining plus a broad lobe.
  float hg1 = 0.35 / pow(1.36 - 1.2 * cosS, 1.5), hg2 = 0.6 / pow(1.06 + 0.5 * cosS, 1.5);
  float phase = 0.34 + 0.55 * hg1 + 0.12 * hg2;
  float T = 1.0, sun = 0.0, amb = 0.0, dsum = 0.0, wsum = 0.0;
  vec3 local = uToLocal * rd, sunL = uToLocal * uSunD;
  vec3 cL = uToLocal * uC;
  float sigma = 5.5 / uCThick;
  float wx = -1.0; float lastW = -1e9;
  for (int i = 0; i < uSteps; i++) {
    float t = t0 + (float(i) + jit) * ds;
    float h = altAt(rd, t);
    float hf = (h - uCBase) / uCThick;
    if (hf <= 0.0 || hf >= 1.0) continue;
    vec3 pl = local * t;
    if (abs(t - lastW) > uR * 0.004) { wx = weather(normalize(pl - cL)); lastW = t; }
    if (wx < 0.02) continue;
    float lod = clamp(log2(t * 0.0018 / 480.0), 0.0, 4.0);
    vec3 tile = pl + uCamTile + vec3(uTime * 9.0, 0.0, uTime * 5.0);
    float d = density(tile, wx, hf, lod);
    if (d <= 0.002) continue;
    // Two taps toward the star approximate self-shadowing.
    float ls = uCThick * 0.22;
    float od = d * 0.45
      + density(tile + sunL * ls, wx, hf + dot(sunL, normalize(pl - cL)) * 0.22, lod) * 0.9
      + density(tile + sunL * ls * 2.8, wx, hf + dot(sunL, normalize(pl - cL)) * 0.62, lod + 1.0) * 1.7;
    float lit = exp(-od * 1.7) * 0.8 + exp(-od * 0.42) * 0.2;
    float powder = 1.0 - 0.55 * exp(-d * 5.0);
    float st = exp(-d * sigma * min(ds, uCThick * 0.6));
    float w = T * (1.0 - st);
    sun += w * lit * powder * phase;
    amb += w * (0.45 + 0.55 * hf);
    dsum += w * t; wsum += w;
    T *= st;
    if (T < 0.02) { T = 0.0; break; }
  }
  float a = 1.0 - T;
  // Clouds far along the horizon dissolve instead of ending at a line.
  if (uAlt < topH) a *= 1.0 - smoothstep(reach * 0.55, reach, wsum > 0.0 ? dsum / wsum : 0.0);
  float fade = wsum > 0.0 ? a / max(1.0 - T, 1e-4) : 0.0;
  gl_FragColor = vec4(sun * fade, amb * fade, wsum > 0.0 ? dsum / wsum * 1e-3 * a : 0.0, a);
}
`;

export const COMPOSITE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
${REAL_GLSL}
uniform sampler2D uColor, uCloud, uDetail;
uniform vec2 uCloudTexel;
uniform mat4 uInvProj; uniform mat3 uCamRot;
uniform float uHasOcean, uHasCloud, uHasAtmo, uWave, uGiant;
uniform vec3 uWaterCol, uAbsorb, uCloudCol, uSkyAmbW, uStarAmbW;
uniform int uSteps;
uniform float uScan; // radius of the scan pulse, metres; negative when idle
${TRACE_GLSL}
${NOISE_GLSL}
${PLANET_PARS.replace('uR, uAlt;', 'uR, uAltU; float uAlt;')}
${CLOUD_FIELD}
${SCAR_AIR}

struct Air { vec3 L; vec3 T; vec3 Lc; vec3 Tc; };

// In-scattering along a ray, also recorded at distance tc so clouds can sit inside the air.
Air air(vec3 rd, float t0, float t1, float tc, int steps) {
  Air o; o.L = vec3(0.0); o.T = vec3(1.0); o.Lc = vec3(0.0); o.Tc = vec3(1.0);
  float n = float(steps), span = max(t1 - t0, 0.0);
  float mu = dot(rd, uSunD);
  float pr = 0.0597 * (1.0 + mu * mu);
  float g2 = uG * uG;
  float pm = 0.1194 * (1.0 - g2) * (1.0 + mu * mu) / ((2.0 + g2) * pow(max(1.0 + g2 - 2.0 * uG * mu, 1e-4), 1.5));
  vec3 up0 = -normalize(uC);
  bool inside = t0 <= 0.0;
  vec3 tau = vec3(0.0);
  float prev = 0.0;
  for (int i = 0; i < steps; i++) {
    float s1 = float(i + 1) / n, sm = (float(i) + 0.5) / n;
    if (inside) { s1 = s1 * s1; sm = sm * sm; }
    float ds = (s1 - prev) * span;
    prev = s1;
    float t = t0 + sm * span;
    float h = max(altAt(rd, t), 0.0);
    vec3 p = rd * t - uC;
    float ms = dot(p, uSunD) / length(p);
    float dr = exp(-h / uHR), dm = exp(-h / uHM);
    vec3 sR = uBetaR * dr, sM = uBetaM * dm * uMieCol;
    vec3 ext = (sR + uBetaM * 1.1 * dm) * ds;
    vec3 sunT = sunThrough(h, ms);
    // Light that has bounced more than once: soft, and it lingers past sunset.
    vec3 multi = (sR + sM) * 0.075 * smoothstep(-0.22, 0.35, ms) * mix(vec3(1.0), uBetaR / max(max(uBetaR.r, uBetaR.g), uBetaR.b), 0.35);
    vec3 S = uSunE * (sunT * (sR * pr + sM * pm) + multi);
    vec3 st = exp(-ext);
    vec3 a = exp(-tau);
    vec3 dL = a * S * ds * (vec3(1.0) - 0.5 * ext + ext * ext * 0.1667 * step(ext, vec3(1.0)));
    dL = mix(dL, a * S * (1.0 - st) / max(ext, 1e-6) * ds, step(0.02, ext));
    float f = clamp((tc - (t - ds * 0.5)) / max(ds, 1e-3), 0.0, 1.0);
    o.Lc += dL * f;
    o.L += dL;
    tau += ext;
    if (f > 0.0) o.Tc = exp(-(tau - ext * (1.0 - f)));
  }
  o.T = exp(-tau);
  return o;
}

// Wave slopes from tiled noise, projected on three planes so there are no seams or poles.
vec2 slopes(vec2 p) {
  float t = uTime;
  vec2 a = texture2D(uDetail, p / 64.0 + vec2(t * 0.011, t * 0.007)).gb;
  vec2 b = texture2D(uDetail, p.yx / 32.0 - vec2(t * 0.013, -t * 0.017)).bg;
  vec2 c = texture2D(uDetail, p / 8.0 + vec2(-t * 0.05, t * 0.04)).gb;
  vec2 d = texture2D(uDetail, p.yx / 512.0 + vec2(t * 0.002)).bg;
  return (a - 0.5) * 0.8 + (b - 0.5) * 0.65 + (c - 0.5) * 0.35 + (d - 0.5) * 0.7;
}
vec3 waveNormal(vec3 tile, vec3 upL, float dist, out float rough) {
  vec3 w = pow(abs(upL), vec3(4.0)); w /= w.x + w.y + w.z;
  vec2 sx = slopes(tile.yz), sy = slopes(tile.xz), sz = slopes(tile.xy);
  vec3 g = vec3(0.0, sx) * w.x + vec3(sy.x, 0.0, sy.y) * w.y + vec3(sz, 0.0) * w.z;
  float far = smoothstep(40.0, 9000.0, dist);
  rough = mix(0.09, 0.27, far) * (0.6 + 0.4 * uWave);
  return normalize(upL - g * 0.42 * uWave * (1.0 - far * 0.88));
}

${UNDER_GLSL}
void main() {
  uAlt = uAltU;
  vec4 src = texture2D(uColor, vUv);
  vec3 col = src.rgb;
  vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, nearNdc, 1.0);
  vec3 vd = normalize(v.xyz / v.w);
  vec3 rd = normalize(uCamRot * vd);
  float dist = viewDepth(vUv) / -vd.z;
  vec3 up0 = -normalize(uC);
  float a0, a1;
  float topT = max(uTop, 1.0);
  bool inAir = shell(rd, topT, a0, a1);
  float g0 = -1.0, g1;
  bool ground = shell(rd, 0.0, g0, g1);
  if (!inAir) { gl_FragColor = src; return; }

  float surf = dist;
  bool wet = false;
  if (uHasOcean > 0.5) {
    // The eye is a lens a hand wide, so it can be half under.
    float lens = uAlt + dot(rd, up0) * 0.2;
    if (abs(uAlt) < 0.5) { vec2 q = flatAt(rd * 0.6); lens += 0.03 * sin(q.x * 9.0 + uTime * 2.3) + 0.022 * sin(q.y * 14.0 - uTime * 3.1) + 0.012 * sin((q.x + q.y) * 27.0 + uTime * 4.0); }
    if (lens < 0.0) {
      uAlt = min(uAlt, -0.03);
      col = undersea(col, rd, vd, dist);
      // Water climbs a little way up the glass.
      gl_FragColor = vec4(col * (1.0 - 0.55 * smoothstep(-0.03, -0.004, lens)) + uScat * (uSunE * max(dot(up0, uSunD), 0.0) + uSkyAmbW) * 0.2 * smoothstep(-0.012, -0.002, lens), 1.0);
      return;
    }
    if (uAlt < 0.03) { uAlt = 0.03; ground = shell(rd, 0.0, g0, g1); }
    if (ground && g0 > 0.0 && g0 < dist) {
      wet = true;
      vec3 p = rd * g0 - uC;
      vec3 up = normalize(p);
      vec3 upL = uToLocal * up;
      vec3 tile = uToLocal * rd * g0 + uCamTile;
      float rough;
      vec3 nL = waveNormal(tile, upL, g0, rough);
      vec3 n = nL * uToLocal; // transpose: back to world axes
      float cosV = max(dot(n, -rd), 0.02);
      float muS = dot(up, uSunD);
      vec3 sunT = sunThrough(0.0, muS);
      float shade = 1.0;
      if (uHasCloud > 0.5) shade = 1.0 - 0.62 * weather(normalize(uToLocal * (p + uSunD * uCBase / max(muS, 0.15))));
      vec3 E = uSunE * sunT * shade;
      vec3 sky = uSkyAmbW * smoothstep(-0.18, 0.35, muS) + uStarAmbW;
      // Depth of water seen through, bent toward vertical.
      float through = max(dist - g0, 0.0);
      float path = min(through, 2000.0) * 0.8;
      vec3 k = exp(-uAbsorb * path * 1.5);
      vec3 body = uWaterCol * (E * max(muS, 0.0) * 0.17 + sky * 0.22);
      // Light through wave faces.
      body += uWaterCol * vec3(0.5, 1.2, 1.0) * E * pow(max(dot(rd, uSunD), 0.0), 3.0) * 0.05;
      vec3 below = col * k * mix(1.0, 0.72, smoothstep(0.0, 1.5, through)) + body * (1.0 - k);
      float F = 0.02 + 0.98 * pow(1.0 - cosV, 5.0) * (1.0 - rough * 1.2);
      vec3 rr = reflect(rd, n);
      float ru = max(dot(rr, up), 0.02);
      vec3 zen = uSkyAmbW / 3.14159 * smoothstep(-0.18, 0.35, muS);
      vec3 refl = zen * mix(1.55, 0.75, sqrt(ru));
      // Warm glow around a low sun.
      refl += E * 0.03 * pow(max(dot(rr, uSunD), 0.0), 6.0) * (1.0 - ru);
      if (uHasCloud > 0.5) refl = mix(refl, (E * 0.16 + sky * 0.2) * uCloudCol, 0.55 * weather(normalize(uToLocal * (p + rr * uCBase / max(ru, 0.12)))));
      // Whatever stands on the shore or hangs over the water, for as far as a wave leaves it in one piece.
      if (uMirror > 0 && g0 < 5000.0) {
        vec3 nr = normalize(mix(up, n, 0.4)), Rv = reflect(rd, nr) * uCamRot; vec2 hit;
        float got = trace(vd * g0, normalize(Rv), ign(gl_FragCoord.xy), hit) * (1.0 - smoothstep(2500.0, 5000.0, g0));
        if (got > 0.0) refl = mix(refl, min(texture2D(uColor, hit).rgb, vec3(24.0)), got);
      }
      vec3 hv = normalize(uSunD - rd);
      float nh = max(dot(n, hv), 0.0), a2 = rough * rough; a2 *= a2; a2 = max(a2, 2e-5);
      float D = a2 / (3.14159 * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0));
      float nl = max(dot(n, uSunD), 0.0);
      vec3 spec = E * nl * min(D, 900.0) * 0.25 / max(cosV * nl + 0.12, 0.12) * (0.02 + 0.98 * pow(1.0 - max(dot(hv, -rd), 0.0), 5.0));
      vec3 w = below * (1.0 - F) + refl * F + spec;
      // Foam where waves meet the shore.
      vec3 wt = pow(abs(upL), vec3(4.0)); wt /= wt.x + wt.y + wt.z;
      #define TRI(s) (texture2D(uDetail, tile.yz / s + uTime * 0.01).r * wt.x + texture2D(uDetail, tile.xz / s + uTime * 0.01).r * wt.y + texture2D(uDetail, tile.xy / s + uTime * 0.01).r * wt.z)
      if (g0 < 30000.0) {
        float depth = through * max(-dot(rd, up), 0.03);
        float swash = 0.5 + 0.5 * sin(depth * 2.6 + uTime * 1.1 + TRI(128.0) * 14.0);
        float foam = smoothstep(2.4, 0.0, depth) * smoothstep(0.38, 0.72, TRI(16.0) * 0.75 + swash * 0.42);
        foam *= 1.0 - smoothstep(6000.0, 30000.0, g0);
        // Surf is for beaches: a swimmer close by is no beach.
        if (g0 < 60.0) { vec3 bp = rd * dist, bn = normalize(cross(dFdx(bp), dFdy(bp))); foam *= mix(smoothstep(0.7, 0.92, abs(dot(bn, up))), 1.0, smoothstep(30.0, 60.0, g0)); foam *= max(1.0 - smoothstep(2.4, 4.5, uBed), smoothstep(25.0, 60.0, g0)); }
        w = mix(w, (E * max(muS, 0.0) + sky) * 0.26, clamp(foam, 0.0, 1.0) * 0.85);
      }
      // Boiling water over a fresh wound.
      if (uScarN > 0) {
        vec4 sc = scarOver(upL, 0.5);
        if (sc.w > 0.0 || sc.r > 0.0) {
          // Banks of steam, with the fire showing where they part.
          vec3 q = upL * uR / 26000.0; float n = vfbm(q + vec3(0.0, uTime * 0.004, 0.0), 6), m = vfbm(q * 0.7 + n * 1.4 - vec3(uTime * 0.003), 5);
          float bank = smoothstep(0.32, 0.68, n), gap = 1.0 - smoothstep(0.0, 0.1, abs(m - 0.5));
          w = mix(w, vec3(0.6) * (E * max(muS, 0.0) + sky) * 0.3183, sc.w * bank * 0.85) + sc.rgb * (0.12 + 1.6 * gap * gap * (1.0 - 0.6 * bank));
        }
      }
      col = w;
      surf = g0;
    }
  }
  bool solid = surf < 1e11 && surf < a1 + uR * 0.2;
  // Moving cloud shadows on land.
  if (uHasCloud > 0.5 && !wet && solid) {
    float h = altAt(rd, surf);
    if (h < uCBase) {
      vec3 p = rd * surf - uC;
      float muS = dot(normalize(p), uSunD);
      if (muS > 0.0) col *= 1.0 - 0.55 * weather(normalize(uToLocal * (p + uSunD * (uCBase - h) / max(muS, 0.15)))) * smoothstep(0.0, 0.2, muS);
    }
  }
  // Scan pulse sweeping over the ground.
  if (uScan > 0.0 && solid && surf < 6000.0) {
    float band = exp(-pow((surf - uScan) / (6.0 + uScan * 0.035), 2.0));
    float trail = smoothstep(uScan, uScan * 0.4, surf) * step(surf, uScan) * 0.0;
    col += vec3(0.35, 0.9, 1.0) * (band + trail) * 1.6 * (1.0 - smoothstep(1200.0, 2600.0, uScan));
  }

  if (uHasAtmo < 0.5) { gl_FragColor = vec4(real(col), 1.0); return; }

  float t0 = max(a0, 0.0);
  float t1 = min(a1, surf);
  if (ground && g0 > 0.0) t1 = min(t1, max(g0, 0.0) + uR * 0.02);
  vec4 cl = vec4(0.0);
  float tc = 1e12;
  vec4 under = vec4(0.0);
  if (uHasCloud > 0.5) {
    // Small blur hides the half-resolution march and its dither.
    vec2 o = uCloudTexel;
    cl = texture2D(uCloud, vUv) * 0.28
      + 0.18 * (texture2D(uCloud, vUv + o * vec2(0.9, 0.35)) + texture2D(uCloud, vUv + o * vec2(-0.35, 0.9)) + texture2D(uCloud, vUv + o * vec2(-0.9, -0.35)) + texture2D(uCloud, vUv + o * vec2(0.35, -0.9)));
    if (cl.a > 0.003) tc = cl.b / cl.a * 1000.0; else cl = vec4(0.0);
    if (surf < tc * 0.92) cl = vec4(0.0);
    if (uScarN > 0 && cl.a > 0.0) under = scarOver(normalize(uToLocal * (rd * tc - uC)), 1.4);
    cl *= 1.0 - under.w;
  }
  Air a = air(rd, t0, t1, tc, uSteps);
  vec3 outc = col * a.T + a.L;
  if (cl.a > 0.0) {
    vec3 p = rd * tc - uC;
    float ms = dot(normalize(p), uSunD);
    vec3 E = uSunE * sunThrough(uCBase + uCThick * 0.6, ms);
    vec3 sky = uSkyAmbW * smoothstep(-0.2, 0.3, ms) + uStarAmbW * 1.5;
    vec3 c = uCloudCol * (E * cl.r * 0.5 + (sky * 0.36 + E * 0.05) * cl.g) / max(cl.a, 1e-3) + under.rgb * 0.35;
    if (uFrontK[0].y + uFrontK[1].y + uBolt.w > 0.0) {
      vec3 cn = normalize(uToLocal * p); float gl = gloomAt(cn); c *= mix(vec3(1.0), vec3(0.13, 0.15, 0.18), gl);
      if (uBolt.w > 0.0) { float bd = length(cn - uBolt.xyz) * uR / 5200.0; c += vec3(0.72, 0.78, 1.0) * uBolt.w * exp(-bd * bd) * (0.35 + 0.65 * cl.g / max(cl.a, 1e-3)); }
    }
    outc = mix(outc, c * a.Tc + a.Lc, cl.a);
  }
  // Break up banding in dark gradients.
  outc += (hash12(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.0025 * outc;
  gl_FragColor = vec4(real(outc), 1.0);
}
`;
