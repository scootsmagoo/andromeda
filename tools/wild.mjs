// Wild animals: whether they are solid, and what they are like. `node tools/shot.mjs tools/wild.mjs [part ...]`
//   rams [arche ...]   the rover into every body plan at 5, 15 and 30 m/s: how close it got, what each of them had left
//   bump               a small animal under the wheels, against the same road with nothing on it
//   moods              one herd of every temperament, the player walking up to it by the keys, and who did what to whom
//   moves              every way of attacking: how long the warning is, what it does to somebody standing still, and to somebody who steps aside
//   solid              the player, by the keys, into every body plan; the ship on top of one; a burrower and the rover
//   death              a pack against somebody who does nothing about it; and somebody who shoots back
//   young              coming at gentle ones that have a small one with them, slowly, quickly, and without stopping
//   cost               milliseconds a frame with nobody about, and with sixty angry ones
//   pics [name ...]    pictures: ram, warn, charge, stalk, pin, den, tumble
import { play } from './lib/play.mjs';

export default async (page, shot, base, args) => {
  const { go, look, ok, done } = await play(page, shot, base), [part = 'all', ...more] = args, want = (p) => part === 'all' || part.split(',').includes(p);
  await page.evaluate(async () => {
    const B = await import('/src/render/life-body.ts'), { Rng } = await import('/src/core/rng.ts');
    window.SIZES = { dainty: 1.3, heavy: 1.8, colossus: 3.8, stilt: 2.8, cat: 1.2, biped: 1.3, ostrich: 1.4, sprawler: 1.2, hopper: 0.45, scuttler: 0.5, dome: 1.2 };
    window.life = () => G.near.life; window.R = () => G.field.layers.find((l) => l.id === 'rover');
    /** Out of doors on a green world, by day, with the locals sent home. */
    window.outside = async (o = {}) => { const r = await site('geyser', { type: 'terran', back: 90, sun: 0.5, wait: 0.5, ...o }); r.danger = life().danger; r.kinds = life().species.filter((q) => q.spec?.nature).map((q) => `${q.spec.g.arche} ${F(q.spec.size, 1)} ${q.spec.nature.kind}${q.spec.nature.bold ? '!' : ''}${q.spec.nature.night ? ' night' : ''} x${q.herds.reduce((n, h) => n + h.list.length, 0)}`).join(', '); clear(); G.armed.kit.safe = false; return r; };
    /** Nobody here but us. */
    window.clear = () => { const L = life(); for (const s of L.species) { s.roam = () => {}; if (s.herds) { s.herds = []; s.relist(); } if (s.flocks) s.flocks = []; if (s.list) s.list = []; } };
    window.made ??= new Map();
    /** A herd of our own making at a place, planet axes. */
    window.herd = async (arche, at, o = {}) => {
      const L = life(), Ground = L.species.find((s) => s.herds).constructor, size = o.size ?? SIZES[arche], key = `${arche}${size}${JSON.stringify(o.spec ?? {})}${L.body.def.id}`, r = new Rng(o.seed ?? 7), H = B.heritage(r), like = L.species.find((s) => s.spec?.g && s.spec.dress).spec;
      let s = made.get(key);
      if (!s || !L.species.includes(s)) { s = new Ground(L, { ...like, plan: 'herd', g: B.genome(arche, H, r), seed: o.seed ?? 7, size, group: [o.n ?? 1, o.n ?? 1], often: 1, hours: 'any', habitat: 'any', shy: 12, fast: 5, curious: false, burrows: false, hops: false, hunts: 0, nature: undefined, ...o.spec }, 'made to order', 900 + made.size); s.name = `Test ${arche}`; s.roam = () => {}; L.species.push(s); made.set(key, s); if (s.spec.hunts) L.packs.push(s); else L.grazers.push(s); }
      s.spec.group = [o.n ?? 1, o.n ?? 1]; s.size = 0.01; s.herds = []; L.site = (d) => ({ h: L.height(d), slope: 0, green: 1, urban: 0, lava: 0 }); L.stand = () => 0; L.urban = () => 0; L.tame = () => false; for (let i = 0; i < 30 && !s.herds.length; i++) { L.budget = 100; s.spawn({ key: `t${i}`, face: 0, i: 0, j: 0, dir: at.clone().normalize(), seed: i + 3 }, new Rng(i + 3)); } s.size = s.range / 3.5; delete L.site; delete L.stand; delete L.urban; delete L.tame;
      const h = s.herds[0]; if (!h) return null; if (o.still) for (const w of h.list) w.rein = { dx: 0, dz: 1, want: 0, down: 0, crouch: 0, look: 0, up: 0 }; h.nearCity = false; await run(0.1); return h;
    };
    window.off = (d, fwd = G.walker.fwd, side = 0) => { const p = G.walker.pos, u = p.clone().normalize(), q = p.clone().addScaledVector(fwd, d).addScaledVector(fwd.clone().cross(u), side); return q.setLength(G.near.body.def.radius + G.near.body.heightAt(q.clone().normalize())); };
    window.board = async () => { if (R().mode !== 'out') { await tap('KeyL'); await until(() => R().mode === 'out', 14); await run(2); } const s = R().sim, p = new V(-2.1, -0.5, -0.5).applyQuaternion(s.quat).add(s.pos); stand(p, new V(0, 0, -1).applyQuaternion(s.quat)); face(s.pos); await run(0.3); await tap('KeyE'); await run(0.3); return !!G.mount; };
    /** The straightest, flattest 60 m there is about here, without trees in it. */
    window.lane = () => { const b = G.near.body, Ra = b.def.radius, o = R().sim.pos.clone(), u = o.clone().normalize(), e = new V(0, 1, 0).cross(u).normalize(), n = u.clone().cross(e); let best = null, bc = 1e9;
      for (let i = 0; i < 400; i++) { const a = i * 2.4, r = 8 * Math.sqrt(i), t = i * 1.1, p = o.clone().addScaledVector(e, Math.cos(a) * r).addScaledVector(n, Math.sin(a) * r), f = e.clone().multiplyScalar(Math.cos(t)).addScaledVector(n, Math.sin(t)); let c = 0, h0 = b.heightAt(p.clone().normalize()), rise = 0; if (h0 < 3) continue; for (let k = 4; k <= 64; k += 4) { const h = b.heightAt(p.clone().addScaledVector(f, k).normalize()); c += Math.abs(h - h0 - rise) * 2 + Math.abs(h - h0); rise = h - h0; h0 = h; } if (c < bc) { bc = c; best = { p, f }; } }
      return { ...best, bump: bc }; };
  });
  if (want('rams')) {
    await go('outside', () => outside()); ok('in the rover', await go('board', () => board()));
    const L = await go('lane', () => { window.LANE = lane(); return F(LANE.bump); }); void L;
    const list = more.length ? more : ['dainty', 'heavy', 'colossus', 'stilt', 'cat', 'biped', 'ostrich', 'sprawler', 'hopper', 'scuttler', 'dome'];
    for (const a of list) for (const v of [5, 15, 30]) {
      const r = await go(`${a} at ${v}`, async ([a, v]) => {
        clear(); await run(0.1); /* or the last one is still standing there, and takes the knock for this one */ const s = R().sim, b = G.near.body, at = LANE.p.clone().addScaledVector(LANE.f, 30), h = await herd(a, at, { still: true }); if (!h) return null; const w = h.list[0]; w.x = h.x(at); w.z = h.z(at); w.seen = false; await run(0.2); w.head = Math.PI / 2 + Math.atan2(LANE.f.dot(h.e), LANE.f.dot(h.n)); const S = G.save.purse.rover ?? null; void S; void b;
        s.place(at.clone().addScaledVector(LANE.f, -8 - v * 0.35), LANE.f.clone()); s.vel.copy(LANE.f).multiplyScalar(v); s.power = 1; await run(0.05); s.vel.setLength(v);
        let near = 9, low = v, through = false, side = 9, met = 0, free = true; const hp = w.hp, z0 = new V(), from = w.p.clone(), alone = life().species.reduce((n, q) => n + (q.herds ?? []).reduce((m, k) => m + k.list.length, 0), 0), hull = R().save.hull; R().save.hull = 1;
        await run(0.35 + 14 / v + 0.6, 1 / 60, () => { const d = w.p.clone().sub(s.pos); /* dead on and at speed right up to the bumper, whatever the hill thinks */ if (free) { const u = s.pos.clone().normalize(), k = d.clone().addScaledVector(u, -d.dot(u)), long = k.dot(LANE.f), off = k.addScaledVector(LANE.f, -long); if (long > 2.2 + SIZES[a] && !w.fall) { s.pos.add(off); s.vel.addScaledVector(LANE.f, v - s.vel.dot(LANE.f)); met = s.vel.length(); } else { free = false; side = off.length(); } } const q = s.quat.clone().invert(), l = d.applyQuaternion(q); near = Math.min(near, Math.hypot(l.x, l.z)); if (Math.abs(l.x) < 0.7 && Math.abs(l.z) < 1.2) through = true; low = Math.min(low, s.vel.length()); z0.copy(l); });
        const out = { m: Math.round(w.mass ?? 0), near: F(near), inside: through, slowest: F(low), hp: F(w.hp / hp), dead: !h.list.includes(w), down: !!w.fall || w.lame > 0, moved: F(w.p.distanceTo(from)), side: F(side), met: F(met), alone, hull: F(R().save.hull), up: F(s.upright) }; R().save.hull = Math.max(hull, 0.9); return out;
      }, [a, v]);
      if (!r) { ok(`${a} at ${v}: got a herd`, false); continue; }
      const small = r.m < 95, giant = r.m > 9000;
      ok(`${a} at ${v}: solid`, r.alone === 1 && (small ? r.dead || r.moved > 1.5 : !r.inside && r.slowest < v * (giant ? 0.35 : 0.97) && (giant || r.moved > 0.2 || r.slowest < 0.5)));
    }
  }
  // A small thing under the wheels at speed, against the same stretch of road with nothing on it.
  if (want('bump')) {
    await go('outside', () => outside()); ok('in the rover', await go('board', () => board())); await go('lane', () => { window.LANE = lane(); return F(LANE.bump); });
    for (const v of [15, 30]) { const got = {}; for (const ghost of [true, false]) got[ghost ? 'nothing' : 'hopper'] = await go(`${ghost ? 'nothing' : 'a hopper'} at ${v}`, async ([ghost, v]) => {
      clear(); await run(0.1); const s = R().sim, at = LANE.p.clone().addScaledVector(LANE.f, 22), h = await herd('hopper', at, { still: true }), w = h.list[0]; w.x = h.x(at); w.z = h.z(at); if (ghost) { h.list.length = 0; } await run(0.1);
      s.place(LANE.p.clone().addScaledVector(LANE.f, 6), LANE.f.clone()); s.vel.copy(LANE.f).multiplyScalar(v); s.power = 1; R().save.hull = 1; let t = 0, free = true, high = 0; const drops = []; let was = 1;
      await run(6 / v + 10 / v + 22 / v, 1 / 60, () => { t += 1 / 60; const k = s.pos.clone().sub(LANE.p), go = k.dot(LANE.f); if (go < 18 && free) s.vel.addScaledVector(LANE.f, v - s.vel.dot(LANE.f)); else free = false; const b = G.near.body, y = s.pos.length() - b.def.radius - b.heightAt(s.pos.clone().normalize()); high = Math.max(high, y); if (R().save.hull < was - 0.005) drops.push([F(go, 0), F(R().save.hull), F(y, 1)]); was = R().save.hull; });
      const out = { hull: F(R().save.hull), slow: F(s.vel.length()), high: F(high), drops }; R().save.hull = 1; return out; }, [ghost, v]);
      ok(`a hopper at ${v} costs next to nothing`, got.nothing.hull - got.hopper.hull < 0.08); }
  }
  const setup = async () => { if (!(await go('site', () => !!window.S))) await go('outside', () => outside()); await go('home', async () => { if (G.mount) G.dismount(); if (G.mode !== 'foot') { /* carried back to the ship */ await until(() => G.flight.mode === 'landed' && G.mode === 'ship', 20); await tap('KeyE'); await until(() => G.mode === 'foot', 12); } clear(); if (!window.LANE) { const keep = R().sim.pos.clone(); R().sim.pos.copy(G.walker.pos); window.LANE = lane(); R().sim.pos.copy(keep); } return F(LANE.bump); }); };
  await page.evaluate(() => {
    /** A nature of our own, near enough what the game would deal. */
    window.manner = async (kind, o = {}) => { const T = await import('/src/universe/temperament.ts'); const arche = o.arche ?? 'cat', size = o.size ?? SIZES[arche]; let n = null; for (let s = 1; s < 4000 && !(n?.kind === kind); s++) n = T.natureOf(s, { arche, size, hunts: o.hunts ?? 0, lush: true }, o.danger ?? 'wild'); n = { ...n, kind, ...(o.nature ?? {}) }; return n; };
    window.brain = (h) => G.field.layers.find((l) => l.brains)?.brains.get(h);
    window.layer = () => G.field.layers.find((l) => l.brains);
    /** Whole again, with nothing in the way. */
    window.whole = (safe = false) => { const k = G.armed.kit; k.safe = safe; k.hull = 100; k.shield = 60; k.quiet = 0; layer().pin = null; if (G.walker.dazed) G.walker.daze = 0; };
    window.meet = async (kind, far, o = {}) => { clear(); await run(0.1); const p = LANE.p.clone().addScaledVector(LANE.f, 4); stand(p, LANE.f.clone()); G.walker.third = !!o.third; const n = await manner(kind, o), at = p.clone().addScaledVector(LANE.f, far), h = await herd(o.arche ?? 'cat', at, { n: o.n ?? 1, seed: o.seed ?? 7, size: o.size, spec: { nature: n, hunts: o.hunts ?? 0, shy: 6 + 4.5 * (o.size ?? SIZES[o.arche ?? 'cat']), fast: 5.5 } }); if (!h) return null; if (window.GROW) for (let i = 0; i < 90 && !h.owner.near; i++) { h.tired = 99; await run(0.25); } h.tired = 0; const dx = h.x(at), dz = h.z(at); for (const w of h.list) { w.x += dx - h.list[0].x * 0; w.z += dz; w.seen = false; } h.gx = dx; h.gz = dz; whole(); await run(0.3); return h; };
  });
  if (want('moods')) {
    await setup();
    for (const [kind, arche, n, hunts] of [['docile', 'heavy', 3, 0], ['skittish', 'dainty', 7, 0], ['defensive', 'dome', 2, 0], ['territorial', 'sprawler', 2, 0], ['predator', 'cat', 3, 2.6], ['ambusher', 'cat', 1, 2.6], ['scavenger', 'cat', 2, 2.6]]) {
      const r = await go(kind, async ([kind, arche, n, hunts]) => {
        const h = await meet(kind, 34, { arche, n, hunts }); if (!h) return null; const N = h.owner.spec.nature, minds = []; const by = []; let kicks = 0, first = null, hurt = 0, near = 99, was = 160, warnAt = null;
        const look = () => { const m = brain(h)?.mind ?? 'calm', d = Math.min(...h.list.map((w) => w.p.distanceTo(G.walker.pos))); near = Math.min(near, d); if (minds[minds.length - 1] !== m) { minds.push(m); if (m === 'warn') warnAt = F(d); } const k = G.armed.kit, now = k.hull + k.shield; if (now < was - 0.5 && was - now < 3.5 && /^It kicked you/.test(toasts().at(-1) ?? '')) kicks++; /* taming's own rule for coming up behind one: counted, but not an attack */ else if (now < was - 0.5) { hurt += was - now; first ??= F(d); by.push(toasts().at(-1) ?? ''); } was = now; if (now < 60) { k.hull = 100; k.shield = 60; was = 160; } };
        for (let t = 0; t < 26 && h.list.length; t += 0.1) { const w = h.list[0], d = w.p.distanceTo(G.walker.pos); if (!G.walker.dazed) { face(w.p); G.walker.pitch = 0; } G.input.fake('KeyW', d > 2.2 && t < 22); G.input.fake('ShiftLeft', kind === 'skittish'); await run(0.1, 1 / 30, look); } G.input.fake('ShiftLeft', false); G.input.fake('KeyW', false);
        const calmly = F(hurt, 0); let after = null; if (h.list.length) { hurt = 0; const w = h.list[0]; h.owner.hurt(h, w, 3, LANE.f.clone()); await run(8, 1 / 30, look); after = [brain(h)?.mind, F(Math.min(...h.list.map((w) => w.p.distanceTo(G.walker.pos))), 0), F(hurt, 0)]; }
        return { warn: N.warn, strike: N.strike, minds: minds.join('>'), near: F(near), warnAt, hurt: calmly, first, after, kicks, by: [...new Set(by)].join(' | '), says: layer().scan() };
      }, [kind, arche, n, hunts]);
      if (!r) { ok(`${kind}: herd`, false); continue; }
      const peaceful = ['docile', 'skittish', 'scavenger'].includes(kind); ok(`${kind}: ${peaceful ? 'never attacks unprovoked, nor after being hurt' : 'attacks'}`, peaceful ? r.hurt === 0 && r.after?.[2] === 0 : r.hurt > 0);
      if (peaceful) ok(`${kind}: runs when hurt`, r.after?.[1] > 12);
      if (kind === 'defensive' || kind === 'territorial') ok(`${kind}: warns first`, r.minds.includes('warn>fight'));
    }
  }
  if (want('moves')) {
    await setup();
    for (const [move, arche] of [['bite', 'biped'], ['pinch', 'scuttler'], ['charge', 'heavy'], ['pounce', 'cat'], ['sweep', 'dome'], ['stomp', 'colossus'], ['kick', 'ostrich'], ['spit', 'sprawler']]) {
      const r = await go(move, async ([move, arche]) => {
        const out = {}; for (const dodge of [false, true]) {
          const h = await meet('defensive', move === 'charge' || move === 'spit' ? 14 : 7, { arche, nature: { moves: [move], grit: 0.95 } }); if (!h) return null; const w = h.list[0]; let hurt = 0, was = 160, winds = 0, warn = 0, ph = '', pin = 0;
          for (let t = 0; t < 14; t += 1 / 30) { h.wrath = 10; h.tired = 0; const b = brain(h)?.acts.get(w); if (b?.ph !== ph) { ph = b?.ph; if (ph === 'wind') { winds++; } if (ph === 'go' && winds === 1) warn = F(b.last ?? 0); } if (b?.ph === 'wind') b.last = b.t; if (dodge && b && (b.ph === 'go' || (b.ph === 'wind' && b.t > 0.35))) { G.input.fake('KeyD', true); G.input.fake('ShiftLeft', true); } else { G.input.fake('KeyD', false); G.input.fake('ShiftLeft', false); if (!G.walker.dazed) { face(w.p); G.walker.pitch = 0; } } if (layer().pin) { pin++; if (pin % 6 === 0) G.input.fake('KeyE', true); else G.input.fake('KeyE', false); } await run(1 / 30); const k = G.armed.kit, now = k.hull + k.shield; if (now < was - 0.5) hurt += was - now; was = now; if (now < 70) { k.hull = 100; k.shield = 60; was = 160; } }
          for (const k of ['KeyD', 'ShiftLeft', 'KeyE']) G.input.fake(k, false); out[dodge ? 'dodging' : 'standing'] = { winds, warn, hurt: F(hurt, 0), pinned: F(pin / 30, 1) };
        } return out;
      }, [move, arche]);
      ok(`${move}: gives warning and hurts`, !!r && r.standing?.hurt > 0 && r.standing.warn >= 0.4); ok(`${move}: can be stepped round`, !!r && r.dodging?.hurt / Math.max(1, r.dodging?.winds) < 0.75 * r.standing?.hurt / Math.max(1, r.standing?.winds));
    }
  }
  // Gentle ones with a small one among them: nothing for whoever is slow, a warning for whoever is not, and only then a charge.
  if (want('young')) {
    await setup(); const r = await go('young', async () => {
      const out = {}; for (const how of ['slow', 'stop', 'on']) { const h = await meet('docile', 26, { arche: 'heavy', n: 3 }); if (!h) return null; const y = h.list[1]; y.s = h.owner.spec.size * 0.45; y.grown = undefined; const minds = []; let hurt = 0, was = 160; const look = () => { const m = brain(h)?.mind ?? 'calm'; if (minds.at(-1) !== m) minds.push(m); const k = G.armed.kit, now = k.hull + k.shield; if (now < was - 0.5) hurt += was - now; was = now; if (now < 70) { k.hull = 100; k.shield = 60; was = 160; } }; let said = '';
        for (let t = 0; t < 16 && h.list.length; t += 0.1) { if (!G.walker.dazed) { face(y.p); G.walker.pitch = 0; } const m = brain(h)?.mind; if (m === 'warn' && !said) { said = toasts().at(-1); window.SEEN = true; } const go1 = y.p.distanceTo(G.walker.pos) > 2 && !(how === 'stop' && said) && brain(h)?.mind !== 'fight'; G.input.fake('ShiftLeft', how !== 'slow'); G.walker.brisk = how === 'slow' ? 0.25 : 1; G.input.fake('KeyW', go1); await run(0.1, 1 / 30, look); } G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); G.walker.brisk = 1; out[how] = { minds: minds.join('>'), hurt: F(hurt, 0), said }; }
      return out; });
    ok('slowly is all right', r?.slow?.hurt === 0); ok('quickly gets a warning', !!r?.stop?.said && r.stop.hurt === 0); ok('and going on gets more than that', r?.on?.hurt > 0 && /warn>fight/.test(r.on.minds));
  }
  if (want('solid')) {
    await setup();
    for (const a of ['dainty', 'heavy', 'colossus', 'stilt', 'cat', 'biped', 'ostrich', 'sprawler', 'dome']) {
      const r = await go(`into a ${a}`, async (a) => { const h = await meet('docile', 6, { arche: a }); if (!h) return null; const w = h.list[0]; w.rein = { dx: 0, dz: 1, want: 0, down: 0, crouch: 0, look: 0, up: 0 }; w.head = Math.atan2(LANE.f.dot(h.e), LANE.f.dot(h.n)) + Math.PI / 2; await run(0.1); const start = w.p.clone(), g = h.owner, high = g.beast.lie * w.s > 1.9, leg = g.beast.legs[0]; let near = 9; const fw = h.e.clone().multiplyScalar(Math.sin(w.head)).addScaledVector(h.n, Math.cos(w.head)), sd = w.p.clone().normalize().cross(fw).normalize(), to = high ? w.p.clone().addScaledVector(fw, leg.foot[2] * w.s).addScaledVector(sd, Math.abs(leg.foot[0]) * w.s) : w.p; G.input.fake('KeyW', true); G.input.fake('ShiftLeft', true); await run(6, 1 / 30, () => { face(to); G.walker.pitch = 0; const d = to.clone().sub(G.walker.pos), u = G.walker.pos.clone().normalize(); d.addScaledVector(u, -d.dot(u)); near = Math.min(near, d.length()); }); G.input.fake('KeyW', false); G.input.fake('ShiftLeft', false); return { high, near: F(near), moved: F(start.distanceTo(w.p)) }; }, a);
      ok(`cannot walk through a ${a}`, !!r && (r.near > 0.35 || r.moved > 0.5));
    }
    const p = await go('ship on a heavy', async () => { const h = await meet('docile', 10, { arche: 'heavy' }), w = h.list[0], L = layer(), f = G.flight, pos = f.pos.clone(), b = G.near.body, u = w.p.clone().normalize(), mode = f.mode; const hp = w.hp, c = G.outdoors.craft; let y = 14; const step = () => { y -= 6 / 30; f.pos.copy(w.p.clone().addScaledVector(u, Math.max(2, y)).applyQuaternion(b.quat).add(b.pos)); }; void c; f.mode = 'fly'; for (let i = 0; i < 60; i++) { step(); L.engines(1 / 30, G.outdoors, life()); } const r = { hp: F(w.hp / hp), down: !!w.fall }; f.mode = mode; f.pos.copy(pos); await run(0.2); return r; }); ok('landing on something flattens it', !!p && p.down);
  }
  if (want('death')) {
    await setup();
    const q = await go('shooting', async () => { const h = await meet('predator', 18, { arche: 'cat', n: 2, hunts: 2.6 }); await arm('carbine'); G.armed.kit.shield = 60; let t = 0; const all = [...h.list]; while (t < 40 && h.list.length && brain(h)?.mind !== 'rout') { const w = h.list[0]; await shoot(() => h.owner.skull(h, w, new V()), 0.4); if (layer().pin) await tap('KeyE'); t += 0.4; if (G.armed.kit.hull < 30) G.armed.kit.hull = 100; } return { t: F(t, 1), left: h.list.length, hp: all.map((w) => F(w.hp)), mind: brain(h)?.mind }; }); ok('they can be driven off with a gun', q.left < 2 || q.mind === 'rout'); await page.evaluate(() => { G.armed.draw(false, G.walker); });
    const r = await go('eaten', async () => { const h = await meet('predator', 18, { arche: 'cat', n: 3, hunts: 2.6 }); let t = 0; for (; t < 60 && G.mode === 'foot'; t += 0.2) await run(0.2); const died = G.mode; await until(() => G.mode !== 'dead', 30); return { t: F(t, 1), died, back: G.mode, hull: F(G.armed.kit.hull), tired: F(h.tired, 0) }; }); ok('a pack can kill somebody who does nothing', r.died === 'dead'); ok('and they are carried back', r.back !== 'dead' && r.hull > 20);
  }
  if (want('cost')) {
    await setup();
    const r = await go('cost', async () => { const time = async (n) => { let t = 0; for (let i = 0; i < n; i++) { const a = performance.now(); G.field.update(1 / 60); life().update(1 / 60, G.time, G.focus()); t += performance.now() - a; } return F(t / n, 3); }; clear(); await run(0.5); await time(100); const none = await time(300); await meet('predator', 25, { arche: 'cat', n: 60, hunts: 2.6 }); G.armed.kit.safe = true; await time(100); const many = await time(300); G.armed.kit.safe = false; return { none, many }; }); ok('sixty angry ones cost under 2 ms', r.many - r.none < 2);
  }
  if (part.split(',').includes('pics')) {
    await setup(); const names = more.length ? more : ['guard', 'warn', 'charge', 'stalk', 'pin', 'den', 'ram', 'tumble'];
    const cam = (d, side, h, at) => page.evaluate(([d, side, h, at]) => { void [d, side, h, at]; }, [d, side, h, at]); void cam;
    await page.evaluate(() => { window.GROW = true; });
    for (const n of names) { const r = await go(n, async (n) => {
      const b = G.near.body; hour(b, LANE.p, 0.6); await run(0.5);
      if (n === 'warn') { await meet('territorial', 13, { arche: 'sprawler', n: 2, size: 1.7 }); await run(2.4); const w = life().close[0]?.w; if (w) face(w.p); }
      if (n === 'guard') { const h = await meet('docile', 14, { arche: 'heavy', n: 3 }); h.list[1].s = h.owner.spec.size * 0.45; G.input.fake('ShiftLeft', true); G.input.fake('KeyW', true); await until(() => { face(h.list[1].p); G.walker.pitch = 0; return brain(h)?.mind === 'warn'; }, 8); G.input.fake('ShiftLeft', false); G.input.fake('KeyW', false); await run(1.6); face(h.list[1].p); }
      if (n === 'charge') { const h = await meet('defensive', 15, { arche: 'heavy', nature: { moves: ['charge'] } }); h.wrath = 12; await until(() => { h.wrath = 12; return brain(h)?.acts.get(h.list[0])?.ph === 'go'; }, 14); await run(0.3); await run(0.1); face(h.list[0].p); }
      if (n === 'stalk') { const h = await meet('predator', 24, { arche: 'cat', n: 4, hunts: 2.6 }); await run(5); face(h.list[0].p); }
      if (n === 'pin') { const h = await meet('predator', 8, { arche: 'cat', hunts: 2.6, third: true, nature: { moves: ['pounce'] } }); G.save.third = true; for (let i = 0; i < 400 && !layer().pin; i++) await run(1 / 30); await run(0.5); void h; }
      if (n === 'den') { G.walker.third = G.save.third = false; const h = await meet('territorial', 26, { arche: 'heavy', n: 3 }); const L = life(); await run(1.4); stand(h.o.clone().addScaledVector(LANE.f, -h.owner.spec.nature.strike - 5), LANE.f.clone()); await run(1.5); face(h.o.clone().setLength(L.R + L.body.heightAt(h.o.clone().normalize()) + 1)); }
      if (n === 'ram' || n === 'tumble') { clear(); await board(); const s = R().sim, at = LANE.p.clone().addScaledVector(LANE.f, 30), h = await herd('dainty', at, { n: 6 }); s.place(at.clone().addScaledVector(LANE.f, -14), LANE.f.clone()); s.vel.copy(LANE.f).multiplyScalar(17); let hit = 0; for (let i = 0; i < 160 && hit < (n === 'ram' ? 3 : 14); i++) { await run(1 / 30); if (hit || h.list.some((w) => w.fall) || h.fallen.length) hit++; } }
      return { mode: G.mode, minds: life().close.slice(0, 3).map((x) => [brain(x.h)?.mind, F(x.w.d), x.w.fall ? 'down' : '']), toasts: toasts() };
    }, n); void r; await look(`wild-${n}`); }
  }
  done();
};
