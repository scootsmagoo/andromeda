// The same handful of views on whatever machine this runs, to be laid beside those of another. SHOTS=dir node tools/shot.mjs tools/looks-same.mjs [quality]
import { play } from './lib/play.mjs';
export default async (page, shot, base, [quality = 'medium']) => {
  process.env.Q = quality; const { go, done } = await play(page, shot, base);
  console.log('card', JSON.stringify(await page.evaluate(() => { const gl = G.world.renderer.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'); return { is: gl.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : gl.RENDERER), dpr: devicePixelRatio, buf: [gl.drawingBufferWidth, gl.drawingBufferHeight], parallel: !!gl.getExtension('KHR_parallel_shader_compile'), err: gl.getError(), vary: gl.getParameter(gl.MAX_VARYING_VECTORS), tex: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) }; })));
  // Programs come when they are ready: draw until nothing is waited for.
  const see = async (n) => { const left = await page.evaluate(async () => { const e = performance.now() + 25000; do { await see(); await new Promise((r) => setTimeout(r, 60)); } while (G.world.pipe.warm.waiting && performance.now() < e); return [G.world.pipe.warm.waiting, G.world.renderer.getContext().getError()]; }); await shot(n); console.log(n, JSON.stringify(left)); };
  await page.evaluate(() => { let s = 12345; Math.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; });
  await see('1-start');
  await go('to a system', async () => { const { capitalStars } = await import('/src/universe/civ.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'); G.arrive(starsNear(capitalStars()[0].star.pos, 20).find((s) => generateSystem(s).planets.some((p) => p.cities.length > 1)), -1); await run(2); return G.world.sys.star.name; });
  await see('2-space');
  await go('landed', async () => { const m = G.locals.marks.find((q) => q.city && q.key[0] === 'c'), b = m.body; hour(b, new V(m.city.x, m.city.y, m.city.z), 0.5); G.travel(m.key, 'appear'); await until((g) => g.flight.mode === 'landed', 30); await run(3); if (G.talk.isOpen) await tap('Escape'); return m.name; });
  await see('3-landed');
  await go('foot', async () => { await tap('KeyE'); await until((g) => g.mode === 'foot', 12); await run(3); return G.mode; });
  await see('4-street');
  done();
};
