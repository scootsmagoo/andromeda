// The Unfinished Song, played by its real keys. `node tools/shot.mjs tools/strange-song.mjs out|in|bells|drums|bass|strings|choir|quiet|end|again|odds`
import { play } from './lib/play.mjs';
import { strange } from './strange.mjs';
export default async (page, shot, base, args) => {
  const kit = await play(page, shot, base), { go, look, ok, done } = kit, part = args[0] ?? 'out';
  const s = await strange(kit, 'song');
  if (part === 'out') {
    const from = (d, beat, turn = 0) => go(`from ${d}`, async ([d, beat, turn]) => {
      const f = G.flight, S = N().mark.pos, o = N().outside, dir = new V(-0.35 + turn, 0.22, 1).normalize(); f.place(S.clone().addScaledVector(dir, d), S); f.vel.set(0, 0, 0); f.throttle = 0; G.chase.quat.copy(f.quat);
      for (let i = 0; i < 1200 && Math.abs(o.band.at - beat) > 0.1; i++) await run(0.05); await run(0.02); return { beat: F(o.band.at), sw: o.wave.beat.uSw.value.map((x) => F(x)), info: G.world.renderer.info.render.calls }; }, [d, beat, turn]);
    await from(+(args[1] ?? 7000), 9); await look('out-7km'); await from(7000, 31); await look('out-7km-breath'); await from(2600, 13, 0.8); await look('out-2km'); await from(700, 5, 0.3); await look('out-700m');
    console.log(await page.evaluate(() => ({ ...G.world.renderer.info.render, mem: G.world.renderer.info.memory })));
  }
  if (part === 'out') return done();
  // Inside. Each part starts from where the one before it would have left the save.
  const upto = { bells: [], drums: ['bell', 'spoke', 'stop'], bass: ['bell', 'spoke', 'stop', 'gong0', 'gong1', 'gong2', 'drums'] }; upto.strings = [...upto.bass, 'pipe0', 'pipe1', 'pipe2', 'basses']; upto.choir = [...upto.strings, 'string0', 'string1', 'string2', 'strings', 'ran']; upto.quiet = [...upto.choir, 'voice0', 'voice1', 'voice2', 'choir', 'met']; upto.end = [...upto.quiet, 'sat', 'hush'];
  await page.evaluate((w) => { for (const x of w) N().c.done(x); }, upto[part] ?? upto[args[1]] ?? []);
  await s.enter();
  await page.evaluate(() => { Object.assign(window, { B: () => R().band, W: () => G.walker.pos, goal: () => R().goal()?.step, beat: async (b, max = 40) => { let t = 0; while (Math.abs(R().band.at - b) > 0.12 && t < max) { await run(1 / 15); t += 1 / 15; } }, view: async (p, at) => { const r = R(); r.camera = (pos, quat) => { const h = new V(...p), M = G.world.camera.matrixWorld.clone().lookAt(h, new V(...at), new V(0, 1, 0)); r.toWorld(h, pos); quat.setFromRotationMatrix(M); return 62; }; await run(0.05); }, unview: () => { delete R().camera; } }); });
  if (part === 'view') { // view <upto> <beat> x,y,z x,y,z ...
    await page.evaluate((b) => beat(b), +args[2]); for (let i = 3, n = 0; i + 1 < args.length; i += 2) { await page.evaluate(([p, q]) => view(p.split(',').map(Number), q.split(',').map(Number)), [args[i], args[i + 1]]); await look(`view-${args[1]}-${args[2]}-${n++}`); }
    console.log(await page.evaluate(() => ({ calls: G.world.renderer.info.render.calls, tris: G.world.renderer.info.render.triangles })));
  }
  done();
};
