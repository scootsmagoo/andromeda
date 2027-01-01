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
};
