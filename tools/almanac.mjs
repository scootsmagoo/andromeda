// Everything between wild space and the player: the Places page, the row of gear, the pirate station, the journal, the map. `node tools/shot.mjs tools/almanac.mjs <part> [part]`
// Parts: places | gear | radio | who | map | icons | journal
import { play } from './lib/play.mjs';
const parts = {
  /** The page of places: what is on it, and going to one near and one far. */
  async places({ go, look, ok }) {
    const a = await go('charts', async () => { await run(4); return { looking: G.wild.book.looking, list: G.wild.book.list().map((p) => `${p.def.id}${p.ly ? ` ${F(p.ly, 1)}` : ' here'}`) }; }); ok('everything made is on the list', !a.looking && a.list.length > 0);
    const b = await go('open', async () => { const t = performance.now(); await tap('KeyN'); const ms = performance.now() - t; const t2 = performance.now(); document.querySelector('[data-group=wild]').click(); return { ms: F(ms, 0), turn: F(performance.now() - t2, 0), rows: [...document.querySelectorAll('.atlas-row')].map((e) => e.textContent).slice(0, 6), n: document.querySelectorAll('.atlas-row').length }; }); ok('rows', b.n === a.list.length); await look('places');
    await go('search', async () => { const i = document.querySelector('.atlas-head input'); i.value = 'whale'; i.oninput(); return [...document.querySelectorAll('.atlas-row b')].map((e) => e.textContent); });
    const c = await go('appear', async () => { const i = document.querySelector('.atlas-head input'); i.value = ''; i.oninput(); document.querySelectorAll('.atlas-row')[0].click(); document.querySelector('.atlas-acts button.primary').click(); await run(1); return { mode: G.mode, desk: G.desk.isOpen, banner: document.querySelector('.hud-banner').textContent, target: G.flight.target?.key, km: F(G.flight.pos.distanceTo(G.flight.target.pos) / 1e3, 0) }; }); ok('there', c.mode === 'ship' && !c.desk); await look('arrive');
    const d = await go('far', async () => { const p = G.wild.book.list().find((q) => q.ly); if (!p) return 'none'; await tap('KeyN'); [...document.querySelectorAll('.atlas-row')].find((e) => e.dataset.id === `${p.star.seed}/${p.key}`).click(); document.querySelector('.atlas-acts button.primary').click(); await run(1); return { want: p.star.name, at: G.world.sys.star.name, spots: G.wild.spots.map((s) => s.spot.name), target: G.flight.target?.key }; }); ok('at the other star', d === 'none' || (d.want === d.at && !!d.target)); await look('arrive-far');
  },
  /** Gear and powers in one row. */
  async gear({ go, look, ok }) {
    const a = await go('win one', async () => { const s = G.wild.spots[0]; G.travel(s.mark.key, 'appear'); await run(2); G.wild.finish(s.spot.def.id); await run(0.5); const say = document.querySelector('.gift-won').textContent; return { say, chip: document.querySelector('.gift-chip').textContent, own: G.wild.rack.owned() }; }); ok('it says so', /is yours/.test(a.say) && a.own.length === 1); await look('won');
    await go('use it', async () => { document.querySelectorAll('.gift-won, .hud-banner').forEach((e) => e.classList.remove('on')); await run(0.5); await tap('Enter'); await run(1.5); const c = document.querySelector('.gift-chip').textContent; await tap('Enter'); return { c, on: G.wild.rack.works.length, t: toasts() }; }); await look('using');
    await go('all of it', async () => { G.cheats.run('wild'); G.cheats.run('strange'); await run(1); await tap('Backspace'); await run(0.2); return [...document.querySelectorAll('.gift-banks b, .gift-row li')].map((e) => e.textContent); }); await look('row-1');
    const c = await go('pages', async () => { const P = () => document.querySelector('.gift-banks b.on')?.textContent, all = document.querySelectorAll('.gift-banks b').length, out = [P()]; for (let i = 1; i < all; i++) { await tap('Digit0'); await run(0.1); out.push(P()); await tap('Digit3'); out.push(document.querySelector('.gift-chip b').textContent); } return out; }); ok('gear first', c[0] === 'Ship gear' || c[0] === 'Powers'); ok('powers on another page', c.includes('Powers')); await look('row-3');
    const d = await go('wheel', async () => { const l = []; for (let i = 0; i < 28; i++) { G.input.wheel = 1; await run(0.04); l.push(document.querySelector('.gift-chip b').textContent); } return l; }); ok('the wheel goes right round', new Set(d).size > 9);
    const e = await go('on foot', async () => { const id = (window.held = G.wild.rack.owned()[0]); await tap('Backspace'); G.gifts.choose(id); const m = G.locals.marks.find((q) => q.station); G.travel(m.key, 'appear'); await run(2); if (G.talk.isOpen) G.hush(); await tap('KeyE'); await until((g) => g.mode === 'foot', 15); await run(1); await tap('Backspace'); await run(0.2); return { mode: G.mode, tabs: document.querySelectorAll('.gift-banks').length, li: [...document.querySelectorAll('.gift-row li')].map((q) => q.textContent), chip: document.querySelector('.gift-chip').textContent }; }); ok('only powers on foot', e.li.length === 9 && !e.tabs); await look('row-foot');
    const f = await go('back in the ship', async () => { await tap('Backspace'); G.board(); await run(0.5); return [G.gifts.current, held, document.querySelector('.gift-chip').textContent]; }); ok('what was in hand is still in hand', f[0] === f[1]);
  },
  /** An hour of the station, and what it says about what the player does. */
  async radio({ go, look, ok }) {
    const a = await go('hello', async () => { const said = (window.said = []), s = G.hud.shout.bind(G.hud); G.hud.shout = (n, l) => { if (/Wick/.test(n)) said.push([F(G.time, 0), l]); s(n, l); }; for (let i = 0; i < 40 && !said.length; i++) { document.querySelectorAll('.hud-bark.on, .hud-read.on, .hud-banner.on').forEach((e) => e.classList.remove('on')); await run(3, 0.1); } return { said, t: toasts() }; }); ok('says hello', a.said.length === 1); await look('hello');
    const b = await go('an hour', async () => { G.nowhere.h.free = () => G.mode === 'ship' && !G.wild.in; for (let i = 0; i < 3600 && said.length < 60; i++) G.nowhere.update(1); return said.map((x) => x[1]); }); ok('every few minutes', b.length > 12 && b.length < 30); ok('nothing twice', new Set(b).size === b.length); ok('nothing left in braces', !b.some((x) => /[{}]/.test(x)));
    const c = await go('has done one', async () => { said.length = 0; const id = G.wild.spots[0].spot.def.id, go = (n) => { for (let i = 0; i < n; i++) G.nowhere.update(1); }; G.wild.setBest(id, 'lap', 80); G.wild.done(id, 'over'); G.save.strange.kitchen = ['over', 'gift']; go(70); G.wild.setBest(id, 'lap', 71.25); go(40); return said; }); ok('and hears of it', c.length >= 3);
    const d = await go('off', async () => { said.length = 0; G.save.radio = false; for (let i = 0; i < 900; i++) G.nowhere.update(1); G.save.radio = true; return said.length; }); ok('off is off', d === 0);
  },
  /** All of it, up to the question, and the right answers. */
  async who({ go, look, ok }) {
    await go('ask', async () => { await run(70, 0.1); G.save.nowhere.who = 99; G.nowhere.h.free = () => true; for (let i = 0; i < 9000 && !G.nowhere.open; i++) G.nowhere.update(1); await run(0.2); return [G.nowhere.open, prompts(), document.querySelector('.hud-bark').textContent]; }); await look('ask');
    await go('H', async () => { await tap('KeyH'); await run(0.3); return document.querySelector('.talk').textContent; }); await look('answer');
    const w = await go('wrong', async () => { await tap('Digit1'); const t = document.querySelector('.talk').textContent; await tap('Digit1'); return { t, open: G.talk.isOpen, known: G.save.nowhere.known }; }); ok('may ask again', !w.open && !w.known);
    const r = await go('right', async () => { const c = G.save.purse.credits; G.nowhere.answer(); await run(0.2); for (const k of ['Digit2', 'Digit2', 'Digit1']) { await tap(k); await run(0.2); } return { t: document.querySelector('.talk').textContent, known: G.save.nowhere.known, paid: G.save.purse.credits - c }; }); ok('home', r.known && r.paid > 0); await look('home');
  },
  async map({ go, look, ok }) {
    const n = await go('map', async () => { await run(2); await tap('KeyM'); [...document.querySelectorAll('.gm-chip')].find((b) => b.textContent === 'Wild space').click(); for (let i = 0; i < 150; i++) { G.step(1 / 30); await new Promise((q) => setTimeout(q, 5)); } return document.querySelector('.gm-found').textContent; }); ok('found some', /around here|so far/.test(n)); await look('map');
  },
  /** The drawings, large. */
  async icons({ go, look }) {
    await go('icons', async () => { const { pictogram } = await import('/src/ui/glyphs.ts'), { WILD } = await import('/src/universe/wilds.ts'); const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;background:#14131a;z-index:999;display:grid;grid-template-columns:repeat(6,1fr);place-items:center;font:14px sans-serif;color:#ddd'; for (const w of [{ id: '', name: 'Wild space', css: '#fff' }, ...WILD]) { const e = document.createElement('div'); e.style.textAlign = 'center'; for (const s of [72, 22]) { const p = pictogram(w.id ? `wild-${w.id}` : 'wild'); p.style.cssText = `width:${s}px;height:${s}px;color:${w.css};margin:4px`; e.append(p); } e.append(document.createElement('br'), w.name); d.append(e); } document.body.append(d); }); await look('icons');
  },
  async journal({ go, look, ok }) {
    const j = await go('journal', async () => { await run(1); G.cheats.run('wild'); G.cheats.run('wild whales'); G.wild.setBest('prix', 'lap', 83.42); G.wild.setBest('pinball', 'score', 1234567); await tap('KeyO'); const h = [...document.querySelectorAll('.desk-body h3')].find((e) => /Wild/.test(e.textContent)); h?.scrollIntoView(); return [h?.textContent, h?.nextElementSibling.textContent.slice(0, 900)]; }); ok('there', !!j[0]); await look('journal');
    await go('console', async () => { G.closeDesk(); return [G.cheats.run('wild tether'), G.cheats.run('wild tether'), G.cheats.run('wild nonsense'), G.cheats.complete('wild p'), G.cheats.run('help').filter((l) => /^wild/.test(l))]; });
  },
};
export default async (page, shot, base) => {
  const list = process.argv.slice(3).filter((a) => parts[a]), kit = await play(page, shot, base);
  for (const p of list.length ? list : Object.keys(parts)) { console.log(`-- ${p}`); await parts[p](kit); } kit.done();
};
