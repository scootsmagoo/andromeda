// Pictures of the great and lesser buildings, quickly and without the game: SHOTS=shots node tools/shot.mjs tools/civics.mjs harbour.great@brass:front,gate forge.lesser@patched ...
// Views: front gate air back side yard far high roof, or x,y,z>x,y,z in block metres. SUN: "0.5,-0.3" day and night. NTH: another town. WAIT: seconds on the clock.
export default async (page, shot, base, args) => {
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack ?? e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 900)); });
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/tools/dev/city.html?q=${process.env.Q ?? 'medium'}`);
  await page.waitForFunction(() => window.dev, null, { timeout: 120000 });
  const VIEWS = {
    front: [[-46, 9, 112], [2, 17, 0]], gate: [[12, 1.7, 92], [0, 11, 40]], door: [[3, 1.7, 74], [0, 6, 40]], air: [[70, 95, 130], [0, 4, 0]], back: [[-140, 70, -150], [0, 8, 0]], side: [[165, 18, 20], [0, 18, 0]], yard: [[6, 1.7, -30], [-26, 7, -52]],
    walk: [[4, 1.7, 50], [-6, 6, -10]], nave: [[0, 1.7, 40], [0, 9, -10]], aisle: [[26, 1.7, 40], [26, 4, 0]], high2: [[-60, 60, -110], [0, 8, 0]],
    far: [[620, 60, 760], [0, 40, 0]], high: [[20, 210, 90], [0, 0, 0]], corner: [[88, 1.8, 92], [20, 14, 10]], street: [[91, 1.8, 60], [84, 5, -60]],
  };
  for (const arg of args) {
    const [who, vs = 'front,gate,air'] = arg.split(':'), [what, style = ''] = who.split('@');
    const at = await page.evaluate(([w, n, s]) => (window.at = window.dev.claim(w, n, s)), [what, +(process.env.NTH ?? 0), style]);
    console.log(who, at && `${at.name} ${at.town} ${at.purpose} ${at.style}`); if (!at) continue;
    const views = vs.includes('>') ? vs.split(';').map((v, i) => [`own${i}`, v.split('>').map((q) => q.split(',').map(Number))]) : vs.split(',').map((v) => [v, VIEWS[v]]).filter((v) => v[1]);
    for (const sun of (process.env.SUN ?? '0.45').split(',').map(Number)) {
      await page.evaluate(([mu, w]) => { const D = window.dev, o = D.city.layout.block(at.face, at.cx, at.cy); D.sun(new D.THREE.Vector3(...o.dir), mu, false); D.wait(w); }, [sun, +(process.env.WAIT ?? 0)]);
      for (const [name, [from, to]] of views) { console.log(' ', name, sun, JSON.stringify(await page.evaluate(async ([a, b]) => { window.dev.inBlock(at.face, at.cx, at.cy, a, b); return window.dev.draw(30000); }, [from, to]))); await shot(`${who.replace('@', '-')}-${name}${sun < 0 ? '-night' : ''}`); }
    }
  }
};
