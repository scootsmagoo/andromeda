import * as THREE from 'three';
import { TAU, clamp, saturate } from '../../../core/math';
import { Feet, Frame, lie, t3, turn } from '../../../render/life-plans/kit/pose';
import { hideFor } from '../../../render/steads/lair-hide';
import { CLAW, ELB, EYE, HIPS, HULL, LEG, SHO, SIZE, TOES, drawHull, hullTop, tenantParts, tenantShape } from '../../../render/steads/lair-tenant';
import { Kit } from '../../../render/stationkit';
import type { Act, Sight } from '../../field';
import { V } from '../../places/open';
import { Chores } from './errand';
import { Giant, type Deck, type Move, type Words } from './giant';
import type { Lair } from './place';

const f = new Frame(t3(0, 1.5, 0).clone());
/** It has outgrown its ship. There is a better one just over there, but that one is clamped down. */
export class Tenant extends Giant {
  readonly long = 34; readonly words: Words; private home!: Deck; private wreck = { x: 0, z: 0, yaw: 0 }; private yard = new THREE.Group(); private inYard = new THREE.Group(); private worn = new THREE.Group(); private fresh3 = new THREE.Group(); private job: Chores; private moving = 0; private at = 0; private left = 25; private goal = { x: 0, z: 0 }; private idle = true; private stamps = 0; private snip = false; private pinch = 0;
  constructor(P: Lair) {
    super(P); const s = P.stead.seed; this.pace = 2.6; this.turns = 0.5;
    this.words = {
      kind: 'the one in the ship', hail: 'If you hear a ship’s horn, step aside. It is not a ship.', what: `A crab. It was about so large when it found the wreck, I have pictures. Now it is too big for it. You can see where it pinches.`, near: 'From the side. It cannot see you when you stand in front of its claws, and it does not like surprises.',
      want: 'A bigger ship. And there is one, the other wreck out there, it came down two years ago. But the landing clamps are shut, and it cannot get it off the ground. It has tried. Three clamps, each with a wheel. You have hands.', fight: 'One of the salvage companies. They wanted the hull back. It gave them the hull, one piece at a time, quite hard.',
      friend: 'It is a new crab. It walks round with its eyes up. And it sounds the horn in the mornings. I have asked it not to.', slain: 'The salvage people have been already. They asked whether the inside was clean.', gone: 'It went into the water, ship and all. For a moment it looked as though the ship was sailing.',
      trophy: 'The tip of its claw', trophySay: `The tip of the larger claw. It is black, and as heavy as iron. On the inner side there is a worn place, where it held its door shut at night.`,
    };
    this.make(tenantShape(hideFor(P.body.def, s, P.soil())), 3200, tenantParts); this.home = this.deck(0, HULL, 17, hullTop); const me = Math.atan2(P.me.x, P.me.z), q = P.level(66, me - 0.7, 9); this.wreck = { ...q, yaw: me + 0.9 };
    this.job = new Chores(this, { id: 'clamp', label: 'Turn the wheel', name: 'Landing clamp', hold: 2.2, reach: 3, at: [0, 1, 2].map((i) => () => { const p = this.clampAt(i); return { x: p.x, y: P.ground(p.x, p.z) + 1, z: p.z }; }), on: (_i, k) => { this.c.audio.beast('creak', 1, 2); this.c.audio.rap('metal', 1, 4); this.c.shake(0.2); if (k < 3) P.say2(k === 1 ? 'One clamp is open' : 'Two clamps are open', k === 1 ? 'Two more, on the other side.' : `One more. ${P.stead.name} is watching you.`); else { this.moving = 1; this.voice(1); P.say2('The wreck is loose', `Get out of the way. ${P.stead.name} is coming.`); } } });
  }
  private clampAt(i: number) { const w = this.wreck, s = i === 1 ? -1 : 1, u = s * 5.4, v = i === 2 ? -8.5 : i === 0 ? 7 : 0.5; return { x: w.x + Math.cos(w.yaw) * u + Math.sin(w.yaw) * v, z: w.z - Math.sin(w.yaw) * u + Math.cos(w.yaw) * v }; }
  begin() { const q = this.P.level(12, 1.7, 8); this.x = q.x; this.z = q.z; this.yaw = this.P.rng.range(0, TAU); this.goal = q; this.settle(0); this.P.group.add(this.yard); }
  override build(k: Kit) {
    const P = this.P, w = this.wreck, y = P.ground(w.x, w.z), friend = P.did('friend'); this.home.group.add(this.worn, this.fresh3); this.yard.add(this.inYard); this.worn.visible = !friend; this.inYard.position.set(w.x, y + 2.2, w.z); this.inYard.rotation.set(0.05, w.yaw, 0.1); this.fresh3.visible = friend; P.plot([{ x: w.x, z: w.z, r: 17 }]);
    P.slice(() => { const a = new Kit(); drawHull(a, P.stead.seed, true); this.lent = P.part(a, this.worn); if (friend) this.leaveOld(w.x + 2, w.z + 2, w.yaw + 0.4); }); P.slice(() => { const b = new Kit(); drawHull(b, P.stead.seed ^ 0x77, false); this.newer = P.part(b, friend ? this.fresh3 : this.inYard); });
    if (!friend) for (let i = 0; i < 4; i++) P.S.box({ x: w.x + Math.sin(w.yaw) * (i - 1.5) * 6.5, z: w.z + Math.cos(w.yaw) * (i - 1.5) * 6.5, r: w.yaw, hx: 3.4, hz: 3.4, y0: y - 1, y1: y + 5, id: 'wreck' });
    P.slice(() => { for (let i = 0; i < 3; i++) { const p = this.clampAt(i), y1 = P.ground(p.x, p.z); k.at(p.x, y1 - 0.3, p.z, () => { k.mat([0.5, 0.38, 0.08], 0).box(0, 0, 0, 1.5, 0.7, 1.5, 0.08); k.mat([0.16, 0.16, 0.17], 0).bar([-0.5, 0.6, 0], [-2.2, 1.8, 0], 0.45); k.mat([0.5, 0.1, 0.05], 0).at(0.3, 1.45, 0, () => k.lathe([[0.55, -0.05], [0.62, 0], [0.55, 0.05], [0.5, 0], [0.55, -0.05]], 16)); k.rod([0.3, 0.6, 0], [0.3, 1.45, 0], 0.08, 7); for (let j = 0; j < 3; j++) k.bar([0.3 + Math.sin(j * 1.05) * 0.55, 1.45, Math.cos(j * 1.05) * 0.55], [0.3 - Math.sin(j * 1.05) * 0.55, 1.45, -Math.cos(j * 1.05) * 0.55], 0.06); }, w.yaw + (i === 1 ? Math.PI : 0)); } });
  }
  private lent: THREE.Object3D | null = null; private newer: THREE.Object3D | null = null;
  /** What it lived in, put down where it got out of it. */
  private leaveOld(x: number, z: number, yaw: number) { if (!this.lent) return; const y = this.P.ground(x, z), g = new THREE.Group(); g.position.set(x, y + 2, z); g.rotation.set(-0.08, yaw, 0.35); this.yard.add(g); g.add(this.lent); this.worn.visible = false; this.shell = { x, z }; for (let i = 0; i < 4; i++) this.P.S.box({ x: x + Math.sin(yaw) * (i - 1.5) * 6.5, z: z + Math.cos(yaw) * (i - 1.5) * 6.5, r: yaw, hx: 3.4, hz: 3.4, y0: y - 1, y1: y + 5 }); }
  private shell: { x: number; z: number } | null = null;
  state() { return this.moving ? 'Moving house' : this.idle ? 'Standing about' : this.friend ? 'Out for a walk in its new home' : 'Squeezing along in a ship that is too small'; }
  protected override hum() { this.c.audio.horn(0.25, this.loud() * 0.7, false); }

