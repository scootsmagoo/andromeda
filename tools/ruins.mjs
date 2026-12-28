// Ruins and shrines. Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/ruins.mjs <what>
//   play [kind ...]             solves each sort of lock with the keys, goes down, opens things, fights, comes out
//   back                        going away and coming back, saving, getting in the ship, warping off mid-fight; and what it all costs
//   shrines [kind ...]          does what each sort of shrine asks
//   vaults [kind ...]           each sort of vault, and its keeper, in pictures
//   looks [layout[:type] ...]   every layout on a different sort of world, by day and by dusk
import { play } from './lib/play.mjs';
const TYPES = { halls: 'desert', court: 'terran', stair: 'barren', observatory: 'ice', archive: 'exotic', terraces: 'ocean' };
export default async (page, shot, base, args) => {
  const t = await play(page, shot, base), { go, look, ok, done } = t;
  await page.evaluate(() => {
    /** Turns the ruin we are at into another one: `name` ends in its layout, `kind` is the lock. */
    window.recast = async (layout, kind) => {
      const { RuinPlan } = await import('/src/universe/ruinplan.ts'), { PUZZLES } = await import('/src/universe/ruinpuzzle.ts'), { hash32 } = await import('/src/core/rng.ts');
      if (layout) S.name = S.name.replace(/\w+$/, layout[0].toUpperCase() + layout.slice(1));
      if (kind) while (PUZZLES[hash32(S.seed, 0x10c) % PUZZLES.length] !== kind) S.seed = (S.seed + 1) >>> 0;
      void RuinPlan; P.dispose(); G.field.places.delete(S.id); G.field.asked = 0;
      const n = await until(() => G.field.places.get(S.id)?.ready, 60); window.P = G.field.places.get(S.id); return n;
    };
    /** Seat metres of the ruin itself. */
    window.L = (x, y, z) => P.seat.global(x, y, z, new V());
    /** Puts the camera anywhere, looking at a spot, for one picture. */
    window.view = (from, to) => { const W = G.walker; W.pos.copy(from); W.vel.set(0, 0, 0); W.third = false; W.grounded = false; face(to); };
    /** Eye height is taken off, so that `from` is where the lens is. */
    window.eye = async (x, y, z, X, Y, Z) => { const f = L(x, y - 1.68, z), to = L(X, Y, Z), W = G.walker; const u = W.update; W.update = () => {}; view(f, to); G.armed.drawn && G.armed.draw(false, W); await see(); return () => { W.update = u; }; };
    window.L0 = (b, d) => { const e = new V(0, 1, 0).cross(d).normalize(); return e.multiplyScalar(60); };
    window.dusk = (v) => { hour(G.world.nearest, S.dir, v); };
  });
  await page.addStyleTag({ content: 'body.still .hud, body.still [class^=hud] { opacity: 0 !important }' });
  const photo = async (name, ...v) => { await page.evaluate(async (v) => { document.body.classList.add('still'); const back = await eye(...v); window.back = back; }, v); await shot(name); await page.evaluate(() => { window.back(); document.body.classList.remove('still'); }); };
  const mode = args[0] ?? 'looks', rest = args.slice(1);
  if (mode === 'looks') for (const w of rest.length ? rest : Object.keys(TYPES)) {
    const [layout, type = TYPES[layout]] = w.split(':');
    await go(`to a ${type} world`, (type) => site('ruin', { type, sun: 0.5 }), type);
    const n = await go(`build ${layout}`, async (l) => { const n = await recast(l); const m = []; P.root.traverse((o) => o.geometry && m.push(o.geometry.index.count / 3)); return { n, kind: P.plan.kind, Y: +P.plan.Y.toFixed(1), meshes: m.length, tris: m.reduce((a, b) => a + b, 0), pieces: P.plan.pieces.length }; }, layout);
    ok('built', !!n?.meshes);
    const Y = n.Y;
    await photo(`ruin-${layout}-far`, 170, Y + 30, 260, 0, Y + 10, 0);
    await photo(`ruin-${layout}-day`, 34, Y + 9, 52, 0, Y + 7, -10);
    await photo(`ruin-${layout}-door`, 3.4, Y + 2.4, 9, 0, Y + 4.4, -12);
    await page.evaluate(() => dusk(-0.02));
    await photo(`ruin-${layout}-dusk`, -30, Y + 5, 44, 0, Y + 8, -12);
    await page.evaluate(() => dusk(-0.5));
    await photo(`ruin-${layout}-night`, 2, Y + 2, 12, 0, Y + 4, -12);
  }
  // ---- Below
  await page.evaluate(() => {
    /** Leaves the lock solved and the door down, as if some other day. */
    window.unlock = async () => { P.plan.lock.finish(); await until(() => P.works.open >= 1 && P.vault.ready, 40); };
    /** Finds a way round whatever is in the middle of a vault, then walks it with the keys. */
    window.route = async (p, near, max) => {
      const T = G.field.inside.kit.plan.stone, W = G.walker, C = 0.5, k = (i, j) => i * 1000 + j, s = [Math.round(W.pos.x / C), Math.round(W.pos.z / C), W.pos.y], from = new Map([[k(s[0], s[1]), null]]), q = [s], v = new V(); let end = null;
      for (let n = 0; n < q.length && !end; n++) { const c = q[n], [i, j, y] = c; if (Math.hypot(i * C - p.x, j * C - p.z) < near + 0.15 && Math.abs(y - p.y) < 1.5) { end = c; break; }
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + a, J = j + b; if (from.has(k(I, J))) continue; v.set(I * C, y, J * C); T.collide(v, 0.42); if (Math.hypot(v.x - I * C, v.z - J * C) > 0.1) continue; const f = T.floor(I * C, y, J * C); if (!(Math.abs(f - y) < 0.65)) continue; from.set(k(I, J), c); q.push([I, J, f]); } }
      if (end) { const way = []; for (let c = end; c; c = from.get(k(c[0], c[1]))) way.unshift(c); for (const [n, c] of way.entries()) if (n % 3 === 0 || n === way.length - 1) await walk(new V(c[0] * C, c[2], c[1] * C), 0.6, 3); }
      return walk(p, near, end ? 3 : max);
    };
    window.below = async () => { const d = P.plan.down; G.walker.pos.copy(L(d.x, d.y + 0.1, d.z)); G.walker.vel.set(0, 0, 0); await run(0.3); await tap('KeyE'); await run(0.6); return !!G.field.inside; };
    window.revault = async (kind) => { const { VaultPlan, VAULTS } = await import('/src/universe/ruinvault.ts'), { hash32 } = await import('/src/core/rng.ts'); while (VAULTS[hash32(S.seed, 0x7a18) % 3] !== kind) S.seed = (S.seed + 1) >>> 0; void VaultPlan; };
    window.inside = async (x, y, z, X, Y, Z) => { const W = G.walker, u = W.update; W.update = () => {}; view(new V(x, y - 1.68, z), new V(X, Y, Z)); G.armed.drawn && G.armed.draw(false, W); await see(); return () => { W.update = u; }; };
  });
  const room = async (name, ...v) => { await page.evaluate(async (v) => { document.body.classList.add('still'); window.back = await inside(...v); }, v); await shot(name); await page.evaluate(() => { window.back(); document.body.classList.remove('still'); }); };
  if (mode === 'vaults') for (const kind of rest.length ? rest : ['nave', 'round', 'well']) {
    await go('there', (t) => site('ruin', { tier: t }), kind === 'nave' ? 1 : kind === 'round' ? 2 : 3);
    const n = await go(`vault ${kind}`, async (k) => { await revault(k); await recast(); await unlock(); const ok = await below(); const K = P.vault, m = []; K.root.traverse((o) => o.geometry && m.push(o.geometry.index.count / 3)); return { ok, kind: K.plan.kind, meshes: m.length, tris: m.reduce((a, b) => a + b, 0), calls: G.world.renderer.info.render.calls }; }, kind);
    ok('inside', n?.ok);
    await room(`vault-${kind}-in`, 0.6, 1.9, 2.4, 0, kind === 'well' ? 0 : 2.4, -14);
    await room(`vault-${kind}-mid`, ...(kind === 'nave' ? [3, 2, -14, -2, 2.2, -34] : kind === 'round' ? [-8, 2.4, -5, 2, 1, -16] : [-10.5, 2.6, -3, 3, -3.4, -15]));
    await room(`vault-${kind}-back`, ...(kind === 'nave' ? [-3.5, 3.4, -31, 1, 1.5, -10] : kind === 'round' ? [6, 1.9, -22, 0, 3, -10] : [2.5, -3, -17.6, -1, 0.5, -4]));
    if (n?.ok) {
      await go('wake it', async () => { const g = G.field.inside.guard; if (!g) return 'nobody'; g.wake(); await run(3.4); return g.state; });
      const at = await page.evaluate(() => { const g = G.field.inside.guard; return g ? [g.pose.x, g.pose.y, g.pose.z, g.pose.yaw] : null; });
      if (at) await room(`vault-${kind}-keeper`, at[0] + Math.sin(at[3] + 0.5) * 4.6, at[1] + 0.9, at[2] + Math.cos(at[3] + 0.5) * 4.6, at[0], at[1] + 0.2, at[2]);
    }
  }
  // ---- The whole of it, with the keys
  if (mode === 'play') for (const [n, kind] of (rest.length ? rest : ['order', 'beam', 'pitch', 'weights', 'rings']).entries()) {
    const tier = (n % 3) + 1;
    await go(`to a ruin, tier ${tier}`, (t) => site('ruin', { tier: t }), tier);
    await go('its lock', async (k) => { delete G.field.save().sites[G.field.key(S)]; await recast(null, k); G.pack.all.keystone && delete G.pack.all.keystone; return { kind: P.plan.kind, layout: P.plan.layout, tier: S.tier, steps: P.plan.lock.way().length }; }, kind);
    const r = await go(`solve ${kind}`, async () => {
      const K = P.plan.lock, t0 = G.time; let lost = 0, n = 0, wrong = 0;
      stand(L(0, 0, 21), L(0, 0, -10).sub(L(0, 0, 21))); G.walker.pos.copy(L(0, P.plan.Y + 0.1, 19)); await run(0.4);
      // A mistake first, to see that it can be put right.
      const seq = () => K.way()[0];
      while (!K.done && n++ < 60) {
        const i = seq(), it = K.items()[i], to = L(it.x, P.plan.Y, it.z);
        if (!(await walk(to, 1.7, 14))) { lost++; const e = L(it.x + (it.x > 0 ? -1.5 : 1.5), P.plan.Y + 0.1, it.z + 0.4); G.walker.pos.copy(e); G.walker.vel.set(0, 0, 0); }
        face(to); await run(0.1);
        const a = G.field.act; if (a?.key !== `lock${i}`) { wrong++; const e = to.clone().lerp(G.walker.pos, 0.35); e.setLength(L(0, P.plan.Y + 0.05, 0).length()); G.walker.pos.copy(e); await run(0.1); }
        await tap('KeyE'); await run(0.3);
      }
      return { done: K.done, presses: n, lost, wrong, secs: Math.round(G.time - t0) };
    });
    ok(`${kind} opens`, r?.done);
    await page.evaluate(async () => { G.walker.pos.copy(L(2.5, P.plan.Y + 0.1, 6)); face(L(0, P.plan.Y + 4, -12)); await run(2.4); });
    await look(`play-${kind}-open`);
    const d = await go('down', async () => { const t = await until(() => P.works.open >= 1 && P.vault.ready, 20); const a = await walk(L(0, P.plan.Y + 2.2, -11.6), 1.2, 12), b = await walk(L(P.plan.down.x, P.plan.Y, P.plan.down.z), 1.4, 8); await tap('KeyE'); await run(0.5); return { t, a, b, in: !!G.field.inside, toasts: toasts() }; });
    ok('walked in', d?.a && d?.b && d?.in);
    if (!d?.in) continue;
    const f = await go('fight', async () => {
      const R = G.field.inside, g = R.guard, W = G.walker; if (!g) return 'nobody in';
      await arm('carbine'); G.armed.kit.shield = 60; const first = R.kit.plan.chests[1] ?? R.kit.plan.chests[0];
      if (g.state === 'sleep') { const there = await route(new V(first.x, first.y, first.z), 1.9, 25); face(new V(first.x, first.y, first.z)); await run(0.1); const act = G.field.act?.key ?? null; await keep('KeyE', 1.2); await run(0.5); if (g.state === 'sleep') return { there, act, free: G.outdoors.free, at: W.pos.toArray(), first }; }
      const t0 = G.time, seen = {}; let low = 100, n = 0;
      // Somebody of middling skill: keeps their distance, runs round it, jumps when it sweeps, and shoots at the eye.
      const eye = new V();
      while (!g.dead && G.mode === 'foot' && G.time - t0 < 150) {
        seen[g.state] = (seen[g.state] ?? 0) + 1; g.body.spot(g.pose, g.pose.plate > 0.5 && g.state !== 'tell' ? 'body' : 'eye', eye);
        const d = Math.hypot(W.pos.x - g.pose.x, W.pos.z - g.pose.z), I = G.input;
        I.fake('Mouse0', d < 30 && !['wake', 'sleep'].includes(g.state)); I.fake('KeyS', d < 7); I.fake('KeyD', n % 60 < 30); I.fake('KeyA', n % 60 >= 30); I.fake('ShiftLeft', g.attack === 'lob' && g.state === 'act'); I.fake('Space', g.attack === 'sweep' && g.state === 'act' && n % 8 < 5);
        await run(0.1, 1 / 30, () => face(eye)); low = Math.min(low, G.armed.kit.hull); n++;
      }
      for (const k of ['Mouse0', 'KeyS', 'KeyD', 'KeyA', 'ShiftLeft', 'Space']) G.input.fake(k, false);
      await run(0.5);
      return { dead: g.dead, secs: Math.round(G.time - t0), low: Math.round(low), left: Math.round(g.hull), mode: G.mode, seen };
    });
    ok('it was stopped, or there was nobody', f === 'nobody in' || f?.dead);
    if (f?.mode === 'dead') { await page.evaluate(() => run(8)); continue; }
    const o = await go('open everything and read', async () => {
      const R = G.field.inside; if (!R) return null; const before = JSON.stringify(G.pack.all), out = [];
      G.armed.draw(false, G.walker);
      const go = async (x, y, z, key, secs) => { const p = new V(x, y, z); if (!(await route(p, 1.9, 25))) { G.walker.pos.copy(p).add(new V(0, 0.1, 1.6)); G.walker.vel.set(0, 0, 0); await run(0.2); out.push(`carried to ${key}`); } face(p); if (secs) await keep('KeyE', secs); else await tap('KeyE'); await run(0.3); };
      for (const [i, c] of R.kit.plan.chests.entries()) if (!R.kit.chests[i].open) await go(c.x, c.y, c.z, `chest${i}`, 1.2);
      if (R.guard) await go(R.guard.pose.x, R.guard.pose.y - 0.6, R.guard.pose.z, 'wreck', 1.2);
      const l = R.kit.plan.leaf; await go(l.x, l.y, l.z, 'leaf', 0); const page = G.hud.readP.textContent;
      return { open: R.kit.chests.every((k) => k.open), words: G.field.save().sites[G.field.key(S)], pack: G.pack.all, before, page, out };
    });
    ok('all of it opened and read', o?.open && o.words.some((w) => w.startsWith('leaf')));
    const u = await go('out', async () => { const R = G.field.inside; await route(R.deck.door.pos, 1.5, 40); if (G.walker.pos.distanceTo(R.deck.door.pos) > 2.3) G.walker.pos.copy(R.deck.door.pos); await run(0.2); await tap('KeyE'); await run(0.6); const g = P.sentry; await walk(L(0, P.plan.Y + 2.2, -10.5), 1.2, 9); await run(1); return { out: !G.field.inside, mode: G.mode, sentry: g?.state ?? 'none', toasts: toasts() }; });
    ok('back outside', u?.out && (u.sentry === 'none' || u.sentry !== 'sleep'));
    if (u?.sentry === 'none') continue;
    await page.evaluate(async () => { await run(2.5); const g = P.sentry; G.walker.pos.copy(L(3, P.plan.Y + 0.1, 5)); face(L(g.pose.x, g.pose.y, g.pose.z)); }); await look(`play-${kind}-sentry`);
    await go('and away', async () => { stand(L(0, 0, 100), L(0, 0, 1).sub(L(0, 0, 0))); await run(12); return { state: P.sentry.state }; });
  }
  // ---- Every weapon there is, and what each of its tricks looks like
  if (mode === 'fight') {
    await go('to a tier 3', () => site('ruin', { tier: 3 }));
    await go('a guard', async () => { await recast(); const p = P.plan; window.fresh = async () => { delete G.field.save().sites[G.field.key(S)]; await recast(); const g = P.sentry; G.walker.pos.copy(L(2, P.plan.Y + 0.1, 3)); G.walker.vel.set(0, 0, 0); g.wake(); await run(2.6); return g; }; return p.layout; });
    for (const what of ['sweep', 'slam', 'lob']) {
      const r = await go(what, async (what) => {
        const g = await fresh(), kit = G.armed.kit; kit.shield = 60; kit.hull = 100; G.armed.kit.safe = false; const E = { x: 0, y: 0, z: 0 }; Object.assign(E, G.walker ? P.seat.local(G.walker.pos, new V()) : {});
        if (what === 'slam') { G.walker.pos.copy(L(g.pose.x + 2.6, P.plan.Y + 0.1, g.pose.z + 1.5)); Object.assign(E, P.seat.local(G.walker.pos, new V())); }
        g.warn(what, E, Math.atan2(E.x - g.pose.x, E.z - g.pose.z), 1); await run(0.7); return { state: g.state, attack: g.attack };
      }, what);
      await page.evaluate(async () => { const g = P.sentry; face(L(g.pose.x, g.pose.y, g.pose.z)); G.save.third = G.walker.third = true; await see(); }); await shot(`fight-${what}-tell`);
      await page.evaluate(async (w) => { await until(() => P.sentry.state === 'act', 3); await run(w === 'sweep' ? 0.7 : w === 'lob' ? 0.45 : 0.1); await see(); }, what); await shot(`fight-${what}-act`);
      const h = await go('what it did', async () => { await run(1.6); return { state: P.sentry.state, shield: Math.round(G.armed.kit.shield), hull: Math.round(G.armed.kit.hull) }; });
      ok(`${what} hurts whoever stands there`, h && h.shield + h.hull < 158); void r;
    }
    const all = await page.evaluate(() => ARMS.map((a) => a.id));
    for (const id of rest.length ? rest : all) {
      const r = await go(id, async (id) => { const g = await fresh(), a = g.hull; G.armed.kit.safe = true; G.walker.pos.copy(L(g.pose.x + 5, P.plan.Y + 0.1, g.pose.z + 4)); await arm(id); const n = new V(); await shoot(() => { g.body.spot(g.pose, 'eye', n); return L(n.x, n.y, n.z); }, 3); await run(1.5); G.armed.kit.safe = false; return { took: Math.round(a - g.hull), frozen: +g.frozen.toFixed(1), burn: +g.burn.toFixed(1), state: g.state }; }, id);
      ok(`${id} does something`, r?.took > 15);
    }
    await go('blow it up', async () => { const g = await fresh(); G.walker.pos.copy(L(g.pose.x + 7, P.plan.Y + 0.1, g.pose.z + 5)); g.blow({ damage: 5e3, dir: new V(0, 0, 1), at: L(g.pose.x, g.pose.y, g.pose.z), punch: 5, how: 'blast', arm: ARMS[0] }); face(L(g.pose.x, g.pose.y, g.pose.z)); await until(() => g.dead, 5); await run(0.12); return g.state; });
    await page.evaluate(() => see()); await shot('fight-gone');
    const l = await go('fall', async () => { const g = await fresh(); G.armed.kit.hull = 5; G.armed.kit.shield = 0; g.hit(1, new V(0, 0, 1), 3); await run(0.5); const m = G.mode; await run(9); return { m, then: G.mode, state: P.sentry.state }; });
    ok('falls, and is carried off', l?.m === 'dead' && l.then !== 'dead');
  }
  if (mode === 'shrines') for (const [n, kind] of (rest.length ? rest : ['circle', 'song', 'bowl', 'lamps']).entries()) {
    await go('to a shrine', (o) => site('shrine', o), { type: ['terran', 'desert', 'ice', 'ocean'][n] });
    const b = await go(`a ${kind}`, async (k) => { const W = { circle: 'Circle', song: 'Stones', bowl: 'Shrine', lamps: 'Lamps' }[k]; S.name = S.name.replace(/\w+$/, W); if (k === 'circle') { const { ShrinePlan } = await import('/src/universe/shrineplan.ts'); while (new ShrinePlan(S.seed, S.name, S.tier, () => 0).gift !== 'relic') S.seed = (S.seed + 1) >>> 0; } P.dispose(); G.field.places.delete(S.id); G.field.asked = 0; await until(() => G.field.places.get(S.id)?.ready, 30); window.P = G.field.places.get(S.id); const m = []; P.root.traverse((o) => o.geometry && m.push(o.geometry.index.count / 3)); return { kind: P.plan.kind, gift: P.plan.gift, tris: m.reduce((a, b) => a + b, 0), Y: P.plan.Y }; }, kind);
    ok('there', b?.kind === kind);
    await photo(`shrine-${kind}-day`, 9, b.Y + 3.4, 14, 0, b.Y + 1.8, 0);
    const r = await go(`do ${kind}`, async (k) => {
      const p = P.plan, t0 = G.time, H = L(p.heart.x, p.heart.y, p.heart.z), to = async (s, near = 1.7) => { const q = L(s.x, s.y, s.z); if (!(await walk(q, near, 12))) { const e = L(s.x * 0.86, s.y + 0.2, s.z * 0.86 + 0.3); G.walker.pos.copy(e); G.walker.vel.set(0, 0, 0); await run(0.2); } face(q); await run(0.1); };
      G.pack.all.scrapmetal = 1; G.pack.all.iron = 2; delete G.pack.all.keystone; stand(L(0, 0, 13), L(0, 0, 0).sub(L(0, 0, 13)));
      if (k === 'circle') { await walk(L(0, p.heart.y, 0), 0.9, 20); await until(() => P.done, 12); }
      if (k === 'song') { await to(p.heart, 1.7); await tap('KeyE'); await run(4); await to(p.spots[(p.tune[0] + 1) % p.spots.length]); await tap('KeyE'); const wrong = P.step; for (const i of p.tune) { await to(p.spots[i]); await tap('KeyE'); await run(0.2); } void wrong; }
      if (k === 'bowl') { await to(p.heart, 1.3); await keep('KeyE', 1.1); }
      if (k === 'lamps') for (const s of p.spots) { await to(s, 1.9); await tap('KeyE'); }
      await run(0.6); const F = G.field.save();
      return { done: P.done, secs: Math.round(G.time - t0), toasts: toasts(), boon: F.boon ?? null, read: G.hud.readT.textContent, seen: Object.entries(F.sites).filter(([, w]) => w.length === 1 && w[0] === 'seen').length };
    }, kind);
    ok(`${kind} is content`, r?.done);
    await page.evaluate(async () => { await run(2.5); });
    if (b.gift === 'relic') ok('and gives up its box', await page.evaluate(async () => { const q = P.box.at; await walk(L(q.x, q.y, q.z), 1.8, 10); await keep('KeyE', 1); await run(0.3); return P.box.open; }));
    await page.evaluate(() => dusk(-0.12)); await photo(`shrine-${kind}-dusk`, -7, b.Y + 2.4, 12, 0, b.Y + 2, 0);
    if (r?.boon) await go('the blessing holds', async () => { const f = G.walker; f.fuel = 1; const t0 = G.time; G.input.fake('Space', true); let t = 0; await run(0.1); while (f.fuel > 0.02 && t < 12) { await run(0.1); t += 0.1; } G.input.fake('Space', false); return { kind: G.field.save().boon?.kind, jets: +t.toFixed(1), t0 }; });
  }
  if (mode === 'back') {
    await go('to a tier 2', () => site('ruin', { tier: 2 })); await go('recast', () => recast());
    const cost = await go('cost', async () => {
      await run(3); G.walker.pos.copy(L(2, P.plan.Y + 0.1, 14)); face(L(0, P.plan.Y + 3, -12)); await see(); const R = G.world.renderer, n = () => { G.step(1e-5); return R.info.render.calls; };
      const a = n(); P.root.visible = false; const b = n(); P.root.visible = true; const u = P.update.bind(P); let ms = 0, k = 0, worst = 0; P.update = (d, c) => { const t = performance.now(); u(d, c); const q = performance.now() - t; ms += q; worst = Math.max(worst, q); k++; }; await run(4); P.update = u;
      return { calls: a - b, all: a, ms: +(ms / k).toFixed(3), worst: +worst.toFixed(2) };
    });
    ok('cheap enough', cost?.ms < 1.5 && cost.calls < 130);
    const r = await go('open, take one, come away and back', async () => {
      await unlock(); await below(); const R = G.field.inside; R.guard?.bury(); const c = R.kit.plan.chests[1]; G.walker.pos.set(c.x * 0.86, c.y + 0.05, c.z); await run(0.2); face(new V(c.x, c.y, c.z)); await keep('KeyE', 1.2); G.walker.pos.copy(R.deck.door.pos); await run(0.2); await tap('KeyE'); await run(0.4);
      const words = [...G.field.save().sites[G.field.key(S)]], lamps = G.world.nearest.lamps.length, cleared = G.world.nearest.cleared.length, fx = G.world.fx.children.length, id = S.id, dir = S.dir.clone(), b = G.world.nearest, away = L(3000, 0, 0);
      stand(away, L(1, 0, 0).sub(L(0, 0, 0))); await run(3); const gone = !G.field.places.has(id), left = [lamps - b.lamps.length, cleared - b.cleared.length, fx - G.world.fx.children.length];
      stand(dir.clone().multiplyScalar(b.def.radius + S.h).add(L0(b, dir)), dir); await until(() => G.field.places.get(id)?.ready, 30); window.P = G.field.places.get(id); await run(1.5);
      await until(() => P.vault.ready, 20); await below(); const q = G.field.inside.kit.chests.map((k) => k.open);
      return { words, gone, left, open: P.works.open, off: P.plan.doorSolid.off, chests: q };
    });
    ok('it was thrown away, and remembered', r?.gone && r.open === 1 && r.off && r.chests[1] && !r.chests[0]);
    const w = await go('saved and read back', async () => { const { purse } = JSON.parse(JSON.stringify(G.save)); return { same: JSON.stringify(purse.field) === JSON.stringify(G.field.save()), n: Object.keys(purse.field.sites).length }; });
    ok('in the save', w?.same && w.n > 0);
    const key = await go('a keystone does for any lock', async () => {
      const R = G.field.inside; if (R) { G.walker.pos.copy(R.deck.door.pos); await run(0.2); await tap('KeyE'); await run(0.4); }
      delete G.field.save().sites[G.field.key(S)]; await recast(); G.pack.all.keystone = 1; const q = P.plan.socket; G.walker.pos.copy(L(0, P.plan.Y + 0.1, 6)); G.walker.vel.set(0, 0, 0); await run(0.3); await walk(L(0, P.plan.Y + 2.2, -10.4), 1, 10); await walk(L(q.x, P.plan.Y + 2.2, q.z + 0.9), 0.8, 5); face(L(q.x, q.y, q.z)); await run(0.1);
      const act = G.field.act?.label ?? null; await keep('KeyE', 2.2); await until(() => P.works.open >= 1 && P.vault.ready, 20); const left = G.pack.all.keystone ?? 0; return { act, left, at: P.seat.local(G.walker.pos, new V()).toArray(), q, open: P.works.open, in: await below() };
    });
    ok('the keystone opened it, and stayed there', key?.open === 1 && key.left === 0 && key.in);
    const h = await go('home from inside', async () => { const n = G.world.fx.children.length; G.board(); await run(1.5); const lampN = G.world.self.uLampN.value; return { mode: G.mode, inside: !!G.field.inside, n, now: G.world.fx.children.length, lampN }; });
    ok('in the ship, and the lights went off down there', h && h.mode !== 'foot' && !h.inside && h.lampN === 0);
    const z = await go('gone in the middle of it', async () => { G.arrive({ ...G.world.sys.star }, 1); await run(1); return { mode: G.mode, places: G.field.places.size }; });
    ok('nothing left behind', z && !z.error);
  }
  done();
};
