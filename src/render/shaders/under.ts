/**
 * The sea from inside, for the planet composite: how light goes down, what it does on the way, and the surface seen from below.
 * Everything is in metres and in world axes with the camera at the origin. Wants PLANET_PARS, the cloud field, `air`, `waveNormal`
 * and `trace` before it.
 */
export const UNDER_GLSL = /* glsl */ `
uniform vec3 uBeamC, uDownK, uScat;  // lost along a line of sight, lost by daylight going down, and what colour comes back
uniform vec4 uTorch, uTorchD;        // lamp: where and how bright; which way and the cosine of its edge
uniform mat3 uFlat; uniform vec2 uFlatAt; // a level grid that stays put under the camera
uniform float uBed;                  // metres of water there are where the camera is, over it or not
uniform vec3 uPing;                  // the last call of a sonar: how far it has got, how fresh it is, how far it goes
uniform int uRays;                   // steps along each line of sight

vec2 flatAt(vec3 p) { return uFlatAt + (uFlat * p).xz; }
/** The net of light that waves throw on whatever is under them: where two sheets of bright lines cross. */
float net(vec2 q, float t) {
  vec2 w = texture2D(uDetail, q / 23.0 + t * 0.012).gb - 0.5;
  q += w * 1.5;
  float a = texture2D(uDetail, q / 13.0 + vec2(t * 0.019, -t * 0.013)).r, b = texture2D(uDetail, q.yx / 9.7 - vec2(t * 0.017, t * 0.021)).r;
  float l = 1.0 - abs(a - b) * 5.5, m = 1.0 - abs(a + b - 1.0) * 4.5;
  return pow(max(l, 0.0), 5.0) + 0.55 * pow(max(m, 0.0), 6.0);
}
/** Shafts: the same thing out of focus, along the way the light comes. */
float shaft(vec2 q, float t) {
  float a = texture2D(uDetail, q / 61.0 + vec2(t * 0.0021, t * 0.0013)).r, b = texture2D(uDetail, q.yx / 37.0 - vec2(t * 0.0026, -t * 0.0017)).r;
  return smoothstep(0.42, 0.72, a * 0.5 + b * 0.5 + (a - 0.5) * (b - 0.5) * 2.0);
}
vec3 undersea(vec3 src, vec3 rd, vec3 vd, float dist) {
  vec3 up0 = -normalize(uC), upL = uToLocal * up0;
  float d0 = max(-uAlt, 0.0), mu = dot(rd, up0), muS = dot(up0, uSunD), t = uTime;
  // Daylight as it gets through the surface, and which way it goes from there.
  float shade = uHasCloud > 0.5 ? 1.0 - 0.62 * weather(normalize(uToLocal * (uSunD * uCBase / max(muS, 0.15) - uC))) : 1.0;
  vec3 E = uSunE * sunThrough(0.0, muS) * shade, Es = E * max(muS, 0.0) * (1.0 - pow(1.0 - max(muS, 0.0), 5.0)), sky = uSkyAmbW * smoothstep(-0.18, 0.35, muS) + uStarAmbW * 0.35;
  vec3 low = refract(-uSunD, up0, 0.752); if (dot(low, low) < 0.5) low = -up0;
  float dl = max(-dot(low, up0), 0.3); vec2 slope = (uFlat * low).xz / dl;
  float ta, tb; bool up = shell(rd, 0.0, ta, tb) && tb < dist && mu > 0.0;
  float L = min(up ? tb : dist, 1600.0);
  vec3 K = uDownK, C = uBeamC, k = exp(-C * L);
  float toward = max(dot(rd, -low), 0.0);
  vec3 lit = uScat * (Es * (0.17 + 0.5 * pow(toward, 9.0) + 0.16 * toward) + sky * 0.24), at0 = exp(-K * d0), rate = C - K * mu;
  vec3 fog = lit * at0 * C * (1.0 - exp(-rate * L)) / rate;

  // A walk along the line of sight, for shafts of light and the lamp.
  float sunny = clamp(dot(Es, vec3(0.3333)) * 0.25, 0.0, 1.0), jit = ign(gl_FragCoord.xy), reach = min(L, 46.0);
  if (uRays > 0) {
    vec3 rays = vec3(0.0), glow = vec3(0.0); float n = float(uRays), prev = 0.0;
    for (int i = 0; i < uRays; i++) {
      float s = (float(i) + jit) / n, s1 = float(i + 1) / n; s *= s; s1 *= s1; float r = s * reach, ds = (s1 - prev) * reach; prev = s1;
      vec3 p = rd * r; float dp = d0 - mu * r;
      if (sunny > 0.004 && dp > 0.0) rays += exp(-C * r - K * dp) * (shaft(flatAt(p) - slope * dp, t) - 0.3) * smoothstep(0.0, 2.5, dp) * exp(-dp * 0.024) * ds;
    }
    fog = max(fog + uScat * Es * rays * C * (0.45 + 2.6 * pow(toward, 4.0)) * 1.7, fog * 0.6);
    if (uTorch.w > 0.0) {
      // Steps laid out by angle as seen from the lamp, so that they are thick where the light is and none of them is wasted.
      float mid = dot(uTorch.xyz, rd), D = sqrt(max(dot(uTorch.xyz, uTorch.xyz) - mid * mid, 0.0) + 0.5), th0 = atan(-mid / D), th1 = atan((min(L, 60.0) - mid) / D);
      for (int i = 0; i < uRays; i++) {
        float r = max(mid + D * tan(mix(th0, th1, (float(i) + jit) / n)), 0.0); vec3 q = rd * r - uTorch.xyz; float l = max(length(q), 0.05);
        glow += exp(-C * (r + l)) * smoothstep(uTorchD.w, mix(uTorchD.w, 1.0, 0.7), dot(q / l, uTorchD.xyz));
      }
      glow *= (th1 - th0) / (D * n);
    }
    fog += (uScat * 0.55 + 0.1) * glow * uTorch.w * C * 0.025;
  }

  vec3 c;
  if (up) {
    // The surface from below: all of the sky in one round window overhead, and past its edge a mirror.
    vec3 p = rd * tb - uC, un = normalize(p), tile = uToLocal * rd * tb + uCamTile; float rough;
    vec3 n = waveNormal(tile, uToLocal * un, tb * 0.35, rough) * uToLocal; n = normalize(n + (n - un) * 0.55);
    vec3 r = refract(rd, -n, 1.33);
    float cosI = max(dot(rd, n), 0.0);
    // What the mirror shows: the dark below, and the light that comes back up from it.
    vec3 rr = reflect(rd, -n); float md = min(dot(rr, un), -0.02);
    vec3 mir = lit * C / (C - K * md) * (0.75 + 0.5 * (1.0 + md));
    if (uMirror > 0 && tb < 160.0) {
      vec2 hit; float got = trace(vd * tb, normalize(rr * uCamRot), jit, hit);
      if (got > 0.0) { float far = max(viewDepth(hit) / -vd.z - tb, 0.0); vec3 q = exp(-C * min(far, 300.0)); mir = mix(mir, texture2D(uColor, hit).rgb * q + mir * (1.0 - q), got); }
    }
    c = mir;
    if (dot(r, r) > 0.5) {
      float cosT = max(dot(r, un), 0.03), F = 0.02 + 0.98 * pow(1.0 - max(dot(r, n), 0.0), 5.0), a0, a1;
      // Whatever is up there in that direction, if it is in the picture at all.
      vec3 rv = r * uCamRot, seen = vec3(0.0); float far = 1e12;
      if (rv.z < -0.05) { vec2 uv = 0.5 + 0.5 * rv.xy / (-rv.z * uTan), e = min(uv, 1.0 - uv); float z = viewDepth(uv) / -rv.z; if (min(e.x, e.y) > 0.0 && z > tb) { far = z; seen = min(texture2D(uColor, uv).rgb, vec3(40.0)) * smoothstep(0.0, 0.05, min(e.x, e.y)); } }
      vec3 day = seen;
      if (uHasAtmo > 0.5 && shell(r, max(uTop, 1.0), a0, a1)) {
        float was = uAlt; uAlt = 1.0; Air a = air(r, 0.0, min(a1, far), 1e12, max(uSteps / 2, 4)); uAlt = was;
        if (uHasCloud > 0.5 && far > 1e11) seen = mix(seen, (E * 0.2 + sky * 0.24) * uCloudCol, 0.8 * weather(normalize(uToLocal * (p + r * uCBase / max(cosT, 0.12)))));
        day = seen * a.T + a.L;
      }
      // The star itself comes through as a dance of it, whether or not it is in the picture.
      float s = max(dot(r, uSunD), 0.0); day += E * (0.5 * pow(s, 60.0) + 7.0 * pow(s, 900.0)) * (1.0 - 0.8 * (1.0 - shade));
      // Light crowds in at the rim of the window.
      c = mix(day * 0.93, mir, F);
      c += (E * 0.02 + sky * 0.05) * smoothstep(0.5, 0.0, cosT) * (1.0 - F);
    }
    // Wave faces catch what is overhead: silver, and never quite still.
    c += (Es * 0.05 + sky * 0.05) * pow(max(1.0 - abs(cosI - 0.66) * 3.2, 0.0), 3.0);
  } else {
    c = src;
    if (dist < 400.0 && sunny > 0.004) {
      vec3 p = rd * dist; float dp = d0 - mu * dist;
      vec3 nr = normalize(cross(dFdx(p), dFdy(p))); if (dot(nr, rd) > 0.0) nr = -nr;
      float lay = clamp(dot(nr, -low) * 1.3 + 0.15, 0.0, 1.0), foc = smoothstep(0.05, 1.4, dp) * exp(-dp * 0.055) * (1.0 - smoothstep(40.0, 130.0, dist));
      // Not across an edge, where the slope of things is anybody's guess.
      foc *= 1.0 - smoothstep(0.02, 0.06, max(abs(dFdx(dist)), abs(dFdy(dist))) / max(dist, 1.0) * max(-dot(nr, rd), 0.2) );
      if (foc > 0.01) c *= 1.0 + lay * foc * sunny * (net(flatAt(p) - slope * dp, t) * 3.1 - 0.5) * vec3(1.0, 1.02, 0.94);
    }
  }
  vec3 o = c * k + fog;
  if (uScan > 0.0 && !up && dist < 4000.0) o += vec3(0.35, 0.9, 1.0) * exp(-pow((dist - uScan) / (6.0 + uScan * 0.035), 2.0)) * 0.9 * (1.0 - smoothstep(500.0, 1500.0, uScan));
  if (uPing.y > 0.0 && !up && dist < uPing.z) {
    // Sound does not mind the dark: what it has passed over keeps its outline for a while.
    vec3 p = rd * dist, nr = cross(dFdx(p), dFdy(p)); nr /= max(length(nr), 1e-9); float face = abs(dot(nr, rd)), past = uPing.x - dist, rim = (1.0 - min(face, 1.0)) * (1.0 - min(face, 1.0)), lines = smoothstep(0.82, 1.0, sin(dist * 2.6 * step(dist, 45.0)) * 0.5 + 0.5) * smoothstep(45.0, 20.0, dist);
    float shell1 = exp(-past * past / 9.0) * 0.55, trail = step(0.0, past) * exp(-past / 42.0) * (0.12 + 0.75 * rim + 0.22 * lines);
    o += mix(vec3(0.08, 0.85, 0.75), vec3(0.4, 1.0, 0.8), shell1) * (shell1 + trail) * uPing.y * (1.0 - smoothstep(uPing.z * 0.6, uPing.z, dist)) * 0.42;
  }
  o += (hash12(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.012 * o;
  return o;
}
`;
