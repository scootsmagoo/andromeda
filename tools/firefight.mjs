// Hand weapons and the people who fire them. Each arg is name=code, run with `dev`; a name starting with _ is not photographed.
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(base + '/tools/dev/firefight.html');
  await page.waitForFunction(() => window.dev?.ready);
  for (const a of args) {
    const i = a.indexOf('='), name = a.slice(0, i), code = a.slice(i + 1);
    console.log(name, JSON.stringify(await page.evaluate((c) => new Function('dev', `return (async()=>{${c}})()`)(dev), code)));
    if (!name.startsWith('_')) await shot(name);
  }
};
