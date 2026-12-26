// Close looks at single hulls: args are class:faction:distance pairs.
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(base + '/tools/dev/station.html');
  await page.waitForFunction(() => window.dev);
  await page.evaluate(() => dev.capital(1));
  for (const a of args) {
    const [c, f, d, back] = a.split(':');
    await page.evaluate(([c, f, d, b]) => { dev.hulls(c, [+f], 1); const s = b ? 1 : -1; dev.look(dev.home.clone().add(new dev.THREE.Vector3(d * 0.25, d * 0.3, s * d * 0.85)), dev.home); return dev.draw(); }, [c, f, +d, back]);
    await shot(`close-${c}-${f}${back ? 'b' : ''}`);
  }
};
