import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../../../core/math';
import { hash32 } from '../../../core/rng';
import type { Shot } from '../../../render/ordnance';
import { Salvage } from '../../../render/salvage';
import type { Contact } from '../../../render/traffic';
import { BeltField, river, type Loose, type Rock } from '../../../render/wilds/belt-field';
import { Hollow } from '../../../render/wilds/belt-hollow';
import { HOLLOW } from '../../../render/wilds/belt-route';
import { Hulks } from '../../../render/wilds/belt-hulks';
import { Shacks } from '../../../render/wilds/belt-shack';
import { KINDS, kindOf, type BeltKind } from '../../../render/wilds/belt-shape';
import { PIRATE_SIDE } from '../../../universe/trouble';
import { GOOD } from '../../../universe/trade';
import type { Foe } from '../../combat';
import type { Flight, FlightInput } from '../../flight';
import type { WildCtx, Wonder, WonderMaker } from '../kit';
import { LIVE } from './live';
import { Run } from './run';
import { BeltSound } from './sound';
import { AFTER, BURST, FOLK, HELLO, JUMPED, JUMPERS, ORE, WELCOME } from './words';

type V3 = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), STILL = V();
interface Load { good?: string; n: number; item?: string }
const rnd = (a: number, b: number) => a + (b - a) * Math.random();
export const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

/** A river of rock between the worlds: things to fly past, things to break open, and a mountain with a town in it. */
export class Shoals implements Wonder {
  readonly f: BeltField; readonly kind: BeltKind; readonly sound: BeltSound; readonly run: Run; hollow: Hollow | null = null; private shacks: Shacks | null = null; private hulks: Hulks | null = null; private cans: Salvage<Load>; private none: readonly Foe[] = [];
  /** The player, metres from the middle. */ readonly p = V(); private was = V(1e12, 0, 0); private l = V(); private l2 = V();
  /** Close shaves in a row, seconds until the row ends, and how much of the thrill is still about: 0 to 1. */ chain = 0; private left = 0; flow = 0; private cand: { q: Rock; m: number } | null = null; private shaved = new Map<Rock, number>(); private whooshed = 0;
  lampOn = false; private met = 0; private wake = -1; private gang: Contact[] = []; private lode: Rock | null = null; private look = 0; private storm = { t: -1, next: rnd(120, 190), dir: V(), owed: 0 }; private talked = false; private said = 0; private who: string;
  constructor(readonly c: WildCtx) {
    const k = import.meta.env.DEV && /[?&]belt=(\w+)/.exec(location.search)?.[1]; this.kind = KINDS.find((q) => q === k) ?? kindOf(c.spot.seed); this.sound = new BeltSound(c.audio);
    this.f = new BeltField(c.world, c.at, this.kind, c.spot.seed); this.cans = new Salvage<Load>(c.world); this.who = c.has('over') ? FOLK[1 + (c.spot.seed % (FOLK.length - 1))]! : FOLK[0]; this.run = new Run(this); LIVE.belt = this;
  }
  get ready() { return this.f.whole; }
  get told() { return this.c.hasHere('told') || this.c.has('over'); }

