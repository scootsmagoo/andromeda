// Pictures of the rooms in inside/two*.ts without the walk there: node tools/shot.mjs tools/inside-two-look.mjs purpose[.lesser][:style[:seed[:sun]]] ...  Views come from VIEWS below, or `x,y,z>x,y,z` in V=.
import { play } from './lib/play.mjs';
export const VIEWS = {
  'granary.great': [[0, 0, 19.5, 0, 6, -10], [6.7, 0, -14, -6, 4, 4], [0, 0, -17, 0, 5, -34], ['side', 0, 0]],
};
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  await go('somewhere to stand', () => site('camp', { back: 30 }));
  for (const a of args) {
    const [what, style = 'brass', seed = '7', sun = '0.6'] = a.split(':'), [purpose, k = 'great'] = what.split('.');
    await go(a, async ([purpose, k, style, seed, sun]) => {
      const { INSIDES } = await import('/src/game/towns/inside/index.ts'), c = G.field.c; if (G.field.inside) { c.leave(); await run(0.3); } const b = G.world.nearest, dir = G.walker.pos.clone().normalize(); hour(b, dir, +sun); G.step(1e-3);
      const t0 = performance.now(), r = INSIDES[purpose][k](c, { what: k, purpose, name: 'Test', town: 'Testing', style, seed: +seed, scheme: { key: `t${purpose}${seed}` }, block: null }); const made = performance.now() - t0;
      c.enter(r, { id: `insidet${purpose}${seed}${k}`, kind: 'outpost', seed: +seed, name: 'Test', hint: '', radius: 20, dir, h: G.walker.pos.length() - b.def.radius, turn: 0, tier: 1 }); window.R = r; const t = await until(() => r.deck.ready, 30); await run(1.5);
      return { made: F(made, 0), ready: t, tris: r.deck.group.children.reduce((n, m) => n + (m.geometry?.index?.count ?? 0) / 3 * (m.geometry?.instanceCount ?? 1), 0), solids: r.deck.plan.solids.length, bulbs: r.deck.bulbs.length };
    }, [purpose, k, style, seed, sun]);
    const views = process.env.V ? process.env.V.split(';').map((v) => v.split(/[,>]/).map(Number)) : VIEWS[`${purpose}.${k}`] ?? [[0, 0, 0, 0, 1, -10]];
    for (const [i, v] of views.entries()) {
      if (v[0] === 'side') continue;
      const lum = await go(`  view ${i}`, async (v) => { document.body.classList.toggle('noh', true); stand(new V(v[0], v[1], v[2]), new V(0, 0, -1)); await run(0.4); G.walker.third = false; G.save.third = false; face(new V(v[3], v[4], v[5])); await run(0.3); face(new V(v[3], v[4], v[5])); const p = G.walker.pos; return [F(p.x), F(p.y), F(p.z)]; }, v);
      await look(`in-${purpose}-${k}-${style}-${seed}-${sun < 0 ? 'night' : 'day'}-${i}`);
    }
  }
  done();
};
