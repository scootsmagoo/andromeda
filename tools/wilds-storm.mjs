// The storm. node tools/shot.mjs tools/wilds-storm.mjs <part>: far bolts rods convoy eye heart end gear play1 play2 play3
import { play } from './lib/play.mjs';
export default async (page, shot, base, [part = 'far']) => {
  const { go, ok, done } = await play(page, shot, base);
  await page.evaluate(() => {
    /** Several frames, drawn: the cloud settles over a few. */
    window.settle = async (n = 10, dt = 1 / 60) => { document.querySelectorAll('.hud-banner.on,.hud-toast').forEach((e) => e.classList.remove('on')); G.fade = 1; for (let i = 0; i < n; i++) { G.step(dt); await new Promise((r) => setTimeout(r, 1)); } G.world.renderer.getContext().finish(); };
    /** Local kilometres to system space. */ window.loc = (x, y, z) => new V(x, y, z).multiplyScalar(1000).applyQuaternion(W.turn).add(WC.at);
    window.stand = (a, b) => { const f = G.flight; f.place(loc(...a), loc(...b)); f.vel.set(0, 0, 0); f.throttle = 0; G.chase.quat.copy(f.quat); };
  });
  if (process.env.BARE) await page.addStyleTag({ content: '.hud,.hud-prompt,.hud-toasts,#hud{opacity:0!important}' });
  /** `n` frames; with `still`, all of the same moment. */ const look = async (name, n = 6, still = false) => { await page.evaluate(([k, q]) => settle(Math.min(k, 6), q ? 1e-5 : 1 / 60), [n, !!still || n < 4]); await shot(name); };
  page.on('console', (m) => { if (m.text().startsWith('ready')) console.log(m.text()); });
  /** Real frames, drawn now and then, at sixty a second. */
  await page.evaluate(() => { window.go60 = async (secs, each) => { await run(secs, 1 / 30, each); }; const w0 = window.wild; window.wild = async (...a) => { const t = performance.now(), r = await w0(...a); let n = 0; for (; n < 900 && !window.W?.ready; n++) { await run(0.1); await new Promise((q) => setTimeout(q, 30)); } console.log('ready', W.ready, 'after', Math.round(performance.now() - t), 'ms, more steps', n); if (a[1] !== undefined) await w0(...a); return r; }; window.lit = (k) => { for (let i = 0; i < k; i++) if (!W.lit[i]) W.wake(i); }; window.S3 = (p, d = 1) => W.w.out({ x: p.x * d, y: p.y, z: p.z * d }); });
  if (part === 'far') {
    await go('go', () => wild('storm', 200e3)); await look('far200');
    await go('side', () => { stand([120, 25, 60], [0, 5, 0]); return [W.shape.form, W.shape.hand]; }); await look('far-side');
    await go('top', () => stand([60, 95, 80], [0, 0, 0])); await look('far-top');
    await go('close', () => { const p = W.shape.path(76); stand([p.x, 7, p.z], [0, 4, 0]); }); await look('near');
    await go('canyon', () => { const p = W.shape.rods[0], q = W.shape.rods[1]; stand([p.x + 0.9, p.y + 0.3, p.z], [q.x, q.y + 1, q.z]); }); await look('canyon');
    await go('eye', () => { stand([7, 2, 0], [-10, 7, 3]); }); await look('eye');
    await go('cavern', () => { const c = W.shape.cavern; stand([c.x + 4, c.y, c.z], [c.x, c.y, c.z]); }); await look('cavern');
  }
  if (part === 'best') {
    await go('go', async () => { await wild('storm', 200e3); await run(2); W.w.ambient = () => {}; window.zeus = (k = 1) => { const p = W.shape.path(20), at = (r, y, o) => { const q = W.shape.path(r, o); return W.w.out({ x: q.x, y, z: q.z }); }; W.w.flash(at(44, 6, 9), at(38, -2, 12), 16 * k, 4.5, undefined, [0]); W.w.flash(at(30, 12, -10), at(26, 3, -12), 20 * k, 5, undefined, [0]); W.w.hit(at(46, 10, 7), at(43, -4, 5), { width: 40, power: 9, quiet: true, arms: 1.4 }); void p; }; });
    await go('high', () => { const p = W.shape.path(120); stand([p.x, 34, p.z], [0, 6, 0]); }); await look('b-far', 6); await go('z', async () => { zeus(); await run(0.08); }); await look('b-far', 2);
    await go('mouth', () => { const p = W.shape.path(72, 5); stand([p.x, 9, p.z], [0, 5, 0]); }); await look('b-near', 6); await go('z', async () => { zeus(0.8); await run(0.08); }); await look('b-near', 2);
  }
  if (part === 'bolts') {
    await go('near', async () => { await wild('storm', 95e3); const p = W.shape.path(74); stand([p.x, 7, p.z], [0, 4, 0]); await run(3); W.w.ambient = () => {}; const a = W.w.out({ x: p.x * 0.5 + 6, y: 9, z: p.z * 0.5 + 3 }), b = W.w.out({ x: p.x * 0.5 - 3, y: -4, z: p.z * 0.5 - 2 }); W.w.hit(a, b, { width: 30, power: 7 }); await run(0.1); }); await look('bolt-far', 2);
    await go('in', async () => { const p = W.shape.path(56), q = W.shape.path(46); stand([p.x, 1.4, p.z], [q.x, 1.2, q.z]); G.flight.throttle = 0.5; await run(3.6); W.free = 0; await run(2.2); return { strikes: W.w.strikes.length, goal: W.goal(), toasts: toasts() }; }); await look('line', 8);
    await go('fly', async () => { const s = W.w.strikes[0]; if (!s) return 'none'; for (let t = 0; t < 6 && !s.dead; t += 1 / 30) { const on = new V(); const d = s.b.clone().sub(s.a), k = Math.max(0, Math.min(1, G.flight.pos.clone().sub(s.a).dot(d) / d.lengthSq())); on.copy(s.a).addScaledVector(d, Math.min(1, k + 0.12)); aim(on); G.step(1 / 30); } return { held: W.w.held, toasts: toasts() }; }); await look('strike', 2); await go('held', () => run(1)); await look('held', 8);
  }
  if (part === 'rods') {
    await go('rod', async () => { await wild('storm', 95e3); const r = W.shape.rods[0], p = W.shape.path(49.6); stand([p.x, r.y, p.z], [r.x, r.y + 0.2, r.z]); await run(2); W.w.held = 2; return [prompts(), W.goal()]; }); await look('buoy', 8);
    await go('light', async () => { await tap('KeyL'); await run(0.05); return [W.lit, toasts()]; }); await look('buoy-lit', 2);
    await go('ride', async () => { const t = W.tips[0]; await until(() => W.rideS, 20); const s = W.rideS; if (!s) return 'no line'; G.flight.pos.copy(s.a).addScaledVector(s.b.clone().sub(s.a).normalize(), 900).add(new V(0, 40, 0)); aim(s.b); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; await run(4.5); return [W.goal(), F(s.t), s.wait]; }); await look('ride-wait', 8);
    await go('off', async () => { const s = W.rideS; await until(() => s.dead, 9); await run(0.9); return [!!W.ride, W.held(), F(G.flight.vel.length())]; }); await look('riding', 4);
    await go('there', async () => { const t = await until(() => !W.ride, 20); await run(0.4); return [t, F(G.flight.pos.distanceTo(W.tips[1])), prompts(), W.goal()]; }); await look('arrive', 8);
    await go('ray', async () => { W.light(1); await run(9); const p = W.ray.pos; aim(p); return F(p.distanceTo(G.flight.pos)); }); await go('flash', async () => { W.pass.flash = 0; await run(0.04); }); await look('ray', 2);
  }
  if (part === 'convoy') {
    await go('dark', async () => { await wild('storm', 95e3); lit(3); const c = W.shape.cavern, L = W.lost.tip, d = W.tips[2].clone().sub(L).normalize(); G.flight.place(L.clone().addScaledVector(d, 4600), L.clone()); G.flight.throttle = 0; G.flight.vel.set(0, 0, 0); G.chase.quat.copy(G.flight.quat); await run(3); W.lost.next = 0; await run(0.05); return [W.goal(), W.sights().map((s) => s.label)]; }); await look('voice', 2);
    await go('close', async () => { G.flight.pos.lerp(W.lost.tip, 0.62); await run(0.6); W.lost.next = 0; await run(0.05); return [F(W.lost.far), W.lost.state]; }); await look('voice-near', 2);
    await go('meet', async () => { G.flight.pos.lerp(W.lost.tip, 0.4); await run(0.5); return [W.lost.state, G.talk.isOpen]; }); await look('talk', 6);
    await go('answers', async () => { for (let i = 0; i < 6 && G.talk.isOpen; i++) { await tap(i < 2 ? 'Digit1' : 'Digit1'); await run(0.2); } W.w.held = 1; await run(0.3); return [G.talk.isOpen, prompts()]; }); await go('mast', async () => { await tap('KeyL'); await run(2.8); return [W.lost.state, toasts()]; }); await look('awake', 6);
    await go('raid', async () => { await run(4.5); return [W.lost.left, G.foes?.filter((f) => f.hostile).map((f) => [f.name, F(f.pos.distanceTo(G.flight.pos), 0)]), F(G.flight.vel.length())]; }); await look('raid', 6);
    await go('hide', async () => { const c = W.shape.cavern; let best = null; for (let a = 0; a < 6.3 && !best; a += 0.3) { const q = { x: c.x + Math.cos(a) * 9.5, y: c.y + 2, z: c.z + Math.sin(a) * 9.5 }; if (W.shape.depth(q) > 1.2) best = q; } if (!best) return 'no thick cloud'; G.flight.pos.copy(W.w.out(best)); await run(4); return [toasts(), W.lost.left, WC.foes.length]; });
  }
  if (part === 'eye') {
    await go('open', async () => { await wild('storm', 95e3); lit(3); W.lost.set('safe'); WC.doneHere('safe'); WC.doneHere('thing'); const p = W.shape.path(23.6), a = W.shape.door.a; stand([p.x, 1, p.z], [a.x, a.y, a.z]); W.light(3); await run(4); return [W.goal(), W.sights().map((s) => s.label)]; }); await look('door', 8);
    await go('through', async () => { G.input.fake('KeyW', true); const e = W.shape.door.b; for (let t = 0; t < 40 && W.r > 13.5; t += 0.1) { aim(W.w.out({ x: e.x * 0.8, y: e.y, z: e.z * 0.8 })); await run(0.1); } return F(W.r); }); await look('tunnel', 8);
    await go('in', async () => { const e = W.shape.door.b; for (let t = 0; t < 40 && W.r > 8.4; t += 0.1) { aim(W.w.out({ x: 0, y: 1.6, z: 0 })); await run(0.1); } G.input.fake('KeyW', false); await run(1.5); return [F(W.r), F(W.me.y), W.eye.state, W.goal(), W.cloud.flashes.map((f) => [F(f.a.x), F(f.a.y), F(f.a.z), F(f.reach), F(f.r)]), W.w.drops.rags, F(W.w.thick), F(W.d), [W.me.x, W.me.y, W.me.z].map((v) => F(v)), F(W.shape.take(W.shape.s, W.me)), F(W.shape.depth(W.me)), [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => F(W.shape.depth({ x: Math.cos(k * 0.7) * 7.3, y: 1.5, z: Math.sin(k * 0.7) * 7.3 })))]; }); await look('eye', 8);
    await go('fight', async () => { G.flight.throttle = 0; G.flight.pos.lerp(W.eye.at, 0.45); aim(W.eye.foes[0].pos); await run(3.4); W.w.held = 3; return [W.w.strikes.length, F(G.combat.shield), prompts()]; }); await look('coils', 6);
    await go('zap', async () => { await tap('KeyL'); return [W.eye.foes.slice(0, 4).map((f) => F(f.open)), toasts()]; }); await look('zap', 1);
  }
  if (part === 'heart' || part === 'end') {
    await go('heart', async () => { await wild('storm', 95e3); lit(4); W.shape.ajar = 1; W.cloud.door(); W.lost.set('safe'); WC.doneHere('safe'); WC.doneHere('thing'); G.deals.cheats.god = true; const p = W.shape.path(5); stand([p.x, 3, p.z], [0, 1.6, 0]); await run(1.5); for (let i = 0; i < 4; i++) { W.eye.zap(W.eye.foes[i]); W.eye.struck(W.eye.foes[i].id, 999, true); if (i === 3) break; } await run(0.3); return [W.eye.state, W.goal()]; }); if (part === 'heart') await look('bare', 2);
  }
  if (part === 'heart') {
    await go('arcs', async () => { const p = W.shape.path(5); W.eye.sweep = 6; await run(1.2); stand([p.x, 3.4, p.z], [0, 1.4, 0]); await run(0.2); return [W.eye.foes.filter((f) => f.hull > 0).map((f) => f.name)]; }); await look('arcs', 3);
    await go('big', async () => { W.eye.zap(W.eye.heart); W.eye.struck('wild:storm-heart', 700, true); await run(3.5); const p = W.shape.path(5); return [W.eye.rayT, F(W.ray.pos.distanceTo(G.flight.pos))]; }); await look('guard', 3);
    await go('took', async () => { await run(0.62); }); await look('took', 2); await go('later', async () => { await run(2.2); aim(W.ray.pos); }); await look('after', 6);
  }
  if (part === 'end') {
    await go('pull', async () => { W.eye.rayT = 20; W.eye.zap(W.eye.heart); W.eye.struck('wild:storm-heart', 9999, true); await run(3.6); return [W.eye.state, W.goal()]; }); await look('pull', 4);
    await go('ready', async () => { await run(2); return [prompts(), W.goal(), W.w.held]; }); await look('ready', 4);
    await go('throw', async () => { await tap('KeyL'); await run(0.35); return [W.eye.state, W.held()]; }); await look('throw', 2); await go('bang', () => run(0.75)); await look('bang', 2); await go('bang2', () => run(1.4)); await look('bang2', 3);
    await go('won', async () => { await run(12); return [W.tame, WC.has('gear'), W.goal(), toasts()]; }); await look('won', 10);
    await go('ray', async () => { const p = W.shape.path(7); stand([p.x, 3.6, p.z], [0, 3, 0]); aim(W.ray.pos); await run(0.2); aim(W.ray.pos); }); await look('calm', 10); await go('out', async () => { await run(20); const p = W.shape.path(74); stand([p.x, 7, p.z], [0, 4, 0]); }); await look('calm-out', 10);
  }
  if (part === 'nan') {
    const spots = [['far', () => stand([150, 40, 60], [0, 0, 0])], ['canyon', () => { const p = W.shape.rods[0], q = W.shape.rods[1]; stand([p.x + 0.8, p.y, p.z], [q.x, q.y + 1, q.z]); }], ['thick', () => { const c = W.shape.cavern; stand([c.x * 1.9, 2, c.z * 1.9], [0, 0, 0]); }], ['cavern', () => { const c = W.shape.cavern; stand([c.x + 4, c.y, c.z], [c.x, c.y, c.z]); }], ['eye', () => { lit(4); W.shape.ajar = 1; W.cloud.door(); W.lost.set('safe'); W.w.held = 3; stand([4, 2.5, 1], [0, 1.6, 0]); W.eye.begin(); }]];
    const { nan: n0 } = {}; void n0; const strict = await import('./strict.mjs');
    await go('go', () => wild('storm', 120e3)); for (const [name, f] of spots) { await go(name, f); const n = await page.evaluate(async () => { await run(2.5); W.w.hit(G.flight.pos.clone().add(new V(200, 900, -800)), G.flight.pos.clone().add(new V(-300, -500, -900))); W.w.flash(G.flight.pos, G.flight.pos, 8, 3); await settle(3); }).then(() => page.evaluate(strict.count)); ok(`${name}: ${n}`, n === 'none'); await shot(`nan-${name}`); }
  }
  if (part === 'first') {
    const strict = await import('./strict.mjs'); await go('go', () => wild('storm', 200e3)); for (const n of [1, 2, 6]) { await go('draw', (k) => settle(k), n); await go('bad', strict.count); await go('state', () => ({ fade: G.fade, fov: G.world.camera.fov, sun: W.w.sun, shine: W.w.shine.toArray(), fl: W.cloud.flashes.map((f) => [f.a.x, f.b.x, f.reach, f.r]), d: W.d, r: W.r, me: W.me, glow: W.shade.glow.toArray(), s: W.shade.sun, eye: W.cloud.eye.toArray(), tan: W.cloud.tan.toArray(), exp: G.world.pipe.exposure })); await shot(`first-${n}`); }
    await go('hide', async () => { W.cloud.seen = false; await settle(4); }); await go('bad', strict.count); await shot('first-hid');
  }
  if (part === 'dbg') {
    await go('open', async () => { await wild('storm', 95e3); lit(4); W.lost.set('safe'); W.shape.ajar = 1; W.cloud.door(); const p = W.shape.path(7.3); stand([p.x, 1.6, p.z], [0, 1.6, 0]); await run(1.5); const o = []; for (let k = 1; k >= 0; k -= 0.1) o.push(F(W.shape.depth({ x: p.x * k, y: 1.6, z: p.z * k }))); return { o, murk: W.shape.murkAt({ x: p.x, y: 1.6, z: p.z }), fl: W.cloud.flashes.map((f) => [F(f.a.x), F(f.a.y), F(f.a.z), F(f.reach), F(f.r)]), rags: W.w.drops.rags, eye: W.eye.state }; }); await look('d1', 6);
    await go('nolamp', async () => { W.cloud.flashes[0].r = W.cloud.flashes[0].g = W.cloud.flashes[0].bl = 0; W.w.lamp0 = () => {}; }); await look('d2', 6);
    await go('nocalm', async () => { Object.defineProperty(W.cloud, 'calm', { get: () => 0, set() {} }); }); await look('d3', 6); await go('nolamps', async () => { W.w.lamps.group.visible = false; W.w.drops.group.visible = false; }); await look('d4', 6);
  }
  if (part === 'cost') {
    await go('go', () => wild('storm', 120e3)); for (const [x, y, z] of [[90, 20, 30], [20, 1, 10], [5, 2, 2]]) await go(`at ${x}`, async (p) => { stand(p, [0, 1.6, 0]); if (p[0] < 9) { lit(4); W.eye.begin(); } await run(1); const t0 = performance.now(), d = G.world.draw; G.world.draw = () => {}; let own = 0; const u = W.update.bind(W); W.update = (dt, c) => { const t = performance.now(); u(dt, c); own += performance.now() - t; }; for (let i = 0; i < 300; i++) G.step(1 / 60); W.update = u; delete W.update; G.world.draw = d; await settle(2); const R = G.world.renderer.info; return { own: F(own / 300, 3), all: F((performance.now() - t0) / 300, 2), calls: R.render.calls, tris: R.render.triangles }; }, [x, y, z]);
  }
  if (part === 'nan') {
    const spots = [['far', () => stand([150, 40, 60], [0, 0, 0])], ['canyon', () => { const p = W.shape.rods[0], q = W.shape.rods[1]; stand([p.x + 0.8, p.y, p.z], [q.x, q.y + 1, q.z]); }], ['thick', () => { const c = W.shape.cavern; stand([c.x * 1.9, 2, c.z * 1.9], [0, 0, 0]); }], ['cavern', () => { const c = W.shape.cavern; stand([c.x + 4, c.y, c.z], [c.x, c.y, c.z]); }], ['eye', () => { lit(4); W.shape.ajar = 1; W.cloud.door(); W.lost.set('safe'); W.w.held = 3; stand([4, 2.5, 1], [0, 1.6, 0]); W.eye.begin(); }]];
    const strict = await import('./strict.mjs');
    await go('go', () => wild('storm', 120e3)); for (const [name, f] of spots) { await go(name, f); await page.evaluate(async () => { await run(2.5); W.w.hit(G.flight.pos.clone().add(new V(200, 900, -800)), G.flight.pos.clone().add(new V(-300, -500, -900))); W.w.flash(G.flight.pos, G.flight.pos, 8, 3); await settle(3); }); const n = await page.evaluate(strict.count); ok(`${name}: ${n}`, n === 'none'); await shot(`nan-${name}`); }
  }
  if (part === 'first') {
    const strict = await import('./strict.mjs'); await go('go', () => wild('storm', 200e3)); for (const n of [1, 2, 6]) { await go('draw', (k) => settle(k), n); await go('bad', strict.count); await go('state', () => ({ fade: G.fade, fov: G.world.camera.fov, sun: W.w.sun, shine: W.w.shine.toArray(), fl: W.cloud.flashes.map((f) => [f.a.x, f.b.x, f.reach, f.r]), d: W.d, r: W.r, me: W.me, glow: W.shade.glow.toArray(), s: W.shade.sun, eye: W.cloud.eye.toArray(), tan: W.cloud.tan.toArray(), exp: G.world.pipe.exposure })); await shot(`first-${n}`); }
    await go('hide', async () => { W.cloud.seen = false; await settle(4); }); await go('bad', strict.count); await shot('first-hid');
  }
  if (part === 'dbg') {
    await go('open', async () => { await wild('storm', 95e3); lit(4); W.lost.set('safe'); W.shape.ajar = 1; W.cloud.door(); const p = W.shape.path(7.3); stand([p.x, 1.6, p.z], [0, 1.6, 0]); await run(1.5); const o = []; for (let k = 1; k >= 0; k -= 0.1) o.push(F(W.shape.depth({ x: p.x * k, y: 1.6, z: p.z * k }))); return { o, murk: W.shape.murkAt({ x: p.x, y: 1.6, z: p.z }), fl: W.cloud.flashes.map((f) => [F(f.a.x), F(f.a.y), F(f.a.z), F(f.reach), F(f.r)]), rags: W.w.drops.rags, eye: W.eye.state }; }); await look('d1', 6);
    await go('nolamp', async () => { W.cloud.flashes[0].r = W.cloud.flashes[0].g = W.cloud.flashes[0].bl = 0; W.w.lamp0 = () => {}; }); await look('d2', 6);
    await go('nocalm', async () => { Object.defineProperty(W.cloud, 'calm', { get: () => 0, set() {} }); }); await look('d3', 6); await go('nolamps', async () => { W.w.lamps.group.visible = false; W.w.drops.group.visible = false; }); await look('d4', 6);
  }
  if (part === 'cost') {
    await go('go', () => wild('storm', 120e3)); for (const at of [[90, 20, 30], [20, 1, 10], [5, 2, 2]]) await go(`at ${at[0]}`, async (p) => { stand(p, [0, 1.6, 0]); if (p[0] < 9) { lit(4); W.eye.begin(); } await run(1); const t0 = performance.now(), d = G.world.draw; G.world.draw = () => {}; let own = 0; const u = W.update.bind(W); W.update = (dt, c) => { const t = performance.now(); u(dt, c); own += performance.now() - t; }; for (let i = 0; i < 300; i++) G.step(1 / 60); const all = performance.now() - t0; delete W.update; G.world.draw = d; await settle(2); const R = G.world.renderer.info.render, on = [R.calls, R.triangles]; W.cloud.seen = false; W.group.visible = W.eye.body.visible = false; W.lost.fleet.seen = false; await settle(1); return { own: F(own / 300, 3), all: F(all / 300, 2), on, off: [R.calls, R.triangles] }; }, at);
  }
  if (part === 'gear') {
    await go('gear', async () => { G.deals.cheats.god = true; const f = G.flight, d = new V(0, 0, -1).applyQuaternion(f.quat), s = new V(1, 0, 0).applyQuaternion(f.quat); f.pos.addScaledVector(f.pos.clone().sub(G.world.nearest.pos).normalize(), 3e5); f.throttle = 0; f.vel.set(0, 0, 0); G.wild.done('storm', 'gear'); G.wild.done('storm', 'over'); await run(0.5); const none = (G.wild.rack.fetch('storm'), await new Promise((q) => setTimeout(q, 4000)), await run(1), G.wild.rack.use('storm')); const L = G.locals.traffic.raise({ faction: 100, classes: ['gunship', 'interceptor', 'interceptor', 'interceptor', 'interceptor'], at: f.pos.clone().addScaledVector(d, 1500), from: 'here', against: 'player' }); await run(0.6); const was = L.map((q) => F(q.hull + q.shield, 0)); G.wild.rack.recharge(); const r = G.wild.rack.use('storm'); await run(0.24); window.LL = L; return { none, r, was, now: L.map((q) => F(q.hull + q.shield, 0)) }; }); await look('gear', 1);
    await go('second', async () => { await run(0.45); return LL.map((q) => F(q.hull + q.shield, 0)); }); await look('gear2', 1); await go('end', async () => { await run(3); return [LL.map((q) => F(q.hull + q.shield, 0)), G.wild.rack.works.length]; });
  }
  if (['play', 'runs', 'voice'].includes(part)) {
    /** Flies it with the stick, the throttle and the keys, going by nothing but the marks on the screen. */
    await page.evaluate(() => { window.pilot = async (secs, stop, seen) => {
      const g = G, i = g.input, f = g.flight, log = [], q = new V(), t0 = g.time; let last = '', keys = {}, tap = null, minS = 999, dead = 0; const key = (c, on) => { if (!!keys[c] !== on) { i.fake(c, on); keys[c] = on; } }, draw = g.world.draw; g.world.draw = () => {};
      const turn = (p) => { q.copy(p).sub(f.pos).applyQuaternion(f.quat.clone().invert()); const L = Math.max(q.length(), 1), yaw = Math.atan2(q.x, -q.z), up = Math.asin(Math.max(-1, Math.min(1, q.y / L))); const c = (v) => Math.max(-1, Math.min(1, v * 2.6)), z = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.67); i.stick.x = z(c(yaw)); i.stick.y = z(c(-(Math.abs(yaw) > 1.6 ? up * 0.3 : up))); return Math.hypot(yaw, up); };
      for (let n = 0; n < secs * 30 && !stop?.(); n++) {
        const t = g.time - t0; if (tap) { i.fake(tap, false); tap = null; } if (g.mode === 'dead') { dead++; log.push([F(t, 0), 'DEAD']); break; }
        if (g.talk.isOpen) { const k = document.querySelectorAll('.talk li').length; if (n % 30 === 0) { tap = `Digit${k || 1}`; i.fake(tap, true); } g.step(1 / 30); continue; }
        const S = W.sights(), line = S.find((s) => s.key === 'storm-line'), rest = S.find((s) => s.key !== 'storm-line'), foes = WC.foes.filter((o) => o.pos.distanceTo(f.pos) < 9000 && !o.id.includes('ball')), a = W.act(), eye = W.eye.state, held = W.w.held, best = W.w.best, open = foes.find((o) => o.open > 0), raid = W.lost.state === 'lit' && foes.length > 0;
        let goal = rest?.pos, off = 9, slow = false; if (raid) goal = foes.sort((x, y) => x.pos.distanceTo(f.pos) - y.pos.distanceTo(f.pos))[0].pos; if (eye === 'coils' || eye === 'heart') goal = open ? open.pos : held ? rest?.pos ?? foes[0]?.pos : null;
        if (line && !open && !raid && (held < 2 || best.kind === 'ride' || best.kind === 'aimed') && !(eye !== 'asleep' && eye !== 'dead' && held > 1)) goal = line.pos; if (best?.kind === 'ride' && !best.dead) { const d = best.b.clone().sub(best.a).normalize(), k = f.pos.clone().sub(best.a).dot(d), on = best.a.clone().addScaledVector(d, Math.min(Math.max(k, Math.min(1400, best.a.distanceTo(best.b) * 0.3)), best.a.distanceTo(best.b) * 0.45)), far = on.distanceTo(f.pos); goal = far > 260 ? on.addScaledVector(d, 400) : f.pos.clone().addScaledVector(d, 3000); slow = far < 260; }
        if (goal) off = turn(goal); else { i.stick.x = i.stick.y = 0; } const d = goal ? goal.distanceTo(f.pos) : 0, near = open && d < 1500; key('KeyW', !slow && !near && off < 0.9); key('KeyS', slow || (near && d < 1100) || off > 1.4); key('ShiftLeft', d > 9000 && off < 0.2 && !best && !slow);
        key('Mouse0', (!!open || raid) && off < 0.22 && d < 3000); if (a && /Throw|run/.test(a.label) && (W.tame ? !W.run : true) && !(open && W.eye.aim === open && held < 2) && n % 24 === 0 && (eye === 'asleep' || eye === 'dead' || eye === 'pull' || off < 0.7)) { tap = 'KeyL'; i.fake('KeyL', true); }
        g.step(1 / 30); if (n % 20 === 0) await new Promise((r) => setTimeout(r, 1)); minS = Math.min(minS, g.combat.shield); const k = seen?.() ?? ''; const now = [W.lit.map(Number).join(''), W.lost.state, W.eye.state, W.eye.coilsLeft, k].join(' '); if (now !== last) { last = now; log.push([F(t, 0), now, `r${F(W.r, 1)}`, `held ${held}`, `shield ${F(g.combat.shield, 0)}`, `hull ${F(g.deals.fitout.hull)}`]); }
      }
      for (const c of Object.keys(keys)) i.fake(c, false); i.stick.x = i.stick.y = 0; g.world.draw = draw; return { log, took: F(g.time - t0, 0), least: F(minS, 0), goal: W.goal()?.step };
    }; });
  }
  if (part === 'voice') { await go('go', async () => { await wild('storm', 95e3); lit(2); const p = W.shape.path(31.5), t = W.shape.rods[2]; stand([p.x, 1, p.z], [t.x, t.y, t.z]); W.w.held = 2; const o = W.singed.bind(W); window.miss = []; W.singed = (s, far, at) => { if (s.kind === 'ride') { const L = s.a.distanceTo(s.b); miss.push([F(far, 0), F(L, 0), F(G.flight.pos.clone().sub(s.a).dot(s.b.clone().sub(s.a)) / L, 0), F(G.flight.vel.length(), 0)]); } o(s, far, at); }; const o2 = W.caught.bind(W); W.caught = (s) => { miss.push(['caught', s.kind]); o2(s); }; }); const r = await page.evaluate(() => pilot(90, () => W.lost.state !== 'dark')); console.log(JSON.stringify(r), JSON.stringify(await page.evaluate(() => miss))); }
  if (part === 'play') {
    await go('arrive', () => wild('storm')); page.on('console', (m) => { if (/error/i.test(m.type())) console.log(m.text().slice(0, 300)); });
    for (let i = 0; i < 9; i++) { const r = await page.evaluate(() => pilot(100, () => W.tame)); for (const l of r.log) console.log('   ', JSON.stringify(l)); console.log('   ', r.took, 's least shield', r.least, '|', r.goal); if (await page.evaluate(() => W.tame || G.mode === 'dead')) break; }
    await go('after', async () => { await run(20); return [WC.has('gear'), WC.has('over'), toasts(), G.save.purse.credits, W.goal(), F(G.flight.pos.distanceTo(W.eye.at))]; });
  }
  if (part === 'runs') {
    await go('calm', async () => { await wild('storm', 95e3); for (let i = 0; i < 4; i++) WC.doneHere(`rod${i}`); for (const w of ['safe', 'thing', 'calm']) WC.doneHere(w); WC.done('gear'); WC.done('over'); WC.done('caught'); W.restore(); await run(1); const p = W.shape.path(51); stand([p.x, 1.5, p.z], [W.shape.rods[0].x, 1.6, W.shape.rods[0].z]); return W.goal(); });
    const r = await page.evaluate(() => pilot(200, () => WC.best('run') !== null)); console.log(JSON.stringify(r)); await go('best', () => [WC.best('run'), toasts(), W.act()?.label]);
    await go('thrown', async () => { W.eye.state = 'coils'; W.tame = false; const p = W.shape.path(5); stand([p.x, 3, p.z], [0, 1.6, 0]); await run(0.2); G.combat.shield = 0; G.deals.fitout.hull = 0.1; W.hurt(40, W.eye.at); await run(0.3); return [F(W.r), F(G.combat.shield), F(G.deals.fitout.hull), G.mode]; });
    await go('leave', async () => { const s0 = G.world.scene.children.length, f0 = G.world.fx.children.length, m = G.world.renderer.info.memory, a = [m.geometries, m.textures]; const at = G.wild.where('storm'); G.flight.pos.addScaledVector(new V(1, 0, 0), 9e5); await run(1); return { live: G.wild.live.length, scene: [s0, G.world.scene.children.length], fx: [f0, G.world.fx.children.length], was: a, now: [m.geometries, m.textures] }; });
  }
  ok; done();
};
