import { play } from './lib/play.mjs'; import { wet } from './lib/sea.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base); await wet(page);
  const type = args[0] ?? 'terran', deep = +(args[1] ?? 8), sun = +(args[2] ?? 0.6), on = args[3] ? args[3].split(',') : null, N = `${type}${deep}s${sun}`;
  const shotOf = async (k) => { if (!on || on.includes(k)) await look(`${N}-${k}`); };
  const r = await go('sea', ([type, deep, sun]) => sea({ type, deep, sun }), [type, deep, sun]); ok('floats', r?.swims);
  if (sun < 0) await go('lamp', async () => { await tap('KeyH'); return w.lamp.intensity; });
  await shotOf('top');
  await go('dive', async () => { heading(0, -0.3); await keep('KeyC', 1.6); await run(0.5); return state(); }); await shotOf('in');
  await go('swim', async () => { heading(0, 0.02); await keep('KeyW', 2); return state(); }); await shotOf('swim');
  await go('rush', async () => { g.input.fake('ShiftLeft', true); await keep('KeyW', 1.5); g.input.fake('KeyW', true); await run(0.1); }); await shotOf('rush'); await go('-', () => { g.input.fake('KeyW', false); g.input.fake('ShiftLeft', false); });
  await go('up', async () => { heading(0.4, 0.95); await run(0.5); return state(); }); await shotOf('up');
  await go('surface', async () => { heading(0, 0); await keep('Space', 5); await run(2); return state(); }); 
  await go('fp', async () => { g.walker.third = false; heading(0, 0); g.input.fake('KeyC', true); await until(() => w.nearest.view.alt < 0.03, 3); g.input.fake('KeyC', false); return [state(), w.nearest.view.alt]; }); await shotOf('line');
  done();
};
