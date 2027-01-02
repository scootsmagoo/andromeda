// The Permitted Gardens, piece by piece. SHOTS=... node tools/shot.mjs tools/prime-pleasure.mjs <part> ...   SUN=-0.4 night, 0.5 day.
// Parts: look:<plot>:<x>,<y>,<z>:<tx>,<ty>,<tz>  a picture from a spot of a plot towards another, its own metres.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const T = await play(page, shot, base), { go, look, ok, done } = T, sun = +(process.env.SUN ?? -0.4); let at = '';
  await page.evaluate(() => { window.bare = () => { document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = 'hidden')); G.save.third = G.walker.third = false; }; window.eye = async (p, t) => { const a = await at(...p), b = await at(...t); stand(a, level(b.clone().sub(a), a)); G.walker.pos.copy(a); face(b); G.walker.vel.set(0, 0, 0); }; });
  const to = async (plot) => { if (at === plot) return; at = plot; const r = await go(plot, ([p, sun]) => prime(p, { sun }), [plot, sun]); ok('there', r?.mode === 'foot'); await page.evaluate(() => bare()); };
  for (const a of args) {
    const [part, ...r] = a.split(':');
    if (part === 'look') { const n = (s) => s.split(',').map(Number); await to(r[0]); await page.evaluate(async ([p, t]) => { await eye(p, t); await run(0.2); await eye(p, t); }, [n(r[1]), n(r[2])]); await look(`look-${r[0]}-${r[3] ?? args.indexOf(a)}`); }
    else { const m = await import(new URL(`./prime-pleasure/${part}.mjs`, import.meta.url)); await m.default({ ...T, page, to, args: r, sun }); }
  }
  done();
};
