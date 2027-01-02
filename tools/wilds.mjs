// Every wild thing in turn, with all of them in the game: goes there as a player would, looks, flies in, leaves, and sees what is left behind. Args: which ones, or all.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  await page.evaluate(() => G.wild.done('eater', 'called')); const ids = args?.length ? args : await page.evaluate(async () => (await import('/src/universe/wilds.ts')).WILD.map((d) => d.id));
  for (const id of ids) {
    const r = await go(id, async (id) => { const t = performance.now(), a = await wild(id); return a.name ? { ...a, secs: F((performance.now() - t) / 1e3, 1) } : a; }, id);
    ok(`${id} is there`, r?.name && r.mode === 'ship'); await look(`all-${id}-1`);
    const q = await go('fly in', async () => { aim(WC.at); G.flight.throttle = 1; const g0 = performance.now(); let n = 0; await keep('KeyW', 12, () => n++); const ms = (performance.now() - g0) / n; await run(6); const i = G.world.renderer.info; await see(); return { far: F(WC.far / 1e3), goal: document.querySelector('.hud-goal')?.textContent, prompts: prompts(), step: F(ms), tris: Math.round(i.render.triangles / 1e3), calls: i.render.calls, toasts: toasts().slice(-2), mode: G.mode }; }).catch((e) => String(e));
    ok(`${id} says what to do`, !!q?.goal); await look(`all-${id}-2`);
  }
  const mem = await go('leave', async () => { G.travel('', 'appear', (await import('/src/universe/galaxy.ts')).starsNear(G.world.sys.star.pos, 30).find((s) => s.seed !== G.world.sys.star.seed && !['belt'].includes(s.id))); await run(1); return { live: G.wild.live.length, mode: G.mode, kids: G.world.scene.children.length }; });
  ok('gone when left', mem?.mode === 'ship'); done();
};
