// The Other Side: looked at, walked through and finished. `tools/strange-mirror.mjs <parts>`: out in rooms play1 play2 duel ends odd perf leak close, `whole` for all of it in one go from the ship and back, `clean` for no writing on the pictures.
import { play } from './lib/play.mjs';
import { strange } from './strange.mjs';
const helpers = () => {
  Object.assign(window, {
    /** Opens the first so many gates and comes in again at the one after. */
    from: async (n, more = []) => { const all = ['hand', 'plates', 'levels', 'trust', 'gong', 'light', 'table'].slice(0, n); G.save.strange.mirror = ['been', ...all, ...more]; G.strange.shut(); G.strange.enter(); for (let i = 0; i < 400 && !R().ready; i++) { await run(0.03); await new Promise((r) => setTimeout(r, 10)); } await run(1.2); },
    /** Walks, by holding W, over flat places in here. */
    go: async (x, z, near = 0.35, max = 30) => { let t = 0; const at = () => G.walker.pos, d = () => Math.hypot(at().x - x, at().z - z); G.input.fake('KeyW', true); while (d() > near && t < max) { const f = new V(x - at().x, 0, z - at().z).normalize(); G.walker.look.copy(f); await run(0.05); t += 0.05; } G.input.fake('KeyW', false); await run(0.35); return d() < near + 0.5; },
    /** Looks along x, z with the head at a pitch. */
    head: (x, z, pitch = -0.08) => { G.walker.look.set(x, 0, z).normalize(); G.walker.pitch = pitch; },
    pick: async (s) => { const o = [...document.querySelectorAll('.talk ol button')].find((b) => b.textContent.includes(s)); if (!o) return 'no ' + s; o.click(); await run(0.15); return document.querySelector('.talk-line')?.textContent ?? ''; },
    line: () => [...document.querySelectorAll('.talk ol button span')].map((e) => e.textContent),
    it: () => R().it.pos.toArray().map((v) => F(v, 1)), me: () => G.walker.pos.toArray().map((v) => F(v, 1)), saved: () => G.save.strange.mirror?.join(' '),
  });
};
export default async (page, shot, base, args) => {
  const kit = await play(page, shot, base), { go, look, ok, done } = kit, has = (p) => !args.length || args.includes(p);
  const s = await strange(kit, 'mirror'); await page.evaluate(helpers);
  if (has('clean')) await page.addStyleTag({ content: 'body *:not(canvas):not(:has(canvas)) { visibility: hidden !important }' });
  if (has('out')) {
    await look('out-far');
    const at = (n, d, side = 0, up = 0) => go(n, async ([d, side, up]) => { const o = N().outside, f = G.flight, p = o.at.clone().addScaledVector(o.n, d).addScaledVector(o.x, side).addScaledVector(o.y, up); f.place(p, o.at); f.vel.set(0, 0, 0); f.throttle = 0; await run(1.2); }, [d, side, up]);
    await at('two', 2600, 500, 100); await look('out-2600'); await at('near', 700, 60, 20); await look('out-700'); await at('close', 160, 10, 5); await look('out-160'); await at('edge', 60, 3400, 500); await look('out-edge'); await at('edge2', 900, 3000, 300); await look('out-slant');
  }
  if (has('perf')) await go('perf outside', async () => { const o = N().outside, f = G.flight; f.place(o.at.clone().addScaledVector(o.n, 700), o.at); await run(0.6); const u = o.update.bind(o), R = G.world.renderer, r = R.render.bind(R); let ms = 0, k = 0, c = 0, t3 = 0; R.render = (...q) => { r(...q); c = R.info.render.calls; t3 = R.info.render.triangles; }; o.update = (...q) => { const t = performance.now(); u(...q); ms += performance.now() - t; k++; if (k === 20) window.OUT = [c, t3]; }; await run(2); delete o.update; delete R.render; return { mirror: window.OUT, script: F(ms / k, 3) }; });
  const r = await s.enter(); ok('inside', r?.mode === 'foot'); 
  if (has('in')) {
    await look('in-0'); await go('a', async () => { await window.go(3.5, -8); head(-0.35, -1, -0.02); await run(0.6); return [me(), it()]; }); await look('in-1');
    await go('b', async () => { head(-1, -0.25, -0.12); await run(0.6); }); await look('in-2'); await go('c', async () => { head(1, -0.5, 0.02); await run(0.6); }); await look('in-3'); await go('back', async () => { head(-0.1, 1, 0.02); await run(0.6); }); await look('in-4');
  }
  if (has('rooms')) for (const [n, x, z, hx, hz, p] of [[1, 6, -40, -0.5, -1, -0.12], [2, 5, -74, -0.7, -1, -0.12], [3, 5, -102, -0.5, -1, -0.25], [4, 6, -146, -0.4, -1, 0], [5, 5, -170, -0.35, -1, -0.05], [6, 5, -203, -0.4, -1, -0.03], [7, 6, -242, -0.3, -1, 0.02]]) {
    await go(`room ${n}`, async ([n, x, z, hx, hz, p]) => { await from(n); await window.go(x, z); head(hx, hz, p); await run(0.7); return [me(), it(), R().goal()]; }, [n, x, z, hx, hz, p]); await look(`room-${n}`);
  }
  if (has('play1') || has('whole')) {
    ok('hand', await go('hand', async () => { await from(0); await window.go(1, -8); const say = prompts(); await tap('KeyE'); await run(2.4); return R().plan.open.has('hand') && /glass/.test(say); }));
    ok('plates', await go('plates', async () => { await window.go(4, -23); await window.go(4, -38); await window.go(8.9, -38); const was = [me(), it()]; await window.go(8.9, -51); await run(0.3); console.info(JSON.stringify([was, me(), it()])); return R().plan.open.has('plates'); })); await look('play-plates');
    ok('levels', await go('levels', async () => { await window.go(5, -57); await window.go(5, -63); await window.go(5, -81.5); const was = [me(), it()]; await window.go(10, -81.5); await window.go(10, -86.6); await run(0.4); console.info(JSON.stringify([was, me(), it()])); return R().plan.open.has('levels'); })); await look('play-levels');
    ok('trust', await go('trust', async () => { await window.go(5, -96); const P = await import('/src/game/strange/mirror/plan.ts'); for (const [c, r] of P.PATH) { const q = P.cellAt(c, r); if (r === 7 && c === 2) { G.walker.look.set(0, 0, -1); G.input.fake('KeyW', true); await run(0.3); const j = me(); await tap('Space'); await run(0.7); console.info('jump ' + j + ' to ' + me()); G.input.fake('KeyW', false); await run(0.4); } await window.go(q.m, q.z, 0.3); if (!G.walker.grounded || Math.hypot(G.walker.pos.x - q.m, G.walker.pos.z - q.z) > 1) console.info('off at ' + [c, r, ...me()]); if (c === 1 && r === 5) { head(-0.6, -1, -0.25); await run(0.3); await see(); } } console.info(JSON.stringify([me(), it(), toasts()])); await window.go(6, -135.5); return R().plan.open.has('trust'); }));
  }
  if (has('play2') || has('whole')) {
    ok('gong', await go('gong', async (on) => { if (!on) await from(4); await window.go(7, -146); await tap('KeyQ'); await run(0.8); face(new V(10.4, 2.3, -157.6)); await run(0.4); const g = R().it.gun; await tap('Mouse0'); await run(0.02); console.info(JSON.stringify([g, me(), it()])); return true; }, args.includes('whole'))); await look('play-gong');
    ok('gong rung', await go('rung', async () => { for (let i = 0; i < 3 && R().gong.t > 8; i++) { face(new V(10.4, 2.3, -157.6)); await tap('Mouse0'); await run(0.4); } await tap('KeyQ'); await run(2.8); return R().plan.open.has('gong'); }));
    ok('light', await go('light', async () => { await window.go(5, -156); await window.go(5, -160); await window.go(3.6, -164); await window.go(3.6, -170.5); await window.go(6, -174); const say = prompts(); await tap('KeyE'); await run(0.9); console.info(JSON.stringify([say, me(), it(), R().pane, toasts()])); await window.go(3.6, -170.5); await window.go(3.6, -164); await window.go(6, -164); await window.go(6, -174); await tap('KeyE'); await run(1.4); console.info(JSON.stringify([me(), it(), R().pane])); return R().plan.open.has('light'); })); await look('play-light');
    ok('it goes ahead', await go('ahead', async () => { await run(16); return R().it.stance === 'sit'; }));
    ok('sits', await go('table', async () => { await window.go(5, -193); await window.go(5, -200); await window.go(4, -214.6); const say = prompts(); await tap('KeyE'); await run(1.6); console.info(say); return G.talk.isOpen; })); await look('play-table');
    ok('talked', await go('talk', async () => { const out = []; out.push(await pick('Who are')); out.push(await pick('How long')); out.push(await pick('What do you know')); for (let i = 0; i < 4; i++) out.push(await pick('What else')); await pick('What do you want'); await pick('Use it'); await pick('After you'); await run(3); console.info(out.join('\n')); return R().plan.open.has('table') && G.mode === 'foot'; }));
  }
  if (has('whole')) {
    ok('the duel, by talking', await go('talk', async () => { await window.go(4.5, -229); await window.go(4.5, -235); await window.go(4, -248); await run(0.5); await pick('shake'); await pick('Then what'); await pick('All right'); await run(1.4); await tap('KeyE'); for (const s of ['sorry', 'not fair', 'ask you', 'Go on']) await pick(s); await run(4); return R().duel === 'won' && G.talk.isOpen; }));
    ok('home', await go('home', async () => { await pick('Ask'); await pick('Go on'); await pick('I do. '); await run(1.6); await pick('Will you'); await pick('Goodbye'); await run(1.5); console.info(saved()); return /home-me over/.test(saved()); }));
    ok('out', await go('out', async () => { await window.go(2, -267.4); await tap('KeyE'); await run(1); return G.mode === 'ship' && !R(); }));
    ok('through it, by flying', await go('fly', async () => { const o = N().outside, f = G.flight; f.place(o.at.clone().addScaledVector(o.n, 420), o.at); f.vel.set(0, 0, 0); await run(0.3); G.input.fake('KeyW', true); await until(() => R()?.ready, 60); G.input.fake('KeyW', false); await run(1); return G.mode === 'foot'; })); await look('whole-again');
  }
  if (has('close')) {
    await go('close', async () => { await from(7); await window.go(4, -248); await run(0.5); await pick('shake'); await pick('Then what'); await pick('All right'); await window.go(4, -257); await tap('KeyQ'); await run(0.8); face(R().it.chest.clone()); await run(0.5); return [me(), it(), R().it.gun]; }); await look('close-1');
    await go('shot', async () => { for (let i = 0; i < 3; i++) { face(R().it.chest.clone()); await tap('Mouse0'); await run(0.06); } return R().it.hurt; }); await look('close-2');
    await go('caught', async () => { await tap('KeyQ'); await run(1); for (let i = 0; i < 60 && R().duel === 'on'; i++) { const a = R().it.pos, p = G.walker.pos, dx = 9 + a.x, dz = -256 - a.z; await window.go(p.x + Math.max(-1, Math.min(1, dx)), p.z + Math.max(-1, Math.min(1, dz)), 0.2, 1.2); } await run(0.3); const a = R().it.pos; put(a.clone().add(new V(4, 0, 4)), new V(-1, 0, -0.8)); face(R().it.chest.clone()); await run(0.4); return [R().duel, R().it.stance]; }); await look('close-3');
  }
  if (has('duel')) {
    for (const how of ['pool', 'talk', 'fight']) {
      ok(how, await go(how, async (how) => {
        await from(7); await window.go(4, -248); await run(0.5); const first = document.querySelector('.talk-line')?.textContent; await pick('shake'); await pick('Then what'); await pick('All right'); await run(0.4); const out = [first, me(), it()];
        if (how === 'pool') { for (let i = 0; i < 40 && R().duel === 'on'; i++) { const a = R().it.pos, dx = -(-9 - a.x), dz = -256 - a.z, p = G.walker.pos; await window.go(p.x + Math.max(-1, Math.min(1, dx)), p.z + Math.max(-1, Math.min(1, dz)), 0.2, 1.2); } }
        if (how === 'talk') { await run(1); out.push(prompts()); await tap('KeyE'); for (const s of ['sorry', 'not fair', 'ask you', 'Go on']) out.push(await pick(s)); }
        if (how === 'fight') { await tap('KeyQ'); await run(0.7); for (let i = 0; i < 90 && R().duel === 'on'; i++) { face(R().it.chest.clone()); G.input.fake(i % 6 < 3 ? 'KeyD' : 'KeyA', true); await tap('Mouse0'); await run(0.12); G.input.fake('KeyD', false); G.input.fake('KeyA', false); if (i === 6) out.push(R().hull, G.armed.kit.shield); if (G.talk.isOpen) { out.push('beaten'); await pick('Get up'); await tap('KeyQ'); await run(0.6); } } out.push(R().hull, G.armed.kit.shield, G.armed.kit.hull); }
        console.info(JSON.stringify(out)); return R().duel === 'won';
      }, how)); await look(`duel-${how}`);
    }
  }
  if (has('ends')) for (const who of ['me', 'it']) {
    ok(who, await go(who, async (who) => { await from(7, ['met', 'won', 'by-pool']); await window.go(4, -246); await run(2); const o = [G.talk.isOpen, line()]; await pick('Ask'); await pick('Go on'); await run(0.8); o.push(document.querySelector('.talk-line').textContent); console.info(JSON.stringify(o)); return G.talk.isOpen; }, who)); await look(`ask-${who}`);
    ok(`${who} ends`, await go('end', async (who) => { const cr = G.save.purse.credits; await pick(who === 'me' ? 'I do. ' : 'You do. '); await run(1.6); window.L1 = 1; await pick(who === 'me' ? 'Will you' : 'Are you sure'); await pick('Goodbye'); await run(1.5); console.info(JSON.stringify([saved(), G.save.purse.credits - cr, G.save.purse.town.scarf, toasts(), me(), it(), R().goal()])); return /over/.test(saved()); }, who)); await look(`end-${who}`);
    await go('out', async () => { await window.go(2, -267.4); const say = prompts(); await tap('KeyE'); await run(1); return [say, G.mode, !!R()]; }); await look(`after-${who}`);
    await go('again', async () => { const f = G.flight, d = N().outside.door; await run(0.5); await tap('KeyL'); await until(() => R()?.ready, 60); await run(1.4); await window.go(1.2, -9); const say = prompts(); await tap('KeyE'); await run(0.4); return [say, document.querySelector('.talk-line')?.textContent, me(), it()]; }); await look(`again-${who}`);
    await go('shut', async () => { G.talk.close(); G.save.strange.mirror = []; G.save.purse.town.scarf = null; G.armed.dress(null, null); });
  }
  if (has('odd')) {
    ok('falls', await go('fall', async () => { await from(3); await window.go(3, -106.5, 0.5, 6); await run(3); return [me()[1] === 0, toasts()]; }));
    ok('dies', await go('die', async () => { await from(7, ['met']); await window.go(4, -248); await run(0.5); G.armed.kit.shield = 0; G.armed.kit.hull = 5; await run(0.3); const l = document.querySelector('.talk-line')?.textContent; await pick('Get up'); return l && G.armed.kit.hull === 100; }));
    ok('half way', await go('half', async () => { await from(2); put(R().door.pos.clone(), R().door.face.clone()); await run(0.4); await tap('KeyE'); await run(0.6); const out = G.mode; await tap('KeyL'); await until(() => R()?.ready, 60); await run(1); return out === 'ship' && me()[2] < -60 && me()[2] > -70; }));
    await go('v', async () => { await from(1); await tap('KeyV'); await window.go(4, -40); head(-0.6, -1, -0.3); await run(0.5); await tap('KeyQ'); await run(0.8); }); await look('odd-first'); await go('v2', async () => { await tap('KeyV'); await tap('KeyQ'); });
  }
  if (has('perf')) for (const n of [0, 2, 5, 7]) await go(`perf ${n}`, async (n) => { await from(n); await window.go(4, G.walker.pos.z - 6); await see(); const i = G.world.renderer.info, r = { calls: i.render.calls, tris: i.render.triangles }; const u = R(), d = u.update.bind(u); let ms = 0, k = 0; u.update = (...q) => { const t = performance.now(); d(...q); ms += performance.now() - t; k++; }; await run(3); delete u.update; return { ...r, script: F(ms / k, 3), geo: i.memory.geometries, tex: i.memory.textures }; }, n);
  // In and out again a few times: nothing may be left behind.
  if (has('leak')) await go('leak', async () => {
    const i = G.world.renderer.info, out = [], all = () => { const m = new Map(); for (const t of [G.world.scene, G.world.fx]) t.traverse((o) => { if (o.geometry) m.set(o.geometry, `${o.type} ${o.name} ${o.parent?.type} ${o.geometry.type} ${o.geometry.attributes.position?.count}`); }); return m; };
    for (let k = 0; k < 5; k++) { await from(2); await see(); const a = all(), gone = new Set(), n = i.memory.geometries; for (const g of a.keys()) g.addEventListener('dispose', () => gone.add(g)); G.strange.shut(); await run(1); await see(); const b = all(); out.push([n, i.memory.geometries, i.memory.textures, k ? [...a].filter(([g]) => !gone.has(g) && !b.has(g)).map((q) => q[1]) : 0]); }
    return out; });
  done();
};
