// The House of Six Downs. `node tools/shot.mjs tools/strange-house.mjs <parts>`: look (views of the hall), out (from the ship), and the steps of the story.
import { play } from './lib/play.mjs';
import { strange } from './strange.mjs';
export default async (page, shot, base, args) => {
  const kit = await play(page, shot, base), { go, look, ok, done } = kit, want = args.length ? args : ['look'], has = (p) => want.includes(p);
  const s = await strange(kit, 'house');
  await page.evaluate(() => {
    /** On floor k, at x z in its own axes, looking at another spot on it. */
    window.spot = async (k, x, z, fx, fz, pitch = 0, h = 0) => { const { out, H } = await import('/src/game/strange/house/plan.ts'), W = G.walker, r = R(); r.ground.set(k); W.pos.set(...out(k, [x, h - H, z])); W.vel.set(0, 0, 0); W.fwd.set(...out(k, [fx - x, 0, fz - z])).normalize(); W.face.copy(W.fwd); W.pitch = pitch; await run(0.5); return `${W.pos.toArray().map((v) => F(v, 1))} ${r.sub}`; };
    window.info = () => ({ calls: G.world.renderer.info.render.calls, tris: G.world.renderer.info.render.triangles, geos: G.world.renderer.info.memory.geometries, tex: G.world.renderer.info.memory.textures });
  });
  if (has('out')) { await look('out-far'); }
  const r = await s.enter(); ok('inside', r?.mode === 'foot' && !!r.name);
  await go('bake', async () => { let n = 0; const t = performance.now(); while (R().faces.some((f) => f.uBaked.value < 1) && n++ < 4000) { await run(0.1); await new Promise((q) => setTimeout(q, 1)); } return [n, F(performance.now() - t, 0)]; });
  if (has('look')) {
    const views = (process.env.V ?? 'a b c d e f').split(' '), all = { a: [0, 0, -19.5, 0, 0, 0.12], b: [0, 9, 5, 14, 12, 0.05], c: [0, -20, 20, 0, 0, 0.35], d: [3, 0, -19.5, 0, 0, 0.3], e: [1, 6, -16, 0, 0, 0.25], f: [0, 14.8, -8, 12, 10, 0.0, 9], g: [0, -4, -4, -18, -18, 0.1], h: [4, 0, 18, 0, 0, 0.3], i: [5, 0, 18, -10, 0, 0.4], j: [2, 16, 18, 0, 0, 0.2], k: [0, -14, 0, -22, 0, 0.1] };
    for (const v of views) { await go(v, (a) => spot(...a), all[v]); await look(`in-${v}`); } await go('cost', () => info());
  }
  done();
};
