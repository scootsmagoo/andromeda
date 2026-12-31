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
  /** `n` frames; with `still`, all of the same moment. */ const look = async (name, n, still) => { await page.evaluate(([k, q]) => settle(Math.min(k, 6), q ? 1e-5 : 1 / 60), [n, !!still || n < 4]); await shot(name); };
  page.on('console', (m) => { if (m.text().startsWith('ready')) console.log(m.text()); });
  /** Real frames, drawn now and then, at sixty a second. */
  await page.evaluate(() => { window.go60 = async (secs, each) => { await run(secs, 1 / 30, each); }; const w0 = window.wild; window.wild = async (...a) => { const t = performance.now(), r = await w0(...a); let n = 0; for (; n < 900 && !window.W?.ready; n++) { await run(0.1); await new Promise((q) => setTimeout(q, 30)); } console.log('ready', W.ready, 'after', Math.round(performance.now() - t), 'ms, more steps', n); if (a[1] !== undefined) await w0(...a); return r; }; window.lit = (k) => { for (let i = 0; i < k; i++) if (!W.lit[i]) W.wake(i); }; window.S3 = (p, d = 1) => W.w.out({ x: p.x * d, y: p.y, z: p.z * d }); });
  if (part === 'far') {
    await go('go', () => wild('storm', 200e3)); await look('far200');
    await go('side', () => { stand([120, 25, 60], [0, 5, 0]); return [W.shape.form, W.shape.hand]; }); await look('far-side');
    await go('top', () => stand([60, 95, 80], [0, 0, 0])); await look('far-top');
    await go('close', () => { const p = W.shape.path(76); stand([p.x, 7, p.z], [0, 4, 0]); }); await look('near');
    await go('canyon', () => { const p = W.shape.rods[0], q = W.shape.rods[1]; stand([p.x, p.y, p.z], [q.x, q.y + 1, q.z]); }); await look('canyon');
    await go('eye', () => { stand([7, 2, 0], [-10, 7, 3]); }); await look('eye');
    await go('cavern', () => { const c = W.shape.cavern; stand([c.x + 4, c.y, c.z], [c.x, c.y, c.z]); }); await look('cavern');
  }
  if (part === 'bolts') {
    await go('near', async () => { await wild('storm', 95e3); const p = W.shape.path(74); stand([p.x, 7, p.z], [0, 4, 0]); await run(3); W.w.ambient = () => {}; const a = W.w.out({ x: p.x * 0.5 + 6, y: 9, z: p.z * 0.5 + 3 }), b = W.w.out({ x: p.x * 0.5 - 3, y: -4, z: p.z * 0.5 - 2 }); W.w.hit(a, b, { width: 30, power: 7 }); await run(0.1); }); await look('bolt-far', 2);
    await go('in', async () => { const p = W.shape.path(56), q = W.shape.path(46); stand([p.x, 1.4, p.z], [q.x, 1.2, q.z]); G.flight.throttle = 0.5; await run(3.6); W.free = 0; await run(2.2); return { strikes: W.w.strikes.length, goal: W.goal(), toasts: toasts() }; }); await look('line', 8);
    await go('fly', async () => { const s = W.w.strikes[0]; if (!s) return 'none'; for (let t = 0; t < 6 && !s.dead; t += 1 / 30) { const on = new V(); const d = s.b.clone().sub(s.a), k = Math.max(0, Math.min(1, G.flight.pos.clone().sub(s.a).dot(d) / d.lengthSq())); on.copy(s.a).addScaledVector(d, Math.min(1, k + 0.12)); aim(on); G.step(1 / 30); } return { held: W.w.held, toasts: toasts() }; }); await look('strike', 2); await go('held', () => run(1)); await look('held', 8);
  }
  if (part === 'rods') {
    await go('rod', async () => { await wild('storm', 95e3); const r = W.shape.rods[0], p = W.shape.path(50.5); stand([p.x, r.y, p.z], [r.x, r.y + 0.2, r.z]); await run(2); W.w.held = 2; return [prompts(), W.goal()]; }); await look('buoy', 8);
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
    await go('in', async () => { const e = W.shape.door.b; for (let t = 0; t < 40 && W.r > 8.4; t += 0.1) { aim(W.w.out({ x: 0, y: 1.6, z: 0 })); await run(0.1); } G.input.fake('KeyW', false); await run(1.5); return [F(W.r), W.eye.state, W.goal()]; }); await look('eye', 8);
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
  if (part === 'gear') {
    await go('gear', async () => { G.deals.cheats.god = true; const f = G.flight, d = new V(0, 0, -1).applyQuaternion(f.quat), s = new V(1, 0, 0).applyQuaternion(f.quat); f.pos.addScaledVector(f.pos.clone().sub(G.world.nearest.pos).normalize(), 3e5); f.throttle = 0; f.vel.set(0, 0, 0); G.wild.done('storm', 'gear'); G.wild.done('storm', 'over'); await run(0.5); const none = (G.wild.rack.fetch('storm'), await run(1), G.wild.rack.use('storm')); const L = G.locals.traffic.raise({ faction: 100, classes: ['gunship', 'interceptor', 'interceptor', 'interceptor', 'interceptor'], at: f.pos.clone().addScaledVector(d, 1500), from: 'here', against: 'player' }); await run(0.6); const was = L.map((q) => F(q.hull + q.shield, 0)); G.wild.rack.recharge(); const r = G.wild.rack.use('storm'); await run(0.24); window.LL = L; return { none, r, was, now: L.map((q) => F(q.hull + q.shield, 0)) }; }); await look('gear', 1);
    await go('second', async () => { await run(0.45); return LL.map((q) => F(q.hull + q.shield, 0)); }); await look('gear2', 1); await go('end', async () => { await run(3); return [LL.map((q) => F(q.hull + q.shield, 0)), G.wild.rack.works.length]; });
  }
  ok; done();
};
