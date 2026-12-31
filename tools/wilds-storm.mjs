// The storm. node tools/shot.mjs tools/wilds-storm.mjs <part>: far near canyon inside eye
import { play } from './lib/play.mjs';
export default async (page, shot, base, [part = 'far']) => {
  const { go, ok, done } = await play(page, shot, base);
  await page.evaluate(() => {
    /** Several frames, drawn: the cloud settles over a few. */
    window.settle = async (n = 10) => { document.querySelectorAll('.hud-banner.on,.hud-toast').forEach((e) => e.classList.remove('on')); G.fade = 1; for (let i = 0; i < n; i++) { G.step(1 / 60); await new Promise((r) => setTimeout(r, 1)); } G.world.renderer.getContext().finish(); };
    /** Local kilometres to system space. */ window.loc = (x, y, z) => new V(x, y, z).multiplyScalar(1000).applyQuaternion(W.turn).add(WC.at);
    window.stand = (a, b) => { const f = G.flight; f.place(loc(...a), loc(...b)); f.vel.set(0, 0, 0); f.throttle = 0; G.chase.quat.copy(f.quat); };
  });
  if (process.env.BARE) await page.addStyleTag({ content: '.hud,.hud-prompt,.hud-toasts,#hud{opacity:0!important}' });
  const look = async (name, n) => { await page.evaluate((k) => settle(k), n); await shot(name); };
  if (part === 'far') {
    await go('go', () => wild('storm', 200e3)); await look('far200');
    await go('side', () => { stand([120, 25, 60], [0, 5, 0]); return [W.shape.form, W.shape.hand]; }); await look('far-side');
    await go('top', () => stand([60, 95, 80], [0, 0, 0])); await look('far-top');
    await go('close', () => { const p = W.shape.path(76); stand([p.x, 7, p.z], [0, 4, 0]); }); await look('near');
    await go('canyon', () => { const p = W.shape.rods[0], q = W.shape.rods[1]; stand([p.x, p.y, p.z], [q.x, q.y + 1, q.z]); }); await look('canyon');
    await go('eye', () => { stand([7, 2, 0], [-10, 7, 3]); }); await look('eye');
    await go('cavern', () => { const c = W.shape.cavern; stand([c.x + 4, c.y, c.z], [c.x, c.y, c.z]); }); await look('cavern');
  }
  ok; done();
};
