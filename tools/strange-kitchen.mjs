// Plays the kitchen. `node tools/shot.mjs tools/strange-kitchen.mjs <part> ...`
import { play } from './lib/play.mjs';
import { strange } from './strange.mjs';
const PARTS = {
  async js({ go }, args) { await go('js', async (src) => await (0, eval)(`(async () => { ${src} })()`), args[0]); },
  async poses({ go, look }, args) {
    for (const h of args) { await go(h, async (h) => { const r = R(), b = r.cat.body; r.mind = null; b.pos.set(60, 0, 140); b.yaw = 0.0; b.to = h; b.ease = 30; b.lids = h === 'sleep' ? 0 : 1; b.look = h === 'sleep' ? null : new V(20, 40, 0); b.speed = h === 'walk' || h === 'stalk' ? 18 : 0; const at = new V(5, 42, 92).multiplyScalar(0.7).add(r.pos), to = new V(60, 16, 140).multiplyScalar(0.7).add(r.pos); r.camera = (pos, quat) => { pos.copy(at); const m = new (Object.getPrototypeOf(G.world.camera.matrixWorld).constructor)().lookAt(at, to, new V(0, 1, 0)); quat.setFromRotationMatrix(m); return 50; }; await run(1.6); await see(); return b.at.slice(0, 5).map((p) => p.toArray().map((x) => F(x, 1))); }, h); await look(`c-${h}`); }
  },
  async look({ go, look }, args) {
    // Pictures from anywhere: name:x,y,z:tx,ty,tz in the kitchen's centimetres.
    for (const a of args) { const [name, p, t] = a.split(':'); await go(name, async ([p, t]) => { const r = R(), v = (s) => new V(...s.split(',').map(Number)).multiplyScalar(0.7).add(r.pos), at = v(p), to = v(t); r.camera = (pos, quat) => { pos.copy(at); const m = new (Object.getPrototypeOf(G.world.camera.matrixWorld).constructor)().lookAt(at, to, new V(0, 1, 0)); quat.setFromRotationMatrix(m); return 58; }; await run(0.2); const i = G.world.renderer.info.render; const tris = await see(); return { calls: i.calls, tris }; }, [p, t]); await look(`k-${name}`); }
  },
};
export default async (page, shot, base, args) => {
  const kit = await play(page, shot, base), { go, look, ok, done } = kit, part = args[0] ?? 'look';
  const s = await strange(kit, 'kitchen'); if (part === 'out') { await PARTS.out(kit, args.slice(1)); done(); return; }
  const r = await s.enter(); ok('inside', r?.mode === 'foot' && r.name === 'The Kitchen Table');
  await PARTS[part](kit, args.slice(1)); done();
};
