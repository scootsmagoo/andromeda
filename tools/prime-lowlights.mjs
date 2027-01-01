// The Low Lights of Venar Prime, played. SHOTS=shots node tools/shot.mjs tools/prime-lowlights.mjs look:velvet:-0.4:0,6,85:0,14,0 ...
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base);
  const bare = () => page.evaluate(() => { document.querySelectorAll('[class^=hud],.minimap,canvas.map').forEach((e) => (e.style.visibility = 'hidden')); G.save.third = G.walker.third = false; });
  // Used by the parts below: everything they do to the game, they do with keys. Feet are put down in front of people, so as not to walk round tables for an hour.
  await page.evaluate(() => {
    Object.assign(window, {
      L: () => R.did && G.field.c.bag('prime-lowlights', () => ({})), cash: () => G.field.c.deals.p.credits, line: () => (G.talk.isOpen ? `${G.talk.view.name}: ${G.talk.view.line}` : ''), opts: () => (G.talk.isOpen ? G.talk.view.options.map((o) => o.label + (o.off ? ` (${o.off})` : '')) : []),
      into: async (id, door, sun = -0.4) => { if (G.field.inside) await out(); if (window.S?.plot?.def.id !== id || !G.walker) await prime(id, { sun }); const D = P.spec.doors.find((d) => d.room === door), q = await at(D.x + Math.sin(D.a) * 2, 0, D.z + Math.cos(D.a) * 2), m = await at(D.x, 0, D.z); stand(q, level(m.clone().sub(q), q)); face(m); await run(0.5); await tap('KeyE'); await until(() => G.field.inside?.deck?.ready, 30); await run(1); return G.field.inside?.of.name ?? 'did not go in'; },
      out: async () => { if (G.talk.isOpen) await tap('Escape'); const d = G.field.inside.deck.door.pos; stand2(d.x, d.y, d.z - 1, d.x, d.z); await run(0.4); await tap('KeyE'); await until(() => !G.field.inside, 10); await run(0.5); return !G.field.inside; },
      stand2: (x, y, z, tx, tz) => { const W = G.walker; W.pos.set(x, y, z); W.vel.set(0, 0, 0); W.turnTo(new V(tx - x, 0, tz - z).normalize(), 0); },
      who: (id) => G.field.inside.guests.find((g) => g.id === `in2${id}` || g.name === id),
      meet: async (id, off = 1.15) => { if (G.talk.isOpen) await tap('Escape'); const g = who(id); if (!g) return `nobody called ${id}`; const p = g.post.pos, f = g.post.face, x = p.x + f.x * off, z = p.z + f.z * off; stand2(x, Math.max(0, p.y - 0.3), z, p.x, p.z); await run(0.35); stand2(x, Math.max(0, p.y - 0.3), z, p.x, p.z); await run(0.1); window.saw = prompts(); await tap('KeyE'); await run(0.2); return line() || `said nothing. ${window.saw}`; },
      say: async (...t) => { for (const q of t) { const i = opts().findIndex((o) => o.startsWith(q)); if (i < 0) return `no “${q}” in ${JSON.stringify(opts())}`; await tap(`Digit${i + 1}`); await run(0.25); } return line(); },
    });
  });
  const parts = {
    /** Stands by somebody in a room and says things: talk:who:one/two/three. */
    talk: async (id, say = '') => { await go(`talk ${id}`, async ([id, q]) => { const a = await meet(id), o = opts(), b = q.length ? await say(...q) : ''; return { a, o, b, then: opts(), cash: cash() }; }, [id, say ? say.split('/') : []]); },
    /** Every room by its door, and out again. */
    doors: async () => { for (const [p, d] of [['velvet', 'velvet'], ['underhat', 'hat'], ['lateshift', 'light'], ['hourglass', 'hour'], ['alley', 'pawn'], ['alley', 'mask'], ['alley', 'cards']]) { const r = await go(`${p}/${d}`, async ([p, d]) => { const n = await into(p, d); await run(3, 1 / 20); const g = G.field.inside?.guests.map((q) => q.name); return { n, g, out: await out(), at: F(G.walker.pos.distanceTo(await at(0, 0, 0))) }; }, [p, d]); ok(`in and out of ${d}`, r?.out === true); } },
    /** Courier: the glove, the man with the moustache, the door with the draught. */
    courier: async () => {
      const r = await go('the glove', async () => { await into('lateshift', 'light'); const a = await meet('crown'), b = await say('Is there something to carry?', 'Take the glove'); const g = L().glove, o = await out(); await run(6); const { TAIL } = await import('/src/game/capital/lowlights/tail.ts'); window.TAIL = TAIL; return { a, b, g, o, tail: { ...TAIL }, toasts: toasts() }; }); ok('carrying it, and followed', r?.g === 1 && r.tail.on && r.tail.far < 40); await look('courier-street');
      const k = await go('followed at the desk', async () => { const n = await into('hourglass', 'hour'); window.TAIL.far = 9; return { n, far: F(TAIL.far), a: await meet('clerk'), b: await say('I am looking for the room') }; }); ok('not while he is there', /lose him/.test(k?.b ?? '')); 
      const q = await go('lose him, and knock', async () => { const was = R.grip('lowlights'), c0 = cash(); await out(); const W = G.walker, p = W.pos.clone(), d = W.look.clone(); G.input.fake('KeyW', true); G.input.fake('ShiftLeft', true); for (let i = 0; i < 90 && TAIL.far < 34; i++) await run(0.5); G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); const far = F(TAIL.far); await into('hourglass', 'hour'); const a = await meet('clerk'), b = await say('I am looking for the room'); if (G.talk.isOpen) await tap('Escape'); const sp = G.field.inside.spots.find((s) => s.key === 'd4'); stand2(sp.pos.x * 0.6, 0, sp.pos.z, sp.pos.x, sp.pos.z); await run(0.4); const pr = prompts(); await tap('KeyE'); await run(0.3); const o = opts(), n = await say('“It is cold on one side'), m = await say('Take the orders'); return { far, b, pr, o, n, m, was, now: R.grip('lowlights'), paid: cash() - c0, did: R.did('lowlights.courier') }; }); ok('the deed is done', q?.did === 1 && q.now < q.was && q.paid > 0);
    },
    /** Conducting, by W, A, S and D on the beat. */
    anthem: async () => { const r = await go('the stick', async () => { const was = R.grip('lowlights'); await into('underhat', 'hat'); const a = await meet('prof'); await say('Give me the stick'); return { a, was }; }); await run4(8); await bare(); await look('anthem');
      const q = await go('beating time', async () => { let t = 0, on = null; while (G.field.inside.busy && t < 120) { await run(1 / 30); t += 1 / 30; const g = G.field.inside.deck.group.userData.stick(); if (on) { G.input.fake(on, false); on = null; } if (!g) { continue; } const c = g.cues[g.i]; if (c?.key && Math.abs(g.beat - c.at) < 0.12) { on = c.key; G.input.fake(on, true); } } return { t: F(t), now: R.grip('lowlights'), did: R.did('lowlights.anthem'), cash: cash() }; }); ok('the whole street has it', q?.did === 1 && q.now < r.was); },
    /** The man at the corner table: three looks at him, and a choice. */
    moustache: async (how = 'Your secret') => { const r = await go('the corner table', async (how) => { const was = R.grip('lowlights'); await into('velvet', 'velvet'); const o = [await meet('bar', 1.9), opts()], t = [await meet('door'), opts()], a = [await meet('stache'), opts()]; return { was, o, t, a, how }; }, how); ok('he is there', !!r?.a); },
  };
  const run4 = (s) => page.evaluate((s) => run(s), s);
  Object.assign(parts, {
    /** A picture: look:plot:sun:x,z:x,y,z[:name] from a pair of feet, or from x,y,z of the air when three numbers are given. */
    look: async (id, sun, from, to, name) => {
      const f = from.split(',').map(Number), t = to.split(',').map(Number);
      const r = await go(name ?? id, async ([id, sun, f, t]) => { if (window.S?.plot?.def.id !== id || window.lowSun !== sun || !G.walker) { const q = await prime(id, { sun }); window.lowSun = sun; window.lowQ = q; } const q = await at(...t);
        if (f.length === 2) { const p = await at(f[0], 0, f[1]); stand(p, level(q.clone().sub(p), p)); face(q); await run(1.5); }
        else { const p = await at(...f), W = G.walker, d = level(q.clone().sub(p), p); stand(p, d); W.pos.copy(p); face(q); W.vel.set(0, 0, 0); window.lowPin = p; }
        return lowQ; }, [id, +sun, f, t]); ok('on foot', r?.mode === 'foot'); await bare(); if (f.length === 3) await page.evaluate(() => { const W = G.walker, step = W.update; W.update = function (...a) { const r = step.apply(this, a); this.pos.copy(lowPin); this.vel.set(0, 0, 0); return r; }; }); await look(name ?? id); if (f.length === 3) await page.evaluate(() => { delete G.walker.update; });
    },
    /** Into a room by its own door, with the E key, and a picture `wait` seconds later: room:plot:door:wait[:x,y,z:x,y,z]. */
    room: async (id, door, wait, from, to, name) => {
      const r = await go(`${id}/${door}`, async ([id, door, wait, f, t]) => { if (!G.room && !G.field.inside) { if (window.S?.plot?.def.id !== id || !G.walker) await prime(id, { sun: -0.4 }); const D = P.spec.doors.find((d) => d.room === door), q = await at(D.x + Math.sin(D.a) * 2, 0, D.z + Math.cos(D.a) * 2), m = await at(D.x, 0, D.z); stand(q, level(m.clone().sub(q), q)); face(m); await run(0.5); window.lowPrompt = prompts(); await tap('KeyE'); await until(() => G.field.inside?.deck?.ready, 30); await run(0.5); }
        const R = G.field.inside; if (!R) return { prompt: window.lowPrompt, room: null }; await run(+wait, 1 / 20); if (f) { const W = G.walker; W.pos.set(...f); W.vel.set(0, 0, 0); const d = new V(t[0] - f[0], 0, t[2] - f[2]).normalize(); W.turnTo(d, Math.atan2(t[1] - f[1] - 1.66, Math.hypot(t[0] - f[0], t[2] - f[2]))); } return { prompt: window.lowPrompt, room: R.of.name, guests: R.guests.length, toasts: toasts() }; }, [id, door, wait, from && from.split(',').map(Number), to && to.split(',').map(Number)]); ok('inside', !!r?.room); await bare(); await look(name ?? `${door}-room`);
    },
  });
  for (const a of args) { const [k, ...q] = a.split(':'); await parts[k](...q); }
  done();
};
