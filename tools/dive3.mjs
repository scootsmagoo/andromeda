import { play } from './lib/play.mjs'; import { wet } from './lib/sea.mjs';
export default async (page, shot, base, args) => {
  const { go, look, done } = await play(page, shot, base); await wet(page);
  await go('sea', () => sea({ type: 'terran', deep: 10, sun: 0.9 }));
  await go('dive', async () => { g.armed.kit.give('rail'); g.armed.kit.give('disc'); g.armed.kit.give('flamer'); heading(0, -0.1); await keep('KeyC', 2); await run(1); await tap('KeyQ'); await run(1); return [g.armed.kit.owned, g.armed.drawn, g.armed.kit.current]; });
  await look('w-side');
  await go('fire', async () => { g.input.fake('Mouse0', true); await run(0.05); g.input.fake('Mouse0', false); await run(0.12); return g.armed.kit.mags; }); await look('w-pistol');
  await go('rail', async () => { const n = g.armed.kit.owned.indexOf('rail') + 1; await tap('Digit' + n); await run(1); await keep('Mouse0', 1.2); await run(0.15); return [g.armed.kit.current, g.armed.kit.mags]; }); await look('w-rail');
  await go('flame', async () => { const n = g.armed.kit.owned.indexOf('flamer') + 1; await tap('Digit' + n); await run(1); await tap('Mouse0'); await run(0.2); return [g.armed.kit.current, g.armed.kit.mags, document.body.innerText.match(/no use.*/)?.[0]]; }); await look('w-flamer');
  await go('film', async () => { await tap('Digit1'); film(1.5, 0.1, 2.6); g.input.fake('KeyW', true); await run(1.2); g.input.fake('KeyW', false); }); await look('w-film');
  await go('fp', async () => { film(); const n = g.armed.kit.owned.indexOf('disc') + 1; await tap('Digit' + n); g.walker.third = false; await run(1); g.input.fake('Mouse0', true); await run(0.05); g.input.fake('Mouse0', false); await run(0.3); }); await look('w-fp');
  await go('sprintfp', async () => { await tap('KeyQ'); g.input.fake('KeyW', true); await run(1); }); await look('w-fpswim');
  done();
};
