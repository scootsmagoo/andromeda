import * as THREE from 'three';
import { clamp, damp, type Rgb } from '../../core/math';
import { Rng, hash32 } from '../../core/rng';
import { dishHead } from '../../render/openkit';
import type { PlanetBody } from '../../render/planet';
import { K, Kit, livery, type Glints } from '../../render/stationkit';
import { FACTIONS, holdAt } from '../../universe/civ';
import { ITEM } from '../../universe/items';
import { properName } from '../../universe/names';
import { floorOf, planOutpost, type Outpost } from '../../universe/openplan';
import type { Site } from '../../universe/sites';
import { outOf } from '../../universe/solids';
import type { Act, Ctx, Sight } from '../field';
import { Swarm } from './swarm';
import { marksNear, rarest } from './favours';
import { OpenPlace, V, type Soul } from './open';

const COLOUR = ['Red', 'Blue', 'Yellow'] as const;
/** How near the dish has to point, as a turn, and how fast it goes round. */
export const NEAR = 0.045, SLEW = 0.42;
/** How well a dish hears: 1 on the spot, falling away either side, with a false hill to climb on the way. */
export const signal = (at: number, peak: number) => { const d = Math.abs(Math.atan2(Math.sin(at - peak), Math.cos(at - peak))), f = Math.abs(Math.atan2(Math.sin(at - peak - 2.2), Math.cos(at - peak - 2.2))); return clamp(Math.max(Math.exp(-d * d * 7), 0.45 * Math.exp(-f * f * 5), 0.04), 0, 1); };

