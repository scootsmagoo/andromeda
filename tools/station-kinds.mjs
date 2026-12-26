// Every kind of station: from outside, from the hall and from the concourse. Args: kind:faction[:views]
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(base + '/tools/dev/station.html' + (process.env.Q ? '?q=' + process.env.Q : ''));
  await page.waitForFunction(() => window.dev);
  const VIEWS = {
    far: [[1500, 750, 2500], [0, 0, 0]], side: [[2600, 300, -400], [0, 0, 0]], back: [[-1500, 500, -2100], [0, 0, 0]], mouth: [[70, 50, 420], [-10, 10, 60], 1], near: [[330, 190, 520], [0, 0, 0], 1],
    hall: [[-20, 7, 84], [12, 9, -60], 1, 70], deck: [[6, 1.7, 14], [40, 6, -60], 1, 70], out: [[-40, 3.2, -70], [20, 7, 90], 1, 70], con: [[80, 1.7, 62], [94, 4, 0], 1, 70], shop: [[91, 1.7, 30], [72, 3.4, 6], 1, 66], win: [[89, 1.7, 4], [100, 3.4, -9], 1, 72],
  };
  for (const a of args) {
    const [kind, f, views] = a.split(':');
    console.log(JSON.stringify(await page.evaluate(([k, f]) => { const r = dev.find(k, f); return r && dev.station(r.i); }, [kind, +f])));
    for (const v of (views ?? 'far,mouth,hall,con').split(',')) {
      const [from, to, hall, fov] = VIEWS[v];
      console.log(v, JSON.stringify(await page.evaluate(([a, b, h, f]) => { dev.view(a, b, !!h, f || 55); return dev.draw(); }, [from, to, hall ?? 0, fov ?? 0])));
      await shot(`${kind}-${f}-${v}`);
    }
  }
};
