import * as THREE from 'three';
import { clamp } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { Puff } from '../../render/crashfx';
import { PIRATES, buildHull, colours } from '../../render/hulls';
import type { PlanetBody } from '../../render/planet';
import { K, Kit, type Glints } from '../../render/stationkit';
import { Torn, heap, carve, drawDebris, inside, shapeOf, type Fate } from '../../render/wreckkit';
import { FACTIONS, holdAt } from '../../universe/civ';
import { properName } from '../../universe/names';
import type { Site } from '../../universe/sites';
import { inTo } from '../../universe/solids';
import { half, outP, planWreck, type Shape, type WreckPlan } from '../../universe/wreckplan';
import type { Act, Ctx, Sight } from '../field';
import type { Guard } from '../firefight';
import { Skirmish } from '../skirmish';
import { spansOf } from '../spans';
import { passage } from './favours';
import { OpenPlace, V, type Soul } from './open';
import { Swarm } from './swarm';

/** Seconds between pulling the coil and wishing one had not. */
export const FUSE = 26;

/** A ship that is not going anywhere. */
export class WreckPlace extends OpenPlace {
  readonly plan: WreckPlan;
  readonly side: number;
  readonly ship: string;
  private fight: Skirmish | null = null;
  private swarm: Swarm | null = null;
  private torn = new Torn();
  private door: THREE.Mesh | null = null;
  private fuse = -1;
  private beep = 0;
  private deal = false;
  private hurtOne: Soul | null = null;
  private name = '';

  constructor(site: Site, body: PlanetBody, c: Ctx) {
    const r = new Rng(hash32(site.seed, 0x3ec7)), hold = holdAt(c.world.sys.star.pos), side = r.chance(0.55) && hold.faction ? hold.faction.id : r.pick([0, 1, 2, 3, 4, PIRATES] as const) as number, cls = side === 2 || side === PIRATES || r.chance(0.4) ? 'gunship' : 'courier', L = colours(side);
    super(site, body, c, L, { paint: [L.alt, L.main, [0.24, 0.2, 0.14]], trim: L.trim, light: [1, 0.72, 0.42] });
    this.side = side; this.ship = site.name.replace(/^Wreck of the /, '');
    const hull = buildHull(cls, side, site.seed % 4), shape = shapeOf(hull.geo), P = (this.plan = planWreck({ seed: site.seed, tier: site.tier, air: !!body.def.atmosphere, radius: site.radius }, shape, this.ground)), f: Fate = { plan: P, shape, seed: site.seed };
    this.S.boxes = P.solids.boxes; this.S.slabs = P.solids.slabs; this.S.lids = P.solids.lids; this.S.reach = P.solids.reach;
    // Time does the rest: whatever falls out of this sky has been falling on it.
    if (P.age === 'old') { this.cover.k = Math.min(0.85, this.cover.k + (body.def.type === 'ice' ? 0.3 : 0.22)); const g = body.def.palette.grass; if (body.def.ocean && body.def.type !== 'ice') this.cover.rgb = [g[0] * 0.8, g[1] * 0.85, g[2] * 0.7]; }
    if (P.age === 'burning') this.cover.k *= 0.3;
    this.recover();
    const at = (z: number, x = 0) => { const [X, , Z] = outP(z < P.cut ? P.front : P.rear, x, 0, z); return { x: X, z: Z }; };
    this.clear([...[P.nose - 2, (P.nose + P.cut) / 2, P.cut - 1, P.cut + 1, (P.cut + P.end) / 2, P.end + 1].map((z) => ({ ...at(z), r: 10 })), ...P.furrow.slice(0, 9).map((q) => ({ x: q.x, z: q.z, r: q.w * 1.3 }))]);
    const k = new Kit();
    this.drawAll(k, P.props, true);
    let hull0 = 0; this.later(() => { hull0 = k.ni; });
    for (const p of [P.front, P.rear]) {
      const g = carve(k, this.torn, hull.geo, f, p), more = () => { if (!g.next().done) this.soon(more); };
      this.later(more);
      this.later(() => inside(k, this.torn, f, p, this.look, this.lamps, this.sparks, this.ground));
    }
    // The boxes are for the rooms. All the rest of it is as solid as it looks: engines, wings, tail.
    this.later(() => { const g = spansOf(k.pos, k.idx, hull0, k.ni, [-26, -4, -34], [26, 16, 40], 0.3, (x, y, z) => this.outer(shape, x, y, z)), more = () => { const r = g.next(); if (!r.done) this.soon(more); else { this.bulk = r.value; if (this.has('blown')) this.blown(); } }; more(); });
    this.later(() => { for (const q of P.debris) drawDebris(k, q, this.ground(q.x, q.z), L.main, this.look); });
    if (P.live && !this.has('coil')) this.later(() => { const q = P.spot.coil, m = new Kit(); m.mat([0.5, 0.33, 0.12], K.metal, 1); for (let i = 0; i < 3; i++) m.at(0, 0.98 + i * 0.17, 0, () => m.lathe([[0.42, -0.05], [0.5, 0], [0.42, 0.05], [0.36, 0], [0.42, -0.05]], 20)); m.glow([0.3, 0.85, 1], 2).lathe([[0.37, 0.92], [0.37, 1.4]], 18); const o = this.mesh(m); o.position.set(q.x, q.y, q.z); this.ring = o; });
    if (!this.has('door')) this.later(() => { const q = P.spot.door, m = new Kit(); m.mat(this.look.trim, K.metal, 4).box(0, 0.02, 0, 1.2, 2.08, 0.12, 0.03); m.mat([0.09, 0.09, 0.1]).box(0.36, 0.95, 0.07, 0.08, 0.3, 0.06, 0.02); m.mat([0.5, 0.3, 0.03], K.hazard).box(0, 1.5, 0.065, 1.1, 0.2, 0.01); const o = this.mesh(m); o.position.set(q.x, q.y, q.z); o.rotation.set(P.rear.pitch, q.r, P.rear.roll + 0.03, 'YXZ'); this.door = o; });
    else this.S.drop('door');
    this.finish(k);
    this.later(() => { const earth = body.earth; if (!earth) return; const g = heap(this.seat, body, P.furrow, P.age === 'burning' ? 1 : P.age === 'cold' ? 0.6 : 0.15), more = () => { const r = g.next(); if (!r.done) { this.soon(more); return; } const m = this.mesh(r.value, body.group, earth, false); m.position.copy(this.seat.origin); this.loose.push(m); }; more(); });
    this.blaze();
    if (this.has('blown')) this.blown();
    this.settlers(r);
  }
  private ring: THREE.Mesh | null = null;
  private loose: THREE.Object3D[] = [];

