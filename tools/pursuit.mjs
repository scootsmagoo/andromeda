// Breaks the law, so that nobody else has to. Steals a car, has the town mind, runs for it through the streets and says who came after it and how they drove.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/pursuit.mjs [part ...]   Parts: beat station chase night block foot steal drones gunship ship calm looks   STYLE=brass|clean|patched|crystal|organic
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const part = (p) => !args.length || args.includes(p), { go, look, ok, done } = await play(page, shot, base), style = process.env.STYLE ?? '', tag = style ? `${style}-` : '';
  page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('THREE.')) console.log('CONSOLE', m.text().slice(0, 900)); });
  const a = await go('arrive', async (style) => {
    const { decodeAddress } = await import('/src/universe/galaxy.ts'), P = await import('/src/game/towns/pursuit-path.ts'), { Streets } = await import('/src/universe/citymap.ts'), { Cruisers } = await import('/src/game/towns/pursuit-cars.ts'), f = G.flight, C = G.cars, was = []; let n = 0;
    window.PATH = P; window.CR = Cruisers; window.OUT = []; Cruisers.onOfficers = (at, face, n) => OUT.push({ n, far: F(at.distanceTo(me())) });
    for (const p of G.save.places) { G.arrive(decodeAddress(p.address), -1); await run(0.3); const m = G.locals.marks.find((m) => m.city); if (!m) continue; const { FACTIONS } = await import('/src/universe/civ.ts'), s = FACTIONS[m.body.def.cities[0]?.faction ?? G.world.sys.civ.faction?.id ?? 1].style; was.push(s); if (!style || s === style) { n = 1; break; } }
    if (!n) return ['no such town', was];
    const m = G.locals.marks.find((m) => m.city); window.HERE = [m.body, new V(m.city.x, m.city.y, m.city.z)]; hour(...HERE, 0.45); G.travel(m.key, 'appear'); await until(() => f.mode === 'landed', 20); await tap('KeyE'); await run(1); await until(() => !G.locals.city.busy && !G.world.pool.pending, 12);
    window.me = () => C.at?.pos ?? G.walker?.pos ?? G.near.body.toLocal(f.pos, new V());
    window.L = () => G.locals.city.layout; window.layer = () => G.field.layers.find((l) => l.cops && l.onSiren !== 0);
    window.want = (n, state = n ? 'chase' : 'calm') => { const l = G.law; l.level = n; l.state = state; if (n && !l.seen) l.spot(me(), G.time); if (!n) l.seen = null; };
    window.grab = async () => { const T = G.locals.city.traffic; let r = null; for (let i = 0; i < 20 && !r; i++) { r = T.ride(me(), 400); if (!r) await run(0.5); } if (!r) return false; const u = r.up.clone(); stand(r.pos.clone().addScaledVector(u.clone().cross(r.fwd), 2.4), r.fwd); await run(0.2); await tap('KeyE'); await run(0.2); return !!C.at; };
    window.inside = (c) => { const u = c.pos.clone().normalize(), s = u.clone().cross(c.fwd).normalize(), p = new V(), o = new V(); let w = 0; for (const x of [-1, 1]) for (const z of [-1, 0, 1]) { p.copy(c.pos).addScaledVector(s, x * 1.0).addScaledVector(c.fwd, z * 2.5).addScaledVector(u, 0.7); o.copy(p); if (L().collide(p, 0.001, p.length() - L().R - 0.5)) w = Math.max(w, p.distanceTo(o)); } return w; };
    const S = new Streets(L()), lead = {}, pts = new Float64Array(200); let way = null, leg = 0;
    // Drives as a person would who had somewhere to be: along the streets, on the right, slowing for corners.
    window.route = (blocks) => { const at = me(), N = L().N; for (let i = 0; i < 40; i++) { const ang = Math.random() * 6.28, u = at.clone().normalize(), e = new V(0, 1, 0).cross(u).normalize(), t = at.clone().addScaledVector(e, Math.cos(ang) * blocks * 190).addScaledVector(u.cross(e), Math.sin(ang) * blocks * 190), w = P.layWay(S, L(), at, t); if (w && w.at.length > 2) { way = w; leg = 0; return w.at.length; } } return 0; };
    window.steer = (rush = false) => { const c = C.at; if (!c || !way) return; const pp = C.pile.patch, q = pp.to(c.pos, new V()), n = way.at.length; for (let i = 0; i < n; i++) { const d = way.at[i], p = pp.to(new V(...d).multiplyScalar(c.pos.length()), new V()); pts[i * 2] = p.x; pts[i * 2 + 1] = p.z; } P.follow(pts, n, way.half, way.rail, q.x, q.z, 8 + C.speed * 0.6, 0.6, leg, lead); leg = lead.leg; if (lead.all < 60) route(9); const d = pp.way(new V(lead.x - q.x, 0, lead.z - q.z).normalize(), new V()); C.aim.copy(d); const cap = P.braking(P.cornering(lead.turn, lead.tight) * 1.1, lead.left - lead.tight * 0.7, 12), v = C.speed; G.input.fake('KeyW', v < cap); G.input.fake('KeyS', v > cap + 4); G.input.fake('ShiftLeft', rush && lead.left > 160); };
    window.idle = () => { for (const k of ['KeyW', 'KeyS', 'ShiftLeft', 'Space', 'KeyC']) G.input.fake(k, false); };
    /** Runs, watching everybody. */
    window.watch = async (secs, each) => { const o = { most: 0, near: 1e9, deep: 0, by: 0, top: 0, stuck: 0, seen: 0, spots: 0, lost: 0, hp: 0, worst: 0 }, still = new Map(), had = new Set(); let t = 0, first = null; await run(secs, 1 / 30, () => { each?.(); t += 1 / 30; const Q = layer().cops; for (const k of had) if (!Q.includes(k)) { (o.why ??= []).push([k.car.is, k.doing, k.last, F(k.car.hp, 0), F(k.age, 0), k.fails]); had.delete(k); o.gone = (o.gone ?? 0) + 1; } o.most = Math.max(o.most, Q.length); let near = 1e9; for (const k of Q) { had.add(k); const d = k.pos.distanceTo(me()); k.last = F(d, 0); near = Math.min(near, d); o.top = Math.max(o.top, k.v); o.deep = Math.max(o.deep, inside(k.car)); if (k.sees) o.seen += 1 / 30; const s = Math.abs(k.v) < 1 && k.doing === 'hunt' && d > 22 ? (still.get(k) ?? 0) + 1 / 30 : 0; still.set(k, s); o.stuck = Math.max(o.stuck, s); } o.near = Math.min(o.near, near); if (near < 14) { o.by += 1 / 30; first ??= t; } }); idle(); o.first = first; o.cars = had.size + (o.gone ?? 0); o.hp = C.at?.hp ?? 0; for (const k in o) if (typeof o[k] === 'number') o[k] = F(o[k]); return o; };
    // Somewhere to see it from: metres right, up and ahead of whoever, looking at them.
    const w = G.world, draw = w.draw.bind(w); window.eye = null; w.draw = draw;
    const usual = G.placeCamera.bind(G); G.placeCamera = (dt) => { usual(dt); if (!eye) return; const t = eye.at(), b = G.near.body, u = t.clone().normalize(), f = eye.fwd().clone(); f.addScaledVector(u, -f.dot(u)).normalize(); const s = f.clone().cross(u), p = t.clone().addScaledVector(s, eye.r).addScaledVector(u, eye.u).addScaledVector(f, eye.f), z = p.clone().sub(t).addScaledVector(u, -0.8).normalize(), x = u.clone().cross(z).normalize(), y = z.clone().cross(x); G.camPos.copy(p).applyQuaternion(b.quat).add(b.pos); G.camQuat.setFromRotationMatrix(w.camera.matrix.clone().makeBasis(x, y, z)).premultiply(b.quat); w.camera.position.copy(G.camPos); w.camera.quaternion.copy(G.camQuat); w.camera.updateMatrixWorld?.(); };
    await run(2); window.home = me().clone();
    return [m.name, G.mode, G.locals.city.faction.style, !!layer(), was];
  }, style);
  if (!Array.isArray(a) || !a[3]) { done(); return; }
  const from = async (name, r, u, f, who = 'car') => { await page.evaluate(([r, u, f, who]) => { const c = who === 'car' ? G.cars.at : who === 'cop' ? layer().cops.slice().sort((a, b) => a.pos.distanceTo(me()) - b.pos.distanceTo(me()))[0]?.car : null, at = c ? c.pos.clone() : window.target?.() ?? me().clone(), fw = c ? c.fwd.clone() : window.toward?.() ?? G.walker.fwd.clone(); window.eye = { r, u, f, at: () => at, fwd: () => fw }; }, [r, u, f, who]); await look(name); await page.evaluate(() => (window.eye = null)); };

  if (part('beat')) {
    const r = await go('beat', async () => { want(0); let t = 0, deep = 0, v = 0, gone = 0; await until(() => layer().cops.length > 0, 30); const k = layer().cops[0]; if (!k) return 'nobody'; const p = k.pos.clone(); await run(14, 1 / 30, () => { if (layer().cops[0] !== k) return; t++; deep = Math.max(deep, inside(k.car)); v = Math.max(v, k.v); gone = k.pos.distanceTo(p); }); return { deep: F(deep), v: F(v), gone: F(gone), near: F(k.pos.distanceTo(me())), doing: k.doing, fails: k.fails }; });
    ok('one goes its rounds', r.gone > 25 && r.deep < 0.4 && r.v < 17); await from(`${tag}beat`, 3.4, 1.7, 5, 'cop');
  }
  if (part('station')) {
    const r = await go('station', async () => { want(0); const { cornerDir } = PATH, { faceOf } = await import('/src/universe/citymap.ts'), at = {}, p = me(), l = L(), face = faceOf(l.N, p.x, p.y, p.z, at), o = l.fetch(face, Math.floor(at.x), Math.floor(at.y)); if (!o) return 'no block'; const s = l.scheme(o), c = s.civic.precinct; if (!c) return 'no station'; const d = cornerDir(l.N, s.face, c[0] + 0.5, c[1] - 0.8), q = new V(...d).multiplyScalar(l.R); if (G.cars.at) { await tap('KeyE'); } stand(q, new V(...cornerDir(l.N, s.face, c[0] + 0.5, c[1])).multiplyScalar(l.R).sub(q)); await run(1); await until(() => !G.locals.city.busy, 15); await run(8); const k = layer().idle; window.target = () => k[0].pos.clone(); window.toward = () => k[0].fwd.clone(); return { parked: k.length, far: k[0] && F(k[0].pos.distanceTo(me())) }; });
    ok('two stand at the station', r.parked > 0); if (r.parked) await from(`${tag}station`, 4.5, 2, 6, 'x');
  }
  const chase = async (name, level, night) => {
    const r = await go(name, async ([level, night]) => {
      hour(...HERE, night ? -0.35 : 0.45); want(0); if (!G.cars.at) { stand(home, new V(1, 0, 0)); await run(1); if (!(await grab())) return 'no car'; } G.cars.at.hp = 100; route(10); await run(1); want(level); const t0 = performance.now();
      const o = await watch(24, () => { steer(); if (G.cars.at) { G.cars.at.hp = Math.max(G.cars.at.hp, 60); } }); o.ms = F((performance.now() - t0) / 720); const s = layer().cops.map((k) => [k.doing, k.part, F(k.pos.distanceTo(me()), 0), F(k.v, 0), k.sees]); return { ...o, s, v: F(G.cars.speed), wrecks: G.cars.pile.cars.filter((c) => c.own && c.is === 'loose').length };
    }, [level, night]);
    ok('they catch up', r.first !== null && r.first < 20); ok('they stay with it', r.by > 5); ok('nobody goes through a house', r.deep < 0.6); ok('nobody is stuck for long', r.stuck < 4); ok('no more than four', r.most <= 4);
    return r;
  };
  if (part('chase')) { await chase('chase', 3, false); await look(`${tag}chase`); await from(`${tag}chase-front`, 3.2, 2.2, 9); await from(`${tag}cop`, 3.2, 1.5, 4.6, 'cop'); }
  if (part('night')) { await chase('night', 4, true); await look(`${tag}night`); await from(`${tag}night-front`, 4, 2.6, 11); await from(`${tag}night-cop`, 3, 1.4, 4.6, 'cop'); }
  if (part('fast')) {
    const r = await go('away', async () => { want(0); if (!G.cars.at) await grab(); G.cars.at.hp = 100; route(12); want(2); await watch(14, () => steer()); G.law.level = 2; const o = await watch(25, () => { steer(true); if (G.cars.at) G.cars.at.hp = 100; }); return { ...o, age: F(layer().h.age) }; });
    ok('it can be got away from', r.by < 16);
  }
  if (part('block')) {
    const r = await go('block', async () => {
      hour(...HERE, 0.35); want(0); if (!G.cars.at) { stand(home, new V(1, 0, 0)); await run(1); await grab(); } await run(2); route(12); want(3); const b = () => layer().block; const t = await until(() => b().up, 60, () => { steer(); G.cars.at.hp = 100; }); if (!b().up) return ['never', t];
      const far = F(b().mid.distanceTo(me())); await until(() => b().mid.distanceTo(me()) < 60 || !b().up, 14, () => { steer(); G.cars.at.hp = 100; }); idle(); window.target = () => b().mid.clone(); window.toward = () => b().fwd.clone().negate(); return { t, far, cars: b().cops.length, bars: b().bars.length, now: F(b().mid.distanceTo(me())), up: b().up };
    });
    ok('a block goes up in time', r.up && r.far > 150 && r.cars > 1); if (r.up) { await from(`${tag}block`, -6, 3.4, 21, 'x'); await look(`${tag}block-seen`); }
    const s = await go('spikes', async () => { const b = layer().block, s = b.spikes; if (!s) return 'gone'; const C = G.cars, c = C.at, on = G.walker.on; c.flat = 0; c.hp = 100; const p = s.pos.clone().addScaledVector(s.fwd, -26); c.pos.copy(p).setLength(L().R + on.floor(p) + 0.1); c.fwd.copy(s.fwd); C.aim.copy(s.fwd); C.pile.seat(c); const e = C.pile.patch.dir(s.fwd, new V()); c.body.vx = e.x * 25; c.body.vz = e.z * 25; G.input.fake('KeyW', true); await run(1.6); idle(); return { flat: c.flat, say: toasts().at(-1), hp: F(c.hp) }; });
    ok('spikes do what spikes do', s.flat === 1);
  }
  if (part('foot')) {
    const r = await go('foot', async () => { hour(...HERE, 0.3); want(0); OUT.length = 0; if (G.cars.at) { idle(); await until(() => Math.abs(G.cars.speed) < 1, 12); G.cars.at.flat = 0; await tap('KeyE'); } await run(3); G.armed.kit.hull = 100; want(2); const o = await watch(26); return { ...o, OUT, s: layer().cops.map((k) => [k.doing, F(k.pos.distanceTo(me()), 0), F(k.door), k.crew]) }; });
    ok('they stop short and get out', r.OUT?.length > 0 && r.near > 4); await from(`${tag}foot`, 3.4, 1.8, 5.2, 'cop'); await look(`${tag}foot-seen`);
  }
  if (part('steal')) {
    const r = await go('steal', async () => { if (!layer().cops.some((k) => k.doing === 'halt')) { want(2); await until(() => layer().cops.some((k) => k.doing === 'halt'), 40); } const k = layer().cops.find((k) => k.doing === 'halt'); if (!k) return 'none stopped'; const u = k.pos.clone().normalize(); stand(k.pos.clone().addScaledVector(u.cross(k.car.fwd), 2.3), k.car.fwd); await run(0.2); const said = prompts(); await tap('KeyE'); await run(0.4); const c = G.cars.at, p = prompts(); await tap('KeyY'); await run(0.3); route(10); await run(6, 1 / 30, () => steer()); idle(); const s = { said, in: !!c?.own, p, wail: layer().wail, pull: G.cars.pile.cars.filter((q) => q.lane?.aside > 0.5).length, live: G.cars.pile.cars.filter((q) => q.lane).length, sirens: G.cars.pile.sirens.length }; return s; });
    ok('it can be driven off in', r.in && r.wail && /iren/.test(r.p)); await look(`${tag}stolen`);
  }
  if (part('drones')) {
    const r = await go('drones', async () => { hour(...HERE, -0.3); if (G.cars.at) { idle(); await until(() => Math.abs(G.cars.speed) < 1, 12); await tap('KeyE'); } want(3); let deep = 0; const F0 = () => layer().flyers.all; await until(() => F0().filter((f) => f.sees).length > 1, 30, () => { for (const f of F0()) { const p = f.mid.clone(); if (L().collide(p, 0.01, p.length() - L().R - 1)) deep = Math.max(deep, p.distanceTo(f.mid)); } }); const s = F0().map((f) => [F(f.mid.distanceTo(me())), f.sees, F(f.hp)]); return { n: F0().length, deep: F(deep), s }; });
    ok('drones find the player', r.s?.some((q) => q[1])); ok('and keep out of the walls', r.deep < 0.6);
    await page.evaluate(() => { const f = layer().flyers.all[0]; if (f) { window.target = () => f.mid.clone(); window.toward = () => f.face.clone(); } }); await look(`${tag}drones-seen`); await from(`${tag}drone`, 2, 0.4, 3, 'x'); await from(`${tag}drone-wide`, 14, -6, 16, 'x');
    const q = await go('shot down', async () => { await arm('rifle').catch(() => arm(Object.keys(ARMS)[0])); const f = layer().flyers.all[0]; let n = 0; await until(() => f.dead, 12, () => { face(f.mid); G.input.fake('Mouse0', n++ % 4 < 2); }); G.input.fake('Mouse0', false); const d = f.dead; await run(4); return { dead: d, down: f.down, hp: F(f.hp) }; });
    ok('a drone comes down', q.dead && q.down);
  }
  if (part('gunship')) {
    const r = await go('gunship', async () => { hour(...HERE, 0.12); G.armed.kit.hull = 100; want(4); let deep = 0, st = new Set(), s = () => layer().flyers.all.find((f) => f.big); const t = await until(() => s()?.state === 'fire', 60, () => { const f = s(); if (f && !f.dead) { st.add(f.state); const p = f.mid.clone(); if (L().collide(p, 0.01, p.length() - L().R - 1)) deep = Math.max(deep, p.distanceTo(f.mid)); } G.armed.kit.hull = 100; }); const f = s(); if (!f) return ['none came', t]; window.target = () => f.mid.clone(); window.toward = () => f.face.clone(); face(f.mid); await run(0.2, 1 / 30, () => face(f.mid)); return { t, d: F(f.mid.distanceTo(me())), high: F(f.mid.length() - me().length()), deep: F(deep), st: [...st], say: toasts().at(-1) }; });
    ok('a gunship comes and fires', typeof r.t === 'number'); ok('and does not pass through houses', r.deep < 1); await look(`${tag}gunship-seen`); await from(`${tag}gunship`, 6, 1, 9, 'x');
    const q = await go('brought down', async () => { const f = layer().flyers.all.find((f) => f.big); if (!f) return 'none'; f.blow({ damage: 999, dir: new V(1, 0, 0), at: f.mid.clone(), punch: 5 }); await run(0.9); window.target = () => f.mid.clone(); await see(); const a = f.dead; return { dead: a }; }); await from(`${tag}gunship-falls`, 9, 2, 16, 'x');
    const e = await go('landed', async () => { const f = layer().flyers.all.find((f) => f.big); if (!f) return 'gone'; const t = await until(() => f.down, 12); await run(0.35); window.target = () => f.mid.clone(); return { t, down: f.down }; }); ok('and it falls', q.dead && e.down); await from(`${tag}gunship-down`, 8, 3, 13, 'x');
  }
  if (part('calm')) {
    const r = await go('calm', async () => { want(3); await run(8); const n = layer().cops.length; want(0); let gone = 0; const t = await until(() => layer().cops.length + layer().flyers.all.filter((f) => !f.dead).length === 0 || layer().cops.every((k) => k.doing === 'beat') && !layer().flyers.all.some((f) => !f.dead), 70); return { n, t, left: layer().cops.map((k) => k.doing) }; });
    ok('they go home', typeof r.t === 'number');
  }
  if (part('ship')) {
    const r = await go('ship', async () => { if (G.cars.at) { idle(); await until(() => Math.abs(G.cars.speed) < 1, 12); await tap('KeyE'); } want(5); await run(4); G.board(); await run(0.5); const n = layer().cops.length, f = G.flight; await tap('Space'); G.input.fake('Space', true); await run(3); G.input.fake('Space', false); const t = await until(() => layer().ships.out > 0, 40, () => { G.combat.shield && (G.combat.shield = Math.max(G.combat.shield, 1)); }); return { n, mode: G.mode, fly: f.mode, alt: F(layer().h?.alt ?? -1), t, out: layer().ships.out, say: toasts().at(-1), left: layer().cops.length }; });
    ok('ships come', r.out > 0); await look(`${tag}ships`);
    const e = await go('called off', async () => { want(0); await run(1); return { out: layer().ships.out }; }); ok('and give up', e.out === 0);
  }
  done();
};
