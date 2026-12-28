import * as THREE from 'three';
import type { PlanetBody } from '../render/planet';
import { Settlement } from '../render/settlement';
import type { World } from '../render/world';
import { BUILD, CLAIM, MOST, PALETTE, REACH, advance, afterRaid, found, heldAlone, jobOf, needs, note, raidReady, raidSize, repairCost, speak, tierName, unfit, who, type Built, type Colony, type Happening } from '../universe/colony';
import { SHAPE, into } from '../universe/colonyplan';
import { encodeAddress } from '../universe/galaxy';
import type { CitySite } from '../universe/terrain';
import type { Port } from '../universe/trade';
import { GOOD } from '../universe/trade';
import { PIRATE_SIDE } from '../universe/trouble';
import { hash32 } from '../core/rng';
import type { Combat } from './combat';
import type { Dealings } from './dealings';
import { cr } from './dealings';
import type { Mark } from './flight';
import type { Locals } from './locals';
import type { Company } from './people';

const V = () => new THREE.Vector3();
/** Warning before raiders arrive, and how long they stay, seconds. */
const WARN = 240, STAY = 150;
export interface Strip { items: { name: string; cost: string; on: boolean; off: boolean }[]; title: string; note: string; why: string }
type Say = (title: string, sub?: string, bad?: boolean) => void;

/** The player's own places: claiming them, building on them, and what happens there with or without them. */
export class Homestead {
  /** The one on the world below, drawn and walkable. */
  here: Settlement | null = null;
  /** Choosing where something goes. */
  building: { n: number; turn: number; x: number; z: number; why: string | null; aim: Built | null } | null = null;
  /** Pressed once to claim: until when a second press counts. */
  private sure = -1;
  private raid: { c: Colony; until: number; ids: string[]; hit: number; wrecked: number; live: boolean; began: boolean; foes: number; on: string; was: THREE.Vector3; bend: THREE.Vector3 } | null = null;
  private warned = new Set<string>();
  private tick = 0;
  private shot = 0;
  private marks = new Map<string, Mark>();
  /** Whether something that was here first is in the way. Set by the game. */
  taken: (p: THREE.Vector3) => boolean = () => false;
  private asked = 0;
  private seen = { folk: -1, stamp: -1, up: '' };

  constructor(private world: World, private deals: Dealings, private locals: Locals, private combat: Combat, private say: Say, private on: { /** Puts the right people about. */ meet(): void; announce(title: string, sub: string, secs?: number): void; ship(): { pos: THREE.Vector3; parked: boolean; radius: number }; changed(): void; chime(): void }) {}

  get all(): Colony[] { return this.deals.p.colonies; }
  private get star() { return encodeAddress(this.world.sys.star); }
  upon(body: PlanetBody): Colony | null { return this.all.find((c) => c.star === this.star && c.planet === body.def.id) ?? null; }

  // ---- Coming and going

  /** Call after the world has loaded a system, and whenever a place is founded. */
  settle() {
    this.marks.clear();
    this.raid = null;
    for (const c of this.all) {
      if (c.star !== this.star) continue;
      const body = this.world.planets.find((p) => p.def.id === c.planet);
      if (!body) continue;
      const city: CitySite = { index: -1, seed: c.seed, name: c.name, faction: -1, radius: 120, dome: false, x: c.dir[0], y: c.dir[1], z: c.dir[2], h: c.h };
      this.marks.set(c.id, { key: `y${c.planet}`, name: c.name, kind: 'Your colony', pos: V(), radius: 0, body, city });
    }
    this.place();
  }
  private place() { for (const m of this.marks.values()) m.pos.set(m.city!.x, m.city!.y, m.city!.z).multiplyScalar(m.body.def.radius + m.city!.h + 12).applyQuaternion(m.body.quat).add(m.body.pos); }
  get sights(): Mark[] { return [...this.marks.values()]; }
  near(body: PlanetBody) {
    this.far();
    const c = this.upon(body);
    if (c) this.open(body, c);
  }
  private open(body: PlanetBody, c: Colony) {
    advance(c, this.deals.p.clock);
    this.here = new Settlement(this.world, body, c);
    this.here.busyPad = (q) => { const s = this.on.ship(); return this.here!.padGap(q, body.toLocal(s.pos, V())) < SHAPE.pad.hw + s.radius; };
  }
  far() {
    this.building = null;
    this.locals.home = null;
    this.here?.dispose();
    this.here = null;
    this.seen = { folk: -1, stamp: -1, up: '' };
  }
  /** The colony somebody at `p`, system space, is standing in or beside. */
  at(p: THREE.Vector3, slack = 60): Colony | null {
    const s = this.here;
    return s && s.body.toLocal(p, t1).distanceTo(s.origin) < Math.max(REACH, s.radius) + slack ? s.c : null;
  }

