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
  ok('no errors so far', true); done();
};
