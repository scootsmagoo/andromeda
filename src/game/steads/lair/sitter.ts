import * as THREE from 'three';
import { TAU, clamp, damp, saturate, smoothstep, type Rgb } from '../../../core/math';
import { Frame, t3, turn } from '../../../render/life-plans/kit/pose';
import { hideFor } from '../../../render/steads/lair-hide';
import { ARM, CHEST, ELB, HAND, HEAD, PALM, SHO, SIZE, WRI, drawLamp, sitterParts, sitterShape } from '../../../render/steads/lair-sitter';
import { K, Kit, type Glints } from '../../../render/stationkit';
import type { Act, Sight } from '../../field';
import { V } from '../../places/open';
import { Errand } from './errand';
import { Giant, type Deck, type Move, type Words } from './giant';
import type { Lair } from './place';

const f = new Frame(t3(0, 1.7, -0.1).clone());
/** Somebody made of stone, who sat down such a long time ago that people built a stair up their knee. */
export class Sitter extends Giant {
  readonly long = 70; readonly words: Words; override rooted = true; private palm!: Deck; private job: Errand; private awake = 0; private raise = 0; private want = 0; private lamp = new THREE.Group(); private thieves = { x: 0, z: 0 }; private hit = false; private n2 = 0; private shown = 0; private stair: { x: number; z: number; y: number }[] = [];
  constructor(P: Lair) {
    super(P); const s = P.stead.seed, me = Math.atan2(P.me.x, P.me.z); this.turns = 0; this.thieves = P.level(112, me + 1.5, 5); const air = !!P.body.def.atmosphere;
    this.words = {
      kind: 'the one who sits', hail: 'Keep to the left on the stairs. I swept the left.', what: `Nobody carved it. That is the first thing people ask. ${air ? 'The oldest song we have is about somebody asking it the way, and it was already sitting down.' : 'It was sitting here when the first ship came down, and it was covered in dust then.'} We built the stairs, that is all. To its hand.`,
      near: 'Up the stairs, as far as the palm. It is quite safe. It has been quite safe for a very long time.', want: `There was a lamp in the hand. In my grandmother’s time somebody climbed up and took it, and since then its eyes have been shut. It is in a strongbox at an old camp out there. They could not sell it. Nobody would buy it, once they had held it.`,
      fight: 'Who would fight it? It is like hitting a mountain. Although they do say that the mountain would look at you first.', friend: 'Its eyes are open! I have swept those stairs for thirty years. You might have told me it would look at me, I would have put on the other coat.', slain: 'I still sweep them. Down now as well as up.', gone: 'There is a hole. It is very round. I have put a rope round it.',
      trophy: 'A chip of its heart', trophySay: `Grey on the outside. Where it broke, it is full of very small lights, and they move, if you have the patience to watch one of them all evening.`,
    };
    this.make(sitterShape(hideFor(P.body.def, s, P.soil())), 4600, sitterParts); this.palm = this.deck(HAND[1], PALM, 5.4, (x, z) => (Math.hypot(x, z * 0.9) < 5.3 ? 0.1 + Math.max(0, Math.hypot(x, z * 0.9) - 3.5) * 0.3 : null));
    this.job = new Errand(this, { id: 'lamp', label: 'the lamp', take: 'Take the lamp', place: 'Put the lamp in its palm', name: 'Strongbox', goal: 'Its open hand', spots: [{ x: this.thieves.x, z: this.thieves.z, y: P.ground(this.thieves.x, this.thieves.z) + 0.75 }], to: () => { const p = V(0, 0.4, 1).applyMatrix4(this.palm.now); return { x: p.x, y: p.y, z: p.z }; }, reach: 4, draw: (k) => drawLamp(k, this.body.shape.hide.glow, false), took: () => P.say2('It is warm, and it hums', 'Carry it up the stairs to the open hand.'), got: () => { this.job.gone(); this.lamp.visible = true; this.c.audio.chime(45, 1, 6); this.c.audio.chime(57, 0.7, 6); this.awake = 0.01; P.say2('The lamp has lit itself', 'Look up.'); } });
  }
  begin() { const P = this.P, me = Math.atan2(P.me.x, P.me.z); const q = P.level(1, 0, 20); this.x = q.x; this.z = q.z; this.yaw = me + 0.35; this.settle(0); if (P.did('friend')) this.awake = 1; }
  override build(k: Kit) {
    const P = this.P, r = P.look.rock, st: Rgb = [r[0] * 1.15 + 0.07, r[1] * 1.15 + 0.065, r[2] * 1.15 + 0.055], c = Math.cos(this.yaw), s = Math.sin(this.yaw), W = (x: number, z: number) => ({ x: this.x + x * c + z * s, z: this.z + z * c - x * s }), y0 = this.body.at.y; P.plot([{ x: this.x, z: this.z, r: 34 }, { ...this.thieves, r: 7 }]);
    // The stair: up from the ground in front, past the shin and round on to the hand.
    const top = { x: PALM[0] * SIZE, z: PALM[2] * SIZE + 4.6, y: PALM[1] * SIZE + 0.2 }, n = 34; for (let i = 0; i < n; i++) { const t = (i + 1) / n, z = top.z + 25 * (1 - t) + 1.2, x = top.x - 1.5 * Math.sin(t * 3), w = W(x, z), g = P.ground(w.x, w.z), y = Math.max(g + 0.12, y0 + top.y * t); P.S.box({ x: w.x, z: w.z, r: this.yaw, hx: 1.7, hz: 0.62, y0: g - 1, y1: y, top: true }); this.stair.push({ ...w, y }); }
    P.slice(() => { this.stair.forEach((w, i) => { const g = P.ground(w.x, w.z), h = w.y - g + 0.6, q = 0.86 + 0.14 * Math.sin(i * 2.7); k.mat([st[0] * q, st[1] * q, st[2] * q], K.leaf).at(w.x, g - 0.6, w.z, () => { k.box(0, 0, 0, 3.4, h, 0.78, 0.05); if (i % 5 === 2) for (const e of [-1, 1]) { k.box(e * 1.85, 0, 0, 0.42, h + 0.9, 0.42, 0.05); k.glow([1, 0.7, 0.34], 1.6, K.lamp).box(e * 1.85, h + 0.9, 0, 0.2, 0.26, 0.2); k.mat([st[0] * q, st[1] * q, st[2] * q], K.leaf); } }, this.yaw); }); });
    for (const i of [7, 22]) { const w = this.stair[i]!; P.lamp(w.x, w.y + 1.6, w.z, [1, 0.7, 0.34], 10, 12); }
    // Bowls and flags from people who came to ask it things.
    P.slice(() => { for (let i = 0; i < 9; i++) { const w = W(top.x + 4 + (i % 3) * 2.1, top.z + 23 + Math.floor(i / 3) * 2), g = P.ground(w.x, w.z); k.mat([0.34 + 0.1 * (i % 3), 0.2, 0.1], K.leaf).at(w.x, g, w.z, () => k.lathe([[0.16, 0], [0.34, 0.2], [0.3, 0.21], [0.1, 0.06], [0, 0.05]], 10)); } const t = this.thieves, g = P.ground(t.x, t.z); P.S.box({ x: t.x, z: t.z, r: 0.3, hx: 0.8, hz: 0.5, y0: g - 1, y1: g + 0.75, top: true }); k.at(t.x, g, t.z, () => { k.mat([0.22, 0.23, 0.25], K.metal).box(0, 0, 0, 1.7, 0.75, 1.1, 0.06); k.box(0, 0.75, -0.75, 1.7, 1, 0.1, 0.03); k.mat([0.24, 0.17, 0.1], K.leaf); k.bar([2, 0, 1.4], [3.4, 2.5, 1.9], 0.1); k.bar([5, 0, 1.4], [3.5, 2.5, 1.9], 0.1); k.mat([0.3, 0.26, 0.2], K.leaf).quad([3.4, 2.4, 1.9], [1.7, 0.2, 2.9], [1.9, 0.1, 5], [3.5, 1.2, 5]); k.mat([0.06, 0.055, 0.05], K.leaf).at(1.8, 0.02, -2, () => k.lathe([[0.9, 0], [0.7, 0.05], [0, 0.07]], 9)); }, 0.3); });
    this.palm.group.add(this.lamp); this.lamp.position.set(0, 0.1, 1.9); this.lamp.visible = this.awake > 0; P.slice(() => { const m = new Kit(); drawLamp(m, this.body.shape.hide.glow, true); P.part(m, this.lamp); });
  }
  state() { return this.awake > 0.9 ? 'Awake' : this.awake > 0 ? 'Opening its eyes' : 'Sitting, as always'; }
  override shine(g: Glints, k: number) { const c = this.body.shape.hide.glow; if (this.lamp.visible) { const p = V(0, 1.3, 1.9).applyMatrix4(this.palm.now), q = 0.5 + 0.8 * k; g.add(p.x, p.y, p.z, 6, c[0] * q, c[1] * q, c[2] * q); } if (this.awake > 0.3 && this.mood !== 'dead') for (const s of [1, -1]) { const p = this.body.where(HEAD, [s * 0.36, 5.76, 1.02], V()), q = this.awake * (0.35 + k); g.add(p.x, p.y, p.z, 9, c[0] * q, c[1] * q, c[2] * q); } }
  protected override hum() { if (this.awake > 0.5) { this.c.audio.drone(33, this.loud(), 5); this.c.audio.drone(40, this.loud() * 0.6, 5); } else this.c.audio.rumble(0.3, this.loud() * 0.4, 'thud'); }
  protected live(dt: number) {
    const P = this.P; if (this.awake > 0 && this.awake < 1) { const was = this.awake; this.awake = Math.min(1, this.awake + dt / 7); if (was < 0.3 && this.awake >= 0.3) { this.c.shake(0.5); this.c.audio.rumble(1, this.loud(), 'crack'); const h = this.body.where(HEAD, [0, 5.6, 1], V()); P.dust(h.x, h.y, h.z, 40, 7, 4); } if (this.awake >= 1 && !P.did('friend')) { this.want = 1; P.befriend('It is looking at you. It has not looked at anything for a hundred years, and it is taking its time.'); } } if (this.shown > 0) this.shown -= dt; if (this.want && this.carrying !== this.palm && !this.called && this.gap > 40) this.want = 0; if (this.called && (this.called.t -= dt) < 0) { this.called = null; this.want = 0; }
  }
  override whistled() { if (this.carrying) return false; this.called = { x: 0, z: 0, t: 14 }; this.want = 1; return 'It has raised its lamp, so that you can find it.'; }
  override acts(o: Act[]) { const P = this.P, m = this.me; if (!this.friend) { if (this.awake === 0) this.job.acts(o); return; } if (this.carrying === this.palm) { o.push(P.offer('lift', m.x, m.y + 1, m.z, 2, this.want ? 'Ask to be put down' : 'Ask to be lifted up', () => { this.want = this.want ? 0 : 1; this.voice(0.4, 'groan'); })); if (this.raise > 0.85) { const h = this.body.where(HEAD, [0, 5.5, 1.1], V()); o.push(P.offer('ask', m.x, m.y + 1, m.z, 1.9, 'Ask what it has seen', () => this.tell())); void h; } } }
  private tell() { const P = this.P, who = { name: P.stead.name, title: 'Has been sitting here', at: null }, say = (i: number): void => { const L = ['It speaks so slowly that it takes a while to notice that it is speaking. “I sat down to take a stone out of my shoe.”', 'Then it was a nice day.', 'There was a sea here. It went away. I thought that it would be back.', 'Some small ones put stairs on me. That was kind. I do not need them, but that was kind.', 'You brought the lamp. I had been keeping my eyes shut so as not to look for it.']; P.speak(who, L[i]!, i < 4 ? [{ label: 'Go on', pick: () => say(i + 1) }] : [], i < 4 ? 'Leave it there' : 'Thank it'); }; say(0); }
  override sights(o: Sight[]) { if (!this.friend && this.awake === 0) this.job.sights(o); }

