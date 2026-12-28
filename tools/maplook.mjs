// Stills of the town map: node tools/shot.mjs tools/maplook.mjs [style ...] with VIEW set. Styles as in citylook.mjs.
// VIEW: any of foot quarter car fly land big near home, comma separated. RATIO is the pixel ratio.
import { writeFileSync } from 'node:fs';
export default async (page0, shot, base, args) => {
  const K = +(process.env.RATIO ?? 1), ctx = await page0.context().browser().newContext({ viewport: { width: +(process.env.VW ?? 1280), height: +(process.env.VH ?? 720) }, deviceScaleFactor: K }), page = await ctx.newPage();
  page.setDefaultTimeout(400000);
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack ?? e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 900)); });
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/?manual&quality=low`);
  await page.waitForFunction(() => window.andromeda, null, { timeout: 120000 });
  await page.evaluate(() => {
    const g = window.andromeda, w = g.world, draw = w.draw.bind(w); w.autoScale = false; window.V = g.flight.pos.constructor;
    document.head.insertAdjacentHTML('beforeend', '<style>.mini,.mini *{transition:none!important}</style>');
    window.COST = [];
    window.run = async (secs, dt = 1 / 30) => { w.draw = () => {}; let n = 0; for (let t = 0; t < secs; t += dt) { g.step(dt); if (g.way.cost) COST.push(g.way.cost); if (++n % 15 === 0 || g.locals.city?.busy) await new Promise((r) => setTimeout(r, 1)); } w.draw = draw; };
    window.see = async () => { w.draw = () => {}; const t0 = performance.now(); for (let i = 0; i < 1500 && performance.now() - t0 < 15e3; i++) { g.step(1e-4); await new Promise((r) => setTimeout(r, 4)); if (!w.pool.pending && !g.locals.city?.busy && i > 40) break; } g.fade = 1; for (let i = 0; i < 20; i++) g.step(0.02); w.draw = draw; g.step(1e-4); const c = COST.slice().sort((a, b) => a - b), q = g.way.chart; return { ms: [c[c.length >> 1], c[(c.length * 0.95) | 0], c[c.length - 1]], span: q.span | 0, legs: q.legs, blips: q.blips.slice(0, q.count).map((b) => `${b.kind}:${b.label}`).join('|'), say: document.querySelector('.mini-say').innerText, dots: q.dotCount }; };
    window.hour = (b, d, want) => { let best = 0, bm = 9; for (let i = 0; i < 90; i++) { w.spinPlanets(g.time + (i / 90) * b.def.day); const u = d.clone().normalize().applyQuaternion(b.quat).dot(b.sunDir); if (Math.abs(u - want) < bm) { bm = Math.abs(u - want); best = (i / 90) * b.def.day; } } g.time += best; w.spinPlanets(g.time); };
    window.press = async (k, t = 0.05) => { g.input.fake(k, true); await run(t); g.input.fake(k, false); await run(0.05); };
    g.start?.(true);
  });
  const go = async (name, fn, arg) => { const t = Date.now(), r = await page.evaluate(fn, arg).catch((e) => `FAILED ${e.message.slice(0, 600)}`); console.log(name, JSON.stringify(r), `${((Date.now() - t) / 1000).toFixed(0)}s`); return r; };
  const out = process.env.SHOTS ?? 'shots', snap = async (n) => { writeFileSync(`${out}/${n}.png`, await page.screenshot()); };
  // Uses it as a person would: open, point, click, go and look at something else, close, hide, switch off.
  const play = async (want) => {
    const now = () => page.evaluate(async () => { const g = andromeda, m = document.querySelector('.mini'); await run(0.5); return { open: g.way.big.isOpen, on: m.classList.contains('on'), hud: !g.hud.root.classList.contains('off'), way: g.way.way?.name, legs: g.way.chart.legs, foot: document.querySelector('.cm-foot').innerText, tip: document.querySelector('.cm-tip').innerText, enabled: g.input.enabled, paused: g.paused, scale: g.way.big.lens.s.toFixed(2), mode: g.mode, mark: [...document.querySelectorAll('.mark')].map((e) => e.innerText).join('|').slice(0, 200) }; });
    const say = async (n) => console.log(n, JSON.stringify(await now()));
    await page.evaluate(async () => { if (andromeda.mode === 'ship') { await press('KeyE'); await run(1); } await press('KeyI'); }); await page.waitForTimeout(400); await say('open');
    await page.mouse.move(900, 200); await say('point'); await page.mouse.down(); await page.mouse.up(); await say('click'); await page.mouse.move(700, 560); await now(); await snap(`${want}-play${K > 1 ? '@2' : ''}`);
    await page.mouse.move(800, 400); await page.mouse.wheel(0, 300); await say('wheel out'); await page.mouse.down(); await page.mouse.move(700, 300, { steps: 4 }); await page.mouse.up(); await say('dragged');
    await page.click('.cm-list li:nth-child(4) button'); await say('picked shop'); await page.click('.cm-list li:nth-child(4) button'); await say('unpicked');
    await page.click('.cm-list li:nth-child(4) button'); await page.keyboard.press('Escape'); await page.waitForTimeout(300); await say('esc'); await page.evaluate(() => see()); await page.waitForTimeout(600); await snap(`${want}-played${K > 1 ? '@2' : ''}`);
    await page.evaluate(() => press('KeyM')); await say('M'); await page.keyboard.press('KeyM'); await say('M again');
    await page.evaluate(() => press('KeyU')); await say('hidden'); await page.evaluate(() => press('KeyU')); await say('shown');
    await page.evaluate(() => { andromeda.save.minimap = false; }); await say('off'); await page.evaluate(() => { andromeda.save.minimap = true; }); await say('on');
    await page.evaluate(async () => { const g = andromeda; await press('KeyI'); g.way.big.close; }); await page.evaluate(() => document.querySelector('.cm-close').click()); await say('closed by button');
  };
  for (const want of args.length ? args : ['clean']) {
    await go(`land ${want}`, async (want) => {
      const { decodeAddress } = await import('/src/universe/galaxy.ts'), { FACTIONS } = await import('/src/universe/civ.ts'), g = andromeda, [style, world] = want.split('-');
      if (g.way.big.isOpen) g.closeTown(); if (g.mode === 'foot') g.board();
      const look = () => g.locals.marks.find((m) => (world ? !m.city && !m.station && m.body.terrain?.cityWorld : m.city) && FACTIONS[m.body.def.cities[0]?.faction ?? g.world.sys.civ.faction?.id ?? 1].style === style);
      const homes = g.save.places.map((p) => decodeAddress(p.address)); let m = null;
      for (const n of homes) { g.arrive(n, -1); m = look(); if (m) break; }
      if (!m) for (const h of homes) { g.arrive(h, -1); await run(0.2); for (const n of g.deals.neighbours.slice(0, 14)) { g.arrive(n.star, -1); m = look(); if (m) break; } if (m) break; }
      if (!m) return 'no such city'; await run(1); m = look();
      hour(m.body, m.city ? new V(m.city.x, m.city.y, m.city.z) : g.ashore(m.body), 0.5);
      g.travel(m.key, 'appear'); await run(2); COST.length = 0; return [m.name, m.city?.radius];
    }, want);
    for (const v of (process.env.VIEW ?? 'foot').split(',')) {
      if (v === 'play') { await play(want); continue; }
      await go(v, async (v) => {
        const g = andromeda; COST.length = 0; if (g.way.big.isOpen) g.closeTown();
        const out = async () => { if (g.mode === 'ship' && g.flight.mode === 'landed') { await press('KeyE'); await run(1); } if (g.cars.at) { await press('KeyE'); await run(0.5); } };
        const put = async (p, look) => { const b = g.walker.on.body, d = p.clone().normalize(), r = b.def.radius + b.heightAt(d) + 0.3, at = d.multiplyScalar(r); g.walker.enter(at.clone().applyQuaternion(b.quat).add(b.pos), look.clone().sub(p).normalize().applyQuaternion(b.quat)); g.walker.pos.copy(at); await run(1.5); };
        const street = async () => { const w = g.walker.pos.clone().normalize(), s = g.locals.city.layout.walks(w.x, w.y, w.z, 900, 200).filter((q) => q.length > 90)[4]; const L = g.locals.city.layout; return s; };
        if (v === 'land') return see();
        if (v === 'fly') { const f = g.flight; if (g.mode === 'foot') g.board(); await press('KeyF', 1); f.mode = 'fly'; const u = f.pos.clone().sub(f.attached.pos).normalize(); f.pos.addScaledVector(u, 320); f.speed = 60; f.throttle = 0.3; await run(3); return see(); }
        if (v !== 'over') await out();
        if (v === 'quarter') { const D = g.downtown; await run(2); const p = D.here?.origin; if (!p) return 'no quarter'; await put(p.clone().add(new V(9, 3, 4)), p.clone().add(new V(30, 0, 0))); await run(2); return see(); }
        if (v === 'home') { return see(); }
        if (v === 'foot') { await run(1); return see(); }
        if (v === 'way') { const D = g.downtown; if (D.here) g.way.send(D.here.origin, D.name); else { const p = g.walker.pos.clone().add(new V(700, 500, 200)); g.way.send(p, 'Somewhere'); } g.way.look = 0; await run(1); return see(); }
        if (v === 'car' || v === 'fast') {
          const L = g.locals.city.layout, b = g.walker.on.body, S = g.way.streets, A = g.way.atlas, u = g.walker.pos.clone().normalize(), c = L.toCell(u.x, u.y, u.z), N = L.N;
          let line = c.cx, at = c.cy; for (let k = 0; k < 12; k++) { line = c.cx + (k % 2 ? -k : k); if (S.road(c.face, 0, line, at) && S.road(c.face, 0, line, at + 1) && S.road(c.face, 0, line, at + 2)) break; }
          const on = (y) => { const s = A.spot(c.face, line + 0.016, y), d = new V(s.x, s.y, s.z).normalize(); return d.multiplyScalar(b.def.radius + b.heightAt(d) + 0.2); }, p = on(at + 0.3), q = on(at + 0.6);
          await put(p.clone().add(q.clone().sub(p).normalize().multiplyScalar(2)), q);
          g.cars.bring(b, g.locals.city, p, q.clone().sub(p).normalize()); g.cars.enter(g.cars.near(p, g.locals.city), b, g.locals.city); await run(0.3);
          const far = g.downtown.here?.origin; if (far) g.way.send(far, g.downtown.name); g.way.look = 0;
          g.input.fake('KeyW', true); await run(v === 'fast' ? 5 : 2.4); const r = await see(); g.input.fake('KeyW', false); return { ...r, speed: g.cars.speed | 0 };
        }
        if (v === 'big' || v === 'near' || v === 'over') { if (v === 'near') { g.openTown(); g.way.big.want = 1.3; } else g.openTown(); for (let i = 0; i < 160; i++) { g.way.big.update(0.03); if (i % 8 === 0) await new Promise((r) => setTimeout(r, 1)); } return g.way.big.isOpen; }
      }, v);
      await page.waitForTimeout(500);
      await snap(`${want}-${v}${K > 1 ? '@2' : ''}`);
    }
  }
};
