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
  if (part === 'tour') { // tour [names]: stands at places and looks: s, angle from the bottom, metres up, looking (along, round, up)
    const seen = (args[2] ?? '').split('+').filter(Boolean); await go('been', (w) => { for (const k of ['been', ...w]) G.save.done?.push?.(k); }, []); void seen; const r = await s.enter(); ok('inside', !!r?.name); await go('intro', async () => { await run(8); });
    const T = { mouth: [-10, 0, 3, 40, 0, 0], back: [60, 0.1, 4, -60, 0, 4], tide: [80, 0.5, 6, 60, -40, 6], gate: [140, 0, 3, 40, 0, 1], town: [185, 0.06, 2, 60, 0, 6], roofs: [230, 0.5, 14, 60, -20, 14], over: [260, 0, 3, 30, 0, 40], hall: [240, 0.1, 3, 20, 20, 4], far: [325, 0, 3, 40, 0, 2], ribs: [400, 0.1, 3, 80, 0, 6], pane: [470, 0.5, 3, 25, 40, 4], ribs2: [590, 0, 12, -80, 0, 10], wood: [690, 0, 3, 60, 0, 6], wood2: [790, 0.4, 18, 60, -30, 10], tick: [752, 0, 3, 20, 10, 2], arch: [905, 0, 3, 60, 0, 10], heart: [950, 0.02, 3, 60, 0, 22], heart2: [1000, 0.9, 5, 20, -40, 24], works: [975, 0.06, 3, 14, -8, 3], after: [1080, 0, 4, -60, 0, 24], mind: [1135, 0, 3, 50, 0, 10], lamp: [1178, 0, 3, 20, 0, 6], eye: [1275, 0, 4, 50, 0, 14], glass: [1315, 0, 8, 30, 0, 18] };
    const P = await go('plan', async () => { const p = await import('/src/game/strange/animal/plan.ts'); window.P = p; window.stand = async (t, secs = 1) => { const [s, a, h, ds, da, up] = t, f = p.FOOT + a, at = p.spot(s, f, 0.1, new V()), to = p.spot(s + ds, f, up, new V()); to.x += -Math.sin(f) * da; to.y += Math.cos(f) * da; put(at, to.clone().sub(at)); R().phi = f; await run(secs); const e = p.spot(s, f, h, new V()), W = G.world; window.EYE = [e, to]; }; const cam = R().camera.bind(R()); R().camera = (pos, q, dt) => { if (!window.EYE) return cam(pos, q, dt); const [e, to] = EYE, m = R().group.matrix.clone(); m.lookAt(e, to, R().up(G.walker.pos, new V())); q.setFromRotationMatrix(m); R().toWorld(e, pos); return 68; }; });
    for (const n of (args[1] === 'all' || !args[1] ? Object.keys(T) : args[1].split(','))) { const i = await go(n, async (t) => { await stand(t, 0.6); await run(0.3); const w = G.world.renderer.info.render; return { calls: w.calls, tris: w.triangles, h: F(R().height(G.walker.pos) - R().floor(G.walker.pos)), g: G.walker.grounded, s: F(G.walker.pos.z, 1) }; }, T[n]); await look(`t-${n}`); void i; }
  }
  done();
};