  update(dt: number, c: WildCtx) {
    const f = this.f; this.p.copy(c.here).sub(c.at); f.ship.copy(this.p); f.shipV.copy(c.flight.vel); f.nose.set(0, 0, -1).applyQuaternion(c.flight.quat); f.shipR = c.me.radius;
    f.update(dt, (p, r) => this.knocked(p, r)); if (!f.ready) return;
    if (!this.shacks && f.whole) { this.shacks = new Shacks(f, c.spot.seed); this.hulks = new Hulks(f, c.spot.seed, this.kind === 'wreck' ? 0.8 : 0.025); return; }
    if (this.shacks) this.hollow ??= new Hollow(f, f.keep[0]!.p, c.spot.seed, c.hasHere('burst')); this.shacks?.update(f.eye); this.hulks?.update(f.eye); this.run.update(dt); this.reel(dt);
    if (!c.within) { this.was.copy(this.p); if (this.chain) this.cash(); return; }
    if (dt > 0 && c.flying) this.fly(dt);
    this.was.copy(this.p); this.story(dt); this.weather(dt); this.herd(dt);
  }
  /** Two hills have met. */
  private knocked(p: V3, r: number) {
    const c = this.c, d = p.distanceTo(this.p), near = clamp(1 - d / 9000, 0, 1) ** 1.5; if (d > 20e3) return; const at = p.clone().add(c.at); this.sound.knock(near); c.shake(0.7 * near * near);
    for (let i = 0; i < 16; i++) { const v = V().randomDirection().multiplyScalar(rnd(12, 70)); if (d < 9000) this.puff(at.clone().addScaledVector(v, 1.4), v.multiplyScalar(0.6), r * rnd(0.1, 0.24), rnd(4, 9)); this.f.throw(p.x + v.x, p.y + v.y, p.z + v.z, v.x * 1.4, v.y * 1.4, v.z * 1.4, rnd(3, 17), rnd(12, 26), { solid: i % 3 === 0, crack: rnd(0.2, 0.9) }); }
    if (d < 5000) c.ord.blast(at, STILL, 14, 0.4);
  }
  /** Dust, the colour of the place. */
  puff(at: V3, v: V3, size: number, secs: number, heat = 0) { const k = 1 - this.f.dark; this.c.ord.puff(at, STILL, v, heat, size * 0.4, size * 1.6, secs, 0.2 + 0.35 * k, 0.35 * k); }

  // ------------------------------------------------------------ breaking things

