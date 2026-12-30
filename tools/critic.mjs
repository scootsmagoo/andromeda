// Plays a town as somebody who has never seen it: down from space, out, and about on foot by what the screen says. Pictures all the way.
//   VW=1280 VH=720 STYLE=brass PURPOSE=harbour node tools/shot.mjs tools/critic.mjs [arrive map walk station crime rover ...]   WORLD=1 for a district of a city world, SUN height of the sun
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), want = (p) => !args.length || args.includes(p), E = process.env, tag = E.NAME ?? E.PURPOSE ?? 'town';
  const pic = (n) => look(`${tag}-${n}`);
  await page.evaluate(async () => {
    const { FACTIONS } = await import('/src/universe/civ.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { knownFor } = await import('/src/universe/civic/known.ts');
    /** Somewhere to start over a town of a style and purpose, and the way down by the ship's own pilot. */
    window.find = async (style, purpose, world, sun) => {
      for (const Q of FACTIONS.filter((q) => q.style === style)) for (const s of starsNear(Q.seat, 80).slice(0, 40)) for (const [i, d] of generateSystem(s).planets.entries()) {
        const c = world ? d.type === 'city' && {} : d.type !== 'city' && d.cities?.find((c) => c.radius > 1100 && knownFor({ ...c, faction: c.faction ?? Q.id }).id === purpose); if (!c) continue;
        if (G.world.sys.star.seed !== s.seed) G.arrive(s, i); await run(0.5); const b = G.world.planets[i], m = G.locals.marks.find((m) => m.body === b && (world ? !m.city && !m.station : m.city?.name === c.name)); if (!m) continue;
        window.M = m; window.B = b; hour(b, m.city ? new V(m.city.x, m.city.y, m.city.z) : G.ashore(b), sun); return { town: m.name, world: d.name, type: d.type, style: Q.style, r: m.city?.radius };
      }
      return 'none';
    };
    window.box = (q) => [...document.querySelectorAll(q)].filter((e) => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && e.textContent.trim() && e.offsetWidth; }).map((e) => { const r = e.getBoundingClientRect(); return { n: `${q} ${e.textContent.slice(0, 24)}`, l: r.left, t: r.top, r: r.right, b: r.bottom }; });
    /** What lies over what among the things on the screen. */
    window.clash = () => { const all = ['.hud-prompt', '.hud-hint', '.hud-toast', '.hud-goal', '.hud-place', '.hud-flight', '.hud-gauges', '.mini', '.wanted', '.talk', '.compass', '.dial.on', '.hud-force.on', '.hud-line', '.hud-bark.on', '.hud-read.on', '.hud-foe.on', '.hud-purse > b'].flatMap(box), out = []; all.forEach((a, i) => all.slice(i + 1).forEach((b) => { const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (w > 3 && h > 3) out.push(`${a.n} × ${b.n} ${Math.round(w)}x${Math.round(h)}`); })); return out; };
    window.said = new Set(); window.note = () => { const p = [...document.querySelectorAll('.hud-prompt span')].map((e) => e.textContent).join(' | '); if (p) said.add(p); for (const t of toasts()) said.add(`TOAST ${t}`); };
    window.heard = () => { const a = [...said]; said.clear(); return a; };
    /** Along the pink or gold line on the ground plan, holding W, as somebody following the map would. */
    window.follow = async (max = 60, rush = true) => { const g = G; let t = 0, stuck = 0, stops = 0, last = g.walker.pos.clone(); g.input.fake('KeyW', true); g.input.fake('ShiftLeft', rush);
      while (g.way.way && t < max && g.mode === 'foot') { const p = g.way.path, w = g.walker; let to = g.way.way.pos; if (p) { const q = (i) => new V(p.pts[i * 3], p.pts[i * 3 + 1], p.pts[i * 3 + 2]), n = p.pts.length / 3; let best = 1e9; for (let i = 0; i + 1 < n; i++) { const a = q(i), d = q(i + 1).sub(a), l = d.length() || 1, k = Math.max(0, Math.min(1, w.pos.clone().sub(a).dot(d) / l / l)), c = a.clone().addScaledVector(d, k), far = c.distanceTo(w.pos); if (far < best - 0.01) { best = far; to = far > 9 ? c : k * l + 9 < l || i + 2 >= n ? a.clone().addScaledVector(d, Math.min(1, k + 9 / l)) : q(i + 1).lerp(q(i + 2), 0.12); } } }
        face(to); w.pitch = 0; await run(0.25); t += 0.25; note(); if (w.pos.distanceTo(last) < 0.3) { if (++stuck > 3) { stops++; stuck = 0; await tap('Space'); g.input.fake(stops % 2 ? 'KeyA' : 'KeyD', true); await run(0.7); t += 0.7; g.input.fake('KeyA', false); g.input.fake('KeyD', false); } } else stuck = 0; last = w.pos.clone(); }
      g.input.fake('KeyW', false); g.input.fake('ShiftLeft', false); await run(0.1); return { t: F(t, 0), there: !g.way.way, stops, left: g.way.way ? F(g.way.way.pos.distanceTo(g.walker.pos), 0) : 0, heard: heard() }; };
    /** Picks a place from the list on the big map. */
    window.pickPlace = async (re) => { await tap('KeyM'); await run(0.3); const b = [...document.querySelectorAll('.cm-list button')], e = b.find((q) => new RegExp(re).test(q.textContent)); e?.click(); const r = [e?.textContent, b.map((q) => q.innerText.replace(/\n/g, ' / '))]; document.querySelector('.cm-close').click(); await run(0.3); return r; };
    window.cam = (yaw, pitch = 0) => { const w = G.walker; w.fwd.applyAxisAngle(w.pos.clone().normalize(), yaw); w.pitch = pitch; };
  });
  const f = await go('find', ([a, b, c, d]) => find(a, b, c, d), [E.STYLE ?? 'brass', E.PURPOSE ?? 'harbour', !!E.WORLD, +(E.SUN ?? 0.5)]); if (typeof f === 'string') return;
  if (want('arrive')) {
    await go('from orbit', async () => { G.travel(M.key, 'warp'); const t = await until(() => G.mode === 'ship' && G.flight.attached === B && G.flight.clear < 6000, 120); await run(1); return [t, F(G.flight.clear, 0), G.flight.mode, prompts(), toasts()]; }); await pic('1-down');
    await go('low', async () => { await until(() => G.mode === 'ship' && (G.flight.clear < 450 || G.flight.mode === 'landed'), 60); return [F(G.flight.clear, 0), prompts(), document.querySelector('.hud-banner')?.innerText, clash()]; }); await pic('2-low');
    await go('landed', async () => { const t = await until(() => G.flight.mode === 'landed', 60); await run(1.5); note(); return [t, G.flight.mode, heard(), document.querySelector('.hud-place')?.innerText, clash()]; }); await shotNow(page, shot, `${tag}-3-landed`);
  } else await go('put down', async () => { G.travel(M.key, 'appear'); await until(() => G.flight.mode === 'landed', 30); return G.flight.mode; });
  await go('out', async () => { if (G.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => G.mode === 'foot', 12); for (let i = 0; i < 12; i++) { await run(0.5); note(); } await until(() => !G.locals.city.busy && !w0().pool.pending, 10); return [G.mode, heard(), document.querySelector('.hud-place')?.innerText, document.querySelector('.hud-banner')?.innerText, clash()]; function w0() { return G.world; } });
  if (want('arrive')) { await pic('4-out'); await page.evaluate(() => { cam(Math.PI * 0.6); return run(0.5); }); await pic('5-round'); }
  if (want('map')) {
    const m = await go('map', async () => { await tap('KeyM'); await run(0.5); const k = [...document.querySelectorAll('.cm-list button')].map((e) => e.innerText.replace(/\n/g, ' / ')), l = document.querySelector('.cm-list').getBoundingClientRect(), y = document.querySelector('.cm-key').getBoundingClientRect(), s = document.querySelector('.cm-side').getBoundingClientRect(); return { k, list: [l.top, l.bottom].map(Math.round), key: [y.top, y.bottom].map(Math.round), side: [s.top, s.bottom].map(Math.round), twice: k.filter((a, i) => k.findIndex((b) => b.split(' / ')[0] === a.split(' / ')[0]) < i) }; }); void m;
    await page.waitForTimeout(400); await shotNow(page, shot, `${tag}-6-map`); await go('shut', () => { document.querySelector('.cm-close').click(); return run(0.3); });
    await go('places', async () => { await tap('KeyN'); await run(0.3); const r = [...document.querySelectorAll('.atlas-row')].map((e) => e.innerText.replace(/\n/g, ' / ')); return r.slice(0, 40); }); await shotNow(page, shot, `${tag}-7-places`); await go('shut', async () => { await page_esc(); function page_esc() { return tap('KeyN'); } });
    await page.keyboard.press('Escape'); await page.evaluate(() => run(0.5));
  }
  if (want('walk')) for (const [n, re] of [['quarter', 'quarter$'], ['great', E.GREAT ?? '(Freight harbour|city|Capital)$'], ['police', 'Police'], ['central', 'Central']].filter(([n]) => !E.WHERE || E.WHERE.split(',').includes(n))) {
    await go(`choose ${n}`, async (re) => { const r = await pickPlace(re); return [r[0], G.way.way && F(G.way.way.pos.distanceTo(G.walker.pos), 0)]; }, re);
    await go(`walk ${n}`, () => follow(25)); await pic(`${n}-way`);
    await go(`arrive ${n}`, async () => { if (G.way.way) { const p = G.way.path?.pts, w = G.way.way.pos; if (p && p.length > 6) { const i = p.length - 6, q = new V(p[i], p[i + 1], p[i + 2]); stand(q.lerp(w, 0.3), w.clone().sub(q)); } else stand(w.clone().add(new V(20, 0, 0)), new V(1, 0, 0)); await run(1.5); } const a = await follow(20, false); await run(1); return [a, document.querySelector('.hud-place')?.innerText, document.querySelector('.mini-say')?.innerText, prompts(), clash()]; }); await pic(`${n}-at`);
    await go('look round', async () => { cam(2.2, 0.12); await run(1.5); note(); return heard(); }); await pic(`${n}-round`);
  }
  if (args.includes('crime') || !args.length) {
    await go('small crime', async () => { const L = G.law; note(); heard(); const f = G.locals.people.folk.filter((q) => q.here > 0.5 && q.scale > 0.85).sort((a, b) => a.p.distanceTo(G.walker.pos) - b.p.distanceTo(G.walker.pos))[0]; if (f) { stand(f.p.clone().addScaledVector(f.face, 1.3), f.face.clone().negate()); face(f.p.clone().setLength(f.p.length() + 1.2)); } await run(0.4); note(); await tap('Mouse0'); for (let i = 0; i < 16; i++) { await run(0.5); note(); } return [L.level, L.state, L.calls, heard(), clash()]; }); await pic('c1-small');
    await go('big crime', async () => { const L = G.law; await arm('sidearm'); const at = () => { const q = G.locals.people.folk.filter((q) => q.here > 0.5 && q.scale > 0.85).sort((a, b) => a.p.distanceTo(G.walker.pos) - b.p.distanceTo(G.walker.pos))[0]; return q && q.p.clone().setLength(q.p.length() + 1.2); }; await shoot(at, 3); for (let i = 0; i < 8; i++) { await run(0.5); note(); } return [L.level, L.state, L.calls, heard(), clash()]; }); await pic('c2-big');
    await go('chased', async () => { G.save.third = G.walker.third = true; const L = G.law; G.input.fake('KeyW', true); G.input.fake('ShiftLeft', true); for (let i = 0; i < 20; i++) { await run(0.5); note(); } G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); return [L.level, L.state, G.mode, G.armed.kit.hull, heard(), clash()]; }); await pic('c3-chased');
  }
  if (args.includes('folk') || !args.length) {
    // What the eye catches in a street: backwards walkers, skating, treading on the spot, one inside another, off the ground.
    await go('folk', async () => { const seen = {}, eg = {}, was = new Map(), add = (k, f) => { seen[k] = (seen[k] ?? 0) + 1; eg[k] ??= [f.seed, F(f.speed), F(f.p.distanceTo(G.walker.pos), 0)]; }; let n = 0; G.walker.vel.set(0, 0, 0);
      for (let i = 0; i < 100; i++) { await run(0.1); const l = G.locals.people.folk.filter((f) => f.here > 0.9 && !f.hit && !f.aboard && !f.nerve && f.p.distanceTo(G.walker.pos) < 60);
        for (const f of l) { n++; const o = was.get(f.seed); if (o) { const d = f.p.clone().sub(o), u = f.p.clone().normalize(), v = d.addScaledVector(u, -d.dot(u)).multiplyScalar(10), q = v.length(); if (q > 0.35 && v.dot(f.face) / q < -0.3) add('backwards', f); if (Math.abs(q - Math.max(f.speed, f.step ?? 0)) > 0.7) add(q > f.speed ? 'skating' : 'treading', f); const h = f.p.length() - G.walker.on.body.def.radius, fl = G.walker.on.floor(f.p); if (h - fl > 0.25 && !f.sit) add('floating', f); if (fl - h > 0.25) add('sunk', f); } was.set(f.seed, f.p.clone()); }
        for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) if (l[a].p.distanceTo(l[b].p) < 0.34) add('through', l[a]); }
      return { n, seen, eg }; });
  }
  if (args.includes('station') || !args.length) {
    await go('choose a stop', async () => { const r = await pickPlace('street tram|elevated'); return [r[0], F(G.way.way?.pos.distanceTo(G.walker.pos) ?? -1, 0)]; });
    await go('to the stop', async () => { const w = G.way.way?.pos; if (w && w.distanceTo(G.walker.pos) > 90) { const p = G.way.path?.pts; if (p) { const i = Math.max(0, p.length - 9); stand(new V(p[i], p[i + 1], p[i + 2]), w.clone().sub(G.walker.pos)); await run(3); } } const a = await follow(30, false); for (let i = 0; i < 10; i++) { await run(0.5); note(); } return [a, heard(), document.querySelector('.hud-line')?.textContent, document.querySelector('.mini-say')?.innerText, clash()]; }); await pic('s1-stop');
  }
  if (args.includes('drive'))
    await go('steal a car', async () => { if (G.armed.drawn) await tap('KeyQ'); const T = G.locals.city.traffic, r = T.ride(G.walker.pos, 300); if (!r) return 'no cars'; const s = new V().copy(r.up).cross(r.fwd); stand(r.pos.clone().addScaledVector(s, -2.6), s); face(r.pos); await run(0.2); const p = prompts(); await tap('KeyE'); await run(0.5); note(); G.input.fake('KeyW', true); for (let i = 0; i < 24; i++) { await run(0.5); note(); } G.input.fake('KeyW', false); return [p, !!G.cars.at, F(G.cars.speed), G.law.level, G.law.state, heard(), clash()]; });
  if (args.includes('drive')) await pic('d1-car');
  if (args.includes('talk')) {
    // Somebody in the street, spoken to with E, and what is on the screen beside the box.
    await go('talk', async () => { const f = G.locals.people.folk.filter((q) => q.here > 0.5 && q.scale > 0.85 && !q.aboard).sort((a, b) => a.p.distanceTo(G.walker.pos) - b.p.distanceTo(G.walker.pos))[0]; if (!f) return 'nobody'; G.save.third = G.walker.third = true; stand(f.p.clone().addScaledVector(f.face, 1.5), f.face.clone().negate()); await run(0.4); const p = prompts(); await tap('KeyE'); await run(0.4); return [p, G.talk.isOpen, document.querySelector('.hud-read')?.textContent, document.querySelector('.hud-bark')?.textContent, clash()]; }); await pic('t1-talk'); await page.evaluate(() => { if (G.talk.isOpen) G.talk.close(); return run(0.3); });
    // Run at a knot of them: they should part, stumble and get up.
    await go('barge', async () => { const f = G.locals.people.folk.filter((q) => q.here > 0.5 && !q.aboard && !q.sit).sort((a, b) => a.p.distanceTo(G.walker.pos) - b.p.distanceTo(G.walker.pos)).slice(0, 4); if (!f.length) return 'nobody'; const at = f[0].p.clone(); stand(at.clone().addScaledVector(f[0].face, 7), f[0].face.clone().negate()); await run(0.5); let closest = 9, down = 0; G.input.fake('KeyW', true); G.input.fake('ShiftLeft', true); await run(1.6, 1 / 30, () => { for (const q of G.locals.people.folk) if (q.here > 0.5) { const d = q.p.distanceTo(G.walker.pos); if (!q.hit) closest = Math.min(closest, d); else down++; } }); G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); return { closest: F(closest), down, moved: f.map((q) => F(q.p.distanceTo(at), 1)) }; }); await pic('t2-barge');
    await go('after', async () => { await run(6); return G.locals.people.folk.filter((q) => q.hit).map((q) => q.hit.stage); }); await pic('t3-after');
  }
  if (args.includes('rover') || !args.length) {
    await go('rover', async () => { if (G.armed.drawn) await tap('KeyQ'); G.law.clear?.(); await tap('KeyL'); await run(1); note(); const t = await until(() => G.field.layers.some((l) => l.sim && l.mode === 'out' && l.sim.pos.distanceTo(G.walker.pos) < 40), 40); const R = G.field.layers.find((l) => l.sim && l.board); window.RV = R; const h = heard(); await run(2); const side = new V(1, 0, 0).applyQuaternion(R.sim.quat); stand(R.sim.pos.clone().addScaledVector(side, 2.2), side.negate()); await run(0.4); const p = prompts(); return [t, h, p, R.mode]; }); await pic('r1-rover');
    await go('get in', async () => { await tap('KeyE'); await run(1); note(); return [!!G.riding, heard(), clash()]; }); await pic('r2-in');
    await go('out of town', async () => { const c = M.city, at = c ? new V(c.x, c.y, c.z) : null, R = B.def.radius; if (at) { const e = level(G.walker.pos, at), d = at.clone().multiplyScalar(R).addScaledVector(e.lengthSq() ? e : new V(0, 1, 0), c.radius * 1.25 + 120).normalize(); for (let i = 0; i < 60 && B.def.ocean && B.heightAt(d) < 2; i++) d.applyAxisAngle(at, 0.2); const p = d.multiplyScalar(R + B.heightAt(d) + 1.2); RV.sim.pos.copy(p); RV.sim.quat.setFromUnitVectors(new V(0, 1, 0), p.clone().normalize()); RV.sim.vel.set(0, 0, 0); } await run(3); G.input.fake('KeyW', true); for (let i = 0; i < 30; i++) { await run(0.5); note(); } G.input.fake('KeyW', false); await run(1); return [F(RV.speed), heard(), clash(), document.querySelector('.hud-place')?.innerText]; }); await pic('r3-country');
    await go('stop by animals', async () => { const a = G.near?.life; await tap('KeyE'); await run(2); for (let i = 0; i < 6; i++) { cam(1); await run(0.5); note(); } return [G.mode, heard(), !!a, [...document.querySelectorAll('.mark')].map((e) => e.innerText.replace(/\n/g, ' ')).filter(Boolean)]; }); await pic('r4-foot');
  }
  done();
};
/** The screen as it stands, without waiting a frame or tidying the title away. */
const shotNow = async (page, shot, name) => { await page.evaluate(() => { G.fade = 1; G.step(1e-5); G.world.renderer.getContext().finish(); }); await shot(name); };
