// Walks up to everybody with something to sell. Run a dev server, then:
// SHOTS=shots node tools/shot.mjs tools/shops.mjs [station:faction[:role]] [city:faction[:role]] [flag] [talk] [clear:metres] ...
export default async (page, shot, base, args) => {
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack ?? e.message));
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/?manual&quality=low`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
  await page.evaluate(async () => {
    const g = window.andromeda, w = g.world, draw = w.draw.bind(w);
    w.autoScale = false;
    const { People } = await import('/src/game/people.ts'), { Bazaar } = await import('/src/render/bazaar.ts');
    const { capitalStars } = await import('/src/universe/civ.ts');
    window.capital = (f) => capitalStars().find((c) => c.faction.id === f).star;
    window.run = async (secs, dt = 1 / 30) => { w.draw = () => {}; let n = 0; for (let t = 0; t < secs; t += dt) { g.step(dt); bazaar?.update(dt, g.time, w.camPos); if (++n % 10 === 0) await new Promise((r) => setTimeout(r, 1)); } };
    window.bazaar = null;
    window.see = async () => {
      document.querySelectorAll('.hud-banner.on').forEach((e) => e.classList.remove('on'));
      w.draw = () => {};
      for (let i = 0; i < 300; i++) { g.step(1e-4); bazaar?.update(0.016, g.time, w.camPos); await new Promise((r) => setTimeout(r, 4)); if (!w.pool.pending && !g.locals.city?.busy && i > 30) break; }
      w.draw = draw; g.fade = 1; g.step(1e-4); w.renderer.getContext().finish();
      return { tris: w.renderer.info.render.triangles, calls: w.renderer.info.render.calls };
    };
    const meet = g.locals.meet.bind(g.locals);
    // The same people as ever, plus keepers.
    g.locals.meet = (on) => {
      meet(on);
      const old = g.locals.people, posts = on.station ? on.station.posts : bazaar?.posts;
      if (!old || !posts) return;
      old.dispose();
      g.locals.people = new People(w, on, old.faction, old.find, old.max, on.station?.def.seed ?? 5, old.company, posts, on.station ? on.station.def.seed : 77);
    };
    // A walker who stands and looks where told, in the footing's axes.
    window.stand = (from, to) => { const k = g.walker; k.pos.copy(from); const up = k.on.up(k.pos, from.clone()), d = to.clone().sub(from).addScaledVector(up, -1.68).normalize(); k.pitch = Math.asin(d.dot(up)); k.fwd.copy(d).addScaledVector(up, -d.dot(up)).normalize(); k.face.copy(k.fwd); k.vel.set(0, 0, 0); k.third = false; };
    window.post = (role) => (bazaar ?? g.walker.on.station).posts.find((p) => p.role === role);
    window.head = (p, h = 1.5) => p.pos.clone().addScaledVector(g.walker.on.up(p.pos, p.pos.clone()), h);
    // Walks from a few metres off straight at the counter, and says where that ends.
    window.approach = async (role) => { const p = post(role), a = p.front.clone().addScaledVector(p.face, 5); stand(a, head(p)); g.input.fake('KeyW', true); await run(4); g.input.fake('KeyW', false); await run(0.6); const f = g.walker.pos; return { stopped: +f.distanceTo(p.front).toFixed(2), keeper: +f.distanceTo(p.pos).toFixed(2), who: g.locals.people.keeper(g.focus(), 2.4), far: g.locals.people.keeper(a.applyQuaternion(g.walker.on.quat).add(g.walker.on.pos), 2.4) }; };
  });
  const go = async (label, fn, arg) => { const r = await page.evaluate(fn, arg); console.log(label, JSON.stringify(r)); return r; };
  const see = async (name) => { await go(name, () => see()); await shot(name); };
  await page.evaluate(() => run(0.5));
  await page.click('#launch');
  await page.addStyleTag({ content: '.hud-hint, .hud-toasts, .hud-prompt, .mark { display: none; }' });
  const ROLES = ['market', 'work', 'hunt', 'yard', 'arms', 'groups'];
  const visit = async (tag, roles, wide = true) => {
    for (const r of roles) {
      await go(`${tag} ${r}`, (r) => approach(r), r);
      await go('look', (r) => { const p = post(r); stand(p.front, head(p)); return run(1); }, r);
      await see(`${tag}-${r}`);
      if (!wide) continue;
      await go('back off', (r) => { const p = post(r), side = p.face.clone().cross(andromeda.walker.on.up(p.pos, p.pos.clone())); stand(p.front.clone().addScaledVector(p.face, 4).addScaledVector(side, 1.6), head(p, 1.9)); return run(0.3); }, r);
      await see(`${tag}-${r}-wide`);
    }
  };
  for (const a of args) {
    const [what, f = '0', role] = a.split(':');
    if (what === 'station') {
      await go('dock', async (f) => { const g = andromeda; g.arrive(capital(f), -1); const s = g.locals.stations[0]; g.flight.berthAt(s); g.moor(); for (let i = 0; i < 400 && !s.ready; i++) { await run(0.1); } g.stepOut(); await run(1); return [s.ready, s.def.kind, s.def.name, s.side, s.posts.map((p) => p.role), s.signs.y, g.locals.people.keepers().map((k) => `${k.name} ${k.role}`)]; }, +f);
      if (!role) { await go('hall', () => { const s = andromeda.walker.on.station, d = s.docks[0].pos, p = post('market').pos; stand(d.clone().setY(p.y).add({ x: 0, y: 0, z: 14 }), p.clone().setY(p.y + 2)); return run(0.3); }); await see(`s${f}-hall`); }
      if (role !== 'none') await visit(`s${f}`, role ? [role] : ROLES);
      await go('pull', () => { const st = andromeda.walker.on.station; let bad = []; for (const p of st.posts) { const q = p.front.clone(); st.collide(q, 0.4); if (q.distanceTo(p.front) > 0.02) bad.push([p.role, 'front', q.distanceTo(p.front)]); const c = p.pos.clone(); st.collide(c, 0.4); if (c.distanceTo(p.pos) < 0.5) bad.push([p.role, 'open counter']); } for (const w of st.walks) { const v = w.pos.clone(); for (let t = 0; t <= w.length; t += 1) { v.copy(w.pos).addScaledVector(w.dir, t); const q = v.clone(); st.collide(q, 0.35); if (q.distanceTo(v) > 0.05) { bad.push(['walk', ...v.clone().sub(st.offset).toArray().map((x) => +x.toFixed(1))]); break; } } } return bad; });
    } else if (what === 'city') {
      await go('land', async (f) => {
        const g = andromeda, V = g.flight.pos.constructor;
        g.arrive(capital(f), -1);
        const m = g.locals.marks.find((m) => m.city) ?? { body: g.world.planets.find((p) => p.def.type === 'city') }, b = m.body, l = m.city ? new V(m.city.x, m.city.y, m.city.z) : new V(0.3, 0.2, 1).normalize();
        window.dayside = () => { const n = b.toLocal(g.flight.pos, new V()).normalize(); return n.applyQuaternion(b.quat).dot(b.sunDir); };
        g.flight.place(l.clone().multiplyScalar(b.def.radius + 3000).applyQuaternion(b.quat).add(b.pos), b.pos);
        for (let i = 0; i < 60 && !g.locals.city; i++) await run(0.1);
        const pad = g.locals.city.layout.pad(l.x, l.y, l.z, 14000);
        const at = new V(...pad.dir).multiplyScalar(b.def.radius + pad.h + g.flight.perf.clearance).applyQuaternion(b.quat).add(b.pos), F = g.flight;
        F.place(at, at.clone().add(new V(...pad.heading).applyQuaternion(b.quat)), new V(...pad.dir).applyQuaternion(b.quat));
        F.land.dir.set(...pad.dir); F.land.up.copy(F.land.dir); F.land.h = pad.h; F.land.fwd.set(...pad.heading);
        F.mode = 'landing'; F.seek = null; F.gear = 1;
        for (let i = 0; i < 60 && F.mode !== 'landed'; i++) await run(0.5);
        const t0 = performance.now();
        window.bazaar = new (await import('/src/render/bazaar.ts')).Bazaar(g.world, b, pad, { faction: g.locals.city.faction.id, seed: 5, clear: window.clear ?? g.ship.radius, roof: (x, y, z) => g.locals.city.layout.roof(x, y, z) });
        const t1 = performance.now(); let worst = 0;
        for (let i = 0; i < 200 && !bazaar.ready; i++) { const a = performance.now(); bazaar.update(0.016, 0, g.world.camPos); worst = Math.max(worst, performance.now() - a); }
        g.stepOut();
        const on = g.walker.on, col = on.collide.bind(on);
        on.collide = (p, r) => { col(p, r); bazaar.collide(p, r); };
        await run(1);
        const c = bazaar.pos.clone().sub(b.toLocal(F.pos, new V()));
        return { town: pad.name, mode: F.mode, made: +(t1 - t0).toFixed(1), worst: +worst.toFixed(1), off: +c.length().toFixed(1), sun: dayside(), tris: bazaar.group.children.map((m) => m.geometry.index.count / 3), floors: bazaar.posts.map((p) => +(on.floor(p.front) - on.height(p.pos)).toFixed(3)), walls: bazaar.posts.map((p) => { const q = p.front.clone(); col(q, 0.4); return +q.distanceTo(p.front).toFixed(3); }) };
      }, +f);
      const field = async (n) => { await go('field', () => { const g = andromeda, k = g.walker, b = window.bazaar, up = b.pos.clone().normalize(), x = up.clone().set(-1, 0, 0).applyQuaternion(b.quat), z = up.clone().set(0, 0, 1).applyQuaternion(b.quat); stand(b.pos.clone().addScaledVector(x, 13).addScaledVector(z, 10.5), b.pos.clone().addScaledVector(up, 2.4)); return [k.pos.length(), run(0.2)]; }); await see(n); };
      if (!role) { await field(`c${f}-field`); await go('aisle', () => { const b = window.bazaar, up = b.pos.clone().normalize(), x = up.clone().set(-1, 0, 0).applyQuaternion(b.quat); stand(b.pos.clone().addScaledVector(x, 9.5), b.pos.clone().addScaledVector(up, 1.7)); return run(0.3); }); await see(`c${f}-aisle`); }
      await visit(`c${f}`, role ? [role] : ['market', 'arms', 'groups'], false);
      await go('night', async () => { const g = andromeda, d = bazaar.body.def.day; for (let i = 0; i < 40 && dayside() > -0.35; i++) { g.time += d / 40; await run(0.05); } for (let i = 0; i < 90; i++) await run(0.1); return dayside(); });
      if (!role) { await field(`c${f}-night`); await visit(`n${f}`, ['work'], true); }
    } else if (what === 'flag') {
      await go('aboard', async () => { const g = andromeda; g.deals.p.credits = 2e6; g.flight.berthAt(g.locals.stations[0]); g.moor(); g.deals.buyShip('sovereign', 'Second Wind'); await run(1); const s = g.command.ship; g.flight.berthAt(s); g.moor(); for (let i = 0; i < 300 && !s.ready; i++) await run(0.1); await run(1); g.stepOut(); await run(1); return [s.ready, s.posts.map((p) => p.role), g.locals.people.keepers()]; });
      await go('hall', () => { const s = andromeda.walker.on.station, p = post('yard').pos; stand(s.docks[0].pos.clone().setY(p.y).add({ x: 0, y: 0, z: 14 }), p.clone().setY(p.y + 2)); return run(0.3); });
      await see('f-hall');
      await visit('f', ['yard', 'arms']);
    } else if (what === 'talk') {
      const say = (name, opt) => page.evaluate(async ([opt]) => { const { Talk } = await import('/src/ui/talk.ts'), K = await import('/src/game/keepers.ts'); window.talk ??= new Talk(document.querySelector('.hud').parentElement); const k = K.keeperAt(12, 'arms', 0), a = { visits: 0, standing: 10 }; window.picked = 0; andromeda.hud.show(false); talk.open(opt ? { name: 'Halcyon Drift', title: 'Rustwake freighter, 2.4 km', css: '#ff8258', radio: true, line: 'Nice ship. Is any of it loose?', options: [{ label: 'Just saying hello', pick() {} }, { label: 'Got anything to sell?', pick() {} }, { label: 'Stand by to be boarded', note: 'They will not like it', pick() {} }, { label: 'Never mind', pick() {} }] } : { name: k.name, title: k.title, css: '#f2b25c', line: K.speak(k, a, 'hello'), options: [{ label: 'Show me what you have', pick() { window.picked = 1; } }, { label: 'Buy the Long Goodbye', note: '6,800 cr', off: 'You have 1,200 cr', pick() { window.picked = 2; } }, ...K.asks(k).map((q) => ({ label: q.q, pick() {} })), { label: 'Goodbye', pick() { talk.close(); } }] }); talk.choose(1); const was = window.picked; talk.choose(0); return [was, window.picked, talk.isOpen]; }, [opt]).then((r) => { console.log(name, JSON.stringify(r)); return page.waitForTimeout(700); }).then(() => shot(name));
      await say('talk-shop', false);
      await say('talk-radio', true);
      await page.setViewportSize({ width: 1600, height: 900 });
      await say('talk-wide', false);
      await page.setViewportSize({ width: 960, height: 540 });
      await page.evaluate(() => { andromeda.input.onUnlock = () => {}; document.exitPointerLock?.(); });
      await page.waitForTimeout(300);
      await page.click('.talk li:last-child button', { timeout: 4000 }).catch((e) => console.log('NO CLICK', e.message.slice(0, 700)));
      console.log('closed by mouse', await page.evaluate(() => !talk.isOpen));
      await page.evaluate(() => { talk.close(); andromeda.hud.show(true); andromeda.input.enabled = true; andromeda.paused = false; });
    } else if (what === 'clear') await page.evaluate((c) => { window.clear = c; }, +f);
  }
};
