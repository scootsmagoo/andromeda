import { TAU, clamp, damp, lerp, saturate, smoothstep, type Rgb } from '../../../core/math';
import { Puff } from '../../../render/crashfx';
import { Feet, Frame, lie, points, t3, turn } from '../../../render/life-plans/kit/pose';
import { hideFor } from '../../../render/steads/lair-hide';
import { BODY, HEAD, HIPS, JAW, LEG, NT, TAIL, TOES, stokerParts, stokerShape } from '../../../render/steads/lair-stoker';
import { K, Kit, type Glints } from '../../../render/stationkit';
import type { Act, Sight } from '../../field';
import { V } from '../../places/open';
import type { Reins } from '../../ride';
import { Back } from './back';
import { Chores } from './errand';
import { Giant, type Move, type Words } from './giant';
import type { Lair } from './place';

const f = new Frame(t3(0, 1, 0).clone()), tl = points(NT), sp = points(BODY);
/** It goes from vent to vent and keeps them clear. They have been blocked, and it has gone cold. */
export class Stoker extends Giant {
  readonly long = 46; readonly words: Words; private heat3 = 0.08; private vents: { x: number; z: number; y: number; open: boolean; f: { size: number } | null; plug: { visible: boolean } | null }[] = []; private job: Chores; private ride: Back; private next = 0; private lie2 = 1; private left = 20; private spat = 0; private hit = false; private fresh2 = 0;
  constructor(P: Lair) {
    super(P); const s = P.stead.seed, n = P.stead.name; this.pace = 3.2; this.turns = 0.6;
    this.words = {
      kind: 'the stoker', hail: `You may put your gloves on the rocks. They used to melt. That is the trouble, they used to melt.`, what: `A salamander. ${n} looks after the vents. It goes round, and when one gets blocked it puts its head in and coughs. We have had no eruption here in a hundred and forty years.`, near: 'It is as good as asleep, it is so cold. When it is warm, do not stand behind the tail.',
      want: 'Heat. All three vents are plugged with slag, and now it is too cold to clear them itself. Break the slag with something. Stand to the side when it goes, and not over it.', fight: 'They came with a water cannon. It thought that was very funny. Then it was not funny.', friend: 'All three are burning, and my kettle boils by itself. I had forgotten. It came past last night and looked at my kettle as well.', slain: 'We are packing. Without it the vents will block, and then it will all come up at once. Ten years, perhaps. Perhaps Tuesday.', gone: 'The ground is trembling a little today. Did you feel it? No? I did.',
      trophy: 'An ember from its throat', trophySay: `A stone the size of a fist. It is still warm. You have put it down three times now and picked it up again.\n\nIt does not seem to be getting any cooler.`,
    };
    this.make(stokerShape(hideFor(P.body.def, s, P.soil())), 3200, stokerParts); const me = Math.atan2(P.me.x, P.me.z); for (let i = 0; i < 3; i++) { const q = P.level(62 + i * 9, me + 0.6 + i * 2.1, 4); this.vents.push({ ...q, y: P.ground(q.x, q.z), open: false, f: null, plug: null }); }
    this.job = new Chores(this, { id: 'vent', label: 'Break the slag', name: 'Blocked vent', hold: 2.4, reach: 4.6, at: this.vents.map((v) => () => ({ x: v.x, y: v.y + 2.2, z: v.z })), on: (i, k) => { this.openUp(i); if (k < 3) P.say2(k === 1 ? 'One vent is burning' : 'Two vents are burning', k === 1 ? `${P.stead.name} has lifted its head.` : `${P.stead.name} is on its feet. One more.`); else { this.voice(1); P.befriend('It went straight into the flames, lay down, and sighed so that the ground shook.'); this.next = 2; this.lie2 = 0; } } });
    this.ride = new Back(this, { bone: 0, at: [0, 1.52, 0.75], far: 30, keys: [['W S', 'Run, slow down'], ['A D', 'Steer'], ['Shift', 'Flat out'], ['Mouse', 'Spit fire with the left button']], steer: (dt, k, to) => this.steer(dt, k, to) });
  }
  begin() { const q = this.P.level(6, 1, 8); this.x = q.x; this.z = q.z; this.yaw = Math.atan2(this.P.me.x - q.x, this.P.me.z - q.z) + 0.9; this.settle(0); if (this.P.did('friend')) { this.vents.forEach((_, i) => this.openUp(i, true)); this.heat3 = 1; this.lie2 = 0; } }
  private openUp(i: number, quiet = false) { const v = this.vents[i]!, P = this.P; if (v.open) return; v.open = true; if (v.plug) v.plug.visible = false; v.f = P.flame(v.x, v.y + 2.2, v.z, 3.4, 0.7); P.lamp(v.x, v.y + 5, v.z, [1, 0.42, 0.12], 120, 40); if (!quiet) { P.relight(); P.dust(v.x, v.y + 2, v.z, 50, 4, 16, Puff.Fire); P.dust(v.x, v.y + 2, v.z, 30, 4, 12); this.c.audio.boom(0.9, 1); this.c.shake(0.7); if (Math.hypot(this.me.x - v.x, this.me.z - v.z) < 3.2) this.c.hurt(8); } }
  override build(k: Kit) {
    const P = this.P, r = P.look.rock, st: Rgb = [r[0] * 0.9 + 0.02, r[1] * 0.85 + 0.02, r[2] * 0.85 + 0.02]; for (const v of this.vents) { P.S.box({ x: v.x, z: v.z, r: 0.4, hx: 2, hz: 2, y0: v.y - 1, y1: v.y + 2 }); P.slice(() => k.mat(st, K.leaf).at(v.x, v.y - 0.8, v.z, () => k.lathe([[4.6, 0], [3.7, 0.9], [3, 2.1], [2.3, 3], [1.7, 3.05], [1.3, 2.4], [0, 2.1]], 13, { flat: true }))); if (!v.open) P.slice(() => { const m = new Kit(); m.mat([0.07, 0.06, 0.06], K.leaf).at(v.x, v.y + 1.3, v.z, () => m.lathe([[2, 0], [2.1, 0.7], [1.3, 1.5], [0.5, 1.8], [0, 1.85]], 8, { flat: true })); m.glow([1, 0.3, 0.05], 0.9, K.lamp); for (let i = 0; i < 6; i++) { const a = i * 1.05; m.rod([v.x + Math.sin(a) * 1.9, v.y + 2.05, v.z + Math.cos(a) * 1.9], [v.x + Math.sin(a + 0.3) * 0.6, v.y + 3.03, v.z + Math.cos(a + 0.3) * 0.6], 0.05, 4); } v.plug = P.part(m); v.plug.visible = !v.open; }); } P.plot(this.vents.map((v) => ({ x: v.x, z: v.z, r: 6 })));
  }
  state() { return this.heat3 < 0.3 ? 'Cold, and hardly moving' : this.heat3 < 0.9 ? 'Warming up' : this.lie2 > 0.5 ? 'Lying in the warm' : 'Going round the vents'; }
  override shine(g: Glints, k: number) { const w = this.body.where(JAW, [0, 0.95, 2.4], V()), q = this.heat3 * (0.2 + 0.8 * k) * 0.5; g.add(w.x, w.y, w.z, 5, q, q * 0.35, q * 0.08); }
  protected override hum() { if (this.heat3 > 0.3) this.c.audio.beast('hiss', this.loud() * 0.8, 3); this.c.audio.groan(this.loud() * 0.5); }
  protected live(dt: number) {
    const P = this.P, n = this.job.n, C = this.called; this.heat3 += ((P.did('friend') ? 1 : 0.08 + n * 0.28) - this.heat3) * damp(0.4, dt); this.left -= dt; if (!P.did('friend')) { this.halt(dt); if (n >= 2 && this.gap < 90) this.face(dt, this.toMe, 0.2); this.lie2 += ((n >= 2 ? 0 : 1) - this.lie2) * damp(0.7, dt); return; }
    if (C) { C.t -= dt; this.lie2 += -this.lie2 * damp(1.5, dt); if (this.walk(dt, C.x, C.z, this.pace * 3.2, 16, 0.9) < 19 || C.t < 0) { this.called = null; this.left = 40; } return; } const v = this.vents[this.next]!, d = Math.hypot(v.x - this.x, v.z - this.z); if (this.left < 0) { if (this.lie2 > 0.5) { this.next = (this.next + 1) % 3; this.left = 60; } else if (d < 24) this.left = 34; else this.left = 60; } const there = d < 24; this.lie2 += ((there ? 1 : 0) - this.lie2) * damp(0.7, dt); if (!there) this.walk(dt, v.x, v.z, this.pace, 20); else this.halt(dt);
  }
  override whistled() { const a = this.toMe; this.called = { x: this.me.x - Math.sin(a) * 15, z: this.me.z - Math.cos(a) * 15, t: 60 }; return true; }
  private steer(dt: number, k: Reins, to: number) { this.lie2 = 0; this.yaw += k.turn * dt * (0.9 - 0.3 * saturate(this.v / 20)); const v = k.go > 0 ? (k.rush ? 24 : 13) : k.go < 0 ? -3 : 0; this.v += (v - this.v) * damp(1.3, dt); this.go(dt); if (this.P.beat % 4 === 0 && this.v > 9) this.P.dust(this.x, this.body.at.y + 0.4, this.z, 3, 3, 3); const R = Math.hypot(this.x, this.z); if (R > 900) { this.x *= 900 / R; this.z *= 900 / R; } this.fresh2 -= dt; if (k.fire && this.fresh2 < 0) { this.fresh2 = 0.7; const h = this.yaw - to, from = this.body.where(JAW, [0, 0.95, 2.6], V()); this.c.audio.whoosh(1); for (let i = 1; i < 9; i++) this.P.dust(from.x + Math.sin(h) * i * 4, from.y + 0.1 * i, from.z + Math.cos(h) * i * 4, 5, 0.6 + i * 0.35, 3, Puff.Fire); this.c.life?.startle(this.P.out(from.x, from.y, from.z), 90); } }
  let() { this.left = 30; }
  override acts(o: Act[]) { if (!this.friend) this.job.acts(o); else if (!this.rider && this.near < 4) o.push(this.P.offer('ride', this.me.x, this.me.y + 1, this.me.z, 2, `Climb on to ${this.P.stead.name}`, () => { if (!this.c.ride(this.ride)) this.P.say2('You cannot climb on just now', 'Put away what you are doing first.'); })); }
  override sights(o: Sight[]) { if (!this.friend) this.job.sights(o); }

