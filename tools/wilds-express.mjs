// The Night Express. T=100 SHOTS=/tmp/shots-express /home/user/shot.sh 5416 tools/wilds-express.mjs [part]
import { play } from './lib/play.mjs';
export default async (page, shot, base) => {
  page.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 1500)); });
  const { go, look, done } = await play(page, shot, base); const part = process.argv.slice(2).find((a) => /^[a-z]+\d?$/.test(a)) ?? process.env.PART ?? 'look';
  await page.evaluate(() => {
    window.start = async (off, dir) => { const r = await wild('express', off, dir); window.N = W.n; return r; };
    /** The eye somewhere beside the train, looking at somewhere else beside it: metres back from the front of the engine, across, up. */
    window.eye = async (b, x, y, b2, x2, y2, secs = 1.2) => { const f = G.flight, set = () => { f.place(N.beside(b, x, y, new V()), N.beside(b2, x2, y2, new V())); f.vel.copy(N.vel); f.throttle = 0; G.chase.quat.copy(f.quat); }; G.view = 'seat'; for (let t = 0; t < secs; t += 1 / 30) { set(); await run(1 / 30); } set(); };
    window.land = async (s, x, y, s2, x2, y2, head, secs = 1) => { const f = G.flight, set = () => { f.place(N.spot(s, x, y, new V()), N.spot(s2, x2, y2, new V())); f.vel.set(0, 0, 0); f.throttle = 0; G.chase.quat.copy(f.quat); }; if (head !== undefined) { N.head = N.line.wrap(head - N.speed * secs); } for (let t = 0; t < secs; t += 1 / 30) { set(); await run(1 / 30); } set(); };
  });
  const P = {
    async far() { console.log(await go('far', () => start(81e3, [0.5, 0.35, 0.8]))); await go('r', () => run(3)); await look('ex-far'); console.log(await go('200', () => start(200e3, [0.5, 0.35, 0.8]))); await look('ex-200km'); },
    async look() { console.log(await go('look', () => start())); for (const [n, a] of Object.entries({ front: [-260, -170, 120, 200, 0, 50], engine: [330, -210, 90, 180, 0, 50], cars: [3000, -120, 50, 2500, 0, 36], window: [3140, -62, 30, 3080, 0, 34], tail: [11700, 110, 130, 10600, 0, 30], under: [1500, 0, -24, 300, 0, 10], above: [2600, 60, 210, 600, 0, 30] })) { if (process.env.ONE && process.env.ONE !== n) continue; await go(n, (a) => eye(...a), a); await look(`ex-${n}`); } },
    async land() { console.log(await go('land', () => start())); const L = await page.evaluate(() => { const l = N.line; return { end: l.end, t: l.tunnels[0].s, tl: l.tunnels[0].len, v: l.viaduct.s, c: l.crossing, g: l.gantries[4], p: l.points[1].side.s0 - 500, px: l.points[1].side.x, w: l.points[1].s }; });
      for (const [n, a] of Object.entries({ tunnel: [L.t - L.tl / 2 - 1500, -420, 320, L.t, 0, 60, L.t - 600], inside: [L.t - 500, -60, 60, L.t + 400, 0, 30, L.t + 300], viaduct: [L.v - 3900, -2200, 300, L.v + 300, 0, -500, L.v + 2600], viaduct2: [L.v - 700, -260, 90, L.v + 1500, 0, -60, L.v + 500], crossing: [L.c - 380, -240, 150, L.c, 60, 20, L.c - 60], gantry: [L.g - 420, -60, 70, L.g, 0, 150, L.g - 120], points: [L.p - 300, 0, 150, L.p, Math.sign(L.px) * 210, 200, L.p - 2000], wreck: [L.w - 500, -120, 130, L.w, 0, 40, L.w - 2500], station: [L.end - 3200, -900, 620, L.end - 900, 0, 120, L.end - 1700], hall: [L.end - 900, -40, 120, L.end, 0, 190, L.end - 200], platform: [L.end - 2600, -60, 34, L.end - 1500, -40, 50, L.end - 300] })) { if (process.env.ONE && !process.env.ONE.split(',').includes(n)) continue; await go(n, ([a, st]) => { N.line.by.k = st ? 0 : 1; return land(...a); }, [a, /station|hall|platform/.test(n)]); await look(`ex-${n}`); } },
  };
  await P[part]?.(); done();
};
