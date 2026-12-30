// Takes the train with nobody at the keys: up the steps, aboard, two stops, out again; and pictures it.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/transit.mjs [city|world] [rail|tram|cable|ferry ...]   Env: NTH which capital, SUN sine of its height, LOOK=1 pictures only, NIGHT=1 the same again after dark
import { play } from './lib/play.mjs';
const run_ = (page) => page.evaluate(() => see());
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), kind = args[0] ?? 'city', want = args.slice(1), nth = +(process.env.NTH ?? 0), sun = +(process.env.SUN ?? 0.5), tag = `${process.env.NAME ?? kind + nth}`;
  page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('THREE.')) console.log('CONSOLE', m.text().slice(0, 500)); });
  await go('land', async ([kind, nth, sun]) => {
    const { decodeAddress } = await import('/src/universe/galaxy.ts'), g = G; let n = 0;
    for (const p of g.save.places) { g.arrive(decodeAddress(p.address), -1); const M = g.locals.marks; if ((kind === 'city' ? M.some((m) => m.city) : M.some((m) => !m.city && m.body.terrain?.cityWorld)) && n++ === nth) break; }
    await run(1); const f = g.flight, ms = g.locals.marks.filter((m) => (kind === 'city' ? m.city : !m.city && !m.station && m.body.terrain?.cityWorld)).sort((a, b) => (b.city?.radius ?? 0) - (a.city?.radius ?? 0)), m = ms[0]; hour(m.body, m.city ? new V(m.city.x, m.city.y, m.city.z) : g.ashore(m.body), sun);
    g.travel(m.key, 'appear'); await until((g) => f.mode === 'landed', 20); await tap('KeyE'); await run(1); await until(() => !g.locals.city.busy && !g.world.pool.pending, 10);
    window.TR = g.field.layers.find((l) => 'nets' in l && 'halts' in l); window.B = g.walker.on.body;
    /** A spot in a platform's axes, planet axes. */ window.on = (h, x, y, z) => h.pos.clone().addScaledVector(h.x, x).addScaledVector(h.y, y).addScaledVector(h.z, z);
    window.put = async (p, to) => { const W = g.walker; W.pos.copy(p); W.vel.set(0, 0, 0); W.grounded = false; if (to) face(to); await run(0.3); };
    window.rel = (h) => { const a = g.walker.pos.clone().sub(h.pos); return [F(a.dot(h.x)), F(a.dot(h.y)), F(a.dot(h.z))]; };
    /** To a spot by holding W, only as far as the level goes. */ window.pace = async (p, near = 0.45, max = 25) => { let t = 0; g.input.fake('KeyW', true); const w = g.walker, flat = () => level(p.clone().sub(w.pos), w.pos).length() && p.clone().sub(w.pos).projectOnPlane(w.pos.clone().normalize()).length(); while (flat() > near && t < max) { face(p); w.pitch = 0; await run(1 / 30); t += 1 / 30; } g.input.fake('KeyW', false); await run(0.1); return F(flat()); };
    return [m.name, g.mode, g.locals.city.faction.style, m.city?.radius];
  }, [kind, nth, sun]);
  await go('lines', () => TR.nets.map((n) => `${n.name}: ${n.lines.map((l) => `${l.mode} ${l.name} x${l.n} ${Math.round(l.cycle)}s, ${l.stops.length} stops`).join('; ')}`));
  const modes = await go('modes', (want) => [...new Set(TR.halts.map((h) => h.line.mode))].filter((m) => !want.length || want.includes(m)), want);
  for (const mode of modes) {
    // The platform nearest the ship whose next one leaves time to climb.
    await go(`${mode}: station`, async (mode) => {
      const f = G.walker.pos, all = TR.halts.filter((h) => h.line.mode === mode).sort((a, b) => a.pos.distanceTo(f) - b.pos.distanceTo(f)); window.H = all[1] ?? all[0]; const [x, z] = H.W.way;
      await put(on(H, x + 1.5, -H.H + 1.5, z + 3), H.pos); await run(1); await until(() => !G.locals.city.busy && !TR.look.busy && !G.world.pool.pending, 15); return [H.station.name, H.line.name, H.call, rel(H), G.locals.city.traffic.lines === TR.lines];
    }, mode);
    const view = (name, from, to) => go(name, async ([from, to]) => { const w = G.walker, keep = w.pos.clone(); G.save.third = w.third = false; window.HOLD = keep; w.pos.copy(on(H, ...from)); face(on(H, ...to)); const step = w.update; w.update = () => {}; await see(); w.update = step; return rel(H); }, [from, to]).then(() => shot(name)).then(() => page.evaluate(() => { G.walker.pos.copy(HOLD); }));
    const up = mode === 'tram' ? 0 : mode === 'rail' ? -9.6 : -await page.evaluate(() => H.H);
    await view(`${tag}-${mode}-street`, mode === 'tram' ? [5.4, 1.6, 22] : mode === 'rail' ? [-7, up + 2.4, 38] : [9, up + 0.6, 26], mode === 'tram' ? [1, 1, -4] : mode === 'rail' ? [1, 0, -4] : [2, up / 2, 0]);
    await view(`${tag}-${mode}-platform`, mode === 'tram' ? [3.6, 0, 11] : mode === 'rail' ? [3.4, 0, 16] : [3.6, 0, 4.6], [mode === 'tram' ? 2 : 1.6, 1.2, -6]);
    if (process.env.LOOK) { const t = await go('train in', async () => { const { nextAt } = await import('/src/universe/transit.ts'); await until(() => nextAt(H.line, H.call, G.time).wait < 1, 100); await run(4.5); return [TR.folk.size]; }); await view(`${tag}-${mode}-train`, mode === 'tram' ? [4.4, 0, 12] : mode === 'rail' ? [3.4, 0, 16] : [3.6, 0, 4.6], [0.8, 1.2, -5]); await view(`${tag}-${mode}-inside`, [0, 0, mode === 'rail' ? 4.8 : mode === 'tram' ? 2.8 : 1.6], [0.3, 1.3, -20]); void t; continue; }
    ok(`${mode}: got up to the platform`, await go('climb', async () => {
      const [x, z] = H.W.way, w = G.walker; await put(on(H, x, -H.H + 0.6, z), H.pos); const s = H.W.slabs.find((s) => s.k === 'stair'); const at0 = rel(H);
      if (s) { await pace(on(H, x, 0, s.z0 - 0.6), 0.6, 40); await pace(on(H, H.W.reader[0] - 0.9, 0, s.z0 - 1), 0.6); } else if (H.W.shafts.length) {
        const q = H.W.shafts[1], cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2; await put(on(H, cx, -H.H + 0.6, q.z1 + 1.6), on(H, cx, -H.H, cz)); await until(() => q.foot.off, 60); await pace(on(H, cx, 0, cz), 0.35, 6); const lo = rel(H); await until(() => q.top.off, 60); const hi = rel(H); await pace(on(H, 2.6, 0, cz), 0.5, 8); return [at0, lo, hi, rel(H)];
      } else await pace(on(H, 2.8, 0, -7), 0.5);
      return [at0, rel(H)];
    }).then((r) => page.evaluate(() => Math.abs(rel(H)[1]) < 0.3)));
    await go('fare', async () => { const c = G.deals.p.credits, [x, z] = H.W.reader; await pace(on(H, x - 0.7, 0, z), 0.5); const p = prompts(); await tap('KeyE'); return [p, c, G.deals.p.credits, toasts().at(-1), document.querySelector('.hud-line')?.textContent]; });
    const doorz = await page.evaluate(async () => { const { MAKES, carOff } = await import('/src/universe/transit.ts'); const m = MAKES[H.line.mode]; window.DOOR = -carOff(m, m.cars > 1 ? 1 : 0) + m.doors[0]; window.M = m; return DOOR; });
    await go('wait', async () => { await pace(on(H, 2.7, 0, DOOR), 0.35); const t = TR.trains.filter((t) => t.line === H.line); const s = await until(() => t.some((t) => t.standing && t.call === H.call && t.door > 0.95), 110); return [s, rel(H), document.querySelector('.hud-line')?.textContent, TR.folk.size]; });
    await look(`${tag}-${mode}-doors`);
    ok(`${mode}: aboard`, await go('board', async () => { await pace(on(H, 0.1, 0, DOOR), 0.3, 6); return [!!TR.aboard, rel(H), prompts()]; }).then((r) => r[0]));
    const ride = await go('ride', async () => {
      const first = TR.aboard.train, was = first.turn; let low = 9, high = -9, lost = 0, top = 0; const k = TR.aboard.car, each = () => { const a = G.walker.pos.clone().sub(k.pos), y = a.dot(k.up); low = Math.min(low, y); high = Math.max(high, y); if (!TR.aboard) lost++; top = Math.max(top, k.v); };
      await until(() => first.v > 8, 40, each); await pace(k.pos.clone().addScaledVector(k.fwd, 1), 0.6, 1); each(); window.CAR = k; window.TRAIN = first; window.WAS = was; return { low: F(low), high: F(high), lost, top: F(top), strip: document.querySelector('.hud-line')?.textContent };
    });
    ok(`${mode}: carried along on the floor`, ride.low > -0.12 && ride.high < 0.4 && !ride.lost);
    await go('look out', () => { const w = G.walker; w.fwd.copy(level(CAR.fwd.clone().multiplyScalar(0.8).addScaledVector(CAR.side, -0.5), w.pos)); w.pitch = 0; }); await look(`${tag}-${mode}-riding`);
    ok(`${mode}: sat down`, await go('sit', async () => { const g = G; let p = prompts(), n = 0; while (!/Sit down/.test(p) && n++ < 6) { const s = TR.acts(g.walker.pos)[0]; await pace(CAR.pos.clone().addScaledVector(CAR.fwd, 2 - n).addScaledVector(CAR.side, -0.5), 0.4, 1.2); p = prompts(); } await tap('KeyE'); await run(1); return [g.riding?.id ?? g.mount?.id, p, prompts()]; }).then((r) => r[0] === 'transit'));
    await go('window', async () => { await until(() => TRAIN.v > 8, 60); G.mount.yaw = 1.3 * Math.sign(G.mount.spot.dx); G.mount.pitch = -0.12; }); await look(`${tag}-${mode}-window`);
    await go('outside', async () => { await tap('KeyV'); G.mount.yaw = 0.7; G.mount.pitch = 0; await run(0.2); }); await look(`${tag}-${mode}-outside`); await page.evaluate(() => tap('KeyV'));
    ok(`${mode}: off again two stops on`, await go('get off', async () => {
      await until(() => TRAIN.standing && TRAIN.turn >= WAS + 2, 200); await tap('KeyE'); const h = TR.halts.find((h) => h.line === TRAIN.line && h.net === TRAIN.net && h.call === TRAIN.call); window.H = h; await until(() => TRAIN.door > 0.95, 8);
      const { carOff } = await import('/src/universe/transit.ts'); const z = -carOff(M, CAR.c) + M.doors[0]; await pace(on(h, 0.1, 0, z), 0.3, 6); await pace(on(h, 3, 0, z), 0.4, 6); const r = [h.station.name, rel(h), !!TR.aboard]; await until(() => !TRAIN.standing, 40); await run(3); return [...r, rel(h), G.mode];
    }).then(() => page.evaluate(() => !TR.aboard && Math.abs(rel(H)[1]) < 0.25)));
    await look(`${tag}-${mode}-off`);
    if (mode === 'tram') ok('tram: does not stop for anybody', await go('in its way', async () => {
      const t = TR.trains.filter((t) => t.line === H.line).sort((a, b) => a.d - b.d); let at = 0; await until(() => (at = TR.trains.find((t) => t.line.mode === 'tram' && !t.standing && t.v > 7 && t.d < 300)), 90); if (!at) return [false, t.length];
      const k = at.cars[0], p = k.pos.clone().addScaledVector(k.fwd, 26); await put(p, k.pos); const from = G.walker.pos.clone(); let fast = 0; await run(4, 1 / 30, () => { fast = Math.max(fast, G.walker.vel.length()); }); return [fast > 5 && !TR.aboard, F(fast), F(G.walker.pos.distanceTo(from)), G.mode, G.armed?.kit?.hull];
    }).then((r) => r[0]));
  }
  if (!process.env.LOOK || process.env.MAP) {
    await go('map', async () => { await put(on(H, H.line.mode === 'tram' ? 6.5 : H.W.way[0], -H.H + 0.3, H.W.way[1] + 1)); await run(0.5); await tap('KeyM'); await run(1); const b = [...document.querySelectorAll('.cm-list button')], far = b.filter((e) => /Line|Cable|Ferry|Loop/.test(e.textContent)).at(-1); far?.click(); await run(1); return [b.length, far?.textContent, document.querySelector('.cm-foot')?.textContent]; }); await run_(page); await shot(`${tag}-map`); await page.keyboard.press('KeyM'); await go('map shut', async () => { await run(0.5); return [G.mode, !!document.querySelector('.cm-list')?.offsetParent]; });
  }
  if (process.env.NIGHT) {
    await go('night', async () => { hour(B, G.walker.pos, -0.3); await run(1); });
    for (const mode of modes) {
      await go(`night ${mode}`, async (mode) => { const f = G.walker.pos; window.H = TR.halts.filter((h) => h.line.mode === mode).sort((a, b) => a.pos.distanceTo(f) - b.pos.distanceTo(f))[0]; const m = mode === 'tram' ? 11 : mode === 'rail' ? 15 : 4.4; await put(on(H, 3.2, 0.3, m)); await run(1); const t = () => TR.trains.find((t) => t.line === H.line && t.standing && t.call === H.call && t.door > 0.9); await until(t, 100); await run(1); G.save.third = G.walker.third = false; face(on(H, 1.5, 1.2, -6)); return !!t(); }, mode); await look(`${tag}-${mode}-night`);
      await go('inside', async () => { const k = TR.trains.find((t) => t.line === H.line && t.standing && t.call === H.call)?.cars.at(-1); if (!k) return; await put(k.pos.clone().addScaledVector(k.fwd, -k.line.mode.length * 0.4).addScaledVector(k.up, 0.1)); G.walker.fwd.copy(k.fwd); G.walker.pitch = -0.08; }); await look(`${tag}-${mode}-night-in`);
    }
  }
  done();
};
