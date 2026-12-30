// The precinct in every style: node tools/shot.mjs tools/precinct.mjs [style ...]   VIEW: front air yard (comma separated). SUN as tools/block.mjs.
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/tools/dev/city.html?q=${process.env.Q ?? 'medium'}`);
  await page.waitForFunction(() => window.dev, null, { timeout: 120000 });
  const VIEWS = { front: [[17, 2, 91], [-5, 8, 45]], air: [[62, 40, 118], [0, 3, 30]], yard: [[60, 12, 6], [-10, 1, 22]], door: [[7, 1.7, 76], [-1, 3.4, 58]] }, left = new Set(args.length ? args : ['brass', 'clean', 'patched', 'crystal', 'organic']);
  for (let n = 0; n < 700 && left.size; n += 7) {
    const at = await page.evaluate((k) => (window.at = window.dev.claim('precinct', k)), n);
    if (!at || !left.delete(at.style)) continue;
    console.log(n, JSON.stringify(at));
    await page.evaluate((mu) => { const D = window.dev, L = D.city.layout, o = L.block(at.face, at.cx, at.cy); D.sun(new D.THREE.Vector3(...o.dir), mu); }, +(process.env.SUN ?? 0.5));
    for (const v of (process.env.VIEW ?? 'front,air').split(',')) { const [a, b] = VIEWS[v]; console.log(' ', v, JSON.stringify(await page.evaluate(async ([a, b]) => { window.dev.inBlock(at.face, at.cx, at.cy, a, b); return window.dev.draw(25000); }, [a, b]))); await shot(`${at.style}-${v}`); }
  }
};
