// What a script needs to break the law with: a town with a precinct, officers, crimes and cells. After `play()`: await lawful(page).
/** Puts on `window`: L (the law) W() (towns/watch.ts) K() (towns/pursuit-cars.ts) crew town spot street state reset officer lines choose crime jail */
export const lawful = (page) => page.evaluate(async () => {
    const { FACTIONS } = await import('/src/universe/civ.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { CityLayout } = await import('/src/universe/citylayout.ts'), { Terrain } = await import('/src/universe/terrain.ts'), { precinctPlan } = await import('/src/universe/civic/precinct.ts'), { PURPOSES } = await import('/src/universe/character.ts');
    window.L = G.law; window.W = () => G.field.layers.find((l) => l.custody); window.K = () => G.field.layers.find((l) => l.cops && 'taken' in l); window.crew = () => [...(W()?.crew.values() ?? [])];
    /** Lands in a town with a precinct and gets out. `purpose` for one sort of town in particular; `style` may then be left out. */
    window.town = async (style, sun = 0.5, least = 0, purpose = '') => {
      for (const Q of FACTIONS.filter((q) => !style || q.style === style)) for (const s of starsNear(Q.seat, 90).slice(0, 8)) for (const [i, d] of generateSystem(s).planets.entries()) {
        if (!d.cities?.length || d.type === 'city') continue;
        const lay = new CityLayout(new Terrain(d), Q.style);
        for (const c of lay.terrain.cities) {
          const S = lay.scheme({ ...lay.toCell(c.x, c.y, c.z), site: c }); if (!S.civic.precinct || PURPOSES[S.purpose].order < least || (purpose && S.purpose !== purpose)) continue;
          if (G.walker) { G.board?.(); await run(0.2); }
          if (G.world.sys.star.seed !== s.seed) G.arrive(s, i); await run(0.5);
          const b = G.world.planets[i], at = new V(c.x, c.y, c.z); hour(b, at, sun);
          G.travel(G.locals.marks.find((m) => m.body === b && m.city && m.city.name === c.name)?.key ?? `c${i}.${c.index}`, 'appear'); await until(() => G.flight.mode === 'landed', 60);
          if (G.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => G.mode === 'foot', 15); if (G.mode !== 'foot') return ['still aboard', G.flight.mode, G.mode];
          await until(() => G.locals.city && !G.locals.city.layout.empty, 20);
          const T = G.locals.city.layout, o = T.block(S.face, ...S.civic.precinct), p = precinctPlan(o); window.O = o; window.PLAN = p;
          window.spot = (x, z) => { const q = [0, 0, 0]; T.at(o, x, z, q); return new V(...q).multiplyScalar(b.def.radius + b.heightAt(new V(...q))); };
          window.street = async (k = 0) => { const p = spot(o.lot[1] + 2.5, o.lot[3] - 18 + k), q = spot(o.lot[1] + 2.5, o.lot[3] - 60 + k); stand(p, q.clone().sub(p).normalize()); await run(2); };
          stand(spot(p.foot[0] + 14, o.lot[3] + 2), spot(p.foot[0], p.foot[1]).sub(spot(p.foot[0] + 14, o.lot[3] + 2)).normalize()); await run(3);
          return { town: c.name, world: d.name, style: T.style, purpose: S.purpose, law: [L.town, L.name, L.order], crew: crew().length, mode: G.mode };
        }
      }
      return 'no such town';
    };
    window.idle ??= null; /** No hands on them, once a step: for scripts that want to look and not be taken in. */ window.free = () => { const w = W(); w.grab = w.still = w.meek = 0; };
    window.state = () => ({ level: L.level, state: L.state, score: F(L.score), crew: crew().filter((o) => o.g.state !== 'down').length, near: F(Math.min(999, ...crew().filter((o) => o.g.state !== 'down').map((o) => o.g.pos.distanceTo(W().at))), 1), toasts: toasts().slice(-3), hull: F(G.armed.kit.hull), room: !!G.field.inside, mode: G.mode });
    window.reset = async () => { G.deals.cheats.god = false; idle?.(); await until(() => G.mode !== 'dead', 15); if (G.mode === 'ship') { await until(() => G.flight.mode === 'landed', 20); await tap('KeyE'); await until(() => G.mode === 'foot', 15); } await until(() => L.dark === 0 && (L.state !== 'arrest' || G.field.inside), 15); if (G.talk.isOpen) await tap('Escape'); if (G.field.inside) { W().custody.room = null; G.field.leave(); await run(0.3); } G.armed.kit.heal(); G.armed.kit.give('sidearm'); G.armed.kit.current ??= 'sidearm'; if (G.armed.drawn) await tap('KeyQ'); G.save.purse.credits = 5000; const s = L.store(); s.warrants = {}; s.held = null; L.state = 'calm'; L.clear(); W().close(); await street(); await run(2); };
    /** Puts an officer in the street ahead, for scripts that cannot wait for one to walk by. */
    window.officer = async (d = 9) => { for (let i = 0; i < 60 && !crew().some((o) => o.g.state !== 'down' && !o.home); i++) await run(0.5); const o = crew().find((q) => q.g.state !== 'down' && !q.home) ?? crew().find((q) => q.g.state !== 'down'); if (!o) return null; const w = W(), a = w.arena, f = a.inDir(G.walker.facing.clone(), new V()).setY(0).normalize(); for (const [k, q] of [[0, o], [1, o.mate]]) if (q) { q.g.pos.copy(w.at).addScaledVector(f, d).add(new V(k * 0.9, 0, 0)); a.collide(q.g.pos, 0.4); q.g.pos.y = a.floor(q.g.pos.x, q.g.pos.y + 2, q.g.pos.z) ?? q.g.pos.y; w.fight.halt(q.g); q.g.face.copy(f).negate(); } await run(0.1); return o; };
    window.lines = () => [document.querySelector('.talk b')?.textContent, document.querySelector('.talk-line')?.textContent, ...[...document.querySelectorAll('.talk button')].map((b) => b.innerText.replace(/\n/g, ' '))];
    window.choose = async (re) => { const n = [...document.querySelectorAll('.talk button')].findIndex((b) => re.test(b.innerText)); if (n < 0) return false; await tap(`Digit${n + 1}`); await run(0.2); return true; };
    window.crime = async (...a) => { L.report(a[0], G.outdoors.near, a[1]); await until(() => L.level > 0, 8); };
    window.at = (o) => W().arena.outTo(o.g.pos.clone().setY(o.g.pos.y + 1.2), new V());
    window.jail = async () => { await crime('assault', 3); if (!L.level) return 'nobody saw'; W().custody.arrest(G.outdoors); return until(() => G.field.inside && L.dark === 0, 12); };
    window.goto = async (x, z, near = 0.4, max = 20) => walk(new V(x, 0, z), near, max);
  });