  // ---- Claiming

  /** Why this ground cannot be claimed, or null. */
  whyNot(body: PlanetBody, p: THREE.Vector3): string | null {
    const bad = unfit(body.def);
    if (bad) return bad;
    const have = this.upon(body);
    if (have) return `${have.name} is on this world already, and one is all the registry allows`;
    if (!body.terrain) return 'There is nothing here to put a flag in';
    const d = t1.copy(p).normalize(), h = body.heightAt(d);
    if (body.def.ocean && h < 3) return 'This is under water some of the time, and the rest of the time it is thinking about it';
    if (this.taken(p)) return 'Something was here first. The registry is firm about that';
    if (body.terrain.cityAt(d.x, d.y, d.z, 1.6)) return 'Somebody else’s city starts here';
    const R = body.def.radius, side = V().set(0, 1, 0); if (Math.abs(d.y) > 0.9) side.set(1, 0, 0);
    side.cross(d).normalize();
    const fwd = V().crossVectors(d, side), hs = [[5, 0], [-5, 0], [0, 5], [0, -5], [5, 5], [-5, -5]].map(([a, b]) => body.heightAt(t2.copy(d).multiplyScalar(R).addScaledVector(side, a!).addScaledVector(fwd, b!).normalize()));
    if (Math.max(...hs, h) - Math.min(...hs, h) > 2) return 'Too steep. Find somewhere flatter to start from';
    if (this.deals.p.credits < CLAIM) return `The registry wants ${cr(CLAIM)}`;
    return null;
  }
  /** Asked once, it says what it will do. Asked again soon after, it does it. */
  claim(body: PlanetBody, feet: THREE.Vector3, look: THREE.Vector3, now: number): boolean {
    // The charter house goes up a few steps in front, not on anybody's head.
    const p = V().copy(feet).addScaledVector(V().copy(look).addScaledVector(t2.copy(feet).normalize(), -look.dot(t2)).normalize(), 11), why = this.whyNot(body, p);
    if (why) { this.sure = -1; this.say('Not here', why, true); return false; }
    if (now > this.sure) { this.sure = now + 9; this.say(`Claim this land for ${cr(CLAIM)}?`, 'Press C again. A charter house will go up in front of you.'); return false; }
    this.sure = -1;
    const P = this.deals.p, d = p.clone().normalize(), up = d, x = V().set(0, 1, 0);
    if (Math.abs(up.y) > 0.9) x.set(1, 0, 0);
    x.addScaledVector(up, -x.dot(up)).normalize();
    // Its door looks back at whoever is paying.
    const back = V().copy(feet).sub(p).addScaledVector(up, -V().copy(feet).sub(p).dot(up)).normalize(), z = x.clone().cross(up), turn = Math.atan2(back.dot(x), back.dot(z));
    P.credits -= CLAIM;
    const c = found({ id: `${this.star}/y${body.def.id}`, star: this.star, system: this.world.sys.star.name, planet: body.def, lum: this.world.sys.star.lum, dir: d.toArray() as [number, number, number], h: body.heightAt(d), turn, clock: P.clock, seed: hash32(body.def.seed, Math.round(d.x * 1e6), Math.round(d.z * 1e6)) });
    P.colonies.push(c);
    this.settle();
    this.open(body, c);
    this.on.chime();
    this.on.announce(c.name, `${body.def.name} is on the register, and so are you.`, 7);
    this.on.changed();
    return true;
  }

  // ---- Building

