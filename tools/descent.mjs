// How long each frame of a landing in a town takes the processor, building shaders left out: that is the driver's business. SHOTS=dir node tools/shot.mjs tools/descent.mjs [medium|high|low]   PROFILE=1 names who is behind the slow ones
import { play } from './lib/play.mjs';
export default async (page, shot, base, [quality = 'medium']) => {
  await page.addInitScript(() => {
    let s = 12345; Math.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    const P = WebGL2RenderingContext.prototype; window.GLT = 0;
    for (const n of ['getProgramParameter', 'linkProgram', 'compileShader', 'getActiveUniform', 'getActiveAttrib', 'getUniformLocation']) { const o = P[n]; P[n] = function (...a) { const t = performance.now(), r = o.apply(this, a); GLT += performance.now() - t; return r; }; }
    for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) P[n] = () => {};
  });
  const { go, done } = await play(page, shot, base), cdp = await page.context().newCDPSession(page);
  await page.evaluate((q) => { G.save.quality = q; G.world.renderer.debug.checkShaderErrors = false; }, quality);
  const name = await go('to town', async () => { const { capitalStars } = await import('/src/universe/civ.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'); G.arrive(starsNear(capitalStars()[0].star.pos, 20).find((s) => generateSystem(s).planets.some((p) => p.cities.length > 1)), -1); await run(1); const m = G.locals.marks.find((q) => q.city && q.key[0] === 'c'); G.travel(m.key, 'warp'); return m.name; });
  if (process.env.PROFILE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  const r = await page.evaluate(async () => {
    const T = [], slow = [], zero = performance.now(); (function CALIBRATE() { while (performance.now() - zero < 8); })();
    for (let i = 0; i < 34 * 30; i++) {
      if (i === 24 * 30) await tap('KeyE');
      const g = GLT, t = performance.now(); G.step(1 / 30); const e = performance.now(), ms = e - t - (GLT - g); T.push(ms); if (ms > 25) slow.push({ i, ms: Math.round(ms), a: t - zero, b: e - zero, mode: G.mode }); await new Promise((r) => setTimeout(r, 4));
    }
    const S = [...T].sort((a, b) => a - b), q = (k) => +S[Math.floor(k * (S.length - 1))].toFixed(1); return { p50: q(0.5), p95: q(0.95), p99: q(0.99), worst: S.slice(-8).reverse().map(Math.round), over25: slow.length, sum: Math.round(slow.reduce((n, x) => n + x.ms, 0)), slow };
  });
  console.log(quality, JSON.stringify({ ...r, slow: r.slow.map((x) => `${x.i}:${x.ms}${x.mode[0]}`).join(' ') }));
  if (process.env.PROFILE) {
    const { profile: p } = await cdp.send('Profiler.stop'), by = new Map(p.nodes.map((n) => [n.id, n])), up = new Map(); for (const n of p.nodes) for (const c of n.children ?? []) up.set(c, n.id);
    let t = p.startTime, zero = 0; const at = p.samples.map((id, i) => { t += p.timeDeltas[i]; if (!zero && by.get(id).callFrame.functionName === 'CALIBRATE') zero = t; return t; });
    for (const s of [...r.slow].sort((a, b) => b.ms - a.ms).slice(0, 9)) {
      const own = new Map(); let n = 0; p.samples.forEach((id, i) => { const ms = (at[i] - zero) / 1000; if (ms < s.a || ms > s.b) return; n++; const seen = new Set(); for (let k = id; k; k = up.get(k)) { const f = by.get(k).callFrame, w = `${f.functionName || '(anon)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`; if (!seen.has(w)) { seen.add(w); own.set(w, (own.get(w) ?? 0) + 1); } } });
      console.log(`${s.i}: ${s.ms} ms  ` + [...own].filter(([w, c]) => c > n * (+process.env.SHARE || 0.22) && !/root|step game|evaluate|anon\) :|cost/.test(w)).sort((a, b) => b[1] - a[1]).slice(0, +process.env.DEEP || 12).map(([w, c]) => `${Math.round((c / n) * 100)}% ${w}`).join(', '));
    }
  }
  done();
};
