import { clamp, damp, saturate, smoothstep } from '../../../core/math';
import { Feet, Frame, lie, t3, turn } from '../../../render/life-plans/kit/pose';
import { hideFor } from '../../../render/steads/lair-hide';
import { HEAD, HIPS, LEG, SEG, TOES, segZ, sleeperParts, sleeperShape } from '../../../render/steads/lair-sleeper';
import { K, Kit } from '../../../render/stationkit';
import type { Act, Sight } from '../../field';
import { V } from '../../places/open';
import type { Reins } from '../../ride';
import { Back } from './back';
import { Errand } from './errand';
import { Giant, type Move, type Words } from './giant';
import type { Lair } from './place';

const f = new Frame(t3(0, 1, 0).clone());
/** It dried out and went to sleep when this world lost its air, and is waiting for somebody to bring it a drink. */
export class Sleeper extends Giant {
  readonly long = 32; readonly words: Words; private awake = 0; private wet = 0; private on = false; private dish = { x: 0, z: 0 }; private ice: Errand; private ride: Back; private goal = { x: 0, z: 0, t: 0 }; private steam = 0; private hops = 0; private vault = false; private was = false;
  constructor(P: Lair) {
    super(P); const s = P.stead.seed, n = P.stead.name, air = !!P.body.def.atmosphere; this.pace = 2.4; this.turns = 0.5;
    this.words = {
      kind: 'the one that waits', hail: `Mind your step, there is ${n}. No. Behind you. The boulder with the feet.`, what: `It is alive. I know what it looks like. When things go badly for it, it pulls its feet in, dries out and stops. This one stopped ${air ? 'when the seas froze' : 'when the air went'}. I have put instruments on it. Once every nine days something in there goes tick.`,
      near: 'Near it? You can lean on it. I have had my lunch on it for years.', want: 'Water. That is all it is waiting for. There is ice round here, three good blocks would do. Put them in the dish by its mouth and turn on the heater. I would have done it myself, but I have a back.',
      fight: 'You could shoot it while it is asleep. Nobody would stop you. But it has come through everything this world could think of, and I would not like to be the one thing it did mind.', friend: 'It walked all the way round the camp this morning, and then it looked into my tent. You do not expect eight feet to be so quiet.', slain: 'The instrument still listens. I have not had the heart to take it off.', gone: 'The tracks go to the edge of the crater and stop. It must have jumped. I hope it jumped.',
      trophy: 'A claw', trophySay: `A claw as long as your forearm. In a microscope it shows one ring for every time it has dried out and come back.\n\nThere are four hundred and eleven rings.`,
    };
    this.make(sleeperShape(hideFor(P.body.def, s, P.soil())), 3000, sleeperParts);
    const q = P.level(1, 0, 6), me = Math.atan2(P.me.x, P.me.z); this.x = q.x; this.z = q.z; this.yaw = me; this.dish = { x: q.x + Math.sin(me) * 25, z: q.z + Math.cos(me) * 25 };
    const spots = [0, 1, 2, 3].map((i) => P.level(58 + i * 12, me + 1.1 + i * 1.35, 3));
    this.ice = new Errand(this, { id: 'ice', label: 'the ice', take: 'Pick up a block of ice', place: 'Put the ice in the dish', name: 'Ice', goal: 'Dish', spots, to: () => ({ ...this.dish, y: P.ground(this.dish.x, this.dish.z) + 0.6 }), reach: 4, lay: (i) => [Math.sin(i * 2.1) * 0.8, 0.1, Math.cos(i * 2.1) * 0.8], draw: (k, i) => { k.mat([0.55, 0.72, 0.82], K.leaf).at(0, 0, 0, () => k.lathe([[0.42, 0], [0.52, 0.2], [0.38, 0.52], [0.16, 0.66], [0, 0.68]], 6, { flat: true }), i); k.at(0.34, 0, 0.1, () => k.lathe([[0.2, 0], [0.24, 0.1], [0.1, 0.3], [0, 0.32]], 5, { flat: true })); }, got: (n2) => { if (n2 < 3) P.say2(n2 === 1 ? 'One block in the dish' : 'Two blocks in the dish', n2 === 1 ? 'Two more.' : 'One more.'); else P.say2('That is enough ice', 'Turn on the heater beside the dish.'); } });
    this.ride = new Back(this, { bone: 1, at: [0, 1.84, segZ(1)], far: 13, keys: [['W S', 'Walk on, slow down'], ['A D', 'Steer'], ['Space', 'Jump'], ['Shift', 'Hurry']], steer: (dt, k) => this.steer(dt, k) });
  }
  begin() { this.settle(0); if (this.P.did('friend')) { this.awake = 1; this.wet = 1; } }
  override build(k: Kit) {
    const P = this.P, d = this.dish, y = P.ground(d.x, d.z); P.plot([{ x: this.x, z: this.z, r: 24 }, { ...d, r: 6 }]); P.slice(() => k.at(d.x, y, d.z, () => { k.mat([0.34, 0.34, 0.35], K.metal).lathe([[0.9, 0], [1.4, 0.1], [2.2, 0.5], [2.15, 0.56], [1.3, 0.2], [0, 0.16]], 22); k.at(2.9, 0, 0, () => { k.mat([0.5, 0.24, 0.06], K.metal).box(0, 0.1, 0, 0.9, 1.1, 0.7, 0.06); k.mat([0.1, 0.1, 0.1], K.metal).box(0, 1.2, 0, 0.7, 0.06, 0.5, 0.02); k.glow([1, 0.45, 0.15], 1.2, K.lamp).box(-0.46, 0.5, 0, 0.03, 0.16, 0.34); k.mat([0.15, 0.15, 0.16], K.metal).rod([-0.4, 0.3, 0], [-1.3, 0.15, 0], 0.07, 7); }); }, this.yaw));
  }
  state() { return this.awake < 0.1 ? 'Asleep, and dry as a bone' : this.awake < 0.95 ? 'Waking up' : this.rider ? 'Carrying you' : 'Pottering about'; }
  protected override hum() { if (this.awake > 0.9) { this.c.audio.groan(this.loud() * 0.5); this.c.audio.purr(); } }
  protected live(dt: number) {
    const P = this.P; if (this.on && !this.was) { this.steam += dt; const d = this.dish; if (this.P.beat % 3 === 0) P.dust(d.x, P.ground(d.x, d.z) + 0.8, d.z, 1, 1.2, 1.2, 1); this.wet = saturate(this.wet + dt / 9); if (this.wet > 0.3) this.awake = saturate(this.awake + dt / 9); if (this.awake >= 1) { this.was = true; this.ice.gone(); this.voice(1); this.P.dust(this.x, this.body.at.y + 2, this.z, 30, 9, 4); P.befriend('It stretched one leg. Then it remembered that there were seven more.'); this.goal.t = 9; } }
    this.lift(dt, 0, 5); if (this.awake < 0.95) return this.halt(dt); const C = this.called; if (C) { C.t -= dt; if (this.walk(dt, C.x, C.z, this.pace * 2, 15, 0.7) < 17 || C.t < 0) { this.called = null; this.goal.t = 40; } return; }
    this.goal.t -= dt; if (this.goal.t < 0) { const q = P.level(25 + P.dice() * 55, P.dice() * 6.28, 3); this.goal = { ...q, t: 25 + P.dice() * 25 }; } if (this.goal.t > 14 && (this.goal.x || this.goal.z)) this.walk(dt, this.goal.x, this.goal.z, this.pace, 5); else { this.halt(dt); if (this.gap < 35) this.face(dt, this.toMe, 0.25); }
  }
  override whistled() { const a = this.toMe; this.called = { x: this.me.x - Math.sin(a) * 14, z: this.me.z - Math.cos(a) * 14, t: 90 }; return true; }
  private steer(dt: number, k: Reins) {
    const g = this.P.body.def.gravity, air = this.aloft > 0.15; if (!air) { this.yaw += k.turn * dt * 0.75; const v = k.go > 0 ? (k.rush ? 15 : 9) : k.go < 0 ? -2 : 0; this.v += (v - this.v) * damp(1.6, dt); if (k.input.pressed('Space')) { this.rise = Math.min(16, 5 + Math.sqrt(2 * g * 14)); this.aloft = 0.2; this.v *= 1.25; this.c.audio.whoosh(0.7); this.P.dust(this.x, this.body.at.y + 0.5, this.z, 20, 5, 5); } } else { this.yaw += k.turn * dt * 0.3; this.rise -= Math.max(1.4, g) * dt; this.aloft += this.rise * dt; if (this.aloft <= 0) { this.aloft = 0; this.rise = 0; this.c.audio.thump(1, 9); this.c.shake(0.35); this.P.dust(this.x, this.body.at.y + 0.5, this.z, 26, 6, 6); } }
    this.go(dt); const R = Math.hypot(this.x, this.z); if (R > 900) { this.x *= 900 / R; this.z *= 900 / R; }
  }
  let() { this.goal = { x: 0, z: 0, t: 14 }; }
  override acts(o: Act[]) {
    const P = this.P, d = this.dish; if (!this.friend) { if (!this.on) this.ice.acts(o); const a = this.yaw, hx = d.x + Math.cos(a) * 2.9, hz = d.z - Math.sin(a) * 2.9; if (!this.on && Math.hypot(hx - this.me.x, hz - this.me.z) < 4) o.push(P.offer('heater', hx, P.ground(hx, hz) + 1, hz, 2.6, 'Turn on the heater', () => { this.on = true; this.c.audio.rap('metal', 1, 1); this.voice(0.3, 'groan'); P.say2('The ice is melting', 'Give it a moment.'); }, { off: this.ice.n < 3 ? 'There is not enough ice in the dish' : null })); }
    else if (!this.rider && this.awake > 0.9 && this.near < 4) o.push(P.offer('ride', this.me.x, this.me.y + 1, this.me.z, 2, `Climb on to ${P.stead.name}`, () => { if (!this.c.ride(this.ride)) P.say2('You cannot climb on just now', 'Put away what you are doing first.'); }));
  }
  override sights(o: Sight[]) { if (!this.friend && !this.on) this.ice.sights(o); }

