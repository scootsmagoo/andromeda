// The Deep Sky. T=100 SHOTS=/tmp/shots-deep /home/user/shot.sh 5404 tools/wilds-deep.mjs <part> [more]
import { play } from './lib/play.mjs';
export default async (page, shot, base, [part = 'look', ...more]) => {
  const { go, look, ok, done } = await play(page, shot, base);
  const at = await go('go', async () => { const r = await wild('deep'); if (!window.W) return r; const S = W.site;
    /** Puts the ship at metres round the eye, looking at others. */
    window.put = (p, to, speed = 0) => { const a = S.world(new V(...p), new V()), b = S.world(new V(...to), new V()); G.flight.place(a, b, S.up.clone()); G.flight.vel.set(0, 0, -speed).applyQuaternion(G.flight.quat); G.flight.throttle = speed ? 0.5 : 0; G.chase.quat.copy(G.flight.quat); };
    window.where = () => [W.me.x, W.me.y, W.me.z].map((v) => Math.round(v)); window.sw = (p) => S.world(p.isVector3 ? p.clone() : new V(...p), new V());
    window.bare = () => { G.hidden = true; G.hud.show(false); }; return { ...r, giant: S.body.def.type, R: S.body.def.radius, alt: W.alt, town: W.plan.town }; });
  const P = {
    async look() {
      const views = { far: [[0, 300e3, 200e3], [0, 0, 0]], near: [[0, 60e3, 60e3], [0, 0, 0]], rim: [[-9e3, 9e3, 26e3], [2e3, -4e3, 0]], top: [[-4e3, 26e3, 30e3], [0, 0, 0]], across: [[-6e3, 3e3, 9e3], [30e3, 1e3, -30e3]], eye: [[7e3, -3e3, 8e3], [-6e3, -8e3, -6e3]], town: [[1500, -7e3, 2500], [0, -7600, 0]], snow: [[1500, -18e3, 2500], [0, -20e3, 0]], belt: [[3e3, -29e3, 6e3], [0, -33e3, 0]], jet: [[0, -33e3, 100], [0.2, -33e3, 8000]], dark: [[20e3, -46e3, 9e3], [28e3, -52e3, 9e3]], bed: [[20e3, -57e3, 9e3], [30e3, -60e3, 12e3]] };
      for (const k of more.length ? more : Object.keys(views)) { await go(k, async (v) => { bare(); put(v[0], v[1]); await run(0.4); return where(); }, views[k]); await look(`d-${k}`); }
    },
  };
  await P[part](); done();
};
