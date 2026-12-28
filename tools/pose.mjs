// Portraits of the things in serpent.ts, straight and bent, hung in the sea at a site.
import { play } from './lib/play.mjs'; import { wet } from './lib/sea.mjs'; import { sunk } from './lib/deepsite.mjs';
export default async (page, shot, base, args) => {
  const { go, look, done } = await play(page, shot, base); await wet(page); await sunk(page); const N = args[0] ?? 'eel', big = N === 'leviathan' ? 9 : 1.45;
  await go('place', () => place('reef', { deep: [9, 45] })); await go('hud', () => { document.querySelector('.hud')?.style.setProperty('display', 'none'); });
  await go('make', async ([N, k]) => { const { SHAPES, Serpent, serpentGeo } = await import('/src/render/serpent.ts'), { finish } = await import('/src/universe/hollow.ts'); const t = performance.now(), geo = finish(serpentGeo(SHAPES[N])); window.E = new Serpent(P.body.lit, w.tex.detail, geo, SHAPES[N], P.group); window.Y = P.top * 0.5; const pts = []; for (let i = 0; i < 90; i++) { const a = i * 0.09; pts.push(new V(Math.sin(a) * k * 2.6 * 0.9 - 0.0, Y, 20 + Math.cos(a) * k * 2.2)); } E.along(pts); return [F(performance.now() - t), geo.index.count / 3, Y]; }, [N, big]);
  for (const [i, [x, y, z, jaw]] of [[-1.6, 0.4, 1.5, 0], [1.3, 0.5, 1.8, 1], [-3.2, 1.6, 0.5, 0.6]].entries()) { await go('v', async ([x, y, z, jaw, k]) => { const n = E.spine[0]; E.jaw = jaw; E.glow = 1; const h = E.nose, s = new V(h.z, 0, -h.x); for (let q = 0; q < 30; q++) E.update(q * 0.1, 0.1); const at = n.clone().addScaledVector(h, z * k).addScaledVector(s, x * k); await window.go(at.x, n.y + y * k - 1.6, at.z, [n.x - h.x * k * 0.8, n.y, n.z - h.z * k * 0.8]); }, [x, y, z, jaw, big]); await look(`pose-${N}-${i}`); }
  done();
};
