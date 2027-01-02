import { TAU, clamp, damp, saturate, smoothstep } from '../../../core/math';
import { Feet, Frame, lie, points, t3, turn } from '../../../render/life-plans/kit/pose';
import { hideFor } from '../../../render/steads/lair-hide';
import { AB, FORE, HEAD, HIND, HIPS, HORN, LEG, MID, ROOT, ROOT2, TIP, TIP2, TOES, mothParts, mothShape } from '../../../render/steads/lair-moth';
import { K, Kit, type Glints } from '../../../render/stationkit';
import type { Hill } from '../../../universe/lair';
import type { Act, Sight } from '../../field';
import { V } from '../../places/open';
import type { Reins } from '../../ride';
import { Back } from './back';
import { Chores } from './errand';
import { Giant, type Move, type Words } from './giant';
import type { Lair } from './place';

const f = new Frame(t3(0, 1.15, 0).clone()), ab = points(3), LEN = [MID, TIP].map((b, i) => Math.hypot(b[0] - [ROOT, MID][i]![0], b[2] - [ROOT, MID][i]![2])), LEN2 = Math.hypot(TIP2[0] - ROOT2[0], TIP2[2] - ROOT2[2]);
/** It sleeps on its hill all day and looks like part of it. At dusk it wants a light to go to, and the last one went out. */
export class Moth extends Giant {
  readonly long = 64; readonly words: Words; private doing: 'sleep' | 'wake' | 'fly' | 'come' | 'stand' = 'sleep'; private left = 0; private H!: Hill; private mast = { x: 0, z: 0 }; private spot2 = { x: 0, z: 0 }; private lit = false; private round = 0; private cable: Chores; private ride: Back; private spread = 0; private beat = 0; private wire: { visible: boolean } | null = null; private shed = 0; private dived = false; private called3 = false;
  constructor(P: Lair) {
    super(P); const s = P.stead.seed, n = P.stead.name; this.pace = 3; this.turns = 0.5; this.round = P.rng.range(0, TAU);
    this.words = {
      kind: 'the moth on the hill', hail: `Keep your voice down until dark. ${n} is asleep. Up there. No, that is not a rock.`, what: `A moth. She sleeps up there from sunrise to sunset, and then she goes round and round looking for something. I think it is the lantern. There used to be a great lantern down here, and she came to it every night.`,
      near: 'By day you can walk right up the hill, if you go round to the easy side. She will not wake. At night, stay out from under the wings.', want: 'Light the lantern for her, after sunset. And when she comes down, look at her legs. She flew through a mast once. She has been dragging the cable ever since.',
      fight: 'Some people from the coast, with nets. They went home with no eyebrows. It is the dust, off the wings. It gets into everything.', friend: 'She comes down without the lantern now. She came down for my lamp last night. I had to ask her to move, so that I could find the door.', slain: 'I have left the lantern lit. I do not know why. There are only ordinary moths.', gone: 'I saw her go over the sea. You would have thought it was a cloud, except for the eyes.',
      trophy: 'A scale from her wing', trophySay: `One scale, as long as your hand. It weighs nothing. In the dark it still glows a little, about as much as a watch.\n\n${n} had some millions of them.`,
    };
    this.make(mothShape(hideFor(P.body.def, s, P.soil())), 2600, mothParts);
    this.cable = new Chores(this, { id: 'cable', label: 'Cut the cable', name: 'Cable', hold: 2, reach: 4, told: () => this.lit && this.doing === 'stand', off: () => (this.doing === 'stand' ? null : 'Wait until she has settled'), at: [0, 3, 4].map((i) => () => { if (this.doing !== 'stand' && !this.cable.n) return null; const p = this.body.where(LEG + 1 + i * 2, TOES[i]!, V()); return { x: p.x, y: P.ground(p.x, p.z) + 1, z: p.z }; }), on: (_i, k) => { this.c.audio.rap('metal', 1, 2); this.voice(0.6); if (k < 3) this.c.say(k === 1 ? 'One loop is off' : 'Two loops are off', 'The rest is round her other legs.'); else { if (this.wire) this.wire.visible = false; P.befriend('She shook all six legs, one after the other. Then she did it again.'); this.doing = 'stand'; this.left = 60; } } });
    this.ride = new Back(this, { bone: 0, at: [0, 1.62, 0.2], far: 18, keys: [['Mouse', 'Look where to go'], ['W S', 'Faster, slower'], ['Space C', 'Up, down']], steer: (dt, k, to) => this.steer(dt, k, to) });
  }
  begin() {
    const P = this.P, a = P.rng.range(0, TAU), me = Math.atan2(P.me.x, P.me.z); this.H = { x: Math.sin(a) * 30, z: Math.cos(a) * 30, R: 92, h: 42, way: me, top: 15, seed: P.stead.seed % 1000 }; P.hill(this.H); this.x = this.H.x; this.z = this.H.z; this.yaw = me + 0.5; this.settle(0); this.mast = P.level(132, me + 0.55, 6); const q = Math.hypot(this.mast.x, this.mast.z); this.spot2 = { x: this.mast.x * (1 - 26 / q), z: this.mast.z * (1 - 26 / q) }; if (!this.day && P.did('friend')) this.doing = 'fly';
  }
  override build(k: Kit) {
    const P = this.P, m = this.mast, y = P.ground(m.x, m.z), stone = P.look.rock.map((v) => v * 1.3 + 0.05) as [number, number, number]; P.S.box({ x: m.x, z: m.z, r: 0, hx: 1.5, hz: 1.5, y0: y - 1, y1: y + 9 }); P.plot([{ x: m.x, z: m.z, r: 5 }, { ...this.spot2, r: 24 }]);
    P.slice(() => k.at(m.x, y - 0.6, m.z, () => { k.mat(stone, K.leaf).lathe([[3.4, 0], [3.2, 0.9], [2.3, 1], [2.1, 1.9], [1.2, 2.1], [0.85, 7], [1.5, 7.5], [1.5, 7.9], [0, 7.9]], 10, { flat: true }); k.mat([0.24, 0.16, 0.08], K.metal); for (let i = 0; i < 8; i++) { const q = (i / 8) * TAU; k.rod([Math.sin(q) * 1.2, 7.9, Math.cos(q) * 1.2], [Math.sin(q) * 1.35, 11.2, Math.cos(q) * 1.35], 0.07, 6); } k.at(0, 11.1, 0, () => k.lathe([[1.75, 0], [1.5, 0.3], [0.6, 1.3], [0.16, 1.5], [0.16, 2.1], [0, 2.2]], 10)); k.mat([0.5, 0.46, 0.38], K.leaf).at(0, 7.9, 0, () => k.lathe([[0.8, 0], [0.95, 0.5], [0.6, 0.7], [0, 0.72]], 12)); }));
    if (!P.did('friend')) P.slice(() => { const w = new Kit(); w.mat([0.09, 0.08, 0.075], K.metal); for (const [x0, r, h] of [[0, 0.9, 0.1], [0.3, 1.1, 0.35], [-0.2, 1, 0.6]] as const) for (let i = 0; i < 16; i++) { const a0 = (i / 16) * TAU, a1 = ((i + 1) / 16) * TAU; w.rod([x0 + Math.sin(a0) * r, h + 0.1 * Math.sin(a0 * 2), Math.cos(a0) * r], [x0 + Math.sin(a1) * r, h + 0.1 * Math.sin(a1 * 2), Math.cos(a1) * r], 0.09, 5); } for (let i = 0; i < 9; i++) w.rod([0.9 + i * 1.5, 0.3 + Math.sin(i * 1.7) * 0.2, -i * 2], [0.9 + (i + 1) * 1.5, 0.3 + Math.sin((i + 1) * 1.7) * 0.2, -(i + 1) * 2], 0.09, 5); const d = this.deck(LEG + 9, TOES[4]!, 0.1); d.on = false; this.wire = d.group; P.part(w, d.group); }); this.glowAt = P.lamp(m.x, y + 9.6, m.z, [1, 0.72, 0.36], 0, 46); if (this.lit) this.light();
  }
  private glowAt: { p: number } | null = null;
  private light() { this.lit = true; if (this.glowAt) { this.glowAt.p = 90; this.P.relight(); } this.P.flame(this.mast.x, this.P.ground(this.mast.x, this.mast.z) + 8.1, this.mast.z, 1.5, 0.3); }
  private get day() { const h = this.P.hour; return h > 5.9 && h < 18.2; }
  state() { return this.doing === 'sleep' ? 'Asleep' : this.doing === 'wake' ? 'Waking up' : this.doing === 'stand' ? 'Sitting still' : this.doing === 'come' ? 'Coming down' : 'Flying round and round'; }
  override shine(g: Glints, k: number) { if (this.lit) { const m = this.mast, y = this.P.ground(m.x, m.z) + 9.2; g.add(m.x, y, m.z, 7, 1 * k, 0.7 * k, 0.34 * k); } }
  protected override hum() { if (this.doing !== 'sleep') this.voice(0.6); }