/** Somewhere that used to answer the radio. */
export class OutpostPlace extends OpenPlace {
  readonly plan: Outpost;
  readonly side: number;
  private head: THREE.Mesh | null = null;
  private turn = 0;
  private vel = 0;
  private beep = 0;
  private held = 0;
  private lever: THREE.Mesh[] = [];
  private order: number[] = [];
  private carrying = false;
  private cell: THREE.Mesh | null = null;
  private keeper: Soul | null = null;
  private robot = false;
  private name = '';
  private swarm: Swarm | null = null;
  private seen = 0;
  constructor(site: Site, body: PlanetBody, c: Ctx) {
    const hold = holdAt(c.world.sys.star.pos), r = new Rng(hash32(site.seed, 0x0b05)), f = hold.faction ?? r.pick(FACTIONS), L = livery(f);
    super(site, body, c, L, { paint: [L.alt, [0.2, 0.19, 0.17], L.main], trim: L.trim, light: [1, 0.8, 0.55] });
    this.side = f.id;
    const P = (this.plan = planOutpost({ seed: site.seed, tier: site.tier, radius: site.radius }, this.ground));
    this.S.boxes = P.solids.boxes; this.S.slabs = P.solids.slabs; this.S.lids = P.solids.lids; this.S.reach = P.solids.reach;
    this.name = properName(r); this.robot = r.chance(0.5) || !body.def.atmosphere;
    this.clear([{ x: 0, z: 0, r: 8 }, ...P.props.filter((p) => p.k !== 'bedroll' && p.k !== 'breaker' && p.k !== 'locker').map((p) => ({ x: p.x, z: p.z, r: p.k === 'dish' || p.k === 'tank' ? 4.6 : 2.9 }))]);
    const k = new Kit();
    this.drawAll(k, P.props, this.up || P.mood !== 'dead');
    this.finish(k);
    this.turn = this.up || P.mood === 'kept' || this.has('dish') ? P.peak : P.peak + r.pick([-1, 1]) * r.range(1.3, 2.6);
    this.later(() => { const m = this.mesh(dishHead(this.look, 0.55 + r.next() * 0.3)); m.position.set(P.dish.x, this.ground(P.dish.x, P.dish.z) + 2.82, P.dish.z); m.rotation.y = this.turn; this.head = m; });
    for (const b of P.breakers) this.later(() => { const h = new Kit(); h.mat([0.07, 0.07, 0.075]).lathe([[0, -0.05], [0.05, -0.05], [0.05, 0.05], [0, 0.05]], 10); h.mat(([[0.5, 0.08, 0.04], [0.08, 0.2, 0.42], [0.45, 0.32, 0.04]] as Rgb[])[b.n]!).box(0, 0, 0.03, 0.06, 0.24, 0.05, 0.015); const m = this.mesh(h), [x, z] = outOf(b, 0, 0.23); m.position.set(x, this.floorY + 1, z); m.rotation.order = 'YXZ'; m.rotation.y = b.r; this.lever[b.n] = m; });
    this.later(() => { const h = new Kit(); h.mat([0.1, 0.1, 0.11], K.metal, 1).box(0, 0, 0, 0.34, 0.52, 0.3, 0.05); h.glow([0.25, 0.8, 1], 3).box(0, 0.14, 0, 0.36, 0.2, 0.32, 0.02); h.mat(this.look.trim).box(0, 0.52, 0, 0.24, 0.06, 0.08, 0.02); this.cell = this.mesh(h); });
    if (this.up) this.order = [...P.order]; else if (this.has('cell')) this.later(() => this.dimly());
    if (P.mood === 'kept') this.keep(r);
    if (P.mood === 'wrong' && !this.has('clear')) {
      this.swarm = new Swarm(c, { sort: 'drone', at: P.drones.map((q) => V(q.x, this.ground(q.x, q.z) + 2.3, q.z)), seat: this.seat, solids: this.S, ground: this.ground, seed: site.seed, tint: [0.36, 0.35, 0.32], eye: [1, 0.12, 0.04], parent: this.group, mat: this.many(), fx: () => this.puffs, wary: 21, onWake: () => { c.shout('Station', 'Visitor not on list. Visitor will be tidied.'); c.audio.alarm(); }, onClear: () => { this.done('clear'); c.say('The last drone is down', 'The station has stopped shouting'); c.audio.confirm(); } });
      this.hits = this.swarm.quarry; this.bin.push(this.swarm);
    }
    // Something has to raise the dust and sparks, whether or not anything burns.
    this.fires.push({ x: P.hut.x, y: 0, z: P.hut.z, size: 0, smoke: 0 });
  }
  private get floorY() { return floorOf(this.plan.hut, this.ground); }
  /** Working again. */
  get up() { return this.has('up') || this.plan?.mood === 'kept'; }

  // ---- Whoever stayed

