/**
 * What the peoples' skin, scales, bark and shell look like close to. Added to the shader in figures.ts where KIN is set. Patterns go by where a point is on
 * the pattern of the body, so they stay put as it moves, and go out of the way once they are finer than a pixel.
 */
export const KIN_VERT = /* glsl */ `
  attribute vec4 aKin; uniform float uHeadK, uTimeK; varying vec3 vHeadAt; varying vec4 vKin; flat varying vec4 vOwn;
  // Theirs or not: bits against which of four heads and which of four sets of things to wear.
  bool kinHas(float sort) { int m = int(aKin.x + 0.5), a = m & 15, b = m >> 4, s = int(sort + 0.5), i = s & 3, j = s >> 2; return (a == 0 || ((a >> i) & 1) == 1) && (b == 0 || ((b >> j) & 1) == 1); }
  void kinShape(inout vec3 p, vec4 who, float luck, vec3 head) {
    float t = uTimeK + luck * 97.0, w = aKin.z / 255.0; vHeadAt = (p - head) / uHeadK; vKin = aKin / 255.0; vOwn = vec4(who.z, who.w, luck, who.y);
    p.y -= who.w * aKin.w / 255.0 * 0.013 * uHeadK; p.z += who.w * aKin.w / 255.0 * 0.004 * uHeadK;
    p += w * vec3(sin(t * 1.7 + p.y * 9.0) + 0.4 * sin(t * 4.3 + p.x * 23.0), 0.3 * sin(t * 2.9 + p.z * 17.0), cos(t * 1.3 + p.x * 11.0) + 0.4 * sin(t * 3.7 + p.y * 19.0)) * 0.007;
  }`;
