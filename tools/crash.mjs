// Drives badly, so that nobody else has to. Runs into everything there is in a city and says what came of it.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/crash.mjs [part ...]   Parts: open wall tower scrape parked queue traffic lamp person rail foot nudge boom cost
export default async (page, shot, base, args) => {
  const part = (p) => !args.length || args.includes(p);
  let bad = 0;
  page.on('pageerror', (e) => { bad++; console.log('PAGE ERROR', e.stack ?? e.message); });
  page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('THREE.')) console.log('CONSOLE', m.text().slice(0, 900)); });
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/?manual&quality=${process.env.Q ?? 'low'}`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
  await page.evaluate(() => {
    const g = window.andromeda, w = g.world, draw = w.draw.bind(w), f = g.flight, C = g.cars, P = C.pile;
    w.autoScale = false;
    window.V = f.pos.constructor;
    window.run = async (secs, dt = 1 / 30, each) => { w.draw = () => {}; let n = 0; for (let t = 0; t < secs - 1e-6; t += dt) { g.step(dt); each?.(g); if (++n % 20 === 0 || w.pool.pending > 20 || g.locals.city?.busy) await new Promise((r) => setTimeout(r, 1)); } w.draw = draw; };
    window.see = async () => {
      document.querySelectorAll('.hud-banner.on').forEach((e) => e.classList.remove('on')); w.draw = () => {};
      for (let i = 0; i < 600; i++) { g.step(1e-5); await new Promise((r) => setTimeout(r, 3)); if (!w.pool.pending && !g.locals.city?.busy && i > 20) break; }
      g.fade = 1; w.draw = draw; g.step(1e-5); w.renderer.getContext().finish();
      return { mode: g.mode, tris: w.renderer.info.render.triangles, calls: w.renderer.info.render.calls };
    };
    window.until = async (cond, max = 60, each) => { let t = 0; while (!cond(g) && t < max) { await window.run(0.25, 1 / 30, each); t += 0.25; } return cond(g) ? t : `gave up after ${t}`; };
    window.tap = async (c) => { g.input.fake(c, true); await window.run(0.04); g.input.fake(c, false); };
    window.toasts = () => [...document.querySelectorAll('.hud-toast')].map((e) => e.textContent);
    window.hour = (b, d, want) => { let best = 0, bm = 9; for (let i = 0; i < 90; i++) { w.spinPlanets(g.time + (i / 90) * b.def.day); const u = d.clone().normalize().applyQuaternion(b.quat).dot(b.sunDir); if (Math.abs(u - want) < bm) { bm = Math.abs(u - want); best = (i / 90) * b.def.day; } } g.time += best; w.spinPlanets(g.time); };
    // On foot at a place in planet axes, looking along `d`.
    window.stand = (p, d) => { const W = g.walker, b = W.on.body; W.pos.copy(p); W.enter(p.clone().applyQuaternion(b.quat).add(b.pos), d.clone().applyQuaternion(b.quat)); W.pos.copy(p); W.vel.set(0, 0, 0); };
    // The car, whole again, at a place on the ground or `up` over it, going `v` along `d`. Planet axes.
    window.put = (p, d, v = 0, up = 0) => {
      const c = C.at, on = g.walker.on, R = on.body.def.radius, u = p.clone().normalize(), f = d.clone().addScaledVector(u, -d.dot(u)).normalize();
      c.hp = 100; c.fuse = 0; for (const k in c.dents) c.dents[k] = 0; C.stun = 0;
      c.pos.copy(p); c.pos.setLength(R + on.floor(p.clone().addScaledVector(u, 0.5)) + 0.08 + up); c.fwd.copy(f); C.aim.copy(f); C.tilt = -0.08;
      P.begin(on, g.locals.city, c.pos); P.seat(c); const e = P.patch.dir(f, new V()), b = c.body; b.vx = e.x * v; b.vy = 0; b.vz = e.z * v; b.wx = b.wy = b.wz = 0; b.upright = true; b.kin = false; b.wake(); C.speed = v; P.kick = 0;
    };
    // How far the worst corner of the car is inside a building, by the walker's own reckoning, which knows nothing of this one.
    const cp = new V(), was = new V();
    window.deep = () => { const c = C.at; if (!c) return 0; const u = c.pos.clone().normalize(), s = u.clone().cross(c.fwd).normalize(); let worst = 0; for (const x of [-1, 1]) for (const z of [-1, 0, 1]) { cp.copy(c.pos).addScaledVector(s, x * 1.06).addScaledVector(c.fwd, z * 2.62).addScaledVector(u, 0.7); was.copy(cp); const L = g.locals.city.layout; if (L.collide(cp, 0.001, cp.length() - L.R - 0.5)) worst = Math.max(worst, cp.distanceTo(was)); } return +worst.toFixed(3); };
    // Everything of one kind that stands within reach, by the crash code's own list.
    window.solids = (test, reach = 170) => { const o = [], n = new V(); const at = P.patch.to(g.focusP(), new V()); P.kerb.near(at.x, at.y, at.z, reach, o); return o.filter(test).map((s) => ({ s, p: P.patch.out(new V(s.x, s.y0, s.z), new V()) })).sort((a, b) => a.p.distanceTo(g.focusP()) - b.p.distanceTo(g.focusP())); };
    g.focusP = () => (C.at ? C.at.pos : g.walker.pos);
    window.slots = (what, reach = 160) => { const o = []; g.locals.city.traffic.each(g.focusP().clone(), reach, g.time, what, (q) => o.push({ ...q, pos: q.pos.clone(), fwd: q.fwd.clone(), up: q.up.clone() })); return o; };
    window.level = (d, p) => { const u = p.clone().normalize(); return d.clone().addScaledVector(u, -d.dot(u)).normalize(); };
    window.kinds = () => C.pile.cars.reduce((o, c) => ((o[c.is] = (o[c.is] ?? 0) + 1), o), {});
    window.F = (v, n = 2) => +v.toFixed(n);
    window.key = (k, on) => g.input.fake(k, on);
    // A better place to see it from: metres to the right, up and ahead of the car, looking back at it. Null for the usual one.
    const usual = C.camera.bind(C); window.eye = null;
    C.camera = (pos, quat, on, dt) => { usual(pos, quat, on, dt); if (!eye) return; aim(C.at.pos, C.at.fwd, C.at.planet, pos, quat); };
    window.hook = () => { const W = g.walker, onFoot = W.camera.bind(W); W.camera = (pos, quat, dt) => { onFoot(pos, quat, dt); if (eye) aim(W.pos, home[1], W.on.body, pos, quat); }; };
    const aim = (at, fwd, b, pos, quat) => { if (window.whom) at = whom(); const u = at.clone().normalize(), s = fwd.clone().cross(u).normalize(), p = at.clone().addScaledVector(s, eye[0]).addScaledVector(u, eye[1]).addScaledVector(fwd, eye[2]), to = at.clone().addScaledVector(u, 0.7).sub(p).normalize(), M = w.camera.matrix.clone(), z = to.clone().negate(), x = u.clone().cross(z).normalize(); quat.setFromRotationMatrix(M.makeBasis(x, z.clone().cross(x), z)).premultiply(b.quat); pos.copy(p).applyQuaternion(b.quat).add(b.pos); };
    g.start?.(true);
  });
  const go = async (name, fn, arg) => { const t = Date.now(); const r = await page.evaluate(fn, arg).catch((e) => `FAILED ${e.message.split('\n').slice(0, 4).join(' ')}`); if (typeof r === 'string' && r.startsWith('FAILED')) bad++; console.log(name, JSON.stringify(r), `${((Date.now() - t) / 1000).toFixed(0)}s`); return r; };
  const look = async (name, eye = null, whom = null) => { await page.evaluate(([e, w]) => { window.eye = e; window.whom = w && eval(w); }, [eye, whom]); console.log(name, JSON.stringify(await page.evaluate(() => see()).catch((e) => e.message))); await shot(name); await page.evaluate(() => (window.eye = window.whom = null)); };
  const ok = (what, yes) => { if (!yes) bad++; console.log(yes ? '  ok  ' : '  BAD ', what); };

  await go('arrive', async () => {
    const { decodeAddress } = await import('/src/universe/galaxy.ts'), g = andromeda, f = g.flight;
    for (const p of g.save.places) { g.arrive(decodeAddress(p.address), -1); if (g.locals.marks.some((m) => m.city)) break; }
    await run(1); const m = g.locals.marks.find((m) => m.city); hour(m.body, new V(m.city.x, m.city.y, m.city.z), 0.45); g.travel(m.key, 'appear'); await until(() => f.mode === 'landed', 20); await tap('KeyE'); await run(1); await until(() => !g.locals.city.busy && !g.world.pool.pending, 12);
    const T = g.locals.city.traffic, r = T.ride(g.walker.pos, 400); if (!r) return 'no cars'; const u = r.up.clone(); stand(r.pos.clone().addScaledVector(u, 0.4).addScaledVector(u.cross(r.fwd), -2.6), r.fwd); await run(0.3); await tap('KeyE'); await run(0.3);
    // This is about metal. What the law has to say about it is tools/law.mjs, and it would have the driver in a cell by the second accident.
    g.law.report = () => {};
    hook(); window.home = [g.cars.at.pos.clone(), g.cars.at.fwd.clone()]; return [m.name, g.mode, !!g.cars.at, F(g.cars.at?.seed ?? -1), kinds(), F(g.cars.health)];
  });

  if (part('open')) {
    const r = await go('open road', async () => { const g = andromeda, C = g.cars; let q; put(home[0], home[1], 0, 40); await until(() => (q = slots(2).find((q) => q.kind === 2 && ((q.run % 1) + 1) % 1 < 0.2)), 15); const d = level(q.fwd, q.pos); put(q.pos, d); key('KeyW', true); const v = []; let l = 0; const t0 = performance.now(); for (let i = 0; i < 6; i++) { await run(0.5, 1 / 30, () => (l = Math.max(l, C.pile.squeal))); v.push(F(C.speed, 1)); } const o = C.at.pos.clone().sub(q.pos), side = o.dot(q.pos.clone().normalize().cross(d)); key('KeyA', true); await run(0.7); key('KeyA', false); const turned = F(C.at.fwd.dot(d)); key('KeyW', false); key('KeyS', true); await run(1.2); const stop = F(C.speed, 1); key('KeyS', false); return { v, side: F(side), turned, stop, hp: F(C.at.hp), squeal: F(l) }; });
    ok('it goes, straight', r.v?.[5] > 24 && Math.abs(r.side) < 0.6);
  }
  if (part('wall')) {
    const r = await go('wall', async () => {
      const g = andromeda, C = g.cars; put(home[0], home[1]); await run(0.1); const w = solids((s) => s.ref.skin !== undefined && s.y1 - s.y0 > 16 && s.r > 7)[0], c = home[0].clone(), d = level(w.p.clone().sub(c), c), from = c.clone(); put(from, d, 30, 5); key('KeyW', true);
      let deepest = 0, top = 0, jolt = 0, last = 30; await run(3, 1 / 30, () => { const q = deep(); if (q > deepest) { deepest = q; window.DEEP = [F(C.speed), F(C.at.body.y), F(C.at.body.m[4]), F(C.at.pos.distanceTo(from))]; } top = Math.max(top, C.speed); jolt = Math.max(jolt, last - C.speed); last = C.speed; }); key('KeyW', false);
      return { deepest, deep: window.DEEP, end: F(deep(), 3), skin: w.s.ref.skin, top: F(top), jolt: F(jolt), speed: F(C.speed), hp: F(C.at.hp), dents: { ...C.at.dents } };
    });
    ok('no corner in the wall', r.deepest < 0.12); ok('stopped hard', r.jolt > 12); ok('dented, and still going', r.hp < 100 && r.hp > 0 && r.dents.front + r.dents.left + r.dents.right > 0.1); await look('wall'); await look('wall-front', [2.6, 1.6, 4.6]);
  }
  if (part('tower')) {
    const r = await go('tower', async () => {
      const g = andromeda, C = g.cars, L = g.locals.city.layout, seen = new Set(), all = [], e1 = home[1].clone(), e2 = home[0].clone().normalize().cross(e1), at = new V();
      for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) { at.copy(home[0]).addScaledVector(e1, i * 170).addScaledVector(e2, j * 170); L.around(at.x, at.y, at.z, 1, (o) => { if (seen.has(o.key)) return; seen.add(o.key); for (const v of o.vols) if (v.b <= 0 && v.t > 42 && Math.min(v.hx, v.hz) > 7 && v.taper > 0.8) { const p = L.at(o, v.x, v.z, [0, 0, 0]); all.push({ v, p: new V(p[0], p[1], p[2]).setLength(L.R + o.ground) }); } }); }
      const w = all.sort((a, b) => a.p.distanceTo(home[0]) - b.p.distanceTo(home[0]))[0]; if (!w) return `no tower in ${seen.size} blocks`; w.s = { r: Math.hypot(w.v.hx, w.v.hz) }; put(w.p.clone().addScaledVector(e1, -w.s.r - 60), e1, 0, 45); await run(1.5);
      const out = []; for (const dt of [1 / 60, 1 / 20]) { const d = level(home[1], w.p), from = w.p.clone().addScaledVector(d, -w.s.r - 60); put(from, d, 145, w.v.t * 0.6); let worst = 0, x = 0; await run(1.5, dt, () => { worst = Math.max(worst, deep()); x = Math.max(x, C.at ? C.at.pos.clone().sub(w.p).dot(d) : 0); }); out.push({ worst, past: F(x), hp: F(C.at?.hp ?? 0), v: F(C.speed), doomed: C.doomed }); if (dt > 0.03) break; }
      return [...out, [F(w.v.t), F(w.p.distanceTo(home[0]))]];
    });
    ok('never through at 145 m/s', Array.isArray(r) && r.slice(0, 2).every((a) => a.worst < 0.25 && a.past < 5)); await look('tower');
    await go('tower, reset', async () => { const g = andromeda; if (!g.cars.at) return 'on foot'; g.cars.at.fuse = 0; g.cars.at.hp = 100; put(home[0], home[1]); await run(0.5); return kinds(); });
  }
  if (part('scrape')) {
    const r = await go('scrape', async () => {
      const g = andromeda, C = g.cars, P = C.pile, tries = solids((s) => s.ref.skin !== undefined && s.y1 - s.y0 > 22 && s.r > 6 && s.pts.length === 8 && s.taper > 0.95); let out = 'no wall with room beside it';
      for (const w of tries) for (const i of [0, 2, 4, 6]) { const p = [...w.s.pts, ...w.s.pts].slice(i), a = new V(p[0], 0, p[1]), b = new V(p[2], 0, p[3]), e = b.clone().sub(a).normalize(), n = new V(e.z, 0, -e.x); if (n.dot(a) < 0) n.negate();
      const at = a.clone().addScaledVector(n, 2.2).addScaledVector(e, 2).add(new V(w.s.x, 0, w.s.z)), d = e.clone().addScaledVector(n, -0.22).normalize(); if (b.distanceTo(a) < 14) continue; const far = at.clone().addScaledVector(e, 24); put(P.patch.out(far, new V()), P.patch.way(e, new V()), 0, 5); if (deep()) continue; put(P.patch.out(at, new V()), P.patch.way(d, new V()), 26, 5); if (deep()) continue; key('KeyW', true); let worst = 0, rub = 0; const s0 = C.speed; await run(0.9, 1 / 30, () => { worst = Math.max(worst, deep()); rub = Math.max(rub, P.rub); }); key('KeyW', false); out = { worst, rub: F(rub), speed: F(C.speed), hp: F(C.at.hp), side: [F(C.at.dents.left, 3), F(C.at.dents.right, 3)] }; if (rub > 0.2) return out; }
      return out;
    });
    ok('slides along it', r.worst < 0.12 && r.speed > 8); await look('scrape');
  }
  if (part('parked')) {
    const r = await go('parked', async () => {
      const g = andromeda, C = g.cars; put(home[0], home[1]); await run(0.2); const q = slots(1).filter((q) => q.kind === 0 && q.size > 0.1 && q.pos.distanceTo(home[0]) > 8)[0]; if (!q) return 'none parked'; const d = level(q.fwd, q.pos); put(q.pos.clone().addScaledVector(d, -9), d, 24); key('KeyW', true); window.track = []; await run(0.5, 1 / 30, () => track.push([F(C.at.pos.distanceTo(q.pos), 1), C.pile.near.length, C.at.body.y - C.pile.patch.to(q.pos, new V()).y])); const k = kinds(); window.hit = C.pile.cars.filter((c) => c.is === 'loose').at(-1); const lift = F(C.height(g.walker.on)); await run(0.4); key('KeyW', false);
      const early = hit && F(hit.pos.distanceTo(q.pos)); return { k, lift, early, dents: hit && { ...hit.dents }, hp: F(C.at.hp), track: hit ? 0 : track.filter((_, i) => i % 3 === 0) };
    });
    await look('parked');
    const e = await go('parked, later', async () => { const c = window.hit; if (!c) return 'missed'; const t = await until(() => !c.body.awake, 15); const b = c.body; return [t, c.is, F(c.pos.distanceTo(andromeda.cars.at.pos)), kinds(), F(c.seed), [b.vx, b.vy, b.vz, b.wx, b.wy, b.wz].map((v) => F(v, 3)), F(b.m[4])]; });
    ok('it was shoved', r.early > 0.6 && r.k.loose > 0); ok('it came to rest', typeof e[0] === 'number'); ok('no hopping', r.lift < 0.8);
  }
  // Across the road in front of whoever is coming.
  if (part('queue')) {
    const r = await go('queue', async () => {
      const g = andromeda, C = g.cars; put(home[0], home[1], 0, 60); C.at.body.kin = true; await run(0.1); const T = () => slots(2).filter((q) => q.kind === 2 && q.speed > 5 && q.pos.distanceTo(home[0]) < 150); let q; await until(() => (q = T().find((q) => { const t = (q.run % 1 + 1) % 1; return t > 0.25 && t < 0.4; })), 15); if (!q) return 'nobody on the road'; const d = level(q.fwd, q.pos), u = q.pos.clone().normalize(), side = u.clone().cross(d);
      C.at.body.kin = false; put(q.pos.clone().addScaledVector(d, 42), side, 0); let most = 0, near = 1e9, moved = C.at.pos.clone(); await run(14, 1 / 30, () => { const l = C.pile.cars.filter((c) => c.is === 'live'); most = Math.max(most, l.length); for (const c of l) near = Math.min(near, c.pos.distanceTo(C.at.pos)); });
      return { most, near: F(near), k: kinds(), moved: F(moved.distanceTo(C.at.pos)), hp: C.at.hp, v: C.pile.cars.filter((c) => c.lane).map((c) => F(c.lane.v, 1)) };
    });
    ok('they stop', r.most > 0 && r.moved < 0.3 && r.hp === 100); await look('queue');
    const l = await go('queue, gone', async () => { const g = andromeda; put(home[0], home[1], 0, 80); g.cars.at.body.kin = true; const t = await until(() => !kinds().live, 60); g.cars.at.body.kin = false; return [t, kinds()]; });
    ok('and go on again', typeof l[0] === 'number');
  }
  if (part('traffic')) {
    const r = await go('traffic', async () => {
      const g = andromeda, C = g.cars; put(home[0], home[1], 0, 30); C.at.body.kin = true; let q; await until(() => (q = slots(2).find((q) => q.kind === 2 && q.speed > 5 && ((q.run % 1) + 1) % 1 > 0.2 && ((q.run % 1) + 1) % 1 < 0.6)), 15); if (!q) return 'nobody'; C.at.body.kin = false; const d = level(q.fwd, q.pos), u = q.pos.clone().normalize(); put(q.pos.clone().addScaledVector(d, 7.6), d.clone().negate(), 22); await run(0.4); window.hit = C.pile.cars.filter((c) => c.is === 'loose').at(-1); const k = kinds(); await run(0.3); return { k, dents: hit && { ...hit.dents }, hp: F(C.at?.hp ?? 0), v: F(C.speed) };
    });
    ok('a head-on is a head-on', r.k?.loose > 0 && r.hp < 95); await look('traffic'); await look('traffic-side', [5.5, 2.2, 5]);
  }
  if (part('lamp')) {
    const r = await go('lamp', async () => {
      const g = andromeda, C = g.cars, P = C.pile; put(home[0], home[1]); await run(0.2); const out = {}; for (const k of ['lamp', 'bin', 'hydrant', 'bench', 'table', 'crate', 'stall', 'tree']) { const all = solids((s) => s.ref.f?.k === k && !s.gone); if (!all.length) { out[k] = 'none'; continue; } let id; for (const t of all.slice(0, 5)) { const d = level(home[1], t.p); id = t.s.ref.id; put(t.p.clone().addScaledVector(d, -5.5), d, 24); await run(0.45); if (g.locals.city.broken.has(id)) break; } out[k] = [g.locals.city.broken.has(id), F(C.speed, 1), P.bits.length, F(C.at.hp, 0)]; if (k === 'lamp') { window.bit = P.bits.at(-1); } } return out;
    });
    ok('a lamp post comes down', r.lamp?.[0] === true && r.lamp[1] > 8); await look('lamp'); await look('lamp-side', [5, 2.5, 4]);
    const s = await go('lamp, seen', async () => { const g = andromeda, C = g.cars, P = C.pile; if (!window.bit) return 'no bit'; await run(2); const b = bit.body, p = bit.group.position; put(p.clone().addScaledVector(home[1], -9), home[1]); await run(0.3); return [b.awake, F(b.m[4]), F(b.y - P.floor(b.x, b.y, b.z)), bit.group.children.length]; });
    await look('lamp-down', [4, 3, -6], '() => bit.group.position'); ok('and lies down', Math.abs(s[1]) < 0.5);
  }
  if (part('person')) {
    const find = `(() => { const g = andromeda, L = g.locals.people?.folk ?? []; return [...L].filter((f) => f.here >= 1 && !f.hit).sort((a, b) => a.p.distanceTo(home[0]) - b.p.distanceTo(home[0])); })()`;
    const r = await go('leap', async (find) => {
      const g = andromeda, C = g.cars; put(home[0], home[1], 0, 0); await run(1.5); let f, L = eval(find); if (!L.length) return 'nobody about'; f = L[0]; window.who = f; const d = level(home[1], f.p); put(f.p.clone().addScaledVector(d, -24), d, 26, 0.3); key('KeyW', true); const st = new Set(); await run(1.1, 1 / 30, () => { if (f.hit) st.add(f.hit.stage); }); key('KeyW', false); return [L.length, [...st], F(f.p.distanceTo(f.hit?.pos ?? f.p))];
    }, find);
    ok('they saw it coming', r[1]?.includes('leap') || r[1]?.length); await look('leap', [-3, 1.8, 4], '() => who.hit?.pos ?? who.p');
    const t = await go('thrown', async (find) => {
      const g = andromeda, C = g.cars; put(home[0], home[1]); await run(4); let f, st, high; /* Somebody quick on their feet gets out of the way, and then it is the next one's turn. */ for (let n = 0; n < 6; n++) { f = eval(find).filter((f) => !f.sit && !f.rooted)[n]; if (!f) return 'nobody'; window.who = f; const d = level(home[1], f.p); put(f.p.clone().addScaledVector(d, -4.6), d, 17, 0.1); st = []; high = 0; window.trail = st; const each = () => { const s = f.hit?.stage ?? 'none'; if (st.at(-1) !== s) st.push(s); if (f.hit) high = Math.max(high, f.hit.off.y); }; window.eachF = each; await run(0.45, 1 / 30, each); if (st.includes('fly')) break; await run(2); } return [st.slice(), F(high), F(C.speed, 1), F(C.at.hp)];
    }, find);
    await look('thrown', [-3.5, 1.8, 3.5], '() => who.hit?.pos ?? who.p');
    // From the pavement, to see how they take it.
    const u = await go('sits up', async () => { const g = andromeda, C = g.cars, f = who, side = f.p.clone().normalize().cross(home[1]); if (!f.hit) return 'missed'; await until(() => f.hit?.stage === 'lie' || f.hit?.stage === 'sit', 8, eachF); const p = f.hit.pos.clone(); put(p.clone().addScaledVector(home[1], -7), home[1]); await run(0.2, 1 / 30, eachF); return [trail, F(p.distanceTo(f.p)), C.pile.falls.down.size]; });
    await look('lying', [-2.2, 1.9, 2.4], '() => who.hit?.pos ?? who.p'); await go('sitting', async () => { await until(() => who.hit?.stage === 'sit', 4, eachF); await run(1.9, 1 / 30, eachF); return [who.hit?.stage, toasts()]; }); await look('sitting', [-2, 1.5, 2.2], '() => who.hit?.pos ?? who.p');
    const e = await go('walks it off', async () => { const t = await until(() => !who.hit, 40, eachF); return [t, trail, who.hit && { stage: who.hit.stage, dead: !!who.hit.dead, harm: F(who.hit.harm ?? 0), out: F(who.hit.out ?? 0) }]; });
    ok('thrown, lay, sat, got up, went on', ['fly', 'lie', 'sit', 'rise', 'back', 'none'].every((s) => e[1]?.includes(s)));
  }
  if (part('rail')) {
    const r = await go('rail', async () => { const g = andromeda, C = g.cars, P = C.pile, T = g.locals.city.traffic; put(home[0], home[1]); await run(0.2); const L = []; T.lines?.beams(home[0], 900, (b) => L.push({ ...b, pos: b.pos.clone(), fwd: b.fwd.clone(), side: b.side.clone() })); if (!L.length) return 'no line here'; const b = L.sort((a, b) => a.pos.distanceTo(home[0]) - b.pos.distanceTo(home[0]))[0], d = level(b.side, b.pos); const from = b.pos.clone().addScaledVector(d, -20 - b.hx); put(from, d, 30, 0); const c = C.at; c.pos.setLength(b.pos.length() - 0.5); P.seat(c); let x = -99; await run(1.2, 1 / 30, () => (x = Math.max(x, C.at.pos.clone().sub(b.pos).dot(d)))); return [L.length, F(x), F(b.hx), F(C.speed)]; });
    if (Array.isArray(r)) ok('the line stops it', r[1] < 0); await look('rail');
  }
  if (part('cost')) {
    await go('cost', async () => { const g = andromeda, C = g.cars, P = C.pile; put(home[0], home[1], 0); key('KeyW', true); await run(1); const u = P.update.bind(P); let t = 0, n = 0, m = 0; P.update = (...a) => { const s = performance.now(); u(...a); const e = performance.now() - s; t += e; m = Math.max(m, e); n++; }; await run(8); key('KeyW', false); delete P.update; const o = { ms: F(t / n), worst: F(m), cars: kinds(), bodies: P.sim.bodies.length }; return o; });
  }
  if (part('foot')) {
    const r = await go('foot', async () => {
      const g = andromeda, C = g.cars; put(home[0], home[1]); await run(0.5); let q; await until(() => (q = slots(2).find((q) => q.kind === 2 && q.speed > 5 && ((q.run % 1) + 1) % 1 > 0.2 && ((q.run % 1) + 1) % 1 < 0.4)), 15); await tap('KeyE'); await run(0.2); if (!q || g.mode !== 'foot') return ['no', g.mode]; let T, all; const pickT = () => { all = slots(2).filter((x) => x.kind === 2 && x.speed > 5); const late = C.pile.cars.filter((c) => c.is === 'live');
      // Not right in front of somebody else's bonnet: nobody could stop for that.
      return (T = all.find((x) => { const t = ((x.run % 1) + 1) % 1, d = level(x.fwd, x.pos), p = x.pos.clone().addScaledVector(d, 34); return t > 0.15 && t < 0.55 && ![...all, ...late].some((y) => { const o = y.pos.clone().sub(p), a = o.dot(d); return y !== x && a > -28 && a < 8 && o.addScaledVector(d, -a).length() < 4; }); })); }; let p, d; const close = () => C.pile.cars.some((c) => c.is === 'live' && c.pos.distanceTo(g.walker.pos) < 20);
      for (let i = 0; i < 8 && (!p || close()); i++) { await until(pickT, 30); if (!T) return ['no room']; d = level(T.fwd, T.pos); stand(T.pos.clone().addScaledVector(d, 34), d.clone().negate()); p = g.walker.pos.clone(); await run(0.1); }
      let near = 1e9, hit = null; p.copy(g.walker.pos); await run(7, 1 / 30, () => { if (g.walker.dazed && !hit) hit = [C.pile.cars.map((c) => [c.is, F(c.pos.distanceTo(g.walker.pos)), F(Math.hypot(c.body.vx, c.body.vz), 1), c.lane && F(c.lane.v)]).filter((c) => c[1] < 9)]; for (const c of C.pile.cars) if (c.is === 'live') near = Math.min(near, c.pos.distanceTo(g.walker.pos)); }); return [F(g.walker.pos.distanceTo(p)), F(near), kinds(), hit];
    });
    ok('they stop for somebody on foot', r[0] < 0.4 && r[1] > 2.4 && r[1] < 12); await look('foot');
    const h = await go('foot, hit', async () => { const g = andromeda, C = g.cars, P = C.pile, W = g.walker, on = W.on; C.clear(); stand(home[0], home[1]); await run(0.3); const p = W.pos.clone(), d = level(home[1], p), c = P.make(on.body, p.clone().addScaledVector(d, -7), d, 0.3, 1, 'loose'); g.save.third = W.third = true; P.add(c); const e = P.patch.dir(d, new V()); c.body.vx = e.x * 13; c.body.vz = e.z * 13; c.on = 0; let dazed = 0; await run(0.9, 1 / 30, () => (dazed = Math.max(dazed, W.dazed ? 1 : 0))); return [F(W.pos.distanceTo(p)), dazed]; });
    await look('foot-hit', [-3.5, 1.8, 3.5]); ok('and being hit is noticed', h[0] > 1); await go('foot, up again', async () => { const g = andromeda; await run(4); return [g.mode, !!g.walker.dazed]; });
  }
  if (part('nudge')) {
    const r = await go('nudge', async () => { const g = andromeda, W = g.walker; if (g.mode !== 'foot') { put(home[0], home[1]); await run(0.5); await tap('KeyE'); await run(1.5); } const f = [...g.locals.people.folk].filter((f) => f.here >= 1 && !f.hit && !f.sit && !f.rooted).sort((a, b) => a.p.distanceTo(W.pos) - b.p.distanceTo(W.pos))[0]; if (!f) return 'nobody'; const d = level(home[1], f.p); stand(f.p.clone().addScaledVector(d, -1.2), d); key('KeyW', true); let off = 0, near = 9; await run(0.8, 1 / 30, () => { if (f.hit) off = Math.max(off, Math.hypot(f.hit.off.x, f.hit.off.z)); near = Math.min(near, W.pos.distanceTo(f.hit?.pos ?? f.p)); }); key('KeyW', false); return [F(off), F(near), Object.fromEntries(Object.entries(f).filter(([, v]) => typeof v !== 'object' && typeof v !== 'function')), f.hit?.stage]; });
    ok('they step aside', r[0] > 0.1); await look('nudge');
  }
  if (part('boom')) {
    const r = await go('boom', async () => { const g = andromeda, C = g.cars; if (!C.at) { const c = g.locals.city.traffic.ride(g.walker.pos, 400); stand(c.pos.clone().addScaledVector(c.up, 0.4).addScaledVector(c.up.clone().cross(c.fwd), -2.6), c.fwd); await run(0.2); await tap('KeyE'); await run(0.3); } if (!C.at) return ['no car', g.mode]; put(home[0], home[1], 14); C.at.hp = 1; C.pile.strike(C.at, 9, new V(1, 0, 0)); const a = C.doomed; await run(1.6); return [a, !!C.at, toasts()]; });
    await look('burning', [3.4, 1.9, 5]);
    const e = await go('boom, after', async () => { const g = andromeda, a = F(g.armed.kit.hull); const t = await until(() => !g.cars.at, 6); await run(0.25); return [t, !g.cars.at, a, F(g.armed.kit.hull), toasts()]; });
    ok('a warning, then thrown clear', r[0] === true && r[1] && e[1] === true); await look('boom'); await look('boom-side', [-5, 3, 6]); await go('boom, up', async () => { await run(5); return [andromeda.mode, !!andromeda.walker.dazed]; }); await look('boom-after');
  }
  console.log(bad ? `${bad} BAD` : 'all well');
};
