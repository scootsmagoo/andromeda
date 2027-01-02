// The nine powers, each used inside a real strange place: nothing may throw, nobody may end up nowhere. `node tools/shot.mjs tools/strange-mix.mjs <place> ...`
import { play } from './lib/play.mjs';
import { strange } from './strange.mjs';
export default async (page, shot, base, args) => {
  const kit = await play(page, shot, base), { go, look, ok, done } = kit;
  for (const id of args) {
    const s = await strange(kit, id); const r = await s.enter(); ok(`${id}: inside`, r?.mode === 'foot');
    await go('powers', () => { G.cheats.run('strange'); G.hush(); });
    await go('settle', () => run(4));
    for (const p of ['kitchen', 'orchard', 'animal', 'tuesday', 'song', 'sleeper', 'mirror', 'house']) {
      const u = await go(`${id} ${p}`, async (p) => { const W = G.walker, a = W.pos.clone(), h = G.armed.kit.hull; G.hush(); G.gifts.recharge(); G.gifts.choose(p); await run(0.3); await tap('Enter'); await run(0.6); const st = G.gifts.state(p); return { moved: F(W.pos.distanceTo(a)), h: [F(h), F(G.armed.kit.hull)], used: F(st?.wait ?? -1), said: toasts().slice(-1), inside: !!R(), mode: G.mode, fine: W.pos.toArray().every(Number.isFinite), works: G.gifts.works.length }; }, p);
      ok(`${id}: ${p}`, u?.fine && u.inside && u.mode === 'foot'); if (p === 'orchard' || p === 'house' || p === 'mirror') await look(`${id}-${p}`);
      await go('wait', (t) => run(t), p === 'house' || p === 'tuesday' ? 5 : 1.5);
    }
    const e = await go(`${id} after`, async () => { await run(34); const W = G.walker; const a = W.pos.clone(); await keep('KeyW', 1); return { at: W.pos.toArray().map((x) => F(x, 1)), went: F(W.pos.distanceTo(a)), works: G.gifts.works.length, hull: F(G.armed.kit.hull), said: toasts().slice(-2), door: F(W.pos.distanceTo(R().door.pos)) }; }); await look(`${id}-after`);
    ok(`${id}: over`, e && !e.works);
    const o = await go('out', async () => { put(R().door.pos.clone(), R().door.face.clone()); await run(0.4); await tap('KeyE'); await run(0.5); return { mode: G.mode, inside: !!R() }; }); ok(`${id}: out`, o?.mode === 'ship');
  }
  done();
};
