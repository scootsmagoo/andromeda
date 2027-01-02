// The Launch Fields. T=100 SHOTS=/tmp/shots-launch shot.sh 5325 tools/prime-launch.mjs [parts]. SUN is the height of the sun (0.55 day, -0.02 dusk, -0.35 night), TAG goes after every picture's name.
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), E = process.env, sun = +(E.SUN ?? 0.55), t = E.TAG ?? '';
  const snap = async (n, hud) => { if (!hud) await page.evaluate(() => { document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = 'hidden')); G.save.third = false; if (G.walker) G.walker.third = false; }); await look(`${n}${t}`); await page.evaluate(() => document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = ''))); };
  const helpers = () => page.evaluate(async () => {
    window.PT = (await import('/src/game/capital/launch/port.ts')).Port; window.HK = await import('/src/game/capital/launch/hook.ts');
    const M = (x, y, z) => P.seat.global(x, y, z, new V()); window.M = M; window.C = () => G.field.c;
    /** Stood somewhere in the patch, looking at a point of it. */ window.put = async (x, y, z, tx, ty, tz) => { const w = G.walker; if (G.field.riding) G.field.c.dismount(); w.pos.copy(M(x, y + 0.05, z)); w.vel.set(0, 0, 0); await run(0.1); if (tx !== undefined) face(M(tx, ty, tz)); await run(0.25); if (tx !== undefined) face(M(tx, ty, tz)); return P.me.toArray().map((v) => F(v, 1)); };
    window.acts = () => (P.acts && !C().room ? P.acts(G.walker.pos) : C().room?.acts(G.walker.pos) ?? []).map((a) => a.label + (a.off ? ` [${a.off}]` : '')); window.hush = async () => { if (G.talk.isOpen) await tap('Escape'); }; window.talk = () => ({ text: G.talk.isOpen ? G.talk.root.innerText.slice(0, 700) : '' });
    window.room = async (x, y, z, tx, ty, tz) => { const w = G.walker; w.pos.set(x, y + 0.02, z); w.vel.set(0, 0, 0); await run(0.1); face(new V(tx, ty, tz)); await run(0.3); face(new V(tx, ty, tz)); return w.pos.toArray().map((v) => F(v, 1)); };
    window.inside = () => until(() => C().room?.deck.ready, 30);
    window.answer = async (s) => { const o = [...G.talk.root.querySelectorAll('button')].filter((e) => e.offsetParent && e.textContent.includes(s)); if (!o.length) return `no answer ${s}: ${talk().text}`; o[0].click(); await run(0.15); return 'ok'; };
    /** The clock put to so many seconds after (before) the next ship’s hour. */ window.clock = async (s) => { const n = HK.nextLaunch(C()); let d = n.at + s - G.time; while (d < 0) d += 360; C().rest(d, true); await run(0.3); return [HK.nextLaunch(C()).stage, F(-HK.nextLaunch(C()).wait, 1)]; };
  });
  const prime = async (id, s = sun) => { await go(`to ${id}`, async ([id, s]) => { if (window.P && !P.gone && window.S?.plot.def.id === id && window.LAST === s && G.walker) { const c = G.field.c; if (G.talk.isOpen) await tap('Escape'); if (c.room) { c.leave(); await run(0.4); } return 'here'; } window.LAST = s; return window.prime(id, { sun: s, back: 60 }); }, [id, s]); await helpers(); };
  const stand = async (n, from, to) => { await go(n, (a) => put(...a), [...from, ...to]); await snap(n); };
  const room = async (n, from, to) => { await go(n, (a) => window.room(...a), [...from, ...to]); await snap(n); };
  const clock = (s) => go(`clock ${s}`, (s) => window.clock(s), s);
  const parts = {
    async ground() { for (const id of ['gantry', 'terminal', 'farewell', 'yard', 'harbour']) { await prime(id); await go('ground', () => { const o = []; for (const z of [-80, -40, 0, 40, 80]) o.push([-80, -40, 0, 40, 80].map((x) => F(P.ground(x, z), 1)).join(' ')); return o; }); } },
    async pad() { await prime('gantry'); await clock(E.S ? +E.S : -100); await stand('fence', [-16, 0.3, 50], [-6, 60, -22]); },
    async fire() { await prime('gantry'); for (const s of (E.S ?? '2,9,20').split(',').map(Number)) { await go('put', (a) => put(...a), [-30, 1, 78, 0, 20, -22]); await clock(s - 3); await go('burn', async (s) => { await run(2.4); const p = P.port, f = M(p.foot.x, p.foot.y + 30, p.foot.z); face(f); await run(0.2); return [p.foot.toArray().map((v) => F(v)), F(p.burn), G.world.nearest.lamps.length]; }, s); await snap(`fire${s}`); } },
    /** The outsides, as one comes upon them. */
    async out() { const only = (E.O ?? 'terminal,farewell,yard,harbour,gantry').split(','), V = { terminal: [['front', [0, 0.3, 84], [0, 16, 0]], ['board', [0, 1, 44], [0, 15, 0]], ['box', [22, 0.3, 50], [34, 8, 30]]], farewell: [['street', [0, 0.3, 52], [0, 4, -20]], ['street2', [3, 0.3, -6], [-2, 3, 40]], ['street3', [-3, 0.3, 14], [4, 3, -50]]], yard: [['yard', [0, 0.3, 74], [0, 4, 0]], ['yard2', [44, 0.3, 30], [-20, 5, -20]]], harbour: [['harbour', [-10, 0.3, 50], [10, 3, -10]], ['harbour2', [44, 0.3, 52], [20, 2, 20]], ['harbour3', [-72, 0.3, 24], [20, 5, -10]]], gantry: [['back', [-16, 0.3, 92], [-10, 30, -22]]] }; for (const id of only) { await prime(id); await clock(E.S ? +E.S : -100); for (const [n, f, t] of V[id]) await stand(n, f, t); } },
  };
  for (const a of args.length ? args : ['pad']) await (parts[a] ? parts[a]() : Promise.reject(new Error(`no part ${a}`))); done();
};
