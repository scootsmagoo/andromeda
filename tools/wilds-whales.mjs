// The herd: what it looks like, and playing it from end to end. Parts: look, far.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args = []) => {
  const part = args[0] ?? process.argv[3] ?? 'look', P = await play(page, shot, base), { go, look, done } = P;
  console.log('part', part);
  // A camera of its own, on a whale: `off` in its lengths (right, up, forward), looking at the node `at`.
  await page.evaluate(() => {
    window.bare = (on) => { document.querySelectorAll('.hud, [class^=hud]').forEach((e) => { e.style.visibility = on ? 'hidden' : ''; }); };
    window.eyeOn = async (i, off, at = 14, fov = 50) => { const w = W.pod.whales[i], q = new V(), m = new V(); await run(0.4); const real = Object.getPrototypeOf(W).camera; W.camera = (pos, quat) => { m.copy(w.at[at]); q.copy(m).addScaledVector(w.right[at], off[0] * w.long).addScaledVector(w.ups[at], off[1] * w.long).addScaledVector(w.dir, off[2] * w.long); pos.copy(q); const o = new G.world.camera.constructor(); o.up.set(0, 1, 0); o.position.set(0, 0, 0); o.lookAt(m.sub(q)); quat.copy(o.quaternion); return fov; }; window.unhook = () => { delete W.camera; }; void real; bare(true); G.flight.place(w.at[at].clone().addScaledVector(w.right[at], (off[0] + 0.3) * w.long).addScaledVector(w.dir, off[2] * w.long), w.at[2].clone()); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; await run(1.2); };
  });
  if (part === 'look') {
    await go('go', async () => { const r = await wild('whales'); await run(4); return r; }); const only = args[1]?.split(','), S = [['side', 0, [0.85, 0.12, 0.35], 14], ['face', 0, [0.3, 0.03, 0.34], 3], ['eye', 0, [0.24, 0.02, 0.1], 5, 30], ['below', 2, [-0.5, -0.4, 0.55], 10], ['calf', 4, [0.6, 0.1, 0.7], 8], ['back', 1, [0.35, 0.55, -0.7], 18], ['garden', 1, [0.12, 0.2, 0.05], 8], ['front', 2, [0.12, 0.0, 0.75], 3]];
    for (const [n, i, off, at, fov] of S) if (!only || only.includes(n)) { await page.evaluate(([a, b, c, d]) => eyeOn(a, b, c, d), [i, off, at, fov ?? 50]); await look(`w-${n}`); }
  }
  if (part === 'far') { await go('go', async () => wild('whales', 90e3, [0.3, 0.45, 1])); await look('w-far'); await go('in', async () => wild('whales', 30e3, [0.3, 0.3, 1])); await look('w-mid'); }
  done();
};
