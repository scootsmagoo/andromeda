import * as THREE from 'three';
import { clamp, damp, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { ACT, Crowd, type Walkers } from '../../render/crowd';

import { DomeDeck, type DomeKit } from '../../render/domedeck';
import { Hulk } from '../../render/hulkkit';
import type { SeaLook } from '../../render/seakit';
import { itemGeo, thingMat } from '../../render/things';
import { DOWN, FLOOD, Flood, roomAt, waterAt } from '../../universe/domeplan';
import { ITEM } from '../../universe/items';
import { properName } from '../../universe/names';
import type { Site } from '../../universe/sites';
import { storyFor } from '../../universe/stories';
import type { Act, Ctx, Room, Sight } from '../field';
import { V, type V3 } from './open';

const NAMES: Record<string, string> = { hall: 'the hall', pump: 'the pump room', store: 'the store', quarters: 'the bunks', control: 'the control room', lab: 'the growing room', strong: 'the strong room', pool: 'the pool' };
const LOG = [
  'Day 1. The dome is up and it is dry. Everybody has written home about the view.\n\nDay 90. Everybody has stopped writing home about the view.\n\nDay 212. A drip, in the hall. I have put a cup under it.\n\nDay 213. I have put the crew on finding a bigger cup.\n\nDay 214. We are leaving by the pool, in good order. The pump works. The pump always worked. What we did not have was a cell to run it, since somebody had it in the bunks to warm their feet.',
  'To whoever dries this place out.\n\nShut the doors to anywhere with a hole in it. Mend what you must. Then run the pump. It empties whatever it is joined to, and it cannot empty the sea.\n\nI explained this to the committee using soup plates. The committee had the soup.',
  'Inventory. One dome. One pump, good. Plates for mending, some, in the store. Holes, more than plates.\n\nIt is not a question of mending everything. It is a question of deciding what you can do without. That goes for the station as well.',
] as const;
/** What the place outside lets the room see of itself. */
export interface Host { readonly job: 'floats' | 'cores' | 'nets'; readonly left: number; day(): number }
interface Person { x: number; z: number; r: number; seed: number; pose: 'stand' | 'sit' | 'work'; name: string; title: string; cast: number }

/** Being in the station: dry, warm and overcharged, or dark and up to the chin. */
export class DomeRoom implements Room {
  readonly deck: DomeDeck; readonly lamp?: { k: number; wide: number; decay?: number }; readonly flood: Flood; private folk: Person[] = []; private crowd: Crowd | null = null; private walk: Walkers | null = null; private bits: THREE.Object3D[] = []; private bin: { dispose(): void }[] = []; private t = 0; private drip = 2; private out = false; private jets = new Map<number, THREE.Mesh>(); private cell: THREE.Object3D | null = null; private sank = 0; private armed = false;
  constructor(readonly c: Ctx, readonly site: Site, private kit: DomeKit, sea: SeaLook, water: THREE.Color, private host: Host) {
    const p = kit.plan, f = this.flood = p.puzzle.copy(), has = (w: string) => c.has(site, w), kept = p.mood === 'kept'; if (!kept) this.lamp = { k: 0.16, wide: 0.8, decay: 0.8 };
    f.leak.forEach((l, i) => { if (l && has(`mend${i}`)) { f.leak[i] = false; f.plates--; } }); f.power = has('cell'); if (kept || has('dry')) { f.wet.fill(false); f.running = f.power = true; f.leak.fill(false); } else f.settle();
    const deck = this.deck = new DomeDeck(c.world, kit, `dome-${site.id}`, site.name, sea, (l) => this.shut(l), water); deck.glow.setRGB(...((kept ? [0.055, 0.05, 0.044] : [0.012, 0.017, 0.02]) as Rgb)); p.rooms.forEach((_, i) => { deck.level[i] = f.wet[i] ? FLOOD : DOWN - 0.2; deck.power[i] = this.wants(i); }); deck.doors.forEach((d, i) => (d.k = this.shut(i) ? 0 : 1));
    this.armed = true;
    if (kept) this.people(); else this.gear();
  }
  private shut(l: number) { return this.kit.plan.mood !== 'kept' && !!this.kit.plan.links[l]!.door && !this.flood.open[l]; }
  private wants(i: number) { const p = this.kit.plan; return p.mood === 'kept' ? 1 : this.c.has(this.site, 'dry') ? 0.9 : this.flood.power ? (this.flood.wet[i] ? 0.12 : 0.5) : i ? 0 : 0.1; }

  // ---- Who is in

  private people() {
    const p = this.kit.plan, r = new Rng(hash32(this.site.seed, 0xf01c)), I = this.kit.inside!, posts = [...I.posts].sort((a, b) => a.room - b.room), roles = ['runs the station', 'minds the instruments', 'cooks, and dives'];
    for (let i = 0; i < p.people; i++) { const q = posts[i] ?? { room: 0, x: p.rooms[0]!.x + 2.7, z: p.rooms[0]!.z - 2, r: 0, pose: 'stand' as const }; this.folk.push({ x: q.x, z: q.z, r: q.r, pose: q.pose, seed: hash32(this.site.seed, i, 0x3e) , cast: r.int(0, 2), name: properName(r), title: roles[i % 3]! }); }
    const n = this.folk.length; this.crowd = new Crowd(this.c.world, this.c.world.self, this.deck.group, n); this.crowd.ambient.setRGB(0.05, 0.045, 0.04);
    const w = this.walk = { count: n, pos: new Float32Array(n * 3), dir: new Float32Array(n * 3), up: new Float32Array(n * 3), speed: new Float32Array(n), seed: new Uint32Array(n), scale: new Float32Array(n).fill(1), uniform: new Float32Array(n * 3), trim: new Float32Array(n * 3), cast: new Uint8Array(n), act: new Float32Array(n * ACT), tumble: new Float32Array(n * 5) } as Walkers, L = this.kit.look;
    this.folk.forEach((q, i) => { w.pos.set([q.x, this.deck.floor(q.x, -1, q.z) ?? DOWN, q.z], i * 3); w.up.set([0, 1, 0], i * 3); w.dir.set([Math.sin(q.r), 0, Math.cos(q.r)], i * 3); w.seed[i] = q.seed; w.cast![i] = q.cast; w.uniform!.set(i ? L.soft : L.trim, i * 3); w.trim!.set(L.wall, i * 3); });
  }
  private live(dt: number, f: V3 | null) {
    const w = this.walk; if (!w || !this.crowd) return; this.folk.forEach((q, i) => { let a = q.r; if (f && Math.hypot(f.x - q.x, f.z - q.z) < 4.5) a = Math.atan2(f.x - q.x, f.z - q.z); const o = i * 3, k = damp(3, dt), x = w.dir[o]! + (Math.sin(a) - w.dir[o]!) * k, z = w.dir[o + 2]! + (Math.cos(a) - w.dir[o + 2]!) * k, l = Math.hypot(x, z) || 1; w.dir[o] = x / l; w.dir[o + 2] = z / l; const A = w.act!, s = i * ACT, wave = Math.sin(this.t * 3 + i) * 0.05; A.fill(0, s, s + ACT); if (q.pose === 'work' && a === q.r) { A[s] = 0.14 + wave; A[s + 1] = 1.12; A[s + 2] = -0.42; A[s + 3] = 1; A[s + 4] = -0.12; A[s + 5] = 1.05; A[s + 6] = -0.4; A[s + 7] = 1; A[s + 9] = 0.1; } });
    this.crowd.update(dt, this.t, w, this.deck.toLocal(this.c.cam, V()));
  }
  private talk(q: Person, line?: string) {
    const { c, site } = this, r = new Rng(hash32(site.seed, q.seed)), D = c.deals, job = this.host.job, left = this.host.left, T = site.tier, pay = 180 + 140 * T, first = q === this.folk[0];
    const want = { floats: ['Three of our marker lamps have gone out. They sit on the bed, round the station. A twist and a thump does it.', 'Thump the lamps', 'lamp'], cores: ['There are three core drills out there, full, that nobody will swim out for. There was an incident with a fish.', 'Fetch the cores', 'core'], nets: ['Somebody’s net has come down on us, in three pieces. It catches everything, and lately us.', 'Cut the nets away', 'piece of net'] }[job] as [string, string, string];
    const open = (l: string, o: { label: string; note?: string; off?: string; pick(): void }[], bye = 'I should go') => c.talk.open({ name: q.name, title: q.title, line: l, options: [...o, { label: bye, pick: () => c.talk.close() }] }), again = (l: string) => this.talk(q, l);
    const hello = r.pick(first ? ['You came up through the floor. Everybody does. It never stops being rude.', 'Welcome. You are dripping on the good carpet. It is all right, so is the carpet.', 'A visitor. Mind the pool, mind the step, and do not tap on the glass. They tap back.'] : ['I have been watching you come. We all have. There is not a great deal on.', 'Do you hear a drip? No? Good. Nor do I. We all agree there is no drip.', 'You get used to the dark. What you do not get used to is when it moves.']);
    const jobs = !first ? [] : c.has(site, 'paid') ? [] : c.has(site, 'took') ? [{ label: left ? `About the work` : 'That is all three', note: left ? `${left} to go` : `Pays ${pay} credits`, pick: () => { if (left) { again(`Three of them, all in sight of the station. You have ${left} to go. Bring yourself back as well.`); return; } c.done(site, 'paid'); D.earn(pay); c.pack.add('charge', T); c.audio.coin(); again('All three? The last one we asked did one, and wrote a poem about it. Here. And something out of the locker.'); } }] : [{ label: 'Is there any work?', note: want[1], pick: () => open(`${want[0]} ${pay} credits.`, [{ label: 'I will do it', pick: () => { c.done(site, 'took'); c.audio.confirm(); again('Out through the pool and look about you. They are not far. Nothing down here is far. It only takes a long time.'); } }], 'Not today') }];
    open(line ?? hello, [...jobs,
      { label: 'What do you sell?', pick: () => this.shop(q) },
      ...(['pearl', 'sponge', 'seagrape'].some((i) => c.pack.count(i)) ? [{ label: 'Do you buy what I find out there?', pick: () => this.buy(q) }] : []),
      { label: r.pick(['What is it like, living here?', 'Does the glass ever crack?', 'What do you do down here?']), pick: () => again(new Rng(hash32(q.seed, Math.floor(this.t))).pick(['Quiet. Then a noise. Then we all pretend it was the kettle.', 'We count fish. There were four thousand yesterday. Today there are three thousand nine hundred and something very full.', 'The glass is a hand thick. It has never cracked. It creaks, but so do I, and I am still here.', 'I came for six months to write a book. That was eleven years ago. The book is going well. It is about a person who writes a book.', 'There is a hole in the sea, not so far from here, with something asleep in it. We used to play music to it. We stopped when it joined in.'])) },
    ]);
  }
  private shop(q: Person) { const c = this.c, D = c.deals; c.talk.open({ name: q.name, title: q.title, line: 'Everything has to be carried down here by somebody, so the price includes the somebody.', options: [...([['patch', 65], ['charge', 85], ['fuelcan', 45], ['bomb', 130], ['chart', 180]] as [string, number][]).map(([id, cost]) => ({ label: ITEM[id]!.name, note: `${cost} credits. You have ${c.pack.count(id)}`, off: D.p.credits < cost ? 'You cannot afford it' : undefined, pick: () => { D.earn(-cost); c.pack.add(id, 1); c.audio.confirm(); this.shop(q); } })), { label: 'That is all', pick: () => this.talk(q, 'Come again. You know where the hole is.') }] }); }
  private buy(q: Person) { const c = this.c; c.talk.open({ name: q.name, title: q.title, line: 'We send it up on a string on Thursdays. I can pay a little over the counter price, since I do not have a counter.', options: [...['pearl', 'sponge', 'seagrape'].filter((i) => c.pack.count(i)).map((id) => { const n = c.pack.count(id), get = Math.round(n * ITEM[id]!.worth * 1.15); return { label: `${ITEM[id]!.name}, all ${n}`, note: `Pays ${get} credits`, pick: () => { if (!c.pack.take(id, n)) return; c.deals.earn(get); c.audio.coin(); this.buy(q); } }; }), { label: 'That is all', pick: () => this.talk(q, 'A pleasure. I will tell the string.') }] }); }

  // ---- What needs doing

  /** The loose things of a wet station: a cell, some plates, and the sea coming in. */
  private gear() {
    const p = this.kit.plan, M = thingMat(this.c.world, this.c.world.self).mat, spot = (k: string) => p.spots.find((s) => s.k === k), has = (w: string) => this.c.has(this.site, w), cell = spot('cell'), plates = spot('plates');
    if (cell && !has('cellgot')) { const m = this.cell = new THREE.Mesh(itemGeo('powercell'), M); m.position.set(cell.x, cell.y + 0.92, cell.z); m.scale.setScalar(1.7); this.deck.group.add(m); this.bits.push(m); }
    if (plates && !has('plates')) { const h = new Hulk(); h.mat('clean', [0.32, 0.33, 0.34]); for (let i = 0; i < this.flood.plates; i++) h.at((i - 0.5) * 0.06, 0.12 + i * 0.05, i * 0.04, () => h.box(0, 0, 0, 0.62, 0.035, 0.5), i * 0.35); const g = h.build(), m = new THREE.Mesh(g, (this.deck.group.children[0] as THREE.Mesh).material as THREE.Material); m.position.set(plates.x, plates.y, plates.z); m.name = 'plates'; this.deck.group.add(m); this.bits.push(m); this.bin.push(g); }
    // A hole, and what comes through it.
    const jet = new THREE.CylinderGeometry(0.05, 0.4, 1, 12, 6, true).translate(0, -0.5, 0), jm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.12, 0.2, 0.2), transparent: true, opacity: 0.5, depthWrite: false }); this.bin.push(jet, jm);
    for (const s of p.spots) if (s.k === 'leak' && this.flood.leak[s.n]) { const g = new THREE.Mesh(jet, jm); g.position.set(s.x, s.y + 2.45, s.z); g.rotation.set(-0.9, s.r + Math.PI, 0, 'YXZ'); g.scale.set(1, 2, 1); this.deck.group.add(g); this.jets.set(s.n, g); }
  }
  private moved(rooms: number[]) {
    if (!rooms.length) return; const c = this.c, wet = rooms.some((i) => this.flood.wet[i]), names = rooms.map((i) => NAMES[this.kit.plan.rooms[i]!.k]!); const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]!;
    if (wet) { c.audio.splash(1); c.audio.plunge(0.6); c.shake(0.3); } else c.audio.groan(0.6); c.say(wet ? 'Water coming in' : 'Water going down', `${list[0]!.toUpperCase()}${list.slice(1)} ${names.length > 1 ? 'are' : 'is'} ${wet ? 'filling up' : 'emptying'}`, wet);
    if (this.flood.done && !c.has(this.site, 'dry')) { c.done(this.site, 'dry'); c.deals.earn(120 * this.site.tier); c.audio.discover(); c.announce(this.site.name, `The station is dry. ${120 * this.site.tier} credits`, 4); }
  }
  private pump() { const c = this.c, f = this.flood; if (f.running) { c.say('The pump is already running', ''); return; } const got = f.start(); c.audio.whirr(0.8, 0, 0); if (got.length) this.moved(got); else { f.running = true; c.say('The pump is running', 'Water is coming in as fast as it goes out. Find the hole and bolt a plate over it.', true); } }

  update(dt: number, c: Ctx) {
    this.t += dt; const D = this.deck, f = c.feet, p = this.kit.plan; if (!this.armed) return; D.day = this.host.day();
    p.rooms.forEach((_, i) => { const to = this.flood.wet[i] ? FLOOD : DOWN - 0.2, l = D.level[i]!; D.level[i] = l + clamp(to - l, -0.75 * dt, 1.1 * dt); const w = this.wants(i), flick = w > 0 && w < 0.4 && Math.sin(this.t * 13 + i * 5) * Math.sin(this.t * 3.7 + i) > 0.55 ? 0.3 : 1; D.power[i]! += (w * flick - D.power[i]!) * damp(flick < 1 ? 20 : 2, dt); });
    for (const [i, m] of this.jets) { m.visible = this.flood.leak[i]!; if (m.visible) { const s = 1 + 0.12 * Math.sin(this.t * 31 + i); m.scale.set(s, D.level[i]! > DOWN + 1.9 ? 0.5 : 2.2, s); } }
    this.live(dt, f);
    if (f && c.walker) {
      // Walking about on the bottom of somebody's front room.
      const deep = D.level[waterAt(p, f.x, f.z)]! - f.y; if (deep > 0.35) { const w = c.walker, k = Math.exp(-dt * 1.9 * clamp(deep, 0, 1.6)); w.vel.x *= k; w.vel.z *= k; w.vel.y *= k; if ((this.sank -= dt) < 0) { this.sank = 1.2 + 2 * Math.random(); c.audio.bubbles(3, 0.5); } }
      if (D.inPool(f.x, f.z) && f.y < -0.45 && !this.out) { this.out = true; c.audio.plunge(0.6); c.leave(); return; }
    }
    if ((this.drip -= dt) < 0) { this.drip = 1.5 + Math.random() * 6; if (p.mood !== 'kept') { if (Math.random() < 0.3) c.audio.groan(0.35); else c.audio.bubbles(1, 0.4); } else if (Math.random() < 0.25) c.audio.groan(0.12); }
    if (this.flood.running && p.mood !== 'kept' && Math.random() < dt * 0.5) c.audio.whirr(0.25, 0, 0);
  }
  acts(feet: V3): Act[] {
    const { c, site } = this, p = this.kit.plan, F = this.flood, out: Act[] = [], has = (w: string) => c.has(site, w), done = (w: string) => c.done(site, w), A = (key: string, at: { x: number; y: number; z: number }, reach: number, label: string, fn: () => void, o: { hold?: number; off?: string | null } = {}) => { if (Math.abs(at.x - feet.x) + Math.abs(at.z - feet.z) < 6) out.push({ key: `${site.id}/${key}`, pos: V(at.x, at.y, at.z), reach, label, do: fn, ...o }); }, kept = p.mood === 'kept';
    const L = p.pool, r0 = p.rooms[0]!, dx = feet.x - r0.x, dz = feet.z - r0.z, d = Math.hypot(dx, dz); if (d < L.r + 1.6 && roomAt(p, feet.x, feet.z) === 0) A('pool', { x: r0.x + (dx / (d || 1)) * L.r, y: 0, z: r0.z + (dz / (d || 1)) * L.r }, 1.6, 'Back into the water', () => { c.audio.plunge(0.7); c.leave(); });
    if (kept) { if (!c.talk.isOpen) this.folk.forEach((q, i) => A(`who${i}`, { x: q.x, y: this.deck.floor(q.x, -1, q.z) ?? DOWN, z: q.z }, 2.3, `Talk to ${q.name}`, () => this.talk(q))); }
    else {
      p.links.forEach((l, j) => { if (l.door) A(`door${j}`, { x: l.dx, y: DOWN, z: l.dz }, 1.9, F.open[j] ? 'Shut the door' : 'Open the door', () => { c.audio.grind(0.5, 0.7); this.moved(F.door(j)); }, { hold: 0.5 }); });
      for (const s of p.spots) {
        if (s.k === 'pump') A('pump', s, 2.4, !F.power ? 'Fit the cell to the pump' : 'Start the pump', () => { if (!F.power) { done('cell'); F.power = true; c.audio.close(0.4); c.audio.confirm(); c.say('Power is on', 'You can start the pump now.'); } else this.pump(); }, { hold: 0.8, off: F.power ? (F.running ? 'The pump is already running' : null) : has('cellgot') ? null : 'It needs a power cell. There is one somewhere in the station' });
        if (s.k === 'cell' && !has('cellgot')) A('cell', s, 2, 'Take the cell', () => { done('cellgot'); this.cell?.removeFromParent(); c.audio.pick(2); c.say('Power cell taken', 'Fit it to the pump.'); });
        if (s.k === 'plates' && !has('plates')) A('plates', s, 2, `Take the ${F.plates > 1 ? 'plates' : 'plate'}`, () => { done('plates'); this.bits.find((b) => b.name === 'plates')?.removeFromParent(); c.audio.pick(1); c.say(F.plates > 1 ? `${F.plates} plates taken` : 'Plate taken', 'Bolt one over each hole that lets water in.'); });
        if (s.k === 'leak' && F.leak[s.n]) A(`leak${s.n}`, s, 2.4, 'Bolt a plate over the hole', () => { const n = F.mend(s.n); done(`mend${s.n}`); c.audio.rap('metal', 1, 0.9); c.audio.close(0.6); c.say('Hole closed', F.plates ? `${F.plates} ${F.plates > 1 ? 'plates' : 'plate'} left` : 'You have no plates left.'); this.moved(n); }, { hold: 1.6, off: !has('plates') ? 'You need a metal plate. Look for some in the station' : F.plates < 1 ? 'You have no plates left. Close a door to shut the water out instead' : null });
        if (s.k === 'logs') A('logs', s, 2, 'Read the station book', () => { done('book'); c.read('The station book', LOG[hash32(site.seed, 0x10) % LOG.length]!); c.audio.blip(); });
        if (s.k === 'console' && has('dry') && !has('told')) A('console', s, 2.4, 'Switch on the console', () => { done('told'); c.pack.add('chart', 1); const R = (c.deals.p.field.read ??= []), st = storyFor(hash32(site.seed, 9), 'wreck', R); if (!R.includes(st.id)) R.push(st.id); c.read(st.title, st.text); c.audio.discover(); }, { hold: 0.8, off: F.wet[s.room] ? 'It is under water. Pump this room dry first' : null });
        if (s.k === 'hoard' && !has('hoard')) A('hoard', s, 2.3, 'Open the strongbox', () => { const won = () => { done('hoard'); c.audio.lid(0.8, false); c.loot(site, 'hoard', 80, 'Strongbox'); }; c.touch.pick({ name: 'Strongbox', seed: hash32(site.seed, 0xb0), hard: site.tier, pos: this.deck.toWorld(V(s.x, s.y + 0.85, s.z), V()), won, blown: won }); }, { off: F.wet[s.room] ? 'It cannot open under water. Pump this room dry first' : null });
        if (s.k === 'crate' && !has(`crate${s.n}`)) A(`crate${s.n}`, s, 1.9, 'Open the crate', () => { done(`crate${s.n}`); c.audio.lid(0.4, false); c.loot(site, 'crate', 84 + s.n, 'Stores'); }, { hold: 0.5 });
      }
    }
    for (const s of p.spots) if (s.k === 'locker' && !has(`locker${s.n}`)) A(`locker${s.n}`, s, 1.8, 'Open the locker', () => { done(`locker${s.n}`); c.audio.lid(0.4, false); if (kept) c.say('Nothing useful', ''); else c.loot(site, 'locker', 90 + s.n, 'Locker'); });
    return out;
  }
  sights(): Sight[] { const p = this.kit.plan, F = this.flood, out: Sight[] = [], f = this.c.feet; if (!f || p.mood === 'kept') return out; for (const s of p.spots) if (s.k === 'leak' && F.leak[s.n] && Math.hypot(s.x - f.x, s.z - f.z) < 7) out.push({ key: `${this.site.id}/l${s.n}`, pos: V(s.x, s.y + 2.3, s.z), label: 'Hole' }); return out; }
  dispose() { this.crowd?.dispose(); this.deck.dispose(); for (const b of this.bin) b.dispose(); }
}
