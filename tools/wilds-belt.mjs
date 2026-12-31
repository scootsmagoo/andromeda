// The Shoals, looked at and played. Parts: look, sorts (one picture of a kind given by EXTRA=\&belt=ice)
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), part = args[0] ?? 'look', tag = args[1] ?? '';
  await go('go', async () => { const o = G.talk.open.bind(G.talk); G.talk.open = (v) => { if (v.name !== 'Wren Ottoline') o(v); }; const r = await wild('belt');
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
  if (part === 'hollow') {
    await go('light', () => bare()); await go('dug', async () => { const t = performance.now(); await until(() => W.hollow?.ready, 200); const h = W.hollow; window.HP = (v) => v.clone().add(h.at).add(WC.at); window.on = async (R, s, ds = 200) => { const a = HP(R.at(s, new V())), b = HP(R.at(s + ds, new V())); G.flight.place(a, b); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; G.chase.quat.copy(G.flight.quat); await run(0.5); return [W.run.state, W.run.where, F(W.f.dark), F(W.gap(G.flight.pos)), G.world.renderer.info.render.triangles, G.world.renderer.info.render.calls]; }; return [h.ready, performance.now() - t, h.way.length, h.back.length]; });
    await go('out', async () => { const h = W.hollow, d = h.way.dir(430, new V()), u = new V(0, 1, 0).cross(d).normalize(); const p = HP(h.mouth); G.flight.place(p.clone().addScaledVector(d, -9000).addScaledVector(u, 2500), HP(new V())); G.chase.quat.copy(G.flight.quat); await run(0.5); return h.mouth.length(); }); await look(`${tag}h-out`);
    await go('mouth', async () => { const h = W.hollow, d = h.way.dir(430, new V()), u = new V(0, 1, 0).cross(d).normalize(); const p = HP(h.mouth); G.flight.place(p.clone().addScaledVector(d, -1400).addScaledVector(u, 300), p); G.chase.quat.copy(G.flight.quat); await run(0.5); }); await look(`${tag}h-mouth`);
    console.log(await go('t1', () => on(W.hollow.way, 1700))); await look(`${tag}h-t1`);
    console.log(await go('t2', () => on(W.hollow.way, 5000 / 12320 * W.hollow.way.length - 350))); await look(`${tag}h-t2`);
    console.log(await go('t3', () => on(W.hollow.way, 7900 / 12320 * W.hollow.way.length - 420))); await look(`${tag}h-t3`);
    console.log(await go('core', () => on(W.hollow.way, W.hollow.way.length - 250, 240))); await look(`${tag}h-core`);
  }
  done();
};
