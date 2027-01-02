// The parts of prime-story.mjs.
export default ({ page, go, look, ok, E }) => ({
  state: async () => { await go('state', async () => { const { nextFor } = await import('/src/game/capital/rising/save.ts'); await run(1); return { ...state(), next: nextFor(C()) }; }); },
  /** Lands as a stranger, and walks about until somebody runs up. Everything that is said on the way is written down. */
  start: async () => {
    await go('land', async () => { const r = await there('curtains', { sun: 0.4, walk: true }); tape(); return r; }); await look('s0-landed');
    const r = await go('walks about', async () => { let k = 0; const t = await until(() => G.talk.isOpen || lay().hello, 300, () => { if (++k % 240 === 0) { G.input.fake('KeyW', true); G.walker.fwd.applyAxisAngle(G.walker.pos.clone().normalize(), 1.1); } if (G.talk.isOpen && !/Pip/.test(line())) G.talk.close?.(); }); G.input.fake('KeyW', false); await until(() => G.talk.isOpen, 30); return { t, l: line(), o: opts(), LOG }; }); ok('run into', /cousin/.test(r?.l ?? '')); await look('s1-pip');
    await go('thread', async () => { const a = await say('Take it'); await until(() => G.talk.isOpen, 30); const b = line(); await say('I have only seen'); await tap('Digit1'); await until(() => G.talk.isOpen, 30); const c2 = line(); await say('I will take it back'); await run(6); return { a, b, c2, hud: hud(), LOG: LOG.slice(-12), ...state() }; }); await look('s2-thread');
  },
  /** From the ship to the shop on foot, and in. */
  fray: async () => {
    const r = await go('to Fray’s', async () => { tape(); await there('curtains', { sun: 0.4, walk: true }); await run(3); const h = hud(); const n = await fray(); const a = await meet('odile'); const o = opts(), b = await say('I have a reel', 'After', 'I want him out'); await run(7); return { h, n, a, o, b, hud: hud(), LOG }; }); await look('f1-joined');
    await go('Bram', async () => { const a = await meet('bram'), b = await say('And then?', 'Give me'); await run(4); const h = hud(); const all = []; for (const w of ['juno', 'plank', 'tam', 'nibb', 'pip', 'odile']) { all.push(await meet(w)); await say('What is next'); all.push(line()); await tap('Escape'); } return { a, b, h, all, out: await out(), after: hud(), LOG: LOG.slice(-8), ...state() }; });
  },
  /** One of everything that a ward offers, taken as done: the numbers, and what is said about it. `deeds:key,key`. */
  deeds: async (keys) => { await go(`done: ${keys}`, async (keys) => { await there('curtains', { sun: 0.4 }); tape(); const { DEEDS } = await import('/src/universe/capital/index.ts'); const o = []; for (const k of keys.split(',')) { const d = DEEDS.find((q) => q.key === k); if (!d) { o.push(`no ${k}`); continue; } Rg().do(k); if (d.ward) Rg().sway(d.ward, d.sway); else Rg().moon(+k.slice(-1) || 0, 1); await run(4); o.push([k, d.ward && Rg().grip(d.ward), state().ch, goal()?.step]); } return { o, LOG, hud: hud() }; }, keys); await look('deeds'); },
});
