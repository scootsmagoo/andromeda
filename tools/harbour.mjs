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
  done();
};
