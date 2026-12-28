import { play } from './lib/play.mjs'; import { wet } from './lib/sea.mjs'; import { sunk } from './lib/deepsite.mjs';
export default async (page, shot, base, args) => {
  const { go, look, done } = await play(page, shot, base); await wet(page); await sunk(page); const o = JSON.parse(args[0] ?? '{}'), N = args[1] ?? 'reef';
  await go('place', (o) => place('reef', o), o); await go('plan', () => ({ shape: P.plan.shape, heads: P.plan.heads.length, clams: P.plan.clams.length, top: F(P.top) }));
  await go('a', () => go(0, P.top * 0.55, 34, [0, 2, 0])); await look(`${N}-a`); await go('perf', async () => { const a = await perf(); P.group.visible = false; const q = P.update; P.update = () => {}; w.renderer.info.reset?.(); const b = await perf(); P.update = q; P.group.visible = true; return [a, b, P.growth.flatMap((g) => g.meshes.map((m) => [m.count, m.geometry.index.count / 3]))]; });
  const h = await go('b', async () => { const w = P.plan.ways[0], a = P.plan.heads[0]; await go(w.x + 9, w.y + 1, w.z + 5, [w.x, w.y + 2, w.z]); return [a.kind, here()]; }); await look(`${N}-b`);
  await go('c', async () => { const c = P.plan.clams[0]; await go(c.x + Math.sin(c.r) * 2.4 + 0.5, c.y + 0.3, c.z + Math.cos(c.r) * 2.4, [c.x, c.y + 0.3, c.z]); await run(1); return P.shells[0].open; }); await look(`${N}-c`);
  await go('d', async () => { const d = P.plan.den, m = d.mouth; await go(m.x + d.out.x * 7, m.y - 1, m.z + d.out.z * 7, [m.x, m.y, m.z]); await until(() => P.eel.mood === 'tell' && P.eel.clock > 0.9, 12); return [P.eel.mood, F(P.eel.clock), P.eel.nose.toArray()]; }); await look(`${N}-d`);
  await go('e', async () => { const a = P.plan.anchor; await go(a.x + 5, a.y + 2, a.z + 5, [a.x, a.y + 1, a.z]); }); await look(`${N}-e`);
  await go('f', async () => { const a = P.plan.cleaner; await go(a.x + 3, a.y + 1.5, a.z + 3, [a.x, a.y + 1, a.z]); }); await look(`${N}-f`);
  done();
};
