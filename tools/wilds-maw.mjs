// The Maw. Parts: look, near.
import { play } from './lib/play.mjs';
export default async (page, shot, base, [part = 'look']) => {
  const { go, look, ok, done } = await play(page, shot, base);
  await go('go', async () => { const r = await wild('maw'); document.querySelectorAll('.hud-toasts, .hud-hint').forEach((e) => (e.style.display = 'none')); return r; });
  // The Maw's own axes, in holes.
  await go('axes', async () => { window.HOLE = (x, y, z) => new V(x, y, z).multiplyScalar(3000).applyQuaternion(W.quat).add(WC.at); window.at = async (p, look, up) => { await wild('maw', 60e3); G.flight.place(HOLE(...p), HOLE(...look), up ? HOLE(...up).sub(WC.at).normalize() : HOLE(0, 1, 0).sub(WC.at).normalize()); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; G.chase.quat.copy(G.flight.quat); await run(0.1); }; });
  if (part === 'look') {
    await look('far');
    await go('200', async () => wild('maw', 200e3)); await look('200km');
    await go('60', async () => wild('maw', 45e3, [0.5, 0.25, 0.8])); await look('45km');
  }
  if (part === 'near') {
    for (const [n, p, l] of [['edge', [14, 1.2, 3], [0, 0, 0]], ['over', [7, 0.8, 0], [3, 0, -9]], ['skim', [6, 0.3, 0], [5, 0.2, -6]], ['deep', [1.9, 0.35, 0], [0, 0, -2.4]], ['up', [1.25, 0.2, 0], [9, 3, 0]]]) { await go(n, async ([p, l]) => at(p, l), [p, l]); await look(`n-${n}`); }
  }
  done();
};