  protected live(dt: number) {
    const P = this.P, w = this.wreck, C = this.called; if (this.moving) { this.at += dt; if (this.moving === 1) { const a = w.yaw + Math.PI / 2, x = w.x + Math.sin(a) * 17, z = w.z + Math.cos(a) * 17; if (this.walk(dt, x, z, this.pace * 2, 3, 0.9) < 5 && this.face(dt, w.yaw, 0.6) < 0.15) { this.moving = 2; this.at = 0; this.voice(0.8, 'groan'); } } else { this.halt(dt); if (this.at > 2.2 && this.moving === 2) { this.moving = 3; const p = V(0, 0, 0).applyMatrix4(this.home.now), a = this.yaw; this.leaveOld(p.x - Math.sin(a) * 9, p.z - Math.cos(a) * 9, a + 0.5); this.c.audio.crash(1, this.loud()); this.c.shake(0.6); P.dust(p.x, P.ground(p.x, p.z) + 1, p.z, 50, 11, 8); P.S.drop('wreck'); } if (this.at > 4.6 && this.moving === 3) { this.moving = 4; if (this.newer) this.fresh3.add(this.newer); this.fresh3.visible = true; this.c.audio.boom(0.6, this.loud()); this.c.audio.rap('metal', 1, 5); P.dust(this.x, this.body.at.y + 4, this.z, 30, 8, 5); } if (this.at > 6.5) { this.moving = 0; this.idle = true; this.left = 50; this.c.audio.horn(0.3, 1, true); P.befriend('It turned all the way round, twice, so that you could see it from every side.'); } } return; }
    if (this.carrying && this.sail) { this.sail -= dt; this.idle = false; } this.left -= dt; if (C) { C.t -= dt; if (this.walk(dt, C.x, C.z, this.pace * 2.4, 17, 0.9) < 20 || C.t < 0) { this.called = null; this.idle = true; this.left = 50; } return; }
    if (this.left < 0) { this.idle = !this.idle; this.left = this.idle ? 16 : 40; if (!this.idle) this.goal = P.level(30 + P.dice() * 55, P.dice() * TAU, 5); } if (this.idle) { this.halt(dt); if (this.gap < 40) this.face(dt, this.toMe, 0.25); } else if (this.walk(dt, this.goal.x, this.goal.z, this.pace, 5) < 7) { this.idle = true; this.left = 14; }
  }
  private sail = 0;
  override whistled() { const a = this.toMe; if (this.carrying) return false; this.called = { x: this.me.x - Math.sin(a) * 15, z: this.me.z - Math.cos(a) * 15, t: 80 }; return true; }
  override acts(o: Act[]) {
    const P = this.P, m = this.me; if (!this.friend && !this.moving) this.job.acts(o); if (this.shell && !P.did('looted') && Math.hypot(this.shell.x - m.x, this.shell.z - m.z) < 9) o.push(P.offer('shell', this.shell.x, m.y + 1, this.shell.z, 8, 'Look through the old ship', () => { P.did('looted', true); this.c.loot(P.site, 'hoard', 90, 'The old ship'); this.c.read('Written on the inside of the hull', 'Scratches, in rows, at the height of its eyes. Each row is a little higher than the one before.\n\nSomebody has been measuring how much they had grown.'); }, { hold: 1.2 }));
    if (this.friend && this.carrying === this.home) { const h = V(0, 4.2, 5).applyMatrix4(this.home.now); o.push(P.offer('horn', h.x, h.y, h.z, 3.4, 'Sound the horn', () => { this.c.audio.horn(0.35, 1, true); this.left = 30; this.idle = false; const a = this.yaw; this.goal = { x: this.x + Math.sin(a) * 60, z: this.z + Math.cos(a) * 60 }; if (Math.hypot(this.goal.x, this.goal.z) > 120) this.goal = { x: 0, z: 0 }; this.P.say2('It sets off', 'Sound it again to go somewhere else.'); })); o.push(P.offer('down', m.x, m.y, m.z, 1.5, 'Climb down', () => { const a = this.yaw + Math.PI / 2; this.hop(this.x + Math.sin(a) * 26, null, this.z + Math.cos(a) * 26); })); }
    else if (this.friend && !this.moving && this.near < 4) o.push(P.offer('aboard', m.x, m.y + 1, m.z, 2, 'Climb up on the ship', () => { const t = V(0, 4.4, 1).applyMatrix4(this.home.now); this.hop(t.x, t.y, t.z); }));
  }
  private hop(x: number, y: number | null, z: number) { const w = this.c.walker; if (!w) return; this.P.seat.global(x, y ?? this.P.ground(x, z) + 0.1, z, w.pos); w.vel.set(0, 0, 0); this.c.audio.rap('metal', 0.7, 1); }
  override sights(o: Sight[]) { if (!this.friend && !this.moving) this.job.sights(o); if (this.shell && !this.P.did('looted')) o.push({ key: 'shell', pos: this.P.out(this.shell.x, this.P.ground(this.shell.x, this.shell.z) + 7, this.shell.z), label: 'The old ship' }); }