  /** Something has hit a rock. */
  hurt(q: Rock, n: number, at: V3, dir: V3) {
    if (q.hp > 1e8) { this.puff(at, dir.clone().multiplyScalar(-14), 4, 1.4); return; }
    const full = q.hp / Math.max(0.02, 1 - q.crack); q.hp -= n; q.crack = clamp(1 - q.hp / full, 0, 0.98); this.f.touch(); if (q.r > 60) this.sound.seam(q.crack); if (q.hp <= 0) this.shatter(q, dir, 1); else if (Math.random() < 0.5) { const l = at.clone().sub(this.c.at), v = V().randomDirection().multiplyScalar(18).addScaledVector(dir, -22); this.f.throw(l.x, l.y, l.z, v.x, v.y, v.z, rnd(0.6, 2.4), rnd(2, 5)); }
  }
  /** It comes to pieces, and what was in it comes out. */
  shatter(q: Rock, dir: V3, hard: number) {
    const c = this.c, f = this.f, big = q.r > 60, n = big ? 16 : clamp(Math.round(4 + q.r / 5), 5, 11), at = V(q.x, q.y, q.z).add(c.at), d = at.distanceTo(c.here), near = clamp(1 - d / 4500, 0.08, 1), own = q as Partial<Loose>; f.lose(q);
    for (let i = 0; i < n; i++) { const o = V().randomDirection(), v = o.clone().multiplyScalar(rnd(6, 26) + q.r * 0.16).addScaledVector(dir, 14 * hard); f.throw(q.x + o.x * q.r * 0.5, q.y + o.y * q.r * 0.5, q.z + o.z * q.r * 0.5, v.x + (own.vx ?? 0) * 0.5, v.y + (own.vy ?? 0) * 0.5, v.z + (own.vz ?? 0) * 0.5, q.r * rnd(0.16, big ? 0.4 : 0.46), big ? rnd(16, 34) : rnd(4, 10), { solid: big && i % 2 === 0, crack: q.rich ? 1 : 0.25 }); }
    for (let i = 0; i < (big ? 12 : 4); i++) { const v = V().randomDirection().multiplyScalar(q.r * rnd(0.12, 0.4)); this.puff(at.clone().addScaledVector(v, 1), v, q.r * rnd(0.5, 0.9), rnd(1.6, 4)); }
    if (big) { c.ord.blast(at, STILL, q.r * 0.34, 0.8); this.sound.burst(near); c.shake(0.8 * near); c.audio.rumble(3, near, 'crack'); this.f.fire.at.set(q.x, q.y, q.z); this.f.fire.size = q.r * 3; const o = f.u.uOre.value; f.fire.c.setRGB(o.r * 5, o.g * 5, o.b * 5); } else c.audio.crack(near, this.kind === 'crystal' || this.kind === 'ice', clamp(q.r / 20, 0.3, 2));
    if (q.rich) { const O = ORE[this.kind], m = big ? 4 + (q.key % 2) : 1; for (let i = 0; i < m; i++) { const item = big ? i % 2 === 0 : Math.random() < 0.6, id = item ? O.items[Math.floor(Math.random() ** 1.5 * 3)]! : O.goods[Math.floor(Math.random() * 3)]!; this.cans.drop(at, dir.clone().multiplyScalar(20), item ? { item: id, n: big ? Math.floor(rnd(2, 5)) : 1 } : { good: id, n: Math.floor(rnd(1, 4)) }, O.label, `#${f.u.uOre.value.clone().multiplyScalar(0.6).getHexString()}`, 0.15 + i * 0.08); } if (big) this.dug(); }
  }
  private reel(dt: number) {
    const c = this.c; for (const q of this.cans.update(dt, c.time, c.flying ? c.here : null, c.flight.vel, c.me.radius, c.ord)) {
      const o = q.load; c.audio.scoop(); if (o.item) c.say(q.label, c.pack.loot({ items: [{ id: o.item, n: o.n }], credits: 0, arm: null })); else { const g = GOOD[o.good!]!, got = c.deals.stow(g.id, o.n), over = Math.round((o.n - got) * g.base * 0.8); if (over) c.pay(over, `Hold is full, so ${g.name.toLowerCase()} was sold`); if (got) c.say(q.label, `${got} ${g.name.toLowerCase()}, into the hold`); }
    }
    const F = this.f.fire; if (!this.run.busy) F.c.multiplyScalar(Math.exp(-dt * 2.4));
    // Somebody's porch light, when there is no bigger one about.
    const h = this.shacks?.close; this.lampOn = !!h && h.d < 2500; if (h && this.lampOn && !this.run.busy && F.c.r < 0.45) { F.at.copy(h.lamp); F.size = 130; F.c.setRGB(0.9, 0.52, 0.22); }
  }

  // ------------------------------------------------------------ flying

