// Going to things as a player would, and a few looks at details. Args: first <ids>, mug, crowd.
import { play } from './lib/play.mjs';
export default async (page, shot, base) => {
  const { go, look, done } = await play(page, shot, base); const [part, ...ids] = process.argv.slice(2).filter((a) => /^[a-z0-9-]+$/.test(a));
  const P = {
    async first() { for (const id of ids) {
      await go(id, (id) => wild(id), id); await go('wait', async () => { await run(3); return { far: F(WC.far / 1e3), goal: document.querySelector('.hud-goal')?.textContent, prompts: prompts(), toasts: toasts() }; }); await look(`first-${id}-a`);
      await go('in', async () => { aim(WC.at); await keep('KeyW', 10); return { far: F(WC.far / 1e3), v: Math.round(G.flight.vel.length()), goal: document.querySelector('.hud-goal')?.textContent, prompts: prompts(), toasts: toasts() }; }); await look(`first-${id}-b`); } },
    async mug() { await go('mug', async () => { (G.save.wild ??= {}).prix = ['heat1', 'heat2', 'over']; await wild('prix', 5000); window.eye = async (s, x, y, s2, x2, y2) => { const S = W.stage; G.flight.place(S.spot(s, x, y, new V()).add(WC.at), S.spot(s2, x2, y2, new V()).add(WC.at)); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; G.chase.quat.copy(G.flight.quat); await run(0.1); }; const w = -(W.stage.track.w[0] + 74); await eye(-300, w + 120, 640, 60, w, 640); await run(1); }); await look('mug'); await go('c', async () => { await eye(-200, 30, 60, -100, 200, 90); await run(2); }); await look('crowd2'); },
  };
  await P[part]?.(); done();
};
