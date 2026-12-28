// Misbehaves out of doors with every weapon there is, so that nobody else has to: people, cars and wildlife.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/mischief.mjs [part ...]   Parts: street arms car beasts
export default async (page, shot, base, args) => {
  const part = (p) => !args.length || args.includes(p);
  let bad = 0;
  page.on('pageerror', (e) => { bad++; console.log('PAGE ERROR', e.stack ?? e.message); });
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base.replace(/\/$/, '')}/?manual&quality=${process.env.Q ?? 'low'}`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
  await page.evaluate(async () => {
    const g = window.andromeda, w = g.world, draw = w.draw.bind(w), C = g.cars;
    const { SMALL_ARMS } = await import('/src/universe/smallarms.ts'), { decodeAddress } = await import('/src/universe/galaxy.ts');
    w.autoScale = false;
    Object.assign(window, { V: g.flight.pos.constructor, ARMS: SMALL_ARMS, decodeAddress, F: (v, n = 2) => +v.toFixed(n) });
    window.run = async (secs, dt = 1 / 30, each) => { w.draw = () => {}; let n = 0; for (let t = 0; t < secs - 1e-6; t += dt) { each?.(g); g.step(dt); if (++n % 20 === 0 || w.pool.pending > 20 || g.locals.city?.busy) await new Promise((r) => setTimeout(r, 1)); } w.draw = draw; };
    window.see = async () => {
      document.querySelectorAll('.hud-banner.on').forEach((e) => e.classList.remove('on')); w.draw = () => {};
      for (let i = 0; i < 600; i++) { g.step(1e-5); await new Promise((r) => setTimeout(r, 3)); if (!w.pool.pending && !g.locals.city?.busy && i > 20) break; }
      g.fade = 1; w.draw = draw; g.step(1e-5); w.renderer.getContext().finish(); return w.renderer.info.render.triangles;
    };
    window.until = async (cond, max = 60, each) => { let t = 0; while (!cond(g) && t < max) { await run(0.25, 1 / 30, each); t += 0.25; } return cond(g) ? t : `gave up after ${t}`; };
    window.tap = async (c) => { g.input.fake(c, true); await run(0.04); g.input.fake(c, false); };
    window.toasts = () => [...document.querySelectorAll('.hud-toast')].map((e) => e.textContent);
    window.hour = (b, d, want) => { let best = 0, bm = 9; for (let i = 0; i < 90; i++) { w.spinPlanets(g.time + (i / 90) * b.def.day); const u = d.clone().normalize().applyQuaternion(b.quat).dot(b.sunDir); if (Math.abs(u - want) < bm) { bm = Math.abs(u - want); best = (i / 90) * b.def.day; } } g.time += best; w.spinPlanets(g.time); };
    window.stand = (p, d) => { const W = g.walker, b = W.on.body; W.pos.copy(p); W.enter(p.clone().applyQuaternion(b.quat).add(b.pos), d.clone().applyQuaternion(b.quat)); W.pos.copy(p); W.vel.set(0, 0, 0); };
    window.level = (d, p) => { const u = p.clone().normalize(); return d.clone().addScaledVector(u, -d.dot(u)).normalize(); };
    /** Turns to look at a place in planet axes, from the eyes. */
    window.face = (p) => { const W = g.walker, u = W.pos.clone().normalize(), eye = W.pos.clone().addScaledVector(u, 1.66), to = p.clone().sub(eye).normalize(); W.fwd.copy(level(to, W.pos)); W.pitch = Math.asin(Math.max(-1, Math.min(1, to.dot(u)))); };
    window.arm = async (id) => { const A = g.armed; if (!A.kit.has(id)) A.kit.give(id); if (!A.drawn) A.draw(true, g.walker); A.hold(id); g.save.third = g.walker.third = false; A.kit.shield = 999; A.kit.hull = 100; await run(0.7); };
    /** Holds the trigger on something that may move, for a while. */
    window.shoot = async (at, secs) => { g.input.fake('Mouse0', true); await run(secs, 1 / 30, () => { const p = at(); if (p) face(p); }); g.input.fake('Mouse0', false); };
    window.crowd = (reach = 60) => (g.locals.people?.folk ?? []).filter((f) => f.here >= 1 && f.scale > 0.85 && !f.hit && f.p.distanceTo(g.walker.pos) < reach).sort((a, b) => a.p.distanceTo(g.walker.pos) - b.p.distanceTo(g.walker.pos));
    window.chest = (f, k = 0.5) => { const q = new V(); g.others.part(f, k, q); return q; };
    g.start?.(true);
  });
  const go = async (name, fn, arg) => { const t = Date.now(), r = await page.evaluate(fn, arg).catch((e) => { bad++; return `FAILED ${e.message.split('\n').slice(0, 5).join(' ')}`; }); console.log(name, JSON.stringify(r), `${((Date.now() - t) / 1000).toFixed(0)}s`); return r; };
  const look = async (name) => { await page.evaluate(() => see()); await shot(name); };
  const ok = (what, yes) => { if (!yes) bad++; console.log(yes ? '  ok  ' : '  BAD ', what); };

  if (part('street') || part('arms') || part('car')) {
    await go('arrive', async () => {
      const g = andromeda, f = g.flight;
      for (const p of g.save.places) { g.arrive(decodeAddress(p.address), -1); if (g.locals.marks.some((m) => m.city)) break; }
      await run(1); const m = g.locals.marks.find((m) => m.city); hour(m.body, new V(m.city.x, m.city.y, m.city.z), 0.5); g.travel(m.key, 'appear'); await until(() => f.mode === 'landed', 20); await tap('KeyE'); await run(1); await until(() => !g.locals.city.busy && !g.world.pool.pending, 12); { const T = g.locals.city.traffic.ride(g.walker.pos, 400), u = T.up.clone(); stand(T.pos.clone().addScaledVector(u, 0.4).addScaledVector(u.cross(T.fwd), -2.6), T.fwd); await run(1); }
      const q = crowd(400)[0]; if (q) { const d = level(q.p.clone().sub(g.walker.pos), q.p); stand(q.p.clone().addScaledVector(d, -5), d); } await run(0.5); return [m.name, g.mode, crowd().length, crowd(12).length];
    });
  }
  if (part('street')) {
    const r = await go('shot', async () => {
      const g = andromeda, f = crowd(200).find((f) => { let n = 0; g.locals.city.traffic.each(f.p.clone(), 9, g.time, 3, () => n++); return !n; }) ?? crowd(200)[0]; window.him = f; const d = level(f.p.clone().sub(g.walker.pos), f.p); stand(f.p.clone().addScaledVector(d, -4), d); await arm('sidearm').catch(() => arm(ARMS[0].id)); const fines = g.save.purse.credits;
      for (let i = 0; i < 3; i++) await shoot(() => chest(f), 0.25); const first = { harm: F(f.hit?.harm ?? 0), rag: !!f.hit?.rag, leak: F(f.hit?.leak ?? 0) }; await run(0.35); face(chest(f, 0)); await run(0.03); return [f.scale, first, crowd().length, g.armed.kit.current];
    });
    ok('hurt, and off their feet', r[1]?.harm > 0 && r[1]?.rag); await look('street-hit');
    await go('lies', async () => { await run(2.2); face(chest(him, 0)); await run(0.03); return { harm: him.hit?.harm, speed: him.hit?.rag && F(chest(him).distanceTo(him.hit.pos)), toasts: toasts() }; }); await look('street-lies');
    const u = await go('up again', async () => { const t = await until(() => !him.hit, 60); return [t, toasts(), andromeda.save.purse.fines ?? null]; }); ok('gets better in the end', typeof u[0] === 'number');
  }
  if (part('arms')) for (const id of (process.env.ARMS ?? 'shove lift flamer frost well swarm').split(' ')) {
    const r = await go(`arm ${id}`, async (id) => {
      if (!ARMS.some((a) => a.id === id)) return ['no such thing', ARMS.map((a) => a.id)];
      const g = andromeda; await arm(id); const all = crowd(200), f = all.sort((a, b) => all.filter((q) => q.p.distanceTo(b.p) < 6).length - all.filter((q) => q.p.distanceTo(a.p) < 6).length)[0]; if (!f) return 'nobody left';
      const d = level(f.p.clone().sub(g.walker.pos), f.p); stand(f.p.clone().addScaledVector(d, -5.5), d); await run(0.05); await shoot(() => chest(f), id === 'flamer' || id === 'frost' ? 1.2 : 0.35); await run(id === 'well' ? 0.9 : 0.35); face(chest(f, 0.3)); await run(0.03);
      return [g.locals.people.folk.filter((q) => q.hit?.rag).length, F(f.hit?.harm ?? 0), F(chest(f).distanceTo(g.walker.pos), 1)];
    }, id);
    ok(`${id} does something to somebody`, r[0] > 0); await look(`arm-${id}`);
  }
  if (part('car')) {
    const r = await go('car, shot', async () => {
      const g = andromeda, C = g.cars, W = g.walker, P = C.pile; await arm(ARMS.find((a) => a.way === 'rail').id); const T = g.locals.city.traffic.ride(W.pos, 400), u = T.up.clone(), d = level(T.fwd, T.pos); stand(T.pos.clone().addScaledVector(u, 0.3).addScaledVector(u.clone().cross(d), 7), d); await run(0.6);
      const slot = () => { const o = []; g.locals.city.traffic.each(W.pos.clone(), 60, g.time, 1, (q) => o.push({ p: q.pos.clone(), f: q.fwd.clone() })); return o.sort((a, b) => a.p.distanceTo(W.pos) - b.p.distanceTo(W.pos))[0]; }, S = slot(); if (!S) return ['nothing parked']; stand(S.p.clone().addScaledVector(u.clone().cross(S.f), 9), S.f); face(S.p.clone().addScaledVector(u, 0.6)); await run(0.1); T.pos.copy(S.p); await shoot(() => S.p.clone().addScaledVector(u, 0.6), 1.4); await run(0.1); const c = [...P.cars].sort((a, b) => a.hp - b.hp)[0]; if (!c) return ['no car', P.cars.length]; const hp = 100, at = c.pos.clone();
      for (let i = 0; i < 3; i++) { await shoot(() => c.pos.clone().addScaledVector(u, 0.7), 1.4); await run(0.4); } return [hp, F(c.hp), F(c.pos.distanceTo(at)), !!c.blown];
    });
    ok('a car minds', r[1] < r[0]); await look('car');
    const h = await go('person, run over', async () => {
      const g = andromeda, C = g.cars, P = C.pile, W = g.walker, f = crowd(200)[0]; if (!f) return ['nobody']; window.him = f; const d = level(new V(0.3, 1, 0.2), f.p), s = f.p.clone().normalize().cross(d); stand(f.p.clone().addScaledVector(s, 7).addScaledVector(d, 3), s.clone().negate()); await run(0.1);
      const c = P.make(W.on.body, f.p.clone().addScaledVector(d, -6), d, 0.3, 1, 'loose'); P.add(c); const e = P.patch.dir(d, new V()); c.body.vx = e.x * 15; c.body.vz = e.z * 15; let top = 0; const from = f.p.clone(); await run(0.75, 1 / 30, () => (top = Math.max(top, chest(f).length() - from.length()))); face(chest(f)); await run(0.03); return [!!f.hit?.rag, F(f.hit?.harm ?? 0), F(top), F(chest(f).distanceTo(from))];
    });
    ok('goes over the bonnet, or jumps clear', h[0] === true || h[3] > 1); await look('car-person');
  }
  if (part('beasts')) {
    const r = await go('wilds', async () => {
      const g = andromeda, f = g.flight; let m = null;
      for (const p of g.save.places) { g.arrive(decodeAddress(p.address), -1); m = g.locals.marks.find((m) => m.body?.def.creatures && m.city); if (m) break; }
      if (!m) for (const p of g.save.places) { g.arrive(decodeAddress(p.address), -1); m = g.locals.marks.find((m) => m.body?.def.creatures && m.pos); if (m) break; }
      if (!m) return 'nothing alive'; await run(0.5); g.travel(m.key, 'appear'); await until(() => f.mode === 'landed', 25); await tap('KeyE'); await run(1);
      window.zoo = (reach = 500) => { const o = []; g.near.life.within(g.walker.pos, reach, (p, d, hurt, who, size) => o.push({ p, who, size, d: p.distanceTo(g.walker.pos) })); return o.sort((a, b) => a.d - b.d); };
      const home = g.walker.pos.clone(), t = level(new V(0.4, 1, 0.3), home); let k = 0;
      for (; k < 14 && zoo().filter((z) => z.size > 0.3).length < 3; k++) { const q = home.clone().addScaledVector(t, 900 * (k + 1)).setLength(home.length()); hour(g.walker.on.body, q, 0.5); stand(q, t); await until(() => !g.world.pool.pending, 4); await run(0.5); }
      return [m.name, k, zoo().slice(0, 8).map((z) => [F(z.size), F(z.d, 0)]), g.near.life.kinds.map((q) => q.name ?? q)];
    });
    const s = await go('beast, shot', async () => {
      const g = andromeda, z = zoo().filter((z) => z.size > 0.3)[0]; if (!z) return ['none']; const where = () => zoo(900).find((q) => q.who === z.who)?.p; await arm(ARMS[0].id); const d = level(z.p.clone().sub(g.walker.pos), z.p); stand(z.p.clone().addScaledVector(d, -5 - z.size * 4), d); await run(0.2);
      let hits = 0; const was = g.others.h.onHit; g.others.h.onHit = (...a) => { hits++; was(...a); }; await shoot(where, 1.2); const p = where(); if (p) face(p); await run(0.03); return [hits, F(z.size), p && F(p.distanceTo(z.p), 1), toasts()];
    });
    ok('something noticed', s[0] > 0); await look('beast-shot');
    await go('beast, finished', async () => { const g = andromeda; let last = null, downs = 0; const was = g.others.h.onGame; g.others.h.onGame = (...a) => { downs++; was(...a); }; await arm(ARMS.find((a) => a.way === 'rail').id); for (let i = 0; i < 4; i++) { const z = zoo(700).filter((z) => z.size > 0.3)[0]; if (!z) break; const d = level(z.p.clone().sub(g.walker.pos), z.p); stand(z.p.clone().addScaledVector(d, -6 - z.size * 4), d); await run(0.1); const where = () => zoo(900).find((q) => q.who === z.who)?.p; await shoot(where, 1.4); last = z.p; await run(0.6); } if (last) face(last); await run(1); return [toasts(), downs, zoo().length]; }); await look('beast-down');
  }
  console.log(bad ? `${bad} BAD` : 'all well');
};
