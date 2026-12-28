// Ruins and shrines. Run a dev server, then: SHOTS=shots node tools/shot.mjs tools/ruins.mjs <what>
//   looks [layout[:type] ...]   every layout on a different sort of world, by day and by dusk
import { play } from './lib/play.mjs';
const TYPES = { halls: 'desert', court: 'terran', stair: 'barren', observatory: 'ice', archive: 'exotic', terraces: 'ocean' };
export default async (page, shot, base, args) => {
  const t = await play(page, shot, base), { go, look, ok, done } = t;
  await page.evaluate(() => {
    /** Turns the ruin we are at into another one: `name` ends in its layout, `kind` is the lock. */
    window.recast = async (layout, kind) => {
      const { RuinPlan } = await import('/src/universe/ruinplan.ts'), { PUZZLES } = await import('/src/universe/ruinpuzzle.ts'), { hash32 } = await import('/src/core/rng.ts');
      if (layout) S.name = S.name.replace(/\w+$/, layout[0].toUpperCase() + layout.slice(1));
      if (kind) while (PUZZLES[hash32(S.seed, 0x10c) % PUZZLES.length] !== kind) S.seed = (S.seed + 1) >>> 0;
      void RuinPlan; P.dispose(); G.field.places.delete(S.id); G.field.asked = 0;
      const n = await until(() => G.field.places.get(S.id)?.ready, 60); window.P = G.field.places.get(S.id); return n;
    };
    /** Seat metres of the ruin itself. */
    window.L = (x, y, z) => P.seat.global(x, y, z, new V());
    /** Puts the camera anywhere, looking at a spot, for one picture. */
    window.view = (from, to) => { const W = G.walker; W.pos.copy(from); W.vel.set(0, 0, 0); W.third = false; W.grounded = false; face(to); };
    /** Eye height is taken off, so that `from` is where the lens is. */
    window.eye = async (x, y, z, X, Y, Z) => { const f = L(x, y - 1.68, z), to = L(X, Y, Z), W = G.walker; const u = W.update; W.update = () => {}; view(f, to); G.armed.drawn && G.armed.draw(false, W); await see(); return () => { W.update = u; }; };
    window.dusk = (v) => { hour(G.world.nearest, S.dir, v); };
  });
  await page.addStyleTag({ content: 'body.still .hud, body.still [class^=hud] { opacity: 0 !important }' });
  const photo = async (name, ...v) => { await page.evaluate(async (v) => { document.body.classList.add('still'); const back = await eye(...v); window.back = back; }, v); await shot(name); await page.evaluate(() => { window.back(); document.body.classList.remove('still'); }); };
  const mode = args[0] ?? 'looks', rest = args.slice(1);
  if (mode === 'looks') for (const w of rest.length ? rest : Object.keys(TYPES)) {
    const [layout, type = TYPES[layout]] = w.split(':');
    await go(`to a ${type} world`, (type) => site('ruin', { type, sun: 0.5 }), type);
    const n = await go(`build ${layout}`, async (l) => { const n = await recast(l); const m = []; P.root.traverse((o) => o.geometry && m.push(o.geometry.index.count / 3)); return { n, kind: P.plan.kind, Y: +P.plan.Y.toFixed(1), meshes: m.length, tris: m.reduce((a, b) => a + b, 0), pieces: P.plan.pieces.length }; }, layout);
    ok('built', !!n?.meshes);
    const Y = n.Y;
    await photo(`ruin-${layout}-far`, 170, Y + 30, 260, 0, Y + 10, 0);
    await photo(`ruin-${layout}-day`, 34, Y + 9, 52, 0, Y + 7, -10);
    await photo(`ruin-${layout}-door`, 3.4, Y + 2.4, 9, 0, Y + 4.4, -12);
    await page.evaluate(() => dusk(-0.02));
    await photo(`ruin-${layout}-dusk`, -30, Y + 5, 44, 0, Y + 8, -12);
    await page.evaluate(() => dusk(-0.5));
    await photo(`ruin-${layout}-night`, 2, Y + 2, 12, 0, Y + 4, -12);
  }
  done();
};
