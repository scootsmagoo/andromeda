// Plays founding a colony with no human: claiming, building, settlers, business, raids, coming home.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/colony.mjs [part ...]   Parts: claim aim kit night town folk desk guns raid keep home stills
export default async (page, shot, base, args) => {
  const part = (p) => !args.length || args.includes(p);
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack ?? e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('THREE.')) console.log('CONSOLE', m.text().slice(0, 600)); });
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/?manual&quality=low`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
  await page.evaluate(() => {
    const g = window.andromeda, w = g.world, draw = w.draw.bind(w), f = g.flight;
    w.autoScale = false;
    window.V = f.pos.constructor;
    window.run = async (secs, dt = 1 / 30, each) => { w.draw = () => {}; let n = 0; for (let t = 0; t < secs; t += dt) { each?.(g); g.step(dt); if (++n % 20 === 0 || w.pool.pending > 20 || g.locals.city?.busy) await new Promise((r) => setTimeout(r, 1)); } };
    window.see = async () => {
      document.querySelectorAll('.hud-banner.on').forEach((e) => e.classList.remove('on')); w.draw = () => {};
      for (let i = 0; i < 500; i++) { g.step(1e-4); await new Promise((r) => setTimeout(r, 4)); if (!w.pool.pending && !g.locals.city?.busy && i > 40) break; }
      w.draw = draw; g.step(1e-4); w.renderer.getContext().finish();
      const s = g.homes.here;
      return { mode: g.mode, fly: f.mode, folk: s?.c.folk.length, people: g.locals.people?.dolls?.length, built: s?.c.built.length, tris: w.renderer.info.render.triangles, calls: w.renderer.info.render.calls, prompts: prompts(), strip: document.querySelector('.hud-strip em')?.textContent };
    };
    window.until = async (cond, max = 160, each) => { let t = 0; while (!cond(g) && t < max) { await window.run(0.5, 1 / 30, each); t += 0.5; } return cond(g) ? t : `gave up after ${t}`; };
    window.tap = async (c) => { g.input.fake(c, true); await window.run(0.04); g.input.fake(c, false); };
    window.lines = () => [document.querySelector('.talk b')?.textContent, document.querySelector('.talk-line')?.textContent, ...[...document.querySelectorAll('.talk button')].map((b) => b.innerText.replace(/\n/g, ' '))];
    window.prompts = () => [...document.querySelectorAll('.hud-prompt span')].map((e) => e.textContent);
    window.toasts = () => [...document.querySelectorAll('.hud-toast')].map((e) => e.textContent);
    // Turns the world until the sun stands at about this height over `d`, planet axes.
    window.hour = (b, d, want) => { let best = 0, bm = 9; for (let i = 0; i < 90; i++) { w.spinPlanets(g.time + (i / 90) * b.def.day); const u = d.clone().applyQuaternion(b.quat).dot(b.sunDir); if (Math.abs(u - want) < bm) { bm = Math.abs(u - want); best = i; } } g.time += (best / 90) * b.def.day; w.spinPlanets(g.time); };
    window.flat = (b, seed = 0) => {
      const R = b.def.radius, t = b.terrain; let best = null, bs = 9;
      for (let i = 0; i < 9000; i++) {
        const a = (i + seed) * 2.39996, y = ((i + 0.5) / 9000) * 1.4 - 0.7, q = Math.sqrt(1 - y * y), d = new V(Math.cos(a) * q, y, Math.sin(a) * q), h = t.height(d.x, d.y, d.z);
        if (b.def.ocean && (h < 12 || h > 700)) continue;
        if (t.cityAt(d.x, d.y, d.z, 2)) continue;
        const s = new V(0, 1, 0).cross(d).normalize(), u = d.clone().cross(s); let lo = h, hi = h;
        for (let k = 0; k < 8; k++) for (const far of [30, 90]) { const e = d.clone().addScaledVector(s, Math.cos(k * 0.785) * far / R).addScaledVector(u, Math.sin(k * 0.785) * far / R).normalize(), v = t.height(e.x, e.y, e.z); lo = Math.min(lo, v); hi = Math.max(hi, v); }
        if (hi - lo < bs) { bs = hi - lo; best = d; }
      }
      return [best, bs];
    };
    window.camp = async (type, sun = 0.6) => {
      const want = w.planets.filter((p) => p.terrain && p.def.type !== 'city' && p.def.type !== 'molten'), b = want.find((p) => p.def.type === type) ?? want[0], [d] = flat(b), R = b.def.radius, h = b.terrain.height(d.x, d.y, d.z);
      hour(b, d, sun);
      const up = d.clone().applyQuaternion(b.quat), at = up.clone().multiplyScalar(R + h).add(b.pos), side = new V(0, 1, 0).cross(up).normalize();
      f.place(at.clone().addScaledVector(up, 160), at.clone().addScaledVector(side, 300), up); f.vel.set(0, 0, 0); f.throttle = 0; f.target = null;
      await run(2); await until(() => !w.pool.pending, 20);
      await tap('KeyL'); const t = await until((g) => f.mode === 'landed', 60); await tap('KeyE'); await run(1);
      window.B = b; g.deals.p.credits = 90000;
      return [b.def.name, b.def.type, t, g.mode, prompts(), toasts()];
    };
    window.found = async () => { await tap('KeyC'); const a = toasts(); await tap('KeyC'); await run(0.5); return [a, toasts(), prompts(), g.homes.here?.c]; };
    // Puts a building down without aiming at anything, and finishes it there and then.
    window.lay = (k, x, z, r = 0) => { const s = g.homes.here, why = s.preview(k, x, z, r, () => null, false); s.preview(null); if (why && !/ettlers/.test(why)) return `${k}: ${why}`; s.c.built.push({ k, x, z, r, done: 0 }); s.sync(g.deals.p.clock); };
    window.town = (n = 24) => { const o = [['pad', 0, 46], ['home', -24, 6], ['home', -24, 24], ['home', 24, 6], ['farm', 46, 8], ['farm', 46, 34], ['solar', -46, -12], ['solar', -46, 12], ['mine', -8, -40], ['store', 24, 26], ['canteen', 16, -22], ['market', -12, 22, 1.57], ['garden', -30, -22], ['lamp', 6, 12], ['lamp', -7, 12], ['lamp', 9, -9], ['lamp', -14, 0], ['turret', 40, -30], ['works', 20, -46], ['reactor', -34, -48], ['lab', 48, -56], ['statue', 0, 22], ['home', -42, 34], ['home', -42, 52], ['turret', -62, 40]].map((a) => lay(...a)).filter(Boolean); const c = g.homes.here.c; while (c.folk.length < n) c.folk.push(c.seed + c.folk.length * 77); c.food = 60; return o; };
    // Stands somewhere in the colony's own metres, looking at somewhere else.
    window.at = (x, z, tx, tz, up = 0) => { const s = g.homes.here, b = s.body, p = b.toWorld ? null : null; void p; const a = s.global(x, s.ground(x, z) + up, z, new V()), c = s.global(tx, s.ground(tx, tz), tz, new V()); g.walker.enter(a.clone().applyQuaternion(b.quat).add(b.pos), c.sub(a).applyQuaternion(b.quat)); };
    window.feet = () => { const s = g.homes.here; return s.local(s.body.toLocal(g.walker.feet?.() ?? g.focus(), new V()), new V()).toArray().map((v) => +v.toFixed(2)); };
    // A camera of its own, for pictures the player would need a ladder for.
    window.crane = async (x, y, z, tx, ty, tz) => {
      const s = g.homes.here, b = s.body, p = s.global(x, s.ground(x, z) + y, z, new V()).applyQuaternion(b.quat).add(b.pos), t = s.global(tx, s.ground(tx, tz) + ty, tz, new V()).applyQuaternion(b.quat).add(b.pos), up = p.clone().sub(b.pos).normalize();
      const M = w.camera.matrix.constructor, q = g.camQuat.clone().setFromRotationMatrix(new M().lookAt(p, t, up)), place = w.place.bind(w);
      document.querySelector('.hud').style.visibility = 'hidden';
      g.android.group.scale.setScalar(1e-4); w.place = (_a, _b, ...r) => place(p, q, ...r); const r = await see(); w.place = place; g.android.group.scale.setScalar(1); return r;
    };
  });
  const see = async (name) => { console.log(name, JSON.stringify(await page.evaluate(() => see()))); await shot(name); };
  const crane = async (name, ...a) => { console.log(name, JSON.stringify(await page.evaluate((a) => crane(...a), a))); await shot(name); await page.evaluate(() => { document.querySelector('.hud').style.visibility = ''; }); };
  const go = async (label, fn, arg) => console.log(label, JSON.stringify(await page.evaluate(fn, arg)));
  await page.evaluate(() => run(1));
  await page.click('#launch');
  await page.evaluate(() => run(1));
  const only = process.env.WORLD ?? 'terran';
  await go('worlds', () => andromeda.world.planets.map((p) => `${p.def.name} ${p.def.type}`));
  await go('camp', (t) => camp(t), only);

  if (part('aim')) {
    await go('found', () => found());
    // Looking at a spot has to put the building there. Three ways round, and twice each.
    for (const [n, tx, tz] of [[0, 34, 40], [1, 2, 40], [2, 40, 4]]) {
      await go('aim', async ([n, tx, tz]) => { const g = andromeda, H = g.homes; if (!H.building) await tap('KeyC'); H.building.n = n; at(18, 20, tx, tz); await run(0.6); const B = H.building; return [[tx - 18, tz - 20], [B.x - 18, B.z - 20], B.why]; }, [n, tx, tz]);
      await see(`m${n}`);
    }
  }
  if (part('claim')) {
    await see('a0-land');
    await go('claim', () => found());
    await see('a1-claimed');
    await go('build', async () => { await tap('KeyC'); return [prompts(), document.querySelector('.hud-strip b').textContent, document.querySelector('.hud-strip p').textContent]; });
    await see('a2-too-near');
    await go('aside', async () => { at(18, 20, 34, 40); await run(0.6); return document.querySelector('.hud-strip em').textContent; });
    await see('a3-ghost');
    await go('put', async () => { const n = andromeda.deals.p.credits; await tap('Mouse0'); await run(1); return [toasts(), n - andromeda.deals.p.credits, andromeda.homes.here.c.built.map((b) => [b.k, b.x, b.z, b.r, b.done - andromeda.deals.p.clock])]; });
    await see('a4-going-up');
    await go('wait', async () => { await run(16); await tap('KeyE'); at(-14, 16, -30, 22); await run(0.4); await tap('Mouse0'); await run(14); await tap('KeyX'); const t = toasts(); await tap('KeyC'); await run(0.2); return [t, andromeda.homes.here.c.built.length, prompts()]; });
    await go('arrivals', async () => { const c = andromeda.homes.here.c, t = await until(() => c.folk.length > 0, 200); await run(6); return [t, toasts(), c.log]; });
    await see('a5-arrivals');
  }
  if (part('kit') || part('night')) {
    await go('found', () => found());
    await go('town', () => town());
    await page.evaluate(() => run(3));
    if (part('kit')) {
      for (const [n, ...a] of [['k0-all', 70, 55, 85, 0, 0, 0], ['k1-post', 10, 4, 14, 0, 2, 0], ['k2-pad', 22, 9, 64, 0, 1, 46], ['k3-home', -12, 4, 18, -24, 2, 24], ['k4-farm', 32, 6, 48, 46, 2, 34], ['k5-solar', -30, 6, 20, -46, 1, 10], ['k6-mine', 6, 7, -22, -8, 4, -40], ['k7-store', 12, 5, 38, 24, 2, 26], ['k8-canteen', 8, 4, -8, 16, 2, -22], ['k9-market', -3, 2.5, 27, -12, 1.5, 22], ['kA-garden', -20, 4, -10, -30, 1, -22], ['kB-works', 32, 6, -34, 20, 3, -46], ['kC-reactor', -18, 7, -34, -34, 4, -48], ['kD-lab', 60, 6, -40, 48, 3, -56], ['kE-statue', 5, 2, 29, 0, 3, 22], ['kF-turret', 46, 4, -22, 40, 2, -30]]) await crane(n, ...a);
    }
    if (part('night')) {
      await go('dark', async () => { const g = andromeda, s = g.homes.here; hour(s.body, s.origin.clone().normalize(), -0.25); await run(1); return s.body.lamps?.length; });
      await crane('n0-all', 50, 30, 70, 0, 0, 5);
      await crane('n1-street', 10, 2.4, 30, -8, 2, 4);
      await crane('n2-home', -12, 3, 16, -24, 2, 12);
      await crane('n3-farm', 32, 5, 48, 46, 2, 30);
    }
  }
  if (part('stills')) {
    // Prettier than useful.
    await go('found', () => found());
    await go('town', async () => { const r = town(40); at(-4, 34, -6, 8); await run(25); return r; });
    await crane('s0-town', -34, 12, 62, 4, 1, 8);
    await crane('s1-square', 13, 2.6, 36, -8, 2, 12);
    await go('dusk', async () => { const g = andromeda, s = g.homes.here; hour(s.body, s.origin.clone().normalize(), -0.04); await run(1); });
    await crane('s2-dusk', 13, 2.6, 36, -8, 2, 12);
  }
  if (part('town') || part('folk')) {
    await go('found', () => found());
    await go('town', () => town(30));
    await go('people', async () => { at(3, 30, -6, 8); await run(8); const g = andromeda; return [g.locals.people?.constructor.name, !!g.locals.home, g.locals.home?.posts.length]; });
    if (part('town')) {
      await see('t0-street');
      await go('inside', async () => { const s = andromeda.homes.here, out = {}; for (const o of s.list) { if (!o.s.room) continue; const g = s.where; void g; const c = Math.cos(o.q.r), n = Math.sin(o.q.r), from = o.s.hd + 6; at(o.q.x + n * from, o.q.z + c * from, o.q.x, o.q.z); await run(0.3); andromeda.input.fake('KeyW', true); await run(3.2); andromeda.input.fake('KeyW', false); const p = feet(); out[`${o.q.k}${o.q.x},${o.q.z}`] = [+(p[0] - o.q.x).toFixed(1), +(p[1]).toFixed(1), +(p[2] - o.q.z).toFixed(1)]; } return out; });
      await see('t1-inside');
      await go('jump', async () => { const s = andromeda.homes.here, o = s.list.find((o) => o.q.k === 'home'); at(o.q.x, o.q.z, o.q.x, o.q.z + 9, 1); await run(0.5); let top = -9; andromeda.input.fake('Space', true); await run(2, 1 / 30, () => { top = Math.max(top, feet()[1]); }); andromeda.input.fake('Space', false); await run(2); return [top, feet(), prompts()]; });
      await see('t2-home');
    }
    if (part('folk')) {
      // Settlers, not the trader: walk up to whoever is nearest and ask.
      await go('talk', async () => { const g = andromeda, out = []; for (let i = 0; i < 24 && out.length < 6; i++) { await run(1.5); const p = g.locals.people.nearest(g.focus(), 60); if (p) { const b = g.homes.here.body, q = (p.pos ?? p).clone(); const a = q.clone().sub(g.walker.pos), k = q.clone().addScaledVector(a.normalize(), -1.3); g.walker.enter(k.applyQuaternion(b.quat).add(b.pos), a.applyQuaternion(b.quat)); await run(0.15); } if (prompts().some((x) => /Talk/.test(x) && !/Cacera/.test(x))) { await tap('KeyE'); out.push(lines()); await tap('Digit2'); out.push(lines()[1]); if (out.length > 5) break; g.talk.close?.(); await tap('KeyE'); } at(Math.random() * 40 - 20, Math.random() * 40 - 10, 0, 0); } return out; });
      await see('f2-settler');
      await go('stall', async () => { const s = andromeda.homes.here, p = s.posts[0]; if (!p) return 'no post'; const b = s.body; andromeda.walker.enter(p.front.clone().applyQuaternion(b.quat).add(b.pos), p.face.clone().negate().applyQuaternion(b.quat)); await run(1); const q = prompts(); await tap('KeyE'); const l = lines(); return [q, l]; });
      await see('f0-stall');
      await go('open', async () => { await tap('Digit1'); const d = document.querySelector('.desk'); return [andromeda.desk.isOpen, d.innerText.slice(0, 400)]; });
      await see('f1-market');
    }
  }
  if (part('desk')) {
    await go('desk', async () => { const g = andromeda; if (!g.homes.here) await found(); town(30); const c = g.homes.here.c; c.till = 3210; c.stock.ore = 24; c.built[3].hurt = true; await run(40); await tap('KeyO'); [...document.querySelectorAll('.desk-tabs button')].find((b) => /Colonies/.test(b.textContent)).click(); await run(0.1); return document.querySelector('.desk').innerText; });
    await see('d0-colonies');
  }
  if (part('guns')) {
    // Whether the turrets hit anything, counted.
    await go('guns', async () => { const g = andromeda; if (!g.homes.here) await found(); town(30); const c = g.homes.here.c, o = g.combat.ord, n = { fired: 0, hit: 0, low: 1e9 }, f0 = o.fire.bind(o), W = g.locals.traffic.war, h0 = W.hurt.bind(W);
      o.fire = (s) => { if (s.by === 'colony') { n.fired++; const near = g.locals.traffic.contacts.filter((q) => g.homes.raid?.ids.includes(q.id)).map((q) => q.pos.distanceTo(s.pos)); n.low = Math.min(n.low, ...near); } return f0(s); };
      W.hurt = (id, d, by, ...r) => { if (by === 'colony') n.hit++; return h0(id, d, by, ...r); };
      at(3, 30, -6, 8); await run(2); c.raid = g.deals.p.clock - 1; await run(1.2); c.raid = g.deals.p.clock - 1; await until((g) => !!g.homes.besieged, 20); const left = []; const t = await until((g) => !g.homes.raid, 60, () => { if (Math.random() < 0.01) left.push(g.locals.traffic.contacts.filter((q) => g.homes.raid?.ids.includes(q.id)).length); }); return [t, n, left, toasts()]; });
  }
  if (part('raid')) {
    await go('raid', async () => { const g = andromeda; if (!g.homes.here) await found(); town(30); const c = g.homes.here.c; c.till = 6000; c.stock.ore = 40; at(3, 30, -6, 8); await run(2); c.raid = g.deals.p.clock - 1; await run(3); const t = toasts(); c.raid = g.deals.p.clock - 1; const s = await until((g) => !!g.homes.besieged, 20); await run(14); return [t, s, toasts(), g.homes.raid?.ids]; });
    await see('r0-overhead');
    await go('outcome', async () => { const g = andromeda, dist = []; const t = await until((g) => !g.homes.raid, 200, () => { if (Math.random() < 0.004) { const m = g.focus(); dist.push(...g.locals.traffic.contacts.filter((c) => g.homes.raid?.ids.includes(c.id)).map((c) => Math.round(c.pos.distanceTo(m)))); } }); return [t, toasts(), dist.slice(0, 40), g.homes.here.c.built.filter((b) => b.hurt).map((b) => b.k), g.homes.here.c.log.slice(0, 3), g.homes.here.c.mood]; });
    await see('r1-after');
  }
  if (part('keep')) {
    // A colony has to survive closing the tab.
    await go('before', async () => { await found(); town(12); const c = andromeda.homes.here.c; andromeda.setPaused(true); andromeda.homes.on.changed(); return [c.name, c.built.length, c.folk.length]; });
    await page.reload();
    await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
    await go('after', () => andromeda.homes.all.map((c) => [c.name, c.built.length, c.folk.length]));
    await page.click('#launch');
    await go('marks', async () => { const g = andromeda; for (let i = 0; i < 60; i++) { g.step(1 / 30); await new Promise((r) => setTimeout(r, 5)); } return [g.mode, g.homes.sights.map((m) => m.name)]; });
  }
  if (part('home')) {
    await go('home', async () => {
      const g = andromeda; if (!g.homes.here) await found(); town(30); const c = g.homes.here.c, f = g.flight; g.goIn?.();
      const s = g.homes.here, b = s.body, up = s.origin.clone().normalize().applyQuaternion(b.quat), o = s.origin.clone().applyQuaternion(b.quat).add(b.pos);
      g.mode = 'ship'; g.walker = null; g.locals.leave?.();
      f.place(o.clone().addScaledVector(up, 9000).addScaledVector(new V(0, 1, 0).cross(up).normalize(), 16000), o, up); f.vel.set(0, 0, 0); f.throttle = 0;
      await run(3); const m = g.homes.sights[0]; f.target = m; const p = prompts(); await tap('KeyL'); const t = await until(() => f.mode === 'landed', 200);
      const l = s.local(b.toLocal(f.pos, new V()), new V()); await run(2);
      return [m.name, p, t, l.toArray().map(Math.round), c.name, g.deals.port?.name, prompts()];
    });
    await see('h0-on-the-pad');
    await go('out', async () => { await tap('KeyE'); await run(3); return [andromeda.mode, prompts(), feet()]; });
    await see('h1-out');
  }
};
