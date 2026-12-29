// Plays the places under the sea to the end with real keys: W and the mouse to swim, E held where it has to be, Mouse0 to shoot.
//   shot.sh <port> tools/sunken.mjs <what> [json]    what: reef | sunken | deep | hunt | kept | flooded | old.   json: { tier, type, deep: [lo, hi], sun, nth, lamp }
// Swimming to the place is skipped, and so is anything a lock would ask. Everything after that is done by hand. Pictures: sea-<what>-*.png
import { play } from './lib/play.mjs'; import { wet } from './lib/sea.mjs'; import { sunk } from './lib/deepsite.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base); await wet(page); await sunk(page); const what = args[0] ?? 'reef', o = JSON.parse(args[1] ?? '{}'), dome = ['kept', 'flooded', 'old'].includes(what), kind = dome ? 'dome' : what === 'hunt' ? 'deep' : what, pic = (n) => look(`sea-${what}-${n}`);
  if (what === 'hunt') o.tier = 3;
  for (let n = 0; n < 16; n++) { const r = await page.evaluate(async ([k, o, n]) => { const q = await place(k, { ...o, nth: n }); return [q, window.P?.plan?.mood]; }, [kind, o, (o.nth ?? 0) + n]); if (!dome || r[1] === what) { console.log(JSON.stringify(r[0])); break; } }
  await go('ready', async () => {
    const act = (label) => { const a = g.field.act; return a && (!label || a.label.startsWith(label)) ? a : null; };
    /** Swims at an act until E would do it, then does it. */
    window.use = async (label, at, o = {}) => {
      const find = () => (g.field.inside ? g.field.inside.acts(g.walker.pos) : P.acts()).filter((a) => a.label.startsWith(label)).sort((a, b) => a.pos.distanceTo(g.walker.pos) - b.pos.distanceTo(g.walker.pos))[0]; let t = 0; const max = o.max ?? 40;
      const aim = () => { const a = find(), p = at ? at() : a ? ST.local(a.pos, new V()).toArray() : null; if (p) aimAt(p[0], p[1] + (o.up ?? 0.4), p[2]); return p; }; if (o.via) for (const v of o.via) await swimTo(...v, o.near ?? 1.4, 40, o.rush);
      g.input.fake('KeyW', true); while (!act(label) && t < max) { aim(); await run(0.1); t += 0.1; } g.input.fake('KeyW', false); const a = act(label); if (!a) return `never could: ${label}, at ${here()}, wants ${find() ? ST.local(find().pos, new V()).toArray().map((q) => F(q, 1)) : 'nothing'}`; if (a.off) return `off: ${a.off}`;
      await keep('KeyE', (a.hold ?? 0) + 0.2, () => o.still && aim()); await run(0.3); return true;
    };
    window.pickWon = () => { const T = P.c.touch; const was = T.pick; T.pick = (q) => { T.pick = was; q.won(); }; };
    window.choose = async (words) => { const b = [...document.querySelectorAll('button, .talk-option, [data-option]')].find((e) => e.textContent.includes(words)); if (!b) return `nobody offers: ${words}`; b.click(); await run(0.3); return true; };
    g.armed.kit.shield = 200;
  });
  const E = (n, fn, a) => go(n, fn, a).then((r) => { ok(n, r === true); return r; });
  if (o.lamp) await go('lamp', () => tap('KeyH'));

  if (what === 'reef') {
    await go('over', () => { const w = P.plan.ways[0] ?? { x: 0, y: 2, z: 0 }; return window.go(w.x + 14, w.y + 7, w.z + 10, [w.x, w.y, w.z]); }); await pic('over');
    await go('fast', async () => { const s = P.shells.findIndex((s) => !s.had), c = P.shells[s].c; await window.go(c.x + 5, c.y + 1, c.z + 4, [c.x, c.y, c.z]); await swimTo(c.x, c.y + 0.6, c.z, 1.6, 8, true); await run(0.5); return ['shut in its face', P.shells[s].want < 0.5]; }); await pic('shut');
    await E('pearl', async () => { const i = P.shells.findIndex((s) => !s.had), s = P.shells[i], n = P.c.pack.count('pearl'); await until(() => s.open > 0.9, 25); for (let k = 0; k < 60 && !(g.field.act?.label === 'Take the pearl' && !g.field.act.off); k++) { aimAt(s.c.x, s.c.y + 0.4, s.c.z); await keep('KeyW', 0.12); await run(0.45); } await keep('KeyE', 1.1); await run(0.2); return P.c.pack.count('pearl') > n || [s.open, s.nerve, here(), [s.c.x, s.c.y, s.c.z]]; }); await pic('pearl');
    await E('eggs', () => { const e = P.eggs[0]; if (!e) return true; return window.go(e.at.x + 5, e.at.y + 3, e.at.z + 3, e.at.toArray()).then(() => use('Take the eggs')); });
    await E('through an arch', async () => { const w = P.plan.ways[0]; if (!w) return true; await window.go(w.x + 9, w.y + 1, w.z + 7, [w.x, w.y, w.z]); return swimTo(w.x, w.y, w.z, 1.6, 20); }); await pic('arch');
    await E('hoard', async () => { const d = P.plan.den, m = d.mouth; g.armed.kit.hull = 100; await window.go(m.x + d.out.x * 9, m.y, m.z + d.out.z * 9, [m.x, m.y, m.z]); await arm('longrifle'); let t = 0; while (P.eel && P.eel.mood !== 'gone' && t < 90) { await keep('Mouse0', 0.2, () => { const n = P.eel.nose; aimAt(n.x, n.y, n.z); }); await run(0.2); t += 0.4; g.armed.kit.hull = Math.max(60, g.armed.kit.hull); } if (P.eel?.mood !== 'gone') return ['eel stays', P.eel.mood]; g.armed.draw(false, g.walker); return use('Take what', null, { via: [[m.x, m.y, m.z]] }); }); await pic('den');
    await E('cleaned', async () => { const q = P.plan.cleaner; g.armed.kit.hull = 60; await window.go(q.x + 1.8, q.y + q.r * 1.7 - 0.6, q.z + 1, [q.x, q.y + q.r, q.z]); await run(9); return g.armed.kit.hull > 85 || g.armed.kit.hull; }); await pic('cleaner');
    await E('chest', async () => { const q = P.plan.box; pickWon(); await window.go(q.x + 3, q.y + 1, q.z + 3, [q.x, q.y, q.z]); const a = P.acts().find((a) => /chest/i.test(a.label)); return a ? use(a.label) : 'no chest'; });
  }
  if (what === 'sunken') {
    await go('sh', () => { window.SH = (s, x, y, z) => { const f = P.plan.frame(s), t = f.t; return [f.x + t[0] * x + t[3] * y + t[6] * z, f.y + t[1] * x + t[4] * y + t[7] * z, f.z + t[2] * x + t[5] * y + t[8] * z]; }; const p = SH(true, 24, 14, 6); return window.go(...p, SH(true, 0, 4, 0)); }); await pic('over');
    await E('talk', async () => { if (!P.foe) return true; const f = P.foe.at; await window.go(f.x + 9, f.y - 1, f.z + 9, f.toArray()); await until(() => P.foe.hailed, 5); const r = await use('Talk to', () => P.foe.at.toArray()); if (r !== true) return r; await run(0.5); const q = await choose('One crate for you'); await run(0.4); await choose('Safe home'); return q; });
    const near = (i) => page.evaluate((i) => { const q = P.crates[i], p = P.plan.cargo[i].path; return p.slice().reverse().map((v) => [v.x, v.y, v.z]); }, i), n = await page.evaluate(() => P.crates.length);
    for (let i = 0; i < n; i++) { const via = await near(i); await E(`crate ${i}`, async ([i, via]) => { const q = P.crates[i]; if (q.state !== 'down') return true; await window.go(...via[0].map((v, k) => (k === 1 ? v + 1 : v)), via[1] ?? [0, 0, 0]); await swimTo(...via.at(-1), 2, 30); const r = await use('Fix a lift bag', () => [q.group.position.x, q.group.position.y + 0.4, q.group.position.z]); if (r !== true) return r; return q.state === 'rising' || q.state; }, [i, via]); if (!i) { await go('fills', () => run(3)); await pic('bag'); } }
    await E('engine door', async () => { const s = P.plan.spot.engine, f = P.plan.stern; const a = SH(true, 0, 0, 1).map((v, i) => v - SH(true, 0, 0, 0)[i]); await window.go(s.x - a[0] * 2.4, s.y, s.z - a[2] * 2.4, [s.x, s.y + 1, s.z]); let r = await use('Cut the door'); if (r !== true) { await window.go(s.x + a[0] * 2.4, s.y, s.z + a[2] * 2.4, [s.x, s.y + 1, s.z]); r = await use('Cut the door'); } return r; }); await pic('cut');
    await E('parts', () => use('Take the good parts', null, { via: [Object.values(P.plan.spot.engine)] }));
    await E('strong door', async () => { const s = P.plan.spot.strong, z = SH(true, 0, 0, 1).map((v, i) => v - SH(true, 0, 0, 0)[i]), x = SH(true, 1, 0, 0).map((v, i) => v - SH(true, 0, 0, 0)[i]); let r; for (const d of [z, x, z.map((v) => -v), x.map((v) => -v)]) { const p = [s.x + d[0] * 1.5, s.y + 0.1, s.z + d[2] * 1.5]; if (!P.B.fits(...p, 0.3)) continue; await window.go(...p, [s.x, s.y + 1, s.z]); r = await use('Cut the strong', null, { max: 6 }); if (r === true) return r; } return r ?? 'no way to stand by it'; });
    await E('safe', async () => { pickWon(); const r = await use('Work the lock', null, { via: [[P.plan.spot.strong.x, P.plan.spot.strong.y + 1, P.plan.spot.strong.z]], near: 0.9 }); return r === true ? P.has('safe') : r; }); await pic('strong');
    await E('log', async () => { const s = P.plan.spot.log; const via = [s.x, s.y + 1, s.z]; await window.go(s.x, s.y, s.z, [s.x + 1, s.y + 1, s.z]); const r = await use('Read the log'); return r; }); await pic('bridge');
    await E('all up', async () => { const t = await until(() => P.crates.every((q) => q.state === 'top' || q.state === 'gone'), 160); return typeof t === 'number' ? true : P.crates.map((q) => [q.state, q.leg]); });
    await E('haul', async () => { for (let k = 0, q; k < 12 && (q = P.crates.find((c) => c.state === 'top')); k++) { const p = q.group.position; await window.go(p.x + 6, P.top - 3, p.z + 3, p.toArray()); const r = await use('Haul it in', () => [p.x, p.y + 0.3, p.z]); if (r !== true) return r; } return P.crates.every((q) => q.state === 'gone'); }); await pic('top');
    await E('come back', async () => { const b = [...P.B.lumps].filter((l) => l.off).length, h = P.site; await window.go(1400, -h.h - 3, 0, [0, 0, 0]); await until(() => !g.field.places.has(h.id), 20); const gone = !g.field.places.has(h.id); await window.go(30, -h.h - 3, 0, [0, 0, 0]); await until(() => g.field.places.get(h.id)?.ready, 60); window.P = g.field.places.get(h.id); await run(1); return (gone && P.crates.every((q) => q.state === 'gone') && P.has('cut0') && [...P.B.lumps].filter((l) => l.off).length >= b) || [gone, P.crates.map((q) => q.state)]; });
  }
  if (what === 'deep' || what === 'hunt') {
    await go('rim', () => window.go(38, P.plan.rim + 5, 8, [0, P.plan.rim - 16, 0])); await pic('rim');
    await go('sink', async () => { const f = P.plan.floor, r = P.plan.rim; await window.go(4, r - 2, 6, [0, f, 0]); return swimTo(4, f + (r - f) * 0.6, 6, 2, 40); }); await pic('down');
    if (what === 'deep') {
      await E('it wakes', async () => { const t = await until(() => P.beast.awake, 10); return typeof t === 'number' || P.beast.mood; }); await go('look', async () => { const p = P.plan; await window.go(3, p.floor + 14, 3, [0, p.floor, 0]); P.beast.cross = 0; const t = await until(() => P.beast.mood === 'look' && P.beast.clock > 5.5, 90, () => { const n = P.beast.nose; aimAt(n.x, n.y, n.z); }); return [t, P.beast.mood, F(P.gap(P.beast.nose))]; }); await pic('eye');
      await E('stone', async () => { const s = P.plan.stone; await window.go(s.x + 3.6, s.y + 1.2, s.z + 3, [s.x, s.y + 3, s.z]); const r = await use('Read the stone', () => [s.x, s.y + 2.4, s.z]); return r; }); await pic('stone');
      await E('crystal', async () => { const n = P.nodes.find((q) => q.key.startsWith('node')); const l = Math.hypot(n.at.x, n.at.z); await window.go(n.at.x * (1 - 5 / l), n.at.y + 1.5, n.at.z * (1 - 5 / l), [n.at.x, n.at.y, n.at.z]); const r = await use('Break off', () => [n.at.x, n.at.y + 0.3, n.at.z]); return r; });
      await E('seen', async () => { const t = await until(() => P.has('seen'), 40); return typeof t === 'number' || [t, P.beast.mood]; });
      await E('nook', async () => { const k = P.nodes.find((q) => q.key.startsWith('nook')), n = P.plan.nooks[+k.key.slice(4)]; await window.go(n.mouth.x * 0.75, n.mouth.y - 1, n.mouth.z * 0.75, [n.back.x, n.back.y, n.back.z]); return use('Break off', () => [k.at.x, k.at.y + 0.5, k.at.z], { via: [[n.mouth.x, n.mouth.y, n.mouth.z]], near: 1.2 }); }); await pic('nook');
      await E('hoard', async () => { const l = P.plan.lair; await window.go(l.mouth.x * 0.7, l.mouth.y, l.mouth.z * 0.7, [l.back.x, l.back.y, l.back.z]); return use('Take what', () => [P.den.x, P.den.y + 0.5, P.den.z], { via: [[l.mouth.x, l.mouth.y, l.mouth.z]] }); });
      await go('chased', async () => { const l = P.plan.lair, p = P.plan; await swimTo(l.mouth.x * 0.6, p.floor + 9, l.mouth.z * 0.6, 2, 15); const t = await until(() => P.beast.mood === 'tell' && P.beast.clock > 1.4, 45, () => { const n = P.beast.nose; aimAt(n.x, n.y, n.z); }); return [t, P.beast.mood, F(P.beast.cross)]; }); await pic('tell');
      await E('out by the crack', async () => { const q = P.plan.gate; await window.go(q.in.x * 0.9, q.in.y - 1, q.in.z * 0.9, [q.out.x, q.out.y, q.out.z]); return swimTo(q.out.x, q.out.y, q.out.z, 2.5, 40); });
    } else {
      await go('meet', async () => { const p = P.plan, b = P.beast; await window.go(5, p.floor + 18, 20, [0, p.floor + 3, 0]); b.nerve = 1; await until(() => b.mood === 'tell' && b.clock > 1, 60, () => aimAt(b.nose.x, b.nose.y, b.nose.z)); aimAt(b.nose.x, b.nose.y, b.nose.z); return b.mood; }); await pic('tell');
      await go('fight', async () => {
        const p = P.plan, b = P.beast; await window.go(5, p.floor + 18, 20, [0, p.floor + 3, 0]); await arm('rail'); g.armed.kit.hull = 100; g.armed.kit.shield = 200; let t = 0, worst = 1e9, bites = 0, hp = b.hp, tells = 0, was = '', hull = 100;
        while (b.mood !== 'leave' && b.mood !== 'gone' && t < 240) { const n = b.nose, s = b.mood; if (s === 'tell' && was !== s) tells++; was = s; const dodge = (s === 'tell' && b.clock > 1.4) || s === 'lunge'; g.input.fake('KeyD', dodge); g.input.fake('KeyW', dodge); g.input.fake('ShiftLeft', dodge); if (!dodge) await keep('Mouse0', 0.12, () => aimAt(n.x, n.y, n.z)); else await run(0.12); t += 0.16; if (g.armed.kit.shield < worst - 5) { if (worst < 1e8) bites++; worst = g.armed.kit.shield; } hull = Math.min(hull, g.armed.kit.hull); if (g.armed.kit.hull < 30) g.armed.kit.hull = 60; }
        for (const k of ['KeyD', 'KeyW', 'ShiftLeft']) g.input.fake(k, false); return { t: F(t), mood: b.mood, hp: F(b.hp), from: hp, bites, tells, hull: F(hull), at: here() };
      }); await go('going', async () => { await run(2); const n = P.beast.nose; aimAt(n.x, n.y, n.z); }); await pic('leaves');
      await E('gone', async () => { await until(() => P.beast.mood === 'gone', 40); return P.has('levi') && P.beast.mood === 'gone'; }); await E('hoard', async () => { const l = P.plan.lair; await window.go(l.mouth.x * 0.7, l.mouth.y, l.mouth.z * 0.7, [l.back.x, l.back.y, l.back.z]); return use('Take what', () => [P.den.x, P.den.y + 0.5, P.den.z], { via: [[l.mouth.x, l.mouth.y, l.mouth.z]] }); }); await pic('lair');
    }
  }
  if (what === 'kept' || what === 'flooded') {
    await go('from afar', () => window.go(26, P.lift + 4, 20, [0, P.lift, 0])); await pic('over');
    const enter = () => go('up through the floor', async () => { const q = P.plan.pool; await window.go(q.x + 5, P.lift - 6, q.z + 5, [q.x, P.lift - 1, q.z]); const r = await use('Come up inside', () => [q.x, P.lift - 1.5, q.z]); await run(0.6); window.R = g.field.inside; return [r, !!R]; });
    await enter(); await pic('pool');
    await go('feet', () => {
      const L = (x, y, z) => { const W = g.walker, e = new V(W.pos.x, W.pos.y + 1.6, W.pos.z), d = new V(x, y, z).sub(e).normalize(); W.fwd.set(d.x, 0, d.z).normalize(); W.pitch = Math.asin(d.y) * 0.6; }; window.stare = L;
      window.trot = async (x, z, near = 0.7, max = 25) => { let t = 0; const W = () => g.walker.pos; g.input.fake('KeyW', true); while (Math.hypot(W().x - x, W().z - z) > near && t < max) { L(x, W().y + 1.5, z); await run(0.1); t += 0.1; } g.input.fake('KeyW', false); await run(0.1); return Math.hypot(W().x - x, W().z - z) <= near + 0.3; };
      /** From wherever one is to a room, by the hall, opening whatever is in the way and shutting it again behind if it was. */
      window.room = async (to, o = {}) => { const p = P.plan, D = window.DOM, at = () => p.rooms.map((q, i) => [Math.hypot(g.walker.pos.x - q.x, g.walker.pos.z - q.z) - q.r, i]).sort((a, b) => a[0] - b[0])[0][1]; const from = at(); if (from === to) return true; const seen = new Map([[from, null]]), q = [from]; while (q.length) { const c = q.shift(); p.links.forEach((l, j) => { const n = l.a === c ? l.b : l.b === c ? l.a : -1; if (n >= 0 && !seen.has(n) && !(o.never ?? []).includes(j)) { seen.set(n, [c, j]); q.push(n); } }); } if (!seen.has(to)) return 'no way there'; const steps = []; for (let c = to; seen.get(c); c = seen.get(c)[0]) steps.unshift([...seen.get(c), c]);
        for (const [a, j, b] of steps) { const l = p.links[j], A = p.rooms[a], B = p.rooms[b], u = Math.atan2(l.dz - A.z, l.dx - A.x); if (a === 1 && Math.hypot(g.walker.pos.x - l.dx, g.walker.pos.z - l.dz) > 2) { let c = Math.atan2(g.walker.pos.z - A.z, g.walker.pos.x - A.x); for (let k = 0; k < 9; k++) { let d = Math.atan2(Math.sin(u - c), Math.cos(u - c)); if (Math.abs(d) < 0.25) break; c += Math.sign(d) * Math.min(0.5, Math.abs(d)); if (!(await trot(A.x + Math.cos(c) * 4.2, A.z + Math.sin(c) * 4.2, 0.9))) return ['stuck in the hall', here2()]; } } else if (a === 0) { const h = Math.hypot(l.dx - A.x, l.dz - A.z), n = [(l.dx - A.x) / h, (l.dz - A.z) / h]; await trot(A.x - n[1] * 3.1, A.z + n[0] * 3.1, 0.6); await trot(A.x + n[0] * 3.6 - n[1] * 0.4, A.z + n[1] * 3.6 + n[0] * 0.4); }
          const s = a === 1 ? 1.1 : 1.1, dx = Math.cos(u), dz = Math.sin(u), was = R.flood.open[j]; await trot(l.dx - dx * s, l.dz - dz * s, 0.45); if (l.door && p.mood === 'flooded' && !R.flood.open[j]) { const r = await press('Open the door'); if (r !== true) return r; await run(1); } const h = b === 1 ? B.r - 1.6 : b === 0 ? 3.4 : B.r - 1.4, v = Math.hypot(B.x - l.dx, B.z - l.dz); if (!(await trot(B.x - ((B.x - l.dx) / v) * h, B.z - ((B.z - l.dz) / v) * h, 0.8))) return ['stuck at a door', j, here2()]; void was; } return true; };
      window.here2 = () => [F(g.walker.pos.x, 1), F(g.walker.pos.y, 1), F(g.walker.pos.z, 1)];
      /** Goes up to a thing in this room and does what it says. */
      window.press = async (label, at) => { let t = 0; if (at) { const q = P.plan.rooms.find((q) => Math.hypot(at.x - q.x, at.z - q.z) < q.r + 0.1), d = Math.hypot(at.x - q.x, at.z - q.z) || 1; await trot(q.x + ((at.x - q.x) / d) * (d - 1.5), q.z + ((at.z - q.z) / d) * (d - 1.5), 0.5, 12); stare(at.x, at.y + 1, at.z); } while (!(g.field.act?.label.startsWith(label)) && t < 2) { await run(0.1); t += 0.1; } const a = g.field.act; if (!a?.label.startsWith(label)) return [`cannot ${label}`, a?.label, here2()]; if (a.off) return `off: ${a.off}`; await keep('KeyE', (a.hold ?? 0) + 0.15); await run(0.3); return true; };
      window.spotOf = (k, n) => P.plan.spots.find((s) => s.k === k && (n === undefined || s.n === n));
    });
    if (what === 'kept') {
      await E('to the hall', () => room(1)); await pic('hall');
      await E('hello', async () => { const q = R.folk[0]; await trot(q.x + 1.3, q.z + 1, 0.8); return press('Talk to'); }); await pic('talk');
      await E('take the job', async () => { const a = await choose('Is there any work'), b = await choose('I will do it'); if (g.talk.isOpen) await choose('I should go'); return a === true && b === true && P.has('took'); });
      const leave = () => E('out by the pool', async () => { if (g.talk.isOpen) await choose('I should go'); const r = await room(0); if (r !== true) return r; const q = P.plan.pool; await trot(q.x, q.z, 0.4, 8); await run(1); return !g.field.inside && g.walker.swimming; }); await leave();
      await E('three jobs', async () => { for (const t of P.tasks) { await window.go(t.at.x + 6, t.at.y + 3, t.at.z + 4, [t.at.x, t.at.y, t.at.z]); const r = await use({ floats: 'Thump', cores: 'Pull', nets: 'Cut' }[P.plan.job], () => [t.at.x, t.at.y + 1.2, t.at.z]); if (r !== true) return r; if (t.i === 0) await run(0.5); } return P.tasks.every((t) => t.done); }); await pic('job');
      await enter(); await E('paid', async () => { const n = P.c.deals.p.credits; let r = await room(1); if (r !== true) return r; const q = R.folk[0]; await trot(q.x + 1.3, q.z + 1, 0.8); r = await press('Talk to'); if (r !== true) return r; r = await choose('That is all three'); return r === true ? P.c.deals.p.credits > n && P.has('paid') : r; }); await leave();
    } else {
      await E('cell', async () => { const s = spotOf('cell'); const r = await room(s.room); return r === true ? press('Take the cell', s) : r; }); await pic('wet');
      await E('plates', async () => { const s = spotOf('plates'); const r = await room(s.room); return r === true ? press('Take the plate', s) : r; });
      await E('power', async () => { const s = spotOf('pump'); const r = await room(s.room); return r === true ? press('Fit the cell', s) : r; }); await pic('power');
      await E('dry', async () => {
        // The way is asked for again after every step, since walking about opens doors.
        for (let k = 0; k < 40 && !P.has('dry'); k++) {
          const w = R.flood.way(); if (!w) return 'no way left'; const n = w[0]; if (n === undefined) break; let r;
          if (n === -1) { const later = w.slice(1); r = await room(spotOf('pump').room, { never: [] }); if (r === true) { const w2 = R.flood.way(); if (w2?.[0] !== -1 && w2?.length && !w2.includes(-1)) continue; r = await press('Start the pump', spotOf('pump')); } void later; }
          else if (n >= 100) { const s = spotOf('leak', n - 100); r = await room(n - 100); if (r === true) r = await press('Bolt a plate', s); }
          else { const l = P.plan.links[n], a = P.plan.rooms[l.a], u = Math.atan2(l.dz - a.z, l.dx - a.x); r = await room(l.a); if (r === true) { if (l.a === 1) { let c = Math.atan2(g.walker.pos.z - a.z, g.walker.pos.x - a.x); for (let q = 0; q < 9; q++) { const d = Math.atan2(Math.sin(u - c), Math.cos(u - c)); if (Math.abs(d) < 0.25) break; c += Math.sign(d) * Math.min(0.5, Math.abs(d)); await trot(a.x + Math.cos(c) * 4.2, a.z + Math.sin(c) * 4.2, 0.9); } } await trot(l.dx - Math.cos(u) * 1.1, l.dz - Math.sin(u) * 1.1, 0.45); r = await press(R.flood.open[n] ? 'Shut the door' : 'Open the door'); } }
          console.log(k, n, JSON.stringify(r)); if (r !== true) return [n, r]; await run(0.5);
        } return P.has('dry') || 'forty goes at it';
      }); await go('drains', () => run(6)); await pic('dry');
      await E('reward', async () => { const s = spotOf('hoard') ?? spotOf('console'); const r = await room(s.room); if (r !== true) return r; await run(5); if (s.k === 'hoard') pickWon(); return press(s.k === 'hoard' ? 'Open the strong' : 'Wake the desk', s); }); await pic('strong');
    }
  }
  if (what === 'old') {
    await go('from afar', () => window.go(16, P.lift + 5, 30, [0, P.lift + 3, 0])); await pic('over');
    await E('wrong first', async () => { const w = P.lock.order.at(-1), s = P.lock.spots[w]; await window.go(s.x * 0.8, P.lift + 1, s.z + 9, [s.x, P.lift + 1, s.z + 5.2]); const r = await use('Touch', () => [s.x, P.lift + 1.4, s.z + 5.2]); return r === true && !P.lock.done; });
    await E('in order', async () => { for (const i of P.lock.way()) { const s = P.lock.spots[i]; await window.go(s.x * 1.25, P.lift + 1.2, s.z + 7.2, [s.x, P.lift + 1.4, s.z + 5.2]); const r = await use('Touch', () => [s.x, P.lift + 1.4, s.z + 5.2]); if (r !== true) return r; } return P.lock.done; }); await go('opens', () => run(4)); await go('see', () => window.go(3, P.lift + 0.5, 21, [0, P.lift + 2, 10])); await pic('open');
    await E('in', async () => { const r = await use('Go in', () => [0, P.lift + 1.6, 9.8]); await run(0.8); return r === true && !!g.field.inside; }); await pic('in'); await E('and out', async () => { await tap('KeyE'); await run(1); return !g.field.inside && g.walker.swimming; });
  }
  await go('perf', () => perf()); done();
};
