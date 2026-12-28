import { play } from './lib/play.mjs'; import { wet } from './lib/sea.mjs'; import { sunk } from './lib/deepsite.mjs';
export default async (page, shot, base, args) => {
  const { go, look, done } = await play(page, shot, base); await wet(page); await sunk(page); const o = JSON.parse(args[0] ?? '{}'), N = args[1] ?? 'sunk';
  await go('place', (o) => place('sunken', o), o); await go('hud', () => { document.querySelector('.hud')?.style.setProperty('display', 'none'); window.SH = (s, x, y, z) => { const f = P.plan.frame(s), t = f.t; return [f.x + t[0] * x + t[3] * y + t[6] * z, f.y + t[1] * x + t[4] * y + t[7] * z, f.z + t[2] * x + t[5] * y + t[8] * z]; }; window.view = async (s, a, b) => { const p = SH(s, ...a), q = SH(s, ...b); await go(p[0], p[1] - 1.6, p[2], q); }; return [P.plan.rig, P.plan.lodger, P.plan.rivals, P.plan.cargo.length]; });
  if (o.lamp) await go('lamp', () => tap('KeyH'));
  const Q = await page.evaluate(() => P.plan.lines);
  const V = [['a', true, [27, 14, 4], [0, 5, 6]], ['b', false, [-20, 9, Q.cut + 12], [0, 4, Q.b1 + 6]], ['c', true, [0.3, Q.tween + 1.7, Q.b2 - 5], [0, Q.tween + 1.3, Q.b2 + 6]], ['d', false, [0, Q.D + 5, Q.cut + 6], [0, Q.D - 2, Q.b1]], ['e', false, [1.5, Q.low + 1.8, Q.cut - 2.5], [-0.5, Q.low + 1.2, Q.b1]], ['f', true, [0.4, Q.bridge + 1.7, Q.b2 + 6], [0, Q.bridge + 1, Q.b2]], ['g', true, [-1, Q.low + 1.8, Q.b2 + 0.9], [1.9, Q.low + 1.2, Q.b3 - 1]], ['h', true, [2, 12, Q.end + 18], [0, 4, Q.end]]];
  for (const [k, s, a, b] of V) { if (args[2] && !args[2].includes(k)) continue; await go(k, ([s, a, b]) => view(s, a, b), [s, a, b]); await look(`${N}-${k}`); }
  await go('perf', () => perf()); done();
};
