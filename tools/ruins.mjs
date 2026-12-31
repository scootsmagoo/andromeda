// What a battle does to the houses along its street: what is down on arrival, shells on a house until it goes, and standing under one.
// SHOTS=shots node tools/shot.mjs tools/ruins.mjs [arrive shell under save air]
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), want = (p) => !args.length || args.includes(p);
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 700)); });
  const s = await go('siege', async ([nth, sun]) => {
    const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { CityLayout } = await import('/src/universe/citylayout.ts'), { Terrain } = await import('/src/universe/terrain.ts');
    const { callBattle, siegeOf } = await import('/src/universe/war.ts'), { warStreet } = await import('/src/universe/siegemap.ts'), { FACTIONS } = await import('/src/universe/civ.ts');
    window.BF = () => G.field.layers.find((l) => 'works' in l && 'shells' in l); let k = 0;
    window.state = () => { const X = BF(), H = X.houses.map((h) => G.havoc.taken(h).how); return { houses: H.length, untouched: H.filter((h) => h === null).length, mark: H.filter((h) => h === 0).length, hole: H.filter((h) => h === 1).length, top: H.filter((h) => h === 2).length, fall: H.filter((h) => h >= 3).length, razed: X.razed, falling: G.havoc.show.falling, acts: G.havoc.show.acts.size }; };
    for (const s of starsNear([-60000, 0, -6000], 90)) {
      const sys = generateSystem(s), f = sys.civ.faction && callBattle(s, sys.civ); if (!f) continue; const at = siegeOf(f, sys); if (!at || at.city.dome || k++ < nth) continue;
      const T = new Terrain(at.planet), site = T.cities.find((c) => c.seed === at.city.seed); if (!warStreet(new CityLayout(T, FACTIONS[at.city.faction].style), site, 3, f.seed)) continue;
      G.arrive(s, at.planet.id); await run(1); const b = G.world.planets[at.planet.id]; hour(b, new V(site.x, site.y, site.z), sun);
      G.travel(G.locals.marks.find((m) => m.body === b && m.city && m.city.name === site.name).key, 'appear'); await until(() => G.flight.mode === 'landed', 60); if (G.talk.isOpen) await tap('Escape'); await run(1); window.air0 = 1;
      if (window.AIR) return { town: site.name }; await tap('KeyE'); await until(() => G.mode === 'foot', 15); await until(() => BF().works.length && BF().works.length === BF().corners.length, 20); await run(8);
      return { town: site.name, holds: FACTIONS[at.holds].short, comes: FACTIONS[at.comes].short, fined: G.save.purse.credits, ...state() };
    }
  }, [Number(process.env.NTH ?? 0), Number(process.env.SUN ?? 0.5)]); ok('landed in a town with holes in it', s?.fall > 0 && s?.hole + s?.top > 0);
  await page.evaluate(() => {
    window.post = async (i, z, x = 4, back = false) => { const w = BF().works[i], p = w.global(x, z, new V()), q = w.global(0, back ? z * 2 : 0, new V()); stand(p, q.clone().sub(p)); q.setLength(q.length() + 14); face(q); await run(0.3); };
    window.spotOf = (h, up = 0.5) => { const o = h.o, r = o.ground + G.havoc.city.layout.R + h.H * up; return new V(...[0, 1, 2].map((j) => o.dir[j] * r + o.eu[j] * h.x + o.ev[j] * h.z)); };
    /** Across the street from a house, looking at it. */
    window.across = async (h, up = 0.45, far = 1) => { const c = BF().corners[h.i], p = spotOf(h, 0), d = c.clone().sub(p), l = d.length(); p.addScaledVector(d, Math.min(1, (Math.max(h.hx, h.hz) + 16 + h.H * 0.5 * far) / l)); stand(p, spotOf(h, 0).sub(p)); await run(0.2); face(spotOf(h, up)); await run(0.2); };
  });
  if (want('arrive')) { for (const [i, z, n] of [[0, 30, 'attackers'], [1, 30, 'middle'], [2, -30, 'defenders']]) { await go(n, ([i, z]) => post(Math.min(i, BF().works.length - 1), z, 4), [i, z]); await look(`arrive-${n}`); } }
  if (want('shell')) {
    const r = await go('shell one', async () => { const X = BF(), l = X.houses.filter((h) => !(G.havoc.taken(h).how >= 1) && h.H > 20 && h.V < 2e5 && h.d < 100).sort((a, b) => a.d - b.d); window.H1 = l[0]; if (!H1) return null; await across(H1); const cash = G.save.purse.credits, reg = [...G.save.purse.standing]; window.b4 = { cash, reg }; return { H: H1.H, V: H1.V | 0, d: H1.d | 0 }; }); await look('shell-0');
    if (r) { for (let n = 1; n <= 16; n++) { const q = await go(`shell ${n}`, async () => { BF().pound(H1, 1, false, 1); await run(2); return { ...G.havoc.taken(H1), falling: G.havoc.show.falling }; }); await look(`shell-${n}`); if (q?.how >= (process.env.ALL ? 3 : 2)) break; }
      await go('later', async () => { await run(3); return { ...state() }; }); await look('shell-coming'); await go('dust', async () => { await run(4); }); await look('shell-dust'); await go('gone', async () => { await run(20); return { ...G.havoc.taken(H1), cash: G.save.purse.credits - b4.cash, reg: G.save.purse.standing.map((v, i) => v - b4.reg[i]) }; }); await look('shell-gone');
      ok('it comes down, and nobody is charged', await page.evaluate(() => G.havoc.taken(H1).how >= 2 && G.save.purse.credits >= b4.cash && G.save.purse.standing.every((v, i) => v >= b4.reg[i]))); }
  }
  if (want('by')) { const r = await go('left to itself', async () => { const a = state(); await post(BF().focus, 30, 4); await run(100); return { a, b: state() }; }); ok('the shelling goes on by itself', r?.b.untouched < r?.a.untouched || r?.b.fall > r?.a.fall); await look('by-itself'); }
  if (want('under')) { const r = await go('under one', async () => { const X = BF(), h = X.houses.filter((h) => !(G.havoc.taken(h).how >= 3) && h.H < 60 && h.H > 14).sort((a, b) => a.V - b.V)[0]; const c = X.corners[h.i], p = spotOf(h, 0), d = c.clone().sub(p).normalize(); p.addScaledVector(d, Math.max(h.hx, h.hz) + 3); stand(p, d.negate()); await run(0.3); const hp = G.armed.kit.hull + G.armed.kit.shield, at = G.walker.pos.clone(); for (let i = 0; i < 12 && !(G.havoc.taken(h).how >= 3); i++) { X.pound(h, 1, false, 0.1); await run(0.4); } await run(6); return { how: G.havoc.taken(h).how, hp, now: G.armed.kit.hull + G.armed.kit.shield, thrown: at.distanceTo(G.walker.pos), mode: G.mode }; }); ok('standing under it is a bad idea', r?.now < r?.hp || r?.thrown > 2); await look('under'); }
  if (want('save')) { const r = await go('save', async () => { const n = Object.values(G.save.wrecks).flat().length; await run(14); return { n, now: Object.values(G.save.wrecks).flat().length, bytes: JSON.stringify(G.save.wrecks).length }; }); ok('it is in the save', r?.now > 5 && r?.bytes < 14000); }
  await done();
};