  // ---- For those who insist
  readonly moves: readonly Move[] = [
    { id: 'pound', from: 0, to: 30, wind: 1.5, go: 0.5, rest: 2.3, mark: () => ({ x: this.me.x, z: this.me.z, r: 8 }), winding: (_q, dt) => this.face(dt, this.toMe + 0.25, 1.2), run: (q) => { if (q > 0.55 && !this.snip) { this.snip = true; this.slam(this.spot.x, this.spot.z, 8, 30, 28 + 12 * this.phase); } }, end: () => { this.snip = false; } },
    { id: 'scuttle', from: 12, to: 90, wind: 1.2, go: 1.9, rest: 2, begin: () => this.fresh(), winding: (_q, dt) => this.face(dt, this.toMe + Math.PI / 2, 2.2), run: (q, dt) => { const a = this.yaw - Math.PI / 2, v = 25 * Math.sin(Math.PI * Math.min(1, q + 0.06)); this.x += Math.sin(a) * v * dt; this.z += Math.cos(a) * v * dt; this.swipe(['leg0', 'leg1', 'leg2', 'leg3', 'leg4', 'leg5', 'big', 'small'], 24, 15); if (this.P.beat % 4 === 0) this.P.dust(this.x, this.body.at.y + 0.5, this.z, 5, 6, 4); } },
    { id: 'hail', from: 15, to: 110, phase: 1, wind: 1.6, go: 1.2, rest: 2.2, begin: () => { this.stamps = 0; this.c.audio.horn(0.15, 1, true); }, run: (q) => { const n = 3 + this.phase; while (this.stamps < n && q > this.stamps / n) { const i = this.stamps++, a = this.P.dice() * TAU, r = i ? 5 + this.P.dice() * 9 : 0; this.lob(V(0, 4, -5).applyMatrix4(this.home.now), this.me.x + Math.sin(a) * r, this.me.z + Math.cos(a) * r, 4.5, 18, 2 + i * 0.15); } } },
  ];
  protected stalk(dt: number) { this.walk(dt, this.me.x, this.me.z, this.pace * (1.9 + 0.5 * this.phase), 19, 0.9); }
  protected override softness(p: { soft: number; id?: string }) { return p.id === 'eye' && this.mood !== 'rage' && this.mood !== 'dazed' ? 1 : p.soft; }

