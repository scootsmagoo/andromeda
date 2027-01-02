// The guide to Venar Prime: finding it, its map, arriving. Parts: page (the map, from the street), travel (the door of every plot in PLOTS, or all), from (to a door from a room, a station, another star), find (the Places list)
import { play } from './lib/play.mjs';
export default async (page, shot, base, parts) => {
  const { go, look, ok, done } = await play(page, shot, base), want = (p) => parts.includes(p), arg = (process.env.PLOTS ?? '').split(',').filter(Boolean);
  const key = async (k, n = 1) => { for (let i = 0; i < n; i++) await page.keyboard.press(k); }, still = () => page.evaluate(async () => { const M = await import('/src/game/capital/guide/page.ts'); for (let i = 0; i < 400; i++) { await new Promise((r) => setTimeout(r, 25)); const p = M.current(); if (p?.still) return true; } return false; });
  /** Goes to a door as the Places list does, and says how it went. */
  const door = (id, how = 'appear') => page.evaluate(async ([id, how]) => {
    const { primeOf } = await import('/src/game/capital/guide/relief.ts'), { WAYS } = await import('/src/game/capital/guide/ways.ts'), { rollOf } = await import('/src/game/steads/roll.ts'), { Seat } = await import('/src/render/seat.ts'), P = primeOf(), t0 = performance.now();
    WAYS.at.go(`f${P.def.id}:sward${id}`, how, P.star); let t = await until(() => G.mode === 'foot' || (how === 'warp' && G.mode === 'ship' && G.flight.mode === 'landed'), 90); if (G.mode !== 'foot') { await tap('KeyE'); await until(() => G.mode === 'foot', 12); } await run(1); const b = G.near?.body, s = b && rollOf(b).finish().find((q) => q.plot?.def.id === id); if (!s || !G.walker) return { id, mode: G.mode, fly: G.flight.mode, star: w().name };
    function w() { return G.world.sys.star; } const S2 = new Seat(b, s.dir, s.h, s.turn), me = S2.local(G.walker.pos, new V()), mid = s.dir.clone().multiplyScalar(b.def.radius + s.h).sub(G.walker.pos), up = G.walker.pos.clone().normalize(); mid.addScaledVector(up, -mid.dot(up)).normalize(); window.S = s; window.R = (await import('/src/game/capital/reign.ts')).reignOf(G.field.c);
    return { id, mode: G.mode, at: [F(me.x, 0), F(me.y, 1), F(me.z, 0)], faces: F(mid.dot(G.walker.facing)), took: F(t, 1), prompt: prompts().slice(0, 60), ms: Math.round(performance.now() - t0) };
  }, [id, how]);
  const settle = (sun) => page.evaluate(async (sun) => { const b = G.near.body; if (sun !== null) hour(b, S.dir, sun); await until(() => !G.locals.city?.busy && !G.world.pool.pending, 20); await run(1); }, sun);
  if (want('page')) {
    await door(arg[0] ?? 'court'); await settle(null); await page.evaluate(() => { const B = R.s; B.grip.oldtown = 12; B.grip.strip = 34; B.grip.folk1 = 20; B.grip.lowlights = 30; B.moons[1] = 1; });
    await page.evaluate(() => { window.G.step(0.01); }); await tapKey('KeyM'); ok('opens', await still()); await shot('page-city');
    await key('Enter'); await still(); await shot('page-ward'); await key('Enter'); await still(); await page.waitForTimeout(500); await shot('page-plot'); await key('ArrowUp'); await still(); await key('Backspace', 2); await still(); await key('/'); await page.keyboard.type('casino'); await shot('page-find'); await key('ArrowDown'); await key('Enter'); await still(); await page.waitForTimeout(500); await shot('page-found');
    await page.evaluate(() => [...document.querySelectorAll('.vp-foot button')].find((b) => b.textContent === 'Seen and done').click()); await still(); await shot('page-seen');
    await page.evaluate(async () => { (await import('/src/game/capital/guide/page.ts')).current().pick({ k: 'moon', i: 0 }); }); await shot('page-moon');
    ok('M closes it', await page.evaluate(async () => { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM' })); return !G.sheet.isOpen; }));
  }
  async function tapKey(k) { await page.evaluate((k) => tap(k), k); await page.waitForFunction(() => document.querySelector('.vp'), null, { timeout: 20000 }); }
  if (want('travel')) for (const id of arg) { const r = await door(id); console.log(JSON.stringify(r)); ok(`${id} on foot, facing it`, r.mode === 'foot' && r.faces > 0.9); await settle(+(process.env.SUN ?? 0.5)); await page.evaluate(() => { document.querySelectorAll('[class^=hud],.minimap').forEach((e) => (e.style.visibility = 'hidden')); G.save.third = G.walker.third = false; }); await look(`door-${id}`); }
  done();
};
