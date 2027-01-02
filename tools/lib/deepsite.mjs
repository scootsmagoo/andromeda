// Finding places under the sea and getting into the water over them. After `play(...)` and `wet(page)`: await sunk(page); then in the page:
// place(kind, { tier, type, nth, sun, deep: [lo, hi] }) go(x, y, z, look) aimAt(x, y, z) swimTo(x, y, z) here()   (all in the site's own metres)
export const sunk = (page) => page.evaluate(async () => {
  const g = window.andromeda, w = g.world, { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { Terrain } = await import('/src/universe/terrain.ts'), { Sites } = await import('/src/universe/sites.ts'), { PLACES } = await import('/src/game/places/index.ts'), { tangents } = await import('/src/render/life-mesh.ts'), { Seat } = await import('/src/render/seat.ts');
  window.place = async (kind, o = {}) => {
    let n = o.nth ?? 0;
    for (const s of [w.sys.star, ...starsNear(w.sys.star.pos, 40)]) for (const [i, d] of generateSystem(s).planets.entries()) {
      if (!d.ocean || (o.type && d.type !== o.type)) continue;
      const T = new Terrain(d), all = new Sites(T, Object.keys(PLACES)), R = d.radius; let got = null;
      for (let k = 0; k < 40 && !got; k++) { const a = k * 2.4, z = 0.7 - k * 0.035, r = Math.sqrt(1 - z * z), dir = new V(Math.cos(a) * r, z, Math.sin(a) * r); if (T.height(dir.x, dir.y, dir.z) > 60 || T.height(dir.x, dir.y, dir.z) < -500) continue; got = all.around(dir, 7000).find((q) => q.kind === kind && (!o.tier || q.tier === o.tier) && (!o.deep || (-q.h >= o.deep[0] && -q.h <= o.deep[1])) && !(n-- > 0)) ?? null; }
      if (!got) continue;
      if (g.walker) { g.board?.(); await run(0.2); }
      if (w.sys.star.seed !== s.seed) { g.arrive(s, i); await run(0.5); }
      const b = w.planets[i], f = g.flight, [e, q] = tangents(got.dir); let beach = null;
      for (let m = 60; m < 60000 && !beach; m += 40 + m * 0.03) for (let k = 0; k < 10; k++) { const v = got.dir.clone().multiplyScalar(R).addScaledVector(e, Math.cos(k * 0.63) * m).addScaledVector(q, Math.sin(k * 0.63) * m).normalize(), h = T.height(v.x, v.y, v.z); if (h > 3 && h < 60) { beach = v; break; } }
      if (!beach) continue; hour(b, beach, 0.5);
      g.put({ key: 'fshore', name: 'Shore', kind: 'shore', pos: beach.clone().multiplyScalar(R).applyQuaternion(b.quat).add(b.pos), radius: 0, body: b, city: { index: -1, wild: true, seed: 1, name: 'Shore', faction: -1, radius: 120, dome: false, x: beach.x, y: beach.y, z: beach.z, h: T.height(beach.x, beach.y, beach.z) } }, true);
      const t = await until(() => f.mode === 'landed', 90); if (f.mode !== 'landed') return ['did not land', f.mode, t];
      if (g.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => g.mode === 'foot', 12);
      hour(b, got.dir, o.sun ?? 0.6); window.S = got; window.ST = new Seat(b, got.dir, got.h, got.turn);
      await window.go(0, -got.h - 3, 30, [0, 0, 0]); g.save.third = g.walker.third = o.third ?? false; g.armed.kit.shield = 1e6;
      await until(() => g.field.places.has(got.id), 15); window.P = g.field.places.get(got.id); window.S = P.site; const c = P.c; c.deals.p.suit.depth = o.suit ?? 3;
      const t0 = performance.now(); await until(() => P.ready, 200); if (!P.ready) return 'never finished'; await run(1);
      return { site: S.name, kind, tier: S.tier, world: d.name, type: d.type, deep: F(-S.h, 1), look: P.water?.name, built: F((performance.now() - t0) / 1000, 1), swims: g.walker.swimming };
    }
    return 'none found';
  };
  /** Puts the feet at a spot, site metres, looking at another. */
  window.go = async (x, y, z, look) => { const W = g.walker, p = ST.global(x, y, z, new V()), t = look ? ST.global(...look, new V()) : p.clone().add(new V(1, 0, 0)), u = p.clone().normalize(), d = t.clone().sub(p); d.addScaledVector(u, -d.dot(u)).normalize(); W.enter(p.clone().applyQuaternion(W.on.quat).add(W.on.pos), d.clone().applyQuaternion(W.on.quat)); W.pos.copy(p); W.vel.set(0, 0, 0); if (look) aimAt(...look); await run(0.1); };
  window.aimAt = (x, y, z) => { const W = g.walker, u = W.pos.clone().normalize(), eye = W.pos.clone().addScaledVector(u, W.eye ?? 1.6), to = ST.global(x, y, z, new V()).sub(eye).normalize(), up = to.dot(u); W.fwd.copy(to.clone().addScaledVector(u, -up).normalize()); W.pitch = Math.asin(Math.max(-1, Math.min(1, up))); };
  window.here = () => { const p = ST.local(g.walker.pos, new V()); return [F(p.x, 1), F(p.y, 1), F(p.z, 1)]; };
  /** Swims by holding W and looking there. True if the middle of them got within `near`. */
  window.swimTo = async (x, y, z, near = 1.2, max = 40, rush = false) => { let t = 0; const at = () => { const p = ST.local(g.walker.pos, new V()); return Math.hypot(p.x - x, p.y + 1.05 - y, p.z - z); }; if (rush) g.input.fake('ShiftLeft', true); g.input.fake('KeyW', true); while (g.walker && at() > near && t < max) { aimAt(x, y + 0.5, z); await run(0.1); t += 0.1; } g.input.fake('KeyW', false); g.input.fake('ShiftLeft', false); await run(0.1); return at() <= near + 0.6 ? true : `off by ${F(at())}`; };
  window.perf = async () => { await see(); const t = performance.now(); for (let i = 0; i < 60; i++) { const s = w.draw; w.draw = () => {}; g.step(1 / 60); w.draw = s; } return { step: F((performance.now() - t) / 60), calls: w.renderer.info.render.calls, tris: w.renderer.info.render.triangles }; };
});
