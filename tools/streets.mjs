// Plays what goes on out of doors in a town, with the real keys.
// Dev server, then: SHOTS=shots node tools/shot.mjs tools/streets.mjs [part ...]
// Parts: look (eye level pictures of every sort of pitch by day, dusk and night), walk (the quarters, and what it costs), eat (cook, busker, cat), tales (plays tales through; TALE=parking,hush for some), roofs, feast (KIND=lanterns ...), budget.
// SEAT=n takes the n-th town that will do. HOUR=dusk.
import { play } from './lib/play.mjs';
const PARTS = ['look', 'walk', 'eat', 'tales', 'roofs', 'feast', 'budget', 'hero'];
export default async (page, shot, base, args) => {
  const parts = args.filter((a) => PARTS.includes(a)), part = (p) => (parts.length ? parts.includes(p) : ['look', 'eat'].includes(p));
  const env = process.env, { go, look, ok, done } = await play(page, shot, base);
  await page.evaluate(async () => {
    const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { FACTIONS } = await import('/src/universe/civ.ts'), { cultureOf } = await import('/src/universe/culture.ts');
    const S = (window.S = window.ST = () => { for (const l of G.field.layers) { for (const q of [l, ...(Array.isArray(l.on) ? l.on : [])]) if (q?.live instanceof Map && q.sound && q.told) return q; } return null; });
    window.lines = () => (G.talk.isOpen ? [document.querySelector('.talk b')?.textContent, document.querySelector('.talk-line')?.textContent, ...[...document.querySelectorAll('.talk button')].map((b) => b.innerText.replace(/\n/g, ' '))] : []);
    window.SUN = { dawn: 0.05, day: 0.6, dusk: -0.03, night: -0.45 };
    window.visit = async (o) => {
      let n = o.nth ?? 0; for (const F of FACTIONS.slice(o.faction ?? 0, o.faction !== undefined ? o.faction + 1 : 9)) for (const s of starsNear(F.seat, 90).slice(0, 14)) for (const [i, p] of generateSystem(s).planets.entries()) {
        if (!p.cities.length || p.type === 'city' || (o.kind && cultureOf(p).feast.kind !== o.kind)) continue; if (n-- > 0) continue;
        if (G.walker) { G.board?.(); await run(0.3); } if (G.world.sys.star.seed !== s.seed) G.arrive(s, i); await run(0.5); const b = G.world.planets[i], site = b.terrain.cities[0]; hour(b, new V(site.x, site.y, site.z), SUN[o.hour ?? 'day']); G.travel(`c${p.id}-${site.index}`, 'appear'); await until(() => G.flight.mode === 'landed', 40); await run(0.5); await tap('KeyE'); await until(() => G.mode === 'foot', 12); await until(() => !G.locals.city.busy && !G.world.pool.pending, 20); return { town: site.name, world: p.type, feast: cultureOf(p).feast, style: F.style };
      } return 'nowhere';
    };
    window.ready = async (min = 3) => { await until(() => { const l = S(); return l && !l.painting && [...l.live.values()].filter((q) => q.P.ready).length >= min; }, 25); await run(1); };
    window.patches = () => [...S().live.values()].filter((q) => q.P.ready);
    /** Everything out on the nine blocks here. */ window.out = () => patches().flatMap((q) => q.P.list.map((p) => ({ q: q.P.hood.q, k: p.k, p, P: q.P })));
    window.to = async (o) => { const L = G.locals.city.layout, c = L.toCell(...G.walker.pos.clone().normalize().toArray()); const b = L.fetch(c.face, c.cx + (o.x ?? 0), c.cy + (o.y ?? 0)); if (!b) return null; const p = new V(...L.at(b, b.lot[1] + 2, 0, [0, 0, 0])).multiplyScalar(G.near.body.def.radius); stand(p, new V(1, 0, 0)); await until(() => !G.locals.city.busy && !G.world.pool.pending, 20); await ready(4); return b.key; };
    /** In front of a pitch, looking at it. */ window.before = async (P, p, off = 5, side = 1.2, up = 1.25) => { G.save.third = G.walker.third = false; const [x, z] = P.on(p, side, off), a = P.at(x, P.high(x, z), z, new V()), b = P.at(p.x, P.high(p.x, p.z) + up, p.z, new V()); stand(a, b.clone().sub(a).normalize()); face(b); await run(1.2); face(b); await run(0.4); };
    /** Moves the sun without moving anybody. */ window.sun = async (k) => { hour(G.near.body, G.walker.pos, SUN[k] ?? +k); await run(2); };
    /** Plays a tale to its end, pressing what a player would press. `c`: which answer to give. */
    window.bot = async (S, c = 0, max = 90) => {
      const D = S.hub.dial; if (!D.spied) { const o = D.show; D.show = (q) => { window.DL = q; o.call(D, q); }; D.spied = true; } const log = []; let t = 0, stuck = 0, last = ''; const by = async (p, d = 1.3) => { const f = G.walker.pos, v = f.clone().sub(p); v.addScaledVector(p.clone().normalize(), -v.dot(p.clone().normalize())); if (v.length() < 0.2) v.set(0.5, 0.5, 0.1); stand(p.clone().addScaledVector(v.normalize(), d), v.clone().negate()); face(p); await run(0.1); };
      while (!S.over && t < max && stuck < 25) {
        const t0 = S.time; if (G.talk.isOpen) { const l = lines(); log.push(l.slice(0, 2).join(': ')); await run(0.3); const n = document.querySelectorAll('.talk button').length; await tap(`Digit${Math.min(n, c + 1)}`); await run(0.2); if (G.talk.isOpen && lines()[1] === l[1]) { stuck++; } }
        else { const d = S.acts_.find((a) => a.key.endsWith(':dial') || a.key === 'st:push' || a.key === 'st:jam'), a = S.acts_.find((a) => a !== d), m = S.cast.find((a) => a.mark);
          if (d) { const q = window.DL; if (d.key === 'st:push' || (q?.zone && q.at > q.zone[0] + 0.03 && q.at < q.zone[1] - 0.02)) { await tap('KeyE'); await run(0.1); } else await run(1 / 30); }
          else if (a) { await by(a.pos); const k = a.key + S.acts_.length; if (k === last) stuck++; last = k; if (!prompts().includes(a.label)) log.push(`?? wanted “${a.label}”, offered “${prompts()}”`); if (a.hold) await keep('KeyE', a.hold + 0.3); else await tap('KeyE'); }
          else if (m) { await by(m.pos, 1.6); if (!prompts()) { await run(0.2); } await tap('KeyE'); await run(0.1); if (!G.talk.isOpen) { stuck++; log.push(`?? no talk with ${m.name}, offered “${prompts()}”`); } }
          else if (S.mark) { const p = S.P.at(S.mark.x, S.P.high(S.mark.x, S.mark.z), S.mark.z); if (G.walker.pos.distanceTo(p) > 1.4) await by(p, 1); await run(0.2); }
          else { const p = S.cast[0]?.pos; if (p && G.walker.pos.distanceTo(p) > 9) await by(p, 4); await run(0.25); } }
        t += Math.max(0.03, S.time - t0);
      } return { over: S.over, secs: +S.time.toFixed(0), ...(stuck >= 25 ? { stuck: S.goal, last } : {}), log };
    };
    window.tell = async (id, i = 0, w = '') => { const [{ Stage }, { TALE }] = await Promise.all([import('/src/game/steads/layers/streets/stage.ts'), import('/src/game/steads/layers/streets/tales.ts')]), l = S(); l.close(); await bye0(); const Ps = patches().filter((q) => q.P.spare.length).sort((a, b) => l.gap(a.P) - l.gap(b.P)).slice(0, 4), P = Ps[i % Ps.length].P, sp = P.spare[(i * 3) % Math.min(9, P.spare.length)], p = P.at(sp.x, P.high(sp.x, sp.z), sp.z), q = P.at(sp.x - Math.sin(sp.a) * 5, P.high(sp.x - Math.sin(sp.a) * 5, sp.z + Math.cos(sp.a) * 5), sp.z + Math.cos(sp.a) * 5); stand(q, p.clone().sub(q)); face(p); await run(0.3); l.stage = new Stage(l.hub, P, sp, TALE[id], `${id}:${l.hub.town}`, w); await run(0.3); return l.stage; };
    window.bye0 = async () => { if (G.talk.isOpen) G.talk.close(); await run(0.1); };
    window.cost = () => { const l = S(); let d = 0, t = 0; l.hub && patches().forEach((q) => Object.values(q.P.meshes).forEach((m) => { if (m.visible) { d++; t += m.geometry.index.count / 3; } })); return { ms: +l.cost.toFixed(3), worst: +l.worst.toFixed(2), draws: d, tris: t, cats: l.cats.filter((c) => c.m.visible).length, calls: G.world.renderer?.info?.render?.calls }; };
  });
  const seat = { nth: +(env.SEAT ?? 0), ...(env.FACTION ? { faction: +env.FACTION } : {}), hour: env.HOUR ?? 'day', ...(env.KIND ? { kind: env.KIND } : {}) };
  await go('visit', (o) => visit(o), seat); await go('ready', async () => { await ready(4); return { all: out().map((o) => `${o.q}:${o.k}`), cost: cost(), walls: patches().map((q) => [q.P.walls.length, !!q.P.mural, q.P.route?.roofs.length ?? 0, q.P.spare.length]) }; });
  if (part('look')) {
    const kinds = (env.K ?? 'food,busker,market,statue,chess,cats').split(',');
    for (const k of kinds) { const r = await go(`look ${k}`, async (k) => { const o = out().find((q) => q.k === k); if (!o) return 'none here'; await before(o.P, o.p, ({ statue: 7, market: 8, cats: 3.5 })[k] ?? 5, 1.6); return cost(); }, k).catch(() => 0); if (r !== 'none here') await look(`${k}-${seat.hour}`); }
    if (env.MORE) for (const h of env.MORE.split(',')) for (const k of kinds) { const r = await go(`${h} ${k}`, async ([k, h]) => { const o = out().find((q) => q.k === k); if (!o) return 'none here'; await before(o.P, o.p, ({ statue: 7, market: 8, cats: 3.5 })[k] ?? 5, 1.6); await sun(h); return { hour: S().hub.hour, cost: cost() }; }, [k, h]); if (r !== 'none here') await look(`${k}-${h}`); }
  }
  if (part('walk')) for (const [x, y] of [[0, 0], [1, 0], [1, 1], [2, 1], [0, 2]]) { await go(`to ${x} ${y}`, async ([x, y]) => { const k = await to({ x, y }); const q = patches().find((q) => q.P.o.key === k) ?? patches()[0]; const [a, b] = q.P.round(10), [c, d] = q.P.round(50); const A = q.P.at(a, q.P.high(a, b), b, new V()), B = q.P.at(c, q.P.high(c, d) + 2.5, d, new V()); stand(A, B.clone().sub(A).normalize()); face(B); await run(2); face(B); await run(0.3); return { hood: q.P.hood, cost: cost() }; }, [x, y]); await look(`walk-${x}${y}-${seat.hour}`); }
  if (part('eat')) {
    for (const k of ['food', 'busker', 'chess', 'cats', 'statue', 'soapbox', 'market']) { const r = await go(`use ${k}`, async (k) => {
      const o = out().find((q) => q.k === k); if (!o) return 'none here'; await bye0(); await before(o.P, o.p, 2.1, 0.3); const q = S().live.get(o.P.o.key).scenes.find((s) => s.p === o.p), a = q?.cast[0], res = { who: a?.name, note: a?.guest.note, cry: q?.cry?.lines };
      if (a) { await before(o.P, { x: a.x, z: a.z, a: o.p.a }, 2, 0.1); } res.prompt = prompts(); await tap('KeyE'); await run(0.3); res.talk = lines(); if (!G.talk.isOpen) return { ...res, toasts: toasts().slice(-2) }; window.shotme = true; await tap('Digit1'); await run(0.5); res.then = lines(); res.toasts = toasts().slice(-3); res.prompt2 = prompts(); return res; }, k); if (r !== 'none here' && ['food', 'busker'].includes(k)) await look(`use-${k}`); await page.evaluate(async () => { if (S().game) await bot(S().game); await bye0(); }); }
  }
  if (part('tales')) {
    const ids = env.TALE ? env.TALE.split(',') : await page.evaluate(async () => Object.keys((await import('/src/game/steads/layers/streets/tales.ts')).TALE)); let n = 0;
    for (const id of ids) await go(`tale ${id}`, async ([id, i, c, full]) => { const s0 = G.save.purse.credits, r = await tell(id, i).then((s) => bot(s, c)); return { ok: r.over, secs: r.secs, cr: G.save.purse.credits - s0, ...(r.stuck ? { stuck: r.stuck, last: r.last } : {}), log: full ? r.log : r.log.filter((l) => l.startsWith('??')).slice(0, 3), said: full ? toasts() : undefined }; }, [id, n++, +(env.ANSWER ?? 0), !!env.FULL]);
  }
  if (part('roofs')) {
    await go('ladder', async () => { for (const [x, y] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [2, 2], [-2, -2], [3, 0]]) { await to({ x, y }); if (patches().some((q) => q.P.route?.roofs.length > 2)) break; } const l = S(), q = patches().filter((q) => q.P.route).sort((a, b) => b.P.route.roofs.length - a.P.route.roofs.length)[0]; if (!q) return 'no roofs here'; const P = (window.RP = q.P), f = P.route.foot; await before(P, { x: f.x, z: f.z, a: Math.atan2(-f.fx, f.fz) }, 2, 0.1, 1.4); return { prompt: prompts(), roofs: P.route.roofs.map((r) => [F(r.x, 0), F(r.z, 0), F(r.t, 1)]), planks: P.route.planks.length, feet: F(G.walker.pos.length() - G.near.body.def.radius) }; }); await look('roof-foot');
    await go('up', async () => { const P = window.RP; await tap('KeyE'); await run(1.5 + P.route.foot.top / 6); const a = { up: F(G.walker.pos.length() - G.near.body.def.radius), prompt: prompts(), local: P.local(G.walker.pos, new V()).toArray().map((x) => F(x, 1)) }; const r = P.route.roofs[1] ?? P.route.roofs[0]; face(P.at(r.x, r.t + 1, r.z)); return a; }); await look('roof-top');
    await go('over the planks', async () => { G.save.third = G.walker.third = false; const P = window.RP, R = P.route, log = []; for (const k of R.planks) { const A = P.at(k.ax, 0, k.az), B = P.at(k.bx, 0, k.bz); const to = async (p) => { p.setLength(G.walker.pos.length()); return walk(p, 0.8, 25); }; log.push([await to(A), await to(B), F(P.local(G.walker.pos, new V()).y, 1)]); } const r = R.roofs[R.roofs.length - 1]; face(P.at(R.roofs[0].x, R.roofs[0].t, R.roofs[0].z)); return { log, prompt: prompts()}; }); await look('roof-far');
  }
  if (part('feast')) {
    await go('the day', async (h) => { const l = S(), F = l.hub.culture.feast, { feastIn } = await import('/src/universe/streets.ts'); G.time += feastIn(F, l.hub.day) * G.near.body.def.day; await sun(h); await until(() => l.revels, 20); await run(4); const R = l.revels; if (!R) return { none: l.hub.day, F }; const P = R.P; await before(P, { ...R.at }, 10, 2, 1.8); await run(2); return { F, hour: l.hub.hour, day: l.hub.day, kind: R.kind, parade: R.parading, folk: R.hosts.length, cost: cost(), said: toasts() }; }, env.HOUR ?? 'dusk'); await look('feast-square');
    await go('parade', async () => { const l = S(), R = l.revels, p = R.head.clone(), P = R.P, q = P.local(p, new V()), s = P.nearest(q.x, q.z), v = P.round(s + 9), a = P.at(v[0], P.high(...v), v[1]); stand(a, p.clone().sub(a)); await run(3); face(R.head); return { far: F(G.walker.pos.distanceTo(R.head)), cost: cost() }; }); await look('feast-parade');
    await go('the deed', async () => { const l = S(), R = l.revels; await before(R.P, { ...R.at }, 8, 1, 1.5); await until(() => l.stage, 6); if (!l.stage) return 'no tale'; const id = l.stage.tale.id, r = await bot(l.stage); await run(2.2); await before(R.P, { ...R.at }, 11, 2, 6); await run(1.5); return { id, r, said: toasts(), cost: cost() }; }); await look('feast-climax');
    await go('late', async () => { await sun('night'); const R = S().revels; await before(R.P, { ...R.at }, 11, 2, 9); await run(3); return { hour: S().hub.hour, rockets: R.rockets, cost: cost() }; }); await look('feast-rockets');
  }
  if (part('budget')) await go('budget', async () => { const l = S(), c0 = []; await to({ x: 0, y: 0 }); l.worst = 0; const q = patches()[0].P; for (let i = 0; i < 6; i++) { const a = q.round(i * 20), p = q.at(a[0], q.high(...a), a[1]); await walk(p, 2, 9); c0.push(cost()); } return c0; });
  await done();
};