  get choice() { return PALETTE[this.building?.n ?? 0]!; }
  start(n = 0) { if (this.here) this.building = { n, turn: 0, x: 0, z: 0, why: null, aim: null }; }
  stop() { this.building = null; this.here?.preview(null); }
  /** Moves along the list. */
  shift(by: number) { const b = this.building; if (b) b.n = (b.n + by + PALETTE.length) % PALETTE.length; }
  turn(by: number) { if (this.building) this.building.turn += by; }

  /** Follows the player's eye over the ground. `eye` and `dir` in system space. */
  look(eye: THREE.Vector3, dir: THREE.Vector3, feet: THREE.Vector3) {
    const b = this.building, s = this.here;
    if (!b || !s) return;
    const body = s.body, e = body.toLocal(eye, V()), d = V().copy(dir).applyQuaternion(body.quat.clone().invert()), R = body.def.radius, me = s.local(body.toLocal(feet, V()), V()), p = V();
    const most = 16 + SHAPE[this.choice.id].hw * 1.5 + eye.distanceTo(feet);
    // Level eyes would put everything on the horizon, so it stays within a stone's throw.
    let far = most;
    for (let k = 3; k < most; k += 0.8) { p.copy(e).addScaledVector(d, k); if (p.length() - R < body.heightAt(t1.copy(p).normalize())) { far = k; break; } }
    const q = s.local(p.copy(e).addScaledVector(d, far), V());
    b.aim = null;
    for (const o of s.list) { const [u, v] = into(o.q, q.x, q.z); if (Math.abs(u) < o.s.hw && Math.abs(v) < o.s.hd) b.aim = o.q; }
    // To the nearest half metre, so that rows come out straight.
    b.x = Math.round(q.x * 2) / 2;
    b.z = Math.round(q.z * 2) / 2;
    const k = this.choice, shape = SHAPE[k.id], ship = this.on.ship(), at = s.local(body.toLocal(ship.pos, V()), V());
    const inside = (x: number, z: number, r: number) => { const [u, v] = into({ x: b.x, z: b.z, r: this.facing(me) }, x, z); return Math.hypot(Math.max(0, Math.abs(u) - shape.hw), Math.max(0, Math.abs(v) - shape.hd)) < r; };
    const broke = this.deals.p.credits < k.cost, young = s.c.folk.length < k.need;
    const why = s.preview(k.id, b.x, b.z, this.facing(me), (x, z) => this.edge(x, z), broke || young);
    b.why = young ? `Needs ${k.need} settlers first` : broke ? `Costs ${cr(k.cost)}` : s.c.built.length >= MOST ? 'The registry says that is plenty' : why ?? (inside(me.x, me.z, 0.8) ? 'You are standing in it' : ship.parked && k.id !== 'lamp' && inside(at.x, at.z, ship.radius * 0.7) ? 'The ship is in the way' : null);
  }
  /** Doors turn to whoever is building, in eighths, and then however far they have been told. */
  private facing(me: THREE.Vector3) { const b = this.building!; return Math.round(Math.atan2(me.x - b.x, me.z - b.z) / (Math.PI / 4)) * (Math.PI / 4) + b.turn; }
  private edge(x: number, z: number): string | null {
    const s = this.here!, h = s.ground(x, z) + s.c.h, d = s.global(x, 0, z, t1).normalize();
    if (s.body.def.ocean && h < 1.4) return 'Under water, some of the time';
    return s.body.terrain?.cityAt(d.x, d.y, d.z, 1.1) ? 'The city would object' : null;
  }
  /** Puts down what is being held up. */
  put(feet: THREE.Vector3): boolean {
    const b = this.building, s = this.here, k = this.choice;
    if (!b || !s) return false;
    if (b.why) { this.say('Not there', b.why, true); return false; }
    this.deals.p.credits -= k.cost;
    s.c.built.push({ k: k.id, x: b.x, z: b.z, r: this.facing(s.local(s.body.toLocal(feet, V()), V())), done: this.deals.p.clock + k.time });
    s.sync(this.deals.p.clock);
    this.on.changed();
    return true;
  }
  /** Mends or takes down whatever is being looked at. */
  undo(): boolean {
    const s = this.here, q = this.building?.aim;
    if (!s || !q) { this.say('Look at a building first', '', true); return false; }
    const d = BUILD[q.k];
    if (q.hurt) return this.mend(s.c, q);
    if (q.k === 'post') { this.say('The charter house stays', 'It is the only thing here with your name on it. In places.', true); return false; }
    s.c.built = s.c.built.filter((o) => o !== q);
    this.deals.earn(Math.round(d.cost / 2));
    s.sync(this.deals.p.clock);
    this.say(`${d.name} taken down`, `${cr(d.cost / 2)} back for the parts.`);
    return true;
  }
  mend(c: Colony, q: Built): boolean {
    const cost = repairCost(q);
    if (this.deals.p.credits < cost) { this.say(`Repairs cost ${cr(cost)}`, '', true); return false; }
    this.deals.p.credits -= cost;
    q.hurt = false;
    if (this.here?.c === c) this.here.sync(this.deals.p.clock);
    this.say(`${BUILD[q.k].name} mended`, cr(cost));
    this.on.changed();
    return true;
  }
  /** What the strip along the bottom of the screen says. */
  strip(): Strip | null {
    const b = this.building, s = this.here;
    if (!b || !s) return null;
    const k = this.choice, has = s.c.built.filter((q) => q.k === k.id).length, facts = [k.beds && `${k.beds} beds`, k.food && `feeds ${k.food}`, k.power > 0 ? `makes ${Math.round(k.power * (k.id === 'solar' ? s.c.yields.sun : 1))} power` : k.power < 0 && `needs ${-k.power} power`, k.jobs && `${k.jobs} ${k.jobs === 1 ? 'job' : 'jobs'}`, k.store && `holds ${k.store}`, k.id === 'mine' && `digs ${GOOD[s.c.yields.mine]!.name.toLowerCase()}`, k.id === 'lab' && `makes ${GOOD[s.c.yields.lab]!.name.toLowerCase()}`, has && `you have ${has}`].filter(Boolean).join(', ');
    return { title: `${k.name}, ${cr(k.cost)}`, note: `${k.note}${facts ? ` ${facts[0]!.toUpperCase()}${facts.slice(1)}.` : ''}`, why: b.why ?? '', items: PALETTE.map((d, n) => ({ name: d.name, cost: d.cost.toLocaleString('en-US'), on: n === b.n, off: d.need > s.c.folk.length || d.cost > this.deals.p.credits })) };
  }

