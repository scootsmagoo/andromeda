// The Last Admiral, played. Parts: far lamps hail wake strafe trench breach heart flee end over kind gear cost tour, and `play` for all of it by its keys.
import { play } from './lib/play.mjs';
export default async (page, shot, base) => {
  const { go, look, ok, done } = await play(page, shot, base); const parts = process.argv.slice(3), want = (p) => !parts.length || parts.includes(p);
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
  if (want('cost')) {
    await go2('cost'); for (const [n, s, p, q] of [['outside', 'strafe', [1500, 700, -7000], [0, 0, -3000]], ['close', 'strafe', [560, 260, -2200], [300, 100, -1200]], ['hall', 'breach', [0, -180, 1900], [0, -160, 3000]]]) await go(`cost ${n}`, async ([s, p, q]) => {
      await stage(s); await sit(p, q); await see(); const i = G.world.renderer.info, all = { calls: i.render.calls, tris: i.render.triangles }, S = W.ship; const hide = []; for (const c of [...G.world.scene.children, ...G.world.fx.children]) if (c.visible) { c.visible = false; G.world.draw === null; const t0 = i.render.triangles; hide.push(c); }
      for (const c of hide) c.visible = true; const t = performance.now(); for (let k = 0; k < 120; k++) W.update(1 / 60, WC); return { ...all, ms: F((performance.now() - t) / 120, 3) };
    }, [s, p, q]);
  }
  done();
};
