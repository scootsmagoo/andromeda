// The Straight Mile. SHOTS=shots node tools/shot.mjs tools/prime-palace.mjs [parts]. Parts are listed at the bottom; `views` is the look of it.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), sun = +(process.env.SUN ?? 0.55);
  const bare = () => page.evaluate(() => { document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = 'hidden')); G.save.third = G.walker && (G.walker.third = false); });
  /** From a point of a plot's own patch to another, by ship if it is off the ground. */
  const eye = async (name, id, from, to, s = sun) => { await go(name, async ([id, f, t, s]) => { if (!window.S || S.plot?.def.id !== id || window.SUN !== s) { await prime(id, { sun: s, back: 40 }); window.SUN = s; } const p = await at(...f), q = await at(...t); if (G.walker) { G.board?.(); await run(0.3); } const b = G.world.nearest, F_ = G.flight; G.save.third = false; F_.take?.(); const hide = () => { const g = G.field.c.craft.group; if (g) g.visible = false; const up = p.clone().normalize().applyQuaternion(b.quat), M4 = G.world.camera.matrix.constructor, e = W(p), m = new M4().lookAt(e, W(q), up); F_.quat.setFromRotationMatrix(m); G.chase.quat.copy(F_.quat); }; const W = (v) => v.clone().applyQuaternion(b.quat).add(b.pos); F_.place(W(p), W(q)); F_.vel.set(0, 0, 0); hide(); window.HOLD = [p, q]; await run(1.2, 1 / 30, () => { F_.place(W(p), W(q)); F_.vel.set(0, 0, 0); hide(); }); return F_.mode; }, [id, from, to, s]); await bare(); await look(name); };
  const parts = {
    async views() { const t = process.env.TAG ?? ''; await eye(`air${t}`, 'court', [900, 1100, 2300], [0, 900, -190]); await eye(`low${t}`, 'court', [30, 60, 560], [0, 120, -190]); },
    async foot() { const t = process.env.TAG ?? ''; for (const [n, id, back] of [['nought', 'nought', 70], ['mile', 'mile', 80], ['court', 'court', 60]]) { await go(n, ([id, back, sun]) => prime(id, { back, sun }), [id, back, sun]); await bare(); await go('up', async () => face(await at(0, 40, -200))); await look(`foot-${n}${t}`); } },
  };
  for (const a of args.length ? args : ['views']) await (parts[a] ? parts[a]() : Promise.reject(new Error(`no part ${a}`))); void ok; done();
};
