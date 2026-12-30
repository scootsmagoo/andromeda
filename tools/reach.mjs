// Whether what one can do at a lot can still be got to, now that everything there is as solid as it looks. For each thing to do: is there anywhere free to
// stand within reach of it, on the same level, that can be walked to from outside the lot?
//   SKY=small node tools/shot.mjs tools/reach.mjs [kind ...]
import { lots } from './lib/lots.mjs';
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, ok, done } = await play(page, shot, base); await lots(page);
  for (const arg of args.length ? args : ['hulks', 'crystals', 'waves', 'landing', 'icerig', 'quarry', 'solar', 'villa', 'wayside', 'scopes']) {
    const [kind, type] = arg.split(':'), r = await go(arg, ([k, o]) => lot(k, o), [kind, type ? { type } : {}]); if (!r?.up) { ok(`${arg} is there`, false); continue; }
    const got = await go('ways', async () => {
      const P = O().lots.get(L.id), s = P.seat, C = 0.4, R = L.radius + 6, N = Math.ceil((2 * R) / C), ons = G.walker.on, p = new V(), q = new V(), rad = G.world.nearest.def.radius, seen = new Map(), key = (i, j, y) => `${i},${j},${Math.round(y / 0.9)}`;
      // A flood over the ground, a stride at a time, with the same questions the walker asks.
      const at = (i, j, y) => { const x = i * C - R, z = j * C - R; s.global(x, y, z, p); const f = ons.floor(p); if (f === -Infinity) return null; p.setLength(rad + f); s.local(p, q); const h = q.y; if (h > y + 0.56) return null; const b = p.clone(); ons.collide(b, 0.34); if (b.distanceTo(p) > 0.3) return null; if (ons.ceiling(p) - f < 1.5) return null; return h; };
      const todo = []; for (let q = 0; q < 12; q++) { const i = Math.round((R + Math.cos(q * 0.5236) * (R - 2)) / C), j = Math.round((R + Math.sin(q * 0.5236) * (R - 2)) / C), h = at(i, j, P.ground(i * C - R, j * C - R) + 0.3); if (h !== null) todo.push([i, j, h]); } let n = 0; while (todo.length) { const [i, j, y] = todo.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u > N || v > N) continue; const h = at(u, v, y); if (h === null) continue; const k = key(u, v, h); if (seen.has(k)) continue; seen.set(k, [u * C - R, h, v * C - R]); todo.push([u, v, h]); } if (++n % 4000 === 0) await new Promise((r) => setTimeout(r, 1)); if (n > 9e5) break; }
      const all = [...seen.values()], no = []; const want = [...P.deeds.map((d) => [d.key, d.at, d.reach ?? 2.4]), ...Object.entries(P.yard.spots).flatMap(([k, l]) => l.map((o, i) => [`${k}${i}`, { ...o, y: o.y + 1 }, 3]))]; for (const [k, o, reach] of want) if (!all.some(([x, y, z]) => Math.hypot(x - o.x, z - o.z) < reach && Math.abs(y + 1 - o.y) < 2)) no.push(k); return { cells: all.length, asked: want.length, no };
    }); ok(`${arg}: everything there can be got to`, got?.no?.length === 0);
  }
  done();
};
