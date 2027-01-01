// Looks at villages and plays in them. Parts: `way:<way>[:day|dusk|night|all]`, and the ones further down. Start a part with no village named and it takes the nearest.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  await page.evaluate(async () => {
    const { wayOf } = await import('/src/universe/village-plan.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { enrol } = await import('/src/universe/steads.ts'), { Country } = await import('/src/universe/outskirts.ts'), { Terrain } = await import('/src/universe/terrain.ts'), { explorable } = await import('/src/universe/sites.ts'), w = G.world;
    /** The nth village in `stead()`'s own order that is built a given way. */
    window.nthOf = (way, skip = 0, feast) => { let n = 0; for (const s of [w.sys.star, ...starsNear(w.sys.star.pos, 40)]) for (const d of generateSystem(s).planets) { if (!explorable(d) || d.type === 'city') continue; const q = enrol(new Country(new Terrain(d))); let r = q.next(); while (!r.done) r = q.next(); for (const x of r.value.filter((x) => x.kind === 'village')) { if (!way || wayOf(d.seed, x.nth, d.type, x.people, x.seed) === way) if (!(skip-- > 0)) return n; n++; } if (n > 90) return 0; } return 0; };
    window.village = async (way, o = {}) => stead('village', { ...o, nth: way ? nthOf(way, o.skip ?? 0) : o.nth ?? 0 });
    /** Stands at patch metres looking at patch metres. */
    window.put = (x, z, tx, tz, ty, y) => { const W = G.walker, p = P.seat.global(x, y ?? P.ground(x, z), z, new V()), m = P.seat.global(tx, ty ?? P.ground(tx, tz) + 1.5, tz, new V()); stand(p, level(m.clone().sub(p), p)); if (y !== undefined) { W.pos.copy(P.seat.global(x, y + 0.05, z, new V())); } face(m); };
    window.stats = async () => { await see(); const i = G.world.renderer.info; return { tris: Math.round(i.render.triangles / 1e3), calls: i.render.calls }; };
  });
  const parts = {
    async way(way, when = 'day', skip = '0') {
      const r = await go(`way ${way}`, async ([w, k]) => { const r = await village(w, { skip: +k, sun: 0.5 }); return { ...r, way: P?.way, verts: P && [P.W.far.k.nv, P.W.near.k.nv, P.W.deep.k.nv, P.W.lit.nv], houses: P?.plan.houses.length, folk: P?.souls.length }; }, [way, skip]); ok(`${way} is there`, r?.built && r.way === way);
      if (when === 'day' || when === 'all') { await go('from the hill', async () => { const L = P.plan; put(70, 150, 0, 0, L.mid.y + 8); return stats(); }); await look(`v-${way}-1`); await go('the middle', async () => { const M = P.plan.mid, R = P.plan.midR; P.me; put(M.x + Math.sin(0.6) * (R - 1), M.z + Math.cos(0.6) * (R - 1), M.x - 6, M.z - 8, M.y + 2, M.y); await run(0.5); return stats(); }); await look(`v-${way}-2`); }
      if (when === 'night' || when === 'all') { await go('dusk', async () => { hour(G.near.body, S.dir, 0.03); const M = P.plan.mid, R = P.plan.midR; put(M.x + 30, M.z + 44, M.x, M.z, M.y + 4); await run(3); return stats(); }); await look(`v-${way}-3`); }
      if (when === 'in') { for (const u of ['inn', 'home', 'work']) { await go(u, async (u) => { const h = P.plan.houses.find((q) => q.use === u), o = (a, b) => { const c = Math.cos(h.r), s = Math.sin(h.r); return [h.x + c * a + s * b, h.z - s * a + c * b]; }; put(...o(h.w * 0.1, h.d * 0.8), ...o(-h.w * 0.25, -h.d), h.y + 1.1, h.y + 0.02); await run(0.6); return stats(); }, u); await look(`v-${way}-${u}`); } }
    },
  };
  for (const a of args?.length ? args : ['way:street']) { const [p, ...r] = a.split(':'); await parts[p](...r); } done();
};
