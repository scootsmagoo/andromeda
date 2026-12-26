// Traffic round a capital's first station, and over a city.
export default async (page, shot, base) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(base + '/tools/dev/station.html');
  await page.waitForFunction(() => window.dev);
  const go = async (name, fn, arg) => { console.log(name, JSON.stringify(await page.evaluate(fn, arg))); await shot('traffic-' + name); };
  console.log(JSON.stringify(await page.evaluate(() => { dev.capital(0); const r = dev.station(0); dev.me.copy(dev.st.toWorld(new dev.THREE.Vector3(-2400, 500, 1500), new dev.THREE.Vector3())); dev.mv.set(60, 0, 0); dev.traffic(); return [r, dev.run(1.5)]; })));
  await go('wide', async () => { dev.view([-3400, 900, 2600], [600, 0, -200], false, 55); return dev.draw(); });
  await go('later', async () => { const r = dev.run(120); dev.view([-3400, 900, 2600], [600, 0, -200], false, 55); await dev.draw(); return r; });
  // Whoever is nearest to the station, close up with the planet behind.
  for (const cls of ['freighter', 'capital', 'shuttle', 'courier']) await go(cls, async (cls) => {
    const c = dev.tr.contacts.filter((q) => q.cls === cls && q.job !== 'moored' && q.job !== 'parked')[0]; if (!c) return 'none';
    const V = dev.THREE.Vector3, p = dev.W.planets[dev.st.def.planet].pos, away = c.pos.clone().sub(p).normalize(), side = away.clone().cross(new V(0, 1, 0)).normalize();
    dev.look(c.pos.clone().addScaledVector(away, c.radius * 2.6).addScaledVector(side, c.radius * 1.5).add(new V(0, c.radius * 0.9, 0)), c.pos); dev.W.camera.fov = 55; dev.W.camera.updateProjectionMatrix();
    await dev.draw(); return [c.name, c.kind, c.job, c.vel.length()];
  }, cls);
  await go('hall', async () => { dev.view([-46, 6, 60], [20, 5, -40], true, 70); await dev.draw(); return dev.tr.contacts.filter((c) => c.slot >= 0).map((c) => [c.job, dev.st.toLocal(c.pos, new dev.THREE.Vector3()).toArray().map(Math.round)]); });
};
