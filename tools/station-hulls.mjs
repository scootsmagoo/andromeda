// Line-up of every ship class in every house style.
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(base + '/tools/dev/station.html');
  await page.waitForFunction(() => window.dev);
  console.log(JSON.stringify(await page.evaluate(() => dev.capital(1))));
  const V = { shuttle: [22, 9, -40], courier: [50, 22, -95], freighter: [190, 80, -330], capital: [1050, 420, -1600] };
  for (const c of args.length ? args : Object.keys(V)) {
    console.log(c, JSON.stringify(await page.evaluate(([c, v]) => { const g = { shuttle: 20, courier: 44, freighter: 150, capital: 720 }[c]; const i = dev.hulls(c, [0, 1, 2, 3, 4], g); dev.look(dev.home.clone().add(new dev.THREE.Vector3(v[0] * 0.2, v[1], v[2] * 1.25)), dev.home); return i; }, [c, V[c]])));
    console.log(JSON.stringify(await page.evaluate(() => dev.draw())));
    await shot('hull-' + c);
  }
};