  private fly(dt: number) {
    const c = this.c, f = this.f, sp = c.flight.speed, deep = this.run.where.deep; this.flow += ((this.chain ? Math.min(1, 0.12 + this.chain / 11) : 0) - this.flow) * damp(this.chain ? 1.6 : 0.5, dt);
    if (this.p.distanceToSquared(this.was) < 900 ** 2) this.plough();
    const A = f.about(this.p.x, this.p.y, this.p.z), g = A.far - c.me.radius * 0.6, q = A.rock;
    // Something large going by has a sound, wanted or not.
    if (q && g < 130 + q.r * 0.5 && sp > 160 && c.time - this.whooshed > 0.16 && !this.shaved.has(q)) { this.whooshed = c.time; c.audio.whoosh(clamp(sp / 900, 0.2, 1) * smoothstep(160, 20, g)); }
    if (sp > 230 && q && g < 48 && !deep) { if (this.cand?.q !== q) { if (this.cand) this.shave(this.cand.q, this.cand.m); this.cand = { q, m: g }; } else this.cand.m = Math.min(this.cand.m, g); }
    else if (this.cand) { this.shave(this.cand.q, this.cand.m); this.cand = null; }
    for (const [k, t] of this.shaved) if (c.time - t > 7) this.shaved.delete(k);
    if (this.chain && (this.left -= dt) <= 0) this.cash();
  }
  /** Close enough to count. */
  shave(q: Rock | null, m: number, note = '') {
    const c = this.c; if (q) { if (this.shaved.has(q) && q.r < 200) return; if (this.shaved.has(q) && c.time - this.shaved.get(q)! < 2.5) return; this.shaved.set(q, c.time); } const near = clamp(1 - m / 48, 0, 1); this.chain += q && (q as Loose).storm ? 2 : 1; this.left = Math.max(3.4, 6.5 - this.chain * 0.18);
    this.sound.shave(this.chain - 1, near); c.shake(0.1 + 0.14 * near); c.combat.say(this.chain > 1 ? `Close shave ×${this.chain}` : 'Close shave', note || (this.chain === 3 ? 'You go faster for as long as it lasts' : `${Math.max(1, Math.round(m))} m`), 'good', 1.5);
  }
  /** Paid for nerve. */
  private cash() { const n = this.chain, c = this.c; this.chain = 0; if (n < 3) return; const best = c.best('shaves') ?? 0, pay = Math.min(6000, Math.round((n * n * 6 + n * 14) / 5) * 5); this.sound.bank(n); c.pay(pay, n > best ? `Close shaves: ${n} in a row, your best yet` : `Close shaves: ${n} in a row`); if (n > best) c.setBest('shaves', n); }
  /** The run is over the hard way. */
  private spoil() { if (this.chain > 2) { this.sound.lost(); this.cash(); } this.chain = 0; this.cand = null; }
  /** Little ones do not stop a ship. They come off worse. */
  private plough() {
    const c = this.c, a = this.was, b = this.p, r = c.me.radius * 0.72, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l2 = dx * dx + dy * dy + dz * dz; if (l2 < 1) return;
    const hit = (q: Rock) => { if (q.dead || q.r >= 20 || q.r < 2.4) return false; const t = clamp(((q.x - a.x) * dx + (q.y - a.y) * dy + (q.z - a.z) * dz) / l2, 0, 1); return Math.hypot(a.x + dx * t - q.x, a.y + dy * t - q.y, a.z + dz * t - q.z) < q.r * 0.9 + r; };
    const smash = (q: Rock) => { const v = c.flight.vel, d = v.clone().normalize(); this.shatter(q, d.multiplyScalar(4), 1); c.hurt(1.5 + q.r * 0.35, V(q.x, q.y, q.z).add(c.at)); v.multiplyScalar(1 - q.r * 0.008); c.shake(0.2 + q.r * 0.025); c.audio.crash(clamp(q.r / 24, 0.2, 0.8)); if (q.r > 7) this.spoil(); };
    const L = this.f.solids(b.x, b.y, b.z); for (const q of L) if (hit(q)) smash(q); for (const q of [...this.f.loose]) if (hit(q)) smash(q);
  }
  gap(p: V3) { const l = this.l.copy(p).sub(this.c.at), r = l.lengthSq(); if (r > 9e4 ** 2) return 1e5; if (this.run.where.deep) return Math.min(this.hollow!.gap(l.x - this.hollow!.at.x, l.y - this.hollow!.at.y, l.z - this.hollow!.at.z), this.f.looseGap(l.x, l.y, l.z)); const H = this.hollow; let g = Math.min(this.f.gap(l.x, l.y, l.z), this.hulks?.gap(l.x, l.y, l.z) ?? 1e5); if (H) g = Math.min(g, H.gap(l.x - H.at.x, l.y - H.at.y, l.z - H.at.z)); return g; }
  knock(speed: number, n: V3) {
    const c = this.c; void n; this.spoil(); c.flight.shake = Math.min(1, c.flight.shake + 0.25 + speed / 1400); c.audio.crash(clamp(speed / 700, 0.25, 1)); c.flight.throttle *= 0.6; if (speed > 90) { c.hurt(clamp((speed - 60) * 0.02, 1, 14), c.here.clone().addScaledVector(n, -20)); const at = c.here.clone().addScaledVector(n, -c.me.radius); this.puff(at, n.clone().multiplyScalar(20), 9, 2); c.ord.hullHit(at, STILL, 2); } return true;
  }
  limit(p: V3) {
    const l = this.l2.copy(p).sub(this.c.at), far = l.length(); if (far > 76e3) return Math.max(2500, (far - 70e3) * 0.35); const k = this.run.limit(); if (k) return k * (1 + 0.35 * this.flow);
    // Wide open where it is empty; near a mountain the walls set the pace, unless the player is showing off.
    const A = this.f.about(l.x, l.y, l.z), H = this.hollow, big = H ? Math.min(A.big, l.distanceTo(H.at) - HOLLOW) : A.big, o = this.l.copy(l).applyQuaternion(this.f.own), d = river(o.x / 1e3, o.y / 1e3, o.z / 1e3), open = lerp(3200, 760, smoothstep(0.03, 0.35, d)); return Math.min(open, 330 + Math.max(0, big) * 0.75) * (1 + 0.85 * this.flow);
  }
  wall(from: V3, dir: V3, range: number) {
    const o = this.l.copy(from).sub(this.c.at), r = o.length(); if (r > 8e4 + range || !this.f.ready) return Infinity; const H = this.hollow, i = H ? H.ray(this.l2.copy(o).sub(H.at), dir, range) : Infinity; if (this.run.where.deep) return i; return Math.min(this.f.ray(o, dir, range).t, i);
  }
  chipped(at: V3, dir: V3, shot: Shot) {
    const o = this.l.copy(at).sub(this.c.at).addScaledVector(dir, -5), h = this.run.where.deep ? null : this.f.ray(o, dir, 14).rock; if (h) this.hurt(h, shot.damage, at.clone(), dir); else { this.puff(at, dir.clone().multiplyScalar(-16), 5, 1.2); if (Math.random() < 0.3) { const v = V().randomDirection().multiplyScalar(20).addScaledVector(dir, -20), l = at.clone().sub(this.c.at); this.f.throw(l.x, l.y, l.z, v.x, v.y, v.z, rnd(0.5, 1.6), 3); } }
  }
  steer(dt: number, inp: FlightInput, f: Flight) { void inp; return this.run.steer(dt, f); }
  camera(pos: V3, quat: THREE.Quaternion) { return this.run.camera(pos, quat); }