  private keep(r: Rng) {
    const P = this.plan, [x, z] = outOf(P.desk, -0.4, 1.7);
    this.keeper = this.add({ pos: V(x, this.floorY, z), seed: hash32(this.site.seed, 0x4ee), cast: this.robot ? 5 : r.int(0, 2), cloth: this.look.cloth[0]!, face: V(Math.sin(P.hut.r), 0, Math.cos(P.hut.r)), hp: 50 });
    this.keeper.onHurt = () => { this.c.deals.regard(this.side, -8); if (this.keeper!.hp <= 0) { this.done('lone'); this.c.say(this.robot ? 'It had been here for years' : 'They had been here for years', 'Nobody will answer now', true); } };
    if (this.has('lone')) this.keeper.gone = true;
  }
  private talk(line?: string) {
    const c = this.c, r = new Rng(this.site.seed ^ 0x3a), D = c.deals, bot = this.robot, css = FACTIONS[this.side]?.css, who = { name: bot ? `Unit ${1 + (this.site.seed % 40)}` : this.name, title: `Keeps ${this.site.name}`, at: this.keeper!.pos, css };
    const jobs = [['wiring', 3], ['powercell', 1], ['circuit', 2], ['berry', 2], ['scrapmetal', 5]] as const, [id, n] = jobs[this.site.seed % jobs.length]!, have = c.pack.count(id), it = ITEM[id]!, pay = Math.round(it.worth * n * 2.2 + 60);
    const hello = bot ? r.pick(['Welcome. You are visitor number four. Visitor number three was weather.', 'Please wipe your feet. I have just done the floor. I have done it every day for eleven years.', 'You are an android. So am I, after a fashion. After quite an old fashion.']) : r.pick(['Come in, come in. Shut the. There is no door. I keep meaning to.', 'A face! Sorry. I have been talking to the kettle. It does not hold up its end.', 'If you are my relief you are nineteen months late and I would like you to know I am not cross.']);
    this.say(who, line ?? hello, [
      ...(this.has('job') ? [] : [{ label: `You need ${it.name.toLowerCase()}, do you not?`, note: have >= n ? `Hands over ${n}. Pays ${pay} credits` : `Wants ${n}. You have ${have}`, off: have >= n ? undefined : 'Come back with enough', pick: () => { if (!c.pack.take(id, n)) return; this.done('job'); D.earn(pay); D.regard(this.side, 3); c.audio.confirm(); this.talk(bot ? 'Correct item. Correct quantity. I did not know I could feel this about wiring.'.replace('wiring', it.name.toLowerCase()) : 'Oh, you beauty. Not you. Well, you as well.'); } }]),
      { label: 'What can you see from up here?', off: this.has('tip') ? 'They have shown you' : undefined, note: 'Marks every site within 10 km', pick: () => { this.done('tip'); const k = marksNear(c, 10000); c.audio.discover(); this.talk(k ? `Everything for ten kilometres. ${k === 1 ? 'One place' : `${k} places`} you did not have. There. ${bot ? 'I name them to pass the time.' : 'Do not tell them I sent you.'}` : 'Nothing you have not found already. You get about.'); } },
      { label: 'Do you sell anything?', pick: () => this.trade(who) },
      { label: 'Does it get lonely?', pick: () => this.talk(bot ? r.pick(['I have a word for it. It is filed under other.', 'I leave the light on. Nobody asked me to stop.', 'There is a rock outside that is shaped like a person. We have an understanding.']) : r.pick(['Only when people ask.', 'There is a woman two rocks over I play chess with. By radio. I have never beaten her. I hope I never do.', 'The trick is to have a routine. Mine is talking about my routine.'])) },
    ]);
  }
  private trade(who: { name: string; title: string; css?: string; at?: THREE.Vector3 | null }) {
    const c = this.c, D = c.deals, list: [string, number][] = [['patch', 60], ['charge', 80], ['fuelcan', 40], ['bomb', 120], ['chart', 190]];
    this.say(who, 'Prices are on the lid. The lid is negotiable. The prices are not.', list.map(([id, cost]) => ({ label: ITEM[id]!.name, note: `${cost} credits. You have ${c.pack.count(id)}`, off: D.p.credits < cost ? 'You cannot afford it' : undefined, pick: () => { D.earn(-cost); c.pack.add(id, 1); c.audio.confirm(); this.trade(who); } })), 'That is all');
  }

  // ---- Getting it going again