  // ---- Business

  collect(c: Colony) { const n = Math.floor(c.till); c.till -= n; this.deals.earn(n); this.say(`${cr(n)} from ${c.name}`, 'Counted twice, by two different people.'); }
  /** Whether the ship is close enough to load. */
  get loading() { const s = this.on.ship(); return !!this.here && s.parked && this.at(s.pos, 120) === this.here.c; }
  load(c: Colony, good: string) {
    const n = this.deals.stow(good, c.stock[good] ?? 0);
    c.stock[good]! -= n;
    this.say(n ? `${n} ${GOOD[good]!.name.toLowerCase()} aboard` : 'No room in the hold', '', !n);
  }
  rename(c: Colony, name: string) {
    c.name = name.trim().slice(0, 24) || c.name;
    const m = this.marks.get(c.id);
    if (m) { m.name = c.name; m.city!.name = c.name; }
    this.on.changed();
  }
  /** The till, the board and the pad, for somebody whose ship is here. */
  port(c: Colony): Port {
    const s = this.world.sys;
    return { id: c.id, key: `y${c.planet}`, star: c.star, system: c.system, pos: s.star.pos, name: c.name, faction: s.civ.faction?.id ?? hash32(c.seed, 3) % 5, seed: c.seed, kind: 'city', souls: c.folk.length };
  }
  get shop() { return !!this.here?.posts.length; }

  // ---- People

  /** The people who live here, for whoever fills the streets. */
  company(): Company {
    const s = this.here!, out = (seed: number) => s.c.folk.includes(seed);
    let next = Math.floor(Math.random() * 50);
    return {
      pick: () => (s.c.folk.length ? s.c.folk[next++ % s.c.folk.length]! : -1),
      look: (seed) => {
        const w = who(seed), at = out(seed) ? jobOf(s.c, seed).at : null;
        const kit: readonly [number, readonly number[]] = at === 'mine' || at === 'works' ? [1, [0.36, 0.13, 0.025]] : at === 'lab' ? [0, [0.46, 0.47, 0.46]] : at === 'farm' ? [3, [0.09, 0.15, 0.05]] : at === 'reactor' ? [1, [0.05, 0.16, 0.22]] : [255, [-1, -1, -1]];
        return { seed, scale: w.child ? 0.62 : 1, cast: w.child ? 0 : kit[0], uniform: w.child ? [-1, -1, -1] : kit[1] };
      },
      talk: (seed) => speak(s.c, seed, this.asked++),
      posted: () => 0.4,
    };
  }

