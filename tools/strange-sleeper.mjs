// The Sleeper, looked at and played by its keys. Parts: out, camp, school, field, station, party, bed, and more below.
import { play } from './lib/play.mjs';
import { strange } from './strange.mjs';
export default async (page, shot, base, args) => {
  page.on('pageerror', (e) => console.log('ERR', e.message, (e.stack ?? '').split('\n').slice(0, 4).join(' | '))); page.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 900)); });
  const kit = await play(page, shot, base), { go, look, ok, done } = kit, want = (p) => args.includes(p);
  const s = await strange(kit, 'sleeper'), pic = (n) => look(`sl-${n}`);
  const saved = (...w) => go('saved', async (w) => { for (const k of w) { const c = N().ctx ?? null; if (c) c.done(k); } return w.length; }, w);
  await go('tools', async () => {
    const t = performance.now(); while (!N().outside.ready && performance.now() - t < 60000) { await run(0.02); await new Promise((r) => setTimeout(r, 200)); }
    // The ship put somewhere round it: in the sleeper's own metres (head at 0), looking at another such place.
    window.from = async (p, q, fov) => { const o = N().outside, out = (a) => o.out(G.flight.pos.clone().set(...a)); G.flight.place(out(p), out(q)); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; await run(0.4); void fov; };
    // Eyes turned to a place, by hand, a little at a time as a mouse would.
    window.eyes = async (x, y, z, secs = 0.5) => { const W = G.walker, d = W.pos.clone().set(x, y, z).sub(W.pos); d.y -= 1.62; put(W.pos.clone(), d.normalize()); await run(secs); };
    window.stage = (id, at) => R().go(id, at); window.info = () => { const i = G.world.renderer?.info ?? G.world.pipe?.renderer?.info; return i ? { calls: i.render.calls, tris: i.render.triangles, geo: i.memory.geometries, tex: i.memory.textures } : null; };
    window.at = () => ({ stage: R()?.here?.id, feet: G.walker?.pos.toArray().map((x) => F(x, 1)), goal: R()?.goal?.()?.step, say: prompts() }); return { made: F(performance.now() - t, 0), ready: N().outside.ready };
  });
  if (want('out')) { await pic('arrive'); for (const [k, p, q] of [['face', [-0.02, 0.22, -0.75], [0.03, 0, 0]], ['whole', [0.4, 0.75, -1.7], [0.42, -0.1, 0]], ['near', [0.02, 0.16, -0.22], [0, 0.0, -0.05]], ['ear', [0.1, 0.19, -0.03], [0.02, 0.06, 0.03]]]) { await go(k, ([p, q]) => from(p, q), [p, q]); await pic(k); } console.log(await page.evaluate(() => info())); }
  if (args.some((a) => !['out'].includes(a))) { const r = await s.enter(); ok('inside', r?.mode === 'foot' && !!r.name, JSON.stringify(r)); }
  const stage = async (id, at) => { await go(`to ${id}`, async ([id, at]) => { stage(id, at); await until(() => R().here.id === id && R().ready, 60); await run(1.2); return at_(); function at_() { return window.at(); } }, [id, at]); };
  if (want('camp')) { await pic('camp'); await go('look', async () => { put(G.walker.pos.clone().set(12, R().floor(G.walker.pos.clone().set(12, 0, 9)), 9), G.walker.pos.clone().set(-1, -0.12, -0.5).normalize()); await run(1); return info(); }); await pic('camp2'); await go('look', async () => { put(G.walker.pos.clone().set(-39, R().floor(G.walker.pos.clone().set(-39, 0, 9)), 9), G.walker.pos.clone().set(-1, -0.25, -0.35).normalize()); await run(1); return at(); }); await pic('camp3'); }
  if (want('school')) { await stage('school'); await pic('school'); await go('forward', async () => { await keep('KeyW', 3.2); return at(); }); await pic('school2'); }
  if (want('field')) { await stage('field'); await pic('field'); await go('boat', async () => { put(G.walker.pos.clone().set(-4, 0.4, -19), G.walker.pos.clone().set(0.5, 0.0, -1).normalize()); await run(1); }); await pic('field2'); }
  if (want('station')) { await stage('station'); await pic('station'); await go('on', async () => { put(G.walker.pos.clone().set(1.5, 1.05, -8), G.walker.pos.clone().set(-0.1, 0.02, -1).normalize()); await run(1); }); await pic('station2'); }
  if (want('party')) { await stage('party'); await pic('party'); await go('on', async () => { put(G.walker.pos.clone().set(6, 0, 3), G.walker.pos.clone().set(-0.4, 0.05, -1).normalize()); await run(1); return info(); }); await pic('party2'); }
  if (want('bed')) { await stage('bedroom'); await pic('bed'); await go('behind', async () => { put(G.walker.pos.clone().set(0, 0, -14), G.walker.pos.clone().set(-0.15, 0.12, 1).normalize()); await run(1); }); await pic('bed2'); await go('near', async () => { const h = R().here; h.z = -30; h.arrive(); h.place(); put(G.walker.pos.clone().set(5, 0, -5), G.walker.pos.clone().set(-0.2, 0.18, -1).normalize()); await run(1); return at(); }); await pic('bed3'); await go('top', async () => { put(G.walker.pos.clone().set(4.2, 6, -31.5), G.walker.pos.clone().set(-0.8, 0.0, -0.75).normalize()); await run(1); return at(); }); await pic('bed4'); }
  done();
};
