// Walks about the granary, spa, arena, relay, pilgrims' mountain and library in the real game, on the keys. Needs CivicLayers to be in towns/civics.ts.
//   SHOTS=shots node tools/shot.mjs tools/civicworks.mjs [pilgrim spa pleasure signal university granary]
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  await page.evaluate(async () => {
    const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { FACTIONS } = await import('/src/universe/civ.ts'), { CityLayout } = await import('/src/universe/citylayout.ts'), { Terrain } = await import('/src/universe/terrain.ts');
    window.works = () => G.field.layers.flatMap((l) => (Array.isArray(l.up) ? [l] : []))[0] ?? null;
    window.town = async (purpose) => {
      for (const f of FACTIONS) for (const s of starsNear(f.seat, 60).slice(0, 14)) for (const [i, d] of generateSystem(s).planets.entries()) {
        if (!d.cities.length || d.type === 'city') continue; const Q = new CityLayout(new Terrain(d), f.style); for (const c of Q.terrain.cities) {
          const S0 = Q.scheme({ ...Q.toCell(c.x, c.y, c.z), site: c }); if (S0.purpose !== purpose || !S0.civic.great) continue;
          if (G.walker) { G.board?.(); await run(0.3); } if (G.world.sys.star.seed !== s.seed) G.arrive(s, i); await run(0.5);
          const b = G.world.planets[i], site = b.terrain.cities.find((q) => q.name === c.name), m = G.locals.marks.find((q) => q.city === site); hour(b, new V(site.x, site.y, site.z), 0.5);
          G.put(m, true); await until(() => G.flight.mode === 'landed', 90); if (G.flight.mode !== 'landed') return 'did not land'; if (G.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => G.mode === 'foot', 12);
          const L = G.locals.city.layout, S = L.scheme({ ...L.toCell(site.x, site.y, site.z), site }), o = L.fetch(S.face, ...S.civic.great), [x0, x1, z0, z1] = o.lot;
          const at = (x, y, z) => { const p = [0, 0, 0]; L.at(o, x + (x0 + x1) / 2, z + (z0 + z1) / 2, p); return new V(...p).setLength(L.R + o.ground + y); };
          window.T = { b, L, o, at, W: (x1 - x0) / 2, D: (z1 - z0) / 2, live: () => works()?.up.find((u) => u.o === o || (u.o.cx === o.cx && u.o.cy === o.cy))?.layer ?? null, high: () => F(G.walker.pos.length() - L.R - o.ground), where: () => { const p = T.live().plot; p.at(G.walker.pos); return [F(p.x), F(p.y), F(p.z)]; } };
          stand(at(0, 0.2, T.D + 1), at(0, 0, 0).sub(at(0, 0, 9)).normalize()); await until(() => !G.locals.city.busy && T.live() && !T.live().busy, 40); await run(0.5);
          return { town: site.name, purpose: S.purpose, style: L.style, up: works()?.up.length, high: T.high() };
        }
      }
      return 'none found';
    };
    /** Puts the feet at a height, on whatever is there. */
    window.put = async (x, y, z, look) => { stand(T.at(x, y, z), T.at(...look).sub(T.at(x, y, z)).normalize()); G.walker.pos.copy(T.at(x, y + 0.1, z)); await run(0.4); return T.where(); };
    window.via = async (...ps) => { const r = []; for (const [x, y, z] of ps) { r.push(await walk(T.at(x, y, z), 1.1, 60)); } return { at: T.where(), r }; };
  });
  for (const p of args.length ? args : ['pilgrim', 'spa', 'pleasure', 'signal', 'university', 'granary']) {
    const t = await go(`${p}: landing`, (q) => town(q), p); if (!ok('a town of that kind, with its moving parts up', t?.purpose === p && t.up > 0) && !t?.town) continue;
    if (p === 'pilgrim') {
      const r = await go('  up the steps', async () => { const q = T.live().q; const v = await via([1, q.top, q.half[q.n - 1] - 1], [1, q.sill, 6]); return { ...v, sill: F(q.sill) }; }); ok('one can climb to the top', r?.at[1] > r?.sill - 0.7);
      const b = await go('  the bell', async () => { const q = T.live().q; await via([1, q.top, q.half[q.n - 1] - 2.4]); face(T.at(0, q.top + 2, q.bell.z)); await run(0.3); const l = G.field.act?.label ?? T.live().acts(G.walker.pos)[0]?.label, was = T.live().rung; await tap('KeyE'); await run(0.7); return { l, rung: T.live().rung !== was, off: T.live().acts(G.walker.pos)[0]?.off }; }); ok('and ring the bell with E', b?.rung);
      await go('  a look', async () => { const q = T.live().q; await put(3, q.top, q.half[q.n - 1] + 5, [0, q.top + 5, 0]); face(T.at(0, q.top + 6, 0)); return T.where(); }); await look('works-pilgrim');
    }
    if (p === 'spa') {
      const r = await go('  into a pool', async () => { const q = T.live().q, b = q.pools.filter((u) => u.y < 1).sort((u, v) => u.x - v.x)[0]; await put(0, 0.2, b.z, [b.x, 1, b.z]); const s = Math.sign(b.x); let top = -9; G.input.fake('KeyW', true); for (let i = 0; i < 80 && Math.hypot(T.where()[0] - b.x, T.where()[2] - b.z) > 2; i++) { face(T.at(b.x, 1, b.z)); G.walker.pitch = 0; await run(0.1); top = Math.max(top, T.where()[1]); } G.input.fake('KeyW', false); await run(1.6); void s; return { at: T.where(), rim: F(top), floor: b.y, offer: T.live().acts(G.walker.pos)[0]?.label, off: T.live().acts(G.walker.pos)[0]?.off }; }); ok('over the lip and down into the water', r?.rim > r?.floor + 0.4 && r.at[1] < r.floor + 0.3 && r.offer);
      const h = await go('  soak', async () => { await keep('KeyE', 3.6); return toasts(); }); ok('and lie in it', h?.some((x) => /Warm/.test(x))); await go('  a look', async () => { face(T.at(0, 8, -40)); }); await look('works-spa');
    }
    if (p === 'pleasure') {
      const r = await go('  in by a way under the seats', async () => { const q = T.live().q, a = 1.5 * Math.PI / 4 + Math.PI / 8 - Math.PI / 4, c = Math.cos(a), s = Math.sin(a); await put(c * (q.R + 6), 0.2, q.z + s * (q.R + 6), [c * 10, 1, q.z + s * 10]); return via([c * 12, 0.2, q.z + s * 12]); }); ok('one comes out on the field', r && Math.abs(r.at[1]) < 1.2);
      const u = await go('  up the seats', async () => { const q = T.live().q, a = Math.PI / 4; const v = await via([Math.cos(a) * (q.R - 6), q.top, q.z + Math.sin(a) * (q.R - 6)]); return { ...v, top: q.top }; }); ok('and can climb to the top of them', u?.at[1] > u?.top - 0.1); await go('  a look', async () => { const q = T.live().q; face(T.at(0, q.top * 0.7, q.z)); }); await look('works-pleasure');
      const w = await go('  against the wall of the way in', async () => { const q = T.live().q, a = Math.PI / 8, c = Math.cos(a), s = Math.sin(a), r = q.R - 9; await put(c * r, 0.2, q.z + s * r, [c * r - s * 9, 1, q.z + s * r + c * 9]); G.input.fake('KeyW', true); await run(2, 1 / 30, () => face(T.at(c * r - s * 9, 1.6, q.z + s * r + c * 9))); G.input.fake('KeyW', false); const [x, y, z] = T.where(); return { off: F((z - q.z) * c - x * s), y }; }); ok('which is solid', w && Math.abs(w.off) < 2.2 && w.y < 0.6);
    }
    if (p === 'signal') { const r = await go('  up to the roof of the house', async () => { const q = (await import('/src/universe/civic/signal.ts')).relay(T.o); await put(q.R + 13, 0.2, q.z, [0, 5, q.z]); const v = await via([q.R - 4, q.H, q.z]); return { ...v, H: q.H }; }); ok('by the outside stair', r?.at[1] > r?.H - 0.1); await go('  a look', async () => face(T.at(0, 40, -4))); await look('works-signal'); }
    if (p === 'university') { const r = await go('  up to the door', async () => { const q = (await import('/src/universe/civic/university.ts')).library(T.o); const v = await via([0, q.base, q.door + 1.8]); return { ...v, base: q.base }; }); ok('by the steps', r?.at[1] > r?.base - 0.1); await go('  a look', async () => { await put(20, 0.2, T.D + 6, [0, 20, 0]); face(T.at(0, 18, 0)); }); await look('works-university'); }
    if (p === 'granary') { const r = await go('  up beside the water', async () => { const q = (await import('/src/universe/civic/granary.ts')).terraces(T.o); await put(11.7, 0.2, T.D, [11.7, 5, 0]); const v = await via([11.7, q.top, q.zTop - q.run - 0.8]); return { ...v, top: q.top }; }); ok('to the highest terrace', r?.at[1] > r?.top - 0.1); await look('works-granary'); }
    await go('  cost', async () => { const L = works(), c = G.field.c ?? null; let t = 0, m = 0; if (!c) return 'no context to be had'; for (let i = 0; i < 300; i++) { const a = performance.now(); for (const u of L.up) u.layer.update(1 / 60, c); const u = performance.now() - a; t += u; m = Math.max(m, u); } return { mean: F(t / 300, 3), worst: F(m, 1) }; });
    const g = await go('  gone and back', async () => { const n = works().up.length, l = T.b.group.children.length, info = G.world.renderer.info.memory.geometries, p = G.walker.pos.clone(); stand(p.clone().normalize().applyAxisAngle(new V(0, 1, 0), 0.06).multiplyScalar(p.length()), new V(0, 0, 1)); await run(3); const none = works().up.length, kids = T.b.group.children.length; stand(p, new V(0, 0, 1)); await run(6); return { n, none, back: works().up.length, l, kids, info, now: G.world.renderer.info.memory.geometries }; }); ok('taken down when left, and put up again', g?.none === 0 && g.back === g.n);
  }
  done();
};
