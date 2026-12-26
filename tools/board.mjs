// Plays counters, hailing, boarding and taking ships with no human.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/board.mjs [part ...]   Parts: counter flag city hail fight guest thrown dock big guns
export default async (page, shot, base, args) => {
  const part = (p) => !args.length || args.includes(p);
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack ?? e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('THREE.')) console.log('CONSOLE', m.text().slice(0, 600)); });
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/?manual&quality=low`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
  await page.evaluate(() => {
    const g = window.andromeda, w = g.world, draw = w.draw.bind(w);
    w.autoScale = false;
    window.run = async (secs, dt = 1 / 30, each) => { w.draw = () => {}; let n = 0; for (let t = 0; t < secs; t += dt) { each?.(g); g.step(dt); if (++n % 20 === 0 || w.pool.pending > 20 || g.locals.city?.busy) await new Promise((r) => setTimeout(r, 1)); } return n; };
    window.see = async () => { document.querySelectorAll('.hud-banner.on').forEach((e) => e.classList.remove('on')); w.draw = () => {}; for (let i = 0; i < 500; i++) { g.step(1e-4); await new Promise((r) => setTimeout(r, 4)); if (!w.pool.pending && !g.locals.city?.busy && i > 60 && (!g.boarding.deck || g.boarding.deck.ready)) break; } w.draw = draw; g.fade = 1; g.step(1e-4); w.renderer.getContext().finish(); return { mode: g.mode, fly: g.flight.mode, tris: w.renderer.info.render.triangles, calls: w.renderer.info.render.calls }; };
    window.until = async (cond, max = 160, each) => { let t = 0; while (!cond(g) && t < max) { await window.run(0.5, 1 / 30, each); t += 0.5; } return cond(g) ? t : `gave up after ${t}`; };
    window.tap = async (c) => { g.input.fake(c, true); await window.run(0.04); g.input.fake(c, false); };
    window.V = g.flight.pos.constructor;
    window.lines = () => [document.querySelector('.talk b')?.textContent, document.querySelector('.talk-line')?.textContent, ...[...document.querySelectorAll('.talk button')].map((b) => b.innerText.replace(/\n/g, ' '))];
    window.prompts = () => [...document.querySelectorAll('.hud-prompt span')].map((e) => e.textContent);
    window.toasts = () => [...document.querySelectorAll('.hud-toast')].map((e) => e.textContent);
    // Puts the walker somewhere, in the axes of whatever is underfoot, looking along `face`.
    window.stand = (pos, face) => { const o = g.walker.on; g.walker.enter(pos.clone().applyQuaternion(o.quat).add(o.pos), face.clone().applyQuaternion(o.quat)); if (o.station) g.walker.pos.copy(pos); };
    window.atPost = async (role) => { const o = g.walker.on, q = (o.station ? o.station.posts : g.locals.bazaar.posts).find((p) => p.role === role); stand(q.front, q.face.clone().negate()); await run(0.7); return q; };
    // A passable shot: finds somebody standing, faces them, holds the trigger, and keeps moving up.
    window.marine = (g) => {
      const f = g.boarding.fight, i = g.input, w = g.walker;
      if (!f || g.mode !== 'foot') return;
      const D = g.boarding.deck, up = f.guards.filter((x) => x.state !== 'down' && x.state !== 'surrender'), eye = w.pos.clone().setY(w.pos.y + 1.6);
      const seen = up.filter((x) => D.sight(eye, x.pos.clone().setY(x.pos.y + 1.2))).sort((a, b) => a.pos.distanceTo(w.pos) - b.pos.distanceTo(w.pos))[0];
      const near = (p) => D.nodes.reduce((b, n, k) => (n.pos.distanceTo(p) < D.nodes[b].pos.distanceTo(p) ? k : b), 0);
      let to = seen?.pos ?? null, go = false;
      if (!seen && up.length) {
        const goal = near(up[0].pos), from = near(w.pos), back = new Map([[from, -1]]), q = [from];
        while (q.length && !back.has(goal)) { const n = q.shift(); for (const m of D.nodes[n].to) if (!back.has(m)) { back.set(m, n); q.push(m); } }
        const path = []; for (let n = goal; n !== undefined && n !== -1; n = back.get(n)) path.unshift(n);
        to = D.nodes[path[1] ?? path[0]].pos; go = true;
        if (w.pos.distanceTo(D.nodes[path[0]].pos) > 1 && path.length > 1 && !D.sight(eye, D.nodes[path[1]].pos.clone().setY(eye.y))) to = D.nodes[path[0]].pos;
      }
      i.fake('Mouse0', !!seen && (f.arm?.auto || g.time % 0.3 < 0.12)); i.fake('KeyW', go);
      if (to) { const d = to.clone().sub(w.pos).setY(0).normalize(); w.fwd.lerp(d, 0.35).setY(0).normalize(); w.pitch = seen ? Math.atan2(to.y + 1.15 - eye.y, to.distanceTo(w.pos)) : 0; }
    };
    window.hands = () => { for (const k of ['Mouse0', 'Mouse2', 'KeyW']) g.input.fake(k, false); };
    // Brings a ship of some class close by and leaves the player looking at it.
    window.bring = async (cls, faction = 100, dist = 700) => {
      const f = g.flight; f.vel.set(0, 0, 0); f.throttle = 0; f.auto = false; g.trouble.rest();
      const at = new V(0, 0, -dist).applyQuaternion(f.quat).add(f.pos);
      const c = g.locals.traffic.raise({ faction, classes: [cls], at, from: 'here', against: null })[0];
      await run(1.5); return c;
    };
    window.board = async (c) => {
      const f = g.flight; f.pos.copy(c.pos).add(new V(-c.radius - 120, 30, 60)); f.vel.set(0, 0, 0); f.throttle = 0;
      await run(0.2); const p = prompts(); await tap('KeyL');
      const t = await until((g) => g.flight.mode === 'landed', 90); await until((g) => g.boarding.deck?.ready, 30); return [p, t];
    };
  });
  const see = async (name) => { console.log(name, JSON.stringify(await page.evaluate(() => see()))); await shot(name); };
  const go = async (label, fn, arg) => console.log(label, JSON.stringify(await page.evaluate(fn, arg)));
  await page.evaluate(() => run(1));
  await page.click('#launch');
  await page.evaluate(() => run(1));
  const dock = () => go('dock', async () => { const g = andromeda; g.flight.berthAt(g.locals.stations[0]); g.moor(); g.deals.p.credits = 40000; await run(1); const p = prompts(); await tap('KeyE'); await until((g) => g.locals.stations[0].posts.length > 0, 20); await run(1); return [p, g.mode, g.locals.stations[0].posts.map((p) => p.role), g.locals.people.keepers().map((k) => `${k.role} ${k.name}`)]; });
  if (part('counter')) {
    await dock();
    await see('c0-pad');
    for (const role of ['market', 'arms', 'yard', 'work', 'hunt', 'groups']) {
      await go(role, async (role) => { await atPost(role); const p = prompts(); await tap('KeyE'); return [p, lines()]; }, role);
      if (role === 'arms' || role === 'market') await see(`c1-${role}`);
      await go('ask', async () => { await tap('Digit2'); return lines().slice(0, 2); });
      await go('open', async () => { await tap('Digit1'); const d = document.querySelector('.desk'); return [andromeda.desk.isOpen, [...d.querySelectorAll('.desk-tabs button:not([hidden])')].map((b) => b.textContent), d.querySelector('h3')?.textContent]; });
      if (role === 'arms') {
        await page.waitForTimeout(5000);
        await shot('c2-armoury');
        await page.locator('.desk article button:enabled', { hasText: 'Buy' }).first().click();
        await go('bought', () => [andromeda.deals.p.arms, andromeda.deals.p.credits, document.querySelector('.desk-news').textContent]);
      }
      if (role === 'yard') { await page.waitForTimeout(3000); await shot('c3-yard'); }
      await go('back', async () => { andromeda.closeDesk(); await run(0.1); const l = lines().slice(0, 2); await tap('KeyE'); return [l, andromeda.talk.isOpen, andromeda.mode, andromeda.armed.kit.owned]; });
    }
    await go('own', async () => { await tap('KeyB'); const r = [...document.querySelectorAll('.desk-tabs button:not([hidden])')].map((b) => b.textContent); andromeda.closeDesk(); await tap('KeyQ'); return [r, andromeda.armed.drawn, toasts()]; });
    await go('aboard again', async () => { const g = andromeda; g.walker.enter(g.flight.pos.clone(), new V(1, 0, 0)); await run(0.3); const p = prompts(); await tap('KeyE'); return [p, g.mode]; });
  }
  if (part('flag')) {
    await go('flag', async () => { const g = andromeda; g.flight.berthAt(g.locals.stations[0]); g.moor(); g.deals.p.credits = 2e6; g.deals.buyShip('sovereign', 'Patience'); g.flight.berthAt(g.command.ship); g.moor(); await run(1); await tap('KeyE'); await until((g) => g.command.ship.posts.length > 0 && g.command.ship.complete, 40); await run(2); return [g.mode, g.locals.people.keepers().map((k) => `${k.role} ${k.name}`)]; });
    await go('arms', async () => { await atPost('arms'); const p = prompts(); await tap('KeyE'); return [p, lines()]; });
    await see('f1-arms');
  }
  if (part('city')) {
    await go('city', async () => { const g = andromeda, m = g.locals.marks.find((m) => m.city), l = m.body.toWorld ? null : null; void l; const up = m.pos.clone().sub(m.body.pos).normalize(); g.flight.place(m.pos.clone().addScaledVector(up, 900), m.pos.clone()); g.flight.vel.set(0, 0, 0); g.flight.target = m; await run(2); await until((g) => g.locals.city && !g.locals.city.busy, 30); g.flight.toggleLanding(); return [m.name, await until((g) => g.flight.mode === 'landed', 150), !!g.locals.bazaar, g.deals.port?.name]; });
    await see('t0-landed');
    await go('out', async () => { const g = andromeda; await tap('KeyE'); await until((g) => g.locals.bazaar.ready, 20); await run(1); return [g.mode, g.locals.people.keepers().map((k) => `${k.role} ${k.name}`), g.locals.bazaar.pos.distanceTo(g.walker.pos)]; });
    await go('look', async () => { const g = andromeda, z = g.locals.bazaar, o = new V(13, 0.5, 1.5).applyQuaternion(z.quat).add(z.pos); stand(o, z.pos.clone().sub(o)); await run(1); });
    await see('t1-bazaar');
    await go('market', async () => { await atPost('arms'); const p = prompts(); await tap('KeyE'); return [p, lines()]; });
    await see('t2-talk');
    await go('bye', async () => { const g = andromeda; await tap('KeyE'); await tap('KeyQ'); return [g.armed.drawn, toasts()]; });
  }
  if (part('guns')) {
    // With the ship's own guns, the way a player would.
    await go('shoot', async () => {
      const g = andromeda; g.deals.p.credits = 1e6; g.flight.berthAt(g.locals.stations[0]); g.moor(); g.deals.buyShip('bulwark'); await tap('KeyW'); await until((g) => g.flight.mode === 'fly', 40); g.trouble.rest();
      const f = g.flight, at = new V(0, 0, -2000).applyQuaternion(f.quat).add(f.pos), c = g.locals.traffic.raise({ faction: 100, classes: ['gunship'], at, from: 'here', against: 'player' })[0];
      const ace = (g) => { const i = g.input, C = g.combat; C.pick([c], g.camPos, c.pos.clone().sub(g.camPos)); const l = (C.leads && C.foe === c ? C.lead : c.pos).clone().sub(f.pos), d = l.length(); l.applyQuaternion(f.quat.clone().invert()).normalize(); const y = Math.atan2(l.x, -l.z), u = Math.atan2(l.y, Math.hypot(l.x, l.z)), k = (v) => Math.max(-1, Math.min(1, v)); i.stick.x = k(y * 2.2); i.stick.y = k(-u * 2.2); i.fake('Mouse0', d < 2500 && Math.hypot(y, u) < 0.15); f.throttle = d > 700 ? 1 : 0.3; };
      const t = await until((g) => c.adrift || !g.locals.traffic.contacts.includes(c) || g.mode === 'dead', 150, ace); hands(); g.input.stick.x = g.input.stick.y = 0; f.throttle = 0;
      const said = toasts(); await run(8);
      return [t, c.adrift, c.boardable, (c.hull / c.hullMax).toFixed(2), g.mode, said, c.pos.distanceTo(f.pos) | 0];
    });
    await see('q1-adrift');
  }
  if (part('hail')) {
    await go('hail', async () => { const g = andromeda, c = await bring('freighter', 1); const f = g.flight; f.quat.setFromRotationMatrix(new f.pos.constructor().constructor === V ? new (g.camPos.constructor, g.world.camera.matrix.constructor)().lookAt(f.pos, c.pos, new V(0, 1, 0)) : null); g.chase.quat.copy(f.quat); await run(0.2); await tap('KeyG'); return [c.name, c.boardable, lines()]; });
    await see('h1-hail');
    await go('answers', async () => { const a = []; await tap('Digit1'); a.push(lines()[1]); await tap('Digit3'); a.push(lines()); return a; });
    await go('aboard?', async () => { const g = andromeda; if (g.radio.isOpen) { await tap('KeyG'); } g.deals.p.standing[1] = 30; await tap('KeyG'); await tap('Digit2'); const l = lines(); await tap('Digit1'); return [l, g.locals.traffic.contacts.filter((c) => c.hove).map((c) => c.name), g.talk.isOpen]; });
  }
  if (part('guest')) {
    await go('guest', async () => { const g = andromeda; g.deals.p.standing[0] = 20; const c = await bring('courier', 0); g.radio.open(c); await run(0.1); await tap('Digit2'); const l = lines(); await tap('Digit1'); await run(8); const d = await board(c); window.host = c; return [l, c.hove, d, prompts(), g.boarding.guest]; });
    await see('g1-alongside');
    await go('in', async () => { const g = andromeda; await tap('KeyE'); await run(1.5); return [g.mode, g.boarding.guest, g.locals.people?.crowd ? 'people' : null, prompts(), g.boarding.deck.whereIs(g.walker.pos)]; });
    await see('g2-inside');
    await go('rob', async () => { const g = andromeda, b = g.boarding, c = b.deck.crates[0]; stand(c.pos, c.face); await run(0.3); const p = prompts(); await tap('KeyE'); await run(1); return [p, toasts(), b.guest, b.fight.guards.length, b.fight.alarmed, g.armed.drawn]; });
    await see('g3-robbed');
    await go('leave', async () => { const g = andromeda, d = g.boarding.deck; hands(); stand(d.airlock.pos, d.airlock.face); await run(0.2); const p = prompts(); await tap('KeyE'); const m = g.mode; await tap('KeyW'); g.input.fake('KeyW', false); const t = await until((g) => !g.boarding.deck, 60); return [p, m, t, g.flight.mode, g.locals.prize]; });
  }
  if (part('fight')) {
    await go('cripple', async () => { const g = andromeda; g.armed.kit.give('carbine'); g.armed.kit.current = 'carbine'; const c = await bring('gunship', 100); g.locals.traffic.cripple(c.id); await run(3); window.prey = c; window.owed = g.deals.p.credits; g.radio.open(c); await run(0.1); const l = lines(); await tap('Digit2'); return [c.name, c.adrift, c.boardable, l]; });
    await see('p0-adrift');
    await go('dock', () => board(prey));
    await see('p1-alongside');
    await go('in', async () => { const g = andromeda; g.save.third = true; await tap('KeyE'); await run(0.8); return [g.mode, g.armed.drawn, g.boarding.fight.guards.map((x) => x.rank), prompts()]; });
    await see('p2-third');
    await go('first', async () => { await tap('KeyV'); await run(0.8); });
    await see('p3-first');
    await go('fighting', async () => { const g = andromeda; return [await until((g) => g.boarding.fight.guards.some((x) => ['fight', 'cover', 'flank'].includes(x.state) && x.pos.distanceTo(g.walker.pos) < 9 && g.boarding.deck.sight(x.pos.clone().setY(x.pos.y + 1.3), g.walker.pos.clone().setY(g.walker.pos.y + 1.6))), 60, marine), await run(0.3, 1 / 30, marine), g.armed.kit.hull | 0, g.armed.kit.shield | 0]; });
    await see('p4-fighting');
    await go('won', async () => { const g = andromeda, t = await until((g) => g.boarding.won || g.mode === 'dead', 150, marine); hands(); await run(1); return [t, g.mode, g.boarding.won, g.armed.kit.hull | 0, g.boarding.fight?.guards.map((x) => x.state), toasts()]; });
    await see('p5-won');
    await go('loot', async () => { const g = andromeda, b = g.boarding, out = []; for (const c of b.deck.crates) { stand(c.pos, c.face); await run(0.15); await tap('KeyE'); out.push([c.kind, toasts().at(-1)]); } return [out, g.deals.p.cargo, g.armed.kit.owned]; });
    await go('seat', async () => { const g = andromeda, s = g.boarding.deck.seat; stand(s.pos, s.face); await run(0.5); const p = prompts(); await tap('KeyE'); return [p, lines()]; });
    await see('p6-seat');
    await go('take', async () => { const g = andromeda; await tap('Digit1'); const m = g.mode; await run(2); return [m, g.flight.mode, g.deals.p.ship, g.deals.stats, g.boarding.deck, g.locals.traffic.contacts.includes(prey), g.deals.p.score, g.deals.p.credits - owed, toasts()]; });
    await see('p7-mine');
    await go('fly', async () => { const g = andromeda; g.input.fake('KeyW', true); await run(4); g.input.fake('KeyW', false); return g.flight.speed | 0; });
    await go('reload', async () => { const g = andromeda; g.persist(); return JSON.parse(localStorage.getItem('andromeda.save')).purse.ship; });
    await go('sell', async () => { const g = andromeda; g.flight.berthAt(g.locals.stations[0]); g.moor(); await run(1); const id = g.deals.p.ship, w = g.deals.p.credits; const r = [g.deals.whyNotSell(id)]; g.deals.fly('wayfarer'); await run(0.5); r.push(g.deals.whyNotSell(id)); g.deals.sellShip(id); return [r, g.deals.p.credits - w, Object.keys(g.deals.p.ships), g.flight.mode]; });
  }
  if (part('thrown')) {
    await go('thrown', async () => { const g = andromeda, c = await bring('freighter', 100); g.locals.traffic.cripple(c.id); await run(3); const how = await board(c); if (typeof how[1] !== 'number') return [how, c.boardable, c.radius, g.flight.mode, g.flight.pos.distanceTo(c.pos)]; await tap('KeyE'); await run(0.5); g.boarding.fight.kit.hull = 1; g.boarding.fight.mercy = false; g.boarding.fight.kit.shield = 0; g.boarding.fight.hurt(80, new V(3, 0, 0)); const m = g.mode; await run(3.6); const n = g.mode; const t = await until((g) => !g.boarding.deck, 60); return [m, n, t, g.flight.mode, g.armed.kit.hull, toasts()]; });
    await see('x1-out');
  }
  // Comes at every sort of ship from every side: seconds to lock on, and how close the hulls came.
  if (part('dock')) for (const cls of ['shuttle', 'courier', 'gunship', 'freighter', 'hauler', 'barge', 'capital']) {
    await go(cls, async (cls) => {
      const g = andromeda, f = g.flight, out = [];
      const c = await bring(cls, 100, 1500); g.locals.traffic.cripple(c.id); await run(7);
      for (const d of [[1, 0.05, 0], [-1, 0, 0.1], [0, 1, 0], [0.2, -1, 0.1], [0, 0, 1], [0.7, 0.1, -0.7]]) {
        f.pos.copy(c.pos).add(new V(...d).normalize().multiplyScalar(c.radius + 350).applyQuaternion(c.quat)); f.vel.set(0, 0, 0); f.throttle = 0; await run(0.1); await tap('KeyL');
        const D = g.boarding.deck; if (!D) { out.push('no deck'); continue; }
        let gap = 1e9; const t = await until((g) => g.flight.mode === 'landed', 120, () => { gap = Math.min(gap, D.clearance(D.toLocal(f.pos, new V()))); });
        out.push([t, Math.round(gap)]); f.takeoff(); const u = await until((g) => !g.boarding.deck, 30); if (typeof u !== 'number') out.push(['stuck', f.mode]);
      }
      g.locals.traffic.remove(c.id); return out;
    }, cls);
  }
  if (part('big')) {
    await go('big', async () => { const g = andromeda, c = await bring('hauler', 2, 1500); g.locals.traffic.cripple(c.id); await run(4); const how = await board(c); if (typeof how[1] !== 'number') return [how, c.boardable, c.radius, g.flight.mode, g.boarding.deck && g.boarding.deck.toLocal(g.flight.pos, new V()).toArray(), g.boarding.deck?.docks[0].pos.toArray(), g.boarding.deck?.airlock.pos.toArray()]; await tap('KeyE'); await run(1); g.boarding.fight.yieldAll(); await run(0.5); g.takeSeat(); await tap('Digit1'); await run(2); return [g.deals.p.ship, g.deals.p.standing[2] | 0, g.flight.mode, g.flight.perf]; });
    await see('b1-hauler');
    await go('station', async () => { const g = andromeda, s = g.locals.stations[0], f = g.flight; f.place(s.toWorld(s.approach, new V()), s.pos.clone()); f.vel.set(0, 0, 0); await run(0.3); const p = prompts(); await tap('KeyL'); return [p, await until((g) => g.flight.mode === 'landed', 120), g.deals.port?.name]; });
    await see('b2-roads');
    await go('shuttle', async () => { const g = andromeda; await tap('KeyE'); await run(1); const p = prompts(), z = g.walker.pos.toArray().map(Math.round); await tap('KeyE'); return [p, z, g.mode]; });
    await go('swap', async () => { const g = andromeda; g.deals.p.cargo = {}; g.deals.fly('wayfarer'); await run(0.5); return [g.flight.berth.aside, g.flight.pos.distanceTo(g.locals.stations[0].pos) | 0, g.flight.mode]; });
  }
};
