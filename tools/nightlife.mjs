// Places to spend an evening. node tools/shot.mjs tools/nightlife.mjs <part> ...
//   look:venue[:style[:seed[:sun]]]   goes straight into a room and takes its pictures (V='x,y,z>x,y,z;...' for others)
//   town[:n]                          lands in the nth town, reads the list, walks up to each sign and takes a picture; hour with SUN=
//   play:venue                        goes in and plays it with the keys
//   prize:venue                       top of the table already: takes the scarf and the title off the wall
import { play } from './lib/play.mjs';
const VIEWS = {
  ring: [[0, 0, 11, 0, 1.6, 0], [7.6, 1, 4, -1, 1, -2], [0, 0, 7, 0, 3.4, -11]], casino: [[0, 0, 11, 0, 2, -6], [-5, 0, 3, -9, 2, -5], [5, 0, 3, 9, 2, -5]], theatre: [[0, 0, 13, 0, 3, -8], [0, 0, 3, 0, 2.4, -9], [0, 1.2, -5, 0, 2, 12]], track: [[0, 3, 44, 0, 1, 0], [0, 3, 30, 20, 1, 0]], club: [[0, 0, 12, 0, 2, -6], [6, 0, 6, -3, 1, -3]],
  museum: [[0, 0, 16, 0, 2, -8], [0, 0, 4, -6, 1.6, -4], [0, 0, 0, 6, 1.6, -8]], kitchen: [[0, 0, 11, 0, 1.6, -6], [3, 0, 2, -3, 1.2, -4]], market: [[0, 0, 21, 0, 2, -8], [3, 0, 6, -5, 1.6, -4]], auction: [[0, 0, 12, 0, 2, -8], [0, 0, 3, 0, 2, -9]], zoo: [[0, 0, 14, 0, 2, -8], [4.6, 0, -8.6, 9.6, 1, -8.6], [4.6, 0, -0.4, 9.6, 1, -0.4], [-4.6, 0, 7.8, -9.6, 1, 7.8], [-4.6, 0, -8.6, -9.6, 1, -8.6]],
};
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  await page.evaluate(() => {
    /** Straight into a room, from wherever the player stands. */
    window.room = async (venue, style = 'brass', seed = 7, sun = 0.5) => {
      const M = await import('/src/game/steads/layers/nightlife/index.ts'), U = await import('/src/universe/nightlife.ts'), c = G.field.c; if (G.talk.isOpen) await tap('Escape'); if (G.field.inside) { c.leave(); await run(0.3); }
      const b = G.world.nearest, dir = G.walker.pos.clone().normalize(); hour(b, dir, +sun); G.step(1e-3); window.NIGHT = { key: `t${venue}${seed}`, venue, seed: +seed, name: U.VENUES[venue].names[seed % 4], face: 0, cx: 0, cy: 0, step: [0, 1, 0], town: 'Testing' };
      const slow = []; const t0 = performance.now(), r = await M.visit(c, NIGHT, b, style, dir, G.walker.pos.length() - b.def.radius); window.R = r; const D = r.deck, W = D.work; if (W) { const nx = W.next.bind(W); W.next = (...a) => { const t = performance.now(), v = nx(...a); slow.push(performance.now() - t); return v; }; }
      const enter = performance.now() - t0, t = await until(() => D.ready, 40); await run(0.8); slow.sort((a, b) => b - a); window.DRAWS = () => { let n = 0, tri = 0; D.group.traverseVisible((m) => { if (m.isMesh) { n++; tri += ((m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3) * (m.geometry.instanceCount ?? m.count ?? 1); } }); return { draws: n, tris: Math.round(tri) }; };
      return { enter: F(enter, 0), ready: t, steps: slow.length, slowest: slow.slice(0, 4).map((x) => F(x, 1)), ...DRAWS(), guests: r.guests.length, solids: D.plan.solids.length, bulbs: D.bulbs.length };
    };
    window.at = async (v) => { stand(new V(v[0], v[1], v[2]), new V(0, 0, -1)); await run(0.3); G.walker.pos.set(v[0], v[1], v[2]); G.walker.third = false; G.save.third = false; face(new V(v[3], v[4], v[5])); await run(0.15); face(new V(v[3], v[4], v[5])); };
    window.talkText = () => (G.talk.isOpen ? document.querySelector('.talk')?.textContent : document.querySelector('.hud-read.on')?.textContent) ?? '';
    window.full = () => { const L = G.save.log; for (const [k, n] of [['world', 7], ['creature', 5], ['plant', 3], ['monolith', 2], ['city', 4]]) for (let i = 0; i < n; i++) L.push({ kind: k, name: `${['Sel', 'Orra', 'Tamm', 'Vey', 'Kesh', 'Ulo', 'Brin'][i]}is`, where: 'Lasaxis I' }); const p = G.deals.p.score; p.kills += 4; p.battles += 2; const N = (G.save.life.nightlife ??= { v: {}, t: [], x: {}, w: [] }); N.t = ['ring', 'casino', 'track']; };
    window.pick = async (re) => { const B = [...document.querySelectorAll('.talk button')].filter((b) => !b.disabled), i = typeof re === 'number' ? re : B.findIndex((b) => re.test(b.textContent)); if (i < 0 || !B[i]) return `no answer like ${re} in ${B.map((b) => b.textContent).join(' | ')}`; const t = B[i].textContent; B[i].click(); await run(0.25); return t; };
    window.meet = async (id) => { const g = R.guests.find((q) => q.id === `in2${id}`); if (!g) return `nobody ${id}`; const p = g.post.pos.clone().addScaledVector(g.post.face, 1.5); stand(p, new V(0, 0, -1)); G.walker.pos.copy(p); face(g.post.pos.clone().setY(g.post.pos.y + 1.4)); await run(0.1); face(g.post.pos.clone().setY(g.post.pos.y + 1.4)); const s = prompts(); await tap('KeyE'); await run(0.2); return s; };
    window.use = async (key) => { const s = R.spots.find((q) => q.key === key); if (!s) return `no ${key}`; stand(s.pos, new V(0, 0, -1)); G.walker.pos.copy(s.pos); await run(0.25); const p = prompts(); await tap('KeyE'); await run(0.2); return p; };
    window.cr = () => G.deals.p.credits; window.banner = () => document.querySelector('.hud-banner')?.textContent ?? '';
    window.shut = async () => { if (G.talk.isOpen) await tap('Escape'); document.querySelector('.hud-read')?.classList.remove('on'); };
    window.hold = async (k, s) => { const q = R.spots.find((x) => x.key === k); stand(q.pos, new V(0, 0, -1)); G.walker.pos.copy(q.pos); await run(0.25); const p = prompts(); key('KeyE', true); await run(s); key('KeyE', false); await run(0.1); return p; };
    window.key = (k, on) => G.input.fake(k, on);
  });
  const PLAY = await (async () => { try { return (await import('./nightlife-play.mjs')).default; } catch (e) { console.log('no play parts', e.message); return {}; } })();
  let out = false; const ground = async () => { if (!out) { await go('somewhere to stand', () => site('camp', { back: 30 })); out = true; } };
  for (const a of args) {
    const [part, what, style = 'brass', seed = '7', sun = '0.5'] = a.split(':');
    if (part === 'look') {
      await ground(); if (process.env.FULL) await page.evaluate(() => full()); await go(a, ([v, s, n, q]) => room(v, s, n, q), [what, style, seed, sun]); const views = process.env.V ? process.env.V.split(';').map((v) => v.split(/[,>]/).map(Number)) : VIEWS[what];
      for (const [i, v] of views.entries()) { await page.evaluate((v) => at(v), v); await look(`${what}-${style}-${i}${process.env.TAG ?? ''}`); }
    } else if (part === 'play') { await ground(); const r0 = await go(a, ([v, s, n, q]) => room(v, s, n, q), [what, style, seed, sun]); ok('it opened', !!r0?.ready); await page.evaluate(() => G.deals.earn(3000)); await PLAY[what]({ page, go, look, ok }); }
    else if (part === 'prize') { await ground(); await go(a, ([v, s, n, q]) => room(v, s, n, q), [what, style, seed, sun]); const r = await go('  what was won', async () => { const N = G.save.life.nightlife, id = Object.keys(N.v).find((k) => k.endsWith(NIGHT.key)); N.v[id].p = 400; const out = []; for (const re of [/Take the scarf/, /Take the title/]) { const e = await use('table'); const t = talkText(); out.push(e, t.slice(0, 300), await pick(re)); await run(0.5); out.push(banner()); await shut(); } await use('table'); out.push(talkText()); return { out, t: N.t, w: N.w, town: [G.save.purse.town.scarf, G.save.purse.town.coat] }; }); ok('a scarf and a title', r?.w.length === 2 && r.t.length === 1); await go('  seen', async () => { await shut(); G.save.third = G.walker.third = true; await run(1); return 1; }); await look(`prize-${what}`); }
    else if (part === 'town') {
      const r = await go('landing', async ([nth, sun]) => { if (G.field.inside) G.field.c.leave();
        const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { FACTIONS } = await import('/src/universe/civ.ts'); let k = 0; G.cars.pile.running = 0;
        for (const f of FACTIONS) for (const s of starsNear(f.seat, 60).slice(0, 12)) { const sys = generateSystem(s); for (const [i, d] of sys.planets.entries()) for (const c of d.cities) if (c.radius > 1400 && !c.dome && d.atmosphere && k++ === nth) {
          G.arrive(s, i); G.cars.pile.running = 0; await run(0.5); const b = G.world.planets[i], site = b.terrain.cities.find((q) => q.name === c.name), m = G.locals.marks.find((q) => q.city === site); hour(b, new V(site.x, site.y, site.z), sun); G.put(m, true); await until(() => G.flight.mode === 'landed', 90); if (G.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => G.mode === 'foot', 12);
          const U = await import('/src/universe/nightlife.ts'), L = G.locals.city.layout, S = L.scheme({ ...L.toCell(site.x, site.y, site.z), site }); window.N = U.nightsOf(L, S); return { town: c.name, radius: Math.round(c.radius), style: L.style, purpose: S.purpose, venues: N.map((n) => `${n.venue} ${n.name} ${n.key}`), places: G.way.venues().map((v) => v.name) };
        } } return null;
      }, [+(what ?? 0), +(process.env.SUN ?? 0.5)]); ok('a town with at least two', r?.venues.length >= 2); if (!r) continue;
      for (let i = 0; i < r.venues.length; i++) {
        const q = await go(`  ${r.venues[i]}`, async (i) => { const n = N[i], R0 = G.world.nearest.def.radius, p = new V(...n.step).multiplyScalar(R0); stand(p, new V(0, 1, 0)); await until(() => !G.locals.city.busy, 30); const lay = () => G.field.all && [...G.field.all()].flatMap((l) => l.extra ?? l); void lay; window.porch = () => { let f = null; const see = (o, n0 = 0) => { if (!o || n0 > 5 || f) return; if (o.up instanceof Map && [...o.up.values()][0]?.beam) { f = o; return; } for (const v of Array.isArray(o) ? o : Object.values(o)) if (v && typeof v === 'object' && (Array.isArray(v) || v.update || v.all)) see(v, n0 + 1); }; see(G.field.layers); return f; }; const t = await until(() => porch()?.up.get(n.key)?.ready, 20), P = porch()?.up.get(n.key); if (!P) return { t, none: true }; const d = P.door.clone(), o = P.seat.global(-3.5, 0, 11, new V()); stand(o, new V(0, 1, 0)); await run(0.5); G.walker.third = G.save.third = false; face(P.seat.global(0.8, 4.2, 0, new V())); await run(0.1); return { wall: P.f.wall, far: F(d.distanceTo(p), 0), prompt: prompts() }; }, i); await look(`town${what ?? 0}-${i}${process.env.TAG ?? ''}`);
        if (q.none) { ok('a sign went up', false); continue; } const e = await go('   in and out', async (i) => { const P = porch().up.get(N[i].key); await walk(P.door, 1.2, 9); const said = prompts(), was = G.walker.pos.clone(); await tap('KeyE'); await new Promise((r) => setTimeout(r, 400)); const t = await until(() => G.field.inside, 6); if (!G.field.inside) return { said, t }; window.R = G.field.inside; await until(() => R.deck.ready, 30); await run(0.5); const inn = { said, title: R.deck.name }; stand(R.deck.door.pos, new V(0, 0, 1)); await run(0.3); const back = prompts(); await tap('KeyE'); await run(0.5); return { ...inn, back, out: !G.field.inside, near: F(G.walker.pos.distanceTo(was), 1) }; }, i); ok('in by the door with E, and out again', e?.out);
      }
    }
  }
  done();
};
