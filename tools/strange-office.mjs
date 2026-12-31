// The Office of Lost Property. `SHOTS=/tmp/s-office T=110 /home/user/shot.sh 5209 tools/strange-office.mjs <part>`
import { play } from './lib/play.mjs';
import { strange } from './strange.mjs';
export default async (page, shot, base, args) => {
  const kit = await play(page, shot, base), { go, look, ok, done } = kit, part = args[0] ?? 'out';
  const s = await strange(kit, 'office');
  const info = () => go('cost', async () => { let ms = 0; const n = 40, S = G.strange, u = S.update.bind(S); S.update = (...a) => { const t = performance.now(); u(...a); ms += performance.now() - t; }; await run(n / 30); delete S.update; await see(); const r = G.world.renderer.info; return { calls: r.render.calls, tris: r.render.triangles, geos: r.memory.geometries, tex: r.memory.textures, ms: F(ms / n) }; });
  if (part === 'out') {
    await look('out-far'); await info();
    const at = (k, up, side) => go('fly', async ([k, up, side]) => { const f = G.flight, S = N().mark.pos, o = S.clone().normalize(), y = new V(0, 1, 0), x = y.clone().cross(o).normalize(); f.place(S.clone().addScaledVector(o, k).addScaledVector(y, up).addScaledVector(x, side), S); f.vel.set(0, 0, 0); f.throttle = 0; G.chase?.quat?.copy(f.quat); await run(0.6); }, [k, up, side]);
    await at(6200, 2300, 1500); await look('out-arrive'); await at(3300, 1500, 600); await look('out-mid');
    await go('door', async () => { const f = G.flight, d = N().outside.door.pos, S = N().mark.pos, up = S.clone().sub(d).normalize(); f.place(d.clone().addScaledVector(up, 760).add(new V(160, 60, 0)), d); f.vel.set(0, 0, 0); G.chase?.quat?.copy(f.quat); await run(0.5); return { say: prompts(), gap: F(N().outside.gap(f.pos), 0) }; }); await look('out-door');
  }
  done();
};
