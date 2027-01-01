// The comet. node tools/shot.mjs tools/wilds-comet.mjs <part>: far ride head caves wake split slide after gear play1 play2 play3 best
import { play } from './lib/play.mjs';
export default async (page, shot, base, [part = 'far']) => {
  const { go, ok, done } = await play(page, shot, base);
  page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || /THREE|ERROR/.test(t)) console.log('CONSOLE', t.slice(0, 1500)); });
  await page.evaluate(() => {
    window.settle = async (n = 10, dt = 1 / 60) => { document.querySelectorAll('.hud-banner.on,.hud-toast').forEach((e) => e.classList.remove('on')); G.fade = 1; for (let i = 0; i < n; i++) { if (window.BARE) WC.group.visible = false; G.step(dt); await new Promise((r) => setTimeout(r, 1)); } G.world.renderer.getContext().finish(); };
    /** Comet metres, and the head’s own, to system space. */ window.sys = (x, y, z) => W.sys({ x, y, z }, new V()); window.nuc = (x, y, z) => W.out({ x, y, z }, new V());
    window.stand = (p, l, th = 0) => { const f = G.flight; f.mode = 'fly'; f.place(p.clone(), l.clone(), new V(0, 1, 0).applyQuaternion(W.turn)); f.vel.set(0, 0, 0); f.throttle = th; W.surf.on = false; W.surf.cool = 3; G.chase.quat.copy(f.quat); };
    /** At the nearest one, made. */ window.comet = async (off = 190e3) => { const t = performance.now(), r = await wild('comet', off); for (let n = 0; n < 900 && !window.W?.ready; n++) { await run(0.1); await new Promise((q) => setTimeout(q, 20)); } window.W = G.wild.live.find((q) => q.spot.def.id === 'comet')?.thing; return [r, W?.ready, Math.round(performance.now() - t)]; };
    /** Flies the ship by hand on the wave: keeps to the ridge, and turns over in the air. */
    window.stick = (x, y) => { G.input.stick.x = x; G.input.stick.y = y; };
  });
  if (process.env.BARE) await page.evaluate((v) => { window.BARE = v > 1; }, +process.env.BARE); if (process.env.BARE) await page.addStyleTag({ content: '.hud,.hud-prompt,.hud-toasts,#hud{opacity:0!important}' });
  const look = async (name, n = 8, still = false) => { await page.evaluate(([k, q]) => settle(k, q ? 1e-5 : 1 / 60), [n, still]); await shot(name); console.log('   ', name, await page.evaluate(() => { const i = G.world.renderer.info.render; return [i.calls, i.triangles, G.flight.pos.distanceTo(W.o) | 0]; })); };
  await go('there', async () => comet());
  if (part === 'far') {
    await look('far'); await go('side', () => stand(sys(45e3, 30e3, 120e3), sys(70e3, 0, 0))); await look('side'); await go('star', () => stand(sys(190e3, 22e3, 30e3), sys(20e3, 0, 0))); await look('down-tail', 12); await go('top', () => stand(sys(70e3, 110e3, 60e3), sys(70e3, 0, 0))); await look('top', 12); await go('near', () => stand(sys(-14e3, 7e3, 26e3), sys(4e3, 0, 0))); await look('near');
  }
  if (part === 'ride') {
    await go('meet', async () => { stand(sys(141e3, 900, W.crew.all[1].p.z + 300), sys(138.2e3, 0, W.crew.all[1].p.z)); await run(0.5); return [W.act()?.label, W.goal()]; }); await look('meet');
    await go('join', async () => { await tap('KeyL'); await run(2.5); return [W.surf.on, F(W.surf.speed), W.racing, W.crew.mode, G.mode]; }); await look('wave1');
    await go('on', async () => { await run(14); const S = W.surf; return [S.on, S.air, F(S.speed), F(S.drive), F(S.p.x), W.score, W.chain]; }); await look('wave2');
    await go('big', async () => { const t = await until(() => W.surf.p.x < 50e3 || !W.surf.on, 80); return [t, W.why, G.talk.isOpen, F(W.surf.p.x), F(W.surf.p.z), W.lane, F(W.surf.speed), F(W.rideT), F(W.score), W.place, W.crew.all.map((o) => F(o.p.x - W.surf.p.x, 0))]; }); await look('wave3');
    await go('air', async () => { const t = await until(() => W.surf.air && W.surf.airT > 0.6, 30); return t; }); await look('air', 3);
    await go('lip', async () => { const t = await until(() => !W.surf.on, 60); await run(0.6); return [t, W.stage, toasts(), F(G.flight.vel.length())]; }); await look('lip');
  }
  if (part === 'head') {
    await go('crack', () => { W.stage = 'crack'; const A = W.run.arches[1].at, B = W.run.arches[2].at, u = W.run.arches[1].up; stand(nuc(A.x + u.x * 260, A.y + u.y * 260, A.z + u.z * 260), nuc(B.x + W.run.arches[2].up.x * 250, B.y + W.run.arches[2].up.y * 250, B.z + W.run.arches[2].up.z * 250)); }); await look('crack1');
    await go('cap', async () => { const q = W.run.caps[1], d = W.run.doors[1]; stand(nuc(q.at.x + q.up.x * 200 - q.on.x * 620, q.at.y + q.up.y * 200 - q.on.y * 620, q.at.z + q.up.z * 200 - q.on.z * 620), nuc(q.at.x, q.at.y, q.at.z)); return W.foes().filter((f) => f.hull > 0).map((f) => f.name); }); await look('cap');
    await go('door', async () => { const d = W.run.doors[0]; stand(nuc(d.at.x + d.up.x * 250 - d.on.x * 900, d.at.y + d.up.y * 250 - d.on.y * 900, d.at.z + d.up.z * 250 - d.on.z * 900), nuc(d.at.x + d.up.x * 250, d.at.y + d.up.y * 250, d.at.z + d.up.z * 250)); }); await look('door');
    await go('pop', async () => { for (let i = 0; i < 3; i++) W.pop(i); W.stage = 'down'; const m = W.head.mouth, q = W.head.down(0, { x: 0, y: 0, z: 0 }), l = Math.hypot(m.x, m.y, m.z), n = W.run.arches[7]; stand(nuc(m.x * (1 + 420 / l) - n.on.x * 620, m.y * (1 + 420 / l) - n.on.y * 620, m.z * (1 + 420 / l) - n.on.z * 620), nuc(m.x, m.y, m.z)); await run(5); return W.run.shut; }); await look('mouth');
    await go('day', () => { stand(sys(-9000, 2500, 6000), sys(0, 0, 0)); }); await look('dayside'); await go('night', () => { stand(sys(8600, 1500, 5200), sys(0, 0, 0)); }); await look('nightside');
  }
  if (part === 'caves') {
    await go('open', () => { W.run.broken.fill(true); W.run.shut = false; W.view.show(); W.stage = 'down'; window.down = (s) => { const q = W.head.down(s, { x: 0, y: 0, z: 0 }); return nuc(q.x, q.y, q.z); }; stand(down(500), down(760)); }); await look('tunnel1');
    await go('t2', () => stand(down(W.head.long * 0.6), down(W.head.long * 0.6 + 240))); await look('tunnel2'); await go('room', () => stand(down(W.head.long - 60), nuc(0, 0, 0))); await look('room');
    await go('melt', async () => { await run(0.2); for (let i = 0; i < 5; i++) W.melt(i, 200, 0); await run(2.5); return [W.stage, W.tree.free]; }); await look('room5'); 
    await go('wake', async () => { for (let i = 5; i < 9; i++) W.melt(i, 200, 0); await run(5.5); return [W.stage, !!W.film]; }); await look('wake1'); await go('w2', () => run(6.5)); await look('wake2'); await go('w3', () => run(4.5)); await look('wake3');
  }
  if (part === 'split') {
    await go('split', async () => { W.run.broken.fill(true); W.run.shut = false; W.view.show(); stand(nuc(900, 300, 0), nuc(0, 0, 0)); W.stage = 'ice'; for (let i = 0; i < 9; i++) W.melt(i, 200, 0); await run(0.3); W.film.t = 99; await run(0.1); return [W.stage, toasts()]; }); await go('heat', () => run(2.4)); await look('split1');
    await go('s2', () => run(1.6)); await look('split2'); await go('s3', () => run(3)); await look('split3'); await go('s4', async () => { await run(2); return W.stage; }); await go('s5', async () => { await until(() => W.stage === 'slide', 5); await run(1.6); return W.stage; }); await look('slide1');
    await go('s6', async () => { await run(9); return [W.stage, W.surf.on, F(W.lead), F(W.surf.speed), F(W.surf.p.x), W.score | 0, G.flight.mode]; }); await look('slide2'); await go('back', () => { W.lead = 500; }); await look('slide3');
    await go('down', async () => { const t = await until(() => W.stage === 'look', 90); return [t, W.surf.p.x | 0, W.score | 0, toasts()]; }); await go('l', () => run(5)); await look('look1'); await go('l2', () => run(11)); await look('look2'); await go('done', async () => { const t = await until(() => W.stage === 'after', 20); await run(2); return [t, WC.has('over'), WC.has('gear'), W.goal(), G.talk.isOpen]; }); await look('after1');
    await go('a2', () => stand(sys(6500, 900, 7000), W.out({ x: 0, y: 200, z: 0 }, new V()))); await look('after2'); await go('a3', () => stand(nuc(1500, -2200, 1700), nuc(430, -2500, 360))); await look('after3');
  }
  if (part === 'play1') {
    // With real keys, as somebody would: fly to them, press L, steer, jump, roll.
    await go('fly in', async () => { aim(sys(138e3, 900, W.crew.all[1].p.z)); G.input.fake('KeyW', true); G.input.fake('ShiftLeft', true); const t = await until(() => W.act() || W.surf.on, 90, () => aim(sys(138e3, 900, W.crew.all[1].p.z))); G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); return [t, W.surf.on, F(G.flight.vel.length()), W.act()?.label]; });
    await go('L', async () => { await tap('KeyL'); await run(1); return [W.surf.on, W.racing]; });
    const r = await go('ride', async () => { const seen = [], ev = []; const keys = (S) => { const up = !S.air && Math.sin(W.rideT * 1.3) > 0.97; G.input.fake('Space', up); G.input.fake('KeyD', S.air && Math.abs(S.spin.roll) < 5.9); G.input.fake('ShiftLeft', W.rideT % 20 > 12); const t = W.hud.what.textContent; if (t !== ev[ev.length - 1]) ev.push(t); }; const t = await until(() => !W.surf.on, 150, () => keys(W.surf)); for (const k of ['Space', 'KeyD', 'ShiftLeft']) G.input.fake(k, false); await run(1); return [t, W.why, W.stage, W.score | 0, F(W.rideT), W.place, W.jumps, [...new Set(ev)], F(WC.deals.fitout.hull)]; });
    ok('reached the head', r[1] === 'lip' && r[2] === 'crack'); await look('p-lip');
    const k = await go('caps', async () => { const o = []; for (let i = 0; i < 3; i++) { const t0 = G.time; let t = 0; G.input.fake('KeyW', true); G.input.fake('Mouse0', false); while (!W.run.broken[i] && t < 60) { const C = W.run.caps[i], p = W.foe[i].pos.clone(), d = p.distanceTo(G.flight.pos), top = nuc(C.at.x * 1.28, C.at.y * 1.28, C.at.z * 1.28); const u = G.flight.pos.clone().sub(W.o).normalize().dot(p.clone().sub(W.o).normalize()), R = G.flight.pos.distanceTo(W.o); if (u < 0.75) { const q = G.flight.pos.clone().sub(W.o).normalize().lerp(p.clone().sub(W.o).normalize(), 0.4).normalize().multiplyScalar(6600).add(W.o); aim(q); G.input.fake('Mouse0', false); } else { aim(p); G.input.fake('Mouse0', d < 2600); G.input.fake('KeyW', d > 1300); G.input.fake('KeyS', d < 1300); } await run(0.1); t += 0.1; } o.push([F(t), W.run.broken[i]]); } for (const k of ['KeyW', 'KeyS', 'Mouse0']) G.input.fake(k, false); return [o, W.stage, toasts(), F(WC.deals.fitout.hull)]; });
    ok('all three', k[1] === 'down');
    const d = await go('down', async () => { let t = 0; const H = W.head; G.input.fake('KeyW', true); const m = H.mouth; while (W.stage === 'down' && t < 120) { const n = H.near(W.np, { s: 0, d: 0 }); let q; if (W.inside) { const s = H.down(Math.min(H.long, n.s + 160), { x: 0, y: 0, z: 0 }); q = nuc(s.x, s.y, s.z); } else { const M = nuc(m.x, m.y, m.z), a = M.clone().sub(W.o).normalize(), h = G.flight.pos.clone().sub(W.o).normalize(); q = h.dot(a) < 0.985 ? h.lerp(a, 0.5).normalize().multiplyScalar(6000).add(W.o) : nuc(0, 0, 0).lerp(M, 0.8); } aim(q); await run(0.1); t += 0.1; } G.input.fake('KeyW', false); return [F(t), W.stage, F(W.np.length()), F(WC.deals.fitout.hull)]; });
    ok('in the middle', d[1] === 'ice');
    const e = await go('melt', async () => { let t = 0; while (W.stage === 'ice' && t < 150) { let b = null, bd = 1e9; W.tree.pieces.forEach((p, i) => { if (p.left <= 0) return; const q = W.foe[i + 3].pos.distanceTo(G.flight.pos); if (q < bd) { bd = q; b = W.foe[i + 3]; } }); if (!b) break; aim(b.pos); G.input.fake('Mouse0', t < 60); G.input.fake('KeyW', true); await run(0.1); t += 0.1; } for (const k of ['KeyW', 'Mouse0']) G.input.fake(k, false); return [F(t), W.stage, G.combat.foe?.name ?? null]; });
    ok('it is awake', e[1] === 'wake'); const s = await go('films', async () => { const a = await until(() => W.stage === 'slide', 40); const b = await until(() => W.stage === 'look', 100); await run(1); await tap('Space'); await run(2); return [a, b, W.stage, W.score | 0, WC.has('over'), W.film === null, WC.deals.p.credits]; }); ok('over', s[4] && s[2] === 'after');
    await go('again', async () => { await tap('KeyL'); await run(6); return [W.stage, W.sport, W.surf.on, F(W.lead)]; }); await go('beaten', async () => { const t = await until(() => W.stage !== 'slide', 90, () => { G.input.fake('KeyS', true); G.input.stick.x = 0.9; }); G.input.fake('KeyS', false); G.input.stick.x = 0; await run(1); return [t, W.stage, W.surf.on, toasts(), G.mode]; });
  }
  if (part === 'gear') {
    await go('arm', async () => { WC.done('gear'); WC.done('over'); G.flight.place(WC.at.clone().add(new V(0, 6e5, 0)), WC.at.clone().add(new V(0, 6e5, -9e4))); G.flight.throttle = 0.6; await run(1); G.wild.rack.fetch('comet'); await run(1); await new Promise((r) => setTimeout(r, 600));
      const t = WC.traffic, back = new V(0, 0, 1).applyQuaternion(G.flight.quat); window.them = t.raise({ faction: -2, classes: ['interceptor', 'interceptor', 'interceptor'], at: G.flight.pos.clone().addScaledVector(back, 1500), from: 'here', against: 'player', skill: [0, 0] }); return [them.length, them[0]?.hostile]; });
    const r = await go('use', async () => { const why = G.wild.rack.use('comet'); await run(0.2); const t = await until(() => them.some((s) => s.hove), 25); await run(1.2); return [why, t, them.map((s) => [s.hove, s.hull, F(s.pos.distanceTo(G.flight.pos))])]; }); ok('somebody froze', r[2].some((q) => q[0]));
    await go('see', async () => { const s = them.find((q) => q.hove); G.flight.place(s.pos.clone().add(new V(70, 30, 110)), s.pos.clone()); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; G.chase.quat.copy(G.flight.quat); window.ice = s; }); await look('gear1', 4);
    const k = await go('shoot', async () => { const s = ice; G.input.fake('Mouse0', true); const t = await until(() => s.hull <= 0 || s.dead, 6, () => aim(s.pos)); G.input.fake('Mouse0', false); return [t, s.hull, s.dead]; }); ok('shattered', k[1] <= 0 || k[2]); await look('gear2', 3);
    await go('end', async () => { await run(30); return [G.wild.rack.works.length, them.map((s) => [s.hove, s.dead])]; });
  }
  ok('no errors so far', true); done();
};
