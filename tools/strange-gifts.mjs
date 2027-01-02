// Lost property, from the player's side: the crossing itself, the nine powers, and the pages. `node tools/shot.mjs tools/strange-gifts.mjs <part> [part]`
// Parts: cross crossmany | pinch seed fork yawn twin watch bob key folk | whistle ship | page won cost
import { play } from './lib/play.mjs';
import { strange } from './strange.mjs';

/** Somewhere to stand, and somebody to try it on. `foe()` is where the nearest is, planet axes; `near()` that one. */
export const camp = (go) => go('camp', async () => {
  const s = await site('camp', { tier: 1, type: 'terran', sun: 0.45 }); { const W = G.walker, u = W.pos.clone().normalize(), out = level(W.fwd.clone().negate(), W.pos); let best = null; for (let a = -1.2; a < 1.3; a += 0.2) { const d = out.clone().applyAxisAngle(u, a); let k = 0; for (let r = 4; r < 34; r += 1.5) { const p = W.pos.clone().addScaledVector(d, r), z = p.clone(); W.on.setHeight(p, W.on.floor(p)); z.copy(p); W.on.collide(z, 0.5); if (z.distanceTo(p) > 0.05) break; k = r; } if (!best || k > best.k) best = { k, d }; } window.open = best.d; stand(W.pos.clone().addScaledVector(best.d, 3), best.d); } G.cheats.run('strange'); G.armed.kit.shield = G.armed.kit.hull = 100; await until(() => (G.armed.fight?.guards.length ?? 0) > 0, 10);
  if (!G.gifts.spy) { const g = G.gifts, c = g.clear.bind(g), w = g.wake.bind(g); g.spy = []; g.clear = () => { g.spy.push('clear'); c(); }; g.wake = (o) => { const s = g.asleep.get(o); if (s && s.t < s.from) g.spy.push(`wake ${F(s.t)} ${F(s.hp)} ${F(o.hull + o.shield)}`); w(o); }; }
  window.near = () => { const F0 = G.armed.fight, W = G.walker, l = F0.guards.filter((g) => g.state !== 'down').map((g) => ({ g, pos0: W.on.toLocal(F0.toWorld(g.pos, new V()), new V()) })).sort((a, b) => a.pos0.distanceTo(W.pos) - b.pos0.distanceTo(W.pos)); return l[0]; }; { const F0 = G.armed.fight, W = G.walker, u = W.pos.clone().normalize(); F0.guards.forEach((g, i) => { const p = W.pos.clone().addScaledVector(open.clone().applyAxisAngle(u, (i % 2 ? 1 : -1) * 0.12 * ((i + 1) >> 1)), 11 + (i % 3) * 2.2); W.on.setHeight(p, W.on.floor(p)); F0.toLocal(p.applyQuaternion(W.on.quat).add(W.on.pos), g.pos); g.vel?.set(0, 0, 0); }); } window.foe = () => near().pos0.clone().addScaledVector(near().pos0.clone().normalize(), 1);
  const keepAlive = G.step.bind(G); G.step = (dt) => { if (window.tough !== false) G.armed.kit.hull = Math.max(G.armed.kit.hull, 1); keepAlive(dt); };
  return [s, G.armed.fight?.guards.length];
});
export const town = (go) => go('town', async () => {
  const { decodeAddress } = await import('/src/universe/galaxy.ts'); G.cheats.run('strange'); if (G.walker) G.board();
  for (const p of G.save.places) { G.arrive(decodeAddress(p.address), -1); if (G.locals.marks.some((m) => m.city)) break; }
  await run(0.5); const m = G.locals.marks.find((q) => q.city); hour(m.body, new V(m.city.x, m.city.y, m.city.z), 0.6);
  G.travel(m.key, 'appear'); await until((g) => g.flight.mode === 'landed', 40); await tap('KeyE'); await until((g) => g.mode === 'foot', 12);
  await until((g) => g.locals.people?.street?.people.length > 20, 20); await until((g) => !g.locals.city.busy && !g.world.pool.pending, 20);
  const l = G.locals.people.folk.filter((f) => f.here > 0.9).sort((a, b) => a.p.distanceTo(G.walker.pos) - b.p.distanceTo(G.walker.pos)), q = l[12] ?? l[0]; stand(q.p.clone().add(level(G.walker.pos.clone().sub(q.p), q.p).multiplyScalar(3)), level(q.p.clone().sub(G.walker.pos), q.p)); await run(1.5); return [m.name, l.length];
});
export const space = (go) => go('space', async () => {
  G.cheats.run('strange'); const { strangeKey } = await import('/src/universe/strange.ts'); const { findHome } = await import('/src/game/game.ts'); if (G.world.sys.star.seed !== findHome().seed) G.arrive(findHome(), -1); await run(0.3); G.travel(strangeKey('kitchen'), 'appear'); await run(1); const f = G.flight, d = f.pos.clone().sub(G.strange.marks[0].pos).normalize(); f.pos.addScaledVector(d, 40e3); f.throttle = 0; f.vel.set(0, 0, 0); await run(1);
  window.foes = async (classes, far) => { G.save.purse.ships[G.save.purse.ship].hull = 1; G.locals.traffic.raise({ faction: 100, classes, at: new V(0, 0, -far).applyQuaternion(f.quat).add(f.pos), from: 'here', against: 'player' }); await run(0.5); };
  return [G.mode, f.mode, F(f.clear, 0)];
});
export const use0 = () => { window.use = async (id) => { G.hush(); G.gifts.recharge(); G.gifts.choose(id); if (G.mode === 'foot') await run(0.7); await tap('Enter'); }; window.R = () => G.strange.inside; window.N = () => G.strange.near; window.put = (p, f) => { const W = G.walker, q = W.on.quat; W.enter(p.clone().applyQuaternion(q).add(W.on.pos), f.clone().applyQuaternion(q)); W.pos.copy(p); }; };
const parts = {
  /** Everything a person might try from inside: pages, pause, travel, a fall. */
  async cross({ kit, go, look, ok }) {
    const s = await strange(kit, 'kitchen'); ok('at the door', !!s?.enter);
    await s.enter();
    const pages = await go('pages', async () => {
      const out = {};
      for (const [k, name] of [['KeyO', 'journal'], ['KeyN', 'places'], ['KeyB', 'work'], ['Tab', 'pack']]) { await tap(k); out[name] = G.desk.isOpen; G.closeDesk(); await run(0.1); }
      await tap('KeyM'); out.map = G.map.isOpen; out.said = toasts().at(-1); await tap('Escape'); out.paused = G.paused; G.setPaused(false); await run(0.1);
      G.openConsole(); out.console = G.console.isOpen; G.closeConsole(); await run(0.2);
      return { ...out, inside: !!R(), mode: G.mode };
    });
    ok('pages open, map refused, pause works', pages.journal && pages.places && pages.work && pages.pack && !pages.map && pages.paused && pages.console && pages.inside && pages.mode === 'foot');
    const fell = await go('knocked out', async () => { G.walker.pos.x += 3; const far = G.walker.pos.distanceTo(R().door.pos); for (let i = 0; i < 8 && !toasts().some((t) => /knocked out/.test(t)); i++) { G.armed.kit.hull = 0; G.fall(); await run(0.2); } return { far, now: G.walker.pos.distanceTo(R().door.pos), hull: G.armed.kit.hull, mode: G.mode, inside: !!R(), toasts: toasts() }; });
    ok('wakes at the door', fell.inside && fell.now < 1 && fell.mode === 'foot');
    const away = await go('travel from inside', async () => { await tap('KeyN'); const m = G.locals.marks.find((m) => m.station); G.desk.hooks?.go?.(m.key, 'appear') ?? G.travel(m.key, 'appear'); await run(1); return { mode: G.mode, inside: !!R(), berth: !!G.flight.berth, sealed: !!G.world.sealed, eye: G.world.eye }; });
    ok('left, and docked', away.mode === 'ship' && !away.inside && away.berth && !away.sealed && away.eye === null);
    const again = await go('warp from inside', async () => { const { strangeKey } = await import('/src/universe/strange.ts'); G.travel(strangeKey('kitchen'), 'appear'); for (let i = 0; i < 400 && !N()?.outside?.ready; i++) { await run(0.05); await new Promise((r) => setTimeout(r, 20)); } const f = G.flight, d = N().outside.door; f.pos.copy(d.pos); await run(0.05); f.pos.copy(d.pos); await tap('KeyL'); const inn = !!R(); G.save.strange.kitchen; const saved = JSON.parse(JSON.stringify(G.save)).strange; const m = G.locals.marks.find((m) => m.key[0] === 'c' || m.station); G.travel(m.key, 'warp'); await run(9); return { inn, saved, mode: G.mode, inside: !!R() }; });
    ok('warped out', again.inn && again.mode === 'ship' && !again.inside);
  },
  /** Twenty times in and out, and twenty times away and back; and flying straight at it. */
  async crossmany({ kit, go, look, ok }) {
    const s = await strange(kit, 'kitchen'); await s.enter();
    const l = await go('in and out twenty times', async () => {
      const M = () => { const i = G.world.renderer.info; return [i.memory.geometries, i.memory.textures, i.programs.length]; }, seen = [];
      const inn = async () => { for (let i = 0; i < 200 && !N()?.outside?.ready; i++) { await run(0.05); await new Promise((r) => setTimeout(r, 10)); } G.flight.pos.copy(N().outside.door.pos); await tap('KeyL'); await until(() => R()?.ready, 20); await see(); };
      for (let k = 0; k < 20; k++) { G.crossBack(); await see(); seen.push(M()); await inn(); }
      return { all: seen.map((x) => x.slice(0, 2).join('/')).join(' '), first: seen[2], last: seen.at(-1), kids: G.world.scene.children.length, fx: G.world.fx.children.length };
    });
    ok('nothing leaked', l.last[0] - l.first[0] <= 2 && l.last[1] - l.first[1] <= 2);
    const w = await go('away and back twenty times', async () => {
      const { strangeKey } = await import('/src/universe/strange.ts'), M = () => { const i = G.world.renderer.info; return [i.memory.geometries, i.memory.textures]; }, st = G.locals.marks.find((m) => m.station).key, seen = [];
      for (let k = 0; k < 20; k++) { G.travel(st, 'appear'); await run(0.2); G.travel(strangeKey('kitchen'), 'appear'); for (let i = 0; i < 100 && !N()?.outside?.ready; i++) { await run(0.05); await new Promise((r) => setTimeout(r, 10)); } await see(); seen.push(M()); }
      return { all: seen.map((x) => x.join('/')).join(' '), first: seen[2], mid: seen[10], last: seen.at(-1), near: !!N(), far: F(G.flight.pos.distanceTo(N().mark.pos), 0) };
    });
    ok('nothing leaked by leaving', w.last[0] - w.mid[0] <= 5 && w.last[1] - w.first[1] <= 4);
  },
  /** On foot at a camp full of people who mind, and what the pinch, the seed, the fork, the yawn and the reflection do to them. */
  async pinch({ go, look, ok, page }) {
    await camp(go); await look('pinch-0');
    const a = await go('use', async () => { G.save.third = G.walker.third = false; face(foe()); await use('kitchen'); await run(0.12); return { t: toasts().slice(-2), wait: G.gifts.state('kitchen'), small: G.gifts.small.size }; }); await look('pinch-1');
    ok('somebody shrank', a.small > 0);
    const b = await go('small', async () => { await run(0.8); const g = near(); stand(g.pos0.clone().addScaledVector(level(G.walker.pos.clone().sub(g.pos0), g.pos0), 2.6), level(g.pos0.clone().sub(G.walker.pos), G.walker.pos)); face(near().pos0); await run(0.05); face(near().pos0); return { d: F(near().pos0.distanceTo(G.walker.pos)) }; }); await look('pinch-2');
    await go('third', async () => { G.save.third = G.walker.third = true; await run(0.4); face(near().pos0); await run(0.03); }); await look('pinch-3');
    const c = await go('step on one', async () => { const h0 = near().g.hull; await walk(near().pos0, 0.3, 3); return { h0, h: near().g.hull, me: F(G.armed.kit.hull) }; });
    const d = await go('grown', async () => { await run(16); return { small: G.gifts.small.size, wait: F(G.gifts.state('kitchen').wait) }; }); ok('grown back', d.small === 0 && d.wait > 20); await look('pinch-4');
  },
  async seed({ go, look, ok }) {
    await camp(go);
    await go('throw', async () => { const m = foe(); stand(m.clone().addScaledVector(level(G.walker.pos.clone().sub(m), m), 15), level(m.clone().sub(G.walker.pos), m)); face(m.clone().addScaledVector(m.clone().normalize(), 1)); await use('orchard'); await run(0.35); }); await look('seed-0');
    for (const [n, t] of [[1, 1], [2, 2.4], [3, 3]]) { const r = await go(`t${n}`, async (t) => { await run(t); const o = G.gifts.works.find((w) => w.id === 'orchard'); const F0 = G.armed.fight; return { left: o && F(o.left), high: F0.guards.map((g) => F((F0.rags.get(g)?.at(0, new V()).y ?? g.pos.y) - (F0.arena.floor(g.pos.x, g.pos.y, g.pos.z) ?? 0), 1)), state: F0.guards.map((g) => g.state) }; }, t); if (n === 2) ok('people in the air', r.high.some((y) => y > 1.5)); await look(`seed-${n}`); }
    const e = await go('down', async () => { const h0 = G.armed.fight.guards.map((g) => g.hull); await run(9); return { h0, h: G.armed.fight.guards.map((g) => F(g.hull, 0)), works: G.gifts.works.length, props: G.gifts.props.size, high: G.armed.fight.guards.map((g) => F(g.pos.y - (G.armed.fight.arena.floor(g.pos.x, g.pos.y, g.pos.z) ?? 0), 1)) }; }); ok('all put back', e.high.every((y) => y < 1) && !e.works); await look('seed-4');
  },
  async fork({ go, look, ok }) {
    await camp(go);
    await go('close', async () => { const m = foe(); stand(m.clone().addScaledVector(level(G.walker.pos.clone().sub(m), m), 8), level(m.clone().sub(G.walker.pos), m)); G.save.third = G.walker.third = true; await run(1); face(foe()); await use('song'); await run(0.12); }); await look('fork-1');
    const r = await go('thrown', async () => { await run(0.45); const F0 = G.armed.fight; return { bolts: F0.bolts.length, state: F0.guards.map((g) => g.state), hull: F0.guards.map((g) => F(g.hull, 0)) }; }); await look('fork-2');
    await go('through walls', async () => { await run(1.8); }); await look('fork-3');
    await go('far', async () => { const m = foe(); stand(m.clone().addScaledVector(level(G.walker.pos.clone().sub(m), m), 34), level(m.clone().sub(G.walker.pos), m)); face(m); await run(0.4); return G.gifts.marks().length; }); await look('fork-4');
    ok('over', await go('over', async () => { await run(8); return !G.gifts.works.length && !G.gifts.props.size; }));
  },
  async yawn({ go, look, ok }) {
    await camp(go);
    await go('yawn', async () => { const m = foe(); stand(m.clone().addScaledVector(level(G.walker.pos.clone().sub(m), m), 9), level(m.clone().sub(G.walker.pos), m)); face(m.clone().addScaledVector(m.clone().normalize(), 1)); await run(0.6); await use('sleeper'); await run(0.8); }); await look('yawn-1');
    const r = await go('asleep', async () => { await run(3.2); const F0 = G.armed.fight; return { spy: G.gifts.spy, n: G.gifts.asleep.size, alarmed: F0?.alarmed, state: F0?.guards.map((g) => g.state), hurt: F(G.armed.kit.hull) }; }); ok('asleep and calm', r.n > 0 && !r.alarmed);
    await go('beside one', async () => { const m = near().pos0; stand(m.clone().addScaledVector(level(G.walker.pos.clone().sub(m), m), 3), level(m.clone().sub(G.walker.pos), m)); face(m.clone().addScaledVector(m.clone().normalize(), 0.7)); await run(0.3); }); await look('yawn-2');
    const w = await go('a loud noise', async () => { await arm('sidearm'); face(G.walker.pos.clone().addScaledVector(G.walker.pos.clone().normalize(), 9)); await tap('Mouse0'); await run(1.5); return { n: G.gifts.asleep.size }; }); ok('woken by a shot', w.n < r.n); await look('yawn-3');
  },
  async twin({ go, look, ok }) {
    await camp(go);
    await go('step out', async () => { const m = foe(); stand(m.clone().addScaledVector(level(G.walker.pos.clone().sub(m), m), 16), level(m.clone().sub(G.walker.pos), m)); await arm('carbine'); G.save.third = G.walker.third = true; face(m); await run(0.5); await use('mirror'); await run(0.35); }); await look('twin-1');
    await go('t', async () => { await run(0.9); }); await look('twin-2');
    const r = await go('fighting', async () => { const F0 = G.armed.fight, h0 = F0.guards.reduce((n, g) => n + g.hull + g.shield, 0); await run(6); return { allies: F0.allies.map((x) => [x.id, x.state, F(x.hull, 0)]), h0, h1: F0.guards.reduce((n, g) => n + g.hull + g.shield, 0) }; }); ok('it fights', r.h1 < r.h0 && r.allies.some((x) => x[0] === 'twin')); await look('twin-3');
    await go('until it goes', async () => { await until(() => G.gifts.leftOf('mirror') <= 0, 40); await run(0.25); }); await look('twin-4');
    ok('gone', await go('gone', async () => { await run(3); return !G.gifts.works.length && !G.gifts.props.size && !(G.armed.fight?.allies ?? []).some((x) => x.id === 'twin' && !x.gone); }));
  },
  /** Up on to a roof, and off it, in a city; the staff key from the street; and folk. */
  async bob({ go, look, ok, page }) {
    await town(go);
    await go('aim', async () => { G.save.third = G.walker.third = true; const W = G.walker, u = W.pos.clone().normalize(); let best = null; for (let a = 0; a < 6.28; a += 0.2) { W.fwd.copy(level(new V(0.3, 0.8, 0.5), W.pos).applyAxisAngle(u, a)); W.pitch = 0.35; G.gifts.h.look.setFromRotationMatrix(G.world.camera.matrix); await run(0.07); const b = G.gifts.below(W); if (b?.over) { const up = W.on.height(b.to) - W.on.height(W.pos); if (up > 6 && up < 40 && (!best || up > best.up)) best = { a, up }; } } if (best) { W.fwd.copy(level(new V(0.3, 0.8, 0.5), W.pos).applyAxisAngle(u, best.a)); W.pitch = 0.35; await run(0.1); } return best; }); await look('bob-0');
    await go('fall', async () => { window.h0 = G.walker.on.height(G.walker.pos); await use('house'); await run(0.35); return toasts().at(-1); }); await look('bob-1');
    await go('half way', async () => { await run(0.55); }); await look('bob-2');
    const r = await go('landed', async () => { await run(3); const W = G.walker; return { up: F(W.on.height(W.pos) - h0), ground: W.grounded, floor: F(W.on.height(W.pos) - W.on.floor(W.pos)), hull: G.armed.kit.hull }; }); ok('on the roof', r.up > 4 && r.ground && r.floor < 0.2); await look('bob-3');
    const d = await go('and down', async () => { G.gifts.recharge(); const W = G.walker; W.pitch = -0.75; await run(0.1); for (let a = 0; a < 6.28; a += 0.3) { W.fwd.applyAxisAngle(W.pos.clone().normalize(), 0.3); W.pitch = -0.6; await run(0.07); const b = G.gifts.below(W); if (b && W.on.height(b.to) - W.on.height(W.pos) < -4) break; } await use('house'); await run(4); return { up: F(W.on.height(W.pos) - h0), hull: G.armed.kit.hull, ground: W.grounded }; }); ok('down again unhurt', d.up < r.up - 3 && d.hull >= r.hull - 0.01);
    const many = await go('thirty at random', async () => { const W = G.walker, out = []; for (let k = 0; k < 30; k++) { G.gifts.recharge(); W.fwd.applyAxisAngle(W.pos.clone().normalize(), 2.4); W.pitch = [-0.4, 0.1, 0.4, 0.8][k % 4]; await run(0.1); const b = G.gifts.below(W); if (!b) { out.push('-'); continue; } await tap('Enter'); await run(3); if (b.hang) await tap('KeyW'); await run(1.6); const gap = W.on.height(W.pos) - W.on.floor(W.pos), z = W.pos.clone(); W.on.collide(z, 0.4); out.push(`${b.hang ? 'h' : b.over ? 'r' : 'f'}${F(gap, 1)}${z.distanceTo(W.pos) > 0.3 ? '!' : ''}`); } return out; }); ok('never inside anything', !many.some((x) => /!/.test(x)));
  },
  async watch({ go, look, ok }) {
    await camp(go);
    const a = await go('walk off and be hurt', async () => { const W = G.walker; await run(4); const p0 = W.pos.clone(); G.armed.kit.hull = 100; await keep('KeyD', 4); G.armed.kit.hull = 40; await run(0.3); const d = W.pos.distanceTo(p0); await use('tuesday'); await run(0.45); return { d }; }); await look('watch-1');
    const b = await go('back', async () => { await run(0.4); }); await look('watch-2');
    ok('as they were', await go('as they were', async () => { await run(1.2); return [G.armed.kit.hull, toasts().at(-1), G.gifts.run === null, document.querySelector('canvas').style.filter]; }).then((r) => r[0] >= 90 && r[2] && !r[3]));
    const c = await go('saved', async () => { await run(3); G.gifts.recharge(); G.armed.kit.shield = 0; G.armed.fight?.hurt?.(999, new V(1, 0, 0), null); if (!G.gifts.run) { G.armed.kit.hull = 0; G.fall(); } const m = G.mode; await run(2.5); return { m, mode: G.mode, hull: G.armed.kit.hull, wait: F(G.gifts.state('tuesday').wait), t: toasts().at(-1) }; }); ok('saved by itself', c.mode === 'foot' && c.hull > 30 && c.wait > 80);
    const d = await go('not twice', async () => { G.armed.kit.hull = 0; G.fall(); await run(0.2); return G.mode; }); ok('once per charge', d === 'dead');
  },
  /** In the ship, with company. */
  async whistle({ go, look, ok }) {
    await space(go);
    await go('foes', async () => { await foes(['interceptor', 'gunship', 'interceptor', 'interceptor'], 2600); }); await look('whistle-0');
    await go('whistle', async () => { await use('animal'); await run(0.6); await until(() => G.gifts.props.size > 0, 20); return toasts(); });
    const at = (n, t) => go(`t${n}`, async (t) => { const w = G.gifts.works.find((x) => x.id === 'animal'); let k = 0; while (w && w.left > 16.5 - t && k++ < 900) await run(1 / 30); return { left: w && F(w.left), foes: G.locals.traffic.contacts.filter((c) => c.hostile).length }; }, t);
    for (const [n, t] of [[1, 2.6], [2, 3.4], [3, 4.6], [4, 6.4], [5, 8.4], [6, 9.6], [7, 11.2], [8, 13.4]]) { await at(n, t); await look(`whistle-${n}`); }
    const r = await go('gone', async () => { await run(5); return { foes: G.locals.traffic.contacts.filter((c) => c.hostile).length, works: G.gifts.works.length, props: G.gifts.props.size, t: toasts() }; }); ok('nobody left, nothing left', !r.foes && !r.works && !r.props);
  },
  /** The rest of what works in the ship: small ships, a second ship, the ring, the yawn, going back, the door. */
  async ship({ go, look, ok }) {
    await space(go);
    await go('foes', async () => { await foes(['interceptor', 'interceptor'], 500); const f = G.flight, c = G.locals.traffic.contacts.filter((q) => q.hostile)[0]; f.place(c.pos.clone().add(new V(0, 14, 170)), c.pos); f.vel.copy(c.vel); await run(0.05); }); await look('ship-pinch-0');
    const a = await go('pinch', async () => { await use('kitchen'); await run(0.8); const c = G.locals.traffic.contacts.filter((q) => q.hostile)[0], f = G.flight; f.place(c.pos.clone().add(new V(0, 6, 90)), c.pos); f.vel.copy(c.vel); await run(0.05); return [G.gifts.small.size, toasts().at(-1)]; }); ok('small', a[0] > 0); await look('ship-pinch-1');
    await go('twin', async () => { await use('mirror'); await run(0.6); }); await look('ship-twin-0'); await go('t', async () => { await run(1.2); G.input.fake('Mouse0', true); await run(0.3); }); await look('ship-twin-1'); await go('t', async () => { G.input.fake('Mouse0', false); });
    await go('fork', async () => { await use('song'); await run(0.35); }); await look('ship-fork');
    await go('yawn', async () => { await run(2); await use('sleeper'); await run(0.9); }); await look('ship-yawn');
    const w = await go('watch', async () => { await run(7); const f = G.flight; const p = f.pos.clone(); f.throttle = 1; G.save.purse.ships; const far = await (async () => { await keep('KeyW', 3); return f.pos.distanceTo(p); })(); G.die(); const m = G.mode; await run(0.4); return { far, m }; }); ok('ship saved', w.m === 'ship'); await look('ship-watch');
    const k = await go('key', async () => { await run(2.5); G.hush(); await run(0.1); G.hush(); await tap('Backspace'); await run(0.2); const row = document.querySelector('.gift-row').textContent; return row; }); await look('ship-row');
    await go('choose', async () => { await tap('Digit9'); await tap('Enter'); await run(0.2); }); await look('ship-places');
    await go('door', async () => { await tap('Digit1'); await run(1.5); }); await look('ship-door');
    const i = await go('through', async () => { await until(() => R() && R().ready, 30); await run(0.5); return { in: R()?.name, mode: G.mode }; }); ok('inside', !!i.in); await look('ship-in');
    const o = await go('and back', async () => { put(R().door.pos.clone(), R().door.face.clone()); await run(0.4); const say = prompts(); await tap('KeyE'); await run(0.5); return { say, mode: G.mode, inside: !!R() }; }); ok('back in the ship', o.mode === 'ship' && !o.inside);
  },
  /** By the staff key from a street, and back to the same paving stone. */
  async key({ go, look, ok, page }) {
    await town(go);
    await go('list', async () => { G.save.third = G.walker.third = true; await use('office'); await run(0.2); }); await look('key-0');
    await go('door', async () => { await tap('Digit1'); await run(1.6); window.d0 = G.walker.pos.clone(); const p = G.gifts.works.find((w) => w.id === 'office'); return !!p; }); await look('key-1');
    const i = await go('walk in', async () => { await keep('KeyW', 1.6); for (let k = 0; k < 200 && !R(); k++) { await run(0.03); await new Promise((r) => setTimeout(r, 10)); } await until(() => R()?.ready, 40); await run(0.6); return { in: R()?.name, mode: G.mode, stay: !!G.stay }; }); ok('inside', !!i.in && i.stay); await look('key-2');
    const o = await go('back', async () => { put(R().door.pos.clone(), R().door.face.clone()); await run(0.4); const say = prompts(); await tap('KeyE'); await run(1); return { say, mode: G.mode, inside: !!R(), d: F(G.walker?.pos.distanceTo(d0) ?? -1), ship: G.flight.mode, folk: G.locals.people?.folk.length }; }); ok('back on the street', o.mode === 'foot' && !o.inside && o.d >= 0 && o.d < 5); await look('key-3');
    const t = await go('in again, and travel from inside', async () => { G.gifts.recharge(); G.gifts.door('kitchen'); await run(1.2); await keep('KeyW', 1.6); for (let k = 0; k < 200 && !R(); k++) { await run(0.03); await new Promise((r) => setTimeout(r, 10)); } await until(() => R()?.ready, 40); const inn = !!R(); const m = G.locals.marks.find((m) => m.station) ?? G.locals.marks.find((m) => m.key[0] === 'c'); G.travel(m.key, 'appear'); await run(1.5); return { inn, mode: G.mode, inside: !!R(), berth: G.flight.mode }; }); ok('travelled', t.inn && t.mode === 'ship' && !t.inside);
  },
  /** People who only live here: made small, sent to sleep, sent round. */
  async folk({ go, look, ok }) {
    await town(go);
    await go('small', async () => { G.save.third = G.walker.third = false; const l = G.locals.people.folk.filter((f) => f.here > 0.9 && f.scale > 0.85).sort((a, b) => a.p.distanceTo(G.walker.pos) - b.p.distanceTo(G.walker.pos)); face(l[2].p.clone()); await run(0.1); await use('kitchen'); await run(1); return [G.gifts.small.size, toasts().at(-1)]; }); await look('folk-small');
    await go('asleep', async () => { await run(18); await use('sleeper'); await run(4); return G.gifts.asleep.size; }); await look('folk-asleep');
    await go('orbit', async () => { await run(30); G.walker.pitch = 0.1; await use('orchard'); await run(4); const l = G.locals.people.folk; return { orbit: l.filter((f) => f.hit?.float > 0).length, rooted: l.filter((f) => f.rooted).length, all: l.length }; }); await look('folk-orbit');
    const e = await go('after', async () => { await run(16); return { bent: G.locals.people.folk.filter((f) => f.scale < 0.3).length, works: G.gifts.works.length, level: G.law.level }; }); ok('all as before, and no crime', !e.bent && !e.works && !e.level);
  },
  /** The page, the journal, the nudge, the card. */
  async page({ go, look, ok }) {
    await space(go); await go('fresh', () => { G.save.strange = {}; });
    const r = await go('places', async () => { await tap('KeyN'); await run(0.1); [...document.querySelectorAll('.atlas-kinds button')].find((b) => /Lost property/.test(b.textContent)).click(); return [...document.querySelectorAll('.atlas-list [data-id]')].map((e) => e.textContent); }); ok('nine', r.length === 9); await look('page-places');
    await go('search', async () => { const s = document.querySelector('.atlas input[type=search]'); s.value = 'sleeper'; s.oninput(); return [...document.querySelectorAll('.atlas-list [data-id]')].map((e) => e.textContent); }); await look('page-search');
    await go('journal', async () => { G.closeDesk(); G.save.strange = { orchard: ['been'], house: ['been'] }; G.cheats.run('strange kitchen'); await tap('KeyO'); }); await look('page-journal');
    await go('nudge', async () => { G.closeDesk(); G.hush(); G.save.strange = {}; G.save.hints = G.save.hints.filter((h) => h !== 'strange'); if (R()) G.crossBack(); await run(1); G.flight.vel.set(0, 0, 0); G.locals.traffic?.calm(); await until(() => G.fade > 0.95, 10); G.heard = 199.9; await run(1); return [toasts(), document.querySelector('.hud-read').textContent, G.mode, G.flight.mode]; }); await look('page-nudge');
    await go('console', async () => { const l = G.cheats.run('strange'); const m = G.cheats.run('strange kitchen'), n = G.cheats.run('strange long animal'); return [l, m, n, G.cheats.complete('strange s')]; });
  },
  async bar({ go, look, ok }) {
    await space(go); const r = await go('bar', async () => { G.hush(); G.save.strange = {}; G.downtown.counter({ trade: 'bar', who: { id: 'x', name: 'Bar keeper', title: 'Bar' } }, 'What will it be?'); const o = G.talk.now?.options ?? G.talk.options ?? [], q = [...document.querySelectorAll('button')].find((b) => /anything strange/.test(b.textContent)); q?.click(); await run(0.4); return { found: !!q, n: o.length, text: document.body.innerText.match(/[^\n]*(They say it is near|It is in this system)[^\n]*/)?.[0] ?? null }; });
    await look('bar'); ok('somebody in a bar has heard', r.found && !!r.text);
  },
  async won({ kit, go, look, ok }) {
    const s = await strange(kit, 'kitchen'); await s.enter();
    await go('won', async () => { G.strange.near.c.gift?.(); if (!G.save.strange.kitchen?.includes('gift')) { G.save.strange.kitchen = ['been', 'over', 'gift']; G.gifts.won('kitchen'); } await run(0.9); return G.save.strange.kitchen; }); await look('won');
  },
  /** The crossing again, in company: shot at on the way in and inside, on the bridge of the command ship, with somebody along, and after a reload. */
  async audit({ kit, page, go, look, ok }) {
    const s = await strange(kit, 'kitchen');
    const e = await go('enemies on the way in', async () => { G.locals.traffic.raise({ faction: 100, classes: ['interceptor', 'interceptor'], at: new V(0, 0, -1200).applyQuaternion(G.flight.quat).add(G.flight.pos), from: 'here', against: 'player' }); await run(1); return G.locals.traffic.contacts.filter((c) => c.hostile).length; });
    await s.enter(); const i = await go('inside, a while', async () => { const h = G.save.purse.ships[G.save.purse.ship].hull; await run(12); return { h, now: G.save.purse.ships[G.save.purse.ship].hull, mode: G.mode, in: !!R() }; }); ok('ship not shot at while away', i.in && i.now === i.h);
    const shot = await go('hurt inside', async () => { const K = G.armed.kit; K.shield = 0; const F0 = G.armed.open(G.walker); F0.hurt(30, new V(1, 0, 0), null); const a = K.hull; F0.hurt(500, new V(1, 0, 0), null); await run(0.5); return { a, now: K.hull, mode: G.mode, in: !!R(), t: toasts().at(-1) }; }); ok('knocked out inside wakes inside', shot.in && shot.mode === 'foot' && shot.now > 50);
    const out = await go('out', async () => { put(R().door.pos.clone(), R().door.face.clone()); await run(0.4); await tap('KeyE'); await run(0.5); return [G.mode, !!R(), JSON.stringify(G.save.strange)]; });
    const push = await go('pushed out of the solid, without jitter', async () => { G.locals.traffic.calm(); G.cheats.run('kill'); for (let k = 0; k < 100 && !N()?.outside?.ready; k++) { await run(0.05); await new Promise((r) => setTimeout(r, 10)); } const f = G.flight, S = N().mark.pos; f.vel.set(0, 0, 0); f.place(f.pos.clone(), S.clone()); G.input.fake('KeyW', true); await run(25); const l = []; await run(3, 1 / 30, () => l.push(f.pos.distanceTo(S))); G.input.fake('KeyW', false); let turns = 0; for (let k = 2; k < l.length; k++) if ((l[k] - l[k - 1]) * (l[k - 1] - l[k - 2]) < 0 && Math.abs(l[k] - l[k - 1]) > 0.05) turns++; return { gap: F(N()?.outside?.gap?.(f.pos) ?? -1, 1), turns, speed: F(f.speed, 1) }; }); ok('no jitter', push.turns < 6);
    const tab = await go('tab', async () => { const seen = new Set(); for (let k = 0; k < 40; k++) { await tap('Tab'); if (G.flight.target) seen.add(G.flight.target.key); } return { odd: [...seen].filter((k) => k.startsWith('odd')), n: seen.size }; }); ok('Tab reaches it', tab.odd.length === 1);
    const helm = await go('at the helm', async () => { G.cheats.run('strange'); G.cheats.run('deathstar'); await run(1); const b = G.takeBridge(); await run(2); const { strangeKey } = await import('/src/universe/strange.ts'), m = G.markOf(strangeKey('kitchen')); await tap('Backspace'); const said = toasts().at(-1); G.travel(strangeKey('kitchen'), 'appear'); await run(3); return { b, mode: G.mode, said, far: F(G.command.ship.pos.distanceTo(m.pos), 0), g: F(G.strange.gap(G.command.ship.pos) ?? -1, 0) }; }); await look('audit-helm'); ok('the helm can go to it', helm.mode === 'helm' && helm.far < 200e3);
    const own = await go('and in by own ship', async () => { G.mode = 'foot'; G.board(); await run(0.5); return [G.mode, G.flight.mode]; });
    await page.evaluate(() => G.saveNow());
  },
  /** What it costs. */
async cost({ go }) {
    await camp(go); await go('cost', async () => { const out = {}, r = G.world.renderer, i = r.info, count = () => { i.autoReset = false; i.reset(); G.step(1e-5); const n = [i.render.calls, i.render.triangles]; i.autoReset = true; return n; };
      await run(3); await see(); face(foe());
      for (const [id, t] of [['orchard', 4], ['mirror', 2], ['song', 0.6], ['sleeper', 4], ['kitchen', 0.3], ['house', 0.4]]) { G.gifts.clear(); await use(id); let ms = 0, n = 0; const u = G.gifts.update.bind(G.gifts), d = G.gifts.draw.bind(G.gifts); G.gifts.update = (x) => { const a = performance.now(), q = u(x); ms += performance.now() - a; return q; }; G.gifts.draw = (x) => { const a = performance.now(); d(x); ms += performance.now() - a; n++; }; await run(t); delete G.gifts.update; delete G.gifts.draw; await see(); const on = count(), P = [...G.gifts.props], was = P.map((p) => [p.solid.parent, p.glow.parent]); P.forEach((p) => { p.solid.removeFromParent(); p.glow.removeFromParent(); }); const off = count(); P.forEach((p, k) => { was[k][0]?.add(p.solid); was[k][1]?.add(p.glow); }); out[id] = { whole: on, own: [on[0] - off[0], on[1] - off[1]], ms: F(ms / n) }; }
      return out; });
  },
  async whale({ go }) { await space(go); await go('cost', async () => { const i = G.world.renderer.info, count = () => { i.autoReset = false; i.reset(); G.step(1e-5); const n = [i.render.calls, i.render.triangles]; i.autoReset = true; return n; }; await use('animal'); for (let k = 0; k < 100 && !G.gifts.props.size; k++) { await run(0.05); await new Promise((r) => setTimeout(r, 20)); } let ms = 0, n = 0; const d = G.gifts.draw.bind(G.gifts); G.gifts.draw = (x) => { const a = performance.now(); d(x); ms += performance.now() - a; n++; }; await run(9); await see(); const on = count(); G.gifts.clear(); return { on, off: count(), ms: F(ms / n) }; }); },
  /** Saved inside, and opened again; and with friends along. */
  async reload({ kit, page, go, ok }) {
    const s = await strange(kit, 'kitchen'); await go('crew', async () => { G.cheats.run('crew'); G.save.purse.hands.slice(0, 2).forEach((h) => (h.party = true)); G.muster(); await run(0.5); }); await s.enter();
    await go('save', async () => { await run(2); G.saveNow(); return [G.save.address, G.save.strange, G.cabin.mates?.list?.length ?? null]; });
    await page.reload(); await page.waitForFunction(() => window.andromeda, null, { timeout: 180000 });
    const r = await go('again', async () => { const g = window.andromeda; g.start(false); for (let i = 0; i < 40; i++) { g.step(1 / 30); if (i % 10 === 0) await new Promise((q) => setTimeout(q, 5)); } return { mode: g.mode, inside: !!g.strange.inside, star: g.world.sys.star.name, strange: g.save.strange, sealed: !!g.world.sealed, party: g.save.purse.hands.filter((h) => h.party).length }; }); ok('back in the ship, in the same system', r.mode === 'ship' && !r.inside && !r.sealed && r.strange.kitchen?.includes('been'));
  },
};
export default async (page, shot, base, args) => {
  const kit = await play(page, shot, base), { go, look, ok, done } = kit;
  await page.evaluate(use0);
  for (const p of args.length ? args : ['cross']) { console.log(`-- ${p}`); await parts[p]({ kit, page, go, look, ok, shot }); }
  done();
};
