// Going to things as a player would, and a few looks at details. Args: first <ids>, mug, crowd.
import { play } from './lib/play.mjs';
export default async (page, shot, base) => {
  const { go, look, done } = await play(page, shot, base); const [part, ...ids] = process.argv.slice(2).filter((a) => /^[a-z0-9-]+$/.test(a));
  const P = {
    async first() { for (const id of ids) {
      await go(id, (id) => wild(id), id); await go('wait', async () => { await run(3); return { far: F(WC.far / 1e3), goal: document.querySelector('.hud-goal')?.textContent, prompts: prompts(), toasts: toasts() }; }); await look(`first-${id}-a`);
      await go('in', async () => { aim(WC.at); await keep('KeyW', 10); return { far: F(WC.far / 1e3), v: Math.round(G.flight.vel.length()), goal: document.querySelector('.hud-goal')?.textContent, prompts: prompts(), toasts: toasts() }; }); await look(`first-${id}-b`); } },
    async mug() { await go('mug', async () => { (G.save.wild ??= {}).prix = ['heat1', 'heat2', 'over']; await wild('prix', 5000); window.eye = async (s, x, y, s2, x2, y2) => { const S = W.stage; G.flight.place(S.spot(s, x, y, new V()).add(WC.at), S.spot(s2, x2, y2, new V()).add(WC.at)); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; G.chase.quat.copy(G.flight.quat); await run(0.1); }; const w = -(W.stage.track.w[0] + 74); await eye(-300, w + 120, 640, 60, w, 640); await run(1); }); await look('mug'); await go('c', async () => { await eye(-200, 30, 60, -100, 200, 90); await run(2); }); await look('crowd2'); },
    /** The comet race, three ways: hands off, boost now and then, boost and steering with sloppy hands. */
    async race() { await go('there', () => wild('comet')); for (const how of [0, 1, 2]) console.log(JSON.stringify(await go(`race ${how}`, async (how) => { W.stage = 'ride'; WC.undo('rode'); W.join(); await run(1); let n = 0, x = 0; const log = []; const t = await until(() => !W.surf.on, 130, () => { n++; if (how === 2 && n % 15 === 0) x = (Math.random() - 0.5) * 0.9; G.input.stick.x = x; const t = W.rideT; G.input.fake('ShiftLeft', how === 2 || (how === 1 && t % 12 > 6)); if (n % 400 === 0) log.push([Math.round(W.surf.p.x / 1e3), W.place, W.crew.all.map((o) => Math.round(W.surf.p.x - o.p.x))]); }); G.input.fake('ShiftLeft', false); G.input.stick.x = 0; await run(0.5); return [t, W.why, W.place, W.rideT, W.score | 0, log]; }, how))); },
    async slide() { await go('there', () => wild('comet')); await go('slide', async () => { W.stage = 'ice'; W.go('split'); W.open(); W.apart = W.view.apart = 1900; W.away_(false); await run(1.4); }); await look('sl1'); await go('b', () => run(1.5)); await look('sl2'); await go('c', async () => { await run(5); W.lead = 620; await run(0.6); }); await look('sl3'); await go('d', async () => { W.lead = 350; await run(0.5); return [W.lead, document.querySelector('.hud-bark')?.getBoundingClientRect()]; }); await look('sl4'); },
  };
  await P[part]?.(); done();
};