  // ---- For those who insist
  readonly moves: readonly Move[] = [
    { id: 'spit', from: 6, to: 95, wind: 1.4, go: 1, rest: 1.8, begin: () => { this.spat = 0; }, winding: (_q, dt) => { this.face(dt, this.toMe, 1); }, run: (q) => { const n = 2 + 2 * this.phase; while (this.spat < n && q > this.spat / n) { const i = this.spat++, a = this.P.dice() * TAU, r = i ? 4 + this.P.dice() * 9 : 0; this.lob(this.body.where(JAW, [0, 0.95, 2.6], V()), this.me.x + Math.sin(a) * r, this.me.z + Math.cos(a) * r, 4.5, 20, 1.7 + i * 0.2, true); } } },
    { id: 'sweep', from: 0, to: 26, wind: 1.1, go: 0.9, rest: 2, begin: () => this.fresh(), run: (_q, dt) => { this.yaw += dt * 4.6; this.swipe(['tail'], 28, 15); } },
    { id: 'flop', from: 0, to: 60, phase: 1, wind: 1.5, go: 0.8, rest: 3.4, mark: () => ({ x: this.x + Math.sin(this.yaw) * 12, z: this.z + Math.cos(this.yaw) * 12, r: 13 }), run: (q) => { if (q > 0.5 && !this.hit) { this.hit = true; this.slam(this.spot.x, this.spot.z, 13, 32, 58); this.P.dust(this.spot.x, this.body.at.y + 1, this.spot.z, 30, 10, 9, Puff.Fire); } }, end: () => { this.hit = false; } },
  ];
  protected override softness(p: { soft: number; id?: string }) { return p.id === 'belly' && !this.ply('flop').on ? 0.6 : p.soft; }
  protected stalk(dt: number) { this.heat3 = Math.min(1, this.heat3 + dt); this.lie2 += -this.lie2 * damp(3, dt); this.walk(dt, this.me.x, this.me.z, this.pace * (2.4 + 0.5 * this.phase), 15, 0.9); }