  private blaze() {
    const P = this.plan, r = new Rng(this.site.seed ^ 0xf12e), air = !!this.body.def.atmosphere;
    if (P.age === 'old') return;
    const spots = [[P.rear, P.wall + 1.5, 1.1], [P.rear, P.end + 1, -1.8], [P.front, P.nose - 0.5, 1.4], [P.rear, P.cut + 0.3, P.holeSide * -2.2]] as const;
    for (const [i, [p, z, x]] of spots.entries()) {
      const [X, y, Z] = outP(p, x + r.range(-0.3, 0.3), 0, z), hot = P.age === 'burning' && air;
      if (hot) this.fires.push({ x: X, y: i === 1 || i === 2 ? y + 2.4 : y, z: Z, size: i === 1 ? 2 : i === 2 ? 1.2 : 0.8, smoke: i === 1 ? 3 : i === 2 ? 1.6 : 0.4, spit: 0.12 }); else if (i === 1 && air) this.fires.push({ x: X, y: y + 2.4, z: Z, size: 0, smoke: 0.9, spit: 0.02 });
      if (hot && i < 3) this.lamps.push({ x: X, y: y + (i ? 3 : 1), z: Z, c: [1, 0.45, 0.14], p: i === 1 ? 13 : 7, r: i === 1 ? 17 : 9, far: true });
    }
    this.heat.value = P.age === 'burning' ? 1 : 0.05;
  }
  /** Colour under the paint, for the parts nobody has set light to. */
  private get law() { return this.side === PIRATES ? null : FACTIONS[this.side]!; }

  // ---- Whoever is here

