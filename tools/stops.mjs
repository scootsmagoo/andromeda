// Looks at stations from the street, without playing: SHOTS=shots node tools/shot.mjs tools/stops.mjs [brass clean patched crystal organic]
// MODES: rail,tram,cable,ferry. VIEW: street foot far deck (comma separated). SUN: sine of its height, several with commas. NTH: another town. Q: low medium high.
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/tools/dev/city.html?q=${process.env.Q ?? 'medium'}`); await page.waitForFunction(() => window.dev, null, { timeout: 120000 });
  // Across, up from the platform's floor, back along it. `G` is the street.
  const G = 'G', VIEWS = {
    rail: { street: [[-7.5, G, 34], [3, -4, 0]], foot: [[13, G, 17], [6, -6, 2]], far: [[-4, G, 85], [2, -2, 0]], deck: [[2.6, 1.65, 16], [3.4, 1.2, -4]], over: [[-24, 9, 26], [2, -3, -2]] },
    tram: { street: [[-7, G, -20], [3, 1.6, -2]], foot: [[8, G, 14], [2, 1.4, -6]], far: [[-5, G, -80], [2, 1.5, 0]], deck: [[3.4, 1.65, 11], [2.6, 1.3, -6]], over: [[-13, 8, -20], [2, 1, 0]] },
    cable: { street: [[-9, G, 26], [4, -20, 0]], foot: [[4, G, 13], [6, -39, 0]], far: [[-5, G, 95], [3, -16, 0]], deck: [[2.6, 1.65, 4.6], [2.4, 1.3, -6]], over: [[-30, 10, 30], [2, -4, 0]] },
  }; VIEWS.ferry = VIEWS.express = VIEWS.cable;
  for (const style of args.length ? args : ['brass', 'clean', 'patched', 'crystal', 'organic']) {
    const at = await page.evaluate(([n, s]) => (window.at = window.dev.claim('hub', n, s)), [+(process.env.NTH ?? 0), style]); console.log(style, JSON.stringify(at)); if (!at) continue;
    const all = await page.evaluate(() => dev.stops(at.face, at.cx, at.cy)), modes = (process.env.MODES ?? 'rail,tram,cable,ferry').split(',');
    for (const mu of (process.env.SUN ?? '0.4').split(',')) for (const mode of modes) {
      const h = all.filter((q) => q.mode === mode)[1]; if (!h) continue;
      await page.evaluate(([p, mu]) => { window.dev.sun(new dev.THREE.Vector3(...p).normalize(), mu); }, [h.p, +mu]);
      for (const v of (process.env.VIEW ?? 'street,foot').split(',')) { const V = VIEWS[mode][v].map((q) => q.map((n) => (n === G ? 1.7 - h.H : n))); console.log(' ', mode, h.name, v, mu, JSON.stringify(await page.evaluate(([i, a, b]) => { window.dev.atStop(i, a, b); return window.dev.draw(25000); }, [h.i, ...V]))); await shot(`stop-${style}-${mode}-${v}${+mu < 0 ? '-night' : ''}`); }
    }
  }
};
