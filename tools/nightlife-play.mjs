// What to do in each room of tools/nightlife.mjs, by keys.
export default {
  ring: async ({ go, look, ok }) => {
    const r = await go('  a bout', async () => {
      const a = cr(), log = [await meet('ref')]; log.push(await pick(/Climb in/)); const W = G.walker; let n = 0, shots = 0, side = 1, hold = '';
      const press = (k) => { if (hold !== k) { if (hold) key(hold, false); if (k) key(k, true); hold = k; } }; const foe = () => R.guests.find((g) => g.id === 'in2push0').post.pos, name = R.guests[0].name; let was = foe().clone(), lastT = 0;
      await until(() => /out of the ring|still in the ring/i.test(banner()), 120, () => {
        n++; const p = W.pos, f = foe(), sub = document.querySelector('.dial span')?.textContent ?? ''; if (!document.querySelector('.dial.on')) { press(''); return; } face(new V(f.x, f.y + 1.2, f.z)); const d = Math.hypot(f.x - p.x, f.z - p.z), e = Math.hypot(p.x, p.z); void was; void lastT;
        if (/shove/.test(sub) && d < 1.7) { press(''); if (n % 8 < 2) key('KeyE', true); else key('KeyE', false); shots++; } else { key('KeyE', false); if (/Coming/.test(sub)) press(side > 0 ? 'KeyD' : 'KeyA'); else if (/shove/.test(sub)) press('KeyW'); else { side = (p.x * (f.z - p.z) - p.z * (f.x - p.x)) > 0 ? -1 : 1; if (e > 2) { face(new V(0, 1, 0)); press('KeyW'); } else press(''); } }
      }); press(''); key('KeyE', false); return { log, name, banner: banner(), shots, a, b: cr(), up: G.save.life.nightlife };
    }); ok('a bout was fought and written down', /ring/i.test(r?.banner)); await look('ring-play');
    const b = await go('  a bet', async () => { await run(3); const a = cr(), log = [await meet('ref'), await pick(/Bet on/), await pick(0), await pick(/^.?50 cr/)]; await run(8); window.B0 = cr(); return { log, a, b: cr() }; }); await look('ring-bout'); void b; const e = await go('  and how it came out', async () => { await until(() => /right|won/.test(toasts().join()), 120); return { t: toasts(), c: cr() }; }); ok('paid or not', e?.t.length > 0);
    await go('  the table', async () => { await run(8); return [await use('table'), talkText()]; }); await look('ring-table');
  },
  casino: async ({ go, look, ok }) => {
    const r = await go('  the pegs, a hundred balls by the sum and two by hand', async () => { const a = cr(), log = [await use('pegs'), await pick(/^.?10 cr/)]; await run(5); log.push(toasts(), await use('pegs'), await pick(/^.?50 cr/)); await run(1.4); return { log, a, b: cr() }; }); await look('casino-pegs'); ok('it took a stake', r?.b !== r?.a);
    const l = await go('  the lantern', async () => { await run(4); const a = cr(), log = []; for (let i = 0; i < 60; i++) { const s = (await use('lantern')); if (/Hold/.test(s)) { log.push(await pick(/^.?50 cr/)); if (!/already/.test(toasts().join())) { await run(1); if (/Let go/.test(prompts())) break; } } if (G.talk.isOpen) await tap('Escape'); await run(1); } await run(1.5); log.push(prompts()); return { a, b: cr(), log }; }); await look('casino-lantern'); void l; await go('  letting go', async () => { await tap('KeyE'); await run(0.3); return { t: toasts(), b: cr() }; });
    await go('  the bones', async () => { const a = cr(), log = [await use('bones'), await pick(/for 50/), talkText(), await pick(/Keep/), talkText()]; return { a, b: cr(), log }; }); await look('casino-bones');
  },
  club: async ({ go, look, ok }) => {
    await go('  asks for a song', async () => { const S = await import('/src/universe/nightlife-beat.ts'), H = await import('/src/core/rng.ts'); window.SONG = { ...S.SONGS[0], seed: H.hash32(NIGHT.seed, 0) }; window.ST = S.steps(SONG); return [await use('floor'), await pick(/Warm/), ST.length]; });
    const r = await go('  dances', async () => { const K = ['KeyW', 'KeyD', 'KeyS', 'KeyA'], t0 = G.time + 0.6 - 0.25; let i = 0, held = ''; const T0 = t0; await until(() => i > ST.length * 0.55, 90, () => { if (held) { key(held, false); held = ''; } const b = (G.time - T0) * SONG.bpm / 30; if (i < ST.length && b >= ST[i].at - 0.05) { held = K[ST[i].way]; if (i % 9 !== 8) key(held, true); i++; } }); return { i, dial: document.querySelector('.dial')?.textContent, busy: R.busy, keys: prompts(), I: (window.I = i) }; }); await look('club-dance'); void r;
    const e = await go('  to the end', async () => { const K = ['KeyW', 'KeyD', 'KeyS', 'KeyA'], T0 = G.time; void T0; await until(() => !R.busy, 90); return banner(); }); ok('a mark out of a hundred', /in a hundred/.test(e));
  },
};
