// Is knocked out inside a public building, goes back in, and travels away from inside. tools/knocked.mjs [purpose ...]
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  await page.evaluate(async () => {
    const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { FACTIONS } = await import('/src/universe/civ.ts'), { knownFor } = await import('/src/universe/civic/known.ts'), { doorOf } = await import('/src/universe/civic/doors.ts'), rules = await import('/src/game/towns/inside/one-rules.ts'), { INSIDES } = await import('/src/game/towns/inside/index.ts'); window.RULES = rules; window.INSIDES = INSIDES;
    window.town = async (purpose) => {
      for (const f of FACTIONS) for (const s of starsNear(f.seat, 60).slice(0, 60)) { const sys = generateSystem(s); for (const [i, d] of sys.planets.entries()) for (const c of d.cities) if (knownFor({ ...c, faction: c.faction ?? f.id }).id === purpose && c.radius > 1000) {
        if (G.walker) { G.board?.(); await run(0.3); } if (G.world.sys.star.seed !== s.seed) G.arrive(s, i); await run(0.5);
        const b = G.world.planets[i], site = b.terrain.cities.find((q) => q.name === c.name), m = G.locals.marks.find((q) => q.city === site); hour(b, new V(site.x, site.y, site.z), 0.5);
        G.put(m, true); await until(() => G.flight.mode === 'landed', 90); if (G.flight.mode !== 'landed') continue; if (G.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => G.mode === 'foot', 12);
        const L = G.locals.city.layout, S = L.scheme({ ...L.toCell(site.x, site.y, site.z), site }); window.T = { L, S, site, b, place: (o, x, y, z) => { const p = [0, 0, 0]; L.at(o, x, z, p); return new V(...p).setLength(L.R + o.ground + y); }, block: (k) => L.fetch(S.face, ...S.civic[k]), door: (k) => doorOf(T.block(k)) };
        return { town: site.name, purpose: S.purpose, style: L.style };
      } }
      return 'none found';
    };
    /** Walks up to the door from the street, and in. */
    window.enter = async (k) => {
      const o = T.block(k), d = T.door(k), s = Math.sin(d.a), c = Math.cos(d.a), out = (n) => T.place(o, d.x - s * n, (d.y ?? 0) + 0.2, d.z + c * n); stand(out(9), out(0).sub(out(9)).normalize()); await run(3); await until(() => !G.locals.city.busy, 30); await walk(out(1.8), 1.2, 9); await run(1.4); window.OUT = G.walker.pos.clone(); window.MEM = G.world.renderer.info.memory.geometries;
      const said = prompts(); await tap('KeyE'); await run(1.5); const R = (window.R = G.field.inside), D = (window.D = R?.deck); return { said, in: !!R, name: D?.def.name, folk: G.locals.people?.folk.length, place: document.querySelector('.hud-place')?.textContent };
    };
    const q = new V(); let shy = []; const free = (x, y, z) => { if (shy.some((p) => Math.abs(p.y - y) < 1 && Math.hypot(p.x - x, p.z - z) < 0.8)) return null; const f = D.floor(x, y, z); if (f === null || Math.abs(f - y) > 0.5) return null; q.set(x, f, z); D.collide(q, 0.3); return Math.hypot(q.x - x, q.z - z) < 0.03 ? f : null; }, U = 0.4;
    /** Everywhere one can walk to from a place, with how. */
    window.flood = (from) => { const seen = new Map(), key = (i, j, f) => `${i},${j},${Math.round(f * 3)}`, i0 = Math.round(from.x / U), j0 = Math.round(from.z / U), l = []; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) { const f = free((i0 + a) * U, from.y, (j0 + b) * U); if (f === null) continue; const e = { i: i0 + a, j: j0 + b, f, by: null }; seen.set(key(e.i, e.j, f), e); l.push(e); } for (let n = 0; n < l.length && n < 60000; n++) { const c = l[n]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = c.i + a, j = c.j + b, h = free((i - a / 2) * U, c.f, (j - b / 2) * U); if (h === null) continue; const f = free(i * U, h, j * U); if (f === null) continue; const k = key(i, j, f); if (seen.has(k)) continue; const e = { i, j, f, by: c }; seen.set(k, e); l.push(e); } } return l; };
    const near = (l, p) => { let best = null, d = 1e9; for (const c of l) { const k = Math.hypot(c.i * U - p.x, c.j * U - p.z) + Math.max(0, Math.abs(c.f - p.y) - 0.6) * 3; if (k < d) { d = k; best = c; } } return [best, d]; };
    /** How near one can get on foot to each of these. */
    window.reachable = (ps) => { const l = flood(D.door.pos); window.CELLS = l.length; return ps.map(([n, p, r]) => { const [, d] = near(l, p); return d <= r ? null : `${n} ${F(d)}`; }).filter(Boolean); };
    /** Walks there with W, round whatever is in the way. */
    window.goto = async (p, close = 0.7) => {
      const W = G.walker; for (let n = 0; n < 7; n++) { shy = (G.locals.people?.folk ?? []).filter((f) => f.here > 0.5 && f.p.distanceTo(W.pos) > 0.6).map((f) => f.p.clone()); const l = flood(W.pos.clone()), [end] = near(l, p); let path = []; for (let c = end; c; c = c.by) path.push(new V(c.i * U, c.f, c.j * U)); path.reverse(); const clear = (a, b) => { const n = Math.ceil(a.distanceTo(b) / 0.2); let f = a.y; for (let i = 1; i <= n; i++) { const t = i / n, h = free(a.x + (b.x - a.x) * t, f, a.z + (b.z - a.z) * t); if (h === null) return false; f = h; } return Math.abs(f - b.y) < 0.3; };
      for (let i = 0; i < path.length - 1;) { let j = Math.min(path.length - 1, i + 40); while (j > i + 1 && !clear(path[i], path[j])) j--; if (!(await walk(path[j], j === path.length - 1 ? 0.3 : 0.45, 5))) break; i = j; } shy = []; if (Math.hypot(W.pos.x - p.x, W.pos.z - p.z) < close + 0.5) break; await run(0.6); } if (p.distanceTo(W.pos) > 0.4) face(p.clone().setY(p.y + 1.2)); await run(0.3); return F(Math.hypot(W.pos.x - p.x, W.pos.z - p.z)); };
    /** To a person, and E. */
    window.meet = async (g) => { const p = g.post.pos.clone().addScaledVector(g.post.face, Math.min(2, (g.reach ?? 2.6) - 0.6)); const d = await goto(p); face(g.post.pos.clone().setY(g.post.pos.y + 1.4)); await run(0.3); await tap('KeyE'); await run(0.2); return G.talk.isOpen ? null : `no answer from ${g.name}, ${d} m short, prompt "${prompts()}"`; };
    window.say = async (n) => { await tap(`Digit${n}`); await run(0.15); };
    window.v = (a, y) => new V(a[0], y ?? a[1], a[2]);
    window.cr = () => G.deals.p.credits; window.things = () => Object.values(G.pack.all).reduce((a, c) => a + c, 0);
    window.shut = async () => { for (let i = 0; i < 4 && G.talk.isOpen; i++) { await tap('Escape'); await run(0.1); } };
  });
  const probe = () => ({ mode: G.mode, inside: !!G.field.inside, cabin: G.cabin.inside, up: Math.round(G.flight.pos.distanceTo(T.b.pos) - T.b.def.radius), nan: [...G.flight.pos.toArray(), ...G.camPos.toArray()].some(Number.isNaN), folk: G.locals.people?.folk.length });
  for (const p of args.length ? args : ['harbour', 'spa']) {
    console.log(p, JSON.stringify(await page.evaluate((p) => town(p), p)));
    await page.evaluate((f) => { window.probe = eval(f); }, String(probe));
    console.log(' in', JSON.stringify(await page.evaluate(() => enter('great'))));
    console.log(' knocked out', JSON.stringify(await page.evaluate(async () => { G.fall(); const m = G.mode; await run(6); return { m, ...probe(), toasts: toasts().slice(-3) }; })));
    console.log(' out of the ship again', JSON.stringify(await page.evaluate(async () => { await run(3); await tap('KeyE'); await until(() => G.mode === 'foot', 12); await run(2); return { ...probe(), on: !!G.walker?.on.body }; })));
    console.log(' in again', JSON.stringify(await page.evaluate(async () => { const r = await enter('great'); return r; })));
    console.log(' travel from inside', JSON.stringify(await page.evaluate(async () => { const m = G.locals.marks.find((q) => q.station) ?? G.locals.marks.find((q) => q.city); const r = G.travel(m.key, 'appear'); await run(8); return { to: m.name, r: String(r), ...probe(), toasts: toasts().slice(-2) }; })));
    await shot(`after-${p}`);
  }
  done();
};
