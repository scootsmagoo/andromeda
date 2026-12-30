// Looks at one people's quarter or one public building, fast: node tools/shot.mjs tools/block.mjs <what> [what ...]   veshi korrum ... | forge.great forge.lesser ... | hub | precinct
// VIEW (comma separated): air over corner street yard far. lane roof gate (the way into a quarter). SUN: sine of its height (0.5 day, -0.3 night), or several with commas. NTH: another town. Q: low medium high. Camera and sizes in block metres; or VIEW="x,y,z>x,y,z" alone.
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/tools/dev/city.html?q=${process.env.Q ?? 'medium'}`);
  await page.waitForFunction(() => window.dev, null, { timeout: 120000 });
  const VIEWS = {
    air: [[170, 150, 190], [0, 5, 0]], over: [[60, 70, 85], [0, 4, 0]], corner: [[88, 1.8, 92], [30, 9, 20]], street: [[91, 1.8, 60], [84, 5, -60]], yard: [[8, 1.8, 40], [-6, 5, -30]], far: [[420, 90, 480], [0, 20, 0]], lane: [[62, 1.8, 6], [10, 6, 2]], roof: [[26, 36, 70], [-60, 6, -70]],
  }, want = process.env.VIEW ?? 'air,corner,street', views = want.includes('>') ? [['own', want.split('>').map((v) => v.split(',').map(Number))]] : want.split(',').map((v) => [v, VIEWS[v]]);
  for (const what of args) {
    const at = await page.evaluate(([w, n]) => { const r = (window.at = window.dev.claim(w, n)); return r; }, [what, +(process.env.NTH ?? 0)]);
    console.log(what, JSON.stringify(at)); if (!at) continue;
    const suns = (process.env.SUN ?? '0.5').split(','), gate = await page.evaluate(() => { const o = window.dev.city.layout.block(at.face, at.cx, at.cy), z = o.lv * ((at.r ?? 0) + 0.5); return [[o.lu / 2 + 4, 1.8, z + 24], [o.lu / 2 - 3, 7, z - 40]]; }); VIEWS.gate = gate;
    for (const mu of suns) {
      await page.evaluate((mu) => { const D = window.dev, L = D.city.layout, o = L.block(at.face, at.cx, at.cy); D.sun(new D.THREE.Vector3(...o.dir), mu); }, +mu);
      for (const [name, v] of views) { const [from, to] = v ?? VIEWS[name]; console.log(' ', name, JSON.stringify(await page.evaluate(async ([a, b]) => { window.dev.inBlock(at.face, at.cx, at.cy, a, b); return window.dev.draw(25000); }, [from, to]))); await shot(`${what}-${name}${suns.length > 1 ? `_${mu}` : ''}`); }
    }
  }
};
