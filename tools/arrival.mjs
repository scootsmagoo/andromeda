// What there is to see, second by second, from "take me there" until one is standing in the street, at 60 frames a second on a driver as slow at shaders as Windows is.
//   SHOTS=dir node tools/shot.mjs tools/arrival.mjs [appear|warp] [slowness, 1]   PICS=1 photographs it, CPU=2 makes the processor half as fast
import { play } from './lib/play.mjs';
import { slowDriver } from './lib/slowdriver.mjs';
export default async (page, shot, base, [how = 'appear', slow = '1']) => {
  await slowDriver(page, +slow);
  const { go, done } = await play(page, shot, base), cdp = await page.context().newCDPSession(page);
  if (process.env.CPU) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +process.env.CPU });
  await page.evaluate(() => {
    G.save.quality = 'medium'; G.world.renderer.debug.checkShaderErrors = false;
    window.LOG = []; window.T0 = 0;
    window.frames = async (secs, stop) => { const end = performance.now() + secs * 1000; let last = performance.now() - 16.7; while (performance.now() < end) {
      const t = performance.now(), dt = Math.min(0.1, (t - last) / 1000); last = t; G.step(dt); const ms = performance.now() - t, W = G.world.pipe.warm;
      let hid = 0, worn = 0; for (const L of W.waits.values()) for (const w of L.values()) { hid += w.hid.size; worn += w.worn.size; }
      LOG.push({ t: t - T0, ms, fade: G.fade, mode: G.mode[0] + (G.flight.mode ?? '')[0], snap: +!!G.flight.snap, pool: G.world.pool.pending, busy: +!!G.locals.city?.busy, wait: W.waiting, hid, worn });
      if (stop?.()) break; await new Promise((r) => setTimeout(r, Math.max(0, 16.7 - (performance.now() - t)))); } };
    window.table = (every) => { const out = []; let a = []; const flush = () => { if (!a.length) return; const z = a.at(-1); out.push(`${(z.t / 1000).toFixed(1).padStart(5)}s ${z.mode} fade ${z.fade.toFixed(2)} frames ${String(a.length).padStart(3)} worst ${String(Math.round(Math.max(...a.map((q) => q.ms)))).padStart(4)} ms  snap ${z.snap} ground ${z.pool} city ${z.busy}  programs ${z.wait}, hidden ${z.hid}, plain ${z.worn}`); a = []; }; for (const q of LOG) { if (a.length && q.t - a[0].t > every) flush(); a.push(q); } flush(); LOG.length = 0; return out.join('\n'); };
    window.dark = () => { const L = LOG.filter((q) => q.fade < 0.3); return L.length ? +((L.at(-1).t - L[0].t) / 1000).toFixed(1) : 0; };
  });
  // How long the player has been among the stars before: the programs for towns are got ready meanwhile.
  await page.evaluate((s) => frames(s), +(process.env.AHEAD ?? 6));
  await go('to town', async (how) => {
    const { capitalStars } = await import('/src/universe/civ.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts');
    G.arrive(starsNear(capitalStars()[0].star.pos, 20).find((s) => generateSystem(s).planets.some((p) => p.cities.length > 1)), -1); await frames(4); LOG.length = 0;
    const m = G.locals.marks.find((q) => q.city && q.key[0] === 'c'); T0 = performance.now(); G.travel(m.key, how); return m.name;
  }, how);
  const see = async (n) => { if (!process.env.PICS) return; await page.evaluate(() => { window.SEE = 1; G.step(1e-4); G.step(1e-4); }); await shot(n); await page.evaluate(() => { window.SEE = 0; }); };
  if (process.env.PICS) { await page.evaluate(() => frames(1.2)); await shot('dark'); }
  for (const k of [2, 2, 3, 6]) { await page.evaluate((k) => frames(k), k); await see(`a${k}-${await page.evaluate(() => Math.round((performance.now() - T0) / 1000))}`); }
  if (how === 'warp') await page.evaluate(() => frames(40, () => G.flight.mode === 'landed'));
  console.log('dark for', await page.evaluate(() => dark()), 's'); console.log(await page.evaluate(() => table(500)));
  await page.evaluate(async () => { if (G.talk.isOpen) await tap('Escape'); T0 = performance.now(); await tap('KeyE'); await frames(8); });
  console.log('stepping out, dark for', await page.evaluate(() => dark()), 's'); console.log(await page.evaluate(() => table(400))); await see('out');
  const held = await page.evaluate(() => HELD.reduce((n, h) => n + h.ms, 0)); console.log('browser stood still for', held, 'ms');
  done();
};
