// Types cheats into the console, and forces a way into ships that said no, with no human.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/breach.mjs [part ...]   Parts: cheat plough force let hostile any docks low guest
import { marine } from './dev/marine.mjs';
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
  await page.evaluate(marine);
  const see = async (name) => { console.log(name, JSON.stringify(await page.evaluate(() => see()))); await shot(name); };
  const go = async (label, fn, arg) => console.log(label, JSON.stringify(await page.evaluate(fn, arg)));
  await page.evaluate(() => run(1));
  await page.click('#launch');
  await page.evaluate(() => run(1));
  // Real keys, as the console is the one thing here that listens to the page and not to the game.
  const type = async (...lines) => {
    await page.keyboard.press('Backquote');
    for (const l of lines) { await page.keyboard.type(l); await page.keyboard.press('Enter'); }
  };
  const close = () => page.keyboard.press('Backquote');
  const now = () => go('now', () => { const g = andromeda, P = g.deals.p; return { ship: P.ship, fly: g.flight.mode, guns: g.deals.fitout.weapons.length, arms: P.arms.owned.length, hands: P.hands.length, flag: P.flag?.name, credits: P.credits, cheats: P.cheats, open: g.console.isOpen, live: g.input.enabled, stats: g.deals.stats }; });
  if (part('cheat')) {
    await page.keyboard.press('Backquote');
    await page.keyboard.type('help');
    await page.keyboard.press('Enter');
    await page.keyboard.type('mon');
    await page.waitForTimeout(400);
    await shot('c0-help');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await go('still', async () => { const g = andromeda, t = g.time, w = g.flight.pos.clone(); await run(1); return [g.time === t, g.flight.pos.distanceTo(w), document.querySelector('.cheat input').value]; });
    await page.keyboard.type('all');
    await page.keyboard.press('Enter');
    await shot('c1-all');
    await page.keyboard.press('Escape');
    await go('paused?', () => [andromeda.paused, andromeda.input.enabled]);
    await now();
    await go('settle', () => run(3));
    await see('c2-ship');
    await go('shot at', async () => { const g = andromeda, h = g.deals.fitout.hull; for (let i = 0; i < 40; i++) g.combat.take(900, g.flight.pos.clone(), g.me); for (let i = 0; i < 40; i++) g.command.take(9e4, g.command.ship.pos.clone()); return [h, g.deals.fitout.hull, g.mode, g.deals.p.flag.hull]; });
    await go('fire', async () => { const g = andromeda, m = g.deals.fitout.missiles; g.combat.foe = null; g.input.fake('Mouse0', true); await run(12); g.input.fake('Mouse0', false); return [m, g.deals.fitout.missiles, g.combat.energy / g.deals.stats.energy]; });
    await go('foes', async () => { const g = andromeda, f = g.flight; g.locals.traffic.raise({ faction: 100, classes: ['interceptor', 'gunship', 'interceptor'], at: new V(0, 0, -3000).applyQuaternion(f.quat).add(f.pos), from: 'here', against: 'player' }); await run(2); return g.locals.traffic.contacts.filter((c) => c.hostile).length; });
    await type('kill', 'off');
    await go('left', () => [...document.querySelectorAll('.cheat li')].slice(-3).map((l) => l.textContent));
    await close();
    await go('after', async () => { await run(1); return andromeda.locals.traffic.contacts.filter((c) => c.hostile).length; });
    await now();
  }
  if (part('plough')) {
    await type('god on', 'ship bulwark');
    await close();
    await go('city', async () => {
      const g = andromeda, m = g.locals.marks.find((m) => m.city), up = m.pos.clone().sub(m.body.pos).normalize();
      g.flight.place(m.pos.clone().addScaledVector(up, 900), m.pos.clone()); await run(1); await until((g) => g.locals.city && !g.locals.city.busy && g.havoc.city, 90);
      // At the tallest thing about, from the side.
      const B = g.havoc.city, L = B.layout, at = m.body.toLocal(m.pos, new V()); let best = null, bh = 0;
      const near = g.havoc.blocks; void near;
      const look = (await import('/src/universe/hullhit.ts')), core = L; void core;
      const list = look.blocksNear(L, at.x, at.y, at.z, 1500, []);
      for (const o of list) for (const v of L.solid(o)) if (v.t > bh && v.hx > 12 && v.hz > 12) { bh = v.t; best = [o, v]; }
      const [o, v] = best, p = [0, 0, 0]; look.outOfBlock(o, L.R, v.x, v.t * 0.55, v.z, p); const q = [0, 0, 0]; look.outOfBlock(o, L.R, v.x + 700, v.t * 0.55 + 60, v.z, q);
      window.wall = g.havoc.toWorld(new V(...p), new V()); const from = g.havoc.toWorld(new V(...q), new V());
      window.blk = [o, v]; g.flight.place(from, wall); g.flight.throttle = 1; return [bh, list.length];
    });
    await go('through', async () => {
      const g = andromeda, f = g.flight, look = await import('/src/universe/hullhit.ts'), [o, v] = blk, p = [0, 0, 0]; look.outOfBlock(o, g.havoc.city.layout.R, v.x, v.t * 0.55, v.z, p);
      const to = () => g.havoc.toWorld(new V(...p), new V()); let near = 1e9, most = 0;
      await run(9, 1 / 30, () => { const d = to().sub(f.pos), l = d.length(); near = Math.min(near, l); most = Math.max(most, f.speed); if (l > 60 && !window.hit) f.vel.copy(d.divideScalar(l)).multiplyScalar(150); else window.hit = true; });
      return [near | 0, most | 0, g.mode, g.deals.fitout.hull, toasts(), f.speed | 0];
    });
    await see('x1-through');
  }
  // Puts the ship next to one that has not agreed to anything, and says no for it.
  const beside = (cls, faction) => go(`beside ${cls}`, async ([cls, faction]) => {
    const g = andromeda, f = g.flight, c = window.prey = await bring(cls, faction); g.combat.hold(c); g.radio.open(c); await run(0.1);
    const ask = [...document.querySelectorAll('.talk button')].findIndex((b) => b.innerText.includes('May I')); if (ask >= 0) { await tap(`Digit${ask + 1}`); }
    const l = lines(); return [c.name, c.hostile, l];
  }, [cls, faction]);
  const barge = () => go('barge', async () => {
    const g = andromeda, f = g.flight, n = [...document.querySelectorAll('.talk button')].findIndex((b) => b.innerText.includes('coming in anyway'));
    if (n >= 0) await tap(`Digit${n + 1}`); else { g.radio.bye(); await tap('KeyQ'); }
    const said = document.querySelector('.hud-bark')?.innerText, t = await until((g) => g.flight.beside, 60); await run(0.5); return [n, said, t, f.gapTo(prey) | 0, prompts(), toasts()];
  });
  if (part('force')) {
    await go('ready', async () => { const g = andromeda; for (const a of ['carbine', 'scatter']) g.armed.kit.give(a); g.deals.p.standing[1] = -60; g.deals.p.standing[0] = -60; });
    await beside('freighter', 1);
    await see('f0-no');
    await barge();
    await see('f1-beside');
    await go('hold', async () => { const g = andromeda; g.input.fake('KeyL', true); await run(0.8); return [g.breach.t, prompts(), document.querySelector('.hud-bark')?.innerText]; });
    await see('f2-throw');
    await go('bite', async () => { const g = andromeda; await run(1.3); return [g.breach.t, g.breach.bitten, prey.hove]; });
    await see('f3-bite');
    await go('in', async () => { const g = andromeda; await run(3); g.input.fake('KeyL', false); const t = await until((g) => g.flight.mode === 'landed', 90); await until((g) => g.boarding.deck?.ready, 30); return [t, g.boarding.forced, g.boarding.guest, toasts(), prompts(), g.deals.p.standing[1]]; });
    await see('f4-alongside');
    await go('door', async () => { const g = andromeda; await tap('KeyE'); await run(1.2); return [g.mode, g.armed.drawn, g.boarding.fight.alarmed, g.boarding.fight.guards.map((x) => `${x.rank} ${x.state}`)]; });
    await see('f5-door');
    await go('won', async () => { const g = andromeda, t = await until((g) => g.boarding.won || g.mode === 'dead', 200, marine); hands(); await run(1); return [t, g.mode, g.boarding.won, g.armed.kit.hull | 0, g.boarding.fight?.guards.map((x) => x.state)]; });
    await go('take', async () => { const g = andromeda; if (!g.boarding.won) return 'lost'; const s = g.boarding.deck.seat; stand(s.pos, s.face); await run(0.5); await tap('KeyE'); await tap('Digit1'); await run(2); return [g.mode, g.flight.mode, g.deals.p.ship, g.breach.contact]; });
    await see('f6-mine');
  }
  if (part('let')) {
    // Letting go half way, and then a ship that is let go again afterwards.
    await go('ready', () => { andromeda.deals.p.standing[0] = -60; });
    await beside('courier', 0);
    await barge();
    await go('half', async () => { const g = andromeda; g.input.fake('KeyL', true); await run(2.2); const a = [g.breach.t, prey.hove]; g.input.fake('KeyL', false); await run(3); return [a, g.breach.contact, prey.hove, g.flight.mode, toasts()]; });
    await go('all the way', async () => { const g = andromeda; g.input.fake('KeyL', true); await run(4.5); g.input.fake('KeyL', false); const t = await until((g) => g.flight.mode === 'landed', 90); const at = g.boarding.ship?.name; await tap('KeyW'); await until((g) => g.flight.mode === 'fly', 40); g.input.fake('KeyW', false); await run(2); return [t, at, g.boarding.deck, prey.held, prey.hove, g.flight.mode]; });
  }
  // From beside a ship to its captain's chair, whatever ship it is: the real keys, with the crew dealt with by the console.
  const take = async (what) => {
    await go(`${what}: grab`, async () => {
      const g = andromeda, c = window.prey, f = g.flight, p0 = [c.kind, c.cls, c.snug, c.boardable]; g.radio.bye(); if (f.tail) f.tail = null; g.goBeside(c);
      const by = await until((g) => g.flight.beside, 60), gap = f.gapTo(c) | 0, p = prompts(); let t = 0, back = 0;
      g.input.fake('KeyL', true); while (!g.boarding.deck && t < 40) { await run(0.25); t += 0.25; if (!g.breach.contact && !g.boarding.deck) { back++; g.input.fake('KeyL', false); await run(0.1); if (!g.flight.tail) g.goBeside(c); await until((g) => g.flight.beside, 10); g.input.fake('KeyL', true); } }
      g.input.fake('KeyL', false); const l = await until((g) => g.flight.mode === 'landed', 90); return [p0, by, gap, p, `held ${t}`, back, l, toasts().slice(-2)];
    });
    await see(`${what}-beside`);
    await go(`${what}: in`, async () => { const g = andromeda; await until((g) => g.boarding.deck?.ready, 30); await tap('KeyE'); await run(1); return [g.mode, g.boarding.fight?.guards.length]; });
    await type('kill'); await close();
    await go(`${what}: chair`, async () => { const g = andromeda; if (!g.boarding.deck) return 'never got in'; await run(1); const s = g.boarding.deck.seat; stand(s.pos, s.face); await run(0.5); const p = prompts(); for (let i = 0; i < 4 && !g.talk.isOpen; i++) await tap('KeyE'); const l = lines(); await tap('Digit1'); await run(2); const a = [p, l[1], g.mode, g.deals.p.ship, g.flight.mode]; g.flight.throttle = 1; const at = g.flight.pos.clone(); await run(3); g.flight.throttle = 0; return [...a, `moved ${at.distanceTo(g.flight.pos) | 0}`, g.flight.speed | 0]; });
    await see(`${what}-mine`);
  };
  if (part('any')) {
    await type('god on'); await close();
    const one = args.filter((x) => ['shuttle', 'courier', 'interceptor', 'gunship', 'freighter', 'hauler', 'barge', 'capital'].includes(x));
    for (const cls of one.length ? one : ['interceptor', 'capital', 'barge', 'interceptor', 'shuttle']) { await go(`bring ${cls}`, async (cls) => { window.prey = await bring(cls, 1, cls === 'capital' ? 2500 : 900); if (prey.fight) prey.fight.bored = -999; return prey.name; }, cls); await take(cls); }
  }
  // One on its way up from a world, with the ground turning underneath.
  if (part('low')) {
    await type('god on'); await close();
    await go('low', async () => { const g = andromeda, f = g.flight, b = g.world.planets.find((p) => p.terrain && !p.giant), n = new V(0.3, 0.2, 0.9).normalize(); f.berth = null; f.mode = 'fly'; f.pos.copy(b.pos).addScaledVector(n, b.def.radius + 9000); f.quat.setFromUnitVectors(new V(0, 1, 0), n); f.vel.set(0, 0, 0); await run(1.5); window.prey = await bring('freighter', 1, 900); if (prey.fight) prey.fight.bored = -999; return [prey.name, !!prey.body, f.clear | 0]; });
    await take('low');
  }
  // Asked in for tea, and sitting in the wrong chair.
  if (part('guest')) {
    await go('guest', async () => { const g = andromeda, c = window.prey = await bring('freighter', 1); if (c.fight) c.fight.bored = -999; g.locals.traffic.heave(c.id, true); g.boarding.expect(c, true); const how = await board(c); await tap('KeyE'); await run(1); const s = g.boarding.deck.seat; stand(s.pos, s.face); await run(0.4); const p = prompts(), was = g.boarding.guest; await tap('KeyE'); const l = lines(); await tap('Digit1'); await run(0.5); return [how, was, p, l, g.boarding.guest, g.boarding.fight.guards.length, g.armed.drawn]; });
  }
  if (part('docks')) {
    await type('god on'); await close();
    for (const job of ['moored', 'parked']) {
      await go(`find ${job}`, async (job) => {
        const g = andromeda, f = g.flight, t = g.locals.traffic; let c = null;
        for (const s of g.locals.stations) { f.berth = null; f.mode = 'fly'; f.auto = false; f.vel.set(0, 0, 0); f.pos.copy(s.toWorld(s.approach.clone().setLength(s.radius + 900), new V())); await until(() => t.ships.some((q) => q.job === job && q.station === s), 40); c = t.ships.find((q) => q.job === job && q.station === s); if (c) break; }
        window.prey = c; if (!c) return 'none'; const st = c.station, l = st.toLocal(c.p, new V());
        // From off the front door, or off the outside of the arm.
        f.pos.copy(st.toWorld(job === 'parked' ? l.clone().add(new V(0, 14, 420)) : l.clone().addScaledVector(l.clone().normalize(), 500), new V())); await run(0.5);
        return [c.name, st.def.name, c.snug, l.toArray().map(Math.round)];
      }, job);
      await see(`${job}-there`);
      // The guns first: it should notice.
      await go(`${job}: shot at`, async () => { const g = andromeda, c = prey, was = c.shield + c.hull; g.locals.traffic.war.hurt(c.id, 25, 'player', c.pos.clone()); await run(0.5); const a = [was - c.shield - c.hull, c.hostile, !!c.tow]; g.locals.traffic.calm(); return a; });
      await take(job);
    }
  }
  if (part('hostile')) {
    await type('god on');
    await close();
    await go('gunship', async () => { const g = andromeda, f = g.flight, at = new V(0, 0, -2500).applyQuaternion(f.quat).add(f.pos); window.prey = g.locals.traffic.raise({ faction: 100, classes: ['gunship'], at, from: 'here', against: 'player' })[0]; await run(3); g.combat.hold(prey); return [prey.hostile, prey.boardable]; });
    await go('over', async () => { const g = andromeda; g.goBeside(prey); const t = await until((g) => g.flight.beside, 60); return [t, g.flight.gapTo(prey) | 0, prompts()]; });
    await go('grab', async () => { const g = andromeda; let t = 0; while (!g.boarding.deck && t < 60) { g.combat.hold(prey); if (!g.breach.contact) { g.input.fake('KeyL', false); await run(0.1); } g.input.fake('KeyL', true); await run(0.5); t += 0.6; } g.input.fake('KeyL', false); const l = await until((g) => g.flight.mode === 'landed', 90); return [t, l, g.boarding.forced, g.mode, prey.hostile, toasts()]; });
    await go('door', async () => { const g = andromeda; await until((g) => g.boarding.deck?.ready, 30); await tap('KeyE'); await run(1); return [g.mode, g.boarding.fight.alarmed]; });
    await type('kill');
    await close();
    await go('done', async () => { const g = andromeda; await run(1); return [g.boarding.won, g.boarding.fight.guards.map((x) => x.state)]; });
    await see('h1-done');
  }
};