  // ---- For those who insist
  readonly moves: readonly Move[] = [
    { id: 'pounce', from: 8, to: 90, wind: 1.4, go: 1.5, rest: 2.6, mark: () => ({ x: this.me.x, z: this.me.z, r: 12 }), run: (q, dt) => { const k = Math.min(1, dt / Math.max(dt, (1 - q) * 1.5)); this.x += (this.spot.x - this.x) * k; this.z += (this.spot.z - this.z) * k; this.aloft = Math.sin(Math.PI * q) * 17; if (q >= 1 && !this.vault) { this.vault = true; this.aloft = 0; this.slam(this.spot.x, this.spot.z, 12, 32, 46 + 12 * this.phase); } }, end: () => { this.vault = false; this.aloft = 0; } },
    { id: 'roll', from: 0, to: 60, phase: 1, wind: 1.6, go: 2.6, rest: 2.4, begin: () => { this.fresh(); this.spot.copy(this.me); }, winding: (_q, dt) => { this.face(dt, this.toMe, 1.6); }, run: (q, dt) => { this.face(dt, this.toMe, 0.45); this.v = 21 * Math.sin(Math.PI * Math.min(1, q * 1.1)); this.go(dt); this.swipe(['body', 'head'], 26, 14); if (this.P.beat % 4 === 0) this.P.dust(this.x, this.body.at.y + 0.5, this.z, 6, 5, 5); } },
    { id: 'claw', from: 0, to: 12, wind: 0.9, go: 0.5, rest: 1.3, begin: () => this.fresh(), run: () => { this.swipe(['leg0', 'leg1', 'head'], 18, 10); } },
  ];
  protected stalk(dt: number) { this.awake = this.wet = Math.max(this.awake, saturate(this.awake + dt)); this.aloft = Math.max(0, this.aloft - dt * 12); this.walk(dt, this.me.x, this.me.z, this.pace * (1.9 + 0.5 * this.phase), 12, 0.8); }

