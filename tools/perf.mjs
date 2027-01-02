// What a frame costs the processor in different places: every step of the game and all of Three's bookkeeping, with only the drawing itself left out.
// Run a dev server, then: SKY=small node tools/shot.mjs tools/perf.mjs [space station town flight wild bridge boulevard fight]   PROFILE=1 names the dearest functions, PROFILE=/tmp/x.json keeps the whole of it, PROFILE=spikes what the slow frames were doing. Run it alone.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  // The same start every time, so that two builds can be compared.
  await page.addInitScript(() => { let s = 12345; Math.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; });
  const { go, done } = await play(page, shot, base), want = (p) => !args.length || args.includes(p), cdp = await page.context().newCDPSession(page);
  // The processor time of the page's own thread, which other programs on the machine hardly change.
  await cdp.send('Performance.enable', { timeDomain: 'threadTicks' }); await page.exposeFunction('thread', async () => { const { metrics: m } = await cdp.send('Performance.getMetrics'); const g = (k) => m.find((q) => q.name === k).value * 1000; return g('TaskDuration'); });
  // SETTLE=40 lets that many seconds go by first, so that what is still being built is not counted.
  await page.evaluate((s) => { window.SETTLE = s; }, +(process.env.SETTLE ?? 0));
  await page.evaluate(async (at) => {
    // AT=x,y,z begins at the star nearest there, for comparing two builds whose dice fall differently.
    if (at) { const { starsNear } = await import('/src/universe/galaxy.ts'); G.arrive(starsNear(at, 60)[0], -1); await run(0.5); }
    window.home = G.world.sys.star.pos; 
    G.world.renderer.debug.checkShaderErrors = false; const gl = G.world.renderer.getContext(); for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) window[`was_${k}`] = gl[k].bind(gl);
    window.mute = (on) => { for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) gl[k] = on ? () => {} : window[`was_${k}`]; };
    /** Milliseconds for each of so many frames, once whatever is coming has come. */
    window.cost = async (secs = 5, each) => {
      await run(3); mute(true); window.spikes = []; window.zero = performance.now(); (function CALIBRATE() { while (performance.now() - zero < 8); })(); for (let i = 0; i < 3; i++) G.step(1 / 60); const I = G.world.renderer.info, T = [], calls = [], slow = []; I.autoReset = false; let tris = 0;
      const heap = performance.memory?.usedJSHeapSize ?? 0; let grew = 0, was = heap; const c0 = await thread();
      // A fixed piece of work now and then, timed the same way: when others share the core it costs more too, so `rel` (frames of the game for one of it) is what to compare between builds.
      const M = window.fixed ??= Array.from({ length: 40000 }, (_, i) => ({ e: Array.from({ length: 16 }, (_, k) => Math.sin(i + k)), v: i % 3 })); let yard = 0, yards = 0; const fixed = async () => { const a = await thread(); let z = 0; for (let i = 0; i < 40000; i++) { const p = M[(i * 7919) % 40000], q = M[i], o = p.e, e = q.e; for (let r = 0; r < 16; r++) z += o[r] * e[(r * 5) & 15]; if (q.v) z += q.v; } window.sink = z; yard += await thread() - a; yards++; };
      for (let i = 0; i < secs * 60; i++) { if (i % 30 === 0) await fixed(); each?.(i); I.reset(); const t = performance.now(); G.step(1 / 60); const ms = performance.now() - t; if (i < 3) continue; T.push(ms); if (ms > 25) { slow.push(`${i}:${ms | 0}`); (window.spikes ??= []).push([t, t + ms, i]); } calls.push(I.render.calls); tris = Math.max(tris, I.render.triangles); const h = performance.memory?.usedJSHeapSize ?? 0; if (h > was) grew += h - was; was = h; if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0)); }
      const cpu = F((await thread() - c0 - yard) / (secs * 60)), rel = F(cpu / (yard / yards)); mute(false); I.autoReset = true; T.sort((a, b) => a - b); const q = (k) => F(T[Math.floor(k * (T.length - 1))]);
      return { cpu, rel, mean: F(T.reduce((a, b) => a + b, 0) / T.length), p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1), calls: Math.max(...calls), Mtris: F(tris / 1e6), KBframe: F(grew / 1024 / T.length, 0), slow: slow.join(' ') };
    };
    window.townOf = async () => { const { starsNear } = await import('/src/universe/galaxy.ts'); const { generateSystem } = await import('/src/universe/system.ts'); for (let n = 0; n < 12; n++, G.start(true)) for (const s of starsNear(G.world.sys.star.pos, 120)) if (generateSystem(s).planets.some((p) => p.cities.length)) { G.arrive(s, -1); await run(0.1); const m = G.locals.marks.find((q) => q.city && /^[pc]\d/.test(q.key)); if (m) return m; } };
  }, process.env.AT?.split(',').map(Number));
  const time = async (n, setup, how) => {
    if (!want(n)) return;
    await go(`${n}: go`, setup);
    await page.evaluate(async () => { await run(SETTLE); mute(true); for (let i = 0; i < (SETTLE ? 60 : 0); i++) { G.step(1 / 60); if (i % 8 === 0) await new Promise((r) => setTimeout(r, 1)); } mute(false); });
    if (process.env.PROFILE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await page.evaluate(() => run(3)); await cdp.send('Profiler.start'); }
    await go(n, how ?? (() => cost()));
    if (process.env.PROFILE) {
      const { profile: P } = await cdp.send('Profiler.stop'); if (process.env.PROFILE.endsWith('.json')) { (await import('node:fs')).writeFileSync(process.env.PROFILE.replace('.json', `-${n}.json`), JSON.stringify(P)); return; } const by = new Map(P.nodes.map((q) => [q.id, q])), self = new Map(), all = new Map(), up = new Map(); for (const q of P.nodes) for (const c of q.children ?? []) up.set(c, q.id);
      const name = (q) => `${q.callFrame.functionName || '(anon)'} ${q.callFrame.url.replace(/.*\//, '').replace(/\?.*/, '')}:${q.callFrame.lineNumber + 1}`; let sum = 0;
      P.samples.forEach((id, i) => { const d = P.timeDeltas[i], q = by.get(id), k = name(q); if (/\((idle|program)\)/.test(k)) return; sum += d; self.set(k, (self.get(k) ?? 0) + d); const seen = new Set(); for (let j = id; j; j = up.get(j)) { const n2 = name(by.get(j)); if (!seen.has(n2)) { seen.add(n2); all.set(n2, (all.get(n2) ?? 0) + d); } } });
      if (process.env.PROFILE === 'spikes') {
        const S = await page.evaluate(() => [spikes, zero]); let at = P.startTime, t0 = 0; const when = P.samples.map((id, i) => { at += P.timeDeltas[i]; if (!t0 && /CALIBRATE/.test(name(by.get(id)))) t0 = at; return at; });
        for (const [a, b, i] of [...S[0]].sort((x, y) => y[1] - y[0] - x[1] + x[0]).slice(0, 4)) { const m = new Map(); let tot = 0; P.samples.forEach((id, j) => { const ms = (when[j] - t0) / 1000 + S[1]; if (ms < a || ms > b) return; const d = P.timeDeltas[j]; tot += d; const seen = new Set(); for (let k = id; k; k = up.get(k)) { const n2 = name(by.get(k)); if (!seen.has(n2)) { seen.add(n2); m.set(n2, (m.get(n2) ?? 0) + d); } } }); console.log(`  frame ${i}, ${(b - a) | 0} ms: ` + [...m].filter(([, v]) => v > tot * 0.12).sort((x, y) => y[1] - x[1]).slice(4, 22).map(([k, v]) => `${((v / tot) * 100) | 0}% ${k}`).join(' > ')); }
        return;
      }
      const top = (m, n2) => [...m].sort((a, b) => b[1] - a[1]).slice(0, +(process.env.DEEP ?? n2)).map(([k, v]) => `${((v / sum) * 100).toFixed(1)}% ${k}`).join('\n    ');
      console.log('  self\n    ' + top(self, 30)); console.log('  with callees\n    ' + top(all, 75));
    }
  };
  await time('space', async () => { const { starsNear } = await import('/src/universe/galaxy.ts'); const { generateSystem } = await import('/src/universe/system.ts'); let m; for (const s of starsNear(home, 600).sort((a, b) => a.seed - b.seed)) if (generateSystem(s).civ.stations.length > 1) { G.arrive(s, -1); await run(0.1); m = G.locals.marks.find((q) => q.station && q.key !== 'flag'); if (m) break; } G.travel(m.key, 'appear'); await run(3); return m.name; });
  await time('station', async () => { if (!G.locals.marks.some((q) => q.station)) return 'none'; await tap('KeyE'); await until((g) => g.mode === 'foot', 20); await run(2); return G.mode; });
  await time('town', async () => { if (G.walker) G.board(); const m = await townOf(); G.travel(m.key, 'appear'); await until((g) => g.flight.mode === 'landed', 30); await tap('KeyE'); await until((g) => g.mode === 'foot', 10); await run(4); return m.name; }, () => cost(6, (i) => { if (!i) G.input.fake('KeyW', true); if (i === 350) G.input.fake('KeyW', false); }));
  await time('flight', async () => { if (G.walker) G.board(); else if (!G.flight.attached) { const m = await townOf(); G.travel(m.key, 'appear'); await until((g) => g.flight.mode === 'landed', 30); } G.flight.takeoff(); await until((g) => g.flight.mode === 'fly', 20); G.flight.throttle = 0.6; await run(2); return F(G.flight.clear); }, () => cost(6, (i) => { G.input.stick.x = Math.sin(i / 60) * 0.5; if (G.flight.clear < 150) G.input.fake('Space', true); else G.input.fake('Space', false); if (i === 359) G.input.fake('Space', false); }));
  await time('wild', async () => { if (G.walker) G.board(); const r = await site('ruin', { back: 60 }); return JSON.stringify(r).slice(0, 80); }, () => cost(6, (i) => { if (!i) G.input.fake('KeyW', true); if (i === 350) G.input.fake('KeyW', false); }));
  await time('bridge', async () => { if (G.walker) G.board(); G.flight.takeoff(); await run(8); G.cheats.run('deathstar bridge'); await until((g) => g.mode === 'helm', 30); await until((g) => g.command.ship.complete, 30); return G.mode; });
  await time('boulevard', async () => { if (G.mode !== 'helm') return G.mode; await tap('KeyE'); const S = G.command.ship; await run(1); const l = S.lifts.map((q) => q.name); window.toZone = l; const k = S.lifts.find((q) => /black mile|boulevard|city|street/i.test(q.name)) ?? S.lifts[1]; G.ride(k); await run(3); return [S.zone, l]; });
  await time('fight', async () => { if (G.walker) G.board(); await run(1); G.flight.takeoff(); await run(8); const T = G.locals.traffic; let n = 0; for (const c of [...T.contacts].slice(0, 6)) { T.provoke(c.id); n++; } return [G.mode, n]; }, () => cost(6, () => G.input.fake('Mouse0', true)));
  done();
};
