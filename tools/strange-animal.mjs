// The Long Animal: `tools/strange-animal.mjs <part>`: out (from the ship), in, tour, story, late...
import { play } from './lib/play.mjs';
import { strange } from './strange.mjs';
export default async (page, shot, base, args) => {
  const kit = await play(page, shot, base), { go, look, ok, done } = kit, part = args[0] ?? 'out';
  const s = await strange(kit, 'animal');
  if (part === 'out') {
    await go('look', async () => {
      Object.assign(window, { O: () => N().outside, S: () => N().mark.pos, spotFrom: async (p, at, secs = 0.4) => { // p and at: straight-body metres
        const f = G.flight, a = O().beast.place(new V(...p), new V()).add(S()), b = O().beast.place(new V(...at), new V()).add(S()); f.place(a, b); f.vel.set(0, 0, 0); f.throttle = 0; f.target = null; f.auto = false; await run(secs); return F(O().gap(f.pos), 0); } });
      return { tris: 0 };
    });
    const views = { side: [[9000, 2600, 5200], [0, 0, 6200]], front: [[2600, 500, -5200], [0, 100, 900]], eye: [[1750, 420, 400], [880, 180, 1000]], back: [[900, 2300, 5400], [0, 900, 2500]], village: [[420, 1500, 1250], [330, 560, 1900]], mouth: [[250, -150, -1500], [0, 0, 1200]], tail: [[3000, 1500, 16500], [0, 0, 9000]], under: [[3200, -2600, 2200], [0, 0, 4200]] };
    for (const v of (args[1] ?? 'side,front,eye,mouth').split(',')) { await go(v, async ([p, at, v]) => { const g = await spotFrom(p, at, 0.1); const m = O().beast.mood; if (v === 'mouth' || v === 'front') { await run(6); await spotFrom(p, at, 0.1); } return { g, jaw: F(m.jaw), notice: F(O().notice), calls: G.world.renderer.info.render.calls }; }, [...views[v], v]); await look(`out-${v}`); await go('cost', () => ({ calls: G.world.renderer.info.render.calls, tris: G.world.renderer.info.render.triangles })); }
  }
  done();
};
