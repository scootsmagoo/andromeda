// The ordinary streets of towns, by day, dusk and night, without the game: node tools/shot.mjs tools/nightwalk.mjs <purpose[/style[/nth]]> ...
// VIEW: street (on the pavement) road (down the middle) shops (the fronts across the way) lane (behind the houses) roof (on somebody's roof) air (80 m up) ship (500 m off and 220 up) far, cat (whatever sits on the nearest wall).
// SUN: 0.5 day, 0.02 dusk, -0.3 night; several with commas. WARD: core mid market old works garden suburb. NTH: another block of that kind. COST=1: what forty blocks take to lay out, and how many triangles they come to.
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/tools/dev/city.html?q=${process.env.Q ?? 'medium'}`);
  await page.waitForFunction(() => window.dev, null, { timeout: 120000 });
  await page.evaluate(async () => {
    const { roadHalf, walkWidth } = await import('/src/universe/citylayout.ts');
    /** Ordinary blocks of the town in hand, nearest the middle first. */
    window.blocks = (ward, most = 40) => { const L = dev.city.layout, out = []; for (let q = 1; q < 16 && out.length < most; q++) for (let i = -q; i <= q; i++) for (let j = -q; j <= q; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== q || out.length >= most) continue; const b = L.brief(at.face, mid[0] + i, mid[1] + j); if (b?.kind === 'built' && !b.zone && (!ward || b.ward === ward)) out.push([mid[0] + i, mid[1] + j, b.ward]); } return out; };
    window.town = (p, style, nth) => { window.at = dev.claim(p === 'any' ? 'hub' : `${p}.great`, nth, style); if (!at) return null; const o = dev.city.layout.block(at.face, at.cx, at.cy), S = o.scheme; window.mid = [S.cx, S.cy]; const l = dev.city.layout.look({ ...o, zone: null }); return { town: at.town, planet: at.name, style: at.style, purpose: at.purpose, temper: l.temper, lively: +l.lively.toFixed(2), air: !!dev.body.def.atmosphere, type: dev.body.def.type }; };
    window.stand = (v, b) => {
      const L = dev.city.layout, o = L.block(at.face, b[0], b[1]), X = o.lu / 2, Z = o.lv / 2, w1 = roadHalf(o.cx + 1), k1 = walkWidth(o.cx + 1), px = X - w1 - k1 * 0.5, e = o.lot[1];
      let from, to;
      if (v === 'street') { from = [px, 1.7, Z * 0.62]; to = [px - 1, 3.4, -Z * 0.5]; }
      else if (v === 'road') { from = [X - 1.5, 1.8, Z * 0.7]; to = [X - 2, 6, -Z]; }
      else if (v === 'shops') { from = [X - w1 + 2.5, 1.7, Z * 0.3]; to = [e, 3, Z * 0.3 - 9]; }
      else if (v === 'across') { from = [X - w1 - 0.8, 1.7, 0]; to = [X + w1 + k1 + 1, 4, -9]; }
      else if (v === 'lane') { let best = null; const clear = (x, z) => Math.min(...o.vols.filter((q) => q.b < 3 && q.t > 0.8).map((q) => Math.max(Math.abs(x - q.x) - q.hx, Math.abs(z - q.z) - q.hz)), 9); for (let i = 0; i < 900; i++) { const x = o.lot[0] + 5 + ((i * 37) % 100) / 100 * (o.lot[1] - o.lot[0] - 10), z = o.lot[2] + 8 + ((i * 61) % 97) / 97 * (o.lot[3] - o.lot[2] - 16), c = clear(x, z); if (c < 1.2) continue; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { let n = 0; while (n < 60 && clear(x + dx * n, z + dz * n) > 0.6) n++; const s = Math.min(n, 45) - c * 2; if (!best || s > best[0]) best = [s, x, z, dx, dz]; } } from = [best[1], 1.7, best[2]]; to = [best[1] + best[3] * 20, 3, best[2] + best[4] * 20]; }
      else if (v === 'roof') { const q = o.vols.filter((q) => q.n === 4 && q.t > 7 && q.t < 40 && q.hx > 4 && q.hz > 4 && !o.vols.some((u) => u !== q && u.b < q.t + 1 && u.t > q.t + 1 && Math.abs(u.x - q.x) < u.hx + q.hx && Math.abs(u.z - q.z) < u.hz + q.hz)).sort((a, b) => b.t - a.t)[0] ?? o.vols[0]; from = [q.x - q.hx * 0.8, q.t + 1.8, q.z + q.hz * 0.8]; to = [q.x + 30, q.t - 4, q.z - 40]; }
      else if (v === 'air') { from = [X + 20, 80, Z + 40]; to = [0, 4, 0]; }
      else if (v === 'ship') { from = [330, 220, 420]; to = [-60, 10, -80]; }
      else { from = [900, 500, 1900]; to = [0, 0, 0]; }
      dev.inBlock(at.face, b[0], b[1], from, to); return [o.ward, +o.density.toFixed(2), o.vols.length];
    };
    window.lum = () => { const c = dev.W.renderer.domElement, g = document.createElement('canvas'); g.width = 240; g.height = 135; const x = g.getContext('2d'); x.drawImage(c, 0, 0, 240, 135); const d = x.getImageData(0, 0, 240, 135).data; let s = 0, dark = 0; for (let i = 0; i < d.length; i += 4) { const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; s += l; if (l < 14) dark++; } return { mean: +(s / 32400).toFixed(1), black: +(dark / 324).toFixed(0) }; };
    /** Lays out blocks with nothing else going on: milliseconds, soup triangles, prisms. */
    window.cost = async () => {
      const { Soup } = await import('/src/render/streetkit.ts'), { PrismBag } = await import('/src/render/citykit.ts'), C = dev.city, L = C.layout, bs = blocks('', 40).map((b) => L.block(at.face, b[0], b[1])); let ms = 1e9, tri = 0, pr = 0, sp = 0, step = 0;
      for (let k = 0; k < 4; k++) { let sum = 0; tri = pr = sp = 0; for (const o of bs) { const soup = new Soup(), bag = new PrismBag(true), spots = [], t = performance.now(); let u = t; for (const _ of C.street.dress(o, 0, 0, 0, bag, soup, spots, (b, v) => C.tint(b, v), new Map())) { const n = performance.now(); step = Math.max(step, k ? n - u : 0); u = n; } sum += performance.now() - t; tri += soup.size; pr += bag.size; sp += spots.length; } ms = Math.min(ms, sum); }
      return { blocks: bs.length, msBlock: +(ms / bs.length).toFixed(2), worstStep: +step.toFixed(1), soup: Math.round(tri / bs.length), prisms: Math.round(pr / bs.length), trees: Math.round(sp / bs.length) };
    };
  });
  const views = (process.env.VIEW ?? 'street,road').split(','), suns = (process.env.SUN ?? '0.5,-0.3').split(',');
  for (const what of args.length ? args : ['harbour']) {
    const [p, style = '', nth = 0] = what.split('/'), t = await page.evaluate(([p, s, n]) => town(p, s, n), [p, style, +nth]); console.log(what, JSON.stringify(t)); if (!t) continue;
    if (process.env.COST) console.log('  cost', JSON.stringify(await page.evaluate(() => cost())));
    if (views[0] === 'none') continue;
    for (const mu of suns) {
      await page.evaluate((mu) => { const o = dev.city.layout.block(at.face, ...mid); dev.sun(new dev.THREE.Vector3(...o.dir), mu); }, +mu);
      for (const v of views) {
        const r = await page.evaluate(async ([v, w, n, g]) => { const l = blocks(w); const b = l[n] ?? l[0] ?? blocks('')[n]; const s = stand(v === 'cat' ? 'street' : v, b); if (v === 'cat') { await dev.draw(25000); dev.wait(3); await dev.draw(3000); const o = dev.city.prowl?.here.map((q) => q.perch).sort((a, b) => a.h - b.h).find((q) => q.h > 0.3); if (o) { const c = o.at.clone().addScaledVector(o.out, 2.75).addScaledVector(o.out.clone().cross(o.up), 0.9); dev.between(c, c.length() - dev.body.def.radius + 0.75, o.at, o.at.length() - dev.body.def.radius + 0.12); } } const d = await dev.draw(25000); const gl = dev.W.renderer.getContext(), px = new Uint8Array(4); let gpu = 1e9; if (g) for (let k = 0; k < 5; k++) { const t = performance.now(); dev.W.draw(); gl.readPixels(0, 0, 1, 1, 6408, 5121, px); gpu = Math.min(gpu, performance.now() - t); } return { s, tris: d.tris, calls: d.calls, wait: d.wait, ...(g ? { drawMs: Math.round(gpu) } : {}), ...lum(), exp: +dev.W.pipe.exposure.toFixed(2) }; }, [v, process.env.WARD ?? '', +(process.env.NTH ?? 3), !!process.env.COST]);
        const name = `${p}-${t.style}-${v}${process.env.WARD ? `-${process.env.WARD}` : ''}_${mu > 0.2 ? 'day' : mu > -0.1 ? 'dusk' : 'night'}${process.env.TAG ?? ''}`; console.log('  ', name, JSON.stringify(r)); await shot(name);
      }
    }
  }
};
