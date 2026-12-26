/** Wounds left on a world by the Quiet Engines. Shared by the ground and by the water, cloud and air over it. */
export const SCARS = 4;

/** Colour of rock by how hot it is: 0 cold, 1 bright orange, 2 and up nearly white. */
export const scarFireGlsl = 'vec3 scarFire(float t) { t = max(t, 0.0); return vec3(t * (1.0 + t), t * t * (0.24 + 0.5 * t), t * t * t * (0.03 + 0.26 * t)); }';
export const SCAR_PARS = /* glsl */ `
uniform int uScarN; uniform vec4 uScar[${SCARS}]; // direction in planet axes, crater size as an angle
uniform vec4 uScarHeat;
${scarFireGlsl}
`;

/** Needs CITY_FRAG for \`chash\`, \`cbyte\`, \`clattice\` and the planet direction \`vDirP\`. */
export const SCAR_GROUND = /* glsl */ `
/** Distances to the two nearest of scattered centres. Eight cells only: cheaper than exact, and rock is not fussy. */
vec2 scarCell(vec3 p, int o) {
  p += 0.35 * (vec3(clattice(p * 1.7, o), clattice(p.yzx * 1.7, o + 1), clattice(p.zxy * 1.7, o + 2)) - 0.5);
  vec3 i = floor(p - 0.5), f = p - i; vec2 d = vec2(9.0);
  for (int k = 0; k < 8; k++) {
    ivec3 c = ivec3(k & 1, (k >> 1) & 1, k >> 2), q = ivec3(i) + c; uint h = chash(q.x, q.y, q.z, o + 9);
    vec3 r = vec3(c) + 0.2 + 0.6 * vec3(cbyte(h, 0), cbyte(h, 8), cbyte(h, 16)) - f; float l = dot(r, r);
    if (l < d.x) { d.y = d.x; d.x = l; } else d.y = min(d.y, l);
  }
  return sqrt(d);
}
void scorch(inout vec3 base, inout float ao, inout vec3 bump, vec4 dt, float vd) {
  gScarE = vec3(0.0); gScar = 0.0;
  // The tiling shows once a tile is only a few pixels wide.
  dt.z = mix(dt.z, 0.5, smoothstep(300.0, 2200.0, vd)); dt.w = mix(dt.w, 0.5, smoothstep(5000.0, 24000.0, vd));
  vec3 D = normalize(vDirP), M = vDirP * uPR; float fp = max(length(fwidth(vDirP)) * uPR * 0.7, 0.02);
  for (int i = 0; i < uScarN; i++) {
    vec3 d = D - uScar[i].xyz; float size = uScar[i].w, s0 = length(d) / size;
    if (s0 > 4.2) continue;
    float heat = uScarHeat[i], L = size * uPR; vec3 out1 = normalize(d - D * dot(d, D) + 1e-7), P = M / L;
    // Rays of thrown ash, and an edge that is nobody's idea of a circle.
    float ray = clattice(out1 * 7.0 + 40.0, 300 + i) * 0.55 + clattice(out1 * 19.0 + 40.0, 304 + i) * 0.45;
    float s = s0 * (1.0 + 0.34 * (clattice(P * 2.3 + 50.0, 310) - 0.5) + 0.16 * (clattice(P * 7.0 + 90.0, 311) - 0.5));
    float pit = 1.0 - smoothstep(0.9, 1.12, s), halo = (1.0 - smoothstep(0.9, 1.9 + 2.4 * ray, s)) * (0.6 + 0.4 * exp(-max(s - 1.0, 0.0) * 1.3));
    halo = max(halo, (1.0 - smoothstep(2.0, 4.0, s0)) * 0.25 * smoothstep(0.45, 0.75, ray));

    // Cracks at three scales, chosen so the finest is always a few pixels wide. New ones fade in as you come closer.
    float L0 = L * 0.27, x = clamp(log(L0 / (fp * 11.0)) / 1.5, 0.0, 9.0), n = floor(x), f = x - n, hot = 0.0, crust = 0.0, dark = 0.0;
    float reach = 1.0 - smoothstep(0.75, 1.5 + 1.3 * ray, s);
    for (int k = -1; k <= 2; k++) {
      float lv = k < 0 ? 0.0 : n + float(k) - 1.0, w = k < 0 ? 1.0 : k == 0 ? 1.0 - f : k == 1 ? 1.0 : f;
      if ((k >= 0 && lv < 0.5) || w < 0.01 || (n < 0.5 && k == 2 && f < 0.01)) continue;
      float cell = L0 * exp(-1.5 * lv); vec2 v = scarCell(M / cell + 200.0, 330 + int(lv) * 5);
      float e = v.y - v.x, px = fp / cell * 1.6, wide = mix(0.035, 0.1, exp(-s * s * 3.0)) * (lv < 0.5 ? 1.0 : 0.62);
      // Not every crack goes deep enough to glow.
      float vary = clattice(M / (cell * 2.6) + 70.0, 350 + int(lv)), deep = smoothstep(0.4, 0.68, vary + (lv < 0.5 ? 0.12 + 0.5 * (1.0 - s) : 0.12 * (1.0 - s))); wide *= 0.35 + 1.3 * vary * vary;
      float far = max(e - px * 0.3, 0.0) / (wide + px * 0.5), line = exp(-far * (1.0 + 0.8 * far)) * min(1.0, 0.3 + wide * 2.2 / px);
      hot += w * line * deep * (lv < 0.5 ? 1.0 : 0.5) * smoothstep(0.0, 0.35, reach); dark = max(dark, w * line); crust += w * (0.5 - v.x) * 0.5;
    }
    float pool = 1.0 - smoothstep(0.1, 0.42, s + 0.25 * (dt.w - 0.5)), glow = smoothstep(0.02, 0.5, heat);
    float t = min(hot, 1.3) * reach * (0.4 + 0.5 * sqrt(heat)) * (0.7 + 0.5 * exp(-s * 2.0)) + pool * smoothstep(0.35, 0.65, dt.z * 0.6 + dt.w * 0.4) * heat * 0.8 + pit * heat * heat * 0.3 * dt.w * exp(-s * 2.0);
    // While the beam is down the whole floor runs white.
    t += smoothstep(1.0, 1.6, heat) * exp(-s * s * 3.5) * 1.7;
    // Sparks still lying about in the ash.
    t += smoothstep(0.72, 0.86, dt.x * 0.6 + dt.y * 0.5) * (1.0 - smoothstep(20.0, 90.0, vd)) * 0.75 * max(pit, halo * 0.6) * step(0.5, clattice(M / 9.0, 370));
    gScarE += scarFire(t) * smoothstep(0.1, 0.6, t) * (0.9 + 1.3 * glow) * mix(0.45, 1.7, smoothstep(2e3, 2e5, vd));

    vec3 ash = mix(vec3(0.011, 0.0105, 0.012), vec3(0.042, 0.038, 0.036), clamp(dt.z * 0.7 + crust * 0.9 + 0.35 * (dt.w - 0.5), 0.0, 1.0));
    vec3 rim = vec3(0.16, 0.135, 0.115) * (0.6 + 0.8 * dt.w);
    ash = mix(ash, rim, exp(-pow((s - 1.03) / 0.09, 2.0)) * 0.6 * smoothstep(0.35, 0.65, dt.w * 0.5 + ray * 0.5));
    float cover = max(pit, halo * 0.92);
    base = mix(base, ash * (1.0 - 0.7 * dark * pit), cover);
    ao = mix(ao, 1.0, cover * 0.7);
    gScar = max(gScar, cover);
    // The ground keeps its height; its shading does not.
    float slope = 1.1 * s * s * (1.0 - smoothstep(0.86, 1.04, s)) - 0.9 * smoothstep(0.94, 1.12, s) * exp(-max(s - 1.0, 0.0) * 5.0);
    slope += 0.3 * sin(s * 21.0) * pit * smoothstep(0.35, 0.7, s);
    bump = mix(bump, bump * 1.5, pit) - out1 * slope * 0.42 * smoothstep(400.0, 9000.0, vd);
  }
}
`;

/** Sea and cloud over a wound: a glow from below, and weather boiled away. */
export const SCAR_AIR = /* glsl */ `
${SCAR_PARS}
/** Light coming up at a point over a wound, and in w how much of the cloud there is gone. */
vec4 scarOver(vec3 dirL, float soft) {
  vec4 o = vec4(0.0);
  for (int i = 0; i < uScarN; i++) {
    float s = distance(dirL, uScar[i].xyz) / uScar[i].w, h = uScarHeat[i];
    o.rgb += scarFire(h * exp(-s * s / soft)) * smoothstep(0.1, 0.6, h);
    o.w = max(o.w, smoothstep(0.25, 0.8, h) * (1.0 - smoothstep(0.5, 1.5, s)));
  }
  return o;
}
`;
