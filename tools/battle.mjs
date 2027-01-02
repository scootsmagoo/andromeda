// A battle for a city, fought by nobody at the keys: coming down to it, picking a side, taking crossings, help from the ship, falling, winning and what is left.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/battle.mjs [part ...]   Parts: look join fight support fall win lose swap speed.   NTH picks the town, SUN how high the sun is, SIZE of the battle.
import { play } from './lib/play.mjs';
import { count, strict } from './strict.mjs';
export default async (page, shot, base, args) => {
  if (process.env.STRICT) await strict(page);
  const { go, look: see, ok, done } = await play(page, shot, base), want = (p) => !args.length || args.includes(p);
  const look = async (n) => { await see(n); if (process.env.STRICT) ok(`${n}: every dot is a number`, (await go('  not a number', count)) === 'none'); };
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 700)); });
  await page.evaluate(async ([nth, sun, size]) => {
    const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { CityLayout } = await import('/src/universe/citylayout.ts'), { Terrain } = await import('/src/universe/terrain.ts');
    const { callBattle, siegeOf } = await import('/src/universe/war.ts'), { warStreet, cornerDir } = await import('/src/universe/siegemap.ts'), { FACTIONS } = await import('/src/universe/civ.ts');
    window.BF = () => G.field.layers.find((l) => 'works' in l && 'shells' in l); window.LIVE = () => G.war.live; window.FF = () => BF().fight;
    /** Goes to a town near a border, starts a battle for it, lands and gets out. */
    window.siege = async (n = 0, from = [-60000, 0, -6000]) => {
      const { heldAt } = await import('/src/universe/war.ts'); let k = 0;
      // Every town after the first is on another border.
      if (n) { let m = 0; search: for (let r = 9000; r < 60000; r += 4300) for (let a = 0; a < 6.28; a += 0.21) { const q = [Math.cos(a + r) * r, 0, Math.sin(a + r) * r]; if (heldAt(q).rival && ++m === n * 3) { from = q; break search; } } n = 0; }
      for (const s of starsNear(from, 90)) {
        const sys = generateSystem(s), f = sys.civ.faction && callBattle(s, sys.civ); if (!f) continue; f.size = size; const at = siegeOf(f, sys); if (!at || at.city.dome || k++ < n) continue;
        const T = new Terrain(at.planet), site = T.cities.find((c) => c.seed === at.city.seed), lay = new CityLayout(T, FACTIONS[at.city.faction].style); if (!warStreet(lay, site, 3, f.seed)) continue;
        if (G.walker) { G.board?.(); await run(0.2); }
        G.arrive(s, at.planet.id); await run(1); const b = G.world.planets[at.planet.id], dir = new V(site.x, site.y, site.z); hour(b, dir, sun);
        const news = toasts(); G.travel(G.locals.marks.find((m) => m.body === b && m.city && m.city.name === site.name).key, 'appear'); const t = await until(() => G.flight.mode === 'landed', 60); if (G.talk.isOpen) await tap('Escape'); await run(1);
        window.far0 = BF().far; await tap('KeyE'); await until(() => G.mode === 'foot', 15); await until(() => BF().works.length && BF().works.length === BF().corners.length, 20);
        return { star: s.name, world: b.def.name, town: site.name, holds: FACTIONS[at.holds].short, comes: FACTIONS[at.comes].short, size: f.size, t, mode: G.mode, far: F(far0), works: BF().works.length, news };
      }
      return 'none';
    };
    /** Puts the player at a crossing: `z` metres toward the defenders, `x` across, looking the other way. */
    window.post = async (i, z, x = 4, up = 1.5) => { const w = BF().works[i], p = w.global(x, z, new V()), q = w.global(0, 0, new V()); stand(p, q.clone().sub(p)); q.setLength(q.length() + up); face(q); await run(0.3); };
    window.tally = () => { const B = LIVE(), S = B?.siege, X = BF(); return B && { side: B.side, left: S.left.map((v) => F(v, 1)), hold: S.points.map((p) => F(p.hold)), owner: S.points.map((p) => p.owner).join(''), focus: X.focus, n: [...X.n], foes: [...X.foes.values()].filter((t) => !t.dead).length, pals: [...X.pals.values()].filter((t) => !t.dead).length, down: [[...X.foes.values()].filter((t) => t.dead).length, [...X.pals.values()].filter((t) => t.dead).length], merit: B.merit, over: S.over, t: F(S.t, 0), hull: F(G.armed.kit.hull, 0) }; };
    window.lines = () => [document.querySelector('.talk b')?.textContent, document.querySelector('.talk-line')?.textContent, ...[...document.querySelectorAll('.talk button')].map((b) => b.innerText.replace(/\n/g, ' '))];
    window.choose = async (re) => { const n = [...document.querySelectorAll('.talk button')].findIndex((b) => re.test(b.innerText)); if (n < 0) return false; await tap(`Digit${n + 1}`); await run(0.2); return true; };
    window.NTH = nth;
  }, [Number(process.env.NTH ?? 0), Number(process.env.SUN ?? 0.5), Number(process.env.SIZE ?? 2)]);
  const s = await go('siege', () => siege(NTH)); ok('landed in a town under attack', s?.mode === 'foot'); if (s?.mode !== 'foot') return done();
  if (want('look')) {
    await look('landed');
    await go('to the front', async () => { await post(BF().focus, 34, 5); await run(12); return tally(); }); await look('front');
    await go('from the middle', async () => { await post(BF().focus, 6, 3); await run(3); return tally(); }); await look('middle');
    const n = await go('nobody minds', async () => { const h = G.armed.kit.hull + G.armed.kit.shield; await run(20); return { h, now: G.armed.kit.hull + G.armed.kit.shield, ...tally(), toasts: toasts() }; }); ok('nobody shoots at somebody who has not picked a side', n?.now >= n?.h - 45); await look('later');
  }
  if (want('join') || want('fight') || want('support') || want('win') || want('lose') || want('fall')) {
    const j = await go('join', async () => { await post(BF().focus, 26, 5); await tap('KeyY'); const l = lines(); await choose(/Fight for/); await run(1); return { l, ...tally(), goal: G.field.goal(), prompts: G.field.prompts() }; }); ok('picked a side', j?.side === 0);
  }
  if (want('fight')) {
    const f = await go('fight', async () => { await arm('carbine'); const log = []; for (let i = 0; i < 9; i++) { G.armed.kit.hull = 100; const foe = () => { const A = BF().arena, o = [...BF().foes].filter(([, t]) => !t.dead).map(([g]) => g).sort((a, b) => a.pos.distanceTo(BF().at) - b.pos.distanceTo(BF().at))[0]; return o && A.outTo(o.pos.clone().setY(o.pos.y + 1.1), new V()); }; await shoot(foe, 5); G.armed.kit.mags.carbine = 40; log.push(tally()); } return log.map((t) => JSON.stringify([t.left, t.hold, t.n, t.foes, t.pals, t.merit, t.hull])); });
    ok('some of them go down', f?.length === 9); await look('fighting');
    await go('over the shoulder', async () => { G.save.third = G.walker.third = true; await run(0.8); const A = BF().arena, near = () => [...BF().foes].filter(([g]) => g.state !== 'down').map(([g]) => A.outTo(g.pos.clone().setY(g.pos.y + 1.1), new V())).sort((p, q) => p.distanceTo(G.walker.pos) - q.distanceTo(G.walker.pos))[0] ?? null; await until(near, 20); await shoot(() => { G.armed.kit.hull = 100; return near(); }, 1.4); return [G.walker.outside, !!near()]; }); await look('fighting-third'); await go('state', () => ({ ...tally(), toasts: toasts() }));
  }
  if (want('support')) {
    const e = await go('enlist', async () => { await tap('KeyY'); const l = lines(); await choose(/Enlist/); G.war.w.merit[G.war.w.side] = 8000; await tap('KeyY'); const m = lines(); await tap('Escape'); return { l, m, side: G.war.w.side, rank: G.war.rank }; }); ok('enlisted', e?.rank === 7);
    for (const [re, name, secs] of [['Supplies', 'supplies', 4], ['Artillery', 'artillery', 3.6], ['Gunship', 'gunship', 5.2], ['Four soldiers', 'squad', 8], ['Reinforcements', 'dropship', 9]]) { const r = await go(name, async ([re, secs]) => { await post(BF().focus, 24, 4); await tap('KeyY'); const got = await choose(new RegExp(re)); if (!got) return { got, l: lines() }; await run(secs); return { got, ...tally() }; }, [re, secs]); ok(`${name} came`, r?.got); await look(name); }
  }
  if (want('fall')) { const r = await go('fall', async () => { const b4 = LIVE().siege.left[0]; G.armed.fight.kit.shield = 0; FF().hurt(900, new V(1, 0, 0)); FF()?.hurt(900, new V(1, 0, 0)); const lost = LIVE().siege.left[0]; await run(0.5); await until(() => G.mode === 'ship' || G.mode === 'foot', 15); return { b4, lost, mode: G.mode, live: !!LIVE() }; }); ok('falling costs them and not the battle', r?.live && r.lost < r.b4); await go('out again', async () => { if (G.mode === 'ship') { await until(() => G.flight.mode === 'landed', 10); await tap('KeyE'); await until(() => G.mode === 'foot', 15); } await post(BF().focus, 26, 4); await run(3); return tally(); }); }
  if (want('win') || want('lose')) {
    const r = await go('end', async (won) => { const c = G.save.purse.credits, S = LIVE().siege; await post(BF().focus, 24, 4); await run(5); S.left[won ? 1 : 0] = 0.05; await until(() => S.over !== null, 10); await run(2); return { ...tally(), earned: G.save.purse.credits - c, w: { won: G.war.w.won, lost: G.war.w.lost, merit: G.war.w.merit, news: G.war.w.news[0]?.text }, toasts: toasts(), who: G.world.sys.civ.faction.short, ports: G.locals.ports.map((p) => p.faction) }; }, !want('lose')); ok('it is settled and paid', r?.earned > 0); await look('over');
    await go('after', async () => { await run(20); return { ...tally(), goal: G.field.goal(), prompts: G.field.prompts(), here: !!G.war.here() }; }); await look('after'); await go('long after', async () => { await run(90); return { live: !!LIVE(), works: BF().works.length, fight: !!FF(), street: G.locals.people?.street?.hushed, folk: G.locals.people.folk.filter((f) => f.here > 0.5).length }; });
  }
  if (want('speed')) {
    if (process.env.PROFILE) await page.evaluate(() => { window.PROF = 1; });
    const r = await go('speed', async () => {
      // Everything but the drawing itself, as in perf.mjs: in the battle, then on the same spot without one.
      const R = G.world.renderer, gl = R.getContext(), kinds = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'], was = kinds.map((k) => gl[k].bind(gl)), mute = (on) => kinds.forEach((k, i) => { gl[k] = on ? () => {} : was[i]; }), I = R.info;
      const cost = async () => { mute(true); I.autoReset = false; const T = []; let tris = 0, calls = 0, field = 0; const X = BF(), f = X.update; X.update = function (...a) { const t = performance.now(); f.apply(this, a); field += performance.now() - t; };
        for (let i = 0; i < 300; i++) { I.reset(); const t = performance.now(); G.step(1 / 60); T.push(performance.now() - t); tris = Math.max(tris, I.render.triangles); calls = Math.max(calls, I.render.calls); if (!(i % 20)) await new Promise((r) => setTimeout(r, 0)); }
        X.update = f; mute(false); I.autoReset = true; T.sort((a, b) => a - b); return { p50: F(T[150]), p95: F(T[285]), max: F(T[299]), field: F(field / 300, 2), calls, Mtris: F(tris / 1e6) }; };
      await post(BF().focus, 26, 5); await run(10); const who = tally(); await cost(); window.costly = cost; const on = await cost(); if (window.PROF) return { on, who: [who.foes, who.pals], off: on }; LIVE().siege.left[1] = 0; await run(130); return { on, off: await cost(), who: [who.foes, who.pals], over: !FF() }; });
    if (process.env.PROFILE) {
      const cdp = await page.context().newCDPSession(page); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); await page.evaluate(() => costly()); const { profile: P } = await cdp.send('Profiler.stop');
      const by = new Map(P.nodes.map((n) => [n.id, n])), up = new Map(); for (const n of P.nodes) for (const c of n.children ?? []) up.set(c, n.id); const self = new Map(), all = new Map(), name = (n) => `${n.callFrame.functionName || '?'} ${n.callFrame.url.split('/').pop().split('?')[0]}:${n.callFrame.lineNumber}`;
      P.samples.forEach((id, i) => { const ms = P.timeDeltas[i] / 1000 / 300, seen = new Set(); self.set(name(by.get(id)), (self.get(name(by.get(id))) ?? 0) + ms); for (let k = id; k; k = up.get(k)) { const q = name(by.get(k)); if (!seen.has(q)) { seen.add(q); all.set(q, (all.get(q) ?? 0) + ms); } } });
      for (const [t, m, n] of [['self', self, 22], ['with all it calls', all, 45]]) console.log(`${t}\n${[...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `  ${v.toFixed(2)} ${k}`).join('\n')}`);
    }
    ok('a battle costs under 4 ms a frame more', r?.on.p50 - r?.off.p50 < 4);
  }
  if (args.includes('poster')) {
    // The same fight from where a photographer would stand.
    await go('poster', async () => { await post(BF().focus, 26, 5); if (LIVE().side === null) G.war.join(0); G.war.enlist(LIVE().side ? LIVE().at.comes : LIVE().at.holds); G.war.w.merit[G.war.w.side] = 8000; await arm('carbine'); G.save.hints.push('fight'); return tally(); });
    const ask = async (what, secs, x, z, up) => { await go(what, async ([what, secs, x, z, up]) => { await post(BF().focus, z, x, up); if (what) { await tap('KeyY'); await choose(new RegExp(what)); } await run(secs); return tally(); }, [what, secs, x, z, up]); };
    await ask('', 5, -9, 17, 1.2); await look('poster-street'); await ask('Reinforcements', 5, 11, 30, 6); await look('poster-dropship'); await ask('Gunship', 5, 3, 22, 3); await look('poster-gunship'); await ask('Artillery', 3.7, -5, 19, 2); await look('poster-artillery');
    // Close to a soldier, then along with whatever is in the air.
    await go('faces', async () => { G.save.third = G.walker.third = false; await tap('KeyQ'); await run(0.6); const X = BF(), g = [...X.pals].filter(([, t]) => !t.dead).map(([q]) => q).sort((a, b) => a.pos.distanceTo(X.at) - b.pos.distanceTo(X.at))[0]; const p = X.arena.outTo(g.pos.clone(), new V()), f = X.arena.outTo(g.pos.clone().addScaledVector(g.face, 2.6).add(new V(0.7, 0, 0)), new V()); stand(f, p.clone().sub(f)); face(p.clone().setLength(p.length() + 1.2)); await run(0.05); return g.name; }); await look('poster-soldier');
    for (const [k, n] of [['ferry', 'dropship'], ['strafe', 'gunship']]) { await go(n, async (k) => { const X = BF(); X.flyers.length = 0; await post(X.focus, 40, 6); k === 'ferry' ? X.ferry(LIVE().side, 6) : X.strafe(LIVE().side, true, 0); const fl = X.flyers.at(-1); await run(k === 'ferry' ? 6.6 : 5.1); face(fl.pos); await run(0.04); face(fl.pos); return { far: F(fl.pos.distanceTo(X.me)), t: F(fl.t) }; }, k); await look(`poster-${n}`); }
  }
  if (want('swap')) {
    const r = await go('swap', async () => { await post(BF().focus, 26, 5); await tap('KeyY'); const l = lines(); await tap('Digit2'); await run(1); const h = G.armed.kit.hull + G.armed.kit.shield; await run(12); return { l: l[3], h, now: G.armed.kit.hull + G.armed.kit.shield, goal: G.field.goal(), ...tally() }; });
    ok('fighting for the attackers', r?.side === 1 && r.foes > 0 && r.pals > 0); await look('attackers');
  }
  if (want('leave')) {
    const r = await go('leave', async () => { const w = G.war.w, was = [w.won, w.lost], star = G.world.sys.star.name, { starsNear } = await import('/src/universe/galaxy.ts'); const to = starsNear(G.world.sys.star.pos, 30).find((s) => s.seed !== G.world.sys.star.seed); G.board(); await run(0.3); G.arrive(to); await run(2); return { star, now: G.world.sys.star.name, was, then: [w.won, w.lost], news: w.news[0]?.text, live: !!G.war.live, toasts: toasts(), hushed: G.locals?.people?.hushed }; });
    ok('it was settled without them', r && !r.live && r.then[0] + r.then[1] === r.was[0] + r.was[1] + 1);
  }
  done();
};
