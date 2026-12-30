// Flies into things with no human. Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/impact.mjs [part ...]
// Parts: house mid tower landmark world scrape terrain safe guns street cost back. LOOK=0 plays without stills, LOOK=0.3,2,5 picks the moments, NIGHT=1 does it after dark, SHIP=id flies another ship.
export default async (page, shot, base, args) => {
  const part = (p) => !args.length || args.includes(p), bad = [], E = process.env;
  page.on('pageerror', (e) => { bad.push(e.message); console.log('PAGE ERROR', e.stack ?? e.message); });
  page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('THREE.')) { bad.push(m.text().slice(0, 200)); console.log('CONSOLE', m.text().slice(0, 1500)); } });
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/?manual&quality=${E.Q ?? 'low'}`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
  await page.evaluate(async (env) => {
    const g = window.andromeda, w = g.world, draw = w.draw.bind(w), f = g.flight, hit = await import('/src/universe/hullhit.ts'), { decodeAddress } = await import('/src/universe/galaxy.ts'), wr = await import('/src/universe/wreck.ts');
    w.autoScale = false;
    window.V = f.pos.constructor; window.wr = wr; window.hit = hit;
    window.run = async (secs, dt = 1 / 30, each) => { w.draw = () => {}; let n = 0; for (let t = 0; t < secs - 1e-9; t += dt) { each?.(g); g.step(dt); if (++n % 20 === 0 || w.pool.pending > 20 || g.locals.city?.busy) await new Promise((r) => setTimeout(r, 1)); } w.draw = draw; };
    window.settle = async () => { w.draw = () => {}; for (let i = 0; i < 1200; i++) { g.step(1e-5); await new Promise((r) => setTimeout(r, 3)); if (!w.pool.pending && !g.locals.city?.busy && i > 30) break; } w.draw = draw; };
    window.see = async () => { document.querySelectorAll('.hud-banner.on').forEach((e) => e.classList.remove('on')); await settle(); document.querySelectorAll('.talk').forEach((e) => (e.style.visibility = 'hidden')); g.fade = 1; g.step(1e-5); w.renderer.getContext().finish(); return { tris: w.renderer.info.render.triangles, calls: w.renderer.info.render.calls, puffs: g.havoc.show?.pall.count }; };
    window.until = async (cond, max = 60, each) => { let t = 0; while (!cond(g) && t < max) { await run(0.25, 1 / 30, each); t += 0.25; } return cond(g) ? t : `gave up after ${t}`; };
    window.toasts = () => [...document.querySelectorAll('.hud-toast')].map((e) => e.textContent);
    window.hour = (b, d, want) => { let best = 0, bm = 9; for (let i = 0; i < 90; i++) { w.spinPlanets(g.time + (i / 90) * b.def.day); const u = d.clone().normalize().applyQuaternion(b.quat).dot(b.sunDir); if (Math.abs(u - want) < bm) { bm = Math.abs(u - want); best = (i / 90) * b.def.day; } } g.time += best; w.spinPlanets(g.time); return bm; };
    // Over a town, or a world that is all town, ship in the air and nobody flying it.
    window.over = async (kind) => {
      if (g.mode === 'dead') { if (g.crash) g.crash.secs = 0; await run(0.5); }
      if (g.mode === 'foot' && g.walker) { g.board(); await run(0.5); }
      for (const p of g.save.places) { g.arrive(decodeAddress(p.address), -1); const M = g.locals.marks; if (kind === 'city' ? M.some((m) => m.city) : M.some((m) => m.body.terrain?.cityWorld)) break; }
      const m = g.locals.marks.find((m) => (kind === 'city' ? m.city : !m.city && !m.station && m.body.terrain?.cityWorld)), d = m.city ? new V(m.city.x, m.city.y, m.city.z) : g.ashore(m.body);
      hour(m.body, d, env.night ? -0.35 : 0.55);
      f.target = null; f.auto = false; f.berth = null; f.mode = 'fly'; f.vel.set(0, 0, 0); f.throttle = 0;
      f.pos.copy(d).setLength(m.body.def.radius + m.body.heightAt(d) + 1500).applyQuaternion(m.body.quat).add(m.body.pos);
      await run(0.3); return [g.world.sys.star.name, m.name, !!g.locals.city, f.attached === m.body];
    };
    // A building that passes `ok`, the nearest to here, with a clear run at it.
    window.find = (ok) => {
      const L = g.locals.city.layout, b = g.locals.city.body, at = b.toLocal(f.pos, new V()).normalize(), c = L.toCell(at.x, at.y, at.z), out = [];
      for (let i = -22; i <= 22; i++) for (let j = -22; j <= 22; j++) {
        const o = L.fetch(c.face, c.cx + i, c.cy + j); if (!o || o.kind === 'quarter' || o.kind === 'park') continue;
        for (const s of new Set(o.vols.map((v) => v.seed))) {
          const v0 = o.vols.find((v) => v.seed === s && v.hx > 2.5 && v.hz > 2.5 && v.b < 1.5); if (!v0) continue;
          const vs = wr.parts(o, { s, x: v0.x, z: v0.z }), q = { H: wr.height(vs), V: wr.volume(vs), n: vs.length, kind: o.kind, o, v: vs.reduce((a, v) => (v.hx * v.hz * (v.t - v.b) > a.hx * a.hz * (a.t - a.b) ? v : a), v0), d: Math.hypot(i, j) };
          if (ok(q)) out.push(q);
        }
      }
      return out.sort((a, b) => a.d - b.d);
    };
    // Points the ship at a spot of one of those from `far` metres out, at `v` m/s. The first clear way in is taken.
    window.aim = (q, y, far, v) => {
      const L = g.locals.city.layout, b = g.locals.city.body, { o } = q, u = o.dir, T = [];
      for (let i = 0; i < 48; i++) {
        const an = (i / 24) * Math.PI * 2 + 0.3, up = i < 24 ? 0.04 : 0.45, d = new V(o.eu[0] * Math.cos(an) + o.ev[0] * Math.sin(an), o.eu[1] * Math.cos(an) + o.ev[1] * Math.sin(an), o.eu[2] * Math.cos(an) + o.ev[2] * Math.sin(an)).addScaledVector(new V(...u), up).normalize();
        const p = hit.outOfBlock(o, L.R, q.v.x, y, q.v.z, [0, 0, 0]), P = new V(...p), S = P.clone().addScaledVector(d, far), h = hit.castCity(L, [S.x, S.y, S.z], [-d.x, -d.y, -d.z], far + 20, f.perf.radius * 0.62);
        const low = S.length() - L.R - b.heightAt(S.clone().normalize());
        if (h && h.v.seed === q.v.seed && h.o.key === o.key && low > 25) T.push({ S, d, P, far: h.far });
      }
      const t = T[0]; if (!t) return null;
      const S = t.S.applyQuaternion(b.quat).add(b.pos), P = t.P.applyQuaternion(b.quat).add(b.pos);
      f.mode = 'fly'; f.auto = false; f.place(S, P); f.vel.copy(P).sub(S).setLength(v); f.throttle = 1;
      g.chase.quat.copy(f.quat); g.combat.rest(); g.deals.fitout.hull = 1;
      return Math.round(t.far);
    };
    window.report = () => { const L = g.locals.city?.layout, l = L ? [...L.wrecks.values()].flat() : []; return { mode: g.mode, how: l.map((w) => w.how), last: l.at(-1), crash: g.crash && { how: g.crash.how, line: g.crash.line, fee: g.crash.fee }, hull: +g.deals.fitout.hull.toFixed(2), shield: Math.round(g.combat.shield), acts: g.havoc.show?.acts.size, saved: JSON.stringify(g.save.wrecks).length }; };
    g.start?.(true);
    // This is about ships and houses. Whoever flies them would be in a cell by the second one: tools/law.mjs sees to that.
    g.law.report = () => {};
    if (env.ship) { g.save.purse.ship = env.ship; g.refit(true); }
  }, { night: !!E.NIGHT, ship: E.SHIP });
  const go = async (name, fn, arg) => { const t = Date.now(); const r = await page.evaluate(fn, arg).catch((e) => { bad.push(`${name}: ${e.message.split('\n')[0]}`); return `FAILED ${e.message.split('\n')[0]}`; }); console.log(name, JSON.stringify(r), `${((Date.now() - t) / 1000).toFixed(0)}s`); return r; };
  const look = async (name) => { if (E.BARE) await page.evaluate(() => { const g = andromeda; g.havoc.show.pall.group.visible = g.combat.ord.fx.visible = false; }); console.log(name, JSON.stringify(await page.evaluate(() => see()).catch((e) => e.message))); await shot(name); };
  const want = (name, ok, got) => { console.log(ok ? 'ok  ' : 'BAD ', name, ok ? '' : JSON.stringify(got)); if (!ok) bad.push(name); };

  /** Into something, and then the stills. */
  const crash = async (name, kind, pick, y, v, times) => {
    await go(`${name} over`, (k) => over(k), kind);
    const found = await go(`${name} aim`, async ([pick, y, v, i]) => { const l = find(eval(pick));  window.hopes = l.length; for (const q of l.slice(i, i + 30)) { const far = aim(q, y < 1 ? q.H * y : y, 320, v); if (far) { window.goal = q; return { far, H: q.H, V: Math.round(q.V), n: q.n, kind: q.kind, speed: andromeda.flight.speed }; } } return null; }, [pick, y, v, +(E.IDX ?? 0)]);
    if (!found) { want(`${name}: found one`, false, await page.evaluate(() => window.hopes)); return null; }
    if (E.LOOK !== '0') await go('streets', async () => { const g = andromeda, f = g.flight, p = g.locals.city.body.toLocal(f.pos, new V()), u = f.vel.clone(), q = f.quat.clone(); await settle(); f.pos.copy(p).applyQuaternion(g.locals.city.body.quat).add(g.locals.city.body.pos); f.vel.copy(u); f.quat.copy(q); return [g.mode, Math.round(f.speed)]; });
    // Without help from the drive, which would rather not.
    const r = await go(`${name} hit`, async (v) => { const g = andromeda, f = g.flight, b = g.locals.city.body, inv = b.quat.clone().invert(), d = f.vel.clone().normalize().applyQuaternion(inv), q = inv.multiply(f.quat); const t = await until(() => g.mode === 'dead', 6, () => { if (g.mode === 'ship') { f.vel.copy(d).applyQuaternion(b.quat).multiplyScalar(v); f.quat.copy(b.quat).multiply(q); } }); return { t, ...report() }; }, v);
    const moments = E.LOOK === '0' ? [] : (E.LOOK ? E.LOOK.split(',').map(Number) : times);
    let at = 0;
    // The view stays until the show is over.
    await page.evaluate(() => { if (andromeda.crash) andromeda.crash.secs = 1e9; });
    for (const m of moments) { await page.evaluate((s) => run(s), m - at); at = m; await look(`${name}-${String(m).replace('.', '_')}`); }
    return { ...r, H: found.H, V: found.V };
  };
  const after = (name) => go(`${name} after`, async () => { const g = andromeda; if (g.crash) g.crash.secs = 0; await run(0.5); return { ...report(), toasts: toasts(), fly: g.flight.mode }; });

  if (part('house')) { const r = await crash('house', 'city', '(q) => q.kind === "built" && q.H < 14 && q.V > 900 && q.V < 5000', 0.55, 110, [0.15, 0.8, 2, 6]); want('a house is flattened', r?.mode === 'dead' && r.how.at(-1) === 4, r); const a = await after('house'); want('and life goes on', a.mode === 'ship' && a.saved > 20, a); }
  if (part('mid')) { const r = await crash('mid', 'city', '(q) => q.kind === "built" && q.H > 38 && q.H < 75 && q.V > 9000 && q.V < 42000', 0.45, 260, [0.1, 0.7, 1.8, 3, 4.5, 6.5, 10, 16]); want('a block of flats comes down', r?.mode === 'dead' && r.how.at(-1) >= 2, r); }
  if (part('tower')) { const r = await crash('tower', 'city', '(q) => q.kind === "built" && q.H > 70 && q.V > 60000 && q.V < 400000', 0.72, 290, [0.1, 1.2, 2.4, 3.4, 4.6, 6, 9, 15]); want('a tower loses its top', r?.mode === 'dead' && r.how.at(-1) >= 1, r); }
  if (part('landmark')) { const r = await crash('landmark', 'city', '(q) => q.kind === "landmark"', 0.4, 300, [0.2, 2, 8]); want('a landmark is holed', r?.mode === 'dead' && [1, 2].includes(r.how.at(-1)), r); }
  if (part('world')) { const r = await crash('world', 'world', '(q) => q.kind === "mega" && q.H > 300', 0.4, 300, [0.2, 2, 8]); want('a giant is holed', r?.mode === 'dead' && [1, 2].includes(r.how.at(-1)), r); }
  if (part('scrape')) {
    await go('scrape over', () => over('city'));
    const r = await go('scrape', async () => {
      const g = andromeda, f = g.flight, b = g.locals.city.body, q = find((q) => q.kind === 'built' && q.H > 45 && q.v.hx > 9 && q.v.n === 4 && q.v.b < 1.5 && q.v.t > 35)[0]; if (!q) return null;
      const L = g.locals.city.layout, R = f.perf.radius, { o, v } = q, side = o.lot[1] - v.x < v.x - o.lot[0] ? 1 : -1, W = (x, y, z) => new V(...hit.outOfBlock(o, L.R, x, y, z, [0, 0, 0])).applyQuaternion(b.quat).add(b.pos), h0 = g.combat.shield;
      // Along a wall, leaning into it a little.
      f.mode = 'fly'; const S = W(v.x + side * (v.hx + R * 0.55 + 1.5), 28, v.z - v.hz - 25), P = W(v.x + side * (v.hx + R * 0.55 - 6), 28, v.z + v.hz); f.place(S, P); f.vel.copy(P).sub(S).setLength(42); f.throttle = 0.8; g.chase.quat.copy(f.quat); g.combat.rest();
      let warn = 0, low = 1e9, deep = 0; await run(1.6, 1 / 30, () => { warn = Math.max(warn, g.havoc.close, g.havoc.warn); });
      return { ...report(), warn, h0, speed: f.speed, sparks: g.havoc.show.pall.count };
    });
    want('a scrape costs a little and no more', r && r.mode === 'ship' && r.shield < r.h0 && r.sparks > 0, r);
    if (E.LOOK !== '0') await look('scrape');
  }
  if (part('terrain')) {
    await go('terrain over', () => over('city'));
    const r = await go('dive', async () => { const g = andromeda, f = g.flight, up = f.up(new V()), P = f.pos.clone().addScaledVector(up, -1000).add(new V(3, 5, 7)); f.place(f.pos.clone(), P); f.throttle = 1; f.vel.copy(up).multiplyScalar(-300); g.input.fake('ShiftLeft', true); const t = await until(() => g.mode === 'dead', 12); g.input.fake('ShiftLeft', false); return { t, ...report() }; });
    want('a dive at full burn is the end', r.mode === 'dead', r);
    if (g_look()) { await page.evaluate(() => run(0.6)); await look('dive'); }
    await after('dive');
    const s = await go('shallow', async () => { await over('city'); const g = andromeda, f = g.flight, up = f.up(new V()), e = new V(0, 1, 0).cross(up).normalize(); f.place(f.pos.clone(), f.pos.clone().addScaledVector(up, -300).addScaledVector(e, 1000)); f.throttle = 0.7; f.vel.set(0, 0, 0); let hits = 0; await run(20, 1 / 30, () => { f.quat.copy(f.quat); }); return { ...report(), clear: Math.round(f.clear) }; });
    console.log('shallow run, hands off:', JSON.stringify(s));
  }
  function g_look() { return E.LOOK !== '0'; }
  if (part('safe')) for (const kind of ['city', 'world']) {
    const r = await go(`safe ${kind}`, async (kind) => {
      const g = andromeda, f = g.flight; await over(kind); const ruins = report().how.length, m = g.locals.marks.find((m) => (kind === 'city' ? m.city : !m.city && !m.station && m.body.terrain?.cityWorld)), out = []; let least = 1;
      const watch = () => { least = Math.min(least, g.deals.fitout.hull); if (g.mode === 'dead') throw new Error('crashed'); };
      for (const how of ['appear', 'warp']) { g.travel(m.key, how); out.push([how, await until(() => g.mode === 'ship' && f.mode === 'landed', 140, watch), f.mode]); f.takeoff(); await run(9, 1 / 30, watch); out.push(['up', f.mode, Math.round(f.clear)]); f.toggleLanding(); out.push(['down', await until(() => f.mode === 'landed', 60, watch)]); }
      const now = report(); return { out, least, ...now, how: now.how.slice(ruins) };
    }, kind);
    want(`coming and going by itself is safe, ${kind}`, r.least === 1 && r.how.length === 0 && r.mode === 'ship', r);
  }
  if (part('guns')) {
    await go('guns over', () => over('city'));
    const r = await go('guns', async () => {
      const g = andromeda, f = g.flight, l = find((q) => q.kind === 'built' && q.H < 13 && q.V < 4000); let q = null; for (const x of l.slice(0, 40)) if (aim(x, x.H * 0.5, 260, 1)) { q = x; break; } if (!q) return null;
      f.throttle = 0; f.vel.set(0, 0, 0); const at = f.pos.clone(), qt = f.quat.clone(), b = g.locals.city.body, p = b.toLocal(at, new V()), ql = b.quat.clone().invert().multiply(qt);
      let t = 0; g.input.fake('KeyZ', true); await until(() => report().how.some((h) => h >= 3), 45, () => { f.vel.set(0, 0, 0); f.pos.copy(p).applyQuaternion(b.quat).add(b.pos); f.quat.copy(b.quat).multiply(ql); t += 1 / 30; }); g.input.fake('KeyZ', false);
      return { ...report(), t: Math.round(t), toasts: toasts() };
    });
    want('enough of it brings a house down', r?.how?.some((h) => h >= 3), r);
    if (g_look()) { await page.evaluate(() => run(1)); await look('guns'); }
  }
  if (part('cost')) {
    await crash('cost', 'city', '(q) => q.kind === "built" && q.H > 38 && q.H < 75 && q.V > 9000 && q.V < 42000', 0.45, 260, []);
    const r = await go('cost', async () => { const g = andromeda, H = g.havoc, was = H.update.bind(H), l = []; H.update = (a, b) => { const t = performance.now(); was(a, b); l.push(performance.now() - t); }; await run(14); l.sort((a, b) => a - b); H.update = was; return { mean: l.reduce((a, b) => a + b, 0) / l.length, p95: l[Math.floor(l.length * 0.95)], worst: l.at(-1), hit: window.hitCost, layout: window.redress }; });
    want('a collapse is cheap to work out', r.p95 < 12, r);
  }
  if (part('street')) {
    await go('street over', () => over('city'));
    const r = await go('street', async () => {
      const g = andromeda, f = g.flight, m = g.locals.marks.find((m) => m.city); g.travel(m.key, 'appear'); await until(() => f.mode === 'landed', 20); g.input.fake('KeyE', true); await run(0.05); g.input.fake('KeyE', false); await run(3); await settle();
      const S = g.locals.people?.street, b = g.walker.on.body, at = g.walker.pos.clone(); if (!S) return 'no street'; const L = S.people.filter((p) => !p.sit && !p.plays), p0 = L.map((p) => p.p.distanceTo(at)), top = []; S.scare(at, 60);
      await run(5, 1 / 30, () => top.push(Math.max(...L.map((p) => p.speed)))); const p1 = L.map((p) => p.p.distanceTo(at)), near = L.map((p, i) => i).filter((i) => p0[i] < 40); await run(9); const face = near.map((i) => L[i].face.dot(at.clone().sub(L[i].p).normalize()));
      g.havoc.impact(at.clone(), new V(1, 0, 0), 40); await run(0.2);
      return { n: near.length, before: near.reduce((s, i) => s + p0[i], 0) / near.length, after: near.reduce((s, i) => s + p1[i], 0) / near.length, top: Math.max(...top), looking: face.filter((d) => d > 0.7).length, chips: g.havoc.show.shards.length };
    });
    want('people run, then look', r.n > 0 && r.after > r.before + 5 && r.looking > r.n / 2 && r.chips > 0, r);
  }
  if (part('back')) {
    const r = await crash('back', 'city', '(q) => q.kind === "built" && q.H > 30 && q.H < 60 && q.V > 9000 && q.V < 30000', 0.4, 260, [9]);
    const s = await go('return', async () => {
      const g = andromeda, L = g.locals.city.layout, k = L.wrecks.keys().next().value, body = g.locals.city.body, before = JSON.stringify(L.fetch(Math.floor(k / 67108864), Math.floor(k / 8192) % 8192, k % 8192).vols), eye = g.havoc.cam && { ...g.havoc.cam };
      g.crash.secs = 0; await run(1); const away = [g.mode, !!g.locals.city];
      // Off world and back again.
      g.leaveBody(); const f = g.flight; f.berth = null; f.mode = 'fly'; f.auto = false; f.vel.set(0, 0, 0); f.pos.copy(eye.eye).applyQuaternion(body.quat).add(body.pos); const look = eye.at.clone().applyQuaternion(body.quat).add(body.pos); f.place(f.pos.clone(), look); f.vel.set(0, 0, 0); f.throttle = 0; g.ship.cockpit = false;
      await run(0.2); await settle(); g.havoc.cam = { ...eye, t: 5 }; g.save.purse.clock += 60; await run(3); const M = g.locals.city.layout, same = JSON.stringify(M.fetch(Math.floor(k / 67108864), Math.floor(k / 8192) % 8192, k % 8192).vols) === before;
      return { away, same, ...report() };
    });
    want('it is still a ruin on return', s.same && s.acts === 1, s);
    if (g_look()) for (const [n, far, up] of [['near', 46, 15], ['foot', 24, 1.8]]) {
      await page.evaluate(([far, up]) => { const g = andromeda, q = [...g.havoc.show.acts.values()][0], h = q.r.heaps[0], L = g.locals.city.layout, b = g.locals.city.body, P = (x, y, z) => new V(...hit.outOfBlock(q.o, L.R, x, y, z, [0, 0, 0])); let best = null, bf = -1; for (let i = 0; i < 16; i++) { const a = i * 0.3927, e = P(h.x + Math.cos(a) * (h.rx + far * 0.4), up, h.z + Math.sin(a) * (h.rz + far * 0.4)), t = P(h.x, 3, h.z), d = t.clone().sub(e), l = d.length(), k = hit.castCity(L, [e.x, e.y, e.z], [d.x / l, d.y / l, d.z / l], l), s = k ? k.far : l; if (s > bf) { bf = s; best = e; } } const at = P(h.x, 5, h.z), u = at.clone().normalize(), M = new g.world.camera.matrixWorld.constructor(); g.placeCamera = () => { g.camPos.copy(best).applyQuaternion(b.quat).add(b.pos); g.camQuat.setFromRotationMatrix(M.lookAt(best, at, u)).premultiply(b.quat); }; return run(26); }, [far, up]);
      await look(`back-${n}`);
    }
    const cam = () => page.evaluate(() => { const g = andromeda; g.placeCamera = () => { g.havoc.cam.t = 8; g.havoc.view(g.camPos, g.camQuat); }; });
    if (g_look()) { await cam(); await look('back'); }
    const m = await go('mending', async () => { const g = andromeda, L = g.locals.city.layout; g.save.purse.clock += 45 * 60; await run(4); const site = report().acts, ph = [...g.havoc.show.acts.values()].map((q) => q.r.phase); return { site, ph }; });
    want('builders move in', m.ph[0] === 1, m);
    if (g_look()) await look('site');
    const n = await go('mended', async () => { const g = andromeda; g.save.purse.clock += 60 * 60; await run(4); await settle(); return { acts: g.havoc.show.acts.size, ruins: [...g.locals.city.layout.wrecks.keys()].map((k) => g.locals.city.layout.fetch(Math.floor(k / 67108864), Math.floor(k / 8192) % 8192, k % 8192).ruins?.length ?? 0) }; });
    want('and one day nobody could tell', n.acts === 0 && n.ruins[0] === 0, n);
    if (g_look()) await look('mended');
  }
  console.log(bad.length ? `\n${bad.length} PROBLEMS\n${bad.join('\n')}` : '\nall fine');
};
