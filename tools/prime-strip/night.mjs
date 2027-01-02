// night[:car|stairs|nothing]: the whole job from Tobit's first word: the four things got by asking, paying, waiting and holding E, then the night, and out by the pipe to the car, back up the stairs with the bags, or with nothing at all.
import { hands } from './lib.mjs';
import heist from './heist.mjs';
export default async (T) => {
  const { go, look, ok, page, to, args } = T, out = args[0] ?? 'car', few = out !== 'car';
  await to('stillwaters'); await hands(page); const a = await go('Tobit', async () => { G.field.c.deals.earn(9000); await run(2); await use(14, 1, -64.4, 14, -66.6); const s = []; for (const w of ['what did you do', 'so that is why', 'go on', 'you have now']) s.push(await opt(w)); return [s, bag().job, said()?.o]; }); ok('in on it', a[1] === 1);
  if (!few) {
    await to('upended'); await hands(page); const p = await go('the plans', async () => { await use(-17, 1, -2.2, -17, -4); await into(); await use(-2.1, 1.5, -0.5, -1.6, 1.4); const s = said(); await opt('plans of the Golden Mean'); await run(0.3); const r = bag().ready.slice(); room() && G.field.c.leave(); await run(0.5); return [s, r]; }); ok('plans', p[1].includes('plans'));
    await to('arcadia'); await hands(page); const w = await go('the wheel', async () => { await use(0, 1, -12.8, 0, -15); await into(); let s = null; const H = room().guests.find((g) => g.name === 'Hod Mallory'); const q = H.post.pos, f = H.post.face; for (const k of [[0.95, 0], [1.2, 0.5], [-1.2, 0.4]]) { G.field.c.talk.close(); await use(q.x, 1.2, q.z, q.x + (k[0] * Math.abs(f.z || 1)), q.z + (k[1] || 0.9 * Math.sign(-f.z || 1))); s = said(); if (s?.who === 'Hod Mallory') break; } await opt('old wheel'); await opt('a thousand'); await run(0.3); return [s, bag().ready.slice()]; }); ok('wheel', w[1].includes('wheel'));
    await to('eventemper'); await hands(page); const b = await go('the breaker', async () => { await until(() => G.field.c.time % 150 > 124 && G.field.c.time % 150 < 136, 160); const p0 = await use(-16, 1, 66.4, -16, 67.6, 3); return [p0, bag().ready.slice(), toasts()]; }); ok('power', b[1].includes('power'));
  }
  await to('grandcasino'); await hands(page); const h = await go('the hamper', async () => { const log = []; for (let i = 0; i < 10 && !bag().ready.includes('suit'); i++) { const p = await use(-62.2, 0.8, -30, -63.4, -30); log.push(p, toasts().slice(-1)[0]); await run(6); } return [log, bag().ready.slice()]; }); ok('a uniform', h[1].includes('suit'));
  const ready = h[1];
  await to('stillwaters'); await hands(page); const t = await go('tonight', async () => { await run(2); await use(14, 1, -64.4, 14, -66.6); const s = said()?.line; await opt('tonight'); await opt('in the lake'); await opt('going'); return [s, bag().job]; }); ok('it is tonight', t[1] === 2);
  if (out === 'nothing') { await to('grandcasino'); await hands(page); const r = await go('in and straight out', async () => { await use(-60.8, 1, -33, -62.4, -33); await into(); await run(2); G.walker.pos.set(0, 0, 24.4); face(new V(0, 1.4, 25.6)); await run(0.3); const p = prompts(); await tap('KeyE'); await run(2); return [p, !!room(), bag().job, toasts()]; }); ok('out, and it can be tried again', !r[1] && (r[2] === 1 || r[2] === 2)); return; }
  await heist({ ...T, args: [ready.join('+'), args[1] ?? '', out] });
};