  // ------------------------------------------------------------ who is about

  private radio(l: readonly string[], i = this.said++) { this.c.shout(this.who, l[i % l.length]!); }
  private story(dt: number) {
    const c = this.c; this.met += dt; if (!this.talked && this.met > 3.5 && c.flying) { this.talked = true; this.radio(c.has('over') ? WELCOME : HELLO, 0); }
    if ((this.look -= dt) < 0) { this.look = 1.2; this.lode = this.f.lode(this.p); }
    if (this.wake > 0 && (this.wake -= dt) <= 0) this.light();
    if (this.gang.length) { this.gang = this.gang.filter((s) => s.hull > 0 && !s.adrift && c.traffic?.contacts.includes(s)); if (!this.gang.length) { this.sound.mark(true); if (!c.hasHere('claim')) { c.doneHere('claim'); c.done('claim'); c.pay(400, 'Bounty on claim jumpers'); if (!this.told) c.shout(this.who, JUMPED); } } }
  }
  /** Ore has been spilled, and heard. */
  private dug() {
    const c = this.c; this.radio(BURST); c.done('ore'); c.doneHere('ore'); if (this.gang.length || this.wake > 0 || this.run.busy) return; if (!c.hasHere('claim') || Math.random() < 0.3) this.wake = 5;
  }
  /** They were there all along, with everything switched off. */
  private light() {
    const c = this.c, t = c.traffic; if (!t) return; const back = V(0, 0, 1).applyQuaternion(c.flight.quat), side = V(1, 0, 0).applyQuaternion(c.flight.quat), at = c.here.clone().addScaledVector(back, 1250).addScaledVector(side, rnd(-500, 500));
    for (let i = 0; i < 12 && this.gap(at) < 160; i++) at.add(V().randomDirection().multiplyScalar(220));
    this.gang = t.raise({ faction: PIRATE_SIDE, classes: c.has('over') ? ['interceptor', 'interceptor', 'interceptor'] : ['interceptor', 'interceptor'], at, from: 'here', against: 'player', wanted: 260, skill: c.has('over') ? [2, 1] : [1, 0] }); for (const s of this.gang) c.ord.lamp(s.pos, STILL, '#ffdf9a', 90, 6);
    this.sound.wake(); c.shout('Claim jumper', JUMPERS[Math.floor(Math.random() * JUMPERS.length)]!); c.combat.say('Claim jumpers behind you', 'They were hiding among the rocks', 'bad', 3);
  }
  /** Ships know nothing about rocks. They are kept out of them. */
  private herd(dt: number) {
    for (const s of [...this.gang, ...this.run.crew]) { const q = s as unknown as { p: V3; v: V3; body: unknown }; if (q.body || !q.p || !q.v) continue; const g = this.gap(s.pos); if (g > s.radius + 90) continue; const e = V(), n = V(); for (const k of ['x', 'y', 'z'] as const) { e.copy(s.pos); e[k] += 4; n[k] = this.gap(e) - g; } if (n.lengthSq() < 1e-6) continue; n.normalize(); if (g < s.radius) q.p.addScaledVector(n, Math.min(s.radius - g, 260 * dt)); const into = q.v.dot(n); q.v.addScaledVector(n, Math.max(0, 60 - into) * Math.min(1, dt * 5)); }
  }

