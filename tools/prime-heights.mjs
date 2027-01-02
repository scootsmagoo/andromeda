// The Heights. SHOTS=shots node tools/shot.mjs tools/prime-heights.mjs <part ...>. Parts are at the bottom. SUN=0.55 day, 0 dusk, -0.4 night.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const P = await play(page, shot, base), { go, look, ok, done } = P, sun = +(process.env.SUN ?? 0.5), tag = sun > 0.2 ? 'day' : sun > -0.1 ? 'dusk' : 'night';
  const bare = () => page.evaluate(() => { document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = 'hidden')); if (G.walker) G.save.third = G.walker.third = false; });
  const full = () => page.evaluate(() => { document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = '')); });
  await page.evaluate(() => {
    /** Feet to patch metres, at any height, looking at a point. */
    window.put = async (x, y, z, tx, ty, tz) => { const p = await at(x, y + 0.06, z), q = await at(tx, ty, tz), W = G.walker; W.pos.copy(p); W.vel.set(0, 0, 0); W.grounded = true; G.save.third = W.third = false; await run(0.15); face(q); await run(0.25); return P.me.toArray().map((v) => F(v, 1)); };
    /** A camera in the air, in the ship, looking at a point. */
    window.air = async (x, y, z, tx, ty, tz) => { const p = await at(x, y, z), q = await at(tx, ty, tz), b = G.world.nearest; if (G.walker) { G.board?.(); await run(0.3); } const f = G.flight; f.take?.(); f.place(p.applyQuaternion(b.quat).add(b.pos), q.applyQuaternion(b.quat).add(b.pos)); f.vel.set(0, 0, 0); f.throttle = 0; G.chase.quat.copy(f.quat); await run(+(0.5)); f.vel.set(0, 0, 0); return G.mode; };
    /** Presses E once the prompt says what it should. */
    window.does = async (re) => { await run(0.3); const t = prompts(); if (!new RegExp(re, 'i').test(t)) return `NO: ${t}`; await tap('KeyE'); await run(0.4); return t; };
    /** Picks an answer by its words, with a real key if it has a number. */
    window.pick = async (re) => { const o = [...document.querySelectorAll('.talk button, .talk-options button, [class*=talk] button')].filter((b) => new RegExp(re, 'i').test(b.textContent)); if (!o[0]) return `NO ANSWER ${re}: ${document.querySelector('[class*=talk]')?.textContent?.slice(0, 300)}`; if (o[0].disabled) return `OFF ${o[0].textContent}`; o[0].click(); await run(0.3); return document.querySelector('[class*=talk]')?.textContent?.slice(0, 260) ?? ''; };
  });
  const to = async (id, o = {}) => { const r = await go(id, ([id, o]) => prime(id, o), [id, { sun, ...o }]); ok('on foot and built', r?.mode === 'foot' && r?.built); return r; };
  const parts = {
    async forms() { for (const id of ['hotel', 'terraces', 'stalks', 'organ']) { await go(id, ([id, sun]) => prime(id, { sun, wait: 0.2 }), [id, sun]); await bare(); await look(`${id}-street-${tag}`); await go('air', () => air(150, 250, 330, 0, 150, 0)); await bare(); await look(`${id}-air-${tag}`); } },
  };
  Object.assign(parts, {
    async hotel() {
      await to('hotel'); await go('at the door', () => put(0, 0.1, 66, 0, 5, 30)); await bare(); await look(`hotel-front-${tag}`); await go('up', () => put(-40, 262, 2, -40, 265, -20)); await look(`hotel-dome-${tag}`); await go('in', () => put(-40, 262, -4, -44, 264, -26)); await look(`hotel-ball-${tag}`);
      await go('bridge', () => put(-8, 262, -22, 30, 261, -20)); await look(`hotel-bridge-${tag}`); await go('roof', () => put(24, 262, -14, 44, 262, -2)); await look(`hotel-roof-${tag}`); await go('pool', () => put(39, 260.5, 4, 39, 258, 30)); await look(`hotel-pool-${tag}`); await go('suite', () => put(-38.5, 200, -1.5, -38, 199, 12)); await look(`hotel-suite-${tag}`); await go('air', () => air(20, 300, 90, 0, 262, -10)); await look(`hotel-high-${tag}`);
    },
    async lobby() { await to('hotel'); await go('in', async () => { await put(0, 0.5, 41, 0, 2, 30); return [await does('Go in'), (await run(1), G.field?.inside ? 1 : prompts())]; }); await bare(); await look('lobby'); await go('on', async () => { await walk?.(0, 0); return prompts(); }).catch(() => 0); },
  });
  const one = async (k) => { if (/^form:/.test(k) && (k = k.slice(5))) { await go(k, ([id, sun]) => prime(id, { sun, wait: 0.2 }), [k, sun]); await bare(); await look(`${k}-street-${tag}`); await go('air', () => air(150, 250, 330, 0, 150, 0)); await bare(); await look(`${k}-air-${tag}`); } else await parts[k]({}); };
  for (const k of args.length ? args : ['hotel']) await one(k); void full;
  done();
};
