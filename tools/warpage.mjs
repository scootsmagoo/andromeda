// The war away from the streets: the page about it, the galaxy map, the list of places, and being taken to a battle somewhere else.
// Run a dev server, then: SKY=small SHOTS=shots node tools/shot.mjs tools/warpage.mjs [page map places trip]
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, ok, done } = await play(page, shot, base), on = (k) => !args.length || args.includes(k);
  await page.evaluate(async () => {
    window.$$ = (q) => [...document.querySelectorAll(q)];
    window.idle = async (cond, max = 1500) => { let n = 0; while (!cond() && n++ < max) { G.step(1 / 60); await new Promise((r) => setTimeout(r, 1)); } return cond() ? n : `gave up after ${n}`; };
    window.clashes = () => G.war.clashes.map((c) => [c.at.city.name, c.star.name, F(c.ly), c.at.front.size, c.key]);
    window.press = (t, q = '.desk button') => { const b = $$(q).find((e) => e.innerText.trim().startsWith(t) && !e.closest('[hidden]')); if (!b) return `no button ${t}`; if (b.disabled) return `${t} is off: ${b.title}`; b.click(); return true; };
    await run(1);
  });
  const open = () => page.evaluate(async () => { if (!G.desk.isOpen) await tap('KeyB'); press('War', '.desk-tabs button'); const n = await idle(() => !G.war.looking); return n; });
  const found = await open(), list = await go('battles found', () => ({ list: clashes(), text: $$('.war-main li').map((e) => e.innerText.replace(/\n+/g, ' | ')).slice(0, 5) }));
  console.log('looked for', found); ok('there is a battle to go to', list.list.length > 0);
  if (on('page')) {
    await shot('war-page');
    const e = await go('enlist', () => { const r = press('Enlist', '.war button'); return { r, side: G.war.w.side, card: $$('.war-card')[0]?.innerText, ranks: $$('.war-ranks li').length, wide: $$('.desk-body')[0].scrollWidth <= $$('.desk-body')[0].clientWidth }; });
    ok('enlisted from the page', e.r === true && e.side === 0 && e.ranks === 8 && e.wide);
    await go('some history', () => { const w = G.war.w; w.merit[0] = 1900; w.won = 7; w.lost = 2; G.war.w.push['0-1'] = -3400; G.war.w.push['2-4'] = 2600; G.desk.refresh(); return $$('.war-line').map((e) => e.innerText); });
    await shot('war-page-served');
  }
  if (on('places')) {
    const r = await go('places', async () => { G.desk.open('places'); $$('.atlas-kinds [data-group=trouble]')[0].click(); await idle(() => !G.war.looking); const n = $$('.atlas-row').filter((e) => e.innerText.startsWith('Battle for')); n[0]?.click(); return { n: n.map((e) => e.innerText.replace(/\n+/g, ' | ')), info: $$('.atlas-info')[0].innerText.replace(/\n+/g, ' / ') }; });
    ok('battles are among the places', r.n.length > 0 && r.info.includes('Battle for')); await shot('war-places');
  }
  if (on('map')) {
    const r = await go('map', async () => { G.closeDesk(); await tap('KeyM'); for (let i = 0; i < 90; i++) { G.step(1 / 60); } return { open: G.map.isOpen, marks: $$('.gm-war').map((e) => e.innerText), list: $$('.gm-side .gm-mark').length }; });
    ok('battles are on the map', r.open && r.marks.length > 0); await shot('war-map');
    await page.evaluate(() => { G.map.tDist = 60000; G.map.dist = 60000; for (let i = 0; i < 90; i++) G.step(1 / 60); }); await shot('war-map-far');
    await page.evaluate(async () => { await tap('Escape'); if (G.map.isOpen) G.map.close(); });
  }
  if (on('trip')) {
    await open();
    const r = await go('trip', async () => { const c = G.war.clashes[0], to = [c.at.city.name, c.star.name, c.star.seed]; const p = press('Appear there', '.war button'); await run(1.5); await until((g) => g.world.sys.star.seed === to[2] && g.war.near, 40); await run(2); return { p, to, at: G.world.sys.star.name, mode: G.mode, ship: G.flight.mode, near: !!G.war.near, active: G.war.near?.active, live: G.war.live?.at.city.name, far: G.war.near ? F(G.war.near.corners[G.war.near.focus].distanceTo(G.war.near.me)) : null }; });
    ok('taken to it', r.live === r.to[0]); await shot('war-trip');
  }
  done();
};
