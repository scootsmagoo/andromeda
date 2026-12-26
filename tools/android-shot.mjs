// Runs a list of views: each is a JSON-ish expression body evaluated with `dev`, then drawn. Args: name=code ...
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  if (process.env.T) await page.addInitScript(() => { globalThis.__T = 1; });
  await page.goto(base + '/tools/dev/android.html');
  await page.waitForFunction(() => window.dev?.buildMs);
  console.log(JSON.stringify(await page.evaluate(() => [dev.buildMs, dev.tris()])));
  for (const a of args) {
    const i = a.indexOf('='), name = a.slice(0, i), code = a.slice(i + 1);
    const r = await page.evaluate(async (c) => { const out = await new Function('dev', `return (async()=>{${c}})()`)(dev); if (out === 'skip') return out; return [out, await dev.draw()]; }, code);
    console.log(name, JSON.stringify(r));
    if (!name.startsWith('_')) await shot(name);
  }
};
