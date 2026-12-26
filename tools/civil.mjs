// Plays the inhabited parts with no human: dock, walk a station, land in a city, visit an all-city world.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/civil.mjs [part ...]   Parts: dock city world
export default async (page, shot, base, args) => {
  const part = (p) => !args.length || args.includes(p);
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/?manual&quality=${process.env.Q ?? 'low'}`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
  await page.evaluate(() => {
    const g = window.andromeda, w = g.world;
    w.autoScale = false;
    const draw = w.draw.bind(w);
    window.run = async (secs, dt = 1 / 30) => { w.draw = () => {}; for (let t = 0; t < secs; t += dt) { g.step(dt); if (w.pool.pending > 20 || g.locals.city?.busy) await new Promise((r) => setTimeout(r, 2)); } };
    window.settle = async () => { document.querySelectorAll('.hud-banner.on,.hud-read.on').forEach((e) => { if (!window.keep) e.classList.remove('on'); });
      w.draw = () => {};
      for (let i = 0; i < 700; i++) { g.step(1e-4); await new Promise((r) => setTimeout(r, 4)); if (!w.pool.pending && !g.locals.city?.busy && i > 40) break; }
      w.draw = draw; g.step(1e-4); w.renderer.getContext().finish();
      const f = g.flight;
      return { mode: g.mode, fly: f.mode, speed: Math.round(f.speed), clear: Math.round(f.clear), target: f.target?.name, contacts: g.locals.traffic?.contacts.length, tris: w.renderer.info.render.triangles, calls: w.renderer.info.render.calls, prompt: document.querySelector('.hud-prompt')?.textContent, place: document.querySelector('.hud-place')?.textContent };
    };
    window.until = async (cond, max = 120) => { let t = 0; while (!cond(g) && t < max) { await window.run(0.5); t += 0.5; } return cond(g) ? t : `gave up after ${t}`; };
    window.key = (c, on) => g.input.fake(c, on);
    window.tap = async (c) => { g.input.fake(c, true); await window.run(0.04); g.input.fake(c, false); };
    /** Hang the ship over a city by day, looking at it. */
    window.over = async (m, high, back) => {
      const f = g.flight, V = f.pos.constructor, b = m.body;
      const S = b.sunDir, day = b.def.day;
      let best = 0, bm = -2;
      for (let i = 0; i < 40; i++) { w.spinPlanets(g.time + (i / 40) * day); const u = new V(m.city.x, m.city.y, m.city.z).applyQuaternion(b.quat).dot(S); if (u > bm) { bm = u; best = i; } }
      g.time += (best / 40) * day; w.spinPlanets(g.time);
      const up = new V(m.city.x, m.city.y, m.city.z).applyQuaternion(b.quat), at = up.clone().multiplyScalar(b.def.radius + m.city.h).add(b.pos);
      const side = new V(0, 1, 0).cross(up).normalize();
      f.berth = null;
      f.place(at.clone().addScaledVector(up, high).addScaledVector(side, back), at, up);
      f.vel.set(0, 0, 0); f.throttle = 0;
      await run(1);
      return { sun: bm.toFixed(2), name: m.name, radius: m.city.radius };
    };
  });
  const see = async (name) => { console.log(name, JSON.stringify(await page.evaluate(() => window.settle()))); await shot(name); };
  const go = async (label, fn, arg) => console.log(label, JSON.stringify(await page.evaluate(fn, arg)));
  await page.evaluate(() => run(1));
  await page.click('#launch');
  await page.evaluate(() => run(2));
  if (part('dock')) {
    await see('d1-start');
    await go('stations', () => andromeda.locals.stations.map((s) => [s.def.name, s.def.kind]));
    await go('pulse', async () => { const g = andromeda; g.flight.target = g.locals.marks.find((m) => m.station); await tap('KeyJ'); return [g.flight.mode, await until((g) => g.flight.mode === 'fly', 90)]; });
    await page.evaluate(() => run(3));
    await see('d2-station');
    await go('hail', async () => { await tap('KeyG'); return document.querySelector('.hud-read')?.textContent; });
    await go('dock', async () => { await tap('KeyL'); const r = [andromeda.flight.mode]; r.push(await until((g) => g.flight.leg >= 1 && g.flight.berth.station.toLocal(g.flight.pos, g.flight.pos.clone()).z < 420, 120)); return r; });
    await see('d3-inbound');
    await go('docked', () => until((g) => g.flight.mode === 'landed', 120));
    await see('d4-docked');
    await page.evaluate(async () => { await tap('KeyE'); await run(1.5); });
    await see('d5-out');
    await go('stroll', async () => { const g = andromeda, w = g.walker, s = g.flight.berth.station, V = w.pos.constructor;
      // Head for the concourse the way a player would: turn, walk, let the walls steer.
      const p = w.pos.clone(); key('KeyW', true); let gaps = 0;
      const door = new V(86 * s.side, 0, -4).add(s.offset);
      for (let t = 0; t < 40; t += 0.25) { const to = door.clone().sub(w.pos).setY(0); if (to.length() < 4) break; if (Math.abs(w.pos.x - s.offset.x) < 58) to.set(58 * s.side + s.offset.x - w.pos.x, 0, -4 + s.offset.z - w.pos.z); if (Math.abs(w.pos.z - s.offset.z + 4) < 2) to.set(s.side, 0, 0); w.fwd.copy(to.normalize()); await run(0.25); }
      key('KeyW', false); await run(1); return { moved: w.pos.distanceTo(p), local: w.pos.clone().sub(s.offset).toArray().map(Math.round), people: g.locals.people.souls.length }; });
    await see('d6-concourse');
    await go('talk', async () => { const g = andromeda, w = g.walker, P = g.locals.people; const s = P.souls.find((s) => s.live && s.path.length > 3 && s.want === 0) ?? P.souls[0]; const at = P.where(s, w.pos.clone()); w.pos.copy(at).addScaledVector(s.path.dir, 1.9); w.fwd.copy(s.path.dir).multiplyScalar(-1); await run(1); await tap('KeyE'); await run(0.5); return document.querySelector('.hud-read')?.textContent; });
    await see('d7-talk');
    await page.evaluate(async () => { await tap('KeyV'); await run(0.3); });
    await see('d8-first');
    await go('leave', async () => { const g = andromeda, w = g.walker, s = g.flight.berth.station; await tap('KeyV'); s.toLocal(g.flight.pos, w.pos); w.pos.x += 7; w.pos.y = s.offset.y; await run(0.2); await tap('KeyE'); await tap('KeyW'); return until((g) => g.flight.mode === 'fly', 60); });
    await see('d9-away');
  }
  if (part('city')) {
    await go('city', async () => { const g = andromeda; g.walker = null; g.mode = 'ship'; return over(g.locals.marks.filter((m) => m.city && m.body.def.type === 'terran').sort((a, b) => b.city.radius - a.city.radius)[0], 1800, 5200); });
    await see('c1-approach');
    await go('land', async () => { await tap('KeyL'); return [andromeda.flight.mode, await until((g) => g.flight.mode === 'landed', 120)]; });
    await see('c2-pad');
    await go('walk', async () => { const g = andromeda; await tap('KeyE'); await run(1); const w = g.walker, V = w.pos.constructor, p = w.pos.clone();
      const u = p.clone().normalize(), k = g.locals.city.layout.walks(u.x, u.y, u.z, 700, 90).pop(); if (!k) return 'no pavement'; const to = new V(...k.dir).multiplyScalar(p.length()); key('KeyW', true); key('ShiftLeft', true);
      for (let t = 0; t < 60 && w.pos.distanceTo(to) > 5; t += 0.25) { w.fwd.copy(to).sub(w.pos).normalize(); await run(0.25); } key('KeyW', false); key('ShiftLeft', false); await run(2);
      return { moved: w.pos.distanceTo(p), left: w.pos.distanceTo(to), people: g.locals.people?.souls.length }; });
    await see('c3-street');
  }
  if (part('world')) {
    await go('capital', async () => { const g = andromeda; g.walker = null; g.locals.part(); const { capitalStars } = await import('/src/universe/civ.ts'); g.beginWarp(capitalStars()[0].star); await until((g) => g.mode === 'ship', 60); return [g.world.sys.star.name, g.flight.target.name, g.locals.stations.length]; });
    await see('w1-arrive');
    await go('down', async () => { const g = andromeda, b = g.world.planets.find((p) => p.def.type === 'city'), S = b.sunDir; const V = S.constructor; const inv = b.quat.clone().invert(), side = new V(0, 1, 0).cross(S).normalize(), up = S.clone().cross(side), { CityLayout } = await import('/src/universe/citylayout.ts'), L = new CityLayout(b.terrain, 'brass'); let c = null, top = -1;
      // Somewhere in the morning light with a skyline.
      for (let i = 0; i < 400; i++) { const d = S.clone().addScaledVector(side, 0.8 + (i % 20) * 0.02).addScaledVector(up, (i / 20 - 10) * 0.02).normalize().applyQuaternion(inv), m = L.metro([d.x, d.y, d.z]); if (m > top) { top = m; c = d; } } return over({ name: b.def.name, body: b, city: { x: c.x, y: c.y, z: c.z, h: 0, radius: 0 } }, 2600, 6000); });
    await page.evaluate(() => { const g = andromeda; g.save.hints.push('x'); });
    await see('w2-towers');
    await go('land', async () => { await tap('KeyL'); return [andromeda.flight.mode, await until((g) => g.flight.mode === 'landed', 160)]; });
    await see('w3-pad');
    await go('out', async () => { const g = andromeda; await tap('KeyE'); await run(1); const w = g.walker, p = w.pos.clone(); key('KeyW', true); await run(9); key('KeyW', false); await run(1); return { moved: w.pos.distanceTo(p), people: g.locals.people?.souls.length }; });
    await see('w4-street');
  }
};
