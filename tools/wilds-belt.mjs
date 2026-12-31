// The Shoals, looked at and played. Parts: look, sorts (one picture of a kind given by EXTRA=\&belt=ice)
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), part = args[0] ?? 'look', tag = args[1] ?? '';
  await go('go', async () => { const r = await wild('belt');
    // `side` 0 has the sun behind the camera, 1 ahead of it. `q` is a rock.
    window.by = async (q, k, side, up = 0.25) => { const p = new V(q.x, q.y, q.z).add(WC.at), s = G.world.nearest.sunDir, u = new V(0, 1, 0), x = u.clone().cross(s).normalize(), d = s.clone().multiplyScalar(1 - 2 * side).addScaledVector(x, 0.9 * (1 - Math.abs(side - 0.5))).addScaledVector(u, up).normalize(); G.flight.place(p.clone().addScaledVector(d, q.r * k), p); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; G.chase.quat.copy(G.flight.quat); await run(0.6); return [q.r, W.f.kind, G.world.renderer.info.render.triangles]; };
    window.bare = () => { if (!G.hidden) { G.hidden = true; G.hud.show(false); } G.ship.setVisible?.(true); };
    return r; });
  if (part === 'look') {
    await go('light', () => { bare(); const w = G.world, e = w.lit.uSunE.value, a = w.lit.uStarAmb.value; return { sun: [e.r, e.g, e.b].map((v) => F(v)), amb: [a.r, a.g, a.b].map((v) => F(v, 3)), exp: w.pipe.exposure }; });
    await look(`${tag}far`);
    await go('far2', async () => { const s = G.world.nearest.sunDir, d = s.clone().negate().addScaledVector(new V(0, 1, 0), 0.35).addScaledVector(new V(1, 0, 0), 0.4).normalize(); G.flight.place(WC.at.clone().addScaledVector(d, 130e3), WC.at); G.chase.quat.copy(G.flight.quat); await run(0.5); }); await look(`${tag}far2`);
    await go('a', () => by(W.f.big[0], 3.2, 0.25)); await look(`${tag}mountain`);
    await go('b', () => by(W.f.big[1], 4.2, 0.85)); await look(`${tag}tosun`);
    await go('c', () => by(W.f.lode(G.flight.pos.clone().sub(WC.at)), 4, 0.3)); await look(`${tag}close`);
  }
  if (part === 'sorts') { await go('light', () => bare()); await go('a', () => by(W.f.big[1], 3.4, 0.4)); await look(`${tag}a`); await go('b', () => by(W.f.big[2], 5, 0.8)); await look(`${tag}b`); }
  done();
};
