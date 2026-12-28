// Plays the cities with no human: being taken to places, streets, cars, shops, people and what they ask for.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/cities.mjs [part ...]   Parts: travel far signs cars-world cars-city drive-world drive-city
// quarter-world quarter-city people shops gates favour-snails favour-song favour-noodles favour-race favour-letters favour-seventeen night outfit
export default async (page, shot, base, args) => {
  const part = (p) => !args.length || args.includes(p);
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack ?? e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('THREE.')) console.log('CONSOLE', m.text().slice(0, 600)); });
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/?manual&quality=${process.env.Q ?? 'low'}`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
  await page.evaluate(() => {
    const g = window.andromeda, w = g.world, draw = w.draw.bind(w), f = g.flight;
    w.autoScale = false;
    window.V = f.pos.constructor;
    window.run = async (secs, dt = 1 / 30, each) => { w.draw = () => {}; let n = 0; for (let t = 0; t < secs; t += dt) { each?.(g); g.step(dt); if (++n % 20 === 0 || w.pool.pending > 20 || g.locals.city?.busy) await new Promise((r) => setTimeout(r, 1)); } w.draw = draw; };
    window.see = async () => {
      document.querySelectorAll('.hud-banner.on').forEach((e) => e.classList.remove('on')); w.draw = () => {};
      for (let i = 0; i < 900; i++) { g.step(1e-4); await new Promise((r) => setTimeout(r, 4)); if (!w.pool.pending && !g.locals.city?.busy && i > 40) break; }
      g.fade = 1; w.draw = draw; g.step(1e-4); w.renderer.getContext().finish();
      return { mode: g.mode, fly: f.mode, tris: w.renderer.info.render.triangles, calls: w.renderer.info.render.calls, prompts: prompts() };
    };
    window.until = async (cond, max = 160, each) => { let t = 0; while (!cond(g) && t < max) { await window.run(0.5, 1 / 30, each); t += 0.5; } return cond(g) ? t : `gave up after ${t}`; };
    window.tap = async (c) => { g.input.fake(c, true); await window.run(0.04); g.input.fake(c, false); };
    window.lines = () => [document.querySelector('.talk b')?.textContent, document.querySelector('.talk-line')?.textContent, ...[...document.querySelectorAll('.talk button')].map((b) => b.innerText.replace(/\n/g, ' '))];
    window.prompts = () => [...document.querySelectorAll('.hud-prompt')].map((e) => e.textContent);
    window.toasts = () => [...document.querySelectorAll('.hud-toast')].map((e) => e.textContent);
    window.tags = () => [...document.querySelectorAll('.hud-mark')].filter((e) => e.style.display !== 'none' && !e.hidden).map((e) => e.innerText.replace(/\n/g, ' | ')).filter(Boolean);
    // Turns the world until the sun stands at about this height over `d`, planet axes.
    window.hour = (b, d, want) => { let best = 0, bm = 9; for (let i = 0; i < 90; i++) { w.spinPlanets(g.time + (i / 90) * b.def.day); const u = d.clone().normalize().applyQuaternion(b.quat).dot(b.sunDir); if (Math.abs(u - want) < bm) { bm = Math.abs(u - want); best = (i / 90) * b.def.day; } } g.time += best; w.spinPlanets(g.time); return bm; };
    // Metres between the ship and where it was meant to go.
    window.off = (key) => { const m = g.locals.marks.find((q) => q.key === key); return m && Math.round(f.pos.distanceTo(m.pos) - m.radius); };
    // To the n-th capital, or the first with cities or an all-city world.
    window.capital = async (kind = 'city') => {
      const { decodeAddress } = await import('/src/universe/galaxy.ts');
      if (g.mode === 'foot') g.board();
      for (const p of g.save.places) { g.arrive(decodeAddress(p.address), -1); const M = g.locals.marks; if (kind === 'city' ? M.some((m) => m.city) : M.some((m) => m.body.terrain?.cityWorld)) break; }
      await run(1); return g.world.sys.star.name;
    };
    window.CAPS = g.save.places.map((p) => p.name);
    g.start?.(true);
  });
  const go = async (name, fn, arg) => { const t = Date.now(); const r = await page.evaluate(fn, arg).catch((e) => `FAILED ${e.message.split('\n')[0]}`); console.log(name, JSON.stringify(r), `${((Date.now() - t) / 1000).toFixed(0)}s`); return r; };
  const look = async (name) => { console.log(name, JSON.stringify(await page.evaluate(() => see()).catch((e) => e.message))); await shot(name); };

  if (part('travel')) {
    await go('here', async () => { await capital('world'); const g = andromeda; return [CAPS, g.mode, g.world.sys.star.name, g.locals.marks.map((m) => `${m.key} ${m.name} ${m.kind}`)]; });
    const keys = await go('keys', () => { const M = andromeda.locals.marks, one = (f) => M.find(f)?.key; return [one((m) => m.city), one((m) => m.station), one((m) => !m.station && !m.city && m.body.terrain?.cityWorld), one((m) => !m.station && !m.city && !m.body.giant && !m.body.terrain?.cityWorld), one((m) => !m.station && !m.city && m.body.giant)].filter(Boolean); });
    for (const k of keys) for (const how of ['appear', 'warp']) {
      await go(`${how} ${k}`, async ([k, how]) => { const g = andromeda, f = g.flight; g.travel(k, how); const t = await until((g) => g.mode === 'ship' && (f.mode === 'landed' || (g.locals.marks.find((m) => m.key === k).body.giant && !f.auto)), 120); return [t, f.mode, off(k), g.deals.port?.name, g.fade.toFixed(2), document.querySelector('.hud-place')?.innerText]; }, [k, how]);
      if (how === 'appear') await look(`travel-${k}`);
    }
    await go('foot', async () => { const g = andromeda, c = g.locals.marks.filter((m) => m.city || m.station); await tap('KeyE'); const a = g.mode; g.travel(c.at(-1).key, 'appear'); await run(1); return [a, c.at(-1).name, g.mode, g.flight.mode, off(c.at(-1).key)]; });
  }
  if (part('far')) {
    await go('far', async () => { const g = andromeda; await capital(); const n = g.deals.neighbours.find((n) => n.ports.length > 1), p = n.ports.at(-1); g.travel(p.key, 'appear', n.star); await run(1); const a = [n.star.name, p.name, g.flight.mode, g.deals.port?.name]; const n2 = g.deals.neighbours[0], q = n2.ports[0]; g.travel(q.key, 'warp', n2.star); const t = await until((g) => g.mode === 'ship' && g.flight.mode === 'landed', 120); return [...a, t, q.name, g.deals.port?.name, toasts()]; });
    await go('desk', async () => { await tap('KeyN'); return [...document.querySelectorAll('.desk-list li')].slice(0, 5).map((e) => e.innerText.replace(/\n/g, ' ')); });
    await shot('desk');
  }
  // Somewhere on the ground: `kind` 'world' or 'city', in daylight or not.
  const land = (kind, sun = 0.5) => go(`land ${kind}`, async ([kind, sun]) => {
    const g = andromeda, f = g.flight; await capital(kind); const m = g.locals.marks.find((m) => (kind === 'city' ? m.city : !m.city && !m.station && m.body.terrain?.cityWorld));
    hour(m.body, m.city ? new V(m.city.x, m.city.y, m.city.z) : g.ashore(m.body), sun);
    g.travel(m.key, 'appear'); await until((g) => f.mode === 'landed', 20); await tap('KeyE'); await run(1); await until((g) => !g.locals.city.busy && !g.world.pool.pending, 10); return [m.name, g.mode, g.locals.city.traffic.tiles.size];
  }, [kind, sun]);
  // Stands on the nearest pavement by the road, looking along it.
  const kerb = () => go('kerb', async () => {
    const g = andromeda, w = g.walker, b = w.on.body, T = g.locals.city.traffic; let r = null, n = 60;
    r = T.ride(w.pos, 400); if (!r) return 'no cars';
    w.pos.copy(r.pos).addScaledVector(r.up, 0.5).addScaledVector(new V().copy(r.up).cross(r.fwd), -3.2 * 1); const look = r.fwd.clone().applyQuaternion(b.quat); w.enter(w.pos.clone().applyQuaternion(b.quat).add(b.pos), look); await run(0.5); return [r.moving, r.seed, prompts()];
  });
  for (const kind of ['world', 'city']) if (part(`cars-${kind}`)) {
    await land(kind, 0.4); await kerb();
    await look(`cars-${kind}-0`);
    for (const i of [1, 2]) { await page.evaluate(() => run(1)); await look(`cars-${kind}-${i}`); }
    // Follows whoever is about for a while, and says how often somebody vanished or turned up near by.
    await go(`count ${kind}`, async () => { const g = andromeda, T = g.locals.city.traffic; let seen = 0; for (let i = 0; i < 40; i++) { await run(0.25); const r = T.ride(g.walker.pos, 60); if (r?.moving) seen++; } return [seen, T.tiles.size, [...T.tiles.values()].reduce((n, t) => n + t.lots.reduce((m, l) => m + l.data.count, 0), 0)]; });
  }
  for (const kind of ['world', 'city']) if (part(`drive-${kind}`)) {
    await land(kind, 0.4); await kerb();
    await go('in', async () => { const g = andromeda; await run(0.3); const a = prompts(); await tap('KeyE'); await run(0.5); return [a, !!g.cars.at, prompts(), toasts()]; });
    await look(`drive-${kind}-0`);
    await go('drive', async () => { const g = andromeda, C = g.cars, p = C.at.pos.clone(); g.input.fake('KeyW', true); const v = []; for (let i = 0; i < 6; i++) { await run(0.5); v.push([+C.speed.toFixed(1), +C.height(g.walker.on).toFixed(2)]); } return [v, p.distanceTo(C.at.pos).toFixed(0)]; });
    await look(`drive-${kind}-1`);
    await go('up', async () => { const g = andromeda, C = g.cars; g.input.fake('Space', true); await run(9); g.input.fake('Space', false); g.input.fake('KeyD', true); await run(0.7); g.input.fake('KeyD', false); await run(1); return [C.speed, C.height(g.walker.on)]; });
    await look(`drive-${kind}-2`);
    await go('far', async () => { const g = andromeda, C = g.cars; g.input.fake('ShiftLeft', true); await run(8); g.input.fake('ShiftLeft', false); return [C.speed, C.height(g.walker.on), g.focus().distanceTo(g.flight.pos)]; });
    await go('down', async () => { const g = andromeda, C = g.cars; g.input.fake('KeyW', false); g.input.fake('KeyC', true); await run(14); g.input.fake('KeyC', false); const h = C.height(g.walker.on), s = C.speed; await tap('KeyE'); await run(1); return [h, s, g.mode, !!C.at, C.left.length, prompts()]; });
    await look(`drive-${kind}-3`);
  }
  // To the port of a town, and out of the ship.
  const downtown = async (kind, sun) => {
    await land(kind, sun);
    await go('quarter', async () => { const g = andromeda; await until((g) => g.downtown.here?.idle, 12); const D = g.downtown; return [D.name, D.list().map((v) => v.name), D.here.list.length, g.locals.regulars.length, D.here.origin.distanceTo(g.walker.pos), g.locals.city.layout.quarter && D.goal()]; });
  };
  const call = (t) => go(`at ${t}`, async (t) => { const g = andromeda; g.callOn(t, true); await run(0.6); return [g.mode, prompts()]; }, t);
  // Walks straight at whoever minds a place, and speaks to them.
  const speak = (id) => go(`speak ${id}`, async (id) => {
    const g = andromeda, w = g.walker, on = w.on, q = g.locals.regulars.find((r) => r.id === id); if (!q) return 'nobody';
    const p = q.post.front === q.post.pos ? q.post.pos.clone().addScaledVector(q.post.face, 1.4) : q.post.front.clone(); w.pos.copy(p); w.enter(p.clone().applyQuaternion(on.quat).add(on.pos), q.post.pos.clone().sub(p).applyQuaternion(on.quat)); w.pos.copy(p);
    await run(0.8); const a = prompts(); await tap('KeyE'); await run(0.3); return [a, lines()];
  }, id);
  const pick = (re) => go(`pick ${re}`, async (re) => { const b = [...document.querySelectorAll('.talk button')].find((e) => new RegExp(re).test(e.innerText) && !e.disabled); if (!b) return ['no such answer', lines()]; b.click(); await run(0.2); return [lines(), toasts(), document.querySelector('.hud-goal')?.innerText]; }, re);
  for (const kind of ['world', 'city']) if (part(`quarter-${kind}`)) {
    await downtown(kind, 0.5);
    await go('up', async () => { const g = andromeda, D = g.downtown, S = D.here, w = g.walker, p = S.global(10, 40, 78, new V()); g.callOn('hall', true); await run(1); window.fix = () => { g.camPos.copy(S.global(6, 46, 80, new V())).applyQuaternion(S.body.quat).add(S.body.pos); }; return g.people?.length; });
    await go('air', async () => { const g = andromeda, S = g.downtown.here, w = g.walker; const p = S.global(0, 34, 60, new V()), c = S.global(0, 0, 4, new V()); g.save.third = w.third = false; w.pos.copy(p); w.enter(p.clone().applyQuaternion(w.on.quat).add(w.on.pos), c.clone().sub(p).applyQuaternion(w.on.quat)); w.pos.copy(p); w.pitch = -0.5; w.vel.set(0, 0, 0); return g.mode; });
    await look(`quarter-${kind}-air`);
    await go('weight', () => { const n = (o) => { let t = 0; o.traverse((m) => { if (m.isMesh && m.visible) t += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : m.geometry.isInstancedBufferGeometry ? m.geometry.instanceCount : 1); }); return Math.round(t / 1000); }, g = andromeda; return { quarter: n(g.downtown.here.group), people: n(g.locals.people.group), city: n(g.locals.city.root), cars: n(g.locals.city.traffic.root) }; });
    await call('grocer'); await look(`quarter-${kind}-grocer`);
    await call('night'); await look(`quarter-${kind}-night`);
  }
  if (part('people')) {
    await downtown(process.env.KIND ?? 'city', 0.4);
    for (const t of ['grocer', 'night', 'bar', 'den']) { await speak(`q:${t}`); await look(`people-${t}`); await page.evaluate(() => andromeda.talk.close()); }
  }
  if (part('shops')) {
    await downtown('world', 0.4);
    for (const t of ['clinic', 'tailor', 'plants', 'books', 'pets', 'garage', 'farm', 'hall']) { await speak(`q:${t}`); await look(`shops-${t}`); await page.evaluate(() => andromeda.talk.close()); }
  }
  // Takes a favour and does it, by foot, by car and by talking. Every way of doing things is in one of these.
  for (const [id, kind] of [['snails', 'city'], ['song', 'city'], ['noodles', 'city'], ['race', 'world'], ['letters', 'world'], ['seventeen', 'city']]) if (part(`favour-${id}`)) {
    await downtown(kind, 0.4);
    await go(`play ${id}`, async (id) => {
      const g = andromeda, D = g.downtown, w = g.walker, { FAVOUR } = await import('/src/universe/favours.ts'), log = [], cash = g.save.purse.credits, on = w.on;
      const f = FAVOUR[id]; D.accept(f); D.staff();
      const stand = (p, look) => { w.pos.copy(p); w.enter(p.clone().applyQuaternion(on.quat).add(on.pos), (look ?? new V(1, 0, 0)).clone().applyQuaternion(on.quat)); w.pos.copy(p); };
      for (let turn = 0; turn < 8 && D.live.length; turn++) {
        const L = D.live[0], s = f.steps[L.step]; log.push([s.do, D.goal()?.step]);
        if (s.do === 'talk') {
          const p = D.seatOf(s.to, f), q = g.locals.regulars.find((r) => r.post.pos === p); stand(q.post.front === p ? p.clone().addScaledVector(q.post.face, 1.4) : q.post.front, q.post.face.clone().negate());
          await run(0.4); await tap('KeyE'); await run(0.1);
          for (let k = 0; k < 6 && g.talk.isOpen && D.live[0] === L && L.step === L.e.step; k++) { const o = lines().slice(2), n = o.findIndex((t) => /I am here about|Go on/.test(t)); log.push(lines()[1]); g.talk.choose(n < 0 ? 0 : n); await run(0.05); }
          log.push(lines()[1]); g.talk.close();
        } else if (s.do === 'find') { for (const p of L.spots) { stand(p.clone()); await run(0.3); } }
        else {
          const T = g.locals.city.traffic; g.callOn('garage', true); await run(0.5); await tap('KeyE'); D.meet('q:garage'); g.talk.choose(lines().slice(2).findIndex((t) => /brought round/.test(t))); g.talk.close(); await run(0.3); const c = g.cars.left.at(-1); stand(c.pos.clone()); await run(0.3); log.push(prompts()); await tap('KeyE'); await run(0.4); log.push([!!g.cars.at, D.goal()?.step]);
          // Flown by hand, badly: straight at the next one, over the roofs, and down. Walls are hard now, so it lifts off for the corners of a race.
          const t0 = g.save.purse.clock; let n = 0;
          while (D.live[0] === L && L.e.step === L.step && n++ < 1500 && g.cars.at) {
            const p = L.spots[L.e.got.length] ?? L.spots.at(-1), c = g.cars.at.pos, u = c.clone().normalize(), to = p.clone().sub(c), flat = to.addScaledVector(u, -to.dot(u)).length(), want = s.do === 'race' ? (flat > 45 ? 14 : 2) : flat > 60 ? Math.min(170, 20 + flat * 0.6) : 2;
            g.cars.aim.copy(to).normalize(); const h = c.length() - p.length(); if (n % 60 === 0) log.push([Math.round(flat), Math.round(h), Math.round(g.cars.speed)]);
            g.input.fake('KeyW', (s.do === 'race' ? g.cars.speed < 12 + flat * 0.3 : flat > 12 + g.cars.speed * 1.2) && (h > want * 0.55 || s.do === 'race' || flat < 45)); g.input.fake('KeyS', s.do === 'race' && g.cars.speed > 18 + flat * 0.4); g.input.fake('Space', h < want - 3); g.input.fake('KeyC', h > want + 6); await run(0.1);
          }
          for (const k of ['KeyW', 'KeyS', 'Space', 'KeyC']) g.input.fake(k, false); log.push(['seconds', Math.round(g.save.purse.clock - t0), L.e.got, toasts()]);
          if (g.cars.at) await tap('KeyE');
          if (D.live[0] === L && L.e.step === L.step) break;
        }
      }
      return [log, 'left', D.live.length, 'paid', g.save.purse.credits - cash, g.save.purse.town.done, D.asking.map((q) => q.id)];
    }, id);
  }
  if (part('gates')) {
    await downtown('world', 0.12);
    await go('gate', async () => { const g = andromeda, D = g.downtown, { FAVOUR } = await import('/src/universe/favours.ts'); D.accept(FAVOUR.race); D.accept(FAVOUR.snails); const L = D.live[0]; const T = g.locals.city.traffic, w = g.walker, r = T.ride(w.pos, 400); w.pos.copy(r.pos); await run(0.2); await tap('KeyE'); await run(0.3); const c = g.cars.at, p = L.spots[0].clone(), q = L.spots[8].clone(); c.pos.copy(D.here.origin); await run(0.2); c.pos.copy(p).lerp(L.spots[1], -0.28).setLength(p.length() + 1); c.fwd.copy(L.spots[1]).sub(p).normalize(); g.cars.aim.copy(c.fwd); await run(0.3); return [D.goal(), toasts(), L.e]; });
    await look('gates');
    await go('snail', async () => { const g = andromeda, D = g.downtown, w = g.walker, L = D.live[1], p = L.spots[0], S = D.here; await tap('KeyE'); const a = p.clone().add(new V(0, 2.6, 0).cross(p.clone().normalize()).setLength(2.7)); w.pos.copy(a); g.save.third = w.third = false; w.enter(a.clone().applyQuaternion(w.on.quat).add(w.on.pos), p.clone().sub(a).applyQuaternion(w.on.quat)); w.pitch = -0.5; return D.goal(); });
    await look('snail');
  }
  if (part('night')) {
    await downtown('world', -0.25);
    await go('square', async () => { const g = andromeda, S = g.downtown.here, w = g.walker, p = S.global(-13, 1.7, 21.5, new V()), c = S.global(6, 2.2, -8, new V()); g.save.third = w.third = false; w.pos.copy(p); w.enter(p.clone().applyQuaternion(w.on.quat).add(w.on.pos), c.clone().sub(p).applyQuaternion(w.on.quat)); w.pitch = 0.02; });
    await look('night-square'); await call('night'); await look('night-door');
  }
  if (part('outfit')) {
    await downtown('city', 0.5); await speak('q:tailor'); await pick('Show me'); await pick('Scarf in harbour'); await pick('Coat in oxblood');
    await go('dressed', async () => { const g = andromeda; g.talk.close(); g.callOn('books', true); g.save.third = g.walker.third = true; g.walker.turn?.(1); await run(1); return [g.save.purse.town.scarf, g.save.purse.credits]; });
    await look('outfit'); await go('places', async () => { await tap('KeyN'); return [...document.querySelectorAll('.desk-list li')].slice(0, 14).map((e) => e.innerText.replace(/\n/g, ' ')); }); await shot('places');
  }
  if (part('signs')) {
    await go('orbit', async () => { const g = andromeda; await capital('city'); const m = g.locals.marks.find((m) => m.city), b = m.body; hour(b, new V(m.city.x, m.city.y, m.city.z), 0.6); g.locals.update(0, g.time, g.focus(), g.flight.vel, g.camPos); const up = m.pos.clone().sub(b.pos).normalize(), s = new V(0, 1, 0).cross(up).normalize(); window.B = b; window.M = m; g.flight.place(b.pos.clone().addScaledVector(up.clone().addScaledVector(s, 0.5).normalize(), b.def.radius * 2.4), b.pos); g.flight.vel.set(0, 0, 0); await run(0.3); return tags(); });
    await look('signs-orbit');
    await go('air', async () => { const g = andromeda, up = M.pos.clone().sub(B.pos).normalize(), s = new V(0, 1, 0).cross(up).normalize(), d = up.clone().addScaledVector(s, 30e3 / B.def.radius).normalize(); g.flight.place(d.clone().multiplyScalar(B.def.radius + 3000).add(B.pos), M.pos, d); g.flight.vel.set(0, 0, 0); g.flight.throttle = 0; await run(1.5); return tags(); });
    await look('signs-air');
    await go('away', async () => { const g = andromeda, up = M.pos.clone().sub(B.pos).normalize(), s = new V(0, 1, 0).cross(up).normalize(), d = up.clone().addScaledVector(s, 60e3 / B.def.radius).normalize(); g.flight.place(d.clone().multiplyScalar(B.def.radius + 2500).add(B.pos), d.clone().multiplyScalar(B.def.radius + 2500).add(B.pos).addScaledVector(s, 9000), d); g.flight.vel.set(0, 0, 0); await run(1); return tags(); });
    await look('signs-away');
  }
};