  protected live(dt: number) {
    const P = this.P, H = this.H; this.left -= dt;
    switch (this.doing) {
      case 'sleep': this.halt(dt); this.lift(dt, 0, 5); if (!this.day || this.called) { this.doing = 'wake'; this.left = 4.5; this.voice(0.8); if (this.gap < 260) P.say2(`${P.stead.name} is waking up`, 'Look up at the hill.'); } return;
      case 'wake': this.halt(dt); if (this.left < 0) { this.doing = 'fly'; this.left = 30; this.P.dust(this.x, this.body.at.y + 1, this.z, 30, 16, 9); this.c.audio.whoosh(this.loud()); } return;
      case 'fly': {
        if (this.called) { this.called.t -= dt; this.doing = 'come'; return; } if (this.day) { if (this.fly(dt, H.x, H.z, this.gap2(H) < 40 ? 1.5 : 24, 13) < 7 && this.aloft < 5) { this.doing = 'sleep'; this.v = 0; } return; }
        if (this.lit && !P.did('friend') && !this.called3) { this.called3 = true; P.say2(`${P.stead.name} has seen the light`, 'Stand clear. She needs room to land.'); } if (this.lit && !P.did('friend')) { this.doing = 'come'; return; }
        this.round += dt * 0.11; const r = 118 + 26 * Math.sin(this.round * 1.7); this.fly(dt, Math.sin(this.round) * r, Math.cos(this.round) * r, 34 + 12 * Math.sin(this.round * 2.3), 15); return;
      }
      case 'come': { const to = this.called ?? this.spot2, d = this.fly(dt, to.x, to.z, Math.min(40, Math.max(0, this.gap2(to) - 12) * 0.55), 15, 0.8); this.coming += dt; if (d < (this.coming > 25 ? 34 : 16) && this.aloft < (this.coming > 25 ? 9 : 2.5)) { this.coming = 0; this.doing = 'stand'; this.left = this.called ? 70 : 240; this.called = null; this.P.dust(this.x, this.body.at.y + 1, this.z, 40, 18, 10); this.c.audio.whoosh(this.loud()); } return; }
      case 'stand': this.halt(dt); this.lift(dt, 0, 5); if (this.left < 0 || this.day && !P.did('friend')) { this.doing = this.day && this.gap2(H) < 20 ? 'sleep' : 'fly'; this.left = 30; } return;
    }
  }
  /** Seconds on the way down: a landing that takes too long is made where she is. */ private coming = 0;
  private gap2(p: { x: number; z: number }) { return Math.hypot(p.x - this.x, p.z - this.z); }
  override whistled() { if (this.doing === 'stand' && this.gap < 40) return true; const a = this.toMe; this.called = { x: this.me.x - Math.sin(a) * 26, z: this.me.z - Math.cos(a) * 26, t: 60 }; if (this.doing === 'stand') this.doing = 'fly'; return true; }
  override rested() { if (!this.day && this.doing === 'sleep') { this.doing = 'wake'; this.left = 2.5; } else if (this.day && !this.called) { this.doing = 'sleep'; this.x = this.H.x; this.z = this.H.z; this.aloft = 0; this.v = 0; this.settle(0); } }
  private steer(dt: number, k: Reins, to: number) {
    this.doing = 'stand'; this.left = 60; const up = this.ride.tilt, on = this.aloft > 1 || k.lift > 0 || k.go > 0; this.face(dt, this.yaw - to, 0.95 * saturate(Math.abs(to) * 2)); const want = on ? (k.go > 0 ? 24 : k.go < 0 ? 5 : 15) * (k.rush ? 1.5 : 1) * saturate(this.aloft / 4) : 0; this.v += (want - this.v) * damp(0.8, dt); this.go(dt); const vy = Math.max(k.lift * 9, k.go > 0 && this.aloft < 4 ? 6 : k.lift * 9) + (on && this.aloft > 3 ? clamp(up, -0.8, 0.7) * this.v * 0.8 : 0); this.rise += (vy - this.rise) * damp(1.8, dt); if (this.aloft > 130) this.rise = Math.min(0, this.rise); this.aloft = Math.max(0, this.aloft + this.rise * dt);
    const R = Math.hypot(this.x, this.z), M = 1500; if (R > M) { this.x *= M / R; this.z *= M / R; if (!this.edge) { this.edge = true; this.P.say2('She will not go further than this', 'Her hill is behind you.'); } } else if (R < M - 200) this.edge = false;
  }
  private edge = false;
  let() { this.doing = 'stand'; this.left = 45; }

