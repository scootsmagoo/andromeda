// The parts of prime-ends.mjs.
export default ({ page, go, look, ok, E }) => { void page; const sun = +(E.SUN ?? 0.5); return {
  /** The gardener, from her first word until he is home, by the keys; feet are put where somebody stands. */
  async gardener() {
    await go('terraces', (sun) => there('terraces', { sun }), sun); await go('ask', async () => { tape(); await put(30, 238, 4, 20, 239, 8); const q = P.cast.widow.pos; await put(q.x + 1.5, 238, q.z + 1, q.x, 239.4, q.z); const o = [await e('Hestia')]; o.push(line(), await pick('Go on'), await pick('Offer')); await tap('Escape'); return [o, P.cast.tell.gone, hud()]; });
    await go('clues', async () => { const { learn } = await import('/src/game/capital/heights/base.ts'); for (const q of ['dame', 'maid', 'porter']) learn(C(), `tell:${q}`); const q = P.cast.widow.pos; await put(q.x + 1.5, 238, q.z + 1, q.x, 239.4, q.z); const o = [await e('Hestia')]; for (const r of ['Go on', 'Go on', 'he is well', 'Go on', 'Go on', 'Say that you will']) o.push(await pick(r)); await tap('Escape'); return [o, hud()]; });
    await go('party', async () => { await there('hotel', { sun: 0.1 }); await clock(20); const w = P.cast.widow; await run(1); const q = w.pos; await put(q.x - 1.5, 262, q.z, q.x, 263, q.z); const o = [P.hour, w.gone, await e('Hestia')]; for (let i = 0; i < 8 && G.talk.isOpen; i++) { o.push(line().slice(0, 150)); await pick('Go on|Stay'); } await run(12); return [o, R.did('heights.gardener'), LOG.slice(-6)]; });
    },
  async home() {
    await go('back at the garden', async (sun) => { await there('terraces', { sun }); tape(); const q = P.cast.widow.pos; await put(q.x + 6, 238, q.z + 5, q.x, 239.4, q.z); await run(4); return [P.cast.tell.gone, P.leg, P.cast.tell.pos.toArray()]; }, sun); await look('g-lift');
    const r = await go('he walks', async () => { const t = await until(() => C().bag('prime-heights', () => ({ k: [] })).k.includes('ambrose:home'), 60); const A = P.cast.tell; await put(A.pos.x - 1, 238, A.pos.z + 3.4, A.pos.x, 239.3, A.pos.z); await run(1); return [t, A.pos.toArray(), A.gone, P.boot.visible, LOG, hud()]; }); ok('home', r && typeof r[0] === 'number'); await look('g-home');
    await go('talk', async () => { const o = [await e('Ambrose'), line()]; for (const q of ['Pier Nine', 'boot', 'something else', 'got out', 'something else', 'letter', 'something else']) o.push(await pick(q)); await tap('Escape'); return o; });
  },
  /** Home because the ward is rid of him, with her never spoken to. */
  /** One look at each ward with the city held a certain way: `wards:free|straight|usurped|his:<ward,ward>`, SUN for the hour. */
  async wards(how, list) {
    for (const w of (list ? list.split(',') : await page.evaluate(() => WARD_IDS))) { await go(`${w}, ${how}`, async ([w, how, sun]) => { await there(w, { sun, wait: 0.1, back: 95 }); tape(); const R = Rg(); R.s.end = how === 'his' ? null : how; if (how === 'free') { const { palaceOf } = await import('/src/game/capital/palace/cast.ts'); if (palaceOf) palaceOf(C()).fate ??= 'guide'; } if (how === 'usurped') { const { regimeOf } = await import('/src/game/capital/regime/office.ts'); regimeOf(C()).laws = ['lights', 'statue', 'yes']; } R.do('x.y'); R.s.at = C().deals.p.clock - 3000; await run(9); return [R.end, LOG.slice(-5), hud().goal]; }, [w, how, sun]); await page.evaluate(() => { document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = 'hidden')); }); await look(`w-${how}-${w}`); if (E.STREET) { await go('down the street', async () => { await put(P.me.x, P.me.y, P.me.z, P.me.x + 60, P.me.y + 11, P.me.z - 9); await run(0.5); }); await look(`s-${how}-${w}`); } await page.evaluate(() => { document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = '')); }); }
  },
  /** The morning of the day, by hand: six wards loose, one moon out of it, everybody ready. */
  async eve(side = 'rising') {
    await go(`the eve, ${side}`, async (side) => { await there('throne', { sun: 0.3, back: 260, side: 0 }); tape(); const { taleOf } = await import('/src/game/capital/rising/save.ts'), { regimeOf } = await import('/src/game/capital/regime/office.ts'), N = (window.N = await import('/src/game/capital/palace/finale.ts')), R = Rg(); R.s.end = null; R.s.side = side; if (side === 'rising') { WARD_IDS.forEach((w, i) => R.sway(w, (i < 6 ? 12 : 70) - R.grip(w), undefined, true)); R.moon(2, 1); const t = taleOf(C()); t.seen = 1; t.ch = 6; t.met = ['odile', 'bram']; t.did = ['chalk', 'air', 'raid', 'van', 'desk', 'train', 'curtain', 'eve']; t.air = [0, 1, 2, 0]; t.train = 'all'; t.first = 'tam'; R.step(6); } else { R.rank(7); const s = regimeOf(C()); s.card = true; s.oath = 1; s.merit = 900; N.beginCoronation(C()); } await run(1); return [R.side, R.step(), R.rank()]; }, side);
  },
  /** On in front of the steps, as somebody who has walked up. */
  async on() { await go('on the Mile', async () => { await put(0, 6, 140, 0, 8, 60); const t = await until(() => N.finaleNow(), 60); await run(4); return [t, N.finaleNow()?.stage, hud(), LOG.slice(-6)]; }); await look('b-march'); },
  /** Beaten by the guard, and up the steps again. */
  async beaten() {
    await go('fight', async () => { await put(0, 1.5, 96, 0, 2.5, 60); await until(() => P.finale.stage === 'line', 20); await run(3); await arm('carbine'); G.armed.kit.shield = 0; G.armed.kit.hull = 60; const q = P.guards.list[12]; await shoot(() => M(q.x, q.y + 1.2, q.z), 1.2); const a = [P.finale.stage, P.finale.fight, hud()]; const t = await until(() => !P.finale || P.finale.stage === 'march', 90); return [a, t, P.finale?.stage, P.me.toArray().map((v) => F(v)), G.armed.kit.hull, G.mode, LOG.slice(-9), hud()]; }); await look('b-carried');
    await go('again', async () => { G.armed.draw?.(false, G.walker); const a = await walk(M(0, 1.5, 84), 2.5, 50); await run(4); const o = [a, P.finale.stage, P.finale.fight, P.finale.down.size, hud()]; await put(0, 1.5, 84, 0, 3, 60); o.push(await e('sergeant')); o.push(line(), opts()); await tap('Escape'); return [o, LOG.slice(-5)]; }); await look('b-again');
  },
  /** Off in the middle of it, by the list of places, and back; `stage` march or top. */
  async away(stage = 'march') {
    if (stage === 'top') await go('up', async () => { P.finale.through('word'); await run(3); await put(0, 1.8, 50, 0, 3, 40); await tap('KeyE'); for (let i = 0; i < 80 && P.finale.stage !== 'top'; i++) { await run(0.5); if (G.talk.isOpen) await say('Say nothing'); } return [P.finale.stage, P.me.toArray().map((v) => F(v))]; });
    await go('away', async () => { await prime('curtains', { sun: 0.3 }); await run(6); return [N.finaleNow()?.stage ?? 'none', N.awaited(), Rg().end, LOG.slice(-8), hud(), G.mode]; }); await look(`a-away-${stage}`);
    await go('back', async () => { await there('throne', { sun: 0.3, back: 200 }); await put(0, 6, 140, 0, 8, 60); const t = await until(() => N.finaleNow(), 60); await run(3); return [t, N.finaleNow()?.stage, P.him.root.visible, LOG.slice(-5), hud()]; }); await look(`a-back-${stage}`);
  },
  /** At his table: the rule put down, and out of the place before anything has been decided. */
  async down() {
    await go('the rule down', async (u) => { const { UP } = await import(u), t = UP.table; await put(t.x + 3, t.y + 0.1, t.z + 4, t.x, t.y + 1, t.z); await run(1); const o = [await e('right hand'), await pick('Put it down')]; await run(2); return [o, P.finale?.stage, Rg().side, hud()]; }, '/src/universe/capital/launch/timetable.ts
src/game/capital/palace/throne.ts
src/game/strange/house/ground.ts
src/universe/capital/heights/forms.ts'); await look('d-face');
    await go('away', async () => { if (G.talk.isOpen) G.talk.close(); await prime('curtains', { sun: 0.3 }); await run(6); return [N.finaleNow()?.stage ?? 'none', N.awaited(), Rg().end, LOG.slice(-6), hud()]; });
    await go('back', async () => { await there('throne', { sun: 0.3, back: 200 }); await put(0, 6, 140, 0, 8, 60); const t = await until(() => N.finaleNow(), 60); await run(3); return [t, N.finaleNow()?.stage, N.finaleNow()?.kind, hud()]; }); await look('d-back');
  },
  /** Notices, a festival, the phone: nobody speaks while it is on. */
  async quiet() {
    await go('nobody speaks', async () => { LOG.length = 0; const c = C(); let seen = []; const H = G.hud, f = H.toasts; c.say('A parcel', 'is waiting'); c.announce('The festival of lamps', 'has begun'); c.shout('A passer-by', 'Nice weather!'); seen.push(f.childElementCount, H.banner.classList.contains('on'), H.bark.classList.contains('on')); await run(120, 1 / 20); return [seen, LOG, P.finale?.stage]; });
  },
  /** With the ship: the line at the top from the cockpit, before and during. */
  async ship() { await go('in the ship', async () => { G.board?.(); await run(2); const o = [G.mode, hud(), N.finaleNow()?.stage]; G.flight.take?.(); await run(14); o.push(G.mode, F(G.flight.pos.length()), N.finaleNow()?.stage ?? 'none', N.awaited(), hud()); return o; }); await look('s-ship'); },
  /** The rest of it, from a party. */
  async party() { await go('ready', async () => { await there('hotel', { sun: 0.1 }); tape(); const { learn } = await import('/src/game/capital/heights/base.ts'); learn(C(), 'widow:ready'); await clock(20); const w = P.cast.widow; const q = w.pos; await put(q.x - 1.5, 262, q.z, q.x, 263, q.z); const o = [P.hour, w.gone, hud().goal, await e('Hestia')]; for (let i = 0; i < 9 && G.talk.isOpen; i++) { o.push(line()); await pick('Go on|Stay'); } await run(12); return [o, Rg().did('heights.gardener'), LOG.slice(-6)]; }); await this.home(); },
  async home2() { await go('free', async () => { await there('terraces', { sun: 0.5 }); Rg().sway('heights', -90); return Rg().grip('heights'); }); await this.home(); await go('her', async () => { const q = P.cast.widow.pos; await put(q.x - 1.6, 238, q.z + 0.6, q.x, 239.4, q.z); const o = [await e('Hestia'), line()]; o.push(await pick('Go on'), await pick('Go on'), opts()); return o; }); },
}; };
