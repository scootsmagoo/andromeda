// Plays the real game round the public buildings: lands in a town of each kind, reads what it says, walks to the door, into the walls and under the roofs, and leaves again.
//   SHOTS=shots node tools/shot.mjs tools/civicplay.mjs [purpose ...]
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  await page.evaluate(async () => {
    const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { FACTIONS } = await import('/src/universe/civ.ts'), { knownFor } = await import('/src/universe/civic/known.ts'), { doorOf } = await import('/src/universe/civic/doors.ts');
    window.lives = () => { for (const l of [...(G.field.layers ?? G.field.town ?? [])]) if (l.lives) return l.lives; return null; };
    window.town = async (purpose) => {
      for (const f of FACTIONS) for (const s of starsNear(f.seat, 60).slice(0, 60)) { const sys = generateSystem(s); for (const [i, d] of sys.planets.entries()) for (const c of d.cities) if (knownFor({ ...c, faction: c.faction ?? f.id }).id === purpose && c.radius > 1000) {
        if (G.walker) { G.board?.(); await run(0.3); } if (G.world.sys.star.seed !== s.seed) G.arrive(s, i); await run(0.5);
        const b = G.world.planets[i], site = b.terrain.cities.find((q) => q.name === c.name), m = G.locals.marks.find((q) => q.city === site); hour(b, new V(site.x, site.y, site.z), 0.5);
        const said = []; const A = G.hud.announce.bind(G.hud); G.hud.announce = (t, u, n) => { said.push([t, u]); A(t, u, n); };
        G.put(m, true); await until(() => G.flight.mode === 'landed', 90); if (G.flight.mode !== 'landed') return 'did not land'; if (G.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => G.mode === 'foot', 12);
        const L = G.locals.city.layout, S = L.scheme({ ...L.toCell(site.x, site.y, site.z), site }); G.hud.announce = A;
        window.T = { b, L, S, site, place: (o, x, y, z) => { const p = [0, 0, 0]; L.at(o, x, z, p); return new V(...p).setLength(L.R + o.ground + y); }, block: (k) => L.fetch(S.face, ...S.civic[k]), door: (k) => doorOf(T.block(k)) };
        const map = G.way.open(), text = document.querySelector('.cmap .cm-side')?.textContent.slice(0, 400); if (!map) G.way.big.root.querySelector('.cm-close').click();
        return { map: map ?? text, town: site.name, purpose: S.purpose, said, kind: m.kind, about: G.places().find((q) => q.key === m.key).about.slice(0, 60) };
      } }
      return 'none found';
    };
    /** To the pavement before a door, then at it, holding W. How far short of the wall they stopped, and how high they stood. */
    window.knock = async (k) => {
      const o = T.block(k), d = T.door(k); stand(T.place(o, d.x, 0.2, d.z + 9), new V(0, 1, 0).cross(new V(...o.eu))); await until(() => !G.locals.city.busy && lives()?.all.some((u) => u.part === k && u.live), 40); await run(1);
      const start = G.walker.pos.clone(); await walk(T.place(o, d.x, 0.2, d.z - 3), 1, 7); const p = G.walker.pos, r = p.length(), q = p.clone().multiplyScalar((T.L.R + o.ground) / r), to = T.place(o, d.x, 0, d.z);
      return { name: o.scheme.purpose, moved: F(p.distanceTo(start)), off: F(q.distanceTo(to)), up: F(r - T.L.R - o.ground), up0: !!lives().all.find((u) => u.part === k)?.live, lumps: lives().all.find((u) => u.part === k)?.live?.solid?.length };
    };
  });
  for (const p of args.length ? args : ['bazaar', 'court', 'breakers', 'observatory', 'harbour', 'forge']) {
    const t = await go(`${p}: landing`, (q) => town(q), p); ok('a town of that kind, which says so on arrival', t?.purpose === p && t.said?.some(([a, b]) => a === t.town && b.length > 12) && t.about?.length > 20);
    for (const k of ['great', 'lesser']) { const r = await go(`  ${k} door`, (q) => knock(q), k); ok('the way to the door is clear and the door is shut', r?.moved > 6.5 && r.off < 2.4 && r.up > -0.6 && r.up < 1.4); if (k === 'great' || p === 'court') { await page.evaluate((q) => { const o = T.block(q), d = T.door(q); stand(T.place(o, d.x + 5, 0.2, d.z + 9), new V(0, 0, 1)); face(T.place(o, d.x - 1, 4, d.z)); }, k); await look(`play-${p}-${k}`); } }
    if (p === 'bazaar') {
      const r = await go('  through the market from the street', async () => { const o = T.block('great'), d = T.door('great'), [, , , z1] = o.lot; stand(T.place(o, d.x + 4.2, 0.2, z1 + 1), new V(0, 0, 1)); const ok = await walk(T.place(o, d.x + 4.2, 0.2, d.z + 8), 2, 60); return { ok, left: F(G.walker.pos.distanceTo(T.place(o, d.x + 4.2, 0.2, d.z + 8))) }; }); ok('one can walk the length of it', r?.ok);
    }
    if (p === 'breakers') { const r = await go('  under the hull and up the stair', async () => { const o = T.block('great'); const [x0, x1, z0, z1] = o.lot, g = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, W: (x1 - x0) / 2, D: (z1 - z0) / 2 }, sx = g.x + g.W - 22 + 1.2 - 3, z = g.z - g.D * 0.1; stand(T.place(o, sx, 0.2, z + 24.5), new V(0, 0, 1)); await walk(T.place(o, sx, 11.6, z + 4), 2, 30); return F(G.walker.pos.length() - T.L.R - o.ground); }); ok('the stair goes up to the deck', r > 10); await look('play-breakers-deck'); }
    await go('  cost', async () => { const L = lives(); let t = 0, m = 0; for (let i = 0; i < 400; i++) { const a = performance.now(); L.update(1 / 60, G.time + i / 60, G.walker.pos, G.locals.city); const u = performance.now() - a; t += u; m = Math.max(m, u); } return { mean: F(t / 400, 3), worst: F(m, 1), standing: L.all.length }; });
    const gone = await go('  away and back', async () => { const L = lives(), n = L.all.length, up = G.walker.pos.clone().normalize(), b = T.b; L.update(2, G.time, up.clone().multiplyScalar(b.def.radius + 20000), G.locals.city); const none = L.all.length; L.update(2, G.time, G.walker.pos, G.locals.city); const steps = []; for (let i = 0; i < 4000 && L.busy; i++) { const a = performance.now(); L.update(0.02, G.time, G.walker.pos, G.locals.city); steps.push(+(performance.now() - a).toFixed(1)); if (i % 20 === 0) await new Promise((r) => setTimeout(r, 1)); } return { n, none, back: L.all.length, busy: L.busy, steps: steps.length, slowest: steps.sort((x, y) => y - x).slice(0, 4) }; }); ok('taken down and put up again', gone?.none === 0 && gone.back === gone.n && !gone.busy);
  }
  done();
};
