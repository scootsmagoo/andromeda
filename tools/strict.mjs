// Undefined sums made to fail loudly. GLSL leaves pow of a negative number (and a few others) to the driver: most square a pow(x, 2.0) and nobody notices, an M4 gives "not a number", and one such
// texel blots out whatever blurs over it. This makes any machine as strict as the strictest, and says which shaders wrote such numbers where. node tools/shot.mjs tools/strict.mjs [quality]
import { play } from './lib/play.mjs';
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
/** In the page: how many dots of the bare scene, before any guard, are not a number. */
export const count = () => {
  const w = G.world, T = w.pipe.main, W = T.width, H = T.height, a = new Uint16Array(W * H * 4); w.renderer.readRenderTargetPixels(T, 0, 0, W, H, a);
  let n = 0, at = null; for (let i = 0; i < a.length; i += 4) if ([0, 1, 2].some((k) => (a[i + k] & 0x7c00) === 0x7c00)) { n++; at ??= [(i / 4) % W, H - 1 - Math.floor(i / 4 / W)]; }
  return n ? `BAD ${n} of ${W * H}, first at ${at}` : 'none';
};
export default async (page, shot, base, [quality = 'low', only = 'city']) => {
  if (!process.env.LAX) await strict(page);
  process.env.Q = quality; const { go, look, done } = await play(page, shot, base), see = async (n) => { await look(`${only}-${n}`); await go(`  ${n}, not a number:`, count); };
  await see('start');
  if (only === 'city') {
    await go('to a system', async () => { const { capitalStars } = await import('/src/universe/civ.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'); G.arrive(starsNear(capitalStars()[0].star.pos, 20).find((s) => generateSystem(s).planets.some((p) => p.cities.length > 1)), -1); return G.world.sys.star.name; });
    await see('space');
    await go('landed', async () => { const m = G.locals.marks.find((q) => q.city && q.key[0] === 'c'), b = m.body; hour(b, new V(m.city.x, m.city.y, m.city.z), 0.5); G.travel(m.key, 'appear'); await until((g) => g.flight.mode === 'landed', 30); await run(3); if (G.talk.isOpen) await tap('Escape'); return m.name; });
    await see('landed'); await go('foot', async () => { await tap('KeyE'); await until((g) => g.mode === 'foot', 12); await run(3); return G.mode; }); await see('street');
    await go('night', () => { const w = G.walker, b = w.on.body; hour(b, w.pos.clone().normalize(), -0.4); }); await see('night');
  } else for (const kind of only.split('+')) { await go(kind, (k) => site(k), kind); await see(kind); }
  done();
};
