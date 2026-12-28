// Plays the places people left out in the open to the end, by the keys: camps, wrecks, outposts and pods.
// Run a dev server, then: SKY=small SHOTS=shots node tools/shot.mjs tools/scout.mjs [part ...]
//   parts: camp quiet friendly wreck reactor scav outpost kept wrong pod drop trap walkaway leads again
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look: snap, ok, done } = await play(page, shot, base), on = (k) => !args.length || args.includes(k);
  // The hints and old toasts are for a player, not for a picture.
  const look = async (name) => { await page.evaluate(() => { document.querySelectorAll('.hud-hint, .hud-tip').forEach((e) => (e.style.display = 'none')); }); await snap(name); };
  await page.evaluate(async () => {
    window.F2 = (v) => +v.toFixed(2);
    /** Off to somewhere with an owner: the stars about a faction's own seat. */
    window.abroad = async (n) => { const { capitalStars, holdAt } = await import('/src/universe/civ.ts'), { starsNear } = await import('/src/universe/galaxy.ts'); const s = starsNear(capitalStars()[n].star.pos, 60).filter((x) => holdAt(x.pos).strength > 0.5)[0]; if (G.walker) { G.board?.(); await run(0.2); } G.arrive(s, -1); await run(0.5); return holdAt(s.pos).faction.name; };
    /** Finds a site whose place passes a test, and stands there. */
    window.want = async (kind, test, o = {}) => { for (let n = 0; n < (o.tries ?? 24); n++) { const r = await site(kind, { ...o, nth: n, wait: 0.3 }); if (r === 'none found') return r; if (!P) continue; if (test(P)) { await until(() => P.ready, 20); await run(1); return { ...r, nth: n }; } } return 'nothing like that'; };
    window.V3 = (x, y, z) => new V(x, y, z);
    /** Patch metres to planet axes, on top of whatever is there. */
    window.under = (x, z, y) => Math.max(P.ground(x, z), P.S.floor(x, (y ?? P.ground(x, z) + 0.9) + 0.45, z));
    window.spot = (q) => P.seat.global(q.x, q.y ?? under(q.x, q.z), q.z, new V());
    /** Runs to a place round whatever is in the way, by the keys, along a path found on a half metre grid. */
    window.trot = async (to, max = 25) => {
      const s = 0.5, l = P.seat.local(G.walker.pos, new V()), at = (i, j) => [l.x + i * s, l.z + j * s], seen = new Map([['0,0', { i: 0, j: 0, y: l.y, d: 0, from: null }]]), Q = [seen.get('0,0')]; let end = null;
      for (let n = 0; n < Q.length && n < 30000; n++) { const c = Q[n], [cx, cz] = at(c.i, c.j); if (Math.hypot(cx - to.x, cz - to.z) < 1.2) { end = c; break; } for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const i = c.i + a, j = c.j + b, k = `${i},${j}`; if (seen.has(k)) continue; const [x, z] = at(i, j), y = under(x, z, c.y); if (y - c.y > 0.45 || P.S.shove(x, y, z, 0.38)) continue; const e = { i, j, y, from: c }; seen.set(k, e); Q.push(e); } }
      if (!end) { const b = Q.reduce((a, c) => { const [x, z] = at(c.i, c.j), d = Math.hypot(x - to.x, z - to.z); return d < a.d ? { d, x: +x.toFixed(1), z: +z.toFixed(1) } : a; }, { d: 1e9 }); const M = []; for (let j = -16; j <= 16; j++) { let r = ''; for (let i = -16; i <= 16; i++) { const [x, z] = at(i, j), y = under(x, z, l.y); r += !i && !j ? '@' : seen.has(`${i},${j}`) ? '.' : P.S.shove(x, y, z, 0.38) ? '#' : y > l.y + 0.45 ? '^' : ' '; } M.push(r); } return `no way there, ${Q.length} squares, best ${JSON.stringify(b)} from ${l.toArray().map((v) => v.toFixed(1))}\n${M.join('\n')}`; } const way = []; for (let c = end; c; c = c.from) way.unshift(c); let t = 0; const me = () => P.seat.local(G.walker.pos, new V());
      G.input.fake('ShiftLeft', true); G.input.fake('KeyW', true);
      for (let n = Math.min(2, way.length - 1); n < way.length && t < max && G.walker; ) { const [x, z] = at(way[n].i, way[n].j), m = me(); if (Math.hypot(m.x - x, m.z - z) < 0.55) { n = n === way.length - 1 ? n + 1 : Math.min(n + 2, way.length - 1); continue; } face(P.seat.global(x, m.y + 1.6, z, new V())); G.walker.pitch = 0; await run(0.05, 1 / 60); t += 0.05; }
      G.input.fake('ShiftLeft', false); G.input.fake('KeyW', false); return t < max && !!G.walker ? +t.toFixed(1) : `slow, ${t.toFixed(1)}`;
    };
    window.put = (q, to) => { const p = spot(q); stand(p, level(spot(to ?? { x: 0, z: 0 }).sub(p), p)); G.walker.pos.copy(P.seat.global(q.x, (q.y ?? under(q.x, q.z)) + 0.1, q.z, new V())); };
    window.act = () => G.field.act?.label ?? null;
    /** Goes and stands by something, and presses or holds E until its act is done. */
    window.use = async (label, max = 14) => {
      const a = (P.acts(G.walker.pos) ?? []).find((x) => x.label.includes(label)); if (!a) return `no ${label}: ${P.acts(G.walker.pos).map((x) => x.label).join(' | ')}`;
      if (a.pos.distanceTo(G.walker.pos) > a.reach * 0.6) { const u = a.pos.clone().normalize(), b = P.seat.local(a.pos, new V()); let best = null; for (let i = 0; i < 16; i++) for (const d of [0.5, 0.7, 1, 1.4, 1.9, 2.4]) { const x = b.x + Math.sin(i * 0.393) * d, z = b.z + Math.cos(i * 0.393) * d, y = Math.max(P.ground(x, z), P.S.floor(x, b.y + 0.5, z)); if (P.seat.global(x, y, z, new V()).distanceTo(a.pos) > a.reach * 0.85 || P.S.shove(x, y, z, 0.34) || Math.abs(y - b.y) > 1.2) continue; const m = P.seat.local(G.walker.pos, new V()), far = Math.hypot(x - m.x, z - m.z); if (!best || far < best.far) best = { x, y, z, d, far }; } if (!best) return `cannot reach ${label}`; put(best, b); await run(0.2); void u; }
      face(a.pos.clone().addScaledVector(a.pos.clone().normalize(), 0.8)); await run(0.15);
      const got = act(); if (got !== a.label) return `wanted ${a.label}, offered ${got}`;
      if (!a.hold) { await tap('KeyE'); return true; }
      G.input.fake('KeyE', true); let t = 0; while (t < Math.min(max, a.hold + 0.6)) { await run(0.1); t += 0.1; if (G.field.act?.key !== a.key) break; } G.input.fake('KeyE', false); await run(0.1); return true;
    };
    /** Stands before the three breakers, looks at one of them, and throws it. */
    window.flip = async (n) => { const b = P.plan.breakers[1], q = P.plan.breakers[n]; put({ x: b.x + Math.sin(b.r) * 1.05, z: b.z + Math.cos(b.r) * 1.05, y: P.floorY }, q); face(P.seat.global(q.x, P.floorY + 1.1, q.z, new V())); await run(0.1); const a = act(); await tap('KeyE'); return a; };
    /** Picks what to say by a word in it. */
    window.reply = async (w) => { const v = G.talk.view, i = v?.options.findIndex((o) => o.label.includes(w)) ?? -1; if (i < 0) return `no ${w}: ${v?.options.map((o) => o.label).join(' | ')}`; await tap(`Digit${i + 1}`); await run(0.2); return G.talk.view?.line ?? 'closed'; };
    /** Somewhere to stand with a clear shot at a point, about so far off. */
    window.open = (l, far, up = 0) => { for (let i = 0; i < 90; i++) { const a = Math.random() * 6.28, d = 1.6 + (far - 1.6) * (1 - i / 90), x = l.x + Math.sin(a) * d, z = l.z + Math.cos(a) * d, y = under(x, z, l.y - 1 + up); let ok = !P.S.shove(x, y, z, 0.4); for (let k = 1; k < 12 && ok; k++) ok = !P.S.inside(x + (l.x - x) * k / 12, y + 1.6 + (l.y - y - 1.6) * k / 12, z + (l.z - z) * k / 12); if (ok) return { x, y, z }; } return null; };
    /** Fights whoever is up, from behind the gun. */
    window.battle = async (max = 90) => {
      await arm('carbine'); const F = () => P.fight?.fight; let t = 0, stuck = 0, last = -1;
      if (F() && !F().alarmed) P.fight.alarm();
      while (F() && !F().won && !P.fight.won && t < max) { const A = F().arena, g = F().guards.filter((x) => x.state !== 'down' && x.state !== 'surrender').sort((a, b) => a.pos.distanceTo(F().feet) - b.pos.distanceTo(F().feet))[0]; if (!g) { await run(0.5); t += 0.5; continue; } G.armed.kit.shield = 999; G.armed.kit.hull = 100; const p = () => A.outTo(g.pos, new V()).addScaledVector(G.walker.pos.clone().normalize(), 1.1); if (G.walker.pos.distanceTo(p()) > 14 || (stuck = g.hp === last ? stuck + 1 : 0) > 3) { const l = P.seat.local(p(), new V()); const to = open(l, 8); if (to) put(to, l); } last = g.hp; await shoot(p, 0.8); if (G.input.held('Mouse0')) G.input.fake('Mouse0', false); t += 0.8; }
      return { won: P.fight?.won ?? true, t: +t.toFixed(0), left: F()?.standing };
    };
    window.cr = () => G.save.purse.credits; window.log = () => G.save.purse.field.sites[G.field.key(S)] ?? [];
  });
  const alive = () => page.evaluate(async () => { if (G.mode === 'dead') await until(() => G.mode !== 'dead', 30); if (G.mode !== 'foot') { if (G.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => G.mode === 'foot', 12); } return G.mode; });
  const start = (kind, test, o) => page.evaluate(([k, t, o]) => want(k, new Function('P', `return ${t}`), o), [kind, test, o]).then((r) => { console.log(kind, test, JSON.stringify(r)); ok(`found ${kind} where ${test}`, !!r?.site); return r?.site; });
  const step = async (name, want2, fn, arg) => { const r = await go(name, fn, arg); ok(name, want2(r)); return r; };
  const T = (r) => r === true;

  if (on('camp') && await start('camp', "!P.friendly && P.site.tier === 3 && P.plan.drop && P.plan.mast", { tier: 3 })) {
    await look('camp-far');
    await step('the call goes out', (r) => r.ship, async () => { put({ x: 0, z: 30 }); await arm('carbine'); P.fight.alarm(); const t = await until(() => { G.armed.kit.shield = 999; return !!P.drop; }, 40); await until(() => { G.armed.kit.shield = 999; return P.drop && P.drop.t > 7; }, 12); face(spot({ x: P.plan.drop.x, z: P.plan.drop.z, y: 8 })); return { t, ship: !!P.drop }; });
    await look('camp-dropship');
    await step('more of them get out', (r) => r.after > r.before, async () => { const before = P.fight.fight.guards.length; await until(() => { G.armed.kit.shield = 999; return !P.drop?.coming; }, 12); return { before, after: P.fight.fight.guards.length }; });
    await step('the camp is cleared', (r) => r.won, async () => { const c0 = cr(); const r = await battle(260); await until(() => log().includes('clear'), 30); return { ...r, bounty: cr() - c0, log: log().filter((x) => x === 'clear') }; });
    await step('the captain has a key', (r) => r.key, async () => { const g = P.fight.fight.guards.find((x) => x.rank === 'captain'), l = P.seat.local(P.fight.fight.arena.outTo(g.pos, new V()), new V()); put({ x: l.x + 0.8, z: l.z }, l); await run(0.3); const a = act(); for (let i = 0; i < 5 && !log().includes('key'); i++) await keep('KeyE', 0.9); return { a, key: log().includes('key') }; });
    await step('it opens the strongbox', T, () => use('strongbox')); await go('what was in it', () => toasts());
    await step('something to read', T, () => use('Read')); await look('camp-read');
  }
  if (on('quiet') && await start('camp', "!P.friendly && P.captive", {})) {
    await page.evaluate(() => { const q = P.plan.cage; put({ x: q.x + Math.sin(q.r) * 4.2, z: q.z + Math.cos(q.r) * 4.2 }, q); face(spot({ x: q.x, z: q.z, y: P.ground(q.x, q.z) + 1 })); });
    await look('camp-cage');
    await step('a prisoner is let out with nobody the wiser', (r) => r.a === true && r.open, async () => { P.fight?.dispose(); P.fight = null; const a = await use('cage'); await until(() => G.talk.isOpen, 8); return { a, open: G.talk.isOpen, says: G.talk.view?.line }; });
    await look('camp-thanks');
    await step('and pays', (r) => r > 0, async () => { const c0 = cr(); await reply('reward'); await tap('Digit1'); return cr() - c0; });
  }
  if (on('friendly') && await go('abroad', () => abroad(1)) && await start('camp', "P.friendly", { tries: 40 })) {
    await step('nobody minds a visitor', (r) => !r.alarmed, async () => { put({ x: 3.5, z: 3.5 }); await run(6); return { alarmed: P.fight.alarmed, near: P.fight.fight?.standing }; });
    await look('camp-friendly');
    await step('the chief talks', (r) => r.a === true && r.line, async () => { const a = await use('Talk to'); return { a, line: G.talk.view?.line }; });
    await look('camp-chief'); await go('a tip', () => reply('Seen anything')); await page.evaluate(() => tap('Escape'));
    await step('stealing twice is a fight', (r) => r.alarmed && r.stand < 0, async () => { const s0 = G.save.purse.standing[P.side]; const a = await use('Help yourself'), b = await use('Help yourself'); await run(1); return { a, b, alarmed: P.fight.alarmed, stand: G.save.purse.standing[P.side] - s0 }; });
  }
  if (on('wreck') && await start('wreck', "P.plan.live && P.plan.who === 'mites'", { tries: 30 })) {
    await look('wreck-far');
    await page.evaluate(() => { const P1 = P.plan, q = P1.spot.people[0]; put({ x: q.x, z: q.z, y: q.y }, P1.spot.box); face(spot({ x: P1.spot.box.x, z: P1.spot.box.z, y: P1.spot.box.y + 1.2 })); }); await look('wreck-front');
    await step('the recorder', T, () => use('recorder')); await look('wreck-log');
    await step('what lives in it', (r) => r.left === 0, async () => { await arm('carbine'); P.swarm.rouse(); const c = P.plan.spot.cargo[0]; put({ x: P.plan.rear.x, z: P.plan.rear.z, y: P.plan.rear.y }, P.plan.spot.door); await run(1); window.shotAt = 0; let t = 0; while (P.swarm.left && t < 60) { G.armed.kit.shield = 999; const b = P.swarm.bugs.filter((x) => x.hp > 0).sort((a, b) => a.pos.distanceTo(P.me) - b.pos.distanceTo(P.me))[0]; const p = () => P.seat.global(b.pos.x, b.pos.y + 0.25, b.pos.z, new V()); const q = { x: b.pos.x, y: b.pos.y + 0.3, z: b.pos.z }, to = (b.pos.distanceTo(P.me) > 7 || t % 3 < 0.6) && open(q, 4, 0.7); if (to) put(to, q); await shoot(p, 0.6); t += 0.6; } void c; return { left: P.swarm.left, t: F2(t), where: P.swarm.bugs.filter((b) => b.hp > 0).map((b) => [...b.pos.toArray().map(F2), P.S.inside(b.pos.x, b.pos.y + 0.3, b.pos.z), F2(P.ground(b.pos.x, b.pos.z))]) }; });
    await step('a locker and a crate', T, async () => { const a = await use('locker'), b = await use('crate'); return a === true && b === true ? true : [a, b]; });
  }
  if (on('reactor') && await start('wreck', "P.plan.live && (!P.fight)", { tries: 30 })) {
    await page.evaluate(() => { const a = P.plan.rear; put({ x: a.x, z: a.z, y: a.y }, P.plan.spot.door); face(spot({ ...P.plan.spot.door, y: P.plan.spot.door.y + 1.2 })); }); await look('wreck-hold');
    await step('the door is cut', T, () => use('Cut through')); await page.evaluate(() => run(2));
    await page.evaluate(async () => { const d = P.plan.spot.door, a = P.plan.rear; put({ x: d.x, z: d.z, y: d.y }, P.plan.spot.coil); await run(0.2); face(spot({ ...P.plan.spot.coil, y: P.plan.spot.coil.y + 1.2 })); void a; }); await look('wreck-reactor');
    await step('a warning first', T, () => use('Look at the reactor'));
    await step('the coil, and running for it on foot', (r) => r.a === true && r.far > 36 && r.hull > 0, async () => { const a = await use('Pull the drive coil'), n = G.save.purse.pack.coil; const G2 = P.plan, c = G2.spot.coil; G.armed.kit.shield = 40; let ways = []; for (let i = 0; i < 24; i++) { const u = i * 0.262; ways.push({ x: c.x + Math.sin(u) * 40, z: c.z + Math.cos(u) * 40 }); } ways.sort((p, q) => Math.hypot(p.x - G2.rear.x + G2.rear.x - G2.front.x, p.z - G2.front.z) - Math.hypot(q.x - G2.front.x, q.z - G2.front.z)); const p1 = await trot(ways.find((w) => !P.S.shove(w.x, P.ground(w.x, w.z), w.z, 0.5) && Math.hypot(w.x, w.z) < 60)); const far = P.me.distanceTo(new V(G2.spot.coil.x, 0, G2.spot.coil.z)); face(spot({ ...G2.spot.coil, y: G2.spot.coil.y + 2 })); const fuse = P.fuse; await until(() => P.fuse > 0 && P.fuse < 0.1 || P.fuse < 0, 30); await run(0.45); return { a, coils: n, p1, far, fuse, mode: G.mode, hull: G.armed.kit.hull }; });
    await look('wreck-bang'); await alive(); await page.evaluate(async () => { P = G.field.places.get(S.id); await run(9); put({ x: 14 * P.plan.holeSide, z: P.plan.spot.coil.z + 9 }, P.plan.spot.coil); face(spot({ ...P.plan.spot.coil, y: P.plan.spot.coil.y + 1 })); await run(1); }); await look('wreck-after');
  }
  if (on('scav') && await start('wreck', "P.fight && P.plan.who === 'scavengers'", { tries: 30 })) {
    await step('they talk first', (r) => r.open && !r.alarmed, async () => { const s = P.plan.stands[0]; put({ x: s.x + 4, z: s.z + 3 }, s); await until(() => G.talk.isOpen, 8); return { open: G.talk.isOpen, alarmed: P.fight.alarmed, line: G.talk.view?.line }; });
    await look('wreck-scavengers'); await step('and share', (r) => typeof r === 'string', () => reply('share')); await page.evaluate(() => tap('Digit1'));
    await step('until somebody takes theirs', (r) => r.alarmed, async () => { const a = await use('Take their share'); await run(0.5); return { a, alarmed: P.fight.alarmed }; }); await step('which ends one way', (r) => r.won, () => battle());
  }
  if (on('outpost') && await start('outpost', "P.plan.mood === 'dead'", {})) {
    await look('outpost-far');
    await step('carry the cell', T, async () => { const a = await use('Pick up the power cell'); await run(0.4); return a; });
    await page.evaluate(() => { const q = P.plan.cradle; put({ x: q.x + Math.sin(q.r) * 5, z: q.z + Math.cos(q.r) * 5 }, q); }); await look('outpost-cell');
    await step('fit it', T, () => use('Fit the power cell'));
    await step('turn the dish by hand', (r) => r.locked, async () => { const a = P.acts(G.walker.pos).find((x) => x.label.includes('dish')); const q = P.plan.crank; put({ x: q.x + Math.sin(q.r) * 1.1, z: q.z + Math.cos(q.r) * 1.1 }, q); await run(0.2); let t = 0; const off = () => Math.atan2(Math.sin(P.turn - P.plan.peak), Math.cos(P.turn - P.plan.peak)); while (!log().includes('dish') && t < 40) { const o = off(), v = P.vel; if (o < -0.04 - v * 0.33 || o > 0.6) { G.input.fake('KeyE', true); await run(0.05); t += 0.05; } else { G.input.fake('KeyE', false); await run(0.1); t += 0.1; } } G.input.fake('KeyE', false); return { a: a?.label, t, locked: log().includes('dish') }; });
    await look('outpost-dish');
    await page.evaluate(() => { const h = P.plan.hut; put({ x: h.x, z: h.z, y: P.floorY }, P.plan.breakers[1]); const b = P.plan.breakers[1]; face(spot({ x: b.x, z: b.z, y: P.floorY + 1.1 })); }); await look('outpost-breakers');
    await step('the wrong breaker trips everything', (r) => r.n === 0, async () => { const names = ['red', 'blue', 'yellow'], w = P.plan.order[1]; const a = await flip(w); return { a, n: P.order.length }; });
    await step('the right order', (r) => r.up, async () => { const names = ['red', 'blue', 'yellow'], l = []; for (const n of P.plan.order) l.push(await flip(n)); return { l, up: P.up, seen: G.field.near.filter((s) => G.field.has(s, 'seen')).length }; });
    await look('outpost-lit'); await step('and a resupply', T, () => use('Resupply'));
  }
  if (on('kept') && await start('outpost', "P.plan.mood === 'kept'", {})) {
    await page.evaluate(() => { const h = P.plan.hut, k = P.keeper.pos; put({ x: h.x + (h.x - k.x) * 0.2 + Math.sin(h.r) * 2.6, z: h.z + Math.cos(h.r) * 2.6, y: P.floorY }, k); face(spot({ x: k.x, z: k.z, y: k.y + 1.3 })); });
    await step('the caretaker talks', (r) => r.a === true, async () => { const a = await use('Talk to'); return { a, line: G.talk.view?.line }; }); await look('outpost-keeper'); await go('sees far', () => reply('see from')); await go('sells', () => reply('sell'));
  }
  if (on('wrong') && await start('outpost', "P.swarm", {})) {
    await step('the drones are dealt with', (r) => r.left === 0, async () => { await arm('carbine'); put({ x: 3, z: 14 }); P.swarm.rouse(); await run(2); let t = 0; while (P.swarm.left && t < 80) { G.armed.kit.shield = 999; const b = P.swarm.bugs.filter((x) => x.hp > 0).sort((a, b) => a.pos.distanceTo(P.me) - b.pos.distanceTo(P.me))[0]; if (t < 1) { face(P.seat.global(b.pos.x, b.pos.y, b.pos.z, new V())); await run(0.1); window.paused = true; } await shoot(() => P.seat.global(b.pos.x, b.pos.y, b.pos.z, new V()), 0.6); t += 0.6; } return { left: P.swarm.left, t }; });
    await look('outpost-drones');
  }
  if (on('pod') && await start('pod', "P.plan.what === 'alive'", {})) {
    await look('pod-alive'); await step('the hatch opens on somebody', (r) => r.a === true && r.open, async () => { const a = await use('Open the hatch'); await until(() => G.talk.isOpen, 9); return { a, open: G.talk.isOpen, line: G.talk.view?.line }; }); await look('pod-talk');
    await step('and they come along', (r) => r.jobs === 1 || r.said.startsWith('no') || r.shut, async () => { const j = G.save.purse.jobs.length, said = await reply('take you'); return { jobs: G.save.purse.jobs.length - j, said, gone: P.who?.gone, last: G.save.purse.jobs.at(-1)?.what, shut: !!G.talk.view?.options.find((o) => o.label.includes('take you'))?.off }; });
  }
  if (on('walkaway')  && await start('pod', "P.plan.what === 'empty'", {})) {
    await step('nobody in it', T, () => use('Open the hatch')); await page.evaluate(() => { const t = P.plan.trail; put(t[6], t[20]); face(spot({ x: t[22].x, z: t[22].z })); }); await look('pod-footprints');
    await page.evaluate(() => { const c = P.plan.camp, t = P.plan.trail.at(-9); put(t, c); }); await look('pod-end'); await step('what they left', T, () => use('Look through'));
  }
  if (on('drop') && await start('pod', "P.plan.what === 'drop'", {})) {
    await step('somebody else wants it', (r) => r.n > 0, async () => { put({ x: 3, z: 3 }); await until(() => P.ship && P.ship.t > 7, 40); face(spot({ x: P.plan.drop.x, z: P.plan.drop.z, y: 5 })); return { n: 1 }; }); await look('pod-race');
    await step('they get out, and it is opened first', (r) => r.a === true, async () => { await until(() => P.fight, 9); return { a: await use('Break the seals'), n: P.fight?.fight?.standing }; }); await step('a fight over it', (r) => r.won, () => battle());
  }
  if (on('trap') && await start('pod', "P.plan.what === 'trap'", {})) {
    await step('the tag', T, () => use('Read the tag')); await look('pod-tag'); await step('it beeps', (r) => r.fuse > 0, async () => { const a = await use('Open the hatch'); return { a, fuse: P.fuse }; });
    await step('the right wire', (r) => r.safe, async () => { const u = P.by, i = P.wire - 1, p = P.seat.local(P.acts(G.walker.pos).find((x) => x.label.startsWith('Cut the')).pos, new V()); face(P.seat.global(p.x * 0.68 + Math.cos(u) * i * 0.42, p.y + 1, p.z * 0.68 - Math.sin(u) * i * 0.42, new V())); await run(0.1); const a = act(); await keep('KeyE', 0.8); return { a, safe: log().includes('safe') }; });
  }
  if (on('leads') && await start('pod', "true", {})) {
    await step('a word on the air', (r) => r.lead, async () => { stand((await at(700, 0, 500)), new V(0, 1, 0)); const L = G.field.layers.find((l) => l.constructor.name === 'Leads'); L.next = 1; await run(9); return { lead: !!L.lead, said: toasts().at(-1), sights: G.field.sights().filter((s) => s.label === 'Signal').length }; }); await look('lead');
    await step('a log can be read', (r) => r.a === 'Read the data log', async () => { G.pack.add('log'); await run(0.3); const a = act(); await keep('KeyE', 0.8); return { a, left: G.pack.count('log') }; });
    await step('a chart marks a place', (r) => r.a === 'Open the survey chart' && !r.left, async () => { const n0 = G.pack.count('chart'); G.pack.add('chart'); await run(0.3); const a = act(); await keep('KeyE', 0.8); return { a, left: G.pack.count('chart') - n0, said: toasts().at(-1) }; });
  }
  if (on('looks')) {
    if (!args.includes('night') && await start('wreck', "P.plan.who === 'survivors'", { tries: 30 })) { await page.evaluate(async () => { const q = P.souls[0].pos; put({ x: q.x + 4, z: q.z + 3.4 }, q); await run(2); face(spot({ x: q.x, z: q.z, y: q.y + 0.9 })); }); await look('wreck-survivors'); await go('says', async () => { const a = await use('Talk'); return [a, G.talk.view?.line, G.talk.view?.options.map((o) => o.label)]; }); await page.evaluate(() => tap('Escape')); }
    if (await start('wreck', "P.swarm", { tries: 30 })) { await page.evaluate(async () => { const b = P.swarm.bugs[0]; put({ x: b.pos.x + 2.2, z: b.pos.z, y: b.pos.y }, b.pos); P.swarm.rouse(); await run(0.4); const n = P.swarm.bugs.reduce((a, b) => (b.pos.distanceTo(P.me) < a.pos.distanceTo(P.me) ? b : a)); G.save.third = G.walker.third = false; face(P.seat.global(n.pos.x, n.pos.y + 0.2, n.pos.z, new V())); }); await look('wreck-mites'); }
    if (await start('outpost', "P.swarm", { tries: 30 })) { await page.evaluate(async () => { const b = P.swarm.bugs[0]; put({ x: b.pos.x + 3.4, z: b.pos.z + 1 }, b.pos); await run(0.2); G.save.third = G.walker.third = false; face(P.seat.global(b.pos.x, b.pos.y, b.pos.z, new V())); }); await look('outpost-drone'); }
    if (await start('camp', "!P.friendly && P.plan.drop && P.plan.mast", { tier: 3, sun: -0.35 })) { await page.evaluate(async () => { put({ x: 0, z: 13 }); await run(1); }); await look('camp-night'); await page.evaluate(async () => { P.fight.alarm(); await until(() => { G.armed.kit.shield = 999; return P.drop && P.drop.t > 7.6; }, 45); const d = P.plan.drop; put({ x: d.x * 0.55 + 5, z: d.z * 0.55 }, d); face(spot({ x: d.x, z: d.z, y: P.ground(d.x, d.z) + 3 })); }); await look('camp-dropship-night'); }
  }
  if (on('cost')) for (const kind of ['camp', 'wreck', 'outpost', 'pod']) if (await start(kind, 'true', { tier: 3 })) await go(`cost of a ${kind}`, async () => {
    const w = G.world, draw = w.draw; put({ x: 0, z: 12 }); await run(2); w.draw = () => {}; const time = (n) => { const t = performance.now(); for (let i = 0; i < n; i++) G.step(1 / 60); return (performance.now() - t) / n; }; time(20);
    const all = time(120), up = P.update.bind(P); let own = 0, most = 0; P.update = (...a) => { const t = performance.now(); up(...a); const d = performance.now() - t; own += d; most = Math.max(most, d); }; time(200); delete P.update; let m = 0, tris = 0; P.group.traverse((o) => { if (o.isMesh && o.visible) { m++; tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 * (o.count ?? 1); } });
    // Building it again from nothing, a slice at a time.
    const F = G.field, C = P.constructor, t0 = performance.now(), Q = new C(S, F.body, F.c), made = performance.now() - t0; const each = []; let n = 0; while (!Q.ready && n++ < 5000) { const t = performance.now(); Q.update(0.016, F.c); each.push(F2(performance.now() - t)); } Q.dispose(); w.draw = draw;
    return { step: F2(all), own: F2(own / 200), most: F2(most), draws: m, tris: Math.round(tris), made: F2(made), slices: each };
  });
  if (on('again') && await start('camp', "!P.friendly", {})) {
    await step('falling, and coming back to a fresh fight', (r) => r.before && r.join && !r.lost, async () => { put({ x: 0, z: 26 }); await arm('carbine'); const n = P.fight.fight.guards.length; P.fight.alarm(); await run(0.4); G.armed.kit.shield = 0; const F = P.fight.fight; for (let i = 0; i < 40 && !F.lost; i++) { G.armed.kit.shield = 0; F.hurt(90, F.feet.clone().add(new V(1, 0, 0))); await run(0.4); } const before = F.lost; await until(() => G.mode !== 'dead', 20); const mode = G.mode; if (G.mode !== 'foot') { await tap('KeyE'); await until(() => G.mode === 'foot', 12); } window.P = G.field.places.get(S.id); if (!P) return { before, mode, P: false }; put({ x: 0, z: 40 }); await run(2); return { before, mode, n, join: !!P.fight.fight, lost: P.fight.fight?.lost }; });
    await step('leaves nothing behind', (r) => r.lamps === 0 && !r.kids, async () => { const b = G.near?.body ?? G.walker.on.body, k = b.group.children.length; G.field.far(); return { lamps: b.lamps.length, clear: b.cleared.length, kids: b.group.children.some((x) => x === P.group), k }; });
  }
  done();
};
