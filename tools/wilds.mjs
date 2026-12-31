// The parts every wild thing shares: getting there, bumping into it, shooting it, winning its gear. Written against a stand-in: use it as a start for a script of your own.
import { play } from './lib/play.mjs';
export default async (page, shot, base) => {
  const { go, look, ok, done } = await play(page, shot, base);
  const at = await go('go', async () => ({ ...(await wild('belt')), marks: G.wild.marks.map((m) => m.name), near: Object.fromEntries((await import('/src/universe/wilds.ts')).WILD.map((d) => { const t = performance.now(), n = G.wild.where(d.id); return [d.id, [n?.star.name, Math.round(performance.now() - t)]]; })) }));
  await look('wilds-far');
  console.log(await go('bump', async () => { await wild('belt', 3500); aim(WC.at); G.flight.throttle = 1; await keep('KeyW', 12); return { far: F(G.flight.pos.distanceTo(WC.at)), p: prompts(), t: toasts(), goal: document.querySelector('.hud-goal')?.textContent, been: G.save.wild }; }));
  console.log(await go('L', async () => { await tap('KeyL'); return toasts(); }));
  console.log(await go('shoot', async () => { await wild('belt', 6500, [0, 0, 1]); const f = W.foes()[0]; aim(f.pos); await keep('Mouse0', 6, () => aim(f.pos)); return [f.shield, f.hull, G.wild.rack.owned(), toasts()]; }));
  await look('wilds-foe');
  console.log(await go('gear', async () => { G.wild.rack.fetch('belt'); await run(1); return [G.wild.rack.use('belt'), G.wild.rack.state('belt')]; }));
  console.log(await go('leave', async () => { const s = G.wild.where('storm'); G.travel(s?.key ?? '', 'appear', s?.star); await run(2); return [G.mode, w0()]; function w0() { return G.wild.spots.map((q) => q.spot.name); } }));
  done();
};
