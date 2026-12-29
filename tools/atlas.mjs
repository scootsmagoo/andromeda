// Plays the page of places and everything that points at them: the lists, looking for the nearest of a kind, being taken there, columns of light, the strip.
// Run a dev server, then: SKY=small SHOTS=shots node tools/shot.mjs tools/atlas.mjs [part ...]
//   parts: page keys find trips orbit walk away town
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), on = (k) => !args.length || args.includes(k), tag = (await page.viewportSize()).width >= 1200 ? '' : '-s';
  await page.evaluate(async () => {
    const { sum, WORD } = await import('/src/universe/finder.ts');
    window.sum = sum; window.WORD = WORD;
    window.$$ = (q) => [...document.querySelectorAll(q)]; window.$ = (q) => document.querySelector(q);
    window.rows = () => $$('.atlas-row').map((e) => e.innerText.replace(/\n+/g, ' | '));
    window.titles = () => $$('.atlas-list h4, .atlas-row.world').map((e) => e.innerText.replace(/\n+/g, ' '));
    window.info = () => $('.atlas-info').innerText.replace(/\n+/g, ' / ');
    window.press = (t, q = '.atlas button') => { const b = $$(q).find((e) => e.innerText.trim().startsWith(t)); if (!b) return `no button ${t}`; if (b.disabled) return `${t} is off: ${b.title}`; b.click(); return true; };
    /** The game stands still while a window is open, but goes on reading. */
    window.idle = async (cond, max = 400) => { let n = 0; while (!cond() && n++ < max) { G.step(1 / 60); await new Promise((r) => setTimeout(r, 1)); } return cond() ? n : `gave up after ${n}`; };
    window.onKey = (code, key = code) => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true }));
    window.open1 = async () => { if (G.talk.isOpen) { await tap('Escape'); await run(0.3); } if (!G.desk.isOpen) await tap('KeyN'); await idle(() => !G.atlas.left); };
    window.gap = () => { const e = G.atlas.of(G.flight.target); if (!e) return -1; const b = e.body, p = b.toLocal(G.flight.pos, new V()); return Math.round(p.distanceTo(e.site.dir.clone().multiplyScalar(b.def.radius + e.site.h))); };
    await run(1);
  });
  const down = () => until((g) => g.flight.mode === 'landed', 90);

  if (on('page')) {
    const r = await go('the whole system is read up on without a hitch', async () => {
      const T = []; let n = 0; while (G.atlas.left && n < 4000) { const t = performance.now(); G.atlas.work(1.2); T.push(performance.now() - t); n++; if (!(n % 50)) await new Promise((r) => setTimeout(r, 0)); }
      T.sort((a, b) => a - b); await run(0.2);
      return { frames: n, left: G.atlas.left, p95: F(T[Math.floor(T.length * 0.95)] ?? 0), max: F(T.at(-1) ?? 0), worlds: G.world.planets.map((b) => [b.def.name, b.def.type, G.atlas.on(b)?.length ?? 0, sum(G.atlas.on(b) ?? [], b.def.cities.length)]) };
    });
    ok('nearly every slice stays under six milliseconds', r.p95 < 6 && r.left === 0);
    ok('every solid world has four to eight places', r.worlds.every((w) => ['gas', 'icegiant', 'city'].includes(w[1]) ? w[2] === 0 : w[2] >= 4 && w[2] <= 8));
    const p = await go('the page', async () => { await open1(); return { kinds: $$('.atlas-kinds button').map((e) => e.innerText.replace(/\n+/g, ' ')), titles: titles(), rows: rows().slice(0, 14), info: info() }; });
    ok('all the kinds are on the left', p.kinds.length === 12);
    ok('the list is grouped by world', p.titles.length > 2);
    await shot(`page-all${tag}`);
    for (const k of ['cities', 'stations', 'dungeons', 'fights', 'sea', 'trouble', 'worlds', 'systems', 'mine']) {
      const q = await go(k, async (k) => { $(`.atlas-kinds [data-group=${k}]`).click(); await idle(() => true); return { n: rows().length, first: rows().slice(0, 4), info: info(), wide: $('.atlas').scrollWidth <= $('.atlas').clientWidth + 1 }; }, k);
      ok(`${k} fits and says something`, q.wide && (q.n > 0 ? q.info.length > 30 : true));
      if (['dungeons', 'worlds', 'mine', 'cities', 'trouble', 'systems'].includes(k)) await shot(`page-${k}${tag}`);
    }
    const s = await go('search', async () => { const i = $('.atlas-head input'); i.focus(); i.value = 'cave'; i.dispatchEvent(new Event('input')); return { rows: rows(), focus: document.activeElement === i }; });
    ok('searching for cave finds only caves, and keeps the cursor', s.rows.length > 0 && s.rows.every((x) => /cave/i.test(x)) && s.focus);
    await shot(`page-search${tag}`);
    await go('shut', async () => { onKey('Escape'); const still = G.desk.isOpen; onKey('Escape'); await run(0.1); return { still, open: G.desk.isOpen }; });
    ok('nothing in it says tier', !(await page.evaluate(() => /tier/i.test($('.atlas').innerText))));
  }

  if (on('keys')) {
    const r = await go('by the keys alone', async () => {
      await open1(); $('.atlas-kinds [data-group=all]').click(); const at = () => $('.atlas-row[aria-selected=true]')?.dataset.id, a = at(); onKey('ArrowDown'); const b = at(); onKey('ArrowDown'); const c = at(); onKey('ArrowUp'); const d = at();
      const g0 = $('.atlas-kinds [aria-pressed=true]').dataset.group; onKey('ArrowRight'); const g1 = $('.atlas-kinds [aria-pressed=true]').dataset.group; onKey('ArrowLeft'); const g2 = $('.atlas-kinds [aria-pressed=true]').dataset.group;
      onKey('Slash', '/'); const typing = document.activeElement === $('.atlas-head input'); document.activeElement.blur(); onKey('KeyN'); await run(0.1);
      return { a, b, c, d, g0, g1, g2, typing, open: G.desk.isOpen };
    });
    ok('arrows move through the list', r.a !== r.b && r.b !== r.c && r.d === r.b);
    ok('arrows change the kind, slash searches, N shuts it', r.g0 === 'all' && r.g1 === 'cities' && r.g2 === 'all' && r.typing && !r.open);
  }

  if (on('find')) {
    const r = await go('the nearest nest', async () => {
      await open1(); $('.atlas-kinds [data-group=fights]').click(); $('.atlas-find [data-kind=nest]').click(); const t = await idle(() => !G.atlas.searching), one = info(); const a = $('.atlas-row[aria-selected=true]').dataset.id;
      $('.atlas-find [data-kind=nest]').click(); await idle(() => !G.atlas.searching); const b = $('.atlas-row[aria-selected=true]').dataset.id; return { t, one, a, b };
    });
    ok('one is found and shown', /Nest/.test(r.one) && r.a[0] === 'f');
    ok('asking again finds the next one', r.a !== r.b && r.b[0] === 'f');
    await shot(`find${tag}`);
    const m = await go('one world, and keeping it', async () => {
      const o = [...$('.atlas-find select').options].map((e) => e.value).filter(Boolean), s = $('.atlas-find select'); s.value = o.at(-1); s.dispatchEvent(new Event('change')); $('.atlas-find [data-kind=camp]').click(); await idle(() => !G.atlas.searching);
      const id = $('.atlas-row[aria-selected=true]').dataset.id; press('Mark it'); press('Keep for later'); return { id, want: o.at(-1), target: G.flight.target?.key, pins: G.save.pins, news: $('.desk-news').textContent };
    });
    ok('it is on the world that was asked for', m.id.startsWith(`f${m.want}:`));
    ok('it is marked and kept', m.target === m.id && m.pins.length === 1);
    await go('shut', async () => { onKey('KeyN'); await run(0.1); });
  }

  if (on('trips')) {
    const r = await go('appearing at every sort of place there is, on every world in turn', async () => {
      const out = [], open = G.world.planets.filter((b) => b.terrain && !['city'].includes(b.def.type)); let i = 0;
      for (const kind of Object.keys(WORD)) {
        const b = open[i++ % open.length]; let f = null; G.atlas.find(kind, b.def.id, () => false, (x) => (f = x)); while (G.atlas.searching) G.atlas.work(50);
        if (!f) { G.atlas.find(kind, null, () => false, (x) => (f = x)); while (G.atlas.searching) G.atlas.work(50); }
        if (!f) { out.push([kind, 'none in the system']); continue; }
        G.travel(f.key, 'appear'); const t = await until((g) => g.flight.mode === 'landed', 60); await run(1.5); out.push([kind, f.body.def.type, G.flight.mode, gap(), f.site.radius, G.field.near.some((s) => s.id === f.site.id), t]);
      }
      return out;
    });
    const real = r.filter((x) => x.length > 2);
    ok(`landed beside all ${real.length}`, real.every((x) => x[2] === 'landed' && x[3] < x[4] + 330 && x[5]));
    const w = await go('and by warp', async () => { const b = G.world.nearest, e = G.world.planets.filter((q) => q !== b && G.atlas.on(q)?.length)[0] ?? b, s = G.atlas.on(e)[0], key = G.atlas.mark(e, s).key; await open1(); $('.atlas-kinds [data-group=all]').click(); $(`[data-id="${key}"]`).click(); const p = press('Warp there'); const t = await until((g) => g.mode === 'ship' && g.flight.mode === 'landed', 120); return { p, t, gap: gap(), r: s.radius, key, target: G.flight.target?.key }; });
    ok('warp ends beside it', w.p === true && typeof w.t === 'number' && w.gap < w.r + 330 && w.key === w.target);
  }

  if (on('orbit')) {
    const r = await go('coming in from above', async () => {
      G.saidHello.clear(); const b = G.world.planets.find((q) => (G.atlas.on(q)?.length ?? 0) > 3 && q.def.cities.length) ?? G.world.planets.find((q) => q.terrain && q.def.type !== 'city'); while (G.atlas.left) G.atlas.work(50);
      const up = b.sunDir.clone().applyAxisAngle(new V(0, 1, 0), 0.5); G.flight.place(b.pos.clone().addScaledVector(up, b.def.radius * 2.6), b.pos); G.flight.vel.set(0, 0, 0); G.flight.throttle = 0; G.flight.target = null; await run(1);
      window.B = b; return { world: b.def.name, marks: $$('.mark.site').map((e) => e.textContent) };
    });
    ok('what the world is known for is marked from orbit, and not too much of it', r.marks.length > 0 && r.marks.length <= 6);
    await look(`orbit${tag}`);
    const h = await go('into the air', async () => {
      const b = B, s = G.atlas.on(b).map((x) => ({ x, u: x.dir.clone().applyQuaternion(b.quat).dot(b.sunDir) })).sort((p, q) => q.u - p.u)[0].x, up = s.dir.clone().applyQuaternion(b.quat), side = new V(0, 1, 0).cross(up).normalize(), at = b.pos.clone().addScaledVector(up, b.def.radius + Math.max(0, s.h) + 5200).addScaledVector(side, 15000);
      G.flight.place(at, b.pos.clone().addScaledVector(up, b.def.radius + Math.max(0, s.h) + 1500), up); G.flight.vel.setLength(60); G.flight.throttle = 0; await run(9); const said = $('.hud-banner').textContent; await run(0.5); return { said, toasts: toasts(), marks: $$('.mark').map((e) => e.textContent), kind: s.kind };
    });
    ok('it says what is down there', h.toasts.some((t) => /Worth a visit/.test(t)));
    await look(`air${tag}`);
  }

  if (on('walk')) {
    const r = await go('on foot', async () => {
      const got = await site('cave', { air: true, back: 420 }); await run(1.5); return { got, strip: G.compass.on, shown: G.compass.shown, marks: $$('.mark').map((e) => e.textContent), say: G.compass.say.textContent };
    });
    ok('the strip shows the place, its kind and how far', r.strip && r.shown.some((s) => s.kind === 'cave' && s.far > 300 && s.far < 600));
    ok('close by, it says cave without a scan', r.marks.some((m) => /cave/i.test(m)));
    await look(`walk${tag}`);
    const a = await go('the way it points', async () => { face(S.dir.clone().multiplyScalar(G.walker.pos.length())); await run(0.4); const c = G.compass.shown.findLast((s) => s.kind === 'cave'), w = parseFloat(G.compass.can.style.width); const mid = Math.abs(c.x - w / 2) < 14, name = G.compass.say.textContent; const u = G.walker.pos.clone().normalize(), right = G.walker.fwd.clone().cross(u); G.walker.fwd.addScaledVector(right, -0.6).normalize(); await run(0.4); const d = G.compass.shown.findLast((s) => s.kind === 'cave'); return { mid, name, turned: d.x - w / 2 }; });
    ok('straight ahead is the middle, and turning left moves it right', a.mid && a.turned > 20 && /Cave/.test(a.name));
    const b = await go('put away', async () => { await tap('KeyU'); await run(0.2); const off = !G.compass.on; await tap('KeyU'); await run(0.2); const back = G.compass.on; await tap('KeyN'); await run(0.1); return { off, back, row: info() }; });
    ok('U hides it and brings it back', b.off && b.back);
    await go('shut', async () => { onKey('KeyN'); await run(0.1); });
  }

  if (on('away')) {
    const r = await go('back to a kept place from another star', async () => {
      while (G.atlas.left) G.atlas.work(50); let f = null; G.atlas.find('ruin', null, () => false, (x) => (f = x)); while (G.atlas.searching) G.atlas.work(50);
      const { encodeAddress } = await import('/src/universe/galaxy.ts'), from = encodeAddress(G.world.sys.star); G.save.pins = []; G.desk.on.atlas.pin(f.key); const { starsNear } = await import('/src/universe/galaxy.ts'), n = starsNear(G.world.sys.star.pos, 60).find((x) => x.seed !== G.world.sys.star.seed); G.travel('', 'appear', n); await run(1); const there = encodeAddress(G.world.sys.star);
      await tap('KeyN'); $('.atlas-kinds [data-group=mine]').click(); const row = rows(); $$('.atlas-row').find((e) => e.dataset.id.startsWith('pin')).click(); const say = info(), p = press('Appear there'); const t = await until((g) => g.flight.mode === 'landed', 60); return { from, there, back: encodeAddress(G.world.sys.star), row, say, p, t, gap: gap(), r: f.site.radius };
    });
    ok('it is on the list there, and one press is all it takes', r.from !== r.there && r.back === r.from && r.p === true && r.gap >= 0 && r.gap < r.r + 330);
  }
  if (on('town')) {
    const r = await go('in a town', async () => {
      const { capitalStars } = await import('/src/universe/civ.ts'); G.travel('', 'appear', capitalStars()[0].star); await run(1); await open1(); $('.atlas-kinds [data-group=all]').click();
      const n = Object.fromEntries($$('.atlas-kinds button').map((e) => [e.dataset.group, +e.querySelector('small').textContent])); return { n, titles: titles(), rows: rows().slice(0, 6) };
    });
    ok('a capital has stations and somewhere to live on the list', r.n.stations > 0 && r.n.cities > 0 && r.n.dungeons > 0);
    await shot(`town-all${tag}`);
    const c = await go('to a city, and its shops', async () => {
      $('.atlas-kinds [data-group=cities]').click(); const id = $$('.atlas-row').map((e) => e.dataset.id).find((x) => x[0] === 'c' || x[0] === 'p'); $(`[data-id="${id}"]`).click(); press('Appear there'); await until((g) => g.flight.mode === 'landed', 90); await tap('KeyE'); await until((g) => g.mode === 'foot', 12); await run(3);
      const strip = G.compass.on, mini = G.way.mini.on; await open1(); $('.atlas-kinds [data-group=cities]').click(); const v = $$('.atlas-row').filter((e) => e.dataset.id.startsWith('q:')); return { id, strip, mini, venues: v.map((e) => e.innerText.split('\n').join(' ')) };
    });
    ok('the map has the corner, and the strip stays away', c.mini && !c.strip);
    ok('shops next door are on the list', c.venues?.length > 3);
    await shot(`town-shops${tag}`);
    const v = await go('to a doorstep', async () => { $$('.atlas-row').find((e) => e.dataset.id.startsWith('q:')).click(); const p = press('Appear there'); await run(1); return { p, mode: G.mode, open: G.desk.isOpen }; });
    ok('appearing at a shop works', v.p === true && v.mode === 'foot' && !v.open);
  }
  done();
};
