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
      while (g.way.way && t < max && g.mode === 'foot') { const p = g.way.path, w = g.walker; let to = g.way.way.pos; if (p) { let best = 1e9, k = 0; const n = p.pts.length / 3; for (let i = 0; i < n; i++) { const d = new V(p.pts[i * 3], p.pts[i * 3 + 1], p.pts[i * 3 + 2]).distanceTo(w.pos); if (d < best) { best = d; k = i; } } const q = (i) => new V(p.pts[i * 3], p.pts[i * 3 + 1], p.pts[i * 3 + 2]); while (k < n - 1 && q(k).distanceTo(w.pos) < 6) k++; to = q(k); }
        face(to); w.pitch = 0; await run(0.25); t += 0.25; note(); if (w.pos.distanceTo(last) < 0.3) { if (++stuck > 3) { stops++; stuck = 0; await tap('Space'); g.input.fake(stops % 2 ? 'KeyA' : 'KeyD', true); await run(0.7); t += 0.7; g.input.fake('KeyA', false); g.input.fake('KeyD', false); } } else stuck = 0; last = w.pos.clone(); }
      g.input.fake('KeyW', false); g.input.fake('ShiftLeft', false); await run(0.1); return { t: F(t, 0), there: !g.way.way, stops, left: g.way.way ? F(g.way.way.pos.distanceTo(g.walker.pos), 0) : 0, heard: heard() }; };
    /** Picks a place from the list on the big map. */
    window.pickPlace = async (re) => { await tap('KeyM'); await run(0.3); const b = [...document.querySelectorAll('.cm-list button')], e = b.find((q) => new RegExp(re).test(q.textContent)); e?.click(); const r = [e?.textContent, b.map((q) => q.innerText.replace(/\n/g, ' / '))]; document.querySelector('.cm-close').click(); await run(0.3); return r; };
    window.cam = (yaw, pitch = 0) => { const w = G.walker; w.fwd.applyAxisAngle(w.pos.clone().normalize(), yaw); w.pitch = pitch; };
  });
  const f = await go('find', ([a, b, c, d]) => find(a, b, c, d), [E.STYLE ?? 'brass', E.PURPOSE ?? 'harbour', !!E.WORLD, +(E.SUN ?? 0.5)]); if (typeof f === 'string') return;
  if (want('arrive')) {
    await go('from orbit', async () => { G.travel(M.key, 'warp'); const t = await until(() => G.flight.attached === B && G.flight.clear < 9000, 90); await run(1); return [t, F(G.flight.clear, 0), G.flight.mode, prompts(), toasts()]; }); await pic('1-down');
    await go('low', async () => { await until(() => G.flight.clear < 700 || G.flight.mode === 'landed', 40); return [F(G.flight.clear, 0), prompts(), document.querySelector('.hud-banner')?.innerText, clash()]; }); await pic('2-low');
    await go('landed', async () => { const t = await until(() => G.flight.mode === 'landed', 60); await run(1.5); note(); return [t, G.flight.mode, heard(), document.querySelector('.hud-place')?.innerText, clash()]; }); await shotNow(page, shot, `${tag}-3-landed`);
  } else await go('put down', async () => { G.travel(M.key, 'appear'); await until(() => G.flight.mode === 'landed', 30); return G.flight.mode; });
  await go('out', async () => { if (G.talk.isOpen) await tap('Escape'); await tap('KeyE'); await until(() => G.mode === 'foot', 12); for (let i = 0; i < 12; i++) { await run(0.5); note(); } await until(() => !G.locals.city.busy && !w0().pool.pending, 10); return [G.mode, heard(), document.querySelector('.hud-place')?.innerText, document.querySelector('.hud-banner')?.innerText, clash()]; function w0() { return G.world; } });
  if (want('arrive')) { await pic('4-out'); await page.evaluate(() => { cam(Math.PI * 0.6); return run(0.5); }); await pic('5-round'); }
  if (want('map')) {
    const m = await go('map', async () => { await tap('KeyM'); await run(0.5); const k = [...document.querySelectorAll('.cm-list button')].map((e) => e.innerText.replace(/\n/g, ' / ')), l = document.querySelector('.cm-list').getBoundingClientRect(), y = document.querySelector('.cm-key').getBoundingClientRect(), s = document.querySelector('.cm-side').getBoundingClientRect(); return { k, list: [l.top, l.bottom].map(Math.round), key: [y.top, y.bottom].map(Math.round), side: [s.top, s.bottom].map(Math.round), twice: k.filter((a, i) => k.findIndex((b) => b.split(' / ')[0] === a.split(' / ')[0]) < i) }; }); void m;
    await shotNow(page, shot, `${tag}-6-map`); await go('shut', () => { document.querySelector('.cm-close').click(); return run(0.3); });
    await go('places', async () => { await tap('KeyN'); await run(0.3); const r = [...document.querySelectorAll('.atlas-row')].map((e) => e.innerText.replace(/\n/g, ' / ')); return r.slice(0, 40); }); await shotNow(page, shot, `${tag}-7-places`); await go('shut', async () => { await page_esc(); function page_esc() { return tap('KeyN'); } });
    await page.keyboard.press('Escape'); await page.evaluate(() => run(0.5));
  }
  if (want('walk')) for (const [n, re] of [['quarter', 'quarter$'], ['great', E.GREAT ?? '(Freight harbour|city|Capital)$'], ['police', 'Police'], ['central', 'Central']]) {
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
  done();
};
/** The screen as it stands, without waiting a frame or tidying the title away. */
const shotNow = async (page, shot, name) => { await page.evaluate(() => { G.fade = 1; G.step(1e-5); G.world.renderer.getContext().finish(); }); await shot(name); };
