import { play } from './lib/play.mjs'; import { wet } from './lib/sea.mjs';
export default async (page, shot, base, args) => {
  const { go, look, done } = await play(page, shot, base); await wet(page);
  await go('sea', () => sea({ type: 'terran', deep: 10, sun: 0.9 }));
  await go('hide', () => { document.querySelector('.hud').style.opacity = 0; });
  await go('dive', async () => { heading(0, -0.3); await keep('KeyC', 2); await run(1.5); });
  // From the side: put the camera out there by hand.
  await go('film', async () => { film(1.5, 0.12, 2.8); await run(0.1); }); const side = look;
  await side('p-idle1'); await go('', () => run(0.8)); await side('p-idle2');
  await go('swim', async () => { heading(0.0, 0); g.input.fake('KeyW', true); await run(1.6); }); 
  for (let i = 0; i < 4; i++) { await side('p-swim' + i); await go('', () => run(0.4)); }
  await go('rush', async () => { g.input.fake('ShiftLeft', true); await run(0.9); }); for (let i = 0; i < 2; i++) { await side('p-rush' + i); await go('', () => run(0.25)); }
  await go('coast', async () => { g.input.fake('ShiftLeft', false); g.input.fake('KeyW', false); await run(0.5); }); await side('p-coast');
  done();
};
