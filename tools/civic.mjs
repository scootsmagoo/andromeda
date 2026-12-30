// Looks at public buildings with everything that moves: node tools/shot.mjs tools/civic.mjs <what[@nth]> ...   spa.great pilgrim.lesser@2 or @organic
// VIEW: names below or "x,y,z>x,y,z" (metres from the middle of the lot), with spaces between; SUN sine(s), commas; sine of its height; SECS clock between pictures; Q quality.
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message.slice(0, 600)));
  page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('THREE.')) console.log('CONSOLE', m.text().slice(0, 1500)); });
  await page.goto(`${base}/tools/dev/civic.html?q=${process.env.Q ?? 'medium'}`);
  await page.waitForFunction(() => window.dev?.live, null, { timeout: 120000 });
  const VIEWS = {
    air: [[125, 105, 150], [0, 8, 0]], over: [[52, 55, 92], [0, 8, -8]], front: [[6, 1.8, 82], [0, 12, 0]], corner: [[82, 1.8, 88], [10, 14, 10]], far: [[420, 90, 480], [0, 20, 0]], ten: [[900, 60, 1100], [0, 25, 0]], side: [[95, 30, 10], [0, 8, 0]], back: [[-90, 40, -110], [0, 10, 0]], door: [[3, 1.8, 63], [0, 5, 30]],
  }, views = (process.env.VIEW ?? 'air front corner').split(' '), suns = (process.env.SUN ?? '0.5').split(',').map(Number);
  for (const arg of args) {
    const [what, nth = '0'] = arg.split('@');
    const at = await page.evaluate(([w, n]) => { const r = (window.at = window.dev.claim(w, isNaN(+n) ? window.dev.nth(w, n) : +n)); return r; }, [what, nth]);
    if (!at) { console.log(arg, 'none'); continue; }
    console.log(arg, at.style, at.town, JSON.stringify(await page.evaluate((w) => dev.live(w, at.face, at.cx, at.cy), what)));
    for (const sun of suns) {
      await page.evaluate((mu) => { const D = window.dev, o = D.city.layout.block(at.face, at.cx, at.cy); D.sun(new D.THREE.Vector3(...o.dir), mu); }, sun);
      for (const v of views) {
        const two = VIEWS[v] ?? v.split('>').map((p) => p.split(',').map(Number)); if (two.length !== 2) { console.log('what view is', v); continue; }
        const r = await page.evaluate(async ([a, b, s]) => { const o = dev.city.layout.fetch(at.face, at.cx, at.cy), [x0, x1, z0, z1] = o.lot, m = (p) => [p[0] + (x0 + x1) / 2, p[1], p[2] + (z0 + z1) / 2]; dev.inBlock(at.face, at.cx, at.cy, m(a), m(b)); return dev.at(s); }, [two[0], two[1], +(process.env.SECS ?? 3)]);
        console.log('  ', v, sun, JSON.stringify(r)); await shot(`${what}${nth !== '0' ? nth : ''}-${VIEWS[v] ? v : 'own' + views.indexOf(v)}${sun < 0.1 ? '-night' : ''}`);
      }
    }
  }
};
