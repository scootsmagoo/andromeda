// Plays caves and nests: in by the mouth, along the main way to the end on foot and by jet, a round with every sort of creature, the hoard, and out again.
//   SHOTS=dir BASE=http://localhost:5173/ node tools/shot.mjs tools/caves.mjs [walk|fight|themes|nest|all] [nth] [tier]
import { play } from './lib/play.mjs';
export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), what = args[0] ?? 'all', nth = +(args[1] ?? 0), tier = +(args[2] ?? 0), on = (k) => what === 'all' || what === k;
  await page.evaluate(() => {
    /** To the nearest cave of a sort, as far as its mouth. */
    window.toCave = async (o) => { const r = await site('cave', { back: 40, ...o }); if (typeof r === 'string') return r; await until(() => !P.work, 60); const m = P.mouth; stand(await at(m.outside.x, 0, m.outside.z + 2), new V(0, 0, 1)); face(await at(m.inside.x, m.inside.y + 1.4, m.inside.z)); await run(0.6); return { ...r, theme: P.theme, mouth: m.kind }; };
    window.goIn = async () => { const i = P.mouth.inside; const p = await at(i.x, i.y, i.z); G.input.fake('KeyW', true); for (let t = 0; t < 14 && !G.field.inside && G.walker.pos.distanceTo(p) > 0.3; t += 0.1) { face(p); G.walker.pitch = 0; await run(0.1); } G.input.fake('KeyW', false); await run(0.04); if (!G.field.inside) await tap('KeyE'); await run(0.6); window.R = G.field.inside; return !!R; };
    /** Nobody is hurt, but it is written down. */
    window.safe = () => { window.took = 0; R.brood.host.hurt = (_w, d) => { took += d; }; };
    /** From joint to joint of the way in, holding W, and Space where it goes up. True if they got there. */
    window.follow = async (path, each) => {
      const N = R.dug.cave.nodes; for (const k of path) {
        const q = N[k].pos, p = new V(q[0], q[1], q[2]); let t = 0, was = 1e9, still = 0;
        while (t < 14 && G.field.inside) { const W = G.walker.pos, d = Math.hypot(W.x - p.x, W.z - p.z), up = p.y - W.y; if (d < 0.9 && Math.abs(up) < 1.4) break; face(p.clone().setY(W.y + 1.66)); G.input.fake('KeyW', d > 0.5); G.input.fake('Space', up > 0.9 || still > 0.6); await run(0.1); t += 0.1; still = Math.abs(was - d) < 0.03 && Math.abs(up) < 1 ? still + 0.1 : 0; was = d; each?.(); }
        G.input.fake('KeyW', false); G.input.fake('Space', false); if (!G.field.inside) return `left at ${k}`; if (t >= 14) return `stuck at node ${k}: ${F(G.walker.pos.distanceTo(p))} m short, ${F(p.y - G.walker.pos.y)} up`;
      } return true;
    };
  });
  if (on('walk')) {
    const s = await go('find', ([nth, tier]) => toCave({ nth, tier: tier || undefined }), [nth, tier]); await look('cave-mouth');
    ok('walked in', await go('in', () => goIn())); await look('cave-in');
    ok('the lamp came on by itself', await go('lamp', () => G.world.lamp.intensity > 1));
    ok('walked to the end', (await go('along', async () => { safe(); await arm('carbine'); R.brood.all.length = 0; return await follow(R.dug.cave.path.slice(1)); })) === true); await look('cave-end');
    await go('hoard', async () => { const h = R.dug.dress.spots.find((s) => s.kind === 'hoard'); await walk(h.pos.clone().addScaledVector(h.face, 1.3), 1, 8); face(h.pos); await run(0.3); const a = G.field.act?.label; await keep('KeyE', 1.4); await run(1); return [a, R.has?.length, toasts()]; }); await look('cave-hoard');
    ok('the hoard stays opened', await page.evaluate(() => { const h = R.dug.dress.spots.find((s) => s.kind === 'hoard'); return G.field.has(S, h.id); }));
    ok('mined something', await go('mine', async () => {
      const q = R.mining.all[0]; if (!q) return true; const l = q.lode, up = l.up, f = l.slot.pos.clone().addScaledVector(up, 1.6), y = R.dug.cave.rock.floor(f.x, f.y + 1, f.z, 9); G.armed.drawn && G.armed.draw(false, G.walker);
      window.before0 = JSON.stringify(G.pack.all); G.walker.pos.set(f.x, (y ?? f.y) + 0.05, f.z); await until(() => l.form, 20); await run(0.5); const n = l.left; window.seamAt = l;
      G.input.fake('Mouse0', true); for (let i = 0; i < 40 && !l.done; i++) { const k = l.hp.findIndex((h, k) => !(l.gone & (1 << k))); if (k >= 0) face(l.mid(k, new V())); await run(0.1); if (i === 14) await see(); } G.input.fake('Mouse0', false); await run(1.5);
      return l.left < n && JSON.stringify(G.pack.all) !== before0; })); await look('cave-mine');
    ok('walked all the way out', String(await go('back', async () => { const p = R.dug.cave.path.slice().reverse(); G.walker.pos.set(...R.dug.cave.nodes[p[0]].pos); const r = await follow([...p.slice(1)]); if (G.field.inside) { const d = R.deck.door.pos; await walk(d.clone().setZ(d.z + 1), 0.3, 6); } await run(0.5); return G.field.inside ? r : 'left'; })).startsWith('left')); await look('cave-out');
    ok('came out where the mouth is', await go('outside', async () => { const m = P.mouth.outside; return G.walker.pos.distanceTo(await at(m.x, m.y, m.z)) < 6 && !!G.walker.on.body; }));
    ok('and in again', await go('again', async () => { const m = P.mouth; stand(await at(m.outside.x, 0, m.outside.z + 2), new V(0, 0, 1)); await run(0.4); const r = await goIn(); const h = R?.things.find((t) => t.spot.kind === 'hoard'); G.field.leave(); await run(0.3); return r && h.done; }));
  }
  if (on('fight')) {
    await go('find', ([nth]) => toCave({ nth, tier: 3 }), [nth]); await go('in', () => goIn());
    await go('ready', async () => {
      safe(); const N = R.dug.cave.nodes, h = R.dug.cave.plan.halls.find((q) => q.kind === 'end'); R.brood.all.length = 0; window.H = new V(h.x, R.dug.cave.rock.floor(h.x, h.y + 1, h.z, 9), h.z);
      /** One of a sort, some metres off, wide awake, and a weapon to deal with it. */
      window.round = async (kind, gun, far, secs) => { R.brood.all.length = 0; const k = R.dug.cave.path.at(-4), q = N[k].pos, d = new V(q[0] - H.x, 0, q[2] - H.z).normalize(), p = H.clone().addScaledVector(d, far), y = R.dug.cave.rock.floor(p.x, p.y + 1, p.z, 9); p.y = y ?? H.y; G.walker.pos.copy(p); await arm(gun); const x = R.brood.add({ id: `t${kind}`, kind, at: H.clone().setY(H.y + (kind === 'wing' ? 2 : 0)), den: h.id, up: new V(0, 1, 0) }, true); window.X = x; took = 0; const seen = new Set(); let t = 0; window.pic = 0; G.walker.third = false; while (t < 2.2) { face(x.rig.pos); await run(0.1); t += 0.1; seen.add(x.state); if (x.state === 'wind') break; } return { x, seen, t }; };
      window.finishIt = async (secs) => { const x = X, seen = new Set(), c = new V(); let t = 0; while (x.state !== 'dead' && t < secs && G.field.inside) { const soft = x.rig.plan.balls.findIndex((b) => b.soft); await shoot(() => x.rig.ball(Math.max(0, soft), c), 0.3); await run(0.05); t += 0.35; seen.add(x.state); if (G.armed.kit.current && t % 2 < 0.35) await tap('KeyR'); } await run(0.8); return [x.kind, x.state, F(t, 1), `took ${F(took, 0)}`, [...seen].join(' '), 'also ' + (R.brood.all.length - 1)]; };
    });
    for (const [kind, gun, far] of [['skitter', 'scatter', 5], ['hanger', 'carbine', 5], ['spitter', 'longrifle', 9], ['ram', 'breacher', 9], ['wing', 'carbine', 6], ['mother', 'gatling', 11]]) {
      await go(kind, ([k, g, f]) => round(k, g, f).then((r) => [...r.seen].join(' ')), [kind, gun, far]); await look(`fight-${kind}`);
      const r = await go('fought', (s) => finishIt(s), kind === 'mother' ? 90 : 40); ok(`${kind} can be beaten with the ${gun}`, r?.[1] === 'dead'); await look(`dead-${kind}`);
    }
    for (const gun of ['flamer', 'frost', 'shove', 'lift', 'disc', 'rail', 'arc', 'swarm', 'lobber', 'well']) { const r = await go(gun, async (g) => { await round('spitter', g, 6); const x = X, hp = x.hp, seen = new Set(); let t = 0; for (; t < 5 && x.state !== 'dead'; t += 0.25) { await shoot(() => x.rig.pos, 0.2); await run(0.05); seen.add(x.state); } return [F(hp, 0), F(x.hp, 0), x.state, [...seen].join(' '), F(x.chill), F(x.burn)]; }, gun); ok(`${gun} does something`, r && (r[1] < r[0] || /tumble|frozen|stun/.test(r[3]))); }
    ok('falling goes back to the ship', await go('fall', async () => { G.field.c.fall(); await run(4); return [G.mode, !!G.field.inside]; }).then((r) => r?.[1] === false));
  }
  if (on('themes')) for (const type of ['ice', 'molten', 'toxic', 'ocean', 'desert', 'barren', 'terran']) {
    const s = await go(type, (type) => toCave({ type, sun: 0.6 }), type); if (typeof s === 'string' || !s) continue; await look(`mouth-${s.theme}-${s.mouth}`); await go('in', () => goIn());
    await go('hall', async () => { safe(); const hs = R.dug.cave.plan.halls.filter((h) => h.kind !== 'entry').sort((a, b) => b.rx * b.rz * b.high - a.rx * a.rz * a.high), h = hs[0], N = R.dug.cave.nodes.filter((n) => n.hall === h.id && n.to.length).sort((a, b) => Math.hypot(b.pos[0] - h.x, b.pos[2] - h.z) - Math.hypot(a.pos[0] - h.x, a.pos[2] - h.z)), q = N[0].pos; G.walker.pos.set(...q); face(new V(h.x, h.y + h.high * 0.35, h.z)); G.walker.third = G.save.third = false; await run(1.5); return G.world.renderer.info.render.calls; }); await look(`cave-${s.theme}`);
    await go('out', async () => { G.field.leave(); await run(0.3); });
  }
  if (on('nest')) {
    await go('nest', ([nth, tier]) => site('nest', { nth, tier: tier || undefined, back: 40 }), [nth, tier]);
    await go('built', async () => { await until(() => !P.work && P.N, 60); window.took = 0; P.host.hurt = (_w, d) => { took += d; }; G.field.c.pack.add('bomb', 1); const b = P.holes[0].b, o = b.out; stand(await at(b.pos.x + o.x * 7, 0, b.pos.z + o.z * 7), new V(0, 0, 1)); face(await at(b.pos.x, b.pos.y + 1, b.pos.z)); await run(0.5); }); await look('nest');
    ok('a charge closes a burrow', await go('charge', async () => { const b = P.holes[0].b; await walk(await at(b.pos.x, 0, b.pos.z), b.r + 1, 8); await keep('KeyE', 1); await walk(await at(b.pos.x + b.out.x * 14, 0, b.pos.z + b.out.z * 14), 1, 4); face(await at(b.pos.x, b.pos.y + 1, b.pos.z)); await until(() => !P.charges.length, 6); return P.holes[0].hp <= 0; })); await look('nest-charge');
    ok('shooting closes the rest', await go('shoot', async () => { await arm('carbine'); for (const h of P.holes) { const o = h.b.out; if (h.hp > 0) { stand(await at(h.b.pos.x + o.x * 9, 0, h.b.pos.z + o.z * 9), new V(0, 0, 1)); await run(0.2); } for (let k = 0; k < 160 && h.hp > 0; k++) { await shoot(() => P.seat.global(h.mark.mid.x, h.mark.mid.y, h.mark.mid.z, new V()), 0.5); if (k % 8 === 7) await tap('KeyR'); } } return P.left === 0; })); await look('nest-waves');
    if (await page.evaluate(() => S.tier === 3)) { await go('mother', async () => { stand(await at(0, 0, 13), new V(0, 0, 1)); await until(() => P.mum, 12); await run(1.5); const m = P.mum.rig.pos; face(await at(m.x, m.y, m.z)); }); await look('nest-mother'); await go('fight her', async () => { await arm('breacher'); for (let t = 0; t < 120 && P.mum.state !== 'dead'; t += 0.25) await shoot(() => { const p = P.mum.rig.pos; return P.seat.global(p.x, p.y, p.z, new V()); }, 0.25); return P.mum.state; }); }
    ok('the larder opens after', await go('larder', async () => { stand(await at(0, 0, 2.1), new V(0, 0, 1)); face(await at(0, P.N.plan.larder.y + 0.3, 0)); await run(0.4); await keep('KeyE', 1.4); await run(0.5); return P.over && G.field.has(S, 'larder'); })); await look('nest-larder');
  }
  done();
};
