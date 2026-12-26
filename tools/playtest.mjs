// Plays the whole trip with no human: title, descent, landing, a walk, a scan, take-off, warp, pulse.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/playtest.mjs
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/?manual&quality=${process.env.Q ?? 'low'}`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
  await page.evaluate(() => {
    const g = window.andromeda, w = g.world;
    w.autoScale = false;
    const draw = w.draw.bind(w);
    // Advance game time with drawing off, giving the terrain workers real time to answer.
    window.run = async (secs, dt = 1 / 30) => {
      w.draw = () => {};
      for (let t = 0; t < secs; t += dt) { g.step(dt); if (w.pool.pending > 20) await new Promise((r) => setTimeout(r, 4)); }
    };
    window.settle = async () => {
      w.draw = () => {};
      for (let i = 0; i < 400; i++) { g.step(1e-4); await new Promise((r) => setTimeout(r, 15)); if (!w.pool.pending && i > 6) break; }
      w.draw = draw; g.step(1e-4); w.renderer.getContext().finish();
      return window.state();
    };
    window.until = async (cond, max = 120) => { let t = 0; while (!cond(g) && t < max) { await window.run(0.5); t += 0.5; } return t; };
    window.state = () => { const f = g.flight; return { mode: g.mode, fly: f.mode, body: f.body.def.name, type: f.body.def.type, clear: Math.round(f.clear), speed: Math.round(f.speed), target: f.target?.name, tris: w.renderer.info.render.triangles, hint: document.querySelector('.hud-hint')?.textContent }; };
    window.key = (c, on) => g.input.fake(c, on);
    window.tap = async (c) => { g.input.fake(c, true); await window.run(0.04); g.input.fake(c, false); };
  });
  const see = async (name) => { console.log(name, JSON.stringify(await page.evaluate(() => window.settle()))); await shot(name); };
  await page.evaluate(() => window.run(4));
  await see('01-title');
  await page.click('#launch');
  await page.evaluate(() => window.run(1)); await see('02-launch');
  // Point at the planet and hold W, as the hint says.
  console.log('descent', await page.evaluate(async () => {
    const g = window.andromeda, f = g.flight, b = f.body; key('KeyW', true);
    const V = f.pos.constructor;
    const aim = () => { const S = b.sunDir; const d = f.pos.clone().sub(b.pos).normalize();
      const local = b.pos.clone().sub(f.pos).applyQuaternion(f.quat.clone().invert()).normalize();
      g.input.stick.x = f.clear > 60000 ? Math.max(-1, Math.min(1, local.x * 2)) : 0; g.input.stick.y = f.clear > 60000 ? Math.max(-1, Math.min(1, -local.y * 2)) : Math.max(-1, Math.min(1, (f.vel.clone().normalize().dot(d) < -0.25 ? -0.6 : 0.1))); };
    let t = 0; while (f.clear > 3000 && t < 200) { aim(); await run(0.25); t += 0.25; if (t % 10 === 0) console.info(t, Math.round(f.clear), Math.round(f.speed)); }
    key('KeyW', false); g.input.stick.x = 0; g.input.stick.y = -0.35; await run(1.6); g.input.stick.y = 0; return t; }));
  await see('03-low');
  console.log('land', await page.evaluate(async () => { const g = window.andromeda, f = g.flight; let tries = 0;
    f.throttle = 0.3; while (f.mode === 'fly' && tries++ < 40) { if (f.clear > 1200) { g.input.stick.y = 0.2; } else g.input.stick.y = 0; await run(1); await tap('KeyL'); }
    g.input.stick.y = 0; const t = await until((g) => g.flight.mode === 'landed', 120); return { tries, t }; }));
  await see('04-landed');
  await page.evaluate(async () => { await tap('KeyE'); await run(0.5); });
  await see('05-foot');
  console.log('walk', await page.evaluate(async () => { const g = window.andromeda; const a = g.walker.pos.clone(); key('KeyW', true); await run(4); key('Space', true); await run(1.5); const up = g.walker.pos.length(); key('Space', false); await run(4); key('KeyW', false); await tap('KeyF'); await run(0.5); return { went: g.walker.pos.distanceTo(a), grounded: g.walker.grounded, scanned: g.scanned.map((s) => s.label) }; }));
  await see('06-walk');
  await page.evaluate(async () => { const g = window.andromeda, w = g.walker; const l = g.flight.body.toLocal(g.flight.pos, w.pos.clone()); w.enter(g.flight.pos.clone().add(g.flight.up(w.pos.clone())), g.flight.pos.clone().sub(g.flight.body.pos)); await run(0.2); await tap('KeyE'); await run(0.2); await tap('KeyW'); await run(4); });
  await see('07-takeoff');
  await page.evaluate(async () => { await tap('KeyM'); const g = window.andromeda; g.map.update(0.5); window.near = 1; });
  await page.evaluate(async () => { const g = window.andromeda; const w = g.world; for (let i = 0; i < 40; i++) g.map.update(0.05); g.map.draw(); });
  await shot('08-map');
  console.log('warp', await page.evaluate(async () => { const g = window.andromeda; const { starsNear } = await import('/src/universe/galaxy.ts'); const { generateSystem } = await import('/src/universe/system.ts'); const p = g.world.sys.star.pos; const s = starsNear([p[0] + 9000, 0, p[2]], 40).find((s) => generateSystem(s).planets.some((x) => x.type === 'exotic' && x.parent < 0)); g.beginWarp(s); const t = await until((g) => g.mode === 'ship', 60); return { t, name: g.world.sys.star.name }; }));
  await see('09-arrival');
  console.log('pulse', await page.evaluate(async () => { const g = window.andromeda; await run(1); g.flight.target = g.locals.marks.filter((m) => !m.city && !m.station && m.body.def.parent < 0 && m.body !== g.flight.body).pop(); await tap('KeyJ'); if (g.flight.mode !== 'pulse') return 'refused'; await run(6); const mid = Math.round(g.flight.speed); const t = await until((g) => g.flight.mode !== 'pulse', 120); return { mid, t: t + 6, alt: Math.round(g.flight.altitude()), r: g.flight.body.def.radius, body: g.flight.body.def.name }; }));
  await see('10-pulse');
};
