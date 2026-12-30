// Pictures of the insides of public buildings without walking to them: lands in one town and goes into rooms of any kind, style and seed from there.
//   ... tools/inside-look.mjs forge:great:brass:7 court:lesser:crystal:3 ...     HOUR: sine of the sun, -0.5 is night. VIEWS: how many of a room's views. AT: views of one's own, x,y,z>x,y,z;...
import { play } from './lib/play.mjs';
const DRAW = { 'forge:great': ['forge', 'foundry'] };
export default async (page, shot, base, args) => {
  const { go, done } = await play(page, shot, base);
  await go('land', async (sun) => {
    const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { FACTIONS } = await import('/src/universe/civ.ts');
    for (const s of starsNear(FACTIONS[0].seat, 40)) { const sys = generateSystem(s), i = sys.planets.findIndex((d) => d.cities.some((c) => c.radius > 700)); if (i < 0) continue;
      if (G.world.sys.star.seed !== s.seed) G.arrive(s, i); await run(0.5); const b = G.world.planets[i], c = b.terrain.cities.find((q) => q.radius > 700), m = G.locals.marks.find((q) => q.city === c); hour(b, new V(c.x, c.y, c.z), sun); window.SUN = [b, new V(c.x, c.y, c.z)];
      G.put(m, true); await until(() => G.flight.mode === 'landed', 90); if (G.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => G.mode === 'foot', 12); return [c.name, G.locals.city.layout.style]; }
  }, +(process.env.HOUR ?? 0.55));
  for (const a of args) {
    const [purpose, what, style, seed] = a.split(':');
    const n = await go(a, async ([purpose, what, style, seed, draw]) => {
      const { INSIDES } = await import('/src/game/towns/inside/index.ts'), c = G.field.c, L = G.locals.city.layout, f = c.near.clone().normalize(), cell = L.toCell(f.x, f.y, f.z), site = L.terrain.cityAt(f.x, f.y, f.z), scheme = L.scheme({ ...cell, site }), block = L.fetch(cell.face, cell.cx, cell.cy) ?? L.fetch(scheme.face, ...scheme.civic.great);
      const of = { what, purpose, name: purpose, town: site.name, style, seed: +seed, scheme: { ...scheme, purpose }, block }, t = performance.now(); let room; const make = INSIDES[purpose]?.[what];
      if (make && !draw?.[2]) room = make(c, of); else { const { Inside } = await import('/src/game/towns/inside/one-room.ts'), m = await import(`/src/render/inside-one-${draw[0]}.ts`); room = new (class extends Inside { constructor() { super(c, of); this.set = m[draw[1]](this.deck); this.deck.seal(); } offers() { return []; } })(); }
      const ms = performance.now() - t; window.ROOM = room; const h = c.near.length() - L.R - 90; c.enter(room, { id: `look${seed}`, kind: 'outpost', seed: +seed, name: 'x', dir: f, h, radius: 20, turn: 0, tier: 1 }); G.save.third = G.walker.third = false; await run(3);
      const d = room.deck, w = room.views ?? views(d); window.VIEWS = w; let tris = 0; d.group.traverse((o) => { tris += (o.geometry?.index?.count ?? 0) / 3; }); return { ms: F(ms, 0), tris, lumps: d.lumps.length, folk: G.locals.people?.folk.length ?? 0, views: w.length };
      function views(d) { const q = d.areas[0], s = d.areas.slice(1).find((a) => 'x0' in a && (a.x1 <= -7 || a.x0 >= 7) && a.z1 - a.z0 > 5), x = (q.x0 ?? q.x - q.r), X = (q.x1 ?? q.x + q.r), z = (q.z0 ?? q.z - q.r), Z = (q.z1 ?? q.z + q.r), mx = (x + X) / 2, mz = (z + Z) / 2, W = X - x, D = Z - z; return [[[mx, 0, Z - 2], [mx, 4, z]], [[x + W * 0.18, 0, z + D * 0.5], [X, 2, mz + D * 0.1]], [[X - W * 0.16, 0, z + D * 0.75], [mx - W * 0.2, 4, z]], [[mx, 0, z + D * 0.3], [mx + 0.5, 5, Z]], [[x + 2, 4.2, z + 5], [mx + 4, 1, mz + 4]], [[mx, 0, mz], [mx, 40, mz - 9]], ...(s ? [[[(s.x0 + s.x1) / 2, 0, s.z1 - 1.2], [(s.x0 + s.x1) / 2, 0.6, s.z0]]] : [])]; }
    }, [purpose, what, style, seed, [...(DRAW[`${purpose}:${what}`] ?? []), process.env.RAW]]);
    if (process.env.AT) n.views = await page.evaluate((a) => (window.VIEWS = a.split(';').map((v) => v.split('>').map((q) => q.split(',').map(Number)))).length, process.env.AT);
    for (let i = 0; i < Math.min(n.views ?? 0, +(process.env.VIEWS ?? 7)); i++) {
      const lum = await page.evaluate(async (i) => { const [p, t] = VIEWS[i]; const d = ROOM.deck, f = d.floor(p[0], p[1] + 0.1, p[2]) ?? 0; stand(new V(p[0], f, p[2]), new V(0, 0, -1)); await run(0.7); G.walker.pos.set(p[0], f, p[2]); face(new V(...t)); await see(); const g = G.world.renderer.domElement, c = Object.assign(document.createElement('canvas'), { width: 96, height: 54 }), x = c.getContext('2d'); G.step(1e-5); x.drawImage(g, 0, 0, 96, 54); const a = x.getImageData(0, 0, 96, 54).data; let s = 0; for (let k = 0; k < a.length; k += 4) s += a[k] * 0.3 + a[k + 1] * 0.59 + a[k + 2] * 0.11; return [F(s / (96 * 54), 0), G.world.renderer.info.render.calls, G.world.renderer.info.render.triangles]; }, i);
      console.log(' view', i, 'brightness', ...lum); await shot(`${purpose}-${what}-${style}-${seed}-${i}`);
    }
    await go('  out', async () => { G.field.c.leave(); await run(0.5); return G.world.renderer.info.memory.geometries; });
  }
  done();
};
