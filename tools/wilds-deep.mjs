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
    /** Things close to: town, herd, wing, cable, titan, hooks, bell, bells, free. */
    async near() {
      const all = {
        town: async () => { put([2600, -6900, 3000], [0, -7400, 0]); }, deck: async () => { put([300, -7480, 520], [0, -7560, 0]); }, below: async () => { put([700, -8300, 900], [0, -7700, 0]); },
        herd: async () => { const b = W.life.herd[7].p; put([b.x + 420, b.y + 60, b.z + 420], [b.x, b.y, b.z]); }, graze: async () => { const b = W.life.herd[8]; put([b.p.x + b.s * 3.4, b.p.y - b.s, b.p.z + b.s * 2], [b.p.x, b.p.y - b.s, b.p.z]); },
        wing: async () => { const b = W.life.wing[0]; put([b.p.x + 150, b.p.y + 70, b.p.z + 190], [b.p.x, b.p.y, b.p.z]); }, cable: async () => { put([260, -20e3, 420], [0, -21e3, 0]); }, jet: async () => { put([0.3, -33e3, 100], [260, -33e3, 2800], 3000); await run(1.5); },
        titan: async () => { put([19e3 + 9500, -53200, 13e3 + 2600], [19e3 + 9300, -55e3, 13e3]); const L = W.titan.pos; put([L.x + 1500, L.y + 1100, L.z + 2100], [L.x, L.y, L.z]); }, back: async () => { const L = W.titan.pos; put([L.x - 300, L.y + 420, L.z - 700], [L.x - 100, L.y + 150, L.z - 200]); },
        face: async () => { const T = W.titan, p = T.place(new V(700, 260, -2500), new V()), q = T.place(new V(0, 0, -1100), new V()); T.glow = 1.1; put([p.x, p.y, p.z], [q.x, q.y, q.z]); }, hook: async () => { W.story.stage = 'hooks'; await run(3); const h = W.titan.hookAt[0]; put([h.x + 260, h.y + 240, h.z + 420], [h.x, h.y, h.z]); },
        bells: async () => { const b = W.pockets[4].at; put([b.x + 900, b.y - 100, b.z + 700], [b.x, b.y - 200, b.z]); },
      };
      for (const k of more.length ? more : Object.keys(all)) { await go(k, async (f) => { bare(); await (0, eval)(f)(); await run(0.6); return [where(), W.tired.toFixed(2)]; }, all[k].toString()); await look(`n-${k}`); }
    },
  };
  await P[part](); done();
};
