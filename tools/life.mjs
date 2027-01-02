// The state of a life, and of the whole game: size (what hours of play weigh, and how long saving takes), full (no room left), broken (every part of `life` spoilt in turn), places (the Places page on the fullest worlds), soak (many places at speed: errors and memory). One part a run.
import { play } from './lib/play.mjs';
const KEY = 'andromeda.save';
/** What somebody has after very many hours: everything at its cap. */
const fat = () => {
  const s = JSON.parse(localStorage.getItem('andromeda.save')), sites = {}, L = {}, star = (i) => `${(i * 7919).toString(36)}-${i}`, W = ['seen', 'been', 'chest0', 'chest1', 'talk', 'favour', 'friend', 'over', 'k0', 'k1', 'k2', 'k3'];
  for (let i = 0; i < 2400; i++) sites[`${star(i % 60)}/${i % 7}/${i % 6}.${i * 3 % 900}.${i * 17 % 900}`] = W.slice(0, 1 + (i * 5) % 12); s.purse.field.sites = sites;
  const worlds = Array.from({ length: 60 }, (_, i) => `${star(i)}/${i % 7}`), ids = Array.from({ length: 30 }, (_, i) => `s${['village', 'harbour', 'outland'][i % 3]}${i}`); L.regard = Object.fromEntries(worlds.map((w) => [w, Object.fromEntries(ids.map((k, i) => [k, i * 3.1]))]));
  const ledger = (w) => ({ glut: Object.fromEntries(ids.flatMap((h) => ['flour', 'iron', 'saltfish'].map((g) => [`${h}/${g}`, [12.25, 123456]]))), relief: { c1: 4, c2: 9 }, thanks: Object.fromEntries(ids.map((h) => [h, 2])), corner: {}, shares: Object.fromEntries(ids.slice(0, 8).map((h) => [h, [3, 123456, 4000]])), routes: Array.from({ length: 5 }, () => ({ a: 's1', b: 's2', ware: 'iron', t: 1234, paid: 600, who: 'Somebody Long', trips: 90 })), guild: 500, rival: { stage: 9, won: 4, lost: 2, bet: null }, under: null, robbed: [0, 0], sales: 900, profit: 90000 });
  L.trade = { worlds: Object.fromEntries(worlds.map((w) => [w, ledger(w)])), load: {} }; L.delve = { m: Object.fromEntries(worlds.flatMap((w) => [0, 1, 2].map((i) => [`${w}/sdelve${i}`, { d: 9, f: Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7, 8].map((f) => [f, [1023, 255, 4095]])), e: 1, c: 3, r: 2 }]))), r: [] };
  s.life = { ...L, ...Object.fromEntries(Object.entries(s.life).filter(([k]) => !(k in L))) }; for (let i = 0; i < 400; i++) s.log.push({ kind: 'creature', name: `Some creature number ${i}`, where: `World number ${i}` }); return JSON.stringify(s);
};
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), part = args?.[0] ?? 'size', rest = args?.slice(1) ?? [], browser = page.context().browser();
  /** A browser of its own with this save in it, the way the player comes back. */
  const open = async (json, fn, arg) => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage(), bad = []; p.on('pageerror', (e) => bad.push((e.stack ?? e.message).slice(0, 500))); p.on('console', (m) => { if (m.type() === 'error' && !/WebGL|GL Driver|GPU/.test(m.text())) bad.push(m.text().slice(0, 300)); });
    await p.routeWebSocket(/.*/, () => {}); await p.addInitScript((j) => { if (!localStorage.getItem('andromeda.save')) localStorage.setItem('andromeda.save', j); }, json); await p.goto(`${base.replace(/\/$/, '')}/?manual&quality=low`); await p.waitForFunction(() => window.andromeda, null, { timeout: 180000 });
    await p.evaluate(() => { const g = (window.G = andromeda), draw = g.world.draw.bind(g.world), gl = g.world.renderer.getContext(); g.world.renderer.debug.checkShaderErrors = false; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) gl[k] = () => {}; window.run = async (s) => { g.world.draw = () => {}; for (let i = 0; i < s * 30; i++) { if (i % 60 === 59) g.world.draw = draw; g.step(1 / 30); g.world.draw = () => {}; if (i % 10 === 0) await new Promise((r) => setTimeout(r, 1)); } }; });
    const r = await p.evaluate(fn, arg).catch((e) => { bad.push(e.message.slice(0, 500)); return null; }); await c.close(); return { r, bad };
  };
  if (part === 'size') {
    await go('play', async () => { await stead('village', { nth: 0 }); await run(2); G.deals.earn(0); return JSON.stringify(G.save.life).length; }); const json = await page.evaluate(fat); console.log('a very long life weighs', Math.round(json.length / 1024), 'KB'); ok('under 1 MB', json.length < 1 << 20);
    const { r, bad } = await open(json, async () => { const t = performance.now(); G.start(false); await run(3); const one = performance.now() - t; let n = 20; const a = performance.now(); for (let i = 0; i < n; i++) G.field.c.keep(); const ms = (performance.now() - a) / n, s = JSON.parse(localStorage.getItem('andromeda.save')); return { mode: G.mode, start: Math.round(one), saveMs: +ms.toFixed(1), kb: Math.round(localStorage.getItem('andromeda.save').length / 1024), sites: Object.keys(s.purse.field.sites).length, trade: Object.keys(s.life.trade?.worlds ?? {}).length, regard: Object.keys(s.life.regard).length, parts: Object.fromEntries(Object.entries(s.life).map(([k, v]) => [k, Math.round(JSON.stringify(v).length / 1024)])) }; });
    console.log(JSON.stringify(r), bad); ok('opens, and keeps all of it', !bad.length && r?.sites === 2400 && r.trade === 60 && r.regard === 60);
  }
  if (part === 'full') {
    const r = await go('no room', async () => { const S = Storage.prototype, was = S.setItem; S.setItem = function () { throw new DOMException('The quota has been exceeded.', 'QuotaExceededError'); }; G.field.c.keep(); G.field.c.keep(); await run(0.5); const t = toasts(), n = t.filter((x) => x.includes('not being saved')).length; S.setItem = was; G.field.c.keep(); return { t, n, saved: !!localStorage.getItem('andromeda.save') }; }); ok('says so once, and carries on', r.n === 1 && r.saved); await look('full');
  }
  if (part === 'broken') {
    // A life with something in all of it, from walking about; then each part spoilt in the ways a half-written file is.
    await go('play', async () => { await stead('harbour', { nth: 0 }); await run(6); const q = G.save.life; G.deals.earn(900); for (const l of G.field.layers) if (l.on instanceof Array) for (const x of l.on) { try { x.bag; x.book; } catch { /* Some want more. */ } } return Object.keys(q); }); const full = JSON.parse(await page.evaluate(() => { G.field.c.keep(); return localStorage.getItem('andromeda.save'); })), at = { star: full.address, planet: full.planet };
    for (const k of ['regard', 'trade', 'delve', 'under', 'trophies', 'harbourmail', 'streets', 'lostwords', 'seaways', 'home', 'capmap', 'pressed', 'nightlife', 'marvels', 'weather', 'feasts', 'villages']) full.life[k] ??= {};
    const spoil = { nothing: () => null, list: () => [1, 2], word: () => 'x', inside: (v) => Object.fromEntries(Object.keys(v).map((k) => [k, null])), words: (v) => Object.fromEntries(Object.keys(v).map((k) => [k, 'x'])), deep: (v) => JSON.parse(JSON.stringify(v), (k, x) => (typeof x === 'number' ? null : x)), odd: () => ({ m: { a: 1 }, worlds: [3], list: 'x', done: 5, d: null }) }, want = rest.length ? rest : Object.keys(spoil); console.log('parts', Object.keys(full.life).join(' '), JSON.stringify(at));
    for (const how of want) {
      const s = structuredClone(full); for (const k of Object.keys(s.life)) s.life[k] = spoil[how](s.life[k] ?? {});
      const c = await browser.newContext({ viewport: { width: 960, height: 540 } }), p = await c.newPage(), bad = []; p.on('pageerror', (e) => bad.push((e.stack ?? e.message).slice(0, 500))); p.on('console', (m) => { if (m.type() === 'error' && !/WebGL|GL Driver|GPU/.test(m.text())) bad.push(m.text().slice(0, 400)); });
      await p.addInitScript((j) => { if (!localStorage.getItem('andromeda.save')) localStorage.setItem('andromeda.save', j); }, JSON.stringify(s)); await play(p, async () => {}, base);
      const r = await p.evaluate(async (at) => {
        const { decodeAddress } = await import('/src/universe/galaxy.ts'); G.arrive(decodeAddress(at.star), at.planet); await run(0.3); const out = []; for (const k of ['harbour', 'village', 'delve', 'lair']) { const r = await stead(k, { nth: 0, wait: 3 }); const c = G.field.c; out.push([k, r.stead ?? r]); if (c.steads().length) { const M = await import('/src/game/steads/market.ts'), { HOMES } = await import('/src/universe/steads.ts'); if (HOMES.has(S.kind)) { M.openMarket(c, S, G.near.body); await new Promise((q) => setTimeout(q, 600)); G.step(0.01); G.sheet.close?.(); } } await tap('Semicolon'); await run(0.5); G.sheet.close?.(); if (P?.crew?.board) { P.crew.board(); await run(0.2); G.talk.close?.(); } G.desk.open?.('places'); await run(0.3); G.desk.close?.(); } return out;
      }, at).catch((e) => { bad.push(e.message.slice(0, 600)); return null; }); await c.close(); ok(`${how}: carries on`, !!r && !bad.length); console.log('   ', JSON.stringify(r), [...new Set(bad)].slice(0, 4).join('\n'));
    }
  }
  done(); void KEY; void look;
};
