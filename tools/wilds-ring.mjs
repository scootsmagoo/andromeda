// The Hoop. Parts: look [names].
import { play } from './lib/play.mjs';
export default async (page, shot, base, [part = 'look', ...rest]) => {
  const { go, look, ok, done } = await play(page, shot, base);
  await go('go', async () => { const r = await wild('ring'); document.querySelectorAll('.hud-toasts, .hud-hint').forEach((e) => (e.style.display = 'none')); return r; });
  await go('built', async () => { const t = performance.now(); for (let i = 0; i < 300 && !W.ready; i++) { await run(0.1); await new Promise((r) => setTimeout(r, 60)); } return [W.ready, Math.round(performance.now() - t), W.ring?.land?.count]; });
  // Round, across and up, all in the ring's own terms; looks along `to` the same way.
  await go('axes', async () => { window.RP = (th, y, h) => W.ring.toWorld(W.ring.place(th, y, h, new V()), new V()); window.at = async (p, l) => { const up = W.ring.dirWorld(W.ring.up(W.ring.place(...p, new V()), new V()), new V()); G.flight.place(RP(...p), RP(...l), up); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; G.chase.quat.copy(G.flight.quat); W.ring.L.turn = p[0] + 1.05 + (window.DARK ?? 0); await run(0.15); }; });
  const views = { far: null, in: [[0.0, 0, 3000], [0.35, 0, 2500]], low: [[0.0, 300, 260], [0.03, 900, 230]], up: [[0.2, 0, 900], [1.5, 0, 9000]], town: [[-0.012, 500, 420], [0.0, 2000, 60]], sea: [[1.8, 2000, 1500], [2.02, 10500, 500]], sun: [[0.5, 0, 82000], [2.4, 0, 97000]], engine: [[0.36, 19000, 5000], [0.42, 13700, 1500]], under: [[0.5, -20000, -24000], [0.9, 0, 0]], hill: [[2.75, 6000, 2600], [2.85, 9500, 1500]] };
  if (part === 'look') for (const n of (rest[0] ?? Object.keys(views).join()).split(',')) { if (views[n]) await go(n, async ([p, l]) => { await at(p, l); return [W.ring.land.count, W.ring.inside]; }, views[n]); await look(n); }
  void ok; done();
};
