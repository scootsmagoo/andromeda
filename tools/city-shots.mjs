// Stills of cities: node tools/shot.mjs tools/city-shots.mjs "<js that sets up the view>" ...  Each argument is `name|code`, run in the page with dev, V and d in scope.
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/tools/dev/city.html?q=${process.env.Q ?? 'low'}`);
  await page.waitForFunction(() => window.dev, null, { timeout: 120000 });
  for (const a of args) {
    const i = a.indexOf('|'), name = a.slice(0, i), code = a.slice(i + 1), t0 = Date.now();
    const r = await page.evaluate(async (code) => {
      const dev = window.dev, V = dev.THREE.Vector3;
      window.mem ??= {};
      const out = await new (Object.getPrototypeOf(async () => {}).constructor)('dev', 'V', 'mem', code)(dev, V, window.mem);
      return { out, ...(await dev.draw()) };
    }, code);
    console.log(name, JSON.stringify(r), Date.now() - t0);
    if (name !== '-') await shot(name);
  }
};