export const KIN_PARS = /* glsl */ `
  #define uKin KIN
  uniform float uPlain; uniform vec4 uMouth; uniform vec3 uGlowA, uGlowB; varying vec3 vHeadAt; varying vec4 vKin; flat varying vec4 vOwn;
  float gRough, gHigh, gMetal, gRim; vec3 gLight;
  vec3 hash33(vec3 p) { p = fract(p * vec3(0.1031, 0.1130, 0.1137)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  /** Nearest of a scatter of points: how far, how far from the edge of its cell, and a number of its own. */
  vec3 cells(vec3 x) {
    vec3 i = floor(x), f = x - i; float a = 9.0, b = 9.0, id = 0.0;
    for (int n = 0; n < 27; n++) { vec3 g = vec3(float(n % 3 - 1), float((n / 3) % 3 - 1), float(n / 9 - 1)), o = hash33(i + g), r = g + 0.15 + o * 0.7 - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = o.x; } else if (d < b) b = d; }
    a = sqrt(a); return vec3(a, sqrt(b) - a, id);
  }
  float ridge(vec3 p) { return 1.0 - abs(2.0 * lump(p) - 1.0); }
  /** The bare parts of them. */
  vec3 kinHide(float px) {
    vec3 p = vRest, q = vHeadAt, base = vSkin.rgb, sec = vHair.rgb, c = base; float luck = vOwn.z, back = smoothstep(-0.05, 0.06, p.z), top = smoothstep(-0.02, 0.1, q.y) * step(-0.14, q.y);
    if (uKin == 0) {
      // Wet, dark above and pale below, with a row of spots nobody else has.
      float n = lump(p * 11.0 + luck * 40.0), pale = smoothstep(0.02, -0.06, q.y) * smoothstep(0.03, -0.03, q.z) * step(-0.2, q.y); c = mix(base * 1.25, base * 0.62, clamp(back * 0.6 + top * 0.5, 0.0, 1.0)); c = mix(c, mix(base, vec3(0.75, 0.7, 0.55), 0.6), pale * 0.8);
      float s = lump(p * vec3(34.0, 30.0, 34.0) + luck * 90.0); c = mix(c, sec * 0.75, smoothstep(0.66, 0.74, s) * (0.35 + 0.65 * back) * (1.0 - pale)); c = mix(c, base * 0.3, smoothstep(0.62, 0.7, n) * 0.55 * (1.0 - pale));
      float slit = smoothstep(0.0045, 0.0015, abs(fract((q.y + abs(q.x) * 0.3) / 0.016) - 0.5) * 0.016) * smoothstep(-0.1, -0.09, q.y) * smoothstep(-0.02, -0.034, q.y) * step(0.0, q.z + 0.02) * smoothstep(0.07, 0.05, q.z); c = mix(c, sec * 0.35, slit * 0.8);
      gHigh = 0.0004 * lump(p * 260.0) - 0.0012 * slit; gRough = 0.3 + 0.18 * n; gRim = 0.6;
    } else if (uKin == 1) {
      vec3 k = cells(p * 17.0 + 0.35 * lump(p * 30.0)); float on = smoothstep(0.5, 0.12, px * 17.0), deepness = smoothstep(0.3, 0.62, lump(p * 9.0 + 3.0)), crack = mix(1.0, mix(0.55, 0.0, deepness) + (1.0 - mix(0.55, 0.0, deepness)) * smoothstep(0.0, 0.085, k.y), on), n = lump(p * 60.0) * 0.6 + lump(p * 170.0) * 0.4;
      c = base * mix(1.0, 0.72 + 0.6 * k.z, on) * (0.75 + 0.5 * n); c = mix(base * 0.3, c, crack); c = mix(c, c * vec3(1.25, 1.05, 0.8), smoothstep(0.55, 0.8, lump(p * 7.0 + luck * 30.0)));
      // Some of them still have the fire they were made in.
      float hot = smoothstep(0.62, 0.7, luck); gLight += vec3(1.0, 0.22, 0.03) * (1.0 - crack) * hot * on * 0.55 * smoothstep(0.4, 0.62, lump(p * 6.0));
      gHigh = 0.0035 * crack + 0.0012 * n; gRough = 0.86;
    } else if (uKin == 2) {
      // Down, laid one way, and a mask round the eyes.
      float n = lump(vec3(p.x * 160.0, p.y * 46.0, p.z * 160.0)), eye = length((vec3(abs(q.x), q.yz) - vec3(0.036, 0.06, -0.052)) * vec3(1.0, 1.0, 0.8)), body = step(q.y, -0.15); c = base * (0.72 + 0.5 * n); c = mix(c, sec * 0.7, smoothstep(0.046, 0.034, eye) * (luck > 0.4 ? 1.0 : 0.0)); c = mix(c, vec3(0.03), smoothstep(0.029, 0.0255, eye));
      c = mix(c, mix(base, vec3(0.85, 0.8, 0.7), 0.7) * (0.8 + 0.3 * n), smoothstep(0.03, -0.03, q.y) * smoothstep(0.02, -0.02, q.z) * (1.0 - body) * 0.8);
      float leg = step(p.y, 0.36); vec3 k = cells(p * vec3(52.0, 64.0, 52.0)); c = mix(c, vec3(0.42, 0.27, 0.1) * (0.6 + 0.55 * k.z) * mix(1.0, smoothstep(0.0, 0.14, k.y), 0.7), leg); gHigh = mix(0.0009 * n, 0.0012 * smoothstep(0.0, 0.2, k.y), leg); gRough = mix(0.88, 0.5, leg);
    } else if (uKin == 3) {
      float f = 62.0; vec3 k = cells(p * vec3(f, f * 0.72, f)); float on = smoothstep(0.55, 0.15, px * f), belly = smoothstep(-0.01, -0.05, q.y) * smoothstep(0.03, -0.05, q.z);
      float band = smoothstep(0.52, 0.62, lump(vec3(p.x * 5.0, p.y * 16.0, p.z * 16.0) + luck * 50.0)); c = mix(base, base * 0.42, band * (0.45 + 0.55 * back)); c = mix(c, sec * 0.8, smoothstep(0.6, 0.72, lump(p * 14.0 + 7.0)) * 0.5 * (1.0 - belly)); c = mix(c, mix(base, vec3(0.8, 0.7, 0.45), 0.65), belly * 0.85);
      c *= mix(1.0, (0.7 + 0.5 * k.z) * mix(0.42, 1.0, smoothstep(0.02, 0.2, k.y)) * (1.18 - 0.4 * k.x), on); gHigh = 0.0022 * (smoothstep(0.0, 0.32, k.y) - k.x * 0.5) * on; gRough = 0.46; gRim = 0.25;
    } else if (uKin == 4) {
      float n = lump(p * 9.0 + luck * 30.0), face = smoothstep(0.07, 0.02, length((vec3(abs(q.x), q.yz) - vec3(0.032, 0.03, -0.075)) * vec3(0.9, 0.75, 0.8))); c = mix(base * 0.72, base * 1.05, n); c = mix(c, mix(base, vec3(0.75, 0.72, 0.9), 0.55), face); c = mix(c, base * 0.5, top * back * 0.5);
      // Freckles that keep a little of the day.
      vec3 k = cells(p * 34.0 + luck * 20.0); float dot1 = smoothstep(0.17, 0.09, k.x) * step(0.62, k.z) * smoothstep(0.7, 0.3, px * 34.0) * (1.0 - face); gLight += mix(uGlowA, uGlowB, step(0.5, luck)) * dot1 * 0.85; c = mix(c, uGlowB * 0.5, dot1 * 0.5);
      gHigh = 0.0004 * lump(p * 300.0); gRough = 0.66; gRim = 1.0;
    } else if (uKin == 5) {
      // Bark goes up and down, and splits; lichen gets into it.
      vec3 w = p + 0.012 * vec3(lump(p * 20.0), 0.0, lump(p * 20.0 + 9.0)); float a = ridge(vec3(w.x * 46.0, w.y * 6.0, w.z * 46.0)), b = ridge(vec3(w.x * 120.0, w.y * 22.0, w.z * 120.0) + 5.0), on = smoothstep(0.016, 0.004, px), g = mix(0.55, a * 0.65 + b * 0.35, on), face = smoothstep(0.03, -0.05, q.z) * smoothstep(-0.12, -0.08, q.y) * step(-0.16, q.y); float heart = face * smoothstep(0.075, 0.055, abs(q.x) + max(0.0, -q.y) * 0.25); vec3 pale = mix(base * 1.7, vec3(0.42, 0.27, 0.12), 0.6) * (0.72 + 0.4 * lump(vec3(w.x * 150.0, w.y * 14.0, w.z * 60.0))) * (1.0 - 0.35 * smoothstep(0.6, 0.9, ridge(vec3(w.x * 60.0, w.y * 7.0, 2.0))));
      c = base * mix(1.45, 0.4, g); c = mix(c, pale, heart); g = mix(g, 0.5, heart); c = mix(c, vec3(0.2, 0.3, 0.08) * (0.7 + 0.6 * b), smoothstep(0.58, 0.74, lump(p * 17.0 + luck * 60.0) * 0.7 + lump(p * 60.0) * 0.3) * 0.6 * (1.0 - heart * 0.85)); gHigh = -0.004 * g; gRough = 0.92;
    } else if (uKin == 6) {
      float n = lump(p * 26.0 + luck * 9.0), seg = abs(fract(p.y / 0.052) - 0.5); c = mix(base * 0.8, base * 1.5, n); c = mix(c, sec * 0.7, smoothstep(0.42, 0.7, lump(vec3(p.x * 8.0, p.y * 30.0, p.z * 8.0) + luck * 20.0)) * 0.6); c *= smoothstep(0.0, 0.05, seg); gHigh = 0.0015 * smoothstep(0.0, 0.08, seg); gRough = 0.3; gRim = 0.8;
    }
    return c;
  }
  vec3 painted(vec3 base, float px) {
    // Paint, chipped where it meets the world, and what is under it.
    float n = lump(vRest * 34.0) * 0.55 + lump(vRest * 120.0) * 0.45, edge = smoothstep(0.075, 0.0, min(min(vUvF.x, 1.0 - vUvF.x), min(vUvF.y, 1.0 - vUvF.y))), chip = smoothstep(0.62, 0.7, n + edge * 0.2) * (0.35 + 0.65 * smoothstep(0.3, 0.8, vOwn.z)); vec3 c = base * (0.85 + 0.22 * lump(vRest * 9.0));
    c = mix(c, vec3(0.16, 0.15, 0.14), chip); gMetal = chip * 0.6; gRough = mix(0.42, 0.55, n); c *= 1.0 - 0.28 * smoothstep(0.5, 0.75, lump(vRest * vec3(16.0, 5.0, 16.0) + 3.0)); return c;
  }
  vec3 kinLook(int part, vec3 t, float a, float px) {
    vec3 c = t, sec = vHair.rgb; float luck = vOwn.z; gRough = -1.0; gHigh = 0.0; gMetal = 0.0; gRim = 0.0; gLight = vec3(0.0); gSkin = 0.0; gCloth = 0.0;
    if (part == 1 || part == 2) {
      // Their own weavers: the fold and the thread are the tailor's, the colour and the border are not.
      vec4 d = part == 1 ? vTop : vLow; float g = clamp((grey(t) + 0.02) / (d.w + 0.02), 0.25, 2.2), y = vRest.y; if (uPlain > 0.5) a = 1.0; bool jeans = part == 1 && (a < 0.5 || uKin == 7) && uKin != 5 && vRest.y < (uKin == 1 ? 0.66 : 0.92); if (jeans) d = vLow; c = d.rgb * (uKin == 5 && part == 1 ? 0.8 + 0.2 * min(g, 1.4) : 0.42 + 0.58 * g); gCloth = 1.0; vec3 e = vTrim.rgb * (0.5 + 0.5 * g); float far = smoothstep(0.02, 0.006, px);
      if (uKin == 0) { float w = y + 0.012 * sin(atan(vRest.x, -vRest.z) * 14.0); c = mix(c, e, part == 1 ? smoothstep(0.3, 0.36, abs(fract(w / 0.17) - 0.5)) * smoothstep(1.02, 0.86, y) : 0.0); }
      else if (uKin == 1) c = mix(c, e, part == 1 ? step(abs(abs(vRest.x) - 0.17), 0.014) * 0.8 : 0.0);
      else if (uKin == 2) { float w = fract((y * 0.75 + vRest.x * 0.6) / 0.21); c = mix(c, e, part == 1 ? step(0.62, w) * step(w, 0.86) : 0.0); }
      else if (uKin == 3) { vec2 u = vec2(atan(vRest.x, -vRest.z) * 7.0, y / 0.062); vec2 f = abs(fract(u) - 0.5); float tile = smoothstep(0.02, -0.02, f.x + f.y - 0.33), rowOf = step(0.6, fract(floor(u.y) / 6.0 + 0.01)); c = mix(c, e, part == 1 ? max(tile * rowOf * far, rowOf * 0.32 * (1.0 - far)) : 0.0); }
      else if (uKin == 4) { vec3 k = cells(vRest * 19.0 + luck * 9.0); float s = smoothstep(0.15, 0.07, k.x) * step(0.45, k.z) * far; c = mix(c, e, s * 0.6); gLight += uGlowB * s * 0.35; c = mix(c, e, part == 1 ? smoothstep(0.42, 0.44, abs(fract(y / 0.5) - 0.5)) * 0.8 : 0.0); }
      else if (uKin == 5) { float w = atan(vRest.x, -vRest.z) * 3.2 + 0.5 * sin(y * 5.0), rib = abs(fract(w) - 0.5), side1 = abs(fract(y * 9.0 + rib * 2.6) - 0.5); c *= 0.8 + 0.4 * lump(vec3(vRest.x * 40.0, y * 7.0, vRest.z * 40.0)); c = mix(c, e, part == 1 ? max(smoothstep(0.035, 0.012, rib), smoothstep(0.06, 0.02, side1) * 0.55) * far * smoothstep(1.35, 0.95, y) : 0.0); }
      else if (uKin == 6) { vec2 u = vec2(atan(vRest.x, -vRest.z) * 5.0, y * 26.0), r = vec2(1.0, 1.732), hA = mod(u, r) - r * 0.5, hB = mod(u - r * 0.5, r) - r * 0.5, h6 = dot(hA, hA) < dot(hB, hB) ? hA : hB; h6 = abs(h6); float e6 = 0.5 - max(dot(h6, vec2(0.5, 0.866)), h6.x); c = mix(c, e, part == 1 ? smoothstep(0.09, 0.04, e6) * far * 0.85 : 0.0); }
      else c = mix(c, e, part == 1 ? step(abs(y - 1.22), 0.022) : 0.0);
      c = mix(part == 2 || jeans || (uKin == 5 && vRest.y < 1.05) ? c : mix(e, t, 0.35), c, a); return c;
    }
    bool hide = part == 0 || part == ${10};
    if (hide) {
      gSkin = 1.0; c = kinHide(px); if (part == 0) c *= 0.7 + 0.3 * clamp(grey(t) * 2.4, 0.4, 1.4);
      // Lips, or where they would be.
      vec3 q = vHeadAt; float ml = uMouth.x + uMouth.y * q.x * q.x, on = step(q.z, 0.0) * smoothstep(uMouth.z, uMouth.z * 0.8, abs(q.x)) * step(-0.12, q.y); if (on > 0.0) { float w = uMouth.w * (1.0 - 0.5 * abs(q.x) / uMouth.z) + vOwn.y * 0.007 * (1.0 - pow(abs(q.x) / uMouth.z, 2.0)), d = abs(q.y - ml + vOwn.y * 0.004); float in1 = smoothstep(w + 0.0012, w, d) * on; c = mix(c * (1.0 - 0.35 * smoothstep(0.008, 0.0, d) * on), vec3(0.02, 0.008, 0.01), in1); gHigh -= in1 * 0.002; }
    } else if (part == 11) { float n = lump(vRest * 70.0); c = sec * (0.7 + 0.55 * n); gRough = 0.62; if (uKin == 5) { float rib = smoothstep(0.1, 0.0, abs(vUvF.x - 0.5)); c = mix(sec * (0.55 + 0.75 * fract(luck * 7.0 + floor(vRest.x * 31.0) * 0.37 + floor(vRest.y * 27.0) * 0.61)), sec * 1.6, rib * 0.6); } if (uKin == 0) gRough = 0.32; }
    else if (part == 12) {
      if (uKin == 6) { float n = lump(vec3(vRest.x * 9.0, vRest.y * 9.0, vRest.z * 9.0) + luck * 9.0); c = mix(vSkin.rgb * 0.9, sec * 0.95, smoothstep(0.35, 0.72, n)); c *= 0.75 + 0.35 * smoothstep(0.0, 0.12, abs(fract(vUvF.y * 5.0) - 0.5)); c = mix(c, sec * 1.3, smoothstep(0.1, 0.02, min(vUvF.x, 1.0 - vUvF.x)) * 0.5); gRough = 0.22; gRim = 1.0; }
      else if (uKin == 5 || uKin == 1) { c = kinHide(px) * (uKin == 1 ? 1.25 : 0.85); gRough = uKin == 1 ? 0.62 : 0.9; }
      else { float n = lump(vec3(vRest.x * 90.0, vRest.y * 20.0, vRest.z * 90.0)); c = mix(vec3(0.05, 0.04, 0.032), uKin == 2 ? vec3(0.62, 0.42, 0.13) : vec3(0.32, 0.25, 0.15), uKin == 2 ? 0.55 + 0.45 * step(0.35, luck) - 0.5 * smoothstep(0.5, 1.0, vUvF.y) : smoothstep(0.9, 0.1, vUvF.y)) * (0.75 + 0.5 * n); gRough = 0.34; }
    }
    else if (part == 13) {
      vec2 e = vUvF * 2.0 - 1.0; float r = length(e), ang = atan(e.y, e.x), lid = 0.0; vec3 iris = vec3(0.0), white = vec3(0.0); float ri = 0.62, rp = 0.3, pup;
      if (uKin == 0) { iris = mix(vec3(0.75, 0.48, 0.08), vec3(0.62, 0.65, 0.2), step(0.5, luck)); white = iris * 0.45; ri = 0.7; pup = smoothstep(0.03, -0.03, max(abs(e.y) - 0.11 - 0.1 * abs(e.x), abs(e.x) - 0.42)); lid = 0.74; }
      else if (uKin == 1) { iris = vec3(1.0, 0.45, 0.08); white = vec3(0.03, 0.02, 0.015); ri = 0.62; pup = smoothstep(0.2, 0.14, r); lid = 0.3; gLight += iris * smoothstep(0.62, 0.2, r) * (1.0 - pup) * 0.55; }
      else if (uKin == 2) { iris = mix(vec3(0.85, 0.36, 0.03), vec3(0.85, 0.72, 0.12), step(0.55, luck)); white = vec3(0.02); ri = 0.72; pup = smoothstep(0.34, 0.31, r); lid = 0.52; }
      else if (uKin == 3) { iris = mix(vec3(0.72, 0.55, 0.06), vec3(0.25, 0.6, 0.2), step(0.6, luck)); white = iris * 0.35; ri = 0.74; pup = smoothstep(0.03, -0.02, abs(e.x) - 0.12 * sqrt(max(0.0, 1.0 - e.y * e.y * 2.6))); lid = 0.5; }
      else if (uKin == 4) { iris = mix(vec3(0.07, 0.03, 0.22), vec3(0.02, 0.1, 0.16), step(0.5, luck)); white = vec3(0.008, 0.007, 0.02); ri = 0.84; pup = smoothstep(0.5, 0.4, r); lid = 0.9; gLight += mix(uGlowA, uGlowB, step(0.5, luck)) * smoothstep(0.12, 0.0, abs(r - 0.66)) * 0.13; }
      else if (uKin == 5) { iris = mix(vec3(0.72, 0.82, 0.2), vec3(0.95, 0.6, 0.12), step(0.5, luck)); white = iris * 0.6; ri = 0.95; pup = 0.6 * smoothstep(0.24, 0.05, r); lid = 0.26; gLight += iris * (1.0 - pup) * 0.45; }
      else if (uKin == 7) {
        // A lamp behind glass, that narrows when it is thinking.
        float ring = smoothstep(0.1, 0.0, abs(r - 0.62)), core = smoothstep(0.42, 0.3, r) * (1.0 - vOwn.x); c = mix(vec3(0.012, 0.014, 0.018), vec3(0.09, 0.095, 0.1), smoothstep(0.86, 0.92, r)); gLight += sec * (core * 1.7 + ring * 0.35 * (1.0 - vOwn.x) + 0.1 * smoothstep(0.9, 0.2, r)); c += sec * core * 0.4; gRough = 0.08; return c; }
      else { // Hexagons, a few hundred of them, each with its own idea of what is going on.
        vec2 u = e * 13.0, s = vec2(1.0, 1.732), hA = mod(u, s) - s * 0.5, hB = mod(u - s * 0.5, s) - s * 0.5, h6 = dot(hA, hA) < dot(hB, hB) ? hA : hB; float on = smoothstep(0.5, 0.2, length(fwidth(u))), e6 = 0.5 - max(dot(abs(h6), vec2(0.5, 0.866)), abs(h6).x); vec3 deep = mix(vec3(0.12, 0.03, 0.01), vec3(0.02, 0.09, 0.07), step(0.5, luck)); float band = smoothstep(0.35, 0.9, sin(e.y * 7.0 + luck * 6.0) * 0.5 + 0.5);
        c = mix(deep, sec * 0.55, band * 0.55) * mix(1.0, 0.55 + 0.75 * smoothstep(0.02, 0.2, e6), on); c = mix(c, vec3(0.02), smoothstep(0.93, 1.0, r)); gRough = 0.12; gRim = 1.6; gHigh = 0.0005 * smoothstep(0.0, 0.25, e6) * on; return c; }
      float fibre = 0.75 + 0.5 * lump(vec3(cos(ang) * 9.0, sin(ang) * 9.0, r * 3.0 + luck * 9.0)); c = mix(white, iris * fibre * (1.15 - 0.5 * r), smoothstep(ri + 0.04, ri - 0.04, r)); c = mix(c, vec3(0.03), smoothstep(0.05, 0.0, abs(r - ri)) * 0.7); c = mix(c, vec3(0.004), pup); gRough = 0.06;
      float up = mix(lid, -0.95, vOwn.x) - 0.16 * e.x * e.x, low = -mix(uKin == 4 ? 0.95 : uKin == 5 ? 0.42 : uKin == 1 ? 0.6 : 0.82, 0.92, vOwn.x) + 0.2 * e.x * e.x, shut = max(smoothstep(up - 0.03, up + 0.03, e.y), smoothstep(low + 0.03, low - 0.03, e.y));
      c *= 1.0 - 0.45 * smoothstep(up - 0.35, up, e.y); gLight *= 1.0 - shut;
      if (shut > 0.0) { c = mix(c, vSkin.rgb * (uKin == 5 ? 0.8 : 0.62) * (0.8 + 0.3 * lump(vRest * 200.0)), shut); gRough = mix(gRough, 0.5, shut); } else { vec2 g = e - vec2(-0.26, 0.34); float spot = smoothstep(uKin == 4 ? 0.15 : 0.12, 0.05, length(g)) + 0.4 * smoothstep(0.07, 0.03, length(e - vec2(0.3, -0.3))); c = mix(c, vec3(0.85, 0.9, 1.0), spot * 0.85); }
    }
    else if (part == 14) { float n = lump(vRest * 80.0); c = uKin == 1 || uKin == 7 ? vec3(0.2, 0.2, 0.21) : uKin == 0 ? vec3(0.42, 0.33, 0.16) : uKin == 6 ? vec3(0.78, 0.42, 0.06) : vec3(0.72, 0.46, 0.13); c *= 0.7 + 0.5 * n; gMetal = uKin == 0 || uKin == 6 ? 0.0 : 0.55; gRough = uKin == 0 ? 0.8 : 0.3; }
    else if (part == 15) { float n = lump(vRest * 130.0); c = vTrim.rgb * (0.78 + 0.35 * n); gCloth = 1.0; gRough = uKin == 7 ? 0.5 : 0.85; float hem = smoothstep(0.92, 0.94, vUvF.y); c = mix(c, sec * 0.8, hem * (uKin == 7 ? 0.0 : 0.8)); if (uKin == 3) { vec2 f = abs(fract(vec2(vUvF.x * 24.0, vUvF.y * 7.0)) - 0.5); c = mix(c, vTop.rgb, smoothstep(0.03, -0.03, f.x + f.y - 0.3) * 0.8 * step(vUvF.y, 0.92)); } if (uKin == 4) { float s = smoothstep(0.02, 0.0, abs(vUvF.y - 0.86)); gLight += uGlowB * s * 0.4; } }
    else if (part == 16) { vec3 g = uKin == 7 ? sec * 1.2 : mix(uGlowA, uGlowB, step(0.5, luck)); c = g * 0.5; gLight += g * (uKin == 7 ? 1.7 : 1.15) * (uKin == 7 ? 0.85 + 0.15 * vOwn.y + 0.12 * sin(uTimeK * 1.7 + luck * 60.0) : 1.0); gRough = 0.3; if (uKin == 7 && vOwn.x > 0.5) gLight *= 0.2; }
    else if (part == 18) {
      float across = abs(vUvF.x - 0.5) * 2.0, up = vUvF.y;
      if (uKin == 2 || uKin == 6) { float barb = 0.8 + 0.3 * sin((across * 0.9 + up * 9.0) * 26.0) * smoothstep(0.012, 0.003, px); c = mix(vSkin.rgb * 0.9, sec, smoothstep(0.1, 0.45, up)) * barb; c = mix(c, vec3(0.03, 0.025, 0.03), smoothstep(0.78, 0.86, up) * 0.85); c = mix(c, vec3(0.8, 0.78, 0.7) * 0.8, smoothstep(0.09, 0.03, across)); float eye1 = length(vec2(across * 0.35, up - 0.68)); c = mix(c, vTrim.rgb * 1.2, smoothstep(0.1, 0.07, eye1) * step(0.5, fract(luck * 3.0))); gRough = 0.6; gRim = 0.4; }
      else if (uKin == 3) { float ray = abs(fract(vUvF.x * 11.0) - 0.5); c = mix(vSkin.rgb * 0.9, sec, smoothstep(0.15, 0.7, up)); c = mix(c, sec * 0.35, smoothstep(0.1, 0.0, abs(up - 0.72)) * 0.8); c = mix(c, vec3(0.85, 0.75, 0.4), smoothstep(0.9, 0.97, up) * 0.6); c *= 0.75 + 0.45 * smoothstep(0.0, 0.3, ray); gRough = 0.55; }
      else if (uKin == 4) { float vein = ridge(vec3(vUvF * vec2(7.0, 11.0), luck * 9.0)); c = mix(vec3(0.42, 0.22, 0.38), vSkin.rgb * 1.1, across * 0.7) * (0.75 + 0.35 * vein); gLight += uGlowA * smoothstep(0.8, 0.95, vein) * 0.12; gRough = 0.6; }
      else { float ray = 0.75 + 0.35 * sin(vUvF.x * 90.0 + up * 6.0) * smoothstep(0.02, 0.005, px); c = mix(vSkin.rgb, sec, smoothstep(0.05, 0.6, up)) * ray; c = mix(c, sec * 1.35, smoothstep(0.88, 1.0, up) * 0.6); gRough = uKin == 5 ? 0.7 : 0.34; gRim = 0.7; }
    }
    else if (part == 19) c = painted(vSkin.rgb, px);
    else if (part == 20) { float n = lump(vRest * 50.0); c = uKin == 7 ? vec3(0.02, 0.021, 0.025) * (0.8 + 0.5 * n) : vec3(0.07, 0.038, 0.02) * (0.7 + 0.7 * n); gRough = uKin == 7 ? 0.32 : 0.75; if (uKin == 7) c += vec3(0.012) * step(0.5, fract(vRest.y * 80.0)) * smoothstep(0.004, 0.001, px); }
    return c * (0.35 + 0.65 * vKin.y);
  }`;
