// A picture of every sort of scene the game has, the same every time, to lay two builds, two settings or two ways of keeping depth side by side.
//   Q=medium SHOTS=dir node tools/shot.mjs tools/tour.mjs [space town air ground sea cave station moon strange]      EXTRA='&depth=log' for the old depth buffer; NAN=1 counts bad dots
// Run it on two builds with different SHOTS, then compare the pictures of the same name.
import { play } from './lib/play.mjs';
import { strange } from './strange.mjs';
export default async (page, shot, base, args) => {
  await page.addInitScript(() => { let s = 12345; Math.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; });
  const kit = await play(page, shot, base), { go, look, done } = kit, want = (p) => !args.length || args.includes(p);
  const see = async (n) => { await page.evaluate(async () => { const e = performance.now() + 9000; do { await see(); await new Promise((r) => setTimeout(r, 60)); } while (G.world.pipe.warm.waiting && performance.now() < e); }); await look(n); };
  const home = () => go('home', async () => { const { capitalStars } = await import('/src/universe/civ.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'); if (G.walker) G.board(); G.arrive(starsNear(capitalStars()[0].star.pos, 20).find((s) => generateSystem(s).planets.some((p) => p.cities.length > 1)), -1); await run(1); return G.world.sys.star.name; });
  const down = () => go('down', async () => { const m = G.locals.marks.find((q) => q.city && q.key[0] === 'c'); hour(m.body, new V(m.city.x, m.city.y, m.city.z), 0.5); G.travel(m.key, 'appear'); await until((g) => g.flight.mode === 'landed', 30); await run(3); if (G.talk.isOpen) await tap('Escape'); return m.name; });
  const out = () => go('out', async () => { await tap('KeyE'); await until((g) => g.mode === 'foot', 12); await run(2); return G.mode; });
  if (want('space')) { await home(); await see('space'); await go('map', async () => { await tap('KeyM'); await run(1.5); return G.map.isOpen; }); await look('map'); await page.keyboard.press('KeyM'); await go('shut', async () => { await run(0.5); if (G.map.isOpen) throw Error('the map stays open'); }); }
  if (want('town') || want('air')) { await home(); await down(); }
  if (want('town')) {
    await see('landed'); await out(); await see('street'); await go('gun', async () => { G.cheats.run('weapons'); await run(1); await tap('Digit2'); await run(0.6); await tap('KeyV'); await run(0.6); return G.mode; }); await see('gun');
    await go('night', async () => { const w = G.walker, b = w.on.body; hour(b, w.pos.clone().normalize(), -0.4); await run(0.6); }); await see('night'); await go('aboard', async () => { G.board(); await run(0.5); });
  }
  if (want('air')) { await go('up', async () => { G.flight.takeoff(); await until((g) => g.flight.mode === 'fly', 20); G.flight.throttle = 0.7; G.input.fake('Space', true); await run(9); G.input.fake('Space', false); return Math.round(G.flight.clear); }); await see('air'); await go('higher', async () => { G.input.fake('Space', true); await run(25); G.input.fake('Space', false); return Math.round(G.flight.clear); }); await see('high'); }
  if (want('ground')) { await go('ruin', async () => { if (G.walker) G.board(); return JSON.stringify(await site('ruin', { back: 40 })).slice(0, 60); }); await see('ruin'); }
  if (want('cave')) { await go('cave', async () => { if (G.walker) G.board(); return JSON.stringify(await site('cave', { back: 9 })).slice(0, 60); }); await see('cave-mouth'); }
  if (want('station')) { await home(); await go('station', async () => { const m = G.locals.marks.find((q) => q.station && q.key !== 'flag'); if (!m) return 'none'; G.travel(m.key, 'appear'); await run(3); return m.name; }); await see('station'); await go('dock', async () => { await tap('KeyE'); await until((g) => g.mode === 'foot', 30); await run(2); return G.mode; }); await see('station-in'); }
  if (want('moon')) { await go('moon', async () => { if (G.walker) G.board(); G.cheats.run('deathstar'); await run(3); return G.mode; }); await see('moon'); await go('bridge', async () => { G.cheats.run('deathstar bridge'); await until((g) => g.mode === 'helm', 30); await until((g) => g.command.ship.complete, 30); return G.mode; }); await see('bridge'); await go('deck', async () => { await tap('KeyE'); await run(2); return G.mode; }); await see('deck'); }
  for (const id of args.filter((a) => a.startsWith('@')).map((a) => a.slice(1))) { const s = await strange(kit, id); await see(`${id}-out`); await s.enter(); await see(`${id}-in`); }
  await done();
};
