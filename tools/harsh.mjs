// Animals, vents and mats of desert, ice, toxic, molten and airless worlds. `T=100 shot.sh <port> tools/harsh.mjs <part> [...]`
//   zoo <type> [id ...]    everybody that lives on such a world, by day: far, near and moving (NIGHT=1 by night too, DUSK=1)
import { play } from './lib/play.mjs';
import { helpers } from './beastplans.mjs';
export const LIFE = { desert: ['duneswim', 'dewcatcher', 'glasswalk', 'yawl', 'parasol'], ice: ['icefly', 'huddler', 'haycock', 'blader', 'ribbon'], toxic: ['sporewhale', 'potsnail', 'standin', 'strainer', 'tocsin'], molten: ['lavaskip', 'firecrane', 'kilnback', 'ashwing', 'smith'], barren: ['heliograph', 'foilmoth', 'rollstone', 'aerial', 'sounder'] };
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), [part = 'zoo', type = 'desert', ...more] = args ?? [];
  await helpers(page);
  if (!process.env.HUD) await page.addStyleTag({ content: '.hud, [class^="hud"] { visibility: hidden !important; }' });
  if (part === 'zoo') {
    await go('outside', ([t]) => outside(0, t), [type]);
    for (const q of more.length ? more : LIFE[type]) {
      const [id, seed = '1'] = q.split(':'), r = await go(q, ([i, s]) => bring(i, +s, 16), [id, seed]); ok(`${id} is there`, !!r?.tris);
      const sun = async (v) => go(`sun ${v}`, async (v) => { hour(G.near.body, W1.p, v); await run(1.5); }, +v);
      if (process.env.NIGHT) await sun(process.env.NIGHT === '1' ? -0.25 : process.env.NIGHT); await go('far', async () => { await run(1.5); const s = W1.s; await from(9 + s * 3.5, 0.9, s * 0.5); return { s, y: SP.height(W1) }; }); await look(`${id}-far`);
      await go('near', async () => { await run(1); await from(2 + W1.s * 1.7, 0.5); }); await look(`${id}-near`);
      if (process.env.MOVE) { await go('walk', async () => { W1.rein = { dx: 0.3, dz: 1, want: SP.pace * 1.4, down: 0, crouch: 0, look: 0, up: 0 }; await run(2.2); await from(3 + W1.s * 2, 1.5); }); await look(`${id}-walk`); }
      if (process.env.NIGHT) await sun(0.5); await go('gone', () => gone());
    }
  }
  done();
};
