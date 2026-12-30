// Walks the peoples' quarters in the real game: in by the gate, across to the heart, round the yards, and one house brought down.
// Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/weavewalk.mjs nuumi thessil kyth unowned
import { play } from './lib/play.mjs';
export default async (page, shot, base, args = []) => {
  const { go, look, ok, done } = await play(page, shot, base);
  for (const who of args.length ? args : ['nuumi', 'thessil', 'kyth', 'unowned']) {
    const t = await go(who, async (P) => {
      const { FACTIONS } = await import('/src/universe/civ.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { CityLayout } = await import('/src/universe/citylayout.ts'), { Terrain } = await import('/src/universe/terrain.ts');
      let got = null;
      find: for (const F of FACTIONS) for (const s of starsNear(F.seat, 60).slice(0, 14)) for (const [i, p] of generateSystem(s).planets.entries()) {
        if (!p.cities.length || p.type === 'city') continue; const L = new CityLayout(new Terrain(p), F.style);
        for (const site of L.terrain.cities) { const q = L.toCell(site.x, site.y, site.z), S = L.scheme({ ...q, site }), e = S.enclaves.find((k) => k.people === P); if (e) { got = { s, i, site, e, L }; break find; } }
      }
      if (!got) return null; if (G.walker) { G.board?.(); await run(0.3); }
      G.arrive(got.s, got.i); await run(0.5); const b = G.world.planets[got.i]; hour(b, new V(got.site.x, got.site.y, got.site.z), 0.55);
      const m = G.locals.marks.find((q) => q.city && q.body === b) ?? G.locals.marks.find((q) => q.city); if (!m) return { no: 'mark', marks: G.locals.marks.length }; G.travel(m.key, 'appear'); await run(2); await until(() => G.flight.mode === 'landed', 60); if (G.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => G.mode === 'foot', 15); await run(1);
      window.E = got.e; window.L = G.locals.city?.layout; if (!window.L) return { no: 'city', mode: G.mode };
      window.O = L.block(E.face, E.cx, E.cy); window.spot = (x, z, o = O) => { const d = []; L.at(o, x, z, d); return new V(...d).multiplyScalar(L.R + o.ground); };
      window.to = async (x, z, tx, tz) => { const a = spot(x, z), c = spot(tx, tz); stand(a, c.clone().sub(a)); await run(6); };
      return { star: got.s.name, town: got.site.name, mode: G.mode, style: L.style, r: E.r, people: O.zone?.enclave?.people };
    }, who);
    if (!t || t.people !== who) { ok(`${who} has a quarter to walk`, false); continue; }
    const w = await go('in by the way', async () => {
      const z1 = O.lot[3], cx = (O.lot[0] + O.lot[1]) / 2, cz = (O.lot[2] + O.lot[3]) / 2; await to(cx, z1 + 3, cx, cz); const from = G.walker.pos.clone(); G.input.fake('KeyW', true); await run(9); G.input.fake('KeyW', false); return { walked: F(G.walker.pos.distanceTo(from)), left: F(G.walker.pos.distanceTo(spot(cx, cz))), depth: F(z1 - cz) };
    });
    ok('the way in is open', w && w.walked > 9); await look(`walk-${who}-heart`);
    const s = await go('about the yards', async () => {
      const { streetSolids } = await import('/src/universe/streetplan.ts'), { Rng } = await import('/src/core/rng.ts'), r = new Rng(7), out = { tried: 0, stuck: 0, moved: 0, where: [] };
      for (const [i, j] of [[0, 0], [1, 0], [0, -1], [-1, 0], [0, 1]]) {
        const o = L.block(E.face, E.cx + i, E.cy + j); if (o?.zone?.enclave?.people !== E.people) continue; const sol = streetSolids(o, L.look(o), L.style);
        for (let k = 0, n = 0; k < 200 && n < 9; k++) {
          const x = r.range(o.lot[0], o.lot[1]), z = r.range(o.lot[2], o.lot[3]); if (o.vols.some((v) => v.b < 2.2 && Math.abs(v.x - x) < v.hx * Math.max(1, v.taper) + 0.6 && Math.abs(v.z - z) < v.hz * Math.max(1, v.taper) + 0.6) || sol.some((f) => Math.abs(f.x - x) < f.hx + 0.6 && Math.abs(f.z - z) < f.hz + 0.6)) continue;
          n++; out.tried++; const a = spot(x, z, o); let best = 0; for (let q = 0; q < 4 && best < 3; q++) { stand(a, new V(...(q % 2 ? o.eu : o.ev)).multiplyScalar(q > 1 ? -1 : 1)); await run(q ? 0.1 : 0.5); const p = G.walker.pos.clone(); G.input.fake('KeyW', true); await run(1.6); G.input.fake('KeyW', false); best = Math.max(best, G.walker.pos.distanceTo(p)); } out.moved += best; if (best < 1.2) { out.stuck++; out.where.push([i, j, Math.round(x), Math.round(z), F(best)]); }
        }
      }
      out.moved = F(out.moved / out.tried); return out;
    });
    ok('nobody is stuck', s && s.tried > 8 && !s.stuck);
    const b = await go('one comes down', async () => {
      const [i, j] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1]].find(([a, b]) => { const q = L.block(E.face, E.cx + a, E.cy + b); return q?.zone?.enclave?.people === E.people && !q.zone.civic; }) ?? [0, 0], o = L.block(E.face, E.cx + i, E.cy + j), tall = (v) => v.b <= 0 && o.vols.some((q) => q.seed === v.seed && q.t > 6), at = o.vols.find((v) => tall(v) && v.x < o.lot[0] + 16) ?? o.vols.find(tall), n = o.vols.length, p = spot(o.lot[0] - 9, at.z, o), q = spot(at.x, at.z, o); stand(p, q.clone().sub(p)); await run(4);
      const { How } = await import('/src/universe/wreck.ts'); G.havoc.break(o, at, [at.x, 2, at.z], new V(...o.eu).multiplyScalar(40), () => ({ how: How.flat, cut: 1.5, r: 9 })); await run(7); const now = L.block(E.face, E.cx + i, E.cy + j); return { had: n, stands: now.vols.filter((v) => v.seed === at.seed && !v.wreck).length, wrecks: L.wrecks.get(o.key)?.length ?? 0 };
    });
    ok('it is down and the rest stands', b && b.stands === 0 && b.wrecks === 1); await look(`walk-${who}-down`);
  }
  done();
};
