// The giants, and the animals round about. Args: see:<giant>, night:<giant>, friend:<giant>, fight:<giant>, cost:<giant>, wild. One or two at a time.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  const said = new Set(); page.on('console', (m) => { const t = m.text(); if ((m.type() === "error" || /ERROR|Shader|arning/.test(t)) && !said.has(t.slice(0, 80))) { said.add(t.slice(0, 80)); console.log('SAID', t.slice(0, 1500)); } });
  await page.evaluate(async () => {
    const { enrol } = await import('/src/universe/steads.ts'), { Country } = await import('/src/universe/outskirts.ts'), { Terrain } = await import('/src/universe/terrain.ts'), { explorable } = await import('/src/universe/sites.ts'), { giantAt } = await import('/src/universe/lair.ts'), { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts');
    /** Goes to the nearest lair of one giant. */
    window.lair = async (id, o = {}) => {
      const s0 = G.world.sys.star, n = {}; let got = null; for (const s of [s0, ...starsNear(s0.pos, 40)]) { for (const d of generateSystem(s).planets) { if (!explorable(d) || d.type === 'city' || (o.type && d.type !== o.type)) continue; if (![0, 1, 2].some((k) => giantAt(d, k) === id) && !(d.type in n)) { /* still has to be counted */ } const q = enrol(new Country(new Terrain(d))); let r = q.next(); while (!r.done) r = q.next(); for (const x of r.value) if (x.kind === 'lair') { const k = n[d.type] ?? 0; n[d.type] = k + 1; if (giantAt(d, x.nth) === id && !(o.skip-- > 0)) { got = { type: d.type, nth: k }; break; } } if (got) break; } if (got) break; }
      if (!got) return 'no such giant'; const r = await stead('lair', { ...got, ...o.at, wait: 0.2 }); for (let i = 0; i < 100 && !window.P; i++) { await run(0.2); await new Promise((q) => setTimeout(q, 50)); window.P = G.field.layers.find((l) => l.up instanceof Map && l.makers).up.get(S.id)?.p ?? null; } if (!window.P) return r; window.g1 = P.giant; for (let i = 0; i < 400 && !(g1.body.done && P.ready !== false); i++) await run(0.1); return { ...r, giant: P.id };
    };
    /** Seat metres to planet axes, at once. */ window.out = (x, y, z) => P.out(x, y ?? P.land(x, z), z);
    /** Stands at a place of the patch looking at another. */ window.view = (x, z, tx, ty, tz) => { const p = out(x, null, z); stand(p, level(out(tx, 0, tz).sub(p), p)); G.walker.pos.copy(out(x, P.land(x, z) + 0.1, z)); face(out(tx, ty, tz)); };
    /** Stands `d` metres off the giant, `a` round from its nose, looking at it. */ window.beside = (d, a = 0.6, up) => { up ??= Math.max(0.6, (g1.nose.y - g1.body.at.y) / g1.body.size * 0.6); const q = g1.yaw + a, x = g1.x + Math.sin(q) * d, z = g1.z + Math.cos(q) * d; view(x, z, g1.x, g1.body.at.y + g1.body.size * up, g1.z); };
    /** What the picture costs. */ window.cost = () => { const i = G.world.renderer.info.render; return { tris: Math.round(i.triangles / 1e3), calls: i.calls, body: Math.round((g1.body.triangles) / 1e3 / 3 * 10) / 10 }; };
  });
  const parts = {
    see: async (id) => { const r = await go(id, (i) => lair(i), id); ok(`${id} is there`, r?.giant === id); await go('by day', async () => { hour(G.near.body, S.dir, 0.5); await run(2); beside(g1.long * 1.25, 0.7); await run(0.3); return { state: g1.state(), at: [F(g1.x), F(g1.z)], near: F(g1.near) }; }); await look(`lair-${id}-far`); console.log(JSON.stringify(await page.evaluate(() => cost()))); await go('near', async () => { beside(g1.long * 0.75, 0.4); await run(2); beside(g1.long * 0.75, 0.4); }); await look(`lair-${id}-near`); await go('from its side', async () => { beside(g1.long, 1.6); }); await look(`lair-${id}-side`); },
    night: async (id) => { await go(id, (i) => lair(i), id); await go('dusk', async () => { hour(G.near.body, S.dir, 0.03); await run(3); beside(g1.long, 0.7); }); await look(`lair-${id}-dusk`); await go('night', async () => { hour(G.near.body, S.dir, -0.3); await run(3); beside(g1.long * 0.9, 0.7); }); await look(`lair-${id}-night`); },
    /** Any words of the page, then a picture: `do:moth:g1.doing='come'`. */
    do: async (id, ...js) => { await go(id, (i) => lair(i), id); await go('do', async (q) => { const f = Object.getPrototypeOf(async () => {}).constructor; return await new f(q)(); }, js.join(':')); await look(`lair-${id}-do`); },
    camp: async (id) => { await go(id, (i) => lair(i), id); await go('camp', async () => { hour(G.near.body, S.dir, 0.35); const s = P.sir, l = Math.hypot(s.x, s.z), k = 1 + 9 / l; view(s.x * k + 4, s.z * k, g1.x, 8, g1.z); await run(1); return prompts(); }); await look(`lair-${id}-camp`); },
  };
  for (const q of args?.length ? args : ['see:walker']) { const [p, ...a] = q.split(':'); await parts[p](...a); }
  done();
};
