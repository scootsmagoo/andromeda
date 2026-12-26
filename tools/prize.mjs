// Ships taken rather than bought, and ships being taken.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/prize.mjs sheet | fly [class[/faction[/variant]] ...] | game [cripple] [lane] [end]
const CLASSES = ['shuttle', 'courier', 'interceptor', 'gunship', 'freighter', 'hauler', 'barge', 'capital'];
const id = (s) => { const [c, f = '100', v = '0'] = s.split('/'); return `prize:${c}:${f}:${v}:${process.env.TAG ?? 'x'}`; };
export default async (page, shot, base, args) => {
  const [what, ...rest] = args;
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack ?? e.message));
  await page.routeWebSocket(/.*/, () => {});
  if (what === 'sheet') {
    // Studio pictures: rows of ids.
    await page.goto(`${base}/tools/dev/craft.html?bench`);
    await page.waitForFunction(() => window.sheet, null, { timeout: 60000 });
    const list = rest.length ? rest : CLASSES.flatMap((c) => [`${c}/100`, `${c}/0`]);
    for (const s of list) console.log(JSON.stringify(await page.evaluate((i) => window.measure(i), id(s))));
    await page.evaluate((ids) => window.sheet([{ width: 320, height: 180, ...(window.pose ?? {}) }], ids), list.map(id));
    await shot('sheet');
    return;
  }
  if (what === 'fly') {
    await page.goto(`${base}/tools/dev/craft.html?q=${process.env.Q ?? 'low'}`);
    await page.waitForFunction(() => window.look, null, { timeout: 80000 });
    const views = (process.env.VIEWS ?? 'rear,landed,cockpit').split(',');
    for (const s of rest) {
      const m = await page.evaluate((i) => window.measure(i), id(s)), r = m.radius, n = s.replaceAll('/', '-');
      console.log(JSON.stringify(m));
      const see = async (v, o) => { console.log(n, v, JSON.stringify(await page.evaluate((o) => window.look(o), { id: id(s), ...o }))); await shot(`${n}-${v}`); };
      if (views.includes('front')) await see('front', { cam: [-r * 1.1, r * 0.5, -r * 1.35], sun: 35, az: -40, fov: 45, state: { throttle: 0.8 } });
      if (views.includes('rear')) await see('rear', { cam: [r * 1.0, r * 0.55, r * 1.6], sun: 35, az: 120, fov: 45, state: { throttle: 1, boost: 0.4 } });
      if (views.includes('hurt')) await see('hurt', { cam: [-r * 0.9, r * 0.5, -r * 1.1], sun: 35, az: -40, fov: 45, aim: [-300, 120, -300], state: { throttle: 0.6, damage: 0.9 } });
      if (views.includes('landed')) await see('landed', { cam: [-r * 1.3, -m.clearance * 0.2, -r * 1.3], at: [0, -m.clearance * 0.3, 0], ground: true, sun: 32, az: -50, fov: 45, settle: 14, state: { gear: 1 } });
      if (views.includes('ramp')) await see('ramp', { cam: [-r * 0.75, -m.clearance * 0.75, -r * 0.35], at: [0, -m.clearance * 0.8, 0], ground: true, sun: 32, az: -50, fov: 50, settle: 14, state: { gear: 1 } });
      if (views.includes('cockpit')) await see('cockpit', { sun: 35, az: 60, alt: 60000, at: [0, -0.8, -10], state: { cockpit: true } });
    }
    return;
  }
  // The real thing.
  const part = (p) => !rest.length || rest.includes(p);
  await page.goto(`${base}/?manual&quality=low`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 80000 });
  await page.evaluate(() => {
    const g = window.andromeda, w = g.world, draw = w.draw.bind(w);
    w.autoScale = false;
    window.run = async (secs, dt = 1 / 30, each) => { w.draw = () => {}; let sum = 0, n = 0; for (let t = 0; t < secs; t += dt) { each?.(g, t); const a = performance.now(); g.step(dt); sum += performance.now() - a; if (++n % 20 === 0) await new Promise((r) => setTimeout(r, 1)); } return +(sum / n).toFixed(1); };
    document.head.appendChild(document.createElement('style')).textContent = '#ui, .hud { opacity: 0 }';
    window.V = g.flight.pos.constructor;
    // Looks at a contact from a place given in its own axes, in ship radii.
    window.see = async (c, from) => {
      document.querySelectorAll('.hud-banner.on').forEach((e) => e.classList.remove('on'));
      w.draw = () => {};
      const eye = new V(...from).multiplyScalar(c.radius).applyQuaternion(c.quat), f = g.flight;
      g.fade = 1;
      f.place(c.pos.clone().add(eye), c.pos); f.vel.copy(c.vel); f.throttle = 0; g.step(1e-4);
      w.camera.fov = 45; w.camera.updateProjectionMatrix();
      const at = c.pos.clone().add(eye), q = f.quat.clone();
      g.ship.setVisible(false);
      const t = g.locals.traffic; t.update(1e-4, g.time, at, c.vel);
      w.place(at, q, at, 0);
      draw(); w.renderer.getContext().finish();
      return { calls: w.renderer.info.render.calls, tris: w.renderer.info.render.triangles };
    };
    window.brief = (c) => ({ name: c.name, kind: c.kind, hull: Math.round(c.hull), adrift: c.adrift, hove: c.hove, held: c.held, hostile: c.hostile, boardable: c.boardable, speed: +c.vel.length().toFixed(2) });
  });
  const go = async (label, fn, arg) => { const r = await page.evaluate(fn, arg); console.log(label, JSON.stringify(r)); return r; };
  const see = async (name, i, from) => { await go(name, ([i, from]) => { const c = andromeda.locals.traffic.contacts.find((c) => c.id === i); return c ? see(c, from) : 'gone'; }, [i, from]); await shot(name); };
  await page.evaluate(() => run(1));
  await page.click('#launch');
  await page.evaluate(() => run(2));
  if (part('cripple')) for (const [cls, fac] of [['freighter', 0], ['gunship', 100], ['capital', 100]]) {
    const i = await go(`raise ${cls}`, async ([cls, fac]) => {
      const g = andromeda, t = g.locals.traffic, f = g.flight; g.combat.shield = 1e6;
      window.events = []; const p = t.onProvoke, a = t.onAdrift, k = t.onKill;
      t.onProvoke = (c) => { events.push(['provoked', c.name]); p(c); }; t.onAdrift = (c) => { events.push(['adrift', c.name]); a(c); }; t.onKill = (c, by) => { events.push(['killed', c.name, by]); k(c, by); };
      const [c] = t.raise({ faction: fac, classes: [cls], at: f.pos.clone().add(new V(0, 200, -2400).applyQuaternion(f.quat)), from: 'here', against: fac === 100 ? 'player' : null });
      await run(1);
      window.t = c;
      return c.id;
    }, [cls, fac]);
    await go('shoot', async (i) => { const t = andromeda.locals.traffic, c = window.t; let n = 0; while (!c.adrift && n++ < 4000) { t.hurt(i, 25, 'player', c.pos.clone().add(new V(0, c.half.y * 0.6, 0))); if (n % 12 === 0) await run(0.04); } return [n, brief(c), events]; }, i);
    await go('grace', async (i) => { const t = andromeda.locals.traffic, h = window.t.hull; for (let n = 0; n < 40; n++) t.hurt(i, 25, 'player', window.t.pos.clone()); return [h, window.t.hull]; }, i);
    await page.evaluate(() => run(1.2));
    await see(`${cls}-1`, i, [-1.4, 0.7, -1.6]);
    await go('settle', async () => { const q = window.t.quat.clone(); await run(5); const r = window.t.quat.clone(), d = q.angleTo(r); await run(2); return [d.toFixed(3), r.angleTo(window.t.quat).toFixed(5), brief(window.t)]; });
    await see(`${cls}-2`, i, [1.5, 0.5, 1.4]);
    await go('hold', async (i) => { const t = andromeda.locals.traffic; const ok = t.hold(i, true); await run(4); const p = window.t.pos.clone(); t.hurt(i, 1e5, 'player', p); t.hurt(i, 1e5, 'x', p); const c = await run(2); return [ok, brief(window.t), p.distanceTo(window.t.pos).toFixed(3), new V(0, 1, 0).applyQuaternion(window.t.quat).toArray().map((v) => +v.toFixed(3)), t.crewOf(window.t), t.manifest(window.t), window.t.cargo, c]; }, i);
    await see(`${cls}-3`, i, [-1.5, 0.35, -0.9]);
    if (cls === 'freighter') await go('remove', (i) => { const t = andromeda.locals.traffic, n = events.length; t.hold(i, false); t.remove(i); return [t.contacts.some((c) => c.id === i), events.length === n]; }, i);
    else { await go('scuttle', async (i) => { const t = andromeda.locals.traffic, g = andromeda, c = window.t; const at = c.pos.clone(); t.hold(i, false); t.scuttle(i); await run(c.cls === 'capital' ? 4.2 : 0.35, 1 / 30, () => { g.flight.place(at.clone().add(new V(-2.4, 1, -2.4).multiplyScalar(c.radius)), at); }); return [t.contacts.some((q) => q.id === i), events]; }, i); await page.evaluate(() => { const g = andromeda; g.world.draw = Object.getPrototypeOf(g.world).draw; g.step(1e-3); }); await shot(`${cls}-4`); }
  }
  if (part('lane')) {
    const i = await go('find', async () => {
      const g = andromeda, t = g.locals.traffic, f = g.flight, st = g.locals.stations[0];
      f.berth = null; f.place(st.pos.clone().add(new V(st.radius + 4000, 1500, 2500)), st.pos); f.vel.set(0, 0, 0); f.throttle = 0;
      let c = null, n = 0;
      while (!c && n++ < 200) { await run(1, 1 / 30, (g) => { g.flight.throttle = 0; }); c = t.contacts.find((c) => c.job === 'rail' && (c.cls === 'hauler' || c.cls === 'freighter' || c.cls === 'barge') && c.boardable); }
      window.t = c; return c ? c.id : null;
    });
    if (!i) return;
    await go('heave', async (i) => { const t = andromeda.locals.traffic, log = [brief(window.t)]; log.push(t.heave(i, true)); for (let k = 0; k < 6; k++) { await run(1); log.push(+window.t.vel.length().toFixed(1)); } return [...log, brief(window.t)]; }, i);
    await go('60 s', async (i) => { const g = andromeda, t = g.locals.traffic; const p = window.t.pos.clone(); await run(60, 1 / 20, (g) => { g.flight.throttle = 0; }); const here = t.contacts.includes(window.t), d = p.distanceTo(window.t.pos); t.hold(i, true); await run(60, 1 / 20, (g) => { g.flight.throttle = 0; }); const q = window.t.pos.clone(); g.flight.place(q.clone().add(new V(0, 0, 55e3)), q); await run(5); return [here, d.toFixed(2), t.contacts.includes(window.t), q.distanceTo(window.t.pos).toFixed(3), brief(window.t)]; }, i);
    await see('lane-held', i, [-1.3, 0.5, -1.3]);
    await go('hide', async (i) => { const t = andromeda.locals.traffic; t.hide(i, true); const n = t.bodies().includes(window.t); await run(0.1); t.hide(i, false); return n; }, i);
    await go('release', async (i) => { const t = andromeda.locals.traffic; t.hold(i, false); const a = brief(window.t); t.heave(i, false); const log = []; for (let k = 0; k < 7; k++) { await run(2); log.push(t.contacts.includes(window.t) ? +window.t.vel.length().toFixed(0) : 'gone'); } return [a, log]; }, i);
  }
};