  // ---- For those who insist
  readonly moves: readonly Move[] = [
    { id: 'slap', from: 0, to: 62, wind: 2, go: 0.5, rest: 2.8, mark: () => this.within(44, 12), run: (q) => { if (q > 0.5 && !this.hit) { this.hit = true; this.slam(this.spot.x, this.spot.z, 12, 38, 60); } }, end: () => { this.hit = false; } },
    { id: 'throw', from: 25, to: 250, wind: 1.7, go: 1.1, rest: 2, begin: () => { this.n2 = 0; }, run: (q) => { const n = 2 + this.phase * 2; while (this.n2 < n && q > this.n2 / n) { const i = this.n2++, a = this.P.dice() * TAU, r = i ? 6 + this.P.dice() * 12 : 0; this.lob(this.body.where(HAND[0], WRI[0]!, V()), this.me.x + Math.sin(a) * r, this.me.z + Math.cos(a) * r, 6.5, 26, 2.4 + i * 0.2); } } },
    { id: 'both', from: 0, to: 90, phase: 1, wind: 2.4, go: 1.6, rest: 4, begin: () => { this.n2 = 0; }, run: (q) => { const n = 2 + this.phase; if (this.n2 < n && q > this.n2 / n) { this.n2++; const p = this.body.out(V(0, 0, 2.9)); this.slam(p.x, p.z, 14, 30, 105); } } },
  ];
  private within(R: number, r: number) { const a = this.toMe, d = Math.min(R, this.gap); return { x: this.x + Math.sin(a) * d, z: this.z + Math.cos(a) * d, r }; }
  protected stalk() { /* It has never had to go and get anything. */ }
  protected override softness(p: { soft: number; id?: string }) { return p.id === 'elbow' && !this.move ? 1 : p.soft; }
  protected override onPhase() { for (let i = 0; i < 5; i++) { const p = this.body.where(CHEST, [(this.P.dice() - 0.5) * 2, 3.5, 0.6], V()); this.P.dust(p.x, p.y, p.z, 12, 5, 6); } }