  protected pose() {
    const P = this.body.pose, S = this.body.S, T = S.t, pound = this.ply('pound'), hail = this.ply('hail'), scut = this.ply('scuttle'), down = this.mood === 'dead' || this.mood === 'beaten' ? 1 : this.mood === 'dazed' ? 0.7 : 0; S.v = this.v; S.walk = this.pace; const F = (S.feet ??= new Feet(TOES.map(([x, , z]) => [x, z] as const), { step: 0.8, lift: 0.42, time: 0.62, groups: [0, 1, 1, 0, 0, 1], slack: 0.45, heavy: 0.22 })), at = F.step(S), B = F.plane(lie), low = S.spring(0, Math.max(down, this.moving >= 2 ? 0.55 : 0, this.idle && this.mood === 'calm' ? 0.18 : 0), 0.6, 0.8);
    const bob = Math.sin(T * 7) * 0.02 * saturate(this.v / 3), shake = this.moving >= 2 ? 0.08 * Math.sin(T * 11) * (this.at < 2.2 || this.at > 4.4 ? 1 : 0.2) : hail.on && hail.go > 0 && hail.go < 1 ? 0.1 * Math.sin(T * 15) : 0; f.set(t3(0, B.y + 1.5 - 1.0 * low + bob + 0.02 * Math.sin(T * 1.1), 0), turn(clamp(-B.ahead * 0.8, -0.4, 0.4) - 0.16 * pound.wind * (pound.go > 0.5 ? -1 : 1), 0, clamp(-B.left * 0.8, -0.4, 0.4) + shake + (this.mood === 'dead' ? 0.2 : 0))); P.hang(0, f);
    HIPS.forEach((h, i) => { const g = at[i]!, s = Math.sign(h[0]); P.reach(LEG + i * 2, LEG + 1 + i * 2, f.at(h[0], h[1], h[2]), t3(g.x * (1 + 0.1 * low), g.y, g.z), t3(s * 0.45, 1, h[2] * 0.3)); });
    // Claws: picked at each other, held up, or brought down.
    const m = this.body.into(V().copy(this.me)), fid = Math.sin(T * 0.9) * 0.5 + 0.5, raise = S.spring(1, this.mood === 'warned' || this.mood === 'rage' ? 0.75 : 0, 0.8, 0.7); for (const [i, s] of [1, -1].entries()) {
      const sh = f.at(...SHO[i]!), big = i === 1, tip = down ? t3(s * 1.7, B.y + 0.35, 2.2) : t3(s * (0.85 + 0.35 * raise + 0.1 * fid), 1.0 + B.y + raise * 1.5 + 0.16 * Math.sin(T * 1.3 + i * 2) - 0.45 * low, 2.45 - 0.35 * raise + 0.1 * Math.sin(T * 0.7 + i)); if (this.moving >= 2) tip.set(s * 1.5, 2.7 - low, -0.1); if (big && pound.on) { const q = pound.go; tip.set(-1.1, 3.7 * pound.wind + 0.4, 1.7).lerp(t3(clamp(m.x, -2.2, 0.8), 0.45, clamp(m.z, 2.2, 3.6)), q > 0 ? saturate(q * 2) : 0); } if (scut.on) tip.set(s * 1.9, 1.9, 1.5);
      const w = t3(S.spring(2 + i * 3, tip.x, pound.go > 0 ? 3 : 0.9, 0.8), S.spring(3 + i * 3, tip.y, pound.go > 0 ? 3 : 0.9, 0.8), S.spring(4 + i * 3, tip.z, pound.go > 0 ? 3 : 0.9, 0.8)); P.reach(CLAW + i * 3, CLAW + 1 + i * 3, sh, w, t3(s * 1, 0.7, 0.1)); const open = S.spring(8 + i, big ? (pound.on ? 0.9 * (1 - saturate(pound.go * 2)) : raise * 0.6 + 0.12 * fid) : 0.15 + 0.35 * Math.max(0, Math.sin(T * 2.3)) * (this.mood === 'calm' ? 1 : 0.3), 2, 0.7), e = P.where(CLAW + 1 + i * 3, ELB[i]!, t3()), dir = t3().copy(w).sub(e).normalize(), end = t3().copy(w).addScaledVector(dir, 0.95).add(t3(-s * 0.15, open * 0.7, 0)); P.seg(CLAW + 2 + i * 3, w, end, t3(0, 1, 0)); }
    const see = Math.hypot(m.x, m.z) < 9; for (const [i, s] of [1, -1].entries()) { const a = f.at(s * 0.3, 1.75, 1.25), hide2 = S.spring(10 + i, down ? 0.9 : this.flinch > 0.5 || this.moving >= 2 ? 0.85 : S.now(9, 1.2, i) * 0.4, 2.2, 0.8), lx = S.spring(12 + i, see ? clamp(m.x * 0.1, -0.35, 0.35) : 0.16 * Math.sin(T * 0.5 + i * 2.1), 0.9, 0.7); P.seg(EYE + i, a, f.at(s * (0.52 + 0.25 * hide2) + lx, 2.5 - 0.5 * hide2, 1.6 + 0.35 * hide2), f.dir(0, 0, 1)); }
    this.pinch = T; this.body.lids = down; this.body.glow = 1; this.body.where(0, [0, 1.6, 1.5], this.nose); void SIZE;
  }
  override dispose() { super.dispose(); this.yard.removeFromParent(); void this.pinch; }
}
