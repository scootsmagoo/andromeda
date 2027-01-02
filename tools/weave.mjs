// Pictures of a people's quarter by day and by night: node tools/shot.mjs tools/weave.mjs <people ...>
// SHOW: names from the list below, or "x,y,z>x,y,z" in metres of the heart block (a block is about 150 across). SUN: heights, "0.5,-0.3". NTH: another town. Q: low medium high.
const SHOW = {
  air: '150,120,170>0,5,0', heart: '34,1.8,52>0,9,0', way: '3,1.8,66>-2,7,0', over: '52,40,58>0,6,0', gate: 'gate', street: '91,1.8,58>83,6,-50', walk: '70,1.8,20>74,5,-60', lane: '150,1.8,8>120,5,-20', roof: '190,26,60>40,8,-20', far: '420,90,480>0,20,0',
};
export default async (page, shot, base, args) => {
  await page.routeWebSocket(/.*/, () => {}); await page.goto(`${base}/tools/dev/city.html?q=${process.env.Q ?? 'medium'}`); await page.waitForFunction(() => window.dev, null, { timeout: 120000 });
  for (const what of args) {
    const at = await page.evaluate(([w, n]) => (window.at = window.dev.claim(w, n)), [what, +(process.env.NTH ?? 0)]); console.log(what, at && [at.name, at.town, at.style, at.r].join(' ')); if (!at) continue;
    // Prisms and what they cost, for each block of the quarter against the ones outside it.
    console.log(await page.evaluate(() => { const L = window.dev.city.layout, cost = (o) => o.vols.reduce((s, v) => s + (v.skin > 39 ? (v.n === 20 && v.hx >= (v.skin === 46 ? 7 : 3.2) ? 20 : v.n > 6 ? 10 : v.n) * 4 : (v.n === 20 ? 24 : v.n) * 8), 0), out = [], say = (o) => `${o.vols.length}/${Math.round(cost(o) / 1000)}k`; let own = '', other = ''; const q = at.r + 1;
      for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const o = L.block(at.face, at.cx + i, at.cy + j); if (!o) continue; if (o.zone?.enclave) own += say(o) + ' '; else if (o.kind === 'built') other += say(o) + ' '; } return `prisms/triangles  own: ${own}\n   others: ${other}`; }));
    if (process.env.COST) console.log(await page.evaluate(async () => {
      // What each kind of street thing costs in points, and how many there are, in the tile the heart is in.
      const D = window.dev, C = D.city, L = C.layout; D.inBlock(at.face, at.cx, at.cy, [70, 1.8, 20], [74, 5, -60]); await D.draw(25000); const { streetPlan } = await import('/src/universe/streetplan.ts'), sum = {}, o0 = L.block(at.face, at.cx, at.cy);
      for (const t of C.rings[0].tiles.values()) for (const [id, c] of t.cuts ?? []) { const key = Math.floor(id / 4096), i = id % 4096; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const o = L.block(at.face, at.cx + a, at.cy + b); if (!o || o.key !== key || !o.zone?.enclave) continue; o.plan_ ??= (C.memo_ ??= new Map()).get(key) ?? (C.memo_.set(key, streetPlan(o, L.look(o), L.style)), C.memo_.get(key)); const k = i >= 4000 ? 'lamp' : o.plan_[i]?.k, s = (sum[k] ??= [0, 0, 0]); s[0]++; s[1] += c.v1 - c.v0; s[2] += c.b1.reduce((q, v, j) => q + v - c.b0[j], 0); } }
      return `lot ${o0.lot.map(Math.round)}  lu ${Math.round(o0.lu)} density ${o0.density.toFixed(2)}\n` + Object.entries(sum).sort((a, b) => b[1][1] - a[1][1]).slice(0, 16).map(([k, [n, v, b]]) => `   ${k} x${n}: ${Math.round(v / 1000)}k points (${Math.round(v / n)} each), ${b} prisms`).join('\n');
    }));
    for (const sun of (process.env.SUN ?? '0.5,-0.3').split(',').map(Number)) {
      await page.evaluate((mu) => { const D = window.dev, o = D.city.layout.block(at.face, at.cx, at.cy); D.sun(new D.THREE.Vector3(...o.dir), mu); }, sun);
      for (const [i, s] of (process.env.SHOW ?? 'air,heart,street').split(/,(?=[a-z])|;/).entries()) {
        const view = SHOW[s] ?? s, st = await page.evaluate(async (v) => {
          const D = window.dev, L = D.city.layout; let a, b;
          if (v === 'gate') { const o = L.block(at.face, at.cx, at.cy), n = [2, 1, 0].find((k) => k <= at.r && L.block(at.face, at.cx, at.cy + k)?.zone?.enclave?.people === o.zone.enclave.people), q = L.block(at.face, at.cx, at.cy + n), z = n * o.lv + q.lv / 2; a = [o.lu / 2 + 4, 1.8, z + 22]; b = [o.lu / 2, 6.5, z - 20]; } else [a, b] = v.split('>').map((p) => p.split(',').map(Number));
          D.inBlock(at.face, at.cx, at.cy, a, b); const st = await D.draw(25000); st.soup = [...D.city.rings[0].tiles.values()].map((t) => Math.round((t.soup?.index.count ?? 0) / 3000)).join(' '); return st;
        }, view); console.log(' ', sun, s, JSON.stringify(st)); await shot(`${what}-${SHOW[s] ? s : 'own' + i}-${sun > 0 ? 'day' : 'night'}`);
      }
    }
  }
};
