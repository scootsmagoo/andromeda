// The three moons of iron over Venar Prime. T=100 SHOTS=/tmp/shots-moons /home/user/shot.sh 5303 tools/prime-moons.mjs [part ...]
// sky: from the street (SUN=0.6 day, 0 dusk, -0.5 night). eclipse. orbit: all three over the planet. near0 near1 near2: each from close by (STATE=1|2|3). customs. gun. trench, in, heart: the Final Fitting. aboard ...: Level Best. crake: Straight Answer. places.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), sun = +(process.env.SUN ?? 0.6), state = +(process.env.STATE ?? 0);
  const bare = (on = true) => page.evaluate((on) => { document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = on ? 'hidden' : '')); }, on);
  await page.evaluate(async () => {
    const plan = await import('/src/universe/capital/moons/plan.ts'), { hangOf } = await import('/src/game/capital/moons/spots.ts'); window.MP = plan; { const { reignOf } = await import('/src/game/capital/reign.ts'); window.R = reignOf(G.outdoors); }
    window.prime0 = async () => { const { capitalStars } = await import('/src/universe/civ.ts'), cs = capitalStars(), s = cs.find((c) => c.star.name.startsWith('Venar')) ?? cs[5]; if (G.world.sys.star.seed !== s.star.seed) { G.arrive(s.star, 2); await run(0.5); } window.PB = G.world.planets.find((p) => p.def.prime); window.HANG = hangOf(PB); };
    /** Near one of them, through the Places list. */
    window.moon = async (i) => { await prime0(); if (G.walker) { G.board?.(); await run(0.2); } G.travel(`moon-${i}`, 'appear'); for (let k = 0; k < 200 && !G.wild.live.find((l) => l.mark.key === `moon-${i}`)?.thing?.ready; k++) { await run(0.1); await new Promise((r) => setTimeout(r, 50)); } await run(1); const l = G.wild.live.find((l) => l.mark.key === `moon-${i}`); if (!l?.thing) return 'not made'; window.W = l.thing; window.WC = l.c; window.M = W.look; return { mode: G.mode, fly: G.flight.mode, far: F(G.flight.pos.distanceTo(l.at) / 1e3), within: l.c.within }; };
    /** The ship at a point of a moon's own axes, looking at another. */
    window.by = (p, q, v = 0) => { const f = G.flight, a = M.globe(new V(...p)), b = M.globe(new V(...q)); f.place(a, b, new V(0, 1, 0).applyQuaternion(M.quat)); f.vel.copy(b).sub(a).setLength(v); f.throttle = 0; G.chase.quat.copy(f.quat); };
  });
  for (const id of args.length ? args : ['orbit']) {
    if (id === 'sky' || id === 'eclipse') {
      const r = await go(id, ([sun]) => prime('throne', { sun, back: 260 }), [sun]); ok('on foot', r?.mode === 'foot'); await bare();
      console.log(JSON.stringify(await page.evaluate(async (ecl) => { await prime0(); G.save.third = G.walker.third = false; for (let k = 0; k < 80 && G.wild.live.length < 3; k++) { await run(0.1); await new Promise((r) => setTimeout(r, 50)); }
        const loc = () => HANG.marks.map((m) => m.pos.clone().sub(PB.pos).applyQuaternion(PB.quat.clone().invert()));
        if (ecl) { let best = 9, at = 0; const me = G.walker.pos.clone(); for (let i = 0; i < 3000; i++) { G.world.spinPlanets(G.time + i); const s = PB.sunDir.clone().applyQuaternion(PB.quat.clone().invert()), a = HANG.at[1].clone().sub(me).angleTo(s); if (a < best) { best = a; at = i; } } G.time += at + ecl; G.world.spinPlanets(G.time); }
        await run(0.3); const w = loc()[1]; face(w); await run(0.5); face(loc()[1]); return { live: G.wild.live.length, el: loc().map((p) => F(Math.asin(p.clone().sub(G.walker.pos).normalize().dot(G.walker.pos.clone().normalize())) * 57.3)), sun: F(loc()[1].sub(G.walker.pos).angleTo(PB.sunDir.clone().applyQuaternion(PB.quat.clone().invert())) * 57.3) }; }, id === 'eclipse' ? +(process.env.LATE ?? 0.01) : 0)));
      await look(`${id}${sun < -0.2 ? '-night' : sun < 0.2 ? '-dusk' : ''}`);
    }
    if (id === 'orbit') {
      await go(id, () => moon(1)); await bare();
      await page.evaluate(async () => { const P = PB.pos, a = HANG.marks[0].pos, b = HANG.marks[1].pos, c = HANG.marks[2].pos, out = b.clone().sub(P).normalize(), row = c.clone().sub(a).normalize(), up = out.clone().cross(row).normalize(); const at = a.clone().addScaledVector(row, -2.6e5).addScaledVector(out, 1.5e5).addScaledVector(up, 0.9e5); G.flight.place(at, b.clone().lerp(P, 0.22), out); G.chase.quat.copy(G.flight.quat); await run(0.3); });
      await look('orbit');
    }
    if (/^near\d/.test(id)) {
      const i = +id[4]; console.log(JSON.stringify(await go(id, async ([i, s]) => { await prime0(); R.moon(i, s); return moon(i); }, [i, state]))); await page.evaluate(() => run(3)); await look(`${id}${state ? `-s${state}` : ''}`);
      await page.evaluate(async () => { const r = M.def.r; by([r * 0.5, -r * 0.45, r * 1.25], [-r * 0.1, -r * 0.1, r * 0.6]); await run(0.5); }); await bare(); await look(`${id}-close${state ? `-s${state}` : ''}`);
    }
  }
  done();
};
