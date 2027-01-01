// Venar Prime, plot by plot, from the street and from above. SHOTS=shots node tools/shot.mjs tools/prime.mjs [plot or ward ...]. SUN=0.55 day, 0 dusk, -0.4 night. HIGH=metres over the middle as well.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), sun = +(process.env.SUN ?? 0.55), high = +(process.env.HIGH ?? 0);
  for (const id of args.length ? args : ['throne']) {
    const r = await go(id, ([id, sun]) => prime(id, { sun }), [id, sun]); ok('on foot', r?.mode === 'foot'); await page.evaluate(() => { document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = 'hidden')); G.save.third = G.walker.third = false; }); await look(`${id}-street`);
    if (high) { await go('above', async (h) => { const p = await at(h * 0.9, h, h * 0.9), q = await at(0, 30, 0); G.board?.(); await run(0.3); const b = G.world.nearest, f = G.flight; f.take?.(); f.place(b.toWorld?.(p, new V()) ?? p.clone().applyQuaternion(b.quat).add(b.pos), q.clone().applyQuaternion(b.quat).add(b.pos)); f.vel.set(0, 0, 0); await run(3); return f.mode; }, high); await look(`${id}-above`); }
  }
  done();
};
