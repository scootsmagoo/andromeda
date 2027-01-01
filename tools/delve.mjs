// Goes down the deep places (src/game/steads/delve). Parts: look[:sort[:floor[:rooms]]], mouth[:sort[:sun]].
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), parts = args?.length ? args : ['look'];
  for (const part of parts) {
    const [what, sort, floor, seat] = part.split(':');
    if (what === 'look') {
      await go('stead', async () => window.S ? 0 : stead('delve', { nth: 0 }));
      for (const q of (sort ? [sort] : ['hold', 'bank', 'mine', 'crypt', 'hulk', 'pumps', 'works', 'gaol', 'library'])) {
        const n = +(floor || 2), rooms = await go(q, async ([q, n]) => { const t = P.dive(n, q); await run(0.3); const t0 = performance.now(); while (!P.now.fine) { P.now.step(); } const F0 = P.now.plan; G.armed.kit.shield = 9999; window.DF = F0; return { t, fine: Math.round(performance.now() - t0), verts: P.now.root.children.reduce((a, m) => a + m.geometry.attributes.position.count, 0), pieces: P.now.root.children.length, rooms: F0.rooms.map((r) => `${r.id}${r.role}/${r.shape}`).join(' '), foes: F0.foes.length, traps: F0.traps.length }; }, [q, n]);
        const ids = await go('rooms', async () => { const main = DF.rooms.filter((r) => r.main), w = DF.rooms.find((r) => r.role === 'wonder'); return [0, main[1].id, main.find((r, i) => i > 1 && r.shape !== 'hall')?.id ?? main[2].id, w.id]; });
        for (const id of (seat ? seat.split(',').map(Number) : ids)) { await go(`room ${id}`, async (id) => { const R = DF.rooms[id], d = R.ways.map((w) => { const W = DF.ways[w], m = W.a === id; return m ? [W.x0, W.z0] : [W.x1, W.z1]; })[0]; const x = d[0] + (R.x - d[0]) * 0.08, z = d[1] + (R.z - d[1]) * 0.08; stand(new V(x, R.y, z), new V(R.x - x, 0, R.z - z).normalize()); face(new V(R.x, R.y + 1.6, R.z)); await run(0.5); await see(); const i = G.world.renderer.info; return { role: R.role, shape: R.shape, tris: Math.round(i.render.triangles / 1e3), calls: i.render.calls }; }, id); await look(`d-${q}-${n}-${id}`); }
      }
    }
    if (what === 'mouth') {
      await go('stead', async () => window.S ? 0 : stead('delve', { nth: 0, back: 30 }));
      for (const q of (sort ? sort.split(',') : ['hold', 'bank', 'mine', 'crypt', 'hulk', 'pumps', 'works', 'gaol', 'library'])) {
        await go(`mouth ${q}`, async ([q, sun]) => {
          const DelvePlace = P.constructor, U = G.field.layers.find((l) => l.up instanceof Map && l.makers).up; DelvePlace.force = q; P.dispose(); U.delete(S.id);
          const t = await until(() => U.get(S.id)?.p?.ready, 30); window.P = U.get(S.id).p; hour(P.body, P.stead.dir, sun); const a = await at(11, 0, 20), m = await at(0, 6, -12); stand(a, m.clone().sub(a).normalize()); face(m); await run(1); const tr = await see(); return { t, sort: P.sort, tris: tr, calls: G.world.renderer.info.render.calls, said: toasts() };
        }, [q, +(floor || 0.6)]); await look(`mouth-${q}-${floor || 'day'}`);
      }
    }
  }
  done();
};
