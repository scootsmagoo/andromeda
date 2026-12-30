// Breaks the law with the keys and plays every ending. Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/law.mjs [part ...]
// Parts: beat fine witness chase stun jail pay work pick force down hide clothes fight five night. Without any, all of them. STYLE: brass clean patched crystal organic. SUN: sine of its height.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), want = (p) => !args.length || args.includes(p), style = process.env.STYLE ?? 'brass';
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 500)); });
  await page.evaluate(async () => {
    const { FACTIONS } = await import('/src/universe/civ.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { CityLayout } = await import('/src/universe/citylayout.ts'), { Terrain } = await import('/src/universe/terrain.ts'), { precinctPlan } = await import('/src/universe/civic/precinct.ts'), { PURPOSES } = await import('/src/universe/character.ts');
    window.L = G.law; window.W = () => G.field.layers.find((l) => l.custody); window.crew = () => [...(W()?.crew.values() ?? [])];
    window.town = async (style, sun = 0.5, least = 0) => {
      for (const Q of FACTIONS.filter((q) => q.style === style)) for (const s of starsNear(Q.seat, 90).slice(0, 8)) for (const [i, d] of generateSystem(s).planets.entries()) {
        if (!d.cities?.length || d.type === 'city') continue;
        const lay = new CityLayout(new Terrain(d), Q.style);
        for (const c of lay.terrain.cities) {
          const S = lay.scheme({ ...lay.toCell(c.x, c.y, c.z), site: c }); if (!S.civic.precinct || PURPOSES[S.purpose].order < least) continue;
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
    window.state = () => ({ level: L.level, state: L.state, score: F(L.score), crew: crew().filter((o) => o.g.state !== 'down').length, near: F(Math.min(999, ...crew().filter((o) => o.g.state !== 'down').map((o) => o.g.pos.distanceTo(W().at))), 1), toasts: toasts().slice(-3), hull: F(G.armed.kit.hull), room: !!G.field.inside, mode: G.mode });
    window.reset = async () => { await until(() => L.dark === 0 && (L.state !== 'arrest' || G.field.inside), 15); if (G.talk.isOpen) await tap('Escape'); if (G.field.inside) { W().room = null; G.field.leave(); await run(0.3); } G.armed.kit.heal(); G.armed.kit.give('sidearm'); G.armed.kit.current ??= 'sidearm'; if (G.armed.drawn) await tap('KeyQ'); G.save.purse.credits = 5000; const s = L.store(); s.warrants = {}; s.held = null; L.state = 'calm'; L.clear(); W().close(); await street(); await run(2); };
    /** Puts an officer in the street ahead, for scripts that cannot wait for one to walk by. */
    window.officer = async (d = 9) => { for (let i = 0; i < 60 && !crew().some((o) => o.g.state !== 'down' && !o.home); i++) await run(0.5); const o = crew().find((q) => q.g.state !== 'down' && !q.home) ?? crew().find((q) => q.g.state !== 'down'); if (!o) return null; const w = W(), a = w.arena, f = a.inDir(G.walker.facing.clone(), new V()).setY(0).normalize(); for (const [k, q] of [[0, o], [1, o.mate]]) if (q) { q.g.pos.copy(w.at).addScaledVector(f, d).add(new V(k * 0.9, 0, 0)); a.collide(q.g.pos, 0.4); q.g.pos.y = a.floor(q.g.pos.x, q.g.pos.y + 2, q.g.pos.z) ?? q.g.pos.y; w.fight.halt(q.g); q.g.face.copy(f).negate(); } await run(0.1); return o; };
    window.lines = () => [document.querySelector('.talk b')?.textContent, document.querySelector('.talk-line')?.textContent, ...[...document.querySelectorAll('.talk button')].map((b) => b.innerText.replace(/\n/g, ' '))];
    window.choose = async (re) => { const n = [...document.querySelectorAll('.talk button')].findIndex((b) => re.test(b.innerText)); if (n < 0) return false; await tap(`Digit${n + 1}`); await run(0.2); return true; };
    window.crime = async (...a) => { L.report(a[0], G.outdoors.near, a[1]); await until(() => L.level > 0, 8); };
    window.at = (o) => W().arena.outTo(o.g.pos.clone().setY(o.g.pos.y + 1.2), new V());
    window.jail = async () => { await crime('assault', 3); if (!L.level) return 'nobody saw'; W().custody.arrest(G.outdoors); return until(() => G.field.inside && L.dark === 0, 12); };
    window.goto = async (x, z, near = 0.4, max = 20) => walk(new V(x, 0, z), near, max);
  });
  const t = await go('town', ([s, sun]) => town(s, sun), [style, +(process.env.SUN ?? 0.5)]); ok('on foot in a town with a precinct', t?.mode === 'foot' && t.law?.[0]);
  if (t?.mode !== 'foot') return done();
  if (want('beat')) {
    const b = await go('beat', async () => { await run(8); return { ...state(), posts: crew().map((o) => [o.post, F(o.g.pos.distanceTo(W().at), 0), o.g.name]) }; }); ok('officers are about when nothing is wrong', b?.crew > 0); await look(`beat-${style}`);
    await go('to one', async () => { await street(); const o = await officer(4.2); if (o) face(at(o)); G.walker.third = G.save.third = false; return o && [o.g.name, F(o.g.pos.y - W().at.y)]; }); await look(`pair-${style}`);
    await go('word', async () => { const o = crew().find((q) => q.g.state !== 'down'); await officer(1.6); await run(0.3); await tap('KeyE'); await run(0.4); return lines(); }); await look(`talk-${style}`); await go('bye', async () => { await choose(/Goodbye/); return state(); });
  }
  if (want('fine')) {
    await go('reset', () => reset()); const f = await go('fine by standing still', async () => { await officer(9); await crime('theft', 1); const a = state(), c = G.save.purse.credits; const t = await until(() => L.level === 0, 30); return { a, t, paid: c - G.save.purse.credits, ...state() }; });
    ok('a small thing is level 1', f?.a.level === 1); ok('and standing still is a fine and no more', f?.paid > 0 && f.level === 0 && !f.room);
    const p = await go('fine by talking', async () => { await reset(); await officer(5); await crime('theft', 1); await until(() => crew().some((o) => o.g.pos.distanceTo(W().at) < 3.4), 10); await tap('KeyE'); await run(0.2); const l = lines(); const c = G.save.purse.credits; const had = await choose(/Pay \d/); return { l, had, paid: c - G.save.purse.credits, ...state() }; }); ok('or E, and pay', p?.paid > 0 && p.level === 0);
  }
  if (want('witness')) {
    const w = await go('witness', async () => { await reset(); for (const o of crew()) W().drop(W().fight, o.g); W().next = 99; const f = G.locals.people.folk.filter((q) => q.here > 0.5 && q.scale > 0.85).sort((a, b) => a.p.distanceTo(G.walker.pos) - b.p.distanceTo(G.walker.pos))[0]; if (!f) return 'nobody'; stand(f.p.clone().addScaledVector(f.face, 3), f.face.clone().negate()); await run(0.4); W().next = 99; L.report('assault', G.outdoors.near); const a = [L.calls, L.level, W().told.length]; face(f.p.clone()); return a; });
    ok('without an officer it takes somebody to tell', w?.[0] > 0 && w[1] === 0); await look('witness');
    const x = await go('told', async () => { const t = await until(() => L.level > 0, 14); return [t, state()]; }); ok('and after a few seconds they do', x?.[1]?.level === 1);
  }
  if (want('chase')) {
    const c = await go('run from two', async () => { await reset(); await officer(12); await crime('assault', 2.5); const a = state(), p = G.walker.pos.clone(), away = spot(O.lot[1] + 2.5, O.lot[2] - 200); face(away); G.input.fake('KeyW', true); G.input.fake('ShiftLeft', true); let zaps = 0; const f = W().fight, arc = f.view.arc.bind(f.view); f.view.arc = (...q) => { zaps++; arc(...q); }; await run(9, 1 / 30, () => { face(away); G.walker.pitch = 0; }); G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); return { a, zaps, went: F(G.walker.pos.distanceTo(p), 0), ...state() }; });
    ok('level 2 comes running', c?.a.level === 2); ok('and stuns whoever runs', c?.zaps > 0); await look('chase');
  }
  if (want('stun')) {
    const s = await go('stand about armed', async () => { await reset(); await officer(8); await arm('sidearm'); await crime('assault', 2.5); G.walker.third = true; let zaps = 0; const f = W().fight, arc = f.view.arc.bind(f.view); f.view.arc = (...q) => { zaps++; arc(...q); }; const t = await until(() => zaps > 0, 12); return { t, zaps, ...state() }; }); await look('stun');
    const g = await go('held', async () => { const t = await until(() => L.state === 'arrest', 20); return [t, state(), L.dark]; }); ok('and then hands', g?.[1]?.state === 'arrest');
    const j = await go('cell', async () => { const t = await until(() => G.field.inside && L.dark === 0, 10); return [t, state(), G.walker.pos.toArray().map((v) => F(v)), G.armed.kit.owned, L.store().held]; }); ok('and a cell, without weapons', j?.[1]?.room && j[3].length === 0 && j[4]?.arms.length > 0);
  }
  if (want('jail')) {
    await go('jail', async () => { await reset(); return jail(); }); await go('cell', async () => { stand(new V(-6.2, 0, -10.4), new V(1, 0, 0.35).normalize()); G.walker.third = false; await run(1.5); return state(); }); await look(`cell-${style}`);
    await go('sergeant', async () => { stand(new V(-2.2, 0, -10.3), new V(1, 0, 0)); await run(0.2); await tap('KeyE'); await run(6); return lines(); }); await look('sergeant');
  }
  if (want('pay')) { const p = await go('pay', async () => { if (!G.field.inside) { await reset(); await jail(); } if (!G.talk.isOpen) { stand(new V(-2.2, 0, -10.3), new V(1, 0, 0)); await run(0.2); await tap('KeyE'); await run(0.3); } const c = G.save.purse.credits; const y = await choose(/Pay \d/); await until(() => !G.field.inside && L.dark === 0, 10); return { y, paid: c - G.save.purse.credits, arms: G.armed.kit.owned, ...state(), from: F(G.walker.pos.distanceTo(spot(...PLAN.foot))) }; }); ok('paid, out on the steps, armed', p?.paid > 0 && !p.room && p.arms.length > 0 && p.level === 0 && p.from < 4); }
  if (want('serve')) { const p = await go('serve', async () => { await reset(); await jail(); stand(new V(-5.8, 0, -8.6), new V(-1, 0, 0)); await run(0.3); const c = G.save.purse.clock; await keep('KeyE', 1.6); await until(() => !G.field.inside && L.dark === 0, 10); return { clock: F(G.save.purse.clock - c), arms: G.armed.kit.owned, ...state() }; }); ok('served', p?.clock > 40 && !p.room && p.arms.length > 0); }
  if (want('work')) {
    const p = await go('work', async () => { await reset(); await jail(); stand(new V(-2.2, 0, -10.3), new V(1, 0, 0)); await run(0.2); await tap('KeyE'); await run(0.3); await choose(/work/); await until(() => !G.field.inside && L.dark === 0, 10); const w = W().custody.work; face(w.at[0]); return { left: w?.left.length, held: L.store().held, ...state() }; }); ok('sent out to work', p?.left === 3); await look('work');
    const d = await go('done', async () => { for (let i = 0; i < 3; i++) { const w = W().custody.work, q = w.at[w.left[0]]; stand(q, new V(1, 0, 0)); await run(0.3); await keep('KeyE', 2.4); } await run(0.5); return { ...state(), arms: G.armed.kit.owned, held: L.store().held, warrants: Object.keys(L.store().warrants).length }; }); ok('and square again when it is done', d?.arms.length > 0 && !d.held && !d.warrants);
  }
  if (want('pick')) {
    const p = await go('pick the lock', async () => { await reset(); await jail(); stand(new V(-2.3, 0, -8.6), new V(1, 0, 0)); await run(0.2); const pr = prompts(); await tap('KeyE'); let n = 0; for (let i = 0; i < 900 && G.touch.ring; i++) { const r = G.touch.ring; await run(1 / 30); if (G.touch.ring && r.hits?.()) { await tap('KeyE'); n++; } if (i > 300 && G.touch.lock) { const l = G.touch.lock; G.touch.stop(); l.won(); } } return { pr, n, open: G.field.inside.deck.want[0], ...state() }; }); ok('the cell can be opened', p?.open === 1); await look('open');
    const l = await go('locker', async () => { await walk(new V(-0.9, 0, -8.5), 0.4, 6); for (const [x, z] of [[0, -4.6], [0, -1.6], [2.6, 1], [6.4, 1], [7, -0.4]]) await walk(new V(x, 0, z), 0.5, 10); await run(0.1); const pr = prompts(); await keep('KeyE', 1.9); return { pr, free: G.field.inside.free, arms: G.armed.kit.owned, held: L.store().held, ...state() }; }); ok('weapons out of the locker', l?.arms.length > 0 && !l.held); await look('locker');
    const o = await go('out', async () => { G.armed.kit.safe = true; for (const [x, z] of [[6.4, 2.4], [6.6, 6], [0, 8.3]]) await walk(new V(x, 0, z), 0.6, 10); await tap('KeyE'); await run(0.6); G.armed.kit.safe = false; return state(); }); ok('out of the front door, wanted at 3', o?.level >= 3 && !o.room); await go('after', async () => { await run(6); return state(); }); await look('escaped');
  }
  if (want('force')) { const p = await go('force the door', async () => { await reset(); await jail(); stand(new V(-2.4, 0, -7.75), new V(1, 0, 0)); await run(0.2); const pr = prompts(); await keep('KeyE', 3.6); await run(0.6); return { pr, ...state(), free: G.field.inside.free }; }); ok('and everybody hears', p?.free); await look('riot');
    const g = await go('walked back', async () => { const n = L.store().served, t = await until(() => L.store().served > n && L.dark === 0, 30); return { t, locked: G.field.inside?.locked, ...state() }; }); ok('without a gun they walk you back', g?.locked);
    const d = await go('down in there', async () => { await keep('KeyE', 0.1); stand(new V(-2.4, 0, -7.75), new V(1, 0, 0)); await run(0.2); await keep('KeyE', 3.6); G.armed.take('sidearm'); await arm('sidearm'); const t = await until(() => G.mode === 'dead', 60, () => { G.armed.kit.shield = 0; G.walker.pos.set(0, 0, -7.75); }); const u = await until(() => G.mode === 'foot' && L.dark === 0 && G.field.inside?.locked, 20); return { t, u, ...state() }; }); ok('beaten in there is back in the cell', d?.room && typeof d.t === 'number' && typeof d.u === 'number'); }
  if (want('down')) { const d = await go('shot down in the street', async () => { await reset(); await arm('sidearm'); await crime('murder', 3); G.armed.kit.shield = 0; G.armed.kit.hull = 20; const a = state(), t = await until(() => G.mode === 'dead', 60, () => { G.armed.kit.shield = 0; }); const u = await until(() => G.field.inside && L.dark === 0 && G.mode === 'foot', 25); return { a, t, u, ...state(), arms: G.armed.kit.owned }; }); ok('dying to them is being arrested', d?.room && d.state === 'arrest' && d.mode === 'foot'); }
  if (want('hide')) { const h = await go('hide', async () => { await reset(); await officer(10); await crime('assault', 2.6); const a = state(); stand(spot(O.lot[1] + 2.5, O.lot[2] - 330), new V(1, 0, 0)); await run(4.5); const b = [state(), F(L.circle)]; const t = await until(() => L.level === 0, 90); return { a, b, t, w: L.store().warrants, ...state() }; }); ok('out of sight they search and give up', h?.b?.[0].state === 'search' && h.level === 0); ok('but it is on file', Object.keys(h?.w ?? {}).length === 1);
    const r = await go('recognised', async () => { await street(); const o = await officer(5); await run(3.5); return state(); }); ok('and an officer close by knows the face', r?.level > 0); }
  if (want('clothes')) { const c = await go('other clothes', async () => { await reset(); await crime('assault', 2.6); L.state = 'search'; const y = L.dressed(); await officer(5); await run(4); return { y, ...state() }; }); ok('other clothes do', c?.y && c.level === 0); }
  if (want('fight')) {
    const f = await go('level 3', async () => { await reset(); await officer(14); await arm('carbine'); G.armed.kit.safe = true; await crime('murder', 2.2); const a = state(); await run(10); G.walker.third = false; const o = crew().filter((q) => q.g.state !== 'down').sort((x, y) => x.g.pos.distanceTo(W().at) - y.g.pos.distanceTo(W().at))[0]; if (o) face(at(o)); return { a, ...state(), posts: crew().map((q) => `${q.post} ${q.g.state} ${F(q.g.pos.distanceTo(W().at), 0)}`), hot: W().hot }; }); ok('level 3 shoots', f?.hot && f.level >= 3); await look('three');
    const k = await go('shoot back', async () => { const n = crew().filter((o) => o.g.state === 'down').length; for (let i = 0; i < 6; i++) { const o = crew().filter((q) => q.g.state !== 'down').sort((x, y) => x.g.pos.distanceTo(W().at) - y.g.pos.distanceTo(W().at))[0]; if (o) { face(at(o)); await shoot(() => (o.g.state !== 'down' ? at(o) : null), 1.6); } else await run(1); } return { down: crew().filter((o) => o.g.state === 'down').length - n, ...state() }; }); ok('they can be shot', k?.down > 0); await look('shot');
    const s = await go('give up', async () => { G.armed.kit.safe = false; G.armed.kit.shield = 999; G.armed.kit.hull = 100; if (G.armed.drawn) await tap('KeyQ'); const t = await until(() => L.state === 'arrest' || G.mode === 'dead', 40, () => { G.armed.kit.hull = 100; }); return [t, state()]; }); ok('and still take a surrender', s?.[1]?.state === 'arrest');
  }
  if (want('five')) {
    const f = await go('level 5', async () => { await reset(); await arm('carbine'); G.armed.kit.safe = true; await crime('murder', 9); await run(26); const n = crew().filter((o) => o.g.state !== 'down').length; const o = crew().filter((q) => q.g.state !== 'down').sort((x, y) => (x.post === 'shield' ? 0 : 1) - (y.post === 'shield' ? 0 : 1) || x.g.pos.distanceTo(W().at) - y.g.pos.distanceTo(W().at))[0]; if (o) face(at(o)); return { n, ...state(), posts: crew().map((q) => `${q.post} ${q.g.state} ${F(q.g.pos.distanceTo(W().at), 0)}`) }; }); ok('level 5 fills the street, up to ten', f?.level === 5 && f.n > 5 && f.n <= 10); await look('five');
    const c = await go('cost', async () => { const t = performance.now(); G.world.draw = () => {}; for (let i = 0; i < 120; i++) G.step(1 / 60); return F((performance.now() - t) / 120); }); console.log('  ms a frame without drawing', c); await go('stop', () => { G.armed.kit.safe = false; });
  }
  if (want('desk')) { await go('desk', async () => { await reset(); const p = spot(PLAN.foot[0], PLAN.foot[1] - 0.5); stand(p, spot(PLAN.foot[0], PLAN.foot[1] - 9).sub(p).normalize()); await run(0.4); const pr = prompts(); await tap('KeyE'); await run(1.5); return { pr, ...state() }; }); await look(`lobby-${style}`); const d = await go('talk', async () => { await walk(new V(0, 0, 4.9), 0.5, 10); await tap('KeyE'); await run(0.3); return lines(); }); ok('a sergeant at the counter', d?.length > 2); await look('desk'); await go('leave', async () => { await choose(/Goodbye/); await walk(new V(0, 0, 8.6), 0.6, 8); await tap('KeyE'); await run(0.5); return state(); }); }
  done();
};
