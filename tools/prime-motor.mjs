// Vehicles, and The Motor Mile on Venar Prime. SHOTS=shots node tools/shot.mjs tools/prime-motor.mjs [part ...]. SUN=0.55 day, -0.4 night.
// Parts: showroom circuit viaduct scrapyard halftrack (pictures of each, VIEW=wide,in) fleet (one of everything, in rows) street (traffic by ward: WARD=heights) town (another people's town) drive (every sort driven: what each does)
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), part = (p) => !args.length || args.includes(p), sun = +(process.env.SUN ?? 0.55);
  await page.evaluate(async () => {
    const { lookQuat } = await import('/src/game/flight.ts'); window.THREE3 = await import('/node_modules/.vite/deps/three.js').catch(() => null);
    /** The eye anywhere, planet axes, looking at a point; `null` gives it back to the walker. */
    window.eye = (from, to, fov = 55) => { const W = G.walker; if (!from) { delete W.camera; return; } W.camera = (p, q) => { const b = W.on.body, u = from.clone().normalize().applyQuaternion(b.quat); p.copy(from).applyQuaternion(b.quat).add(b.pos); lookQuat(to.clone().sub(from).normalize().applyQuaternion(b.quat), u, q); G.world.camera.fov = fov; G.world.camera.updateProjectionMatrix(); }; };
    window.bare = () => { document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = 'hidden')); G.save.third = G.walker.third = false; };
  });
  if (part('fleet')) {
    const r = await go('fleet', async (sun) => {
      const at0 = await prime('showroom', { sun }); bare(); const { VANS, VAN } = await import('/src/universe/vans.ts'), { Seat } = await import('/src/render/seat.ts'), T = G.locals.city.traffic, b = G.world.nearest, seat = new Seat(b, S.dir, S.h + 420, S.turn), K = T.rank(16), list = VANS.map((v, i) => i), per = 6;
      window.RANK = K; window.SEAT = seat; b.group.add(K.mesh); K.mesh.position.copy(seat.origin); K.mesh.quaternion.copy(seat.quat);
      window.rows = (sel, turn = 0.6, gap = 7.5, deep = 13, on = 1) => { sel.forEach((i, n) => K.put(((n % per) - (per - 1) / 2) * gap, 0, -Math.floor(n / per) * deep, Math.sin(turn), 0, Math.cos(turn), 0, 1, 0, i < 0 ? 0.3 : VAN + i + ((n * 0.37 + 0.11) % 1), on)); K.show(); };
      window.ROWS = () => rows(list); const d = T.update.bind(T); T.update = (...a) => { ROWS(); d(...a); }; await run(4); return [at0, VANS.length];
    }, sun);
    for (const [n, from, k] of [['a', 0, 6], ['b', 6, 6], ['c', 12, 6], ['d', 18, 6]]) { await go(`fleet-${n}`, async ([from, k]) => { const { VANS } = await import('/src/universe/vans.ts'); ROWS = () => rows(VANS.map((_, i) => i).slice(from, from + k), 0.7, 6.4); const g = (x, y, z) => SEAT.global(x, y, z, new V()); eye(g(2, 5.2, 19), g(0, 0.6, 0), 62); await run(1); return VANS.slice(from, from + k); }, [from, k]); await look(`fleet-${n}`); }
    await go('fleet-back', async () => { const { VANS } = await import('/src/universe/vans.ts'); ROWS = () => rows(VANS.map((_, i) => i), 0.7 + Math.PI, 6.4, 11); const g = (x, y, z) => SEAT.global(x, y, z, new V()); eye(g(4, 15, 24), g(0, 0.6, -15), 62); await run(1); }); await look('fleet-back');
  }
  if (part('street')) { const w = process.env.WARD ?? 'motor'; await go('street', async ([w, sun]) => { const r = await prime(w, { sun, back: 101 }); bare(); await run(3); return r; }, [w, sun]); await look(`street-${w}`);
    await go('along', async () => { const g = async (x, y, z) => at(x, y, z); eye(await g(-60, 9, 101), await g(40, 3, 92), 60); await run(2); }); await look(`street-${w}-along`); }
  // The five plots: wide, near and inside. PLOT=showroom,works ... picks some.
  const VIEWS = {
    showroom: [['wide', [70, 16, 150], [-8, 30, 0], 62], ['door', [30, 3, 84], [14, 5, 20], 62], ['in', [34, 4, 44], [10, 2, 18], 70], ['tower', [-20, 84, 24], [-52, 86, -32], 66]],
    circuit: [['wide', [-70, 20, 150], [6, 12, 30], 62], ['stand', [-30, 3, 74], [10, 8, 46], 66], ['pits', [-54, 3.5, 2], [-20, 1.5, -26], 66], ['gantry', [-60, 5, 96], [0, 8, 94], 60]],
    viaduct: [['wide', [60, 16, 140], [-10, 12, 0], 62], ['arches', [-66, 4, 46], [-20, 5, 8], 66], ['moll', [-60, 3.4, 21], [-70, 2.2, 0], 72], ['cafe', [27, 3, 20], [23, 1.6, -2], 72]],
    scrapyard: [['wide', [90, 26, 140], [0, 16, 0], 62], ['gate', [24, 3.5, 104], [10, 9, 20], 64], ['heaps', [-20, 4, 30], [-50, 5, -20], 66], ['hob', [6, 3, 68], [0, 1.5, 50], 66]],
    halftrack: [['wide', [-90, 24, 140], [0, 14, 0], 62], ['line', [-60, 5.5, 13], [10, 3, -12], 68], ['booth', [26, 4, 4], [0, 3.4, -10], 66], ['yard', [-76, 5, 66], [-20, 1, 34], 62]],
  };
  for (const [id, views] of Object.entries(VIEWS)) if (part(id)) { await go(id, async ([id, sun]) => { const r = await prime(id, { sun, back: 84 }); bare(); await run(2.5); return r; }, [id, sun]); const only = process.env.VIEW?.split(','); for (const [n, f, t, fov] of views) { if (only && !only.includes(n)) continue; await go(n, async ([f, t, fov]) => { stand(await at(f[0], 0, f[2]), new V(1, 0, 0)); eye(await at(...f), await at(...t), fov); await run(1.2); }, [f, t, fov]); await look(`${id}-${n}${sun < 0 ? '-night' : ''}`); } }
  done();
};