  // ---- Time

  update(dt: number, p: { focus: THREE.Vector3; cam: THREE.Vector3; time: number; foot: boolean }) {
    this.place();
    const clock = this.deals.p.clock, s = this.here;
    s?.update(dt, p.time, clock, p.cam);
    if ((this.tick += dt) > 1) {
      this.tick = 0;
      for (const c of this.all) { const near = s?.c === c && this.at(p.focus, 900) === c; advance(c, clock, (h) => this.hear(h, near)); this.stir(c, clock, near); }
      if (s) {
        const up = s.c.built.map((q) => (q.done <= clock ? 1 : 0) + (q.hurt ? 2 : 0)).join('');
        if (up !== this.seen.up) { this.seen.up = up; s.sync(clock); }
        if (this.seen.folk !== s.c.folk.length || this.seen.stamp !== s.stamp) { this.seen.folk = s.c.folk.length; this.seen.stamp = s.stamp; this.locals.refresh(); }
      }
    }
    // People come out when there is somebody on foot to see them.
    const crowd = !!s && p.foot && !!this.at(p.focus, 150);
    if (crowd !== !!this.locals.home) {
      this.locals.home = crowd ? { body: s.body, walks: () => s.walks(), company: () => this.company(), posts: s.posts, count: () => Math.min(70, s.c.folk.length), near: () => !!this.locals.home, seed: s.c.seed, faction: this.port(s.c).faction } : null;
      this.on.meet();
    }
  }
  private hear(h: Happening, near: boolean) {
    const { c } = h, far = near ? '' : `${c.name}: `;
    if (h.kind === 'arrive') { if (near) { this.here!.call(false); this.say(h.text, `${c.folk.length} live here now.`); } }
    else if (h.kind === 'freight') { if (near) this.here!.call(true); if (near) this.say(h.text, 'It is in the till.'); }
    else if (h.kind === 'grew') { this.on.announce(h.text, `${h.n} people, and every one of them moved here on purpose.`, 6); this.on.chime(); }
    else if (h.kind === 'leave' || h.kind === 'hungry') this.say(`${far}${h.text}`, needs(c)[0]?.text ?? '', true);
    else if (near) this.say(h.text);
  }
  /** Whether anybody unpleasant is on the way. */
  private stir(c: Colony, clock: number, near: boolean) {
    if (!raidReady(c) || clock < c.raid || this.raid) return;
    const mine = c.star === this.star;
    if (!this.warned.has(c.id)) {
      this.warned.add(c.id);
      c.raid = clock + WARN;
      this.say(`Raiders are heading for ${c.name}`, near ? 'You have four minutes. Turrets help. So does being in the sky.' : mine ? 'They will be there in four minutes.' : `It is in ${c.system}. They will have to manage.`, true);
      note(c, 'Somebody on the radio said "nice place you have there"');
      return;
    }
    this.warned.delete(c.id);
    if (!near) {
      const held = heldAlone(c), text = afterRaid(c, held, raidSize(c), clock);
      this.say(held ? `${c.name} saw the raiders off` : `${c.name} was raided`, text, !held);
      return;
    }
    this.raid = { c, until: clock + STAY, ids: [], hit: 7, wrecked: 0, live: true, began: false, foes: raidSize(c) + 1, on: '', was: V(), bend: V() };
  }

