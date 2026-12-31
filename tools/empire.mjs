// The Dominion as one comes upon it: its capital and its towns, from the street, the air and orbit.
// SHOTS=shots node tools/shot.mjs tools/empire.mjs [orbit town world night]
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), want = (p) => !args.length || args.includes(p) || (p === 'town' && args.includes('heart'));
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 700)); });
  await page.evaluate(async () => {
    const { capitalStars, FACTIONS } = await import('/src/universe/civ.ts'), { generateSystem } = await import('/src/universe/system.ts');
    window.CAP = capitalStars()[5].star; window.SYS = generateSystem(CAP);
    window.home = async () => { if (G.world.sys.star.seed !== CAP.seed) { G.arrive(CAP, SYS.planets.find((p) => p.type === 'city').id); await run(1); } };
    window.outside = async () => { if (!G.walker) { await tap('KeyE'); await until(() => G.mode === 'foot', 15); } await run(1); };
    /** Looking along the street from the middle of the nearest crossing, `up` radians over it. */
    window.streetwise = async (dx = 0, dy = 0, up = 0.12, turn = 0) => {
      const { cornerDir } = await import('/src/universe/siegemap.ts'), L = G.locals.city.layout, W = G.walker, d = W.pos.clone().normalize(), c = L.toCell(d.x, d.y, d.z), at = { face: c.face, x: c.cx + dx, y: c.cy + dy }, p = new V(...cornerDir(L.N, at)), q = new V(...cornerDir(L.N, { ...at, x: at.x + (turn ? 0 : 1), y: at.y + (turn ? 1 : 0) }));
      const R = W.on.body.def.radius; stand(p.multiplyScalar(R), q.sub(p.clone().divideScalar(R))); G.walker.pitch = up; await run(3);
    };
  });
  await page.evaluate(() => {
    /** On a crossing so many blocks from the heart of town, looking at the great tower, or along the street if `along`. */
    window.heartwise = async (dx = 0, dy = 2, up = 0.2, along = false, high = 0) => {
      const { cornerDir } = await import('/src/universe/siegemap.ts'), L = G.locals.city.layout, W = G.walker, d = W.pos.clone().normalize(), c = L.toCell(d.x, d.y, d.z), o = L.block(c.face, c.cx, c.cy), s = L.scheme(o), R = W.on.body.def.radius;
      const P = (x, y) => new V(...cornerDir(L.N, { face: s.face, x, y })), p = P(s.cx + dx, s.cy + dy), q = along ? P(s.cx + dx + (along === 1 ? 1 : 0), s.cy + dy + (along === 1 ? 0 : 1)) : P(s.cx + 0.5, s.cy + 0.5);
      const f = q.clone().sub(p).normalize(); p.addScaledVector(p.clone().cross(f), 5.2 / R); stand(p.multiplyScalar(R), f); G.walker.pitch = up; G.save.third = G.walker.third = false; document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = 'hidden')); await run(4); return { dist: F(q.distanceTo(p.clone().normalize()) * R) };
    };
  });
  await go('there', async () => { await home(); return { star: CAP.name, planets: SYS.planets.map((p) => `${p.name}:${p.type}:${p.cities.length}`), stations: SYS.civ.stations.map((s) => s.name) }; });
  if (want('orbit')) { await look('orbit'); await go('station', async () => { const m = G.locals.marks.find((m) => m.station); const f = G.flight, p = m.pos.clone(); f.pos.copy(p).add(new V(1700, 500, 1700)); f.vel.set(0, 0, 0); f.quat.setFromUnitVectors(new V(0, 0, -1), p.clone().sub(f.pos).normalize()); await run(6); return m.name; }); await look('station'); }
  if (want('town')) {
    const r = await go('town', async (sun) => { const p = SYS.planets.find((p) => p.cities.some((c) => !c.dome)) ?? SYS.planets.find((p) => p.cities.length); if (!p) return null; const c = p.cities[0], b = G.world.planets[p.id]; const { Terrain } = await import('/src/universe/terrain.ts'); const s = new Terrain(p).cities.find((q) => q.seed === c.seed); hour(b, new V(s.x, s.y, s.z), sun);
      const m = G.locals.marks.find((m) => m.body === b && m.city && m.city.name === c.name); if (!m) return ['no mark', c.name]; G.travel(m.key, 'appear'); await until(() => G.flight.mode === 'landed', 60); if (G.talk.isOpen) await tap('Escape'); await outside(); return { town: c.name, mode: G.mode }; }, Number(process.env.SUN ?? 0.45));
    if (r?.mode === 'foot') { await look('town-port'); await go('street', () => streetwise(0, 0)); await look('town-street'); await go('other way', () => streetwise(1, 2, 0.35, 1)); await look('town-other');
      if (args.includes('heart')) { for (const [n, ...a] of [['a', 0, 3, 0.35], ['b', 2, 1, 0.12, 1], ['c', -1, 0, 0.3], ['d', 1, -2, 0.15, 2]]) { await go(n, (a) => heartwise(...a), a); await look(`heart-${n}`); } return done(); }
      await go('people', async () => ({ folk: G.locals.people.folk.filter((f) => f.here > 0.5).length, guards: G.locals.traffic?.contacts?.length })); }
  }
  if (want('world')) {
    const r = await go('world', async (sun) => { const p = SYS.planets.find((p) => p.type === 'city'), b = G.world.planets[p.id]; const m = G.locals.marks.find((m) => m.body === b && m.city) ?? G.locals.marks.find((m) => m.body === b); hour(b, m.pos.clone().sub(b.pos).applyQuaternion(b.quat.clone().invert()), sun); G.travel(m.key, 'appear'); await until(() => G.flight.mode === 'landed', 60); if (G.talk.isOpen) await tap('Escape'); await outside(); return { m: m.name, mode: G.mode }; }, Number(process.env.SUN ?? 0.45));
    if (r?.mode === 'foot') { await look('world-port'); await go('street', () => streetwise(1, 0, 0.3)); await look('world-street'); }
  }
  await done();
};
