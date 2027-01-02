// The Garrison on Venar Prime. SHOTS=shots node tools/shot.mjs tools/prime-garrison.mjs [part ...]. SUN=0.55 day, 0 dusk, -0.4 night. VIEW=wide,in picks pictures.
// Parts: prison barracks school armoury walkers (pictures of each); gaol (a visit and a break, WAY=gate|river|roof|riot), corner (arrested, and each way of serving it)
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), part = (p) => !args.length || args.includes(p), sun = +(process.env.SUN ?? 0.55), tail = sun < -0.1 ? '-night' : sun < 0.3 ? '-dusk' : '';
  await page.evaluate(async () => {
    const { lookQuat } = await import('/src/game/flight.ts');
    /** The eye anywhere, planet axes, looking at a point; `null` gives it back to the walker. */
    window.eye = (from, to, fov = 55) => { const W = G.walker; if (!from) { delete W.camera; return; } W.camera = (p, q) => { const b = W.on.body, u = from.clone().normalize().applyQuaternion(b.quat); p.copy(from).applyQuaternion(b.quat).add(b.pos); lookQuat(to.clone().sub(from).normalize().applyQuaternion(b.quat), u, q); G.world.camera.fov = fov; G.world.camera.updateProjectionMatrix(); }; };
    window.bare = (on = true) => { document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = on ? 'hidden' : '')); G.save.third = G.walker.third = false; };
    window.opts = () => G.talk.isOpen ? [document.querySelector('.talk-line')?.textContent, ...[...document.querySelectorAll('.talk ol button')].map((b) => (b.disabled ? '(off) ' : '') + [...b.children].map((e) => e.textContent).join(' | '))] : null;
    window.pick = async (re) => { const b = [...document.querySelectorAll('.talk ol button')].findIndex((q) => re.test(q.textContent)); if (b < 0) return 'no such option: ' + JSON.stringify(opts()); await tap(`Digit${b + 1}`); await run(0.2); return opts(); };
    window.pm = (x, y, z) => P.seat.global(x, y, z, new V());
    /** Puts the feet at patch metres, on whatever floor there is, looking at a spot. */
    window.put = async (x, z, tx, tz, y = null) => { const p = pm(x, y ?? 0, z), t = pm(tx, y ?? 0, tz); stand(p, level(t.clone().sub(p), p)); const on = G.walker.on; G.walker.pos.setLength(p.length() + (y === null ? 1.2 : 0.3)); const f = on.floor(G.walker.pos); if (Number.isFinite(f)) on.setHeight(G.walker.pos, f + 0.05); await run(0.3); };
    window.near = async (name) => { const p = P.who.find((q) => q.name === name); if (!p) return 'nobody called ' + name; const s = p.soul; await put(s.pos.x + s.face.x * 1.7, s.pos.z + s.face.z * 1.7, s.pos.x, s.pos.z, s.pos.y); face(pm(s.pos.x, s.pos.y + 1.4, s.pos.z)); await run(0.2); return prompts(); };
    window.talkTo = async (name) => { const s = await near(name); await tap('KeyE'); await run(0.2); return [s, opts()]; };
  });
  const VIEWS = {
    prison: [['far', [150, 46, 230], [0, 72, -40], 58], ['wide', [58, 5, 96], [-6, 46, -20], 76], ['gate', [20, 2.2, 78], [-3, 7, 40], 66], ['yard', [-50, 4, 40], [10, 5, 5], 70], ['queue', [30, 2.4, 60], [6, 1.5, 56], 64]],
    barracks: [['far', [-120, 50, 190], [0, 24, -40], 58], ['wide', [62, 6, 92], [-14, 20, -30], 74], ['parade', [-10, 3, 60], [-30, 10, -50], 70], ['pitch', [50, 4, 40], [20, 4, -20], 70], ['bar', [36, 2.4, 82], [48, 2, 66], 64]],
    school: [['far', [130, 40, 200], [0, 30, -40], 58], ['wide', [-66, 7, 92], [14, 26, -40], 74], ['range', [-36, 3, 52], [-36, 2, -20], 66], ['course', [70, 5, 40], [20, 6, -30], 70], ['top', [30, 62, -20], [40, 55, -50], 70]],
    armoury: [['far', [140, 60, 190], [0, 28, -50], 58], ['wide', [-60, 8, 94], [6, 26, -50], 74], ['gate', [-22, 2.6, 66], [-10, 8, 0], 68], ['gallery', [-60, 17.6, -46], [10, 20, -52], 70], ['yard', [50, 5, 30], [-20, 5, -20], 70]],
    walkers: [['far', [-150, 60, 210], [0, 50, -30], 58], ['wide', [66, 5, 96], [-8, 42, -30], 78], ['sheds', [4, 4, 14], [-4, 10, -40], 70], ['yard', [-60, 6, 52], [20, 4, 0], 70]],
  };
  for (const [id, views] of Object.entries(VIEWS)) if (part(id)) { await go(id, async ([id, sun]) => { const r = await prime(id, { sun, back: 84 }); bare(); await run(2.5); return r; }, [id, sun]); const only = process.env.VIEW?.split(','); for (const [n, f, t, fov] of views) { if (only && !only.includes(n)) continue; await go(n, async ([f, t, fov]) => { stand(await at(Math.max(-82, Math.min(82, f[0])), 0, Math.min(90, f[2])), new V(1, 0, 0)); eye(await at(...f), await at(...t), fov); await run(1.2); }, [f, t, fov]); await look(`${id}-${n}${tail}`); } }
  const inRoom = async () => page.evaluate(() => {
    window.rm = () => G.field.inside;
    window.rp = (x, z) => new V(x, 0, z);
    /** Walks a room by W, by way of wherever its own warders would go. */
    window.goTo = async (x, z, near = 0.9) => { const r = rm(); for (const p of r.kit.route(G.walker.pos.clone().setY(0), rp(x, z))) { const g = await walk(p, near, 20); if (!g) return 'stuck at ' + G.walker.pos.toArray().map((n) => n.toFixed(1)); if (!rm()) return 'left'; } return prompts(); };
  });
  if (part('gaol')) {
    const way = process.env.WAY ?? 'gate';
    await go('the prison', async (sun) => prime('prison', { sun, back: 84 }), sun); await inRoom();
    await go('Bea', async () => { const a = await talkTo('Bea Crumb'), b = await pick(/take in/); await pick(/Goodbye/); return [a, b]; });
    await go('in by the gate', async () => { await put(0, 54, 0, 40); await walk(pm(0, 0, 50), 1.2, 8); const a = prompts(); await tap('KeyE'); const t = await until(() => rm()?.kit, 30); await run(1.5); return [a, t, rm()?.kit?.state()]; }); await look('gaol-lobby');
    await go('the hall', async () => [await goTo(0, 13.5), G.walker.pos.toArray()]); await look('gaol-hall');
    // SHORTCUT: the warders are told that they have seen nothing, so that the rest can be gone through in one go. SEEN=1 leaves them their eyes.
    if (!process.env.SEEN) await go('SHORTCUT: warders who notice nothing', async () => { const r = rm(), t = setInterval(() => { if (G.field.inside !== r) return clearInterval(t); for (const w of r.kit.men) { w.sus = Math.min(w.sus, 0); } }, 0); const s = G.step.bind(G); G.step = (dt) => { if (G.field.inside === r) for (const w of r.kit.men) { w.sus = Math.min(w.sus, -1); w.mad = 0; } return s(dt); }; return 'on'; });
    await go('Ansel Crumb', async () => { const a = await goTo(4.9, 6.6, 0.6); await run(1.5); face(rp(7.7, 6.3)); await run(0.3); const b = prompts(); await tap('KeyE'); await run(0.2); const c = opts(), d = await pick(/What did you do/), e = await pick(/How would/), f = await pick(/loaf/), g = await pick(/letter/); await pick(/Goodbye/); return [a, b, c, d, e, f, g]; }); await look('gaol-crumb');
    for (const [id, x, z] of [['crumb', 1, 6], ['merrow', 1, -6], ['fennick', -1, 6], ['blythe', -1, -6], ['orme', 1, -12]]) await go(`let out ${id}`, async ([id, s, z]) => { const r = rm(), q = r.kit.lags.find((l) => l.id === id), log = []; for (let n = 0; n < 4 && q.at === 'cell'; n++) { if (r.kit.state().cuffed) { await goTo(-7.2, -0.6, 0.5); await keep('KeyE', 1.9); log.push('own door'); } await goTo(s * 5.1, z - 1, 0.5); face(rp(s * 6.3, z - 1)); await run(0.1); log.push(prompts()); await keep('KeyE', 1.8); } if (q.at !== 'cell') { for (let n = 0; n < 5 && q.at === 'with'; n++) { log.push(await goTo(18, -23)); await run(1.5); } } return [log, q.at, r.kit.state()]; }, [id, x, z]);
    await look('gaol-wash');
    await go(`the way out: ${way}`, async (way) => { const r = rm(), log = [], k = r.kit, S = () => k.state(), press = async (x, z, fx, fz, secs) => { await goTo(x, z, 0.6); face(rp(fx, fz)); await run(0.1); log.push(prompts()); secs ? await keep('KeyE', secs) : await tap('KeyE'); await run(0.3); };
      if (way === 'gate') { await press(18.5, -27.2, 18.5, -29, 1); const b = k.lags.find((l) => l.id === 'blythe'); for (let i = 0; i < 4 && !opts(); i++) { await goTo(b.pos.x + 0.9, b.pos.z + 0.9, 0.5); face(b.pos); await run(0.1); log.push(prompts()); await tap('KeyE'); await run(0.2); } log.push(opts(), await pick(/Put on/)); await goTo(2.5, 11.5); await until(() => S().show === 2, 40); for (const re of [/Nor was I/, /They are a parade/, /Is that a pen/]) { log.push(opts()?.[0], await pick(re)); await run(3.4); } await until(() => S().exit && S().out > 2, 30); await press(0, 21, 0, 22); }
      if (way === 'river') { await press(8.6, -5.5, 9.9, -4.9, 3.2); await until(() => S().lifted, 2); await press(8.7, -5.5, 9.9, -4.9); await until(() => S().out > 2, 50); await press(9, -5.2, 9.9, -4.9); }
      if (way === 'roof') { await press(-18.6, -27.2, -20, -29); await until(() => S().out > 2, 50); await press(-18.6, -27.2, -20, -29); }
      if (way === 'riot') { await press(0, -27.2, 0, -29); await press(2.6, 14.3, 2.6, 15.6, 1.5); await until(() => S().out > 2, 50); await goTo(0, 20.5); log.push(prompts()); await tap('KeyE'); }
      await run(1.5); return [log, rm() ? S() : 'outside', toasts(), G.save.third]; }, way); await look(`gaol-out-${way}`);
    await go('what it came to', async () => { await run(3); return [prompts(), P.g, P.grip, P.who.filter((w) => !w.soul.gone).map((w) => w.name)]; });
    if (way === 'roof') { await go('down the wire', async () => { const a = prompts(); await tap('KeyE'); await run(4); return [a, G.mode, P.me.toArray().map((v) => +v.toFixed(1))]; }); await look('gaol-wire'); await go('at the bottom', async () => { await run(9); return [P.me.toArray().map((v) => +v.toFixed(1)), prompts()]; }); }
  }
  if (part('corner')) {
    await go('the prison', async (sun) => prime('prison', { sun, back: 84 }), sun); await inRoom();
    const nick = () => go('arrested', async () => { const c = G.field.c, L = c.law; if (!c.armed.kit.has('pistol')) c.armed.kit.give(ARMS[0].id); const had = c.armed.kit.owned.slice(); L.report('officer', c.feet ?? G.walker.pos, 3); await run(0.3); const lev = L.level, t = L.taken(); const u = await until(() => rm()?.kit?.state, 25); await run(1); return [lev, t, u, had, c.armed.kit.owned.slice(), L.level, rm()?.kit?.state(), prompts(), rm()?.goal?.()]; });
    await nick(); await look('gaol-cell');
    await go('face the corner', async () => { await walk(rp(-11, 4.4), 0.4, 6); face(new V(-12, 1.7, 4)); await run(0.2); const a = prompts(); await tap('KeyE'); await run(4); const b = rm().kit.state().left; return [a, b]; }); await look('gaol-corner');
    await go('look round once, then serve it', async () => { const k = rm().kit; face(rp(-7, 7)); await run(0.3); const a = k.state().left; face(new V(-12, 1.7, 4)); const t = await until(() => !rm(), 40); await run(1); return [a, t, toasts(), [P.me.x, P.me.z].map((v) => +v.toFixed(1)), G.field.c.armed.kit.owned.slice()]; });
    await nick(); await go('the form', async () => { await walk(rp(-7.4, 6.9), 0.5, 6); face(new V(-6.9, 1.1, 7.2)); await run(0.2); const a = prompts(); await tap('KeyE'); await run(0.2); const o = [opts()]; for (const re of [/form/, /day clerk/, /where does/, /goes round/, /Good night/]) o.push((await pick(re))?.[0]); await until(() => !rm(), 5); return [a, o, !!rm()]; });
    await nick(); await go('the door, and the chute', async () => { await walk(rp(-7.3, 5), 0.5, 6); face(new V(-6.4, 1, 5)); await run(0.2); const a = prompts(); await keep('KeyE', 1.8); const st = rm().kit.state(), b = await goTo(22.4, -25.4); const s2 = rm()?.kit?.state(); face(new V(23.4, 1, -25.5)); await run(0.1); const d = prompts(); await keep('KeyE', 1.3); await until(() => !rm(), 5); return [a, st.cuffed, b, s2?.why, d, !!rm(), [P.me.x, P.me.z].map((v) => +v.toFixed(1))]; });
  }
  done();
};
