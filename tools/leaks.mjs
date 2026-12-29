// Goes round and round, and says what is never given back. tools/leaks.mjs [stars|towns|stations|cabin|places|deathstar] [rounds]
import { play } from './lib/play.mjs';
export default async (page, shot, base, [what = 'stars', rounds = '8']) => {
  const { go, done } = await play(page, shot, base), cdp = await page.context().newCDPSession(page);
  const { ok } = { ok: (w, y) => console.log(y ? '  ok  ' : '  BAD ', w) }, log = [];
  await page.evaluate(async (what) => { const gl = G.world.renderer.getContext(); for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) gl[k] = () => {}; G.world.renderer.debug.checkShaderErrors = false; const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'); window.all = starsNear(G.world.sys.star.pos, 600); window.towns = []; if (what !== 'stars') for (let n = 0; n < 12 && towns.length < 2; n++, G.start(true)) for (const s of starsNear(G.world.sys.star.pos, 120)) { if (towns.length > 1) break; if (towns[0]?.seed === s.seed) continue; const y = generateSystem(s); if (y.civ.stations.length && y.planets.some((p) => p.cities.length)) towns.push(s); } }, what);
  for (let i = 0; i <= +rounds; i++) {
    await go(`round ${i}`, async ([what, i]) => {
      const show = async (secs) => { for (let k = 0; k < secs * 10; k++) { G.step(1 / 30); if (k % 4 === 0) await new Promise((r) => setTimeout(r, 0)); } };
      // Two stars, turn about: whatever a place needs is there after the first two rounds, and nothing should grow after that.
      const s = what === 'stars' ? all[i % 2 + 1] : towns[i % 2]; if (G.walker) G.board(); G.arrive(s, -1); await run(1);
      const visit = async (m) => { G.travel(m.key, 'appear'); await until((g) => g.flight.mode === 'landed', 20); await tap('KeyE'); await until((g) => g.mode === 'foot', 10); await run(3); await show(3); G.board(); await run(0.5); };
      if (what === 'towns') await visit(G.locals.marks.find((q) => q.city && q.key[0] === 'c')); else if (what === 'stations') await visit(G.locals.marks.find((q) => q.station && q.key !== 'flag'));
      else if (what === 'deathstar') { G.cheats.run('deathstar bridge'); await until((g) => g.mode === 'helm', 30); await show(4); }
      else if (what === 'places') { for (const k of ['ruin', 'cave', 'nest']) { await site(k); await show(2); } }
      await show(2); return G.mode;
    }, [what, i]);
    await cdp.send('HeapProfiler.collectGarbage'); const { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters'), { usedSize } = await cdp.send('Runtime.getHeapUsage');
    const m = await page.evaluate(() => { let n = 0; G.world.scene.traverse(() => n++); G.world.fx.traverse(() => n++); const I = G.world.renderer.info; return { geometries: I.memory.geometries, textures: I.memory.textures, programs: I.programs.length, objects: n }; });
    log.push({ MB: +(usedSize / 1048576).toFixed(1), dom: nodes, listeners: jsEventListeners, ...m }); console.log('   ', JSON.stringify(log.at(-1)));
  }
  const a = log[Math.min(2, log.length - 3)], z = log.at(-1), a2 = log[Math.min(2, log.length - 3) + ((log.length - 1 - Math.min(2, log.length - 3)) % 2)], n = log.length - 1 - log.indexOf(a2);
  for (const k of Object.keys(a)) ok(`${k}: ${a2[k]} to ${z[k]}, ${((z[k] - a2[k]) / n).toFixed(1)} a round`, (z[k] - a2[k]) / n < { MB: 1.5, dom: 40, listeners: 4, geometries: 4, textures: 2, programs: 1, objects: 8 }[k]);
  done();
};
