// The Sleeper, looked at and played by its keys. Parts: out, camp, school, field, station, party, bed, and more below.
import { play } from './lib/play.mjs';
import { strange } from './strange.mjs';
export default async (page, shot, base, args) => {
  page.on('pageerror', (e) => console.log('ERR', e.message, (e.stack ?? '').split('\n').slice(0, 4).join(' | '))); page.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 900)); });
  const kit = await play(page, shot, base), { go, look, ok, done } = kit, want = (p) => args.includes(p);
  const s = await strange(kit, 'sleeper'), pic = (n) => look(`sl-${n}`);
  const saved = (...w) => go('saved', async (w) => { for (const k of w) { const c = N().ctx ?? null; if (c) c.done(k); } return w.length; }, w);
  await go('tools', async () => {
    const t = performance.now(); while (!N().outside.ready && performance.now() - t < 60000) { await run(0.02); await new Promise((r) => setTimeout(r, 200)); }
    // The ship put somewhere round it: in the sleeper's own metres (head at 0), looking at another such place.
    window.from = async (p, q, fov) => { const o = N().outside, out = (a) => o.out(G.flight.pos.clone().set(...a)); G.flight.place(out(p), out(q)); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; await run(0.4); void fov; };
    // Eyes turned to a place, by hand, a little at a time as a mouse would.
    window.eyes = async (x, y, z, secs = 0.5) => { const W = G.walker, d = W.pos.clone().set(x, y, z).sub(W.pos); d.y -= 1.62; put(W.pos.clone(), d.normalize()); await run(secs); };
    window.stage = (id, at) => R().go(id, at); window.info = () => { const i = G.world.renderer?.info ?? G.world.pipe?.renderer?.info; return i ? { calls: i.render.calls, tris: i.render.triangles, geo: i.memory.geometries, tex: i.memory.textures } : null; };
    window.at = () => ({ stage: R()?.here?.id, feet: G.walker?.pos.toArray().map((x) => F(x, 1)), goal: R()?.goal?.()?.step, say: prompts() }); return { made: F(performance.now() - t, 0), ready: N().outside.ready };
  });
  if (want('out')) { await pic('arrive'); for (const [k, p, q] of [['face', [-0.02, 0.22, -0.75], [0.03, 0, 0]], ['whole', [0.4, 0.75, -1.7], [0.42, -0.1, 0]], ['near', [0.02, 0.16, -0.22], [0, 0.0, -0.05]], ['ear', [0.1, 0.19, -0.03], [0.02, 0.06, 0.03]]]) { await go(k, ([p, q]) => from(p, q), [p, q]); await pic(k); } console.log(await page.evaluate(() => info())); }
  if (args.some((a) => !['out'].includes(a))) { const r = await s.enter(); ok('inside', r?.mode === 'foot' && !!r.name, JSON.stringify(r)); }
  const stage = async (id, at) => { await go(`to ${id}`, async ([id, at]) => { stage(id, at); await until(() => R().here.id === id && R().ready, 60); await run(1.2); return at_(); function at_() { return window.at(); } }, [id, at]); };
  if (want('camp')) { await pic('camp'); await go('look', async () => { put(G.walker.pos.clone().set(12, R().floor(G.walker.pos.clone().set(12, 0, 9)), 9), G.walker.pos.clone().set(-1, -0.12, -0.5).normalize()); await run(1); return info(); }); await pic('camp2'); await go('look', async () => { put(G.walker.pos.clone().set(-39, R().floor(G.walker.pos.clone().set(-39, 0, 9)), 9), G.walker.pos.clone().set(-1, -0.25, -0.35).normalize()); await run(1); return at(); }); await pic('camp3'); await go('fire', async () => { put(new V(8.5, R().floor(new V(8.5, 0, 2.2)), 2.2), new V(-1, 0.05, -0.12).normalize()); await run(1); return at(); }); await pic('camp4'); }
  if (want('school')) { await stage('school'); await pic('school'); await go('forward', async () => { await keep('KeyW', 3.2); return at(); }); await pic('school2'); }
  if (want('field')) { await stage('field'); await pic('field'); await go('boat', async () => { put(G.walker.pos.clone().set(-4, 0.4, -19), G.walker.pos.clone().set(0.5, 0.0, -1).normalize()); await run(1); }); await pic('field2'); }
  if (want('station')) { await stage('station'); await pic('station'); await go('on', async () => { put(G.walker.pos.clone().set(1.5, 1.05, -8), G.walker.pos.clone().set(-0.1, 0.02, -1).normalize()); await run(1); }); await pic('station2'); }
  if (want('party')) { await stage('party'); await pic('party'); await go('on', async () => { put(G.walker.pos.clone().set(6, 0, 3), G.walker.pos.clone().set(-0.4, 0.05, -1).normalize()); await run(1); return info(); }); await pic('party2'); }
  if (want('bed')) { await stage('bedroom'); await pic('bed'); await go('behind', async () => { put(G.walker.pos.clone().set(0, 0, -14), G.walker.pos.clone().set(-0.15, 0.12, 1).normalize()); await run(1); }); await pic('bed2'); await go('near', async () => { const h = R().here; h.z = -30; h.arrive(); h.place(); put(G.walker.pos.clone().set(5, 0, -5), G.walker.pos.clone().set(-0.2, 0.18, -1).normalize()); await run(1); return at(); }); await pic('bed3'); await go('top', async () => { put(G.walker.pos.clone().set(4.2, 6, -31.5), G.walker.pos.clone().set(-0.8, 0.0, -0.75).normalize()); await run(1); return at(); }); await pic('bed4'); }
  // All of it, by the keys: `play wake`, `play better` or `play leave`. Eyes are turned by hand, everything else is W, S, E and the numbers.
  if (want('play')) {
    const end = ['wake', 'better', 'leave'].find(want) ?? 'better', step = (n, f, a) => go(n, f, a), is = (id, r) => { ok(id, r?.stage === id || r === true); if (r?.stage !== id) { done(); throw new Error(`stuck before ${id}`); } };
    await step('hands', () => {
      window.eye = async (x, y, z, secs = 0.5) => { face(new V(x, y, z)); await run(secs); return at(); };
      window.to = async (x, z, back = false, near = 0.4, max = 14) => { const W = G.walker, k = back ? 'KeyS' : 'KeyW', id = R().here.id; let t = 0; G.input.fake(k, true); while (t < max && R()?.here.id === id && Math.hypot(W.pos.x - x, W.pos.z - z) > near) { const s = back ? -1 : 1; face(new V(W.pos.x + (x - W.pos.x) * s * 9, W.pos.y + 1.66, W.pos.z + (z - W.pos.z) * s * 9)); await run(0.1); t += 0.1; } G.input.fake(k, false); await run(0.1); return { off: F(Math.hypot(W.pos.x - x, W.pos.z - z), 1), ...at() }; };
      window.say = async (...w) => { const o = []; for (const q of w) { const v = G.talk.view, i = v?.options.findIndex((x) => x.label.includes(q)) ?? -1; if (i < 0) { o.push(`NOT THERE: ${q} in ${v?.options.map((x) => x.label)}`); break; } await tap(`Digit${i + 1}`); await run(0.4); o.push(v.options[i].label); } return o; };
      window.act = async () => { const p = prompts(); await tap('KeyE'); await run(0.3); return p; }; window.shut = () => run(0.3);
      window.on = async (id) => { await until(() => R()?.here.id === id && R().ready, 60); await run(0.6); return at(); };
    });
    console.log(await step('camp', async () => { const r = [await to(-41.5, 5.2), await act()]; r.push(G.talk.view?.line); r.push(await say('So I should keep', 'And if I see', 'Go down')); return r; })); is('school', await step('school', () => on('school')));
    if (want('half')) { await step('leaving half way', async () => { await tap('KeyB'); await run(1); return { mode: G.mode, inside: !!R() }; }); await pic('half-out'); }
    await step('wall', async () => { const r = [await to(0, -14)]; await eye(0, 1.6, 20, 1); await eye(0, 1.6, -43, 0.5); return [...r, R().here.show]; }); await pic('p-end');
    await step('drawing', async () => { const r = [await to(1.7, -19.3), await act()]; r.push(document.querySelector('.reader, .read, [role=dialog]:not([hidden])')?.textContent?.slice(0, 80)); await shut(); return r; });
    await step('door', async () => { const o = []; for (let i = 0; i < 6 && R().here.show !== 3; i++) { await eye(0, 1.6, 20, 1); await eye(0, 1.6, -43, 0.6); o.push(R().here.show); } return o; });
    await step('behind', () => eye(0, 1.4, 40, 0.2)); await pic('p-coat'); await step('door again', async () => { const o = [{ coat: R().coat.pos.toArray().map((x) => F(x)), on: R().coat.on }]; for (let i = 0; i < 6 && R().here.show !== 3; i++) { await eye(0, 1.6, 20, 1); await eye(0, 1.6, -43, 0.6); } return o; }); await pic('p-door');
    await step('through', async () => [await to(0, -41.6), await act()]); is('field', await step('field', () => on('field')));
    await step('boat', async () => [await to(0.6, -24), await to(2.2, -28.5, false, 0.3)]); await step('up', async () => { face(G.walker.pos.clone().add(new V(0, 9, -0.4))); await run(1.4); return R().here.level; }); await pic('p-up'); await step('sea', () => eye(-30, 1, -10, 0.6)); await pic('p-sea');
    await step('wall', async () => [await to(1.2, -30.0, false, 0.25), prompts(), await act()]); is('station', await step('station', () => on('station')));
    await step('ticket', async () => { const r = [await to(-1.3, -4, false, 0.3), await act()]; await shut(); return r; });
    await step('moon', async () => { const r = [await to(1.8, -14), await to(1.9, -19), await to(0.4, -27, false, 0.25)]; await eye(0.4, 2, -43, 1.5); return [...r, R().here.lit, toasts()]; }); await pic('p-moon');
    await step('lit statue', () => eye(0.4, 2.5, -17, 0.2)); await pic('p-statue');
    await step('train', async () => { await eye(-60, 2, -14, 0.3); const z = []; for (let i = 0; i < 30 && R().here.z < -14; i++) { await run(1); z.push(F(R().here.z, 0)); } return z; }); await step('to it', () => to(1.2, -20)); await step('look', () => eye(6, 2, -6, 0.3)); await pic('p-train');
    await step('board', async () => [await to(3.2, -5, false, 0.5), await act()]); is('party', await step('party', () => on('party')));
    await step('yellow', async () => { const r = []; for (let i = 0; i < 12 && !(R().here.known > 0.3); i++) { const o = R().here.one.p; r.push(await to(o.x + (i % 3 - 1), Math.min(8, o.z + 3.5 + i * 0.2), true, 0.6, 9)); await eye(o.x, 1.5, -14 - (o.z + 10) , 1.2); } return [r.length, R().here.known, at()]; }); await pic('p-yellow');
    console.log(await step('talk', async () => { const r = [await act()]; r.push(await say('Who went away'), G.talk.view?.line, await say('And did they', 'Thank you')); return r; }));
    await step('new door', async () => { await eye(14, 1.5, 3, 1); await eye(-6, 1.5, 10, 0.5); return [R().here.door.visible, await to(-6, 8.4, false, 0.5), await act()]; }); is('bedroom', await step('bedroom', () => on('bedroom')));
    await step('backwards', async () => [await to(0, -34, true, 0.6, 30), F(R().here.z), R().here.near]); await step('turn', () => eye(0, 5, -80, 0.4)); await pic('p-bed');
    await step('climb', async () => { const z = R().here.z; return [await to(16.4, z + 4.8 + 2, false, 0.6, 20), await to(16.4, z + 4.8, false, 0.4), await to(4, z + 4.8, false, 0.4, 14), await to(3.6, z - 3, false, 0.5), await to(2.8, z - 3.7, false, 0.5)]; }); await step('see them', () => eye(0, 7, 0, 0)); await step('at face', () => eye(-1, 6.8, 0, 0)); await step('face', async () => { const z = R().here.z; return eye(-0.2, 7.3, z - 5.1, 0.6); }); await pic('p-face');
    console.log(await step('speak', async () => { const r = [await act()]; r.push(await say('There is somebody', 'It is them', 'It wants to')); return r; }));
    if (end === 'wake') await step('end', () => say('Wake up', 'Now')); if (end === 'leave') await step('end', () => say('I will leave', 'Good night'));
    if (end === 'better') { await step('fetch', async () => { const r = await say('Stay asleep'), z = R().here.z; await eye(-3, 7, z - 20, 0.2); let t = 0; for (; t < 60 && R().here.bringing < 2; t++) await run(1); return [r, t, R().here.bringing, R().coat.pos.toArray().map((x) => F(x, 1))]; }); await step('look round', async () => { const p = R().coat.pos; await eye(p.x, 7.6, p.z, 0.4); }); await pic('p-goodnight'); await step('end', () => say('Listen', 'Listen', 'Listen', 'Listen', 'Leave them')); }
    is('shoulder', await step('back', () => on('shoulder'))); await step('watch', async () => { await run(21); return [toasts(), at()]; }); await pic(`p-${end}-camp`);
    await step('out', async () => { put(R().door.pos.clone(), new V(-1, 0, 0)); await run(0.4); const p = prompts(); await tap('KeyE'); await run(0.5); return [p, G.mode, !!R()]; }); await step('face', async () => { while (!N().outside.ready) { await run(0.1); await new Promise((r) => setTimeout(r, 50)); } await from([-0.03, 0.18, -0.55], [0.04, 0.0, 0]); await run(24); return toasts(); }); await pic(`p-${end}-out`);
    const r = await s.enter(); ok('in again', !!r?.name); await pic('p-again');
  }
  // Everything else a person might try.
  if (want('odd')) {
    const stage2 = async (id) => { await stage(id); };
    await stage2('field'); await go('leave with B', async () => { await tap('KeyB'); await run(1); return [G.mode, !!R()]; });
    await go('wait', async () => { while (!N().outside?.ready) { await run(0.1); await new Promise((r) => setTimeout(r, 50)); } return info(); });
    await s.enter(); ok('back to the field', (await go('chair', async () => { put(R().here.start().pos.clone().set(-41.6, R().floor(new V(-41.6, 0, 4)), 4), new V(-1, 0, 0)); await run(0.4); const p = prompts(); await tap('KeyE'); await until(() => R().here.id !== 'shoulder' && R().ready, 60); await run(0.4); return [p, R().here.id]; }))?.[1] === 'field');
    await go('first person', async () => { G.save.third = false; await tap('KeyV'); await run(0.5); return G.walker.third; }); await pic('o-v');
    await stage2('school'); await go('caught', async () => { const d = R(); put(new V(0, 0, -10), new V(0, 0, -1)); d.coat.place(new V(0, 0, 0), G.walker.pos); await run(6); return [toasts().slice(-2), G.walker.pos.toArray().map((x) => F(x, 1)), F(d.coat.pos.distanceTo(G.walker.pos), 1)]; });
    await stage2('party'); await go('gun', async () => { await arm(ARMS[0]?.id ?? Object.values(ARMS)[0].id); const g = R().here.guests[3].p; await shoot(() => new V(g.x, 1.2, g.z), 2); return [G.armed.drawn, toasts().slice(-2)]; }); await pic('o-gun');
    await stage2('shoulder'); await go('gun in camp', async () => { const q = R().here.souls[1].p; put(new V(-34, R().floor(new V(-34, 0, 5)), 5), new V(-1, 0, 0)); await run(0.3); face(new V(q.x, q.y + 1.1, q.z)); const W = G.walker, f = W.pos.clone().add(new V(0, 1.6, 0)), l = R().quarry.line(f, new V(q.x, q.y + 1.1, q.z).sub(f).normalize(), 60); await shoot(() => new V(q.x, q.y + 1.1, q.z), 2.5); return [l?.d, G.armed.drawn, toasts().at(-1), [...R().here.folk.duck].map((x) => F(x, 1)).slice(0, 3)]; }); await pic('o-camp');
    await go('fell', async () => { const f = R().fell(); await run(0.5); return [f, at().feet]; });
  }
  if (want('cost')) { const seen = {}; for (const id of ['shoulder', 'school', 'field', 'station', 'party', 'bedroom']) { await stage(id); seen[id] = await go(`cost ${id}`, async () => { await run(3); const r = R(), u = r.update.bind(r), t = []; r.update = (a, b) => { const n = performance.now(); u(a, b); t.push(performance.now() - n); }; await run(4); delete r.update; t.sort((a, b) => a - b); const i = G.world.renderer.info; i.autoReset = false; i.reset(); await see(); const o = { ms: F(t.reduce((a, b) => a + b, 0) / t.length), p95: F(t[Math.floor(t.length * 0.95)]) }; i.reset(); G.step(1e-5); Object.assign(o, { calls: i.render.calls, tris: i.render.triangles }); i.autoReset = true; return o; }); }
    const cycle = () => go('in and out', async () => { await tap('KeyB'); await run(1.5); while (!N().outside?.ready) { await run(0.1); await new Promise((r) => setTimeout(r, 50)); } await see(); return [G.mode, info()]; }); await cycle(); for (let k = 0; k < 2; k++) { await s.enter(); for (const id of ['school', 'field', 'station', 'party', 'bedroom']) await stage(id); await cycle(); } }
  done();
};
