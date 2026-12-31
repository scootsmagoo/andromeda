// The House of Six Downs. `node tools/shot.mjs tools/strange-house.mjs <parts>`: look (views of the hall), out (from the ship), and the steps of the story.
import { play } from './lib/play.mjs';
import { strange } from './strange.mjs';
export default async (page, shot, base, args) => {
  const kit = await play(page, shot, base), { go, look, ok, done } = kit, want = args.length ? args : ['look'], has = (p) => want.includes(p);
  const s = await strange(kit, 'house');
  await page.evaluate(() => {
    /** On floor k, at x z in its own axes, looking at another spot on it. */
    window.spot = async (k, x, z, fx, fz, pitch = 0, h = 0) => { const { out, H } = await import('/src/game/strange/house/plan.ts'), W = G.walker, r = R(); r.ground.set(k); W.pos.set(...out(k, [x, h - H, z])); W.vel.set(0, 0, 0); W.fwd.set(...out(k, [fx - x, 0, fz - z])).normalize(); W.face.copy(W.fwd); W.pitch = pitch; await run(0.5); return `${W.pos.toArray().map((v) => F(v, 1))} ${r.sub}`; };
    window.info = () => ({ calls: G.world.renderer.info.render.calls, tris: G.world.renderer.info.render.triangles, geos: G.world.renderer.info.memory.geometries, tex: G.world.renderer.info.memory.textures });
  });
  if (has('out')) { await look('out-far'); }
  // Each part starts as if the ones before it had been played.
  const SO = { b: ['met0', 'c0', 'met1', 'bun', 'wardrobe', 'c1', 'met2', 'lkey', 'c2', 'met3', 'wkey'], c: ['met0', 'c0', 'met1', 'bun', 'wardrobe', 'c1', 'met2', 'lkey', 'c2', 'met3', 'wkey', 'clock', 'c3', 'met4', 'cord', 'piano', 'wound', 'c4', 'met5', 'cordfit', 'gong', 'c5', 'lamp'], d: ['met0', 'c0', 'met1', 'bun', 'wardrobe', 'c1', 'met2', 'lkey', 'c2', 'met3', 'wkey', 'clock', 'c3', 'met4', 'cord', 'piano', 'wound', 'c4', 'met5', 'cordfit', 'gong', 'c5', 'lamp', 'parcel', 'cloth'] }, from = ['b', 'c', 'd'].find(has); if (from && !has('a')) await go('so far', (l) => { for (const w of l) G.strange.near.c.done(w); return l.length; }, SO[from]);
  const r = await s.enter(); ok('inside', r?.mode === 'foot' && !!r.name);
  await go('bake', async () => { let n = 0; const t = performance.now(); while (R().faces.some((f) => f.uBaked.value < 1) && n++ < 4000) { await run(0.1); await new Promise((q) => setTimeout(q, 1)); } return [n, F(performance.now() - t, 0)]; });
  if (has('look')) {
    const views = (process.env.V ?? 'a b c d e f').split(' '), all = { a: [0, 0, -19.5, 0, 0, 0.12], b: [0, 9, 5, 14, 12, 0.05], c: [0, -20, 20, 0, 0, 0.35], d: [3, 0, -19.5, 0, 0, 0.3], e: [1, 6, -16, 0, 0, 0.25], f: [0, 14.8, -8, 12, 10, 0.0, 9], g: [0, -4, -4, -18, -18, 0.1], h: [4, 0, 18, 0, 0, 0.3], i: [5, 0, 18, -10, 0, 0.4], j: [2, 16, 18, 0, 0, 0.2], k: [0, -14, 0, -22, 0, 0.1] };
    for (const v of views) { await go(v, (a) => spot(...a), all[v]); await look(`in-${v}`); } await go('cost', () => info());
  }
  // ---- Playing it. Everything is done with keys: W to walk, E for whatever is offered, number keys to talk.
  await page.evaluate(async () => {
    const { along, ARC, LEG, ROUND, out, H, home, FLOORS } = await import('/src/game/strange/house/plan.ts'), W = () => G.walker;
    Object.assign(window, { P: { along, ARC, LEG, ROUND, out, H, home, FLOORS } });
    window.has = (w) => G.strange.near.c.has(w);
    /** Walks along the carpet with W, turning the head and nothing else. */
    window.carpet = async (from, to) => { const w = W(); let s = from, t = 0, low = 1, stuck = 0; const q = along(from); if (w.pos.distanceTo(new V(...q.p)) > 3) { const r = R(); r.ground.set(q.floor); w.pos.set(...q.p); w.vel.set(0, 0, 0); } G.input.fake('KeyW', true); while (s < to && t < 60) { const a = along(s + 1.6), d = new V(...a.p).sub(w.pos), u = R().up(w.pos, new V()); d.addScaledVector(u, -d.dot(u)).normalize(); w.fwd.copy(d); w.pitch = 0; await run(1 / 15); t += 1 / 15; let best = 1e9, bs = s; for (let x = s; x < s + 2.4; x += 0.1) { const e = new V(...along(x).p).distanceTo(w.pos); if (e < best) { best = e; bs = x; } } if (bs - s < 0.01) stuck++; s = bs; low = Math.min(low, R().up(w.pos, new V()).dot(new V(...along(s).up))); if (best > 2.3) { G.input.fake('KeyW', false); return `lost it at ${F(s)} by ${F(best)}`; } } G.input.fake('KeyW', false); await run(0.2); return s >= to ? `to the ${R().sub} in ${F(t, 1)} s, up within ${F(low, 3)}` : `stuck at ${F(s)} after ${F(t)}`; };
    /** Goes and stands by whatever `key` is, on foot from where it is offered, and holds E as long as it asks. */
    window.use = async (key, secs = 0) => { const r = R(), w = W(); let a = null; const all = () => { const o = []; for (const p of [w.pos]) o.push(...r.acts(p)); return o; }; a = all().find((x) => x.key === key); if (!a) return `no ${key} here: ${all().map((x) => x.key)}`;
      const u = r.up(w.pos, new V()), d = w.pos.clone().sub(a.pos); d.addScaledVector(u, -d.dot(u)); if (d.lengthSq() < 0.01) d.copy(w.fwd); const l = Math.min(d.length(), a.reach * 0.7); w.pos.copy(a.pos).addScaledVector(u, r.height(w.pos) - a.pos.dot(u) * 1).addScaledVector(d.normalize(), l); w.pos.addScaledVector(u, 0); const h = r.floor(w.pos); r.setHeight(w.pos, h > -900 ? h : r.height(w.pos)); w.fwd.copy(d).negate(); w.pitch = -0.1; await run(0.3); const on = G.strange.act; if (on?.key !== key) return `offered ${on?.key ?? 'nothing'} and not ${key}`; const say = prompts(); if (on.off) return `off: ${on.off}`; if (on.hold) await keep('KeyE', on.hold + 0.3); else await tap('KeyE'); await run(0.2 + secs); return say; };
    /** Picks what to say by its words. */
    window.pick = async (what) => { const b = [...document.querySelectorAll('.talk button, .talk-opt, [class*=talk] button')].find((e) => e.textContent.includes(what)); if (!b) return `nobody can say ${what}`; b.click(); await run(0.1); return true; };
    window.on = async (k, x, z, h = 0) => { const w = W(), r = R(); r.ground.set(k); w.pos.set(...out(k, [x, h - H, z])); w.vel.set(0, 0, 0); w.fwd.set(...out(k, [0.6, 0, 0.8])); w.face.copy(w.fwd); await run(0.15); };
    window.chat = async (k, ...say) => { const p = R().folk.at[k], q = home(k, p.toArray()); await on(k, q[0] - 1.6, q[2] - 0.6); const r = [await use(`talk${k}`)]; for (const s of say) r.push(await pick(s)); if (G.talk.isOpen) await pick('I should get on'); await run(0.2); return r; };
    window.goal = () => R().goal().step;
    window.pull = async (k) => { await on(k, 6.6, 7.2); const r = await use('cord'); await until(() => !R().works.movers.some((m) => m.go), 6); await run(0.4); return r; };
    window.floor = () => R().ground.down;
  });
  const cost = () => go('cost', () => info());
  if (has('a')) {
    // Green, Rose and Yellow: the carpet, the wardrobe and the wheel.
    await go('walk from the door', async () => { await keep('KeyW', 2.5); return [W1(), goal()]; function W1() { return G.walker.pos.toArray().map((x) => F(x, 1)); } });
    await go('too soon', async () => { await carpet(20, P.ARC - 2); return use('roll'); });
    await go('Perpetua', () => chat(0, 'How do I get to the others?', 'And then dinner?')); ok('met', await go('met', () => has('met0')));
    await go('push', async () => { await carpet(20, P.ARC - 2); return [await use('roll'), goal()]; }); await look('p-roll'); await go('it goes', () => run(6)); ok('out', await go('c0', () => has('c0')));
    ok('up the wall', (await go('up', () => carpet(P.ARC - 3, P.LEG + 6)))?.startsWith('to the Rose')); await look('p-rose');
    await go('Odile', () => chat(1, 'What are the cords for?', 'So if I pull the green one?')); await go('bun', () => chat(1, 'Something smells good', 'Thank you')); await look('p-odile');
    await go('blocked', async () => { await carpet(P.LEG + 20, P.LEG + P.ARC - 2.6); return use('roll'); }); await look('p-wardrobe');
    await go('green cord', async () => { await on(0, 6.6, 7.6); await run(0.2); return goal(); }); await look('p-cord'); ok('fell', await go('pull', async () => { const r = await pull(0); return has('wardrobe') && r; }));
    await go('push 1', async () => { await carpet(P.LEG + 20, P.LEG + P.ARC - 2.6); const r = await use('roll'); await run(6); return [r, goal()]; }); ok('to yellow', (await go('up', () => carpet(P.LEG + P.ARC - 3, 2 * P.LEG + 6)))?.startsWith('to the Yellow'));
    await look('p-yellow'); await go('Hespera', () => chat(2, 'How does the wheel work?')); await go('key', () => chat(2, 'Have you got a tablecloth?', 'Thank you')); await go('cord', () => pull(2)); await look('p-water'); await go('wheel', () => run(7)); ok('wheel', await go('c2', () => has('c2')));
    ok('to blue', (await go('up', () => carpet(2 * P.LEG + 20, 3 * P.LEG + 6)))?.startsWith('to the Blue')); await look('p-blue'); await go('Anselm', () => chat(3, 'Where is your clock?', 'What will catch it?')); await go('key', () => chat(3, 'What is that key for?', 'I know just the person')); await cost();
  }
  if (has('b')) {
    await go('wait', () => run(3));
    await go('hint', async () => { await on(3, 6.6, 7.6); return [goal(), R().works.hints(G.walker.pos)]; }); await look('p-dots');
    ok('clock', await go('clock', async () => { const o = []; for (const k of [1, 2, 3]) o.push(await pull(k)); return has('clock') || [o, R().works.loose?.p.toArray()]; }) === true); await go('strikes', () => run(10)); await look('p-clock');
    ok('to amber', (await go('up', () => carpet(3 * P.LEG + 20, 4 * P.LEG + 6)))?.startsWith('to the Amber')); await go('Tobias', () => chat(4, 'Your piano is in the kitchen')); await go('cord', () => chat(4, 'spare bell cord', 'Thank you')); await look('p-amber');
    await go('board', async () => { await on(4, 10, 12.6); return use('board'); }); await look('p-board'); ok('piano', await go('piano', async () => { const o = []; if (!G.talk.isOpen) await use('board'); for (const f of ['Amber', 'Yellow', 'Blue', 'Rose', 'Amber']) { if (!G.talk.isOpen) { await on(4, 10, 12.6); await use('board'); } o.push(await pick(`${f} floor`)); await until(() => !R().works.movers.some((m) => m.go), 6); await run(0.3); } return has('piano') || [o, R().works.loose?.p.toArray()]; }) === true); await look('p-piano');
    await go('wind', async () => { await on(4, 11, 14.5); return [await use('wind'), goal()]; }); await go('push', async () => { await run(2); await carpet(4 * P.LEG + 20, 4 * P.LEG + P.ARC - 2.6); return use('roll', 6); }); ok('to violet', (await go('up', () => carpet(4 * P.LEG + 20, 5 * P.LEG + 6)))?.startsWith('to the Violet')); await look('p-violet');
    await go('Pim', () => chat(5, 'What happened to your cord?')); await go('lamp', () => chat(5, 'What is that light', 'Thank you, Pim')); await go('tie', async () => { await on(5, 6.6, 7.6); return use('fit'); });
    ok('ball', await go('ball', async () => { const o = []; for (const f of ['Blue', 'Amber', 'Violet']) { await on(5, 10, 12.6); await use('board'); o.push(await pick(`${f} floor`)); await until(() => !R().works.movers.some((m) => m.go), 6); await run(0.3); } return has('gong') || [o, R().works.loose?.p.toArray()]; }) === true); await look('p-gong'); await go('home', () => run(9)); ok('all round', await go('c5', () => has('c5'))); await go('walk home', () => carpet(5 * P.LEG + 20, 6 * P.LEG + 5)); await cost();
  }
  if (has('c')) {
    await go('rooms', () => until(() => R().doors.built, 30)); await go('goal', () => goal());
    /** Along a bridge with W, in at the door and out at the other side of it. */
    const through = (k, secs) => go(`door ${k}`, async ([k, secs]) => { await on(k, 14.8, 17, 9); G.walker.fwd.set(...P.out(k, [0, 0, 1])); G.walker.pitch = 0; const log = []; G.input.fake('KeyW', true); for (let t = 0; t < secs; t += 0.25) { await run(0.25); log.push(`${R().where}${R().ground.down}`); } G.input.fake('KeyW', false); await run(0.3); return [log.join(' '), G.walker.pos.toArray().map((x) => F(x, 1)), G.strange.act?.off ?? '']; }, [k, secs]);
    await go('bridge', async () => { await on(2, 14.8, 14, 9); G.walker.fwd.set(...P.out(2, [0, 0, 1])); await run(0.5); }); await look('p-door'); await go('nearer', async () => { await keep('KeyW', 1.0); }); await look('p-door2');
    ok('stair', (await through(2, 3))?.[0].includes('stair')); await look('p-stair'); await go('over the edge', async () => { G.walker.pos.set(3.5, 0, 5.5); G.walker.fwd.set(-1, 0, 0.0); G.walker.pitch = -0.9; await run(0.3); }); await look('p-stair2');
    await go('up two flights', async () => { G.walker.pos.set(4.7, 0, 4.7); G.input.fake('KeyW', true); const y = []; for (const [x, z] of [[-4.7, 4.7], [-4.7, -4]]) { for (let i = 0; i < 60 && Math.hypot(G.walker.pos.x - x, G.walker.pos.z - z) > 0.7; i++) { G.walker.fwd.set(x - G.walker.pos.x, 0, z - G.walker.pos.z).normalize(); await run(0.1); } y.push(F(G.walker.pos.y)); } G.input.fake('KeyW', false); return y; }); await look('p-man'); await go('swap', async () => { const r = [await use('man'), await pick('I have come for the parcel'), await pick('Swap you')]; if (G.talk.isOpen) await tap('Escape'); return [r, has('parcel')]; });
    await go('round and round', async () => { const seen = []; G.input.fake('KeyW', true); for (const [x, z] of [[4.7, -4.7], [4.7, 4.0], [-4.7, 4.7], [-4.7, -4.7]]) { for (let i = 0; i < 60 && Math.hypot(G.walker.pos.x - x, G.walker.pos.z - z) > 0.7; i++) { G.walker.fwd.set(x - G.walker.pos.x, 0, z - G.walker.pos.z).normalize(); await run(0.1); } seen.push(F(G.walker.pos.y)); } G.input.fake('KeyW', false); return seen; });
    await go('fall', async () => { G.walker.pos.set(0, 2, 0); const s = []; for (let i = 0; i < 10; i++) { await run(0.6); s.push(F(G.walker.pos.y, 1)); } return [s, G.walker.grounded, toasts()]; });
    await go('out again', async () => { G.walker.pos.set(4.7, 0, 5); G.walker.fwd.set(0, 0, 1); G.walker.pitch = 0; await keep('KeyW', 2.6); return [R().where, R().ground.down, G.walker.pos.toArray().map((x) => F(x, 1))]; }); await look('p-back');
    ok('linen', (await through(4, 3))?.[0].includes('linen')); await look('p-linen'); await go('to the carpet', async () => { G.walker.pos.set(-4, 0, 46); G.walker.fwd.set(1, 0, 0); await run(0.3); }); await look('p-linen2');
    await go('over', async () => { G.input.fake('KeyW', true); const o = []; for (let i = 0; i < 130 && !(R().ground.down === 3 && G.walker.pos.x < -2.4); i++) { await run(0.1); if (i % 12 === 0) o.push(`${R().ground.down}:${G.walker.pos.toArray().map((x) => F(x, 0))}`); } G.input.fake('KeyW', false); await run(0.2); return o; }); await look('p-chest'); ok('cloth', await go('cloth', async () => { await use('chest'); return has('cloth'); }));
    await go('back', async () => { R().ground.set(0); G.walker.pos.set(0, 0, 3); G.walker.vel.set(0, 0, 0); G.walker.fwd.set(0, 0, -1); await keep('KeyW', 2.4); return [R().where, R().ground.down]; });
    await go('blue bolt', async () => { await on(3, 14.8, 19.8, 9); G.walker.fwd.set(...P.out(3, [0, 0, 1])); return use('door01'); }); ok('blue to green', (await through(3, 3))?.[0].endsWith('hall0')); await look('p-corridor'); await cost();
  }
  if (has('d')) {
    await go('bake', () => until(() => R().doors.built, 30)); await go('goal', () => goal());
    await go('winder', async () => { await carpet(2, 6); await run(0.2); }); await look('p-table0'); await go('wind it', () => use('wind')); for (const [i, t] of [1.6, 4, 4.4, 4].entries()) { await go('round', (t) => run(t), t); await look(`p-feast${i}`); }
    ok('over', await go('over', async () => { await until(() => !R().held, 12); await run(2); return has('over') && has('table'); })); await look('p-after'); await go('sit', async () => { await on(0, -10, 4); const c = R().dinner.chair(); G.walker.pos.copy(c).add(new V(0.8, 0, 0.8)); await run(0.2); return [await use('chair'), R().held]; }); await go('a while', () => run(3)); await look('p-seat'); await go('up', async () => { await run(1); await tap('KeyE'); await run(1.6); return [R().held, G.walker.pos.toArray().map((x) => F(x, 1))]; }); await go('through the table?', async () => { await carpet(1, 5); const w = G.walker; await keep('KeyW', 0.5); return w.pos.toArray().map((x) => F(x, 1)); });
    await cost();
  }
  if (has('e')) {
    // Guns, first person, dying, leaving and coming back.
    await go('gun', async () => { await on(0, 8, 5); await arm('pistol'); const p = R().folk.at[0].clone().add(new V(0, 1.1, 0)); await shoot(() => p, 1.2); return [toasts(), document.querySelector('.hud-caption, [class*=shout]')?.textContent]; }); await look('p-gun'); await go('first person', () => spot(2, 0, 10, 14, 12, 0.05)); await look('p-first');
    await go('die', async () => { await on(1, 5, 5); G.armed.kit.hull = 0.1; G.strange.near.c.hurt(500); await run(4); return [G.mode, !!R(), R()?.where, floor(), G.walker?.pos.toArray().map((x) => F(x, 1))]; });
    const o = await go('leave', async () => { G.save.third = true; put(R().door.pos.clone(), R().door.face.clone()); await run(0.4); const say = prompts(); await tap('KeyE'); await run(1.5); return { say, mode: G.mode, inside: !!R(), lamps: G.world.self.uLampN.value, ...info() }; }); ok('left', o?.mode === 'ship' && !o.inside);
    for (let i = 0; i < 2; i++) { await s.enter(); await go('settle', () => run(4)); await go('again', async () => { const say = goal(), r = info(); put(R().door.pos.clone(), R().door.face.clone()); await run(0.4); await tap('KeyE'); await run(1.5); return [say, r, info()]; }); }
  }
  done();
};
