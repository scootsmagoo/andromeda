import type { Rgb } from '../../../../../core/math';
import { Rng, hash32 } from '../../../../../core/rng';
import { K } from '../../../../../render/stationkit';
import { crowd, css, fit, Board } from '../../../../../render/steads/nightlife-room';
import { TAU, bowl, evening, lobby } from '../../../../../render/steads/nightlife-shell';
import { beams } from '../../../../../render/inside-two-air';
import { column } from '../../../../../render/inside-two-parts';
import { dim, mix } from '../../../../../universe/civic/lay';
import { RING, pusher, shove, think, type Pusher } from '../../../../../universe/nightlife-ring';
import { STAKES } from '../../../../../universe/nightlife';
import type { Guest } from '../../../../people';
import { Dial } from '../../../../../ui/dial';
import { POSE, type Pose } from '../../../../towns/inside/two-host';
import { V, plant, type Make } from '../club';

/** The pushing ring: a raised floor seven metres across, two people, and the rule that the first to leave it has lost. Nobody is hurt, or not where it shows. */
const H = 0.62;
const room: Make = function* (d, h, C) {
  const T = h.T, k = d.k, c = C.c, r = h.rng, lit = C.light, E = evening(T, lit), R = 13, sand: Rgb = mix([0.52, 0.36, 0.2], T.pale, 0.25);
  d.area({ x: 0, z: 0, hx: R, hz: R, r: R, h: 7.4, roof: 'dome', rise: 3.4, coat: E.coat, amb: [0.34, 0.29, 0.3] }); const open = lobby(d, R - 0.6, T, lit); d.glow.setRGB(0.42, 0.37, 0.36); d.u.uMist!.value.set(0.12, 0.08, 0.07, 0.006); yield;
  open(); const arcs = [[Math.PI / 2, Math.PI], [Math.PI, Math.PI * 2], [0, Math.PI / 2]] as const, seats = bowl(d, 6.5, 5, arcs, mix(E.dark, T.stone, 0.3), mix(E.plum, [0.35, 0.08, 0.05], 0.5), lit, { out: R + 0.2, g: 1.25 }); yield;
  // The ring: a drum of packed clay with a rope of straw round it.
  k.mat(mix(T.wood, E.dark, 0.35), K.deck).lathe([[RING + 0.55, 0], [RING + 0.42, H - 0.05], [RING + 0.3, H]], 44); k.mat(sand, K.leaf).lathe([[RING + 0.3, H], [0, H]], 44); d.solid({ x: 0, z: 0, hx: RING + 0.35, hz: RING + 0.35, r: RING + 0.35, b: 0, t: H }); d.solid({ x: 0, z: 0, hx: RING + 1, hz: RING + 1, r: RING + 0.95, b: 0, t: H / 2 }); k.mat(mix(T.wood, E.dark, 0.5), K.deck).lathe([[RING + 0.95, 0], [RING + 0.95, H / 2], [RING + 0.3, H / 2]], 44);
  k.mat([0.62, 0.48, 0.24], K.leaf); for (let i = 0; i < 44; i++) { const a = (i / 44) * TAU, b = ((i + 1.15) / 44) * TAU; k.rod([Math.cos(a) * RING, H + 0.03, Math.sin(a) * RING], [Math.cos(b) * (RING + 0.03), H + 0.05, Math.sin(b) * (RING + 0.03)], 0.06, 6, 0.045); } k.mat([0.85, 0.8, 0.7], K.leaf); for (const s of [-1, 1]) k.box(0, H + 0.002, s * 0.75, 1, 0.008, 0.09);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; column(d, Math.cos(a) * (R - 0.6), Math.sin(a) * (R - 0.6), 0.3, 0, 7.4, mix(T.wood, E.dark, 0.3), T.metal, { n: 10 }); d.bulb(Math.cos(a) * (R - 2.4), 5.2, Math.sin(a) * (R - 2.4), i % 2 ? lit : E.lamp, 4, 4.4); k.glow(i % 2 ? lit : E.lamp, 3).at(Math.cos(a) * (R - 1.1), 4.6, Math.sin(a) * (R - 1.1), () => k.lathe([[0.1, 0], [0.22, 0.14], [0.22, 0.5], [0.1, 0.64]], 10)); }
  yield;
  // Over the ring, a little roof with lamps under it, hung from the big one, in the colours of the house.
  k.mat(mix(T.accent, lit, 0.3), K.leaf).lathe([[4.3, 5.1], [2.6, 5.9], [0.3, 6.7], [0, 6.9]], 8, { flat: true }); k.mat(dim(T.accent, 0.5), K.leaf).lathe([[0, 6.6], [2.5, 5.75], [4.2, 5.04]], 8, { flat: true }); k.mat(T.metal).lathe([[4.3, 5], [4.36, 5.12], [4.3, 5.16]], 8, { flat: true }); for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU, x = Math.cos(a) * 3.6, z = Math.sin(a) * 3.6; k.glow([1, 0.86, 0.66], 6).box(x, 5.02, z, 0.34, 0.06, 0.34); if (i % 2 === 0) k.mat([0.06, 0.06, 0.06]).rod([x, 5.2, z], [x * 0.9, 10, z * 0.9], 0.02, 4); k.mat(i % 2 ? lit : [0.7, 0.66, 0.58], K.leaf).at(x * 1.06, 4.2, z * 1.06, () => k.box(0, 0, 0, 0.22, 0.85, 0.02), Math.PI / 2 - a); }
  d.bulb(0, 4.6, 0, [1, 0.86, 0.66], 15, 4.2); for (const [x, z] of [[2.4, 2.4], [-2.4, 2.4], [2.4, -2.4], [-2.4, -2.4]] as const) d.bulb(x, 4.5, z, [1, 0.84, 0.62], 5, 3.4, true); beams(d, Array.from({ length: 4 }, (_, i) => { const a = ((i * 2 + 1) / 8) * TAU, x = Math.cos(a) * 3.4, z = Math.sin(a) * 3.4; return { x, z, y1: 5, y0: H, r1: 0.2, r0: 1.5, lx: -x * 0.5, lz: -z * 0.5, c: [0.11, 0.09, 0.065] as Rgb }; })); yield;
  // People in the seats, and a board that says who is up.
  const sat = seats.filter((_, i) => r.chance(0.62) && i % 1 === 0), fans = crowd(d, sat, [T.accent, E.plum, [0.3, 0.22, 0.14], [0.1, 0.16, 0.24], [0.34, 0.3, 0.26], dim(lit, 0.5)], [[0.5, 0.33, 0.22], [0.24, 0.14, 0.09], [0.3, 0.46, 0.42], [0.42, 0.44, 0.48]], h.of.seed, [0.62, 0.52, 0.44]); yield;
  const sign = new Board(d, 0, 4.7, -R + 1.1, 0, 5, 1.7, 120, 1.1); k.mat(E.dark).box(0, 3.78, -R + 0.98, 5.2, 1.84, 0.16, 0.03); C.hang(d, h, -2.5, 1.95, R + 1.4, Math.PI / 2); h.mark('ring', [0, 3.2, 0], 'The ring', undefined, 16); yield;

  // ---- Who is here
  h.folks = { max: 0, kin: [0, 2, 3, 4], lines: [''], cloth: [[0.3, 0.14, 0.06], [0.1, 0.16, 0.24], [0.28, 0.24, 0.16]], trades: ['visitor'] };
  const lean: Pose = (_t, A, o) => { A.set([0.24, 1.14, -0.42, 1, -0.24, 1.14, -0.42, 1, 0.42, 0.26, 0, 0], o); };
  const strip: readonly (readonly number[])[] = [[0.55, 0.1, 0.06], [0.08, 0.2, 0.42], [0.1, 0.34, 0.14], [0.5, 0.34, 0.05]], F: Guest[] = [], body: (Pusher | null)[] = [null, null, null, null], rests = [0, 1, 2, 3].map((i) => { const a = [0.32, 0.18, 0.82, 0.68][i]! * TAU; return V(Math.cos(a) * 5.3, 0, Math.sin(a) * 5.3); });
  const weight = [0, 1, 2, 3].map((i) => 0.85 + 0.14 * i), skill = (i: number, up: number) => Math.min(0.95, 0.14 + i * 0.19 + Math.floor(up / 4) * 0.12);
  for (let i = 0; i < 4; i++) { const g: Guest = h.person({ id: `push${i}`, name: C.names[i]!, note: ['New this season', 'Quick on the turn', 'Has not been moved since spring', 'Champion of the house'][i]!, kin: [3, 0, 'tessar', 'korrum'][i] as never, at: [rests[i]!.x, 0, rests[i]!.z], to: [0, 0], cloth: strip[i], trim: [0.05, 0.05, 0.05], says: [['I have a cousin who was good at this. I have his boots.', 'If I lean, I am going. I know I lean. I cannot stop it.'], ['You dodge to the left. Everybody does. I am only saying.', 'I eat two hours before. Not one. I have tried one.'], ['I do not go to them. They come to me, and then they go past.', 'It is not strength. Well. It is some strength.'], ['Come and stand in the middle with me. We shall see who gets bored.', 'My grandmother held this ring for nine years. I still cannot shift her.']][i], pose: (_t, A, o) => { const b = body[i]; if (!b) { POSE.hold(c.time, A, o, i); return; } const q = b.t; if (b.mood === 'lean') A.set([0.3, 1.0, 0.06, 1, -0.3, 1.0, 0.06, 1, 0.75, 0.62, 0, 0], o); else if (b.mood === 'go') A.set([0.16, 1.24, -0.72, 1, -0.16, 1.24, -0.72, 1, 0.3, 0.6, 0, 0], o); else if (b.mood === 'lost') A.set([0.62, 1.3 + 0.2 * Math.sin(q * 22), -0.1, 1, -0.62, 1.3 - 0.2 * Math.sin(q * 22), -0.1, 1, 0.3, 0.35 * Math.cos(q * 9), 0.2 * Math.sin(q * 14), 0], o); else if (b.mood === 'out') A.set([0.4, 0.6, -0.3, 1, -0.4, 0.6, -0.3, 1, 1.3, 0.5, 0, 0], o); else lean(c.time, A, o, i); } }); F.push(g); }
  const ref = h.person({ id: 'ref', name: 'The referee', note: 'Keeps the ring', kin: 4, at: [3.9, 0, 3.9], to: [0, 0], cloth: [0.7, 0.66, 0.56], trim: [0.05, 0.05, 0.05], reach: 3, meet: () => desk() }), dial = new Dial(), sum = new Rng(hash32(h.of.seed, Math.floor(c.time * 10)));
  for (const i of [0, 1, 2] as const) { const s = seats[[14, 40, 66][i]! % seats.length]!; C.regular(h, i, { at: [s.x, s.y, s.z], to: [0, 0], pose: POSE.sit }); }

  // ---- Bouts. Either two of them, or one of them and the player.
  interface Bout { a: number; b: number; me: boolean; won: [number, number]; state: 'walk' | 'set' | 'on' | 'done'; t: number; bet: { on: number; n: number } | null; cool: number }
  let bout: Bout | null = null, next = 4, heat = 0, feet = -1; const A0 = V(0, 0, 1.55), B0 = V(0, 0, -1.55), band = C.band;
  const say = (s: string) => c.shout(ref.name, s), up = () => C.num('up');
  const paint = () => { const B = bout; sign.show(B ? `${B.a}${B.b}${B.me}${B.won}${B.state === 'done'}` : 'none', (g, W, Q) => { g.fillStyle = '#0c0a0c'; g.fillRect(0, 0, W, Q); g.textAlign = 'center'; if (!B) { g.fillStyle = css(lit); fit(g, 'Who is next?', W / 2, Q / 2, Q * 0.34, W * 0.9, 700); return; } const n = [B.me ? 'You' : F[B.a]!.name, F[B.b]!.name]; n.forEach((s, i) => { const x = W * (i ? 0.75 : 0.25); g.fillStyle = '#f2e6d0'; fit(g, s, x, Q * 0.3, Q * 0.2, W * 0.44, 700); for (let j = 0; j < 2; j++) { g.beginPath(); g.arc(x + (j - 0.5) * Q * 0.34, Q * 0.68, Q * 0.1, 0, 7); g.fillStyle = B.won[i]! > j ? css(lit, 1.2) : '#2c2830'; g.fill(); } }); g.fillStyle = css(lit); fit(g, 'against', W / 2, Q * 0.68, Q * 0.12, W * 0.16); }); };
  const fans_ = (k: number) => { heat = Math.max(heat, k); band.roar(k); };
  const start = (a: number, b: number, me: boolean, bet: Bout['bet']) => { bout = { a, b, me, won: [0, 0], state: 'walk', t: 0, bet, cool: 0 }; paint(); if (me) { plant(c, 0, H, 2.4, 0, 0); } };
  const line = () => { const B = bout!; const s = B.me ? skill(B.b, up()) : 0.5; if (!B.me) body[B.a] = pusher(A0.x, A0.z, s, 1); body[B.b] = pusher(B0.x, B0.z, s, B.me ? weight[B.b]! : 1); if (B.me) plant(c, A0.x, H, A0.z, 0, -2); B.state = 'set'; B.t = 0; say(B.won[0] + B.won[1] ? 'Again. Set.' : B.me ? 'No jets, no boots. Out of the ring is out. Set.' : 'Set.'); };
  const point = (side: 0 | 1) => { const B = bout!; B.won[side]++; B.state = 'done'; B.t = 0; paint(); c.audio.rap('drum', 1, 1); fans_(B.won[side] > 1 ? 1 : 0.6); const n = side ? F[B.b]!.name : B.me ? 'You' : F[B.a]!.name; say(B.won[side] > 1 ? `${n}${B.me && !side ? ' have' : ' has'} it.` : `One to ${n === 'You' ? 'you' : n}.`); };
  const finish = () => {
    const B = bout!, w = B.won[0] > B.won[1] ? 0 : 1; bout = null; next = 9; body[B.a] = body[B.b] = null; paint(); dial.hide(); if (B.me) {
      if (!w) { const lvl = up(), got = C.prize(60 + 45 * B.b + 20 * Math.floor(lvl / 4)); C.set('up', lvl + 1); C.score(14 + 6 * B.b, 1); c.audio.confirm(); c.announce('You are still in the ring', `${F[B.b]!.name} is not. ${got} cr, and ${14 + 6 * B.b} points on the table`); } else { C.score(3, -1); c.announce('Out of the ring', `${F[B.b]!.name} wins. Ask the referee for another go. 3 points for turning up`); } plant(c, 0, 0, 5.4, 0, 0);
    } else if (B.bet) { if (B.bet.on === w) { const n = C.purse(B.bet.n); c.deals.earn(B.bet.n + n); c.audio.coin(); c.say('You were right', `${B.bet.n + n} cr, your stake included`); C.score(4, 0); } else c.say(`${F[w ? B.b : B.a]!.name} won`, `Your ${B.bet.n} cr stays with the referee`, true); }
  };
  const desk = () => {
    if (bout?.me) return; const i = up() % 4, lvl = Math.floor(up() / 4), busy = bout && !bout.me ? 'There is a bout on' : undefined;
    h.ask(ref.name, 'Keeps the ring', `Two in, one out, best of three. You shove with E, or you step aside and let them do it to themselves. ${F[i]!.name} is next for you${lvl ? ', and has been practising' : ''}.`, [
      { label: `Climb in with ${F[i]!.name}`, note: F[i]!.note, off: busy, pick: () => { c.talk.close(); start(3, i, true, null); } },
      { label: 'Bet on the next bout', note: 'Evens, and the two are well matched', off: busy, pick: () => wager() },
      { label: 'How do I win?', pick: () => h.ask(ref.name, 'Keeps the ring', 'They draw their hands back before they go. That is when you move your feet. If they miss you, they stumble, and somebody who is stumbling goes twice as far. Shove a person who is ready for it and you will only tire yourself.', [{ label: 'Right', pick: desk }]) }, h.bye('Just looking')], css(lit));
  };
  const pair = (): [number, number] => { const a = sum.int(0, 3), b = (a + sum.int(1, 3)) % 4; return [a, b]; };
  const wager = () => { const [a, b] = pair(), on = (w: number) => h.ask(ref.name, 'Keeps the ring', `How much on ${F[w ? b : a]!.name}? Right pays double.`, [...STAKES.map((n) => ({ label: `${n} cr`, off: C.houseDry ? 'You have won all that this house will pay this season' : h.short(n), pick: () => { if (!h.pay(n)) return; c.talk.close(); start(a, b, false, { on: w, n }); } })), h.bye('Never mind')], css(lit)); h.ask(ref.name, 'Keeps the ring', `${F[a]!.name} against ${F[b]!.name}. Same weight, same form. Who?`, [{ label: F[a]!.name, pick: () => on(0) }, { label: F[b]!.name, pick: () => on(1) }, h.bye('Never mind')], css(lit)); };
  const fight = () => !!bout && bout.me && bout.state === 'on', dist = () => { const b = bout && body[bout.b], p = c.walker?.pos; return b && p ? Math.hypot(b.x - p.x, b.z - p.z) : 99; };
  h.spot('shove', [0, H, 0], 'Shove', () => { const B = bout, b = B && body[B.b], p = c.walker?.pos; if (!B || !b || !p || B.cool > 0) return; B.cool = 0.62; const x = b.x - p.x, z = b.z - p.z, l = Math.hypot(x, z) || 1, was = b.mood; shove(b, x / l, z / l, 6.4); c.audio.rap('soft', 1, 1); c.audio.thump(0.5, 3); c.shake(0.12); if (was === 'lost') fans_(0.5); }, { reach: 5, when: () => fight() && dist() < 1.75, first: () => true });
  h.spot('quit', [0, 0, 5.4], 'Give up the bout', () => { if (bout?.me) { bout.won = [0, 2]; finish(); } }, { when: () => !!bout?.me && bout.state === 'walk', reach: 1.5 });
  h.after(() => { dial.dispose(); if (bout?.bet && !bout.won.some((n) => n > 1)) c.deals.earn(bout.bet.n); }); paint();

  const put = (i: number, p: { x: number; z: number }, y: number, fx: number, fz: number, pace: number) => { const g = F[i]!; g.post!.pos.set(p.x, y, p.z); if (fx || fz) g.post!.face.set(fx, 0, fz).normalize(); g.pace = pace; };
  h.each((dt, _c, t) => {
    heat = Math.max(0, heat - dt * 0.55); fans.cheer.value += (Math.min(1, heat * 1.3) - fans.cheer.value) * Math.min(1, dt * 7); const B = bout, w = c.walker; dt = Math.min(dt, 0.05);
    for (let i = 0; i < 4; i++) if (!body[i] && !(B && B.state === 'walk' && (i === B.b || (i === B.a && !B.me)))) { const g = F[i]!, p = g.post!.pos, q = rests[i]!, x = q.x - p.x, z = q.z - p.z, l = Math.hypot(x, z); if (l > 0.12) { const s = Math.min(l, 1.9 * dt); put(i, { x: p.x + (x / l) * s, z: p.z + (z / l) * s }, Math.hypot(p.x, p.z) < RING + 0.3 ? H : Math.hypot(p.x, p.z) < RING + 0.95 ? H / 2 : 0, x, z, 1.9); } else put(i, q, 0, -q.x, -q.z, 0); }
    if (!B) { if (!c.talk.isOpen && (next -= dt) < 0) { const [a, b] = pair(); start(a, b, false, null); } return; }
    B.t += dt; B.cool -= dt;
    if (B.state === 'walk') {
      let there = true; for (const [i, q] of (B.me ? [[B.b, B0]] : [[B.a, A0], [B.b, B0]]) as [number, typeof A0][]) { const p = F[i]!.post!.pos, x = q.x - p.x, z = q.z - p.z, l = Math.hypot(x, z); if (l > 0.1) { there = false; const s = Math.min(l, 2.4 * dt), nx = p.x + (x / l) * s, nz = p.z + (z / l) * s, e = Math.hypot(nx, nz); put(i, { x: nx, z: nz }, e < RING + 0.3 ? H : e < RING + 0.95 ? H / 2 : 0, x, z, 2.2); } else put(i, q, H, -q.x, -q.z, 0); }
      if (there && (!B.me || !c.talk.isOpen)) line(); return;
    }
    const a = B.me ? null : body[B.a]!, b = body[B.b]!;
    if (B.me) dial.show({ name: `You and ${F[B.b]!.name}`, sub: B.state === 'set' ? 'Wait for it' : b.mood === 'lean' ? 'Coming' : b.mood === 'lost' ? 'Off balance: shove' : 'Stay near the middle', marks: 'y'.repeat(B.won[0]) + 'n'.repeat(B.won[1]) + '.'.repeat(Math.max(0, 2 - Math.max(...B.won))) });
    if (B.state === 'set') { if (B.me && w) { w.pos.x = A0.x; w.pos.z = A0.z; w.vel.set(0, 0, 0); } if (B.t > 1.5) { B.state = 'on'; B.t = 0; say('Go!'); c.audio.rap('wood', 1, 1); } return; }
    if (B.state === 'on') {
      if (a) { const x = think(a, b, dt, sum); if (x) { shove(b, x.x, x.z, x.k); c.audio.rap('soft', 0.8, 0.9); heat = Math.max(heat, 0.35); } const y = think(b, a, dt, sum); if (y) { shove(a, y.x, y.z, y.k); c.audio.rap('soft', 0.8, 0.9); heat = Math.max(heat, 0.35); } if (B.t > 40) { const q = Math.hypot(a.x, a.z) < Math.hypot(b.x, b.z); (q ? b : a).mood = 'out'; } if (b.mood === 'out') point(0); else if (a.mood === 'out') point(1); }
      else if (w) {
        const was = b.mood, y = think(b, w.pos, dt, sum); if (b.mood === 'lean' && was !== 'lean') c.audio.rap('stone', 0.5, 0.3); if (b.mood === 'lost' && was === 'go') fans_(0.35);
        if (y) { w.push(V(y.x * y.k * 0.92, 2.1, y.z * y.k * 0.92)); c.audio.thump(0.9, 4); c.shake(0.5); heat = Math.max(heat, 0.5); } if (b.mood === 'out') point(0); else if (Math.hypot(w.pos.x, w.pos.z) > RING + 0.25 || w.jetting || w.pos.y > H + 2.4) { if (w.jetting) say('Jets. That is out.'); point(1); }
      }
    }
    // Where they are: somebody who has gone over the edge comes down on the floor below it.
    for (const [i, q] of (a ? [[B.a, a], [B.b, b]] : [[B.b, b]]) as [number, Pusher][]) { const e = Math.hypot(q.x, q.z); if (q.mood === 'out') { q.t += dt; const s = Math.max(0, 1 - q.t * 2) * 3 * dt; if (e < 5) { q.x += (q.x / e) * s; q.z += (q.z / e) * s; } } put(i, q, e < RING + 0.35 ? H : e < RING + 0.95 ? H / 2 : 0, -Math.sin(q.a), -Math.cos(q.a), q.mood === 'set' ? 1.2 : q.mood === 'go' ? 4 : 0); }
    const s = Math.floor(t * 2); if (s !== feet && B.state === 'on') { feet = s; c.audio.rap('drum', 0.35, 0.25 + 0.15 * (s % 4 === 0 ? 1 : 0)); }
    if (B.state === 'done' && B.t > 2.4) { if (B.won[0] > 1 || B.won[1] > 1) finish(); else line(); }
  });
};
export default room;
