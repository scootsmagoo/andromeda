/**
 * Three surfaces of the public buildings: stone in just the colour it was asked for and floodlit from its foot after dark, black
 * glass with light running in its seams, and a front made of lamps that move. Part of the city's one prism material.
 */
export const CIVIC_GLSL = /* glsl */ `
void civicSkin(int sk, vec3 vp, vec3 V, vec3 N, vec3 T, vec3 up, float u, float y, float H, float seed, vec2 fw, float fp, float near, float night, float ao, bool top, vec4 d0, vec4 d1, vec4 d2) {
  float foot = max(vG.z, 0.0), ys = y - foot; bool square = vI.y < 160.0; vec3 lampC = mix(uCLight, vec3(1.0, 0.8, 0.55), 0.7);
  if (sk == 19) {
    if (top) {
      vec2 g = vG.xy, s = vec2(1.5, 0.75), q = g / s; q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = (fract(q) - 0.5) * s; float a = h1(floor(q) + 64.0, seed);
      vec4 e0 = texture2D(uDetail, g / 11.0 + seed), e1 = texture2D(uDetail, g / 2.1); float seam = 1.0 - cbox(f, s * 0.5 - 0.012, fw + 0.002), rim = square ? min(vI.z - abs(g.x), vI.w - abs(g.y)) : 9.0;
      gAlb = vT.rgb * (0.88 + 0.16 * a * near) * (0.7 + 0.34 * e0.r + 0.24 * e1.r) * (1.0 - 0.35 * seam * near); gAlb *= mix(1.14, 1.0, smoothstep(0.1, 0.14, rim)) * mix(1.0, 0.82, band(rim, 0.13, 0.17, 0.02) * near);
      gRo = 0.72; gEmit = gAlb * lampC * night * 0.12; return;
    }
    vec3 wall = vT.rgb * (0.84 + 0.32 * d0.r); if (H - foot > 0.8) {
      // Big smooth blocks, close joints: what one builds with to be looked at.
      vec2 s = vec2(2.2, 0.9), q = vec2(u, ys) / s; q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = (fract(q) - 0.5) * s, e = smoothstep(s * 0.5 - 0.05, s * 0.5 - 0.01, abs(f)) * sign(f); float show = 1.0 - smoothstep(0.08, 0.35, fp), seam = 1.0 - cbox(f, s * 0.5 - 0.013, fw + 0.004);
      wall *= mix(1.0, (0.9 + 0.17 * h1(floor(q) + 64.0, seed)) * (1.0 - 0.4 * seam) * (0.9 + 0.2 * d2.r), show); gN = normalize(gN + (T * e.x + up * e.y) * 0.4 * show + (T * (d2.g - 0.5) + up * (d2.b - 0.5)) * 0.16 * near);
    }
    float streak = texture2D(uDetail, vec2(u / 5.3, y / 41.0) + seed * 5.0).r; wall *= 1.0 - 0.2 * smoothstep(0.52, 0.68, streak) * near;
    // Lamps at its feet, every few metres, throwing light up the wall in tongues.
    float up_ = exp(-ys / 6.5), tongue = 0.55 + 0.45 * cos(u * 1.0472), over = H - foot > 2.4 ? 1.0 : 0.35; gRo = 0.8; gAlb = wall * mix(ao, 1.0, 0.5);
    gEmit = wall * lampC * night * (0.07 + over * 0.5 * up_ * mix(1.0, tongue, smoothstep(0.0, 4.0, ys) * 0.7)); return;
  }
  if (sk == 20) {
    // Seams run level and upright; packets of light travel along both, slowly along and quickly up.
    vec2 g = top ? vG.xy : vec2(u, ys); float t = uClock, lw = 0.035;
    float ry = g.y / 1.2, iy = floor(ry + 0.5), dy = abs(ry - iy) * 1.2, wy = max(fw.y, 0.012), ly = clamp((lw - dy) / wy + 0.5, 0.0, 1.0) * min(1.0, lw * 2.4 / wy);
    float hy = h1(vec2(iy, 3.0), seed), run = g.x + (hy - 0.5) * 7.0 * t, seg = step(0.52, h1(vec2(mod(floor(run / 3.1), 512.0), iy + 9.0), seed)) * smoothstep(0.0, 0.2, fract(run / 3.1)); 
    float rx = g.x / 3.6, ix = floor(rx + 0.5), dx = abs(rx - ix) * 3.6, wx = max(fw.x, 0.012), lx = clamp((lw * 1.5 - dx) / wx + 0.5, 0.0, 1.0) * min(1.0, lw * 3.6 / wx);
    float hx = h1(vec2(ix + 40.0, 5.0), seed), climb = fract(g.y / 46.0 - t * (0.16 + 0.12 * hx) + hx), pulse = 0.12 + 2.6 * pow(climb, 14.0);
    float mean = smoothstep(0.35, 1.2, fp); vec3 tone = vT.rgb, hot = mix(tone, vec3(1.0), 0.35);
    vec3 e = tone * ly * seg * step(0.3, hy) * 2.2 + hot * lx * pulse * 3.0;
    e += tone * mean * (0.05 + 0.10 * pow(climb, 10.0) * 2.0); if (top) e *= 0.35;
    float haze = texture2D(uDetail, g / 9.0 + vec2(0.0, -t * 0.012) + seed).r; e += tone * 0.02 * smoothstep(0.45, 0.7, haze);
    float F = 0.05 + 0.95 * pow(1.0 - clamp(-dot(V, N), 0.0, 1.0), 5.0); vec3 r = reflect(V, N);
    gAlb = vec3(0.012, 0.014, 0.017); gRo = 0.12; gMe = 0.0; gRef = 0.25; gSoft = 0.3;
    gEmit = e * mix(0.5, 1.0, night) + F * mirror(r, vp, u, y, seed, fp, length(vp), T, up, N, gDay) * (top ? 0.4 : 1.0); return;
  }
  // Lamps on a grid, each told what to do by a pattern that crosses the whole front; the pattern changes every so often.
  vec2 g = top ? vG.xy : vec2(u, y), cell = vec2(0.5), id = floor(g / cell), f = fract(g / cell) - 0.5, c = (id + 0.5) * cell; float t = uClock, e0 = t / 14.0 + seed * 7.0, k0 = floor(e0), mixk = smoothstep(0.94, 1.0, fract(e0)), v = 0.0, hue = 0.0;
  for (int i = 0; i < 2; i++) {
    float k = mod(k0 + float(i), 5.0), a = 0.0;
    if (k < 1.0) a = pow(0.5 + 0.5 * sin(c.y * 0.55 - t * 3.2 + 0.7 * sin(c.x * 0.35)), 3.0);
    else if (k < 2.0) a = smoothstep(0.55, 0.75, fract((c.y + abs(mod(c.x, 12.0) - 6.0) * 1.2) / 6.0 - t * 0.5));
    else if (k < 3.0) a = step(mod(c.y, 24.0), 3.0 + 18.0 * abs(sin(t * (0.7 + 0.6 * h1(vec2(floor(c.x / 1.5), 2.0), seed)) + floor(c.x / 1.5) * 1.7)));
    else if (k < 4.0) a = pow(0.5 + 0.5 * sin(length(vec2(c.x, c.y - 26.0)) * 0.6 - t * 3.0), 4.0);
    else a = step(0.72, h1(vec2(mod(id.x, 512.0), mod(id.y, 512.0)) + floor(t * 3.0 + 9.0 * h1(mod(id, 512.0), seed)), seed));
    v = mix(v, a, i == 0 ? 1.0 : mixk);
  }
  hue = 0.5 + 0.5 * sin(c.y * 0.07 + c.x * 0.05 + t * 0.35 + seed * 20.0);
  vec3 a_ = vT.rgb, b_ = mix(vT.brg, vec3(1.0, 0.75, 0.3), 0.35), col = mix(a_, b_, hue); float far = smoothstep(0.12, 0.4, fp), bulb = mix(smoothstep(0.34, 0.2, length(f)) * 2.6, 1.0, far);
  gAlb = vec3(0.03) + 0.02 * d2.r; gRo = 0.35; gEmit = col * (0.05 + v * bulb) * mix(1.1, 1.5, night) * (top ? 0.3 : 1.0);
}
`;
