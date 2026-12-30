// Plays what goes on in the peoples' quarters with the real keys: being led there, talking, buying, eating, the customs, side jobs, and doing harm.
// Dev server, then: SHOTS=shots node tools/shot.mjs tools/quarters.mjs [people ...] [part ...]   People: veshi korrum ithiri tessar nuumi thessil kyth unowned. Parts: walk (eye level pictures of the gate, the heart, the gathering, the food and a side street, day and night; only if asked for) map look life shop custom boon ask harm (all of them if none). SUN: sine of its height.
import { play } from './lib/play.mjs';
const ALL = ['veshi', 'korrum', 'ithiri', 'tessar', 'nuumi', 'thessil', 'kyth', 'unowned'], PARTS = ['walk', 'map', 'look', 'life', 'shop', 'custom', 'boon', 'ask', 'harm'];
export default async (page, shot, base, args) => {
  const who = args.filter((a) => ALL.includes(a)), parts = args.filter((a) => PARTS.includes(a)), part = (p) => (parts.length ? parts.includes(p) : p !== 'walk');
  const { go, look, ok, done } = await play(page, shot, base);
  await page.exposeFunction('midshot', (n) => shot(n));
  await page.evaluate(async () => {
    const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { FACTIONS } = await import('/src/universe/civ.ts'), { CityLayout } = await import('/src/universe/citylayout.ts'), { Terrain } = await import('/src/universe/terrain.ts');
    const { LIFE } = await import('/src/universe/enclave-life.ts'), { ASKS } = await import('/src/universe/enclave-asks.ts');
    Object.assign(window, { LIFE, ASKS, E: () => G.field.layers.find((l) => l.constructor.name.endsWith('Enclaves')), Q: () => E().q, kin: () => G.save.purse.kin });
    window.lines = () => (G.talk.isOpen ? [document.querySelector('.talk b')?.textContent, document.querySelector('.talk > header span')?.textContent, document.querySelector('.talk-line')?.textContent, ...[...document.querySelectorAll('.talk button')].map((b) => b.innerText.replace(/\n/g, ' '))] : []);
    window.dial = () => document.querySelector('.dial.on')?.innerText.replace(/\n+/g, ' | ') ?? '';
    window.said = () => [...document.querySelectorAll('.hud-shout, .hud-radio, .hud-line')].map((e) => e.innerText.replace(/\n/g, ' ')).filter(Boolean);
    window.tags = () => [...document.querySelectorAll('.hud-mark')].filter((e) => e.style.display !== 'none' && !e.hidden).map((e) => e.innerText.replace(/\n/g, ' | ')).filter(Boolean);
    window.banner = () => document.querySelector('.hud-banner')?.innerText.replace(/\n/g, ' | ');
    /** Answers with the number key of the first option that reads like this. */
    window.pick = async (re) => { const b = [...document.querySelectorAll('.talk button')], i = b.findIndex((e) => new RegExp(re).test(e.innerText) && !e.disabled); if (i < 0) return false; await tap(`Digit${i + 1}`); await run(0.15); return true; };
    window.where = (p) => ({ mode: G.mode, free: G.field.c.free, room: !!G.field.inside, talk: G.talk.isOpen, d: p && F(G.walker?.pos.distanceTo(p)), up: p && F(G.walker?.pos.length() - p.length()), act: G.field.act?.label, car: !!G.cars.at, drawn: G.armed.drawn, page: document.querySelector('.hud-read')?.className, prompts: prompts() });
    window.bye = async () => { if (G.talk.isOpen) { const n = document.querySelectorAll('.talk button').length; await tap(`Digit${n}`); await run(0.1); } if (G.talk.isOpen) G.talk.close(); };
    /** On foot at the heart of a quarter of these people, taken there by the list of places. */
    window.visit = async (people, sun) => {
      for (let near = 0; near < 4; near++) for (const F of FACTIONS) for (const s of starsNear(F.seat, 90).slice(near * 6, near * 6 + 6)) for (const [i, p] of generateSystem(s).planets.entries()) {
        if (!p.cities.length || p.type === 'city') continue; const L = new CityLayout(new Terrain(p), F.style);
        for (const site of L.terrain.cities) {
          const e = L.scheme({ ...L.toCell(site.x, site.y, site.z), site }).enclaves.find((k) => k.people === people); if (!e) continue;
          if (G.walker) { G.board?.(); await run(0.3); } if (G.world.sys.star.seed !== s.seed) G.arrive(s, i); await run(0.5);
          const b = G.world.planets[i]; hour(b, new V(site.x, site.y, site.z), sun); G.travel(`c${p.id}-${site.index}`, 'appear'); await until(() => G.flight.mode === 'landed', 40); await run(0.5);
          if (G.talk.isOpen) await bye(); await tap('KeyE'); await until(() => G.mode === 'foot', 12); await until(() => !G.locals.city.busy && !G.world.pool.pending, 20);
          const v = G.way.venues().find((q) => q.name === e.name && q.icon === 'enclave'); if (!v) return ['not on the list', G.way.venues()];
          const far = G.way.stop(v.trade).pos.distanceTo(G.walker.pos), before = !!Q(); G.callOn(v.trade, true); const t = await until(() => Q()?.ready, 25); await run(1.5);
          return { town: site.name, quarter: e.name, r: e.r, from: Math.round(far), before, built: t, folk: Q()?.stands.length, fits: Q()?.stands.filter((x) => x.s.fit).length, custom: Q()?.custom?.constructor.name ?? null, banner: banner(), said: said(), list: G.way.venues().map((x) => x.name) };
        }
      }
      return 'nowhere found';
    };
    /** In front of somebody, looking at them. */
    window.before = async (id) => { const s = Q().stands.find((x) => x.q.id === id); if (!s) return false; const p = s.pos.clone().addScaledVector(s.face, s.s.gap); G.walker.pos.copy(p); stand(p, s.face.clone().negate()); face(s.pos.clone().setLength(s.pos.length() + 1.5)); await run(0.7); return true; };
    window.ask = async (id) => { await bye(); await before(id); await tap('KeyE'); await run(0.2); return lines(); };
    window.spot = (x, z) => Q().custom.S.global(x, 0, z, new V());
    window.placed = async (x, z, u = 0, v = 0) => { const p = spot(x, z), to = spot(u, v); stand(p, to.clone().sub(p).normalize()); face(to.setLength(to.length() + 1)); await run(0.5); };
  });
  for (const id of who.length ? who : ALL) {
    const at = await go(`visit ${id}`, ([id, sun]) => visit(id, sun), [id, +(process.env.SUN ?? 0.5)]);
    if (!at.folk) { ok(`${id} is there`, false); continue; }
    ok(`${id}: five or more at their places`, at.folk >= 5); ok(`${id}: its custom is there`, !!at.custom);
    if (part('walk')) for (const [when, sun] of (process.env.WHEN ?? 'day,night').split(',').map((w) => [w, w === 'day' ? 0.55 : -0.3])) for (const view of (process.env.VIEW ?? 'gate,heart,rite,food,side').split(',')) {
      const r = await go(`${id} ${view} ${when}`, async ([id, view, sun]) => {
        const { RITE } = await import('/src/universe/enclave/home-life.ts'), { roadHalf } = await import('/src/universe/citylayout.ts'), { streetPlan } = await import('/src/universe/streetplan.ts');
        const q = Q(), L = q.L, [f, cx, cy] = q.at.key.split('-').map(Number), at = (o, x, z) => { const d = L.at(o, x, z, [0, 0, 0]); return new V(...d).multiplyScalar(G.near.body.def.radius); }, o = L.fetch(f, cx, cy); hour(G.near.body, q.heart, sun);
        const eye = async (a, b, up = 1.7) => { stand(a, b.clone().sub(a).normalize()); face(b.clone().setLength(G.walker.pos.length() + up)); await run(5); face(b.clone().setLength(G.walker.pos.length() + up)); };
        if (view === 'gate') { const e = q.at.r ?? 1, b = L.fetch(f, cx, cy + e); if (!b) return 'no block'; const x = b.lu / 2 - roadHalf(b.cx + 1) - 2.2, z = b.lv / 2; await eye(at(b, x, z + 14), at(b, x + 6, z - 40), 3.4); }
        else if (view === 'heart') await eye(at(o, 16, o.lot[3] - 6), at(o, 0, 0), 5);
        else if (view === 'side') await eye(at(o, o.lot[1] + 2.4, 34), at(o, o.lot[1] + 1, -40), 2.2);
        else if (view === 'food') { const s = streetPlan(o, L.look(o), L.style).filter((q) => /(grill|stall)$/.test(q.k)).map((p) => ({ p, d: Math.hypot(p.x, p.z) })).sort((a, b) => a.d - b.d)[2]?.p; if (!s) return 'no food'; const a = -Math.sin(s.a), b = Math.cos(s.a); await eye(at(o, s.x + a * 6 + b * 4, s.z + b * 6 - a * 4), at(o, s.x, s.z), 1.1); }
        else { stand(q.heart.clone(), new V(1, 0, 0)); await run(3); const S = G.locals.people.street, w = S.people.filter((p) => p.does === RITE[id].does && p.p.distanceTo(q.heart) < 70), best = w.map((p) => ({ p, n: w.filter((x) => x.p.distanceTo(p.p) < 7).length })).sort((a, b) => b.n - a.n)[0]; if (!best) return 'no gathering'; const m = new V(); let n = 0; for (const p of w) if (p.p.distanceTo(best.p.p) < 7) { m.add(p.p); n++; } m.divideScalar(n); const e = level(q.heart.clone().sub(m), m); await eye(m.clone().addScaledVector(e, 8.5), m, 0.9); }
        const S = G.locals.people.street, me = G.walker.pos; return { near: S.people.filter((p) => p.p.distanceTo(me) < 35).length, own: S.people.filter((p) => p.kin === id && p.p.distanceTo(me) < 35).length };
      }, [id, view, sun]); if (typeof r === 'object') await look(`${id}-${view}-${when}`);
    }
    if (part('look')) {
      const c = await go('cost', async () => {
        // Built again from nothing, timing what it takes out of a frame; and then what it takes when all is still.
        const e = E(), was = e.update.bind(e), t = []; e.drop(); e.update = (dt, c) => { const a = performance.now(); was(dt, c); t.push(performance.now() - a); };
        await until(() => Q()?.ready, 20); const up = t.splice(0).sort((a, b) => b - a); await run(4); const still = t.sort((a, b) => a - b); delete e.update; let tris = 0, meshes = 0; for (const g of [Q().group, Q().custom?.group]) g?.traverse((m) => { if (m.isMesh) { meshes++; tris += m.geometry.index.count / 3; } });
        return { worst: up.slice(0, 4).map((x) => F(x)), frames: up.length, still: F(still[still.length >> 1], 3), tris, meshes };
      }); ok(`${id}: no step of putting it up takes long`, c.worst?.[0] < 25);
      await go('tags', () => [tags(), prompts(), G.world.nearest.lamps.length]); await look(`${id}-street`);
      await go('custom view', async () => { await placed(3.2, 7.5, 0, 0); return tags(); }); await look(`${id}-custom`);
      await go('keeper view', async () => { const s = Q().stands.find((x) => x.q.shop) ?? Q().stands[0], p = s.pos.clone().addScaledVector(s.face, 5).addScaledVector(s.face.clone().cross(s.pos.clone().normalize()), 1.8); stand(p, s.pos.clone().sub(p).normalize()); face(s.pos.clone().setLength(s.pos.length() + 1.4)); await run(0.6); return [s.q.id, s.s.fit?.k ?? 'own pitch']; }); await look(`${id}-keeper`);
    }
    if (part('map')) {
      await go('map', async () => { await tap('KeyM'); await run(0.4); if (!G.way.big.isOpen) { await tap('KeyI'); await run(0.4); } return [G.way.big.isOpen, [...document.querySelectorAll('.cm-list li')].map((e) => e.innerText.replace(/\n/g, ', '))]; });
      await look(`${id}-map`); await page.evaluate(async () => { if (G.way.big.isOpen) G.closeTown(); await run(0.2); });
      const l = await go('list', async () => { await tap('KeyN'); await run(0.5); const r = [...document.querySelectorAll('.atlas-row, .atlas li')].map((e) => e.innerText.replace(/\n/g, ', ')); await tap('KeyN'); await run(0.3); if (G.desk.isOpen) G.closeDesk(); return r.slice(0, 40); }); ok(`${id}: the quarter is on the list of places`, JSON.stringify(l).includes(at.quarter));
    }
    if (part('shop')) {
      const r = await go('shop', async () => {
        const P = G.save.purse, out = []; P.credits = 30000; const id = G.near.body.def.id;
        for (const s of Q().stands) { const l = await ask(s.q.id); out.push(l); if (!G.talk.isOpen) return ['nobody answered', s.q.id, where(s.pos), G.locals.people.felt(s.id), s.s.fit?.k, s.s.gap, out]; await bye(); }
        const q = Q().stands.find((x) => x.q.wares?.some((w) => w.boost || w.heal)), w = q.q.wares.find((x) => x.boost) ?? q.q.wares.find((x) => x.heal); G.armed.kit.hull = 40; const m0 = kin()?.mind[Q().P.id] ?? 0, c0 = P.credits;
        await ask(q.q.id); if (!(await pick(w.name))) { await pick('Show me what'); await pick(w.name); } const l = lines(); await bye(); await run(0.3);
        return { out, ate: w.name, boost: w.boost, on: w.boost ? kin().boosts[w.boost] > P.clock : G.armed.kit.hull > 40, paid: c0 - P.credits, mind: [m0, kin().mind[Q().P.id]], brisk: G.walker.brisk, pad: G.armed.padding, l, toasts: toasts(), id };
      });
      ok(`${id}: everybody answers E`, !Array.isArray(r) && r.out?.every((l) => l.length > 3)); ok(`${id}: food is paid for and works, and they think better of the player`, r.on && r.paid > 0 && r.mind[1] > r.mind[0]);
      await page.evaluate(async () => { const s = Q().stands.find((x) => x.q.shop); await ask(s.q.id); }); await look(`${id}-talk`); await page.evaluate(() => bye());
    }
    if (part('custom')) {
      const r = await go('custom', async (id) => {
        const C = Q().custom, won = () => Object.keys(kin()?.last ?? {}).some((k) => k.startsWith('won:') && k.endsWith(Q().key)), a0 = kin()?.mind[id] ?? 0, log = [], E = 'KeyE', hold = (on) => G.input.fake(E, on); await bye();
        const snap = async () => { await see(); await midshot(`${id}-playing`); };
        if (id === 'korrum') {
          await placed(0, 1.35); log.push(prompts()); await tap(E);
          for (let i = 0; i < 700 && C.playing; i++) { await run(1 / 30); if (C.at > 0.47 && C.at < 0.56 && !C.struck) { await tap(E); if (C.beat === 4) await snap(); } }
        } else if (id === 'veshi') {
          await run(1.5); await placed(2.9, 2.6, 2.7, 1.5); const sink = C.sink.bind(C); let mark = null, dx = 0, dz = 0; /* Corrects the aim by where the last one fell, as anybody would. */ C.sink = (i, x, z) => { if (mark) { dx += (mark.x - x) * 0.4; dz += (mark.z - z) * 0.4; mark = null; } sink(i, x, z); };
          for (let t = 0; t < 20 && !won(); t++) {
            await placed(2.95, 2.5, 2.8, 1.5); await until(() => C.stones.some((s) => s.t), 4); const s = C.stones.find((s) => s.t && !s.t.gone); if (!s) { log.push('no stone'); continue; } const p = s.t.b.pos.clone(); face(p); await run(0.15); if (!t) log.push(prompts()); await tap('KeyX'); await run(0.3);
            if (!C.mine) { log.push(['not picked up', prompts()]); continue; }
            await placed(1.1, 3.1, 0, 0); const b = C.bowls.find((q) => q.lit <= 0) ?? C.bowls[0], aim = () => { const m = b.m.position; mark = m; face(spot(m.x + dx, m.z + dz).setLength(C.S.level + 0.5)); };
            await until(() => b.m.position.z > -0.2, 30); aim(); await run(0.1); if (t === 1) await snap(); await keep('Mouse0', 0.35, aim); await run(1.2); if (mark) { dx *= 0.5; dz *= 0.5; log.push('past it'); } log.push(C.bowls.filter((q) => q.lit > 0).length);
          }
        } else if (id === 'ithiri') {
          await placed(0, 0.8); log.push(prompts()); await tap(E); let n = 0;
          for (let i = 0; i < 1500 && C.playing; i++) { await run(0.05); if (C.turn === 'mine' && !C.later) { const s = C.strings[C.phrase[C.i]]; await placed(s.x, s.z + 0.9, s.x, s.z); await tap(E); if (++n === 4) await snap(); } }
        } else if (id === 'tessar') {
          await placed(0, 1.75); log.push(prompts()); hold(true); await run(0.2); log.push(dial()); for (let i = 0; i < 300 && C.playing && C.q.tap(C.s) > 0.3; i++) { await run(0.05); if (i === 30) await snap(); } hold(false); await run(0.2); log.push(lines()); await pick('Shake');
        } else if (id === 'nuumi') {
          const b = G.near.body; hour(b, Q().heart, -0.35); await run(0.5); await placed(0, 1.75); log.push(prompts()); await tap(E); const posts = [...C.posts]; log.push([dial(), posts.length]);
          for (const [i, p] of posts.entries()) { const S = p.S.origin, e = level(G.walker.pos.clone().sub(S), S); stand(S.clone().addScaledVector(e, 5), e.negate()); if (!(await walk(S, 1.4, 14))) log.push('could not get there'); if (i === 2) await snap(); await run(0.2); log.push(dial()); }
        } else if (id === 'thessil') {
          await placed(-2.4, 2, -2.4, 0.3); log.push(prompts()); await tap(E); log.push(lines()); await pick('Amber'); await run(76); log.push(prompts()); await keep(E, 1.6); log.push(toasts()); G.save.purse.clock += 400; await run(1); await snap(); G.save.purse.clock += 400; await run(1); log.push(prompts()); await tap(E); await run(0.3);
        } else if (id === 'kyth') {
          await placed(0, 1.5); log.push(prompts()); await tap(E); let n = 0;
          for (let i = 0; i < 900 && C.playing; i++) { await run(0.03); if (!C.going) { hold(true); } else if (C.at > C.zone - 0.01) { if (++n === 3) await snap(); hold(false); } } hold(false);
        } else if (id === 'unowned') {
          await placed(0, 1.75); log.push(prompts()); await tap(E); let n = 0;
          for (let i = 0; i < 1500 && C.playing; i++) { await run(1 / 30); const q = C.run.filter((p) => p.state === 'on').sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0]; if (q?.live && Math.abs(q.x) < 0.25) { await tap(E); if (++n === 4) await snap(); } }
        }
        await run(0.3); return { won: won(), mind: [a0, kin()?.mind[id]], log, said: said(), toasts: toasts(), pack: { ...G.save.purse.pack } };
      }, id);
      ok(`${id}: the custom can be done with the keys`, r?.won);
      await look(`${id}-after`);
    }
    if (part('life')) {
      const r = await go('life', async (id) => {
        const h = Q().heart, S = G.locals.people.street, o = h.clone(); stand(o, new V(1, 0, 0)); await run(4);
        const near = S.people.filter((p) => p.p.distanceTo(h) < 45), own = near.filter((p) => p.kin === id), busy = near.filter((p) => p.does || p.plays || p.sit); const said = {}; for (const p of near) if (p.does) said[p.does] = (said[p.does] ?? 0) + 1;
        const e = near.filter((p) => { const f = G.walker.on.floor(p.p); return Math.abs(p.p.length() - p.p.clone().normalize().multiplyScalar(1).length() * f) > 0.35 && Math.abs(G.walker.on.height(p.p) - f) > 0.35; });
        return { near: near.length, own: own.length, busy: busy.length, said, floating: e.length, all: S.people.length };
      }, id);
      ok(`${id}: a dozen or more at the heart are busy with something`, r?.busy >= 12); ok(`${id}: most of those at the heart are ${id}`, r?.own > r?.near * 0.6);
    }
    if (part('boon')) {
      const r = await go('boon', async (id) => {
        const { BOONS } = await import('/src/universe/enclave-boons.ts'), b = BOONS[id], k = kin() ?? (G.save.purse.kin = { mind: {}, boosts: {}, plots: {}, lost: {}, said: {}, last: {} }), P = G.save.purse, L = G.law, out = {};
        const was = k.mind[id] ?? 0; k.mind[id] = 0; await ask(b.by); out.stranger = [...document.querySelectorAll('.talk button')].find((e) => e.innerText.includes(b.label))?.disabled; await bye();
        k.mind[id] = 20; (k.said[id] ??= []).push('gift'); P.credits = 20000; await run(1); out.toasts = toasts(); P.pack.pearl = 4; const c0 = P.credits, at = G.walker.pos.clone();
        if (['dark', 'name', 'ferry', 'root'].includes(b.id)) { L.report('murder', G.walker.pos.clone()); L.report('assault', G.walker.pos.clone(), 3); L.update(30, L.time ?? 0, G.walker.pos); if (!L.level) { L.score = 6; L.level = 3; L.state = 'looking'; } out.level = L.level; }
        G.armed.kit.safe = true; G.armed.kit.hull = 50; const hull = G.armed.kit.hull; out.lines = await ask(b.by); if (!(await pick(b.label.slice(0, 18)))) return { ...out, bad: 'not on the counter' }; const opt = lines(); out.opt = opt.slice(3); await tap('Digit1'); await run(0.4); out.after = lines()[2]; await bye(); await run(1.2);
        out.paid = c0 - P.credits; out.level2 = L.level; out.warrant = !!L.warrant; out.moved = Math.round(G.walker.pos.distanceTo(at)); out.up = Math.round(G.walker.pos.length() - at.length()); out.edge = G.armed.kit.edge; out.mum = L.mum; out.hull = [hull, G.armed.kit.hull];
        out.worked = { ferry: out.moved > 60 && !out.level2, temper: out.edge > 1.3, sling: out.up > 8, cloth: out.paid < 0, dark: !out.level2, root: !out.level2 && G.armed.kit.hull > 50, hush: L.mum === true, name: !out.level2 && !out.warrant }[b.id];
        L.clear(); G.armed.kit.safe = false; k.mind[id] = was; if (b.id === 'sling') await until(() => G.walker.grounded, 20); if (G.walker.pos.distanceTo(at) > 30) { stand(at, new V(1, 0, 0)); await until(() => Q()?.ready, 30); await run(1); } return out;
      }, id);
      ok(`${id}: strangers are not offered the favour`, r?.stranger === true); ok(`${id}: the favour does what it says`, !!r?.worked);
    }
    if (part('ask')) for (const n of [0, 1]) {
      const r = await go(`ask ${id} ${n}`, async ([id, n]) => {
        const f = ASKS.filter((a) => a.people === id)[n], P = G.save.purse, log = [], X = E().asks; P.credits += 1000; const c0 = P.credits, m0 = kin()?.mind[id] ?? 0; const h = Q().heart.clone();
        log.push((await ask(f.from))[2]); if (!(await pick('anything I can do'))) return ['not asked', lines()]; await pick('I will do it'); await bye(); await run(0.3); log.push(document.querySelector('.hud-goal')?.innerText);
        for (let guard = 0; guard < 12 && P.town.open.some((e) => e.id === f.id); guard++) {
          const l = X.live.find((q) => q.f.id === f.id), s = l.f.steps[l.step];
          if (s.do === 'talk' || s.do === 'bring') {
            if (s.do === 'bring') G.save.purse.pack[s.item] = (G.save.purse.pack[s.item] ?? 0) + s.n;
            if (G.walker.pos.distanceTo(h) > 90) { stand(h.clone(), new V(1, 0, 0)); await until(() => Q()?.ready, 30); await run(1); }
            await ask(s.to === 'giver' ? f.from : s.to); if (!(await pick(s.do === 'bring' ? 'Hand over' : 'I am here about'))) return ['no such talk', s, lines(), log]; log.push(lines()[2]); if (s.pick) { await pick(s.pick[0].label.slice(0, 14).replace(/[?.]/g, '.')); log.push(lines()[2]); } await pick('Go on'); if (!P.town.open.some((e) => e.id === f.id)) log.push(lines()[2]); await bye();
          } else {
            if (l.spots.length < (s.n ?? 1)) log.push(`only ${l.spots.length} of ${s.n} places`);
            for (const [i, p] of [...l.spots].entries()) { if (l.e.got.includes(i)) continue; for (const way of [[0.3, 0.2, 0.9], [-0.9, 0.1, -0.3], [0.8, -0.5, -0.4], [-0.2, 0.7, 0.5]]) { const e = level(new V(...way), p), q = p.clone().addScaledVector(e, 4); stand(q, e.clone().negate()); await run(0.3); if (await walk(p, 1.6, 4)) break; } if (s.do === 'act') { face(p); await run(0.1); if (!i) log.push(prompts()); await keep('KeyE', s.hold + 0.4); } await run(0.2); }
            const now = X.live.find((q) => q.f.id === f.id); if (now && now.step === l.step) return ['stuck', s.do, l.e.got, log, where(l.spots.at(-1))]; log.push(document.querySelector('.hud-read')?.innerText?.slice(0, 90)); await bye();
          }
          await run(0.2);
        }
        return { done: P.town.done.includes(f.id), paid: P.credits - c0, mind: [m0, kin().mind[id]], said: kin().said[id], log };
      }, [id, n]);
      ok(`${id}: side job ${n + 1} from first word to last`, r?.done);
    }
    if (part('harm')) {
      const r = await go('harm', async (id) => {
        /* The police shoot back by now. That is their part, tried in law.mjs: here they are kept off so that the quarter can be asked what it thinks. */ G.armed.kit.safe = true; const calm = () => { if (G.law.level || G.law.calls) G.law.clear(); }; await bye(); const s = Q().stands.find((x) => x.q.shop && !x.q.elder), key = `${Q().key}/${s.q.id}`; kin(); await before(s.q.id); await arm('sidearm'); const m0 = kin()?.mind[id] ?? 0; for (let n = 0; n < 90 && G.locals.people && !G.locals.people.felt(s.id)?.dead; n++) { calm(); const h = G.locals.people.felt(s.id), p = h ? h.pos : s.pos; ; const at = p.clone(); if (h?.stage === 'lie') at.addScaledVector(level(new V(Math.cos(n * 2.4), Math.sin(n * 1.7), Math.sin(n * 2.4)), p), (n % 4) * 0.25); face(at.setLength(p.length() + (h ? (h.stage === 'lie' ? 0.12 : 0.2 + (n % 3) * 0.25) : 1.2))); await run(0.12); await tap('Mouse0'); await run(0.25); if (n % 6 === 5) { await tap('KeyR'); await run(2); const h = G.locals.people.felt(s.id); if (h) { const e = level(G.walker.pos.clone().sub(h.pos), h.pos); stand(h.pos.clone().addScaledVector(e, 1.6), e.negate()); await run(0.4); } } } await run(1); if (G.armed.drawn) await tap('KeyQ');
        const m1 = kin().mind[id], t = toasts(), other = Q().stands.find((x) => x.q !== s.q && !x.q.elder); calm(); const refused = await ask(other.q.id); await bye(); const el = Q().stands.find((x) => x.q.elder); G.save.purse.credits = 9000; const a = await ask(el.q.id); await pick('amends'); const pardon = lines(); await bye(); calm(); G.armed.kit.safe = false;
        return { at: where(el.pos), hit: G.locals.people.felt(s.id) && [G.locals.people.felt(s.id).harm, G.locals.people.felt(s.id).dead], mind: [m0, m1, kin().mind[id]], lost: kin().lost[key], t, refused, a, pardon };
      }, id);
      ok(`${id}: they mind, refuse to trade, and can be paid to let it go`, r?.mind[1] < -30 && r.refused.length < 6 && r.mind[2] === -6);
      await look(`${id}-harm`);
    }
  }
  done();
};
