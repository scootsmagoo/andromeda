// Who is in the streets of Venar Prime. Parts: count (people on screen and what a frame of them costs, by ward), and the rest below.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), want = (p) => !args?.length || args.includes(p);
  const W = (process.env.W ?? 'strip').split(',');
  if (want('count')) for (const w of W) {
    (await go(`there ${w}`, async ([w, sun]) => prime(w, { back: 92, side: 0.6, sun }), [w, +(process.env.SUN ?? 0.98)]));
    await go('street', async () => {
      const S = G.locals.people.street; await run(4);
      // Down the longest pavement about, from the middle of it.
      const n = S.near.reduce((b, s) => (!b || s.corner[0].distanceTo(G.walker.pos) < b.corner[0].distanceTo(G.walker.pos) ? s : b), null), c = n.corner; const a = c[0].clone().lerp(c[1], 0.12); stand(a, level(c[1].clone().sub(a), a)); face(c[1].clone().setLength(a.length() + 1.2)); await run(6);
    });
    await look(`crowd-${w}`);
    await go('cost', async () => {
      const t = [], p = []; const P = G.locals.people, u = P.update.bind(P); P.update = (...a) => { const s = performance.now(); u(...a); p.push(performance.now() - s); }; G.world.draw = () => {};
      // The same frame as it was before there was a crowd, in the same breath.
      const extra = {}, Cr = window.CROWDS; if (Cr) { const g = () => { const q = []; for (let i = 0; i < 60; i++) { const s = performance.now(); G.step(1 / 60); q.push(performance.now() - s); } return F(q.sort((x, y) => x - y)[30], 2); }; for (let k = 0; k < 3; k++) { Cr.off = true; G.step(1 / 60); (extra.without ??= []).push(g()); Cr.off = false; G.step(1 / 60); (extra.with ??= []).push(g()); } p.length = 0; }
      for (let i = 0; i < 90; i++) { const s = performance.now(); G.step(1 / 60); t.push(performance.now() - s); } delete P.update; const mid = (l) => F(l.sort((x, y) => x - y)[l.length >> 1], 2);
      const S = P.street, f = G.walker.pos, all = S.people.filter((q) => q.here > 0.5), fw = G.walker.fwd, seen = all.filter((q) => { const d = q.p.clone().sub(f), l = d.length(); return l < 150 && d.dot(fw) / l > 0.6; });
      const C = window.CROWDS, more = C?.stats?.() ?? {};
      return { ws: F(G.world.renderer.domElement.width,0), people: all.length, ahead150: seen.length, ahead40: seen.filter((q) => q.p.distanceTo(f) < 40).length, within25: all.filter((q) => q.p.distanceTo(f) < 25).length, stepMs: mid(t), peopleMs: mid(p), calls: G.world.renderer.info.render.calls, tris: G.world.renderer.info.render.triangles, ...more, ...extra };
    });
  }
  done();
};
