// The Bureau of Room and the way to the top beside him. SHOTS=shots node tools/shot.mjs tools/prime-regime.mjs [parts]. SUN is the height of the sun (0.55 day, 0 dusk, -0.3 night), TAG goes after every picture's name.
//   front   the Bureau from its forecourt and from the air      hall    inside, the desk, the table, the back      join   in by the door, the oath, the coat, by the keys
//   map     the table: a world picked, prepared, taken, settled  flat dinner   the rooms                            spy    the four of them, and one of them named
//   card    the officer with the card, on a first visit          doors escort parade   the three jobs in the open   ranks  all the way up, and the coronation begun
//   world   a settled world, as one finds it                     after  END=free|straight|usurped                    drawer  a card out of Tomorrow
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), E = process.env, sun = +(E.SUN ?? 0.55), t = E.TAG ?? '';
  const snap = async (n) => { await page.evaluate(() => { document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = 'hidden')); G.save.third = false; if (G.walker) G.walker.third = false; }); await look(`${n}${t}`); await page.evaluate(() => document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = ''))); }, seen = (n) => look(`${n}${t}`);
  const helpers = () => page.evaluate(() => {
    const M = (x, y, z) => P.seat.global(x, y, z, new V()); window.M = M; window.C = () => G.field.c; window.bagR = () => C().bag('prime-regime', () => ({}));
    window.put = async (x, y, z, tx, ty, tz) => { const w = G.walker; if (G.field.riding) C().dismount(); w.pos.copy(M(x, y + 0.05, z)); w.vel.set(0, 0, 0); await run(0.1); face(M(tx, ty, tz)); await run(0.25); face(M(tx, ty, tz)); return P.me.toArray().map((v) => F(v, 1)); };
    window.acts = () => (C().room ? C().room.acts(G.walker.pos) : P.acts(G.walker.pos)).map((a) => a.label + (a.off ? ` [${a.off}]` : '')); window.hush = async () => { if (G.talk.isOpen) await tap('Escape'); }; window.talk = () => (G.talk.isOpen ? G.talk.root.innerText.slice(0, 900) : '');
    window.room = async (x, y, z, tx, ty, tz) => { const w = G.walker; w.pos.set(x, y + 0.02, z); w.vel.set(0, 0, 0); await run(0.1); face(new V(tx, ty, tz)); await run(0.3); face(new V(tx, ty, tz)); return w.pos.toArray().map((v) => F(v, 1)); }; window.inside = () => until(() => C().room?.deck.ready, 30);
    window.answer = async (s) => { const o = [...G.talk.root.querySelectorAll('button')].filter((e) => e.offsetParent && e.textContent.includes(s)); if (!o.length) return `no answer ${s}: ${talk()}`; o[0].click(); await run(0.15); return 'ok'; }; window.say = async (...l) => { const o = []; for (const s of l) { const r = await answer(s); o.push(r === 'ok' ? talk().slice(0, 260) : r); } return o; };
    window.press = async (s) => { const o = [...document.querySelectorAll('.desk button')].filter((e) => e.textContent.includes(s)); if (!o.length) return `no button ${s}`; if (o[0].disabled) return `${s} is off: ${o[0].textContent}`; o[0].click(); await new Promise((r) => setTimeout(r, 50)); return document.querySelector('.rs .desk-news')?.textContent || 'ok'; };
  });
  const prime = async (id = 'bureau', s = sun) => { const r = await go(`to ${id}`, async ([id, s]) => { if (window.P && !P.gone && window.S?.plot.def.id === id && window.LAST === s && G.walker) { if (G.talk.isOpen) await tap('Escape'); if (G.field.c.room) { G.field.c.leave(); await run(0.4); } return 'here'; } window.LAST = s; return window.prime(id, { sun: s, back: 60 }); }, [id, s]); await helpers(); return r; };
  const stand = async (n, from, to) => { await go(n, (a) => put(...a), [...from, ...to]); await snap(n); }, room = async (n, from, to) => { await go(n, (a) => window.room(...a), [...from, ...to]); await snap(n); };
  const enter = async () => { await prime(); await go('in', async () => { await put(0, 0, -8.6, 0, 1.6, -14); const a = acts(); await tap('KeyE'); return [a, await inside()]; }); }, sworn = () => go('sworn', async () => { const O = await import('/src/game/capital/regime/office.ts'); if (!O.enlisted(C())) O.swear(C(), 1); return [R.side, R.rank()]; });
  const felix = () => room('felix', [-6.4, 0, 3.6], [-6.4, 1.5, 0]);
  const parts = {
    async front() { await prime(); await stand('front', [14, 0, 74], [0, 52, -20]); await stand('door', [7, 0, 16], [-2, 4.5, -12]); await stand('line', [-9, 0, 9], [-3, 1.2, -4]); await stand('show', [24, 0, 19], [33, 1.4, 25]); await stand('car', [-22, 0, 46], [-31, 1, 39]); },
    async air() { await prime(); await go('air', async () => { const p = M(150, 130, 240), q = M(0, 50, -30); G.board?.(); await run(0.3); const b = G.world.nearest, f = G.flight; f.take?.(); const g = C().craft.group; if (g) g.visible = false; f.place(p.applyQuaternion(b.quat).add(b.pos), q.applyQuaternion(b.quat).add(b.pos)); f.vel.set(0, 0, 0); await run(2); f.vel.set(0, 0, 0); return f.mode; }); await snap('air'); await page.evaluate(() => { window.S = null; }); },
    async hall() { await enter(); await room('hall', [3.4, 0, 8.6], [-1, 2.2, -8]); await felix(); await room('table', [1.4, 0, 2], [5, 1.3, -4]); await room('back', [1.5, 0, -6.8], [-7, 1.2, -11]); await room('drawer', [16.2, 0, -5], [20.5, 1.1, -8.6]); },
  };
  for (const a of args.length ? args : ['front']) await (parts[a] ? parts[a]() : Promise.reject(new Error(`no part ${a}`))); done();
};
