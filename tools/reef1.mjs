import { play } from './lib/play.mjs'; import { wet } from './lib/sea.mjs'; import { sunk } from './lib/deepsite.mjs';
export default async (page, shot, base, args) => {
  const { go, look, done } = await play(page, shot, base); await wet(page); await sunk(page); const o = JSON.parse(args[0] ?? '{}'), N = args[1] ?? 'eel';
  await go('place', (o) => place('reef', o), o); await go('hud', () => { document.querySelector('.hud')?.style.setProperty('display', 'none'); });
  if (o.sun < 0) await go('lamp', () => tap('KeyH'));
  await go('a', () => { const w = P.plan.ways[0]; return window.go(w.x + 12, w.y + 4, w.z + 9, [w.x, w.y + 1, w.z]); }); await look(`${N}-a`);
  await go('d', async () => { const d = P.plan.den, m = d.mouth; await window.go(m.x + d.out.x * 4.4, m.y - 1.2, m.z + d.out.z * 4.4, [m.x, m.y, m.z]); const u = await until(() => P.eel.mood === 'tell', 12); await run(1); return [u, P.eel.mood, F(P.eel.clock), P.eel.body.spine.map((q) => [F(q.x, 1), F(q.y, 1), F(q.z, 1)]).slice(0, 5)]; }); await look(`${N}-b`);
  await go('l', async () => { for (let i = 0; i < 40 && P.eel.mood !== 'lunge'; i++) await run(0.03); await run(0.12); return P.eel.mood; }); await look(`${N}-c`);
  await go('l', async () => { const h = g.armed.kit.shield; await run(0.4); return [P.eel.mood, h - g.armed.kit.shield]; }); await look(`${N}-d`);
  done();
};
