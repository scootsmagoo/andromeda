// The great sights. Args: kind[:planettype[:nth]][+part,part], where a part is one of: far, near, day, dusk, night, build, or a name in PARTS. None: every kind, from afar and from near by.
import { play } from './lib/play.mjs';
import { PARTS } from './marvel-parts.mjs';
const ALL = ['tree', 'upfall', 'isles', 'arch', 'terraces', 'hole', 'canyon', 'splash', 'carousel', 'glasswood', 'icebridge', 'pipes'];
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  await page.evaluate(async () => {
    const w = G.world, { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { explorable } = await import('/src/universe/sites.ts'), { marvelsOf } = await import('/src/universe/marvels.ts'), { enrol } = await import('/src/universe/steads.ts'), { Country } = await import('/src/universe/outskirts.ts'), { Terrain } = await import('/src/universe/terrain.ts');
    window.marvel = async (kind, o = {}) => {
      let n = o.nth ?? 0; const all = [w.sys.star, ...starsNear(w.sys.star.pos, 40)];
      for (const s of all) for (const [i, d] of generateSystem(s).planets.entries()) {
        if (!explorable(d) || d.type === 'city' || (o.type && d.type !== o.type) || !marvelsOf(d).slice(0, 4).includes(kind)) continue;
        const q = enrol(new Country(new Terrain(d))); let r = q.next(); while (!r.done) r = q.next(); const L = marvelsOf(d), got = r.value.find((x) => x.kind === 'marvel' && L[x.nth % L.length] === kind); if (!got || n-- > 0) continue;
        if (G.walker) { G.board?.(); await run(0.2); } if (w.sys.star.seed !== s.seed) G.arrive(s, i); await run(0.4); const b = w.planets[i]; hour(b, got.dir, o.sun ?? 0.6);
        G.travel(`f${i}:${got.id}`, 'appear'); await until(() => G.near?.body === b && (G.mode === 'foot' || G.flight.mode === 'landed'), 40); if (G.talk.isOpen) await tap('Escape'); if (G.mode !== 'foot') { await tap('KeyE'); await until(() => G.mode === 'foot', 12); }
        const layer = G.field.layers.find((l) => l.up instanceof Map && l.makers); window.S = got; await import('/src/game/steads/marvel/index.ts'); for (let k = 0; k < 60 && !layer.up.has(got.id); k++) { await run(0.5); await new Promise((r) => setTimeout(r, 50)); } window.P = layer.up.get(got.id)?.p ?? null; if (!P) return { no: 'not built', mode: G.mode, fly: G.flight.mode, body: G.near?.body?.def.name, want: b.def.name, d: Math.round(got.dir.distanceTo(G.field.c.near.clone().normalize()) * b.def.radius), makers: [...layer.makers.keys()], toasts: toasts() };
        for (let k = 0; k < 600 && !(P.ready && (P.built || P.far > 1500)); k++) await run(0.1); await run(0.5); return { name: got.name, world: b.def.name, type: b.def.type, g: F(b.def.gravity), R: Math.round(b.def.radius / 1e3), far: Math.round(P.far), hull: P.hull.count, top: F(P.hull.top), hour: F(P.hour, 1), toasts: toasts() };
      }
      return 'none found';
    };
    /** Puts the feet somewhere, its own axes, on whatever is there; looking at another such spot. */
    window.go3 = (x, y, z, tx, ty, tz) => { const W = G.walker, p = P.to(x, y, z), t = P.to(tx, ty, tz); W.pos.copy(p); const f = Math.max(W.on.floor(p)); if (y < -900 || f > W.on.height(p) - 6) W.on.setHeight(W.pos, f + 0.02); W.vel.set(0, 0, 0); face(t); };
    /** A look from anywhere, its own axes, without going there. */
    window.view = async (x, y, z, tx, ty, tz, name) => { const W = G.walker; G.save.third = W.third = true; go3(x, y, z, tx, ty, tz); await run(0.05); W.pos.copy(P.to(x, y, z)); face(P.to(tx, ty, tz)); };
  });
  for (const q of args?.length ? args : ALL.map((k) => `${k}+far,near`)) {
    const [what, parts = 'far,near'] = q.split('+'), [kind, type, nth] = what.split(':'), list = parts.split(','), tag = `${kind}${type ? `-${type}` : ''}${nth ? nth : ''}`;
    const r = await go(what, ([k, t, n, s]) => marvel(k, { type: t || undefined, nth: +(n ?? 0), sun: s }), [kind, type, nth, list.includes('low') ? 0.25 : 0.6]); ok(`${what} is there`, !!r?.name); if (!r?.name) continue;
    for (const p of list) {
      const own = PARTS[p]; if (own) { await own({ page, go, look, ok, shot, tag }); continue; }
      if (p === 'near') { await go('near', async () => { const d = P.front ?? 300; go3(40, P.gy(40, d) + 1, d, 0, P.aim ?? P.hull.top * 0.42, 0); await run(0.4); await see(); const i = G.world.renderer.info; return { tris: Math.round(i.render.triangles / 1e3), calls: i.render.calls, prompts: prompts() }; }); await look(`${tag}-near`); }
      if (p === 'far') { await go('far', async () => { const D = 2300, W = G.walker, p = P.to(700, 0, D), b = G.near.body; W.pos.copy(p).setLength(b.def.radius + b.heightAt(p.clone().normalize()) + 14); face(P.to(0, P.hull.top * 0.4, 0)); await run(0.1); W.pos.copy(p).setLength(b.def.radius + Math.max(b.heightAt(p.clone().normalize()), 0) + 30); await run(0.5); await see(); return { far: Math.round(P.far), tris: Math.round(G.world.renderer.info.render.triangles / 1e3) }; }); await look(`${tag}-far`); }
      if (p === 'dusk' || p === 'night') { await go(p, async (s) => { hour(G.near.body, S.dir, s); const d = P.front ?? 300; go3(-60, P.gy(-60, d) + 1, d, 0, P.aim ?? P.hull.top * 0.42, 0); await run(3); return { hour: F(P.hour, 1), night: F(P.night) }; }, p === 'dusk' ? 0.03 : -0.35); await look(`${tag}-${p}`); }
      if (p === 'build') await go('build', async () => { const M = []; for (let k = 0; k < 4; k++) { const g = P.make(true); let t = performance.now(), i = 0; for (let r = g.next(); ; r = g.next()) { const n = performance.now(); M[i] = Math.min(M[i] ?? 1e9, n - t); i++; t = performance.now(); if (r.done) { r.value.removeFromParent(); break; } } } return { steps: M.length, most: F(Math.max(...M), 1), all: F(M.reduce((a, b) => a + b, 0), 0), over3: M.filter((m) => m > 3).length }; });
    }
  }
  done();
};
