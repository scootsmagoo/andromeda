// Other people's ships, on the station test page. Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/traffic.mjs [part ...]
// Parts: port lanes convoy orbit empty tail city time
export default async (page, shot, base, args) => {
  const part = (p) => !args.length || args.includes(p), faction = +(process.env.F ?? 0);
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base.replace(/\/$/, '')}/tools/dev/station.html`);
  await page.waitForFunction(() => window.dev);
  const go = async (name, fn, arg, pic = true) => { console.log(name, JSON.stringify(await page.evaluate(fn, arg))); if (pic) await shot(name); };
  await go('capital', (f) => {
    const V = dev.THREE.Vector3;
    window.at = (x, y, z) => dev.st.toWorld(new V(x * dev.st.side, y, z), new V());
    /** Player and camera together at a place in station axes, looking at another. */
    window.stand = (from, to, fov = 62) => { dev.me.copy(at(...from)); dev.mv.set(0, 0, 0); dev.view(from, to, false, fov); };
    window.tally = () => { const o = {}; for (const c of dev.tr.contacts) { o[c.role] = (o[c.role] ?? 0) + 1; o[c.job] = (o[c.job] ?? 0) + 1; } o.lanes = dev.tr.routes.reduce((n, r) => n + (r.lane?.ships.length ?? 0), 0); return o; };
    window.near = (c, k = 2.2, up = 0.6) => { const n = dev.W.findNearest(c.pos), side = c.pos.clone().sub(n.pos).normalize(), v = c.vel.clone().normalize(); dev.look(c.pos.clone().addScaledVector(v, c.radius * k).addScaledVector(side.cross(v).normalize(), c.radius * k * 0.8).add(new V(0, c.radius * up, 0)), c.pos); };
    const r = dev.capital(f); dev.station(0); stand([-300, 700, 4200], [0, 0, 0]); dev.traffic(); dev.run(8); return [r.stations, r.traffic, tally()];
  }, faction, false);
  if (part('port')) {
    await go('port', async () => [await dev.draw(), tally()]);
    await go('port-out', async () => { stand([-1500, 900, 3000], [-9000, -900, -9000], 62); dev.run(2); return [await dev.draw(), tally()]; });
    await go('anchorage', async () => { stand([-600, 900, 2600], [-2600, -100, 200], 55); dev.run(2); return dev.draw(); });
  }
  if (part('lanes')) {
    await go('lanes', async () => { stand([-9000, 5200, 16000], [2000, 0, 0], 55); dev.run(3); return [await dev.draw(), tally()]; });
    await go('lanes-far', async () => { stand([-40000, 26000, 60000], [20000, -9000, 0], 55); dev.run(3); return [await dev.draw(), tally()]; });
  }
  if (part('convoy')) await go('convoy', async () => {
    stand([-300, 700, 4200], [0, 0, 0]);
    let c; for (let i = 0; i < 60 && !c; i++) { dev.run(5); c = dev.tr.contacts.find((q) => q.rail?.convoy && q.cls !== 'interceptor' && q.rail.gap < 100 && q.vel.length() < 330); }
    if (!c) return 'none passed';
    const v = c.vel.clone().normalize(), V = dev.THREE.Vector3, side = new V(0, 1, 0).cross(v).normalize(); if (side.dot(c.pos) > 0) side.negate(); dev.look(c.pos.clone().addScaledVector(v, 330).add(new V(0, 170, 0)).addScaledVector(side, 430), c.pos.clone().addScaledVector(v, -330));
    dev.W.camera.fov = 55; dev.W.camera.updateProjectionMatrix();
    const r = c.rail, all = c.lane.ships.filter((q) => q.convoy && Math.abs(q.u - r.u) < 1e-6);
    return [c.name, c.kind, c.cargo, c.vel.length() | 0, all.map((q) => [q.cls, q.gap | 0, q.held, (dev.tr.contacts.find((o) => o.rail === q)?.pos.distanceTo(c.pos) ?? -1) | 0]), await dev.draw()];
  });
  if (part('orbit')) await go('orbit', async () => {
    const V = dev.THREE.Vector3, p = dev.W.planets.find((q) => q.def.type === 'city') ?? dev.W.planets[0], d = p.sunDir.clone().add(new V(0.6, 0.35, 0)).normalize();
    dev.me.copy(p.pos).addScaledVector(d, p.def.radius * 1.9); dev.mv.set(0, 0, 0); dev.look(dev.me, p.pos); dev.W.camera.fov = 62; dev.W.camera.updateProjectionMatrix(); dev.run(8); return [await dev.draw(), tally()];
  });
  // A world with nothing in orbit: is there anybody about after a jump, and does it stay that way?
  if (part('empty')) await go('empty', async () => {
    const V = dev.THREE.Vector3, civ = dev.W.sys.civ, p = dev.W.planets.find((q) => !civ.stations.some((s) => s.planet === q.def.id) && !q.def.cities.length && q.def.type !== 'city'), out = [];
    const d = p.sunDir.clone().add(new V(0.5, 0.2, 0.3)).normalize(), goal = p.pos.clone().addScaledVector(d, p.def.radius * 1.9);
    dev.mv.copy(d).multiplyScalar(-2e6); dev.me.copy(goal).addScaledVector(d, 4e6); dev.run(1.5, 1 / 30);
    for (const speed of [4000, 30000, 30000, 30000, 12000, 300, 0, 0]) {
      dev.me.copy(goal); dev.mv.copy(d).cross(new V(0, 1, 0)).normalize().multiplyScalar(speed); if (!out.length) dev.run(0.2, 1 / 30);
      dev.run(12, 1 / 30); out.push([speed, dev.tr.contacts.filter((c) => c.pos.distanceTo(dev.me) < 8000).length, dev.tr.contacts.length]);
    }
    const c = dev.tr.contacts.filter((q) => q.pos.distanceTo(dev.me) < 9000).sort((a, b) => a.pos.distanceTo(dev.me) - b.pos.distanceTo(dev.me))[0];
    if (c) dev.look(dev.me, c.pos);
    return [p.def.name, out, tally(), await dev.draw()];
  });
  if (part('tail')) {
    await go('tail', async () => {
      stand([-300, 700, 5200], [0, 0, 0]); dev.run(2); const V = dev.THREE.Vector3, log = [], t = dev.tr, c = t.intercept(), T = (s) => dev.run(s, 1 / 60), far = () => Math.round(c.pos.distanceTo(dev.me));
      log.push(['same', t.intercept() === c, c.role, far()]);
      for (const v of [0, 120, 600, 1400]) { dev.mv.set(0, 0.2, 1).applyQuaternion(dev.st.quat).normalize().multiplyScalar(v); for (let i = 0; i < 3; i++) { T(6); log.push([v, far()]); } }
      dev.mv.setLength(5000); T(5); log.push([5000, far()]);
      dev.mv.setLength(200); T(60); log.push([200, far()]);
      for (let i = 0; i < 8; i++) { dev.mv.applyAxisAngle(new V(0, 1, 0), 0.35); T(1); } log.push(['turning', far()]);
      T(6); const f = dev.mv.clone().normalize(); dev.look(dev.me.clone().addScaledVector(f, 60).add(new V(0, 30, 0)), c.pos); window.cop = c; await dev.draw(); return log;
    });
    console.log(await page.evaluate(() => { const c = cop, a = dev.me.clone(); dev.tr.standDown(); dev.run(8, 1 / 60); return ['stood down', dev.tr.contacts.includes(c), Math.round(c.pos.distanceTo(dev.me)), dev.tr.intercept() !== c]; }));
  }
  if (part('city')) await go('city', async () => {
    const V = dev.THREE.Vector3, p = dev.W.planets.find((q) => q.def.type === 'city') ?? dev.W.planets.find((q) => q.def.cities.length), c = p.terrain.cities[0], r = dev.tr.routes.find((q) => q.body === p);
    dev.W.nearest = p; dev.tr.update(0.01, 0, p.pos.clone().addScaledVector(p.sunDir, p.def.radius + 9e4), new V());
    const u = c ? new V(c.x, c.y, c.z) : p.sunDir.clone().applyQuaternion(p.quat.clone().invert()), h = p.def.radius + p.terrain.height(u.x, u.y, u.z);
    const place = () => { dev.me.copy(u).multiplyScalar(h + 2600).applyQuaternion(p.quat).add(p.pos); };
    place(); dev.mv.set(0, 0, 0); for (let i = 0; i < 80; i++) { place(); dev.run(0.1); }
    const up = u.clone().applyQuaternion(p.quat), e = new V(0, 1, 0).cross(up).normalize(); dev.look(dev.me, dev.me.clone().addScaledVector(e, 5000).addScaledVector(up, -900), up);
    return [!!r, tally(), await dev.draw()];
  });
  if (part('time')) await go('time', () => { const out = {}; stand([-300, 700, 4200], [0, 0, 0]); dev.run(20); out.port = dev.run(40, 1 / 60); out.tally = tally(); return out; }, null, false);
};
