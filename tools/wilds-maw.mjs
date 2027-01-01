// The Maw. Parts: look, views [names], throw, iron, surf, fetch, swallow, again (after it is over), gear, cost, leave.
import { play } from './lib/play.mjs';
export default async (page, shot, base, [part = 'look', ...rest]) => {
  const { go, look: snap, ok, done } = await play(page, shot, base), P = (n) => part === n || part === 'story', look = async (n) => { if (part !== 'story') await snap(n); };
  await go('go', async () => { const r = await wild('maw'); document.querySelectorAll('.hud-toasts, .hud-hint').forEach((e) => (e.style.display = 'none')); return r; });
  // The Maw's own axes, in holes.
  await go('axes', async () => { window.HOLE = (x, y, z) => new V(x, y, z).multiplyScalar(3000).applyQuaternion(W.quat).add(WC.at); window.at = async (p, look, up) => { G.flight.place(HOLE(...p), HOLE(...look), up ? HOLE(...up).sub(WC.at).normalize() : HOLE(0, 1, 0).sub(WC.at).normalize()); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; G.chase.quat.copy(G.flight.quat); await run(0.1); }; });
  await go('built', async () => until(() => W.ready, 30));
  const views = { edge: [[14, 1.2, 3], [0, 0, 0]], skim: [[6, 0.6, 0], [5, 0.35, -6]], deep: [[1.9, 0.35, 0], [0, 0, -2.4]], up: [[1.25, 0.2, 0], [9, 3, 0]], moon: [[-6.5, 4, -18], [-8.8, 1.8, -12.2]], river: [[-13.2, 1.6, -4], [-14, 1.2, 0]], lamp: [[18.9, 3.6, 6.75], [18.6, 3.42, 6.4]], him: [[0.74, 0.66, -0.95], [0.675, 0.594, -0.852]] };
  if (part === 'look') {
    await look('far'); await go('200', async () => wild('maw', 200e3)); await look('200km'); await go('60', async () => wild('maw', 45e3, [0.5, 0.25, 0.8])); await look('45km');
  } else if (part === 'views') { for (const n of (rest[0] ?? Object.keys(views).join()).split(',')) { await go(n, async ([p, l]) => { WC.done('hello'); await at(p, l); }, views[n]); await look(`v-${n}`); } }
  // Everything below plays it with the keys. `turn` points the nose, as a mouse would.
  const sum = () => page.evaluate(() => ({ mode: W.mode, job: W.job, h: F(W.h), v: Math.round(G.flight.speed), burn: F(W.burn), heat: F(W.heat), own: F(W.own), out: Math.round(W.out), hull: F(G.combat.hull ?? -1), toasts: toasts(), bark: document.querySelector('.hud-bark')?.textContent }));
  await go('pilot', async () => {
    window.turn = (p, k = 0.12) => { const f = G.flight, q = f.quat.clone(), v = f.vel.clone(), t = f.throttle, b = f.boost, m = f.mode; f.place(f.pos.clone(), p.clone(), new V(0, 1, 0).applyQuaternion(q)); const to = f.quat.clone(); f.quat.copy(q).slerp(to, k); f.vel.copy(v); f.throttle = t; f.boost = b; f.mode = m; };
    window.H = () => W.at.clone().divideScalar(3000); window.key = (k, on) => { if (G.input.held(k) !== on) G.input.fake(k, on); };
  });
  const throwIt = async (n) => {
    await go(`dive ${n}`, async () => { let low = 99; const r = await until(() => W.h < 2.75, 90, () => { key('KeyW', true); key('ShiftLeft', W.h > 9.5); turn(HOLE(...(W.guide.clone().divideScalar(3000).toArray()))); low = Math.min(low, W.h); }); return [r, F(W.h), Math.round(G.flight.speed)]; });
    if (n === 1) await look('t-low');
    await go(`burn ${n}`, async () => { const d = G.flight.vel.clone().normalize(); const r = await until(() => W.mode !== 'free' || W.throwing, 20, () => { key('ShiftLeft', true); key('KeyW', true); turn(G.flight.pos.clone().addScaledVector(d, 1e4)); }); return [r, F(W.h), Math.round(G.flight.speed), F(W.burn)]; });
    if (n === 1) { await look('t-rings'); await go('near', async () => until(() => !W.throwing || W.throwing.next >= 1, 10, () => {})); await look('t-ring2'); }
    await go(`out ${n}`, async () => { const d = G.flight.vel.clone().normalize(); const r = await until(() => !W.throwing, 20, () => { turn(G.flight.pos.clone().addScaledVector(d, 1e4)); }); key('ShiftLeft', false); return [r, document.querySelector('.hud-banner')?.textContent, WC.best('throw')]; });
  };
  if (P('throw')) { await go('to', async () => wild('maw')); await throwIt(1); await go('after', async () => { await run(5); key('KeyW', false); }); console.log(JSON.stringify(await sum())); await look('t-after'); }
  if (P('iron')) {
    if (part !== 'story') await go('set', async () => { WC.done('hello'); WC.done('thrown'); await wild('maw'); });
    for (let i = 0; i < 5; i++) { console.log(await go(`iron ${i}`, async (i) => { const s = () => W.sights().find((q) => q.key.endsWith('iron')); const r = await until(() => W.iron > i, 80, () => { const q = s(); if (!q) return; const d = q.pos.distanceTo(G.flight.pos); key('KeyW', true); key('ShiftLeft', d > 9000); turn(q.pos, 0.1); }); key('ShiftLeft', false); return [r, W.iron, F(W.h), Math.round(G.flight.speed)]; }, i)); if (i === 1 || i === 3) await look(`i-${i}`); }
    console.log(JSON.stringify(await sum()));
  }
  if (P('surf')) {
    if (part !== 'story') await go('set', async () => { for (const k of ['hello', 'thrown', 'iron']) WC.done(k); await wild('maw', 60e3); });
    await go('there', async () => { const r = await until(() => W.riding > 0.5, 60, () => { key('KeyW', true); key('ShiftLeft', W.h > 11); const s = W.sights().find((q) => q.key.endsWith('wave')); if (s) turn(s.pos); }); return [r, F(W.h), Math.round(W.alt), Math.round(G.flight.speed)]; });
    const surf = async () => go('ride', async () => { let hot = 0; const r = await until(() => WC.has('surfed') , 6, () => { key('KeyW', true); key('ShiftLeft', false); hot = Math.max(hot, W.heat); const h = H(), hx = Math.hypot(h.x, h.z), a = Math.atan2(-h.z, h.x), cool = W.heat > 0.8; const r2 = hx + (6.8 - hx) * 0.3, a2 = a + 0.28, p = [Math.cos(a2) * r2, 0, -Math.sin(a2) * r2]; p[1] = cool ? 1.5 : 0.17; turn(HOLE(...p), 0.15); }); return [r, F(W.rode), F(W.h), Math.round(W.alt), Math.round(G.flight.speed), F(hot), F(W.burn)]; });
    await surf(); await look('s-ride'); for (let i = 0; i < 6; i++) await surf(); await look('s-ride2'); console.log(JSON.stringify(await sum()));
  }
  if (P('fetch')) {
    // Whoever is on the radio gets put off, with the keys.
    console.log('call', await go('call', async () => { let n = 0; for (; n < 12 && G.talk.isOpen; n++) { await tap('Digit3'); await run(0.4); if (G.talk.isOpen) await tap('Digit1'); await run(0.4); } return [n, G.talk.isOpen]; }));
    if (part !== 'story') await go('set', async () => { for (const k of ['hello', 'thrown', 'tip', 'iron', 'surfed']) WC.done(k); W.burn = 3; await wild('maw', 45e3, [0.6, 0.7, -0.4]); });
    const him = () => go('to him', async () => { const r = await until(() => W.near < 330, 90, () => { const s = W.sights().find((q) => q.key.endsWith('him')); key('KeyW', G.flight.throttle < 0.9 && W.near > 1500); key('KeyS', W.near < 900 && G.flight.throttle > 0.35); if (s) turn(s.pos); }); key('KeyW', false); key('KeyS', false); return [r, F(W.h), Math.round(W.near), Math.round(G.flight.speed), prompts()]; });
    await go('half', async () => until(() => W.near < 6000, 60, () => { const s = W.sights().find((q) => q.key.endsWith('him')); key('KeyW', true); if (s) turn(s.pos); })); await look('f-near');
    console.log(JSON.stringify(await him())); await look('f-him');
    await go('line', async () => { await tap('KeyL'); key('KeyS', true); const r = await until(() => W.mode === 'climb', 20, () => { const s = W.him.at; turn(HOLE(s.x / 3000, s.y / 3000, s.z / 3000)); }); key('KeyS', false); return [r, W.mode, F(W.him.line)]; }); console.log(JSON.stringify(await sum()));
    const ride = (s) => go('climb', async (s) => { let lo = 9, hi = -9; const r = await until(() => W.mode !== 'climb', s, () => { key('KeyW', true); key('ShiftLeft', W.lead < 0.2); lo = Math.min(lo, W.lead); hi = Math.max(hi, W.lead); const o = W.hoops.all[W.hop]; if (o) turn(HOLE(o.at.x / 3000, o.at.y / 3000, o.at.z / 3000), 0.1); }); return [r, W.hop, F(W.h), Math.round(G.flight.speed), F(lo), F(hi), F(W.burn), W.mode]; }, s);
    await ride(3); await ride(2.25); await look('f-c0'); await ride(1.5); await look('f-c1'); await ride(7); await look('f-c2'); await ride(7); await look('f-c3'); await ride(40); await go('off', async () => { key('KeyW', false); key('ShiftLeft', false); await run(1.5); }); await look('f-home1'); await go('w', async () => run(4.5)); await look('f-home2'); await go('w2', async () => run(6)); await look('f-home3'); console.log(JSON.stringify(await sum()), await go('over', async () => [WC.has('over'), WC.best('years'), W.job, W.held(), F(W.gone / 3.156e7)]));
    if (rest[0]) { await go('talk', async () => run(30)); await look('f-after'); }
  }
  if (part === 'swallow') {
    await go('set', async () => { for (const k of ['hello', 'thrown', 'tip', 'iron']) WC.done(k); await wild('maw', 45e3, [0.6, 0.5, 0.5]); });
    await go('in', async () => { const r = await until(() => W.mode === 'inside', 60, () => { key('KeyW', true); turn(WC.at); }); return [r, Math.round(G.flight.speed)]; });
    await go('a', async () => run(1.5)); await look('w-in1');
    const fall = (s) => go('fall', async (s) => { const r = await until(() => W.mode !== 'inside', s, () => { key('KeyW', false); const m = W.below.motes.filter((o) => !o.got && o.at.y < W.at.y - 10).sort((x, y) => y.at.y - x.at.y)[0], dx = m ? m.at.x - W.at.x : 0, dz = m ? m.at.z - W.at.z : 0; key('ArrowRight', dx > 12); key('ArrowLeft', dx < -12); key('ArrowDown', dz > 12); key('ArrowUp', dz < -12); }); return [r, W.caught, F(W.at.y), Math.round(G.flight.speed), W.held()]; }, s);
    await fall(4); await look('w-in2'); await fall(4); await look('w-in3'); await fall(9); await go('b', async () => run(0.8)); await look('w-out1'); await go('c', async () => run(1.6)); await look('w-out2'); await go('d', async () => run(4)); await look('w-out3'); console.log(JSON.stringify(await sum()));
  }
  if (part === 'gear') {
    await go('set', async () => { const p = G.flight.pos.clone().add(new V(0, 0, 0).copy(G.flight.pos).sub(WC.at).normalize().multiplyScalar(420e3)); G.flight.place(p, WC.at); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; G.wild.rack.fetch('maw'); await new Promise((r) => setTimeout(r, 2500)); return [G.mode, !!G.wild.in]; });
    console.log(await go('foes', async () => { const f = G.flight, fw = new V(0, 0, -1).applyQuaternion(f.quat); const o = G.locals.traffic.raise({ faction: -1, classes: ['interceptor', 'interceptor', 'interceptor', 'interceptor'], at: f.pos.clone().addScaledVector(fw, 1500), from: 'here', against: 'player' }); window.FOES = o; await run(2.5); return o.map((q) => [q.name, q.hostile, Math.round(q.hull), Math.round(q.shield)]); }));
    await go('use', async () => { aim(FOES[0].pos); await run(0.1); aim(FOES[0].pos); return [G.wild.rack.use('maw'), G.wild.rack.state('maw')]; });
    const st = () => go('state', async () => { const w = G.wild.rack.works[0]; return [w ? F(w.left()) : 'over', w && F(w.m.fed), w && Math.round(w.m.at.distanceTo(G.flight.pos)), FOES.map((q) => [Math.round(w ? q.pos.distanceTo(w.m.at) : 0), Math.round(q.hull), Math.round(q.shield)])]; });
    for (const [n, d] of [['1', 1.2], ['2', 1.6], ['3', 2]]) { await go('r', async (d) => { for (let i = 0; i < d * 10; i++) { const w = G.wild.rack.works[0]; if (w) turn(w.m.at, 0.5); await run(0.1); } }, d); console.log(JSON.stringify(await st())); await look(`g-${n}`); }
    await go('end', async () => { await run(1.35); }); console.log(JSON.stringify(await st())); await look('g-4'); console.log(await go('gone', async () => { await run(2); return [G.wild.rack.state('maw'), G.world.pipe.over.size]; }));
  }
  if (part === 'cost') for (const [n, q] of [['far', [[30, 3, 9], [0, 0, 0]]], ['edge', views.edge], ['skim', views.skim], ['river', views.river], ['lamp', views.lamp]]) console.log(n, await go('cost', async ([p, l]) => { await at(p, l); await run(1); const R = G.world.renderer, i = R.info; i.autoReset = false; const count = async () => { await see(); i.reset(); const t0 = performance.now(); G.step(1e-5); R.getContext().finish(); const ms = performance.now() - t0; return [i.render.triangles, i.render.calls, Math.round(ms)]; }; const a = await count(), S = W.scene.visible; W.scene.visible = W.fx.visible = false; const L = [...G.world.pipe.over]; G.world.pipe.over.clear(); const b = await count(); for (const o of L) G.world.pipe.over.add(o); W.scene.visible = W.fx.visible = true; i.autoReset = true; let t = 0; const u = W.update.bind(W); let N = 0; W.update = (...x) => { const s = performance.now(); u(...x); t += performance.now() - s; N++; }; await run(1); delete W.update; return { all: a, without: b, ms: F(t / N), frames: N }; }, q));
  if (part === 'leave') {
    const n = () => page.evaluate(async () => { await see(); const i = G.world.renderer.info.memory; return [i.geometries, i.textures, G.world.scene.children.length, G.world.fx.children.length, G.world.pipe.over.size, G.world.self.uLampN.value, F(G.ship ? 1 : 0), document.querySelectorAll('.hud > div').length]; });
    console.log('in', await n()); await go('deep', async () => { await at([1.9, 0.35, 0], [0, 0, -2.4]); await run(1); });
    console.log('off', await go('off', async () => { const p = WC.at.clone().add(new V(0, 0.2, 1).multiplyScalar(4e6)); G.flight.place(p, WC.at); G.flight.vel.set(0, 0, 0); await run(4); return [!!G.wild.in, W.c.group.scale.toArray()]; }), await n());
    for (let k = 0; k < 2; k++) { await go('back', async () => { await wild('maw'); await until(() => W.ready, 30); await run(1); }); console.log('in', await n()); await go('mid', async (k) => { if (k) { G.flight.place(HOLE(0, 1.2, 0), WC.at); await run(1.5); } else { for (const q of ['hello', 'thrown', 'tip', 'iron', 'surfed']) WC.done(q); W.him.at.toArray(); await at([0.72, 0.62, -0.92], [0.675, 0.594, -0.852]); await run(0.3); await tap('KeyL'); await run(9); } return [W.mode, W.him.hold]; }, k); await go('off', async () => { const p = WC.at.clone().add(new V(0, 0.2, 1).multiplyScalar(4e6)); G.flight.place(p, WC.at); await run(4); }); console.log('off', await n()); }
  }
  if (part === 'again') {
    await go('set', async () => { for (const k of ['hello', 'thrown', 'tip', 'iron', 'surfed', 'brought', 'over']) WC.done(k); await wild('maw'); await until(() => W.lamp.grow(), 30); const l = W.lamp.at.clone().multiplyScalar(1 / 3000); await at([l.x * 1.05, l.y * 1.05, l.z * 1.05], [l.x, l.y, l.z]); await run(2); });
    await look('a-lamp'); await go('go', async () => { await tap('KeyL'); await run(1.2); return [W.look, G.ship.group?.position.toArray(), WC.group.position.toArray(), WC.group.visible, WC.group.scale.toArray(), G.flight.pos.clone().sub(G.camPos).toArray(), WC.group.parent?.type]; }); await look('a-back'); if (rest[0]) return done(); const ride = (s) => go('climb', async (s) => { let lo = 9, hi = -9; const r = await until(() => W.mode !== 'climb', s, () => { key('KeyW', true); key('ShiftLeft', W.lead < 0.2); lo = Math.min(lo, W.lead); hi = Math.max(hi, W.lead); }); return [r, W.hop, F(W.h), Math.round(G.flight.speed), F(lo), F(hi), F(W.burn), W.mode, WC.best('climb')]; }, s);
    await ride(6); await look('a-wave'); await ride(40); await go('x', async () => { key('KeyW', false); await run(0.5); }); console.log(JSON.stringify(await sum()));
  }
  if (part === 'lose') {
    await go('set', async () => { for (const k of ['hello', 'thrown', 'tip', 'iron', 'surfed']) WC.done(k); await at([0.72, 0.62, -0.92], [0.675, 0.594, -0.852]); await run(0.3); await tap('KeyL'); });
    console.log('idle in tow', await go('lost', async () => { const a = await until(() => W.mode === 'climb', 12), hu = G.combat.hull; key('KeyS', true); const b = await until(() => W.mode !== 'climb', 60); key('KeyS', false); return [a, b, W.mode, F(W.h), Math.round(W.near), toasts(), hu, G.combat.hull, W.held(), W.goal()?.step]; }));
    console.log('sat in the fire', await go('hot', async () => { WC.undo('surfed'); await at([6, 0.12, 0], [6, 0.12, -6]); const hu = G.combat.hull; const t = await until(() => G.combat.hull < hu || G.mode === 'dead', 40, () => { const h = H(), a = Math.atan2(-h.z, h.x) + 0.3, r = 5.5; key('KeyW', true); turn(HOLE(Math.cos(a) * r, 0.05, -Math.sin(a) * r)); }); key('KeyW', false); return [t, F(W.heat), hu, G.combat.hull, F(W.rode), toasts()]; }));
    console.log('no burn', await go('weak', async () => { WC.undo('thrown'); await at([11, 6, 0], [0, 2.4, 0]); const t = await until(() => W.mode === 'inside' || W.h > 13.5, 60, () => { key('KeyW', true); if (W.h > 4) turn(HOLE(0, 2.4, 0)); }); key('KeyW', false); return [t, W.mode, F(W.h), W.throwing, toasts(), W.goal()?.step]; }));
    console.log('hands off, high', await go('idle', async () => { await at([13, 3, 0], [0, 0, 0]); await run(20); return [W.mode, F(W.h), Math.round(G.flight.speed)]; }));
  }
  done();
};
