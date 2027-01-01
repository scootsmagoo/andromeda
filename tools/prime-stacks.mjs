// The Stacks, part by part. SHOTS=shots node tools/shot.mjs tools/prime-stacks.mjs [part ...]
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base); const sun = +(process.env.SUN ?? 0.55);
  const clean = () => page.evaluate(() => { document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = 'hidden')); });
  /** The eye anywhere, patch metres, looking anywhere: from the ship, so nothing has to hold it up. */
  const fly = async (name, from, to) => { await go(name, async ([f, t]) => { const p = await at(...f), q = await at(...t); if (G.walker) { G.board?.(); await run(0.3); } const b = G.world.nearest, F = G.flight; F.take?.(); F.place(p.applyQuaternion(b.quat).add(b.pos), q.applyQuaternion(b.quat).add(b.pos)); F.vel.set(0, 0, 0); G.chase.quat.copy(F.quat); await run(2.5); return F.mode; }, [from, to]); await clean(); await look(name); };
  const parts = {
    async far() { const r = await go('hive', (sun) => prime('hive', { sun, back: 90 }), sun); ok('built', r.built); await clean(); await look('hive-street'); await fly('hive-air', [330, 230, 330], [0, 110, 0]); },
  };
  for (const p of args.length ? args : ['far']) await parts[p]();
  done();
};
