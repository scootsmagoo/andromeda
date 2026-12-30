// A landing in a town on a graphics driver as slow at shaders as Windows is, by times measured there. Says for how long the browser would have stood still,
// which is what makes it give the card up for dead, and photographs what there is to see meanwhile. SHOTS=dir node tools/shot.mjs tools/slowcard.mjs [slowness, 1]
import { play } from './lib/play.mjs';
import { slowDriver } from './lib/slowdriver.mjs';
export default async (page, shot, base, [slow = '1']) => {
  await slowDriver(page, +slow);
  const { go, done } = await play(page, shot, base);
  await page.evaluate(() => { G.world.renderer.debug.checkShaderErrors = false; });
  const show = (secs) => page.evaluate(async (secs) => { const t = performance.now(); while (performance.now() - t < secs * 1000) { G.step(1 / 20); await new Promise((r) => setTimeout(r, 0)); } return G.world.pipe.warm.waiting; }, secs);
  await show(5);
  await go('to town', async () => { window.WHERE = 'landing'; const { capitalStars } = await import('/src/universe/civ.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'); G.arrive(starsNear(capitalStars()[0].star.pos, 20).find((s) => generateSystem(s).planets.some((p) => p.cities.length > 1)), -1); await run(1); const m = G.locals.marks.find((q) => q.city && q.key[0] === 'c'); G.travel(m.key, 'warp'); return m.name; });
  const see = async (n) => { await page.evaluate(() => { window.SEE = 1; G.step(1 / 60); G.step(1 / 60); }); await shot(n); await page.evaluate(() => { window.SEE = 0; }); };
  for (const [i, s] of [8, 4, 4, 14].entries()) { console.log('still waiting for', await show(s), 'programs'); if (process.env.PICS) await see(`slow-${i}`); }
  const r = await page.evaluate(() => ({ held: HELD, asked: ASKED })), by = {}; for (const h of r.held) (by[h.at] ??= { times: 0, ms: 0, worst: 0, what: '' }, by[h.at].times++, by[h.at].ms += h.ms, h.ms > by[h.at].worst && (by[h.at].worst = h.ms, by[h.at].what = h.what));
  console.log(r.asked, 'programs; stood still:', JSON.stringify(by, null, 1));
  done();
};
