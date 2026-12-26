// Picks ships out, hails them, flies over to them, then jumps at every ceiling, with no human.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/beside.mjs [part ...]   Parts: pick fly real roof decks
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
      c.fight = null; c.job = 'leave'; c.age = 0; // A passer-by, not somebody looking for trouble.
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
  const face = () => page.evaluate(() => { window.face = async (c) => { const g = andromeda, f = g.flight, M = g.world.camera.matrix.constructor; f.quat.setFromRotationMatrix(new M().lookAt(f.pos, c.pos, new V(0, 1, 0))); g.chase.quat.copy(f.quat); await run(0.1); }; window.marks = () => [...document.querySelectorAll('.mark')].filter((e) => /pick|call|ship|foe/.test(e.className)).map((e) => `${e.className}: ${e.innerText.replace(/\n/g, ', ')}`); window.panel = () => { const e = document.querySelector('.hud-foe.on'); return e && e.innerText.replace(/\n/g, ', '); }; });
  await face();
  // The story can ring some other time.
  await page.evaluate(() => { andromeda.saga.update = () => {}; });
  if (part('pick')) {
    await go('two ships', async () => { const g = andromeda, a = window.one = await bring('freighter', 1, 900); window.two = await bring('courier', 2, 2600); two.pos; await face(one); await run(0.3); return [a.name, two.name, marks(), prompts(), document.querySelector('.hud-hint').innerText]; });
    await see('a0-glance');
    await go('hail', async () => { await tap('KeyG'); await run(0.2); return [lines(), marks(), panel()]; });
    await see('a1-talking');
    await go('turned away', async () => { const g = andromeda, f = g.flight; f.quat.multiply(new f.quat.constructor().setFromAxisAngle(new V(0, 1, 0), 2)); g.chase.quat.copy(f.quat); await run(0.3); return marks(); });
    await see('a2-turned-away');
    await go('bye, next', async () => { await tap('KeyG'); await face(one); await run(0.2); const a = [marks(), prompts()]; await tap('KeyT'); await run(0.2); return [a, marks(), panel()]; });
    await see('a3-picked');
  }
  if (part('fly')) {
    await go('cross', async () => {
      const g = andromeda, f = g.flight, out = [];
      for (const cls of ['courier', 'freighter', 'barge', 'capital']) {
        const c = await bring(cls, 1, 14000); await face(c); g.combat.hold(c); f.throttle = 1; f.vel.set(0, 0, -6000).applyQuaternion(f.quat); await tap('KeyQ');
        let least = 1e9; const t = await until(() => f.beside, 90, () => { least = Math.min(least, f.gapTo(c)); });
        if (cls === 'freighter') window.shotAt = c;
        await run(6); out.push([cls, c.name, 'secs', t, 'least', least | 0, 'gap', f.gapTo(c) | 0, 'their speed', c.vel.length() | 0, 'reached', f.beside, 'drifting', f.vel.distanceTo(f.drift).toFixed(1), panel(), toasts().slice(-1)]);
        await tap('KeyQ'); await run(4); out.at(-1).push('let go', f.gapTo(c) | 0);
      }
      return out;
    });
    await see('b0-beside');
    await go('by hand', async () => { const g = andromeda, f = g.flight, c = await bring('hauler', 1, 14000); await face(c); g.combat.hold(c); f.vel.set(0, 0, -6000).applyQuaternion(f.quat); g.input.fake('KeyW', true); let least = 1e9; await run(20, 1 / 30, () => { least = Math.min(least, f.gapTo(c)); }); g.input.fake('KeyW', false); await run(0.2); return [f.gapTo(c) | 0, least | 0, panel(), marks()]; });
    await see('b1-by-hand');
    await go('invited', async () => { const g = andromeda; for (let i = 0; i < 7; i++) g.deals.p.standing[i] = 60; const c = await bring('freighter', 1, 6000); await face(c); await tap('KeyG'); await tap('Digit2'); const l = lines(); await tap('Digit1'); await run(0.3); const m = [marks(), prompts()]; const t = await until((g) => g.flight.beside, 90); await run(1); const p = prompts(); await tap('KeyL'); return [c.name, l, m, t, p, await until((g) => g.flight.mode === 'landed', 90)]; });
    await see('b2-alongside');
  }
  // Whoever happens to be about, going about their business.
  if (part('real')) {
    await go('passers by', async () => {
      const g = andromeda, f = g.flight, out = []; await run(20);
      const list = g.locals.traffic.contacts.filter((c) => !c.hostile && c.role !== 'station').sort((a, b) => a.pos.distanceTo(f.pos) - b.pos.distanceTo(f.pos)).filter((c, i, l) => l.findIndex((q) => q.job === c.job) === i).slice(0, 6);
      for (const c of list) {
        if (!g.locals.traffic.contacts.includes(c)) { out.push([c.name, c.job, 'left first']); continue; }
        const was = [c.kind, c.job, c.vel.length() | 0, f.pos.distanceTo(c.pos) | 0]; g.goBeside(c); const t = await until(() => f.beside || !f.tail, 90); const near = f.tail && f.gapTo(c) | 0; await run(30);
        out.push([...was, 'secs', t, 'gap', near, 'half a minute on', f.tail ? f.gapTo(c) | 0 : 'gone', c.vel.length() | 0, c.job]); f.tail = null; await run(1);
      }
      return out;
    });
    await see('n0-passer-by');
  }
  // Somebody with their thumb on the space bar.
  await page.evaluate(() => { window.rampage = async (secs = 40) => {
    const g = andromeda, w = g.walker, o = w.on; let high = 0, bad = null, turn = 0, moved = 0, was = w.pos.clone();
    g.input.fake('Space', true); g.input.fake('KeyW', true);
    await run(secs, 1 / 30, () => { if (Math.random() < 0.03) turn = (Math.random() - 0.5) * 0.2; if (Math.random() < 0.1) g.input.fake('Space', Math.random() < 0.8); w.jolt(0, turn); moved += was.distanceTo(w.pos); was.copy(w.pos); const f = o.floor(w.pos); high = Math.max(high, w.pos.y - f); if (w.pos.y + 1.7 > o.ceiling(w.pos) || !isFinite(f)) bad ??= [w.pos.toArray().map((x) => +x.toFixed(1)), f, o.ceiling(w.pos)]; });
    g.input.fake('Space', false); g.input.fake('KeyW', false);
    return { bad, high: high.toFixed(1), moved: moved | 0, mode: g.mode };
  }; });
  if (part('roof')) {
    await go('jump', async () => { const g = andromeda; for (let i = 0; i < 7; i++) g.deals.p.standing[i] = 60; const c = await bring('freighter', 1, 900); g.locals.traffic.heave(c.id, true); g.boarding.expect(c, true); await run(4); const d = await board(c); await tap('KeyE'); await run(1); g.save.third = g.walker.third = true; g.input.fake('Space', true); let top = 0; await run(4, 1 / 30, () => { top = Math.max(top, g.walker.pos.y); }); const deck = g.boarding.deck; return [d, top, deck.ceiling(...g.walker.pos.toArray()), deck.whereIs(g.walker.pos)]; });
    await see('r0-jumping');
    await go('rampage', async () => { const g = andromeda; g.input.fake('Space', false); const r = await rampage(60); return [r, g.boarding.deck.whereIs(g.walker.pos)]; });
    await see('r1-after');
    await go('thrown on the roof', async () => { const g = andromeda; g.walker.pos.y += 40; await run(2); return [g.boarding.deck.whereIs(g.walker.pos), g.walker.grounded]; });
    await go('home again', async () => { const g = andromeda, d = g.boarding.deck; stand(d.airlock.pos, d.airlock.face); await run(0.3); const p = prompts(); await tap('KeyE'); return [p, g.mode]; });
  }
  if (part('decks')) {
    await go('station', async () => { const g = andromeda; g.flight.berthAt(g.locals.stations[0]); g.moor(); await run(1); await tap('KeyE'); await until((g) => g.locals.stations[0].posts.length > 0, 20); return rampage(60); });
    await go('own ship', async () => { const g = andromeda; g.walker.enter(g.flight.pos.clone(), new V(1, 0, 0)); await run(0.3); await tap('KeyE'); await tap('KeyK'); await run(1); return [g.cabin.inside, await rampage(40)]; });
    await see('d0-home');
    await go('flagship', async () => { const g = andromeda; await tap('KeyK'); if (g.mode === 'foot') { stand(g.cabin.home.seat.pos, g.cabin.home.seat.face); await run(0.2); await tap('KeyE'); } g.flight.berthAt(g.locals.stations[0]); g.moor(); g.deals.p.credits = 2e6; g.deals.buyShip('sovereign', 'Patience'); g.flight.berthAt(g.command.ship); g.moor(); await run(1); await tap('KeyE'); await until((g) => g.command.ship.complete, 40); const out = [[g.mode, await rampage(40)]]; for (const s of g.command.ship.lifts?.flatMap?.((l) => l) ?? []) if (s.pos && s.zone) { stand(s.pos, s.face); await run(0.3); out.push([s.zone, await rampage(25)]); } return out; });
    await see('d1-flagship');
  }
};
