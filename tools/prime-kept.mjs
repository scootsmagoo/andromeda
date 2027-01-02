// A flat bought on Venar Prime, kept over a reload of the page. SHOTS=shots node tools/shot.mjs tools/prime-kept.mjs
import { play } from './lib/play.mjs';
import heights from './prime-heights.mjs';
export default async (page, shot, base) => {
  await heights(page, shot, base, ['buy']);
  const was = await page.evaluate(() => { G.persist(); return JSON.stringify(G.save.life.home).slice(0, 400); }), raw = await page.evaluate(() => localStorage.getItem('andromeda.save')); console.log('kept', was);
  await page.addInitScript((raw) => { if (!sessionStorage.getItem('put')) { sessionStorage.setItem('put', '1'); localStorage.setItem('andromeda.save', raw); } }, raw);
  await page.evaluate(() => sessionStorage.removeItem('put'));
  const { go, look, ok, done } = await play(page, shot, base);
  const now = await go('after', () => JSON.stringify(G.save.life.home)?.slice(0, 400)); ok('the save still says so', now === was);
  const r = await go('there', async () => { const to = await prime('terraces'); const m = await import('/src/game/capital/heights/homes.ts'), h = m.homes(P.c, P.body), L = h.list().filter((q) => h.lives(q.id)); if (!L[0]) return [to, 'nobody lives anywhere']; h.visit(L[0].id); await run(2); await until(() => m.standing()?.ready, 60); await run(2); return [L.map((q) => q.name), !!m.standing()?.ready, prompts(), m.standing()?.acts().map((a) => a.label)]; });
  ok('the flat is still the player’s', Array.isArray(r) && r[1] === true); await look('kept'); done();
};