  private settlers(r: Rng) {
    const P = this.plan, c = this.c, site = this.site; this.name = properName(r);
    if (P.who === 'scavengers' && !this.has('clear') && !this.has('left')) {
      this.deal = this.has('deal');
      const list = P.stands.map((s, i) => ({ s, i })).filter(({ i }) => !this.has(`g${i}`));
      if (list.length) this.fight = new Skirmish(c, {
        seat: this.seat, seed: hash32(site.seed, 0x5ca), faction: PIRATES, difficulty: 0.55 + site.tier * 0.2, truce: !this.has('sour'),
        guards: list.map(({ s, i }) => ({ pos: V(s.x, this.ground(s.x, s.z), s.z), face: V(Math.sin(s.a), 0, Math.cos(s.a)), room: 0, rank: i ? 'hand' : 'guard', beat: i > 1 ? 9 : undefined })),
        cover: P.cover.map((q) => ({ pos: V(q.x, this.ground(q.x, q.z), q.z), low: q.low, away: V(-q.ax, 0, -q.az) })), nodes: P.nodes.map((n) => ({ pos: V(n.x, this.ground(n.x, n.z), n.z), to: n.to })),
        onAlarm: () => this.done('sour'), onDown: (g: Guard) => this.done(`g${list[g.id]?.i ?? 90}`), onClear: () => { this.done('clear'); c.say('The wreck is clear', 'You can search it safely now.'); },
        search: { label: 'Go through their pockets', done: (g) => this.has(`s${list[g.id]?.i}`), do: (g) => { this.done(`s${list[g.id]?.i}`); c.loot(site, 'body', 60 + g.id, 'Pockets'); } },
      });
    } else if (P.who === 'mites' && !this.has('clear')) {
      const n = 3 + site.tier * 2, spots = [...P.spot.cargo, P.spot.lockers[2] ?? P.spot.door, P.spot.people[1]!], at = Array.from({ length: n }, (_, i) => { const q = spots[i % spots.length]!, a = r.range(0, 6.28), l = i < spots.length ? 1.1 : r.range(7, 12), x = q.x + Math.sin(a) * l, z = q.z + Math.cos(a) * l, y = this.ground(x, z); return V(x, Math.max(y, this.S.floor(x, y + 1.2, z)), z); });
      this.swarm = new Swarm(c, { sort: 'mite', at, seat: this.seat, solids: this.S, ground: this.ground, seed: site.seed, tint: [0.2, 0.13, 0.09], eye: [1, 0.55, 0.1], parent: this.group, mat: this.many(), fx: () => this.puffs, wary: 9, onWake: () => c.say('Metal eaters are awake', 'Shoot them or get away.', true), onClear: () => { this.done('clear'); c.say('All the metal eaters are dead', ''); c.audio.confirm(); } });
      this.hits = this.swarm.quarry; this.bin.push(this.swarm);
    } else if (P.who === 'survivors' && !this.has('gone')) {
      const n = r.chance(0.5) ? 2 : 1;
      const fire = P.props.find((p) => p.k === 'fire' || p.k === 'heater');
      if (fire?.k === 'fire') this.fires.push({ x: fire.x, y: this.ground(fire.x, fire.z) + 0.1, z: fire.z, size: 0.9, smoke: 0.3 });
      for (let i = 0; i < n; i++) {
        const q = fire ? { x: fire.x + (i ? -1.4 : 1.4), z: fire.z + (i ? 1.3 : 1.2) } : { x: P.spot.people[i]!.x, z: P.spot.people[i]!.z }, y = Math.max(this.ground(q.x, q.z), this.S.floor(q.x, this.ground(q.x, q.z) + 1.2, q.z));
        const s = this.add({ pos: V(q.x, y, q.z), seed: hash32(site.seed, i, 0x50), pose: i ? 'stand' : 'sit', face: V(i ? 1 : -1, 0, -0.6).normalize(), cloth: i ? [0.12, 0.16, 0.22] : [0.32, 0.2, 0.08] });
        s.onHurt = () => { this.c.deals.regard(this.side < FACTIONS.length ? this.side : 0, -6); if (s.hp <= 0) c.say('The survivor is dead', '', true); };
        if (!i) this.hurtOne = s;
      }
    }
  }
  private scav(line?: string) {
    const c = this.c, D = c.deals, lead = this.fight?.fight?.guards.find((g) => g.state === 'calm'), n = this.fight?.fight?.standing ?? 0, r = new Rng(this.site.seed ^ 0x77), who = { name: this.name, title: 'Found it first', at: this.where(lead) }, ok = (l: string) => { this.deal = true; this.done('deal'); this.say(who, l, [], 'Good luck'); };
    this.say(who, line ?? r.pick(['Hold it there. We were here first. That is how it works: here, first, us.', 'If this is your ship, you have our sympathy. If it is not, get in the queue.', 'Easy. Nobody has shot anybody today and it has been lovely.']), this.deal ? [{ label: 'Find anything good?', pick: () => this.scav(r.pick(['A boot. The other boot. We are hopeful about the hat.', 'Somebody’s wedding plates. All whole. The ship broke in two and not one plate.', 'The reactor is still warm. We are leaving that for you. We insist.'])) }] : [
      { label: 'Plenty here for everybody. Shall we share?', note: 'They keep the freight. You take what is bolted down', pick: () => { this.done('split'); ok('Now that is a sensible person. You do the engine room, we do the boxes. Shout if it ticks.'); } },
      { label: 'Take this and find another wreck', note: `${90 * n} credits`, off: D.p.credits < 90 * n ? 'You cannot afford it' : undefined, pick: () => { D.earn(-90 * n); this.done('left'); c.audio.confirm(); this.say(who, 'For doing nothing? People pay for that? Lads, get your things. We are going to go and not be here.', [], 'Goodbye'); this.leaving = 3; } },
      { label: 'I have a bigger gun than you', off: c.armed.kit.owned.length < 2 ? 'You need at least two guns for this' : undefined, note: 'They may agree', pick: () => { if (r.chance(0.42 + 0.06 * c.armed.kit.owned.length)) { this.done('left'); this.say(who, 'So you have. So you have. Right. We have just remembered somewhere we need to be.', [], 'Goodbye'); this.leaving = 3; } else { c.talk.close(); c.shout(this.name, 'And only two hands to hold it with. Lads?'); this.fight?.sour(); } } },
    ], this.deal ? 'As you were' : 'I will just look round');
  }
  private leaving = 0;
  private where(g?: Guard | null) { const A = this.fight?.fight?.arena as { outTo?(p: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 } | undefined; return g && A?.outTo ? this.seat.local(A.outTo(g.pos, V()), V()) : null; }
  private survivor(line?: string) {
    const c = this.c, s = this.hurtOne!, r = new Rng(s.seed), who = { name: this.name, title: `Was aboard the ${this.ship}`, at: s.pos, css: this.law?.css }, two = this.souls.filter((q) => !q.gone && q.hp > 0).length > 1, pay = 120 + 90 * this.site.tier, mended = this.has('mended');
    const intro = mended ? 'Better. Much better. I may even stand up later.' : r.pick(['You are real, are you? The last three were not.', 'Oh thank goodness. Do you have any idea how to get blood out of a chart?', 'We came down about a day ago. I say down. There was some sideways as well.']);
    this.say(who, line ?? intro, [
      ...(mended ? [] : [{ label: 'Hold still. This goes over the hole', note: c.pack.count('patch') ? 'Uses a repair patch' : undefined, off: c.pack.count('patch') ? undefined : 'You have no repair patch', pick: () => { if (!c.pack.take('patch')) return; this.done('mended'); c.audio.confirm(); if (this.side < 5) c.deals.regard(this.side, 4); s.pose = 'stand'; this.survivor('Is that not for androids? It is lovely. It tickles. Thank you.'); } }]),
      { label: `What happened to the ${this.ship}?`, pick: () => { this.done('asked'); this.survivor(r.pick(['We hit something. Or something hit us. There was a discussion about it, and then there was the ground.', 'The captain said she could take the heat. The captain was talking about herself, as it turned out. The ship could not.', 'Pirates. Then a wing. Then, for quite a long time, no wing.'])); } },
      { label: 'Come on. I will take you to a port', note: `${two ? 'Both of them. ' : ''}They will pay when you arrive`, off: passage.can(c) ? undefined : 'There is no port close enough to take them to', pick: () => { const to = passage.take(c, two ? `${this.name} and a friend` : this.name, this.site.seed, two ? 1.8 : 1.2); if (!to) return; this.done('gone'); for (const q of this.souls) q.gone = true; if (this.side < 5) c.deals.regard(this.side, 5); this.say({ ...who, at: null }, `${to}? They have baths at ${to}. Lead on. If there is a window seat I do not want it.`, [], 'This way'); } },
      ...(mended && !this.has('paid') ? [{ label: 'Can you manage from here?', note: 'They have called for help', pick: () => { this.done('paid'); c.deals.earn(pay); c.audio.confirm(); this.survivor(`There is a boat coming for us at first light, whenever that is here. Take this. ${pay} credits. It was for emergencies.`); } }] : []),
    ]);
  }

  // ---- The reactor

  private pull() {
    this.done('coil'); this.ring?.removeFromParent(); this.ring = null;
    this.c.pack.add('coil', 1 + this.site.tier); this.c.pack.add('powercell', 1);
    this.c.say(`Drive coil x${1 + this.site.tier}, power cell`, '');
    if (this.plan.live) { this.fuse = FUSE; this.c.announce('Reactor about to explode', 'Get 40 metres away and behind cover', 4); this.c.audio.alarm(); }
  }
  private bang() {
    const c = this.c, q = this.plan.spot.coil, d = this.me.distanceTo(V(q.x, q.y, q.z)), P = this.puffs;
    this.fuse = -1; this.done('blown'); c.audio.boom(40, clamp(1.25 - d / 160, 0.3, 1));
    c.shake(clamp(2 - d / 45, 0.2, 1.5));
    if (c.feet && d < 36) { const k = 1 - d / 36, away = V(this.me.x - q.x, 3, this.me.z - q.z).normalize(); if (d < 9) c.fall(); else { c.hurt(75 * k); c.shove(this.seat.dirGlobal(away, V()).multiplyScalar(5 + 15 * k), 1); } } else if (c.feet && d < 90) c.say('The reactor exploded', 'You were far enough away.');
    for (let i = 0; i < 70 && P; i++) { const a = Math.random() * 6.28, up = Math.random(), v = 4 + Math.random() * 9; P.put(i % 3 ? Puff.Fire : Puff.Smoke, q.x + Math.sin(a), q.y + 1 + up * 2, q.z + Math.cos(a), Math.sin(a) * v, up * 11, Math.cos(a) * v, 2.6 + Math.random() * 2.4, 1.6); if (i < 60) P.put(Puff.Spark, q.x, q.y + 1.5, q.z, Math.sin(a) * v * 2.4, 5 + up * 15, Math.cos(a) * v * 2.4, 2, 2.4); }
    if (P) for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.28; P.put(Puff.Dust, q.x + Math.sin(a) * 4, this.ground(q.x, q.z) + 0.6, q.z + Math.cos(a) * 4, Math.sin(a) * 17, 1.4, Math.cos(a) * 17, 3.6, 1.5); }
    this.blown(); this.fight?.alarm();
    for (const s of this.souls) if (!s.gone && s.pos.distanceTo(V(q.x, q.y, q.z)) < 11) s.pose = 'kneel';
  }
  /** Whether a bit of hull is no part of the walls and roof of the rooms, and of the ways in. Patch metres. */
  private outer(shape: Shape, x: number, y: number, z: number) {
    const P = this.plan; for (const p of [P.front, P.rear]) {
      const [u, v] = inTo(p, x, z), w = v + p.zm, h = y - p.y - p.sx * u - p.sz * v; if (w < p.z0 - 0.3 || w > p.z1 + 0.3) continue;
      const s = u > 0 ? 1 : -1; if (h > 2 || Math.abs(u) > half(shape, w, P.deck + 0.6, s) + 0.12 + (p === P.rear && s === P.holeSide && Math.abs(w - P.hole) < 1.7 ? 1 : 0)) continue;
      return false;
    }
    return true;
  }
  /** What is left of the back of it afterwards. */
  private blown() {
    const q = this.plan.spot.coil, R = 3.6; this.bulk?.hollow(q.x, q.y + 1.4, q.z, R);
    this.rip.value.set(q.x, q.y + 1.4, q.z, R); this.heat.value = 1;
    this.S.boxes = this.S.boxes.filter((b) => Math.hypot(b.x - q.x, b.z - q.z) > R + 0.4); this.S.lids = this.S.lids.filter((b) => Math.hypot(b.x - q.x, b.z - q.z) > R); this.S.slabs = this.S.slabs.filter((b) => Math.hypot(b.x - q.x, b.z - q.z) > R - 1);
    this.S.drop('door'); if (this.door) this.door.visible = false; if (this.ring) this.ring.visible = false;
    if (this.body.def.atmosphere) { this.fires.push({ x: q.x, y: this.ground(q.x, q.z) + 0.1, z: q.z, size: 2.2, smoke: 3, spit: 0.2 }, { x: q.x + 2, y: this.ground(q.x + 2, q.z - 1.5) + 0.1, z: q.z - 1.5, size: 1, smoke: 0.6 }); this.lamps.push({ x: q.x, y: q.y + 2, z: q.z, c: [1, 0.45, 0.14], p: 13, r: 18, far: true }); this.lights(); }
  }

