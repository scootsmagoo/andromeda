// Goes to one of each kind of stead and looks at it by day and by night. Args: kinds, or kind:nth, or kind:nth:planettype. All the kinds if none.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  const kinds = args?.length ? args : await page.evaluate(async () => (await import('/src/game/steads/index.ts')).BUILT_KINDS);
  for (const q of kinds) {
    const [kind, nth, type] = q.split(':'), r = await go(q, async ([k, n, t]) => stead(k, { nth: +(n ?? 0), type: t }), [kind, nth, type || undefined]);
    ok(`${q} is there`, r?.built && r.mode === 'foot'); await look(`stead-${kind}-day`);
    await go('night', async () => { hour(G.near.body, S.dir, -0.3); await run(3); const i = G.world.renderer.info; await see(); return { prompts: prompts(), tris: Math.round(i.render.triangles / 1e3), calls: i.render.calls, toasts: toasts() }; }); await look(`stead-${kind}-night`);
  }
  done();
};