  /** Ships overhead, guns on the ground, and whatever gets hit in between. Call once shots already in the air have moved, or new ones go twice. */
  fight(dt: number, focus: THREE.Vector3) {
    const R = this.raid, s = this.here, t = this.locals.traffic;
    if (!R) { if (s) s.aim = null; return; }
    if (!s || s.c !== R.c || !t) return this.finish(false);
    const clock = this.deals.p.clock, up = s.where(R.c.built[0]!, 0).sub(s.body.pos).normalize(), mid = s.where(R.c.built[0]!, 0);
    if (!R.began) {
      R.began = true;
      const side = V().set(0, 1, 0).cross(up).normalize(), at = mid.clone().addScaledVector(up, 520), from = at.clone().addScaledVector(side, 2600).addScaledVector(up, 900);
      const them = t.raise({ faction: PIRATE_SIDE, classes: Array(R.foes).fill('interceptor'), at: from, from: 'here', against: 'player', hold: true });
      R.ids = them.map((c) => c.id);
      this.on.announce('Raiders', `${R.ids.length} of them, over ${R.c.name}. Take off, or trust the turrets.`, 5);
      if (!R.ids.length) return this.finish(true);
    }
    // They circle over the roofs, and the roofs are on a world that does not hold still.
    t.gather(R.ids, mid.clone().addScaledVector(up, 520));
    const them = t.contacts.filter((c) => R.ids.includes(c.id));
    if (!them.length) return this.finish(true);
    if (clock > R.until || focus.distanceTo(mid) > 60e3) { for (const c of them) t.remove(c.id); return this.finish(false); }
    const near = them.sort((a, b) => a.pos.distanceTo(mid) - b.pos.distanceTo(mid))[0]!, far = near.pos.distanceTo(mid);
    s.aim = s.body.toLocal(near.pos, V());
    // How it is turning, so that the guns can shoot round the corner. They are better at this than most pilots.
    if (R.on === near.id && dt > 0) R.bend.lerp(V().copy(near.vel).sub(R.was).divideScalar(dt), 0.3); else R.bend.set(0, 0, 0);
    R.on = near.id;
    R.was.copy(near.vel);
    this.shot -= dt;
    if (this.shot < 0 && far < 2600) {
      this.shot = 0.42;
      for (const g of s.guns()) {
        const t = g.distanceTo(near.pos) / 1700, d = near.pos.clone().addScaledVector(near.vel, t).addScaledVector(R.bend, t * t * 0.5).sub(g).normalize();
        this.combat.ord.fire({ by: 'colony', side: -2, kind: 'pulse', pos: g.addScaledVector(d, 3.4), vel: V(), dir: d, damage: 9, range: 2800, speed: 1700, css: '#ffb45c' });
      }
    }
    if ((R.hit -= dt) < 0 && far < 1500) {
      R.hit = 9 + s.guns().length * 4;
      const fair = R.c.built.filter((q) => !q.hurt && q.k !== 'lamp' && q.k !== 'post' && q.done <= clock);
      const q = fair[Math.floor(Math.random() * fair.length)];
      if (!q) return;
      const at = s.where(q, 3), d = at.clone().sub(near.pos).normalize();
      for (let i = 0; i < 4; i++) this.combat.ord.fire({ by: near.id, side: PIRATE_SIDE, kind: 'pulse', pos: near.pos.clone().addScaledVector(d, near.radius + 4 + i * 26), vel: V(), dir: d, damage: 0, range: 3000, speed: 1700, css: '#ff7048' });
      this.combat.ord.later(near.pos.distanceTo(at) / 1700, at, V(), (p) => {
        this.combat.ord.blast(p, up.clone().multiplyScalar(4), 7, 0.8);
        if (this.raid !== R || R.wrecked >= raidSize(R.c) + 1) return;
        q.hurt = true;
        R.wrecked++;
        this.say(`They hit the ${BUILD[q.k].name.toLowerCase()}`, `Mending it will cost ${cr(repairCost(q))}.`, true);
      });
    }
  }
  private finish(won: boolean) {
    const R = this.raid!;
    this.raid = null;
    if (this.here) this.here.aim = null;
    const text = afterRaid(R.c, won, 0, this.deals.p.clock);
    if (won) { const gift = 150 * R.foes + R.c.folk.length * 12; this.deals.earn(gift); this.on.announce(`${R.c.name} is still here`, `The whole ${tierName(R.c.folk.length).toLowerCase()} came out to cheer, and somebody passed a hat: ${cr(gift)}.`, 6); }
    else this.say('The raiders have what they came for', text, true);
    this.on.changed();
  }
  get besieged() { return this.raid?.began ? this.raid.c : null; }
}
const t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
