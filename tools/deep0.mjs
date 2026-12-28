import { play } from './lib/play.mjs'; import { wet } from './lib/sea.mjs'; import { sunk } from './lib/deepsite.mjs';
export default async (page, shot, base, args) => {
  const { go, look, done } = await play(page, shot, base); await wet(page); await sunk(page); const o = JSON.parse(args[0] ?? '{}'), N = args[1] ?? 'deep';
  await go('place', (o) => place('deep', o), o); await go('hud', () => { document.querySelector('.hud')?.style.setProperty('display', 'none'); g.field; const p = P.plan; return { floor: F(p.floor), rim: F(p.rim), top: F(P.top), nooks: p.nooks.length, vents: p.vents.length }; });
  if (o.lamp) await go('lamp', () => tap('KeyH'));
  const p = await page.evaluate(() => { const p = P.plan; return { f: p.floor, r: p.rim, l: p.lair, g: p.gate, v: p.vents.map((v) => [v.x, v.y, v.z]), n: p.nooks.map((n) => [n.mouth, n.back]) }; });
  const mid = (p.f + p.r) / 2, V0 = p.v[0], n0 = p.n[Math.floor(p.n.length / 2)] ?? p.n[0];
  const V = [['a', [70, p.r + 6, 20], [0, p.r - 14, 0]], ['b', [16, p.r + 4, 0], [-4, p.f, 0]], ['c', [-18, mid + 8, 6], [10, p.f, 0]], ['d', [15, p.f + 6, 9], [0, p.f + 2, 0]], ['e', [V0[0] * 0.55, p.f + 2, V0[2] * 0.55 + 5], [V0[0], V0[1], V0[2]]], ['f', [n0[1].x, n0[1].y - 1.4, n0[1].z], [n0[0].x * 0.6, n0[0].y, n0[0].z * 0.6]], ['g', [p.l.mouth.x * 0.72, p.f + 3, p.l.mouth.z * 0.72], [p.l.back.x, p.f + 1, p.l.back.z]], ['h', [3.5, p.f + 0.8, 5.5], [0, p.f + 4, 0]], ['i', [6, p.f + 1, 3], [-6, p.r, 0]]];
  for (const [k, a, b] of V) { if (args[2] && !args[2].includes(k)) continue; await go(k, ([a, b]) => window.go(a[0], a[1], a[2], b), [a, b]); await look(`${N}-${k}`); }
  if ((args[2] ?? 'z').includes('z')) {
    await go('wake', async () => { await window.go(6, P.plan.floor + 22, 18, [0, P.plan.floor, 0]); P.beast.nerve = 1; await run(2.4); const n = P.beast.nose; aimAt(n.x, n.y, n.z); return P.beast.mood; }); await look(`${N}-z1`);
    for (let i = 2; i < 5; i++) { await go('wait', async () => { await run(3.2); const n = P.beast.nose; aimAt(n.x, n.y, n.z); await run(0.05); return [P.beast.mood, F(P.beast.cross), here(), F(n.x), F(n.y), F(n.z)]; }); await look(`${N}-z${i}`); }
    await go('rouse', async () => { P.beast.rouse(1); await until(() => P.beast.mood === 'tell' && P.beast.clock > 1, 30); const n = P.beast.nose; aimAt(n.x, n.y, n.z); await run(0.05); return [P.beast.mood, F(P.gap(n))]; }); await look(`${N}-z5`);
    await go('near', async () => { await until(() => P.beast.mood === 'lunge', 8); await until(() => P.gap(P.beast.nose) < 9 || P.beast.mood !== 'lunge', 3); const n = P.beast.nose; aimAt(n.x, n.y, n.z); await run(0.02); return [P.beast.mood, F(P.gap(n)), g.armed.kit.hull, g.armed.kit.shield]; }); await look(`${N}-z6`);
  }
  await go('perf', () => perf()); done();
};
