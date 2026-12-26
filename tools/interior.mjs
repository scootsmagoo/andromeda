// Looks round the insides of other people's ships. Run a dev server, then:
// SHOTS=shots node tools/shot.mjs tools/interior.mjs class:faction:seed[:room,room|seat|cost|crates] ... [alarm] [dead] [sun]   e.g. gunship:100:5:armoury,seat alarm
export default async (page, shot, base, args) => {
  const jobs = args.filter((a) => a.includes(':')), alarm = args.includes('alarm'), dead = args.includes('dead'), sun = args.includes('sun');
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(base.replace(/\/$/, '') + '/tools/dev/interior.html');
  await page.waitForFunction(() => window.dev, null, { timeout: 80000 });
  for (const j of jobs.length ? jobs : ['shuttle:0:1', 'courier:2:1', 'gunship:100:1', 'freighter:1:1', 'capital:0:1']) {
    const [cls, fac, seed, pick] = j.split(':'), want = pick?.split(',');
    console.log(JSON.stringify(await page.evaluate(([c, f, s, sun]) => dev.make(c, +f, +s, sun ? 2.6 : 0.5), [cls, fac, seed, sun])));
    await page.evaluate(([a, d]) => { dev.ship.alarm = a; dev.ship.power = d ? 0.45 : 1; }, [alarm, dead]);
    const names = await page.evaluate(() => dev.ship.rooms.map((r) => r.name));
    const go = async (label, fn, arg) => { console.log(label, JSON.stringify(await page.evaluate(fn, arg))); await shot(`${cls}-${fac}-${label.replace(/\W+/g, '-')}${alarm ? '-alarm' : ''}`); };
    for (const [i, n] of names.entries()) if (!want || want.some((w) => n.startsWith(w.replace(/\d$/, '')))) {
      const k = +(want?.find((w) => n.startsWith(w.replace(/\d$/, '')))?.match(/\d$/)?.[0] ?? 0);
      await go(`${i}-${n}`, async ([i, k, a]) => { const s = dev.stand(i, k); return [s, await dev.draw(0, a ? 1.45 : 0.1)]; }, [i, k, alarm]);
    }
    if (!want || want.includes('seat')) await go('seat', async (a) => { dev.seat(); return dev.draw(0, a ? 1.45 : 0.1); }, alarm);
    if (want?.includes('crates')) await go('crates', async () => { const V = dev.THREE.Vector3, i = dev.ship.crates.findIndex((c) => c.kind === 'arms'), c = dev.ship.crates[Math.max(0, i)]; dev.ship.crates.forEach((_, q) => dev.ship.openCrate(q)); dev.view(c.pos.clone().addScaledVector(c.face, -0.8).add(new V(0.4, 1.6, 0)), c.at); return dev.draw(0, 1); });
    if (want?.includes('cost')) console.log('cost', JSON.stringify(await page.evaluate(() => dev.cost())));
  }
};
