// Buys, borrows and uses a death star with nobody at the keys. Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/deathstar.mjs [part ...]
// Parts: yard bridge world people ship station engine jump restore reload (reload ends the run)
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const part = (p) => !args.length || args.includes(p), { go, look, ok, done } = await play(page, shot, base);
  await page.evaluate(() => {
    const g = G;
    window.frame = async () => { g.fade = 1; g.world.draw = Object.getPrototypeOf(g.world).draw.bind(g.world); g.step(1 / 30); g.world.renderer.getContext().finish(); };
    window.fire = async (key) => { const m = g.locals.marks.find((q) => q.key === key); g.flight.target = m; g.pointed = 'mark'; await tap('KeyX'); if (g.ruin.phase !== 'charge') await tap('KeyX'); return [m?.name, g.ruin.phase, ...toasts()]; };
    window.helm = async () => { if (G.mode !== 'helm') { G.talk.isOpen && await tap('Escape'); G.flight.takeoff(); await run(10); G.cheats.run('deathstar bridge'); await until((g) => g.mode === 'helm', 30); } };
    /** The first star of a well-settled patch of the map with such a world, and a station to dock at. */
    window.lived = async (want) => { const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'); return starsNear([200, 0, 200], 60, 60).find((q) => { const s = generateSystem(q); return s.civ.stations.length && s.planets.some(want); }); };
    window.worlds = () => g.world.planets.map((b) => `${b.def.id} ${b.def.name} ${b.def.type}${b.def.rubble ? ' GONE' : ''} ${Math.round(b.def.radius / 1000)}km`);
  });
  const now = async (name) => { await page.evaluate(() => frame()); await shot(name); console.log('pic', name); };
  if (part('yard')) {
    await go('dock', async () => { G.arrive(await lived(() => true), 0); await run(2); G.flight.berthAt(G.locals.stations[0]); G.moor(); G.deals.p.credits = 6e6; await run(1); G.openDesk('yard', 'yard'); [...document.querySelectorAll('.desk-big')].at(-1).scrollIntoView(); return [...document.querySelectorAll('.desk-big')].map((e) => e.innerText.slice(0, 160)); });
    await shot('d0-yard');
    await go('buy', async () => { [...document.querySelectorAll('.desk-big')].at(-1).querySelector('button').click(); G.closeDesk(); await run(1); return [G.deals.p.credits, G.deals.p.flag, G.command.moon && G.command.escort]; });
    await look('d1-alongside');
    await page.evaluate(() => { G.deals.p.flag = null; G.command.dispose(); G.hoist(); G.flight.takeoff(); return run(8); });
  }
  const got = await go('cheat', async () => { const l = G.cheats.run('deathstar bridge'); await until((g) => g.mode === 'helm', 30); await run(1); return [l, G.mode, G.command.escort, worlds()]; });
  ok('on the bridge of a death star', got[1] === 'helm' && got[2] === 14);
  if (part('bridge')) {
    await look('d2-outside');
    await page.evaluate(() => { G.command.outside = false; }); await look('d3-bridge');
    await go('front', async () => { const c = G.command, V0 = V; G.command.outside = false; const cam = c.camera.bind(c); window.unhook = () => { c.camera = cam; }; c.camera = (dt, p, q) => { const M = c.moon, s = c.ship; const at = new V0(20e3, 13e3, -26e3).applyQuaternion(s.quat).add(M.centre); p.copy(at); const m = new (Object.getPrototypeOf(G.world.camera.matrix).constructor)(); q.setFromRotationMatrix(m.lookAt(at, M.centre, new V0(0, 1, 0).applyQuaternion(s.quat))); }; await run(0.1); });
    await look('d4-front');
    await page.evaluate(() => { const c = G.command; c.camera = (dt, p, q) => { const s = c.ship, at = new V(2600, 900, -5600).applyQuaternion(s.quat).add(s.pos); p.copy(at); const m = new (Object.getPrototypeOf(G.world.camera.matrix).constructor)(); q.setFromRotationMatrix(m.lookAt(at, s.pos, new V(0, 1, 0).applyQuaternion(s.quat))); }; });
    await look('d5-tower');
    await page.evaluate(() => { unhook(); });
  }
  if (part('world')) {
    const id = await go('pick', () => { const c = G.world.sys.civ, b = G.world.planets.find((p) => p.def.cities.length && !p.giant) ?? G.world.planets[0]; window.victim = b.def.id; return b.def.id; });
    await go('hop', async () => { G.flight.target = G.locals.marks.find((m) => m.key === `p${victim}`); await tap('KeyJ'); await until((g) => g.mode === 'helm', 20); await run(1); return [G.mode, G.command.escort, G.command.moon.centre.distanceTo(G.world.planets[victim].pos) / G.world.planets[victim].def.radius]; });
    await go('fire', () => fire(`p${victim}`));
    await go('charge', () => until((g) => g.ruin.phase === 'charge' && g.ruin.full > 0.9, 60)); await now('w1-charge');
    await go('burn', () => until((g) => g.ruin.phase === 'burn' && g.ruin.t > 2, 60)); await now('w2-burn');
    await go('more', () => until((g) => g.ruin.t > 6.5, 10)); await now('w3-cracks');
    await go('gone', () => until((g) => g.ruin.phase === 'cool', 10)); for (const [n, t] of [['w4-bang', 0.8], ['w5-bang', 2.2], ['w6-bang', 5]]) { await page.evaluate((t) => run(t), t); await now(n); }
    const r = await go('worlds', () => [worlds(), toasts(), G.command.escort, G.mode, G.deals.p.standing, G.locals.stations.length, G.deals.p.lost]);
    ok('it is gone, and the escort is not', r[0].some((s) => s.includes('GONE')) && r[2] === 14 && r[3] === 'helm');
    await go('wait', () => run(20)); await now('w7-answer');
    await go('fight', async () => { const t = G.locals.traffic, foes = () => t.contacts.filter((c) => c.hostile).length, n = foes(), w = t.ships.filter((s) => s.ward && s.fight).length; await run(60); return [n, w, foes(), G.command.escort, G.save.purse.flag]; }); await now('w8-fight');
    await go('settled', async () => { await run(90); return [G.locals.traffic.contacts.filter((c) => c.hostile).length, G.command.escort, G.locals.traffic.ships.filter((s) => s.ward && s.fight).length]; });
    await look('w9-debris');
    await go('in it', async () => { const f = G.flight, b = G.world.planets[victim]; G.mode = 'ship'; G.walker = null; f.berth = null; f.mode = 'fly'; const at = new V(0.5, 0.25, 0.55).multiplyScalar(b.def.rubble.radius).add(b.pos); f.place(at, b.pos); await run(3); return [f.mode, f.vel.length(), f.limit]; });
    await look('w10-inside');
    await go('land', async () => { const f = G.flight; G.put(G.locals.marks.find((m) => m.key === `p${victim}`), true); return [await until(() => f.mode === 'landed', 90), G.world.nearest.def.name]; });
    await look('w11-cinder');
  }
  if (part('people')) {
    await go('find people', async () => { await helm(); const s = await lived((p) => p.cities.length); G.beginWarp(s); await until((g) => g.mode === 'helm' && g.world.sys.star.seed === s.seed, 60); await run(2); const b = G.world.planets.find((p) => p.def.cities.length); window.victim = b.def.id; G.flight.target = G.locals.marks.find((m) => m.key === `p${victim}`); await tap('KeyJ'); await until((g) => g.mode === 'helm', 20); await run(1); return [s.name, b.def.name, G.locals.stations.length, G.locals.marks.length]; });
    await go('fire', () => fire(`p${victim}`)); await go('burn', () => until((g) => g.ruin.phase === 'burn' && g.ruin.t > 5, 60)); await now('p1-city');
    await go('gone', async () => { await until((g) => g.ruin.phase === 'cool', 20); await run(1); return [toasts(), G.deals.p.standing, G.locals.stations.length, G.command.escort]; });
    await go('meet', async () => { G.command.outside = true; return until((g) => g.locals.traffic.ships.filter((s) => s.ward && s.fight).length > 9, 40); }); await page.evaluate(() => run(3)); await now('p2-meet');
    const f = await go('answer', async () => { const t = G.locals.traffic, foes = () => t.contacts.filter((c) => c.hostile).length; let most = 0, fought = 0; for (let i = 0; i < 40; i++) { await run(1); most = Math.max(most, foes()); fought = Math.max(fought, t.ships.filter((s) => s.ward && s.fight).length); } return [most, fought, foes(), G.command.escort, G.command.flag?.hull, toasts()]; });
    ok('somebody came', f[0] > 0); ok('the escort fought', f[1] > 0); await now('p2-answer');
    await go('later', async () => { await run(60); return [G.locals.traffic.contacts.filter((c) => c.hostile).length, G.command.escort, G.mode, G.deals.p.flag]; }); await now('p3-later');
  }
  if (part('ship')) {
    await go('duel', async () => { await helm(); const M = G.command.moon; G.locals.traffic.raise({ faction: 100, classes: ['capital', 'gunship'], at: M.muzzle().addScaledVector(M.aim(), 12e3), from: 'here', against: 'player' }); await run(0.3); G.combat.foe = G.locals.traffic.contacts.find((c) => c.hostile && c.cls === 'capital'); G.pointed = 'foe'; await tap('KeyX'); return [G.ruin.phase, G.ruin.aim?.name, toasts()]; });
    await go('hit', () => until((g) => g.ruin.phase === 'burn' && g.ruin.t > 0.9, 60)); await now('x1-ship'); const n = await go('after', async () => { const c = G.ruin.aim.id; await run(1.4); return [G.locals.traffic.contacts.some((q) => q.id === c), toasts()]; }); ok('the ship is gone', !n[0]); await now('x2-ship');
  }
  if (part('station')) {
    await go('hop', async () => { await until((g) => g.ruin.phase === 'idle', 30); const m = G.locals.marks.find((q) => q.station && q.key !== 'flag'); if (!m) return 'none left'; window.st = m.key; G.flight.target = m; await tap('KeyJ'); await until((g) => g.mode === 'helm', 20); return [m.name, G.command.moon.centre.distanceTo(m.pos) / 1000]; });
    if (await page.evaluate(() => !!window.st)) { await go('fire', () => fire(st)); await go('charge', () => until((g) => g.ruin.phase === 'burn' && g.ruin.t > 2, 90)); await now('y1-station'); await go('gone', async () => { await until((g) => g.ruin.phase === 'cool', 20); await run(1.2); }); await now('y2-station'); ok('the station is gone', !(await page.evaluate(() => G.locals.stations.some((s) => s.def.id === st)))); }
  }
  if (part('engine')) {
    await go('quiet', async () => { await until((g) => g.ruin.phase === 'idle', 30); const s = G.doom.sightings()[0]; if (!s.here) { G.save.purse.clock += Math.max(0, s.where.phase === 'travelling' ? s.where.left + 90 : 0); const q = G.doom.sightings()[0]; G.arrive(q.where.star, q.where.planet); await run(1); } G.flight.target = G.locals.marks.find((m) => m.key === 'quiet'); await tap('KeyJ'); await until((g) => g.mode === 'helm', 20); await run(1); return [G.mode, G.doom.here?.engine.name, G.command.escort]; });
    await go('fire', () => fire('quiet')); await go('burn', () => until((g) => g.ruin.phase === 'burn' && g.ruin.t > 3, 90)); await now('q1-engine');
    const r = await go('dying', async () => { await until((g) => g.ruin.phase === 'cool', 20); await run(1); return [G.doom.here?.body.dying, toasts()]; }); ok('it is coming apart', r[0] >= 0);
  }
  if (part('jump')) { const r = await go('jump', async () => { await until((g) => g.ruin.phase === 'idle', 30); const { starsNear } = await import('/src/universe/galaxy.ts'); const s = starsNear(G.world.sys.star.pos, 20).find((q) => q.seed !== G.world.sys.star.seed); G.beginWarp(s); const t = await until((g) => g.mode === 'helm', 60); await run(2); return [t, G.world.sys.star.name, G.command.escort, G.mode]; }); ok('everybody came along', r[2] === 14); await look('j1-jumped'); }
  if (part('reload')) {
    const id = await go('hop', async () => { await until((g) => g.ruin.phase === 'idle', 30); const b = G.world.planets.find((p) => !p.def.rubble); window.victim = b.def.id; G.flight.target = G.locals.marks.find((m) => m.key === `p${victim}`); await tap('KeyJ'); await until((g) => g.mode === 'helm', 20); await run(1); const f = await fire(`p${victim}`), u = await until((g) => g.ruin.phase === 'cool', 60); const { generateSystem } = await import('/src/universe/system.ts'); const raw = JSON.stringify(G.save.purse.lost); return [victim, raw, !!generateSystem(G.world.sys.star).planets[victim].rubble, Object.keys(localStorage).some((k) => localStorage[k].includes(raw.slice(1, -1))), f, u, G.ruin.phase, G.ruin.t]; });
    ok('a new visit finds rubble', id[2]); ok('it is in the save', id[3]);
    await page.reload(); await page.waitForFunction(() => window.andromeda, null, { timeout: 60000 });
    const b = await page.evaluate((id) => { const g = window.andromeda; g.start(false); for (let i = 0; i < 30; i++) g.step(1 / 30); return [g.world.sys.planets[id].name, !!g.world.sys.planets[id].rubble, !!g.deals.p.flag?.moon, g.mode]; }, id[0]);
    console.log('reloaded', JSON.stringify(b)); ok('and still is after closing the game', b[1] && b[2]); return done();
  }
  if (part('restore')) { const r = await go('restore', async () => { const l = G.cheats.run('restore'); await run(1); return [l, worlds(), G.deals.p.lost]; }); ok('it is all back', !JSON.stringify(r[1]).includes('GONE')); await look('r1-restored'); }
  done();
};