  override acts(o: Act[]) {
    const P = this.P, m = this.mast; if (!this.lit && !P.did('friend')) o.push(P.offer('lantern', m.x, P.ground(m.x, m.z) + 1, m.z, 5, 'Light the great lantern', () => { this.light(); this.c.audio.whoosh(0.8); P.say2('The great lantern is lit', 'Now watch the sky.'); }, { hold: 1.8, off: this.day ? 'She is asleep. Light it after sunset' : null })); this.cable.acts(o);
    if (P.did('friend') && !this.rider && this.aloft < 1.5 && this.doing !== 'fly' && this.near < 6) o.push(P.offer('ride', this.me.x, this.me.y + 1, this.me.z, 2, `Climb on to ${P.stead.name}`, () => { if (!this.c.ride(this.ride)) P.say2('You cannot climb on just now', 'Put away what you are doing first.'); else if (this.doing === 'sleep') this.doing = 'stand'; }));
  }
  override sights(o: Sight[]) { const P = this.P, m = this.mast; if (P.did('friend')) return; if (!this.lit && P.did('told')) o.push({ key: 'mast', pos: P.out(m.x, P.ground(m.x, m.z) + 13, m.z), label: 'Great lantern', sub: this.day ? 'After sunset' : undefined, edge: true }); this.cable.sights(o); }