  protected pose(dt: number) {
    const P = this.body.pose, S = this.body.S, T = S.t, spit = this.ply('spit'), sweep = this.ply('sweep'), flop = this.ply('flop'), down = this.mood === 'dead' || this.mood === 'beaten' ? 1 : this.mood === 'dazed' ? 0.6 : 0; S.v = this.v; S.walk = this.pace; const F = (S.feet ??= new Feet(TOES.map(([x, , z]) => [x, z] as const), { step: 1.05, lift: 0.3, time: 0.8, groups: [0, 1, 1, 0], slack: 0.3, heavy: 0.35 })), at = F.step(S), B = F.plane(lie);
    const low = S.spring(0, Math.max(this.lie2 * 0.9, down), 0.4, 0.9), rear = S.spring(1, flop.wind * (flop.go > 0.3 ? 0 : 1), flop.go > 0 ? 2.4 : 0.7, 0.7), amp = 0.13 * saturate(Math.abs(this.v) / 3) + 0.02, ph = (at[0]!.z - at[1]!.z) * 0.9, wave = (z: number) => Math.sin(ph * 1.3 - z * 1.1) * amp + clamp(S.spin, -1.2, 1.2) * 0.1 * z * Math.abs(z), b = f.set(t3(0, B.y + 1 - 0.47 * low + rear * 0.75 + 0.012 * Math.sin(T * 0.9), 0), turn(clamp(-B.ahead * 0.7, -0.35, 0.35) - rear * 0.75, 0, clamp(-B.left * 0.7, -0.35, 0.35) + (this.mood === 'dead' ? 0.35 : 0)));
    for (let i = 0; i <= BODY; i++) { const z = 1.15 - i * 0.85; sp[i]!.copy(b.at(wave(z), 1 + 0.03 * Math.sin(ph + i), z)); } const u = b.dir(0, 1, 0); for (let i = 0; i < BODY; i++) P.seg(i, sp[i]!, sp[i + 1]!, u, 1 + 0.014 * Math.sin(T * 0.9 - i));
    const m = this.body.into(V().copy(this.me)), see = !down && !this.rider && this.heat3 > 0.3 && Math.hypot(m.x, m.z) < 8 && m.z > -0.5, yaw = S.spring(2, see ? clamp(Math.atan2(m.x, m.z), -0.8, 0.8) : 0.25 * Math.sin(T * 0.3) * this.heat3 - wave(1.5), 0.7, 0.8), nod = S.spring(3, (low > 0.5 && !see ? 0.18 : -0.05) + (spit.on ? (spit.go > 0 && spit.go < 1 ? 0.15 : -0.5 * spit.wind) : 0) - rear * 0.5, 1, 0.7), hq = f.q.clone().multiply(turn(nod, yaw, 0)), hp = b.at(wave(1.5), 1.05, 1.5); P.put(HEAD, hp, hq); const gape = S.spring(4, spit.on ? 0.25 + (spit.go > 0 && spit.go < 1 ? 0.45 : 0.1) : this.mood === 'rage' ? 0.22 : 0.05 + 0.04 * Math.sin(T * 0.7), 2, 0.7); P.put(JAW, P.where(HEAD, [0, 0.9, 1.65], t3()), f.q.clone().multiply(turn(nod + gape, yaw, 0)));
    tl[0]!.copy(b.at(wave(-1.4), 0.95, -1.4)); const curl = S.spring(5, sweep.on ? (sweep.go > 0 ? -0.5 : 0.6 * sweep.wind) : low * 0.34 * (S.ph > 0.5 ? 1 : -1), 0.9, 0.7); let a = 0; for (let i = 1; i <= NT; i++) { a += curl * 0.6 + Math.sin(T * 0.8 - i * 0.8) * 0.06 + Math.sin(ph * 1.3 + i * 0.8) * amp * 0.8 - clamp(S.spin, -1, 1) * 0.12; const p = tl[i - 1]!; tl[i]!.set(p.x + Math.sin(a) * 0.63, Math.max(B.y + 0.34 - i * 0.05, lerp(p.y, B.y + 0.3, 0.3 + 0.25 * low) + (sweep.on ? 0.06 : 0)), p.z - Math.cos(a) * 0.63); } P.string(TAIL, tl, NT, t3(0, 1, 0));
    HIPS.forEach((h, i) => { const g = at[i]!, hip = b.at(h[0] + wave(h[2]), h[1], h[2]), out = 1 + 0.16 * low, lift = i < 2 ? rear : 0; P.reach(LEG + i * 2, LEG + 1 + i * 2, hip, t3(g.x * out, g.y + lift * 1.25, g.z + lift * 0.3), b.dir(Math.sign(h[0]) * 0.5, 1, -0.15)); });
    this.body.lids += ((down ? 1 : this.heat3 < 0.3 ? 0.8 : low > 0.6 && !see ? 0.6 : 0.05) - this.body.lids) * damp(2, dt); this.body.glow = this.mood === 'dead' ? Math.max(0, this.body.glow - dt * 0.06) : this.heat3 * (0.9 + 0.25 * Math.sin(T * 1.4)) + spit.wind * 0.8 + smoothstep(0, 1, rear); this.body.where(HEAD, [0, 1, 2.65], this.nose);
  }
}