  // ------------------------------------------------------------ weather

  /** Now and then a great many rocks all have the same idea. */
  private weather(dt: number) {
    const S = this.storm, c = this.c; if (S.t < 0) { if (this.gang.length || this.wake > 0 || this.run.busy || this.f.dark > 0 || !c.hasHere('ore')) return; if ((S.next -= dt) > 0) return; const o = this.l.copy(this.p).applyQuaternion(this.f.own); if (river(o.x / 1e3, o.y / 1e3, o.z / 1e3) < 0.3) { S.next = 15; return; } S.t = 0; S.owed = 0; S.dir.set(0, 0, 1).applyQuaternion(c.flight.quat).add(V().randomDirection().multiplyScalar(0.7)).normalize(); c.say('Rock storm coming', 'Weave through it: every close shave counts double'); this.sound.storm(1); c.shake(0.3); return; }
    const was = S.t; S.t += dt; if (Math.floor(S.t / 2.2) !== Math.floor(was / 2.2)) this.sound.storm(0.6 + 0.4 * Math.sin((S.t / 28) * Math.PI)); if (S.t > 30 || this.run.busy) { S.t = -1; S.next = rnd(150, 260); if (!this.run.busy) c.say('The rock storm has passed', ''); return; }
    if (S.t < 23) for (S.owed += dt * 11 * smoothstep(0, 6, S.t); S.owed > 1; S.owed--) { const v = rnd(300, 470), a = V().randomDirection(); a.addScaledVector(S.dir, -a.dot(S.dir)).normalize().multiplyScalar(720 * Math.sqrt(Math.random())); const p = this.p.clone().addScaledVector(c.flight.vel, 2.4).addScaledVector(S.dir, -2300).add(a), r = 3 + 30 * Math.random() ** 2.6; this.f.throw(p.x, p.y, p.z, S.dir.x * v + a.x * 0.02, S.dir.y * v + a.y * 0.02, S.dir.z * v + a.z * 0.02, r, 13, { solid: true, storm: true, rich: Math.random() < 0.08 ? 1 : 0 }); }
  }

  // ------------------------------------------------------------ what the player is told

