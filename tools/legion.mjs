// The death star as a thing to live in and be chased about with, played with nobody at the keys. SHOTS=shots node tools/shot.mjs tools/legion.mjs [part ...]
// Parts: helm list far uproar hunt orders walk armada
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const part = (p) => !args.length || args.includes(p), { go, look, ok, done } = await play(page, shot, base);
  await page.evaluate(() => {
    const g = G;
    window.frame = async () => { g.fade = 1; g.world.draw = Object.getPrototypeOf(g.world).draw.bind(g.world); g.step(1 / 30); g.world.renderer.getContext().finish(); };
    window.mark = (key) => g.locals.marks.find((m) => m.key === key);
    window.aimAt = (key) => { g.flight.target = mark(key); g.pointed = 'mark'; };
    window.fire = async (key) => { aimAt(key); await tap('KeyX'); if (g.ruin.phase !== 'charge') await tap('KeyX'); return [g.ruin.phase, g.ruin.far, ...toasts()]; };
    window.jump = async (key) => { aimAt(key); await tap('KeyJ'); await until((q) => q.mode === 'helm', 20); await run(1); };
    window.foes = () => g.locals.traffic.contacts.filter((c) => c.hostile && !c.adrift).length;
    window.menu = () => [document.querySelector('.hud-menu')?.innerText ?? '', g.slateNow()?.title, g.slateNow()?.items.map((q) => q.label)];
    window.ids = () => g.world.planets.map((b) => ({ id: b.def.id, people: b.def.cities.length, gone: !!b.def.rubble }));
    window.pick = async (re) => { const k = g.slateNow().items.findIndex((q) => re.test(q.label)); if (k < 0) return `no ${re}`; await tap(`Digit${k + 1}`); return toasts().slice(-2); };
  });
  const now = async (n) => { await page.evaluate(() => frame()); await shot(n); console.log('pic', n); };
  await go('begin', async () => { const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'); const s = starsNear([200, 0, 200], 60, 60).find((q) => { const y = generateSystem(q); return y.civ.stations.length && y.planets.filter((p) => p.cities.length).length > 1; }); G.arrive(s, -1); await run(1); G.cheats.run('deathstar bridge'); await until((g) => g.mode === 'helm', 30); await run(1); return [s.name, G.mode, G.command.escort, ids()]; });
  if (part('helm')) {
    await look('h1-chase');
    const r = await go('turn', async () => { const c = G.command, q = c.ship.quat.clone(); G.input.stick.x = 1; G.input.locked = false; let t = 0; await run(3, 1 / 30, () => { G.input.stick.x = 1; }); const a = q.angleTo(c.ship.quat); G.input.stick.x = 0; await run(1.5); G.input.fake('KeyW', true); G.input.fake('ShiftLeft', true); await run(5); const v = c.ship.vel.length(); G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); G.input.fake('KeyS', true); await run(4); G.input.fake('KeyS', false); return [F(a), Math.round(v)]; });
    ok('turns half a radian in three seconds', r[0] > 0.5); ok('goes faster than it did', r[1] > 3000);
    await go('look round', async () => { G.input.fake('KeyQ', true); await run(1.2, 1 / 30, () => { G.input.stick.x = 0.9; G.input.stick.y = 0.1; }); await tap; return 0; }); await now('h2-round'); await page.evaluate(() => { G.input.fake('KeyQ', false); G.input.stick.x = G.input.stick.y = 0; return run(2); });
  }
  if (part('list')) {
    const r = await go('list', async () => { await tap('Tab'); await run(0.1); const a = menu(); await tap('Tab'); await run(0.1); return [a, menu()]; }); await now('l1-list');
    ok('worlds are on it', JSON.stringify(r).includes('Worlds'));
    await go('pick', async () => { while (!/Worlds/.test(G.slateNow()?.title ?? 'x')) await tap('Tab'); await tap('Digit2'); return [G.flight.target.name, G.pointed, G.slate]; });
    await go('orders', async () => { await tap('KeyC'); await run(0.1); return menu(); }); await now('l2-orders'); await page.evaluate(() => tap('KeyC'));
  }
  if (part('far')) {
    const r = await go('far shot', async () => { const s = G.command.ship.pos, b = [...G.world.planets].filter((p) => !p.def.cities.length).sort((x, y) => y.pos.distanceTo(s) - x.pos.distanceTo(s))[0]; window.vic = b.def.id; return [b.def.name, b.pos.distanceTo(s) / 1e9, await fire(`p${vic}`)]; }); ok('it takes the short way', r[2][1] === true);
    await go('burn', () => until((g) => g.ruin.phase === 'burn' && g.ruin.t > 1.8, 40)); await now('f1-arrives'); await go('more', () => until((g) => g.ruin.t > 6, 10)); await now('f2-cracks');
    await go('bang', async () => { await until((g) => g.ruin.phase === 'cool', 10); await run(3); return toasts().slice(-1); }); await now('f3-bang'); ok('gone', await page.evaluate(() => !!G.world.planets[vic].def.rubble));
  }
  if (part('uproar')) {
    const r = await go('attack a peopled world', async () => { await until((g) => g.ruin.phase === 'idle', 20); const b = ids().find((p) => p.people && !p.gone); window.vic = b.id; await jump(`p${vic}`); const n0 = foes(); await fire(`p${vic}`); await run(3); return [b, n0, foes(), toasts().slice(-2)]; });
    ok('they come while it is still filling', r[2] > r[1] + 5); G: await go('mid', () => until((g) => g.ruin.phase === 'burn' && g.ruin.t > 1, 30)); await page.evaluate(() => { G.ruin.watch = false; }); await now('u1-defenders');
    const q = await go('after', async () => { const before = foes(); await until((g) => g.ruin.phase === 'cool', 20); await run(0.3); const after = foes(); await run(1); return [before, after, G.locals.traffic.ships.filter((s) => s.ward && s.fight).length, G.command.escort, G.save.purse.posse]; });
    ok('they are still there after the flash', q[1] >= q[0] - 3 && q[1] > 0); ok('somebody means to follow', !!q[4]); await now('u2-after');
    await go('guns', async () => { G.combat.foe = G.locals.traffic.contacts.find((c) => c.hostile) ?? null; const n = foes(); await tap('KeyR'); await run(2.5); return [n, foes(), G.combat.ord.seekers?.length]; }); await now('u3-swarm');
    await go('fight', async () => { const o = []; for (let i = 0; i < 6; i++) { await run(6); o.push([foes(), G.command.escort, F(G.command.flag.hull), F(G.command.flag.shield)]); } return o; }); await now('u4-fight');
    const p = await go('pulse', async () => { const T = G.locals.traffic; if (foes() < 3) T.raise({ faction: 1, classes: ['gunship', 'interceptor', 'interceptor', 'interceptor'], at: G.command.ship.pos.clone().add(new V(0, 9000, 9000)), against: 'player' }); await run(2); const n = foes(); await tap('KeyY'); await run(0.7); return n; }); await now('u5-pulse'); const z = await go('adrift', async () => { await run(2.5); return [foes(), toasts().slice(-2)]; }); ok('the pulse stops them', z[0] < Math.max(1, p));
  }
  if (part('hunt')) {
    const r = await go('followed', async () => { if (!G.save.purse.posse) G.pursuit.wrong(1); const { starsNear } = await import('/src/universe/galaxy.ts'); const out = []; for (let k = 0; k < 2; k++) { const s = starsNear(G.world.sys.star.pos, 20).find((q) => q.seed !== G.world.sys.star.seed); G.beginWarp(s); await until((g) => g.mode === 'helm', 60); await run(11); out.push([G.world.sys.star.name, G.pursuit.near, foes(), toasts().slice(-1)]); if (k === 0) await run(25); } return [out, G.save.purse.posse]; });
    ok('they follow, twice', r[0].every((q) => q[1] > 3)); await now('g1-followed');
    await go('futile', async () => { await run(45); return [foes(), G.command.escort, F(G.command.flag.hull), G.save.purse.posse]; });
  }
  if (part('orders')) {
    const r = await go('conquer', async () => { let b = ids().find((p) => p.people && !p.gone); if (!b) b = ids().find((p) => !p.gone); aimAt(`p${b.id}`); await tap('KeyC'); const a = await pick(/Conquer|Strip/); await run(1); return [b, a, G.legion.host.jobs, G.locals.traffic.ships.filter((s) => s.kind === 'Of your legions').length]; }); ok('they set off', r[2].length === 1 && r[3] > 3); await now('o1-sortie');
    await go('done', async () => { const c = G.save.purse.credits; await run(80); return [G.legion.host.realm, G.save.purse.credits - c, toasts().slice(-1)]; });
    await go('tribute', async () => { const c = G.save.purse.credits; await run(62); return G.save.purse.credits - c; });
    await go('hunters', async () => { await tap('KeyC'); const a = await pick(/every ship/); await run(6); return [a, foes(), G.locals.traffic.ships.filter((s) => s.kind.includes('hunter')).length]; });
    await go('wing', async () => { await tap('KeyC'); return pick(/Fly with me/); });
  }
  if (part('walk') || part('armada')) {
    await go('throne', async () => { await tap('KeyE'); const l = G.command.ship.lifts.map((q) => q.name); await until((g) => g.command.ship.throne, 40); G.ride(G.command.ship.lifts.find((q) => q.name === 'Throne')); await run(2); return [l, G.command.ship.zone, prompts()]; }); await look('w1-throne');
    await go('order from there', async () => { await tap('KeyC'); await run(0.2); return menu(); }); await now('w2-orders'); const t = await go('sit', async () => { await tap('KeyC'); const s = G.command.ship; G.walker.enter(s.toWorld(s.throne.pos, new V()), new V(0, 0, 1).applyQuaternion(s.quat)); await run(0.3); const p = prompts(); await tap('KeyE'); await run(0.3); const m = G.mode; await tap('KeyE'); return [p, m, G.mode]; }); ok('the throne has a helm', t[1] === 'helm');
  }
  if (part('armada')) {
    const r = await go('ships', async () => { G.legion.host.wing = true; const s = G.command.ship; G.ride(s.lifts.find((q) => q.name === 'Armada')); await run(2); const q = s.fleet.find((x) => x.model === 'corsair') ?? s.fleet[0]; const L = 14; const at = q.pos.clone().add(new V(1, 0, 0).multiplyScalar(-Math.sign(q.pos.x) * L)); G.walker.enter(s.toWorld(at, new V()), q.pos.clone().sub(at).setY(0).normalize().applyQuaternion(s.quat)); await run(0.5); return [q.model, prompts(), !!G.command.berthed(G.walker.pos ? s.toWorld(G.walker.pos, new V()) : at)]; }); await look('a1-beside');
    const o = await go('take', async () => { await tap('KeyE'); await run(1); return [G.mode, G.flight.mode, G.save.purse.ship, F(G.command.moon.gap(G.flight.pos)), G.world.camera.position.toArray()]; }); ok('out of the doors in a ship', o[0] === 'ship' && o[1] === 'fly'); await look('a2-out');
    const w = await go('wing', async () => { await run(8); return [G.locals.traffic.ships.filter((s) => s.wingman).length, G.locals.traffic.ships.filter((s) => s.wingman).map((s) => Math.round(s.pos.distanceTo(G.flight.pos))), F(G.command.moon.gap(G.flight.pos))]; }); ok('four fighters alongside', w[0] === 4); await look('a3-wing');
    ok('the prompt names it', /Fly the/.test(r[1]));
    const d = await go('dock again', async () => { const f = G.flight, M = G.command.moon; await run(4); const n = foes(); { const o = f.pos.clone().sub(M.centre).normalize(); f.pos.addScaledVector(o, 1500 - M.gap(f.pos)); } f.vel.copy(G.command.ship.vel); f.throttle = 0; await run(0.4); const p = prompts(); await tap('KeyL'); await until((g) => g.flight.berth || g.mode === 'foot', 40); await run(1); return [n, p, !!f.berth, G.mode, G.save.purse.ship]; }); ok('and back in', d[2] || d[3] === 'foot'); await look('a4-home');
  }
  if (part('conquer')) {
    const r = await go('conquer', async () => { const b = ids().find((p) => p.people); aimAt(`p${b.id}`); await tap('KeyC'); const a = await pick(/Conquer/); await run(100); const c = G.save.purse.credits; const realm = JSON.stringify(G.legion.host.realm); await run(61); return [a, realm, G.save.purse.credits - c]; }); ok('it is ours and it pays', r[2] > 0);
    const q = await go('then gone', async () => { const b = ids().find((p) => p.people); await jump(`p${b.id}`); await fire(`p${b.id}`); await until((g) => g.ruin.phase === 'cool', 40); await run(1); return G.legion.host.realm; }); ok('nothing pays from beyond the grave', q.length === 0);
  }
  done();
};
