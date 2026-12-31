// The Undertow. Parts, one at a time: out ride hollow climax back things play gear cost
//   T=100 SHOTS=/tmp/shots-undertow /home/user/shot.sh 5409 tools/wilds-undertow.mjs ride
import { play } from './lib/play.mjs';
export default async (page, shot, base) => {
  const { go, look, ok, done } = await play(page, shot, base), part = process.argv[3] ?? 'out', arg = process.argv[4];
  await page.evaluate(() => {
    const V = window.V;
    /** Goes to a mouth, `off` metres from its middle, on the sunny side. */
    G.save.tips = []; for (const e of document.querySelectorAll('.hud-hint')) e.remove();
    window.mouth = async (off = 30e3) => { const r = await wild('undertow', off, [0.3, 0.25, 1]); window.P = W.pass; return r; };
    /** Rides from where it is to `s` along the arm, steering for the quick water (or the branch asked for). */
    window.pilot = (g, want) => { const r = W.pass.ride, i = g.input, A = r.arm, o = { x: 0, y: 0 }; if (!r.arm) return; const s = r.s + r.dir * r.v * 0.55; C.stream(A, r.alt, s, o); if (want !== undefined && r.s > A.fork.a - 2500 && r.s < A.fork.b + 2500 && r.alt !== want) { const q = W.pass.ride.place(want, Math.min(Math.max(s + r.dir * 1500, A.fork.a), A.fork.b), 0, 0, new V()).sub(r.pos), f = r.f, l = new V(f.rx, f.ry, f.rz).applyQuaternion(r.quat), u = new V(f.ux, f.uy, f.uz).applyQuaternion(r.quat); o.x = r.x + q.dot(l) * 2; o.y = r.y + q.dot(u) * 2; } const k = 1 / 260, c = (v) => Math.max(-1, Math.min(1, v)); g.input.stick.x = c((o.x - r.x) * k * r.dir); g.input.stick.y = -c((o.y - r.y) * k); };
    window.rideTo = async (cond, want, max = 90) => { const g = G, st = g.input.steer.bind(g.input); g.input.steer = () => window.pilot(g, want); const t = await until(cond, max); g.input.steer = st; g.input.stick.x = g.input.stick.y = 0; return t; };
    window.dive = async () => { await mouth(6000); aim(WC.at); G.flight.throttle = 1; await keep('KeyW', 0.2); return until(() => P.where !== 'out', 20, () => {}); };
    window.at = (s, x = 0, y = 0, alt = false) => { const r = P.ride; r.s = s; r.x = x; r.y = y; r.alt = alt; r.vx = r.vy = 0; r.v = 2200; P.last.copy(r.place(alt, s, x, y, new V())); G.flight.pos.copy(P.last); };
  });
  await page.evaluate(async () => { window.C = await import('/src/game/wilds/undertow/course.ts'); });
  const P = { 
    async out() { console.log(await go('far', () => mouth(60e3))); await look('u-far'); await go('mid', () => mouth(18e3)); await look('u-mid'); await go('near', () => mouth(7000)); await run1(); await look('u-near'); await go('rim', () => mouth(3300)); await look('u-rim'); },
    async ride() { console.log(await go('dive', () => dive())); await go('a', () => run(0.6)); await look('u-in'); for (const [n, f] of (arg ? [[arg, +arg]] : [['throat', 0.05], ['a', 0.12], ['b', 0.25]])) { await go(n, (f) => { at(f * C.LONG); return rideTo(() => P.ride.s > (f + 0.02) * C.LONG, undefined, 6); }, f); console.log(await go('at', () => [P.where, Math.round(P.ride.s), P.ride.section.kind, Math.round(P.ride.v)])); await look(`u-ride-${n}`); } },
    async kinds() { await go('dive', () => dive()); for (const k of (arg ? arg.split(',') : ['fork', 'hall', 'rapids'])) { console.log(await go(k, async (k) => { const S = P.ride.arm.sections.find((q) => q.kind === k); at(S.a + (k === 'fork' ? 600 : (S.b - S.a) * 0.4)); const s0 = P.ride.s; await rideTo(() => P.ride.s > s0 + 2800, undefined, 4); return [P.ride.section.kind, Math.round(P.ride.s), Math.round(P.ride.v), prompts(), document.querySelector('.hud-goal')?.textContent]; }, k)); await look(`u-${k}`); } },
  };
  const run1 = () => go('wait', () => run(1));
  await P[part]();
  done();
};
