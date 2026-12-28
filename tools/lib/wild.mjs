/** Adds `wild({ type, sun, grav, nth })` to a page that play.mjs has set up: lands somewhere open on a world of a kind, gets out, and leaves you on foot. */
export const wild = (page) => page.evaluate(async () => {
  const g = window.andromeda, w = g.world, { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { explorable } = await import('/src/universe/sites.ts'), { Terrain } = await import('/src/universe/terrain.ts');
  window.wild = async (o = {}) => {
    let n = o.nth ?? 0;
    for (const s of [w.sys.star, ...starsNear(w.sys.star.pos, 40)]) for (const [i, d] of generateSystem(s).planets.entries()) {
      if (!explorable(d) || (o.type && d.type !== o.type) || (o.grav && !(d.gravity < o.grav)) || (o.air && !d.atmosphere) || n-- > 0) continue;
      const T = new Terrain(d), dir = new V(); let best = null, cost = 1e9;
      for (let k = 0; k < 400; k++) { const a = k * 2.4 + (o.turn ?? 0), z = 0.75 - (k % 40) * 0.03, r = Math.sqrt(1 - z * z); dir.set(Math.cos(a) * r, z, Math.sin(a) * r); const h = T.height(dir.x, dir.y, dir.z); if ((d.ocean && h < 12) || (o.low && h > o.low) || T.cityAt(dir.x, dir.y, dir.z, 2)) continue; const q = [0, 1, 2, 3].reduce((m, j) => { const p = dir.clone().multiplyScalar(d.radius).add(new V(j < 2 ? 40 * (j ? 1 : -1) : 0, 0, j > 1 ? 40 * (j > 2 ? 1 : -1) : 0)).normalize(); return m + Math.abs(T.height(p.x, p.y, p.z) - h); }, 0); if (q < cost) { cost = q; best = { dir: dir.clone(), h }; } }
      if (!best) continue;
      if (g.walker) { g.board?.(); await run(0.2); }
      if (w.sys.star.seed !== s.seed) g.arrive(s, i); await run(0.5);
      const b = w.planets[i], f = g.flight; hour(b, best.dir, o.sun ?? 0.55);
      const spot = { index: -1, wild: true, seed: 5, name: 'Nowhere', faction: -1, radius: 120, dome: false, x: best.dir.x, y: best.dir.y, z: best.dir.z, h: best.h };
      g.put({ key: 'f_t', name: 'Nowhere', kind: 'wild', pos: best.dir.clone().multiplyScalar(d.radius).applyQuaternion(b.quat).add(b.pos), radius: 0, body: b, city: spot }, true);
      const t = await until(() => f.mode === 'landed', 90); if (f.mode !== 'landed') return ['did not land', f.mode, t];
      if (g.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => g.mode === 'foot', 12);
      const u = g.walker.pos.clone().normalize(), e = level(new V(0.3, 0.2, 1), g.walker.pos);
      stand(g.walker.pos.clone().addScaledVector(e, 45), e); await run(o.wait ?? 2);
      return { world: d.name, type: d.type, gravity: F(d.gravity), mode: g.mode, up: F(u.y) };
    }
    return 'none found';
  };
  /** A point `f` metres ahead of the player and `r` to the right, on the ground. */
  window.ahead = (f, r = 0) => { const W = g.walker, u = W.on.up(W.pos, new V()), fw = level(W.look, W.pos), rt = fw.clone().cross(u), p = W.pos.clone().addScaledVector(fw, f).addScaledVector(rt, r); W.on.setHeight(p, W.on.floor(p)); return p; };
});
