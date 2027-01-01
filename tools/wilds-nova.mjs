// The Old Light. Parts: see the bottom.
import { play } from './lib/play.mjs';
export default async (page, shot, base, [part = 'look', ...rest]) => {
  const { go, look, ok, done } = await play(page, shot, base);
  console.log(await go('go', async () => { const r = await wild('nova'); return r; }));
  await go('pilot', async () => {
    document.querySelectorAll('.hud-toasts, .hud-hint').forEach((e) => (e.style.display = 'none'));
    window.L = (x, y, z) => new V(x, y, z).applyQuaternion(W.quat).add(WC.at);
    window.pose = async (p, l) => { G.flight.place(L(...p), L(...l), L(0, 1, 0).sub(WC.at)); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; G.chase.quat.copy(G.flight.quat); await run(0.15); };
  });
  if (part === 'star') {
    for (const a of (rest[0] ?? '0,0.5,1').split(',')) { await go('age', async (a) => { W.star.u.uAge.value = +a; W.star.u.uBeat.value = 0.3; await pose([30e3, 6e3, 0], [0, 0, 0]); }, a); await look(`star-${a}`); await go('n', async () => pose([12.2e3, 2e3, 0], [9e3, 3e3, -9e3])); await look(`near-${a}`); }
  }
  if (part === 'far') { await look('far'); }
  done();
};
