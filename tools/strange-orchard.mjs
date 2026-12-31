// The Orchard of Small Worlds, played by its keys. `node tools/shot.mjs tools/strange-orchard.mjs <part>`: out, ...
import { play } from './lib/play.mjs';
import { strange } from './strange.mjs';
export default async (page, shot, base, args) => {
  const kit = await play(page, shot, base), { go, look, ok, done } = kit, part = args[0] ?? 'out', s = await strange(kit, 'orchard');
  const cost = () => go('cost', () => { const i = G.world.renderer.info; G.world.draw(); return { calls: i.render.calls, tris: i.render.triangles, geos: i.memory.geometries, tex: i.memory.textures }; });
  if (part === 'out') {
    const from = (n, x, y, z, tx = 0, ty = 0, tz = 0) => go(n, ([x, y, z, tx, ty, tz]) => { const S = N().mark.pos, f = G.flight; f.place(new V(x, y, z).add(S), new V(tx, ty, tz).add(S)); f.vel.set(0, 0, 0); f.throttle = 0; }, [x, y, z, tx, ty, tz]);
    for (const [n, ...a] of [['far', 4600, 1100, 5200, 0, 200, 0], ['near', 1900, 900, 1700, 700, 700, 500], ['side', -5200, 300, 3000, 0, 100, 0], ['door', 1420, 800, 1330, 1130, 760, 1010]]) { await from(n, ...a); await go('go', () => run(0.4)); await look(`out-${n}`); }
    await cost();
  }
  const helpers = () => go('helpers', () => {
    const R3 = V; window.O = () => G.strange.inside; window.up = () => O().pull.up.clone();
    /** Looks at a point, whichever way up they are. */
    window.gaze = (p) => { const W = G.walker, u = up(), eye = W.pos.clone().addScaledVector(u, 1.66), d = p.clone().sub(eye).normalize(), f = d.clone().addScaledVector(u, -d.dot(u)).normalize(); W.fwd.copy(f); W.pitch = Math.asin(Math.max(-0.99, Math.min(0.99, d.dot(u)))); };
    /** Feet on a world at a direction from its middle, looking at a point. */
    window.on = (id, x, y, z, at) => { const o = O(), b = id === 'within' ? o.within : id === 'hoop' ? o.hoop : o.places[id].ball, p = new R3(x, y, z).normalize().multiplyScalar(id === 'hoop' ? 17.4 : 10).add(b.c); b.setHeight(p, 0); b.setHeight(p, Math.max(b.floor(p), b.sea)); o.pull.settle(b, p); const W = G.walker; W.pos.copy(p); W.vel.set(0, 0, 0); W.grounded = true; if (at) gaze(at); };
    window.goTo = async (p, near = 1.5, max = 25, sprint = false) => { let t = 0; G.input.fake('KeyW', true); if (sprint) G.input.fake('ShiftLeft', true); while (G.walker && G.walker.pos.distanceTo(p) > near && t < max) { gaze(p); G.walker.pitch = 0; await run(0.1); t += 0.1; } G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); await run(0.1); return F(G.walker.pos.distanceTo(p), 1); };
    /** Looks at a world and jumps to it by the key. */
    window.hop = async (id) => { const b = id === 'hoop' ? O().hoop : O().places[id].ball; gaze(b.c); await run(0.15); const say = prompts(), aim = O().pull.aim?.key; await tap('Space'); const t = await until(() => !O().pull.flying, 9); await run(0.6); return { say, aim, on: O().pull.cur.key, t, ground: G.walker.grounded, roll: F(G.walker.lookPitch) }; };
    window.press = async (secs) => { if (secs) await keep('KeyE', secs); else await tap('KeyE'); await run(0.1); };
    window.hud = (y) => { document.querySelectorAll('.hud').forEach((e) => (e.style.visibility = y ? '' : 'hidden')); };
  });
  const bare = (n, fn, arg) => go(n, fn, arg).then(() => go('hide', () => { document.body.style.setProperty('--x', '1'); for (const e of document.body.children) if (e.tagName !== 'CANVAS' && !e.querySelector('canvas')) e.style.opacity = 0; })).then(() => look(n));
  if (part.startsWith('look')) {
    await s.enter(); await helpers(); await go('cost', () => { const i = G.world.renderer.info; see(); return { calls: i.render.calls, tris: i.render.triangles }; });
    const V1 = { step: ['step', 0.25, 0.68, 0.72, -3, 14, 2], pond: ['pond', -0.45, 0.62, 0.7, 34, 26, -40], winder: ['winder', 0.1, 0.4, 0.95, -20, 22, -20], snow: ['snow', 0.1, -0.02, 1, -36, 4, -16.6], storm: ['storm', -0.5, 0.45, 0.8, 62, 6, -34], desert: ['desert', -0.62, 0.5, 0.75, 66, 23, -1], mountain: ['mountain', -0.6, 0.1, 0.85, 14, 48, -36], city: ['city', 0.12, 0.44, 0.9, -5, 1, -40], ring: ['ring', 0.3, 0.6, 0.9, -58, 25, -10], hoop: ['hoop', 0.5, 0.1, 1, -58, 20, -4], hollow: ['hollow', -0.1, 0.72, 0.8, 24, -30, -34], within: ['within', 0.7, -0.6, 0.4, 24, -46, -56], unripe: ['unripe', -0.1, 0.75, 0.8, -32, 58, -44], bruise: ['bruise', 0.05, 0.7, 0.85, -42, 80, -86] };
    for (const id of args.slice(1).length ? args.slice(1) : Object.keys(V1)) { const [w, ...a] = V1[id]; await go(`at ${id}`, async ([w, x, y, z, tx, ty, tz]) => { on(w, x, y, z, new V(tx, ty, tz)); await run(1.6); gaze(new V(tx, ty, tz)); await run(0.05); return { floor: O().pull.cur.key, h: F(O().height(G.walker.pos)) }; }, [w, ...a]); await bare(`in-${id}`, () => 0); }
    await cost();
  }
  done();
};
