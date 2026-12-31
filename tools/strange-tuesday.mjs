// The Same Tuesday, by its keys. `node tools/shot.mjs tools/strange-tuesday.mjs <part>`: out, in, rooms, bang, loop, last
import { play } from './lib/play.mjs';
import { strange } from './strange.mjs';
export default async (page, shot, base, args) => {
  const kit = await play(page, shot, base), { go, look, ok, done } = kit, on = (p) => args.includes(p);
  page.on('console', (m) => { if (/THREE|shader|ERROR/i.test(m.text()) && !/GPU stall/.test(m.text())) console.log('console', m.text().slice(0, 900)); });
  const s = await strange(kit, 'tuesday');
  await go('helpers', async () => {
    const P = await import('/src/game/strange/tuesday/plan.ts');
    Object.assign(window, { PL: P,
      /** Stand at a flat place in a room, looking at another one. */
      stay: (r, u, z, u2, z2, y = 0, y2 = 1.4) => { const p = P.toRound(P.roomS(r) + u, y, z, new V()), q = P.toRound(P.roomS(r) + u2, y2, z2, new V()), up = R().up(p, new V()), eye = p.clone().addScaledVector(up, 1.7), d = q.clone().sub(eye).normalize(); const W = G.walker; W.pos.copy(p); W.vel.set(0, 0, 0); const h = d.dot(up); W.fwd.copy(d).addScaledVector(up, -h).normalize(); W.face.copy(W.fwd); W.pitch = Math.asin(h); },
      /** From the ship: so far off, turned so far round it. */
      off: (far, yaw = 0, up = 0.1) => { const o = N().outside, f = G.flight, d = new V(Math.sin(yaw), 1, 0).normalize().applyQuaternion(o.quat); d.y += up; d.normalize(); f.place(o.at.clone().addScaledVector(d, far), o.at); f.vel.set(0, 0, 0); f.throttle = 0; },
      at: async (tau) => { const o = N().outside; o.t = (66 / (2 * Math.PI)) * Math.acos(1 - (2 * tau) / 41); await run(0.05); return +o.tau.toFixed(1); },
      hear: () => document.querySelector('.hud-bark')?.textContent, goal: () => document.querySelector('.hud-goal')?.textContent,
      say: async (t) => { for (let i = 0; i < 9; i++) { const b = [...document.querySelectorAll('.talk li button')][i]; if (b?.textContent.includes(t)) { await tap(`Digit${i + 1}`); return document.querySelector('.talk-line').textContent; } } return `NO "${t}" in ${[...document.querySelectorAll('.talk li button span')].map((e) => e.textContent).join(' | ')}`; },
      /** Walks up to somebody and presses E. */
      meet: async (w) => { for (let i = 0; i < 60; i++) { const q = R().at[w]; const g = P.roomS('dock'); void g; const p = P.toRound(q.x + q.fs * 1.4, q.y, q.z + q.fz * 1.4, new V()); W2(p, q); await run(0.1); if (G.strange.act?.key === `who-${w}`) break; } await tap('KeyE'); return document.querySelector('.talk-line')?.textContent; },
      W2: (p, q) => { const W = G.walker; W.pos.copy(p); W.vel.set(0, 0, 0); const t = P.toRound(q.x, q.y + 1, q.z, new V()).sub(p), up = R().up(p, new V()); t.addScaledVector(up, -t.dot(up)).normalize(); W.fwd.copy(t); W.pitch = -0.1; },
      till: async (T) => { let n = 0; while (R().day.T < T && n++ < 4000) await run(0.1); return +R().day.T.toFixed(1); },
      info: () => { const i = G.world.renderer.info; return { calls: i.render.calls, tris: i.render.triangles, geo: i.memory.geometries, tex: i.memory.textures }; } });
  });
  if (on('out')) {
    for (const [n, far, yaw, tau] of [['a7km', 7000, 0, 5], ['a2km', 2000, 0.35, 8], ['a700', 700, 0, 10], ['boom1', 4600, 0.2, 21], ['boom2', 4600, 0.2, 23.5], ['boom3', 6500, 0.2, 40]]) { await go(n, async ([far, yaw, tau]) => { off(far, yaw); await run(0.3); const t = await at(tau); return { t, ...info() }; }, [far, yaw, tau]); await look(`out-${n}`); }
    await go('cost', async () => { await see(); return info(); });
  }
  if (on('in')) {
    await go('at', () => at(3)); const r = await s.enter(); ok('inside', r?.mode === 'foot'); await go('wait', () => run(2)); await look('in-dock'); console.log(await page.evaluate(() => [goal(), info()]));
  }
  if (on('rooms')) {
    await go('at', () => at(3)); await s.enter(); await go('settle', () => run(3));
    for (const [n, r, u, z, u2, z2, T, y2] of [['canteen', 'canteen', 0, 1.6, 1, 9, 12], ['barber', 'barber', -3, 2, 0.5, 7, 20], ['growing', 'growing', 0, 1.4, -2, 9, 30], ['radio', 'radio', 0.5, 1.4, -2, 9, 40], ['cabin', 'cabin', 0.8, 1.6, -0.5, 9, 205], ['engine', 'engine', -0.2, 1.4, 0.4, 7, 130], ['clock', 'steps', 6.2, -5, 9, -9, 20], ['garden', 'steps', -4, -4.5, 1, 7, 60], ['street', 'canteen', 6, -3.4, 24, -4, 60, 0.4], ['up', 'dock', 0, 3, 0, -1, 90, 24]]) {
      await go(n, async ([r, u, z, u2, z2, T, y2]) => { R().day.T = T; stay(r, u, z, u2, z2, r === 'steps' && u > 5 ? 7.6 : 0, r === 'steps' && u > 5 ? 9 : (y2 ?? 1.4)); await run(0.6); stay(r, u, z, u2, z2, r === 'steps' && u > 5 ? 7.6 : 0, r === 'steps' && u > 5 ? 9 : (y2 ?? 1.4)); await run(0.05); return info(); }, [r, u, z, u2, z2, T, y2]); await look(`room-${n}`);
    }
  }
  done();
};
