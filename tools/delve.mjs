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
          const { DelvePlace } = await import('/src/game/steads/delve/index.ts'), old = P, L = G.field.places; DelvePlace.force = q; for (const [k, v] of L) if (v === old) { old.dispose(); L.delete(k); }
          const t = await until(() => [...L.values()].some((v) => v.kits && v !== old && v.ready), 30); window.P = [...L.values()].find((v) => v.kits && v !== old); hour(P.body, P.stead.dir, sun); stand(at(13, 0, 22), at(0, 0, -13).sub(at(13, 0, 22)).normalize()); face(at(2, 5, -10)); await run(1); const tr = await see(); return { t, sort: P.sort, tris: tr, calls: G.world.renderer.info.render.calls, near: toasts() };
        }, [q, +(floor || 0.6)]); await look(`mouth-${q}-${floor || 'day'}`);
      }
    }
  }
  done();
};
