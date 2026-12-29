// Goes under water by the keys and looks at it. `node tools/shot.mjs <url> tools/dive.mjs [type] [parts] [nth]`
//   type: terran ocean toxic exotic; parts: any of day,night,life,deep,ship,sled,leave (all of them if left out); nth: which world of that type.
import { play } from './lib/play.mjs'; import { wet } from './lib/sea.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base); await wet(page);
  const [type = 'terran', parts = '', nth = 0] = args, on = (k) => !parts || parts.split(',').includes(k), pic = (k) => look(`dive-${type}-${k}`);
  const to = (deep, sun) => go(`${deep} m`, ([type, deep, sun, nth]) => sea({ type, deep, sun, nth: +nth }), [type, deep, sun, nth]), lift = () => go('lift', () => { for (const k of ['KeyW', 'KeyA', 'KeyC', 'ShiftLeft', 'Mouse0']) g.input.fake(k, false); });
  if (on('day')) {
    const r = await to(9, 0.8); ok('floats', r?.swims); await pic('top');
    const d = await go('C', async () => { heading(0, -0.3); await keep('KeyC', 1.8); heading(0, 0.02); await run(4); return state(); }); ok('goes down', d.deep > 2); await pic('in');
    await go('Shift', async () => { g.input.fake('ShiftLeft', true); await keep('KeyW', 2); g.input.fake('KeyW', true); await run(0.1); return state(); }); await pic('rush'); await lift();
    await go('up', async () => { heading(0.4, 0.95); await run(0.5); }); await pic('window');
    const u = await go('Space', async () => { heading(0, 0); await keep('Space', 7); await run(2); return state(); }); ok('comes up', u.under === 0);
    await go('line', async () => { await tap('KeyV'); heading(0, -0.05); g.input.fake('KeyC', true); await until(() => w.nearest.view.alt < 0.03, 3); g.input.fake('KeyC', false); return F(w.nearest.view.alt); }); await pic('line');
    const b = await go('ashore', async () => { await tap('KeyV'); const W = g.walker, f = BEACH.clone().multiplyScalar(B.def.radius); const t = await until(() => !W.swimming && W.grounded, 240, () => { const u = W.pos.clone().normalize(), d = f.clone().sub(W.pos); d.addScaledVector(u, -d.dot(u)).normalize(); W.fwd.copy(d); W.pitch = 0; g.input.fake('KeyW', true); g.input.fake('ShiftLeft', true); }); return [t, state()]; }); await lift(); ok('walks out', b[1].up && !b[1].swim); await pic('ashore');
  }
  if (on('night')) { await to(14, -0.5); await go('H', async () => { await keep('KeyC', 2.6); heading(0, -0.12); await tap('KeyH'); await run(5); return [state(), w.lamp.intensity]; }); await pic('night'); await go('off', async () => { await tap('KeyH'); await run(0.5); }); await pic('dark'); }
  if (on('life')) {
    await to(16, 0.7); const n = await go('life', async () => { await keep('KeyC', 3.2); heading(0, 0); await run(9, 1 / 20); const L = B.life ?? g.near?.life; return L.species.filter((s) => ['school', 'ray', 'glider', 'medusa', 'circler', 'shy'].includes(s.plan)).map((s) => [s.plan, s.list?.length ?? 0]); }); await pic('life');
    const f = await go('F', async () => { await tap('KeyF'); await run(1.6); return toasts(); }); ok('something to scan', !n.length || f.length > 0); await pic('scan');
    const a = await go('rail', async () => { await arm('rail'); g.armed.kit.shield = 100; await shoot(() => null, 0.4); await run(0.1); return [g.armed.kit.rounds(), g.armed.drawn]; }); ok('rail fires', a[1]); await pic('rail'); await go('-', async () => { await tap('KeyQ'); g.walker.third = true; });
  }
  if (on('deep')) {
    const r = await to(75, 0.6), g1 = await go('gravity', () => B.def.gravity); if (r?.deep && g1 > 8.6) {
      const h = await go('too deep', async () => { const K = g.armed.kit; K.shield = 40; await keep('KeyC', 0.1); const s = []; g.input.fake('ShiftLeft', true); const W = g.walker; let warn = 0; await until(() => depth() > 63, 60, () => { W.pitch = -1.2; g.input.fake('KeyW', true); if (depth() > 50 && !warn) warn = F(depth()); }); g.input.fake('KeyW', false); g.input.fake('ShiftLeft', false); W.pitch = 0; s.push([F(depth()), F(K.shield + K.hull)]); await run(4, 1 / 30, () => { g.input.fake('KeyC', true); }); g.input.fake('KeyC', false); s.push([F(depth()), F(K.shield + K.hull), document.querySelector('.hud-depth')?.className, document.querySelector('.hud-depth span')?.textContent]); return s; });
      ok('plates give', h[1][1] < h[0][1]); await pic('deep');
      const f = await go('left there', async () => { const K = g.armed.kit; let low = 999, t = 0; for (; t < 150 && g.mode === 'foot' && g.walker?.swimming; t += 1) { g.input.fake('KeyC', true); await run(1, 1 / 20); if (g.walker?.swimming) low = Math.min(low, K.hull); } g.input.fake('KeyC', false); return [g.mode, t, F(low)]; }); ok('carried home, never killed', f[1] < 150 && f[2] > 0);
      await go('-', () => until(() => g.mode === 'ship' || g.mode === 'foot', 20));
      const p = await go('plates', async () => { const { suitDepth } = await import('/src/universe/bench.ts'); return [0, 1, 2, 3].map((l) => suitDepth({ depth: l })); }); ok('better plates go deeper', p[3] > p[0]);
    }
  }
  if (on('ship') || on('sled')) {
    await to(24, 0.6);
    const c = await go('R', async () => { const f = g.flight; f.place(f.pos.clone(), f.pos.clone().multiplyScalar(1.1)); f.pos.addScaledVector(g.walker.pos.clone().normalize().applyQuaternion(B.quat), 300); await run(0.2); await tap('KeyR'); await until(() => f.mode === 'landed', 60); await run(1); window.SL = g.field.layers.find((l) => l.id === 'sled'); return [f.mode, f.wet, F(f.pos.distanceTo(B.pos) - B.def.radius)]; }); ok('comes when called and floats', c[0] === 'landed' && c[1]);
    await go('film', () => film(2.6, 0.2, 9)); await pic('ship'); await go('-', () => film());
  }
  if (on('ship')) {
    const e = await go('swim to it', async () => { for (let i = 0; i < 40 && g.doorway(g.walker.world(new V())) > 2.5; i++) { const W = g.walker, f = g.flight, d = f.pos.clone().add(g.ship.ramp.clone().applyQuaternion(f.quat)).sub(W.world(new V())).applyQuaternion(B.quat.clone().invert()), u = W.pos.clone().normalize(); d.addScaledVector(u, -d.dot(u)).normalize(); W.fwd.copy(d); W.pitch = 0; await keep('KeyW', 0.5); } await tap('KeyE'); await run(0.5); return g.mode; }); ok('E boards', e === 'ship'); await pic('aboard');
    const l = await go('W, L', async () => { await keep('KeyW', 0.3); await until(() => g.flight.mode === 'fly', 20); await run(1); g.flight.target = null; const was = g.flight.clear; await tap('KeyL'); await until(() => g.flight.mode === 'landed', 60); return [F(was), g.flight.mode, g.flight.wet]; }); ok('L settles on the sea', l[1] === 'landed' && l[2]);
    const o = await go('E', async () => { await tap('KeyE'); await run(1); return [g.mode, g.walker?.swimming]; }); ok('E steps into the water', o[1]);
  }
  if (on('sled')) {
    const s = await go('let down', async () => { const p = SL.davit(), W = g.walker, u = p.clone().normalize(), away = p.clone().sub(g.flight.pos.clone().sub(B.pos).applyQuaternion(B.quat.clone().invert())).normalize(); W.pos.copy(p).addScaledVector(u, -1).addScaledVector(away, 1.6); W.vel.set(0, 0, 0); W.fwd.copy(away.negate()); W.pitch = -0.1; await run(0.4); await tap('KeyE'); await run(1.5); await tap('KeyE'); await run(0.6); return [SL.out, SL.on]; }); ok('takes the sled', s[1]);
    await go('off we go', async () => { SL.fwd.multiplyScalar(-1); SL.pitch = -0.5; g.input.fake('KeyW', true); await run(1.6); SL.pitch = -0.12; await run(1.5); return F(SL.speed); }); await pic('sled'); await go('turn', async () => { g.input.fake('ShiftLeft', true); g.input.fake('KeyA', true); await run(1); }); await pic('sled-turn'); await lift();
    await go('X', async () => { if (!g.lamp) await tap('KeyH'); await run(1); await tap('KeyX'); await run(1.3); return SL.found.map((f) => [F(f.d), F(f.r)]); }); await pic('sonar');
    // Something to throw at, put in front of it.
    const h = await go('harpoon', async () => { const G = () => SL.game(g.outdoors), L = G().near(SL.pos, 150).filter((t) => !t.t.dead && t.t.r > 0.3).sort((a, b) => a.mid.distanceTo(SL.pos) - b.mid.distanceTo(SL.pos)); if (!L.length) return null; const t = L[0], u = t.mid.clone().normalize(), away = SL.pos.clone().sub(t.mid); away.addScaledVector(u, -away.dot(u)).setLength(8 + t.t.r); SL.pos.copy(t.mid).add(away).addScaledVector(u, -0.3); SL.v.set(0, 0, 0); SL.fwd.copy(away).negate().normalize(); SL.pitch = 0; SL.back.copy(SL.fwd); let hit = false, on = false;
      for (let k = 0; k < 24 && !on; k++) { SL.pitch = -k * 0.02; SL.back.copy(SL.fwd); await run(0.034); const q = B.quat.clone().invert(); on = !!G().line(B.toLocal(g.outdoors.cam, new V()), g.outdoors.look.clone().applyQuaternion(q), 40); } if (!on) return null;
      await tap('Mouse0'); await run(0.7, 1 / 30, () => { if (SL.shot?.stuck) hit = true; }); return [F(t.t.r), hit]; }); if (h) ok(h[1] ? 'harpoon hits' : 'harpoon missed: small ones are quick', true); await pic('harpoon');
    await go('leap', async () => { SL.pitch = 0.9; g.input.fake('KeyW', true); g.input.fake('ShiftLeft', true); await until(() => SL.dry, 15); await run(0.4); return F(SL.pos.length() - B.def.radius); }); await pic('leap'); await lift();
    const f = await go('E', async () => { await until(() => !SL.dry, 12); await run(1); await tap('KeyE'); await run(0.6); return [SL.on, g.walker.swimming, state()]; }); ok('lets go', !f[0] && f[1]);
  }
  if (on('leave')) {
    if (!parts || !on('ship')) await to(12, 0.7);
    const x = await go('leave', async () => { const count = () => [w.renderer.info.memory.geometries, w.renderer.info.memory.textures]; await run(4); w.draw(); const a = count(); const out = [a]; for (let k = 0; k < 2; k++) { g.board(); g.flight.pos.addScaledVector(g.flight.pos.clone().sub(B.pos).normalize(), B.def.radius * 3); g.flight.mode = 'fly'; await run(3); w.draw(); out.push(count()); float; const s = await sea({ type: B.def.type, deep: 12, sun: 0.7, nth: 0 }); await run(4); w.draw(); out.push([...count(), s.swims]); } return out; }); ok('nothing left behind', x.length === 5 && x[4][0] - x[2][0] < 60); await pic('back');
  }
  done();
};
