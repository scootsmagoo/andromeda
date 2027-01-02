// Draws a gun everywhere one can be drawn, uses it, and travels every way there is. Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/murder.mjs [station spots home ranks travel]
import { play } from './lib/play.mjs';
export default async (page, shot, base, args = []) => {
  const { go, look, ok, done } = await play(page, shot, base), want = (n) => !args.length || args.includes(n);
  await page.evaluate(() => {
    window.dock = async () => { const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'); if (!G.locals.stations.length) { const s = starsNear(G.world.sys.star.pos, 400).find((q) => generateSystem(q).civ.stations.length); G.arrive(s, -1); await run(0.5); } const m = G.locals.marks.find((q) => q.station && q.key !== 'flag'); if (!m) return 'no station'; G.travel(m.key, 'appear'); await run(1); await tap('KeyE'); await until((g) => g.mode === 'foot' && g.locals.people?.folk.length > 8, 20); await run(1); return G.mode; };
    /** Shoots whoever is nearest until they stop having a say in it. */
    window.kill = async (pick, id = 'carbine', secs = 8) => {
      const W = G.walker, f = pick(G.locals.people.folk); if (!f) return 'nobody';
      const at = () => (f.hit?.pos ?? f.p).clone().add(new V(0, f.hit && f.hit.stage !== 'back' ? 0.15 : 1.25, 0)), p = f.p.clone();
      // Somewhere there is a clear line from.
      for (const [a, k] of [[0, 3.5], [0, 2.2], [0.8, 3], [-0.8, 3], [1.6, 3], [-1.6, 3], [3.1, 3]]) { const q = f.p.clone().addScaledVector(f.face.clone().applyAxisAngle(new V(0, 1, 0), a), k), was = q.clone(); W.on.collide(q, 0.5); if (q.distanceTo(was) < 0.05) { p.copy(q); break; } }
      stand(p, f.p.clone().sub(p).normalize()); await run(0.1); await arm(id); await run(0.4);
      G.input.fake('Mouse0', true); let t = 0; while (!f.hit?.dead && t < secs) { face(at()); await run(0.1); t += 0.1; } G.input.fake('Mouse0', false);
      return { dead: !!f.hit?.dead, down: !!f.hit, harm: F(f.hit?.harm ?? 0), t: F(t), off: F(p.distanceTo(W.pos)), scale: f.scale };
    };
    window.crowdly = () => { const l = G.locals.people.folk; return { all: l.length, down: l.filter((f) => f.hit).length, dead: l.filter((f) => f.hit?.dead).length, scared: l.filter((f) => f.fear > 0).length }; };
  });
  if (want('station')) {
    const where = await go('dock', () => dock()); ok('in a station', where === 'foot');
    const q = await go('Q', async () => { await tap('KeyQ'); await run(0.3); return [G.armed.drawn, toasts()]; }); ok('a gun can be drawn in a station', q?.[0]);
    const k = await go('kill', () => kill((l) => l.find((f) => f.path && f.here && f.scale > 0.9))); ok('and somebody killed with it', k?.dead);
    const c = await go('panic', async () => { await run(0.7); return crowdly(); }); ok('which frightens the rest', c?.scared > 0); await look('station-kill');
    const s = await go('keeper', () => kill((l) => l.find((f) => !f.path && f.here))); ok('shopkeepers too, or at least down behind the counter', s?.down); await run2(go); await look('station-keeper');
    const b = await go('bomb', async () => { const l = G.locals.people.folk.filter((f) => f.path && f.here && !f.hit), p = l[0].p.clone(); stand(p.clone().addScaledVector(l[0].face, 9), l[0].face.clone().negate()); await arm('breacher'); await shoot(() => l[0].p.clone(), 1.2); await run(0.6); return [G.armed.kit.current, crowdly(), toasts()]; }); ok('explosives work', b?.[1].down > 0); await look('station-bomb');
    await go('fine', async () => { await run(5); return toasts(); });
    const n = await go('leave', async () => { G.board(); await run(0.5); await tap('KeyE'); await until((g) => g.mode === 'foot' && g.locals.people?.folk.length > 8, 20); return crowdly(); }); ok('everybody is back after leaving', n?.dead === 0);
  }
  if (want('spots')) {
    if ((await go('dock again', () => (G.mode === 'foot' ? 'foot' : dock()))) === 'foot') {
      const q = await go('mid-conversation', async () => { const c = G.locals.people.clerks.find((k) => k.who); stand(c.post.front.clone(), c.post.pos.clone().sub(c.post.front).normalize()); await run(0.3); await tap('KeyE'); await run(0.4); const open = G.talk.isOpen; await tap('KeyQ'); await run(0.4); return [open, G.talk.isOpen, G.armed.drawn]; }); ok('drawing ends a conversation', q?.[0] && !q[1] && q[2]);
      const c = await go('cheat in a station', async () => { const p = G.walker.pos.clone(), on = G.walker.on.station, l = G.cheats.run('deathstar'); await run(0.5); return { l, mode: G.mode, stayed: G.walker.on.station === on && G.walker.pos.distanceTo(p) < 1, away: F(G.command.moon.gap(G.flight.pos) / 1000) }; }); ok('the cheat leaves you where you stand', c?.stayed); await look('spots-station');
    }
    const g = await go('to the ground', async () => { if (G.walker) G.board(); const m = G.locals.marks.find((q) => q.key[0] === 'c') ?? G.locals.marks.find((q) => q.key[0] === 'p' && !q.body.giant); G.travel(m.key, 'appear'); await run(2); if (G.flight.mode === 'fly' && G.mode === 'ship') { await tap('KeyL'); await until((k) => k.flight.mode === 'landed', 40); } return [m.key, m.name, G.mode, G.flight.mode]; });
    if (g?.[2] === 'foot' || g?.[3] === 'landed') {
      const c = await go('cheat on foot', async () => { if (G.mode !== 'foot') { await tap('KeyE'); await until((k) => k.mode === 'foot', 10); } const p = G.walker.pos.clone(), l = G.cheats.run('deathstar'); await run(0.5); return { l, mode: G.mode, stayed: G.walker?.pos.distanceTo(p) < 2, away: F(G.command.moon.gap(G.flight.pos) / 1000) }; }); ok('nor from under open sky', c?.stayed); await look('spots-sky');
      const r = await go('rover', async () => { const W = G.walker, R = G.field.layers.find((l) => l.id === 'rover'); stand(W.pos.clone().add(new V(30, 0, 0)), new V(0, 0, 1)); await run(0.5); await tap('KeyL'); await until(() => R.mode === 'out', 20); await run(4); const s = R.sim; if (!s) return ['no rover', R.mode]; stand(new V(-2.1, -0.5, -0.5).applyQuaternion(s.quat).add(s.pos), new V(0, 0, -1).applyQuaternion(s.quat)); face(s.pos); await run(0.3); await tap('KeyE'); await run(1); const on = !!G.mount; await tap('KeyQ'); await run(0.5); return [on, !!G.mount, G.armed.drawn]; }); ok('the rover keeps its roof gun on the same key', r?.[0] === true && r[1]); await look('spots-rover');
    }
  }
  if (want('home')) {
    const h = await go('home', async () => { if (G.walker) G.board(); G.flight.takeoff(); await until((g) => g.flight.mode === 'fly', 30); G.flight.throttle = 0; G.goAft(); await run(0.6); await tap('KeyQ'); await run(0.4); const on = G.armed.drawn, n = G.armed.status.rounds; await keep('Mouse0', 0.4); return [G.cabin.inside, on, n, G.armed.status.rounds]; });
    ok('a gun works in your own ship', h?.[1] && h[3] < h[2]); await look('home');
    await go('back', async () => { G.board(); await run(0.2); return G.mode; });
  }
  if (want('ranks') || want('travel')) {
    const c = await go('cheat', async () => { const s = G.world.sys.star.seed, p = G.flight.pos.clone(), l = G.cheats.run('deathstar'); await run(0.5); const m = G.command.moon; return { l, mode: G.mode, moved: F(G.flight.pos.distanceTo(p)), same: s === G.world.sys.star.seed, away: F(m.gap(G.flight.pos) / 1000), front: F(m.centre.clone().sub(G.camPos).normalize().dot(new V(0, 0, -1).applyQuaternion(G.camQuat))) }; });
    ok('the death star comes to the player', c?.same && c.mode === 'ship' && c.away < 80 && c.front > 0.6); await look('arrives');
    const b = await go('aboard', async () => { G.travel('flag', 'appear'); await run(1); await tap('KeyE'); await until((g) => g.mode === 'foot', 20); await until(() => G.command.ship.complete, 200); await run(1); return [G.mode, G.aboard]; }); ok('and can be boarded from the list', b?.[1]);
  }
  if (want('ranks')) {
    const k = await go('officer', () => kill((l) => l.find((f) => f.path && !f.plated && f.here && !f.path.post))); ok('officers can be shot', k?.dead); await run2(go); await look('officer');
    const t = await go('trooper', async () => { const f = G.locals.people.folk.find((q) => q.plated && !q.hit); return f ? kill(() => f) : 'none'; }); ok('and men in armour', t?.dead); await run2(go); await look('trooper');
    const r = await go('ranks', async () => { const s = G.command.ship; G.ride(s.lifts.find((l) => l.zone === 'citadel')); await run(1.5); const R = s.ranks(), L = R.legion, o = R.at, c = L.muster.cohorts[0], q = L.spot(Math.floor(c.files / 2) * c.ranks, new V()).add(o); window.Q0 = q;
      const front = L.list[Math.floor(c.files / 2) * c.ranks], out = new V(-Math.sin(front.ry), 0, -Math.cos(front.ry)); stand(q.clone().addScaledVector(out, 7), out.clone().negate()); await run(0.3); await arm('carbine'); await shoot(() => q.clone().add(new V(0, 1.2, 0)), 2.5); return { zone: s.zone, fallen: L.fallen, n: L.count }; }); ok('the ranks fall when shot', r?.fallen > 0); await run2(go); await look('ranks');
    const x = await go('blast', async () => { await arm('breacher'); await shoot(() => Q0.clone().add(new V(3, 0.6, 0)), 3); await run(1); return [G.armed.kit.current, G.command.ship.ranks().legion.fallen]; }); ok('and go over together when blown up', x?.[1] > r?.fallen + 2); await look('blast');
    const n = await go('relieved', async () => { const L = G.command.ship.ranks().legion; G.board(); await run(0.5); return L.fallen; }); ok('new ones by the time you are back', n === 0);
  }
  if (want('travel')) {
    await go('chair', async () => { if (!G.walker) { await tap('KeyE'); await until((g) => g.mode === 'foot', 20); } G.ride(G.command.ship.lifts.find((l) => l.zone === 'bridge')); await run(0.5); G.takeChair(); await run(0.3); return G.mode; });
    const hopTo = (n, pick) => go(n, async (src) => { const m = eval(src)(G.locals.marks); if (!m) return 'none'; const near = () => F((G.command.ship.pos.distanceTo(m.pos) - m.radius) / 1000), was = near(); document.querySelectorAll('.hud-toast').forEach((e) => e.remove()); G.travel(m.key, 'appear'); await run(0.3); const one = near(); G.travel(m.key, 'appear'); await run(0.3); return { to: m.name, was, one, two: near(), mode: G.mode, said: toasts() }; }, pick.toString());
    for (const [n, f] of [['world', (l) => l.find((m) => m.key === 'p1')], ['station', (l) => l.find((m) => m.station && m.key !== 'flag')], ['city', (l) => l.find((m) => m.city)]]) { const r = await hopTo(n, f); if (r !== 'none') ok(`appears at a ${n}, twice, from close by`, r?.mode === 'helm' && !r.said.length); await look(`helm-${n}`); }
    const w = await go('warp close', async () => { const m = G.flight.target; G.travel(m.key, 'warp'); await run(0.2); const a = G.mode; await until((g) => g.mode === 'helm', 20); return [a, G.mode, toasts()]; }); ok('warps from close by as well', w?.[0] === 'warp' && w[1] === 'helm');
    const o = await go('other star', async () => { const { starsNear } = await import('/src/universe/galaxy.ts'), s = starsNear(G.world.sys.star.pos, 40).find((q) => q.seed !== G.world.sys.star.seed); G.travel('p0', 'appear', s); await run(0.5); return [G.mode, G.world.sys.star.seed === s.seed, G.flight.target?.name]; }); ok('and to another star at once', o?.[0] === 'helm' && o[1]); await look('helm-star');
    const a = await go('alone', async () => { const m = G.locals.marks.find((q) => q.station && q.key !== 'flag') ?? G.locals.marks.find((q) => !q.body.giant && q.key[0] === 'p'); const p = G.command.ship.pos.clone(); G.travel(m.key, 'alone'); await run(2); return { mode: G.mode, fm: G.flight.mode, to: m.name, gap: F(G.flight.pos.distanceTo(m.pos) / 1000), stayed: G.command.ship.pos.distanceTo(p) < 50e3 }; }); ok('or alone in your own ship', a?.mode === 'ship' && a.stayed);
  }
  done();
};
const run2 = (go) => go('settle', async () => { await run(1.6); return 1; });
