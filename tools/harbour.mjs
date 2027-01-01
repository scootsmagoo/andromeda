// The port towns. Parts: looks [nth...] (each port from the sea front, over the roofs and by night), rooms, climb, jobs, tales, cellar. All of them if none.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), parts = args?.length ? args : ['looks', 'rooms', 'climb', 'jobs', 'tales', 'cellar'], want = (q) => parts.includes(q), nths = parts.filter((a) => /^\d+/.test(a));
  await page.evaluate(() => {
    window.pt = (x, y, z) => P.seat.global(x, y, z, new V());
    /** Feet at a spot of the port, patch metres, looking at another. */
    window.put = (x, y, z, tx, ty, tz) => { const W = G.walker; W.pos.copy(pt(x, y, z)); W.vel.set(0, 0, 0); if (tx !== undefined) face(pt(tx, ty, tz)); };
    window.port = async (n, o = {}) => { const r = await stead('harbour', { nth: +n, ...o }); for (let i = 0; i < 80 && !P?.ready; i++) { await run(0.2); await new Promise((q) => setTimeout(q, 50)); window.P = G.field.layers.find((l) => l.up instanceof Map && l.makers)?.up.get(S.id)?.p ?? null; } await until(() => P.tales && P.crew?.folk, 30); await run(1); const i = G.world.renderer.info; await see(); return { name: S.name, world: G.near.body.def.type, people: S.people, style: P.plan?.style, side: P.plan?.side, ms: P.ms, tris: Math.round(i.render.triangles / 1e3), calls: i.render.calls, hour: F(P.hour, 1) }; };
    /** Local hour, by the sun. */ window.clockTo = (h) => { const b = G.near.body, day = Math.abs(b.def.day); let best = 0, e0 = 99; for (let i = 0; i < 240; i++) { G.world.spinPlanets(G.time + (i / 240) * day); let e = Math.abs(P.hour - h); e = Math.min(e, 24 - e); if (e < e0) { e0 = e; best = i; } } G.time += (best / 240) * day; G.world.spinPlanets(G.time); G.field.c.time = G.time; return F(P.hour, 1); };
    window.bare = (on = true) => { document.querySelectorAll('[class^=hud], .hud').forEach((e) => { e.style.visibility = on ? 'hidden' : ''; }); }; window.sp = (n, i = 0) => P.spot(n, i);
  });
  if (want('looks')) for (const n of nths.length ? nths : ['0', '1', '2', '3']) {
    const [k, type] = n.split(':'); await go(`port ${n}`, async ([k, t]) => { const r = await port(k, { type: t }); clockTo(8.5); await run(4); bare(); put(-8, 2.5, 60, 0, 7, -12); await run(0.3); await see(); return r; }, [k, type]); await look(`h${k}-sea`);
    await go('along', async () => { const s = P.plan.side; put(s * 30, 2.5, 8, -s * 20, 4, -8); await run(1); await see(); return prompts(); }); await look(`h${k}-along`);
    await go('air', async () => { G.save.third = G.walker.third = false; const W = G.walker; const u = P.plan.side; const hold = pt(-u * 50, 40, 112); W.pos.copy(hold); face(pt(u * 14, 0, 6)); await see(); }); await look(`h${k}-air`);
    await go('dusk', async () => { clockTo(18.6); await run(3); put(8, 2.5, 30, -6, 6, -12); await run(0.5); await see(); }); await look(`h${k}-dusk`);
  }
  const face2 = async (name) => look(name);
  if (want('rooms')) {
    await go('port', async (k) => { const r = await port(k); clockTo(20.2); await run(2); bare(); return r; }, nths[0] ?? '0');
    for (const [use, a, b] of [['tavern', 'tavern', 'bar'], ['office', 'desk', 'board'], ['loft', 'sailmaker', 'bench'], ['store', 'storeman', 'hatch'], ['shed', 'wright', 'wright']]) { await go(use, async ([use, a]) => { G.save.third = G.walker.third = false; const b = P.plan.blds.find((q) => q.use === use), q = (u, v) => [b.x + Math.cos(b.r) * u + Math.sin(b.r) * v, b.z - Math.sin(b.r) * u + Math.cos(b.r) * v], [x, z] = q(b.w * 0.3, b.d / 2 - 1.2), [tx, tz] = q(-b.w * 0.2, -b.d * 0.3); put(x, b.y + 0.05, z, tx, b.y + 1.1, tz); await run(0.6); await see(); return { at: P.me.toArray().map((v) => F(v, 1)), prompts: prompts() }; }, [use, a, b]); await face2(`in-${use}`); }
    await go('front', async () => { const b = P.plan.blds.find((q) => q.use === 'tavern'); put(b.x + 5, 2.5, b.z + b.d / 2 + 9, b.x, 5, b.z); await run(0.4); await see(); }); await face2('in-front');
  }
  if (want('climb')) {
    await go('port', async (k) => { const r = await port(k); clockTo(21); await run(2); return r; }, nths[0] ?? '0');
    ok('the stair can be climbed on foot', await go('climb', async () => { G.save.third = G.walker.third = false; const d = sp('lightdoor'), L = P.plan.light; put(d.x, d.y + 0.1, d.z); await walk(pt(L.x, d.y, L.z + 1.55), 0.5, 8); const y0 = P.me.y; let t = 0; while (P.me.y < sp('lamp').y - 0.3 && t < 90) { const a = Math.atan2(P.me.x - L.x, P.me.z - L.z), r = 1.55, n = P.plan.light.r ? 1 : 1, b = a + 0.5 * (window.turnWay ?? -1); G.input.fake('KeyW', true); face(pt(L.x + Math.sin(b) * r, P.me.y, L.z + Math.cos(b) * r)); G.walker.pitch = 0; await run(0.1); t += 0.1; } G.input.fake('KeyW', false); return { y0: F(y0), y: F(P.me.y), top: F(sp('lamp').y), t: F(t) }; }).then((r) => r.y > r.top - 0.5));
    await go('lamp room', async () => { P.lit = true; const l = sp('lamp'); put(l.x, l.y + 0.05, l.z, sp('lens').x, sp('lens').y, sp('lens').z); await run(0.5); await see(); return prompts(); }); await look('c-lamp');
    await go('gallery', async () => { const l = sp('gallery'); put(l.x, l.y + 0.05, l.z, 0, 3, -10); await run(0.5); await see(); }); await look('c-gallery');
    await go('beam', async () => { bare(); put(20, 2.45, 60, P.plan.light.x, 14, P.plan.light.z); await run(0.5); let n = 0; while (n++ < 200 && Math.abs(Math.sin(P.turn - 0.9)) > 0.1) await run(0.05); await see(); }); await look('c-beam'); await go('hud', () => bare(false));
  }
  if (want('cellar')) {
    await go('port', async (k) => { const r = await port(k); P.doneWord('thief'); G.save.third = G.walker.third = false; const h = sp('hatch'); put(h.x, h.y + 0.05, h.z); await run(0.3); return { r: r.style, p: prompts() }; }, nths[0] ?? '0');
    await go('down', async () => { await tap('KeyE'); await run(0.5); return { in: !!G.field.inside, at: G.walker.pos.toArray().map((v) => F(v)) }; }); const inn = (n, x, y, z, tx, ty, tz) => go(n, async ([x, y, z, tx, ty, tz]) => { bare(); stand(new V(x, y, z), new V(0, 0, 1)); face(new V(tx, ty, tz)); await run(0.4); await see(); const i = G.world.renderer.info.render; return { p: prompts(), tris: i.triangles, calls: i.calls }; }, [x, y, z, tx, ty, tz]);
    await inn('store', 3.4, 0, 2.6, -2, 0.9, -2); await look('d-store'); await inn('counter', -4.4, -1.1, 11.8, -9, 0.2, 11); await look('d-counter'); await inn('cave', -3.6, -1.6, 20, 5, -2, 29); await look('d-cave');
    ok('the gate winds up', await go('gate', async () => { bare(false); stand(new V(7, -1.6, 23.2), new V(1, 0, 0)); face(new V(8, -0.6, 23.4)); await run(0.2); const p = prompts(); await keep('KeyE', 3); await run(4); return p.includes('gate') && G.field.inside.deck.open; }));
    ok('and lets one out to sea', await go('out', async () => { stand(new V(2.5, -3.1, 31), new V(0, 0, 1)); await walk(new V(2.5, -3.1, 35), 0.9, 8); const p = prompts(); await tap('KeyE'); await run(1.5); return { p, in: !!G.field.inside, me: P.me.toArray().map((v) => F(v, 1)), swims: G.walker.swimming, next: prompts() }; }).then((r) => !r.in && r.me[2] > 10)); await go('see', see); await look('d-out');
  }
  done();
};
