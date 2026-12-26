// Creature shots. Args are JS snippets "name::code" run in tools/dev/life.html with `dev` in scope; a leading _ skips the picture.
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/tools/dev/life.html`);
  await page.waitForFunction(() => window.dev, null, { timeout: 90000 });
  for (const a of args) {
    const [name, code] = a.split('::'), t = Date.now();
    const r = await page.evaluate((c) => (0, eval)(`(async()=>{const V=dev.THREE.Vector3;${c}})()`), code).catch((e) => 'ERR ' + e.message.slice(0, 600));
    console.log(name, JSON.stringify(r)?.slice(0, 2500), Date.now() - t);
    if (!name.startsWith('_')) await shot(name);
  }
};