  private get powered() { return this.up || this.has('cell'); }
  /** What a battery can do for a dark hut: enough to find three switches by. */
  private dimly() { const [x, z] = outOf(this.plan.breakers[1]!, 0, 0.9); this.lamps.push({ x, y: this.floorY + 2.2, z, c: [1, 0.42, 0.16], p: 3.4, r: 6, far: true }); this.sparks.push({ x, y: this.floorY + 2.5, z, s: 1.2, c: [1.5, 0.5, 0.15], k: 0 }); this.lights(); }
  private plug() {
    this.carrying = false; this.done('cell'); this.dimly(); this.c.audio.close(0.4); this.c.audio.confirm();
    this.c.say('Power, of a sort', this.has('dish') ? 'The breakers are in the hut' : 'The dish still has to be turned, and then the breakers in the hut');
  }
  private flip(n: number) {
    const P = this.plan, c = this.c;
    if (this.order.includes(n)) return;
    c.audio.thump(0.4, 3);
    if (P.order[this.order.length] !== n) { this.order = []; c.audio.deny(); c.say('Everything trips', 'There is a card by the breakers with the order on it', true); const q = P.breakers[n]!; for (let i = 0; i < 12; i++) this.puffs?.burst(0, 1, q.x, this.floorY + 1.2, q.z, 0, 1.6, 0, 3); return; }
    this.order.push(n);
    if (this.order.length < 3) return;
    this.done('up');
    const k = marksNear(c, 10000), best = rarest(c, 14000, this.site);
    if (best) c.done(best, 'seen');
    c.deals.regard(this.side, 4); c.deals.earn(60 + 60 * this.site.tier); c.pack.add('chart', 1);
    c.announce(`${this.site.name} is back on the air`, `${k ? `${k} ${k === 1 ? 'place' : 'places'} marked within 10 km. ` : ''}A survey chart from the printer`, 5);
    c.audio.discover();
    this.sparks.push({ x: P.dish.x, y: this.ground(P.dish.x, P.dish.z) + 5, z: P.dish.z, s: 2, c: [0.4, 1.6, 0.7], k: 1.4 });
    const [x, z] = outOf(P.hut, 0, 4.7); this.lamps.push({ x, y: this.floorY + 2.7, z, c: [1, 0.85, 0.6], p: 6, r: 12, far: true }, { x: P.hut.x, y: this.floorY + 2.6, z: P.hut.z, c: [1, 0.85, 0.6], p: 15, r: 10, far: true }); this.lights();
    this.sparks.push({ x: P.hut.x, y: this.floorY + 2.65, z: P.hut.z, s: 2.4, c: [1.6, 1.35, 1], k: 0 }, { x, y: this.floorY + 2.7, z, s: 1.6, c: [1.6, 1.35, 1], k: 0 });
  }
  private resupply() {
    const c = this.c, A = c.armed.kit; A.hull = 100;
    const today = Math.floor(c.deals.p.clock / 900), w = `z${today % 97}`;
    if (!this.has(w)) { this.done(w); c.pack.add('patch', 1); c.pack.add('fuelcan', 1); if (c.deals.stats.missiles) c.deals.fitout.missiles = c.deals.stats.missiles; c.deals.fitout.hull = 1; c.say('Restocked', 'A patch, a can of jet fuel, and the ship’s hull and missiles seen to'); } else c.say('Patched up', 'The stores have not been refilled since you were last here');
    c.audio.confirm();
  }

