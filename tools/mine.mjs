// Digs for a living: finds ore on several sorts of world, cuts it with real input, bangs it, opens the pack, makes things and sells the rest.
// Run a dev server, then: SKY=small SHOTS=shots node tools/shot.mjs tools/mine.mjs [look|close|cut|scan|walk|bomb|back|room|pack|sell ...] [type=ice,molten]
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  if (process.env.LOUD) page.on('console', (m) => console.log('page:', m.text().slice(0, 900)));
  const types = (args.find((a) => a.startsWith('type=')) ?? 'type=desert,ice,molten,terran').slice(5).split(','), want = args.filter((a) => !a.includes('=')), all = !want.length, on = (k) => all || want.includes(k);
  await page.evaluate(async () => {
    const { explorable } = await import('/src/universe/sites.ts'), { generateSystem } = await import('/src/universe/system.ts'), { starsNear } = await import('/src/universe/galaxy.ts');
    /** Gets out somewhere on a world of a sort. */
    window.world = async (type, nth = 0, sun = 0.5) => {
      const g = G, w = g.world;
      for (const s of [w.sys.star, ...starsNear(w.sys.star.pos, 40)]) for (const [i, d] of generateSystem(s).planets.entries()) {
        if (d.type !== type || !explorable(d) || nth-- > 0) continue;
        if (g.walker) { g.board?.(); await run(0.2); }
        if (g.world.sys.star.seed !== s.seed) { g.arrive(s, i); await run(0.5); }
        const b = w.planets[i], f = g.flight, R = b.def.radius;
        let dir = null;
        for (let k = 0; k < 400 && !dir; k++) { const a = k * 2.4 + 1, z = 0.6 - k * 0.003, r = Math.sqrt(1 - z * z), q = new V(Math.cos(a) * r, z, Math.sin(a) * r), h = b.heightAt(q); if (h > 20 && h < 500 && !b.terrain.cityAt(q.x, q.y, q.z, 3)) { const e = new V(0, 1, 0).cross(q).normalize(), t = q.clone().addScaledVector(e, 25 / R).normalize(); if (Math.abs(b.heightAt(t) - h) < 4) dir = q; } }
        hour(b, dir, sun);
        const h = b.heightAt(dir), city = { index: -1, wild: true, seed: 1, name: 'Nowhere', faction: -1, radius: 120, dome: false, x: dir.x, y: dir.y, z: dir.z, h };
        g.put({ key: 'fz', name: 'Nowhere', kind: '', pos: dir.clone().multiplyScalar(R + h).applyQuaternion(b.quat).add(b.pos), radius: 0, body: b, city }, true);
        await until(() => f.mode === 'landed', 90); if (f.mode !== 'landed') return ['did not land', f.mode];
        if (g.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => g.mode === 'foot', 12);
        globalThis.MINE = g.field.layers.find((l) => l.works); await run(6);
        return { world: b.def.name, type, gravity: F(b.def.gravity), lodes: MINE.works.lodes.size, forms: tally() };
      }
      return 'none found';
    };
    window.tally = () => { const n = {}; for (const l of MINE.works.lodes) { const k = l.name; n[k] = (n[k] ?? 0) + 1; } return n; };
    window.lodes = (f = () => true) => [...MINE.works.lodes].filter((l) => !l.done && f(l)).sort((a, b) => a.slot.pos.distanceTo(G.walker.pos) - b.slot.pos.distanceTo(G.walker.pos));
    /** Stands `back` metres from one, on the sunny side. */
    window.before = async (l, back = 6, up = 0.7) => {
      const b = G.world.nearest, u = l.up, sun = b.sunDir.clone().applyQuaternion(b.quat.clone().invert()), e = level(sun, l.slot.pos).applyAxisAngle(u, 0.7);
      stand(l.slot.pos.clone().addScaledVector(e, back + l.reach), e.clone().negate()); face(l.slot.pos.clone().addScaledVector(u, up)); await until(() => l.form, 20); await run(0.7); face(l.slot.pos.clone().addScaledVector(u, up)); await run(0.1);
      window.L = l; return { name: l.name, left: l.left, far: F(l.slot.pos.distanceTo(G.walker.pos)) };
    };
    /** Keeps the crosshair on the bright seam, or on the rock, for as long as the button is down, and lets go when it is getting hot. */
    window.dig = async (l, secs, well = true) => {
      const M = MINE, C = M.cutter; let down = false, t = 0, well1 = 0, n = 0;
      while (t < secs && !l.done) {
        const go = !C.stuck && (down ? C.heat < 0.93 : C.heat < 0.15); if (go !== down) { G.input.fake('Mouse0', go); down = go; }
        const i = l.hp.findIndex((_, k) => !(l.gone & (1 << k))), p = well && C.seam.lode === l && C.seam.k > 0.3 ? C.seam.at : l.mid(i, new V());
        const c = G.walker.pos.clone().addScaledVector(l.up, 0); void c; aimAt(p); await run(1 / 30); t += 1 / 30; if (C.cutting) n++; if (C.fx.flow > 0.3) well1++;
      }
      G.input.fake('Mouse0', false); await run(0.05); return { secs: F(t), left: l.left, onSeam: F(well1 / Math.max(1, n)) };
    };
    /** Points the camera, wherever it is, at something. */
    window.aimAt = (p) => { const W = G.walker, on = W.on, u = on.up(W.pos, new V()), from = on.toLocal(G.camPos, new V()), to = p.clone().sub(from).normalize(); W.fwd.copy(to).addScaledVector(u, -to.dot(u)).normalize(); W.pitch = Math.asin(Math.max(-1, Math.min(1, to.dot(u)))); };
    
    window.pack = () => ({ ...G.pack.all });
  });
  if (on('look')) for (const t of types) {
    const r = await go(t, (t) => world(t), t);
    ok(`ore on the ${t} world`, r?.lodes > 5);
    await go('a walk', () => { const l = lodes(); const u = G.walker.pos.clone().normalize(); face(l[0].slot.pos.clone().addScaledVector(u, 1)); return l.slice(0, 6).map((x) => `${x.name} ${F(x.slot.pos.distanceTo(G.walker.pos), 0)} m`); });
    await look(`mine-${t}-far`);
    const seen = await go('kinds', () => { const k = {}; for (const l of lodes()) k[l.spec.form] ??= l.spec.id; return k; });
    for (const [form, id] of Object.entries(seen)) { await go(form, async (id) => before(lodes((l) => l.spec.id === id)[0]), id); await look(`mine-${t}-${form}`); }
  }
  if (on('close')) for (const t of types) {
    await go(t, (t) => world(t), t);
    const seen = await go('kinds', () => { const k = {}; for (const l of lodes()) k[l.name] ??= l.spec.id; return Object.values(k).slice(0, 14); });
    await page.evaluate(() => { G.save.third = G.walker.third = false; document.querySelector('.hud').style.visibility = 'hidden'; });
    for (const [i, id] of seen.entries()) { await go(`${i}`, async (id) => before(lodes((l) => l.spec.id === id)[0], 2.6, 1), id); await look(`close-${t}-${i}`); }
  }
  if (on('cut')) for (const t of types) {
    await go(t, (t) => world(t), t);
    await go('before one', async () => before(lodes((l) => l.spec.tier === 1)[0], 5, 0.9));
    await look(`cut-${t}-0`);
    const a = await go('cut', async () => { const p0 = pack(), r = await dig(L, 2.4); G.input.fake('Mouse0', true); aimAt(MINE.cutter.seam.at); await run(0.2, 1 / 30, () => aimAt(MINE.cutter.seam.at)); return { ...r, p0, heat: F(MINE.cutter.heat) }; });
    await look(`cut-${t}-1`);
    await go('from the side', async () => { const W = G.walker; W.on.up(W.pos, new V()); return F(MINE.cutter.fx.on); });
    await page.evaluate(() => { G.save.third = G.walker.third = false; });
    await go('from inside', async () => { await run(0.5, 1 / 30, () => aimAt(MINE.cutter.seam.at)); return { cutting: MINE.cutter.cutting, heat: F(MINE.cutter.heat) }; });
    await look(`cut-${t}-2`);
    const b = await go('a piece off', async () => { const n = L.left; let t = 0; while (L.left === n && t < 12) { await dig(L, 0.1); t += 0.1; } await run(0.12); return { t: F(t), left: L.left }; });
    await look(`cut-${t}-3`);
    await page.evaluate(() => { G.save.third = G.walker.third = true; });
    const c = await go('the rest', async () => { const r = await dig(L, 60); await run(4); return { ...r, pack: pack(), units: L.spec.units, pops: document.querySelector('.pops')?.textContent, mined: Object.values(G.save.purse.mined) }; });
    await look(`cut-${t}-4`);
    ok(`all of it came to the player on the ${t} world`, c?.left === 0 && Object.values(c.pack).reduce((x, y) => x + y, 0) >= c.units);
    void a; void b;
    // Every lens has a beam of its own, and holding on too long has its price.
    await go('a better lens, by night', async () => { const b = G.world.nearest; G.save.purse.suit.cutter = 2; const l = lodes((l) => l.spec.form !== 'mother')[0]; hour(b, l.slot.pos, -0.12); await before(l, 4.5, 0.9); await dig(l, 1.2); G.input.fake('Mouse0', true); await run(0.3, 1 / 30, () => aimAt(MINE.cutter.seam.at)); return l.name; });
    await look(`cut-${t}-night`);
    const h = await go('too hot', async () => { const l = lodes((l) => !l.done && l !== L)[0]; G.input.fake('Mouse0', false); await run(3); await before(l, 5, 0.8); G.input.fake('Mouse0', true); let t = 0; while (!MINE.cutter.stuck && t < 20) { aimAt(l.done ? l.slot.pos : l.mid(l.hp.findIndex((_, k) => !(l.gone & (1 << k))), new V())); await run(1 / 30); t += 1 / 30; } G.input.fake('Mouse0', false); return { t: F(t), note: document.querySelector('.cutter small')?.textContent }; });
    ok('it overheats, and says so', /Too hot/.test(h?.note ?? ''));
    await page.evaluate(() => { G.save.purse.suit.cutter = 0; });
  }
  if (on('scan')) {
    await go('world', (t) => world(t), types[0]);
    await go('F', async () => { await tap('KeyF'); await run(0.8); return { toasts: toasts(), marks: [...document.querySelectorAll('.mark')].map((e) => e.textContent).slice(0, 9) }; });
    await look('scan');
    ok('the scanner names ore', await page.evaluate(() => MINE.works.sights(G.walker.pos).length > 0));
  }
  if (on('walk')) {
    await go('world', (t) => world(t), types[0]);
    const r = await go('up to one, on foot', async () => { const l = lodes((l) => l.slot.pos.distanceTo(G.walker.pos) > 25)[0]; window.L = l; const got = await walk(l.slot.pos, l.reach + 0.2, 45), in0 = G.walker.pos.clone(); G.input.fake('KeyW', true); await run(1.5); G.input.fake('KeyW', false); return { got, name: l.name, pushed: F(G.walker.pos.distanceTo(l.slot.pos)), reach: F(l.reach), h: F(G.walker.pos.distanceTo(in0)) }; });
    ok('rock is solid', r?.pushed > 0.6);
    await look('walked');
  }
  if (on('bomb')) {
    await go('world', (t) => world(t), types[0]);
    await go('before one', async () => { G.pack.add('bomb', 3); const l = lodes((l) => l.spec.form === 'mother')[0] ?? lodes((l) => l.spec.form === 'vein')[0]; return before(l, 1.4, 1); });
    const p = await go('the prompt', async () => { await run(0.3); return document.querySelector('.hud-prompt')?.textContent; });
    ok('E offers to set a charge', /blasting charge/.test(p ?? ''));
    await go('set it', async () => { await keep('KeyE', 1); return { bombs: G.pack.count('bomb'), fuses: MINE.works.fuses.length }; });
    await look('bomb-set');
    await go('step back', async () => { G.input.fake('KeyS', true); await run(2.3); G.input.fake('KeyS', false); return { left: F(MINE.works.fuses[0]?.t ?? 0), far: F(L.slot.pos.distanceTo(G.walker.pos)) }; });
    await go('bang', async () => { const n = L.left; await until(() => !MINE.works.fuses.length, 5); face(L.slot.pos); await run(0.13); return { was: n, left: L.left, hull: G.armed.kit.hull, shield: F(G.armed.kit.shield) }; });
    await look('bomb-bang');
    await page.evaluate(() => run(4)); const got = await go('ore', async () => ({ pack: pack() }));
    await look('bomb-after');
    ok('the bang gave ore', Object.keys(got?.pack ?? {}).some((k) => k !== 'bomb'));
    // A gun will do too, if you have the ammunition.
    const s = await go('a gun', async () => { const l = lodes((l) => l.spec.form !== 'mother' && l !== L)[0]; await before(l, 5, 0.8); await arm('carbine'); const n = l.left; await shoot(() => (l.done ? null : l.mid(l.hp.findIndex((_, k) => !(l.gone & (1 << k))), new V())), 6); await tap('KeyQ'); await run(2); return { name: l.name, was: n, left: l.left }; });
    ok('weapons break rock', s?.left < s?.was);
  }
  if (on('back')) {
    await go('world', (t) => world(t), types[0]);
    const r = await go('half of one, away and back', async () => {
      const l = lodes((l) => l.spec.form !== 'mother')[0], id = l.spec.id; await before(l, 5, 0.8); while (l.left > 4) await dig(l, 0.1); const left = l.left, M0 = MINE, had = pack();
      let ms = 0, n = 0; const u = MINE.update.bind(MINE); MINE.update = (dt, c) => { const t = performance.now(); u(dt, c); ms += performance.now() - t; n++; }; G.input.fake('Mouse0', true); await run(3, 1 / 60, () => aimAt(MINE.cutter.seam.at)); G.input.fake('Mouse0', false);
      const now = l.left; G.board(); await run(1); const owed = pack(); G.arrive(G.world.sys.star, 0); await run(1); return { id, left, now, ms: F(ms / n), had, owed, key: Object.keys(G.save.purse.mined).at(-1), bits: Object.values(G.save.purse.mined).at(-1), gone: M0.works.lodes.size };
    });
    ok('under 2 ms a frame', r?.ms < 2); ok('what was taken is written down', r?.key?.endsWith(r.id)); ok('and the rest is let go of', r?.gone === 0);
  }
  if (on('room')) {
    // The same rock and the same cutter in a room, as a cave would have them.
    await go('world', (t) => world(t), types[0]);
    const r = await go('indoors', async () => {
      const { RoomDeck } = await import('/src/render/roomdeck.ts'), { inRoom, turnOf } = await import('/src/game/workings.ts'), Workings = MINE.works.constructor, { lodeOf } = await import('/src/universe/lodes.ts'), { paintOf } = await import('/src/render/lodebed.ts');
      class Hole extends RoomDeck { door = { pos: new V(0, 0, 14), face: new V(0, 0, -1) }; get ready() { return true; } floor() { return 0; } ceiling() { return 12; } collide(p, r) { p.x = Math.max(-15 + r, Math.min(15 - r, p.x)); p.z = Math.max(-15 + r, Math.min(15 - r, p.z)); W0?.collide(p, r); } ray(a, d, max) { const t = d.y < 0 ? -a.y / d.y : Infinity; return t < max ? { d: t, normal: new V(0, 1, 0) } : null; } }
      let W0 = null; const deck = new Hole(G.world, { id: 'hole', name: 'A hole', seed: 5 }, 40), d = G.world.nearest.def; W0 = new Workings(G.field.c, inRoom(G.field.c, deck), paintOf(d)); deck.glow.setRGB(0.5, 0.5, 0.55);
      const kept = {}; for (const [i, f] of ['crystal', 'vein', 'geode'].entries()) W0.add({ ...lodeOf(i + 3, ['lumen', 'gold', 'uranium'][i], f, 2), id: `r${i}` }, new V(i * 6 - 6, 0, 3), turnOf(new V(0, 1, 0), i), { onChange: (g) => (kept[i] = g) });
      G.field.enter({ deck, update: (dt, c) => { deck.update(dt, c.time, c.cam); W0.update(dt, c); }, acts: (f) => W0.acts(f), sights: (f) => W0.sights(f), quarry: W0.quarry, dispose: () => { W0.dispose(); deck.dispose(); } }, { id: 'x', dir: G.walker.pos.clone().normalize(), h: 50, radius: 10, seed: 1, name: 'Hole' });
      await until(() => [...W0.lodes].every((l) => l.form), 40); window.RW = W0; window.RK = kept; const l = [...W0.lodes][1], had = { ...G.pack.all }; const M = MINE; window.MINE = { cutter: M.cutter, works: W0 }; aimAt(l.mid(3, new V())); await dig(l, 4); G.input.fake('Mouse0', true); await run(0.3, 1 / 30, () => aimAt(M.cutter.seam.at)); return { left: l.left, kept, inside: !!G.field.inside, cutting: M.cutter.cutting, on: F(M.cutter.fx.on), had, now: { ...G.pack.all } };
    });
    await look('room');
    ok('the cutter works indoors', r?.left < 11 && r?.cutting);
    await go('out', async () => { G.input.fake('Mouse0', false); G.field.leave(); await run(1); return { inside: !!G.field.inside, pack: { ...G.pack.all } }; });
  }
  if (on('pack')) {
    if (!(await page.evaluate(() => G.mode === 'foot'))) await go('world', (t) => world(t), types[0]);
    await go('things', async () => { for (const [k, n] of Object.entries({ iron: 24, copper: 21, silicate: 30, titanium: 9, sulphur: 6, gold: 3, lumen: 2, scrapmetal: 9, circuit: 3, wiring: 4, powercell: 1, idol: 1, shard: 3, patch: 2, charge: 1, fuelcan: 1, chart: 1, berry: 4 })) G.pack.add(k, n); G.armed.kit.hull = 42; G.armed.kit.shield = 5; G.armed.kit.quiet = 0; await run(0.3); return document.querySelector('.hud-prompt')?.textContent; });
    await look('hurt');
    const m = await go('J', async () => { await tap('KeyJ'); return { hull: G.armed.kit.hull, patches: G.pack.count('patch'), toasts: toasts() }; });
    ok('J mends', m?.hull === 92);
    await go('Tab', async () => { await tap('Tab'); return { open: G.desk.isOpen, tab: G.desk.tab }; });
    await shot('pack-page');
    const press = (t) => page.evaluate((t) => { const b = [...document.querySelectorAll('.desk-body li, .desk-body article')].find((e) => e.querySelector('b')?.textContent === t)?.querySelector('button'); if (!b || b.disabled) return `no: ${b?.title}`; b.click(); return document.querySelector('.desk-news').textContent; }, t);
    for (const t of ['Shield charge', 'Blasting charges', 'Repair patch', 'Two ship missiles', 'Hot loads', 'Cutter lens', 'Scanner dish']) console.log(t, await press(t));
    await go('after', () => ({ pack: pack(), suit: G.save.purse.suit, mags: G.armed.kit.mags }));
    await page.evaluate(() => (document.querySelector('.desk-body').scrollTop = 420)); await shot('pack-page-2');
    ok('things were made and fitted', await page.evaluate(() => G.save.purse.suit.cutter === 1 && G.pack.count('bomb') >= 2));
    await page.keyboard.press('Tab'); ok('Tab shuts it', !(await page.evaluate(() => G.desk.isOpen)));
    ok('and it is all in the save', await page.evaluate(() => { const p = JSON.parse(localStorage.getItem('andromeda.save')).purse; return p.suit.cutter === 1 && p.pack.bomb >= 2; }));
  }
  if (on('sell')) {
    const at = await go('a station', async () => { const { capitalStars } = await import('/src/universe/civ.ts'); if (G.walker) { G.board?.(); await run(0.2); } G.arrive(capitalStars().find((c) => c.faction.id === 3).star, -1); const s = G.locals.stations[0]; G.flight.berthAt(s); G.moor(); for (let i = 0; i < 400 && !s.ready; i++) await run(0.1); G.stepOut(); await run(1); for (const [k, n] of Object.entries({ iron: 12, gold: 4, coil: 2, mask: 1, shard: 5 })) G.pack.add(k, n); const p = s.posts.find((q) => q.role === 'market'); stand(p.front.clone(), p.face.clone().negate()); await run(1.5); return { port: G.deals.port?.name, prompt: document.querySelector('.hud-prompt')?.textContent }; });
    void at;
    await go('the counter', async () => { await tap('KeyE'); await run(0.5); const b = [...document.querySelectorAll('.talk button, .talk li')].map((e) => e.textContent); await tap('Digit1'); await run(0.3); return { b, open: G.desk.isOpen, shop: G.desk.shop }; });
    if (!(await page.evaluate(() => G.desk.isOpen))) await page.evaluate(() => G.openDesk('market', 'market'));
    await page.evaluate(() => [...document.querySelectorAll('.desk-body h3')].find((e) => /pack/.test(e.textContent))?.scrollIntoView()); await shot('sell');
    const r = await page.evaluate(() => { const was = G.save.purse.credits, b = (t) => [...document.querySelectorAll('.desk-body button')].find((e) => e.textContent.startsWith(t)); b('Sell all ore').click(); const a = G.save.purse.credits; b('Sell all relics').click(); return { was, ore: a - was, relics: G.save.purse.credits - a, left: { ...G.pack.all } }; });
    console.log('sold', JSON.stringify(r)); ok('ore and relics fetched money', r.ore > 0 && r.relics > 0 && !r.left.iron && !r.left.mask);
  }
  done();
};
