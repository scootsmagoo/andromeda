import { play } from './lib/play.mjs'; import { wet } from './lib/sea.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base); await wet(page);
  const [type = 'ocean', deep = 30, sun = 0.8] = args;
  await go('sea', ([type, deep, sun]) => sea({ type, deep: +deep, sun: +sun }), [type, deep, sun]);
  // Called over from the water, boarded, up, and down again with L.
  const r = await go('call', async () => { const f = g.flight; f.place(f.pos.clone(), f.pos.clone().multiplyScalar(1.1)); g.flight.pos.addScaledVector(g.walker.pos.clone().normalize().applyQuaternion(B.quat), 300); await run(0.2); await tap('KeyR'); await until(() => f.mode === 'landed', 60); await run(1); return [f.mode, f.wet, F(f.pos.distanceTo(B.pos) - B.def.radius), F(g.walker.world(new V()).distanceTo(f.pos))]; }); ok('comes when called', r[0] === 'landed' && r[1]);
  await look('ship-call');
  const e = await go('swim to', async () => { const f = g.flight; for (let i = 0; i < 40 && g.doorway(g.walker.world(new V())) > 2.5; i++) { const W = g.walker, d = f.pos.clone().add(g.ship.ramp.clone().applyQuaternion(f.quat)).sub(W.world(new V())).applyQuaternion(B.quat.clone().invert()), u = W.pos.clone().normalize(); d.addScaledVector(u, -d.dot(u)).normalize(); W.fwd.copy(d); W.pitch = 0; await keep('KeyW', 0.5); } return [F(g.doorway(g.walker.world(new V()))), document.querySelector('.hud').innerText.includes('Board the ship')]; }); ok('prompt to board', e[1]);
  await look('ship-side'); await go('bow', () => film(2.4, 0.25, 16)); await look('ship-wide'); await go('-', () => film());
  await go('under', async () => { const W = g.walker, u = W.pos.clone().normalize(); W.pos.addScaledVector(u, -7); W.pitch = 0.7; await run(0.1); }); await look('ship-below');
  await go('up', async () => { await keep('Space', 3); });
  ok('aboard', await go('board', async () => { await tap('KeyE'); await run(0.5); return g.mode === 'ship'; })); await look('ship-aboard');
  await go('off', async () => { await keep('KeyW', 0.3); await until(() => g.flight.mode === 'fly', 20); await run(2); return [g.flight.mode, F(g.flight.clear)]; }); await look('ship-off');
  const l = await go('L', async () => { g.flight.target = null; await tap('KeyL'); await run(3); }); await look('ship-down');
  const k = await go('down', async () => { await until(() => g.flight.mode === 'landed', 60); const s = []; for (let i = 0; i < 6; i++) { await run(0.5); s.push(F(g.flight.pos.distanceTo(B.pos) - B.def.radius, 2)); } return [g.flight.mode, g.flight.wet, s]; }); ok('L settles on the sea', k[0] === 'landed' && k[1]); await look('ship-afloat');
  const o = await go('out', async () => { await tap('KeyE'); await run(1); return [g.mode, g.walker?.swimming, state()]; }); ok('into the water', o[1]); await look('ship-out');
  done();
};
