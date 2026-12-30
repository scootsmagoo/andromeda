// Looks at the exchange, where the lines meet, in all five ways of building: SHOTS=shots node tools/shot.mjs tools/hub.mjs [brass clean patched crystal organic]
// VIEW: any of front over hall up side far (comma separated). SUN: sine of its height, several with commas. NTH: another town. Q: low medium high.
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/tools/dev/city.html?q=${process.env.Q ?? 'medium'}`);
  await page.waitForFunction(() => window.dev, null, { timeout: 120000 });
  const VIEWS = { front: [[-26, 1.7, 88], [4, 13, 0]], over: [[95, 75, 125], [0, 12, 0]], hall: [[34, 1.7, 30], [-10, 8, -10]], up: [[9, 1.7, 26], [-1, 17, -4]], side: [[78, 1.7, 14], [10, 9, -6]], far: [[330, 60, 360], [0, 40, 0]], aisle: [[2, 1.7, 47], [0, 6, 0]] };
  for (const style of args.length ? args : ['brass', 'clean', 'patched', 'crystal', 'organic']) {
    const at = await page.evaluate(([n, s]) => (window.at = window.dev.claim('hub', n, s)), [+(process.env.NTH ?? 0), style]); console.log(style, JSON.stringify(at)); if (!at) continue;
    const suns = (process.env.SUN ?? '0.5').split(',');
    for (const mu of suns) {
      await page.evaluate((mu) => { const D = window.dev, o = D.city.layout.block(at.face, at.cx, at.cy); D.sun(new D.THREE.Vector3(...o.dir), mu); }, +mu);
      for (const v of (process.env.VIEW ?? 'front,hall').split(',')) { console.log(' ', v, mu, JSON.stringify(await page.evaluate(([a, b]) => { window.dev.inBlock(at.face, at.cx, at.cy, a, b); return window.dev.draw(25000); }, VIEWS[v]))); await shot(`hub-${style}-${v}${+mu < 0 ? '-night' : ''}`); }
    }
  }
};
