// The Maw. Parts: look, near.
import { play } from './lib/play.mjs';
export default async (page, shot, base, [part = 'look', ...rest]) => {
  const { go, look, ok, done } = await play(page, shot, base);
  await go('go', async () => { const r = await wild('maw'); document.querySelectorAll('.hud-toasts, .hud-hint').forEach((e) => (e.style.display = 'none')); return r; });
  // The Maw's own axes, in holes.
  await go('axes', async () => { window.HOLE = (x, y, z) => new V(x, y, z).multiplyScalar(3000).applyQuaternion(W.quat).add(WC.at); window.at = async (p, look, up) => { G.flight.place(HOLE(...p), HOLE(...look), up ? HOLE(...up).sub(WC.at).normalize() : HOLE(0, 1, 0).sub(WC.at).normalize()); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; G.chase.quat.copy(G.flight.quat); await run(0.1); }; });
  await go('built', async () => until(() => W.ready, 30));
  const views = { edge: [[14, 1.2, 3], [0, 0, 0]], skim: [[6, 0.6, 0], [5, 0.35, -6]], deep: [[1.9, 0.35, 0], [0, 0, -2.4]], up: [[1.25, 0.2, 0], [9, 3, 0]], moon: [[-6.5, 4, -18], [-8.8, 1.8, -12.2]], river: [[-13.2, 1.6, -4], [-14, 1.2, 0]], lamp: [[18.9, 3.6, 6.75], [18.6, 3.42, 6.4]], him: [[0.74, 0.66, -0.95], [0.675, 0.594, -0.852]] };
  if (part === 'look') {
    await look('far'); await go('200', async () => wild('maw', 200e3)); await look('200km'); await go('60', async () => wild('maw', 45e3, [0.5, 0.25, 0.8])); await look('45km');
  } else if (part === 'views') { for (const n of (rest[0] ?? Object.keys(views).join()).split(',')) { await go(n, async ([p, l]) => { WC.done('hello'); await at(p, l); }, views[n]); await look(`v-${n}`); } }
  done();
};
