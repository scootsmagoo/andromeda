import { play } from './lib/play.mjs'; import { wet } from './lib/sea.mjs';
// type deep sun nth name
export default async (page, shot, base, args) => {
  const { go, look, done } = await play(page, shot, base); await wet(page);
  const [type = 'terran', deep = 12, sun = 0.9, nth = 0] = args, N = `bed-${type}${deep}-${nth}`;
  await go('sea', ([type, deep, sun, nth]) => sea({ type, deep: +deep, sun: +sun, nth: +nth }), [type, deep, sun, nth]);
  await go('hud', () => { document.querySelector('.hud').style.opacity = 0; if (B.mu < 0) 0; });
  await go('down', async (lamp) => { const D = g.game?.field ?? g.field; float(SPOT, Math.max(1, -B.heightAt(SPOT) - 4.2)); if (lamp) await tap('KeyH'); await run(4, 1 / 20); const L = [...(g.field.layers)].find((l) => l.gauge); window.DV = L; return [state(), L.bed && Object.fromEntries(L.bed.sorts.map((s) => [s.kind, L.bed.count(s.kind)])), L.bed?.cells.length, L.bed?.beds.size]; }, +sun < 0);
  await look(`${N}-a`);
  // The thickest kelp within reach, or failing that coral.
  await go('kelp', async (kinds) => { const bed = DV.bed; let best = null, n = 0; for (const kind of kinds) { const k = bed.sorts.findIndex((s) => s.kind === kind); if (k < 0) continue; for (const b of bed.beds.values()) if (b.rows[k].length > n) { n = b.rows[k].length; best = b; } if (best) break; } if (!best) return 'none'; const d = best.at.clone().normalize(); float(d, Math.max(0.6, -B.heightAt(d) - 4)); heading(0.6, 0.05); await run(3, 1 / 20); return [n / 7, state()]; }, (args[4] ?? 'kelp,brain,branch,worms').split(','));
  await look(`${N}-b`);
  await go('turn', async () => { heading(1.6, -0.25); await run(1); }); await look(`${N}-c`);
  await go('swim', async () => { heading(0.5, 0.15); await keep('KeyW', 3); return [state(), 'ms', g.frameMs]; }); await look(`${N}-d`);
  await go('cost', async () => { const D = DV, u = D.bed.update; let t = 0, n = 0, m = 0; D.bed.update = function (...a) { const s = performance.now(); u.apply(this, a); const e = performance.now() - s; t += e; n++; m = Math.max(m, e); }; await keep('KeyW', 4); D.bed.update = u; return ['bed ms', F(t / n, 3), F(m), 'calls', w.renderer.info.render.calls, 'tris', w.renderer.info.render.triangles]; });
  await go('bare', async () => { const was = [(w.draw(), w.renderer.info.render.triangles)]; for (const r of DV.bed.shown) for (const m of [r.near, r.far]) if (m) { const v = m.visible; m.visible = false; w.draw(); was.push(r.s.kind + ' ' + Math.round((was[0] - w.renderer.info.render.triangles) / 1000)); m.visible = v; } DV.bed.root.visible = false; return was.join(' '); });
  done();
};