  protected pose(dt: number) {
    const P = this.body.pose, S = this.body.S, T = S.t, roll = this.ply('roll'), claw = this.ply('claw'), pounce = this.ply('pounce'), down = this.mood === 'dead' || this.mood === 'beaten' || this.mood === 'dazed'; S.v = this.v; S.walk = this.pace; if (down) this.aloft = Math.max(0, this.aloft - dt * 14);
    const fl = smoothstep(0, 2, this.aloft), ball = S.spring(0, (1 - this.awake) * 0.85 + (roll.on && roll.go > 0 && roll.go < 1 ? 0.9 : roll.wind * 0.4), 0.8, 0.9), F = (S.feet ??= new Feet(TOES.map(([x, , z]) => [x, z] as const), { step: 0.55, lift: 0.22, time: 0.9, groups: [0, 1, 1, 0, 0, 1, 1, 0], slack: 0.5, heavy: 0.3 })), at = F.step(S), B = F.plane(lie);
    this.hops = roll.on && roll.go > 0 && roll.go < 1 ? this.hops + dt * 5.5 : this.hops * Math.exp(-dt * 4); const spin = roll.on && roll.go > 0 && roll.go < 1 ? this.hops : 0, shrink = 0.72 + 0.28 * S.spring(1, this.wet, 0.4, 1), breathe = 1 + 0.012 * Math.sin(T * 0.8) * this.awake, wob = Math.sin(T * 3.1) * 0.03 * saturate(Math.abs(this.v) / 3) * (1 - ball), squat = pounce.wind * (pounce.go > 0 ? 0 : 1) * 0.3;
    f.set(t3(wob, (1 - fl) * B.y + 1 - 0.44 * ball - 0.34 * Math.max(ball * 0.6, down ? 0.7 : 0) - squat + 0.03 * Math.sin(T * 6.2) * saturate(Math.abs(this.v) / 3), 0), turn(clamp(-B.ahead * 0.7, -0.4, 0.4) * (1 - fl) + fl * clamp(-this.rise * 0.03, -0.4, 0.4) + spin, 0, clamp(-B.left * 0.7, -0.4, 0.4) * (1 - fl) + wob * 2 + (this.mood === 'dead' ? 0.6 : 0)));
    // The body is a string of soft barrels that curls up on itself.
    const side = S.spring(2, clamp(S.spin * 0.5, -0.35, 0.35), 0.8, 0.8), curl = ball * 0.4; let y = 0, z = 0.0, a = curl * 1.0, x = 0, b = 0; const mid = 2, pos: [number, number, number, number, number][] = []; pos[mid] = [0, 1, segZ(mid), 0, 0];
    for (const d of [1, -1]) { x = 0; y = 1; z = segZ(mid); a = 0; b = 0; for (let i = mid - d; i >= 0 && i < SEG; i -= d) { a += curl; b += side * 0.5; y -= Math.sin(a) * 0.68 * 0.9; z += d * Math.cos(a) * 0.68; x += d * Math.sin(b) * 0.3 + Math.sin(T * 2.2 + i) * 0.006; pos[i] = [x, y, z, d * a, d * b]; } }
    for (let i = 0; i < SEG; i++) { const q = pos[i]!, sw = 1 + 0.02 * Math.sin(T * 0.8 - i * 0.7) * this.awake; P.put(i, f.at(q[0], q[1], q[2]), f.q.clone().multiply(turn(q[3], q[4], 0)), shrink * breathe * sw); }
    const m = this.body.into(V().copy(this.me)), see = this.awake > 0.8 && !down && Math.hypot(m.x, m.z) < 6 && m.z > -0.5 && !this.rider, h0 = pos[0]!, root = f.at(h0[0], h0[1] - 0.04 - 0.25 * curl, h0[2] + 0.3 * Math.cos(h0[3])), nod = S.spring(3, h0[3] * 1.3 + (see ? clamp(0.25 - m.y * 0.1, -0.5, 0.4) : 0.12 * Math.sin(T * 0.45)) + (down ? 0.4 : 0), 0.6, 0.7), yaw = S.spring(4, see ? clamp(Math.atan2(m.x, m.z), -0.7, 0.7) : 0.25 * Math.sin(T * 0.33) * this.awake + side, 0.6, 0.7); P.put(HEAD, root, f.q.clone().multiply(turn(nod, yaw, 0)), shrink * (1 - 0.18 * ball));
    HIPS.forEach((h, i) => { const sg = Math.floor(i / 2), g = at[i]!, hip = P.where(sg, h, t3()), c0 = claw.on && i < 2 ? claw.wind * (claw.go > 0 && claw.go < 1 ? 0 : 0.8) : 0, paddle = Math.sin(T * 2.6 + i * 1.3), ax = f.at(TOES[i]![0] * 0.95, 0.28 + 0.12 * paddle, TOES[i]![2] + 0.16 * paddle), foot = t3(g.x, g.y + c0, g.z + c0 * 0.4).lerp(ax, Math.max(fl, down && this.mood === 'dead' ? 0.6 : 0)), tuck = P.where(sg, [h[0] * 0.92, 0.45, h[2]], t3()); foot.lerp(tuck, saturate(ball * 1.15)); P.seg(LEG + i, hip, foot, t3(0, 0, 1), shrink * (1 - 0.35 * ball)); });
    this.body.lids = 0; this.body.glow = this.awake; this.body.where(HEAD, [0, 0.95, 2.5], this.nose);
  }
}