  tick(dt: number) {
    const c = this.c, P = this.plan;
    this.fight?.update(); if (this.far < 200) this.swarm?.update(dt, c.feet && !c.room ? this.me : V(0, -500, 0));
    if (this.far < 34 && c.feet) c.found(this.site, `${this.law?.name ?? 'Nobody’s'}, ${P.age === 'burning' ? 'still burning' : P.age === 'cold' ? 'gone cold' : 'long forgotten'}`);
    if (this.talking && c.talk.isOpen && c.feet && Math.hypot(this.me.x - this.talking.x, this.me.z - this.talking.z) > 9) { c.talk.close(); this.talking = null; }
    // They say something before they do something.
    if (this.fight?.fight && !this.fight.alarmed && !this.fight.won && !this.deal && !this.has('met') && c.free && this.far < 25) { this.done('met'); this.scav(); }
    if (this.leaving > 0 && !c.talk.isOpen && (this.leaving -= dt) <= 0) { this.fight?.dispose(); this.fight = null; }
    if (this.fuse > 0) {
      this.fuse -= dt; this.beep -= dt;
      const k = 1 - this.fuse / FUSE;
      if (this.beep < 0) { this.beep = 1.1 - 0.95 * k; c.audio.close(k); }
      this.heat.value = Math.max(this.heat.value, k); if (Math.random() < dt * (1 + 9 * k)) { const q = P.spot.coil; this.puffs?.burst(Puff.Spark, 6, q.x, q.y + 1.2, q.z, 0, 3, 0, 5); }
      if (this.fuse <= 0) this.bang();
    }
    if (P.live && this.far < 40 && Math.random() < dt * 0.35) { const s = this.sparks.find((q) => q.k > 0 && q.k < 1); if (s) { this.puffs?.burst(Puff.Spark, 9, s.x, s.y, s.z, 0, -0.5, 0, 1.8); } }
  }
  protected override tear(t: Float32Array) { t.set(this.torn.a.subarray(0, Math.min(t.length, this.torn.a.length)).map((v, i) => (i % 4 === 3 && v === 0 ? t[i]! : v))); }
  protected override twinkle(g: Glints, k: number) {
    const P = this.plan, blue = (q: { x: number; y: number; z: number }, h: number) => g.add(q.x, q.y + h, q.z, 0.3, 0.25 * k, 0.9 * k, 1.1 * k, 1.2);
    P.spot.cargo.forEach((q, i) => { if (!this.has(`c${i}`)) blue(q, 0.75); }); P.spot.lockers.forEach((q, i) => { if (!this.has(`l${i}`)) blue(q, 2); });
    this.swarm?.glow(g, k);
    if (this.fuse > 0) { const q = P.spot.coil, s = 2 + 6 * (1 - this.fuse / FUSE); g.add(q.x, q.y + 1.2, q.z, s, 0.6 * k * s, 1.6 * k * s, 2.4 * k * s, 1.5); }
  }

