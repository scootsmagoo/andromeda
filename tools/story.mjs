// Plays the crew, the ship's insides and the whole story with no human.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/story.mjs [part ...]   Parts: home crew party company call stone wren lair engine bell end-amend end-silence end-keep journal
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
    window.run = async (secs, dt = 1 / 30, each) => { w.draw = () => {}; let n = 0; for (let t = 0; t < secs; t += dt) { each?.(g); g.step(dt); if (++n % 20 === 0 || w.pool.pending > 20 || g.locals.city?.busy) await new Promise((r) => setTimeout(r, 1)); } };
    window.see = async () => { document.querySelectorAll('.hud-banner.on').forEach((e) => e.classList.remove('on')); w.draw = () => {}; for (let i = 0; i < 700; i++) { g.step(1e-4); await new Promise((r) => setTimeout(r, 4)); if (!w.pool.pending && !g.locals.city?.busy && i > 60 && (!g.boarding.deck || g.boarding.deck.ready) && (!g.cabin.home || g.cabin.home.ready) && (!g.saga.vault || g.saga.vault.deck.ready !== false)) break; } w.draw = draw; g.fade = 1; g.step(1e-4); w.renderer.getContext().finish(); return { mode: g.mode, fly: g.flight.mode, tris: w.renderer.info.render.triangles, calls: w.renderer.info.render.calls }; };
    window.until = async (cond, max = 160, each) => { let t = 0; while (!cond(g) && t < max) { await window.run(0.5, 1 / 30, each); t += 0.5; } return cond(g) ? t : `gave up after ${t}`; };
    window.tap = async (c) => { g.input.fake(c, true); await window.run(0.04); g.input.fake(c, false); };
    window.V = g.flight.pos.constructor;
    window.lines = () => (g.talk.isOpen ? [document.querySelector('.talk b')?.textContent, document.querySelector('.talk-line')?.textContent, ...[...document.querySelectorAll('.talk button')].map((b) => b.innerText.replace(/\n/g, ' '))] : 'nobody talking');
    window.prompts = () => [...document.querySelectorAll('.hud-prompt span')].map((e) => e.textContent);
    window.toasts = () => [...document.querySelectorAll('.hud-toast')].map((e) => e.textContent);
    window.goalNow = () => [...document.querySelectorAll('.hud-goal > *')].map((e) => e.textContent);
    window.reading = () => document.querySelector('.hud-read.on')?.textContent ?? null;
    window.stand = (pos, face) => { const o = g.walker.on; g.walker.enter(pos.clone().applyQuaternion(o.quat).add(o.pos), face.clone().applyQuaternion(o.quat)); if (o.station) g.walker.pos.copy(pos); };
    // Keeps picking the first thing there is to say until there is nothing more. Returns what was said.
    window.converse = async (max = 14) => { const said = []; for (let i = 0; i < max && g.talk.isOpen; i++) { said.push(document.querySelector('.talk-line').textContent); await tap('Digit1'); } return said; };
    window.toGuest = async (id) => { const q = g.locals.people.waiting(g.focus()).find((x) => x.guest.id === id); if (!q) return 'not here'; const o = g.walker.on, at = o.toLocal(q.pos, new V()), c = g.locals.people.clerks.find((k) => k.guest?.id === id); stand(c.post.pos.clone().addScaledVector(c.post.face, 1.5), c.post.face.clone().negate()); await run(0.6); return at.toArray().map((n) => +n.toFixed(1)); };
    window.dockAt = async (s) => { const f = g.flight; g.saga.told = null; if (g.walker) g.board(); f.berthAt(s); f.onEvent('docked'); await run(0.5); await tap('KeyE'); await until((g) => s.posts?.length > 0 && !!g.locals.people, 30); await run(0.8); };
    window.warp = async (star) => { g.beginWarp(star); return until((g) => g.mode === 'ship', 60); };
    window.open = () => { const f = g.flight; g.trouble.rest(); f.auto = false; f.throttle = 0; f.vel.set(0, 0, 0); };
  });
  await page.evaluate(marine);
  const see = async (name) => { console.log(name, JSON.stringify(await page.evaluate(() => see()))); await shot(name); };
  const go = async (label, fn, arg) => console.log(label, JSON.stringify(await page.evaluate(fn, arg)));
  await page.evaluate(() => run(1));
  await page.click('#launch');
  await page.evaluate(() => run(1));

  if (part('home')) {
    await go('get up', async () => { open(); await run(0.3); const a = prompts(); await tap('KeyK'); await until((g) => g.cabin.home.ready, 60); await run(1); return [a, andromeda.mode, prompts(), document.querySelector('.hud-hint').textContent, document.querySelector('.hud-place')?.textContent]; });
    await see('h0-seat');
    await go('hire three', async () => { const g = andromeda; g.save.purse.hands = ['bran', 'juniper', 'quill'].map((id) => ({ id, since: 0, past: 0, spoke: -999, party: id !== 'quill' })); g.muster(); await run(1.5); return g.cabin.mates.heads().map((h) => h.name); });
    await go('talk', async () => { const g = andromeda, m = g.cabin.mates.where('bran'); stand(m.pos.clone().addScaledVector(m.face, 1.4), m.face.clone().negate()); await run(0.5); const p = prompts(); await tap('KeyE'); return [p, lines()]; });
    await see('h1-engineer');
    await go('story', async () => { await tap('Digit1'); const a = lines(); await tap('Digit2'); const b = lines()[1]; andromeda.hush(); return [a, b]; });
    for (const id of ['juniper', 'quill']) {
      await go(id, async (id) => { const g = andromeda, m = g.cabin.mates.where(id), at = m.pos.clone().addScaledVector(m.face, 2.2), o = g.walker.on; o.collide(at, 0.4); stand(at, m.pos.clone().sub(at).setY(0).normalize()); await run(0.5); return [prompts(), g.cabin.home.posts.map((p) => p.kind)]; }, id);
      await see(`h2-${id}`);
    }
    await go('autopilot from aft', async () => { const g = andromeda; await tap('KeyN'); const s = g.locals.stations[0]; g.desk.on.go(s.def.id, 'warp'); await run(3); const a = [g.mode, g.flight.auto, g.flight.mode, document.querySelector('.hud-place').textContent]; const t = await until((g) => g.flight.mode === 'landed', 240); return [a, t, g.deals.port?.name, g.cabin.inside]; });
    await see('h3-docked');
    await go('out by the lock', async () => { const g = andromeda; if (g.mode === 'ship') { await tap('KeyK'); await run(0.5); } const h = g.cabin.home; stand(h.airlock.pos, h.airlock.face); await run(0.3); const p = prompts(); await tap('KeyE'); await run(2); return [p, g.mode, g.walker.on.station.def.name, g.cabin.mates?.heads().map((m) => m.name)]; });
    await see('h4-hall');
    await go('land and go in', async () => { const g = andromeda; g.board(); const b = g.world.planets.find((p) => p.terrain && !p.giant && p.def.flora) ?? g.world.planets.find((p) => !p.giant); g.flight.berth = null; g.flight.parkNear(b, new V(0.3, 0.2, 0.9).normalize().multiplyScalar(b.def.radius)); const t = await until((g) => g.flight.mode === 'landed', 60); await tap('KeyE'); await run(2); return [t, g.mode, prompts(), b.def.name]; });
    await see('h5-ground');
    await go('in through the lock', async () => { const g = andromeda; await tap('KeyK'); await until((g) => g.cabin.home.ready, 30); await run(1); return [g.mode, g.cabin.inside, prompts()]; });
    await see('h6-landed-inside');
    await go('lowest room', async () => { const g = andromeda, r = [...g.cabin.home.nodes].sort((a, b) => a.pos.y - b.pos.y)[0]; stand(r.pos, new V(0, 0, 1)); await run(0.6); return r.pos.toArray(); });
    await see('h7-lowest');
  }
  if (part('crew')) {
    await go('who is about', async () => { const g = andromeda; const out = []; g.save.purse.credits = 60000; for (const s of g.locals.stations) { g.flight.berthAt(s); g.moor(); out.push([s.def.name, g.hands.seekers().map((q) => `${q.name}, ${q.note}`)]); } return out; });
    await go('dock', async () => { const g = andromeda; for (let k = 0; k < 40; k++) { for (const s of g.locals.stations) { g.flight.berthAt(s); g.moor(); if (g.hands.seekers().length) { await dockAt(s); return [k, s.def.name, g.locals.people.waiting(g.focus()).map((q) => q.guest.name)]; } } g.save.purse.clock += 600; } return 'nobody ever'; });
    await go('walk over', async () => { const g = andromeda, id = g.locals.people.waiting(g.focus())[0].guest.id; const at = await toGuest(id); return [at, prompts()]; });
    await see('c0-recruit');
    await go('interview', async () => { await tap('KeyE'); const a = lines(); await tap('Digit1'); return [a, lines()]; });
    await see('c1-terms');
    await go('hire', async () => { const g = andromeda; await tap('Digit1'); await run(2); return [g.save.purse.hands, toasts(), g.locals.people.waiting(g.focus()).map((q) => q.guest.name), g.cabin.mates?.heads().map((m) => m.name)]; });
    await go('stroll', async () => { const g = andromeda; await run(5, 1 / 30, (g) => g.input.fake('KeyW', true)); g.input.fake('KeyW', false); g.input.fake('KeyS', false); await run(1); return g.cabin.mates.heads().map((m) => +m.pos.distanceTo(g.focus()).toFixed(1)); });
    await see('c2-follow');
  }
  // Somebody at the player's elbow must never take E away from the world. T is theirs.
  if (part('company')) {
    await page.evaluate(() => {
      const g = andromeda;
      window.elbow = () => { const s = g.cabin.mates.walk.souls.find((q) => q.live && !g.cabin.mates.hidden.has(q.id)); s?.pos.copy(g.walker.pos).add(new V(0.7, 0, 0).applyQuaternion(g.walker.on.body ? g.flight.quat : new g.flight.quat.constructor())); return !!s; };
      window.press = async (c) => { const there = elbow(); await run(0.04); const p = prompts(); elbow(); await tap(c); const l = lines(), out = [there, p, c, g.mode, !!g.cars.at, Array.isArray(l) ? l[0] : l]; g.hush(); await run(0.1); return out; };
      g.save.purse.hands = ['tamsin'].map((id) => ({ id, since: 0, past: 0, spoke: -999, party: true }));
    });
    await go('at the seat', async () => { const g = andromeda; if (g.walker) g.board(); open(); await run(0.3); await tap('KeyK'); await until((g) => g.cabin.home.ready, 60); await run(1); const h = g.cabin.home, sit = () => stand(h.seat.pos.clone(), new V(0, 0, -1)); sit(); return [await press('KeyT'), await press('KeyE')]; });
    await go('on a station', async () => {
      const g = andromeda; await dockAt(g.locals.stations.find((s) => s.def.posts !== 0)); await until((g) => g.cabin.mates?.heads().length > 0, 20); const out = [];
      const o = g.walker.on, q = o.station.posts[0]; stand(q.front, q.face.clone().negate()); await run(0.7); await until((g) => g.cabin.mates?.heads().length > 0, 10);
      out.push(await press('KeyE')); stand(q.front, q.face.clone().negate()); await run(0.3); out.push(await press('KeyT'));
      // Nothing about but her. Somewhere along the hall.
      const w = o.station.walks.map((k) => k.pos.clone()).find((p) => !g.locals.people.nearest(o.station.toWorld(p, new V()), 6) && g.doorway(o.station.toWorld(p, new V())) > 12); if (w) { stand(w, new V(0, 0, 1)); await run(0.3); out.push(await press('KeyE')); }
      return out;
    });
    await go('at the ship', async () => { const g = andromeda; g.board(); await run(0.5); await tap('KeyE'); await until((g) => g.cabin.mates?.heads().length > 0, 20); await run(0.5); return [await press('KeyT'), await press('KeyE')]; });
    await go('by a car', async () => {
      const g = andromeda; if (g.walker) g.board(); const b = g.world.planets.find((p) => p.terrain && !p.giant); g.flight.berth = null; g.flight.parkNear(b, new V(0.3, 0.2, 0.9).normalize()); g.flight.mode = 'landed'; await run(1); await tap('KeyE'); await until((g) => g.cabin.mates?.heads().length > 0, 20);
      // Any car will do, as what matters is who gets the key.
      const near = g.cars.near, get = g.getIn; let got = 0; g.mateHere = () => ({ id: 'tamsin' }); g.cars.near = () => ({ name: 'little red car', moving: false }); g.getIn = () => { got++; };
      const out = await press('KeyE'); g.cars.near = near; g.getIn = get; delete g.mateHere; return [g.mode, !!g.walker?.on.body, out, got];
    });
  }
  if (part('party')) {
    await go('board with two', async () => {
      const g = andromeda, f = g.flight; g.save.purse.hands = ['door', 'tamsin'].map((id) => ({ id, since: 0, past: 0, spoke: -999, party: true })); if (g.walker) g.board(); f.berth = null; f.mode = 'fly'; open(); await run(0.5);
      const at = new V(0, 0, -700).applyQuaternion(f.quat).add(f.pos), c = g.locals.traffic.raise({ faction: 100, classes: ['gunship'], at, from: 'here', against: null })[0]; await run(1); c.adrift = true; c.hull = c.hullMax * 0.2;
      f.pos.copy(c.pos).add(new V(-c.radius - 120, 30, 60)); f.vel.set(0, 0, 0); await run(0.2); const p = prompts(); await tap('KeyL'); const t = await until((g) => g.flight.mode === 'landed', 90); await until((g) => g.boarding.deck?.ready, 30); await tap('KeyE'); await run(1.5);
      return [p, t, g.mode, g.boarding.fight?.allies.map((a) => [a.name, a.state]), g.cabin.mates && [...g.cabin.mates.hidden]];
    });
    await see('p0-aboard');
    await go('they do it', async () => { const g = andromeda, t = await until((g) => g.boarding.won || g.mode !== 'foot', 150, (g) => { g.armed.kit.heal(); marine(g); }); for (const k of ['Mouse0', 'KeyW']) g.input.fake(k, false); return [t, g.boarding.won, g.boarding.fight.allies.map((a) => [a.name, a.state]), toasts()]; });
    await go('leave and return', async () => { const g = andromeda; g.board(); await run(1); await tap('KeyE'); await run(1); return [g.mode, [...g.cabin.mates.hidden], g.cabin.mates.heads().length]; });
  }
  if (part('call')) {
    await go('call', async () => { open(); const g = andromeda; g.save.purse.clock = 80; const t = await until((g) => g.talk.isOpen, 30); return [t, lines()]; });
    await see('s0-call');
    await go('answer', async () => { const a = await converse(); await run(0.7); return [a, andromeda.saga.s.ch, goalNow()]; });
    await go('journal', async () => { await tap('KeyO'); return [document.querySelector('.desk-body').innerText]; });
    await page.evaluate(() => see()).catch(() => {});
    await shot('s1-journal');
    await page.evaluate(() => andromeda.closeDesk());
  }
  const at = (ch, extra = {}) => page.evaluate(([ch, extra]) => { const g = andromeda; Object.assign(g.saga.s, { ch, got: false }, extra); g.save.purse.clock = Math.max(g.save.purse.clock, 500); }, [ch, extra]);
  if (part('stone')) {
    if (!part('call')) await at(1);
    await go('read one', async () => { const g = andromeda; open(); const goal = goalNow(), b = g.world.planets.find((p) => p.def.type === 'terran') ?? g.world.planets.find((p) => !p.giant); g.flight.parkNear(b, new V(0.3, 0.2, 0.9).normalize().multiplyScalar(b.def.radius)); await until((g) => g.flight.mode === 'landed', 60); await tap('KeyE'); await run(2); const s = g.near.stones.nearest(g.focus()); const l = b.toLocal(s.pos, new V()); g.walker.pos.copy(l).addScaledVector(new V(0, 1, 0).cross(l).normalize(), 14); await run(1); const p = prompts(); await tap('KeyE'); await run(0.2); return [goal, p, reading()]; });
    await see('s2-stone');
    await go('and then', async () => { const g = andromeda; await run(10); return [g.saga.s, goalNow(), toasts()]; });
  }
  if (part('wren')) {
    if (!part('stone')) { await at(1, { got: true }); await go('meet where', async () => { const g = andromeda; g.saga.meetWren(); g.saga.next(2); await run(1); return [g.saga.s, goalNow()]; }); }
    await go('course', async () => { const g = andromeda, s = g.saga.s, star = g.saga.goal().star; if (g.walker) g.board(); if (star.seed !== g.world.sys.star.seed) await warp(star); const d = g.locals.stations.find((q) => q.def.id === s.key); await dockAt(d); return [d?.def.name, g.locals.people.waiting(g.focus()).map((q) => `${q.guest.name}: ${q.guest.note}`)]; });
    await go('to them', async () => [await toGuest('saga'), prompts()]);
    await see('s3-wren');
    await go('meeting', async () => { await tap('KeyE'); const a = await converse(); await run(1); return [a, andromeda.saga.s, goalNow(), andromeda.saga.mark?.name]; });
    await go('again', async () => { await tap('KeyE'); const l = lines(); andromeda.hush(); return l; });
  }
  if (part('lair')) {
    if (!part('wren')) await go('set', async () => { const g = andromeda; g.saga.s.ch = 1; g.saga.meetWren(); g.saga.next(3); g.saga.settle(); await run(0.5); return [g.saga.s, goalNow(), g.world.sys.star.name]; });
    await go('fly there', async () => { const g = andromeda; if (g.walker) g.board(); const f = g.flight; f.berth = null; f.mode = 'fly'; const m = g.saga.mark; f.pos.copy(m.pos).add(new V(3000, 500, 20000)); f.vel.set(0, 0, 0); f.throttle = 0; await run(2); const c = g.locals.traffic.contacts.find((q) => q.id === g.saga.lead); return [g.places().filter((p) => p.trouble).map((p) => p.name), c && [c.name, c.title, c.cls, c.hostile, Math.round(c.pos.distanceTo(f.pos))]]; });
    await go('stop them', async () => { const g = andromeda, f = g.flight, c = g.locals.traffic.contacts.find((q) => q.id === g.saga.lead); c.adrift = true; c.shield = 0; c.hull = c.hullMax * 0.2; f.pos.copy(c.pos).add(new V(-c.radius - 120, 30, 60)); f.vel.set(0, 0, 0); await run(0.2); const p = prompts(); await tap('KeyL'); const t = await until((g) => g.flight.mode === 'landed', 90); await until((g) => g.boarding.deck?.ready, 30); await tap('KeyE'); await run(1); g.boarding.fight.yieldAll(); await run(1); const k = g.boarding.deck.crates[0]; stand(k.pos.clone().addScaledVector(k.face ?? new V(0, 0, 1), 1), new V(0, 0, -1)); await run(0.2); const q = prompts(); g.boarding.open(0); await run(0.6); return [p, t, q, g.saga.s, toasts(), goalNow()]; });
    await go('report to Wren', async () => { const g = andromeda, s = g.saga.s; g.board(); g.boarding.end(); g.flight.berth = null; const d = g.locals.stations.find((q) => q.def.id === s.key); await dockAt(d); await toGuest('saga'); await tap('KeyE'); const a = await converse(); await run(0.6); return [a, g.saga.s.ch, goalNow()]; });
  }
  const toEngine = () => go('to an Engine', async () => { const g = andromeda; if (g.walker) g.board(); g.flight.berth = null; g.flight.mode = 'fly'; await run(1); const star = g.saga.goal().star; if (!g.doom.here) await warp(star); await run(1); const b = g.doom.here.body, f = g.flight; open(); f.pos.copy(b.pos).add(b.planet.sunDir.clone().multiplyScalar(b.radius + 30e3)); await run(9); return [star.name, g.doom.here.engine.name, prompts(), goalNow(), document.querySelector('.hud-hint').textContent]; });
  if (part('engine')) {
    if (!part('lair')) await at(4);
    await toEngine();
    await go('listen', async () => { await tap('KeyF'); const l = lines(); return l; });
    await see('s4-listen');
    await go('hear it out', async () => { const a = await converse(); const g = andromeda, t = await until((g) => g.talk.isOpen, 20), b = await converse(); await run(1); return [a, t, b, g.saga.s, goalNow(), g.doom.held]; });
  }
  if (part('bell')) {
    if (!part('engine')) await go('set', async () => { const g = andromeda; g.saga.heard(); g.saga.call = null; g.saga.s.got = false; await run(1); return [g.saga.s, goalNow()]; });
    await go('course', async () => { const g = andromeda, s = g.saga.s; if (g.walker) g.board(); await warp(g.saga.goal().star); const d = g.locals.stations.find((q) => q.def.id === s.key); await dockAt(d); return [d.def.name, await toGuest('saga'), prompts()]; });
    await see('s5-bell');
    await go('cousins', async () => { await tap('KeyE'); const a = await converse(); await run(1); return [a, andromeda.saga.s.ch, goalNow()]; });
  }
  for (const end of ['amend', 'silence', 'keep']) {
    if (!part(`end-${end}`)) continue;
    await at(6, { ending: null, over: false, read: [] });
    await page.evaluate(() => { const g = andromeda; g.save.purse.stopped = {}; g.save.purse.hands = [{ id: 'mabry', since: 0, past: 0, spoke: -999, party: true }]; });
    await toEngine();
    await go('hail', async () => { const g = andromeda; await tap('KeyG'); const a = await converse(); await run(1); return [a, !!g.saga.vault, prompts(), goalNow()]; });
    await go('dock', async () => { const g = andromeda; await tap('KeyL'); await run(3); return [g.flight.mode, g.flight.pos.distanceTo(g.saga.vault.deck.pos)]; });
    await see(`e-${end}-0-door`);
    await go('docked', async () => { const g = andromeda, t = await until((g) => g.flight.mode === 'landed', 60); return [t, prompts()]; });
    await see(`e-${end}-1-docked`);
    await go('go in', async () => { const g = andromeda; await tap('KeyE'); await run(3); return [g.mode, g.walker?.on.station.def.name, prompts(), document.querySelector('.hud-place').textContent, g.world.indoors, g.cabin.mates?.heads().length]; });
    await see(`e-${end}-2-lock`);
    await go('read all', async () => { const g = andromeda, d = g.saga.vault.deck, out = []; for (const l of d.leaves) { stand(l.pos.clone(), l.face?.clone().negate() ?? new V(0, 0, -1)); await run(1); await tap('KeyE'); out.push([prompts(), reading()?.slice(0, 60)]); } return [out, g.saga.s.read]; });
    await see(`e-${end}-3-slab`);
    await go('lectern', async () => { const g = andromeda, d = g.saga.vault.deck; stand(d.lectern.pos.clone().add(new V(0, 0, 1.2)), new V(0, 0, -1)); await run(4); const p = prompts(); await tap('KeyE'); return [p, lines()]; });
    await see(`e-${end}-4-lectern`);
    await go('choose', async (end) => {
      const g = andromeda, said = [], seen = new Set();
      // Ask everything, then find the line that does it.
      for (let i = 0; i < 20 && g.talk.isOpen; i++) { said.push(document.querySelector('.talk-line').textContent.slice(0, 80)); const o = g.talk.view.options.map((q) => q.label), want = { amend: /amend|add|write/i, silence: /stop|silen|quiet|rest/i, keep: /not sure\. Give/i }[end]; let k = o.findIndex((l) => want.test(l) && !seen.has(l)); if (k < 0) k = o.findIndex((l) => !seen.has(l)); seen.add(o[k]); said.push(`> ${o[k]}`); await tap(`Digit${k + 1}`); }
      return [said, g.saga.s.ending];
    }, end);
    await go('watch', async () => { await run(5); return reading(); });
    await see(`e-${end}-5-after`);
    await go('leave', async () => { const g = andromeda; await run(8); const d = g.saga.vault.deck; stand(d.lock.pos, d.lock.face); await run(0.3); const p = prompts(); await tap('KeyE'); await run(0.5); const m = [g.mode, prompts()]; g.input.fake('KeyW', true); await run(6); g.input.fake('KeyW', false); g.flight.throttle = 0.3; const t = await until((g) => g.talk.isOpen, 60), a = await converse(); await run(1); return [p, m, g.flight.mode, t, a, g.saga.s, goalNow(), g.save.purse.stopped, g.doom.foes().length, toasts()]; });
    await see(`e-${end}-6-away`);
  }
  if (part('journal')) {
    await go('after', async () => { const g = andromeda; if (!g.saga.s.ending) Object.assign(g.saga.s, { ch: 7, ending: 'amend', over: true }); if (!g.save.purse.hands.length) g.save.purse.hands = ['mabry', 'kevin'].map((id) => ({ id, since: 0, past: 0, spoke: 0, party: id === 'mabry' })); await tap('KeyO'); return document.querySelector('.desk-body').innerText.length; });
    await shot('j0-after');
  }
};
