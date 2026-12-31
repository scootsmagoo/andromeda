// Drives the rover about with real keys on a few worlds, and says whether it stayed the right way up.
// Run a dev server, then: SKY=small SHOTS=shots node tools/shot.mjs tools/rover.mjs [part ...]
// Parts: look, terran, ice, moon, desert, race, hurt, tools, ship, town, pack, cost, sea, party, dust, cab, night. Without any, all of them.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), want = (p) => !args.length || args.includes(p);
  await page.evaluate(async () => {
    window.R = () => G.field.layers.find((l) => l.id === 'rover');
    const { roverOf } = await import('/src/universe/rover.ts'); window.RS = () => roverOf(G.save.purse);
    /** Stands on a world of some type with the rover beside, called and landed. */
    window.world = async (type, o = {}) => { loose(); if (G.mount) { await ride(['KeyC'], 6); await tap('KeyE'); await run(0.5); } G.input.fake('Mouse0', false); if (G.armed.drawn) await tap('KeyQ'); const s = RS(); s.hull = 1; if (R()?.mode === 'out') R().stow(); const r = await site(o.kind ?? 'geyser', { type, back: o.back ?? 90, wait: 0.5, ...o }); if (!r.world) return r; await tap('KeyL'); const t = await until(() => R().mode === 'out', 14); await run(3); return { ...r, landed: t, up: F(R().sim.upright) }; };
    /** Gets in. In a street, E may be the door of somebody's car instead: out again, and once more. */
    window.board = async () => { for (const [x, z] of [[-2.1, -0.5], [2.1, -0.5], [-1.7, -0.5], [1.7, -0.5], [-2.1, 0], [2.1, 0]]) { const s = R().sim, on = G.walker.on, p = new V(x, -0.5, z).applyQuaternion(s.quat).add(s.pos); stand(p, new V(-Math.sign(x), 0, 0).applyQuaternion(s.quat)); face(new V(Math.sign(x) * 1.2, -0.5, -0.5).applyQuaternion(s.quat).add(s.pos)); void on; await run(0.3); if (!keysNow().includes('Get in')) continue; await tap('KeyE'); await run(0.3); if (G.mount) return true; } return !!G.mount; };
    /** Holds some keys for a while and keeps an eye on it. */
    window.ride = async (keys, secs, dt = 1 / 30, each) => { const s = R().sim, m = { top: 0, low: 1, sunk: 0, nan: 0, air: 0, spin: 0 }; for (const k of keys) G.input.fake(k, true); await run(secs, dt, () => { const v = s.vel.length(); m.top = Math.max(m.top, v); m.low = Math.min(m.low, s.upright); m.sunk = Math.min(m.sunk, s.high); m.air = Math.max(m.air, s.air); m.spin = Math.max(m.spin, s.spin.length()); if (!Number.isFinite(v + s.pos.x)) m.nan++; each?.(s); }); for (const k of keys) G.input.fake(k, false); for (const k in m) m[k] = F(m[k]); return m; };
    /** Keeps the nose toward a point by pressing A and D, as a person would, and goes round what is in the way. */
    window.steer = (p, s = R().sim) => { const q = s.quat.clone().invert(), l = p.clone().sub(s.pos).applyQuaternion(q); let a = Math.atan2(-l.x, -l.z); const v = s.vel.length(); for (const x of R().knocks.near) { if (x.small) continue; const o = x.at.clone().sub(s.pos).applyQuaternion(q), d = -o.z; if (d < 1 || d > 8 + v * 0.9 || Math.abs(o.x) > 1.9 + x.r || l.length() < d) continue; a += (o.x > 0 ? 1 : -1) * 0.5; break; } G.input.fake('KeyA', a > 0.06); G.input.fake('KeyD', a < -0.06); return a; };
    /** One thirtieth of a second of racing: toward the gate by whatever heading is clear, backing out when stuck, giving a gate it cannot turn into some room first. */
    window.race = async () => {
      const r = R(), s = r.sim, h = r.races.here, n = h.at.length, i = r.races.run ? r.races.run.next : 0, to = h.at[i], M = (window.bot ??= { still: 0, back: 0, away: 0, backs: 0 }), q = s.quat.clone().invert(), l = to.clone().sub(s.pos).applyQuaternion(q), v = s.vel.length(), d = l.length(), F = (k, on) => G.input.fake(k, on);
      const at = Math.atan2(-l.x, -l.z), see = Math.min(d, 9 + v * 1.1); let a = at, best = 9, tight = 0;
      for (let j = -14; j <= 14; j++) { const e = at + j * 0.1; let cost = Math.abs(j) * 0.1 + Math.abs(e) * 0.05; for (const x of r.knocks.near) { if (x.small) continue; const o = x.at.clone().sub(s.pos).applyQuaternion(q), f = -o.x * Math.sin(e) - o.z * Math.cos(e), w = Math.abs(-o.x * Math.cos(e) + o.z * Math.sin(e)); if (f > 0.5 && f < see && w < 2 + x.r) cost += 2 * (1 - f / (see + 4)); } if (cost < best) { best = cost; a = e; } }
      tight = best > 1 ? 1 : 0;
      if (Math.abs(at) > 1.1 && d < 18 && !M.away) M.away = 75;
      if (M.away) { M.away--; if (d < 30) a = 0; }
      M.still = v < 1.2 ? M.still + 1 : 0; if (M.still > 35 && !M.back) { M.back = 50; M.still = 0; M.backs++; M.side = a > 0; }
      const b = h.at[(i + 1) % n], turn = b.clone().sub(to).angleTo(to.clone().sub(s.pos)), fast = tight ? 8 : Math.max(9, Math.min(27, 27 - turn * 11 + d * 0.25) - Math.abs(a) * 12 - r.knocks.near.filter((x) => !x.small && x.at.distanceTo(s.pos) < 20).length * 2);
      if (M.back) { M.back--; F('KeyW', false); F('ShiftLeft', false); F('KeyS', true); F('KeyA', !M.side); F('KeyD', M.side); }
      else { F('KeyA', a > 0.06); F('KeyD', a < -0.06); F('KeyW', v < fast); F('KeyS', v > fast + 4); F('ShiftLeft', Math.abs(a) < 0.15 && d > 60 && v < fast); }
      await run(1 / 30);
    };
    window.keysNow = () => document.querySelector('.hud-prompt')?.textContent ?? '';
    window.loose = () => ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft', 'Space', 'KeyC'].forEach((k) => G.input.fake(k, false));
  });
  if (want('look')) {
    const w = await go('a world', () => world('terran', { sun: 0.5 })); ok('it was dropped and stands', w?.up > 0.7);
    for (const [n, x, y, z] of [['side', -6, 1.2, -1], ['front', -3.6, 1, -5.5], ['back', 4, 2.4, 6]]) { await go(n, ([x, y, z]) => { const s = R().sim; stand(new V(x, -0.7, z).applyQuaternion(s.quat).add(s.pos), s.pos.clone()); face(s.pos); G.walker.third = false; }, [x, y, z]); await look(`rover-${n}`); }
  }
  for (const t of ['terran', 'ice', 'moon', 'desert']) if (want(t)) {
    const w = await go(t, (t) => world(t === 'moon' ? 'barren' : t, { sun: 0.4 }), t); ok(`${t}: it came`, w?.up > 0.5);
    ok('got in', await go('board', () => board()));
    const m = await go('forward', () => ride(['KeyW'], 6)); ok('it goes', m?.top > 8); ok('it did not sink or fly apart', m?.sunk > -0.5 && !m?.nan); await look(`rover-${t}`);
    await go('a bend', () => ride(['KeyW', 'KeyA'], 2.5)); await look(`rover-${t}-bend`);
    await go('rushing', () => ride(['KeyW', 'ShiftLeft'], 4)); await go('a jump', async () => { G.input.fake('KeyW', true); const m = await ride(['Space'], 0.8); G.input.fake('KeyW', false); return m; }); await look(`rover-${t}-jump`);
    const r = await go('slow frames', () => ride(['KeyW', 'KeyD'], 5, 1 / 10)); ok('stands ten frames a second', !r?.nan && r?.sunk > -0.6);
    ok('stops and stands up', await go('stop', async () => { await ride(['KeyC'], 5); await run(4); const s = R().sim; return [s.upright > 0.6 && s.vel.length() < 1.5, F(s.upright), F(s.vel.length()), R().ground, F(s.air), F(s.high)]; }).then((r) => r?.[0]));
    await go('out', async () => { await tap('KeyE'); await run(0.5); return [!!G.mount, F(R().sim.pos.distanceTo(G.walker.pos))]; });
  }
  if (want('race')) {
    // A world with a course on it, round it with the keys, and round it once more for the clock.
    const w = await go('a course', async () => { const { raced } = await import('/src/universe/rover.ts'); for (let nth = 0; nth < 9; nth++) for (const kind of ['ruin', 'shrine']) { const r = await world('terran', { kind, nth, back: 120 }); if (!r.world || !raced(S)) continue; if (typeof (await until(() => R().races.here, 5)) === 'number' && G.walker.on.toLocal(R().c.craft.pos, new V()).distanceTo(R().races.here.at[0]) > 90) return { ...r, par: R().races.here.c.par, long: F(R().races.here.c.long) }; } return null; });
    ok('there is a course', !!w?.par);
    await go('to the start', async () => { const r = R(), h = r.races.here, way = h.c.gates[0].way; r.sim.place(h.at[0].clone().addScaledVector(way, -45), way.clone()); await run(1); return board(); }); await look('rover-course');
    await go('round it', async () => { for (let k = 0; k < 150 * 30 && (R().races.run?.passed ?? 0) < 3; k++) await race(); return R().races.run; });
    await look('rover-race');
    await go('the rest', async () => { const r = R(), s = r.sim, h = r.races.here, n = h.at.length; let far = 0; const log = []; let p = 0; for (let k = 0; k < 260 * 30 && r.races.run; k++) { far = r.races.run.passed; if (far !== p) { p = far; log.push(Math.round(r.races.run.t)); } await race(); } loose(); return [far, log, bot.backs, RS().races, toasts().slice(-3), { hull: F(RS().hull), v: F(s.vel.length()), up: F(s.upright), ground: r.ground, on: s.wheels.filter((w) => w.on).length, run: r.races.run, gate: r.races.run && F(h.at[r.races.run.next].distanceTo(s.pos)), near: r.knocks.near.filter((x) => !x.small && x.at.distanceTo(s.pos) < 5).map((x) => [x.kind, F(x.r), F(x.h)]) }]; });
    ok('it finished and was timed', await page.evaluate(() => Object.keys(RS().races).length === 1)); await look('rover-finish');
  }
  if (want('hurt')) {
    await go('somewhere', () => world('barren', { sun: 0.4 })); await go('board', () => board());
    ok('a wall hurts', await go('hits', async () => { const s = R().sim, was = RS().hull; for (let i = 0; i < 2; i++) { s.hits.push({ v: 14, at: new V(0.4, 0.3, -2.1), n: new V(0, 0, 1) }); await run(0.1); } return [was, RS().hull]; }).then((r) => r?.[1] < r?.[0]));
    await go('smoking', () => { RS().hull = 0.2; }); await go('drive', () => ride(['KeyW'], 3)); await go('look', () => { R().ly = 0.9; R().still = 0; R().held = 99; }); await go('on', () => ride(['KeyW'], 0.2)); await look('rover-smoke');
    ok('it stops', await go('dead', async () => { RS().hull = 0.05; await run(14); const v = R().sim.vel.length(); const m = await ride(['KeyW'], 2); return [F(v), m]; }).then((r) => r?.[1].top < 2.5));
    ok('scrap mends it', await go('mend', async () => { await tap('KeyE'); await run(0.4); G.outdoors.pack.add('scrapmetal', 9); RS().hull = 0.05; /* stopped, not a wreck */ const s = R().sim; stand(new V(0, -0.5, -3.1).applyQuaternion(s.quat).add(s.pos), new V(0, 0, 1).applyQuaternion(s.quat)); face(s.pos); await run(0.3); const p = keysNow(); for (let i = 0; i < 5; i++) await keep('KeyE', 1.3); return [p, F(RS().hull)]; }).then((r) => r?.[1] > 0.9)); await look('rover-mend');
    ok('rolled, it rights itself', await go('over', async () => { const s = R().sim; s.quat.multiply(new s.quat.constructor(0, 0, 1, 0)); s.pos.addScaledVector(s.pos.clone().normalize(), 1); s.wake(); await run(1); const a = F(s.upright); await run(9); return [a, F(s.upright)]; }).then((r) => r?.[0] < 0 && r?.[1] > 0.7));
    ok('a wreck comes home and is rebuilt', await go('wreck', async () => { RS().hull = 0.02; R().harm(50); await run(0.5); const s = R().sim; stand(new V(-2, -0.5, 0).applyQuaternion(s.quat).add(s.pos), new V(1, 0, 0).applyQuaternion(s.quat)); face(s.pos); await run(0.3); const p = keysNow(); await keep('KeyE', 1.8); const m = R().mode; const door = G.ship.ramp.clone().applyQuaternion(G.flight.quat).add(G.flight.pos), b = G.walker.on; const l = b.toLocal(door, new V()), c = b.toLocal(G.flight.pos, new V()); const x = new V(G.ship.ramp.x > 0 ? -1 : 1, 0, 0).applyQuaternion(G.flight.quat).applyQuaternion(b.quat.clone().invert()); stand(c.clone().addScaledVector(x, G.ship.radius * 0.4 + 4.2), new V(0, 1, 0)); await run(0.4); const q = keysNow(); G.outdoors.pack.add('scrapmetal', 9); await run(0.2); await keep('KeyE', 2.6); return [p, m, q, RS().hull, keysNow()]; }).then((r) => r?.[3] > 0.5));
  }
  if (want('tools')) {
    await go('ore', async () => { const r = await world('terran', { sun: 0.5, nth: 2 }); return r; }); await go('board', () => board());
    ok('a crate is winched aboard', await go('winch', async () => { const s = R().sim, p = s.pos.clone().addScaledVector(new V(0, 0, -1).applyQuaternion(s.quat), 14).addScaledVector(s.pos.clone().normalize(), 1); G.touch.loose.set('crate', p, { table: 'crate', seed: 5, tier: 1 }); await tap('KeyQ'); await run(1); const r = R(); const c = G.touch.loose.list.filter((x) => x.kind === 'crate').sort((a, b) => a.b.pos.distanceTo(p) - b.b.pos.distanceTo(p))[0]; const aim = () => { const l = c.b.pos.clone().sub(r.camP).normalize(), u = s.pos.clone().normalize(), t = r.trail; const x = new V().crossVectors(t, u); r.ly = -Math.atan2(l.dot(x), l.dot(t)); r.lp = Math.asin(l.dot(u)) + 0.17 - r.tilt; r.still = 0; }; for (let i = 0; i < 20; i++) { aim(); await run(1 / 30); } await tap('Mouse0'); const h = !!r.tools.hook?.thing; await run(0.5); window.hk = F(r.tools.hook?.at.distanceTo(s.pos) ?? -1); await run(4); return [h, hk, RS().rack, RS().tool]; }).then((r) => r?.[2].length === 1));
    ok('it cuts ore on the move', await go('cutter', async () => { const { workingsIn } = await import('/src/game/workings.ts'), r = R(), s = r.sim; r.tools.drop(G.outdoors); const all = workingsIn(null).flatMap((w) => [...w.lodes]).filter((l) => l.form).sort((a, b) => a.slot.pos.distanceTo(s.pos) - b.slot.pos.distanceTo(s.pos)), l = all[0]; if (!l) return 'no ore'; const u = l.slot.pos.clone().normalize(), e = s.pos.clone().sub(l.slot.pos); e.addScaledVector(u, -e.dot(u)).normalize(); s.place(l.slot.pos.clone().addScaledVector(e, 15), e.clone().negate()); RS().tool = 'cutter'; await run(1.5); const was = G.save.purse.pack[l.spec.ore] ?? 0, g = l.gone; const aim = () => { const m = l.mid(l.form.pieces.findIndex((_, i) => !(l.gone & (1 << i))), new V()).sub(r.camP).normalize(), u = s.pos.clone().normalize(), t = r.trail, x = new V().crossVectors(t, u); r.ly = -Math.atan2(m.dot(x), m.dot(t)); r.lp = Math.asin(m.dot(u)) + 0.17 - r.tilt; r.still = 0; }; for (let i = 0; i < 10; i++) { aim(); await run(1 / 30); } G.input.fake('Mouse0', true); await run(2, 1 / 30, aim); window.cut = l; return [l.spec.ore, all.length, F(l.slot.pos.distanceTo(s.pos)), r.tools.mark, g, l.gone, was]; }).then((r) => r?.[5] !== r?.[4])); await look('rover-cut');
    ok('the gun shoots', await go('gun', async () => { G.input.fake('Mouse0', false); RS().parts.gun = 2; RS().parts.lights = 1; RS().parts.armour = 2; RS().parts.battery = 1; RS().parts.motor = 2; RS().parts.tyres = 2; RS().parts.springs = 1; RS().paint = 1; RS().tool = 'gun'; await run(1); const r = R(); r.lp = 0; r.ly = 0.5; r.still = 0; await run(0.3); await keep('Mouse0', 1.2, () => { r.still = 0; }); G.input.fake('Mouse0', true); await run(0.2); return !!G.armed.fight; })); await look('rover-gun'); await go('stop', () => G.input.fake('Mouse0', false));
  }
  if (want('ship')) {
    await go('land', () => site('geyser', { type: 'terran', wait: 0.5, sun: 0.5 })); await go('beside the ship', async () => { const b = G.walker.on, l = b.toLocal(G.ship.ramp.clone().applyQuaternion(G.flight.quat).add(G.flight.pos), new V()), c = b.toLocal(G.flight.pos, new V()), o = c.clone().sub(l).normalize(); stand(c.clone().addScaledVector(o, 16).addScaledVector(new V().crossVectors(o, c.clone().normalize()), 9), o.clone().negate()); face(c); if (R().mode === 'out') R().stow(); await run(0.5); return keysNow(); });
    ok('L rolls it out', (await go('L', async () => { await tap('KeyL'); await run(2.3); return R().mode; })) !== 'in'); await look('rover-ramp'); await go('out', async () => { await run(4); return [R().mode, F(R().sim.upright), F(R().sim.pos.distanceTo(G.walker.pos))]; }); await look('rover-ramp2');
    ok('it goes back in', await go('back in', async () => { const s = R().sim; stand(new V(1.75, -0.5, 2.4).applyQuaternion(s.quat).add(s.pos), new V(0, 0, -1).applyQuaternion(s.quat)); face(s.pos); await run(0.3); const p = keysNow(); await keep('KeyE', 1.2); return [p, R().mode, RS().at]; }).then((r) => r?.[1] === 'in' && r[2] === null));
    await go('called from afar', async () => { const c = G.walker.pos.clone(), u = c.clone().normalize(), e = new V(0, 1, 0).cross(u).normalize(); stand(c.addScaledVector(e, 260), e); await run(0.5); const p = keysNow(); await tap('KeyL'); await run(3.6); const b = R().bring; G.walker.third = false; await run(0.3); face(R().sim.pos); return [p, R().mode, F(b?.t ?? -1)]; }); await look('rover-drone');
    ok('remembered', await go('reload', async () => { await run(5); const s = R().sim, was = s.pos.clone(); await run(3); const raw = JSON.parse(JSON.stringify(G.save.purse.rover)); G.field.open(G.walker.on.body); await run(0.5); return [F(R().sim.pos.distanceTo(was)), R().mode, raw.at && raw.at.planet]; }).then((r) => r?.[0] < 1 && r[1] === 'out'));
  }
  if (want('town')) {
    await go('arrive', async () => { loose(); if (G.mount) { await ride(['KeyC'], 6); await tap('KeyE'); await run(0.5); } RS().hull = 1; if (R()?.mode === 'out') R().stow();
      const { decodeAddress } = await import('/src/universe/galaxy.ts'), f = G.flight; if (G.walker) { G.board?.(); await run(0.2); }
      for (const p of G.save.places) { G.arrive(decodeAddress(p.address), -1); if (G.locals.marks.some((m) => m.city)) break; }
      await run(1); const m = G.locals.marks.find((m) => m.city); hour(m.body, new V(m.city.x, m.city.y, m.city.z), 0.45); G.travel(m.key, 'appear'); await until(() => f.mode === 'landed', 20); if (G.talk.isOpen) await tap('Escape'); await tap('KeyE'); await run(1); await until(() => !G.locals.city.busy && !G.world.pool.pending, 12);
      const r = G.locals.city.traffic.ride(G.walker.pos, 400); if (!r) return 'no road'; const u = r.up.clone(); window.road = { p: r.pos.clone(), d: r.fwd.clone() }; stand(r.pos.clone().addScaledVector(u.cross(r.fwd), -2.6), r.fwd); await run(0.5); await tap('KeyL'); const t = await until(() => R().mode === 'out', 14); await run(3); return [m.name, t, F(R().sim.upright), F(R().sim.pos.distanceTo(G.walker.pos)), toasts()];
    });
    await go('board', async () => { if (R().mode !== 'out') { R().mode = 'out'; R().sim.place(road.p, road.d); await run(1); } return board(); });
    ok('walls hold', await go('walls', async () => { const s = R().sim, W = G.walker.on; let deep = 0, top = 0; const m = await ride(['KeyW'], 9, 1 / 30, () => { const p = s.pos.clone(), q = p.clone(); R().self = true; W.collide(q, 0.9); R().self = false; deep = Math.max(deep, q.distanceTo(p)); top = Math.max(top, s.vel.length()); }); return [F(deep), F(top), m, R().ground]; }).then((r) => r?.[0] < 0.7)); await look('rover-town');
    ok('nobody small is hurt', await go('people', async () => {
      const s = R().sim, P = G.locals.people, folk = P.folk, kids = folk.filter((f) => f.scale < 0.8 && f.here > 0.5), big = folk.filter((f) => f.scale >= 0.8 && f.here > 0.5), near = (l) => l.sort((a, b) => a.p.distanceTo(s.pos) - b.p.distanceTo(s.pos)).slice(0, 5); let hurtKid = 0, thrown = 0, leapt = 0;
      const seen = new Map(), look = () => { for (const f of folk) if (f.hit && f.hit.stage) { seen.set(f, (seen.get(f) ?? '') + (seen.get(f)?.endsWith(f.hit.stage) ? '' : ' ' + f.hit.stage)); if (f.scale < 0.8 && f.hit.harm > 0) hurtKid++; } };
      for (const f of [...near(kids), ...near(big)]) { const u = f.p.clone().normalize(), d = f.face.clone().cross(u).normalize(); s.place(f.p.clone().addScaledVector(d, -9), d.clone()); s.vel.copy(d).multiplyScalar(15); await ride(['KeyW'], 1, 1 / 30, look); }
      for (const v of seen.values()) { if (/fly|lie/.test(v)) thrown++; if (/leap/.test(v)) leapt++; } return { kids: kids.length, big: big.length, hurtKid, thrown, leapt };
    }).then((r) => r?.hurtKid === 0 && r.leapt + r.thrown > 0)); await look('rover-people');
  }
  if (want('pack')) { await go('desk', async () => { await world('terran', { sun: 0.5 }); G.outdoors.pack.add('copper', 20); G.outdoors.pack.add('iron', 20); G.outdoors.pack.add('wiring', 4); await tap('Tab'); await run(0.5); const h = [...document.querySelectorAll('h3')].find((e) => /rover/i.test(e.textContent)); h?.scrollIntoView(); const b = h?.nextElementSibling?.querySelector('button:not([disabled])'); b?.click(); await run(0.2); [...document.querySelectorAll('h3')].find((e) => /rover/i.test(e.textContent))?.scrollIntoView(); return [!!h, RS().parts]; }); await look('rover-pack'); await go('shut', async () => { [...document.querySelectorAll('.desk-box button')].find((b) => b.textContent === 'Close')?.click(); await run(0.5); return [G.mode, !!R()]; }); }
  if (want('cost')) {
    await go('somewhere', () => world('terran', { sun: 0.5 })); await go('board', () => board());
    ok('costs little', await go('milliseconds', async () => { const r = R(); let t = 0, n = 0; for (const k of ['update', 'drive', 'camera']) { const f = r[k].bind(r); r[k] = (...a) => { const s = performance.now(); f(...a); t += performance.now() - s; }; } await ride(['KeyW'], 8, 1 / 60, () => n++); delete r.update; delete r.drive; delete r.camera; return F(t / n); }).then((ms) => ms < 2));
  }
  if (want('sea')) {
    await go('a sea', () => world('ocean', { sun: 0.5 })); await go('board', () => board());
    ok('it floats', await go('out to sea', async () => { const r = R(), s = r.sim, b = r.body; let at = null; const e = new V(0, 1, 0).cross(s.pos).normalize(); for (let k = 0; k < 4000 && !at; k++) { const z = 1 - (2 * k) / 4000, q = Math.sqrt(1 - z * z), u = new V(Math.cos(k * 2.4) * q, z, Math.sin(k * 2.4) * q); if (b.heightAt(u) < -6 && b.sunDir.dot(u.clone().applyQuaternion(b.quat)) > 0.3) at = u; } if (!at) return 'no sea'; s.lay.forget(); s.place(at.multiplyScalar(b.def.radius), e, 6.5); s.pos.setLength(b.def.radius + 1); await run(4); const m = await ride(['KeyW'], 5); r.ly = 0.8; r.still = 0; r.held = 99; await ride(['KeyW'], 0.2); return [m, F(s.wet), F(s.pos.length() - b.def.radius), F(s.vel.length()), F(s.upright)]; }).then((r) => r?.[1] > 0.5 && r?.[2] > -0.4 && r?.[4] > 0.8)); await look('rover-sea');
  }
  if (want('party')) {
    await go('a crew', () => { G.save.purse.hands = ['bran', 'juniper'].map((id) => ({ id, since: 0, past: 0, spoke: -999, party: true })); G.muster?.(); }); await go('out', () => world('terran', { sun: 0.5, nth: 1 })); await go('wait', () => run(4)); await go('board', () => board());
    ok('they ride along', await go('drive', async () => { const m = await ride(['KeyW'], 5); const r = R(); r.ly = 2.3; r.lp = 0.05; r.still = 0; r.held = 99; await ride(['KeyW'], 0.2); return [r.aboard, m.top, r.aboard.map((id) => F(G.cabin.mates.where(id).pos.distanceTo(r.sim.pos)))]; }).then((r) => r?.[0].length === 2 && r[2].every((d) => d < 2))); await look('rover-party');
    ok('and get out again', await go('out', async () => { await ride(['KeyC'], 4); await tap('KeyE'); await run(2); return ['bran', 'juniper'].map((id) => F(G.cabin.mates.where(id).pos.distanceTo(R().sim.pos))); }).then((r) => r?.every((d) => d > 1.4 && d < 12)));
  }
  if (want('dust')) {
    await go('desert', () => world('desert', { sun: 0.5 })); await go('board', () => board()); await go('off', () => ride(['KeyW'], 4)); await go('a slide', () => ride(['KeyW', 'KeyC', 'KeyA'], 1)); await go('look round', () => { const r = R(); r.ly = 1.9; r.lp = -0.1; r.still = 0; r.held = 99; return [r.ground, F(r.sim.vel.length()), r.puffs.fx.map((x) => x.f.n), r.tracks.side.map((s) => s.i), F(r.sim.upright)]; }); await go('settle', () => ride(['KeyW'], 0.3)); await look('rover-dust');
  }
  if (want('cab')) { await go('desert', () => world('terran', { sun: 0.5, nth: 1 })); await go('board', () => board()); await go('v', async () => { await tap('KeyV'); return ride(['KeyW', 'KeyA'], 3); }); await look('rover-cab'); }
  if (want('night')) {
    await go('night', () => world('desert', { sun: -0.4 })); await look('rover-night-foot'); await go('board', () => board()); await go('off', () => ride(['KeyW'], 3)); await look('rover-night');
    await go('round', () => { const r = R(); r.ly = 2.4; r.still = 0; r.held = 99; }); await go('brake', () => ride(['KeyS'], 0.4)); await look('rover-night-front');
  }
  done();
};
