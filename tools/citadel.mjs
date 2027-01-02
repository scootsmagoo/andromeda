// Walks about in the city inside a death star with nobody at the keys. Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/citadel.mjs [part ...]
// Parts: hall throne rooms armada talk back
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const part = (p) => !args.length || args.includes(p), { go, look, ok, done } = await play(page, shot, base);
  const got = await go('aboard', async () => {
    const g = G, t0 = performance.now(); g.cheats.run('deathstar bridge'); await until((q) => q.mode === 'helm', 30); await until((q) => q.command.ship.complete && q.command.ship.fleet.length, 200);
    window.S = g.command.ship; window.lift = async (n) => { const s = S.lifts.find((l) => l.name === n); g.ride(s); await run(1); await until((q) => q.command.ship.zone === s.zone, 5); await run(1.5); return [S.zone, s.name]; };
    /** The camera anywhere in a hall, looking anywhere: hall axes. */
    window.film = async (at, to, fov = 62) => {
      const o = S.zone === 'armada' ? [0, -2400, 1500] : [0, -2400, 0], w = (p) => S.toWorld(new V(p[0] + o[0], p[1] + o[1], p[2] + o[2]), new V()), place = g.placeCamera.bind(g);
      g.placeCamera = (...a) => { place(...a); const e = w(at), q = w(to), M = new (Object.getPrototypeOf(g.world.camera.matrix).constructor)(); g.camPos.copy(e); g.camQuat.setFromRotationMatrix(M.lookAt(e, q, new V(0, 1, 0).applyQuaternion(S.quat))); g.world.camera.fov = fov; g.world.camera.updateProjectionMatrix(); };
      await run(1.6); g.fade = 1; g.world.draw = Object.getPrototypeOf(g.world).draw.bind(g.world); g.step(1 / 30); g.step(1 / 30); g.world.renderer.getContext().finish();
      const i = g.world.renderer.info.render; delete g.placeCamera; return [i.calls, i.triangles];
    };
    return [g.mode, S.complete, S.fleet.length, S.lifts.map((l) => l.name), Math.round(performance.now() - t0)];
  });
  ok('aboard, and the city is built', got[1] && got[2] === 12 && ['Citadel', 'Throne', 'Armada'].every((n) => got[3].includes(n)));
  await go('get up', async () => { await tap('KeyE'); await until((q) => q.mode === 'foot', 10); await run(1); return [G.mode, S.zone]; });
  const film = async (name, at, to, fov) => { await go(name, (a) => film(...a), [at, to, fov ?? 62]); await shot(name); };
  if (part('hall')) {
    const r = await go('lift', () => lift('Citadel')); ok('the lift goes down to the city', r[0] === 'citadel');
    await look('c1-arrive');
    await film('c2-avenue', [0, 7, 214], [0, 40, -200], 66); await film('c3-high', [40, 74, 170], [-8, 26, -200], 66); await film('c4-ranks', [6.5, 1.8, 104], [12, 1.5, 100], 60); await film('c5-shaft', [-30, 30, 60], [10, 50, 292], 66); await film('c6-street', [111, 2, 200], [112, 14, -60], 70);
  }
  if (part('throne')) {
    const r = await go('throne', () => lift('Throne')); ok('and up to the throne', r[0] === 'citadel');
    await look('t1-lift'); await film('t2-balcony', [-7, 51, -276], [6, 36, -100], 74); await film('t3-throne', [3.4, 48.4, -262], [-0.6, 49.6, -284], 64); await film('t4-tower', [0, 5, -130], [0, 64, -290], 78);
    await film('t5-over', [-30, 58, -240], [20, 10, 60], 70);
  }
  if (part('rooms')) {
    await go('lift', () => lift('Citadel'));
    for (const [n, s, z] of [['armoury', -1, -191], ['cells', -1, -100], ['mess', -1, 0], ['barracks', -1, 100], ['stores', -1, 191], ['signals', 1, -191], ['market', 1, -100], ['infirmary', 1, 0], ['foundry', 1, 191]]) await film(`r-${n}`, [s * 49, 2.6, z + 7], [s * 68, 2.4, z - 3], 66);
  }
  if (part('armada')) {
    const r = await go('armada', () => lift('Armada')); ok('and to the ships', r[0] === 'armada');
    await look('a1-arrive'); await film('a2-lane', [0, 12, -190], [0, 14, 240], 66); await film('a3-doors', [-70, 24, 60], [40, 16, 255], 66); await film('a4-berth', [20, 2, 130], [60, 9, 100], 66); await film('a5-racks', [84, 14, -60], [160, 30, 10], 66); await film('a6-space', [0, 3, 200], [0, 22, 260], 72);
  }
  if (part('talk')) {
    await go('lift', () => lift('Citadel'));
    const t = await go('talk', async () => { const out = [], P = G.locals.people; for (const s of P.souls.slice(0, 5)) { const r = P.talk(s.seed, 0); out.push(`${r.name}: ${r.line}`); } return [P.souls.length, out]; });
    ok('there are people to talk to', t[0] > 100 && t[1].every((l) => l.length > 12));
    const k = await go('counter', async () => { const o = S.posts.find((p) => p.role === 'arms' && p.pos.y < -2000); G.walker.pos.copy(o.front); await run(1); await tap('KeyE'); await run(0.5); const d = [...document.querySelectorAll('.desk-big')].some((e) => e.offsetParent), q = G.talk.isOpen; return [d, q, prompts()]; });
    await look('k1-counter'); ok('the armourer will see you now', k[0] || k[1]); await go('close', async () => { await tap('Escape'); await run(0.5); return G.mode; });
    const w = await go('walk', async () => { await lift('Citadel'); const z = G.walker.pos.z; await keep('KeyW', 6); return [z, G.walker.pos.z, G.walker.pos.y]; }); ok('there is room to walk', Math.abs(w[1] - w[0]) > 15);
  }
  if (part('back')) { const b = await go('back', () => lift('Bridge')); ok('and home again', b[0] === 'bridge'); await look('z1-bridge'); }
  done();
};
