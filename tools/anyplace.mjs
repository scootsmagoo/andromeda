// Looks for towns, stations and caves from a system nobody lives in, and goes to them. SKY=small node tools/shot.mjs tools/anyplace.mjs
import { play } from './lib/play.mjs';
export default async (page, shot, base) => {
  const { go, ok, done } = await play(page, shot, base);
  await page.evaluate(async () => {
    window.$ = (q) => document.querySelector(q); window.$$ = (q) => [...document.querySelectorAll(q)];
    window.info = () => $('.atlas-info').innerText.replace(/\n+/g, ' / '); window.rows = () => $$('.atlas-row').map((e) => e.innerText.replace(/\n+/g, ' | '));
    window.idle = async (c, n = 3000) => { let i = 0; while (!c() && i++ < n) { G.step(1 / 60); if (!(i % 5)) await new Promise((r) => setTimeout(r, 1)); } return c() ? i : `gave up ${i}`; };
    window.open1 = async () => { if (!G.desk.isOpen) await tap('KeyN'); await idle(() => !G.book.reading); };
    window.press = (t) => { const b = $$('.atlas button').find((e) => e.innerText.trim().startsWith(t)); if (!b || b.disabled) return `no ${t}`; b.click(); return true; };
    window.group = (g) => $(`.atlas-kinds [data-group=${g}]`).click();
    window.set = (label, v) => { const s = $(`.atlas-find select[aria-label="${label}"]`); s.value = v; s.dispatchEvent(new Event('change')); return s.value; };
    window.type = (t) => { const i = $('.atlas input'); i.value = t; i.dispatchEvent(new Event('input')); return { n: rows().length, first: rows()[0], chips: $$('.atlas-find .chip').map((e) => e.innerText) }; };
    window.seek = async (w, on = 'any') => { if (w) { set('What to look for', w); set('Where to look', on); } $('.atlas-find [data-find]').click(); const t = await idle(() => !$('.atlas-find em')?.innerText.startsWith('Looking')); return { t, id: $('.atlas-row[aria-selected=true]')?.dataset.id, miss: $('.atlas-find em')?.innerText, info: info().slice(0, 260) }; };
    const { starsNear } = await import('/src/universe/galaxy.ts'); G.travel('', 'appear', starsNear([-30000, 0, 0], 20)[0]); await run(1);
  });
  const l = await go('cities from a system with none', async () => { const t = performance.now(); await open1(); const ms = performance.now() - t; group('cities'); return { ms, n: rows().length, rows: rows().slice(0, 5), kinds: [...$('.atlas-find select').options].slice(0, 14).map((o) => o.text), local: G.world.sys.civ.faction }; });
  ok('the list is there without a name or a search', l.n >= 30 && l.local === null); await shot('any-cities');
  for (const w of ['town:any', 'town:pilgrim', 'town:spa', 'town:world', 'dock', 'cave', 'hamlet']) {
    const r = await go(`the nearest ${w}`, async (w) => { group('all'); const a = await seek(w); const b = await seek(); return { ...a, next: b.id, bmiss: b.miss }; }, w);
    ok(`${w}: found, then another`, !!r.id && !r.miss && r.next !== r.id);
  }
  await shot('any-find');
  const far = await go('a cave under another star', async () => { group('all'); return seek('cave', 'away'); });
  ok('it is in another system', /^[0-9A-Z]{3}-/.test(far.id ?? ''));
  const g1 = await go('and there', async () => { const id = $('.atlas-row[aria-selected=true]').dataset.id, said = info(); press('Appear there'); await until((g) => g.flight.mode === 'landed', 90); return { id, said: said.slice(0, 80), mode: G.flight.mode, near: G.atlas.of({ key: id.split('/')[1] })?.site.name }; });
  ok('landed at that very cave', g1.mode === 'landed' && !!g1.near && g1.said.startsWith(g1.near)); await shot('any-cave');
  const c = await go('a holy city by warp', async () => { await open1(); group('cities'); const r = await seek('town:pilgrim'); press('Warp there'); await until((g) => g.flight.mode === 'landed', 120); return { ...r, mode: G.flight.mode, port: G.deals.port?.name }; });
  ok('landed in it', c.mode === 'landed' && !!c.port && c.info.startsWith(c.port)); await shot('any-city');
  const s = await go('typing, and a system’s own list', async () => { await open1(); const cities = type('cities'), cave = type('cave'); group('systems'); const there = $$('.atlas-there button').length, name = $('.atlas-row b').innerText; $('.atlas-there button')?.click(); return { cities, cave, there, name, info: info().slice(0, 120), wide: $('.atlas').scrollWidth <= $('.atlas').clientWidth + 1 }; });
  ok('it all answers', s.cities.n > 20 && s.cave.chips.includes('Cave') && s.there > 2 && s.wide); await shot('any-system');
  done();
};
