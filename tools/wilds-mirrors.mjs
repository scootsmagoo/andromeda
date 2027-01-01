// The Thousand Mirrors. `at x,y,z x,y,z name [js]` takes one picture from anywhere, kilometres from the star; BARE=1 hides the interface.
import { play } from './lib/play.mjs';
export default async (page, shot, base) => {
  const { go, look, ok, done } = await play(page, shot, base); const parts = process.argv.slice(3), want = (p) => parts.includes(p);
  if (process.env.BARE) await page.addStyleTag({ content: '#hud, .hud, [class^=hud-] { display: none !important; }' });
  await page.evaluate(() => {
    window.K3 = (x, y, z) => new V(x, y, z).multiplyScalar(1e3).add(WC.at);
    window.sit = async (p, q, secs = 0.3) => { G.flight.place(K3(...p), K3(...q)); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; G.chase.quat.copy(G.flight.quat); await run(secs); G.flight.vel.set(0, 0, 0); };
  });
  const there = (off = 90000, dir = [0.1, 0.12, 1]) => go('there', async ([o, d]) => { const r = await wild('mirrors', o, d); await until(() => W.ready, 30); return r; }, [off, dir]);
  if (want('at')) {
    await there(); const l = parts.slice(1), n = (s) => s.split(',').map(Number);
    for (let i = 0; i + 2 < l.length; i += 4) { await go(l[i + 2], async ([p, q, js]) => { if (js) (0, eval)(js); await sit(p, q, 0.6); return [WC.within, G.world.pipe.exposure]; }, [n(l[i]), n(l[i + 1]), l[i + 3] ?? '']); await look(`m-${l[i + 2]}`); }
  }
  // Played with the stick, the throttle, the trigger and L: nothing here calls the thing's own functions but the last part of each jump ahead.
  await page.evaluate(() => {
    const nose = () => (W.reins ? W.reins.q : G.flight.quat);
    /** Pushes the stick toward a place among the mirrors, from wherever it is looked at. */
    window.stickTo = (p, from) => { const q = nose().clone().invert(), d = p.clone().sub(from).applyQuaternion(q).normalize(), s = G.input.stick, f = (v) => Math.sign(v) * Math.min(1, Math.abs(v) * 5) ** 0.66; if (d.z > 0) { s.x = d.x >= 0 ? 1 : -1; s.y = 0; } else { s.x = f(d.x); s.y = f(-d.y); } return Math.acos(Math.max(-1, Math.min(1, -d.z))); };
    window.loc = () => G.flight.pos.clone().sub(WC.at);
    window.state = () => ({ stage: W.stage, film: W.film?.kind, l: loc().toArray().map((v) => F(v / 1e3, 1)), v: Math.round(G.flight.vel.length()), hull: F(WC.deals.fitout.hull), goal: document.querySelector('.hud-goal')?.textContent, p: prompts(), t: toasts() });
    /** Flies to within `near` of a place, as a hand would. */
    window.flyTo = async (p, near = 2500, max = 90, boost = true) => { let t = 0; const q = p.toArray ? p : new V(...p).multiplyScalar(1e3); G.input.fake('KeyW', true); while (loc().distanceTo(q) > near && t < max && !W.film) { const w = stickTo(q, loc()), d = loc().distanceTo(q); G.input.fake('ShiftLeft', boost && w < 0.3 && d > near + 9000); G.input.fake('KeyW', d > near + 2500 || G.flight.vel.length() < 400); G.input.fake('KeyS', d < near + 2500 && G.flight.vel.length() > 700); await run(1 / 30); t += 1 / 30; } for (const k of ['KeyW', 'KeyS', 'ShiftLeft']) G.input.fake(k, false); G.input.stick.x = G.input.stick.y = 0; return [F(t, 1), F(loc().distanceTo(q) / 1e3, 1)]; };
    /** Steers a mirror until something is so. */
    window.mirror = async (k, cond, max = 30) => { const { KEYS, targetOf } = await import('/src/render/wilds/mirrors-plan.ts'); let t = 0; while (!cond() && t < max) { if (W.reins) stickTo(targetOf(k), KEYS[k].p); await run(1 / 30); t += 1 / 30; } return F(t, 1); };
    window.fight = async (cond, max) => { const { PLACE } = await import('/src/render/wilds/mirrors-plan.ts'); let t = 0, low = 1; const log = []; let w0 = -1; while (!cond() && t < max) { const B = W.battle; if (B && !W.film) { if (B.wave !== w0) { w0 = B.wave; log.push([F(t, 0), w0]); } const o = B.worst(); if (o) { const g = W.look.places.over(900, new V()); stickTo(o.p, W.reins ? g : loc()); } G.input.fake('Mouse0', /parasol|Winch|Exting/.test(o?.what ?? '')); low = Math.min(low, B.bloom); } await run(1 / 30); t += 1 / 30; } G.input.fake('Mouse0', false); return { t: F(t, 1), low: F(low), log, kills: W.battle?.kills }; };
    window.skipTo = async (s) => { for (const w of { lily: ['town'], relay: ['town', 'lily'], muster: ['town', 'lily', 'garden'], over: ['town', 'lily', 'garden', 'over'] }[s]) WC.done(w); G.save.wild.mirrors = [...new Set(G.save.wild.mirrors)]; };
  });
  /** Arrives with so much of it done already. */
  const from = async (s) => { await there(); if (s) { await go(`from ${s}`, async (s) => { await skipTo(s); const l = G.wild.live.find((q) => q.spot.def.id === 'mirrors'); G.wild.settle(G.world.sys.star); await run(0.3); for (let i = 0; i < 200 && !G.wild.live[0]?.thing?.ready; i++) { await run(0.1); await new Promise((r) => setTimeout(r, 30)); } const q = G.wild.live.find((q) => q.spot.def.id === 'mirrors'); window.W = q.thing; window.WC = q.c; return W.stage; }, s); } };
  if (want('town')) {
    await from(); await look('m-arrive'); await go('fly', async () => { await flyTo([-9, 5.2, 27.5], 3000); await run(0.5); return state(); }); await look('m-at-mirror');
    await go('reins', async () => { await tap('KeyL'); await run(1.6); return state(); }); await look('m-reins'); await go('aim', async () => [await mirror(0, () => W.keys[0].seen > 0.3), state()]); await look('m-thaw0');
    await go('hold', async () => [await mirror(0, () => !!W.film), state()]); await go('film', async () => { await run(2.5); return state(); }); await look('m-thaw1'); await go('film', async () => { await run(3.5); return state(); }); await look('m-thaw2'); await go('end', async () => { await until(() => !W.film); await run(1.5); return state(); }); ok('town', await page.evaluate(() => W.stage === 'lily'));
  }
  if (want('lily')) {
    await from('lily'); await go('fly', async () => { await sit([12, 18, 40], [14, 22, 12]); return [await flyTo([14, 23, 14], 2200), state()]; }); await go('reins', async () => { await tap('KeyL'); await run(1.4); return state(); }); await look('m-shoulder');
    await go('aim', async () => [await mirror(1, () => W.keys[1].set), await run(0.6), state()]); await go('ride', async () => { await tap('KeyL'); await run(3); return state(); }); await look('m-ride'); await go('there', async () => { await until(() => !W.ride, 20); await run(1); return state(); }); await look('m-high0');
    await go('reins2', async () => { await flyTo([-5, 53, 17.5], 2200); await tap('KeyL'); await run(1.4); return state(); }); await go('aim2', async () => [await mirror(2, () => W.keys[2].seen > 0.4), state()]); await look('m-high'); await go('hold', async () => [await mirror(2, () => !!W.film), state()]);
    for (const n of [1, 2]) { await go('film', async () => { await run(2.8); return state(); }); await look(`m-bud${n}`); } await go('end', async () => { await until(() => !W.film); await run(1); return state(); }); ok('lily', await page.evaluate(() => W.stage === 'relay'));
  }
  if (want('relay')) {
    await from('relay'); await go('sit', async () => { await sit([24, -18, 18], [16, -22, 8]); return state(); }); await look('m-relay');
    for (let i = 0; i < 5; i++) await go(`vane ${i}`, async (i) => { const f = W.foesAll[i]; let t = 0; G.input.fake('KeyW', true); while (f.hull > 0 && t < 60) { const p = f.pos.clone().sub(WC.at), w = stickTo(p, loc()), d = p.distanceTo(loc()); G.input.fake('ShiftLeft', d > 7000 && w < 0.3); G.input.fake('KeyS', d < 1500 && G.flight.vel.length() > 400); G.input.fake('KeyW', d > 1500); G.input.fake('Mouse0', w < 0.06 && d < 2600); await run(1 / 30); t += 1 / 30; } for (const k of ['KeyW', 'KeyS', 'Mouse0', 'ShiftLeft']) G.input.fake(k, false); return [F(t, 1), f.hull, state()]; }, i).then(() => (i === 2 ? look('m-relay2') : 0));
    await go('light', async () => [await until(() => W.film, 20), state()]); for (const n of [1, 2, 3]) { await go('film', async () => { await run(2.8); return state(); }); await look(`m-wake${n}`); } await go('hail', async () => { await until(() => WC.talk.isOpen, 9); return state(); }); await look('m-hail'); await go('answer', async () => { await tap('Digit1'); await run(1); return state(); }); ok('relay', await page.evaluate(() => W.stage === 'muster'));
  }
  if (want('sword')) {
    await from('muster'); await go('fly', async () => { await sit([-1, 36.5, 13], [0, 34, 10]); return state(); }); await look('m-muster'); await go('sit', async () => { await tap('KeyL'); await run(3); return state(); }); await look('m-wave1'); await go('w', async () => { await run(2.3); return state(); }); await look('m-wave2');
    await go('first', async () => { await until(() => !W.film, 9); return fight(() => W.battle?.kills >= 4, 40); }); await look('m-sword1'); await go('second', async () => fight(() => W.battle?.wave === 2 && W.battle.time > 0 && W.battle.boats.some((o) => o.shade > 0 && o.shade < 0.6), 90)); await look('m-sword2');
    await go('third', async () => fight(() => W.battle?.wave === 3 && W.battle.winches < 3, 120)); await look('m-bell1'); await go('bell', async () => fight(() => W.battle?.glowing > 0.7, 90)); await look('m-bell2'); await go('crack', async () => [await fight(() => W.battle?.broken, 60), await run(1.2), state()]); await look('m-bell3');
    for (const n of [1, 2, 3]) { await go('end', async () => { await run(3); return state(); }); await look(`m-end${n}`); } await go('over', async () => { await until(() => W.stage === 'over' && !W.film, 20); await run(4); return { ...state(), has: G.save.wild.mirrors, rack: G.wild.rack.owned() }; }); await look('m-over'); ok('sword', await page.evaluate(() => WC.has('over')));
  }
  if (want('after')) {
    await from('over'); await go('sit', async () => { await sit([-1, 36.5, 13], [0, 34, 10]); await tap('KeyL'); await run(0.5); return [state(), document.querySelector('.hud-talk, .talk')?.textContent]; }); await look('m-chair');
    await go('write', async () => { await tap('Digit1'); await run(2); G.input.fake('Mouse0', true); for (let i = 0; i < 260; i++) { G.input.stick.x = 0.75 * Math.cos(i * 0.06); G.input.stick.y = 0.8 * Math.sin(i * 0.12); await run(1 / 30); } G.input.fake('Mouse0', false); return [state(), W.strokes.map((s) => s.length)]; }); await look('m-write'); await go('done', async () => { await tap('KeyL'); await run(1); return [state(), WC.note('ink')?.length]; });
    await go('lamps', async () => { await tap('KeyL'); await run(0.3); await tap('Digit2'); await run(7.6); return state(); }); await look('m-lamps'); await go('far', async () => { await until(() => !W.film); await sit([20, 22, 92], [0, 4, 0]); return state(); }); await look('m-far');
    await go('slate', async () => { await sit([-10, 41, -4], [-20, 42, -14]); return state(); }); await look('m-slate');
  }
  if (want('gear')) { await go('there', async () => { await wild('mirrors', 90000, [0.1, 0.1, 1]); WC.done('gear'); G.wild.rack.fetch('mirrors'); await run(1); const f = G.flight, d = new V(0, 0, -1).applyQuaternion(f.quat); G.world && WC.traffic.raise({ faction: -1, classes: ['gunship', 'interceptor', 'interceptor'], at: f.pos.clone().addScaledVector(d, 2600), from: 'here', against: 'player' }); await run(0.5); return [G.wild.rack.use('mirrors')]; }); for (const n of [1, 2, 3]) { await go('beam', async () => { const e = WC.traffic.contacts.filter((q) => q.hostile); await run(1.5, 1 / 30, () => { const o = e.find((q) => q.hull > 0); if (o) { const q = G.flight.quat.clone().invert(), d = o.pos.clone().sub(G.flight.pos).applyQuaternion(q).normalize(); G.input.stick.x = Math.max(-1, Math.min(1, d.x * 5)); G.input.stick.y = Math.max(-1, Math.min(1, -d.y * 5)); } }); return [e.map((q) => [q.name, F(q.shield, 0), F(q.hull, 0)]), toasts()]; }); await look(`m-gear${n}`); } }
  if (want('cost')) { await from('over'); for (const [n, p, q] of [['far', [10, 12, 90], [0, 0, 0]], ['in', [6, 9, 20], [0, 0, -20]]]) await go(`cost ${n}`, async ([p, q]) => { await sit(p, q); await see(); const r = G.world.renderer.info.render, t0 = performance.now(); for (let i = 0; i < 200; i++) W.update(0.016, WC); const cpu = (performance.now() - t0) / 200; const t1 = performance.now(); for (let i = 0; i < 2000; i++) W.gap(G.flight.pos); return { tris: r.triangles, calls: r.calls, cpu: F(cpu, 3), gap: F((performance.now() - t1) / 2000, 4) }; }, [p, q]); }
  done();
};
