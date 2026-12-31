// Undefined sums made to fail loudly. GLSL leaves pow of a negative number (and a few others) to the driver: most square a pow(x, 2.0) and nobody notices, an M4 gives "not a number", and one such
// texel blots out whatever blurs over it. This makes any machine as strict as the strictest, and says which shaders wrote such numbers where. node tools/shot.mjs tools/strict.mjs [quality]
const HEAD = `
float ub_nan() { return uintBitsToFloat(0x7fc00000u); }
float ub_pow(float x, float y) { return x < 0.0 || (x == 0.0 && y <= 0.0) ? ub_nan() : pow(x, y); }
vec2 ub_pow(vec2 x, vec2 y) { return vec2(ub_pow(x.x, y.x), ub_pow(x.y, y.y)); }
vec3 ub_pow(vec3 x, vec3 y) { return vec3(ub_pow(x.xy, y.xy), ub_pow(x.z, y.z)); }
vec4 ub_pow(vec4 x, vec4 y) { return vec4(ub_pow(x.xyz, y.xyz), ub_pow(x.w, y.w)); }
`;
/** Call before the page loads. */
export const strict = (page) => page.addInitScript((head) => {
  const P = WebGL2RenderingContext.prototype, src = P.shaderSource;
  P.shaderSource = function (s, t) {
    const tame = '#define pow(x, y) pow(abs(x), y)\n', kept = t.includes(tame), at = (t = t.replace(tame, '')).search(/precision highp int;/) + 20;
    return src.call(this, s, at < 20 ? t : t.slice(0, at) + head + (kept ? tame.replace(' pow(abs', ' ub_pow(abs') : '#define pow ub_pow\n') + t.slice(at));
  };
}, HEAD);
export default async (page, shot, base, [quality = 'low']) => {
  if (!process.env.LAX) await strict(page);
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base.replace(/\/$/, '')}/?quality=${quality}`); await page.waitForFunction(() => window.andromeda, null, { timeout: 90000 }); await page.waitForTimeout(9000);
  await shot('title');
};
