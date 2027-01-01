// The lost cities. Parts: look:<folk>[:<planettype>][:<shots>] pictures of a city of that people; play:<folk>[:type] goes through one from the camp to the heart;
// cost:<folk> what it weighs; night:<folk>. Folk: amma orrin silene tamber tally vesper hollin.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  await page.evaluate(() => {
    /** The next stead made is one of theirs. */
    window.folk = async (id) => { const m = await import('/src/universe/lostcity-tongue.ts'); window.ALL ??= [...m.FOLKS]; await import('/src/game/steads/lostcity/index.ts'); m.FOLKS.splice(0, m.FOLKS.length, ALL.find((f) => f.id === id)); };
    /** The camera at a point of the city, looking at another: feet there for as long as the picture takes. */
    window.eye = async (x, y, z, tx, ty, tz) => { const p = await at(x, y, z), q = await at(tx, ty, tz), W = G.walker; W.enter(p.clone().applyQuaternion(W.on.quat).add(W.on.pos), level(q.clone().sub(p), p).applyQuaternion(W.on.quat)); W.pos.copy(p); W.vel.set(0, 0, 0); face(q); for (let i = 0; i < 3; i++) { G.step(0.001); W.pos.copy(p); W.vel.set(0, 0, 0); face(q); } };
    if (new URLSearchParams(location.search).has('bare')) { document.head.append(Object.assign(document.createElement('style'), { textContent: '[class^=hud]{visibility:hidden!important} [class^=hud] *{visibility:hidden!important}' })); G.save.third = false; }
    window.gy = (x, z) => P.ground(x, z);
    window.hover = async (secs) => { const W = G.walker, p = W.pos.clone(); await run(secs, 1 / 30, () => { W.pos.copy(p); W.vel.set(0, 0, 0); }); W.pos.copy(p); };
  });
  const Y = (n) => n; void Y;
  for (const q of args?.length ? args : ['look:amma']) {
    const [part, id, type, which] = q.split(':'); await page.evaluate((f) => folk(f), id);
    const r = await go(q, async (t) => { const t0 = performance.now(), r = await stead('lostcity', { type: t || undefined, back: 0 }); const L = G.field.layers.find((l) => l.up instanceof Map && l.makers); for (let i = 0; i < 300 && !(window.P = L.up.get(S.id)?.p)?.ready; i++) { await run(0.1); await new Promise((q) => setTimeout(q, 50)); } r.built = !!P; r.ready = !!P?.ready; return { ...r, folk: P?.folk?.id, houses: P?.city?.houses, secs: F((performance.now() - t0) / 1e3) }; }, type); ok('it is there', r?.built && r.ready);
    if (part === 'look') {
      const views = { far: () => eye(210, 130, 420, 0, 10, 0), high: () => eye(-90, 75, 160, 0, 8, -10), gate: () => { const g = P.city.gate, s = Math.sin(g.r), c = Math.cos(g.r); return eye(g.x + s * 26, g.y + 1, g.z + c * 26, g.x - s * 20, g.y + 7, g.z - c * 20); }, street: () => { const b = P.city.beats.slice().sort((p, q) => q.length - p.length)[0], i = Math.floor(b.length / 2), [x, z] = b[i - 1] ?? b[0], [u, v] = b[i]; return eye(x, gy(x, z) + 0.3, z, u, gy(u, v) + 2.5, v); }, camp: () => { const c = P.city.camp; return eye(c.x + 13, gy(c.x + 13, c.z + 9) + 1.4, c.z + 9, c.x - 2, c.y + 1.5, c.z - 2); }, door: () => { const d = P.city.door, s = Math.sin(d.r), c = Math.cos(d.r); return eye(d.x + s * 19 + c * 4, d.y + 1.5, d.z + c * 19 - s * 4, d.x, d.y + 3.4, d.z); }, mural: () => { const d = P.city.murals[1], s = Math.sin(d.r), c = Math.cos(d.r); return eye(d.x + s * 2.8, d.y, d.z + c * 2.8, d.x - s, d.y + 1.8, d.z - c); }, heart: () => { const d = P.city.heart, e = P.city.door; const dx = e.x - d.x, dz = e.z - d.z, l = Math.hypot(dx, dz) || 1, k = Math.min(l * 0.8, 14); return eye(d.x + (dx / l) * k, d.y + 1, d.z + (dz / l) * k, d.x, d.y + 2.5, d.z); } };
      for (const v of (which || 'far,high,gate,street').split(',')) { const night = v.startsWith('n-'), k = night ? v.slice(2) : v; await go(v, async ([n, src, night]) => { if (night) hour(G.near.body, S.dir, -0.3); await eval(src)(); await hover(0.5); await eval(src)(); G.save.third = G.walker.third = !location.search.includes('bare'); await see(); const i = G.world.renderer.info.render, t = i.triangles, c = i.calls; P.group.visible = false; G.step(1e-5); const o = { tris: Math.round(t / 1e3), calls: c, ours: Math.round((t - i.triangles) / 1e3), ourcalls: c - i.calls }; P.group.visible = true; return o; }, [v, views[k].toString(), night]); await look(`${id}${type ? '-' + type : ''}-${v}`); }
    }
  }
  done();
};