  tick(dt: number) {
    const c = this.c, P = this.plan;
    if (this.far < 30 && c.feet) c.found(this.site, `${FACTIONS[this.side]!.name}, ${P.mood === 'kept' ? 'somebody still lives here' : this.up ? 'working again' : 'silent'}`);
    if (this.talking && c.talk.isOpen && c.feet && Math.hypot(this.me.x - this.talking.x, this.me.z - this.talking.z) > 7) { c.talk.close(); this.talking = null; }
    if (this.far < 220) this.swarm?.update(dt, c.feet && !c.room ? this.me : V(0, -500, 0));
    // The dish. Held round by hand, and it does not stop at once.
    const crank = P.crank, at = c.free && c.feet && !this.up && !this.has('dish') && this.powered && Math.hypot(this.me.x - crank.x, this.me.z - crank.z) < 1.9, on = at && c.input.held('KeyE'), back = at && c.input.held('ControlLeft');
    this.vel += (((on ? SLEW : 0) - (back ? SLEW : 0)) - this.vel) * damp(3, dt);
    if (Math.abs(this.vel) > 1e-3) this.turn += this.vel * dt; else this.vel = 0;
    if (this.up && P.mood !== 'kept') this.turn += Math.sin(this.t * 0.13) * 0.02 * dt;
    if (this.head) this.head.rotation.y = this.turn;
    if (at) {
      const s = (this.seen = signal(this.turn, P.peak));
      this.beep -= dt * (0.6 + 9 * s * s);
      if (this.beep < 0) { this.beep = 1; c.audio.close(s); }
      if (on) c.audio.scrape(0.35);
      const off = Math.abs(Math.atan2(Math.sin(this.turn - P.peak), Math.cos(this.turn - P.peak)));
      if (off < NEAR && !on && !back) { this.held += dt; if (this.held > 0.7) { this.done('dish'); this.turn = P.peak; c.audio.discover(); c.say('Signal locked', 'Somebody is calling. The breakers in the hut, now, in the right order'); } } else this.held = 0;
    }
    if (this.cell) {
      this.cell.visible = this.carrying || this.powered || !this.has('cell');
      if (this.powered && !this.carrying) { const q = P.cradle; const [x, z] = outOf(P.store, 0.75, 1.1); if (this.up && P.mood === 'kept') this.cell.position.set(x, this.ground(x, z), z); else this.cell.position.set(q.x, floorOf(P.props.find((p) => p.k === 'shed')!, this.ground) + 0.5, q.z); this.cell.rotation.y = q.r; }
      else if (this.carrying && c.feet && c.walker) { const f = this.seat.dirLocal(c.walker.look, V()).setY(0).normalize(); this.cell.position.set(this.me.x + f.x * 0.62 + f.z * -0.28, this.me.y + 0.72, this.me.z + f.z * 0.62 + f.x * 0.28); this.cell.rotation.y = Math.atan2(f.x, f.z); if (this.far > 90) { this.carrying = false; c.say('You put the cell down', 'It is no use out here'); } }
      else { const [x, z] = outOf(P.store, 0.75, 1.1); this.cell.position.set(x, this.ground(x, z), z); this.cell.rotation.y = P.store.r; }
    }
    this.lever.forEach((m, i) => { if (m) m.rotation.x += ((this.order.includes(i) ? 0.95 : -0.95) - m.rotation.x) * damp(12, dt); });
  }
  protected override twinkle(g: Glints, k: number) {
    const P = this.plan;
    for (const q of P.crates) if (!this.has(`c${q.n}`)) g.add(q.x, this.ground(q.x, q.z) + 0.75, q.z, 0.35, 0.25 * k, 0.9 * k, 1.1 * k, 1.1 + q.n * 0.07);
    if (this.powered && !this.up) for (const b of P.breakers) { const [x, z] = outOf(b, 0.2, 0.24), on = this.order.includes(b.n); g.add(x, this.floorY + 1.25, z, 0.25, (on ? 0.2 : 1.4) * k, (on ? 1.4 : 0.3) * k, 0.1 * k, on ? 0 : 1.1); }
    if (this.cell && !this.up) g.add(this.cell.position.x, this.cell.position.y + 0.25, this.cell.position.z, 0.7, 0.25 * k, 0.8 * k, 1.2 * k, this.carrying ? 0 : 1.3);
    this.swarm?.glow(g, k);
  }

