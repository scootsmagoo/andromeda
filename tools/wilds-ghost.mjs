// The Last Admiral, played. Parts: far lamps hail wake strafe trench breach heart flee end over kind gear cost tour, and `play` for all of it by its keys.
import { play } from './lib/play.mjs';
export default async (page, shot, base) => {
  const { go, look, ok, done } = await play(page, shot, base); const parts = process.argv.slice(3), want = (p) => !parts.length || parts.includes(p);
  if (process.env.BARE) await page.addStyleTag({ content: '#hud, .hud, [class^=hud-] { display: none !important; }' });
  await page.evaluate(() => {
    /** A place in the ship's own axes, in system space, and back. */
    window.at3 = (x, y, z) => W.ship.toWorld(new V(x, y, z), new V()); window.me = () => W.ship.toLocal(G.flight.pos, new V()).toArray().map((v) => Math.round(v));
    window.sit = async (p, q, secs = 0.4) => { G.flight.place(at3(...p), at3(...q)); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; G.chase.quat.copy(G.flight.quat); await run(secs); G.flight.vel.set(0, 0, 0); };
    window.stage = async (s) => { G.talk.close(); W.reset(s); W.film = null; W.ship.sweepK = s === 'over' || s === 'quiet' ? 0 : 1; await run(0.1); };
    window.state = () => ({ stage: W.stage, me: me(), v: Math.round(G.flight.vel.length()), hull: F(WC.deals.fitout.hull), shield: Math.round(WC.combat.shield), goal: document.querySelector('.hud-goal')?.textContent, p: prompts(), t: toasts() });
    /** Flies towards places one after another by the mouse and the throttle, as a hand would. */
    window.fly = async (list, { near = 90, max = 60, boost = false, each } = {}) => { let t = 0, i = 0; G.input.fake('KeyW', true); if (boost) G.input.fake('ShiftLeft', true); while (i < list.length && t < max) { const p = list[i]; if (Math.hypot(...me().map((v, k) => v - p[k])) < near) { i++; continue; } point(at3(...p)); each?.(t); await run(1 / 30); t += 1 / 30; } G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); return { got: i, of: list.length, t: F(t, 1), ...state() }; };
    /** Leans on the controls towards a point, no faster than the ship can turn. */
    window.point = (p) => { const f = G.flight, d = p.clone().sub(f.pos).normalize(), n = new V(0, 0, -1).applyQuaternion(f.quat), w = n.angleTo(d), v = f.vel.clone(), k = Math.min(1, (1.3 / 30) / Math.max(w, 1e-4)), t = f.throttle; n.lerp(d, k).normalize(); f.place(f.pos.clone(), f.pos.clone().addScaledVector(n, 1000)); f.vel.copy(v); f.throttle = t; G.chase.quat.slerp(f.quat, 0.12); };
    /** One frame of a fair pilot at one of a list of foes: in, firing, and away before the wall. */
    let off = 0, hand = false; const fire = (b) => { if (b !== hand) { hand = b; G.input.fake('Mouse0', b); } };
    window.dogfight = (list, { close = 420, out = null, r = 2.2 } = {}) => {
      const f = G.flight, l = me(), up = list.filter((o) => o.hull > 0 && (!o.gap || o.gap(f.pos) < 1e5)); up.sort((a, b) => a.pos.distanceTo(f.pos) - b.pos.distanceTo(f.pos)); off -= 1 / 30; const o = up[0]; if (!o) { fire(false); const s = Math.sign(l[0]) || 1; point(at3(s * 1100, 350, l[2] + (l[2] > 0 ? -1500 : 1500))); return; }
      const d = o.pos.distanceTo(f.pos), t = W.ship.toLocal(o.pos, new V()); if (off < 0 && d < close) off = r; if (off > 0) { fire(false); point(out ? at3(...out(l, t)) : at3(l[0] + Math.sign(t.x || 1) * 700, l[1] + 350, l[2] + 500)); return; }
      const lead = o.pos.clone().addScaledVector(o.vel.clone().sub(f.vel), d / 1400); point(lead); fire(new V(0, 0, -1).applyQuaternion(f.quat).angleTo(lead.sub(f.pos)) < 0.05 && d < 2300);
    };
    window.battle = async (cond, max, each) => { let t = 0; const from = { falls: W.falls, hull: WC.deals.fitout.hull }, hits = {}; let low = 1, by = 'shot'; const hurt = WC.hurt, C = WC.combat; let sh = C.shield + 100 * WC.deals.fitout.hull; WC.hurt = (n, p) => { by = `hurt${n}`; hits[by] = (hits[by] ?? 0) + 1; hurt.call(WC, n, p); }; G.input.fake('KeyW', true); while (!cond() && t < max) { each(t); low = Math.min(low, WC.deals.fitout.hull); await run(1 / 30); t += 1 / 30; const n = C.shield + 100 * WC.deals.fitout.hull; if (n < sh - 1 && by === 'shot') hits.shot = F((hits.shot ?? 0) + sh - n, 0); by = 'shot'; sh = n; } WC.hurt = hurt; fire(false); G.input.fake('KeyW', false); return { t: F(t, 0), won: !!cond(), falls: W.falls - from.falls, low: F(low), hits, ...state() }; };
  });
  const go2 = async (n, off = 13000, dir = [0.35, 0.12, -1]) => go(`${n}: there`, async ([o, d]) => wild('ghost', o, d), [off, dir]);
  if (want('far')) { console.log(await go2('far', 24000)); await go('q', async () => { await stage('quiet'); return state(); }); await look('ghost-far'); await go('close', async () => { await sit([1500, 500, -9000], [0, 0, -1000]); G.talk.close(); W.stage = 'quiet'; return state(); }); await look('ghost-dark'); }
  if (want('look')) {
    await go2('look'); await go('lit', async () => { await stage('strafe'); W.fight = () => {}; await run(1); return state(); });
    for (const [n, p, q] of [['bow', [1500, 700, -7000], [0, 0, -3000]], ['side', [1500, 350, -2500], [100, 50, 300]], ['near', [560, 260, -2200], [300, 100, -1200]], ['whole', [7500, 2200, -4500], [0, 0, 0]], ['stern', [1800, 1500, 6200], [0, 200, 2500]]]) { await go(n, async ([p, q]) => { await sit(p, q); return me(); }, [p, q]); await look(`ghost-${n}`); }
  }
  if (want('in')) {
    await go2('in'); await go('lit', async () => { await stage('breach'); await run(0.5); return state(); });
    for (const [n, p, q] of [['hole', [1250, 60, -1350], [400, -70, -900]], ['way', [215, -90, -640], [120, -105, -330]], ['way2', [0, -150, 250], [0, -150, 1000]], ['hall', [0, -180, 1900], [0, -160, 3000]], ['hall2', [120, -60, 2350], [-200, -200, 1900]], ['heart', [0, -170, 3110], [0, -20, 3350]]]) { await go(n, async ([p, q]) => { await sit(p, q); return me(); }, [p, q]); await look(`ghost-${n}`); }
  }
  if (want('trench')) { await go2('trench'); await go('t', async () => { await stage('trench'); await sit([0, 235, -2200], [0, 215, -800]); return state(); }); await look('ghost-trench'); await go('t2', async () => { await sit([0, 600, -3100], [0, 200, -1500]); return state(); }); await look('ghost-trench-in'); }
  const Bot = {
    strafe: () => battle(() => W.stage !== 'strafe', 420, (t) => { const boys = W.boys.foes.filter((o) => o.hull > 0 && o.pos.distanceTo(G.flight.pos) < 700); dogfight(boys.length > 2 ? boys : [...W.guns, ...W.bays]); if (Math.floor(t * 30) % 240 === 0) G.input.fake('KeyR', true); else G.input.fake('KeyR', false); }),
    trench: () => { let mode = 'in'; return battle(() => W.stage !== 'trench', 300, () => { const l = me(); if (mode === 'in') { point(at3(0, 330, -2700)); if (Math.hypot(l[0], l[1] - 330, l[2] + 2700) < 260) mode = 'run'; else if (l[1] < 700 && l[2] > -2400) point(at3(l[0], 1400, l[2] - 200)); } else { const q = W.pylons.find((o) => o.hull > 0 && W.ship.toLocal(o.pos, new V()).z > l[2] + 60); if (q) { point(q.pos.clone().lerp(at3(0, 245, l[2] + 300), W.ship.toLocal(q.pos, new V()).z - l[2] < 260 ? 1 : 0)); G.input.fake('Mouse0', true); } else { mode = 'in'; G.input.fake('Mouse0', false); point(at3(0, 1200, l[2] + 200)); } } }).then((r) => { G.input.fake('Mouse0', false); return r; }); },
    inside: () => fly([[900, 0, -1120], [560, -70, -940], [250, -90, -800], [110, -190, -380], [-100, -230, 120], [0, -200, 640], [0, -200, 1200], [0, -190, 1740], [0, -185, 2500], [0, -185, 2930]], { near: 55, max: 150, each: () => { G.flight.throttle = 1; } }),
    heart: async () => { console.log(JSON.stringify(await fly([[0, -185, 2930], [0, -150, 3090]], { near: 40, max: 20 }))); return battle(() => W.stage !== 'heart', 200, (t) => { dogfight(W.foes(), { close: 175, r: 1.3, out: (l, q) => { const a = Math.atan2(l[2] - 3350, l[0]) + 1.1; return [Math.cos(a) * 250, -20 + 60 * Math.sin(t), 3350 + Math.sin(a) * 250]; } }); }); },
    out: () => fly([[-40, 160, 3250], [0, 60, 3120], [0, 60, 2600], [0, 60, 1000], [0, 60, -1000], [0, 60, -3000], [0, 60, -4590], [0, 60, -5200]].filter((p) => p[2] < me()[2] - 40), { near: 80, max: 90, each: () => { if (W.film) G.input.fake('KeyW', false); } }),
  };
  await page.evaluate((b) => { window.Bot = Object.fromEntries(Object.entries(b).map(([k, f]) => [k, eval(f)])); }, Object.fromEntries(Object.entries(Bot).map(([k, f]) => [k, `(${f})`])));
  if (want('play')) {
    await go2('play', 16000); await go('approach', async () => { aim(WC.at); await keep('KeyW', 20); return state(); }); await go('hail', async () => [await until(() => W.stage === 'hail', 60), W.ship.toLocal(G.flight.pos, new V()).length() | 0, WC.talk.isOpen]); await look('ghost-hail');
    await go('answer', async () => { await tap('Digit2'); const t = await until(() => W.film, 10); return [t, W.stage]; }); for (const n of [1, 2, 3]) { await go('wake', async () => { await run(2.4); return [W.film?.t, W.ship.lit]; }); await look(`ghost-wake${n}`); }
    await go('strafe', async () => { await until(() => !W.film, 9); return state(); });
    await go('first', async () => { await battle(() => false, 25, () => dogfight([...W.guns, ...W.bays])); return state(); }); await look('ghost-fight1'); await go('rest', () => Bot.strafe()); await look('ghost-strafed');
    await go('trench', () => Bot.trench()); await look('ghost-open'); await go('wait', async () => { await until(() => !W.film, 9); return state(); }); await go('inside', () => Bot.inside()); await look('ghost-heart1'); await go('heart', () => Bot.heart()); await look('ghost-dead');
    await go('out', () => Bot.out()); for (const n of [1, 2, 3, 4, 5]) { await go('end', async () => { await run(n === 1 ? 0.7 : 3); return [W.film?.t, W.stage]; }); await look(`ghost-end${n}`); } await go('over', async () => { await until(() => W.stage === 'over', 20); await run(4); return { ...state(), rack: G.wild.rack.owned(), cr: G.save.credits, has: G.save.wild }; }); await look('ghost-over');
  }
  for (const n of ['strafe', 'trench2', 'inside', 'heart', 'flee', 'end']) if (parts.includes(n)) { const s = { trench2: 'trench', inside: 'breach', end: 'flee' }[n] ?? n, b = { trench2: 'trench', flee: 'out', end: 'out' }[n] ?? n;
    await go2(n); console.log(await go(n, async ([s, b, n]) => { await stage(s); W.put(s); await run(0.5); if (n === 'end') await sit([0, 60, -3600], [0, 60, -5000]); return Bot[b](); }, [s, b, n])); await look(`ghost-${n}`);
    if (n === 'end' || n === 'flee') { for (const k of [1, 2, 3, 4, 5]) { await go('end', async () => { await run(2.7); return [F(W.film?.t ?? -1), W.stage]; }); await look(`ghost-end${k}`); } await go('over', async () => { await until(() => W.stage === 'over', 20); await run(3); return state(); }); await look('ghost-over'); }
  }
  if (parts.includes('dbg')) { await go2('dbg');
    console.log(JSON.stringify(await go('heart', async () => { await stage('heart'); await sit([0, -150, 3090], [0, -20, 3500]); const out = []; let n = 0; const real = dogfight; await battle(() => W.stage !== 'heart', 20, (t) => { real(W.foes(), { close: 175, r: 1.3, out: (l) => { const a = Math.atan2(l[2] - 3350, l[0]) + 1.1; return [Math.cos(a) * 250, -20 + 60 * Math.sin(t), 3350 + Math.sin(a) * 250]; } }); if (n++ % 15 === 0) out.push([...me(), G.flight.vel.length() | 0, W.foes().map((o) => [o.hull | 0, o.pos.distanceTo(G.flight.pos) | 0, F(new V(0, 0, -1).applyQuaternion(G.flight.quat).angleTo(o.pos.clone().sub(G.flight.pos)))].join('/')).join(' ')]); }); return out; })));
    console.log(JSON.stringify(await go('flee', async () => { await stage('flee'); W.put('flee'); await run(0.3); const out = []; G.input.fake('KeyW', true); for (let i = 0; i < 24; i++) { await run(0.4, 1 / 30, () => point(at3(0, 60, me()[2] - 600))); out.push([...me(), G.flight.vel.length() | 0, W.fireZ | 0, F(W.gap(G.flight.pos), 0), F(WC.combat.shield, 0)]); } G.input.fake('KeyW', false); return out; })));
  }
  if (parts.includes('at')) { // at <stage> <x,y,z> <x,y,z> [name]: one picture from anywhere.
    const [, S, p, q, n = 'at'] = parts.slice(parts.indexOf('at')); await go2('at'); console.log(await go('at', async ([s, p, q]) => { await stage(s); await sit(p, q, 0.6); return me(); }, [S, p.split(',').map(Number), q.split(',').map(Number)])); await look(`ghost-${n}`);
  }
  if (want('cost')) {
    await go2('cost'); for (const [n, s, p, q] of [['outside', 'strafe', [1500, 700, -7000], [0, 0, -3000]], ['close', 'strafe', [560, 260, -2200], [300, 100, -1200]], ['hall', 'breach', [0, -180, 1900], [0, -160, 3000]]]) await go(`cost ${n}`, async ([s, p, q]) => {
      await stage(s); await sit(p, q); await see(); const i = G.world.renderer.info, all = { calls: i.render.calls, tris: i.render.triangles }, S = W.ship; const hide = []; for (const c of [...G.world.scene.children, ...G.world.fx.children]) if (c.visible) { c.visible = false; G.world.draw === null; const t0 = i.render.triangles; hide.push(c); }
      for (const c of hide) c.visible = true; const t = performance.now(); for (let k = 0; k < 120; k++) W.update(1 / 60, WC); return { ...all, ms: F((performance.now() - t) / 120, 3) };
    }, [s, p, q]);
  }
  done();
};
