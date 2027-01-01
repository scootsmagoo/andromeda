// Abandoned bases. Args: out[:tale[:twist]] in[:tale[:twist]] play:tale[:twist] all ten. See src/game/steads/husk.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base); let there = false;
  await page.evaluate(async () => {
    const { tellHusk } = await import('/src/universe/husk-tales.ts'), { before } = await import('/src/universe/husk.ts');
    Object.assign(window, { before,
      /** Makes the husk we are at tell a given tale, from the beginning. */
      tell: async (tale, tw = 0, seed = S.seed, words = []) => { if (G.field.inside) { G.field.leave(); await run(0.2); } const D = G.save.purse.field.done, k = Object.keys(D).find((q) => q.includes(S.id)); for (const q of Object.keys(D)) if (q.includes(S.id)) D[q] = []; for (const w of words) P.done(w); void k; P.told = tellHusk(tale, tw, seed, P.culture); P.signs2(); P.relit = words.includes('solved'); for (let i = 0; i < 400 && !P.ready; i++) await run(0.1); },
      door: async () => { const d = P.shell.door, p = P.seat.global(d.x, d.y, d.z + 1, new V()); stand(p, level(P.seat.global(d.x, d.y, d.z - 4, new V()).sub(p), p)); face(P.seat.global(d.x, d.y + 1.5, d.z - 2, new V())); await run(0.4); },
      goin: async () => { await door(); await keep('KeyE', 1.4); await until(() => G.field.inside?.deck.ready, 20); await run(0.5); window.R = G.field.inside; return !!R; },
      spot: async (x, z, tx, tz, y = 1.3) => { stand(new V(x, 0, z), new V(tx - x, 0, tz - z).normalize()); face(new V(tx, y, tz)); await run(0.3); },
      /** Stands in front of a thing and looks at it. */
      to: async (id, far = 0.8) => { const t = R.thing(id), o = before(t, far); R.deck.collide(Object.assign(new V(o.x, 0, o.z)), 0.34); await spot(o.x, o.z, t.x, t.z, Math.min(1.3, t.h * 0.7)); return prompts(); },
      use: async (id, secs = 2.2, far = 0.8) => { const p = await to(id, far); await keep('KeyE', secs); await run(0.3); return p; },
      pick: async (re) => { await run(0.2); const l = [...document.querySelectorAll('button')].filter((b) => b.offsetParent && re.test(b.textContent)); l[0]?.click(); await run(0.3); return l[0]?.textContent ?? `nothing like ${re}`; },
      said: () => document.querySelector('.talk-line')?.textContent ?? document.querySelector('.hud-banner')?.textContent ?? '',
      shut: async () => { if (G.talk.isOpen) G.talk.close(); await tap('Escape'); await run(0.2); },
      has: (w) => R.has(w),
      corner: async (id) => { const q = R.deck.room(id); let best = null; for (let i = 0; i < 60; i++) { const a = i * 2.4, p = new V(q.x + Math.cos(a) * (q.r ? q.r * 0.8 : q.hx - 0.7), 0, q.z + Math.sin(a) * (q.r ? q.r * 0.8 : q.hz - 0.7)), o = p.clone(); R.deck.collide(o, 0.4); if (o.distanceTo(p) > 0.05) continue; const d = Math.hypot(p.x - q.x, p.z - q.z); if (!best || d > best.d) best = { p, d }; } const p = best?.p ?? new V(q.x, 0, q.z); await spot(p.x, p.z, q.x, q.z, 1.0); },
      info: () => { const i = G.world.renderer.info; return { tris: Math.round(i.render.triangles / 1e3), calls: i.render.calls }; } });
  });
  const visit = async (tale, tw, words = []) => { if (!there) { const r = await go('husk', async () => stead('husk', { nth: 0 })); ok('is there', r?.built); there = true; } await go(`tell ${tale} ${tw}`, async ([t, w, l]) => { await tell(t, w, undefined, l); return P.told.plan.rooms.length; }, [tale, tw, words]); };
  for (const q of args?.length ? args : ['out:garden', 'in:soup']) {
    const [part, tale = 'soup', w = '0', x] = q.split(':'), tw = +w;
    if (part === 'out') { await visit(tale, tw, x ? ['solved', 'tended'] : []); await go('stand off', async () => { const d = P.shell.door, c = [d.x + 13, d.z + 17], p = P.seat.global(c[0], 0, c[1], new V()), m = P.seat.global(d.x * 0.4, 1.5, d.z * 0.3, new V()); stand(p, level(m.clone().sub(p), p)); face(m); await run(0.5); await see(); return { ...info(), prompts: prompts(), toasts: toasts() }; }); await look(`husk-out-${tale}${w}${x ? '-after' : ''}`); }
    if (part === 'in') { await visit(tale, tw); await go('in', async () => ({ in: await goin(), toasts: toasts() })); await look(`husk-${tale}${w}-lock`); const rooms = x ? [x] : await page.evaluate(() => R.H.rooms.slice(1).map((r) => r.id)); for (const on of [false, true]) { await go('power', async (on) => { if (on) { R.done('gen'); R.H.secs.forEach((_, i) => { if (!R.lit(i)) R.done(`sec${i}`); R.deck.power[i] = 1; R.deck.level[i] = 1; }); } }, on); for (const id of on ? rooms : rooms.slice(0, 2)) { await go(id, async (i) => { await corner(i); await see(); return { ...info(), p: prompts() }; }, id); await look(`husk-${tale}${w}-${id}${on ? '' : '-dark'}`); } } }
  }
  done();
};