  acts(_feet: THREE.Vector3): Act[] {
    if (this.far > 50) return [];
    const P = this.plan, out: Act[] = [], c = this.c, y = this.floorY, gy = (q: { x: number; z: number }) => this.ground(q.x, q.z), mad = !!this.swarm?.awake && this.swarm.left > 0, theirs = P.mood === 'kept' && !!this.keeper && !this.keeper.gone && this.keeper.hp > 0;
    for (const q of P.crates) if (!this.has(`c${q.n}`)) out.push(this.act(`c${q.n}`, q.x, gy(q), q.z, 1.9, theirs ? 'Take from their stores' : 'Open the crate', () => { this.done(`c${q.n}`); c.loot(this.site, 'crate', q.n, 'Crate'); if (theirs) { c.deals.regard(this.side, -3); c.shout(this.robot ? 'Unit' : this.name, 'I had counted those.'); } }, { hold: theirs ? 0.8 : 0.35 }));
    for (const q of P.lockers) if (!this.has(`l${q.n}`) && !theirs) out.push(this.act(`l${q.n}`, q.x, y, q.z, 1.6, 'Search the locker', () => { this.done(`l${q.n}`); c.loot(this.site, 'locker', 20 + q.n, 'Locker'); }, { hold: 0.5 }));
    if (!this.has('read')) out.push(this.act('read', P.desk.x, y, P.desk.z, 1.7, 'Read what is on the desk', () => this.story('outpost')));
    if (theirs && !c.talk.isOpen) { const q = this.keeper!.pos; out.push(this.act('keep', q.x, q.y, q.z, 2.4, `Talk to ${this.robot ? 'the caretaker' : this.name}`, () => this.talk())); }
    if (!this.up) {
      if (!this.has('cell')) {
        const [x, z] = outOf(P.store, 0.75, 1.1);
        if (!this.carrying) out.push(this.act('cell', x, gy({ x, z }), z, 1.9, 'Pick up the power cell', () => { this.carrying = true; c.audio.thump(0.3, 2); c.say('A power cell, and a heavy one', 'The cradle it came out of is in the shed'); }));
        else { const shed = P.props.find((p) => p.k === 'shed')!; out.push(this.act('plug', P.cradle.x, floorOf(shed, this.ground), P.cradle.z, 1.9, 'Fit the power cell', () => this.plug(), { hold: 1 })); }
      }
      if (!this.has('dish')) out.push(this.act('dish', P.crank.x, gy(P.crank), P.crank.z, 1.9, this.powered ? `Hold to turn the dish. Signal ${Math.round(this.seen * 100)}%` : 'Turn the dish', () => { /* It is all in the holding. */ }, { off: this.powered ? null : 'No power. The cell is missing from the shed' }));
      if (this.has('cell')) {
        const b = this.faced(P.breakers, 1.9); if (b && !this.order.includes(b.n)) { const [x, z] = outOf(b, 0, 0.5); out.push(this.act(`b${b.n}`, x, y, z, 1.5, `Throw the ${COLOUR[b.n]!.toLowerCase()} breaker`, () => this.flip(b.n), { off: this.has('dish') ? null : 'The dish has to find somebody first' })); }
        const [x, z] = outOf(P.breakers[1]!, 1.95, 0.5); out.push(this.act('card', x, y, z, 1.1, 'Read the card by the breakers', () => { c.read('Restart', `${P.order.map((n, i) => `${['First', 'Then', 'Last'][i]} ${COLOUR[n]!.toLowerCase()}`).join('. ')}. Not any other way. Ask Osric about any other way. You cannot, that is the point.`); c.audio.blip(); }));
      }
    } else if (!mad) out.push(this.act('stock', P.store.x, gy(P.store), P.store.z, 2, 'Resupply', () => this.resupply(), { hold: 1 }));
    return out;
  }
  sights(): Sight[] {
    const P = this.plan, out: Sight[] = [], at = (key: string, q: { x: number; z: number }, h: number, label: string, sub?: string) => out.push({ key: `${this.site.id}/${key}`, pos: this.seat.global(q.x, this.ground(q.x, q.z) + h, q.z, V()), label, sub });
    if (this.far > 45 || this.up) return out;
    if (!this.has('cell')) { if (this.carrying) at('s1', P.cradle, 2, 'Empty cradle', 'The cell goes here'); else if (this.has('read') || this.far < 16) at('s0', this.cell ? this.cell.position : P.store, 1.2, 'Power cell'); } else if (!this.has('dish')) at('s2', P.crank, 2, 'Dish control'); else at('s3', P.hut, 4, 'Breakers', 'Inside');
    return out;
  }
  scan() { return this.far < 90 ? `${this.site.name}. ${this.up ? 'On the air' : 'No power'}${this.swarm?.left ? `. ${this.swarm.left} drones, not well` : ''}${this.keeper && !this.keeper.gone ? '. Somebody lives here' : ''}` : null; }
}
