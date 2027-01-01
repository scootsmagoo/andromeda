// The Exchange of Venar Prime, looked at and played. SHOTS=... node tools/shot.mjs tools/prime-exchange.mjs <part ...>. SUN=0.55 day, 0 dusk, -0.4 night.
//   views [plot ...]   each plot from the street and from the air            city      the ward from over its roofs
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), sun = +(process.env.SUN ?? 0.55), tag = sun < -0.1 ? 'night' : sun < 0.2 ? 'dusk' : 'day', [part, ...rest] = args;
  const bare = () => page.evaluate(() => { document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = 'hidden')); G.save.third = false; if (G.walker) G.walker.third = false; });
  /** The ship to a point over the plot, patch metres, looking at another. */
  const air = (name, from, to) => go(name, async ([from, to]) => { const p = await at(...from), q = await at(...to); if (G.walker) { G.board?.(); await run(0.3); } const b = G.world.nearest, f = G.flight, W = (v) => v.clone().applyQuaternion(b.quat).add(b.pos); f.take?.(); f.place(W(p), W(q)); f.vel.set(0, 0, 0); await run(2); f.place(W(p), W(q)); f.vel.set(0, 0, 0); G.ship.group && (G.ship.group.visible = false); return f.mode; }, [from, to]);
  const eye = (name, from, to) => go(name, async ([from, to]) => { const p = await at(...from); stand(p, level((await at(...to)).sub(p), p)); G.walker.pos.copy(p); face(await at(...to)); await run(0.05); return F(G.walker.pos.distanceTo(p)); }, [from, to]);
  if (part === 'views') for (const id of rest.length ? rest : ['floor', 'vault', 'lobby', 'weights', 'lean']) { const r = await go(id, ([id, sun]) => prime(id, { sun, back: 88 }), [id, sun]); ok('there', r?.mode === 'foot'); await bare(); await eye('eye', [+(process.env.EX ?? 10), 0.1, +(process.env.EZ ?? 92)], [0, +(process.env.UP ?? 34), 0]); await look(`${id}-${tag}`); if (process.env.HIGH) { await air('above', [150, +process.env.HIGH, 330], [0, 90, -20]); await look(`${id}-high-${tag}`); } }
  if (part === 'city') { await go('city', (sun) => prime('floor', { sun }), sun); await bare(); await air('over', [-520, 330, 760], [60, 120, 0]); await look(`ward-${tag}`); await air('over', [330, 90, 420], [0, 150, -40]); await look(`ward2-${tag}`); }
  done();
};
