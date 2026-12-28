// Plays the fighting half of the game with no human: shop, duel, bounty, battle, command ship, planet killer, defeat.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/war.mjs [part ...]   Parts: guns shop duel bounty battle flag quiet burn die reload soak
export default async (page, shot, base, args) => {
  const part = (p) => !args.length || args.includes(p);
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack ?? e.message));
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/?manual&quality=low`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
  await page.evaluate(() => {
    const g = window.andromeda, w = g.world, draw = w.draw.bind(w);
    w.autoScale = false;
    window.run = async (secs, dt = 1 / 30, each) => { w.draw = () => {}; let worst = 0, n = 0, sum = 0; for (let t = 0; t < secs; t += dt) { each?.(g); const a = performance.now(); g.step(dt); const e = performance.now() - a; worst = Math.max(worst, e); sum += e; n++; if (n % 20 === 0 || w.pool.pending > 20 || g.locals.city?.busy) await new Promise((r) => setTimeout(r, 1)); } return [+(sum / n).toFixed(1), Math.round(worst)]; };
    window.see = async () => { document.querySelectorAll('.hud-banner.on').forEach((e) => e.classList.remove('on')); w.draw = () => {}; for (let i = 0; i < 400; i++) { g.step(1e-4); await new Promise((r) => setTimeout(r, 4)); if (!w.pool.pending && !g.locals.city?.busy && i > 20) break; } w.draw = draw; g.fade = 1; g.step(1e-4); w.renderer.getContext().finish(); return { mode: g.mode, fly: g.flight.mode, tris: w.renderer.info.render.triangles, calls: w.renderer.info.render.calls }; };
    window.until = async (cond, max = 160, each) => { let t = 0; while (!cond(g) && t < max) { await window.run(0.5, 1 / 30, each); t += 0.5; } return cond(g) ? t : `gave up after ${t}`; };
    window.tap = async (c) => { g.input.fake(c, true); await window.run(0.04); g.input.fake(c, false); };
    // An average pilot: turns toward the lead mark and holds the trigger when it is close.
    window.ace = (g) => {
      const f = g.flight, C = g.combat, i = g.input;
      if (g.mode !== 'ship' || !C.foe) { i.fake('Mouse0', false); i.stick.x = i.stick.y = 0; return; }
      const V = f.pos.constructor, to = (C.leads ? C.lead : C.foe.pos).clone().sub(f.pos), d = to.length(), l = to.applyQuaternion(f.quat.clone().invert()).normalize();
      const yaw = Math.atan2(l.x, -l.z), up = Math.atan2(l.y, Math.hypot(l.x, l.z)), c = (v) => Math.max(-1, Math.min(1, v));
      i.stick.x = c(yaw * 2.2); i.stick.y = c(-up * 2.2);
      const near = d < 2400 && Math.hypot(yaw, up) < 0.13;
      if (near !== window.firing) { i.fake('Mouse0', near); window.firing = near; }
      f.throttle = d > 900 ? 1 : 0.45;
    };
    window.rich = (n) => { g.deals.p.credits = n; };
  });
  const see = async (name) => { console.log(name, JSON.stringify(await page.evaluate(() => see()))); await shot(name); };
  const go = async (label, fn, arg) => console.log(label, JSON.stringify(await page.evaluate(fn, arg)));
  await page.evaluate(() => run(1));
  await page.click('#launch');
  await go('start', async () => [await run(3), andromeda.trouble.front, andromeda.doom.sightings().map((s) => [s.engine.name, s.ly.toFixed(0), s.where.phase, s.here])]);
  if (part('shop')) {
    await go('dock', async () => { const g = andromeda; g.flight.berthAt(g.locals.stations[0]); g.moor(); rich(2e6); await run(1); g.openDesk('hunt', 'hunt'); return g.desk.isOpen; });
        await shot('s1-hunt');
    await page.evaluate(() => { andromeda.desk.close(); andromeda.openDesk('yard', 'yard'); });
    await page.waitForTimeout(6000);
    await shot('s2-yard');
    await page.evaluate(() => document.querySelector('.desk-ships').scrollIntoView());
    await shot('s3-ships');
    await page.evaluate(() => document.querySelector('.desk-big').scrollIntoView());
    await shot('s4-big');
    for (const id of ['needle', 'corsair', 'drayhorse', 'bulwark', 'palatine']) {
      await go(id, async (id) => { const g = andromeda, t = performance.now(); g.deals.buyShip(id); const ms = Math.round(performance.now() - t); if (g.desk.isOpen) g.closeDesk(); await run(0.5); return [g.deals.p.ship, ms, g.deals.stats, g.flight.pos.toArray().map(Math.round)]; }, id);
      await see(`s5-${id}`);
    }
    await go('leave', async () => { const g = andromeda; await tap('KeyW'); const t = await until((g) => g.flight.mode === 'fly', 40); g.flight.throttle = 0.3; await run(1); return [t, g.flight.mode]; });
    await see('s6-out');
  }
  if (part('guns')) for (const id of ['gatling', 'mortar', 'arc', 'swarm', 'well', 'nova', 'mine']) {
    // The seven loud ones, flown by hand against three raiders apiece, picked with the number keys.
    await go(`gun ${id}`, async (id) => {
      const g = andromeda, f = g.flight, C = g.combat, t = g.locals.traffic, fit = g.deals.fitout, V = f.pos.constructor; await run(0.5); t.calm(); fit.weapons = ['pulse', id]; fit.weapon = 'pulse'; fit.hull = 1; f.vel.setLength(200);
      if (g.talk.isOpen) await tap('Escape'); await tap('Digit2'); const picked = fit.weapon, at = new V(0, 0, -1300).applyQuaternion(f.quat).add(f.pos); t.raise({ faction: 100, classes: Array(3).fill('interceptor'), at, from: 'here', against: 'player' });
      let shots = 0, sum = 0; const o = C.ord, fire = o.fire, hit = o.onHit; o.fire = function (s) { if (s.by === 'player') shots++; fire.call(this, s); }; o.onHit = (b, d, p, s) => { if (s.by === 'player') sum += d; hit(b, d, p, s); };
      const k0 = g.save.purse.score.kills; window.held = 0;
      // The ace holds on whenever it likes the look of things; a charged gun has to be let go again.
      const fly = (g) => { ace(g); C.shield = 100; if ((id === 'nova' || id === 'mine') && window.firing) { window.held = (window.held + 1) % 60; g.input.fake('Mouse0', window.held < 54); } if (id === 'mine') g.input.fake('Mouse0', C.threat < 900); };
      let n = 0, pic = false; while (n++ < 100 && t.contacts.some((c) => c.hostile)) { await run(0.4, 1 / 30, fly); if (shots > (id === 'gatling' ? 8 : 0) && !pic && o.load.bolts + o.load.motes > 24) { pic = true; break; } }
      Object.assign(window, { more: async () => { let m = 0; while (m++ < 110 && t.contacts.some((c) => c.hostile)) await run(0.4, 1 / 30, fly); g.input.fake('Mouse0', false); window.firing = false; o.fire = fire; o.onHit = hit; const r = { picked, shots, dealt: Math.round(sum), kills: g.save.purse.score.kills - k0, secs: Math.round((n + m) * 0.4), hull: fit.hull, mode: g.mode }; return r; } });
      return picked;
    }, id);
    await see(`gun-${id}`); await go('  and then', () => more());
  }
  if (part('duel')) {
    await go('duel', async () => {
      const g = andromeda, V = g.flight.pos.constructor;
      await run(1);
      g.flight.vel.setLength(300);
      const t = g.locals.traffic, f = g.flight, at = new V(0, 0, -2600).applyQuaternion(f.quat).add(f.pos);
      t.raise({ faction: 100, classes: ['interceptor', 'interceptor'], at, from: 'here', against: 'player' });
      return [await run(4, 1 / 30, ace), g.combat.foe?.name, g.combat.threat | 0, f.speed | 0];
    });
    await see('d1');
    await go('fight', async () => { const g = andromeda; const cost = await run(3, 1 / 30, ace); return [cost, g.combat.shield | 0, g.deals.fitout.hull, g.combat.foe?.hull]; });
    await see('d2');
    await go('won', async () => { const g = andromeda; const t = await until((g) => !g.locals.traffic.contacts.some((c) => c.hostile) || g.mode === 'dead', 120, ace); return [t, g.mode, g.save.purse.score, g.deals.p.credits, g.combat.shield | 0, g.deals.fitout.hull]; });
    await see('d3');
  }
  if (part('bounty')) {
    await go('take', async () => { const g = andromeda; const s = g.locals.stations[0]; g.flight.berthAt(s); g.moor(); const b = g.deals.wanted()[0]; g.deals.hunt(b); g.trouble.sync(); await run(0.3); g.travel(`b${b.id}`); return [b, await until((g) => g.mode === 'ship' && g.flight.mode === 'fly' && !g.flight.auto, 200), g.locals.marks.find((m) => m.key[0] === 'b').pos.distanceTo(g.flight.pos) | 0]; });
    await see('b1');
    await go('kill', async () => { const g = andromeda, was = g.deals.p.credits; return [await until((g) => g.save.purse.score.bounties || g.mode === 'dead', 200, ace), g.mode, was, g.deals.p.credits, g.combat.shield | 0, g.deals.fitout.hull]; });
    await see('b2');
  }
  if (part('battle')) {
    await go('front', async () => {
      const g = andromeda, { frontAt } = await import('/src/universe/trouble.ts');
      let k = 0;
      while (!(g.trouble.front?.size >= 2) && k++ < 40) { g.deals.p.clock += 1500; g.trouble.sync(); }
      const m = g.locals.marks.find((m) => m.key === 'front') ?? g.trouble.marks.find((m) => m.key === 'front'), V = g.flight.pos.constructor;
      g.flight.berth = null; g.mode = 'ship';
      g.flight.place(m.pos.clone().add(new V(60e3, 9e3, 20e3)), m.pos);
      await run(1.5);
      g.flight.place(m.pos.clone().add(new V(9e3, 2e3, 3e3)), m.pos);
      g.flight.vel.setLength(300); return [k, g.trouble.front, await run(8, 1 / 30, (g) => { g.flight.throttle = 0.2; })];
    });
    await see('w1');
    await go('join', async () => { const g = andromeda; g.combat.pick(g.foes.filter((f) => f.side === g.trouble.front.b), g.flight.pos, g.trouble.marks.find((m) => m.key === 'front').pos.clone().sub(g.flight.pos).normalize()); return [await run(20, 1 / 30, ace), g.trouble.battle?.score, g.trouble.battle?.joined, g.trouble.battle?.s.left(), g.mode, g.combat.shield | 0]; });
    await see('w2');
  }
  if (part('flag')) {
    await go('buy', async () => { const g = andromeda; g.flight.berthAt(g.locals.stations[0]); g.moor(); rich(2e6); g.deals.buyShip('sovereign', 'Second Wind'); const c = await run(3); return [c, g.command.ship.pos.distanceTo(g.flight.pos) | 0]; });
    await go('out', async () => { const g = andromeda; g.travel('flag'); return [await until((g) => g.flight.berth?.station === g.command.ship, 120), g.flight.mode]; });
    await go('near', async () => { await run(16); return andromeda.flight.pos.distanceTo(andromeda.command.ship.pos) | 0; });
    await see('f1');
    await go('docked', async () => [await until((g) => g.flight.mode === 'landed', 120), andromeda.deals.aboard]);
    await see('f2');
    await go('walk', async () => { const g = andromeda; await tap('KeyE'); const c = await run(3); return [g.mode, c, g.locals.people?.souls.length, g.command.ship.complete]; });
    await see('f3');
    await go('lift', async () => { const g = andromeda, s = g.command.ship; await until((g) => g.command.ship.complete, 60); const h = s.lifts.find((l) => l.name === 'Hangar'); g.walker.pos.copy(h.pos); await run(0.2); await tap('KeyE'); return [g.liftOpen, g.command.lift(g.focus())?.stops.map((l) => l.name)]; });
    await see('f4');
    await go('bridge', async () => { const g = andromeda, n = g.command.lift(g.focus()).stops.findIndex((l) => l.name === 'Bridge'); await tap(`Digit${n + 1}`); await run(2); return [g.command.ship.zone, g.walker.pos.toArray().map(Math.round), g.locals.people?.souls.length]; });
    await see('f5');
    await go('talk', async () => { const g = andromeda, s = g.locals.people.souls.find((s) => s.who >= 0 && s.live); return s && g.locals.people.talk(s.seed, 0); });
    await go('chair', async () => { const g = andromeda; g.walker.pos.copy(g.command.ship.chairPos); await run(0.2); await tap('KeyE'); await run(1); return g.mode; });
    await see('f6');
    await go('sail', async () => { const g = andromeda; g.input.fake('KeyW', true); await run(10); g.input.fake('KeyW', false); await tap('KeyV'); await run(1); return [g.command.ship.speed | 0, g.flight.berth?.station === g.command.ship, g.flight.mode]; });
    await see('f7');
    await go('hop', async () => { const g = andromeda, m = g.locals.marks.find((m) => m.city) ?? g.locals.marks[1]; g.hop(m); const c = await until((g) => g.mode === 'helm', 20); return [m.name, c, await run(3)]; });
    await see('f8');
    await go('war', async () => { const g = andromeda, s = g.command.ship, V = s.pos.constructor; const t = g.locals.traffic; t.raise({ faction: 100, classes: ['capital', 'gunship', 'interceptor', 'interceptor', 'interceptor'], at: new V(500, 700, -6500).applyQuaternion(s.quat).add(s.pos), from: 'here', against: 'player' }); await run(2); g.combat.foe = g.foes.find((f) => f.cls === 'capital'); await tap('KeyG'); g.input.fake('Mouse0', true); const c = await run(1.9); return [c, g.combat.foe?.name, g.command.flag]; });
    await see('f9');
    await go('win', async () => { const g = andromeda; const c = await until((g) => !g.foes.some((f) => f.hostile), 150); g.input.fake('Mouse0', false); return [c, g.command.flag.hull, g.command.flag.shield, g.save.purse.score, g.command.morale.label]; });
    await go('warp', async () => { const g = andromeda; g.leaveFor(g.deals.neighbours[0].star); const c = await until((g) => g.mode === 'helm', 40); return [c, g.world.sys.star.name, g.flight.berth?.station === g.command.ship, await run(1)]; });
    await see('f10');
    await go('down', async () => { const g = andromeda; await tap('KeyE'); const s = g.command.ship; const out = []; for (const n of ['Garden', 'Main Street', 'Quarters']) { g.ride(s.lifts.find((l) => l.name === n)); await run(2.5); out.push([n, s.zone, g.locals.people?.souls.length]); } return out; });
    await see('f11');
  }
  if (part('quiet')) {
    await go('find', async () => { const g = andromeda, s = g.doom.sightings()[0]; g.deals.p.clock += Math.max(0, s.where.fires - 700); const w = g.doom.sightings()[0]; g.leaveFor(w.where.star); return [s.engine.name, s.ly, await until((g) => g.mode === 'ship' || g.mode === 'helm', 60), g.world.sys.star.name, !!g.doom.here]; });
    await go('there', async () => { const g = andromeda; g.travel('quiet'); return [await until((g) => g.mode === 'ship' && !g.flight.auto && g.flight.mode === 'fly', 200), g.doom.gap(g.flight.pos) | 0, await until((g) => g.doom.here?.body.ready, 20)]; });
    await see('q1');
    await go('close', async () => { const g = andromeda, f = g.flight, e = g.doom.foes()[0]; const V = f.pos.constructor; g.save.purse.ships.wayfarer.hull = 1; f.place(e.pos.clone().add(e.pos.clone().sub(g.doom.here.body.pos).normalize().multiplyScalar(4200)), e.pos); g.combat.foe = e; const c = await run(5, 1 / 30, ace); return [c, g.combat.foe?.hull, g.combat.shield | 0, f.speed | 0, g.mode]; });
    await see('q2');
    await go('break', async () => { const g = andromeda; g.combat.shield = 1e6; for (let k = 0; k < 7; k++) { for (const f of g.doom.foes()) g.doom.hurt(f.id, 5000); await run(0.4); } return [g.doom.here?.body.dying, g.deals.p.stopped, await run(14)]; });
    await see('q3');
    await go('after', async () => { const g = andromeda; await run(8); return [!!g.doom.here, g.deals.p.credits, g.save.purse.score, g.mode]; });
    await see('q4');
  }
  if (part('burn')) {
    await go('find', async () => { const g = andromeda, s = g.doom.sightings()[0]; g.deals.p.clock += Math.max(0, s.where.fires - 45); g.leaveFor(g.doom.sightings()[0].where.star); await until((g) => g.mode === 'ship', 60); const b = g.doom.here?.body, f = g.flight; if (!b) return 'nothing here'; const n = b.planet, V = f.pos.constructor, out = b.pos.clone().sub(n.pos).normalize(), side = new V(0, 1, 0).cross(out).normalize(); f.place(b.pos.clone().addScaledVector(side, n.def.radius * 0.9).addScaledVector(out, n.def.radius * 0.25), n.pos); f.vel.setLength(10); f.throttle = 0; return [n.def.name, n.def.radius, g.doom.status()]; });
    await go('fires', async () => [await until((g) => g.doom.status().includes('firing'), 90, (g) => { g.flight.throttle = 0; }), await run(9, 1 / 30, (g) => { g.flight.throttle = 0; })]);
    await see('u1');
    await go('after', async () => { const c = await run(45, 1 / 30, (g) => { g.flight.throttle = 0; }); const n = andromeda.doom.here?.body.planet; return [c, n?.scars.map((s) => [s.size, s.heat])]; });
    await see('u2');
    await go('ground', async () => { const g = andromeda, f = g.flight, n = g.doom.here.body.planet, s = n.scars.at(-1), V = f.pos.constructor, d = new V(...(Array.isArray(s.dir) ? s.dir : [s.dir.x, s.dir.y, s.dir.z])), e = new V(0, 1, 0).cross(d).normalize(); const at = (v, h) => v.clone().normalize().multiplyScalar(n.def.radius + h).applyQuaternion(n.quat).add(n.pos); f.place(at(d.clone().addScaledVector(e, s.size * 1.5), 9000), at(d, 0), f.pos.clone().sub(n.pos).normalize()); f.vel.setLength(20); await run(2, 1 / 30, (g) => { g.flight.throttle = 0; }); return f.clear | 0; });
    await see('u3');
  }
  if (part('reload')) {
    await go('before', async () => { const g = andromeda; g.flight.berthAt(g.locals.stations[0]); g.moor(); rich(3e6); g.deals.buyShip('sovereign', 'Second Wind'); g.deals.buyShip('corsair'); g.deals.upgrade('shield'); g.deals.hunt(g.deals.wanted()[0]); await run(1); return [g.deals.p.ship, g.deals.stats.shield]; });
    await page.reload();
    await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
    await page.click('#launch');
    await go('back', async () => { const g = andromeda; for (let i = 0; i < 60; i++) { g.step(1 / 30); if (i % 10 === 0) await new Promise((r) => setTimeout(r, 1)); } return [g.deals.p.ship, g.deals.stats.shield, g.command.flag?.name, !!g.command.ship, g.deals.p.bounties.length, g.trouble.marks.map((m) => m.key), g.mode]; });
  }
  if (part('soak')) {
    // Ten minutes of loitering in space: how often trouble turns up, and what an average pilot makes of it.
    await go('soak', async () => { const g = andromeda, log = [], raise = g.locals.traffic.raise.bind(g.locals.traffic); g.locals.traffic.raise = (o) => { log.push([Math.round(g.deals.p.clock), o.against, o.classes.length]); return raise(o); }; let dead = 0, was = g.mode; const c = await run(600, 1 / 30, (g) => { if (g.mode === 'dead' && was !== 'dead') dead++; was = g.mode; if (g.flight.mode === 'landed') { g.flight.takeoff(); } ace(g); if (!g.combat.foe?.hostile) g.flight.throttle = 0.1; }); return [c, dead, log, g.save.purse.score, g.deals.p.credits, performance.memory?.usedJSHeapSize >> 20]; });
    await see('k1');
  }
  if (part('die')) {
    await go('die', async () => { const g = andromeda; g.combat.shield = 0; g.deals.fitout.hull = 0.01; g.combat.take(50, g.flight.pos, g.me); const c = await run(1.2); return [g.mode, c]; });
    await see('x1');
    await go('back', async () => { const g = andromeda; return [await until((g) => g.mode === 'ship', 12), g.flight.mode, g.deals.port?.name, g.deals.p.credits, g.deals.fitout.hull]; });
    await see('x2');
  }
};
