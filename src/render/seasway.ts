/**
 * How things rooted under water move. Wind comes in gusts and shakes; swell goes to and fro, slowly, and a long plant passes it up its
 * length like a rope. For a vertex shader in the plant's own space, `y` up: `transformed += seaSway(seed, height, loose);` with `uTime`
 * declared. `loose` is metres of give per metre of height: 0.02 for coral, 0.1 for weed, 0.2 for kelp.
 */
export const SEA_SWAY = /* glsl */ `
vec3 seaSway(vec2 seed, float y, float loose) {
  float h = max(y, 0.0), t = uTime * 0.72 + seed.x * 0.21 + seed.y * 0.17, a = loose * h * (1.0 - exp(-h * 1.4)), lag = h * 0.34;
  float x = sin(t - lag) + 0.35 * sin(t * 2.3 - lag * 2.1 + seed.y * 3.0), z = 0.55 * sin(t * 0.61 - lag * 1.3 + seed.x * 2.0) + 0.2 * sin(t * 2.9 - lag * 2.6 + seed.x);
  return vec3(x, -0.35 * loose * (x * x + z * z), z) * a;
}`;
