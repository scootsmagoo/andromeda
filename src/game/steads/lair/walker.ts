import { TAU, clamp, damp, lerp, saturate, smoothstep, type Rgb } from '../../../core/math';
import { Feet, Frame, lie, t3, turn } from '../../../render/life-plans/kit/pose';
import { hideFor } from '../../../render/steads/lair-hide';
import { FOOT, HEAD, HIP, JAW, LONG, N0, NECK, SIZE, TAIL, TOP, backAt, drawRuins, walkerParts, walkerRuins, walkerShape } from '../../../render/steads/lair-walker';
import { K, Kit } from '../../../render/stationkit';
import type { Act, Sight } from '../../field';
import { V, type Soul, type V3 } from '../../places/open';
import { Errand } from './errand';
import { Giant, type Deck, type Move, type Words } from './giant';
import type { Lair } from './place';

const f = new Frame(t3(0, 1.3, 0).clone()), neck = Array.from({ length: NECK + 1 }, () => V());
const LADDER = -LONG * SIZE * 0.93;
/** The hill that walks. It goes the same way round every day, with what is left of a village on its back, and it has had something in its foot for a hundred years. */
export class Walker extends Giant {
  readonly long = 72; private round: { x: number; z: number }[] = []; private leg = 0; private doing: 'walk' | 'rest' | 'eat' = 'rest'; private left = 30; private kneel = 1; private look = 0; private browse = 0; private top!: Deck; private tenant!: Soul; private melon!: Errand; private slab = { x: 0, z: 0 }; private fed = 0; private pulled = 0; private hurtFoot = 3; private gape = 0; private ruins; private ground2: (x: number, z: number) => number; private tugAt = 0;
  readonly words: Words;
  constructor(P: Lair) {
    super(P); const s = P.stead.seed, n = P.stead.name, soil = P.soil(), ph = s % 6; this.pace = 2.3; this.turns = 0.11; this.ruins = walkerRuins(s);
    this.words = {
      kind: 'the hill that walks', hail: `Careful where you put that. ${n} comes past here. Have you seen how large the footprints are? You are sitting in one.`,
      what: `A tortoise, if you like. The village on its back was built when it had been lying still for two hundred years. Then one morning it got up. Most people jumped.`,
      near: 'Walk beside it and it will never tread on you. It is very careful. It sits down to rest twice on every round, and then there is a rope ladder at the back.',
      want: `It limps. You will have seen. There is an anchor in its left hind foot, a ship’s anchor, and nobody knows where from. It will only hold still while it is eating. It likes the yellow melons. Put three of them on the flat stone.`,
      fight: 'My great-uncle, with a cannon. It stepped on the cannon. Not on him. He talked about that for the rest of his life, how it had moved its foot.',
      friend: `It does not limp any more. Did you hear that? Four feet. I had never heard four. Ring the bell up there, it knows what you mean by it.`, slain: 'It is very quiet. I keep getting up at the time it goes past.', gone: 'I followed the prints as far as the river. They do not come out on the other side.',
      trophy: 'The bell', trophySay: `The bell from ${n}’s back. Inside the rim somebody has scratched the days, in fives, for two hundred and six years.\n\nThe last mark is this morning’s.`,
    };
    this.make(walkerShape(hideFor(P.body.def, s, soil, { scale: 0.5, lies: 0.6 }), s), 4200, walkerParts); this.top = this.deck(0, [0, TOP, 0], LONG * SIZE * 1.06, (x, z) => { const h = backAt(x / SIZE, z / SIZE, ph); return h === null ? null : (h - TOP) * SIZE; }); this.ground2 = (x, z) => this.top.high!(x, z) ?? -6;
  }
  begin() {
    const P = this.P; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; let best = { x: 0, z: 0 }, c = 1e9; for (const r of [78, 92, 64, 104, 50]) { const x = Math.sin(a) * r, z = Math.cos(a) * r, h = P.ground(x, z), w = P.body.def.ocean && h + P.site.h < 0.8 ? 40 : 0, k = Math.abs(h) * 0.5 + w + Math.abs(r - 84) * 0.04; if (k < c) { c = k; best = { x, z }; } } this.round.push(best); }
    this.leg = P.rng.int(0, 11); const p = this.round[this.leg]!, q = this.round[(this.leg + 1) % 12]!; this.x = p.x; this.z = p.z; this.yaw = Math.atan2(q.x - p.x, q.z - p.z); this.settle(0); this.leg = (this.leg + 1) % 12;
    const s = P.level(34, this.yaw + 2, 4); this.slab = s; const leaf = (P.body.def.flora?.leaf ?? [0.16, 0.18, 0.06]) as Rgb; this.melon = new Errand(this, { id: 'melon', label: 'the melon', take: 'Pick the yellow melon', place: 'Put the melon on the stone', name: 'Yellow melon', goal: 'Flat stone', spots: [0, 1, 2, 3, 4].map((i) => P.level(44 + i * 7, this.yaw + 1.2 + i * 1.05, 2)), to: () => ({ x: s.x, y: P.ground(s.x, s.z) + 0.55, z: s.z }), reach: 5, lay: (i) => [Math.sin(i * 2.1) * 0.9, 0, Math.cos(i * 2.1) * 0.9], took: () => { if (this.melon.n === 0) P.say2('A melon the size of your head', 'Put three of them on the flat stone.'); P.did('told', true); },
      draw: (k, i) => { k.mat([0.62, 0.42, 0.06], K.leaf).lathe([[0, 0], [0.34, 0.1], [0.44, 0.38], [0.3, 0.68], [0, 0.76]], 12); k.mat(leaf, K.leaf); for (let j = 0; j < 6; j++) { const a = j * 1.05 + i; k.quad([0, 0.1, 0], [Math.sin(a) * 1.1, 0.45, Math.cos(a) * 1.1], [Math.sin(a + 0.35) * 1.5, 0.2, Math.cos(a + 0.35) * 1.5], [Math.sin(a + 0.6) * 0.8, 0.35, Math.cos(a + 0.6) * 0.8]); } },
      got: (n) => { this.fed = n; if (n < 3) P.say2(n === 1 ? 'One melon on the stone' : 'Two melons on the stone', n === 1 ? 'Two more.' : 'One more.'); else if (n === 3) { P.say2(`${P.stead.name} has smelled them`, 'Stand back and let it come.'); this.voice(1); } } });
    const home = this.ruins.hut, T = this.top; this.tenant = P.person({ pos: V(0, 0, 0), seed: (P.stead.seed ^ 5) >>> 0, pose: 'stand', scale: 0.96 }); this.chair = V(home.x - 2.4, 0, home.z + 2.2); this.chair.y = this.ground2(this.chair.x, this.chair.z); void T;
    for (const w of this.ruins.walls) T.S.box({ x: w.x, z: w.z, r: w.r, hx: w.hx, hz: w.hz, y0: -3, y1: this.ground2(w.x, w.z) + w.h * 0.8 }); T.S.box({ x: home.x, z: home.z, r: home.r, hx: 1.85, hz: 1.55, y0: -3, y1: 4 }); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, R = this.ruins.tower; if (Math.cos(a) > 0.8) continue; T.S.box({ x: R.x + Math.sin(a) * R.R, z: R.z + Math.cos(a) * R.R, r: a, hx: 0.75, hz: 0.32, y0: -3, y1: 5 }); } for (const t of this.ruins.trees) T.S.box({ x: t.x, z: t.z, r: 0, hx: 0.25, hz: 0.25, y0: -3, y1: 5 }); for (const s2 of [-1, 1]) T.S.box({ x: this.ruins.bell.x + s2 * 1.1, z: this.ruins.bell.z, r: 0, hx: 0.2, hz: 0.3, y0: -2, y1: 4 }); T.S.reach = T.reach;
  }
  private chair = V();
  override build(k: Kit) {
    const P = this.P, rock = P.look.rock, leaf = (P.body.def.flora?.leaf ?? [0.16, 0.18, 0.06]) as Rgb; const R = new Kit(); P.slice(() => { drawRuins(R, P.stead.seed, this.ground2, [rock[0] + 0.06, rock[1] + 0.06, rock[2] + 0.06], leaf); P.part(R, this.top.group); });
    P.slice(() => { const s = this.slab, y = P.ground(s.x, s.z); k.mat([rock[0] * 1.3 + 0.05, rock[1] * 1.3 + 0.05, rock[2] * 1.3 + 0.05], K.leaf).at(s.x, y - 0.4, s.z, () => k.lathe([[2.7, 0], [2.5, 0.8], [2.1, 0.95], [0, 0.98]], 9, { flat: true })); P.S.box({ x: s.x, z: s.z, r: 0, hx: 1.9, hz: 1.9, y0: y - 1, y1: y + 0.55, top: true }); });
    // The anchor, hung from the foot itself.
    if (!P.did('friend') && !P.did('slain')) P.slice(() => { const m = new Kit(); m.mat([0.2, 0.1, 0.06], K.metal).at(0, 0, 0, () => { m.rod([0, 0, 0], [0, 2.6, -1.1], 0.17, 8); m.bar([-1.15, 2.2, -0.95], [1.15, 2.2, -0.95], 0.2); m.rod([0, 0, 0], [1.25, 0.55, 0.15], 0.16, 7, 0.06); m.rod([0, 0, 0], [-1.25, 0.55, 0.15], 0.16, 7, 0.06); m.at(0, 2.9, -1.25, () => m.lathe([[0.34, -0.08], [0.42, 0], [0.34, 0.08], [0.26, 0], [0.34, -0.08]], 12), 0, 1.57); for (let i = 0; i < 6; i++) m.at(0.1 * (i % 2), 2.9 - i * 0.42, -1.6 - i * 0.24, () => m.box(0, 0, 0, i % 2 ? 0.1 : 0.34, 0.5, i % 2 ? 0.34 : 0.1, 0.04)); }); this.iron = this.deck(8, [FOOT[3]![0], 0.34, FOOT[3]![2] - 0.36], 0.1); this.iron.on = false; P.part(m, this.iron.group); });
  }
  private iron: Deck | null = null;
  state() { return this.mood === 'warned' ? 'Watching you' : this.doing === 'eat' ? 'Eating' : this.doing === 'rest' ? 'Resting' : this.P.did('friend') ? 'Out for a walk' : 'Walking, with a limp'; }

  protected live(dt: number) {
    const P = this.P, C = this.called; this.left -= dt; this.hurtFoot = P.did('friend') ? 0 : 1;
    if (this.fed >= 3 && this.doing !== 'eat' && !P.did('friend')) { this.kneel += -this.kneel * damp(0.8, dt); if (this.walk(dt, this.slab.x, this.slab.z, this.pace * 1.35, SIZE * 3.6, 0.2) < SIZE * 3.9 && this.face(dt, Math.atan2(this.slab.x - this.x, this.slab.z - this.z), 0.2) < 0.25) { this.doing = 'eat'; this.left = 200; P.say2(`${P.stead.name} has come for the melons`, 'The anchor is in its left hind foot. Pull it out while it eats.'); } return; }
    if (this.doing === 'eat') { this.halt(dt); this.kneel += (1 - this.kneel) * damp(0.6, dt); this.browse = 1; if (this.left < 0 || P.did('friend') && this.left < 180) { this.doing = 'rest'; this.left = 30; this.fed = 0; this.browse = 0; } return; }
    this.browse = 0; if (C) { C.t -= dt; this.kneel += -this.kneel * damp(0.8, dt); this.doing = 'walk'; if (this.walk(dt, C.x, C.z, this.pace * 1.7, 34, 0.24) < 36 || C.t < 0) { this.called = null; this.doing = 'rest'; this.left = 70; } return; }
    if (this.doing === 'rest') { this.halt(dt); this.kneel += (1 - this.kneel) * damp(0.5, dt); if (this.left < 0) { this.doing = 'walk'; this.left = 75; } return; }
    this.kneel += -this.kneel * damp(0.5, dt); if (this.kneel > 0.2) return this.halt(dt); const p = this.round[this.leg]!; if (this.walk(dt, p.x, p.z, this.pace, 8) < 14) this.leg = (this.leg + 1) % this.round.length; if (this.left < 0 && !this.carryingNow) { this.doing = 'rest'; this.left = 42; }
  }
  private get carryingNow() { return this.carrying === this.top && this.P.did('friend'); }
  override whistled() { if (this.carrying) return false; this.called = { x: this.me.x, z: this.me.z, t: 120 }; return true; }
  override rested() { this.doing = 'rest'; this.left = 25; }

  override acts(o: Act[]) {
    const P = this.P, m = this.me, foot = V(0, -23, LADDER - 9.5).applyMatrix4(this.top.now); foot.y = P.ground(foot.x, foot.z) + 1;
    if (this.carrying === this.top) { const b = V(this.ruins.bell.x, this.ground2(this.ruins.bell.x, this.ruins.bell.z) + 1.5, this.ruins.bell.z).applyMatrix4(this.top.now), w = V(0, this.ground2(0, LADDER + 1.4) + 1, LADDER + 1.4).applyMatrix4(this.top.now), h = this.tenant.pos;
      o.push(P.offer('bell', b.x, b.y, b.z, 3, P.did('friend') ? (this.doing === 'walk' ? 'Ring the bell: sit down' : 'Ring the bell: walk on') : 'Ring the bell', () => this.toll())); o.push(P.offer('down', w.x, w.y, w.z, 3, 'Climb down the ladder', () => this.step(foot))); if (h.distanceTo(m) < 4) o.push(P.offer('tenant', h.x, h.y + 1, h.z, 2.8, 'Talk to the tenant', () => this.chat())); return; }
    if (this.kneel > 0.8 && m.distanceTo(foot) < 12) o.push(P.offer('up', foot.x, foot.y, foot.z, 9, 'Climb the rope ladder', () => { const t = V(0, this.ground2(0, LADDER + 3) + 0.1, LADDER + 3).applyMatrix4(this.top.now); this.step(t); if (!P.did('climbed')) { P.did('climbed', true); this.c.announce(`On ${P.stead.name}’s back`, 'Somebody has kept the path swept'); } }));
    if (P.did('friend')) return;
    if (this.fed < 3) this.melon.acts(o);
    if (this.iron && this.doing === 'eat' && this.kneel > 0.7) { const p = V(0, 1.5, -1).applyMatrix4(this.iron.now); if (p.distanceTo(m) < 9) o.push(P.offer('anchor', p.x, p.y, p.z, 7.5, this.pulled ? 'Pull again' : 'Pull out the anchor', () => this.pull(), { hold: 2.6 })); }
  }
  private pull() {
    const P = this.P, c = this.c; this.pulled++; this.tugAt = 1; c.audio.groan(0.8); c.shake(0.4); this.P.dust(this.me.x, this.me.y + 0.3, this.me.z, 10, 1.4, 2); if (this.pulled < 3) { this.voice(0.9, 'groan'); c.say(this.pulled === 1 ? 'It moved a little' : 'Nearly', this.pulled === 1 ? `${P.stead.name} has stopped chewing, but it holds still.` : 'Once more.'); return; }
    c.audio.crash(0.8, 1); this.iron!.group.visible = false; if (this.iron) { const at = V(0, 0, -2).applyMatrix4(this.iron.now), i = this.decks.indexOf(this.iron); this.decks.splice(i, 1); this.iron.group.visible = true; this.iron.group.matrix.setPosition(at.x + 3, P.ground(at.x + 3, at.z) + 0.3, at.z); this.iron = null; } this.melon.gone(); this.voice(1); this.look = 1; P.befriend('It put the foot down. Then it put it down again, harder, to be sure.');
  }
  private toll() { const c = this.c; c.audio.chime(50, 1, 3); c.audio.chime(62, 0.5, 2); if (!this.P.did('friend')) { c.say('The bell rings', `${this.P.stead.name} takes no notice. It does not know you.`); return; } if (this.doing === 'walk') { this.doing = 'rest'; this.left = 90; } else { this.doing = 'walk'; this.left = 240; } }
  private chat() { const P = this.P, who = { name: 'The tenant', title: 'Lives on top', at: null }, go = (line: string): void => P.speak(who, line, [{ label: 'Who swept the path?', pick: () => go('I do. Every morning. It gets leaves on it. One wants to be able to find the edge in the dark.') }, { label: 'Do you ever get off?', pick: () => go('I got off in the spring, for a funeral. It waited. It stood there by the churchyard wall with its eyes shut until I was done.') }, { label: 'What is the rent?', pick: () => go('I tell it about my day. It has never complained, and it has never answered, and that is two more things than my last landlord could say.') }], 'Mind how you go'); go(P.did('friend') ? 'You feel that? Level. I had my soup in a full bowl this morning, for the first time in my life.' : 'Visitors! Mind the third stone, it wobbles when we turn left. Sit, if you can find a flat bit.'); }
  /** Puts the player somewhere else, patch metres. */ private step(p: V3) { const w = this.c.walker; if (!w) return; this.P.seat.global(p.x, p.y + 0.1, p.z, w.pos); w.vel.set(0, 0, 0); this.carrying = null; this.c.audio.rap('wood', 1, 1); }
  override sights(o: Sight[]) { const P = this.P; if (P.did('friend') || !this.able || this.mood === 'rage') return; if (this.fed < 3) this.melon.sights(o); if (this.doing === 'eat' && this.iron) { const p = V(0, 3, -1).applyMatrix4(this.iron.now); o.push({ key: 'anchor', pos: P.out(p.x, p.y, p.z), label: 'Anchor', edge: true }); } }

  // ---- For those who insist
  protected override softness(p: { soft: number; id?: string }) { return p.id === 'neck' && this.tuck > 0.5 ? 0.1 : p.id === 'head' && this.tuck > 0.5 ? 0.1 : p.soft; }
  private tuck = 0; private target = V();
  readonly moves: readonly Move[] = [
    { id: 'stomp', from: 0, to: 34, wind: 1.7, go: 0.5, rest: 2.4, mark: () => ({ x: this.footAt.x, z: this.footAt.z, r: 9 }), begin: () => { this.which = this.nearest(); }, run: (q) => { if (q >= 0.55 && !this.done1) { this.done1 = true; this.slam(this.footAt.x, this.footAt.z, 9, 26, 34 + 10 * this.phase); } }, end: () => { this.done1 = false; this.which = -1; } },
    { id: 'bite', from: 0, to: 26, wind: 1.1, go: 0.5, rest: 1.6, begin: () => { this.fresh(); }, winding: (q) => { if (q < 0.7) this.target.copy(this.me); }, run: () => { this.swipe(['head'], 22, 10); } },
    { id: 'shrug', from: 0, to: 90, phase: 1, wind: 1.6, go: 1.4, rest: 2, begin: () => { this.n1 = 0; }, run: (q) => { const n = 3 + 2 * this.phase; while (this.n1 < n && q > this.n1 / n) { const i = this.n1++, a = V(0, 3, 0).applyMatrix4(this.top.now), lead = 0.5 + i * 0.3; this.lob(a, this.me.x + this.drift.x * lead + (this.P.dice() - 0.5) * 16 * (i ? 1 : 0), this.me.z + this.drift.z * lead + (this.P.dice() - 0.5) * 16 * (i ? 1 : 0), 4.5, 20, 2 + i * 0.25); } } },
    { id: 'shell', from: 0, to: 60, phase: 2, wind: 1.2, go: 4, rest: 3, run: (q) => { this.tuck = smoothstep(0, 0.08, q) * (1 - smoothstep(0.9, 1, q)); const n = Math.floor(q * 4); if (n !== this.n1) { this.n1 = n; if (n > 0 && n < 4) this.slam(this.x, this.z, 24, 20, 62); } }, end: () => { this.n1 = -1; this.tuck = 0; } },
  ];
  private which = -1; private done1 = false; private n1 = 0; private footAt = V(); private drift = V(); private wasMe = V();
  private nearest() { let k = 0, d = 1e9; this.feetAt().forEach((p, i) => { const l = Math.hypot(p.x - this.me.x, p.z - this.me.z); if (l < d) { d = l; k = i; } }); return k; }
  private feetAt() { return FOOT.map((q) => this.body.out(V(q[0], 0, q[2]))); }
  protected stalk(dt: number) { this.kneel += -this.kneel * damp(1.5, dt); this.walk(dt, this.me.x, this.me.z, this.pace * (1.3 + 0.35 * this.phase), 20, 0.3 + 0.06 * this.phase); }

  protected pose(dt: number) {
    const P = this.body.pose, S = this.body.S, slam = this.ply('stomp'), bite = this.ply('bite'), shrug = this.ply('shrug'), dead = this.mood === 'dead' || this.mood === 'beaten', c2 = this.me; S.v = this.v; S.walk = this.pace; S.limp = 0; this.drift.copy(c2).sub(this.wasMe).multiplyScalar(dt > 0 ? 1 / dt : 0).clampLength(0, 9); this.wasMe.copy(c2);
    const F = (S.feet ??= new Feet(FOOT.map(([x, , z]) => [x, z] as const), { step: 0.72, lift: 0.3, time: 2.1, groups: [0, 1, 3, 2], slack: 0.3, heavy: 1 })), at = F.step(S), B = F.plane(lie), T = S.t; if (this.which >= 0) { const q = at[this.which]!; this.footAt.copy(this.body.out(V(q.x, 0, q.z))); }
    const kneel = dead ? 1.05 : this.kneel * (this.mood === 'calm' ? 1 : 0), low = S.spring(0, Math.max(kneel, this.tuck), 0.25, 0.9), limp = this.hurtFoot * (S.feet.air[3]! > 0 ? 0 : 1) * saturate(this.v) * 0.05, breathe = Math.sin(T * 0.55) * 0.012, shake = shrug.wind * (shrug.go > 0 && shrug.go < 1 ? 1 : 0.15) * Math.sin(T * 13) * 0.07, tug = (this.tugAt *= Math.exp(-dt * 1.5));
    const rear = slam.wind * (slam.go > 0.5 ? 0 : 1) * (this.which < 2 ? 0.1 : -0.06), roll = S.spring(1, clamp((at[0]!.y - at[1]!.y + at[2]!.y - at[3]!.y) * 0.12, -0.1, 0.1) + (F.air[0]! + F.air[2]! - F.air[1]! - F.air[3]!) * -0.03 + (this.which >= 0 ? (this.which % 2 ? -0.06 : 0.06) * slam.wind : 0), 0.35, 0.8) + shake;
    f.set(t3(0, B.y + 1.3 - 0.47 * low + breathe - limp, 0), turn(clamp(-B.ahead * 0.6, -0.14, 0.14) - rear + tug * 0.03 + limp * 0.4, 0, clamp(-B.left * 0.6, -0.14, 0.14) + roll)); P.hang(0, f);
    HIP.forEach((h, i) => { const a = at[i]!, lift = i === this.which ? 0.55 * slam.wind * (slam.go > 0.4 ? Math.max(0, 1 - (slam.go - 0.4) * 8) : 1) : 0, out = low * 0.24 * Math.sign(h[0]), fold = this.tuck; P.reach(1 + i * 2, 2 + i * 2, f.at(h[0], h[1], h[2]), t3(lerp(a.x + out, h[0] * 0.9, fold), a.y + 0.1 + lift + fold * 0.3, lerp(a.z + Math.sign(h[2]) * low * 0.1, h[2] * 0.85, fold)), t3(Math.sign(h[0]), 0.1, Math.sign(h[2]) * 0.35)); });
    // The neck looks after itself: it browses, it has a look at you, and it takes its time over both.
    const root = f.at(0, 1.2, 1.95), m = this.body.into(V().copy(c2)), dist = Math.hypot(m.x, m.z - 2), seen = dist < 7 && m.z > 0.5 && (this.mood !== 'calm' || Math.sin(T * 0.23 + S.ph * 9) > 0.1 || this.look > 0.05), eat = this.browse * (0.72 + 0.28 * Math.sin(T * 1.7)); this.look *= Math.exp(-dt * 0.06);
    const goal = dead ? t3(0.5, 0.25, 3.7) : this.tuck > 0.05 ? t3(0, 1.1, 2.5) : bite.on ? bite.go > 0 && bite.go < 1 ? m.clone().setLength(Math.min(3.9, m.length())).setY(0.2) : t3(clamp(m.x * 0.2, -0.8, 0.8), 2.4, 2.9) : this.browse ? t3(0.1 * Math.sin(T * 0.9), 0.3 + 0.22 * (1 - eat), 3.45) : seen && this.mood === 'calm' ? t3(clamp(m.x * 0.55, -1.8, 1.8), clamp(0.9 + dist * 0.14, 0.75, 1.9), clamp(1.9 + (m.z - 1.9) * 0.55, 2.5, 3.7)) : t3(0.5 * Math.sin(T * 0.17 + S.ph * 8), 1.7 - 0.9 * low * (1 - this.P.hour / 48) + 0.14 * Math.sin(T * 0.31), 3.25);
    const fast = bite.go > 0 ? 2.4 : 0.32, hx = S.spring(2, goal.x, fast, 0.9), hy = S.spring(3, goal.y, fast, 0.9), hz = S.spring(4, goal.z, fast, 0.9), head = t3(hx, Math.max(hy, B.y + 0.25), hz), d = t3().copy(head).sub(root), most = 1.62, l = d.length(); if (l > most) head.copy(root).addScaledVector(d, most / l); const sag = Math.max(0, 1.32 - l) * 0.55;
    for (let i = 0; i <= NECK; i++) { const t = i / NECK, u = 1 - t; neck[i]!.set(0, 0, 0).addScaledVector(root, u * u).addScaledVector(t3().copy(root).lerp(head, 0.5).add(t3(0, 0.1 + sag, 0.28 + sag * 0.3)), 2 * u * t).addScaledVector(head, t * t); } P.string(N0, neck, NECK, t3(0, 1, -0.3));
    const to = seen && !dead ? t3().copy(m).sub(head) : t3(hx * 0.2, -0.16 - this.browse * 0.9, 1), yaw = S.spring(5, clamp(Math.atan2(to.x, to.z), -1.2, 1.2), 0.5, 0.9), pit = S.spring(6, clamp(-Math.atan2(to.y, Math.hypot(to.x, to.z)) * 0.8, -0.7, 0.9), 0.5, 0.9), q = turn(pit, yaw, dead ? 0.5 : 0.05 * Math.sin(T * 0.4)); P.put(HEAD, head, q); this.gape += ((bite.on && bite.go < 1 ? 0.5 : this.browse ? 0.14 + 0.13 * Math.sin(T * 3.4) : this.mood === 'rage' ? 0.14 : 0.02) - this.gape) * damp(6, dt); const j = P.where(HEAD, [0, 1.66, 3.2], t3()); P.put(JAW, j, turn(pit + this.gape, yaw, dead ? 0.5 : 0));
    const sw = S.spring(7, Math.sin(T * 0.6) * 0.16 - S.spin * 0.8, 0.5, 0.5), ta = f.at(0, 1.05, -2.05), tb = t3(ta.x + sw * 0.4, Math.max(B.y + 0.25, ta.y - 0.2 - 0.3 * low), ta.z - 0.48), tc = t3(tb.x + sw * 0.8, Math.max(B.y + 0.1, tb.y - 0.22), tb.z - 0.48); P.seg(TAIL, ta, tb, t3(0, 1, 0)); P.seg(TAIL + 1, tb, tc, t3(0, 1, 0));
    this.body.lids += ((dead ? 1 : this.mood === 'calm' && this.doing === 'rest' && !seen ? 0.62 : 0.06) - this.body.lids) * damp(1.5, dt); this.body.where(HEAD, [0, 1.8, 3.5], this.nose);
    const s = this.tenant; if (s) { s.pos.copy(this.chair).applyMatrix4(this.top.was.elements[15] ? this.top.now : this.top.now); s.gone = this.mood !== 'calm' && this.mood !== 'warned'; }
  }
}
