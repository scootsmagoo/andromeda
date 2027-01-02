// Pictures only, for looking at one kind on several worlds: tools/peek.mjs kind[:type[:nth]] ...
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  for (const [i, k] of args.entries()) {
    const [kind, type, nth, sun] = k.split(':');
    const r = await go(k, ([kind, type, nth, sun]) => site(kind, { type: type || undefined, nth: +nth || 0, back: 24, wait: 3, sun: sun ? +sun : 0.5 }), [kind, type, nth, sun]);
    ok(`${k} is there`, r?.built);
    console.log(JSON.stringify(await page.evaluate(() => ({ style: P?.plan?.style, mood: P?.plan?.mood, what: P?.plan?.what, tris: G.world.renderer.info.render.triangles, calls: G.world.renderer.info.render.calls, props: P?.plan?.props?.length, friendly: P?.friendly }))));
    // From above and to one side, then from eye height.
    await page.evaluate(async () => { G.save.third = false; if (G.walker) G.walker.third = false; });
    await page.addStyleTag({ content: '.hud, .hud * { visibility: hidden !important }' });
    for (const [j, [x, y, z]] of (kind === 'pod' ? [[5, 3, 7], [-9, 5, -6], [14, 9, 18]] : [[0, 13, 27], [-22, 9, 8], [12, 1.7, 9]]).entries()) {
      await page.evaluate(async ([x, y, z]) => { const g = G, w = g.world, W = g.walker; await see(); const p = await at(x, y, z), q = await at(0, 1.5, 0); const b = W.on.body; const place = g.placeCamera; g.placeCamera = function () { const e = p.clone().applyQuaternion(b.quat).add(b.pos), t = q.clone().applyQuaternion(b.quat).add(b.pos), up = p.clone().normalize().applyQuaternion(b.quat); const m = new (w.camera.matrix.constructor)().lookAt(e, t, up); this.camPos.copy(e); this.camQuat.setFromRotationMatrix(m); w.camera.fov = 62; w.camera.updateProjectionMatrix(); }; window.unplace = () => { g.placeCamera = place; }; }, [x, y, z]);
      await look(`peek-${i}-${kind}-${j}`);
      await page.evaluate(() => unplace());
    }
  }
  done();
};
