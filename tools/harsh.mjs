// Animals, vents and mats of desert, ice, toxic, molten and airless worlds. `T=100 shot.sh <port> tools/harsh.mjs <part> [...]`
//   vent <type>            a vent: from off, from close, treading on the mats, and going off (NIGHT=1)
//   zoo <type> [id ...]    everybody that lives on such a world, by day: far, near and moving (NIGHT=1 by night too, DUSK=1)
import { play } from './lib/play.mjs';
import { helpers } from './beastplans.mjs';
export const LIFE = { desert: ['duneswim', 'dewcatcher', 'glasswalk', 'yawl', 'parasol'], ice: ['icefly', 'huddler', 'haycock', 'blader', 'ribbon'], toxic: ['sporewhale', 'potsnail', 'standin', 'strainer', 'tocsin'], molten: ['lavaskip', 'firecrane', 'kilnback', 'ashwing', 'smith'], barren: ['heliograph', 'foilmoth', 'rollstone', 'aerial', 'sounder'] };
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), [part = 'zoo', type = 'desert', ...more] = args ?? [];
  await helpers(page);
  if (!process.env.HUD) await page.addStyleTag({ content: '.hud, [class^="hud"] { visibility: hidden !important; }' });
  if (part === 'zoo') {
    await go('outside', ([t]) => outside(0, t), [type]);
    for (const q of more.length ? more : LIFE[type]) {
      const [id, seed = '1'] = q.split(':'), r = await go(q, ([i, s]) => bring(i, +s, 16), [id, seed]); ok(`${id} is there`, !!r?.tris);
      const sun = async (v) => go(`sun ${v}`, async (v) => { hour(G.near.body, W1.p, v); await run(1.5); }, +v);
      if (process.env.NIGHT) await sun(process.env.NIGHT === '1' ? -0.25 : process.env.NIGHT); await go('far', async () => { await run(1.5); const s = W1.s; await from(9 + s * 3.5, 0.9, s * 0.5); return { s, y: SP.height(W1) }; }); await look(`${id}-far`);
      await go('near', async () => { await run(1); await from(2 + W1.s * 1.7, 0.5); }); await look(`${id}-near`);
      if (process.env.MOVE) { await go('walk', async () => { W1.rein = { dx: 0.3, dz: 1, want: SP.pace * 1.4, down: 0, crouch: 0, look: 0, up: 0 }; await run(2.2); await from(3 + W1.s * 2, 1.5); }); await look(`${id}-walk`); }
      if (process.env.NIGHT) await sun(0.5); await go('gone', () => gone());
    }
  }
  if (part === 'vent') {
    await go('outside', ([t]) => outside(0, t), [type]);
    await go('find one', async () => { window.HL = G.field.layers.find((l) => l.voices && l.up); let v = null; const u = new V(); for (let k = 0; k < 14 && !v; k++) { await run(3); v = HL.up[0]; if (!v) { u.copy(G.walker.pos).normalize(); stand(G.walker.pos.clone().addScaledVector(G.walker.fwd.clone().applyAxisAngle(u, k * 2.4), 500), G.walker.fwd); } } if (!v) return 'none'; window.VT = v; await until(() => v.art.ready, 20); window.at = async (m, a, hi) => { const S = v.art.seat, p = S.global(Math.cos(a) * m, 0, Math.sin(a) * m, new V()), g = p.clone().normalize(); p.setLength(G.near.body.def.radius + G.near.body.heightAt(g)); G.save.third = G.walker.third = false; if (G.armed.drawn) G.armed.draw(false, G.walker); const to = S.global(0, hi, 0, new V()); stand(p, to.clone().sub(p)); await run(0.3); stand(p, to.clone().sub(p)); face(to); await run(0.05); face(to); }; window.sunAz = () => { const b = G.near.body, s = b.sunDir.clone().applyQuaternion(b.quat.clone().invert()), q = v.art.seat.dirLocal(s, new V()); return Math.atan2(q.z, q.x); }; return { kind: v.art.plan.kind, tubes: v.art.plan.tubes.length, next: F(v.next - HL.t) }; });
    if (process.env.NIGHT) await go('night', async () => { hour(G.near.body, VT.pos, -0.25); await run(1); });
    await go('far', async () => { await at(30, sunAz() + 0.7, 3); }); await look(`vent-${type}-far`);
    await go('near', async () => { await at(9.5, sunAz() + 0.5, 1.6); await run(1.5); }); await look(`vent-${type}-near`);
    await go('tubes', async () => { const t = VT.art.plan.tubes[30], S = VT.art.seat, a = Math.atan2(t.z, t.x); await at(Math.hypot(t.x, t.z) + 2.2, a, 0.2); face(S.global(t.x, S.ground(t.x, t.z) + 0.5, t.z, new V())); await run(0.05); }); await look(`vent-${type}-shy`);
    await go('mats', async () => { await at(8, sunAz() + 2, 0.4); G.input.fake('KeyW', true); await run(0.9); G.input.fake('KeyW', false); await run(0.4); await tap('KeyV'); face(VT.art.seat.global(0, 0, 0, new V())); await run(0.5); }); await look(`vent-${type}-mats`); await go('first person', () => tap('KeyV'));
    await go('blow', async () => { await at(26, sunAz() + 0.7, 9); await until(() => VT.next - HL.t < 1, 200); await run(3.4); return { k: F(VT.art.blowing) }; }); await look(`vent-${type}-blow`);
    await go('away', async () => { const n0 = HL.up.length; stand(G.walker.pos.clone().addScaledVector(G.walker.fwd, 2500), G.walker.fwd); await run(12); return { before: n0, still: HL.up.includes(VT), lamps: G.near.body.lamps.length }; });
  }
  done();
};