  // ---- For those who insist
  readonly moves: readonly Move[] = [
    { id: 'dust', from: 0, to: 90, wind: 1.5, go: 1.2, rest: 1.6, begin: () => { this.shed = 0; }, run: (q) => { const n = 3 + this.phase; while (this.shed < n && q > this.shed / n) { const i = this.shed++, a = this.P.dice() * TAU, r = i ? 5 + this.P.dice() * 11 : 0; this.lob(this.body.where(FORE, MID, V()), this.me.x + Math.sin(a) * r, this.me.z + Math.cos(a) * r, 5, 16, 1.9 + i * 0.15, true); } } },
    { id: 'gust', from: 0, to: 60, wind: 1.3, go: 0.9, rest: 1.4, mark: () => ({ x: this.x + Math.sin(this.yaw) * 20, z: this.z + Math.cos(this.yaw) * 20, r: 17 }), run: (q) => { if (q > 0.35 && !this.dived) { this.dived = true; this.c.audio.whoosh(1); this.P.dust(this.spot.x, this.P.ground(this.spot.x, this.spot.z) + 1, this.spot.z, 40, 15, 16); const l = Math.hypot(this.me.x - this.spot.x, this.me.z - this.spot.z); if (l < 17) this.strike(12, Math.sin(this.yaw), Math.cos(this.yaw), 20); } }, end: () => { this.dived = false; } },
    { id: 'dive', from: 12, to: 90, phase: 1, wind: 1.8, go: 1, rest: 3.6, mark: () => ({ x: this.me.x, z: this.me.z, r: 11 }), run: (_q, dt) => { const d = Math.hypot(this.spot.x - this.x, this.spot.z - this.z); this.face(dt, Math.atan2(this.spot.x - this.x, this.spot.z - this.z), 3); this.v = Math.min(46, d * 3); this.go(dt); this.aloft += -this.aloft * damp(5, dt); if (!this.dived && d < 9 && this.aloft < 3) { this.dived = true; this.slam(this.spot.x, this.spot.z, 11, 30, 30); } }, end: () => { this.dived = false; } },
  ];
  protected stalk(dt: number) { this.doing = 'fly'; const a = this.toMe + 0.4 * Math.sin(this.t * 0.3), d = this.gap; this.fly(dt, this.me.x - Math.sin(a) * 26, this.me.z - Math.cos(a) * 26, 9 + 3 * Math.sin(this.t * 0.6), 13 + 3 * this.phase, 1.2); this.face(dt, this.toMe, d < 45 ? 1.3 : 0.3); }

