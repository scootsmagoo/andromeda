// Plays the economy with no human: pick a place from the list, fly there on autopilot, trade, take a contract, deliver it, get searched, land in a city from orbit.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/trade.mjs [part ...]   Parts: work law city far
export default async (page, shot, base, args) => {
  const part = (p) => !args.length || args.includes(p);
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/?manual&quality=low`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
  await page.evaluate(() => {
    const g = window.andromeda, w = g.world, draw = w.draw.bind(w);
    w.autoScale = false;
    window.run = async (secs, dt = 1 / 30) => { w.draw = () => {}; for (let t = 0; t < secs; t += dt) { g.step(dt); if (w.pool.pending > 20 || g.locals.city?.busy) await new Promise((r) => setTimeout(r, 2)); } };
    window.settle = async () => { document.querySelectorAll('.hud-banner.on').forEach((e) => e.classList.remove('on')); w.draw = () => {}; for (let i = 0; i < 500; i++) { g.step(1e-4); await new Promise((r) => setTimeout(r, 4)); if (!w.pool.pending && !g.locals.city?.busy && i > 40) break; } w.draw = draw; g.step(1e-4); w.renderer.getContext().finish(); return { mode: g.flight.mode, auto: g.flight.auto, target: g.flight.target?.name, tris: w.renderer.info.render.triangles, calls: w.renderer.info.render.calls, purse: document.querySelector('.hud-purse').innerText }; };
    window.until = async (cond, max = 160) => { let t = 0; while (!cond(g) && t < max) { await window.run(0.5); t += 0.5; } return cond(g) ? t : `gave up after ${t}`; };
    window.tap = async (c) => { g.input.fake(c, true); await window.run(0.04); g.input.fake(c, false); };
  });
  const see = async (name) => { console.log(name, JSON.stringify(await page.evaluate(() => settle()))); await shot(name); };
  const go = async (label, fn, arg) => console.log(label, JSON.stringify(await page.evaluate(fn, arg)));
  // Straight to the counter; tools/board.mjs does the walking and talking.
  const desk = (tab) => page.evaluate((tab) => { andromeda.desk.close(); andromeda.openDesk(tab, tab === 'ship' ? null : tab); }, tab);
  const click = (text) => page.locator('.desk button', { hasText: text }).locator('visible=true').and(page.locator(':enabled')).first().click();
  await page.evaluate(() => run(1));
  await page.click('#launch');
  await page.evaluate(() => run(2));
  if (part('work')) {
    await see('t1-start');
    await page.evaluate(() => tap('KeyN'));
    await shot('t2-places');
    await page.locator('.desk li, .desk .row, .desk [class*=row]').filter({ hasText: /station|shipyard/i }).filter({ hasNotText: 'Battle' }).locator('button', { hasText: 'Take me there' }).first().click();
    await go('trip', async () => { const r = [andromeda.flight.target.name, andromeda.flight.auto]; r.push(await until((g) => g.flight.mode === 'landed'), andromeda.deals.port?.name); return r; });
    await see('t3-docked');
    await desk('market');
    await shot('t4-market');
    await click(/^Buy \d\d?$/);
    await shot('t5-bought');
    await desk('work');
    await go('take', () => { const d = andromeda.deals, j = d.board().find((j) => !d.whyNot(j) && d.local.some((p) => p.id === j.to.id && p.key[0] === 's')); if (j) d.take(j); return j ?? d.board(); });
    await desk('work');
    await shot('t6-work');
    await desk('ship');
    await shot('t7-ship');
    await desk('groups');
    await shot('t8-groups');
    await desk('work');
    await go('job', () => { const d = andromeda.deals; return [d.p.credits, d.p.jobs[0]?.to.name, d.p.jobs[0]?.pay]; });
    await click('Take me there');
    await page.evaluate(() => run(14));
    await see('t9-leaving');
    await go('deliver', async () => { const r = [await until((g) => g.flight.mode === 'landed', 240)]; const d = andromeda.deals; r.push(d.port?.name, d.p.credits, d.p.jobs.length); return r; });
    await see('t10-paid');
    await page.evaluate(async () => { await tap('KeyE'); await run(1.5); });
    await see('t11-hall');
  }
  if (part('law')) {
    await go('stop', async () => { const g = andromeda, s = g.locals.stations[0], d = g.deals; g.walker = null; g.mode = 'ship'; g.flight.berth = null; const V = g.flight.pos.constructor; g.flight.place(s.pos.clone().add(new V(9000, 2000, 12000)), s.pos); d.p.cargo.relics = { n: 6, paid: 3000 }; d.calm = 5; await run(1); return [await until(() => !!d.stop, 40), await until(() => d.stop?.left < 9, 90)]; });
    await see('l1-stop');
    await go('searched', async () => { const d = andromeda.deals, r = [await until(() => !d.stop, 90), d.p.cargo.relics, d.p.credits]; return r; });
    await see('l2-after');
  }
  if (part('far')) {
    // A city world, reached from the list, then a contract to another star.
    await go('capital', async () => { const g = andromeda, { capitalStars } = await import('/src/universe/civ.ts'); g.deals.p.credits = 5000; g.leaveFor(capitalStars()[1].star); return [await until((g) => g.mode === 'ship', 60), g.world.sys.star.name]; });
    await go('down', async () => { const g = andromeda, p = g.locals.ports.find((p) => p.kind === 'world'); g.travel(p.key); return [p.name, await until((g) => g.flight.mode === 'landed', 240), g.deals.port?.name]; });
    await see('f1-world');
    await go('job', async () => { const g = andromeda, d = g.deals, j = d.board().find((j) => !d.whyNot(j) && j.ly > 0); if (!j) return 'no far job'; d.take(j); g.leaveFor(d.neighbours.find((n) => n.ports.some((p) => p.id === j.to.id)).star); await until((g) => g.mode === 'ship', 60); g.travel(j.to.key); return [j.what, j.to.name, j.ly, j.pay, await until((g) => g.flight.mode === 'landed', 240), d.port?.name, d.p.credits, d.p.jobs.length]; });
    await see('f2-paid');
  }
  if (part('city')) {
    await page.evaluate(() => tap('KeyN'));
    await go('city', async () => { const g = andromeda, m = g.locals.marks.find((m) => m.city); g.travel(m.key); return [m.name, await until((g) => g.flight.mode === 'landing', 200)]; });
    await page.evaluate(() => run(12));
    await see('c1-down');
    await go('landed', async () => [await until((g) => g.flight.mode === 'landed', 240), andromeda.deals.port?.name, andromeda.flight.clear]);
    await see('c2-landed');
    await page.evaluate(async () => { await tap('KeyE'); await run(4); });
    await see('c3-street');
  }
};