  /** In under the lee of the mountain somebody lives on, with the sun on it and the rest of the river behind. */
  debut() {
    const f = this.f, q = f.big[0]!, p = V(q.x, q.y, q.z), s = this.c.world.nearest.sunDir, x = V(0, 1, 0).applyQuaternion(f.out).cross(s).normalize(), at = V(), best = V(); let top = -1e9;
    for (let i = 0; i < 24; i++) { const k = (i % 12) * 0.5236, d = at.copy(s).multiplyScalar(0.34).addScaledVector(x, Math.cos(k)).addScaledVector(V().crossVectors(s, x), Math.sin(k) * 0.55).normalize().multiplyScalar(q.r * (i < 12 ? 3.1 : 3.9)).add(p), g = Math.min(f.gap(d.x, d.y, d.z), 500), far = V().copy(p).sub(d).normalize().multiplyScalar(14e3).add(p).applyQuaternion(f.own), v = g / 250 + 3 * river(far.x / 1e3, far.y / 1e3, far.z / 1e3) - (i < 12 ? 0 : 0.2); if (g > 120 && v > top) { top = v; best.copy(d); } }
    if (top < -1e8) return null; const fwd = V().copy(p).sub(best).normalize(); return { pos: best.add(this.c.at), look: p.addScaledVector(V().crossVectors(fwd, V(0, 1, 0)).normalize(), q.r * 1.0).add(this.c.at), speed: 90 };
  }
  /** Nobody is lost for long in a river with somebody living on it. */
  spare(): boolean {
    const c = this.c; if (!this.f.whole) return false; if (this.run.where.deep) return this.run.spare(); const at = this.debut(); if (!at || c.far > 60e3) return false; const F = c.deals.fitout; F.hull = Math.max(F.hull, 0.6); c.combat.shield = c.deals.stats.shield;
    this.chain = 0; c.put(at.pos, at.look, 60, true); c.say(`${this.who} towed you out`, 'Your ship is patched up. Mind the rocks.'); return true;
  }
  get calm() { return true; }
  held() { return this.run.where.deep ? 'You cannot pulse inside the rock. Fly out first' : null; }
  foes() { return this.run.foes ?? this.none; }
  struck(id: string, damage: number, at: V3, shot: Shot, mine: boolean) { void shot; void mine; this.run.struck(id, damage, at); }
  get sub() { return this.chain > 1 ? `${this.chain} close shaves in a row` : ''; }
  private get home() { return this.shacks?.all[0] ?? null; }
  act() { const h = this.home, c = this.c; if (!h || !c.flying || this.run.where.deep || h.at.distanceToSquared(this.p) > 1500 ** 2) return null; return this.chat; }
  private chat = { label: 'Talk to the prospector', do: () => this.talk() };
  private talk() {
    const c = this.c, over = c.hasHere('burst'), T = c.talk, bye = { label: 'Out', pick: () => T.close() }, open = (line: string, options: { label: string; note?: string; pick(): void }[]) => T.open({ name: this.who, title: 'prospector', css: '#e8b878', radio: true, line, options }), go = { label: 'Show me where it is', note: 'Marks the way in', pick: () => { c.doneHere('told'); T.close(); this.sound.go(); } };
    if (over) return open(AFTER[Math.floor(c.time / 9) % AFTER.length]!, [{ label: 'What is the record?', pick: () => { const b = c.best(this.lap); open(b ? `Yours. ${clock(b)}. I wrote it on the wall.` : 'Nobody has a time yet. In at the front, out at the back, as fast as you like.', [bye]); } }, bye]);
    open(c.has('over') ? 'There is a hollow one in this belt as well. They never learn, and nor do we.' : 'See the biggest rock out there? It is not a rock. It is a town, with Mister Softly in it. He takes a tenth of what we dig and all of what we do not hide.', [go, { label: 'How do I get in?', pick: () => open('There is a tunnel. It winds, there are guns on the walls, and things that shut. Go fast and stay in the middle, except where the middle is the problem.', [{ label: 'And then?', pick: () => open('In the middle there is a furnace hung on five clamps. Shoot the clamps. Then the furnace. Then leave by the back, quicker than you came.', [go, bye]) }, bye]) }, { label: 'And the people in it?', pick: () => open('Softly is a thief, but he is a careful one. He has boats for everybody and a bell. He will ring it.', [go, bye]) }, bye]);
  }
  /** What a best time here is kept under. */ get lap() { return `run-${(hash32(this.c.spot.seed) % 1679616).toString(36)}`; }
  private aim = { title: '', step: '' };
  goal() {
    const c = this.c, A = this.aim, r = this.run.goal(A); if (r) return r; const set = (t: string, s: string) => { A.title = t; A.step = s; return A; };
    if (this.gang.length || this.wake > 0 && this.wake < 0.2) return set('Claim jumpers', 'Fight them off, or lose them among the rocks'); if (this.storm.t >= 0) return set('Rock storm', 'Weave through it. Close shaves count double'); if (c.hasHere('burst')) return null;
    if (!this.told) { if (!c.hasHere('ore')) return set('The Shoals', 'Shoot a glowing rock until it bursts, and pick up the ore'); if (this.cans.cans.length && !c.hasHere('claim')) return set('Ore', 'Fly near the canisters to pick them up'); return set('The Shoals', `Fly to ${this.who}’s shack and talk to them`); }
    return set('The hollow one', 'Fly in at the lit mouth of the great rock');
  }
  private marks: { key: string; pos: V3; label: string; sub?: string; css?: string; edge?: boolean }[] = []; private mk = { lode: { key: 'belt:lode', pos: V(), label: 'Ore', css: '#ffb45e', edge: true }, home: { key: 'belt:home', pos: V(), label: '', css: '#ffd9a0', edge: true }, mouth: { key: 'belt:mouth', pos: V(), label: 'The way in', sub: undefined as string | undefined, css: '#ffb45e', edge: true }, storm: { key: 'belt:storm', pos: V(), label: 'Storm', css: '#ff7a5a', edge: true } };
  sights() {
    const M = this.marks, c = this.c, K = this.mk; M.length = 0; if (!c.within) return M; if (this.run.sights(M)) return M; const near = this.gang.length > 0; for (const q of this.cans.cans) if (!q.caught && M.length < 5) M.push({ key: `belt:${q.id}`, pos: q.pos, label: M.length < 2 ? q.label : '', css: q.css, edge: M.length < 1 && !near });
    if (this.storm.t >= 0 && this.storm.t < 24) { K.storm.pos.copy(c.here).addScaledVector(this.storm.dir, -2600); M.push(K.storm); }
    if (near) return M; const H = this.hollow, h = this.home; if (h && (h.at.distanceToSquared(this.p) < 9e3 ** 2 || (!this.told && c.hasHere('ore')))) { K.home.pos.copy(h.at).addScaledVector(h.up, 60).add(c.at); K.home.label = `${this.who}’s shack`; K.home.edge = !this.told; M.push(K.home); }
    if (this.lode && (!c.hasHere('ore') || this.lode && this.p.distanceToSquared(this.l.set(this.lode.x, this.lode.y, this.lode.z)) < 6e3 ** 2)) { K.lode.pos.set(this.lode.x, this.lode.y, this.lode.z).add(c.at); K.lode.edge = !c.hasHere('ore'); M.push(K.lode); }
    if (H?.dug && (this.told || H.at.distanceToSquared(this.p) < 13e3 ** 2)) { K.mouth.pos.copy(H.mouth).add(H.at).add(c.at); const b = c.best(this.lap); K.mouth.label = c.hasHere('burst') ? 'The run' : 'The way in'; K.mouth.sub = b ? `Best ${clock(b)}` : undefined; K.mouth.edge = !c.hasHere('burst'); M.push(K.mouth); } return M;
  }
  dispose() { if (LIVE.belt === this) LIVE.belt = null; for (const s of this.gang) this.c.traffic?.remove(s.id); this.run.dispose(); this.cans.dispose(); this.shacks?.dispose(); this.hulks?.dispose(); this.hollow?.dispose(); this.f.dispose(); this.sound.dispose(); }
}
export default ((c) => new Shoals(c)) satisfies WonderMaker;
