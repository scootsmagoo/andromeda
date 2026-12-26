// Film strips of a motion. Args: name=frames|seconds between|setup code|camera code. Crops the middle of the view.
export default async (page, shot, base, args) => {
  const out = process.env.SHOTS ?? 'shots', w = +(process.env.CW ?? 240);
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(base + '/tools/dev/android.html');
  await page.waitForFunction(() => window.dev?.buildMs);
  await page.evaluate(() => { dev.open('barren', 0, 0.62); dev.face(2.2); });
  const run = (c) => page.evaluate((c) => new Function('dev', c)(dev), c);
  for (const a of args) {
    const [name, n, every, setup, cam] = [a.slice(0, a.indexOf('=')), ...a.slice(a.indexOf('=') + 1).split('|')];
    await run(setup);
    for (let i = 0; i < +n; i++) {
      await run(`${cam}`);
      await page.evaluate((f) => dev.draw(f), i === 0);
      await page.screenshot({ path: `${out}/${name}-${String(i).padStart(2, '0')}.png`, clip: { x: 480 - w / 2, y: 0, width: w, height: 540 } });
      await run(`dev.walk(${every})`);
    }
  }
};