export const KIN_ROUGH = /* glsl */ `if (gRough >= 0.0) roughnessFactor = mix(gRough, 0.24, gWet * 0.8);`;
/** Bumps from a height in metres, and metal where there is some. */
export const KIN_NORMAL = /* glsl */ `
  { metalnessFactor = max(metalnessFactor, gMetal * (1.0 - gWet)); vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition), r1 = cross(b, normal), r2 = cross(normal, a); float d = dot(a, r1); vec2 g = vec2(dFdx(gHigh), dFdy(gHigh)); vec3 k = sign(d) * (g.x * r1 + g.y * r2); vec3 m = max(abs(d), 1e-12) * normal - k * smoothstep(0.012, 0.002, length(a) + length(b)); float l = dot(m, m);
    // One pixel that is not a number puts out everything round it, so nothing gets past here that is not a direction.
    normal = l > 1e-30 && l < 1e30 ? m * inversesqrt(l) : normalize(vViewPosition); }`;
export const KIN_EMIT = /* glsl */ `
  { vec3 V = normalize(vViewPosition); float f = pow(1.0 - saturate(dot(normal, V)), 3.0); totalEmissiveRadiance += gLight * (1.0 - gWet) * uGain * 1.6; totalEmissiveRadiance += skyAt(-vViewPosition, normal) * f * gRim * 0.12 * mix(diffuseColor.rgb * 2.0 + 0.1, vec3(1.0), 0.3); }`;
