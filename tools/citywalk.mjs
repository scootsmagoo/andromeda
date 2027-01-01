// A walk through a town on foot, from the ship to its places of an evening and back: nobody is teleported. What came up on the screen is written down with the second it came.
// SHOTS=shots node tools/shot.mjs tools/citywalk.mjs. F=faction (0 to 8), N=n-th town, WORLD=1 a city world, SUN=dawn|day|dusk|night, SECS=how long, EVERY=seconds between pictures, E=1 stops to press E now and then.
import { play } from './lib/play.mjs';
export default async (page, shot, base) => {
  const env = process.env, { go, look, done } = await play(page, shot, base), name = env.NAME ?? `f${env.F ?? 0}n${env.N ?? 0}${env.WORLD ? 'w' : ''}`;
  await go('there', async ([f, nth, world, sun]) => {
    const { starsNear } = await import('/src/universe/galaxy.ts'), { generateSystem } = await import('/src/universe/system.ts'), { FACTIONS } = await import('/src/universe/civ.ts'), { nightsOf } = await import('/src/universe/nightlife.ts'), { roadHalf } = await import('/src/universe/citylayout.ts');
    window.roadHalf = roadHalf; window.nightsOf = nightsOf; let n = nth; const F = FACTIONS[f]; let hit = null;
    for (const s of starsNear(F.seat, 130).slice(0, world ? 200 : 30)) { for (const [i, p] of generateSystem(s).planets.entries()) { if (world ? p.type !== 'city' : !p.cities.length || p.type === 'city') continue; if (n-- > 0) continue; hit = { s, i, p }; break; } if (hit) break; }
    if (!hit) return 'nowhere'; if (G.world.sys.star.seed !== hit.s.seed) G.arrive(hit.s, hit.i); await run(0.5); const b = G.world.planets[hit.i], site = b.terrain.cities[0], SUN = { dawn: 0.05, day: 0.6, dusk: -0.03, night: -0.45 }[sun];
    const u = site ? new V(site.x, site.y, site.z) : new V(0.3, 0.5, 0.8).normalize(); hour(b, u, SUN); const pl = G.places?.() ?? null; void pl;
    if (site) G.travel(`c${hit.p.id}-${site.index}`, 'appear'); else { G.travel(`p${hit.p.id}`, 'appear'); await run(1); if (G.flight.mode !== 'landed') { G.put({ key: 'x', name: 'x', kind: 'x', pos: u.clone().multiplyScalar(b.def.radius).applyQuaternion(b.quat).add(b.pos), radius: 0, body: b, city: { x: u.x, y: u.y, z: u.z, radius: 2000, h: 0 } }, true); } }
    const t = await until(() => G.flight.mode === 'landed', 60); if (G.talk.isOpen) await tap('Escape'); window.said0 = toasts(); await run(1); await tap('KeyE'); await until(() => G.mode === 'foot', 12); await until(() => !G.locals.city?.busy && !G.world.pool.pending, 20); window.T0 = G.time;
    window.LOG = []; const last = {}, seen = (k, v) => { if (v && last[k] !== v) LOG.push(`${(G.time - T0).toFixed(0)}s ${k}: ${v}`); last[k] = v; };
    window.note = () => { const q = (s) => document.querySelector(s), on = (s) => { const e = q(s); return e?.classList.contains('on') ? e.innerText.replace(/\n/g, ' | ') : ''; }; for (const t of toasts()) { if (!last['t' + t]) LOG.push(`${(G.time - T0).toFixed(0)}s TOAST: ${t}`); last['t' + t] = 1; } seen('bark', on('.hud-bark')); seen('banner', on('.hud-banner')); seen('E', prompts()); seen('talk', G.talk.isOpen ? q('.talk')?.innerText.replace(/\n/g, ' ') : ''); const m = [...document.querySelectorAll('.hud-layer > *, .hud-mark')].filter((e) => e.offsetParent && getComputedStyle(e).opacity > 0.2 && e.innerText.trim()).length; if (m !== last.m && m > 4) LOG.push(`${(G.time - T0).toFixed(0)}s marks: ${m}`); last.m = m; };
    const L = G.locals.city.layout, d = G.walker.pos.clone().normalize(), c = L.toCell(d.x, d.y, d.z); window.LL = L; const st = L.world ? null : b.terrain.cityAt(d.x, d.y, d.z, 1.1); window.NS = nightsOf(L, L.scheme({ face: c.face, cx: c.cx, cy: c.cy, site: st }));
    return { t, town: site?.name, world: [b.def.name, b.def.type], style: F.style, cell: [c.cx, c.cy], nights: NS.map((q) => `${q.name} (${q.venue}) ${q.cx},${q.cy}`), toasts: said0, mode: G.mode };
  }, [+(env.F ?? 0), +(env.N ?? 0), !!env.WORLD, env.SUN ?? 'day']);
  await look(`${name}-00`);
  await page.evaluate(() => {
    // Along the pavement to a block, as a person would: on to the corner, across, along.
    const R = () => G.near.body.def.radius, put = (o, x, z) => new V(...LL.at(o, x, z, [0, 0, 0])).multiplyScalar(R() + G.near.body.heightAt(new V(...LL.at(o, x, z, [0, 0, 0]))));
    window.wayTo = (n) => { const d = G.walker.pos.clone().normalize(), c = LL.toCell(d.x, d.y, d.z), out = []; let x = c.cx, y = c.cy; const pt = (sx) => { const o = LL.extent(c.face, x, y); if (!o) return; out.push(put(o, sx < 0 ? -o.lu / 2 + roadHalf(o.cx) + 1.7 : o.lu / 2 - roadHalf(o.cx + 1) - 1.7, o.lv / 2 - roadHalf(o.cy + 1) - 1.7)); };
      const sx = Math.sign(n.cx - x) || 1; pt(sx); while (x !== n.cx) { x += sx; pt(-sx); pt(sx); } while (y !== n.cy) { y += Math.sign(n.cy - y); pt(sx); } out.push(new V(...n.step).multiplyScalar(G.walker.pos.length())); return out; };
    window.leg = null; window.stuck = 0;
    window.stroll = async (secs, press) => { let t = 0, e = 0; const W = () => G.walker; G.input.fake('KeyW', true); let was = W().pos.clone(), idle = 0;
      while (t < secs && G.walker) { if (!leg?.length) { const q = NS.shift(); if (!q) break; NS.push(q); leg = wayTo(q); LOG.push(`${(G.time - T0).toFixed(0)}s -> ${q.name}`); } const p = leg[0].clone().setLength(W().pos.length()); if (p.distanceTo(W().pos) < 2) { leg.shift(); if (!leg.length) { LOG.push(`${(G.time - T0).toFixed(0)}s ARRIVED`); note(); break; } continue; }
        if (G.talk.isOpen || G.room) { note(); await tap('Escape'); } face(p); W().pitch = 0.02; if (idle > 1 && idle < 3) { const u = W().pos.clone().normalize(); W().fwd.applyAxisAngle(u, (stuck & 1 ? 1 : -1) * 1.2); } await run(0.2); t += 0.2; note(); const m = W().pos.distanceTo(was); was = W().pos.clone(); if (m < 0.1) { idle += 0.2; if (idle > 0.8 && idle < 1.1) { LOG.push(`${(G.time - T0).toFixed(0)}s BLOCKED`); stuck++; await tap('Space'); } if (idle > 4) { leg.shift(); idle = 0; } } else idle = Math.max(0, idle - 0.1);
        if (press && (e += 0.2) > 6 && prompts() && /E/.test(prompts())) { e = 0; G.input.fake('KeyW', false); LOG.push(`   pressing “${prompts()}”`); await tap('KeyE'); await run(1.2); note(); if (G.mode !== 'foot') { LOG.push(`   now ${G.mode}`); break; } G.input.fake('KeyW', true); } }
      G.input.fake('KeyW', false); note(); const r = LOG.splice(0); return r; };
  });
  const secs = +(env.SECS ?? 120), every = +(env.EVERY ?? 15); for (let t = 0, i = 1; t < secs; t += every, i++) { const r = await page.evaluate(([s, e]) => stroll(s, e).catch((x) => ['FAILED ' + x.stack]), [every, !!env.E]); console.log(r.join('\n')); await look(`${name}-${String(i).padStart(2, '0')}`); }
  done();
};
