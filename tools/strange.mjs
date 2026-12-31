// Goes to one of the strange places, looks at it from the ship, goes in by the key, and looks about. `node tools/shot.mjs tools/strange.mjs <id> [out] [in]`
import { play } from './lib/play.mjs';
/** For scripts of the places themselves: puts the ship by it, and goes in with L. Leaves `R()` (the realm), `N()` (what is near), and `put(p, face)` on the window. */
export async function strange(kit, id) {
  const { go } = kit;
  await go('there', async (id) => {
    const { strangeStars, strangeKey } = await import('/src/universe/strange.ts'), { findHome } = await import('/src/game/game.ts');
    Object.assign(window, { R: () => G.strange.inside, N: () => G.strange.near, put: (p, f) => { const W = G.walker, q = W.on.quat; W.enter(p.clone().applyQuaternion(q).add(W.on.pos), f.clone().applyQuaternion(q)); W.pos.copy(p); } });
    if (G.walker) G.board();
    const star = strangeStars(findHome()).get(id); if (star.seed !== G.world.sys.star.seed) G.arrive(star, -1);
    await run(0.3); G.put(G.locals.marks.find((m) => m.key === strangeKey(id)), true); for (let i = 0; i < 400 && !N()?.outside?.ready; i++) { await run(0.05); await new Promise((r) => setTimeout(r, 25)); } await run(0.5);
    const o = N().outside, S = N().mark.pos; return { star: G.world.sys.star.name, far: F(G.flight.pos.distanceTo(S), 0), door: F(G.flight.pos.distanceTo(o.door.pos), 0), label: o.enter };
  }, id);
  return { enter: () => go('in', async () => { const f = G.flight, d = N().outside.door, away = f.pos.clone().sub(d.pos).normalize(); f.place(d.pos.clone().addScaledVector(away, d.reach * 0.8), d.pos); f.vel.set(0, 0, 0); f.throttle = 0; await run(0.2); const say = prompts(); await tap('KeyL'); await until(() => R()?.ready, 60); await run(1); return { say, name: R()?.name, mode: G.mode, feet: G.walker?.pos.toArray().map((x) => F(x, 1)) }; }) };
}
export default async (page, shot, base, args) => {
  const kit = await play(page, shot, base), { go, look, ok, done } = kit, id = args[0] ?? 'kitchen';
  const s = await strange(kit, id); await look(`${id}-out`);
  const r = await s.enter(); ok('inside', r?.mode === 'foot' && !!r.name); await look(`${id}-in`);
  await go('about', async () => { await keep('KeyW', 2); return G.walker.pos.toArray().map((x) => F(x, 1)); }); await look(`${id}-in2`);
  const o = await go('out again', async () => { put(R().door.pos.clone(), R().door.face.clone()); await run(0.4); const say = prompts(); await tap('KeyE'); await run(0.5); return { say, mode: G.mode, inside: !!R(), sealed: !!G.world.sealed }; });
  ok('back in the ship', o?.mode === 'ship' && !o.inside && !o.sealed);
  done();
};
