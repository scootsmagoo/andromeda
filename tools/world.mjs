// Lives on one world for a while: the pack, a site of every sort in a row, saving, reloading, and what a frame costs.
// Run a dev server, then: SKY=small SHOTS=shots node tools/shot.mjs tools/world.mjs
import { play } from './lib/play.mjs';
export default async (page, shot, base) => {
  const { go, look, ok, done } = await play(page, shot, base);
  for (const k of (process.env.KINDS ?? 'camp cave ruin outpost nest geyser').split(' ')) {
    const r = await go(k, async (k) => { const r = await site(k, { back: 60 }); G.armed.kit.shield = 9999; const t = [], step = G.step.bind(G); await run(2, 1 / 30, () => { const a = performance.now(); step(1 / 60); t.push(performance.now() - a); }); t.sort((a, b) => a - b); return { ...r, ms: F(t[t.length >> 1]), slow: F(t[Math.floor(t.length * 0.95)]), loose: G.touch.loose.held === null, mode: G.mode }; }, k);
    ok(`${k}: standing there, and a frame's work is under 8 ms`, r?.built && r.ms < 8);
  }
  await look('world');
  const p = await go('pack', async () => { G.pack.add('iron', 30); G.pack.add('patch', 2); await tap('Tab'); const a = G.desk.isOpen && G.desk.tab === 'pack'; G.closeDesk(); await run(0.2); G.armed.kit.hull = 40; G.armed.kit.shield = 0; const n = G.pack.count('patch'); await tap('KeyJ'); return [a, n, G.pack.count('patch')]; }); ok('the pack opens on Tab, and J patches', p[0] && p[2] === p[1] - 1);
  const was = await go('home', async () => { await tap('KeyF'); G.board(); await run(1); G.persist?.(); const f = G.save.purse; return { sites: Object.keys(f.field.sites).length, iron: f.pack.iron, open: G.mode }; });
  await go('flares', async () => { await tap('KeyY'); return [G.desk.isOpen, G.mode]; });
  await page.reload(); await page.waitForFunction(() => window.andromeda, null, { timeout: 180000 });
  const now = await page.evaluate(() => { const f = window.andromeda.save.purse; return { sites: Object.keys(f.field.sites).length, iron: f.pack.iron }; });
  console.log('after a reload', JSON.stringify(now)); ok('nothing is forgotten', now.sites === was.sites && now.iron === was.iron && now.sites > 0);
  done();
};
