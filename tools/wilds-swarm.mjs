// The Murmuration: what it looks like, and playing it from end to end with the keys. Parts: far, shape <id> [dist up yaw], play <stage>, after, gear, nan.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args = []) => {
  const part = args[0] ?? 'far', P = await play(page, shot, base), { go, look, done } = P; console.log('part', part);
  await page.evaluate(() => {
    window.S = () => ({ stage: W.stage, step: W.step, t: F(W.t, 1), shape: W.m.shape, form: F(W.m.form), film: W.film ? F(W.film.t, 1) : 0, v: F(G.flight.vel.length(), 0), hull: F(G.combat.hull ?? 0, 2), sh: F(G.combat.shield ?? 0, 0), ward: F(W.shield), goal: W.goal()?.step, mode: G.mode });
    window.press = (c, on) => G.input.fake(c, on); window.off = () => ['KeyA', 'KeyW', 'KeyS', 'ShiftLeft', 'Mouse0', 'Space', 'KeyC'].forEach((k) => press(k, false));
    window.hush = async () => { for (let i = 0; i < 4 && G.talk.isOpen; i++) { await tap('Escape'); await run(0.3); } };
    window.ORDER = ['meet', 'hand', 'bird', 'echo', 'tag', 'city', 'raid', 'leave', 'map', 'dragon', 'face', 'door', 'after'];
    window.upTo = (s) => { for (const w of ORDER.slice(0, ORDER.indexOf(s))) G.wild.done('swarm', w); if (s === 'after') G.wild.done('swarm', 'over'); };
    window.know = async (...ids) => { for (let i = 0; i < 400; i++) { if (ids.every((q) => W.m.knows(q))) return i; await run(0.05); await new Promise((r) => setTimeout(r, 100)); } return 'never'; };
    /** Points the ship and holds keys: `to` gives where, `stop` when to leave off. */
    window.flyTo = async (to, stop, max = 60, o = {}) => { let t = 0; await hush(); while (!stop() && t < max && G.mode !== 'dead') { const p = to(); if (p && !W.film) { const d = p.distanceTo(G.flight.pos); aim(p); press('Mouse0', !!o.fire && d < 1900); press('KeyW', d > (o.near ?? 60)); press('KeyS', d < (o.near ?? 60)); press('ShiftLeft', d > (o.boost ?? 5000)); } await run(0.1); t += 0.1; } off(); return `${F(t, 0)}s ${JSON.stringify(S())}`; };
    window.lead = (o) => { const d = o.pos.distanceTo(G.flight.pos); return o.pos.clone().addScaledVector(o.vel.clone().sub(G.flight.vel), d / 1600); };
    /** A camera of its own, metres from the figure, in its own axes. */
    window.eye = (off, at, fov = 55) => { W.camera = (pos, quat) => { const m = W.m, p = new V(...off).applyQuaternion(m.quat).add(m.at), l = new V(...at).applyQuaternion(m.quat).add(m.at), o = new G.world.camera.constructor(); o.position.set(0, 0, 0); o.lookAt(l.sub(p)); pos.copy(p); quat.copy(o.quaternion); return fov; }; };
  });
  if (process.env.BARE) await page.addStyleTag({ content: '.hud, [class^=hud] { visibility: hidden !important }' });
  if (part === 'far') { await go('go', async () => { const r = await wild('swarm'); await run(8); return [r, S()]; }); await look('far'); await go('in', async () => { const r = await wild('swarm', 26e3, [0.3, 0.1, 1]); await run(3); return S(); }); await look('mid'); await go('inside', async () => { await flyTo(() => W.m.mid, () => G.flight.pos.distanceTo(W.m.mid) < 3500, 25); press('KeyW', true); await run(2); return S(); }); await look('in'); await go('on', async () => { await run(2.5); off(); return S(); }); await look('in2'); }
  if (part === 'shape') {
    const views = { hand: [[3000, 6500, 14000], [0, 3800, 0]], bird: [[-5200, 2300, 5600], [0, 0, 0]], horse: [[9000, 4200, 4500], [0, 2900, 0]], city: [[3500, 4200, 14500], [0, 2200, 0]], people: [[600, 3600, 12500], [1300, 3200, 0]], map: [[-3000, 800, 15500], [0, 0, 0]], dragon: [[9000, 3000, 2500], [0, 0, -2500]], face: [[2600, 5600, 13500], [0, 5000, 0]], door: [[-4200, 3600, 14500], [0, 4600, 0]], ship: [[6000, 4000, 8500], [0, 0, 0]] };
    await go('go', async () => { upTo('after'); const r = await wild('swarm', 22e3, [0, 0, 1]); return r; });
    for (const id of (args[1] ?? 'hand').split(',')) { await go(id, async ([id, v]) => { await know(id); W.greeted = true; W.stage = 'after'; if (id !== 'people') W.ask(['ship', 'horse', 'map', 'city', 'dragon', 'bird', 'face', 'door', 'hand'].indexOf(id)); if (id === 'people') W.pose('people', { unit: 1000, secs: 3 }, 14000, -3000); eye(...v); await run(9); return S(); }, [id, views[id]]); await look(`s-${id}`); }
  }
  done();
};
