// Looks at what grows. Parts: <type>[:nth[:what]] walks out into open country on a world of that type and finds ground that is mostly `what` (wood, glade, turf, bank, high, shore...).
// night shuts and opens the flowers; cost compares a frame with and without; close:<type> puts every kind the world has in front of the camera. See the bottom for the rest.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  // The same dice every time.
  await page.addInitScript(() => { let s = 12345; Math.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; });
  const { go, look, ok, done } = await play(page, shot, base);
  await page.evaluate(async () => {
    const { generateSystem } = await import('/src/universe/system.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { verdureOf, blank } = await import('/src/universe/verdure.ts'), { KIND } = await import('/src/universe/plants.ts'); window.KIND = KIND;
    /** Out of the ship on the nth world of a type, somewhere that is as much `what` as can be found. */
    window.country = async (type, nth = 0, what = 'turf', o = {}) => {
      const w = G.world; let n = nth, got = null; for (const s of [w.sys.star, ...starsNear(w.sys.star.pos, 60)]) { const sys = generateSystem(s), i = sys.planets.findIndex((d) => d.type === type && !(n-- > 0)); if (i >= 0) { got = [s, i]; break; } } if (!got) return 'none';
      const [s, i] = got; if (G.walker) { G.board?.(); await run(0.2); } if (w.sys.star.seed !== s.seed) G.arrive(s, i); await run(0.5); const b = w.planets[i], T = b.terrain, R = b.def.radius, smp = {}, V2 = verdureOf(T), l = blank(); window.B = b; window.VD = V2; if (!T) return 'no ground';
      window.lay = (d) => { const e = 3 / R, h = T.height(d.x, d.y, d.z), q = d.clone().add(new V(e, 0, 0)).normalize(), z = d.clone().add(new V(0, 0, e)).normalize(), g = Math.hypot((T.height(q.x, q.y, q.z) - h) / 3, (T.height(z.x, z.y, z.z) - h) / 3), sl = 1 / Math.sqrt(1 + g * g); T.surface(d.x, d.y, d.z, h, sl, smp); return { ...V2.at(d.x, d.y, d.z, h, sl, smp, l), h, slope: sl }; };
      let best = null, bs = -9, seed = 7 + (o.seed ?? 0); const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let k = 0; k < 5000; k++) { const y = r() * 1.3 - 0.65, a = r() * 6.283, q = Math.sqrt(1 - y * y), d = new V(Math.cos(a) * q, y, Math.sin(a) * q), L = lay(d); if (b.def.ocean && L.h < 2) continue; const sc = L[what] * 2 + L.slope * 3 - (L.h > 1200 && what !== 'high' ? 1 : 0) - (T.cityAt(d.x, d.y, d.z, 2.5) ? 9 : 0) + 0.2 * r(); if (sc > bs) { bs = sc; best = d; } }
      const f = G.flight, h = b.heightAt(best), far = best.clone().multiplyScalar(R).add(new V(0, 0, 1).cross(best).normalize().multiplyScalar(70)).normalize(); hour(b, best, o.sun ?? 0.6);
      G.put({ key: `f${i}:flora`, name: 'Open country', kind: '', pos: far.clone().multiplyScalar(R).applyQuaternion(b.quat).add(b.pos), radius: 0, body: b, city: { index: -1, wild: true, seed: 1, name: 'x', faction: -1, radius: 120, dome: false, x: far.x, y: far.y, z: far.z, h: b.heightAt(far) } }, true);
      await until(() => f.mode === 'landed', 90); if (G.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => G.mode === 'foot', 12);
      if (!G.walker) return ['not on foot', G.mode, f.mode]; const p = best.clone().multiplyScalar(R + h); stand(p, level(new V(0.3, 0.8, 0.5), p)); hour(b, best, o.sun ?? 0.6); await run(2); const L = lay(best); window.HERE = p;
      return { world: b.def.name, kinds: V2.hand.kinds.filter((k) => k.slot !== 'floor').map((k) => k.id).join(' '), ...Object.fromEntries(Object.entries(L).map(([k, v]) => [k, F(v)])) };
    };
    window.stats = () => { const out = {}; for (const g of B.group.children) if (g.userData.scatter && g.visible) for (const m of g.children) { const k = m.userData.kit; for (const [n, q] of [...B.growth.geo]) if (q === k) { const e = (out[n] ??= [0, 0]); e[0] += m.count; e[1]++; } } return Object.entries(out).map(([k, v]) => `${k} ${v[0]}/${v[1]}`).join(', '); };
  });
  if (!process.env.HUD) await page.addStyleTag({ content: '.hud, .hud-root, #hud, [class^="hud"] { visibility: hidden !important; }' });
  const list = args?.length ? args : ['terran::wood'];
  for (const a of list) {
    const [part, nth, what, seed] = a.split(':');
    if (['terran', 'ocean', 'exotic', 'desert', 'ice', 'toxic', 'barren'].includes(part)) {
      const r = await go(a, ([t, n, w, s]) => country(t, +(n || 0), w || 'turf', { seed: +(s || 0) }), [part, nth, what, seed]); ok('on foot', r?.world); const name = `${part}${nth || 0}-${what || 'turf'}`;
      if (process.env.PLAIN) await go('as it was', async () => { const P = G.world.pipe.spec; P.lush = 0; });
      await look(name); await go('grown', () => ({ n: stats(), calls: G.world.renderer.info.render.calls, Mtris: F(G.world.renderer.info.render.triangles / 1e6) }));
      await go('turn', async () => { const d = G.walker.fwd.clone().applyAxisAngle(HERE.clone().normalize(), 2); stand(HERE, d); G.walker.pitch = -0.28; G.walker.third = G.save.third = false; await run(0.3); }); await look(`${name}-b`);
    }
  }
  done();
};
