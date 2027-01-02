// How long opening the page takes on a slow machine: a slow processor and an ordinary line. Serve a build first (npx vite preview --port 5300), then: BASE=http://localhost:5300/ node tools/shot.mjs tools/boot.mjs [quality]
// CPU=4 divides the processor's speed, MBIT=20 is the line's, PROFILE=1 names what the time went on, GL=0 leaves the drawing out.
export default async (page, shot, base, [quality]) => {
  const cpu = +(process.env.CPU ?? 4), mbit = +(process.env.MBIT ?? 20), cdp = await page.context().newCDPSession(page);
  await page.addInitScript((gl) => {
    window.B = { t: {}, long: 0, prog: 0, drew: 0 };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) B.long += e.duration; }).observe({ entryTypes: ['longtask'] });
    const P = WebGL2RenderingContext.prototype, link = P.linkProgram; P.linkProgram = function (p) { B.prog++; return link.call(this, p); };
    for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[n]; P[n] = gl ? function (...a) { B.drew++; return o.apply(this, a); } : () => { B.drew++; }; }
    const tick = () => { const n = performance.now(); if (!B.t.words && document.querySelector('.loading')) B.t.words = n; if (!B.t.game && window.andromeda) B.t.game = n; const l = document.querySelector('.loading'); if (B.t.game && !B.t.shown && (!l || l.style.opacity === '0')) B.t.shown = n; if (!B.t.idle) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  }, process.env.GL !== '0');
  await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: mbit * 125000, uploadThroughput: 1e6 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  if (process.env.PROFILE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start'); }
  await page.goto(base + (quality ? `?quality=${quality}` : ''), { waitUntil: 'commit' });
  await page.waitForFunction(() => B.t.shown, null, { timeout: 180000 });
  await page.waitForTimeout(+(process.env.AFTER ?? 4000));
  const r = await page.evaluate(() => { const o = {}; for (const [k, v] of Object.entries(B.t)) o[k] = Math.round(v); const S = performance.getEntriesByType('resource').map((e) => [e.name.split('/').pop().slice(0, 24), Math.round(e.startTime), Math.round(e.responseEnd), e.encodedBodySize >> 10]); return { ...o, longtasks: Math.round(B.long), programs: B.prog, draws: B.drew, net: S }; });
  console.log(JSON.stringify(r)); await shot('boot');
  if (process.env.PROFILE) {
    const { profile: P } = await cdp.send('Profiler.stop'), by = new Map(P.nodes.map((q) => [q.id, q])), up = new Map(), self = new Map(), all = new Map(); for (const q of P.nodes) for (const c of q.children ?? []) up.set(c, q.id);
    const name = (q) => `${q.callFrame.functionName || '(anon)'}:${q.callFrame.lineNumber + 1}:${q.callFrame.columnNumber}`;
    P.samples.forEach((id, i) => { const d = P.timeDeltas[i] / 1000, k = name(by.get(id)); self.set(k, (self.get(k) ?? 0) + d); const seen = new Set(); for (let j = id; j; j = up.get(j)) { const n = name(by.get(j)); if (!seen.has(n)) { seen.add(n); all.set(n, (all.get(n) ?? 0) + d); } } });
    const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${Math.round(v)} ${k}`).join('\n  '); console.log('self\n  ' + top(self, 25)); console.log('all\n  ' + top(all, 50));
  }
};