  protected pose(dt: number) {
    const P = this.body.pose, S = this.body.S, T = S.t, dive = this.ply('dive'), gust = this.ply('gust'), dust = this.ply('dust'), down = this.mood === 'dead' || this.mood === 'beaten' || this.mood === 'dazed', asleep = this.doing === 'sleep' && this.mood === 'calm'; S.v = this.v; if (down) this.lift(dt, 0, 16); if (this.mood === 'leaving') this.lift(dt, 60, 9);
    const fly = S.spring(0, this.aloft > 0.6 && !down ? 1 : 0, 0.7, 1), wake = this.doing === 'wake' ? 1 : 0; this.spread += ((fly > 0.3 || wake || gust.on || dust.on ? 1 : down ? 0.85 : this.doing === 'stand' ? 0.35 : 0) - this.spread) * damp(1.5, dt); const hz = gust.go > 0 && gust.go < 1 ? 1.6 : wake ? 2.4 : 0.55 + 0.35 * saturate((this.rise + 3) / 9) - (dive.go > 0 && dive.go < 1 ? 0.5 : 0); this.beat += dt * hz * TAU;
    const amp = fly * (0.62 + 0.03 * clamp(this.rise, -6, 6)) + (wake ? 0.12 : 0) + (gust.go > 0 && gust.go < 1 ? 0.5 : 0) + (dust.on && dust.go < 1 ? 0.3 : 0), flap = (lag: number) => Math.sin(this.beat - lag) * amp, rest = Math.sin(T * 0.5) * 0.025, F = (S.feet ??= new Feet(TOES.map(([x, , z]) => [x, z] as const), { step: 0.5, lift: 0.2, time: 1, groups: [0, 1, 1, 0, 0, 1], slack: 0.5 })), at = F.step(S), B = F.plane(lie);
    const low = S.spring(1, asleep || down ? 1 : 0, 0.4, 0.9), y = 1.15 + (fly > 0.02 ? 0 : B.y) - 0.38 * low - Math.cos(this.beat - 0.5) * amp * 0.16 + rest, bank = S.spring(2, clamp(S.spin * 0.9, -0.55, 0.55) * fly, 0.5, 0.9), pitch = S.spring(3, fly * clamp(0.1 - this.rise * 0.035 - (gust.wind > 0 ? 0.35 * gust.wind : 0), -0.6, 0.5) + (1 - fly) * clamp(-B.ahead * 0.7, -0.4, 0.4), 0.6, 0.9);
    f.set(t3(0, y, 0), turn(pitch, 0, bank + (1 - fly) * clamp(-B.left * 0.7, -0.4, 0.4))); P.hang(0, f);
    // Wings, which come out from over its back and go to work.
    const sp = smoothstep(0, 1, this.spread); for (const [i, s] of [1, -1].entries()) {
      const root = f.at(s * ROOT[0], ROOT[1], ROOT[2]), a1 = flap(0) + 0.1 * sp - (gust.wind > 0 && gust.go === 0 ? -0.5 * gust.wind : 0), a2 = flap(0.75), sw = (1 - sp) * 1.28, d1 = f.dir(s * Math.cos(sw) * Math.cos(a1), Math.sin(a1) - (1 - sp) * 0.16, -Math.sin(sw) + 0.25 * sp), up = f.dir(s * (-Math.sin(a1) + (1 - sp) * 0.45), 1, 0), mid = t3().copy(root).addScaledVector(d1.normalize(), LEN[0]!), d2 = f.dir(s * Math.cos(sw * 1.05) * Math.cos(a2), Math.sin(a2) * 1.1 - (1 - sp) * 0.2, -Math.sin(sw * 1.05) + 0.14 * sp).normalize(), tip = t3().copy(mid).addScaledVector(d2, LEN[1]!); P.seg(FORE + i * 2, root, mid, up); P.seg(FORE + 1 + i * 2, mid, tip, up);
      const r2 = f.at(s * ROOT2[0], ROOT2[1] - (1 - sp) * 0.06, ROOT2[2]), a3 = flap(0.45) * 0.85, sw2 = (1 - sp) * 0.72, c0 = 0.82, s0 = 0.57, dx = c0 * Math.cos(sw2) - s0 * Math.sin(sw2), dz = -(s0 * Math.cos(sw2) + c0 * Math.sin(sw2)), d3 = f.dir(s * dx * Math.cos(a3), Math.sin(a3) * 0.9 - (1 - sp) * 0.16, dz).normalize(); P.seg(HIND + i, r2, t3().copy(r2).addScaledVector(d3, LEN2), f.dir(s * (-Math.sin(a3) + (1 - sp) * 0.4), 1, 0));
    }
    // The tail end follows a little late.
    const droop = S.spring(4, fly * (0.16 + this.rise * 0.02) + 0.03, 0.6, 0.4), sway = S.spring(5, clamp(S.spin, -0.8, 0.8) * 0.3, 0.5, 0.4); ab[0]!.copy(f.at(0, 1.05, -0.45)); for (let i = 1; i <= 3; i++) ab[i]!.copy(f.at(sway * i * i * 0.16, 1.05 - 0.083 * i - droop * i * i * 0.16 + Math.sin(T * 0.9 - i) * 0.012, -0.45 - 0.66 * i)); P.string(AB, ab, 3, f.dir(0, 1, 0));
    const m = this.body.into(V().copy(this.me)), see = !asleep && !down && Math.hypot(m.x, m.z) < 9 && !this.rider, q = turn(pitch * 0.5 + S.spring(6, asleep ? 0.55 : down ? 0.7 : see ? clamp(0.1 + (1.1 - m.y) * 0.12, -0.4, 0.6) : 0.05, 0.5, 0.9), S.spring(7, see ? clamp(Math.atan2(m.x, m.z), -0.7, 0.7) : 0, 0.5, 0.9), bank); P.put(HEAD, f.at(0, 1.15, 0.7), q);
    for (const [i, s] of [1, -1].entries()) { const o = P.where(HEAD, [s * 0.14, 1.36, 1.02], t3()), w = 0.1 * Math.sin(T * 0.8 + i * 2) + 0.05 * Math.sin(T * 5.1) * (asleep ? 0 : 1), back = S.spring(8 + i, fly * 0.3 + low * 0.9, 0.5, 0.6), d = f.dir(s * (0.52 + w + 0.5 * low), 0.38 - back * 0.25 + w * 0.4, 0.72 - back * 0.9).normalize(); P.seg(HORN + i, o, t3().copy(o).addScaledVector(d, 0.99), f.dir(0, 1, -0.5)); }
    TOES.forEach((h, i) => { const hip = f.at(HIPS[i]![0], HIPS[i]![1], HIPS[i]![2]), air = f.at(h[0] * 0.55, 0.52, h[2] * 0.75 - 0.35), g = at[i]!, foot = t3(g.x, g.y + 0.02, g.z).lerp(air, smoothstep(0, 1, fly)); if (down && this.mood === 'dead') foot.set(h[0] * 0.8, B.y + 0.1, h[2] * 0.7); P.reach(LEG + i * 2, LEG + 1 + i * 2, hip, foot, f.dir(Math.sign(h[0]) * 0.55, 1, 0)); });
    this.body.lids = 0; this.body.glow = asleep ? 0.12 : down ? 0.3 : 1 + 0.5 * this.flinch; this.body.where(HEAD, [0, 1.1, 1.3], this.nose); if (fly > 0.8 && this.P.beat % 5 === 0 && this.gap < 300) { const w = this.body.where(FORE + 1 + (this.P.beat % 2) * 2, [(this.P.beat % 2 ? -1 : 1) * TIP[0], TIP[1], TIP[2]], V()); this.P.glimmer(w.x, w.y, w.z); }
  }
}