  protected pose(dt: number) {
    const P = this.body.pose, S = this.body.S, T = S.t, slap = this.ply('slap'), thr = this.ply('throw'), both = this.ply('both'), down = this.mood === 'dead' || this.mood === 'beaten' ? 1 : 0, angry = this.mood === 'rage' || this.mood === 'dazed' || this.mood === 'warned'; S.v = 0; if (angry) this.awake = Math.max(this.awake, saturate(this.awake + dt * 0.6)); const live = Math.max(this.awake, angry ? 1 : 0), breathe = Math.sin(T * 0.35) * 0.012 * live; this.raise += (this.want - this.raise) * damp(0.55, dt); if (Math.abs(this.want - this.raise) < 0.004) this.raise = this.want;
    const m = this.body.into(V().copy(this.me)), sideways = clamp(Math.atan2(m.x, m.z), -1, 1), lean = S.spring(0, (slap.on ? 0.22 * slap.go : 0) + (both.on ? (both.go > 0 ? 0.25 * Math.abs(Math.sin(both.go * 9)) : -0.14 * both.wind) : 0) + down * 0.3, 1, 0.8), yaw = S.spring(1, slap.on ? sideways * 0.35 : 0, 0.8, 0.8); P.put(0, t3(0, 1, 0), turn(0, 0, 0)); f.set(t3(0, 1.7 + breathe, -0.1), turn(lean, yaw, 0)); P.hang(CHEST, f, 1 + breathe * 0.5);
    const up = smoothstep(0, 1, this.raise), look = this.awake > 0.3 && !down ? 1 : 0, hy = S.spring(2, look ? clamp(Math.atan2(m.x, m.z), -0.75, 0.75) : 0, 0.28, 1), hp = S.spring(3, down ? 0.75 : look ? clamp(Math.atan2(5.7 - m.y, Math.max(1.2, Math.hypot(m.x, m.z))), -0.15, 0.7) * 0.75 : 0.16, 0.28, 1); P.put(HEAD, f.at(0, 4.75, 0.1), f.q.clone().multiply(turn(hp, hy, 0.05 * Math.sin(T * 0.2) * live + down * 0.2)));
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, sh = f.at(...SHO[i]!), rest = WRI[i]!, w = t3(rest[0], rest[1], rest[2]), free = angry || down ? 1 : 0; let rate = 0.5;
      if (i && !angry) w.lerp(t3(-0.95, 4.5, 2.35), up).add(t3(0, 0.02 * Math.sin(T * 0.5) * up, 0)); if (down) w.set(s * 2.1, 0.55, 2.2); else if (angry) w.set(s * 2.0, 1.9 + 0.2 * Math.sin(T * 0.8 + i), 1.9);
      const mine = slap.on && (i === 0) === (m.x > 0); if (mine) { const q = slap.go, a = this.spot, p = this.body.into(V(a.x, this.body.at.y, a.z)).setY(0.3), l = Math.hypot(p.x - sh.x, p.z - sh.z), k = Math.min(1, 3.1 / Math.max(0.1, l)); w.set(s * 1.6, 2.2 + 3.9 * slap.wind, 1.2); if (q > 0) { w.set(sh.x + (p.x - sh.x) * k, 0.4, sh.z + (p.z - sh.z) * k); rate = 3.2; } } if (thr.on && i === 0) { w.set(1.9, 4.9, -1.2 * thr.wind); if (thr.go > 0 && thr.go < 1) { w.set(0.9, 4.9, 2.1); rate = 2.5; } } if (both.on) { w.set(s * 1.2, 2 + 4.1 * both.wind, 1.4); if (both.go > 0 && both.go < 1) { const z = Math.sin(both.go * (2 + this.phase) * Math.PI * 2); w.set(s * 0.8, 1.6 + 1.9 * z, 2.7); rate = 3; } }
      const p = t3(S.spring(4 + i * 3, w.x, rate, 0.9), S.spring(5 + i * 3, w.y, rate, 0.9), S.spring(6 + i * 3, w.z, rate, 0.9)), pole = f.dir(s * 1, -0.5, -0.5); P.reach(ARM + i * 3, ARM + 1 + i * 3, sh, p, pole); const flat = i && !free ? 0 : 1; P.put(HAND[i]!, p, turn(0.12 * flat * (slap.go > 0 || both.on ? 1 : 0), i ? 0.5 * up : 0, 0)); void ELB;
    }
    if ((slap.on || both.on || thr.on || (this.raise > 0.02 && this.raise < 0.98)) && this.P.beat % 9 === 0) { const p = this.body.where(ARM + 1 + (this.P.beat % 2) * 3, ELB[this.P.beat % 2]!, V()); this.P.dust(p.x, p.y, p.z, 2, 2.4, 1); if (this.raise > 0.02 && this.raise < 0.98 && this.P.beat % 54 === 0) this.c.audio.rumble(0.5, this.loud(), 'crack'); }
    this.body.lids = 1 - live; this.body.glow = down && this.mood === 'dead' ? Math.max(0, this.body.glow - dt * 0.2) : live * (0.9 + 0.1 * Math.sin(T * 0.9)); this.body.where(HEAD, [0, 5.6, 1.1], this.nose); if (this.mood === 'beaten' || this.mood === 'dead') this.nose.copy(this.body.out(V(0, 0.6, 3)));
  }
}