  acts(feet: THREE.Vector3): Act[] {
    if (this.far > 60) return [];
    const P = this.plan, G = P.spot, out: Act[] = this.fight?.acts(feet) ?? [], hot = !!this.fight && this.fight.alarmed && !this.fight.won, busy = !!this.fight && !this.fight.won && !this.fight.alarmed;
    const their = busy && (!this.deal || this.has('split')), blown = this.has('blown');
    G.cargo.forEach((q, i) => { if (!this.has(`c${i}`)) out.push(this.act(`c${i}`, q.x, q.y, q.z, 1.9, their ? 'Take their share' : 'Break open the crate', () => { this.done(`c${i}`); this.c.loot(this.site, i ? 'crate' : 'wreck', i, 'Freight'); if (their) { this.c.shout(this.name, 'And there it is. Every time.'); this.fight!.sour(); } }, { hold: 0.7 })); });
    G.lockers.forEach((q, i) => { if (!this.has(`l${i}`) && !(blown && i === 2)) out.push(this.act(`l${i}`, q.x, q.y, q.z, 1.7, 'Search the locker', () => { this.done(`l${i}`); this.c.loot(this.site, i ? 'locker' : 'wreck', 10 + i, 'Locker'); }, { hold: 0.5 })); });
    if (!this.has('box')) out.push(this.act('box', G.box.x, G.box.y, G.box.z, 1.9, 'Pull the flight recorder', () => { this.done('box'); this.c.pack.add('log', 1); this.story('wreck'); }, { hold: 1.2 }));
    if (!this.has('door') && !blown) out.push(this.act('door', G.door.x, G.door.y, G.door.z, 1.8, 'Cut through the door', () => { this.done('door'); this.S.drop('door'); this.c.audio.crash(9, 0.9); if (this.door) this.falling = 0.001; }, { hold: 5, off: hot ? 'You cannot do this while they are shooting' : null }));
    else if (!this.has('coil') && !blown) {
      if (P.live && !this.has('look')) out.push(this.act('look', G.coil.x, G.coil.y, G.coil.z, 1.9, 'Look at the reactor', () => { this.done('look'); this.c.say('The reactor is still running', `If you pull the coil it explodes in about ${FUSE - 1} seconds.`, true); this.c.audio.scan(); }));
      else out.push(this.act('coil', G.coil.x, G.coil.y, G.coil.z, 1.9, P.live ? 'Pull the drive coil, then run' : 'Pull the drive coil', () => this.pull(), { hold: 3 }));
    }
    if (busy && !this.c.talk.isOpen) { const g = this.fight!.fight?.guards.find((x) => x.state === 'calm'), q = this.where(g); if (q) out.push(this.act('scav', q.x, q.y, q.z, 3, `Talk to ${this.name}`, () => this.scav())); }
    if (this.hurtOne && !this.hurtOne.gone && this.hurtOne.hp > 0) { const q = this.hurtOne.pos; out.push(this.act('surv', q.x, q.y, q.z, 2.6, `Talk to ${this.name}`, () => this.survivor())); }
    return out;
  }
  private falling = 0;
  override update(dt: number, c: Ctx) {
    if (this.falling > 0 && this.door) { this.falling += dt * (1 + this.falling * 4); const a = Math.min(Math.PI / 2 - 0.03, this.falling); this.door.rotation.set(this.plan.rear.pitch + a, this.plan.spot.door.r, this.plan.rear.roll, 'YXZ'); if (a >= Math.PI / 2 - 0.04) { this.falling = 0; c.audio.thump(0.9, 7); this.puffs?.burst(Puff.Dust, 8, this.door.position.x, this.door.position.y + 0.1, this.door.position.z, 0, 0.6, 0, 2); } }
    super.update(dt, c);
  }
  sights(): Sight[] {
    if (this.fuse <= 0) return [];
    const q = this.plan.spot.coil;
    return [{ key: `${this.site.id}/fuse`, pos: this.seat.global(q.x, q.y + 3, q.z, V()), label: `Reactor: ${Math.ceil(this.fuse)}`, sub: `${Math.round(this.me.distanceTo(V(q.x, q.y, q.z)))} m`, edge: true }];
  }
  scan() { return this.far < 90 ? `The ${this.ship}, ${this.law?.name ?? 'no flag'}. ${this.plan.live && !this.has('coil') ? 'The reactor is still running' : 'No power'}${this.swarm?.left ? '. Something is moving inside' : ''}` : null; }
  override dispose() { this.fight?.dispose(); for (const m of this.loose) m.removeFromParent(); super.dispose(); }
}
