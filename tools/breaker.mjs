// Looks at the Quiet Engines and what they leave behind, driving the running game's world directly.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/breaker.mjs [part ...]   Parts: loom near charge fire scar die   E=0..2 picks the engine, P=type the kind of world, S=1..4 the sun
export default async (page, shot, base, args) => {
  const part = (p) => !args.length || args.includes(p);
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/?manual&quality=${process.env.Q ?? 'low'}`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
  console.log(JSON.stringify(await page.evaluate(async ([id, kind, sun]) => {
    const g = window.andromeda, w = g.world, draw = w.draw.bind(w), V = g.flight.pos.constructor, Q = w.planets[0].quat.constructor;
    const { ENGINES, BURN, whereIs, scarsOn } = await import('/src/universe/breaker.ts');
    const { generateSystem } = await import('/src/universe/system.ts');
    const { Breaker } = await import('/src/render/breaker.ts').catch((e) => { console.info(String(e)); return {}; });
    w.autoScale = false;
    g.step(0.02);
    document.querySelectorAll('body > *').forEach((e) => { if (!e.contains(w.renderer.domElement)) e.style.display = 'none'; });
    const e = ENGINES[id];
    let clock = 0, at;
    for (let i = 0; i < 400; i++) { at = whereIs(e, clock); if (!kind || generateSystem(at.star).planets[at.planet].type === kind) break; clock += at.left + 2000; }
    clock += at.fires;
    g.locals.part?.();
    w.loadSystem(at.star);
    const ours = new Set([w.sky.box, w.sky.points, w.sun, w.sun.target, w.lamp, w.lamp.target, w.star.group, ...w.planets.map((p) => p.group)]);
    for (const o of w.scene.children) if (!ours.has(o)) o.visible = false;
    for (const o of w.fx.children) o.visible = false;
    w.lamp.intensity = 0; w.pipe.fade = 1; w.pipe.warp = 0;
    const p = w.planets[at.planet], eye = new V(), quat = new Q(), dev = (window.dev = { w, p, e, V, Q, at, clock, eye, quat, time: 100, BURN, b: null });
    // The composite pass learns about wounds here until the pipeline passes them on.
    const cu = w.pipe.compM.uniforms;
    if (!cu.uScarN) { Object.assign(cu, p.scarU); w.pipe.compM.dispose(); }
    // Turn the world so that the wound has the light we want at the moment of firing.
    let best = 9;
    for (let i = 0; i < 240; i++) { const t = (i / 240) * p.def.day; p.spin(t); const mu = new V(...at.aim).applyQuaternion(p.quat).dot(p.sunDir), d = Math.abs(mu - sun); if (d < best) { best = d; dev.t0 = t; } }
    /** Everything as it is `s` seconds after the beam comes on, reached in small steps so that moving parts keep up. */
    dev.to = (s, steps = 1) => {
      for (let i = 1; i <= steps; i++) {
        const from = dev.s ?? s - 1, n = from + ((s - from) * i) / steps;
        dev.time = dev.t0 + 40000 * p.def.day + n; w.time = dev.time; w.spinPlanets(dev.time);
        const c = dev.clock + n, where = whereIs(e, c);
        p.scars = dev.clean ? [] : scarsOn(at.star, at.planet, c);
        if (Breaker) { dev.b ??= new Breaker(w, e, p, where); dev.b.update(Math.max(0, Math.min(0.1, (s - from) / steps)), dev.time, where, eye); }
      }
      dev.s = s;
    };
    dev.look = (from, to, up = new V(0, 1, 0)) => { eye.copy(from); const m = w.camera.matrixWorld.clone().lookAt(from, to, up); quat.setFromRotationMatrix(m); };
    dev.draw = async (exposure) => {
      const s = dev.s;
      for (let i = 0; i < 900; i++) { w.place(eye, quat, eye, 0); await new Promise((r) => setTimeout(r, 8)); if (!w.pool.pending && i > 6 && (!dev.b || dev.b.ready)) break; dev.b?.update(1e-4, dev.time, whereIs(e, dev.clock + s), eye); }
      w.place(eye, quat, eye, 0);
      if (exposure) w.pipe.exposure = exposure;
      dev.b?.update(1e-4, dev.time, whereIs(e, dev.clock + s), eye);
      draw(); w.renderer.getContext().finish();
      return { tris: w.renderer.info.render.triangles, calls: w.renderer.info.render.calls, exp: +w.pipe.exposure.toFixed(2) };
    };
    /** The wound's middle, up there, and a way along the ground. */
    dev.spot = () => { const up = new V(...at.aim).applyQuaternion(p.quat), side = new V(0, 1, 0).cross(up).normalize(); return { up, side, fwd: up.clone().cross(side), at: up.clone().multiplyScalar(p.def.radius + p.heightAt(new V(...at.aim))).add(p.pos) }; };
    /** A standing place `along` metres from the middle. */
    dev.stand = (along, high) => { const k = dev.spot(), d = k.up.clone().multiplyScalar(p.def.radius).addScaledVector(k.side, along).normalize(), l = d.clone().applyQuaternion(p.quat.clone().invert()); return { up: d, at: d.clone().multiplyScalar(p.def.radius + Math.max(0, p.heightAt(l)) + high).add(p.pos) }; };
    return { engine: e.name, star: at.star.name, planet: p.def.name, type: p.def.type, km: p.def.radius / 1e3, fires: dev.clock, sun: best };
  }, [+(process.env.E ?? 0), process.env.P ?? '', +(process.env.S ?? 0.55)])));
  const see = async (name, exposure) => { console.log(name, JSON.stringify(await page.evaluate((x) => dev.draw(x), exposure))); await shot(name); };
  await page.evaluate(() => {
    /** Camera and what it looks at, in the engine's own axes and shell radii. */
    dev.view = (from, to, fov = 62, up = [0, 1, 0]) => { const b = dev.b, R = b.R, a = (v) => b.toWorld(new dev.V(...v).multiplyScalar(R), new dev.V()); dev.w.camera.fov = fov; dev.w.camera.updateProjectionMatrix(); dev.look(a(from), a(to), new dev.V(...up).applyQuaternion(b.quat)); };
    dev.first = async (s) => { dev.b?.dispose(); dev.b = null; dev.s = undefined; dev.to(s); for (let i = 0; i < 800 && !dev.b.ready; i++) dev.b.update(0, dev.time, null, dev.b.pos); dev.eye.copy(dev.b.pos).addScalar(4e4); dev.to(s); };
  });
  if (part('loom')) {
    await page.evaluate(async () => { const t = performance.now(); await dev.first(-1500); console.info('built in', Math.round(performance.now() - t), 'ms; radius', dev.b.radius, 'main', dev.b.main.geometry.index.count / 3, 'fine', dev.b.fine.geometry.index.count / 3); dev.view([3.2, 1.2, 2.2], [0, 0, 0.1]); });
    await see('loom-bud');
    await page.evaluate(() => { dev.to(-300, 60); dev.view([-3.4, 1.4, -4.2], [0.4, 0, 3]); }); await see('loom-planet');
    await page.evaluate(() => { const k = dev.stand(200e3, 60); dev.w.camera.fov = 40; dev.w.camera.updateProjectionMatrix(); dev.look(k.at, dev.b.pos, k.up); }); await see('loom-ground');
  }
  if (part('near')) {
    await page.evaluate(async () => { await dev.first(-700); dev.to(-699.5, 40); dev.view([1.35, 0.5, -0.5], [0.2, 0.6, 1.2]); }); await see('near-1');
    await page.evaluate(() => { const b = dev.b, l = b.form.lots.filter((l) => b.form.pieces[l.piece].kind === 'plate' && l.w > 900).sort((a, c) => c.w * c.d - a.w * a.d)[3], o = b.pose[l.piece], g = (x, y) => l.p.clone().addScaledVector(l.along, x).addScaledVector(l.up, y).applyQuaternion(o.q).add(o.p).applyQuaternion(b.quat).add(b.pos), up = l.up.clone().applyQuaternion(o.q).applyQuaternion(b.quat); window.lot = { g, up }; dev.w.camera.fov = 62; dev.w.camera.updateProjectionMatrix(); dev.look(g(-1500, 420), g(1500, 120), up); }); await see('near-2');
    await page.evaluate(() => { dev.look(lot.g(-250, 60), lot.g(700, 40), lot.up); }); await see('near-3');
    await page.evaluate(() => { dev.view([0.05, 0.36, 1.25], [0, 0, 0]); }); await see('near-inside');
    console.log('gap', JSON.stringify(await page.evaluate(() => { const b = dev.b, t = performance.now(), o = [[0, 0, 0.9], [0, 0, 0.5], [1.02, 0, 0], [1.3, 0, 0], [0, 0, -1.5], [0, 0, 3]].map((v) => Math.round(b.clearance(b.toWorld(new dev.V(...v).multiplyScalar(b.R), new dev.V())))); return { o, lots: Math.round(b.clearance(lot.g(0, 500))), us: Math.round((performance.now() - t) * 1000 / 7) }; })));
    console.log('cpu', JSON.stringify(await page.evaluate(() => { const each = []; dev.look(lot.g(-250, 60), lot.g(700, 40), lot.up); for (let i = 0; i < 200; i++) { dev.eye.x += 6; const t = performance.now(); dev.to(dev.s + 0.016); each.push(performance.now() - t); } each.sort((a, b) => a - b); return { mean: +(each.reduce((a, b) => a + b) / 200).toFixed(2), p95: +each[190].toFixed(2), worst: +each[199].toFixed(1) }; })));
  }
  if (part('charge')) {
    await page.evaluate(async () => { await dev.first(-1000); dev.to(-60, 80); dev.view([2.2, 0.9, 3.1], [0, 0, 0.7]); }); await see('charge-open');
    await page.evaluate(() => { dev.to(-6, 60); dev.view([0.9, -2.6, -0.4], [0, 0.2, 1.2]); }); await see('charge-side');
    // It answers when shot at; then the whole stop from arrival to leaving, watching for anything that is not a number.
    await page.evaluate(() => { const b = dev.b; dev.view([2.6, 0.5, 2.6], [0, 0, 0.9]); b.strike(b.toWorld(new dev.V(2.2, -0.2, 2.1).multiplyScalar(b.R), new dev.V())); dev.to(-5.95, 1); }); await see('charge-strike');
    console.log('stop', JSON.stringify(await page.evaluate(async () => { await dev.first(-1595); const seen = []; dev.b.onEvent = (e) => seen.push([e, Math.round(dev.s)]); let bad = 0; for (let s = -1590; s < 330; s += 5) { dev.to(s, 10); if (!Number.isFinite(dev.b.pos.x + dev.b.parts[0].pos.x + dev.b.clearance(dev.eye))) bad++; } const n = dev.w.scene.children.length; dev.b.dispose(); return { seen, bad, left: n - dev.w.scene.children.length, away: Math.round(dev.b.pos.distanceTo(dev.b.home) / 1e3) }; })));
  }
  if (part('fire')) {
    await page.evaluate(async () => { await dev.first(-20); dev.to(2.5, 60); dev.view([-3.4, 1.4, -4.2], [0.4, 0, 3]); }); await see('fire-start');
    await page.evaluate(() => { dev.to(16, 60); dev.view([5, 2, -3], [0, 0, 9]); }); await see('fire-beam');
    await page.evaluate(() => { const b = dev.b, R = dev.p.def.radius, k = dev.spot(); dev.w.camera.fov = 62; dev.w.camera.updateProjectionMatrix(); dev.look(k.at.clone().addScaledVector(k.up, R * 0.95).addScaledVector(k.side, R * 1.3), k.at.clone().addScaledVector(k.up, R * 0.12)); }); await see('fire-wide');
    await page.evaluate(() => { dev.to(34, 60); const k = dev.stand(260e3, 400), c = dev.spot(); dev.look(k.at, c.at.addScaledVector(c.up, 90e3), k.up); }); await see('fire-ground');
  }
  if (part('die')) {
    await page.evaluate(async () => { await dev.first(-500); const b = dev.b; b.onEvent = (e) => console.info('event', e, dev.s.toFixed(1)); for (let i = 0; i < 6; i++) { b.hurt('core', 1); b.hurt(`e${i}`, 1e5); if (i === 1) { dev.to(-499, 20); dev.view([1.8, 1.2, 3.2], [0, 0, 0.9]); await dev.draw(); } } }); await see('die-hit');
    await page.evaluate(() => { dev.to(-485, 140); dev.view([2.2, 0.9, 3.1], [0, 0, 0.3]); }); await see('die-bare');
    await page.evaluate(() => { dev.b.hurt('core', 1e5); dev.to(-474, 160); dev.view([3.4, 1.4, 3], [0, 0, 0]); }); await see('die-1');
    await page.evaluate(() => { dev.to(-471.2, 60); dev.view([5, 2, 4.5], [0, 0, 0]); }); await see('die-2');
    await page.evaluate(() => { dev.to(-466, 80); }); await see('die-3');
    await page.evaluate(() => { dev.to(-420, 400); }); await see('die-wreck');
  }
  if (part('scar')) {
    const orbit = (s, d) => page.evaluate(([s, d]) => { dev.to(s); const k = dev.spot(), R = dev.p.def.radius; dev.look(k.at.clone().addScaledVector(k.up, R * d).addScaledVector(k.side, R * d * 0.5), k.at); }, [s, d]);
    await orbit(500, 1.6); await see('scar-orbit');
    await orbit(20_000, 1.6); await see('scar-old');
    await page.evaluate(() => { dev.to(500); const k = dev.stand(130e3, 30e3), c = dev.spot(); dev.look(k.at, c.at, k.up); }); await see('scar-high');
    await page.evaluate(() => { dev.to(500); const k = dev.stand(24e3, 2500), c = dev.stand(8e3, 0); dev.look(k.at, c.at, k.up); }); await see('scar-low');
    await page.evaluate(() => { dev.to(500); const k = dev.stand(30e3, 3), c = dev.stand(29.95e3, 0.5); dev.look(k.at, c.at, k.up); }); await see('scar-ground');
    if (process.env.CLEAN) { await page.evaluate(() => { dev.clean = true; dev.to(501); }); await see('scar-none'); }
  }
};
