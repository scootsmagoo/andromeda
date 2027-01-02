// The first minutes in Venar Prime, as somebody new sees them. Parts: doors (every plot of PLOTS, or SHARD=0/3 of all, as the Places list sets one down: a day and a night picture each, HUD=1 with everything on the screen), start (from the first screen of a new game to a door, by keys), old (a save that comes back)
import { play } from './lib/play.mjs';
export default async (page, shot, base, parts) => {
  const { go, look, ok, done } = await play(page, shot, base), want = (p) => parts.includes(p);
  if (want('doors')) {
    const all = await page.evaluate(async () => (await import('/src/universe/capital/index.ts')).WARD_IDS && Object.entries((await import('/src/universe/capital/index.ts')).WARDS).flatMap(([, w]) => w.plots.map((p) => p.id))), [n, of] = (process.env.SHARD ?? '0/1').split('/').map(Number), list = process.env.PLOTS ? process.env.PLOTS.split(',') : all.filter((_, i) => Math.floor((i * of) / all.length) === n);
    for (const id of list) {
      const r = await go(id, async (id) => {
        const { primeOf } = await import('/src/game/capital/guide/relief.ts'), { WAYS } = await import('/src/game/capital/guide/ways.ts'), { rollOf } = await import('/src/game/steads/roll.ts'), { Seat } = await import('/src/render/seat.ts'), P = primeOf();
        WAYS.at.go(`f${P.def.id}:sward${id}`, 'appear', P.star); await run(0.5); await until(() => G.mode === 'foot', 90); if (!G.walker) return G.mode;
        const b = G.near.body, s = rollOf(b).finish().find((q) => q.plot?.def.id === id); window.S = s; hour(b, s.dir, 0.5); const L = () => G.field.layers.find((l) => l.up instanceof Map && l.makers)?.up.get(s.id)?.p; await until(() => L(), 15); for (let k = 0; k < 300 && L() && L().ready === false; k++) await run(0.1); await until(() => !L()?.yard || L().yard.ready, 20); await until(() => !G.locals.city?.busy && !G.world.pool.pending, 20); await run(1.5);
        const S2 = new Seat(b, s.dir, s.h, s.turn), me = S2.local(G.walker.pos, new V()), f = S2.local(G.walker.pos.clone().add(G.walker.facing), new V()).sub(me); return { at: [F(me.x, 1), F(me.z, 1)], f: [F(f.x), F(f.z)], third: G.walker.third, p: prompts().slice(0, 50) };
      }, id);
      if (!process.env.HUD) await page.addStyleTag({ content: '[class^=hud],.minimap,canvas.map{visibility:hidden!important}' });
      if (process.env.HUD) { await page.evaluate(() => see()); await shot(`${id}-day`); continue; }
      await look(`${id}-day`); await page.evaluate(async () => { hour(G.near.body, S.dir, -0.4); await run(1.5); }); await look(`${id}-night`);
    }
  }
  done();
};
