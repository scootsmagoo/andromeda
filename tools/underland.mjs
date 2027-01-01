// The countries under the ground. Parts: outside | see[:sort] (pictures of one or all) | play:sort (start to end with the keys) | caves. Nothing given: outside and see:glowwood.
import { play } from './lib/play.mjs';
const SORTS = ['glowwood', 'stillsea', 'chime', 'hanging', 'age', 'chasm', 'salt', 'fog'];
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base); const parts = args?.length ? args : ['outside', 'see:glowwood'];
  const r = await go('arrive', async () => { const r = await stead('underland', { wait: 2 }), layer = G.field.layers.find((l) => l.up instanceof Map && l.makers); for (let i = 0; i < 400 && !layer.up.has(S.id); i++) { await run(0.1); await new Promise((q) => setTimeout(q, 40)); } window.P = layer.up.get(S.id)?.p; r.built = !!P; for (let i = 0; i < 300 && !P.deepReady; i++) { await run(0.1); await new Promise((q) => setTimeout(q, 30)); } return { ...r, sort: P.sort, deep: P.deepReady, step: F(P.cost.step) }; }); ok('it is there, and dug', r?.built && r.deep);
  await page.evaluate(() => { window.R = () => G.field.inside; window.dive = async (s) => { if (R()) { G.field.leave(); await run(0.3); } P.dive(s); P.mark.m = P.mark.w = P.mark.e = P.mark.s = P.mark.t = 0; for (let i = 0; i < 900 && !P.deepReady; i++) { await run(0.05); await new Promise((q) => setTimeout(q, 20)); } while (!P.life.step()); P.enter(); await run(0.3); return { in: !!R(), enter: F(P.cost.enter), step: F(P.cost.step) }; };
    window.spotOf = (k) => R().at(k).clone(); window.put = (p, to) => { G.walker.pos.copy(p); G.walker.vel.set(0, 0, 0); if (to) face(to); };
    window.stats = async () => { const i = G.world.renderer.info; await see(); return { tris: Math.round(i.render.triangles / 1e3), calls: i.render.calls }; }; });
  for (const part of parts) {
    const [what, sort] = part.split(':');
    if (what === 'outside') { await go('the way in', async () => { const s = P.soul.pos, m = await at(0, 0, 0), w = await at(s.x + 3, 0, s.z + 9); stand(w, m.clone().sub(w)); face(m); await run(2); return { prompts: prompts(), toasts: toasts(), stats: await stats() }; }); await look('under-outside'); await go('dusk', async () => { hour(G.near.body, S.dir, 0.02); await run(1); }); await look('under-outside-dusk'); await go('back to day', async () => { hour(G.near.body, S.dir, 0.55); await run(0.5); }); }
    if (what === 'see') for (const s of sort ? [sort] : SORTS) {
      await go(s, async (q) => dive(q), s); await go('ledge', async () => { const o = spotOf('end'); put(new V(0, R().deck.door.pos.y, -19), o.setY(6)); await run(2.5); return { ...(await stats()), toasts: toasts(), prompts: prompts() }; }); await look(`${s}-1ledge`);
      await go('floor', async () => { const c = spotOf('camp'), w = spotOf('who'), p = c.clone().lerp(w, 0.3).add(new V(Math.sign(c.x) * 6, 0, 9)); p.y = R().deck.floor(p.x, c.y + 3, p.z) ?? c.y; put(p, spotOf('end').clone().setY(c.y + 6)); await run(2); return { ...(await stats()), prompts: prompts() }; }); await look(`${s}-2floor`);
      await go('middle', async () => { const p = spotOf('w1'), d = R().deck, q = new V(p.x * 0.6, 0, p.z + 16); q.y = d.floor(q.x, Math.max(p.y, 2) + 6, q.z) ?? 2; put(q, p.clone().setY(p.y + 5)); await run(2); return { ...(await stats()), at: [F(q.x), F(q.y), F(q.z)] }; }); await look(`${s}-3middle`);
    }
  }
  done();
};
