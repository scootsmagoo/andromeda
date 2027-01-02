// Everything a script needs to play the game with nobody at the keys. Used by field.mjs; import it for scripts of your own.
//   const { go, look, ok, done } = await play(page, shot, base);
//   await go('label', async () => { ...runs in the page, with the helpers below... });
/** Starts a new game with the clock stopped, and puts helpers on `window`: G V F run see until tap keep key mouse stand face level arm shoot site land walk */
/** NAN=1 makes the machine as strict as the strictest about sums, and counts the dots of every picture that are not a number. See strict.mjs. */
export async function play(page, shot, base) {
  let bad = 0; const nan = process.env.NAN ? await import('../strict.mjs') : null; if (nan) await nan.strict(page);
  page.on('pageerror', (e) => { bad++; console.log('PAGE ERROR', e.stack ?? e.message); });
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base.replace(/\/$/, '')}/?manual&quality=${process.env.Q ?? 'low'}${process.env.EXTRA ?? ''}`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 180000 });
  await page.evaluate(async () => {
    const g = window.andromeda, w = g.world, draw = w.draw.bind(w);
    const { decodeAddress, starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { Sites, explorable, SITE } = await import('/src/universe/sites.ts'), { ITEM } = await import('/src/universe/items.ts'), { SMALL_ARMS } = await import('/src/universe/smallarms.ts');
    w.autoScale = false;
    Object.assign(window, { G: g, V: g.flight.pos.constructor, F: (v, n = 2) => +v.toFixed(n), ARMS: SMALL_ARMS, ITEM, SITE });
    /** Game seconds, undrawn, letting the page's background work through now and then. */
    window.run = async (secs, dt = 1 / 30, each) => { w.draw = () => {}; let n = 0; for (let t = 0; t < secs - 1e-6; t += dt) { each?.(g); g.step(dt); if (++n % 20 === 0 || w.pool.pending > 20 || g.locals.city?.busy) await new Promise((r) => setTimeout(r, 1)); } w.draw = draw; };
    /** Waits for the ground and draws one frame. */
    window.see = async () => {
      document.querySelectorAll('.hud-banner.on').forEach((e) => e.classList.remove('on')); w.draw = () => {};
      for (let i = 0; i < 600; i++) { g.step(1e-5); await new Promise((r) => setTimeout(r, 3)); if (!w.pool.pending && !g.locals.city?.busy && i > 20) break; }
      g.fade = 1; w.draw = draw; g.step(1e-5); w.renderer.getContext().finish(); return w.renderer.info.render.triangles;
    };
    window.until = async (cond, max = 60, each) => { let t = 0; while (!cond(g) && t < max) { await run(0.25, 1 / 30, each); t += 0.25; } return cond(g) ? t : `gave up after ${t}`; };
    window.tap = async (c) => { g.input.fake(c, true); await run(0.04); g.input.fake(c, false); await run(0.04); };
    /** Holds a key or mouse button (KeyE, Mouse0) down for a while. */
    window.keep = async (c, secs, each) => { g.input.fake(c, true); await run(secs, 1 / 30, each); g.input.fake(c, false); await run(0.04); };
    /** Goes to something in wild space (see src/universe/wilds.ts), the nearest there is, and waits for it to be made. `off` metres from its middle, along `dir` if given, looking at it. `window.W` is it, `window.WC` its context. */
    window.wild = async (id, off, dir) => {
      const at = g.wild.where(id); if (!at) return 'none anywhere near'; if (g.walker) { g.board?.(); await run(0.2); }
      g.travel(at.key, 'appear', at.star); await run(0.3); const l = () => g.wild.live.find((q) => q.spot.def.id === id);
      for (let i = 0; i < 200 && !l()?.thing?.ready; i++) { await run(0.1); await new Promise((r) => setTimeout(r, 100)); } const q = l(); if (!q?.thing) return 'it was not made';
      if (off !== undefined) { const d = dir ? new V(...dir).normalize() : g.flight.pos.clone().sub(q.at).normalize(); g.flight.place(q.at.clone().addScaledVector(d, off), q.at.clone()); g.flight.vel.set(0, 0, 0); g.flight.throttle = 0; g.chase.quat.copy(g.flight.quat); await run(0.2); }
      window.W = q.thing; window.WC = q.c; return { name: q.spot.name, star: w.sys.star.name, far: F(g.flight.pos.distanceTo(q.at) / 1e3), mode: g.mode, fly: g.flight.mode };
    };
    /** Turns the ship to look at a point, system space. */
    window.aim = (p) => { const f = g.flight, v = f.vel.clone(), t = f.throttle; f.place(f.pos.clone(), p.clone()); f.vel.copy(v); f.throttle = t; g.chase.quat.copy(f.quat); };
    window.toasts = () => [...document.querySelectorAll('.hud-toast')].map((e) => e.textContent);
    window.prompts = () => document.querySelector('.hud-prompt')?.textContent ?? '';
    /** Turns the planet until the sun stands `want` high (sine) over a direction. */
    window.hour = (b, d, want) => { let best = 0, bm = 9; for (let i = 0; i < 90; i++) { w.spinPlanets(g.time + (i / 90) * b.def.day); const u = d.clone().normalize().applyQuaternion(b.quat).dot(b.sunDir); if (Math.abs(u - want) < bm) { bm = Math.abs(u - want); best = (i / 90) * b.def.day; } } g.time += best; w.spinPlanets(g.time); };
    window.level = (d, p) => { const u = g.walker.on.body ? p.clone().normalize() : new V(0, 1, 0); return d.clone().addScaledVector(u, -d.dot(u)).normalize(); };
    /** Puts the feet at `p`, footing axes (planet or room), facing `d`. */
    window.stand = (p, d) => { const W = g.walker, on = W.on, b = on.body, q = on.quat, o = on.pos; if (b) p = p.clone().setLength(b.def.radius + b.heightAt(p.clone().normalize()) + 0.05); W.enter(p.clone().applyQuaternion(q).add(o), d.clone().applyQuaternion(q)); W.pos.copy(p); W.vel.set(0, 0, 0); };
    window.face = (p) => { const W = g.walker, u = W.on.body ? W.pos.clone().normalize() : new V(0, 1, 0), eye = W.pos.clone().addScaledVector(u, 1.66), to = p.clone().sub(eye).normalize(); W.fwd.copy(level(to, W.pos)); W.pitch = Math.asin(Math.max(-1, Math.min(1, to.dot(u)))); };
    /** Walks to a place by holding W, as a person would. True if they got there. */
    window.walk = async (p, near = 1.5, max = 40) => { let t = 0; g.input.fake('KeyW', true); while (g.walker && g.walker.pos.distanceTo(p) > near && t < max) { face(p); g.walker.pitch = 0; await run(0.1); t += 0.1; } g.input.fake('KeyW', false); await run(0.1); return !!g.walker && g.walker.pos.distanceTo(p) <= near + 0.6; };
    window.arm = async (id) => { const A = g.armed; if (!A.kit.has(id)) A.kit.give(id); if (!A.drawn) A.draw(true, g.walker); A.hold(id); g.save.third = g.walker.third = false; A.kit.shield = 999; A.kit.hull = 100; await run(0.7); };
    window.shoot = async (at, secs) => { g.input.fake('Mouse0', true); await run(secs, 1 / 30, () => { const p = at(); if (p) face(p); }); g.input.fake('Mouse0', false); };
    /** Every solid world within some light years that a person could walk on. */
    const worlds = () => [w.sys.star, ...starsNear(w.sys.star.pos, 40)].map((s) => ({ s, sys: generateSystem(s) }));
    /**
     * Goes to a site of a kind and gets out of the ship. `o`: tier, type (planet type), nth. `back` metres from its middle.
     * Leaves you on foot facing it by day; `window.S` is the site, `window.P` its Place.
     */
    window.site = async (kind, o = {}) => {
      let n = o.nth ?? 0;
      const { Terrain } = await import('/src/universe/terrain.ts'), { PLACES } = await import('/src/game/places/index.ts'), { landing } = await import("/src/game/field.ts");
      for (const { s, sys } of worlds()) for (const [i, d] of sys.planets.entries()) {
        if (!explorable(d) || (o.type && d.type !== o.type) || (o.air && !d.atmosphere)) continue;
        const all = new Sites(new Terrain(d), Object.keys(PLACES)); let got = null;
        for (let k = 0; k < 14 && !got; k++) { const a = k * 2.4, z = 0.7 - k * 0.1, r = Math.sqrt(1 - z * z), dir = new V(Math.cos(a) * r, z, Math.sin(a) * r); got = all.around(dir, 9000).find((q) => q.kind === kind && (!o.tier || q.tier === o.tier) && !(n-- > 0)) ?? null; }
        if (!got) continue;
        if (g.walker) { g.board?.(); await run(0.2); }
        if (g.world.sys.star.seed !== s.seed) g.arrive(s, i); await run(0.5);
        const b = w.planets[i], R = b.def.radius, f = g.flight, spot = landing(got, b), at = new V(spot.x, spot.y, spot.z);
        hour(b, got.dir, o.sun ?? 0.55);
        g.put({ key: `f${i}:${got.id}`, name: got.name, kind: got.hint, pos: at.clone().multiplyScalar(R).applyQuaternion(b.quat).add(b.pos), radius: 0, body: b, city: spot }, true);
        const t = await until(() => f.mode === 'landed', 90); if (f.mode !== 'landed') return ['did not land', f.mode, t];
        if (g.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => g.mode === 'foot', 12);
        const m = got.dir.clone().multiplyScalar(R + got.h), away = g.walker.pos.clone().sub(m).normalize(), e = level(away, m);
        stand(m.clone().addScaledVector(e, o.back ?? got.radius + 6), e.negate()); face(m.clone().setLength(R + got.h + 2)); await run(1);
        window.S = g.field.near.find((q) => q.id === got.id) ?? got; await until(() => g.field.places.has(S.id), 15); window.P = g.field.places.get(S.id) ?? null; await run(o.wait ?? 1);
        return { site: S.name, kind, tier: S.tier, world: b.def.name, type: b.def.type, built: !!window.P, mode: g.mode };
      }
      return 'none found';
    };
    /**
     * Goes to a stead (src/universe/steads.ts: village, harbour, moonbase...) as a player would, by fast travel, and gets out. `o`: nth, type (planet type), town (true: only worlds with cities), people, sun, back (metres from its middle),
     * side (radians round it, 0 is its own +Z; a harbour's +Z is the sea, so it starts inland). `window.S` is the stead, `window.P` what was built, `at(x, y, z)` turns its patch metres into planet axes.
     */
    window.stead = async (kind, o = {}) => {
      let n = o.nth ?? 0; const { enrol, STEAD } = await import('/src/universe/steads.ts'), { Country } = await import('/src/universe/outskirts.ts'), { Terrain } = await import('/src/universe/terrain.ts'), { Seat } = await import('/src/render/seat.ts'), { explorable: ex } = await import('/src/universe/sites.ts');
      for (const { s, sys } of worlds()) for (const [i, d] of sys.planets.entries()) {
        if ((o.type && d.type !== o.type) || !ex(d) || d.type === 'city' || (o.town && !d.cities.length)) continue;
        const q = enrol(new Country(new Terrain(d))); let r = q.next(); while (!r.done) r = q.next(); const got = r.value.find((x) => x.kind === kind && (!o.people || x.people === o.people) && !(n-- > 0)); if (!got) continue;
        if (g.walker) { g.board?.(); await run(0.2); } if (g.world.sys.star.seed !== s.seed) g.arrive(s, i); await run(0.5); const b = w.planets[i]; if (o.sun !== null) hour(b, got.dir, o.sun ?? 0.55);
        g.travel(`f${i}:${got.id}`, 'appear'); await until(() => g.near?.body === b && (g.mode === 'foot' || g.flight.mode === 'landed'), 40); if (g.talk.isOpen) await tap('Escape'); if (g.mode !== 'foot') { await tap('KeyE'); await until(() => g.mode === 'foot', 12); }
        const layer = g.field.layers.find((l) => l.up instanceof Map && l.makers); window.S = got; await until(() => layer.up.has(got.id), 20); window.P = layer.up.get(got.id)?.p ?? null; for (let k = 0; k < 400 && P && P.ready === false; k++) await run(0.1); await run(o.wait ?? 1);
        if (o.back !== null && g.walker) { const S2 = new Seat(b, got.dir, got.h, got.turn), a = (o.side ?? (kind === 'harbour' ? Math.PI : 0)), r2 = o.back ?? STEAD[kind].radius + 20, p = S2.global(Math.sin(a) * r2, 0, Math.cos(a) * r2, new V()), m = S2.global(0, 2, 0, new V()); stand(p, level(m.clone().sub(p), p)); face(m); await run(0.5); }
        return { stead: got.name, id: got.id, world: b.def.name, type: b.def.type, people: got.people, town: got.town?.name ?? null, built: !!P, ready: P?.ready, mode: g.mode, hour: P?.hour && F(P.hour, 1) };
      }
      return 'none found';
    };
    /**
     * Goes to a plot of the Metropole on Venar Prime (src/universe/capital: 'throne', 'grandcasino', 'velvet'...) by fast travel and gets out. `o`: back (metres from its middle), side (radians round it, 0 is its own +Z), sun (0.55 day, 0 dusk, -0.4 night),
     * walk (true: stays beside the ship). `window.S` is its stead, `window.P` the `Place` built on it, `at(x, y, z)` turns patch metres into planet axes, `window.R` the Reign. `ward` alone: `await prime('strip')` goes to the first plot of a ward.
     */
    window.prime = async (id, o = {}) => {
      const { capitalStars } = await import('/src/universe/civ.ts'), { generateSystem } = await import('/src/universe/system.ts'), { Seat } = await import('/src/render/seat.ts'), { rollOf } = await import('/src/game/steads/roll.ts'), { reignOf } = await import('/src/game/capital/reign.ts');
      const star = capitalStars()[5].star, d = generateSystem(star).planets.find((p) => p.prime); if (g.walker) { g.board?.(); await run(0.2); } if (g.world.sys.star.seed !== star.seed) { g.arrive(star, d.id); await run(0.5); }
      const b = w.planets[d.id], got = rollOf(b).finish().find((s) => s.plot.def.id === id || s.plot.ward === id); if (!got) return `no plot ${id}`; if (o.sun !== null) hour(b, got.dir, o.sun ?? 0.55);
      g.travel(`f${d.id}:${got.id}`, 'appear'); await until(() => g.near?.body === b && (g.mode === 'foot' || g.flight.mode === 'landed'), 40); if (g.talk.isOpen) await tap('Escape'); if (g.mode !== 'foot') { await tap('KeyE'); await until(() => g.mode === 'foot', 12); }
      const S2 = new Seat(b, got.dir, got.h, got.turn), me = S2.local(g.walker.pos, new V()), walked = Math.hypot(me.x, me.z); window.R = reignOf(g.field.c); window.S = got;
      if (!o.walk) { const a = o.side ?? 0, r2 = o.back ?? 85, p = S2.global(Math.sin(a) * r2, 0, Math.cos(a) * r2, new V()), m = S2.global(0, 2, 0, new V()); stand(p, level(m.clone().sub(p), p)); face(m); await run(0.3); }
      const layer = g.field.layers.find((l) => l.up instanceof Map && l.makers); await until(() => layer.up.has(got.id), 20); const q = layer.up.get(got.id)?.p ?? null; for (let k = 0; k < 400 && q && q.ready === false; k++) await run(0.1); window.P = q?.inner ?? q; await until(() => !g.locals.city?.busy && !w.pool.pending, 15); await run(o.wait ?? 1);
      return { plot: got.name, ward: got.plot.ward, cell: [got.plot.cx, got.plot.cy], mode: g.mode, built: !!q?.inner, shipAt: F(walked), grip: R.grip(got.plot.ward) };
    };
    /** Seat metres of the current site to planet axes. */
    window.at = async (x, y, z) => { const { Seat } = await import('/src/render/seat.ts'); return new Seat(w.nearest, S.dir, S.h, S.turn).global(x, y, z, new V()); };
    g.start?.(true);
  });
  const go = async (name, fn, arg) => { const t = Date.now(), r = await page.evaluate(fn, arg).catch((e) => { bad++; return `FAILED ${e.message.split('\n').slice(0, 5).join(' ')}`; }); console.log(name, JSON.stringify(r), `${((Date.now() - t) / 1000).toFixed(0)}s`); return r; };
  /** A picture; with COUNT=1, also what was drawn for it (thousand triangles, calls), and in a room, which of its parts took them. */
  const look = async (name) => { await page.evaluate(() => see()); if (nan) { const n = await page.evaluate(nan.count); if (n !== 'none') { bad++; console.log('  BAD  not a number', name, n); } else console.log('  numbers', name); } if (process.env.COUNT) console.log('  drawn', name, JSON.stringify(await page.evaluate(() => { const I = G.world.renderer.info, n = []; I.autoReset = false; for (let i = 0; i < 6; i++) { I.reset(); G.step(1e-5); n.push([Math.round(I.render.triangles / 1000), I.render.calls]); } I.autoReset = true; const S = n.sort((a, b) => a[0] - b[0]), q = G.field.inside?.deck?.group, l = []; if (q) { const hid = []; for (const g of [...q.children]) { const was = g.visible; if (!was) continue; Object.defineProperty(g, 'visible', { get: () => false, set: () => {}, configurable: true }); I.autoReset = false; I.reset(); G.step(1e-5); G.step(1e-5); I.autoReset = true; hid.push([g, was]); l.push([`${g.name || g.type}${g.count ? '*' + g.count : ''}`, Math.round(I.render.triangles / 2000), I.render.calls / 2]); } hid.forEach(([g, was]) => { delete g.visible; g.visible = was; }); } let p = S[0]; const parts = l.map(([n, t, c]) => { const r = [n, p[0] - t, p[1] - c]; p = [t, c]; return r; }).filter((r) => r[1] > 5 || r[2] > 3).sort((a, b) => b[1] - a[1]).slice(0, 14); return { least: S[0], most: S[5], parts: parts.map((r) => r.join(' ')) }; }))); await shot(name); };
  const ok = (what, yes) => { if (!yes) bad++; console.log(yes ? '  ok  ' : '  BAD ', what); };
  return { go, look, ok, done: () => console.log(bad ? `${bad} BAD` : 'all well') };
}
